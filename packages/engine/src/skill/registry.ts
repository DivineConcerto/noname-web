import type { GameEvent } from "../event/game-event.js";
import { CardEntity, type PlayerEntity } from "../runtime/entities.js";
import type { MatchEngineApi, SkillDefinition, SkillEnable, TriggerScope } from "./types.js";

const SCOPES: readonly TriggerScope[] = ["player", "source", "target", "global"];

export class SkillRegistry {
  private readonly skills = new Map<string, SkillDefinition>();
  private readonly grants = new Map<string, readonly string[]>();
  private readonly triggers = new Map<string, Map<string, Set<TriggerScope>>>();

  register(skill: SkillDefinition): void {
    if (this.skills.has(skill.id)) {
      for (const bySkill of this.triggers.values()) bySkill.delete(skill.id);
    }
    this.skills.set(skill.id, skill);
    if (skill.grantToOthers?.length) this.grants.set(skill.id, skill.grantToOthers);
    else this.grants.delete(skill.id);
    for (const scope of SCOPES) {
      const entries = skill.trigger?.[scope];
      for (const event of typeof entries === "string" ? [entries] : entries ?? []) {
        let bySkill = this.triggers.get(event);
        if (!bySkill) this.triggers.set(event, bySkill = new Map());
        let scopes = bySkill.get(skill.id);
        if (!scopes) bySkill.set(skill.id, scopes = new Set());
        scopes.add(scope);
      }
    }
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

    const add = (id: string): void => {
      const def = this.skills.get(id);
      if (!def || seen.has(id) || (def.zhuSkill && player.identity !== "zhu")) return;
      if (def.equipSubtype === "equip2" && match.isArmorIgnored(player)) return;
      seen.add(id);
      out.push(def);
      for (const child of def.group ?? []) add(child);
    };
    for (const id of player.skills) add(id);
    for (const eq of player.getCards("e")) add(`equip_${eq.name}`);
    for (const donor of match.alivePlayers) {
      if (donor === player) continue;
      for (const id of donor.skills) {
        const granted = this.grants.get(id);
        if (!granted || (this.skills.get(id)?.zhuSkill && donor.identity !== "zhu")) continue;
        for (const child of granted) add(child);
      }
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
    if (match.gameOver || event.notrigger || event.finished) return;
    const bySkill = this.triggers.get(triggerName);
    if (!bySkill?.size) return;
    const previous = event.triggername;
    event.triggername = triggerName;
    try {
      const alive = match.alivePlayers;
      const startIdx = Math.max(0, match.currentPlayer ? alive.indexOf(match.currentPlayer) : 0);
      const pending: { player: PlayerEntity; skill: SkillDefinition }[] = [];
      for (let i = 0; i < alive.length; i++) {
        const player = alive[(startIdx + i) % alive.length]!;
        for (const skill of this.getPlayerSkills(player, match)) {
          const scopes = bySkill.get(skill.id);
          if (skill.content && scopes && (scopes.has("global") ||
            SCOPES.some(scope => scope !== "global" && scopes.has(scope) && event[scope] === player))) {
            pending.push({ player, skill });
          }
        }
      }
      // Stable sort: same-priority triggers keep seat order, starting at the current turn.
      pending.sort((a, b) => (b.skill.priority ?? 0) - (a.skill.priority ?? 0));
      for (const { player, skill } of pending) {
        if (match.gameOver || event._cancelled || event.finished || event.notrigger) break;
        if (!player.alive || event._notrigger.has(player) || !this.hasSkill(player, skill.id, match)) continue;
        if (skill.equipSubtype === "equip2" && match.isArmorIgnored(player, event)) continue;
        if (skill.usable !== undefined && match.getSkillUsage(player, skill.id) >= skill.usable) continue;
        if (skill.filter && !skill.filter(match, event, player)) continue;

        if (!skill.forced && !skill.direct && !await match.askBool(player, `是否发动技能【${skill.name}】？`, skill.id)) continue;
        if (!player.alive || match.gameOver) continue;
        if (skill.usable !== undefined) match.incrementSkillUsage(player, skill.id);
        if (!skill.direct) match.emitSkillTrigger(player, skill.id);
        await skill.content!(match, event, player);
      }
    } finally {
      event.triggername = previous;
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
    context: SkillEnable,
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
      if (s.canViewAs && !s.canViewAs(match, player, context)) return false;
      return this.getViewAsMaterials(player, s, match).length >= (s.selectCard?.[0] ?? 1);
    });
  }

  getViewAsMaterials(player: PlayerEntity, skill: SkillDefinition, match: MatchEngineApi): CardEntity[] {
    return player.getSkillCards(skill.position ?? "hes")
      .filter(card => {
        if (!skill.filterCard) return true;
        const suit = match.getCardSuit(card, player);
        return skill.filterCard(suit === card.suit ? card : new CardEntity({...card.toSnapshot(), suit}), player, match);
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
