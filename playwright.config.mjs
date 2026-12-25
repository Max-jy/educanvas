import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const baseURL = "http://127.0.0.1:4197";
export default defineConfig({
  use: { testIdAttribute:"data-hint", baseURL, channel: "chrome", viewport: { width: 1440, height: 900 } },
  testDir: "tests",
  outputDir: "test-results/playwright",
  workers: 1,
  webServer: {
    command: "node server.mjs",
    url: baseURL,
    env: {
      PORT: "4197",
      DATA_DIR: mkdtempSync(join(tmpdir(), "edu-test-")),
      AI_MODEL: "",
      AI_BASE_URL: "",
    },
  },
});
