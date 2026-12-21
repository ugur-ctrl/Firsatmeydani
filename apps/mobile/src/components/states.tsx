import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { tr } from '@/i18n/tr';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { toUserError } from '@/lib/errors';
import { colors, radius, spacing, themedStyles } from '@/theme/tokens';
import { Button, Card, Notice, T } from './ui';

function Bar({ width, height = 14 }: { width: `${number}%`; height?: number }) {
  return <View style={[s.bar, { width, height }]} />;
}

/** Yükleme iskeleti: içerik yerleşimini taklit eder, ekran okuyucuya tek "yükleniyor" duyurusu verir. */
export function SkeletonList({
  count = 3,
  label = tr.states.loadingResults,
}: {
  count?: number;
  label?: string;
}) {
  const opacity = useRef(new Animated.Value(0.5)).current;
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    // FG-11: hareketi azalt açıksa nabız yok, iskelet sabit kalır.
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} testID="yukleniyor">
      <T variant="small" color={colors.inkMuted} style={{ marginBottom: spacing.sm }}>
        {label}
        {tr.common.loadingSuffix}
      </T>
      <Animated.View style={{ opacity, gap: spacing.md }}>
        {Array.from({ length: count }, (_, i) => (
          <Card key={i}>
            <Bar width="55%" height={20} />
            <Bar width="80%" />
            <Bar width="40%" />
            <Bar width="35%" height={24} />
          </Card>
        ))}
      </Animated.View>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  action,
  testID = 'bos-durum',
}: {
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}) {
  return (
    <Card style={{ alignItems: 'flex-start' }}>
      <View testID={testID} style={{ gap: spacing.sm }}>
        <T variant="heading" accessibilityRole="header">
          {title}
        </T>
        {message ? <T color={colors.inkMuted}>{message}</T> : null}
        {action ? <Button kind="secondary" label={action.label} onPress={action.onPress} /> : null}
      </View>
    </Card>
  );
}

/** `seconds` saniyeden geriye sayar (429 `Retry-After`); 0'a inince tekrar deneme açılır. */
export function useCountdown(seconds: number | null): number {
  const [left, setLeft] = useState(seconds ?? 0);
  useEffect(() => {
    setLeft(seconds ?? 0);
    if (!seconds) return;
    const started = Date.now();
    const id = setInterval(() => {
      const rest = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(rest);
      if (rest === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [seconds]);
  return left;
}

/**
 * Hata kutusu: Türkçe başlık, alan hataları, sunucunun istek kimliği (destek için seçilebilir metin) ve
 * 429'da `Retry-After` süresi dolana kadar kapalı tekrar dene düğmesi.
 */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const e = toUserError(error);
  const wait = useCountdown(e.retryAfterSeconds);
  return (
    <Notice tone="danger" testID="hata">
      <T variant="bodyStrong" color={colors.danger} role="alert">
        {e.title}
      </T>
      {e.details.map((d) => (
        <T key={d} color={colors.danger}>
          • {d}
        </T>
      ))}
      {wait > 0 ? (
        <T color={colors.danger} testID="hata-bekleme">
          {tr.errors.retryIn(wait)}
        </T>
      ) : null}
      {e.requestId ? (
        <T variant="small" color={colors.inkMuted} selectable testID="hata-istek-kimligi">
          {tr.errors.requestId(e.requestId)}
        </T>
      ) : null}
      {onRetry ? (
        <Button kind="secondary" label={tr.common.retry} onPress={onRetry} disabled={wait > 0} />
      ) : null}
    </Notice>
  );
}

export function OfflineBanner() {
  return (
    <View style={s.offline} accessibilityLiveRegion="assertive" role="alert" testID="cevrimdisi">
      <T variant="bodyStrong" color={colors.inkInverse}>
        {tr.network.offline}
      </T>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    bar: { backgroundColor: colors.surfaceAlt, borderRadius: radius.sm },
    offline: { backgroundColor: colors.ink, padding: spacing.md },
  }),
);
