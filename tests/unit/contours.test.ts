import { describe, expect, it } from 'vitest';
import {
  marchingSquares,
  polylineLength,
  samplePolyline,
  traceSmooth,
  type Pt,
} from '../../src/lib/contours';

function circleField(cols: number, rows: number, cx: number, cy: number, radius: number) {
  const field = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = Math.hypot(x - cx, y - cy);
      field[y * cols + x] = 1 - d / radius;
    }
  }
  return field;
}

describe('marching squares', () => {
  it('returns no contours for a flat field', () => {
    const field = new Float32Array(20 * 20).fill(0.3);
    expect(marchingSquares(field, 20, 20, 0, 0, 1, 1, 0.5)).toEqual([]);
  });

  it('extracts one closed loop around a circular hill', () => {
    const cols = 61;
    const rows = 61;
    const field = circleField(cols, rows, 30, 30, 26);
    const lines = marchingSquares(field, cols, rows, 0, 0, 2, 2, 0.5, 8);
    expect(lines.length).toBe(1);
    const loop = lines[0];
    expect(loop.closed).toBe(true);
    expect(loop.points.length).toBeGreaterThan(30);
    for (const [x, y] of loop.points) {
      const d = Math.hypot(x - 60, y - 60);
      expect(d).toBeGreaterThan(24);
      expect(d).toBeLessThan(29.5);
    }
  });

  it('extracts nested contours at multiple levels', () => {
    const cols = 61;
    const rows = 61;
    const field = circleField(cols, rows, 30, 30, 26);
    const outer = marchingSquares(field, cols, rows, 0, 0, 2, 2, 0.25, 8);
    const inner = marchingSquares(field, cols, rows, 0, 0, 2, 2, 0.75, 8);
    expect(outer.length).toBe(1);
    expect(inner.length).toBe(1);
    expect(polylineLength(inner[0].points, inner[0].closed)).toBeLessThan(
      polylineLength(outer[0].points, outer[0].closed),
    );
  });

  it('handles two separate peaks and open edge contours', () => {
    const cols = 70;
    const rows = 40;
    const field = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const a = 1 - Math.hypot(x - 18, y - 20) / 11;
        const b = 1 - Math.hypot(x - 50, y - 20) / 11;
        field[y * cols + x] = Math.max(a, b);
      }
    }
    const loops = marchingSquares(field, cols, rows, 0, 0, 1, 1, 0.5, 6);
    expect(loops.length).toBe(2);
    expect(loops.every((l) => l.closed)).toBe(true);

    const ramp = new Float32Array(20 * 20);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) ramp[y * 20 + x] = x / 19;
    const open = marchingSquares(ramp, 20, 20, 0, 0, 1, 1, 0.5, 4);
    expect(open.length).toBe(1);
    expect(open[0].closed).toBe(false);
    expect(open[0].points.length).toBeGreaterThan(5);
  });
});

describe('polyline helpers', () => {
  it('measures, samples and traces polylines', () => {
    const pts: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(polylineLength(pts)).toBeCloseTo(20, 6);
    expect(polylineLength(pts, true)).toBeCloseTo(20 + Math.hypot(10, 10), 6);
    const mid = samplePolyline(pts, 0.5);
    expect(mid.x).toBeCloseTo(10, 6);
    expect(mid.y).toBeCloseTo(0, 6);
    expect(mid.angle).toBeCloseTo(0, 6);
    const last = samplePolyline(pts, 1);
    expect(last.x).toBeCloseTo(10, 6);
    expect(last.y).toBeCloseTo(10, 6);

    const calls: string[] = [];
    const mock = {
      moveTo: () => calls.push('moveTo'),
      lineTo: () => calls.push('lineTo'),
      quadraticCurveTo: () => calls.push('quad'),
      closePath: () => calls.push('close'),
    };
    traceSmooth(mock as unknown as CanvasRenderingContext2D, pts, false);
    expect(calls[0]).toBe('moveTo');
    expect(calls).toContain('quad');
    expect(calls).not.toContain('close');

    calls.length = 0;
    traceSmooth(mock as unknown as CanvasRenderingContext2D, pts, true);
    expect(calls[calls.length - 1]).toBe('close');
  });
});
