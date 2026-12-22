import type { CardSuit } from "@noname/protocol";
import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";

export type CardType = "basic" | "trick" | "delay" | "equip";
export type EquipSubtype = "equip1" | "equip2" | "equip3" | "equip4" | "equip5";

export interface CardMeta {
  name: string;
  zhName: string;
  type: CardType;
  subtype?: EquipSubtype;
  attackRange?: number;
}

export function isRedSuit(suit: CardSuit): boolean {
  return suit === "heart" || suit === "diamond";
}

export function isBlackSuit(suit: CardSuit): boolean {
  return suit === "spade" || suit === "club";
}

export const STANDARD_CARD_META: Record<string, CardMeta> = {
  sha: { name: "sha", zhName: "杀", type: "basic" },
  shan: { name: "shan", zhName: "闪", type: "basic" },
  tao: { name: "tao", zhName: "桃", type: "basic" },

  wugu: { name: "wugu", zhName: "五谷丰登", type: "trick" },
  taoyuan: { name: "taoyuan", zhName: "桃园结义", type: "trick" },
  nanman: { name: "nanman", zhName: "南蛮入侵", type: "trick" },
  wanjian: { name: "wanjian", zhName: "万箭齐发", type: "trick" },
  juedou: { name: "juedou", zhName: "决斗", type: "trick" },
  wuzhong: { name: "wuzhong", zhName: "无中生有", type: "trick" },
  shunshou: { name: "shunshou", zhName: "顺手牵羊", type: "trick" },
  guohe: { name: "guohe", zhName: "过河拆桥", type: "trick" },
  jiedao: { name: "jiedao", zhName: "借刀杀人", type: "trick" },
  wuxie: { name: "wuxie", zhName: "无懈可击", type: "trick" },

  lebu: { name: "lebu", zhName: "乐不思蜀", type: "delay" },
  shandian: { name: "shandian", zhName: "闪电", type: "delay" },

  zhuge: { name: "zhuge", zhName: "诸葛连弩", type: "equip", subtype: "equip1", attackRange: 1 },
  cixiong: { name: "cixiong", zhName: "雌雄双股剑", type: "equip", subtype: "equip1", attackRange: 2 },
  qinggang: { name: "qinggang", zhName: "青釭剑", type: "equip", subtype: "equip1", attackRange: 2 },
  hanbing: { name: "hanbing", zhName: "寒冰剑", type: "equip", subtype: "equip1", attackRange: 2 },
  qinglong: { name: "qinglong", zhName: "青龙偃月刀", type: "equip", subtype: "equip1", attackRange: 3 },
  zhangba: { name: "zhangba", zhName: "丈八蛇矛", type: "equip", subtype: "equip1", attackRange: 3 },
  guanshi: { name: "guanshi", zhName: "贯石斧", type: "equip", subtype: "equip1", attackRange: 3 },
  fangtian: { name: "fangtian", zhName: "方天画戟", type: "equip", subtype: "equip1", attackRange: 4 },
  qilin: { name: "qilin", zhName: "麒麟弓", type: "equip", subtype: "equip1", attackRange: 5 },

  bagua: { name: "bagua", zhName: "八卦阵", type: "equip", subtype: "equip2" },
  renwang: { name: "renwang", zhName: "仁王盾", type: "equip", subtype: "equip2" },

  jueying: { name: "jueying", zhName: "绝影", type: "equip", subtype: "equip3" },
  dilu: { name: "dilu", zhName: "的卢", type: "equip", subtype: "equip3" },
  zhuahuang: { name: "zhuahuang", zhName: "爪黄飞电", type: "equip", subtype: "equip3" },

  chitu: { name: "chitu", zhName: "赤兔", type: "equip", subtype: "equip4" },
  dawan: { name: "dawan", zhName: "大宛", type: "equip", subtype: "equip4" },
  zixin: { name: "zixin", zhName: "紫骍", type: "equip", subtype: "equip4" },
};

/** Exact 108-card Standard deck from Noname v1.11.7 card/standard.js */
export const STANDARD_108_DECK: ReadonlyArray<readonly [CardSuit, number, string]> = [
  ["spade", 7, "sha"],
  ["spade", 8, "sha"],
  ["spade", 8, "sha"],
  ["spade", 9, "sha"],
  ["spade", 9, "sha"],
  ["spade", 10, "sha"],
  ["spade", 10, "sha"],
  ["club", 2, "sha"],
  ["club", 3, "sha"],
  ["club", 4, "sha"],
  ["club", 5, "sha"],
  ["club", 6, "sha"],
  ["club", 7, "sha"],
  ["club", 8, "sha"],
  ["club", 8, "sha"],
  ["club", 9, "sha"],
  ["club", 9, "sha"],
  ["club", 10, "sha"],
  ["club", 10, "sha"],
  ["club", 11, "sha"],
  ["club", 11, "sha"],
  ["heart", 10, "sha"],
  ["heart", 10, "sha"],
  ["heart", 11, "sha"],
  ["diamond", 6, "sha"],
  ["diamond", 7, "sha"],
  ["diamond", 8, "sha"],
  ["diamond", 9, "sha"],
  ["diamond", 10, "sha"],
  ["diamond", 13, "sha"],
  ["heart", 2, "shan"],
  ["heart", 2, "shan"],
  ["heart", 13, "shan"],
  ["diamond", 2, "shan"],
  ["diamond", 2, "shan"],
  ["diamond", 3, "shan"],
  ["diamond", 4, "shan"],
  ["diamond", 5, "shan"],
  ["diamond", 6, "shan"],
  ["diamond", 7, "shan"],
  ["diamond", 8, "shan"],
  ["diamond", 9, "shan"],
  ["diamond", 10, "shan"],
  ["diamond", 11, "shan"],
  ["diamond", 11, "shan"],
  ["heart", 3, "tao"],
  ["heart", 4, "tao"],
  ["heart", 6, "tao"],
  ["heart", 7, "tao"],
  ["heart", 8, "tao"],
  ["heart", 9, "tao"],
  ["heart", 12, "tao"],
  ["diamond", 12, "tao"],

  ["spade", 2, "bagua"],
  ["club", 2, "bagua"],
  ["spade", 5, "jueying"],
  ["club", 5, "dilu"],
  ["heart", 13, "zhuahuang"],
  ["heart", 5, "chitu"],
  ["spade", 13, "dawan"],
  ["diamond", 13, "zixin"],
  ["club", 1, "zhuge"],
  ["diamond", 1, "zhuge"],
  ["spade", 2, "cixiong"],
  ["spade", 6, "qinggang"],
  ["spade", 5, "qinglong"],
  ["spade", 12, "zhangba"],
  ["diamond", 5, "guanshi"],
  ["diamond", 12, "fangtian"],
  ["heart", 5, "qilin"],

  ["heart", 3, "wugu"],
  ["heart", 4, "wugu"],
  ["heart", 1, "taoyuan"],
  ["spade", 7, "nanman"],
  ["spade", 13, "nanman"],
  ["club", 7, "nanman"],
  ["heart", 1, "wanjian"],
  ["spade", 1, "juedou"],
  ["club", 1, "juedou"],
  ["diamond", 1, "juedou"],
  ["heart", 7, "wuzhong"],
  ["heart", 8, "wuzhong"],
  ["heart", 9, "wuzhong"],
  ["heart", 11, "wuzhong"],
  ["spade", 3, "shunshou"],
  ["spade", 4, "shunshou"],
  ["spade", 11, "shunshou"],
  ["diamond", 3, "shunshou"],
  ["diamond", 4, "shunshou"],
  ["spade", 3, "guohe"],
  ["spade", 4, "guohe"],
  ["spade", 12, "guohe"],
  ["club", 3, "guohe"],
  ["club", 4, "guohe"],
  ["heart", 12, "guohe"],
  ["club", 12, "jiedao"],
  ["club", 13, "jiedao"],
  ["spade", 11, "wuxie"],
  ["club", 12, "wuxie"],
  ["club", 13, "wuxie"],
  ["spade", 6, "lebu"],
  ["club", 6, "lebu"],
  ["heart", 6, "lebu"],
  ["spade", 1, "shandian"],
  ["spade", 2, "hanbing"],
  ["club", 2, "renwang"],
  ["heart", 12, "shandian"],
  ["diamond", 12, "wuxie"],
];

export function createStandardDeck(): CardEntity[] {
  return STANDARD_108_DECK.map(([suit, number, name], idx) => {
    const meta = STANDARD_CARD_META[name]!;
    return new CardEntity({
      cardId: `std_${idx + 1}_${name}`,
      name,
      suit,
      number,
      type: meta.type,
      subtype: meta.subtype,
    });
  });
}

export function getCardZhName(name: string): string {
  return STANDARD_CARD_META[name]?.zhName ?? name;
}

/** Equipment skills plugged directly into the SkillRegistry */
export const STANDARD_EQUIP_SKILLS: SkillDefinition[] = [
  {
    id: "equip_zhuge",
    name: "诸葛连弩",
    equipSkill: true,
    equipSubtype: "equip1",
    mod: {
      cardUsable: (cardName, _player, current) => (cardName === "sha" ? 999 : current),
    },
  },
  {
    id: "equip_cixiong",
    name: "雌雄双股剑",
    equipSkill: true,
    equipSubtype: "equip1",
    trigger: { player: "shaBegin" },
    filter: (_match, event, player) => {
      const target = event.target;
      return Boolean(
        target &&
          target.alive &&
          player.sex !== "none" &&
          target.sex !== "none" &&
          player.sex !== target.sex
      );
    },
    content: async (match, event, player) => {
      const target = event.target!;
      const hand = target.getCards("h");
      if (hand.length > 0) {
        const chosen = await match.askChooseCard(
          target,
          hand,
          [1, 1],
          `【雌雄双股剑】请弃置一张手牌，否则 ${player.nickname} 摸一张牌`,
          false
        );
        if (chosen.length === 1) {
          await match.discard(target, chosen);
          return;
        }
      }
      await match.draw(player, 1);
    },
  },
  {
    id: "equip_qinggang",
    name: "青釭剑",
    equipSkill: true,
    equipSubtype: "equip1",
    forced: true,
    trigger: { player: "shaBegin" },
    content: (_match, event) => {
      event.ignoreArmor = true;
    },
  },
  {
    id: "equip_qinglong",
    name: "青龙偃月刀",
    equipSkill: true,
    equipSubtype: "equip1",
    trigger: { player: "shaMiss" },
    filter: (_match, event, player) => {
      const target = event.target;
      return Boolean(
        target &&
          target.alive &&
          player.getCards("h").some((c) => c.name === "sha")
      );
    },
    content: async (match, event, player) => {
      const target = event.target!;
      const shas = player.getCards("h").filter((c) => c.name === "sha");
      const chosen = await match.askChooseCard(
        player,
        shas,
        [1, 1],
        `【青龙偃月刀】你可以对 ${target.nickname} 再使用一张【杀】`,
        false
      );
      if (chosen.length === 1) {
        await match.useCard(player, chosen[0]!, [target], {
          ignoreUsableLimit: true,
          skill: "equip_qinglong",
        });
      }
    },
  },
  {
    id: "equip_zhangba",
    name: "丈八蛇矛",
    equipSkill: true,
    equipSubtype: "equip1",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [2, 2],
    filterCard: (card, player) => player.getCards("h").includes(card),
  },
  {
    id: "equip_guanshi",
    name: "贯石斧",
    equipSkill: true,
    equipSubtype: "equip1",
    trigger: { player: "shaMiss" },
    filter: (_match, _event, player) => {
      // Exclude the weapon itself from discardable cards
      const cards = player.getCards("he").filter((c) => c.name !== "guanshi");
      return cards.length >= 2;
    },
    content: async (match, event, player) => {
      const candidates = player.getCards("he").filter((c) => c.name !== "guanshi");
      const chosen = await match.askChooseCard(
        player,
        candidates,
        [2, 2],
        "【贯石斧】弃置两张牌使此【杀】强制造成伤害",
        false
      );
      if (chosen.length === 2) {
        await match.discard(player, chosen);
        event.forceHit = true;
      }
    },
  },
  {
    id: "equip_fangtian",
    name: "方天画戟",
    equipSkill: true,
    equipSubtype: "equip1",
    // Handled during sha targeting when player uses their last hand card
  },
  {
    id: "equip_qilin",
    name: "麒麟弓",
    equipSkill: true,
    equipSubtype: "equip1",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => {
      const card = event.card as CardEntity | undefined;
      const target = event.target;
      if (!card || card.name !== "sha" || !target || !target.alive) return false;
      return target.getCards("e").some((c) => c.subtype === "equip3" || c.subtype === "equip4");
    },
    content: async (match, event, player) => {
      const target = event.target!;
      const horses = target
        .getCards("e")
        .filter((c) => c.subtype === "equip3" || c.subtype === "equip4");
      if (horses.length === 0) return;
      const chosen = await match.askChooseCard(
        player,
        horses,
        [1, 1],
        `【麒麟弓】弃置 ${target.nickname} 的一匹坐骑`,
        true
      );
      if (chosen.length > 0) {
        await match.discard(target, chosen);
      }
    },
  },
  {
    id: "equip_hanbing",
    name: "寒冰剑",
    equipSkill: true,
    equipSubtype: "equip1",
    trigger: { source: "damageBefore" },
    filter: (_match, event) => {
      const card = event.card as CardEntity | undefined;
      const target = event.target;
      return Boolean(
        card &&
          card.name === "sha" &&
          target &&
          target.alive &&
          target.getCards("he").length > 0
      );
    },
    content: async (match, event, player) => {
      const target = event.target!;
      event.cancel();
      for (let i = 0; i < 2; i++) {
        const cards = target.getCards("he");
        if (cards.length === 0) break;
        const chosen = await match.askChooseCard(
          player,
          cards,
          [1, 1],
          `【寒冰剑】弃置 ${target.nickname} 的第 ${i + 1} 张牌`,
          true
        );
        if (chosen.length > 0) {
          await match.discard(target, chosen);
        }
      }
    },
  },
  {
    id: "equip_bagua",
    name: "八卦阵",
    equipSkill: true,
    equipSubtype: "equip2",
    // Triggered inside askChooseToRespond("shan") when armor is not ignored
  },
  {
    id: "equip_renwang",
    name: "仁王盾",
    equipSkill: true,
    equipSubtype: "equip2",
    forced: true,
    trigger: { target: "shaBefore" },
    filter: (match, event, player) => {
      const card = event.card as CardEntity | undefined;
      if (!card || card.name !== "sha") return false;
      if (match.isArmorIgnored(player, event)) return false;
      return card.suit === "spade" || card.suit === "club";
    },
    content: (match, event, player) => {
      event.cancel();
      match.log(`${player.nickname} 的【仁王盾】抵挡了黑色【杀】！`);
    },
  },
  ...(["jueying", "dilu", "zhuahuang"] as const).map<SkillDefinition>((horse) => ({
    id: `equip_${horse}`,
    name: STANDARD_CARD_META[horse]!.zhName,
    equipSkill: true,
    equipSubtype: "equip3",
    forced: true,
    mod: { globalTo: (_from, _to, current) => current + 1 },
  })),
  ...(["chitu", "dawan", "zixin"] as const).map<SkillDefinition>((horse) => ({
    id: `equip_${horse}`,
    name: STANDARD_CARD_META[horse]!.zhName,
    equipSkill: true,
    equipSubtype: "equip4",
    forced: true,
    mod: { globalFrom: (_from, _to, current) => current - 1 },
  })),
];
