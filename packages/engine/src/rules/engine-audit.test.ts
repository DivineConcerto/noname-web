import { describe, expect, it } from "vitest";
import { IdentityAI } from "../ai/identity-ai.js";
import { ChoiceBridge, defaultFallbackChoice, validateChoiceResponse } from "../bridge/choice-bridge.js";
import {
  ALL_CHARACTERS,
  ALL_SKILL_BY_ID,
  ALL_SKILLS,
  CHARACTER_PACKS,
} from "../packs/index.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

const EMITTED_TRIGGER_NAMES = new Set([
  "phaseZhunbeiBefore", "phaseZhunbeiBegin", "phaseZhunbeiEnd", "phaseZhunbeiAfter",
  "phaseJudgeBefore", "phaseJudgeBegin", "phaseJudgeEnd", "phaseJudgeAfter",
  "phaseDrawBefore", "phaseDrawBegin", "phaseDrawEnd", "phaseDrawAfter",
  "phaseUseBefore", "phaseUseBegin", "phaseUseEnd", "phaseUseAfter",
  "phaseDiscardBefore", "phaseDiscardBegin", "phaseDiscardEnd", "phaseDiscardAfter",
  "phaseJieshuBefore", "phaseJieshuBegin", "phaseJieshuEnd", "phaseJieshuAfter",
  "useCard", "respond", "useCardTargets", "useCardToTargeted", "shaTarget", "shaBegin", "shaBefore", "shaMiss",
  "damageBefore", "damageAfter", "loseHpAfter", "recoverBefore",
  "dyingBefore", "dyingSelfBefore", "dieBefore", "dieCleanup", "maxHpAfter", "turnOverAfter", "linkAfter", "judgeRetrial", "judgeAfter",
  "useShan", "loseHandAfter", "loseEquipAfter",
]);

const SUPPORTED_MOD_KEYS = new Set([
  "attackRange",
  "cardSuit",
  "extraShaTarget",
  "cardUsable",
  "globalFrom",
  "globalTo",
  "maxHandcard",
  "targetEnabled",
  "targetInRange",
]);

const ALL_16_CHAR_PACKS = Object.keys(CHARACTER_PACKS);

function createFullRig(playerCount: number, tag: string) {
  const ctx = new GameContext({ roomId: `audit_${tag}_${playerCount}p` });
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
        nickname: `AI_${i}`,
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
    cardPacks: ["standard", "extra", "yingbian"],
    characterPacks: ALL_16_CHAR_PACKS,
    maxRounds: 120,
  });
  matchRef = match;
  return { ctx, ai, bridge, match };
}

describe("Engine Integrity & Identity Mode Stress Audit", () => {
  it("verifies 100% of trigger names, mod keys, character skills, and equip flags across all 272 generals & 501 skills", () => {
    const deadTriggers: string[] = [];
    const unsupportedMods: string[] = [];
    const badEquips: string[] = [];

    for (const s of ALL_SKILLS) {
      if (s.trigger) {
        for (const scope of ["player", "source", "target", "global"] as const) {
          const val = s.trigger[scope];
          if (!val) continue;
          const arr = Array.isArray(val) ? val : [val];
          for (const name of arr) {
            if (!EMITTED_TRIGGER_NAMES.has(name)) {
              deadTriggers.push(`${s.id}:${scope}.${name}`);
            }
          }
        }
      }
      if (s.mod) {
        for (const k of Object.keys(s.mod)) {
          if (!SUPPORTED_MOD_KEYS.has(k)) {
            unsupportedMods.push(`${s.id}:${k}`);
          }
        }
      }
      if (s.id.startsWith("equip_")) {
        if (!s.equipSkill || !s.equipSubtype) {
          badEquips.push(s.id);
        }
      }
    }

    expect(deadTriggers).toEqual([]);
    expect(unsupportedMods).toEqual([]);
    expect(badEquips).toEqual([]);

    for (const c of ALL_CHARACTERS) {
      for (const sid of c.skills) {
        expect(ALL_SKILL_BY_ID[sid], `Missing skill ${sid} for ${c.id}`).toBeDefined();
      }
    }
  });

  it("verifies ChoiceBridge human validation, rejection of illegal payloads, and forced fallback", () => {
    const req = {
      choiceId: "c_test_1",
      roomId: "r1",
      playerId: "p0",
      kind: "chooseCard" as const,
      prompt: "请选择1张牌",
      forced: true,
      selectCardRange: [1, 1] as [number, number],
      candidateCardIds: ["card_a", "card_b"],
      timeoutMs: 15000, deadlineAt: Date.now() + 15000,
    };

    // Valid response
    expect(validateChoiceResponse(req, { choiceId: "c_test_1", confirmed: true, cardIds: ["card_a"] }).valid).toBe(true);
    // Reject cancel on forced choice
    expect(validateChoiceResponse(req, { choiceId: "c_test_1", confirmed: false }).valid).toBe(false);
    // Reject illegal cardId
    expect(validateChoiceResponse(req, { choiceId: "c_test_1", confirmed: true, cardIds: ["card_hacked"] }).valid).toBe(false);
    // Timeout/disconnect fallback produces a valid response
    const fb = defaultFallbackChoice(req);
    expect(validateChoiceResponse(req, fb).valid).toBe(true);
  });

  it("verifies yingbian equip_yinfengyi (+1 trick damage) and equip5 treasure slot equipping", async () => {
    const { match, ctx } = createFullRig(2, "equip_check");
    match.setupDeck();
    const [p0, p1] = ctx.game.players as [PlayerEntity, PlayerEntity];
    p0.hp = 4; p0.maxHp = 4;
    p1.hp = 4; p1.maxHp = 4;

    // Equip 引蜂衣 (equip2) and 铜雀 (equip5)
    const yf = new CardEntity({ cardId: "t_yf", name: "yinfengyi", suit: "club", number: 12, type: "equip", subtype: "equip2" });
    const tq = new CardEntity({ cardId: "t_tq", name: "tongque", suit: "spade", number: 5, type: "equip", subtype: "equip5" });
    p1.addEquipCard(yf);
    p0.addEquipCard(tq);

    expect(match.hasSkill(p1, "equip_yinfengyi")).toBe(true);
    expect(match.hasSkill(p0, "equip_tongque")).toBe(true);

    // Trick damage against p1 with 引蜂衣 should deal 1 + 1 = 2 damage
    const trick = new CardEntity({ cardId: "t_nm", name: "nanman", suit: "spade", number: 7, type: "trick" });
    await match.damage(p1, 1, p0, "", trick);
    expect(p1.hp).toBe(2);
  });

  it("completes 20 randomized full Identity matches across 2p/4p/5p/6p/8p with 201 cards & 272 generals (0 errors, 201/201 card conservation)", async () => {
    const counts = [2, 2, 2, 2, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 8, 8, 8, 8];
    let finishedWithWinner = 0;

    for (let i = 0; i < counts.length; i++) {
      const n = counts[i]!;
      const { match } = createFullRig(n, `m${i}`);
      const winner = await match.start();
      expect(match.gameOver).toBe(true);
      if (winner) finishedWithWinner++;

      const audit = match.auditCardConservation();
      expect(audit.totalExpected).toBe(201);
      expect(audit.totalFound).toBe(201);
      expect(audit.missingIds).toEqual([]);
      expect(audit.duplicateIds).toEqual([]);
    }

    expect(finishedWithWinner).toBe(counts.length);
  }, 60000);
});
