/**
 * Devre kesici: art arda `failureThreshold` hata → OPEN (çağrılar hemen reddedilir).
 * `openMs` sonra HALF_OPEN: tek deneme çağrısına izin verilir; başarılıysa CLOSED, değilse OPEN.
 */
export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  failureThreshold: number;
  openMs: number;
}

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failures = 0;
  private openedAt = 0;
  private probeInFlight = false;

  constructor(
    private readonly opts: CircuitBreakerOptions,
    private readonly now: () => number = Date.now,
  ) {}

  currentState(): CircuitState {
    if (this.state === 'OPEN' && this.now() - this.openedAt >= this.opts.openMs) {
      this.state = 'HALF_OPEN';
      this.probeInFlight = false;
    }
    return this.state;
  }

  /** Çağrıya izin var mı? HALF_OPEN'da yalnız tek deneme. */
  tryAcquire(): boolean {
    const s = this.currentState();
    if (s === 'CLOSED') return true;
    if (s === 'HALF_OPEN' && !this.probeInFlight) {
      this.probeInFlight = true;
      return true;
    }
    return false;
  }

  onSuccess(): void {
    this.failures = 0;
    this.state = 'CLOSED';
    this.probeInFlight = false;
  }

  onFailure(): void {
    this.probeInFlight = false;
    if (this.state === 'HALF_OPEN') {
      this.trip();
      return;
    }
    this.failures += 1;
    if (this.failures >= this.opts.failureThreshold) this.trip();
  }

  /** Sağlayıcı kaynaklı olmayan sonuçta (ör. 404) deneme hakkını geri ver. */
  onNeutral(): void {
    this.probeInFlight = false;
  }

  consecutiveFailures(): number {
    return this.failures;
  }

  private trip(): void {
    this.state = 'OPEN';
    this.openedAt = this.now();
    this.failures = 0;
  }
}
