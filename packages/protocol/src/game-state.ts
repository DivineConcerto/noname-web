import { z } from "zod";
import { GameModeSchema } from "./room.js";

export const CardSuitSchema = z.enum(["spade", "heart", "club", "diamond", "none"]);
export type CardSuit = z.infer<typeof CardSuitSchema>;

export const CardNatureSchema = z.enum(["fire", "thunder", "ice", "stab", ""]);
export type CardNature = z.infer<typeof CardNatureSchema>;

export const KingdomSchema = z.enum(["wei", "shu", "wu", "qun", "shen", "jin"]);
export type Kingdom = z.infer<typeof KingdomSchema>;

export const IdentitySchema = z.enum([
  "zhu",
  "zhong",
  "fan",
  "nei",
  "unknown",
]);
export type Identity = z.infer<typeof IdentitySchema>;

export const GamePhaseSchema = z.enum([
  "init",
  "chooseCharacter",
  "phaseBefore",
  "phaseZhunbei",
  "phaseJudge",
  "phaseDraw",
  "phaseUse",
  "phaseDiscard",
  "phaseJieshu",
  "phaseAfter",
  "gameOver",
]);
export type GamePhase = z.infer<typeof GamePhaseSchema>;

export const CardSnapshotSchema = z.object({
  cardId: z.string(),
  name: z.string(),
  suit: CardSuitSchema,
  number: z.number().int().min(0).max(13),
  nature: CardNatureSchema.optional(),
  type: z.enum(["basic", "trick", "delay", "equip"]).optional(),
  subtype: z.string().optional(),
  viewAs: z.string().optional(),
  viewAsNature: CardNatureSchema.optional(),
  yingbianTags:z.array(z.string()).optional(),
});
export type CardSnapshot = z.infer<typeof CardSnapshotSchema>;

export const PublicPlayerStateSchema = z.object({
  playerId: z.string(),
  seatIndex: z.number().int().min(0).max(7),
  nickname: z.string(),
  isAI: z.boolean(),
  connected: z.boolean(),
  alive: z.boolean(),
  hp: z.number().int(),
  maxHp: z.number().int(),
  hujia: z.number().int().min(0).default(0),
  identity: IdentitySchema,
  identityShown: z.boolean(),
  character: z.string().nullable(),
  character2: z.string().nullable().optional(),
  group: z.string().nullable(),
  sex: z.enum(["male", "female", "double", "none"]).optional(),
  handCount: z.number().int().min(0),
  equips: z.array(CardSnapshotSchema),
  judges: z.array(CardSnapshotSchema),
  marks: z.record(z.string(), z.number()),
  skills: z.array(z.string()),
  linked: z.boolean().default(false),
  turnedOver: z.boolean().default(false),
  jiuActive: z.boolean().default(false),
  isCurrentTurn: z.boolean().default(false),
});
export type PublicPlayerState = z.infer<typeof PublicPlayerStateSchema>;

export const ClientGameStateSchema = z.object({
  roomId: z.string(),
  gameId: z.string(),
  seq: z.number().int().min(0),
  mode: GameModeSchema,
  roundNumber: z.number().int().min(0),
  phase: GamePhaseSchema,
  currentPlayerId: z.string().nullable(),
  drawPileCount: z.number().int().min(0),
  discardPileCount: z.number().int().min(0),
  recentDiscard: z.array(CardSnapshotSchema),
  players: z.array(PublicPlayerStateSchema),
  /** Only populated for the viewing player; null for spectators */
  viewerPlayerId: z.string().nullable(),
  myHand: z.array(CardSnapshotSchema),
  myStoredCards: z.array(CardSnapshotSchema).optional(),
  myIdentity: IdentitySchema.nullable(),
  winner: z.string().nullable().optional(),
});
export type ClientGameState = z.infer<typeof ClientGameStateSchema>;
