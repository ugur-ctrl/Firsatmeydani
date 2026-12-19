import type { OutboxRow } from '../../store/store.types';

/** Geçici hata: outbox olayı geri çekilmeyle yeniden denenir; deneme hakkı biterse dead-letter. */
export class RetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetryableError';
  }
}

export type HandlerResult = void | { rescheduleInMs: number; payload?: Record<string, unknown> };

export type OutboxHandler = (event: OutboxRow) => Promise<HandlerResult>;
