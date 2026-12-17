import { expect, test, type Page } from '@playwright/test';

interface DebugState {
  seed: string;
  found: number[];
  theme: 'night' | 'proof';
  modal: 'none' | 'almanac' | 'keepsake';
  transitioning: boolean;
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

test.describe('Reduced motion & keyboard passage', () => {
  test.use({ reducedMotion: 'reduce' });

  test('cuts animation, lets the keyboard walk the lamp and lower the line, and turns the page at once', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?chart=lumen7', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean((window as unknown as { __almanac?: unknown }).__almanac), null, { timeout: 20_000 });
    await page.waitForTimeout(450);

    // The browser reports reduced motion and the CSS intro collapses to none.
    const motion = await page.evaluate(() => ({
      reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      animation: getComputedStyle(document.querySelector('.title__line--a')!).animationName,
    }));
    expect(motion.reduce).toBe(true);
    expect(motion.animation === 'none' || motion.animation === '').toBe(true);

    const st = await getState(page);
    const site = st.sites.find((s) => s.id === 2)!;

    // Move the lamp with the pointer, then hand over to the keyboard.
    await page.mouse.move(site.x, site.y, { steps: 4 });
    await page.waitForTimeout(160);
    await page.locator('#sea').focus();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('sea');

    // Hold Space to lower the sounding line.
    await page.keyboard.down('Space');
    await page.waitForTimeout(520);
    await expect(page.locator('#marginalia')).toHaveText('The line is falling…');
    await page.waitForTimeout(760);
    await page.keyboard.up('Space');
    await page.waitForTimeout(420);

    const found = await getState(page);
    expect(found.found).toEqual([2]);
    await expect(page.locator('#finding-title')).toHaveText('The Unsent Letter');
    await expect(page.locator('#finding')).toHaveAttribute('data-open', 'true');

    // Arrow keys walk the lamp: coordinates update and a wake is recorded.
    const before = await page.locator('#coords').textContent();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(260);
    const after = await page.locator('#coords').textContent();
    expect(after).not.toBe(before);

    // In reduced-motion mode the page-turn is immediate (no 1s wipe).
    await page.keyboard.press('p');
    await page.waitForTimeout(180);
    const proof = await getState(page);
    expect(proof.theme).toBe('proof');
    expect(proof.transitioning).toBe(false);
    await expect(page.locator('#proof-label')).toHaveText('Night');

    await page.keyboard.press('p');
    await page.waitForTimeout(180);
    expect((await getState(page)).theme).toBe('night');

    // Ledger with L, Escape to close.
    await page.keyboard.press('l');
    await expect(page.locator('#almanac')).toHaveClass(/is-open/);
    await expect(page.locator('#entries .entry--found')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('#almanac')).toHaveAttribute('aria-hidden', 'true');
    expect(errors).toEqual([]);
  });
});
