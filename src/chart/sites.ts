import { FINDINGS, type FindingDef } from '../content';
import { makeRng } from '../lib/rng';
import { formatCoordinate, type Layout } from './field';

export interface Site {
  id: number;
  nx: number;
  ny: number;
  x: number;
  y: number;
  coord: string;
  def: FindingDef;
  secret: boolean;
}

export const REGULAR_SITES = 11;

/** Deterministic normalized positions for the eleven regular soundings and the hidden bell. */
export function buildSitePositions(seed: string): { nx: number; ny: number; secret: boolean }[] {
  const rng = makeRng(seed, 'soundings-v3');
  const REF_W = 1440;
  const REF_H = 900;
  const chosen: { nx: number; ny: number }[] = [];

  const excluded = [
    { nx: 0.222, ny: 0.716, r: 184 }, // compass rose + its shoulder
    { nx: 0.722, ny: 0.328, r: 96 }, // lighthouse islet
    { nx: 0.77, ny: 0.31, r: 86 }, // mobile lighthouse
    { nx: 0.585, ny: 0.6, r: 74 }, // hidden bell island centre
  ];

  // Keep labels and the compass clear of sounding stations.
  const margins = [
    { x0: 0.27, x1: 0.4, y0: 0.5, y1: 0.54 }, // "Last Warmth" label
    { x0: 0.5, x1: 0.67, y0: 0.632, y1: 0.682 }, // "The Isle of Unsaid Things" label + bell
    { x0: 0.825, x1: 0.895, y0: 0.578, y1: 0.618 }, // "The Hush" label
    { x0: 0.68, x1: 0.76, y0: 0.355, y1: 0.386 }, // "Lantern Rock" label
  ];

  for (const minDist of [116, 104, 94, 84, 72]) {
    let attempts = 0;
    while (chosen.length < REGULAR_SITES && attempts < 9000) {
      attempts++;
      const nx = 0.105 + rng() * 0.79;
      const ny = 0.385 + rng() * 0.445;
      const px = nx * REF_W;
      const py = ny * REF_H;

      let ok = true;
      for (const ex of excluded) {
        if (Math.hypot(px - ex.nx * REF_W, py - ex.ny * REF_H) < ex.r) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (const m of margins) {
        if (nx > m.x0 && nx < m.x1 && ny > m.y0 && ny < m.y1) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (const c of chosen) {
        if (Math.hypot((nx - c.nx) * REF_W, (ny - c.ny) * REF_H) < minDist) {
          ok = false;
          break;
        }
      }
      // Keep away from the very edge of the safe rectangle for label breathing room.
      if (nx < 0.125 || nx > 0.875) continue;
      if (!ok) continue;
      chosen.push({ nx, ny });
    }
    if (chosen.length >= REGULAR_SITES) break;
  }

  // Reading order: west to east, then north to south.
  chosen.sort((a, b) => a.nx - b.nx || a.ny - b.ny);

  const sites: { nx: number; ny: number; secret: boolean }[] = chosen.map((c) => ({ ...c, secret: false }));
  sites.push({ nx: 0.585, ny: 0.6, secret: true });
  return sites;
}

export function resolveSites(seed: string, layout: Layout): Site[] {
  const positions = buildSitePositions(seed);
  const main = layout.islands[0];
  return positions.map((p, i) => {
    const nx = p.secret ? main.nx : p.nx;
    const ny = p.secret ? main.ny : p.ny;
    const def = FINDINGS[i];
    return {
      id: i,
      nx,
      ny,
      x: nx * layout.W,
      y: ny * layout.H,
      coord: p.secret ? formatCoordinate(nx, ny) : formatCoordinate(nx, ny),
      def,
      secret: p.secret,
    };
  });
}

/** Deterministic coordinate string for UI / logbook (does not depend on viewport size). */
export function siteCoordinate(site: Pick<Site, 'nx' | 'ny'>): string {
  return formatCoordinate(site.nx, site.ny);
}
