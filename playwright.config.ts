import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "tests/*.spec.ts",
  workers: 1,
  timeout: 90000,
  use: {
    baseURL:
      "http://127.0.0.1:" + Number(process.env.AMBIENT_TEST_PORT || 8787),
    channel: process.env.CI ? undefined : "chrome",
  },
  expect: { timeout: 20000 },
});
