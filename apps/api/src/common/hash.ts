import { createHash } from 'node:crypto';

/** Kararlı kısa özet (kimlik/anahtar üretimi için; güvenlik amacı yoktur). */
export function shortHash(input: string, length = 32): string {
  return createHash('sha256').update(input).digest('hex').slice(0, length);
}
