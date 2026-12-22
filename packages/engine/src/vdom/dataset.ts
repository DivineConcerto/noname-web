export type VirtualDataset = Record<string, string | undefined>;

export function camelToDataAttr(key: string): string {
  return "data-" + key.replace(/[A-Z]/g, (ch) => "-" + ch.toLowerCase());
}

export function dataAttrToCamel(attr: string): string {
  return attr.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

export function createVirtualDataset(attributes: Map<string, string>): VirtualDataset {
  return new Proxy<VirtualDataset>(
    {},
    {
      get(_target, prop: string | symbol) {
        if (typeof prop !== "string") return undefined;
        return attributes.get(camelToDataAttr(prop));
      },
      set(_target, prop: string | symbol, value: unknown) {
        if (typeof prop !== "string") return false;
        const attr = camelToDataAttr(prop);
        if (value === undefined) {
          attributes.delete(attr);
        } else {
          attributes.set(attr, String(value));
        }
        return true;
      },
      deleteProperty(_target, prop: string | symbol) {
        if (typeof prop !== "string") return false;
        attributes.delete(camelToDataAttr(prop));
        return true;
      },
      has(_target, prop: string | symbol) {
        if (typeof prop !== "string") return false;
        return attributes.has(camelToDataAttr(prop));
      },
      ownKeys() {
        const keys: string[] = [];
        for (const attr of attributes.keys()) {
          if (attr.startsWith("data-")) {
            keys.push(dataAttrToCamel(attr));
          }
        }
        return keys;
      },
      getOwnPropertyDescriptor(_target, prop: string | symbol) {
        if (typeof prop !== "string") return undefined;
        const attr = camelToDataAttr(prop);
        if (!attributes.has(attr)) return undefined;
        return {
          enumerable: true,
          configurable: true,
          value: attributes.get(attr),
        };
      },
    }
  );
}
