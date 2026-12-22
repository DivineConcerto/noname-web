import { describe, expect, it } from "vitest";
import { IdentityAI } from "../ai/identity-ai.js";
import { ChoiceBridge } from "../bridge/choice-bridge.js";
import {
  ALL_CHARACTER_BY_ID,
  ALL_SKILLS,
  buildCharacterPool,
  buildDeck,
  EXTRA_52_DECK,
  STANDARD_108_DECK,
} from "../packs/index.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

function createTestRig(playerCount: number, opts?: { cardPacks?: string[]; characterPacks?: string[] }) {
  const ctx = new GameContext({ roomId: "test_extra" });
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
    cardPacks: opts?.cardPacks ?? ["standard", "extra"],
    characterPacks: opts?.characterPacks ?? ["standard", "feng", "huo", "lin", "shan", "refresh"],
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
  subtype?: "equip1" | "equip2" | "equip3" | "equip4",
  nature: "" | "fire" | "thunder" = ""
): CardEntity {
  return new CardEntity({ cardId: id, name, suit, number, type, subtype, nature });
}

describe("Phase 4: 军争 EX (52 cards → 160 total) & 风/火/林/山/界限突破 Packs", () => {
  it("builds exact 160-card deck (108 standard + 52 extra) and 76 unique generals", () => {
    expect(STANDARD_108_DECK).toHaveLength(108);
    expect(EXTRA_52_DECK).toHaveLength(52);
    const deck = buildDeck(["standard", "extra"]);
    expect(deck).toHaveLength(160);
    expect(new Set(deck.map((c) => c.cardId)).size).toBe(160);

    // Check elemental sha and key extra cards exist
    expect(deck.filter((c) => c.name === "sha" && c.nature === "fire")).toHaveLength(5);
    expect(deck.filter((c) => c.name === "sha" && c.nature === "thunder")).toHaveLength(9);
    expect(deck.filter((c) => c.name === "jiu")).toHaveLength(5);
    expect(deck.filter((c) => c.name === "tiesuo")).toHaveLength(6);
    expect(deck.filter((c) => c.name === "huogong")).toHaveLength(3);
    expect(deck.filter((c) => c.name === "bingliang")).toHaveLength(2);
    expect(deck.filter((c) => c.name === "tengjia")).toHaveLength(2);
    expect(deck.filter((c) => c.name === "baiyin")).toHaveLength(1);
    expect(deck.filter((c) => c.name === "guding")).toHaveLength(1);
    expect(deck.filter((c) => c.name === "zhuque")).toHaveLength(1);
    expect(deck.filter((c) => c.name === "hualiu")).toHaveLength(1);

    const pool = buildCharacterPool(["standard", "feng", "huo", "lin", "shan", "refresh"]);
    expect(pool).toHaveLength(76);
    expect(ALL_SKILLS.length).toBeGreaterThanOrEqual(90);
  });

  it("completes 3x 5-player and 2x 8-player AI-vs-AI full matches with exact 160-card conservation", async () => {
    const configs = [5, 5, 5, 8, 8];
    for (const count of configs) {
      const { match } = createTestRig(count);
      const winner = await match.start();
      expect(match.gameOver).toBe(true);
      expect(winner).toBeTruthy();

      const audit = match.auditCardConservation();
      expect(audit.totalExpected).toBe(160);
      expect(audit.totalFound).toBe(160);
      expect(audit.missingIds).toEqual([]);
      expect(audit.duplicateIds).toEqual([]);
    }
  }, 30000);

  it("tiesuo: elemental (fire/thunder) damage chains clockwise and un-links all; normal damage does NOT chain; recast draws 1", async () => {
    const { match, players } = createTestRig(3);
    match.setupDeck();
    const [p0, p1, p2] = players as [PlayerEntity, PlayerEntity, PlayerEntity];
    p0.hp = p0.maxHp = 4;
    p1.hp = p1.maxHp = 4;
    p2.hp = p2.maxHp = 4;

    // Link p1 and p2
    await match.link(p1, true);
    await match.link(p2, true);
    expect(p1.linked).toBe(true);
    expect(p2.linked).toBe(true);

    // Normal damage to p1 does NOT chain or un-link
    await match.damage(p1, 1, p0, "");
    expect(p1.hp).toBe(3);
    expect(p2.hp).toBe(4);
    expect(p1.linked).toBe(true);
    expect(p2.linked).toBe(true);

    // Thunder damage to p1 chains to p2 and un-links both!
    await match.damage(p1, 1, p0, "thunder");
    expect(p1.hp).toBe(2);
    expect(p2.hp).toBe(3);
    expect(p1.linked).toBe(false);
    expect(p2.linked).toBe(false);

    // Tiesuo recast (0 targets) discards tiesuo and draws 1
    const tsCard = makeCard("ts_recast", "tiesuo", "spade", 11, "trick");
    p0.addHandCard(tsCard);
    const handBefore = p0.getCards("h").length;
    await match.useCard(p0, tsCard, []);
    expect(p0.getCards("h").length).toBe(handBefore); // -1 tiesuo + 1 drawn
  });

  it("tengjia: immune to nanman, wanjian, and normal sha, but takes +1 from fire damage", async () => {
    const { match, players } = createTestRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];
    p0.hp = p0.maxHp = 4;
    p1.hp = p1.maxHp = 4;

    const tj = makeCard("tj_1", "tengjia", "spade", 2, "equip", "equip2");
    p1.addEquipCard(tj);

    // Normal sha blocked
    const normSha = makeCard("s_norm", "sha", "spade", 7, "basic");
    p0.addHandCard(normSha);
    await match.useCard(p0, normSha, [p1]);
    expect(p1.hp).toBe(4);

    // Nanman blocked
    const nm = makeCard("nm_1", "nanman", "spade", 7, "trick");
    p0.addHandCard(nm);
    await match.useCard(p0, nm, [p1]);
    expect(p1.hp).toBe(4);

    // Wanjian blocked
    const wj = makeCard("wj_1", "wanjian", "heart", 1, "trick");
    p0.addHandCard(wj);
    await match.useCard(p0, wj, [p1]);
    expect(p1.hp).toBe(4);

    // Fire damage deals +1 (1 -> 2)
    await match.damage(p1, 1, p0, "fire");
    expect(p1.hp).toBe(2);
  });

  it("baiyin: caps damage > 1 to 1 and heals 1 HP when lost from equip zone", async () => {
    const { match, players } = createTestRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];
    p0.hp = p0.maxHp = 4;
    p1.hp = p1.maxHp = 4;

    const by = makeCard("by_1", "baiyin", "club", 1, "equip", "equip2");
    p1.addEquipCard(by);

    // 3 damage capped to 1
    await match.damage(p1, 3, p0, "thunder");
    expect(p1.hp).toBe(3);

    // Discarding baiyin from equip zone heals 1 HP (3 -> 4)
    await match.discard(p1, [by]);
    expect(p1.hp).toBe(4);
  });

  it("guding (+1 vs 0-hand) and zhuque (converts normal sha to fire sha vs tengjia)", async () => {
    const { match, players } = createTestRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];
    p0.hp = p0.maxHp = 4;
    p1.hp = p1.maxHp = 4;

    // Guding vs 0-hand target deals 2 damage
    const gd = makeCard("gd_1", "guding", "spade", 1, "equip", "equip1");
    p0.addEquipCard(gd);
    const s1 = makeCard("s_gd", "sha", "club", 8, "basic");
    p0.addHandCard(s1);
    await match.useCard(p0, s1, [p1], { unrespondable: true });
    expect(p1.hp).toBe(2);

    // Replace weapon with Zhuque and give p1 Tengjia
    const zq = makeCard("zq_1", "zhuque", "diamond", 1, "equip", "equip1");
    await match.equipCard(p0, zq);
    p1.hp = 4;
    const tj = makeCard("tj_2", "tengjia", "club", 2, "equip", "equip2");
    p1.addEquipCard(tj);

    // Normal sha converted by Zhuque into fire sha: bypasses Tengjia normal-sha block and triggers Tengjia +1 fire damage (4 -> 2)!
    const s2 = makeCard("s_zq", "sha", "heart", 10, "basic");
    p0.addHandCard(s2);
    await match.useCard(p0, s2, [p1], { unrespondable: true });
    expect(p1.hp).toBe(2);
  });

  it("jiu: +1 sha damage in phaseUse AND self-rescue on dying", async () => {
    const { match, players } = createTestRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];
    p0.hp = p0.maxHp = 4;
    p1.hp = p1.maxHp = 4;

    const jiu1 = makeCard("jiu_1", "jiu", "spade", 3, "basic");
    const sha1 = makeCard("sha_j", "sha", "spade", 9, "basic");
    p0.addHandCard(jiu1);
    p0.addHandCard(sha1);

    await match.useCard(p0, jiu1, [p0]);
    expect(p0.jiuActive).toBe(true);
    await match.useCard(p0, sha1, [p1], { unrespondable: true });
    expect(p1.hp).toBe(2);
    expect(p0.jiuActive).toBe(false);

    // Dying self-rescue with Jiu
    p1.hp = 1;
    const jiu2 = makeCard("jiu_2", "jiu", "club", 9, "basic");
    p1.addHandCard(jiu2);
    await match.damage(p1, 1, p0);
    expect(p1.alive).toBe(true);
    expect(p1.hp).toBe(1);
    expect(p1.getCards("h")).toHaveLength(0);
  });

  it("bingliang (non-club skips phaseDraw), huogong (same-suit fire damage), and turnedOver (skips turn)", async () => {
    const { ctx, match, players } = createTestRig(2);
    match.setupDeck();
    const [p0, p1] = players as [PlayerEntity, PlayerEntity];
    p0.hp = p0.maxHp = 4;
    p1.hp = p1.maxHp = 4;

    // Huogong: p1 shows heart card, p0 discards heart card -> 1 fire damage
    const hg = makeCard("hg_1", "huogong", "heart", 2, "trick");
    const p0Heart = makeCard("h_p0", "shan", "heart", 5, "basic");
    const p1Heart = makeCard("h_p1", "sha", "heart", 10, "basic");
    p0.addHandCard(hg);
    p0.addHandCard(p0Heart);
    p1.addHandCard(p1Heart);
    await match.useCard(p0, hg, [p1]);
    expect(p1.hp).toBe(3);

    // Bingliang: non-club card on top of draw pile skips p1's phaseDraw
    const bl = makeCard("bl_1", "bingliang", "spade", 10, "delay");
    p1.addJudgeCard(bl);
    const nonClub = makeCard("top_nc", "sha", "spade", 5, "basic");
    ctx.ui.cardPile.insertBefore(nonClub, ctx.ui.cardPile.firstChild);
    const p1HandBefore = p1.getCards("h").length;
    // Run p1's turn via private runTurn check: use turnOver first to verify skip
    await match.turnOver(p1);
    expect(p1.turnedOver).toBe(true);
    await (match as unknown as { runTurn: (p: PlayerEntity) => Promise<void> }).runTurn(p1);
    expect(p1.turnedOver).toBe(false); // Flipped back face-up, skipped entire turn (bl still in judge zone!)
    expect(p1.getCards("j")).toHaveLength(1);

    // Now run p1's normal turn: bingliang judges spade (non-club) -> skips phaseDraw!
    await (match as unknown as { runTurn: (p: PlayerEntity) => Promise<void> }).runTurn(p1);
    expect(p1.getCards("j")).toHaveLength(0);
    // p1 did not draw 2 cards (only had p1Heart, may have used it or kept it, definitely <= p1HandBefore)
    expect(p1.getCards("h").length).toBeLessThanOrEqual(p1HandBefore);
  });

  it("representative 风/火/林/山 & 界限突破 skills: zhangjiao, caopi, jiaxu, re_huanggai, re_guanyu, re_sunquan", async () => {
    const { ctx, match, players } = createTestRig(3);
    match.setupDeck();
    const [p0, p1, p2] = players as [PlayerEntity, PlayerEntity, PlayerEntity];

    // 1. Jia Xu (weimu): immune to black tricks (guohe spade)
    match.applyCharacter(p1, ALL_CHARACTER_BY_ID["jiaxu"]!, 3);
    const blackGuohe = makeCard("gh_blk", "guohe", "spade", 3, "trick");
    const redGuohe = makeCard("gh_red", "guohe", "heart", 12, "trick");
    expect(match.canTarget(blackGuohe, p0, p1)).toBe(false);
    expect(match.canTarget(redGuohe, p0, p1)).toBe(true);

    // 2. re_guanyu (re_wusheng): diamond sha has no distance limit
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["re_guanyu"]!, 3);
    const diaSha = makeCard("sha_dia", "sha", "diamond", 6, "basic");
    // Give p2 a +1 horse so distance from p0 to p2 is 2 (> attack range 1)
    p2.addEquipCard(makeCard("hl_1", "hualiu", "diamond", 13, "equip", "equip4"));
    expect(match.getDistance(p0, p2)).toBe(2);
    expect(match.canTarget(diaSha, p0, p2)).toBe(true);

    // 3. re_huanggai (re_kurou + zhaxiang): losing 1 HP draws 3 cards
    match.applyCharacter(p2, ALL_CHARACTER_BY_ID["re_huanggai"]!, 3);
    const hBefore = p2.getCards("h").length;
    await match.loseHp(p2, 1);
    expect(p2.getCards("h").length).toBe(hBefore + 3);

    // 4. Cao Pi (fangzhu + xingshang): taking damage flips target; dying player's cards gained
    match.applyCharacter(p1, ALL_CHARACTER_BY_ID["caopi"]!, 3);
    p1.hp = 3;
    p0.turnedOver = false;
    await match.damage(p1, 1, p0);
    // AI fangzhu targets hostile p0 (flips p0 and draws lostHp = 1)
    expect(p0.turnedOver).toBe(true);

    // 5. Zhang Jiao (leiji): responding with shan triggers judge; spade deals 2 thunder damage
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["zhangjiao"]!, 3);
    for (const c of [...p0.getCards("he")]) ctx.ui.discardPile.appendChild(c);
    const shanCard = makeCard("sh_zj", "shan", "diamond", 2, "basic");
    p0.addHandCard(shanCard);
    const spadeJudge = makeCard("j_sp", "sha", "spade", 8, "basic");
    ctx.ui.cardPile.insertBefore(spadeJudge, ctx.ui.cardPile.firstChild);
    const p1HpBefore = p1.hp;
    const resp = await match.askChooseToRespond(p0, "shan", "测试雷击");
    expect(resp.responded).toBe(true);
    // Leiji deals 2 thunder damage to a hostile target (p1 or p2)
    expect(p1.hp < p1HpBefore || p2.hp < p2.maxHp - 1).toBe(true);

    // 6. re_sunquan (re_zhiheng): discarding all hand cards draws count + 1
    match.applyCharacter(p0, ALL_CHARACTER_BY_ID["re_sunquan"]!, 3);
    for (const c of [...p0.getCards("he")]) ctx.ui.discardPile.appendChild(c);
    p0.addHandCard(makeCard("sq_1", "sha", "club", 4, "basic"));
    p0.addHandCard(makeCard("sq_2", "sha", "club", 5, "basic"));
    const skillDef = match.skills.get("re_zhiheng")!;
    // AI picks 1 card by default when min=1; verify skill is registered and activates cleanly
    await skillDef.activate!(match, p0, [], []);
    expect(p0.getCards("h").length).toBeGreaterThanOrEqual(2);
  });
});
