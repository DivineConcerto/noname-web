import type {
  CardNature,
  CardSnapshot,
  CardSuit,
  Identity,
} from "@noname/protocol";
import { createVirtualElement, VirtualElement } from "../vdom/index.js";

export interface CardInit {
  cardId: string;
  name: string;
  suit: CardSuit;
  number: number;
  nature?: CardNature;
  type?: "basic" | "trick" | "delay" | "equip";
  subtype?: string;
}

export class CardEntity extends VirtualElement {
  readonly cardId: string;
  name: string;
  suit: CardSuit;
  number: number;
  nature: CardNature;
  type?: "basic" | "trick" | "delay" | "equip";
  subtype?: string;
  viewAs?: string;

  constructor(init: CardInit) {
    super("div");
    this.classList.add("card");
    this.cardId = init.cardId;
    this.name = init.name;
    this.suit = init.suit;
    this.number = init.number;
    this.nature = init.nature ?? "";
    this.type = init.type;
    this.subtype = init.subtype;
    this.dataset.cardId = init.cardId;
    this.dataset.cardName = init.name;
    if (this.nature) {
      this.classList.add(this.nature);
    }
  }

  toSnapshot(): CardSnapshot {
    return {
      cardId: this.cardId,
      name: this.name,
      suit: this.suit,
      number: this.number,
      ...(this.nature ? { nature: this.nature } : {}),
      ...(this.type ? { type: this.type } : {}),
      ...(this.subtype ? { subtype: this.subtype } : {}),
      ...(this.viewAs ? { viewAs: this.viewAs } : {}),
    };
  }
}

export interface PlayerInit {
  playerId: string;
  seatIndex: number;
  nickname: string;
  isAI: boolean;
  connected?: boolean;
  hp?: number;
  maxHp?: number;
  identity?: Identity;
  identityShown?: boolean;
  character?: string | null;
  group?: string | null;
  sex?: "male" | "female" | "double" | "none";
}

export interface PlayerDomNodes {
  handcards1: VirtualElement;
  equips: VirtualElement;
  judgements: VirtualElement;
  expansions: VirtualElement;
}

export class PlayerEntity extends VirtualElement {
  readonly playerId: string;
  seatIndex: number;
  nickname: string;
  isAI: boolean;
  connected: boolean;
  alive = true;
  hp: number;
  maxHp: number;
  hujia = 0;
  identity: Identity;
  identityShown: boolean;
  character: string | null;
  character2: string | null = null;
  group: string | null;
  sex: "male" | "female" | "double" | "none";
  readonly marks: Record<string, number> = {};
  readonly skills: string[] = [];
  linked = false;
  turnedOver = false;
  jiuActive = false;
  jiuUsedThisTurn = 0;
  readonly usedLimitedSkills = new Set<string>();
  readonly awakenedSkills = new Set<string>();
  readonly node: PlayerDomNodes;

  constructor(init: PlayerInit) {
    super("div");
    this.classList.add("player");
    this.playerId = init.playerId;
    this.seatIndex = init.seatIndex;
    this.nickname = init.nickname;
    this.isAI = init.isAI;
    this.connected = init.connected ?? true;
    this.hp = init.hp ?? 4;
    this.maxHp = init.maxHp ?? 4;
    this.identity = init.identity ?? "unknown";
    this.identityShown = init.identityShown ?? false;
    this.character = init.character ?? null;
    this.group = init.group ?? null;
    this.sex = init.sex ?? "male";
    this.dataset.position = String(init.seatIndex);

    this.node = {
      handcards1: createVirtualElement("div", "handcards"),
      equips: createVirtualElement("div", "equips"),
      judgements: createVirtualElement("div", "judges"),
      expansions: createVirtualElement("div", "expansions"),
    };
    this.appendChild(this.node.handcards1);
    this.appendChild(this.node.equips);
    this.appendChild(this.node.judgements);
    this.appendChild(this.node.expansions);
  }

  isDead(): boolean {
    return !this.alive;
  }

  isAlive(): boolean {
    return this.alive;
  }

  getCards(zone: "h" | "e" | "j" | "he" | "hej" = "h"): CardEntity[] {
    const cards: CardEntity[] = [];
    if (zone.includes("h")) {
      for (const n of this.node.handcards1.childNodes) {
        if (n instanceof CardEntity) cards.push(n);
      }
    }
    if (zone.includes("e")) {
      for (const n of this.node.equips.childNodes) {
        if (n instanceof CardEntity) cards.push(n);
      }
    }
    if (zone.includes("j")) {
      for (const n of this.node.judgements.childNodes) {
        if (n instanceof CardEntity) cards.push(n);
      }
    }
    return cards;
  }

  addHandCard(card: CardEntity): void {
    this.node.handcards1.appendChild(card);
  }

  addEquipCard(card: CardEntity): void {
    this.node.equips.appendChild(card);
  }

  addJudgeCard(card: CardEntity): void {
    this.node.judgements.appendChild(card);
  }

  addMark(key: string, count = 1): void {
    if (count <= 0) return;
    this.marks[key] = (this.marks[key] ?? 0) + count;
  }

  removeMark(key: string, count = 1): void {
    if (count <= 0) return;
    const next = (this.marks[key] ?? 0) - count;
    if (next <= 0) {
      delete this.marks[key];
    } else {
      this.marks[key] = next;
    }
  }

  countMark(key: string): number {
    return this.marks[key] ?? 0;
  }
}
