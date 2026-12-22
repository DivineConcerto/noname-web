import { z } from "zod";
import { ChoiceRequestSchema, ChoiceResponseSchema } from "./choices.js";
import { VisualEventSchema } from "./events.js";
import { ClientGameStateSchema } from "./game-state.js";
import {
  ChatMessageSchema,
  RoomConfigPatchSchema,
  RoomConfigSchema,
  RoomDetailSchema,
  RoomSummarySchema,
} from "./room.js";
import { UserProfileSchema } from "./auth.js";

/** Client -> Server WebSocket message envelopes */
export const ClientToServerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lobby:list") }),
  z.object({
    type: z.literal("room:create"),
    payload: RoomConfigSchema,
  }),
  z.object({
    type: z.literal("room:join"),
    payload: z.object({
      roomId: z.string(),
      password: z.string().optional(),
    }),
  }),
  z.object({
    type: z.literal("room:leave"),
    payload: z.object({ roomId: z.string() }).optional(),
  }),
  z.object({
    type: z.literal("room:ready"),
    payload: z.object({ ready: z.boolean() }),
  }),
  z.object({
    type: z.literal("room:config"),
    payload: RoomConfigPatchSchema,
  }),
  z.object({
    type: z.literal("room:add_ai"),
    payload: z.object({
      seatIndex: z.number().int().min(0).max(7).optional(),
      aiLevel: z.enum(["normal", "hard"]).optional(),
    }).optional(),
  }),
  z.object({
    type: z.literal("room:remove_ai"),
    payload: z.object({
      seatIndex: z.number().int().min(0).max(7),
    }),
  }),
  z.object({
    type: z.literal("room:start"),
  }),
  z.object({
    type: z.literal("room:chat"),
    payload: z.object({
      text: z.string().trim().min(1).max(300),
    }),
  }),
  z.object({
    type: z.literal("game:choice_response"),
    payload: ChoiceResponseSchema,
  }),
  z.object({
    type: z.literal("game:reconnect"),
    payload: z.object({
      roomId: z.string().optional(),
    }).optional(),
  }),
]);
export type ClientToServerMessage = z.infer<typeof ClientToServerMessageSchema>;

/** Server -> Client WebSocket message envelopes */
export const ServerToClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("auth:ok"),
    payload: z.object({
      user: UserProfileSchema,
      activeRoomId: z.string().nullable(),
    }),
  }),
  z.object({
    type: z.literal("error"),
    payload: z.object({
      code: z.string(),
      message: z.string(),
    }),
  }),
  z.object({
    type: z.literal("lobby:list"),
    payload: z.object({
      rooms: z.array(RoomSummarySchema),
    }),
  }),
  z.object({
    type: z.literal("room:state"),
    payload: z.object({
      room: RoomDetailSchema.nullable(),
    }),
  }),
  z.object({
    type: z.literal("room:chat"),
    payload: ChatMessageSchema,
  }),
  z.object({
    type: z.literal("game:state"),
    payload: ClientGameStateSchema,
  }),
  z.object({
    type: z.literal("game:events"),
    payload: z.object({
      roomId: z.string(),
      events: z.array(VisualEventSchema),
    }),
  }),
  z.object({
    type: z.literal("game:choice_closed"),
    payload: z.object({ roomId: z.string(), choiceId: z.string() }),
  }),
  z.object({
    type: z.literal("game:choice_request"),
    payload: ChoiceRequestSchema,
  }),
]);
export type ServerToClientMessage = z.infer<typeof ServerToClientMessageSchema>;
