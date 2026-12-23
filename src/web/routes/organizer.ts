import type { FastifyInstance } from "fastify";
import { html } from "../html.js";
import { sendPage } from "../layout.js";

export function organizerRoutes(app: FastifyInstance): void {
  app.get("/organizador", (request, reply) =>
    sendPage(reply, {
      title: "Área do organizador",
      user: request.user,
      body: html`<h1>Área do organizador</h1>
        <p>A gestão de eventos ainda não está disponível.</p>`,
    }),
  );
}
