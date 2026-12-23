import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { migrate } from "../src/db/migrate.js";
import { createPool } from "../src/db/pool.js";

export interface TestContext {
  app: FastifyInstance;
  pool: pg.Pool;
  close: () => Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  const pool = createPool(loadConfig().databaseUrl);
  await migrate(pool);
  const app = await buildApp({ pool });
  return {
    app,
    pool,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

export async function resetDatabase(pool: pg.Pool): Promise<void> {
  await pool.query("TRUNCATE users CASCADE");
}
