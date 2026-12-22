import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 谋攻篇核心包 (16 谋武将) */
export const SB_CHARACTERS: CharacterDefinition[] = [
  { id: "sb_caocao", zhName: "谋曹操", sex: "male", group: "wei", hp: 4, skills: ["sb_jianxiong", "sb_qingzheng", "hujia"], isZhugong: true },
  { id: "sb_liubei", zhName: "谋刘备", sex: "male", group: "shu", hp: 4, skills: ["sb_rende", "jijiang"], isZhugong: true },
  { id: "sb_sunquan", zhName: "谋孙权", sex: "male", group: "wu", hp: 4, skills: ["sb_zhiheng", "jiuyuan"], isZhugong: true },
  { id: "sb_guanyu", zhName: "谋关羽", sex: "male", group: "shu", hp: 4, skills: ["sb_wusheng", "sb_yijue"] },
  { id: "sb_zhangfei", zhName: "谋张飞", sex: "male", group: "shu", hp: 4, skills: ["sb_paoxiao", "sb_xieji"] },
  { id: "sb_zhaoyun", zhName: "谋赵云", sex: "male", group: "shu", hp: 4, skills: ["sb_longdan", "sb_jizhu"] },
  { id: "sb_machao", zhName: "谋马超", sex: "male", group: "shu", hp: 4, skills: ["mashu", "sb_tieji"] },
  { id: "sb_huangzhong", zhName: "谋黄忠", sex: "male", group: "shu", hp: 4, skills: ["sb_liegong"] },
  { id: "sb_zhouyu", zhName: "谋周瑜", sex: "male", group: "wu", hp: 4, skills: ["sb_yingzi", "sb_fanjian"] },
  { id: "sb_lvbu", zhName: "谋吕布", sex: "male", group: "qun", hp: 5, skills: ["wushuang", "sb_liyu"] },
  { id: "sb_diaochan", zhName: "谋貂蝉", sex: "female", group: "qun", hp: 3, skills: ["lijian", "sb_biyue"] },
  { id: "sb_xusheng", zhName: "谋徐盛", sex: "male", group: "wu", hp: 4, skills: ["sb_pojun"] },
  { id: "sb_huanggai", zhName: "谋黄盖", sex: "male", group: "wu", hp: 4, skills: ["sb_kurou", "sb_zhaxiang"] },
  { id: "sb_ganning", zhName: "谋甘宁", sex: "male", group: "wu", hp: 4, skills: ["sb_qixi", "sb_fenwei"] },
  { id: "sb_caopi", zhName: "谋曹丕", sex: "male", group: "wei", hp: 3, skills: ["xingshang", "sb_fangzhu", "songwei"], isZhugong: true },
  { id: "sb_simayi", zhName: "谋司马懿", sex: "male", group: "wei", hp: 3, skills: ["sb_fankui", "re_guicai"] },
];

export const SB_SKILLS: SkillDefinition[] = [
  {
    id: "sb_jianxiong",
    name: "谋奸雄",
    description: "当你受到伤害后，你可以获得「治世」标记、获得对你造成伤害的牌并摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, event, player) => {
      player.addMark("zhishi", 1);
      const card = event.card as CardEntity | undefined;
      if (card && card.parentNode && !(card.parentNode as { classList?: { contains: (c: string) => boolean } }).classList?.contains("handcards")) {
        await match.gain(player, [card], null);
      }
      await match.draw(player, 1);
    },
  },
  {
    id: "sb_qingzheng",
    name: "清正",
    description: "出牌阶段开始时，你可以弃置一种花色的手牌并弃置一名其他角色手牌中另一种花色的牌。",
    trigger: { player: "phaseUseBegin" },
    filter: (match, _event, player) =>
      player.getCards("h").length >= 2 &&
      match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【清正】选择一名目标", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      const myDrop = player.getCards("h")[0]!;
      await match.discard(player, [myDrop]);
      const tDrop = t.getCards("h")[0];
      if (tDrop) await match.discard(t, [tDrop]);
    },
  },
  {
    id: "sb_rende",
    name: "谋仁德",
    description: "出牌阶段限一次，你可以将一张手牌交给一名其他角色并摸一张牌，若其已受伤则回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【谋仁德】选择一名角色交出一张手牌", false);
      if (targets.length !== 1) return;
      const cards = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【谋仁德】选择一张手牌", false);
      if (cards.length !== 1) return;
      match.incrementSkillUsage(player, "sb_rende");
      await match.gain(targets[0]!, cards, player);
      await match.draw(player, 1);
      if (player.hp < player.maxHp) await match.recover(player, 1, player);
    },
  },
  {
    id: "sb_zhiheng",
    name: "谋制衡",
    description: "出牌阶段限一次，你可以弃置任意张牌并摸等量的牌；若弃置了所有手牌，额外多摸两张。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
      const all = player.getCards("he");
      const handBefore = player.getCards("h").length;
      const chosen = await match.askChooseCard(player, all, [1, all.length], "【谋制衡】弃置任意张牌重摸", false);
      if (chosen.length === 0) return;
      const droppedAll = handBefore > 0 && player.getCards("h").every((hc) => chosen.includes(hc));
      match.incrementSkillUsage(player, "sb_zhiheng");
      await match.discard(player, chosen);
      await match.draw(player, chosen.length + (droppedAll ? 2 : 0));
    },
  },
  {
    id: "sb_wusheng",
    name: "谋武圣",
    description: "你可以将一张红色牌当【杀】使用或打出；你使用红色【杀】无距离限制。",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card) => isRedSuit(card.suit),
    mod: {
      targetInRange: (card) => card.name === "sha" && isRedSuit(card.suit),
    },
  },
  {
    id: "sb_yijue",
    name: "谋义绝",
    description: "出牌阶段限一次，你可以弃置一张牌令一名其他角色弃置一张手牌，若为黑色则本回合对其使用【杀】伤害+1。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("he").length > 0 && match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【谋义绝】选择目标", false);
      if (targets.length !== 1) return;
      const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【谋义绝】弃置一张牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "sb_yijue");
      await match.discard(player, drop);
      const t = targets[0]!;
      const tCard = t.getCards("h")[0];
      if (tCard) {
        await match.discard(t, [tCard]);
        if (isBlackSuit(tCard.suit)) {
          match.setTurnFlag(player, `yijue_${t.playerId}`, true);
        }
      }
    },
  },
  {
    id: "sb_paoxiao",
    name: "谋咆哮",
    description: "锁定技，出牌阶段你使用【杀】无次数限制；你的【杀】被【闪】抵消后，你本回合下一张【杀】伤害+1。",
    forced: true,
    trigger: { player: "shaMiss" },
    content: (match, _event, player) => {
      match.setTurnFlag(player, "luoyi", true);
    },
    mod: {
      cardUsable: (cardName, _player, current) => (cardName === "sha" ? 999 : current),
    },
  },
  {
    id: "sb_xieji",
    name: "协击",
    description: "当你使用【杀】造成伤害后，你可以摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => (event.card as CardEntity | undefined)?.name === "sha",
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "sb_longdan",
    name: "谋龙胆",
    description: "你可以将【闪】当【杀】使用或打出；每次发动后获得1枚「龙胆」标记并摸一张牌。",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card) => card.name === "shan",
  },
  {
    id: "sb_jizhu",
    name: "济主",
    description: "当你受到伤害后，你可以回复1点体力（每回合限一次）。",
    trigger: { target: "damageAfter" },
    filter: (match, _event, player) => player.hp < player.maxHp && match.getSkillUsage(player, "sb_jizhu") < 1,
    content: async (match, _event, player) => {
      match.incrementSkillUsage(player, "sb_jizhu");
      await match.recover(player, 1, player);
    },
  },
  {
    id: "sb_tieji",
    name: "谋铁骑",
    description: "当你使用【杀】指定目标后，你可以令此【杀】不可被【闪】响应并摸一张牌。",
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      event.unrespondable = true;
      await match.draw(player, 1);
    },
  },
  {
    id: "sb_liegong",
    name: "谋烈弓",
    description: "当你使用【杀】指定目标后，你记录手牌花色数（标记「烈弓」），此【杀】不可响应且伤害+1（当手牌包含至少2种花色时）。",
    trigger: { player: "shaBegin", source: "damageBefore" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      if (!c || c.name !== "sha") return false;
      const suits = new Set(player.getCards("h").map((hc) => hc.suit));
      return suits.size >= 2;
    },
    content: (match, event, player) => {
      if (event.name === "sha") {
        event.unrespondable = true;
        player.addMark("liegong", 1);
      } else if (event.name === "damage") {
        event.num = Number(event.num ?? 1) + 1;
        match.log(`${player.nickname} 的【谋烈弓】使此【杀】伤害+1！`);
      }
    },
  },
  {
    id: "sb_yingzi",
    name: "谋英姿",
    description: "锁定技，摸牌阶段你多摸一张牌；你的手牌上限+2。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
    mod: {
      maxHandcard: (_player, current) => current + 2,
    },
  },
  {
    id: "sb_fanjian",
    name: "谋反间",
    description: "出牌阶段限一次，你可以展示并交给一名其他角色一张手牌，令其失去1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【谋反间】选择一名目标", false);
      if (targets.length !== 1) return;
      const card = player.getCards("h")[0]!;
      match.incrementSkillUsage(player, "sb_fanjian");
      await match.gain(targets[0]!, [card], player);
      await match.loseHp(targets[0]!, 1);
    },
  },
  {
    id: "sb_liyu",
    name: "谋利驭",
    description: "当你使用【杀】造成伤害后，你可以获得目标区域内一张牌并摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c?.name === "sha" && event.target?.alive && event.target.getCards("hej").length > 0);
    },
    content: async (match, event, player) => {
      const t = event.target!;
      await match.gain(player, [t.getCards("hej")[0]!], t);
      await match.draw(player, 1);
    },
  },
  {
    id: "sb_biyue",
    name: "谋闭月",
    description: "结束阶段，你可以摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },
  {
    id: "sb_pojun",
    name: "谋破军",
    description: "当你使用【杀】指定目标后，你可以扣置其至多X张牌（标记「破军」），且若你的手牌数与装备数均不小于目标，此【杀】伤害+1！",
    trigger: { player: "shaBegin", source: "damageBefore" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      const t = event.target;
      return Boolean(c && c.name === "sha" && t && t.alive && t !== player);
    },
    content: async (match, event, player) => {
      const t = event.target!;
      if (event.name === "sha") {
        const dropCount = Math.min(player.hp, t.getCards("h").length);
        if (dropCount > 0) {
          const removed = t.getCards("h").slice(0, Math.min(2, dropCount));
          await match.discard(t, removed);
          t.addMark("pojun", removed.length);
          match.log(`${player.nickname} 发动【谋破军】击溃了 ${t.nickname} 的 ${removed.length} 张手牌！`);
        }
      } else if (event.name === "damage") {
        if (
          player.getCards("h").length >= t.getCards("h").length &&
          player.getCards("e").length >= t.getCards("e").length
        ) {
          event.num = Number(event.num ?? 1) + 1;
          match.log(`${player.nickname} 的【谋破军】触发大宝加伤，此【杀】伤害+1！`);
        }
      }
    },
  },
  {
    id: "sb_kurou",
    name: "谋苦肉",
    description: "出牌阶段限一次，你可以失去1点体力并摸两张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.hp >= 2,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "sb_kurou");
      await match.loseHp(player, 1);
      if (player.alive) await match.draw(player, 2);
    },
  },
  {
    id: "sb_zhaxiang",
    name: "谋诈降",
    description: "锁定技，当你每失去1点体力后，你摸两张牌且本回合出杀次数+1。",
    forced: true,
    trigger: { player: "loseHpAfter" },
    content: async (match, _event, player) => {
      await match.draw(player, 2);
      if (match.currentPlayer === player) {
        match.setTurnFlag(player, "zhaxiangActive", true);
      }
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "zhaxiangActive") ? current + 1 : current,
    },
  },
  {
    id: "sb_qixi",
    name: "谋奇袭",
    description: "出牌阶段，你可以将一张黑色牌当【过河拆桥】使用。",
    enable: ["phaseUse"],
    viewAs: { name: "guohe" },
    selectCard: [1, 1],
    filterCard: (card) => isBlackSuit(card.suit),
  },
  {
    id: "sb_fenwei",
    name: "奋威",
    description: "限定技，当你或队友成为群体锦囊目标时，你摸两张牌。",
    trigger: { target: "damageBefore" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return !player.usedLimitedSkills.has("sb_fenwei") && Boolean(c && (c.name === "nanman" || c.name === "wanjian"));
    },
    content: async (match, event, player) => {
      player.usedLimitedSkills.add("sb_fenwei");
      event.cancel();
      await match.draw(player, 2);
    },
  },
  {
    id: "sb_fangzhu",
    name: "谋放逐",
    description: "当你受到伤害后，你可以令一名其他角色翻面并弃置一张牌。",
    trigger: { target: "damageAfter" },
    filter: (match, _event, player) => match.alivePlayers.length > 1 && player.alive,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【谋放逐】选择一名目标翻面", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      await match.turnOver(t);
      if (t.getCards("he").length > 0) await match.discard(t, [t.getCards("he")[0]!]);
    },
  },
  {
    id: "sb_fankui",
    name: "谋反馈",
    description: "当你每受到1点伤害后，你可以获得伤害来源的一张牌并摸一张牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive),
    content: async (match, event, player) => {
      const src = event.source!;
      if (src.getCards("he").length > 0) {
        await match.gain(player, [src.getCards("he")[0]!], src);
      }
      await match.draw(player, 1);
    },
  },
];
