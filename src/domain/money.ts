/** Maior valor que cabe na coluna `integer`. */
export const MAX_PRICE_CENTS = 2_147_483_647;

/** Aceita `100`, `100,00` ou `100.00` e devolve centavos; `null` se o texto não é um preço. */
export function parsePriceCents(text: string): number | null {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= MAX_PRICE_CENTS ? cents : null;
}

/** `10000` vira `100,00`, o formato dos formulários. */
export function formatPriceInput(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** `R$ 100,00` (o espaço é o não separável do `Intl`). */
export function formatPrice(cents: number): string {
  return currency.format(cents / 100);
}
