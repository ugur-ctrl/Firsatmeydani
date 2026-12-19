import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../../common/clock';
import { STORE, Store } from '../../store/store';
import { BookingService } from '../booking.service';

/** Ödeme süresi dolan rezervasyonları EXPIRED yapar (BullMQ sürücüsünde periyodik, testlerde elle). */
@Injectable()
export class ExpirySweeper {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly bookings: BookingService,
  ) {}

  async sweep(limit = 100): Promise<number> {
    const due = await this.store.tx((r) =>
      r.listBookingsExpiring(
        ['AWAITING_PAYMENT', 'PRICE_CHANGED', 'PAYMENT_FAILED'],
        this.clock.now(),
        limit,
      ),
    );
    let n = 0;
    for (const b of due) if (await this.bookings.expire(b.id)) n++;
    return n;
  }
}
