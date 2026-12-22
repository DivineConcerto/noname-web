import type { FastifyInstance } from "fastify";
import type { WebSocket } from "@fastify/websocket";
import {
  ClientToServerMessageSchema,
  type ServerToClientMessage,
  type UserProfile,
} from "@noname/protocol";
import type { AuthService } from "./auth.js";
import { RoomError, type RoomManager } from "./room-manager.js";

export class WsHub {
  private readonly socketsByUser = new Map<string, Set<WebSocket>>();

  addSocket(userId: string, socket: WebSocket): void {
    let set = this.socketsByUser.get(userId);
    if (!set) {
      set = new Set();
      this.socketsByUser.set(userId, set);
    }
    set.add(socket);
  }

  removeSocket(userId: string, socket: WebSocket): boolean {
    const set = this.socketsByUser.get(userId);
    if (!set) return true;
    set.delete(socket);
    if (set.size === 0) {
      this.socketsByUser.delete(userId);
      return true;
    }
    return false;
  }

  sendToSocket(socket: WebSocket, msg: ServerToClientMessage): void {
    if (socket.readyState === socket.OPEN) {
      socket.send(JSON.stringify(msg));
    }
  }

  sendToUser(userId: string, msg: ServerToClientMessage): void {
    const set = this.socketsByUser.get(userId);
    if (!set) return;
    const raw = JSON.stringify(msg);
    for (const ws of set) {
      if (ws.readyState === ws.OPEN) {
        ws.send(raw);
      }
    }
  }

  broadcastAll(msg: ServerToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const set of this.socketsByUser.values()) {
      for (const ws of set) {
        if (ws.readyState === ws.OPEN) {
          ws.send(raw);
        }
      }
    }
  }

  broadcastUsers(userIds: string[], msg: ServerToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const userId of userIds) {
      const set = this.socketsByUser.get(userId);
      if (!set) continue;
      for (const ws of set) {
        if (ws.readyState === ws.OPEN) {
          ws.send(raw);
        }
      }
    }
  }
}

export function registerWsRoute(
  app: FastifyInstance,
  authService: AuthService,
  roomManager: RoomManager,
  hub: WsHub
): void {
  const broadcastLobby = (): void => {
    hub.broadcastAll({
      type: "lobby:list",
      payload: { rooms: roomManager.listRooms() },
    });
  };

  app.get("/ws", { websocket: true }, (socket, req) => {
    const query = req.query as { token?: string };
    const token = query?.token;
    const user: UserProfile | null = token ? authService.verifyToken(token) : null;

    if (!user) {
      hub.sendToSocket(socket, {
        type: "error",
        payload: { code: "UNAUTHORIZED", message: "登录状态无效或已过期" },
      });
      socket.close(4001, "Unauthorized");
      return;
    }

    hub.addSocket(user.id, socket);

    const activeRoom = roomManager.getRoomForUser(user.id);
    if (activeRoom) {
      const updated = roomManager.setConnected(user.id, true);
      if (updated) {
        hub.broadcastUsers(roomManager.getRoomHumanUserIds(updated.id), {
          type: "room:state",
          payload: { room: updated },
        });
      }
    }

    hub.sendToSocket(socket, {
      type: "auth:ok",
      payload: {
        user,
        activeRoomId: activeRoom?.id ?? null,
      },
    });

    hub.sendToSocket(socket, {
      type: "lobby:list",
      payload: { rooms: roomManager.listRooms() },
    });

    if (activeRoom) {
      hub.sendToSocket(socket, {
        type: "room:state",
        payload: { room: roomManager.toDetail(activeRoom) },
      });
      const gameState = roomManager.getGameStateForUser(user.id);
      if (gameState) {
        hub.sendToSocket(socket, { type: "game:state", payload: gameState });
      }
      const pending = roomManager.getPendingChoiceForUser(user.id);
      if (pending) {
        hub.sendToSocket(socket, { type: "game:choice_request", payload: pending });
      }
    }

    socket.on("message", (raw: Buffer | ArrayBuffer | Buffer[]) => {
      let json: unknown;
      try {
        const text = Array.isArray(raw)
          ? Buffer.concat(raw).toString("utf8")
          : Buffer.from(raw as Buffer).toString("utf8");
        json = JSON.parse(text);
      } catch {
        hub.sendToSocket(socket, {
          type: "error",
          payload: { code: "INVALID_JSON", message: "消息格式不是有效的 JSON" },
        });
        return;
      }

      const parsed = ClientToServerMessageSchema.safeParse(json);
      if (!parsed.success) {
        hub.sendToSocket(socket, {
          type: "error",
          payload: { code: "INVALID_MESSAGE", message: parsed.error.issues[0]?.message ?? "非法消息" },
        });
        return;
      }

      const msg = parsed.data;
      try {
        switch (msg.type) {
          case "lobby:list": {
            hub.sendToSocket(socket, {
              type: "lobby:list",
              payload: { rooms: roomManager.listRooms() },
            });
            break;
          }
          case "room:create": {
            const room = roomManager.createRoom(user, msg.payload);
            hub.sendToUser(user.id, { type: "room:state", payload: { room } });
            broadcastLobby();
            break;
          }
          case "room:join": {
            const room = roomManager.joinRoom(user, msg.payload.roomId, msg.payload.password);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(room.id), {
              type: "room:state",
              payload: { room },
            });
            broadcastLobby();
            break;
          }
          case "room:leave": {
            const result = roomManager.leaveRoom(user.id);
            hub.sendToUser(user.id, { type: "room:state", payload: { room: null } });
            if (result && !result.deleted && result.room) {
              hub.broadcastUsers(roomManager.getRoomHumanUserIds(result.roomId), {
                type: "room:state",
                payload: { room: result.room },
              });
            }
            broadcastLobby();
            break;
          }
          case "room:ready": {
            const room = roomManager.setReady(user.id, msg.payload.ready);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(room.id), {
              type: "room:state",
              payload: { room },
            });
            break;
          }
          case "room:config": {
            const room = roomManager.updateConfig(user.id, msg.payload);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(room.id), {
              type: "room:state",
              payload: { room },
            });
            broadcastLobby();
            break;
          }
          case "room:add_ai": {
            const room = roomManager.addAI(user.id, msg.payload?.seatIndex, msg.payload?.aiLevel);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(room.id), {
              type: "room:state",
              payload: { room },
            });
            broadcastLobby();
            break;
          }
          case "room:remove_ai": {
            const room = roomManager.removeAI(user.id, msg.payload.seatIndex);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(room.id), {
              type: "room:state",
              payload: { room },
            });
            broadcastLobby();
            break;
          }
          case "room:chat": {
            const { roomId, message } = roomManager.addChat(user, msg.payload.text);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(roomId), {
              type: "room:chat",
              payload: message,
            });
            break;
          }
          case "room:start": {
            const { room, statesByUser } = roomManager.startGame(user.id);
            hub.broadcastUsers(roomManager.getRoomHumanUserIds(room.id), {
              type: "room:state",
              payload: { room },
            });
            for (const [uid, state] of statesByUser.entries()) {
              hub.sendToUser(uid, { type: "game:state", payload: state });
            }
            broadcastLobby();
            break;
          }
          case "game:choice_response": {
            const res = roomManager.submitChoiceResponse(user.id, msg.payload);
            if (!res.accepted) {
              hub.sendToSocket(socket, {
                type: "error",
                payload: { code: "INVALID_CHOICE", message: res.reason },
              });
            }
            break;
          }
          case "game:reconnect": {
            const room = roomManager.getRoomForUser(user.id);
            hub.sendToSocket(socket, {
              type: "room:state",
              payload: { room: room ? roomManager.toDetail(room) : null },
            });
            const state = roomManager.getGameStateForUser(user.id);
            if (state) {
              hub.sendToSocket(socket, { type: "game:state", payload: state });
            }
            const pending = roomManager.getPendingChoiceForUser(user.id);
            if (pending) {
              hub.sendToSocket(socket, { type: "game:choice_request", payload: pending });
            }
            break;
          }
        }
      } catch (err) {
        if (err instanceof RoomError) {
          hub.sendToSocket(socket, {
            type: "error",
            payload: { code: err.code, message: err.message },
          });
        } else {
          app.log.error(err);
          hub.sendToSocket(socket, {
            type: "error",
            payload: { code: "INTERNAL_ERROR", message: "服务器内部错误" },
          });
        }
      }
    });

    socket.on("close", () => {
      const allClosed = hub.removeSocket(user.id, socket);
      if (allClosed) {
        const updated = roomManager.setConnected(user.id, false);
        if (updated) {
          hub.broadcastUsers(roomManager.getRoomHumanUserIds(updated.id), {
            type: "room:state",
            payload: { room: updated },
          });
        }
      }
    });
  });
}
