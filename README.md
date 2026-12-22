# 无名杀 · C/S 联机网页版 (noname-web)

基于无名杀（Noname v1.11.7）规则体系与十周年UI / 手杀ui 美化资源重构的 TypeScript C/S 架构在线三国杀。无需下载客户端，浏览器点开即玩，支持账号注册登录、好友组队开房、空位自动人机补位、战争迷雾权威判定与断线重连。

## 目录结构

- `packages/protocol` (`@noname/protocol`)：前后端共享 TypeScript 类型与 Zod 校验协议
- `packages/engine` (`@noname/engine`)：无头虚拟 DOM、GameEvent 事件引擎、技能注册表、标准包 108 牌与 25 武将、身份场规则引擎与服务端 AI
- `apps/server` (`@noname/server`)：Fastify 5 + WebSocket + Node 24 `node:sqlite` 认证/房间/对局/资源与静态前端单端口服务
- `apps/web` (`@noname/web`)：Vite 7 + TypeScript 浏览器客户端（十周年UI + 手杀ui 界面、目标指示线、伤害/技能特效、按需音效）

## 快速开始

### 1. 安装依赖与构建

```bash
pnpm install
pnpm -r build
```

### 2. 开发模式

分别启动后端（端口 3100）与前端开发服务器（端口 5173，自动代理 `/api`、`/ws`、`/assets`）：

```bash
pnpm dev:server
pnpm dev:web
```

### 3. 生产单端口部署

构建完成后直接启动服务端，服务端会自动托管 `apps/web/dist` 前端静态页面，API、WebSocket、美化资源与网页客户端统一运行在单个端口：

```bash
pnpm -r build
PORT=3100 JWT_SECRET="your-strong-secret" pnpm start
```

浏览器访问 `http://<你的服务器IP>:3100` 即可注册并开局。

## 环境变量

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3100` | HTTP / WebSocket 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DB_PATH` | `./data/noname.db` | SQLite 用户数据库路径 |
| `JWT_SECRET` | 开发默认密钥 | 登录令牌 HMAC-SHA256 签名密钥（生产环境务必设置） |
| `BEAUTIFY_DIR` | `/workspace/refs/noname-for-dummies` | 十周年UI / 手杀ui 资源根目录 |
| `CORE_DIR` | `/workspace/refs/noname/apps/core` | 无名杀本体资源回退目录 |

## 测试与检查

```bash
pnpm -r typecheck
pnpm -r build
pnpm test
```
