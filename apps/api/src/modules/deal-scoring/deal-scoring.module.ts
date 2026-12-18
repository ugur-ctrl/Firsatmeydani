import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { DealService } from './deal.service';
import { DealsController } from './deals.controller';

@Module({
  imports: [CatalogModule],
  controllers: [DealsController],
  providers: [DealService],
  exports: [DealService],
})
export class DealScoringModule {}
