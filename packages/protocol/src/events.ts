import { z } from "zod";
import { CardNatureSchema, CardSnapshotSchema, GamePhaseSchema, IdentitySchema } from "./game-state.js";

const BaseEventFields = {
  eventId: z.string(),
  seq: z.number().int().min(0),
  timestamp: z.number(),
};

export const VisualEventSchema = z.discriminatedUnion("type", [
  z.object({
    ...BaseEventFields,
    type: z.literal("card_move"),
    fromPlayerId: z.string().nullable(),
    fromZone: z.enum(["drawPile", "discardPile", "hand", "equip", "judge", "table", "special"]),
    toPlayerId: z.string().nullable(),
    toZone: z.enum(["drawPile", "discardPile", "hand", "equip", "judge", "table", "special"]),
    count: z.number().int().min(0),
    /** Populated only when cards are visible to the receiving viewer */
    cards: z.array(CardSnapshotSchema).optional(),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("use_card"),
    playerId: z.string(),
    targetIds: z.array(z.string()),
    card: CardSnapshotSchema,
    skill: z.string().optional(),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("damage"),
    sourceId: z.string().nullable(),
    targetId: z.string(),
    amount: z.number().int().min(1),
    nature: CardNatureSchema.optional(),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("recover"),
    sourceId: z.string().nullable(),
    targetId: z.string(),
    amount: z.number().int().min(1),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("die"),
    playerId: z.string(),
    killerId: z.string().nullable(),
    revealedIdentity: IdentitySchema,
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("phase_change"),
    playerId: z.string(),
    phase: GamePhaseSchema,
    roundNumber: z.number().int().min(0),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("skill_trigger"),
    playerId: z.string(),
    skillId: z.string(),
    skillName: z.string(),
    targetIds: z.array(z.string()).optional(),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("judge"),
    playerId: z.string(),
    card: CardSnapshotSchema,
    reason: z.string(),
    success: z.boolean().optional(),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("target_line"),
    fromPlayerId: z.string(),
    toPlayerIds: z.array(z.string()),
    color: z.enum(["red", "green", "fire", "thunder", "water"]).default("red"),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("audio_cue"),
    key: z.string(),
    sex: z.enum(["male", "female"]).optional(),
  }),
  z.object({
    ...BaseEventFields,
    type: z.literal("log_text"),
    text: z.string(),
  }),
]);
export type VisualEvent = z.infer<typeof VisualEventSchema>;
export type GameLogEvent = VisualEvent;
