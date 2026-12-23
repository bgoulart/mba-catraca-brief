import type pg from "pg";
import { withTransaction } from "../db/pool.js";
import { getSeatCounts } from "./seats.js";

export interface Dashboard {
  confirmed: number;
  pending: number;
  checkIns: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
}

/**
 * Os seis números da R12, somando os dois canais. Recebe o pool porque as duas
 * consultas precisam ver o mesmo retrato do banco: em Repeatable Read, uma
 * compra ou liquidação que chegue no meio não entra em só uma delas.
 */
export async function getDashboard(pool: pg.Pool, eventId: string): Promise<Dashboard> {
  return withTransaction(pool, async (client) => {
    await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    // A receita soma o preço pago em cada compra (R03), não o preço atual do evento.
    // `float8` porque a soma pode passar do limite de `integer`.
    const totals = await client.query<Omit<Dashboard, "availableSeats">>(
      `SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
              count(*) FILTER (WHERE status = 'pending')::int AS pending,
              count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL)::int
                AS "checkIns",
              coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::float8
                AS "revenueCents",
              count(*) FILTER (WHERE status = 'refunded')::int AS refunded
         FROM tickets
        WHERE event_id = $1`,
      [eventId],
    );
    const { available } = await getSeatCounts(client, eventId);
    return { ...totals.rows[0]!, availableSeats: available };
  });
}
