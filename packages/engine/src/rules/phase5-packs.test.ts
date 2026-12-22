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
import { projectClientGameState } from "../projector/state-projector.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

const ALL_9_CHAR_PACKS = [
  "standard",
  "feng",
  "huo",
  "lin",
  "shan",
  "refresh",
  "shen",
  "yijiang",
  "sb",
];

function createRig(playerCount: number) {
  const ctx = new GameContext({ roomId: `p5_${playerCount}p` });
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
    characterPacks: ALL_9_CHAR_PACKS,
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

describe("Phase 5: 神将 (shen) + 一将成名 (yijiang) + 谋攻篇 (sb)", () => {
  it("validates integrity of all 9 character packs, unique IDs, valid kingdoms, and registered skills", () => {
    for (const p of ALL_9_CHAR_PACKS) expect(CHARACTER_PACKS[p]).toBeDefined();
    expect(CHARACTER_PACKS["shen"]!.length).toBe(12);
    expect(CHARACTER_PACKS["yijiang"]!.length).toBe(28);
    expect(CHARACTER_PACKS["sb"]!.length).toBe(16);

    const pool = buildCharacterPool(ALL_9_CHAR_PACKS);
    expect(pool.length).toBe(132);
    expect(ALL_CHARACTERS.length).toBeGreaterThanOrEqual(132);
    expect(new Set(pool.map((c) => c.id)).size).toBe(132);

    const validKingdoms = new Set(["wei", "shu", "wu", "qun", "shen", "jin"]);
    for (const c of pool) {
      expect(validKingdoms.has(c.group)).toBe(true);
      expect(c.skills.length).toBeGreaterThan(0);
      for (const sid of c.skills) {
        expect(ALL_SKILL_BY_ID[sid], `Missing skill ${sid} for ${c.id}`).toBeDefined();
      }
    }

    expect(ALL_SKILLS.length).toBeGreaterThanOrEqual(200);
    expect(buildDeck(["standard", "extra"]).length).toBe(161);
  });

  it("completes 3x 5-player and 2x 8-player AI-vs-AI simulations with 161 cards + all 9 character packs and exact 161-card conservation", async () => {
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

  it("shen_caocao: 归心 steals 1 card from every other player & flips, 飞影 adds +1 distance", async () => {
    const { match, players } = createRig(3);
    match.setupDeck();
    const [p0, p1, p2] = players as [PlayerEntity, PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["shen_caocao"]!, 3);
    expect(p0.group).toBe("shen");
    // Feiying: distance from p1 to p0 is base 1 + 1 = 2
    expect(match.getDistance(p1, p0)).toBe(2);

    p1.addHandCard(makeCard("c_p1", "sha", "spade", 7));
    p2.addHandCard(makeCard("c_p2", "shan", "heart", 2));
    const before = p0.getCards("h").length;
    await match.damage(p0, 1, p1);
    expect(p0.getCards("h").length).toBe(before + 2);
    expect(p0.turnedOver).toBe(true);
  });

  it("shen_lvbu: 狂暴 gains 暴怒 marks (projected to client state) and 神愤 sweeps all other players", async () => {
    const { ctx, match, players } = createRig(3);
    match.setupDeck();
    const [p0, p1, p2] = players as [PlayerEntity, PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["shen_lvbu"]!, 3);
    p1.hp = p1.maxHp = 4;
    p2.hp = p2.maxHp = 4;

    // Dealing 2 damage + taking 2 damage -> 4 baonu marks
    await match.damage(p1, 2, p0);
    await match.damage(p0, 2, p2);
    expect(p0.countMark("baonu")).toBe(4);

    // Verify marks are projected in PublicPlayerState
    const projected = projectClientGameState(ctx, p0.playerId);
    const p0State = projected.players.find((p) => p.playerId === p0.playerId)!;
    expect(p0State.marks?.baonu).toBe(4);

    // Activate 神愤
    const shenfen = match.skills.get("shenfen")!;
    expect(shenfen.canActivate!(match, p0)).toBe(true);
    p1.addHandCard(makeCard("p1_h", "sha", "club", 5));
    await shenfen.activate!(match, p0, [], []);
    expect(p0.countMark("baonu")).toBe(2); // 4 spent + 2 re-gained from 狂暴 on 2 targets damaged by 神愤
    expect(p0.turnedOver).toBe(true);
    expect(p1.hp).toBe(1); // 4 - 2 - 1
    expect(p2.hp).toBe(3); // 4 - 1
    expect(p1.getCards("h")).toHaveLength(0);
  });

  it("shen_zhouyu: 业炎 limited skill deals fire damage and cannot be activated twice", async () => {
    const { match, players } = createRig(3);
    match.setupDeck();
    const [p0, p1, p2] = players as [PlayerEntity, PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["shen_zhouyu"]!, 3);
    p1.hp = p1.maxHp = 4;
    p2.hp = p2.maxHp = 4;

    const yeyan = match.skills.get("yeyan")!;
    expect(yeyan.canActivate!(match, p0)).toBe(true);
    await yeyan.activate!(match, p0, [], []);
    expect(p0.usedLimitedSkills.has("yeyan")).toBe(true);
    expect(yeyan.canActivate!(match, p0)).toBe(false);
    expect(p1.hp + p2.hp).toBeLessThan(8);
  });

  it("zhangchunhua: 绝情 converts damage to loseHp (bypasses damageAfter) and 伤逝 draws up to lost HP", async () => {
    const { match, players } = createRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];

    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["zhangchunhua"]!, 2);
    match.applyCharacter(p1, ALL_CHARACTER_BY_ID["caocao"]!, 2);
    p1.hp = p1.maxHp = 4;

    // Jueqing turns p0's damage into loseHp so p1 loses 1 HP without triggering Jianxiong
    const sha = makeCard("s_zch", "sha", "spade", 9);
    p0.addHandCard(sha);
    await match.useCard(p0, sha, [p1], { unrespondable: true });
    expect(p1.hp).toBe(3);
    expect(p1.getCards("h")).toHaveLength(0);

    // Shangshi: p0 takes 2 damage (hp: 3 -> 1, lostHp = 2) with 0 hand -> draws 2 cards
    expect(p0.getCards("h")).toHaveLength(0);
    await match.damage(p0, 2, p1);
    expect(p0.hp).toBe(1);
    expect(p0.getCards("h").length).toBeGreaterThanOrEqual(2);
  });

  it("sb_xusheng (谋破军) and sb_huangzhong (谋烈弓) deal bonus damage and apply marks", async () => {
    const { match, players } = createRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];

    // 1. sb_xusheng (谋破军大宝): strips target hand, marks pojun, and deals +1 bonus damage (2 total)
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["sb_xusheng"]!, 2);
    p1.hp = p1.maxHp = 4;
    p0.addHandCard(makeCard("xs_1", "sha", "spade", 10));
    p0.addHandCard(makeCard("xs_2", "tao", "heart", 4));
    p1.addHandCard(makeCard("t_1", "shan", "diamond", 2));
    await match.useCard(p0, p0.getCards("h")[0]!, [p1], { unrespondable: true });
    expect(p1.countMark("pojun")).toBeGreaterThan(0);
    expect(p1.hp).toBe(2); // 1 base + 1 sb_pojun bonus!

    // 2. sb_huangzhong (谋烈弓): with >=2 suits in hand, sha is unrespondable & deals +1 damage!
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["sb_huangzhong"]!, 2);
    p1.hp = p1.maxHp = 4;
    const hzSha = makeCard("hz_sha", "sha", "spade", 8);
    p0.addHandCard(hzSha);
    p0.addHandCard(makeCard("hz_c1", "shan", "club", 6));
    p0.addHandCard(makeCard("hz_d1", "tao", "diamond", 12));
    p1.addHandCard(makeCard("p1_shan", "shan", "heart", 2)); // cannot respond because unrespondable!
    await match.useCard(p0, hzSha, [p1]);
    expect(p0.countMark("liegong")).toBeGreaterThan(0);
    expect(p1.hp).toBe(2); // 1 base + 1 sb_liegong bonus, unrespondable!
  });
});
