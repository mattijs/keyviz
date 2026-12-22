import process from "node:process";
import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:4173";
const executablePath = process.env.KEYVIZ_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./tests/browser",
  use: {
    baseURL: url,
    browserName: "chromium",
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: "npm run preview",
    url,
  },
});
