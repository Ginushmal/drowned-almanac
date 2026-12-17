export type ThemeMode = 'night' | 'proof';

export interface ChartPalette {
  mode: ThemeMode;
  /** Base of the revealed (lit) chart layer. */
  chartBgA: string;
  chartBgB: string;
  chartGlow: string;
  landBase: string;
  landTint: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  contourDeep: string;
  contourMid: string;
  contourShallow: string;
  coast: string;
  rhumb: string;
  rhumbMajor: string;
  washShallow: string;
  washDeep: string;
  washLand: string;
  accent: string;
  accentBright: string;
  verdigris: string;
  verdigrisBright: string;
  rose: string;
  waveHatch: string;
  landHatch: string;
  stipple: string;
  halo: string;
  compassDark: string;
  compassLight: string;
  compassGold: string;
  compassRose: string;
  siteRing: string;
  siteLabel: string;
  toponym: string;
  paperFiber: string;
  foxing: string;
  vignette: string;
}

export const NIGHT_PALETTE: ChartPalette = {
  mode: 'night',
  chartBgA: '#0b3034',
  chartBgB: '#061b20',
  chartGlow: 'rgba(92, 200, 181, 0.16)',
  landBase: '#0d2c2c',
  landTint: 'rgba(213, 156, 87, 0.24)',
  ink: '#f0e4cc',
  inkSoft: 'rgba(240, 228, 204, 0.72)',
  inkFaint: 'rgba(240, 228, 204, 0.38)',
  contourDeep: 'rgba(83, 153, 148, 0.68)',
  contourMid: 'rgba(115, 200, 183, 0.82)',
  contourShallow: 'rgba(168, 234, 214, 0.94)',
  coast: '#f8e2b6',
  rhumb: 'rgba(205, 220, 200, 0.25)',
  rhumbMajor: 'rgba(225, 218, 190, 0.4)',
  washShallow: 'rgba(75, 184, 164, 0.2)',
  washDeep: 'rgba(18, 78, 83, 0.4)',
  washLand: 'rgba(222, 165, 96, 0.26)',
  accent: '#f2b66b',
  accentBright: '#ffd594',
  verdigris: '#72ddc8',
  verdigrisBright: '#b0f7e5',
  rose: '#d58462',
  waveHatch: 'rgba(190, 223, 208, 0.27)',
  landHatch: 'rgba(236, 209, 166, 0.32)',
  stipple: 'rgba(242, 226, 196, 0.52)',
  halo: '#0a292d',
  compassDark: '#0b282b',
  compassLight: '#f0dfbd',
  compassGold: '#f2b66b',
  compassRose: '#a6ead6',
  siteRing: 'rgba(242, 182, 107, 0.85)',
  siteLabel: 'rgba(244, 231, 205, 0.92)',
  toponym: 'rgba(232, 219, 191, 0.72)',
  paperFiber: 'rgba(236, 222, 196, 0.05)',
  foxing: 'rgba(0, 0, 0, 0)',
  vignette: 'rgba(0, 0, 0, 0)',
};

export const PROOF_PALETTE: ChartPalette = {
  mode: 'proof',
  chartBgA: '#f6edda',
  chartBgB: '#ecdfc4',
  chartGlow: 'rgba(255, 246, 226, 0.5)',
  landBase: '#ead6b2',
  landTint: 'rgba(190, 136, 71, 0.3)',
  ink: '#3a2d23',
  inkSoft: 'rgba(58, 45, 35, 0.74)',
  inkFaint: 'rgba(58, 45, 35, 0.42)',
  contourDeep: 'rgba(101, 124, 114, 0.58)',
  contourMid: 'rgba(61, 110, 102, 0.72)',
  contourShallow: 'rgba(35, 96, 90, 0.86)',
  coast: '#6e3a22',
  rhumb: 'rgba(99, 77, 52, 0.29)',
  rhumbMajor: 'rgba(101, 74, 46, 0.46)',
  washShallow: 'rgba(48, 133, 121, 0.2)',
  washDeep: 'rgba(76, 137, 128, 0.14)',
  washLand: 'rgba(201, 148, 81, 0.33)',
  accent: '#a54a2b',
  accentBright: '#8d3c21',
  verdigris: '#256c63',
  verdigrisBright: '#184f49',
  rose: '#b25d42',
  waveHatch: 'rgba(74, 95, 86, 0.3)',
  landHatch: 'rgba(108, 76, 46, 0.32)',
  stipple: 'rgba(68, 49, 32, 0.5)',
  halo: '#f2e7d0',
  compassDark: '#3b2d23',
  compassLight: '#f5ead1',
  compassGold: '#a54a2b',
  compassRose: '#2a6d64',
  siteRing: 'rgba(165, 74, 43, 0.92)',
  siteLabel: 'rgba(52, 39, 29, 0.94)',
  toponym: 'rgba(66, 49, 34, 0.78)',
  paperFiber: 'rgba(86, 62, 36, 0.055)',
  foxing: 'rgba(150, 101, 51, 0.13)',
  vignette: 'rgba(103, 71, 35, 0.2)',
};

export function paletteFor(mode: ThemeMode): ChartPalette {
  return mode === 'proof' ? PROOF_PALETTE : NIGHT_PALETTE;
}

export interface SceneColors {
  bg0: string;
  bg1: string;
  bg2: string;
  ambientAlpha: number;
  ambientTint: string;
  wakeCore: string;
  wakeGlow: string;
  wakeOuter: string;
  wakeAlpha: number;
  wakeBlend: GlobalCompositeOperation;
  foundStar: string;
  foundGlow: string;
  foundLine: string;
  hiddenStar: string;
  hiddenGlow: string;
  ring: string;
  ringSoft: string;
  sonar: string;
  sonarWarm: string;
  beamWarm: string;
  beamCool: string;
  lamp: string;
  reticle: string;
  reticleInk: string;
  particleCool: string;
  particleWarm: string;
  whale: string;
  text: string;
  textSoft: string;
  slot: string;
  slotFound: string;
  buoy: string;
}

export const SCENE_NIGHT: SceneColors = {
  bg0: '#071d21',
  bg1: '#041316',
  bg2: '#020b0d',
  ambientAlpha: 0.2,
  ambientTint: 'rgba(6, 28, 31, 0.2)',
  wakeCore: 'rgba(170, 246, 230, 0.82)',
  wakeGlow: 'rgba(86, 203, 184, 0.3)',
  wakeOuter: 'rgba(58, 156, 146, 0.16)',
  wakeAlpha: 0.72,
  wakeBlend: 'lighter',
  foundStar: '#ffd99c',
  foundGlow: 'rgba(255, 190, 110, 0.55)',
  foundLine: 'rgba(255, 203, 136, 0.62)',
  hiddenStar: '#ffd594',
  hiddenGlow: 'rgba(255, 196, 121, 0.4)',
  ring: '#f2b66b',
  ringSoft: 'rgba(242, 182, 107, 0.32)',
  sonar: 'rgba(166, 240, 222, 0.8)',
  sonarWarm: 'rgba(255, 205, 140, 0.85)',
  beamWarm: 'rgba(255, 188, 110, 0.1)',
  beamCool: 'rgba(96, 214, 190, 0.06)',
  lamp: 'rgba(255, 202, 130, 0.14)',
  reticle: '#ffd18f',
  reticleInk: 'rgba(8, 30, 32, 0.8)',
  particleCool: 'rgba(149, 238, 218, 0.85)',
  particleWarm: 'rgba(255, 207, 142, 0.9)',
  whale: 'rgba(180, 230, 214, 0.42)',
  text: '#efe6d0',
  textSoft: 'rgba(239, 230, 208, 0.66)',
  slot: 'rgba(239, 230, 208, 0.22)',
  slotFound: '#f1b469',
  buoy: 'rgba(255, 205, 140, 0.85)',
};

export const SCENE_PROOF: SceneColors = {
  bg0: '#f1e5cd',
  bg1: '#eadcc1',
  bg2: '#dfceac',
  ambientAlpha: 0.3,
  ambientTint: 'rgba(235, 222, 196, 0.34)',
  wakeCore: 'rgba(113, 57, 34, 0.64)',
  wakeGlow: 'rgba(167, 87, 52, 0.15)',
  wakeOuter: 'rgba(60, 107, 98, 0.1)',
  wakeAlpha: 0.58,
  wakeBlend: 'source-over',
  foundStar: '#9e4327',
  foundGlow: 'rgba(166, 74, 43, 0.35)',
  foundLine: 'rgba(141, 63, 37, 0.62)',
  hiddenStar: '#a54a2b',
  hiddenGlow: 'rgba(165, 74, 43, 0.28)',
  ring: '#a54a2b',
  ringSoft: 'rgba(165, 74, 43, 0.3)',
  sonar: 'rgba(38, 108, 99, 0.7)',
  sonarWarm: 'rgba(165, 74, 43, 0.72)',
  beamWarm: 'rgba(255, 244, 220, 0.22)',
  beamCool: 'rgba(255, 250, 236, 0.1)',
  lamp: 'rgba(255, 249, 234, 0.2)',
  reticle: '#a54a2b',
  reticleInk: 'rgba(247, 238, 220, 0.85)',
  particleCool: 'rgba(39, 108, 99, 0.62)',
  particleWarm: 'rgba(165, 74, 43, 0.68)',
  whale: 'rgba(72, 72, 58, 0.4)',
  text: '#1d3332',
  textSoft: 'rgba(29, 51, 50, 0.68)',
  slot: 'rgba(29, 51, 50, 0.25)',
  slotFound: '#9f4b2a',
  buoy: 'rgba(109, 55, 33, 0.82)',
};

export function sceneFor(mode: ThemeMode): SceneColors {
  return mode === 'proof' ? SCENE_PROOF : SCENE_NIGHT;
}
