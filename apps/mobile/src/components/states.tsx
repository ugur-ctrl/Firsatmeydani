import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { tr } from '@/i18n/tr';
import { toUserError } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme/tokens';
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
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: false }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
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

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const e = toUserError(error);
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
      {onRetry ? <Button kind="secondary" label={tr.common.retry} onPress={onRetry} /> : null}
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

const s = StyleSheet.create({
  bar: { backgroundColor: colors.surfaceAlt, borderRadius: radius.sm },
  offline: { backgroundColor: colors.ink, padding: spacing.md },
});
