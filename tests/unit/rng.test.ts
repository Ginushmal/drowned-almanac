import { describe, expect, it } from 'vitest';
import {
  angleDelta,
  clamp,
  damp,
  dampAngle,
  formatRoman,
  hash32,
  hashString,
  lerp,
  makeRng,
  mulberry32,
  randomSeed,
  smooth,
  xmur3,
} from '../../src/lib/rng';

describe('rng & math helpers', () => {
  it('xmur3 + mulberry32 are deterministic for a seed string', () => {
    const seq = (seed: string) => {
      const h = xmur3(seed);
      const r = mulberry32(h());
      return Array.from({ length: 8 }, () => r());
    };
    expect(seq('orpheline')).toEqual(seq('orpheline'));
    expect(seq('orpheline')).not.toEqual(seq('orpheline2'));
    for (const v of seq('almanac')) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('makeRng separates salts and hashString is stable', () => {
    const a = makeRng('seed', 'a');
    const b = makeRng('seed', 'b');
    expect(a()).not.toEqual(b());
    expect(hashString('lumen7')).toBe(hashString('lumen7'));
    expect(hashString('lumen7')).not.toBe(hashString('lumen8'));
    expect(hash32(1, 2, 3)).toBe(hash32(1, 2, 3));
  });

  it('randomSeed returns a short url-safe chart id', () => {
    const seeds = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const s = randomSeed(6);
      expect(s).toMatch(/^[a-z2-9]{6}$/);
      seeds.add(s);
    }
    expect(seeds.size).toBeGreaterThan(35);
  });

  it('clamp, lerp, smooth and damp behave monotonically', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(smooth(0)).toBe(0);
    expect(smooth(1)).toBe(1);
    expect(smooth(0.5)).toBe(0.5);
    expect(damp(0, 100, 10, 1)).toBeGreaterThan(99.99);
    const d1 = damp(0, 100, 4, 0.016);
    expect(d1).toBeGreaterThan(0);
    expect(d1).toBeLessThan(100);
  });

  it('angle helpers take the shortest route across ±π', () => {
    expect(angleDelta(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 6);
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 6);
    const turned = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 20, 0.1);
    expect(angleDelta(Math.PI - 0.1, turned)).toBeGreaterThan(0);
    expect(Math.abs(angleDelta(Math.PI - 0.1, turned))).toBeLessThan(Math.PI / 2);
  });

  it('formatRoman produces the twelve ledger numerals', () => {
    expect(Array.from({ length: 12 }, (_, i) => formatRoman(i + 1))).toEqual([
      'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
    ]);
    expect(formatRoman(0)).toBe('');
  });
});
