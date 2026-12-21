import type { ReactNode, Ref, RefObject } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CONTENT_MAX_WIDTH,
  MAX_FONT_SCALE,
  MIN_TOUCH,
  colors,
  fonts,
  radius,
  spacing,
  themedStyles,
  typography,
} from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Variant = keyof typeof typography;

/**
 * FG-08: web klavye odak göstergesi. react-native-web Pressable durumunda `focused` verir; 2 px `focus` rengi
 * çerçeve + 2 px boşluk. `inset` taşan içeriği kırpan kaplarda (Segmented) çerçeveyi içe alır.
 */
export function focusRing(state: { pressed: boolean }, inset = false): ViewStyle | null {
  const focused = (state as { focused?: boolean }).focused;
  if (Platform.OS !== 'web' || !focused) return null;
  return {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: colors.focus,
    outlineOffset: inset ? -3 : 2,
  } as ViewStyle;
}

/** Tipografi token'lı metin; dinamik yazı boyutu açık (üst sınır MAX_FONT_SCALE). */
export function T({
  variant = 'body',
  color = colors.ink,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string }) {
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[typography[variant], { color }, style]}
      {...rest}
    />
  );
}

export function Screen({
  children,
  scroll = true,
  testID,
  scrollRef,
}: {
  children: ReactNode;
  scroll?: boolean;
  testID?: string;
  /** Formun hata özetine/bölümlerine kaydırmak için (FG-02). */
  scrollRef?: RefObject<ScrollViewInstance | null>;
}) {
  const inner = <View style={styles.content}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={['bottom', 'left', 'right']} testID={testID}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          accessibilityRole="none"
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

export function Row({
  children,
  style,
  wrap,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  wrap?: boolean;
}) {
  return <View style={[styles.row, wrap && styles.wrap, style]}>{children}</View>;
}

export function Spacer({ size = spacing.md }: { size?: number }) {
  return <View style={{ height: size }} />;
}

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  accessibilityHint,
  testID,
  style,
  expanded,
}: {
  label: string;
  onPress?: () => void;
  kind?: ButtonKind;
  /** Aç/kapa düğmeleri için (accessibilityState.expanded). */
  expanded?: boolean;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  const fg = kind === 'primary' || kind === 'danger' ? colors.inkInverse : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading, expanded }}
      aria-expanded={expanded}
      disabled={isDisabled}
      onPress={onPress}
      testID={testID}
      style={(state) => [
        styles.button,
        kind === 'primary' && {
          backgroundColor: state.pressed ? colors.primaryPressed : colors.primary,
        },
        kind === 'danger' && { backgroundColor: colors.danger },
        kind === 'secondary' && styles.buttonSecondary,
        kind === 'ghost' && styles.buttonGhost,
        isDisabled && styles.buttonDisabled,
        style,
        focusRing(state),
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : null}
      <T variant="bodyStrong" color={fg} style={styles.buttonLabel}>
        {label}
      </T>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  testID,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      testID={testID}
      style={(state) => [styles.chip, selected && styles.chipSelected, focusRing(state)]}
    >
      <T variant="small" color={selected ? colors.inkInverse : colors.ink} style={styles.chipText}>
        {selected ? `✓ ${label}` : label}
      </T>
    </Pressable>
  );
}

/** Tek seçimli düğme grubu (sekme benzeri). */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segmented}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={(state) => [
              styles.segment,
              selected && styles.segmentSelected,
              focusRing(state, true),
            ]}
            testID={`segment-${o.value}`}
          >
            <T variant="bodyStrong" color={selected ? colors.inkInverse : colors.primary}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TextField({
  label,
  error,
  hint,
  testID,
  inputRef,
  ...input
}: TextInputProps & {
  label: string;
  error?: string;
  hint?: string;
  testID?: string;
  /** Hata özetinden ilk hatalı alana odak için (FG-02). */
  inputRef?: Ref<TextInputInstance>;
}) {
  return (
    <View style={styles.field}>
      <T variant="bodyStrong" nativeID={testID ? `${testID}-label` : undefined}>
        {label}
      </T>
      {hint ? (
        <T variant="small" color={colors.inkMuted}>
          {hint}
        </T>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        aria-invalid={!!error}
        placeholderTextColor={colors.inkMuted}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.input, !!error && styles.inputError]}
        testID={testID}
        ref={inputRef}
        {...input}
      />
      {error ? (
        // FG-02: alan hataları kibarca duyurulur; toplu "alert" yalnız formun hata özetinde.
        <T
          variant="small"
          color={colors.danger}
          accessibilityLiveRegion="polite"
          aria-live="polite"
        >
          {error}
        </T>
      ) : null}
    </View>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  hint,
  testID,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  hint?: string;
  testID?: string;
}) {
  return (
    <View style={[styles.row, styles.stepper]} testID={testID}>
      <View style={styles.flex}>
        <T variant="bodyStrong">{label}</T>
        {hint ? (
          <T variant="small" color={colors.inkMuted}>
            {hint}
          </T>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr.common.decrease(label)}
        accessibilityState={{ disabled: value <= min }}
        disabled={value <= min}
        onPress={() => onChange(value - 1)}
        style={(state) => [styles.stepBtn, value <= min && styles.buttonDisabled, focusRing(state)]}
        testID={testID ? `${testID}-azalt` : undefined}
      >
        <T variant="title" color={colors.primary}>
          −
        </T>
      </Pressable>
      <T
        variant="heading"
        style={styles.stepValue}
        accessibilityLabel={tr.common.valueOf(label, value)}
        accessibilityLiveRegion="polite"
      >
        {value}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr.common.increase(label)}
        accessibilityState={{ disabled: value >= max }}
        disabled={value >= max}
        onPress={() => onChange(value + 1)}
        style={(state) => [styles.stepBtn, value >= max && styles.buttonDisabled, focusRing(state)]}
        testID={testID ? `${testID}-artir` : undefined}
      >
        <T variant="title" color={colors.primary}>
          +
        </T>
      </Pressable>
    </View>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  testID,
}: {
  label: string;
  tone?: 'neutral' | 'deal' | 'warning' | 'danger' | 'mock' | 'info' | 'success';
  testID?: string;
}) {
  const map = {
    neutral: [colors.surfaceAlt, colors.ink],
    deal: [colors.deal, colors.inkInverse],
    warning: [colors.warningSoft, colors.warningText],
    danger: [colors.dangerSoft, colors.danger],
    mock: [colors.mockSoft, colors.mockText],
    info: [colors.primarySoft, colors.primaryPressed],
    success: [colors.successSoft, colors.success],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} testID={testID}>
      <T variant="small" color={fg} style={styles.badgeText}>
        {label}
      </T>
    </View>
  );
}

export function Notice({
  children,
  tone = 'info',
  testID,
  live,
}: {
  children: ReactNode;
  tone?: 'info' | 'warning' | 'danger' | 'success';
  testID?: string;
  /** Canlı bölge (FG-01): içerik değişince ekran okuyucu ek dokunma gerekmeden okur. */
  live?: 'polite' | 'assertive';
}) {
  const bg = {
    info: colors.primarySoft,
    warning: colors.warningSoft,
    danger: colors.dangerSoft,
    success: colors.successSoft,
  }[tone];
  const fg = {
    info: colors.primaryPressed,
    warning: colors.warningText,
    danger: colors.danger,
    success: colors.success,
  }[tone];
  return (
    <View
      style={[styles.notice, { backgroundColor: bg, borderLeftColor: fg }]}
      testID={testID}
      accessibilityLiveRegion={live}
      role={live ? (live === 'assertive' ? 'alert' : 'status') : undefined}
      aria-live={live}
    >
      {typeof children === 'string' ? (
        <T color={fg === colors.primaryPressed ? colors.ink : fg}>{children}</T>
      ) : (
        children
      )}
    </View>
  );
}

const STUB_DASHES = Array.from({ length: 48 }, (_, i) => i);

/**
 * Bilet koçanı ayırıcısı (FG-22, GORSEL_DIL §8): kartın iki kenarında yarım daire çentik, arada mandalina
 * kesik çizgi. Yalnız dekor: ekran okuyucudan gizli, metin rengi olarak mandalina kullanılmaz.
 */
export function TicketStub() {
  return (
    <View
      style={styles.stub}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      testID="bilet-kocani"
    >
      <View style={[styles.stubNotch, styles.stubNotchLeft]} />
      <View style={styles.stubLine}>
        {STUB_DASHES.map((i) => (
          <View key={i} style={styles.stubDash} />
        ))}
      </View>
      <View style={[styles.stubNotch, styles.stubNotchRight]} />
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no" />;
}

export const styles = themedStyles(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    scroll: { flexGrow: 1, paddingBottom: spacing.xxl },
    content: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      padding: spacing.lg,
      gap: spacing.md,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      gap: spacing.sm,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    stub: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 16,
      // Kartın iç boşluğu + kenarlık kadar dışarı taşar; çentikler kart kenarına oturur.
      marginHorizontal: -(spacing.lg + 1),
    },
    stubNotch: {
      width: 9,
      height: 16,
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderWidth: 1,
    },
    stubNotchLeft: { borderTopRightRadius: 8, borderBottomRightRadius: 8, borderLeftWidth: 0 },
    stubNotchRight: { borderTopLeftRadius: 8, borderBottomLeftRadius: 8, borderRightWidth: 0 },
    stubLine: {
      flex: 1,
      flexDirection: 'row',
      overflow: 'hidden',
      gap: 4,
      marginHorizontal: spacing.xs,
    },
    stubDash: { width: 6, height: 2, borderRadius: 1, backgroundColor: colors.accent },
    wrap: { flexWrap: 'wrap' },
    flex: { flex: 1, minWidth: 0 },
    button: {
      minHeight: MIN_TOUCH,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: spacing.sm,
    },
    buttonLabel: { textAlign: 'center', flexShrink: 1 },
    buttonSecondary: {
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.primary,
    },
    buttonGhost: { backgroundColor: 'transparent' },
    buttonDisabled: { opacity: 0.45 },
    chip: {
      minHeight: MIN_TOUCH,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      backgroundColor: colors.surface,
      justifyContent: 'center',
    },
    chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontFamily: fonts.body600 },
    segmented: {
      flexDirection: 'row',
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.primary,
      overflow: 'hidden',
    },
    segment: {
      flex: 1,
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.surface,
    },
    segmentSelected: { backgroundColor: colors.primary },
    field: { gap: spacing.xs },
    input: {
      minHeight: MIN_TOUCH,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      color: colors.ink,
      fontSize: typography.body.fontSize,
    },
    inputError: { borderColor: colors.danger, borderWidth: 2 },
    stepper: { minHeight: MIN_TOUCH },
    stepBtn: {
      width: MIN_TOUCH,
      height: MIN_TOUCH,
      borderRadius: radius.pill,
      borderWidth: 1.5,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepValue: { minWidth: 28, textAlign: 'center' },
    badge: {
      alignSelf: 'flex-start',
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
    },
    badgeText: { fontFamily: fonts.body600 },
    notice: {
      borderRadius: radius.md,
      padding: spacing.md,
      borderLeftWidth: 4,
      gap: spacing.xs,
    },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  }),
);
