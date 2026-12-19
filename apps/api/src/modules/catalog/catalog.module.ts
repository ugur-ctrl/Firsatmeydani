import { Inject, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { ENV, Env } from '../../config/env';
import { ProviderAdaptersModule } from '../provider-adapters/provider-adapters.module';
import { PROVIDER_REGISTRY, ProviderRegistry } from '../provider-adapters/provider-registry';
import { CATALOG_STORE, CatalogStore } from './catalog.store';
import { PrismaCatalogStore } from './prisma-catalog.store';
import { PrismaService } from './prisma.service';

@Module({
  imports: [ProviderAdaptersModule],
  providers: [
    {
      provide: PrismaService,
      inject: [ENV],
      useFactory: (env: Env) => new PrismaService(env.DATABASE_URL),
    },
    {
      provide: CATALOG_STORE,
      inject: [PrismaService],
      useFactory: (db: PrismaService) => new PrismaCatalogStore(db),
    },
  ],
  exports: [CATALOG_STORE, PrismaService],
})
export class CatalogModule implements OnApplicationBootstrap {
  private readonly log = new Logger('CatalogModule');

  constructor(
    @Inject(CATALOG_STORE) private readonly store: CatalogStore,
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
  ) {}

  /** Sağlayıcı ve mock tesis kataloğunu eşitle. DB yoksa uygulama yine açılır (readiness 503 verir). */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.store.syncReferenceData(
        this.registry
          .all()
          .map((a) => ({ id: a.id, name: a.name, type: a.type, isMock: a.isMock })),
      );
    } catch (err) {
      this.log.warn(
        `Referans veri eşitlenemedi, ilk yazmada yeniden denenecek: ${(err as Error).message}`,
      );
    }
  }
}
