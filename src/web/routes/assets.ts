import type { FastifyInstance } from "fastify";
import { STYLESHEET } from "../styles.js";

export function assetRoutes(app: FastifyInstance): void {
  app.get("/estilo.css", (_request, reply) =>
    reply.header("cache-control", "no-cache").type("text/css; charset=utf-8").send(STYLESHEET),
  );
}
