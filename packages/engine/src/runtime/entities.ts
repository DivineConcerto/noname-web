import type {
  CardNature,
  CardSnapshot,
  CardSuit,
  Identity,
} from "@noname/protocol";
import { createVirtualElement, VirtualElement } from "../vdom/index.js";

export type CardColor = "red" | "black" | "none";
export type SkillCardPosition = "h" | "hs" | "he" | "hes";

export interface CardInit {
  cardId: string;
  name: string;
  suit: CardSuit;
  number: number;
  nature?: CardNature;
  type?: "basic" | "trick" | "delay" | "equip";
  subtype?: string;
  yingbianTags?: readonly string[];
  color?: CardColor;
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
  expansionKey?: string;
  readonly yingbianTags: readonly string[];
  private readonly virtualColor?: CardColor;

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
    this.yingbianTags = init.yingbianTags ?? [];
    this.virtualColor = init.color;
    this.dataset.cardId = init.cardId;
    this.dataset.cardName = init.name;
    if (this.nature) {
      this.classList.add(this.nature);
    }
  }

  get color(): CardColor {
    return this.virtualColor ?? (this.suit === "heart" || this.suit === "diamond" ? "red"
      : this.suit === "spade" || this.suit === "club" ? "black" : "none");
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
      ...(this.yingbianTags.length ? {yingbianTags:[...this.yingbianTags]} : {}),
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
  lastBasicOrTrick?: {name:string;nature:CardNature};

  cardForOwner(card: CardEntity): CardSnapshot {
    const data=card.toSnapshot();
    if (card.suit === "spade" && this.skills.includes("hongyan")) data.suit = "heart";
    if (this.skills.includes("wushen") && data.suit==="heart") return {...data,viewAs:"sha",viewAsNature:""};
    return card.name==="suijiyingbian" && this.lastBasicOrTrick
      ? {...data, viewAs:this.lastBasicOrTrick.name,viewAsNature:this.lastBasicOrTrick.nature} : data;
  }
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

  /** 木牛's cards are children of the equipped object, not part of the hand.
   * Moving the equipment between equipped slots moves its hidden cargo atomically. */
  storedCards(): CardEntity[] {
    const ox = this.getCards("e").find(c=>c.name === "muniu");
    return ox ? ox.childNodes.filter((c):c is CardEntity=>c instanceof CardEntity) : [];
  }

  getExpansionCards(key?: string): CardEntity[] {
    return this.node.expansions.childNodes.filter((card): card is CardEntity =>
      card instanceof CardEntity && (!key || card.expansionKey === key));
  }

  getPublicMarks(): Record<string, number> {
    const marks = {...this.marks};
    for (const card of this.getExpansionCards()) {
      const key = card.expansionKey;
      if (key) marks[key] = (marks[key] ?? 0) + 1;
    }
    return marks;
  }

  cardsForPlay(includeEquip = false): CardEntity[] {
    return this.getSkillCards(includeEquip ? "hes" : "hs");
  }

  getSkillCards(position: SkillCardPosition): CardEntity[] {
    const cards = this.getCards(position.includes("e") ? "he" : "h");
    if (position.includes("s")) cards.push(...this.storedCards());
    return cards;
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
