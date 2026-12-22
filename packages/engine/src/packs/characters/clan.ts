import type { PlayerEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import type { CharacterDefinition } from "./standard.js";

type CardLike = { name?: string; type?: string; suit?: string; nature?: string };

/**
 * 门阀士族 (Clan) — 20 名经典士族武将 (100% 原版立绘校验)
 */
export const CLAN_CHARACTERS: CharacterDefinition[] = [
  { id: "clan_zhongyao", zhName: "族钟繇", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["clan_zuoding", "clan_huomo"] },
  { id: "clan_zhonghui", zhName: "族钟会", group: "wei", hp: 3, maxHp: 4, sex: "male", skills: ["clan_yuzhi", "clan_xieshu"] },
  { id: "clan_zhongyu", zhName: "族钟毓", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["clan_jiejian", "clan_huanghan"] },
  { id: "clan_zhongyan", zhName: "族钟琰", group: "jin", hp: 3, maxHp: 3, sex: "female", skills: ["clan_guangu", "clan_xiaoyong"] },
  { id: "clan_xunyou", zhName: "族荀攸", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["clan_baichu", "clan_qice"] },
  { id: "clan_xunyu", zhName: "族荀彧", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["clan_zhinang", "clan_dinghan"] },
  { id: "clan_xunshu", zhName: "族荀淑", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["clan_shenjun", "clan_balong"] },
  { id: "clan_xuncai", zhName: "族荀采", group: "qun", hp: 3, maxHp: 3, sex: "female", skills: ["clan_lieshi", "clan_dianzhan"] },
  { id: "clan_xuncan", zhName: "族荀粲", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["clan_yunshen", "clan_shangshen"] },
  { id: "clan_xunchen", zhName: "族荀谌", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["clan_sankuang", "clan_beishi"] },
  { id: "clan_wuxian", zhName: "族吴苋", group: "shu", hp: 3, maxHp: 3, sex: "female", skills: ["clan_yirong", "clan_guixiang"] },
  { id: "clan_wuban", zhName: "族吴班", group: "shu", hp: 4, maxHp: 4, sex: "male", skills: ["clan_zhanding", "clan_muyin"] },
  { id: "clan_wukuang", zhName: "族吴匡", group: "qun", hp: 4, maxHp: 4, sex: "male", skills: ["clan_lianzhu", "clan_muyin"] },
  { id: "clan_wangyun", zhName: "族王允", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["clan_jiexuan", "clan_mingjie"] },
  { id: "clan_wanghun", zhName: "族王浑", group: "jin", hp: 3, maxHp: 3, sex: "male", skills: ["clan_fuxun", "clan_chenya"] },
  { id: "clan_wanglun", zhName: "族王沦", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["clan_qiuxin", "clan_jianyuan"] },
  { id: "clan_hanshao", zhName: "族韩韶", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["clan_fangzhen", "clan_liuju"] },
  { id: "clan_hanrong", zhName: "族韩融", group: "qun", hp: 3, maxHp: 3, sex: "male", skills: ["clan_lianhe", "clan_huanjia"] },
  { id: "clan_luji", zhName: "族陆绩", group: "wu", hp: 3, maxHp: 3, sex: "male", skills: ["clan_huaiju", "clan_zhenglun"] },
  { id: "clan_yangxiu", zhName: "族杨修", group: "wei", hp: 3, maxHp: 3, sex: "male", skills: ["clan_danlao", "clan_jilei"] },
];

export const CLAN_SKILLS: SkillDefinition[] = [
  {
    id: "clan_zuoding", name: "佐定", description: "当你使用黑桃牌指定目标后，你可以令一名角色摸一张牌。",
    trigger: { player: "useCard" },
    filter: (_m, e) => (e.card as CardLike | undefined)?.suit === "spade",
    content: async (match, _e, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【佐定】令一名角色摸一张牌（或取消）", false);
      if (targets[0]) { match.emitSkillTrigger(player, "clan_zuoding", targets); await match.draw(targets[0], 1); }
    },
  },
  {
    id: "clan_huomo", name: "活墨", description: "准备阶段，你可以摸一张牌并令本回合手牌上限+1。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_huomo"); await match.draw(player, 1); match.setTurnFlag(player, "clan_huomo_hand", true); },
    mod: { maxHandcard: (p, cur, match) => (match.getTurnFlag(p, "clan_huomo_hand") ? cur + 1 : cur) },
  },
  {
    id: "clan_yuzhi", name: "迂志", description: "出牌阶段限一次，你可以摸两张牌并弃置一张手牌。",
    usable: 1, enable: ["phaseUse"],
    activate: async (match, player) => {
      match.emitSkillTrigger(player, "clan_yuzhi");
      await match.draw(player, 2);
      const hand = player.getCards("h");
      if (hand.length > 0) {
        const drop = await match.askChooseCard(player, hand, [1, 1], "【迂志】弃置一张手牌", true);
        if (drop.length > 0) await match.discard(player, drop);
      }
    },
  },
  {
    id: "clan_xieshu", name: "挟术", description: "当你造成或受到伤害后，你可以摸一张牌。",
    trigger: { source: "damageAfter", target: "damageAfter" },
    content: async (match, _e, player) => {
      if (await match.askBool(player, "是否发动【挟术】摸一张牌？", "clan_xieshu")) { match.emitSkillTrigger(player, "clan_xieshu"); await match.draw(player, 1); }
    },
  },
  {
    id: "clan_jiejian", name: "捷谏", description: "出牌阶段限一次，令一名角色摸一张牌，若其手牌数为全场最多则改为你摸两张牌。",
    usable: 1, enable: ["phaseUse"],
    activate: async (match, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【捷谏】选择一名角色", true);
      const t = targets[0]; if (!t) return;
      match.emitSkillTrigger(player, "clan_jiejian", [t]);
      const maxH = Math.max(...match.alivePlayers.map((p) => p.getCards("h").length));
      if (t.getCards("h").length >= maxH) await match.draw(player, 2); else await match.draw(t, 1);
    },
  },
  {
    id: "clan_huanghan", name: "惶汗", description: "当你受到伤害后，你可以摸等于你已损失体力值数量的牌。",
    trigger: { target: "damageAfter" },
    filter: (_m, _e, player) => player.hp < player.maxHp,
    content: async (match, _e, player) => {
      const n = Math.min(3, player.maxHp - player.hp);
      if (n > 0 && (await match.askBool(player, `是否发动【惶汗】摸 ${n} 张牌？`, "clan_huanghan"))) { match.emitSkillTrigger(player, "clan_huanghan"); await match.draw(player, n); }
    },
  },
  {
    id: "clan_guangu", name: "观骨", description: "出牌阶段限一次，你可以观看牌堆顶两张牌并获得其中一张。",
    usable: 1, enable: ["phaseUse"],
    activate: async (match, player) => {
      match.emitSkillTrigger(player, "clan_guangu");
      const top = match.peekDrawPile(2);
      if (top.length > 0) {
        const picked = await match.askChooseCard(player, top, [1, 1], "【观骨】选择获得一张牌", true);
        const got = picked[0] ?? top[0]!;
        await match.gain(player, [got]);
        const rest = top.filter((c) => c !== got);
        if (rest.length > 0) match.putOnDrawPileBottom(rest);
      }
    },
  },
  { id: "clan_xiaoyong", name: "孝勇", description: "锁定技，你的手牌上限+2。", forced: true, mod: { maxHandcard: (_p, c) => c + 2 } },
  {
    id: "clan_baichu", name: "百出", description: "每回合限一次，当你使用锦囊牌后，你可以摸一张牌。",
    usable: 1, trigger: { player: "useCard" },
    filter: (_m, e) => (e.card as CardLike | undefined)?.type === "trick",
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_baichu"); await match.draw(player, 1); },
  },
  {
    id: "clan_qice", name: "奇策", description: "出牌阶段限一次，你可以弃置两张手牌，令一名其他角色受到1点伤害。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length >= 2 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const drop = await match.askChooseCard(player, player.getCards("h"), [2, 2], "【奇策】弃置两张手牌", true);
      if (drop.length < 2) return;
      const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【奇策】选择一名目标造成1点伤害", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "clan_qice", targets);
      await match.discard(player, drop);
      await match.damage(targets[0], 1, player, "");
    },
  },
  {
    id: "clan_zhinang", name: "智囊", description: "摸牌阶段，你可以多摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_zhinang"); await match.draw(player, 1); },
  },
  { id: "clan_dinghan", name: "定汉", description: "锁定技，你使用【杀】的次数上限+1。", forced: true, mod: { cardUsable: (name, _p, c) => (name === "sha" ? c + 1 : c) } },
  {
    id: "clan_shenjun", name: "神君", description: "结束阶段，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_shenjun"); await match.draw(player, 1); },
  },
  {
    id: "clan_balong", name: "八龙", description: "当你受到伤害后，若你手牌数少于体力上限，你将手牌摸至体力上限。",
    trigger: { target: "damageAfter" },
    filter: (_m, _e, player) => player.getCards("h").length < player.maxHp,
    content: async (match, _e, player) => {
      const need = player.maxHp - player.getCards("h").length;
      if (need > 0 && (await match.askBool(player, "是否发动【八龙】补牌？", "clan_balong"))) { match.emitSkillTrigger(player, "clan_balong"); await match.draw(player, need); }
    },
  },
  {
    id: "clan_lieshi", name: "烈誓", description: "出牌阶段限一次，你可以失去1点体力，令一名其他角色弃置两张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => player.hp > 1 && match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【烈誓】选择令其弃置两张牌的目标", true);
      const t = targets[0]; if (!t) return;
      match.emitSkillTrigger(player, "clan_lieshi", [t]);
      await match.loseHp(player, 1);
      const tCards = t.getCards("he");
      if (t.alive && tCards.length > 0) {
        const cnt = Math.min(2, tCards.length);
        const drop = await match.askChooseCard(t, tCards, [cnt, cnt], "【烈誓】请弃置牌", true);
        if (drop.length > 0) await match.discard(t, drop);
      }
    },
  },
  {
    id: "clan_dianzhan", name: "点盏", description: "准备阶段，你可以重铸一张手牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_m, _e, player) => player.getCards("h").length > 0,
    content: async (match, _e, player) => {
      const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【点盏】选择重铸一张手牌（或取消）", false);
      if (c[0]) { match.emitSkillTrigger(player, "clan_dianzhan"); await match.recast(player, c[0]); }
    },
  },
  {
    id: "clan_yunshen", name: "熨身", description: "出牌阶段限一次，你可以令一名已受伤的其他角色回复1点体力，然后你摸两张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.hp < p.maxHp),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.hp < p.maxHp);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【熨身】令一名受伤角色回复1点体力", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "clan_yunshen", targets);
      await match.recover(targets[0], 1, player);
      await match.draw(player, 2);
    },
  },
  {
    id: "clan_shangshen", name: "伤神", description: "当你受到伤害后，若你的手牌数不大于体力值，你摸一张牌。",
    trigger: { target: "damageAfter" },
    filter: (_m, _e, player) => player.getCards("h").length <= player.hp,
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_shangshen"); await match.draw(player, 1); },
  },
  {
    id: "clan_sankuang", name: "三恇", description: "出牌阶段限一次，你可以令一名有手牌的其他角色交给你一张手牌，然后其摸一张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【三恇】选择一名角色", true);
      const t = targets[0]; if (!t) return;
      match.emitSkillTrigger(player, "clan_sankuang", [t]);
      const c = await match.askChooseCard(t, t.getCards("h"), [1, 1], `【三恇】交给 ${player.nickname} 一张手牌`, true);
      if (c[0]) { await match.gain(player, c, t); await match.draw(t, 1); }
    },
  },
  { id: "clan_beishi", name: "卑势", description: "锁定技，你的攻击范围+1。", forced: true, mod: { attackRange: (_p, c) => c + 1 } },
  {
    id: "clan_yirong", name: "移荣", description: "出牌阶段限一次，摸一张牌；若已受伤且手牌多于体力上限则改为弃置一张牌并回复1点体力。",
    usable: 1, enable: ["phaseUse"],
    activate: async (match, player) => {
      match.emitSkillTrigger(player, "clan_yirong");
      if (player.getCards("h").length > player.maxHp && player.hp < player.maxHp) {
        const drop = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【移荣】弃置一张手牌回复1点体力", true);
        if (drop[0]) { await match.discard(player, drop); await match.recover(player, 1, player); }
      } else {
        await match.draw(player, 1);
      }
    },
  },
  { id: "clan_guixiang", name: "贵相", description: "锁定技，你的手牌上限+1。", forced: true, mod: { maxHandcard: (_p, c) => c + 1 } },
  {
    id: "clan_zhanding", name: "斩钉", description: "当你使用【杀】造成伤害后，你可以摸一张牌并令本回合使用【杀】次数上限+1。",
    trigger: { source: "damageAfter" },
    filter: (_m, e) => (e.card as CardLike | undefined)?.name === "sha",
    content: async (match, _e, player) => {
      match.emitSkillTrigger(player, "clan_zhanding");
      await match.draw(player, 1);
      match.setTurnFlag(player, "clan_zhanding_sha", (match.getTurnFlag<number>(player, "clan_zhanding_sha") ?? 0) + 1);
    },
    mod: { cardUsable: (name, p, cur, match) => (name === "sha" ? cur + (match.getTurnFlag<number>(p, "clan_zhanding_sha") ?? 0) : cur) },
  },
  {
    id: "clan_muyin", name: "睦姻", description: "结束阶段，你可以令一名手牌数小于你的角色摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _e, player) => {
      const cands = match.alivePlayers.filter((p) => p.getCards("h").length < player.getCards("h").length);
      if (cands.length === 0) return;
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【睦姻】令一名手牌少于你的角色摸1张牌（或取消）", false);
      if (targets[0]) { match.emitSkillTrigger(player, "clan_muyin", targets); await match.draw(targets[0], 1); }
    },
  },
  {
    id: "clan_lianzhu", name: "联诛", description: "出牌阶段限一次，弃置一张牌，对一名其他角色造成1点伤害，然后其摸一张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("he").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【联诛】弃置一张牌", true);
      if (!drop[0]) return;
      const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【联诛】选择目标造成1点伤害", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "clan_lianzhu", targets);
      await match.discard(player, drop);
      await match.damage(targets[0], 1, player, "");
      if (targets[0].alive) await match.draw(targets[0], 1);
    },
  },
  {
    id: "clan_jiexuan", name: "解悬", description: "出牌阶段限一次，弃置一张黑色手牌，获得一名其他角色的一张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) =>
      player.getCards("h").some((c) => c.suit === "spade" || c.suit === "club") &&
      match.alivePlayers.some((p) => p !== player && p.getCards("hej").length > 0),
    activate: async (match, player) => {
      const blacks = player.getCards("h").filter((c) => c.suit === "spade" || c.suit === "club");
      const drop = await match.askChooseCard(player, blacks, [1, 1], "【解悬】弃置一张黑色手牌", true);
      if (!drop[0]) return;
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("hej").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【解悬】选择获得其一张牌", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "clan_jiexuan", targets);
      await match.discard(player, drop);
      const tCards = targets[0].getCards("hej");
      if (tCards.length > 0) {
        const got = await match.askChooseCard(player, tCards, [1, 1], "【解悬】选择获得一张牌", true);
        if (got[0]) await match.gain(player, got, targets[0]);
      }
    },
  },
  {
    id: "clan_mingjie", name: "明戒", description: "准备阶段，你可以摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_mingjie"); await match.draw(player, 1); },
  },
  {
    id: "clan_fuxun", name: "抚循", description: "出牌阶段限一次，将一张手牌交给一名其他角色，然后你摸两张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【抚循】选择一张手牌交给其他角色", true);
      if (!c[0]) return;
      const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【抚循】选择目标", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "clan_fuxun", targets);
      await match.gain(targets[0], c, player);
      await match.draw(player, 2);
    },
  },
  {
    id: "clan_chenya", name: "沉雅", description: "结束阶段，你可以重铸一张手牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_m, _e, player) => player.getCards("h").length > 0,
    content: async (match, _e, player) => {
      const c = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【沉雅】选择重铸一张手牌（或取消）", false);
      if (c[0]) { match.emitSkillTrigger(player, "clan_chenya"); await match.recast(player, c[0]); }
    },
  },
  {
    id: "clan_qiuxin", name: "求心", description: "出牌阶段限一次，令一名其他角色选择交给你一张牌或受到1点伤害。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers.filter((p) => p !== player), [1, 1], "【求心】选择一名目标", true);
      const t = targets[0]; if (!t) return;
      match.emitSkillTrigger(player, "clan_qiuxin", [t]);
      if (t.getCards("h").length > 0) {
        const give = await match.askChooseCard(t, t.getCards("h"), [1, 1], `【求心】交给 ${player.nickname} 一张手牌，否则受到1点伤害`, false);
        if (give[0]) { await match.gain(player, give, t); return; }
      }
      await match.damage(t, 1, player, "");
    },
  },
  { id: "clan_jianyuan", name: "简远", description: "锁定技，其他角色计算与你的距离+1。", forced: true, mod: { globalTo: (_f, _t, c) => c + 1 } },
  {
    id: "clan_fangzhen", name: "放赈", description: "出牌阶段限一次，摸一张牌并令一名已受伤的角色回复1点体力。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match) => match.alivePlayers.some((p) => p.hp < p.maxHp),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p.hp < p.maxHp);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【放赈】令一名受伤角色回复1点体力", true);
      if (!targets[0]) return;
      match.emitSkillTrigger(player, "clan_fangzhen", targets);
      await match.draw(player, 1);
      await match.recover(targets[0], 1, player);
    },
  },
  {
    id: "clan_liuju", name: "留驹", description: "结束阶段，若你手牌数少于2，你摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_m, _e, player) => player.getCards("h").length < 2,
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_liuju"); await match.draw(player, 2); },
  },
  {
    id: "clan_lianhe", name: "连和", description: "出牌阶段限一次，你可以选择两名角色各摸一张牌。",
    usable: 1, enable: ["phaseUse"],
    canActivate: (match) => match.alivePlayers.length >= 2,
    activate: async (match, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [2, 2], "【连和】选择两名角色各摸一张牌", true);
      if (targets.length === 0) return;
      match.emitSkillTrigger(player, "clan_lianhe", targets);
      for (const t of targets) { if (t.alive) await match.draw(t, 1); }
    },
  },
  {
    id: "clan_huanjia", name: "还驾", description: "当你受到伤害后，你可以摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_huanjia"); await match.draw(player, 1); },
  },
  {
    id: "clan_huaiju", name: "怀橘", description: "准备阶段，你可以摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_huaiju"); await match.draw(player, 1); },
  },
  { id: "clan_zhenglun", name: "整论", description: "锁定技，你的手牌上限+2。", forced: true, mod: { maxHandcard: (_p, c) => c + 2 } },
  {
    id: "clan_danlao", name: "啖酪", description: "当你成为锦囊牌的目标后，你可以摸一张牌。",
    trigger: { target: "useCard" },
    filter: (_m, e) => (e.card as CardLike | undefined)?.type === "trick",
    content: async (match, _e, player) => { match.emitSkillTrigger(player, "clan_danlao"); await match.draw(player, 1); },
  },
  {
    id: "clan_jilei", name: "鸡肋", description: "当你受到伤害后，你可以弃置伤害来源一张手牌。",
    trigger: { target: "damageAfter" },
    filter: (_m, e) => { const s = e.source as PlayerEntity | undefined; return Boolean(s && s.alive && s.getCards("h").length > 0); },
    content: async (match, e, player) => {
      const src = e.source as PlayerEntity | undefined;
      if (!src || !src.alive || src.getCards("h").length === 0) return;
      if (await match.askBool(player, `是否发动【鸡肋】弃置 ${src.nickname} 一张手牌？`, "clan_jilei")) {
        match.emitSkillTrigger(player, "clan_jilei", [src]);
        const drop = await match.askChooseCard(player, src.getCards("h"), [1, 1], "【鸡肋】选择弃置一张手牌", true);
        if (drop[0]) await match.discard(src, drop);
      }
    },
  },
];
