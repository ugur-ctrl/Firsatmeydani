/**
 * Personel hesabı oluşturma (yalnız geliştirme/test ortamı). Gerçek kişi verisi kullanılmaz: e-posta
 * ayrılmış test alan adlarından olmalıdır (example.com/.org/.net, *.test, *.example, *.invalid).
 *
 *   pnpm --filter @firsatmeydani/api staff:create --email destek1@example.test --role SUPPORT --name "Test Destek"
 *
 * Rastgele parola bir kez ekrana yazılır (veritabanında argon2id özeti). Hesap MFA'sız açılır; personel ilk
 * girişten sonra `/v1/auth/mfa/setup` + `/v1/auth/mfa/activate` ile TOTP kurmadan `/v1/admin` uçlarına erişemez.
 * Üretimde hesap açma bu betikle yapılmaz (bkz. docs/RUNBOOK_DAGITIM.md).
 */
import { randomBytes } from 'node:crypto';
import { systemClock } from '../src/common/clock';
import { newId } from '../src/common/ids';
import { isCommonPassword } from '../src/common/security/common-passwords';
import { PiiCipher } from '../src/common/security/pii-cipher';
import { loadEnv } from '../src/config/env';
import { writeAudit } from '../src/modules/audit/audit';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import { hashPassword } from '../src/modules/identity/password';
import { PrismaStore } from '../src/modules/store/prisma.store';
import type { Store } from '../src/modules/store/store';
import type { UserRole, UserRow } from '../src/modules/store/store.types';

export const STAFF_ROLES = ['SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const RESERVED_DOMAIN =
  /@(example\.(com|org|net)|[a-z0-9-]+(\.[a-z0-9-]+)*\.(test|example|invalid))$/;

export interface StaffInput {
  email: string;
  roles: StaffRole[];
  fullName: string;
}

export function parseArgs(argv: string[]): StaffInput {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const email = get('--email')?.trim().toLowerCase();
  const roleArg = get('--role');
  const fullName = get('--name')?.trim() ?? 'Test Personel';
  if (!email || !roleArg) {
    throw new Error(
      'Kullanım: staff:create --email <ad@example.test> --role <SUPPORT|OPERATIONS|FINANCE|ADMIN>[,…] [--name "Ad"]',
    );
  }
  if (!RESERVED_DOMAIN.test(email)) {
    throw new Error(
      'Yalnız test alan adları kabul edilir (example.com/.org/.net, *.test, *.example, *.invalid).',
    );
  }
  const roles = roleArg.split(',').map((r) => r.trim().toUpperCase());
  for (const r of roles) {
    if (!(STAFF_ROLES as readonly string[]).includes(r))
      throw new Error(`Geçersiz personel rolü: ${r}`);
  }
  if (fullName.length < 2 || fullName.length > 120) throw new Error('Ad 2–120 karakter olmalı.');
  return { email, roles: [...new Set(roles)] as StaffRole[], fullName };
}

export function generatePassword(): string {
  return randomBytes(18).toString('base64url');
}

/** Hesabı ve denetim kaydını tek işlemde yazar; parolayı döndürür (çağıran bir kez gösterir). */
export async function createStaff(
  store: Store,
  pii: PiiCipher,
  now: Date,
  input: StaffInput,
  password = generatePassword(),
  minLength = 10,
): Promise<{ id: string; password: string }> {
  // Rastgele üretilen parola her zaman geçer; elle verilen parola kayıt/sıfırlama ile aynı kurala tabidir.
  if (password.length < minLength) throw new Error(`Parola en az ${minLength} karakter olmalı.`);
  if (isCommonPassword(password))
    throw new Error('Parola çok yaygın veya kolay tahmin edilebilir.');
  const id = newId('usr');
  const user: UserRow = {
    id,
    email: input.email,
    passwordHash: await hashPassword(password),
    piiCipher: pii.encryptJson({ fullName: input.fullName }, `user:${id}`),
    piiKeyVersion: pii.currentVersion,
    roles: input.roles as UserRole[],
    marketingConsent: false,
    kvkkConsentAt: now,
    createdAt: now,
    updatedAt: now,
    mfaSecretCipher: null,
    mfaPendingCipher: null,
    mfaEnabledAt: null,
    mfaLastStep: null,
    disabledAt: null,
  };
  await store.tx(async (r) => {
    await r.insertUser(user);
    await writeAudit(
      r,
      now,
      { type: 'SYSTEM', id: 'staff-cli' },
      'STAFF_ACCOUNT_CREATED',
      { type: 'user', id },
      {
        roles: input.roles,
      },
    );
  });
  return { id, password };
}

async function main(): Promise<void> {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    throw new Error('Bu betik üretimde çalıştırılmaz (bkz. docs/RUNBOOK_DAGITIM.md).');
  }
  const input = parseArgs(process.argv.slice(2));
  const db = new PrismaService(env.DATABASE_URL);
  const pii = new PiiCipher(env.PII_KEY_VERSION, env.PII_ENCRYPTION_KEY);
  try {
    const { id, password } = await createStaff(
      new PrismaStore(db),
      pii,
      systemClock.now(),
      input,
      generatePassword(),
      env.PASSWORD_MIN_LENGTH,
    );
    process.stdout.write(
      [
        `Personel hesabı oluşturuldu: ${id} (${input.roles.join(', ')})`,
        `E-posta: ${input.email}`,
        `Geçici parola (yalnız şimdi gösterilir): ${password}`,
        'Sonraki adım: giriş yapın, /v1/auth/mfa/setup ve /v1/auth/mfa/activate ile TOTP kurun.',
        '',
      ].join('\n'),
    );
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
