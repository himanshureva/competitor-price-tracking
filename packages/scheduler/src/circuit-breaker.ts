export type CircuitState = "closed" | "open" | "half_open";

export interface CircuitBreakerOptions {
  failureThreshold: number;
  cooldownMs: number;
  /** Consecutive successes in half-open required to close. */
  successThreshold: number;
  now?: () => number;
}

export interface CircuitSnapshot {
  state: CircuitState;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  openedAt: number | null;
  opensUntil: number | null;
}

/**
 * Classic circuit breaker keyed by competitor (or any string key).
 * Open after N failures; after cooldown enter half-open; close after M successes.
 */
export class CircuitBreaker {
  private state: CircuitState = "closed";
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private openedAt: number | null = null;
  private readonly now: () => number;

  constructor(private readonly opts: CircuitBreakerOptions) {
    this.now = opts.now ?? (() => Date.now());
  }

  snapshot(): CircuitSnapshot {
    this.maybeTransitionFromOpen();
    return {
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      consecutiveSuccesses: this.consecutiveSuccesses,
      openedAt: this.openedAt,
      opensUntil:
        this.state === "open" && this.openedAt != null
          ? this.openedAt + this.opts.cooldownMs
          : null,
    };
  }

  /** Returns false when calls should be short-circuited. */
  allow(): boolean {
    this.maybeTransitionFromOpen();
    return this.state !== "open";
  }

  opensUntil(): number | null {
    const snap = this.snapshot();
    return snap.opensUntil;
  }

  recordSuccess(): void {
    this.maybeTransitionFromOpen();
    this.consecutiveFailures = 0;
    if (this.state === "half_open") {
      this.consecutiveSuccesses += 1;
      if (this.consecutiveSuccesses >= this.opts.successThreshold) {
        this.state = "closed";
        this.consecutiveSuccesses = 0;
        this.openedAt = null;
      }
      return;
    }
    this.consecutiveSuccesses = 0;
  }

  recordFailure(): void {
    this.maybeTransitionFromOpen();
    this.consecutiveSuccesses = 0;
    this.consecutiveFailures += 1;

    if (this.state === "half_open") {
      this.trip();
      return;
    }

    if (this.consecutiveFailures >= this.opts.failureThreshold) {
      this.trip();
    }
  }

  private trip(): void {
    this.state = "open";
    this.openedAt = this.now();
    this.consecutiveFailures = 0;
  }

  private maybeTransitionFromOpen(): void {
    if (this.state !== "open" || this.openedAt == null) return;
    if (this.now() - this.openedAt >= this.opts.cooldownMs) {
      this.state = "half_open";
      this.consecutiveSuccesses = 0;
    }
  }
}

export class CircuitBreakerRegistry {
  private readonly breakers = new Map<string, CircuitBreaker>();

  constructor(
    private readonly factory: (key: string) => CircuitBreakerOptions,
    private readonly now?: () => number,
  ) {}

  get(key: string): CircuitBreaker {
    let b = this.breakers.get(key);
    if (!b) {
      const opts = this.factory(key);
      b = new CircuitBreaker({ ...opts, now: opts.now ?? this.now });
      this.breakers.set(key, b);
    }
    return b;
  }

  snapshotAll(): Record<string, CircuitSnapshot> {
    const out: Record<string, CircuitSnapshot> = {};
    for (const [k, b] of this.breakers) {
      out[k] = b.snapshot();
    }
    return out;
  }
}
