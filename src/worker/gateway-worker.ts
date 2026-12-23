import type pg from "pg";
import { withTransaction } from "../db/pool.js";
import { settle } from "../domain/settlement.js";

const INTERVAL_MS = 500;

/**
 * Liquida uma cobrança vencida, se houver. `SKIP LOCKED` deixa outro worker
 * pegar a próxima; ingresso e cobrança mudam no mesmo commit.
 */
async function processNextCharge(pool: pg.Pool): Promise<boolean> {
  return withTransaction(pool, async (client) => {
    const due = await client.query<{ ticketId: string; approve: boolean }>(
      `SELECT ticket_id AS "ticketId", approve
         FROM gateway_charges
        WHERE processed_at IS NULL AND due_at <= now()
        ORDER BY due_at
        LIMIT 1
          FOR UPDATE SKIP LOCKED`,
    );
    const charge = due.rows[0];
    if (!charge) return false;

    await settle(client, charge.ticketId, charge.approve);
    await client.query("UPDATE gateway_charges SET processed_at = now() WHERE ticket_id = $1", [
      charge.ticketId,
    ]);
    return true;
  });
}

/** Liquida tudo o que já venceu e devolve quantas cobranças foram. */
export async function processDueCharges(pool: pg.Pool): Promise<number> {
  let processed = 0;
  while (await processNextCharge(pool)) processed++;
  return processed;
}

export interface GatewayWorker {
  /** Para de consultar e espera a rodada em andamento terminar. */
  stop: () => Promise<void>;
}

/**
 * Consulta as cobranças vencidas a cada 500 ms. O estado está todo no banco,
 * então o que ficou em aberto antes de um reinício é liquidado depois dele (R08).
 */
export function startGatewayWorker(
  pool: pg.Pool,
  onError: (error: unknown) => void,
): GatewayWorker {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void>;

  const tick = async (): Promise<void> => {
    try {
      await processDueCharges(pool);
    } catch (error) {
      onError(error);
    }
    if (stopped) return;
    timer = setTimeout(() => {
      running = tick();
    }, INTERVAL_MS);
  };
  running = tick();

  return {
    stop: async () => {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
