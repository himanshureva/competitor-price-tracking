import { describe, expect, it } from "vitest";
import {
  cronMatches,
  cronMatchesInZone,
  parseCron,
  zonedPartsAsUtcDate,
} from "../src/cron.js";

describe("cron", () => {
  it("parses step and list fields", () => {
    const c = parseCron("0 */4 * * *");
    expect(c.minute).toEqual([0]);
    expect(c.hour).toContain(0);
    expect(c.hour).toContain(4);
    expect(c.hour).toContain(20);
  });

  it("matches UTC date fields", () => {
    // 2026-12-15T04:00:00Z → minute 0 hour 4
    const d = new Date(Date.UTC(2026, 11, 15, 4, 0, 0));
    expect(cronMatches("0 */4 * * *", d)).toBe(true);
    expect(cronMatches("15 */4 * * *", d)).toBe(false);
  });

  it("evaluates in Asia/Kolkata wall time", () => {
    // 2026-12-15 04:00 IST = 2026-12-14 22:30 UTC
    const instant = new Date("2026-12-14T22:30:00.000Z");
    const zoned = zonedPartsAsUtcDate(instant, "Asia/Kolkata");
    expect(zoned.getUTCHours()).toBe(4);
    expect(zoned.getUTCMinutes()).toBe(0);
    expect(cronMatchesInZone("0 */4 * * *", instant, "Asia/Kolkata")).toBe(true);
  });
});
