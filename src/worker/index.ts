import { Hono } from "hono";
import { createAuth } from "./auth";
import type { AppEnv, SessionUser } from "./types";
import accounts from "./routes/accounts";
import categories from "./routes/categories";
import transactions from "./routes/transactions";
import dashboard from "./routes/dashboard";

// Hono app is module-level (stateless routing table), but anything holding a
// binding (DB, auth instance) must be created per request from c.env —
// bindings are per-invocation on Workers.
const app = new Hono<AppEnv>().basePath("/api");

// CSRF hardening for our own API: state-changing requests from a browser must
// come from our own origin. (better-auth does the same for /api/auth/*.)
app.use("*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    if (origin && origin !== new URL(c.req.url).origin) {
      return c.json({ error: "Cross-origin request rejected" }, 403);
    }
  }
  await next();
});

// better-auth handles everything under /api/auth/* (sign-up, sign-in, sign-out,
// session, Google OAuth callback, ...).
app.on(["GET", "POST"], "/auth/*", (c) => {
  const auth = createAuth(c.env, new URL(c.req.url).origin);
  return auth.handler(c.req.raw);
});

// Public, non-secret config the SPA needs before login.
app.get("/config", (c) => {
  return c.json({
    googleAuth: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
  });
});

app.get("/health", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM currencies WHERE active = 1",
  ).first<{ n: number }>();
  return c.json({ ok: true, activeCurrencies: row?.n ?? 0 });
});

// Everything below requires a valid session.
app.use("*", async (c, next) => {
  const auth = createAuth(c.env, new URL(c.req.url).origin);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", session.user as SessionUser);
  await next();
});

app.get("/me", (c) => {
  const user = c.get("user");
  return c.json({
    id: user.id,
    email: user.email,
    name: user.name,
    uuid: user.uuid,
    locale: user.locale ?? "ro",
    timezone: user.timezone ?? "Europe/Bucharest",
  });
});

app.route("/accounts", accounts);
app.route("/categories", categories);
app.route("/transactions", transactions);
app.route("/dashboard", dashboard);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Internal error" }, 500);
});

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>;
