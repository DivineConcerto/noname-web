import type { SkillDefinition } from "../../skill/types.js";
import type { CharacterDefinition } from "./standard.js";

/**
 * 海外服 (TW) — 20 名经典海外服武将 (100% 原版立绘校验)
 */
export const TW_CHARACTERS: CharacterDefinition[] = [
  { id: "tw_caocao", zhName: "TW曹操", group: "wei", hp: 4, maxHp: 4, sex: "male", skills: ["tw_jianxiong", "tw_lingfa"] },
  { id: "tw_maliang", zhName: "TW马良", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["tw_zishu", "tw_yingyuan"] },
  { id: "tw_xiahouba", zhName: "TW夏侯霸", group: "shu", hp: 4, maxHp: 4, sex: "male", skills: ["tw_baobian"] },
  { id: "tw_zhaoxiang", zhName: "TW赵襄", group: "shu", hp: 4, maxHp: 4, sex: "female", skills: ["tw_fanghun", "tw_fuhan"] },
  { id: "tw_beimihu", zhName: "TW卑弥呼", group: "qun", hp: 3, maxHp: 3, sex: "female", isZhugong: true, skills: ["tw_zongkui", "tw_guju"] },
  { id: "tw_zhugeguo", zhName: "TW诸葛果", group: "shu", hp: 3, maxHp: 3, sex: "female", skills: ["tw_qirang", "tw_yuhua"] },
  { id: "tw_re_fazheng", zhName: "TW法正", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["tw_enyuan", "tw_xuanhuo"] },
  { id: "tw_gongsunfan", zhName: "TW公孙范", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["tw_huiyuan"] },
  { id: "tw_zhangji", zhName: "TW张济", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["tw_lvelue", "tw_tunjun"] },
  { id: "tw_fuwan", zhName: "TW伏完", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["tw_moukui"] },
  { id: "tw_chenzhen", zhName: "TW陈震", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["tw_shameng"] },
  { id: "tw_sb_xiahoudun", zhName: "TW夏侯惇", group: "wei", hp: 4, maxHp: 4, sex: "male", hujia: 1, skills: ["tw_ganglie", "tw_qingjian"] },
  { id: "tw_dengzhi", zhName: "TW邓芝", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["tw_jimeng", "tw_shuaiyan"] },
  { id: "tw_dingfeng", zhName: "TW丁奉", group: "wu", hp: 4, maxHp: 4, sex: "male", skills: ["tw_duanbing", "tw_fenxun"] },
  { id: "tw_feiyi", zhName: "TW费祎", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["tw_jianyu", "tw_shengxi"] },
  { id: "tw_fuhuanghou", zhName: "TW伏皇后", group: "qun", hp: 3, maxHp: 3, sex: "female", skills: ["tw_zhuikong", "tw_qiuyuan"] },
  { id: "tw_guohuai", zhName: "TW郭淮", group: "wei", hp: 4, maxHp: 4, sex: "male", skills: ["tw_jingce"] },
  { id: "tw_guyong", zhName: "TW顾雍", group: "wu", hp: 3, maxHp: 3, sex: "male", skills: ["tw_shenxing", "tw_bingyi"] },
  { id: "tw_huangfusong", zhName: "TW皇甫嵩", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["tw_fenyue", "tw_taoluan"] },
  { id: "tw_chengpu", zhName: "TW程普", group: "wu", hp: 4, maxHp: 4, sex: "male", skills: ["tw_lihuo", "tw_chunlao"] },
];

export const TW_SKILLS: SkillDefinition[] = [
  {
    id: "tw_jianxiong",
    name: "奸雄",
    description: "当你受到伤害后，你可以摸两张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      if (await match.askBool(player, "是否发动【奸雄】摸两张牌？", "tw_jianxiong")) {
        match.emitSkillTrigger(player, "tw_jianxiong");
        await match.draw(player, 2);
      }
    },
  },
  {
    id: "tw_lingfa",
    name: "令法",
    description: "锁定技，你的攻击范围+1，手牌上限+1。",
    forced: true,
    mod: { attackRange: (_p, c) => c + 1, maxHandcard: (_p, c) => c + 1 },
  },
  {
    id: "tw_zishu",
    name: "自书",
    description: "摸牌阶段，你额外摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "tw_zishu");
      await match.draw(player, 1);
    },
  },
  {
    id: "tw_yingyuan",
    name: "应援",
    description: "出牌阶段限一次，你可以将一张手牌交给一名其他角色，然后你摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【应援】选择一张手牌交给其他角色", true);
        if (!c[0]) return;
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【应援】选择目标", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "tw_yingyuan", targets);
        await match.gain(targets[0], c, player);
        await match.draw(player, 1);
    },
  },
  {
    id: "tw_baobian",
    name: "豹变",
    description: "锁定技，若你的体力值不大于3，你使用【杀】次数+1；不大于2，你计算与其他角色距离-1。",
    forced: true,
    mod: {
      cardUsable: (name, p, cur) => (name === "sha" && p.hp <= 3 ? cur + 1 : cur),
      globalFrom: (from, _to, cur) => (from.hp <= 2 ? cur - 1 : cur),
    },
  },
  {
    id: "tw_fanghun",
    name: "芳魂",
    description: "当你使用【杀】造成伤害后，你获得1枚「梅影」并摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => { const t = event.target as import("../../runtime/entities.js").PlayerEntity | undefined; return Boolean(t && t.countMark("kui") > 0); },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "tw_guju");
      await match.draw(player, 1);
    },
  },
  {
    id: "tw_fuhan",
    name: "扶汉",
    description: "准备阶段，若你有「梅影」标记，你可以移去1枚并回复1点体力。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_m, _e, player) => player.countMark("meiying") > 0 && player.hp < player.maxHp,
    content: async (match, _e, player) => {
      if (await match.askBool(player, "是否发动【扶汉】移去1枚梅影回复1点体力？", "tw_fuhan")) {
        match.emitSkillTrigger(player, "tw_fuhan");
        player.removeMark("meiying", 1);
        await match.recover(player, 1, player);
      }
    },
  },
  {
    id: "tw_zongkui",
    name: "纵傀",
    description: "准备阶段，你可以令一名其他角色获得「傀」标记。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _e, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      if (others.length === 0) return;
      const targets = await match.askChooseTarget(player, others, [1, 1], "【纵傀】选择一名角色赋予傀标记（或取消）", false);
      if (targets[0]) { match.emitSkillTrigger(player, "tw_zongkui", targets); targets[0].addMark("kui", 1); }
    },
  },
  {
    id: "tw_guju",
    name: "骨疽",
    description: "锁定技，当有「傀」标记的角色受到伤害后，你摸一张牌。",
    forced: true,
    trigger: { global: "damageAfter" },
    filter: (_m, e) => { const t = e.target as import("../../runtime/entities.js").PlayerEntity | undefined; return Boolean(t && t.countMark("kui") > 0); },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "tw_guju"); await match.draw(player, 1); },
  },
  {
    id: "tw_qirang",
    name: "祈禳",
    description: "当你使用装备牌后，你可以摸一张牌。",
    trigger: { player: "useCard" },
    filter: (_match, event) => Boolean((event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined) && (event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined)?.type === "equip"),
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "tw_qirang");
      await match.draw(player, 1);
    },
  },
  {
    id: "tw_yuhua",
    name: "羽化",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "tw_enyuan",
    name: "恩怨",
    description: "当你受到伤害后，你可以令伤害来源交给你一张手牌或失去1点体力。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => { const s = event.source as import("../../runtime/entities.js").PlayerEntity | undefined; return Boolean(s && s !== player && s.alive); },
    content: async (match, event, player) => {
      const src = (event.source as import("../../runtime/entities.js").PlayerEntity | undefined);
      if (!src || !src.alive) return;
      if (!(await match.askBool(player, `是否对 ${src.nickname} 发动【恩怨】？`, "tw_enyuan"))) return;
      match.emitSkillTrigger(player, "tw_enyuan", [src]);
      if (src.getCards("h").length > 0) {
        const give = await match.askChooseCard(src, src.getCards("h"), [1, 1], `【恩怨】交给 ${player.nickname} 一张手牌，否则失去1点体力`, false);
        if (give[0]) {
          await match.gain(player, give, src);
          return;
        }
      }
      await match.loseHp(src, 1);
    },
  },
  {
    id: "tw_xuanhuo",
    name: "眩惑",
    description: "出牌阶段限一次，你可以令一名其他角色摸两张牌，然后弃置其一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, _p) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【眩惑】选择一名角色", true);
        const t = targets[0];
        if (!t) return;
        match.emitSkillTrigger(player, "tw_xuanhuo", [t]);
        await match.draw(t, 1);
        const he = t.getCards("he");
        if (he.length > 0) {
          const drop = await match.askChooseCard(player, he, [1, 1], "【眩惑】选择弃置其一张牌", true);
          if (drop[0]) await match.discard(t, drop);
        }
    },
  },
  {
    id: "tw_huiyuan",
    name: "汇援",
    description: "出牌阶段限一次，你可以摸两张牌并交给一名其他角色一张手牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, _p) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
        match.emitSkillTrigger(player, "tw_huiyuan");
        await match.draw(player, 2);
        const hand = player.getCards("h");
        const others = match.alivePlayers.filter((p) => p !== player);
        if (hand.length > 0 && others.length > 0) {
          const c = await match.askChooseCard(player, hand, [1, 1], "【汇援】交给其他角色一张手牌", true);
          const t = await match.askChooseTarget(player, others, [1, 1], "【汇援】选择接收角色", true);
          if (c[0] && t[0]) await match.gain(t[0], c, player);
        }
    },
  },
  {
    id: "tw_lvelue",
    name: "掠命",
    description: "出牌阶段限一次，你可以获得一名有牌的其他角色一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    activate: async (match, player) => {
        const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
        const targets = await match.askChooseTarget(player, cands, [1, 1], "【掠命】选择目标获得一张牌", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "tw_lvelue", targets);
        const c = await match.askChooseCard(player, targets[0].getCards("he"), [1, 1], "【掠命】选择获得一张牌", true);
        if (c[0]) await match.gain(player, c, targets[0]);
    },
  },
  {
    id: "tw_tunjun",
    name: "屯军",
    description: "锁定技，你的攻击范围+1。",
    forced: true,
    mod: { attackRange: (_p, c) => c + 1 },
  },
  {
    id: "tw_moukui",
    name: "谋溃",
    description: "当你使用【杀】指定目标后，你可以摸一张牌或弃置其一张牌。",
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      const target = (event.target as import("../../runtime/entities.js").PlayerEntity | undefined);
      if (!target || !target.alive) return;
      const ctrl = await match.askChooseControl(player, ["摸一张牌", "弃置目标一张牌", "取消"], "【谋溃】请选择一项", false);
      if (ctrl === "摸一张牌") {
        match.emitSkillTrigger(player, "tw_moukui");
        await match.draw(player, 1);
      } else if (ctrl === "弃置目标一张牌" && target.getCards("he").length > 0) {
        match.emitSkillTrigger(player, "tw_moukui", [target]);
        const c = await match.askChooseCard(player, target.getCards("he"), [1, 1], "【谋溃】弃置目标一张牌", true);
        if (c[0]) await match.discard(target, c);
      }
    },
  },
  {
    id: "tw_shameng",
    name: "歃盟",
    description: "出牌阶段限一次，你可以弃置两张手牌，令一名其他角色摸两张牌，然后你摸三张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length >= 2 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("h"), [2, 2], "【歃盟】弃置两张手牌", true);
        if (drop.length < 2) return;
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【歃盟】令一名角色摸两张牌", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "tw_shameng", targets);
        await match.discard(player, drop);
        await match.draw(targets[0], 2);
        await match.draw(player, 3);
    },
  },
  {
    id: "tw_ganglie",
    name: "刚烈",
    description: "当你受到伤害后，你可以进行判定：若结果不为红桃，伤害来源受到1点伤害。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => { const s = event.source as import("../../runtime/entities.js").PlayerEntity | undefined; return Boolean(s && s !== player && s.alive); },
    content: async (match, event, player) => {
      const src = (event.source as import("../../runtime/entities.js").PlayerEntity | undefined);
      if (!src || !src.alive) return;
      if (!(await match.askBool(player, `是否对 ${src.nickname} 发动【刚烈】？`, "tw_ganglie"))) return;
      match.emitSkillTrigger(player, "tw_ganglie", [src]);
      const j = await match.judge(player, "tw_ganglie", (c) => c.suit !== "heart");
      if (j.success && src.alive) {
        await match.damage(src, 1, player, "");
      }
    },
  },
  {
    id: "tw_qingjian",
    name: "清俭",
    description: "结束阶段，你可以将一张手牌交给一名其他角色并摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (match, _event, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【清俭】交给其他角色一张手牌（或取消）", false);
      if (!c[0]) return;
      const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【清俭】选择目标", true);
      if (targets[0]) {
        match.emitSkillTrigger(player, "tw_qingjian", targets);
        await match.gain(targets[0], c, player);
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "tw_jimeng",
    name: "急盟",
    description: "出牌阶段开始时，你可以获得一名其他角色的一张手牌，然后交给其一张手牌。",
    trigger: { player: "phaseUseBefore" },
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      if (cands.length === 0) return;
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【急盟】选择一名角色交换一张手牌（或取消）", false);
      const t = targets[0];
      if (!t) return;
      match.emitSkillTrigger(player, "tw_jimeng", [t]);
      const got = await match.askChooseCard(player, t.getCards("h"), [1, 1], "【急盟】获得其一张手牌", true);
      if (got[0]) await match.gain(player, got, t);
      if (player.getCards("h").length > 0) {
        const give = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【急盟】交给其一张手牌", true);
        if (give[0]) await match.gain(t, give, player);
      }
    },
  },
  {
    id: "tw_shuaiyan",
    name: "率言",
    description: "锁定技，你的手牌上限+1。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 1 },
  },
  {
    id: "tw_duanbing",
    name: "短兵",
    description: "锁定技，你使用【杀】的攻击范围+1，且使用【杀】次数上限+1。",
    forced: true,
    mod: {
      attackRange: (_p, c) => c + 1,
      cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c),
    },
  },
  {
    id: "tw_fenxun",
    name: "奋迅",
    description: "出牌阶段限一次，你可以弃置一张牌，本回合你计算与所有其他角色距离为1。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
        const c = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【奋迅】弃置一张牌", true);
        if (!c[0]) return;
        match.emitSkillTrigger(player, "tw_fenxun");
        await match.discard(player, c);
        match.setTurnFlag(player, "tw_fenxun_active", true);
    },
    mod: { globalFrom: (from, _to, cur, match) => (match.getTurnFlag(from, "tw_fenxun_active") ? cur - 99 : cur) },
  },
  {
    id: "tw_jianyu",
    name: "谏喻",
    description: "出牌阶段限一次，你可以令一名角色摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【谏喻】令一名角色摸一张牌", true);
        if (targets[0]) {
          match.emitSkillTrigger(player, "tw_jianyu", targets);
          await match.draw(targets[0], 1);
        }
    },
  },
  {
    id: "tw_shengxi",
    name: "生息",
    description: "结束阶段，若你本回合未造成伤害，你摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      if (!match.getTurnFlag(player, "dealtDamageThisTurn")) {
        match.emitSkillTrigger(player, "tw_shengxi");
        await match.draw(player, 2);
      }
    },
  },
  {
    id: "tw_zhuikong",
    name: "惴恐",
    description: "当你受到伤害后，你可以摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "tw_zhuikong");
      await match.draw(player, 1);
    },
  },
  {
    id: "tw_qiuyuan",
    name: "求援",
    description: "当你成为【杀】的目标时，你可以令一名其他角色摸一张牌。",
    trigger: { target: "shaBefore" },
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      if (others.length === 0) return;
      const targets = await match.askChooseTarget(player, others, [1, 1], "【求援】令一名其他角色摸一张牌（或取消）", false);
      if (targets[0]) {
        match.emitSkillTrigger(player, "tw_qiuyuan", targets);
        await match.draw(targets[0], 1);
      }
    },
  },
  {
    id: "tw_jingce",
    name: "精策",
    description: "结束阶段，若你手牌数不小于体力值，你摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length >= player.hp,
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "tw_jingce");
      await match.draw(player, 2);
    },
  },
  {
    id: "tw_shenxing",
    name: "慎行",
    description: "出牌阶段限两次，你可以弃置两张牌并摸一张牌。",
    usable: 2,
    enable: ["phaseUse"],
    canActivate: (_match, player) => player.getCards("he").length >= 2,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("he"), [2, 2], "【慎行】弃置两张牌摸一张牌", true);
        if (drop.length < 2) return;
        match.emitSkillTrigger(player, "tw_shenxing");
        await match.discard(player, drop);
        await match.draw(player, 1);
    },
  },
  {
    id: "tw_bingyi",
    name: "秉壹",
    description: "结束阶段，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      match.emitSkillTrigger(player, "tw_bingyi");
      await match.draw(player, 1);
    },
  },
  {
    id: "tw_fenyue",
    name: "奋钺",
    description: "出牌阶段限一次，你可以对一名其他角色造成1点伤害，然后你弃置一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("he").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【奋钺】选择目标造成1点伤害", true);
        if (!targets[0]) return;
        const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【奋钺】弃置一张牌", true);
        if (!drop[0]) return;
        match.emitSkillTrigger(player, "tw_fenyue", targets);
        await match.discard(player, drop);
        await match.damage(targets[0], 1, player, "");
    },
  },
  {
    id: "tw_taoluan",
    name: "讨乱",
    description: "锁定技，你的攻击范围+1。",
    forced: true,
    mod: { attackRange: (_p, c) => c + 1 },
  },
  {
    id: "tw_lihuo",
    name: "疠火",
    description: "当你使用普通【杀】时，你可以将其转化为【火杀】并摸一张牌。",
    trigger: { player: "shaBegin" },
    filter: (_match, event) => Boolean((event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined) && (event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined)?.name === "sha" && !(event.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined)?.nature),
    content: async (match, event, player) => {
      if (await match.askBool(player, "是否发动【疠火】将此【杀】转化为【火杀】？", "tw_lihuo")) {
        match.emitSkillTrigger(player, "tw_lihuo");
        event.damageNature = "fire";
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "tw_chunlao",
    name: "醇醪",
    description: "结束阶段，若你手牌中有【杀】，你可以弃置一张【杀】回复1点体力。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.hp < player.maxHp && player.getCards("h").some((c) => c.name === "sha"),
    content: async (match, _event, player) => {
      const shas = player.getCards("h").filter((c) => c.name === "sha");
      const drop = await match.askChooseCard(player, shas, [1, 1], "【醇醪】弃置一张【杀】回复1点体力（或取消）", false);
      if (drop[0]) {
        match.emitSkillTrigger(player, "tw_chunlao");
        await match.discard(player, drop);
        await match.recover(player, 1, player);
      }
    },
  },
];
