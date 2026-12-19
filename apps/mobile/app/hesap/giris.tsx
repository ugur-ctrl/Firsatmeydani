import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ErrorState } from '@/components/states';
import { Button, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/state/auth';

export default function LoginScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => auth.login({ email: email.trim(), password }),
    onSuccess: () => router.back(),
  });
  return (
    <Screen testID="giris">
      <TextField label="E-posta" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="giris-eposta" />
      <TextField label="Parola" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" testID="giris-parola" />
      {login.error ? <ErrorState error={login.error} /> : null}
      <Button label="Giriş yap" onPress={() => login.mutate()} loading={login.isPending} disabled={!email || !password} testID="giris-gonder" />
      <Button kind="ghost" label="Hesabınız yok mu? Hesap oluşturun" onPress={() => router.replace('/hesap/kayit')} />
    </Screen>
  );
}
