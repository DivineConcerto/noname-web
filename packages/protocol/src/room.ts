import { z } from "zod";

export const GameModeSchema = z.enum([
  "identity",
  "doudizhu",
  "guozhan",
  "single",
  "versus",
]);
export type GameMode = z.infer<typeof GameModeSchema>;

export const RoomStatusSchema = z.enum(["waiting", "playing", "finished"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const RoomConfigSchema = z.object({
  name: z.string().trim().min(1).max(40),
  mode: GameModeSchema.default("identity"),
  maxPlayers: z.number().int().min(2).max(8).default(5),
  autoFillAI: z.boolean().default(true),
  enabledPacks: z.array(z.string()).default(["standard", "extra"]),
  cardPacks: z.array(z.string()).default(["standard", "extra"]),
  characterPacks: z.array(z.string()).default(["standard", "feng", "huo", "lin", "shan", "refresh", "shen", "yijiang", "sb", "sp", "mobile", "old", "clan", "tw", "jsrg", "xinghuo"]),
  hasPassword: z.boolean().optional(),
  password: z.string().max(32).optional(),
});
export type RoomConfig = z.infer<typeof RoomConfigSchema>;

export const RoomConfigPatchSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  mode: GameModeSchema.optional(),
  maxPlayers: z.number().int().min(2).max(8).optional(),
  autoFillAI: z.boolean().optional(),
  enabledPacks: z.array(z.string()).optional(),
  cardPacks: z.array(z.string()).optional(),
  characterPacks: z.array(z.string()).optional(),
  password: z.string().max(32).optional(),
});
export type RoomConfigPatch = z.infer<typeof RoomConfigPatchSchema>;

export const RoomSeatSchema = z.discriminatedUnion("kind", [
  z.object({
    seatIndex: z.number().int().min(0).max(7),
    kind: z.literal("empty"),
  }),
  z.object({
    seatIndex: z.number().int().min(0).max(7),
    kind: z.literal("human"),
    userId: z.string(),
    username: z.string(),
    nickname: z.string(),
    ready: z.boolean(),
    connected: z.boolean(),
  }),
  z.object({
    seatIndex: z.number().int().min(0).max(7),
    kind: z.literal("ai"),
    botId: z.string(),
    nickname: z.string(),
    aiLevel: z.enum(["normal", "hard"]).default("normal"),
  }),
]);
export type RoomSeat = z.infer<typeof RoomSeatSchema>;

export const RoomSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  mode: GameModeSchema,
  status: RoomStatusSchema,
  hostUserId: z.string(),
  hostNickname: z.string(),
  humanCount: z.number().int().min(0),
  aiCount: z.number().int().min(0),
  maxPlayers: z.number().int().min(2).max(8),
  autoFillAI: z.boolean(),
  hasPassword: z.boolean(),
  createdAt: z.number(),
});
export type RoomSummary = z.infer<typeof RoomSummarySchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  senderId: z.string(),
  senderNickname: z.string(),
  isSystem: z.boolean().default(false),
  text: z.string().min(1).max(300),
  timestamp: z.number(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const RoomDetailSchema = z.object({
  id: z.string(),
  status: RoomStatusSchema,
  hostUserId: z.string(),
  config: z.object({
    name: z.string(),
    mode: GameModeSchema,
    maxPlayers: z.number().int().min(2).max(8),
    autoFillAI: z.boolean(),
    enabledPacks: z.array(z.string()),
    cardPacks: z.array(z.string()).default(["standard", "extra"]),
    characterPacks: z.array(z.string()).default(["standard", "feng", "huo", "lin", "shan", "refresh", "shen", "yijiang", "sb", "sp", "mobile", "old", "clan", "tw", "jsrg", "xinghuo"]),
    hasPassword: z.boolean(),
  }),
  seats: z.array(RoomSeatSchema),
  chat: z.array(ChatMessageSchema),
  createdAt: z.number(),
});
export type RoomDetail = z.infer<typeof RoomDetailSchema>;
