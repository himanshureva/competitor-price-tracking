import { Hono } from "hono";
import { z } from "zod";
import {
  createAlertRule,
  deleteAlertRule,
  getAlertRule,
  listAlertRules,
  updateAlertRule,
} from "@cpt/db";
import type { AppEnv } from "../app.js";

export const alertsRoutes = new Hono<AppEnv>();

const ruleBody = z.object({
  name: z.string().min(1),
  city_id: z.string().nullable().optional(),
  competitor: z.string().nullable().optional(),
  min_abs_inr: z.number().nonnegative().nullable().optional(),
  min_pct: z.number().nonnegative().nullable().optional(),
  min_match_confidence: z.number().min(0).max(1).optional(),
  direction: z
    .enum(["competitor_cheaper", "competitor_dearer", "either"])
    .optional(),
  channels: z.array(z.string()).optional(),
  is_active: z.boolean().optional(),
});

const rulePatch = ruleBody.partial();

alertsRoutes.get("/", async (c) => {
  const activeOnly = c.req.query("active") === "true";
  const db = c.get("db");
  const rules = await listAlertRules(db, {
    activeOnly: activeOnly ? true : undefined,
  });
  return c.json({ rules });
});

alertsRoutes.get("/:ruleId", async (c) => {
  const db = c.get("db");
  const rule = await getAlertRule(db, c.req.param("ruleId"));
  if (!rule) return c.json({ error: "not_found" }, 404);
  return c.json({ rule });
});

alertsRoutes.post("/", async (c) => {
  const parsed = ruleBody.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: "invalid_body", details: parsed.error.flatten() }, 400);
  }
  if (parsed.data.min_abs_inr == null && parsed.data.min_pct == null) {
    return c.json({ error: "threshold_required" }, 400);
  }

  const db = c.get("db");
  const rule = await createAlertRule(db, parsed.data);
  return c.json({ rule }, 201);
});

alertsRoutes.patch("/:ruleId", async (c) => {
  const parsed = rulePatch.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: "invalid_body", details: parsed.error.flatten() }, 400);
  }

  const db = c.get("db");
  try {
    const rule = await updateAlertRule(db, c.req.param("ruleId"), parsed.data);
    if (!rule) return c.json({ error: "not_found" }, 404);
    return c.json({ rule });
  } catch (err) {
    return c.json(
      { error: "invalid_update", message: (err as Error).message },
      400,
    );
  }
});

alertsRoutes.delete("/:ruleId", async (c) => {
  const db = c.get("db");
  const ok = await deleteAlertRule(db, c.req.param("ruleId"));
  if (!ok) return c.json({ error: "not_found" }, 404);
  return c.json({ deleted: true });
});
