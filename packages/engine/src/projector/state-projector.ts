import type { ClientGameState, Identity, PublicPlayerState } from "@noname/protocol";
import type { GameContext } from "../runtime/context.js";
import type { PlayerEntity } from "../runtime/entities.js";

function projectPlayerPublic(
  player: PlayerEntity,
  viewerPlayerId: string | null,
  currentPlayerId: string | null
): PublicPlayerState {
  const isViewer = viewerPlayerId !== null && player.playerId === viewerPlayerId;
  const revealIdentity = player.identityShown || !player.alive || player.identity === "zhu" || isViewer;

  return {
    playerId: player.playerId,
    seatIndex: player.seatIndex,
    nickname: player.nickname,
    isAI: player.isAI,
    connected: player.connected,
    alive: player.alive,
    hp: player.hp,
    maxHp: player.maxHp,
    hujia: player.hujia,
    identity: revealIdentity ? player.identity : "unknown",
    identityShown: player.identityShown || !player.alive || player.identity === "zhu",
    character: player.character,
    character2: player.character2,
    group: player.group,
    sex: player.sex,
    handCount: player.getCards("h").length,
    equips: player.getCards("e").map((c) => c.toSnapshot()),
    judges: player.getCards("j").map((c) => c.toSnapshot()),
    marks: player.getPublicMarks(),
    skills: [...player.skills],
    linked: player.linked,
    turnedOver: player.turnedOver,
    jiuActive: player.jiuActive,
    isCurrentTurn: currentPlayerId === player.playerId,
  };
}

export function projectClientGameState(
  ctx: GameContext,
  viewerPlayerId: string | null
): ClientGameState {
  const currentPlayerId = ctx._status.currentPlayer?.playerId ?? null;
  const allPlayers = [...ctx.game.players, ...ctx.game.dead].sort(
    (a, b) => a.seatIndex - b.seatIndex
  );

  const viewer = viewerPlayerId ? ctx.game.getPlayerById(viewerPlayerId) ?? null : null;
  const discardCards = ctx.getDiscardPileCards();
  const recentDiscard = discardCards.slice(-5).map((c) => c.toSnapshot());

  const myIdentity: Identity | null = viewer ? viewer.identity : null;
  const myHand = viewer ? viewer.getCards("h").map((c) => viewer.cardForOwner(c)) : [];

  return {
    roomId: ctx.roomId,
    gameId: ctx.gameId,
    seq: ctx.seq,
    mode: ctx.mode,
    roundNumber: ctx._status.roundNumber,
    phase: ctx._status.phase,
    currentPlayerId,
    drawPileCount: ctx.getDrawPileCards().length,
    discardPileCount: discardCards.length,
    recentDiscard,
    players: allPlayers.map((p) => projectPlayerPublic(p, viewerPlayerId, currentPlayerId)),
    viewerPlayerId: viewer ? viewer.playerId : null,
    myHand,
    myStoredCards:viewer?.storedCards().map(c=>viewer.cardForOwner(c)) ?? [],
    myIdentity,
    winner: ctx._status.winner,
  };
}

/** Compute public piles and public seats once per broadcast. Only the viewer's
 * seat and hand differ; no private array is shared with another recipient. */
export function projectClientGameStates(ctx: GameContext, viewerIds: Iterable<string>): Map<string, ClientGameState> {
  const base = projectClientGameState(ctx, null);
  const out = new Map<string,ClientGameState>();
  for (const id of viewerIds) {
    const viewer = ctx.game.getPlayerById(id);
    if (!viewer) continue;
    out.set(id, { ...base, viewerPlayerId:id, myIdentity:viewer.identity,
      myHand:viewer.getCards("h").map(c=>viewer.cardForOwner(c)),
      myStoredCards:viewer.storedCards().map(c=>viewer.cardForOwner(c)),
      players:base.players.map(p=>p.playerId === id ? {...p, identity:viewer.identity} : p) });
  }
  return out;
}
