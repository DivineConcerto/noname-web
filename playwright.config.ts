import { defineConfig } from "@playwright/test";
const port = Number(process.env.E2E_PORT ?? 34719);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid E2E_PORT");
const engines = ["chromium","firefox","webkit"] as const;
const requested = (process.env.E2E_BROWSERS ?? "chromium").split(",");
if (!requested.every(engine=>engines.some(allowed=>allowed===engine))) throw new Error("Invalid E2E_BROWSERS");
const viewports=[
  {name:"desktop",viewport:{width:1280,height:800}, mobile:false},
  {name:"landscape",viewport:{width:844,height:390},mobile:true},
  {name:"phone",viewport:{width:390,height:844},mobile:true},
] as const;
const url="http://127.0.0.1:"+port;
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 60000,
  expect:{timeout:12000},
  workers: Number(process.env.E2E_WORKERS ?? 1),
  ...(process.env.E2E_RESULTS?{outputDir:process.env.E2E_RESULTS}:{}),
  use: {baseURL:url,trace:"retain-on-failure"},
  projects: engines.filter(engine=>requested.includes(engine)).flatMap(browserName=>viewports.map(v=>({
    name:browserName==="chromium"?v.name:browserName+"-"+v.name,
    use:{
      browserName,viewport:v.viewport,isMobile:v.mobile && browserName!=="firefox",
      hasTouch:v.mobile,deviceScaleFactor:1,
      ...(browserName==="chromium" && process.env.CHROMIUM_PATH ? {launchOptions:{executablePath:process.env.CHROMIUM_PATH}}:{}),
    },
  }))),
  webServer:{
    command:"node apps/server/dist/index.js",
    env:{HOST:"127.0.0.1",PORT:String(port),DB_PATH:":memory:",JWT_SECRET:"local-e2e-only"},
    url:url+"/api/health",reuseExistingServer:false,timeout:20000,
  },
});
