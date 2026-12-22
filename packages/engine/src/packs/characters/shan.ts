import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import type { CharacterDefinition } from "./standard.js";

/** 山包 (7 generals) */
export const SHAN_CHARACTERS: CharacterDefinition[] = [
  { id: "zhanghe", zhName: "张郃", sex: "male", group: "wei", hp: 4, skills: ["qiaobian"] },
  { id: "dengai", zhName: "邓艾", sex: "male", group: "wei", hp: 4, skills: ["tuntian", "zaoxian"] },
  { id: "jiangwei", zhName: "姜维", sex: "male", group: "shu", hp: 4, skills: ["tiaoxin", "zhiji"] },
  { id: "liushan", zhName: "刘禅", sex: "male", group: "shu", hp: 3, skills: ["xiangle", "fangquan"], isZhugong: true },
  { id: "sunce", zhName: "孙策", sex: "male", group: "wu", hp: 4, skills: ["jiang", "hunzi"], isZhugong: true },
  { id: "zhangzhang", zhName: "张昭张纮", sex: "male", group: "wu", hp: 3, skills: ["zhijian", "guzheng"] },
  { id: "caiwenji", zhName: "蔡文姬", sex: "female", group: "qun", hp: 3, skills: ["beige", "duanchang"] },
];

function jixiCard(material: CardEntity | undefined): CardEntity {
  return new CardEntity({cardId: `jixi_${material?.cardId ?? "preview"}`, name:"shunshou", type:"trick",
    suit:material?.suit ?? "none", number:material?.number ?? 0});
}

export const SHAN_SKILLS: SkillDefinition[] = [
  {
    id: "qiaobian",
    name: "巧变",
    description: "你可以弃置一张手牌跳过弃牌阶段。",
    trigger: { player: "phaseDiscardBefore" },
    filter: (match, _event, player) =>
      player.getCards("h").length > match.getMaxHandcard(player) + 1,
    content: async (match, event, player) => {
      const chosen = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【巧变】弃置一张手牌跳过弃牌阶段", false);
      if (chosen.length === 1) {
        await match.discard(player, chosen);
        event.cancel();
      }
    },
  },
  {
    id: "tuntian",
    name: "屯田",
    description: "回合外失去手牌或装备后，可以判定：若不为红桃，将判定牌置为一张「田」；你与其他角色的距离减去田数。",
    trigger: { player: ["loseHandAfter", "loseEquipAfter"] },
    filter: (match, _event, player) => match.currentPlayer !== player && player.alive,
    content: async (match, _event, player) => {
      const res = await match.judge(player, "tuntian", c => c.suit !== "heart");
      if (res.success && res.card) await match.addExpansion(player, "tian", [res.card]);
    },
    mod: { globalFrom: (from, _to, current) => current - from.getExpansionCards("tian").length },
  },
  {
    id: "zaoxian",
    name: "凿险",
    description: "觉醒技，准备阶段，若有至少三张「田」，你失去1点体力上限并获得【急袭】。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("zaoxian") && player.getExpansionCards("tian").length >= 3,
    content: (match, _event, player) => {
      player.awakenedSkills.add("zaoxian");
      player.maxHp = Math.max(1, player.maxHp - 1);
      player.hp = Math.min(player.hp, player.maxHp);
      if (!player.skills.includes("jixi")) player.skills.push("jixi");
      match.log(`${player.nickname} 觉醒【凿险】，获得【急袭】`);
    },
  },
  {
    id: "jixi",
    name: "急袭",
    description: "出牌阶段，你可以将一张「田」当【顺手牵羊】使用。",
    enable: ["phaseUse"],
    canActivate: (match, player) => !!player.getExpansionCards("tian").length &&
      match.alivePlayers.some(t => t !== player && t.getCards("hej").length && match.canTarget(jixiCard(undefined), player, t)),
    activate: async (match, player) => {
      const [material] = await match.askChooseCard(player, player.getExpansionCards("tian"), [1, 1], "【急袭】选择一张田", false);
      if (!material) return;
      const card = jixiCard(material);
      const eligible = match.alivePlayers.filter(t => t !== player && t.getCards("hej").length && match.canTarget(card, player, t));
      const [target] = await match.askChooseTarget(player, eligible, [1, 1], "【急袭】为【顺手牵羊】选择目标", false);
      if (target) await match.useCard(player, card, [target], {rawCards:[material], skill:"jixi"});
    },
  },
  {
    id: "tiaoxin",
    name: "挑衅",
    description: "出牌阶段限一次，你可以令攻击范围内含有你的一名角色选择对你使用【杀】或被你弃置一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      match.alivePlayers.some((p) => p !== player && match.inRange(p, player)),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && match.inRange(p, player));
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【挑衅】选择一名攻击范围内含有你的角色", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "tiaoxin");
      const t = targets[0]!;
      const attacked = await match.askUseSha(t, [player], `【挑衅】对 ${player.nickname} 使用一张【杀】，否则被弃置一张牌`);
      if (!attacked && t.getCards("he").length > 0) {
        const drop = await match.askChooseCard(player, t.getCards("he"), [1, 1], `【挑衅】弃置 ${t.nickname} 的一张牌`, true);
        if (drop.length > 0) await match.discard(t, drop);
      }
    },
  },
  {
    id: "zhiji",
    name: "志继",
    description: "觉醒技，准备阶段若你没有手牌，你回复1点体力或摸两张牌并获得【观星】。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.marks.zhiji_awake && player.getCards("h").length === 0,
    content: async (match, _event, player) => {
      player.marks.zhiji_awake = 1;
      player.maxHp = Math.max(1, player.maxHp - 1);
      player.hp = Math.min(player.hp, player.maxHp);
      await match.draw(player, 2);
      if (!player.skills.includes("guanxing")) player.skills.push("guanxing");
      match.log(`${player.nickname} 觉醒【志继】，获得技能【观星】！`);
    },
  },
  {
    id: "xiangle",
    name: "享乐",
    description: "锁定技，当你成为【杀】的目标时，使用者需弃置一张基本牌，否则此【杀】无效。",
    forced: true,
    trigger: { target: "shaBefore" },
    content: async (match, event, player) => {
      const attacker = event.player;
      if (!attacker) return;
      const basics = attacker.getCards("h").filter((c) => c.type === "basic");
      if (basics.length === 0) {
        event.cancel();
        match.log(`${player.nickname} 的【享乐】使此【杀】无效`);
        return;
      }
      const drop = await match.askChooseCard(attacker, basics, [1, 1], "【享乐】弃置一张基本牌，否则此【杀】无效", false);
      if (drop.length === 1) {
        await match.discard(attacker, drop);
      } else {
        event.cancel();
      }
    },
  },
  {
    id: "fangquan",
    name: "放权",
    description: "你可以跳过出牌阶段并摸两张牌。",
    trigger: { player: "phaseUseBefore" },
    filter: (_match, _event, player) => player.getCards("h").length <= 1,
    content: async (match, event, player) => {
      event.cancel();
      await match.draw(player, 2);
    },
  },
  {
    id: "jiang",
    name: "激昂",
    description: "当你使用红色【杀】或【决斗】时，你可以摸一张牌。",
    trigger: { player: "useCard" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && ((c.name === "sha" && (c.suit === "heart" || c.suit === "diamond")) || c.name === "juedou"));
    },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "hunzi",
    name: "魂姿",
    description: "觉醒技，准备阶段若你体力值为1，你减1点体力上限并获得【英姿】与【英魂】。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.marks.hunzi_awake && player.hp === 1,
    content: (match, _event, player) => {
      player.marks.hunzi_awake = 1;
      player.maxHp = Math.max(1, player.maxHp - 1);
      if (!player.skills.includes("yingzi")) player.skills.push("yingzi");
      if (!player.skills.includes("yinghun")) player.skills.push("yinghun");
      match.log(`${player.nickname} 觉醒【魂姿】，获得【英姿】与【英魂】！`);
    },
  },
  {
    id: "zhijian",
    name: "直谏",
    description: "出牌阶段，你可以将手牌中的一张装备牌置入一名其他角色的装备区，然后摸一张牌。",
    enable: ["phaseUse"],
    usable: 2,
    canActivate: (match, player) =>
      player.getCards("h").some((c) => c.type === "equip") && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const equips = player.getCards("h").filter((c) => c.type === "equip");
      const chosen = await match.askChooseCard(player, equips, [1, 1], "【直谏】选择一张装备牌置入他人装备区", false);
      if (chosen.length !== 1) return;
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【直谏】选择目标角色", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "zhijian");
      const eq = chosen[0]!;
      await match.equipCard(targets[0]!,eq,player);
      await match.draw(player, 1);
    },
  },
  {
    id: "guzheng",
    name: "固政",
    description: "其他角色的弃牌阶段结束时，你可以摸一张牌。",
    trigger: { global: "phaseDiscardAfter" },
    filter: (_match, event, player) => Boolean(event.player && event.player !== player),
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "beige",
    name: "悲歌",
    description: "当一名角色受到【杀】的伤害后，你可以弃置一张牌令其判定：红桃回复1血，方块摸2牌。",
    trigger: { global: "damageAfter" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c?.name === "sha" && event.target?.alive && player.getCards("he").length > 0);
    },
    content: async (match, event, player) => {
      const chosen = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【悲歌】弃置一张牌发动悲歌", false);
      if (chosen.length !== 1) return;
      await match.discard(player, chosen);
      const t = event.target!;
      const res = await match.judge(t, "beige", () => true);
      if (res.suit === "heart") {
        await match.recover(t, 1, player);
      } else if (res.suit === "diamond") {
        await match.draw(t, 2);
      }
    },
  },
  {
    id: "duanchang",
    name: "断肠",
    description: "锁定技，当你死亡时，杀死你的角色失去所有武将技能。",
    forced: true,
    trigger: { target: "dieBefore" },
    filter: (_match, event) => Boolean(event.source && event.source.alive),
    content: (match, event, player) => {
      const killer = event.source!;
      killer.skills.length = 0;
      match.log(`${player.nickname} 发动【断肠】，${killer.nickname} 失去了所有技能！`);
    },
  },
];
