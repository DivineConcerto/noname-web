import {createFullYingbianDeck} from "./cards/yingbian-full.js";
export {YINGBIAN_161_DECK} from "./cards/yingbian-full.js";
import type { CardEntity } from "../runtime/entities.js";
import type { SkillDefinition } from "../skill/types.js";
import {
  createExtraDeck,
  EXTRA_52_DECK, EXTRA_53_DECK,
  EXTRA_CARD_META,
  EXTRA_EQUIP_SKILLS,
} from "./cards/extra.js";
import {
  createStandardDeck,
  STANDARD_108_DECK,
  STANDARD_CARD_META,
  STANDARD_EQUIP_SKILLS,
  type CardMeta,
} from "./cards/standard.js";
import {
  createYingbianDeck,
  YINGBIAN_40_DECK,
  YINGBIAN_CARD_META,
  YINGBIAN_EQUIP_SKILLS,
} from "./cards/yingbian.js";
import { CLAN_CHARACTERS, CLAN_SKILLS } from "./characters/clan.js";
import { FENG_CHARACTERS, FENG_SKILLS } from "./characters/feng.js";
import { HUO_CHARACTERS, HUO_SKILLS } from "./characters/huo.js";
import { JSRG_CHARACTERS, JSRG_SKILLS } from "./characters/jsrg.js";
import { LIN_CHARACTERS, LIN_SKILLS } from "./characters/lin.js";
import { MOBILE_CHARACTERS, MOBILE_SKILLS } from "./characters/mobile.js";
import { OLD_CHARACTERS, OLD_SKILLS } from "./characters/old.js";
import { REFRESH_CHARACTERS, REFRESH_SKILLS } from "./characters/refresh.js";
import { SB_CHARACTERS, SB_SKILLS } from "./characters/sb.js";
import { SHAN_CHARACTERS, SHAN_SKILLS } from "./characters/shan.js";
import { SHEN_CHARACTERS, SHEN_SKILLS } from "./characters/shen.js";
import { SP_CHARACTERS, SP_SKILLS } from "./characters/sp.js";
import {
  STANDARD_CHARACTER_SKILLS,
  STANDARD_CHARACTERS,
  type CharacterDefinition,
} from "./characters/standard.js";
import { TW_CHARACTERS, TW_SKILLS } from "./characters/tw.js";
import { XINGHUO_CHARACTERS, XINGHUO_SKILLS } from "./characters/xinghuo.js";
import { YIJIANG_CHARACTERS, YIJIANG_SKILLS } from "./characters/yijiang.js";

export const ALL_CARD_META: Record<string, CardMeta> = {
  ...STANDARD_CARD_META,
  ...EXTRA_CARD_META,
  ...YINGBIAN_CARD_META,
};

export const CHARACTER_PACKS: Record<string, CharacterDefinition[]> = {
  standard: STANDARD_CHARACTERS,
  feng: FENG_CHARACTERS,
  huo: HUO_CHARACTERS,
  lin: LIN_CHARACTERS,
  shan: SHAN_CHARACTERS,
  refresh: REFRESH_CHARACTERS,
  shen: SHEN_CHARACTERS,
  yijiang: YIJIANG_CHARACTERS,
  sb: SB_CHARACTERS,
  sp: SP_CHARACTERS,
  mobile: MOBILE_CHARACTERS,
  old: OLD_CHARACTERS,
  clan: CLAN_CHARACTERS,
  tw: TW_CHARACTERS,
  jsrg: JSRG_CHARACTERS,
  xinghuo: XINGHUO_CHARACTERS,
};

export const ALL_CHARACTERS: CharacterDefinition[] = [
  ...STANDARD_CHARACTERS,
  ...FENG_CHARACTERS,
  ...HUO_CHARACTERS,
  ...LIN_CHARACTERS,
  ...SHAN_CHARACTERS,
  ...REFRESH_CHARACTERS,
  ...SHEN_CHARACTERS,
  ...YIJIANG_CHARACTERS,
  ...SB_CHARACTERS,
  ...SP_CHARACTERS,
  ...MOBILE_CHARACTERS,
  ...OLD_CHARACTERS,
  ...CLAN_CHARACTERS,
  ...TW_CHARACTERS,
  ...JSRG_CHARACTERS,
  ...XINGHUO_CHARACTERS,
];

export const ALL_CHARACTER_BY_ID: Record<string, CharacterDefinition> = Object.fromEntries(
  ALL_CHARACTERS.map((c) => [c.id, c])
);

export const ALL_SKILLS: SkillDefinition[] = [
  ...STANDARD_EQUIP_SKILLS,
  ...EXTRA_EQUIP_SKILLS,
  ...YINGBIAN_EQUIP_SKILLS,
  ...STANDARD_CHARACTER_SKILLS,
  ...FENG_SKILLS,
  ...HUO_SKILLS,
  ...LIN_SKILLS,
  ...SHAN_SKILLS,
  ...REFRESH_SKILLS,
  ...SHEN_SKILLS,
  ...YIJIANG_SKILLS,
  ...SB_SKILLS,
  ...SP_SKILLS,
  ...MOBILE_SKILLS,
  ...OLD_SKILLS,
  ...CLAN_SKILLS,
  ...TW_SKILLS,
  ...JSRG_SKILLS,
  ...XINGHUO_SKILLS,
];

export const ALL_SKILL_BY_ID: Record<string, SkillDefinition> = Object.fromEntries(
  ALL_SKILLS.map((s) => [s.id, s])
);

export const ALL_CHARACTER_ZH: Record<string, string> = Object.fromEntries(
  ALL_CHARACTERS.map((c) => [c.id, c.zhName])
);

export const ALL_SKILL_INFO: Record<string, { name: string; desc: string }> = Object.fromEntries(
  ALL_SKILLS.map((s) => [s.id, { name: s.name, desc: s.description ?? "" }])
);

export function buildDeck(enabledCardPacks: string[] = ["standard", "extra"]): CardEntity[] {
  const packs = enabledCardPacks.length > 0 ? enabledCardPacks : ["standard"];
  if (packs.includes("yingbian-full")) return createFullYingbianDeck(ALL_CARD_META);
  const deck: CardEntity[] = [];
  if (packs.includes("standard")) {
    deck.push(...createStandardDeck());
  }
  if (packs.includes("extra")) {
    deck.push(...createExtraDeck(ALL_CARD_META));
  }
  if (packs.includes("yingbian")) {
    deck.push(...createYingbianDeck(ALL_CARD_META));
  }
  return deck.length > 0 ? deck : createStandardDeck();
}

export function buildCharacterPool(
  enabledCharPacks: string[] = [
    "standard",
    "feng",
    "huo",
    "lin",
    "shan",
    "refresh",
    "shen",
    "yijiang",
    "sb",
    "sp",
    "mobile",
    "old",
    "clan",
    "tw",
    "jsrg",
    "xinghuo",
  ]
): CharacterDefinition[] {
  const pool: CharacterDefinition[] = [];
  const seen = new Set<string>();
  for (const packId of enabledCharPacks) {
    const list = CHARACTER_PACKS[packId];
    if (!list) continue;
    for (const c of list) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        pool.push(c);
      }
    }
  }
  return pool.length > 0 ? pool : [...STANDARD_CHARACTERS];
}

export function getAnyCardZhName(name: string): string {
  return ALL_CARD_META[name]?.zhName ?? name;
}

export {
  STANDARD_108_DECK,
  EXTRA_52_DECK, EXTRA_53_DECK,
  YINGBIAN_40_DECK,
  STANDARD_CARD_META,
  EXTRA_CARD_META,
  YINGBIAN_CARD_META,
  STANDARD_CHARACTERS,
  FENG_CHARACTERS,
  HUO_CHARACTERS,
  LIN_CHARACTERS,
  SHAN_CHARACTERS,
  REFRESH_CHARACTERS,
  SHEN_CHARACTERS,
  YIJIANG_CHARACTERS,
  SB_CHARACTERS,
  SP_CHARACTERS,
  MOBILE_CHARACTERS,
  OLD_CHARACTERS,
  CLAN_CHARACTERS,
  TW_CHARACTERS,
  JSRG_CHARACTERS,
  XINGHUO_CHARACTERS,
  type CardMeta,
  type CharacterDefinition,
};
