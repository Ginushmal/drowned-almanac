import { moonPhase, pickMapName } from '../content';
import { drawBellGlyph, drawChartLabel, buildChartLayer, FONT_MONO, FONT_SANS, FONT_SERIF } from './chartLayer';
import { hashString } from '../lib/rng';

export interface PosterData {
  seed: string;
  found: number[];
  wake: { pts: [number, number][] }[];
  marks: { nx: number; ny: number }[];
  date?: Date;
}

export interface PosterResult {
  name: string;
  dateLabel: string;
  moonName: string;
}

export const POSTER_W = 1600;
export const POSTER_H = 1200;

function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  fill: string,
  spacing: number,
  align: CanvasTextAlign = 'left',
) {
  drawChartLabel(ctx, text, x, y, {
    font,
    fill,
    align,
    baseline: 'alphabetic',
    spacing,
  });
}

export function renderPoster(canvas: HTMLCanvasElement, data: PosterData): PosterResult {
  const W = POSTER_W;
  const H = POSTER_H;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Poster canvas unavailable');
  const seedNumber = hashString(data.seed);
  const date = data.date ?? new Date();
  const moon = moonPhase(date);
  const mapName = pickMapName(seedNumber);
  const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);

  // 1. Build the hand-tinted engraving (daylight proof). Toponyms are skipped
  // here because the poster sets its own around the cartouche and seal.
  const art = buildChartLayer(W, H, data.seed, 'proof', 1, { toponyms: false });
  const sites = art.sites;
  const foundSet = new Set(data.found);

  // 2. Paper surround + clipped chart plate.
  ctx.fillStyle = '#e7d9bd';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(38, 38, W - 76, H - 76);
  ctx.clip();
  ctx.drawImage(art.canvas, 0, 0);
  ctx.restore();

  // 2b. Sea names composed for the poster's own layout (clear of cartouche & seal).
  drawChartLabel(ctx, 'Sea of Small Hours', W * 0.49, H * 0.81, {
    font: `italic 400 27px ${FONT_SERIF}`,
    fill: 'rgba(58, 45, 35, 0.52)',
    align: 'center',
    baseline: 'middle',
    rot: 0.025,
    halo: 'rgba(240, 230, 210, 0.72)',
    haloWidth: 5,
    spacing: 0.5,
  });
  drawChartLabel(ctx, 'Gulf of Nearly', W * 0.905, H * 0.7, {
    font: `italic 400 20px ${FONT_SERIF}`,
    fill: 'rgba(58, 45, 35, 0.5)',
    align: 'center',
    baseline: 'middle',
    rot: -0.24,
    halo: 'rgba(240, 230, 210, 0.72)',
    haloWidth: 4,
    spacing: 0.4,
  });

  // 3. Wakes, quietly in sepia beneath the stars.
  ctx.save();
  ctx.beginPath();
  ctx.rect(38, 38, W - 76, H - 76);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of data.wake) {
    const pts = stroke.pts;
    if (!pts || pts.length < 2) continue;
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      let pen = false;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if (Math.hypot((b[0] - a[0]) * W, (b[1] - a[1]) * H) > 160) {
          pen = false;
          continue;
        }
        if (!pen) {
          ctx.moveTo(a[0] * W, a[1] * H);
          pen = true;
        }
        ctx.lineTo(b[0] * W, b[1] * H);
      }
      if (pass === 0) {
        ctx.strokeStyle = 'rgba(78, 132, 121, 0.1)';
        ctx.lineWidth = 6;
      } else {
        ctx.strokeStyle = 'rgba(95, 63, 38, 0.27)';
        ctx.lineWidth = 1.25;
      }
      ctx.stroke();
    }
  }
  // buoy marks
  for (const m of data.marks) {
    const x = m.nx * W;
    const y = m.ny * H;
    const s = 6;
    ctx.strokeStyle = 'rgba(126, 56, 33, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, s + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - s, y - s);
    ctx.lineTo(x + s, y + s);
    ctx.moveTo(x + s, y - s);
    ctx.lineTo(x - s, y + s);
    ctx.stroke();
  }

  // 4. The constellation of what was found.
  const regularFound = data.found.filter((id) => id < 11).sort((a, b) => a - b);
  const foundSites = regularFound.map((id) => sites[id]).filter(Boolean);
  if (foundSites.length >= 2) {
    const drawLine = (pass: number) => {
      ctx.beginPath();
      for (let i = 0; i < foundSites.length - 1; i++) {
        const a = foundSites[i];
        const b = foundSites[i + 1];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const len = Math.hypot(nx, ny) || 1;
        const cx = mx + (nx / len) * len * 0.07;
        const cy = my + (ny / len) * len * 0.07;
        if (i === 0) ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      }
      if (pass === 0) {
        ctx.strokeStyle = 'rgba(165, 74, 43, 0.16)';
        ctx.lineWidth = 8;
      } else {
        ctx.strokeStyle = 'rgba(150, 63, 36, 0.82)';
        ctx.lineWidth = 2;
      }
      ctx.stroke();
    };
    drawLine(0);
    drawLine(1);
  }

  const starPath = (x: number, y: number, r: number, points = 4, inner = 0.28, rot = -Math.PI / 2) => {
    ctx.beginPath();
    const n = points * 2;
    for (let i = 0; i < n; i++) {
      const rad = i % 2 === 0 ? r : r * inner;
      const a = (i / n) * Math.PI * 2 + rot;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  for (const site of sites) {
    if (!foundSet.has(site.id)) continue;
    const secret = site.secret;
    // soft hand-coloured halo
    const glow = ctx.createRadialGradient(site.x, site.y, 0, site.x, site.y, secret ? 46 : 32);
    glow.addColorStop(0, secret ? 'rgba(165, 74, 43, 0.34)' : 'rgba(190, 110, 54, 0.28)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(site.x, site.y, secret ? 46 : 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = secret ? '#8f3a20' : '#79361f';
    starPath(site.x, site.y, secret ? 16 : 10.5, secret ? 8 : 4, secret ? 0.3 : 0.27, secret ? -Math.PI / 2 : 0.3 + site.id * 0.6);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(site.x, site.y, secret ? 4.2 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = '#f6ecd6';
    ctx.fill();

    if (secret) {
      ctx.strokeStyle = 'rgba(143, 58, 32, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(site.x, site.y, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Roman numeral label with paper halo, placed to stay inside the plate.
    const right = site.x < W - 150;
    drawChartLabel(ctx, site.def.roman, site.x + (right ? 18 : -18), site.y + (secret ? -22 : 20), {
      font: `600 11px ${FONT_MONO}`,
      fill: '#703219',
      align: right ? 'left' : 'right',
      baseline: 'middle',
      halo: '#f2e7d1',
      haloWidth: 4,
      spacing: 0.8,
    });
  }
  ctx.restore();

  // 5. Frame rules.
  ctx.strokeStyle = 'rgba(58, 45, 35, 0.82)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, W - 52, H - 52);
  ctx.strokeStyle = 'rgba(58, 45, 35, 0.5)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(33, 33, W - 66, H - 66);

  // corner diamonds
  for (const [cx, cy] of [
    [26, 26],
    [W - 26, 26],
    [26, H - 26],
    [W - 26, H - 26],
  ]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#eadcc2';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.strokeStyle = 'rgba(58, 45, 35, 0.82)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.restore();
  }

  // 6. Top-left cartouche with the chart's name.
  const cart = { x: 74, y: 68, w: 786, h: 246 };
  ctx.save();
  ctx.fillStyle = 'rgba(244, 236, 220, 0.94)';
  ctx.fillRect(cart.x, cart.y, cart.w, cart.h);
  // subtle plate tone
  const cartGrad = ctx.createLinearGradient(cart.x, cart.y, cart.x + cart.w, cart.y + cart.h);
  cartGrad.addColorStop(0, 'rgba(255, 250, 238, 0.55)');
  cartGrad.addColorStop(1, 'rgba(222, 205, 174, 0.28)');
  ctx.fillStyle = cartGrad;
  ctx.fillRect(cart.x, cart.y, cart.w, cart.h);
  ctx.strokeStyle = 'rgba(58, 45, 35, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cart.x, cart.y, cart.w, cart.h);
  ctx.strokeStyle = 'rgba(58, 45, 35, 0.45)';
  ctx.lineWidth = 0.7;
  ctx.strokeRect(cart.x + 6, cart.y + 6, cart.w - 12, cart.h - 12);

  drawSpaced(ctx, 'THE DROWNED ALMANAC  ·  PLATE XVII', cart.x + 34, cart.y + 44, `600 11px ${FONT_MONO}`, '#9f4b2a', 2.4);
  // tiny rule with diamond
  ctx.strokeStyle = 'rgba(58, 45, 35, 0.42)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cart.x + 34, cart.y + 59);
  ctx.lineTo(cart.x + cart.w - 34, cart.y + 59);
  ctx.stroke();

  // Fit the map title on one line.
  let titleSize = 66;
  ctx.font = `italic 400 ${titleSize}px ${FONT_SERIF}`;
  while (ctx.measureText(mapName).width > cart.w - 72 && titleSize > 40) {
    titleSize -= 2;
    ctx.font = `italic 400 ${titleSize}px ${FONT_SERIF}`;
  }
  ctx.fillStyle = '#31261d';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(mapName, cart.x + 32, cart.y + 136);
  // small vermilion flourish
  ctx.strokeStyle = '#a54b2b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cart.x + 34, cart.y + 157);
  ctx.lineTo(cart.x + 120, cart.y + 157);
  ctx.stroke();
  ctx.save();
  ctx.translate(cart.x + 129, cart.y + 157);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#a54b2b';
  ctx.fillRect(-3.5, -3.5, 7, 7);
  ctx.restore();

  drawChartLabel(ctx, 'Being a true chart of a sea that remembers.', cart.x + 34, cart.y + 190, {
    font: `italic 400 22px ${FONT_SERIF}`,
    fill: 'rgba(52, 41, 31, 0.82)',
    baseline: 'alphabetic',
  });
  drawSpaced(
    ctx,
    `TWELVE SOUNDINGS SURFACED   ·   CHARTED UNDER A ${moon.name.toUpperCase()}   ·   SEED ${data.seed.toUpperCase()}`,
    cart.x + 34,
    cart.y + 222,
    `500 9.5px ${FONT_MONO}`,
    'rgba(72, 52, 34, 0.72)',
    1.3,
  );
  ctx.restore();

  // 7. Keeper's seal (top right).
  ctx.save();
  const sx = W - 152;
  const sy = 156;
  ctx.translate(sx, sy);
  ctx.rotate(-0.1);
  ctx.globalAlpha = 0.84;
  ctx.strokeStyle = '#9f4a2b';
  ctx.fillStyle = '#9f4a2b';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([1.5, 5.5]);
  ctx.beginPath();
  ctx.arc(0, 0, 47, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawBellGlyph(ctx, 0, -4, 21, '#9f4a2b');
  drawSpaced(ctx, "KEEPER'S SEAL", 0, 40, `600 8.5px ${FONT_MONO}`, '#9f4a2b', 1.8, 'center');
  drawSpaced(ctx, 'EX PROFUNDIS', 0, -41, `600 8px ${FONT_MONO}`, '#9f4a2b', 2, 'center');
  ctx.restore();

  // 8. Footer strip.
  const footGrad = ctx.createLinearGradient(0, 1078, 0, H - 38);
  footGrad.addColorStop(0, 'rgba(238, 227, 207, 0)');
  footGrad.addColorStop(0.42, 'rgba(238, 227, 207, 0.9)');
  footGrad.addColorStop(1, 'rgba(240, 230, 211, 0.98)');
  ctx.fillStyle = footGrad;
  ctx.fillRect(40, 1078, W - 80, H - 118);
  ctx.strokeStyle = 'rgba(58, 45, 35, 0.36)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(74, 1106);
  ctx.lineTo(W - 74, 1106);
  ctx.stroke();

  drawSpaced(ctx, `CHARTED ${dateLabel.toUpperCase()}   ·   ${moon.name.toUpperCase()}   ·   SEED ${data.seed.toUpperCase()}`, 76, 1138, `500 10px ${FONT_MONO}`, 'rgba(58, 45, 35, 0.82)', 1.6);
  drawChartLabel(ctx, 'Every chart is drawn once, for one visitor.', 76, 1162, {
    font: `italic 400 18px ${FONT_SERIF}`,
    fill: 'rgba(58, 45, 35, 0.78)',
    baseline: 'alphabetic',
  });
  drawChartLabel(ctx, 'The Drowned Almanac', W - 76, 1142, {
    font: `italic 500 24px ${FONT_SERIF}`,
    fill: 'rgba(58, 45, 35, 0.84)',
    align: 'right',
    baseline: 'alphabetic',
  });
  drawSpaced(ctx, 'A LIVING COPPERPLATE · FOLIO XVII', W - 76, 1164, `500 9px ${FONT_SANS}`, 'rgba(58, 45, 35, 0.6)', 1.8, 'right');

  // Faint paper grain on top of everything to bind print and lettering.
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = '#4d3a24';
  let s = seedNumber || 1;
  const rand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296);
  };
  for (let i = 0; i < 2600; i++) {
    ctx.fillRect(rand() * W, rand() * H, 1, 1);
  }
  ctx.restore();

  return { name: mapName, dateLabel, moonName: moon.name };
}
