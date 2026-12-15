/**
 * Minimal 5-field cron matcher (minute hour day-of-month month day-of-week).
 * Enough for pilot schedules without pulling a heavy dependency.
 *
 * Supports: "*", "n", "star/n" steps, "a,b,c", "a-b".
 * Day-of-week: 0-6 (Sun-Sat). Does not implement timezone conversion —
 * callers should pass a Date already shifted to the schedule timezone.
 */

export type CronField = number | { step: number } | { list: number[] };

export interface ParsedCron {
  minute: number[];
  hour: number[];
  dayOfMonth: number[];
  month: number[];
  dayOfWeek: number[];
  raw: string;
}

function expandField(
  field: string,
  min: number,
  max: number,
): number[] {
  const values = new Set<number>();

  for (const part of field.split(",")) {
    const stepMatch = /^(\*|\d+(?:-\d+)?)\/(\d+)$/.exec(part);
    if (stepMatch) {
      const range = stepMatch[1] ?? "*";
      const step = Number(stepMatch[2]);
      let start = min;
      let end = max;
      if (range !== "*") {
        const bounds = range.split("-").map(Number);
        const a = bounds[0] ?? min;
        const b = bounds[1];
        start = a;
        end = b == null || Number.isNaN(b) ? a : b;
      }
      for (let i = start; i <= end; i += step) values.add(i);
      continue;
    }

    if (part === "*") {
      for (let i = min; i <= max; i++) values.add(i);
      continue;
    }

    const rangeMatch = /^(\d+)-(\d+)$/.exec(part);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      for (let i = a; i <= b; i++) values.add(i);
      continue;
    }

    const n = Number(part);
    if (!Number.isFinite(n) || n < min || n > max) {
      throw new Error(`Invalid cron field "${field}" (part "${part}")`);
    }
    values.add(n);
  }

  return [...values].sort((a, b) => a - b);
}

export function parseCron(expr: string): ParsedCron {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Cron must have 5 fields, got: ${expr}`);
  }
  const minute = parts[0]!;
  const hour = parts[1]!;
  const dayOfMonth = parts[2]!;
  const month = parts[3]!;
  const dayOfWeek = parts[4]!;
  return {
    minute: expandField(minute, 0, 59),
    hour: expandField(hour, 0, 23),
    dayOfMonth: expandField(dayOfMonth, 1, 31),
    month: expandField(month, 1, 12),
    dayOfWeek: expandField(dayOfWeek, 0, 6),
    raw: expr.trim(),
  };
}

export function cronMatches(expr: string | ParsedCron, date: Date): boolean {
  const cron = typeof expr === "string" ? parseCron(expr) : expr;
  return (
    cron.minute.includes(date.getUTCMinutes()) &&
    cron.hour.includes(date.getUTCHours()) &&
    cron.dayOfMonth.includes(date.getUTCDate()) &&
    cron.month.includes(date.getUTCMonth() + 1) &&
    cron.dayOfWeek.includes(date.getUTCDay())
  );
}

/**
 * Convert an instant into a Date whose UTC getters reflect wall time in `timeZone`.
 * Used so cron fields are evaluated in the pilot timezone (e.g. Asia/Kolkata).
 */
export function zonedPartsAsUtcDate(instant: Date, timeZone: string): Date {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(instant).map((p) => [p.type, p.value]),
  );
  return new Date(
    Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    ),
  );
}

export function cronMatchesInZone(
  expr: string | ParsedCron,
  instant: Date,
  timeZone: string,
): boolean {
  return cronMatches(expr, zonedPartsAsUtcDate(instant, timeZone));
}
