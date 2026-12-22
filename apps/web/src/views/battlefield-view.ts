import { ChoiceDraft } from "../choice-draft.js";
import type {
  CardSnapshot,
  ChoiceRequest,
  ChoiceResponse,
  ClientGameState,
  Identity,
  VisualEvent,
} from "@noname/protocol";
import {
  BATTLEFIELD_BACKGROUNDS,
  BATTLEFIELD_BG_STORAGE_KEY,
  CARD_ART_URL,
  CHARACTER_PORTRAIT_URL,
} from "../data/asset-manifest.js";
import { CARD_ZH, CHAR_ZH, MARK_ZH, SKILL_INFO } from "../data/catalog.js";

export interface BattlefieldCallbacks {
  onLeaveRoom: () => void;
  onSubmitChoice: (response: ChoiceResponse) => void;
  onToggleMute: () => void;
  isMuted: () => boolean;
}


function currentBackgroundIndex(): number {
  let id: string | null = null;
  try {
    id = localStorage.getItem(BATTLEFIELD_BG_STORAGE_KEY);
  } catch {
    id = null;
  }
  const idx = BATTLEFIELD_BACKGROUNDS.findIndex((b) => b.id === id);
  return idx >= 0 ? idx : 0;
}

function showBgToast(arena: HTMLElement, text: string): void {
  arena.querySelector(".ty-bg-toast")?.remove();
  const t = document.createElement("div");
  t.className = "ty-bg-toast ss-prompt-banner";
  t.textContent = text;
  arena.appendChild(t);
  window.setTimeout(() => t.remove(), 1600);
}

const TEN_YEAR = "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI";
const SHOUSHA = "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui";

const PHASE_IMG: Record<string, string> = {
  phaseZhunbei: `${SHOUSHA}/lbtn/images/hhks.png`,
  phaseJudge: `${SHOUSHA}/lbtn/images/pdjd.png`,
  phaseDraw: `${SHOUSHA}/lbtn/images/mpjd.png`,
  phaseUse: `${SHOUSHA}/lbtn/images/cpjd.png`,
  phaseDiscard: `${SHOUSHA}/lbtn/images/qpjd.png`,
  phaseJieshu: `${SHOUSHA}/lbtn/images/hhjs.png`,
};

const IDENTITY_ZH: Record<Identity, string> = {
  zhu: "主公",
  zhong: "忠臣",
  fan: "反贼",
  nei: "内奸",
  unknown: "未知",
};

const GROUP_ZH: Record<string, string> = {
  wei: "魏",
  shu: "蜀",
  wu: "吴",
  qun: "群",
  shen: "神",
  jin: "晋",
};

const GUESS_CYCLE = ["", "忠", "反", "内"] as const;
const draft = new ChoiceDraft();
let activeGame: string | null = null;
const privateGuesses = new Map<string, number>();
let autoSortEnabled = true;
let logDrawerOpen = false;

function suitSymbol(suit: string): { symbol: string; isRed: boolean } {
  switch (suit) {
    case "spade": return { symbol: "♠", isRed: false };
    case "heart": return { symbol: "♥", isRed: true };
    case "club": return { symbol: "♣", isRed: false };
    case "diamond": return { symbol: "♦", isRed: true };
    default: return { symbol: "", isRed: false };
  }
}

function rankLabel(num: number): string {
  if (num === 1) return "A";
  if (num === 11) return "J";
  if (num === 12) return "Q";
  if (num === 13) return "K";
  return num > 0 ? String(num) : "";
}

function cardLabel(name: string, nature?: string): string {
  const base = CARD_ZH[name] ?? name;
  if (name === "sha" && nature === "fire") return "火杀";
  if (name === "sha" && nature === "thunder") return "雷杀";
  if (name === "sha" && nature === "ice") return "冰杀";
  return base;
}

function sortCards(cards: CardSnapshot[]): CardSnapshot[] {
  const typeOrder: Record<string, number> = { basic: 0, trick: 1, delay: 2, equip: 3 };
  return [...cards].sort((a, b) => {
    const ta = typeOrder[a.type ?? "basic"] ?? 4;
    const tb = typeOrder[b.type ?? "basic"] ?? 4;
    if (ta !== tb) return ta - tb;
    if (a.name !== b.name) return a.name.localeCompare(b.name);
    return a.number - b.number;
  });
}

function makeActionable(el: HTMLElement, label: string): void {
  el.tabIndex = 0;
  el.setAttribute("role", "button");
  el.setAttribute("aria-label", label);
  el.addEventListener("keydown", (ev) => {
    if (ev.target === el && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); el.click(); }
  });
}

function createPortrait(charId: string, cls: string): HTMLImageElement {
  const img = document.createElement("img");
  img.className = cls;
  img.decoding = "async";
  img.alt = CHAR_ZH[charId] ?? charId;
  img.src =
    CHARACTER_PORTRAIT_URL[charId] ??
    `/assets/beautify/image/character/${charId}.jpg`;
  return img;
}

function resolveCardArtUrl(name: string, nature?: string): string {
  if (name === "sha" && nature === "fire" && CARD_ART_URL["sha_fire"]) {
    return CARD_ART_URL["sha_fire"];
  }
  if (name === "sha" && nature === "thunder" && CARD_ART_URL["sha_thunder"]) {
    return CARD_ART_URL["sha_thunder"];
  }
  if (name === "sha" && nature === "ice" && CARD_ART_URL.sha_ice) return CARD_ART_URL.sha_ice;
  return CARD_ART_URL[name] ?? `${TEN_YEAR}/image/card/${name}.webp`;
}

function createCardElement(
  card: CardSnapshot,
  extraCls = ""
): HTMLDivElement {
  const tile = document.createElement("div");
  tile.className = `card ty-card${extraCls ? " " + extraCls : ""}`;
  if (card.name === "hidden") {
    tile.classList.add("ty-card-back");
    tile.title = "未知手牌";
    tile.textContent = "暗牌";
    return tile;
  }
  const tagNames:Record<string,string>={kongchao:"空巢",fujia:"富甲",canqu:"残躯",zhuzhan:"助战",add:"目标+1",remove:"去一目标",damage:"伤害+1",hit:"不可响应",gain:"获得响应牌",draw:"摸一张"};
  const tags=(card.yingbianTags??[]).map(t=>tagNames[t.replace("yingbian_","")]??"");
  tile.title = [cardLabel(card.name, card.nature),tags.join("·")].filter(Boolean).join(" · ");
  if (tags.length) {const label=document.createElement("span");label.className="ty-rule-tags";label.textContent=tags.join("·");tile.appendChild(label);}

  const img = document.createElement("img");
  img.className = "card-art";
  img.decoding = "async";
  img.src = resolveCardArtUrl(card.name, card.nature);
  img.alt = cardLabel(card.name, card.nature);
  tile.appendChild(img);
  const caption = document.createElement("span");
  caption.className = "ty-card-caption";
  caption.textContent = card.viewAs ? "视为"+cardLabel(card.viewAs,card.viewAsNature) : cardLabel(card.name, card.nature);
  if (card.viewAs) tile.title+=" · "+caption.textContent;
  tile.appendChild(caption);

  const corner = document.createElement("div");
  corner.className = "suit-num";
  const s = suitSymbol(card.suit);
  const cls = s.isRed ? "suit-red" : "suit-black";
  corner.innerHTML = `<span class="${cls}">${rankLabel(card.number)}</span><span class="${cls}" style="font-size:13px">${s.symbol}</span>`;
  tile.appendChild(corner);

  return tile;
}

function identityImgUrl(id: Identity): string {
  switch (id) {
    case "zhu": return `${TEN_YEAR}/image/decoration/identity_zhu.png`;
    case "zhong": return `${TEN_YEAR}/image/decoration/identity_zhong.png`;
    case "fan": return `${TEN_YEAR}/image/decoration/identity_fan.png`;
    case "nei": return `${TEN_YEAR}/image/decoration/identity_nei.png`;
    default: return `${TEN_YEAR}/image/decoration/identity_cai.png`;
  }
}

function deadStampUrl(id: Identity): string {
  switch (id) {
    case "zhu": return `${TEN_YEAR}/image/decoration/dead_zhu.png`;
    case "zhong": return `${TEN_YEAR}/image/decoration/dead_zhong.png`;
    case "fan": return `${TEN_YEAR}/image/decoration/dead_fan.png`;
    case "nei": return `${TEN_YEAR}/image/decoration/dead_nei.png`;
    default: return `${TEN_YEAR}/image/decoration/dead_fan.png`;
  }
}

function formatChineseChoiceLabel(raw: string): string {
  return raw
    .replace(/\(WEI /g, "(魏 ")
    .replace(/\(SHU /g, "(蜀 ")
    .replace(/\(WU /g, "(吴 ")
    .replace(/\(QUN /g, "(群 ")
    .replace(/\(SHEN /g, "(神 ").replace(/\(JIN /g,"(晋 ");
}

export function renderBattlefieldView(
  container: HTMLElement,
  state: ClientGameState,
  pendingChoice: ChoiceRequest | null,
  recentEvents: VisualEvent[],
  callbacks: BattlefieldCallbacks
): HTMLElement {
  if (activeGame !== state.gameId) {
    privateGuesses.clear(); draft.bind(null); activeGame = state.gameId; logDrawerOpen = false;
  }
  draft.bind(pendingChoice);
  const existing = container.querySelector<HTMLElement>("#arena");
  const wrap = existing?.parentElement ?? document.createElement("div");
  wrap.className = "battlefield-wrap";
  const bgIndex = currentBackgroundIndex();
  wrap.style.setProperty("--battlefield-bg", `url("${BATTLEFIELD_BACKGROUNDS[bgIndex]!.url}")`);

  const arena = existing ?? document.createElement("div");
  // Keep the WebGL context and running overlay effects when applying a new snapshot.
  for (const child of [...arena.children]) {
    if (!child.matches(".ty-spine-canvas,.target-lines-svg,.fx-skill-banner,.ty-bg-toast")) child.remove();
  }
  arena.id = "arena";
  arena.className = "decadeUI";
  arena.dataset.layout = "nova";
  arena.dataset.number = String(state.players.length);

  // ==================== TOP-LEFT 手杀ui HUD ====================
  const topLeft = document.createElement("div");
  topLeft.className = "ss-top-left";

  const pileBox = document.createElement("div");
  pileBox.className = "ss-pile-box";
  pileBox.innerHTML = `
    <img src="${SHOUSHA}/lbtn/images/cardback.png" alt="牌堆" />
    <span>牌堆 <strong>${state.drawPileCount}</strong></span>
    <span style="opacity:0.5">·</span>
    <span>第 <strong>${state.roundNumber}</strong> 轮</span>
  `;
  topLeft.appendChild(pileBox);

  if (state.myIdentity) {
    const idPill = document.createElement("div");
    idPill.className = "ss-identity-pill";
    idPill.innerHTML = `
      <img src="${identityImgUrl(state.myIdentity)}" alt="${IDENTITY_ZH[state.myIdentity]}" />
      <span>${IDENTITY_ZH[state.myIdentity]}</span>
    `;
    topLeft.appendChild(idPill);
  }
  arena.appendChild(topLeft);

  // ==================== TOP-RIGHT 手杀ui HUD ====================
  const topRight = document.createElement("div");
  topRight.className = "ss-top-right";

  const muteBtn = document.createElement("button");
  muteBtn.type = "button";
  muteBtn.className = "ss-hud-btn";
  muteBtn.textContent = callbacks.isMuted() ? "🔇 静音" : "🔊 音效";
  muteBtn.onclick = () => {
    callbacks.onToggleMute();
    muteBtn.textContent = callbacks.isMuted() ? "🔇 静音" : "🔊 音效";
  };

  const bgBtn = document.createElement("button");
  bgBtn.type = "button";
  bgBtn.className = "ss-hud-btn bg-switch-btn";
  bgBtn.textContent = "背景";
  bgBtn.title = `切换背景（当前：${BATTLEFIELD_BACKGROUNDS[bgIndex]!.label}）`;
  bgBtn.onclick = () => {
    const next = (currentBackgroundIndex() + 1) % BATTLEFIELD_BACKGROUNDS.length;
    const bg = BATTLEFIELD_BACKGROUNDS[next]!;
    try {
      localStorage.setItem(BATTLEFIELD_BG_STORAGE_KEY, bg.id);
    } catch {
      /* ignore */
    }
    wrap.style.setProperty("--battlefield-bg", `url("${bg.url}")`);
    bgBtn.title = `切换背景（当前：${bg.label}）`;
    showBgToast(arena, `背景：${bg.label}`);
  };

  const logToggleBtn = document.createElement("button");
  logToggleBtn.type = "button";
  logToggleBtn.className = "ss-hud-btn";
  logToggleBtn.textContent = logDrawerOpen ? "隐藏战报" : "战报";

  const exitBtn = document.createElement("button");
  exitBtn.type = "button";
  exitBtn.className = "ss-hud-btn danger";
  exitBtn.textContent = "退出";
  exitBtn.onclick = () => callbacks.onLeaveRoom();

  topRight.append(muteBtn, bgBtn, logToggleBtn, exitBtn);
  arena.appendChild(topRight);

  // ==================== CENTER PLAY ZONE ====================
  const centerZone = document.createElement("div");
  centerZone.className = "ty-center-zone";
  const active = state.players.find(p=>p.playerId===state.currentPlayerId);
  const statusLine=document.createElement("div");statusLine.className="table-turn-label";
  statusLine.textContent=state.phase==="chooseCharacter" ? "准备开局 · 选将" : state.phase==="gameOver" ? "本局结算" :
    active ? (active.playerId===state.viewerPlayerId ? "你的回合" : (CHAR_ZH[active.character??""]??active.nickname)+"的回合") : "等待开局";
  centerZone.appendChild(statusLine);


  const phaseImgSrc = PHASE_IMG[state.phase];
  if (phaseImgSrc) {
    const pImg = document.createElement("img");
    pImg.className = "ty-phase-banner";
    pImg.src = phaseImgSrc;
    pImg.alt = state.phase;
    centerZone.appendChild(pImg);
  }

  const recentCardsRow = document.createElement("div");
  recentCardsRow.className = "ty-recent-cards";
  for (const rc of state.recentDiscard.slice(-4)) {
    recentCardsRow.appendChild(createCardElement(rc, "table-card"));
  }
  centerZone.appendChild(recentCardsRow);
  arena.appendChild(centerZone);

  // ==================== SEATS LAYER (十周年UI player.css) ====================
  const seatsLayer = document.createElement("div");
  seatsLayer.className = "ty-seats-layer";

  const selectedCardIds = draft.cards;
  const selectedTargetIds = draft.targets;
  let refreshConfirmation = () => {};
  function refreshSelections(): void {
    arena.querySelectorAll<HTMLElement>("[data-choice-card]").forEach((el) => {
      const yes = selectedCardIds.has(el.dataset.choiceCard!);
      if (yes && (pendingChoice?.selectCardRange?.[1]??0)>1) el.dataset.pickOrder=String([...selectedCardIds].indexOf(el.dataset.choiceCard!)+1);
      else delete el.dataset.pickOrder;
      el.classList.toggle("selected", yes); el.setAttribute("aria-pressed", String(yes));
    });
    arena.querySelectorAll<HTMLElement>(".selectable-target").forEach((el) => {
      const yes = selectedTargetIds.has(el.dataset.playerId!);
      el.classList.toggle("selected-target", yes); el.setAttribute("aria-pressed", String(yes));
    });
    refreshConfirmation();
  }
  function bindCard(el: HTMLElement, id: string, max: number): void {
    el.dataset.choiceCard = id;
    makeActionable(el, el.title);
    el.onclick = () => { draft.toggle(selectedCardIds, id, max); refreshSelections(); };
  }

  const myIndex = Math.max(
    0,
    state.players.findIndex((p) => p.playerId === state.viewerPlayerId)
  );
  const totalSeats = state.players.length;

  for (let i = 0; i < totalSeats; i++) {
    const p = state.players[i]!;
    const relPos = (i - myIndex + totalSeats) % totalSeats;

    const seat = document.createElement("div");
    seat.className = `player ty-seat${p.isCurrentTurn ? " current-turn" : ""}${!p.alive ? " dead" : ""}${p.jiuActive ? " is-jiu-active" : ""}`;
    if (p.playerId===state.viewerPlayerId) {
      const badge=document.createElement("span");badge.className="ty-own-seat";badge.textContent="我";seat.appendChild(badge);
    }
    seat.dataset.position = String(p.seatIndex);
    seat.dataset.relPos = String(relPos);
    seat.dataset.playerId = p.playerId;
    if (p.group) seat.dataset.group = p.group;

    // 1. Portrait (fills right 82% beside .camp-wrap)
    const avatarWrap = document.createElement("div");
    avatarWrap.className = "avatar-wrap";
    if (p.character) {
      avatarWrap.appendChild(createPortrait(p.character, "avatar"));
    }
    seat.appendChild(avatarWrap);

    // 2. Left vertical Kingdom Camp Bar (.camp-wrap)
    const campWrap = document.createElement("div");
    campWrap.className = "camp-wrap";
    if (p.group) campWrap.dataset.camp = p.group;

    const campBack = document.createElement("div");
    campBack.className = "camp-back";
    campWrap.appendChild(campBack);

    if (p.group) {
      const emblem = document.createElement("img");
      emblem.className = "camp-emblem";
      emblem.src = `${TEN_YEAR}/image/decoration/name_${p.group}.png`;
      emblem.alt = GROUP_ZH[p.group] ?? p.group;
      campWrap.appendChild(emblem);
    }

    const cName = document.createElement("div");
    cName.className = "camp-char-name";
    cName.textContent = p.character ? (CHAR_ZH[p.character] ?? p.character) : "选将中";
    campWrap.appendChild(cName);
    seat.appendChild(campWrap);

    // 3. Nickname ribbon
    const nickEl = document.createElement("div");
    nickEl.className = "player-nick";
    nickEl.textContent = p.nickname;
    seat.appendChild(nickEl);

    // 4. HP Magatamas column (bottom-left below camp bar)
    const hpWrap = document.createElement("div");
    hpWrap.className = "hp-wrap";
    const cap = Math.max(p.maxHp, p.hp, 0);
    const tier = p.hp <= 1 ? "hp-low" : p.hp <= 2 ? "hp-mid" : "hp-high";
    if (cap <= 5) {
      for (let h = 0; h < cap; h++) {
        const dot = document.createElement("div");
        dot.className = `hp-magatama ${h < p.hp ? tier : "hp-empty"}`;
        hpWrap.appendChild(dot);
      }
    } else {
      const hpTxt = document.createElement("div");
      hpTxt.className = "hp-text-badge";
      hpTxt.textContent = `${p.hp}/${p.maxHp}`;
      hpWrap.appendChild(hpTxt);
      const dot = document.createElement("div");
      dot.className = `hp-magatama ${tier}`;
      hpWrap.appendChild(dot);
    }
    if (p.hujia > 0) {
      const shield = document.createElement("span"); shield.className = "ty-shield";
      shield.textContent = "盾" + p.hujia; shield.title = "护甲 " + p.hujia; hpWrap.appendChild(shield);
    }
    seat.appendChild(hpWrap);

    // 5. Identity badge (top-right, clickable to mark guess)
    const idBtn = document.createElement("button");
    idBtn.type = "button";
    idBtn.className = "identity-box";
    const showRealId = p.identityShown || p.playerId === state.viewerPlayerId;
    const idImg = document.createElement("img");
    idImg.src = identityImgUrl(showRealId ? p.identity : "unknown");
    idImg.alt = showRealId ? IDENTITY_ZH[p.identity] : "未知身份";
    idBtn.appendChild(idImg);
    if (!showRealId) {
      const gIdx = privateGuesses.get(p.playerId) ?? 0;
      const gText = GUESS_CYCLE[gIdx] ?? "";
      const pill = document.createElement("span");
      pill.className = "guess-pill";
      pill.textContent = gText || "?";
      pill.style.display = gText ? "block" : "none";
      idBtn.appendChild(pill);
      idBtn.onclick = (ev) => {
        ev.stopPropagation();
        const nextIdx = ((privateGuesses.get(p.playerId) ?? 0) + 1) % GUESS_CYCLE.length;
        privateGuesses.set(p.playerId, nextIdx);
        const label = GUESS_CYCLE[nextIdx] ?? "";
        pill.textContent = label || "?";
        pill.style.display = label ? "block" : "none";
      };
    }
    seat.appendChild(idBtn);

    // Dead stamp
    if (!p.alive) {
      const dImg = document.createElement("img");
      dImg.className = "dead-stamp";
      dImg.src = deadStampUrl(p.identity);
      dImg.alt = "阵亡";
      seat.appendChild(dImg);
    }

    // 6. Real 十周年UI Hand Card Count badge (card_count.png)
    const countBadge = document.createElement("div");
    countBadge.className = "card-count";
    countBadge.textContent = String(p.handCount);
    seat.appendChild(countBadge);

    // 7. Linked chain, TurnedOver mask, Jiu badge, Marks
    if (p.linked) {
      const chainImg = document.createElement("img");
      chainImg.className = "chain-img";
      chainImg.src = `${TEN_YEAR}/assets/image/tie_suo.png`;
      chainImg.alt = "横置";
      seat.appendChild(chainImg);
    }
    if (p.turnedOver) {
      const toMask = document.createElement("div");
      toMask.className = "turnover-mask";
      toMask.textContent = "翻面";
      seat.appendChild(toMask);
    }
    if (p.jiuActive) {
      const jiuPill = document.createElement("div");
      jiuPill.className = "jiu-pill";
      jiuPill.textContent = "酒";
      seat.appendChild(jiuPill);
    }
    if (p.marks && Object.keys(p.marks).length > 0) {
      const mRow = document.createElement("div");
      mRow.className = "marks-row";
      for (const [mKey, mVal] of Object.entries(p.marks)) {
        if (mVal <= 0) continue;
        const pill = document.createElement("span");
        pill.className = "mark-pill";
        pill.textContent = `${MARK_ZH[mKey] ?? mKey}×${mVal}`;
        mRow.appendChild(pill);
      }
      if (mRow.childNodes.length > 0) seat.appendChild(mRow);
    }

    // 8. Judge zone icons (lebu / bingliang / shandian)
    if (p.judges.length > 0) {
      const jRow = document.createElement("div");
      jRow.className = "judges-row";
      for (const j of p.judges) {
        const jImg = document.createElement("img");
        jImg.src =
          (j.viewAs ?? j.name) === "lebu"
            ? `${TEN_YEAR}/assets/image/lebu.png`
            : (j.viewAs ?? j.name) === "bingliang"
              ? `${TEN_YEAR}/assets/image/bingliang.png`
              : `${TEN_YEAR}/assets/image/shandian.png`;
        jImg.title = cardLabel(j.viewAs ?? j.name);
        jRow.appendChild(jImg);
      }
      seat.appendChild(jRow);
    }

    // 9. Equip strips at bottom of portrait
    if (p.equips.length > 0) {
      const eqBox = document.createElement("div");
      eqBox.className = "equips-box";
      for (const eq of p.equips) {
        const row = document.createElement("div");
        row.className = "equip-strip";
        const s = suitSymbol(eq.suit);
        row.innerHTML = `<span>${cardLabel(eq.name)}</span><span class="${s.isRed ? "suit-red" : ""}" style="color:${s.isRed ? "#ff8a8a" : "#e8dcc4"}">${s.symbol}${rankLabel(eq.number)}</span>`;
        eqBox.appendChild(row);
      }
      seat.appendChild(eqBox);
    }

    // 10. Target selection binding
    if (pendingChoice?.candidateTargetIds?.includes(p.playerId)) {
      seat.classList.add("selectable-target");
      makeActionable(seat, `选择目标：${p.nickname}`);
      seat.onclick = () => {
        draft.toggle(selectedTargetIds, p.playerId, pendingChoice.selectTargetRange?.[1] ?? 1);
        refreshSelections();
      };
    }

    seatsLayer.appendChild(seat);
  }
  arena.appendChild(seatsLayer);

  // ==================== BATTLE LOG DRAWER ====================
  const logDrawer = document.createElement("div");
  logDrawer.className = `ty-log-drawer${logDrawerOpen ? "" : " collapsed"}`;
  const logTitle = document.createElement("div");
  logTitle.className = "battle-log-title";
  logTitle.textContent = "战报日志";
  logDrawer.appendChild(logTitle);
  const logList = document.createElement("div");
  logList.className = "battle-log-list";
  for (const ev of recentEvents.slice(-40)) {
    if (ev.type === "log_text") {
      const line = document.createElement("div");
      const txt = ev.text;
      const cls =
        txt.includes("伤害") || txt.includes("阵亡") || txt.includes("失去")
          ? "log-damage"
          : txt.includes("回复") || txt.includes("桃")
          ? "log-heal"
          : txt.includes("发动") || txt.includes("技能")
          ? "log-skill"
          : "log-card";
      line.className = `log-line ${cls}`;
      line.textContent = txt;
      logList.appendChild(line);
    }
  }
  logDrawer.appendChild(logList);
  arena.appendChild(logDrawer);

  logToggleBtn.onclick = () => {
    logDrawerOpen = !logDrawerOpen;
    logDrawer.classList.toggle("collapsed", !logDrawerOpen);
    logToggleBtn.textContent = logDrawerOpen ? "隐藏战报" : "战报";
    logList.scrollTop = logList.scrollHeight;
  };

  // ==================== FLOATING 手杀ui CONTROLS (confirm-bg-c.png) ====================
  const hasModalChoice =
    pendingChoice &&
    ((pendingChoice.buttons && pendingChoice.buttons.length > 0) ||
      (pendingChoice.kind === "chooseCard" &&
        pendingChoice.candidateCards &&
        pendingChoice.candidateCards.some((c) => ![...state.myHand,...state.myStoredCards??[]].some((h) => h.cardId === c.cardId))));

  const ctrlBar = document.createElement("div");
  ctrlBar.className = "ss-controls-bar";

  if (pendingChoice && !hasModalChoice) {
    const promptEl = document.createElement("div");
    promptEl.className = "ss-prompt-banner";
    promptEl.setAttribute("role", "status");
    promptEl.textContent = pendingChoice.prompt;
    ctrlBar.appendChild(promptEl);

    const btnRow = document.createElement("div");
    btnRow.className = "ss-control-btns";

    if (pendingChoice.controls && pendingChoice.controls.length > 0) {
      for (const ctrl of pendingChoice.controls) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ss-ctrl-btn${ctrl === "取消" ? " cancel" : ""}`;
        b.textContent = ctrl;
        b.onclick = () =>
          callbacks.onSubmitChoice({
            choiceId: pendingChoice.choiceId,
            confirmed: ctrl !== "取消",
            control: ctrl,
          });
        btnRow.appendChild(b);
      }
    } else {
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "ss-ctrl-btn";
      okBtn.textContent = "确定";
      refreshConfirmation = () => { okBtn.disabled = !draft.ready(pendingChoice); };
      okBtn.onclick = () =>
        callbacks.onSubmitChoice({
          choiceId: pendingChoice.choiceId,
          confirmed: true,
          ...(selectedCardIds.size > 0 ? { cardIds: Array.from(selectedCardIds) } : {}),
          ...(selectedTargetIds.size > 0 ? { targetIds: Array.from(selectedTargetIds) } : {}),
        });
      btnRow.appendChild(okBtn);

      if (!pendingChoice.forced) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "ss-ctrl-btn cancel";
        cancelBtn.textContent = pendingChoice.kind === "chooseToUse" ? "结束出牌" : "取消";
        cancelBtn.onclick = () =>
          callbacks.onSubmitChoice({
            choiceId: pendingChoice.choiceId,
            confirmed: false,
          });
        btnRow.appendChild(cancelBtn);
      }
    }
    ctrlBar.appendChild(btnRow);
  } else if (state.phase === "gameOver") {
    const promptEl = document.createElement("div");
    promptEl.className = "ss-prompt-banner";
    const result = state.winner === "zhu" ? "主忠方获胜" : state.winner === "fan" ? "反贼方获胜" :
      state.winner === "nei" ? "内奸获胜" : state.winner === "draw" ? "平局" : "对局中断";
    promptEl.setAttribute("role", "status");
    promptEl.textContent = `本局已结束 · ${result}`;
    ctrlBar.appendChild(promptEl);
  }
  arena.appendChild(ctrlBar);

  // ==================== BOTTOM 手杀ui SKILL PANEL + HAND CARD FAN ====================
  const bottomBar = document.createElement("div");
  bottomBar.className = "ss-bottom-bar";

  // 1. 手杀ui Skill Control
  const skillCtrl = document.createElement("div");
  skillCtrl.className = "skill-control";
  const enableBox = document.createElement("div");
  enableBox.className = "enable";

  const mePlayer = state.players.find((p) => p.playerId === state.viewerPlayerId);
  const mySkills = Array.from(
    new Set([
      ...(mePlayer?.skills ?? []).filter((s) => s !== "longdan_shan"),
      ...(pendingChoice?.candidateSkills ?? []),
    ])
  );
  const usableSkillSet = new Set(pendingChoice?.candidateSkills ?? []);

  for (const sid of mySkills) {
    const info = SKILL_INFO[sid] ?? { name: sid, desc: "" };
    const usable = Boolean(pendingChoice && usableSkillSet.has(sid));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `skillitem${usable ? " usable" : ""}`;
    btn.textContent = info.name;
    btn.title = info.desc || info.name;
    if (usable && pendingChoice) {
      btn.onclick = () =>
        callbacks.onSubmitChoice({
          choiceId: pendingChoice.choiceId,
          confirmed: true,
          skill: sid,
          ...(selectedCardIds.size > 0 ? { cardIds: Array.from(selectedCardIds) } : {}),
          ...(selectedTargetIds.size > 0 ? { targetIds: Array.from(selectedTargetIds) } : {}),
        });
    }
    enableBox.appendChild(btn);
  }
  skillCtrl.appendChild(enableBox);
  bottomBar.appendChild(skillCtrl);

  // 2. Hand Card Fan (full 十周年UI .webp card skins!)
  const handTray = document.createElement("div");
  handTray.className = "handcards-tray";
  const displayHand = autoSortEnabled ? sortCards(state.myHand) : state.myHand;
  const hasCardPrompt = Boolean(pendingChoice?.candidateCardIds && !hasModalChoice);

  const inOx = new Set(state.myStoredCards?.map(c=>c.cardId));
  for (const card of [...displayHand,...state.myStoredCards??[]]) {
    const isSelectable = Boolean(
      hasCardPrompt && pendingChoice?.candidateCardIds?.includes(card.cardId)
    );
    const tile = createCardElement(
      card,
      isSelectable ? "selectable" : hasCardPrompt ? "dimmed" : ""
    );

    if (inOx.has(card.cardId)) { tile.classList.add("ty-stored-card"); tile.title += " · 木牛中的牌"; }
    if (isSelectable) {
      bindCard(tile, card.cardId, pendingChoice?.selectCardRange?.[1] ?? 1);

    }
    handTray.appendChild(tile);
  }
  bottomBar.appendChild(handTray);

  // 3. Auto-sort button (手杀ui auto.png)
  const sortBtn = document.createElement("button");
  sortBtn.type = "button";
  sortBtn.className = `ss-sort-btn${autoSortEnabled ? "" : " off"}`;
  sortBtn.setAttribute("aria-label", "自动理牌");
  sortBtn.setAttribute("aria-pressed", String(autoSortEnabled));
  sortBtn.title = autoSortEnabled ? "自动理牌：开" : "自动理牌：关";
  sortBtn.onclick = () => {
    autoSortEnabled = !autoSortEnabled;
    renderBattlefieldView(container, state, pendingChoice, recentEvents, callbacks);
  };
  bottomBar.appendChild(sortBtn);

  arena.appendChild(bottomBar);

  // ==================== AUTHENTIC 十周年UI DIALOG (dialog.png) ====================
  if (hasModalChoice && pendingChoice) {
    const backdrop = document.createElement("div");
    backdrop.className = "ty-modal-backdrop";

    const dialog = document.createElement("div");
    dialog.className = "ty-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", pendingChoice.prompt);

    const title = document.createElement("div");
    title.className = "ty-dialog-title";
    title.textContent = pendingChoice.prompt;
    dialog.appendChild(title);

    if (pendingChoice.buttons && pendingChoice.buttons.length > 0) {
      const grid = document.createElement("div");
      grid.className = "ty-char-grid";

      for (const b of pendingChoice.buttons) {
        if (b.kind === "character" && b.characterId) {
          const opt = document.createElement("div");
          opt.className = "ty-char-option";
          makeActionable(opt, b.label);
          opt.appendChild(createPortrait(b.characterId, "char-pic"));
          const meta = document.createElement("div");
          meta.className = "char-meta";
          const formatted = formatChineseChoiceLabel(b.label);
          const [zhTitle, sub] = formatted.split(" (");
          meta.textContent = zhTitle ?? CHAR_ZH[b.characterId] ?? b.characterId;
          if (sub) { const small = document.createElement("small"); small.textContent = "(" + sub; meta.appendChild(small); }
          opt.appendChild(meta);
          opt.onclick = () =>
            callbacks.onSubmitChoice({
              choiceId: pendingChoice.choiceId,
              confirmed: true,
              buttonIds: [b.id],
            });
          grid.appendChild(opt);
        } else if (b.card) {
          const tile = createCardElement(b.card, "selectable");
          tile.style.marginLeft = "0";
          makeActionable(tile, b.label);
          tile.onclick = () =>
            callbacks.onSubmitChoice({
              choiceId: pendingChoice.choiceId,
              confirmed: true,
              buttonIds: [b.id],
            });
          grid.appendChild(tile);
        } else {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ss-ctrl-btn";
          btn.textContent = formatChineseChoiceLabel(b.label);
          btn.onclick = () =>
            callbacks.onSubmitChoice({
              choiceId: pendingChoice.choiceId,
              confirmed: true,
              buttonIds: [b.id],
            });
          grid.appendChild(btn);
        }
      }
      dialog.appendChild(grid);
    } else if (pendingChoice.candidateCards && pendingChoice.candidateCards.length > 0) {
      const grid = document.createElement("div");
      grid.className = "ty-char-grid";
      for (const c of pendingChoice.candidateCards) {
        const tile = createCardElement(c, "selectable");
        tile.style.marginLeft = "0";
        if (pendingChoice.candidateCardIds?.includes(c.cardId)) bindCard(tile, c.cardId, pendingChoice.selectCardRange?.[1] ?? 1);
        else { tile.classList.remove("selectable"); tile.setAttribute("aria-disabled","true"); }
        grid.appendChild(tile);
      }
      dialog.appendChild(grid);
      const ok = document.createElement("button");
      ok.type = "button"; ok.className = "ss-ctrl-btn";
      refreshConfirmation = () => {
        const [min, max] = pendingChoice.selectCardRange ?? [1, 1];
        ok.disabled = !draft.ready(pendingChoice);
        ok.textContent = `确定 · ${selectedCardIds.size}/${min === max ? String(max) : min + "–" + max}`;
      };
      ok.onclick = () => callbacks.onSubmitChoice({ choiceId: pendingChoice.choiceId, confirmed: true, cardIds: [...selectedCardIds] });
      dialog.appendChild(ok);
    }

    if (!pendingChoice.forced) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "ss-ctrl-btn cancel";
      cancel.textContent = "取消";
      cancel.onclick = () =>
        callbacks.onSubmitChoice({
          choiceId: pendingChoice.choiceId,
          confirmed: false,
        });
      dialog.appendChild(cancel);
    }

    backdrop.appendChild(dialog);
    arena.appendChild(backdrop);
  }

  if (!existing) { wrap.appendChild(arena); container.replaceChildren(wrap); }
  refreshSelections();
  return arena;
}
