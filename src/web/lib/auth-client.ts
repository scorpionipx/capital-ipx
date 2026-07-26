import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [
    // Keep in sync with user.additionalFields in src/worker/auth.ts (declared
    // manually to avoid importing worker code into the browser bundle).
    inferAdditionalFields({
      user: {
        uuid: { type: "string", required: false },
        locale: { type: "string", required: false },
        timezone: { type: "string", required: false },
      },
    }),
  ],
});

export const { useSession, signOut } = authClient;
