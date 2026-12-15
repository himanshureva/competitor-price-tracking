import { describe, expect, it, vi } from "vitest";
import {
  dispatchAlert,
  formatAlertMessage,
  loadChannelConfig,
  notifyEmail,
  notifySlack,
} from "../src/channels.js";
import type { AlertMatch } from "../src/types.js";

const match: AlertMatch = {
  candidate: {
    product_id: "p1",
    listing_id: "l1",
    sku: "SKU-1",
    product_name: "Amul Milk",
    city_id: "blr",
    competitor: "blinkit",
    own_price: 50,
    competitor_price: 40,
    match_confidence: 0.95,
    match_locked: false,
  },
  rule: { rule_id: "r1", name: "gap", channels: ["slack", "email"] },
  diff: { abs_diff: 10, pct_diff: 20, signed_abs: 10 },
  reason: "₹10.00 ≥ ₹5",
  channels: ["slack", "email"],
};

describe("channels", () => {
  it("formats a readable alert message", () => {
    const text = formatAlertMessage(match);
    expect(text).toContain("Amul Milk");
    expect(text).toContain("blinkit cheaper");
    expect(text).toContain("₹10");
  });

  it("stubs Slack when webhook unset", async () => {
    const logger = vi.fn();
    const result = await notifySlack(match, { logger });
    expect(result.stubbed).toBe(true);
    expect(result.ok).toBe(true);
    expect(logger).toHaveBeenCalled();
  });

  it("posts to Slack webhook when configured", async () => {
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));
    const result = await notifySlack(match, {
      slackWebhookUrl: "https://hooks.example/slack",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.stubbed).toBe(false);
    expect(result.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("stubs email when SMTP unset", async () => {
    const logger = vi.fn();
    const result = await notifyEmail(match, { logger, emailTo: "ops@x.com" });
    expect(result.stubbed).toBe(true);
  });

  it("dispatchAlert fans out channels", async () => {
    const logger = vi.fn();
    const results = await dispatchAlert(match, { logger });
    expect(results.map((r) => r.channel)).toEqual(["slack", "email"]);
  });

  it("loadChannelConfig reads env", () => {
    const cfg = loadChannelConfig({
      SLACK_WEBHOOK_URL: "https://hooks.example",
      ALERT_EMAIL_TO: "ops@x.com",
      SMTP_HOST: "smtp.example",
      SMTP_PORT: "2525",
    });
    expect(cfg.slackWebhookUrl).toBe("https://hooks.example");
    expect(cfg.smtpPort).toBe(2525);
  });
});
