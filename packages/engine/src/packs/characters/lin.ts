import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 林包 (8 generals) */
export const LIN_CHARACTERS: CharacterDefinition[] = [
  { id: "xuhuang", zhName: "徐晃", sex: "male", group: "wei", hp: 4, skills: ["duanliang"] },
  { id: "caopi", zhName: "曹丕", sex: "male", group: "wei", hp: 3, skills: ["xingshang", "fangzhu", "songwei"], isZhugong: true },
  { id: "menghuo", zhName: "孟获", sex: "male", group: "shu", hp: 4, isZhugong: true, skills: ["huoshou", "zaiqi"] },
  { id: "zhurong", zhName: "祝融", sex: "female", group: "shu", hp: 4, skills: ["juxiang", "lieren"] },
  { id: "sunjian", zhName: "孙坚", sex: "male", group: "wu", hp: 4, skills: ["yinghun"] },
  { id: "lusu", zhName: "鲁肃", sex: "male", group: "wu", hp: 3, skills: ["haoshi", "dimeng"] },
  { id: "dongzhuo", zhName: "董卓", sex: "male", group: "qun", hp: 8, isZhugong: true, skills: ["jiuchi", "roulin", "benghuai"] },
  { id: "jiaxu", zhName: "贾诩", sex: "male", group: "qun", hp: 3, skills: ["wansha", "luanwu", "weimu"] },
];

export const LIN_SKILLS: SkillDefinition[] = [
  {
    id: "duanliang",
    name: "断粮",
    description: "出牌阶段，你可以将一张黑色基本牌或装备牌当【兵粮寸断】使用，且距离为2。",
    enable: ["phaseUse"],
    viewAs: { name: "bingliang" },
    selectCard: [1, 1],
    filterCard: (card) => isBlackSuit(card.suit) && (card.type === "basic" || card.type === "equip"),
    mod: {
      targetInRange: (card, player, target, match) =>
        card.name === "bingliang" && match.getDistance(player, target) <= 2,
    },
  },
  {
    id: "xingshang",
    name: "行殇",
    description: "当其他角色死亡时，你可以获得其所有手牌及装备。",
    trigger: { global: "dieCleanup" },
    filter: (_match, event, player) =>
      Boolean(event.target && event.target !== player && event.target.getCards("he").length > 0),
    content: async (match, event, player) => {
      const dead = event.target!;
      const cards = dead.getCards("he");
      if (cards.length > 0) {
        await match.gain(player, cards, dead);
        match.log(`${player.nickname} 发动【行殇】获得了 ${dead.nickname} 的所有牌`);
      }
    },
  },
  {
    id: "fangzhu",
    name: "放逐",
    description: "当你受到伤害后，你可以令一名其他角色翻面并摸X张牌（X为你已损失体力值）。",
    trigger: { target: "damageAfter" },
    filter: (match, _event, player) => match.alivePlayers.length > 1 && player.alive,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【放逐】选择一名其他角色翻面并摸牌", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      match.turnOver(t);
      const lost = Math.max(0, player.maxHp - player.hp);
      if (lost > 0) await match.draw(t, lost);
    },
  },
  {
    id: "songwei",
    name: "颂威",
    zhuSkill: true,
    description: "主公技，其他魏势力角色判定为黑色时，其可令你摸一张牌。",
    trigger: { global: "judgeAfter" },
    direct: true,
    filter: (_match, event, player) => event.player !== player && event.player?.group === "wei" &&
      (event.judgeSuit === "spade" || event.judgeSuit === "club"),
    content: async (match, event, player) => {
      if (event.player && await match.askBool(event.player, `【颂威】是否让主公 ${player.nickname} 摸一张牌？`)) {
        match.emitSkillTrigger(player,"songwei",[event.player]);
        await match.draw(player,1);
      }
    },
  },
  {
    id: "huoshou",
    name: "祸首",
    description: "锁定技，【南蛮入侵】对你无效。",
    forced: true,
    mod: {
      targetEnabled: (card) => card.name !== "nanman",
    },
  },
  {
    id: "zaiqi",
    name: "再起",
    description: "摸牌阶段，若你已受伤，可以改为展示牌堆顶X张牌，每有一张红桃回复1点体力，其余获得。",
    trigger: { player: "phaseDrawBefore" },
    filter: (_match, _event, player) => player.hp < player.maxHp,
    content: async (match, event, player) => {
      event.cancel();
      const lost = player.maxHp - player.hp;
      const cards = match.peekDrawPile(lost);
      const toKeep = [];
      let hearts = 0;
      for (const c of cards) {
        if (c.suit === "heart") {
          hearts++;
          await match.discard(player, [c]);
        } else {
          toKeep.push(c);
        }
      }
      if (hearts > 0) await match.recover(player, hearts, player);
      if (toKeep.length > 0) await match.gain(player, toKeep, null);
    },
  },
  {
    id: "juxiang",
    name: "巨象",
    description: "锁定技，【南蛮入侵】对你无效。",
    forced: true,
    mod: {
      targetEnabled: (card) => card.name !== "nanman",
    },
  },
  {
    id: "lieren",
    name: "烈刃",
    description: "当你使用【杀】对目标造成伤害后，可以与其拼点，赢则获得其一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event, player) => {
      const card = event.card as { name?: string } | undefined;
      const t = event.target;
      return Boolean(card?.name === "sha" && t && t.alive && player.getCards("h").length > 0 && t.getCards("h").length > 0);
    },
    content: async (match, event, player) => {
      const t = event.target!;
      const pCard = player.getCards("h")[0]!;
      const tCard = t.getCards("h")[0]!;
      await match.discard(player, [pCard]);
      await match.discard(t, [tCard]);
      if (pCard.number > tCard.number && t.getCards("he").length > 0) {
        const chosen = await match.askChooseCard(player, t.getCards("he"), [1, 1], `【烈刃】获得 ${t.nickname} 的一张牌`, true);
        if (chosen.length > 0) await match.gain(player, chosen, t);
      }
    },
  },
  {
    id: "yinghun",
    name: "英魂",
    description: "准备阶段，若你已受伤，可令一名其他角色摸X张牌弃1张或摸1张弃X张。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (match, _event, player) => player.hp < player.maxHp && match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【英魂】选择一名其他角色", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      const x = Math.max(1, player.maxHp - player.hp);
      await match.draw(t, x);
      const toDrop = await match.askChooseCard(t, t.getCards("he"), [1, 1], "【英魂】请弃置一张牌", true);
      if (toDrop.length > 0) await match.discard(t, toDrop);
    },
  },
  {
    id: "haoshi",
    name: "好施",
    description: "摸牌阶段，你可以多摸两张牌。",
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 2;
    },
  },
  {
    id: "dimeng",
    name: "缔盟",
    description: "出牌阶段限一次，你可以选择两名其他角色并弃置等同于其手牌数差值的牌，交换两人的手牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => match.alivePlayers.length >= 3,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [2, 2], "【缔盟】选择两名其他角色交换手牌", false);
      if (targets.length !== 2) return;
      const [a, b] = targets as [typeof others[0], typeof others[0]];
      const diff = Math.abs(a.getCards("h").length - b.getCards("h").length);
      if (player.getCards("he").length < diff) return;
      match.incrementSkillUsage(player, "dimeng");
      if (diff > 0) {
        const drop = await match.askChooseCard(player, player.getCards("he"), [diff, diff], `【缔盟】弃置 ${diff} 张牌`, true);
        if (drop.length > 0) await match.discard(player, drop);
      }
      const handA = [...a.getCards("h")];
      const handB = [...b.getCards("h")];
      for (const c of handA) b.addHandCard(c);
      for (const c of handB) a.addHandCard(c);
      match.log(`${player.nickname} 发动【缔盟】，交换了 ${a.nickname} 与 ${b.nickname} 的手牌`);
    },
  },
  {
    id: "jiuchi",
    name: "酒池",
    description: "你可以将一张黑桃手牌当【酒】使用。",
    enable: ["phaseUse", "chooseToUse"],
    viewAs: { name: "jiu" },
    selectCard: [1, 1],
    position: "hs",
    filterCard: (card) => card.suit === "spade",
  },
  {
    id: "roulin",
    name: "肉林",
    description: "锁定技，你对女性角色使用的【杀】需两张【闪】抵消。",
    forced: true,
    trigger: { player: "shaBegin" },
    filter: (_match, event) => Boolean(event.target && event.target.sex === "female"),
    content: (_match, event) => {
      event.extraShanRequired = Number(event.extraShanRequired ?? 0) + 1;
    },
  },
  {
    id: "benghuai",
    name: "崩坏",
    description: "锁定技，结束阶段，若你不是体力值最小的角色，你失去1点体力或减1点体力上限。",
    forced: true,
    trigger: { player: "phaseJieshuBegin" },
    filter: (match, _event, player) => match.alivePlayers.some(p => p !== player && p.hp < player.hp),
    content: async (match, _event, player) => {
      const choices = player.maxHp > 1 ? ["失去1点体力","减1点体力上限"] : ["失去1点体力"];
      if (await match.askChooseControl(player, choices, "【崩坏】请选择一项") === choices[1] && choices.length > 1) {
        await match.changeMaxHp(player,-1);
      } else await match.loseHp(player,1);
    },
  },
  {
    id: "wansha",
    name: "完杀",
    description: "锁定技，你的回合内，除你与濒死角色外，其他角色不能使用【桃】。",
    forced: true,
  },
  {
    id: "luanwu",
    name: "乱武",
    description: "限定技，出牌阶段，你可以令所有其他角色选择对距离最近的另一角色使用【杀】或失去1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => !player.marks.luanwu_used,
    activate: async (match, player) => {
      player.marks.luanwu_used = 1;
      match.incrementSkillUsage(player, "luanwu");
      for (const other of match.alivePlayers.filter((p) => p !== player)) {
        if (!other.alive || match.gameOver) continue;
        const living = match.alivePlayers.filter(target => target !== other);
        const shortest = Math.min(...living.map(target => match.getDistance(other, target)));
        const nearest = living.filter(target => match.getDistance(other, target) === shortest);
        if (!await match.askUseSha(other, nearest, "【乱武】对距离最近的一名角色使用【杀】，否则失去1点体力")) {
          await match.loseHp(other, 1);
        }
      }
    },
  },
  {
    id: "weimu",
    name: "帷幕",
    description: "锁定技，你不能成为黑色锦囊牌的目标。",
    forced: true,
    mod: {
      targetEnabled: (card) => {
        if ((card.type === "trick" || card.type === "delay") && isBlackSuit(card.suit)) {
          return false;
        }
        return true;
      },
    },
  },
];
