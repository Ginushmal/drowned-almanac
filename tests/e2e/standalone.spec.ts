import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

/**
 * The click-and-run edition. This test opens the single-file HTML directly from
 * disk (file://), with no server involved, and checks that fonts, art, pointer
 * play, audio unlock, proof mode, persistence and the keepsake all work offline.
 */

interface DebugState {
  seed: string;
  found: number[];
  theme: 'night' | 'proof';
  modal: 'none' | 'almanac' | 'keepsake';
  audioState: string;
  sites: { id: number; x: number; y: number; secret: boolean }[];
  width: number;
  height: number;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

async function getState(page: Page): Promise<DebugState> {
  return (await page.evaluate(() => (window as unknown as { __almanac: { getState: () => DebugState } }).__almanac.getState())) as DebugState;
}

const standaloneUrl = pathToFileURL(path.resolve('The Drowned Almanac.html')).href;

test.describe('Click-and-run single-file edition', () => {
  test('runs offline from file:// — fonts, hold, audio, proof, completed keepsake', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);

    // ---- Fresh play from the local HTML file ----
    await page.goto(`${standaloneUrl}?chart=lumen7`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean((window as unknown as { __almanac?: unknown }).__almanac), null, { timeout: 25_000 });
    await page.waitForTimeout(700);

    const fonts = await page.evaluate(() => ({
      fraunces: document.fonts.check('italic 40px "Fraunces Variable"'),
      manrope: document.fonts.check('500 14px "Manrope Variable"'),
      mono: document.fonts.check('500 12px "JetBrains Mono"'),
    }));
    expect(fonts).toEqual({ fraunces: true, manrope: true, mono: true });
    expect(page.url().startsWith('file:')).toBe(true);

    let st = await getState(page);
    expect(st.seed).toBe('lumen7');
    expect(st.found).toEqual([]);
    expect(st.width).toBe(1440);
    expect(st.height).toBe(900);
    await expect(page.locator('#marginalia')).toHaveText('The lamp is lit. Sweep it across the water.');

    // A real pointer hold must unlock audio and surface the first finding.
    const s0 = st.sites.find((s) => s.id === 0)!;
    await page.mouse.move(s0.x - 55, s0.y + 26, { steps: 6 });
    await page.mouse.move(s0.x, s0.y, { steps: 8 });
    await page.waitForTimeout(160);
    await page.mouse.down();
    await page.waitForTimeout(1250);
    await page.mouse.up();
    await page.waitForTimeout(480);
    st = await getState(page);
    expect(st.found).toEqual([0]);
    expect(st.audioState).toBe('running');
    await expect(page.locator('#finding')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#finding-title')).toHaveText('The First Lullaby');

    // LocalStorage persistence works even on a file:// origin in Chromium.
    const saved = await page.evaluate(() => {
      const raw = localStorage.getItem('drowned-almanac-v1');
      return raw ? (JSON.parse(raw) as { seed: string; found: number[] }) : null;
    });
    expect(saved?.seed).toBe('lumen7');
    expect(saved?.found).toEqual([0]);

    // Proof mode works offline as well.
    await page.locator('#btn-proof').click();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
    await page.waitForTimeout(1100);
    st = await getState(page);
    expect(st.theme).toBe('proof');
    await expect(page.locator('#proof-label')).toHaveText('Night');

    // ---- Completed chart carried into the offline edition via query params ----
    await page.goto(`${standaloneUrl}?chart=lumen7&found=0.1.2.3.4.5.6.7.8.9.10.11`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean((window as unknown as { __almanac?: unknown }).__almanac), null, { timeout: 25_000 });
    await page.waitForTimeout(700);
    st = await getState(page);
    expect(st.found).toHaveLength(12);
    expect(st.modal).toBe('none');

    await page.locator('#btn-log').click();
    await expect(page.locator('#entries .entry--found')).toHaveCount(12);
    await expect(page.locator('#btn-keepsake')).toBeEnabled();
    await page.locator('#btn-keepsake').click();
    await expect(page.locator('#keepsake')).toHaveClass(/is-open/);
    await page.waitForTimeout(700);
    const poster = await page.locator('#poster').evaluate((node) => {
      const c = node as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      let n = 0;
      for (let i = 0; i < d.length; i += 4 * 173) {
        sum += d[i] + d[i + 1] + d[i + 2];
        n += 3;
      }
      return { w: c.width, h: c.height, mean: sum / n };
    });
    expect(poster.w).toBe(1600);
    expect(poster.h).toBe(1200);
    expect(poster.mean).toBeGreaterThan(80);
    expect(poster.mean).toBeLessThan(230);

    // In the offline edition, "Copy chart link" explains that the HTML file itself is the keepsake to send.
    await page.locator('#btn-copy').click();
    await expect(page.locator('#toast')).toContainText('Offline edition');

    await page.locator('#keepsake-close').click();
    await expect(page.locator('#keepsake')).toHaveAttribute('aria-hidden', 'true');
    expect(errors).toEqual([]);
  });
});
