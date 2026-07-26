export type SessionUser = {
  id: string;
  email: string;
  name: string;
  uuid: string;
  locale: string;
  timezone: string;
};

// Hono generics shared by all authenticated route modules.
export type AppEnv = {
  Bindings: Env;
  Variables: { user: SessionUser };
};
