import { Clock } from '../../common/clock';
import { ProviderAdapter, ProviderType } from './adapter.types';
import { MOCK_PROFILES, MockProfile } from './mock/mock-base';
import { MOCK_UCUS_A, MOCK_UCUS_B, MockFlightAdapter } from './mock/mock-flight.adapter';
import { MOCK_OTEL_A, MOCK_OTEL_B, MockHotelAdapter } from './mock/mock-hotel.adapter';
import { DEFAULT_POLICY, ResiliencePolicy, ResilientAdapter } from './resilience/resilient-adapter';

export const PROVIDER_REGISTRY = Symbol('PROVIDER_REGISTRY');

/** Yetkili sağlayıcıların (şimdilik yalnız mock) dayanıklılık katmanıyla sarılmış listesi. */
export class ProviderRegistry {
  private readonly byId = new Map<string, ResilientAdapter>();

  constructor(adapters: ResilientAdapter[]) {
    for (const a of adapters) {
      if (this.byId.has(a.id)) throw new Error(`Yinelenen sağlayıcı: ${a.id}`);
      this.byId.set(a.id, a);
    }
  }

  all(): ResilientAdapter[] {
    return [...this.byId.values()];
  }

  ofType(type: ProviderType): ResilientAdapter[] {
    return this.all().filter((a) => a.type === type);
  }

  get(id: string): ResilientAdapter | undefined {
    return this.byId.get(id);
  }
}

/** Mock sağlayıcı kümesini kurar. Gerçek sağlayıcı yoktur; PROVIDER_MODE yalnız 'mock' olabilir. */
export function createMockAdapters(clock: Clock, profile: MockProfile): ProviderAdapter[] {
  const b = MOCK_PROFILES[profile];
  return [
    new MockFlightAdapter(MOCK_UCUS_A, clock, b),
    new MockFlightAdapter(MOCK_UCUS_B, clock, b),
    new MockHotelAdapter(MOCK_OTEL_A, clock, b),
    new MockHotelAdapter(MOCK_OTEL_B, clock, b),
  ];
}

export function createRegistry(
  adapters: ProviderAdapter[],
  policy: Partial<ResiliencePolicy> = {},
): ProviderRegistry {
  return new ProviderRegistry(
    adapters.map((a) => new ResilientAdapter(a, { ...DEFAULT_POLICY, ...policy })),
  );
}
