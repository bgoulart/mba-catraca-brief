import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seed, SEED_PASSWORD } from "../../src/db/seed.js";
import { migrate } from "../../src/db/migrate.js";
import { authenticate } from "../../src/domain/users.js";
import { createTestContext, resetDatabase, type TestContext } from "../helpers.js";

let context: TestContext;

beforeAll(async () => {
  context = await createTestContext();
  await resetDatabase(context.pool);
});
afterAll(async () => {
  await context.close();
});

describe("seed", () => {
  it("rodar duas vezes resulta em três contas que entram", async () => {
    await seed(context.pool);
    await migrate(context.pool);
    await seed(context.pool);

    const result = await context.pool.query<{ email: string; role: string }>(
      "SELECT email, role FROM users ORDER BY email",
    );
    expect(result.rows).toEqual([
      { email: "organizador-a@catraca.test", role: "organizer" },
      { email: "organizador-b@catraca.test", role: "organizer" },
      { email: "participante@catraca.test", role: "participant" },
    ]);
    for (const { email, role } of result.rows) {
      expect(await authenticate(context.pool, email, SEED_PASSWORD)).toMatchObject({ role });
    }
  });
});
