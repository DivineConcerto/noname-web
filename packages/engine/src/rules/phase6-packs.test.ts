import { describe, expect, it } from "vitest";
import { IdentityAI } from "../ai/identity-ai.js";
import { ChoiceBridge } from "../bridge/choice-bridge.js";
import {
  ALL_CHARACTER_BY_ID,
  ALL_CHARACTERS,
  ALL_SKILL_BY_ID,
  ALL_SKILLS,
  buildCharacterPool,
  buildDeck,
  CHARACTER_PACKS,
} from "../packs/index.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

const ALL_12_CHAR_PACKS = [
  "standard",
  "feng",
  "huo",
  "lin",
  "shan",
  "refresh",
  "shen",
  "yijiang",
  "sb",
  "sp",
  "mobile",
  "old",
];

function createRig(playerCount: number) {
  const ctx = new GameContext({ roomId: `p6_${playerCount}p` });
  const ai = new IdentityAI();
  let matchRef: IdentityMatch | null = null;
  const bridge = new ChoiceBridge({
    dispatchToHuman: () => {},
    solveForAI: (req) => ai.solveChoice(req, matchRef!),
  });
  for (let i = 0; i < playerCount; i++) {
    ctx.game.addPlayer(
      new PlayerEntity({
        playerId: `p${i}`,
        seatIndex: i,
        nickname: `玩家${i}`,
        isAI: true,
        identity: i === 0 ? "zhu" : "fan",
        identityShown: true,
      })
    );
  }
  const match = new IdentityMatch({
    ctx,
    bridge,
    ai,
    cardPacks: ["standard", "extra"],
    characterPacks: ALL_12_CHAR_PACKS,
    maxRounds: 150,
  });
  matchRef = match;
  return { ctx, ai, bridge, match, players: ctx.game.players };
}

function makeCard(
  id: string,
  name: string,
  suit: "spade" | "heart" | "club" | "diamond",
  number: number,
  type: "basic" | "trick" | "delay" | "equip" = "basic",
  subtype?: "equip1" | "equip2" | "equip3" | "equip4"
): CardEntity {
  return new CardEntity({ cardId: id, name, suit, number, type, subtype });
}

describe("Phase 6: SP (sp) + Mobile (mobile) + Shiji/Old (old) Character Packs", () => {
  it("validates integrity of all 12 character packs (0 duplicate chars, 0 duplicate skills, all skills registered)", () => {
    for (const pid of ALL_12_CHAR_PACKS) expect(CHARACTER_PACKS[pid]).toBeDefined();
    expect(CHARACTER_PACKS["sp"]!.length).toBe(24);
    expect(CHARACTER_PACKS["mobile"]!.length).toBe(20);
    expect(CHARACTER_PACKS["old"]!.length).toBe(16);

    const pool = buildCharacterPool(ALL_12_CHAR_PACKS);
    expect(pool.length).toBe(192);
    expect(ALL_CHARACTERS.length).toBeGreaterThanOrEqual(192);
    expect(new Set(ALL_CHARACTERS.map((c) => c.id)).size).toBe(ALL_CHARACTERS.length);

    // Zero duplicate skill IDs across ALL_SKILLS
    expect(new Set(ALL_SKILLS.map((s) => s.id)).size).toBe(ALL_SKILLS.length);
    expect(ALL_SKILLS.length).toBeGreaterThanOrEqual(340);

    // Every character's skills must exist in ALL_SKILL_BY_ID
    for (const c of ALL_CHARACTERS) {
      expect(c.skills.length).toBeGreaterThan(0);
      for (const sid of c.skills) {
        expect(ALL_SKILL_BY_ID[sid], `Missing skill ${sid} for ${c.id}`).toBeDefined();
      }
    }
    expect(buildDeck(["standard", "extra"]).length).toBe(161);
  });

  it("completes 3x 5-player and 2x 8-player AI-vs-AI simulations with 161 cards + all 12 character packs and exact 161-card conservation", async () => {
    const configs = [5, 5, 5, 8, 8];
    for (const count of configs) {
      const { match } = createRig(count);
      const winner = await match.start();
      expect(match.gameOver).toBe(true);
      expect(winner).toBeTruthy();

      const audit = match.auditCardConservation();
      expect(audit.totalExpected).toBe(161);
      expect(audit.totalFound).toBe(161);
      expect(audit.missingIds).toEqual([]);
      expect(audit.duplicateIds).toEqual([]);
    }
  }, 30000);

  it("xuyou (成略/恃才) toggles yin/yang and draws 1 on first card of each type per turn", async () => {
    const { match, players } = createRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["xuyou"]!, 2);
    p0.addHandCard(makeCard("xy_1", "sha", "spade", 7, "basic"));
    p0.addHandCard(makeCard("xy_2", "wuzhong", "heart", 8, "trick"));

    // Activate 成略 (yang -> flips to yin mark)
    const chenglve = match.skills.get("chenglve")!;
    await chenglve.activate!(match, p0, [], []);
    expect(p0.countMark("chenglve_yin")).toBe(1);

    // 恃才: first basic card used draws 1
    const sha = makeCard("xy_sha", "sha", "club", 9, "basic");
    p0.addHandCard(sha);
    const handBefore = p0.getCards("h").length;
    await match.useCard(p0, sha, [p1], { unrespondable: true });
    // -1 sha used + 1 drawn by 恃才 = same hand count
    expect(p0.getCards("h").length).toBe(handBefore);
  });

  it("liuzan (奋音) draws 1 when alternating red/black cards in phaseUse", async () => {
    const { ctx, match, players } = createRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["liuzan"]!, 2);
    ctx._status.currentPlayer = p0;

    const cRed = makeCard("lz_r", "wuzhong", "heart", 7, "trick");
    const cBlk = makeCard("lz_b", "sha", "spade", 8, "basic");
    p0.addHandCard(cRed);
    p0.addHandCard(cBlk);

    await match.useCard(p0, cRed, [p0]); // red (first) -> draws 2 from wuzhong
    const afterFirst = p0.getCards("h").length;
    await match.useCard(p0, cBlk, [p1], { unrespondable: true }); // black (diff color!) -> -1 sha + 1 fenyin
    expect(p0.getCards("h").length).toBe(afterFirst);
  });

  it("luotong (勤政) gains marks on every card used and draws 1 every 3rd card", async () => {
    const { match, players } = createRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["luotong"]!, 2);
    for (let i = 1; i <= 3; i++) {
      const c = makeCard(`lt_${i}`, "sha", "spade", i + 2, "basic");
      p0.addHandCard(c);
      const before = p0.getCards("h").length;
      await match.useCard(p0, c, [p1], { unrespondable: true, ignoreUsableLimit: true });
      if (i === 3) {
        expect(p0.countMark("qinzheng")).toBe(3);
        expect(p0.getCards("h").length).toBe(before); // -1 + 1 qinzheng draw!
      }
    }
  });

  it("quyi (伏骑/骄恣), xizhicai (先辅), maliang (自书/应援), and duyu (武库/三陈)", async () => {
    const { ctx, match, players } = createRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];

    // 1. Qu Yi: 伏骑 (distance 1 sha unrespondable) + 骄恣 (unique most hand -> +1 damage = 2!)
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["quyi"]!, 2);
    p1.hp = p1.maxHp = 4;
    const qSha = makeCard("qy_sha", "sha", "spade", 10, "basic");
    p0.addHandCard(qSha);
    p0.addHandCard(makeCard("qy_2", "tao", "heart", 4, "basic"));
    p0.addHandCard(makeCard("qy_3", "tao", "heart", 6, "basic"));
    p1.addHandCard(makeCard("p1_sh", "shan", "diamond", 2, "basic")); // cannot dodge due to 伏骑!
    await match.useCard(p0, qSha, [p1]);
    expect(p1.hp).toBe(2); // 1 base + 1 骄恣, unrespondable via 伏骑!

    // 2. Xi Zhicai (先辅): taking damage draws 1
    match.applyCharacter(p1, ALL_CHARACTER_BY_ID["xizhicai"]!, 2);
    const xzcBefore = p1.getCards("h").length;
    await match.damage(p1, 1, p0);
    expect(p1.getCards("h").length).toBeGreaterThanOrEqual(xzcBefore + 1);

    // 3. Ma Liang (自书/应援): using a card in own turn can trigger 应援; phaseDraw draws +1
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["maliang"]!, 2);
    ctx._status.currentPlayer = p0;
    expect(match.skills.get("zishu")).toBeDefined();
    expect(match.skills.get("yingyuan")).toBeDefined();

    // 4. Du Yu (武库/三陈): 3 equips used anywhere -> 3 武库 marks -> phaseJieshu awakens 三陈 (+1 maxHp, draw 3)
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["duyu"]!, 2);
    const baseMaxHp = p0.maxHp;
    for (let i = 1; i <= 3; i++) {
      const eq = makeCard(`dy_eq_${i}`, "qinggang", "spade", 6, "equip", "equip1");
      p1.addHandCard(eq);
      await match.useCard(p1, eq, [p1]);
    }
    expect(p0.countMark("wuku")).toBe(3);
    // Run phaseJieshuBegin trigger for 三陈
    const endEvt = ctx.createEvent("phaseJieshu", false);
    endEvt.player = p0;
    const dyHandBefore = p0.getCards("h").length;
    await match.skills.runTriggers("phaseJieshuBegin", endEvt, match);
    expect(p0.awakenedSkills.has("sanchen")).toBe(true);
    expect(p0.maxHp).toBe(baseMaxHp + 1);
    expect(p0.getCards("h").length).toBe(dyHandBefore + 3);
  });
});
