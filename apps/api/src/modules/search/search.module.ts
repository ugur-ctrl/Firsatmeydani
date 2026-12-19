import { Module } from '@nestjs/common';
import { ENV, Env } from '../../config/env';
import { CatalogModule } from '../catalog/catalog.module';
import { DealScoringModule } from '../deal-scoring/deal-scoring.module';
import { ProviderAdaptersModule } from '../provider-adapters/provider-adapters.module';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';
import { SEARCH_CONFIG, SearchConfig } from './search.config';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  imports: [ProviderAdaptersModule, CatalogModule, DealScoringModule],
  controllers: [SearchController, OffersController],
  providers: [
    SearchService,
    OffersService,
    {
      provide: SEARCH_CONFIG,
      inject: [ENV],
      useFactory: (env: Env): SearchConfig => ({
        offerMaxAgeMs: env.OFFER_MAX_AGE_SECONDS * 1000,
        observationDedupMs: 15 * 60_000,
      }),
    },
  ],
  exports: [OffersService],
})
export class SearchModule {}
