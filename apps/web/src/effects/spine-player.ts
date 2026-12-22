import type { VisualEvent } from "@noname/protocol";
import { SPINE_EFFECT_ASSETS, type SpineEffectDef } from "../data/asset-manifest.js";

const SPINE_RUNTIME_URL = "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/spine.js";
const SPINE_ANIM_PREFIX = "/assets/beautify/extension/%E5%8D%81%E5%91%A8%E5%B9%B4UI/assets/animation/";

/* Minimal ambient types for 十周年UI's bundled Spine WebGL runtime (window.spine) */
interface SpineWebGLRuntime {
  TextureAtlas: new (atlasText: string, textureLoader: (path: string) => unknown) => unknown;
  TextureAtlasReader: new (text: string) => { readLine(): string | null };
  AtlasAttachmentLoader: new (atlas: unknown) => unknown;
  SkeletonBinary: new (loader: unknown) => { readSkeletonData(bytes: Uint8Array): SpineSkeletonData };
  Skeleton: new (data: SpineSkeletonData) => SpineSkeleton;
  AnimationStateData: new (data: SpineSkeletonData) => unknown;
  AnimationState: new (stateData: unknown) => SpineAnimationState;
  webgl: {
    Shader: {
      newTwoColoredTextured(gl: WebGLRenderingContext): SpineShader;
      SAMPLER: string;
      MVP_MATRIX: string;
    };
    PolygonBatcher: new (gl: WebGLRenderingContext) => SpineBatcher;
    SkeletonRenderer: new (gl: WebGLRenderingContext) => SpineSkeletonRenderer;
    AssetManager: new (gl: WebGLRenderingContext, pathPrefix: string) => SpineAssetManager;
    Matrix4: new () => SpineMatrix4;
  };
}

interface SpineSkeletonData {
  animations: Array<{ name: string; duration: number }>;
  defaultSkin?: { name: string };
}

interface SpineSkeleton {
  data: SpineSkeletonData;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  setSkinByName(name: string): void;
  setToSetupPose(): void;
  updateWorldTransform(): void;
}

interface SpineAnimationState {
  setAnimation(trackIndex: number, animationName: string, loop: boolean): unknown;
  update(delta: number): void;
  apply(skeleton: SpineSkeleton): void;
  addListener(listener: { complete?: () => void }): void;
}

interface SpineShader {
  bind(): void;
  unbind(): void;
  setUniformi(name: string, value: number): void;
  setUniform4x4f(name: string, values: Float32Array): void;
}

interface SpineBatcher {
  begin(shader: SpineShader): void;
  end(): void;
}

interface SpineSkeletonRenderer {
  premultipliedAlpha: boolean;
  draw(batcher: SpineBatcher, skeleton: SpineSkeleton): void;
}

interface SpineAssetManager {
  loadBinary(path: string, success?: (path: string, data: Uint8Array) => void, error?: (path: string, msg: string) => void): void;
  loadText(path: string, success?: (path: string, data: string) => void, error?: (path: string, msg: string) => void): void;
  loadTexture(path: string, success?: (path: string, img: unknown) => void, error?: (path: string, msg: string) => void): void;
  get(path: string): unknown;
}

interface SpineMatrix4 {
  values: Float32Array;
  ortho2d(x: number, y: number, width: number, height: number): SpineMatrix4;
}

declare global {
  interface Window {
    spine?: SpineWebGLRuntime;
  }
}

interface ActiveSpineAnim {
  skeleton: SpineSkeleton;
  state: SpineAnimationState;
  x: number;
  y: number;
  scale: number;
  done: boolean;
  elapsed: number;
  maxDuration: number;
}

let spineScriptPromise: Promise<SpineWebGLRuntime | null> | null = null;

function loadSpineRuntime(): Promise<SpineWebGLRuntime | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.spine) return Promise.resolve(window.spine);
  if (spineScriptPromise) return spineScriptPromise;

  spineScriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = SPINE_RUNTIME_URL;
    script.async = true;
    script.onload = () => resolve(window.spine ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return spineScriptPromise;
}

class ArenaSpineEngine {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private spine: SpineWebGLRuntime | null = null;
  private shader: SpineShader | null = null;
  private batcher: SpineBatcher | null = null;
  private renderer: SpineSkeletonRenderer | null = null;
  private assetManager: SpineAssetManager | null = null;
  private mvp: SpineMatrix4 | null = null;

  private skeletonDataCache = new Map<string, SpineSkeletonData>();
  private loadingPromises = new Map<string, Promise<SpineSkeletonData | null>>();
  private activeAnims: ActiveSpineAnim[] = [];
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private initPromise: Promise<boolean> | null = null;

  constructor(private arenaEl: HTMLElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "ty-spine-canvas";
    this.arenaEl.appendChild(this.canvas);
  }

  public isAttachedTo(arenaEl: HTMLElement): boolean {
    return this.arenaEl === arenaEl && this.canvas.parentElement === arenaEl;
  }

  public attachTo(arenaEl: HTMLElement): void {
    this.arenaEl = arenaEl;
    if (this.canvas.parentElement !== arenaEl) {
      arenaEl.appendChild(this.canvas);
    }
  }

  private async ensureReady(): Promise<boolean> {
    if (this.gl && this.spine) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const runtime = await loadSpineRuntime();
        if (!runtime?.webgl) return false;
        const cfg = { alpha: true, premultipliedAlpha: true, antialias: true };
        const gl =
          (this.canvas.getContext("webgl2", cfg) as WebGLRenderingContext | null) ??
          (this.canvas.getContext("webgl", cfg) as WebGLRenderingContext | null);
        if (!gl) return false;

        this.spine = runtime;
        this.gl = gl;
        this.shader = runtime.webgl.Shader.newTwoColoredTextured(gl);
        this.batcher = new runtime.webgl.PolygonBatcher(gl);
        this.renderer = new runtime.webgl.SkeletonRenderer(gl);
        this.renderer.premultipliedAlpha = true;
        this.assetManager = new runtime.webgl.AssetManager(gl, SPINE_ANIM_PREFIX);
        this.mvp = new runtime.webgl.Matrix4();
        return true;
      } catch {
        return false;
      }
    })();

    return this.initPromise;
  }

  private loadSkeletonData(name: string): Promise<SpineSkeletonData | null> {
    const cached = this.skeletonDataCache.get(name);
    if (cached) return Promise.resolve(cached);

    const inflight = this.loadingPromises.get(name);
    if (inflight) return inflight;

    const p = new Promise<SpineSkeletonData | null>((resolve) => {
      const spine = this.spine;
      const mgr = this.assetManager;
      if (!spine || !mgr) {
        resolve(null);
        return;
      }

      const skelFile = `${name}.skel`;
      const atlasFile = `${name}.atlas`;
      let pending = 2;
      let failed = false;

      const onPartDone = () => {
        pending--;
        if (pending > 0) return;
        if (failed) {
          resolve(null);
          return;
        }
        try {
          const atlasText = mgr.get(atlasFile) as string;
          const skelBytes = mgr.get(skelFile) as Uint8Array;
          if (!atlasText || !skelBytes) {
            resolve(null);
            return;
          }
          const atlas = new spine.TextureAtlas(atlasText, (texPath: string) => mgr.get(texPath));
          const loader = new spine.AtlasAttachmentLoader(atlas);
          const binary = new spine.SkeletonBinary(loader);
          const data = binary.readSkeletonData(skelBytes);
          this.skeletonDataCache.set(name, data);
          resolve(data);
        } catch {
          resolve(null);
        }
      };

      const onPartError = () => {
        failed = true;
        onPartDone();
      };

      mgr.loadBinary(skelFile, onPartDone, onPartError);
      mgr.loadText(
        atlasFile,
        (_path, atlasText) => {
          try {
            const reader = new spine.TextureAtlasReader(atlasText);
            let pageName: string | null = null;
            while (true) {
              const raw = reader.readLine();
              if (raw == null) break;
              const line = raw.trim();
              if (line.length === 0) {
                pageName = null;
              } else if (!pageName) {
                pageName = line;
                pending++;
                mgr.loadTexture(pageName, onPartDone, onPartError);
              }
            }
          } catch {
            failed = true;
          }
          onPartDone();
        },
        onPartError
      );
    });

    this.loadingPromises.set(name, p);
    return p;
  }

  public async play(def: SpineEffectDef, x: number, y: number): Promise<void> {
    const ok = await this.ensureReady();
    if (!ok || !this.spine) return;

    const data = await this.loadSkeletonData(def.name);
    if (!data || !data.animations.length) return;

    try {
      const skeleton = new this.spine.Skeleton(data);
      if (data.defaultSkin) {
        skeleton.setSkinByName(data.defaultSkin.name);
      }
      skeleton.setToSetupPose();
      skeleton.updateWorldTransform();

      const state = new this.spine.AnimationState(new this.spine.AnimationStateData(data));
      const firstAnim = data.animations[0]!;
      const animEntry: ActiveSpineAnim = {
        skeleton,
        state,
        x,
        y,
        scale: def.scale,
        done: false,
        elapsed: 0,
        maxDuration: Math.max(firstAnim.duration || 1.2, 0.5) + 0.35,
      };
      state.addListener({
        complete: () => {
          animEntry.done = true;
        },
      });
      state.setAnimation(0, firstAnim.name, false);

      this.activeAnims.push(animEntry);
      this.startLoop();
    } catch {
      // Fallback gracefully to CSS FX
    }
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    this.canvas.style.visibility = "visible";
    this.rafId = requestAnimationFrame(this.renderFrame);
  }

  private renderFrame = (now: number): void => {
    const gl = this.gl;
    const spine = this.spine;
    const shader = this.shader;
    const batcher = this.batcher;
    const renderer = this.renderer;
    const mvp = this.mvp;

    if (!gl || !spine || !shader || !batcher || !renderer || !mvp) {
      this.rafId = null;
      return;
    }

    const dt = Math.min((now - this.lastFrameMs) / 1000, 0.05);
    this.lastFrameMs = now;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, this.arenaEl.clientWidth);
    const cssH = Math.max(1, this.arenaEl.clientHeight);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    gl.viewport(0, 0, targetW, targetH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Prune finished animations
    for (let i = this.activeAnims.length - 1; i >= 0; i--) {
      const a = this.activeAnims[i]!;
      a.elapsed += dt;
      if (a.done || a.elapsed >= a.maxDuration) {
        this.activeAnims.splice(i, 1);
      }
    }

    if (this.activeAnims.length === 0) {
      this.canvas.style.visibility = "hidden";
      this.rafId = null;
      return;
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    mvp.ortho2d(0, 0, cssW, cssH);
    shader.bind();
    shader.setUniformi(spine.webgl.Shader.SAMPLER, 0);
    shader.setUniform4x4f(spine.webgl.Shader.MVP_MATRIX, mvp.values);

    for (const anim of this.activeAnims) {
      anim.state.update(dt);
      anim.state.apply(anim.skeleton);
      anim.skeleton.x = anim.x;
      // Spine Y-up vs DOM Y-down
      anim.skeleton.y = cssH - anim.y;
      anim.skeleton.scaleX = anim.scale;
      anim.skeleton.scaleY = anim.scale;
      anim.skeleton.updateWorldTransform();

      batcher.begin(shader);
      renderer.draw(batcher, anim.skeleton);
      batcher.end();
    }

    shader.unbind();
    this.rafId = requestAnimationFrame(this.renderFrame);
  };
}

let sharedEngine: ArenaSpineEngine | null = null;

function getEngine(arenaEl: HTMLElement): ArenaSpineEngine {
  if (!sharedEngine) {
    sharedEngine = new ArenaSpineEngine(arenaEl);
  } else if (!sharedEngine.isAttachedTo(arenaEl)) {
    sharedEngine.attachTo(arenaEl);
  }
  return sharedEngine;
}

function getSeatCenter(arenaEl: HTMLElement, playerId: string | undefined): { x: number; y: number } {
  const arenaRect = arenaEl.getBoundingClientRect();
  if (playerId) {
    const seat = arenaEl.querySelector<HTMLElement>(`.player[data-player-id="${playerId}"]`);
    if (seat) {
      const r = seat.getBoundingClientRect();
      return {
        x: r.left - arenaRect.left + r.width / 2,
        y: r.top - arenaRect.top + r.height / 2,
      };
    }
  }
  return { x: arenaRect.width / 2, y: arenaRect.height * 0.45 };
}

function resolveCardSpineEffect(cardName: string, nature?: string, suit?: string): SpineEffectDef | null {
  if (cardName === "sha") {
    if (nature === "fire") return SPINE_EFFECT_ASSETS.sha_fire ?? null;
    if (nature === "thunder") return SPINE_EFFECT_ASSETS.sha_thunder ?? null;
    if (suit === "heart" || suit === "diamond") return SPINE_EFFECT_ASSETS.sha_red ?? null;
    return SPINE_EFFECT_ASSETS.sha_black ?? null;
  }
  return SPINE_EFFECT_ASSETS[cardName] ?? null;
}

export function playSpineForEvents(arenaEl: HTMLElement, events: VisualEvent[]): void {
  const engine = getEngine(arenaEl);
  const center = { x: arenaEl.clientWidth / 2, y: arenaEl.clientHeight * 0.45 };

  for (const ev of events) {
    switch (ev.type) {
      case "use_card": {
        const def = resolveCardSpineEffect(ev.card.name, ev.card.nature, ev.card.suit);
        if (!def) break;
        if (def.fullscreen) {
          void engine.play(def, center.x, center.y);
        } else {
          const targetId = ev.targetIds[0] ?? ev.playerId;
          const pos = getSeatCenter(arenaEl, targetId);
          void engine.play(def, pos.x, pos.y);
        }
        break;
      }
      case "damage": {
        const def = SPINE_EFFECT_ASSETS.damage;
        if (def) {
          const pos = getSeatCenter(arenaEl, ev.targetId);
          void engine.play(def, pos.x, pos.y);
        }
        break;
      }
      case "recover": {
        const def = SPINE_EFFECT_ASSETS.recover;
        if (def) {
          const pos = getSeatCenter(arenaEl, ev.targetId);
          void engine.play(def, pos.x, pos.y);
        }
        break;
      }
      case "die": {
        const def = SPINE_EFFECT_ASSETS.die;
        if (def) {
          const pos = getSeatCenter(arenaEl, ev.playerId);
          void engine.play(def, pos.x, pos.y);
        }
        break;
      }
      case "judge": {
        const def = SPINE_EFFECT_ASSETS.judge;
        if (def) {
          const pos = getSeatCenter(arenaEl, ev.playerId);
          void engine.play(def, pos.x, pos.y);
        }
        break;
      }
      case "skill_trigger": {
        const def = SPINE_EFFECT_ASSETS[ev.skillId] ?? SPINE_EFFECT_ASSETS.skill;
        if (def) {
          const pos = getSeatCenter(arenaEl, ev.playerId);
          void engine.play(def, pos.x, pos.y);
        }
        break;
      }
    }
  }
}
