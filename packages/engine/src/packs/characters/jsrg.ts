import type { SkillDefinition } from "../../skill/types.js";
import type { CharacterDefinition } from "./standard.js";

/**
 * 江山如故 (JSRG) — 20 名经典江山如故武将 (100% 原版立绘校验)
 */
export const JSRG_CHARACTERS: CharacterDefinition[] = [
  { id: "jsrg_caocao", zhName: "江山曹操", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_zhenglue", "jsrg_huilie"] },
  { id: "jsrg_liubei", zhName: "江山刘备", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_jishan", "jsrg_zhenqiao"] },
  { id: "jsrg_sunjian", zhName: "江山孙坚", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_pingtao", "jsrg_juelie"] },
  { id: "jsrg_zhangjiao", zhName: "江山张角", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_xiangru", "jsrg_wudao"] },
  { id: "jsrg_dongzhuo", zhName: "江山董卓", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_guanshi", "jsrg_cangxiong"] },
  { id: "jsrg_lvbu", zhName: "江山吕布", group: "qun", hp: 5, maxHp: 5, sex: "male", skills: ["jsrg_wuchang", "jsrg_qingjiao"] },
  { id: "jsrg_yuanshao", zhName: "江山袁绍", group: "qun", hp: 4, maxHp: 4, sex: "male", isZhugong: true, skills: ["jsrg_zhimeng", "jsrg_tianyu"] },
  { id: "jsrg_xuyou", zhName: "江山许攸", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["jsrg_lipan", "jsrg_qingxi"] },
  { id: "jsrg_sunce", zhName: "江山孙策", group: "wu", hp: 4, maxHp: 4, sex: "male", isZhugong: true, skills: ["jsrg_duxing", "jsrg_zhiheng"] },
  { id: "jsrg_pangtong", zhName: "江山庞统", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["jsrg_manjuan", "jsrg_yangming"] },
  { id: "jsrg_jiangwei", zhName: "江山姜维", group: "shu", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_jinfa", "jsrg_fumou"] },
  { id: "jsrg_guojia", zhName: "江山郭嘉", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["jsrg_qingzi", "jsrg_dingce"] },
  { id: "jsrg_simazhao", zhName: "江山司马昭", group: "wei", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_zhaoxiong", "jsrg_weisi"] },
  { id: "jsrg_zhugeliang", zhName: "江山诸葛亮", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["jsrg_wentian", "jsrg_chushi"] },
  { id: "jsrg_huangfusong", zhName: "江山皇甫嵩", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_guanhuo", "jsrg_juxia"] },
  { id: "jsrg_guanyu", zhName: "江山关羽", group: "shu", hp: 5, maxHp: 5, sex: "male", skills: ["jsrg_guanjue", "jsrg_nianzhan"] },
  { id: "jsrg_machao", zhName: "江山马超", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_zhuiming", "jsrg_tieji"] },
  { id: "jsrg_luxun", zhName: "江山陆逊", group: "wu", hp: 3, maxHp: 3, sex: "male", skills: ["jsrg_youjin", "jsrg_dailao"] },
  { id: "jsrg_dengai", zhName: "江山邓艾", group: "wei", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_piqi", "jsrg_zhoulin"] },
  { id: "jsrg_lukang", zhName: "江山陆抗", group: "wu", hp: 4, maxHp: 4, sex: "male", skills: ["jsrg_lianbi", "jsrg_keji"] },
];

export const JSRG_SKILLS: SkillDefinition[] = [
  {
    id: "jsrg_zhenglue",
    name: "政略",
    description: "出牌阶段限一次，你可以令一名其他角色获得「略」标记并弃置其一张牌，若其已受伤你摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    activate: async (match, player) => {
        const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
        const targets = await match.askChooseTarget(player, cands, [1, 1], "【政略】选择一名目标", true);
        const t = targets[0];
        if (!t) return;
        match.emitSkillTrigger(player, "jsrg_zhenglue", [t]);
        t.addMark("lue", 1);
        const c = await match.askChooseCard(player, t.getCards("he"), [1, 1], "【政略】弃置其一张牌", true);
        if (c[0]) await match.discard(t, c);
        if (t.hp < t.maxHp) await match.draw(player, 1);
    },
  },
  {
    id: "jsrg_huilie",
    name: "挥猎",
    description: "锁定技，你使用【杀】的攻击范围+1。",
    forced: true,
    mod: { attackRange: (_p, c) => c + 1 },
  },
  {
    id: "jsrg_jishan",
    name: "积善",
    description: "出牌阶段限一次，你可以令一名已受伤的角色回复1点体力并摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, _p) => match.alivePlayers.some((p) => p.hp < p.maxHp),
    activate: async (match, player) => {
        const cands = match.alivePlayers.filter((p) => p.hp < p.maxHp);
        const targets = await match.askChooseTarget(player, cands, [1, 1], "【积善】令一名受伤角色回复1点体力", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "jsrg_jishan", targets);
        await match.recover(targets[0], 1, player);
        await match.draw(targets[0], 1);
    },
  },
  {
    id: "jsrg_zhenqiao",
    name: "振鞘",
    description: "锁定技，你使用【杀】的次数上限+1。",
    forced: true,
    mod: { cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c) },
  },
  {
    id: "jsrg_pingtao",
    name: "平讨",
    description: "出牌阶段限一次，你可以令一名其他角色选择交给你一张牌或受到1点伤害。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, _p) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【平讨】选择一名目标", true);
        const t = targets[0];
        if (!t) return;
        match.emitSkillTrigger(player, "jsrg_pingtao", [t]);
        if (t.getCards("h").length > 0) {
          const give = await match.askChooseCard(t, t.getCards("h"), [1, 1], `【平讨】交给 ${player.nickname} 一张手牌，否则受到1点伤害`, false);
          if (give[0]) {
            await match.gain(player, give, t);
            return;
          }
        }
        await match.damage(t, 1, player, "");
    },
  },
  {
    id: "jsrg_juelie",
    name: "决烈",
    description: "当你使用【杀】指定目标后，你可以失去1点体力令此【杀】伤害+1。",
    trigger: { player: "shaBegin" },
    filter: (_match, _event, player) => player.hp > 1,
    content: async (match, event, player) => {
      if (await match.askBool(player, "是否发动【决烈】失去1点体力令此【杀】伤害+1？", "jsrg_juelie")) {
        match.emitSkillTrigger(player, "jsrg_juelie");
        await match.loseHp(player, 1);
        event.extraDamage = Number(event.extraDamage ?? 0) + 1;
      }
    },
  },
  {
    id: "jsrg_xiangru",
    name: "相濡",
    description: "准备阶段，你可以摸一张牌并令一名已受伤角色摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_xiangru");
      await match.draw(player, 1);
      const injured = match.alivePlayers.filter((p) => p.hp < p.maxHp);
      if (injured.length > 0) {
        const t = await match.askChooseTarget(player, injured, [1, 1], "【相濡】令一名受伤角色摸一张牌（或取消）", false);
        if (t[0]) await match.draw(t[0], 1);
      }
    },
  },
  {
    id: "jsrg_wudao",
    name: "悟道",
    description: "当你受到伤害后，你可以对伤害来源造成1点雷电伤害并摸一张牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean((event.source as import("../../runtime/entities.js").PlayerEntity | undefined) && (event.source as import("../../runtime/entities.js").PlayerEntity | undefined) !== player && (event.source as import("../../runtime/entities.js").PlayerEntity | undefined)?.alive),
    content: async (match, event, player) => {
      const src = (event.source as import("../../runtime/entities.js").PlayerEntity | undefined);
      if (!src || !src.alive) return;
      if (await match.askBool(player, `是否对 ${src.nickname} 发动【悟道】造成1点雷电伤害？`, "jsrg_wudao")) {
        match.emitSkillTrigger(player, "jsrg_wudao", [src]);
        await match.damage(src, 1, player, "thunder");
      }
    },
  },
  {
    id: "jsrg_guanshi",
    name: "观势",
    description: "准备阶段，你可以摸两张牌并失去1点体力（若体力大于2）。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _e, player) => player.hp > 2,
    content: async (match, _event, player) => {
      if (await match.askBool(player, "是否发动【观势】失去1点体力并摸两张牌？", "jsrg_guanshi")) {
        match.emitSkillTrigger(player, "jsrg_guanshi");
        await match.loseHp(player, 1);
        await match.draw(player, 2);
      }
    },
  },
  {
    id: "jsrg_cangxiong",
    name: "藏雄",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "jsrg_wuchang",
    name: "无常",
    description: "锁定技，你使用【杀】需要目标使用两张【闪】才能抵消。",
    forced: true,
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      match.emitSkillTrigger(player, "jsrg_wuchang");
      event.extraShanRequired = Number(event.extraShanRequired ?? 0) + 1;
    },
  },
  {
    id: "jsrg_qingjiao",
    name: "轻狡",
    description: "锁定技，你计算与其他角色的距离-1。",
    forced: true,
    mod: { globalFrom: (_f, _t, c) => c - 1 },
  },
  {
    id: "jsrg_zhimeng",
    name: "执盟",
    description: "出牌阶段限一次，你可以弃置两张手牌，对所有其他角色各造成1点伤害。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length >= 2 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("h"), [2, 2], "【执盟】弃置两张手牌对敌造成伤害", true);
        if (drop.length < 2) return;
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 2], "【执盟】选择至多两名目标", true);
        if (targets.length === 0) return;
        match.emitSkillTrigger(player, "jsrg_zhimeng", targets);
        await match.discard(player, drop);
        for (const t of targets) {
          if (t.alive) await match.damage(t, 1, player, "");
        }
    },
  },
  {
    id: "jsrg_tianyu",
    name: "天予",
    description: "结束阶段，你可以横置一名未横置的其他角色并摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && !p.linked);
      if (cands.length === 0) return;
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【天予】横置一名角色并摸一张牌（或取消）", false);
      if (targets[0]) {
        match.emitSkillTrigger(player, "jsrg_tianyu", targets);
        match.link(targets[0], true);
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "jsrg_lipan",
    name: "利叛",
    description: "摸牌阶段，你可以多摸两张牌，然后弃置一张手牌。",
    trigger: { player: "phaseDrawBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_lipan");
      await match.draw(player, 2);
      const h = player.getCards("h");
      if (h.length > 0) {
        const drop = await match.askChooseCard(player, h, [1, 1], "【利叛】弃置一张手牌", true);
        if (drop[0]) await match.discard(player, drop);
      }
    },
  },
  {
    id: "jsrg_qingxi",
    name: "轻袭",
    description: "出牌阶段限一次，你可以弃置一名其他角色一张手牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
        const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
        const targets = await match.askChooseTarget(player, cands, [1, 1], "【轻袭】弃置一名目标一张手牌", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "jsrg_qingxi", targets);
        const drop = await match.askChooseCard(player, targets[0].getCards("h"), [1, 1], "【轻袭】选择弃置一张手牌", true);
        if (drop[0]) await match.discard(targets[0], drop);
    },
  },
  {
    id: "jsrg_duxing",
    name: "独行",
    description: "锁定技，你使用【杀】无视目标防具且攻击范围+1。",
    forced: true,
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      match.emitSkillTrigger(player, "jsrg_duxing");
      event.ignoreArmor = true;
    },
    mod: { attackRange: (_p, c) => c + 1 },
  },
  {
    id: "jsrg_zhiheng",
    name: "制衡",
    description: "出牌阶段限一次，你可以弃置至多两张牌并摸等量的牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
        const cards = player.getCards("he");
        const drop = await match.askChooseCard(player, cards, [1, Math.min(2, cards.length)], "【制衡】弃置1-2张牌并摸等量牌", true);
        if (drop.length === 0) return;
        match.emitSkillTrigger(player, "jsrg_zhiheng");
        await match.discard(player, drop);
        await match.draw(player, drop.length);
    },
  },
  {
    id: "jsrg_manjuan",
    name: "漫卷",
    description: "结束阶段，你可以摸两张牌并弃置一张手牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_manjuan");
      await match.draw(player, 2);
      const h = player.getCards("h");
      if (h.length > 0) {
        const drop = await match.askChooseCard(player, h, [1, 1], "【漫卷】弃置一张手牌", true);
        if (drop[0]) await match.discard(player, drop);
      }
    },
  },
  {
    id: "jsrg_yangming",
    name: "养名",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "jsrg_jinfa",
    name: "进伐",
    description: "出牌阶段限一次，你可以弃置一张牌，对一名其他角色造成1点伤害。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("he").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【进伐】弃置一张牌", true);
        if (!drop[0]) return;
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【进伐】选择目标造成1点伤害", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "jsrg_jinfa", targets);
        await match.discard(player, drop);
        await match.damage(targets[0], 1, player, "");
    },
  },
  {
    id: "jsrg_fumou",
    name: "抚谋",
    description: "结束阶段，若你手牌数小于体力值，你将手牌摸至体力值。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _e, player) => player.getCards("h").length < player.hp,
    content: async (match, _event, player) => {
      const need = player.hp - player.getCards("h").length;
      if (need > 0) {
        match.emitSkillTrigger(player, "jsrg_fumou");
        await match.draw(player, need);
      }
    },
  },
  {
    id: "jsrg_qingzi",
    name: "清资",
    description: "出牌阶段开始时，你可以令一名角色摸一张牌，若其为你自己则改为摸两张牌。",
    trigger: { player: "phaseUseBefore" },
    content: async (match, _event, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【清资】令一名角色摸牌（或取消）", false);
      if (targets[0]) {
        match.emitSkillTrigger(player, "jsrg_qingzi", targets);
        await match.draw(targets[0], targets[0] === player ? 2 : 1);
      }
    },
  },
  {
    id: "jsrg_dingce",
    name: "定策",
    description: "当你受到伤害后，你可以摸两张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_dingce");
      await match.draw(player, 2);
    },
  },
  {
    id: "jsrg_zhaoxiong",
    name: "昭凶",
    description: "当你使用【杀】造成伤害后，你可以弃置目标一张牌并摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => Boolean((event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined) && (event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined)?.name === "sha" && (event.target as import("../../runtime/entities.js").PlayerEntity | undefined) && (event.target as import("../../runtime/entities.js").PlayerEntity | undefined)?.alive),
    content: async (match, event, player) => {
      const t = (event.target as import("../../runtime/entities.js").PlayerEntity | undefined);
      match.emitSkillTrigger(player, "jsrg_zhaoxiong", t ? [t] : undefined);
      await match.draw(player, 1);
      if (t && t.alive && t.getCards("he").length > 0) {
        const drop = await match.askChooseCard(player, t.getCards("he"), [1, 1], "【昭凶】弃置目标一张牌", true);
        if (drop[0]) await match.discard(t, drop);
      }
    },
  },
  {
    id: "jsrg_weisi",
    name: "威肆",
    description: "锁定技，你的手牌上限+1。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 1 },
  },
  {
    id: "jsrg_wentian",
    name: "问天",
    description: "准备阶段，你可以观看牌堆顶三张牌并获得其中一张。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_wentian");
      const top = match.peekDrawPile(3);
      if (top.length > 0) {
        const picked = await match.askChooseCard(player, top, [1, 1], "【问天】获得其中一张牌", true);
        const got = picked[0] ?? top[0]!;
        await match.gain(player, [got]);
        const rest = top.filter((c) => c !== got);
        if (rest.length > 0) match.putOnDrawPileTop(rest);
      }
    },
  },
  {
    id: "jsrg_chushi",
    name: "出师",
    description: "锁定技，其他角色计算与你的距离+1。",
    forced: true,
    mod: { globalTo: (_f, _t, c) => c + 1 },
  },
  {
    id: "jsrg_guanhuo",
    name: "观火",
    description: "出牌阶段限一次，你可以对一名其他角色造成1点火焰伤害，若其已横置则你摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, _p) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【观火】选择目标造成1点火焰伤害", true);
        const t = targets[0];
        if (!t) return;
        const wasLinked = t.linked;
        match.emitSkillTrigger(player, "jsrg_guanhuo", [t]);
        await match.damage(t, 1, player, "fire");
        if (wasLinked && player.alive) await match.draw(player, 1);
    },
  },
  {
    id: "jsrg_juxia",
    name: "居下",
    description: "当你受到伤害后，你可以摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_juxia");
      await match.draw(player, 1);
    },
  },
  {
    id: "jsrg_guanjue",
    name: "冠绝",
    description: "锁定技，你使用【杀】伤害+1（每回合限一次）。",
    usable: 1,
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      match.emitSkillTrigger(player, "jsrg_guanjue");
      event.extraDamage = Number(event.extraDamage ?? 0) + 1;
    },
  },
  {
    id: "jsrg_nianzhan",
    name: "念战",
    description: "锁定技，你使用【杀】次数上限+1。",
    forced: true,
    mod: { cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c) },
  },
  {
    id: "jsrg_zhuiming",
    name: "追命",
    description: "锁定技，你计算与其他角色的距离-1。",
    forced: true,
    mod: { globalFrom: (_f, _t, c) => c - 1 },
  },
  {
    id: "jsrg_tieji",
    name: "铁骑",
    description: "当你使用【杀】指定目标后，你可以进行判定：若为红色，此【杀】不可被【闪】响应。",
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      if (!(await match.askBool(player, "是否发动【铁骑】？", "jsrg_tieji"))) return;
      match.emitSkillTrigger(player, "jsrg_tieji");
      const j = await match.judge(player, "jsrg_tieji", (c) => c.suit === "heart" || c.suit === "diamond");
      if (j.success) event.unrespondable = true;
    },
  },
  {
    id: "jsrg_youjin",
    name: "诱进",
    description: "准备阶段，你可以摸一张牌并重铸一张手牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "jsrg_youjin");
      await match.draw(player, 1);
      const h = player.getCards("h");
      if (h.length > 0) {
        const c = await match.askChooseCard(player, h, [1, 1], "【诱进】重铸一张手牌（或取消）", false);
        if (c[0]) await match.recast(player, c[0]);
      }
    },
  },
  {
    id: "jsrg_dailao",
    name: "待劳",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "jsrg_piqi",
    name: "辟蹊",
    description: "出牌阶段限一次，你可以弃置一张牌并摸两张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【辟蹊】弃置一张牌摸两张牌", true);
        if (!drop[0]) return;
        match.emitSkillTrigger(player, "jsrg_piqi");
        await match.discard(player, drop);
        await match.draw(player, 2);
    },
  },
  {
    id: "jsrg_zhoulin",
    name: "骤临",
    description: "锁定技，你计算与其他角色的距离-1。",
    forced: true,
    mod: { globalFrom: (_f, _t, c) => c - 1 },
  },
  {
    id: "jsrg_lianbi",
    name: "联璧",
    description: "结束阶段，你可以令一名已受伤的角色摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p.hp < p.maxHp);
      if (cands.length === 0) return;
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【联璧】令一名受伤角色摸两张牌（或取消）", false);
      if (targets[0]) {
        match.emitSkillTrigger(player, "jsrg_lianbi", targets);
        await match.draw(targets[0], 2);
      }
    },
  },
  {
    id: "jsrg_keji",
    name: "克己",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
];
