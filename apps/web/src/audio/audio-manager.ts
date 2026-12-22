import type { PublicPlayerState, VisualEvent } from "@noname/protocol";

const MUTE_KEY = "noname_web_muted";

export class AudioManager {
  private muted: boolean;
  private unlocked = false;
  private readonly cache = new Map<string, HTMLAudioElement>();

  constructor() {
    this.muted = localStorage.getItem(MUTE_KEY) === "1";
    const unlock = (): void => {
      this.unlocked = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    return this.muted;
  }

  playUrl(url: string, volume = 0.7): void {
    if (this.muted || !this.unlocked) return;
    try {
      let base = this.cache.get(url);
      if (!base) {
        base = new Audio(url);
        base.preload = "auto";
        this.cache.set(url, base);
      }
      const instance = base.cloneNode(true) as HTMLAudioElement;
      instance.volume = volume;
      void instance.play().catch(() => {
        // Ignore autoplay or missing-file rejections silently
      });
    } catch {
      // Ignore audio errors
    }
  }

  playCard(cardName: string, sex: "male" | "female" = "male"): void {
    if (cardName === "tao") {
      this.playUrl("/assets/beautify/audio/effect/recover.mp3", 0.75);
      return;
    }
    if (
      [
        "zhuge", "cixiong", "qinggang", "hanbing", "qinglong",
        "zhangba", "guanshi", "fangtian", "qilin", "bagua",
        "renwang", "jueying", "dilu", "zhuahuang", "chitu",
        "dawan", "zixin",
      ].includes(cardName)
    ) {
      this.playUrl("/assets/beautify/audio/effect/equip1.mp3", 0.65);
      return;
    }
    const gender = sex === "female" ? "female" : "male";
    this.playUrl(`/assets/beautify/audio/card/${gender}/${cardName}.mp3`, 0.75);
  }

  playDamage(nature?: string): void {
    if (nature === "fire") {
      this.playUrl("/assets/beautify/audio/effect/damage_fire.mp3", 0.8);
    } else if (nature === "thunder") {
      this.playUrl("/assets/beautify/audio/effect/damage_thunder.mp3", 0.8);
    } else {
      this.playUrl("/assets/beautify/audio/effect/damage.mp3", 0.8);
    }
  }

  playRecover(): void {
    this.playUrl("/assets/beautify/audio/effect/recover.mp3", 0.75);
  }

  playDie(sex: "male" | "female" = "male"): void {
    const file = sex === "female" ? "die_female.mp3" : "die_male.mp3";
    this.playUrl(`/assets/beautify/audio/effect/${file}`, 0.8);
  }

  playSkill(skillId: string): void {
    if (skillId.startsWith("equip_")) return;
    const cleanId = skillId.replace(/_shan$/, "");
    const variant = Math.random() < 0.5 ? 1 : 2;
    this.playUrl(`/assets/beautify/audio/skill/${cleanId}${variant}.mp3`, 0.8);
  }

  handleVisualEvents(events: VisualEvent[], players: PublicPlayerState[]): void {
    const sexOf = (pid: string): "male" | "female" => {
      const p = players.find((x) => x.playerId === pid);
      return p?.sex === "female" ? "female" : "male";
    };

    for (const ev of events) {
      switch (ev.type) {
        case "use_card":
          this.playCard(ev.card.name, sexOf(ev.playerId));
          break;
        case "damage":
          this.playDamage(ev.nature);
          break;
        case "recover":
          this.playRecover();
          break;
        case "die":
          this.playDie(sexOf(ev.playerId));
          break;
        case "skill_trigger":
          this.playSkill(ev.skillId);
          break;
        case "audio_cue":
          this.playCard(ev.key, ev.sex ?? "male");
          break;
      }
    }
  }
}
