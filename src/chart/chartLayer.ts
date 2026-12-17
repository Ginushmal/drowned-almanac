import {
  ISLAND_NAMES,
  TOPONYMS,
  type Toponym,
} from '../content';
import { marchingSquares, traceSmooth, type Polyline } from '../lib/contours';
import { clamp, makeRng, hashString } from '../lib/rng';
import {
  LAND_LEVELS,
  SEA_LEVEL,
  SEA_LEVELS,
  buildField,
  createLayout,
  sampleField,
  type FieldData,
  type Layout,
} from './field';
import { paletteFor, type ChartPalette, type ThemeMode } from './palette';
import { resolveSites, type Site } from './sites';

export interface ContourSet {
  level: number;
  lines: Polyline[];
}

export interface ChartArtifacts {
  canvas: HTMLCanvasElement;
  scale: number;
  W: number;
  H: number;
  mode: ThemeMode;
  seed: string;
  seedNumber: number;
  layout: Layout;
  field: FieldData;
  seaContours: ContourSet[];
  landContours: ContourSet[];
  coast: Polyline[];
  sites: Site[];
}

/** The fonts bundled with the app; quoted for canvas font strings. */
export const FONT_SERIF = '"Fraunces Variable", "Fraunces", Georgia, serif';
export const FONT_SANS = '"Manrope Variable", "Manrope", system-ui, sans-serif';
export const FONT_MONO = '"JetBrains Mono", "Courier New", monospace';

function rgbWithAlpha(alpha: number, pal: ChartPalette): string {
  // used only for subtle dark halos around thin marks where a solid palette colour is not available
  return pal.mode === 'night' ? `rgba(4, 19, 22, ${alpha})` : `rgba(238, 226, 201, ${alpha})`;
}

/* ------------------------------------------------------------------ */
/*  Colour & texture                                                   */
/* ------------------------------------------------------------------ */

function fillBase(ctx: CanvasRenderingContext2D, W: number, H: number, pal: ChartPalette, seedN: number) {
  const rng = makeRng(String(seedN), 'base-wash');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, pal.chartBgA);
  g.addColorStop(0.55, pal.chartBgB);
  g.addColorStop(1, pal.mode === 'night' ? '#08272b' : '#eadbc0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Broad watercolour clouds.
  for (let i = 0; i < 16; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const r = (0.1 + rng() * 0.26) * Math.max(W, H);
    const rad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = i % 3 === 0 ? pal.washLand : i % 3 === 1 ? pal.washShallow : pal.washDeep;
    rad.addColorStop(0, col);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Soft light pooling near the main island.
  const glow = ctx.createRadialGradient(W * 0.56, H * 0.58, 0, W * 0.56, H * 0.58, Math.max(W, H) * 0.55);
  glow.addColorStop(0, pal.chartGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  if (pal.mode === 'proof') drawPaperPatina(ctx, W, H, pal, rng);
}

function drawPaperPatina(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: ChartPalette,
  rng: () => number,
) {
  // Rag-paper fibres.
  ctx.save();
  ctx.strokeStyle = pal.paperFiber;
  ctx.lineWidth = 0.7;
  for (let i = 0; i < Math.round((W * H) / 520); i++) {
    const x = rng() * W;
    const y = rng() * H;
    const len = 2 + rng() * 9;
    const a = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * 0.45);
    ctx.stroke();
  }
  ctx.restore();

  // Foxing blooms.
  for (let i = 0; i < 7; i++) {
    const edge = rng() < 0.7;
    const x = edge ? (rng() < 0.5 ? rng() * W * 0.22 : W - rng() * W * 0.22) : rng() * W;
    const y = edge ? (rng() < 0.5 ? rng() * H * 0.18 : H - rng() * H * 0.2) : rng() * H;
    const r = 24 + rng() * 70;
    const rad = ctx.createRadialGradient(x, y, 0, x, y, r);
    rad.addColorStop(0, pal.foxing);
    rad.addColorStop(0.6, pal.foxing.replace(/[\d.]+\)$/, '0.05)'));
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // A faint vertical fold, as if the chart were long folded in a pilot book.
  const foldX = W * 0.5;
  const foldGrad = ctx.createLinearGradient(foldX - 26, 0, foldX + 26, 0);
  foldGrad.addColorStop(0, 'rgba(94, 66, 35, 0)');
  foldGrad.addColorStop(0.46, 'rgba(94, 66, 35, 0.075)');
  foldGrad.addColorStop(0.52, 'rgba(255, 251, 238, 0.25)');
  foldGrad.addColorStop(0.6, 'rgba(94, 66, 35, 0.03)');
  foldGrad.addColorStop(1, 'rgba(94, 66, 35, 0)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(foldX - 26, 0, 52, H);

  // A horizontal press crease, subtler.
  const foldY = H * 0.5;
  const foldGradY = ctx.createLinearGradient(0, foldY - 18, 0, foldY + 18);
  foldGradY.addColorStop(0, 'rgba(94, 66, 35, 0)');
  foldGradY.addColorStop(0.48, 'rgba(94, 66, 35, 0.05)');
  foldGradY.addColorStop(0.54, 'rgba(255, 251, 238, 0.16)');
  foldGradY.addColorStop(1, 'rgba(94, 66, 35, 0)');
  ctx.fillStyle = foldGradY;
  ctx.fillRect(0, foldY - 18, W, 36);
}

/* ------------------------------------------------------------------ */
/*  Rhumb lines                                                        */
/* ------------------------------------------------------------------ */

function drawRhumbNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  W: number,
  H: number,
  pal: ChartPalette,
  skipRadius: number,
) {
  const diag = Math.hypot(W, H);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 - Math.PI / 2 - 0.1;
    const major = i % 4 === 0;
    const mid = i % 2 === 0;
    if (!major && !mid && i % 4 !== 1) continue;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * skipRadius, y + Math.sin(a) * skipRadius);
    ctx.lineTo(x + Math.cos(a) * diag, y + Math.sin(a) * diag);
    ctx.strokeStyle = major ? pal.rhumbMajor : pal.rhumb;
    ctx.lineWidth = major ? 0.85 : 0.5;
    ctx.globalAlpha = major ? 0.95 : 0.72;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRhumbLines(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  const { W, H, compass } = layout;
  ctx.save();
  drawRhumbNode(ctx, compass.x, compass.y, W, H, pal, compass.r * 0.92);
  if (!layout.mobile) {
    drawRhumbNode(ctx, W * 0.565, H * 0.43, W, H, pal, 10);
    drawRhumbNode(ctx, W * 0.905, H * 0.19, W, H, pal, 8);
    // little node stars
    for (const [nx, ny] of [
      [0.565, 0.43],
      [0.905, 0.19],
    ]) {
      drawTinyStar(ctx, nx * W, ny * H, 5.2, pal.rhumbMajor, pal.chartBgB);
    }
  } else {
    drawRhumbNode(ctx, W * 0.7, H * 0.43, W, H, pal, 7);
  }
  ctx.restore();
}

function drawTinyStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  fill?: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.34;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Wave hatching                                                      */
/* ------------------------------------------------------------------ */

function drawWaveHatch(ctx: CanvasRenderingContext2D, W: number, H: number, pal: ChartPalette, seedN: number) {
  const rng = makeRng(String(seedN), 'wave-hatch');
  ctx.save();
  ctx.strokeStyle = pal.waveHatch;
  ctx.fillStyle = pal.waveHatch;
  ctx.lineCap = 'round';
  const step = W < 700 ? 17 : 15.5;
  let row = 0;
  for (let y = 18; y < H - 6; y += step) {
    row++;
    let x = -40 + rng() * 46;
    while (x < W + 20) {
      const len = 11 + rng() * 23;
      const amp = 1.2 + rng() * 1.8;
      const kind = rng();
      if (kind < 0.72) {
        const lift = (rng() - 0.5) * 2.2;
        ctx.globalAlpha = 0.55 + rng() * 0.45;
        ctx.lineWidth = 0.55 + rng() * 0.3;
        ctx.beginPath();
        ctx.moveTo(x, y + lift);
        ctx.quadraticCurveTo(x + len * 0.3, y - amp + lift, x + len * 0.58, y + lift * 0.4);
        ctx.quadraticCurveTo(x + len * 0.8, y + amp * 0.8 + lift, x + len, y - amp * 0.2 + lift);
        ctx.stroke();
      } else if (kind < 0.88) {
        // a curling wavelet
        ctx.globalAlpha = 0.5 + rng() * 0.35;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.arc(x + 6, y, 3.6 + rng() * 2.2, Math.PI * 0.15, Math.PI * 1.45);
        ctx.stroke();
      } else {
        // a few engraved soundings dots
        ctx.globalAlpha = 0.42;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(x + k * 3.2, y + (rng() - 0.5) * 3, 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      x += len + 13 + rng() * 34;
    }
    if (row % 2 === 0) {
      // tiny gap; keeping the rows from feeling like a grid
      x = 0;
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Land, contours, stipple                                            */
/* ------------------------------------------------------------------ */

function pathFromPolylines(lines: Polyline[], onlyClosed = true): Path2D {
  const path = new Path2D();
  for (const ln of lines) {
    if (onlyClosed && !ln.closed) continue;
    traceSmooth(path, ln.points, ln.closed);
  }
  return path;
}

function drawLandMasses(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  field: FieldData,
  coast: Polyline[],
  landContours: ContourSet[],
  pal: ChartPalette,
  seedN: number,
) {
  const { W, H } = layout;
  const rng = makeRng(String(seedN), 'land');
  const landPath = pathFromPolylines(coast, true);
  if (coast.length === 0) return;

  // Soft watercolour bleed around the coast, slightly off-register in proof mode.
  ctx.save();
  if (pal.mode === 'proof') ctx.translate(2.2, 1.4);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const c of coast) {
    ctx.beginPath();
    traceSmooth(ctx, c.points, c.closed);
    ctx.strokeStyle = pal.washLand;
    ctx.lineWidth = 14;
    ctx.globalAlpha = 0.44;
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.6;
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.clip(landPath);
  ctx.fillStyle = pal.landBase;
  ctx.fillRect(0, 0, W, H);

  // warm and cool washes across the ground
  for (const isl of layout.islands) {
    const g = ctx.createRadialGradient(isl.cx, isl.cy - isl.ry * 0.25, 0, isl.cx, isl.cy, isl.rx * 1.15);
    g.addColorStop(0, pal.washLand);
    g.addColorStop(0.68, pal.landTint);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(isl.cx - isl.rx * 1.4, isl.cy - isl.ry * 1.6, isl.rx * 2.8, isl.ry * 3.2);
  }

  // Engraved horizontal earth hatching, broken at random, with slight hand wobble.
  ctx.strokeStyle = pal.landHatch;
  ctx.lineWidth = 0.55;
  ctx.lineCap = 'round';
  for (let y = 0; y < H; y += 4.6) {
    let x = rng() * W * 0.5;
    while (x < W) {
      const len = 18 + rng() * 70;
      ctx.globalAlpha = 0.45 + rng() * 0.55;
      ctx.beginPath();
      ctx.moveTo(x, y + (rng() - 0.5) * 0.8);
      ctx.lineTo(x + len, y + (rng() - 0.5) * 1.2);
      ctx.stroke();
      x += len + 4 + rng() * 26;
    }
  }
  ctx.globalAlpha = 1;

  // Stippled sand / meadow inside the land.
  ctx.fillStyle = pal.stipple;
  for (let i = 0; i < 1100; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const v = sampleField(field, x, y);
    if (v < SEA_LEVEL + 0.01) continue;
    const rad = 0.45 + rng() * 0.65;
    ctx.globalAlpha = 0.3 + rng() * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Land contours.
  for (const set of landContours) {
    const path = pathFromPolylines(set.lines, false);
    const t = (set.level - 0.705) / (0.98 - 0.705);
    ctx.strokeStyle = pal.inkSoft;
    ctx.globalAlpha = 0.62 - t * 0.16;
    ctx.lineWidth = 0.72 - t * 0.12;
    ctx.stroke(path);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // Coastal relief hachures: short ticks hugging the shore, drawn inside the land.
  ctx.save();
  ctx.clip(landPath);
  ctx.strokeStyle = pal.coast;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 0.55;
  ctx.lineCap = 'round';
  for (const loop of coast) {
    if (!loop.closed) continue;
    const pts = loop.points;
    const n = pts.length;
    // Polygon centroid (rough; islands are convex enough).
    let cx = 0;
    let cy = 0;
    for (const p of pts) {
      cx += p[0];
      cy += p[1];
    }
    cx /= n;
    cy /= n;
    for (let i = 0; i < n; i += 2) {
      const p = pts[i];
      const dx = p[0] - cx;
      const dy = p[1] - cy;
      const d = Math.hypot(dx, dy) || 1;
      for (let k = 0; k < 2; k++) {
        const off = 2.2 + k * 3.4 + rng() * 1.2;
        const len = 2.2 + rng() * 2.3 - k * 0.4;
        const sx = p[0] - (dx / d) * off;
        const sy = p[1] - (dy / d) * off;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - (dx / d) * len + (rng() - 0.5) * 1.4, sy - (dy / d) * len + (rng() - 0.5) * 1.4);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // A scattering of tiny engraved trees and hill tufts on the larger islands.
  ctx.save();
  ctx.clip(landPath);
  for (const isl of layout.islands) {
    if (isl.rx < 55) continue;
    const count = Math.round(clamp(isl.rx / 4.5, 10, 34));
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * 0.72;
      const x = isl.cx + Math.cos(a) * isl.rx * rad;
      const y = isl.cy + Math.sin(a) * isl.ry * rad;
      if (sampleField(field, x, y) < SEA_LEVEL + 0.055) continue;
      drawTreeGlyph(ctx, x, y, 3.4 + rng() * 2, pal.ink, 0.55 + rng() * 0.25);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawTreeGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 0.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y - h * 0.72, h * 0.42, 0, Math.PI * 2);
  ctx.globalAlpha = alpha * 0.5;
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.stroke();
  ctx.restore();
}

function drawSeaContours(
  ctx: CanvasRenderingContext2D,
  seaContours: ContourSet[],
  coast: Polyline[],
  pal: ChartPalette,
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Watercolour ribbons hugging the shallows.
  for (const set of seaContours) {
    if (set.level < 0.54) continue;
    const path = pathFromPolylines(set.lines, false);
    ctx.save();
    if (pal.mode === 'proof') ctx.translate(2.2, 1.4);
    const t = (set.level - 0.54) / (0.625 - 0.54);
    ctx.strokeStyle = pal.washShallow;
    ctx.globalAlpha = 0.34 + t * 0.34;
    ctx.lineWidth = 28 - t * 15;
    ctx.stroke(path);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const set of seaContours) {
    const path = pathFromPolylines(set.lines, false);
    let color = pal.contourDeep;
    let width = 0.55;
    let alpha = 0.66;
    if (set.level >= 0.6) {
      color = pal.contourShallow;
      width = 0.92;
      alpha = 0.92;
    } else if (set.level >= 0.505) {
      color = pal.contourMid;
      width = 0.75;
      alpha = 0.82;
    } else if (set.level >= 0.46) {
      color = pal.contourDeep;
      width = 0.68;
      alpha = 0.76;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.stroke(path);
  }

  // Heavy shoreline with a soft breath of light behind it.
  const coastPath = new Path2D();
  for (const c of coast) traceSmooth(coastPath, c.points, c.closed);
  ctx.strokeStyle = pal.coast;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.15;
  ctx.lineWidth = 7.5;
  ctx.stroke(coastPath);
  ctx.globalAlpha = 0.97;
  ctx.lineWidth = 2.05;
  ctx.stroke(coastPath);
  // an echoing hairline just offshore
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 0.65;
  ctx.setLineDash([1.2, 4.2]);
  ctx.stroke(coastPath);
  ctx.setLineDash([]);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawShallowStipple(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  field: FieldData,
  pal: ChartPalette,
  seedN: number,
) {
  const { W, H } = layout;
  const rng = makeRng(String(seedN), 'shoal-stipple');
  ctx.save();
  ctx.fillStyle = pal.stipple;
  const target = Math.round(clamp((W * H) / 620, 380, 1900));
  let placed = 0;
  let guard = 0;
  while (placed < target && guard < target * 14) {
    guard++;
    const x = rng() * W;
    const y = rng() * H;
    const v = sampleField(field, x, y);
    if (v < SEA_LEVEL - 0.05 || v >= SEA_LEVEL - 0.004) continue;
    const shallow = clamp((v - (SEA_LEVEL - 0.05)) / 0.046, 0, 1);
    ctx.globalAlpha = 0.24 + shallow * 0.55 + rng() * 0.12;
    const rad = 0.45 + rng() * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
    placed++;
  }
  // tiny offshore danger crosses in a few very shallow spots
  ctx.globalAlpha = 0.6;
  let crosses = 0;
  guard = 0;
  while (crosses < (layout.mobile ? 5 : 12) && guard < 6000) {
    guard++;
    const x = rng() * W;
    const y = rng() * H;
    const v = sampleField(field, x, y);
    if (v < SEA_LEVEL - 0.008 || v > SEA_LEVEL + 0.012) continue;
    ctx.strokeStyle = pal.stipple;
    ctx.lineWidth = 0.7;
    const s = 2.2 + rng() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s);
    ctx.lineTo(x + s, y + s);
    ctx.moveTo(x + s, y - s);
    ctx.lineTo(x - s, y + s);
    ctx.stroke();
    crosses++;
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Labels                                                             */
/* ------------------------------------------------------------------ */

interface LabelOpts {
  font: string;
  fill: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  rot?: number;
  halo?: string;
  haloWidth?: number;
  alpha?: number;
  spacing?: number;
}

export function drawChartLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: LabelOpts,
) {
  ctx.save();
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.font = opts.font;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'alphabetic';
  ctx.globalAlpha = opts.alpha ?? 1;
  if (opts.spacing !== undefined && 'letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${opts.spacing}px`;
  }
  if (opts.halo) {
    ctx.strokeStyle = opts.halo;
    ctx.lineWidth = opts.haloWidth ?? 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillStyle = opts.fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawToponyms(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  for (const t of TOPONYMS) {
    if (layout.mobile && !t.mobile) continue;
    drawToponym(ctx, layout, pal, t);
  }
}

function drawToponym(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette, t: Toponym) {
  const x = t.nx * layout.W;
  const y = t.ny * layout.H;
  const size = layout.mobile ? t.size * 0.74 : t.size;
  const upper = t.text === t.text.toUpperCase();
  const font = upper
    ? `600 ${size}px ${FONT_SERIF}`
    : `italic 400 ${size}px ${FONT_SERIF}`;
  ctx.save();
  ctx.font = font;
  const spacing = upper ? t.spacing : 0.4;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
  }
  const width = ctx.measureText(t.text).width;
  ctx.restore();
  if (x + width / 2 > layout.W - 12 || x - width / 2 < 12) return;

  // small ornaments flanking the toponym
  if (upper) {
    ctx.save();
    ctx.strokeStyle = pal.inkFaint;
    ctx.lineWidth = 0.7;
    ctx.translate(x, y);
    ctx.rotate(t.rot);
    const half = width / 2 + 16;
    ctx.beginPath();
    ctx.moveTo(-half - 44, 0);
    ctx.lineTo(-half - 10, 0);
    ctx.moveTo(half + 10, 0);
    ctx.lineTo(half + 44, 0);
    ctx.stroke();
    ctx.restore();
  }

  drawChartLabel(ctx, t.text, x, y, {
    font,
    fill: pal.toponym,
    align: 'center',
    baseline: 'middle',
    rot: t.rot,
    halo: rgbWithAlpha(0.72, pal),
    haloWidth: 4,
    alpha: t.alpha,
    spacing,
  });
}

interface IslandLabelSpec {
  text: string;
  x: number;
  y: number;
  size: number;
  rot: number;
  skipOnMobile?: boolean;
}

function islandLabelSpecs(layout: Layout): IslandLabelSpec[] {
  const isl = layout.islands;
  return [
    { text: ISLAND_NAMES[0], x: isl[0].cx, y: isl[0].cy + isl[0].ry * 0.42 + 2, size: layout.mobile ? 11.5 : 14.5, rot: -0.035 },
    { text: ISLAND_NAMES[1], x: isl[1].cx, y: isl[1].cy + isl[1].ry * 0.46 + 1, size: layout.mobile ? 9.5 : 12, rot: 0.02 },
    { text: ISLAND_NAMES[2], x: isl[2].cx, y: isl[2].cy + isl[2].ry * 0.52 + 1, size: layout.mobile ? 8.5 : 11, rot: -0.04 },
    { text: ISLAND_NAMES[3], x: isl[3].cx, y: isl[3].cy + isl[3].ry + 10, size: layout.mobile ? 8 : 10, rot: 0, skipOnMobile: true },
  ];
}

function drawIslandNames(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  for (const l of islandLabelSpecs(layout)) {
    if (l.skipOnMobile && layout.mobile) continue;
    drawChartLabel(ctx, l.text, l.x, l.y, {
      font: `italic 500 ${l.size}px ${FONT_SERIF}`,
      fill: pal.siteLabel,
      align: 'center',
      baseline: 'middle',
      rot: l.rot,
      halo: pal.halo,
      haloWidth: 4,
      alpha: 0.94,
      spacing: 0.3,
    });
  }
}

function drawSoundings(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  field: FieldData,
  sites: Site[],
  pal: ChartPalette,
  seedN: number,
) {
  const { W, H, compass, lighthouse } = layout;
  const rng = makeRng(String(seedN), 'sounding-numbers');
  const target = layout.mobile ? 26 : 72;
  let placed = 0;
  let guard = 0;
  const numbers: { x: number; y: number; n: number; rot: number }[] = [];
  while (placed < target && guard < target * 35) {
    guard++;
    const x = 22 + rng() * (W - 44);
    const y = 22 + rng() * (H - 44);
    const v = sampleField(field, x, y);
    if (v > SEA_LEVEL - 0.018) continue;
    if (Math.hypot(x - compass.x, y - compass.y) < compass.r + 34) continue;
    if (Math.hypot(x - lighthouse.x, y - lighthouse.y) < 70) continue;
    let bad = false;
    for (const s of sites) if (Math.hypot(x - s.x, y - s.y) < 46) bad = true;
    for (const q of numbers) if (Math.hypot(x - q.x, y - q.y) < 34) bad = true;
    if (bad) continue;
    const ratio = clamp((SEA_LEVEL - v) / 0.34, 0, 1);
    const n = 4 + Math.round(Math.pow(ratio, 1.35) * 96);
    numbers.push({ x, y, n, rot: (rng() - 0.5) * 0.12 });
    placed++;
  }
  for (const q of numbers) {
    const roman = String(q.n);
    drawChartLabel(ctx, roman, q.x, q.y, {
      font: `500 ${layout.mobile ? 7.5 : 8.6}px ${FONT_MONO}`,
      fill: pal.inkSoft,
      align: 'center',
      baseline: 'middle',
      rot: q.rot,
      halo: pal.halo,
      haloWidth: 2.5,
      alpha: 0.82,
    });
  }
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

function padBox(b: Box, px: number, py = px): Box {
  return { x0: b.x0 - px, y0: b.y0 - py, x1: b.x1 + px, y1: b.y1 + py };
}

function measureTextBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  spacing = 0,
): Box {
  ctx.save();
  ctx.font = font;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
  }
  const m = ctx.measureText(text);
  ctx.restore();
  const w = m.width;
  const asc = m.actualBoundingBoxAscent || 9;
  const desc = m.actualBoundingBoxDescent || 3;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  return { x0, x1: x0 + w, y0: y - asc, y1: y + desc };
}

interface SiteLabelPlacement {
  x: number;
  y: number;
  align: CanvasTextAlign;
  box: Box;
}

function planSiteLabels(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  sites: Site[],
): Map<number, SiteLabelPlacement> {
  const { W, H } = layout;
  const obstacles: Box[] = [];
  const font = `italic 500 12.5px ${FONT_SERIF}`;

  // Keep labels out of the masthead and footer HUD zones.
  obstacles.push({ x0: 0, y0: 0, x1: W * 0.43, y1: H * 0.365 });
  obstacles.push({ x0: 0, y0: H - 86, x1: W, y1: H });

  // Compass rose and its letters.
  const c = layout.compass;
  obstacles.push({ x0: c.x - c.r - 36, y0: c.y - c.r - 42, x1: c.x + c.r + 36, y1: c.y + c.r + 42 });
  // Lighthouse islet.
  const lh = layout.lighthouse;
  obstacles.push({ x0: lh.x - lh.isletRx * 1.3, y0: lh.lampY - 24, x1: lh.x + lh.isletRx * 1.3, y1: lh.y + lh.isletRx * 0.95 + 16 });
  // Island names already printed.
  for (const l of islandLabelSpecs(layout)) {
    if (l.skipOnMobile && layout.mobile) continue;
    const box = measureTextBox(ctx, l.text, `italic 500 ${l.size}px ${FONT_SERIF}`, l.x, l.y, 'center', 0.3);
    obstacles.push(padBox(box, 7));
  }
  // Large toponyms.
  for (const t of TOPONYMS) {
    if (layout.mobile && !t.mobile) continue;
    const size = layout.mobile ? t.size * 0.74 : t.size;
    const upper = t.text === t.text.toUpperCase();
    const f = upper ? `600 ${size}px ${FONT_SERIF}` : `italic 400 ${size}px ${FONT_SERIF}`;
    const box = measureTextBox(ctx, t.text, f, t.nx * W, t.ny * H, 'center', upper ? t.spacing : 0.4);
    obstacles.push(padBox(box, 20, 12));
  }
  // Other site markers (so a label never sits on top of a neighbour's dial).
  for (const s of sites) {
    obstacles.push({ x0: s.x - 25, y0: s.y - 25, x1: s.x + 25, y1: s.y + 25 });
  }

  const placements = new Map<number, SiteLabelPlacement>();
  const candidates: { dx: number; dy: number; align: CanvasTextAlign; bias: number }[] = [
    { dx: 25, dy: 0.5, align: 'left', bias: 0 },
    { dx: -25, dy: 0.5, align: 'right', bias: 4 },
    { dx: 0, dy: 40, align: 'center', bias: 9 },
    { dx: 0, dy: -37, align: 'center', bias: 11 },
    { dx: 19, dy: 33, align: 'left', bias: 14 },
    { dx: -19, dy: 33, align: 'right', bias: 16 },
    { dx: 19, dy: -31, align: 'left', bias: 18 },
    { dx: -19, dy: -31, align: 'right', bias: 20 },
    { dx: 26, dy: -17, align: 'left', bias: 22 },
    { dx: 26, dy: 18, align: 'left', bias: 24 },
    { dx: -26, dy: -17, align: 'right', bias: 26 },
    { dx: -26, dy: 18, align: 'right', bias: 28 },
  ];

  for (const site of sites) {
    if (site.secret) continue;
    let best: SiteLabelPlacement | null = null;
    let bestScore = Infinity;
    for (const cand of candidates) {
      const tx = site.x + cand.dx;
      const ty = site.y + cand.dy;
      const box = measureTextBox(ctx, site.def.title, font, tx, ty, cand.align);
      let score = cand.bias;
      for (const ob of obstacles) score += overlapArea(box, ob) * 14;
      const padX = 28;
      const padTop = 20;
      const padBottom = 78;
      if (box.x0 < padX) score += (padX - box.x0) * 400;
      if (box.x1 > W - padX) score += (box.x1 - (W - padX)) * 400;
      if (box.y0 < padTop) score += (padTop - box.y0) * 400;
      if (box.y1 > H - padBottom) score += (box.y1 - (H - padBottom)) * 400;
      if (score < bestScore) {
        bestScore = score;
        best = { x: tx, y: ty, align: cand.align, box };
      }
      // No overlap and inside the safe area: take the first clean slot.
      if (bestScore <= cand.bias) break;
    }
    // Only engrave a label when it can sit cleanly; a skipped label is better
    // than two names colliding on the plate. The star and finding card still carry it.
    if (best && bestScore <= 34) {
      placements.set(site.id, best);
      obstacles.push(padBox(best.box, 5));
    }
  }
  return placements;
}

function drawSiteMarks(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  sites: Site[],
  pal: ChartPalette,
) {
  const { W } = layout;
  const labelPlacements = layout.mobile ? new Map<number, SiteLabelPlacement>() : planSiteLabels(ctx, layout, sites);
  for (const site of sites) {
    const { x, y } = site;
    if (site.secret) {
      // The hidden bell is hinted by a tiny bell glyph at the heart of the main island.
      drawBellGlyph(ctx, x, y - 1, layout.mobile ? 9 : 11, pal.accent, pal.halo);
      continue;
    }
    const r = layout.mobile ? 11.5 : 15;
    ctx.save();
    ctx.translate(x, y);
    // dotted ring
    ctx.strokeStyle = pal.siteRing;
    ctx.lineWidth = 0.95;
    ctx.setLineDash([1.4, 3.2]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // cardinal ticks
    ctx.strokeStyle = pal.siteRing;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 2.5), Math.sin(a) * (r + 2.5));
      ctx.lineTo(Math.cos(a) * (r + 6.5), Math.sin(a) * (r + 6.5));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // tiny inner cross hair
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(3, 0);
    ctx.moveTo(0, -3);
    ctx.lineTo(0, 3);
    ctx.strokeStyle = pal.inkFaint;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // roman numeral
    drawChartLabel(ctx, site.def.roman, 0, 0.5, {
      font: `600 ${layout.mobile ? 7 : 8.2}px ${FONT_MONO}`,
      fill: pal.siteLabel,
      align: 'center',
      baseline: 'middle',
      halo: pal.halo,
      haloWidth: 2.6,
      alpha: 0.95,
    });
    ctx.restore();

    if (!layout.mobile) {
      const placed = labelPlacements.get(site.id);
      if (placed) {
        drawChartLabel(ctx, site.def.title, placed.x, placed.y, {
          font: `italic 500 12.5px ${FONT_SERIF}`,
          fill: pal.siteLabel,
          align: placed.align,
          baseline: 'middle',
          halo: pal.halo,
          haloWidth: 4,
          alpha: 0.92,
        });
      }
    } else if (W > 0) {
      // On narrow charts, just a short rule keeps the mark readable.
      ctx.save();
      ctx.strokeStyle = pal.inkFaint;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + r + 5);
      ctx.lineTo(x + 4, y + r + 5);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawBellGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  color: string,
  halo?: string,
) {
  ctx.save();
  ctx.translate(x, y);
  const path = new Path2D();
  path.moveTo(-s * 0.55, s * 0.55);
  path.quadraticCurveTo(-s * 0.36, s * 0.22, -s * 0.34, -s * 0.12);
  path.quadraticCurveTo(-s * 0.32, -s * 0.56, 0, -s * 0.6);
  path.quadraticCurveTo(s * 0.32, -s * 0.56, s * 0.34, -s * 0.12);
  path.quadraticCurveTo(s * 0.36, s * 0.22, s * 0.55, s * 0.55);
  path.closePath();
  if (halo) {
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.stroke(path);
  }
  ctx.fillStyle = color;
  ctx.fill(path);
  ctx.beginPath();
  ctx.arc(0, s * 0.7, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -s * 0.72, s * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Compass rose                                                       */
/* ------------------------------------------------------------------ */

function drawCompassRose(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  const { x: cx, y: cy, r } = layout.compass;
  const tilt = -0.1;
  ctx.save();
  ctx.translate(cx, cy);

  // Portolan watercolour disc under the rose.
  const disc = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.25);
  disc.addColorStop(0, pal.mode === 'night' ? 'rgba(12, 48, 51, 0.86)' : 'rgba(246, 238, 220, 0.8)');
  disc.addColorStop(0.72, pal.mode === 'night' ? 'rgba(7, 31, 34, 0.72)' : 'rgba(238, 225, 200, 0.6)');
  disc.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
  ctx.fill();

  // Graduated rings.
  ctx.strokeStyle = pal.inkSoft;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = pal.inkFaint;
  ctx.lineWidth = 0.65;
  for (const rr of [r * 0.94, r * 0.74, r * 0.48]) {
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Degree ticks.
  for (let deg = 0; deg < 360; deg += 5) {
    const a = (deg / 180) * Math.PI - Math.PI / 2 + tilt;
    const major = deg % 45 === 0;
    const mid = deg % 15 === 0;
    const r1 = r;
    const r2 = r - (major ? r * 0.095 : mid ? r * 0.065 : r * 0.035);
    ctx.strokeStyle = major ? pal.ink : pal.inkSoft;
    ctx.lineWidth = major ? 1.1 : 0.55;
    ctx.globalAlpha = major ? 0.9 : 0.62;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Hidden acrostic around the top of the rim: O R P H E L I N E.
  const secret = 'ORPHELINE';
  ctx.save();
  ctx.font = `600 ${clamp(r * 0.068, 6.2, 8.4)}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.inkSoft;
  for (let i = 0; i < secret.length; i++) {
    const frac = i / (secret.length - 1);
    const angle = (-152 + frac * 124) * (Math.PI / 180) - Math.PI / 2;
    const rr = r + clamp(r * 0.165, 12, 21);
    const lx = Math.cos(angle) * rr;
    const ly = Math.sin(angle) * rr;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(secret[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();

  // Radial construction hairlines.
  ctx.strokeStyle = pal.inkFaint;
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + tilt;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
    ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
    ctx.stroke();
  }

  // The star itself: 32 rays, built from the outside in.
  const rays: { angle: number; length: number; halfWidth: number; kind: 'cardinal' | 'inter' | 'minor'; index: number }[] = [];
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2 + tilt;
    const mod = i % 4;
    if (mod === 0) {
      const cardinal = i % 8 === 0;
      rays.push({
        angle,
        length: cardinal ? r * 0.86 : r * 0.76,
        halfWidth: cardinal ? r * 0.105 : r * 0.09,
        kind: cardinal ? 'cardinal' : 'inter',
        index: i,
      });
    } else if (i % 2 === 0) {
      rays.push({ angle, length: r * 0.55, halfWidth: r * 0.07, kind: 'minor', index: i });
    } else {
      rays.push({ angle, length: r * 0.34, halfWidth: r * 0.045, kind: 'minor', index: i });
    }
  }

  // Draw all rays with faceted halves.
  for (const ray of rays) {
    ctx.save();
    ctx.rotate(ray.angle);
    // +x is the ray's tip.
    const tip = ray.length;
    const neck = ray.halfWidth * 1.15;
    const base = ray.halfWidth;
    // upper facet (left / clockwise side)
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(neck, -base);
    ctx.lineTo(tip, 0);
    ctx.closePath();
    let dark = pal.compassDark;
    let light = pal.compassLight;
    if (ray.kind === 'minor') {
      dark = pal.mode === 'night' ? 'rgba(10, 46, 47, 0.86)' : 'rgba(74, 58, 42, 0.82)';
      light = pal.mode === 'night' ? 'rgba(210, 226, 205, 0.86)' : 'rgba(247, 238, 219, 0.9)';
    }
    // Facet A
    ctx.fillStyle = ray.kind === 'cardinal' && ray.index === 0 ? pal.compassGold : dark;
    ctx.fill();
    ctx.strokeStyle = pal.inkSoft;
    ctx.lineWidth = 0.65;
    ctx.stroke();
    // Facet B
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(neck, base);
    ctx.lineTo(tip, 0);
    ctx.closePath();
    ctx.fillStyle = ray.kind === 'cardinal' && ray.index === 0 ? pal.compassLight : light;
    ctx.fill();
    ctx.stroke();
    // centre crease
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(tip, 0);
    ctx.strokeStyle = ray.kind === 'minor' ? pal.inkFaint : pal.inkSoft;
    ctx.lineWidth = 0.55;
    ctx.stroke();
    ctx.restore();
  }

  // Central boss.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.075, 0, Math.PI * 2);
  ctx.fillStyle = pal.compassGold;
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.028, 0, Math.PI * 2);
  ctx.fillStyle = pal.compassDark;
  ctx.fill();

  // Cardinal letters, rotated with the rose.
  const cardinals: [string, number, boolean][] = [
    ['N', 0, true],
    ['E', 90, false],
    ['S', 180, false],
    ['W', 270, false],
  ];
  for (const [letter, deg, special] of cardinals) {
    const a = (deg / 180) * Math.PI - Math.PI / 2 + tilt;
    const rr = r * 1.02 + clamp(r * 0.085, 7, 11);
    ctx.save();
    ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr);
    ctx.rotate(a + Math.PI / 2);
    ctx.font = `${special ? '600' : '500'} ${clamp(r * 0.13, 11, 16)}px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = special ? pal.compassGold : pal.ink;
    ctx.fillText(letter, 0, 0);
    ctx.restore();
  }

  // Fleur-de-lis at North.
  ctx.save();
  ctx.rotate(tilt);
  ctx.translate(0, -r * 0.92);
  ctx.fillStyle = pal.compassGold;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.075);
  ctx.quadraticCurveTo(r * 0.04, -r * 0.02, 0, r * 0.025);
  ctx.quadraticCurveTo(-r * 0.04, -r * 0.02, 0, -r * 0.075);
  ctx.fill();
  ctx.restore();

  // Intercardinal labels (subtle).
  if (r > 80) {
    const labels = ['NE', 'SE', 'SW', 'NW'];
    for (let i = 0; i < 4; i++) {
      const a = ((45 + i * 90) / 180) * Math.PI - Math.PI / 2 + tilt;
      ctx.save();
      ctx.translate(Math.cos(a) * r * 0.63, Math.sin(a) * r * 0.63);
      ctx.rotate(a + Math.PI / 2);
      ctx.font = `600 ${clamp(r * 0.062, 6, 8)}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.inkFaint;
      ctx.fillText(labels[i], 0, 0);
      ctx.restore();
    }
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Lighthouse islet                                                   */
/* ------------------------------------------------------------------ */

function drawLighthouse(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  const lh = layout.lighthouse;
  const x = lh.x;
  const cy = lh.y;
  const h = lh.towerHeight;
  const lampX = lh.lampX;
  const lampY = lh.lampY;
  const baseY = cy + h * 0.22;
  const topY = lampY + h * 0.18;
  const bodyH = baseY - topY;
  const topW = h * 0.24;
  const botW = h * 0.4;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // engraved rays of light around the lantern (static copperplate sunburst)
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.75;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.08;
    const inner = h * 0.28;
    const outer = h * (i % 2 === 0 ? 0.62 : 0.46);
    ctx.beginPath();
    ctx.moveTo(lampX + Math.cos(a) * inner, lampY + Math.sin(a) * inner);
    ctx.lineTo(lampX + Math.cos(a) * outer, lampY + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // small keeper's cottage at the foot of the tower
  ctx.fillStyle = pal.compassLight;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.1;
  const hx = x + h * 0.26;
  const hy = baseY - h * 0.02;
  ctx.beginPath();
  ctx.rect(hx - h * 0.13, hy - h * 0.19, h * 0.26, h * 0.19);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx - h * 0.17, hy - h * 0.19);
  ctx.lineTo(hx, hy - h * 0.32);
  ctx.lineTo(hx + h * 0.17, hy - h * 0.19);
  ctx.closePath();
  ctx.fillStyle = pal.accent;
  ctx.fill();
  ctx.stroke();
  // warm window
  ctx.fillStyle = pal.accentBright;
  ctx.fillRect(hx - h * 0.035, hy - h * 0.13, h * 0.07, h * 0.07);
  ctx.strokeRect(hx - h * 0.035, hy - h * 0.13, h * 0.07, h * 0.07);

  // Tower silhouette clip for stripes.
  const tower = new Path2D();
  tower.moveTo(x - botW / 2, baseY);
  tower.lineTo(x - topW / 2, topY);
  tower.lineTo(x + topW / 2, topY);
  tower.lineTo(x + botW / 2, baseY);
  tower.closePath();
  ctx.save();
  ctx.fillStyle = pal.compassLight;
  ctx.fill(tower);
  ctx.clip(tower);
  // three warm bands
  for (let i = 0; i < 3; i++) {
    const y0 = baseY - bodyH * (0.2 + i * 0.27);
    const y1 = y0 - bodyH * 0.14;
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(x - botW, y0);
    ctx.lineTo(x + botW, y0);
    ctx.lineTo(x + botW, y1);
    ctx.lineTo(x - botW, y1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // vertical engraving hatching on the shadowed (right) side
  ctx.strokeStyle = pal.ink;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 0.55;
  for (let dx = 1; dx < botW * 0.62; dx += 2.2) {
    ctx.beginPath();
    ctx.moveTo(x + dx, topY - 2);
    ctx.lineTo(x + dx * 1.08, baseY + 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Outline + small door + slit windows
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.25;
  ctx.stroke(tower);
  ctx.fillStyle = pal.compassDark;
  // door
  ctx.beginPath();
  ctx.moveTo(x - h * 0.055, baseY);
  ctx.lineTo(x - h * 0.055, baseY - h * 0.12);
  ctx.quadraticCurveTo(x, baseY - h * 0.2, x + h * 0.055, baseY - h * 0.12);
  ctx.lineTo(x + h * 0.055, baseY);
  ctx.closePath();
  ctx.fill();
  // little windows
  for (let i = 0; i < 2; i++) {
    const wy = topY + bodyH * (0.28 + i * 0.3);
    ctx.fillStyle = pal.accentBright;
    ctx.fillRect(x - h * 0.032, wy, h * 0.064, h * 0.085);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - h * 0.032, wy, h * 0.064, h * 0.085);
  }

  // Gallery deck + railing.
  const deckW = topW * 1.75;
  ctx.fillStyle = pal.compassDark;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.rect(x - deckW / 2, topY - h * 0.045, deckW, h * 0.065);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 0.7;
  for (let i = -3; i <= 3; i++) {
    const px = x + (i / 3) * (deckW / 2 - 1.5);
    ctx.beginPath();
    ctx.moveTo(px, topY - h * 0.045);
    ctx.lineTo(px, topY - h * 0.115);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - deckW / 2, topY - h * 0.115);
  ctx.lineTo(x + deckW / 2, topY - h * 0.115);
  ctx.stroke();

  // Lantern room: warm glass panes.
  const lrW = topW * 1.05;
  const lrH = h * 0.18;
  const lrTop = lampY - lrH / 2;
  const glass = ctx.createLinearGradient(0, lrTop, 0, lrTop + lrH);
  glass.addColorStop(0, pal.accentBright);
  glass.addColorStop(0.55, pal.accent);
  glass.addColorStop(1, pal.accentBright);
  ctx.fillStyle = glass;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1.1;
  roundRectPath(ctx, lampX - lrW / 2, lrTop, lrW, lrH, 2.2);
  ctx.fill();
  ctx.stroke();
  // mullions
  ctx.lineWidth = 0.8;
  for (const dx of [-lrW / 6, lrW / 6]) {
    ctx.beginPath();
    ctx.moveTo(lampX + dx, lrTop);
    ctx.lineTo(lampX + dx, lrTop + lrH);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(lampX - lrW / 2, lampY);
  ctx.lineTo(lampX + lrW / 2, lampY);
  ctx.stroke();

  // Dome roof, finial and weather vane.
  const roofBase = lrTop;
  ctx.fillStyle = pal.compassDark;
  ctx.beginPath();
  ctx.moveTo(lampX - lrW * 0.62, roofBase);
  ctx.quadraticCurveTo(lampX - lrW * 0.3, roofBase - h * 0.16, lampX, roofBase - h * 0.18);
  ctx.quadraticCurveTo(lampX + lrW * 0.3, roofBase - h * 0.16, lampX + lrW * 0.62, roofBase);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lampX, roofBase - h * 0.17);
  ctx.lineTo(lampX, roofBase - h * 0.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(lampX, roofBase - h * 0.22, h * 0.026, 0, Math.PI * 2);
  ctx.fillStyle = pal.accent;
  ctx.fill();
  ctx.stroke();
  // little weather-vane arrow
  ctx.beginPath();
  ctx.moveTo(lampX - h * 0.07, roofBase - h * 0.275);
  ctx.lineTo(lampX + h * 0.07, roofBase - h * 0.275);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Foam arcs around the islet.
  ctx.strokeStyle = pal.contourShallow;
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = 0.7;
  const isl = layout.islands[3] ?? layout.islands[layout.islands.length - 1];
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(isl.cx, isl.cy + 2, isl.rx * (1.15 + i * 0.2), isl.ry * (1.12 + i * 0.18), -0.08 + i * 0.12, Math.PI * 0.1, Math.PI * 0.95);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  function roundRectPath(c: CanvasRenderingContext2D, rx: number, ry: number, rw: number, rh: number, rr: number) {
    c.beginPath();
    c.moveTo(rx + rr, ry);
    c.arcTo(rx + rw, ry, rx + rw, ry + rh, rr);
    c.arcTo(rx + rw, ry + rh, rx, ry + rh, rr);
    c.arcTo(rx, ry + rh, rx, ry, rr);
    c.arcTo(rx, ry, rx + rw, ry, rr);
    c.closePath();
  }
}

/* ------------------------------------------------------------------ */
/*  Small decorative flourishes inside the plate                       */
/* ------------------------------------------------------------------ */

function drawEngravedBoat(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  if (layout.mobile) return;
  const x = layout.W * 0.365;
  const y = layout.H * 0.855;
  const s = 0.92;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.07);
  ctx.scale(s, s);
  ctx.strokeStyle = pal.inkSoft;
  ctx.fillStyle = pal.inkSoft;
  ctx.lineWidth = 0.85;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // hull
  ctx.beginPath();
  ctx.moveTo(-32, 0);
  ctx.quadraticCurveTo(-8, 9, 30, 2);
  ctx.lineTo(23, -3);
  ctx.lineTo(-25, -3);
  ctx.closePath();
  ctx.globalAlpha = 0.72;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();
  // masts + sails
  for (const [mx, h, sail] of [
    [-10, 36, 16],
    [8, 28, 13],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(mx, -3);
    ctx.lineTo(mx, -h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx + 1, -h + 4);
    ctx.quadraticCurveTo(mx + sail * 0.9, -h * 0.58, mx + 2, -h * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 1, -h + 7);
    ctx.quadraticCurveTo(mx - sail * 0.62, -h * 0.58, mx - 1, -h * 0.3);
    ctx.stroke();
  }
  // pennant
  ctx.beginPath();
  ctx.moveTo(-10, -36);
  ctx.lineTo(-3, -33);
  ctx.lineTo(-10, -30);
  ctx.stroke();
  // wake curls
  ctx.strokeStyle = pal.waveHatch;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-38 - i * 9, 6 + i * 4);
    ctx.quadraticCurveTo(-52 - i * 9, 8 + i * 4, -66 - i * 9, 5 + i * 4);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawLeapingFish(ctx: CanvasRenderingContext2D, layout: Layout, pal: ChartPalette) {
  if (layout.mobile) return;
  const x = layout.W * 0.93;
  const y = layout.H * 0.115;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = pal.inkSoft;
  ctx.fillStyle = pal.inkFaint;
  ctx.lineWidth = 0.85;
  ctx.lineJoin = 'round';
  // an arc of water
  ctx.beginPath();
  ctx.arc(-18, 24, 24, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  // leaping fish
  ctx.save();
  ctx.rotate(-0.72);
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.quadraticCurveTo(-4, -8, 12, -1);
  ctx.quadraticCurveTo(2, 6, -16, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(11, -1);
  ctx.lineTo(21, -7);
  ctx.lineTo(18, 1);
  ctx.lineTo(22, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-9, -2, 0.9, 0, Math.PI * 2);
  ctx.fillStyle = pal.ink;
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Assembly                                                           */
/* ------------------------------------------------------------------ */

export function buildChartLayer(
  W: number,
  H: number,
  seed: string,
  mode: ThemeMode,
  scale = 1,
  opts: { toponyms?: boolean } = {},
): ChartArtifacts {
  const pal = paletteFor(mode);
  const seedNumber = hashString(seed);
  const layout = createLayout(W, H);
  const field = buildField(layout, seedNumber);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(W * scale));
  canvas.height = Math.max(2, Math.round(H * scale));
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const ms = (level: number, minPts: number) =>
    marchingSquares(field.data, field.cols, field.rows, field.originX, field.originY, field.cell, field.cell, level, minPts);

  const seaContours: ContourSet[] = SEA_LEVELS.map((level) => ({ level, lines: ms(level, 8) }));
  const landContours: ContourSet[] = LAND_LEVELS.map((level) => ({ level, lines: ms(level, 7) }));
  const coast = ms(SEA_LEVEL, 8);
  const sites = resolveSites(seed, layout);

  // 1. Base + washes
  fillBase(ctx, W, H, pal, seedNumber);
  // 2. Portolan web
  drawRhumbLines(ctx, layout, pal);
  // 3. Engraved sea waves
  drawWaveHatch(ctx, W, H, pal, seedNumber);
  // 4. Bathymetric wash ribbons (under land so the coast cuts them cleanly)
  ctx.save();
  for (const set of seaContours) {
    if (set.level < 0.54) continue;
    const path = pathFromPolylines(set.lines, false);
    ctx.strokeStyle = pal.washShallow;
    ctx.globalAlpha = 0.3 + ((set.level - 0.54) / 0.085) * 0.28;
    ctx.lineWidth = 30 - ((set.level - 0.54) / 0.085) * 16;
    ctx.stroke(path);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // 5. Land masses, hatching, land contours
  drawLandMasses(ctx, layout, field, coast, landContours, pal, seedNumber);
  // 6. Sea contours + shoreline
  drawSeaContours(ctx, seaContours, coast, pal);
  // 7. Shallows stipple
  drawShallowStipple(ctx, layout, field, pal, seedNumber);
  // 8. Toponyms, island names, soundings
  if (opts.toponyms !== false) drawToponyms(ctx, layout, pal);
  drawIslandNames(ctx, layout, pal);
  drawSoundings(ctx, layout, field, sites, pal, seedNumber);
  // 9. Compass rose & lighthouse
  drawCompassRose(ctx, layout, pal);
  drawLighthouse(ctx, layout, pal);
  // 10. Decorative life
  drawEngravedBoat(ctx, layout, pal);
  drawLeapingFish(ctx, layout, pal);
  // 11. Sounding stations
  drawSiteMarks(ctx, layout, sites, pal);
  // 12. Paper vignette / ink pooling at the edges
  if (mode === 'proof') {
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.36, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, pal.vignette);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  return {
    canvas,
    scale,
    W,
    H,
    mode,
    seed,
    seedNumber,
    layout,
    field,
    seaContours,
    landContours,
    coast,
    sites,
  };
}
