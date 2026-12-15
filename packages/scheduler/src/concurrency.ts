/**
 * Hard concurrency caps per competitor — no parallel stampedes against one host.
 */
export class ConcurrencyLimiter {
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(public readonly max: number) {
    if (max < 1) throw new Error("max concurrency must be >= 1");
  }

  get running(): number {
    return this.active;
  }

  async acquire(): Promise<() => void> {
    if (this.active < this.max) {
      this.active += 1;
      return () => this.release();
    }

    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
    this.active += 1;
    return () => this.release();
  }

  tryAcquire(): (() => void) | null {
    if (this.active >= this.max) return null;
    this.active += 1;
    return () => this.release();
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) next();
  }
}

export class ConcurrencyRegistry {
  private readonly limiters = new Map<string, ConcurrencyLimiter>();

  constructor(private readonly maxFor: (key: string) => number) {}

  get(key: string): ConcurrencyLimiter {
    let lim = this.limiters.get(key);
    if (!lim) {
      lim = new ConcurrencyLimiter(this.maxFor(key));
      this.limiters.set(key, lim);
    }
    return lim;
  }
}
