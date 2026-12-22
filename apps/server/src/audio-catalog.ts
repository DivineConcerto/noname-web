import { readdir } from "node:fs/promises";
import path from "node:path";
import { ALL_SKILLS, ALL_CARD_META } from "@noname/engine";
import type { AssetRoots } from "./assets.js";

/** Only expose curated media names that are actually present in these two installations. */
export async function buildAudioCatalog(roots: AssetRoots) {
  const skills: Record<string,string[]> = {}, cards: Record<string,string> = {};
  for (const [source,base] of [["beautify",roots.beautifyRoot],["core",roots.coreRoot]] as const) {
    const names = await readdir(path.join(base,"audio/skill")).catch(()=>[] as string[]);
    const clips = new Map<string,string[]>();
    for (const fn of names.sort()) {
      const parsed = /^(.*?)(?:\d+)?\.(?:mp3|ogg|wav)$/i.exec(fn);
      if (!parsed) continue;
      const key=parsed[1]!.toLowerCase(); let list=clips.get(key); if (!list) {list=[];clips.set(key,list);}
      list.push(`/assets/${source}/audio/skill/${encodeURIComponent(fn)}`);
    }
    for (const skill of ALL_SKILLS) {
      const key=skill.id.replace(/_shan$/,"").toLowerCase();
      const hit=clips.get(key) ?? clips.get(key.replaceAll("_",""));
      if (!skills[skill.id] && hit?.length) skills[skill.id]=hit;
    }
    for (const sex of ["male","female"]) {
      const allowed=new Set(await readdir(path.join(base,"audio/card",sex)).catch(()=>[] as string[]));
      for (const name of [...Object.keys(ALL_CARD_META),"sha_fire","sha_ice","sha_thunder","sha_stab"]) {
        const key=sex+"/"+name; if (cards[key]) continue;
        const f=[name+".mp3",name+".ogg"].find(file=>allowed.has(file));
        if(f) cards[key]=`/assets/${source}/audio/card/${sex}/${f}`;
      }
    }
  }
  return {skills,cards};
}
