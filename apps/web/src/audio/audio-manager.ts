import type { PublicPlayerState, VisualEvent } from "@noname/protocol";

const MUTE_KEY = "noname_web_muted";

export class AudioManager {
  private muted: boolean;
  private unlocked = false;
  private catalog: { skills:Record<string,string[]>; cards:Record<string,string> } | null = null;
  private inflight: Promise<void> | null = null;
  private readonly voices = new Set<HTMLAudioElement>();

  prepare(): void {
    this.inflight ??= fetch("/api/media/audio").then(async r => {
      if (r.ok) this.catalog = await r.json();
    }).catch(()=>{ this.inflight=null; });
  }

  constructor() {
    this.muted = false;
    try { this.muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* storage optional */ }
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
    try { localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0"); } catch { /* storage optional */ }
    if (this.muted) for (const voice of [...this.voices]) { voice.pause(); this.voices.delete(voice); }
    return this.muted;
  }

  playUrl(url: string, volume = 0.7): void {
    if (this.muted || !this.unlocked) return;
    try {
      if (this.voices.size >= 6) {
        const oldest = this.voices.values().next().value;
        if (oldest) { oldest.pause(); this.voices.delete(oldest); }
      }
      const instance = new Audio(url); this.voices.add(instance);
      const release = () => { this.voices.delete(instance); };
      instance.addEventListener("ended",release,{once:true});
      instance.addEventListener("error",release,{once:true});
      instance.volume = volume;
      void instance.play().catch(release);
    } catch {
      // Ignore audio errors
    }
  }

  playCard(cardName: string, sex: "male" | "female" = "male", nature?: string): void {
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
    const clips = this.catalog?.cards;
    const clip = (cardName === "sha" && nature ? clips?.[gender + "/sha_" + nature] : undefined) ?? clips?.[gender + "/" + cardName];
    if (clip) this.playUrl(clip, 0.75);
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
    const clips = this.catalog?.skills[skillId];
    if (clips?.length) this.playUrl(clips[Math.floor(Math.random()*clips.length)]!,0.8);
  }

  handleVisualEvents(events: VisualEvent[], players: PublicPlayerState[]): void {
    const sexOf = (pid: string): "male" | "female" => {
      const p = players.find((x) => x.playerId === pid);
      return p?.sex === "female" ? "female" : "male";
    };

    for (const ev of events) {
      switch (ev.type) {
        case "use_card":
          this.playCard(ev.card.name, sexOf(ev.playerId), ev.card.nature);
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
