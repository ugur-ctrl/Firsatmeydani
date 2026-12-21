import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { bookingApiMode } from '@/api/booking';
import { tr } from '@/i18n/tr';
import { colors, fonts, radius, spacing } from '@/theme/tokens';
import { focusRing, Notice, Row, T } from './ui';

/** Bu genişliğin altında üst çubuktaki ad yeterli; ekran içi marka bloğu gösterilmez (FG-07). */
export const BRAND_BLOCK_MIN_WIDTH = 600;

/** Marka "Meydan + Bilet" yer tutucusu: kiremit harf işareti + metin. Logo tasarımcı çizimiyle gelecek (docs/tasarim/GORSEL_DIL.md). */
export function Brand() {
  const { width } = useWindowDimensions();
  if (width < BRAND_BLOCK_MIN_WIDTH) return null;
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
            backgroundColor: colors.brand,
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

/**
 * Test ortamı bildirimi: tüm sağlayıcılar mock, ödeme sandbox. Kapatılamaz ama kısa (FG-07); tam metin
 * "Ayrıntı" ile açılır.
 */
export function ModeNotice() {
  const [open, setOpen] = useState(false);
  return (
    <Notice tone="warning" testID="mock-bildirimi">
      <Row wrap>
        <T variant="small" color={colors.warningText} style={{ flexShrink: 1 }}>
          {tr.mode.noticeShort}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          onPress={() => setOpen((v) => !v)}
          hitSlop={12}
          testID="mock-bildirimi-ayrinti"
          style={(st) => focusRing(st)}
        >
          <T
            variant="small"
            color={colors.warningText}
            style={{ textDecorationLine: 'underline', fontFamily: fonts.body600 }}
          >
            {open ? tr.mode.detailsHide : tr.mode.details}
          </T>
        </Pressable>
      </Row>
      {open ? (
        <T variant="small" color={colors.warningText} testID="mock-bildirimi-tam">
          {tr.mode.notice}
          {bookingApiMode === 'mock' ? tr.mode.bookingMock : ''}
        </T>
      ) : null}
    </Notice>
  );
}
