const paths = {
  plus: "M12 5v14M5 12h14",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  back: "M20 12H5m6-6-6 6 6 6",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M18 6 6 18",
  grid: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2",
  flag: "M5 21V4h14l-2.5 5 2.5 5H5",
  lock: "M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v2",
  search: "M15 10a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm0 4 5 5",
  rotate: "M20 7v5h-5m5 0a8 8 0 1 0-2 6",
  eye: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  crossedEye: "m4 5 16 14M2 12s4-6 10-6c6 0 10 6 10 6a18 18 0 0 1-4 4m-4 2c-7 1-12-6-12-6",
  chat: "M4 5h16v12H9l-5 4V5Zm4 4h8m-8 4h5",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5",
  copy: "M9 8h11v12H9zm5 0V4H4v12h5",
  door: "M14 4H5v16h9m-3-8h10m-4-4 4 4-4 4",
};
export function icon(name:keyof typeof paths): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("focusable","false");
  svg.classList.add("ink-icon");
  const path = document.createElementNS(svg.namespaceURI,"path");
  path.setAttribute("d",paths[name]);
  path.setAttribute("fill","none"); path.setAttribute("stroke","currentColor");
  path.setAttribute("stroke-width","1.55"); path.setAttribute("stroke-linecap","round"); path.setAttribute("stroke-linejoin","round");
  svg.append(path); return svg;
}
export function node<K extends keyof HTMLElementTagNameMap>(tag:K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const el=document.createElement(tag);
  if(className) el.className=className;
  if(text!==undefined) el.textContent=text;
  return el;
}
export function button(label:string, style = "", glyph?: keyof typeof paths):HTMLButtonElement {
  const el=node("button",`ink-btn ${style}`.trim());
  el.type="button";
  if(glyph) el.append(icon(glyph));
  el.append(node("span","",label));return el;
}
export function seal(name:string, variant = "", index?:number):HTMLElement {
  const glyph=Array.from(name.replace(/^人机·/,"").trim())[0] ?? "策";
  let n=0;
  for(const ch of name) n=(Math.imul(n,31)+(ch.codePointAt(0)??0))|0;
  const el=node("span",`ink-seal seal-${Math.abs(index??n)%4} ${variant}`.trim(),glyph);
  el.setAttribute("aria-hidden","true");return el;
}
export function sectionTitle(kicker:string, name:string) {
  const wrapper=node("div","ink-section-title");
  wrapper.append(node("p","ink-eyebrow",kicker),node("h2","ink-heading",name));
  return wrapper;
}
export function addField(form:HTMLElement,labelText:string, control:HTMLInputElement|HTMLSelectElement, id:string):HTMLLabelElement {
  const label=node("label","ink-field");
  control.id=id;
  label.htmlFor=id;
  label.append(node("span","ink-label",labelText),control);
  form.append(label);
  return label;
}
export function framedPanel(className:string):HTMLElement {
  return node("section",`ink-panel ${className}`);
}
export function openDialog(parent:HTMLElement, heading:string, description:string):HTMLDialogElement {
  parent.querySelector("dialog")?.remove();
  const dialog=node("dialog","modal ink-dialog");
  dialog.setAttribute("aria-labelledby","ink-dialog-title");
  const titlebar=node("div","ink-dialog-title");
  const title=node("h2","ink-heading",heading);title.id="ink-dialog-title";
  const cross=button("关闭","ink-btn-icon","close");
  cross.onclick=()=>dialog.close();
  titlebar.append(title,cross);
  const error=node("p","ink-form-error ink-dialog-notice");error.hidden=true;error.setAttribute("role","alert");
  dialog.append(titlebar,node("p","ink-caption",description),error);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  parent.append(dialog);
  return dialog;
}
