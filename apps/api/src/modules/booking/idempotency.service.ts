import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { canonicalJson, sha256Hex } from '../../common/security/digest';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import { STORE, Store } from '../store/store';
import { idempotencyInProgress, idempotencyReused } from './booking.errors';
import { idempotencyKeySchema } from './booking.schemas';

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** IN_PROGRESS kaydı bu süreden eskiyse sahipsiz kabul edilir (süreç çökmüş). */
const STALE_LOCK_MS = 60_000;

export interface IdempotentResult<T> {
  status: number;
  body: T;
  replayed: boolean;
}

/**
 * Idempotency-Key işleyişi: anahtar + istek özeti (yöntem, işlem, kimlik, kanonik gövde) saklanır.
 * - Aynı anahtar + aynı özet → kayıtlı yanıt (replay).
 * - Aynı anahtar + farklı özet → 422 IDEMPOTENCY_KEY_REUSED.
 * - Eşzamanlı aynı anahtar → IN_PROGRESS satırı kilit görevi görür → 409 IDEMPOTENCY_KEY_IN_PROGRESS.
 * - İşlem hata verirse kayıt silinir (aynı anahtarla yeniden denenebilir).
 * Yanıt gövdesi şifreli saklanır (misafir erişim jetonu içerebilir).
 */
@Injectable()
export class IdempotencyService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly cipher: PiiCipher,
  ) {}

  static requireKey(key: string | undefined): string {
    const parsed = idempotencyKeySchema.safeParse(key);
    if (!parsed.success) {
      throw new ProblemException(
        422,
        'VALIDATION_ERROR',
        'İstek doğrulanamadı',
        'Idempotency-Key başlığı zorunludur ve UUID olmalıdır.',
        { errors: [{ path: 'Idempotency-Key', message: 'UUID biçiminde zorunlu başlık.' }] },
      );
    }
    return parsed.data.toLowerCase();
  }

  static hash(parts: Record<string, unknown>): string {
    return sha256Hex(canonicalJson(parts));
  }

  async run<T>(
    scope: string,
    key: string,
    requestHash: string,
    opts: { status: number; replayStatus?: number },
    fn: () => Promise<T>,
  ): Promise<IdempotentResult<T>> {
    const now = this.clock.now();
    const claim = await this.store.tx(async (r) => {
      let existing = await r.findIdempotency(scope, key);
      if (
        existing &&
        (existing.expiresAt <= now ||
          (existing.status === 'IN_PROGRESS' &&
            now.getTime() - existing.createdAt.getTime() > STALE_LOCK_MS))
      ) {
        await r.deleteIdempotency(existing.id);
        existing = null;
      }
      if (existing) {
        if (existing.requestHash !== requestHash) return { kind: 'mismatch' as const };
        if (existing.status === 'COMPLETED' && existing.responseCipher) {
          return {
            kind: 'replay' as const,
            status: existing.responseStatus ?? opts.status,
            body: this.cipher.decryptJson<T>(existing.responseCipher, `idempotency:${existing.id}`),
          };
        }
        return { kind: 'busy' as const };
      }
      const id = newId('idk');
      const inserted = await r.tryInsertIdempotency({
        id,
        scope,
        key,
        requestHash,
        status: 'IN_PROGRESS',
        responseStatus: null,
        responseCipher: null,
        createdAt: now,
        expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
      });
      return inserted ? { kind: 'claimed' as const, id } : { kind: 'busy' as const };
    });

    if (claim.kind === 'mismatch') throw idempotencyReused();
    if (claim.kind === 'busy') throw idempotencyInProgress();
    if (claim.kind === 'replay') {
      return { status: opts.replayStatus ?? claim.status, body: claim.body, replayed: true };
    }

    let body: T;
    try {
      body = await fn();
    } catch (err) {
      await this.store.tx((r) => r.deleteIdempotency(claim.id));
      throw err;
    }
    await this.store.tx((r) =>
      r.updateIdempotency(claim.id, {
        status: 'COMPLETED',
        responseStatus: opts.status,
        responseCipher: this.cipher.encryptJson(body, `idempotency:${claim.id}`),
      }),
    );
    return { status: opts.status, body, replayed: false };
  }
}
