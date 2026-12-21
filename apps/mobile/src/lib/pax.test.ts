import {
  ageOn,
  maskTrDate,
  isValidTcKimlik,
  normalizePhone,
  parseTrDate,
  paxTypeForAge,
  validateContact,
  validateTraveller,
  type TravellerDraft,
} from './pax';

const base: TravellerDraft = {
  type: 'ADT',
  firstName: 'Ayşe',
  lastName: 'Yılmaz',
  birthDate: '1990-05-10',
};
const ctx = { travelDate: '2027-01-15', international: false, today: '2026-12-18' };

describe('yaş ↔ yolcu tipi', () => {
  it('yaş uçuş tarihine göre hesaplanır', () => {
    expect(ageOn('2015-01-15', '2027-01-15')).toBe(12);
    expect(ageOn('2015-01-16', '2027-01-15')).toBe(11);
  });
  it('ADT 12+, CHD 2–11, INF 0–1', () => {
    expect(paxTypeForAge(0)).toBe('INF');
    expect(paxTypeForAge(1)).toBe('INF');
    expect(paxTypeForAge(2)).toBe('CHD');
    expect(paxTypeForAge(11)).toBe('CHD');
    expect(paxTypeForAge(12)).toBe('ADT');
  });
});

describe('validateTraveller', () => {
  it('geçerli yetişkin', () => {
    expect(validateTraveller(base, ctx)).toEqual({});
  });
  it('zorunlu alanlar Türkçe hata verir', () => {
    const e = validateTraveller({ ...base, firstName: '', lastName: ' ', birthDate: '' }, ctx);
    expect(e.firstName).toBe('Ad zorunlu.');
    expect(e.lastName).toBe('Soyad zorunlu.');
    expect(e.birthDate).toMatch(/Doğum tarihi zorunlu/);
  });
  it('çocuk alanına uçuş tarihinde 12 yaşını dolduran yolcu girilemez', () => {
    const e = validateTraveller({ ...base, type: 'CHD', birthDate: '2015-01-10' }, ctx);
    expect(e.birthDate).toMatch(/12 yaşında/);
    expect(e.birthDate).toMatch(/yetişkin/);
  });
  it('bebek alanına 2 yaşındaki yolcu girilemez; 1 yaşındaki girilebilir', () => {
    expect(
      validateTraveller({ ...base, type: 'INF', birthDate: '2024-12-01' }, ctx).birthDate,
    ).toMatch(/2 yaşında/);
    expect(validateTraveller({ ...base, type: 'INF', birthDate: '2025-06-01' }, ctx)).toEqual({});
  });
  it('gelecekteki doğum tarihi reddedilir', () => {
    expect(
      validateTraveller({ ...base, type: 'INF', birthDate: '2026-12-25' }, ctx).birthDate,
    ).toBe('Doğum tarihi gelecekte olamaz.');
  });
  it('dış hatta pasaport zorunlu ve uçuş tarihinde geçerli olmalı', () => {
    const intl = { ...ctx, international: true };
    const e = validateTraveller(base, intl);
    expect(e.passportNumber).toMatch(/pasaport numarası zorunlu/);
    expect(e.passportExpiry).toBeDefined();
    expect(e.passportCountry).toBeDefined();
    const ok = validateTraveller(
      { ...base, passportNumber: 'U12345678', passportExpiry: '2030-01-01', passportCountry: 'tr' },
      intl,
    );
    expect(ok).toEqual({});
    expect(
      validateTraveller(
        {
          ...base,
          passportNumber: 'U12345678',
          passportExpiry: '2027-01-01',
          passportCountry: 'TR',
        },
        intl,
      ).passportExpiry,
    ).toMatch(/süresi uçuş tarihinden önce/);
  });
  it('iç hatta pasaport istenmez; TCKN verilirse algoritmayla doğrulanır', () => {
    expect(validateTraveller({ ...base, nationalId: '10000000146' }, ctx)).toEqual({});
    expect(validateTraveller({ ...base, nationalId: '12345678901' }, ctx).nationalId).toBeDefined();
  });
});

describe('yardımcılar', () => {
  it('TCKN', () => {
    expect(isValidTcKimlik('10000000146')).toBe(true);
    expect(isValidTcKimlik('00000000000')).toBe(false);
  });
  it('telefon normalizasyonu', () => {
    expect(normalizePhone('0555 123 45 67')).toBe('+905551234567');
    expect(normalizePhone('555 123 4567')).toBe('+905551234567');
    expect(normalizePhone('+49 151 2345678')).toBe('+491512345678');
  });
  it('iletişim doğrulaması', () => {
    expect(validateContact({ email: 'a@b.co', phone: '0555 123 45 67' })).toEqual({});
    const e = validateContact({ email: 'x', phone: '12' });
    expect(e.email).toBeDefined();
    expect(e.phone).toBeDefined();
  });
  it('GG.AA.YYYY → YYYY-MM-DD', () => {
    expect(parseTrDate('5.1.1990')).toBe('1990-01-05');
    expect(parseTrDate('15.01.1990')).toBe('1990-01-15');
  });
});

describe('maskTrDate (FG-14)', () => {
  it('yalnız rakam yazılınca noktalar eklenir', () => {
    expect(maskTrDate('05031990')).toBe('05.03.1990');
    expect(maskTrDate('0503')).toBe('05.03');
    expect(maskTrDate('05')).toBe('05');
    expect(maskTrDate('050319901')).toBe('05.03.1990');
  });
  it('doğru yerdeki nokta korunur, silme engellenmez', () => {
    expect(maskTrDate('05.')).toBe('05.');
    expect(maskTrDate('05.03.19')).toBe('05.03.19');
    expect(maskTrDate('05.0')).toBe('05.0');
  });
  it('serbest biçim ("5.3.1990") olduğu gibi kalır', () => {
    expect(maskTrDate('5.3.1990')).toBe('5.3.1990');
    expect(maskTrDate('5/3/1990a')).toBe('5/3/1990');
  });
});
