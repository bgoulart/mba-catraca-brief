import type pg from "pg";
import { insertUser, type Role } from "../domain/users.js";
import { withTransaction } from "./pool.js";

export const SEED_PASSWORD = "catraca123";

export const SEED_ACCOUNTS: ReadonlyArray<{ role: Role; name: string; email: string }> = [
  { role: "organizer", name: "Organizador A", email: "organizador-a@catraca.test" },
  { role: "organizer", name: "Organizador B", email: "organizador-b@catraca.test" },
  { role: "participant", name: "Participante", email: "participante@catraca.test" },
];

/** Idempotente: conta cujo e-mail já existe fica como está. */
export async function seed(pool: pg.Pool): Promise<void> {
  await withTransaction(pool, async (client) => {
    for (const account of SEED_ACCOUNTS) {
      await insertUser(client, { ...account, password: SEED_PASSWORD });
    }
  });
}
