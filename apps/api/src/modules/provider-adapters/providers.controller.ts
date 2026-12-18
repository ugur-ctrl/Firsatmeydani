import { Controller, Get, Inject } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ALL_CAPABILITIES } from './adapter.types';
import { ProviderError } from './provider-error';
import { PROVIDER_REGISTRY, ProviderRegistry } from './provider-registry';

@Controller('providers')
export class ProvidersController {
  constructor(
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Sağlayıcı sağlığı, devre kesici durumu ve yetenek listesi (desteklenmeyenler açıkça). */
  @Get('health')
  async health() {
    const providers = await Promise.all(
      this.registry.all().map(async (a) => {
        let status: 'up' | 'degraded' | 'down' | 'unknown' = 'unknown';
        let latencyMs: number | null = null;
        let errorCode: string | null = null;
        try {
          const r = await a.health();
          if (r.kind === 'ok') {
            status = r.value.status;
            latencyMs = r.value.latencyMs;
          }
        } catch (err) {
          status = 'down';
          errorCode = err instanceof ProviderError ? err.code : 'UNAVAILABLE';
        }
        const snap = a.snapshot();
        if (status === 'up' && snap.circuit !== 'CLOSED') status = 'degraded';
        return {
          id: a.id,
          name: a.name,
          type: a.type,
          mock: a.isMock,
          status,
          latencyMs,
          errorCode,
          circuit: snap.circuit,
          capabilities: {
            supported: ALL_CAPABILITIES.filter((c) => a.capabilities.has(c)),
            unsupported: ALL_CAPABILITIES.filter((c) => !a.capabilities.has(c)),
          },
        };
      }),
    );
    return { checkedAt: this.clock.now().toISOString(), mock: true, providers };
  }
}
