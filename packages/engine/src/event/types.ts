import type { GameEvent } from "./game-event.js";

export interface EventResult {
  bool?: boolean;
  cards?: unknown[];
  targets?: unknown[];
  buttons?: unknown[];
  control?: string;
  skill?: string;
  cost_data?: unknown;
  [key: string]: unknown;
}

export type AsyncContentFn = (
  this: GameEvent,
  event: GameEvent,
  trigger: GameEvent | undefined,
  player: unknown,
  result: EventResult
) => Promise<EventResult | void> | EventResult | void;

export type StepContentFn = (
  this: GameEvent,
  ...args: unknown[]
) => unknown;

export type ArrayContentFn = AsyncContentFn[];

export type EventCompileable = AsyncContentFn | StepContentFn | ArrayContentFn | string;

export interface CompiledContent {
  (this: GameEvent, event: GameEvent): Promise<void>;
  compiled: true;
  type: "async" | "array" | "step";
  original: EventCompileable;
}

export interface TriggerHook {
  id: string;
  priority: number;
  handler: (event: GameEvent, triggerName: string) => Promise<void> | void;
}
