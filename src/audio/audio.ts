/**
 * The Drowned Almanac — a tiny procedural orchestra.
 * Everything is synthesised with Web Audio; no sample files.
 * Browsers require a user gesture before sound can begin, so `unlock()` is
 * called from the first pointer/key gesture and fades in the sea.
 */

type Ctx = AudioContext;

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private dry: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private brownNoise: AudioBuffer | null = null;
  private enabled: boolean;
  private started = false;
  private ambientNodes: AudioScheduledSourceNode[] = [];
  private dropNode: { osc: OscillatorNode; gain: GainNode } | null = null;
  private beatTimer: number | null = null;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  get isStarted(): boolean {
    return this.started;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Current AudioContext state, useful for tests/diagnostics. */
  get contextState(): string {
    return this.ctx?.state ?? 'none';
  }

  /** Must be called synchronously inside a user gesture handler at least once. */
  unlockIfOn(on: boolean): void {
    if (on) this.unlock();
  }

  /** Must be called synchronously inside a user gesture handler at least once. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC: typeof AudioContext | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.buildGraph();
        this.started = true;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Audio is an enhancement; the chart must still work if it is blocked.
      this.ctx = null;
      this.started = false;
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!this.ctx || !this.master) return;
    if (on) {
      this.unlock();
      this.fadeMaster(1, 0.5);
    } else {
      this.fadeMaster(0.0001, 0.35);
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  private fadeMaster(target: number, dur: number) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), t);
    this.master.gain.exponentialRampToValueAtTime(Math.max(0.0001, target), t + dur);
  }

  /* ------------------------------------------------------------------ */
  /*  Graph                                                              */
  /* ------------------------------------------------------------------ */

  private buildGraph() {
    const ctx = this.ctx!;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 22;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.35;
    compressor.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.master.connect(compressor);

    // A clean dry bus keeps transient chimes crisp.
    this.dry = ctx.createGain();
    this.dry.gain.value = 0.9;
    this.dry.connect(this.master);

    // Procedural plate reverb: decaying filtered noise as an impulse response.
    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(2.9, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.44;
    convolver.connect(wet);
    wet.connect(this.master);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1;
    this.reverbSend.connect(convolver);

    this.whiteNoise = this.makeNoise('white', 2.5);
    this.brownNoise = this.makeNoise('brown', 7.5);
    this.startAmbient();

    if (this.enabled) this.fadeMaster(0.92, 1.6);
  }

  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const len = Math.floor(seconds * rate);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      const rng = (() => {
        let a = 0x1234567 + ch * 0x9e3779b9;
        return () => {
          a ^= a << 13;
          a ^= a >>> 17;
          a ^= a << 5;
          return ((a >>> 0) / 4294967296) * 2 - 1;
        };
      })();
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay) * (i < rate * 0.035 ? i / (rate * 0.035) : 1);
        // gently darken the tail
        lp = lp + 0.22 * (rng() - lp);
        data[i] = (rng() * 0.55 + lp * 0.75) * env;
      }
    }
    return buf;
  }

  private makeNoise(kind: 'white' | 'brown', seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(seconds * ctx.sampleRate);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    let seed = 0x51f15eed;
    const rand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) / 4294967296) * 2 - 1;
    };
    for (let i = 0; i < len; i++) {
      const w = rand();
      if (kind === 'white') {
        data[i] = w * 0.7;
      } else {
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.2;
      }
    }
    // Smooth loop seam for the brown noise bed.
    if (kind === 'brown') {
      const fade = Math.floor(ctx.sampleRate * 0.25);
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        data[i] = data[i] * k + data[len - fade + i] * (1 - k);
      }
    }
    return buf;
  }

  private startAmbient() {
    const ctx = this.ctx!;
    if (!this.master) return;

    // Sub drone on D with a gentle ninth.
    const droneBus = ctx.createGain();
    droneBus.gain.value = 0.9;
    droneBus.connect(this.dry!);
    const droneSend = ctx.createGain();
    droneSend.gain.value = 0.35;
    droneBus.connect(droneSend);
    droneSend.connect(this.reverbSend!);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    lp.Q.value = 0.4;
    lp.connect(droneBus);

    const voices: { f: number; type: OscillatorType; gain: number; detune: number }[] = [
      { f: 73.42, type: 'sine', gain: 0.085, detune: -3 },
      { f: 110.0, type: 'triangle', gain: 0.036, detune: 4 },
      { f: 146.83, type: 'sine', gain: 0.032, detune: -5 },
      { f: 164.81, type: 'sine', gain: 0.014, detune: 7 },
      { f: 220.0, type: 'sine', gain: 0.011, detune: -2 },
    ];
    for (const v of voices) {
      const osc = ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.value = v.f;
      osc.detune.value = v.detune;
      const g = ctx.createGain();
      g.gain.value = v.gain;
      // Each voice breathes slowly and out of phase with the others.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.035 + Math.random() * 0.04;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = v.gain * 0.42;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      osc.connect(g);
      g.connect(lp);
      osc.start();
      lfo.start();
      this.ambientNodes.push(osc, lfo);
    }
    // Filter breathing.
    const filterLfo = ctx.createOscillator();
    filterLfo.frequency.value = 0.05;
    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 120;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(lp.frequency);
    filterLfo.start();
    this.ambientNodes.push(filterLfo);

    // Sea swell: brown noise, slow filter and gain motion.
    if (this.brownNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.brownNoise;
      src.loop = true;
      const seaLp = ctx.createBiquadFilter();
      seaLp.type = 'lowpass';
      seaLp.frequency.value = 520;
      seaLp.Q.value = 0.6;
      const seaGain = ctx.createGain();
      seaGain.gain.value = 0.26;
      const swell = ctx.createOscillator();
      swell.frequency.value = 0.075;
      const swellAmt = ctx.createGain();
      swellAmt.gain.value = 0.1;
      swell.connect(swellAmt);
      swellAmt.connect(seaGain.gain);
      const waveLfo = ctx.createOscillator();
      waveLfo.frequency.value = 0.052;
      const waveLfoAmt = ctx.createGain();
      waveLfoAmt.gain.value = 190;
      waveLfo.connect(waveLfoAmt);
      waveLfoAmt.connect(seaLp.frequency);
      src.connect(seaLp);
      seaLp.connect(seaGain);
      seaGain.connect(this.dry!);
      const seaSend = ctx.createGain();
      seaSend.gain.value = 0.2;
      seaGain.connect(seaSend);
      seaSend.connect(this.reverbSend!);
      src.start();
      swell.start();
      waveLfo.start();
      this.ambientNodes.push(src, swell, waveLfo);
    }

    // High, dry "air" layer: very quiet white noise through a band pass.
    if (this.whiteNoise) {
      const air = ctx.createBufferSource();
      air.buffer = this.whiteNoise;
      air.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 0.55;
      const g = ctx.createGain();
      g.gain.value = 0.009;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 0.004;
      lfo.connect(lfoG);
      lfoG.connect(g.gain);
      air.connect(bp);
      bp.connect(g);
      g.connect(this.dry!);
      air.start();
      lfo.start();
      this.ambientNodes.push(air, lfo);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Primitives                                                         */
  /* ------------------------------------------------------------------ */

  private connectOut(node: AudioNode, wet: number) {
    node.connect(this.dry!);
    if (wet > 0 && this.reverbSend) {
      const send = this.ctx!.createGain();
      send.gain.value = wet;
      node.connect(send);
      send.connect(this.reverbSend);
    }
  }

  private tone(opts: {
    freq: number;
    type?: OscillatorType;
    at?: number;
    attack?: number;
    decay?: number;
    peak?: number;
    wet?: number;
    slideTo?: number;
    detune?: number;
    pan?: number;
  }): { osc: OscillatorNode; gain: GainNode } | null {
    const ctx = this.ctx;
    if (!ctx || !this.master) return null;
    const t0 = (opts.at ?? ctx.currentTime) + 0.005;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, opts.freq), t0);
    if (opts.slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + (opts.attack ?? 0.02) + (opts.decay ?? 1));
    }
    if (opts.detune) osc.detune.value = opts.detune;
    const gain = ctx.createGain();
    const peak = Math.max(0.0002, opts.peak ?? 0.08);
    const attack = opts.attack ?? 0.015;
    const decay = opts.decay ?? 1.2;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    osc.connect(gain);
    if (opts.pan !== undefined && 'createStereoPanner' in ctx) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = opts.pan;
      gain.connect(pan);
      this.connectOut(pan, opts.wet ?? 0.3);
    } else {
      this.connectOut(gain, opts.wet ?? 0.3);
    }
    osc.start(t0);
    osc.stop(t0 + attack + decay + 0.08);
    return { osc, gain };
  }

  private noise(opts: {
    at?: number;
    dur?: number;
    filter?: BiquadFilterType;
    freq?: number;
    freqTo?: number;
    q?: number;
    peak?: number;
    wet?: number;
    brown?: boolean;
    attack?: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const buf = opts.brown ? this.brownNoise : this.whiteNoise;
    if (!buf) return;
    const t0 = (opts.at ?? ctx.currentTime) + 0.003;
    const dur = opts.dur ?? 0.4;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filter ?? 'bandpass';
    filter.frequency.setValueAtTime(Math.max(30, opts.freq ?? 900), t0);
    if (opts.freqTo !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqTo), t0 + dur);
    filter.Q.value = opts.q ?? 0.8;
    const g = ctx.createGain();
    const peak = Math.max(0.0002, opts.peak ?? 0.05);
    const attack = Math.min(opts.attack ?? 0.02, dur * 0.6);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    this.connectOut(g, opts.wet ?? 0.25);
    src.start(t0, Math.random() * Math.max(0.01, buf.duration - dur - 0.1));
    src.stop(t0 + dur + 0.05);
  }

  private bellNote(freq: number, at: number, volume: number, long = 1) {
    const partials: [number, number, number][] = [
      [0.5, 0.32, 7.0],
      [1, 1, 6.2],
      [2.01, 0.46, 4.6],
      [2.76, 0.26, 3.4],
      [3.98, 0.14, 2.5],
      [5.21, 0.08, 1.8],
      [6.73, 0.045, 1.25],
    ];
    for (const [ratio, amp, decay] of partials) {
      this.tone({
        freq: freq * ratio,
        at,
        attack: ratio > 2 ? 0.004 : 0.012,
        decay: decay * long,
        peak: volume * amp,
        wet: 0.65,
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Public sound events                                                */
  /* ------------------------------------------------------------------ */

  /** A soft plumb line begins to fall. */
  plumbStart(): void {
    if (!this.ctx) return;
    if (this.dropNode) {
      try {
        this.dropNode.osc.stop();
      } catch {
        /* already stopped */
      }
      this.dropNode = null;
    }
    const res = this.tone({ freq: 190, slideTo: 86, type: 'sine', attack: 0.04, decay: 0.85, peak: 0.065, wet: 0.35 });
    if (res) this.dropNode = res;
    this.noise({ dur: 0.5, filter: 'lowpass', freq: 620, freqTo: 240, q: 0.5, peak: 0.028, wet: 0.3 });
  }

  /** A tiny depth tick while the line is sinking. progress runs 0..1. */
  depthTick(progress: number): void {
    if (!this.ctx) return;
    const freq = 760 - progress * 330;
    this.tone({ freq, type: 'sine', attack: 0.003, decay: 0.085, peak: 0.028, wet: 0.12 });
    this.noise({ dur: 0.05, filter: 'bandpass', freq: freq * 1.8, q: 1.4, peak: 0.016, wet: 0.06, attack: 0.002 });
  }

  /** The visitor let go before the line reached bottom. */
  plumbCancel(): void {
    if (!this.ctx) return;
    if (this.dropNode) {
      try {
        this.dropNode.osc.stop();
      } catch {
        /* noop */
      }
      this.dropNode = null;
    }
    this.tone({ freq: 140, slideTo: 88, type: 'sine', attack: 0.025, decay: 0.24, peak: 0.036, wet: 0.2 });
  }

  /** A sounding surfaced: one clear note, a fifth, then a halo. */
  chime(siteId: number): void {
    if (!this.ctx) return;
    const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1108.73, 1174.66];
    const root = scale[clampInt(siteId, 0, 10)];
    const now = this.ctx.currentTime;
    // warm fundamental + soft octave shimmer
    this.tone({ freq: root, at: now, attack: 0.012, decay: 2.3, peak: 0.11, wet: 0.55 });
    this.tone({ freq: root * 2.0, at: now + 0.012, attack: 0.01, decay: 1.7, peak: 0.045, wet: 0.5 });
    this.tone({ freq: root * 3.01, at: now + 0.006, attack: 0.006, decay: 1.0, peak: 0.016, wet: 0.45 });
    this.tone({ freq: root * 1.5, at: now + 0.16, attack: 0.02, decay: 1.8, peak: 0.05, wet: 0.55 });
    this.tone({ freq: root * 2.0, at: now + 0.32, attack: 0.02, decay: 2.4, peak: 0.032, wet: 0.6 });
    // a breath of high air
    this.noise({ at: now, dur: 0.9, filter: 'bandpass', freq: root * 2.4, freqTo: root * 3.2, q: 1.2, peak: 0.014, wet: 0.45, attack: 0.12 });
  }

  /** Nothing answered the line. */
  emptyAnswer(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tone({ freq: 196, at: now, attack: 0.02, decay: 0.55, peak: 0.045, wet: 0.45 });
    this.tone({ freq: 146.83, at: now + 0.13, attack: 0.02, decay: 0.8, peak: 0.04, wet: 0.5 });
    this.noise({ at: now, dur: 0.5, filter: 'lowpass', freq: 380, q: 0.5, peak: 0.022, wet: 0.35, brown: true });
  }

  /** Three knocks on the lighthouse tower. */
  knock(index: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const f = 126 + index * 9;
    this.tone({ freq: f, slideTo: f * 0.55, type: 'triangle', at: now, attack: 0.004, decay: 0.2, peak: 0.1, wet: 0.4 });
    this.tone({ freq: f * 2.3, at: now, attack: 0.002, decay: 0.08, peak: 0.03, wet: 0.25 });
    this.noise({ dur: 0.12, filter: 'bandpass', freq: 520, q: 1.4, peak: 0.05, wet: 0.25, attack: 0.003 });
  }

  /** The bell beneath the chart: one clear stroke, then every drowned bell answering. */
  bell(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.bellNote(110.0, now, 0.2, 1.15);
    this.noise({ at: now, dur: 0.22, filter: 'lowpass', freq: 1600, freqTo: 420, q: 0.6, peak: 0.12, wet: 0.75, attack: 0.005 });
    // answering bells, farther off
    this.bellNote(82.41, now + 0.72, 0.085, 1.2);
    this.bellNote(146.83, now + 1.28, 0.055, 1.1);
    this.bellNote(164.81, now + 1.92, 0.04, 1.1);
    this.bellNote(73.42, now + 2.6, 0.035, 1.25);
    // sub swell that washes under the whole event
    this.noise({ at: now, dur: 3.6, filter: 'lowpass', freq: 170, q: 0.4, peak: 0.075, wet: 0.5, brown: true, attack: 0.4 });
  }

  /** Small, high, bright note for a bell you already know. */
  bellEcho(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.bellNote(146.83, now, 0.07, 0.7);
    this.bellNote(220.0, now + 0.4, 0.035, 0.6);
  }

  /** All twelve soundings gathered: a rising chord of completion. */
  complete(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [146.83, 220.0, 293.66, 369.99, 440.0, 587.33, 739.99];
    notes.forEach((f, i) => {
      this.tone({ freq: f, at: now + i * 0.11, attack: 0.05, decay: 3.0, peak: 0.055, wet: 0.65 });
      this.tone({ freq: f * 2, at: now + i * 0.11 + 0.02, attack: 0.03, decay: 1.7, peak: 0.018, wet: 0.6 });
    });
    this.noise({ at: now, dur: 2.8, filter: 'bandpass', freq: 700, freqTo: 2400, q: 0.7, peak: 0.022, wet: 0.6, attack: 0.7 });
    this.noise({ at: now, dur: 3.4, filter: 'lowpass', freq: 160, q: 0.4, peak: 0.055, wet: 0.35, brown: true, attack: 0.5 });
  }

  /** Turning the page between night and the engraved proof. */
  pageTurn(toProof: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.noise({
      at: now,
      dur: 0.65,
      filter: 'bandpass',
      freq: toProof ? 520 : 1900,
      freqTo: toProof ? 1900 : 520,
      q: 0.7,
      peak: 0.045,
      wet: 0.25,
      attack: 0.18,
    });
    this.tone({ freq: toProof ? 587.33 : 440.0, at: now + 0.1, attack: 0.04, decay: 1.3, peak: 0.035, wet: 0.5 });
    if (toProof) this.tone({ freq: 880.0, at: now + 0.24, attack: 0.03, decay: 1.1, peak: 0.02, wet: 0.5 });
  }

  /** A tiny bright tick for a buoy mark. */
  mark(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tone({ freq: 1174.66, at: now, attack: 0.004, decay: 0.5, peak: 0.04, wet: 0.55 });
    this.tone({ freq: 1567.98, at: now + 0.05, attack: 0.004, decay: 0.4, peak: 0.022, wet: 0.5 });
  }

  /** Soft wooden/glass click for buttons and drawers. */
  click(pitch = 1): void {
    if (!this.ctx) return;
    this.tone({ freq: 520 * pitch, slideTo: 430 * pitch, type: 'triangle', attack: 0.004, decay: 0.09, peak: 0.035, wet: 0.18 });
  }

  /** Soft "knock" when the needle/secret is acknowledged. */
  hush(): void {
    if (this.ctx) this.tone({ freq: 110, attack: 0.06, decay: 1.0, peak: 0.035, wet: 0.4 });
  }

  /** Pause the choir when the tab slips out of sight; wake it when the visitor returns. */
  setPageVisible(visible: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (visible) {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      } else if (ctx.state === 'running') {
        void ctx.suspend().catch(() => undefined);
      }
    } catch {
      /* visibility pausing is a nicety, never a failure */
    }
  }

  /** Release the AudioContext (used on teardown/tests). */
  async dispose(): Promise<void> {
    if (this.beatTimer !== null) window.clearInterval(this.beatTimer);
    this.beatTimer = null;
    for (const n of this.ambientNodes) {
      try {
        n.stop();
      } catch {
        /* noop */
      }
    }
    this.ambientNodes = [];
    if (this.ctx) {
      try {
        await this.ctx.close();
      } catch {
        /* noop */
      }
      this.ctx = null;
      this.started = false;
    }
  }
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}
