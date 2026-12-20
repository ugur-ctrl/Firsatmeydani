import { FixedClock } from '../../../common/clock';
import { localDate, toLocalIso } from '../../../common/time';
import { RawFlightOffer, RawRoomOffer } from '../adapter.types';
import { MOCK_PROFILES } from './mock-base';
import { MOCK_UCUS_A, MOCK_UCUS_B, MockFlightAdapter } from './mock-flight.adapter';
import { MOCK_OTEL_A, MOCK_OTEL_B, MockHotelAdapter } from './mock-hotel.adapter';

const NOW = new Date('2026-12-18T09:00:00Z');
const pax = (adults: number, children = 0, infants = 0) => ({ adults, children, infants });

async function flights(
  a: MockFlightAdapter,
  q: Partial<Parameters<MockFlightAdapter['searchFlights']>[0]> = {},
) {
  const r = await a.searchFlights({
    origin: 'IST',
    destination: 'AYT',
    departureDate: '2027-01-15',
    cabin: 'ECONOMY',
    passengers: pax(1),
    ...q,
  });
  if (r.kind !== 'ok') throw new Error('unsupported');
  return r.value;
}

function total(o: RawFlightOffer): number {
  return o.price.perPax.reduce(
    (s, p) => s + (p.baseMinor + p.taxesMinor + p.feesMinor) * p.count,
    0,
  );
}

describe('mock uçuş adapter', () => {
  let clock: FixedClock;
  let a: MockFlightAdapter;
  let b: MockFlightAdapter;
  beforeEach(() => {
    clock = new FixedClock(NOW);
    a = new MockFlightAdapter(MOCK_UCUS_A, clock, MOCK_PROFILES.fast);
    b = new MockFlightAdapter(MOCK_UCUS_B, clock, MOCK_PROFILES.fast);
  });

  it('deterministik, gerçekçi ve açıkça mock veri üretir', async () => {
    const x = await flights(a);
    const y = await flights(a);
    expect(x.length).toBeGreaterThan(5);
    expect(x.map((o) => o.providerOfferRef)).toEqual(y.map((o) => o.providerOfferRef));
    for (const o of x) {
      expect(o.segments[0].carrierName).toMatch(/\(Mock\)$/);
      expect(o.price.currency).toBe('TRY');
      expect(total(o)).toBeGreaterThan(50_000); // > 500 TL
      expect(o.segments[0].origin).toBe('IST');
    }
  });

  it('desteklenmeyen yetenekler tipli unsupported döner', async () => {
    expect(b.capabilities.has('hold')).toBe(false);
    const ref = (await flights(b))[0].providerOfferRef;
    expect((await b.hold(ref)).kind).toBe('unsupported');
    expect((await b.getRules(ref)).kind).toBe('unsupported');
    expect((await b.searchHotels({} as never)).kind).toBe('unsupported');
    expect((await a.getRules((await flights(a))[0].providerOfferRef)).kind).toBe('ok');
  });

  it('çocuk %75 taban, bebek koltuksuz ve %10 taban', async () => {
    const [o] = await flights(a, { passengers: pax(2, 1, 1) });
    const adt = o.price.perPax.find((p) => p.type === 'ADT')!;
    const chd = o.price.perPax.find((p) => p.type === 'CHD')!;
    const inf = o.price.perPax.find((p) => p.type === 'INF')!;
    expect(adt.count).toBe(2);
    expect(chd.baseMinor).toBe(Math.round((adt.baseMinor * 0.75) / 100) * 100);
    expect(inf.baseMinor).toBe(Math.round((adt.baseMinor * 0.1) / 100) * 100);
    expect(inf.feesMinor).toBe(0);
  });

  it('koltuk sayısı yetersizse (stok tükenmesi) teklif dönmez; bebekler koltuk tüketmez', async () => {
    const one = await flights(a, { passengers: pax(1) });
    const nine = await flights(a, { passengers: pax(9) });
    const withInfants = await flights(a, { passengers: pax(1, 0, 1) });
    expect(nine.length).toBeLessThan(one.length);
    expect(nine.every((o) => (o.seatsLeft ?? 0) >= 9)).toBe(true);
    expect(withInfants.length).toBe(one.length);
  });

  it('dış hatta B sağlayıcısı EUR fiyatlar', async () => {
    const offers = await flights(b, { destination: 'BER' });
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.price.currency === 'EUR')).toBe(true);
  });

  it('gece yarısı sonrası kalkış: UTC önceki gün, yerel tarih aranan gün', async () => {
    const offers = await flights(a, {
      origin: 'SAW',
      destination: 'AYT',
      departureDate: '2027-01-10',
    });
    const redEye = offers.find((o) =>
      toLocalIso(o.segments[0].departureAt, 'Europe/Istanbul').endsWith('T00:50:00+03:00'),
    );
    expect(redEye).toBeDefined();
    expect(redEye!.segments[0].departureAt.toISOString().slice(0, 10)).toBe('2027-01-09');
    expect(localDate(redEye!.segments[0].departureAt, 'Europe/Istanbul')).toBe('2027-01-10');
  });

  it('aktarmalı güzergah üretir (aynı taşıyıcı, hub üzerinden, bağlantı 60–300 dk)', async () => {
    const offers = await flights(a, { origin: 'ADB', destination: 'TZX' });
    const conn = offers.filter((o) => o.segments.length === 2);
    expect(conn.length).toBeGreaterThan(0);
    for (const o of conn) {
      const lay =
        (o.segments[1].departureAt.getTime() - o.segments[0].arrivalAt.getTime()) / 60_000;
      expect(lay).toBeGreaterThanOrEqual(60);
      expect(lay).toBeLessThanOrEqual(300);
      expect(o.segments[0].destination).toBe(o.segments[1].origin);
    }
  });

  it('stale simülasyonu: sağlayıcı eski fiyat döndürebilir', async () => {
    a.setBehavior({ staleRate: 1 });
    const offers = await flights(a);
    expect(offers.every((o) => NOW.getTime() - o.pricedAt.getTime() >= 40 * 60_000)).toBe(true);
  });

  it('reprice: aynı fiyat, artış ve stok tükenmesi', async () => {
    const [o] = await flights(a);
    const same = await a.reprice(o.providerOfferRef);
    expect(
      same.kind === 'ok' &&
        same.value.kind === 'available' &&
        total(same.value.offer as RawFlightOffer),
    ).toBe(total(o));
    a.setBehavior({ forced: { reprice: 'INCREASE' } });
    const up = await a.reprice(o.providerOfferRef);
    expect(
      up.kind === 'ok' && up.value.kind === 'available' && total(up.value.offer as RawFlightOffer),
    ).toBeGreaterThan(total(o));
    a.setBehavior({ forced: { reprice: 'SOLD_OUT' } });
    expect(await a.reprice(o.providerOfferRef)).toEqual({
      kind: 'ok',
      value: { kind: 'sold_out' },
    });
  });

  it('zorlanmış hata ProviderError fırlatır', async () => {
    a.setBehavior({ forced: { error: 'UNAVAILABLE' } });
    await expect(flights(a)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('hold → book → getBooking → cancel; idempotency anahtarı tekrarında aynı sonuç (Aşama 4 için)', async () => {
    const [o] = await flights(a, { passengers: pax(1) });
    const hold = await a.hold(o.providerOfferRef);
    if (hold.kind !== 'ok') throw new Error();
    const req = {
      providerOfferRef: o.providerOfferRef,
      holdId: hold.value.holdId,
      idempotencyKey: 'k-1',
      travellers: [
        { type: 'ADT' as const, givenName: 'Test', familyName: 'Yolcu', birthDate: '1990-01-01' },
      ],
    };
    const booked = await a.book(req);
    const again = await a.book(req);
    if (booked.kind !== 'ok' || again.kind !== 'ok') throw new Error();
    expect(booked.value.status).toBe('CONFIRMED');
    expect(booked.value.providerReference).toMatch(/^MOCK-/);
    expect(again.value).toEqual(booked.value);
    const ref = booked.value.providerReference!;
    expect((await a.getBooking(ref)).kind).toBe('ok');
    const c = await a.cancel(ref, 'c-1');
    expect(c.kind === 'ok' && c.value.status).toBe('CANCELLED');
  });

  it('hold başka süreçteki adapter örneğinde de doğrulanır (ayrı işçi süreci); bozuk/süresi dolmuş hold reddedilir', async () => {
    const other = new MockFlightAdapter(MOCK_UCUS_A, clock, MOCK_PROFILES.fast);
    const [o] = await flights(a, { passengers: pax(1) });
    const hold = await a.hold(o.providerOfferRef);
    if (hold.kind !== 'ok') throw new Error();
    const travellers = [
      { type: 'ADT' as const, givenName: 'Test', familyName: 'Yolcu', birthDate: '1990-01-01' },
    ];
    const ok = await other.book({
      providerOfferRef: o.providerOfferRef,
      holdId: hold.value.holdId,
      idempotencyKey: 'x-1',
      travellers,
    });
    expect(ok.kind === 'ok' && ok.value.status).toBe('CONFIRMED');
    const tampered = hold.value.holdId.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
    await expect(
      other.book({
        providerOfferRef: o.providerOfferRef,
        holdId: tampered,
        idempotencyKey: 'x-2',
        travellers,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    clock.advance(21 * 60_000);
    await expect(
      other.book({
        providerOfferRef: o.providerOfferRef,
        holdId: hold.value.holdId,
        idempotencyKey: 'x-3',
        travellers,
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('PENDING rezervasyon süre sonunda CONFIRMED olur (geç gelen onay)', async () => {
    a.setBehavior({ bookOutcome: 'PENDING', pendingConfirmMs: 60_000 });
    const [o] = await flights(a);
    const r = await a.book({
      providerOfferRef: o.providerOfferRef,
      idempotencyKey: 'k-2',
      travellers: [{ type: 'ADT', givenName: 'A', familyName: 'B', birthDate: '1990-01-01' }],
    });
    if (r.kind !== 'ok') throw new Error();
    expect(r.value.status).toBe('PENDING');
    clock.advance(61_000);
    const g = await a.getBooking(r.value.providerReference!);
    expect(g.kind === 'ok' && g.value.status).toBe('CONFIRMED');
  });
});

describe('mock otel adapter', () => {
  const clock = new FixedClock(NOW);
  const a = new MockHotelAdapter(MOCK_OTEL_A, clock, MOCK_PROFILES.fast);
  const b = new MockHotelAdapter(MOCK_OTEL_B, clock, MOCK_PROFILES.fast);
  const q = (childAges: number[] = [], adults = 2) => ({
    regionCode: 'AYT',
    checkIn: '2027-01-20',
    checkOut: '2027-01-23',
    occupancy: { adults, childAges },
  });
  const rooms = async (ad: MockHotelAdapter, query = q()): Promise<RawRoomOffer[]> => {
    const r = await ad.searchHotels(query);
    if (r.kind !== 'ok') throw new Error();
    return r.value;
  };

  it('bebek (0–1 yaş) ücretsiz ve kapasiteye sayılmaz; 2+ yaş çocuk ücretlidir', async () => {
    const base = await rooms(a);
    const withInfant = await rooms(a, q([1]));
    const withChild = await rooms(a, q([7]));
    const find = (list: RawRoomOffer[], o: RawRoomOffer) =>
      list.find(
        (x) =>
          x.roomTypeCode === o.roomTypeCode &&
          x.board === o.board &&
          x.cancellation.refundability === o.cancellation.refundability &&
          x.providerHotelCode === o.providerHotelCode,
      );
    const sample = base.find((o) => find(withInfant, o) && find(withChild, o))!;
    expect(find(withInfant, sample)!.price.baseMinor).toBe(sample.price.baseMinor);
    expect(find(withChild, sample)!.price.baseMinor).toBeGreaterThan(sample.price.baseMinor);
  });

  it('kapasiteyi aşan oda sunulmaz', async () => {
    const big = await rooms(a, q([8, 10], 3));
    expect(big.every((o) => ['FAM_SUITE', 'FAM_ROOM'].includes(o.roomTypeCode))).toBe(true);
  });

  it('B sağlayıcısı EUR fiyatlar, farklı iptal süresi uygular, rezervasyon desteklemez', async () => {
    const offers = await rooms(b);
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.price.currency === 'EUR')).toBe(true);
    const flex = offers.find((o) => o.cancellation.refundability === 'REFUNDABLE')!;
    expect(toLocalIso(flex.cancellation.freeCancellationUntil!, 'Europe/Istanbul')).toBe(
      '2027-01-13T23:59:00+03:00',
    );
    expect((await b.book({} as never)).kind).toBe('unsupported');
  });

  it('ücretsiz iptal son anı Türkiye saatiyle 23:59', async () => {
    const flex = (await rooms(a)).find((o) => o.cancellation.refundability === 'REFUNDABLE')!;
    expect(toLocalIso(flex.cancellation.freeCancellationUntil!, 'Europe/Istanbul')).toBe(
      '2027-01-17T23:59:00+03:00',
    );
  });
});
