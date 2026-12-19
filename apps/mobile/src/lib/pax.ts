import type { Contact, Guest, PaxType, Traveller } from '@firsatmeydani/api-client';
import { isValidDay, type Day } from './dates';

/** Sözleşme: ADT 12+, CHD 2–11, INF 0–1 (uçuş tarihindeki yaşa göre). */
export function paxTypeForAge(age: number): PaxType {
  if (age < 2) return 'INF';
  if (age < 12) return 'CHD';
  return 'ADT';
}

export const PAX_LABEL: Record<PaxType, string> = {
  ADT: 'Yetişkin (12+ yaş)',
  CHD: 'Çocuk (2–11 yaş)',
  INF: 'Bebek (0–1 yaş, kucakta)',
};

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
  if (!v) errors[key] = `${label} zorunlu.`;
  else if (v.length > 60) errors[key] = `${label} en fazla 60 karakter olabilir.`;
  else if (!NAME_RE.test(v)) errors[key] = `${label} yalnız harf, boşluk, kesme ve tire içerebilir.`;
}

/** Yolcu formu doğrulaması (Traveller şeması + yaş ↔ yolcu tipi + dış hatta pasaport). */
export function validateTraveller(t: TravellerDraft, ctx: TravellerContext): FieldErrors {
  const errors: FieldErrors = {};
  validateName(t.firstName, 'Ad', errors, 'firstName');
  validateName(t.lastName, 'Soyad', errors, 'lastName');

  if (!t.birthDate) errors.birthDate = 'Doğum tarihi zorunlu (GG.AA.YYYY).';
  else if (!isValidDay(t.birthDate)) errors.birthDate = 'Geçerli bir doğum tarihi girin (GG.AA.YYYY).';
  else if (t.birthDate > ctx.today) errors.birthDate = 'Doğum tarihi gelecekte olamaz.';
  else {
    const age = ageOn(t.birthDate, ctx.travelDate);
    const expected = paxTypeForAge(age);
    if (expected !== t.type) {
      errors.birthDate = `Uçuş tarihinde ${age} yaşında olacak; bu yolcu ${PAX_LABEL[expected].toLowerCase()} sayılır, ancak bu alan ${PAX_LABEL[t.type].toLowerCase()} için. Yolcu sayılarını aramada düzeltin.`;
    }
  }

  if (t.nationalId && !isValidTcKimlik(t.nationalId)) {
    errors.nationalId = 'T.C. kimlik numarası geçersiz.';
  }

  if (ctx.international) {
    const num = (t.passportNumber ?? '').trim();
    if (!num) errors.passportNumber = 'Dış hat uçuşlarda pasaport numarası zorunlu.';
    else if (!/^[A-Za-z0-9]{5,20}$/.test(num))
      errors.passportNumber = 'Pasaport numarası 5–20 harf/rakam olmalı.';
    const exp = t.passportExpiry ?? '';
    if (!exp) errors.passportExpiry = 'Pasaport geçerlilik tarihi zorunlu.';
    else if (!isValidDay(exp)) errors.passportExpiry = 'Geçerli bir tarih girin (GG.AA.YYYY).';
    else if (exp < ctx.travelDate)
      errors.passportExpiry = 'Pasaportun süresi uçuş tarihinden önce doluyor.';
    const c = (t.passportCountry ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) errors.passportCountry = 'Veren ülke 2 harfli kod olmalı (ör. TR).';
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
  validateName(g.firstName, 'Ad', errors, 'firstName');
  validateName(g.lastName, 'Soyad', errors, 'lastName');
  if (g.type === 'CHILD' && (g.age === undefined || g.age < 0 || g.age > 17)) {
    errors.age = 'Çocuk konuğun yaşı 0–17 arasında olmalı.';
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
  if (!EMAIL_RE.test(c.email.trim())) errors.email = 'Geçerli bir e-posta adresi girin.';
  if (!PHONE_RE.test(normalizePhone(c.phone)))
    errors.phone = 'Geçerli bir cep telefonu girin (ör. 0555 123 45 67).';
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

export function formatTrDate(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : day;
}

export function hasErrors(e: FieldErrors): boolean {
  return Object.values(e).some(Boolean);
}
