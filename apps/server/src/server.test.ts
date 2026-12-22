import { afterEach, describe, expect, it, vi } from "vitest";
import { RoomManager } from "./room-manager.js";
import { getAuthSecret } from "./auth.js";
import { createServer, type ServerBundle } from "./app.js";

describe("Server Auth, Room Lifecycle, and Asset Security", () => {
  let bundle: ServerBundle | null = null;

  afterEach(async () => {
    if (bundle) {
      await bundle.app.close();
      bundle = null;
    }
  });

  it("keeps all-offline rooms for reconnect, then expires a genuinely abandoned room",async()=>{
    vi.useFakeTimers();
    const expired=vi.fn();const rm=new RoomManager({offlineGraceMs:1000,onRoomExpired:expired});
    try {
      const u={id:"a",username:"host",nickname:"测试",createdAt:0};
      const room=rm.createRoom(u,{name:"重连",mode:"identity",maxPlayers:2,autoFillAI:true,enabledPacks:["standard"]});
      rm.setConnected(u.id,false);await vi.advanceTimersByTimeAsync(800);rm.setConnected(u.id,true);
      await vi.advanceTimersByTimeAsync(600);expect(rm.getRoomForUser(u.id)?.id).toBe(room.id);
      rm.setConnected(u.id,false);await vi.advanceTimersByTimeAsync(1001);
      expect(rm.getRoomForUser(u.id)).toBeUndefined();expect(expired).toHaveBeenCalledWith(room.id);
    } finally {rm.close();vi.useRealTimers();}
  });

  it("requires an explicit production signing key and accepts local development mode",()=>{
    expect(()=>getAuthSecret(undefined,true)).toThrow(/JWT_SECRET/);
    expect(()=>getAuthSecret("short",true)).toThrow(/32 bytes/);
    expect(getAuthSecret(undefined,false)).toBeTruthy();
    expect(getAuthSecret("s".repeat(32),true)).toHaveLength(32);
  });

  it("rejects unavailable modes atomically and releases the room after its last human leaves",async()=>{
    bundle = await createServer({dbPath:":memory:"});
    const u = (await bundle.authService.register({username:"owner",password:"testpassword",nickname:"房主"})).user;
    const rm = bundle.roomManager;
    const room=rm.createRoom(u,{name:"原房间",mode:"identity",maxPlayers:2,autoFillAI:true,enabledPacks:["standard"]});
    expect(()=>rm.updateConfig(u.id,{name:"不应生效",mode:"guozhan"})).toThrow();
    expect(()=>rm.updateConfig(u.id,{name:"不应生效",characterPacks:["unknown-pack"]})).toThrow();
    expect(()=>rm.updateConfig(u.id,{name:"不应生效",cardPacks:[]})).toThrow();
    expect(rm.getRoomForUser(u.id)?.config.name).toBe("原房间");
    rm.startGame(u.id); expect(rm.getRoomForUser(u.id)?.status).toBe("playing");
    expect(rm.leaveRoom(u.id)).toMatchObject({deleted:true,roomId:room.id});
    expect(rm.listRooms()).toHaveLength(0);
  });

  it("handles register, duplicate check, login, wrong password, and /api/auth/me", async () => {
    bundle = await createServer({ dbPath: ":memory:", authSecret: "test-secret" });

    const regRes = await bundle.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { username: "player1", password: "password123", nickname: "刘备" },
    });
    expect(regRes.statusCode).toBe(201);
    const regBody = regRes.json() as { token: string; user: { id: string; username: string; nickname: string } };
    expect(regBody.token).toBeTruthy();
    expect(regBody.user.nickname).toBe("刘备");

    // Duplicate username
    const dupRes = await bundle.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { username: "player1", password: "password123", nickname: "重名" },
    });
    expect(dupRes.statusCode).toBe(409);

    // Wrong password
    const badLogin = await bundle.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "player1", password: "wrongpassword" },
    });
    expect(badLogin.statusCode).toBe(401);

    // Correct login
    const okLogin = await bundle.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "player1", password: "password123" },
    });
    expect(okLogin.statusCode).toBe(200);
    const loginBody = okLogin.json() as { token: string };

    // Token verification via /api/auth/me
    const meRes = await bundle.app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.username).toBe("player1");
  });

  it("returns 201 and 409 for simultaneous registration of the same username",async()=>{
    bundle=await createServer({dbPath:":memory:",authSecret:"test"});
    const request=()=>bundle!.app.inject({method:"POST",url:"/api/auth/register",payload:{username:"doubleclick",password:"samplepassword",nickname:"新用户"}});
    const responses=await Promise.all([request(),request()]);expect(responses.map(r=>r.statusCode).sort()).toEqual([201,409]);
  });

  it("manages room creation, join, AI backfill on start, and fog-of-war initial state", async () => {
    bundle = await createServer({ dbPath: ":memory:", authSecret: "test-secret" });

    const u1 = (await bundle.authService.register({ username: "host1", password: "password123", nickname: "房主" })).user;
    const u2 = (await bundle.authService.register({ username: "guest1", password: "password123", nickname: "好友" })).user;

    const created = bundle.roomManager.createRoom(u1, {
      name: "五人身份局",
      mode: "identity",
      maxPlayers: 5,
      autoFillAI: true,
      enabledPacks: ["standard", "extra"],
    });
    expect(created.seats.length).toBe(5);

    const joined = bundle.roomManager.joinRoom(u2, created.id);
    expect(joined.seats.filter((s) => s.kind === "human").length).toBe(2);

    // Guest must be ready before start
    expect(() => bundle!.roomManager.startGame(u1.id)).toThrowError(/尚未准备/);

    bundle.roomManager.setReady(u2.id, true);
    const started = bundle.roomManager.startGame(u1.id);

    expect(started.room.status).toBe("playing");
    expect(started.room.seats.filter((s) => s.kind === "human").length).toBe(2);
    expect(started.room.seats.filter((s) => s.kind === "ai").length).toBe(3);

    const stateU1 = started.statesByUser.get(u1.id);
    const stateU2 = started.statesByUser.get(u2.id);
    expect(stateU1?.players.length).toBe(5);
    expect(stateU1?.myIdentity).toBe(bundle.roomManager.getGameStateForUser(u1.id)?.myIdentity);
    expect(stateU2?.myIdentity).toBe(bundle.roomManager.getGameStateForUser(u2.id)?.myIdentity);
    expect(stateU1?.players.filter((p) => p.identity === "zhu")).toHaveLength(1);
    expect(stateU1?.players.find((p) => p.playerId === u2.id)?.identity)
      .toBe(stateU2?.myIdentity === "zhu" ? "zhu" : "unknown");
  });

  it("blocks path traversal on /assets/* routes and serves real reference assets", async () => {
    bundle = await createServer({ dbPath: ":memory:", authSecret: "test-secret" });

    const traversal = await bundle.app.inject({
      method: "GET",
      url: "/assets/core/..%2F..%2F..%2Fetc/passwd",
    });
    expect(traversal.statusCode).toBe(403);

    const realAsset = await bundle.app.inject({
      method: "GET",
      url: "/assets/beautify/image/character/caocao.jpg",
    });
    expect(realAsset.statusCode).toBe(200);
    expect(realAsset.headers["cache-control"]).toContain("max-age=86400");
  });

  it("serves verified Ten-Year-UI card, portrait, audio assets and built SPA index.html at /", async () => {
    bundle = await createServer({ dbPath: ":memory:", authSecret: "test-secret" });

    const [cardRes, portraitRes, audioRes, fontRes, spaRes] = await Promise.all([
      bundle.app.inject({ method: "GET", url: "/assets/beautify/image/card/sha.png" }),
      bundle.app.inject({ method: "GET", url: "/assets/beautify/image/character/caocao.jpg" }),
      bundle.app.inject({ method: "GET", url: "/assets/beautify/audio/card/male/sha.mp3" }),
      bundle.app.inject({ method: "GET", url: "/assets/beautify/font/yuanli.ttf" }),
      bundle.app.inject({ method: "GET", url: "/" }),
    ]);

    expect(cardRes.statusCode).toBe(200);
    expect(cardRes.headers["content-type"]).toBe("image/png");
    const unchanged=await bundle.app.inject({method:"GET",url:"/assets/beautify/image/card/sha.png",
      headers:{"If-None-Match":String(cardRes.headers.etag)}});
    expect(unchanged.statusCode).toBe(304); expect(unchanged.rawPayload).toHaveLength(0);
    expect(cardRes.headers["cache-control"]).toContain("max-age=86400");

    expect(portraitRes.statusCode).toBe(200);
    expect(portraitRes.headers["content-type"]).toBe("image/jpeg");

    expect(audioRes.statusCode).toBe(200);
    expect(audioRes.headers["content-type"]).toBe("audio/mpeg");

    expect(fontRes.statusCode).toBe(200);
    expect(fontRes.headers["content-type"]).toBe("font/ttf");

    expect(spaRes.statusCode).toBe(200);
    expect(spaRes.headers["content-type"]).toContain("text/html");
    expect(spaRes.body).toContain("无名杀");
  });
});
