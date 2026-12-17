import { describe, expect, it } from 'vitest';
import {
  LAND_LEVELS,
  SEA_LEVEL,
  SEA_LEVELS,
  buildField,
  createLayout,
  formatCoordinate,
  sampleField,
} from '../../src/chart/field';
import { hashString } from '../../src/lib/rng';

describe('chart layout', () => {
  it('builds a rich desktop composition', () => {
    const layout = createLayout(1440, 900);
    expect(layout.mobile).toBe(false);
    expect(layout.islands).toHaveLength(4);
    expect(layout.islands[0].name).toBe('The Isle of Unsaid Things');
    expect(layout.compass.x).toBeCloseTo(1440 * 0.215, 4);
    expect(layout.compass.y).toBeCloseTo(900 * 0.715, 4);
    expect(layout.compass.r).toBeGreaterThan(100);
    expect(layout.lighthouse.lampY).toBeLessThan(layout.lighthouse.y);
    expect(layout.lighthouse.lampX).toBeCloseTo(1440 * 0.72, 4);
    for (const isl of layout.islands) {
      expect(isl.rx).toBeGreaterThan(0);
      expect(isl.ry).toBeGreaterThan(0);
      expect(isl.cx).toBeGreaterThan(0);
      expect(isl.cx).toBeLessThan(1440);
    }
  });

  it('adapts to phones without exceeding the viewport logic', () => {
    const layout = createLayout(390, 844);
    expect(layout.mobile).toBe(true);
    expect(layout.compass.r).toBeLessThan(64);
    expect(layout.lighthouse.x).toBeGreaterThan(250);
    expect(layout.lighthouse.x).toBeLessThan(390);
    expect(layout.islands[0].rx).toBeGreaterThan(100);
    expect(layout.islands).toHaveLength(4);
  });
});

describe('bathymetric field', () => {
  it('is deterministic for a seed and varies with another', () => {
    const layout = createLayout(1440, 900);
    const a = buildField(layout, hashString('lumen7'));
    const b = buildField(layout, hashString('lumen7'));
    const c = buildField(layout, hashString('otherseed'));
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(Array.from(a.data)).not.toEqual(Array.from(c.data));
    expect(a.cols).toBeGreaterThan(80);
    expect(a.rows).toBeGreaterThan(60);
    expect(a.data.length).toBe(a.cols * a.rows);
  });

  it('raises main island and lighthouse islet above sea level', () => {
    const layout = createLayout(1440, 900);
    const f = buildField(layout, hashString('lumen7'));
    expect(sampleField(f, layout.islands[0].cx, layout.islands[0].cy)).toBeGreaterThan(SEA_LEVEL + 0.1);
    expect(sampleField(f, layout.lighthouse.x, layout.lighthouse.y)).toBeGreaterThan(SEA_LEVEL);
    // Bilinear sampling is finite across the plate and produces genuine deep water somewhere.
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 40; i++) {
      const v = sampleField(f, (i % 8) * 180 + 10, Math.floor(i / 8) * 170 + 10);
      expect(Number.isFinite(v)).toBe(true);
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    expect(min).toBeLessThan(SEA_LEVEL - 0.05);
    expect(max).toBeGreaterThan(SEA_LEVEL);
  });

  it('has ordered sea and land levels', () => {
    for (let i = 1; i < SEA_LEVELS.length; i++) expect(SEA_LEVELS[i]).toBeGreaterThan(SEA_LEVELS[i - 1]);
    for (let i = 0; i < LAND_LEVELS.length; i++) expect(LAND_LEVELS[i]).toBeGreaterThan(SEA_LEVEL);
    for (let i = 1; i < LAND_LEVELS.length; i++) expect(LAND_LEVELS[i]).toBeGreaterThan(LAND_LEVELS[i - 1]);
  });

  it('formats coordinates like an engraved chart', () => {
    const c = formatCoordinate(0.42, 0.61);
    expect(c).toMatch(/^\d{2}°\d{2}′ [NS] · \d{2}°\d{2}′ [EW]$/);
    expect(formatCoordinate(0.1, 0.1)).toContain('N');
    expect(formatCoordinate(0.1, 0.9)).toContain('S');
    expect(formatCoordinate(0.1, 0.5)).toContain('W');
    expect(formatCoordinate(0.9, 0.5)).toContain('E');
  });
});
