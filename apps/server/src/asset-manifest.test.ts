import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_CARD_META, ALL_CHARACTERS } from "@noname/engine";

const BEAUTIFY_ROOT = "/workspace/refs/noname-for-dummies";
const CORE_ROOT = "/workspace/refs/noname/apps/core";

function urlToDiskPath(url: string): string {
  const decoded = decodeURIComponent(url);
  if (decoded.startsWith("/assets/beautify/")) {
    return path.join(BEAUTIFY_ROOT, decoded.slice("/assets/beautify/".length));
  }
  if (decoded.startsWith("/assets/core/")) {
    return path.join(CORE_ROOT, decoded.slice("/assets/core/".length));
  }
  throw new Error(`Unexpected asset URL prefix: ${url}`);
}

describe("100% Zero-404 Asset Manifest Verification", () => {
  it("resolves all 192 character portraits, all 43 card skins, all Spine .skel/.atlas effects, and core 十周年UI/手杀ui assets to real files on disk", () => {
    const manifestPath = path.resolve(process.cwd(), "apps/web/src/data/asset-manifest.ts");
    const raw = fs.readFileSync(manifestPath, "utf8");

    const cardMatch = raw.match(/export const CARD_ART_URL: Record<string, string> = (\{[\s\S]*?\});/);
    const charMatch = raw.match(/export const CHARACTER_PORTRAIT_URL: Record<string, string> = (\{[\s\S]*?\});/);
    expect(cardMatch).toBeTruthy();
    expect(charMatch).toBeTruthy();

    const CARD_ART_URL = JSON.parse(cardMatch![1]!) as Record<string, string>;
    const CHARACTER_PORTRAIT_URL = JSON.parse(charMatch![1]!) as Record<string, string>;

    // 1. Every single one of 192 generals must be mapped and exist on disk
    expect(Object.keys(CHARACTER_PORTRAIT_URL).length).toBe(ALL_CHARACTERS.length);
    const missingChars: string[] = [];
    for (const ch of ALL_CHARACTERS) {
      const url = CHARACTER_PORTRAIT_URL[ch.id];
      if (!url || !fs.existsSync(urlToDiskPath(url))) {
        missingChars.push(`${ch.id} -> ${url}`);
      }
    }
    expect(missingChars).toEqual([]);

    // 2. Every single card name (+ sha_fire, sha_thunder) must be mapped and exist on disk
    const expectedCards = [...Object.keys(ALL_CARD_META), "sha_fire", "sha_thunder", "sha_ice"];
    const missingCards: string[] = [];
    for (const cName of expectedCards) {
      const url = CARD_ART_URL[cName];
      if (!url || !fs.existsSync(urlToDiskPath(url))) {
        missingCards.push(`${cName} -> ${url}`);
      }
    }
    expect(missingCards).toEqual([]);

    // 3. Every single Spine effect in SPINE_EFFECT_ASSETS must have both .skel and .atlas on disk
    const spineNames = [...raw.matchAll(/spineDef\("([^"]+)"/g)].map((m) => m[1]!);
    expect(spineNames.length).toBeGreaterThanOrEqual(25);
    const missingSpine: string[] = [];
    for (const name of spineNames) {
      const baseDir = path.join(BEAUTIFY_ROOT, "extension/十周年UI/assets/animation");
      if (!fs.existsSync(path.join(baseDir, `${name}.skel`))) missingSpine.push(`${name}.skel`);
      if (!fs.existsSync(path.join(baseDir, `${name}.atlas`))) missingSpine.push(`${name}.atlas`);
    }
    expect(missingSpine).toEqual([]);

    // 3b. Every curated battlefield background must exist on disk
    const bgUrls = [...raw.matchAll(/url: "(\/assets\/beautify\/image\/background\/[^"]+)"/g)].map((m) => m[1]!);
    expect(bgUrls.length).toBeGreaterThanOrEqual(5);
    for (const u of bgUrls) {
      expect(fs.existsSync(urlToDiskPath(u)), `Missing background: ${u}`).toBe(true);
    }

    // 4. Core 十周年UI + 手杀ui UI assets & spine.js runtime referenced in ten-year-ui.css / spine-player.ts
    const uiAssets = [
      "/assets/beautify/image/background/ol_bg.jpg",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/spine.js",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/assets/image/glow_blue.png",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/assets/image/glow_orange.png",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/assets/image/glow_red.png",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/assets/image/card_select.png",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/image/decoration/card_count.png",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/image/decoration/dialog.png",
      "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/image/decoration/name_shen.png",
      "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui/lbtn/images/confirm-bg-c.png",
      "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui/lbtn/images/count.png",
      "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui/lbtn/images/cardback.png",
      "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui/lbtn/images/auto.png",
      "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui/skill/images/btn.png",
      "/assets/beautify/extension/%E6%89%8B%E6%9D%80ui/skill/images/btn1.png",
    ];
    for (const u of uiAssets) {
      expect(fs.existsSync(urlToDiskPath(u)), `Missing UI asset: ${u}`).toBe(true);
    }
  });
});
