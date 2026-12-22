import { describe, expect, it, vi } from "vitest";
import type { ChoiceRequest, ChoiceResponse } from "@noname/protocol";
import { ChoiceBridge, defaultFallbackChoice } from "../bridge/choice-bridge.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity } from "../runtime/entities.js";
import { STANDARD_CHARACTERS } from "../packs/characters/standard.js";
import { IdentityMatch } from "./identity-match.js";

const card = (id: string, name: string, suit: "club"|"heart"|"spade" = "club") => new CardEntity({ cardId:id, name, suit, number:7, type:"basic" });
function table(count = 5, decide: (r: ChoiceRequest) => ChoiceResponse = defaultFallbackChoice) {
  const ctx = new GameContext({roomId:"parity"});
  const ps = Array.from({length:count}, (_,n) => ctx.game.addPlayer(new PlayerEntity({
    playerId:"p"+n, nickname:"Seat "+n, seatIndex:n, isAI:true, identity:n===0?"zhu":"fan"
  })));
  const bridge = new ChoiceBridge({dispatchToHuman:()=>{},solveForAI:decide});
  const match = new IdentityMatch({ctx,bridge,characterPacks:["huo"]});
  return {ctx,ps,match,bridge};
}
type Phases = {
  resolveCardTargets(p:PlayerEntity,c:CardEntity,ts:PlayerEntity[]): Promise<PlayerEntity[]|null>;
  resolveJudgePhase(p:PlayerEntity): Promise<void>;
  runTurn(p:PlayerEntity): Promise<void>;
  isUsableHandCard(p:PlayerEntity,c:CardEntity): boolean;
};

describe("Upstream identity mode and card interactions",()=>{
  it("deals the lord to different seats; 2p roles are public and 4p lord has no extra HP",()=>{
    const {ps,match}=table(2);
    const random = vi.spyOn(Math,"random").mockReturnValue(0);
    try { match.assignIdentities(); } finally { random.mockRestore(); }
    expect(ps[1]!.identity).toBe("zhu"); expect(ps.every(p=>p.identityShown)).toBe(true);
    const lord=ps[1]!, c=STANDARD_CHARACTERS[0]!;
    match.applyCharacter(lord,c,4); expect(lord.maxHp).toBe(c.hp);
    match.applyCharacter(lord,c,5); expect(lord.maxHp).toBe(c.hp+1);
  });
  it("never assigns the same general twice when an eight-seat room uses only a small pack", async()=>{
    const {ps,match}=table(8);
    await match.chooseCharacters();
    expect(new Set(ps.map(p=>p.character)).size).toBe(8);
  });
  it("honors single-target card limits while retaining Fangtian's last-card exception", async()=>{
    const {ps,match}=table(3); const [a,b,c]=ps as [PlayerEntity,PlayerEntity,PlayerEntity];
    const attack=card("last","sha"); a.addHandCard(attack);
    const phases=match as unknown as Phases;
    expect(await phases.resolveCardTargets(a,attack,[b,c])).toEqual([b]);
    a.addEquipCard(new CardEntity({cardId:"pole",name:"fangtian",suit:"diamond",number:12,type:"equip",subtype:"equip1"}));
    expect(await phases.resolveCardTargets(a,attack,[b,c])).toEqual([b,c]);
  });
  it("resolves a converted delayed trick under its virtual name only while it is in judgment", async()=>{
    const {ctx,ps,match}=table(3); const [a,b]=ps as [PlayerEntity,PlayerEntity];
    const raw=card("material","sha"); a.addHandCard(raw);
    const virtual=new CardEntity({cardId:"virtual","name":"lebu",suit:"club",number:6,type:"delay"});
    await match.useCard(a,virtual,[b],{rawCards:[raw],skill:"guose"});
    expect(b.getCards("j")[0]?.viewAs).toBe("lebu");
    match.setupDeck([card("judge","shan","spade")]);
    await (match as unknown as Phases).resolveJudgePhase(b);
    expect(raw.viewAs).toBeUndefined(); expect(raw.parentNode).toBe(ctx.ui.discardPile);
    expect(ctx.visualEvents.some(e=>e.type==="log_text" && e.text.includes("跳过出牌"))).toBe(true);
  });
  it("offers concealed card backs for another hand; public table cards and the chosen material stay correct",async()=>{
    const offered:ChoiceRequest[]=[];
    const {ps,match}=table(3,r=>{
      offered.push(r); return {choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCards?.filter(c=>c.name==="hidden").slice(0,1).map(c=>c.cardId)};
    });
    const [a,b]=ps as [PlayerEntity,PlayerEntity]; const secret=card("private-id","tao"); b.addHandCard(secret);
    const eq=new CardEntity({cardId:"weapon",name:"zhuge",suit:"club",number:1,type:"equip",subtype:"equip1"}); b.addEquipCard(eq);
    const chosen=await match.askChooseCard(a,[secret,eq],[1,1],"取一张",true);
    expect(chosen).toEqual([secret]);
    const opts=offered[0]!; expect(opts.candidateCards?.find(c=>c.name==="hidden")?.number).toBe(0);
    expect(opts.candidateCardIds).not.toContain("private-id");
    expect(opts.candidateCards?.find(c=>c.cardId==="weapon")?.name).toBe("zhuge");
    await match.askChooseCard(a,[secret],[1,1],"再选",true);
    expect(offered[1]!.candidateCardIds![0]).not.toBe(opts.candidateCards!.find(c=>c.name==="hidden")!.cardId);
  });
  it("lets the caster nominate both the armed holder and the victim for Collateral",async()=>{
    const {ps,match}=table(3);const [a,b,c]=ps as [PlayerEntity,PlayerEntity,PlayerEntity];
    b.addEquipCard(new CardEntity({cardId:"eq",name:"zhuge",type:"equip",subtype:"equip1",suit:"club",number:1}));
    expect(await (match as unknown as Phases).resolveCardTargets(a,card("jd","jiedao"),[b,c])).toEqual([b,c]);
  });
  it("consumes armor for damage without changing direct HP loss",async()=>{
    const {ps,match}=table(); const p=ps[1]!;p.hujia=2;
    await match.damage(p,1,ps[0]!); expect([p.hp,p.hujia]).toEqual([4,1]);
    await match.loseHp(p,1); expect([p.hp,p.hujia]).toEqual([3,1]);
    await match.damage(p,2); expect([p.hp,p.hujia]).toEqual([2,0]);
  });
  it("allows a dying owner's own death trigger before removing the owner",async()=>{
    const {ps,match}=table();const dying=ps[2]!;let ran=false;
    match.skills.register({id:"on-death-test",name:"遗命",forced:true,trigger:{target:"dieBefore"},content:()=>{ran=true;}});
    dying.skills.push("on-death-test");
    await match.loseHp(dying,4);
    expect(ran).toBe(true);expect(dying.alive).toBe(false);
  });
  it("uses the Shu ally's real card exactly once when 激将 responds to a duel",async()=>{
    const {ps,match}=table(3,r=>r.kind==="chooseBool"?{choiceId:r.choiceId,confirmed:true,control:"确定"}:{choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCardIds?.slice(0,1)});
    const [lord,ally]=ps as [PlayerEntity,PlayerEntity]; lord.skills.push("jijiang");ally.group="shu";ally.identity="zhong";
    const supplied=card("ally-sha","sha");ally.addHandCard(supplied);
    const result=await match.askChooseToRespond(lord,"sha","决斗");expect(result.responded).toBe(true);
    expect(result.card).toBe(supplied);expect(ally.getCards("h")).toHaveLength(0);
  });
});

describe("private choices and physical vs represented cards",()=>{
  it("preserves the material, suit and number while 随机应变 copies an elemental attack this turn",async()=>{
    const {ps,match,ctx}=table(3);const [a,b]=ps as [PlayerEntity,PlayerEntity];
    const copy=card("copy","suijiyingbian","heart");a.addHandCard(copy);
    expect((match as unknown as Phases).isUsableHandCard(a,copy)).toBe(false);
    const fire=new CardEntity({cardId:"real-fire",name:"sha",suit:"diamond",number:6,nature:"fire",type:"basic"});a.addHandCard(fire);
    await match.useCard(a,fire,[b]); expect(b.hp).toBe(3);
    await match.useCard(a,copy,[b]); expect(b.hp).toBe(2);
    const used=ctx.visualEvents.filter(e=>e.type==="use_card").at(-1);
    expect(used).toMatchObject({card:{name:"sha",nature:"fire",suit:"heart",number:7,cardId:"copy"}});
    expect(copy.name).toBe("suijiyingbian");expect(copy.parentNode).toBe(ctx.ui.discardPile);
  });
  it("can play the copy as 闪 after responding with 闪, but cannot use it unprompted",async()=>{
    const {ps,match}=table(3,r=>({choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCardIds?.slice(0,1)}));
    const p=ps[0]!;p.addHandCard(card("real","shan"));const copy=card("copy","suijiyingbian");p.addHandCard(copy);
    expect((await match.askChooseToRespond(p,"shan","闪")).responded).toBe(true);
    expect((match as unknown as Phases).isUsableHandCard(p,copy)).toBe(false);
    expect((await match.askChooseToRespond(p,"shan","闪")).card?.name).toBe("shan");expect(p.getCards("h")).toHaveLength(0);
  });
  it("洞烛先机 lets the recipient privately order the top or send a seen card to the bottom",async()=>{
    const {ps,match,ctx}=table(3,r=>r.prompt.includes("牌堆底")?{choiceId:r.choiceId,confirmed:true,cardIds:["a"]}:defaultFallbackChoice(r));
    const p=ps[0]!;const deck=[card("a","shan"),card("b","tao"),card("c","sha"),card("d","sha")];match.setupDeck(deck);
    const trick=new CardEntity({cardId:"t",name:"dongzhuxianji",suit:"heart",number:7,type:"trick"});
    await match.useCard(p,trick,[p]);
    expect(p.getCards("h").map(c=>c.cardId)).toEqual(["b","c"]);expect(ctx.getDrawPileCards().map(c=>c.cardId)).toEqual(["d","a"]);
  });
  it("攻心 reveals the whole hand only in its own private prompt; only a heart is selectable and may be topdecked",async()=>{
    const seen:ChoiceRequest[]=[];
    const {ps,match,ctx}=table(3,r=>{
      seen.push(r);return r.kind==="chooseControl"?{choiceId:r.choiceId,confirmed:true,control:"置于牌堆顶"}:
        {choiceId:r.choiceId,confirmed:true,cardIds:["heart"]};
    });
    const [owner,target]=ps as [PlayerEntity,PlayerEntity];
    target.addHandCard(card("heart","tao","heart"));target.addHandCard(card("club","sha","club"));
    await match.inspectHandForGongxin(owner,target);
    expect(seen[0]?.playerId).toBe(owner.playerId);
    expect(seen[0]?.candidateCards).toHaveLength(2);expect(seen[0]?.candidateCardIds).toEqual(["heart"]);
    expect(ctx.getDrawPileCards()[0]?.cardId).toBe("heart");expect(target.getCards("h")[0]?.cardId).toBe("club");
  });
});

it("武神 compulsory conversion uses the red heart as ordinary unrespondable Sha without consuming normal Sha quota",async()=>{
  const {ctx,ps,match}=table(3,r=>({choiceId:r.choiceId,confirmed:true,cardIds:r.candidateCardIds?.slice(0,1)}));
  const [a,b]=ps as [PlayerEntity,PlayerEntity];a.skills.push("wushen");ctx._status.phase="phaseUse";ctx._status.currentPlayer=a;
  const heart=card("tao","tao","heart"),normal=card("other","sha");a.addHandCard(heart);a.addHandCard(normal);b.addHandCard(card("shan","shan"));
  expect(a.cardForOwner(heart).viewAs).toBe("sha");
  const targets=await (match as unknown as Phases).resolveCardTargets(a,heart,[a,b]);expect(targets).toEqual([b]);
  await match.useCard(a,heart,[b]);expect(b.hp).toBe(3);expect(b.getCards("h")).toHaveLength(1);
  expect((match as unknown as Phases).isUsableHandCard(a,normal)).toBe(true);expect(heart.name).toBe("tao");
});
