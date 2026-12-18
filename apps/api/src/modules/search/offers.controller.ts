import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { OffersService } from './offers.service';

@Controller('offers')
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get(':offerId')
  detail(@Param('offerId') offerId: string) {
    return this.offers.detail(offerId);
  }

  @Post(':offerId/reprice')
  @HttpCode(200)
  reprice(@Param('offerId') offerId: string) {
    return this.offers.reprice(offerId);
  }
}
