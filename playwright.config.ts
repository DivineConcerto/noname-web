import { defineConfig } from "@playwright/test";
const port = Number(process.env.E2E_PORT ?? 34719);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid E2E_PORT");
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 45000,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {},
    trace: "retain-on-failure",
  },
  projects: [
    {name:"desktop",use:{viewport:{width:1280,height:800}}},
    {name:"landscape",use:{viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1}},
    {name:"phone",use:{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}},
  ],
  webServer: {
    command: "node apps/server/dist/index.js",
    env: {HOST:"127.0.0.1",PORT:String(port),DB_PATH:":memory:",JWT_SECRET:"local-e2e-only"},
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer:false,
    timeout:20000,
  }
});
