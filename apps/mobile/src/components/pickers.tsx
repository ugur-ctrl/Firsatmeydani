import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  MONTHS_TR,
  WEEKDAYS_TR_SHORT,
  monthGrid,
  quickDates,
  todayTR,
  type Day,
  type QuickDate,
} from '@/lib/dates';
import { formatDay } from '@/lib/format';
import { tr } from '@/i18n/tr';
import { colors, MIN_TOUCH, radius, spacing, themedStyles } from '@/theme/tokens';
import { Chip, focusRing, Row, T } from './ui';

/** Seçim alanı: değeri gösterir, dokununca altında seçenekleri açar. */
export function SelectField({
  label,
  valueText,
  open,
  onToggle,
  children,
  testID,
}: {
  label: string;
  valueText: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      <T variant="bodyStrong">{label}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${valueText}`}
        accessibilityHint={open ? tr.search.selectClose : tr.search.selectOpen}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={(st) => [s.select, focusRing(st)]}
        testID={testID}
      >
        <T style={{ flex: 1 }}>{valueText}</T>
        <T color={colors.primary}>{open ? '▲' : '▼'}</T>
      </Pressable>
      {open ? <View style={s.panel}>{children}</View> : null}
    </View>
  );
}

export function OptionList<V extends string>({
  options,
  value,
  onSelect,
  testIDPrefix,
}: {
  options: { value: V; label: string; detail?: string }[];
  value: V;
  onSelect: (v: V) => void;
  testIDPrefix: string;
}) {
  return (
    <View accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, selected }}
            accessibilityLabel={o.detail ? `${o.label}, ${o.detail}` : o.label}
            onPress={() => onSelect(o.value)}
            style={(st) => [s.option, selected && s.optionSelected, focusRing(st, true)]}
            testID={`${testIDPrefix}-${o.value}`}
          >
            <T variant="bodyStrong" color={selected ? colors.primaryPressed : colors.ink}>
              {selected ? '✓ ' : ''}
              {o.label}
            </T>
            {o.detail ? (
              <T variant="small" color={colors.inkMuted}>
                {o.detail}
              </T>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Takvim: ay görünümü, geçmiş ve üst sınır dışı günler devre dışı. */
export function Calendar({
  value,
  onSelect,
  min,
  max,
  rangeStart,
  testIDPrefix = 'gun',
}: {
  value: Day | null;
  onSelect: (d: Day) => void;
  min: Day;
  max: Day;
  rangeStart?: Day | null;
  testIDPrefix?: string;
}) {
  const initial = value ?? min;
  const [ym, setYm] = useState({
    y: Number(initial.slice(0, 4)),
    m: Number(initial.slice(5, 7)) - 1,
  });
  const cells = monthGrid(ym.y, ym.m);
  const move = (delta: number) => {
    const m = ym.m + delta;
    setYm({ y: ym.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 });
  };
  const monthKey = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`;
  return (
    <View style={{ gap: spacing.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr.time.prevMonth}
          disabled={monthKey <= min.slice(0, 7)}
          onPress={() => move(-1)}
          style={(st) => [s.navBtn, monthKey <= min.slice(0, 7) && { opacity: 0.4 }, focusRing(st)]}
        >
          <T variant="heading" color={colors.primary}>
            ‹
          </T>
        </Pressable>
        <T variant="heading" accessibilityRole="header" accessibilityLiveRegion="polite">
          {MONTHS_TR[ym.m]} {ym.y}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr.time.nextMonth}
          disabled={monthKey >= max.slice(0, 7)}
          onPress={() => move(1)}
          style={(st) => [s.navBtn, monthKey >= max.slice(0, 7) && { opacity: 0.4 }, focusRing(st)]}
        >
          <T variant="heading" color={colors.primary}>
            ›
          </T>
        </Pressable>
      </Row>
      <View style={s.grid}>
        {WEEKDAYS_TR_SHORT.map((w) => (
          <View key={w} style={s.cell} importantForAccessibility="no" accessibilityElementsHidden>
            <T variant="small" color={colors.inkMuted}>
              {w}
            </T>
          </View>
        ))}
        {cells.map((d, i) => {
          if (!d) return <View key={`e${i}`} style={s.cell} />;
          const disabled = d < min || d > max;
          const selected = d === value;
          const inRange = !!rangeStart && !!value && d > rangeStart && d < value;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={formatDay(d)}
              accessibilityState={{ disabled, selected }}
              disabled={disabled}
              onPress={() => onSelect(d)}
              style={(st) => [
                s.cell,
                s.day,
                selected && s.daySelected,
                inRange && s.dayInRange,
                focusRing(st, true),
              ]}
              testID={`${testIDPrefix}-${d}`}
            >
              <T
                variant="bodyStrong"
                color={selected ? colors.inkInverse : disabled ? colors.border : colors.ink}
              >
                {Number(d.slice(8))}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function QuickDateChips({
  onPick,
  isSelected,
  now,
}: {
  onPick: (q: QuickDate) => void;
  isSelected: (q: QuickDate) => boolean;
  now?: Date;
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      <T variant="small" color={colors.inkMuted}>
        {tr.time.quickHint(formatDay(todayTR(now)))}
      </T>
      <Row wrap>
        {quickDates(now).map((q) => (
          <Chip
            key={q.id}
            label={q.label}
            selected={isSelected(q)}
            onPress={() => onPick(q)}
            testID={`hizli-${q.id}`}
            accessibilityLabel={`${q.label}: ${formatDay(q.start)}`}
          />
        ))}
      </Row>
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    select: {
      minHeight: MIN_TOUCH,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    panel: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      padding: spacing.sm,
    },
    option: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
    },
    optionSelected: { backgroundColor: colors.primarySoft },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: {
      width: `${100 / 7}%`,
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },
    day: { borderRadius: radius.sm },
    daySelected: { backgroundColor: colors.primary },
    dayInRange: { backgroundColor: colors.primarySoft },
    navBtn: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  }),
);
