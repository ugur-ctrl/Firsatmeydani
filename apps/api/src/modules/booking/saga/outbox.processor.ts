import { Inject, Injectable, Logger } from '@nestjs/common';
import { SpanStatusCode, trace } from '@opentelemetry/api';
import { outboxDuration, outboxProcessed } from '../../../observability/metrics';
import { runWithRequestId } from '../../../observability/request-context';
import { CLOCK, Clock } from '../../../common/clock';
import { STORE, Store } from '../../store/store';
import type { OutboxRow } from '../../store/store.types';
import { BookingSaga } from './booking-saga';
import { OutboxHandler, RetryableError } from './outbox.types';

export type ProcessOutcome = 'done' | 'rescheduled' | 'retry' | 'dead' | 'skipped';

/** Geri çekilme: 1 sn, 2 sn, 4 sn ... en çok 5 dk. */
export function retryDelayMs(attempts: number): number {
  return Math.min(1000 * 2 ** Math.max(0, attempts - 1), 5 * 60_000);
}

/** PROCESSING'de bu süreden uzun kalan olay sahipsiz sayılır ve yeniden kuyruğa alınır. */
export const STUCK_AFTER_MS = 5 * 60_000;

/**
 * Transactional outbox işleyicisi. Taşıma katmanından bağımsızdır: BullMQ işçisi (üretim/geliştirme) ve
 * senkron sürücü (testler) aynı `processOne`'ı çağırır. Talep (PENDING → PROCESSING) koşullu güncellemeyle
 * yapıldığından aynı olay iki işçide aynı anda işlenmez. Yeniden deneme durumu outbox satırında tutulur.
 */
@Injectable()
export class OutboxProcessor {
  private readonly log = new Logger('Outbox');
  private readonly handlers: Record<string, OutboxHandler>;

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly saga: BookingSaga,
  ) {
    this.handlers = saga.handlers();
  }

  async due(limit = 50): Promise<OutboxRow[]> {
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      await r.requeueStuckOutbox(new Date(now.getTime() - STUCK_AFTER_MS), now);
      return r.listDueOutbox(now, limit);
    });
  }

  /** Olayı işler; izleme span'i (`outbox.process`), metrik ve log bağlamı (istek kimliği = olay kimliği). */
  processOne(id: string): Promise<ProcessOutcome> {
    const started = Date.now();
    return runWithRequestId(`outbox:${id}`, () =>
      tracer.startActiveSpan('outbox.process', async (span) => {
        span.setAttribute('outbox.id', id);
        try {
          const outcome = await this.processInner(id, (topic) =>
            span.setAttribute('outbox.topic', topic),
          );
          span.setAttribute('outbox.outcome', outcome);
          if (outcome === 'dead')
            span.setStatus({ code: SpanStatusCode.ERROR, message: 'dead-letter' });
          return outcome;
        } catch (err) {
          span.setStatus({ code: SpanStatusCode.ERROR });
          throw err;
        } finally {
          span.end();
          outboxDuration.record(Date.now() - started);
        }
      }),
    );
  }

  private async processInner(
    id: string,
    onTopic: (topic: string) => void,
  ): Promise<ProcessOutcome> {
    const now = this.clock.now();
    const event = await this.store.tx(async (r) => {
      const e = await r.findOutbox(id);
      if (!e || e.status !== 'PENDING' || e.nextAttemptAt > now) return null;
      const claimed = await r.updateOutboxIf(id, 'PENDING', {
        status: 'PROCESSING',
        updatedAt: now,
      });
      return claimed ? e : null;
    });
    if (!event) return 'skipped';
    onTopic(event.topic);
    const outcome = await this.handle(id, event);
    outboxProcessed.add(1, { topic: event.topic, outcome });
    return outcome;
  }

  private async handle(id: string, event: OutboxRow): Promise<ProcessOutcome> {
    const handler = this.handlers[event.topic];
    try {
      if (!handler) throw new Error(`bilinmeyen konu: ${event.topic}`);
      const result = await handler(event);
      const done = this.clock.now();
      if (result && 'rescheduleInMs' in result) {
        await this.store.tx((r) =>
          r.updateOutboxIf(id, 'PROCESSING', {
            status: 'PENDING',
            nextAttemptAt: new Date(done.getTime() + result.rescheduleInMs),
            ...(result.payload ? { payload: { ...event.payload, ...result.payload } } : {}),
            updatedAt: done,
          }),
        );
        return 'rescheduled';
      }
      await this.store.tx((r) =>
        r.updateOutboxIf(id, 'PROCESSING', { status: 'DONE', updatedAt: done }),
      );
      return 'done';
    } catch (err) {
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      const attempts = event.attempts + 1;
      const retryable = err instanceof RetryableError;
      const failedAt = this.clock.now();
      if (retryable && attempts < event.maxAttempts) {
        await this.store.tx((r) =>
          r.updateOutboxIf(id, 'PROCESSING', {
            status: 'PENDING',
            attempts,
            lastError: message,
            nextAttemptAt: new Date(failedAt.getTime() + retryDelayMs(attempts)),
            updatedAt: failedAt,
          }),
        );
        this.log.warn(
          `${event.topic} ${id} yeniden denenecek (${attempts}/${event.maxAttempts}): ${message}`,
        );
        return 'retry';
      }
      await this.store.tx((r) =>
        r.updateOutboxIf(id, 'PROCESSING', {
          status: 'DEAD',
          attempts,
          lastError: message,
          updatedAt: failedAt,
        }),
      );
      this.log.error(`${event.topic} ${id} dead-letter: ${message}`);
      await this.saga.onDeadLetter({ ...event, attempts }, message);
      return 'dead';
    }
  }
}

const tracer = trace.getTracer('firsatmeydani.outbox');

export const OUTBOX_DRIVER = Symbol('OUTBOX_DRIVER');

export interface OutboxDriver {
  /** Testler: şu an vadesi gelmiş tüm olayları (zincirleme doğanlar dahil) işler. */
  drain(maxRounds?: number): Promise<number>;
}

/**
 * API süreci işçisiz çalışırken (`RUN_WORKERS_IN_API=false`): outbox satırları yazılır, aktarım ve işleme ayrı
 * işçi sürecindedir (`src/worker.ts`).
 */
export class PassiveOutboxDriver implements OutboxDriver {
  drain(): Promise<number> {
    return Promise.resolve(0);
  }
}

/** Senkron sürücü (testler, Docker'sız): BullMQ olmadan aynı işleyiciyi çalıştırır. */
export class SyncOutboxDriver implements OutboxDriver {
  constructor(private readonly processor: OutboxProcessor) {}

  async drain(maxRounds = 100): Promise<number> {
    let processed = 0;
    for (let round = 0; round < maxRounds; round++) {
      const due = await this.processor.due();
      if (due.length === 0) return processed;
      for (const e of due) {
        if ((await this.processor.processOne(e.id)) !== 'skipped') processed++;
      }
    }
    throw new Error('outbox boşaltılamadı: döngü sınırı aşıldı');
  }
}
