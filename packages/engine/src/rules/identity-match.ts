import type {
  CardNature,
  CardSuit,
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
import type { MatchEngineApi, SkillDefinition, SkillEnable } from "../skill/types.js";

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
    stored: number;
    expansions: number;
  };
}

interface CardPlay {
  card: CardEntity;
  rawCards: CardEntity[];
  skill?: SkillDefinition;
}

interface CardResponse {
  responded: boolean;
  card?: CardEntity;
  rawCards?: CardEntity[];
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
  private readonly materials = new WeakMap<CardEntity,CardEntity[]>();
  private readonly resolvingDeaths = new Set<string>();
  private virtualCardSeq = 0;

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
    for (let i = 0; i < alive.length; i++) {
      const p = alive[i]!;
      p.identity = dist[i]!;
      p.identityShown = alive.length === 2 || p.identity === "zhu";
    }
  }

  applyCharacter(player: PlayerEntity, charDef: CharacterDefinition, playerCount: number): void {
    player.character = charDef.id;
    player.group = charDef.group;
    player.hujia = charDef.hujia ?? 0;
    player.sex = charDef.sex;
    const lordBonus = player.identity === "zhu" && playerCount > 4 ? 1 : 0;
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

    // 1. Lord picks first (includes enabled Lord generals + 3 random)
    const lordGenerals = pool.filter((c) => c.isZhugong);
    const extraForLord = pool.filter((c) => !c.isZhugong).slice(0, 3);
    const lordCandidates = [...lordGenerals, ...extraForLord];

    const lordChar = await this.askChooseCharacter(lord, lordCandidates);
    used.add(lordChar.id);
    this.applyCharacter(lord, lordChar, alive.length);
    this.log(`主公 ${lord.nickname} 选择了武将【${lordChar.zhName}】`);
    this.notifyState();

    // Only a chosen general leaves the pool. Unchosen alternatives can be offered again.
    // Small expansion-only tables borrow distinct standard generals when exhausted.
    for (const p of this.clockwiseAliveFrom(lord).slice(1)) {
      if (this._gameOver) return;
      const available = pool.filter((c) => !used.has(c.id));
      const candidates = available.length ? available : buildCharacterPool(["standard"]).filter((c) => !used.has(c.id));
      const chosen = await this.askChooseCharacter(p, shuffle(candidates).slice(0, p.identity === "nei" ? 5 : p.identity === "zhong" ? 4 : 3));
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
    if (this._gameOver) return null;

    // Initial 4-card draw for each player
    for (const p of this.alivePlayers) {
      await this.draw(p, 4);
    }
    this.ctx._status.gameDrawed = true;
    this.notifyState();

    // Phase loop starting from Lord clockwise
    const lord = this.alivePlayers.find((p) => p.identity === "zhu") ?? this.alivePlayers[0]!;
    // A round is a circuit from the lord's seat, not a wrap at seat zero.
    const order = this.clockwiseAliveFrom(lord);
    for (let round = 1; round <= this.maxRounds && !this._gameOver; round++) {
      this.ctx._status.roundNumber = round;
      for (const p of order) {
        if (this._gameOver) break;
        if (p.alive) {
          await this.runTurn(p);
          p.jiuActive = false;
        }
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

    this.resetTurnState(player);
    if (player.turnedOver) {
      this.ctx._status.currentPlayer = player;
      await this.turnOver(player);
      this.log(`=== 第 ${this.roundNumber} 轮：${player.nickname} 翻回正面，跳过本回合 ===`);
      this.notifyState();
      return;
    }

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
      const judgeName = jCard.viewAs ?? jCard.name;
      delete jCard.viewAs;
      // Move judge card to processing pile
      this.ctx.ui.special.appendChild(jCard);
      const cancelled = await this.askWuxie(judgeName, player, player, [jCard]);
      if (cancelled) {
        if (judgeName === "shandian") {
          this.passShandian(player, jCard);
        } else {
          this.ctx.ui.discardPile.appendChild(jCard);
        }
        continue;
      }

      if (judgeName === "lebu") {
        const res = await this.judge(player, "lebu", (c) => c.suit !== "heart");
        this.ctx.ui.discardPile.appendChild(jCard);
        if (res.success) {
          this.log(`${player.nickname} 的【乐不思蜀】判定生效，跳过出牌阶段！`);
          this.skipPhase(player, "phaseUse");
        } else {
          this.log(`${player.nickname} 的【乐不思蜀】判定为红桃，未生效`);
        }
      } else if (judgeName === "bingliang") {
        const res = await this.judge(player, "bingliang", (c) => c.suit !== "club");
        this.ctx.ui.discardPile.appendChild(jCard);
        if (res.success) {
          this.log(`${player.nickname} 的【兵粮寸断】判定生效，跳过摸牌阶段！`);
          this.skipPhase(player, "phaseDraw");
        } else {
          this.log(`${player.nickname} 的【兵粮寸断】判定为梅花，未生效`);
        }
      } else if (judgeName === "shandian") {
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
      if (!next.getCards("j").some((c) => (c.viewAs ?? c.name) === "shandian")) {
        if (card.name !== "shandian") card.viewAs = "shandian";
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
        ...this.skills.getActivePhaseUseSkills(player, this).filter((s) => Boolean(s.activate)),
        ...this.skills.getViewAsSkills(player, "phaseUse", null, this).filter((s) => {
          const name = s.viewAs!.name;
          return this.isUsableHandCard(player, new CardEntity({ cardId: "preview", name, suit: "none", number: 0, type: ALL_CARD_META[name]?.type }));
        }),
      ];
      if (this.hasSkill(player,"jijiang") && !this.getTurnFlag(player,"jijiangFailed") &&
          this.alivePlayers.some((ally) => ally !== player && ally.group === "shu") &&
          this.isUsableHandCard(player, this.previewSha())) {
        activeSkills.push(this.skills.get("jijiang")!);
      }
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
          if (skillDef.id === "jijiang") {
            const selected = await this.resolveCardTargets(player, this.previewSha(), []);
            if (selected?.length) {
              const provided = await this.askShuForSha(player);
              if (provided?.card) await this.useCard(player, provided.card, selected, { rawCards: this.reusableMaterials(provided), skill: "jijiang" });
              else this.setTurnFlag(player, "jijiangFailed", true);
            }
            continue;
          }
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

  private virtualCard(name: string, materials: CardEntity[] = [], nature: CardNature = "", owner?: PlayerEntity): CardEntity {
    const only = materials.length === 1 ? materials[0] : undefined;
    const first = materials[0];
    const suitOf = (c: CardEntity) => owner ? this.getCardSuit(c, owner) : c.suit;
    const colorOf = (c: CardEntity) => {
      const suit = suitOf(c);
      return suit === c.suit ? c.color : isRedSuit(suit) ? "red" : suit === "none" ? "none" : "black";
    };
    const color = first && materials.every(c => colorOf(c) === colorOf(first)) ? colorOf(first) : "none";
    const meta = ALL_CARD_META[name];
    return new CardEntity({
      cardId: `virtual_${++this.virtualCardSeq}`,
      name, nature, color, suit: only ? suitOf(only) : "none", number: only?.number ?? 0,
      type: meta?.type, subtype: meta?.subtype,
    });
  }

  private async selectViewAsMaterials(player: PlayerEntity, skill: SkillDefinition): Promise<CardPlay | null> {
    if (!skill.viewAs || !player.alive || this._gameOver) return null;
    const [min, max] = skill.selectCard ?? [1, 1];
    const candidates = this.skills.getViewAsMaterials(player, skill, this);
    if (candidates.length < min) return null;
    const cards = max === 0 ? [] : await this.askChooseCard(
      player, candidates, [min, max],
      `【${skill.name}】请选择${min === max ? min : min + "–" + max}张牌当作【${getCardZhName(skill.viewAs.name)}】`,
      false
    );
    if (cards.length < min || (cards.length === 0 && max > 0)) return null;
    const stillEligible = this.skills.getViewAsMaterials(player, skill, this);
    if (!cards.every(c => stillEligible.includes(c))) return null;
    return { card: this.virtualCard(skill.viewAs.name, cards, skill.viewAs.nature, player), rawCards: cards, skill };
  }

  private async activateConversion(player: PlayerEntity, play: CardPlay, targets?: PlayerEntity[]): Promise<void> {
    if (!play.skill) return;
    if (play.skill.usable !== undefined) this.incrementSkillUsage(player, play.skill.id);
    this.emitSkillTrigger(player, play.skill.id, targets);
    await play.skill.payViewAs?.(this, player);
  }

  private async activateViewAsInPhaseUse(player: PlayerEntity, skillDef: SkillDefinition): Promise<void> {
    const play = await this.selectViewAsMaterials(player, skillDef);
    if (!play || !this.isUsableHandCard(player, play.card)) return;
    const targets = await this.resolveCardTargets(player, play.card, [], play.rawCards);
    if (targets === null) return;
    await this.activateConversion(player, play, targets);
    if (!player.alive || this._gameOver) return;
    await this.useCard(player, play.card, targets, { rawCards: play.rawCards, skill: skillDef.id });
  }

  private async selectCardPlay(
    player: PlayerEntity, names: readonly string[], context: SkillEnable, prompt: string,
    check?: (card: CardEntity) => boolean,
  ): Promise<CardPlay | null> {
    if (!player.alive || this._gameOver) return null;
    const direct = new Map<string, CardPlay>();
    for (const material of player.cardsForPlay()) {
      const card = this.effectiveCard(player, material);
      if (card && names.includes(card.name) && (!check || check(card))) {
        direct.set(material.cardId, { card, rawCards: [material] });
      }
    }
    const conversions = this.skills.getViewAsSkills(player, context, null, this).filter(skill =>
      names.includes(skill.viewAs!.name) && (!check || check(this.virtualCard(skill.viewAs!.name, [], skill.viewAs!.nature)))
    );
    if (!direct.size && !conversions.length) return null;
    const choice = await this.requestPlayerChoice(player, {
      kind: "chooseToRespond", prompt, forced: false,
      candidateCardIds: [...direct.keys()], selectCardRange: [conversions.length ? 0 : 1, 1],
      candidateSkills: conversions.map(skill => skill.id),
    });
    if (!choice.confirmed) return null;
    if (choice.skill) {
      const skill = conversions.find(item => item.id === choice.skill);
      const play = skill && await this.selectViewAsMaterials(player, skill);
      return play && (!check || check(play.card)) ? play : null;
    }
    return direct.get(choice.cardIds?.[0] ?? "") ?? null;
  }

  private reusableMaterials(response: CardResponse): CardEntity[] {
    // A supporting character responded first. Use its actual materials only if
    // another trigger did not already take them out of the public ordering area.
    return (response.rawCards ?? []).filter(c => c.parentNode === this.ctx.ui.discardPile || c.parentNode === this.ctx.ui.special);
  }

  private async finishResponse(
    player: PlayerEntity, play: CardPlay, mode: "respond" | "useCard",
    target?: PlayerEntity, respondTo: CardEntity[] = [], source?: PlayerEntity,
  ): Promise<void> {
    const { card, rawCards } = play;
    await this.activateConversion(player, play, target ? [target] : undefined);
    if (!player.alive || this._gameOver) return;
    const lostHand = rawCards.some(c => c.parentNode === player.node.handcards1);
    const lostEquip = rawCards.filter(c => c.parentNode === player.node.equips);
    for (const material of rawCards) this.ctx.ui.special.appendChild(material);
    this.materials.set(card, rawCards);
    const evt = this.ctx.createEvent(mode, false);
    evt.player = player;
    evt.target = target;
    evt.source = source;
    evt.targets = target ? [target] : [];
    evt.card = card;
    evt.cards = rawCards;
    evt.skill = play.skill?.id;
    evt.respondTo = respondTo;
    try {
      this.rememberPlayed(player, card);
      await this.yingbian(player, card, respondTo);
      this.emitVisual({
        type: "use_card", playerId: player.playerId, targetIds: target ? [target.playerId] : [],
        card: card.toSnapshot(), ...(play.skill ? { skill: play.skill.id } : {}),
      });
      this.log(`${player.nickname} ${mode === "useCard" ? "使用" : "打出"}了【${getCardZhName(card.name)}】`);
      await this.skills.runTriggers(mode, evt, this);
      if (lostHand) await this.fireLoseHandTrigger(player);
      if (lostEquip.length) await this.fireLoseEquipTrigger(player, lostEquip);
      if (card.name === "shan") await this.onResponded(player, card, play.skill?.id);
    } finally {
      for (const material of rawCards) {
        if (material.parentNode === this.ctx.ui.special) this.ctx.ui.discardPile.appendChild(material);
      }
    }
  }

  private getUsableHandCards(player: PlayerEntity): CardEntity[] {
    return player.cardsForPlay().filter((card) => this.isUsableHandCard(player, card));
  }

  /** Apply the printed condition and effect at play/response time, after losing materials. */
  private async yingbian(player:PlayerEntity, card:CardEntity, respondTo:CardEntity[] = []): Promise<Set<string>> {
    const tags = card.yingbianTags;
    if (!tags.length) return new Set();
    const first = !this.getTurnFlag(player,"usedTaggedYingbian");
    this.setTurnFlag(player,"usedTaggedYingbian",true);
    const hand = player.getCards("h").length;
    let ok = (first && this.hasSkill(player,"equip_tongque")) ||
      (tags.includes("yingbian_kongchao") && hand === 0) ||
      (tags.includes("yingbian_canqu") && player.hp === 1) ||
      (tags.includes("yingbian_fujia") && this.alivePlayers.every(p=>p.getCards("h").length<=hand));
    if (!ok && tags.includes("yingbian_zhuzhan")) {
      const kind = (c:CardEntity)=>c.type==="delay"?"trick":c.type;
      for (const ally of this.clockwiseAliveFrom(player).slice(1)) {
        if (ally.isAI && this.ai.getAttitude(ally,player,this)<=0) continue;
        const help=await this.askChooseCard(ally,ally.getCards("h").filter(c=>kind(c)===kind(card)),[1,1],
          `【应变·助战】是否弃置一张同类别牌帮助 ${player.nickname}？`,false);
        if (help[0]) { await this.discard(ally,help); ok=true;break; }
      }
    }
    if (!ok) return new Set();
    this.log(`${player.nickname} 的【${getCardZhName(card.name)}】触发应变`);
    if (tags.includes("yingbian_draw")) await this.draw(player,1);
    if (tags.includes("yingbian_gain")) {
      const inPlay=respondTo.filter(c=>c.parentNode===this.ctx.ui.special||c.parentNode===this.ctx.ui.discardPile);
      if (inPlay.length) await this.gain(player,inPlay);
    }
    return new Set(tags);
  }

  getCardSuit(card: CardEntity, owner: PlayerEntity): CardSuit {
    let suit = card.suit;
    for (const skill of this.getPlayerSkills(owner)) {
      if (skill.mod?.cardSuit) suit = skill.mod.cardSuit(card, suit, owner);
    }
    return suit;
  }

  private effectiveCard(player: PlayerEntity, raw: CardEntity): CardEntity | null {
    const suit = this.getCardSuit(raw, player);
    const inHand = raw.parentNode === player.node.handcards1 || (raw.parentNode instanceof CardEntity && raw.parentNode.name === "muniu");
    if (inHand && suit === "heart" && this.hasSkill(player, "wushen")) {
      return new CardEntity({...raw.toSnapshot(),name:"sha",suit,nature:"",type:"basic",subtype:undefined});
    }
    if (raw.name !== "suijiyingbian") return suit === raw.suit ? raw : new CardEntity({...raw.toSnapshot(), suit});
    const previous = player.lastBasicOrTrick;
    if (!previous || !ALL_CARD_META[previous.name]) return null;
    return new CardEntity({ ...raw.toSnapshot(), suit, name:previous.name,nature:previous.nature,type:ALL_CARD_META[previous.name]!.type,
      subtype:ALL_CARD_META[previous.name]!.subtype });
  }

  private rememberPlayed(player: PlayerEntity, card: CardEntity): void {
    const type = card.type ?? ALL_CARD_META[card.name]?.type;
    if ((type === "basic" || type === "trick") && card.name !== "suijiyingbian") {
      player.lastBasicOrTrick={name:card.name,nature:card.nature};
    }
  }

  private isUsableHandCard(player: PlayerEntity, raw: CardEntity): boolean {
    const card = this.effectiveCard(player, raw);
    if (!card) return false;
    const shaUsed = this.shaUsedThisTurn.get(player.playerId) ?? 0;
    const shaLimit = this.getCardUsable(player, "sha");

      switch (card.name) {
        case "shan":
        case "wuxie":
          return false;
        case "tao":
          return player.hp < player.maxHp;
        case "jiu":
          return player.jiuUsedThisTurn < 1 && !player.jiuActive;
        case "sha":
          if (shaUsed >= shaLimit && !(card.suit==="heart" && player.skills.includes("wushen"))) return false;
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
              !t.getCards("j").some((j) => (j.viewAs ?? j.name) === "bingliang")
          );
        case "wuzhong":
        case "wugu":
        case "nanman":
        case "wanjian":
        case "taoyuan":
        case "dongzhuxianji":
        case "chiling":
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
          return !player.getCards("j").some((j) => (j.viewAs ?? j.name) === "shandian");
        case "lebu":
          return this.alivePlayers.some(
            (t) =>
              t !== player &&
              this.canTarget(card, player, t) &&
              !t.getCards("j").some((j) => (j.viewAs ?? j.name) === "lebu")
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
  }

  private async resolveCardTargets(
    player: PlayerEntity,
    card: CardEntity,
    explicit: PlayerEntity[],
    rawCards?: CardEntity[],
  ): Promise<PlayerEntity[] | null> {
    const material = card;
    const effective = this.effectiveCard(player, card);
    if (!effective) return null;
    card = effective;
    if (
      (card.type === "equip" && card.name !== "huxinjing") ||
      card.name === "tao" ||
      card.name === "jiu" ||
      card.name === "wuzhong" ||
      card.name === "dongzhuxianji" ||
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
      if (!["huogong","huxinjing"].includes(card.name) && t === player) return false;
      if (!this.canTarget(card, player, t)) return false;
      if ((card.name === "guohe" || card.name === "shunshou" || card.name === "zhujinqiyuan") && t.getCards("hej").length === 0) {
        return false;
      }
      if ((card.name === "huogong" || card.name === "chuqibuyi") && t.getCards("h").length === 0) {
        return false;
      }
      if (card.name === "lebu" && t.getCards("j").some((j) => (j.viewAs ?? j.name) === "lebu")) {
        return false;
      }
      if (card.name === "bingliang" && t.getCards("j").some((j) => (j.viewAs ?? j.name) === "bingliang")) {
        return false;
      }
      if (card.name === "jiedao" && !t.getCards("e").some((e) => e.subtype === "equip1")) {
        return false;
      }
      return true;
    });

    if (candidates.length === 0) return null;

    // Fangtian Huaji: last hand card is Sha => up to 3 targets
    const isFangtian =
      card.name === "sha" &&
      this.hasSkill(player, "equip_fangtian") &&
      player.getCards("h").length > 0 &&
      player.getCards("h").every(c => (rawCards ?? [material]).includes(c));
    const canAddAdjacent = card.name === "sha" && candidates.some(t =>
      this.getPlayerSkills(player).some(skill => skill.mod?.extraShaTarget?.(player, t, this)));
    const maxTargets = Math.min(candidates.length, isFangtian ? 3 : canAddAdjacent ? 2 : 1);

    let chosen = [...new Set(explicit.filter((t) => candidates.includes(t)))].slice(0, maxTargets);
    if (chosen.length === 0) chosen = await this.askChooseTarget(
      player,
      candidates,
      [1, maxTargets],
      `请为【${getCardZhName(card.name)}】选择目标`,
      false
    );
    if (canAddAdjacent && !isFangtian && chosen.length === 2 && !chosen.some(t =>
      this.getPlayerSkills(player).some(skill => skill.mod?.extraShaTarget?.(player, t, this)))) chosen = chosen.slice(0, 1);
    if (card.name === "jiedao" && chosen.length) {
      const holder = chosen[0]!;
      const sha = new CardEntity({ cardId: "preview", name: "sha", suit: "none", number: 0 });
      const victims = this.alivePlayers.filter((v) => v !== holder && this.canTarget(sha, holder, v));
      if (!victims.length) return null;
      const victim = explicit[0] === holder && explicit[1] && victims.includes(explicit[1]) ? explicit[1] :
        (await this.askChooseTarget(player, victims, [1, 1], "【借刀杀人】选择持刀者要出杀的目标", false))[0];
      return victim ? [holder, victim] : null;
    }
    return chosen.length > 0 ? chosen : null;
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
      noCounter?: boolean;
    } = {}
  ): Promise<void> {
    const rawCards = options.rawCards ?? (card.parentNode ? [card] : []);
    const played = this.effectiveCard(player, card);
    if (!played) return;
    card = played;
    const lostHand = rawCards.some((c) => c.parentNode === player.node.handcards1);
    const lostEquipCards = rawCards.filter((c) => c.parentNode === player.node.equips);
    const lostEquip = lostEquipCards.length > 0;

    // Move real cards into processing pile
    for (const rc of rawCards) {
      this.ctx.ui.special.appendChild(rc);
    }

    try {
      if (card.name === "sha" && card.nature && card.nature !== "stab" && this.hasSkill(player,"equip_wuxinghelingshan")) {
        const natures:Record<string,CardNature>={火:"fire",雷:"thunder",冰:"ice"};
        const choice=await this.askChooseControl(player,["保留",...Object.keys(natures).filter(n=>natures[n]!==card.nature)],"【五行鹤翎扇】可改为其他属性（本移植含火、雷、冰）",false);
        if(choice && natures[choice]) card=new CardEntity({...card.toSnapshot(),color:card.color,nature:natures[choice]});
      }
      this.materials.set(card,rawCards);
      this.rememberPlayed(player,card);
      const effects=await this.yingbian(player,card);
      if (effects.has("yingbian_add")) {
        const others=this.alivePlayers.filter(p=>p!==player && !targets.includes(p) && this.canTarget(card,player,p) &&
          (!["guohe","zhujinqiyuan"].includes(card.name) || p.getCards("hej").length>0));
        const extra=await this.askChooseTarget(player,others,[1,1],"【应变】可增加一名目标",false);
        if(extra[0]) targets=[...targets,extra[0]];
      }
      if (effects.has("yingbian_remove") && targets.length>1) {
        const removed=await this.askChooseTarget(player,targets,[1,1],"【应变】可减少一名目标",false);
        if(removed[0]) targets=targets.filter(p=>p!==removed[0]);
      }
      if (card.name === "sha" && this.phase === "phaseUse" && !options.ignoreUsableLimit) {
        if (!(card.suit==="heart" && player.skills.includes("wushen"))) this.shaUsedThisTurn.set(player.playerId, (this.shaUsedThisTurn.get(player.playerId) ?? 0) + 1);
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
      useEvt.target = targets[0];
      useEvt.cards = rawCards;
      useEvt.skill = options.skill;

      await this.skills.runTriggers("useCard", useEvt, this);

      if (lostHand) {
        await this.fireLoseHandTrigger(player);
      }
      if (lostEquip) {
        await this.fireLoseEquipTrigger(player, lostEquipCards);
      }

      if (targets.length>1 && card.name!=="jiedao" &&
        (card.name==="sha" || (card.type==="trick" && (card.color !== "red" || ["nanman","wanjian","huogong","juedou","chuqibuyi","shuiyanqijunx"].includes(card.name))))) {
        const ignore=card.name==="sha" && this.hasSkill(player,"equip_qinggang");
        if (!ignore) targets=targets.filter(t=>{
          if (!this.hasSkill(t,"equip_heiguangkai")) return true;
          this.log(`${t.nickname} 的【黑光铠】令此多目标牌对其无效`);return false;
        });
      }

      if (targets.length > 1 && card.name !== "jiedao" && (card.type === "trick" || card.name === "sha")) {
        const excluded = new Set<PlayerEntity>();
        const global = this.ctx.createEvent("useCardTargets", false);
        global.player = player; global.source = player; global.card = card; global.targets = [...targets];
        global.excludedTargets = excluded;
        await this.skills.runTriggers("useCardTargets", global, this);
        for (const t of targets) {
          if (!t.alive || excluded.has(t) || this._gameOver) continue;
          const evt = this.ctx.createEvent("useCardToTargeted", false);
          evt.player = player; evt.source = player; evt.target = t; evt.targets = [...targets]; evt.card = card;
          evt.excludedTargets = excluded;
          await this.skills.runTriggers("useCardToTargeted", evt, this);
          if (evt._cancelled) excluded.add(t);
        }
        targets = targets.filter(t => !excluded.has(t));
        if (!targets.length) return;
      }

      // Dispatch by card type / name
      if (card.type === "equip") {
        await this.equipCard(targets[0]??player, rawCards[0] ?? card);
        return;
      }

      if (card.name === "lebu" || card.name === "bingliang" || card.name === "shandian") {
        const dest = targets[0] ?? player;
        const realCard = rawCards[0];
        if (realCard) {
          if (realCard.name !== card.name) realCard.viewAs = card.name;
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
        await this.recover(dest, 1, player, "tao");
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
            const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("tiesuo",player,target,rawCards));
            if (cancelled) continue;
            await this.link(target);
          }
        }
      } else if (card.name === "huogong") {
        for (const target of targets) {
          if (!target.alive || this._gameOver) continue;
          this.ai.recordHostileAction(player, target);
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("huogong",player,target,rawCards));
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
          const shownSuit = this.getCardSuit(shownCard, target);
          this.log(`${target.nickname} 展示了 ${getCardZhName(shownCard.name)} (${shownSuit} ${shownCard.number})`);
          const matching = player.getCards("h").filter(c => this.getCardSuit(c, player) === shownSuit);
          if (matching.length > 0) {
            const drop = await this.askChooseCard(
              player,
              matching,
              [1, 1],
              `【火攻】是否弃置一张 ${shownSuit} 手牌对 ${target.nickname} 造成 1 点火焰伤害？`,
              false
            );
            if (drop.length === 1) {
              await this.discard(player, drop);
              await this.damage(target, 1, player, "fire", card);
            }
          }
        }
      } else if (card.name === "sha") {
        await this.resolveSha(player,card,targets,{...options, rawCards, unrespondable:options.unrespondable || effects.has("yingbian_hit") || (card.suit==="heart" && player.skills.includes("wushen")),extraDamage:effects.has("yingbian_damage")?1:0});
      } else if (card.name === "du") {
        this.log(`${player.nickname} 使用了【毒】，失去 1 点体力`);
        await this.loseHp(player, 1);
      } else if (card.name === "dongzhuxianji") {
        for (const target of targets) {
          if (!target.alive || this._gameOver || (!effects.has("yingbian_hit") && await this.askWuxie("dongzhuxianji",player,target,rawCards))) continue;
          await this.arrangeTopAndBottom(target, 2, "洞烛先机");
          await this.draw(target, 2);
        }
      } else if (card.name === "chuqibuyi") {
        for (const target of targets) {
          if (!target.alive || this._gameOver) continue;
          this.ai.recordHostileAction(player, target);
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("chuqibuyi",player,target,rawCards));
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
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("zhujinqiyuan",player,target,rawCards));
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
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("shuiyanqijunx",player,target,rawCards));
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
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("chiling",player,target,rawCards));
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
        const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("wuzhong",player,player,rawCards));
        if (!cancelled) {
          await this.draw(player, 2);
        }
      } else if (card.name === "guohe") {
        for (const target of targets) {
          if (!target.alive) continue;
          this.ai.recordHostileAction(player, target);
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("guohe",player,target,rawCards));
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
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("shunshou",player,target,rawCards));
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
          const cancelled = (!options.noCounter && !effects.has("yingbian_hit") && await this.askWuxie("juedou",player,target,rawCards));
          if (cancelled) continue;
          await this.resolveJuedou(player, target, card);
        }
      } else if (card.name === "nanman") {
        for (const target of targets) {
          if (!target.alive || this._gameOver) continue;
          if (this.hasSkill(target, "equip_tengjia")) {
            this.log(`${target.nickname} 的防具抵挡了【南蛮入侵】`);
            continue;
          }
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("nanman",player,target,rawCards));
          if (cancelled) continue;
          const resp = await this.askChooseToRespond(target, "sha", "【南蛮入侵】请打出一张【杀】，否则受到1点伤害", false, rawCards, player);
          if (!resp.responded) {
            await this.damage(target, 1, player, "", card);
          }
        }
      } else if (card.name === "wanjian") {
        for (const target of targets) {
          if (!target.alive || this._gameOver) continue;
          if (this.hasSkill(target, "equip_tengjia")) {
            this.log(`${target.nickname} 的防具抵挡了【万箭齐发】`);
            continue;
          }
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("wanjian",player,target,rawCards));
          if (cancelled) continue;
          const resp = await this.askChooseToRespond(target, "shan", "【万箭齐发】请打出一张【闪】，否则受到1点伤害", false, rawCards, player);
          if (!resp.responded) {
            await this.damage(target, 1, player, "", card);
          }
        }
      } else if (card.name === "taoyuan") {
        for (const target of targets) {
          if (!target.alive || target.hp >= target.maxHp) continue;
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("taoyuan",player,target,rawCards));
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
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("wugu",player,target,rawCards));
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
          const cancelled = (!effects.has("yingbian_hit") && await this.askWuxie("jiedao",player,target,rawCards));
          if (!cancelled) {
            const weapon = target.getCards("e").find((e) => e.subtype === "equip1");
            const victim = targets[1];
            const didSha = victim ? await this.askUseSha(
              target, [victim], `【借刀杀人】对 ${victim.nickname} 使用一张【杀】，否则将武器交给 ${player.nickname}`
            ) : false;
            if (!didSha && weapon && weapon.parentNode === target.node.equips) {
              await this.gain(player, [weapon], target);
            }
          }
        }
      }

    } finally {
      for (const rc of rawCards) {
        if (rc.parentNode === this.ctx.ui.special) this.ctx.ui.discardPile.appendChild(rc);
      }
    }
  }

  private async resolveSha(
    player: PlayerEntity,
    card: CardEntity,
    targets: PlayerEntity[],
    options: {rawCards?:CardEntity[]; extraDamage?:number; extraShanRequired?: number; unrespondable?: boolean }
  ): Promise<void> {
    const queue = [...new Set(targets)];
    const resolved = new Set<PlayerEntity>();
    while (queue.length) {
      const target = queue.shift()!;
      if (!target.alive || this._gameOver || resolved.has(target)) continue;
      const targetEvt = this.ctx.createEvent("shaTarget", false);
      targetEvt.player = player;
      targetEvt.source = player;
      targetEvt.target = target;
      targetEvt.card = card;
      targetEvt.blockedTargets = new Set([...queue, ...resolved]);
      await this.skills.runTriggers("shaTarget", targetEvt, this);
      const next = targetEvt.redirectTarget;
      resolved.add(target);
      if (next instanceof PlayerEntity && next.alive && next !== target &&
          !resolved.has(next) && !queue.includes(next) && this.canTarget(card, player, next, true)) {
        queue.push(next);
        continue;
      }
      if (targetEvt._cancelled || !target.alive || this._gameOver) continue;
      this.ai.recordHostileAction(player, target);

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
            Boolean(shaEvt.ignoreArmor),options.rawCards,player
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
      let dmgAmount = 1 + (options.extraDamage??0) + Number(shaEvt.extraDamage ?? 0);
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
      await this.damage(target, dmgAmount, player, effNature, card, { ignoreArmor: Boolean(shaEvt.ignoreArmor) });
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
    for (let guard = 0; guard < this.deckCards.length + 32; guard++) {
      if (!responder.alive || !attacker.alive || this._gameOver) break;
      const needTwo = this.hasSkill(attacker, "wushuang");
      const needed = needTwo ? 2 : 1;
      let played = 0;
      for (let i = 0; i < needed; i++) {
        const resp = await this.askChooseToRespond(
          responder,
          "sha",
          `【决斗】请打出一张【杀】(${i + 1}/${needed})`, false, this.materials.get(card), attacker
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
    target: PlayerEntity, respondTo:CardEntity[] = []
  ): Promise<boolean> {
    let cancelled = false;
    let counters = 0;
    while (counters < this.deckCards.length + 20 && !this._gameOver) {
      let advanced = false;
      for (const p of this.clockwiseAliveFrom(this.currentPlayer ?? target)) {
        if (!p.alive) continue;
        if (p.isAI) {
          const attitude = this.ai.getAttitude(p, target, this);
          const beneficial = ["wuzhong", "taoyuan", "wugu", "dongzhuxianji"].includes(trickName);
          const helpsTarget = beneficial ? !cancelled : cancelled;
          if (!(helpsTarget ? attitude < 0 : attitude > 0)) continue;
        }

        const idea = `【${getCardZhName(trickName)}】对 ${target.nickname} 的效果`;
        const prompt = counters
          ? `是否使用【无懈可击】反制上一张【无懈可击】（${cancelled ? "恢复" : "取消"}${idea}）？`
          : `是否对 ${target.nickname} 的【${getCardZhName(trickName)}】使用【无懈可击】？`;
        const play = await this.selectCardPlay(p, ["wuxie"], "chooseToUse", prompt);
        if (!play) continue;
        await this.finishResponse(p, play, "useCard", target, respondTo);
        respondTo = play.rawCards;
        cancelled = !cancelled;
        counters++;
        advanced = true;
        break; // A new window lets anyone, including the previous user, respond.
      }
      if (!advanced) break;
    }
    return cancelled;
  }

  async equipCard(player: PlayerEntity, card: CardEntity, from?:PlayerEntity): Promise<void> {
    const fromEquip = !!from && card.parentNode === from.node.equips;
    const fromHand = !!from && card.parentNode === from.node.handcards1;
    if (card.subtype) {
      const existing = player.getCards("e").find((e) => e.subtype === card.subtype);
      if (existing) {
        this.ctx.ui.discardPile.appendChild(existing);
        await this.fireLoseEquipTrigger(player, [existing]);
      }
    }
    player.addEquipCard(card);
    this.emitVisual({ type:"card_move",fromPlayerId:from?.playerId ?? player.playerId,
      fromZone:fromEquip?"equip":"hand",toPlayerId:player.playerId,toZone:"equip",count:1,cards:[card.toSnapshot()] });
    if (from && from !== player && fromEquip) await this.fireLoseEquipTrigger(from,[card],true);
    if (from && fromHand) await this.fireLoseHandTrigger(from);
    if (card.name === "tianjitu" && player.alive) {
      const others = player.getCards("he").filter(c=>c!==card);
      if (others.length) await this.discard(player,await this.askChooseCard(player,others,[1,1],"【天机图】弃置一张其他牌",true));
    }
    this.notifyState();
  }

  async storeInWoodenOx(player:PlayerEntity): Promise<void> {
    const ox=player.getCards("e").find(c=>c.name==="muniu");
    if (!ox || this.getTurnFlag(player,"ox:"+ox.cardId)) return;
    const picked=await this.askChooseCard(player,player.getCards("h"),[1,1],"【木牛流马】扣置一张手牌",false);
    const c=picked[0]; if (!c || c.parentNode!==player.node.handcards1 || ox.parentNode!==player.node.equips) return;
    this.setTurnFlag(player,"ox:"+ox.cardId,true);
    ox.appendChild(c);
    this.log(`${player.nickname} 将一张手牌扣置于【木牛流马】下`);
    await this.fireLoseHandTrigger(player); this.notifyState();
    if (!player.alive || ox.parentNode!==player.node.equips) return;
    const to=await this.askChooseTarget(player,this.alivePlayers.filter(p=>p!==player && !p.getCards("e").some(eq=>eq.subtype==="equip5")),[1,1],
      "【木牛流马】可将装备及其中的牌移给一名其他角色（或取消）",false);
    if (to[0]) await this.equipCard(to[0],ox,player);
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
    if (this.phase==="phaseDiscard" && this.currentPlayer===player) {
      this.setTurnFlag(player,"phaseDiscardCount",(this.getTurnFlag<number>(player,"phaseDiscardCount")??0)+cards.length);
    }
    for (const c of cards) {
      if (c.parentNode === player.node.handcards1) lostHand = true;
      if (c.parentNode === player.node.equips) lostEquips.push(c);
      delete c.viewAs;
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
      delete c.viewAs;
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
    const evt = this.ctx.createEvent("link", false); evt.player = target;
    await this.skills.runTriggers("linkAfter", evt, this);
    this.notifyState();
  }

  async turnOver(target: PlayerEntity): Promise<void> {
    if (!target.alive) return;
    target.turnedOver = !target.turnedOver;
    this.log(`${target.nickname} 将武将牌翻面（${target.turnedOver ? "背面朝上" : "正面朝上"}）`);
    const evt = this.ctx.createEvent("turnOver", false); evt.player = target;
    await this.skills.runTriggers("turnOverAfter", evt, this);
    this.notifyState();
  }

  async changeMaxHp(target: PlayerEntity, amount: number): Promise<void> {
    if (!target.alive || !Number.isInteger(amount) || !amount || this._gameOver) return;
    const next = Math.max(1, target.maxHp + amount);
    if (next === target.maxHp) return;
    target.maxHp = next;
    target.hp = Math.min(target.hp, next);
    const evt = this.ctx.createEvent("maxHp", false);
    evt.player = target; evt.target = target; evt.num = amount;
    await this.skills.runTriggers("maxHpAfter", evt, this);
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
    options?: { notLink?: boolean; ignoreArmor?: boolean }
  ): Promise<void> {
    if (!target.alive || amount <= 0 || this._gameOver) return;

    const evt = this.ctx.createEvent("damage", false);
    evt.player = target;
    evt.target = target;
    evt.source = source ?? undefined;
    evt.num = amount;
    evt.nature = nature;
    evt.card = card ?? undefined;
    evt.cards = card ? this.materials.get(card) ?? [card] : [];
    evt.ignoreArmor = options?.ignoreArmor ?? false;
    evt.notLink = options?.notLink ?? false;
    evt.wasTurnedOver = target.turnedOver;

    await this.skills.runTriggers("damageBefore", evt, this);
    if (evt._cancelled || evt.finished || !target.alive || this._gameOver) return;

    let dmgCalc = Number(evt.num ?? amount);
    if (card && card.type === "trick" && this.hasSkill(target, "equip_yinfengyi") && !this.isArmorIgnored(target, evt)) {
      dmgCalc += 1;
      this.log(`${target.nickname} 的【引蜂衣】令此次锦囊伤害 +1！`);
    }
    if (!this.isArmorIgnored(target,evt) && (dmgCalc>1 || dmgCalc>=target.hp)) {
      const mirrors=target.getCards("e").filter(c=>c.name==="huxinjing");
      if (mirrors.length && await this.askBool(target,"【护心镜】弃置护心镜，防止此次伤害？")) {
        await this.discard(target,mirrors);return;
      }
    }
    const finalAmount = Math.max(0, dmgCalc);
    if (finalAmount === 0) return;

    const shouldPropagateLink =
      !options?.notLink &&
      target.linked &&
      (nature === "fire" || nature === "thunder" || nature === "ice");

    if (target.linked && (nature === "fire" || nature === "thunder" || nature === "ice")) target.linked = false;

    if (source) {
      this.ai.recordHostileAction(source, target);
      this.setTurnFlag(source, "dealtDamageThisTurn", true);
    }

    const absorbed = Math.min(Math.max(0, target.hujia), finalAmount);
    target.hujia -= absorbed;
    target.hp -= finalAmount - absorbed;
    evt.num = finalAmount;
    if (absorbed) this.log(`${target.nickname} 的护甲抵挡了 ${absorbed} 点伤害`);
    const natureLabel = nature === "fire" ? "火焰" : nature === "thunder" ? "雷电" : nature === "ice" ? "冰冻" : "";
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
      const chainTargets = this.clockwiseAliveFrom(this.currentPlayer ?? target).filter(
        (p) => p !== target && p.alive && p.linked
      );
      for (const ct of chainTargets) {
        if (!ct.alive || !ct.linked || this._gameOver) continue;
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
    source: PlayerEntity | null = null,
    cardName?:string
  ): Promise<void> {
    if (!target.alive || amount <= 0 || target.hp >= target.maxHp) return;

    const evt = this.ctx.createEvent("recover", false);
    evt.player = target;
    evt.target = target;
    evt.source = source ?? undefined; evt.recoveryCardName = cardName;
    evt.num = amount;

    await this.skills.runTriggers("recoverBefore", evt, this);
    if (evt._cancelled || evt.finished || !target.alive || this._gameOver) return;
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
      if (savior === target && target.hp <= 0 && target.alive) {
        const self = this.ctx.createEvent("dyingSelfBefore", false);
        self.player = target;
        self.target = target;
        await this.skills.runTriggers("dyingSelfBefore", self, this);
      }
      while (target.hp <= 0 && savior.alive && !this._gameOver) {
        if (savior.isAI && savior !== target && this.ai.getAttitude(savior, target, this) <= 0) {
          break;
        }
        const names = savior === target ? ["tao", "jiu"] : ["tao"];
        const play = await this.selectCardPlay(savior, names, "chooseToUse", savior === target
          ? "濒死！使用【桃】或【酒】自救？"
          : `${target.nickname} 濒死！是否使用【桃】救援？`);
        if (!play) break;
        await this.finishResponse(savior, play, "useCard", target);
        await this.recover(target, 1, savior, play.card.name);
      }
      if (target.hp > 0) break;
    }

    if (target.hp <= 0) {
      await this.die(target, killer);
    }
  }

  private async die(target: PlayerEntity, killer: PlayerEntity | null): Promise<void> {
    if (!target.alive || this.resolvingDeaths.has(target.playerId)) return;
    this.resolvingDeaths.add(target.playerId);
    try {
      const dieEvt = this.ctx.createEvent("dieBefore", false);
      dieEvt.player = target; dieEvt.target = target; dieEvt.source = killer ?? undefined;
      await this.skills.runTriggers("dieBefore", dieEvt, this);
      if (target.hp > 0 || dieEvt._cancelled || this._gameOver) return;
    } finally {
      this.resolvingDeaths.delete(target.playerId);
    }
    target.alive = false; target.identityShown = true;
    const idx = this.ctx.game.players.indexOf(target);
    if (idx !== -1) { this.ctx.game.players.splice(idx, 1); this.ctx.game.dead.push(target); }

    // Discard all hand, equip, and judge cards (preserving full deck conservation)
    const dead = this.ctx.createEvent("die", false);
    dead.player = target; dead.target = target; dead.source = killer ?? undefined;
    await this.skills.runTriggers("dieCleanup", dead, this);
    const allCards = [...target.storedCards(), ...target.getExpansionCards(), ...target.getCards("hej")];
    for (const c of allCards) {
      delete c.viewAs;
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

  stop(): void {
    if (this._gameOver) return;
    this._gameOver = true;
    this.bridge.cancelAll();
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
  ): Promise<{ card: CardEntity | null; suit: CardSuit; success: boolean }> {
    const [top] = this.pullFromDrawPile(1);
    if (!top) {
      this.log(`${player.nickname} 的判定【${reason}】未执行：没有可用的牌`);
      return { card: null, suit: "none", success: false };
    }
    this.ctx.ui.special.appendChild(top);

    const evt = this.ctx.createEvent("judge", false);
    evt.player = player;
    evt.judgeCard = top;
    evt.judgeCardTaken = false;

    // Retrial window (司马懿 鬼才)
    await this.skills.runTriggers("judgeRetrial", evt, this);

    const finalCard = evt.judgeCard as CardEntity;
    const suit = this.getCardSuit(finalCard, player);
    evt.judgeSuit = suit;
    const judged = suit === finalCard.suit ? finalCard : new CardEntity({...finalCard.toSnapshot(), suit});
    const success = predicate(judged);

    this.emitVisual({
      type: "judge",
      playerId: player.playerId,
      card: judged.toSnapshot(),
      reason,
      success,
    });
    this.log(
      `${player.nickname} 判定【${reason}】：${getCardZhName(finalCard.name)} (${suit} ${finalCard.number}) → ${success ? "生效" : "未生效"}`
    );

    // judgeAfter window (郭嘉 天妒)
    await this.skills.runTriggers("judgeAfter", evt, this);

    if (!evt.judgeCardTaken && finalCard.parentNode === this.ctx.ui.special) {
      this.ctx.ui.discardPile.appendChild(finalCard);
    }

    return { card: finalCard, suit, success };
  }

  /** A replacement judgment is a real loss from hand/equipment, not a DOM-only move. */
  async retrial(player:PlayerEntity, event:GameEvent, replacement:CardEntity, takeOld:boolean):Promise<void> {
    const old=event.judgeCard;
    if (!(old instanceof CardEntity) || old.parentNode!==this.ctx.ui.special) return;
    const hand=replacement.parentNode===player.node.handcards1, equip=replacement.parentNode===player.node.equips;
    if (!hand&&!equip) return;
    this.ctx.ui.special.appendChild(replacement);event.judgeCard=replacement;
    if(takeOld) await this.gain(player,[old]);else this.ctx.ui.discardPile.appendChild(old);
    if(hand) await this.fireLoseHandTrigger(player);
    if(equip) await this.fireLoseEquipTrigger(player,[replacement]);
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
    const hiddenHands = new Set(this.players.filter((p) => p !== player).map((p) => p.node.handcards1));
    const hidden = shuffle(candidates.filter((c) => c.parentNode && hiddenHands.has(c.parentNode as typeof player.node.handcards1)));
    const hiddenSet = new Set(hidden);
    const publicCards = candidates.filter((c) => !hiddenSet.has(c));
    const byId = new Map(publicCards.map((c) => [c.cardId, c]));
    const snapshots = publicCards.map((c) => c.toSnapshot());
    for (const c of hidden) {
      const token = "back_" + crypto.randomUUID();
      byId.set(token, c);
      snapshots.push({ cardId: token, name: "hidden", suit: "none", number: 0 });
    }
    const max = Math.min(candidates.length, range[1]);
    const res = await this.requestPlayerChoice(player, {
      kind: "chooseCard", prompt, forced,
      candidateCardIds: [...byId.keys()],
      candidateCards: snapshots,
      selectCardRange: [Math.min(range[0], max), max],
    });
    return res.confirmed ? (res.cardIds ?? []).map((id) => byId.get(id)).filter((c): c is CardEntity => Boolean(c)) : [];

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
    const byId = new Map(candidates.map(p => [p.playerId, p]));
    return (res.targetIds ?? []).flatMap(id => {
      const target = byId.get(id); return target?.alive ? [target] : [];
    });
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

  private previewSha(): CardEntity {
    return new CardEntity({ cardId: "phase_sha", name: "sha", suit: "none", number: 0, type: "basic" });
  }

  private async askShuForSha(lord: PlayerEntity): Promise<CardResponse | null> {
    this.emitSkillTrigger(lord, "jijiang");
    for (const ally of this.clockwiseAliveFrom(lord)) {
      if (ally === lord || ally.group !== "shu" || (ally.isAI && this.ai.getAttitude(ally, lord, this) <= 0)) continue;
      const provided = await this.askChooseToRespond(ally, "sha", `【激将】是否为 ${lord.nickname} 打出一张【杀】？`);
      if (provided.responded) return provided;
    }
    return null;
  }

  async askUseSha(player: PlayerEntity, targets: PlayerEntity[], prompt: string): Promise<boolean> {
    const viable = (card: CardEntity) => targets.filter(t => this.canTarget(card, player, t));
    const play = await this.selectCardPlay(player, ["sha"], "chooseToUse", prompt, card => viable(card).length > 0);
    if (play) {
      const candidates = viable(play.card);
      const target = candidates.length === 1 ? candidates[0] : (await this.askChooseTarget(
        player, candidates, [1, 1], "请选择这张【杀】的目标", false))[0];
      if (!target) return false;
      await this.activateConversion(player, play, [target]);
      if (!player.alive || this._gameOver) return false;
      await this.useCard(player, play.card, [target], {
        rawCards: play.rawCards, skill: play.skill?.id, ignoreUsableLimit: true,
      });
      return true;
    }

    const candidates = viable(this.previewSha());
    if (!candidates.length || !this.hasSkill(player, "jijiang") ||
        !this.alivePlayers.some(p => p !== player && p.group === "shu") ||
        !await this.askBool(player, "是否发动主公技【激将】？", "jijiang")) return false;
    const target = candidates.length === 1 ? candidates[0] : (await this.askChooseTarget(
      player, candidates, [1, 1], "【激将】请选择这张【杀】的目标", false))[0];
    if (!target) return false;
    const provided = await this.askShuForSha(player);
    if (!provided?.card) return false;
    await this.useCard(player, provided.card, [target], {rawCards: this.reusableMaterials(provided), skill: "jijiang", ignoreUsableLimit: true});
    return true;
  }

  async askChooseToRespond(
    player: PlayerEntity,
    cardName: "sha" | "shan" | "tao",
    prompt: string,
    ignoreArmor = false, respondTo: CardEntity[] = [], source?: PlayerEntity,
  ): Promise<CardResponse> {
    if (!player.alive || this._gameOver) return { responded: false };
    const bazhen = this.hasSkill(player, "bazhen") && !player.getCards("e").some(e => e.subtype === "equip2");
    if (cardName === "shan" && !ignoreArmor && (this.hasSkill(player, "equip_bagua") || bazhen)) {
      const skillId = bazhen ? "bazhen" : "equip_bagua";
      if (await this.askBool(player, `是否发动【${bazhen ? "八阵" : "八卦阵"}】进行判定？`, skillId)) {
        this.emitSkillTrigger(player, skillId);
        const result = await this.judge(player, "bagua", c => c.color === "red");
        if (result.success && player.alive && !this._gameOver) {
          const play: CardPlay = {card: this.virtualCard("shan"), rawCards: []};
          await this.finishResponse(player, play, "respond", undefined, respondTo, source);
          return { responded: true, ...play };
        }
      }
    }

    if (cardName === "shan" && this.hasSkill(player, "hujia") &&
        this.alivePlayers.some(p => p !== player && p.group === "wei") &&
        await this.askBool(player, "是否发动主公技【护驾】？", "hujia")) {
      this.emitSkillTrigger(player, "hujia");
      for (const ally of this.clockwiseAliveFrom(player)) {
        if (ally === player || ally.group !== "wei" || (ally.isAI && this.ai.getAttitude(ally, player, this) <= 0)) continue;
        const provided = await this.askChooseToRespond(ally, "shan", `【护驾】是否为主公 ${player.nickname} 打出一张【闪】？`);
        if (provided.responded) {
          await this.onResponded(player, provided.card ?? this.virtualCard("shan"), "hujia");
          return provided;
        }
      }
    }

    if (cardName === "sha" && this.hasSkill(player, "jijiang") &&
        this.alivePlayers.some(p => p !== player && p.group === "shu") &&
        await this.askBool(player, "是否发动主公技【激将】，请蜀势力角色代为出杀？", "jijiang")) {
      const provided = await this.askShuForSha(player);
      if (provided) return provided;
    }

    const mode = cardName === "tao" ? "chooseToUse" : "chooseToRespond";
    const play = await this.selectCardPlay(player, [cardName], mode, prompt);
    if (!play) return { responded: false };
    await this.finishResponse(player, play, mode === "chooseToUse" ? "useCard" : "respond", undefined, respondTo, source);
    return { responded: true, card: play.card, rawCards: play.rawCards };
  }

  private async onResponded(player: PlayerEntity, card: CardEntity, skill?: string): Promise<void> {
    if (!player.alive || this._gameOver) return;
    const evt = this.ctx.createEvent("useShan", false);
    evt.player = player;
    evt.card = card;
    evt.skill = skill;
    await this.skills.runTriggers("useShan", evt, this);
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
    if (this._gameOver) return { choiceId: "closed", confirmed: false };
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

  canTarget(card: CardEntity, player: PlayerEntity, target: PlayerEntity, ignoreDistance = false): boolean {
    if (!target.alive || (card.name === "sha" && player === target)) return false;
    if (!this.skills.checkTargetEnabled(card, player, target, this)) {
      return false;
    }
    if (ignoreDistance || this.skills.checkTargetInRangeOverride(card, player, target, this)) {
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
    this.turnFlags.clear();
    for(const p of this.players) delete p.lastBasicOrTrick;
    this.skillUsageThisTurn.clear();
  }

  private pullFromDrawPile(count: number): CardEntity[] {
    const result: CardEntity[] = [];
    for (let i = 0; i < count; i++) {
      if (!this.ctx.ui.cardPile.firstChild) {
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

  async arrangeTopAndBottom(player: PlayerEntity, count:number, title:string): Promise<void> {
    const cards = this.peekDrawPile(count);
    if (!cards.length) return;
    // Select in draw order. Choosing nothing leaves the original order intact.
    // The remaining cards may separately be placed on the bottom in any order.
    const bottom = await this.askChooseCard(player,cards,[0,cards.length],
      `【${title}】按顺序选择牌堆底的牌（先选的在上）；不选则全部留在顶`,false);
    const stay = cards.filter(c=>!bottom.includes(c));
    const ordered = stay.length > 1 ? await this.askChooseCard(player,stay,[0,stay.length],
      `【${title}】按摸牌顺序点选牌堆顶；未点选的保留原顺序`,false) : [];
    this.putOnDrawPileTop([...ordered,...stay.filter(c=>!ordered.includes(c))]);
    this.putOnDrawPileBottom(bottom);
  }

  /** Explicit skill permission only. Sends all cards solely to the skill owner;
   * non-hearts are visible, but not selectable. General discard/steal stays blind. */
  async inspectHandForGongxin(player:PlayerEntity, target:PlayerEntity): Promise<void> {
    const hand = target.getCards("h");
    if (!hand.length) return;
    const hearts = hand.filter(c => this.getCardSuit(c, target) === "heart");
    const res = await this.requestPlayerChoice(player,{
      kind:"chooseCard",prompt:hearts.length ? "【攻心】查看手牌，可选择一张红桃牌" : "【攻心】已查看手牌，没有红桃牌",
      forced:false,candidateCards:hand.map(c=>c.toSnapshot()),candidateCardIds:hearts.map(c=>c.cardId),
      selectCardRange:[0,Math.min(1,hearts.length)],
    });
    const chosen = hearts.find(c=>res.confirmed && res.cardIds?.includes(c.cardId));
    if (!chosen || !target.getCards("h").includes(chosen)) return;
    const action = await this.askChooseControl(player,["弃置","置于牌堆顶"],"【攻心】如何处理这张红桃牌？");
    if (action === "置于牌堆顶") {
      this.putOnDrawPileTop([chosen]); this.log(`${player.nickname} 发动【攻心】，将${target.nickname}的【${getCardZhName(chosen.name)}】置于牌堆顶`);
      await this.fireLoseHandTrigger(target); this.notifyState();
    } else if (action === "弃置") await this.discard(target,[chosen]);
  }

  async addExpansion(player: PlayerEntity, key: string, cards: CardEntity[]): Promise<void> {
    if (!player.alive || this._gameOver) return;
    const lostHand = cards.some(c => c.parentNode === player.node.handcards1);
    const lostEquip = cards.filter(c => c.parentNode === player.node.equips);
    for (const card of cards) {
      card.expansionKey = key;
      player.node.expansions.appendChild(card);
    }
    if (lostHand) await this.fireLoseHandTrigger(player);
    if (lostEquip.length) await this.fireLoseEquipTrigger(player, lostEquip);
    this.notifyState();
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
    const idx = alive.findIndex((p) => p.seatIndex >= start.seatIndex);
    if (idx < 0) return alive;
    return [...alive.slice(idx), ...alive.slice(0, idx)];
  }

  private async fireLoseHandTrigger(player: PlayerEntity): Promise<void> {
    if (!player.alive || this._gameOver) return;
    const evt = this.ctx.createEvent("loseHandAfter", false);
    evt.player = player;
    await this.skills.runTriggers("loseHandAfter", evt, this);
  }

  private async fireLoseEquipTrigger(player: PlayerEntity, lostCards: CardEntity[] = [], transfer = false): Promise<void> {
    for (const lost of lostCards) if (lost.name === "muniu") {
      this.setTurnFlag(player,"ox:"+lost.cardId,false);
      if (!transfer) {
        const cargo = lost.childNodes.filter((c):c is CardEntity=>c instanceof CardEntity);
        if(cargo.length) await this.discard(player,cargo);
      }
    }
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
    evt.player = player; evt.cards=lostCards;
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
    let storedCount = 0;
    let expansionCount = 0;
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
      const cargo=p.storedCards(); storedCount+=cargo.length; record(cargo);
      const expansions = p.getExpansionCards(); expansionCount += expansions.length; record(expansions);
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
        stored: storedCount,
        expansions: expansionCount,
      },
    };
  }
}
