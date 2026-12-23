import type { Queryable } from "../db/pool.js";

/**
 * Aplica a resposta do gateway só a ingresso ainda pendente (R08, R11). A
 * condição está no próprio UPDATE, atômico contra um cancelamento simultâneo.
 * Devolve `false` se a resposta foi ignorada.
 */
export async function settle(db: Queryable, ticketId: string, approved: boolean): Promise<boolean> {
  const result = await db.query(
    "UPDATE tickets SET status = $2 WHERE id = $1 AND status = 'pending'",
    [ticketId, approved ? "confirmed" : "declined"],
  );
  return result.rowCount === 1;
}
