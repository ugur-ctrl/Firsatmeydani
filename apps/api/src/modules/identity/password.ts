import * as argon2 from 'argon2';

/**
 * Parola özeti: argon2id (OWASP önerisi: m=19 MiB, t=2, p=1). Özet kendi parametrelerini taşır;
 * parametre yükseltildiğinde `needsRehash` true döner.
 */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

let dummyHash: Promise<string> | null = null;

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/** Kullanıcı yokken de aynı maliyette doğrulama yapılır (kullanıcı varlığı zamanlamadan sızmasın). */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= argon2.hash('firsatmeydani-dummy-password', OPTIONS);
  await verifyPassword(await dummyHash, password);
  return false;
}

export function needsRehash(hash: string): boolean {
  return argon2.needsRehash(hash, OPTIONS);
}
