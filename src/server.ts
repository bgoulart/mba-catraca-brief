import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { migrate } from "./db/migrate.js";
import { createPool } from "./db/pool.js";
import { seed } from "./db/seed.js";

const config = loadConfig();
const pool = createPool(config.databaseUrl);

await migrate(pool);
await seed(pool);

const app = await buildApp({ pool, logger: true });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app
      .close()
      .then(() => pool.end())
      .then(() => process.exit(0));
  });
}

await app.listen({ host: "0.0.0.0", port: config.port });
