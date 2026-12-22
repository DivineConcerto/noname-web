import crypto from "node:crypto";
import {
  CHARACTER_PACKS,
  ChoiceBridge,
  GameContext,
  IdentityAI,
  IdentityMatch,
  PlayerEntity,
  projectClientGameState,
  projectClientGameStates,
} from "@noname/engine";
import {DEFAULT_CARD_PACKS,DEFAULT_CHARACTER_PACKS} from "@noname/protocol";
import type {
  ChatMessage,
  ChoiceRequest,
  ChoiceResponse,
  ClientGameState,
  RoomConfig,
  RoomConfigPatch,
  RoomDetail,
  RoomSeat,
  RoomStatus,
  RoomSummary,
  UserProfile,
  VisualEvent,
} from "@noname/protocol";

const AI_NAMES = [
  "人机·曹操",
  "人机·刘备",
  "人机·孙权",
  "人机·诸葛亮",
  "人机·周瑜",
  "人机·司马懿",
  "人机·关羽",
  "人机·赵云",
];

export class RoomError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface RoomInstance {
  readonly id: string;
  status: RoomStatus;
  hostUserId: string;
  config: {
    name: string;
    mode: RoomConfig["mode"];
    maxPlayers: number;
    autoFillAI: boolean;
    enabledPacks: string[];
    cardPacks: string[];
    characterPacks: string[];
    password?: string;
  };
  seats: RoomSeat[];
  chat: ChatMessage[];
  readonly createdAt: number;
  gameContext: GameContext | null;
  choiceBridge: ChoiceBridge | null;
  match: IdentityMatch | null;
}

export interface RoomCallbacks {
  offlineGraceMs?:number;
  onRoomExpired?: (roomId:string)=>void;
  onChoiceClosed?: (roomId: string, playerId: string, choiceId: string) => void;
  onChoiceRequest?: (roomId: string, playerId: string, request: ChoiceRequest) => void;
  onVisualEvent?: (roomId: string, event: VisualEvent) => void;
  onStateBroadcast?: (roomId: string, statesByUser: Map<string, ClientGameState>) => void;
  onRoomFinished?: (roomId: string, room: RoomDetail) => void;
}

const CARD_PACK_IDS = new Set(["standard","extra","yingbian","yingbian-full"]);
function canonicalCardPacks(packs:string[]):string[] {
  if (!packs.length || packs.some(id=>!CARD_PACK_IDS.has(id))) throw new RoomError("UNKNOWN_CARD_PACK","请至少选择一个受支持的牌堆");
  return packs.includes("yingbian-full") ? ["yingbian-full"] : [...new Set(packs)];
}

function supportedCharacters(packs:string[]):string[] {
  if (!packs.length || packs.some(id=>!Object.hasOwn(CHARACTER_PACKS,id))) throw new RoomError("UNKNOWN_CHARACTER_PACK","请至少选择一个受支持的武将包");
  return [...new Set(packs)];
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomInstance>();
  private readonly userRoomMap = new Map<string, string>();
  private readonly callbacks: RoomCallbacks;
  private readonly offlineTimers=new Map<string,ReturnType<typeof setTimeout>>();

  constructor(callbacks: RoomCallbacks = {}) {
    this.callbacks = callbacks;
  }

  private updateOccupancy(room:RoomInstance):void {
    const timer=this.offlineTimers.get(room.id);
    if(room.seats.some(s=>s.kind==="human" && s.connected)) {
      if(timer) clearTimeout(timer);
      this.offlineTimers.delete(room.id);return;
    }
    if (timer) return;
    const expiry=setTimeout(()=>{
      this.offlineTimers.delete(room.id);
      if (!this.rooms.has(room.id) || room.seats.some(s=>s.kind==="human"&&s.connected)) return;
      this.rooms.delete(room.id);
      for(const seat of room.seats) if(seat.kind==="human") this.userRoomMap.delete(seat.userId);
      room.match?.stop();this.callbacks.onRoomExpired?.(room.id);
    },this.callbacks.offlineGraceMs??15*60*1000);
    expiry.unref();this.offlineTimers.set(room.id,expiry);
  }

  private createEmptySeats(maxPlayers: number): RoomSeat[] {
    const seats: RoomSeat[] = [];
    for (let i = 0; i < maxPlayers; i++) {
      seats.push({ seatIndex: i, kind: "empty" });
    }
    return seats;
  }

  private toSummary(room: RoomInstance): RoomSummary {
    let humanCount = 0;
    let aiCount = 0;
    let hostNickname = "房主";
    for (const seat of room.seats) {
      if (seat.kind === "human") {
        humanCount++;
        if (seat.userId === room.hostUserId) {
          hostNickname = seat.nickname;
        }
      } else if (seat.kind === "ai") {
        aiCount++;
      }
    }
    return {
      id: room.id,
      name: room.config.name,
      mode: room.config.mode,
      status: room.status,
      hostUserId: room.hostUserId,
      hostNickname,
      humanCount,
      aiCount,
      maxPlayers: room.config.maxPlayers,
      autoFillAI: room.config.autoFillAI,
      hasPassword: Boolean(room.config.password),
      createdAt: room.createdAt,
    };
  }

  toDetail(room: RoomInstance): RoomDetail {
    return {
      id: room.id,
      status: room.status,
      hostUserId: room.hostUserId,
      config: {
        name: room.config.name,
        mode: room.config.mode,
        maxPlayers: room.config.maxPlayers,
        autoFillAI: room.config.autoFillAI,
        enabledPacks: [...room.config.enabledPacks],
        cardPacks: [...room.config.cardPacks],
        characterPacks: [...room.config.characterPacks],
        hasPassword: Boolean(room.config.password),
      },
      seats: room.seats.map((s) => ({ ...s })),
      chat: room.chat.slice(-50),
      createdAt: room.createdAt,
    };
  }

  listRooms(): RoomSummary[] {
    return Array.from(this.rooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => this.toSummary(r));
  }

  getRoomById(roomId: string): RoomInstance | undefined {
    return this.rooms.get(roomId);
  }

  getRoomForUser(userId: string): RoomInstance | undefined {
    const roomId = this.userRoomMap.get(userId);
    if (!roomId) return undefined;
    return this.rooms.get(roomId);
  }

  getRoomHumanUserIds(roomId: string, connectedOnly = false): string[] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    const ids: string[] = [];
    for (const seat of room.seats) {
      if (seat.kind === "human" && (!connectedOnly || seat.connected)) {
        ids.push(seat.userId);
      }
    }
    return ids;
  }

  createRoom(host: UserProfile, config: Omit<RoomConfig, "cardPacks" | "characterPacks"> & { cardPacks?: string[]; characterPacks?: string[] }): RoomDetail {
    if (config.mode !== "identity") throw new RoomError("UNSUPPORTED_MODE", "该规则尚未移植，请选择身份局");
    if (this.userRoomMap.has(host.id)) {
      throw new RoomError("ALREADY_IN_ROOM", "你已经在房间中，请先退出当前房间");
    }

    const id = `r_${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
    const seats = this.createEmptySeats(config.maxPlayers);
    seats[0] = {
      seatIndex: 0,
      kind: "human",
      userId: host.id,
      username: host.username,
      nickname: host.nickname,
      ready: true,
      connected: true,
    };

    const room: RoomInstance = {
      id,
      status: "waiting",
      hostUserId: host.id,
      config: {
        name: config.name,
        mode: config.mode,
        maxPlayers: config.maxPlayers,
        autoFillAI: config.autoFillAI,
        enabledPacks: [...config.enabledPacks],
        cardPacks: canonicalCardPacks(config.cardPacks ?? DEFAULT_CARD_PACKS),
        characterPacks: supportedCharacters(config.characterPacks ?? DEFAULT_CHARACTER_PACKS),
        password: config.password || undefined,
      },
      seats,
      chat: [],
      createdAt: Date.now(),
      gameContext: null,
      choiceBridge: null,
      match: null,
    };

    this.rooms.set(id, room);
    this.userRoomMap.set(host.id, id);
    return this.toDetail(room);
  }

  joinRoom(user: UserProfile, roomId: string, password?: string): RoomDetail {
    const existingRoomId = this.userRoomMap.get(user.id);
    if (existingRoomId && existingRoomId !== roomId) {
      throw new RoomError("ALREADY_IN_ROOM", "你已经在其他房间中");
    }

    const room = this.rooms.get(roomId);
    if (!room) {
      throw new RoomError("ROOM_NOT_FOUND", "房间不存在");
    }

    // Re-joining same room (e.g. reconnect)
    const existingSeat = room.seats.find(
      (s): s is Extract<RoomSeat, { kind: "human" }> => s.kind === "human" && s.userId === user.id
    );
    if (existingSeat) {
      existingSeat.connected = true;
      return this.toDetail(room);
    }

    if (room.status !== "waiting") {
      throw new RoomError("ROOM_ALREADY_STARTED", "房间已经开始游戏");
    }

    if (room.config.password && room.config.password !== password) {
      throw new RoomError("WRONG_PASSWORD", "房间密码错误");
    }

    const emptySeatIdx = room.seats.findIndex((s) => s.kind === "empty");
    if (emptySeatIdx === -1) {
      throw new RoomError("ROOM_FULL", "房间已满");
    }

    room.seats[emptySeatIdx] = {
      seatIndex: emptySeatIdx,
      kind: "human",
      userId: user.id,
      username: user.username,
      nickname: user.nickname,
      ready: false,
      connected: true,
    };
    this.userRoomMap.set(user.id, room.id);
    return this.toDetail(room);
  }

  leaveRoom(userId: string): { roomId: string; deleted: boolean; room: RoomDetail | null } | null {
    const roomId = this.userRoomMap.get(userId);
    if (!roomId) return null;

    const room = this.rooms.get(roomId);
    this.userRoomMap.delete(userId);
    if (!room) return null;

    const idx = room.seats.findIndex((s) => s.kind === "human" && s.userId === userId);
    if (idx !== -1) {
      room.seats[idx] = { seatIndex: idx, kind: "empty" };
    }

    const remainingHumans = room.seats.filter(
      (s): s is Extract<RoomSeat, { kind: "human" }> => s.kind === "human"
    );

    if (remainingHumans.length === 0) {
      room.match?.stop();
      this.rooms.delete(roomId);
      clearTimeout(this.offlineTimers.get(roomId));this.offlineTimers.delete(roomId);
      return { roomId, deleted: true, room: null };
    }

    const departed = room.gameContext?.game.getPlayerById(userId);
    if (departed && room.status === "playing") {
      departed.connected = false;
      departed.isAI = true;
      room.seats[idx] = { kind: "ai", botId: departed.playerId, seatIndex: idx, aiLevel: "normal", nickname: departed.nickname };
      room.choiceBridge?.cancelForPlayer(userId);
    }
    if (room.hostUserId === userId) {
      const nextHost = remainingHumans[0]!;
      room.hostUserId = nextHost.userId;
      nextHost.ready = true;
    }

    this.updateOccupancy(room);
    return { roomId, deleted: false, room: this.toDetail(room) };
  }

  setConnected(userId: string, connected: boolean): RoomDetail | null {
    const room = this.getRoomForUser(userId);
    if (!room) return null;
    for (const seat of room.seats) {
      if (seat.kind === "human" && seat.userId === userId) {
        seat.connected = connected;
        this.updateOccupancy(room);
        const entity = room.gameContext?.game.getPlayerById(userId);
        if (entity) {
          entity.connected = connected;
        }
        return this.toDetail(room);
      }
    }
    return null;
  }

  setReady(userId: string, ready: boolean): RoomDetail {
    const room = this.getRoomForUser(userId);
    if (!room) {
      throw new RoomError("NOT_IN_ROOM", "你不在任何房间中");
    }
    if (room.status !== "waiting") {
      throw new RoomError("ROOM_ALREADY_STARTED", "游戏已开始");
    }
    const seat = room.seats.find(
      (s): s is Extract<RoomSeat, { kind: "human" }> => s.kind === "human" && s.userId === userId
    );
    if (!seat) {
      throw new RoomError("SEAT_NOT_FOUND", "未找到你的座位");
    }
    seat.ready = room.hostUserId === userId ? true : ready;
    return this.toDetail(room);
  }

  updateConfig(userId: string, patch: RoomConfigPatch): RoomDetail {
    const room = this.getRoomForUser(userId);
    if (!room) {
      throw new RoomError("NOT_IN_ROOM", "你不在任何房间中");
    }
    if (room.hostUserId !== userId) {
      throw new RoomError("NOT_HOST", "只有房主可以修改房间设置");
    }
    if (room.status !== "waiting") {
      throw new RoomError("ROOM_ALREADY_STARTED", "游戏进行中无法修改设置");
    }

    const safeCharPacks=patch.characterPacks===undefined ? undefined : supportedCharacters(patch.characterPacks);
    const safeCardPacks=patch.cardPacks===undefined ? undefined : canonicalCardPacks(patch.cardPacks);
    if (patch.mode !== undefined && patch.mode !== "identity") throw new RoomError("UNSUPPORTED_MODE", "此版本仅支持身份局");
    if (patch.maxPlayers !== undefined && patch.maxPlayers < room.seats.filter((s) => s.kind !== "empty").length)
      throw new RoomError("MAX_PLAYERS_TOO_SMALL", "最大人数不能小于当前已入座人数");
    if (patch.name !== undefined) room.config.name = patch.name;
    if (patch.mode !== undefined) room.config.mode = patch.mode;
    if (patch.autoFillAI !== undefined) room.config.autoFillAI = patch.autoFillAI;
    if (patch.enabledPacks !== undefined) room.config.enabledPacks = [...patch.enabledPacks];
    if (safeCardPacks) room.config.cardPacks = safeCardPacks;
    if (safeCharPacks) room.config.characterPacks = safeCharPacks;
    if (patch.password !== undefined) {
      room.config.password = patch.password || undefined;
    }

    if (patch.maxPlayers !== undefined && patch.maxPlayers !== room.config.maxPlayers) {
      const nextSeats: RoomSeat[] = [];
      for (let i = 0; i < patch.maxPlayers; i++) {
        const existing = room.seats[i];
        if (existing && existing.kind !== "empty") {
          nextSeats.push({ ...existing, seatIndex: i });
        } else {
          nextSeats.push({ seatIndex: i, kind: "empty" });
        }
      }
      // If shrinking moved someone out of bounds, compact occupied seats into empty slots
      const overflow = room.seats.slice(patch.maxPlayers).filter((s) => s.kind !== "empty");
      for (const seat of overflow) {
        const emptyIdx = nextSeats.findIndex((s) => s.kind === "empty");
        if (emptyIdx !== -1) {
          nextSeats[emptyIdx] = { ...seat, seatIndex: emptyIdx };
        }
      }
      room.seats = nextSeats;
      room.config.maxPlayers = patch.maxPlayers;
    }

    return this.toDetail(room);
  }

  addAI(userId: string, seatIndex?: number, aiLevel: "normal" | "hard" = "normal"): RoomDetail {
    const room = this.getRoomForUser(userId);
    if (!room) {
      throw new RoomError("NOT_IN_ROOM", "你不在任何房间中");
    }
    if (room.hostUserId !== userId) {
      throw new RoomError("NOT_HOST", "只有房主可以添加人机");
    }
    if (room.status !== "waiting") {
      throw new RoomError("ROOM_ALREADY_STARTED", "游戏已开始");
    }

    let targetIdx: number;
    if (seatIndex !== undefined) {
      const targetSeat = room.seats[seatIndex];
      if (!targetSeat || targetSeat.kind !== "empty") {
        throw new RoomError("SEAT_OCCUPIED", "指定座位不可用");
      }
      targetIdx = seatIndex;
    } else {
      targetIdx = room.seats.findIndex((s) => s.kind === "empty");
      if (targetIdx === -1) {
        throw new RoomError("ROOM_FULL", "没有空位可添加人机");
      }
    }

    const aiCount = room.seats.filter((s) => s.kind === "ai").length;
    const nickname = AI_NAMES[aiCount % AI_NAMES.length] ?? `人机 #${aiCount + 1}`;
    room.seats[targetIdx] = {
      seatIndex: targetIdx,
      kind: "ai",
      botId: `ai_${crypto.randomUUID().slice(0, 8)}`,
      nickname,
      aiLevel,
    };

    return this.toDetail(room);
  }

  removeAI(userId: string, seatIndex: number): RoomDetail {
    const room = this.getRoomForUser(userId);
    if (!room) {
      throw new RoomError("NOT_IN_ROOM", "你不在任何房间中");
    }
    if (room.hostUserId !== userId) {
      throw new RoomError("NOT_HOST", "只有房主可以移除人机");
    }
    if (room.status !== "waiting") {
      throw new RoomError("ROOM_ALREADY_STARTED", "游戏已开始");
    }

    const seat = room.seats[seatIndex];
    if (!seat || seat.kind !== "ai") {
      throw new RoomError("NOT_AI_SEAT", "该座位不是人机");
    }
    room.seats[seatIndex] = { seatIndex, kind: "empty" };
    return this.toDetail(room);
  }

  addChat(user: UserProfile, text: string): { roomId: string; message: ChatMessage } {
    const room = this.getRoomForUser(user.id);
    if (!room) {
      throw new RoomError("NOT_IN_ROOM", "你不在任何房间中");
    }
    const message: ChatMessage = {
      id: `msg_${crypto.randomUUID().slice(0, 8)}`,
      roomId: room.id,
      senderId: user.id,
      senderNickname: user.nickname,
      isSystem: false,
      text,
      timestamp: Date.now(),
    };
    room.chat.push(message);
    if (room.chat.length > 100) {
      room.chat.splice(0, room.chat.length - 100);
    }
    return { roomId: room.id, message };
  }

  startGame(userId: string): { room: RoomDetail; statesByUser: Map<string, ClientGameState> } {
    const room = this.getRoomForUser(userId);
    if (!room) {
      throw new RoomError("NOT_IN_ROOM", "你不在任何房间中");
    }
    if (room.hostUserId !== userId) {
      throw new RoomError("NOT_HOST", "只有房主可以开始游戏");
    }
    if (room.status !== "waiting") {
      throw new RoomError("ROOM_ALREADY_STARTED", "游戏已经开始");
    }

    // Check all non-host humans are ready
    for (const seat of room.seats) {
      if (seat.kind === "human" && seat.userId !== room.hostUserId && !seat.ready) {
        throw new RoomError("PLAYERS_NOT_READY", `玩家 ${seat.nickname} 尚未准备`);
      }
    }

    // Auto-fill empty seats with AI if configured
    if (room.config.autoFillAI) {
      let aiCount = room.seats.filter((s) => s.kind === "ai").length;
      for (let i = 0; i < room.seats.length; i++) {
        if (room.seats[i]!.kind === "empty") {
          const nickname = AI_NAMES[aiCount % AI_NAMES.length] ?? `人机 #${aiCount + 1}`;
          room.seats[i] = {
            seatIndex: i,
            kind: "ai",
            botId: `ai_${crypto.randomUUID().slice(0, 8)}`,
            nickname,
            aiLevel: "normal",
          };
          aiCount++;
        }
      }
    }

    const activeSeats = room.seats.filter((s) => s.kind !== "empty");
    if (activeSeats.length < 2) {
      throw new RoomError("NOT_ENOUGH_PLAYERS", "至少需要 2 名玩家（含人机）才能开始游戏");
    }

    // Initialize isolated GameContext, IdentityAI, ChoiceBridge & IdentityMatch for this room
    const ctx = new GameContext({
      roomId: room.id,
      mode: room.config.mode,
      onVisualEvent: (evt) => {
        this.callbacks.onVisualEvent?.(room.id, evt);
      },
    });

    const ai = new IdentityAI();
    let matchRef: IdentityMatch | null = null;

    let flush = () => {};
    let aiSteps=0;
    const bridge = new ChoiceBridge({
      onChoiceClosed: (playerId, choiceId) => this.callbacks.onChoiceClosed?.(room.id, playerId, choiceId),
      dispatchToHuman: (playerId, req) => {
        flush(); // The visible hand/targets must reach the player before their choice.
        this.callbacks.onChoiceRequest?.(room.id, playerId, req);
      },
      solveForAI: async (req) => {
        // A flood of resolved AI promises would otherwise monopolize the Node event loop.
        if (++aiSteps % 32 === 0) await new Promise<void>(resolve=>setImmediate(resolve));
        if (!matchRef || matchRef.gameOver) {
          return { choiceId: req.choiceId, confirmed: false };
        }
        return ai.solveChoice(req, matchRef);
      },
      defaultTimeoutMs: 30_000,
    });

    for (const seat of activeSeats) {
      if (seat.kind === "human") {
        ctx.game.addPlayer(
          new PlayerEntity({
            playerId: seat.userId,
            seatIndex: seat.seatIndex,
            nickname: seat.nickname,
            isAI: false,
            connected: seat.connected,
            identity: seat.seatIndex === 0 ? "zhu" : "fan",
            identityShown: seat.seatIndex === 0,
          })
        );
      } else if (seat.kind === "ai") {
        ctx.game.addPlayer(
          new PlayerEntity({
            playerId: seat.botId,
            seatIndex: seat.seatIndex,
            nickname: seat.nickname,
            isAI: true,
            connected: true,
            identity: seat.seatIndex === 0 ? "zhu" : "fan",
            identityShown: seat.seatIndex === 0,
          })
        );
      }
    }

    const projectAll = () => projectClientGameStates(ctx, this.getRoomHumanUserIds(room.id, true));
    let scheduled: ReturnType<typeof setImmediate> | null = null;
    flush = () => {
      if (!scheduled) return;
      clearImmediate(scheduled); scheduled = null;
      if (this.rooms.has(room.id) && room.status === "playing") this.callbacks.onStateBroadcast?.(room.id, projectAll());
    };
    const match = new IdentityMatch({
      ctx,
      bridge,
      ai,
      cardPacks: room.config.cardPacks,
      characterPacks: room.config.characterPacks,
      onStateChange: () => {
        if (!scheduled) scheduled = setImmediate(flush);
      },
    });
    matchRef = match;

    ctx._status.gameStarted = true;
    ctx._status.phase = "chooseCharacter";
    ctx._status.currentPlayer = ctx.game.players[0] ?? null;
    ctx.nextSeq();

    room.status = "playing";
    room.gameContext = ctx;
    room.choiceBridge = bridge;
    room.match = match;


    // Run match asynchronously on the server event loop
    void match
      .start()
      .then(() => {
        if (this.rooms.has(room.id)) {
          room.status = "finished"; flush();
          this.callbacks.onStateBroadcast?.(room.id, projectAll());
          this.callbacks.onRoomFinished?.(room.id, this.toDetail(room));
        }
      })
      .catch(() => {
        if (this.rooms.has(room.id)) {
          // Surface a stopped match as interrupted, never as a normal win.
          room.status = "finished";
          room.match?.stop();
          ctx._status.phase = "gameOver";
          ctx._status.winner = "interrupted";
          ctx.nextSeq();
          this.callbacks.onStateBroadcast?.(room.id, projectAll());
          this.callbacks.onRoomFinished?.(room.id, this.toDetail(room));
        }
      });

    return { room: this.toDetail(room), statesByUser: projectAll() };
  }

  close(): void {
    for (const timer of this.offlineTimers.values()) clearTimeout(timer);
    this.offlineTimers.clear();
    for (const room of this.rooms.values()) room.match?.stop();
    this.rooms.clear();
    this.userRoomMap.clear();
  }

  getGameStateForUser(userId: string): ClientGameState | null {
    const room = this.getRoomForUser(userId);
    if (!room || !room.gameContext) return null;
    return projectClientGameState(room.gameContext, userId);
  }

  getPendingChoiceForUser(userId: string): ChoiceRequest | null {
    const room = this.getRoomForUser(userId);
    if (!room || !room.choiceBridge) return null;
    return room.choiceBridge.getPendingForPlayer(userId);
  }

  submitChoiceResponse(
    userId: string,
    response: ChoiceResponse
  ): { accepted: true } | { accepted: false; reason: string } {
    const room = this.getRoomForUser(userId);
    if (!room || !room.choiceBridge) {
      return { accepted: false, reason: "no active game in room" };
    }
    return room.choiceBridge.submitHumanResponse(userId, response);
  }
}
