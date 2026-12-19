import { View } from 'react-native';
import { bookingApiMode } from '@/api/booking';
import { tr } from '@/i18n/tr';
import { colors, radius, spacing } from '@/theme/tokens';
import { Notice, Row, T } from './ui';

/** GEÇİCİ, nötr kimlik: harf işareti + metin. Marka kararı verilince değişecek (docs/EKRAN_AKISI.md). */
export function Brand() {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${tr.brand.name}. ${tr.brand.tagline}`}
    >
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
            {tr.brand.mark}
          </T>
        </View>
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <T variant="title">{tr.brand.name}</T>
          <T variant="small" color={colors.inkMuted}>
            {tr.brand.tagline}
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
        {tr.mode.notice}
        {bookingApiMode === 'mock' ? tr.mode.bookingMock : ''}
      </T>
    </Notice>
  );
}
