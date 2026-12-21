import type { Contact, Guest, PaxType, Traveller } from '@firsatmeydani/api-client';
import { tr } from '@/i18n/tr';
import { isValidDay, type Day } from './dates';

/** Sözleşme: ADT 12+, CHD 2–11, INF 0–1 (uçuş tarihindeki yaşa göre). */
export function paxTypeForAge(age: number): PaxType {
  if (age < 2) return 'INF';
  if (age < 12) return 'CHD';
  return 'ADT';
}

export const PAX_LABEL: Record<PaxType, string> = tr.pax.label;

/** Tam yıl olarak yaş: doğum günü `on` tarihinde dolmuşsa sayılır. */
export function ageOn(birthDate: Day, on: Day): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = on.split('-').map(Number);
  let age = y! - by!;
  if (m! < bm! || (m === bm && d! < bd!)) age -= 1;
  return age;
}

/** T.C. kimlik numarası algoritması (11 hane, ilk hane ≠ 0, 10. ve 11. hane kontrol). */
export function isValidTcKimlik(value: string): boolean {
  if (!/^[1-9][0-9]{10}$/.test(value)) return false;
  const d = value.split('').map(Number);
  const odd = d[0]! + d[2]! + d[4]! + d[6]! + d[8]!;
  const even = d[1]! + d[3]! + d[5]! + d[7]!;
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d[9] === d10 && d[10] === d11;
}

const NAME_RE = /^[A-Za-zÇĞİÖŞÜÂÎÛçğıöşüâîû' -]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^\+[1-9][0-9]{7,14}$/;

/** "0555 111 22 33", "555 111 2233", "+90 555..." → "+905551112233" (TR varsayılan). */
export function normalizePhone(input: string): string {
  const digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  if (digits.startsWith('0')) return `+90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('5')) return `+90${digits}`;
  return digits ? `+${digits}` : '';
}

export type FieldErrors = Partial<Record<string, string>>;

export interface TravellerDraft {
  type: PaxType;
  firstName: string;
  lastName: string;
  birthDate: string;
  gender?: 'F' | 'M' | 'X';
  nationalId?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportCountry?: string;
  nationality?: string;
}

export interface TravellerContext {
  /** Uçuşun yerel takvim günü (yaş buna göre hesaplanır). */
  travelDate: Day;
  international: boolean;
  /** Bugün (TR) — gelecekteki doğum tarihini reddetmek için */
  today: Day;
}

function validateName(value: string, label: string, errors: FieldErrors, key: string) {
  const v = value.trim();
  if (!v) errors[key] = tr.validation.required(label);
  else if (v.length > 60) errors[key] = tr.validation.tooLong(label);
  else if (!NAME_RE.test(v)) errors[key] = tr.validation.nameChars(label);
}

/** Yolcu formu doğrulaması (Traveller şeması + yaş ↔ yolcu tipi + dış hatta pasaport). */
export function validateTraveller(t: TravellerDraft, ctx: TravellerContext): FieldErrors {
  const errors: FieldErrors = {};
  validateName(t.firstName, tr.bookingForm.firstName, errors, 'firstName');
  validateName(t.lastName, tr.bookingForm.lastName, errors, 'lastName');

  if (!t.birthDate) errors.birthDate = tr.validation.birthRequired;
  else if (!isValidDay(t.birthDate)) errors.birthDate = tr.validation.birthInvalid;
  else if (t.birthDate > ctx.today) errors.birthDate = tr.validation.birthFuture;
  else {
    const age = ageOn(t.birthDate, ctx.travelDate);
    const expected = paxTypeForAge(age);
    if (expected !== t.type) {
      errors.birthDate = tr.validation.paxMismatch(
        age,
        PAX_LABEL[expected].toLocaleLowerCase('tr-TR'),
        PAX_LABEL[t.type].toLocaleLowerCase('tr-TR'),
      );
    }
  }

  if (t.nationalId && !isValidTcKimlik(t.nationalId)) {
    errors.nationalId = tr.validation.nationalId;
  }

  if (ctx.international) {
    const num = (t.passportNumber ?? '').trim();
    if (!num) errors.passportNumber = tr.validation.passportRequired;
    else if (!/^[A-Za-z0-9]{5,20}$/.test(num)) errors.passportNumber = tr.validation.passportFormat;
    const exp = t.passportExpiry ?? '';
    if (!exp) errors.passportExpiry = tr.validation.passportExpiryRequired;
    else if (!isValidDay(exp)) errors.passportExpiry = tr.validation.dateInvalid;
    else if (exp < ctx.travelDate) errors.passportExpiry = tr.validation.passportExpired;
    const c = (t.passportCountry ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) errors.passportCountry = tr.validation.countryCode;
  }
  return errors;
}

export function toTraveller(t: TravellerDraft, international: boolean): Traveller {
  const out: Traveller = {
    type: t.type,
    firstName: t.firstName.trim(),
    lastName: t.lastName.trim(),
    birthDate: t.birthDate,
  };
  if (t.gender) out.gender = t.gender;
  if (t.nationalId) out.nationalId = t.nationalId;
  if (t.nationality) out.nationality = t.nationality.toUpperCase();
  if (international) {
    out.passport = {
      number: (t.passportNumber ?? '').trim().toUpperCase(),
      expiryDate: t.passportExpiry ?? '',
      issuingCountry: (t.passportCountry ?? '').trim().toUpperCase(),
    };
  }
  return out;
}

export interface GuestDraft {
  type: 'ADULT' | 'CHILD';
  firstName: string;
  lastName: string;
  age?: number;
}

export function validateGuest(g: GuestDraft): FieldErrors {
  const errors: FieldErrors = {};
  validateName(g.firstName, tr.bookingForm.firstName, errors, 'firstName');
  validateName(g.lastName, tr.bookingForm.lastName, errors, 'lastName');
  if (g.type === 'CHILD' && (g.age === undefined || g.age < 0 || g.age > 17)) {
    errors.age = tr.validation.childAge;
  }
  return errors;
}

export function toGuest(g: GuestDraft): Guest {
  const out: Guest = { type: g.type, firstName: g.firstName.trim(), lastName: g.lastName.trim() };
  if (g.type === 'CHILD' && g.age !== undefined) out.age = g.age;
  return out;
}

export function validateContact(c: { email: string; phone: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!EMAIL_RE.test(c.email.trim())) errors.email = tr.validation.email;
  if (!PHONE_RE.test(normalizePhone(c.phone))) errors.phone = tr.validation.phone;
  return errors;
}

export function toContact(c: { email: string; phone: string }): Contact {
  return { email: c.email.trim(), phone: normalizePhone(c.phone) };
}

/** "15.01.1990" veya "1990-01-15" → "1990-01-15"; geçersizse girdi aynen döner. */
export function parseTrDate(input: string): string {
  const s = input.trim();
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return s;
}

/**
 * Yazarken GG.AA.YYYY maskesi (FG-14): "05031990" → "05.03.1990". Kullanıcı ayırıcıyı kendisi farklı yere
 * koyduysa ("5.3.1990") metne dokunulmaz; `parseTrDate` o biçimi de kabul eder.
 */
export function maskTrDate(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  const masked =
    digits.slice(0, 2) +
    (digits.length > 2 ? `.${digits.slice(2, 4)}` : '') +
    (digits.length > 4 ? `.${digits.slice(4, 8)}` : '');
  if (!/[^\d]/.test(input)) return masked;
  if (input === masked || input === `${masked}.`) return input;
  return input.replace(/[^\d./-]/g, '').slice(0, 10);
}

export function formatTrDate(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : day;
}

export function hasErrors(e: FieldErrors): boolean {
  return Object.values(e).some(Boolean);
}
