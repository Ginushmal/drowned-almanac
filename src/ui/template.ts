export const APP_TEMPLATE = /* html */ `
<div class="stage" id="stage">
  <canvas
    id="sea"
    class="sea"
    tabindex="0"
    role="application"
    aria-roledescription="interactive sea chart"
    aria-label="The Drowned Almanac: a living copperplate sea chart. Sweep the lamp to reveal it, and hold still to lower a sounding line."
    aria-describedby="chart-instructions"
  ></canvas>
  <div class="veil" id="veil" aria-hidden="true"></div>

  <div class="frame" aria-hidden="true">
    <i class="frame__corner frame__corner--tl"></i>
    <i class="frame__corner frame__corner--tr"></i>
    <i class="frame__corner frame__corner--bl"></i>
    <i class="frame__corner frame__corner--br"></i>
  </div>

  <header class="masthead">
    <p class="eyebrow">
      <span class="eyebrow__star" aria-hidden="true">✦</span>
      <span>Plate XVII</span>
      <span class="eyebrow__dot" aria-hidden="true">·</span>
      <span class="eyebrow__place">North of the Unquiet Meridian</span>
    </p>
    <h1 class="title" aria-label="The Drowned Almanac">
      <span class="title__line title__line--a">The Drowned</span>
      <span class="title__line title__line--b"><span class="title__word">Almanac</span><span class="title__star" aria-hidden="true">✦</span></span>
    </h1>
    <p class="subtitle">Being a true chart of a sea that remembers.</p>
    <ol class="ritual" aria-label="How to read the chart">
      <li><i>01</i><span>Sweep the lamp</span></li>
      <li><i>02</i><span>Hold to sound</span></li>
      <li><i>03</i><span>Surface twelve</span></li>
    </ol>
  </header>

  <nav class="instruments" aria-label="Chart instruments">
    <button class="instrument" id="btn-proof" type="button" aria-pressed="false" title="Reader's Proof — turn the page (P)">
      <svg class="instrument__icon" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="5.4" />
        <path class="fill" d="M10 4.6a5.4 5.4 0 0 0 0 10.8z" />
        <path d="M10 1.4v1.5M10 17.1v1.5M1.4 10h1.5M17.1 10h1.5M3.9 3.9l1.1 1.1M15 15l1.1 1.1M16.1 3.9L15 5M5 15l-1.1 1.1" />
      </svg>
      <span class="instrument__label" id="proof-label">Proof</span>
    </button>
    <button class="instrument" id="btn-sound" type="button" aria-pressed="true" title="Sound — wake the choir (M)">
      <svg class="instrument__icon" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M2.9 7.1h2.9L9.9 4v12l-4.1-3.1H2.9z" />
        <path class="wave" d="M12.7 7.3c1.3 1.3 1.3 4.1 0 5.4M14.9 5.1c2.8 2.6 2.8 7.2 0 9.8" />
        <path class="slash" d="M3.3 3.3l13.4 13.4" />
      </svg>
      <span class="instrument__label" id="sound-label">Sound</span>
    </button>
    <button class="instrument instrument--log" id="btn-log" type="button" title="Open the Almanac (L)" aria-label="Open the Almanac, 0 of 12 soundings surfaced">
      <svg class="instrument__icon" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M10 5.3C7.7 3.9 5.5 3.8 3.6 4v10.7c1.9-.2 4.1 0 6.4 1.3 2.3-1.3 4.5-1.5 6.4-1.3V4c-1.9-.2-4.1-.1-6.4 1.3zM10 5.3V16" />
      </svg>
      <span class="instrument__label">Almanac</span>
      <span class="instrument__count" aria-hidden="true"><b id="found-count">0</b><i>/ XII</i></span>
    </button>
  </nav>

  <article class="finding" id="finding" aria-live="polite" aria-atomic="true" data-open="false">
    <button class="finding__close" id="finding-close" type="button" aria-label="Dismiss finding">×</button>
    <div class="finding__meta">
      <span id="finding-no">Sounding No. I</span>
      <span class="finding__dot" aria-hidden="true"></span>
      <span id="finding-depth">7 fathoms</span>
    </div>
    <p class="finding__cat" id="finding-cat">A song, sunk before names</p>
    <h2 class="finding__title" id="finding-title">The First Lullaby</h2>
    <p class="finding__prose" id="finding-prose"></p>
    <div class="finding__foot">
      <span id="finding-foot">Entered into the Almanac</span>
      <span class="finding__sigil" aria-hidden="true">✦</span>
      <span id="finding-coord">—</span>
    </div>
  </article>

  <footer class="hud">
    <div class="hud__marginalia">
      <span class="hud__cap">Marginalia</span>
      <p class="marginalia" id="marginalia" aria-live="polite" aria-atomic="true">The lamp is lit. Sweep it across the water.</p>
    </div>
    <div class="bearing" aria-hidden="true">
      <div class="bearing__dial">
        <svg viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="26" class="bearing__ring" />
          <circle cx="32" cy="32" r="21.5" class="bearing__ring bearing__ring--inner" />
          <path class="bearing__tick" d="M32 2.5v4.2M32 57.3v4.2M2.5 32h4.2M57.3 32h4.2M11.1 11.1l3 3M49.9 49.9l3 3M52.9 11.1l-3 3M14.1 49.9l-3 3" />
          <text x="32" y="12" text-anchor="middle" class="bearing__n">N</text>
          <g id="needle" class="bearing__needle">
            <path d="M32 15.5L36.4 35.5L32 32.6L27.6 35.5Z" />
          </g>
          <circle cx="32" cy="32" r="2.1" class="bearing__hub" />
        </svg>
      </div>
      <div class="bearing__meta">
        <span class="hud__cap">Tide gauge <em id="gauge-label">0 / 12</em></span>
        <div class="pips" id="pips" aria-hidden="true"></div>
      </div>
    </div>
    <div class="hud__coords">
      <span class="hud__coord" id="coords">52°38′ N · 38°30′ W</span>
      <span class="hud__tide" id="tide">Waxing gibbous · Tide rising</span>
    </div>
  </footer>

  <div class="scrim" id="scrim"></div>

  <aside class="almanac" id="almanac" role="dialog" aria-modal="true" aria-labelledby="almanac-title" aria-hidden="true">
    <header class="almanac__head">
      <div>
        <p class="eyebrow"><span class="eyebrow__star" aria-hidden="true">✦</span><span>The keeper's ledger</span></p>
        <h2 class="almanac__title" id="almanac-title">The Almanac</h2>
      </div>
      <button class="icon-btn" id="almanac-close" type="button" aria-label="Close the Almanac">×</button>
    </header>
    <div class="almanac__progress">
      <p class="almanac__progress-text" id="almanac-progress-text">0 of XII soundings surfaced</p>
      <div class="progress-line" aria-hidden="true"><span id="almanac-progress-fill"></span></div>
    </div>
    <ol class="entries" id="entries"></ol>
    <footer class="almanac__foot">
      <p class="almanac__hint" id="secret-note"></p>
      <div class="almanac__actions">
        <button class="btn btn--primary" id="btn-keepsake" type="button" disabled>The chart awaits all twelve</button>
        <button class="btn btn--quiet" id="btn-new" type="button">Turn the page</button>
      </div>
      <details class="colophon">
        <summary>How to read this chart</summary>
        <div class="colophon__body">
          <p><b>Sweep the lamp.</b> Move your pointer (or drag a finger) to draw the lighthouse beam and lantern pool across the dark plate. Nothing is hidden that the light cannot find.</p>
          <p><b>Lower a sounding line.</b> Hold still anywhere for a moment — press and hold the pointer, or hold Space. When the needle leans toward something sleeping, hold a little longer. The little sparks in the dark are worth investigating; the brass needle points toward the nearest.</p>
          <p><b>Keep a chart.</b> Double-click to leave a buoy. Every move leaves a phosphorescent wake. When twelve soundings are surfaced, the sea will strike your chart in ink; you may keep it as a print or send it to another hand.</p>
          <p><b>Keys.</b> <kbd>P</kbd> the engraver's proof · <kbd>M</kbd> sound · <kbd>L</kbd> this ledger · <kbd>Esc</kbd> close. With the chart focused, arrow keys walk the lamp and <kbd>Space</kbd> lowers the line.</p>
          <p><b>A note on the bell.</b> The twelfth page has no number. Read the ledger's margin when the tide has risen far enough; a lighthouse remembers those who knock.</p>
        </div>
      </details>
    </footer>
  </aside>

  <section class="keepsake" id="keepsake" role="dialog" aria-modal="true" aria-labelledby="keepsake-title" aria-hidden="true">
    <div class="keepsake__card">
      <button class="icon-btn keepsake__close" id="keepsake-close" type="button" aria-label="Return to the sea">×</button>
      <div class="keepsake__poster-wrap">
        <div class="keepsake__backing" aria-hidden="true"></div>
        <canvas id="poster" width="1600" height="1200" role="img" aria-label="A hand-tinted printed sea chart with twelve constellation stars and your wake"></canvas>
      </div>
      <div class="keepsake__text">
        <p class="eyebrow"><span class="eyebrow__star" aria-hidden="true">✦</span><span>The chart is awake</span></p>
        <h2 class="keepsake__title" id="keepsake-title">Your chart, struck in ink.</h2>
        <p class="keepsake__name" id="keepsake-name">The Chart of Small Hours</p>
        <p class="keepsake__desc" id="keepsake-desc"></p>
        <p class="keepsake__meta" id="keepsake-meta"></p>
        <div class="keepsake__actions">
          <button class="btn btn--primary" id="btn-download" type="button">Keep the chart</button>
          <button class="btn" id="btn-copy" type="button">Copy chart link</button>
          <button class="btn btn--quiet" id="btn-keep-exploring" type="button">Return to the sea</button>
        </div>
        <p class="keepsake__fine">Printed in your browser, on rag paper that exists only as light. Every chart is drawn once, for one visitor.</p>
      </div>
    </div>
  </section>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <p id="chart-instructions" class="sr-only">
    Move the pointer to sweep the lantern and lighthouse beam across the chart. Hold still for a moment to lower a sounding line; hidden soundings mark themselves with small breathing stars. Every movement leaves a wake. Press P for the reader's proof, M for sound, L for the ledger, and Escape to close panels. With the chart focused, arrow keys move the lamp and Space lowers the line.
  </p>
</div>
`;
