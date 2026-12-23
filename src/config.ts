export interface Config {
  databaseUrl: string;
  port: number;
  partnerApiKey: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL não definida");
  }
  return {
    databaseUrl,
    port: Number(env.PORT ?? 3000),
    partnerApiKey: env.PARTNER_API_KEY ?? "catraca-partner-key-local",
  };
}
