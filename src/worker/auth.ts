import { betterAuth } from "better-auth";
import { D1Dialect } from "kysely-d1";
import { hashPassword, verifyPassword } from "./password";

const SUPPORTED_LOCALES = ["ro", "en"];

// Factory, not a singleton: D1/KV bindings are per-invocation, so the auth
// instance must be created inside the request handler. `origin` is the
// request's own origin (scheme + host), used as baseURL so the same Worker
// serves localhost, workers.dev, and any custom domain.
export function createAuth(env: Env, origin: string) {
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  return betterAuth({
    baseURL: origin,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [origin],

    database: {
      dialect: new D1Dialect({ database: env.DB }),
      type: "sqlite",
    },

    // Sessions in KV; session rows also kept in D1 for consistency.
    secondaryStorage: {
      get: (key) => env.KV.get(`ba:${key}`),
      set: async (key, value, ttl) => {
        await env.KV.put(`ba:${key}`, value, ttl ? { expirationTtl: Math.max(ttl, 60) } : undefined);
      },
      delete: async (key) => {
        await env.KV.delete(`ba:${key}`);
      },
    },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      password: {
        hash: (password) => hashPassword(password, env.PASSWORD_PEPPER),
        verify: ({ hash, password }) => verifyPassword(hash, password, env.PASSWORD_PEPPER),
      },
    },

    socialProviders: googleEnabled
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID!,
            clientSecret: env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : undefined,

    user: {
      additionalFields: {
        // Stable, user-facing identifier shown on the Settings page.
        uuid: { type: "string", required: false, input: false },
        locale: { type: "string", required: false, defaultValue: "ro", input: true },
        timezone: { type: "string", required: false, defaultValue: "Europe/Bucharest", input: true },
      },
    },

    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const u = user as Record<string, unknown>;
            if (typeof u.locale !== "string" || !SUPPORTED_LOCALES.includes(u.locale)) {
              u.locale = "ro";
            }
            if (typeof u.timezone !== "string" || u.timezone.length > 64) {
              u.timezone = "Europe/Bucharest";
            }
            u.uuid = crypto.randomUUID();
            return { data: user };
          },
        },
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh expiry at most daily
      storeSessionInDatabase: true,
      cookieCache: { enabled: true, maxAge: 60 },
    },

    rateLimit: {
      enabled: true,
      storage: "secondary-storage",
      window: 60,
      max: 30,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 5 },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
