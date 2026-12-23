import { randomInt } from "node:crypto";
import type pg from "pg";
import { withTransaction } from "../db/pool.js";
import { simulatedGateway, type PaymentGateway } from "./gateway.js";
import { newId } from "./ids.js";
import { getSeatCounts } from "./seats.js";
import { TICKET_COLUMNS, type Ticket } from "./tickets.js";
import { normalizeEmail } from "./users.js";

export type { Ticket } from "./tickets.js";

/** Participante da vitrine ou e-mail informado pelo parceiro; o canal decorre daí. */
export type Buyer = { userId: string } | { email: string };

export interface PurchaseRequest {
  eventId: string;
  buyer: Buyer;
  cardNumber: string;
}

export type PurchaseResult =
  | { ok: true; ticket: Ticket }
  | { ok: false; reason: "invalid_card" | "event_not_available" | "sold_out" };

/** Sem 0, 1, I, L, O e Z (R09). */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXY";

function newCode(): string {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function isValidCardNumber(cardNumber: string): boolean {
  return /^\d{16}$/.test(cardNumber);
}

async function buyerEmail(client: pg.PoolClient, buyer: Buyer): Promise<string> {
  if ("email" in buyer) return normalizeEmail(buyer.email);
  const result = await client.query<{ email: string }>("SELECT email FROM users WHERE id = $1", [
    buyer.userId,
  ]);
  const user = result.rows[0];
  if (!user) throw new Error(`comprador desconhecido: ${buyer.userId}`);
  return user.email;
}

/**
 * Compra um ingresso, pendente, e agenda a cobrança (R06). É a única porta de
 * venda dos dois canais.
 *
 * R07: recebe o pool, e não um cliente, porque a transação é parte da garantia.
 * A linha do evento é travada antes de contar as vagas e só é liberada no commit,
 * então compras e edições de lotação do mesmo evento entram em fila. Em Read
 * Committed, a contagem é um comando posterior ao lock e enxerga o que a fila já
 * gravou.
 */
export async function purchaseTicket(
  pool: pg.Pool,
  { eventId, buyer, cardNumber }: PurchaseRequest,
  gateway: PaymentGateway = simulatedGateway,
): Promise<PurchaseResult> {
  if (!isValidCardNumber(cardNumber)) return { ok: false, reason: "invalid_card" };

  return withTransaction(pool, async (client): Promise<PurchaseResult> => {
    const locked = await client.query<{ state: string; priceCents: number }>(
      `SELECT state, price_cents AS "priceCents" FROM events WHERE id = $1 FOR UPDATE`,
      [eventId],
    );
    const event = locked.rows[0];
    if (event?.state !== "published") return { ok: false, reason: "event_not_available" };

    const { available } = await getSeatCounts(client, eventId);
    if (available < 1) return { ok: false, reason: "sold_out" };

    const userId = "userId" in buyer ? buyer.userId : null;
    const email = await buyerEmail(client, buyer);
    let ticket: Ticket | undefined;
    // Um código repetido é improvável; ON CONFLICT evita abortar a transação.
    for (let attempt = 0; !ticket && attempt < 5; attempt++) {
      const inserted = await client.query<Ticket>(
        `INSERT INTO tickets
           (id, code, event_id, status, channel, buyer_user_id, buyer_email, price_cents)
         VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7)
         ON CONFLICT (code) DO NOTHING
         RETURNING ${TICKET_COLUMNS}`,
        [newId("tkt"), newCode(), eventId, userId ? "storefront" : "partner", userId, email, event.priceCents],
      );
      ticket = inserted.rows[0];
    }
    if (!ticket) throw new Error("não foi possível gerar um código único");

    await gateway.charge(client, ticket.id, cardNumber);
    return { ok: true, ticket };
  });
}
