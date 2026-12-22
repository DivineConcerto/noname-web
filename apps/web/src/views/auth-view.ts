import type { AuthResponse } from "@noname/protocol";
import { apiLogin, apiRegister } from "../api.js";

export function renderAuthView(
  container: HTMLElement,
  onAuthenticated: (auth: AuthResponse) => void
): void {
  let mode: "login" | "register" = "login";
  let errorText = "";
  let busy = false;

  const render = (): void => {
    container.innerHTML = "";
    const card = document.createElement("div");
    card.className = "auth-container";

    const title = document.createElement("h1");
    title.className = "auth-title";
    title.textContent = "无名杀";
    card.appendChild(title);

    const sub = document.createElement("p");
    sub.className = "auth-subtitle";
    sub.textContent = "C/S 联机网页版 · 好友组队 / 人机补位";
    card.appendChild(sub);

    const tabs = document.createElement("div");
    tabs.className = "tabs";
    const loginTab = document.createElement("button");
    loginTab.type = "button";
    loginTab.textContent = "登录";
    if (mode === "login") loginTab.className = "active";
    loginTab.onclick = () => {
      mode = "login";
      errorText = "";
      render();
    };

    const regTab = document.createElement("button");
    regTab.type = "button";
    regTab.textContent = "注册";
    if (mode === "register") regTab.className = "active";
    regTab.onclick = () => {
      mode = "register";
      errorText = "";
      render();
    };

    tabs.append(loginTab, regTab);
    card.appendChild(tabs);

    const form = document.createElement("form");

    const userGroup = document.createElement("div");
    userGroup.className = "form-group";
    const userLabel = document.createElement("label");
    userLabel.textContent = "用户名";
    const userInput = document.createElement("input");
    userInput.type = "text";
    userInput.required = true; userInput.id = "auth-user"; userLabel.htmlFor = userInput.id; userInput.autocomplete = "username";
    userInput.placeholder = "3-24 位字母、数字或下划线";
    userGroup.append(userLabel, userInput);
    form.appendChild(userGroup);

    let nickInput: HTMLInputElement | null = null;
    if (mode === "register") {
      const nickGroup = document.createElement("div");
      nickGroup.className = "form-group";
      const nickLabel = document.createElement("label");
      nickLabel.textContent = "游戏昵称";
      nickInput = document.createElement("input");
      nickInput.type = "text";
      nickInput.required = true; nickInput.id = "auth-nick"; nickLabel.htmlFor = nickInput.id; nickInput.setAttribute("autocomplete","nickname");
      nickInput.placeholder = "局内显示名称";
      nickGroup.append(nickLabel, nickInput);
      form.appendChild(nickGroup);
    }

    const passGroup = document.createElement("div");
    passGroup.className = "form-group";
    const passLabel = document.createElement("label");
    passLabel.textContent = "密码";
    const passInput = document.createElement("input");
    passInput.type = "password";
    passInput.required = true; passInput.id = "auth-pass"; passLabel.htmlFor = passInput.id; passInput.autocomplete = mode === "login" ? "current-password" : "new-password";
    passInput.placeholder = "至少 6 位字符";
    passGroup.append(passLabel, passInput);
    form.appendChild(passGroup);

    const errDiv = document.createElement("div");
    errDiv.className = "form-error"; errDiv.setAttribute("role","alert");
    errDiv.textContent = errorText;
    form.appendChild(errDiv);

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "primary";
    submitBtn.style.width = "100%";
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "提交中..." : mode === "login" ? "进入大厅" : "注册并登录";
    form.appendChild(submitBtn);

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (busy) return;
      busy = true;
      errorText = "";
      errDiv.textContent = "";
      submitBtn.disabled = true;
      try {
        const res =
          mode === "login"
            ? await apiLogin({
                username: userInput.value.trim(),
                password: passInput.value,
              })
            : await apiRegister({
                username: userInput.value.trim(),
                nickname: nickInput?.value.trim() || userInput.value.trim(),
                password: passInput.value,
              });
        onAuthenticated(res);
      } catch (err) {
        errorText = err instanceof Error ? err.message : "操作失败";
        busy = false;
        submitBtn.disabled = false;
        errDiv.textContent = errorText;
      }
    };

    card.appendChild(form);
    container.appendChild(card);
  };

  render();
}
