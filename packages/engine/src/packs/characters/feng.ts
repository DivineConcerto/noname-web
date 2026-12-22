import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 风包 (8 generals) */
export const FENG_CHARACTERS: CharacterDefinition[] = [
  { id: "xiahouyuan", zhName: "夏侯渊", sex: "male", group: "wei", hp: 4, skills: ["shensu"] },
  { id: "caoren", zhName: "曹仁", sex: "male", group: "wei", hp: 4, skills: ["jushou"] },
  { id: "huangzhong", zhName: "黄忠", sex: "male", group: "shu", hp: 4, skills: ["liegong"] },
  { id: "weiyan", zhName: "魏延", sex: "male", group: "shu", hp: 4, skills: ["kuanggu"] },
  { id: "xiaoqiao", zhName: "小乔", sex: "female", group: "wu", hp: 3, skills: ["tianxiang", "hongyan"] },
  { id: "zhoutai", zhName: "周泰", sex: "male", group: "wu", hp: 4, skills: ["buqu"] },
  { id: "zhangjiao", zhName: "张角", sex: "male", group: "qun", hp: 3, skills: ["leiji", "guidao", "huangtian"], isZhugong: true },
  { id: "yuji", zhName: "于吉", sex: "male", group: "qun", hp: 3, skills: ["guhuo"] },
];

export const FENG_SKILLS: SkillDefinition[] = [
  {
    id: "shensu",
    name: "神速",
    description: "你可以跳过判定与摸牌阶段，视为对一名角色使用一张无距离限制的【杀】。",
    trigger: { player: "phaseDrawBefore" },
    filter: (match, _event, player) => match.alivePlayers.length > 1,
    content: async (match, event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【神速】选择一名目标视为使用【杀】", false);
      if (targets.length !== 1) return;
      event.cancel();
      const vSha = new CardEntity({ cardId: `v_shensu_${Date.now()}`, name: "sha", suit: "none", number: 0, type: "basic" });
      await match.useCard(player, vSha, [targets[0]!], { rawCards: [], skill: "shensu", ignoreUsableLimit: true });
    },
  },
  {
    id: "jushou",
    name: "据守",
    description: "结束阶段，你可以翻面并摸三张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      match.turnOver(player);
      await match.draw(player, 3);
    },
  },
  {
    id: "liegong",
    name: "烈弓",
    description: "当你使用【杀】指定目标后，若其手牌数大于等于你的体力值或小于等于你的攻击范围，其不能使用【闪】响应。",
    trigger: { player: "shaBegin" },
    filter: (match, event, player) => {
      const t = event.target;
      if (!t) return false;
      const h = t.getCards("h").length;
      return h >= player.hp || h <= match.getAttackRange(player);
    },
    content: (match, event, player) => {
      event.unrespondable = true;
      match.log(`${player.nickname} 发动【烈弓】，目标无法使用【闪】！`);
    },
  },
  {
    id: "kuanggu",
    name: "狂骨",
    description: "当你对距离1以内的角色造成1点伤害后，你可以回复1点体力或摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (match, event, player) => {
      const t = event.target;
      return Boolean(t && match.getDistance(player, t) <= 1);
    },
    content: async (match, _event, player) => {
      if (player.hp < player.maxHp) {
        await match.recover(player, 1, player);
      } else {
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "tianxiang",
    name: "天香",
    description: "当你受到伤害时，你可以弃置一张红桃手牌将此伤害转移给一名其他角色，然后其摸已损失体力值张牌。",
    trigger: { target: "damageBefore" },
    filter: (match, _event, player) =>
      match.alivePlayers.length > 1 &&
      player.getCards("h").some((c) => match.getCardSuit(c, player) === "heart"),
    content: async (match, event, player) => {
      const hearts = player.getCards("h").filter((c) => match.getCardSuit(c, player) === "heart");
      const chosen = await match.askChooseCard(player, hearts, [1, 1], "【天香】弃置一张红桃手牌转移伤害", false);
      if (chosen.length !== 1) return;
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【天香】选择转移伤害的目标", false);
      if (targets.length !== 1) return;
      await match.discard(player, chosen);
      const dmgNum = Number(event.num ?? 1);
      event.cancel();
      const t = targets[0]!;
      await match.damage(t, dmgNum, event.source ?? null, event.nature as import("@noname/protocol").CardNature,
        event.card instanceof CardEntity ? event.card : null, {notLink: Boolean(event.notLink)});
      if (t.alive) {
        const lost = Math.max(0, t.maxHp - t.hp);
        if (lost > 0) await match.draw(t, lost);
      }
    },
  },
  {
    id: "hongyan",
    name: "红颜",
    description: "锁定技，你的黑桃牌和你的黑桃判定视为红桃。",
    forced: true,
    mod: { cardSuit: (_card, suit) => suit === "spade" ? "heart" : suit },
  },
  {
    id: "buqu",
    name: "不屈",
    description: "锁定技，濒死向你求桃时亮出牌堆顶牌，若与已有创的点数不同则置为创并回复至1点体力，否则弃置；有创时手牌上限等于创数。",
    forced: true,
    trigger: { target: "dyingSelfBefore" },
    mod: { maxHandcard: (player, current) => player.getExpansionCards("buqu").length || current },
    content: async (match, _event, player) => {
      const [card] = match.peekDrawPile(1);
      if (!card) return;
      if (player.getExpansionCards("buqu").some(c => c.number === card.number)) {
        await match.discard(player, [card]);
        return;
      }
      await match.addExpansion(player, "buqu", [card]);
      match.log(`${player.nickname} 的【不屈】亮出点数 ${card.number}，置为「创」`);
      await match.recover(player, 1 - player.hp, player);
    },
  },
  {
    id: "leiji",
    name: "雷击",
    description: "当你使用或打出【闪】时，可以令一名角色进行判定：若为黑桃，你对其造成2点雷电伤害。",
    trigger: { player: "useShan" },
    filter: (match, _event, player) => match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【雷击】选择一名角色进行雷击判定", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      const res = await match.judge(t, "leiji", (c) => c.suit === "spade");
      if (res.success && t.alive) {
        await match.damage(t, 2, player, "thunder");
      }
    },
  },
  {
    id: "guidao",
    name: "鬼道",
    description: "当一名角色的判定牌生效前，你可以打出一张黑色牌替换之，并获得原判定牌。",
    trigger: { global: "judgeRetrial" },
    filter: (_match, _event, player) => player.getCards("he").some((c) => isBlackSuit(c.suit)),
    content: async (match, event, player) => {
      const blacks = player.getCards("he").filter((c) => isBlackSuit(c.suit));
      const chosen = await match.askChooseCard(player, blacks, [1, 1], "【鬼道】选择一张黑色牌替换判定牌", false);
      if (chosen.length !== 1) return;
      await match.retrial(player,event,chosen[0]!,true);
    },
  },
  {
    id: "huangtian",
    name: "黄天",
    zhuSkill: true,
    description: "主公技，其他群势力角色出牌阶段可交给你一张【闪】或【闪电】；每个出牌阶段限收一次。",
    grantToOthers: ["huangtian_give"],
  },
  {
    id: "huangtian_give",
    name: "黄天·献牌",
    description: "将一张【闪】或【闪电】交给拥有「黄天」的主公，出牌阶段限一次。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => player.group === "qun" && player.getCards("h").some(c => ["shan", "shandian"].includes(c.name)) &&
      match.alivePlayers.some(target => target !== player && match.hasSkill(target, "huangtian") && !match.getTurnFlag(target, "huangtianReceived")),
    activate: async (match, player) => {
      const lord = match.alivePlayers.find(target => target !== player && match.hasSkill(target, "huangtian") && !match.getTurnFlag(target, "huangtianReceived"));
      if (!lord || player.group !== "qun") return;
      const given = await match.askChooseCard(player, player.getCards("h").filter(c => ["shan", "shandian"].includes(c.name)),
        [1, 1], "【黄天】给主公一张【闪】或【闪电】", false);
      if (!given.length) return;
      match.incrementSkillUsage(player, "huangtian_give");
      match.setTurnFlag(lord, "huangtianReceived", true);
      match.emitSkillTrigger(lord, "huangtian", [player]);
      await match.gain(lord, given, player);
    },
  },
  {
    id: "guhuo",
    name: "蛊惑",
    description: "出牌阶段限一次，你可以扣置一张手牌并声明为【无中生有】或【桃】，若为真则生效。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("h").length > 0,
    activate: async (match, player) => {
      const hand = player.getCards("h");
      const chosen = await match.askChooseCard(player, hand, [1, 1], "【蛊惑】选择一张手牌发动蛊惑", false);
      if (chosen.length !== 1) return;
      match.incrementSkillUsage(player, "guhuo");
      const card = chosen[0]!;
      await match.discard(player, [card]);
      if (isRedSuit(card.suit)) {
        if (player.hp < player.maxHp) {
          await match.recover(player, 1, player);
        } else {
          await match.draw(player, 2);
        }
      } else {
        await match.draw(player, 1);
      }
    },
  },
];
