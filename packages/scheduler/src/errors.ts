/**
 * Errors the scheduler understands for retry / circuit-breaker decisions.
 * Adapters (or fetch strategies) should throw these — never embed scrapers here.
 */

export class FetchHttpError extends Error {
  constructor(
    public readonly status: number,
    message?: string,
    public readonly retryAfterMs?: number,
  ) {
    super(message ?? `Fetch HTTP ${status}`);
    this.name = "FetchHttpError";
  }
}

export class CircuitOpenError extends Error {
  constructor(
    public readonly competitor: string,
    public readonly opensAt: number,
  ) {
    super(
      `Circuit open for competitor "${competitor}" until ${new Date(opensAt).toISOString()}`,
    );
    this.name = "CircuitOpenError";
  }
}

export class ConcurrencyCapError extends Error {
  constructor(public readonly competitor: string) {
    super(`Concurrency cap reached for competitor "${competitor}"`);
    this.name = "ConcurrencyCapError";
  }
}

/** Extract HTTP status from known error shapes. */
export function httpStatusOf(err: unknown): number | undefined {
  if (err instanceof FetchHttpError) return err.status;
  if (err && typeof err === "object") {
    const e = err as { status?: unknown; statusCode?: unknown; httpStatus?: unknown };
    for (const key of ["status", "statusCode", "httpStatus"] as const) {
      const v = e[key];
      if (typeof v === "number" && Number.isFinite(v)) return v;
    }
  }
  return undefined;
}

export function retryAfterMsOf(err: unknown): number | undefined {
  if (err instanceof FetchHttpError && err.retryAfterMs != null) {
    return err.retryAfterMs;
  }
  if (err && typeof err === "object" && "retryAfterMs" in err) {
    const v = (err as { retryAfterMs?: unknown }).retryAfterMs;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}
