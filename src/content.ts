export interface FindingDef {
  id: number;
  roman: string;
  title: string;
  category: string;
  depth: string;
  prose: string;
  /** Short label used on the poster. */
  epithet: string;
  secret?: boolean;
}

export const FINDINGS: FindingDef[] = [
  {
    id: 0,
    roman: 'I',
    title: 'The First Lullaby',
    category: 'A song, sunk before names',
    depth: '7 fathoms',
    prose:
      'They sang it to the water before there were words for shore. It still slows the tide when nobody is listening.',
    epithet: 'the First Lullaby',
  },
  {
    id: 1,
    roman: 'II',
    title: 'The Erased Headland',
    category: 'A harbor, inked out',
    depth: '42 fathoms',
    prose:
      'The surveyor inked out the harbor where his sweetheart kept a bakery. The copperplate has been trying to remember the smell of bread ever since.',
    epithet: 'the Erased Headland',
  },
  {
    id: 2,
    roman: 'III',
    title: 'The Unsent Letter',
    category: 'Salt-dry, three centuries on',
    depth: '31 fathoms',
    prose:
      'The last line reads: I have decided to become weather. The ink never learned to swim; it simply refused to drown.',
    epithet: 'the Unsent Letter',
  },
  {
    id: 3,
    roman: 'IV',
    title: "The Thimble's Second Career",
    category: 'A small thing, still useful',
    depth: '9 fathoms',
    prose:
      'A brass thimble, dropped overboard in 1761, has been mending socks for fish ever since. They are, by all accounts, the best-darned fish in the Atlantic.',
    epithet: "the Thimble's Career",
  },
  {
    id: 4,
    roman: 'V',
    title: 'The Borrowed Afternoon',
    category: 'A memory, overdue',
    depth: '71 fathoms',
    prose:
      'The sea borrowed a Tuesday afternoon from a boy in Whitby and never gave it back. Somewhere below, it is still three o’clock and the bread is still warm.',
    epithet: 'the Borrowed Afternoon',
  },
  {
    id: 5,
    roman: 'VI',
    title: "The Lobster's Census",
    category: 'A tally, off by one',
    depth: '54 fathoms',
    prose:
      'Every spring the lobsters count themselves and find one extra. Nobody has determined which of them is the impostor, and the lobsters are too polite to ask.',
    epithet: "the Lobster's Census",
  },
  {
    id: 6,
    roman: 'VII',
    title: 'The Letter That Learned to Swim',
    category: 'A letter, delivered inland',
    depth: '47 fathoms',
    prose:
      'A love letter posted in a bottle in 1782 reached its address last winter — eleven miles inland, in a teapot. The recipient’s great-granddaughter says it was always meant for her.',
    epithet: 'the Swimming Letter',
  },
  {
    id: 7,
    roman: 'VIII',
    title: 'The Hushed Clock',
    category: 'Brass, still counting',
    depth: '63 fathoms',
    prose:
      'Its hands have been moving underwater for two hundred years. They are nearly at now.',
    epithet: 'the Hushed Clock',
  },
  {
    id: 8,
    roman: 'IX',
    title: "The Sea's Own Opinion",
    category: 'A sounding, declined',
    depth: '140 fathoms',
    prose:
      'Asked for its depth, the sea replied with a silence that took three days to arrive. Surveyors have entered it as “considerable” and gone home early.',
    epithet: "the Sea's Opinion",
  },
  {
    id: 9,
    roman: 'X',
    title: 'The Colour Blue',
    category: 'A single lapis, dropped overboard',
    depth: '83 fathoms',
    prose:
      'Before the sea was this colour, it was only cold. Someone dropped a lapis lazuli into the deep, and the water has been showing off ever since.',
    epithet: 'the Colour Blue',
  },
  {
    id: 10,
    roman: 'XI',
    title: "The Keeper's Shadow",
    category: 'Lent to the dark one winter',
    depth: '188 fathoms',
    prose:
      'He lent it to the night and never asked for it back. On clear evenings it still walks the gallery, counting ships and trimming the wick.',
    epithet: "the Keeper's Shadow",
  },
  {
    id: 11,
    roman: 'XII',
    title: 'The Bell of the Orpheline',
    category: 'The bell beneath the chart',
    depth: 'bottomless',
    prose:
      'You said her name, and twelve hundred fathoms answered. She rings once — one clear note, then every drowned bell in the sea answering, and the whole dark leaning in to listen.',
    epithet: 'the Orpheline Bell',
    secret: true,
  },
];

export const SECRET_NAME = 'orpheline';
export const TOTAL_FINDINGS = FINDINGS.length;

export const EMPTY_SOUNDINGS: string[] = [
  'Only silt, and a patient sort of dark.',
  'The line comes up cold, and none the wiser.',
  'Something turns over in its sleep, and settles.',
  'Only the long sigh of a current going nowhere.',
  'A crab regards your offering and declines.',
  'The lead returns wearing one strand of weed, saying nothing.',
  'Down there, the silence has a texture. It is not for you.',
  'You disturb a small kingdom of sand. It forgives you.',
  'Nothing replies, but the water feels recently vacated.',
  'The fathoms decline to comment on the record.',
];

export const MAP_NAMES = [
  'The Chart of Small Hours',
  'The Long Hush',
  'A Chart of Borrowed Light',
  'The Unquiet Reach',
  'The Mercy Sounding',
  'The Last Warm Meridian',
];

export const ISLAND_NAMES = [
  'The Isle of Unsaid Things',
  'Last Warmth',
  'The Hush',
  'Lantern Rock',
  'Borrowed Sound',
  'The Nearly Isles',
];

export interface Toponym {
  text: string;
  nx: number;
  ny: number;
  rot: number;
  size: number;
  spacing: number;
  alpha: number;
  mobile?: boolean;
}

export const TOPONYMS: Toponym[] = [
  { text: 'THE UNQUIET REACH', nx: 0.545, ny: 0.17, rot: -0.022, size: 15, spacing: 5.5, alpha: 0.56 },
  { text: 'Sea of Small Hours', nx: 0.505, ny: 0.8, rot: 0.028, size: 18, spacing: 1.4, alpha: 0.64, mobile: true },
  { text: 'Gulf of Nearly', nx: 0.878, ny: 0.712, rot: -0.24, size: 13.5, spacing: 2, alpha: 0.52 },
];

export interface MarginaliaSet {
  welcome: string;
  returning: string;
  shared: string;
  idle: string[];
  near: string;
  hold: string;
  found: string[];
  progress4: string;
  progress8: string;
  progress11: string;
  complete: string;
  secretHint: string;
  bellHint: string;
  knock1: string;
  knock2: string;
  knocksReset: string;
  newChart: string;
  mark: string;
  proofOn: string;
  proofOff: string;
  nothing: string;
  interrupted: string;
}

export const MARGINALIA: MarginaliaSet = {
  welcome: 'The lamp is lit. Sweep it across the water.',
  returning: 'You have been here before. The sea remembers.',
  shared: 'A chart carried in from another hand. Its soundings are already marked.',
  idle: [
    'The water is listening. It has very good manners.',
    'Even the dark leans toward a little light.',
    'Nothing is lost at sea. It is only filed differently.',
    'The chart is patient. It was drawn by someone who waited.',
  ],
  near: 'Something breathes just here. Hold still to sound it.',
  hold: 'The line is falling…',
  found: [
    'The chart takes note.',
    'Something surfaces, glad to be asked.',
    'The sea exhales. Another line finds its page.',
    'The ink remembers how to be a thing.',
  ],
  progress4: 'Four soundings. The water is drawing back its hem.',
  progress8: 'The lighthouse has begun to look at you.',
  progress11: 'Eleven soundings. One page remains blank — the bell keeps its name back. Say it, or knock three times upon the light.',
  complete: 'The chart is awake. It was always going to be yours.',
  secretHint: 'The bell beneath the chart answers to her name: Orpheline.',
  bellHint: 'Knock three times upon the lighthouse. The bell below is listening.',
  knock1: 'A hollow knock answers from inside the tower.',
  knock2: 'The bell stirs. Once more.',
  knocksReset: 'The tower settles back into silence.',
  newChart: 'A fresh sheet. The old chart slips beneath the water.',
  mark: 'A buoy, so the sea knows you passed.',
  proofOn: "The engraver's proof: ink, rag paper, and one hand-tinted sea.",
  proofOff: 'Back to the working chart, where the lamp does the colouring.',
  nothing: 'The line went slack. Nothing answered there.',
  interrupted: 'The line retracts, politely.',
};

export const PHASE_NAMES = [
  'New moon',
  'Waxing crescent',
  'First quarter',
  'Waxing gibbous',
  'Full moon',
  'Waning gibbous',
  'Last quarter',
  'Waning crescent',
];

/** Approximate lunar phase from the calendar; purely for the chart's marginal instrument. */
export function moonPhase(date: Date): { name: string; fraction: number; rising: boolean; glyph: string } {
  const synodic = 29.530588853;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
  const days = date.getTime() / 86400000;
  let fraction = ((days - knownNewMoon) % synodic) / synodic;
  if (fraction < 0) fraction += 1;
  const idx = Math.round(fraction * 8) % 8;
  return {
    name: PHASE_NAMES[idx],
    fraction,
    rising: fraction < 0.5,
    glyph: idx === 4 ? '○' : fraction < 0.25 ? '☽' : fraction > 0.75 ? '☾' : '◐',
  };
}

export function pickMapName(seed: number): string {
  return MAP_NAMES[Math.abs(seed) % MAP_NAMES.length];
}
