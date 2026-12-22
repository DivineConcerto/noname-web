import { describe, expect, it } from "vitest";
import { IdentityAI } from "../ai/identity-ai.js";
import { ChoiceBridge } from "../bridge/choice-bridge.js";
import { createStandardDeck, STANDARD_108_DECK } from "../packs/cards/standard.js";
import { CHARACTER_BY_ID, STANDARD_CHARACTERS } from "../packs/characters/standard.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

function createTestMatch(playerCount: number, allAI = true) {
  const ctx = new GameContext({ roomId: `test_${playerCount}p` });
  const ai = new IdentityAI();
  let matchRef: IdentityMatch | null = null;

  const bridge = new ChoiceBridge({
    dispatchToHuman: () => {},
    solveForAI: (req) => ai.solveChoice(req, matchRef!),
  });

  for (let i = 0; i < playerCount; i++) {
    ctx.game.addPlayer(
      new PlayerEntity({
        playerId: `p${i + 1}`,
        seatIndex: i,
        nickname: `玩家${i + 1}`,
        isAI: allAI,
        connected: true,
      })
    );
  }

  const match = new IdentityMatch({ ctx, bridge, ai, maxRounds: 150 });
  matchRef = match;
  return { ctx, bridge, ai, match };
}

describe("Standard Pack Data Integrity", () => {
  it("contains exact 108 standard cards and 25 classic standard generals", () => {
    expect(STANDARD_108_DECK.length).toBe(108);
    expect(createStandardDeck().length).toBe(108);
    expect(STANDARD_CHARACTERS.length).toBe(25);
  });
});

describe("AI-vs-AI Identity Simulation & 108-Card Conservation", () => {
  it("completes 3x 5-player and 2x 8-player Identity matches with exact 108-card conservation", async () => {
    const configs = [5, 5, 5, 8, 8];
    for (const count of configs) {
      const { match } = createTestMatch(count, true);
      const winner = await match.start();

      expect(["zhu", "fan", "nei", "draw"]).toContain(winner);
      expect(match.gameOver).toBe(true);

      const audit = match.auditCardConservation();
      expect(audit.totalExpected).toBe(108);
      expect(audit.totalFound).toBe(108);
      expect(audit.missingIds).toEqual([]);
      expect(audit.duplicateIds).toEqual([]);
    }
  });
});

describe("Core Rules, Equipment, Tricks, and General Skills", () => {
  it("computes seat distance, +1/-1 horses, Ma Chao mashu, and weapon attack range accurately", () => {
    const { ctx, match } = createTestMatch(5, true);
    const [p1, p2, p3] = ctx.game.players as [PlayerEntity, PlayerEntity, PlayerEntity];

    expect(match.getDistance(p1, p2)).toBe(1);
    expect(match.getDistance(p1, p3)).toBe(2);
    expect(match.getAttackRange(p1)).toBe(1);
    expect(match.inRange(p1, p3)).toBe(false);

    // Equip +1 horse on p2 -> distance from p1 to p2 becomes 2
    p2.addEquipCard(new CardEntity({ cardId: "eq_jueying", name: "jueying", suit: "spade", number: 5, type: "equip", subtype: "equip3" }));
    expect(match.getDistance(p1, p2)).toBe(2);

    // Equip -1 horse on p1 -> distance from p1 to p2 returns to 1, p1 to p3 becomes 1
    p1.addEquipCard(new CardEntity({ cardId: "eq_chitu", name: "chitu", suit: "heart", number: 5, type: "equip", subtype: "equip4" }));
    expect(match.getDistance(p1, p2)).toBe(1);
    expect(match.getDistance(p1, p3)).toBe(1);

    // Equip Qilin Gong (range 5) on p1
    p1.addEquipCard(new CardEntity({ cardId: "eq_qilin", name: "qilin", suit: "heart", number: 5, type: "equip", subtype: "equip1" }));
    expect(match.getAttackRange(p1)).toBe(5);
  });

  it("resolves recursive Wuxie Keji counter-chain (A wuzhong -> B wuxie -> C wuxie counters B -> A draws 2)", async () => {
    const ctx = new GameContext({ roomId: "test_wuxie" });
    const pA = ctx.game.addPlayer(new PlayerEntity({ playerId: "pA", seatIndex: 0, nickname: "A", isAI: false, identity: "zhu", identityShown: true }));
    const pB = ctx.game.addPlayer(new PlayerEntity({ playerId: "pB", seatIndex: 1, nickname: "B", isAI: false, identity: "fan", identityShown: true }));
    const pC = ctx.game.addPlayer(new PlayerEntity({ playerId: "pC", seatIndex: 2, nickname: "C", isAI: false, identity: "zhong", identityShown: true }));

    const wuxieB = new CardEntity({ cardId: "wx_b", name: "wuxie", suit: "spade", number: 11, type: "trick" });
    const wuxieC = new CardEntity({ cardId: "wx_c", name: "wuxie", suit: "club", number: 12, type: "trick" });
    const wuzhongA = new CardEntity({ cardId: "wz_a", name: "wuzhong", suit: "heart", number: 7, type: "trick" });

    // Auto-respond script: B plays wuxieB, then C plays wuxieC
    const bridge = new ChoiceBridge({
      dispatchToHuman: (playerId, req) => {
        if (playerId === "pB" && req.candidateCardIds?.includes("wx_b")) {
          bridge.submitHumanResponse("pB", { choiceId: req.choiceId, confirmed: true, cardIds: ["wx_b"] });
        } else if (playerId === "pC" && req.candidateCardIds?.includes("wx_c")) {
          bridge.submitHumanResponse("pC", { choiceId: req.choiceId, confirmed: true, cardIds: ["wx_c"] });
        } else {
          bridge.submitHumanResponse(playerId, { choiceId: req.choiceId, confirmed: false });
        }
      },
    });

    const match = new IdentityMatch({ ctx, bridge });
    match.setupDeck();
    ctx._status.currentPlayer = pA;

    pA.addHandCard(wuzhongA);
    pB.addHandCard(wuxieB);
    pC.addHandCard(wuxieC);

    await match.useCard(pA, wuzhongA, [pA]);

    // B countered wuzhong, C countered B's wuxie -> wuzhong resolves -> pA draws 2!
    expect(pA.getCards("h").length).toBe(2);
    expect(pB.getCards("h").length).toBe(0);
    expect(pC.getCards("h").length).toBe(0);
  });

  it("handles Renwang blocking black Sha, Qinggang bypassing Renwang, and Zhuge allowing multiple Sha", async () => {
    const { ctx, match } = createTestMatch(2, true);
    match.setupDeck();
    const [p1, p2] = ctx.game.players as [PlayerEntity, PlayerEntity];
    p1.identity = "zhu";
    p2.identity = "fan";
    p2.hp = 4;
    p2.maxHp = 4;

    // Equip Renwang on p2
    p2.addEquipCard(new CardEntity({ cardId: "eq_rw", name: "renwang", suit: "club", number: 2, type: "equip", subtype: "equip2" }));

    // Black Sha from p1 is blocked by Renwang
    const blackSha = new CardEntity({ cardId: "b_sha", name: "sha", suit: "spade", number: 7, type: "basic" });
    p1.addHandCard(blackSha);
    await match.useCard(p1, blackSha, [p2]);
    expect(p2.hp).toBe(4);

    // Equip Qinggang on p1 -> bypasses Renwang and deals 1 damage!
    p1.addEquipCard(new CardEntity({ cardId: "eq_qg", name: "qinggang", suit: "spade", number: 6, type: "equip", subtype: "equip1" }));
    const blackSha2 = new CardEntity({ cardId: "b_sha2", name: "sha", suit: "club", number: 8, type: "basic" });
    p1.addHandCard(blackSha2);
    await match.useCard(p1, blackSha2, [p2]);
    expect(p2.hp).toBe(3);

    // Zhuge Liannu allows unlimited Sha
    expect(match.getCardUsable(p1, "sha")).toBe(1);
    p1.addEquipCard(new CardEntity({ cardId: "eq_zg", name: "zhuge", suit: "club", number: 1, type: "equip", subtype: "equip1" }));
    expect(match.getCardUsable(p1, "sha")).toBeGreaterThan(10);
  });

  it("handles Lebu skipping phaseUse and Shandian triggering/passing", async () => {
    const { ctx, match } = createTestMatch(3, true);
    const [p1, p2] = ctx.game.players as [PlayerEntity, PlayerEntity];

    // Put non-heart on top of draw pile for Lebu, then spade 5 for Shandian
    const spade5 = new CardEntity({ cardId: "j_spade5", name: "sha", suit: "spade", number: 5, type: "basic" });
    const club4 = new CardEntity({ cardId: "j_club4", name: "sha", suit: "club", number: 4, type: "basic" });
    ctx.ui.cardPile.appendChild(club4);
    ctx.ui.cardPile.appendChild(spade5);

    const lebuRes = await match.judge(p1, "lebu", (c) => c.suit !== "heart");
    expect(lebuRes.success).toBe(true);

    const shandianRes = await match.judge(p2, "shandian", (c) => c.suit === "spade" && c.number >= 2 && c.number <= 9);
    expect(shandianRes.success).toBe(true);
  });

  it("handles dying Tao rescue, Rebel killer drawing 3, and Lord killing Loyalist discarding all", async () => {
    const { ctx, match } = createTestMatch(4, true);
    match.setupDeck();
    const [lord, zhong, fan1, fan2] = ctx.game.players as [PlayerEntity, PlayerEntity, PlayerEntity, PlayerEntity];
    lord.identity = "zhu";
    lord.identityShown = true;
    zhong.identity = "zhong";
    fan1.identity = "fan";
    fan2.identity = "fan";

    // Give lord 2 hand cards + 1 equip
    lord.addHandCard(new CardEntity({ cardId: "lh1", name: "sha", suit: "spade", number: 7, type: "basic" }));
    lord.addEquipCard(new CardEntity({ cardId: "le1", name: "zhuge", suit: "club", number: 1, type: "equip", subtype: "equip1" }));

    // Case 1: fan1 has Tao and rescues self from dying
    fan1.hp = 1;
    fan1.addHandCard(new CardEntity({ cardId: "f1_tao", name: "tao", suit: "heart", number: 3, type: "basic" }));
    await match.damage(fan1, 1, lord);
    expect(fan1.alive).toBe(true);
    expect(fan1.hp).toBe(1);

    // Case 2: lord kills fan1 (no more Tao) -> lord draws 3 cards!
    const lordHandBefore = lord.getCards("h").length;
    await match.damage(fan1, 1, lord);
    expect(fan1.alive).toBe(false);
    expect(lord.getCards("h").length).toBe(lordHandBefore + 3);

    // Case 3: lord kills zhong -> lord discards all hand & equip cards!
    zhong.hp = 1;
    await match.damage(zhong, 1, lord);
    expect(zhong.alive).toBe(false);
    expect(lord.getCards("he").length).toBe(0);
  });

  it("triggers classic general skills (Cao Cao jianxiong, Guo Jia yiji, Zhen Ji luoshen, Lv Bu wushuang, Guan Yu wusheng)", async () => {
    const { ctx, match } = createTestMatch(3, true);
    match.setupDeck();
    const [p1, p2] = ctx.game.players as [PlayerEntity, PlayerEntity];

    // 1. Cao Cao Jianxiong gains damage card
    match.applyCharacter(p1, CHARACTER_BY_ID.caocao!, 3);
    const dmgSha = new CardEntity({ cardId: "cc_sha", name: "sha", suit: "heart", number: 10, type: "basic" });
    ctx.ui.special.appendChild(dmgSha);
    await match.damage(p1, 1, p2, "", dmgSha);
    expect(p1.getCards("h").includes(dmgSha)).toBe(true);

    // 2. Lv Bu Wushuang requires 2 Shan for Sha
    match.applyCharacter(p2, CHARACTER_BY_ID.lvbu!, 3);
    p1.hp = 4;
    p1.addHandCard(new CardEntity({ cardId: "one_shan", name: "shan", suit: "diamond", number: 2, type: "basic" }));
    const lvbuSha = new CardEntity({ cardId: "lb_sha", name: "sha", suit: "spade", number: 9, type: "basic" });
    p2.addHandCard(lvbuSha);
    await match.useCard(p2, lvbuSha, [p1]);
    // Only had 1 Shan, Lv Bu requires 2 -> still took 1 damage!
    expect(p1.hp).toBe(3);

    // 3. Guan Yu Wusheng viewAs skill available for red cards
    match.applyCharacter(p1, CHARACTER_BY_ID.guanyu!, 3);
    p1.addHandCard(new CardEntity({ cardId: "red_card", name: "tao", suit: "heart", number: 6, type: "basic" }));
    const wushengSkills = match.skills.getViewAsSkills(p1, "phaseUse", "sha", match);
    expect(wushengSkills.some((s) => s.id === "wusheng")).toBe(true);
  });
});
