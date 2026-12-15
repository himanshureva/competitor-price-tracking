import type { AlertMatch, NotifyResult } from "./types.js";

export interface AlertChannelConfig {
  slackWebhookUrl?: string;
  emailTo?: string;
  emailFrom?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  /** Injected for tests / stubs */
  fetchImpl?: typeof fetch;
  logger?: (msg: string, meta?: Record<string, unknown>) => void;
}

export function loadChannelConfig(
  env: NodeJS.ProcessEnv = process.env,
): AlertChannelConfig {
  return {
    slackWebhookUrl: env.SLACK_WEBHOOK_URL || undefined,
    emailTo: env.ALERT_EMAIL_TO || undefined,
    emailFrom: env.ALERT_EMAIL_FROM || "alerts@example.com",
    smtpHost: env.SMTP_HOST || undefined,
    smtpPort: env.SMTP_PORT ? Number(env.SMTP_PORT) : 587,
    smtpUser: env.SMTP_USER || undefined,
    smtpPass: env.SMTP_PASS || undefined,
  };
}

export function formatAlertMessage(match: AlertMatch): string {
  const c = match.candidate;
  const label = c.product_name ?? c.sku ?? c.product_id;
  const cheaper =
    match.diff.signed_abs > 0
      ? `${c.competitor} cheaper`
      : match.diff.signed_abs < 0
        ? `${c.competitor} dearer`
        : "equal";
  return [
    `[price-alert] ${label} @ ${c.city_id}`,
    `${cheaper}: own ₹${c.own_price} vs ${c.competitor} ₹${c.competitor_price}`,
    `Δ ₹${match.diff.abs_diff} (${match.diff.pct_diff}%) — ${match.reason}`,
    match.rule.name ? `rule: ${match.rule.name}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function notifySlack(
  match: AlertMatch,
  config: AlertChannelConfig,
): Promise<NotifyResult> {
  const text = formatAlertMessage(match);
  const log = config.logger ?? console.info;

  if (!config.slackWebhookUrl) {
    log("[alerts] Slack stub (SLACK_WEBHOOK_URL unset)", { text });
    return { channel: "slack", ok: true, stubbed: true, detail: "no webhook" };
  }

  const fetchImpl = config.fetchImpl ?? fetch;
  const res = await fetchImpl(config.slackWebhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });

  return {
    channel: "slack",
    ok: res.ok,
    stubbed: false,
    detail: res.ok ? undefined : `HTTP ${res.status}`,
  };
}

/**
 * Email channel stub: logs a structured payload when SMTP is unset.
 * When SMTP_HOST is set, still stubs send but records intended envelope
 * (real nodemailer wiring left for ops hardening).
 */
export async function notifyEmail(
  match: AlertMatch,
  config: AlertChannelConfig,
): Promise<NotifyResult> {
  const text = formatAlertMessage(match);
  const log = config.logger ?? console.info;

  const envelope = {
    to: config.emailTo,
    from: config.emailFrom,
    subject: `Price alert: ${match.candidate.competitor} @ ${match.candidate.city_id}`,
    text,
  };

  if (!config.emailTo || !config.smtpHost) {
    log("[alerts] Email stub (ALERT_EMAIL_TO / SMTP_HOST unset)", envelope);
    return { channel: "email", ok: true, stubbed: true, detail: "smtp unset" };
  }

  // Intentional stub: do not open SMTP sockets in MVP; log intended send.
  log("[alerts] Email stub send (SMTP configured but transport not wired)", {
    host: config.smtpHost,
    port: config.smtpPort,
    ...envelope,
  });
  return { channel: "email", ok: true, stubbed: true, detail: "transport stub" };
}

export async function dispatchAlert(
  match: AlertMatch,
  config: AlertChannelConfig = loadChannelConfig(),
): Promise<NotifyResult[]> {
  const results: NotifyResult[] = [];
  for (const channel of match.channels) {
    if (channel === "slack") {
      results.push(await notifySlack(match, config));
    } else if (channel === "email") {
      results.push(await notifyEmail(match, config));
    } else {
      results.push({
        channel,
        ok: false,
        stubbed: true,
        detail: "unknown channel",
      });
    }
  }
  return results;
}
