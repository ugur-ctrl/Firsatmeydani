import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { bookingApiMode } from '@/api/booking';
import { config } from '@/config/env';
import { tr } from '@/i18n/tr';
import { colors, fonts, spacing } from '@/theme/tokens';
import { focusRing, Notice, Row, T } from './ui';

/** Bu genişliğin altında üst çubuktaki ad yeterli; ekran içi marka bloğu gösterilmez (FG-07). */
export const BRAND_BLOCK_MIN_WIDTH = 600;

/**
 * "Kesişim" amblemi (Uğur kararı 21.12.2026; docs/tasarim/logo-v2/kesisim). Kare meydan, daire yolculuk;
 * kesişim fırsat. SVG paketi eklemeden View'larla çizilir: kare `overflow: hidden` içinde dairenin
 * kopyasını koyu renkle keser. Ölçüler 100'lük ızgaradan ölçeklenir (amblem.svg ile aynı geometri).
 */
export function LogoMark({ size = 40 }: { size?: number }) {
  const u = size / 100;
  const sq = { x: 16 * u, y: 33 * u, s: 46 * u };
  const ci = { cx: 64 * u, cy: 41 * u, r: 24 * u };
  const circle = (left: number, top: number, color: string) => ({
    position: 'absolute' as const,
    left,
    top,
    width: ci.r * 2,
    height: ci.r * 2,
    borderRadius: ci.r,
    backgroundColor: color,
  });
  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={circle(ci.cx - ci.r, ci.cy - ci.r, colors.brandSun)} />
      <View
        style={{
          position: 'absolute',
          left: sq.x,
          top: sq.y,
          width: sq.s,
          height: sq.s,
          borderRadius: 7 * u,
          backgroundColor: colors.brand,
          overflow: 'hidden',
        }}
      >
        <View style={circle(ci.cx - ci.r - sq.x, ci.cy - ci.r - sq.y, colors.brandOverlap)} />
      </View>
    </View>
  );
}

/** Üst çubuk: küçük amblem + kelime markası (ekran okuyucu için ad tek parça okunur). */
export function HeaderBrand() {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={tr.tabs.searchHeader}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
    >
      <LogoMark size={30} />
      <T variant="heading" style={{ fontFamily: fonts.heading700, letterSpacing: -0.2 }}>
        {tr.brand.wordmark}
      </T>
    </View>
  );
}

/** Geniş ekranda slogan satırı; logo ve ad üst çubukta (HeaderBrand) olduğu için tekrarlanmaz. */
export function Brand() {
  const { width } = useWindowDimensions();
  if (width < BRAND_BLOCK_MIN_WIDTH) return null;
  return (
    <T variant="heading" color={colors.inkMuted}>
      {tr.brand.tagline}
    </T>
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
          {config.serverless ? tr.mode.catalogMock : ''}
          {bookingApiMode === 'mock' ? tr.mode.bookingMock : ''}
        </T>
      ) : null}
    </Notice>
  );
}
