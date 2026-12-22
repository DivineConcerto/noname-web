import { VirtualClassList } from "./class-list.js";
import { createVirtualDataset, VirtualDataset } from "./dataset.js";
import { NODE_TYPE_ELEMENT, VirtualNode, VirtualTextNode } from "./node.js";
import { createVirtualStyle, VirtualStyleMap } from "./style.js";

type EventListenerFn = (event: unknown) => void;

interface SimpleSelectorPart {
  tag: string | null;
  id: string | null;
  classes: string[];
  attrs: Array<{ name: string; value: string | null }>;
}

function parseSimpleSelector(raw: string): SimpleSelectorPart {
  let rest = raw.trim();
  const part: SimpleSelectorPart = {
    tag: null,
    id: null,
    classes: [],
    attrs: [],
  };

  // Extract attribute selectors first: [name] or [name="val"] / [name='val'] / [name=val]
  rest = rest.replace(/\[\s*([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?\s*\]/g, (_, name: string, v1?: string, v2?: string, v3?: string) => {
    const val = v1 ?? v2 ?? v3 ?? null;
    part.attrs.push({ name, value: val });
    return "";
  });

  // Extract #id and .class tokens
  const tokenRe = /([#.][\w-]+)|([\w-*]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(rest)) !== null) {
    const tok = match[0];
    if (tok.startsWith("#")) {
      part.id = tok.slice(1);
    } else if (tok.startsWith(".")) {
      part.classes.push(tok.slice(1));
    } else if (tok !== "*") {
      part.tag = tok.toUpperCase();
    }
  }

  return part;
}

function matchesSimple(el: VirtualElement, part: SimpleSelectorPart): boolean {
  if (part.tag && el.tagName !== part.tag) {
    return false;
  }
  if (part.id && el.id !== part.id) {
    return false;
  }
  for (const cls of part.classes) {
    if (!el.classList.contains(cls)) {
      return false;
    }
  }
  for (const attr of part.attrs) {
    if (!el.hasAttribute(attr.name)) {
      return false;
    }
    if (attr.value !== null && el.getAttribute(attr.name) !== attr.value) {
      return false;
    }
  }
  return true;
}

function matchesComplexSelector(el: VirtualElement, selector: string): boolean {
  // Split into chain of combinators: " " (descendant) and ">" (child)
  const tokens: Array<{ combinator: " " | ">" | null; part: SimpleSelectorPart }> = [];
  const normalized = selector.trim().replace(/\s*>\s*/g, " > ").replace(/\s+/g, " ");
  if (!normalized) return false;

  const rawParts = normalized.split(" ");
  let pendingCombinator: " " | ">" | null = null;
  for (const raw of rawParts) {
    if (raw === ">") {
      pendingCombinator = ">";
      continue;
    }
    tokens.push({
      combinator: tokens.length === 0 ? null : pendingCombinator ?? " ",
      part: parseSimpleSelector(raw),
    });
    pendingCombinator = null;
  }

  if (tokens.length === 0) return false;

  // Match right-to-left
  const last = tokens[tokens.length - 1]!;
  if (!matchesSimple(el, last.part)) {
    return false;
  }

  let current: VirtualElement = el;
  for (let i = tokens.length - 2; i >= 0; i--) {
    const combinator = tokens[i + 1]!.combinator;
    const expected = tokens[i]!.part;

    if (combinator === ">") {
      const parent = current.parentElement;
      if (!parent || !matchesSimple(parent, expected)) {
        return false;
      }
      current = parent;
    } else {
      let ancestor = current.parentElement;
      let found = false;
      while (ancestor) {
        if (matchesSimple(ancestor, expected)) {
          current = ancestor;
          found = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (!found) {
        return false;
      }
    }
  }

  return true;
}

export class VirtualElement extends VirtualNode {
  readonly tagName: string;
  readonly classList: VirtualClassList;
  readonly style: VirtualStyleMap;
  readonly dataset: VirtualDataset;
  private readonly attributes = new Map<string, string>();
  private readonly listeners = new Map<string, Set<EventListenerFn>>();

  constructor(tagName = "div") {
    super(NODE_TYPE_ELEMENT);
    this.tagName = tagName.toUpperCase();
    this.classList = new VirtualClassList();
    this.style = createVirtualStyle();
    this.dataset = createVirtualDataset(this.attributes);
  }

  get id(): string {
    return this.attributes.get("id") ?? "";
  }

  set id(value: string) {
    if (!value) {
      this.attributes.delete("id");
    } else {
      this.attributes.set("id", String(value));
    }
  }

  get className(): string {
    return this.classList.value;
  }

  set className(value: string) {
    this.classList.value = value ?? "";
  }

  get innerHTML(): string {
    return this.textContent;
  }

  set innerHTML(value: string) {
    this.textContent = value ?? "";
  }

  get parentElement(): VirtualElement | null {
    return this.parentNode instanceof VirtualElement ? this.parentNode : null;
  }

  get children(): VirtualElement[] {
    return this.childNodes.filter((n): n is VirtualElement => n instanceof VirtualElement);
  }

  get childElementCount(): number {
    return this.children.length;
  }

  get firstElementChild(): VirtualElement | null {
    for (const n of this.childNodes) {
      if (n instanceof VirtualElement) return n;
    }
    return null;
  }

  get lastElementChild(): VirtualElement | null {
    for (let i = this.childNodes.length - 1; i >= 0; i--) {
      const n = this.childNodes[i];
      if (n instanceof VirtualElement) return n;
    }
    return null;
  }

  get nextElementSibling(): VirtualElement | null {
    let cur = this.nextSibling;
    while (cur) {
      if (cur instanceof VirtualElement) return cur;
      cur = cur.nextSibling;
    }
    return null;
  }

  get previousElementSibling(): VirtualElement | null {
    let cur = this.previousSibling;
    while (cur) {
      if (cur instanceof VirtualElement) return cur;
      cur = cur.previousSibling;
    }
    return null;
  }

  getAttribute(name: string): string | null {
    if (name === "class") {
      return this.classList.length > 0 ? this.classList.value : null;
    }
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    const str = String(value);
    if (name === "class") {
      this.classList.value = str;
      return;
    }
    this.attributes.set(name, str);
  }

  removeAttribute(name: string): void {
    if (name === "class") {
      this.classList.value = "";
      return;
    }
    this.attributes.delete(name);
  }

  hasAttribute(name: string): boolean {
    if (name === "class") {
      return this.classList.length > 0;
    }
    return this.attributes.has(name);
  }

  append(...nodes: Array<VirtualNode | string>): void {
    for (const node of nodes) {
      if (typeof node === "string") {
        this.appendChild(new VirtualTextNode(node));
      } else {
        this.appendChild(node);
      }
    }
  }

  prepend(...nodes: Array<VirtualNode | string>): void {
    const first = this.firstChild;
    for (const node of nodes) {
      const target = typeof node === "string" ? new VirtualTextNode(node) : node;
      this.insertBefore(target, first);
    }
  }

  matches(selector: string): boolean {
    return selector
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .some((sel) => matchesComplexSelector(this, sel));
  }

  querySelector(selector: string): VirtualElement | null {
    const stack: VirtualElement[] = [...this.children];
    while (stack.length > 0) {
      const el = stack.shift()!;
      if (el.matches(selector)) {
        return el;
      }
      if (el.children.length > 0) {
        stack.unshift(...el.children);
      }
    }
    return null;
  }

  querySelectorAll(selector: string): VirtualElement[] {
    const results: VirtualElement[] = [];
    const walk = (parent: VirtualElement): void => {
      for (const child of parent.children) {
        if (child.matches(selector)) {
          results.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return results;
  }

  addEventListener(type: string, listener: EventListenerFn): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventListenerFn): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(type: string, payload?: unknown): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }
}

export function createVirtualElement(tagName = "div", className?: string): VirtualElement {
  const el = new VirtualElement(tagName);
  if (className) {
    el.className = className;
  }
  return el;
}
