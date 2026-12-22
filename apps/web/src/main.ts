import "./styles.css";
import "./styles/ten-year-ui.css";
import "./styles/ink-lobby.css";
import type {
  ChoiceRequest,
  ClientGameState,
  RoomDetail,
  RoomSummary,
  UserProfile,
  VisualEvent,
} from "@noname/protocol";
import { apiMe, getStoredToken, setStoredToken } from "./api.js";
import { AudioManager } from "./audio/audio-manager.js";
import { playVisualEffects } from "./effects/fx-layer.js";
import { GameWsClient } from "./ws-client.js";
import { renderAuthView } from "./views/auth-view.js";
import { renderLobbyView } from "./views/lobby-view.js";
import { renderRoomView } from "./views/room-view.js";
import {button, node, seal} from "./views/ink-ui.js";
import { renderBattlefieldView } from "./views/battlefield-view.js";

interface AppState {
  token: string | null;
  user: UserProfile | null;
  wsConnected: boolean;
  rooms: RoomSummary[];
  currentRoom: RoomDetail | null;
  gameState: ClientGameState | null;
  pendingChoice: ChoiceRequest | null;
  recentEvents: VisualEvent[];
}

const state: AppState = {
  token: getStoredToken(),
  user: null,
  wsConnected: false,
  rooms: [],
  currentRoom: null,
  gameState: null,
  pendingChoice: null,
  recentEvents: [],
};

const ws = new GameWsClient();
const audio = new AudioManager();
const appRoot = document.getElementById("app")!;
let currentArenaEl: HTMLElement | null = null;

let toastTimer: number | null = null;
function showToast(message: string): void {
  const existing = document.querySelector(".toast");
  existing?.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.appendChild(el);
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 3500);
}

ws.onStatus((connected) => {
  state.wsConnected = connected;
  render();
});

ws.onMessage((msg) => {
  switch (msg.type) {
    case "auth:ok":
      state.user = msg.payload.user;
      render();
      break;
    case "error":
      if (msg.payload.code === "UNAUTHORIZED") logout();
      if (msg.payload.code === "INVALID_CHOICE") {
        submittedId = null;
        ws.send({ type: "game:reconnect" });
      }
      const notice=appRoot.querySelector<HTMLElement>(".ink-dialog[open] .ink-dialog-notice");
      if(notice){notice.hidden=false;notice.textContent=msg.payload.message;}
      else showToast(msg.payload.message);
      break;
    case "lobby:list":
      state.rooms = msg.payload.rooms;
      if (!state.currentRoom) render();
      break;
    case "room:state":
      if (!msg.payload.room || (state.currentRoom && msg.payload.room.id !== state.currentRoom.id)) {
        state.gameState = null;
        state.pendingChoice = null;
        state.recentEvents = []; queuedFx = []; submittedId = null;
      }
      state.currentRoom = msg.payload.room;
      render();
      break;
    case "room:chat":
      if (state.currentRoom && state.currentRoom.id === msg.payload.roomId) {
        state.currentRoom.chat = [...state.currentRoom.chat, msg.payload].slice(-100);
        render();
      }
      break;
    case "game:state":
      if (state.currentRoom?.id !== msg.payload.roomId) break;
      if (state.gameState?.gameId === msg.payload.gameId && msg.payload.seq < state.gameState.seq) break;
      audio.prepare();
      state.gameState = msg.payload;
      render();
      break;
    case "game:events":
      if (state.currentRoom && msg.payload.roomId !== state.currentRoom.id) break;
      state.recentEvents = [...state.recentEvents, ...msg.payload.events].slice(-60);
      queuedFx = [...queuedFx, ...msg.payload.events].slice(-30);
      render();
      break;
    case "game:choice_closed":
      if (state.pendingChoice?.choiceId === msg.payload.choiceId) {
        state.pendingChoice = null; submittedId = null; render();
      }
      break;
    case "game:choice_request":
      if (state.currentRoom && msg.payload.roomId !== state.currentRoom.id) break;
      submittedId = null;
      state.pendingChoice = msg.payload;
      render();
      break;
  }
});

let submittedId: string | null = null;
let renderFrame = 0;
let queuedFx: VisualEvent[] = [];
function render(): void {
  if (renderFrame) return;
  renderFrame = requestAnimationFrame(() => {
    renderFrame = 0;
    paint();
    if (currentArenaEl && state.gameState && queuedFx.length) {
      const fx = queuedFx; queuedFx = [];
      audio.handleVisualEvents(fx, state.gameState.players);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        playVisualEffects(currentArenaEl, fx, state.gameState.players);
    }
  });
}

function logout(): void {
  ws.disconnect();
  setStoredToken(null);
  state.token = null;
  state.user = null;
  state.rooms = []; queuedFx = []; state.recentEvents = []; submittedId = null;
  state.currentRoom = null;
  state.gameState = null;
  state.pendingChoice = null;
  render();
}

let shell: {
  main: HTMLElement;
  status: HTMLElement;
  profile: HTMLElement;
  place: HTMLElement;
} | null = null;
function sendRoomAction(message: Parameters<GameWsClient["send"]>[0]): boolean {
  const sent=ws.send(message);
  if(!sent)showToast("连接中断，恢复连接后再试。");
  return sent;
}
function paint(): void {
  const inBattle = Boolean(state.token && state.user && state.gameState);
  document.documentElement.classList.toggle("in-battlefield", inBattle);
  document.body.classList.toggle("in-battlefield", inBattle);
  const chat = appRoot.querySelector<HTMLInputElement>(".chat-form input");
  const chatValue = chat?.value; const chatFocus = chat && chat === document.activeElement;
  const prevRoom = chat?.dataset.room;
  const cursor = chatFocus ? chat.selectionStart : null;
  document.body.classList.toggle("game-offline", !state.wsConnected);

  if (!state.user || !state.token) {
    shell=null;currentArenaEl=null;
    if(!appRoot.querySelector(".ink-auth"))renderAuthView(appRoot, auth => {
      state.token = auth.token;
      state.user = auth.user;
      setStoredToken(auth.token);
      ws.connect(auth.token);
      render();
    });
    return;
  }
  if (!shell?.main.isConnected) {
    const topbar=node("header","topbar ink-topbar");
    const brand=node("div","ink-top-brand");
    const emblem=seal("策","ink-top-seal",0);
    const words=node("div","ink-brand-name");
    words.append(node("strong","","无名杀"),node("small","","江湖牌局"));
    brand.append(emblem,words);
    const place=node("span","ink-top-place");
    const userBar=node("div","ink-top-user");
    const status=node("span","ink-top-status");
    status.setAttribute("role","status");
    const profile=node("span","ink-top-profile");
    const logoutBtn = button("退出登录","ink-btn-icon ink-top-logout","door");
    logoutBtn.onclick=()=>logout();
    userBar.append(status,profile,logoutBtn);
    topbar.append(brand,place,userBar);
    const main=node("main","ink-main");
    shell={main,status,profile,place};
    appRoot.replaceChildren(topbar,main);
  }
  const {main:content,status,profile,place}=shell;
  status.textContent=state.wsConnected?"● 已连接":"○ 连接中...";
  status.classList.toggle("online",state.wsConnected);
  place.textContent=inBattle?"对局":state.currentRoom?"房间准备":"大厅";
  if(profile.dataset.user!==state.user.id){
    profile.dataset.user=state.user.id;
    profile.replaceChildren(seal(state.user.nickname),node("span","",state.user.nickname));
  }
  if (state.gameState && (state.currentRoom?.status === "playing" || state.currentRoom?.status === "finished")) {
    currentArenaEl = renderBattlefieldView(
      content,
      state.gameState,
      state.pendingChoice,
      state.recentEvents,
      {
        onLeaveRoom: () => ws.send({ type: "room:leave" }),
        onSubmitChoice: (response) => {
          if (submittedId === response.choiceId) return;
          if (ws.send({ type: "game:choice_response", payload: response })) submittedId = response.choiceId;
          else showToast("连接中断，恢复连接后再选择");
        },
        onToggleMute: () => audio.toggleMute(),
        isMuted: () => audio.isMuted(),
      }
    );
  } else if (state.currentRoom) {
    renderRoomView(content, state.currentRoom, state.user, state.wsConnected, {
      onLeave: () => sendRoomAction({ type: "room:leave" }),
      onToggleReady: (ready) => sendRoomAction({ type: "room:ready", payload: { ready } }),
      onAddAI: (seatIndex) => sendRoomAction({ type: "room:add_ai", payload: { seatIndex } }),
      onRemoveAI: (seatIndex) => sendRoomAction({ type: "room:remove_ai", payload: { seatIndex } }),
      onStart: () => sendRoomAction({ type: "room:start" }),
      onSendChat: (text) => sendRoomAction({ type: "room:chat", payload: { text } }),
      onUpdateConfig: (patch) => sendRoomAction({ type: "room:config", payload: patch }),
    });
    const next = content.querySelector<HTMLInputElement>(".chat-form input");
    if (next) {
      next.dataset.room = state.currentRoom.id;
      if (chatValue && prevRoom === state.currentRoom.id) next.value = chatValue;
      if (chatFocus && prevRoom === state.currentRoom.id) { next.focus(); if (cursor !== null) next.setSelectionRange(cursor, cursor); }
    }
  } else {
    renderLobbyView(content, state.rooms, state.user, state.wsConnected, {
      onRefresh: () => sendRoomAction({ type: "lobby:list" }),
      onCreateRoom: (config) => sendRoomAction({ type: "room:create", payload: config }),
      onJoinRoom: (roomId, password) => sendRoomAction({ type: "room:join", payload: { roomId, password } }),
    });
  }
}

async function bootstrap(): Promise<void> {
  if (state.token) {
    try {
      const { user } = await apiMe(state.token);
      state.user = user;
      ws.connect(state.token);
    } catch {
      setStoredToken(null);
      state.token = null;
    }
  }
  render();
}

void bootstrap();
