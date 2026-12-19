import { View } from 'react-native';
import { bookingApiMode } from '@/api/booking';
import { brand, colors, radius, spacing } from '@/theme/tokens';
import { Notice, Row, T } from './ui';

/** GEÇİCİ, nötr kimlik: harf işareti + metin. Marka kararı verilince değişecek. */
export function Brand() {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${brand.name}. ${brand.tagline}`}>
    <Row>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.md,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T variant="title" color={colors.inkInverse}>
          F
        </T>
      </View>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <T variant="title">{brand.name}</T>
        <T variant="small" color={colors.inkMuted}>
          {brand.tagline}
        </T>
      </View>
    </Row>
    </View>
  );
}

/** Test ortamı bildirimi: tüm sağlayıcılar mock, ödeme sandbox. */
export function ModeNotice() {
  return (
    <Notice tone="warning" testID="mock-bildirimi">
      <T variant="small" color={colors.warningText}>
        Test sürümü: uçuş ve otel sonuçları kurgusal (mock) sağlayıcılardan gelir, ödeme yalnız sandbox
        ortamındadır. Gerçek bilet veya oda satışı yapılmaz.
        {bookingApiMode === 'mock' ? ' Rezervasyon adımları cihaz içi mock katmanla çalışır.' : ''}
      </T>
    </Notice>
  );
}
