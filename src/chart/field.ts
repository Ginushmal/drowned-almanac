import { fbm2D } from '../lib/noise';
import { clamp } from '../lib/rng';

export const ANCHORS = {
  lighthouse: { nx: 0.72, ny: 0.325 },
  main: { nx: 0.585, ny: 0.6 },
  second: { nx: 0.335, ny: 0.49 },
  third: { nx: 0.862, ny: 0.555 },
  compass: { nx: 0.215, ny: 0.715 },
} as const;

export interface IslandSpec {
  name: string;
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  rx: number;
  ry: number;
  rot: number;
  amp: number;
}

export interface Layout {
  W: number;
  H: number;
  mobile: boolean;
  lighthouse: { x: number; y: number; lampX: number; lampY: number; isletRx: number; towerHeight: number };
  compass: { x: number; y: number; r: number };
  islands: IslandSpec[];
  safeTop: number;
}

export function createLayout(W: number, H: number): Layout {
  const mobile = W < 720;
  const min = Math.min(W, H);
  const lighthouse = mobile
    ? { nx: 0.77, ny: 0.31, isletRx: clamp(min * 0.135, 46, 64), towerHeight: 34 }
    : { nx: ANCHORS.lighthouse.nx, ny: ANCHORS.lighthouse.ny, isletRx: clamp(min * 0.06, 48, 66), towerHeight: 46 };

  const towerHeight = lighthouse.towerHeight;
  const lhCx = W * lighthouse.nx;
  const lhCy = H * lighthouse.ny;

  const compass = mobile
    ? { x: W * 0.235, y: H * 0.72, r: clamp(min * 0.135, 42, 58) }
    : { x: W * ANCHORS.compass.nx, y: H * ANCHORS.compass.ny, r: clamp(min * 0.148, 90, 136) };

  const islands: IslandSpec[] = mobile
    ? [
        { name: 'The Isle of Unsaid Things', nx: 0.56, ny: 0.6, cx: W * 0.56, cy: H * 0.6, rx: W * 0.31, ry: H * 0.068, rot: -0.1, amp: 0.47, },
        { name: 'Last Warmth', nx: 0.26, ny: 0.465, cx: W * 0.26, cy: H * 0.465, rx: W * 0.22, ry: H * 0.04, rot: 0.3, amp: 0.42 },
        { name: 'The Hush', nx: 0.875, ny: 0.555, cx: W * 0.875, cy: H * 0.555, rx: W * 0.15, ry: H * 0.038, rot: -0.35, amp: 0.4 },
        {
          name: 'Lantern Rock',
          nx: lighthouse.nx,
          ny: lighthouse.ny,
          cx: lhCx,
          cy: lhCy,
          rx: lighthouse.isletRx,
          ry: lighthouse.isletRx * 0.66,
          rot: 0,
          amp: 0.47,
        },
      ]
    : [
        { name: 'The Isle of Unsaid Things', nx: ANCHORS.main.nx, ny: ANCHORS.main.ny, cx: W * ANCHORS.main.nx, cy: H * ANCHORS.main.ny, rx: W * 0.125, ry: H * 0.09, rot: -0.14, amp: 0.47 },
        { name: 'Last Warmth', nx: ANCHORS.second.nx, ny: ANCHORS.second.ny, cx: W * ANCHORS.second.nx, cy: H * ANCHORS.second.ny, rx: W * 0.095, ry: H * 0.058, rot: 0.3, amp: 0.42 },
        { name: 'The Hush', nx: ANCHORS.third.nx, ny: ANCHORS.third.ny, cx: W * ANCHORS.third.nx, cy: H * ANCHORS.third.ny, rx: W * 0.056, ry: H * 0.066, rot: -0.45, amp: 0.4 },
        {
          name: 'Lantern Rock',
          nx: lighthouse.nx,
          ny: lighthouse.ny,
          cx: lhCx,
          cy: lhCy,
          rx: lighthouse.isletRx,
          ry: lighthouse.isletRx * 0.76,
          rot: 0,
          amp: 0.47,
        },
      ];

  return {
    W,
    H,
    mobile,
    lighthouse: {
      x: lhCx,
      y: lhCy,
      lampX: lhCx,
      lampY: lhCy - towerHeight * 0.82,
      isletRx: lighthouse.isletRx,
      towerHeight,
    },
    compass,
    islands,
    safeTop: mobile ? H * 0.33 : H * 0.35,
  };
}

export interface FieldData {
  cols: number;
  rows: number;
  cell: number;
  originX: number;
  originY: number;
  data: Float32Array;
  /** Pixel positions of the grid origin (0,0). */
  width: number;
  height: number;
}

export const SEA_LEVEL = 0.652;
export const SEA_LEVELS = [0.28, 0.325, 0.37, 0.415, 0.46, 0.505, 0.55, 0.59, 0.625];
export const LAND_LEVELS = [0.705, 0.765, 0.83, 0.9, 0.98];

export function buildField(layout: Layout, seed: number): FieldData {
  const { W, H, islands } = layout;
  const cell = clamp(Math.min(W, H * 1.2) / 82, 7, 11);
  const cols = Math.ceil(W / cell) + 2;
  const rows = Math.ceil(H / cell) + 2;
  const data = new Float32Array(cols * rows);
  const aspect = W / H;
  const ox = seed % 97;
  const oy = (seed >>> 3) % 89;

  for (let gy = 0; gy < rows; gy++) {
    const y = gy * cell;
    const v = y / H;
    for (let gx = 0; gx < cols; gx++) {
      const x = gx * cell;
      const u = x / W;
      const n1 = fbm2D(u * 3.1 * aspect + ox, v * 3.1 + oy, seed, 4);
      const n2 = fbm2D(u * 7.7 * aspect + 4.2 + ox, v * 7.7 - 1.7 + oy, seed + 71, 3);
      let val = 0.47 + 0.145 * (n1 - 0.5) * 2 + 0.04 * (n2 - 0.5) * 2;
      for (const isl of islands) {
        const dx = x - isl.cx;
        const dy = y - isl.cy;
        const c = Math.cos(isl.rot);
        const s = Math.sin(isl.rot);
        const lx = dx * c + dy * s;
        const ly = -dx * s + dy * c;
        const q = Math.sqrt((lx / isl.rx) ** 2 + (ly / isl.ry) ** 2);
        const bump = isl.amp * Math.exp(-Math.pow(q * 1.16, 2.15)) * (0.9 + 0.22 * (n2 - 0.5) * 2);
        val += bump;
      }
      data[gy * cols + gx] = val;
    }
  }

  return { cols, rows, cell, originX: 0, originY: 0, data, width: W, height: H };
}

/** Bilinear sample of the scalar field at pixel coordinates. */
export function sampleField(field: FieldData, x: number, y: number): number {
  const fx = clamp((x - field.originX) / field.cell, 0, field.cols - 1.001);
  const fy = clamp((y - field.originY) / field.cell, 0, field.rows - 1.001);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const i = y0 * field.cols + x0;
  const a = field.data[i];
  const b = field.data[i + 1];
  const c = field.data[i + field.cols];
  const d = field.data[i + field.cols + 1];
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/** Pretty coordinates for the HUD, derived from normalized chart position. */
export function formatCoordinate(nx: number, ny: number): string {
  const latTotal = clamp((1 - ny) * 64 + 6, 0, 89.99);
  const lonTotal = clamp(nx * 70 + 2, 0, 179.99);
  const latD = Math.floor(latTotal);
  const latM = Math.floor((latTotal - latD) * 60);
  const lonD = Math.floor(lonTotal);
  const lonM = Math.floor((lonTotal - lonD) * 60);
  const ns = ny < 0.5 ? 'N' : 'S';
  const ew = nx < 0.54 ? 'W' : 'E';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(latD)}°${pad(latM)}′ ${ns} · ${pad(lonD)}°${pad(lonM)}′ ${ew}`;
}
