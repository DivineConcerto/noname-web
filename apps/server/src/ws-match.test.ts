import { afterEach, describe, expect, it } from "vitest";
import type { ChoiceRequest, ClientGameState, ServerToClientMessage } from "@noname/protocol";
import { createServer, type ServerBundle } from "./app.js";

describe("End-to-End WebSocket Playable Match", () => {
  let bundle: ServerBundle | null = null;

  afterEach(async () => {
    if (bundle) {
      await bundle.app.close();
      bundle = null;
    }
  });

  it("allows a human player to create a 4-player AI-backfilled room, pick a general, and play via WebSocket", async () => {
    bundle = await createServer({ dbPath: ":memory:", authSecret: "ws-e2e-secret" });
    const address = await bundle.app.listen({ port: 0, host: "127.0.0.1" });
    const wsUrlBase = address.replace("http://", "ws://");

    const reg = await bundle.authService.register({
      username: "wsplayer",
      password: "password123",
      nickname: "真人主公",
    });

    const receivedStates: ClientGameState[] = [];
    const receivedChoices: ChoiceRequest[] = [];

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${wsUrlBase}/ws?token=${encodeURIComponent(reg.token)}`);
      let roomCreated = false;
      let gameStarted = false;
      let charChosen = false;
      let playChoiceHandled = false;

      const timeout = setTimeout(() => {
        ws.close();
        reject(new Error(`E2E WS test timed out (states=${receivedStates.length}, choices=${receivedChoices.length})`));
      }, 10000);

      ws.addEventListener("message", (event) => {
        const msg = JSON.parse(String(event.data)) as ServerToClientMessage;

        if (msg.type === "auth:ok" && !roomCreated) {
          roomCreated = true;
          ws.send(
            JSON.stringify({
              type: "room:create",
              payload: {
                name: "E2E四人局",
                mode: "identity",
                maxPlayers: 4,
                autoFillAI: true,
                enabledPacks: ["standard"],
              },
            })
          );
        } else if (msg.type === "room:state" && msg.payload.room && !gameStarted) {
          gameStarted = true;
          ws.send(JSON.stringify({ type: "room:start" }));
        } else if (msg.type === "game:state") {
          receivedStates.push(msg.payload);
        } else if (msg.type === "game:choice_request") {
          const req = msg.payload;
          receivedChoices.push(req);

          if (req.kind === "chooseCharacter" && req.buttons?.[0]) {
            charChosen = true;
            ws.send(
              JSON.stringify({
                type: "game:choice_response",
                payload: {
                  choiceId: req.choiceId,
                  confirmed: true,
                  buttonIds: [req.buttons[0].id],
                },
              })
            );
          } else {
            // Respond cleanly to first in-game prompt (e.g. phaseUse / chooseBool / chooseCard)
            playChoiceHandled = true;
            ws.send(
              JSON.stringify({
                type: "game:choice_response",
                payload: {
                  choiceId: req.choiceId,
                  confirmed: req.forced,
                  ...(req.forced && req.candidateCardIds && req.selectCardRange
                    ? { cardIds: req.candidateCardIds.slice(0, req.selectCardRange[0]) }
                    : {}),
                  ...(req.forced && req.controls?.[0] ? { control: req.controls[0] } : {}),
                },
              })
            );

            if (charChosen && playChoiceHandled) {
              clearTimeout(timeout);
              ws.close();
              resolve();
            }
          }
        }
      });

      ws.addEventListener("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    expect(receivedStates.length).toBeGreaterThan(0);
    expect(receivedChoices.some((c) => c.kind === "chooseCharacter")).toBe(true);
    const latest = receivedStates[receivedStates.length - 1]!;
    expect(latest.players.length).toBe(4);
    expect(latest.myIdentity).toBeTruthy();
  });
});

it("finishes a real two-seat WebSocket game, acknowledges every completed human choice and emits a final winner",async()=>{
  const {app,authService}=await createServer({dbPath:":memory:",authSecret:"ws-fixture"});
  const address=await app.listen({port:0,host:"127.0.0.1"});
  const auth=await authService.register({username:"fullmatch",password:"localtest123",nickname:"真人"});
  const ws=new WebSocket(address.replace("http:","ws:")+"/ws?token="+auth.token);
  try {
    const {defaultFallbackChoice}=await import("@noname/engine");
    const result=await new Promise<{state: ClientGameState;issued:Set<string>;closed:Set<string>; sequences:number[]}>((resolve,reject)=>{
      let started=false;const issued=new Set<string>(),closed=new Set<string>(),sequences:number[]=[];
      const timeout=setTimeout(()=>reject(new Error("full match did not finish")),18000);
      const send=(x:object)=>ws.send(JSON.stringify(x));
      ws.addEventListener("error",()=>{clearTimeout(timeout);reject(new Error("WebSocket failed"));});
      ws.addEventListener("message",e=>{
        const msg=JSON.parse(String(e.data)) as ServerToClientMessage;
        if(msg.type==="auth:ok")send({type:"room:create",payload:{name:"实测",mode:"identity",maxPlayers:2,autoFillAI:true,cardPacks:["standard"],characterPacks:["standard"]}});
        if(msg.type==="room:state" && !started && msg.payload.room?.status==="waiting"){started=true;send({type:"room:start"});}
        if(msg.type==="game:choice_request"){
          const req=msg.payload;issued.add(req.choiceId);send({type:"game:choice_response",payload:defaultFallbackChoice(req)});
        }
        if(msg.type==="game:choice_closed")closed.add(msg.payload.choiceId);
        if(msg.type==="game:state"){
          sequences.push(msg.payload.seq);
          if(msg.payload.phase==="gameOver"){clearTimeout(timeout);resolve({state:msg.payload,issued,closed,sequences});}
        }
        if(msg.type==="error"){clearTimeout(timeout);reject(new Error(msg.payload.code+": "+msg.payload.message));}
      });
    });
    expect(result.state.winner).toMatch(/^(fan|zhu)$/);expect(result.issued.size).toBeGreaterThan(1);
    expect(result.closed).toEqual(result.issued);expect(result.sequences).toEqual([...result.sequences].sort((a,b)=>a-b));
    expect(result.state.players.some(p=>!p.alive)).toBe(true);
  } finally {ws.close();await app.close();}
},25000);
