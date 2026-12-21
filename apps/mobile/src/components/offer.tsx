import type {
  DealInfo,
  DealReference,
  Money,
  PriceView,
  ProviderRef,
} from '@firsatmeydani/api-client';
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { tr } from '@/i18n/tr';
import {
  formatDay,
  formatDayRange,
  formatInstantTR,
  formatMoney,
  formatVerifiedAgo,
} from '@/lib/format';
import { colors, spacing } from '@/theme/tokens';
import { Badge, Button, Row, T } from './ui';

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
          ? tr.price.a11ySummary(
              total,
              formatMoney(price.base),
              formatMoney(price.taxes),
              formatMoney(price.fees),
            )
          : undefined
      }
    >
      <T variant="price" testID={`${testID}-toplam`}>
        {total}
      </T>
      <T variant="small" color={colors.inkMuted}>
        {tr.common.totalInclusive}
      </T>
      {compact ? (
        <T variant="small" color={colors.inkMuted} testID={`${testID}-kisa-kirilim`}>
          {tr.price.compactLine(
            formatMoney(price.base),
            formatMoney(price.taxes),
            formatMoney(price.fees),
          )}
        </T>
      ) : (
        <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
          {line(tr.price.base, price.base, 'taban')}
          {line(tr.price.taxes, price.taxes, 'vergi')}
          {line(tr.price.fees, price.fees, 'ucret')}
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="bodyStrong">{tr.price.total}</T>
            <T variant="bodyStrong">{total}</T>
          </Row>
          {price.perPassenger.length > 0 ? (
            <View style={{ marginTop: spacing.xs, gap: spacing.xxs }}>
              {price.perPassenger.map((p) => (
                <T key={p.type} variant="small" color={colors.inkMuted}>
                  {tr.price.perPassenger(
                    p.count,
                    tr.pax.short[p.type],
                    tr.pax.ages[p.type],
                    formatMoney(p.unitTotal),
                    formatMoney(p.total),
                  )}
                </T>
              ))}
            </View>
          ) : null}
          {price.fx ? (
            <T variant="small" color={colors.inkMuted} testID={`${testID}-kur`}>
              {tr.price.fx(
                formatMoney(price.providerPrice.total),
                price.fx.from,
                price.fx.rate,
                formatDay(price.fx.asOf, { weekday: false }),
              )}
            </T>
          ) : null}
        </View>
      )}
    </View>
  );
}

function referenceUnitText(ref: DealReference): string {
  return ref.unit === 'ADULT_FARE' ? tr.deal.unitAdult : tr.deal.unitNightly;
}

/** "Referans nasıl hesaplandı?" açılır bölümü (FG-16); kısa referans satırı her zaman görünür kalır. */
function ReferenceDetails({ testID, children }: { testID: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      <Button
        kind="ghost"
        label={tr.deal.howReference}
        expanded={open}
        onPress={() => setOpen((v) => !v)}
        testID={`${testID}-referans-ac`}
        style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
      />
      {open ? (
        <T variant="small" color={colors.inkMuted} testID={`${testID}-kaynak`}>
          {children}
        </T>
      ) : null}
    </View>
  );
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
    return <Badge label={tr.deal.current} tone="neutral" testID={`${testID}-guncel`} />;
  }
  const ref = deal.reference;
  const diff =
    currentUnit && currentUnit.currency === ref.displayPrice.currency
      ? ref.displayPrice.amountMinor - currentUnit.amountMinor
      : null;
  return (
    <View style={{ gap: spacing.xs }} testID={`${testID}-dogrulanmis`}>
      <Badge label={tr.deal.verified} tone="deal" />
      {diff !== null && diff > 0 ? (
        <T variant="bodyStrong" color={colors.deal}>
          {tr.deal.belowReference(
            formatMoney({ amountMinor: diff, currency: ref.displayPrice.currency }),
            referenceUnitText(ref),
          )}
        </T>
      ) : null}
      <T variant="small" color={colors.inkMuted} testID={`${testID}-referans`}>
        {tr.deal.referenceShort(
          formatMoney(ref.displayPrice),
          ref.observationCount,
          formatDayRange(ref.windowStart, ref.windowEnd, { short: true }),
        )}
      </T>
      {compact ? null : (
        <ReferenceDetails testID={testID}>
          {tr.deal.referenceLong(
            formatMoney(ref.displayPrice),
            referenceUnitText(ref),
            ref.observationCount,
            ref.distinctDays,
            formatDayRange(ref.windowStart, ref.windowEnd),
            formatInstantTR(ref.lastObservedAt),
          )}
        </ReferenceDetails>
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
        {tr.common.providerLabel(provider.name)}
      </T>
      {provider.mock ? <Badge label={tr.common.mockProvider} tone="mock" /> : null}
      <T variant="small" color={colors.inkMuted} testID="son-dogrulama">
        {tr.common.priceVerified(formatVerifiedAgo(lastVerifiedAt, now))}
      </T>
    </Row>
  );
}
