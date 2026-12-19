import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { EmptyState } from '@/components/states';
import { Badge, Button, Card, Row, Screen, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { useFavorites } from '@/state/hooks';
import { colors, spacing } from '@/theme/tokens';

export default function FavoritesScreen() {
  const router = useRouter();
  const fav = useFavorites();
  return (
    <Screen testID="favoriler">
      <T color={colors.inkMuted}>{tr.favorites.intro}</T>
      {!fav.loading && fav.list.length === 0 ? (
        <EmptyState
          title={tr.favorites.empty}
          message={tr.favorites.emptyHint}
          action={{ label: tr.common.doSearch, onPress: () => router.push('/') }}
        />
      ) : null}
      <View style={{ gap: spacing.md }}>
        {fav.list.map((f) => (
          <Card key={f.offerId}>
            <Badge
              label={f.productType === 'FLIGHT' ? tr.common.flight : tr.common.hotel}
              tone="info"
            />
            <T variant="heading">{f.title}</T>
            <T variant="small">{f.subtitle}</T>
            <T>{tr.favorites.savedPrice(formatMoney(f.totalAtSave), formatInstantTR(f.savedAt))}</T>
            <Row wrap>
              <Button
                label={tr.favorites.open}
                onPress={() => router.push(`/teklif/${f.offerId}`)}
              />
              <Button
                kind="secondary"
                label={tr.favorites.remove}
                onPress={() => fav.remove(f.offerId)}
              />
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
