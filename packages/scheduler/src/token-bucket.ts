export interface TokenBucketOptions {
  capacity: number;
  refillPerSecond: number;
  /** Injectable clock for tests. */
  now?: () => number;
}

/**
 * Per-competitor token bucket. `take()` waits until a token is available.
 */
export class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;
  private readonly now: () => number;

  constructor(private readonly opts: TokenBucketOptions) {
    if (opts.capacity <= 0) throw new Error("token bucket capacity must be > 0");
    if (opts.refillPerSecond <= 0) {
      throw new Error("token bucket refillPerSecond must be > 0");
    }
    this.tokens = opts.capacity;
    this.now = opts.now ?? (() => Date.now());
    this.lastRefillMs = this.now();
  }

  get available(): number {
    this.refill();
    return this.tokens;
  }

  /** Non-blocking: returns false if no token. */
  tryTake(cost = 1): boolean {
    this.refill();
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }

  /** Wait until a token is available, then consume it. */
  async take(cost = 1, sleep: (ms: number) => Promise<void> = delay): Promise<void> {
    for (;;) {
      if (this.tryTake(cost)) return;
      const waitMs = this.msUntil(cost);
      await sleep(Math.max(1, waitMs));
    }
  }

  private refill(): void {
    const now = this.now();
    const elapsedSec = (now - this.lastRefillMs) / 1000;
    if (elapsedSec <= 0) return;
    this.tokens = Math.min(
      this.opts.capacity,
      this.tokens + elapsedSec * this.opts.refillPerSecond,
    );
    this.lastRefillMs = now;
  }

  private msUntil(cost: number): number {
    this.refill();
    if (this.tokens >= cost) return 0;
    const needed = cost - this.tokens;
    return Math.ceil((needed / this.opts.refillPerSecond) * 1000);
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
