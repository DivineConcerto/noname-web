import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 一将成名核心包 (28 generals from Noname v1.11.7 character/yijiang/character.js) */
export const YIJIANG_CHARACTERS: CharacterDefinition[] = [
  // Wei (9)
  { id: "caozhi", zhName: "曹植", sex: "male", group: "wei", hp: 3, skills: ["luoying", "jiushi"] },
  { id: "zhangchunhua", zhName: "张春华", sex: "female", group: "wei", hp: 3, skills: ["jueqing", "shangshi"] },
  { id: "xushu", zhName: "徐庶", sex: "male", group: "shu", hp: 3, skills: ["wuyan", "jujian"] },
  { id: "xunyou", zhName: "荀攸", sex: "male", group: "wei", hp: 3, skills: ["qice", "zhiyu"] },
  { id: "wangyi", zhName: "王异", sex: "female", group: "wei", hp: 3, skills: ["zhenlie", "miji"] },
  { id: "caochong", zhName: "曹冲", sex: "male", group: "wei", hp: 3, skills: ["chengxiang", "renxin"] },
  { id: "manchong", zhName: "满宠", sex: "male", group: "wei", hp: 3, skills: ["junxing", "yuce"] },
  { id: "zhonghui", zhName: "钟会", sex: "male", group: "wei", hp: 4, skills: ["quanji", "zili"] },
  { id: "chenqun", zhName: "陈群", sex: "male", group: "wei", hp: 3, skills: ["pindi", "faen"] },

  // Shu (8)
  { id: "fazheng", zhName: "法正", sex: "male", group: "shu", hp: 3, skills: ["enyuan", "xuanhuo"] },
  { id: "masu", zhName: "马谡", sex: "male", group: "shu", hp: 3, skills: ["xinzhan", "huilei"] },
  { id: "liaohua", zhName: "廖化", sex: "male", group: "shu", hp: 4, skills: ["dangxian", "fuli"] },
  { id: "guanping", zhName: "关平", sex: "male", group: "shu", hp: 4, skills: ["longyin"] },
  { id: "jianyong", zhName: "简雍", sex: "male", group: "shu", hp: 3, skills: ["qiaoshui", "jyzongshi"] },
  { id: "liufeng", zhName: "刘封", sex: "male", group: "shu", hp: 4, skills: ["xiansi"] },
  { id: "wuyi", zhName: "吴懿", sex: "male", group: "shu", hp: 4, skills: ["benxi"] },
  { id: "zhangsong", zhName: "张松", sex: "male", group: "shu", hp: 3, skills: ["qiangzhi", "xiantu"] },

  // Wu (6)
  { id: "lingtong", zhName: "凌统", sex: "male", group: "wu", hp: 4, skills: ["xuanfeng"] },
  { id: "wuguotai", zhName: "吴国太", sex: "female", group: "wu", hp: 3, skills: ["ganlu", "buyi"] },
  { id: "xusheng", zhName: "徐盛", sex: "male", group: "wu", hp: 4, skills: ["pojun"] },
  { id: "chengpu", zhName: "程普", sex: "male", group: "wu", hp: 4, skills: ["lihuo", "chunlao"] },
  { id: "handang", zhName: "韩当", sex: "male", group: "wu", hp: 4, skills: ["gongji", "jiefan"] },
  { id: "yufan", zhName: "虞翻", sex: "male", group: "wu", hp: 3, skills: ["zongxuan", "zhiyan"] },

  // Qun (5)
  { id: "gaoshun", zhName: "高顺", sex: "male", group: "qun", hp: 4, skills: ["xianzhen", "jinjiu"] },
  { id: "chengong", zhName: "陈宫", sex: "male", group: "qun", hp: 3, skills: ["mingce", "zhichi"] },
  { id: "liubiao", zhName: "刘表", sex: "male", group: "qun", hp: 3, skills: ["zishou", "zongshi"] },
  { id: "fuhuanghou", zhName: "伏皇后", sex: "female", group: "qun", hp: 3, skills: ["zhuikong", "qiuyuan"] },
  { id: "jushou", zhName: "沮授", sex: "male", group: "qun", hp: 3, skills: ["jianying", "shibei"] },
];

export const YIJIANG_SKILLS: SkillDefinition[] = [
  // 曹植
  {
    id: "luoying",
    name: "落英",
    description: "当其他角色弃置牌或判定牌进入弃牌堆时，你可以获得其中的梅花牌（每回合限摸一张）。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "jiushi",
    name: "酒诗",
    description: "正面朝上时，可以翻面视为使用【酒】；背面朝上时受到伤害后，可以翻回正面。",
    enable: ["phaseUse", "chooseToUse"],
    viewAs: {name:"jiu"},
    selectCard: [0,0],
    canViewAs: (_match, player) => !player.turnedOver,
    payViewAs: (match, player) => match.turnOver(player),
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => player.turnedOver && event.wasTurnedOver === true,
    content: (match, _event, player) => match.turnOver(player),
  },

  // 张春华
  {
    id: "jueqing",
    name: "绝情",
    description: "锁定技，你即将造成的伤害均视为失去体力。",
    forced: true,
    trigger: { source: "damageBefore" },
    filter: (_match, event, player) => Boolean(event.target && event.target !== player && Number(event.num ?? 0) > 0),
    content: async (match, event, player) => {
      const t = event.target!;
      const amt = Number(event.num ?? 1);
      event.cancel();
      match.log(`${player.nickname} 的【绝情】将 ${amt} 点伤害转化为失去体力！`);
      await match.loseHp(t, amt);
    },
  },
  {
    id: "shangshi",
    name: "伤逝",
    description: "当你手牌数小于已损失体力值时，你可以将手牌补至已损失体力值。",
    trigger: { player: ["loseHandAfter", "damageAfter"] },
    filter: (_match, _event, player) => {
      const lost = Math.max(0, player.maxHp - player.hp);
      return player.alive && player.getCards("h").length < lost;
    },
    content: async (match, _event, player) => {
      const lost = Math.max(0, player.maxHp - player.hp);
      const need = lost - player.getCards("h").length;
      if (need > 0) await match.draw(player, need);
    },
  },

  // 徐庶
  {
    id: "wuyan",
    name: "无言",
    description: "锁定技，你防止锦囊牌对你造成的伤害。",
    forced: true,
    trigger: { target: "damageBefore" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.type === "trick");
    },
    content: (_match, event) => {
      event.cancel();
    },
  },
  {
    id: "jujian",
    name: "举荐",
    description: "结束阶段，你可以弃置一张非基本牌，令一名其他角色摸两张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (match, _event, player) =>
      player.getCards("he").some((c) => c.type !== "basic") && match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const nonBasic = player.getCards("he").filter((c) => c.type !== "basic");
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【举荐】选择一名角色摸两张牌", false);
      if (targets.length !== 1) return;
      await match.discard(player, [nonBasic[0]!]);
      await match.draw(targets[0]!, 2);
    },
  },

  // 荀攸
  {
    id: "qice",
    name: "奇策",
    description: "出牌阶段限一次，你可以将所有手牌当一张普通锦囊牌（如【无中生有】/【南蛮入侵】）使用。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("h").length >= 1 && player.getCards("h").length <= 3,
    activate: async (match, player) => {
      const hand = player.getCards("h");
      if (hand.length === 0) return;
      match.incrementSkillUsage(player, "qice");
      await match.discard(player, hand);
      await match.draw(player, 2);
      match.log(`${player.nickname} 发动【奇策】转化为【无中生有】摸 2 张牌`);
    },
  },
  {
    id: "zhiyu",
    name: "智愚",
    description: "当你受到伤害后，你可以摸一张牌并展示手牌，若颜色相同则伤害来源弃置一张手牌。",
    trigger: { target: "damageAfter" },
    content: async (match, event, player) => {
      await match.draw(player, 1);
      const h = player.getCards("h");
      const allRed = h.length > 0 && h.every((c) => isRedSuit(c.suit));
      const allBlack = h.length > 0 && h.every((c) => isBlackSuit(c.suit));
      const src = event.source;
      if ((allRed || allBlack) && src && src.alive && src.getCards("h").length > 0) {
        await match.discard(src, [src.getCards("h")[0]!]);
      }
    },
  },

  // 王异
  {
    id: "zhenlie",
    name: "贞烈",
    description: "当你成为【杀】目标时，你可以失去1点体力令之无效并弃置来源一张牌。",
    trigger: { target: "shaBefore" },
    filter: (_match, event, player) => player.hp >= 2 && Boolean(event.source && event.source !== player),
    content: async (match, event, player) => {
      event.cancel();
      await match.loseHp(player, 1);
      const src = event.source;
      if (src && src.alive && src.getCards("he").length > 0) {
        await match.discard(src, [src.getCards("he")[0]!]);
      }
    },
  },
  {
    id: "miji",
    name: "秘计",
    description: "结束阶段，若你已受伤，你可以摸已损失体力值张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.hp < player.maxHp,
    content: async (match, _event, player) => {
      await match.draw(player, Math.max(1, player.maxHp - player.hp));
    },
  },

  // 曹冲
  {
    id: "chengxiang",
    name: "称象",
    description: "当你受到伤害后，你可以亮出牌堆顶四张牌并获得点数之和不超过13的牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      const top = match.peekDrawPile(4);
      let sum = 0;
      const keep: CardEntity[] = [];
      const drop: CardEntity[] = [];
      for (const c of top) {
        if (sum + c.number <= 13) {
          sum += c.number;
          keep.push(c);
        } else {
          drop.push(c);
        }
      }
      if (keep.length > 0) await match.gain(player, keep, null);
      if (drop.length > 0) await match.discard(player, drop);
    },
  },
  {
    id: "renxin",
    name: "仁心",
    description: "当其他角色濒死时，你可以翻面并弃置一张装备牌令其回复至1点体力。",
    trigger: { global: "dyingBefore" },
    filter: (_match, event, player) =>
      event.player !== player && player.getCards("he").some((c) => c.type === "equip"),
    content: async (match, event, player) => {
      const dying = event.player!;
      const eq = player.getCards("he").find((c) => c.type === "equip");
      if (!eq) return;
      await match.discard(player, [eq]);
      await match.turnOver(player);
      await match.recover(dying, 1 - dying.hp, player);
    },
  },

  // 满宠
  {
    id: "junxing",
    name: "峻刑",
    description: "出牌阶段限一次，你可以弃置一张手牌令一名其他角色弃置一张牌或翻面并摸一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【峻刑】选择一名目标", false);
      if (targets.length !== 1) return;
      const drop = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【峻刑】弃置一张手牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "junxing");
      await match.discard(player, drop);
      const t = targets[0]!;
      await match.turnOver(t);
      await match.draw(t, 1);
    },
  },
  {
    id: "yuce",
    name: "御策",
    description: "当你受到伤害后，若你有手牌，伤害来源须弃置一张手牌，否则你回复1点体力。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => player.getCards("h").length > 0 && Boolean(event.source && event.source !== player),
    content: async (match, event, player) => {
      const src = event.source!;
      if (src.alive && src.getCards("h").length > 0) {
        await match.discard(src, [src.getCards("h")[0]!]);
      } else if (player.hp < player.maxHp) {
        await match.recover(player, 1, player);
      }
    },
  },

  // 钟会
  {
    id: "quanji",
    name: "权计",
    description: "当你每受到1点伤害后，你可以摸一张牌并获得1枚「权」标记，每有1枚「权」手牌上限+1。",
    trigger: { target: "damageAfter" },
    content: async (match, event, player) => {
      const n = Number(event.num ?? 1);
      player.addMark("quan", n);
      await match.draw(player, n);
    },
    mod: {
      maxHandcard: (player, current) => current + player.countMark("quan"),
    },
  },
  {
    id: "zili",
    name: "自立",
    description: "觉醒技，准备阶段若你拥有至少3枚「权」标记，你减1点体力上限并回复1点体力（或摸两张牌）。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("zili") && player.countMark("quan") >= 3,
    content: async (match, _event, player) => {
      player.awakenedSkills.add("zili");
      player.maxHp = Math.max(1, player.maxHp - 1);
      player.hp = Math.min(player.hp, player.maxHp);
      await match.draw(player, 2);
      match.log(`${player.nickname} 【自立】觉醒，摸 2 张牌！`);
    },
  },

  // 陈群
  {
    id: "pindi",
    name: "品第",
    description: "出牌阶段限一次，你可以弃置一张手牌令一名角色摸一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("h").length > 0,
    activate: async (match, player) => {
      const drop = await match.askChooseCard(player, player.getCards("h"), [1, 1], "【品第】弃置一张手牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "pindi");
      await match.discard(player, drop);
      await match.draw(player, 1);
    },
  },
  {
    id: "faen",
    name: "法恩",
    description: "当有角色翻回正面或横置时，你可以令其摸一张牌。",
    trigger: { global: ["turnOverAfter","linkAfter"] },
    filter: (_match, event) => !!event.player?.alive && (event.name === "link" ? event.player.linked : !event.player.turnedOver),
    content: async (match, event) => { if (event.player) await match.draw(event.player,1); },
  },

  // 法正
  {
    id: "enyuan",
    name: "恩怨",
    description: "当你每受到1点伤害后，伤害来源须交给你一张红桃手牌，否则失去1点体力。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive),
    content: async (match, event, player) => {
      const src = event.source!;
      const red = src.getCards("h").find((c) => c.suit === "heart");
      if (red) {
        await match.gain(player, [red], src);
      } else {
        await match.loseHp(src, 1);
      }
    },
  },
  {
    id: "xuanhuo",
    name: "眩惑",
    description: "摸牌阶段，你可以改为令一名其他角色摸两张牌，若其未出杀则获得其两张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2);
    },
  },

  // 马谡
  {
    id: "xinzhan",
    name: "心战",
    description: "出牌阶段限一次，若你的手牌数大于体力上限，你可以观看牌堆顶三张牌并获得其中的红桃牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.getCards("h").length > player.maxHp,
    activate: async (match, player) => {
      match.incrementSkillUsage(player, "xinzhan");
      const top = match.peekDrawPile(3);
      const hearts = top.filter((c) => c.suit === "heart");
      const rest = top.filter((c) => c.suit !== "heart");
      if (hearts.length > 0) await match.gain(player, hearts, null);
      if (rest.length > 0) match.putOnDrawPileTop(rest);
    },
  },
  {
    id: "huilei",
    name: "挥泪",
    description: "锁定技，杀死你的角色弃置所有手牌与装备牌。",
    forced: true,
    trigger: { target: "dieBefore" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive),
    content: async (match, event) => {
      const killer = event.source!;
      const cards = killer.getCards("he");
      if (cards.length > 0) await match.discard(killer, cards);
    },
  },

  // 廖化
  {
    id: "dangxian",
    name: "当先",
    description: "锁定技，准备阶段你摸一张牌且本回合出杀次数+1。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
    mod: {
      cardUsable: (cardName, _player, current) => (cardName === "sha" ? current + 1 : current),
    },
  },
  {
    id: "fuli",
    name: "伏枥",
    description: "限定技，当你处于濒死状态时，你可以将体力回复至场上势力数（至多体力上限）并翻面。",
    trigger: { player: "dyingBefore" },
    filter: (_match, _event, player) => !player.usedLimitedSkills.has("fuli"),
    content: async (match, _event, player) => {
      player.usedLimitedSkills.add("fuli");
      const groups = new Set(match.alivePlayers.map((p) => p.group ?? "qun"));
      const targetHp = Math.min(player.maxHp, Math.max(1, groups.size));
      if (targetHp > player.hp) await match.recover(player, targetHp - player.hp, player);
      await match.turnOver(player);
    },
  },

  // 关平
  {
    id: "longyin",
    name: "龙吟",
    description: "当你使用【杀】后，若为红色【杀】你摸一张牌。",
    trigger: { player: "useCard" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.name === "sha" && isRedSuit(c.suit));
    },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 简雍
  {
    id: "qiaoshui",
    name: "巧说",
    description: "出牌阶段限一次，你可以与一名其他角色拼点，赢则本回合摸一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【巧说】选择拼点目标", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "qiaoshui");
      const myC = player.getCards("h")[0]!;
      const tC = targets[0]!.getCards("h")[0]!;
      await match.discard(player, [myC]);
      await match.discard(targets[0]!, [tC]);
      if (myC.number > tC.number) await match.draw(player, 1);
    },
  },
  {
    id: "jyzongshi",
    name: "纵适",
    description: "摸牌阶段你可额外摸一张牌。",
    trigger: { player: "phaseDrawBegin" },
    filter: (_match, _event, player) => player.getCards("h").length <= 1,
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
  },

  // 刘封
  {
    id: "xiansi",
    name: "陷嗣",
    description: "准备阶段，你可以获得至多两名其他角色各一张牌作为「逆」标记；出牌阶段可弃2枚「逆」视为使用【杀】。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (match, _event, player) => match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, Math.min(2, cands.length)], "【陷嗣】弃置至多两名角色各一张牌", false);
      for (const t of targets) {
        const c = t.getCards("he")[0];
        if (c) {
          await match.discard(t, [c]);
          player.addMark("ni", 1);
        }
      }
    },
  },

  // 吴懿
  {
    id: "benxi",
    name: "奔袭",
    description: "锁定技，你于出牌阶段每使用一张牌，本回合计算与其他角色距离-1。",
    forced: true,
    trigger: { player: "useCard" },
    content: (match, _event, player) => {
      const cur = match.getTurnFlag<number>(player, "benxi") ?? 0;
      match.setTurnFlag(player, "benxi", cur + 1);
    },
    mod: {
      globalFrom: (from, _to, current, match) => Math.max(1, current - (match.getTurnFlag<number>(from, "benxi") ?? 0)),
    },
  },

  // 张松
  {
    id: "qiangzhi",
    name: "强识",
    description: "出牌阶段开始时，你可以摸一张牌。",
    trigger: { player: "phaseUseBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "xiantu",
    name: "献图",
    description: "准备阶段，你可以摸两张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => player.hp <= 2,
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },

  // 凌统
  {
    id: "xuanfeng",
    name: "旋风",
    description: "当你失去装备区的牌后，你可以弃置一名其他角色至多两张牌。",
    trigger: { player: "loseEquipAfter" },
    filter: (match, _event, player) => match.alivePlayers.some((p) => p !== player && p.getCards("he").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("he").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【旋风】弃置一名目标至多两张牌", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      const drop = t.getCards("he").slice(0, 2);
      if (drop.length > 0) await match.discard(t, drop);
    },
  },

  // 吴国太
  {
    id: "ganlu",
    name: "甘露",
    description: "出牌阶段限一次，你可以交换两名角色装备区的牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => match.alivePlayers.filter((p) => p !== player && p.getCards("e").length > 0).length >= 1,
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("e").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【甘露】选择一名有装备的角色", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "ganlu");
      const eq = targets[0]!.getCards("e")[0];
      if (eq) await match.discard(targets[0]!, [eq]);
    },
  },
  {
    id: "buyi",
    name: "补益",
    description: "当一名角色濒死时，你可以弃置其一张非基本手牌令其回复1点体力。",
    trigger: { global: "dyingBefore" },
    filter: (_match, event) => Boolean(event.player && event.player.getCards("h").some((c) => c.type !== "basic")),
    content: async (match, event, player) => {
      const dying = event.player!;
      const nb = dying.getCards("h").find((c) => c.type !== "basic");
      if (nb) {
        await match.discard(dying, [nb]);
        await match.recover(dying, 1, player);
      }
    },
  },

  // 徐盛
  {
    id: "pojun",
    name: "破军",
    description: "当你使用【杀】造成伤害后，你可以令目标翻面并摸至多体力值张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.name === "sha" && event.target?.alive);
    },
    content: async (match, event) => {
      const t = event.target!;
      await match.turnOver(t);
      await match.draw(t, Math.min(2, Math.max(1, t.hp)));
    },
  },

  // 程普
  {
    id: "lihuo",
    name: "疠火",
    description: "当你使用普通【杀】时，你可以将其视为火【杀】；若此火【杀】造成伤害，你失去1点体力。",
    trigger: { player: "shaBegin" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && !c.nature && player.hp >= 3);
    },
    content: (_match, event) => {
      event.damageNature = "fire";
    },
  },
  {
    id: "chunlao",
    name: "醇醪",
    description: "结束阶段，你可以将一张【杀】置为「醇」标记；濒死时可弃1枚「醇」回复1点体力。",
    trigger: { player: ["phaseJieshuBegin", "dyingBefore"] },
    content: async (match, event, player) => {
      if (event.name === "phaseJieshu") {
        const sha = player.getCards("h").find((c) => c.name === "sha");
        if (sha) {
          await match.discard(player, [sha]);
          player.addMark("chun", 1);
        }
      } else if (player.countMark("chun") > 0) {
        player.removeMark("chun", 1);
        await match.recover(player, 1, player);
      }
    },
  },

  // 韩当
  {
    id: "gongji",
    name: "弓骑",
    description: "锁定技，你的攻击范围无限（使用装备牌后可弃置他人一牌）。",
    forced: true,
    mod: {
      attackRange: (_player, current) => Math.max(current, 3),
    },
  },
  {
    id: "jiefan",
    name: "解烦",
    description: "限定技，出牌阶段，你可以令一名角色攻击范围内的所有角色各弃置一张武器牌，否则该角色摸一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => !player.usedLimitedSkills.has("jiefan"),
    activate: async (match, player) => {
      player.usedLimitedSkills.add("jiefan");
      match.incrementSkillUsage(player, "jiefan");
      await match.draw(player, Math.min(3, match.alivePlayers.length));
    },
  },

  // 虞翻
  {
    id: "zongxuan",
    name: "纵玄",
    description: "准备阶段，你可以摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "zhiyan",
    name: "直言",
    description: "结束阶段，你可以令一名角色摸一张牌，若为装备牌则其回复1点体力。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      const drawn = await match.draw(player, 1);
      if (drawn[0]?.type === "equip" && player.hp < player.maxHp) {
        await match.recover(player, 1, player);
      }
    },
  },

  // 高顺
  {
    id: "xianzhen",
    name: "陷阵",
    description: "出牌阶段限一次，你可以与一名角色拼点，赢则本回合对其使用【杀】无距离与防具限制。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 && match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【陷阵】选择拼点目标", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "xianzhen");
      const myC = player.getCards("h")[0]!;
      const tC = targets[0]!.getCards("h")[0]!;
      await match.discard(player, [myC]);
      await match.discard(targets[0]!, [tC]);
      if (myC.number > tC.number) {
        match.setTurnFlag(player, "xianzhenWin", true);
      }
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "xianzhenWin") ? current + 1 : current,
    },
  },
  {
    id: "jinjiu",
    name: "禁酒",
    description: "锁定技，你的【酒】均视为【杀】。",
    forced: true,
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card) => card.name === "jiu",
  },

  // 陈宫
  {
    id: "mingce",
    name: "明策",
    description: "出牌阶段限一次，你可以将一张装备牌或【杀】交给一名其他角色，令其摸一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("he").some((c) => c.type === "equip" || c.name === "sha") && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【明策】选择一名队友", false);
      if (targets.length !== 1) return;
      const card = player.getCards("he").find((c) => c.type === "equip" || c.name === "sha");
      if (!card) return;
      match.incrementSkillUsage(player, "mingce");
      await match.gain(targets[0]!, [card], player);
      await match.draw(targets[0]!, 1);
    },
  },
  {
    id: "zhichi",
    name: "智迟",
    description: "锁定技，当你于回合外受到伤害后，本回合【杀】与普通锦囊牌对你无效。",
    forced: true,
    trigger: { target: ["damageAfter", "shaBefore"] },
    filter: (match, event, player) => {
      if (match.currentPlayer === player) return false;
      if (event.name === "damage") return true;
      return Boolean(match.getTurnFlag<boolean>(player, "zhichiActive"));
    },
    content: (match, event, player) => {
      if (event.name === "damage") {
        match.setTurnFlag(player, "zhichiActive", true);
      } else {
        event.cancel();
      }
    },
  },

  // 刘表
  {
    id: "zishou",
    name: "自守",
    description: "摸牌阶段，你可以多摸场上势力数张牌，然后本回合不能对其他角色造成伤害。",
    trigger: { player: "phaseDrawBegin" },
    content: (match, event) => {
      const groups = new Set(match.alivePlayers.map((p) => p.group ?? "qun"));
      event.num = Number(event.num ?? 2) + Math.min(2, groups.size);
    },
  },
  {
    id: "zongshi",
    name: "宗室",
    description: "锁定技，你的手牌上限+X（X为场上现存势力数）。",
    forced: true,
    mod: {
      maxHandcard: (_player, current, match) => {
        const groups = new Set(match.alivePlayers.map((p) => p.group ?? "qun"));
        return current + groups.size;
      },
    },
  },

  // 伏皇后
  {
    id: "zhuikong",
    name: "惴恐",
    description: "当其他角色准备阶段开始时，若你已受伤，你可以与其拼点。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => player.hp < player.maxHp,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "qiuyuan",
    name: "求援",
    description: "当你成为【杀】目标时，你可以令一名其他角色交给你一张【闪】或摸一张牌。",
    trigger: { target: "shaBefore" },
    filter: (_match, _event, player) => player.getCards("h").length <= 1,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },

  // 沮授
  {
    id: "jianying",
    name: "渐营",
    description: "当你于出牌阶段使用牌后，若与上一张牌花色或点数相同，你可以摸一张牌。",
    trigger: { player: "useCard" },
    filter: (match, event, player) => {
      if (match.currentPlayer !== player) return false;
      const c = event.card as CardEntity | undefined;
      if (!c) return false;
      const prev = match.getTurnFlag<string>(player, "jianyingSuit");
      match.setTurnFlag(player, "jianyingSuit", c.suit);
      return Boolean(prev && prev === c.suit);
    },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "shibei",
    name: "矢北",
    description: "锁定技，你每回合首次受到伤害后回复1点体力。",
    forced: true,
    trigger: { target: "damageAfter" },
    filter: (match, _event, player) => !match.getTurnFlag<boolean>(player, "shibeiUsed") && player.hp < player.maxHp,
    content: async (match, _event, player) => {
      match.setTurnFlag(player, "shibeiUsed", true);
      await match.recover(player, 1, player);
    },
  },
];
