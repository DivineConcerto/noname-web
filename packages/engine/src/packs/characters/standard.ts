import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";

export interface CharacterDefinition {
  id: string;
  zhName: string;
  sex: "male" | "female";
  group: "wei" | "shu" | "wu" | "qun" | "shen";
  hp: number;
  maxHp?: number;
  skills: string[];
  isZhugong?: boolean;
}

/** Classic 25 Standard Pack Generals from Noname v1.11.7 character/standard/character.js */
export const STANDARD_CHARACTERS: CharacterDefinition[] = [
  // Wei (7)
  { id: "caocao", zhName: "曹操", sex: "male", group: "wei", hp: 4, skills: ["jianxiong", "hujia"], isZhugong: true },
  { id: "simayi", zhName: "司马懿", sex: "male", group: "wei", hp: 3, skills: ["fankui", "guicai"] },
  { id: "xiahoudun", zhName: "夏侯惇", sex: "male", group: "wei", hp: 4, skills: ["ganglie"] },
  { id: "zhangliao", zhName: "张辽", sex: "male", group: "wei", hp: 4, skills: ["tuxi"] },
  { id: "xuzhu", zhName: "许褚", sex: "male", group: "wei", hp: 4, skills: ["luoyi"] },
  { id: "guojia", zhName: "郭嘉", sex: "male", group: "wei", hp: 3, skills: ["tiandu", "yiji"] },
  { id: "zhenji", zhName: "甄姬", sex: "female", group: "wei", hp: 3, skills: ["luoshen", "qingguo"] },

  // Shu (7)
  { id: "liubei", zhName: "刘备", sex: "male", group: "shu", hp: 4, skills: ["rende", "jijiang"], isZhugong: true },
  { id: "guanyu", zhName: "关羽", sex: "male", group: "shu", hp: 4, skills: ["wusheng"] },
  { id: "zhangfei", zhName: "张飞", sex: "male", group: "shu", hp: 4, skills: ["paoxiao"] },
  { id: "zhugeliang", zhName: "诸葛亮", sex: "male", group: "shu", hp: 3, skills: ["guanxing", "kongcheng"] },
  { id: "zhaoyun", zhName: "赵云", sex: "male", group: "shu", hp: 4, skills: ["longdan", "longdan_shan"] },
  { id: "machao", zhName: "马超", sex: "male", group: "shu", hp: 4, skills: ["mashu", "tieji"] },
  { id: "huangyueying", zhName: "黄月英", sex: "female", group: "shu", hp: 3, skills: ["jizhi", "qicai"] },

  // Wu (8)
  { id: "sunquan", zhName: "孙权", sex: "male", group: "wu", hp: 4, skills: ["zhiheng", "jiuyuan"], isZhugong: true },
  { id: "ganning", zhName: "甘宁", sex: "male", group: "wu", hp: 4, skills: ["qixi"] },
  { id: "lvmeng", zhName: "吕蒙", sex: "male", group: "wu", hp: 4, skills: ["keji"] },
  { id: "huanggai", zhName: "黄盖", sex: "male", group: "wu", hp: 4, skills: ["kurou"] },
  { id: "zhouyu", zhName: "周瑜", sex: "male", group: "wu", hp: 3, skills: ["yingzi", "fanjian"] },
  { id: "daqiao", zhName: "大乔", sex: "female", group: "wu", hp: 3, skills: ["guose", "liuli"] },
  { id: "luxun", zhName: "陆逊", sex: "male", group: "wu", hp: 3, skills: ["qianxun", "lianying"] },
  { id: "sunshangxiang", zhName: "孙尚香", sex: "female", group: "wu", hp: 3, skills: ["xiaoji", "jieyin"] },

  // Qun (3)
  { id: "huatuo", zhName: "华佗", sex: "male", group: "qun", hp: 3, skills: ["qingnang", "jijiu"] },
  { id: "lvbu", zhName: "吕布", sex: "male", group: "qun", hp: 4, skills: ["wushuang"] },
  { id: "diaochan", zhName: "貂蝉", sex: "female", group: "qun", hp: 3, skills: ["lijian", "biyue"] },
];

export const CHARACTER_BY_ID: Record<string, CharacterDefinition> = Object.fromEntries(
  STANDARD_CHARACTERS.map((c) => [c.id, c])
);

export const STANDARD_CHARACTER_SKILLS: SkillDefinition[] = [
  // ==================== WEI ====================
  {
    id: "jianxiong",
    name: "奸雄",
    description: "当你受到伤害后，你可以获得对你造成伤害的牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event) => {
      const card = event.card as CardEntity | undefined;
      return Boolean(card && card.parentNode && !(card.parentNode as { classList?: { contains: (c: string) => boolean } }).classList?.contains("handcards"));
    },
    content: async (match, event, player) => {
      const card = event.card as CardEntity | undefined;
      if (card) {
        await match.gain(player, [card], null);
        match.log(`${player.nickname} 发动【奸雄】获得了【${card.name}】`);
      }
    },
  },
  {
    id: "hujia",
    name: "护驾",
    zhuSkill: true,
    description: "主公技，当你需要使用或打出【闪】时，可以令其他魏势力角色选择是否打出一张【闪】。",
  },
  {
    id: "fankui",
    name: "反馈",
    description: "当你受到伤害后，你可以获得伤害来源的一张牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => {
      const src = event.source;
      return Boolean(src && src !== player && src.alive && src.getCards("he").length > 0);
    },
    content: async (match, event, player) => {
      const src = event.source!;
      const candidates = src.getCards("he");
      if (candidates.length === 0) return;
      const chosen = await match.askChooseCard(
        player,
        candidates,
        [1, 1],
        `【反馈】获得 ${src.nickname} 的一张牌`,
        true
      );
      if (chosen.length > 0) {
        await match.gain(player, chosen, src);
      }
    },
  },
  {
    id: "guicai",
    name: "鬼才",
    description: "当一名角色的判定牌生效前，你可以打出一张手牌代替之。",
    trigger: { global: "judgeRetrial" },
    filter: (_match, _event, player) => player.getCards("h").length > 0,
    content: async (match, event, player) => {
      const hand = player.getCards("h");
      const chosen = await match.askChooseCard(
        player,
        hand,
        [1, 1],
        "【鬼才】选择一张手牌替换当前判定牌",
        false
      );
      if (chosen.length === 1) {
        const oldJudge = event.judgeCard as CardEntity | undefined;
        const processingParent = oldJudge?.parentNode ?? null;
        if (oldJudge) {
          await match.discard(player, [oldJudge]);
        }
        event.judgeCard = chosen[0]!;
        if (processingParent) {
          processingParent.appendChild(chosen[0]!);
        }
        match.log(`${player.nickname} 发动【鬼才】修改了判定牌`);
      }
    },
  },
  {
    id: "ganglie",
    name: "刚烈",
    description: "当你受到伤害后，可以进行判定：若结果不为红桃，伤害来源选择弃置两张手牌或受到1点伤害。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive),
    content: async (match, event, player) => {
      const src = event.source!;
      const res = await match.judge(player, "ganglie", (c) => c.suit !== "heart");
      if (res.success && src.alive) {
        const srcHand = src.getCards("h");
        if (srcHand.length >= 2) {
          const chosen = await match.askChooseCard(
            src,
            srcHand,
            [2, 2],
            `【刚烈】弃置两张手牌，否则受到 ${player.nickname} 的1点伤害`,
            false
          );
          if (chosen.length === 2) {
            await match.discard(src, chosen);
            return;
          }
        }
        await match.damage(src, 1, player);
      }
    },
  },
  {
    id: "tuxi",
    name: "突袭",
    description: "摸牌阶段，你可以改为获得至多两名其他角色的各一张手牌。",
    trigger: { player: "phaseDrawBefore" },
    filter: (match, _event, player) =>
      match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    content: async (match, event, player) => {
      const candidates = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(
        player,
        candidates,
        [1, Math.min(2, candidates.length)],
        "【突袭】选择至多两名有手牌的其他角色各获得一张手牌",
        false
      );
      if (targets.length === 0) return;
      event.cancel();
      for (const t of targets) {
        const hand = t.getCards("h");
        if (hand.length > 0) {
          const pick = hand[Math.floor(Math.random() * hand.length)]!;
          await match.gain(player, [pick], t);
        }
      }
    },
  },
  {
    id: "luoyi",
    name: "裸衣",
    description: "摸牌阶段，你可以少摸一张牌；若如此做，本回合你使用【杀】或【决斗】造成的伤害+1。",
    trigger: { player: "phaseDrawBegin" },
    filter: (_match, event) => Number(event.num ?? 2) >= 1,
    content: (match, event, player) => {
      event.num = Math.max(0, Number(event.num ?? 2) - 1);
      match.setTurnFlag(player, "luoyi", true);
      match.log(`${player.nickname} 发动【裸衣】，本回合【杀】与【决斗】伤害+1`);
    },
  },
  {
    id: "tiandu",
    name: "天妒",
    description: "当你的判定牌生效后，你可以获得此牌。",
    trigger: { player: "judgeAfter" },
    filter: (_match, event) => Boolean(event.judgeCard),
    content: async (match, event, player) => {
      const card = event.judgeCard as CardEntity | undefined;
      if (card) {
        await match.gain(player, [card], null);
        event.judgeCardTaken = true;
      }
    },
  },
  {
    id: "yiji",
    name: "遗计",
    description: "当你受到1点伤害后，你可以摸两张牌并分配给任意角色。",
    trigger: { target: "damageAfter" },
    filter: (_match, event) => Number(event.num ?? 1) > 0,
    content: async (match, event, player) => {
      const times = Number(event.num ?? 1);
      for (let i = 0; i < times; i++) {
        if (!player.alive) break;
        const drawn = await match.draw(player, 2);
        const others = match.alivePlayers.filter((p) => p !== player);
        if (drawn.length > 0 && others.length > 0) {
          const giveTargets = await match.askChooseTarget(
            player,
            others,
            [1, 1],
            "【遗计】选择一名角色交出摸到的牌（取消则留给自己）",
            false
          );
          if (giveTargets.length === 1) {
            const stillInHand = drawn.filter((c) => player.getCards("h").includes(c));
            if (stillInHand.length > 0) {
              await match.gain(giveTargets[0]!, stillInHand, player);
            }
          }
        }
      }
    },
  },
  {
    id: "luoshen",
    name: "洛神",
    description: "准备阶段，你可以进行判定：若结果为黑色，你获得此牌并可以重复此流程。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      for (let safety = 0; safety < 20; safety++) {
        if (!player.alive) break;
        const res = await match.judge(player, "luoshen", (c) => isBlackSuit(c.suit));
        if (!res.success) break;
        await match.gain(player, [res.card], null);
        const again = await match.askBool(player, "【洛神】判定为黑色！是否继续判定？", "luoshen");
        if (!again) break;
      }
    },
  },
  {
    id: "qingguo",
    name: "倾国",
    description: "你可以将一张黑色手牌当【闪】使用或打出。",
    enable: ["chooseToUse", "chooseToRespond"],
    viewAs: { name: "shan" },
    selectCard: [1, 1],
    filterCard: (card, player) => player.getCards("h").includes(card) && isBlackSuit(card.suit),
  },

  // ==================== SHU ====================
  {
    id: "rende",
    name: "仁德",
    description: "出牌阶段，你可以将任意张手牌交给其他角色；本阶段累计给出至少两张时，你回复1点体力。",
    enable: ["phaseUse"],
    usable: 3,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const hand = player.getCards("h");
      const cards = await match.askChooseCard(
        player,
        hand,
        [1, hand.length],
        "【仁德】选择要交给其他角色的手牌",
        false
      );
      if (cards.length === 0) return;
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(
        player,
        others,
        [1, 1],
        "【仁德】选择一名接收手牌的角色",
        false
      );
      if (targets.length === 0) return;
      match.incrementSkillUsage(player, "rende");
      await match.gain(targets[0]!, cards, player);
      const prev = match.getTurnFlag<number>(player, "rendeCount") ?? 0;
      const next = prev + cards.length;
      match.setTurnFlag(player, "rendeCount", next);
      if (prev < 2 && next >= 2 && player.hp < player.maxHp) {
        await match.recover(player, 1, player);
      }
    },
  },
  {
    id: "jijiang",
    name: "激将",
    zhuSkill: true,
    description: "主公技，当你需要使用或打出【杀】时，可以令其他蜀势力角色选择是否打出一张【杀】。",
  },
  {
    id: "wusheng",
    name: "武圣",
    description: "你可以将一张红色牌当【杀】使用或打出。",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card) => isRedSuit(card.suit),
  },
  {
    id: "paoxiao",
    name: "咆哮",
    description: "锁定技，出牌阶段你使用【杀】无次数限制。",
    forced: true,
    mod: {
      cardUsable: (cardName, _player, current) => (cardName === "sha" ? 999 : current),
    },
  },
  {
    id: "guanxing",
    name: "观星",
    description: "准备阶段，你可以观看牌堆顶的至多五张牌，将其中的任意张置于牌堆底。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      const count = Math.min(5, match.alivePlayers.length);
      const topCards = match.peekDrawPile(count);
      if (topCards.length === 0) return;
      const toBottom = await match.askChooseCard(
        player,
        topCards,
        [0, topCards.length],
        "【观星】选择置于牌堆底的牌（其余保留在牌堆顶）",
        false
      );
      const bottomSet = new Set(toBottom);
      const stayTop = topCards.filter((c) => !bottomSet.has(c));
      match.putOnDrawPileTop(stayTop);
      match.putOnDrawPileBottom(toBottom);
    },
  },
  {
    id: "kongcheng",
    name: "空城",
    description: "锁定技，若你没有手牌，你不能成为【杀】或【决斗】的目标。",
    forced: true,
    mod: {
      targetEnabled: (card, _player, target) => {
        if (target.getCards("h").length === 0 && (card.name === "sha" || card.name === "juedou")) {
          return false;
        }
        return true;
      },
    },
  },
  {
    id: "longdan",
    name: "龙胆",
    description: "你可以将【杀】当【闪】、【闪】当【杀】使用或打出。",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card, player) => player.getCards("h").includes(card) && card.name === "shan",
  },
  {
    id: "longdan_shan",
    name: "龙胆",
    enable: ["chooseToUse", "chooseToRespond"],
    viewAs: { name: "shan" },
    selectCard: [1, 1],
    filterCard: (card, player) => player.getCards("h").includes(card) && card.name === "sha",
  },
  {
    id: "mashu",
    name: "马术",
    description: "锁定技，你计算与其他角色的距离-1。",
    forced: true,
    mod: {
      globalFrom: (_from, _to, current) => current - 1,
    },
  },
  {
    id: "tieji",
    name: "铁骑",
    description: "当你使用【杀】指定目标后，你可以进行判定：若结果为红色，其不能使用【闪】响应此【杀】。",
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      const res = await match.judge(player, "tieji", (c) => isRedSuit(c.suit));
      if (res.success) {
        event.unrespondable = true;
        match.log(`${player.nickname} 的【铁骑】判定为红色，目标不能使用【闪】！`);
      }
    },
  },
  {
    id: "jizhi",
    name: "集智",
    description: "当你使用普通锦囊牌时，你可以摸一张牌。",
    trigger: { player: "useCard" },
    filter: (_match, event) => {
      const card = event.card as CardEntity | undefined;
      return Boolean(card && card.type === "trick");
    },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "qicai",
    name: "奇才",
    description: "锁定技，你使用锦囊牌无距离限制。",
    forced: true,
    mod: {
      targetInRange: (card) => card.type === "trick" || card.type === "delay",
    },
  },

  // ==================== WU ====================
  {
    id: "zhiheng",
    name: "制衡",
    description: "出牌阶段限一次，你可以弃置任意张牌，然后摸等量的牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
      const all = player.getCards("he");
      const chosen = await match.askChooseCard(
        player,
        all,
        [1, all.length],
        "【制衡】选择要弃置并重摸的牌",
        false
      );
      if (chosen.length === 0) return;
      match.incrementSkillUsage(player, "zhiheng");
      await match.discard(player, chosen);
      await match.draw(player, chosen.length);
    },
  },
  {
    id: "jiuyuan",
    name: "救援",
    zhuSkill: true,
    forced: true,
    description: "主公技，锁定技，其他吴势力角色对你使用【桃】时，回复量+1。",
    trigger: { target: "recoverBefore" },
    filter: (_match, event, player) => {
      const src = event.source;
      return Boolean(src && src !== player && src.group === "wu" && player.identity === "zhu");
    },
    content: (_match, event) => {
      event.num = Number(event.num ?? 1) + 1;
    },
  },
  {
    id: "qixi",
    name: "奇袭",
    description: "出牌阶段，你可以将一张黑色牌当【过河拆桥】使用。",
    enable: ["phaseUse"],
    viewAs: { name: "guohe" },
    selectCard: [1, 1],
    filterCard: (card) => isBlackSuit(card.suit),
  },
  {
    id: "keji",
    name: "克己",
    description: "若你未于出牌阶段内使用或打出过【杀】，你可以跳过弃牌阶段。",
    trigger: { player: "phaseDiscardBefore" },
    filter: (match, _event, player) => !match.getTurnFlag<boolean>(player, "usedShaInPhaseUse"),
    content: (_match, event) => {
      event.cancel();
    },
  },
  {
    id: "kurou",
    name: "苦肉",
    description: "出牌阶段，你可以失去1点体力，然后摸两张牌。",
    enable: ["phaseUse"],
    usable: 3,
    canActivate: (_match, player) => player.hp > 0,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "kurou");
      await match.loseHp(player, 1);
      if (player.alive) {
        await match.draw(player, 2);
      }
    },
  },
  {
    id: "yingzi",
    name: "英姿",
    description: "摸牌阶段，你可以多摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
  },
  {
    id: "fanjian",
    name: "反间",
    description: "出牌阶段限一次，你可以令一名其他角色选择一种花色，然后获得你的一张手牌；若花色不同，你对其造成1点伤害。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(
        player,
        others,
        [1, 1],
        "【反间】选择一名其他角色",
        false
      );
      if (targets.length === 0) return;
      match.incrementSkillUsage(player, "fanjian");
      const target = targets[0]!;
      const guess = await match.askChooseControl(
        target,
        ["spade", "heart", "club", "diamond"],
        `【反间】${player.nickname} 对你发动反间，请猜测手牌花色`,
        true
      );
      const hand = player.getCards("h");
      if (hand.length === 0) return;
      const card = hand[Math.floor(Math.random() * hand.length)]!;
      await match.gain(target, [card], player);
      if (guess !== card.suit) {
        await match.damage(target, 1, player);
      }
    },
  },
  {
    id: "guose",
    name: "国色",
    description: "出牌阶段，你可以将一张方块牌当【乐不思蜀】使用。",
    enable: ["phaseUse"],
    viewAs: { name: "lebu" },
    selectCard: [1, 1],
    filterCard: (card) => card.suit === "diamond",
  },
  {
    id: "liuli",
    name: "流离",
    description: "当你成为【杀】的目标时，你可以弃置一张牌并将此【杀】转移给攻击范围内另一名角色。",
    trigger: { target: "shaTarget" },
    filter: (match, event, player) => {
      const src = event.player;
      return (
        player.getCards("he").length > 0 &&
        match.alivePlayers.some((p) => p !== player && p !== src && match.inRange(player, p))
      );
    },
    content: async (match, event, player) => {
      const src = event.player;
      const candidates = match.alivePlayers.filter(
        (p) => p !== player && p !== src && match.inRange(player, p)
      );
      const cards = await match.askChooseCard(
        player,
        player.getCards("he"),
        [1, 1],
        "【流离】弃置一张牌以转移此【杀】",
        false
      );
      if (cards.length !== 1) return;
      const targets = await match.askChooseTarget(
        player,
        candidates,
        [1, 1],
        "【流离】选择攻击范围内另一名角色成为【杀】的新目标",
        true
      );
      if (targets.length === 1) {
        await match.discard(player, cards);
        event.redirectTarget = targets[0]!;
        match.log(`${player.nickname} 发动【流离】，将【杀】转移给 ${targets[0]!.nickname}`);
      }
    },
  },
  {
    id: "qianxun",
    name: "谦逊",
    description: "锁定技，你不能成为【顺手牵羊】和【乐不思蜀】的目标。",
    forced: true,
    mod: {
      targetEnabled: (card) => card.name !== "shunshou" && card.name !== "lebu",
    },
  },
  {
    id: "lianying",
    name: "连营",
    description: "当你失去最后的手牌后，你可以摸一张牌。",
    trigger: { player: "loseHandAfter" },
    filter: (_match, _event, player) => player.alive && player.getCards("h").length === 0,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "xiaoji",
    name: "枭姬",
    description: "当你失去装备区里的一张牌后，你可以摸两张牌。",
    trigger: { player: "loseEquipAfter" },
    filter: (_match, _event, player) => player.alive,
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },
  {
    id: "jieyin",
    name: "结姻",
    description: "出牌阶段限一次，你可以弃置两张手牌并选择一名已受伤的男性角色，你与其各回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length >= 2 &&
      match.alivePlayers.some((p) => p !== player && p.sex === "male" && p.hp < p.maxHp),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.sex === "male" && p.hp < p.maxHp);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【结姻】选择一名已受伤的男性角色", false);
      if (targets.length !== 1) return;
      const cards = await match.askChooseCard(player, player.getCards("h"), [2, 2], "【结姻】弃置两张手牌", false);
      if (cards.length !== 2) return;
      match.incrementSkillUsage(player, "jieyin");
      await match.discard(player, cards);
      await match.recover(player, 1, player);
      await match.recover(targets[0]!, 1, player);
    },
  },
  {
    id: "qingnang",
    name: "青囊",
    description: "出牌阶段限一次，你可以弃置一张手牌并令一名已受伤的角色回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.some((p) => p.hp < p.maxHp),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p.hp < p.maxHp);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【青囊】选择一名已受伤的角色回复1点体力", false);
      if (targets.length !== 1) return;
      const cards = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【青囊】弃置一张手牌", false);
      if (cards.length !== 1) return;
      match.incrementSkillUsage(player, "qingnang");
      await match.discard(player, cards);
      await match.recover(targets[0]!, 1, player);
    },
  },
  {
    id: "jijiu",
    name: "急救",
    description: "你的回合外，你可以将一张红色牌当【桃】使用。",
    enable: ["chooseToUse", "chooseToRespond"],
    viewAs: { name: "tao" },
    selectCard: [1, 1],
    filterCard: (card) => isRedSuit(card.suit),
    filter: (match, _event, player) => match.currentPlayer !== player,
  },
  {
    id: "wushuang",
    name: "无双",
    description: "锁定技，你使用【杀】需两张【闪】抵消；你使用【决斗】对方每次需打出两张【杀】。",
    forced: true,
    trigger: { player: "shaBegin" },
    content: (_match, event) => {
      event.extraShanRequired = Number(event.extraShanRequired ?? 0) + 1;
    },
  },
  {
    id: "lijian",
    name: "离间",
    description: "出牌阶段限一次，你可以弃置一张牌并选择两名男性角色，视为其中一名对另一名使用【决斗】。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("he").length > 0 &&
      match.alivePlayers.filter((p) => p !== player && p.sex === "male").length >= 2,
    activate: async (match, player) => {
      const males = match.alivePlayers.filter((p) => p !== player && p.sex === "male");
      const targets = await match.askChooseTarget(player, males, [2, 2], "【离间】选择两名男性角色进行决斗", false);
      if (targets.length !== 2) return;
      const cards = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【离间】弃置一张牌", false);
      if (cards.length !== 1) return;
      match.incrementSkillUsage(player, "lijian");
      await match.discard(player, cards);
      const virtualJuedou = new CardEntity({
        cardId: `virtual_lijian_${Date.now()}`,
        name: "juedou",
        suit: "none",
        number: 0,
        type: "trick",
      });
      await match.useCard(targets[0]!, virtualJuedou, [targets[1]!], { rawCards: [], skill: "lijian" });
    },
  },
  {
    id: "biyue",
    name: "闭月",
    description: "结束阶段，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
];
