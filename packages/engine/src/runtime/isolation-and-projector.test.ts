import { describe, expect, it } from "vitest";
import { ChoiceBridge } from "../bridge/choice-bridge.js";
import { projectClientGameState } from "../projector/state-projector.js";
import { GameContext } from "./context.js";
import { CardEntity, PlayerEntity } from "./entities.js";

describe("Isolated GameContext, ChoiceBridge, and Fog-of-War Projector", () => {
  it("runs two concurrent rooms side-by-side with zero state leakage", async () => {
    const roomA = new GameContext({ roomId: "room_A" });
    const roomB = new GameContext({ roomId: "room_B" });

    roomA.ui.cardPile.appendChild(new CardEntity({ cardId: "a1", name: "sha", suit: "spade", number: 7 }));
    roomB.ui.cardPile.appendChild(new CardEntity({ cardId: "b1", name: "shan", suit: "diamond", number: 2 }));
    roomB.ui.cardPile.appendChild(new CardEntity({ cardId: "b2", name: "tao", suit: "heart", number: 3 }));

    const evtA = roomA.createEvent("drawA");
    evtA.setContent(async () => {
      const drawn = roomA.game.drawFromPile(1);
      roomA.lib.config.drawnIds = drawn.map((c) => c.cardId);
    });

    const evtB = roomB.createEvent("drawB");
    evtB.setContent(async () => {
      const drawn = roomB.game.drawFromPile(2);
      roomB.lib.config.drawnIds = drawn.map((c) => c.cardId);
    });

    await Promise.all([evtA.start(), evtB.start()]);

    expect(roomA.lib.config.drawnIds).toEqual(["a1"]);
    expect(roomB.lib.config.drawnIds).toEqual(["b1", "b2"]);
    expect(roomA.getDrawPileCards().length).toBe(0);
    expect(roomB.getDrawPileCards().length).toBe(0);
    expect(roomA.eventHistory.length).toBe(1);
    expect(roomB.eventHistory.length).toBe(1);
  });

  it("masks hidden hand cards and unrevealed identities in Fog-of-War projection", () => {
    const ctx = new GameContext({ roomId: "room_fow" });

    const p1 = ctx.game.addPlayer(
      new PlayerEntity({
        playerId: "u1",
        seatIndex: 0,
        nickname: "主公玩家",
        isAI: false,
        identity: "zhu",
        identityShown: true,
      })
    );
    const p2 = ctx.game.addPlayer(
      new PlayerEntity({
        playerId: "u2",
        seatIndex: 1,
        nickname: "反贼玩家",
        isAI: false,
        identity: "fan",
        identityShown: false,
      })
    );
    const p3 = ctx.game.addPlayer(
      new PlayerEntity({
        playerId: "ai1",
        seatIndex: 2,
        nickname: "人机·曹操",
        isAI: true,
        identity: "zhong",
        identityShown: false,
      })
    );

    p1.addHandCard(new CardEntity({ cardId: "c_p1", name: "tao", suit: "heart", number: 6 }));
    p2.addHandCard(new CardEntity({ cardId: "c_p2", name: "sha", suit: "spade", number: 10 }));
    p3.addHandCard(new CardEntity({ cardId: "c_p3", name: "shan", suit: "diamond", number: 5 }));

    const viewP1 = projectClientGameState(ctx, "u1");
    expect(viewP1.myIdentity).toBe("zhu");
    expect(viewP1.myHand.map((c) => c.cardId)).toEqual(["c_p1"]);
    expect(viewP1.players.find((p) => p.playerId === "u2")?.identity).toBe("unknown");
    expect(viewP1.players.find((p) => p.playerId === "ai1")?.identity).toBe("unknown");
    expect(viewP1.players.find((p) => p.playerId === "u2")?.handCount).toBe(1);

    const viewP2 = projectClientGameState(ctx, "u2");
    expect(viewP2.myIdentity).toBe("fan");
    expect(viewP2.myHand.map((c) => c.cardId)).toEqual(["c_p2"]);
    // Lord (zhu) is always public, but AI zhong is still hidden
    expect(viewP2.players.find((p) => p.playerId === "u1")?.identity).toBe("zhu");
    expect(viewP2.players.find((p) => p.playerId === "u2")?.identity).toBe("fan");
    expect(viewP2.players.find((p) => p.playerId === "ai1")?.identity).toBe("unknown");

    // Spectator sees no hands and no unrevealed identities
    const viewSpec = projectClientGameState(ctx, null);
    expect(viewSpec.myHand).toEqual([]);
    expect(viewSpec.myIdentity).toBeNull();
    expect(viewSpec.players.find((p) => p.playerId === "u2")?.identity).toBe("unknown");
  });

  it("validates human choice responses and routes AI choices automatically", async () => {
    let sentChoiceId = "";
    const bridge = new ChoiceBridge({
      dispatchToHuman: (_playerId, req) => {
        sentChoiceId = req.choiceId;
      },
    });

    // AI seat resolves immediately
    const aiRes = await bridge.requestChoice(
      {
        roomId: "r1",
        playerId: "ai1",
        kind: "chooseCard",
        prompt: "请选择一张牌",
        forced: true,
        candidateCardIds: ["c1", "c2"],
        selectCardRange: [1, 1],
      },
      true
    );
    expect(aiRes.confirmed).toBe(true);
    expect(aiRes.cardIds).toEqual(["c1"]);

    // Human seat validates candidates
    const humanPromise = bridge.requestChoice(
      {
        roomId: "r1",
        playerId: "u1",
        kind: "chooseCard",
        prompt: "请弃置一张牌",
        forced: true,
        candidateCardIds: ["c1", "c2"],
        selectCardRange: [1, 1],
      },
      false
    );

    const bad = bridge.submitHumanResponse("u1", {
      choiceId: sentChoiceId,
      confirmed: true,
      cardIds: ["illegal_card"],
    });
    expect(bad.accepted).toBe(false);

    const cancelForced = bridge.submitHumanResponse("u1", {
      choiceId: sentChoiceId,
      confirmed: false,
    });
    expect(cancelForced.accepted).toBe(false);

    const good = bridge.submitHumanResponse("u1", {
      choiceId: sentChoiceId,
      confirmed: true,
      cardIds: ["c2"],
    });
    expect(good.accepted).toBe(true);

    const humanRes = await humanPromise;
    expect(humanRes.cardIds).toEqual(["c2"]);
  });
});
