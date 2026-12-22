import type { RoomConfigPatch, RoomDetail, RoomSeat, UserProfile } from "@noname/protocol";
import { button, framedPanel, icon, node, seal, sectionTitle } from "./ink-ui.js";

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

const seatKey = (seat: RoomSeat) => String(seat.seatIndex+1).padStart(2,"0");
function roomSeatName(seat:RoomSeat){return seat.kind==="empty"?"空席":seat.nickname.replace(/^人机·/,"");}
function seatStatus(seat:RoomSeat,isHost:boolean){
  if(seat.kind==="empty")return {status:"空座位",tone:"empty"};
  if(seat.kind==="ai")return {status:"人机已就绪",tone:"ready"};
  if(!seat.connected)return {status:"离线",tone:"empty"};
  if(isHost)return {status:"房主",tone:"host"};
  return {status:seat.ready?"已准备":"待准备",tone:seat.ready?"ready":"waiting"};
}

export function renderRoomView(
  container:HTMLElement,room:RoomDetail,me:UserProfile,connected:boolean,callbacks:RoomViewCallbacks,
):void {
  const previous=container.querySelector<HTMLElement>(".ink-room");
  const sameRoom=previous?.dataset.room===room.id;
  const settingsOpen=sameRoom ? previous.querySelector<HTMLDetailsElement>(".ink-pack-detail")?.open??true : true;
  const oldChat=sameRoom ? previous.querySelector<HTMLElement>(".ink-messages") : null;
  const oldAtEnd=!oldChat||oldChat.scrollHeight-oldChat.clientHeight-oldChat.scrollTop<30;
  const oldScroll=oldChat?.scrollTop??0;
  const page=node("div","ink-world ink-room");
  page.dataset.room=room.id;
  const host=room.hostUserId===me.id;
  const human=room.seats.filter((seat):seat is Extract<RoomSeat,{kind:"human"}>=>seat.kind==="human");
  const meSeat=human.find(s=>s.userId===me.id);
  const humanReady=human.filter(seat=>seat.ready&&seat.connected).length;
  const occupants=room.seats.filter(seat=>seat.kind!=="empty").length;
  const ready=Boolean(human.every(seat=>seat.ready&&seat.connected)&&(room.config.autoFillAI||occupants>=2));
  const ref=room.id.replace(/^r_/,"");
  const crumb=button("返回大厅","ink-btn-subtle","back");crumb.onclick=()=>callbacks.onLeave();crumb.disabled=!connected;
  const mast=node("section","ink-mast ink-room-mast");
  const about=node("div","ink-mast-copy");
  about.append(node("p","ink-eyebrow","策室  /  WAITING ROOM"),node("h1","ink-heading",room.config.name),
    node("p","ink-caption",`身份局 · ${room.config.maxPlayers} 席 · ${room.config.hasPassword?"加锁房间":"公开房间"}`));
  const meta=node("div","ink-mast-actions");
  const code=button(`#${ref}`,"ink-btn-subtle","copy");
  code.title="复制房间号";
  const copied=node("span","ink-copy-status");copied.setAttribute("role","status");
  code.onclick=async()=>{
    try{await navigator.clipboard.writeText(ref);copied.textContent="房间号已复制";}
    catch{copied.textContent=`房间号：${ref}`;}
  };
  meta.append(code,crumb,copied);mast.append(about,meta);
  const layout=node("div","ink-prepare-layout");

  const board=framedPanel("ink-seat-board");
  const boardHead=node("div","ink-board-head");
  const title=sectionTitle("THE TABLE","对局席位");
  const occupancy=node("p","ink-counter");
  occupancy.append(node("strong","",String(occupants)),node("span","",` / ${room.config.maxPlayers} 已入席`));
  boardHead.append(title,occupancy);board.append(boardHead);
  const seatGrid=node("div","ink-seat-grid");seatGrid.dataset.seats=String(room.seats.length);
  seatGrid.setAttribute("aria-label","对局座位");
  for(const seat of room.seats){
    const hostSeat=seat.kind==="human"&&room.hostUserId===seat.userId;
    const state=seatStatus(seat,hostSeat);
    const tile=node("article",`ink-seat-tile seat-${seat.kind} seat-${state.tone}`);
    tile.setAttribute("aria-label",`${seat.seatIndex+1} 号位 ${roomSeatName(seat)} ${state.status}`);
    const index=node("div","ink-seat-index");
    index.append(node("span","",`席 ${seatKey(seat)}`),node("i","ink-seat-dot"));
    tile.append(index);
    const art=node("div","ink-seat-art");
    art.append(seal(seat.kind==="empty"?"席":roomSeatName(seat),"ink-seat-emblem",seat.seatIndex));
    const label=node("div","ink-seat-label");
    const name=node("strong","",roomSeatName(seat));
    if(seat.kind==="human" && seat.userId===me.id) name.append(node("span","ink-seat-self","我"));
    const caption=node("small",`ink-seat-state state-${state.tone}`,state.status);
    label.append(name,caption);
    tile.append(art,label);
    if(host&&seat.kind!=="human"){
      const action=button(seat.kind==="ai"?"移除人机":"+ 添加人机","ink-seat-action");
      action.disabled=!connected;
      action.onclick=()=>seat.kind==="ai"?callbacks.onRemoveAI(seat.seatIndex):callbacks.onAddAI(seat.seatIndex);
      tile.append(action);
    }
    seatGrid.append(tile);
  }
  board.append(seatGrid);
  const boardFoot=node("p","ink-seat-legend");
  boardFoot.append(icon(room.config.autoFillAI?"check":"person"),
    node("span","",room.config.autoFillAI?"开局时，空席由人机补上。":"空位等好友，也可由房主添加人机。"));
  board.append(boardFoot);

  const side=framedPanel("ink-ready-panel");
  const readyHeading=sectionTitle("READY CHECK","入席准备");
  const roll=node("div","ink-ready-roll");
  roll.setAttribute("aria-label","已入席玩家");
  for(const seat of room.seats){
    if(seat.kind==="empty")continue;
    const hostSeat=seat.kind==="human"&&room.hostUserId===seat.userId;
    const state=seatStatus(seat,hostSeat);
    const row=node("div","ink-ready-person");
    row.append(seal(roomSeatName(seat),"",seat.seatIndex),node("span","ink-ready-name",roomSeatName(seat)),
      node("small",`state-${state.tone}`,state.status));
    roll.append(row);
  }
  const start=button(host?"开始对局":meSeat?.ready?"取消准备":"准备",
    `ink-ready-button ${!host&&meSeat?.ready?"ink-btn-subtle":"ink-btn-primary"}`,host?"arrow":"check");
  start.disabled=!connected||(host?!ready:!meSeat);
  start.onclick=()=>host?callbacks.onStart():callbacks.onToggleReady(!meSeat?.ready);
  const statusText=!connected?"正在恢复连接，准备状态会同步。":host
    ? !ready ? humanReady<human.length ? `真人已准备 ${humanReady} / ${human.length}。等待其他玩家。` : "至少需要两个席位才可开局。"
      : "都已就绪，随时可以开局。"
    : meSeat?.ready?"已准备，等待房主开局。":"确认席位后即可准备。";
  side.append(readyHeading,roll,start,node("p","ink-caption ink-ready-note",statusText));

  const settings=framedPanel("ink-settings");
  const details=node("details","ink-pack-detail");details.open=settingsOpen;
  const summary=node("summary","ink-pack-summary");
  summary.append(icon("layers"),sectionTitle("TABLE RULES","规则与扩展"),node("span","ink-summary-chevron","⌄"));
  details.append(summary);
  const inner=node("div","ink-pack-inner");
  const packs=(name:string, options:typeof CARD_PACK_OPTIONS, chosen:string[], field:"cardPacks"|"characterPacks")=>{
    const group=node("div","ink-pack-group");
    group.append(node("h3","",name));
    const chips=node("div","ink-pack-options");
    for(const option of options){
      const active=chosen.includes(option.id);
      const chip=button(option.label,`pack-chip ink-pack-chip${active?" active":""}`);
      chip.setAttribute("aria-pressed",String(active));
      chip.disabled=!host||!connected;
      chip.onclick=()=>{
        const next=active?chosen.filter(id=>id!==option.id):option.id==="yingbian-full"?[option.id]:
          [...chosen.filter(id=>id!=="yingbian-full"),option.id];
        if(next.length)callbacks.onUpdateConfig({[field]:next});
      };
      chips.append(chip);
    }
    group.append(chips);return group;
  };
  inner.append(node("p","ink-caption",host?"点选启用。独立应变牌堆不和其他牌堆叠加。":"仅房主可修改扩展。"),
    packs("牌堆",CARD_PACK_OPTIONS,room.config.cardPacks,"cardPacks"),
    packs("武将",CHAR_PACK_OPTIONS,room.config.characterPacks,"characterPacks"));
  const aiLabel=node("label","ink-checkbox");const aiFill=node("input");
  aiFill.type="checkbox";aiFill.checked=room.config.autoFillAI;aiFill.disabled=!host||!connected;
  aiFill.onchange=()=>callbacks.onUpdateConfig({autoFillAI:aiFill.checked});
  aiLabel.append(aiFill,node("span","","开局时自动补人机"));inner.append(aiLabel);
  details.append(inner);settings.append(details);

  const chat=framedPanel("ink-room-chat");
  const chatHead=node("div","ink-board-head");
  chatHead.append(sectionTitle("TABLE CHAT","房间聊天"));
  const feed=node("div","chat-messages ink-messages");feed.setAttribute("role","log");feed.setAttribute("aria-label","房间消息");
  if(!room.chat.length)feed.append(node("p","ink-caption","暂无消息，可以先和同桌打个招呼。"));
  for(const msg of room.chat){
    const line=node("div",`ink-message ${msg.isSystem?"ink-message-system":""}`);
    line.append(node("strong","",msg.isSystem?"系统":msg.senderNickname),node("span","",msg.text));
    feed.append(line);
  }
  const form=node("form","chat-form ink-chat-form");
  const input=node("input");
  input.placeholder="输入聊天内容...";input.setAttribute("aria-label","房间聊天消息");input.type="text";input.maxLength=300;
  input.autocomplete="off";input.dataset.room=room.id;input.disabled=!connected;
  const send=button("发送","ink-btn-subtle","arrow");send.type="submit";send.disabled=!connected;
  form.onsubmit=ev=>{ev.preventDefault();const text=input.value.trim();if(!text||!connected)return;callbacks.onSendChat(text);input.value="";};
  form.append(input,send);chat.append(chatHead,feed,form);
  layout.append(board,side,chat,settings);
  page.append(mast,layout);
  container.replaceChildren(page);
  feed.scrollTop=oldAtEnd?feed.scrollHeight:oldScroll;
}
