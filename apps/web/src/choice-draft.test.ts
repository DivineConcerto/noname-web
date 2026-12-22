import { expect,it } from "vitest";
import type { ChoiceRequest } from "@noname/protocol";
import { ChoiceDraft } from "./choice-draft.js";
const req = {choiceId:"one",kind:"chooseCard",selectCardRange:[2,2]} as ChoiceRequest;
it("keeps a legal selection over snapshots, caps multi-select, and resets on a new prompt",()=>{
  const d=new ChoiceDraft(); d.bind(req);
  d.toggle(d.cards,"a",2); d.bind({...req});expect(d.ready(req)).toBe(false);
  d.toggle(d.cards,"b",2);expect(d.ready(req)).toBe(true);expect(d.toggle(d.cards,"c",2)).toBe(false);
  d.bind({...req,choiceId:"two"});expect(d.cards.size).toBe(0);
  d.toggle(d.targets,"old",1);d.toggle(d.targets,"new",1);expect([...d.targets]).toEqual(["new"]);
});
