import type { RoomConfig, RoomSummary, UserProfile } from "@noname/protocol";
import { DEFAULT_CARD_PACKS, DEFAULT_CHARACTER_PACKS } from "@noname/protocol/room-defaults";
import { addField, button, framedPanel, icon, node, openDialog, seal, sectionTitle } from "./ink-ui.js";

export interface LobbyViewCallbacks {
  onRefresh: () => void;
  onCreateRoom: (config: RoomConfig) => void;
  onJoinRoom: (roomId: string, password?: string) => void;
}
interface LobbyView {
  page: HTMLElement;
  update: (rooms: RoomSummary[], user: UserProfile, connected: boolean) => void;
}
const views=new WeakMap<HTMLElement,LobbyView>();
const statusLabels={waiting:"招募中",playing:"对局中",finished:"已结束"} as const;
const tabs=[["all","全部"],["available","可加入"],["2","双人"],["5","五人"],["8","八人"]] as const;
type Tab=typeof tabs[number][0];
const canJoin=(r:RoomSummary)=>r.status==="waiting" && r.humanCount+r.aiCount<r.maxPlayers;

export function renderLobbyView(container:HTMLElement,rooms:RoomSummary[],user:UserProfile,connected:boolean,callbacks:LobbyViewCallbacks):void {
  const running=views.get(container);
  if(running?.page.parentElement===container){running.update(rooms,user,connected);return;}
  const page=node("div","ink-world ink-lobby");
  const mast=node("section","ink-mast");
  const identity=node("div","ink-mast-copy");
  identity.append(node("p","ink-eyebrow","策室  /  THE LOBBY"),node("h1","ink-heading","江湖大厅"),
    node("p","ink-caption","选一桌同席，或开一局等朋友。"));
  const create=button("+ 创建房间","ink-btn-primary");
  create.onclick=()=>createRoomDialog();
  mast.append(identity,create);
  const columns=node("div","ink-lobby-layout");
  const board=framedPanel("ink-lobby-board");
  const boardHead=node("div","ink-board-head");
  const roomTitle=sectionTitle("ROOM LIST","对局名册");
  const refresh=button("刷新列表","ink-btn-subtle","rotate");
  refresh.onclick=()=>callbacks.onRefresh();
  boardHead.append(roomTitle,refresh);
  const toolbar=node("div","ink-lobby-tools");
  const topics=node("div","ink-filters");
  topics.setAttribute("aria-label","筛选房间");
  const filterButtons=new Map<Tab,HTMLButtonElement>();
  let tab:Tab="all",query="",pageNumber=0;
  let values:RoomSummary[]=rooms;
  let online=connected;
  let quickOpen=false;
  const search=node("input");
  search.type="search";search.placeholder="搜房名或房间号";search.autocomplete="off";
  search.setAttribute("aria-label","搜索房间");
  const searchWrap=node("label","ink-search");searchWrap.append(icon("search"),search);
  search.oninput=()=>{query=search.value.trim().toLowerCase();pageNumber=0;paintRows();};
  for(const [id,label] of tabs){
    const btn=button(label,"ink-filter");
    btn.onclick=()=>{tab=id;pageNumber=0;paintRows();};
    topics.append(btn);filterButtons.set(id,btn);
  }
  toolbar.append(topics,searchWrap);

  const list=node("div","ink-list-wrap");
  const table=node("table","ink-room-table");
  table.setAttribute("aria-label","对局房间");
  const head=node("thead");
  const headerRow=node("tr");
  for(const mark of ["房间 / 房主","模式","座位","状态","操作"]){const th=node("th","",mark);th.scope="col";headerRow.append(th);}
  head.append(headerRow);
  const body=node("tbody");table.append(head,body);
  const empty=node("div","ink-empty-rooms");
  const emptyIcon=seal("席","",2);
  const emptyTitle=node("strong");
  const emptyCopy=node("p","ink-caption");
  const emptyAction=button("开一桌","ink-btn-subtle","plus");
  emptyAction.onclick=()=>createRoomDialog();
  empty.append(emptyIcon,emptyTitle,emptyCopy,emptyAction);
  list.append(table,empty);
  const foot=node("div","ink-lobby-foot");
  const count=node("span","ink-caption");count.setAttribute("role","status");
  const paging=node("div","ink-page-buttons");
  const prev=button("上一页","ink-btn-subtle"),next=button("下一页","ink-btn-subtle");
  prev.onclick=()=>{pageNumber--;paintRows();};next.onclick=()=>{pageNumber++;paintRows();};
  paging.append(prev,next);foot.append(count,paging);
  board.append(boardHead,toolbar,list,foot);
  const side=node("aside","ink-lobby-side");
  const profile=framedPanel("ink-profile");
  const avatar=node("div","ink-profile-seal");
  const account=node("p","ink-account"), handle=node("p","ink-caption");
  profile.append(node("p","ink-eyebrow","我的名帖"),avatar,account,handle);
  const guide=framedPanel("ink-guide");
  guide.append(node("p","ink-eyebrow","身份局"),node("h2","ink-heading","同席对局"),
    node("p","ink-caption","房主选席位与扩展。人未到齐，也可以由人机补位。"));
  const specs=node("ul","ink-guide-list");
  for(const [text,glyph] of [["2–8 人同桌","person"],["标准、军争与独立应变牌堆","layers"],["可商量牌局设置后再准备","chat"]] as const){
    const line=node("li");line.append(icon(glyph),node("span","",text));specs.append(line);
  }
  guide.append(specs);
  const instant=button("开双人练习","ink-btn-subtle","flag");
  instant.title="创建一间可由人机补位的双人房";
  instant.onclick=()=>{quickOpen=true;createRoomDialog();};
  guide.append(instant);
  side.append(profile,guide);
  columns.append(board,side);
  page.append(mast,columns);
  container.replaceChildren(page);

  const cfg=(name:string, maxPlayers:number, autoFillAI:boolean, password:string):RoomConfig=>({
    name,mode:"identity",maxPlayers,autoFillAI,enabledPacks:[...DEFAULT_CARD_PACKS],cardPacks:[...DEFAULT_CARD_PACKS],
    characterPacks:[...DEFAULT_CHARACTER_PACKS],...(password?{password}:{}),
  });
  function createRoomDialog(){
    if(!online)return;
    const dialog=openDialog(page,"创建房间","设置席位和入房规则。牌堆与武将包可在开局前调整。");
    const form=node("form","ink-dialog-form");
    const name=node("input");name.type="text";name.required=true;name.maxLength=40;
    name.value=quickOpen?"双人练习":`${user.nickname}的牌局`;
    addField(form,"房间名",name,"create-name");
    const settings=node("div","ink-dialog-settings");
    const mode=node("select");const identity=node("option","","身份局");identity.value="identity";mode.append(identity);
    addField(settings,"游戏模式",mode,"create-mode");
    const seats=node("select");
    for(let i=2;i<=8;i++){const opt=node("option","",`${i} 人`);opt.value=String(i);seats.append(opt);}
    seats.value=quickOpen?"2":"5";
    addField(settings,"最大人数",seats,"create-seats");
    form.append(settings);
    quickOpen=false;
    const password=node("input");password.type="password";password.autocomplete="new-password";password.maxLength=32;
    password.placeholder="可选，留空则公开加入";
    addField(form,"房间密码",password,"create-password");
    const label=node("label","ink-checkbox");
    const fill=node("input");fill.type="checkbox";fill.checked=true;label.append(fill,node("span","","空座位由人机补位"));
    form.append(label);
    const actions=node("div","ink-dialog-actions");
    const cancel=button("取消","ink-btn-subtle");cancel.onclick=()=>dialog.close();
    const submit=button("创建","ink-btn-primary","arrow");submit.type="submit";
    actions.append(cancel,submit);form.append(actions);dialog.append(form);
    form.onsubmit=ev=>{
      ev.preventDefault();if(!online)return;
      if(!name.value.trim()){name.focus();return;}
      callbacks.onCreateRoom(cfg(name.value.trim(),Number(seats.value),fill.checked,password.value));
    };
    dialog.showModal();
  }
  function askPassword(room:RoomSummary){
    const dialog=openDialog(page,"加入加锁房间",`向房主获取密码后即可加入「${room.name}」。`);
    const form=node("form","ink-dialog-form");
    const password=node("input");password.type="password";password.required=true;password.maxLength=32;
    password.autocomplete="off";addField(form,"房间密码",password,"join-password");
    const actions=node("div","ink-dialog-actions");
    const cancel=button("取消","ink-btn-subtle");cancel.onclick=()=>dialog.close();
    const enter=button("加入","ink-btn-primary","arrow");enter.type="submit";actions.append(cancel,enter);
    form.append(actions);dialog.append(form);
    form.onsubmit=ev=>{ev.preventDefault();if(online)callbacks.onJoinRoom(room.id,password.value);};
    dialog.showModal();
  }
  function paintRows(){
    for(const [id,btn] of filterButtons){btn.classList.toggle("active",id===tab);btn.setAttribute("aria-pressed",String(id===tab));}
    const chosen=values.filter(room=>(tab==="all"||tab==="available"&&canJoin(room)||tab===String(room.maxPlayers)) &&
      (!query||[room.id,room.id.replace(/^r_/,""),room.name,room.hostNickname].some(value=>value.toLowerCase().includes(query))));
    const show=[...chosen].sort((a,b)=>Number(canJoin(b))-Number(canJoin(a))||b.createdAt-a.createdAt);
    const size=9;const pages=Math.max(1,Math.ceil(show.length/size));
    pageNumber=Math.max(0,Math.min(pageNumber,pages-1));const fragment=document.createDocumentFragment();
    for(const r of show.slice(pageNumber*size,pageNumber*size+size)){
      const row=node("tr","ink-room-row");
      const nameCell=node("td","ink-room-name");
      nameCell.append(seal(r.name));
      const meta=node("div");
      const main=node("span","ink-room-name-text");
      if(r.hasPassword){const lock=icon("lock");lock.setAttribute("data-locked","true");main.append(lock);}
      main.append(node("strong","",r.name));
      const host=node("small","ink-caption",`${r.hostNickname} · #${r.id.replace(/^r_/,"")}`);
      meta.append(main,host);nameCell.append(meta);
      const mode=node("td","ink-room-mode","身份局");
      const seat=node("td","ink-room-count",`${r.humanCount+r.aiCount} / ${r.maxPlayers}`);
      seat.title=`真人 ${r.humanCount}，人机 ${r.aiCount}`;
      const state=node("td","ink-room-state");
      state.append(node("span",`ink-status status-${r.status}`,canJoin(r)?statusLabels[r.status]:r.status==="waiting"?"已满":statusLabels[r.status]));
      const operate=node("td","ink-room-operation");
      const join=button(canJoin(r)?"加入房间":statusLabels[r.status]==="招募中"?"已满":statusLabels[r.status],canJoin(r)?"ink-btn-subtle":"ink-btn-muted");
      join.disabled=!online||!canJoin(r);join.onclick=()=>r.hasPassword?askPassword(r):callbacks.onJoinRoom(r.id);
      operate.append(join);row.append(nameCell,mode,seat,state,operate);fragment.append(row);
    }
    body.replaceChildren(fragment);
    table.hidden=show.length===0;empty.hidden=show.length>0;
    emptyAction.hidden=values.length>0;
    emptyTitle.textContent=values.length?"没有符合条件的房间":"席位尚待来客";
    emptyCopy.textContent=values.length?"试试清空搜索，或选择「全部」。":"自己开一桌，可约好友，也可先和人机练习。";
    paging.hidden=pages<=1;
    prev.disabled=pageNumber===0;next.disabled=pageNumber+1>=pages;
    count.textContent=pages>1?`${show.length} 间 · 第 ${pageNumber+1} / ${pages} 页`:`${show.length} 间房 · ${show.filter(canJoin).length} 间可加入`;
  }
  function update(list:RoomSummary[],current:UserProfile,isOnline:boolean){
    values=list;user=current;online=isOnline;
    account.textContent=current.nickname;handle.textContent=`@${current.username}`;
    avatar.replaceChildren(seal(current.nickname,"ink-profile-emblem"));
    for(const item of [create,refresh,instant,emptyAction])item.disabled=!online;
    paintRows();
  }
  update(rooms,user,connected);views.set(container,{page,update});
}
