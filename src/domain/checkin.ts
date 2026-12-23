import type { Queryable } from "../db/pool.js";
import type { EventState } from "./events.js";
import type { TicketStatus } from "./tickets.js";

export type CheckInResult =
  | "admitted"
  | "missing_code"
  | "invalid"
  | "event_cancelled"
  | "not_confirmed"
  | "already_used";

/**
 * Registra a entrada de um ingresso do evento (R10). Vale a primeira situação
 * verdadeira: código inválido, evento cancelado, ingresso não confirmado, já
 * utilizado. Quem chama já conferiu que o evento é do organizador (R13).
 *
 * As condições estão no próprio UPDATE, então de check-ins simultâneos do mesmo
 * código só um grava a hora.
 */
export async function checkIn(
  db: Queryable,
  eventId: string,
  typedCode: string,
): Promise<CheckInResult> {
  const code = typedCode.trim().toUpperCase();
  if (!code) return "missing_code";

  for (;;) {
    const admitted = await db.query(
      `UPDATE tickets SET checked_in_at = now()
         FROM events
        WHERE tickets.event_id = $1 AND tickets.code = $2 AND events.id = tickets.event_id
          AND events.state <> 'cancelled'
          AND tickets.status = 'confirmed' AND tickets.checked_in_at IS NULL`,
      [eventId, code],
    );
    if (admitted.rowCount === 1) return "admitted";

    const found = await db.query<{
      eventState: EventState;
      status: TicketStatus;
      checkedInAt: Date | null;
    }>(
      `SELECT events.state AS "eventState", tickets.status, tickets.checked_in_at AS "checkedInAt"
         FROM tickets
         JOIN events ON events.id = tickets.event_id
        WHERE tickets.event_id = $1 AND tickets.code = $2`,
      [eventId, code],
    );
    const ticket = found.rows[0];
    if (!ticket) return "invalid";
    if (ticket.eventState === "cancelled") return "event_cancelled";
    if (ticket.status !== "confirmed") return "not_confirmed";
    if (ticket.checkedInAt) return "already_used";
    // O ingresso foi confirmado entre o UPDATE e a leitura: tenta de novo.
  }
}
