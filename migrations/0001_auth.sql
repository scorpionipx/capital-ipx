-- Migration 0001: better-auth core tables (email/password + Google) plus
-- Capital IPX's per-user fields. Column names on "user"/"session"/"account"/
-- "verification" are camelCase to match better-auth's own schema.

CREATE TABLE "user" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL DEFAULT 0,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  -- Capital IPX fields (registered via better-auth additionalFields).
  -- uuid is a stable, user-facing identifier shown on the Settings page —
  -- distinct from "id" so it stays a real RFC 4122 UUID regardless of how
  -- better-auth generates its own primary keys.
  "uuid" TEXT NOT NULL UNIQUE,
  "locale" TEXT NOT NULL DEFAULT 'ro',
  "timezone" TEXT NOT NULL DEFAULT 'Europe/Bucharest'
);

CREATE TABLE "session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);

CREATE INDEX "idx_session_userId" ON "session" ("userId");

-- better-auth "account" = credential/provider link (holds the password hash for
-- local accounts and tokens for Google). Not a financial account.
CREATE TABLE "account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);

CREATE INDEX "idx_account_userId" ON "account" ("userId");

CREATE TABLE "verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE,
  "updatedAt" DATE
);

CREATE INDEX "idx_verification_identifier" ON "verification" ("identifier");
