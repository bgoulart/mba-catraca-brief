import { html, type SafeHtml } from "./html.js";

/** Campo de um formulário enviado; ausente ou repetido vira texto vazio. */
export function formField(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null | undefined)?.[name];
  // O PostgreSQL não aceita o caractere nulo em texto.
  return typeof value === "string" ? value.replaceAll("\0", "") : "";
}

export interface InputOptions {
  label: string;
  name: string;
  type: "text" | "email" | "password" | "datetime-local";
  value?: string | undefined;
  error?: string | undefined;
  inputMode?: "numeric" | "decimal";
}

/** Rótulo, campo e, ao lado, a mensagem de erro dele. */
export function input({
  label,
  name,
  type,
  value = "",
  error,
  inputMode,
}: InputOptions): SafeHtml {
  return html`<div class="field">
    <label for="${name}">${label}</label>
    <input
      id="${name}"
      name="${name}"
      type="${type}"
      value="${value}"
      ${inputMode && html`inputmode="${inputMode}"`}
      ${error && html`aria-invalid="true"`}
    />
    ${error && html`<span class="error">${error}</span>`}
  </div>`;
}
