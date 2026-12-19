import { Global, Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PrismaService } from '../catalog/prisma.service';
import { PrismaStore } from './prisma.store';
import { STORE } from './store';

/** Aşama 4 kalıcılık katmanı (PostgreSQL). Testlerde STORE bellek içi depoyla değiştirilir. */
@Global()
@Module({
  imports: [CatalogModule],
  providers: [
    {
      provide: STORE,
      inject: [PrismaService],
      useFactory: (db: PrismaService) => new PrismaStore(db),
    },
  ],
  exports: [STORE],
})
export class StoreModule {}
