import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ErrorState } from '@/components/states';
import { Button, Screen, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { useAuth } from '@/state/auth';

export default function LoginScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => auth.login({ email: email.trim(), password }),
    // Doğrudan açılmışsa (ör. web'de yer imi) geri gidilecek ekran yoktur: hesaba dön.
    onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/hesap')),
  });
  return (
    <Screen testID="giris">
      <TextField
        label={tr.account.email}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        testID="giris-eposta"
      />
      <TextField
        label={tr.account.password}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        testID="giris-parola"
      />
      {login.error ? <ErrorState error={login.error} /> : null}
      <Button
        label={tr.account.login}
        onPress={() => login.mutate()}
        loading={login.isPending}
        disabled={!email || !password}
        testID="giris-gonder"
      />
      <Button
        kind="ghost"
        label={tr.account.toRegister}
        onPress={() => router.replace('/hesap/kayit')}
      />
    </Screen>
  );
}
