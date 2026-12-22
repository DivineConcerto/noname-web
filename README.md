# 无名杀 · TypeScript 联机网页版

浏览器注册、开房、选将、出牌；服务端判定规则，为每位玩家分别下发身份和可见的牌。支持 **2–8 人身份局**、真人同房、AI 补位和同一服务进程内的掉线重连。标准牌堆、军争及独立应变牌堆可选。国战、斗地主、单挑和对决不是已移植模式。本项目不是原版引擎的等价替换。

## 本机启动

需要 Node.js 24 和 pnpm 10.34.10（可用 Corepack）。参考图片、音效、字体和动画不在这个源码包里。准备两个参考检出；如果已有克隆，直接设置目录即可，无需重新下载：

```text
工作目录/
├── noname-web/                  ← 本项目
└── refs/
    ├── noname/                  ← libnoname/noname
    │   └── apps/core/
    └── noname-for-dummies/      ← lieren2023/noname-for-dummies
```

在 noname-web 目录执行：

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
HOST=127.0.0.1 PORT=3100 corepack pnpm start
```

打开 **http://127.0.0.1:3100**，注册账号，创建房间并点击「开始对局」。要测试双人联机，请用另一个浏览器配置文件登录另一账号，加入同一房间并「准备」。要使用应变的整副原始牌堆，选择「应变篇 (独立牌堆 161 张)」，不要选择用于兼容旧玩法的「应变精选」扩充。

资源位于其他目录时，先设置 `NONAME_REFS_DIR=/path/to/refs`，或分别设置 `CORE_DIR`（指到无名杀的 apps/core）与 `BEAUTIFY_DIR`（指到美化包根目录）。用于验证的 Git 版本见 [来源与素材说明](docs/SOURCE-NOTICES.md)。不需要运行参考仓库的构建脚本。

## 开发和部署

- `packages/protocol`：前后端共享协议与数据校验；`packages/engine`：无界面规则、牌区、AI 和按玩家投影。
- `apps/server`：Fastify / WebSocket / SQLite。构建后统一托管网页、API、WebSocket 与游戏资源。
- `apps/web`：Vite / TypeScript；登录、大厅、准备使用原创水墨封面和印章版式，牌桌仍按配置读取十周年 UI 与手杀 UI 的资源。
- 开发时分别运行 `corepack pnpm dev:server` 与 `corepack pnpm dev:web`（5173 代理至 3100）。
- `HOST` / `PORT` 控制监听地址；`DB_PATH` 控制 SQLite 账号库位置；所有人离线的房间保留 15 分钟。对局在内存中，重启服务器不会恢复上一局。
- 生产使用 `NODE_ENV=production`，通过机密配置注入独立生成的 `JWT_SECRET`（至少 32 字节），不要提交秘密或复制示例口令。对外部署应使用 HTTPS / WSS，先完成素材许可、备份、容量、可观测性与目标设备验收。这里没有执行公网发布。

## 验证

```sh
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
corepack pnpm exec playwright install chromium --only-shell
corepack pnpm test:e2e
corepack pnpm audit:parity
node scripts/audit-skills.mjs --out=docs/skill-runtime-audit.json
node scripts/bench-online.mjs 24 2 6
corepack pnpm catalog:check
corepack pnpm bench:projection
node scripts/soak.mjs 100 classic 1
node scripts/soak.mjs 100 full 1
node scripts/soak.mjs 100 curated 1
```

测试多种浏览器可用 `corepack pnpm exec playwright install chromium firefox webkit`，再运行 `E2E_BROWSERS=chromium,firefox,webkit corepack pnpm test:e2e`。已有本机 Chromium 时，可用 `CHROMIUM_PATH=/absolute/path/to/chromium corepack pnpm test:e2e`；浏览器测试自启单端口服务，使用内存数据库。引擎模拟支持按种子复现，不会创建真实账号。牌堆/武将审核读取本地上游源码，浏览器测试与资源清单测试也需要两个参考目录。

[本轮改动、验收与剩余差距](docs/STAGE2.zh-CN.md) · [逐技能执行记录](docs/skill-runtime-audit.json) · [逐武将静态对照与牌堆数据](docs/parity-audit.json) · [上一轮记录](docs/DELIVERY.zh-CN.md)
