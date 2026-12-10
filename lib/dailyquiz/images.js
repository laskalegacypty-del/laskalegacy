// Browser-only: draws the branded share images on a canvas.
//   drawResultImage  - a player's result, 1080 x 1920 (WhatsApp Status / Instagram Story)
//   drawPromoImage   - "this week's quiz is out" for you to share, story (1080 x 1920) or square (1080 x 1080)
import QRCode from 'qrcode';
import { QUIZ_URL } from './shared';

const BRAND = { teal: '#0097b2', purple: '#5e17eb', black: '#000000', white: '#ffffff', green: '#16a34a', red: '#dc2626' };
const DISPLAY = "'Montserrat', 'Arial Black', sans-serif";
const BODY = "'Inter', Arial, sans-serif";

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// The white Laska Legacy logo (icon and name) on a transparent background, already cropped tight (487 x 380).
const LOGO_CROP = { x: 0, y: 0, w: 487, h: 380 };
const loadLogo = () => loadImage('/logo-white.png');
function drawLogo(ctx, logo, cx, y, h) {
  if (!logo) return;
  h = h * 0.8; // the wide logo is shorter than the old tall one; keep a similar footprint
  const w = (LOGO_CROP.w / LOGO_CROP.h) * h;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logo, LOGO_CROP.x, LOGO_CROP.y, LOGO_CROP.w, LOGO_CROP.h, cx - w / 2, y, w, h);
}

async function ready() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`900 100px Montserrat`), document.fonts.load(`800 40px Montserrat`),
      document.fonts.load(`700 40px Inter`), document.fonts.load(`500 40px Inter`),
    ]);
  } catch { /* fall back to system fonts */ }
}

async function qr(url, size) {
  const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: size, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
  return loadImage(dataUrl);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function background(ctx, w, h) {
  ctx.fillStyle = BRAND.black;
  ctx.fillRect(0, 0, w, h);
  let g = ctx.createRadialGradient(w * 0.15, h * 0.05, 0, w * 0.15, h * 0.05, w * 1.0);
  g.addColorStop(0, 'rgba(0,151,178,0.55)'); g.addColorStop(1, 'rgba(0,151,178,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createRadialGradient(w * 0.95, h * 0.95, 0, w * 0.95, h * 0.95, w * 1.1);
  g.addColorStop(0, 'rgba(94,23,235,0.6)'); g.addColorStop(1, 'rgba(94,23,235,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function text(ctx, str, x, y, { size = 40, weight = 700, color = BRAND.white, family = BODY, align = 'center', spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function pill(ctx, label, cx, y, { size = 44, fill = BRAND.purple, color = BRAND.white, padX = 44, height = 88 } = {}) {
  ctx.font = `800 ${size}px ${DISPLAY}`;
  const w = ctx.measureText(label).width + padX * 2;
  ctx.fillStyle = fill;
  roundRect(ctx, cx - w / 2, y, w, height, height / 2); ctx.fill();
  text(ctx, label, cx, y + height / 2 + size * 0.35, { size, weight: 800, color, family: DISPLAY });
}

function mark(ctx, cx, cy, r, ok) {
  ctx.fillStyle = ok ? BRAND.green : BRAND.red;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = BRAND.white; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (ok) { ctx.moveTo(cx - r * 0.42, cy + r * 0.02); ctx.lineTo(cx - r * 0.1, cy + r * 0.34); ctx.lineTo(cx + r * 0.46, cy - r * 0.32); }
  else { ctx.moveTo(cx - r * 0.34, cy - r * 0.34); ctx.lineTo(cx + r * 0.34, cy + r * 0.34); ctx.moveTo(cx + r * 0.34, cy - r * 0.34); ctx.lineTo(cx - r * 0.34, cy + r * 0.34); }
  ctx.stroke();
}

function header(ctx, w, logo, y, caption) {
  drawLogo(ctx, logo, w / 2, y, 290);
  text(ctx, caption, w / 2, y + 350, { size: 30, weight: 700, color: BRAND.teal, spacing: 7 });
}

function footer(ctx, w, h, qrImg, lead) {
  const box = 230, x = w / 2 - box / 2, y = h - box - 170;
  if (qrImg) {
    ctx.fillStyle = BRAND.white; roundRect(ctx, x - 16, y - 16, box + 32, box + 32, 24); ctx.fill();
    ctx.drawImage(qrImg, x, y, box, box);
  }
  text(ctx, lead, w / 2, y - 50, { size: 44, weight: 800, family: DISPLAY });
  text(ctx, 'laskalegacy.co.za/dailyquiz', w / 2, h - 70, { size: 38, weight: 700, color: BRAND.teal });
}

export async function drawResultImage({ username, score, title, weekLabel, outcomes, streak = 0, rank = null, total = 0 }) {
  await ready();
  const w = 1080, h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const [logo, qrImg] = await Promise.all([loadLogo(), qr(QUIZ_URL, 400)]);

  background(ctx, w, h);
  header(ctx, w, logo, 60, 'WEEKLY WMG QUIZ');
  text(ctx, weekLabel, w / 2, 470, { size: 36, weight: 500, color: 'rgba(255,255,255,0.7)' });

  text(ctx, `${score}/10`, w / 2, 760, { size: 330, weight: 900, family: DISPLAY });
  pill(ctx, title, w / 2, 810, { size: 50 });
  text(ctx, `@${username}`, w / 2, 985, { size: 46, weight: 700 });

  // 5 + 5 result marks, easiest to hardest
  const r = 52, gap = 130, startX = w / 2 - gap * 2;
  outcomes.slice(0, 10).forEach((ok, i) => {
    const row = Math.floor(i / 5), col = i % 5;
    mark(ctx, startX + col * gap, 1110 + row * 130, r, ok);
  });
  text(ctx, 'EASY  →  HARD', w / 2, 1345, { size: 26, weight: 700, color: 'rgba(255,255,255,0.45)', spacing: 6 });

  const bits = [];
  if (rank && total) bits.push(`#${rank} of ${total} this week`);
  if (streak > 1) bits.push(`${streak} week streak`);
  if (bits.length) text(ctx, bits.join('   ·   '), w / 2, 1415, { size: 40, weight: 700, color: '#5fd3e8' });

  footer(ctx, w, h, qrImg, 'Think you can beat me?');
  return canvas;
}

export async function drawPromoImage({ weekLabel, format = 'story' }) {
  await ready();
  const w = 1080, h = format === 'square' ? 1080 : 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const [logo, qrImg] = await Promise.all([loadLogo(), qr(QUIZ_URL, 400)]);
  background(ctx, w, h);

  if (format === 'square') {
    drawLogo(ctx, logo, 70 + 70, 50, 200);
    text(ctx, 'THIS WEEK’S', 70, 340, { size: 60, weight: 800, family: DISPLAY, align: 'left', color: BRAND.teal, spacing: 4 });
    text(ctx, 'WMG QUIZ', 70, 470, { size: 130, weight: 900, family: DISPLAY, align: 'left' });
    text(ctx, 'IS OUT!', 70, 600, { size: 130, weight: 900, family: DISPLAY, align: 'left' });
    text(ctx, '10 questions · 15 seconds each', 70, 690, { size: 38, weight: 600, align: 'left', color: 'rgba(255,255,255,0.85)' });
    text(ctx, 'Easy to hard · One go · Free', 70, 745, { size: 38, weight: 600, align: 'left', color: 'rgba(255,255,255,0.85)' });
    pill(ctx, weekLabel, 70 + 250, 800, { size: 34, height: 76, padX: 34 });
    const box = 250;
    ctx.fillStyle = BRAND.white; roundRect(ctx, w - box - 70 - 16, 380 - 16, box + 32, box + 32, 24); ctx.fill();
    if (qrImg) ctx.drawImage(qrImg, w - box - 70, 380, box, box);
    text(ctx, 'Scan to play', w - box / 2 - 70, 380 + box + 70, { size: 34, weight: 700, color: BRAND.teal });
    text(ctx, 'laskalegacy.co.za/dailyquiz', 70, h - 50, { size: 38, weight: 700, align: 'left', color: BRAND.teal });
    return canvas;
  }

  header(ctx, w, logo, 60, 'WEEKLY WMG QUIZ');
  text(ctx, 'THIS WEEK’S QUIZ', w / 2, 560, { size: 62, weight: 800, family: DISPLAY, color: BRAND.teal, spacing: 4 });
  text(ctx, 'IS OUT!', w / 2, 730, { size: 200, weight: 900, family: DISPLAY });
  pill(ctx, weekLabel, w / 2, 800, { size: 40, height: 84 });

  // difficulty ladder: ten steps, easy to hard
  const steps = 10, bw = 70, gap = 18, total = steps * bw + (steps - 1) * gap, x0 = (w - total) / 2, base = 1260;
  for (let i = 0; i < steps; i++) {
    const bh = 60 + i * 24;
    const g = ctx.createLinearGradient(0, base - bh, 0, base);
    g.addColorStop(0, i < 5 ? BRAND.teal : BRAND.purple); g.addColorStop(1, i < 5 ? '#007a91' : '#4c0fbf');
    ctx.fillStyle = g; roundRect(ctx, x0 + i * (bw + gap), base - bh, bw, bh, 14); ctx.fill();
    text(ctx, String(i + 1), x0 + i * (bw + gap) + bw / 2, base - 18, { size: 34, weight: 800, family: DISPLAY });
  }
  text(ctx, '10 questions  ·  15 seconds each  ·  one go  ·  free', w / 2, base + 90, { size: 36, weight: 600, color: 'rgba(255,255,255,0.85)' });
  text(ctx, 'Can you get 10 out of 10?', w / 2, base + 150, { size: 36, weight: 800, color: '#5fd3e8', family: DISPLAY });

  footer(ctx, w, h, qrImg, 'Scan to play');
  return canvas;
}

export const canvasToBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

// Opens the phone's share sheet with the picture attached (WhatsApp, Instagram, ...). Falls back to a download.
export async function shareOrDownload(canvas, { filename, text: message }) {
  const blob = await canvasToBlob(canvas);
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: message }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}
