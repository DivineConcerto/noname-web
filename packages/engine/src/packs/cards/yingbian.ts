import type { CardNature, CardSuit } from "@noname/protocol";
import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import type { CardMeta } from "./standard.js";

/**
 * 应变 / 用间 扩充卡牌包 (40 张, 100% 对齐十周年UI .webp 原版卡面)
 */
export const YINGBIAN_CARD_META: Record<string, CardMeta> = {
  du: { name: "du", zhName: "毒", type: "basic" },
  dongzhuxianji: { name: "dongzhuxianji", zhName: "洞烛先机", type: "trick" },
  chuqibuyi: { name: "chuqibuyi", zhName: "出其不意", type: "trick" },
  zhujinqiyuan: { name: "zhujinqiyuan", zhName: "逐近弃远", type: "trick" },
  shuiyanqijunx: { name: "shuiyanqijunx", zhName: "水淹七军", type: "trick" },
  chiling: { name: "chiling", zhName: "敕令", type: "trick" },
  suijiyingbian: { name: "suijiyingbian", zhName: "随机应变", type: "trick" },

  wuxinghelingshan: {
    name: "wuxinghelingshan",
    zhName: "五行鹤翎扇",
    type: "equip",
    subtype: "equip1",
    attackRange: 4,
  },
  wutiesuolian: {name:"wutiesuolian",zhName:"乌铁锁链",type:"equip",subtype:"equip1",attackRange:3},
  huxinjing: {name:"huxinjing",zhName:"护心镜",type:"equip",subtype:"equip2"},
  qibaodao: {
    name: "qibaodao",
    zhName: "七宝刀",
    type: "equip",
    subtype: "equip1",
    attackRange: 2,
  },
  heiguangkai: { name: "heiguangkai", zhName: "黑光铠", type: "equip", subtype: "equip2" },
  yinfengyi: { name: "yinfengyi", zhName: "引蜂衣", type: "equip", subtype: "equip2" },
  taigongyinfu: { name: "taigongyinfu", zhName: "太公阴符", type: "equip", subtype: "equip5" },
  tianjitu: { name: "tianjitu", zhName: "天机图", type: "equip", subtype: "equip5" },
  muniu: { name: "muniu", zhName: "木牛流马", type: "equip", subtype: "equip5" },
  tongque: { name: "tongque", zhName: "铜雀", type: "equip", subtype: "equip5" },
};

export const YINGBIAN_40_DECK: ReadonlyArray<readonly [CardSuit, number, string, CardNature?]> = [
  // 冰杀 x5
  ["spade", 7, "sha", "ice"],
  ["spade", 8, "sha", "ice"],
  ["spade", 8, "sha", "ice"],
  ["spade", 9, "sha", "ice"],
  ["spade", 10, "sha", "ice"],
  // 毒 x5
  ["spade", 4, "du"],
  ["spade", 5, "du"],
  ["spade", 9, "du"],
  ["club", 4, "du"],
  ["diamond", 10, "du"],
  // 洞烛先机 x4
  ["heart", 7, "dongzhuxianji"],
  ["heart", 8, "dongzhuxianji"],
  ["heart", 9, "dongzhuxianji"],
  ["heart", 11, "dongzhuxianji"],
  // 出其不意 x4
  ["heart", 3, "chuqibuyi"],
  ["diamond", 12, "chuqibuyi"],
  ["club", 7, "chuqibuyi"],
  ["spade", 11, "chuqibuyi"],
  // 逐近弃远 x4
  ["spade", 3, "zhujinqiyuan"],
  ["club", 3, "zhujinqiyuan"],
  ["club", 4, "zhujinqiyuan"],
  ["diamond", 3, "zhujinqiyuan"],
  // 水淹七军 x3
  ["club", 7, "shuiyanqijunx"],
  ["spade", 7, "shuiyanqijunx"],
  ["diamond", 7, "shuiyanqijunx"],
  // 敕令 x2
  ["spade", 13, "chiling"],
  ["heart", 13, "chiling"],
  // 随机应变 x3
  ["heart", 6, "suijiyingbian"],
  ["diamond", 6, "suijiyingbian"],
  ["club", 6, "suijiyingbian"],
  // 装备 x10
  ["diamond", 1, "wuxinghelingshan"],
  ["spade", 6, "qibaodao"],
  ["club", 2, "heiguangkai"],
  ["spade", 2, "heiguangkai"],
  ["club", 12, "yinfengyi"],
  ["spade", 1, "taigongyinfu"],
  ["club", 12, "tianjitu"],
  ["diamond", 5, "muniu"],
  ["club", 5, "muniu"],
  ["spade", 5, "tongque"],
];

export function createYingbianDeck(allMeta: Record<string, CardMeta>): CardEntity[] {
  return YINGBIAN_40_DECK.map(([suit, number, name, nature], idx) => {
    const meta = allMeta[name] ?? YINGBIAN_CARD_META[name] ?? { name, zhName: name, type: "basic" as const };
    return new CardEntity({
      cardId: `yb_${idx + 1}_${name}`,
      name,
      suit,
      number,
      nature: nature ?? "",
      type: meta.type,
      subtype: meta.subtype,
    });
  });
}

export const YINGBIAN_EQUIP_SKILLS: SkillDefinition[] = [
  {
    id:"equip_wuxinghelingshan",equipSkill:true,equipSubtype:"equip1",name:"五行鹤翎扇",
    description:"声明使用属性杀时，可将其改为另一种属性。本移植提供火、雷、冰。",
  },
  {
    id:"equip_wutiesuolian",equipSkill:true,equipSubtype:"equip1",name:"乌铁锁链",
    description:"锁定技，指定未横置的角色为杀的目标时，将其横置。",
    forced:true,trigger:{player:"shaBegin"},
    content:async(match,event)=>{if(event.target && !event.target.linked) await match.link(event.target,true);},
  },
  {
    id:"equip_huxinjing",equipSkill:true,equipSubtype:"equip2",name:"护心镜",
    description:"当伤害大于1或足以令你濒死时，可弃置护心镜，防止此伤害。",
  },
  {
    id: "equip_qibaodao",
    equipSkill: true,
    equipSubtype: "equip1",
    name: "七宝刀",
    description: "锁定技，你使用【杀】无视目标防具；若目标未受伤，此【杀】伤害+1。",
    forced: true,
    trigger: { player: "shaBegin" },
    filter: (_match, event) => Boolean((event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined) && (event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined)?.name === "sha"),
    content: async (match, event, player) => {
      event.ignoreArmor = true;
      match.emitSkillTrigger(player, "equip_qibaodao");
      if ((event.target as import("../../runtime/entities.js").PlayerEntity | undefined) && (event.target as import("../../runtime/entities.js").PlayerEntity | undefined)?.hp === (event.target as import("../../runtime/entities.js").PlayerEntity | undefined)?.maxHp) {
        event.extraDamage = Number(event.extraDamage ?? 0) + 1;
        match.log(`${player.nickname} 的【七宝刀】对未受伤目标伤害+1！`);
      }
    },
  },
  {
    id: "equip_heiguangkai",
    equipSkill: true,
    equipSubtype: "equip2",
    name: "黑光铠",
    description: "多目标【杀】、伤害锦囊或黑色普通锦囊对你无效。",
    forced: true,
  },
  {
    id: "equip_yinfengyi",
    equipSkill: true,
    equipSubtype: "equip2",
    name: "引蜂衣",
    description: "锁定技，你受到锦囊牌伤害+1；结束阶段，你摸一张牌。",
    forced: true,
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "equip_yinfengyi");
      await match.draw(player, 1);
    },
  },
  {
    id: "equip_taigongyinfu",
    equipSkill: true,
    equipSubtype: "equip5",
    name: "太公阴符",
    description: "出牌阶段开始时，可横置或重置一名角色；出牌阶段结束时，可重铸一张手牌。",
    trigger: { player: ["phaseUseBegin","phaseUseEnd"] },
    content: async (match, event, player) => {
      if (event.triggername === "phaseUseEnd") {
        const c=await match.askChooseCard(player,player.getCards("h"),[1,1],"【太公阴符】可重铸一张手牌",false);
        if (c[0]) await match.recast(player,c[0]);
        return;
      }
      const targets = await match.askChooseTarget(
        player,
        match.alivePlayers,
        [1, 1],
        "【太公阴符】选择一名角色横置/重置（或取消）",
        false
      );
      if (targets[0]) {
        match.emitSkillTrigger(player, "equip_taigongyinfu", targets);
        await match.link(targets[0]);
      }
    },
  },
  {
    id: "equip_tianjitu",
    equipSkill: true,
    equipSubtype: "equip5",
    name: "天机图",
    description: "装备时，弃置一张其他牌；失去装备区里的【天机图】后，将手牌摸至五张。",
    forced: true,
  },
  {
    id: "equip_muniu",
    equipSkill: true,
    equipSubtype: "equip5",
    name: "木牛流马",
    description: "出牌阶段限一次，将一张手牌扣置于此牌下，再可将木牛移给另一名角色。持有者可使用或打出所扣的牌。",
    enable: ["phaseUse"],
    canActivate: (match, player) => {
      const ox = player.getCards("e").find(c=>c.name === "muniu");
      return !!ox && player.getCards("h").length > 0 && !match.getTurnFlag(player,"ox:"+ox.cardId);
    },
    activate: (match, player) => match.storeInWoodenOx(player),
  },
  {
    id: "equip_tongque",
    equipSkill: true,
    equipSubtype: "equip5",
    name: "铜雀",
    description: "锁定技，每回合你使用的第一张带有应变效果的牌无视条件发动应变。",
    forced: true,
  },
];
