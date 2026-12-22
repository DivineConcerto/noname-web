// Scoped microbenchmark, not concurrent-room capacity or a browser frame-rate measurement.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { GameContext, PlayerEntity, buildDeck, projectClientGameState, projectClientGameStates } from "../packages/engine/dist/index.js";
const ctx=new GameContext({roomId:"benchmark"});
const deck=buildDeck(["standard","extra","yingbian"]);
const ids=[];
for(let i=0;i<8;i++) {
  const p=ctx.game.addPlayer(new PlayerEntity({playerId:"p"+i,nickname:"Seat "+i,seatIndex:i,identity:i===0?"zhu":i===7?"nei":"fan"}));
  ids.push(p.playerId);for(let j=0;j<5;j++)p.addHandCard(deck.pop());
  p.addEquipCard(deck.pop());p.skills.push("a","b","c");
}
for(let i=0;i<52;i++)ctx.ui.discardPile.appendChild(deck.pop());
for(const c of deck)ctx.ui.cardPile.appendChild(c);
const separate=()=>new Map(ids.map(id=>[id,projectClientGameState(ctx,id)]));
const shared=()=>projectClientGameStates(ctx,ids);
assert.deepStrictEqual(shared(),separate()); // including all private hands/identities
const ops=2000, rounds=9;
const run=(fn)=>{const start=performance.now(); let x=0;for(let i=0;i<ops;i++)x+=fn().size;assert.equal(x,ops*8);return performance.now()-start;};
run(separate);run(shared);
const first=[],second=[];
for(let i=0;i<rounds;i++) {
  if (i%2===0) {first.push(run(separate));second.push(run(shared));} else {second.push(run(shared));first.push(run(separate));}
}
const med=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const a=med(first),b=med(second);
console.log(JSON.stringify({node:process.version,seats:ids.length,iterationsPerRound:ops,rounds,legacyPerViewerMs:+a.toFixed(2),batchedPerRoomMs:+b.toFixed(2),speedup:+(a/b).toFixed(2)},null,2));
