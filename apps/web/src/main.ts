import "./styles.css";
import "./styles/ten-year-ui.css";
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
      showToast(msg.payload.message);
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
      if (state.currentRoom && msg.payload.roomId !== state.currentRoom.id) break;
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

function paint(): void {
  const inBattle = Boolean(state.token && state.user && state.gameState);
  document.documentElement.classList.toggle("in-battlefield", inBattle);
  document.body.classList.toggle("in-battlefield", inBattle);
  const previousContent = inBattle && currentArenaEl?.isConnected ? currentArenaEl.closest("main") : null;
  const chat = appRoot.querySelector<HTMLInputElement>(".chat-form input");
  const chatValue = chat?.value; const chatFocus = chat && chat === document.activeElement;
  const prevRoom = chat?.dataset.room;
  const cursor = chatFocus ? chat.selectionStart : null;
  document.body.classList.toggle("game-offline", !state.wsConnected);
  if (!previousContent) { appRoot.replaceChildren(); currentArenaEl = null; }

  if (!state.user || !state.token) {
    renderAuthView(appRoot, (auth) => {
      state.token = auth.token;
      state.user = auth.user;
      setStoredToken(auth.token);
      ws.connect(auth.token);
      render();
    });
    return;
  }

  const topbar = document.createElement("header");
  topbar.className = "topbar";

  const brand = document.createElement("div");
  brand.className = "brand";
  brand.textContent = "无名杀 · 在线三国杀";

  const userBar = document.createElement("div");
  userBar.className = "user-bar";
  const statusDot = document.createElement("span");
  statusDot.textContent = state.wsConnected ? "● 已连接" : "○ 连接中...";
  statusDot.style.color = state.wsConnected ? "#8ee08e" : "#f3c46c";
  const nameSpan = document.createElement("span");
  nameSpan.textContent = `${state.user.nickname} (@${state.user.username})`;
  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.style.padding = "4px 10px";
  logoutBtn.style.fontSize = "12px";
  logoutBtn.textContent = "退出登录";
  logoutBtn.onclick = () => logout();
  userBar.append(statusDot, nameSpan, logoutBtn);

  topbar.append(brand, userBar);
  if (!previousContent) appRoot.appendChild(topbar);

  const content = previousContent ?? document.createElement("main");
  content.style.flex = "1";
  content.style.display = "flex";
  content.style.flexDirection = "column";
  if (!previousContent) appRoot.appendChild(content);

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
    renderRoomView(content, state.currentRoom, state.user, {
      onLeave: () => ws.send({ type: "room:leave" }),
      onToggleReady: (ready) => ws.send({ type: "room:ready", payload: { ready } }),
      onAddAI: (seatIndex) => ws.send({ type: "room:add_ai", payload: { seatIndex } }),
      onRemoveAI: (seatIndex) => ws.send({ type: "room:remove_ai", payload: { seatIndex } }),
      onStart: () => ws.send({ type: "room:start" }),
      onSendChat: (text) => ws.send({ type: "room:chat", payload: { text } }),
      onUpdateConfig: (patch) => ws.send({ type: "room:config", payload: patch }),
    });
    const next = content.querySelector<HTMLInputElement>(".chat-form input");
    if (next) {
      next.dataset.room = state.currentRoom.id;
      if (chatValue && prevRoom === state.currentRoom.id) next.value = chatValue;
      if (chatFocus && prevRoom === state.currentRoom.id) { next.focus(); if (cursor !== null) next.setSelectionRange(cursor, cursor); }
    }
  } else {
    renderLobbyView(content, state.rooms, {
      onRefresh: () => ws.send({ type: "lobby:list" }),
      onCreateRoom: (config) => ws.send({ type: "room:create", payload: config }),
      onJoinRoom: (roomId, password) => ws.send({ type: "room:join", payload: { roomId, password } }),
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
