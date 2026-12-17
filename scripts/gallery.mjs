/**
 * Curated gallery for The Drowned Almanac.
 * Usage (two terminals): npm run preview   |   npm run gallery
 * Writes final screenshots into docs/screenshots/.
 * Override targets with BASE_URL (e.g. http://127.0.0.1:5188 for the dev server).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4188';
const outDir = process.env.OUT_DIR || 'docs/screenshots';
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];

function track(page, label) {
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });
}

async function ready(page) {
  await page.waitForFunction(() => Boolean(window.__almanac && window.__almanac.getState), null, { timeout: 20000 });
  await page.waitForTimeout(900);
}

async function holdFor(page, id, opts = {}) {
  const st = await page.evaluate(() => window.__almanac.getState());
  const s = st.sites.find((x) => x.id === id);
  await page.mouse.move(s.x + (opts.fromX ?? -70), s.y + (opts.fromY ?? -40), { steps: 9 });
  await page.mouse.move(s.x, s.y, { steps: 12 });
  await page.waitForTimeout(180);
  await page.mouse.down();
  if (opts.during) {
    await page.waitForTimeout(opts.duringAt ?? 560);
    await page.screenshot({ path: path.join(outDir, opts.during) });
    const rest = (opts.holdMs ?? 1260) - (opts.duringAt ?? 560);
    if (rest > 0) await page.waitForTimeout(rest);
  } else {
    await page.waitForTimeout(opts.holdMs ?? 1270);
  }
  await page.mouse.up();
  await page.waitForTimeout(480);
}

/* ============================ DESKTOP ============================ */
{
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    acceptDownloads: false,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  track(page, 'desktop');
  await page.goto(`${base}/?chart=lumen7`, { waitUntil: 'load' });
  await ready(page);
  const st = await page.evaluate(() => window.__almanac.getState());

  // 01 — first glance, lamp sweeping toward the main island
  await page.mouse.move(500, 480, { steps: 12 });
  await page.mouse.move(835, 595, { steps: 18 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(outDir, '01-night.png') });

  // 02 — hovering a sleeping sounding
  const s1 = st.sites.find((s) => s.id === 1);
  await page.mouse.move(s1.x - 120, s1.y + 40, { steps: 12 });
  await page.mouse.move(s1.x, s1.y, { steps: 10 });
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(outDir, '02-hover.png') });

  // 03 — lowering a sounding line (mid-hold) and 04 — the finding
  await holdFor(page, 1, { holdMs: 1280, during: '03-holding.png', duringAt: 600 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, '04-finding.png') });

  // Gather four more to show the constellation writing itself in.
  for (const id of [0, 2, 3, 4]) {
    await holdFor(page, id, { holdMs: 1260, fromX: id % 2 ? 90 : -80, fromY: id % 3 ? -46 : 44 });
  }
  await page.evaluate(() => document.querySelector('#finding-close').click());
  await page.mouse.move(1180, 430, { steps: 12 });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(outDir, '05-constellation.png') });

  // 06 — the Reader's Proof, lamp on the compass rose
  await page.locator('#btn-proof').click();
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
  await page.waitForTimeout(1250);
  await page.mouse.move(308, 640, { steps: 14 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, '06-proof.png') });

  // 07 — the ledger at six soundings
  await page.locator('#btn-log').click();
  await page.waitForTimeout(850);
  await page.screenshot({ path: path.join(outDir, '07-almanac.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // Back to night for the remaining soundings.
  await page.keyboard.press('p');
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'night');
  await page.waitForTimeout(1200);

  for (const id of [5, 6, 7, 8, 9, 10]) {
    await holdFor(page, id, { holdMs: 1245, fromX: id % 2 ? 82 : -76, fromY: id % 3 ? 44 : -48 });
  }
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, '08-eleven-soundings.png') });

  // 09 — her name rings the bell; 10 — the keepsake opens itself
  await page.mouse.move(700, 460, { steps: 8 });
  await page.keyboard.type('orpheline', { delay: 34 });
  await page.waitForTimeout(750);
  await page.screenshot({ path: path.join(outDir, '09-bell.png') });
  await page.waitForSelector('#keepsake.is-open', { timeout: 9000 });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(outDir, '10-keepsake.png') });

  // Save the full-resolution poster straight from the canvas.
  const posterData = await page.locator('#poster').evaluate((c) => c.toDataURL('image/png'));
  fs.writeFileSync(path.join(outDir, '11-poster.png'), Buffer.from(posterData.split(',')[1], 'base64'));

  // 12 — the completed working chart in the dark
  await page.keyboard.press('Escape');
  await page.waitForTimeout(650);
  await page.mouse.move(830, 590, { steps: 14 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(outDir, '12-complete-night.png') });

  // 13 — the proof with the complete constellation, and 14 — keepsake in proof mode
  await page.locator('#btn-proof').click();
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
  await page.waitForTimeout(1250);
  await page.mouse.move(310, 646, { steps: 10 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, '13-complete-proof.png') });
  await page.locator('#btn-log').click();
  await page.waitForTimeout(700);
  // Software-rendered headless slows CSS transitions; invoke the button directly
  // after verifying it is visible and enabled. (The real pointer path is covered
  // by tests/e2e/almanac.spec.ts.)
  await page.locator('#btn-keepsake').scrollIntoViewIfNeeded();
  const canClickKeepsake = await page.locator('#btn-keepsake').isEnabled();
  if (!canClickKeepsake) throw new Error('Keepsake button unexpectedly disabled at completion');
  await page.evaluate(() => document.querySelector('#btn-keepsake').click());
  await page.waitForSelector('#keepsake.is-open');
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(outDir, '14-keepsake-proof.png') });
  await ctx.close();
}

/* ============================ PHONE ============================ */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  track(page, 'mobile');
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${base}/?chart=lumen7`, { waitUntil: 'load' });
  await ready(page);
  const st = await page.evaluate(() => window.__almanac.getState());
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, '15-mobile-night.png') });

  const s0 = st.sites.find((s) => s.id === 0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s0.x, y: s0.y, id: 1 }] });
  await page.waitForTimeout(90);
  await page.screenshot({ path: path.join(outDir, '16-mobile-holding.png') });
  await page.waitForTimeout(710);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(520);
  await page.screenshot({ path: path.join(outDir, '17-mobile-finding.png') });

  // proof on phone
  await page.locator('#btn-proof').tap();
  await page.waitForFunction(() => document.querySelector('#app')?.getAttribute('data-theme') === 'proof');
  await page.waitForTimeout(1250);
  await page.screenshot({ path: path.join(outDir, '18-mobile-proof.png') });
  await ctx.close();
}

/* ====================== PHONE · SHARED COMPLETE ====================== */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  track(page, 'mobile-shared');
  await page.goto(`${base}/?chart=lumen7&found=0.1.2.3.4.5.6.7.8.9.10.11`, { waitUntil: 'load' });
  await ready(page);
  await page.locator('#btn-log').tap();
  await page.waitForTimeout(850);
  await page.screenshot({ path: path.join(outDir, '19-mobile-ledger.png') });
  await page.locator('#entries').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  await page.locator('#btn-keepsake').scrollIntoViewIfNeeded();
  await page.locator('#btn-keepsake').tap();
  await page.waitForSelector('#keepsake.is-open');
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(outDir, '20-mobile-keepsake.png') });
  await ctx.close();
}

/* ====================== TABLET + LANDSCAPE PHONE ====================== */
{
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  track(page, 'tablet');
  await page.goto(`${base}/?chart=lumen7`, { waitUntil: 'load' });
  await ready(page);
  await page.mouse.move(650, 530, { steps: 12 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, '21-tablet.png') });
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  track(page, 'landscape');
  await page.goto(`${base}/?chart=lumen7`, { waitUntil: 'load' });
  await ready(page);
  await page.mouse.move(520, 240, { steps: 10 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, '22-landscape-phone.png') });
  await ctx.close();
}

await browser.close();
if (errors.length) {
  console.error('GALLERY ERRORS', JSON.stringify(errors, null, 2));
  process.exit(1);
}
console.log('Gallery written to', outDir, '—', fs.readdirSync(outDir).filter((f) => /^\d\d-/.test(f)).length, 'images');
