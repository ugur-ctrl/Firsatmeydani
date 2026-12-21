import { isCommonPassword, normalizePasswordForCheck } from './common-passwords';

describe('yaygın parola denetimi (çevrimdışı)', () => {
  it.each([
    '1234567890',
    'Qwertyuiop',
    'password123',
    'Password2024!',
    'GALATASARAY1905',
    'Fenerbahçe1907',
    'şifre123456',
    'İstanbul34',
    'aaaaaaaaaaaa',
    'abcabcabcabc',
    '9876543210',
    'zyxwvutsrqpo',
    '123password',
    'firsatmeydani2026',
  ])('reddeder: %s', (p) => {
    expect(isCommonPassword(p)).toBe(true);
  });

  it.each([
    'cok-gizli-parola-1',
    'personel-parola-uzun-1',
    'mavi-bisiklet-yagmur-7',
    'Kx9!vR2#pL4m',
    'galatasaray ve deniz kenari',
  ])('kabul eder: %s', (p) => {
    expect(isCommonPassword(p)).toBe(false);
  });

  it('Türkçe karakterleri sadeleştirir', () => {
    expect(normalizePasswordForCheck(' ŞİFRE Çğüöı ')).toBe('sifre cguoi');
  });
});
