import { Injectable } from '@nestjs/common';
import { randomBase62 } from '../../common/ids';
import type { PaymentFlow } from '../store/store.types';

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export type GatewayOutcome = { status: 'SUCCEEDED' } | { status: 'FAILED'; code: string };
export type RefundOutcome =
  { status: 'SUCCEEDED' | 'PENDING'; refundReference: string } | { status: 'FAILED'; code: string };

/** Geçici PSP hatası (ağ, 5xx): işlem yeniden denenebilir (idempotency anahtarıyla). */
export class GatewayUnavailableError extends Error {
  constructor(op: string) {
    super(`sandbox PSP geçici hata: ${op}`);
    this.name = 'GatewayUnavailableError';
  }
}

/**
 * Ödeme kuruluşu soyutlaması. Kart verisi bu arayüzden geçmez: ödeme hosted checkout'ta alınır,
 * sunucu yalnız PSP referansıyla tahsilat/iptal/iade ister.
 */
export interface PaymentGateway {
  readonly mode: 'sandbox';
  /** Kuruluşun provizyon desteği: rezervasyon akış dalını belirler. */
  readonly flow: PaymentFlow;
  newPspReference(): string;
  capture(
    pspReference: string,
    amountMinor: number,
    idempotencyKey: string,
  ): Promise<GatewayOutcome>;
  void(pspReference: string, idempotencyKey: string): Promise<GatewayOutcome>;
  refund(pspReference: string, amountMinor: number, idempotencyKey: string): Promise<RefundOutcome>;
}

export interface SandboxBehavior {
  capture: 'OK' | 'DECLINE' | 'ERROR';
  void: 'OK' | 'DECLINE' | 'ERROR';
  refund: 'OK' | 'PENDING' | 'DECLINE' | 'ERROR';
}

/**
 * SANDBOX ödeme kuruluşu simülasyonu. Gerçek para hareketi yoktur. Davranış testlerde
 * `setBehavior` ile zorlanabilir. Aynı idempotency anahtarıyla tekrar çağrı aynı sonucu döner.
 */
@Injectable()
export class SandboxPaymentGateway implements PaymentGateway {
  readonly mode = 'sandbox' as const;
  private behavior: SandboxBehavior = { capture: 'OK', void: 'OK', refund: 'OK' };
  private readonly results = new Map<string, GatewayOutcome | RefundOutcome>();
  /** Gözlem (testler): yapılan çağrılar. */
  readonly calls: { op: string; pspReference: string; amountMinor?: number; key: string }[] = [];

  constructor(public flow: PaymentFlow) {}

  setBehavior(patch: Partial<SandboxBehavior>): void {
    this.behavior = { ...this.behavior, ...patch };
  }

  newPspReference(): string {
    return `SBX-${randomBase62(16)}`;
  }

  async capture(pspReference: string, amountMinor: number, key: string): Promise<GatewayOutcome> {
    return this.op('capture', pspReference, key, amountMinor, () =>
      this.behavior.capture === 'OK'
        ? { status: 'SUCCEEDED' }
        : { status: 'FAILED', code: 'AUTHORIZATION_EXPIRED' },
    ) as Promise<GatewayOutcome>;
  }

  async void(pspReference: string, key: string): Promise<GatewayOutcome> {
    return this.op('void', pspReference, key, undefined, () =>
      this.behavior.void === 'OK'
        ? { status: 'SUCCEEDED' }
        : { status: 'FAILED', code: 'VOID_NOT_ALLOWED' },
    ) as Promise<GatewayOutcome>;
  }

  async refund(pspReference: string, amountMinor: number, key: string): Promise<RefundOutcome> {
    return this.op('refund', pspReference, key, amountMinor, () => {
      if (this.behavior.refund === 'DECLINE') return { status: 'FAILED', code: 'REFUND_REJECTED' };
      return {
        status: this.behavior.refund === 'PENDING' ? 'PENDING' : 'SUCCEEDED',
        refundReference: `SBX-RF-${randomBase62(14)}`,
      };
    }) as Promise<RefundOutcome>;
  }

  private async op(
    op: keyof SandboxBehavior,
    pspReference: string,
    key: string,
    amountMinor: number | undefined,
    produce: () => GatewayOutcome | RefundOutcome,
  ): Promise<GatewayOutcome | RefundOutcome> {
    const cached = this.results.get(`${op}:${key}`);
    if (cached) return cached;
    this.calls.push({
      op,
      pspReference,
      key,
      ...(amountMinor !== undefined ? { amountMinor } : {}),
    });
    if (this.behavior[op] === 'ERROR') throw new GatewayUnavailableError(op);
    const result = produce();
    this.results.set(`${op}:${key}`, result);
    return result;
  }
}
