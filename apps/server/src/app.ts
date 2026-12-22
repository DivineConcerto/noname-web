import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { LoginRequestSchema, RegisterRequestSchema } from "@noname/protocol";
import { registerAssetRoutes, registerWebDistRoutes, type AssetRoots } from "./assets.js";
import { AuthError, AuthService } from "./auth.js";
import { openDatabase, type AppDatabase } from "./db.js";
import { RoomManager } from "./room-manager.js";
import { registerWsRoute, WsHub } from "./ws-handler.js";

export interface ServerOptions {
  dbPath?: string;
  authSecret?: string;
  assetRoots?: AssetRoots;
  webDistRoot?: string;
  logger?: boolean;
}

export interface ServerBundle {
  app: FastifyInstance;
  database: AppDatabase;
  authService: AuthService;
  roomManager: RoomManager;
  hub: WsHub;
}

export async function createServer(options: ServerOptions = {}): Promise<ServerBundle> {
  const dbPath =
    options.dbPath ??
    process.env.DB_PATH ??
    process.env.NONAME_DB_PATH ??
    path.resolve(process.cwd(), "data/noname.db");

  const assetRoots: AssetRoots = options.assetRoots ?? {
    beautifyRoot: process.env.BEAUTIFY_DIR ?? process.env.NONAME_BEAUTIFY_ROOT ?? "/workspace/refs/noname-for-dummies",
    coreRoot: process.env.CORE_DIR ?? process.env.NONAME_CORE_ROOT ?? "/workspace/refs/noname/apps/core",
  };

  const webDistRoot =
    options.webDistRoot ??
    path.resolve(import.meta.dirname, "../../web/dist");

  const database = openDatabase(dbPath);
  const authService = new AuthService(
    database.db,
    options.authSecret ?? process.env.JWT_SECRET ?? process.env.NONAME_AUTH_SECRET
  );
  const hub = new WsHub();
  const roomManager = new RoomManager({
    onChoiceRequest: (_roomId, playerId, request) => {
      hub.sendToUser(playerId, { type: "game:choice_request", payload: request });
    },
    onVisualEvent: (roomId, event) => {
      hub.broadcastUsers(roomManager.getRoomHumanUserIds(roomId), {
        type: "game:events",
        payload: { roomId, events: [event] },
      });
    },
    onStateBroadcast: (_roomId, statesByUser) => {
      for (const [uid, state] of statesByUser.entries()) {
        hub.sendToUser(uid, { type: "game:state", payload: state });
      }
    },
    onRoomFinished: (roomId, room) => {
      hub.broadcastUsers(roomManager.getRoomHumanUserIds(roomId), {
        type: "room:state",
        payload: { room },
      });
      hub.broadcastAll({
        type: "lobby:list",
        payload: { rooms: roomManager.listRooms() },
      });
    },
  });

  const app = Fastify({ logger: options.logger ?? false });
  await app.register(cors, { origin: true });
  await app.register(websocket);

  app.get("/api/health", async () => ({ ok: true, service: "noname-web-server" }));

  app.post("/api/auth/register", async (req, reply) => {
    const parsed = RegisterRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "参数校验失败",
      });
    }
    try {
      const result = await authService.register(parsed.data);
      return reply.code(201).send(result);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ code: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.post("/api/auth/login", async (req, reply) => {
    const parsed = LoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "参数校验失败",
      });
    }
    try {
      const result = await authService.login(parsed.data);
      return reply.code(200).send(result);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ code: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.get("/api/auth/me", async (req, reply) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      return reply.code(401).send({ code: "UNAUTHORIZED", message: "缺少认证令牌" });
    }
    const user = authService.verifyToken(token);
    if (!user) {
      return reply.code(401).send({ code: "UNAUTHORIZED", message: "令牌无效或已过期" });
    }
    return reply.code(200).send({ user });
  });

  app.get("/api/rooms", async () => {
    return { rooms: roomManager.listRooms() };
  });

  registerAssetRoutes(app, assetRoots);
  registerWsRoute(app, authService, roomManager, hub);
  registerWebDistRoutes(app, webDistRoot);

  app.addHook("onClose", async () => {
    database.close();
  });

  return { app, database, authService, roomManager, hub };
}
