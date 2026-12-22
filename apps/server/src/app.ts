import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { LoginRequestSchema, RegisterRequestSchema } from "@noname/protocol";
import { registerAssetRoutes, registerWebDistRoutes, type AssetRoots } from "./assets.js";
import { buildAudioCatalog } from "./audio-catalog.js";
import { getAssetRoots } from "./asset-roots.js";
import { AuthError, AuthService, getAuthSecret } from "./auth.js";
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

  const assetRoots: AssetRoots = options.assetRoots ?? getAssetRoots();

  const webDistRoot =
    options.webDistRoot ??
    path.resolve(import.meta.dirname, "../../web/dist");

  const secret = getAuthSecret(options.authSecret ?? process.env.JWT_SECRET ?? process.env.NONAME_AUTH_SECRET);
  const database = openDatabase(dbPath);
  const authService = new AuthService(database.db, secret);
  const hub = new WsHub();
  // Preserve order but amortize JSON serialization and WebSocket frames for a burst of visual events.
  const outbound = new Map<string, { events: import("@noname/protocol").VisualEvent[]; timer: ReturnType<typeof setImmediate> }>();
  function flushEvents(roomId: string): void {
    const batch = outbound.get(roomId);
    if (!batch) return;
    clearImmediate(batch.timer); outbound.delete(roomId);
    hub.broadcastUsers(roomManager.getRoomHumanUserIds(roomId), { type:"game:events",payload:{ roomId,events:batch.events } });
  }
  // Most lobby messages are caused by a burst of joins during room setup.
  // Publish once per loop turn and only to users looking at the lobby.
  let lobbyTimer: ReturnType<typeof setImmediate> | undefined;
  function broadcastLobby():void {
    if(lobbyTimer)return;
    lobbyTimer=setImmediate(()=>{
      lobbyTimer=undefined;
      hub.broadcastMatching(()=>({type:"lobby:list",payload:{rooms:roomManager.listRooms()}}),
        userId=>!roomManager.getRoomForUser(userId));
    });
  }
  const roomManager = new RoomManager({
    onRoomExpired:roomId=>{
      const batch=outbound.get(roomId);
      if(batch) clearImmediate(batch.timer);
      outbound.delete(roomId);
      broadcastLobby();
    },
    onChoiceClosed: (roomId, userId, choiceId) => {
      hub.sendToUser(userId, { type: "game:choice_closed", payload: { roomId, choiceId } });
    },
    onChoiceRequest: (roomId, playerId, request) => {
      flushEvents(roomId);
      hub.sendToUser(playerId, { type: "game:choice_request", payload: request });
    },
    onVisualEvent: (roomId, event) => {
      const current = outbound.get(roomId);
      if (current) {
        current.events.push(event);
        if (current.events.length >= 48) flushEvents(roomId);
      } else outbound.set(roomId, {events:[event],timer:setImmediate(() => flushEvents(roomId))});
    },
    onStateBroadcast: (roomId, statesByUser) => {
      flushEvents(roomId);
      for (const [uid, state] of statesByUser.entries()) {
        hub.sendToUser(uid, { type: "game:state", payload: state });
      }
    },
    onRoomFinished: (roomId, room) => {
      flushEvents(roomId);
      hub.broadcastUsers(roomManager.getRoomHumanUserIds(roomId), {
        type: "room:state",
        payload: { room },
      });
      broadcastLobby();
    },
  });

  // Keep credentials carried by the browser WebSocket handshake out of request logs.
  const app = Fastify({ logger: options.logger ? { serializers: {
    req(req) { return {method:req.method, url:req.url?.split("?")[0], host:req.host,remoteAddress:req.ip}; },
  } } : false });
  await app.register(cors, { origin: true });
  await app.register(websocket,{options:{maxPayload:16*1024}});
  const heartbeat=setInterval(()=>hub.heartbeat(),30000);
  heartbeat.unref();

  let audioCatalog: ReturnType<typeof buildAudioCatalog> | undefined;
  app.get("/api/media/audio", async (_req,reply) => {
    audioCatalog ??= buildAudioCatalog(assetRoots);
    return reply.header("Cache-Control", "public, max-age=3600").send(await audioCatalog);
  });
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
  registerWsRoute(app, authService, roomManager, hub, broadcastLobby);
  registerWebDistRoutes(app, webDistRoot);

  app.addHook("onClose", async () => {
    clearInterval(heartbeat);
    if(lobbyTimer)clearImmediate(lobbyTimer);
    roomManager.close();
    for (const batch of outbound.values()) clearImmediate(batch.timer);
    outbound.clear();
    database.close();
  });

  return { app, database, authService, roomManager, hub };
}
