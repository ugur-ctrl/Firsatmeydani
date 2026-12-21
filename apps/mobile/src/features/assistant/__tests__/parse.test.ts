import { parse, type Facts, type Slot } from '../parse';

// Pazartesi, 21 Aralık 2026, 13:00 (TR)
const NOW = new Date('2026-12-21T10:00:00Z');
const p = (text: string, asked: Slot | null = null) => parse(text, asked, NOW);

describe('parse: serbest cümleler', () => {
  it.each<[string, Facts]>([
    ['15 Ocak’ta 2 kişi İzmir’e', { date: '2027-01-15', people: 2, destination: 'ADB' }],
    [
      "İSTANBUL'DAN ANTALYA'YA yarın tek yön uçak, tek başıma",
      {
        origin: 'IST',
        destination: 'AYT',
        date: '2026-12-22',
        nights: 0,
        people: 1,
        kind: 'flight',
      },
    ],
    [
      'Ankara’dan Bodrum’a 10 Temmuz - 17 Temmuz, 2 yetişkin 2 çocuk 5 ve 7 yaşında, uçuş ve otel',
      {
        origin: 'ESB',
        destination: 'BJV',
        date: '2027-07-10',
        endDate: '2027-07-17',
        adults: 2,
        childCount: 2,
        ages: [5, 7],
        kind: 'both',
      },
    ],
    [
      'Trabzon’da üç gece otel, iki kişi, 05.01.2027',
      { destination: 'TZX', nights: 3, kind: 'hotel', people: 2, date: '2027-01-05' },
    ],
    ['istanbul antalya business', { origin: 'IST', destination: 'AYT', cabin: 'BUSINESS' }],
    ['Paris’e premium ekonomi', { destination: 'CDG', cabin: 'PREMIUM_ECONOMY' }],
    ['Sabiha Gökçen’den Berlin’e', { origin: 'SAW', destination: 'BER' }],
  ])('%s', (text, expected) => {
    expect(p(text)).toEqual(expected);
  });
});

describe('parse: tarih', () => {
  it.each([
    ['bugün', '2026-12-21'],
    ['öbür gün', '2026-12-23'],
    ['3 gün sonra', '2026-12-24'],
    ['iki hafta sonra', '2027-01-04'],
    ['bu hafta sonu', '2026-12-25'],
    ['cuma günü', '2026-12-25'],
    ['pazartesi', '2026-12-28'],
    ['haftaya çarşamba', '2026-12-30'],
    ['haftaya pazar', '2027-01-03'],
    ['1 ocak', '2027-01-01'],
    ['28 Ara 2026', '2026-12-28'],
    ['31.12', '2026-12-31'],
    ['2027-02-03', '2027-02-03'],
    ['on beş şubatta', '2027-02-15'],
  ])('%s → %s', (text, day) => expect(p(text, 'date')).toEqual({ date: day }));

  it('geçersiz gün tarih sayılmaz', () => expect(p('31 Şubat', 'date').date).toBeUndefined());
  it('yalnız gün sayısı, tarih sorulduysa sonraki o gün', () => {
    expect(p('5', 'date')).toEqual({ date: '2027-01-05' });
    expect(p('5')).toEqual({});
  });
  it('yıl aşan ve haftayı aşan aralıklar', () => {
    expect(p('28 Aralık - 3 Ocak')).toEqual({ date: '2026-12-28', endDate: '2027-01-03' });
    expect(p('15-20 Ocak')).toEqual({ date: '2027-01-15', endDate: '2027-01-20' });
    expect(p('cumadan pazartesiye')).toEqual({ date: '2026-12-25', endDate: '2026-12-28' });
    expect(p('15 Ocaktan 20 Ocağa')).toEqual({ date: '2027-01-15', endDate: '2027-01-20' });
  });
  it('dönüş tarihi: soru bağlamı veya "dönüş" kelimesi', () => {
    expect(p('20 Ocak', 'nights')).toEqual({ endDate: '2027-01-20' });
    expect(p('dönüş 20 Ocak')).toEqual({ endDate: '2027-01-20' });
  });
});

describe('parse: kişiler', () => {
  it.each<[string, Slot | null, Facts]>([
    ['3', 'people', { people: 3 }],
    ['dört kişiyiz', 'people', { people: 4 }],
    ['eşimle', 'people', { adults: 2 }],
    ['yok', 'children', { childCount: 0 }],
    ['Çocuk yok', 'children', { childCount: 0 }],
    ['Çocuk var', 'children', { hasChildren: true }],
    ['4 ve 7', 'children', { ages: [4, 7] }],
    ['4, 7', 'ages', { ages: [4, 7] }],
    ['2 yetişkin 1 bebek', null, { adults: 2, ages: [0] }],
    ['1 bebek 8 aylık', 'children', { ages: [0] }],
    ['6 yaşında çocuğumla', null, { childCount: 1, ages: [6] }],
    ['çocuklarla', null, { hasChildren: true }],
  ])('%s', (text, asked, expected) => expect(p(text, asked)).toEqual(expected));
});

describe('parse: süre, kabin ve tür', () => {
  it('gece/gün/hafta', () => {
    expect(p('5 günlük')).toEqual({ nights: 5 });
    expect(p('bir hafta')).toEqual({ nights: 7 });
    expect(p('2 gece 3 gün')).toEqual({ nights: 2 });
    expect(p('4', 'nights')).toEqual({ nights: 4 });
  });
  it('kabin ve fark etmez', () => {
    expect(p('Ekonomi')).toEqual({ cabin: 'ECONOMY' });
    expect(p('fark etmez', 'cabin')).toEqual({ cabin: 'ECONOMY' });
  });
  it('tür', () => {
    expect(p('ikisi de', 'kind')).toEqual({ kind: 'both' });
    expect(p('otel istemiyorum')).toEqual({ kind: 'flight', onlyKind: true });
  });
  it('"ucuz" ve "uçuş" karışmaz; bilinmeyen metin boş döner', () => {
    expect(p('ucuz bir yer')).toEqual({});
    expect(p('Roma')).toEqual({});
  });
});
