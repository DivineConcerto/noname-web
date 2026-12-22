// Deterministic, offline end-to-end matches. Run after pnpm build.
// Example: node scripts/soak.mjs 500 classic 1 (also supports full / curated).
import { performance } from "node:perf_hooks";
import {GameContext,IdentityAI,ChoiceBridge,PlayerEntity,IdentityMatch,CHARACTER_PACKS} from "../packages/engine/dist/index.js";
const count=Number(process.argv[2]??100), deck=process.argv[3]??"classic", first=Number(process.argv[4]??1);
if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(first)||first<1||!["classic","curated","full"].includes(deck)) throw new Error("Usage: node scripts/soak.mjs COUNT classic|full|curated FIRST_SEED");
const packs=deck==="full"?["yingbian-full"]:deck==="curated"?["standard","extra","yingbian"]:["standard","extra"];
const totals={zhu:0,fan:0,nei:0,draw:0};let maxRounds=0;const time=performance.now();const originalRandom=Math.random;
try {
  for(let seed=first;seed<first+count;seed++){
    let n=seed>>>0;Math.random=()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/0x100000000;};
    const ctx=new GameContext({roomId:"soak",gameId:"soak"}), ai=new IdentityAI();
    let match;const bridge=new ChoiceBridge({dispatchToHuman:()=>{},solveForAI:r=>ai.solveChoice(r,match)});
    const seats=[2,3,4,5,6,7,8][(seed-1)%7];
    for(let i=0;i<seats;i++) ctx.game.addPlayer(new PlayerEntity({playerId:"p"+i,seatIndex:i,nickname:"p"+i,isAI:true}));
    match=new IdentityMatch({ctx,ai,bridge,maxRounds:150,cardPacks:packs,characterPacks:Object.keys(CHARACTER_PACKS)});
    const winner=await match.start();
    const audit=match.auditCardConservation();
    if(!Object.hasOwn(totals,winner)||audit.missingIds.length||audit.duplicateIds.length||audit.totalFound!==audit.totalExpected)
      throw new Error("seed="+seed+", deck="+deck+", seats="+seats+", winner="+winner+", audit="+JSON.stringify(audit));
    totals[winner]++;maxRounds=Math.max(maxRounds,match.roundNumber);
  }
} finally {Math.random=originalRandom;}
console.log(JSON.stringify({deck,startingSeed:first,matches:count,seats:"2–8",winnerCounts:totals,maxRounds,elapsedSeconds:+((performance.now()-time)/1000).toFixed(2)},null,2));
