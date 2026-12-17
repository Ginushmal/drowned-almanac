import { hash32, smooth } from './rng';

/** Deterministic value noise in [0, 1]. */
export function valueNoise2D(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);

  const v00 = hash32(ix, iy, seed) / 4294967295;
  const v10 = hash32(ix + 1, iy, seed) / 4294967295;
  const v01 = hash32(ix, iy + 1, seed) / 4294967295;
  const v11 = hash32(ix + 1, iy + 1, seed) / 4294967295;

  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fy;
}

/** Fractal Brownian motion in [0, 1]. */
export function fbm2D(
  x: number,
  y: number,
  seed = 0,
  octaves = 4,
  lacunarity = 2.0,
  gain = 0.5,
): number {
  let amp = 0.5;
  let freq = 1.0;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 1013);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return sum / norm;
}

/** Cheap deterministic 1D hash -> [0, 1). */
export function rand01(n: number): number {
  return hash32(n, 0x9e3779b9, 7) / 4294967296;
}
