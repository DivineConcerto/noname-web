import type { RoomConfigPatch, RoomDetail, UserProfile } from "@noname/protocol";

export interface RoomViewCallbacks {
  onLeave: () => void;
  onToggleReady: (ready: boolean) => void;
  onAddAI: (seatIndex?: number) => void;
  onRemoveAI: (seatIndex: number) => void;
  onStart: () => void;
  onSendChat: (text: string) => void;
  onUpdateConfig: (patch: RoomConfigPatch) => void;
}

const CARD_PACK_OPTIONS = [
  { id: "standard", label: "标准包 (108张)" },
  { id: "extra", label: "军争 (53张)" },
  { id:"yingbian-full",label:"应变篇 (独立牌堆 161 张)" },
  { id: "yingbian", label: "应变精选 (40张，非原版牌堆)" },
];

const CHAR_PACK_OPTIONS = [
  { id: "standard", label: "标准包 (25将)" },
  { id: "feng", label: "风包 (8将)" },
  { id: "huo", label: "火包 (8将)" },
  { id: "lin", label: "林包 (8将)" },
  { id: "shan", label: "山包 (7将)" },
  { id: "refresh", label: "界限突破 (20将)" },
  { id: "shen", label: "神将 (12将)" },
  { id: "yijiang", label: "一将成名 (28将)" },
  { id: "sb", label: "谋攻篇 (16将)" },
  { id: "sp", label: "SP (24将)" },
  { id: "mobile", label: "移动版 (20将)" },
  { id: "old", label: "始计/怀旧 (16将)" },
  { id: "clan", label: "门阀士族 (20将)" },
  { id: "tw", label: "海外服 (20将)" },
  { id: "jsrg", label: "江山如故 (20将)" },
  { id: "xinghuo", label: "星河璀璨 (20将)" },
];

export function renderRoomView(
  container: HTMLElement,
  room: RoomDetail,
  me: UserProfile,
  callbacks: RoomViewCallbacks
): void {
  container.innerHTML = "";
  const page = document.createElement("div");
  page.className = "room-page";

  const isHost = room.hostUserId === me.id;
  const mySeat = room.seats.find((s) => s.kind === "human" && s.userId === me.id);
  const myReady = mySeat?.kind === "human" ? mySeat.ready : false;

  // Left panel: seats + controls
  const left = document.createElement("div");
  left.className = "panel";

  const titleRow = document.createElement("div");
  titleRow.style.display = "flex";
  titleRow.style.justifyContent = "space-between";
  titleRow.style.alignItems = "center";

  const h2 = document.createElement("h2");
  h2.style.margin = "0";
  const MODE_ZH: Record<string, string> = { identity: "身份场", doudizhu: "斗地主", guozhan: "国战", single: "单挑", versus: "对决" };
  h2.textContent = `${room.config.name}（${room.config.maxPlayers}人 · ${MODE_ZH[room.config.mode] ?? room.config.mode}）`;

  const leaveBtn = document.createElement("button");
  leaveBtn.type = "button";
  leaveBtn.className = "danger";
  leaveBtn.textContent = "退出房间";
  leaveBtn.onclick = () => callbacks.onLeave();
  titleRow.append(h2, leaveBtn);
  left.appendChild(titleRow);

  const info = document.createElement("div");
  info.style.fontSize = "13px";
  info.style.color = "var(--muted)";
  info.style.marginTop = "6px";
  info.textContent = room.config.autoFillAI
    ? "已开启「开局自动人机补位」：可以直接开始，空座位将由无名杀 AI 自动补齐。"
    : "未开启自动人机补位：请手动添加人机或等待好友加入。";
  left.appendChild(info);

  // Pack selector bar (Card Packs + Character Packs)
  const packBar = document.createElement("div");
  packBar.className = "pack-config-bar";

  const makePackRow = (
    title: string,
    options: { id: string; label: string }[],
    activeList: string[],
    field: "cardPacks" | "characterPacks"
  ) => {
    const row = document.createElement("div");
    row.className = "pack-row";
    const lbl = document.createElement("span");
    lbl.className = "pack-row-label";
    lbl.textContent = title;
    row.appendChild(lbl);

    for (const opt of options) {
      const active = activeList.includes(opt.id);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `pack-chip${active ? " active" : ""}`;
      chip.textContent = opt.label;
      chip.disabled = !isHost;
      chip.onclick = () => {
        if (!isHost) return;
        let next = active
          ? activeList.filter((x) => x !== opt.id)
          : [...activeList, opt.id];
        if (field === "cardPacks" && !active) next = opt.id === "yingbian-full" ? [opt.id] : next.filter(x=>x!=="yingbian-full");
        if (next.length === 0) return; // keep at least one pack enabled
        callbacks.onUpdateConfig({ [field]: next });
      };
      row.appendChild(chip);
    }
    return row;
  };

  packBar.append(
    makePackRow("牌堆扩展：", CARD_PACK_OPTIONS, room.config.cardPacks ?? ["standard", "extra"], "cardPacks"),
    makePackRow(
      "武将扩展：",
      CHAR_PACK_OPTIONS,
      room.config.characterPacks ?? ["standard", "feng", "huo", "lin", "shan", "refresh", "shen", "yijiang", "sb", "sp", "mobile", "old"],
      "characterPacks"
    )
  );
  left.appendChild(packBar);

  const grid = document.createElement("div");
  grid.className = "seat-grid";
  for (const seat of room.seats) {
    const card = document.createElement("div");
    card.className = `seat-card ${seat.kind}`;

    const seatNo = document.createElement("div");
    seatNo.style.fontSize = "12px";
    seatNo.style.color = "var(--muted)";
    seatNo.textContent = `${seat.seatIndex + 1} 号位`;
    card.appendChild(seatNo);

    if (seat.kind === "human") {
      const name = document.createElement("div");
      name.style.fontWeight = "600";
      name.textContent = `${seat.nickname}${seat.userId === room.hostUserId ? " 👑房主" : ""}`;
      const state = document.createElement("div");
      state.style.fontSize = "12px";
      state.style.color = seat.ready ? "#8ee08e" : "var(--muted)";
      state.textContent = `${seat.ready ? "已准备" : "未准备"} · ${seat.connected ? "在线" : "离线"}`;
      card.append(name, state);
    } else if (seat.kind === "ai") {
      const name = document.createElement("div");
      name.style.fontWeight = "600";
      name.textContent = `🤖 ${seat.nickname}`;
      const lvl = document.createElement("div");
      lvl.style.fontSize = "12px";
      lvl.style.color = "#8ecae6";
      lvl.textContent = seat.aiLevel === "hard" ? "高难 AI" : "标准 AI";
      card.append(name, lvl);
      if (isHost) {
        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.style.marginTop = "auto";
        rmBtn.style.padding = "4px 8px";
        rmBtn.style.fontSize = "12px";
        rmBtn.textContent = "移除人机";
        rmBtn.onclick = () => callbacks.onRemoveAI(seat.seatIndex);
        card.appendChild(rmBtn);
      }
    } else {
      const emptyTxt = document.createElement("div");
      emptyTxt.style.color = "var(--muted)";
      emptyTxt.style.fontSize = "13px";
      emptyTxt.textContent = "空座位";
      card.appendChild(emptyTxt);
      if (isHost) {
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.style.marginTop = "auto";
        addBtn.style.padding = "4px 8px";
        addBtn.style.fontSize = "12px";
        addBtn.textContent = "+ 添加人机";
        addBtn.onclick = () => callbacks.onAddAI(seat.seatIndex);
        card.appendChild(addBtn);
      }
    }

    grid.appendChild(card);
  }
  left.appendChild(grid);

  const controls = document.createElement("div");
  controls.style.display = "flex";
  controls.style.gap = "10px";
  controls.style.marginTop = "auto";

  if (isHost) {
    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.className = "primary";
    startBtn.textContent = "开始对局";
    startBtn.onclick = () => callbacks.onStart();
    controls.appendChild(startBtn);
  } else {
    const readyBtn = document.createElement("button");
    readyBtn.type = "button";
    readyBtn.className = myReady ? "" : "primary";
    readyBtn.textContent = myReady ? "取消准备" : "准备";
    readyBtn.onclick = () => callbacks.onToggleReady(!myReady);
    controls.appendChild(readyBtn);
  }

  left.appendChild(controls);

  // Right panel: room chat
  const right = document.createElement("div");
  right.className = "panel";
  const chatTitle = document.createElement("h3");
  chatTitle.style.margin = "0 0 10px";
  chatTitle.textContent = "房间聊天";
  right.appendChild(chatTitle);

  const msgBox = document.createElement("div");
  msgBox.className = "chat-messages";
  for (const m of room.chat) {
    const line = document.createElement("div");
    line.style.fontSize = "13px";
    const sender = document.createElement("strong");
    sender.style.color = "var(--gold)";
    sender.textContent = `${m.senderNickname}：`;
    const body = document.createElement("span");
    body.textContent = m.text;
    line.append(sender, body);
    msgBox.appendChild(line);
  }
  right.appendChild(msgBox);

  const chatForm = document.createElement("form");
  chatForm.className = "chat-form";
  const chatInput = document.createElement("input");
  chatInput.type = "text";
  chatInput.placeholder = "输入聊天内容...";
  const sendBtn = document.createElement("button");
  sendBtn.type = "submit";
  sendBtn.textContent = "发送";
  chatForm.append(chatInput, sendBtn);
  chatForm.onsubmit = (ev) => {
    ev.preventDefault();
    const txt = chatInput.value.trim();
    if (!txt) return;
    callbacks.onSendChat(txt);
    chatInput.value = "";
  };
  right.appendChild(chatForm);

  page.append(left, right);
  container.appendChild(page);
}
