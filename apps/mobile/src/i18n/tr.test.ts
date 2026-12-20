import { tr } from './tr';

/** Kataloğu (anahtar yolu, metin) çiftlerine açar; işlevler örnek bağımsız değişkenlerle çağrılır. */
function flatten(node: unknown, path: string, out: [string, string][]): void {
  if (typeof node === 'string') out.push([path, node]);
  else if (typeof node === 'function') {
    const fn = node as (...a: unknown[]) => unknown;
    // Örnek değer: hem sayı hem dizi gibi davranan nesne yerine önce 1, olmazsa [1] dene.
    let res: unknown;
    try {
      res = fn(...Array.from({ length: fn.length }, () => 1));
    } catch {
      res = fn(...Array.from({ length: fn.length }, () => [1]));
    }
    flatten(res, path, out);
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) flatten(v, `${path}.${k}`, out);
  }
}

const entries: [string, string][] = [];
flatten(tr, 'tr', entries);

/** Geliştirici (mock senaryoları) ekranı metinleri: "mock" kelimesi teknik bağlamda kalabilir. */
const DEV_KEYS =
  /^tr\.(screens\.developer|account\.dev|dev\.|mockScenarios|developer)|\.onlyMock$|^tr\.dev/;

describe('metin kataloğu (METIN_REHBERI, FG-19)', () => {
  it('"teyit" geçmez ("doğrula" kullanılır)', () => {
    expect(entries.filter(([, t]) => /teyit/i.test(t))).toEqual([]);
  });
  it('kullanıcıya görünen metinde "mock" geçmez (geliştirici ekranı hariç)', () => {
    const offenders = entries.filter(([k, t]) => /mock/i.test(t) && !DEV_KEYS.test(k));
    expect(offenders.map(([k]) => k)).toEqual([]);
  });
  it('ünlem işareti yok', () => {
    expect(entries.filter(([, t]) => t.includes('!'))).toEqual([]);
  });
});
