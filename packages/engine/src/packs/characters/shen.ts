import { CardEntity } from "../../runtime/entities.js";
import type { SkillDefinition } from "../../skill/types.js";
import { isRedSuit } from "../cards/standard.js";
import type { CharacterDefinition } from "./standard.js";

/** 神将包 (12 神将 from Noname v1.11.7 character/extra/character.js) */
export const SHEN_CHARACTERS: CharacterDefinition[] = [
  { id: "shen_guanyu", zhName: "神关羽", sex: "male", group: "shen", hp: 5, skills: ["wushen", "wuhun"] },
  { id: "shen_lvmeng", zhName: "神吕蒙", sex: "male", group: "shen", hp: 3, skills: ["shelie", "gongxin"] },
  { id: "shen_zhouyu", zhName: "神周瑜", sex: "male", group: "shen", hp: 4, skills: ["qinyin", "yeyan"] },
  { id: "shen_zhugeliang", zhName: "神诸葛亮", sex: "male", group: "shen", hp: 3, skills: ["qixing", "kuangfeng", "dawu"] },
  { id: "shen_caocao", zhName: "神曹操", sex: "male", group: "shen", hp: 3, skills: ["guixin", "feiying"] },
  { id: "shen_lvbu", zhName: "神吕布", sex: "male", group: "shen", hp: 5, skills: ["kuangbao", "wumou", "wuqian", "shenfen"] },
  { id: "shen_zhaoyun", zhName: "神赵云", sex: "male", group: "shen", hp: 2, skills: ["juejing", "longhun"] },
  { id: "shen_simayi", zhName: "神司马懿", sex: "male", group: "shen", hp: 4, skills: ["renjie", "baiyin_skill", "lianpo", "jilve"] },
  { id: "shen_ganning", zhName: "神甘宁", sex: "male", group: "shen", hp: 3, maxHp: 6, skills: ["poxi", "shen_jieying"] },
  { id: "shen_luxun", zhName: "神陆逊", sex: "male", group: "shen", hp: 4, skills: ["junlve", "cuike", "zhanhuo"] },
  { id: "shen_zhangliao", zhName: "神张辽", sex: "male", group: "shen", hp: 4, skills: ["duorui", "zhiti"] },
  { id: "shen_liubei", zhName: "神刘备", sex: "male", group: "shen", hp: 6, skills: ["longnu", "liubei_jieying"] },
];

export const SHEN_SKILLS: SkillDefinition[] = [
  // 神关羽
  {
    id: "wushen",
    name: "武神",
    description: "锁定技，你的红桃牌视为无属性【杀】；使用红桃【杀】无距离和次数限制，也不能被响应。",
    forced:true,
    mod:{targetInRange:card=>card.name==="sha" && card.suit==="heart"},
  },
  {
    id: "wuhun",
    name: "武魂",
    description: "锁定技，当你受到1点伤害后，伤害来源获得1枚「梦魇」标记；你死亡时，令「梦魇」标记最多的角色判定，非桃/桃园则其阵亡。",
    forced: true,
    trigger: { target: ["damageAfter", "dieBefore"] },
    content: async (match, event, player) => {
      if (event.name === "damage") {
        const src = event.source;
        if (src && src !== player && src.alive) {
          src.addMark("mengyan", Number(event.num ?? 1));
        }
      } else if (event.name === "dieBefore") {
        const candidates = match.alivePlayers.filter((p) => p !== player && p.countMark("mengyan") > 0);
        if (candidates.length === 0) return;
        candidates.sort((a, b) => b.countMark("mengyan") - a.countMark("mengyan"));
        const victim = candidates[0]!;
        const jRes = await match.judge(victim, "wuhun", (c) => c.name !== "tao" && c.name !== "taoyuan");
        if (jRes.success && victim.alive) {
          match.log(`【武魂】复仇生效，${victim.nickname} 失去全部体力！`);
          await match.loseHp(victim, Math.max(1, victim.hp));
        }
      }
    },
  },

  // 神吕蒙
  {
    id: "shelie",
    name: "涉猎",
    description: "摸牌阶段，你可以改为亮出牌堆顶五张牌，获得其中每种花色各一张。",
    trigger: { player: "phaseDrawBefore" },
    content: async (match, event, player) => {
      event.cancel();
      const top = match.peekDrawPile(5);
      const seenSuits = new Set<string>();
      const keep: CardEntity[] = [];
      const drop: CardEntity[] = [];
      for (const c of top) {
        if (!seenSuits.has(c.suit)) {
          seenSuits.add(c.suit);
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
    id: "gongxin",
    name: "攻心",
    description: "出牌阶段限一次，你可以观看一名其他角色的手牌，可将其中一张红桃牌弃置或置于牌堆顶。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) => match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【攻心】选择一名有手牌的角色", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "gongxin");
      const t = targets[0]!;
      await match.inspectHandForGongxin(player,t);
    },
  },

  // 神周瑜
  {
    id: "qinyin",
    name: "琴音",
    description: "弃牌阶段结束时，若你本阶段弃置了至少两张手牌，你可以令所有角色各失去1点体力或各回复1点体力。",
    trigger: { player: "phaseDiscardEnd" },
    filter:(match,_event,player)=>(match.getTurnFlag<number>(player,"phaseDiscardCount")??0)>=2,
    content:async(match,_event,player)=>{
      const choice=await match.askChooseControl(player,["各回复1点体力","各失去1点体力"],"【琴音】选择所有存活角色受到的效果");
      for(const p of [...match.alivePlayers]) {
        if (!p.alive || match.gameOver) continue;
        if(choice==="各回复1点体力") await match.recover(p,1);
        else if (choice==="各失去1点体力") await match.loseHp(p,1);
      }
    },
  },
  {
    id: "yeyan",
    name: "业炎",
    description: "限定技，出牌阶段，你可以对至多三名角色分配至多3点火焰伤害（单目标至多3点，若>=2点须弃置4张不同花色手牌并失去3点体力）。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      !player.usedLimitedSkills.has("yeyan") &&
      match.alivePlayers.some((p) => p !== player),
    activate: async (match, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(
        player,
        others,
        [1, Math.min(3, others.length)],
        "【业炎】限定技：选择 1-3 名角色各造成 1 点火焰伤害",
        false
      );
      if (targets.length === 0) return;
      player.usedLimitedSkills.add("yeyan");
      match.incrementSkillUsage(player, "yeyan");
      match.log(`${player.nickname} 发动限定技【业炎】！`);
      for (const t of targets) {
        if (t.alive) await match.damage(t, 1, player, "fire");
      }
    },
  },

  // 神诸葛亮
  {
    id: "qixing",
    name: "七星",
    description: "锁定技，准备阶段你可以获得「星」标记并摸一张牌。",
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => player.countMark("xing") < 7,
    content: async (match, _event, player) => {
      player.addMark("xing", 1);
      await match.draw(player, 1);
    },
  },
  {
    id: "kuangfeng",
    name: "狂风",
    description: "结束阶段，你可以移去1枚「星」令一名角色获得「狂风」标记，其下次受到火焰伤害+1。",
    trigger: { player: "phaseJieshuBegin" },
    filter: (match, _event, player) => player.countMark("xing") > 0 && match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【狂风】移去1枚星，令一名角色火焰伤害+1", false);
      if (targets.length !== 1) return;
      player.removeMark("xing", 1);
      targets[0]!.addMark("kuangfeng", 1);
    },
  },
  {
    id: "dawu",
    name: "大雾",
    description: "锁定技，拥有「狂风」标记的角色受火焰伤害+1；你受到非雷电伤害时可移去1枚「星」防止之。",
    forced: true,
    trigger: { global: "damageBefore" },
    filter: (_match, event, player) => {
      const t = event.target;
      if (t && t.countMark("kuangfeng") > 0 && event.nature === "fire") return true;
      if (t === player && event.nature !== "thunder" && player.countMark("xing") > 0) return true;
      return false;
    },
    content: (_match, event, player) => {
      const t = event.target;
      if (t && t.countMark("kuangfeng") > 0 && event.nature === "fire") {
        t.removeMark("kuangfeng", 1);
        event.num = Number(event.num ?? 1) + 1;
      } else if (t === player && event.nature !== "thunder" && player.countMark("xing") > 0) {
        player.removeMark("xing", 1);
        event.cancel();
      }
    },
  },

  // 神曹操
  {
    id: "guixin",
    name: "归心",
    description: "当你每受到1点伤害后，你可以获得所有其他角色区域内各一张牌，然后你翻面。",
    trigger: { target: "damageAfter" },
    filter: (match, _event, player) =>
      player.alive && match.alivePlayers.some((p) => p !== player && p.getCards("hej").length > 0),
    content: async (match, _event, player) => {
      for (const other of match.alivePlayers) {
        if (other === player || !other.alive) continue;
        const cands = other.getCards("hej");
        if (cands.length === 0) continue;
        await match.gain(player, [cands[0]!], other);
      }
      await match.turnOver(player);
    },
  },
  {
    id: "feiying",
    name: "飞影",
    description: "锁定技，其他角色计算与你的距离+1。",
    forced: true,
    mod: {
      globalTo: (_from, _to, current) => current + 1,
    },
  },

  // 神吕布
  {
    id: "kuangbao",
    name: "狂暴",
    description: "锁定技，当你造成或受到1点伤害后，你获得1枚「暴怒」标记。",
    forced: true,
    trigger: { source: "damageAfter", target: "damageAfter" },
    content: (_match, event, player) => {
      player.addMark("baonu", Number(event.num ?? 1));
    },
  },
  {
    id: "wumou",
    name: "无谋",
    description: "锁定技，当你使用普通锦囊牌时，你失去1枚「暴怒」标记（若无则失去1点体力）。",
    forced: true,
    trigger: { player: "useCard" },
    filter: (_match, event) => {
      const c = event.card as CardEntity | undefined;
      return Boolean(c && c.type === "trick");
    },
    content: async (match, _event, player) => {
      if (player.countMark("baonu") > 0) {
        player.removeMark("baonu", 1);
      } else if (player.hp > 1) {
        await match.loseHp(player, 1);
      }
    },
  },
  {
    id: "wuqian",
    name: "无前",
    description: "出牌阶段，你可以弃2枚「暴怒」标记，本回合获得【无双】且无视防具。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.countMark("baonu") >= 2,
    activate: async (match, player) => {
      player.removeMark("baonu", 2);
      match.incrementSkillUsage(player, "wuqian");
      match.setTurnFlag(player, "wuqian", true);
      match.log(`${player.nickname} 发动【无前】，本回合【杀】无视防具！`);
    },
  },
  {
    id: "shenfen",
    name: "神愤",
    description: "出牌阶段限一次，你可以弃6枚「暴怒」标记（或4枚简化版），对所有其他角色造成1点伤害、弃置其装备区所有牌及4张手牌，然后你翻面。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.countMark("baonu") >= 4,
    activate: async (match, player) => {
      const cost = Math.min(player.countMark("baonu"), 6);
      player.removeMark("baonu", Math.max(4, cost));
      match.incrementSkillUsage(player, "shenfen");
      match.log(`${player.nickname} 发动【神愤】！横扫全场！`);
      for (const other of match.alivePlayers) {
        if (other === player || !other.alive) continue;
        await match.damage(other, 1, player);
        if (!other.alive) continue;
        const eqs = other.getCards("e");
        if (eqs.length > 0) await match.discard(other, eqs);
        const h = other.getCards("h").slice(0, 4);
        if (h.length > 0) await match.discard(other, h);
      }
      await match.turnOver(player);
    },
  },

  // 神赵云
  {
    id: "juejing",
    name: "绝境",
    description: "锁定技，你的手牌上限+2；摸牌阶段你多摸已损失体力值张牌。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event, player) => {
      const lost = Math.max(0, player.maxHp - player.hp);
      event.num = Number(event.num ?? 2) + lost;
    },
    mod: {
      maxHandcard: (_player, current) => current + 2,
    },
  },
  {
    id: "longhun",
    name: "龙魂",
    description: "你可以将红桃牌当【桃】、方块牌当火【杀】、梅花牌当【闪】使用或打出。",
    enable: ["phaseUse", "chooseToUse", "chooseToRespond"],
    viewAs: { name: "sha" },
    selectCard: [1, 1],
    filterCard: (card) => card.suit === "diamond",
  },

  // 神司马懿
  {
    id: "renjie",
    name: "忍戒",
    description: "锁定技，当你受到1点伤害后，你获得1枚「忍」标记。",
    forced: true,
    trigger: { target: "damageAfter" },
    content: (_match, event, player) => {
      player.addMark("ren", Number(event.num ?? 1));
    },
  },
  {
    id: "baiyin_skill",
    name: "拜印",
    description: "觉醒技，准备阶段若你拥有至少4枚「忍」标记，你减1点体力上限并觉醒获得【极略】。",
    forced: true,
    trigger: { player: "phaseZhunbeiBegin" },
    filter: (_match, _event, player) => !player.awakenedSkills.has("baiyin_skill") && player.countMark("ren") >= 4,
    content: (match, _event, player) => {
      player.awakenedSkills.add("baiyin_skill");
      player.maxHp = Math.max(1, player.maxHp - 1);
      player.hp = Math.min(player.hp, player.maxHp);
      match.log(`${player.nickname} 【拜印】觉醒！`);
    },
  },
  {
    id: "lianpo",
    name: "连破",
    description: "当你于回合内杀死一名角色后，你摸两张牌。",
    trigger: { global: "dieBefore" },
    filter: (_match, event, player) => event.source === player && player.alive,
    content: async (match, _event, player) => {
      await match.draw(player, 2);
    },
  },
  {
    id: "jilve",
    name: "极略",
    description: "出牌阶段限一次，若已拥有「忍」标记，你可以弃1枚「忍」摸两张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (_match, player) => player.countMark("ren") >= 1,
    activate: async (match, player) => {
      player.removeMark("ren", 1);
      match.incrementSkillUsage(player, "jilve");
      await match.draw(player, 2);
    },
  },

  // 神甘宁
  {
    id: "poxi",
    name: "魄袭",
    description: "出牌阶段限一次，你可以观看一名其他角色的手牌并弃置双方各一张牌。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      player.getCards("h").length > 0 &&
      match.alivePlayers.some((p) => p !== player && p.getCards("h").length > 0),
    activate: async (match, player) => {
      const cands = match.alivePlayers.filter((p) => p !== player && p.getCards("h").length > 0);
      const targets = await match.askChooseTarget(player, cands, [1, 1], "【魄袭】选择一名目标", false);
      if (targets.length !== 1) return;
      match.incrementSkillUsage(player, "poxi");
      const t = targets[0]!;
      const drop = t.getCards("h").slice(0, 2);
      if (drop.length > 0) await match.discard(t, drop);
      if (player.hp < player.maxHp) await match.recover(player, 1, player);
    },
  },
  {
    id: "shen_jieying",
    name: "劫营",
    description: "锁定技，摸牌阶段你多摸一张牌，出牌阶段你可多使用一张【杀】。",
    forced: true,
    trigger: { player: "phaseDrawBegin" },
    content: (_match, event) => {
      event.num = Number(event.num ?? 2) + 1;
    },
    mod: {
      cardUsable: (cardName, _player, current) => (cardName === "sha" ? current + 1 : current),
    },
  },

  // 神陆逊
  {
    id: "junlve",
    name: "军略",
    description: "锁定技，当你造成或受到1点伤害后，你获得1枚「军略」标记。",
    forced: true,
    trigger: { source: "damageAfter", target: "damageAfter" },
    content: (_match, event, player) => {
      player.addMark("junlve", Number(event.num ?? 1));
    },
  },
  {
    id: "cuike",
    name: "摧克",
    description: "出牌阶段开始时，若「军略」标记为奇数，你可对一名角色造成1点伤害；为偶数则横置之并弃其一牌。",
    trigger: { player: "phaseUseBegin" },
    filter: (match, _event, player) => player.countMark("junlve") > 0 && match.alivePlayers.length > 1,
    content: async (match, _event, player) => {
      const others = match.alivePlayers.filter((p) => p !== player);
      const targets = await match.askChooseTarget(player, others, [1, 1], "【摧克】选择一名目标", false);
      if (targets.length !== 1) return;
      const t = targets[0]!;
      if (player.countMark("junlve") % 2 === 1) {
        await match.damage(t, 1, player);
      } else {
        await match.link(t, true);
        if (t.getCards("hej").length > 0) {
          await match.discard(t, [t.getCards("hej")[0]!]);
        }
      }
    },
  },
  {
    id: "zhanhuo",
    name: "绽火",
    description: "限定技，出牌阶段，你可以弃所有「军略」标记，令至多等量名已横置角色弃置所有装备并受1点火焰伤害。",
    enable: ["phaseUse"],
    usable: 1,
    canActivate: (match, player) =>
      !player.usedLimitedSkills.has("zhanhuo") &&
      player.countMark("junlve") > 0 &&
      match.alivePlayers.some((p) => p !== player && p.linked),
    activate: async (match, player) => {
      const n = player.countMark("junlve");
      const linked = match.alivePlayers.filter((p) => p !== player && p.linked);
      const targets = await match.askChooseTarget(player, linked, [1, Math.min(n, linked.length)], "【绽火】限定技：选择横置目标", false);
      if (targets.length === 0) return;
      player.usedLimitedSkills.add("zhanhuo");
      player.removeMark("junlve", n);
      match.incrementSkillUsage(player, "zhanhuo");
      for (const t of targets) {
        if (!t.alive) continue;
        const eqs = t.getCards("e");
        if (eqs.length > 0) await match.discard(t, eqs);
        await match.damage(t, 1, player, "fire");
      }
    },
  },

  // 神张辽
  {
    id: "duorui",
    name: "夺锐",
    description: "当你于出牌阶段对一名其他角色造成伤害后，你可以摸一张牌并令其弃置一张手牌。",
    trigger: { source: "damageAfter" },
    filter: (match, event, player) => match.currentPlayer === player && Boolean(event.target && event.target !== player && event.target.alive),
    content: async (match, event, player) => {
      await match.draw(player, 1);
      const t = event.target!;
      if (t.alive && t.getCards("h").length > 0) {
        await match.discard(t, [t.getCards("h")[0]!]);
      }
    },
  },
  {
    id: "zhiti",
    name: "止啼",
    description: "锁定技，你攻击范围内其他已受伤角色手牌上限-1。",
    forced: true,
    grantToOthers: ["zhiti_in_range"],
  },
  {
    id: "zhiti_in_range",
    name: "止啼·手牌上限",
    mod: {
      maxHandcard: (player,current,match) => player.hp < player.maxHp ? current -
        match.alivePlayers.filter(other => other !== player && match.hasSkill(other,"zhiti") && match.inRange(other,player)).length : current,
    },
  },

  // 神刘备
  {
    id: "longnu",
    name: "龙怒",
    description: "锁定技，出牌阶段开始时，你失去1点体力并摸一张牌，本回合红色手牌视为火【杀】且无距离限制。",
    forced: true,
    trigger: { player: "phaseUseBegin" },
    filter: (_match, _event, player) => player.hp >= 2,
    content: async (match, _event, player) => {
      await match.loseHp(player, 1);
      if (player.alive) await match.draw(player, 1);
    },
    mod: {
      targetInRange: (card) => card.name === "sha" && isRedSuit(card.suit),
    },
  },
  {
    id: "liubei_jieying",
    name: "结营",
    description: "锁定技，你始终处于横置状态；结束阶段你可令一名其他角色横置。",
    forced: true,
    trigger: { player: "phaseJieshuBegin" },
    content: async (match, _event, player) => {
      if (!player.linked) await match.link(player, true);
      const others = match.alivePlayers.filter((p) => p !== player && !p.linked);
      if (others.length > 0) {
        const targets = await match.askChooseTarget(player, others, [1, 1], "【结营】令一名其他角色横置", false);
        if (targets.length === 1) await match.link(targets[0]!, true);
      }
    },
  },
];
