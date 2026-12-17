import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

interface DebugSite {
  id: number;
  title: string;
  x: number;
  y: number;
  nx: number;
  ny: number;
  coord: string;
  secret: boolean;
}

interface DebugState {
  seed: string;
  found: number[];
  theme: 'night' | 'proof';
  soundOn: boolean;
  modal: 'none' | 'almanac' | 'keepsake';
  visits: number;
  transitioning: boolean;
  audioState: string;
  sites: DebugSite[];
  lighthouse: { x: number; y: number; lampX: number; lampY: number };
  compass: { x: number; y: number; r: number };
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

async function open(page: Page, query = '?chart=lumen7') {
  await page.goto(`/${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean((window as unknown as { __almanac?: unknown }).__almanac), null, { timeout: 20_000 });
  await page.waitForTimeout(650);
}

async function holdAt(page: Page, x: number, y: number, holdMs = 1250) {
  await page.mouse.move(x - 46, y - 34, { steps: 5 });
  await page.mouse.move(x, y, { steps: 6 });
  await page.waitForTimeout(120);
  await page.mouse.down();
  await page.waitForTimeout(holdMs);
  await page.mouse.up();
  await page.waitForTimeout(430);
}

test.describe('The Drowned Almanac — desktop', () => {
  test('boots as a living chart: canvas painted, chrome present, state saved', async ({ page }) => {
    const errors = collectErrors(page);
    await open(page);
    const st = await getState(page);
    expect(st.seed).toBe('lumen7');
    expect(st.found).toEqual([]);
    expect(st.theme).toBe('night');
    expect(st.modal).toBe('none');
    expect(st.width).toBe(1440);
    expect(st.height).toBe(900);
    expect(st.sites).toHaveLength(12);
    expect(st.sites[11].secret).toBe(true);

    await expect(page).toHaveTitle('The Drowned Almanac');
    await expect(page.locator('h1.title')).toHaveAttribute('aria-label', 'The Drowned Almanac');
    await expect(page.locator('#marginalia')).toHaveText('The lamp is lit. Sweep it across the water.');
    await expect(page.locator('#found-count')).toHaveText('0');
    await expect(page.locator('#btn-proof')).toBeVisible();
    await expect(page.locator('#btn-sound')).toBeVisible();
    await expect(page.locator('#btn-log')).toBeVisible();
    await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ritual li')).toHaveCount(3);

    // The sea is actually painted: sample a grid of pixels and require real tonal variety.
    const canvasStats = await page.locator('#sea').evaluate((node) => {
      const c = node as HTMLCanvasElement;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      const w = c.width;
      const h = c.height;
      const d = ctx.getImageData(0, 0, w, h).data;
      const lights: number[] = [];
      for (let gy = 0; gy < 8; gy++) {
        for (let gx = 0; gx < 12; gx++) {
          const px = Math.floor((gx + 0.5) * (w / 12));
          const py = Math.floor((gy + 0.5) * (h / 8));
          const i = (py * w + px) * 4;
          lights.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
        }
      }
      return { count: lights.length, min: Math.min(...lights), max: Math.max(...lights), size: [w, h] };
    });
    expect(canvasStats).not.toBeNull();
    expect(canvasStats!.size[0]).toBeGreaterThanOrEqual(1440);
    expect(canvasStats!.size[1]).toBeGreaterThanOrEqual(900);
    expect(canvasStats!.max - canvasStats!.min).toBeGreaterThan(25);

    // Saved locally and addressable by seed.
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('drowned-almanac-v1') || 'null'));
    expect(saved?.seed).toBe('lumen7');
    expect(saved?.found).toEqual([]);
    expect(page.url()).toContain('chart=lumen7');
    expect(errors).toEqual([]);
  });

  test('sweeps a wake, hovers, holds a sounding line, surfaces a finding and remembers it after reload', async ({ page }) => {
    const errors = collectErrors(page);
    await open(page);
    const st = await getState(page);
    const site = st.sites.find((s) => s.id === 0)!;

    // Sweep toward the first sounding: this leaves a wake and lights the hover state.
    await page.mouse.move(site.x - 210, site.y + 90, { steps: 16 });
    await page.mouse.move(site.x - 90, site.y + 30, { steps: 12 });
    await page.mouse.move(site.x, site.y, { steps: 12 });
    await page.waitForTimeout(350);
    await expect(page.locator('#marginalia')).toHaveText('Something breathes just here. Hold still to sound it.');

    // Hold: the marginalia changes while the line is sinking.
    await page.mouse.down();
    await page.waitForTimeout(520);
    await expect(page.locator('#marginalia')).toHaveText('The line is falling…');
    await page.waitForTimeout(780);
    await page.mouse.up();
    await page.waitForTimeout(450);

    const after = await getState(page);
    expect(after.found).toEqual([0]);
    expect(after.audioState).toBe('running');
    await expect(page.locator('#finding')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#finding-title')).toHaveText('The First Lullaby');
    await expect(page.locator('#finding-prose')).toContainText('before there were words for shore');
    await expect(page.locator('#finding-depth')).toHaveText('7 fathoms');
    await expect(page.locator('#found-count')).toHaveText('1');
    await expect(page.locator('#btn-log')).toHaveAttribute('aria-label', 'Open the Almanac, 1 of 12 soundings surfaced');
    await expect(page.locator('.pip.is-found')).toHaveCount(1);
    await expect(page.locator('#almanac-progress-text')).toContainText('1 of XII soundings surfaced');

    // Double-click leaves a small buoy mark, so the sea knows you passed.
    await page.mouse.dblclick(1220, 778, { delay: 55 });
    await page.waitForTimeout(450);
    await expect(page.locator('#marginalia')).toHaveText('A buoy, so the sea knows you passed.');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('drowned-almanac-v1') || 'null'));
    expect(saved?.found).toEqual([0]);
    expect(saved?.wake?.length).toBeGreaterThanOrEqual(1);
    // Strokes may split when a slow frame creates a gap, so count the whole wake.
    const wakePoints = (saved?.wake ?? []).reduce(
      (sum: number, stroke: { pts: unknown[] }) => sum + stroke.pts.length,
      0,
    );
    expect(wakePoints).toBeGreaterThan(8);
    expect(saved?.marks).toHaveLength(1);
    expect(saved.marks[0].nx).toBeGreaterThan(0.8);

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => Boolean((window as unknown as { __almanac?: unknown }).__almanac));
    await page.waitForTimeout(500);
    const reloaded = await getState(page);
    expect(reloaded.found).toEqual([0]);
    expect(reloaded.visits).toBe(2);
    await expect(page.locator('#finding')).toHaveAttribute('data-open', 'false');
    await expect(page.locator('#marginalia')).toHaveText('You have been here before. The sea remembers.');
    await expect(page.locator('#found-count')).toHaveText('1');
    expect(errors).toEqual([]);
  });

  test('turns to the Reader’s Proof, toggles sound, and navigates the ledger with keyboard and focus', async ({ page }) => {
    const errors = collectErrors(page);
    await open(page);

    // Reader's Proof (click).
    await page.locator('#btn-proof').click();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
    await expect(page.locator('#proof-label')).toHaveText('Night');
    await expect(page.locator('#btn-proof')).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(900);
    let st = await getState(page);
    expect(st.theme).toBe('proof');
    expect(st.transitioning).toBe(false);
    expect(await page.locator('html').getAttribute('data-theme')).toBe('proof');
    expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('#eadfc6');

    // Back to night with the P key.
    await page.keyboard.press('p');
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'night');
    await page.waitForTimeout(900);
    st = await getState(page);
    expect(st.theme).toBe('night');
    await expect(page.locator('#proof-label')).toHaveText('Proof');
    await expect(page.locator('#btn-proof')).toHaveAttribute('aria-pressed', 'false');

    // Sound with M.
    await page.keyboard.press('m');
    await page.waitForTimeout(250);
    st = await getState(page);
    expect(st.soundOn).toBe(false);
    expect(st.audioState).toBe('running');
    await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#sound-label')).toHaveText('Muted');
    await expect(page.locator('#btn-sound')).toHaveClass(/is-muted/);
    await page.keyboard.press('m');
    await page.waitForTimeout(250);
    st = await getState(page);
    expect(st.soundOn).toBe(true);
    await expect(page.locator('#sound-label')).toHaveText('Sound');

    // Ledger opens, holds focus, and Escape returns focus to the trigger.
    await page.locator('#btn-log').click();
    await expect(page.locator('#almanac')).toHaveAttribute('aria-hidden', 'false');
    await expect(page.locator('#almanac')).toHaveClass(/is-open/);
    await expect(page.locator('#entries .entry')).toHaveCount(12);
    await expect(page.locator('#entries .entry--sleeping')).toHaveCount(12);
    await expect(page.locator('#btn-keepsake')).toBeDisabled();
    await expect(page.locator('#btn-keepsake')).toHaveText('The chart awaits all twelve');
    await expect(page.locator('#almanac-close')).toBeFocused();

    // Focus trap: Shift+Tab from the first control wraps to the last focusable item.
    await page.keyboard.press('Shift+Tab');
    const activeInDrawer = await page.evaluate(() => {
      const drawer = document.querySelector('#almanac')!;
      return drawer.contains(document.activeElement);
    });
    expect(activeInDrawer).toBe(true);

    await page.keyboard.press('Escape');
    await expect(page.locator('#almanac')).toHaveAttribute('aria-hidden', 'true');
    await page.waitForTimeout(250);
    await expect(page.locator('#btn-log')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('the hidden bell answers three knocks and the typed name, without firing single-letter shortcuts', async ({ page }) => {
    const errors = collectErrors(page);
    await open(page);
    const st = await getState(page);
    const lh = st.lighthouse;

    // Three knocks on the lantern.
    await page.mouse.click(lh.lampX, lh.lampY);
    await page.waitForTimeout(220);
    await expect(page.locator('#marginalia')).toHaveText('A hollow knock answers from inside the tower.');
    await page.mouse.click(lh.lampX, lh.lampY);
    await page.waitForTimeout(220);
    await expect(page.locator('#marginalia')).toHaveText('The bell stirs. Once more.');
    await page.mouse.click(lh.lampX, lh.lampY);
    await page.waitForTimeout(520);

    let now = await getState(page);
    expect(now.found).toEqual([11]);
    expect(now.audioState).toBe('running');
    expect(now.modal).toBe('none');
    await expect(page.locator('#finding-title')).toHaveText('The Bell of the Orpheline');
    await expect(page.locator('#finding-depth')).toHaveText('bottomless');
    await expect(page.locator('#marginalia')).toContainText('The Orpheline has answered. The rest of the chart is still asleep.');

    // Typing ORPHELINE while the bell already answered must not toggle P or L.
    await page.mouse.move(700, 470);
    await page.keyboard.type('orpheline', { delay: 35 });
    await page.waitForTimeout(450);
    now = await getState(page);
    expect(now.theme).toBe('night');
    expect(now.modal).toBe('none');
    expect(now.found).toEqual([11]);
    await expect(page.locator('#marginalia')).toContainText('The Orpheline rings once, in case you needed reminding.');

    // After typing her name, a lone P and a lone L still work as shortcuts.
    await page.keyboard.press('p');
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
    await page.waitForTimeout(1000);
    expect((await getState(page)).theme).toBe('proof');
    await page.keyboard.press('p');
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'night');
    await page.waitForTimeout(1000);
    await page.keyboard.press('l');
    await expect(page.locator('#almanac')).toHaveClass(/is-open/);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

  test('a full playthrough surfaces all twelve, auto-opens the keepsake, exports a PNG and shares the chart', async ({ page, context }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page);

    // Collect all eleven regular soundings by hand — no debug shortcut.
    for (let id = 0; id < 11; id++) {
      const st = await getState(page);
      const site = st.sites.find((s) => s.id === id)!;
      await holdAt(page, site.x, site.y, 1235);
      const current = await getState(page);
      expect(current.found).toContain(id);
    }
    let st = await getState(page);
    expect(st.found).toHaveLength(11);
    expect(st.found).not.toContain(11);
    await expect(page.locator('#marginalia')).toContainText('One page remains blank');

    // The final page answers to her name. Typing includes p and l, which must not
    // accidentally flip to the Proof or open the ledger mid-word.
    await page.mouse.move(700, 470);
    await page.keyboard.type('orpheline', { delay: 35 });
    await page.waitForTimeout(600);
    st = await getState(page);
    expect(st.found).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(st.theme).toBe('night');
    await expect(page.locator('#finding-title')).toHaveText('The Bell of the Orpheline');

    // The keepsake opens on its own after the bells have had their say.
    await expect(page.locator('#keepsake')).toHaveClass(/is-open/, { timeout: 9000 });
    await expect(page.locator('#keepsake')).toHaveAttribute('aria-hidden', 'false');
    await expect(page.locator('#keepsake-title')).toHaveText('Your chart, struck in ink.');
    await expect(page.locator('#keepsake-name')).not.toBeEmpty();
    await expect(page.locator('#keepsake-meta')).toContainText('Seed LUMEN7');
    await expect(page.locator('#btn-download')).toBeFocused();

    // Poster: 1600 × 1200, genuinely painted, with the cartouche title scanned from canvas.
    const poster = await page.locator('#poster').evaluate((node) => {
      const c = node as HTMLCanvasElement;
      const ctx = c.getContext('2d')!;
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      const set = new Set<number>();
      let sum = 0;
      let n = 0;
      for (let i = 0; i < data.length; i += 4 * 211) {
        set.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
        sum += data[i] + data[i + 1] + data[i + 2];
        n += 3;
      }
      return { w: c.width, h: c.height, colors: set.size, mean: sum / n };
    });
    expect(poster.w).toBe(1600);
    expect(poster.h).toBe(1200);
    expect(poster.colors).toBeGreaterThan(40);
    expect(poster.mean).toBeGreaterThan(80);
    expect(poster.mean).toBeLessThan(230);

    // Keep the chart: downloads a real PNG.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#btn-download').click(),
    ]);
    expect(download.suggestedFilename()).toBe('drowned-almanac-lumen7.png');
    const dlPath = await download.path();
    expect(dlPath).toBeTruthy();
    const bytes = fs.readFileSync(dlPath!);
    expect(bytes.length).toBeGreaterThan(400_000);
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    await expect(page.locator('#toast')).toContainText('The chart is yours to keep.');

    // Copy the share link.
    await page.locator('#btn-copy').click();
    await expect(page.locator('#toast')).toContainText('Link copied');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain('chart=lumen7');
    expect(clip).toContain('found=0.1.2.3.4.5.6.7.8.9.10.11');

    // Escape closes; the ledger now holds twelve found entries and can re-open the chart.
    await page.keyboard.press('Escape');
    await expect(page.locator('#keepsake')).toHaveAttribute('aria-hidden', 'true');
    await page.waitForTimeout(350);
    await page.locator('#btn-log').click();
    await expect(page.locator('#entries .entry--found')).toHaveCount(12);
    await expect(page.locator('#entries .entry--bell')).toHaveCount(1);
    await expect(page.locator('#btn-keepsake')).toBeEnabled();
    await expect(page.locator('#btn-keepsake')).toHaveText('Behold your chart');
    await expect(page.locator('#secret-note')).toContainText('Every page is inked');
    await page.locator('#btn-keepsake').click();
    await expect(page.locator('#keepsake')).toHaveClass(/is-open/);
    await page.waitForTimeout(500);
    await page.locator('#keepsake-close').click();
    await expect(page.locator('#keepsake')).toHaveAttribute('aria-hidden', 'true');
    expect(errors).toEqual([]);
  });

  test('opening a shared chart carries its soundings; partial shares can forge a new page', async ({ page }) => {
    const errors = collectErrors(page);

    // Complete shared chart.
    await open(page, '?chart=lumen7&found=0.1.2.3.4.5.6.7.8.9.10.11');
    let st = await getState(page);
    expect(st.found).toHaveLength(12);
    expect(st.modal).toBe('none');
    await expect(page.locator('#marginalia')).toHaveText('A chart carried in from another hand. Its soundings are already marked.');
    await expect(page.locator('#btn-log')).toHaveAttribute('aria-label', 'Open the Almanac, 12 of 12 soundings surfaced');
    await page.locator('#btn-log').click();
    await expect(page.locator('#entries .entry--found')).toHaveCount(12);
    await expect(page.locator('#btn-keepsake')).toBeEnabled();
    await page.locator('#btn-keepsake').click();
    await expect(page.locator('#keepsake')).toHaveClass(/is-open/);
    await expect(page.locator('#keepsake-name')).not.toBeEmpty();
    await page.locator('#keepsake-close').click();
    await page.waitForTimeout(400);

    // Partial shared chart in a fresh storage context.
    await page.evaluate(() => localStorage.clear());
    await open(page, '?chart=lumen7&found=0.1.2');
    st = await getState(page);
    expect(st.found).toEqual([0, 1, 2]);
    expect(st.modal).toBe('none');
    await page.locator('#btn-log').click();
    await expect(page.locator('#entries .entry--found')).toHaveCount(3);
    await expect(page.locator('#btn-keepsake')).toBeDisabled();

    // "Turn the page" needs a second, deliberate click.
    await expect(page.locator('#btn-new')).toHaveText('Turn the page');
    await page.locator('#btn-new').click();
    await expect(page.locator('#btn-new')).toHaveText('Turn the page — surely?');
    expect((await getState(page)).seed).toBe('lumen7');
    expect((await getState(page)).found).toEqual([0, 1, 2]);
    await page.locator('#btn-new').click();
    await page.waitForTimeout(650);
    st = await getState(page);
    expect(st.seed).not.toBe('lumen7');
    expect(st.found).toEqual([]);
    expect(st.modal).toBe('none');
    expect(page.url()).toContain(`chart=${st.seed}`);
    expect(page.url()).not.toContain('found=');
    await expect(page.locator('#found-count')).toHaveText('0');
    await expect(page.locator('#marginalia')).toHaveText('A fresh sheet. The old chart slips beneath the water.');
    expect(st.sites.some((s) => s.secret)).toBe(true);

    // And an empty sounding far from every station is gracefully declined.
    const safe = await getState(page).then((s) => {
      for (let y = 250; y <= 780; y += 20) {
        for (let x = 300; x <= 1320; x += 20) {
          const farFromSites = s.sites.every((site) => site.secret || Math.hypot(site.x - x, site.y - y) > 95);
          const farFromLamp = Math.hypot(s.lighthouse.lampX - x, s.lighthouse.lampY - y) > 90;
          const clearOfHud = y < 790;
          if (farFromSites && farFromLamp && clearOfHud) return { x, y };
        }
      }
      return null;
    });
    expect(safe).not.toBeNull();
    await page.mouse.move(safe!.x, safe!.y, { steps: 6 });
    await page.waitForTimeout(140);
    await page.mouse.down();
    await page.waitForTimeout(1240);
    await page.mouse.up();
    await page.waitForTimeout(450);
    st = await getState(page);
    expect(st.found).toEqual([]);
    const emptyText = await page.locator('#marginalia').textContent();
    expect(emptyText && emptyText.length > 8).toBe(true);
    expect(emptyText).not.toContain('The lamp is lit');
    expect(errors).toEqual([]);
  });
});
