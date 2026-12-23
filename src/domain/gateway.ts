import type pg from "pg";
import { gatewayDelayScale } from "../config.js";

export interface ChargeOutcome {
  approve: boolean;
  delayMs: number;
}

export interface PaymentGateway {
  /**
   * Registra a cobrança na transação da compra e volta sem esperar a resposta,
   * que chega depois pelo worker (R06).
   */
  charge(client: pg.PoolClient, ticketId: string, cardNumber: string): Promise<void>;
}

// Faixas em ms, com folga para o intervalo do worker: até 5 s e até 40 s.
const FAST: readonly [number, number] = [2000, 4000];
const SLOW: readonly [number, number] = [31000, 38000];

/** O gateway simulado decide pelo final do cartão. */
export function simulateCharge(cardNumber: string, random: () => number = Math.random): ChargeOutcome {
  const ending = cardNumber.slice(-4);
  const [min, max] = ending === "0003" || ending === "0004" ? SLOW : FAST;
  return {
    approve: ending === "0001" || ending === "0003",
    delayMs: Math.round(min + random() * (max - min)),
  };
}

export const simulatedGateway: PaymentGateway = {
  async charge(client, ticketId, cardNumber) {
    const { approve, delayMs } = simulateCharge(cardNumber);
    // clock_timestamp: a compra pode ter esperado o lock do evento desde o começo da transação.
    await client.query(
      `INSERT INTO gateway_charges (ticket_id, approve, due_at)
       VALUES ($1, $2, clock_timestamp() + $3 * interval '1 millisecond')`,
      [ticketId, approve, delayMs * gatewayDelayScale()],
    );
  },
};
