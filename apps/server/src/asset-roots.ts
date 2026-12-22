import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AssetRoots } from "./assets.js";

/** Resolve relative to the checkout, not to the shell's current directory. */
export function getAssetRoots(env: NodeJS.ProcessEnv = process.env): AssetRoots {
  const project = fileURLToPath(new URL("../../../", import.meta.url));
  const bases = [env.NONAME_REFS_DIR, path.resolve(project, "../refs"), path.join(project, "refs"), "/workspace/refs"]
    .filter((s): s is string => Boolean(s));
  function resolveResource(part: string): string {
    const found = bases.map((base) => path.resolve(base, part));
    return found.find((dir) => existsSync(dir)) ?? found[0]!;
  }
  return {
    beautifyRoot: env.BEAUTIFY_DIR ?? env.NONAME_BEAUTIFY_ROOT ?? resolveResource("noname-for-dummies"),
    coreRoot: env.CORE_DIR ?? env.NONAME_CORE_ROOT ?? resolveResource("noname/apps/core"),
  };
}
