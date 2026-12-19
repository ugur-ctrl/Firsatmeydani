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
