export interface VirtualStyleMap {
  [property: string]: string | ((...args: never[]) => unknown);
  setProperty(name: string, value: string): void;
  getPropertyValue(name: string): string;
  removeProperty(name: string): string;
  cssText: string;
}

export function createVirtualStyle(): VirtualStyleMap {
  const store = new Map<string, string>();

  const methods = {
    setProperty(name: string, value: string): void {
      if (value === "" || value == null) {
        store.delete(name);
      } else {
        store.set(name, String(value));
      }
    },
    getPropertyValue(name: string): string {
      return store.get(name) ?? "";
    },
    removeProperty(name: string): string {
      const prev = store.get(name) ?? "";
      store.delete(name);
      return prev;
    },
  };

  return new Proxy(methods as unknown as VirtualStyleMap, {
    get(target, prop: string | symbol) {
      if (typeof prop === "symbol") {
        return Reflect.get(target, prop);
      }
      if (prop === "cssText") {
        return Array.from(store.entries())
          .map(([k, v]) => `${k}: ${v};`)
          .join(" ");
      }
      if (prop in target) {
        return Reflect.get(target, prop);
      }
      return store.get(prop) ?? "";
    },
    set(_target, prop: string | symbol, value: unknown) {
      if (typeof prop !== "string") {
        return false;
      }
      if (prop === "cssText") {
        store.clear();
        for (const decl of String(value ?? "").split(";")) {
          const idx = decl.indexOf(":");
          if (idx > 0) {
            const k = decl.slice(0, idx).trim();
            const v = decl.slice(idx + 1).trim();
            if (k) store.set(k, v);
          }
        }
        return true;
      }
      if (value === "" || value == null) {
        store.delete(prop);
      } else {
        store.set(prop, String(value));
      }
      return true;
    },
    ownKeys() {
      return Array.from(store.keys());
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop === "string" && store.has(prop)) {
        return {
          enumerable: true,
          configurable: true,
          value: store.get(prop),
        };
      }
      return undefined;
    },
  });
}
