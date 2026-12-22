import type { GameEvent } from "../event/game-event.js";
import type { CardEntity, PlayerEntity } from "../runtime/entities.js";
import type { MatchEngineApi, SkillDefinition } from "./types.js";

function normalizeTriggerList(val: string | string[] | undefined): string[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

export class SkillRegistry {
  private readonly skills = new Map<string, SkillDefinition>();

  register(skill: SkillDefinition): void {
    this.skills.set(skill.id, skill);
  }

  registerMany(list: SkillDefinition[]): void {
    for (const s of list) {
      this.register(s);
    }
  }

  get(id: string): SkillDefinition | undefined {
    return this.skills.get(id);
  }

  getAll(): SkillDefinition[] {
    return Array.from(this.skills.values());
  }

  getPlayerSkills(player: PlayerEntity, match: MatchEngineApi): SkillDefinition[] {
    const out: SkillDefinition[] = [];
    const seen = new Set<string>();

    for (const id of player.skills) {
      const def = this.skills.get(id);
      if (!def || seen.has(id)) continue;
      if (def.zhuSkill && player.identity !== "zhu") continue;
      seen.add(id);
      out.push(def);
    }

    // Include equipped card skills dynamically
    for (const eq of player.getCards("e")) {
      const eqSkillId = `equip_${eq.name}`;
      const def = this.skills.get(eqSkillId);
      if (!def || seen.has(eqSkillId)) continue;
      if (def.equipSubtype === "equip2" && match.isArmorIgnored(player)) {
        continue;
      }
      seen.add(eqSkillId);
      out.push(def);
    }

    return out;
  }

  hasSkill(player: PlayerEntity, skillId: string, match: MatchEngineApi): boolean {
    return this.getPlayerSkills(player, match).some((s) => s.id === skillId);
  }

  async runTriggers(
    triggerName: string,
    event: GameEvent,
    match: MatchEngineApi
  ): Promise<void> {
    if (match.gameOver) return;
    event.triggername = triggerName;

    // Order players starting from currentPlayer clockwise
    const alive = match.alivePlayers;
    if (alive.length === 0) return;

    const startIdx = match.currentPlayer
      ? Math.max(0, alive.indexOf(match.currentPlayer))
      : 0;
    const ordered: PlayerEntity[] = [];
    for (let i = 0; i < alive.length; i++) {
      ordered.push(alive[(startIdx + i) % alive.length]!);
    }

    for (const player of ordered) {
      if (!player.alive || match.gameOver) continue;
      const skills = this.getPlayerSkills(player, match)
        .filter((s) => s.trigger && s.content)
        .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

      for (const skill of skills) {
        if (!player.alive || match.gameOver) break;
        const trig = skill.trigger!;
        let matched = false;

        if (
          event.player === player &&
          normalizeTriggerList(trig.player).includes(triggerName)
        ) {
          matched = true;
        }
        if (
          !matched &&
          event.source === player &&
          normalizeTriggerList(trig.source).includes(triggerName)
        ) {
          matched = true;
        }
        if (
          !matched &&
          event.target === player &&
          normalizeTriggerList(trig.target).includes(triggerName)
        ) {
          matched = true;
        }
        if (
          !matched &&
          normalizeTriggerList(trig.global).includes(triggerName)
        ) {
          matched = true;
        }

        if (!matched) continue;
        if (skill.equipSubtype === "equip2" && match.isArmorIgnored(player, event)) {
          continue;
        }
        if (skill.usable !== undefined && match.getSkillUsage(player, skill.id) >= skill.usable) {
          continue;
        }
        if (skill.filter && !skill.filter(match, event, player)) {
          continue;
        }

        if (skill.forced) {
          if (skill.usable !== undefined) match.incrementSkillUsage(player, skill.id);
          match.emitSkillTrigger(player, skill.id);
          await skill.content!(match, event, player);
        } else {
          const ok = await match.askBool(
            player,
            `是否发动技能【${skill.name}】？`,
            skill.id
          );
          if (ok) {
            if (skill.usable !== undefined) match.incrementSkillUsage(player, skill.id);
            match.emitSkillTrigger(player, skill.id);
            await skill.content!(match, event, player);
          }
        }
      }
    }
  }

  getActivePhaseUseSkills(player: PlayerEntity, match: MatchEngineApi): SkillDefinition[] {
    return this.getPlayerSkills(player, match).filter((s) => {
      if (!s.enable?.includes("phaseUse")) return false;
      if (s.usable !== undefined && match.getSkillUsage(player, s.id) >= s.usable) {
        return false;
      }
      if (s.canActivate && !s.canActivate(match, player)) {
        return false;
      }
      return true;
    });
  }

  getViewAsSkills(
    player: PlayerEntity,
    context: "phaseUse" | "chooseToUse" | "chooseToRespond",
    targetCardName: string | null,
    match: MatchEngineApi
  ): SkillDefinition[] {
    return this.getPlayerSkills(player, match).filter((s) => {
      if (!s.viewAs) return false;
      if (!s.enable?.includes(context)) return false;
      if (targetCardName && s.viewAs.name !== targetCardName) return false;
      if (s.usable !== undefined && match.getSkillUsage(player, s.id) >= s.usable) {
        return false;
      }
      if (s.canActivate && !s.canActivate(match, player)) {
        return false;
      }
      const eligibleCards = player
        .cardsForPlay(true)
        .filter((c) => !s.filterCard || s.filterCard(c, player, match));
      const minCards = s.selectCard?.[0] ?? 1;
      return eligibleCards.length >= minCards;
    });
  }

  applyMaxHandcardMods(player: PlayerEntity, base: number, match: MatchEngineApi): number {
    let val = base;
    for (const s of this.getPlayerSkills(player, match)) {
      if (s.mod?.maxHandcard) {
        val = s.mod.maxHandcard(player, val, match);
      }
    }
    return Math.max(0, val);
  }

  applyCardUsableMods(
    cardName: string,
    player: PlayerEntity,
    base: number,
    match: MatchEngineApi
  ): number {
    let val = base;
    for (const s of this.getPlayerSkills(player, match)) {
      if (s.mod?.cardUsable) {
        val = s.mod.cardUsable(cardName, player, val, match);
      }
    }
    return val;
  }

  applyDistanceMods(
    from: PlayerEntity,
    to: PlayerEntity,
    base: number,
    match: MatchEngineApi
  ): number {
    let val = base;
    for (const s of this.getPlayerSkills(from, match)) {
      if (s.mod?.globalFrom) {
        val = s.mod.globalFrom(from, to, val, match);
      }
    }
    for (const s of this.getPlayerSkills(to, match)) {
      if (s.mod?.globalTo) {
        val = s.mod.globalTo(from, to, val, match);
      }
    }
    return Math.max(1, val);
  }

  applyAttackRangeMods(player: PlayerEntity, base: number, match: MatchEngineApi): number {
    let val = base;
    for (const s of this.getPlayerSkills(player, match)) {
      if (s.mod?.attackRange) {
        val = s.mod.attackRange(player, val, match);
      }
    }
    return Math.max(1, val);
  }

  checkTargetEnabled(
    card: CardEntity,
    player: PlayerEntity,
    target: PlayerEntity,
    match: MatchEngineApi
  ): boolean {
    for (const s of this.getPlayerSkills(target, match)) {
      if (s.mod?.targetEnabled && !s.mod.targetEnabled(card, player, target, match)) {
        return false;
      }
    }
    return true;
  }

  checkTargetInRangeOverride(
    card: CardEntity,
    player: PlayerEntity,
    target: PlayerEntity,
    match: MatchEngineApi
  ): boolean {
    for (const s of this.getPlayerSkills(player, match)) {
      if (s.mod?.targetInRange && s.mod.targetInRange(card, player, target, match)) {
        return true;
      }
    }
    return false;
  }
}
