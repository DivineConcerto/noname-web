export class VirtualClassList implements Iterable<string> {
  private readonly classes = new Set<string>();

  constructor(initial?: string) {
    if (initial) {
      this.value = initial;
    }
  }

  get length(): number {
    return this.classes.size;
  }

  get value(): string {
    return Array.from(this.classes).join(" ");
  }

  set value(val: string) {
    this.classes.clear();
    for (const token of val.split(/\s+/)) {
      if (token) {
        this.classes.add(token);
      }
    }
  }

  add(...tokens: string[]): void {
    for (const token of tokens) {
      if (token && !/\s/.test(token)) {
        this.classes.add(token);
      }
    }
  }

  remove(...tokens: string[]): void {
    for (const token of tokens) {
      this.classes.delete(token);
    }
  }

  contains(token: string): boolean {
    return this.classes.has(token);
  }

  toggle(token: string, force?: boolean): boolean {
    if (force === true) {
      this.add(token);
      return true;
    }
    if (force === false) {
      this.remove(token);
      return false;
    }
    if (this.classes.has(token)) {
      this.classes.delete(token);
      return false;
    }
    this.add(token);
    return true;
  }

  replace(oldToken: string, newToken: string): boolean {
    if (!this.classes.has(oldToken)) {
      return false;
    }
    this.classes.delete(oldToken);
    if (newToken) {
      this.classes.add(newToken);
    }
    return true;
  }

  item(index: number): string | null {
    const arr = Array.from(this.classes);
    return arr[index] ?? null;
  }

  toString(): string {
    return this.value;
  }

  [Symbol.iterator](): IterableIterator<string> {
    return this.classes.values();
  }
}
