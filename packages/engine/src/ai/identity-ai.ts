import type { ChoiceRequest, ChoiceResponse } from "@noname/protocol";
import { CardEntity, type PlayerEntity } from "../runtime/entities.js";
import type { MatchEngineApi } from "../skill/types.js";

const CARD_KEEP_VALUE: Record<string, number> = {
  tao: 10,
  wuxie: 8,
  wuzhong: 8,
  shan: 7,
  shunshou: 7,
  guohe: 6,
  lebu: 7,
  juedou: 6,
  nanman: 6,
  wanjian: 6,
  zhuge: 7,
  bagua: 7,
  renwang: 7,
  sha: 5,
  taoyuan: 5,
  wugu: 5,
  jiedao: 4,
  shandian: 2,
  jiu: 8,
  tiesuo: 6,
  huogong: 6,
  bingliang: 7,
  tengjia: 7,
  baiyin: 8,
  guding: 6,
  zhuque: 6,
  hualiu: 6,
  dongzhuxianji: 8,
  suijiyingbian: 8,
  chuqibuyi: 6,
  zhujinqiyuan: 7,
  shuiyanqijunx: 7,
  chiling: 6,
  wuxinghelingshan: 7,
  qibaodao: 7,
  heiguangkai: 8,
  yinfengyi: 6,
  taigongyinfu: 6,
  tianjitu: 7,
  muniu: 7,
  tongque: 8,
  du: 0,
};

export function cardKeepValue(card: CardEntity): number {
  return CARD_KEEP_VALUE[card.name] ?? (card.type === "equip" ? 5 : 4);
}

/**
 * Server-side Identity Mode AI with attitude & suspicion tracking.
 */
export class IdentityAI {
  /**
   * Suspicion score per playerId:
   *  > 0 means looks loyal to Lord (zhu/zhong)
   *  < 0 means looks hostile to Lord (fan)
   */
  private readonly suspicion = new Map<string, number>();

  recordHostileAction(actor: PlayerEntity, target: PlayerEntity): void {
    if (actor === target) return;
    if (target.identity === "zhu") {
      this.adjustSuspicion(actor.playerId, -5);
    } else if (target.identityShown) {
      if (target.identity === "fan") {
        this.adjustSuspicion(actor.playerId, +4);
      } else if (target.identity === "zhong") {
        this.adjustSuspicion(actor.playerId, -4);
      }
    } else {
      const targetSusp = this.suspicion.get(target.playerId) ?? 0;
      if (targetSusp <= -3) {
        this.adjustSuspicion(actor.playerId, +2);
      } else if (targetSusp >= 3) {
        this.adjustSuspicion(actor.playerId, -2);
      }
    }
  }

  recordHelpfulAction(actor: PlayerEntity, target: PlayerEntity): void {
    if (actor === target) return;
    if (target.identity === "zhu") {
      this.adjustSuspicion(actor.playerId, +5);
    } else if (target.identityShown) {
      if (target.identity === "fan") {
        this.adjustSuspicion(actor.playerId, -4);
      } else if (target.identity === "zhong") {
        this.adjustSuspicion(actor.playerId, +4);
      }
    }
  }

  private adjustSuspicion(playerId: string, delta: number): void {
    const cur = this.suspicion.get(playerId) ?? 0;
    this.suspicion.set(playerId, Math.max(-15, Math.min(15, cur + delta)));
  }

  /**
   * Attitude of `from` towards `to`:
   *   positive => ally
   *   negative => enemy
   */
  getAttitude(from: PlayerEntity, to: PlayerEntity, match: MatchEngineApi): number {
    if (from === to) return 10;

    const myRole = from.identity;
    const toShown = to.identityShown || to.identity === "zhu" || !to.alive;
    const toRole = toShown ? to.identity : "unknown";
    const susp = this.suspicion.get(to.playerId) ?? 0;

    if (myRole === "zhu" || myRole === "zhong") {
      if (toRole === "zhu" || toRole === "zhong") return 8;
      if (toRole === "fan") return -8;
      if (toRole === "nei") return -3;
      // Unknown role: rely on suspicion; slightly hostile by default so games always progress
      return susp >= 2 ? 4 : susp <= -2 ? -6 : -2;
    }

    if (myRole === "fan") {
      if (toRole === "zhu") return -10;
      if (toRole === "zhong") return -7;
      if (toRole === "fan") return 7;
      if (toRole === "nei") return -2;
      return susp <= -2 ? 4 : susp >= 2 ? -6 : -1;
    }

    if (myRole === "nei") {
      // Renegade balances the table: protect Lord early while rebels exist, kill Lord last
      const aliveCount = match.alivePlayers.length;
      if (aliveCount === 2) {
        return -10; // Final 1v1 against Lord
      }
      if (toRole === "zhu") {
        return to.hp <= 2 ? 4 : -1;
      }
      if (toRole === "fan") return -6;
      if (toRole === "zhong") return -4;
      return susp <= -2 ? -5 : -3;
    }

    return -1;
  }

  solveChoice(request: ChoiceRequest, match: MatchEngineApi): ChoiceResponse {
    const player = match.players.find((p) => p.playerId === request.playerId);
    if (!player) {
      return { choiceId: request.choiceId, confirmed: false };
    }

    switch (request.kind) {
      case "chooseCharacter": {
        const available = (request.buttons ?? []).filter((b) => !b.disabled);
        const pick = available[Math.floor(Math.random() * available.length)] ?? available[0];
        return {
          choiceId: request.choiceId,
          confirmed: true,
          buttonIds: pick ? [pick.id] : [],
        };
      }

      case "chooseBool": {
        // Trigger beneficial skills; avoid suicidal or harmful triggers
        const prompt = request.prompt;
        if (prompt.includes("苦肉") && player.hp <= 2) {
          return { choiceId: request.choiceId, confirmed: false };
        }
        if (prompt.includes("无懈可击")) {
          // Decide based on prompt hint
          return { choiceId: request.choiceId, confirmed: true };
        }
        return { choiceId: request.choiceId, confirmed: true };
      }

      case "chooseControl": {
        const controls = request.controls ?? [];
        const pick = controls[Math.floor(Math.random() * controls.length)] ?? controls[0];
        return {
          choiceId: request.choiceId,
          confirmed: Boolean(pick),
          ...(pick ? { control: pick } : {}),
        };
      }

      case "chooseButton": {
        const available = (request.buttons ?? []).filter((b) => !b.disabled);
        const [min, max] = request.selectButtonRange ?? [1, 1];
        if (available.length === 0) {
          return { choiceId: request.choiceId, confirmed: false };
        }
        // Sort by card value if card buttons (e.g. Wugu Fengdeng)
        const sorted = [...available].sort((a, b) => {
          const va = a.card ? (CARD_KEEP_VALUE[a.card.name] ?? 4) : 1;
          const vb = b.card ? (CARD_KEEP_VALUE[b.card.name] ?? 4) : 1;
          return vb - va;
        });
        const count = Math.min(Math.max(min, 1), max, sorted.length);
        return {
          choiceId: request.choiceId,
          confirmed: true,
          buttonIds: sorted.slice(0, count).map((b) => b.id),
        };
      }

      case "chooseCard": {
        const [min, max] = request.selectCardRange ?? [1, 1];
        const candIds = request.candidateCardIds ?? [];
        if (candIds.length < min) {
          return { choiceId: request.choiceId, confirmed: false };
        }
        if (!request.forced && request.prompt.includes("观星")) {
          // Put nothing on bottom or simple heuristic
          return { choiceId: request.choiceId, confirmed: false };
        }
        if (!request.forced && request.prompt.includes("贯石斧")) {
          return { choiceId: request.choiceId, confirmed: false };
        }
        const allCards = [...player.getCards("he")];
        const candidateCards = candIds
          .map((id) => allCards.find((c) => c.cardId === id))
          .filter((c): c is CardEntity => Boolean(c));

        // Sort ascending by keep value (discard least valuable cards)
        const sortedIds =
          candidateCards.length === candIds.length
            ? [...candidateCards]
                .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
                .map((c) => c.cardId)
            : candIds;

        const pickCount = Math.min(Math.max(min, 1), max, sortedIds.length);
        if (!request.forced && pickCount === 0) {
          return { choiceId: request.choiceId, confirmed: false };
        }
        return {
          choiceId: request.choiceId,
          confirmed: true,
          cardIds: sortedIds.slice(0, pickCount),
        };
      }

      case "chooseTarget": {
        const [min, max] = request.selectTargetRange ?? [1, 1];
        const candIds = request.candidateTargetIds ?? [];
        const cands = candIds
          .map((id) => match.players.find((p) => p.playerId === id))
          .filter((p): p is PlayerEntity => Boolean(p));

        if (cands.length < min) {
          return { choiceId: request.choiceId, confirmed: false };
        }

        const isHelpfulPrompt =
          request.prompt.includes("回复") ||
          request.prompt.includes("仁德") ||
          request.prompt.includes("遗计") ||
          request.prompt.includes("结姻") ||
          request.prompt.includes("青囊");

        const sorted = [...cands].sort((a, b) => {
          const attA = this.getAttitude(player, a, match);
          const attB = this.getAttitude(player, b, match);
          if (isHelpfulPrompt) {
            return attB - attA || a.hp - b.hp;
          }
          // Hostile: prefer lowest attitude, then lowest HP
          return attA - attB || a.hp - b.hp;
        });

        if (!request.forced) {
          const best = sorted[0]!;
          const att = this.getAttitude(player, best, match);
          if (isHelpfulPrompt && att <= 0) {
            return { choiceId: request.choiceId, confirmed: false };
          }
          if (!isHelpfulPrompt && att > 0) {
            return { choiceId: request.choiceId, confirmed: false };
          }
        }

        const count = Math.min(Math.max(min, 1), max, sorted.length);
        return {
          choiceId: request.choiceId,
          confirmed: true,
          targetIds: sorted.slice(0, count).map((p) => p.playerId),
        };
      }

      case "chooseToRespond": {
        const candIds = request.candidateCardIds ?? [];
        if (candIds.length > 0) {
          return {
            choiceId: request.choiceId,
            confirmed: true,
            cardIds: [candIds[0]!],
          };
        }
        const skills = request.candidateSkills ?? [];
        if (skills.length > 0) {
          return {
            choiceId: request.choiceId,
            confirmed: true,
            skill: skills[0],
          };
        }
        return { choiceId: request.choiceId, confirmed: false };
      }

      case "chooseToUse":
      case "chooseCardTarget": {
        return this.choosePhaseUseAction(player, request, match);
      }

      default:
        return { choiceId: request.choiceId, confirmed: false };
    }
  }

  private choosePhaseUseAction(
    player: PlayerEntity,
    request: ChoiceRequest,
    match: MatchEngineApi
  ): ChoiceResponse {
    const hand = player.cardsForPlay().map(c=>{
      const snap=player.cardForOwner(c);
      return snap.viewAs ? new CardEntity({...snap,name:snap.viewAs,nature:snap.viewAsNature,type:snap.viewAs==="sha"?"basic":c.type}) : c;
    });
    const allowedCardIds = new Set(request.candidateCardIds ?? []);
    const usableCards = hand.filter((c) => allowedCardIds.has(c.cardId));

    // 1. Heal self if injured with Tao
    const tao = usableCards.find((c) => c.name === "tao");
    if (tao && player.hp < player.maxHp) {
      return {
        choiceId: request.choiceId,
        confirmed: true,
        cardIds: [tao.cardId],
      };
    }

    // 2. Card draw tricks (Wuzhong, Wugu)
    const wuzhong = usableCards.find((c) => c.name === "wuzhong");
    if (wuzhong) {
      return { choiceId: request.choiceId, confirmed: true, cardIds: [wuzhong.cardId] };
    }

    // 3. Equip useful equipment
    const equip = usableCards.find((c) => c.type === "equip");
    if (equip) {
      const existingSameSlot = player.getCards("e").find((e) => e.subtype === equip.subtype);
      if (!existingSameSlot) {
        return { choiceId: request.choiceId, confirmed: true, cardIds: [equip.cardId] };
      }
    }

    // 4. Taoyuan if injured allies > injured enemies
    const taoyuan = usableCards.find((c) => c.name === "taoyuan");
    if (taoyuan) {
      let score = 0;
      for (const p of match.alivePlayers) {
        if (p.hp < p.maxHp) {
          score += this.getAttitude(player, p, match) > 0 ? 1 : -1;
        }
      }
      if (score > 0) {
        return { choiceId: request.choiceId, confirmed: true, cardIds: [taoyuan.cardId] };
      }
    }

    // 4b. Yingbian draw / sustain tricks (dongzhuxianji, suijiyingbian)
    const ybDraw = usableCards.find((c) => c.name === "dongzhuxianji" || c.name === "suijiyingbian");
    if (ybDraw) {
      return { choiceId: request.choiceId, confirmed: true, cardIds: [ybDraw.cardId] };
    }

    // 5. Offensive single-target tricks & Yingbian offensive tricks
    const enemies = match.alivePlayers
      .filter((p) => p !== player && this.getAttitude(player, p, match) < 0)
      .sort((a, b) => a.hp - b.hp);

    const trickNames = [
      "lebu",
      "bingliang",
      "shunshou",
      "guohe",
      "zhujinqiyuan",
      "chuqibuyi",
      "shuiyanqijunx",
      "huogong",
      "juedou",
    ];
    for (const tName of trickNames) {
      const card = usableCards.find((c) => c.name === tName);
      if (!card) continue;
      const target = enemies.find((e) => {
        if (!match.canTarget(card, player, e)) return false;
        if ((tName === "shunshou" || tName === "guohe" || tName === "zhujinqiyuan") && e.getCards("hej").length === 0) return false;
        if ((tName === "huogong" || tName === "chuqibuyi") && e.getCards("h").length === 0) return false;
        if (tName === "lebu" && e.getCards("j").some((j) => j.name === "lebu")) return false;
        if (tName === "bingliang" && e.getCards("j").some((j) => j.name === "bingliang")) return false;
        return true;
      });
      if (target) {
        return { choiceId: request.choiceId, confirmed: true, cardIds: [card.cardId], targetIds: [target.playerId] };
      }
    }

    // 6. AoE tricks (nanman, wanjian, chiling) if enemies >= allies
    const aoe = usableCards.find((c) => c.name === "nanman" || c.name === "wanjian" || c.name === "chiling");
    if (aoe && enemies.length > 0) {
      let allyCount = 0;
      for (const p of match.alivePlayers) {
        if (p !== player && this.getAttitude(player, p, match) > 0) allyCount++;
      }
      if (enemies.length >= allyCount) {
        return { choiceId: request.choiceId, confirmed: true, cardIds: [aoe.cardId] };
      }
    }

    // 7. Jiu before Sha if an enemy is in range
    const shaCard = usableCards.find((c) => c.name === "sha");
    const shaTarget = shaCard ? enemies.find((e) => match.canTarget(shaCard, player, e)) : undefined;
    const jiuCard = usableCards.find((c) => c.name === "jiu");
    if (jiuCard && shaTarget) {
      return { choiceId: request.choiceId, confirmed: true, cardIds: [jiuCard.cardId] };
    }

    // 8. Use Sha on weakest enemy in range
    if (shaCard && shaTarget) {
      return {
        choiceId: request.choiceId,
        confirmed: true,
        cardIds: [shaCard.cardId],
        targetIds: [shaTarget.playerId],
      };
    }

    // 9. Recast tiesuo if no better plays
    const tiesuo = usableCards.find((c) => c.name === "tiesuo");
    if (tiesuo) {
      return { choiceId: request.choiceId, confirmed: true, cardIds: [tiesuo.cardId], targetIds: [] };
    }

    // 10. Active skills (pick first usable skill if any)
    const skills = request.candidateSkills ?? [];
    if (skills.length > 0) {
      return { choiceId: request.choiceId, confirmed: true, skill: skills[0]! };
    }

    // Never self-play "du"
    return { choiceId: request.choiceId, confirmed: false };
  }
}
