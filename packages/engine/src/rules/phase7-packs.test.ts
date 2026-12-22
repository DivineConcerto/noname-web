import { describe, expect, it } from "vitest";
import { IdentityAI } from "../ai/identity-ai.js";
import { ChoiceBridge } from "../bridge/choice-bridge.js";
import {
  ALL_CHARACTERS,
  ALL_SKILL_BY_ID,
  ALL_SKILLS,
  buildDeck,
  CHARACTER_PACKS,
  CLAN_CHARACTERS,
  JSRG_CHARACTERS,
  TW_CHARACTERS,
  XINGHUO_CHARACTERS,
  YINGBIAN_40_DECK,
} from "../packs/index.js";
import { GameContext } from "../runtime/context.js";
import { PlayerEntity } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

function createPhase7Rig(playerCount: number) {
  const ctx = new GameContext({ roomId: `p7_${playerCount}p` });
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
    characterPacks: ["clan", "tw", "jsrg", "xinghuo"],
    maxRounds: 80,
  });
  matchRef = match;
  return { ctx, ai, bridge, match };
}

describe("Phase 7: Yingbian Card Pack + Clan/TW/JSRG/Xinghuo Character Packs", () => {
  it("registers 272 unique generals across 16 packs, 503 registered skills, and 201 total cards", () => {
    expect(CLAN_CHARACTERS.length).toBe(20);
    expect(TW_CHARACTERS.length).toBe(20);
    expect(JSRG_CHARACTERS.length).toBe(20);
    expect(XINGHUO_CHARACTERS.length).toBe(20);
    expect(Object.keys(CHARACTER_PACKS).length).toBe(16);
    expect(ALL_CHARACTERS.length).toBe(272);

    const charIds = new Set(ALL_CHARACTERS.map((c) => c.id));
    expect(charIds.size).toBe(ALL_CHARACTERS.length);

    const skillIds = new Set(ALL_SKILLS.map((s) => s.id));
    expect(skillIds.size).toBe(ALL_SKILLS.length);
    expect(ALL_SKILLS.length).toBeGreaterThanOrEqual(500);

    for (const c of ALL_CHARACTERS) {
      for (const sid of c.skills) {
        expect(ALL_SKILL_BY_ID[sid], `Missing skill ${sid} for ${c.id}`).toBeDefined();
      }
    }

    expect(YINGBIAN_40_DECK.length).toBe(40);
    const fullDeck = buildDeck(["standard", "extra", "yingbian"]);
    expect(fullDeck.length).toBe(201);
    expect(fullDeck.filter((c) => c.name === "sha" && c.nature === "ice").length).toBe(5);
    expect(fullDeck.filter((c) => c.name === "dongzhuxianji").length).toBe(4);
    expect(fullDeck.filter((c) => c.name === "heiguangkai").length).toBe(2);
    expect(fullDeck.filter((c) => c.name === "du").length).toBe(5);
  });

  it("runs 2x 8-player AI stress matches with yingbian (201 cards) + clan/tw/jsrg/xinghuo packs with 0 errors and 100% card conservation", async () => {
    for (let run = 0; run < 2; run++) {
      const { match } = createPhase7Rig(8);
      const winner = await match.start();
      expect(match.gameOver).toBe(true);
      expect(winner).toBeTruthy();

      const audit = match.auditCardConservation();
      expect(audit.totalExpected).toBe(201);
      expect(audit.totalFound).toBe(201);
      expect(audit.missingIds).toEqual([]);
      expect(audit.duplicateIds).toEqual([]);
    }
  }, 30000);
});
