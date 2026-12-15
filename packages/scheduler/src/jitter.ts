export interface JitterRange {
  min: number;
  max: number;
}

/** Random delay in [min, max] inclusive. */
export function sampleJitterMs(
  range: JitterRange,
  random: () => number = Math.random,
): number {
  const lo = Math.min(range.min, range.max);
  const hi = Math.max(range.min, range.max);
  if (hi <= lo) return lo;
  return Math.floor(lo + random() * (hi - lo + 1));
}

/**
 * Spread cron tick start times so competitor×city jobs don't stampede.
 */
export async function applyStartJitter(
  range: JitterRange,
  sleep: (ms: number) => Promise<void>,
  random: () => number = Math.random,
): Promise<number> {
  const ms = sampleJitterMs(range, random);
  if (ms > 0) await sleep(ms);
  return ms;
}
