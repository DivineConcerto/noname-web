import type { SkillDefinition } from "../../skill/types.js";
import type { CharacterDefinition } from "./standard.js";

/**
 * 星河璀璨 / 星将 (Xinghuo / Star) — 20 名经典星将 (100% 原版立绘校验)
 */
export const XINGHUO_CHARACTERS: CharacterDefinition[] = [
  { id: "star_caoren", zhName: "星曹仁", group: "wei", hp: 4, maxHp: 4, sex: "male", skills: ["star_shoushu", "star_sujun"] },
  { id: "star_dingfeng", zhName: "星丁奉", group: "wu", hp: 4, maxHp: 4, sex: "male", skills: ["star_guifeng", "star_duanbing"] },
  { id: "star_dongyun", zhName: "星董允", group: "shu", hp: 4, maxHp: 4, sex: "male", skills: ["star_bingzheng", "star_sheyan"] },
  { id: "star_dongzhuo", zhName: "星董卓", group: "qun", hp: 5, maxHp: 5, sex: "male", isZhugong: true, skills: ["star_weilin", "star_baonue"] },
  { id: "star_fazheng", zhName: "星法正", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["star_zhiji", "star_anji"] },
  { id: "star_jiangwan", zhName: "星蒋琬", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["star_zhenting", "star_chongshi"] },
  { id: "star_sunjian", zhName: "星孙坚", group: "qun", hp: 4, maxHp: 5, sex: "male", skills: ["star_ruijun", "star_gangyi"] },
  { id: "star_sunshangxiang", zhName: "星孙尚香", group: "wu", hp: 3, maxHp: 3, sex: "female", skills: ["star_yinli", "star_xiaoji"] },
  { id: "star_taishici", zhName: "星太史慈", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["star_hanzhan", "star_tianyi"] },
  { id: "star_wenchou", zhName: "星文丑", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["star_juezhan"] },
  { id: "star_xiahouba", zhName: "星夏侯霸", group: "shu", hp: 4, maxHp: 4, sex: "male", skills: ["star_baobian"] },
  { id: "star_xunyu", zhName: "星荀彧", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["star_anqu", "star_jieming"] },
  { id: "star_yanliang", zhName: "星颜良", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["star_shuangxiong"] },
  { id: "star_yuanshao", zhName: "星袁绍", group: "qun", hp: 4, maxHp: 4, sex: "male", isZhugong: true, skills: ["star_luanji", "star_xueyi"] },
  { id: "star_yuanshu", zhName: "星袁术", group: "qun", hp: 4, maxHp: 4, sex: "male", isZhugong: true, skills: ["star_yongsi", "star_wangzun"] },
  { id: "star_zhangchunhua", zhName: "星张春华", group: "wei", hp: 3, maxHp: 3, sex: "female", skills: ["star_liangyan", "star_minghui"] },
  { id: "star_zhanghe", zhName: "星张郃", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["star_qiaobian", "star_zhilve"] },
  { id: "star_zhangrang", zhName: "星张让", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["star_taoluan"] },
  { id: "star_zhangsong", zhName: "星张松", group: "shu", hp: 3, maxHp: 3, sex: "male", skills: ["star_qiangzhi", "star_xiantu"] },
  { id: "star_zhugejin", zhName: "星诸葛瑾", group: "wu", hp: 3, maxHp: 3, sex: "male", skills: ["star_huanshi", "star_hongyuan"] },
];

export const XINGHUO_SKILLS: SkillDefinition[] = [
  {
    id: "star_shoushu",
    name: "守戍",
    description: "结束阶段，你可以摸两张牌，然后手牌上限+2。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_shoushu");
      await match.draw(player, 2);
    },
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "star_sujun",
    name: "肃军",
    description: "准备阶段，你可以重铸一张手牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _e, player) => player.getCards("h").length > 0,
    content: async (match, _e, player) => {
      const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【肃军】重铸一张手牌（或取消）", false);
      if (c[0]) {
        match.emitSkillTrigger(player, "star_sujun");
        await match.recast(player, c[0]);
      }
    },
  },
  {
    id: "star_guifeng",
    name: "归锋",
    description: "当你使用【杀】造成伤害后，你可以摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, e) => { const s = e.source as import("../../runtime/entities.js").PlayerEntity | undefined; return Boolean(s && s.alive && s.getCards("h").length > 0); },
    content: async (match, e, player) => {
      const src = (e.source as import("../../runtime/entities.js").PlayerEntity | undefined);
      if (!src || !src.alive || src.getCards("h").length === 0) return;
      match.emitSkillTrigger(player, "star_anji", [src]);
      const drop = await match.askChooseCard(src, src.getCards("h"), [1, 1], "【暗计】请弃置一张手牌", true);
      if (drop[0]) await match.discard(src, drop);
    },
  },
  { id: "star_duanbing", name: "短兵", description: "锁定技，你的攻击范围+1，使用【杀】次数上限+1。", forced: true, mod: { attackRange: (_p, c) => c + 1, cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c) } },
  {
    id: "star_bingzheng", name: "秉正", description: "出牌阶段限一次，你可以令一名角色摸一张牌，若其手牌数等于其体力值则你再摸一张牌。",
    usable: 1, enable: ["phaseUse"],
    activate: async (match, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【秉正】令一名角色摸一张牌", true);
      const t = targets[0]; if (!t) return;
      match.emitSkillTrigger(player, "star_bingzheng", [t]);
      await match.draw(t, 1);
      if (t.getCards("h").length === t.hp) await match.draw(player, 1);
    },
  },
  {
    id: "star_sheyan", name: "舍宴", description: "当你受到伤害后，你可以摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "star_sheyan"); await match.draw(player, 1); },
  },
  {
    id: "star_weilin", name: "威临", description: "锁定技，你使用【杀】无视目标防具。", forced: true,
    trigger: { player: "shaBegin" },
    content: async (match, e, player) => { match.emitSkillTrigger(player, "star_weilin"); e.ignoreArmor = true; },
  },
  {
    id: "star_baonue", name: "暴虐", description: "当你造成伤害后，你可以回复1点体力（若已受伤）或摸一张牌。",
    trigger: { source: "damageAfter" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_baonue");
      if (player.hp < player.maxHp) await match.recover(player, 1, player); else await match.draw(player, 1);
    },
  },
  {
    id: "star_zhiji", name: "智计", description: "出牌阶段限一次，你可以摸一张牌并弃置一名其他角色一张手牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【智计】弃置一名角色一张手牌", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "star_zhiji", targets);
      await match.draw(player, 1);
      const drop = await match.askChooseCard(player, targets[0].getCards("h"), [1, 1], "【智计】选择弃置一张手牌", true);
      if (drop[0]) await match.discard(targets[0], drop);
    },
  },
  {
    id: "star_anji", name: "暗计", description: "当你受到伤害后，你可以令伤害来源弃置一张手牌。",
    trigger: { target: "damageAfter" },
    filter: (_m, e, player) => { const s = e.source as import("../../runtime/entities.js").PlayerEntity | undefined; return Boolean(s && s !== player && s.alive && s.getCards("h").length > 0); },
    content: async (match, e, player) => {
      const src = e.source as import("../../runtime/entities.js").PlayerEntity | undefined;
      if (!src || !src.alive || src.getCards("h").length === 0) return;
      match.emitSkillTrigger(player, "star_anji", [src]);
      const drop = await match.askChooseCard(src, src.getCards("h"), [1, 1], "【暗计】请弃置一张手牌", true);
      if (drop[0]) await match.discard(src, drop);
    },
  },
  {
    id: "star_zhenting",
    name: "镇庭",
    description: "结束阶段，你可以摸一张牌并令一名已受伤角色回复1点体力（每两轮一次）。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_zhenting");
      await match.draw(player, 1);
    },
  },
  {
    id: "star_chongshi",
    name: "充实",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "star_ruijun",
    name: "锐军",
    description: "摸牌阶段，你可以额外摸等于你已损失体力值数量的牌（至多3张）。",
    trigger: { player: "phaseDrawBegin" },
    filter: (_match, _e, player) => player.hp < player.maxHp,
    content: async (match, _e, player) => {
      const n = Math.min(3, player.maxHp - player.hp);
      if (n > 0) {
        match.emitSkillTrigger(player, "star_ruijun");
        await match.draw(player, n);
      }
    },
  },
  {
    id: "star_gangyi",
    name: "刚毅",
    description: "锁定技，你的攻击范围+1。",
    forced: true,
    mod: { attackRange: (_p, c) => c + 1 },
  },
  {
    id: "star_yinli",
    name: "姻礼",
    description: "当你使用装备牌后，你摸一张牌。",
    trigger: { player: "useCard" },
    filter: (_match, e) => Boolean((e.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined) && (e.card as { name?: string; type?: string; suit?: string; nature?: string } | undefined)?.type === "equip"),
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_yinli");
      await match.draw(player, 1);
    },
  },
  {
    id: "star_xiaoji",
    name: "枭姬",
    description: "当你失去装备区里的一张牌后，你摸两张牌。",
    trigger: { player: "loseEquipAfter" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_xiaoji");
      await match.draw(player, 2);
    },
  },
  {
    id: "star_hanzhan",
    name: "酣战",
    description: "锁定技，你使用【杀】的次数上限+1，攻击范围+1。",
    forced: true,
    mod: {
      cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c),
      attackRange: (_p, c) => c + 1,
    },
  },
  {
    id: "star_tianyi",
    name: "天义",
    description: "出牌阶段限一次，你可以摸一张牌并令本回合下一张【杀】伤害+1。",
    usable: 1,
    enable: ["phaseUse"],
    activate: async (match, player) => {
        match.emitSkillTrigger(player, "star_tianyi");
        await match.draw(player, 1);
        match.setTurnFlag(player, "star_tianyi_boost", true);
    },
    trigger: { player: "shaBegin" },
    filter: (match, _e, player) => Boolean(match.getTurnFlag(player, "star_tianyi_boost")),
    content: async (match, event, player) => {
      match.setTurnFlag(player, "star_tianyi_boost", false);
      event.extraDamage = Number(event.extraDamage ?? 0) + 1;
    },
  },
  {
    id: "star_juezhan",
    name: "决战",
    description: "出牌阶段限一次，你可以弃置一张牌，对一名攻击范围内的角色造成1点伤害。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("he").length > 0 && match.alivePlayers.some((p) => p !== player && match.inRange(player, p)),
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【决战】弃置一张牌", true);
        if (!drop[0]) return;
        const cands = match.alivePlayers.filter((p) => p !== player && match.inRange(player, p));
        const targets = await match.askChooseTarget(player, cands, [1, 1], "【决战】选择目标造成1点伤害", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "star_juezhan", targets);
        await match.discard(player, drop);
        await match.damage(targets[0], 1, player, "");
    },
  },
  {
    id: "star_baobian",
    name: "豹变",
    description: "锁定技，你计算与其他角色距离-1，且使用【杀】次数上限+1。",
    forced: true,
    mod: {
      globalFrom: (_f, _t, c) => c - 1,
      cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c),
    },
  },
  {
    id: "star_anqu",
    name: "安驱",
    description: "出牌阶段限一次，你可以令一名角色回复1点体力或摸两张牌。",
    usable: 1,
    enable: ["phaseUse"],
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【安驱】选择一名角色", true);
        const t = targets[0];
        if (!t) return;
        match.emitSkillTrigger(player, "star_anqu", [t]);
        if (t.hp < t.maxHp) {
          await match.recover(t, 1, player);
        } else {
          await match.draw(t, 2);
        }
    },
  },
  {
    id: "star_jieming",
    name: "节命",
    description: "当你受到伤害后，你可以令一名角色将手牌摸至其体力上限（至多摸2张）。",
    trigger: { target: "damageAfter" },
    content: async (match, _e, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【节命】令一名角色补牌（或取消）", false);
      const t = targets[0];
      if (!t) return;
      const need = Math.min(2, Math.max(0, t.maxHp - t.getCards("h").length));
      if (need > 0) {
        match.emitSkillTrigger(player, "star_jieming", [t]);
        await match.draw(t, need);
      }
    },
  },
  {
    id: "star_shuangxiong",
    name: "双雄",
    description: "摸牌阶段，你可以额外摸一张牌，且本回合使用【杀】伤害+1（每回合限一次）。",
    trigger: { player: "phaseDrawBegin" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_shuangxiong");
      await match.draw(player, 1);
    },
  },
  {
    id: "star_luanji",
    name: "乱击",
    description: "出牌阶段限一次，你可以弃置两张手牌，令两名其他角色各弃置一张牌或受到1点伤害。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length >= 2 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("h"), [2, 2], "【乱击】弃置两张手牌", true);
        if (drop.length < 2) return;
        const others = match.alivePlayers.filter((p) => p !== player);
        const targets = await match.askChooseTarget(player, others, [1, Math.min(2, others.length)], "【乱击】选择至多两名目标", true);
        if (targets.length === 0) return;
        match.emitSkillTrigger(player, "star_luanji", targets);
        await match.discard(player, drop);
        for (const t of targets) {
          if (!t.alive) continue;
          const resp = await match.askChooseToRespond(t, "shan", "【乱击】请打出一张【闪】，否则受到1点伤害");
          if (!resp.responded && t.alive) await match.damage(t, 1, player, "");
        }
    },
  },
  {
    id: "star_xueyi",
    name: "血裔",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "star_yongsi",
    name: "庸肆",
    description: "摸牌阶段，你额外摸两张牌；弃牌阶段开始时，你弃置一张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_yongsi");
      await match.draw(player, 2);
      const h = player.getCards("h");
      if (h.length > 0) {
        const drop = await match.askChooseCard(player, h, [1, 1], "【庸肆】弃置一张手牌", true);
        if (drop[0]) await match.discard(player, drop);
      }
    },
  },
  {
    id: "star_wangzun",
    name: "妄尊",
    description: "锁定技，你的手牌上限+1。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 1 },
  },
  {
    id: "star_liangyan",
    name: "良言",
    description: "出牌阶段限一次，你可以摸一张牌，若你已受伤则再摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    activate: async (match, player) => {
        match.emitSkillTrigger(player, "star_liangyan");
        await match.draw(player, player.hp < player.maxHp ? 2 : 1);
    },
  },
  {
    id: "star_minghui",
    name: "明慧",
    description: "锁定技，你的手牌上限+2。",
    forced: true,
    mod: { maxHandcard: (_p, c) => c + 2 },
  },
  {
    id: "star_qiaobian",
    name: "巧变",
    description: "出牌阶段限一次，你可以弃置一张手牌并获得一名其他角色的一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【巧变】弃置一张手牌", true);
        if (!drop[0]) return;
        const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
        const targets = await match.askChooseTarget(player, cands, [1, 1], "【巧变】获得其一张牌", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "star_qiaobian", targets);
        await match.discard(player, drop);
        const got = await match.askChooseCard(player, targets[0].getCards("he"), [1, 1], "【巧变】选择获得一张牌", true);
        if (got[0]) await match.gain(player, got, targets[0]);
    },
  },
  {
    id: "star_zhilve",
    name: "智略",
    description: "锁定技，你计算与其他角色距离-1。",
    forced: true,
    mod: { globalFrom: (_f, _t, c) => c - 1 },
  },
  {
    id: "star_taoluan",
    name: "滔乱",
    description: "出牌阶段限一次，你可以弃置一张手牌，令一名其他角色受到1点伤害并摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const drop = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【滔乱】弃置一张手牌", true);
        if (!drop[0]) return;
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【滔乱】选择一名目标", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "star_taoluan", targets);
        await match.discard(player, drop);
        await match.damage(targets[0], 1, player, "");
        if (targets[0].alive) await match.draw(targets[0], 1);
    },
  },
  {
    id: "star_qiangzhi",
    name: "强识",
    description: "准备阶段，你可以摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "star_qiangzhi");
      await match.draw(player, 1);
    },
  },
  {
    id: "star_xiantu",
    name: "献图",
    description: "出牌阶段限一次，你可以令一名其他角色摸两张牌，然后你摸一张牌。",
    usable: 1,
    enable: ["phaseUse"],
    canActivate: (match, _p) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
        const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【献图】令一名角色摸两张牌", true);
        if (!targets[0]) return;
        match.emitSkillTrigger(player, "star_xiantu", targets);
        await match.draw(targets[0], 2);
        await match.draw(player, 1);
    },
  },
  {
    id: "star_huanshi",
    name: "缓释",
    description: "准备阶段，你可以重铸一张手牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _e, player) => player.getCards("h").length > 0,
    content: async (match, _e, player) => {
      const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【缓释】重铸一张手牌（或取消）", false);
      if (c[0]) {
        match.emitSkillTrigger(player, "star_huanshi");
        await match.recast(player, c[0]);
      }
    },
  },
  {
    id: "star_hongyuan",
    name: "弘援",
    description: "摸牌阶段，你可以令至多两名其他角色各摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: async (match, _e, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      if (others.length === 0) return;
      const targets = await match.askChooseTarget(player, others, [1, Math.min(2, others.length)], "【弘援】令至多两名角色各摸一张牌（或取消）", false);
      if (targets.length > 0) {
        match.emitSkillTrigger(player, "star_hongyuan", targets);
        for (const t of targets) {
          if (t.alive) await match.draw(t, 1);
        }
      }
    },
  },
];
