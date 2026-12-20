import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ErrorState } from '@/components/states';
import { Button, Chip, Notice, Screen, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { normalizePhone } from '@/lib/pax';
import { useAuth } from '@/state/auth';
import { colors } from '@/theme/tokens';

export default function RegisterScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [kvkk, setKvkk] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const register = useMutation({
    mutationFn: () =>
      auth.register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        ...(phone.trim() ? { phone: normalizePhone(phone) } : {}),
        kvkkConsent: true,
        marketingConsent: marketing,
      }),
    // Doğrudan açılmışsa (ör. web'de yer imi) geri gidilecek ekran yoktur: hesaba dön.
    onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/hesap')),
  });
  return (
    <Screen testID="kayit">
      <TextField
        label={tr.account.fullName}
        value={fullName}
        onChangeText={setFullName}
        autoComplete="name"
      />
      <TextField
        label={tr.account.email}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <TextField
        label={tr.account.phoneOptional}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      <TextField
        label={tr.account.password}
        hint={tr.account.passwordHint}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      <Chip label={tr.account.kvkk} selected={kvkk} onPress={() => setKvkk(!kvkk)} />
      <T variant="small" color={colors.inkMuted}>
        {tr.account.kvkkPending}
      </T>
      <Chip
        label={tr.account.marketing}
        selected={marketing}
        onPress={() => setMarketing(!marketing)}
      />
      {register.error ? <ErrorState error={register.error} /> : null}
      {!kvkk ? <Notice tone="info">{tr.account.kvkkRequired}</Notice> : null}
      <Button
        label={tr.account.register}
        onPress={() => register.mutate()}
        loading={register.isPending}
        disabled={!kvkk || !email || !password || !fullName}
      />
    </Screen>
  );
}
