import { z } from "zod";
import { CardSnapshotSchema } from "./game-state.js";

export const ChoiceKindSchema = z.enum([
  "chooseCharacter",
  "chooseToUse",
  "chooseToRespond",
  "chooseCard",
  "chooseTarget",
  "chooseCardTarget",
  "chooseButton",
  "chooseControl",
  "chooseBool",
]);
export type ChoiceKind = z.infer<typeof ChoiceKindSchema>;

export const ChoiceCandidateButtonSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(["character", "card", "text", "skill"]).default("text"),
  card: CardSnapshotSchema.optional(),
  characterId: z.string().optional(),
  disabled: z.boolean().optional(),
});
export type ChoiceCandidateButton = z.infer<typeof ChoiceCandidateButtonSchema>;

export const RangeTupleSchema = z.tuple([z.number().int().min(0), z.number().int().min(0)]);
export type RangeTuple = z.infer<typeof RangeTupleSchema>;

export const ChoiceRequestSchema = z.object({
  choiceId: z.string(),
  roomId: z.string(),
  playerId: z.string(),
  kind: ChoiceKindSchema,
  prompt: z.string(),
  prompt2: z.string().optional(),
  forced: z.boolean().default(false),
  timeoutMs: z.number().int().min(1000).max(120000).default(20000),
  deadlineAt: z.number(),
  /** Candidate card IDs (for chooseCard, chooseToUse, chooseToRespond, chooseCardTarget) */
  candidateCardIds: z.array(z.string()).optional(),
  /** Candidate cards when choosing from non-hand piles (e.g. opponent's equip/judge or reveal) */
  candidateCards: z.array(CardSnapshotSchema).optional(),
  selectCardRange: RangeTupleSchema.optional(),
  /** Candidate target player IDs */
  candidateTargetIds: z.array(z.string()).optional(),
  selectTargetRange: RangeTupleSchema.optional(),
  /** Candidate skills usable in chooseToUse / chooseToRespond */
  candidateSkills: z.array(z.string()).optional(),
  /** Candidate buttons (for chooseButton / chooseCharacter) */
  buttons: z.array(ChoiceCandidateButtonSchema).optional(),
  selectButtonRange: RangeTupleSchema.optional(),
  /** Candidate control labels (for chooseControl) */
  controls: z.array(z.string()).optional(),
});
export type ChoiceRequest = z.infer<typeof ChoiceRequestSchema>;

export const ChoiceResponseSchema = z.object({
  choiceId: z.string(),
  confirmed: z.boolean(),
  cardIds: z.array(z.string()).optional(),
  targetIds: z.array(z.string()).optional(),
  buttonIds: z.array(z.string()).optional(),
  control: z.string().optional(),
  skill: z.string().optional(),
});
export type ChoiceResponse = z.infer<typeof ChoiceResponseSchema>;
