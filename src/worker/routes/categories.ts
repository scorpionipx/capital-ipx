import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { AppEnv } from "../types";

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(["income", "expense"]).default("expense"),
  parent_id: z.string().min(1).nullable().optional(),
});

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    parent_id: z.string().min(1).nullable().optional(),
    archived: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "empty patch" });

const ruleSchema = z.object({
  pattern: z.string().trim().min(2).max(80),
  kind: z.enum(["income", "expense"]),
  category_id: z.string().min(1),
});

const categories = new Hono<AppEnv>();

async function getVisibleCategory(env: Env, userId: string, categoryId: string) {
  return env.DB.prepare(
    "SELECT id, kind, archived FROM categories WHERE id = ?1 AND (user_id = ?2 OR user_id IS NULL)",
  )
    .bind(categoryId, userId)
    .first<{ id: string; kind: string; archived: number }>();
}

async function getOwnCategory(env: Env, userId: string, categoryId: string) {
  return env.DB.prepare("SELECT id, kind, archived FROM categories WHERE id = ?1 AND user_id = ?2")
    .bind(categoryId, userId)
    .first<{ id: string; kind: string; archived: number }>();
}

// Defaults + own, most-used first: by this user's transaction count per
// category desc, stable alphabetical tiebreak. name_key lets the frontend
// translate default categories; user-created ones just use "name" as typed.
categories.get("/", async (c) => {
  const userId = c.get("user").id;
  const includeArchived = c.req.query("archived") === "1";
  const { results } = await c.env.DB.prepare(
    `SELECT cat.id, cat.name, cat.name_key, cat.kind, cat.parent_id,
            cat.archived, COUNT(t.id) AS usage_count
     FROM categories cat
     LEFT JOIN transactions t ON t.category_id = cat.id AND t.user_id = ?1
     WHERE (cat.user_id = ?1 OR cat.user_id IS NULL)
       ${includeArchived ? "" : "AND cat.archived = 0"}
     GROUP BY cat.id
     ORDER BY usage_count DESC, cat.name COLLATE NOCASE ASC`,
  )
    .bind(userId)
    .all();
  return c.json(results);
});

categories.post("/", zValidator("json", createSchema), async (c) => {
  const { name, kind, parent_id } = c.req.valid("json");
  const userId = c.get("user").id;
  if (parent_id) {
    const parent = await getVisibleCategory(c.env, userId, parent_id);
    if (!parent || parent.archived) return c.json({ error: "Parent category not found" }, 404);
    if (parent.kind !== kind) return c.json({ error: "Parent has a different type" }, 400);
  }
  const id = crypto.randomUUID();
  // kind is fixed at creation — changing it later would silently invalidate
  // existing transactions that use the category.
  await c.env.DB.prepare(
    "INSERT INTO categories (id, user_id, name, kind, parent_id) VALUES (?1, ?2, ?3, ?4, ?5)",
  )
    .bind(id, userId, name, kind, parent_id ?? null)
    .run();
  return c.json({ id }, 201);
});

categories.get("/rules", async (c) => {
  const userId = c.get("user").id;
  const { results } = await c.env.DB.prepare(
    `SELECT r.id, r.pattern, r.kind, r.category_id, cat.name AS category_name,
            cat.name_key AS category_name_key, r.created_at
     FROM category_rules r
     JOIN categories cat ON cat.id = r.category_id
     WHERE r.user_id = ?1
     ORDER BY r.created_at DESC`,
  )
    .bind(userId)
    .all();
  return c.json(results);
});

categories.delete("/rules/:id", async (c) => {
  const result = await c.env.DB.prepare("DELETE FROM category_rules WHERE id = ?1 AND user_id = ?2")
    .bind(c.req.param("id"), c.get("user").id)
    .run();
  if (result.meta.changes === 0) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});

categories.post("/rules", zValidator("json", ruleSchema), async (c) => {
  const body = c.req.valid("json");
  const userId = c.get("user").id;
  const category = await getVisibleCategory(c.env, userId, body.category_id);
  if (!category || category.archived) return c.json({ error: "Category not found" }, 404);
  if (category.kind !== body.kind) {
    return c.json({ error: `Category is for ${category.kind}, not ${body.kind}` }, 400);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO category_rules (id, user_id, pattern, kind, category_id)
     VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(user_id, pattern, kind) DO UPDATE SET category_id = excluded.category_id`,
  )
    .bind(id, userId, body.pattern.trim().toUpperCase(), body.kind, body.category_id)
    .run();
  return c.json({ ok: true });
});

// Users can only modify their own categories — system defaults (user_id NULL)
// are not editable.
categories.patch("/:id", zValidator("json", patchSchema), async (c) => {
  const body = c.req.valid("json");
  const userId = c.get("user").id;
  const ownCategory = await getOwnCategory(c.env, userId, c.req.param("id"));
  if (!ownCategory) return c.json({ error: "Not found" }, 404);
  if (body.parent_id) {
    const parent = await getVisibleCategory(c.env, userId, body.parent_id);
    if (!parent || parent.archived) return c.json({ error: "Parent category not found" }, 404);
    if (parent.kind !== ownCategory.kind) {
      return c.json({ error: "Parent has a different type" }, 400);
    }
  }
  const sets: string[] = [];
  const args: unknown[] = [c.req.param("id"), userId];
  const set = (col: string, value: unknown) => {
    args.push(value);
    sets.push(`${col} = ?${args.length}`);
  };
  if (body.name !== undefined) set("name", body.name);
  if (body.parent_id !== undefined) set("parent_id", body.parent_id);
  if (body.archived !== undefined) set("archived", body.archived ? 1 : 0);

  await c.env.DB.prepare(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?1 AND user_id = ?2`)
    .bind(...args)
    .run();
  return c.json({ ok: true });
});

export default categories;
