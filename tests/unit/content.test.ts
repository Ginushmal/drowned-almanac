import { describe, expect, it } from 'vitest';
import {
  EMPTY_SOUNDINGS,
  FINDINGS,
  MARGINALIA,
  MAP_NAMES,
  SECRET_NAME,
  TOPONYMS,
  TOTAL_FINDINGS,
  moonPhase,
  pickMapName,
} from '../../src/content';
import { hashString } from '../../src/lib/rng';

describe('the twelve findings', () => {
  it('contains twelve unique, numbered entries with the bell last', () => {
    expect(FINDINGS).toHaveLength(TOTAL_FINDINGS);
    expect(TOTAL_FINDINGS).toBe(12);
    expect(FINDINGS.map((f) => f.roman)).toEqual([
      'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
    ]);
    expect(new Set(FINDINGS.map((f) => f.title)).size).toBe(12);
    expect(FINDINGS.filter((f) => f.secret)).toHaveLength(1);
    expect(FINDINGS[11].secret).toBe(true);
    expect(FINDINGS[11].title).toContain('Orpheline');
    expect(SECRET_NAME).toBe('orpheline');
  });

  it('every entry has generous, original prose and metadata', () => {
    for (const f of FINDINGS) {
      expect(f.title.length).toBeGreaterThan(8);
      expect(f.category.length).toBeGreaterThan(8);
      expect(f.depth.length).toBeGreaterThan(2);
      expect(f.epithet.length).toBeGreaterThan(4);
      const words = f.prose.trim().split(/\s+/).length;
      expect(words).toBeGreaterThanOrEqual(12);
      expect(words).toBeLessThanOrEqual(45);
      expect(f.prose.endsWith('.') || f.prose.endsWith('.”') || f.prose.endsWith('."')).toBe(true);
      expect(f.prose).not.toMatch(/lorem|placeholder|todo/i);
    }
    // Distinct prose voices.
    expect(new Set(FINDINGS.map((f) => f.prose)).size).toBe(12);
  });

  it('ships a deep bench of empty-sounding replies and marginalia', () => {
    expect(EMPTY_SOUNDINGS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(EMPTY_SOUNDINGS).size).toBe(EMPTY_SOUNDINGS.length);
    for (const line of EMPTY_SOUNDINGS) {
      expect(line.length).toBeGreaterThan(10);
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(14);
    }
    expect(MARGINALIA.welcome).toContain('lamp');
    expect(MARGINALIA.near).toMatch(/Hold/i);
    expect(MARGINALIA.progress11).toContain('knock three times');
    expect(MARGINALIA.progress11.toLowerCase()).toContain('say it');
    expect(MARGINALIA.secretHint).toContain('Orpheline');
    expect(MARGINALIA.idle.length).toBeGreaterThanOrEqual(3);
    expect(MARGINALIA.found.length).toBeGreaterThanOrEqual(3);
  });
});

describe('instruments of the chart', () => {
  it('computes lunar phase names and rising/falling tide', () => {
    const names = new Set<string>();
    for (let d = 0; d < 30; d++) {
      const m = moonPhase(new Date(Date.UTC(2026, 0, 1 + d, 12)));
      names.add(m.name);
      expect(m.fraction).toBeGreaterThanOrEqual(0);
      expect(m.fraction).toBeLessThan(1);
      expect(m.rising).toBe(m.fraction < 0.5);
      expect(m.glyph.length).toBeGreaterThan(0);
    }
    expect(names.size).toBeGreaterThanOrEqual(6);
  });

  it('picks deterministic map titles from the seed', () => {
    const names = new Set<string>();
    for (const s of ['lumen7', 'a57hq8', 'tide42', 'gull', 'orpheline', 'kraken']) {
      const name = pickMapName(hashString(s));
      expect(MAP_NAMES).toContain(name);
      expect(pickMapName(hashString(s))).toBe(name);
      names.add(name);
    }
    expect(names.size).toBeGreaterThanOrEqual(4);
  });

  it('toponyms are well-formed and the mobile sea-name is marked', () => {
    expect(TOPONYMS.length).toBeGreaterThanOrEqual(3);
    for (const t of TOPONYMS) {
      expect(t.nx).toBeGreaterThan(0.1);
      expect(t.nx).toBeLessThan(0.95);
      expect(t.ny).toBeGreaterThan(0.1);
      expect(t.ny).toBeLessThan(0.9);
      expect(t.size).toBeGreaterThan(8);
    }
    expect(TOPONYMS.filter((t) => t.mobile)).toHaveLength(1);
    expect(TOPONYMS.find((t) => t.mobile)?.text).toBe('Sea of Small Hours');
  });
});
