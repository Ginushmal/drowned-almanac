# Verification record — The Drowned Almanac

Recorded at hand-off on 17 December 2026, from `D:\MyProjects\DeepSeekLetLoose2`.

## Environment

| Tool | Version |
| --- | --- |
| OS | Windows (win32), PowerShell |
| Node | v26.13.0 |
| npm | 11.20.0 |
| Vite | 8.4.4 |
| TypeScript | 7.0.2 |
| Vitest | 5.1.2 |
| Playwright / @playwright/test | 1.66.0 (Chromium 1259; default headless uses SwiftShader) |
| Fonts | Fraunces Variable 5.3.2, Manrope Variable 5.3.2, JetBrains Mono 5.3.1 (bundled via Fontsource) |

Dependency check:

```
$ npm ls --depth=0
drowned-almanac@1.0.0
+-- @fontsource-variable/fraunces@5.3.2
+-- @fontsource-variable/manrope@5.3.2
+-- @fontsource/jetbrains-mono@5.3.1
+-- @playwright/test@1.66.0
+-- @types/node@26.6.12
+-- playwright@1.66.0
+-- typescript@7.0.2
+-- vite@8.4.4
`-- vitest@5.1.2

$ npm audit --omit=dev
found 0 vulnerabilities
```

## Final full run

Command: `npm run verify` — runs `npm run build` (which runs `tsc --noEmit` first), `npm test`, then `playwright test` against `vite preview` at `http://127.0.0.1:4188`.

### Build

```
✓ built in 418ms
dist/index.html                     1.22 kB │ gzip:  0.63 kB
dist/assets/index-D_FavndM.css     36.83 kB │ gzip: 10.68 kB
dist/assets/index-_Y_EdvTy.js     131.94 kB │ gzip: 42.57 kB
+ local font files (Fraunces / Manrope / JetBrains Mono)
[standalone] wrote The Drowned Almanac.html (1210 kB)
[standalone] wrote dist\The Drowned Almanac.html (1210 kB)
[standalone] inlined 17 font files (782 kB before base64), one stylesheet and one script.
```

TypeScript (`npx tsc --noEmit`) exits 0 with no diagnostics. `npm run build` now also regenerates the offline click-and-run edition (`scripts/build-standalone.mjs`).

### Unit tests — 32 / 32 pass

```
RUN  v5.1.2 D:/MyProjects/DeepSeekLetLoose2

Test Files  6 passed (6)
     Tests  32 passed (32)
  Duration  1.36s
```

| File | Coverage |
| --- | --- |
| `tests/unit/rng.test.ts` | xmur3 / mulberry32 determinism, salt separation, URL-safe seeds, clamp/lerp/smooth/damp, shortest-angle damping, Roman numerals |
| `tests/unit/noise.test.ts` | value noise bounds & lattice continuity, seed sensitivity, fBm range and variance, hash spread |
| `tests/unit/contours.test.ts` | marching squares on flat, circular, nested, twin-peak and edge-open fields; polyline length, sampling, smooth path tracing |
| `tests/unit/field.test.ts` | desktop/mobile layout geometry, deterministic seed fields, island/lighthouse elevation, level ordering, coordinate formatting |
| `tests/unit/sites.test.ts` | 11 stations + hidden bell, deterministic across seeds, reading order, spacing, safe rectangle, compass exclusion, layout resolution |
| `tests/unit/content.test.ts` | twelve entries, unique numerals/titles/prose, the secret bell last, empty replies, marginalia hints, lunar phases, poster names, toponyms |

### End-to-end tests — 10 / 10 pass (3.0 minutes)

```
Running 10 tests using 1 worker

ok  1  accessibility.spec.ts  Reduced motion & keyboard passage › cuts animation, lets the keyboard walk the lamp and lower the line, and turns the page at once  (7.7s)
ok  2  almanac.spec.ts        desktop › boots as a living chart: canvas painted, chrome present, state saved  (4.4s)
ok  3  almanac.spec.ts        desktop › sweeps a wake, hovers, holds a sounding line, surfaces a finding and remembers it after reload  (11.5s)
ok  4  almanac.spec.ts        desktop › turns to the Reader’s Proof, toggles sound, and navigates the ledger with keyboard and focus  (9.4s)
ok  5  almanac.spec.ts        desktop › the hidden bell answers three knocks and the typed name, without firing single-letter shortcuts  (11.1s)
ok  6  almanac.spec.ts        desktop › a full playthrough surfaces all twelve, auto-opens the keepsake, exports a PNG and shares the chart  (49.2s)
ok  7  almanac.spec.ts        desktop › opening a shared chart carries its soundings; partial shares can forge a new page  (12.1s)
ok  8  mobile.spec.ts         phone › fits a 390×844 handset, holds with a real touch, knocks the bell and opens the drawer  (15.8s)
ok  9  mobile.spec.ts         phone › a shared complete chart opens in the ledger and strikes the poster inside a phone viewport  (9.9s)
ok 10  standalone.spec.ts     Click-and-run single-file edition › runs offline from file:// — fonts, hold, audio, proof, completed keepsake  (15.0s)

10 passed (3.0m)
```

Each spec fails on any console error or uncaught page error. Key checks that are not mere DOM assertions:

- **Canvas actually painted:** a 12 × 8 sample grid is read back from the live canvas; tonal range must exceed 25.
- **Wake and buoys persist:** parsed directly from `localStorage` after real pointer gestures (`marks.length === 1`, total wake points across strokes > 8 — strokes may split on slow frames, so the test counts the whole wake rather than assuming one stroke).
- **Audio unlocked by gesture:** `audioState === 'running'` after the first hold on desktop and touch hold on mobile.
- **Secret typing does not fire shortcuts:** after knocking the bell and typing `orpheline`, theme is still night and modal is still none; a subsequent lone `p` and `l` do work.
- **Poster is non-blank:** 1600 × 1200 canvas sampled; > 40 quantised colours, mean luminance between 80 and 230.
- **Real PNG export:** Chromium download event; filename `drowned-almanac-lumen7.png`; file read from disk; PNG magic bytes confirmed; > 400 kB (observed ~3.3 MB).
- **Share link:** read back from the system clipboard and verified to contain `chart=lumen7&found=0.1.2…11`; opened in a later test to confirm 12 entries and an enabled keepsake.
- **Phone geometry:** no horizontal overflow (`scrollWidth − innerWidth ≤ 1`), finding card and poster within 391 px, drawer ≥ 380 px wide, bearing gauge hidden, no page scroll; real touch sent via CDP `Input.dispatchTouchEvent`; real taps via `page.touchscreen.tap`.
- **Reduced motion + keyboard:** media query matches, intro animation name is `none`/empty, `Space` hold on the focused canvas surfaces a finding in 1.2 s, arrow keys change coordinates, `p` switches immediately with `transitioning === false`.
- **Offline click-and-run edition (`file://`):** `The Drowned Almanac.html` opened directly from disk with no server; Fraunces, Manrope and JetBrains Mono all report loaded from inlined data URIs; a real pointer hold surfaces the first finding and sets audio to `running`; `localStorage` saves the chart on the file origin; Reader's Proof switches; a completed 12-finding chart passed through the file URL opens the ledger and paints a non-blank 1600 × 1200 poster; "Copy chart link" explains the offline file is the keepsake to pass on.

### Gallery

`npm run gallery` (against the production preview) writes **22 captures** to `docs/screenshots/` from real play, with no console errors:

`01-night`, `02-hover`, `03-holding`, `04-finding`, `05-constellation`, `06-proof`, `07-almanac`, `08-eleven-soundings`, `09-bell`, `10-keepsake`, `11-poster`, `12-complete-night`, `13-complete-proof`, `14-keepsake-proof`, `15-mobile-night`, `16-mobile-holding`, `17-mobile-finding`, `18-mobile-proof`, `19-mobile-ledger`, `20-mobile-keepsake`, `21-tablet`, `22-landscape-phone`.

`11-poster.png` is saved straight from the 1600 × 1200 keepsake canvas (3.3 MB).

## Click-and-run single-file edition

| Item | Detail |
| --- | --- |
| File | `The Drowned Almanac.html` (root) and `dist/The Drowned Almanac.html` — about **1,210 kB** |
| Launcher | `Play The Drowned Almanac.cmd` — double-click; opens the HTML in the default browser |
| Generator | `scripts/build-standalone.mjs` (run by `npm run build`, or `npm run standalone`) |
| Inlined | one bundled module script (131.9 kB), one stylesheet (36.8 kB), **17 font files** (782 kB raw → base64), SVG favicon, all HTML |
| Works | offline, directly from `file://`; no Node, server, network or install needed |
| Tested | `tests/e2e/standalone.spec.ts` (test 10 above) — fonts loaded from data URIs, real hold, audio running, localStorage on file origin, Proof, full-chart keepsake via `file://…?chart=…&found=…`, zero console/page errors |
| Notes | Live share links belong to the hosted/server build; in the offline edition, "Copy chart link" explains that the HTML file itself is the keepsake to pass along. In the `$`-substitution edge case that once corrupted the bundle, the generator now uses function replacers for `String.replace`, so minified `$&` sequences are preserved literally. |

## Performance notes

Measurements were taken with the bundled Vitest/Playwright tooling and a temporary profiler (removed from the final tree).

- **Headed Chromium on the test laptop (Intel Iris Xe via ANGLE/D3D11), 1200 × 760, DPR 1:** median rAF interval **17.7 ms** (vsync ~60 fps), p95 **18.3 ms**; JS work inside `Sea.update` + `Sea.render` averaged **~2–3 ms per frame** at 1440 × 900.
- **High-DPI screens** are capped at **1.5× canvas resolution** while DOM typography stays native; the 22-image gallery includes real DPR-2 phone captures of the 390 × 844 viewport.
- **Software renderer caveat:** Playwright's default headless mode (SwiftShader) runs Canvas 2D on the CPU. It is deliberately used for the e2e suite because it keeps frame/timer scheduling deterministic; its frame rate is not representative of a GPU browser. An optional new-headless GPU channel was tried and showed a Chromium-side frame-production stall on the 12-found page, which is why the suite pins default headless.
- **Allocation discipline:** site lookups, found/hidden caches, glow sprites and backdrops are cached; the constellation line draw is a single stroke per pass; the quiet backdrop (background + ambient ghost + vignette) is one pre-baked blit.

## GitHub Pages deployment

| Item | Value |
| --- | --- |
| Repository | `https://github.com/Ginushmal/drowned-almanac` (public) |
| Live site | `https://ginushmal.github.io/drowned-almanac/` |
| Pages build type | `workflow` (HTTPS enforced) |
| Workflow | `.github/workflows/deploy.yml` — push to `main` or manual dispatch |
| Actions used | `actions/checkout@v7`, `actions/setup-node@v7` (Node 24), `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5` |
| First run | [`49990786483`](https://github.com/Ginushmal/drowned-almanac/actions/runs/49990786483) — **success**; Build chart 13 s, Deploy to Pages 15 s |

Live verification (after the first deployment completed):

```
GET https://ginushmal.github.io/drowned-almanac/
HTTP 200 · 2342 bytes · title "The Drowned Almanac"

Browser smoke test on the deployed URL (?chart=lumen7, 1280×800):
  boot:      seed=lumen7, found=[], canvas 1280×800, Fraunces + JetBrains Mono loaded
  hold:      found=[0], audioState=running, finding card title "The First Lullaby"
  proof:     theme=proof, button reads "Night"
  offline file on Pages:
             GET /drowned-almanac/The%20Drowned%20Almanac.html → HTTP 200, 1,238,989 bytes
  console/page errors/request failures: []

GitHub Pages API:
  {"build_type":"workflow","html_url":"https://ginushmal.github.io/drowned-almanac/","https_enforced":true}
```

The production `dist/` built by the workflow contains the hashed static assets, local fonts and both `index.html` and `The Drowned Almanac.html` (the standalone file is copied into `dist/` by `scripts/build-standalone.mjs`). Relative `./assets/...` URLs resolve correctly under the `/drowned-almanac/` repository subpath. No secrets or environment variables are required.

## Multi-agent design swarm

Five Paseo agents running `opencode/opencode-go/deepseek-v4.1-flash` with high thinking contributed during design (all completed before the harness restart mid-session):

1. **Creative Director** — compared three concepts (*The Drowned Almanac*, *The Unbuilt Wing*, *The Last Signal Society*) and recommended the drowned copperplate chart.
2. **Technical Artist** — WebGL/Canvas2D technique playbook, deterministic PRNG, audio graph advice and screenshot-verification strategy.
3. **Experience Designer** — progressive-disclosure ladder, stillness/sound-holding loops, keepsake concept, voice guidelines.
4. **Art Director / Critic** — risk list and upgrades: separate lantern pool from 16° lighthouse beam, pre-rendered charts, hidden **ORPHELINE** acrostic around the compass, shorter 1.1 s hold, two genuinely physical chart states, radial wipe instead of a fade, mobile triple-knock.
5. **Lorekeeper** — drafted the twelve-finding set that supplied *The Thimble's Second Career*, *The Lobster's Census*, *The Borrowed Afternoon*, *The Sea's Own Opinion* and several empty-sounding replies.

A final second-wave review attempt was interrupted by the server restart; the main session completed the final audit, refactors and verification run above.

