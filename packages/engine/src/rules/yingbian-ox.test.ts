import { describe,it,expect } from "vitest";
import type { ChoiceRequest,ChoiceResponse } from "@noname/protocol";
import { projectClientGameStates } from "../projector/state-projector.js";
import { buildDeck } from "../packs/index.js";
import { CardEntity,PlayerEntity } from "../runtime/entities.js";
import { GameContext } from "../runtime/context.js";
import { ChoiceBridge,defaultFallbackChoice } from "../bridge/choice-bridge.js";
import { IdentityMatch } from "./identity-match.js";
const card=(name:string,id:string,type:CardEntity["type"]="basic",tags?:string[])=>new CardEntity({
  name,cardId:id,suit:"club",number:4,type,yingbianTags:tags,...(type==="equip"?{subtype:name==="muniu"?"equip5":"equip2"}:{})
});
function setup(f:(r:ChoiceRequest)=>ChoiceResponse=defaultFallbackChoice) {
  const ctx=new GameContext({roomId:"rules"});const ps=Array.from({length:3},(_,n)=>ctx.game.addPlayer(new PlayerEntity({
    playerId:"p"+n,seatIndex:n,nickname:"p"+n,isAI:true,identity:n===0?"zhu":"fan"
  })));
  const match=new IdentityMatch({ctx,bridge:new ChoiceBridge({dispatchToHuman:()=>{},solveForAI:f})});
  return {ps,match,ctx};
}
describe("current reference decks, conditional effects and equipment zones",()=>{
  it("selects the independent 161-card Yingbian deck without appending standard or curated duplicates",()=>{
    const d=buildDeck(["standard","extra","yingbian","yingbian-full"]);
    expect(d).toHaveLength(161);expect(new Set(d.map(c=>c.cardId)).size).toBe(161);
    expect(d.filter(c=>c.name==="muniu")).toHaveLength(1);
    expect(d.filter(c=>c.name==="sha" && c.nature==="ice")).toHaveLength(5);
    expect(d.filter(c=>c.yingbianTags.length)).toHaveLength(29);
  });
  it("has an exact additional diamond-five in 军争, with real private cargo that moves and can respond",async()=>{
    expect(buildDeck(["extra"]).find(c=>c.name==="muniu")?.toSnapshot()).toMatchObject({suit:"diamond",number:5});
    const {ps,match,ctx}=setup(r=>r.kind==="chooseTarget"?{choiceId:r.choiceId,confirmed:true,targetIds:["p1"]}:
      {choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCardIds?.slice(0,1)});
    const [a,b,c]=ps as [PlayerEntity,PlayerEntity,PlayerEntity];
    const ox=card("muniu","ox","equip"),shan=card("shan","stored");
    match.setupDeck([ox,shan]); a.addEquipCard(ox);a.addHandCard(shan);
    await match.storeInWoodenOx(a);
    const views=projectClientGameStates(ctx,[a.playerId,b.playerId,c.playerId]);
    expect(views.get(a.playerId)?.myStoredCards).toEqual([]);
    expect(views.get(b.playerId)?.myStoredCards?.[0]?.cardId).toBe("stored");
    expect(JSON.stringify(views.get(c.playerId))).not.toContain('"stored"');
    expect(b.getCards("h")).toHaveLength(0);expect(match.auditCardConservation().zoneCounts.stored).toBe(1);
    const res=await match.askChooseToRespond(b,"shan","请出闪");
    expect(res.responded).toBe(true);expect(shan.parentNode).toBe(ctx.ui.discardPile);expect(match.auditCardConservation().totalFound).toBe(2);
  });
  it("stealing the ox drops its contents without adding them to the recipient hand",async()=>{
    const {ps,match,ctx}=setup();const [a,b]=ps as [PlayerEntity,PlayerEntity];
    const ox=card("muniu","ox","equip"),cargo=card("shan","cargo");match.setupDeck([ox,cargo]);a.addEquipCard(ox);ox.appendChild(cargo);
    await match.gain(b,[ox],a);expect(cargo.parentNode).toBe(ctx.ui.discardPile);expect(b.getCards("h")).toEqual([ox]);
    expect(match.auditCardConservation()).toMatchObject({totalExpected:2,totalFound:2,duplicateIds:[],missingIds:[]});
  });
  it("界鬼才 using an equipped ox drains the cargo even when used as a replacement judgment (seed 870 regression)",async()=>{
    const {ps,match,ctx}=setup(r=>r.kind==="chooseBool"?{choiceId:r.choiceId,confirmed:true,control:"确定"}:
      {choiceId:r.choiceId,confirmed:true,cardIds:["ox"]});
    const p=ps[0]!;p.skills.push("re_guicai");
    const ox=card("muniu","ox","equip"),cargo=card("shan","cargo"),top=card("tao","judge");
    match.setupDeck([top,ox,cargo]);p.addEquipCard(ox);ox.appendChild(cargo);
    const j=await match.judge(p,"regression",()=>true);
    expect(j.card).toBe(ox);expect(cargo.parentNode).toBe(ctx.ui.discardPile);
    expect(match.auditCardConservation()).toMatchObject({totalExpected:3,totalFound:3,missingIds:[],duplicateIds:[]});
  });
  it("applies empty-hand +damage and denies 黑光铠 immunity to a single-target attack",async()=>{
    const {ps,match}=setup();const [a,b]=ps as [PlayerEntity,PlayerEntity];
    b.addEquipCard(card("heiguangkai","armor","equip")); const sha=card("sha","x","basic",["yingbian_kongchao","yingbian_damage"]);
    a.addHandCard(sha);await match.useCard(a,sha,[b]);expect(b.hp).toBe(2);
    const other=card("sha","y");a.addHandCard(other);await match.useCard(a,other,[b,ps[2]!]);expect(b.hp).toBe(2);expect(ps[2]!.hp).toBe(3);
  });
  it("with 铜雀 the first tagged card can hit, but the treasure never suppresses untagged counterspells",async()=>{
    const {ps,match}=setup(r=>r.kind==="chooseToRespond"?{choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCardIds?.slice(0,1)}:defaultFallbackChoice(r));
    const [a,b]=ps as [PlayerEntity,PlayerEntity];
    a.addEquipCard(new CardEntity({name:"tongque",cardId:"q",type:"equip",subtype:"equip5",suit:"club",number:13}));
    b.addHandCard(card("shan","dodge"));const sha=card("sha","hit","basic",["yingbian_canqu","yingbian_hit"]);a.addHandCard(sha);
    await match.useCard(a,sha,[b]);expect(b.hp).toBe(3);expect(b.getCards("h")).toHaveLength(1);
    b.addHandCard(card("wuxie","counter","trick"));b.identity="fan";
    expect(await match.askWuxie("guohe",a,b)).toBe(true);
  });
  it("responding with a gain-tagged 闪 retrieves the physical attack instead of also discarding it",async()=>{
    const {ps,match}=setup(r=>r.kind==="chooseToRespond"?{choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCardIds?.slice(0,1)}:defaultFallbackChoice(r));
    const [a,b]=ps as [PlayerEntity,PlayerEntity];b.hp=1;
    const sha=card("sha","orig"), shan=card("shan","def","basic",["yingbian_canqu","yingbian_gain"]);a.addHandCard(sha);b.addHandCard(shan);
    await match.useCard(a,sha,[b]);expect(b.hp).toBe(1);expect(b.getCards("h")).toEqual([sha]);
  });
});
