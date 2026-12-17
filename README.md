# The Drowned Almanac

### A living copperplate sea chart that remembers you.

*Plate XVII · North of the Unquiet Meridian*

**Play it live:** **[ginushmal.github.io/drowned-almanac](https://ginushmal.github.io/drowned-almanac/)**

[![Deploy to GitHub Pages](https://github.com/Ginushmal/drowned-almanac/actions/workflows/deploy.yml/badge.svg)](https://github.com/Ginushmal/drowned-almanac/actions/workflows/deploy.yml)

![The Drowned Almanac — first glance](docs/screenshots/01-night.png)

> The Admiralty declared these waters empty. The engraver knew better.

---

## The idea

**The Drowned Almanac** is an interactive generative artwork, not a page about one. You arrive at night on a black, breathing copperplate chart of a sea that has been keeping notes. Your pointer carries a small lantern; a lighthouse on Lantern Rock turns its long beam toward you. Inside the light the engraving comes alive — bathymetric contours, rhumb lines, hatched water, a compass rose, sounding numbers, islands, a tiny lighthouse, a small boat, and eleven sleeping soundings marked by small breathing stars. Outside the light, the chart is only a rumour.

You sweep the lamp. You hold still to lower a sounding line. The sea answers with one of twelve lost findings, each written into the ledger and linked by a dotted gold constellation. Every movement leaves a faint phosphorescent wake. When all twelve are surfaced, the sea strikes your chart in ink: a hand-tinted poster on rag paper, ready to keep or send to another hand.

And then there is the other chart — the one the engraver sent to the printer. Press **Proof** (or `P`) and the whole world turns on the lamp: cream paper, sepia ink, hand-tinted washes, foxing, press folds, and a lantern's pool of living colour. It is the same sea, seen as a print.

Nothing is loaded from an API or image library. Every contour, wave, toner speck, bell tone and page is generated in the browser from a six-letter seed.

---

## Click & run — no server needed

Double-click **`Play The Drowned Almanac.cmd`** — or open **`The Drowned Almanac.html`** directly in any modern browser.

`The Drowned Almanac.html` is a self-contained single-file edition (about 1.2 MB): the script, stylesheet, all 17 font files, favicon, art and sound are inlined. It runs straight from `file://` — no Node, no server, no internet, no install. Just double-click and play. The Windows launcher simply opens that file in your default browser; on macOS or Linux, open the HTML file directly.

The offline edition includes the full chart, the Reader's Proof, all twelve findings, the bell, sound, your local chart memory, the poster, PNG download and sharing by passing the HTML file itself. "Copy chart link" notes that the offline file is the keepsake to send. Live `?chart=…&found=…` links come from the hosted edition below.

The same single-file build is also published at [ginushmal.github.io/drowned-almanac/The Drowned Almanac.html](https://ginushmal.github.io/drowned-almanac/The%20Drowned%20Almanac.html) if you want to download it from the web.

---

## Published free on GitHub Pages

| | |
| --- | --- |
| **Live site** | **https://ginushmal.github.io/drowned-almanac/** |
| **Source** | https://github.com/Ginushmal/drowned-almanac |
| **Hosting** | GitHub Pages (public repository, free) with HTTPS enforced |
| **Workflow** | [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) |
| **Trigger** | Every push to `main` (or manual `workflow_dispatch`) |

The workflow runs on Ubuntu with Node 24: `npm ci` → `npm test` (unit tests) → `npm run build` (the static Vite site **and** `The Drowned Almanac.html`) → upload `dist/` as the Pages artifact → deploy with the official `actions/deploy-pages` action. Vite's `base: './'` keeps every asset path relative, so the artwork works unchanged under the `/drowned-almanac/` project path. No secrets, backend or paid services are involved.

---

## Enter the chart

Requires **Node 20+** (built on Node 26, Vite 8, TypeScript 7).

```bash
npm install
npm run dev        # http://127.0.0.1:5188
```

Production:

```bash
npm run build
npm run preview    # http://127.0.0.1:4188
```

`dist/` is a static site. Fonts — Fraunces, Manrope and JetBrains Mono — are bundled locally through Fontsource; no network is touched at runtime.

---

## How to read it

| Gesture | What happens |
| --- | --- |
| **Move** your pointer / drag a finger | Sweeps the lantern pool and turns the lighthouse beam. Reveals the hand-tinted engraving and leaves a faint wake. |
| **Hold still** for a moment (press & hold, or `Space` with the chart focused) | Lowers a sounding line. Near a sleeping star, the line surfaces that finding. |
| **Watch the brass needle** (bottom centre) | It leans toward the nearest unfound sounding; the star itself glows brighter when the lamp is near. |
| **Double-click** the water | Leaves a small buoy `×` — a mark that the sea (and your next visit) will remember. |
| **Press `P`** or click **Proof** | A radial page-turn from the lamp between the working night chart and the Reader's Proof (cream paper, sepia ink, hand-tinting). |
| **Press `M`** or click **Sound** | Wakes or hushes the procedural Web Audio choir. Ambient drones begin on your first gesture; nothing is loaded as audio. |
| **Press `L`** or click **Almanac** | Opens the keeper's ledger: every finding, hints, instructions, "Turn the page" (new chart), and the keepsake. `Esc` closes it. |
| **Arrow keys** (canvas focused) | Walk the lamp; hold `Shift` for longer strides. `Space` / `Enter` lowers a sounding line. |
| **Leave it alone** | After a few seconds the lamp drifts on its own; the sea occasionally lets a small star fall. |

The counter in the top-right reads **n / XII**. The tide gauge at the bottom centre repeats that count in twelve small pips; the last pip is bell-shaped.

Your chart is yours locally: seed, findings, wake, buoys, sound and theme are kept in `localStorage` and revisited under `?chart=<seed>`. A fresh sheet gets a new seed and a new sea.

### Spoilers — the twelfth page

<details>
<summary><b>Open only if you want the trick to the last page.</b></summary>

There are eleven ordinary soundings and one page with no number. The ledger will tell you when the tide has risen far enough.

- **On a keyboard:** type `orpheline` (any case; no modifiers). The letters `p` and `l` inside her name are read as part of the name, not as shortcuts, so nothing flips or opens mid-word.
- **On a touch screen, or by choice:** knock three times on the lighthouse lantern at the top of the tower. A hollow knock answers, then the bell stirs, then the bell beneath the chart rings.

Typing her name a second time — or knocking three more times — simply rings the bell once more, in case you needed reminding. If you were reading the ledger when the bell answers, the twelfth entry re-inks itself in place; the keepsake button becomes **Behold your chart**.

The Reader's Proof also hides an acrostic: **O R P H E L I N E** is engraved around the top of the compass rim. You only have to look.

</details>

---

## What is hiding in the water

**A real engraving, generated.** The bathymetry is a seeded fBm height field shaped by four island masses and read with marching squares. Every line you see — sea contours, shoreline, land rings, rhumb web, hatch strokes, stipple dots, compass rays, the lighthouse's forty-odd parts, the tiny boat — is drawn procedurally on a cached layer. Site labels are placed by a small collision planner so names do not sit on each other, the compass, the islands or the masthead.

**Two physical states.** The working night chart lives on abyssal ink with sodium amber, verdigris and bone. The Reader's Proof lives on cream rag paper with sepia ink, Prussian-verdigris washes, vermilion corrections, foxing blooms, a vertical press fold and slightly off-register hand-tint. The transition is a radial wipe that grows from the lantern and then opens like an iris toward it.

**Twelve findings, written to be read.** The ledger holds twelve original fragments in a wry, tender, antique-modern voice: a thimble mending fish socks, a Tuesday afternoon borrowed from Whitby, a lobster census that is off by one, a sea asked for its depth that replies with a silence taking three days to arrive. The twelfth is the novel's secret; all twelve are in [`src/content.ts`](src/content.ts).

**A chart that accumulates you.** The wake is phosphorescent and persistent. Findings write themselves into a gold constellation that draws on as each new star joins the chain. Buoys persist. The lamp, the sea-rose and the margins remember.

**Sound made from nothing.** A five-voice sub-drone, brown-noise sea swell, band-passed air, a procedural convolution reverb, plucked plumb lines, depth ticks, pentatonic chimes (one note per station), a wooden knock, and a deep inharmonic bell with a half-frequency hum and four answering bells. Everything is synthesised in [`src/audio/audio.ts`](src/audio/audio.ts); the audio graph pauses when the tab is hidden and resumes when you return. Nothing plays until you make a gesture.

**The keepsake.** Finish all twelve and the sea opens a keepsake on its own: a 1600 × 1200 printed chart titled from your seed — *The Chart of Small Hours*, *The Last Warm Meridian* — with your constellation, wake, buoys, cartouche, wax-style Keeper's Seal, month and lunar phase. **Keep the chart** downloads a ~3 MB PNG rendered live in your browser. **Copy chart link** produces `?chart=<seed>&found=0.1.…`; opening that link carries a completed or partial chart into someone else's ledger.

**A few quiet behaviours.** After 7.5 seconds without input the lamp drifts on a slow Lissajous path; after 15 seconds the marginalia starts musing; after ~52 seconds a small star may fall across the sea and leave a ripple and a pool of light. Sound, reduced motion and focus are all respected.

![Reader's Proof](docs/screenshots/06-proof.png)

*The Reader's Proof at five soundings, lamp on the compass.*

---

## Gallery

| | |
| :--: | :--: |
| ![Hovering a sleeping sounding](docs/screenshots/02-hover.png) | ![Lowering a sounding line](docs/screenshots/03-holding.png) |
| *Something breathes just here.* | *The line is falling…* |
| ![A finding surfaces](docs/screenshots/04-finding.png) | ![The constellation accumulating](docs/screenshots/05-constellation.png) |
| The finding card. | Gold constellation, teal wake, six pips lit. |
| ![The bell of the Orpheline](docs/screenshots/09-bell.png) | ![The keeper's ledger](docs/screenshots/07-almanac.png) |
| The twelfth page answers. | The ledger. |
| ![The keepsake](docs/screenshots/10-keepsake.png) | ![The completed night chart](docs/screenshots/12-complete-night.png) |
| *Your chart, struck in ink.* | Complete, in the working night chart. |
| ![Completed in proof](docs/screenshots/13-complete-proof.png) | ![The keepsake in proof mode](docs/screenshots/14-keepsake-proof.png) |
| Complete, in the Reader's Proof. | The keepsake, proof-tinted. |

### The printed chart

![The Last Warm Meridian — printed chart](docs/screenshots/11-poster.png)

*The keepsake poster at full resolution (1600 × 1200), rendered from a real playthrough's seed, findings and wake.*

### In the hand

<p align="center">
  <img src="docs/screenshots/15-mobile-night.png" width="270" alt="Phone — night chart" />
  &nbsp;
  <img src="docs/screenshots/18-mobile-proof.png" width="270" alt="Phone — Reader's Proof" />
  &nbsp;
  <img src="docs/screenshots/20-mobile-keepsake.png" width="270" alt="Phone — keepsake" />
</p>

Also: [phone holding a touch sounding](docs/screenshots/16-mobile-holding.png), [phone finding card](docs/screenshots/17-mobile-finding.png), [phone ledger](docs/screenshots/19-mobile-ledger.png), [tablet 1024×768](docs/screenshots/21-tablet.png), [landscape phone 844×390](docs/screenshots/22-landscape-phone.png).

The full 22-image gallery lives in [`docs/screenshots/`](docs/screenshots). Run `npm run preview` in one terminal and `npm run gallery` in another to regenerate it from the production build.

---

## Under the hull

```
src/
  main.ts                 boot + fonts + fallback panel
  app.ts                  state, URL/localStorage, pointer & keyboard, ledger, keepsake, transitions
  content.ts              twelve findings, marginalia, empty replies, lunar phase, toponyms
  styles.css              design tokens for night & proof, layout, motion, responsive, reduced motion
  audio/
    audio.ts              the whole procedural orchestra (Web Audio only)
  chart/
    field.ts              seeded depth field, island layout, coordinate formatting
    sites.ts              deterministic sounding placement with readability exclusion zones
    palette.ts            Night + Proof chart palettes and scene colours
    chartLayer.ts         pre-rendered copperplate layer: hatching, contours, compass, lighthouse, labels
    poster.ts             1600×1200 keepsake poster, cartouche, seal, constellation, wake
  engine/
    sea.ts                canvas compositor: soft light mask, cached backdrops/sprites, wake, stars, particles, ripples, stars
  lib/
    rng.ts                xmur3, mulberry32, damping, angle helpers
    noise.ts              value noise + fBm
    contours.ts           marching squares with polyline chaining, smoothing, sampling
  ui/
    template.ts           semantic HTML template for the chart, drawer and keepsake
tests/
  unit/                   rng, noise, contours, field, sites, content  (32 tests)
  e2e/                    desktop, mobile-touch, reduced-motion/keyboard  (9 Playwright tests)
scripts/
  gallery.mjs             production gallery generator
  build-standalone.mjs    inlines build + fonts into The Drowned Almanac.html
.github/
  workflows/deploy.yml    test, build (site + single file) and deploy to GitHub Pages
The Drowned Almanac.html   click-and-run offline edition (generated by npm run build)
Play The Drowned Almanac.cmd   Windows launcher: opens the single file in your browser
docs/
  screenshots/            22 curated captures
  VERIFICATION.md         commands + evidence recorded at hand-off, including the live deployment
```

**Render pipeline.** Static chart layers are cached per theme at `min(devicePixelRatio, 1.5)`. Each frame: the mask (lamp pool + three layered beam gradients + discovery pulses) is painted to a mask canvas; the cached chart is copied and masked via `destination-in`; the backdrop (background + 18–20% ambient ghost + edge vignette) is a single cached blit; then only dynamic things are painted — wake layer, gold constellation and hidden sparks, ripples, ~82 dust particles, plumb line/reticle, lighthouse shimmer. Halos and glow sprites are pre-rendered canvases, so there is no per-particle or per-star gradient allocation. The second theme is built in idle time after first paint so the first page-turn is instant.

**State.** A single typed state object is mirrored to `localStorage` (`drowned-almanac-v1`) and to the URL (`?chart=` and, when shared from the modal, `&found=`). A shared link never overwrites a local chart merely by being opened. "Turn the page" requires a deliberate second click and rotates to a fresh seed.

**A test hook.** `window.__almanac.getState()` returns seed, findings, theme, modal, audio state, site coordinates, lighthouse and compass geometry. `window.__almanac` is used by the test suite and the gallery script for measuring rather than faking interactions; every discovery, bell, download and share link in the tests is produced through real pointer, touch, keyboard and button events.

**Why no framework.** The whole experience is one canvas with a semantic DOM overlay. Avoiding a UI framework kept the JS bundle around 132 kB (42.5 kB gzipped) and left the timing budget to artwork rather than reactivity.

---

## Verification

All commands run from the project root. If Playwright's browser build is not already on the machine, run `npx playwright install chromium` once before the e2e suite.

| Command | Result at hand-off |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npm run build` | TypeScript clean; Vite build + single-file edition; JS 131.94 kB (42.57 kB gzip), CSS 36.83 kB (10.68 kB gzip); `The Drowned Almanac.html` 1210 kB with 17 inlined font files |
| `npm test` | **32 / 32** unit tests pass across 6 files |
| `npm run test:e2e` | **10 / 10** Playwright tests pass (desktop, real touch on 390×844, reduced motion + keyboard, full no-shortcut playthrough, offline single-file edition) |
| `npm audit` | 0 vulnerabilities |
| `npm run gallery` (preview running) | 22 screenshots written to `docs/screenshots/` from the production build |

The full e2e run in this environment takes roughly 3 minutes because Playwright's default headless mode rasterises Canvas 2D in software (SwiftShader) to keep frame scheduling deterministic. On a real GPU the canvas JS work is ~2–3 ms per frame at 1440×900; see [`docs/VERIFICATION.md`](docs/VERIFICATION.md) for the detailed log.

What the tests actually prove:

- The boot state is painted (canvas sampled for tonal range), typed state is saved, and the URL is addressable by seed.
- A pointer sweep leaves a wake; hovering a sleeping star changes the marginalia; holding ~1.2 s lowers the line, surfaces the finding, shows its card, updates count/pip/ledger, starts audio, and survives a reload.
- Double-click leaves a persisted buoy.
- Reader's Proof wipes to cream paper, switches tokens and theme-color, and the single-key shortcuts (`P`, `M`, `L`, `Esc`) behave with focus trapped in the ledger.
- Three knocks on the lighthouse wake the twelfth page; typing `orpheline` while it is already found does **not** toggle Proof or open the ledger.
- A full playthrough finds all 11 regular stations via real presses, types her name, waits for the auto-opened keepsake, checks a non-blank 1600×1200 poster, downloads and validates a real PNG, copies the share link, closes/reopens through the ledger, and confirms the ledger holds 12 entries.
- Shared links restore all 12 or a partial set; "Turn the page" double-confirms; the new chart clears findings and resets the URL; an empty sounding far from every station is accepted gracefully.
- On a 390×844 handset, a real CDP touch hold works with the shorter touch duration, the finding card fits, three taps on the lighthouse ring the bell, the drawer fits the screen, the proof switches, and nothing scrolls sideways.
- Under `prefers-reduced-motion: reduce`, intro animations collapse, `Space` lowers the line at the focused canvas to surface a sounding, arrow keys walk the lamp, and Proof switches immediately.
- **Offline single-file edition:** `The Drowned Almanac.html` is opened directly via `file://`; Fraunces, Manrope and JetBrains Mono all report loaded from inlined data, a real pointer hold unlocks audio and surfaces a finding, `localStorage` persists on the file origin, Proof switches, a complete 12-finding chart opens from query params, and the keepsake poster paints at 1600 × 1200 with no console errors.

---

## Performance & accessibility notes

- **Retina is capped at 1.5× for the canvas** while DOM type stays fully native-resolution. Cached backdrops, glow sprites, pre-built theme layers and incremental wake drawing keep frame work small.
- **The lamp pool and beam are one mask**, so the soft reveal costs a pair of cached full-frame composites rather than dozens of gradient overlays. The per-frame radial bloom is limited to two small local halos.
- **Reduced motion**: no intro motion, no idle drift, no falling stars, instant theme switches, gentle fades only. The pointer still sweeps the lamp and the findings remain fully playable.
- **Keyboard path**: canvas is focusable with `aria-roledescription` and a full description; arrows walk the lamp, `Shift` strides, `Space`/`Enter` lowers the line, `P`/`M`/`L` toggle Proof/Sound/Ledger, `Esc` closes/cancels. All controls are real buttons with visible focus rings, `aria-pressed`/`aria-label` states and titles.
- **Modals**: the ledger and keepsake are labelled dialogs with focus traps, focus return to their trigger, scrim/outside-click dismissal and immediate visibility on open so focus never lands in hidden content.
- **Touch**: hit radius is at least 44 px, hold duration is 0.95 s instead of 1.15 s, the canvas suppresses browser gestures, and mobile controls stack to a compact icon/badge rail without overlapping the title.
- **No-JS fallback**: `index.html` carries a styled `<noscript>` note in the chart's voice, plus title/OG metadata and a hand-drawn-in-code SVG favicon.
- **Audio**: a first gesture unlocks context; `M` or the button silences with a ramp; the context suspends when the tab is hidden and resumes on return. If a browser blocks audio, the chart catches and continues silently.

---

## Design language

| Token | Night (working chart) | Reader's Proof |
| --- | --- | --- |
| Field | `#041114` → `#0a2b2f` | `#eadfc6` → `#f3e8d2` |
| Ink / type | `#efe6d0` bone | `#1d3332` peacock ink |
| Accent | `#f1b469` sodium amber | `#9f4b2a` vermilion |
| Secondary | `#72ddc8` verdigris | `#256c63` verdigris |
| Display | Fraunces variable, opsz 144, soft 34, `WONK` 1, italic display line | same, sepia/vermilion |
| Micro / labels | Manrope variable + JetBrains Mono 400/500/600 | same |
| Detail | glass-dark panels, 1 px ruled borders, engraved corner diamonds | rag paper, foxing, press folds, off-register washes |

Everything is vector/Canvas generated. No external images, audio, fonts CDN, analytics or network calls.

The concept, technical playbook, experience arc, lore and critical review were developed with a five-agent Paseo swarm (DeepSeek V4.1 Flash 1214 via OpenCode), then built and verified in the main session with unit tests, Playwright journeys, screenshots and performance profiling. The acrostic around the compass, the 1.1 s hold, the separate lantern/lighthouse beam, the radial proof wipe and several findings (the Thimble, the Lobster Census, the Borrowed Afternoon) came out of that swarm.

---

## Stack

Vite 8 · TypeScript 7 · Canvas 2D · Web Audio (zero samples) · Vitest 5 · Playwright 1.66 · Fontsource (Fraunces, Manrope, JetBrains Mono). No runtime dependencies beyond bundled fonts.

*Every chart is drawn once, for one visitor.*

