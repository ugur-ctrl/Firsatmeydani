import { useState } from 'react';
import { Button, Card, Screen, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { LICENSE_NOTICES, type LicenseNotice } from '@/legal/licenses';
import { colors } from '@/theme/tokens';

function NoticeCard({ notice }: { notice: LicenseNotice }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <T variant="heading" accessibilityRole="header">
        {notice.name}
      </T>
      <T variant="small" color={colors.inkMuted} selectable>
        {notice.copyright}
      </T>
      <T variant="bodyStrong">{notice.license}</T>
      <Button
        kind="ghost"
        label={open ? tr.account.licenseHide : tr.account.licenseShow}
        expanded={open}
        onPress={() => setOpen((v) => !v)}
        testID={`lisans-${notice.id}`}
      />
      {open ? (
        <T variant="small" selectable>
          {notice.text}
        </T>
      ) : null}
    </Card>
  );
}

export default function LicensesScreen() {
  return (
    <Screen testID="lisanslar">
      <T color={colors.inkMuted}>{tr.account.licensesIntro}</T>
      {LICENSE_NOTICES.map((n) => (
        <NoticeCard key={n.id} notice={n} />
      ))}
    </Screen>
  );
}
