import type { Cabin } from '@firsatmeydani/api-client';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Calendar, OptionList, QuickDateChips, SelectField } from '@/components/pickers';
import { Button, Card, Notice, Row, Segmented, Stepper, T } from '@/components/ui';
import { AIRPORTS, HOTEL_REGIONS, cityOf } from '@/data/airports';
import { addDays, daysBetween, todayTR, type Day } from '@/lib/dates';
import { formatDay } from '@/lib/format';
import { CABIN_LABEL } from '@/lib/terms';
import { useRecentSearches } from '@/state/hooks';
import { MIN_TOUCH, colors, radius, spacing } from '@/theme/tokens';
import { flightParams, hotelParams } from './params';

const airportOptions = AIRPORTS.map((a) => ({
  value: a.code,
  label: `${a.city} (${a.code})`,
  detail: a.name,
}));

export function FlightSearchForm({ now }: { now?: Date }) {
  const router = useRouter();
  const recent = useRecentSearches();
  const today = todayTR(now);
  const [origin, setOrigin] = useState('IST');
  const [destination, setDestination] = useState('AYT');
  const [date, setDate] = useState<Day>(addDays(today, 7));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [cabin, setCabin] = useState<Cabin>('ECONOMY');
  const [open, setOpen] = useState<'origin' | 'destination' | 'date' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = (k: typeof open) => setOpen(open === k ? null : k);

  const submit = () => {
    if (origin === destination) {
      setError('Kalkış ve varış havalimanı aynı olamaz.');
      return;
    }
    if (date < today) {
      setError('Kalkış tarihi bugünden önce olamaz.');
      return;
    }
    setError(null);
    const r = {
      kind: 'flight' as const,
      origin,
      destination,
      date,
      adults,
      children,
      infants,
      cabin,
      savedAt: new Date().toISOString(),
    };
    recent.add(r);
    router.push({ pathname: '/ucus/sonuclar', params: flightParams(r) });
  };

  return (
    <Card>
      <View style={{ gap: spacing.md }} testID="ucus-arama-formu">
        <SelectField
          label="Nereden"
          valueText={`${cityOf(origin)} (${origin})`}
          open={open === 'origin'}
          onToggle={() => toggle('origin')}
          testID="kalkis-sec"
        >
          <OptionList
            options={airportOptions}
            value={origin}
            onSelect={(v) => {
              setOrigin(v);
              setOpen(null);
            }}
            testIDPrefix="kalkis"
          />
        </SelectField>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kalkış ve varışı yer değiştir"
          onPress={() => {
            setOrigin(destination);
            setDestination(origin);
          }}
          style={{ alignSelf: 'flex-end', minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.md }}
        >
          <T color={colors.primary} variant="bodyStrong">
            ⇅ Yer değiştir
          </T>
        </Pressable>
        <SelectField
          label="Nereye"
          valueText={`${cityOf(destination)} (${destination})`}
          open={open === 'destination'}
          onToggle={() => toggle('destination')}
          testID="varis-sec"
        >
          <OptionList
            options={airportOptions}
            value={destination}
            onSelect={(v) => {
              setDestination(v);
              setOpen(null);
            }}
            testIDPrefix="varis"
          />
        </SelectField>
        <QuickDateChips
          now={now}
          isSelected={(q) => q.start === date}
          onPick={(q) => setDate(q.start)}
        />
        <SelectField
          label="Gidiş tarihi (tek yön)"
          valueText={formatDay(date)}
          open={open === 'date'}
          onToggle={() => toggle('date')}
          testID="tarih-sec"
        >
          <Calendar
            value={date}
            min={today}
            max={addDays(today, 330)}
            onSelect={(d) => {
              setDate(d);
              setOpen(null);
            }}
          />
        </SelectField>
        <View style={{ gap: spacing.sm }}>
          <T variant="bodyStrong" accessibilityRole="header">
            Yolcular
          </T>
          <Stepper
            label="Yetişkin"
            hint="12 yaş ve üzeri"
            value={adults}
            min={1}
            max={9 - children}
            onChange={(v) => {
              setAdults(v);
              if (infants > v) setInfants(v);
            }}
            testID="yetiskin"
          />
          <Stepper
            label="Çocuk"
            hint="2–11 yaş"
            value={children}
            min={0}
            max={Math.min(8, 9 - adults)}
            onChange={setChildren}
            testID="cocuk"
          />
          <Stepper
            label="Bebek"
            hint="0–1 yaş, kucakta; yetişkin sayısını aşamaz"
            value={infants}
            min={0}
            max={adults}
            onChange={setInfants}
            testID="bebek"
          />
        </View>
        <Segmented
          label="Kabin"
          value={cabin}
          onChange={setCabin}
          options={(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS'] as Cabin[]).map((c) => ({
            value: c,
            label: CABIN_LABEL[c]!,
          }))}
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label="Uçuş ara" onPress={submit} testID="ucus-ara" />
      </View>
    </Card>
  );
}

const regionOptions = HOTEL_REGIONS.map((r) => ({ value: r.code, label: r.name }));

export function HotelSearchForm({ now }: { now?: Date }) {
  const router = useRouter();
  const recent = useRecentSearches();
  const today = todayTR(now);
  const [region, setRegion] = useState('AYT');
  const [checkIn, setCheckIn] = useState<Day>(addDays(today, 14));
  const [checkOut, setCheckOut] = useState<Day>(addDays(today, 17));
  const [adults, setAdults] = useState(2);
  const [childAges, setChildAges] = useState<number[]>([]);
  const [open, setOpen] = useState<'region' | 'in' | 'out' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toggle = (k: typeof open) => setOpen(open === k ? null : k);
  const nights = daysBetween(checkIn, checkOut);

  const submit = () => {
    if (nights < 1) return setError('Çıkış tarihi girişten sonra olmalı.');
    if (nights > 30) return setError('En fazla 30 gece arayabilirsiniz.');
    const babies = childAges.filter((a) => a <= 1).length;
    if (babies > adults) return setError('0–1 yaş bebek sayısı yetişkin sayısını aşamaz.');
    setError(null);
    const r = {
      kind: 'hotel' as const,
      region,
      checkIn,
      checkOut,
      adults,
      childAges,
      savedAt: new Date().toISOString(),
    };
    recent.add(r);
    router.push({ pathname: '/otel/sonuclar', params: hotelParams(r) });
  };

  return (
    <Card>
      <View style={{ gap: spacing.md }} testID="otel-arama-formu">
        <SelectField
          label="Bölge"
          valueText={HOTEL_REGIONS.find((r) => r.code === region)?.name ?? region}
          open={open === 'region'}
          onToggle={() => toggle('region')}
          testID="bolge-sec"
        >
          <OptionList
            options={regionOptions}
            value={region}
            onSelect={(v) => {
              setRegion(v);
              setOpen(null);
            }}
            testIDPrefix="bolge"
          />
        </SelectField>
        <QuickDateChips
          now={now}
          isSelected={(q) => q.start === checkIn && q.end === checkOut}
          onPick={(q) => {
            setCheckIn(q.start);
            setCheckOut(q.end);
          }}
        />
        <Row wrap style={{ alignItems: 'flex-start' }}>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <SelectField
              label="Giriş"
              valueText={formatDay(checkIn)}
              open={open === 'in'}
              onToggle={() => toggle('in')}
              testID="giris-sec"
            >
              <Calendar
                value={checkIn}
                min={today}
                max={addDays(today, 365)}
                onSelect={(d) => {
                  setCheckIn(d);
                  if (checkOut <= d) setCheckOut(addDays(d, 1));
                  setOpen('out');
                }}
                testIDPrefix="giris"
              />
            </SelectField>
          </View>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <SelectField
              label="Çıkış"
              valueText={`${formatDay(checkOut)} · ${nights} gece`}
              open={open === 'out'}
              onToggle={() => toggle('out')}
              testID="cikis-sec"
            >
              <Calendar
                value={checkOut}
                rangeStart={checkIn}
                min={addDays(checkIn, 1)}
                max={addDays(checkIn, 30)}
                onSelect={(d) => {
                  setCheckOut(d);
                  setOpen(null);
                }}
                testIDPrefix="cikis"
              />
            </SelectField>
          </View>
        </Row>
        <View style={{ gap: spacing.sm }}>
          <T variant="bodyStrong" accessibilityRole="header">
            Konaklayanlar (1 oda)
          </T>
          <Stepper label="Yetişkin" value={adults} min={1} max={4} onChange={setAdults} testID="otel-yetiskin" />
          <Stepper
            label="Çocuk"
            hint="0–17 yaş"
            value={childAges.length}
            min={0}
            max={4}
            onChange={(n) =>
              setChildAges(n > childAges.length ? [...childAges, 7] : childAges.slice(0, n))
            }
            testID="otel-cocuk"
          />
          {childAges.map((age, i) => (
            <View key={i} style={{ paddingLeft: spacing.lg, borderLeftWidth: 2, borderLeftColor: colors.border, borderRadius: radius.sm }}>
              <Stepper
                label={`${i + 1}. çocuğun yaşı`}
                value={age}
                min={0}
                max={17}
                onChange={(v) => setChildAges(childAges.map((a, j) => (j === i ? v : a)))}
                testID={`cocuk-yasi-${i}`}
              />
            </View>
          ))}
        </View>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label="Otel ara" onPress={submit} testID="otel-ara" />
      </View>
    </Card>
  );
}
