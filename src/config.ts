export interface Config {
  databaseUrl: string;
  port: number;
  partnerApiKey: string;
  gatewayDelayScale: number;
}

/** Multiplica os atrasos do gateway simulado; menor que 1 só em testes. Padrão 1. */
export function gatewayDelayScale(env: NodeJS.ProcessEnv = process.env): number {
  const scale = Number(env.GATEWAY_DELAY_SCALE || 1);
  if (!Number.isFinite(scale) || scale < 0) {
    throw new Error("GATEWAY_DELAY_SCALE precisa ser um número maior ou igual a zero");
  }
  return scale;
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
    gatewayDelayScale: gatewayDelayScale(env),
  };
}
