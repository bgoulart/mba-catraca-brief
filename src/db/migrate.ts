import { readdir, readFile } from "node:fs/promises";
import type pg from "pg";
import { withTransaction } from "./pool.js";

const migrationsDir = new URL("./migrations/", import.meta.url);

/** Aplica, em ordem e uma única vez, os arquivos SQL de `migrations/`. */
export async function migrate(pool: pg.Pool): Promise<void> {
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();

  await withTransaction(pool, async (client) => {
    // Serializa inicializações concorrentes até o commit.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('catraca:migrate'))");
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const applied = await client.query<{ name: string }>("SELECT name FROM schema_migrations");
    const done = new Set(applied.rows.map((row) => row.name));

    for (const file of files) {
      if (done.has(file)) continue;
      await client.query(await readFile(new URL(file, migrationsDir), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    }
  });
}
