import { Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';
import { ExpirySweeper } from './expiry.sweeper';
import { OutboxDriver, OutboxProcessor, SyncOutboxDriver } from './outbox.processor';

/** Konu → BullMQ kuyruğu. Telafi (void/iade) ayrı kuyrukta izlenir. */
export const QUEUE_OF: Record<string, string> = {
  'booking.provider_book': 'booking-saga',
  'booking.provider_poll': 'booking-saga',
  'booking.provider_cancel': 'booking-saga',
  'booking.fulfill': 'booking-saga',
  'payment.capture': 'payments',
  'payment.compensate': 'compensation',
  'notification.email': 'notifications',
  'notification.account_email': 'notifications',
};

/** BullMQ bağlantı seçenekleri (REDIS_URL'den). */
export function bullConnection(redisUrl: string) {
  const u = new URL(redisUrl);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
    ...(u.username ? { username: decodeURIComponent(u.username) } : {}),
    maxRetriesPerRequest: null,
  };
}

export interface BullDriverOptions {
  redisUrl: string;
  pollMs: number;
  sweepMs?: number;
  /** BullMQ anahtar öneki (varsayılan `fm`). */
  prefix?: string;
}

/**
 * BullMQ sürücüsü: aktarıcı (relay) vadesi gelen outbox olaylarını konu kuyruğuna koyar
 * (jobId = olay kimliği + deneme → tekrar eklemeler yok sayılır), işçiler `OutboxProcessor.processOne`
 * çağırır. Yeniden deneme ve dead-letter durumu outbox satırında tutulur (BullMQ deneme sayısı 1).
 * API sürecinde (`RUN_WORKERS_IN_API=true`) veya ayrı işçi sürecinde (`src/worker.ts`) çalışır. Birden çok
 * süreç aynı anda çalışabilir: jobId tekilliği ve outbox talep kilidi aynı olayın iki kez işlenmesini engeller.
 */
export class BullOutboxDriver
  implements OutboxDriver, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly log = new Logger('BullOutboxDriver');
  private readonly queues = new Map<string, Queue>();
  private readonly workers: Worker[] = [];
  private timers: NodeJS.Timeout[] = [];
  private relaying = false;
  private readonly sync: SyncOutboxDriver;

  constructor(
    private readonly processor: OutboxProcessor,
    private readonly sweeper: ExpirySweeper,
    private readonly opts: BullDriverOptions,
  ) {
    this.sync = new SyncOutboxDriver(processor);
  }

  private connection() {
    return bullConnection(this.opts.redisUrl);
  }

  async onApplicationBootstrap(): Promise<void> {
    const connection = this.connection();
    for (const name of new Set(Object.values(QUEUE_OF))) {
      const queue = new Queue(name, { connection, prefix: this.opts.prefix ?? 'fm' });
      queue.on('error', (err) => this.log.warn(`kuyruk ${name}: ${err.message}`));
      this.queues.set(name, queue);
      const worker = new Worker(
        name,
        async (job: Job<{ id: string }>) => this.processor.processOne(job.data.id),
        {
          connection,
          prefix: this.opts.prefix ?? 'fm',
          concurrency: name === 'notifications' ? 4 : 2,
        },
      );
      worker.on('error', (err) => this.log.warn(`işçi ${name}: ${err.message}`));
      this.workers.push(worker);
    }
    this.timers.push(setInterval(() => void this.relay(), this.opts.pollMs));
    this.timers.push(
      setInterval(
        () => void this.sweeper.sweep().catch(() => undefined),
        this.opts.sweepMs ?? 30_000,
      ),
    );
    this.log.log(`BullMQ işçileri başladı (${[...this.queues.keys()].join(', ')})`);
  }

  /** Vadesi gelen olayları kuyruğa aktarır. */
  async relay(): Promise<number> {
    if (this.relaying) return 0;
    this.relaying = true;
    try {
      const due = await this.processor.due(100);
      for (const e of due) {
        const queue = this.queues.get(QUEUE_OF[e.topic] ?? 'booking-saga');
        await queue?.add(
          e.topic,
          { id: e.id },
          {
            jobId: `${e.id}-${e.attempts}-${e.nextAttemptAt.getTime()}`,
            attempts: 1,
            removeOnComplete: 1000,
            removeOnFail: 5000,
          },
        );
      }
      return due.length;
    } catch (err) {
      this.log.warn(`outbox aktarımı başarısız: ${(err as Error).message}`);
      return 0;
    } finally {
      this.relaying = false;
    }
  }

  drain(maxRounds?: number): Promise<number> {
    return this.sync.drain(maxRounds);
  }

  async onApplicationShutdown(): Promise<void> {
    this.timers.forEach(clearInterval);
    this.timers = [];
    await Promise.allSettled(this.workers.map((w) => w.close()));
    await Promise.allSettled([...this.queues.values()].map((q) => q.close()));
  }
}
