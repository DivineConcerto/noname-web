import { describe, expect, it } from "vitest";
import type { ChoiceRequest, ChoiceResponse } from "@noname/protocol";
import { ChoiceBridge, defaultFallbackChoice } from "../bridge/choice-bridge.js";
import { ALL_CHARACTER_BY_ID } from "../packs/index.js";
import { GameContext } from "../runtime/context.js";
import { CardEntity, PlayerEntity, type CardInit } from "../runtime/entities.js";
import { IdentityMatch } from "./identity-match.js";

function card(cardId: string, name = "sha", suit: CardInit["suit"] = "spade", extended: Partial<CardInit> = {}) {
  return new CardEntity({cardId,name,suit,number:7,type:"basic",...extended});
}
function equip(id:string,name:string,subtype:string) {return card(id,name,"club",{type:"equip",subtype});}
const play = (r:ChoiceRequest, fields:Partial<ChoiceResponse>={})=>({choiceId:r.choiceId,confirmed:true,...fields});
const first = (r:ChoiceRequest)=>defaultFallbackChoice({...r,forced:true});
function table(selected: (req: ChoiceRequest) => ChoiceResponse = defaultFallbackChoice, deck: CardEntity[] = []) {
  const ctx = new GameContext({roomId:"skill-compat"});
  const log: ChoiceRequest[] = [];
  const players = ["a","b","c","d","e"].map((id,i)=>ctx.game.addPlayer(new PlayerEntity({
    playerId:id,seatIndex:i,nickname:id,isAI:false,identity:i===0?"zhu":i===2?"zhong":"fan",identityShown:true,
  })));
  const bridge = new ChoiceBridge({dispatchToHuman:(uid,req)=>{
    log.push(req);const res = bridge.submitHumanResponse(uid,selected(req));
    if (!res.accepted) throw new Error(`bad test choice: ${res.reason}`);
  }});
  const match = new IdentityMatch({ctx,bridge});
  const ps=players as [PlayerEntity,PlayerEntity,PlayerEntity,PlayerEntity,PlayerEntity];
  match.setupDeck(deck);
  ctx._status.phase="phaseUse";
  ctx._status.currentPlayer=ps[0];
  return {ctx,match,ps,log};
}
function asCharacter(match:IdentityMatch,p:PlayerEntity,id:string) {
  match.applyCharacter(p,ALL_CHARACTER_BY_ID[id]!,4);
}
function phases(match:IdentityMatch) {
  return match as unknown as {
    resolvePhaseUse(p:PlayerEntity):Promise<void>;
    runPhase(p:PlayerEntity, phase:"phaseZhunbei", fn:()=>Promise<void>):Promise<void>;
  };
}

describe("actual cards, conversions, rescue and global skills",()=>{
  it("Wolong uses Kanpo in the real counter chain, consuming a selected black material once",async()=>{
    const black=card("black"), red=card("red","sha","heart"), counter=card("counter","wuxie","club",{type:"trick"});
    const trick=card("draw","wuzhong","heart",{type:"trick"});
    const {ps:[a,b,c],match,ctx,log}=table(r=>{
      if(r.candidateSkills?.includes("kanpo") && r.playerId==="b")return play(r,{skill:"kanpo"});
      if(r.kind==="chooseCard" && r.prompt.includes("看破"))return play(r,{cardIds:["black"]});
      if(r.candidateCardIds?.includes("counter"))return play(r,{cardIds:["counter"]});
      return defaultFallbackChoice(r);
    },[card("top"),card("second"),black,red,counter,trick]);
    asCharacter(match,b,"wolong");b.addHandCard(black);b.addHandCard(red);c.addHandCard(counter);a.addHandCard(trick);
    await match.useCard(a,trick,[a]);
    expect(a.getCards("h").map(c=>c.cardId)).toEqual(["top","second"]);
    expect(b.getCards("h")).toEqual([red]);
    expect(log.find(r=>r.kind==="chooseCard"&&r.prompt.includes("看破"))?.candidateCardIds).toEqual(["black"]);
    expect(ctx.getDiscardPileCards()).toEqual([black,counter,trick]);
    expect(match.auditCardConservation()).toMatchObject({totalExpected:6,totalFound:6,duplicateIds:[],missingIds:[]});
    const counterUsed=ctx.visualEvents.filter(e=>e.type==="use_card"&&e.card.name==="wuxie");
    expect(counterUsed).toHaveLength(2);
    expect(counterUsed[0]).toMatchObject({playerId:"b",skill:"kanpo",card:{suit:"spade",number:7}});
  });

  it("does not start off-turn-only Jijiu on Huatuo's own turn, but uses the red material off turn",async()=>{
    const red=equip("red","chitu","equip4");red.suit="heart";
    const {ps:[a,b],match,ctx,log}=table(r=>r.candidateSkills?.includes("jijiu")?play(r,{skill:"jijiu"}):first(r),[red]);
    asCharacter(match,a,"huatuo");a.addEquipCard(red);
    expect((await match.askChooseToRespond(a,"tao","自己的回合")).responded).toBe(false);
    expect(log).toHaveLength(0);
    ctx._status.currentPlayer=b;
    const response=await match.askChooseToRespond(a,"tao","别人的回合");
    expect(response).toMatchObject({responded:true,card:{name:"tao",suit:"heart"},rawCards:[red]});
    expect(a.getCards("e")).toHaveLength(0);
    expect(ctx.getDiscardPileCards()).toEqual([red]);
  });

  it("Dong can use Jiuchi to save himself without charging the normal phase wine quota",async()=>{
    const material=card("wine","shan");
    const {ps:[a,b],match,log}=table(r=>r.candidateSkills?.includes("jiuchi")?play(r,{skill:"jiuchi"}):first(r),[material]);
    asCharacter(match,b,"dongzhuo");b.hp=1;b.jiuUsedThisTurn=1;b.addHandCard(material);
    await match.damage(b,1,a);
    expect([b.alive,b.hp,b.jiuUsedThisTurn,b.jiuActive]).toEqual([true,1,1,false]);
    expect(log[0]?.candidateSkills).toEqual(["jiuchi"]);
    expect(b.getCards("h")).toHaveLength(0);
  });

  it("both 龙胆 subskills remain selectable, including a material stored in 木牛流马",async()=>{
    const ox=equip("ox","muniu","equip5"), stored=card("held","sha"), shan=card("spare","shan","heart");
    const {ps:[a,b],match,ctx}=table(r=>{
      if(r.candidateSkills?.includes("longdan_shan"))return play(r,{skill:"longdan_shan"});
      if(r.candidateSkills?.includes("longdan_sha"))return play(r,{skill:"longdan_sha"});
      return first(r);
    },[ox,stored,shan]);
    asCharacter(match,a,"zhaoyun");a.addEquipCard(ox);ox.appendChild(stored);a.addHandCard(shan);
    expect(match.hasSkill(a,"longdan_sha")).toBe(true);
    expect((await match.askChooseToRespond(a,"shan","响应杀")).card?.name).toBe("shan");
    expect((await match.askChooseToRespond(a,"sha","响应决斗")).card?.name).toBe("sha");
    expect(a.storedCards()).toEqual([]);
    expect(ctx.getDiscardPileCards()).toEqual([stored,shan]);
    expect(b.getCards("h")).toHaveLength(0);
  });

  it("Zhangba uses two cards, keeps their common color and is blocked by Renwang",async()=>{
    const one=card("one","shan"),two=card("two","sha","club");
    const pole=equip("pole","zhangba","equip1"),shield=equip("shield","renwang","equip2");
    const {ps:[a,b],ctx,match,log}=table(r=>{
      if(r.kind==="chooseToUse") return r.candidateSkills?.includes("equip_zhangba")?play(r,{skill:"equip_zhangba"}):defaultFallbackChoice(r);
      if(r.kind==="chooseTarget") return play(r,{targetIds:["b"]});
      return first(r);
    },[one,two,pole,shield]);
    a.addHandCard(one);a.addHandCard(two);a.addEquipCard(pole);b.addEquipCard(shield);
    await phases(match).resolvePhaseUse(a);
    expect(log.find(r=>r.kind==="chooseCard")?.selectCardRange).toEqual([2,2]);
    expect(ctx.getDiscardPileCards()).toEqual([one,two]);
    expect(b.hp).toBe(4);
  });

  it("preserves a declared elemental conversion across picking, use, cleanup and damage",async()=>{
    const mat=card("t","shan","heart");
    const {ps:[a,b],ctx,match}=table(r=>r.kind==="chooseToUse"
      ? r.candidateSkills?.includes("fire_conversion")?play(r,{skill:"fire_conversion"}):defaultFallbackChoice(r)
      : r.kind==="chooseTarget"?play(r,{targetIds:["b"]}):first(r),[mat]);
    a.addHandCard(mat);a.skills.push("fire_conversion");
    match.skills.register({id:"fire_conversion",name:"测试·属性",enable:["phaseUse"],selectCard:[1,1],viewAs:{name:"sha",nature:"fire"}});
    await phases(match).resolvePhaseUse(a);
    expect(b.hp).toBe(3);
    expect(ctx.visualEvents.find(e=>e.type==="damage")).toMatchObject({nature:"fire"});
    expect(ctx.getDiscardPileCards()).toEqual([mat]);
  });

  it("lets Qun offer once to the true Huangtian lord, without granting the option to another faction",async()=>{
    const shan=card("gift","shan","club"), lightning=card("second","shandian","heart",{type:"delay"});
    const {ps:[a,b,c],match}=table(first,[shan,lightning]);
    asCharacter(match,a,"zhangjiao");b.group="qun";c.group="shu";
    b.addHandCard(shan);b.addHandCard(lightning);
    expect(match.getPlayerSkills(c).find(s=>s.id==="huangtian_give")?.canActivate?.(match,c)).toBe(false);
    const candidate = () => match.skills.getActivePhaseUseSkills(b,match).find(s=>s.id==="huangtian_give");
    expect(candidate()).toBeDefined();
    await candidate()?.activate?.(match,b,[],[]);
    expect(a.getCards("h")).toEqual([shan]);
    expect(b.getCards("h")).toEqual([lightning]);
    expect(candidate()).toBeUndefined();
    a.identity="fan";
    expect(match.hasSkill(b,"huangtian_give")).toBe(false);
  });

  it("Hongyan changes the suit of an owned card or judgment, not the physical deck",async()=>{
    const heartJudgment=card("top","sha","spade"), material=card("att","sha","spade");
    const shield=equip("shield","renwang","equip2");
    const {ps:[a,b],match,ctx}=table(defaultFallbackChoice,[heartJudgment,material,shield]);
    asCharacter(match,a,"xiaoqiao");
    const judged=await match.judge(a,"红颜验收",c=>c.suit === "heart");
    expect(judged).toMatchObject({success:true,card:{cardId:"top",suit:"spade"},suit:"heart"});
    a.addHandCard(material);b.addEquipCard(shield);
    await match.useCard(a,material,[b]);
    expect(b.hp).toBe(3);expect(material.suit).toBe("spade");
    expect(ctx.visualEvents.find(e=>e.type==="use_card")).toMatchObject({card:{suit:"heart"}});
  });

  it("puts unique Buqu ranks onto the public general plate and discards them on death",async()=>{
    const firstCard=card("u","sha","spade",{number:7}), second=card("v","sha","club",{number:7});
    const {ps:[a,b],match,ctx}=table(defaultFallbackChoice,[firstCard,second]);
    asCharacter(match,b,"zhoutai");b.hp=1;
    await match.damage(b,1,a);
    expect(b.hp).toBe(1);
    expect(b.getExpansionCards("buqu")).toEqual([firstCard]);
    expect(b.getPublicMarks().buqu).toBe(1);
    expect(match.auditCardConservation().zoneCounts.expansions).toBe(1);
    await match.damage(b,1,null);
    expect(b.alive).toBe(false);
    expect(ctx.getDiscardPileCards()).toEqual([second,firstCard]);
    expect(match.auditCardConservation()).toMatchObject({totalExpected:2,totalFound:2,missingIds:[],duplicateIds:[]});
  });

  it("accumulates real Tian on losses, awakens Zaoxian and spends one plate card on Jixi",async()=>{
    const good=[card("t1"),card("t2","shan","club"),card("t3","sha","diamond")];
    const drops=[card("h1"),card("h2"),card("h3")], loot=card("loot","jiu","club");
    const {ps:[a,b,c],match,ctx}=table(first,[...good,...drops,loot]);
    asCharacter(match,b,"dengai");c.addHandCard(loot);
    for(const h of drops){b.addHandCard(h);await match.discard(b,[h]);}
    expect(b.getExpansionCards("tian")).toEqual(good);
    expect(b.getPublicMarks().tian).toBe(3);
    expect(match.getDistance(b,c)).toBe(1);
    await phases(match).runPhase(b,"phaseZhunbei",async()=>{});
    expect(b.maxHp).toBe(3);
    const jixi=match.getPlayerSkills(b).find(s=>s.id==="jixi");
    expect(jixi).toBeDefined();
    await jixi?.activate?.(match,b,[],[]);
    expect(b.getExpansionCards("tian")).toHaveLength(2);
    expect(b.getCards("h")).toEqual([loot]);
    expect(ctx.getDiscardPileCards()).toContain(good[0]);
    expect(match.auditCardConservation().missingIds).toEqual([]);
    expect(a.hp).toBe(4);
  });
});

describe("ordered prompts, targeting, armor and blocking",()=>{
  it("redirects Liuli to a legal fresh target even outside the attacker’s ordinary range",async()=>{
    const attack=card("sha"), cost=card("cost","tao");
    const {ps:[a,b,c],ctx,match,log}=table(r=>r.kind==="chooseTarget"?play(r,{targetIds:["c"]}):first(r),[attack,cost]);
    asCharacter(match,b,"daqiao");a.addHandCard(attack);b.addHandCard(cost);
    expect(match.canTarget(attack,a,c)).toBe(false);
    await match.useCard(a,attack,[b]);
    expect(b.hp).toBe(3);
    expect(c.hp).toBe(3);
    expect(log.find(r=>r.kind==="chooseTarget")?.candidateTargetIds).toEqual(["c"]);
    expect(ctx.getDiscardPileCards()).toContain(cost);
  });

  it("preserves selection order for Lijian and never offers the counterspell for this Duel",async()=>{
    const cost=card("cost","shan");
    const wuxie=card("wx","wuxie","club",{type:"trick"});
    const {ps:[a,b,c,d],match,log,ctx}=table(r=>{
      if(r.kind==="chooseTarget")return play(r,{targetIds:["c","b"]});
      return first(r);
    },[cost,wuxie]);
    asCharacter(match,a,"diaochan");a.addHandCard(cost);d.addHandCard(wuxie);
    const skill=match.getPlayerSkills(a).find(s=>s.id==="lijian");
    await skill?.activate?.(match,a,[],[]);
    expect(c.hp).toBe(3);expect(b.hp).toBe(4);expect(d.getCards("h")).toEqual([wuxie]);
    expect(log.filter(r=>r.prompt.includes("无懈可击"))).toHaveLength(0);
    expect(ctx.visualEvents.find(e=>e.type==="use_card")).toMatchObject({playerId:"b",targetIds:["c"],skill:"lijian"});
  });

  it("uses one Bagua or Bazhen result per real dodge, and skips armor when ignored",async()=>{
    for(const bazhen of [false,true]) {
      const result=card("judge","sha","heart"), shield=equip("bagua","bagua","equip2");
      const {ps:[a,b],match,ctx,log}=table(first,[result,shield]);
      if(bazhen) asCharacter(match,b,"wolong");
      else b.addEquipCard(shield);
      expect((await match.askChooseToRespond(b,"shan","闪",true)).responded).toBe(false);
      expect(log).toHaveLength(0);
      let dodges=0;
      match.skills.register({id:"seen",name:"测试闪",forced:true,trigger:{player:"useShan"},content:()=>{dodges++;}});
      b.skills.push("seen");
      expect((await match.askChooseToRespond(b,"shan","闪")).card?.name).toBe("shan");
      expect(dodges).toBe(1);
      expect(ctx.visualEvents.filter(e=>e.type==="judge")).toHaveLength(1);
      expect(a.hp).toBe(4);
    }
  });

  it("Hujia requests genuine Wei assistance and honors the ally’s own material",async()=>{
    const dodge=card("shan","shan","diamond");
    const {ps:[a,b,c],match,ctx,log}=table(r=>r.kind==="chooseBool"?first(r):
      (r.candidateCardIds?.includes("shan")?play(r,{cardIds:["shan"]}):defaultFallbackChoice(r)),[dodge]);
    asCharacter(match,a,"caocao");b.group="wei"; c.group="shu"; b.addHandCard(dodge);
    expect((await match.askChooseToRespond(a,"shan","闪")).card).toBe(dodge);
    expect(log.map(r=>r.playerId)).toEqual(["a","b"]);
    expect(ctx.getDiscardPileCards()).toEqual([dodge]);
  });

  it("black-light armor blocks multiple targets without exempting any other target",async()=>{
    const attack=card("sha","sha","heart"), long=equip("pole","fangtian","equip1"), armor=equip("armor","heiguangkai","equip2");
    const {ps:[a,b,c],match}=table(defaultFallbackChoice,[attack,long,armor]);
    b.addEquipCard(armor);a.addEquipCard(long);a.addHandCard(attack);
    await match.useCard(a,attack,[b,c],{unrespondable:true});
    expect([b.hp,c.hp]).toEqual([4,3]);
  });

  it("Tongque opens only the first applicable printed Yingbian effect for its owner",async()=>{
    const a1=card("atk1","sha","spade",{yingbianTags:["yingbian_canqu","yingbian_damage"]});
    const a2=card("atk2","sha","spade",{yingbianTags:["yingbian_canqu","yingbian_damage"]});
    const bell=equip("bell","tongque","equip5");
    const {ps:[a,b,c],match}=table(defaultFallbackChoice,[a1,a2,bell]);
    a.addEquipCard(bell);a.addHandCard(a1);a.addHandCard(a2);
    await match.useCard(a,a1,[b],{unrespondable:true});
    await match.useCard(a,a2,[c],{unrespondable:true});
    expect([b.hp,c.hp]).toEqual([2,3]);
  });

  it("Wansha only allows Dong or the dying character to save on Dong’s turn",async()=>{
    const forbidden=card("forbidden","tao","heart");
    const {ps:[a,b,c],match,log}=table(first,[forbidden]);
    a.skills.push("wansha");b.hp=1;c.addHandCard(forbidden);
    await match.damage(b,1,a);
    expect(b.alive).toBe(false);
    expect(c.getCards("h")).toEqual([forbidden]);
    expect(log.some(r=>r.playerId==="c"&&r.prompt.includes("濒死"))).toBe(false);
  });

  it("dispatches cross-seat trigger priority before seat order, then honors cancellation",async()=>{
    const {ps:[a,b,c],match,ctx}=table();
    const ran:string[]=[];
    const defs=[["lower",a,0],["higher",b,3],["same",c,3]] as const;
    for(const [id,p,priority] of defs) {
      p.skills.push(id);
      match.skills.register({id,name:id,trigger:{global:"custom"},forced:true,priority,content:(_m,e)=>{
        ran.push(id); if(id==="same")e.cancel();
      }});
    }
    const event=ctx.createEvent("custom",false);
    await match.skills.runTriggers("custom",event,match);
    expect(ran).toEqual(["higher","same"]);expect(event._cancelled).toBe(true);
  });
});

describe("individual parity follow-ups",()=>{
  it("Jiuyuan only adds healing for another Wu character’s Peach",async()=>{
    const {ps:[a,b],match}=table();
    asCharacter(match,a,"sunquan");a.hp=1;b.group="wu";
    await match.recover(a,1,b,"tao");expect(a.hp).toBe(3);
    a.hp=1;await match.recover(a,1,b);expect(a.hp).toBe(2);
  });
  it("Xingshang gets actual hand/equip after death is confirmed, not the judgment area",async()=>{
    const h=card("remain","sha"), gear=equip("gear","renwang","equip2"), judge=card("delay","lebu","club",{type:"delay"});
    const {ps:[a,b],match,ctx}=table(first,[h,gear,judge]);
    asCharacter(match,a,"caopi"); b.addHandCard(h);b.addEquipCard(gear);b.addJudgeCard(judge);
    await match.loseHp(b,b.hp);
    expect(b.alive).toBe(false);
    expect(a.getCards("h")).toEqual([h,gear]);
    expect(ctx.getDiscardPileCards()).toEqual([judge]);
  });
  it("Songwei asks the judged Wei player rather than the lord",async()=>{
    const j=card("black"), top=card("prize");
    const {ps:[a,b],match,log}=table(first,[j,top]);
    asCharacter(match,a,"caopi");b.group="wei";
    await match.judge(b,"颂威",()=>false);
    expect(log.some(r=>r.playerId==="b"&&r.prompt.includes("颂威"))).toBe(true);
    expect(a.getCards("h")).toEqual([top]);
  });
  it("Zhiti reduces the cap only for injured characters within the owner’s range",()=>{
    const {ps:[a,b,c],match}=table();
    asCharacter(match,a,"shen_zhangliao");b.hp=2;c.hp=2;
    expect(match.getMaxHandcard(b)).toBe(1);
    expect(match.getMaxHandcard(c)).toBe(2);
    b.hp=b.maxHp;expect(match.getMaxHandcard(b)).toBe(b.maxHp);
  });
  it("Jiushi can rescue without any hand cards, pays one flip, and restores by damage",async()=>{
    const {ps:[a,b],match}=table(r=>r.candidateSkills?.includes("jiushi")?play(r,{skill:"jiushi"}):first(r));
    asCharacter(match,b,"caozhi");b.hp=1;
    await match.damage(b,1,a);
    expect([b.alive,b.hp,b.turnedOver,b.getCards("h").length]).toEqual([true,1,true,0]);
    b.hp=2;await match.damage(b,1,a);
    expect([b.alive,b.hp,b.turnedOver]).toEqual([true,1,false]);
  });
  it("Faen watches other players link and turn face up, but not for unlink or face down",async()=>{
    const firstCard=card("a"),next=card("b");
    const {ps:[a,b],match}=table(first,[firstCard,next]);
    a.skills.push("faen");
    await match.link(b,true);await match.link(b,false);await match.turnOver(b);await match.turnOver(b);
    expect(b.getCards("h")).toEqual([firstCard,next]);
  });
  it("Chongzhen sees who attacked after Longdan converts and keeps the optional choice",async()=>{
    const atk=card("attack"), mat=card("material","sha","heart"), loot=card("other","wuzhong","club",{type:"trick"});
    const {ps:[a,b],match,log}=table(r=>r.candidateSkills?.includes("longdan_shan")?play(r,{skill:"longdan_shan"}):first(r),[atk,mat,loot]);
    asCharacter(match,b,"sp_zhaoyun");a.addHandCard(atk);a.addHandCard(loot);b.addHandCard(mat);
    await match.useCard(a,atk,[b]);
    expect(b.getCards("h")).toEqual([loot]);
    expect(log.some(r=>r.playerId==="b"&&r.prompt.includes("冲阵"))).toBe(true);
  });
  it("Jiaojin can pay with a chosen gear, not just the first item, against a man",async()=>{
    const firstGear=equip("r","renwang","equip2"), selected=equip("pole","qilin","equip1");
    const {ps:[a,b],match,ctx}=table(r=>r.prompt.includes("骄矜")?play(r,{cardIds:["pole"]}):first(r),[firstGear,selected]);
    asCharacter(match,b,"sunluban");b.addHandCard(firstGear);b.addEquipCard(selected);
    await match.damage(b,1,a);
    expect(b.hp).toBe(b.maxHp);expect(b.getCards("h")).toEqual([firstGear]);expect(ctx.getDiscardPileCards()).toEqual([selected]);
  });
  it("Qizhou derives effects from distinct suits and Fenwei only cancels chosen trick targets",async()=>{
    const eqs=[equip("1","qilin","equip1"),equip("2","renwang","equip2"),equip("3","jueying","equip3"),equip("4","chitu","equip4")];
    for (const [i,suit] of (["spade","club","heart","diamond"] as const).entries()) eqs[i]!.suit=suit;
    const trick=card("trick","nanman","club",{type:"trick"});
    const {ps:[a,b,c],match}=table(r=>r.prompt.includes("奋威")?play(r,{targetIds:["b"]}):defaultFallbackChoice(r),[...eqs,trick]);
    asCharacter(match,a,"heqi");for (const e of eqs) a.addEquipCard(e);
    a.hp=2;
    expect(match.getMaxHandcard(a)).toBe(a.maxHp);
    a.addHandCard(trick);await match.useCard(a,trick,[b,c]);
    expect([b.hp,c.hp]).toEqual([4,3]);expect(a.usedLimitedSkills.has("qizhou_fenwei")).toBe(true);
  });
  it("Danlao excludes only its owner and draws before an arrow’s response stage",async()=>{
    const attack=card("attack","wanjian","club",{type:"trick"}), top=card("prize","sha");
    const {ps:[a,b,c],match,log}=table(r=>r.kind==="chooseBool"?first(r):defaultFallbackChoice(r),[top,attack]);
    b.skills.push("danlao");a.addHandCard(attack);
    await match.useCard(a,attack,[b,c]);
    expect(b.getCards("h")).toEqual([top]);expect([b.hp,c.hp]).toEqual([4,3]);
    expect(log.some(r=>r.playerId==="b"&&r.prompt.includes("啖酪"))).toBe(true);
  });
  it("Juyi awakens even at full health and subsequent Weizhong draws after max HP changes",async()=>{
    const material=Array.from({length:10},(_,i)=>card("c"+i));
    const {ps:[a],match}=table(first,material);
    asCharacter(match,a,"zhugedan");a.hp=a.maxHp=6;
    await phases(match).runPhase(a,"phaseZhunbei",async()=>{});
    expect(a.getCards("h")).toHaveLength(6);
    expect(match.hasSkill(a,"benghuai")).toBe(true);
    await match.changeMaxHp(a,1);
    expect([a.maxHp,a.getCards("h").length]).toEqual([7,7]);
  });
  it("Chouhai increases cardless damage even when it was not caused by a Sha",async()=>{
    const {ps:[a,b],match}=table();
    b.skills.push("chouhai");
    await match.damage(b,1,a,"fire");
    expect(b.hp).toBe(2);
  });
  it("Five Feathers changes an existing elemental Sha without changing real materials",async()=>{
    const f=equip("fan","wuxinghelingshan","equip1"), atk=card("fire","sha","spade",{nature:"fire"});
    const {ps:[a,b],match,ctx}=table(r=>r.controls?.includes("雷")?play(r,{control:"雷"}):first(r),[f,atk]);
    a.addEquipCard(f);a.addHandCard(atk);await match.useCard(a,atk,[b]);
    expect(ctx.visualEvents.find(e=>e.type==="damage")).toMatchObject({nature:"thunder"});
    expect(atk.nature).toBe("fire");
  });
  it("Heart Mirror’s optional protection consumes the item instead of lethal damage",async()=>{
    const mirror=equip("mirror","huxinjing","equip2");
    const {ps:[a,b],match,ctx}=table(first,[mirror]);
    b.hp=1;b.addEquipCard(mirror);await match.damage(b,1,a);
    expect(b.hp).toBe(1);expect(ctx.getDiscardPileCards()).toEqual([mirror]);
  });
  it("Map treasure makes the owner discard on equip and fills the hand on loss",async()=>{
    const map=equip("map","tianjitu","equip5"), other=card("h");
    const {ps:[a],match,ctx}=table(first,[map,other,...Array.from({length:5},(_,i)=>card("k"+i))]);
    a.addHandCard(other);await match.equipCard(a,map);
    expect(ctx.getDiscardPileCards()).toContain(other);
    await match.discard(a,[map]);
    expect(a.getCards("h")).toHaveLength(5);
  });
});
