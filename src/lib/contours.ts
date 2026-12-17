export type Pt = [number, number];

export interface Polyline {
  points: Pt[];
  closed: boolean;
}

type EdgeName = 'T' | 'R' | 'B' | 'L';
type SegSpec = [EdgeName, EdgeName];

/**
 * Standard marching-squares case table.
 * Corner bit order: TL=8, TR=4, BR=2, BL=1.
 * Ambiguous cases (5, 10) resolve toward the centre value.
 */
const CASES: Record<number, SegSpec[]> = {
  0: [],
  1: [['L', 'B']],
  2: [['B', 'R']],
  3: [['L', 'R']],
  4: [['T', 'R']],
  5: [
    ['T', 'L'],
    ['B', 'R'],
  ],
  6: [['T', 'B']],
  7: [['T', 'L']],
  8: [['T', 'L']],
  9: [['T', 'B']],
  10: [
    ['T', 'R'],
    ['B', 'L'],
  ],
  11: [['T', 'R']],
  12: [['L', 'R']],
  13: [['B', 'R']],
  14: [['L', 'B']],
  15: [],
};

const CASES_CENTRE_HIGH: Record<number, SegSpec[]> = {
  ...CASES,
  5: [
    ['T', 'R'],
    ['B', 'L'],
  ],
  10: [
    ['T', 'L'],
    ['B', 'R'],
  ],
};

/**
 * Extract iso-contour polylines from a regular scalar field.
 * `originX/originY` are the top-left pixel position of cell (0,0); `cellW/cellH` its size.
 */
export function marchingSquares(
  field: Float32Array,
  cols: number,
  rows: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  level: number,
  minPoints = 4,
): Polyline[] {
  interface Edge {
    a: Pt;
    b: Pt;
    ak: string;
    bk: string;
  }
  const edges: Edge[] = [];
  const at = (cx: number, cy: number) => field[cy * cols + cx];

  const interp = (a: number, b: number) => {
    const d = b - a;
    if (Math.abs(d) < 1e-9) return 0.5;
    return Math.max(0, Math.min(1, (level - a) / d));
  };
  const point = (cx: number, cy: number, edge: EdgeName): Pt => {
    switch (edge) {
      case 'T':
        return [originX + (cx + interp(at(cx, cy), at(cx + 1, cy))) * cellW, originY + cy * cellH];
      case 'R':
        return [originX + (cx + 1) * cellW, originY + (cy + interp(at(cx + 1, cy), at(cx + 1, cy + 1))) * cellH];
      case 'B':
        return [originX + (cx + interp(at(cx, cy + 1), at(cx + 1, cy + 1))) * cellW, originY + (cy + 1) * cellH];
      case 'L':
        return [originX + cx * cellW, originY + (cy + interp(at(cx, cy), at(cx, cy + 1))) * cellH];
    }
  };
  const key = (p: Pt) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;

  for (let cy = 0; cy < rows - 1; cy++) {
    for (let cx = 0; cx < cols - 1; cx++) {
      const tl = at(cx, cy);
      const tr = at(cx + 1, cy);
      const br = at(cx + 1, cy + 1);
      const bl = at(cx, cy + 1);
      let idx = 0;
      if (tl >= level) idx |= 8;
      if (tr >= level) idx |= 4;
      if (br >= level) idx |= 2;
      if (bl >= level) idx |= 1;
      if (idx === 0 || idx === 15) continue;
      let table = CASES;
      if (idx === 5 || idx === 10) {
        const centre = (tl + tr + br + bl) / 4;
        // CASES connects the high corners through the cell centre; the alternate
        // table isolates them (used when the centre samples below the contour).
        table = centre >= level ? CASES : CASES_CENTRE_HIGH;
      }
      for (const [ea, eb] of table[idx]) {
        const a = point(cx, cy, ea);
        const b = point(cx, cy, eb);
        const ak = key(a);
        const bk = key(b);
        if (ak === bk) continue;
        edges.push({ a, b, ak, bk });
      }
    }
  }

  if (edges.length === 0) return [];

  interface Vertex {
    pt: Pt;
    edges: number[];
  }
  const vertices = new Map<string, Vertex>();
  const touch = (k: string, p: Pt, edgeIndex: number) => {
    const v = vertices.get(k);
    if (v) v.edges.push(edgeIndex);
    else vertices.set(k, { pt: p, edges: [edgeIndex] });
  };
  edges.forEach((e, i) => {
    touch(e.ak, e.a, i);
    touch(e.bk, e.b, i);
  });

  const visited = new Uint8Array(edges.length);
  const lines: Polyline[] = [];

  const nextUnvisited = (vKey: string): { edge: number; otherKey: string; otherPt: Pt } | null => {
    const v = vertices.get(vKey);
    if (!v) return null;
    for (const ei of v.edges) {
      if (visited[ei]) continue;
      const e = edges[ei];
      if (e.ak === vKey) return { edge: ei, otherKey: e.bk, otherPt: e.b };
      return { edge: ei, otherKey: e.ak, otherPt: e.a };
    }
    return null;
  };

  for (let seed = 0; seed < edges.length; seed++) {
    if (visited[seed]) continue;
    visited[seed] = 1;
    const e0 = edges[seed];
    const fwd: Pt[] = [e0.a, e0.b];
    let curKey = e0.bk;
    let closed = false;

    // Walk forward.
    for (let guard = 0; guard < edges.length + 4; guard++) {
      if (curKey === e0.ak && fwd.length > 2) {
        closed = true;
        break;
      }
      const nx = nextUnvisited(curKey);
      if (!nx) break;
      visited[nx.edge] = 1;
      fwd.push(nx.otherPt);
      curKey = nx.otherKey;
    }

    // Walk backward from the start.
    if (!closed) {
      let backKey = e0.ak;
      const back: Pt[] = [];
      for (let guard = 0; guard < edges.length + 4; guard++) {
        const nx = nextUnvisited(backKey);
        if (!nx) break;
        if (nx.otherKey === e0.bk) {
          visited[nx.edge] = 1;
          closed = true;
          break;
        }
        visited[nx.edge] = 1;
        back.push(nx.otherPt);
        backKey = nx.otherKey;
      }
      back.reverse();
      fwd.unshift(...back);
    }

    // Closed loops: the last point duplicates the first.
    let pts = fwd;
    if (closed && pts.length > 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.02) pts = pts.slice(0, -1);
    }
    if (pts.length >= minPoints) lines.push({ points: pts, closed });
  }

  return lines;
}

/** Trace a polyline with smooth midpoint quadratic curves. */
export function traceSmooth(ctx: CanvasRenderingContext2D | Path2D, pts: Pt[], closed: boolean): void {
  const n = pts.length;
  if (n < 2) return;
  if (n === 2) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  if (closed) {
    const last = pts[n - 1];
    const first = pts[0];
    let mx = (last[0] + first[0]) / 2;
    let my = (last[1] + first[1]) / 2;
    ctx.moveTo(mx, my);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      mx = (p[0] + q[0]) / 2;
      my = (p[1] + q[1]) / 2;
      ctx.quadraticCurveTo(p[0], p[1], mx, my);
    }
    ctx.closePath();
    return;
  }
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n - 1; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
}

export function polylineLength(pts: Pt[], closed = false): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (closed && pts.length > 1) len += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return len;
}

/** Point along a polyline at fraction t (0..1) and its tangent angle. */
export function samplePolyline(pts: Pt[], t: number): { x: number; y: number; angle: number } {
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(d);
    total += d;
  }
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const f = lens[i] > 0 ? Math.min(1, target / lens[i]) : 0;
      const a = pts[i];
      const b = pts[i + 1];
      return {
        x: a[0] + (b[0] - a[0]) * f,
        y: a[1] + (b[1] - a[1]) * f,
        angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      };
    }
    target -= lens[i];
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1], angle: 0 };
}
