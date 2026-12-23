import type pg from "pg";
import { getOwnedEvent, type Event } from "./events.js";

export type CancelEventResult =
  | { ok: true; event: Event }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "not_published"; event: Event };

/**
 * Cancela, sem volta, um evento publicado do próprio organizador e resolve os
 * ingressos dele (R11). Precisa rodar numa transação: a linha do evento é travada
 * antes de qualquer ingresso mudar, o mesmo lock da compra, então uma compra
 * simultânea ou é gravada antes (e resolvida aqui) ou já encontra o evento
 * cancelado.
 */
export async function cancelEvent(
  client: pg.PoolClient,
  eventId: string,
  ownerId: string,
): Promise<CancelEventResult> {
  await client.query("SELECT 1 FROM events WHERE id = $1 AND owner_id = $2 FOR UPDATE", [
    eventId,
    ownerId,
  ]);
  const event = await getOwnedEvent(client, eventId, ownerId);
  if (!event) return { ok: false, reason: "not_found" };
  if (event.state !== "published") return { ok: false, reason: "not_published", event };

  await client.query("UPDATE events SET state = 'cancelled' WHERE id = $1", [eventId]);
  // Um comando só: uma liquidação do gateway no meio não deixa ingresso para trás.
  await client.query(
    `UPDATE tickets
        SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
      WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
    [eventId],
  );
  return { ok: true, event: { ...event, state: "cancelled" } };
}
