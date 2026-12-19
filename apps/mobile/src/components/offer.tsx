import type {
  DealInfo,
  DealReference,
  Money,
  PriceView,
  ProviderRef,
} from '@firsatmeydani/api-client';
import { View } from 'react-native';
import { formatDay, formatInstantTR, formatMoney, formatVerifiedAgo } from '@/lib/format';
import { PAX_LABEL } from '@/lib/pax';
import { colors, spacing } from '@/theme/tokens';
import { Badge, Row, T } from './ui';

const PAX_SHORT = { ADT: 'Yetişkin', CHD: 'Çocuk', INF: 'Bebek' } as const;

/**
 * Fiyat kartı: toplam (vergi ve zorunlu ücretler dahil) + kırılım.
 * `compact`: liste kartlarında tek satır kırılım; tam görünüm teklif detayında.
 */
export function PriceBreakdown({
  price,
  compact,
  testID = 'fiyat-karti',
}: {
  price: PriceView;
  compact?: boolean;
  testID?: string;
}) {
  const total = formatMoney(price.total);
  const line = (label: string, m: Money, id: string) => (
    <Row style={{ justifyContent: 'space-between' }} key={id}>
      <T color={colors.inkMuted} style={{ flexShrink: 1 }}>
        {label}
      </T>
      <T testID={`${testID}-${id}`}>{formatMoney(m)}</T>
    </Row>
  );
  return (
    <View
      testID={testID}
      style={{ gap: spacing.xs }}
      accessible={compact}
      accessibilityLabel={
        compact
          ? `Toplam ${total}, vergi ve servis bedeli dahil. Taban ücret ${formatMoney(price.base)}, vergiler ${formatMoney(price.taxes)}, servis ve zorunlu ücretler ${formatMoney(price.fees)}.`
          : undefined
      }
    >
      <T variant="price" testID={`${testID}-toplam`}>
        {total}
      </T>
      <T variant="small" color={colors.inkMuted}>
        Toplam fiyat · vergi ve servis bedeli dahil
      </T>
      {compact ? (
        <T variant="small" color={colors.inkMuted} testID={`${testID}-kisa-kirilim`}>
          Taban {formatMoney(price.base)} · Vergi {formatMoney(price.taxes)} · Servis/ücret{' '}
          {formatMoney(price.fees)}
        </T>
      ) : (
        <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
          {line('Taban ücret', price.base, 'taban')}
          {line('Vergiler', price.taxes, 'vergi')}
          {line('Servis bedeli ve zorunlu ücretler', price.fees, 'ucret')}
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="bodyStrong">Toplam</T>
            <T variant="bodyStrong">{total}</T>
          </Row>
          {price.perPassenger.length > 0 ? (
            <View style={{ marginTop: spacing.xs, gap: spacing.xxs }}>
              {price.perPassenger.map((p) => (
                <T key={p.type} variant="small" color={colors.inkMuted}>
                  {p.count} × {PAX_SHORT[p.type]} ({PAX_LABEL[p.type].replace(/^[^(]*\(|\)$/g, '')}):{' '}
                  {formatMoney(p.unitTotal)} / kişi = {formatMoney(p.total)}
                </T>
              ))}
            </View>
          ) : null}
          {price.fx ? (
            <T variant="small" color={colors.inkMuted} testID={`${testID}-kur`}>
              Sağlayıcı fiyatı {formatMoney(price.providerPrice.total)}; TL karşılığı MOCK kur
              tablosuyla hesaplandı (1 {price.fx.from} = {price.fx.rate} TL, {formatDay(price.fx.asOf)}).
              Gerçek piyasa kuru değildir.
            </T>
          ) : null}
        </View>
      )}
    </View>
  );
}

function referenceUnitText(ref: DealReference): string {
  return ref.unit === 'ADULT_FARE' ? '1 yetişkin bileti' : 'gecelik fiyat';
}

/**
 * Fırsat rozeti — KESİN KURAL: yalnız `verifiedDeal === true` iken "Doğrulanmış fırsat" gösterilir.
 * Yüzde indirim ASLA gösterilmez (hukuki inceleme bekliyor; `discountPercent` bilinçli olarak okunmaz).
 * Fark, referans fiyatın kaynağı, yöntemi, tarihi ve gözlem sayısıyla birlikte TL olarak anlatılır.
 * Doğrulanmamış teklifte yalnız nötr "Güncel teklif" etiketi; üstü çizili/eski fiyat yok.
 *
 * @param currentUnit Referansla aynı birimdeki güncel fiyat (uçuş: 1 yetişkin toplamı, otel: gecelik)
 */
export function DealBadge({
  deal,
  currentUnit,
  compact,
  testID = 'firsat',
}: {
  deal: Pick<DealInfo, 'verifiedDeal' | 'reference'>;
  currentUnit: Money | null;
  compact?: boolean;
  testID?: string;
}) {
  if (deal.verifiedDeal !== true || !deal.reference) {
    return <Badge label="Güncel teklif" tone="neutral" testID={`${testID}-guncel`} />;
  }
  const ref = deal.reference;
  const diff =
    currentUnit && currentUnit.currency === ref.displayPrice.currency
      ? ref.displayPrice.amountMinor - currentUnit.amountMinor
      : null;
  return (
    <View style={{ gap: spacing.xs }} testID={`${testID}-dogrulanmis`}>
      <Badge label="Doğrulanmış fırsat" tone="deal" />
      {diff !== null && diff > 0 ? (
        <T variant="bodyStrong" color={colors.deal}>
          Son 30 günün referans fiyatından {formatMoney({ amountMinor: diff, currency: ref.displayPrice.currency })}{' '}
          düşük ({referenceUnitText(ref)})
        </T>
      ) : null}
      {compact ? (
        <T variant="small" color={colors.inkMuted}>
          Referans: {formatMoney(ref.displayPrice)} · {ref.observationCount} gözlem ·{' '}
          {formatDay(ref.windowStart, { short: true })}–{formatDay(ref.windowEnd, { short: true })}
        </T>
      ) : (
        <T variant="small" color={colors.inkMuted} testID={`${testID}-kaynak`}>
          Referans fiyat {formatMoney(ref.displayPrice)} ({referenceUnitText(ref)}): Fırsatmeydanı iç
          fiyat gözlemlerinin 30 günlük medyanı — {ref.observationCount} gözlem, {ref.distinctDays}{' '}
          farklı gün, {formatDay(ref.windowStart)} – {formatDay(ref.windowEnd)}. Son gözlem:{' '}
          {formatInstantTR(ref.lastObservedAt)}.
        </T>
      )}
    </View>
  );
}

/** Sağlayıcı + mock işareti + son doğrulama zamanı. */
export function ProviderLine({
  provider,
  lastVerifiedAt,
  now,
}: {
  provider: ProviderRef;
  lastVerifiedAt: string;
  now?: Date;
}) {
  return (
    <Row wrap>
      <T variant="small" color={colors.inkMuted}>
        Sağlayıcı: {provider.name}
      </T>
      {provider.mock ? <Badge label="Mock sağlayıcı (test verisi)" tone="mock" /> : null}
      <T variant="small" color={colors.inkMuted} testID="son-dogrulama">
        · Fiyat {formatVerifiedAgo(lastVerifiedAt, now)}
      </T>
    </Row>
  );
}
