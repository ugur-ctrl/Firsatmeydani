import { FixedClock } from '../../src/common/clock';
import { MOCK_PROFILES, MockBehavior } from '../../src/modules/provider-adapters/mock/mock-base';
import {
  MOCK_UCUS_A,
  MOCK_UCUS_B,
  MockFlightAdapter,
} from '../../src/modules/provider-adapters/mock/mock-flight.adapter';
import {
  MOCK_OTEL_A,
  MOCK_OTEL_B,
  MockHotelAdapter,
} from '../../src/modules/provider-adapters/mock/mock-hotel.adapter';

/** Testlerin "şimdi"si: 18 Aralık 2026 12:00 Türkiye saati. */
export const NOW = new Date('2026-12-18T09:00:00.000Z');
export const TODAY = '2026-12-18';

export function mockSet(clock: FixedClock, behavior: Partial<MockBehavior> = {}) {
  const b = { ...MOCK_PROFILES.fast, ...behavior };
  return {
    ucusA: new MockFlightAdapter(MOCK_UCUS_A, clock, b),
    ucusB: new MockFlightAdapter(MOCK_UCUS_B, clock, b),
    otelA: new MockHotelAdapter(MOCK_OTEL_A, clock, b),
    otelB: new MockHotelAdapter(MOCK_OTEL_B, clock, b),
  };
}
