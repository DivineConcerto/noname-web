import type { CardNature, CardSuit } from "@noname/protocol";
import type { GameEvent } from "../event/game-event.js";
import type { CardEntity, PlayerEntity, SkillCardPosition } from "../runtime/entities.js";

/**
 * Forward interface implemented by IdentityMatch / MatchEngine
 * so skills & cards are 100% decoupled from the concrete match runner.
 */
export interface MatchEngineApi {
  readonly players: PlayerEntity[];
  readonly alivePlayers: PlayerEntity[];
  readonly currentPlayer: PlayerEntity | null;
  readonly phase: string;
  readonly roundNumber: number;
  readonly gameOver: boolean;

  getDistance(from: PlayerEntity, to: PlayerEntity): number;
  getAttackRange(player: PlayerEntity): number;
  inRange(from: PlayerEntity, to: PlayerEntity): boolean;
  getMaxHandcard(player: PlayerEntity): number;
  getCardUsable(player: PlayerEntity, cardName: string): number;
  isArmorIgnored(target: PlayerEntity, event?: GameEvent): boolean;
  canTarget(card: CardEntity, player: PlayerEntity, target: PlayerEntity, ignoreDistance?: boolean): boolean;
  getCardSuit(card: CardEntity, owner: PlayerEntity): CardSuit;
  addExpansion(player: PlayerEntity, key: string, cards: CardEntity[]): Promise<void>;

  hasSkill(player: PlayerEntity, skillId: string): boolean;
  getPlayerSkills(player: PlayerEntity): SkillDefinition[];
  getSkillUsage(player: PlayerEntity, skillId: string): number;
  incrementSkillUsage(player: PlayerEntity, skillId: string): void;
  setTurnFlag(player: PlayerEntity, key: string, value: unknown): void;
  getTurnFlag<T = unknown>(player: PlayerEntity, key: string): T | undefined;
  skipPhase(player: PlayerEntity, phaseName: string): void;

  draw(player: PlayerEntity, count: number): Promise<CardEntity[]>;
  discard(player: PlayerEntity, cards: CardEntity[]): Promise<void>;
  gain(player: PlayerEntity, cards: CardEntity[], fromPlayer?: PlayerEntity | null): Promise<void>;
  damage(
    target: PlayerEntity,
    amount: number,
    source?: PlayerEntity | null,
    nature?: CardNature,
    card?: CardEntity | null,
    options?: { notLink?: boolean }
  ): Promise<void>;
  loseHp(target: PlayerEntity, amount: number): Promise<void>;
  link(target: PlayerEntity, state?: boolean): Promise<void>;
  turnOver(target: PlayerEntity): Promise<void>;
  changeMaxHp(target: PlayerEntity, amount: number): Promise<void>;
  recast(player: PlayerEntity, card: CardEntity): Promise<void>;
  equipCard(player: PlayerEntity, card: CardEntity): Promise<void>;
  recover(target: PlayerEntity, amount: number, source?: PlayerEntity | null): Promise<void>;
  judge(
    player: PlayerEntity,
    reason: string,
    predicate: (card: CardEntity) => boolean
  ): Promise<{ card: CardEntity | null; suit: CardSuit; success: boolean }>;
  useCard(
    player: PlayerEntity,
    card: CardEntity,
    targets: PlayerEntity[],
    options?: {
      viewAsName?: string;
      rawCards?: CardEntity[];
      skill?: string;
      ignoreUsableLimit?: boolean;
      extraShanRequired?: number;
      unrespondable?: boolean;
      noCounter?: boolean;
    }
  ): Promise<void>;
  askBool(player: PlayerEntity, prompt: string, skillId?: string): Promise<boolean>;
  askChooseCard(
    player: PlayerEntity,
    candidates: CardEntity[],
    range: [number, number],
    prompt: string,
    forced: boolean
  ): Promise<CardEntity[]>;
  askChooseTarget(
    player: PlayerEntity,
    candidates: PlayerEntity[],
    range: [number, number],
    prompt: string,
    forced: boolean
  ): Promise<PlayerEntity[]>;
  askChooseControl(
    player: PlayerEntity,
    controls: string[],
    prompt: string,
    forced?: boolean
  ): Promise<string | null>;
  askUseSha(player: PlayerEntity, targets: PlayerEntity[], prompt: string): Promise<boolean>;
  askChooseToRespond(
    player: PlayerEntity,
    cardName: "sha" | "shan" | "tao",
    prompt: string
  ): Promise<{ responded: boolean; card?: CardEntity; rawCards?: CardEntity[] }>;
  storeInWoodenOx(player:PlayerEntity): Promise<void>;
  equipCard(player: PlayerEntity, card: CardEntity, from?: PlayerEntity): Promise<void>;
  arrangeTopAndBottom(player: PlayerEntity, count:number, title:string): Promise<void>;
  inspectHandForGongxin(player:PlayerEntity, target:PlayerEntity): Promise<void>;
  retrial(player:PlayerEntity,event:GameEvent,replacement:CardEntity,takeOld:boolean): Promise<void>;
  peekDrawPile(count: number): CardEntity[];
  putOnDrawPileTop(cards: CardEntity[]): void;
  putOnDrawPileBottom(cards: CardEntity[]): void;
  emitSkillTrigger(player: PlayerEntity, skillId: string, targets?: PlayerEntity[]): void;
  log(text: string): void;
}

export type SkillEnable = "phaseUse" | "chooseToUse" | "chooseToRespond";

export type TriggerScope = "player" | "source" | "target" | "global";

export interface SkillTriggerConfig {
  player?: string | string[];
  source?: string | string[];
  target?: string | string[];
  global?: string | string[];
}

export interface SkillModConfig {
  cardSuit?: (card: CardEntity, suit: CardSuit, owner: PlayerEntity) => CardSuit;
  maxHandcard?: (player: PlayerEntity, current: number, match: MatchEngineApi) => number;
  cardUsable?: (cardName: string, player: PlayerEntity, current: number, match: MatchEngineApi) => number;
  globalFrom?: (from: PlayerEntity, to: PlayerEntity, current: number, match: MatchEngineApi) => number;
  globalTo?: (from: PlayerEntity, to: PlayerEntity, current: number, match: MatchEngineApi) => number;
  attackRange?: (player: PlayerEntity, current: number, match: MatchEngineApi) => number;
  extraShaTarget?: (player: PlayerEntity, target: PlayerEntity, match: MatchEngineApi) => boolean;
  targetEnabled?: (
    card: CardEntity,
    player: PlayerEntity,
    target: PlayerEntity,
    match: MatchEngineApi
  ) => boolean;
  targetInRange?: (
    card: CardEntity,
    player: PlayerEntity,
    target: PlayerEntity,
    match: MatchEngineApi
  ) => boolean;
}

export interface SkillDefinition {
  id: string;
  name: string;
  description?: string;
  zhuSkill?: boolean;
  forced?: boolean;
  equipSkill?: boolean;
  equipSubtype?: "equip1" | "equip2" | "equip3" | "equip4" | "equip5";
  priority?: number;
  direct?: boolean;

  trigger?: SkillTriggerConfig;
  filter?: (match: MatchEngineApi, event: GameEvent, player: PlayerEntity) => boolean;
  content?: (match: MatchEngineApi, event: GameEvent, player: PlayerEntity) => Promise<void> | void;

  /** Registered subskills inherit ownership, but are presented and counted separately. */
  group?: readonly string[];
  grantToOthers?: readonly string[];
  enable?: readonly SkillEnable[];
  usable?: number;
  viewAs?: { name: string; nature?: CardNature };
  position?: SkillCardPosition;
  filterCard?: (card: CardEntity, player: PlayerEntity, match: MatchEngineApi) => boolean;
  selectCard?: [number, number];
  filterTarget?: (
    target: PlayerEntity,
    player: PlayerEntity,
    match: MatchEngineApi,
    selectedCards?: CardEntity[]
  ) => boolean;
  selectTarget?: [number, number];
  canActivate?: (match: MatchEngineApi, player: PlayerEntity) => boolean;
  canViewAs?: (match: MatchEngineApi, player: PlayerEntity, context: SkillEnable) => boolean;
  payViewAs?: (match: MatchEngineApi, player: PlayerEntity) => void | Promise<void>;
  activate?: (
    match: MatchEngineApi,
    player: PlayerEntity,
    cards: CardEntity[],
    targets: PlayerEntity[]
  ) => Promise<void>;

  mod?: SkillModConfig;
  ai?: {
    order?: number;
    threat?: number;
    beneficial?: boolean;
  };
}
