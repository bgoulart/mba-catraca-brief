import type { FastifyInstance } from "fastify";
import { html } from "../html.js";
import { sendPage } from "../layout.js";

export function homeRoutes(app: FastifyInstance): void {
  app.get("/", (request, reply) =>
    sendPage(reply, {
      title: "Eventos",
      user: request.user,
      body: html`<h1>Eventos</h1>
        <p>Nenhum evento à venda por enquanto.</p>`,
    }),
  );
}
