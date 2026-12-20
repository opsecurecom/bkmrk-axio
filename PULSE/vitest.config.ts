import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/*.test.ts"],
    env: {
      SQLITE_FILE: ":memory:",
      DATABASE_URL: "",
      X_BEARER_TOKEN: "",
      DISCORD_BOT_TOKEN: "",
    },
  },
});
