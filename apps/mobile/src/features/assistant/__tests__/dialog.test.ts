import { tr } from '@/i18n/tr';
import { edit, quickReplies, send, start, type Dialog } from '../dialog';

const NOW = new Date('2026-12-21T10:00:00Z');
const talk = (...texts: string[]): Dialog => texts.reduce((d, t) => send(d, t, NOW), start());
const lastBot = (d: Dialog) => d.messages[d.messages.length - 1]!.text;
const ask = tr.assistant.ask;

describe('sohbetle arama akışı', () => {
  it('eksik bilgileri sırayla sorar ve tek yön uçuş araması üretir', () => {
    const steps: [string, Dialog['asked']][] = [
      ['Antalya', 'kind'],
      ['Uçuş', 'origin'],
      ['İstanbul', 'date'],
      ['Yarın', 'nights'],
      ['Tek yön', 'people'],
      ['2 kişi', 'children'],
      ['Çocuk yok', 'cabin'],
      ['Ekonomi', null],
    ];
    let d = start();
    for (const [text, asked] of steps) {
      d = send(d, text, NOW);
      expect([text, d.asked]).toEqual([text, asked]);
    }
    expect(d.phase).toBe('confirm');
    expect(lastBot(d)).toContain('İstanbul → Antalya');
    d = send(d, 'Ara', NOW);
    expect(d.phase).toBe('done');
    expect(d.searches).toEqual([
      expect.objectContaining({
        kind: 'flight',
        origin: 'IST',
        destination: 'AYT',
        date: '2026-12-22',
        adults: 2,
        children: 0,
        infants: 0,
        cabin: 'ECONOMY',
      }),
    ]);
  });

  it('tek cümlede verilen bilgileri yeniden sormaz', () => {
    const d = talk('İstanbul’dan İzmir’e 15 Ocak’ta 2 yetişkin business tek yön');
    expect(d.phase).toBe('confirm');
  });

  it('uçuş ve otel: gidiş, dönüş ve otel ayrı aramalar; 12+ çocuk uçuşta yetişkin', () => {
    const d = talk(
      'Ankara’dan Bodrum’a 10 - 17 Temmuz uçuş ve otel, 4 kişi, çocuklar 1 ve 13 yaşında',
      'ekonomi',
      'evet',
    );
    expect(d.searches).toEqual([
      expect.objectContaining({
        origin: 'ESB',
        destination: 'BJV',
        date: '2027-07-10',
        adults: 3,
        children: 0,
        infants: 1,
      }),
      expect.objectContaining({ origin: 'BJV', destination: 'ESB', date: '2027-07-17' }),
      expect.objectContaining({
        kind: 'hotel',
        region: 'BJV',
        checkIn: '2027-07-10',
        checkOut: '2027-07-17',
        adults: 2,
        childAges: [1, 13],
      }),
    ]);
    expect(lastBot(d)).toBe(tr.assistant.readyMany);
  });

  it('otel aramasında kalkış ve kabin sorulmaz', () => {
    const d = talk('İzmir’de otel', 'yarın', '3 gece', 'tek başıma');
    expect(d.phase).toBe('confirm');
    expect(quickReplies(talk('İzmir’de otel', 'yarın'))).not.toContain('Tek yön');
  });

  it('eksik çocuk yaşı sorulur', () => {
    const d = talk('Antalya’da otel yarın 3 gece 2 yetişkin 2 çocuk');
    expect(lastBot(d)).toBe(ask.agesOf(2));
    expect(send(d, '5', NOW).asked).toBe('ages');
    expect(send(d, '5 ve 9', NOW).phase).toBe('confirm');
  });

  it('özet aşamasında yazarak ve düğmeyle düzeltme', () => {
    const d = talk('İstanbul’dan İzmir’e 15 Ocak’ta 2 yetişkin ekonomi tek yön');
    const typed = send(d, '20 Ocak olsun', NOW);
    expect(typed.draft.date).toBe('2027-01-20');
    expect(typed.phase).toBe('confirm');
    const byButton = edit(d, 'cabin');
    expect(byButton.asked).toBe('cabin');
    expect(send(byButton, 'Business', NOW).draft.cabin).toBe('BUSINESS');
    const more = send(d, 'otel de olsun', NOW);
    expect(more.draft.kind).toBe('both');
    expect(more.asked).toBe('nights');
  });

  it.each([
    ['anlaşılmayan yer', ['Roma'], tr.assistant.unknownPlace, 'destination'],
    ['aynı şehir', ['İstanbul’dan İstanbul’a uçuş'], tr.assistant.sameCity, 'origin'],
    ['geçmiş tarih', ['İzmir otel', '01.01.2025'], tr.assistant.pastDate, 'date'],
    ['otelsiz bölge', ['Berlin’de otel'], tr.assistant.noHotelRegion('Berlin'), 'destination'],
    ['31+ gece', ['İzmir otel yarın', '31 gece'], tr.search.errMaxNights, 'nights'],
    ['18+ çocuk', ['İzmir otel yarın 3 gece 2 kişi', '19'], tr.assistant.ageLimit, 'children'],
    [
      'kalabalık otel',
      ['İzmir otel yarın 3 gece', '5 yetişkin'],
      tr.assistant.hotelLimit,
      'people',
    ],
    [
      'bebek sınırı',
      ['İzmir otel yarın 3 gece 1 yetişkin 2 bebek'],
      tr.assistant.infantLimit,
      'people',
    ],
    [
      'dönüş gidişten önce',
      ['İstanbul’dan İzmir’e 15 Ocak’ta', '10.01.2027'],
      tr.assistant.returnBeforeStart,
      'nights',
    ],
  ])('sınır: %s açıklanır ve yeniden sorulur', (_n, texts, problem, asked) => {
    const d = talk(...(texts as string[]));
    expect(lastBot(d)).toContain(problem);
    expect(d.asked).toBe(asked);
  });

  it('Berlin için uçuş ve otel istenince uçuşla sürer ve bunu söyler', () => {
    const d = talk('Berlin uçuş ve otel');
    expect(d.draft.kind).toBe('flight');
    expect(lastBot(d)).toContain(tr.assistant.flightOnly);
  });

  it('gece yarısı aşılırsa tarih aramadan önce yeniden denetlenir', () => {
    const d = talk('İstanbul’dan İzmir’e bugün 2 yetişkin ekonomi tek yön');
    const late = send(d, 'Ara', new Date('2026-12-22T10:00:00Z'));
    expect(late.asked).toBe('date');
    expect(late.searches).toEqual([]);
  });

  it('"baştan" her şeyi sıfırlar', () => {
    expect(talk('Antalya', 'baştan')).toEqual(start());
  });
});
