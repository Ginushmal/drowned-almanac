import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import './styles.css';
import { bootAlmanac, type AlmanacApp } from './app';

declare global {
  interface Window {
    __almanacApp?: AlmanacApp;
  }
}

const root = document.getElementById('app');
if (root) {
  bootAlmanac(root)
    .then((app) => {
      window.__almanacApp = app;
    })
    .catch((err) => {
      // Never leave a silent blank page: show a hand-set fallback.
      console.error('The Drowned Almanac failed to surface:', err);
      root.innerHTML = `
        <main style="min-height:100dvh;display:grid;place-items:center;padding:32px;background:#041114;color:#efe6d0;font-family:Georgia,serif;text-align:center;">
          <div style="max-width:520px">
            <p style="font:500 10px/1.5 ui-monospace,monospace;letter-spacing:.22em;text-transform:uppercase;color:#f1b469;">Plate XVII · A blank leaf</p>
            <h1 style="font-size:clamp(2.4rem,7vw,4.4rem);font-weight:400;line-height:.95;margin:16px 0 18px;font-style:italic;">The sea did not render.</h1>
            <p style="font-size:1.05rem;line-height:1.6;color:rgba(239,230,208,.72);">This chart needs a browser with Canvas and JavaScript enabled. Reload the page to try the tide again.</p>
          </div>
        </main>`;
    });
}
