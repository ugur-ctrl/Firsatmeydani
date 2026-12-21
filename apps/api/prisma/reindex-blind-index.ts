/**
 * PII anahtar rotasyonu: rezervasyon iletişim e-postası kör indeksini güncel anahtarla yeniden hesaplar.
 * Partili, kaldığı yerden devam eden ve idempotent (bkz. src/modules/booking/blind-index.reindexer.ts).
 *
 *   pnpm --filter @firsatmeydani/api pii:reindex [--batch 500] [--max-batches N]
 *
 * Ön koşul: PII_ENCRYPTION_KEY/PII_KEY_VERSION yeni anahtar, PII_ENCRYPTION_KEY_PREVIOUS/
 * PII_KEY_VERSION_PREVIOUS eski anahtar. Adımlar: docs/RUNBOOK_DAGITIM.md §3.
 */
import { loadEnv } from '../src/config/env';
import { PiiCipher } from '../src/common/security/pii-cipher';
import { reindexContactEmailHashes } from '../src/modules/booking/blind-index.reindexer';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import { PrismaStore } from '../src/modules/store/prisma.store';

export function parseReindexArgs(argv: string[]): { batchSize: number; maxBatches?: number } {
  const num = (flag: string) => {
    const i = argv.indexOf(flag);
    if (i < 0) return undefined;
    const n = Number(argv[i + 1]);
    if (!Number.isInteger(n) || n < 1 || n > 10_000)
      throw new Error(`${flag} 1–10000 arası tam sayı olmalı`);
    return n;
  };
  const maxBatches = num('--max-batches');
  return { batchSize: num('--batch') ?? 500, ...(maxBatches ? { maxBatches } : {}) };
}

async function main(): Promise<void> {
  const env = loadEnv();
  const args = parseReindexArgs(process.argv.slice(2));
  const db = new PrismaService(env.DATABASE_URL);
  const pii = new PiiCipher(
    env.PII_KEY_VERSION,
    env.PII_ENCRYPTION_KEY,
    env.PII_ENCRYPTION_KEY_PREVIOUS && env.PII_KEY_VERSION_PREVIOUS
      ? { version: env.PII_KEY_VERSION_PREVIOUS, keyB64: env.PII_ENCRYPTION_KEY_PREVIOUS }
      : undefined,
  );
  try {
    const result = await reindexContactEmailHashes(new PrismaStore(db), pii, {
      ...args,
      onBatch: (p) =>
        process.stdout.write(
          `taranan=${p.scanned} güncellenen=${p.updated} çözülemeyen=${p.failed} son=${p.lastId ?? '-'}\n`,
        ),
    });
    process.stdout.write(
      result.done
        ? `Tamamlandı (anahtar sürümü ${pii.currentVersion}).${result.failed ? ` UYARI: ${result.failed} satır çözülemedi; önceki anahtarı kaldırmayın.` : ''}\n`
        : 'Parti sınırına ulaşıldı; kalan satırlar için betiği yeniden çalıştırın.\n',
    );
    if (result.failed) process.exitCode = 2;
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
