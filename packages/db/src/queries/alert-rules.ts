import type { DbClient } from "../client.js";
import type { AlertDirection, AlertRule } from "../types.js";

function mapRule(row: Record<string, unknown>): AlertRule {
  const channels = row.channels;
  return {
    ...(row as unknown as AlertRule),
    channels: Array.isArray(channels)
      ? (channels as string[])
      : typeof channels === "string"
        ? (JSON.parse(channels) as string[])
        : [],
  };
}

export interface CreateAlertRuleInput {
  name: string;
  city_id?: string | null;
  competitor?: string | null;
  min_abs_inr?: number | null;
  min_pct?: number | null;
  min_match_confidence?: number;
  direction?: AlertDirection;
  channels?: string[];
  is_active?: boolean;
}

export interface UpdateAlertRuleInput {
  name?: string;
  city_id?: string | null;
  competitor?: string | null;
  min_abs_inr?: number | null;
  min_pct?: number | null;
  min_match_confidence?: number;
  direction?: AlertDirection;
  channels?: string[];
  is_active?: boolean;
}

export async function createAlertRule(
  client: DbClient,
  input: CreateAlertRuleInput,
): Promise<AlertRule> {
  if (input.min_abs_inr == null && input.min_pct == null) {
    throw new Error("At least one of min_abs_inr or min_pct is required");
  }
  const result = await client.query(
    `
    INSERT INTO alert_rules (
      name, city_id, competitor, min_abs_inr, min_pct,
      min_match_confidence, direction, channels, is_active
    ) VALUES (
      $1, $2, $3, $4, $5,
      COALESCE($6, 0.850), COALESCE($7, 'competitor_cheaper'),
      COALESCE($8::jsonb, '["slack","email"]'::jsonb),
      COALESCE($9, true)
    )
    RETURNING *
    `,
    [
      input.name,
      input.city_id ?? null,
      input.competitor ?? null,
      input.min_abs_inr ?? null,
      input.min_pct ?? null,
      input.min_match_confidence ?? null,
      input.direction ?? null,
      input.channels ? JSON.stringify(input.channels) : null,
      input.is_active ?? null,
    ],
  );
  return mapRule(result.rows[0]!);
}

export async function listAlertRules(
  client: DbClient,
  opts?: { activeOnly?: boolean },
): Promise<AlertRule[]> {
  const result = await client.query(
    `
    SELECT * FROM alert_rules
    WHERE ($1::boolean IS NULL OR is_active = $1)
    ORDER BY created_at DESC
    `,
    [opts?.activeOnly === undefined ? null : opts.activeOnly],
  );
  return result.rows.map((r) => mapRule(r));
}

export async function getAlertRule(
  client: DbClient,
  ruleId: string,
): Promise<AlertRule | null> {
  const result = await client.query(
    `SELECT * FROM alert_rules WHERE rule_id = $1`,
    [ruleId],
  );
  const row = result.rows[0];
  return row ? mapRule(row) : null;
}

export async function updateAlertRule(
  client: DbClient,
  ruleId: string,
  input: UpdateAlertRuleInput,
): Promise<AlertRule | null> {
  const existing = await getAlertRule(client, ruleId);
  if (!existing) return null;

  const next = {
    name: input.name ?? existing.name,
    city_id: input.city_id !== undefined ? input.city_id : existing.city_id,
    competitor:
      input.competitor !== undefined ? input.competitor : existing.competitor,
    min_abs_inr:
      input.min_abs_inr !== undefined
        ? input.min_abs_inr
        : existing.min_abs_inr != null
          ? Number(existing.min_abs_inr)
          : null,
    min_pct:
      input.min_pct !== undefined
        ? input.min_pct
        : existing.min_pct != null
          ? Number(existing.min_pct)
          : null,
    min_match_confidence:
      input.min_match_confidence ?? Number(existing.min_match_confidence),
    direction: input.direction ?? existing.direction,
    channels: input.channels ?? existing.channels,
    is_active: input.is_active ?? existing.is_active,
  };

  if (next.min_abs_inr == null && next.min_pct == null) {
    throw new Error("At least one of min_abs_inr or min_pct is required");
  }

  const result = await client.query(
    `
    UPDATE alert_rules SET
      name = $2,
      city_id = $3,
      competitor = $4,
      min_abs_inr = $5,
      min_pct = $6,
      min_match_confidence = $7,
      direction = $8,
      channels = $9::jsonb,
      is_active = $10,
      updated_at = now()
    WHERE rule_id = $1
    RETURNING *
    `,
    [
      ruleId,
      next.name,
      next.city_id,
      next.competitor,
      next.min_abs_inr,
      next.min_pct,
      next.min_match_confidence,
      next.direction,
      JSON.stringify(next.channels),
      next.is_active,
    ],
  );
  return mapRule(result.rows[0]!);
}

export async function deleteAlertRule(
  client: DbClient,
  ruleId: string,
): Promise<boolean> {
  const result = await client.query(
    `DELETE FROM alert_rules WHERE rule_id = $1`,
    [ruleId],
  );
  return (result.rowCount ?? 0) > 0;
}
