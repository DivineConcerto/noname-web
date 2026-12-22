import type { GameEvent } from "./game-event.js";

export type EventChangedListener = (newEvent: GameEvent | undefined, oldEvent: GameEvent | undefined) => void;

export class GameEventManager {
  readonly eventStack: GameEvent[] = [];
  rootEvent?: GameEvent;
  tempEvent?: GameEvent;
  private readonly listeners = new Set<EventChangedListener>();

  get event(): GameEvent | undefined {
    return this.getStatusEvent();
  }

  getStartedEvent(): GameEvent | undefined {
    return this.tempEvent ?? this.eventStack[this.eventStack.length - 1];
  }

  getStatusEvent(): GameEvent | undefined {
    return this.tempEvent ?? this.eventStack[this.eventStack.length - 1] ?? this.rootEvent;
  }

  onEventChanged(listener: EventChangedListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setStatusEvent(event: GameEvent, internal = false): void {
    const oldEvent = this.getStatusEvent();
    if (this.eventStack.length === 0) {
      this.rootEvent = event;
      if (internal) {
        this.eventStack.push(event);
      }
    } else if (internal) {
      this.eventStack.push(event);
    } else if (this.eventStack.includes(event)) {
      this.tempEvent = event;
    } else {
      throw new Error("Cannot assign a value to _status.event that is not in eventStack.");
    }

    if (oldEvent == null || event !== oldEvent) {
      for (const listener of this.listeners) {
        listener(event, oldEvent);
      }
    }
  }

  popStatusEvent(): void {
    const lastEvent = this.eventStack.pop();
    const now = this.getStatusEvent();
    if (lastEvent == null || lastEvent !== now) {
      for (const listener of this.listeners) {
        listener(now, lastEvent);
      }
    }
  }
}
