import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isBlackSuit, isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** SP 经典包 (24 generals from Noname v1.11.7 character/sp/character.js) */
export const SP_CHARACTERS: CharacterDefinition[] = [
  { id: "sp_zhaoyun", zhName: "SP赵云", sex: "male", group: "qun", hp: 4, maxHp: 4, skills: ["longdan", "chongzhen"] },
  { id: "sp_diaochan", zhName: "SP貂蝉", sex: "female", group: "qun", hp: 3, skills: ["lihun", "biyue"] },
  { id: "sp_caoren", zhName: "SP曹仁", sex: "male", group: "wei", hp: 4, skills: ["kuiwei", "yanzheng"] },
  { id: "sp_sunshangxiang", zhName: "SP孙尚香", sex: "female", group: "shu", hp: 3, skills: ["liangzhu", "fanxiang"] },
  { id: "sp_machao", zhName: "SP马超", sex: "male", group: "qun", hp: 4, skills: ["mashu", "zhuiji", "shichou"] },
  { id: "sp_pangde", zhName: "SP庞德", sex: "male", group: "wei", hp: 4, skills: ["mashu", "juesi"] },
  { id: "sp_caiwenji", zhName: "SP蔡文姬", sex: "female", group: "wei", hp: 3, skills: ["chenqing", "mozhi"] },
  { id: "sp_jiangwei", zhName: "SP姜维", sex: "male", group: "wei", hp: 4, skills: ["kunfen", "fengliang"] },
  { id: "jsp_guanyu", zhName: "SP关羽", sex: "male", group: "wei", hp: 4, skills: ["wusheng", "danji"] },
  { id: "zhugeke", zhName: "诸葛恪", sex: "male", group: "wu", hp: 3, skills: ["aocai", "duwu"] },
  { id: "maliang", zhName: "马良", sex: "male", group: "shu", hp: 3, skills: ["zishu", "yingyuan"] },
  { id: "mizhu", zhName: "糜竺", sex: "male", group: "shu", hp: 3, skills: ["ziyuan", "jugu"] },
  { id: "xizhicai", zhName: "戏志才", sex: "male", group: "wei", hp: 3, skills: ["tiandu", "xianfu", "chouce"] },
  { id: "chengyu", zhName: "程昱", sex: "male", group: "wei", hp: 3, skills: ["shefu", "benyu"] },
  { id: "sunluban", zhName: "孙鲁班", sex: "female", group: "wu", hp: 3, skills: ["zenhui", "jiaojin"] },
  { id: "sunluyu", zhName: "孙鲁育", sex: "female", group: "wu", hp: 3, skills: ["meibu", "mumu"] },
  { id: "simalang", zhName: "司马朗", sex: "male", group: "wei", hp: 3, skills: ["junbing", "quji"] },
  { id: "caohong", zhName: "曹洪", sex: "male", group: "wei", hp: 4, skills: ["yuanhu"] },
  { id: "liuxie", zhName: "刘协", sex: "male", group: "qun", hp: 3, isZhugong: true, skills: ["tianming", "mizhao"] },
  { id: "fuwan", zhName: "伏完", sex: "male", group: "qun", hp: 4, skills: ["moukui"] },
  { id: "heqi", zhName: "贺齐", sex: "male", group: "wu", hp: 4, skills: ["qizhou", "shanxi"] },
  { id: "panfeng", zhName: "潘凤", sex: "male", group: "qun", hp: 4, skills: ["kuangfu"] },
  { id: "quyi", zhName: "麴义", sex: "male", group: "qun", hp: 4, skills: ["fuji", "jiaozi"] },
  { id: "yangxiu", zhName: "杨修", sex: "male", group: "wei", hp: 3, skills: ["danlao", "jilei"] },
];

function distinctEquipmentSuits(player: import("../../runtime/entities.js").PlayerEntity, match: import("../../skill/types.js").MatchEngineApi) {
  return new Set(player.getCards("e").map(c=>match.getCardSuit(c,player))).size;
}

export const SP_SKILLS: SkillDefinition[] = [
  {
    id: "chongzhen",
    name: "冲阵",
    description: "当你通过【龙胆】使用或打出【杀】或【闪】时，可从对方获得一张手牌，或对其造成1点伤害。",
    trigger: { player: ["useCard","respond"] },
    direct: true,
    filter: (_match, event, player) => {
      const other = event.name === "respond" ? event.source : event.target;
      return /^longdan(_|$)|fanghun/.test(event.skill ?? "") && !!other?.alive && other !== player;
    },
    content: async (match, event, player) => {
      const other = event.name === "respond" ? event.source : event.target;
      if (!other) return;
      const canTake = other.getCards("h").length;
      const choices = [...(canTake ? ["获得其一张手牌"] : []), "对其造成1点伤害"];
      const ctrl = await match.askChooseControl(player,choices,`【冲阵】对 ${other.nickname} 选择一项`,false);
      if (!ctrl) return;
      match.emitSkillTrigger(player,"chongzhen",[other]);
      if (ctrl === "获得其一张手牌") {
        const picked = await match.askChooseCard(player,other.getCards("h"),[1,1],"【冲阵】获得一张手牌",true);
        if (picked.length) await match.gain(player,picked,other);
      } else await match.damage(other,1,player);
    },
  },
  {
    id: "lihun",
    name: "离魂",
    description: "出牌阶段限一次，你可以弃置一张牌并翻面，获得一名男性角色的所有手牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("he").length > 0 &&
      match.alivePlayers.some((p) => p !== player && p.sex === "male" && p.getCards("h").length >= 2),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.sex === "male" && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【离魂】选择一名男性角色", false);
      if (targets.length !== 1) return;
      const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【离魂】弃置一张牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "lihun");
      await match.discard(player, drop);
      await match.turnOver(player);
      const t = targets[0]!;
      const take = t.getCards("h").slice(0, 2);
      if (take.length > 0) await match.gain(player, take, t);
    },
  },
  {
    id: "kuiwei",
    name: "溃围",
    description: "结束阶段，你可以翻面并摸 2+X 张牌（X为场上武器数，至多2）。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => !player.turnedOver && player.getCards("h").length <= 1,
    content: async (match, _event, player) => {
      await match.turnOver(player);
      await match.draw(player, 3);
    },
  },
  {
    id: "yanzheng",
    name: "严整",
    description: "若你的手牌数大于体力值，你可以将一张装备牌当【无懈可击】使用。",
    trigger: { target: "damageBefore" },
    filter: (_match, event, player) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.type === "trick" && player.getCards("e").length > 0);
    },
    content: async (match, event, player) => {
      const eq = player.getCards("e")[0];
      if (eq) {
        await match.discard(player, [eq]);
        event.cancel();
      }
    },
  },
  {
    id: "liangzhu",
    name: "良助",
    description: "当一名角色于其出牌阶段回复体力时，你可以摸一张牌。",
    trigger: { player: "phaseUseBegin" },
    filter: (_match, _event, player) => player.hp < player.maxHp,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "fanxiang",
    name: "返乡",
    description: "觉醒技，准备阶段若你已受伤，你加1点体力上限并回复1点体力。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("fanxiang") && player.hp < player.maxHp,
    content: async (match, _event, player) => {
      player.awakenedSkills.add("fanxiang");
      player.maxHp += 1;
      await match.recover(player, 1, player);
    },
  },
  {
    id: "zhuiji",
    name: "追击",
    description: "锁定技，你计算与体力值不大于你的角色的距离始终为1。",
    forced: true,
    mod: {
      globalFrom: (from, to, current) => (to.hp <= from.hp ? 1 : current),
    },
  },
  {
    id: "shichou",
    name: "誓仇",
    description: "当你使用【杀】造成伤害后，你可以摸一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => (event.card as CardEntity | undefined)?.name === "sha",
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "juesi",
    name: "决死",
    description: "出牌阶段，你可以弃置一张【杀】，令攻击范围内一名角色弃置一张牌；若其弃置的不是【杀】则视为你对其使用【决斗】。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").some((c) => c.name === "sha") &&
      match.alivePlayers.some((p) => p !== player && match.inRange(player, p) && p.getCards("he").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && match.inRange(player, p) && p.getCards("he").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【决死】选择攻击范围内目标", false);
      if (targets.length !== 1) return;
      const sha = player.getCards("h").find((c) => c.name === "sha");
      if (!sha) return;
      match.incrementSkillUsage(player, "juesi");
      await match.discard(player, [sha]);
      const t = targets[0]!;
      const tDrop = t.getCards("he")[0];
      if (tDrop) await match.discard(t, [tDrop]);
    },
  },
  {
    id: "chenqing",
    name: "陈情",
    description: "每轮限一次，当一名角色濒死时，你可以令其摸两张牌并回复1点体力。",
    trigger: { global: "dyingBefore" },
    filter: (_match, _event, player) => !player.usedLimitedSkills.has("chenqing"),
    content: async (match, event, player) => {
      player.usedLimitedSkills.add("chenqing");
      const dying = event.player!;
      await match.draw(dying, 2);
      await match.recover(dying, 1, player);
    },
  },
  {
    id: "mozhi",
    name: "默识",
    description: "结束阶段，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "kunfen",
    name: "困奋",
    description: "锁定技，结束阶段你失去1点体力并摸两张牌。",
    forced: true,
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.hp >= 2,
    content: async (match, _event, player) => {
      await match.loseHp(player, 1);
      if (player.alive) await match.draw(player, 2);
    },
  },
  {
    id: "fengliang",
    name: "逢亮",
    description: "觉醒技，当你进入濒死状态时，你减1点体力上限并将体力回复至2点。",
    forced: true,
    trigger: { player: "dyingBefore" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("fengliang"),
    content: async (match, _event, player) => {
      player.awakenedSkills.add("fengliang");
      player.maxHp = Math.max(2, player.maxHp - 1);
      if (player.hp < 2) await match.recover(player, 2 - player.hp, player);
    },
  },
  {
    id: "danji",
    name: "单骑",
    description: "觉醒技，准备阶段若你的手牌数大于体力值，你减1点体力上限并获得【马术】。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("danji") && player.getCards("h").length > player.hp,
    content: (match, _event, player) => {
      player.awakenedSkills.add("danji");
      player.maxHp = Math.max(1, player.maxHp - 1);
      player.hp = Math.min(player.hp, player.maxHp);
      if (!player.skills.includes("mashu")) player.skills.push("mashu");
      match.log(`${player.nickname} 【单骑】觉醒，获得【马术】！`);
    },
  },
  {
    id: "aocai",
    name: "傲才",
    description: "回合外你需要使用或打出基本牌时，你可以摸一张牌（每回合限一次）。",
    trigger: { target: "shaBefore" },
    filter: (match, _event, player) => match.currentPlayer !== player && match.getSkillUsage(player, "aocai") < 1,
    content: async (match, _event, player) => {
      match.incrementSkillUsage(player, "aocai");
      await match.draw(player, 1);
    },
  },
  {
    id: "duwu",
    name: "黩武",
    description: "出牌阶段限一次，你可以弃置一张牌，对攻击范围内一名角色造成1点伤害。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("he").length > 0 &&
      match.alivePlayers.some((p) => p !== player && match.inRange(player, p)),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && match.inRange(player, p));
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【黩武】选择攻击范围内目标", false);
      if (targets.length !== 1) return;
      const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【黩武】弃置一张牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "duwu");
      await match.discard(player, drop);
      await match.damage(targets[0]!, 1, player);
    },
  },
  {
    id: "zishu",
    name: "自书",
    description: "锁定技，你的回合内你摸牌或获得牌时（准备阶段起每回合至多额外摸1张），你多摸一张牌。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
  },
  {
    id: "yingyuan",
    name: "应援",
    description: "当你于回合内使用一张牌结算后，你可以令一名其他角色摸一张牌（每回合限一次）。",
    trigger: { player: "useCard" },
    filter: (match, _event, player) =>
      match.currentPlayer === player &&
      match.getSkillUsage(player, "yingyuan") < 1 &&
      match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【应援】令一名角色摸一张牌", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "yingyuan");
      await match.draw(targets[0]!, 1);
    },
  },
  {
    id: "ziyuan",
    name: "资援",
    description: "出牌阶段限一次，你可以将一张手牌交给一名其他角色，令其回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 &&
      match.alivePlayers.some((p) => p !== player && p.hp < p.maxHp),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.hp < p.maxHp);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【资援】选择一名已受伤的角色", false);
      if (targets.length !== 1) return;
      const card = player.getCards("h")[0]!;
      match.incrementSkillUsage(player, "ziyuan");
      await match.gain(targets[0]!, [card], player);
      await match.recover(targets[0]!, 1, player);
    },
  },
  {
    id: "jugu",
    name: "巨贾",
    description: "锁定技，你的手牌上限+X（X为你的体力上限）。",
    forced: true,
    mod: {
      maxHandcard: (player, current) => current + player.maxHp,
    },
  },
  {
    id: "xianfu",
    name: "先辅",
    description: "锁定技，准备阶段若尚未指定「先辅」目标，你选择一名其他角色（标记「先辅」）；你受到伤害后若其存活，你摸一张牌。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin", target: "damageAfter" },
    content: async (match, event, player) => {
      if (event.name === "phaseZhunbei") {
        if (player.countMark("xianfu") === 0 && match.alivePlayers.length > 1) {
          player.addMark("xianfu", 1);
          const others = match.alivePlayers.filter((p) => p !== player);
          if (others[0]) others[0].addMark("xianfu", 1);
        }
      } else {
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "chouce",
    name: "筹策",
    description: "当你每受到1点伤害后，你可以判定：黑色弃置一名角色一张牌，红色令一名角色摸两张牌。",
    trigger: { target: "damageAfter" },
    content: async (match, _event, player) => {
      const res = await match.judge(player, "chouce", (c) => isRedSuit(c.suit));
      if (res.success) {
        await match.draw(player, 2);
      } else {
        const foes = match.alivePlayers.filter((p) => p !== player && p.getCards("hej").length > 0);
        if (foes.length > 0) {
          const targets = await match.askChooseTarget(player, foes, [1, 1], "【筹策】弃置一名角色一张牌", false);
          if (targets.length === 1 && targets[0]!.getCards("hej").length > 0) {
            await match.discard(targets[0]!, [targets[0]!.getCards("hej")[0]!]);
          }
        }
      }
    },
  },
  {
    id: "shefu",
    name: "设伏",
    description: "结束阶段，你可以将一张手牌置为「伏兵」标记。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length > 1 && player.countMark("fubing") < 3,
    content: async (match, _event, player) => {
      await match.discard(player, [player.getCards("h")[0]!]);
      player.addMark("fubing", 1);
    },
  },
  {
    id: "benyu",
    name: "贲育",
    description: "当你受到伤害后，若你的手牌数小于伤害来源，你可以将手牌摸至与其相同（至多摸3张）。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source.getCards("h").length > player.getCards("h").length),
    content: async (match, event, player) => {
      const diff = Math.min(3, event.source!.getCards("h").length - player.getCards("h").length);
      if (diff > 0) await match.draw(player, diff);
    },
  },
  {
    id: "zenhui",
    name: "谮毁",
    description: "出牌阶段限一次，当你使用【杀】或黑色锦囊指定唯一目标时，你可以摸一张牌。",
    trigger: { player: "shaBegin" },
    filter: (match, _event, player) => match.getSkillUsage(player, "zenhui") < 1,
    content: async (match, _event, player) => {
      match.incrementSkillUsage(player, "zenhui");
      await match.draw(player, 1);
    },
  },
  {
    id: "jiaojin",
    name: "骄矜",
    description: "当你受到男性角色造成的伤害时，你可以弃置一张装备牌令此伤害-1。",
    trigger: { target: "damageBefore" },
    direct: true,
    filter: (_match, event, player) => event.source?.sex === "male" && player.getCards("he").some(c => c.type === "equip"),
    content: async (match, event, player) => {
      const [card] = await match.askChooseCard(player, player.getCards("he").filter(c => c.type === "equip"),
        [1,1],"【骄矜】弃置一张装备牌令伤害减一？",false);
      if (!card) return;
      match.emitSkillTrigger(player,"jiaojin");
      await match.discard(player,[card]);
      event.num = Math.max(0, Number(event.num ?? 1) - 1);
    },
  },
  {
    id: "meibu",
    name: "魅步",
    description: "其他角色出牌阶段开始时若你受伤，你可令其本回合攻击范围含你。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => player.hp < player.maxHp,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "mumu",
    name: "穆穆",
    description: "出牌阶段开始时，你可以弃置场上的一张防具牌并摸一张牌。",
    trigger: { player: "phaseUseBegin" },
    filter: (match, _event, player) => match.alivePlayers.some((p) => p !== player && p.getCards("e").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("e").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【穆穆】弃置一名角色一张装备牌", false);
      if (targets.length === 1 && targets[0]!.getCards("e").length > 0) {
        await match.discard(targets[0]!, [targets[0]!.getCards("e")[0]!]);
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "junbing",
    name: "郡兵",
    description: "结束阶段，若你的手牌数不大于1，你可以摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").length <= 1,
    content: async (match, _event, player) => {
      await match.draw(player, 1);
    },
  },
  {
    id: "quji",
    name: "去疾",
    description: "出牌阶段限一次，若你已受伤，你可以弃置一张牌令一名已受伤的角色回复1点体力。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.hp < player.maxHp &&
      player.getCards("he").length > 0 &&
      match.alivePlayers.some((p) => p.hp < p.maxHp),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p.hp < p.maxHp);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【去疾】选择一名已受伤角色", false);
      if (targets.length !== 1) return;
      const drop = await match.askChooseCard(player, player.getCards("he"), [1, 1], "【去疾】弃置一张牌", false);
      if (drop.length !== 1) return;
      match.incrementSkillUsage(player, "quji");
      await match.discard(player, drop);
      await match.recover(targets[0]!, 1, player);
    },
  },
  {
    id: "yuanhu",
    name: "援护",
    description: "结束阶段，你可以将一张装备牌置入一名角色的装备区，然后摸一张牌。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (_match, _event, player) => player.getCards("h").some((c) => c.type === "equip"),
    content: async (match, _event, player) => {
      const eq = player.getCards("h").find((c) => c.type === "equip");
      if (eq) {
        await match.equipCard(player, eq);
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "tianming",
    name: "天命",
    description: "当你成为【杀】目标时，你可以弃置两张牌并摸两张牌。",
    trigger: { target: "shaBefore" },
    filter: (_match, _event, player) => player.getCards("he").length >= 2,
    content: async (match, _event, player) => {
      const drop = player.getCards("he").slice(0, 2);
      await match.discard(player, drop);
      await match.draw(player, 2);
    },
  },
  {
    id: "mizhao",
    name: "密诏",
    description: "出牌阶段限一次，你可以将一张手牌交给一名其他角色，令其与另一名角色拼点。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => player.getCards("h").length > 0 && match.alivePlayers.length > 1,
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【密诏】交给一名角色手牌", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "mizhao");
      await match.gain(targets[0]!, [player.getCards("h")[0]!], player);
    },
  },
  {
    id: "moukui",
    name: "谋溃",
    description: "当你使用【杀】指定目标后，你可以摸一张牌或弃置目标一张牌。",
    trigger: { player: "shaBegin" },
    content: async (match, event, player) => {
      const t = event.target;
      if (t && t.getCards("he").length > 0) {
        await match.discard(t, [t.getCards("he")[0]!]);
      } else {
        await match.draw(player, 1);
      }
    },
  },
  {
    id: "qizhou",
    name: "绮舟",
    description: "锁定技，装备区有1/2/3/4种花色时，依次拥有马术效果、界英姿效果、可为【杀】多指定一名距离1的目标、以及限定技【奋威】。",
    forced: true,
    trigger: { player: "phaseDrawBegin", global: "useCardTargets" },
    direct: true,
    filter: (match, event, player) => event.name === "phaseDraw"
      ? distinctEquipmentSuits(player,match) >= 2
      : event.card instanceof CardEntity && event.card.type === "trick" && (event.targets?.length ?? 0)>1 &&
        distinctEquipmentSuits(player,match)>=4 && !player.usedLimitedSkills.has("qizhou_fenwei"),
    content: async (match, event, player) => {
      if (event.name === "phaseDraw") {
        event.num = Number(event.num ?? 2) + 1;
        match.emitSkillTrigger(player,"qizhou");
        return;
      }
      const targets = event.targets ?? [];
      const removed = await match.askChooseTarget(player,targets,[1,targets.length],"【奋威】可令这张锦囊对选中的角色无效",false);
      if (!removed.length) return;
      player.usedLimitedSkills.add("qizhou_fenwei");
      match.emitSkillTrigger(player,"qizhou",removed);
      const excluded = event.excludedTargets as Set<import("../../runtime/entities.js").PlayerEntity>;
      for (const target of removed) excluded.add(target);
    },
    mod: {
      globalFrom: (from,_to,current,match) => current - Number(distinctEquipmentSuits(from,match)>0),
      maxHandcard: (p,current,match) => distinctEquipmentSuits(p,match)>=2 ? Math.max(current,p.maxHp) : current,
      extraShaTarget: (p,t,match) => distinctEquipmentSuits(p,match)>=3 && match.getDistance(p,t)===1,
    },
  },
  {
    id: "shanxi",
    name: "闪袭",
    description: "出牌阶段开始时，你可以弃置一名其他角色一张装备牌。",
    trigger: { player: "phaseUseBegin" },
    filter: (match, _event, player) => match.alivePlayers.some((p) => p !== player && p.getCards("e").length > 0),
    content: async (match, _event, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("e").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【闪袭】弃置目标一张装备牌", false);
      if (targets.length === 1 && targets[0]!.getCards("e").length > 0) {
        await match.discard(targets[0]!, [targets[0]!.getCards("e")[0]!]);
      }
    },
  },
  {
    id: "kuangfu",
    name: "狂斧",
    description: "当你使用【杀】对其他角色造成伤害后，你可以弃置其装备区里的一张牌。",
    trigger: { source: "damageAfter" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c?.name === "sha" && event.target?.alive && event.target.getCards("e").length > 0);
    },
    content: async (match, event) => {
      const t = event.target!;
      await match.discard(t, [t.getCards("e")[0]!]);
    },
  },
  {
    id: "fuji",
    name: "伏骑",
    description: "锁定技，距离为1的角色不能响应你使用的【杀】。",
    forced: true,
    trigger: { player: "shaBegin" },
    filter: (match, event, player) => Boolean(event.target && match.getDistance(player, event.target) <= 1),
    content: (_match, event) => {
      event.unrespondable = true;
    },
  },
  {
    id: "jiaozi",
    name: "骄恣",
    description: "锁定技，若你的手牌数为全场唯一最多，你造成或受到的伤害+1。",
    forced: true,
    trigger: { source: "damageBefore", target: "damageBefore" },
    filter: (match, _event, player) => {
      const myCount = player.getCards("h").length;
      return match.alivePlayers.every((p) => p === player || p.getCards("h").length < myCount);
    },
    content: (match, event, player) => {
      event.num = Number(event.num ?? 1) + 1;
      match.log(`${player.nickname} 的【骄恣】触发，伤害+1！`);
    },
  },
  {
    id: "danlao",
    name: "啖酪",
    description: "当你成为多目标【杀】或普通锦囊的目标时，你可以摸一张牌并令此牌对你无效。",
    trigger: { target: "useCardToTargeted" },
    content: async (match, event, player) => {
      event.cancel();
      await match.draw(player, 1);
    },
  },
  {
    id: "jilei",
    name: "鸡肋",
    description: "当你受到伤害后，你可以令伤害来源弃置一张手牌。",
    trigger: { target: "damageAfter" },
    filter: (_match, event, player) => Boolean(event.source && event.source !== player && event.source.alive && event.source.getCards("h").length > 0),
    content: async (match, event) => {
      const src = event.source!;
      await match.discard(src, [src.getCards("h")[0]!]);
    },
  },
];
