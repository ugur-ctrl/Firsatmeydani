import { createHash } from 'node:crypto';

/**
 * Deterministik tohumlu rastgelelik: aynı girdiler daima aynı sayıyı üretir. Mock verinin
 * tekrarlanabilir olması (test, seed) için Math.random kullanılmaz.
 */
export function unit(...parts: (string | number)[]): number {
  const h = createHash('sha256').update(parts.join('|')).digest();
  return h.readUInt32BE(0) / 0x1_0000_0000;
}

export function pickInt(min: number, max: number, ...parts: (string | number)[]): number {
  return min + Math.floor(unit(...parts) * (max - min + 1));
}
