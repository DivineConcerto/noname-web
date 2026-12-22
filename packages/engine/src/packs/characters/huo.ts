import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 火包 (8 generals) */
export const HUO_CHARACTERS: CharacterDefinition[] = [
  { id: "dianwei", zhName: "典韦", sex: "male", group: "wei", hp: 4, skills: ["qiangxi"] },
  { id: "xunyu", zhName: "荀彧", sex: "male", group: "wei", hp: 3, skills: ["quhu", "jieming"] },
  { id: "wolong", zhName: "卧龙诸葛亮", sex: "male", group: "shu", hp: 3, skills: ["bazhen", "huoji", "kanpo"] },
  { id: "pangtong", zhName: "庞统", sex: "male", group: "shu", hp: 3, skills: ["lianhuan", "niepan"] },
  { id: "taishici", zhName: "太史慈", sex: "male", group: "wu", hp: 4, skills: ["tianyi"] },
  { id: "yuanshao", zhName: "袁绍", sex: "male", group: "qun", hp: 4, skills: ["luanji", "xueyi"], isZhugong: true },
  { id: "yanliangwenchou", zhName: "颜良文丑", sex: "male", group: "qun", hp: 4, skills: ["shuangxiong"] },
  { id: "pangde", zhName: "庞德", sex: "male", group: "qun", hp: 4, skills: ["mashu", "mengjin"] },
];

export const HUO_SKILLS: SkillDefinition[] = [
  {
    id: "qiangxi",
    name: "强袭",
    description: "出牌阶段限一次，你可以失去1点体力或弃置一张武器牌，对攻击范围内一名角色造成1点伤害。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      (player.hp >= 2 || player.getCards("he").some((c) => c.subtype === "equip1")) &&
      match.alivePlayers.some((p) => p !== player && match.inRange(player, p)),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && match.inRange(player, p));
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【强袭】选择攻击范围内一名角色造成1点伤害", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "qiangxi");
      const weapons = player.getCards("he").filter((c) => c.subtype === "equip1");
      if (weapons.length > 0) {
        await match.discard(player, [weapons[0]!]);
      } else {
        await match.loseHp(player, 1);
      }
      if (targets[0]!.alive) {
        await match.damage(targets[0]!, 1, player);
      }
    },
  },
  {
    id: "quhu",
    name: "驱虎",
    description: "出牌阶段限一次，你可以与一名体力大于你的角色拼点，若你赢则其对其攻击范围内另一名角色造成1点伤害。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 &&
      match.alivePlayers.some((p) => p !== player && p.hp > player.hp && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.hp > player.hp && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【驱虎】选择一名体力大于你的角色拼点", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "quhu");
      const t = targets[0]!;
      const pCard = player.getCards("h")[0]!;
      const tCard = t.getCards("h")[0]!;
      await match.discard(player, [pCard]);
      await match.discard(t, [tCard]);
      if (pCard.number > tCard.number) {
        const victims = match.alivePlayers.filter((p) => p !== t && match.inRange(t, p));
        if (victims.length > 0) {
          const vPick = await match.askChooseTarget(player, victims, [1, 1], "【驱虎】选择受到伤害的角色", true);
          if (vPick.length === 1) await match.damage(vPick[0]!, 1, t);
        }
      } else {
        await match.damage(player, 1, t);
      }
    },
  },
  {
    id: "jieming",
    name: "节命",
    description: "当你受到1点伤害后，你可以令一名角色将手牌补至其体力上限（至多5张）。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      const targets = await match.askChooseTarget(player, match.alivePlayers, [1, 1], "【节命】选择一名角色补牌至体力上限（至多5）", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      const targetHand = Math.min(5, t.maxHp);
      const diff = targetHand - t.getCards("h").length;
      if (diff > 0) await match.draw(t, diff);
    },
  },
  {
    id: "bazhen",
    name: "八阵",
    description: "锁定技，若你没有装备防具，视为你装备着【八卦阵】。",
    forced: true,
  },
  {
    id: "huoji",
    name: "火计",
    description: "出牌阶段，你可以将一张红色手牌当【火攻】使用。",
    enable: ["phaseUse"],
    viewAs: { name: "huogong" },
    selectCard: [1, 1],
    filterCard: (card, player) => player.getCards("h").includes(card) && isRedSuit(card.suit),
  },
  {
    id: "kanpo",
    name: "看破",
    description: "你可以将一张黑色手牌当【无懈可击】使用。",
    enable: ["chooseToRespond"],
    viewAs: { name: "wuxie" },
    selectCard: [1, 1],
    filterCard: (card, player) => player.getCards("h").includes(card) && isBlackSuit(card.suit),
  },
  {
    id: "lianhuan",
    name: "连环",
    description: "出牌阶段，你可以将一张梅花手牌当【铁索连环】使用或重铸。",
    enable: ["phaseUse"],
    viewAs: { name: "tiesuo" },
    selectCard: [1, 1],
    filterCard: (card, player) => player.getCards("h").includes(card) && card.suit === "club",
  },
  {
    id: "niepan",
    name: "涅槃",
    description: "限定技，当你处于濒死状态时，你可以弃置所有牌、重置并复原武将牌，摸三张牌并将体力回复至3点。",
    trigger: { target: "dyingBefore" },
    filter: (_match, _event, player) => !player.marks.niepan_used,
    content: async (match, _event, player) => {
      player.marks.niepan_used = 1;
      const all = player.getCards("hej");
      if (all.length > 0) await match.discard(player, all);
      player.linked = false;
      player.turnedOver = false;
      await match.draw(player, 3);
      player.hp = Math.min(player.maxHp, 3);
      match.log(`${player.nickname} 发动限定技【涅槃】浴火重生！`);
    },
  },
  {
    id: "tianyi",
    name: "天义",
    description: "出牌阶段限一次，你可以与一名角色拼点；若你赢，本回合出杀次数+1且无距离限制。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 &&
      match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【天义】选择一名角色拼点", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "tianyi");
      const t = targets[0]!;
      const pCard = player.getCards("h")[0]!;
      const tCard = t.getCards("h")[0]!;
      await match.discard(player, [pCard]);
      await match.discard(t, [tCard]);
      if (pCard.number > tCard.number) {
        match.setTurnFlag(player, "tianyiWin", true);
        match.log(`${player.nickname}【天义】拼点获胜，本回合出杀+1且无距离限制！`);
      }
    },
    mod: {
      cardUsable: (cardName, player, current, match) =>
        cardName === "sha" && match.getTurnFlag<boolean>(player, "tianyiWin") ? current + 1 : current,
      targetInRange: (card, player, _target, match) =>
        card.name === "sha" && Boolean(match.getTurnFlag<boolean>(player, "tianyiWin")),
    },
  },
  {
    id: "luanji",
    name: "乱击",
    description: "出牌阶段，你可以将两张相同花色的手牌当【万箭齐发】使用。",
    enable: ["phaseUse"],
    usable: 2,
    canActivate: (_match, player) => {
      const counts = new Map<string, number>();
      for (const c of player.getCards("h")) {
        counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
        if ((counts.get(c.suit) ?? 0) >= 2) return true;
      }
      return false;
    },
    activate: async (match, player) => {
      const bySuit = new Map<string, CardEntity[]>();
      for (const c of player.getCards("h")) {
        const arr = bySuit.get(c.suit) ?? [];
        arr.push(c);
        bySuit.set(c.suit, arr);
      }
      const pair = Array.from(bySuit.values()).find((arr) => arr.length >= 2)?.slice(0, 2);
      if (!pair) return;
      match.incrementSkillUsage(player, "luanji");
      const vWanjian = new CardEntity({ cardId: `v_luanji_${Date.now()}`, name: "wanjian", suit: pair[0]!.suit, number: 0, type: "trick" });
      const targets = match.alivePlayers.filter((p) => p !== player);
      await match.useCard(player, vWanjian, targets, { rawCards: pair, skill: "luanji" });
    },
  },
  {
    id: "xueyi",
    name: "血裔",
    zhuSkill: true,
    forced: true,
    description: "主公技，锁定技，场上每有一名其他群势力角色，你的手牌上限+2。",
    mod: {
      maxHandcard: (player, current, match) => {
        if (player.identity !== "zhu") return current;
        const qunCount = match.alivePlayers.filter((p) => p !== player && p.group === "qun").length;
        return current + qunCount * 2;
      },
    },
  },
  {
    id: "shuangxiong",
    name: "双雄",
    description: "摸牌阶段，你可以改为进行判定并获得判定牌，本回合你可以将与此牌颜色不同的手牌当【决斗】使用。",
    trigger: { player: "phaseDrawBefore" },
    content: async (match, event, player) => {
      event.cancel();
      const res = await match.judge(player, "shuangxiong", () => true);
      await match.gain(player, [res.card], null);
      match.setTurnFlag(player, "shuangxiongRed", isRedSuit(res.card.suit));
    },
    enable: ["phaseUse"],
    viewAs: { name: "juedou" },
    selectCard: [1, 1],
    canActivate: (match, player) => match.getTurnFlag<boolean>(player, "shuangxiongRed") !== undefined,
    filterCard: (card, player, match) => {
      const wasRed = match.getTurnFlag<boolean>(player, "shuangxiongRed");
      if (wasRed === undefined) return false;
      return player.getCards("h").includes(card) && isRedSuit(card.suit) !== wasRed;
    },
  },
  {
    id: "mengjin",
    name: "猛进",
    description: "当你使用的【杀】被目标【闪】抵消时，你可以弃置其一张牌。",
    trigger: { player: "shaMiss" },
    filter: (_match, event) => Boolean(event.target && event.target.alive && event.target.getCards("he").length > 0),
    content: async (match, event, player) => {
      const t = event.target!;
      const chosen = await match.askChooseCard(player, t.getCards("he"), [1, 1], `【猛进】弃置 ${t.nickname} 的一张牌`, true);
      if (chosen.length > 0) await match.discard(t, chosen);
    },
  },
];
