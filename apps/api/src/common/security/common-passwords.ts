/**
 * Çevrimdışı "yaygın/sızmış parola" denetimi (ASVS V2.1.7). Dış servise (ör. HIBP) istek atılmaz: küçük bir
 * liste depoda tutulur. Liste; kamuya açık "en yaygın parolalar" derlemelerinden ve Türkçe kullanımda sık
 * görülen kalıplardan (takım/şehir/yıl, "sifre"/"parola") seçilmiş örneklerdir. Ayrıca kaba kalıplar
 * reddedilir: tek karakter tekrarı, kısa birimin tekrarı, ardışık rakam/harf dizisi ve listedeki bir sözcüğün
 * sonuna yalnız rakam/simge eklenmiş hali (ör. "galatasaray2024!").
 *
 * Bu bir tam sızıntı veritabanı değildir; üretimde daha geniş bir çevrimdışı liste (ör. k-anonim indirilmiş
 * önek dosyaları) değerlendirilebilir — dış servis kararı Uğur onayı ister.
 */

/** Tam eşleşme (küçük harf, Türkçe karakterler sadeleştirilmiş). */
const COMMON: readonly string[] = [
  // Uluslararası en yaygın listeler (10+ karakter ya da 10+ karaktere tamamlanmış biçimler)
  '1234567890',
  '0987654321',
  '12345678910',
  '123456789a',
  'a123456789',
  '1234567890a',
  'qwertyuiop',
  'qwertyuiop1',
  'qwertyuiop123',
  'asdfghjkl1',
  'asdfghjkl123',
  'zxcvbnm123',
  '1q2w3e4r5t',
  '1q2w3e4r5t6y',
  '1qaz2wsx3edc',
  '1qazxsw23edc',
  'qazwsxedcrfv',
  'zaq12wsxcde3',
  'qwerty12345',
  'qwerty123456',
  'qwerty1234567',
  'qwer1234asdf',
  '1234qwerasdf',
  '123qweasdzxc',
  'qweasdzxc123',
  'password12',
  'password123',
  'password1234',
  'password12345',
  'password123!',
  'passw0rd123',
  'p@ssw0rd123',
  'p@ssword123',
  'iloveyou12',
  'iloveyou123',
  'princess123',
  'sunshine123',
  'football123',
  'baseball123',
  'superman123',
  'starwars123',
  'whatever123',
  'trustno1234',
  'letmein1234',
  'welcome1234',
  'welcome123!',
  'administrator',
  'administrator1',
  'admin123456',
  'admin12345678',
  'changeme123',
  'chocolate123',
  'abcdefghij',
  'abcdefghijk',
  'abc1234567',
  'abcd123456',
  'abcdef123456',
  'q1w2e3r4t5',
  'q1w2e3r4t5y6',
  'a1b2c3d4e5',
  '1a2b3c4d5e',
  'aa12345678',
  'zaq1zaq1zaq1',
  'monkey123456',
  'dragon123456',
  'master123456',
  'michael1234',
  'jennifer123',
  'qwerty123qwerty',
  'myspace123',
  'computer123',
  'internet123',
  'samsung123456',
  'blink182182',
  'liverpool123',
  'arsenal1234',
  'chelsea1234',
  'manchester123',
  'barcelona123',
  'realmadrid123',
  // Türkçe kullanımda yaygın kalıplar
  'sifre12345',
  'sifre123456',
  'sifre1234567',
  'sifresifre',
  'parola1234',
  'parola12345',
  'parola123456',
  'parolaparola',
  'sifrem12345',
  'benimsifrem',
  'yenisifre123',
  'galatasaray',
  'galatasaray1905',
  'galatasaray123',
  'fenerbahce',
  'fenerbahce1907',
  'fenerbahce123',
  'besiktas1903',
  'besiktas12345',
  'trabzonspor',
  'trabzonspor61',
  'bursaspor16',
  'istanbul34',
  'istanbul1453',
  'istanbul123',
  'istanbul34ist',
  'ankara0606',
  'ankara06123',
  'izmir353535',
  'turkiye1923',
  'turkiye123',
  'ataturk1881',
  'ataturk1923',
  'mustafakemal',
  'mustafakemal1881',
  'cumhuriyet1923',
  'seniseviyorum',
  'askimbenim',
  'canimbenim',
  'allahbirdir',
  'bismillah123',
  'elifelif123',
  'mehmet12345',
  'ahmet123456',
  'mustafa1234',
  'ayse123456',
  'fatma123456',
  'emre1234567',
  'burak123456',
  'murat123456',
  '12345abcde',
  '12345qwert',
  '123456qwerty',
  'qwerty12345678',
  // Ürünle ilgili tahmin edilebilir parolalar
  'firsatmeydani',
  'firsatmeydani1',
  'firsatmeydani123',
  'meydanfirsat',
  'ucuzucak123',
  'tatil123456',
];

/**
 * Sonuna rakam/simge eklenerek çeşitlenen kök sözcükler. Parolanın sonundaki rakam/simgeler atıldığında
 * kalan kök bunlardan biriyse parola reddedilir (ör. "password2024!", "fenerbahce19077").
 */
const STEMS: readonly string[] = [
  'password',
  'passw0rd',
  'p@ssw0rd',
  'p@ssword',
  'qwerty',
  'qwertyuiop',
  'asdfgh',
  'asdfghjkl',
  'zxcvbnm',
  'iloveyou',
  'welcome',
  'letmein',
  'admin',
  'administrator',
  'monkey',
  'dragon',
  'football',
  'sunshine',
  'princess',
  'superman',
  'sifre',
  'sifrem',
  'parola',
  'parolam',
  'galatasaray',
  'fenerbahce',
  'besiktas',
  'trabzonspor',
  'istanbul',
  'ankara',
  'izmir',
  'turkiye',
  'ataturk',
  'firsatmeydani',
  'firsat',
  'tatil',
  'ucuzucak',
];

const COMMON_SET: ReadonlySet<string> = new Set(COMMON);
const STEM_SET: ReadonlySet<string> = new Set(STEMS);

const TR_FOLD: Record<string, string> = {
  ı: 'i',
  İ: 'i',
  ş: 's',
  Ş: 's',
  ğ: 'g',
  Ğ: 'g',
  ü: 'u',
  Ü: 'u',
  ö: 'o',
  Ö: 'o',
  ç: 'c',
  Ç: 'c',
};

/** Karşılaştırma biçimi: Türkçe harfler sadeleştirilir, küçük harfe çevrilir, baş/son boşluk atılır. */
export function normalizePasswordForCheck(password: string): string {
  return password
    .trim()
    .replace(/[ıİşŞğĞüÜöÖçÇ]/g, (c) => TR_FOLD[c] ?? c)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

const SEQUENCES = [
  '0123456789',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
];

function isSequential(p: string): boolean {
  if (p.length < 4) return false;
  for (const seq of SEQUENCES) {
    const doubled = seq + seq;
    const rev = [...doubled].reverse().join('');
    if (doubled.includes(p) || rev.includes(p)) return true;
  }
  return false;
}

/** Parola yaygın/sızmış listede veya kaba bir kalıpta mı? */
export function isCommonPassword(password: string): boolean {
  const p = normalizePasswordForCheck(password);
  if (COMMON_SET.has(p)) return true;
  // Tek karakter veya 1–4 karakterlik birimin tekrarı (ör. "aaaaaaaaaa", "abcabcabcabc", "12121212121").
  if (/^(.{1,4})\1+$/.test(p)) return true;
  if (isSequential(p)) return true;
  const stem = p.replace(/[0-9!@#$%^&*()_+\-=.,?;:'"\s]+$/, '');
  if (stem.length >= 4 && stem !== p && (STEM_SET.has(stem) || COMMON_SET.has(stem))) return true;
  // Başa rakam eklenmiş kökler (ör. "123password").
  const lead = p.replace(/^[0-9!@#$%^&*()_+\-=.,?;:'"\s]+/, '');
  if (lead.length >= 4 && lead !== p && (STEM_SET.has(lead) || COMMON_SET.has(lead))) return true;
  return false;
}

export const COMMON_PASSWORD_MESSAGE =
  'Bu parola çok yaygın veya kolay tahmin edilebilir; lütfen daha özgün bir parola seçin.';
