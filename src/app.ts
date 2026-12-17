import { AudioEngine } from './audio/audio';
import { renderPoster } from './chart/poster';
import { formatCoordinate } from './chart/field';
import type { ThemeMode } from './chart/palette';
import type { Site } from './chart/sites';
import {
  EMPTY_SOUNDINGS,
  FINDINGS,
  MARGINALIA,
  SECRET_NAME,
  moonPhase,
} from './content';
import { Sea, type WakeStroke } from './engine/sea';
import { clamp, dampAngle, prefersReducedMotion, randomSeed } from './lib/rng';
import { APP_TEMPLATE } from './ui/template';

const STORAGE_KEY = 'drowned-almanac-v1';
const HOLD_MS_MOUSE = 1150;
const HOLD_MS_TOUCH = 950;

interface SavedState {
  seed: string;
  found: number[];
  wake: WakeStroke[];
  marks: { nx: number; ny: number }[];
  visits: number;
  soundOn: boolean;
  theme: ThemeMode;
}

interface HoldRuntime {
  pointerId: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  duration: number;
  targetId: number | null;
  nextTick: number;
  pointerType: string;
}

export interface AlmanacDebugState {
  seed: string;
  found: number[];
  theme: ThemeMode;
  soundOn: boolean;
  modal: 'none' | 'almanac' | 'keepsake';
  visits: number;
  transitioning: boolean;
  audioState: string;
  sites: { id: number; title: string; x: number; y: number; nx: number; ny: number; coord: string; secret: boolean }[];
  lighthouse: { x: number; y: number; lampX: number; lampY: number };
  compass: { x: number; y: number; r: number };
  width: number;
  height: number;
}

function readSaved(): SavedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    if (!parsed || typeof parsed.seed !== 'string') return null;
    return {
      seed: parsed.seed,
      found: sanitizeFound(parsed.found),
      wake: sanitizeWake(parsed.wake),
      marks: sanitizeMarks(parsed.marks),
      visits: typeof parsed.visits === 'number' && parsed.visits >= 0 ? Math.floor(parsed.visits) : 0,
      soundOn: parsed.soundOn !== false,
      theme: parsed.theme === 'proof' ? 'proof' : 'night',
    };
  } catch {
    return null;
  }
}

function sanitizeFound(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const out: number[] = [];
  for (const v of value) {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < FINDINGS.length && !out.includes(v)) out.push(v);
  }
  return out;
}

function sanitizeWake(value: unknown): WakeStroke[] {
  if (!Array.isArray(value)) return [];
  const strokes: WakeStroke[] = [];
  let totalPoints = 0;
  for (const raw of value.slice(0, 80)) {
    if (!raw || !Array.isArray((raw as WakeStroke).pts)) continue;
    const pts: [number, number][] = [];
    for (const p of (raw as WakeStroke).pts) {
      if (!Array.isArray(p) || p.length < 2) continue;
      const x = Number(p[0]);
      const y = Number(p[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < -0.02 || x > 1.02 || y < -0.02 || y > 1.02) continue;
      pts.push([clamp(x, 0, 1), clamp(y, 0, 1)]);
      totalPoints++;
      if (totalPoints >= 900) break;
    }
    if (pts.length) strokes.push({ pts });
    if (totalPoints >= 900) break;
  }
  return strokes;
}

function sanitizeMarks(value: unknown): { nx: number; ny: number }[] {
  if (!Array.isArray(value)) return [];
  const marks: { nx: number; ny: number }[] = [];
  for (const raw of value.slice(0, 24)) {
    const nx = Number((raw as { nx?: unknown })?.nx);
    const ny = Number((raw as { ny?: unknown })?.ny);
    if (Number.isFinite(nx) && Number.isFinite(ny) && nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
      marks.push({ nx, ny });
    }
  }
  return marks;
}

function parseFoundParam(raw: string): number[] {
  return sanitizeFound(
    raw
      .split(/[.,]/)
      .map((v) => Number(v))
      .filter((v) => Number.isFinite(v)),
  );
}

function sanitizeSeed(raw: string | null): string | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  return /^[a-z0-9_-]{1,24}$/.test(s) ? s : null;
}

export class AlmanacApp {
  private root: HTMLElement;
  private els!: {
    stage: HTMLElement;
    canvas: HTMLCanvasElement;
    veil: HTMLDivElement;
    marginalia: HTMLElement;
    coords: HTMLElement;
    tide: HTMLElement;
    gaugeLabel: HTMLElement;
    pips: HTMLElement;
    needle: SVGGElement;
    btnProof: HTMLButtonElement;
    proofLabel: HTMLElement;
    btnSound: HTMLButtonElement;
    soundLabel: HTMLElement;
    btnLog: HTMLButtonElement;
    foundCount: HTMLElement;
    finding: HTMLElement;
    findingClose: HTMLButtonElement;
    findingNo: HTMLElement;
    findingDepth: HTMLElement;
    findingCat: HTMLElement;
    findingTitle: HTMLElement;
    findingProse: HTMLElement;
    findingCoord: HTMLElement;
    findingFoot: HTMLElement;
    scrim: HTMLDivElement;
    almanac: HTMLElement;
    almanacClose: HTMLButtonElement;
    almanacProgressText: HTMLElement;
    almanacProgressFill: HTMLElement;
    entries: HTMLElement;
    secretNote: HTMLElement;
    btnKeepsake: HTMLButtonElement;
    btnNew: HTMLButtonElement;
    keepsake: HTMLElement;
    keepsakeTitle: HTMLElement;
    keepsakeName: HTMLElement;
    keepsakeDesc: HTMLElement;
    keepsakeMeta: HTMLElement;
    keepsakeClose: HTMLButtonElement;
    poster: HTMLCanvasElement;
    btnDownload: HTMLButtonElement;
    btnCopy: HTMLButtonElement;
    btnKeepExploring: HTMLButtonElement;
    toast: HTMLElement;
  };

  private state!: SavedState;
  private sea!: Sea;
  private audio!: AudioEngine;
  private reducedMotion = prefersReducedMotion();

  private baseMarginal = MARGINALIA.welcome;
  private lastInteraction = performance.now();
  private lockedText: string | null = null;
  private lockedUntil = 0;
  private currentMarg = '';
  private margTimer = 0;

  private hoverSiteId: number | null = null;
  private hold: HoldRuntime | null = null;
  private keyboardHold = false;
  private activePointerId: number | null = null;

  private secretProgress = 0;
  private secretResetTimer = 0;
  private knocks: number[] = [];

  private wakeStrokeIndex = -1;
  private lastWakeTime = 0;
  private saveTimer = 0;

  private modal: 'none' | 'almanac' | 'keepsake' = 'none';
  private lastFocus: HTMLElement | null = null;
  private transitioning = false;

  private findingTimer = 0;
  private toastTimer = 0;
  private completionTimer = 0;
  private newChartArmedUntil = 0;
  private bellEchoCooldownUntil = 0;

  private uiRaf = 0;
  private needleAngle = 0;
  private lastMargTick = 0;

  private sharedLoaded = false;
  private cleanups: Array<() => void> = [];

  constructor(root: HTMLElement) {
    this.root = root;
  }

  async init(): Promise<void> {
    this.root.innerHTML = APP_TEMPLATE;
    this.els = this.queryElements();
    await this.waitForFonts();
    this.state = this.loadInitialState();
    this.applyThemeDom(this.state.theme);
    this.audio = new AudioEngine(this.state.soundOn);
    this.sea = new Sea(
      this.els.canvas,
      { seed: this.state.seed, theme: this.state.theme, reducedMotion: this.reducedMotion },
      {
        onSitesChanged: () => {
          // Called once during construction, before the app holds its `sea` reference.
          if (!this.sea) return;
          // Re-evaluate hover after layout changes (which can move the lamp, so hover clears).
          this.hoverSiteId = null;
          this.sea.setHoverSite(null);
        },
      },
    );
    this.sea.setFound(this.state.found, false);
    this.sea.setWakeStrokes(this.state.wake);
    this.sea.setMarks(this.state.marks);
    this.sea.setPointerFromEvent(this.sea.pointer.x, this.sea.pointer.y, false, false);
    this.sea.setHoverSite(null);

    this.populateStaticUi();
    this.bindEvents();
    this.updateProgressUi();
    this.updateSoundUi();
    this.updateThemeUi();
    this.updateCoordsFromPointer();
    this.setMarginaliaImmediate(this.baseMarginal);

    this.sea.start();
    this.uiRaf = requestAnimationFrame(this.uiLoop);

    // Persist the visit count for local charts; don't overwrite a local chart just
    // because a shared link was opened.
    if (!this.sharedLoaded) this.saveState();

    // Eagerly prepare the other engraving in idle time so the first page-turn is instant.
    window.setTimeout(() => {
      try {
        this.sea.prefetchOtherTheme();
      } catch {
        /* non-critical */
      }
    }, 1400);

    // Aesthetic test/debug hook — read-mostly, and handy for verifying secret paths.
    (window as unknown as { __almanac?: unknown }).__almanac = {
      getState: (): AlmanacDebugState => this.debugState(),
      ringBell: () => this.triggerBell('name'),
      openKeepsake: () => this.openKeepsake(),
      openAlmanac: () => this.openAlmanac(),
      closeModal: () => this.closeModal(),
      toggleTheme: () => this.toggleTheme('debug'),
      triggerFallingStar: () => this.sea.triggerFallingStar(),
      setLamp: (x: number, y: number) => this.sea.setPointerFromEvent(x, y, true, false),
    };
  }

  private queryElements() {
    const q = <T extends Element>(sel: string): T => {
      const el = this.root.querySelector(sel);
      if (!el) throw new Error(`Missing element: ${sel}`);
      return el as unknown as T;
    };
    return {
      stage: q<HTMLElement>('#stage'),
      canvas: q<HTMLCanvasElement>('#sea'),
      veil: q<HTMLDivElement>('#veil'),
      marginalia: q<HTMLElement>('#marginalia'),
      coords: q<HTMLElement>('#coords'),
      tide: q<HTMLElement>('#tide'),
      gaugeLabel: q<HTMLElement>('#gauge-label'),
      pips: q<HTMLElement>('#pips'),
      needle: q<SVGGElement>('#needle'),
      btnProof: q<HTMLButtonElement>('#btn-proof'),
      proofLabel: q<HTMLElement>('#proof-label'),
      btnSound: q<HTMLButtonElement>('#btn-sound'),
      soundLabel: q<HTMLElement>('#sound-label'),
      btnLog: q<HTMLButtonElement>('#btn-log'),
      foundCount: q<HTMLElement>('#found-count'),
      finding: q<HTMLElement>('#finding'),
      findingClose: q<HTMLButtonElement>('#finding-close'),
      findingNo: q<HTMLElement>('#finding-no'),
      findingDepth: q<HTMLElement>('#finding-depth'),
      findingCat: q<HTMLElement>('#finding-cat'),
      findingTitle: q<HTMLElement>('#finding-title'),
      findingProse: q<HTMLElement>('#finding-prose'),
      findingCoord: q<HTMLElement>('#finding-coord'),
      findingFoot: q<HTMLElement>('#finding-foot'),
      scrim: q<HTMLDivElement>('#scrim'),
      almanac: q<HTMLElement>('#almanac'),
      almanacClose: q<HTMLButtonElement>('#almanac-close'),
      almanacProgressText: q<HTMLElement>('#almanac-progress-text'),
      almanacProgressFill: q<HTMLElement>('#almanac-progress-fill'),
      entries: q<HTMLElement>('#entries'),
      secretNote: q<HTMLElement>('#secret-note'),
      btnKeepsake: q<HTMLButtonElement>('#btn-keepsake'),
      btnNew: q<HTMLButtonElement>('#btn-new'),
      keepsake: q<HTMLElement>('#keepsake'),
      keepsakeTitle: q<HTMLElement>('#keepsake-title'),
      keepsakeName: q<HTMLElement>('#keepsake-name'),
      keepsakeDesc: q<HTMLElement>('#keepsake-desc'),
      keepsakeMeta: q<HTMLElement>('#keepsake-meta'),
      keepsakeClose: q<HTMLButtonElement>('#keepsake-close'),
      poster: q<HTMLCanvasElement>('#poster'),
      btnDownload: q<HTMLButtonElement>('#btn-download'),
      btnCopy: q<HTMLButtonElement>('#btn-copy'),
      btnKeepExploring: q<HTMLButtonElement>('#btn-keep-exploring'),
      toast: q<HTMLElement>('#toast'),
    };
  }

  private async waitForFonts() {
    if (!document.fonts) return;
    try {
      const specs = [
        '400 40px "Fraunces Variable"',
        'italic 400 40px "Fraunces Variable"',
        '500 14px "Manrope Variable"',
        '400 12px "JetBrains Mono"',
        '600 12px "JetBrains Mono"',
      ];
      await Promise.race([
        Promise.all(specs.map((s) => document.fonts.load(s, 'The Drowned Almanac 0123456789'))).then(() => document.fonts.ready),
        new Promise((resolve) => window.setTimeout(resolve, 1800)),
      ]);
    } catch {
      /* fall back to system fonts gracefully */
    }
  }

  private loadInitialState(): SavedState {
    const saved = readSaved();
    const params = new URLSearchParams(window.location.search);
    const chartParam = sanitizeSeed(params.get('chart'));
    const foundParam = params.get('found');
    const shared = foundParam !== null;

    let seed = chartParam ?? saved?.seed ?? randomSeed();
    if (!sanitizeSeed(seed)) seed = randomSeed();

    let found: number[] = [];
    let wake: WakeStroke[] = [];
    let marks: { nx: number; ny: number }[] = [];
    let visits = 1;
    let theme: ThemeMode = 'night';
    let soundOn = true;

    const sameAsSaved = Boolean(saved && saved.seed === seed);
    if (shared) {
      found = parseFoundParam(foundParam ?? '');
      if (sameAsSaved && saved) {
        wake = saved.wake;
        marks = saved.marks;
        theme = saved.theme;
        soundOn = saved.soundOn;
        visits = saved.visits + 1;
      }
      this.sharedLoaded = true;
      this.baseMarginal = MARGINALIA.shared;
    } else if (sameAsSaved && saved) {
      found = saved.found;
      wake = saved.wake;
      marks = saved.marks;
      theme = saved.theme;
      soundOn = saved.soundOn;
      visits = saved.visits + 1;
      const regularCount = found.filter((id) => id < 11).length;
      if (found.length === 12) {
        this.baseMarginal = 'The sea remembers you. Your chart is complete and waiting in the ledger.';
      } else if (regularCount === 11 && !found.includes(11)) {
        this.baseMarginal = MARGINALIA.secretHint;
      } else {
        this.baseMarginal = visits > 1 ? MARGINALIA.returning : MARGINALIA.welcome;
      }
    } else {
      this.baseMarginal = MARGINALIA.welcome;
    }

    if (shared && found.length === FINDINGS.length) {
      this.baseMarginal = MARGINALIA.shared;
    }

    const state: SavedState = { seed, found, wake, marks, visits, soundOn, theme };
    this.syncUrlForSeed(seed);
    return state;
  }

  private syncUrlForSeed(seed: string) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('chart', seed);
      url.searchParams.delete('found');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* history is optional */
    }
  }

  private canSaveNow() {
    this.sharedLoaded = false;
    this.saveState();
  }

  private saveState() {
    try {
      const payload: SavedState = {
        seed: this.state.seed,
        found: this.state.found,
        wake: this.state.wake,
        marks: this.state.marks,
        visits: this.state.visits,
        soundOn: this.state.soundOn,
        theme: this.state.theme,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* private mode / quota: persistence is optional */
    }
  }

  private scheduleSave() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.sharedLoaded = false;
      this.saveState();
    }, 650);
  }

  private noteInteraction() {
    this.lastInteraction = performance.now();
  }

  /* ------------------------------------------------------------------ */
  /*  Static UI                                                          */
  /* ------------------------------------------------------------------ */

  private populateStaticUi() {
    // pips
    this.els.pips.innerHTML = FINDINGS.map((f) => `<i class="${f.secret ? 'pip pip--bell' : 'pip'}" data-pip="${f.id}"></i>`).join('');
    // tide line
    const moon = moonPhase(new Date());
    this.els.tide.textContent = `${moon.glyph} ${moon.name} · Tide ${moon.rising ? 'rising' : 'falling'}`;
    // button labels
    this.updateSoundUi();
    this.updateThemeUi();
  }

  private updateSoundUi() {
    const on = this.state.soundOn;
    this.els.btnSound.setAttribute('aria-pressed', String(on));
    this.els.btnSound.classList.toggle('is-muted', !on);
    this.els.soundLabel.textContent = on ? 'Sound' : 'Muted';
    this.els.btnSound.title = on ? 'Sound — silence the choir (M)' : 'Sound is sleeping — wake it (M)';
  }

  private updateThemeUi() {
    const proof = this.state.theme === 'proof';
    this.els.btnProof.setAttribute('aria-pressed', String(proof));
    this.els.proofLabel.textContent = proof ? 'Night' : 'Proof';
    this.els.btnProof.title = proof ? "Working chart — return to night (P)" : "Reader's Proof — turn the page (P)";
  }

  private applyThemeDom(mode: ThemeMode) {
    document.documentElement.dataset.theme = mode;
    this.root.dataset.theme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'proof' ? '#eadfc6' : '#041114');
  }

  private updateCoordsFromPointer() {
    const { x, y } = this.sea.pointer;
    const nx = clamp(x / this.sea.W, 0, 1);
    const ny = clamp(y / this.sea.H, 0, 1);
    this.els.coords.textContent = formatCoordinate(nx, ny);
  }

  /* ------------------------------------------------------------------ */
  /*  Progress, ledger, findings                                         */
  /* ------------------------------------------------------------------ */

  private updateProgressUi() {
    const count = this.state.found.length;
    const found = new Set(this.state.found);
    this.els.foundCount.textContent = String(count);
    this.els.gaugeLabel.textContent = `${count} / 12`;
    this.els.btnLog.setAttribute('aria-label', `Open the Almanac, ${count} of 12 soundings surfaced`);
    for (const pip of Array.from(this.els.pips.querySelectorAll<HTMLElement>('.pip'))) {
      const id = Number(pip.dataset.pip);
      pip.classList.toggle('is-found', found.has(id));
      pip.classList.toggle('is-bell', id === 11);
    }
    this.els.almanacProgressText.textContent =
      count === 12
        ? 'All twelve soundings surfaced · the chart is awake'
        : `${count} of XII soundings surfaced · ${12 - count} still sleeping`;
    this.els.almanacProgressFill.style.width = `${Math.round((count / 12) * 100)}%`;
    const complete = count === 12;
    this.els.btnKeepsake.disabled = !complete;
    this.els.btnKeepsake.textContent = complete
      ? 'Behold your chart'
      : count === 11
        ? 'One page remains'
        : 'The chart awaits all twelve';
    this.updateSecretNote();
    if (this.modal === 'almanac') this.renderEntries();
  }

  private updateSecretNote() {
    const count = this.state.found.length;
    const bell = this.state.found.includes(11);
    let note = '';
    if (bell) {
      note = count === 12 ? 'The Orpheline has answered. Every page is inked; your chart is ready to be struck.' : 'The Orpheline has answered. The bell keeps its promise.';
    } else if (count >= 8) {
      note = 'The bell keeps its name back no longer: type ORPHELINE, or knock three times upon the lighthouse light.';
    } else if (count >= 1) {
      note = 'A twelfth page lies beneath the others. The bell keeps its tongue until eight soundings are found.';
    } else {
      note = 'Twelve pages wait in the ledger. The last one has no number.';
    }
    this.els.secretNote.textContent = note;
  }

  private renderEntries() {
    const found = new Set(this.state.found);
    const count = found.size;
    const html = FINDINGS.map((f) => {
      if (found.has(f.id)) {
        return `
          <li class="entry entry--found${f.secret ? ' entry--bell' : ''}" data-entry="${f.id}">
            <span class="entry__numeral">${f.roman}</span>
            <div class="entry__body">
              <div class="entry__top">
                <h3 class="entry__title">${f.title}</h3>
                <span class="entry__depth">${f.depth}</span>
              </div>
              <p class="entry__cat">${f.category}</p>
              <p class="entry__prose">${f.prose}</p>
            </div>
          </li>`;
      }
      if (f.secret) {
        const prose =
          count >= 8
            ? 'The bell beneath the chart answers to her name: <em>Orpheline</em>. Or knock three times upon the lighthouse light.'
            : 'Something is written here in a hand the lamp cannot yet read.';
        return `
          <li class="entry entry--sleeping entry--bell" data-entry="${f.id}">
            <span class="entry__numeral">${f.roman}</span>
            <div class="entry__body">
              <div class="entry__top">
                <h3 class="entry__title">A page with no number</h3>
                <span class="entry__depth">${count >= 8 ? 'listening' : '—'}</span>
              </div>
              <p class="entry__cat">${f.category}</p>
              <p class="entry__prose">${prose}</p>
            </div>
          </li>`;
      }
      return `
        <li class="entry entry--sleeping" data-entry="${f.id}">
          <span class="entry__numeral">${f.roman}</span>
          <div class="entry__body">
            <div class="entry__top">
              <h3 class="entry__title">Still beneath the chart</h3>
              <span class="entry__depth">—</span>
            </div>
            <p class="entry__cat">Sounding No. ${f.roman} · not yet surfaced</p>
            <p class="entry__prose">No line has found this page. The needle leans toward where it sleeps.</p>
          </div>
        </li>`;
    }).join('');
    this.els.entries.innerHTML = html;
  }

  private showFinding(site: Site) {
    this.els.findingNo.textContent = `Sounding No. ${site.def.roman}`;
    this.els.findingDepth.textContent = site.def.depth;
    this.els.findingCat.textContent = site.def.category;
    this.els.findingTitle.textContent = site.def.title;
    this.els.findingProse.textContent = site.def.prose;
    this.els.findingCoord.textContent = site.secret ? 'The heart of the chart' : site.coord;
    this.els.findingFoot.textContent = site.secret ? 'The bell has answered' : 'Entered into the Almanac';
    this.els.finding.dataset.open = 'true';
    window.clearTimeout(this.findingTimer);
    this.findingTimer = window.setTimeout(() => this.dismissFinding(), site.secret ? 11000 : 8500);
  }

  private dismissFinding() {
    this.els.finding.dataset.open = 'false';
    window.clearTimeout(this.findingTimer);
  }

  private sayLock(text: string, ms = 3200) {
    this.lockedText = text;
    this.lockedUntil = performance.now() + ms;
  }

  private setMarginaliaImmediate(text: string) {
    this.currentMarg = text;
    this.els.marginalia.textContent = text;
    this.els.marginalia.classList.remove('is-swapping');
  }

  private renderMarginalia(text: string) {
    if (text === this.currentMarg) return;
    this.currentMarg = text;
    window.clearTimeout(this.margTimer);
    this.els.marginalia.classList.add('is-swapping');
    this.margTimer = window.setTimeout(() => {
      this.els.marginalia.textContent = text;
      this.els.marginalia.classList.remove('is-swapping');
    }, 150);
  }

  /* ------------------------------------------------------------------ */
  /*  Events                                                             */
  /* ------------------------------------------------------------------ */

  /** Register a listener together with its remover so `destroy()` leaves nothing behind. */
  private listen<E extends Event>(
    target: EventTarget,
    type: string,
    listener: (event: E) => void,
    options?: boolean | AddEventListenerOptions,
  ) {
    const fn = listener as EventListener;
    target.addEventListener(type, fn, options);
    this.cleanups.push(() => target.removeEventListener(type, fn, options));
  }

  private bindEvents() {
    const { canvas } = this.els;
    this.listen<PointerEvent>(canvas, 'pointerdown', (e) => this.onCanvasPointerDown(e));
    this.listen<MouseEvent>(canvas, 'dblclick', (e) => this.onCanvasDoubleClick(e));
    this.listen<Event>(canvas, 'contextmenu', (e) => e.preventDefault());
    this.listen<PointerEvent>(window, 'pointermove', (e) => this.onPointerMove(e), { passive: true });
    this.listen<PointerEvent>(window, 'pointerup', (e) => this.onPointerUp(e));
    this.listen<PointerEvent>(window, 'pointercancel', (e) => this.onPointerUp(e));
    this.listen<KeyboardEvent>(window, 'keydown', (e) => this.onKeyDown(e));
    this.listen<KeyboardEvent>(window, 'keyup', (e) => this.onKeyUp(e));
    this.listen<Event>(window, 'resize', () => this.onResize());
    this.listen<MouseEvent>(document.documentElement, 'mouseleave', () => this.sea.setPointerVisible(false));
    this.listen<FocusEvent>(window, 'blur', () => {
      this.cancelHold(true);
      this.sea.setPointerVisible(false);
    });

    this.listen<MouseEvent>(this.els.btnProof, 'click', () => {
      this.audio.unlockIfOn(this.state.soundOn);
      void this.toggleTheme('button');
    });
    this.listen<MouseEvent>(this.els.btnSound, 'click', () => this.toggleSound());
    this.listen<MouseEvent>(this.els.btnLog, 'click', () => {
      this.audio.unlockIfOn(this.state.soundOn);
      this.openAlmanac();
    });
    this.listen<MouseEvent>(this.els.findingClose, 'click', () => {
      this.audio.click(0.9);
      this.dismissFinding();
    });
    this.listen<MouseEvent>(this.els.scrim, 'click', () => this.closeModal());
    this.listen<MouseEvent>(this.els.almanacClose, 'click', () => this.closeModal());
    this.listen<PointerEvent>(this.els.almanac, 'pointerdown', () => this.audio.unlockIfOn(this.state.soundOn), {
      passive: true,
    });
    this.listen<MouseEvent>(this.els.btnKeepsake, 'click', () => {
      this.audio.click(1.05);
      this.openKeepsake();
    });
    this.listen<MouseEvent>(this.els.btnNew, 'click', () => this.onNewChartClick());
    this.listen<MouseEvent>(this.els.keepsakeClose, 'click', () => this.closeModal());
    this.listen<MouseEvent>(this.els.btnKeepExploring, 'click', () => this.closeModal());
    this.listen<MouseEvent>(this.els.btnDownload, 'click', () => this.downloadPoster());
    this.listen<MouseEvent>(this.els.btnCopy, 'click', () => void this.copyShareLink());
    this.listen<PointerEvent>(this.els.keepsake, 'pointerdown', (e) => {
      if (e.target === this.els.keepsake) this.closeModal();
    });

    // A key press counts as the visitor's first gesture; wake the choir if sound is on.
    this.listen<KeyboardEvent>(
      window,
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (this.state.soundOn) this.audio.unlock();
      },
      { capture: true },
    );

    this.listen<Event>(document, 'visibilitychange', () => {
      const hidden = document.hidden;
      this.audio.setPageVisible(!hidden);
      if (hidden) {
        this.cancelHold(true);
        this.sea.setPointerVisible(false);
      }
    });
  }

  private canvasPoint(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.els.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private targetRadius(): number {
    return clamp(Math.min(this.sea.W, this.sea.H) * 0.075, 44, 64);
  }

  private nearestUnfoundSite(x: number, y: number, radius: number): Site | null {
    let best: Site | null = null;
    let bestD = radius;
    for (const s of this.sea.sites) {
      if (s.secret || this.state.found.includes(s.id)) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private updateHover(x: number, y: number) {
    const hit = this.nearestUnfoundSite(x, y, this.targetRadius() * 1.03);
    const id = hit ? hit.id : null;
    if (id !== this.hoverSiteId) {
      this.hoverSiteId = id;
      this.sea.setHoverSite(id);
    }
  }

  private onCanvasPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const { x, y } = this.canvasPoint(e);
    this.audio.unlockIfOn(this.state.soundOn);
    this.noteInteraction();
    this.sea.pointerDown = true;
    this.sea.setPointerFromEvent(x, y, true, e.pointerType === 'touch');
    this.updateCoordsFromPointer();
    // Touch keep the page calm — no phantom focus ring on a canvas that has no
    // keyboard need yet. Mouse/pen focus prepares the arrow/Space passage;
    // keyboard visitors reach the canvas with Tab.
    if (e.pointerType !== 'touch') {
      try {
        this.els.canvas.focus({ preventScroll: true });
      } catch {
        /* focus is best-effort */
      }
    }
    try {
      this.els.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture can fail on some synthetic events */
    }

    // A knock on the lighthouse tower.
    const lh = this.sea.layout.lighthouse;
    const knockR = this.sea.layout.mobile ? 42 : 46;
    if (Math.hypot(x - lh.lampX, y - lh.lampY) < knockR) {
      this.registerKnock();
      return;
    }

    if (this.hold) return;
    this.dismissFinding();
    this.startHold(x, y, e.pointerId, e.pointerType || 'mouse');
  }

  private onPointerMove(e: PointerEvent) {
    if (this.modal !== 'none' || this.transitioning) return;
    const { x, y } = this.canvasPoint(e);
    const W = this.sea.W;
    const H = this.sea.H;
    const inside = x >= 0 && x <= W && y >= 0 && y <= H;
    if (!inside && this.activePointerId === null) return;

    const targetEl = e.target as Element | null;
    const overUi =
      !this.hold &&
      Boolean(
        targetEl &&
          typeof targetEl.closest === 'function' &&
          targetEl.closest('button, a, summary, details, .almanac, .keepsake, .finding__close'),
      );

    this.sea.setPointerFromEvent(x, y, true, e.pointerType === 'touch');
    this.sea.setPointerVisible(!overUi);
    this.noteInteraction();
    this.updateCoordsFromPointer();
    if (overUi) {
      if (this.hoverSiteId !== null) {
        this.hoverSiteId = null;
        this.sea.setHoverSite(null);
      }
    } else {
      this.updateHover(x, y);
    }

    if (this.hold) {
      if (Math.hypot(x - this.hold.x, y - this.hold.y) > 34) {
        this.cancelHold(false);
      }
    }

    // Wake: every deliberate movement leaves a little phosphorescence.
    const isTouch = e.pointerType === 'touch';
    if (inside && !overUi && (!isTouch || this.activePointerId !== null) && !this.overDecor(x, y)) {
      this.recordWake(x / W, y / H);
    }
  }

  /** The masthead, open finding card and footer are furniture, not water: no wake there. */
  private overDecor(x: number, y: number): boolean {
    const footerTop = window.innerHeight - 94;
    if (y > footerTop) return true;
    const masthead = this.root.querySelector('.masthead');
    if (masthead) {
      const r = masthead.getBoundingClientRect();
      if (x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 14) return true;
    }
    if (this.els.finding.dataset.open === 'true') {
      const r = this.els.finding.getBoundingClientRect();
      if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) return true;
    }
    return false;
  }

  private onPointerUp(e: PointerEvent) {
    this.sea.pointerDown = false;
    if (this.hold && this.hold.pointerId === e.pointerId) {
      const now = performance.now();
      const elapsed = now - this.hold.startTime;
      if (elapsed >= this.hold.duration) {
        this.completeHold();
      } else {
        this.audio.plumbCancel();
        if (elapsed > 240) this.sayLock(MARGINALIA.interrupted, 1800);
        this.clearHoldState();
      }
    }
    if (e.pointerType === 'touch') {
      this.activePointerId = null;
      this.wakeStrokeIndex = -1;
      this.lastWakeTime = 0;
      // A lifted finger should not leave a phantom lantern reticle on the chart.
      this.sea.setPointerVisible(false);
    }
  }

  private onCanvasDoubleClick(e: MouseEvent) {
    if (this.modal !== 'none' || this.transitioning) return;
    const { x, y } = this.canvasPoint(e);
    const nx = clamp(x / this.sea.W, 0, 1);
    const ny = clamp(y / this.sea.H, 0, 1);
    if (this.state.marks.length >= 24) this.state.marks.shift();
    this.state.marks.push({ nx, ny });
    this.sea.setMarks(this.state.marks);
    this.sea.ripple(x, y, { count: 2, maxR: 86, warm: true, strong: false, dur: 1.2 });
    this.audio.unlockIfOn(this.state.soundOn);
    this.audio.mark();
    this.sayLock(MARGINALIA.mark, 3200);
    this.noteInteraction();
    this.sharedLoaded = false;
    this.saveState();
  }

  private startHold(x: number, y: number, pointerId: number, pointerType: string) {
    const isTouch = pointerType === 'touch';
    const hit = this.nearestUnfoundSite(x, y, this.targetRadius());
    this.hold = {
      pointerId,
      x,
      y,
      startX: x,
      startY: y,
      startTime: performance.now(),
      duration: isTouch ? HOLD_MS_TOUCH : HOLD_MS_MOUSE,
      targetId: hit ? hit.id : null,
      nextTick: 0.14,
      pointerType,
    };
    this.activePointerId = pointerId;
    this.hoverSiteId = null;
    this.sea.setHoverSite(null);
    this.sea.setHold({ active: true, x, y, progress: 0, targetId: this.hold.targetId });
    this.audio.unlockIfOn(this.state.soundOn);
    this.audio.plumbStart();
    this.sea.ripple(x, y, {
      count: 2,
      maxR: hit ? 110 : 78,
      warm: Boolean(hit),
      strong: false,
      dur: 1.25,
    });
    if (hit) this.sea.ripple(hit.x, hit.y, { count: 1, maxR: 44, warm: true, strong: false, dur: 1.0 });
  }

  private startKeyboardHold() {
    if (this.hold) return;
    this.dismissFinding();
    this.startHold(this.sea.pointer.x, this.sea.pointer.y, -1, 'keyboard');
    this.keyboardHold = true;
    this.audio.unlockIfOn(this.state.soundOn);
  }

  private clearHoldState() {
    this.hold = null;
    this.keyboardHold = false;
    this.activePointerId = null;
    this.sea.setHold(null);
  }

  private cancelHold(silent: boolean) {
    if (!this.hold) {
      this.keyboardHold = false;
      return;
    }
    const elapsed = performance.now() - this.hold.startTime;
    this.audio.plumbCancel();
    this.clearHoldState();
    if (!silent && elapsed > 240) this.sayLock(MARGINALIA.interrupted, 1700);
  }

  private completeHold() {
    if (!this.hold) return;
    const targetId = this.hold.targetId;
    const { x, y } = this.hold;
    this.clearHoldState();
    if (targetId !== null) {
      this.unlockSite(targetId);
    } else {
      this.audio.emptyAnswer();
      this.sea.ripple(x, y, {
        count: 3,
        maxR: clamp(Math.min(this.sea.W, this.sea.H) * 0.24, 110, 230),
        warm: false,
        strong: true,
        dur: 1.75,
      });
      const line = EMPTY_SOUNDINGS[Math.floor(Math.random() * EMPTY_SOUNDINGS.length)];
      this.sayLock(line, 4200);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Wake                                                               */
  /* ------------------------------------------------------------------ */

  private recordWake(nx: number, ny: number) {
    if (this.modal !== 'none') return;
    const now = performance.now();
    let stroke = this.state.wake[this.wakeStrokeIndex];
    if (!stroke || now - this.lastWakeTime > 1000 || stroke.pts.length >= 130) {
      if (this.state.wake.length >= 78) return; // keep the wake bounded
      this.state.wake.push({ pts: [] });
      this.wakeStrokeIndex = this.state.wake.length - 1;
      stroke = this.state.wake[this.wakeStrokeIndex];
    }
    const prev = stroke.pts.length ? stroke.pts[stroke.pts.length - 1] : null;
    if (prev) {
      const dx = (nx - prev[0]) * this.sea.W;
      const dy = (ny - prev[1]) * this.sea.H;
      if (Math.hypot(dx, dy) < 7) {
        this.lastWakeTime = now;
        return;
      }
    }
    stroke.pts.push([nx, ny]);
    this.sea.appendWake(this.wakeStrokeIndex, prev, [nx, ny]);
    this.lastWakeTime = now;
    this.sharedLoaded = false;
    this.scheduleSave();
  }

  /* ------------------------------------------------------------------ */
  /*  Discoveries                                                        */
  /* ------------------------------------------------------------------ */

  private unlockSite(id: number, opts: { fromBell?: boolean } = {}) {
    if (this.state.found.includes(id)) return;
    const site = this.sea.sites.find((s) => s.id === id);
    if (!site) return;
    this.state.found.push(id);
    this.sea.setFound(this.state.found, true);
    if (!opts.fromBell) this.audio.chime(id);
    this.showFinding(site);
    this.hoverSiteId = null;
    this.sea.setHoverSite(null);
    this.noteInteraction();

    const count = this.state.found.length;
    this.updateProgressUi();
    this.sharedLoaded = false;
    this.saveState();

    if (count === 12) {
      this.baseMarginal = MARGINALIA.complete;
      this.sayLock(MARGINALIA.complete, 9000);
    } else if (id === 11) {
      this.sayLock('The Orpheline has answered. The rest of the chart is still asleep.', 6400);
    } else if (count === 11) {
      this.baseMarginal = MARGINALIA.secretHint;
      this.sayLock(MARGINALIA.progress11, 10000);
    } else if (count === 8) {
      this.sayLock(MARGINALIA.progress8, 5400);
    } else if (count === 4) {
      this.sayLock(MARGINALIA.progress4, 5200);
    } else {
      this.sayLock(MARGINALIA.found[(count + id) % MARGINALIA.found.length], 4800);
    }

    if (count === 12) {
      window.setTimeout(() => this.audio.complete(), opts.fromBell ? 1500 : 350);
      window.clearTimeout(this.completionTimer);
      this.completionTimer = window.setTimeout(
        () => {
          if (this.modal === 'none' && this.state.found.length === 12) this.openKeepsake();
        },
        opts.fromBell ? 3500 : 2900,
      );
    }
  }

  private registerKnock() {
    const lh = this.sea.layout.lighthouse;
    const now = performance.now();
    this.knocks = this.knocks.filter((t) => now - t < 3400);
    this.knocks.push(now);
    const n = this.knocks.length;
    this.audio.knock(n - 1);
    this.sea.ripple(lh.lampX, lh.lampY, { count: 1, maxR: 78, warm: true, strong: false, dur: 1.15 });
    if (this.state.found.includes(11)) {
      if (n >= 3) {
        this.knocks = [];
        this.triggerBell('knock');
      } else {
        this.sayLock(n === 1 ? MARGINALIA.knock1 : MARGINALIA.knock2, 2200);
      }
      return;
    }
    if (n === 1) {
      this.sayLock(MARGINALIA.knock1, 2600);
    } else if (n === 2) {
      this.sayLock(MARGINALIA.knock2, 2600);
    } else {
      this.knocks = [];
      this.triggerBell('knock');
    }
  }

  private triggerBell(source: 'name' | 'knock') {
    const secret = this.sea.sites.find((s) => s.secret);
    if (!secret) return;
    const has = this.state.found.includes(11);
    if (has) {
      const now = performance.now();
      if (now < this.bellEchoCooldownUntil) return;
      this.bellEchoCooldownUntil = now + 3600;
      this.audio.unlockIfOn(this.state.soundOn);
      this.audio.bellEcho();
      this.sea.ripple(secret.x, secret.y, {
        count: 4,
        maxR: clamp(Math.min(this.sea.W, this.sea.H) * 0.42, 160, 380),
        warm: true,
        strong: true,
        dur: 2.4,
      });
      this.sayLock(
        source === 'name'
          ? 'The Orpheline rings once, in case you needed reminding.'
          : 'The bell answers from below, in case you needed reminding.',
        4200,
      );
      return;
    }
    this.audio.unlockIfOn(this.state.soundOn);
    this.audio.bell();
    this.sea.beginBell();
    this.unlockSite(11, { fromBell: true });
  }

  /* ------------------------------------------------------------------ */
  /*  Keyboard                                                           */
  /* ------------------------------------------------------------------ */

  private accumulateSecret(letter: string): boolean {
    const ch = letter.toLowerCase();
    const target = SECRET_NAME[this.secretProgress];
    if (ch === target) {
      this.secretProgress++;
      window.clearTimeout(this.secretResetTimer);
      this.secretResetTimer = window.setTimeout(() => {
        this.secretProgress = 0;
      }, 3600);
      if (this.secretProgress >= SECRET_NAME.length) {
        this.secretProgress = 0;
        window.clearTimeout(this.secretResetTimer);
        this.triggerBell('name');
      }
      return true;
    }
    // Start a fresh attempt if this letter could be the first of her name.
    this.secretProgress = ch === SECRET_NAME[0] ? 1 : 0;
    if (this.secretProgress > 0) {
      window.clearTimeout(this.secretResetTimer);
      this.secretResetTimer = window.setTimeout(() => {
        this.secretProgress = 0;
      }, 3600);
    }
    return false;
  }

  private onKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    const inEditable = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));

    // Escape closes whatever is open.
    if (e.key === 'Escape') {
      if (this.modal !== 'none') {
        e.preventDefault();
        this.closeModal();
      } else if (this.hold) {
        e.preventDefault();
        this.cancelHold(true);
      } else if (this.els.finding.dataset.open === 'true') {
        e.preventDefault();
        this.dismissFinding();
      }
      return;
    }

    if (this.modal !== 'none') {
      if (e.key === 'Tab') {
        this.trapFocus(e, this.modal === 'almanac' ? this.els.almanac : this.els.keepsake);
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && e.key.length === 1 && /[a-zA-Z]/.test(e.key)) {
        // Even in the ledger, saying her name works.
        this.accumulateSecret(e.key);
      }
      return;
    }

    if (inEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const activeIsCanvas = document.activeElement === this.els.canvas;
    if (activeIsCanvas) {
      const step = e.shiftKey ? 84 : 42;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      if (dx !== 0 || dy !== 0) {
        e.preventDefault();
        const nx = clamp(this.sea.pointer.x + dx, 24, this.sea.W - 24);
        const ny = clamp(this.sea.pointer.y + dy, 24, this.sea.H - 24);
        this.audio.unlockIfOn(this.state.soundOn);
        this.noteInteraction();
        this.sea.setPointerFromEvent(nx, ny, true, false);
        this.updateCoordsFromPointer();
        this.updateHover(nx, ny);
        this.recordWake(nx / this.sea.W, ny / this.sea.H);
        return;
      }
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) this.startKeyboardHold();
        return;
      }
    }

    if (e.repeat) return;
    if (e.key.length === 1 && /[a-zA-Z]/.test(e.key)) {
      // Feed the secret first; if the letter belongs to ORPHELINE, it must not
      // also trigger the single-letter shortcut (p / l are both in her name).
      const wasProgress = this.secretProgress;
      const consumed = this.accumulateSecret(e.key);
      if (consumed && (wasProgress > 0 || e.key.toLowerCase() === SECRET_NAME[0])) {
        // If a complete prefix was advanced, suppress shortcut handling. A lone 'p'/'l'
        // still falls through below because accumulateSecret returned false for them.
        e.preventDefault();
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower === 'p') {
        e.preventDefault();
        this.audio.unlockIfOn(this.state.soundOn);
        void this.toggleTheme('key');
        return;
      }
      if (lower === 'm') {
        e.preventDefault();
        this.toggleSound();
        return;
      }
      if (lower === 'l') {
        e.preventDefault();
        this.audio.unlockIfOn(this.state.soundOn);
        this.openAlmanac();
        return;
      }
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    if ((e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') && this.keyboardHold) {
      e.preventDefault();
      if (this.hold) {
        const elapsed = performance.now() - this.hold.startTime;
        if (elapsed >= this.hold.duration) this.completeHold();
        else {
          this.audio.plumbCancel();
          this.clearHoldState();
        }
      }
      this.keyboardHold = false;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Modals                                                             */
  /* ------------------------------------------------------------------ */

  private focusable(container: HTMLElement): HTMLElement[] {
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], summary, [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  private trapFocus(e: KeyboardEvent, container: HTMLElement) {
    const items = this.focusable(container);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey) {
      if (active === first || !container.contains(active)) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (active === last || !container.contains(active)) {
      e.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  private openAlmanac() {
    if (this.modal !== 'none') return;
    this.cancelHold(true);
    this.dismissFinding();
    this.lastFocus = (document.activeElement as HTMLElement) ?? this.els.btnLog;
    this.modal = 'almanac';
    this.newChartArmedUntil = 0;
    this.resetNewChartButton();
    this.renderEntries();
    this.updateSecretNote();
    this.updateProgressUi();
    this.els.almanac.classList.add('is-open');
    this.els.almanac.setAttribute('aria-hidden', 'false');
    this.els.scrim.classList.add('is-open');
    this.audio.click(0.82);
    window.setTimeout(() => {
      if (this.modal === 'almanac') this.els.almanacClose.focus({ preventScroll: true });
    }, 90);
  }

  private openKeepsake() {
    if (this.modal === 'keepsake') return;
    if (this.state.found.length < 12) {
      this.showToast('Twelve soundings first — the chart is not finished.');
      return;
    }
    this.cancelHold(true);
    this.dismissFinding();
    const fromAlmanac = this.modal === 'almanac';
    if (!fromAlmanac) this.lastFocus = (document.activeElement as HTMLElement) ?? this.els.btnLog;
    else this.lastFocus = this.els.btnLog;
    this.modal = 'keepsake';
    this.els.almanac.classList.remove('is-open');
    this.els.almanac.setAttribute('aria-hidden', 'true');
    this.els.scrim.classList.remove('is-open');

    let renderError = false;
    try {
      const result = renderPoster(this.els.poster, {
        seed: this.state.seed,
        found: [...this.state.found],
        wake: this.state.wake,
        marks: this.state.marks,
        date: new Date(),
      });
      this.els.keepsakeName.textContent = result.name;
      this.els.keepsakeDesc.textContent =
        'Twelve soundings surfaced. Here is the sea as it remembers you: your wake, your constellation, your twelve stars — hand-tinted and struck in ink on rag paper.';
      this.els.keepsakeMeta.textContent = `Charted ${result.dateLabel} · ${result.moonName} · Seed ${this.state.seed.toUpperCase()}`;
      this.els.poster.setAttribute(
        'aria-label',
        `Hand-tinted printed chart titled ${result.name}, showing twelve constellation stars and your wake`,
      );
    } catch {
      renderError = true;
    }

    this.els.keepsake.classList.add('is-open');
    this.els.keepsake.setAttribute('aria-hidden', 'false');
    if (renderError) this.showToast('The printing press jammed — try opening the chart again.');
    window.setTimeout(() => {
      if (this.modal === 'keepsake') {
        (renderError ? this.els.keepsakeClose : this.els.btnDownload).focus({ preventScroll: true });
      }
    }, 110);
  }

  private closeModal() {
    if (this.modal === 'none') return;
    const wasKeepsake = this.modal === 'keepsake';
    this.modal = 'none';
    this.els.almanac.classList.remove('is-open');
    this.els.almanac.setAttribute('aria-hidden', 'true');
    this.els.keepsake.classList.remove('is-open');
    this.els.keepsake.setAttribute('aria-hidden', 'true');
    this.els.scrim.classList.remove('is-open');
    this.audio.click(0.72);
    try {
      const target = this.lastFocus && document.contains(this.lastFocus) ? this.lastFocus : this.els.btnLog;
      target.focus({ preventScroll: true });
    } catch {
      /* noop */
    }
    if (wasKeepsake) this.noteInteraction();
  }

  /* ------------------------------------------------------------------ */
  /*  Keepsake actions                                                   */
  /* ------------------------------------------------------------------ */

  private downloadPoster() {
    try {
      this.els.poster.toBlob((blob) => {
        if (!blob) {
          this.showToast('The press jammed. Try again.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `drowned-almanac-${this.state.seed}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1800);
        this.showToast('The chart is yours to keep.');
      }, 'image/png');
    } catch {
      this.showToast('The press jammed. Try again.');
    }
  }

  private shareUrl(): string {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('chart', this.state.seed);
    const sorted = [...this.state.found].sort((a, b) => a - b);
    url.searchParams.set('found', sorted.join('.'));
    url.hash = '';
    return url.toString();
  }

  private async copyShareLink() {
    const text = this.shareUrl();
    const ok = await this.copyText(text);
    if (window.location.protocol === 'file:') {
      // The single-file offline edition has no web address to send; the chart
      // file itself is the keepsake to pass along.
      this.showToast('Offline edition — send this HTML file itself to share the chart.');
      return;
    }
    if (ok) this.showToast('Link copied. Send it across the water.');
    else this.showToast('The clipboard is guarded — select the link from the address bar.');
  }

  private async copyText(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      /* fall through to the legacy path */
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  private resetNewChartButton() {
    this.els.btnNew.classList.remove('is-armed');
    this.els.btnNew.textContent = 'Turn the page';
  }

  private onNewChartClick() {
    this.audio.click(1);
    const now = performance.now();
    if (now > this.newChartArmedUntil) {
      this.newChartArmedUntil = now + 3800;
      this.els.btnNew.classList.add('is-armed');
      this.els.btnNew.textContent = 'Turn the page — surely?';
      this.showToast('This lets the old chart sink. Click again to turn the page.');
      return;
    }
    this.startNewChart();
  }

  private startNewChart() {
    this.newChartArmedUntil = 0;
    this.resetNewChartButton();
    this.els.toast.classList.remove('is-visible');
    window.clearTimeout(this.toastTimer);
    this.cancelHold(true);
    window.clearTimeout(this.completionTimer);
    this.knocks = [];
    this.secretProgress = 0;
    this.dismissFinding();
    let newSeed = randomSeed();
    while (newSeed === this.state.seed) newSeed = randomSeed();
    this.state.seed = newSeed;
    this.state.found = [];
    this.state.wake = [];
    this.state.marks = [];
    this.state.visits = 1;
    this.wakeStrokeIndex = -1;
    this.lastWakeTime = 0;
    this.hoverSiteId = null;
    this.bellEchoCooldownUntil = 0;
    this.sea.setHoverSite(null);
    this.sea.setSeed(newSeed);
    this.sea.clearWake();
    this.sea.setMarks([]);
    this.sea.setFound([], false);
    this.baseMarginal = MARGINALIA.newChart;
    this.noteInteraction();
    this.sayLock(MARGINALIA.newChart, 4200);
    this.updateProgressUi();
    this.syncUrlForSeed(newSeed);
    this.canSaveNow();
    this.closeModal();
    this.audio.pageTurn(false);
    this.recordWake(0.56, 0.56);
  }

  /* ------------------------------------------------------------------ */
  /*  Sound & theme toggles                                              */
  /* ------------------------------------------------------------------ */

  private toggleSound() {
    this.state.soundOn = !this.state.soundOn;
    this.audio.setEnabled(this.state.soundOn);
    this.updateSoundUi();
    this.sharedLoaded = false;
    this.saveState();
    this.showToast(
      this.state.soundOn ? 'Sound wakes. The sea clears its throat.' : 'Sound sleeps. Only the chart remains.',
    );
  }

  private async toggleTheme(source: 'button' | 'key' | 'debug') {
    if (this.transitioning) return;
    const dest: ThemeMode = this.state.theme === 'night' ? 'proof' : 'night';
    this.transitioning = true;
    this.noteInteraction();
    if (source !== 'debug') {
      this.audio.click(0.95);
      this.audio.unlockIfOn(this.state.soundOn);
      this.audio.pageTurn(dest === 'proof');
    }

    // Make sure both engravings are ready before the first pixel of the wipe moves.
    try {
      this.sea.prefetchOtherTheme();
    } catch {
      /* non-fatal; the wipe still switches */
    }

    if (this.reducedMotion) {
      this.applyTheme(dest);
      this.transitioning = false;
      return;
    }

    const vx = clamp(this.sea.pointer.x, 0, window.innerWidth);
    const vy = clamp(this.sea.pointer.y, 0, window.innerHeight);
    const R = Math.ceil(Math.hypot(Math.max(vx, window.innerWidth - vx), Math.max(vy, window.innerHeight - vy))) + 30;
    const from = `circle(0px at ${vx}px ${vy}px)`;
    const to = `circle(${R}px at ${vx}px ${vy}px)`;
    const veil = this.els.veil;
    veil.style.background =
      dest === 'proof'
        ? `radial-gradient(circle at ${vx}px ${vy}px, #fbf3e1 0%, #eddfc6 58%, #decaa6 100%)`
        : `radial-gradient(circle at ${vx}px ${vy}px, #0d3135 0%, #06191c 56%, #020c0e 100%)`;
    veil.style.opacity = '1';
    veil.style.clipPath = from;

    try {
      const a1 = veil.animate([{ clipPath: from }, { clipPath: to }], {
        duration: 430,
        easing: 'cubic-bezier(.6, 0, .25, 1)',
        fill: 'forwards',
      });
      try {
        await a1.finished;
      } catch {
        /* animation cancelled */
      }
      this.applyTheme(dest);
      const a2 = veil.animate([{ clipPath: to, opacity: 1 }, { clipPath: from, opacity: 1 }], {
        duration: 540,
        easing: 'cubic-bezier(.5, 0, .2, 1)',
        fill: 'forwards',
      });
      try {
        await a2.finished;
      } catch {
        /* animation cancelled */
      }
      a1.cancel();
      a2.cancel();
    } catch {
      this.applyTheme(dest);
    }
    veil.style.opacity = '0';
    veil.style.clipPath = 'circle(0px at 50% 50%)';
    this.transitioning = false;
  }

  private applyTheme(mode: ThemeMode) {
    this.state.theme = mode;
    this.applyThemeDom(mode);
    this.sea.setTheme(mode);
    this.updateThemeUi();
    this.sharedLoaded = false;
    this.saveState();
    this.sayLock(mode === 'proof' ? MARGINALIA.proofOn : MARGINALIA.proofOff, 4200);
  }

  /* ------------------------------------------------------------------ */
  /*  Toast                                                              */
  /* ------------------------------------------------------------------ */

  private showToast(text: string) {
    this.els.toast.textContent = text;
    this.els.toast.classList.add('is-visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.els.toast.classList.remove('is-visible'), 2800);
  }

  /* ------------------------------------------------------------------ */
  /*  Resize                                                             */
  /* ------------------------------------------------------------------ */

  private resizeTimer = 0;
  private onResize() {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      this.cancelHold(true);
      const { W, H } = { W: Math.round(window.innerWidth), H: Math.round(window.innerHeight) };
      // Sea derives its own CSS size from the canvas; make sure it has the new viewport.
      this.els.canvas.style.width = `${W}px`;
      this.els.canvas.style.height = `${H}px`;
      this.sea.resize();
      this.hoverSiteId = null;
      this.sea.setHoverSite(null);
      this.updateCoordsFromPointer();
    }, 140);
  }

  /* ------------------------------------------------------------------ */
  /*  UI loop                                                            */
  /* ------------------------------------------------------------------ */

  private uiLoop = () => {
    this.uiRaf = requestAnimationFrame(this.uiLoop);
    const now = performance.now();

    // 1. Holding the line: progress, ticks, auto-complete.
    if (this.hold) {
      const hold = this.hold;
      const elapsed = now - hold.startTime;
      const progress = clamp(elapsed / hold.duration, 0, 1);
      this.sea.setHold({ active: true, x: hold.x, y: hold.y, progress, targetId: hold.targetId });
      if (progress >= hold.nextTick && hold.nextTick < 0.92) {
        this.audio.depthTick(progress);
        hold.nextTick += 0.155;
      }
      if (progress >= 1) this.completeHold();
    }

    // 2. The brass needle leans toward the nearest thing still sleeping.
    this.updateNeedle();

    // 3. Contextual marginalia.
    if (now - this.lastMargTick > 70) {
      this.lastMargTick = now;
      this.updateMarginalia(now);
    }
  };

  private updateNeedle() {
    const { x, y } = this.sea.pointer;
    let target: { x: number; y: number } | null = null;
    let best = Infinity;
    for (const s of this.sea.sites) {
      if (s.secret || this.state.found.includes(s.id)) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < best) {
        best = d;
        target = s;
      }
    }
    if (!target) {
      const regularFound = this.state.found.filter((id) => id < 11).length;
      const secret = this.sea.sites.find((s) => s.secret);
      if (secret && regularFound >= 8 && !this.state.found.includes(11)) target = secret;
    }
    let targetAngle = 0; // pointing north when nothing sleeps
    if (target) {
      targetAngle = (Math.atan2(target.y - y, target.x - x) * 180) / Math.PI + 90;
    }
    this.needleAngle = dampAngle(this.needleAngle, targetAngle, 3.2, 0.035);
    this.els.needle.setAttribute('transform', `rotate(${this.needleAngle.toFixed(1)} 32 32)`);
  }

  private updateMarginalia(now: number) {
    let desired: string;
    if (this.hold) {
      desired = this.hold.targetId !== null ? MARGINALIA.hold : 'The line falls through empty water…';
    } else if (this.hoverSiteId !== null && !this.state.found.includes(this.hoverSiteId)) {
      desired = MARGINALIA.near;
    } else if (now < this.lockedUntil && this.lockedText) {
      desired = this.lockedText;
    } else if (now - this.lastInteraction > 15000) {
      const idx = Math.floor((now - this.lastInteraction - 15000) / 14000) % MARGINALIA.idle.length;
      desired = MARGINALIA.idle[idx];
    } else {
      desired = this.baseMarginal;
    }
    if (desired !== this.currentMarg) this.renderMarginalia(desired);
  }

  /* ------------------------------------------------------------------ */
  /*  Diagnostics                                                        */
  /* ------------------------------------------------------------------ */

  private debugState(): AlmanacDebugState {
    const s = this.sea;
    const lh = s.layout.lighthouse;
    return {
      seed: this.state.seed,
      found: [...this.state.found].sort((a, b) => a - b),
      theme: this.state.theme,
      soundOn: this.state.soundOn,
      modal: this.modal,
      visits: this.state.visits,
      transitioning: this.transitioning,
      audioState: this.audio.contextState,
      sites: s.sites.map((site) => ({
        id: site.id,
        title: site.def.title,
        x: site.x,
        y: site.y,
        nx: site.nx,
        ny: site.ny,
        coord: site.coord,
        secret: site.secret,
      })),
      lighthouse: { x: lh.x, y: lh.y, lampX: lh.lampX, lampY: lh.lampY },
      compass: { x: s.layout.compass.x, y: s.layout.compass.y, r: s.layout.compass.r },
      width: s.W,
      height: s.H,
    };
  }

  destroy() {
    cancelAnimationFrame(this.uiRaf);
    for (const off of this.cleanups) off();
    this.cleanups = [];
    window.clearTimeout(this.findingTimer);
    window.clearTimeout(this.toastTimer);
    window.clearTimeout(this.completionTimer);
    window.clearTimeout(this.margTimer);
    window.clearTimeout(this.saveTimer);
    window.clearTimeout(this.resizeTimer);
    window.clearTimeout(this.secretResetTimer);
    this.sea?.stop();
    void this.audio?.dispose();
  }
}

export async function bootAlmanac(root: HTMLElement): Promise<AlmanacApp> {
  const app = new AlmanacApp(root);
  await app.init();
  return app;
}
