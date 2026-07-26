import { useEffect, useState } from "react";

export type AppConfig = {
  googleAuth: boolean;
};

let cached: AppConfig | null = null;
let pending: Promise<AppConfig> | null = null;

export function fetchConfig(): Promise<AppConfig> {
  if (cached) return Promise.resolve(cached);
  pending ??= fetch("/api/config")
    .then((r) => r.json() as Promise<AppConfig>)
    .then((cfg) => (cached = cfg))
    .finally(() => (pending = null));
  return pending;
}

export function useAppConfig(): AppConfig | null {
  const [config, setConfig] = useState<AppConfig | null>(cached);
  useEffect(() => {
    if (!config) void fetchConfig().then(setConfig);
  }, [config]);
  return config;
}
