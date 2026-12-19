import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ErrorState } from '@/components/states';
import { Button, Chip, Notice, Screen, T, TextField } from '@/components/ui';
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
    onSuccess: () => router.back(),
  });
  return (
    <Screen testID="kayit">
      <TextField label="Ad soyad" value={fullName} onChangeText={setFullName} autoComplete="name" />
      <TextField label="E-posta" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <TextField label="Cep telefonu (isteğe bağlı)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
      <TextField label="Parola" hint="En az 10 karakter" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <Chip label="KVKK aydınlatma metnini okudum (zorunlu)" selected={kvkk} onPress={() => setKvkk(!kvkk)} />
      <T variant="small" color={colors.inkMuted}>
        Aydınlatma metninin son hali hukuki inceleme sonrası yayımlanacaktır.
      </T>
      <Chip label="Kampanya e-postaları almak istiyorum (isteğe bağlı)" selected={marketing} onPress={() => setMarketing(!marketing)} />
      {register.error ? <ErrorState error={register.error} /> : null}
      {!kvkk ? <Notice tone="info">Devam etmek için KVKK aydınlatma metnini onaylayın.</Notice> : null}
      <Button label="Hesap oluştur" onPress={() => register.mutate()} loading={register.isPending} disabled={!kvkk || !email || !password || !fullName} />
    </Screen>
  );
}
