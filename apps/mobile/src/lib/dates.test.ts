import { addDays, daysBetween, isValidDay, monthGrid, quickDates, todayTR, weekday } from './dates';

describe('Türkiye saatine göre tarih', () => {
  it("UTC 21:30 Türkiye'de ertesi gündür", () => {
    expect(todayTR(new Date('2026-12-18T20:59:00Z'))).toBe('2026-12-18');
    expect(todayTR(new Date('2026-12-18T21:00:00Z'))).toBe('2026-12-19');
  });
  it('gün aritmetiği ve doğrulama', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2027-01-20', '2027-01-23')).toBe(3);
    expect(isValidDay('2027-02-29')).toBe(false);
    expect(isValidDay('2028-02-29')).toBe(true);
    expect(weekday('2026-12-18')).toBe(5);
  });
  it('hızlı tarihler (Çarşamba): hafta sonu = Cuma girişli 2 gece', () => {
    const q = Object.fromEntries(
      quickDates(new Date('2026-12-16T09:00:00Z')).map((x) => [x.id, x]),
    );
    expect(q.bugun!.start).toBe('2026-12-16');
    expect(q.yarin!.start).toBe('2026-12-17');
    expect(q.haftasonu!.start).toBe('2026-12-18');
    expect(q.haftasonu!.end).toBe('2026-12-20');
    expect(q['7gun']!.start).toBe('2026-12-23');
    expect(q['30gun']!.start).toBe('2027-01-15');
  });
  it('hızlı tarihler (Pazar gecesi TR): hafta sonu bugündür, çıkış Pazartesi', () => {
    // 2026-12-19T22:30Z = 20 Ara Pazar 01:30 TR
    const q = Object.fromEntries(
      quickDates(new Date('2026-12-19T22:30:00Z')).map((x) => [x.id, x]),
    );
    expect(q.bugun!.start).toBe('2026-12-20');
    expect(q.haftasonu!.start).toBe('2026-12-20');
    expect(q.haftasonu!.end).toBe('2026-12-21');
  });
  it('ay görünümü Pazartesi ile başlar', () => {
    const g = monthGrid(2027, 0); // Ocak 2027: 1 Ocak Cuma
    expect(g.slice(0, 5)).toEqual([null, null, null, null, '2027-01-01']);
    expect(g.length % 7).toBe(0);
  });
});
