import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { ENV, Env } from '../../config/env';
import { PROCESS_ROLE, ProcessRole } from '../booking/booking.module';
import { bullConnection } from '../booking/saga/bullmq.driver';
import { ReconciliationService } from './reconciliation.service';

export const RECONCILIATION_QUEUE = 'reconciliation';
export const RECONCILIATION_SCHEDULER_ID = 'daily-reconciliation';

/** Zamanlayıcı bu süreçte çalışmalı mı: BullMQ taşıması + işçi rolü (veya API içinde işçi). */
export function schedulerRuns(env: Env, role: ProcessRole): boolean {
  return env.OUTBOX_TRANSPORT === 'bullmq' && (role === 'worker' || env.RUN_WORKERS_IN_API);
}

/**
 * Zamanlanmış mutabakat: BullMQ tekrarlayan iş (job scheduler). Desen `RECONCILIATION_CRON`, saat dilimi
 * `RECONCILIATION_TZ` (varsayılan her gün 03:15 Europe/Istanbul). Birden çok süreç aynı zamanlayıcı
 * kimliğini günceller (idempotent); her tetik tek bir işçide çalışır. Desen boşsa zamanlayıcı kaldırılır.
 */
@Injectable()
export class ReconciliationScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('ReconciliationScheduler');
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(PROCESS_ROLE) private readonly role: ProcessRole,
    private readonly reconciliation: ReconciliationService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!schedulerRuns(this.env, this.role)) return;
    const connection = bullConnection(this.env.REDIS_URL);
    const prefix = this.env.QUEUE_PREFIX;
    this.queue = new Queue(RECONCILIATION_QUEUE, { connection, prefix });
    this.queue.on('error', (err) => this.log.warn(`kuyruk: ${err.message}`));
    const pattern = this.env.RECONCILIATION_CRON;
    if (!pattern) {
      await this.queue.removeJobScheduler(RECONCILIATION_SCHEDULER_ID);
      this.log.log('Zamanlanmış mutabakat kapalı (RECONCILIATION_CRON boş)');
      return;
    }
    await this.queue.upsertJobScheduler(
      RECONCILIATION_SCHEDULER_ID,
      { pattern, tz: this.env.RECONCILIATION_TZ },
      {
        name: 'reconciliation.run',
        data: {},
        opts: { removeOnComplete: 100, removeOnFail: 100, attempts: 1 },
      },
    );
    this.worker = new Worker(RECONCILIATION_QUEUE, () => this.reconciliation.runScheduled(), {
      connection,
      prefix,
      concurrency: 1,
    });
    this.worker.on('error', (err) => this.log.warn(`işçi: ${err.message}`));
    this.worker.on('failed', (_job, err) =>
      this.log.error(`Zamanlanmış mutabakat başarısız: ${err.message}`),
    );
    this.log.log(`Zamanlanmış mutabakat: "${pattern}" (${this.env.RECONCILIATION_TZ})`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }
}
