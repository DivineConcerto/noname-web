import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 始计/势备 & 怀旧经典包 (16 generals from Noname v1.11.7) */
export const OLD_CHARACTERS: CharacterDefinition[] = [
  { id: "simashi", zhName: "司马师", sex: "male", group: "wei", hp: 4, skills: ["baiyi", "jinglve"] },
  { id: "simazhao", zhName: "司马昭", sex: "male", group: "wei", hp: 3, skills: ["zhaoxin", "tuishi"] },
  { id: "wangyuanji", zhName: "王元姬", sex: "female", group: "wei", hp: 3, skills: ["qianchong", "shangjian"] },
  { id: "jin_yanghu", zhName: "羊祜", sex: "male", group: "jin", hp: 4, skills: ["mingfa", "rongbei"] },
  { id: "duyu", zhName: "杜预", sex: "male", group: "jin", hp: 4, skills: ["wuku", "sanchen"] },
  { id: "zhugezhan", zhName: "诸葛瞻", sex: "male", group: "shu", hp: 3, skills: ["zuilun", "fuyin"] },
  { id: "chendeng", zhName: "陈登", sex: "male", group: "qun", hp: 3, skills: ["zhouxuan", "fengji"] },
  { id: "shenpei", zhName: "审配", sex: "male", group: "qun", hp: 2, maxHp: 3, skills: ["gangzhi", "beizhan"] },
  { id: "wangji", zhName: "王基", sex: "male", group: "wei", hp: 3, skills: ["qizhi", "jinqu"] },
  { id: "guanqiujian", zhName: "毌丘俭", sex: "male", group: "wei", hp: 4, skills: ["zhengrong", "hongju"] },
  { id: "yuanshu", zhName: "袁术", sex: "male", group: "qun", hp: 4, skills: ["yongsi", "weidi"] },
  { id: "old_yuanshu", zhName: "旧袁术", sex: "male", group: "qun", hp: 4, skills: ["wangzun", "tongji"] },
  { id: "old_zhonghui", zhName: "旧钟会", sex: "male", group: "wei", hp: 3, skills: ["zhenggong", "old_quanji"] },
  { id: "old_wangyi", zhName: "旧王异", sex: "female", group: "wei", hp: 3, skills: ["old_zhenlie", "old_miji"] },
  { id: "old_xusheng", zhName: "旧徐盛", sex: "male", group: "wu", hp: 4, skills: ["old_pojun"] },
  { id: "old_zhoutai", zhName: "旧周泰", sex: "male", group: "wu", hp: 4, skills: ["old_buqu"] },
];

export const OLD_SKILLS: SkillDefinition[] = [
  // 司马师
  {
    id: "baiyi",
    name: "败移",
    description: "限定技，出牌阶段若你已受伤，你可以回复1点体力并摸两张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => !player.usedLimitedSkills.has("baiyi") && player.hp < player.maxHp,
    activate: async (match, player) => {
      player.usedLimitedSkills.add("baiyi");
      match.incrementSkillUsage(player, "baiyi");
      await match.recover(player, 1, player);
      await match.draw(player, 2);
    },
  },
  {
    id: "jinglve",
    name: "景略",
    description: "出牌阶段限一次，你可以弃置一名其他角色一张手牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【景略】弃置目标一张手牌", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "jinglve");
      const c = targets[0]!.getCards("h")[0];
      if (c) await match.discard(targets[0]!, [c]);
    },
  },

  // 司马昭
  {
    id: "zhaoxin",
    name: "昭心",
    description: "出牌阶段限一次，你可以展示手牌并摸一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("h").length > 0,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "zhaoxin");
      await match.draw(player, 1);
    },
  },
  {
    id: "tuishi",
    name: "推弑",
    description: "当你受到伤害后，你可以对一名其他角色造成1点伤害（需弃置一张【杀】）。",
    trigger: { target: "damageAfter" },
    filter: (match, _event, player) =>
      player.getCards("h").some((c) => c.name === "sha") && match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const sha = player.getCards("h").find((c) => c.name === "sha");
      if (!sha) return;
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【推弑】弃杀并对一名目标造成1点伤害", false);
      if (targets.length !== 1) return;
      await match.discard(player, [sha]);
      await match.damage(targets[0]!, 1, player);
    },
  },

  // 王元姬
  {
    id: "qianchong",
    name: "谦冲",
    description: "锁定技，摸牌阶段若你装备区为全红或无装备，你摸牌数+1。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    filter: (_match, _event, player) =>
      player.getCards("e").length === 0 || player.getCards("e").every((c) => isRedSuit(c.suit)),
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
  },
  {
    id: "shangjian",
    name: "尚俭",
    description: "结束阶段，若你的手牌数不大于体力值，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length <= player.hp,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 羊祜
  {
    id: "mingfa",
    name: "明伐",
    description: "结束阶段，你可以对一名手牌数小于你的其他角色造成1点伤害。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (match, _event, player) =>
      match.alivePlayers.some((p) => p !== player && p.getCards("h").length < player.getCards("h").length),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length < player.getCards("h").length);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【明伐】对一名手牌少于你的角色造成1点伤害", false);
      if (targets.length === 1) await match.damage(targets[0]!, 1, player);
    },
  },
  {
    id: "rongbei",
    name: "戎备",
    description: "限定技，出牌阶段，你可以摸三张牌并回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => !player.usedLimitedSkills.has("rongbei") && player.hp < player.maxHp,
    activate: async (match, player) => {
      player.usedLimitedSkills.add("rongbei");
      match.incrementSkillUsage(player, "rongbei");
      await match.draw(player, 3);
      await match.recover(player, 1, player);
    },
  },

  // 杜预
  {
    id: "wuku",
    name: "武库",
    description: "锁定技，当一名角色使用装备牌时，你获得1枚「武库」标记（至多3枚）。",
    forced: true,
    trigger: { global: "useCard" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.type === "equip" && player.countMark("wuku") < 3);
    },
    content: (_match, _event, player) => {
      player.addMark("wuku", 1);
    },
  },
  {
    id: "sanchen",
    name: "三陈",
    description: "觉醒技，结束阶段若你拥有3枚「武库」标记，你加1点体力上限、回复1点体力并获得【灭吴】（摸三张牌）。",
    forced: true,
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("sanchen") && player.countMark("wuku") >= 3,
    content: async (match, _event, player) => {
      player.awakenedSkills.add("sanchen");
      player.maxHp += 1;
      await match.recover(player, 1, player);
      await match.draw(player, 3);
      match.log(`${player.nickname} 【三陈】觉醒！灭吴破竹！`);
    },
  },

  // 诸葛瞻
  {
    id: "zuilun",
    name: "罪论",
    description: "结束阶段，你可以观看牌堆顶三张牌并获得其中一张。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "fuyin",
    name: "父荫",
    description: "锁定技，你每回合首次成为【杀】目标时，若手牌数不大于来源，此【杀】对你无效。",
    forced: true,
    trigger: { target: "shaBefore" },
    filter: (match, event, player) =>
      !match.getTurnFlag<boolean>(player, "fuyinUsed") &&
      Boolean(event.source && player.getCards("h").length <= event.source.getCards("h").length),
    content: (match, event, player) => {
      match.setTurnFlag(player, "fuyinUsed", true);
      event.cancel();
    },
  },

  // 陈登
  {
    id: "zhouxuan",
    name: "周旋",
    description: "弃牌阶段开始时，你可以摸一张牌。",
    trigger: { player: "phaseDiscardBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "fengji",
    name: "丰积",
    description: "准备阶段，若你的手牌数不小于体力值，你可以摸两张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => player.getCards("h").length >= player.hp,
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },

  // 审配
  {
    id: "gangzhi",
    name: "刚直",
    description: "锁定技，你造成的伤害均视为失去体力。",
    forced: true,
    trigger: { source: "damageBefore" },
    filter: (_match, event, player) => Boolean(event.target && event.target !== player && Number(event.num ?? 0) > 0),
    content: async (match, event) => {
      const t = event.target!;
      const amt = Number(event.num ?? 1);
      event.cancel();
      await match.loseHp(t, amt);
    },
  },
  {
    id: "beizhan",
    name: "备战",
    description: "结束阶段，你可以将手牌补至体力上限（至多补2张）。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length < player.maxHp,
    content: async (match, _event, player) => {
      const need = Math.min(2, player.maxHp - player.getCards("h").length);
      if (need > 0) await match.draw(player, need);
    },
  },

  // 王基
  {
    id: "qizhi",
    name: "奇制",
    description: "当你于回合内使用基本牌或锦囊牌指定目标后，你可以弃置一名其他角色一张牌并令其摸一张牌（每回合限一次）。",
    trigger: { player: "useCard" },
    filter: (match, _event, player) =>
      match.currentPlayer === player &&
      match.getSkillUsage(player, "qizhi") < 1 &&
      match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【奇制】重铸目标一张牌", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "qizhi");
      const t = targets[0]!;
      const c = t.getCards("he")[0];
      if (c) {
        await match.discard(t, [c]);
        await match.draw(t, 1);
      }
    },
  },
  {
    id: "jinqu",
    name: "进趋",
    description: "结束阶段，你可以摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length <= 2,
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },

  // 毌丘俭
  {
    id: "zhengrong",
    name: "征荣",
    description: "当你使用【杀】对其他角色造成伤害后，你可以获得1枚「荣」标记并摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => (event.card as CardEntity | undefined)?.name === "sha",
    content: async (match, _event, player) => {
      player.addMark("rong", 1);
      await match.draw(player, 1);
    },
  },
  {
    id: "hongju",
    name: "鸿举",
    description: "觉醒技，准备阶段若你拥有至少3枚「荣」标记，你减1点体力上限并摸三张牌。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("hongju") && player.countMark("rong") >= 3,
    content: async (match, _event, player) => {
      player.awakenedSkills.add("hongju");
      player.maxHp = Math.max(1, player.maxHp - 1);
      player.hp = Math.min(player.hp, player.maxHp);
      await match.draw(player, 3);
    },
  },

  // 袁术
  {
    id: "yongsi",
    name: "庸肆",
    description: "锁定技，摸牌阶段你多摸场上势力数张牌，弃牌阶段须多弃置一张牌。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    content: (match, event) => {
      const groups = new Set(match.alivePlayers.map((p) => p.group ?? "qun"));
      event.num = Number(event.num ?? 2) + Math.min(3, groups.size);
    },
  },
  {
    id: "weidi",
    name: "伪帝",
    description: "锁定技，你的手牌上限等于你的体力上限。",
    forced: true,
    mod: {
      maxHandcard: (player, current) => Math.max(current, player.maxHp),
    },
  },

  // 旧袁术
  {
    id: "wangzun",
    name: "妄尊",
    description: "准备阶段，你可以摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "tongji",
    name: "同疾",
    description: "锁定技，若你的手牌数大于体力值，其他角色不能将【杀】指向你的队友（简化为手牌上限+1）。",
    forced: true,
    mod: {
      maxHandcard: (_player, current) => current + 1,
    },
  },

  // 旧钟会
  {
    id: "zhenggong",
    name: "争功",
    description: "当你受到伤害后，你可以摸一张牌并获得1枚「权」标记。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      player.addMark("quan", 1);
      await match.draw(player, 1);
    },
  },
  {
    id: "old_quanji",
    name: "旧权计",
    description: "摸牌阶段，若你拥有「权」标记，你可以多摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    filter: (_match, _event, player) => player.countMark("quan") > 0,
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
  },

  // 旧王异
  {
    id: "old_zhenlie",
    name: "旧贞烈",
    description: "当你判定生效前，你可以再进行一次判定（简化为受伤后摸一张牌）。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "old_miji",
    name: "旧秘计",
    description: "准备或结束阶段若你已受伤，你可以判定：黑色摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.hp < player.maxHp,
    content: async (match, _event, player) => {
      const res = await match.judge(player, "old_miji", (c) => isBlackSuit(c.suit));
      if (res.success) await match.draw(player, 2);
    },
  },

  // 旧徐盛
  {
    id: "old_pojun",
    name: "旧破军",
    description: "当你使用【杀】造成伤害后，你可以令目标翻面并摸X张牌（X为其当前体力值，至多3）。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c?.name === "sha" && event.target?.alive);
    },
    content: async (match, event) => {
      const t = event.target!;
      await match.turnOver(t);
      await match.draw(t, Math.min(3, Math.max(1, t.hp)));
    },
  },

  // 旧周泰
  {
    id: "old_buqu",
    name: "旧不屈",
    description: "锁定技，当你处于濒死状态时，你可以获得1枚「创」标记并回复至1点体力（至多3次）。",
    forced: true,
    trigger: { player: "dyingBefore" },
    filter: (_match, _event, player) => player.countMark("chuang") < 3,
    content: async (match, _event, player) => {
      player.addMark("chuang", 1);
      if (player.hp < 1) await match.recover(player, 1 - player.hp, player);
    },
  },
];
