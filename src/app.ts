import cookie from "@fastify/cookie";
import formbody from "@fastify/formbody";
import Fastify, { type FastifyInstance } from "fastify";
import type pg from "pg";
import { partnerRoutes } from "./api/partner.js";
import { loadConfig } from "./config.js";
import { loadUser, requireOrganizer } from "./web/guards.js";
import { html } from "./web/html.js";
import { sendPage } from "./web/layout.js";
import { assetRoutes } from "./web/routes/assets.js";
import { authRoutes } from "./web/routes/auth.js";
import { cancellationRoutes } from "./web/routes/cancellation.js";
import { checkInRoutes } from "./web/routes/checkin.js";
import { organizerRoutes } from "./web/routes/organizer.js";
import { purchaseRoutes } from "./web/routes/purchase.js";
import { storefrontRoutes } from "./web/routes/storefront.js";

export interface AppOptions {
  pool: pg.Pool;
  logger?: boolean;
  partnerApiKey?: string;
}

export async function buildApp({
  pool,
  logger = false,
  partnerApiKey = loadConfig().partnerApiKey,
}: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger });
  await app.register(cookie);
  await app.register(formbody);

  app.decorateRequest("user", null);
  app.addHook("onRequest", loadUser(pool));
  app.addHook("onRequest", requireOrganizer);

  app.get("/health", async (request, reply) => {
    try {
      await pool.query("SELECT 1");
      return { ok: true };
    } catch (error) {
      request.log.error(error);
      return reply.code(503).send({ ok: false });
    }
  });

  app.setNotFoundHandler((request, reply) =>
    sendPage(
      reply,
      { title: "Não encontrado", user: request.user, body: html`<h1>Página não encontrada</h1>
        <p><a href="/">Ver eventos</a></p>` },
      404,
    ),
  );

  assetRoutes(app);
  storefrontRoutes(app, pool);
  authRoutes(app, pool);
  organizerRoutes(app, pool);
  purchaseRoutes(app, pool);
  cancellationRoutes(app, pool);
  checkInRoutes(app, pool);
  await app.register(partnerRoutes(pool, partnerApiKey), { prefix: "/api/partner" });

  return app;
}
