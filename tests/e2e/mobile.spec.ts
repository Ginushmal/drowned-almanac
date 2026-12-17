import { expect, test, type Page } from '@playwright/test';

interface DebugState {
  seed: string;
  found: number[];
  theme: 'night' | 'proof';
  soundOn: boolean;
  modal: 'none' | 'almanac' | 'keepsake';
  transitioning: boolean;
  audioState: string;
  sites: { id: number; title: string; x: number; y: number; secret: boolean }[];
  lighthouse: { x: number; y: number; lampX: number; lampY: number };
  compass: { x: number; y: number; r: number };
  width: number;
  height: number;
}

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
});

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
  await page.waitForTimeout(700);
}

test.describe('The Drowned Almanac — phone', () => {
  test('fits a 390×844 handset, holds with a real touch, knocks the bell and opens the drawer', async ({ page, context }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await open(page);

    const st = await getState(page);
    expect(st.width).toBe(390);
    expect(st.height).toBe(844);
    expect(st.sites).toHaveLength(12);
    // No sideways overflow on a phone.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await expect(page.locator('h1.title')).toBeVisible();
    await expect(page.locator('#btn-proof')).toBeVisible();
    await expect(page.locator('#btn-sound')).toBeVisible();
    await expect(page.locator('#btn-log')).toBeVisible();
    await expect(page.locator('.ritual li')).toHaveCount(3);
    // The mobile layout hides the decorative bearing gauge to keep the footer calm.
    expect(await page.locator('.bearing').evaluate((el) => getComputedStyle(el).display)).toBe('none');

    // Real touch hold via CDP.
    const cdp = await context.newCDPSession(page);
    const s0 = st.sites.find((s) => s.id === 0)!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s0.x, y: s0.y, id: 1 }] });
    await page.waitForTimeout(520);
    await expect(page.locator('#marginalia')).toHaveText('The line is falling…');
    await page.waitForTimeout(620);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(480);

    let now = await getState(page);
    expect(now.found).toEqual([0]);
    expect(now.audioState).toBe('running');
    await expect(page.locator('#finding')).toHaveAttribute('data-open', 'true');
    await expect(page.locator('#finding-title')).toHaveText('The First Lullaby');
    // The finding card is inside the viewport horizontally on a phone.
    const cardBox = await page.locator('#finding').boundingBox();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.x).toBeGreaterThanOrEqual(0);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(391);

    // Three taps on the lighthouse lantern wake the hidden bell.
    const lh = now.lighthouse;
    for (let i = 0; i < 3; i++) {
      await page.touchscreen.tap(lh.lampX, lh.lampY);
      await page.waitForTimeout(240);
    }
    await page.waitForTimeout(500);
    now = await getState(page);
    expect(now.found).toEqual([0, 11]);
    await expect(page.locator('#finding-title')).toHaveText('The Bell of the Orpheline');

    // Ledger on mobile fills the screen; close returns to the chart.
    await page.locator('#btn-log').tap();
    await expect(page.locator('#almanac')).toHaveAttribute('aria-hidden', 'false');
    await page.waitForTimeout(500);
    const drawer = await page.locator('#almanac').boundingBox();
    expect(drawer).not.toBeNull();
    expect(drawer!.width).toBeGreaterThan(380);
    await expect(page.locator('#entries .entry--found')).toHaveCount(2);
    await page.locator('#almanac-close').tap();
    await expect(page.locator('#almanac')).toHaveAttribute('aria-hidden', 'true');
    await page.waitForTimeout(650);

    // Engraver's proof on a phone.
    await page.locator('#btn-proof').tap();
    await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
    await page.waitForTimeout(1100);
    expect((await getState(page)).theme).toBe('proof');

    // The page never scrolled or zoomed unexpectedly.
    const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    expect(scroll).toEqual({ x: 0, y: 0 });
    expect(errors).toEqual([]);
  });

  test('a shared complete chart opens in the ledger and strikes the poster inside a phone viewport', async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, '?chart=lumen7&found=0.1.2.3.4.5.6.7.8.9.10.11');
    const st = await getState(page);
    expect(st.found).toHaveLength(12);
    expect(st.modal).toBe('none');

    await page.locator('#btn-log').tap();
    await page.waitForTimeout(600);
    await page.locator('#entries').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(250);
    await expect(page.locator('#btn-keepsake')).toBeEnabled();
    await expect(page.locator('#btn-keepsake')).toHaveText('Behold your chart');
    await page.locator('#btn-keepsake').scrollIntoViewIfNeeded();
    await page.locator('#btn-keepsake').tap();
    await expect(page.locator('#keepsake')).toHaveClass(/is-open/);
    await page.waitForTimeout(700);

    const state2 = await getState(page);
    expect(state2.modal).toBe('keepsake');
    await expect(page.locator('#keepsake-title')).toHaveText('Your chart, struck in ink.');
    const poster = await page.locator('#poster').boundingBox();
    expect(poster).not.toBeNull();
    expect(poster!.x).toBeGreaterThanOrEqual(0);
    expect(poster!.width).toBeGreaterThan(300);
    expect(poster!.x + poster!.width).toBeLessThanOrEqual(391);
    const fit = await page.locator('#keepsake .keepsake__card').evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(fit.scrollWidth - fit.clientWidth).toBeLessThanOrEqual(1);

    await page.locator('#keepsake-close').tap();
    await expect(page.locator('#keepsake')).toHaveAttribute('aria-hidden', 'true');
    expect(errors).toEqual([]);
  });
});
