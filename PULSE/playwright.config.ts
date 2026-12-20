import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "tests/*.spec.ts",
  timeout: 60000,
  reporter: "list",
});
