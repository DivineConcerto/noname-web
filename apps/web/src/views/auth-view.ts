import type { AuthResponse } from "@noname/protocol";
import { apiLogin, apiRegister } from "../api.js";
import { addField, button, icon, node, seal } from "./ink-ui.js";

export function renderAuthView(container: HTMLElement,onAuthenticated:(auth:AuthResponse)=>void):void {
  let mode:"login"|"register"="login";
  let busy=false;
  const screen=node("main","ink-auth ink-surface");
  const story=node("section","ink-auth-story");
  story.setAttribute("aria-label","无名杀 · 江湖牌局");
  const frame=node("div","ink-auth-frame");
  frame.setAttribute("aria-hidden","true");
  const words=node("div","ink-auth-words");
  const mast=node("div","ink-auth-mast");
  mast.append(seal("策","ink-auth-stamp",0),node("span","ink-eyebrow","江湖牌局  /  THREE KINGDOMS"));
  const title=node("h1","ink-auth-logo","无名杀");
  const pitch=node("p","ink-auth-verse","江山作局，落子见心。");
  const description=node("p","ink-auth-desc","与好友同桌，在一局一局的交锋中看透身份、筹谋落牌。");
  const facts=node("ul","ink-auth-facts");
  for(const [label,value] of [["对局","身份局"],["人数","2–8 人"],["空席","可补人机"]]) {
    const fact=node("li");
    fact.append(node("small","",label),node("span","",value));facts.append(fact);
  }
  words.append(mast,title,pitch,description,facts);
  story.append(frame,words,node("span","ink-auth-coordinate","卷首  ·  江岸初朝"));

  const side=node("section","ink-auth-side");
  const card=node("div","ink-auth-card");
  const guide=node("div","ink-auth-guide");
  guide.append(node("span","ink-eyebrow","01 / 入席"),node("span","ink-auth-live","在线网页版"));
  const head=node("h2","ink-heading","请入席");
  const sub=node("p","ink-caption","登录后进入大厅，找一桌或开自己的局。");
  const tabs=node("div","ink-auth-tabs");
  tabs.setAttribute("aria-label","账号操作");
  const loginTab=button("登录"),registerTab=button("注册");
  tabs.append(loginTab,registerTab);
  const form=node("form","ink-auth-form");
  const user=node("input");user.name="username";user.type="text";user.required=true;
  user.autocomplete="username";user.minLength=3;user.maxLength=24;user.pattern="[A-Za-z0-9_]{3,24}";
  user.placeholder="3–24 位字母、数字或下划线";
  addField(form,"用户名",user,"auth-user");
  const nickname=node("input");nickname.name="nickname";nickname.required=false;nickname.maxLength=24;
  nickname.placeholder="其他玩家在桌上看到的名字";nickname.setAttribute("autocomplete","nickname");
  const nickField=addField(form,"游戏昵称",nickname,"auth-nick");

  const passwordField=node("div","ink-field");
  const passLabel=node("label","ink-label","密码");passLabel.htmlFor="auth-pass";
  const passwordWrap=node("div","ink-password");
  const password=node("input");password.id="auth-pass";password.name="password";password.type="password";
  password.required=true;password.minLength=6;password.maxLength=128;password.placeholder="至少 6 位字符";
  const visibility=button("显示密码","ink-btn-icon","eye");
  visibility.classList.add("ink-password-toggle");
  visibility.setAttribute("aria-pressed","false");
  visibility.onclick=()=>{
    const visible=password.type==="password";
    password.type=visible?"text":"password";
    visibility.setAttribute("aria-pressed",String(visible));
    visibility.replaceChildren(icon(visible?"crossedEye":"eye"),node("span","",visible?"隐藏密码":"显示密码"));
  };
  passwordWrap.append(password,visibility);passwordField.append(passLabel,passwordWrap);form.append(passwordField);
  const err=node("p","ink-form-error");err.setAttribute("role","alert");err.hidden=true;form.append(err);
  const submit=button("进入大厅","ink-btn-primary ink-auth-submit","arrow");submit.type="submit";form.append(submit);
  side.append(card,node("p","ink-auth-footer","无名杀 · 网页版   /   联机身份局"));
  card.append(guide,head,sub,tabs,form);
  screen.append(story,side);
  container.replaceChildren(screen);
  function update() {
    const register=mode==="register";
    nickField.hidden=!register;
    nickname.required=register;
    password.autocomplete=register?"new-password":"current-password";
    const toggles=[[loginTab,!register],[registerTab,register]] as const;
    for(const [tab,active] of toggles){
      tab.setAttribute("aria-pressed",String(active));
      tab.classList.toggle("active",active); tab.disabled=busy;
    }
    submit.disabled=busy;
    submit.querySelector("span")!.textContent=busy?"正在验证…":register?"注册并登录":"进入大厅";
    form.setAttribute("aria-busy",String(busy));
  }
  function switchMode(next:typeof mode){
    if(busy||next===mode)return;
    mode=next;err.hidden=true;err.textContent="";update();
  }
  loginTab.onclick=()=>switchMode("login");
  registerTab.onclick=()=>switchMode("register");
  form.onsubmit=async ev=>{
    ev.preventDefault();if(busy)return;
    busy=true;err.hidden=true;err.textContent="";update();
    try{
      const input={username:user.value.trim(),password:password.value};
      const auth=mode==="login"?await apiLogin(input):await apiRegister({...input,nickname:nickname.value.trim()||input.username});
      onAuthenticated(auth);
    }catch(e){
      err.textContent=e instanceof Error?e.message:"暂时无法连接，请重试。";err.hidden=false;
    }finally{busy=false;update();}
  };
  update();
}
