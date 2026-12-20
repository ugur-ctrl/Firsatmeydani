/**
 * Loglarda PII maskeleme. Log satırına nesne yazılacaksa önce `redactPii` uygulanır; e-posta ve telefon
 * için kısmi maskeleme yapılır. Kart verisi sistemde hiç bulunmaz.
 */
const PII_KEYS = new Set([
  'firstname',
  'lastname',
  'fullname',
  'birthdate',
  'passport',
  'number',
  'nationalid',
  'phone',
  'email',
  'contact',
  'travellers',
  'guests',
  'note',
  'password',
  'refreshtoken',
  'accesstoken',
  'guestaccesstoken',
]);

export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return '***';
  return `${user.slice(0, 1)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  return phone.length <= 4 ? '***' : `${'*'.repeat(phone.length - 2)}${phone.slice(-2)}`;
}

export function redactPii(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => redactPii(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const key = k.toLowerCase();
    if (key === 'email' && typeof v === 'string') out[k] = maskEmail(v);
    else if (key === 'phone' && typeof v === 'string') out[k] = maskPhone(v);
    else if (PII_KEYS.has(key)) out[k] = '[MASKELENDİ]';
    else out[k] = redactPii(v, depth + 1);
  }
  return out;
}

const EMAIL_RE = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const PHONE_RE = /\+?\d[\d\s()-]{8,}\d/g;
const TCKN_RE = /\b[1-9]\d{10}\b/g;

/**
 * Serbest metindeki PII'yi maskeler (log mesajları, personel notları): e-posta kısmi, telefon ve 11 haneli
 * kimlik numarası tamamen. Kesin bir PII tespiti değildir; ek önlem olarak kullanılır.
 */
export function maskText(text: string): string {
  return text
    .replace(EMAIL_RE, (_m, first: string, domain: string) => `${first}***@${domain}`)
    .replace(TCKN_RE, '[KİMLİK NO]')
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, '').length >= 10 ? '[TELEFON]' : m));
}
