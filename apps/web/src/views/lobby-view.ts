import type { GameMode, RoomConfig, RoomSummary } from "@noname/protocol";

const MODE_LABELS: Record<GameMode, string> = {
  identity: "身份局",
  doudizhu: "斗地主",
  guozhan: "国战",
  single: "单挑",
  versus: "对决",
};

export interface LobbyViewCallbacks {
  onRefresh: () => void;
  onCreateRoom: (config: RoomConfig) => void;
  onJoinRoom: (roomId: string, password?: string) => void;
}

export function renderLobbyView(
  container: HTMLElement,
  rooms: RoomSummary[],
  callbacks: LobbyViewCallbacks
): void {
  container.innerHTML = "";
  const page = document.createElement("div");
  page.className = "lobby-page";

  const header = document.createElement("div");
  header.className = "lobby-header";
  const title = document.createElement("h2");
  title.style.margin = "0";
  title.textContent = `游戏大厅（${rooms.length} 个房间）`;

  const actions = document.createElement("div");
  actions.style.display = "flex";
  actions.style.gap = "10px";

  const refreshBtn = document.createElement("button");
  refreshBtn.type = "button";
  refreshBtn.textContent = "刷新列表";
  refreshBtn.onclick = () => callbacks.onRefresh();

  const createBtn = document.createElement("button");
  createBtn.type = "button";
  createBtn.className = "primary";
  createBtn.textContent = "+ 创建房间";
  createBtn.onclick = () => openCreateModal();

  actions.append(refreshBtn, createBtn);
  header.append(title, actions);
  page.appendChild(header);

  if (rooms.length === 0) {
    const empty = document.createElement("div");
    empty.className = "panel";
    empty.style.textAlign = "center";
    empty.style.padding = "48px 20px";
    empty.style.color = "var(--muted)";
    empty.textContent = "暂无房间，点击右上角「创建房间」与好友或人机开局吧！";
    page.appendChild(empty);
  } else {
    const grid = document.createElement("div");
    grid.className = "room-grid";
    for (const room of rooms) {
      const card = document.createElement("div");
      card.className = "room-card";

      const top = document.createElement("div");
      top.className = "room-card-header";
      const nameEl = document.createElement("span");
      nameEl.className = "room-card-title";
      nameEl.textContent = `${room.hasPassword ? "🔒 " : ""}${room.name}`;

      const statusEl = document.createElement("span");
      statusEl.className = `badge ${room.status}`;
      statusEl.textContent = room.status === "waiting" ? "等待中" : room.status === "playing" ? "游戏中" : "已结束";
      top.append(nameEl, statusEl);

      const meta = document.createElement("div");
      meta.style.fontSize = "13px";
      meta.style.color = "var(--muted)";
      meta.textContent = `模式：${MODE_LABELS[room.mode]} · 房主：${room.hostNickname}`;

      const counts = document.createElement("div");
      counts.style.fontSize = "13px";
      counts.textContent = `真人 ${room.humanCount} / 人机 ${room.aiCount} / 总座位 ${room.maxPlayers}${room.autoFillAI ? "（开局自动补人机）" : ""}`;

      const joinBtn = document.createElement("button");
      joinBtn.type = "button";
      joinBtn.className = "primary";
      joinBtn.disabled = room.status !== "waiting";
      joinBtn.textContent = room.status === "waiting" ? "加入房间" : "对局中";
      joinBtn.onclick = () => {
        if (room.hasPassword) {
          const pwd = window.prompt("请输入房间密码：");
          if (pwd === null) return;
          callbacks.onJoinRoom(room.id, pwd);
        } else {
          callbacks.onJoinRoom(room.id);
        }
      };

      card.append(top, meta, counts, joinBtn);
      grid.appendChild(card);
    }
    page.appendChild(grid);
  }

  container.appendChild(page);

  function openCreateModal(): void {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";

    const modal = document.createElement("div");
    modal.className = "modal";

    const h3 = document.createElement("h3");
    h3.style.marginTop = "0";
    h3.textContent = "创建新房间";
    modal.appendChild(h3);

    const form = document.createElement("form");

    const nameGroup = document.createElement("div");
    nameGroup.className = "form-group";
    nameGroup.innerHTML = "<label>房间名称</label>";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.required = true;
    nameInput.value = "好友开黑房";
    nameGroup.appendChild(nameInput);
    form.appendChild(nameGroup);

    const modeGroup = document.createElement("div");
    modeGroup.className = "form-group";
    modeGroup.innerHTML = "<label>游戏模式</label>";
    const modeSelect = document.createElement("select");
    for (const [value, label] of Object.entries(MODE_LABELS)) {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = value === "identity" ? label : label + " · 尚未开放";
      opt.disabled = value !== "identity";
      modeSelect.appendChild(opt);
    }
    modeGroup.appendChild(modeSelect);
    form.appendChild(modeGroup);

    const maxGroup = document.createElement("div");
    maxGroup.className = "form-group";
    maxGroup.innerHTML = "<label>房间人数（2-8人）</label>";
    const maxSelect = document.createElement("select");
    for (let n = 2; n <= 8; n++) {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = `${n} 人局`;
      if (n === 5) opt.selected = true;
      maxSelect.appendChild(opt);
    }
    maxGroup.appendChild(maxSelect);
    form.appendChild(maxGroup);

    const aiGroup = document.createElement("div");
    aiGroup.style.display = "flex";
    aiGroup.style.alignItems = "center";
    aiGroup.style.gap = "8px";
    aiGroup.style.marginBottom = "14px";
    const aiCheckbox = document.createElement("input");
    aiCheckbox.type = "checkbox";
    aiCheckbox.checked = true;
    aiCheckbox.id = "autoFillAI";
    const aiLabel = document.createElement("label");
    aiLabel.htmlFor = "autoFillAI";
    aiLabel.textContent = "开始时自动用人机补满空位";
    aiGroup.append(aiCheckbox, aiLabel);
    form.appendChild(aiGroup);

    const pwdGroup = document.createElement("div");
    pwdGroup.className = "form-group";
    pwdGroup.innerHTML = "<label>房间密码（可选）</label>";
    const pwdInput = document.createElement("input");
    pwdInput.type = "text";
    pwdInput.placeholder = "留空则公开加入";
    pwdGroup.appendChild(pwdInput);
    form.appendChild(pwdGroup);

    const footer = document.createElement("div");
    footer.style.display = "flex";
    footer.style.justifyContent = "flex-end";
    footer.style.gap = "10px";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "取消";
    cancelBtn.onclick = () => backdrop.remove();

    const okBtn = document.createElement("button");
    okBtn.type = "submit";
    okBtn.className = "primary";
    okBtn.textContent = "创建";

    footer.append(cancelBtn, okBtn);
    form.appendChild(footer);

    form.onsubmit = (ev) => {
      ev.preventDefault();
      callbacks.onCreateRoom({
        name: nameInput.value.trim() || "好友开黑房",
        mode: modeSelect.value as GameMode,
        maxPlayers: Number(maxSelect.value),
        autoFillAI: aiCheckbox.checked,
        enabledPacks: ["standard"],
      cardPacks: ["standard", "extra"],
      characterPacks: ["standard", "feng", "huo", "lin", "shan", "refresh", "shen", "yijiang", "sb", "sp", "mobile", "old"],
        password: pwdInput.value.trim() || undefined,
      });
      backdrop.remove();
    };

    modal.appendChild(form);
    backdrop.appendChild(modal);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) backdrop.remove();
    };
    document.body.appendChild(backdrop);
  }
}
