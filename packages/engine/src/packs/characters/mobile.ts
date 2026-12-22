import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 手杀/移动版热门包 (20 generals from Noname v1.11.7 mobile/sp2) */
export const MOBILE_CHARACTERS: CharacterDefinition[] = [
  { id: "xuyou", zhName: "许攸", sex: "male", group: "qun", hp: 3, skills: ["chenglve", "shicai"] },
  { id: "luotong", zhName: "骆统", sex: "male", group: "wu", hp: 4, skills: ["qinzheng"] },
  { id: "liuzan", zhName: "留赞", sex: "male", group: "wu", hp: 4, skills: ["fenyin"] },
  { id: "zhangxiu", zhName: "张绣", sex: "male", group: "qun", hp: 4, isZhugong: true, skills: ["xiongluan", "congjian"] },
  { id: "caochun", zhName: "曹纯", sex: "male", group: "wei", hp: 4, skills: ["shanjia"] },
  { id: "caoying", zhName: "曹婴", sex: "female", group: "wei", hp: 4, skills: ["lingren", "fujian"] },
  { id: "baosanniang", zhName: "鲍三娘", sex: "female", group: "shu", hp: 4, maxHp: 4, skills: ["wuniang", "xushen", "zhennan"] },
  { id: "lukang", zhName: "陆抗", sex: "male", group: "wu", hp: 4, skills: ["qianjie", "jueyan"] },
  { id: "simahui", zhName: "司马徽", sex: "male", group: "qun", hp: 3, skills: ["jianjie", "chenghao"] },
  { id: "guozhao", zhName: "郭照", sex: "female", group: "wei", hp: 3, skills: ["pianchong", "zunwei"] },
  { id: "sunru", zhName: "孙茹", sex: "female", group: "wu", hp: 3, skills: ["yingjian", "shixin"] },
  { id: "wanglang", zhName: "王朗", sex: "male", group: "wei", hp: 3, skills: ["gushe", "jici"] },
  { id: "liuyan", zhName: "刘焉", sex: "male", group: "qun", hp: 3, skills: ["tushe", "limu"] },
  { id: "nanhualaoxian", zhName: "南华老仙", sex: "male", group: "qun", hp: 3, skills: ["yuhua", "qiwu"] },
  { id: "wenyang", zhName: "文鸯", sex: "male", group: "wei", hp: 5, maxHp: 5, skills: ["quedi", "chuifeng"] },
  { id: "zhugedan", zhName: "诸葛诞", sex: "male", group: "wei", hp: 4, skills: ["gongao", "juyi"] },
  { id: "zhangrang", zhName: "张让", sex: "male", group: "qun", hp: 3, skills: ["taoluan"] },
  { id: "jiling", zhName: "纪灵", sex: "male", group: "qun", hp: 4, skills: ["shuangren"] },
  { id: "sunhao", zhName: "孙皓", sex: "male", group: "wu", hp: 5, skills: ["canshi", "chouhai", "guiming"], isZhugong: true },
  { id: "shixie", zhName: "士燮", sex: "male", group: "qun", hp: 3, skills: ["biluan", "lixia"] },
];

export const MOBILE_SKILLS: SkillDefinition[] = [
  // 许攸
  {
    id: "chenglve",
    name: "成略",
    description: "转换技，出牌阶段限一次：阳，你摸一张牌并弃置两张手牌；阴，你摸两张牌并弃置一张手牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("h").length >= 1,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "chenglve");
      const isYin = player.countMark("chenglve_yin") > 0;
      if (!isYin) {
        player.addMark("chenglve_yin", 1);
        await match.draw(player, 1);
        const drop = player.getCards("h").slice(0, Math.min(2, player.getCards("h").length));
        if (drop.length > 0) await match.discard(player, drop);
      } else {
        player.removeMark("chenglve_yin", 1);
        await match.draw(player, 2);
        const drop = player.getCards("h").slice(0, 1);
        if (drop.length > 0) await match.discard(player, drop);
      }
    },
  },
  {
    id: "shicai",
    name: "恃才",
    description: "当你每回合首次使用一种类别的牌时，你摸一张牌。",
    trigger: { player: "useCard" },
    filter: (match, event, player) => {
      const c = event.card as CardEntity | undefined;
      if (!c) return false;
      const key = `shicai_${c.type ?? "basic"}`;
      if (match.getTurnFlag<boolean>(player, key)) return false;
      match.setTurnFlag(player, key, true);
      return true;
    },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 骆统
  {
    id: "qinzheng",
    name: "勤政",
    description: "锁定技，你每使用或打出3张牌（标记「勤政」），便摸一张牌。",
    forced: true,
    trigger: { player: "useCard" },
    content: async (match, _event, player) => {
      player.addMark("qinzheng", 1);
      if (player.countMark("qinzheng") % 3 === 0) {
        await match.draw(player, 1);
        match.log(`${player.nickname} 的【勤政】达成 3 的倍数，摸 1 张牌！`);
      }
    },
  },

  // 留赞
  {
    id: "fenyin",
    name: "奋音",
    description: "你的出牌阶段内，当你使用的牌与上一张使用的牌颜色不同时，你摸一张牌。",
    trigger: { player: "useCard" },
    filter: (match, event, player) => {
      if (match.currentPlayer !== player) return false;
      const c = event.card as CardEntity | undefined;
      if (!c || c.suit === "none") return false;
      const color = isRedSuit(c.suit) ? "red" : "black";
      const prev = match.getTurnFlag<string>(player, "fenyinColor");
      match.setTurnFlag(player, "fenyinColor", color);
      return Boolean(prev && prev !== color);
    },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 张绣
  {
    id: "xiongluan",
    name: "雄乱",
    description: "限定技，出牌阶段，你可以废除判定区和装备区，令一名角色本回合不能使用牌且你对其使用【杀】无距离与次数限制。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => !player.usedLimitedSkills.has("xiongluan") && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【雄乱】限定技：选择一名目标", false);
      if (targets.length !== 1) return;
      player.usedLimitedSkills.add("xiongluan");
      match.incrementSkillUsage(player, "xiongluan");
      match.setTurnFlag(player, "xiongluanActive", true);
      await match.draw(player, 2);
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "xiongluanActive") ? 999 : current,
    },
  },
  {
    id: "congjian",
    name: "从谏",
    description: "当你成为锦囊牌目标时，你可以摸一张牌。",
    trigger: { target: "damageBefore" },
    filter: (_match, event) => (event.card as CardEntity | undefined)?.type === "trick",
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 曹纯
  {
    id: "shanjia",
    name: "缮甲",
    description: "出牌阶段开始时，你可以摸三张牌并弃置两张牌，积累「缮甲」标记，标记>=2时出杀次数+1。",
    trigger: { player: "phaseUseBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 3);
      const drop = player.getCards("h").slice(0, Math.min(2, player.getCards("h").length));
      if (drop.length > 0) await match.discard(player, drop);
      player.addMark("shanjia", 1);
    },
    mod: {
      cardUsable: (cardName, player, current) =>
        cardName === "sha" && player.countMark("shanjia") >= 2 ? current + 1 : current,
    },
  },

  // 曹婴
  {
    id: "lingren",
    name: "凌人",
    description: "出牌阶段限一次，当你使用【杀】指定目标后，你可以令此【杀】伤害+1或摸两张牌。",
    trigger: { player: "shaBegin" },
    filter: (match, _event, player) => match.getSkillUsage(player, "lingren") < 1,
    content: async (match, _event, player) => {
      match.incrementSkillUsage(player, "lingren");
      await match.draw(player, 1);
    },
  },
  {
    id: "fujian",
    name: "伏间",
    description: "结束阶段，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 鲍三娘
  {
    id: "wuniang",
    name: "武娘",
    description: "当你使用或打出【杀】时，你可以获得一名其他角色的一张牌。",
    trigger: { player: "shaBegin" },
    filter: (_match, event, player) => Boolean(event.target && event.target !== player && event.target.getCards("he").length > 0),
    content: async (match, event, player) => {
      const t = event.target!;
      await match.gain(player, [t.getCards("he")[0]!], t);
    },
  },
  {
    id: "xushen",
    name: "许身",
    description: "限定技，当你濒死时，你回复1点体力并摸两张牌。",
    trigger: { player: "dyingBefore" },
    filter: (_match, _event, player) => !player.usedLimitedSkills.has("xushen"),
    content: async (match, _event, player) => {
      player.usedLimitedSkills.add("xushen");
      await match.recover(player, 1, player);
      await match.draw(player, 2);
    },
  },
  {
    id: "zhennan",
    name: "镇南",
    description: "当你使用普通锦囊牌时，你可以对一名其他角色造成1点伤害（每回合限一次）。",
    trigger: { player: "useCard" },
    filter: (match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.type === "trick" && match.getSkillUsage(player, "zhennan") < 1 && match.alivePlayers.length > 1);
    },
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【镇南】对一名目标造成1点伤害", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "zhennan");
      await match.damage(targets[0]!, 1, player);
    },
  },

  // 陆抗
  {
    id: "qianjie",
    name: "谦节",
    description: "锁定技，你不能被横置，不能成为延时锦囊牌的目标。",
    forced: true,
    mod: {
      targetEnabled: (card) => card.type !== "delay" && card.name !== "tiesuo",
    },
  },
  {
    id: "jueyan",
    name: "决堰",
    description: "出牌阶段限一次，你可以摸两张牌且本回合出杀次数+1。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.hp >= 2,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "jueyan");
      match.setTurnFlag(player, "jueyanActive", true);
      await match.draw(player, 2);
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "jueyanActive") ? current + 1 : current,
    },
  },

  // 司马徽
  {
    id: "jianjie",
    name: "荐杰",
    description: "出牌阶段限一次，你可以令一名角色摸一张牌并获得「龙印」标记。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => match.alivePlayers.length > 1,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "jianjie");
      player.addMark("longyin", 1);
      await match.draw(player, 1);
    },
  },
  {
    id: "chenghao",
    name: "称好",
    description: "当你受到属性伤害后，你可以摸两张牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event) => Boolean(event.nature),
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },

  // 郭照
  {
    id: "pianchong",
    name: "偏宠",
    description: "摸牌阶段，你额外摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
  },
  {
    id: "zunwei",
    name: "尊位",
    description: "出牌阶段限一次，若你的体力值为全场最少之一，你可以回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.hp < player.maxHp && match.alivePlayers.every((p) => p.hp >= player.hp),
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "zunwei");
      await match.recover(player, 1, player);
    },
  },

  // 孙茹
  {
    id: "yingjian",
    name: "影箭",
    description: "准备阶段，你可以视为对一名其他角色使用一张无距离限制的【杀】。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (match, _event, player) => match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【影箭】视为对一名角色使用【杀】", false);
      if (targets.length !== 1) return;
      const vSha = new CardEntity({ cardId: `v_yj_${Date.now()}`, name: "sha", suit: "none", number: 0, type: "basic" });
      await match.useCard(player, vSha, targets, { rawCards: [], ignoreUsableLimit: true });
    },
  },
  {
    id: "shixin",
    name: "释衅",
    description: "锁定技，你防止火焰伤害。",
    forced: true,
    trigger: { target: "damageBefore" },
    filter: (_match, event) => event.nature === "fire",
    content: (_match, event) => {
      event.cancel();
    },
  },

  // 王朗
  {
    id: "gushe",
    name: "鼓舌",
    description: "出牌阶段限一次，你可以与一名其他角色拼点，赢则令其弃置两张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【鼓舌】选择拼点目标", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "gushe");
      const myC = player.getCards("h")[0]!;
      const tC = targets[0]!.getCards("h")[0]!;
      await match.discard(player, [myC]);
      await match.discard(targets[0]!, [tC]);
      if (myC.number > tC.number) {
        const drop = targets[0]!.getCards("he").slice(0, 2);
        if (drop.length > 0) await match.discard(targets[0]!, drop);
      }
    },
  },
  {
    id: "jici",
    name: "激词",
    description: "当你受到伤害后，你可以摸一张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 刘焉
  {
    id: "tushe",
    name: "图射",
    description: "当你使用非装备牌指定目标后，若你没有基本牌，你可以摸两张牌（每回合限一次）。",
    trigger: { player: "useCard" },
    filter: (match, _event, player) =>
      !player.getCards("h").some((c) => c.type === "basic") && match.getSkillUsage(player, "tushe") < 1,
    content: async (match, _event, player) => {
      match.incrementSkillUsage(player, "tushe");
      await match.draw(player, 2);
    },
  },
  {
    id: "limu",
    name: "立牧",
    description: "出牌阶段限一次，你可以将一张方块牌当【乐不思蜀】置于自己判定区并回复1点体力，且本回合出杀无次数限制。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) =>
      player.hp < player.maxHp &&
      player.getCards("he").some((c) => c.suit === "diamond") &&
      !player.getCards("j").some((j) => j.name === "lebu"),
    activate: async (match, player) => {
      const dia = player.getCards("he").find((c) => c.suit === "diamond");
      if (!dia) return;
      match.incrementSkillUsage(player, "limu");
      await match.discard(player, [dia]);
      await match.recover(player, 1, player);
      match.setTurnFlag(player, "limuActive", true);
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "limuActive") ? 999 : current,
    },
  },

  // 南华老仙
  {
    id: "yuhua",
    name: "羽化",
    description: "锁定技，你的非基本牌不计入手牌上限（简化为手牌上限+2）。",
    forced: true,
    mod: {
      maxHandcard: (_player, current) => current + 2,
    },
  },
  {
    id: "qiwu",
    name: "齐物",
    description: "准备阶段，你可以摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 文鸯
  {
    id: "quedi",
    name: "却敌",
    description: "当你使用【杀】指定目标后，你可以令此【杀】伤害+1并获得目标一张牌（每回合限一次）。",
    trigger: { source: "damageBefore" },
    filter: (match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c?.name === "sha" && match.getSkillUsage(player, "quedi") < 1);
    },
    content: (match, event, player) => {
      match.incrementSkillUsage(player, "quedi");
      event.num = Number(event.num ?? 1) + 1;
    },
  },
  {
    id: "chuifeng",
    name: "椎锋",
    description: "出牌阶段限一次，若体力>=2，你可以失去1点体力视为对一名角色使用【决斗】。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => player.hp >= 2 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【椎锋】选择决斗目标", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "chuifeng");
      await match.loseHp(player, 1);
      if (player.alive && targets[0]!.alive) {
        const vJd = new CardEntity({ cardId: `v_cf_${Date.now()}`, name: "juedou", suit: "none", number: 0, type: "trick" });
        await match.useCard(player, vJd, targets, { rawCards: [] });
      }
    },
  },

  // 诸葛诞
  {
    id: "gongao",
    name: "功獒",
    description: "锁定技，当其他角色死亡后，你加1点体力上限并回复1点体力。",
    forced: true,
    trigger: { global: "dieCleanup" },
    filter: (_match, event, player) => event.target !== player && player.alive,
    content: async (match, _event, player) => {
      await match.changeMaxHp(player,1);
      await match.recover(player, 1, player);
    },
  },
  {
    id: "juyi",
    name: "举义",
    description: "觉醒技，准备阶段若体力上限大于存活人数，你摸等同体力上限的牌并获得【崩坏】和【威重】。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (match, _event, player) => !player.awakenedSkills.has("juyi") && player.maxHp > match.alivePlayers.length,
    content: async (match, _event, player) => {
      player.awakenedSkills.add("juyi");
      await match.draw(player, player.maxHp);
      for (const skill of ["benghuai","weizhong"]) if (!player.skills.includes(skill)) player.skills.push(skill);
    },
  },
  {
    id: "weizhong",
    name: "威重",
    description: "锁定技，当你增减体力上限后，若你的手牌数为全场最少，摸两张牌，否则摸一张。",
    forced: true,
    trigger: { player: "maxHpAfter" },
    content: async (match, _event, player) => {
      const hand = player.getCards("h").length;
      await match.draw(player, match.alivePlayers.every(p=>p.getCards("h").length>=hand) ? 2 : 1);
    },
  },

  // 张让
  {
    id: "taoluan",
    name: "滔乱",
    description: "出牌阶段限一次，你可以将一张牌当【无中生有】使用（摸两张牌）。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("he").length > 0,
    activate: async (match, player) => {
      const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【滔乱】弃置一张牌摸两张牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "taoluan");
      await match.discard(player, drop);
      await match.draw(player, 2);
    },
  },

  // 纪灵
  {
    id: "shuangren",
    name: "双刃",
    description: "出牌阶段开始时，你可以与一名其他角色拼点，赢则视为对其使用一张【杀】。",
    trigger: { player: "phaseUseBegin" },
    filter: (match, _event, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【双刃】选择拼点目标", false);
      if (targets.length !== 1) return;
      const myC = player.getCards("h")[0]!;
      const tC = targets[0]!.getCards("h")[0]!;
      await match.discard(player, [myC]);
      await match.discard(targets[0]!, [tC]);
      if (myC.number > tC.number && targets[0]!.alive) {
        const vSha = new CardEntity({ cardId: `v_sr_${Date.now()}`, name: "sha", suit: "none", number: 0, type: "basic" });
        await match.useCard(player, vSha, targets, { rawCards: [], ignoreUsableLimit: true });
      }
    },
  },

  // 孙皓
  {
    id: "canshi",
    name: "残蚀",
    description: "摸牌阶段，你可以多摸场上已受伤角色数张牌（至多+2）。",
    trigger: { player: "phaseDrawBegin" },
    content: (match, event) => {
      const injured = match.alivePlayers.filter((p) => p.hp < p.maxHp).length;
      event.num = Number(event.num ?? 2) + Math.min(2, injured);
    },
  },
  {
    id: "chouhai",
    name: "仇海",
    description: "锁定技，当你没有手牌时，你受到的伤害+1。",
    forced: true,
    trigger: { target: "damageBefore" },
    filter: (_match, _event, player) => player.getCards("h").length === 0,
    content: (_match, event) => {
      event.num = Number(event.num ?? 1) + 1;
    },
  },
  {
    id: "guiming",
    name: "归命",
    zhuSkill: true,
    description: "主公技，锁定技，吴势力其他角色在你的【残蚀】中均视为已受伤。",
    forced: true,
    mod: { maxHandcard: (_player, current) => current + 1 },
  },

  // 士燮
  {
    id: "biluan",
    name: "避乱",
    description: "结束阶段，你可以弃置一张牌获得1枚「避乱」标记，其他角色计算与你的距离+X。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length > 1 && player.countMark("biluan") < 3,
    content: async (match, _event, player) => {
      await match.discard(player, [player.getCards("h")[0]!]);
      player.addMark("biluan", 1);
    },
    mod: {
      globalTo: (_from, to, current) => current + to.countMark("biluan"),
    },
  },
  {
    id: "lixia",
    name: "礼下",
    description: "锁定技，其他角色结束阶段若你不在其攻击范围内，你摸一张牌（简化为准备阶段若手牌<=2摸1张）。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => player.getCards("h").length <= 2,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
];
