import { httpStatusOf, retryAfterMsOf } from "./errors.js";
import { delay } from "./token-bucket.js";

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryOnStatuses: number[];
  /** Extra jitter on backoff (0–1 fraction of delay). */
  jitterRatio?: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onRetry?: (info: {
    attempt: number;
    delayMs: number;
    error: unknown;
    status?: number;
  }) => void;
}

export function shouldRetryStatus(
  status: number | undefined,
  retryOnStatuses: number[],
): boolean {
  if (status == null) return false;
  return retryOnStatuses.includes(status);
}

export function computeBackoffMs(
  attempt: number,
  opts: Pick<RetryOptions, "baseDelayMs" | "maxDelayMs" | "jitterRatio">,
  random: () => number = Math.random,
): number {
  const exp = Math.min(
    opts.maxDelayMs,
    opts.baseDelayMs * 2 ** Math.max(0, attempt - 1),
  );
  const ratio = opts.jitterRatio ?? 0.2;
  const jitter = exp * ratio * random();
  return Math.min(opts.maxDelayMs, Math.floor(exp + jitter));
}

/**
 * Run `fn` with exponential backoff on configured HTTP statuses (default 429/403).
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions,
): Promise<T> {
  const sleep = opts.sleep ?? delay;
  const random = opts.random ?? Math.random;
  let lastError: unknown;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = httpStatusOf(err);
      const retryable = shouldRetryStatus(status, opts.retryOnStatuses);
      if (!retryable || attempt >= opts.maxAttempts) {
        throw err;
      }

      const retryAfter = retryAfterMsOf(err);
      const delayMs =
        retryAfter != null
          ? Math.min(opts.maxDelayMs, retryAfter)
          : computeBackoffMs(attempt, opts, random);

      opts.onRetry?.({ attempt, delayMs, error: err, status });
      await sleep(delayMs);
    }
  }

  throw lastError;
}
