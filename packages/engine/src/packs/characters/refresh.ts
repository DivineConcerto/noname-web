import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 界限突破 (20 classic re_* generals from Noname v1.11.7) */
export const REFRESH_CHARACTERS: CharacterDefinition[] = [
  { id: "re_caocao", zhName: "界曹操", sex: "male", group: "wei", hp: 4, skills: ["re_jianxiong", "hujia"], isZhugong: true },
  { id: "re_simayi", zhName: "界司马懿", sex: "male", group: "wei", hp: 3, skills: ["re_fankui", "re_guicai"] },
  { id: "re_xiahoudun", zhName: "界夏侯惇", sex: "male", group: "wei", hp: 4, skills: ["re_ganglie"] },
  { id: "re_zhangliao", zhName: "界张辽", sex: "male", group: "wei", hp: 4, skills: ["tuxi"] },
  { id: "re_xuchu", zhName: "界许褚", sex: "male", group: "wei", hp: 4, skills: ["re_luoyi"] },
  { id: "re_guojia", zhName: "界郭嘉", sex: "male", group: "wei", hp: 3, skills: ["tiandu", "yiji"] },
  { id: "re_liubei", zhName: "界刘备", sex: "male", group: "shu", hp: 4, skills: ["rende", "jijiang"], isZhugong: true },
  { id: "re_guanyu", zhName: "界关羽", sex: "male", group: "shu", hp: 4, skills: ["re_wusheng"] },
  { id: "re_zhangfei", zhName: "界张飞", sex: "male", group: "shu", hp: 4, skills: ["paoxiao"] },
  { id: "re_zhaoyun", zhName: "界赵云", sex: "male", group: "shu", hp: 4, skills: ["longdan", "longdan_shan", "yajiao"] },
  { id: "re_machao", zhName: "界马超", sex: "male", group: "shu", hp: 4, skills: ["mashu", "tieji"] },
  { id: "re_huangyueying", zhName: "界黄月英", sex: "female", group: "shu", hp: 3, skills: ["jizhi", "qicai"] },
  { id: "re_sunquan", zhName: "界孙权", sex: "male", group: "wu", hp: 4, skills: ["re_zhiheng", "jiuyuan"], isZhugong: true },
  { id: "re_ganning", zhName: "界甘宁", sex: "male", group: "wu", hp: 4, skills: ["qixi"] },
  { id: "re_huanggai", zhName: "界黄盖", sex: "male", group: "wu", hp: 4, skills: ["re_kurou", "zhaxiang"] },
  { id: "re_zhouyu", zhName: "界周瑜", sex: "male", group: "wu", hp: 3, skills: ["re_yingzi", "fanjian"] },
  { id: "re_luxun", zhName: "界陆逊", sex: "male", group: "wu", hp: 3, skills: ["qianxun", "re_lianying"] },
  { id: "re_lvbu", zhName: "界吕布", sex: "male", group: "qun", hp: 4, skills: ["wushuang", "liyu"] },
  { id: "re_huatuo", zhName: "界华佗", sex: "male", group: "qun", hp: 3, skills: ["qingnang", "jijiu"] },
  { id: "re_diaochan", zhName: "界貂蝉", sex: "female", group: "qun", hp: 3, skills: ["lijian", "re_biyue"] },
];

export const REFRESH_SKILLS: SkillDefinition[] = [
  {
    id: "re_jianxiong",
    name: "界奸雄",
    description: "当你受到伤害后，你可以获得对你造成伤害的牌并摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, event, player) => {
      const card = event.card as CardEntity | undefined;
      if (card && card.parentNode && !(card.parentNode as { classList?: { contains: (c: string) => boolean } }).classList?.contains("handcards")) {
        await match.gain(player, [card], null);
      }
      await match.draw(player, 1);
    },
  },
  {
    id: "re_fankui",
    name: "界反馈",
    description: "当你每受到1点伤害后，你可以获得伤害来源的一张牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive && event.source.getCards("he").length > 0),
    content: async (match, event, player) => {
      const src = event.source!;
      const times = Number(event.num ?? 1);
      for (let i = 0; i < times; i++) {
        const cands = src.getCards("he");
        if (cands.length === 0) break;
        const chosen = await match.askChooseCard(player, cands, [1, 1], `【界反馈】获得 ${src.nickname} 的一张牌`, true);
        if (chosen.length > 0) await match.gain(player, chosen, src);
      }
    },
  },
  {
    id: "re_guicai",
    name: "界鬼才",
    description: "当一名角色的判定牌生效前，你可以打出一张牌（手牌或装备）替换之。",
    trigger: { global: "judgeRetrial" },
    filter: (_match, _event, player) => player.getCards("he").length > 0,
    content: async (match, event, player) => {
      const chosen = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【界鬼才】选择一张牌替换当前判定牌", false);
      if (chosen.length !== 1) return;
      const oldJudge = event.judgeCard as CardEntity | undefined;
      const processingParent = oldJudge?.parentNode ?? null;
      if (oldJudge) await match.discard(player, [oldJudge]);
      event.judgeCard = chosen[0]!;
      if (processingParent) processingParent.appendChild(chosen[0]!);
    },
  },
  {
    id: "re_ganglie",
    name: "界刚烈",
    description: "当你每受到1点伤害后，可判定：红色对来源造成1点伤害，黑色弃置其一张牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive),
    content: async (match, event, player) => {
      const src = event.source!;
      const res = await match.judge(player, "re_ganglie", (c) => isRedSuit(c.suit));
      if (!src.alive) return;
      if (res.success) {
        await match.damage(src, 1, player);
      } else if (src.getCards("he").length > 0) {
        const chosen = await match.askChooseCard(player, src.getCards("he"), [1, 1], `【界刚烈】弃置 ${src.nickname} 的一张牌`, true);
        if (chosen.length > 0) await match.discard(src, chosen);
      }
    },
  },
  {
    id: "re_luoyi",
    name: "界裸衣",
    description: "摸牌阶段开始时，你可以亮出牌堆顶三张牌并获得其中的基本牌与武器牌，然后跳过摸牌阶段，本回合【杀】和【决斗】伤害+1。",
    trigger: { player: "phaseDrawBefore" },
    content: async (match, event, player) => {
      event.cancel();
      const top = match.peekDrawPile(3);
      const keep = [];
      for (const c of top) {
        if (c.type === "basic" || c.subtype === "equip1" || c.name === "juedou") {
          keep.push(c);
        } else {
          await match.discard(player, [c]);
        }
      }
      if (keep.length > 0) await match.gain(player, keep, null);
      match.setTurnFlag(player, "luoyi", true);
    },
  },
  {
    id: "re_wusheng",
    name: "界武圣",
    description: "你可以将一张红色牌当【杀】使用或打出；你使用方块【杀】无距离限制。",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card) => isRedSuit(card.suit),
    mod: {
      targetInRange: (card) => card.name === "sha" && card.suit === "diamond",
    },
  },
  {
    id: "yajiao",
    name: "涯角",
    description: "当你于回合外使用或打出一张手牌后，你可以摸一张牌。",
    trigger: { player: "useCard" },
    filter: (match, _event, player) => match.currentPlayer !== player,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "re_zhiheng",
    name: "界制衡",
    description: "出牌阶段限一次，你可以弃置任意张牌并摸等量的牌；若弃置了所有手牌，额外多摸一张。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
      const all = player.getCards("he");
      const handBefore = player.getCards("h").length;
      const chosen = await match.askChooseCard(player, all, [1, all.length], "【界制衡】选择要弃置并重摸的牌", false);
      if (chosen.length === 0) return;
      const droppedAllHand =
        handBefore > 0 && player.getCards("h").every((hc) => chosen.includes(hc));
      match.incrementSkillUsage(player, "re_zhiheng");
      await match.discard(player, chosen);
      await match.draw(player, chosen.length + (droppedAllHand ? 1 : 0));
    },
  },
  {
    id: "re_kurou",
    name: "界苦肉",
    description: "出牌阶段限一次，你可以弃置一张牌并失去1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.hp >= 2 && player.getCards("he").length > 0,
    activate: async (match, player) => {
      const chosen = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【界苦肉】弃置一张牌并失去1点体力", false);
      if (chosen.length !== 1) return;
      match.incrementSkillUsage(player, "re_kurou");
      await match.discard(player, chosen);
      await match.loseHp(player, 1);
    },
  },
  {
    id: "zhaxiang",
    name: "诈降",
    description: "锁定技，当你每失去1点体力后，你摸三张牌；若此时在你的出牌阶段，本回合你使用红色【杀】无距离限制且不可响应，且出杀次数+1。",
    forced: true,
    trigger: { player: "loseHpAfter" },
    content: async (match, _event, player) => {
      await match.draw(player, 3);
      if (match.currentPlayer === player) {
        match.setTurnFlag(player, "zhaxiangActive", true);
      }
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "zhaxiangActive") ? current + 1 : current,
      targetInRange: (card, player, _target, match) =>
        card.name === "sha" && isRedSuit(card.suit) && Boolean(match.getTurnFlag<boolean>(player, "zhaxiangActive")),
    },
  },
  {
    id: "re_yingzi",
    name: "界英姿",
    description: "锁定技，摸牌阶段你多摸一张牌；你的手牌上限等于体力上限。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
    mod: {
      maxHandcard: (player, current) => Math.max(current, player.maxHp),
    },
  },
  {
    id: "re_lianying",
    name: "界连营",
    description: "当你失去最后的手牌后，你可以令至多两名角色各摸一张牌。",
    trigger: { player: "loseHandAfter" },
    filter: (_match, _event, player) => player.alive && player.getCards("h").length === 0,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "liyu",
    name: "利驭",
    description: "当你使用【杀】对其他角色造成伤害后，你可以获得其区域内一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c?.name === "sha" && event.target?.alive && event.target.getCards("hej").length > 0);
    },
    content: async (match, event, player) => {
      const t = event.target!;
      const chosen = await match.askChooseCard(player, t.getCards("hej"), [1, 1], `【利驭】获得 ${t.nickname} 的一张牌`, true);
      if (chosen.length > 0) await match.gain(player, chosen, t);
    },
  },
  {
    id: "re_biyue",
    name: "界闭月",
    description: "结束阶段，你可以摸一张牌；若你没有手牌，改为摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, player.getCards("h").length === 0 ? 2 : 1);
    },
  },
];
