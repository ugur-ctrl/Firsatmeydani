import { PiiCipher } from '../../common/security/pii-cipher';
import { InMemoryStore } from '../store/in-memory.store';
import { bookingRow } from '../../../test/support/rows';
import { parseReindexArgs } from '../../../prisma/reindex-blind-index';
import { reindexContactEmailHashes } from './blind-index.reindexer';

const OLD = Buffer.alloc(32, 1).toString('base64');
const NEW = Buffer.alloc(32, 2).toString('base64');
const ROGUE = Buffer.alloc(32, 9).toString('base64');

async function seed(store: InMemoryStore, cipher: PiiCipher, n: number, prefix = 'bk_') {
  for (let i = 0; i < n; i++) {
    const id = `${prefix}${String(i).padStart(4, '0')}`;
    const email = `kisi${i}@example.com`;
    await store.tx((r) =>
      r.insertBooking({
        ...bookingRow(id),
        piiCipher: cipher.encryptJson(
          { contact: { email, phone: '+905551112233' } },
          `booking:${id}`,
        ),
        contactEmailHash: cipher.blindIndex(email),
        contactEmailHashVersion: cipher.currentVersion,
      }),
    );
  }
}

describe('kör indeks yeniden hesaplama (PII anahtar rotasyonu)', () => {
  it('partili, kaldığı yerden devam eden ve idempotent; rotasyon sürerken eski özetle de bulunur', async () => {
    const store = new InMemoryStore();
    const v1 = new PiiCipher(1, OLD);
    await seed(store, v1, 5);
    const v2 = new PiiCipher(2, NEW, { version: 1, keyB64: OLD });

    // Rotasyon sürerken arama: güncel + önceki anahtarın özetleri.
    const hashes = v2.blindIndexes('KISI3@example.com ');
    expect(hashes).toEqual([
      v2.blindIndex('kisi3@example.com'),
      v1.blindIndex('kisi3@example.com'),
    ]);
    const before = await store.tx((r) => r.searchBookings({ contactEmailHash: hashes }, null, 10));
    expect(before.items.map((b) => b.id)).toEqual(['bk_0003']);

    // Yarıda kesilen iş (1 parti) ve devamı.
    const partial = await reindexContactEmailHashes(store, v2, { batchSize: 2, maxBatches: 1 });
    expect(partial).toMatchObject({ scanned: 2, updated: 2, done: false });
    const batches: number[] = [];
    const rest = await reindexContactEmailHashes(store, v2, {
      batchSize: 2,
      onBatch: (p) => batches.push(p.scanned),
    });
    expect(rest).toMatchObject({ scanned: 3, updated: 3, failed: 0, done: true });
    expect(batches).toEqual([2, 3]);
    for (const b of store.tables.bookings.values()) {
      expect(b.contactEmailHashVersion).toBe(2);
      expect(b.version).toBe(0); // iyimser kilit sürümü değişmez
    }
    const after = await store.tx((r) =>
      r.searchBookings({ contactEmailHash: v2.blindIndex('kisi3@example.com') }, null, 10),
    );
    expect(after.items.map((b) => b.id)).toEqual(['bk_0003']);

    // Tekrar çalıştırma: yapılacak iş yok.
    expect(await reindexContactEmailHashes(store, v2)).toMatchObject({
      scanned: 0,
      updated: 0,
      done: true,
    });
  });

  it('çözülemeyen satır atlanır ve sayılır; diğerleri işlenir, döngü takılmaz', async () => {
    const store = new InMemoryStore();
    await seed(store, new PiiCipher(7, ROGUE), 3, 'bk_a');
    await seed(store, new PiiCipher(1, OLD), 3, 'bk_b');
    const v2 = new PiiCipher(2, NEW, { version: 1, keyB64: OLD });
    const res = await reindexContactEmailHashes(store, v2, { batchSize: 2 });
    expect(res).toMatchObject({ scanned: 6, updated: 3, failed: 3, done: true });
  });

  it('CLI argümanları doğrulanır', () => {
    expect(parseReindexArgs([])).toEqual({ batchSize: 500 });
    expect(parseReindexArgs(['--batch', '100', '--max-batches', '3'])).toEqual({
      batchSize: 100,
      maxBatches: 3,
    });
    expect(() => parseReindexArgs(['--batch', '0'])).toThrow(/1–10000/);
  });
});
