import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import Redis from 'ioredis';

export const PG_POOL = Symbol('PG_POOL');
export const REDIS = Symbol('REDIS');

export type DependencyStatus = 'up' | 'down';

export interface HealthReport {
  status: 'ok' | 'degraded';
  version: string;
  providerMode: 'mock';
  paymentMode: 'sandbox';
  checks: { database: DependencyStatus; redis: DependencyStatus };
  checkedAt: string;
}

const CHECK_TIMEOUT_MS = 1500;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms).unref()),
  ]);
}

@Injectable()
export class HealthService implements OnModuleDestroy {
  constructor(
    @Inject(PG_POOL) private readonly pg: Pick<Pool, 'query' | 'end'>,
    @Inject(REDIS) private readonly redis: Pick<Redis, 'ping' | 'quit'>,
  ) {}

  async check(): Promise<HealthReport> {
    const [database, redis] = await Promise.all([
      this.probe(() => this.pg.query('SELECT 1')),
      this.probe(() => this.redis.ping()),
    ]);
    return {
      status: database === 'up' && redis === 'up' ? 'ok' : 'degraded',
      version: process.env.npm_package_version ?? '0.1.0',
      providerMode: 'mock',
      paymentMode: 'sandbox',
      checks: { database, redis },
      checkedAt: new Date().toISOString(),
    };
  }

  private async probe(fn: () => Promise<unknown>): Promise<DependencyStatus> {
    try {
      await withTimeout(fn(), CHECK_TIMEOUT_MS);
      return 'up';
    } catch {
      return 'down';
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.pg.end(), this.redis.quit()]);
  }
}
