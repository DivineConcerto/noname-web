import type { CardNature, CardSuit } from "@noname/protocol";
import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import type { CardMeta } from "./standard.js";

export const EXTRA_CARD_META: Record<string, CardMeta> = {
  jiu: { name: "jiu", zhName: "酒", type: "basic" },
  tiesuo: { name: "tiesuo", zhName: "铁索连环", type: "trick" },
  huogong: { name: "huogong", zhName: "火攻", type: "trick" },
  bingliang: { name: "bingliang", zhName: "兵粮寸断", type: "delay" },

  guding: { name: "guding", zhName: "古锭刀", type: "equip", subtype: "equip1", attackRange: 2 },
  zhuque: { name: "zhuque", zhName: "朱雀羽扇", type: "equip", subtype: "equip1", attackRange: 4 },
  tengjia: { name: "tengjia", zhName: "藤甲", type: "equip", subtype: "equip2" },
  baiyin: { name: "baiyin", zhName: "白银狮子", type: "equip", subtype: "equip2" },
  hualiu: { name: "hualiu", zhName: "骅骝", type: "equip", subtype: "equip3" },
};

/** Legacy 52-card baseline; the current reference also includes a diamond-five 木牛流马. */
export const EXTRA_52_DECK: ReadonlyArray<readonly [CardSuit, number, string, CardNature?]> = [
  ["heart", 4, "sha", "fire"],
  ["heart", 7, "sha", "fire"],
  ["heart", 10, "sha", "fire"],
  ["diamond", 4, "sha", "fire"],
  ["diamond", 5, "sha", "fire"],
  ["spade", 4, "sha", "thunder"],
  ["spade", 5, "sha", "thunder"],
  ["spade", 6, "sha", "thunder"],
  ["spade", 7, "sha", "thunder"],
  ["spade", 8, "sha", "thunder"],
  ["club", 5, "sha", "thunder"],
  ["club", 6, "sha", "thunder"],
  ["club", 7, "sha", "thunder"],
  ["club", 8, "sha", "thunder"],
  ["heart", 8, "shan"],
  ["heart", 9, "shan"],
  ["heart", 11, "shan"],
  ["heart", 12, "shan"],
  ["diamond", 6, "shan"],
  ["diamond", 7, "shan"],
  ["diamond", 8, "shan"],
  ["diamond", 10, "shan"],
  ["diamond", 11, "shan"],
  ["heart", 5, "tao"],
  ["heart", 6, "tao"],
  ["diamond", 2, "tao"],
  ["diamond", 3, "tao"],
  ["diamond", 9, "jiu"],
  ["spade", 3, "jiu"],
  ["spade", 9, "jiu"],
  ["club", 3, "jiu"],
  ["club", 9, "jiu"],

  ["diamond", 13, "hualiu"],
  ["club", 1, "baiyin"],
  ["spade", 2, "tengjia"],
  ["club", 2, "tengjia"],
  ["spade", 1, "guding"],
  ["diamond", 1, "zhuque"],

  ["heart", 2, "huogong"],
  ["heart", 3, "huogong"],
  ["diamond", 12, "huogong"],
  ["spade", 11, "tiesuo"],
  ["spade", 12, "tiesuo"],
  ["club", 10, "tiesuo"],
  ["club", 11, "tiesuo"],
  ["club", 12, "tiesuo"],
  ["club", 13, "tiesuo"],
  ["heart", 1, "wuxie"],
  ["heart", 13, "wuxie"],
  ["spade", 13, "wuxie"],
  ["spade", 10, "bingliang"],
  ["club", 4, "bingliang"],
];

export const EXTRA_53_DECK: typeof EXTRA_52_DECK = [...EXTRA_52_DECK, ["diamond",5,"muniu"]];

export function createExtraDeck(metaLookup: Record<string, CardMeta>): CardEntity[] {
  return EXTRA_53_DECK.map(([suit, number, name, nature], idx) => {
    const meta = metaLookup[name]!;
    return new CardEntity({
      cardId: `ext_${idx + 1}_${name}${nature ? "_" + nature : ""}`,
      name,
      suit,
      number,
      nature: nature ?? "",
      type: meta.type,
      subtype: meta.subtype,
    });
  });
}

export const EXTRA_EQUIP_SKILLS: SkillDefinition[] = [
  {
    id: "equip_tengjia",
    name: "藤甲",
    equipSkill: true,
    equipSubtype: "equip2",
    forced: true,
    trigger: { target: ["shaBefore", "damageBefore"] },
    filter: (match, event, player) => {
      if (match.isArmorIgnored(player, event)) return false;
      if (event.name === "sha") {
        const card = event.card as CardEntity | undefined;
        const effNature = (event.damageNature as string | undefined) || card?.nature;
        return Boolean(card && !effNature);
      }
      if (event.name === "damage") {
        return event.nature === "fire";
      }
      return false;
    },
    content: (match, event, player) => {
      if (event.name === "sha") {
        match.log(`${player.nickname} 的【藤甲】抵消了普通【杀】`);
        event.cancel();
      } else if (event.name === "damage" && event.nature === "fire") {
        event.num = Number(event.num ?? 1) + 1;
        match.log(`${player.nickname} 的【藤甲】使火焰伤害+1！`);
      }
    },
  },
  {
    id: "equip_baiyin",
    name: "白银狮子",
    equipSkill: true,
    equipSubtype: "equip2",
    forced: true,
    trigger: { target: "damageBefore" },
    filter: (match, event, player) => {
      if (match.isArmorIgnored(player, event)) return false;
      return Number(event.num ?? 1) > 1;
    },
    content: (match, event, player) => {
      event.num = 1;
      match.log(`${player.nickname} 的【白银狮子】将伤害防止至 1 点`);
    },
  },
  {
    id: "equip_guding",
    name: "古锭刀",
    equipSkill: true,
    equipSubtype: "equip1",
    forced: true,
    trigger: { source: "damageBefore" },
    filter: (_match, event) => {
      const card = event.card as CardEntity | undefined;
      const target = event.target;
      return Boolean(card && card.name === "sha" && target && target.getCards("h").length === 0);
    },
    content: (match, event, player) => {
      event.num = Number(event.num ?? 1) + 1;
      match.log(`${player.nickname} 的【古锭刀】对无手牌目标伤害+1！`);
    },
  },
  {
    id: "equip_zhuque",
    name: "朱雀羽扇",
    equipSkill: true,
    equipSubtype: "equip1",
    trigger: { player: "shaBegin" },
    filter: (_match, event) => {
      const card = event.card as CardEntity | undefined;
      return Boolean(card && !card.nature);
    },
    content: (match, event, player) => {
      event.damageNature = "fire";
      match.log(`${player.nickname} 发动【朱雀羽扇】，此【杀】视为火【杀】`);
    },
  },
  {
    id: "equip_hualiu",
    name: "骅骝",
    equipSkill: true,
    equipSubtype: "equip3",
    mod: { globalTo: (_from, _to, current) => current + 1 },
  },
];
