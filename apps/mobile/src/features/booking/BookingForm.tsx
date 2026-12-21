import type { CreateBookingRequest, OfferDetail, PaxType } from '@firsatmeydani/api-client';
import { type RefObject, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Platform,
  Pressable,
  type HostInstance,
  type ScrollViewInstance,
  type TextInputInstance,
  View,
} from 'react-native';
import { Button, Card, Chip, focusRing, Notice, Row, T, TextField } from '@/components/ui';
import { isInternationalRoute } from '@/data/airports';
import { tr } from '@/i18n/tr';
import { todayTR } from '@/lib/dates';
import {
  PAX_LABEL,
  formatTrDate,
  hasErrors,
  maskTrDate,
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
import { MIN_TOUCH, colors, spacing } from '@/theme/tokens';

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
    ...Array.from({ length: o.adults }, () => ({
      type: 'ADULT' as const,
      firstName: '',
      lastName: '',
    })),
    ...o.childAges.map((age) => ({ type: 'CHILD' as const, firstName: '', lastName: '', age })),
  ];
}

const GENDERS: { value: 'F' | 'M' | 'X'; label: string }[] = (['F', 'M', 'X'] as const).map(
  (value) => ({ value, label: tr.bookingForm.genders[value] }),
);

/** Doğum tarihi otomatik doldurma: native "birthdate-full", web'de HTML `bday` (FG-14). */
const BIRTHDATE_AUTOCOMPLETE = Platform.select({
  web: 'bday',
  default: 'birthdate-full',
}) as 'birthdate-full';

/**
 * Doğum tarihi gibi alanlar GG.AA.YYYY yazılır, içeride YYYY-MM-DD tutulur. Biçim ipucu etiketin altında bir
 * kez görünür (yer tutucu yok); yazarken noktalar otomatik eklenir (FG-14).
 */
function DateField({
  label,
  value,
  onChange,
  error,
  testID,
  birthDate,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  testID: string;
  birthDate?: boolean;
  inputRef?: (el: TextInputInstance | null) => void;
}) {
  const [text, setText] = useState(value ? formatTrDate(value) : '');
  return (
    <TextField
      label={label}
      hint={tr.bookingForm.dateHint}
      value={text}
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={10}
      autoComplete={birthDate ? BIRTHDATE_AUTOCOMPLETE : 'off'}
      onChangeText={(t) => {
        const masked = maskTrDate(t);
        setText(masked);
        onChange(parseTrDate(masked));
      }}
      error={error}
      testID={testID}
      inputRef={inputRef}
    />
  );
}

/** Hata özetindeki bölüm bağlantısı. */
function SectionLink({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={tr.bookingForm.errorLinkA11y(label)}
      onPress={onPress}
      testID={testID}
      style={(st) => [{ minHeight: MIN_TOUCH, justifyContent: 'center' }, focusRing(st)]}
    >
      <T color={colors.danger} variant="bodyStrong" style={{ textDecorationLine: 'underline' }}>
        {label}
      </T>
    </Pressable>
  );
}

/** Bölümlerin alan sırası: özetteki bağlantı ilk hatalı alana odaklanır. */
const TRAVELLER_FIELDS = [
  'firstName',
  'lastName',
  'birthDate',
  'passportNumber',
  'passportExpiry',
  'passportCountry',
  'nationalId',
] as const;
const GUEST_FIELDS = ['firstName', 'lastName'] as const;
const CONTACT_FIELDS = ['email', 'phone'] as const;

/** Bölümdeki ilk hatalı alanın adı (alan sırasına göre). */
export function firstInvalidField(
  errors: FieldErrors,
  order: readonly string[],
): string | undefined {
  return order.find((f) => errors[f]);
}

export interface BookingFormProps {
  detail: OfferDetail;
  defaultEmail?: string;
  submitting?: boolean;
  onSubmit: (body: CreateBookingRequest) => void;
  now?: Date;
  /** Ekranın ScrollView'u: hatalı gönderimde başa, özet bağlantısında bölüme kaydırmak için (FG-02). */
  scrollRef?: RefObject<ScrollViewInstance | null>;
}

export function BookingForm({
  detail,
  defaultEmail,
  submitting,
  onSubmit,
  now,
  scrollRef,
}: BookingFormProps) {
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
    tErrors.filter(hasErrors).length +
    gErrors.filter(hasErrors).length +
    (hasErrors(cErrors) ? 1 : 0);

  const show = (e: FieldErrors, k: string) => (submitted ? e[k] : undefined);

  // FG-02: özet, bölüm konumları ve alan referansları.
  const summaryRef = useRef<HostInstance>(null);
  const formY = useRef(0);
  const sectionY = useRef(new Map<string, number>());
  const fields = useRef(new Map<string, TextInputInstance | null>());
  const reg = (key: string) => (el: TextInputInstance | null) => {
    fields.current.set(key, el);
  };
  const onSection = (key: string) => (y: number) => sectionY.current.set(key, y);

  const sections = [
    ...travellers.map((t, i) => ({
      key: `t${i}`,
      title: tr.bookingForm.travellerTitle(i + 1, PAX_LABEL[t.type]),
      errors: tErrors[i]!,
      order: TRAVELLER_FIELDS as readonly string[],
    })),
    ...guests.map((g, i) => ({
      key: `g${i}`,
      title: tr.bookingForm.guestTitle(
        i + 1,
        g.type === 'ADULT' ? tr.bookingForm.guestAdult : tr.bookingForm.guestChild(g.age),
      ),
      errors: gErrors[i]!,
      order: GUEST_FIELDS as readonly string[],
    })),
    {
      key: 'c',
      title: tr.bookingForm.contactTitle,
      errors: cErrors,
      order: CONTACT_FIELDS as readonly string[],
    },
  ];
  const invalidSections = sections.filter((x) => hasErrors(x.errors));

  const focusSummary = () => {
    const el = summaryRef.current;
    if (!el) return;
    if (Platform.OS === 'web') {
      (el as unknown as { focus?: () => void }).focus?.();
      return;
    }
    const tag = findNodeHandle(el);
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
  };

  const goToSection = (key: string, errors: FieldErrors, order: readonly string[]) => {
    const y = sectionY.current.get(key);
    if (y !== undefined) scrollRef?.current?.scrollTo({ y: formY.current + y, animated: true });
    const first = firstInvalidField(errors, order);
    if (first) fields.current.get(`${key}-${first}`)?.focus();
  };
  const setT = (i: number, patch: Partial<TravellerDraft>) =>
    setTravellers((list) => list.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setG = (i: number, patch: Partial<GuestDraft>) =>
    setGuests((list) => list.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  const submit = () => {
    setSubmitted(true);
    if (errorCount > 0) {
      scrollRef?.current?.scrollTo({ y: formY.current, animated: true });
      // Özet bu render'da çiziliyor; odak bir sonraki karede taşınır.
      setTimeout(focusSummary, 50);
      return;
    }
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
    <View
      style={{ gap: spacing.md }}
      testID="rezervasyon-formu"
      onLayout={(e) => {
        formY.current = e.nativeEvent.layout.y;
      }}
    >
      {submitted && errorCount > 0 ? (
        // FG-02: tek duyuru burada (role=alert); bağlantılar ilgili bölüme götürür.
        <View
          ref={summaryRef}
          role="alert"
          accessibilityLiveRegion="assertive"
          aria-live="assertive"
          focusable
          tabIndex={-1}
          testID="form-hata-ozeti"
        >
          <Notice tone="danger">
            <T color={colors.danger} variant="bodyStrong">
              {tr.bookingForm.errorSummary(errorCount)}
            </T>
            {invalidSections.map((x) => (
              <SectionLink
                key={x.key}
                label={x.title}
                onPress={() => goToSection(x.key, x.errors, x.order)}
                testID={`hata-baglanti-${x.key}`}
              />
            ))}
          </Notice>
        </View>
      ) : null}
      {isFlight ? (
        <Notice tone="info">
          {international ? tr.bookingForm.intlNotice : tr.bookingForm.domesticNotice}
        </Notice>
      ) : null}

      {travellers.map((t, i) => {
        const e = tErrors[i]!;
        return (
          <View
            key={`t${i}`}
            testID={`bolum-t${i}`}
            onLayout={(ev) => onSection(`t${i}`)(ev.nativeEvent.layout.y)}
          >
            <Card>
              <T variant="heading" accessibilityRole="header">
                {tr.bookingForm.travellerTitle(i + 1, PAX_LABEL[t.type])}
              </T>
              <TextField
                label={tr.bookingForm.firstName}
                value={t.firstName}
                onChangeText={(v) => setT(i, { firstName: v })}
                error={show(e, 'firstName')}
                autoComplete="given-name"
                inputRef={reg(`t${i}-firstName`)}
                testID={`yolcu-${i}-ad`}
              />
              <TextField
                label={tr.bookingForm.lastName}
                value={t.lastName}
                onChangeText={(v) => setT(i, { lastName: v })}
                error={show(e, 'lastName')}
                autoComplete="family-name"
                inputRef={reg(`t${i}-lastName`)}
                testID={`yolcu-${i}-soyad`}
              />
              <DateField
                label={tr.bookingForm.birthDate}
                value={t.birthDate}
                onChange={(v) => setT(i, { birthDate: v })}
                error={show(e, 'birthDate')}
                birthDate
                inputRef={reg(`t${i}-birthDate`)}
                testID={`yolcu-${i}-dogum`}
              />
              <T variant="bodyStrong">{tr.bookingForm.gender}</T>
              <Row wrap>
                {GENDERS.map((g) => (
                  <Chip
                    key={g.value}
                    label={g.label}
                    selected={t.gender === g.value}
                    onPress={() => setT(i, { gender: t.gender === g.value ? undefined : g.value })}
                  />
                ))}
              </Row>
              {international ? (
                <>
                  <TextField
                    label={tr.bookingForm.passportNumber}
                    value={t.passportNumber ?? ''}
                    onChangeText={(v) => setT(i, { passportNumber: v })}
                    autoCapitalize="characters"
                    error={show(e, 'passportNumber')}
                    inputRef={reg(`t${i}-passportNumber`)}
                    testID={`yolcu-${i}-pasaport`}
                  />
                  <DateField
                    label={tr.bookingForm.passportExpiry}
                    value={t.passportExpiry ?? ''}
                    onChange={(v) => setT(i, { passportExpiry: v })}
                    error={show(e, 'passportExpiry')}
                    inputRef={reg(`t${i}-passportExpiry`)}
                    testID={`yolcu-${i}-pasaport-gecerlilik`}
                  />
                  <TextField
                    label={tr.bookingForm.passportCountry}
                    hint={tr.bookingForm.passportCountryHint}
                    value={t.passportCountry ?? ''}
                    onChangeText={(v) => setT(i, { passportCountry: v, nationality: v })}
                    autoCapitalize="characters"
                    maxLength={2}
                    error={show(e, 'passportCountry')}
                    inputRef={reg(`t${i}-passportCountry`)}
                    testID={`yolcu-${i}-pasaport-ulke`}
                  />
                </>
              ) : (
                <TextField
                  label={tr.bookingForm.nationalId}
                  value={t.nationalId ?? ''}
                  onChangeText={(v) => setT(i, { nationalId: v.replace(/\D/g, '') || undefined })}
                  keyboardType="number-pad"
                  maxLength={11}
                  error={show(e, 'nationalId')}
                  inputRef={reg(`t${i}-nationalId`)}
                  testID={`yolcu-${i}-tckn`}
                />
              )}
            </Card>
          </View>
        );
      })}

      {guests.map((g, i) => {
        const e = gErrors[i]!;
        return (
          <View
            key={`g${i}`}
            testID={`bolum-g${i}`}
            onLayout={(ev) => onSection(`g${i}`)(ev.nativeEvent.layout.y)}
          >
            <Card>
              <T variant="heading" accessibilityRole="header">
                {tr.bookingForm.guestTitle(
                  i + 1,
                  g.type === 'ADULT' ? tr.bookingForm.guestAdult : tr.bookingForm.guestChild(g.age),
                )}
              </T>
              <TextField
                label={tr.bookingForm.firstName}
                value={g.firstName}
                onChangeText={(v) => setG(i, { firstName: v })}
                error={show(e, 'firstName')}
                inputRef={reg(`g${i}-firstName`)}
                testID={`konuk-${i}-ad`}
              />
              <TextField
                label={tr.bookingForm.lastName}
                value={g.lastName}
                onChangeText={(v) => setG(i, { lastName: v })}
                error={show(e, 'lastName')}
                inputRef={reg(`g${i}-lastName`)}
                testID={`konuk-${i}-soyad`}
              />
              {show(e, 'age') ? <T color={colors.danger}>{e.age}</T> : null}
            </Card>
          </View>
        );
      })}

      <View testID="bolum-c" onLayout={(ev) => onSection('c')(ev.nativeEvent.layout.y)}>
        <Card>
          <T variant="heading" accessibilityRole="header">
            {tr.bookingForm.contactTitle}
          </T>
          <T variant="small" color={colors.inkMuted}>
            {tr.bookingForm.contactNote}
          </T>
          <TextField
            label={tr.bookingForm.email}
            value={contact.email}
            onChangeText={(v) => setContact({ ...contact, email: v })}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={show(cErrors, 'email')}
            inputRef={reg('c-email')}
            testID="iletisim-eposta"
          />
          <TextField
            label={tr.bookingForm.phone}
            hint={tr.bookingForm.phoneHint}
            value={contact.phone}
            onChangeText={(v) => setContact({ ...contact, phone: v })}
            keyboardType="phone-pad"
            autoComplete="tel"
            error={show(cErrors, 'phone')}
            inputRef={reg('c-phone')}
            testID="iletisim-telefon"
          />
        </Card>
      </View>

      {submitted && errorCount > 0 ? (
        // Düğmenin yanında sessiz hatırlatma: duyurulmaz (canlı bölge yok).
        <Notice tone="danger" testID="form-hata-hatirlatma">
          {tr.bookingForm.errorSummary(errorCount)}
        </Notice>
      ) : null}
      <Button
        label={tr.bookingForm.submit}
        accessibilityHint={tr.bookingForm.submitHint}
        onPress={submit}
        loading={submitting}
        testID="rezervasyon-olustur"
      />
    </View>
  );
}
