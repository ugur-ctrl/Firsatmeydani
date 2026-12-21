import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import { tr } from '@/i18n/tr';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, radius, spacing, themedStyles } from '@/theme/tokens';
import { Badge, Button, Row, T } from './ui';

export interface Decision {
  key: string;
  liked: boolean;
}

const SWIPE_DISTANCE = 90;
const SWIPE_VELOCITY = 0.5;
/** Sürüklemenin ardından web'de gelen tıklama bu süre içinde yok sayılır. */
const CLICK_GUARD_MS = 350;

/**
 * Tek tek gösterilen, sağa/sola kaydırılan kartlar. Kaydırma tek yol değildir: aynı eylemler altta düğme
 * olarak da vardır (WCAG 2.5.1). Kararlar üst bileşende tutulur; liste görünümüne geçince kaybolmaz.
 */
export function SwipeDeck<I>({
  items,
  keyOf,
  decisions,
  onDecide,
  onUndo,
  onOpen,
  renderCard,
  renderDone,
}: {
  items: I[];
  keyOf: (item: I) => string;
  decisions: Decision[];
  onDecide: (item: I, liked: boolean) => void;
  onUndo: () => void;
  onOpen: (item: I) => void;
  renderCard: (item: I, open: () => void) => ReactNode;
  renderDone: (liked: I[]) => ReactNode;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  const leaving = useRef(false);
  const draggedAt = useRef(0);

  const decided = new Map(decisions.map((d) => [d.key, d.liked]));
  const position = items.findIndex((i) => !decided.has(keyOf(i)));
  const current = position >= 0 ? items[position]! : null;

  const decide = (liked: boolean) => {
    if (!current || leaving.current) return;
    const finish = () => {
      leaving.current = false;
      x.setValue(0);
      onDecide(current, liked);
    };
    if (reduced) return finish();
    leaving.current = true;
    Animated.timing(x, {
      toValue: (liked ? 1 : -1) * width,
      duration: 180,
      useNativeDriver: false,
    }).start(finish);
  };
  // PanResponder bir kez kurulur; en güncel karar işlevini buradan okur.
  const decideRef = useRef(decide);
  decideRef.current = decide;

  const pan = useMemo(() => {
    const settle = () =>
      Animated.spring(x, { toValue: 0, bounciness: 0, useNativeDriver: false }).start();
    // Yalnız belirgin yatay hareket yakalanır; dikey kaydırma sayfaya kalır.
    const horizontal = (_: unknown, g: { dx: number; dy: number }) =>
      !leaving.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
    return PanResponder.create({
      onMoveShouldSetPanResponder: horizontal,
      onMoveShouldSetPanResponderCapture: horizontal,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        draggedAt.current = Date.now();
        x.setValue(g.dx);
      },
      onPanResponderRelease: (_, g) => {
        draggedAt.current = Date.now();
        const far = Math.abs(g.dx) > SWIPE_DISTANCE;
        const flick =
          Math.abs(g.dx) > 30 && Math.abs(g.vx) > SWIPE_VELOCITY && g.vx > 0 === g.dx > 0;
        if (far || flick) decideRef.current(g.dx > 0);
        else settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [x]);

  const undo = decisions.length ? (
    <Button kind="ghost" label={tr.deck.undo} onPress={onUndo} testID="kart-geri-al" />
  ) : null;

  if (!current) {
    return (
      <View style={s.done} testID="kartlar-bitti">
        {renderDone(items.filter((i) => decided.get(keyOf(i))))}
        {undo}
      </View>
    );
  }

  const fade = (from: number, to: number) =>
    x.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' });
  const open = () => {
    if (!leaving.current && Date.now() - draggedAt.current > CLICK_GUARD_MS) onOpen(current);
  };

  return (
    <View style={s.wrap} testID="kart-destesi">
      <T variant="small" color={colors.inkMuted}>
        {tr.deck.hint}
      </T>
      <T variant="bodyStrong" accessibilityLiveRegion="polite" testID="kart-sirasi">
        {tr.deck.progress(position + 1, items.length)}
      </T>
      <View style={s.clip}>
        <Animated.View
          key={keyOf(current)}
          {...pan.panHandlers}
          testID="kart"
          style={[
            s.card,
            {
              transform: [
                { translateX: x },
                {
                  rotate: x.interpolate({
                    inputRange: [-width, width],
                    outputRange: reduced ? ['0deg', '0deg'] : ['-10deg', '10deg'],
                  }),
                },
              ],
            },
          ]}
        >
          {renderCard(current, open)}
          <Animated.View
            style={[s.stamp, { left: spacing.md, opacity: fade(20, SWIPE_DISTANCE) }]}
            pointerEvents="none"
            aria-hidden
          >
            <Badge label={tr.deck.like} tone="success" />
          </Animated.View>
          <Animated.View
            style={[
              s.stamp,
              {
                right: spacing.md,
                opacity: x.interpolate({
                  inputRange: [-SWIPE_DISTANCE, -20],
                  outputRange: [1, 0],
                  extrapolate: 'clamp',
                }),
              },
            ]}
            pointerEvents="none"
            aria-hidden
          >
            <Badge label={tr.deck.pass} tone="danger" />
          </Animated.View>
        </Animated.View>
      </View>
      <Row>
        <Button
          kind="secondary"
          label={tr.deck.pass}
          onPress={() => decide(false)}
          style={s.action}
          testID="kart-gec"
        />
        <Button
          label={tr.deck.like}
          onPress={() => decide(true)}
          style={s.action}
          testID="kart-begen"
        />
      </Row>
      {undo}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: spacing.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
    done: { gap: spacing.md },
    // Kart ekrandan çıkarken yatay taşma oluşmaz.
    clip: { overflow: 'hidden', borderRadius: radius.lg },
    // Web: yatay hareket karta, dikey hareket sayfaya; sürüklerken metin seçilmez.
    card: { touchAction: 'pan-y', userSelect: 'none' } as object,
    stamp: { position: 'absolute', top: spacing.sm },
    action: { flex: 1 },
  }),
);
