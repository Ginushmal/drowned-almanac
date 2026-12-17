import { describe, expect, it } from 'vitest';
import { createLayout } from '../../src/chart/field';
import { REGULAR_SITES, buildSitePositions, resolveSites, siteCoordinate } from '../../src/chart/sites';

const REF_W = 1440;
const REF_H = 900;

describe('sounding placement', () => {
  it('places eleven regular soundings plus the hidden bell', () => {
    const pos = buildSitePositions('lumen7');
    expect(pos).toHaveLength(REGULAR_SITES + 1);
    expect(pos.filter((p) => !p.secret)).toHaveLength(REGULAR_SITES);
    const secret = pos.filter((p) => p.secret);
    expect(secret).toHaveLength(1);
    expect(secret[0].nx).toBeCloseTo(0.585, 6);
    expect(secret[0].ny).toBeCloseTo(0.6, 6);
    // The hidden bell is the final page.
    expect(pos[pos.length - 1].secret).toBe(true);
  });

  it('is deterministic per seed and differs across seeds', () => {
    const a = buildSitePositions('lumen7');
    const b = buildSitePositions('lumen7');
    const c = buildSitePositions('anotherseed');
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('keeps stations inside the safe chart rectangle and spaced apart', () => {
    for (const seed of ['lumen7', 'a57hq8', 'tide42', 'zzzzzz', 'gull']) {
      const pos = buildSitePositions(seed);
      const regular = pos.filter((p) => !p.secret);
      expect(regular).toHaveLength(REGULAR_SITES);
      for (const p of regular) {
        expect(p.nx).toBeGreaterThanOrEqual(0.12);
        expect(p.nx).toBeLessThanOrEqual(0.88);
        expect(p.ny).toBeGreaterThanOrEqual(0.38);
        expect(p.ny).toBeLessThanOrEqual(0.835);
      }
      for (let i = 0; i < regular.length; i++) {
        for (let j = i + 1; j < regular.length; j++) {
          const d = Math.hypot((regular[i].nx - regular[j].nx) * REF_W, (regular[i].ny - regular[j].ny) * REF_H);
          expect(d).toBeGreaterThan(70);
        }
      }
      // West-to-east reading order for the numerals.
      for (let i = 1; i < regular.length; i++) {
        expect(regular[i].nx).toBeGreaterThanOrEqual(regular[i - 1].nx);
      }
      // No station lands on the compass rose.
      for (const p of regular) {
        const d = Math.hypot((p.nx - 0.215) * REF_W, (p.ny - 0.715) * REF_H);
        expect(d).toBeGreaterThan(160);
      }
    }
  });

  it('resolves finding definitions onto layout pixels', () => {
    const layout = createLayout(1440, 900);
    const sites = resolveSites('lumen7', layout);
    expect(sites).toHaveLength(12);
    for (let i = 0; i < 12; i++) {
      expect(sites[i].id).toBe(i);
      expect(sites[i].def.id).toBe(i);
      expect(sites[i].x).toBeCloseTo(sites[i].nx * 1440, 4);
      expect(sites[i].y).toBeCloseTo(sites[i].ny * 900, 4);
      expect(sites[i].coord).toBe(siteCoordinate(sites[i]));
    }
    expect(sites[11].secret).toBe(true);
    expect(sites[11].def.title).toBe('The Bell of the Orpheline');
    expect(sites[0].def.title).toBe('The First Lullaby');
  });

  it('agrees with mobile layout geometry', () => {
    const layout = createLayout(390, 844);
    const sites = resolveSites('lumen7', layout);
    expect(sites).toHaveLength(12);
    for (const s of sites) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(390);
      expect(s.y).toBeGreaterThan(844 * 0.3);
      expect(s.y).toBeLessThan(844 * 0.86);
    }
  });
});
