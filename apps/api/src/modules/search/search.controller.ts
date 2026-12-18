import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { localDate } from '../../common/time';
import { parseOrThrow } from '../../common/zod-validation.pipe';
import { flightSearchSchema, hotelSearchSchema } from './search.schemas';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(
    private readonly search: SearchService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Post('flights')
  @HttpCode(200)
  flights(@Body() body: unknown) {
    const req = parseOrThrow(flightSearchSchema(localDate(this.clock.now())), body);
    return this.search.searchFlights(req);
  }

  @Post('hotels')
  @HttpCode(200)
  hotels(@Body() body: unknown) {
    const req = parseOrThrow(hotelSearchSchema(localDate(this.clock.now())), body);
    return this.search.searchHotels(req);
  }
}
