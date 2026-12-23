import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Os testes de integração compartilham um único PostgreSQL.
    fileParallelism: false,
  },
});
