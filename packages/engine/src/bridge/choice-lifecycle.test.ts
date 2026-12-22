import {describe,it,expect,vi} from "vitest";
import type {ChoiceRequest} from "@noname/protocol";
import {ChoiceBridge} from "./choice-bridge.js";
const req=(id:string):Omit<ChoiceRequest,"deadlineAt">=>({choiceId:id,roomId:"r",playerId:"p",kind:"chooseCard",prompt:"选牌",forced:true,
  candidateCardIds:["c"],selectCardRange:[1,1],timeoutMs:15});
describe("human choice closure",()=>{
 it("notifies all tabs once on timeout, retires the old request, and accepts the next one",async()=>{
   const closed=vi.fn();const bridge=new ChoiceBridge({dispatchToHuman:()=>{},onChoiceClosed:closed});
   const a=await bridge.requestChoice(req("a"),false);
   expect(a.cardIds).toEqual(["c"]);expect(closed).toHaveBeenCalledWith("p","a");expect(bridge.getPendingForPlayer("p")).toBeNull();
   const b=bridge.requestChoice(req("b"),false);
   expect(bridge.submitHumanResponse("p",{choiceId:"b",confirmed:true,cardIds:["c"]})).toEqual({accepted:true});
   expect((await b).cardIds).toEqual(["c"]);bridge.cancelAll();expect(closed).toHaveBeenCalledTimes(2);
 });
 it("resolves the outstanding decision if its dispatch fails or that participant leaves",async()=>{
   const bridge=new ChoiceBridge({dispatchToHuman:()=>Promise.reject(new Error("closed"))});
   expect((await bridge.requestChoice(req("fail"),false)).cardIds).toEqual(["c"]);
   const b=new ChoiceBridge({dispatchToHuman:()=>{}});const result=b.requestChoice(req("gone"),false);
   b.cancelForPlayer("p");expect((await result).cardIds).toEqual(["c"]);expect(b.getPendingForPlayer("p")).toBeNull();
 });
});
