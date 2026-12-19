import type { CreateBookingRequest, OfferDetail, PaxType } from '@firsatmeydani/api-client';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, Notice, Row, T, TextField } from '@/components/ui';
import { isInternationalRoute } from '@/data/airports';
import { todayTR } from '@/lib/dates';
import {
  PAX_LABEL,
  formatTrDate,
  hasErrors,
  parseTrDate,
  toContact,
  toGuest,
  toTraveller,
  validateContact,
  validateGuest,
  validateTraveller,
  type FieldErrors,
  type GuestDraft,
  type TravellerDraft,
} from '@/lib/pax';
import { colors, spacing } from '@/theme/tokens';

function initialTravellers(d: OfferDetail): TravellerDraft[] {
  if (d.productType !== 'FLIGHT') return [];
  const p = d.offer.passengers;
  const make = (type: PaxType, n: number) =>
    Array.from({ length: n }, () => ({ type, firstName: '', lastName: '', birthDate: '' }));
  return [...make('ADT', p.adults), ...make('CHD', p.children), ...make('INF', p.infants)];
}

function initialGuests(d: OfferDetail): GuestDraft[] {
  if (d.productType !== 'HOTEL') return [];
  const o = d.offer.occupancy;
  return [
    ...Array.from({ length: o.adults }, () => ({ type: 'ADULT' as const, firstName: '', lastName: '' })),
    ...o.childAges.map((age) => ({ type: 'CHILD' as const, firstName: '', lastName: '', age })),
  ];
}

const GENDERS: { value: 'F' | 'M' | 'X'; label: string }[] = [
  { value: 'F', label: 'Kadın' },
  { value: 'M', label: 'Erkek' },
  { value: 'X', label: 'Belirtmek istemiyorum' },
];

/** Doğum tarihi gibi alanlar GG.AA.YYYY yazılır, içeride YYYY-MM-DD tutulur. */
function DateField({
  label,
  value,
  onChange,
  error,
  testID,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  testID: string;
}) {
  const [text, setText] = useState(value ? formatTrDate(value) : '');
  return (
    <TextField
      label={label}
      hint="GG.AA.YYYY"
      value={text}
      placeholder="GG.AA.YYYY"
      keyboardType="numbers-and-punctuation"
      inputMode="numeric"
      onChangeText={(t) => {
        setText(t);
        onChange(parseTrDate(t));
      }}
      error={error}
      testID={testID}
    />
  );
}

export interface BookingFormProps {
  detail: OfferDetail;
  defaultEmail?: string;
  submitting?: boolean;
  onSubmit: (body: CreateBookingRequest) => void;
  now?: Date;
}

export function BookingForm({ detail, defaultEmail, submitting, onSubmit, now }: BookingFormProps) {
  const today = todayTR(now);
  const isFlight = detail.productType === 'FLIGHT';
  const travelDate =
    detail.productType === 'FLIGHT'
      ? detail.offer.itinerary.departureLocal.slice(0, 10)
      : detail.offer.stay.checkIn;
  const international =
    detail.productType === 'FLIGHT' &&
    isInternationalRoute(detail.offer.itinerary.origin, detail.offer.itinerary.destination);

  const [travellers, setTravellers] = useState<TravellerDraft[]>(() => initialTravellers(detail));
  const [guests, setGuests] = useState<GuestDraft[]>(() => initialGuests(detail));
  const [contact, setContact] = useState({ email: defaultEmail ?? '', phone: '' });
  const [submitted, setSubmitted] = useState(false);

  const tErrors = useMemo(
    () => travellers.map((t) => validateTraveller(t, { travelDate, international, today })),
    [travellers, travelDate, international, today],
  );
  const gErrors = useMemo(() => guests.map(validateGuest), [guests]);
  const cErrors = useMemo(() => validateContact(contact), [contact]);
  const errorCount =
    tErrors.filter(hasErrors).length + gErrors.filter(hasErrors).length + (hasErrors(cErrors) ? 1 : 0);

  const show = (e: FieldErrors, k: string) => (submitted ? e[k] : undefined);
  const setT = (i: number, patch: Partial<TravellerDraft>) =>
    setTravellers((list) => list.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setG = (i: number, patch: Partial<GuestDraft>) =>
    setGuests((list) => list.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  const submit = () => {
    setSubmitted(true);
    if (errorCount > 0) return;
    const body: CreateBookingRequest = {
      offerId: detail.offer.offerId,
      contact: toContact(contact),
      ...(isFlight
        ? { travellers: travellers.map((t) => toTraveller(t, international)) }
        : { guests: guests.map(toGuest) }),
    };
    onSubmit(body);
  };

  return (
    <View style={{ gap: spacing.md }} testID="rezervasyon-formu">
      {isFlight ? (
        <Notice tone="info">
          {international
            ? 'Dış hat uçuşu: her yolcu için pasaport bilgisi zorunludur. Adlar pasaporttaki gibi yazılmalıdır.'
            : 'İç hat uçuşu: adları kimlikteki gibi yazın. T.C. kimlik numarası isteğe bağlıdır.'}
        </Notice>
      ) : null}

      {travellers.map((t, i) => {
        const e = tErrors[i]!;
        return (
          <Card key={`t${i}`}>
            <T variant="heading" accessibilityRole="header">
              {i + 1}. yolcu · {PAX_LABEL[t.type]}
            </T>
            <TextField label="Ad" value={t.firstName} onChangeText={(v) => setT(i, { firstName: v })} error={show(e, 'firstName')} autoComplete="given-name" testID={`yolcu-${i}-ad`} />
            <TextField label="Soyad" value={t.lastName} onChangeText={(v) => setT(i, { lastName: v })} error={show(e, 'lastName')} autoComplete="family-name" testID={`yolcu-${i}-soyad`} />
            <DateField label="Doğum tarihi" value={t.birthDate} onChange={(v) => setT(i, { birthDate: v })} error={show(e, 'birthDate')} testID={`yolcu-${i}-dogum`} />
            <T variant="bodyStrong">Cinsiyet (isteğe bağlı)</T>
            <Row wrap>
              {GENDERS.map((g) => (
                <Chip key={g.value} label={g.label} selected={t.gender === g.value} onPress={() => setT(i, { gender: t.gender === g.value ? undefined : g.value })} />
              ))}
            </Row>
            {international ? (
              <>
                <TextField label="Pasaport numarası" value={t.passportNumber ?? ''} onChangeText={(v) => setT(i, { passportNumber: v })} autoCapitalize="characters" error={show(e, 'passportNumber')} testID={`yolcu-${i}-pasaport`} />
                <DateField label="Pasaport geçerlilik tarihi" value={t.passportExpiry ?? ''} onChange={(v) => setT(i, { passportExpiry: v })} error={show(e, 'passportExpiry')} testID={`yolcu-${i}-pasaport-gecerlilik`} />
                <TextField label="Pasaportu veren ülke" hint="2 harfli kod, ör. TR" value={t.passportCountry ?? ''} onChangeText={(v) => setT(i, { passportCountry: v, nationality: v })} autoCapitalize="characters" maxLength={2} error={show(e, 'passportCountry')} testID={`yolcu-${i}-pasaport-ulke`} />
              </>
            ) : (
              <TextField label="T.C. kimlik numarası (isteğe bağlı)" value={t.nationalId ?? ''} onChangeText={(v) => setT(i, { nationalId: v.replace(/\D/g, '') || undefined })} keyboardType="number-pad" maxLength={11} error={show(e, 'nationalId')} testID={`yolcu-${i}-tckn`} />
            )}
          </Card>
        );
      })}

      {guests.map((g, i) => {
        const e = gErrors[i]!;
        return (
          <Card key={`g${i}`}>
            <T variant="heading" accessibilityRole="header">
              {i + 1}. konuk · {g.type === 'ADULT' ? 'Yetişkin' : `Çocuk (${g.age} yaş)`}
            </T>
            <TextField label="Ad" value={g.firstName} onChangeText={(v) => setG(i, { firstName: v })} error={show(e, 'firstName')} testID={`konuk-${i}-ad`} />
            <TextField label="Soyad" value={g.lastName} onChangeText={(v) => setG(i, { lastName: v })} error={show(e, 'lastName')} testID={`konuk-${i}-soyad`} />
            {show(e, 'age') ? <T color={colors.danger}>{e.age}</T> : null}
          </Card>
        );
      })}

      <Card>
        <T variant="heading" accessibilityRole="header">
          İletişim bilgileri
        </T>
        <T variant="small" color={colors.inkMuted}>
          Rezervasyon durumu ve belgeler bu adrese gönderilir (test sürümünde e-posta gerçekten gönderilmez).
        </T>
        <TextField label="E-posta" value={contact.email} onChangeText={(v) => setContact({ ...contact, email: v })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={show(cErrors, 'email')} testID="iletisim-eposta" />
        <TextField label="Cep telefonu" hint="ör. 0555 123 45 67" value={contact.phone} onChangeText={(v) => setContact({ ...contact, phone: v })} keyboardType="phone-pad" autoComplete="tel" error={show(cErrors, 'phone')} testID="iletisim-telefon" />
      </Card>

      {submitted && errorCount > 0 ? (
        <Notice tone="danger" testID="form-hata-ozeti">
          {`${errorCount} bölümde düzeltilmesi gereken bilgi var. Kırmızı işaretli alanları kontrol edin.`}
        </Notice>
      ) : null}
      <Button
        label="Fiyatı teyit et ve devam et"
        accessibilityHint="Sağlayıcıda güncel fiyat teyit edilir; fiyat değiştiyse onayınız istenir"
        onPress={submit}
        loading={submitting}
        testID="rezervasyon-olustur"
      />
    </View>
  );
}
