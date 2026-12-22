import type { GameMode, GamePhase, VisualEvent } from "@noname/protocol";
import { ContentCompiler, GameEvent, GameEventManager } from "../event/index.js";
import type { EventCompileable, TriggerHook } from "../event/types.js";
import { createVirtualElement, VirtualElement } from "../vdom/index.js";
import { CardEntity, PlayerEntity } from "./entities.js";
import { PauseManager } from "./pause-manager.js";

export interface GameContextOptions {
  roomId: string;
  gameId?: string;
  mode?: GameMode;
  onVisualEvent?: (event: VisualEvent) => void;
}

export interface ContextUI {
  arena: VirtualElement;
  cardPile: VirtualElement;
  discardPile: VirtualElement;
  special: VirtualElement;
  create: {
    div: (className?: string, parent?: VirtualElement) => VirtualElement;
  };
}

export interface ContextLib {
  element: {
    content: Record<string, EventCompileable>;
  };
  skill: Record<string, unknown>;
  card: Record<string, unknown>;
  character: Record<string, unknown>;
  config: Record<string, unknown>;
}

export interface ContextStatus {
  pauseManager: PauseManager;
  gameStarted: boolean;
  gameDrawed: boolean;
  roundNumber: number;
  phase: GamePhase;
  currentPlayer: PlayerEntity | null;
  winner: string | null;
  readonly event: GameEvent | undefined;
}

export interface ContextGameApi {
  readonly players: PlayerEntity[];
  readonly dead: PlayerEntity[];
  addPlayer: (player: PlayerEntity) => PlayerEntity;
  getPlayerById: (playerId: string) => PlayerEntity | undefined;
  createEvent: (name: string, trigger?: boolean) => GameEvent;
  drawFromPile: (count: number) => CardEntity[];
  discardCards: (cards: CardEntity[]) => void;
}

export interface ContextGetApi {
  cardCount: (player: PlayerEntity, zone?: "h" | "e" | "j" | "he" | "hej") => number;
  distance: (from: PlayerEntity, to: PlayerEntity) => number;
}

export interface ContextAiApi {
  get: Record<string, unknown>;
}

export class GameContext {
  readonly roomId: string;
  readonly gameId: string;
  readonly mode: GameMode;

  readonly eventManager: GameEventManager;
  readonly compiler: ContentCompiler;
  readonly eventHistory: GameEvent[] = [];
  readonly visualEvents: VisualEvent[] = [];

  readonly lib: ContextLib;
  readonly ui: ContextUI;
  readonly _status: ContextStatus;
  readonly game: ContextGameApi;
  readonly get: ContextGetApi;
  readonly ai: ContextAiApi;

  private readonly playersList: PlayerEntity[] = [];
  private readonly deadList: PlayerEntity[] = [];
  private readonly triggerHooks = new Map<string, TriggerHook[]>();
  private readonly onVisualEvent?: (event: VisualEvent) => void;
  private seqCounter = 0;

  constructor(options: GameContextOptions) {
    this.roomId = options.roomId;
    this.gameId = options.gameId ?? `game_${crypto.randomUUID().slice(0, 8)}`;
    this.mode = options.mode ?? "identity";
    this.onVisualEvent = options.onVisualEvent;

    this.eventManager = new GameEventManager();
    this.compiler = new ContentCompiler(this);

    const arena = createVirtualElement("div", "arena");
    arena.id = "arena";
    arena.dataset.layout = "nova";
    const cardPile = createVirtualElement("div", "cardPile");
    const discardPile = createVirtualElement("div", "discardPile");
    const special = createVirtualElement("div", "special");
    arena.appendChild(cardPile);
    arena.appendChild(discardPile);
    arena.appendChild(special);

    this.ui = {
      arena,
      cardPile,
      discardPile,
      special,
      create: {
        div: (className?: string, parent?: VirtualElement) => {
          const el = createVirtualElement("div", className);
          if (parent) {
            parent.appendChild(el);
          }
          return el;
        },
      },
    };

    this.lib = {
      element: { content: {} },
      skill: {},
      card: {},
      character: {},
      config: {},
    };

    const eventManager = this.eventManager;
    this._status = {
      pauseManager: new PauseManager(),
      gameStarted: false,
      gameDrawed: false,
      roundNumber: 0,
      phase: "init",
      currentPlayer: null,
      winner: null,
      get event() {
        return eventManager.getStatusEvent();
      },
    };

    this.game = {
      players: this.playersList,
      dead: this.deadList,
      addPlayer: (player: PlayerEntity) => {
        this.playersList.push(player);
        this.ui.arena.appendChild(player);
        this.ui.arena.dataset.number = String(this.playersList.length);
        return player;
      },
      getPlayerById: (playerId: string) => {
        return (
          this.playersList.find((p) => p.playerId === playerId) ??
          this.deadList.find((p) => p.playerId === playerId)
        );
      },
      createEvent: (name: string, trigger = true) => this.createEvent(name, trigger),
      drawFromPile: (count: number) => {
        const drawn: CardEntity[] = [];
        for (let i = 0; i < count; i++) {
          const first = this.ui.cardPile.firstChild;
          if (!first || !(first instanceof CardEntity)) {
            break;
          }
          first.remove();
          drawn.push(first);
        }
        return drawn;
      },
      discardCards: (cards: CardEntity[]) => {
        for (const card of cards) {
          this.ui.discardPile.appendChild(card);
        }
      },
    };

    this.get = {
      cardCount: (player: PlayerEntity, zone = "h") => player.getCards(zone).length,
      distance: (from: PlayerEntity, to: PlayerEntity) => {
        if (from === to) return 0;
        const alive = this.playersList.filter((p) => p.alive);
        const i = alive.indexOf(from);
        const j = alive.indexOf(to);
        if (i === -1 || j === -1) return Infinity;
        const diff = Math.abs(i - j);
        return Math.min(diff, alive.length - diff);
      },
    };

    this.ai = {
      get: {},
    };
  }

  get seq(): number {
    return this.seqCounter;
  }

  nextSeq(): number {
    this.seqCounter += 1;
    return this.seqCounter;
  }

  createEvent(name: string, trigger = true): GameEvent {
    return new GameEvent(name, trigger, this);
  }

  registerTriggerHook(triggerName: string, hook: TriggerHook): () => void {
    let list = this.triggerHooks.get(triggerName);
    if (!list) {
      list = [];
      this.triggerHooks.set(triggerName, list);
    }
    list.push(hook);
    list.sort((a, b) => b.priority - a.priority);
    return () => {
      const current = this.triggerHooks.get(triggerName);
      if (!current) return;
      const idx = current.findIndex((h) => h.id === hook.id);
      if (idx !== -1) current.splice(idx, 1);
    };
  }

  getTriggerHooks(triggerName: string): TriggerHook[] {
    return [...(this.triggerHooks.get(triggerName) ?? [])];
  }

  recordEvent(event: GameEvent): void {
    if (this.eventHistory.length >= 1024) this.eventHistory.splice(0, 256);
    this.eventHistory.push(event);
  }

  emitVisualEvent(event: VisualEvent): void {
    if (this.visualEvents.length >= 2048) this.visualEvents.splice(0, 512);
    this.visualEvents.push(event);
    this.onVisualEvent?.(event);
  }

  getDrawPileCards(): CardEntity[] {
    return this.ui.cardPile.childNodes.filter((n): n is CardEntity => n instanceof CardEntity);
  }

  getDiscardPileCards(): CardEntity[] {
    return this.ui.discardPile.childNodes.filter((n): n is CardEntity => n instanceof CardEntity);
  }
}
