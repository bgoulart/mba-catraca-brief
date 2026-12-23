import type { Queryable } from "../db/pool.js";

export interface SeatCounts {
  occupied: number;
  available: number;
}

/**
 * R05: ocupadas são os ingressos pendentes mais os confirmados; em evento
 * cancelado não há vaga disponível. Quem grava com base na contagem precisa
 * antes travar a linha do evento (`SELECT … FOR UPDATE`).
 */
export async function getSeatCounts(db: Queryable, eventId: string): Promise<SeatCounts> {
  const result = await db.query<SeatCounts>(
    `SELECT t.occupied,
            CASE WHEN e.state = 'cancelled' THEN 0
                 ELSE greatest(e.capacity - t.occupied, 0)
            END AS available
       FROM events e
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS occupied
          FROM tickets
         WHERE event_id = e.id AND status IN ('pending', 'confirmed')
      ) t
      WHERE e.id = $1`,
    [eventId],
  );
  return result.rows[0] ?? { occupied: 0, available: 0 };
}
