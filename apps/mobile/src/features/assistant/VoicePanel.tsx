import { Linking, Platform, View } from 'react-native';
import { Button, Card, Notice, Row, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, spacing } from '@/theme/tokens';
import type { useVoice } from './useVoice';

/**
 * Açık onay kartı ve sesle giriş durumu. İki seçenek eşit görünür; ret, yazarak aramayı etkilemez.
 * Metin TASLAKTIR: yayından önce hukuk onayı gerekir (docs/GUVENLIK.md "Sesle arama").
 */
export function VoicePanel({ voice }: { voice: ReturnType<typeof useVoice> }) {
  if (voice.phase === 'consent') {
    return (
      <Card testID="ses-onayi">
        <T variant="heading" accessibilityRole="header">
          {tr.voice.consentTitle}
        </T>
        {tr.voice.consentPoints.map((p) => (
          <T key={p}>{`• ${p}`}</T>
        ))}
        <T variant="small" color={colors.inkMuted}>
          {tr.voice.consentDraft}
        </T>
        <Row wrap>
          <Button
            kind="secondary"
            label={tr.voice.accept}
            onPress={() => void voice.accept()}
            testID="ses-onayla"
          />
          <Button
            kind="secondary"
            label={tr.voice.decline}
            onPress={voice.decline}
            testID="ses-reddet"
          />
        </Row>
      </Card>
    );
  }
  if (voice.phase === 'listening') {
    return (
      <Notice live="polite" testID="ses-dinleniyor">
        {tr.voice.listening}
      </Notice>
    );
  }
  if (voice.problem) {
    return (
      <Notice tone="warning" live="polite" testID="ses-sorunu">
        <View style={{ gap: spacing.xs }}>
          <T color={colors.warningText}>{tr.voice.problem[voice.problem]}</T>
          {voice.problem === 'denied' && Platform.OS !== 'web' ? (
            <Button
              kind="ghost"
              label={tr.voice.openSettings}
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </View>
      </Notice>
    );
  }
  return null;
}
