import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { EmptyState } from '@/components/states';
import { Badge, Button, Card, Row, Screen, T } from '@/components/ui';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { useFavorites } from '@/state/hooks';
import { colors, spacing } from '@/theme/tokens';

export default function FavoritesScreen() {
  const router = useRouter();
  const fav = useFavorites();
  return (
    <Screen testID="favoriler">
      <T color={colors.inkMuted}>
        Favoriler yalnız bu cihazda saklanır. Gösterilen tutar kaydettiğiniz andaki fiyattır; güncel
        fiyat ve yer durumu teklif açıldığında yeniden doğrulanır.
      </T>
      {!fav.loading && fav.list.length === 0 ? (
        <EmptyState
          title="Henüz favoriniz yok"
          message="Sonuç listesinde veya teklif detayında kalp simgesine dokunarak teklifleri buraya ekleyebilirsiniz."
          action={{ label: 'Arama yap', onPress: () => router.push('/') }}
        />
      ) : null}
      <View style={{ gap: spacing.md }}>
        {fav.list.map((f) => (
          <Card key={f.offerId}>
            <Badge label={f.productType === 'FLIGHT' ? 'Uçuş' : 'Otel'} tone="info" />
            <T variant="heading">{f.title}</T>
            <T variant="small">{f.subtitle}</T>
            <T>
              Kaydedildiğinde: {formatMoney(f.totalAtSave)} (vergiler dahil) ·{' '}
              {formatInstantTR(f.savedAt)}
            </T>
            <Row wrap>
              <Button label="Güncel fiyatı gör" onPress={() => router.push(`/teklif/${f.offerId}`)} />
              <Button kind="secondary" label="Favorilerden çıkar" onPress={() => fav.remove(f.offerId)} />
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
