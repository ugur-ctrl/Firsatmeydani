import { InMemoryStore } from './in-memory.store';
import { OptimisticLockError, txWithRetry } from './store';
import { bookingRow } from '../../../test/support/rows';

describe('bellek içi depo', () => {
  it('iyimser kilit: eski sürümle güncelleme reddedilir', async () => {
    const s = new InMemoryStore();
    await s.tx((r) => r.insertBooking(bookingRow('bk_1')));
    const stale = (await s.tx((r) => r.findBooking('bk_1')))!;
    await s.tx((r) => r.updateBooking('bk_1', stale.version, { status: 'REPRICING' }));
    await expect(
      s.tx((r) => r.updateBooking('bk_1', stale.version, { status: 'FAILED' })),
    ).rejects.toBeInstanceOf(OptimisticLockError);
    expect((await s.tx((r) => r.findBooking('bk_1')))!.status).toBe('REPRICING');
  });

  it('hata fırlarsa transaction geri alınır', async () => {
    const s = new InMemoryStore();
    await expect(
      s.tx(async (r) => {
        await r.insertBooking(bookingRow('bk_2'));
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(s.tables.bookings.size).toBe(0);
  });

  it('afterCommit kancaları yalnız commit sonrası, geri almada hiç çalışmaz', async () => {
    const s = new InMemoryStore();
    const calls: string[] = [];
    await expect(
      s.tx(async (r) => {
        r.afterCommit(() => calls.push('geri-alinan'));
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await s.tx(async (r) => {
      r.afterCommit(() => calls.push('tamam'));
      expect(calls).toEqual([]);
    });
    expect(calls).toEqual(['tamam']);
  });

  it('txWithRetry çakışmada yeniden okur', async () => {
    const s = new InMemoryStore();
    await s.tx((r) => r.insertBooking(bookingRow('bk_3')));
    let first = true;
    await txWithRetry(s, async (r) => {
      const b = (await r.findBooking('bk_3'))!;
      if (first) {
        first = false;
        throw new OptimisticLockError('booking', b.id);
      }
      await r.updateBooking(b.id, b.version, { status: 'REPRICING' });
    });
    expect(s.tables.bookings.get('bk_3')!.status).toBe('REPRICING');
  });

  it('webhook ve idempotency tekilliği istisnasız false döner', async () => {
    const s = new InMemoryStore();
    const ev = {
      id: 'wh_1',
      provider: 'sandbox',
      eventId: 'e1',
      type: 't',
      payloadHash: 'x',
      result: null,
      receivedAt: new Date(),
    };
    expect(await s.tx((r) => r.tryInsertWebhookEvent(ev))).toBe(true);
    expect(await s.tx((r) => r.tryInsertWebhookEvent({ ...ev, id: 'wh_2' }))).toBe(false);
  });
});
