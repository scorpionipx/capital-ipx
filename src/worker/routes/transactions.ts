import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { AppEnv } from "../types";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// SQLite integers are safe up to 2^53; cap well below.
const MAX_AMOUNT = 1_000_000_000_000_000;

const createSchema = z.object({
  account_id: z.string().min(1),
  type: z.enum(["income", "expense"]),
  amount: z.number().int().positive().max(MAX_AMOUNT),
  occurred_on: z.string().regex(ISO_DATE),
  category_id: z.string().min(1).nullish(),
  description: z.string().trim().max(500).nullish(),
});

const patchSchema = z
  .object({
    type: z.enum(["income", "expense"]).optional(),
    amount: z.number().int().positive().max(MAX_AMOUNT).optional(),
    occurred_on: z.string().regex(ISO_DATE).optional(),
    category_id: z.string().min(1).nullable().optional(),
    description: z.string().trim().max(500).nullable().optional(),
    // When set, also remembers (or updates) a merchant rule for this category
    // so future imports auto-categorize the same merchant.
    rule_pattern: z.string().trim().min(1).max(80).nullish(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "empty patch" });

const listSchema = z.object({
  from: z.string().regex(ISO_DATE).optional(),
  to: z.string().regex(ISO_DATE).optional(),
  account_id: z.string().optional(),
  category_id: z.string().optional(),
  type: z.enum(["income", "expense"]).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  amount_min: z.coerce.number().int().min(0).max(MAX_AMOUNT).optional(),
  amount_max: z.coerce.number().int().min(0).max(MAX_AMOUNT).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
});

// A transaction saved without an explicit category falls back to the
// "misc/other" bucket for its type, so nothing is ever left uncategorized.
const DEFAULT_CATEGORY_ID: Record<"income" | "expense", string> = {
  income: "cat-income-other",
  expense: "cat-misc-other",
};

const importRowSchema = z.object({
  occurred_on: z.string().regex(ISO_DATE),
  type: z.enum(["income", "expense"]),
  amount: z.number().int().positive().max(MAX_AMOUNT),
  description: z.string().trim().max(500),
  category_id: z.string().min(1).nullish(),
});

const importSchema = z.object({
  account_id: z.string().min(1),
  transactions: z.array(importRowSchema).min(1).max(2000),
  // Learned from manual category assignments made during the import review
  // step (spec: unmatched payments get a category, which becomes a rule).
  rules: z
    .array(
      z.object({
        pattern: z.string().trim().min(1).max(80),
        kind: z.enum(["income", "expense"]),
        category_id: z.string().min(1),
      }),
    )
    .default([]),
});

type AccountRow = { id: string; currency_code: string; archived: number };

async function getOwnAccount(c: { env: Env }, userId: string, accountId: string) {
  return c.env.DB.prepare(
    "SELECT id, currency_code, archived FROM accounts WHERE id = ?1 AND user_id = ?2",
  )
    .bind(accountId, userId)
    .first<AccountRow>();
}

type CategoryRow = { id: string; kind: string; archived: number };

// A category is visible if it's the user's own or a system default.
async function getVisibleCategory(c: { env: Env }, userId: string, categoryId: string) {
  return c.env.DB.prepare(
    "SELECT id, kind, archived FROM categories WHERE id = ?1 AND (user_id = ?2 OR user_id IS NULL)",
  )
    .bind(categoryId, userId)
    .first<CategoryRow>();
}

const transactions = new Hono<AppEnv>();

transactions.get("/", zValidator("query", listSchema), async (c) => {
  const q = c.req.valid("query");
  const userId = c.get("user").id;

  const where: string[] = ["t.user_id = ?1"];
  const args: unknown[] = [userId];
  const add = (clause: string, value: unknown) => {
    args.push(value);
    where.push(clause.replace("?", `?${args.length}`));
  };
  if (q.from) add("t.occurred_on >= ?", q.from);
  if (q.to) add("t.occurred_on <= ?", q.to);
  if (q.account_id) add("t.account_id = ?", q.account_id);
  if (q.category_id) {
    // Filtering by a parent category also matches its subcategories; a leaf
    // category has none, so this is a no-op there (just the exact match).
    args.push(q.category_id, q.category_id);
    where.push(
      `(t.category_id = ?${args.length - 1} OR t.category_id IN (SELECT id FROM categories WHERE parent_id = ?${args.length}))`,
    );
  }
  if (q.type) add("t.type = ?", q.type);
  if (q.q) {
    const escaped = q.q.replace(/[\\%_]/g, (m) => `\\${m}`);
    add("t.description LIKE ? ESCAPE '\\'", `%${escaped}%`);
  }
  if (q.amount_min !== undefined) add("t.amount >= ?", q.amount_min);
  if (q.amount_max !== undefined) add("t.amount <= ?", q.amount_max);

  const whereSql = where.join(" AND ");
  const [rows, count] = await Promise.all([
    c.env.DB.prepare(
      `SELECT t.id, t.account_id, t.type, t.amount, t.currency_code, t.category_id,
              t.description, t.occurred_on, t.source,
              a.name AS account_name, cat.name AS category_name, cat.name_key AS category_name_key,
              cur.symbol AS currency_symbol, cur.decimal_places
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       JOIN currencies cur ON cur.code = t.currency_code
       LEFT JOIN categories cat ON cat.id = t.category_id
       WHERE ${whereSql}
       ORDER BY t.occurred_on DESC, t.created_at DESC
       LIMIT ${q.limit} OFFSET ${q.offset}`,
    )
      .bind(...args)
      .all(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM transactions t WHERE ${whereSql}`)
      .bind(...args)
      .first<{ n: number }>(),
  ]);

  return c.json({ items: rows.results, total: count?.n ?? 0 });
});

transactions.post("/", zValidator("json", createSchema), async (c) => {
  const body = c.req.valid("json");
  const userId = c.get("user").id;

  const account = await getOwnAccount(c, userId, body.account_id);
  if (!account) return c.json({ error: "Account not found" }, 404);
  if (account.archived) return c.json({ error: "Account is archived" }, 400);

  const categoryId = body.category_id ?? DEFAULT_CATEGORY_ID[body.type];
  if (body.category_id) {
    const category = await getVisibleCategory(c, userId, body.category_id);
    if (!category || category.archived) return c.json({ error: "Category not found" }, 404);
    if (category.kind !== body.type) {
      return c.json({ error: `Category is for ${category.kind}, not ${body.type}` }, 400);
    }
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, account_id, type, amount, currency_code, category_id, description, occurred_on, source)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'manual')`,
  )
    .bind(
      id,
      userId,
      account.id,
      body.type,
      body.amount,
      account.currency_code,
      categoryId,
      body.description || null,
      body.occurred_on,
    )
    .run();
  return c.json({ id }, 201);
});

transactions.patch("/:id", zValidator("json", patchSchema), async (c) => {
  const body = c.req.valid("json");
  const userId = c.get("user").id;
  const id = c.req.param("id");

  const existing = await c.env.DB.prepare(
    "SELECT id, type, category_id FROM transactions WHERE id = ?1 AND user_id = ?2",
  )
    .bind(id, userId)
    .first<{ id: string; type: "income" | "expense"; category_id: string | null }>();
  if (!existing) return c.json({ error: "Not found" }, 404);

  const nextType = body.type ?? existing.type;
  const nextCategory =
    (body.category_id !== undefined ? body.category_id : existing.category_id) ?? DEFAULT_CATEGORY_ID[nextType];
  {
    const category = await getVisibleCategory(c, userId, nextCategory);
    if (!category) return c.json({ error: "Category not found" }, 404);
    if (body.category_id != null && category.archived) {
      return c.json({ error: "Category not found" }, 404);
    }
    if (category.kind !== nextType) {
      return c.json({ error: `Category is for ${category.kind}, not ${nextType}` }, 400);
    }
  }

  const sets: string[] = [];
  const args: unknown[] = [id, userId];
  const set = (col: string, value: unknown) => {
    args.push(value);
    sets.push(`${col} = ?${args.length}`);
  };
  if (body.type !== undefined) set("type", body.type);
  if (body.amount !== undefined) set("amount", body.amount);
  if (body.occurred_on !== undefined) set("occurred_on", body.occurred_on);
  if (nextCategory !== existing.category_id) set("category_id", nextCategory);
  if (body.description !== undefined) set("description", body.description || null);

  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ?1 AND user_id = ?2`)
      .bind(...args)
      .run();
  }

  if (body.rule_pattern && nextCategory) {
    const ruleId = crypto.randomUUID();
    await c.env.DB.prepare(
      `INSERT INTO category_rules (id, user_id, pattern, kind, category_id)
       VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(user_id, pattern, kind) DO UPDATE SET category_id = excluded.category_id`,
    )
      .bind(ruleId, userId, body.rule_pattern.trim().toUpperCase(), nextType, nextCategory)
      .run();
  }

  return c.json({ ok: true });
});

transactions.delete("/:id", async (c) => {
  const result = await c.env.DB.prepare("DELETE FROM transactions WHERE id = ?1 AND user_id = ?2")
    .bind(c.req.param("id"), c.get("user").id)
    .run();
  if (result.meta.changes === 0) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});

transactions.post("/bulk-delete", zValidator("json", bulkDeleteSchema), async (c) => {
  const { ids } = c.req.valid("json");
  const userId = c.get("user").id;
  const placeholders = ids.map((_, i) => `?${i + 2}`).join(", ");
  const result = await c.env.DB.prepare(
    `DELETE FROM transactions WHERE user_id = ?1 AND id IN (${placeholders})`,
  )
    .bind(userId, ...ids)
    .run();
  return c.json({ deleted: result.meta.changes });
});

// Bulk-insert parsed statement rows (spec: bank statement import). Duplicate
// rows (same account + date + type + amount + description) from re-importing
// an overlapping statement are silently skipped via the dedup unique index.
// Learned category corrections arrive as "rules" and are upserted the same
// way a single manual correction would be.
transactions.post("/import", zValidator("json", importSchema), async (c) => {
  const body = c.req.valid("json");
  const userId = c.get("user").id;

  const account = await getOwnAccount(c, userId, body.account_id);
  if (!account) return c.json({ error: "Account not found" }, 404);

  const categoryIds = [...new Set(body.transactions.map((t) => t.category_id).filter((v): v is string => !!v))];
  for (const categoryId of categoryIds) {
    const category = await getVisibleCategory(c, userId, categoryId);
    if (!category || category.archived) return c.json({ error: `Category not found: ${categoryId}` }, 404);
  }

  const statements = body.transactions.map((t) => {
    const dedupKey = `${t.occurred_on}|${t.type}|${t.amount}|${t.description}`;
    return c.env.DB.prepare(
      `INSERT OR IGNORE INTO transactions
         (id, user_id, account_id, type, amount, currency_code, category_id, description, occurred_on, source, import_dedup_key)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'import', ?10)`,
    ).bind(
      crypto.randomUUID(),
      userId,
      account.id,
      t.type,
      t.amount,
      account.currency_code,
      t.category_id ?? DEFAULT_CATEGORY_ID[t.type],
      t.description,
      t.occurred_on,
      dedupKey,
    );
  });

  for (const rule of body.rules) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO category_rules (id, user_id, pattern, kind, category_id)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(user_id, pattern, kind) DO UPDATE SET category_id = excluded.category_id`,
      ).bind(crypto.randomUUID(), userId, rule.pattern.trim().toUpperCase(), rule.kind, rule.category_id),
    );
  }

  const results = await c.env.DB.batch(statements);
  const inserted = results.slice(0, body.transactions.length).filter((r) => r.meta.changes > 0).length;
  return c.json({ inserted, skipped: body.transactions.length - inserted });
});

export default transactions;
