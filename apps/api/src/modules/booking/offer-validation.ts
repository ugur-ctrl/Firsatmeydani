import { ProblemException } from '../../common/problem';
import { localDate } from '../../common/time';
import type {
  CanonicalFlightOffer,
  CanonicalOffer,
  CanonicalRoomOffer,
} from '../normalization/canonical.types';
import { isDomestic } from '../provider-adapters/mock/reference-data';
import type { CreateBookingInput } from './booking.schemas';

type Issue = { path: string; message: string };

function fail(errors: Issue[]): never {
  throw new ProblemException(
    422,
    'VALIDATION_ERROR',
    'İstek doğrulanamadı',
    'Yolcu/misafir bilgileri teklifle uyuşmuyor.',
    { errors },
  );
}

/** Yaş (tam yıl) — `on` gününde. */
export function ageOn(birthDate: string, on: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = on.split('-').map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age;
}

/** Yolcu/misafir bilgilerini teklifin yolcu bileşimi ve kurallarıyla karşılaştırır (422). */
export function validateAgainstOffer(input: CreateBookingInput, offer: CanonicalOffer): void {
  if (offer.productType === 'FLIGHT') validateFlight(input, offer);
  else validateRoom(input, offer);
}

function validateFlight(input: CreateBookingInput, offer: CanonicalFlightOffer): void {
  const errors: Issue[] = [];
  if (!input.travellers?.length)
    fail([{ path: 'travellers', message: 'Uçuş için yolcu bilgisi zorunlu.' }]);
  if (input.guests)
    errors.push({ path: 'guests', message: 'Uçuş teklifinde misafir alanı kullanılmaz.' });
  const counts = { ADT: 0, CHD: 0, INF: 0 };
  const depDay = localDate(
    offer.departureAt,
    offer.segments[0]?.departureTimeZone ?? 'Europe/Istanbul',
  );
  const international = offer.segments.some((s) => !isDomestic(s.origin, s.destination));
  input.travellers!.forEach((t, i) => {
    counts[t.type]++;
    const age = ageOn(t.birthDate, depDay);
    if (t.birthDate > depDay || age < 0) {
      errors.push({ path: `travellers.${i}.birthDate`, message: 'Doğum tarihi geçersiz.' });
    } else if (t.type === 'ADT' && age < 12) {
      errors.push({
        path: `travellers.${i}.type`,
        message: 'Yetişkin yolcu uçuş tarihinde 12 yaşından büyük olmalı.',
      });
    } else if (t.type === 'CHD' && (age < 2 || age > 11)) {
      errors.push({
        path: `travellers.${i}.type`,
        message: 'Çocuk yolcu uçuş tarihinde 2–11 yaşında olmalı.',
      });
    } else if (t.type === 'INF' && age > 1) {
      errors.push({
        path: `travellers.${i}.type`,
        message: 'Bebek yolcu uçuş tarihinde 2 yaşından küçük olmalı.',
      });
    }
    if (international) {
      if (!t.passport) {
        errors.push({
          path: `travellers.${i}.passport`,
          message: 'Dış hat uçuşta pasaport bilgisi zorunlu.',
        });
      } else if (t.passport.expiryDate <= depDay) {
        errors.push({
          path: `travellers.${i}.passport.expiryDate`,
          message: 'Pasaport uçuş tarihinde geçerli olmalı.',
        });
      }
    }
  });
  const p = offer.passengers;
  if (counts.ADT !== p.adults || counts.CHD !== p.children || counts.INF !== p.infants) {
    errors.push({
      path: 'travellers',
      message: `Yolcu bileşimi teklifle uyuşmuyor (beklenen: ${p.adults} yetişkin, ${p.children} çocuk, ${p.infants} bebek).`,
    });
  }
  if (errors.length) fail(errors);
}

function validateRoom(input: CreateBookingInput, offer: CanonicalRoomOffer): void {
  const errors: Issue[] = [];
  if (!input.guests?.length)
    fail([{ path: 'guests', message: 'Otel için misafir bilgisi zorunlu.' }]);
  if (input.travellers)
    errors.push({ path: 'travellers', message: 'Otel teklifinde yolcu alanı kullanılmaz.' });
  const adults = input.guests!.filter((g) => g.type === 'ADULT').length;
  const children = input.guests!.filter((g) => g.type === 'CHILD');
  const expectedAges = [...offer.occupancy.childAges].sort((a, b) => a - b);
  const givenAges = children.map((c) => c.age ?? -1).sort((a, b) => a - b);
  if (
    adults !== offer.occupancy.adults ||
    JSON.stringify(expectedAges) !== JSON.stringify(givenAges)
  ) {
    errors.push({
      path: 'guests',
      message: `Misafir bileşimi teklifle uyuşmuyor (beklenen: ${offer.occupancy.adults} yetişkin, çocuk yaşları: ${expectedAges.join(', ') || 'yok'}).`,
    });
  }
  if (errors.length) fail(errors);
}

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function shortDate(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Kısa Türkçe özet, ör. "IST → AYT, 7 Oca 2027, 1 yetişkin". PII içermez. */
export function bookingSummary(offer: CanonicalOffer, hotelName?: string): string {
  if (offer.productType === 'FLIGHT') {
    const day = localDate(
      offer.departureAt,
      offer.segments[0]?.departureTimeZone ?? 'Europe/Istanbul',
    );
    const p = offer.passengers;
    const pax = [
      `${p.adults} yetişkin`,
      p.children ? `${p.children} çocuk` : '',
      p.infants ? `${p.infants} bebek` : '',
    ]
      .filter(Boolean)
      .join(', ');
    return `${offer.origin} → ${offer.destination}, ${shortDate(day)}, ${pax}`;
  }
  const kids = offer.occupancy.childAges.length;
  return `${hotelName ?? 'Otel'}, ${shortDate(offer.checkIn)} – ${shortDate(offer.checkOut)}, ${offer.nights} gece, ${offer.occupancy.adults} yetişkin${kids ? `, ${kids} çocuk` : ''}`;
}
