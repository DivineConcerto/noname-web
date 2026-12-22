import type {
  CardNature,
  ChoiceCandidateButton,
  ChoiceResponse,
  GamePhase,
  Identity,
  VisualEvent,
} from "@noname/protocol";
import { IdentityAI } from "../ai/identity-ai.js";
import { ChoiceBridge } from "../bridge/choice-bridge.js";
import type { GameEvent } from "../event/game-event.js";
import { isRedSuit } from "../packs/cards/standard.js";
import type { CharacterDefinition } from "../packs/characters/standard.js";
import {
  ALL_CARD_META,
  ALL_CHARACTER_BY_ID,
  ALL_CHARACTERS,
  ALL_SKILLS,
  buildCharacterPool,
  buildDeck,
  getAnyCardZhName as getCardZhName,
} from "../packs/index.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { SkillRegistry } from "../skill/registry.js";
import type { MatchEngineApi, SkillDefinition } from "../skill/types.js";

export function getIdentityDistribution(playerCount: number): Identity[] {
  switch (playerCount) {
    case 2:
      return ["zhu", "fan"];
    case 3:
      return ["zhu", "fan", "nei"];
    case 4:
      return ["zhu", "zhong", "fan", "nei"];
    case 5:
      return ["zhu", "zhong", "fan", "fan", "nei"];
    case 6:
      return ["zhu", "zhong", "fan", "fan", "fan", "nei"];
    case 7:
      return ["zhu", "zhong", "zhong", "fan", "fan", "fan", "nei"];
    case 8:
      return ["zhu", "zhong", "zhong", "fan", "fan", "fan", "fan", "nei"];
    default:
      throw new Error(`Unsupported player count for Identity mode: ${playerCount}`);
  }
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export interface IdentityMatchOptions {
  ctx: GameContext;
  bridge: ChoiceBridge;
  ai?: IdentityAI;
  maxRounds?: number;
  cardPacks?: string[];
  characterPacks?: string[];
  onStateChange?: () => void;
}

export interface CardConservationAudit {
  totalExpected: number;
  totalFound: number;
  missingIds: string[];
  duplicateIds: string[];
  zoneCounts: {
    drawPile: number;
    discardPile: number;
    processing: number;
    hands: number;
    equips: number;
    judges: number;
  };
}

export class IdentityMatch implements MatchEngineApi {
  readonly ctx: GameContext;
  readonly bridge: ChoiceBridge;
  readonly skills: SkillRegistry;
  readonly ai: IdentityAI;
  private readonly maxRounds: number;
  private readonly cardPacks: string[];
  private readonly characterPacks: string[];
  private readonly onStateChange?: () => void;

  private deckCards: CardEntity[] = [];
  private skillUsageThisTurn = new Map<string, number>();
  private turnFlags = new Map<string, Map<string, unknown>>();
  private skippedPhases = new Map<string, Set<string>>();
  private shaUsedThisTurn = new Map<string, number>();
  private _gameOver = false;

  constructor(options: IdentityMatchOptions) {
    this.ctx = options.ctx;
    this.bridge = options.bridge;
    this.ai = options.ai ?? new IdentityAI();
    this.maxRounds = options.maxRounds ?? 200;
    this.cardPacks = options.cardPacks ?? ["standard"];
    this.characterPacks = options.characterPacks ?? ["standard"];
    this.onStateChange = options.onStateChange;

    this.skills = new SkillRegistry();
    this.skills.registerMany(ALL_SKILLS);
  }

  get players(): PlayerEntity[] {
    return [...this.ctx.game.players, ...this.ctx.game.dead].sort(
      (a, b) => a.seatIndex - b.seatIndex
    );
  }

  get alivePlayers(): PlayerEntity[] {
    return this.ctx.game.players.filter((p) => p.alive);
  }

  get currentPlayer(): PlayerEntity | null {
    return this.ctx._status.currentPlayer;
  }

  get phase(): GamePhase {
    return this.ctx._status.phase;
  }

  get roundNumber(): number {
    return this.ctx._status.roundNumber;
  }

  get gameOver(): boolean {
    return this._gameOver;
  }

  get winner(): string | null {
    return this.ctx._status.winner;
  }

  // ==================== SETUP & MAIN LOOP ====================

  setupDeck(customDeck?: CardEntity[]): void {
    // Clear existing piles
    for (const c of [...this.ctx.getDrawPileCards()]) c.remove();
    for (const c of [...this.ctx.getDiscardPileCards()]) c.remove();

    this.deckCards = customDeck ?? shuffle(buildDeck(this.cardPacks));
    for (const card of this.deckCards) {
      this.ctx.ui.cardPile.appendChild(card);
    }
  }

  assignIdentities(): void {
    const alive = this.alivePlayers;
    const dist = shuffle(getIdentityDistribution(alive.length));
    // Ensure seat 0 is Lord (zhu) or keep shuffled and start turn from Lord
    const zhuIdx = dist.indexOf("zhu");
    if (zhuIdx > 0) {
      [dist[0], dist[zhuIdx]] = [dist[zhuIdx]!, dist[0]!];
    }
    for (let i = 0; i < alive.length; i++) {
      const p = alive[i]!;
      p.identity = dist[i]!;
      p.identityShown = p.identity === "zhu";
    }
  }

  applyCharacter(player: PlayerEntity, charDef: CharacterDefinition, playerCount: number): void {
    player.character = charDef.id;
    player.group = charDef.group;
    player.sex = charDef.sex;
    const lordBonus = player.identity === "zhu" && playerCount >= 4 ? 1 : 0;
    const baseMaxHp = charDef.maxHp ?? charDef.hp;
    player.maxHp = baseMaxHp + lordBonus;
    player.hp = Math.min(player.maxHp, charDef.hp + lordBonus);
    player.skills.length = 0;
    for (const s of charDef.skills) {
      player.skills.push(s);
    }
  }

  async chooseCharacters(): Promise<void> {
    this.setPhase("chooseCharacter", null);
    const alive = this.alivePlayers;
    const lord = alive.find((p) => p.identity === "zhu") ?? alive[0]!;
    const pool = shuffle(buildCharacterPool(this.characterPacks));
    const used = new Set<string>();

    // 1. Lord picks first (includes classic Lord generals + 2 random)
    const lordGenerals = pool.filter((c) => c.isZhugong);
    const extraForLord = pool.filter((c) => !c.isZhugong).slice(0, 2);
    const lordCandidates = [...lordGenerals, ...extraForLord];

    const lordChar = await this.askChooseCharacter(lord, lordCandidates);
    used.add(lordChar.id);
    this.applyCharacter(lord, lordChar, alive.length);
    this.log(`主公 ${lord.nickname} 选择了武将【${lordChar.zhName}】`);
    this.notifyState();

    // 2. Remaining players pick from 3 unique candidates each
    const remainingPool = pool.filter((c) => !used.has(c.id));
    let cursor = 0;
    for (const p of alive) {
      if (p === lord) continue;
      const cands = remainingPool.slice(cursor, cursor + 3);
      cursor += 3;
      const fallback = cands.length > 0 ? cands : remainingPool.slice(0, 3);
      const chosen = await this.askChooseCharacter(p, fallback);
      used.add(chosen.id);
      this.applyCharacter(p, chosen, alive.length);
      this.log(`${p.nickname} 选择了武将【${chosen.zhName}】`);
      this.notifyState();
    }
  }

  private async askChooseCharacter(
    player: PlayerEntity,
    candidates: CharacterDefinition[]
  ): Promise<CharacterDefinition> {
    const buttons: ChoiceCandidateButton[] = candidates.map((c) => ({
      id: c.id,
      label: `${c.zhName} (${c.group.toUpperCase()} ${c.hp}血)`,
      kind: "character",
      characterId: c.id,
    }));

    const res = await this.requestPlayerChoice(player, {
      kind: "chooseCharacter",
      prompt: player.identity === "zhu" ? "请选择主公武将" : "请选择你的武将",
      forced: true,
      buttons,
      selectButtonRange: [1, 1],
    });

    const chosenId = res.buttonIds?.[0];
    return candidates.find((c) => c.id === chosenId) ?? candidates[0]!;
  }

  async start(): Promise<string | null> {
    this.setupDeck();
    this.assignIdentities();
    this.ctx._status.gameStarted = true;
    this.notifyState();

    await this.chooseCharacters();

    // Initial 4-card draw for each player
    for (const p of this.alivePlayers) {
      await this.draw(p, 4);
    }
    this.ctx._status.gameDrawed = true;
    this.notifyState();

    // Phase loop starting from Lord clockwise
    const lord = this.alivePlayers.find((p) => p.identity === "zhu") ?? this.alivePlayers[0]!;
    let currentSeat = lord.seatIndex;
    this.ctx._status.roundNumber = 1;

    while (!this._gameOver && this.ctx._status.roundNumber <= this.maxRounds) {
      const alive = this.alivePlayers;
      if (alive.length <= 1) {
        this.checkWinCondition();
        break;
      }

      // Find next alive player at or after currentSeat
      const nextPlayer =
        alive.find((p) => p.seatIndex >= currentSeat) ?? alive[0]!;
      if (nextPlayer.seatIndex < currentSeat) {
        this.ctx._status.roundNumber += 1;
        if (this.ctx._status.roundNumber > this.maxRounds) break;
      }

      await this.runTurn(nextPlayer);
      if (this._gameOver) break;

      currentSeat = nextPlayer.seatIndex + 1;
      const maxSeat = Math.max(...this.players.map((p) => p.seatIndex));
      if (currentSeat > maxSeat) {
        currentSeat = 0;
        this.ctx._status.roundNumber += 1;
      }
    }

    if (!this._gameOver) {
      // Safety termination if maxRounds reached
      this.endGame("draw");
    }
    return this.ctx._status.winner;
  }

  private async runTurn(player: PlayerEntity): Promise<void> {
    if (!player.alive || this._gameOver) return;

    if (player.turnedOver) {
      player.turnedOver = false;
      this.ctx._status.currentPlayer = player;
      this.log(`=== 第 ${this.roundNumber} 轮：${player.nickname} 翻回正面，跳过本回合 ===`);
      this.notifyState();
      return;
    }

    this.resetTurnState(player);
    this.ctx._status.currentPlayer = player;
    this.log(`=== 第 ${this.roundNumber} 轮：${player.nickname} 的回合 ===`);

    // 1. phaseZhunbei
    await this.runPhase(player, "phaseZhunbei", async () => {
      // Triggers like 洛神, 观星 run on phaseZhunbeiBegin
    });
    if (!player.alive || this._gameOver) return;

    // 2. phaseJudge
    await this.runPhase(player, "phaseJudge", async () => {
      await this.resolveJudgePhase(player);
    });
    if (!player.alive || this._gameOver) return;

    // 3. phaseDraw
    await this.runPhase(player, "phaseDraw", async (evt) => {
      const num = Number(evt.num ?? 2);
      if (num > 0) {
        await this.draw(player, num);
      }
    });
    if (!player.alive || this._gameOver) return;

    // 4. phaseUse
    await this.runPhase(player, "phaseUse", async () => {
      await this.resolvePhaseUse(player);
    });
    if (!player.alive || this._gameOver) return;

    // 5. phaseDiscard
    await this.runPhase(player, "phaseDiscard", async () => {
      const maxHand = this.getMaxHandcard(player);
      const hand = player.getCards("h");
      const excess = hand.length - maxHand;
      if (excess > 0) {
        const toDiscard = await this.askChooseCard(
          player,
          hand,
          [excess, excess],
          `弃牌阶段：请弃置 ${excess} 张手牌（手牌上限 ${maxHand}）`,
          true
        );
        if (toDiscard.length > 0) {
          await this.discard(player, toDiscard);
        }
      }
    });
    if (!player.alive || this._gameOver) return;

    // 6. phaseJieshu
    await this.runPhase(player, "phaseJieshu", async () => {
      // Triggers like 闭月 run on phaseJieshuBegin
    });
  }

  private async runPhase(
    player: PlayerEntity,
    phaseName: GamePhase,
    body: (evt: GameEvent) => Promise<void>
  ): Promise<void> {
    if (!player.alive || this._gameOver) return;
    const skipSet = this.skippedPhases.get(player.playerId);
    if (skipSet?.has(phaseName)) {
      skipSet.delete(phaseName);
      this.log(`${player.nickname} 跳过了 ${phaseName}`);
      return;
    }

    this.setPhase(phaseName, player);
    const evt = this.ctx.createEvent(phaseName, false);
    evt.player = player;
    if (phaseName === "phaseDraw") evt.num = 2;

    evt.setContent(async () => {
      await this.skills.runTriggers(`${phaseName}Before`, evt, this);
      if (evt.finished || evt._cancelled || !player.alive || this._gameOver) return;

      await this.skills.runTriggers(`${phaseName}Begin`, evt, this);
      if (evt.finished || evt._cancelled || !player.alive || this._gameOver) return;

      await body(evt);
      if (!player.alive || this._gameOver) return;

      await this.skills.runTriggers(`${phaseName}End`, evt, this);
      await this.skills.runTriggers(`${phaseName}After`, evt, this);
    });

    await evt.start();
    this.notifyState();
  }

  private async resolveJudgePhase(player: PlayerEntity): Promise<void> {
    // Delayed tricks resolve LIFO (most recently placed first)
    const judges = [...player.getCards("j")].reverse();
    for (const jCard of judges) {
      if (!player.alive || this._gameOver) break;
      // Move judge card to processing pile
      this.ctx.ui.special.appendChild(jCard);
      const cancelled = await this.askWuxie(jCard.name, player, player);
      if (cancelled) {
        if (jCard.name === "shandian") {
          this.passShandian(player, jCard);
        } else {
          this.ctx.ui.discardPile.appendChild(jCard);
        }
        continue;
      }

      if (jCard.name === "lebu") {
        const res = await this.judge(player, "lebu", (c) => c.suit !== "heart");
        this.ctx.ui.discardPile.appendChild(jCard);
        if (res.success) {
          this.log(`${player.nickname} 的【乐不思蜀】判定生效，跳过出牌阶段！`);
          this.skipPhase(player, "phaseUse");
        } else {
          this.log(`${player.nickname} 的【乐不思蜀】判定为红桃，未生效`);
        }
      } else if (jCard.name === "bingliang") {
        const res = await this.judge(player, "bingliang", (c) => c.suit !== "club");
        this.ctx.ui.discardPile.appendChild(jCard);
        if (res.success) {
          this.log(`${player.nickname} 的【兵粮寸断】判定生效，跳过摸牌阶段！`);
          this.skipPhase(player, "phaseDraw");
        } else {
          this.log(`${player.nickname} 的【兵粮寸断】判定为梅花，未生效`);
        }
      } else if (jCard.name === "shandian") {
        const res = await this.judge(
          player,
          "shandian",
          (c) => c.suit === "spade" && c.number >= 2 && c.number <= 9
        );
        if (res.success) {
          this.ctx.ui.discardPile.appendChild(jCard);
          this.log(`${player.nickname} 的【闪电】判定生效，受到3点雷电伤害！`);
          await this.damage(player, 3, null, "thunder", jCard);
        } else {
          this.passShandian(player, jCard);
        }
      } else {
        this.ctx.ui.discardPile.appendChild(jCard);
      }
      this.notifyState();
    }
  }

  private passShandian(from: PlayerEntity, card: CardEntity): void {
    const alive = this.alivePlayers;
    if (alive.length === 0) {
      this.ctx.ui.discardPile.appendChild(card);
      return;
    }
    const startIdx = alive.indexOf(from);
    for (let offset = 1; offset <= alive.length; offset++) {
      const next = alive[(startIdx + offset) % alive.length]!;
      if (!next.getCards("j").some((c) => c.name === "shandian")) {
        next.addJudgeCard(card);
        this.log(`【闪电】传递给 ${next.nickname}`);
        return;
      }
    }
    this.ctx.ui.discardPile.appendChild(card);
  }

  private async resolvePhaseUse(player: PlayerEntity): Promise<void> {
    for (let actionGuard = 0; actionGuard < 60; actionGuard++) {
      if (!player.alive || this._gameOver) break;

      const usableCards = this.getUsableHandCards(player);
      const activeSkills = [
        ...this.skills.getActivePhaseUseSkills(player, this),
        ...this.skills.getViewAsSkills(player, "phaseUse", null, this),
      ];
      // Deduplicate skill IDs
      const skillIds = Array.from(new Set(activeSkills.map((s) => s.id)));

      if (usableCards.length === 0 && skillIds.length === 0) {
        break;
      }

      const res = await this.requestPlayerChoice(player, {
        kind: "chooseToUse",
        prompt: "出牌阶段：请选择要使用的牌或发动技能（取消结束出牌）",
        forced: false,
        candidateCardIds: usableCards.map((c) => c.cardId),
        selectCardRange: [0, 1],
        candidateTargetIds: this.alivePlayers.map((p) => p.playerId),
        selectTargetRange: [0, 3],
        candidateSkills: skillIds,
      });

      if (!res.confirmed) {
        break;
      }

      // Skill activation
      if (res.skill) {
        const skillDef = this.skills.get(res.skill);
        if (skillDef) {
          if (skillDef.activate) {
            this.emitSkillTrigger(player, skillDef.id);
            await skillDef.activate(this, player, [], []);
            this.notifyState();
            continue;
          }
          if (skillDef.viewAs) {
            await this.activateViewAsInPhaseUse(player, skillDef);
            this.notifyState();
            continue;
          }
        }
        continue;
      }

      const cardId = res.cardIds?.[0];
      const card = usableCards.find((c) => c.cardId === cardId);
      if (!card) {
        break;
      }

      const explicitTargets = (res.targetIds ?? [])
        .map((id) => this.ctx.game.getPlayerById(id))
        .filter((p): p is PlayerEntity => Boolean(p && p.alive));

      const targets = await this.resolveCardTargets(player, card, explicitTargets);
      if (targets === null) {
        // Player cancelled target selection
        continue;
      }

      await this.useCard(player, card, targets);
      this.notifyState();
    }
  }

  private async activateViewAsInPhaseUse(
    player: PlayerEntity,
    skillDef: SkillDefinition
  ): Promise<void> {
    if (!skillDef.viewAs) return;
    const min = skillDef.selectCard?.[0] ?? 1;
    const max = skillDef.selectCard?.[1] ?? 1;
    const candidates = player
      .getCards("he")
      .filter((c) => !skillDef.filterCard || skillDef.filterCard(c, player, this));
    if (candidates.length < min) return;

    const chosen = await this.askChooseCard(
      player,
      candidates,
      [min, max],
      `【${skillDef.name}】请选择 ${min} 张牌当作【${getCardZhName(skillDef.viewAs.name)}】使用`,
      false
    );
    if (chosen.length < min) return;

    const virtualCard = new CardEntity({
      cardId: `virtual_${skillDef.id}_${Date.now()}`,
      name: skillDef.viewAs.name,
      suit: chosen.length === 1 ? chosen[0]!.suit : "none",
      number: chosen.length === 1 ? chosen[0]!.number : 0,
      type: ALL_CARD_META[skillDef.viewAs.name]?.type,
      subtype: ALL_CARD_META[skillDef.viewAs.name]?.subtype,
    });

    const targets = await this.resolveCardTargets(player, virtualCard, []);
    if (targets === null) return;

    this.emitSkillTrigger(player, skillDef.id, targets);
    await this.useCard(player, virtualCard, targets, {
      rawCards: chosen,
      skill: skillDef.id,
    });
  }

  private getUsableHandCards(player: PlayerEntity): CardEntity[] {
    const hand = player.getCards("h");
    const shaUsed = this.shaUsedThisTurn.get(player.playerId) ?? 0;
    const shaLimit = this.getCardUsable(player, "sha");

    return hand.filter((card) => {
      switch (card.name) {
        case "shan":
        case "wuxie":
          return false;
        case "tao":
          return player.hp < player.maxHp;
        case "jiu":
          return player.jiuUsedThisTurn < 1 && !player.jiuActive;
        case "sha":
          if (shaUsed >= shaLimit) return false;
          return this.alivePlayers.some((t) => t !== player && this.canTarget(card, player, t));
        case "tiesuo":
          return true;
        case "huogong":
          return this.alivePlayers.some(
            (t) => this.canTarget(card, player, t) && t.getCards("h").length > 0
          );
        case "bingliang":
          return this.alivePlayers.some(
            (t) =>
              t !== player &&
              this.canTarget(card, player, t) &&
              !t.getCards("j").some((j) => j.name === "bingliang")
          );
        case "wuzhong":
        case "wugu":
        case "nanman":
        case "wanjian":
        case "taoyuan":
        case "dongzhuxianji":
        case "chiling":
        case "suijiyingbian":
        case "du":
          return true;
        case "chuqibuyi":
          return this.alivePlayers.some(
            (t) => t !== player && this.canTarget(card, player, t) && t.getCards("h").length > 0
          );
        case "zhujinqiyuan":
          return this.alivePlayers.some(
            (t) => t !== player && this.canTarget(card, player, t) && t.getCards("hej").length > 0
          );
        case "shuiyanqijunx":
          return this.alivePlayers.some((t) => t !== player && this.canTarget(card, player, t));
        case "shandian":
          return !player.getCards("j").some((j) => j.name === "shandian");
        case "lebu":
          return this.alivePlayers.some(
            (t) =>
              t !== player &&
              this.canTarget(card, player, t) &&
              !t.getCards("j").some((j) => j.name === "lebu")
          );
        case "guohe":
        case "shunshou":
          return this.alivePlayers.some(
            (t) =>
              t !== player &&
              this.canTarget(card, player, t) &&
              t.getCards("hej").length > 0
          );
        case "juedou":
          return this.alivePlayers.some((t) => t !== player && this.canTarget(card, player, t));
        case "jiedao":
          return this.alivePlayers.some(
            (t) => t !== player && t.getCards("e").some((e) => e.subtype === "equip1")
          );
        default:
          return card.type === "equip";
      }
    });
  }

  private async resolveCardTargets(
    player: PlayerEntity,
    card: CardEntity,
    explicit: PlayerEntity[]
  ): Promise<PlayerEntity[] | null> {
    if (
      card.type === "equip" ||
      card.name === "tao" ||
      card.name === "jiu" ||
      card.name === "wuzhong" ||
      card.name === "dongzhuxianji" ||
      card.name === "suijiyingbian" ||
      card.name === "du" ||
      card.name === "shandian"
    ) {
      return [player];
    }
    if (card.name === "wugu" || card.name === "taoyuan") {
      return this.clockwiseAliveFrom(player);
    }
    if (card.name === "nanman" || card.name === "wanjian" || card.name === "chiling") {
      return this.clockwiseAliveFrom(player).filter((p) => p !== player);
    }
    if (card.name === "tiesuo") {
      const validExplicit = explicit.filter((t) => t.alive && this.canTarget(card, player, t)).slice(0, 2);
      if (explicit.length > 0) {
        return validExplicit;
      }
      const cands = this.alivePlayers.filter((t) => this.canTarget(card, player, t));
      const picked = await this.askChooseTarget(
        player,
        cands,
        [0, Math.min(2, cands.length)],
        "【铁索连环】选择 1-2 名目标横置/重置，或不选目标直接重铸",
        false
      );
      return picked;
    }

    // Single-target (or multi-target for Fangtian) cards
    const candidates = this.alivePlayers.filter((t) => {
      if (card.name !== "huogong" && t === player) return false;
      if (!this.canTarget(card, player, t)) return false;
      if ((card.name === "guohe" || card.name === "shunshou" || card.name === "zhujinqiyuan") && t.getCards("hej").length === 0) {
        return false;
      }
      if ((card.name === "huogong" || card.name === "chuqibuyi") && t.getCards("h").length === 0) {
        return false;
      }
      if (card.name === "lebu" && t.getCards("j").some((j) => j.name === "lebu")) {
        return false;
      }
      if (card.name === "bingliang" && t.getCards("j").some((j) => j.name === "bingliang")) {
        return false;
      }
      if (card.name === "jiedao" && !t.getCards("e").some((e) => e.subtype === "equip1")) {
        return false;
      }
      return true;
    });

    if (candidates.length === 0) return null;

    const validExplicit = explicit.filter((t) => candidates.includes(t));
    if (validExplicit.length > 0) {
      return validExplicit;
    }

    // Fangtian Huaji: last hand card is Sha => up to 3 targets
    const isFangtian =
      card.name === "sha" &&
      this.hasSkill(player, "equip_fangtian") &&
      player.getCards("h").length === 1 &&
      player.getCards("h")[0] === card;
    const maxTargets = isFangtian ? Math.min(3, candidates.length) : 1;

    const picked = await this.askChooseTarget(
      player,
      candidates,
      [1, maxTargets],
      `请为【${getCardZhName(card.name)}】选择目标`,
      false
    );
    return picked.length > 0 ? picked : null;
  }

  // ==================== CORE CARD & EVENT ACTIONS ====================

  async useCard(
    player: PlayerEntity,
    card: CardEntity,
    targets: PlayerEntity[],
    options: {
      viewAsName?: string;
      rawCards?: CardEntity[];
      skill?: string;
      ignoreUsableLimit?: boolean;
      extraShanRequired?: number;
      unrespondable?: boolean;
    } = {}
  ): Promise<void> {
    const rawCards = options.rawCards ?? (card.parentNode ? [card] : []);
    const lostHand = rawCards.some((c) => c.parentNode === player.node.handcards1);
    const lostEquipCards = rawCards.filter((c) => c.parentNode === player.node.equips);
    const lostEquip = lostEquipCards.length > 0;

    // Move real cards into processing pile
    for (const rc of rawCards) {
      this.ctx.ui.special.appendChild(rc);
    }

    if (card.name === "sha" && this.phase === "phaseUse" && !options.ignoreUsableLimit) {
      this.shaUsedThisTurn.set(player.playerId, (this.shaUsedThisTurn.get(player.playerId) ?? 0) + 1);
      this.setTurnFlag(player, "usedShaInPhaseUse", true);
    }

    this.emitVisual({
      type: "use_card",
      playerId: player.playerId,
      targetIds: targets.map((t) => t.playerId),
      card: card.toSnapshot(),
      ...(options.skill ? { skill: options.skill } : {}),
    });

    if (targets.some((t) => t !== player)) {
      this.emitVisual({
        type: "target_line",
        fromPlayerId: player.playerId,
        toPlayerIds: targets.filter((t) => t !== player).map((t) => t.playerId),
        color: card.name === "sha" ? "red" : "green",
      });
    }

    this.log(
      `${player.nickname} 使用了【${getCardZhName(card.name)}】${
        targets.length > 0 && targets[0] !== player
          ? ` → ${targets.map((t) => t.nickname).join("、")}`
          : ""
      }`
    );

    const useEvt = this.ctx.createEvent("useCard", false);
    useEvt.player = player;
    useEvt.card = card;
    useEvt.targets = targets;
    useEvt.skill = options.skill;

    await this.skills.runTriggers("useCard", useEvt, this);

    if (lostHand) {
      await this.fireLoseHandTrigger(player);
    }
    if (lostEquip) {
      await this.fireLoseEquipTrigger(player, lostEquipCards);
    }

    // Dispatch by card type / name
    if (card.type === "equip") {
      await this.equipCard(player, rawCards[0] ?? card);
      return;
    }

    if (card.name === "lebu" || card.name === "bingliang" || card.name === "shandian") {
      const dest = targets[0] ?? player;
      const realCard = rawCards[0];
      if (realCard) {
        dest.addJudgeCard(realCard);
      }
      if ((card.name === "lebu" || card.name === "bingliang") && dest !== player) {
        this.ai.recordHostileAction(player, dest);
      }
      return;
    }

    if (card.name === "tao") {
      const dest = targets[0] ?? player;
      if (dest !== player) {
        this.ai.recordHelpfulAction(player, dest);
      }
      await this.recover(dest, 1, player);
    } else if (card.name === "jiu") {
      player.jiuActive = true;
      player.jiuUsedThisTurn += 1;
      this.log(`${player.nickname} 使用了【酒】，本回合下一张【杀】伤害 +1！`);
      this.notifyState();
    } else if (card.name === "tiesuo") {
      if (targets.length === 0) {
        // Recast (重铸): discard tiesuo (already in processing) and draw 1
        this.log(`${player.nickname} 重铸了【铁索连环】，摸 1 张牌`);
        await this.draw(player, 1);
      } else {
        for (const target of targets) {
          if (!target.alive || this._gameOver) continue;
          const cancelled = await this.askWuxie("tiesuo", player, target);
          if (cancelled) continue;
          await this.link(target);
        }
      }
    } else if (card.name === "huogong") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("huogong", player, target);
        if (cancelled) continue;
        const tHand = target.getCards("h");
        if (tHand.length === 0) continue;
        const shown = await this.askChooseCard(
          target,
          tHand,
          [1, 1],
          `【火攻】请向 ${player.nickname} 展示一张手牌`,
          true
        );
        const shownCard = shown[0];
        if (!shownCard) continue;
        this.log(`${target.nickname} 展示了 ${getCardZhName(shownCard.name)} (${shownCard.suit} ${shownCard.number})`);
        const matching = player.getCards("h").filter((c) => c.suit === shownCard.suit);
        if (matching.length > 0) {
          const drop = await this.askChooseCard(
            player,
            matching,
            [1, 1],
            `【火攻】是否弃置一张 ${shownCard.suit} 手牌对 ${target.nickname} 造成 1 点火焰伤害？`,
            false
          );
          if (drop.length === 1) {
            await this.discard(player, drop);
            await this.damage(target, 1, player, "fire", card);
          }
        }
      }
    } else if (card.name === "sha") {
      await this.resolveSha(player, card, targets, options);
    } else if (card.name === "du") {
      this.log(`${player.nickname} 使用了【毒】，失去 1 点体力`);
      await this.loseHp(player, 1);
    } else if (card.name === "dongzhuxianji") {
      const cancelled = await this.askWuxie("dongzhuxianji", player, player);
      if (!cancelled) {
        const peeked = this.peekDrawPile(2);
        if (peeked.length > 0) {
          this.putOnDrawPileTop(peeked);
        }
        this.log(`${player.nickname} 卜算 2 并摸 2 张牌`);
        await this.draw(player, 2);
      }
    } else if (card.name === "suijiyingbian") {
      const cancelled = await this.askWuxie("suijiyingbian", player, player);
      if (!cancelled) {
        await this.draw(player, 1);
        if (player.alive && player.hp < player.maxHp) {
          await this.recover(player, 1, player);
        } else if (player.alive) {
          await this.draw(player, 1);
        }
      }
    } else if (card.name === "chuqibuyi") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("chuqibuyi", player, target);
        if (cancelled) continue;
        const tHand = target.getCards("h");
        if (tHand.length === 0) continue;
        const picked = await this.askChooseCard(player, tHand, [1, 1], `【出其不意】展示 ${target.nickname} 一张手牌`, true);
        const shown = picked[0];
        if (!shown) continue;
        this.log(`${target.nickname} 展示了 ${getCardZhName(shown.name)} (${shown.suit})`);
        if (shown.suit !== card.suit) {
          await this.damage(target, 1, player, "", card);
        }
      }
    } else if (card.name === "zhujinqiyuan") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("zhujinqiyuan", player, target);
        if (cancelled) continue;
        const tCards = target.getCards("hej");
        if (tCards.length === 0) continue;
        const dist = this.getDistance(player, target);
        const picked = await this.askChooseCard(
          player,
          tCards,
          [1, 1],
          dist <= 1
            ? `【逐近弃远】距离为 1，获得 ${target.nickname} 一张牌`
            : `【逐近弃远】距离大于 1，弃置 ${target.nickname} 一张牌`,
          true
        );
        if (picked.length > 0) {
          if (dist <= 1) {
            await this.gain(player, picked, target);
          } else {
            await this.discard(target, picked);
          }
        }
      }
    } else if (card.name === "shuiyanqijunx") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("shuiyanqijunx", player, target);
        if (cancelled) continue;
        const equips = target.getCards("e");
        if (equips.length > 0) {
          const ctrl = await this.askChooseControl(
            target,
            ["弃置装备区所有牌", "受到1点雷电伤害"],
            "【水淹七军】请选择一项",
            true
          );
          if (ctrl === "弃置装备区所有牌") {
            await this.discard(target, equips);
            continue;
          }
        }
        await this.damage(target, 1, player, "thunder", card);
      }
    } else if (card.name === "chiling") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        if (this.hasSkill(target, "equip_heiguangkai")) {
          this.log(`${target.nickname} 的【黑光铠】免疫了【敕令】`);
          continue;
        }
        const cancelled = await this.askWuxie("chiling", player, target);
        if (cancelled) continue;
        const equips = target.getCards("e");
        if (equips.length > 0) {
          const ctrl = await this.askChooseControl(
            target,
            ["弃置一张装备牌", "失去1点体力"],
            "【敕令】请选择一项",
            true
          );
          if (ctrl === "弃置一张装备牌") {
            await this.discard(target, [equips[0]!]);
            continue;
          }
        }
        await this.loseHp(target, 1);
      }
    } else if (card.name === "wuzhong") {
      const cancelled = await this.askWuxie("wuzhong", player, player);
      if (!cancelled) {
        await this.draw(player, 2);
      }
    } else if (card.name === "guohe") {
      for (const target of targets) {
        if (!target.alive) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("guohe", player, target);
        if (cancelled) continue;
        const tCards = target.getCards("hej");
        if (tCards.length === 0) continue;
        const picked = await this.askChooseCard(
          player,
          tCards,
          [1, 1],
          `【过河拆桥】选择弃置 ${target.nickname} 的一张牌`,
          true
        );
        if (picked.length > 0) {
          await this.discard(target, picked);
        }
      }
    } else if (card.name === "shunshou") {
      for (const target of targets) {
        if (!target.alive) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("shunshou", player, target);
        if (cancelled) continue;
        const tCards = target.getCards("hej");
        if (tCards.length === 0) continue;
        const picked = await this.askChooseCard(
          player,
          tCards,
          [1, 1],
          `【顺手牵羊】选择获得 ${target.nickname} 的一张牌`,
          true
        );
        if (picked.length > 0) {
          await this.gain(player, picked, target);
        }
      }
    } else if (card.name === "juedou") {
      for (const target of targets) {
        if (!target.alive) continue;
        this.ai.recordHostileAction(player, target);
        const cancelled = await this.askWuxie("juedou", player, target);
        if (cancelled) continue;
        await this.resolveJuedou(player, target, card);
      }
    } else if (card.name === "nanman") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        if (this.hasSkill(target, "equip_tengjia") || this.hasSkill(target, "equip_heiguangkai")) {
          this.log(`${target.nickname} 的防具抵挡了【南蛮入侵】`);
          continue;
        }
        const cancelled = await this.askWuxie("nanman", player, target);
        if (cancelled) continue;
        const resp = await this.askChooseToRespond(target, "sha", "【南蛮入侵】请打出一张【杀】，否则受到1点伤害");
        if (!resp.responded) {
          await this.damage(target, 1, player, "", card);
        }
      }
    } else if (card.name === "wanjian") {
      for (const target of targets) {
        if (!target.alive || this._gameOver) continue;
        if (this.hasSkill(target, "equip_tengjia") || this.hasSkill(target, "equip_heiguangkai")) {
          this.log(`${target.nickname} 的防具抵挡了【万箭齐发】`);
          continue;
        }
        const cancelled = await this.askWuxie("wanjian", player, target);
        if (cancelled) continue;
        const resp = await this.askChooseToRespond(target, "shan", "【万箭齐发】请打出一张【闪】，否则受到1点伤害");
        if (!resp.responded) {
          await this.damage(target, 1, player, "", card);
        }
      }
    } else if (card.name === "taoyuan") {
      for (const target of targets) {
        if (!target.alive || target.hp >= target.maxHp) continue;
        const cancelled = await this.askWuxie("taoyuan", player, target);
        if (cancelled) continue;
        await this.recover(target, 1, player);
      }
    } else if (card.name === "wugu") {
      const revealCount = targets.length;
      const revealed = this.pullFromDrawPile(revealCount);
      for (const c of revealed) {
        this.ctx.ui.special.appendChild(c);
      }
      const remaining = [...revealed];
      for (const target of targets) {
        if (!target.alive || remaining.length === 0) continue;
        const cancelled = await this.askWuxie("wugu", player, target);
        if (cancelled) continue;
        const buttons: ChoiceCandidateButton[] = remaining.map((c) => ({
          id: c.cardId,
          label: `${getCardZhName(c.name)} (${c.suit} ${c.number})`,
          kind: "card",
          card: c.toSnapshot(),
        }));
        const res = await this.requestPlayerChoice(target, {
          kind: "chooseButton",
          prompt: "【五谷丰登】请选择获得一张牌",
          forced: true,
          buttons,
          selectButtonRange: [1, 1],
        });
        const pickId = res.buttonIds?.[0];
        const pickedIdx = remaining.findIndex((c) => c.cardId === pickId);
        const cardPicked = remaining.splice(pickedIdx >= 0 ? pickedIdx : 0, 1)[0]!;
        await this.gain(target, [cardPicked], null);
      }
      // Discard any unpicked cards from Wugu
      for (const leftover of remaining) {
        this.ctx.ui.discardPile.appendChild(leftover);
      }
    } else if (card.name === "jiedao") {
      const target = targets[0];
      if (target && target.alive) {
        const cancelled = await this.askWuxie("jiedao", player, target);
        if (!cancelled) {
          const weapon = target.getCards("e").find((e) => e.subtype === "equip1");
          const shaTargets = this.alivePlayers.filter(
            (p) => p !== target && this.inRange(target, p)
          );
          let didSha = false;
          if (shaTargets.length > 0) {
            const victim = shaTargets.find((p) => p !== player) ?? shaTargets[0]!;
            const resp = await this.askChooseToRespond(
              target,
              "sha",
              `【借刀杀人】对 ${victim.nickname} 使用一张【杀】，否则将武器交给 ${player.nickname}`
            );
            if (resp.responded && resp.card) {
              didSha = true;
              await this.useCard(target, resp.card, [victim], {
                rawCards: resp.rawCards ?? [],
                ignoreUsableLimit: true,
              });
            }
          }
          if (!didSha && weapon && weapon.parentNode === target.node.equips) {
            await this.gain(player, [weapon], target);
          }
        }
      }
    }

    // Any real cards still sitting in processing pile go to discard pile
    for (const rc of rawCards) {
      if (rc.parentNode === this.ctx.ui.special) {
        this.ctx.ui.discardPile.appendChild(rc);
      }
    }
  }

  private async resolveSha(
    player: PlayerEntity,
    card: CardEntity,
    targets: PlayerEntity[],
    options: { extraShanRequired?: number; unrespondable?: boolean }
  ): Promise<void> {
    for (let target of targets) {
      if (!target.alive || this._gameOver) continue;
      this.ai.recordHostileAction(player, target);

      // Liuli redirect check
      const targetEvt = this.ctx.createEvent("shaTarget", false);
      targetEvt.player = player;
      targetEvt.target = target;
      targetEvt.card = card;
      await this.skills.runTriggers("shaTarget", targetEvt, this);
      if (targetEvt.redirectTarget instanceof PlayerEntity && targetEvt.redirectTarget.alive) {
        target = targetEvt.redirectTarget;
      }

      const shaEvt = this.ctx.createEvent("sha", false);
      shaEvt.player = player;
      shaEvt.source = player;
      shaEvt.target = target;
      shaEvt.card = card;
      shaEvt.ignoreArmor = false;
      shaEvt.unrespondable = Boolean(options.unrespondable);
      shaEvt.extraShanRequired = options.extraShanRequired ?? 0;
      shaEvt.forceHit = false;

      // shaBegin (青釭剑 sets ignoreArmor, 雌雄双股剑, 铁骑, 无双)
      await this.skills.runTriggers("shaBegin", shaEvt, this);
      if (shaEvt._cancelled || shaEvt.finished) continue;

      // shaBefore (仁王盾 checks ignoreArmor)
      await this.skills.runTriggers("shaBefore", shaEvt, this);
      if (shaEvt._cancelled || shaEvt.finished) continue;

      const shanNeeded = 1 + Number(shaEvt.extraShanRequired ?? 0);
      let dodged = false;

      if (!shaEvt.unrespondable) {
        let shanCount = 0;
        for (let i = 0; i < shanNeeded; i++) {
          const resp = await this.askChooseToRespond(
            target,
            "shan",
            `请使用一张【闪】响应 ${player.nickname} 的【杀】(${i + 1}/${shanNeeded})`,
            Boolean(shaEvt.ignoreArmor)
          );
          if (!resp.responded) break;
          shanCount++;
        }
        dodged = shanCount >= shanNeeded;
      }

      if (dodged) {
        // shaMiss (贯石斧 can set forceHit, 青龙偃月刀 can follow up)
        await this.skills.runTriggers("shaMiss", shaEvt, this);
        if (!shaEvt.forceHit) {
          continue;
        }
      }

      // Hit! Calculate damage (Luoyi +1, Jiu +1, 七宝刀 extraDamage)
      let dmgAmount = 1 + Number(shaEvt.extraDamage ?? 0);
      if (this.getTurnFlag<boolean>(player, "luoyi")) {
        dmgAmount += 1;
      }
      if (player.jiuActive) {
        dmgAmount += 1;
      }
      const effNature = (shaEvt.damageNature as CardNature | undefined) || card.nature;
      if (effNature === "ice" && target.getCards("he").length > 0) {
        const useIce = await this.askBool(
          player,
          `【冰杀】是否防止此次伤害，改为依次弃置 ${target.nickname} 至多两张牌？`
        );
        if (useIce) {
          this.log(`${player.nickname} 发动【冰杀】特效，防止伤害并弃置 ${target.nickname} 的牌！`);
          const tCards = target.getCards("he");
          const toDrop = await this.askChooseCard(
            player,
            tCards,
            [1, Math.min(2, tCards.length)],
            `【冰杀】选择弃置 ${target.nickname} 至多两张牌`,
            true
          );
          if (toDrop.length > 0) {
            await this.discard(target, toDrop);
          }
          continue;
        }
      }
      await this.damage(target, dmgAmount, player, effNature, card);
    }
    if (player.jiuActive) {
      player.jiuActive = false;
      this.notifyState();
    }
  }

  private async resolveJuedou(
    caster: PlayerEntity,
    target: PlayerEntity,
    card: CardEntity
  ): Promise<void> {
    let responder = target;
    let attacker = caster;
    for (let guard = 0; guard < 30; guard++) {
      if (!responder.alive || !attacker.alive || this._gameOver) break;
      const needTwo = this.hasSkill(attacker, "wushuang");
      const needed = needTwo ? 2 : 1;
      let played = 0;
      for (let i = 0; i < needed; i++) {
        const resp = await this.askChooseToRespond(
          responder,
          "sha",
          `【决斗】请打出一张【杀】(${i + 1}/${needed})`
        );
        if (!resp.responded) break;
        played++;
      }
      if (played < needed) {
        let dmg = 1;
        if (this.getTurnFlag<boolean>(attacker, "luoyi")) {
          dmg += 1;
        }
        await this.damage(responder, dmg, attacker, "", card);
        break;
      }
      [attacker, responder] = [responder, attacker];
    }
  }

  /**
   * Real recursive/iterative Wuxie Keji (无懈可击) counter-stacking window.
   * Returns true if the trick was cancelled (odd number of wuxie played).
   */
  async askWuxie(
    trickName: string,
    _source: PlayerEntity,
    target: PlayerEntity
  ): Promise<boolean> {
    if (this.hasSkill(_source, "equip_tongque")) {
      this.log(`${_source.nickname} 的【铜雀】令【${getCardZhName(trickName)}】无法被无懈可击！`);
      return false;
    }
    let cancelled = false;
    let keepAsking = true;
    let guard = 0;

    while (keepAsking && guard < 16) {
      keepAsking = false;
      guard++;

      for (const p of this.clockwiseAliveFrom(this.currentPlayer ?? target)) {
        const wuxies = p.getCards("h").filter((c) => c.name === "wuxie");
        if (wuxies.length === 0) continue;

        // AI smart check: should AI play wuxie here?
        if (p.isAI) {
          const att = this.ai.getAttitude(p, target, this);
          const isBeneficialTrick = ["wuzhong", "taoyuan", "wugu"].includes(trickName);
          const currentlyHelpsTarget = isBeneficialTrick ? !cancelled : cancelled;
          const wantToFlip = currentlyHelpsTarget ? att < 0 : att > 0;
          if (!wantToFlip) continue;
        }

        const prompt = cancelled
          ? `是否使用【无懈可击】反制上一张【无懈可击】（恢复【${getCardZhName(trickName)}】对 ${target.nickname} 的效果）？`
          : `是否对 ${target.nickname} 的【${getCardZhName(trickName)}】使用【无懈可击】？`;

        const res = await this.requestPlayerChoice(p, {
          kind: "chooseToRespond",
          prompt,
          forced: false,
          candidateCardIds: wuxies.map((c) => c.cardId),
          selectCardRange: [1, 1],
        });

        if (res.confirmed && res.cardIds?.[0]) {
          const wCard = wuxies.find((c) => c.cardId === res.cardIds![0]);
          if (wCard) {
            this.ctx.ui.special.appendChild(wCard);
            await this.fireLoseHandTrigger(p);
            cancelled = !cancelled;
            this.emitVisual({
              type: "use_card",
              playerId: p.playerId,
              targetIds: [target.playerId],
              card: wCard.toSnapshot(),
            });
            this.log(`${p.nickname} 打出了【无懈可击】！`);
            // Jizhi triggers on wuxie
            const useEvt = this.ctx.createEvent("useCard", false);
            useEvt.player = p;
            useEvt.card = wCard;
            await this.skills.runTriggers("useCard", useEvt, this);

            this.ctx.ui.discardPile.appendChild(wCard);
            keepAsking = true;
            break; // Restart counter-window so anyone can counter THIS wuxie!
          }
        }
      }
    }

    return cancelled;
  }

  async equipCard(player: PlayerEntity, card: CardEntity): Promise<void> {
    if (card.subtype) {
      const existing = player.getCards("e").find((e) => e.subtype === card.subtype);
      if (existing) {
        this.ctx.ui.discardPile.appendChild(existing);
        await this.fireLoseEquipTrigger(player, [existing]);
      }
    }
    player.addEquipCard(card);
    this.emitVisual({
      type: "card_move",
      fromPlayerId: player.playerId,
      fromZone: "hand",
      toPlayerId: player.playerId,
      toZone: "equip",
      count: 1,
      cards: [card.toSnapshot()],
    });
  }

  async draw(player: PlayerEntity, count: number): Promise<CardEntity[]> {
    if (!player.alive || count <= 0) return [];
    const drawn = this.pullFromDrawPile(count);
    for (const c of drawn) {
      player.addHandCard(c);
    }
    if (drawn.length > 0) {
      this.emitVisual({
        type: "card_move",
        fromPlayerId: null,
        fromZone: "drawPile",
        toPlayerId: player.playerId,
        toZone: "hand",
        count: drawn.length,
      });
    }
    return drawn;
  }

  async discard(player: PlayerEntity, cards: CardEntity[]): Promise<void> {
    if (cards.length === 0) return;
    let lostHand = false;
    const lostEquips: CardEntity[] = [];
    for (const c of cards) {
      if (c.parentNode === player.node.handcards1) lostHand = true;
      if (c.parentNode === player.node.equips) lostEquips.push(c);
      this.ctx.ui.discardPile.appendChild(c);
    }
    this.emitVisual({
      type: "card_move",
      fromPlayerId: player.playerId,
      fromZone: lostEquips.length > 0 ? "equip" : "hand",
      toPlayerId: null,
      toZone: "discardPile",
      count: cards.length,
      cards: cards.map((c) => c.toSnapshot()),
    });
    if (lostHand) {
      const duCount = cards.filter((c) => c.name === "du").length;
      if (duCount > 0 && player.alive && !this._gameOver) {
        this.log(`${player.nickname} 弃置了 ${duCount} 张【毒】，失去 ${duCount} 点体力！`);
        await this.loseHp(player, duCount);
      }
      await this.fireLoseHandTrigger(player);
    }
    if (lostEquips.length > 0) await this.fireLoseEquipTrigger(player, lostEquips);
  }

  async gain(
    player: PlayerEntity,
    cards: CardEntity[],
    fromPlayer: PlayerEntity | null = null
  ): Promise<void> {
    if (cards.length === 0) return;
    let lostHand = false;
    const lostEquips: CardEntity[] = [];
    for (const c of cards) {
      if (fromPlayer && c.parentNode === fromPlayer.node.handcards1) lostHand = true;
      if (fromPlayer && c.parentNode === fromPlayer.node.equips) lostEquips.push(c);
      player.addHandCard(c);
    }
    this.emitVisual({
      type: "card_move",
      fromPlayerId: fromPlayer?.playerId ?? null,
      fromZone: fromPlayer ? (lostEquips.length > 0 ? "equip" : "hand") : "table",
      toPlayerId: player.playerId,
      toZone: "hand",
      count: cards.length,
    });
    if (fromPlayer && lostHand) await this.fireLoseHandTrigger(fromPlayer);
    if (fromPlayer && lostEquips.length > 0) await this.fireLoseEquipTrigger(fromPlayer, lostEquips);
  }

  async link(target: PlayerEntity, state?: boolean): Promise<void> {
    if (!target.alive) return;
    const next = state === undefined ? !target.linked : state;
    if (target.linked === next) return;
    target.linked = next;
    this.log(`${target.nickname} ${next ? "横置（铁索连环）" : "重置（解除连环）"}`);
    this.notifyState();
  }

  async turnOver(target: PlayerEntity): Promise<void> {
    if (!target.alive) return;
    target.turnedOver = !target.turnedOver;
    this.log(`${target.nickname} 将武将牌翻面（${target.turnedOver ? "背面朝上" : "正面朝上"}）`);
    this.notifyState();
  }

  async recast(player: PlayerEntity, card: CardEntity): Promise<void> {
    if (!player.alive) return;
    await this.discard(player, [card]);
    await this.draw(player, 1);
  }

  async damage(
    target: PlayerEntity,
    amount: number,
    source: PlayerEntity | null = null,
    nature: CardNature = "",
    card: CardEntity | null = null,
    options?: { notLink?: boolean }
  ): Promise<void> {
    if (!target.alive || amount <= 0 || this._gameOver) return;

    const evt = this.ctx.createEvent("damage", false);
    evt.player = target;
    evt.target = target;
    evt.source = source ?? undefined;
    evt.num = amount;
    evt.nature = nature;
    evt.card = card ?? undefined;

    await this.skills.runTriggers("damageBefore", evt, this);
    if (evt._cancelled || evt.finished || !target.alive || this._gameOver) return;

    let dmgCalc = Number(evt.num ?? amount);
    if (card && card.type === "trick" && this.hasSkill(target, "equip_yinfengyi") && !this.isArmorIgnored(target, evt)) {
      dmgCalc += 1;
      this.log(`${target.nickname} 的【引蜂衣】令此次锦囊伤害 +1！`);
    }
    const finalAmount = Math.max(0, dmgCalc);
    if (finalAmount === 0) return;

    const shouldPropagateLink =
      !options?.notLink &&
      target.linked &&
      (nature === "fire" || nature === "thunder");

    if (shouldPropagateLink) {
      target.linked = false;
    }

    if (source) {
      this.ai.recordHostileAction(source, target);
      this.setTurnFlag(source, "dealtDamageThisTurn", true);
    }

    target.hp -= finalAmount;
    const natureLabel = nature === "fire" ? "火焰" : nature === "thunder" ? "雷电" : "";
    this.emitVisual({
      type: "damage",
      sourceId: source?.playerId ?? null,
      targetId: target.playerId,
      amount: finalAmount,
      ...(nature ? { nature } : {}),
    });
    this.log(
      `${target.nickname} 受到 ${source ? source.nickname + " 的" : ""}${finalAmount} 点${natureLabel}伤害（剩余体力 ${target.hp}/${target.maxHp}）`
    );
    this.notifyState();

    if (target.hp <= 0) {
      await this.resolveDying(target, source);
    }

    if (target.alive && !this._gameOver) {
      await this.skills.runTriggers("damageAfter", evt, this);
    }

    if (shouldPropagateLink && !this._gameOver) {
      const chainTargets = this.clockwiseAliveFrom(target).filter(
        (p) => p !== target && p.alive && p.linked
      );
      for (const ct of chainTargets) {
        if (!ct.alive || !ct.linked || this._gameOver) continue;
        ct.linked = false;
        this.log(`【铁索连环】传导 ${finalAmount} 点${natureLabel}伤害至 ${ct.nickname}！`);
        await this.damage(ct, finalAmount, source, nature, card, { notLink: true });
      }
    }
  }

  async loseHp(target: PlayerEntity, amount: number): Promise<void> {
    if (!target.alive || amount <= 0 || this._gameOver) return;
    target.hp -= amount;
    this.log(`${target.nickname} 失去了 ${amount} 点体力（剩余 ${target.hp}/${target.maxHp}）`);
    this.notifyState();
    if (target.hp <= 0) {
      await this.resolveDying(target, null);
    }
    if (target.alive && !this._gameOver) {
      const evt = this.ctx.createEvent("loseHpAfter", false);
      evt.player = target;
      evt.num = amount;
      await this.skills.runTriggers("loseHpAfter", evt, this);
    }
  }

  async recover(
    target: PlayerEntity,
    amount: number,
    source: PlayerEntity | null = null
  ): Promise<void> {
    if (!target.alive || amount <= 0 || target.hp >= target.maxHp) return;

    const evt = this.ctx.createEvent("recover", false);
    evt.player = target;
    evt.target = target;
    evt.source = source ?? undefined;
    evt.num = amount;

    await this.skills.runTriggers("recoverBefore", evt, this);
    const finalAmt = Math.min(target.maxHp - target.hp, Number(evt.num ?? amount));
    if (finalAmt <= 0) return;

    target.hp += finalAmt;
    if (source && source !== target) {
      this.ai.recordHelpfulAction(source, target);
    }
    this.emitVisual({
      type: "recover",
      sourceId: source?.playerId ?? null,
      targetId: target.playerId,
      amount: finalAmt,
    });
    this.log(`${target.nickname} 回复了 ${finalAmt} 点体力（当前 ${target.hp}/${target.maxHp}）`);
    this.notifyState();
  }

  private async resolveDying(target: PlayerEntity, killer: PlayerEntity | null): Promise<void> {
    this.log(`${target.nickname} 进入濒死状态！`);
    const dyingEvt = this.ctx.createEvent("dyingBefore", false);
    dyingEvt.player = target;
    await this.skills.runTriggers("dyingBefore", dyingEvt, this);
    if (target.hp > 0 || !target.alive || this._gameOver) return;

    const cur = this.currentPlayer;
    const wanshaActive = Boolean(cur && cur.alive && this.hasSkill(cur, "wansha"));
    const order = this.clockwiseAliveFrom(cur ?? target);

    for (const savior of order) {
      if (wanshaActive && savior !== target && savior !== cur) {
        continue;
      }
      while (target.hp <= 0 && savior.alive && !this._gameOver) {
        if (savior.isAI && savior !== target && this.ai.getAttitude(savior, target, this) <= 0) {
          break;
        }
        // Self-rescue with Jiu (酒)
        if (savior === target) {
          const jius = savior.getCards("h").filter((c) => c.name === "jiu");
          if (jius.length > 0) {
            const useJiu = await this.askBool(savior, "濒死！是否使用【酒】自救（回复1点体力）？", "jiu");
            if (useJiu) {
              await this.discard(savior, [jius[0]!]);
              await this.recover(target, 1, savior);
              continue;
            }
          }
        }
        const resp = await this.askChooseToRespond(
          savior,
          "tao",
          `${target.nickname} 濒死！是否使用【桃】救援？`
        );
        if (!resp.responded) break;
        await this.recover(target, 1, savior);
      }
      if (target.hp > 0) break;
    }

    if (target.hp <= 0) {
      await this.die(target, killer);
    }
  }

  private async die(target: PlayerEntity, killer: PlayerEntity | null): Promise<void> {
    target.alive = false;
    target.identityShown = true;

    // Move player from alive list to dead list
    const idx = this.ctx.game.players.indexOf(target);
    if (idx !== -1) {
      this.ctx.game.players.splice(idx, 1);
      this.ctx.game.dead.push(target);
    }

    const dieEvt = this.ctx.createEvent("dieBefore", false);
    dieEvt.player = target;
    dieEvt.target = target;
    dieEvt.source = killer ?? undefined;
    await this.skills.runTriggers("dieBefore", dieEvt, this);

    // Discard all hand, equip, and judge cards (preserving full deck conservation)
    const allCards = target.getCards("hej");
    for (const c of allCards) {
      this.ctx.ui.discardPile.appendChild(c);
    }

    this.emitVisual({
      type: "die",
      playerId: target.playerId,
      killerId: killer?.playerId ?? null,
      revealedIdentity: target.identity,
    });
    this.log(`${target.nickname}（身份：${target.identity}）阵亡！`);
    this.notifyState();

    // Check victory conditions immediately
    if (this.checkWinCondition()) {
      return;
    }

    // Death rewards / penalties
    if (killer && killer.alive) {
      if (target.identity === "fan") {
        this.log(`${killer.nickname} 击杀反贼，摸 3 张牌！`);
        await this.draw(killer, 3);
      } else if (target.identity === "zhong" && killer.identity === "zhu") {
        this.log(`主公 ${killer.nickname} 误杀忠臣，弃置所有手牌与装备！`);
        const toDrop = killer.getCards("he");
        if (toDrop.length > 0) {
          await this.discard(killer, toDrop);
        }
      }
    }
    this.notifyState();
  }

  checkWinCondition(): boolean {
    const alive = this.alivePlayers;
    const lordAlive = alive.some((p) => p.identity === "zhu");
    const rebelsAlive = alive.some((p) => p.identity === "fan");
    const renegadesAlive = alive.some((p) => p.identity === "nei");

    if (!lordAlive) {
      if (alive.length === 1 && alive[0]!.identity === "nei") {
        this.endGame("nei");
      } else {
        this.endGame("fan");
      }
      return true;
    }

    if (!rebelsAlive && !renegadesAlive) {
      this.endGame("zhu");
      return true;
    }

    return false;
  }

  private endGame(winner: string): void {
    this._gameOver = true;
    this.ctx._status.winner = winner;
    this.ctx._status.phase = "gameOver";
    for (const p of this.players) {
      p.identityShown = true;
    }
    const label =
      winner === "zhu"
        ? "主公与忠臣获胜！"
        : winner === "fan"
          ? "反贼获胜！"
          : winner === "nei"
            ? "内奸获胜！"
            : "平局";
    this.log(`=== 游戏结束：${label} ===`);
    this.notifyState();
  }

  async judge(
    player: PlayerEntity,
    reason: string,
    predicate: (card: CardEntity) => boolean
  ): Promise<{ card: CardEntity; success: boolean }> {
    const [top] = this.pullFromDrawPile(1);
    if (!top) {
      throw new Error("Draw pile exhausted during judge");
    }
    this.ctx.ui.special.appendChild(top);

    const evt = this.ctx.createEvent("judge", false);
    evt.player = player;
    evt.judgeCard = top;
    evt.judgeCardTaken = false;

    // Retrial window (司马懿 鬼才)
    await this.skills.runTriggers("judgeRetrial", evt, this);

    const finalCard = evt.judgeCard as CardEntity;
    const success = predicate(finalCard);

    this.emitVisual({
      type: "judge",
      playerId: player.playerId,
      card: finalCard.toSnapshot(),
      reason,
      success,
    });
    this.log(
      `${player.nickname} 判定【${reason}】：${getCardZhName(finalCard.name)} (${finalCard.suit} ${finalCard.number}) → ${success ? "生效" : "未生效"}`
    );

    // judgeAfter window (郭嘉 天妒)
    await this.skills.runTriggers("judgeAfter", evt, this);

    if (!evt.judgeCardTaken && finalCard.parentNode === this.ctx.ui.special) {
      this.ctx.ui.discardPile.appendChild(finalCard);
    }

    return { card: finalCard, success };
  }

  // ==================== CHOICE HELPERS ====================

  async askBool(player: PlayerEntity, prompt: string, _skillId?: string): Promise<boolean> {
    const res = await this.requestPlayerChoice(player, {
      kind: "chooseBool",
      prompt,
      forced: false,
      controls: ["确定", "取消"],
    });
    return res.confirmed && res.control !== "取消";
  }

  async askChooseCard(
    player: PlayerEntity,
    candidates: CardEntity[],
    range: [number, number],
    prompt: string,
    forced: boolean
  ): Promise<CardEntity[]> {
    if (candidates.length === 0) return [];
    const res = await this.requestPlayerChoice(player, {
      kind: "chooseCard",
      prompt,
      forced,
      candidateCardIds: candidates.map((c) => c.cardId),
      candidateCards: candidates.map((c) => c.toSnapshot()),
      selectCardRange: range,
    });
    if (!res.confirmed) return [];
    const ids = new Set(res.cardIds ?? []);
    return candidates.filter((c) => ids.has(c.cardId));
  }

  async askChooseTarget(
    player: PlayerEntity,
    candidates: PlayerEntity[],
    range: [number, number],
    prompt: string,
    forced: boolean
  ): Promise<PlayerEntity[]> {
    if (candidates.length === 0) return [];
    const res = await this.requestPlayerChoice(player, {
      kind: "chooseTarget",
      prompt,
      forced,
      candidateTargetIds: candidates.map((p) => p.playerId),
      selectTargetRange: range,
    });
    if (!res.confirmed) return [];
    const ids = new Set(res.targetIds ?? []);
    return candidates.filter((p) => ids.has(p.playerId));
  }

  async askChooseControl(
    player: PlayerEntity,
    controls: string[],
    prompt: string,
    forced = true
  ): Promise<string | null> {
    const res = await this.requestPlayerChoice(player, {
      kind: "chooseControl",
      prompt,
      forced,
      controls,
    });
    return res.confirmed ? (res.control ?? controls[0] ?? null) : null;
  }

  async askChooseToRespond(
    player: PlayerEntity,
    cardName: "sha" | "shan" | "tao",
    prompt: string,
    ignoreArmor = false
  ): Promise<{ responded: boolean; card?: CardEntity; rawCards?: CardEntity[] }> {
    // 1. Bagua Zhen (八卦阵) or Wolong Bazhen (八阵) for Shan
    const hasBazhen = this.hasSkill(player, "bazhen") && !player.getCards("e").some((e) => e.subtype === "equip2");
    if (cardName === "shan" && !ignoreArmor && (this.hasSkill(player, "equip_bagua") || hasBazhen)) {
      const useBagua = await this.askBool(player, "是否发动【八卦阵】进行判定？", "equip_bagua");
      if (useBagua) {
        this.emitSkillTrigger(player, "equip_bagua");
        const jRes = await this.judge(player, "bagua", (c) => isRedSuit(c.suit));
        if (jRes.success) {
          return { responded: true };
        }
      }
    }

    // 2. Lord skills: Hujia (护驾) / Jijiang (激将)
    if (cardName === "shan" && this.hasSkill(player, "hujia") && player.identity === "zhu") {
      const weiAllies = this.alivePlayers.filter((p) => p !== player && p.group === "wei");
      if (weiAllies.length > 0) {
        const useHujia = await this.askBool(player, "是否发动主公技【护驾】？", "hujia");
        if (useHujia) {
          this.emitSkillTrigger(player, "hujia");
          for (const ally of weiAllies) {
            if (ally.isAI && this.ai.getAttitude(ally, player, this) <= 0) continue;
            const allyResp = await this.askChooseToRespond(
              ally,
              "shan",
              `【护驾】是否为主公 ${player.nickname} 打出一张【闪】？`
            );
            if (allyResp.responded) return allyResp;
          }
        }
      }
    }

    // 3. Direct hand cards + ViewAs skills (武圣, 倾国, 龙胆, 丈八蛇矛, 急救)
    const directCards = player.getCards("h").filter((c) => c.name === cardName);
    const viewAsSkills = this.skills.getViewAsSkills(player, "chooseToRespond", cardName, this);
    if (cardName === "tao") {
      for (const s of this.skills.getViewAsSkills(player, "chooseToUse", "tao", this)) {
        if (!viewAsSkills.includes(s)) viewAsSkills.push(s);
      }
    }

    if (directCards.length === 0 && viewAsSkills.length === 0) {
      return { responded: false };
    }

    const res = await this.requestPlayerChoice(player, {
      kind: "chooseToRespond",
      prompt,
      forced: false,
      candidateCardIds: directCards.map((c) => c.cardId),
      selectCardRange: [0, 1],
      candidateSkills: viewAsSkills.map((s) => s.id),
    });

    if (!res.confirmed) {
      return { responded: false };
    }

    if (res.skill) {
      const skillDef = viewAsSkills.find((s) => s.id === res.skill);
      if (skillDef) {
        const min = skillDef.selectCard?.[0] ?? 1;
        const cands = player
          .getCards("he")
          .filter((c) => !skillDef.filterCard || skillDef.filterCard(c, player, this));
        if (cands.length >= min) {
          const picked = await this.askChooseCard(
            player,
            cands,
            [min, min],
            `【${skillDef.name}】请选择 ${min} 张牌当作【${getCardZhName(cardName)}】`,
            false
          );
          if (picked.length === min) {
            this.emitSkillTrigger(player, skillDef.id);
            await this.discard(player, picked);
            const virtualCard = new CardEntity({
              cardId: `virtual_${skillDef.id}_${Date.now()}`,
              name: cardName,
              suit: picked.length === 1 ? picked[0]!.suit : "none",
              number: picked.length === 1 ? picked[0]!.number : 0,
              type: "basic",
            });
            return { responded: true, card: virtualCard, rawCards: [] };
          }
        }
      }
      return { responded: false };
    }

    const chosenId = res.cardIds?.[0];
    const chosenCard = directCards.find((c) => c.cardId === chosenId);
    if (!chosenCard) return { responded: false };

    await this.discard(player, [chosenCard]);
    if (cardName === "shan" && player.alive && !this._gameOver) {
      const sEvt = this.ctx.createEvent("useShan", false);
      sEvt.player = player;
      await this.skills.runTriggers("useShan", sEvt, this);
    }
    return { responded: true, card: chosenCard, rawCards: [] };
  }

  private async requestPlayerChoice(
    player: PlayerEntity,
    input: {
      kind:
        | "chooseCharacter"
        | "chooseToUse"
        | "chooseToRespond"
        | "chooseCard"
        | "chooseTarget"
        | "chooseCardTarget"
        | "chooseButton"
        | "chooseControl"
        | "chooseBool";
      prompt: string;
      forced: boolean;
      candidateCardIds?: string[];
      candidateCards?: ReturnType<CardEntity["toSnapshot"]>[];
      selectCardRange?: [number, number];
      candidateTargetIds?: string[];
      selectTargetRange?: [number, number];
      candidateSkills?: string[];
      buttons?: ChoiceCandidateButton[];
      selectButtonRange?: [number, number];
      controls?: string[];
    }
  ): Promise<ChoiceResponse> {
    return this.bridge.requestChoice(
      {
        roomId: this.ctx.roomId,
        playerId: player.playerId,
        ...input,
      },
      player.isAI || !player.connected
    );
  }

  // ==================== DISTANCE, RANGE, MODS & PILES ====================

  getDistance(from: PlayerEntity, to: PlayerEntity): number {
    if (from === to) return 0;
    const base = this.ctx.get.distance(from, to);
    if (!Number.isFinite(base)) return Infinity;
    return this.skills.applyDistanceMods(from, to, base, this);
  }

  getAttackRange(player: PlayerEntity): number {
    const weapon = player.getCards("e").find((e) => e.subtype === "equip1");
    const base = weapon ? (ALL_CARD_META[weapon.name]?.attackRange ?? 1) : 1;
    return this.skills.applyAttackRangeMods(player, base, this);
  }

  inRange(from: PlayerEntity, to: PlayerEntity): boolean {
    if (from === to) return false;
    return this.getDistance(from, to) <= this.getAttackRange(from);
  }

  getMaxHandcard(player: PlayerEntity): number {
    return this.skills.applyMaxHandcardMods(player, Math.max(0, player.hp), this);
  }

  getCardUsable(player: PlayerEntity, cardName: string): number {
    const base = cardName === "sha" ? 1 : 999;
    return this.skills.applyCardUsableMods(cardName, player, base, this);
  }

  isArmorIgnored(_target: PlayerEntity, event?: GameEvent): boolean {
    return Boolean(event?.ignoreArmor);
  }

  canTarget(card: CardEntity, player: PlayerEntity, target: PlayerEntity): boolean {
    if (!target.alive) return false;
    if (!this.skills.checkTargetEnabled(card, player, target, this)) {
      return false;
    }
    if (this.skills.checkTargetInRangeOverride(card, player, target, this)) {
      return true;
    }
    if (card.name === "sha") {
      return this.inRange(player, target);
    }
    if (card.name === "shunshou" || card.name === "bingliang") {
      return this.getDistance(player, target) <= 1;
    }
    return true;
  }

  hasSkill(player: PlayerEntity, skillId: string): boolean {
    return this.skills.hasSkill(player, skillId, this);
  }

  getPlayerSkills(player: PlayerEntity): SkillDefinition[] {
    return this.skills.getPlayerSkills(player, this);
  }

  getSkillUsage(player: PlayerEntity, skillId: string): number {
    return this.skillUsageThisTurn.get(`${player.playerId}:${skillId}`) ?? 0;
  }

  incrementSkillUsage(player: PlayerEntity, skillId: string): void {
    const key = `${player.playerId}:${skillId}`;
    this.skillUsageThisTurn.set(key, (this.skillUsageThisTurn.get(key) ?? 0) + 1);
  }

  setTurnFlag(player: PlayerEntity, key: string, value: unknown): void {
    let map = this.turnFlags.get(player.playerId);
    if (!map) {
      map = new Map();
      this.turnFlags.set(player.playerId, map);
    }
    map.set(key, value);
  }

  getTurnFlag<T = unknown>(player: PlayerEntity, key: string): T | undefined {
    return this.turnFlags.get(player.playerId)?.get(key) as T | undefined;
  }

  skipPhase(player: PlayerEntity, phaseName: string): void {
    let set = this.skippedPhases.get(player.playerId);
    if (!set) {
      set = new Set();
      this.skippedPhases.set(player.playerId, set);
    }
    set.add(phaseName);
  }

  private resetTurnState(player: PlayerEntity): void {
    this.shaUsedThisTurn.set(player.playerId, 0);
    player.jiuActive = false;
    player.jiuUsedThisTurn = 0;
    this.turnFlags.delete(player.playerId);
    for (const key of Array.from(this.skillUsageThisTurn.keys())) {
      if (key.startsWith(`${player.playerId}:`)) {
        this.skillUsageThisTurn.delete(key);
      }
    }
  }

  private pullFromDrawPile(count: number): CardEntity[] {
    const result: CardEntity[] = [];
    for (let i = 0; i < count; i++) {
      if (this.ctx.getDrawPileCards().length === 0) {
        this.reshuffleDiscardIntoDraw();
      }
      const next = this.ctx.ui.cardPile.firstChild;
      if (!next || !(next instanceof CardEntity)) {
        break;
      }
      next.remove();
      result.push(next);
    }
    return result;
  }

  private reshuffleDiscardIntoDraw(): void {
    const discarded = this.ctx.getDiscardPileCards();
    if (discarded.length === 0) return;
    const shuffled = shuffle(discarded);
    for (const card of shuffled) {
      this.ctx.ui.cardPile.appendChild(card);
    }
    this.log(`牌堆已空，重新洗入 ${shuffled.length} 张弃牌`);
  }

  peekDrawPile(count: number): CardEntity[] {
    const pulled = this.pullFromDrawPile(count);
    for (const c of pulled) {
      this.ctx.ui.special.appendChild(c);
    }
    return pulled;
  }

  putOnDrawPileTop(cards: CardEntity[]): void {
    for (let i = cards.length - 1; i >= 0; i--) {
      this.ctx.ui.cardPile.insertBefore(cards[i]!, this.ctx.ui.cardPile.firstChild);
    }
  }

  putOnDrawPileBottom(cards: CardEntity[]): void {
    for (const c of cards) {
      this.ctx.ui.cardPile.appendChild(c);
    }
  }

  private clockwiseAliveFrom(start: PlayerEntity): PlayerEntity[] {
    const alive = this.alivePlayers;
    const idx = alive.indexOf(start);
    if (idx === -1) return alive;
    return [...alive.slice(idx), ...alive.slice(0, idx)];
  }

  private async fireLoseHandTrigger(player: PlayerEntity): Promise<void> {
    if (!player.alive || this._gameOver) return;
    const evt = this.ctx.createEvent("loseHandAfter", false);
    evt.player = player;
    await this.skills.runTriggers("loseHandAfter", evt, this);
  }

  private async fireLoseEquipTrigger(player: PlayerEntity, lostCards: CardEntity[] = []): Promise<void> {
    if (!player.alive || this._gameOver) return;
    for (const lc of lostCards) {
      if (lc.name === "baiyin" && player.hp < player.maxHp) {
        this.log(`${player.nickname} 失去【白银狮子】，回复 1 点体力！`);
        await this.recover(player, 1, player);
      }
      if (lc.name === "tianjitu") {
        const need = 5 - player.getCards("h").length;
        if (need > 0) {
          this.log(`${player.nickname} 失去【天机图】，将手牌摸至 5 张！`);
          await this.draw(player, need);
        }
      }
    }
    const evt = this.ctx.createEvent("loseEquipAfter", false);
    evt.player = player;
    await this.skills.runTriggers("loseEquipAfter", evt, this);
  }

  private setPhase(phase: GamePhase, player: PlayerEntity | null): void {
    this.ctx._status.phase = phase;
    if (player) {
      this.ctx._status.currentPlayer = player;
      this.emitVisual({
        type: "phase_change",
        playerId: player.playerId,
        phase,
        roundNumber: this.ctx._status.roundNumber,
      });
    }
    this.ctx.nextSeq();
  }

  emitSkillTrigger(player: PlayerEntity, skillId: string, targets?: PlayerEntity[]): void {
    const skillName = this.skills.get(skillId)?.name ?? skillId;
    this.emitVisual({
      type: "skill_trigger",
      playerId: player.playerId,
      skillId,
      skillName,
      ...(targets ? { targetIds: targets.map((t) => t.playerId) } : {}),
    });
    this.log(`${player.nickname} 发动了技能【${skillName}】`);
  }

  log(text: string): void {
    this.emitVisual({
      type: "log_text",
      text,
    });
  }

  private emitVisual(
    ev:
      | Omit<Extract<VisualEvent, { type: "card_move" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "use_card" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "damage" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "recover" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "die" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "phase_change" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "skill_trigger" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "judge" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "target_line" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "audio_cue" }>, "eventId" | "seq" | "timestamp">
      | Omit<Extract<VisualEvent, { type: "log_text" }>, "eventId" | "seq" | "timestamp">
  ): void {
    const seq = this.ctx.nextSeq();
    const full = {
      ...ev,
      eventId: `ev_${seq}_${Math.random().toString(36).slice(2, 7)}`,
      seq,
      timestamp: Date.now(),
    } as VisualEvent;
    this.ctx.emitVisualEvent(full);
  }

  private notifyState(): void {
    this.onStateChange?.();
  }

  auditCardConservation(): CardConservationAudit {
    const expectedIds = new Set(this.deckCards.map((c) => c.cardId));
    const foundCounts = new Map<string, number>();

    const record = (cards: CardEntity[]) => {
      for (const c of cards) {
        foundCounts.set(c.cardId, (foundCounts.get(c.cardId) ?? 0) + 1);
      }
    };

    const drawPile = this.ctx.getDrawPileCards();
    const discardPile = this.ctx.getDiscardPileCards();
    const processing = this.ctx.ui.special.childNodes.filter(
      (n): n is CardEntity => n instanceof CardEntity
    );

    record(drawPile);
    record(discardPile);
    record(processing);

    let handsCount = 0;
    let equipsCount = 0;
    let judgesCount = 0;
    for (const p of this.players) {
      const h = p.getCards("h");
      const e = p.getCards("e");
      const j = p.getCards("j");
      handsCount += h.length;
      equipsCount += e.length;
      judgesCount += j.length;
      record(h);
      record(e);
      record(j);
    }

    const missingIds: string[] = [];
    for (const id of expectedIds) {
      if (!foundCounts.has(id)) missingIds.push(id);
    }
    const duplicateIds: string[] = [];
    let totalFound = 0;
    for (const [id, cnt] of foundCounts.entries()) {
      totalFound += cnt;
      if (cnt > 1) duplicateIds.push(id);
    }

    return {
      totalExpected: expectedIds.size,
      totalFound,
      missingIds,
      duplicateIds,
      zoneCounts: {
        drawPile: drawPile.length,
        discardPile: discardPile.length,
        processing: processing.length,
        hands: handsCount,
        equips: equipsCount,
        judges: judgesCount,
      },
    };
  }
}
