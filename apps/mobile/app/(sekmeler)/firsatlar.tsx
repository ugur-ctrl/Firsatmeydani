import type { DealItem } from '@firsatmeydani/api-client';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/api/client';
import { DealBadge } from '@/components/offer';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Badge, Card, Chip, Row, Screen, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import { BOARD_LABELS } from '@/features/filters/filters';
import { formatDay, formatLocalTime, formatMoney, formatVerifiedAgo } from '@/lib/format';
import { colors, spacing } from '@/theme/tokens';

function DealCard({ deal, onPress }: { deal: DealItem; onPress: () => void }) {
  const s = deal.summary;
  const detail =
    deal.productType === 'FLIGHT'
      ? `${cityOf(s.origin ?? '')} → ${cityOf(s.destination ?? '')} · ${s.departureLocal ? `${formatDay(s.departureLocal)} ${formatLocalTime(s.departureLocal)}` : ''} · ${s.carrierName ?? ''}${s.fareFamily ? ` (${s.fareFamily})` : ''}`
      : `${s.hotelName ?? ''} · ${s.city ?? ''} · ${s.checkIn ? formatDay(s.checkIn, { short: true }) : ''} – ${s.checkOut ? formatDay(s.checkOut, { short: true }) : ''}${s.board ? ` · ${BOARD_LABELS[s.board]}` : ''}`;
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${s.title}. Toplam ${formatMoney(deal.price)}. Teklif ayrıntıları`}
        onPress={onPress}
        style={{ gap: spacing.xs }}
        testID={`firsat-${deal.dealId}`}
      >
        <Badge label={deal.productType === 'FLIGHT' ? 'Uçuş' : 'Otel'} tone="info" />
        <T variant="heading">{s.title}</T>
        <T variant="small">{detail}</T>
      </Pressable>
      <DealBadge deal={{ verifiedDeal: deal.verifiedDeal, reference: deal.reference }} currentUnit={deal.unitPrice} />
      <T variant="price">{formatMoney(deal.price)}</T>
      <T variant="small" color={colors.inkMuted}>
        Toplam fiyat · vergi ve servis bedeli dahil. Kırılım, iade ve iptal koşulları teklif detayında.
      </T>
      <Row wrap>
        <T variant="small" color={colors.inkMuted}>
          Sağlayıcı: {s.providerId}
        </T>
        <Badge label="Mock sağlayıcı (test verisi)" tone="mock" />
        <T variant="small" color={colors.inkMuted}>
          · Fiyat {formatVerifiedAgo(deal.verifiedAt)}
        </T>
      </Row>
    </Card>
  );
}

export default function DealsScreen() {
  const router = useRouter();
  const [type, setType] = useState<'FLIGHT' | 'HOTEL' | undefined>(undefined);
  const q = useQuery({
    queryKey: ['deals', type],
    queryFn: () => api.listDeals({ type, limit: 30 }),
    refetchInterval: 60_000,
  });
  return (
    <Screen testID="firsat-vitrini">
      <T>
        Burada yalnız son 15 dakikada sağlayıcıda teyit edilmiş ve son 30 günün referans fiyatının belirgin
        biçimde altında kalan teklifler yer alır. Referans fiyat, Fırsatmeydanı'nın kendi fiyat
        gözlemlerinin medyanıdır; kaynağı ve tarihi her fırsatta yazar.
      </T>
      <Row wrap>
        <Chip label="Tümü" selected={type === undefined} onPress={() => setType(undefined)} />
        <Chip label="Uçuş" selected={type === 'FLIGHT'} onPress={() => setType('FLIGHT')} />
        <Chip label="Otel" selected={type === 'HOTEL'} onPress={() => setType('HOTEL')} />
      </Row>
      {q.isLoading ? <SkeletonList label="Fırsatlar yükleniyor" /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && q.data.deals.length === 0 ? (
        <EmptyState
          title="Şu anda doğrulanmış fırsat yok"
          message="Fırsat etiketi yalnız yeterli fiyat geçmişi olan ve son 15 dakikada teyit edilen tekliflere verilir. Bir süre sonra tekrar bakın veya arama yapın."
          action={{ label: 'Arama yap', onPress: () => router.push('/') }}
        />
      ) : null}
      <View style={{ gap: spacing.md }}>
        {q.data?.deals.map((d) => (
          <DealCard key={d.dealId} deal={d} onPress={() => router.push(`/teklif/${d.offerId}`)} />
        ))}
      </View>
      {q.data ? (
        <T variant="small" color={colors.inkMuted}>
          {q.data.meta.notice}
        </T>
      ) : null}
    </Screen>
  );
}
