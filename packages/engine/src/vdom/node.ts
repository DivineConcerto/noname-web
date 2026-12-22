export const NODE_TYPE_ELEMENT = 1;
export const NODE_TYPE_TEXT = 3;

export class VirtualNode {
  readonly nodeType: number;
  parentNode: VirtualNode | null = null;
  readonly childNodes: VirtualNode[] = [];
  protected _textContent = "";

  constructor(nodeType: number) {
    this.nodeType = nodeType;
  }

  get firstChild(): VirtualNode | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): VirtualNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }

  get nextSibling(): VirtualNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    if (idx === -1) return null;
    return this.parentNode.childNodes[idx + 1] ?? null;
  }

  get previousSibling(): VirtualNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    if (idx <= 0) return null;
    return this.parentNode.childNodes[idx - 1] ?? null;
  }

  get textContent(): string {
    if (this.nodeType === NODE_TYPE_TEXT) {
      return this._textContent;
    }
    if (this.childNodes.length === 0) {
      return this._textContent;
    }
    return this.childNodes.map((n) => n.textContent).join("");
  }

  set textContent(value: string) {
    for (const child of this.childNodes) {
      child.parentNode = null;
    }
    this.childNodes.length = 0;
    this._textContent = value == null ? "" : String(value);
  }

  contains(other: VirtualNode | null): boolean {
    let cur: VirtualNode | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  appendChild<T extends VirtualNode>(child: T): T {
    if (child === (this as unknown as VirtualNode) || child.contains(this)) {
      throw new Error("HierarchyRequestError: cannot append ancestor or self");
    }
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    this.childNodes.push(child);
    child.parentNode = this;
    return child;
  }

  insertBefore<T extends VirtualNode>(newNode: T, referenceNode: VirtualNode | null): T {
    if (newNode === (this as unknown as VirtualNode) || newNode.contains(this)) {
      throw new Error("HierarchyRequestError: cannot insert ancestor or self");
    }
    if (referenceNode === null || referenceNode === undefined) {
      return this.appendChild(newNode);
    }
    if (referenceNode === newNode) {
      return newNode;
    }
    const refIdx = this.childNodes.indexOf(referenceNode);
    if (refIdx === -1) {
      throw new Error("NotFoundError: referenceNode is not a child of this node");
    }
    if (newNode.parentNode) {
      newNode.parentNode.removeChild(newNode);
    }
    // Re-compute index in case newNode was a sibling before referenceNode
    const insertIdx = this.childNodes.indexOf(referenceNode);
    this.childNodes.splice(insertIdx, 0, newNode);
    newNode.parentNode = this;
    return newNode;
  }

  removeChild<T extends VirtualNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx === -1) {
      throw new Error("NotFoundError: node to be removed is not a child of this node");
    }
    this.childNodes.splice(idx, 1);
    child.parentNode = null;
    return child;
  }

  replaceChild<T extends VirtualNode>(newChild: VirtualNode, oldChild: T): T {
    const idx = this.childNodes.indexOf(oldChild);
    if (idx === -1) {
      throw new Error("NotFoundError: oldChild is not a child of this node");
    }
    if (newChild === oldChild) {
      return oldChild;
    }
    if (newChild.parentNode) {
      newChild.parentNode.removeChild(newChild);
    }
    const targetIdx = this.childNodes.indexOf(oldChild);
    this.childNodes[targetIdx] = newChild;
    newChild.parentNode = this;
    oldChild.parentNode = null;
    return oldChild;
  }

  remove(): void {
    if (this.parentNode) {
      this.parentNode.removeChild(this);
    }
  }
}

export class VirtualTextNode extends VirtualNode {
  constructor(text: string) {
    super(NODE_TYPE_TEXT);
    this._textContent = text;
  }
}
