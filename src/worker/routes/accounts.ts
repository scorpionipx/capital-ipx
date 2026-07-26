import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { AppEnv } from "../types";

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  currency_code: z.string().trim().min(3).max(3).toUpperCase(),
  institution: z.string().trim().min(1).max(40).nullable().optional(),
  account_ref: z.string().trim().min(1).max(80).toUpperCase().nullable().optional(),
});

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    archived: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "empty patch" });

const accounts = new Hono<AppEnv>();

accounts.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, a.institution, a.account_ref, a.currency_code, a.archived,
            cur.symbol AS currency_symbol, cur.decimal_places
     FROM accounts a JOIN currencies cur ON cur.code = a.currency_code
     WHERE a.user_id = ?1
     ORDER BY a.archived ASC, a.name COLLATE NOCASE ASC`,
  )
    .bind(c.get("user").id)
    .all();
  return c.json(results);
});

// Import flow calls this to get-or-create the account a statement belongs to,
// matched by institution + account_ref so re-importing the same statement
// reuses the same account instead of creating duplicates.
accounts.post("/", zValidator("json", createSchema), async (c) => {
  const body = c.req.valid("json");
  const userId = c.get("user").id;
  const currency = await c.env.DB.prepare(
    "SELECT code FROM currencies WHERE code = ?1 AND active = 1",
  )
    .bind(body.currency_code)
    .first();
  if (!currency) return c.json({ error: "Unknown or inactive currency" }, 400);

  if (body.institution && body.account_ref) {
    const existing = await c.env.DB.prepare(
      "SELECT id FROM accounts WHERE user_id = ?1 AND institution = ?2 AND account_ref = ?3",
    )
      .bind(userId, body.institution, body.account_ref)
      .first<{ id: string }>();
    if (existing) return c.json({ id: existing.id });
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO accounts (id, user_id, name, currency_code, institution, account_ref)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
  )
    .bind(id, userId, body.name, body.currency_code, body.institution ?? null, body.account_ref ?? null)
    .run();
  return c.json({ id }, 201);
});

accounts.patch("/:id", zValidator("json", patchSchema), async (c) => {
  const body = c.req.valid("json");
  const sets: string[] = [];
  const args: unknown[] = [c.req.param("id"), c.get("user").id];
  const set = (col: string, value: unknown) => {
    args.push(value);
    sets.push(`${col} = ?${args.length}`);
  };
  if (body.name !== undefined) set("name", body.name);
  if (body.archived !== undefined) set("archived", body.archived ? 1 : 0);

  const result = await c.env.DB.prepare(
    `UPDATE accounts SET ${sets.join(", ")} WHERE id = ?1 AND user_id = ?2`,
  )
    .bind(...args)
    .run();
  if (result.meta.changes === 0) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});

export default accounts;
