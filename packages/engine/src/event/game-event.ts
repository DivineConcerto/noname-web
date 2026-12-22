import type { GameContext } from "../runtime/context.js";
import type { PlayerEntity } from "../runtime/entities.js";
import type { GameEventManager } from "./manager.js";
import type { AsyncContentFn, CompiledContent, EventCompileable, EventResult } from "./types.js";

export class GameEvent {
  readonly name: string;
  readonly ctx: GameContext;
  readonly manager: GameEventManager;

  parent?: GameEvent;
  readonly childEvents: GameEvent[] = [];
  readonly next: GameEvent[];
  readonly after: GameEvent[] = [];

  player?: PlayerEntity;
  source?: PlayerEntity;
  target?: PlayerEntity;
  targets?: PlayerEntity[];
  card?: unknown;
  cards?: unknown[];
  skill?: string;
  forced?: boolean;
  num?: number;
  type?: string;
  forceDie?: boolean;
  includeOut?: boolean;

  _trigger?: GameEvent;
  _triggering?: GameEvent;
  triggername?: string;
  _triggered: number;
  _cancelled = false;
  _notrigger: Set<unknown> = new Set();
  notrigger = false;
  _oncancel?: () => void;

  result: EventResult = {};
  _result: EventResult = {};
  content: CompiledContent;

  finished = false;
  #inContent = false;
  #step = 0;
  #nextStep: number | null = null;
  #start?: Promise<void>;
  #waitNext?: Promise<EventResult | void>;

  [key: string]: unknown;

  constructor(name: string, trigger = true, ctx: GameContext) {
    this.name = name;
    this.ctx = ctx;
    this.manager = ctx.eventManager;
    this._triggered = trigger ? 0 : 4;

    this.content = ctx.compiler.compile(async () => {
      // default no-op content
    });

    const self = this;
    this.next = new Proxy<GameEvent[]>([], {
      set(targetArr, prop, value) {
        if (value instanceof GameEvent && !targetArr.includes(value)) {
          value.parent = self;
          if (self.#inContent && self.finished) {
            value.resolve();
          }
        }
        return Reflect.set(targetArr, prop, value);
      },
    });
  }

  get step(): number {
    return this.#step;
  }

  set step(num: number) {
    this.#nextStep = num;
  }

  updateStep(): void {
    if (this.#nextStep === null) {
      return;
    }
    this.#step = this.#nextStep;
    this.#nextStep = null;
  }

  goto(step: number): this {
    this.step = step;
    return this;
  }

  redo(): this {
    this.goto(this.step);
    return this;
  }

  set<K extends string>(key: K, value: unknown): this;
  set(props: Record<string, unknown>): this;
  set(keyOrProps: string | Record<string, unknown>, value?: unknown): this {
    if (typeof keyOrProps === "string") {
      this[keyOrProps] = value;
    } else {
      for (const [k, v] of Object.entries(keyOrProps)) {
        this[k] = v;
      }
    }
    return this;
  }

  setContent(content: AsyncContentFn): this;
  setContent(content: EventCompileable): this;
  setContent(content: EventCompileable): this {
    this.content = this.ctx.compiler.compile(content);
    return this;
  }

  isPrevented(): boolean {
    if (this.name === "phaseLoop" || !this.player) {
      return false;
    }
    if (!this.player.alive && !this.forceDie) {
      this._oncancel?.();
      this.finish();
      return true;
    }
    return false;
  }

  finish(): this {
    this.finished = true;
    return this;
  }

  untrigger(all: boolean | "currentOnly" = true, player?: unknown): this {
    if (all) {
      if (all !== "currentOnly") {
        this._triggered = 5;
      }
      if (this._triggering) {
        this._triggering.finish();
      }
    } else if (player !== undefined) {
      this._notrigger.add(player);
    }
    return this;
  }

  cancel(all = true, player?: unknown, notrigger = false): GameEvent | undefined {
    this.untrigger(all, player);
    let next: GameEvent | undefined;
    if (!notrigger) {
      this._cancelled = true;
      next = this.trigger(this.name + "Cancelled");
    }
    this.finish();
    return next;
  }

  getParent(level: number | string | ((evt: GameEvent) => boolean) = 1, includeSelf = false): GameEvent | undefined {
    let cur: GameEvent | undefined = this;
    let depth = 0;
    const seen = new Set<GameEvent>();
    const predicate =
      typeof level === "function"
        ? level
        : typeof level === "number"
          ? () => depth === level
          : (evt: GameEvent) => evt.name === level;

    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (predicate(cur) && (includeSelf || depth !== 0)) {
        return cur;
      }
      cur = cur.parent;
      depth++;
    }
    return undefined;
  }

  getTrigger(): GameEvent | undefined {
    return this.getParent((e) => e._trigger !== undefined, true)?._trigger;
  }

  insert(content: EventCompileable, props: Record<string, unknown> = {}): GameEvent {
    const next = new GameEvent(`${this.name}Inserted`, false, this.ctx);
    next.setContent(content);
    next.set(props);
    this.next.push(next);
    return next;
  }

  insertAfter(content: EventCompileable, props: Record<string, unknown> = {}): GameEvent {
    const next = new GameEvent(`${this.name}Inserted`, false, this.ctx);
    next.setContent(content);
    next.set(props);
    this.after.push(next);
    return next;
  }

  trigger(triggerName: string): GameEvent | undefined {
    if (this.notrigger) {
      return undefined;
    }
    const hooks = this.ctx.getTriggerHooks(triggerName);
    if (hooks.length === 0) {
      return undefined;
    }

    const triggerEvt = new GameEvent("trigger", false, this.ctx);
    triggerEvt._trigger = this;
    triggerEvt.triggername = triggerName;
    triggerEvt.player = this.player;
    this._triggering = triggerEvt;
    triggerEvt.setContent(async () => {
      try {
        for (const hook of hooks) {
          if (triggerEvt.finished || this.notrigger) break;
          await hook.handler(this, triggerName);
        }
      } finally {
        if (this._triggering === triggerEvt) {
          this._triggering = undefined;
        }
      }
    });
    this.next.push(triggerEvt);
    return triggerEvt;
  }

  resolve(): void {
    if (!this.#start) {
      this.#start = Promise.resolve();
    }
  }

  start(): Promise<void> {
    if (this.#start) {
      return this.#start;
    }
    this.#start = (async () => {
      if (this.parent) {
        this.parent.childEvents.push(this);
      }
      this.ctx.eventHistory.push(this);
      this.manager.setStatusEvent(this, true);
      try {
        await this.loop();
      } finally {
        this.manager.popStatusEvent();
      }
    })();
    return this.#start;
  }

  async forResult(): Promise<EventResult> {
    await this.start();
    return this.result;
  }

  private async loop(): Promise<void> {
    const firePhaseTrigger = async (suffix: string, toState: number): Promise<void> => {
      this._triggered = toState;
      if (this.type === "card") {
        this.trigger("useCardTo" + suffix);
      }
      this.trigger(this.name + suffix);
      await this.waitNext();
    };

    while (true) {
      await this.waitNext();
      if (!this.finished) {
        if (this._triggered === 0) {
          await firePhaseTrigger("Before", 1);
        } else if (this._triggered === 1) {
          await firePhaseTrigger("Begin", 2);
        } else {
          this.#inContent = true;
          try {
            await this.content.call(this, this);
          } finally {
            this.#inContent = false;
          }
        }
      } else {
        if (this._triggered === 1) {
          await firePhaseTrigger("Omitted", 4);
        } else if (this._triggered === 2) {
          await firePhaseTrigger("End", 3);
        } else if (this._triggered === 3) {
          await firePhaseTrigger("After", 4);
        } else if (this.after.length > 0) {
          const nextAfter = this.after.shift()!;
          this.next.push(nextAfter);
        } else {
          return;
        }
      }
    }
  }

  waitNext(): Promise<EventResult | void> {
    if (this.#waitNext) {
      return this.#waitNext;
    }
    this.#waitNext = (async () => {
      let lastResult: EventResult | void = undefined;
      while (true) {
        await this.ctx._status.pauseManager.waitPause();
        if (this.manager.tempEvent) {
          if (this.manager.tempEvent === this) {
            this.manager.tempEvent = undefined;
          } else {
            this.cancel(true, undefined, true);
            return lastResult;
          }
        }
        if (this.next.length === 0) {
          return lastResult;
        }
        const child = this.next[0]!;
        await child.start();
        if (child.result) {
          lastResult = child.result;
        }
        this.next.shift();
      }
    })().finally(() => {
      this.#waitNext = undefined;
    });
    return this.#waitNext;
  }
}
