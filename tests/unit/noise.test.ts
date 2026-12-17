import { describe, expect, it } from 'vitest';
import { fbm2D, rand01, valueNoise2D } from '../../src/lib/noise';

describe('procedural noise', () => {
  it('valueNoise2D is deterministic, bounded and seed-sensitive', () => {
    for (let i = 0; i < 30; i++) {
      const x = i * 0.37 - 4.2;
      const y = i * -0.21 + 1.3;
      const a = valueNoise2D(x, y, 99);
      const b = valueNoise2D(x, y, 99);
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
    }
    expect(valueNoise2D(3.3, 7.1, 1)).not.toBe(valueNoise2D(3.3, 7.1, 2));
  });

  it('valueNoise2D is constant on integer lattice corners', () => {
    const v = valueNoise2D(4, -2, 5);
    expect(valueNoise2D(4.0001, -2.0001, 5)).toBeCloseTo(v, 2);
    expect(valueNoise2D(3.9999, -1.9999, 5)).toBeCloseTo(v, 2);
  });

  it('fbm stays in [0,1] and varies at several octaves', () => {
    const vals: number[] = [];
    for (let i = 0; i < 50; i++) {
      const v = fbm2D(i * 0.17, i * 0.09 + 1, 1234, 5);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      vals.push(v);
    }
    expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0.2);
  });

  it('rand01 is stable and spread out', () => {
    expect(rand01(7)).toBe(rand01(7));
    const vals = new Set<number>();
    for (let i = 0; i < 100; i++) vals.add(rand01(i));
    expect(vals.size).toBeGreaterThan(90);
    for (const v of vals) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
