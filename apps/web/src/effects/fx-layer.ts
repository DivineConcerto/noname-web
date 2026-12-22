import type { PublicPlayerState, VisualEvent } from "@noname/protocol";
import { CHARACTER_PORTRAIT_URL } from "../data/asset-manifest.js";
import { drawTargetLines } from "./target-lines.js";
import { playSpineForEvents } from "./spine-player.js";

function spawnDeltaPopup(arenaEl: HTMLElement, targetId: string, text: string, cls: string): void {
  const seat = arenaEl.querySelector<HTMLElement>(`.player[data-player-id="${targetId}"]`);
  if (!seat) return;

  const popup = document.createElement("div");
  popup.className = `fx-delta ${cls}`;
  popup.textContent = text;
  seat.appendChild(popup);

  window.setTimeout(() => popup.remove(), 1000);
}

function showSkillBanner(
  arenaEl: HTMLElement,
  characterId: string | null,
  playerName: string,
  skillName: string
): void {
  const existing = arenaEl.querySelector(".fx-skill-banner");
  existing?.remove();

  const banner = document.createElement("div");
  banner.className = "fx-skill-banner";

  if (characterId) {
    const img = document.createElement("img");
    img.className = "fx-skill-portrait";
    img.src = CHARACTER_PORTRAIT_URL[characterId] ?? `/assets/beautify/image/character/${characterId}.jpg`;
    banner.appendChild(img);
  }

  const textWrap = document.createElement("div");
  textWrap.className = "fx-skill-text";
  const sub = document.createElement("div");
  sub.className = "fx-skill-actor";
  sub.textContent = playerName;
  const title = document.createElement("div");
  title.className = "fx-skill-name";
  title.textContent = skillName;
  textWrap.append(sub, title);
  banner.appendChild(textWrap);

  arenaEl.appendChild(banner);
  window.setTimeout(() => banner.remove(), 1350);
}

export function playVisualEffects(
  arenaEl: HTMLElement,
  events: VisualEvent[],
  players: PublicPlayerState[]
): void {
  // 1. Authentic 十周年UI Spine WebGL skeletal animations (lazy-loaded, idle-free)
  playSpineForEvents(arenaEl, events);

  // 2. Crisp DOM popups, target lines & hit shake
  for (const ev of events) {
    switch (ev.type) {
      case "target_line":
        drawTargetLines(arenaEl, ev.fromPlayerId, ev.toPlayerIds, ev.color);
        break;
      case "damage": {
        const seat = arenaEl.querySelector<HTMLElement>(`.player[data-player-id="${ev.targetId}"]`);
        if (seat) {
          seat.classList.remove("fx-hit-shake");
          void seat.offsetWidth;
          seat.classList.add("fx-hit-shake");
          window.setTimeout(() => seat.classList.remove("fx-hit-shake"), 480);
        }
        const prefix = ev.nature === "fire" ? "🔥-" : ev.nature === "thunder" ? "⚡-" : "-";
        spawnDeltaPopup(arenaEl, ev.targetId, `${prefix}${ev.amount}`, "fx-delta-dmg");
        break;
      }
      case "recover":
        spawnDeltaPopup(arenaEl, ev.targetId, `+${ev.amount}`, "fx-delta-heal");
        break;
      case "skill_trigger": {
        const p = players.find((x) => x.playerId === ev.playerId);
        showSkillBanner(arenaEl, p?.character ?? null, p?.nickname ?? "", ev.skillName);
        break;
      }
    }
  }
}
