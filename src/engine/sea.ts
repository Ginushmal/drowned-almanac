import {
  buildChartLayer,
  drawBellGlyph,
  drawChartLabel,
  FONT_MONO,
  type ChartArtifacts,
} from '../chart/chartLayer';
import type { Layout } from '../chart/field';
import { paletteFor, sceneFor, type SceneColors, type ThemeMode } from '../chart/palette';
import type { Site } from '../chart/sites';
import {
  clamp,
  damp,
  angleDelta,
  makeRng,
  prefersReducedMotion,
} from '../lib/rng';

export interface WakeStroke {
  pts: [number, number][];
}

export interface HoldState {
  active: boolean;
  x: number;
  y: number;
  progress: number;
  targetId: number | null;
}

interface Particle {
  nx: number;
  ny: number;
  z: number;
  size: number;
  phase: number;
  tw: number;
  warm: boolean;
  vx: number;
  vy: number;
}

interface Ripple {
  x: number;
  y: number;
  start: number;
  delay: number;
  dur: number;
  maxR: number;
  warm: boolean;
  width: number;
  strong: boolean;
}

interface LightPulse {
  x: number;
  y: number;
  start: number;
  dur: number;
  radius: number;
  strength: number;
}

interface FallingStar {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  start: number;
  dur: number;
  landed: boolean;
}

interface SpriteSet {
  glowCool: HTMLCanvasElement;
  glowWarm: HTMLCanvasElement;
  orbCool: HTMLCanvasElement;
  orbWarm: HTMLCanvasElement;
  foundHalo: HTMLCanvasElement;
  hiddenHalo: HTMLCanvasElement;
}

export interface SeaCallbacks {
  onSitesChanged?: (sites: Site[], layout: Layout) => void;
}

export class Sea {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  W = 0;
  H = 0;
  dpr = 1;
  seed = 'abyss';
  theme: ThemeMode = 'night';
  reduced = false;
  callbacks: SeaCallbacks;

  private layers: Partial<Record<ThemeMode, ChartArtifacts>> = {};
  private bgLayers: Partial<Record<ThemeMode, HTMLCanvasElement>> = {};
  private backdrops: Partial<Record<ThemeMode, HTMLCanvasElement>> = {};
  private sprites: Partial<Record<ThemeMode, SpriteSet>> = {};
  private litCanvas!: HTMLCanvasElement;
  private litCtx!: CanvasRenderingContext2D;
  private maskCanvas!: HTMLCanvasElement;
  private maskCtx!: CanvasRenderingContext2D;
  private wakeCanvas!: HTMLCanvasElement;
  private wakeCtx!: CanvasRenderingContext2D;

  sites: Site[] = [];
  layout!: Layout;
  private sitesById = new Map<number, Site>();
  private foundSorted: number[] = [];
  private hiddenSites: Site[] = [];

  found = new Set<number>();
  private foundAt = new Map<number, number>();
  marks: { nx: number; ny: number }[] = [];
  wakeStrokes: WakeStroke[] = [];

  pointer = { x: 0, y: 0 };
  private pointerTarget = { x: 0, y: 0 };
  private userActive = false;
  private lastUserMove = -100;
  private lastTouch = -100;
  pointerVisible = true;
  pointerIsTouch = false;
  pointerDown = false;
  hoverSiteId: number | null = null;

  private beamAngle = 0;
  private beamVel = 0;

  private time = 0;
  private lastFrame = 0;
  private raf = 0;
  private ready = false;
  private particles: Particle[] = [];
  private ripples: Ripple[] = [];
  private pulses: LightPulse[] = [];
  private fallingStars: FallingStar[] = [];
  private flashLight = 0;
  private hold: HoldState = { active: false, x: 0, y: 0, progress: 0, targetId: null };
  private lastHoldRipple = -10;
  private lastAutoStar = 0;
  private offscreenPulse = 0;

  constructor(canvas: HTMLCanvasElement, opts: { seed: string; theme: ThemeMode; reducedMotion?: boolean }, callbacks: SeaCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Unable to acquire a 2D canvas context');
    this.ctx = ctx;
    this.seed = opts.seed;
    this.theme = opts.theme;
    this.callbacks = callbacks;
    this.reduced = opts.reducedMotion ?? prefersReducedMotion();
    this.buildParticles();
    this.resize();
    this.ready = true;
  }

  /* ------------------------------------------------------------------ */
  /*  Setup & resizing                                                   */
  /* ------------------------------------------------------------------ */

  private buildParticles() {
    const rng = makeRng(this.seed, 'plankton');
    const count = this.W < 720 ? 42 : 82;
    this.particles = [];
    for (let i = 0; i < count; i++) {
      const z = 0.35 + rng() * 0.85;
      this.particles.push({
        nx: rng(),
        ny: rng(),
        z,
        size: (1.1 + rng() * 2.1) * z,
        phase: rng() * Math.PI * 2,
        tw: 0.5 + rng() * 1.7,
        warm: rng() < 0.34,
        vx: (rng() - 0.5) * 0.006,
        vy: -0.002 - rng() * 0.006,
      });
    }
  }

  resize() {
    const W = Math.max(280, Math.round(this.canvas.clientWidth || window.innerWidth));
    const H = Math.max(300, Math.round(this.canvas.clientHeight || window.innerHeight));
    // 1.5× is the sweet spot: crisp engraving, hand-tinted labels and a calm GPU
    // even on high-DPI laptops. DOM type stays fully native-resolution.
    const dpr = clamp(window.devicePixelRatio || 1, 1, 1.5);
    const changed = W !== this.W || H !== this.H || dpr !== this.dpr;
    if (!changed && this.ready) return;
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;

    this.litCanvas = document.createElement('canvas');
    this.litCanvas.width = this.canvas.width;
    this.litCanvas.height = this.canvas.height;
    this.litCtx = this.litCanvas.getContext('2d', { alpha: true })!;
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = this.canvas.width;
    this.maskCanvas.height = this.canvas.height;
    this.maskCtx = this.maskCanvas.getContext('2d', { alpha: true })!;
    this.wakeCanvas = document.createElement('canvas');
    this.wakeCanvas.width = this.canvas.width;
    this.wakeCanvas.height = this.canvas.height;
    this.wakeCtx = this.wakeCanvas.getContext('2d', { alpha: true })!;

    // Invalidate caches that depend on size.
    this.layers = {};
    this.bgLayers = {};
    this.backdrops = {};
    this.buildParticles();
    const art = this.ensureTheme(this.theme);
    this.layout = art.layout;
    this.sites = art.sites;
    this.refreshSiteCaches();

    // Start the lamp near the heart of the chart so the first frame is alive.
    const startX = W * (W < 720 ? 0.56 : 0.55);
    const startY = H * 0.56;
    if (!this.userActive) {
      this.pointer = { x: startX, y: startY };
      this.pointerTarget = { x: startX, y: startY };
      this.beamAngle = Math.atan2(startY - this.layout.lighthouse.lampY, startX - this.layout.lighthouse.lampX);
      this.beamVel = 0;
    } else {
      this.pointerTarget = { x: clamp(this.pointerTarget.x, 0, W), y: clamp(this.pointerTarget.y, 0, H) };
      this.pointer = { x: clamp(this.pointer.x, 20, W - 20), y: clamp(this.pointer.y, 20, H - 20) };
    }
    this.rebuildWakeLayer();
    this.callbacks.onSitesChanged?.(this.sites, this.layout);
    if (this.ready) {
      // If the theme has already changed since the cache was cleared, rebuild layers lazily.
      this.ensureTheme(this.theme);
    }
  }

  private buildBg(mode: ThemeMode): HTMLCanvasElement {
    const { W, H, dpr } = this;
    const c = document.createElement('canvas');
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const pal = paletteFor(mode);
    const rng = makeRng(this.seed, `bg-${mode}`);

    if (mode === 'night') {
      const base = g.createRadialGradient(W * 0.55, H * 0.5, 0, W * 0.55, H * 0.5, Math.max(W, H) * 0.78);
      base.addColorStop(0, '#0a2b2f');
      base.addColorStop(0.46, '#061c20');
      base.addColorStop(0.8, '#031114');
      base.addColorStop(1, '#020b0d');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      // broad colour washes
      for (let i = 0; i < 9; i++) {
        const x = rng() * W;
        const y = rng() * H;
        const r = (0.2 + rng() * 0.34) * Math.max(W, H);
        const rad = g.createRadialGradient(x, y, 0, x, y, r);
        const col = i % 3 === 0 ? 'rgba(31, 108, 101, 0.18)' : i % 3 === 1 ? 'rgba(172, 110, 58, 0.07)' : 'rgba(3, 18, 22, 0.42)';
        rad.addColorStop(0, col);
        rad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // vignette
      const vg = g.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.72, 'rgba(0, 6, 8, 0.34)');
      vg.addColorStop(1, 'rgba(0, 5, 7, 0.76)');
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
    } else {
      const base = g.createRadialGradient(W * 0.5, H * 0.46, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.82);
      base.addColorStop(0, '#f3e8d2');
      base.addColorStop(0.55, '#ecdfc5');
      base.addColorStop(1, '#dccba9');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      // aged patches
      for (let i = 0; i < 12; i++) {
        const x = rng() * W;
        const y = rng() * H;
        const r = (0.16 + rng() * 0.28) * Math.max(W, H);
        const rad = g.createRadialGradient(x, y, 0, x, y, r);
        rad.addColorStop(0, i % 2 === 0 ? 'rgba(160, 111, 55, 0.075)' : 'rgba(255, 247, 228, 0.24)');
        rad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // paper fibres
      g.strokeStyle = pal.paperFiber;
      g.lineWidth = 0.65;
      for (let i = 0; i < Math.round((W * H) / 480); i++) {
        const x = rng() * W;
        const y = rng() * H;
        const l = 2 + rng() * 8;
        const a = rng() * Math.PI * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5);
        g.stroke();
      }
      // edge foxing
      for (let i = 0; i < 8; i++) {
        const corner = i % 4;
        const x = corner === 0 || corner === 3 ? rng() * W * 0.18 : W - rng() * W * 0.18;
        const y = corner < 2 ? rng() * H * 0.16 : H - rng() * H * 0.16;
        const r = 40 + rng() * 90;
        const rad = g.createRadialGradient(x, y, 0, x, y, r);
        rad.addColorStop(0, 'rgba(152, 104, 52, 0.11)');
        rad.addColorStop(1, 'rgba(152, 104, 52, 0)');
        g.fillStyle = rad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // vignette
      const vg = g.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.38, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(96, 66, 32, 0.24)');
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
    }

    // A whisper of film grain, baked once.
    const grain = document.createElement('canvas');
    grain.width = 140;
    grain.height = 140;
    const gg = grain.getContext('2d')!;
    const img = gg.createImageData(140, 140);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rng() < 0.5 ? 0 : 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(rng() * (mode === 'night' ? 16 : 11));
    }
    gg.putImageData(img, 0, 0);
    const pattern = g.createPattern(grain, 'repeat');
    if (pattern) {
      g.save();
      g.globalAlpha = mode === 'night' ? 0.7 : 0.6;
      g.fillStyle = pattern;
      g.fillRect(0, 0, W, H);
      g.restore();
    }

    return c;
  }

  private ensureTheme(mode: ThemeMode): ChartArtifacts {
    let art = this.layers[mode];
    if (!art) {
      art = buildChartLayer(this.W, this.H, this.seed, mode, this.dpr);
      this.layers[mode] = art;
    }
    if (!this.bgLayers[mode]) this.bgLayers[mode] = this.buildBg(mode);
    if (!this.sprites[mode]) this.sprites[mode] = this.buildSprites(mode);
    if (!this.backdrops[mode]) this.backdrops[mode] = this.buildBackdrop(mode);
    if (this.ready) {
      this.layout = art.layout;
      this.sites = art.sites;
      this.refreshSiteCaches();
    }
    return art;
  }

  prefetchOtherTheme() {
    const other: ThemeMode = this.theme === 'night' ? 'proof' : 'night';
    if (!this.layers[other]) {
      this.ensureTheme(other);
      // ensureTheme replaces sites/layout with identical geometry; keep active refs consistent.
      const art = this.layers[this.theme];
      if (art) {
        this.layout = art.layout;
        this.sites = art.sites;
        this.refreshSiteCaches();
      }
    }
  }

  /**
   * The quiet, unlit half of the frame: night wash or rag paper, the ghost of the
   * whole chart at ambient strength, and the edge vignette — baked once so each
   * frame starts with a single blit instead of three.
   */
  private buildBackdrop(mode: ThemeMode): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext('2d', { alpha: false })!;
    const bg = this.bgLayers[mode]!;
    const art = this.layers[mode]!;
    const scene = sceneFor(mode);
    g.drawImage(bg, 0, 0);
    g.save();
    g.globalAlpha = scene.ambientAlpha;
    g.drawImage(art.canvas, 0, 0, c.width, c.height);
    g.restore();
    const vg = g.createRadialGradient(
      c.width * 0.5,
      c.height * 0.5,
      Math.min(c.width, c.height) * 0.42,
      c.width * 0.5,
      c.height * 0.5,
      Math.max(c.width, c.height) * 0.76,
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, mode === 'night' ? 'rgba(1, 7, 9, 0.42)' : 'rgba(86, 58, 28, 0.16)');
    g.fillStyle = vg;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  private buildSprites(mode: ThemeMode): SpriteSet {
    const scene = sceneFor(mode);
    const make = (color: string, core: string, size = 64) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d')!;
      const r = size / 2;
      const grad = g.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, core);
      grad.addColorStop(0.18, color);
      grad.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.22)'));
      grad.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    };
    return {
      glowCool: make(scene.particleCool, mode === 'night' ? 'rgba(235,255,248,0.95)' : 'rgba(40,110,100,0.9)'),
      glowWarm: make(scene.particleWarm, mode === 'night' ? 'rgba(255,248,225,0.98)' : 'rgba(165,74,43,0.9)'),
      orbCool: make(scene.particleCool, mode === 'night' ? 'rgba(235,255,248,0.8)' : 'rgba(40,110,100,0.8)', 96),
      orbWarm: make(scene.particleWarm, mode === 'night' ? 'rgba(255,248,225,0.85)' : 'rgba(165,74,43,0.8)', 96),
      foundHalo: make(scene.foundGlow, mode === 'night' ? 'rgba(255, 226, 170, 0.72)' : 'rgba(166, 74, 43, 0.42)', 96),
      hiddenHalo: make(scene.hiddenGlow, mode === 'night' ? 'rgba(255, 214, 156, 0.6)' : 'rgba(165, 74, 43, 0.3)', 96),
    };
  }

  /* ------------------------------------------------------------------ */
  /*  Public controls                                                    */
  /* ------------------------------------------------------------------ */

  setSeed(seed: string) {
    if (seed === this.seed) return;
    this.seed = seed;
    this.layers = {};
    this.bgLayers = {};
    this.backdrops = {};
    this.sprites = {};
    this.fallingStars = [];
    this.ripples = [];
    this.pulses = [];
    this.flashLight = 0;
    const art = this.ensureTheme(this.theme);
    this.layout = art.layout;
    this.sites = art.sites;
    this.refreshSiteCaches();
    this.buildParticles();
    this.callbacks.onSitesChanged?.(this.sites, this.layout);
  }

  setTheme(mode: ThemeMode) {
    if (mode === this.theme) return;
    this.theme = mode;
    const art = this.ensureTheme(mode);
    this.layout = art.layout;
    this.sites = art.sites;
    this.refreshSiteCaches();
    this.rebuildWakeLayer();
  }

  setReducedMotion(value: boolean) {
    this.reduced = value;
  }

  private refreshSiteCaches() {
    this.sitesById = new Map(this.sites.map((s) => [s.id, s]));
    this.refreshFoundCaches();
  }

  private refreshFoundCaches() {
    this.foundSorted = [...this.found].filter((id) => id < 11).sort((a, b) => a - b);
    this.hiddenSites = this.sites.filter((s) => !s.secret && !this.found.has(s.id));
  }

  setFound(found: Iterable<number>, animateNew = false) {
    const next = new Set(found);
    for (const id of next) {
      if (!this.found.has(id)) {
        this.foundAt.set(id, animateNew ? this.time : -100);
        if (animateNew) this.pulseSite(id, 360, 0.9, 1.5);
      }
    }
    for (const id of [...this.foundAt.keys()]) {
      if (!next.has(id)) this.foundAt.delete(id);
    }
    this.found = next;
    this.refreshFoundCaches();
  }

  setMarks(marks: { nx: number; ny: number }[]) {
    this.marks = marks.map((m) => ({ ...m }));
  }

  setWakeStrokes(strokes: WakeStroke[]) {
    this.wakeStrokes = strokes.map((s) => ({ pts: s.pts.map((p) => [p[0], p[1]] as [number, number]) }));
    this.rebuildWakeLayer();
  }

  setHold(hold: HoldState | null) {
    if (!hold) {
      this.hold = { active: false, x: 0, y: 0, progress: 0, targetId: null };
      return;
    }
    this.hold = { ...hold };
  }

  setPointerFromEvent(x: number, y: number, user = true, touch = false) {
    this.pointerTarget = { x: clamp(x, 0, this.W), y: clamp(y, 0, this.H) };
    this.pointerVisible = true;
    this.pointerIsTouch = touch;
    if (user) {
      this.userActive = true;
      this.lastUserMove = this.time;
      if (touch) this.lastTouch = this.time;
    }
  }

  setPointerVisible(v: boolean) {
    this.pointerVisible = v;
  }

  setHoverSite(id: number | null) {
    this.hoverSiteId = id;
  }

  /** Append a wake segment to the persistent layer (normalized coords). */
  appendWake(strokeIndex: number, prev: [number, number] | null, next: [number, number]) {
    let stroke = this.wakeStrokes[strokeIndex];
    if (!stroke) {
      stroke = { pts: [] };
      this.wakeStrokes[strokeIndex] = stroke;
    }
    stroke.pts.push([next[0], next[1]]);
    if (next[0] < 0 || next[0] > 1 || next[1] < 0 || next[1] > 1) return;
    if (prev) {
      this.drawWakeSegment(this.wakeCtx, prev[0] * this.W, prev[1] * this.H, next[0] * this.W, next[1] * this.H);
    } else {
      this.drawWakeDot(this.wakeCtx, next[0] * this.W, next[1] * this.H);
    }
  }

  clearWake() {
    this.wakeStrokes = [];
    this.rebuildWakeLayer();
  }

  ripple(x: number, y: number, opts: { count?: number; maxR?: number; warm?: boolean; strong?: boolean; delay?: number; dur?: number; css?: boolean } = {}) {
    const count = opts.count ?? 3;
    const warm = opts.warm ?? true;
    const strong = opts.strong ?? false;
    const baseR = opts.maxR ?? clamp(Math.min(this.W, this.H) * (strong ? 0.42 : 0.18), 90, strong ? 420 : 220);
    const dur = opts.dur ?? (strong ? 2.1 : 1.45);
    for (let i = 0; i < count; i++) {
      this.ripples.push({
        x,
        y,
        start: this.time + (opts.delay ?? 0),
        delay: i * 0.17,
        dur: dur + i * 0.18,
        maxR: baseR * (1 - i * 0.15),
        warm,
        width: (strong ? 1.9 : 1.35) * (1 - i * 0.12),
        strong,
      });
    }
  }

  pulseSite(siteId: number, radius = 260, strength = 0.7, dur = 1.4) {
    const site = this.sites.find((s) => s.id === siteId);
    if (!site) return;
    this.pulses.push({ x: site.x, y: site.y, start: this.time, dur, radius, strength });
    this.ripple(site.x, site.y, { count: 4, maxR: clamp(Math.min(this.W, this.H) * 0.34, 130, 320), warm: true, strong: true, dur });
  }

  beginBell() {
    const secret = this.sites.find((s) => s.secret) ?? this.sites[this.sites.length - 5];
    if (!secret) return;
    this.flashLight = Math.max(this.flashLight, 0.55);
    this.pulses.push({ x: secret.x, y: secret.y, start: this.time, dur: 3.4, radius: Math.max(this.W, this.H) * 0.8, strength: 1 });
    this.ripple(secret.x, secret.y, { count: 6, maxR: Math.max(this.W, this.H) * 0.62, warm: true, strong: true, dur: 3.1 });
    this.ripple(secret.x, secret.y, { count: 3, maxR: Math.max(this.W, this.H) * 0.4, warm: false, strong: true, dur: 2.6, delay: 0.35 });
  }

  triggerFallingStar() {
    const rng = makeRng(`${this.seed}-${Math.floor(this.time * 7)}`, 'star');
    const fromLeft = rng() < 0.5;
    // Keep the arc inside the open sea, clear of the instruments and title.
    const x0 = fromLeft ? this.W * (0.14 + rng() * 0.16) : this.W * (0.66 + rng() * 0.12);
    const y0 = this.H * (0.09 + rng() * 0.07);
    const x1 = this.W * (fromLeft ? 0.5 + rng() * 0.18 : 0.26 + rng() * 0.18);
    const y1 = this.H * (0.42 + rng() * 0.22);
    this.fallingStars.push({
      x0,
      y0,
      x1,
      y1,
      cx: (x0 + x1) / 2 + (fromLeft ? -1 : 1) * this.W * 0.06,
      cy: (y0 + y1) / 2 - this.H * 0.1,
      start: this.time,
      dur: 2.5,
      landed: false,
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Wake layer                                                         */
  /* ------------------------------------------------------------------ */

  private drawWakeSegment(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number) {
    const scene = sceneFor(this.theme);
    ctx.save();
    ctx.globalCompositeOperation = scene.wakeBlend;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = scene.wakeOuter;
    ctx.lineWidth = 6.5;
    ctx.globalAlpha = 0.24;
    ctx.stroke();
    ctx.strokeStyle = scene.wakeGlow;
    ctx.lineWidth = 2.7;
    ctx.globalAlpha = 0.28;
    ctx.stroke();
    ctx.strokeStyle = scene.wakeCore;
    ctx.lineWidth = 0.9;
    ctx.globalAlpha = 0.35;
    ctx.stroke();
    ctx.restore();
  }

  private drawWakeDot(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const scene = sceneFor(this.theme);
    ctx.save();
    ctx.globalCompositeOperation = scene.wakeBlend;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 8);
    g.addColorStop(0, scene.wakeCore);
    g.addColorStop(0.35, scene.wakeGlow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private rebuildWakeLayer() {
    if (!this.wakeCtx) return;
    const c = this.wakeCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.wakeCanvas.width, this.wakeCanvas.height);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const stroke of this.wakeStrokes) {
      const pts = stroke.pts;
      if (!pts.length) continue;
      if (pts.length === 1) {
        this.drawWakeDot(c, pts[0][0] * this.W, pts[0][1] * this.H);
        continue;
      }
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        // Skip discontinuities (long jumps).
        if (Math.hypot((b[0] - a[0]) * this.W, (b[1] - a[1]) * this.H) > 140) continue;
        this.drawWakeSegment(c, a[0] * this.W, a[1] * this.H, b[0] * this.W, b[1] * this.H);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Main loop                                                          */
  /* ------------------------------------------------------------------ */

  start() {
    this.lastFrame = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.update(dt);
      this.render();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  private update(dt: number) {
    this.time += dt;
    const { W, H } = this;
    const lh = this.layout.lighthouse;

    // --- Pointer target: user or idle drift ---------------------------
    const idleFor = this.time - this.lastUserMove;
    const shouldDrift = !this.reduced && (!this.userActive || idleFor > 7.5) && this.time > 0.5;
    let tx = this.pointerTarget.x;
    let ty = this.pointerTarget.y;
    if (shouldDrift) {
      const t = this.time;
      const cx = W * (W < 720 ? 0.54 : 0.56);
      const cy = H * 0.54;
      const rx = W * (W < 720 ? 0.2 : 0.21);
      const ry = H * (W < 720 ? 0.13 : 0.15);
      tx = cx + Math.cos(t * 0.13 + 0.7) * rx + Math.cos(t * 0.31) * rx * 0.16;
      ty = cy + Math.sin(t * 0.19 + 0.2) * ry + Math.cos(t * 0.24) * ry * 0.22;
      // Keep the drifting lamp clear of the masthead on tall screens.
      ty = Math.max(ty, H * 0.32);
    }
    const lam = this.reduced ? 40 : shouldDrift ? 1.7 : 11;
    this.pointer.x = damp(this.pointer.x, tx, lam, dt);
    this.pointer.y = damp(this.pointer.y, ty, lam, dt);

    // --- Lighthouse beam spring --------------------------------------
    const angleToPointer = Math.atan2(this.pointer.y - lh.lampY, this.pointer.x - lh.lampX);
    const stiffness = this.reduced ? 120 : 30;
    const damping = this.reduced ? 28 : 8.2;
    const delta = angleDelta(this.beamAngle, angleToPointer);
    this.beamVel += (delta * stiffness - this.beamVel * damping) * dt;
    this.beamAngle += this.beamVel * dt;

    // --- Decay timers --------------------------------------------------
    this.flashLight = Math.max(0, this.flashLight - dt * 0.85);
    this.offscreenPulse = Math.max(0, this.offscreenPulse - dt * 1.1);

    // --- Auto falling star on long idle --------------------------------
    if (!this.reduced && this.time - Math.max(this.lastUserMove, this.lastAutoStar) > 52) {
      this.lastAutoStar = this.time;
      this.triggerFallingStar();
    }

    // --- Ripples cleanup ------------------------------------------------
    if (this.ripples.length > 40) this.ripples.splice(0, this.ripples.length - 40);

    // --- Hold auto ripples ---------------------------------------------
    if (this.hold.active && this.hold.targetId !== null && this.time - this.lastHoldRipple > 0.27) {
      this.lastHoldRipple = this.time;
      this.ripple(this.hold.x, this.hold.y, { count: 1, maxR: 74, warm: true, strong: false, dur: 1.0 });
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Masking / light                                                    */
  /* ------------------------------------------------------------------ */

  private drawMask() {
    const { W, H, dpr } = this;
    const m = this.maskCtx;
    const art = this.layers[this.theme]!;
    const layout = art.layout;
    const lh = layout.lighthouse;
    const min = Math.min(W, H);
    const proof = this.theme === 'proof';

    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, this.maskCanvas.width, this.maskCanvas.height);
    m.setTransform(dpr, 0, 0, dpr, 0, 0);

    const px = this.pointer.x;
    const py = this.pointer.y;

    // 1. The lantern pool — small, intimate, warm.
    const lampR = clamp(min * 0.165, 104, 186) + (proof ? 18 : 0);
    const lampGrad = m.createRadialGradient(px, py, 0, px, py, lampR);
    lampGrad.addColorStop(0, 'rgba(255,255,255,1)');
    lampGrad.addColorStop(0.42, 'rgba(255,255,255,0.96)');
    lampGrad.addColorStop(0.72, 'rgba(255,255,255,0.55)');
    lampGrad.addColorStop(1, 'rgba(255,255,255,0)');
    m.fillStyle = lampGrad;
    m.fillRect(px - lampR, py - lampR, lampR * 2, lampR * 2);

    // 2. The lighthouse beam — long, lagging, over-rotating, soft-edged.
    m.globalCompositeOperation = 'lighter';
    const diag = Math.hypot(W, H);
    const Rbeam = diag * 1.18;
    const wedge = (half: number, stops: [number, number][]) => {
      m.save();
      m.beginPath();
      m.moveTo(lh.lampX, lh.lampY);
      m.arc(lh.lampX, lh.lampY, Rbeam, this.beamAngle - half, this.beamAngle + half);
      m.closePath();
      const g = m.createRadialGradient(lh.lampX, lh.lampY, 0, lh.lampX, lh.lampY, Rbeam);
      for (const [s, a] of stops) g.addColorStop(s, `rgba(255,255,255,${a})`);
      m.fillStyle = g;
      m.fill();
      m.restore();
    };
    wedge(0.33, [
      [0, 0.22],
      [0.16, 0.28],
      [0.6, 0.18],
      [1, 0.02],
    ]);
    wedge(0.22, [
      [0, 0.56],
      [0.12, 0.64],
      [0.52, 0.42],
      [1, 0.05],
    ]);
    wedge(0.125, [
      [0, 0.9],
      [0.08, 0.92],
      [0.32, 0.72],
      [0.7, 0.38],
      [1, 0.06],
    ]);

    // 3. The lantern-room itself blooms.
    const lhR = clamp(lh.towerHeight * 3.4, 110, 210);
    const lhGrad = m.createRadialGradient(lh.lampX, lh.lampY, 0, lh.lampX, lh.lampY, lhR);
    lhGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
    lhGrad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    lhGrad.addColorStop(1, 'rgba(255,255,255,0)');
    m.fillStyle = lhGrad;
    m.fillRect(lh.lampX - lhR, lh.lampY - lhR, lhR * 2, lhR * 2);

    // 4. Hold / sounding glow.
    if (this.hold.active) {
      const r = 120 + this.hold.progress * 160;
      const g = m.createRadialGradient(this.hold.x, this.hold.y, 0, this.hold.x, this.hold.y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.28 + this.hold.progress * 0.45})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      m.fillStyle = g;
      m.fillRect(this.hold.x - r, this.hold.y - r, r * 2, r * 2);
    }

    // 5. Discovery pulses.
    for (const p of this.pulses) {
      const t = (this.time - p.start) / p.dur;
      if (t < 0 || t > 1) continue;
      const ease = 1 - Math.pow(1 - t, 2.2);
      const r = p.radius * (0.35 + ease * 0.9);
      const a = p.strength * Math.pow(1 - t, 1.5);
      const g = m.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      m.fillStyle = g;
      m.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }

    // 6. Whole-sheet flash (the bell / completion).
    const flashAmt = clamp(this.flashLight + this.offscreenPulse, 0, 1);
    if (flashAmt > 0.002) {
      m.fillStyle = `rgba(255,255,255,${flashAmt * 0.55})`;
      m.fillRect(0, 0, W, H);
    }
  }

  private compositeLight() {
    const art = this.layers[this.theme]!;
    const lc = this.litCtx;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'copy';
    lc.drawImage(art.canvas, 0, 0, this.litCanvas.width, this.litCanvas.height);
    lc.globalCompositeOperation = 'destination-in';
    lc.drawImage(this.maskCanvas, 0, 0);
    lc.globalCompositeOperation = 'source-over';
  }

  /* ------------------------------------------------------------------ */
  /*  Frame drawing                                                      */
  /* ------------------------------------------------------------------ */

  private render() {
    if (!this.ready) return;
    const { ctx, W, H, dpr } = this;
    const scene = sceneFor(this.theme);
    const art = this.layers[this.theme]!;
    const lh = art.layout.lighthouse;

    this.drawMask();
    this.compositeLight();

    // 1. The quiet half of the frame: background + ghost chart + vignette, baked.
    ctx.drawImage(this.backdrops[this.theme]!, 0, 0);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    // 2. The revealed, hand-tinted chart.
    ctx.drawImage(this.litCanvas, 0, 0, W, H);

    // 3. Warm/cool light bloom on top of the revealed layer.
    this.drawLightBloom(ctx, scene);

    // 4. Persistent wake, phosphorescent in the dark.
    ctx.save();
    ctx.globalCompositeOperation = scene.wakeBlend;
    ctx.globalAlpha = scene.wakeAlpha;
    ctx.drawImage(this.wakeCanvas, 0, 0, W, H);
    ctx.restore();

    // 5. Falling stars.
    this.drawFallingStars(ctx, scene);

    // 6. Buoys left by double-clicks.
    this.drawMarks(ctx, scene);

    // 7. Constellation + stars + hidden glints.
    this.drawConstellation(ctx, scene);

    // 8. Ripples & sounding atmosphere.
    this.drawRipples(ctx, scene);

    // 9. Drifting plankton / luminous dust.
    this.drawParticles(ctx, scene);

    // 10. Light source shimmer at the lighthouse lamp.
    this.drawLighthouseShimmer(ctx, scene, lh);

    // 11. Hold/press affordance + reticle.
    this.drawHold(ctx, scene);
    this.drawReticle(ctx, scene);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private drawLightBloom(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    const { W, H } = this;
    const px = this.pointer.x;
    const py = this.pointer.y;
    const min = Math.min(W, H);
    const lh = this.layout.lighthouse;
    ctx.save();
    ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';

    // sodium halo around the lantern
    const r = clamp(min * 0.24, 160, 290);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, scene.lamp);
    g.addColorStop(0.45, scene.beamWarm);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);

    // soft cool bounce along the beam near the tower
    const lr = clamp(min * 0.26, 140, 300);
    const lg = ctx.createRadialGradient(lh.lampX, lh.lampY, 0, lh.lampX, lh.lampY, lr);
    lg.addColorStop(0, this.theme === 'night' ? 'rgba(255, 205, 130, 0.24)' : 'rgba(255, 245, 220, 0.3)');
    lg.addColorStop(0.4, scene.beamCool);
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lh.lampX - lr, lh.lampY - lr, lr * 2, lr * 2);
    ctx.restore();
  }

  private drawLighthouseShimmer(ctx: CanvasRenderingContext2D, _scene: SceneColors, lh: Layout['lighthouse']) {
    const t = this.time;
    const flicker = 0.78 + 0.16 * Math.sin(t * 5.3) + 0.06 * Math.sin(t * 13.1);
    ctx.save();
    ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
    const r = this.layout.mobile ? 20 : 28;
    const g = ctx.createRadialGradient(lh.lampX, lh.lampY, 0, lh.lampX, lh.lampY, r);
    g.addColorStop(0, this.theme === 'night' ? `rgba(255, 244, 214, ${0.95 * flicker})` : `rgba(255, 248, 230, ${0.9 * flicker})`);
    g.addColorStop(0.28, this.theme === 'night' ? `rgba(255, 195, 116, ${0.75 * flicker})` : `rgba(224, 150, 63, ${0.5 * flicker})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lh.lampX, lh.lampY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /*  Dynamic chart elements                                             */
  /* ------------------------------------------------------------------ */

  private drawMarks(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    if (!this.marks.length) return;
    ctx.save();
    ctx.strokeStyle = scene.buoy;
    ctx.fillStyle = scene.buoy;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (const m of this.marks) {
      const x = m.nx * this.W;
      const y = m.ny * this.H;
      const s = 5.5;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(x, y, s + 3.8, 0, Math.PI * 2);
      ctx.globalAlpha = 0.42;
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(x - s, y - s);
      ctx.lineTo(x + s, y + s);
      ctx.moveTo(x + s, y - s);
      ctx.lineTo(x - s, y + s);
      ctx.stroke();
      // tiny top sparkle
      ctx.beginPath();
      ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points = 4, inner = 0.34, rot = -Math.PI / 2) {
    ctx.beginPath();
    const n = points * 2;
    for (let i = 0; i < n; i++) {
      const rad = i % 2 === 0 ? r : r * inner;
      const a = (i / n) * Math.PI * 2 + rot;
      const sx = x + Math.cos(a) * rad;
      const sy = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
  }

  private drawConstellation(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    const t = this.time;
    const sprites = this.sprites[this.theme]!;
    const regularFound = this.foundSorted;
    const sitesById = this.sitesById;

    // Connecting lines, drawn on as discoveries join the constellation.
    if (regularFound.length >= 2) {
      const pts = regularFound.map((id) => sitesById.get(id)).filter((s): s is Site => Boolean(s));
      ctx.save();
      ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      const segments: { a: Site; b: Site; cx: number; cy: number; progress: number }[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const atA = this.foundAt.get(a.id) ?? -100;
        const atB = this.foundAt.get(b.id) ?? -100;
        const started = Math.max(atA, atB);
        const raw = started > -50 ? clamp((t - started) / 0.72, 0, 1) : 1;
        const progress = 1 - Math.pow(1 - raw, 3);
        if (progress <= 0.015) continue;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const len = Math.hypot(nx, ny) || 1;
        segments.push({ a, b, cx: mx + (nx / len) * len * 0.085, cy: my + (ny / len) * len * 0.085, progress });
      }
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (const seg of segments) {
          const { a, b, cx, cy, progress: e } = seg;
          const endX = (1 - e) * (1 - e) * a.x + 2 * (1 - e) * e * cx + e * e * b.x;
          const endY = (1 - e) * (1 - e) * a.y + 2 * (1 - e) * e * cy + e * e * b.y;
          // De Casteljau: the leading part of the quadratic is itself a quadratic.
          const c1x = a.x + e * (cx - a.x);
          const c1y = a.y + e * (cy - a.y);
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(c1x, c1y, endX, endY);
        }
        if (pass === 0) {
          ctx.strokeStyle = scene.foundLine;
          ctx.globalAlpha = 0.15;
          ctx.lineWidth = 3.8;
        } else {
          ctx.strokeStyle = scene.foundLine;
          ctx.globalAlpha = 0.7;
          ctx.lineWidth = 0.95;
          ctx.setLineDash([1.2, 5.2]);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    // Found stars.
    for (const id of this.found) {
      const site = sitesById.get(id);
      if (!site) continue;
      const at = this.foundAt.get(id) ?? -100;
      const age = Math.max(0, t - at);
      const burst = at > -50 ? Math.exp(-age * 2.6) : 0;
      const twinkle = 0.86 + 0.14 * Math.sin(t * 1.7 + id * 1.9);
      const r = (id === 11 ? (this.layout.mobile ? 11 : 14) : this.layout.mobile ? 6.2 : 7.6) * (1 + burst * 0.8) * twinkle;
      const glowR = r * (id === 11 ? 5.8 : 4.6) * (1 + burst * 0.8);

      // halo (pre-rendered radial sprite — no per-frame gradient allocation)
      ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
      ctx.globalAlpha = 0.82 + 0.18 * twinkle;
      ctx.drawImage(sprites.foundHalo, site.x - glowR, site.y - glowR, glowR * 2, glowR * 2);
      ctx.globalAlpha = 1;

      // star
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = scene.foundStar;
      this.starPath(ctx, site.x, site.y, r, id === 11 ? 8 : 4, 0.28, id === 11 ? -Math.PI / 2 : t * 0.04 + id);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(site.x, site.y, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = this.theme === 'night' ? '#fff7e6' : '#f8eed9';
      ctx.fill();

      // an orbit ring for the bell
      if (id === 11) {
        ctx.strokeStyle = scene.foundStar;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1.05;
        ctx.setLineDash([2.5, 5.5]);
        ctx.beginPath();
        ctx.arc(site.x, site.y, r * 1.85 + Math.sin(t * 1.3) * 1.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // (Site titles are engraved in the chart itself and surface when the lamp
      // finds them; keeping the dark ambient chart label-free preserves the mystery.)
    }

    // Hidden glints: small breathing sparks on unfound regular soundings.
    const hidden = this.hiddenSites;
    for (const site of hidden) {
      const breathe = 0.5 + 0.5 * Math.sin(t * 1.45 + site.id * 1.37);
      const hovered = this.hoverSiteId === site.id;
      const near = Math.hypot(site.x - this.pointer.x, site.y - this.pointer.y) < 190;
      const energy = hovered ? 1 : near ? 0.8 : 0.45 + breathe * 0.35;
      const r = (this.layout.mobile ? 4.4 : 5.3) * (hovered ? 1.65 : 1 + breathe * 0.22);

      ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
      const haloT = t * 0.02 + site.id;
      const gr = r * (hovered ? 5.4 : 4.2);
      ctx.globalAlpha = 0.52 + energy * 0.42;
      ctx.drawImage(sprites.hiddenHalo, site.x - gr, site.y - gr, gr * 2, gr * 2);

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.52 + energy * 0.45;
      ctx.fillStyle = scene.hiddenStar;
      this.starPath(ctx, site.x, site.y, r, 4, 0.24, haloT);
      ctx.fill();

      // a little compass tick circle that peeks through the darkness
      if (hovered || (near && !this.layout.mobile)) {
        ctx.globalAlpha = hovered ? 0.8 : 0.45;
        ctx.strokeStyle = scene.ring;
        ctx.lineWidth = 0.9;
        ctx.setLineDash([2, 4.5]);
        ctx.beginPath();
        ctx.arc(site.x, site.y, (this.layout.mobile ? 17 : 22) + breathe * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Hint of the hidden bell once enough soundings are gathered.
    const regularCount = this.foundSorted.length;
    if (regularCount >= 8 && !this.found.has(11)) {
      const bell = this.sites.find((s) => s.secret);
      if (bell) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
        ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
        const gr = 52 + pulse * 16;
        ctx.globalAlpha = 0.44 + pulse * 0.3;
        ctx.drawImage(sprites.hiddenHalo, bell.x - gr, bell.y - gr, gr * 2, gr * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.5 + pulse * 0.25;
        drawBellGlyph(ctx, bell.x, bell.y - 2, 9, scene.hiddenStar, this.theme === 'night' ? 'rgba(4, 20, 22, 0.85)' : 'rgba(243, 233, 212, 0.9)');
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawRipples(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    const now = this.time;
    let write = 0;
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      const age = now - r.start - r.delay;
      if (age > r.dur) continue;
      this.ripples[write++] = r;
      if (age < 0) continue;
      const t = clamp(age / r.dur, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const radius = r.maxR * ease;
      const alpha = Math.pow(1 - t, 1.45) * (r.strong ? 0.95 : 0.78);
      ctx.save();
      ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.warm ? scene.sonarWarm : scene.sonar;
      ctx.lineWidth = Math.max(0.5, r.width * (1 - t * 0.75));
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (r.strong) {
        ctx.globalAlpha = alpha * 0.42;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.arc(r.x, r.y, Math.max(0, radius - 9 * (1 - t)), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    this.ripples.length = write;
  }

  private drawParticles(ctx: CanvasRenderingContext2D, _scene: SceneColors) {
    const sprites = this.sprites[this.theme]!;
    const { W, H } = this;
    const t = this.time;
    const px = this.pointer.x;
    const py = this.pointer.y;
    const lampReach = clamp(Math.min(W, H) * 0.42, 240, 420);
    ctx.save();
    ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!this.reduced) {
        p.nx += p.vx * 0.018;
        p.ny += p.vy * 0.018;
        // gentle swirl around the lamp
        const dx = p.nx * W - px;
        const dy = p.ny * H - py;
        const d = Math.hypot(dx, dy);
        if (d < lampReach && d > 1) {
          const force = (1 - d / lampReach) * 0.00016;
          p.nx += (-dy / d) * force + (dx / d) * force * 0.22;
          p.ny += (dx / d) * force + (dy / d) * force * 0.22;
        }
      }
      if (p.nx < -0.02) p.nx += 1.04;
      if (p.nx > 1.02) p.nx -= 1.04;
      if (p.ny < -0.02) p.ny += 1.04;
      if (p.ny > 1.02) p.ny -= 1.04;

      const sx = p.nx * W;
      const sy = p.ny * H;
      const d = Math.hypot(sx - px, sy - py);
      const litByLamp = clamp(1 - d / (lampReach * 0.9), 0, 1);
      const twinkle = 0.55 + 0.45 * Math.sin(t * p.tw + p.phase);
      const alpha = clamp((this.theme === 'night' ? 0.2 : 0.16) + litByLamp * 0.62 + twinkle * 0.12, 0, 0.95);
      const radius = p.size * (this.layout.mobile ? 1.0 : 1.55) * 2.6;
      const sprite = p.warm ? sprites.glowWarm : sprites.glowCool;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, sx - radius, sy - radius, radius * 2, radius * 2);
      if (p.z > 1.12) {
        ctx.globalAlpha = alpha * 0.28;
        const big = radius * 3.1;
        ctx.drawImage(p.warm ? sprites.orbWarm : sprites.orbCool, sx - big, sy - big, big * 2, big * 2);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawHold(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    const hold = this.hold;
    if (!hold.active) return;
    const { x, y, progress } = hold;
    const active = hold.targetId !== null;
    const color = active ? scene.ring : scene.sonar;
    const accent = active ? scene.foundStar : scene.sonar;
    const min = Math.min(this.W, this.H);
    const ringR = clamp(min * 0.034, 22, 32);

    ctx.save();
    // Track ring
    ctx.strokeStyle = scene.ringSoft;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Progress arc
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(progress, 0, 1));
    ctx.stroke();

    // inner pulsing dot
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.8 + 0.2 * Math.sin(this.time * 11);
    ctx.beginPath();
    ctx.arc(x, y, 2.6 + progress * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Plumb line drops with tension and a small bob.
    const drop = 26 + progress * clamp(min * 0.2, 86, 158);
    const top = y + ringR + 5;
    const bottom = top + drop;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    // depth ticks along the line
    ctx.lineWidth = 0.9;
    for (let d = 12; d < drop; d += 11) {
      const ty = top + d;
      const len = d % 33 < 11 ? 6.5 : 3.6;
      ctx.globalAlpha = 0.42 + 0.25 * (d / drop);
      ctx.beginPath();
      ctx.moveTo(x - len, ty);
      ctx.lineTo(x + len, ty);
      ctx.stroke();
    }
    // plumb bob
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, bottom + 8);
    ctx.lineTo(x - 4.2, bottom - 1);
    ctx.lineTo(x + 4.2, bottom - 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = this.theme === 'night' ? 'rgba(6, 24, 26, 0.7)' : 'rgba(244, 234, 215, 0.8)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // If a discovery is under the line, emphasise its star with a breathing ring.
    if (hold.targetId !== null) {
      const site = this.sites.find((s) => s.id === hold.targetId);
      if (site) {
        ctx.strokeStyle = scene.foundStar;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(site.x, site.y, 24 + Math.sin(this.time * 5) * 2 + progress * 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawReticle(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    if (this.hold.active) return;
    const touchIdle = this.pointerIsTouch && this.time - this.lastTouch > 2.4 && !this.pointerDown;
    if (!this.pointerVisible || touchIdle) return;
    const x = this.pointer.x;
    const y = this.pointer.y;
    const hovered = this.hoverSiteId !== null;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.4);
    const r = (hovered ? 21 : 13.5) + (hovered ? pulse * 2.2 : 0);
    ctx.save();
    ctx.translate(x, y);
    // legibility under-ring
    ctx.strokeStyle = scene.reticleInk;
    ctx.lineWidth = 3.4;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    // broken brass ring
    ctx.strokeStyle = scene.reticle;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.95;
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI * 2 + Math.PI / 4 + this.time * (hovered ? 0.5 : 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, r, a0, a0 + Math.PI * 0.31);
      ctx.stroke();
    }
    // cardinal ticks
    ctx.lineWidth = 1.05;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 3.5), Math.sin(a) * (r + 3.5));
      ctx.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8));
      ctx.stroke();
    }
    // centre point
    ctx.fillStyle = scene.reticle;
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
    if (hovered && this.layout.mobile) {
      drawChartLabel(ctx, 'HOLD TO SOUND', x, y + r + 24, {
        font: `600 7.5px ${FONT_MONO}`,
        fill: scene.reticle,
        align: 'center',
        baseline: 'middle',
        halo: this.theme === 'night' ? 'rgba(4, 18, 21, 0.88)' : 'rgba(243, 233, 212, 0.92)',
        haloWidth: 4.2,
        alpha: 0.95,
        spacing: 1.4,
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Falling stars                                                      */
  /* ------------------------------------------------------------------ */

  private drawFallingStars(ctx: CanvasRenderingContext2D, scene: SceneColors) {
    const now = this.time;
    let write = 0;
    for (let i = 0; i < this.fallingStars.length; i++) {
      const s = this.fallingStars[i];
      const age = now - s.start;
      if (age > s.dur + 0.05) continue;
      this.fallingStars[write++] = s;
      if (age < 0) continue;
      const t = clamp(age / (s.dur * 0.68), 0, 1);
      const e = t * t * (3 - 2 * t);
      // quadratic bezier
      const pos = (tt: number) => {
        const u = 1 - tt;
        return {
          x: u * u * s.x0 + 2 * u * tt * s.cx + tt * tt * s.x1,
          y: u * u * s.y0 + 2 * u * tt * s.cy + tt * tt * s.y1,
        };
      };
      if (t < 1) {
        ctx.save();
        ctx.globalCompositeOperation = this.theme === 'night' ? 'lighter' : 'source-over';
        const steps = 18;
        for (let k = 0; k < steps; k++) {
          const tt = e - (k / steps) * 0.22;
          if (tt < 0) continue;
          const p = pos(tt);
          const alpha = (1 - k / steps) * 0.8;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = k < 3 ? scene.foundStar : scene.foundLine;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.4, 2.7 - k * 0.13), 0, Math.PI * 2);
          ctx.fill();
        }
        const head = pos(e);
        ctx.globalAlpha = 1;
        const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
        g.addColorStop(0, this.theme === 'night' ? 'rgba(255, 250, 236, 0.98)' : 'rgba(165, 74, 43, 0.95)');
        g.addColorStop(0.35, scene.foundGlow);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (!s.landed) {
        s.landed = true;
        this.ripple(s.x1, s.y1, { count: 3, maxR: clamp(Math.min(this.W, this.H) * 0.16, 90, 190), warm: true, strong: false, dur: 1.8 });
        this.pulses.push({ x: s.x1, y: s.y1, start: this.time, dur: 1.5, radius: 150, strength: 0.45 });
      }
    }
    this.fallingStars.length = write;
    ctx.globalAlpha = 1;
  }

}
