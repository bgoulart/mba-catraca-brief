import type { Queryable } from "../db/pool.js";

export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

export type Channel = "storefront" | "partner";

export interface Ticket {
  id: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  channel: Channel;
  buyerUserId: string | null;
  buyerEmail: string;
  priceCents: number;
  checkedInAt: Date | null;
}

export type ParticipantTicket = Ticket & { eventName: string };

/** As colunas de um `Ticket`, para consultas sobre `tickets`. */
export const TICKET_COLUMNS = `tickets.id, tickets.code, tickets.event_id AS "eventId", tickets.status,
  tickets.channel, tickets.buyer_user_id AS "buyerUserId", tickets.buyer_email AS "buyerEmail",
  tickets.price_cents AS "priceCents", tickets.checked_in_at AS "checkedInAt"`;

export async function getTicket(db: Queryable, ticketId: string): Promise<Ticket | null> {
  const result = await db.query<Ticket>(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE id = $1`, [
    ticketId,
  ]);
  return result.rows[0] ?? null;
}

export async function findByCode(db: Queryable, code: string): Promise<Ticket | null> {
  const result = await db.query<Ticket>(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE code = $1`, [
    code,
  ]);
  return result.rows[0] ?? null;
}

/** Os ingressos que o participante comprou na vitrine, do mais novo ao mais antigo (R09). */
export async function listByParticipant(
  db: Queryable,
  userId: string,
): Promise<ParticipantTicket[]> {
  const result = await db.query<ParticipantTicket>(
    `SELECT ${TICKET_COLUMNS}, events.name AS "eventName"
       FROM tickets
       JOIN events ON events.id = tickets.event_id
      WHERE tickets.buyer_user_id = $1
      ORDER BY tickets.created_at DESC, tickets.id`,
    [userId],
  );
  return result.rows;
}
