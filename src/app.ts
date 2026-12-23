import Fastify, { type FastifyInstance } from "fastify";

export function buildApp({ logger = false } = {}): FastifyInstance {
  const app = Fastify({ logger });
  app.get("/health", () => ({ ok: true }));
  return app;
}
