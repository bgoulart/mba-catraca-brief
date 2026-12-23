import type { FastifyReply } from "fastify";
import type { User } from "../domain/users.js";
import { html, type SafeHtml } from "./html.js";

export interface Page {
  title: string;
  user: User | null;
  body: SafeHtml;
}

function navigation(user: User | null): SafeHtml {
  if (!user) {
    return html`<a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`;
  }
  return html`${user.role === "organizer" && html`<a href="/organizador">Área do organizador</a>`}
    ${user.role === "participant" && html`<a href="/meus-ingressos">Meus ingressos</a>`}
    <span>Olá, ${user.name}</span>
    <form method="post" action="/sair" class="inline"><button type="submit">Sair</button></form>`;
}

export function layout({ title, user, body }: Page): string {
  return html`<!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title} · Catraca</title>
        <style>
          body { font-family: system-ui, sans-serif; max-width: 48rem; margin: 0 auto; padding: 1rem; }
          nav { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
          nav a:first-child { margin-right: auto; }
          .inline { display: inline; }
          .field { margin-bottom: 1rem; }
          .field label { display: block; }
          .error { color: #b00020; }
        </style>
      </head>
      <body>
        <header>
          <nav><a href="/">Catraca</a> ${navigation(user)}</nav>
        </header>
        <main>${body}</main>
      </body>
    </html>`.value;
}

export function sendPage(reply: FastifyReply, page: Page, status = 200): FastifyReply {
  return reply
    .code(status)
    .header("cache-control", "no-store")
    .type("text/html; charset=utf-8")
    .send(layout(page));
}
