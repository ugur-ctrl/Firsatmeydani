import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModeNotice } from '@/components/brand';
import { Calendar } from '@/components/pickers';
import { Button, Row, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import { describeSearch } from '@/features/search/describe';
import { flightParams, hotelParams } from '@/features/search/params';
import { tr } from '@/i18n/tr';
import { addDays, todayTR } from '@/lib/dates';
import { formatDay } from '@/lib/format';
import { useRecentSearches } from '@/state/hooks';
import { recentSearchKey, type RecentSearch } from '@/state/storage';
import {
  CONTENT_MAX_WIDTH,
  MAX_FONT_SCALE,
  MIN_TOUCH,
  colors,
  radius,
  spacing,
  themedStyles,
  typography,
} from '@/theme/tokens';
import { edit, editableSlots, quickReplies, send, start, type Dialog } from './dialog';

const HEADER_HEIGHT = 56;
const MAX_RECENT_SHOWN = 3;

/** Sonuç düğmesinin metni: birden çok uçuş varsa gidiş/dönüş ayrılır. */
function searchLabel(r: RecentSearch, i: number, all: RecentSearch[]): string {
  if (r.kind === 'hotel') return tr.assistant.hotels(cityOf(r.region));
  const route = `${cityOf(r.origin)} → ${cityOf(r.destination)}`;
  if (all.filter((x) => x.kind === 'flight').length < 2) return tr.assistant.flights(route);
  return i === 0 ? tr.assistant.outbound(route) : tr.assistant.inbound(route);
}

/** Sohbetle arama ekranı. Bütün kurallar dialog.ts'te; burada yalnız çizim ve gezinme vardır. */
export function ChatSearch({ now }: { now?: Date }) {
  const router = useRouter();
  const recent = useRecentSearches();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const [dialog, setDialog] = useState<Dialog>(start);
  const [text, setText] = useState('');
  const [calendar, setCalendar] = useState(false);
  const today = todayTR(now);
  const last = dialog.messages[dialog.messages.length - 1]!;

  useEffect(() => {
    // Android ve web canlı bölgeyle duyurur; iOS'ta canlı bölge yoktur.
    if (Platform.OS === 'ios' && last.from === 'bot' && last.id > 1)
      AccessibilityInfo.announceForAccessibility(last.text);
  }, [last]);

  const open = (r: RecentSearch) => {
    recent.add({ ...r, savedAt: new Date().toISOString() });
    if (r.kind === 'flight') router.push({ pathname: '/ucus/sonuclar', params: flightParams(r) });
    else router.push({ pathname: '/otel/sonuclar', params: hotelParams(r) });
  };

  const submit = (value: string) => {
    if (!value.trim()) return;
    const next = send(dialog, value, now);
    setDialog(next);
    setText('');
    setCalendar(false);
    // Tek arama varsa doğrudan sonuçlara; birden çoksa sırayı kullanıcı seçer.
    if (next.phase === 'done' && next.searches.length === 1) open(next.searches[0]!);
  };

  const fresh = dialog.messages.length === 1;
  const usable = recent.list
    .filter((r) => (r.kind === 'flight' ? r.date : r.checkIn) >= today)
    .slice(0, MAX_RECENT_SHOWN);

  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
      testID="sohbet"
    >
      <ScrollView
        ref={scroll}
        style={s.flex}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (!fresh) scroll.current?.scrollToEnd({ animated: false });
        }}
      >
        <ModeNotice />
        <View
          style={s.messages}
          role="log"
          aria-live="polite"
          accessibilityLiveRegion="polite"
          testID="sohbet-mesajlar"
        >
          {dialog.messages.map((m) => (
            <View
              key={m.id}
              style={[s.bubble, m.from === 'user' ? s.user : s.bot]}
              accessible
              accessibilityLabel={
                m.from === 'user' ? tr.assistant.you(m.text) : tr.assistant.bot(m.text)
              }
              testID={`mesaj-${m.from}-${m.id}`}
            >
              <T color={m.from === 'user' ? colors.inkInverse : colors.ink}>{m.text}</T>
            </View>
          ))}
        </View>

        {dialog.phase === 'ask' ? (
          <Row wrap>
            {quickReplies(dialog).map((q, i) => (
              <Button
                key={q}
                kind="secondary"
                label={q}
                onPress={() => submit(q)}
                testID={`oneri-${i}`}
              />
            ))}
            {dialog.asked === 'date' ? (
              <Button
                kind="secondary"
                label={calendar ? tr.assistant.calendarClose : tr.assistant.calendarOpen}
                expanded={calendar}
                onPress={() => setCalendar(!calendar)}
                testID="takvim-ac"
              />
            ) : null}
          </Row>
        ) : null}
        {dialog.asked === 'date' && calendar ? (
          <View style={s.calendar}>
            <Calendar
              value={null}
              min={today}
              max={addDays(today, dialog.draft.kind === 'hotel' ? 365 : 330)}
              onSelect={(d) => submit(formatDay(d).replace(/^\S+, /, ''))}
            />
          </View>
        ) : null}

        {dialog.phase === 'confirm' ? (
          <View style={s.block}>
            <Button
              label={tr.assistant.search}
              onPress={() => submit(tr.assistant.search)}
              testID="sohbet-ara"
            />
            <T variant="small" color={colors.inkMuted}>
              {tr.assistant.editHint}
            </T>
            <Row wrap>
              {editableSlots(dialog.draft).map((slot) => (
                <Button
                  key={slot}
                  kind="secondary"
                  label={tr.assistant.slot[slot]}
                  accessibilityHint={tr.assistant.editA11y(tr.assistant.slot[slot])}
                  onPress={() => setDialog(edit(dialog, slot))}
                  testID={`degistir-${slot}`}
                />
              ))}
            </Row>
          </View>
        ) : null}

        {dialog.phase === 'done' ? (
          <View style={s.block}>
            {dialog.searches.map((r, i, all) => (
              <Button
                key={recentSearchKey(r)}
                label={searchLabel(r, i, all)}
                onPress={() => open(r)}
                testID={`sonuc-ac-${i}`}
              />
            ))}
            <Button
              kind="ghost"
              label={tr.assistant.restart}
              onPress={() => setDialog(start())}
              testID="yeni-arama"
            />
          </View>
        ) : null}

        {fresh && usable.length ? (
          <View style={s.block} testID="son-aramalar">
            <Row style={{ justifyContent: 'space-between' }} wrap>
              <T variant="heading" accessibilityRole="header">
                {tr.search.recentTitle}
              </T>
              <Button kind="ghost" label={tr.common.clear} onPress={recent.clear} />
            </Row>
            {usable.map((r) => (
              <Button
                key={recentSearchKey(r)}
                kind="secondary"
                label={describeSearch(r)}
                onPress={() => open(r)}
              />
            ))}
          </View>
        ) : null}
        {fresh ? (
          <T variant="small" color={colors.inkMuted}>
            {tr.assistant.privacy}
          </T>
        ) : null}
      </ScrollView>

      <View style={s.composer}>
        <View style={s.composerInner}>
          <TextInput
            style={s.input}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => submit(text)}
            submitBehavior="submit"
            returnKeyType="send"
            maxLength={300}
            autoCorrect={false}
            accessibilityLabel={tr.assistant.inputLabel}
            placeholder={tr.assistant.placeholder}
            placeholderTextColor={colors.inkMuted}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            testID="sohbet-girdi"
          />
          <Button
            label={tr.assistant.send}
            disabled={!text.trim()}
            onPress={() => submit(text)}
            testID="sohbet-gonder"
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    content: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      padding: spacing.lg,
      gap: spacing.md,
    },
    messages: { gap: spacing.sm },
    bubble: {
      maxWidth: '88%',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
    },
    bot: {
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderBottomLeftRadius: spacing.xs,
    },
    user: {
      alignSelf: 'flex-end',
      backgroundColor: colors.primary,
      borderBottomRightRadius: spacing.xs,
    },
    calendar: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.sm,
    },
    block: { gap: spacing.sm },
    composer: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    composerInner: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: MIN_TOUCH,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.surface,
      color: colors.ink,
      fontSize: typography.body.fontSize,
      fontFamily: typography.body.fontFamily,
    },
  }),
);
