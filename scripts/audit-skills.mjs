// Run after build. This verifies reachability, physical state, and execution
// of the local implementation. It never imports/executes the reference engine.
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  ALL_CHARACTERS, ALL_CHARACTER_BY_ID, ALL_SKILLS, CardEntity, ChoiceBridge, GameContext,
  IdentityAI, IdentityMatch, PlayerEntity, buildDeck, defaultFallbackChoice,
} from "../packages/engine/dist/index.js";

const mode = process.argv.includes("--quick") ? "quick" : "full";
const output = process.argv.find(arg => arg.startsWith("--out="))?.slice(6);
const records = new Map(ALL_SKILLS.map(def => [def.id, {
  id: def.id, name: def.name, owners: [], shape: [], probes: 0, filterAllowed: 0,
  reached: { fixture: {}, match: {} }, samples: [], notes: [],
}]));
assert.equal(records.size, ALL_SKILLS.length, "duplicate skill IDs");
const knownMarks = {
  phase: { tian: 4, baonu: 6, ren: 5, xing: 5, junlve: 4, quan: 4, wuku: 4, rong: 4, shanjia: 4, meiying: 3, chun: 3 },
  other: { kuangfeng: 1, kui: 1, mengyan: 5 },
};
// These checks are named fixtures in the Vitest suite; their assertions, not
// the presence of a registry object, establish the indicated execution paths.
const namedFixtures = {
  equip_fangtian: "upstream-parity.test.ts: last hand card targets",
  equip_bagua: "skill-compatibility.test.ts: Bagua result and only one dodge",
  equip_wuxinghelingshan: "skill-compatibility.test.ts: Five Feathers",
  equip_huxinjing: "skill-compatibility.test.ts: Heart Mirror",
  equip_heiguangkai: "skill-compatibility.test.ts: black multiple targets",
  equip_tianjitu: "skill-compatibility.test.ts: Map treasure",
  equip_tongque: "skill-compatibility.test.ts: printed Yingbian",
  hujia: "skill-compatibility.test.ts: Wei assistance",
  jijiang: "upstream-parity.test.ts: Shu assistance",
  huangtian: "skill-compatibility.test.ts: Qun gives one card",
  bazhen: "skill-compatibility.test.ts: Bagua or Bazhen",
  wansha: "skill-compatibility.test.ts: only Dong and the dying can save",
};

let lane = "fixture";
let scenario = "";
let drivingSkill = "";
let fixturesRun = 0;
const addCount = (obj, key) => obj[key] = (obj[key] ?? 0) + 1;
for (const def of ALL_SKILLS) {
  const row = records.get(def.id);
  row.shape = ["trigger", "activate", "viewAs", "mod", "group", "grantToOthers"].filter(key => def[key]);
  if (!row.shape.length) row.shape = ["rule hook"];
  if (namedFixtures[def.id]) row.notes.push(namedFixtures[def.id]);
  for (const fn of ["content", "activate"]) {
    const impl = def[fn];
    if (!impl) continue;
    def[fn] = async (...args) => {
      const out = await impl(...args);
      addCount(row.reached[lane], fn);
      const event = fn === "content" ? args[1].triggername : null;
      const stamp = lane === "fixture" ? scenario : "full deal";
      if (row.samples.length < 6 && !row.samples.some(x => x.scenario === stamp && x.event === event)) {
        row.samples.push({scenario:stamp, ...(event ? {event} : {}), path:fn});
      }
      return out;
    };
  }
  if (def.filter) {
    const old = def.filter;
    def.filter = (...args) => {
      const value = old(...args);
      if (value && lane === "fixture") row.filterAllowed++;
      return value;
    };
  }
  if (def.mod) {
    for (const [key, fn] of Object.entries(def.mod)) {
      def.mod[key] = (...args) => {
        const result = fn(...args);
        const original = key === "cardSuit" || key === "attackRange" || key === "maxHandcard" ? args[1] : args[2];
        const effective = key === "targetEnabled" ? result === false : key === "targetInRange" ? result === true : result !== original;
        if (effective) addCount(row.reached[lane], `mod:${key}`);
        return result;
      };
    }
  }
}
for (const general of ALL_CHARACTERS) {
  assert.equal(ALL_CHARACTER_BY_ID[general.id], general, `duplicate general: ${general.id}`);
  for (const id of general.skills) {
    assert.ok(records.has(id), `unregistered skill ${general.id}/${id}`);
    records.get(id).owners.push(general.id);
  }
}
for (const id of ["longdan_sha", "longdan_shan"]) records.get(id).owners = ["zhaoyun (龙胆子技能)"];

const start = performance.now();
const random = Math.random;
let seed = 8721263;
Math.random = () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 0x100000000;
};

function rig(deck = ["standard", "extra", "yingbian"], plan = null, n = 5) {
  const ctx = new GameContext({roomId:"skill-audit",gameId:"skill-audit"});
  const ai = new IdentityAI();
  const players = Array.from({length:n}, (_,i) => ctx.game.addPlayer(new PlayerEntity({
    playerId:`p${i}`, nickname:`验收${i}`, seatIndex:i, isAI:!plan, identity:i===0?"zhu":i===1?"zhong":i===2?"nei":"fan",
    identityShown:true, sex:i===1?"female":"male", group:["qun","wei","shu","wu","qun"][i],
  })));
  let match;
  let choices = 0;
  const bridge = new ChoiceBridge({
    solveForAI: req => ai.solveChoice(req, match),
    dispatchToHuman: (id, req) => {
      choices++;
      const res = choices > 100 && !req.forced ? {choiceId:req.choiceId,confirmed:false} : plan(req);
      const valid = bridge.submitHumanResponse(id, res);
      if (!valid.accepted) throw new Error(`fixture supplied invalid ${req.kind}: ${valid.reason}`);
    },
  });
  match = new IdentityMatch({ctx,bridge,ai,maxRounds:100,cardPacks:deck});
  return {ctx,players,match};
}

const minimal = (r, ext = {}) => ({...defaultFallbackChoice({...r, forced:true}), ...ext});
function fixtureAnswer(r) {
  if (r.kind === "chooseToUse" || r.kind === "chooseToRespond") {
    if (r.candidateSkills?.includes(drivingSkill)) return {choiceId:r.choiceId, confirmed:true, skill:drivingSkill};
    if (r.kind === "chooseToUse" || (scenario.includes("viewAs") && r.playerId === "p0")) {
      return {choiceId:r.choiceId,confirmed:false};
    }
    if (r.candidateCardIds?.length && !r.prompt.includes("无懈可击")) return minimal(r,{cardIds:r.candidateCardIds.slice(0,1)});
    return {choiceId:r.choiceId,confirmed:false};
  }
  if (r.selectTargetRange?.[0] && r.candidateTargetIds?.length < r.selectTargetRange[0]) {
    return defaultFallbackChoice(r);
  }
  if (r.selectCardRange && r.selectCardRange[0] === 0 && /观星|牌堆顶|牌堆底/.test(r.prompt)) {
    return {choiceId:r.choiceId,confirmed:false};
  }
  return minimal(r);
}

function verify(table, label, openEffects = false) {
  const {ctx,match,players} = table;
  const totals = match.auditCardConservation();
  assert.equal(totals.totalFound, totals.totalExpected, `count ${label}`);
  assert.deepEqual(totals.missingIds, [], `missing cards ${label}`);
  assert.deepEqual(totals.duplicateIds, [], `duplicate cards ${label}`);
  if (!openEffects) assert.equal(totals.zoneCounts.processing, 0, `unfinished ordering area ${label}`);
  for (const p of players) {
    assert.ok(Number.isFinite(p.hp) && p.maxHp >= 1 && p.hp <= p.maxHp, `invalid HP ${label}/${p.playerId}`);
    assert.ok(p.hujia >= 0, `negative armor ${label}/${p.playerId}`);
  }
  for (const e of ctx.visualEvents) {
    const parts = e.type === "skill_trigger" ? [e.skillId] : e.type === "use_card" && e.skill ? [e.skill] : [];
    for (const id of parts) {
      const row = records.get(id);
      if (!row) continue;
      addCount(row.reached[lane], e.type === "use_card" ? "card" : "announced");
    }
  }
}

function fixture(def, profile) {
  const table = rig(undefined, fixtureAnswer);
  const {ctx,match,players} = table;
  const [owner,other,opponent,far,near] = players;
  const deck = buildDeck(["standard","extra","yingbian"]);
  match.setupDeck(deck);
  const handNames = ["shan","sha","tao","sha","jiu","wuxie","wuzhong","shandian","tiesuo","guohe","lebu","bagua", "zhuge"];
  let useDeck = [...deck];
  const take = (name, suit) => {
    const index = useDeck.findIndex(c => (!name || c.name === name) && (!suit || c.suit === suit));
    return index < 0 ? undefined : useDeck.splice(index, 1)[0];
  };
  const put = (p,names) => names.forEach(name=>{const c=take(name);if(c)p.addHandCard(c);});
  match.applyCharacter(owner, ALL_CHARACTER_BY_ID[records.get(def.id).owners[0]] ?? ALL_CHARACTERS[0], 4);
  owner.skills.splice(0, owner.skills.length, def.id);
  if (def.id === "tianxiang") owner.skills.push("hongyan");
  if (def.id === "chongzhen") owner.skills.push("longdan");
  if (def.id === "zhiti_in_range") {
    owner.skills.length=0; other.skills.push("zhiti");
  }
  if (def.equipSkill) {
    owner.skills.length = 0;
    const gear = take(def.id.slice(6));
    if (gear) owner.addEquipCard(gear);
  }
  owner.identity = "zhu";
  owner.hp = profile === 2 ? 1 : Math.max(1, owner.maxHp - 1);
  other.hp = profile >= 2 ? 1 : 3;
  if (def.id === "jiuyuan") other.group = "wu";
  if (def.id === "juyi") owner.maxHp = 7;
  if (def.id === "jiaojin") other.sex = "male";
  if (def.id === "jiushi") owner.turnedOver = profile === 3;
  if (def.id === "faen") other.linked = true;
  opponent.hp = 3;
  owner.group = def.id === "huangtian_give" ? "qun" : owner.group;
  if (def.id === "huangtian_give") {
    owner.identity = "fan"; other.identity = "zhu"; other.skills.push("huangtian");
    owner.skills.length = 0;
  }
  if (profile === 1) put(owner, handNames);
  else if (profile === 0) put(owner, ["shan","jiu","sha","guohe","wuxie","tao","bagua"]);
  else if (profile === 3) put(owner, ["sha","shandian","tao"]);
  put(other, ["sha","sha","shan","tao","wuxie"]);
  put(opponent, ["shan","jiu","guohe"]);
  put(far, ["wuxie","shan","wuzhong","sha"]);
  put(near, ["sha","tiesuo","lebu"]);
  for (const [p,name] of [[owner,"chitu"],[other,"hanbing"],[opponent,"tengjia"],[far,"dilu"],[near,"baiyin"]]) {
    const eq = take(name); if (eq && !p.getCards("e").some(c=>c.subtype===eq.subtype)) p.addEquipCard(eq);
  }
  if (profile === 3) {
    Object.assign(owner.marks, knownMarks.phase);
    for (const p of players.slice(1)) Object.assign(p.marks, knownMarks.other);
    for (let i=0; i<3; i++) {
      const c=take(); c.expansionKey="tian"; owner.node.expansions.appendChild(c);
    }
  }
  if (def.id === "qizhou" && profile > 1) {
    const unique = new Set(owner.getCards("e").map(c=>c.suit));
    const subtypes = new Set(owner.getCards("e").map(c=>c.subtype));
    for (const c of [...useDeck]) {
      if (c.type === "equip" && !unique.has(c.suit) && !subtypes.has(c.subtype)) {
        clearUnused(c); unique.add(c.suit); subtypes.add(c.subtype); owner.addEquipCard(c);
      }
    }
  }
  function clearUnused(card) { useDeck=useDeck.filter(c=>c!==card);}
  ctx._status.currentPlayer = profile === 1 || profile === 3 ? other : owner;
  ctx._status.phase = "phaseUse";
  ctx._status.roundNumber = profile + 1;
  match.setTurnFlag(owner,"phaseDiscardCount",2);
  match.setTurnFlag(owner,"dealtDamageThisTurn",true);
  match.setTurnFlag(owner,"usedShaInPhaseUse",true);
  match.setTurnFlag(owner,"shuangxiongRed",profile !== 1);
  match.setTurnFlag(owner,"shuangxiong",true);
  return {...table,owner,other,opponent,far,near};
}

async function runFixtures() {
  for (const def of ALL_SKILLS) {
    drivingSkill = def.id;
    const row = records.get(def.id);
    for (const profile of [0,1,2,3]) {
      if (def.trigger && def.content) {
        const declared = Object.entries(def.trigger).flatMap(([scope, events]) =>
          (Array.isArray(events) ? events : [events]).map(name => [scope, name]));
        for (const [scope, name] of declared) {
          scenario = `trigger:${scope}:${name}:p${profile}`;
          const table = fixture(def, profile);
          const {ctx,match,owner,other,opponent} = table;
          const kind = name.startsWith("phase") ? name.replace(/Before|Begin|End|After$/, "")
            : name === "linkAfter" ? "link" : name === "turnOverAfter" ? "turnOver" : name;
          const evt = ctx.createEvent(kind,false);
          evt.player = scope === "target" ? other : owner;
          evt.target = scope === "source" ? other : scope === "player" ? opponent : owner;
          evt.source = scope === "source" ? owner : other;
          evt.targets = [evt.target];
          evt.num = profile === 0 ? 1 : 2;
          const kinds = ["sha","juedou","bagua","wuzhong"];
          evt.card = ctx.getDrawPileCards().find(c=>c.name===kinds[profile]) ?? other.getCards("h")[0];
          evt.cards = evt.card ? [evt.card] : [];
          evt.excludedTargets = new Set();
          evt.wasTurnedOver = owner.turnedOver;
          if (def.id === "chongzhen") evt.skill = "longdan_sha";
          if (name === "dieCleanup" && scope === "global") evt.player = evt.target = other;
          if (name === "judgeAfter" && scope === "global") evt.player = other;
          if (name === "linkAfter" || name === "turnOverAfter") evt.player = other;
          if (name === "useCardTargets" || name === "useCardToTargeted") evt.targets = [owner,other,opponent];
          evt.nature = profile % 2 ? "fire" : "thunder";
          evt.recoveryCardName = "tao";
          const [judge] = match.peekDrawPile(1); evt.judgeCard=judge; evt.judgeSuit = judge?.suit;
          if (kind.startsWith("phase")) ctx._status.phase=kind;
          if (kind.startsWith("dying") || kind==="dieBefore") {
            owner.hp = 0;
            evt.player = owner; evt.target=owner;
          }
          // The original use/judge owns this special-zone card. It is restored
          // below only in the probe when the hook did not move it.
          row.probes++; fixturesRun++;
          await match.skills.runTriggers(name,evt,match);
          for (const card of [...ctx.ui.special.childNodes]) if (card === judge || card === evt.judgeCard) {
            ctx.ui.discardPile.appendChild(card);
          }
          verify(table,`${def.id}/${scenario}`,true);
        }
      }
      if (!def.activate && !def.viewAs && !def.mod && !def.group && !def.grantToOthers) continue;
      scenario = `${def.viewAs?"viewAs":def.activate?"active":"mods"}:p${profile}`;
      const table = fixture(def, profile);
      const {ctx,match,owner,other,opponent,far} = table;
      row.probes++; fixturesRun++;
      if (def.mod) {
        match.getMaxHandcard(owner);
        match.getDistance(owner,far);match.getDistance(far,owner);
        match.getAttackRange(owner);
        for (const c of ctx.getDrawPileCards()) {
          match.getCardSuit(c,owner);
          match.getCardUsable(owner,c.name);
          match.canTarget(c,other,owner);match.canTarget(c,owner,opponent);
          if (def.mod.extraShaTarget && def.mod.extraShaTarget(owner, other, match)) {
            addCount(row.reached.fixture, "mod:extraShaTarget");
          }
        }
      }
      if (def.grantToOthers?.length) {
        for (const id of def.grantToOthers) assert.ok(match.hasSkill(other,id), `inactive grant ${def.id}→${id}`);
        addCount(row.reached.fixture,"grant");
      }
      if (def.group?.length) {
        for (const id of def.group) assert.ok(match.hasSkill(owner,id), `inactive group ${def.id}→${id}`);
        addCount(row.reached.fixture,"group");
      }
      if (def.activate || def.viewAs && def.enable?.includes("phaseUse")) {
        ctx._status.currentPlayer=owner;
        let seen=false;
        const original = table.match.requestPlayerChoice.bind(table.match);
        table.match.requestPlayerChoice = (p,input) => {
          if (input.kind === "chooseToUse") {
            if (seen) return Promise.resolve({choiceId:"fixture-end",confirmed:false});
            seen = true;
          }
          return original(p,input);
        };
        await match.resolvePhaseUse(owner);
      }
      if (def.viewAs) {
        if (def.enable?.includes("chooseToRespond") && ["sha","shan"].includes(def.viewAs.name)) {
          await match.askChooseToRespond(owner,def.viewAs.name,"测试响应");
        }
        if (def.viewAs.name === "wuxie") await match.askWuxie("wuzhong",other,owner);
        if (def.viewAs.name === "tao") {
          ctx._status.currentPlayer = other;
          await match.askChooseToRespond(owner,"tao","测试桃");
        }
        if (def.viewAs.name === "jiu") {
          ctx._status.currentPlayer = other;
          await match.loseHp(owner, owner.hp);
        }
      }
      verify(table,`${def.id}/${scenario}`);
    }
  }
}

const full = {matches:0, legalDrafts:0, forcedDraftMatches:0, generalsWithCompletedMatch:0, outcomes:{}, choicesByGeneral:{}};
async function runMatches() {
  lane = "match";
  drivingSkill = "";
  const rotating = [...ALL_CHARACTERS];
  const runs = Math.ceil(rotating.length / 6);
  const played = new Set();
  for (let j=0; j<runs+(mode==="quick" ? 5 : 144);j++) {
    const decks = [["standard","extra"],["yingbian-full"],["standard","extra","yingbian"]];
    const table=rig(decks[j%3],null,j<runs ? 6 : 2+j%7);
    const {match,players} = table;
    // Force each catalog general into a real seat at least once. The other
    // games exercise the ordinary random draft and all three decks.
    if(j<runs) {
      const lineup=players.map((_,i)=>rotating[(j*6+i)%rotating.length]);
      match.chooseCharacters=async()=>{
        for(const [i,p] of players.entries()) match.applyCharacter(p,lineup[i],players.length);
      };
      full.forcedDraftMatches++;
    } else full.legalDrafts++;
    const winner=await match.start();
    assert.ok(match.gameOver);
    full.matches++;
    addCount(full.outcomes,winner ?? "unknown");
    for(const p of players) if(p.character) {played.add(p.character);addCount(full.choicesByGeneral,p.character);}
    verify(table,`complete match ${j}`);
  }
  full.generalsWithCompletedMatch = played.size;
  assert.equal(full.generalsWithCompletedMatch,ALL_CHARACTERS.length);
}
try {
  await runFixtures();
  await runMatches();
} finally {
  Math.random = random;
}

const rows=[...records.values()];
for (const row of rows) if (!Object.keys(row.reached.fixture).length && !Object.keys(row.reached.match).length && !row.notes.length) {
  row.notes.push("未观察到该效果成立，不能算作行为验证通过。");
}
const summary = {
  methodology:"本地代码：受控技能情境 + 真实 AI 对局。已触发/调用不等于规则语义逐项与上游相同。状态及实体牌守恒每局检查。已命名 Vitest 用例独立运行。",
  generalCount:ALL_CHARACTERS.length, registered:rows.length, fixturesRun,
  registryAndRuleFixtures:rows.filter(x=>x.probes || x.notes.length).length,
  observedInFixture:rows.filter(x=>Object.keys(x.reached.fixture).length>0).length,
  observedInMatches:rows.filter(x=>Object.keys(x.reached.match).length>0).length,
  observedOrHasNamedRegression:rows.filter(x=>Object.keys(x.reached.fixture).length||Object.keys(x.reached.match).length||namedFixtures[x.id]).length,
  noBehaviorEvidence:rows.filter(x=>!Object.keys(x.reached.fixture).length&&!Object.keys(x.reached.match).length&&!namedFixtures[x.id]).map(x=>x.id),
  elapsedSec:+((performance.now()-start)/1000).toFixed(2),
};
const report={summary,full,roles:"身份局，包内外在同桌混排。不是第三方扩展测试。",skills:rows};
if(output)writeFileSync(output,JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({summary,full:{...full,choicesByGeneral:undefined}},null,2));
