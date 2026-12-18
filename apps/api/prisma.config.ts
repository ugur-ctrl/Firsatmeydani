import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 yapılandırması. `.env` otomatik yüklenmez: komutlar DATABASE_URL ortamdan okunarak çalışır
 * (yerelde `set -a && . ../../.env && set +a`). `prisma generate` veritabanına bağlanmaz.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://generate-only@localhost:5432/none',
  },
});
