import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type Redis from 'ioredis';
import { ProblemException } from '../problem';
import { sha256Hex } from './digest';

export const RATE_LIMITER = Symbol('RATE_LIMITER');

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  /** Sabit pencere sayacı: pencere içinde `limit` aşılırsa reddeder. */
  hit(key: string, limit: number, windowSec: number): Promise<RateLimitDecision>;
}

/** Redis tabanlı sabit pencere (INCR + PEXPIRE, atomik Lua). Birden çok API süreci arasında paylaşılır. */
export class RedisRateLimiter implements RateLimiter {
  private readonly log = new Logger('RateLimiter');
  private static readonly SCRIPT = `
    local c = redis.call('INCR', KEYS[1])
    if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
    return {c, redis.call('PTTL', KEYS[1])}`;

  constructor(private readonly redis: Pick<Redis, 'eval'>) {}

  async hit(key: string, limit: number, windowSec: number): Promise<RateLimitDecision> {
    try {
      const [count, ttl] = (await this.redis.eval(
        RedisRateLimiter.SCRIPT,
        1,
        `rl:${key}`,
        String(windowSec * 1000),
      )) as [number, number];
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        retryAfterSec: Math.max(1, Math.ceil(ttl / 1000)),
      };
    } catch (err) {
      // Redis yoksa erişilebilirlik için açık geçilir (fail-open) ve uyarı loglanır. Bkz. docs/GUVENLIK.md.
      this.log.warn(`Rate limit Redis hatası, istek geçirildi: ${(err as Error).message}`);
      return { allowed: true, remaining: limit, retryAfterSec: 0 };
    }
  }
}

/** Testler ve tek süreçli geliştirme için bellek içi sabit pencere. */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  hit(key: string, limit: number, windowSec: number): Promise<RateLimitDecision> {
    const t = this.now();
    let w = this.windows.get(key);
    if (!w || w.resetAt <= t) {
      w = { count: 0, resetAt: t + windowSec * 1000 };
      this.windows.set(key, w);
    }
    w.count++;
    return Promise.resolve({
      allowed: w.count <= limit,
      remaining: Math.max(0, limit - w.count),
      retryAfterSec: Math.max(1, Math.ceil((w.resetAt - t) / 1000)),
    });
  }
}

export interface RateLimitOptions {
  /** Kural adı (anahtar öneki). */
  name: string;
  limit: number;
  windowSec: number;
  /** IP'ye ek olarak gövdedeki bu alanın özeti de anahtara katılır (ör. e-posta başına giriş denemesi). */
  bodyKey?: string;
  /** IP yerine oturumdaki kullanıcı başına sayar (kimlik guard'ından sonra çalışır; oturum yoksa IP). */
  perUser?: boolean;
}

const RATE_LIMIT_META = 'firsatmeydani:rate-limit';
export const RateLimit = (...rules: RateLimitOptions[]) => SetMetadata(RATE_LIMIT_META, rules);

/** `@RateLimit(...)` kurallarını uygular; aşımda 429 TOO_MANY_REQUESTS + Retry-After. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(RATE_LIMITER) private readonly limiter: RateLimiter,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const rules = this.reflector.get<RateLimitOptions[] | undefined>(
      RATE_LIMIT_META,
      ctx.getHandler(),
    );
    if (!rules?.length) return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const ip = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
    for (const rule of rules) {
      const userId = (req as Request & { principal?: { userId: string } }).principal?.userId;
      let key = rule.perUser && userId ? `${rule.name}:user:${userId}` : `${rule.name}:ip:${ip}`;
      if (rule.bodyKey) {
        const v = (req.body as Record<string, unknown> | undefined)?.[rule.bodyKey];
        if (typeof v !== 'string') continue;
        key = `${rule.name}:${rule.bodyKey}:${sha256Hex(v.trim().toLowerCase()).slice(0, 32)}`;
      }
      const d = await this.limiter.hit(key, rule.limit, rule.windowSec);
      if (!d.allowed) {
        res.setHeader('Retry-After', String(d.retryAfterSec));
        throw new ProblemException(
          429,
          'TOO_MANY_REQUESTS',
          'Çok fazla istek',
          'Lütfen biraz bekleyip tekrar deneyin.',
        );
      }
    }
    return true;
  }
}
