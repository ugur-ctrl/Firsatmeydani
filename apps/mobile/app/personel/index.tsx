import type { MfaSetup } from '@firsatmeydani/api-client';
import { useMutation } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ErrorState } from '@/components/states';
import { Button, Card, Notice, Screen, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { can, type Permission } from '@/staff/roles';
import { staffSession, useStaffSession } from '@/staff/session';
import { FieldError, QrCode, StaffScreen } from '@/staff/ui';
import { isTotpCode, normalizeRecoveryCode } from '@/staff/validation';

/** Personel giriş noktası: oturum aşamasına göre giriş, MFA kurulum/doğrulama, kurtarma kodları ya da panel. */
export default function StaffHome() {
  const session = useStaffSession();
  switch (session.phase) {
    case 'signedOut':
      return <LoginStep />;
    case 'setup':
      return <SetupStep />;
    case 'recovery':
      return <RecoveryCodesStep codes={session.recoveryCodes ?? []} />;
    case 'verify':
      return <VerifyStep />;
    case 'ready':
      return <Dashboard />;
  }
}

function SessionNotice() {
  const { notice } = useStaffSession();
  if (notice === 'expired') return <Notice tone="warning">{tr.staff.session.expired}</Notice>;
  if (notice === 'mfaAgain') return <Notice tone="warning">{tr.staff.session.mfaAgain}</Notice>;
  return null;
}

function LoginStep() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notStaff, setNotStaff] = useState(false);
  const login = useMutation({
    mutationFn: () => staffSession.login(email.trim(), password),
    onSuccess: (r) => setNotStaff(r === 'notStaff'),
  });
  return (
    <Screen testID="personel-giris">
      <T variant="title" role="heading">
        {tr.staff.login.title}
      </T>
      <Notice tone="warning">{tr.staff.testNotice}</Notice>
      <SessionNotice />
      <T>{tr.staff.login.intro}</T>
      <TextField
        label={tr.staff.login.email}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        testID="personel-eposta"
      />
      <TextField
        label={tr.staff.login.password}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        testID="personel-parola"
      />
      {notStaff ? <Notice tone="danger">{tr.staff.login.notStaff}</Notice> : null}
      {login.error ? <ErrorState error={login.error} /> : null}
      <Button
        label={tr.staff.login.submit}
        onPress={() => login.mutate()}
        loading={login.isPending}
        disabled={!email || !password}
        testID="personel-giris-gonder"
      />
    </Screen>
  );
}

function SetupStep() {
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);
  const start = useMutation({ mutationFn: staffSession.startSetup, onSuccess: setSetup });
  const activate = useMutation({ mutationFn: () => staffSession.activate(code.trim()) });
  return (
    <Screen testID="mfa-kurulum">
      <T variant="title" role="heading">
        {tr.staff.mfa.setupTitle}
      </T>
      <SessionNotice />
      <T>{tr.staff.mfa.setupIntro}</T>
      {!setup ? (
        <Button
          label={tr.staff.mfa.setupStart}
          onPress={() => start.mutate()}
          loading={start.isPending}
          testID="mfa-kurulum-baslat"
        />
      ) : (
        <Card>
          <QrCode value={setup.otpauthUri} />
          <T variant="bodyStrong">{tr.staff.mfa.secretLabel}</T>
          <T selectable testID="mfa-gizli-anahtar" style={{ fontFamily: 'monospace' }}>
            {setup.secret}
          </T>
          <TextField
            label={tr.staff.mfa.codeLabel}
            hint={tr.staff.mfa.codeHint}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={6}
            testID="mfa-kod"
          />
          {touched && !isTotpCode(code) ? (
            <FieldError>{tr.staff.mfa.codeInvalid}</FieldError>
          ) : null}
          {activate.error ? <ErrorState error={activate.error} /> : null}
          <Button
            label={tr.staff.mfa.activate}
            loading={activate.isPending}
            testID="mfa-etkinlestir"
            onPress={() => {
              setTouched(true);
              if (isTotpCode(code)) activate.mutate();
            }}
          />
        </Card>
      )}
      {start.error ? <ErrorState error={start.error} /> : null}
      <Button
        kind="ghost"
        label={tr.staff.session.logout}
        onPress={() => void staffSession.logout()}
      />
    </Screen>
  );
}

function RecoveryCodesStep({ codes }: { codes: string[] }) {
  return (
    <Screen testID="mfa-kurtarma-kodlari">
      <T variant="title" role="heading">
        {tr.staff.mfa.recoveryTitle}
      </T>
      <Notice tone="warning">{tr.staff.mfa.recoveryIntro}</Notice>
      <Card>
        {codes.map((c) => (
          <T key={c} selectable testID="mfa-kurtarma-kodu" style={{ fontFamily: 'monospace' }}>
            {c}
          </T>
        ))}
      </Card>
      <Button
        label={tr.staff.mfa.recoveryAck}
        onPress={() => staffSession.acknowledgeRecoveryCodes()}
        testID="mfa-kodlari-kaydettim"
      />
    </Screen>
  );
}

function VerifyStep() {
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);
  const recovery = normalizeRecoveryCode(code);
  const valid = useRecovery ? !!recovery : isTotpCode(code);
  const verify = useMutation({
    mutationFn: () =>
      staffSession.verify(useRecovery ? { recoveryCode: recovery! } : { code: code.trim() }),
  });
  return (
    <Screen testID="mfa-dogrulama">
      <T variant="title" role="heading">
        {tr.staff.mfa.verifyTitle}
      </T>
      <SessionNotice />
      <T>{tr.staff.mfa.verifyIntro}</T>
      <TextField
        label={useRecovery ? tr.staff.mfa.recoveryLabel : tr.staff.mfa.codeLabel}
        hint={useRecovery ? tr.staff.mfa.recoveryHint : tr.staff.mfa.codeHint}
        value={code}
        onChangeText={setCode}
        keyboardType={useRecovery ? 'default' : 'number-pad'}
        autoCapitalize="characters"
        autoComplete="one-time-code"
        maxLength={useRecovery ? 19 : 6}
        testID="mfa-kod"
      />
      {touched && !valid ? (
        <FieldError>
          {useRecovery ? tr.staff.mfa.recoveryInvalid : tr.staff.mfa.codeInvalid}
        </FieldError>
      ) : null}
      {verify.error ? <ErrorState error={verify.error} /> : null}
      <Button
        label={tr.staff.mfa.verify}
        loading={verify.isPending}
        testID="mfa-dogrula"
        onPress={() => {
          setTouched(true);
          if (valid) verify.mutate();
        }}
      />
      <Button
        kind="ghost"
        label={useRecovery ? tr.staff.mfa.useTotp : tr.staff.mfa.useRecovery}
        testID="mfa-kurtarma-gecis"
        onPress={() => {
          setUseRecovery(!useRecovery);
          setCode('');
          setTouched(false);
        }}
      />
      <Button
        kind="ghost"
        label={tr.staff.session.logout}
        onPress={() => void staffSession.logout()}
      />
    </Screen>
  );
}

const LINKS: { href: Href; label: string; permission: Permission; testID: string }[] = [
  {
    href: '/personel/rezervasyonlar',
    label: tr.staff.nav.bookings,
    permission: 'bookings',
    testID: 'nav-rezervasyonlar',
  },
  {
    href: '/personel/inceleme',
    label: tr.staff.nav.manualReview,
    permission: 'manualReview',
    testID: 'nav-inceleme',
  },
  {
    href: '/personel/iadeler',
    label: tr.staff.nav.refunds,
    permission: 'refunds',
    testID: 'nav-iadeler',
  },
  {
    href: '/personel/iptal-talepleri',
    label: tr.staff.nav.cancellations,
    permission: 'cancellations',
    testID: 'nav-iptal-talepleri',
  },
  {
    href: '/personel/saglayicilar',
    label: tr.staff.nav.providers,
    permission: 'providers',
    testID: 'nav-saglayicilar',
  },
  {
    href: '/personel/mutabakat',
    label: tr.staff.nav.reconciliation,
    permission: 'reconciliation',
    testID: 'nav-mutabakat',
  },
  {
    href: '/personel/denetim',
    label: tr.staff.nav.audit,
    permission: 'audit',
    testID: 'nav-denetim',
  },
];

function Dashboard() {
  const session = useStaffSession();
  const router = useRouter();
  return (
    <StaffScreen testID="personel-panel">
      {session.recoveryRemaining !== null ? (
        <Notice tone={session.recoveryRemaining <= 3 ? 'warning' : 'info'}>
          {tr.staff.mfa.recoveryRemaining(session.recoveryRemaining)}
        </Notice>
      ) : null}
      {LINKS.filter((l) => can(session.user, l.permission)).map((l) => (
        <Button
          key={l.testID}
          kind="secondary"
          label={l.label}
          testID={l.testID}
          onPress={() => router.push(l.href)}
        />
      ))}
    </StaffScreen>
  );
}
