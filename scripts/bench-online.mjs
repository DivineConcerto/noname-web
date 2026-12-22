// Benign local load benchmark. It only starts a private loopback server.
// Examples: node scripts/bench-online.mjs 16 2; node scripts/bench-online.mjs 48 2 6
import assert from "node:assert/strict";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { createServer } from "../apps/server/dist/app.js";
import { defaultFallbackChoice } from "../packages/engine/dist/index.js";

const rooms=Number(process.argv[2]??16),humans=Number(process.argv[3]??2),watchers=Number(process.argv[4]??6);
assert.ok(Number.isSafeInteger(rooms)&&rooms>=1&&rooms<=72);
assert.ok(Number.isSafeInteger(humans)&&humans>=1&&humans<=4);
assert.ok(Number.isSafeInteger(watchers)&&watchers>=1&&watchers<=16);
const {app,roomManager}=await createServer({dbPath:":memory:",authSecret:"loopback-capacity-benchmark-only",logger:false});
const address=await app.listen({port:0,host:"127.0.0.1"});
assert.ok(address.startsWith("http://127.0.0.1:"));
const started=performance.now(),cpus=process.cpuUsage();
const window=monitorEventLoopDelay({resolution:10});
const lat=[],health=[],registrations=[];
const traffic={lobbyFrames:0,roomPlayersLobbyFrames:0,watcherLobbyFrames:0,lobbyBytes:0,gameStates:0,choiceRequests:0,choiceClosures:0};
const all=[];
let errors=[],activeOutcomes={},allFinished=false,inMatch=false;
let peakRss=process.memoryUsage.rss(),maxSimultaneous=0;

const timeoutMs=24000;
const pause=delay=>new Promise(r=>setTimeout(r,delay));
const dist=(items)=>{
  const data=[...items].sort((a,b)=>a-b);
  const stat=p=> +(data[Math.min(data.length-1,Math.floor((data.length-1)*p))]?.toFixed(2)??0);
  return {n:data.length,p50:stat(.5),p95:stat(.95),p99:stat(.99),max:stat(1)};
};
async function register(i){
  const start=performance.now();
  const reply=await fetch(address+"/api/auth/register",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({username:"load_"+i,password:"local-benchmark-only",nickname:"验收"+i})});
  assert.equal(reply.status,201);
  registrations.push(performance.now()-start);
  return reply.json();
}
function decide(req,state){
  const common={choiceId:req.choiceId,confirmed:true};
  if(req.kind==="chooseToRespond"){
    const id=req.candidateCardIds?.[0],skill=req.candidateSkills?.[0];
    return id?{...common,cardIds:[id]}:skill?{...common,skill}:defaultFallbackChoice(req);
  }
  if(req.kind==="chooseToUse"&&req.candidateCardIds?.length){
    const choices=[...req.candidateCardIds], names=["tao","wuzhong","zhujinqiyuan","sha","nanman","wanjian","juedou"];
    const score=id=>{
      const name=state?.myHand.find(c=>c.cardId===id)?.name??"";
      const n=names.indexOf(name);return n<0?names.length:n;
    };
    choices.sort((a,b)=>score(a)-score(b));
    return {...common,cardIds:[choices[0]]};
  }
  if(req.kind==="chooseTarget"&&req.candidateTargetIds?.length){
    const count=req.selectTargetRange?.[0]??1;
    return {...common,targetIds:req.candidateTargetIds.slice(0,count)};
  }
  return defaultFallbackChoice(req);
}
function peer(auth,isWatcher){
  const ws=new WebSocket(address.replace("http:","ws:")+"/ws?token="+encodeURIComponent(auth.token));
  const sender=x=>ws.send(JSON.stringify(x));
  const queue=new Set(),sent=new Map();
  let room=null,state=null,lastSeq=0,lastGame="";
  let opened=false;
  function signal(){for(const tick of [...queue])tick();}
  function wait(predicate,why){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{queue.delete(tick);reject(new Error("timeout: "+why));},timeoutMs);
      function tick(){const result=predicate();if(!result)return;clearTimeout(timer);queue.delete(tick);resolve(result);}
      queue.add(tick);tick();
    });
  }
  ws.addEventListener("error",()=>errors.push("Socket connection failure"));
  ws.addEventListener("message",event=>{
    const raw=String(event.data);
    const msg=JSON.parse(raw);
    switch(msg.type){
      case "error":errors.push(msg.payload.code+": "+msg.payload.message);break;
      case "auth:ok":opened=true;break;
      case "room:state":room=msg.payload.room;break;
      case "lobby:list":
        traffic.lobbyFrames++;traffic.lobbyBytes+=Buffer.byteLength(raw);
        if(isWatcher)traffic.watcherLobbyFrames++;
        else if(room)traffic.roomPlayersLobbyFrames++;
        break;
      case "game:state":
        state=msg.payload;traffic.gameStates++;
        if(state.gameId===lastGame&&lastSeq>state.seq)errors.push("non-monotonic sequence");
        lastSeq=state.seq;lastGame=state.gameId;
        break;
      case "game:choice_request":
        traffic.choiceRequests++;
        sent.set(msg.payload.choiceId,performance.now());
        sender({type:"game:choice_response",payload:decide(msg.payload,state)});
        break;
      case "game:choice_closed": {
        traffic.choiceClosures++;const then=sent.get(msg.payload.choiceId);
        if(then!==undefined){lat.push(performance.now()-then);sent.delete(msg.payload.choiceId);}
        break;
      }
    }
    signal();
  });
  const p={ws,send:sender,wait,get room(){return room},get state(){return state},get opened(){return opened}};
  all.push(p);return p;
}

try{
  const tokens=[];
  for(let i=0;i<rooms*humans+watchers;i+=4){
    tokens.push(...await Promise.all(Array.from({length:Math.min(4,rooms*humans+watchers-i)},(_,j)=>register(i+j))));
  }
  const table=Array.from({length:rooms},(_,i)=>Array.from({length:humans},(_,j)=>peer(tokens[i*humans+j],false)));
  tokens.slice(rooms*humans).forEach(auth=>peer(auth,true));
  await Promise.all(all.map(p=>p.wait(()=>p.opened,"authenticate a socket")));
  const prep=performance.now();
  await Promise.all(table.map(async ([host,...guests],i)=>{
    host.send({type:"room:create",payload:{name:"联机容量验收"+i,mode:"identity",maxPlayers:4,autoFillAI:true,
      cardPacks:i%3===0?["yingbian-full"]:["standard","extra"],characterPacks:["standard","feng","huo","lin","shan","refresh"]}});
    const room=await host.wait(()=>host.room,"create waiting room");
    await Promise.all(guests.map(async guest=>{
      guest.send({type:"room:join",payload:{roomId:room.id}});
      await guest.wait(()=>guest.room?.id===room.id,"join room");
      guest.send({type:"room:ready",payload:{ready:true}});
    }));
    await host.wait(()=>host.room.seats.filter(s=>s.kind==="human"&&s.ready).length===humans,"prepare room");
  }));
  const prepMs=performance.now()-prep;
  window.enable();
  const matchAt=performance.now();
  inMatch=true;
  const sample=async()=>{
    while(inMatch){
      const now=performance.now();const res=await fetch(address+"/api/health");assert.equal(res.status,200);
      await res.arrayBuffer();health.push(performance.now()-now);
      peakRss=Math.max(peakRss,process.memoryUsage.rss());
      const playing=roomManager.listRooms().filter(r=>r.status==="playing").length;
      maxSimultaneous=Math.max(maxSimultaneous,playing);
      await pause(30);
    }
  };
  const healthSampler=sample();
  for(const [host] of table)host.send({type:"room:start"});
  await Promise.all(table.flat().map(p=>p.wait(()=>p.state?.phase==="gameOver"&&p.state.winner,"finish a full match")));
  allFinished=true;
  inMatch=false;await healthSampler;
  const matchMs=performance.now()-matchAt;
  const winners=new Set();
  for(const [host] of table){
    const result=host.state.winner;
    assert.match(result,/^(zhu|fan|nei|draw)$/);
    activeOutcomes[result]=(activeOutcomes[result]??0)+1;
    winners.add(host.state.roomId);
    const audit=roomManager.getRoomById(host.state.roomId).match.auditCardConservation();
    assert.equal(audit.totalFound,audit.totalExpected);
    assert.deepEqual(audit.missingIds,[]);assert.deepEqual(audit.duplicateIds,[]);
  }
  assert.equal(winners.size,rooms);assert.deepEqual(errors,[]);
  assert.equal(traffic.choiceRequests,traffic.choiceClosures);
  const cpu=process.cpuUsage(cpus);
  console.log(JSON.stringify({runtime:process.version,rooms,humansPerRoom:humans,watchers,sockets:all.length,
    maxSimultaneous,finished:rooms,win:activeOutcomes,latencyGen:{choiceRoundTripMs:dist(lat),healthMs:dist(health),
      loopDelayP95Ms:+(window.percentile(95)/1e6).toFixed(2),loopDelayMaxMs:+(window.max/1e6).toFixed(2)},
    registrationMs:dist(registrations),traffic,matchSec:+(matchMs/1000).toFixed(2),prepMs:+prepMs.toFixed(2),
    runtimeSec:+((performance.now()-started)/1000).toFixed(2),serverAndClientRssMib:+(peakRss/1048576).toFixed(1),
    combinedCpuSec:+((cpu.user+cpu.system)/1e6).toFixed(2),zeroAssumed: "No private internet simulation, no WAN or multi-node results, server and test sockets share a Node process."
  },null,2));
}finally{
  inMatch=false;window.disable();
  for(const p of all)p.ws.close();
  await app.close();
  if(!allFinished&&errors.length)console.error(errors.slice(0,8));
}
