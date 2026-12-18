// 2D canvas artwork used as textures: hologram panel, platform rings, tool orbs.
const FONT = '"Noto Sans Thai", "Sukhumvit Set", "Thonburi", "Leelawadee UI", "Segoe UI", Tahoma, sans-serif';
const CYAN = '#5fe1ff';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function chamferPath(ctx, x, y, w, h, c) {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function glowStroke(ctx, color, width, blur) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.stroke();
  ctx.restore();
}

function fitFont(ctx, text, weight, maxPx, minPx, maxWidth) {
  let px = maxPx;
  for (; px > minPx; px -= 2) {
    ctx.font = `${weight} ${px}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) break;
  }
  ctx.font = `${weight} ${px}px ${FONT}`;
  return px;
}

// Draw one centred line that can never leave the panel, even when the browser measures or
// centres Thai/mixed text wrongly (iPhone 15 Pro Max put the name off-centre and past the edge,
// 2026-12-17): draw it left-aligned on a scratch canvas, find the real inked columns from the
// pixels, then copy that strip centred on cx and shrunk to fit maxW. Shadow/glow of ctx applies.
let scratch = null;
export const textBoxes = [];        // [{ text, x0, x1 }] of the last drawPanel (tests)
function drawLine(ctx, text, weight, maxPx, minPx, maxW, cx, baseY, fill) {
  if (!text) return;
  let px = fitFont(ctx, text, weight, maxPx, minPx, maxW);
  const font = `${weight} ${px}px ${FONT}`;
  const est = Math.ceil(ctx.measureText(text).width);
  const pad = Math.ceil(px * 0.6);
  const w = Math.min(8192, Math.max(64, est * 2 + pad * 2 + 200)), h = Math.ceil(px * 1.9);
  if (!scratch) scratch = document.createElement('canvas');
  scratch.width = w; scratch.height = h;
  const s = scratch.getContext('2d', { willReadFrequently: true });
  s.clearRect(0, 0, w, h);
  s.font = font; s.textAlign = 'left'; s.textBaseline = 'alphabetic'; s.fillStyle = fill;
  const base = Math.round(px * 1.35);
  s.fillText(text, pad, base);
  const data = s.getImageData(0, 0, w, h).data;
  let x0 = -1, x1 = -1;
  for (let x = 0; x < w && x0 < 0; x++) for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 8) { x0 = x; break; }
  for (let x = w - 1; x >= 0 && x1 < 0; x--) for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 8) { x1 = x + 1; break; }
  if (x0 < 0) return;                                         // nothing drawn (font missing glyphs)
  const ink = x1 - x0, k = Math.min(1, maxW / ink);
  const dw = ink * k, dh = h * k;
  ctx.drawImage(scratch, x0, 0, ink, h, cx - dw / 2, baseY - base * k, dw, dh);
  textBoxes.push({ text, x0: cx - dw / 2, x1: cx + dw / 2 });
}

export function thaiDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  try {
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return iso;
  }
}

/** Hologram certificate panel. photo may be null (placeholder drawn). */
export function drawPanel(canvas, { heading, course, label, name, nameEn, dateLabel, date, photo, logo, logoPlate, trainers }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const m = 24, c = 56;

  // body
  chamferPath(ctx, m, m, W - 2 * m, H - 2 * m, c);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(18, 70, 120, 0.78)');
  g.addColorStop(1, 'rgba(8, 34, 70, 0.82)');
  ctx.fillStyle = g;
  ctx.fill();
  glowStroke(ctx, CYAN, 5, 26);
  chamferPath(ctx, m + 18, m + 18, W - 2 * m - 36, H - 2 * m - 36, c - 12);
  glowStroke(ctx, 'rgba(140, 230, 255, 0.45)', 2, 0);

  // fine grid inside
  ctx.save();
  chamferPath(ctx, m + 18, m + 18, W - 2 * m - 36, H - 2 * m - 36, c - 12);
  ctx.clip();
  ctx.strokeStyle = 'rgba(95, 225, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.restore();

  // corner brackets
  ctx.save();
  ctx.strokeStyle = '#9ef3ff'; ctx.lineWidth = 9; ctx.shadowColor = CYAN; ctx.shadowBlur = 18; ctx.lineCap = 'round';
  const L = 70;
  [[m + 4, m + c + L, m + 4, m + c, m + c, m + 4, m + c + L, m + 4],
   [W - m - 4, m + c + L, W - m - 4, m + c, W - m - c, m + 4, W - m - c - L, m + 4],
   [m + 4, H - m - c - L, m + 4, H - m - c, m + c, H - m - 4, m + c + L, H - m - 4],
   [W - m - 4, H - m - c - L, W - m - 4, H - m - c, W - m - c, H - m - 4, W - m - c - L, H - m - 4]]
    .forEach((p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.lineTo(p[6], p[7]); ctx.stroke(); });
  // top dashes
  ctx.lineWidth = 6;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(W / 2 - 330 + i * 18, m + 2); ctx.lineTo(W / 2 - 318 + i * 18, m + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2 + 230 + i * 18, m + 2); ctx.lineTo(W / 2 + 242 + i * 18, m + 2); ctx.stroke();
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const maxW = W - 2 * m - 90;

  // logo
  if (logo && logo.naturalWidth) {
    const lh = 50, lw = logo.naturalWidth * lh / logo.naturalHeight, lx = (W - lw) / 2, ly = 66;
    if (logoPlate) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.shadowColor = 'rgba(95,225,255,.6)'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.roundRect(lx - 22, ly - 12, lw + 44, lh + 24, 14); ctx.fill();
      ctx.restore();
    }
    ctx.drawImage(logo, lx, ly, lw, lh);
  }

  // heading
  fitFont(ctx, heading, 800, 60, 30, maxW);
  const hg = ctx.createLinearGradient(0, 120, 0, 180);
  hg.addColorStop(0, '#c9fbff');
  hg.addColorStop(1, '#4fcfff');
  ctx.save();
  ctx.fillStyle = hg; ctx.shadowColor = CYAN; ctx.shadowBlur = 18;
  ctx.fillText(heading, W / 2, 182);
  ctx.restore();

  // course
  ctx.fillStyle = '#ffffff';
  fitFont(ctx, course, 800, 40, 22, maxW);
  ctx.fillText(course, W / 2, 234);

  // recipient: label, Thai name, English name — drawLine keeps every line inside maxW
  textBoxes.length = 0;
  drawLine(ctx, label, 500, 26, 16, maxW, W / 2, 280, '#a9dcf5');
  ctx.save();
  ctx.shadowColor = 'rgba(95,225,255,.8)'; ctx.shadowBlur = 10;
  drawLine(ctx, name, 700, 46, 22, maxW, W / 2, 330, '#ffffff');
  if (nameEn) drawLine(ctx, nameEn, 600, 34, 18, maxW, W / 2, 374, '#ffffff');
  ctx.restore();

  // date
  if (date) drawLine(ctx, `${dateLabel} ${date}`, 400, 26, 16, maxW, W / 2, 414, '#a9dcf5');

  // trainers (under the photo)
  if (trainers) {
    ctx.save();
    ctx.shadowColor = 'rgba(95,225,255,.6)'; ctx.shadowBlur = 8;
    drawLine(ctx, trainers, 600, 28, 16, maxW, W / 2, 800, '#d8f6ff');
    ctx.restore();
  }

  // photo
  const pw = 560, ph = 315, px = (W - pw) / 2, py = 440;
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
  if (photo && photo.naturalWidth) {
    const s = Math.max(pw / photo.naturalWidth, ph / photo.naturalHeight);
    const dw = photo.naturalWidth * s, dh = photo.naturalHeight * s;
    ctx.drawImage(photo, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
  } else {
    const pg = ctx.createLinearGradient(px, py, px + pw, py + ph);
    pg.addColorStop(0, '#0e3a63'); pg.addColorStop(1, '#0a2546');
    ctx.fillStyle = pg; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(95,225,255,.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 200, py + 210); ctx.lineTo(px + 260, py + 140); ctx.lineTo(px + 310, py + 190);
    ctx.lineTo(px + 340, py + 165); ctx.lineTo(px + 380, py + 210); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + 350, py + 110, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(169,220,245,.8)'; ctx.font = `500 24px ${FONT}`;
    ctx.fillText('ภาพบรรยากาศงานอบรม', W / 2, py + 262);
  }
  ctx.restore();
  ctx.beginPath(); ctx.rect(px, py, pw, ph);
  glowStroke(ctx, CYAN, 4, 16);

  // circuit traces left/right of photo
  ctx.save();
  ctx.strokeStyle = 'rgba(95,225,255,.45)'; ctx.lineWidth = 2;
  const traces = [[px - 20, py + 60, px - 90, py + 60, px - 120, py + 90, px - 180, py + 90],
    [px - 20, py + 200, px - 70, py + 200, px - 100, py + 230, px - 200, py + 230],
    [px + pw + 20, py + 80, px + pw + 80, py + 80, px + pw + 110, py + 50, px + pw + 190, py + 50],
    [px + pw + 20, py + 240, px + pw + 100, py + 240, px + pw + 130, py + 270, px + pw + 200, py + 270]];
  traces.forEach((t) => {
    ctx.beginPath(); ctx.moveTo(t[0], t[1]);
    for (let i = 2; i < t.length; i += 2) ctx.lineTo(t[i], t[i + 1]);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(t[t.length - 2], t[t.length - 1], 4, 0, Math.PI * 2); ctx.fillStyle = CYAN; ctx.fill();
  });
  ctx.restore();
}

/** Platform top: concentric neon rings. */
export function drawPlatformTop(canvas) {
  const ctx = canvas.getContext('2d');
  const S = canvas.width, C = S / 2;
  ctx.clearRect(0, 0, S, S);
  const ring = (r, color, w, blur, dash) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(C, C, r, 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.shadowColor = color; ctx.shadowBlur = blur;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke(); ctx.restore();
  };
  const glow = ctx.createRadialGradient(C, C, 0, C, C, C);
  glow.addColorStop(0, 'rgba(95,225,255,0.55)');
  glow.addColorStop(0.35, 'rgba(60,150,255,0.18)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, S, S);
  ring(C * 0.96, '#5fe1ff', 8, 24);
  ring(C * 0.9, '#b46bff', 10, 18, [60, 22]);
  ring(C * 0.82, 'rgba(140,230,255,.6)', 3, 0);
  ctx.save();
  ctx.strokeStyle = 'rgba(140,230,255,.7)'; ctx.lineWidth = 3;
  for (let a = 0; a < 360; a += 5) {
    const r1 = C * 0.72, r2 = a % 30 === 0 ? C * 0.79 : C * 0.76, t = a * Math.PI / 180;
    ctx.beginPath(); ctx.moveTo(C + r1 * Math.cos(t), C + r1 * Math.sin(t)); ctx.lineTo(C + r2 * Math.cos(t), C + r2 * Math.sin(t)); ctx.stroke();
  }
  ctx.restore();
  ring(C * 0.6, '#5fe1ff', 12, 30);
  ring(C * 0.52, 'rgba(180,107,255,.8)', 4, 10, [18, 12]);
  ring(C * 0.36, 'rgba(95,225,255,.9)', 5, 20);
  ring(C * 0.2, 'rgba(255,255,255,.7)', 3, 14);
}

/** Vertical alpha gradient for the light beam. */
export function drawBeam(canvas) {
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, canvas.height, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let x = 0; x < canvas.width; x += 16) ctx.fillRect(x, 0, 2, canvas.height);
}

export function drawDot(canvas) {
  const ctx = canvas.getContext('2d');
  const S = canvas.width, C = S / 2;
  const g = ctx.createRadialGradient(C, C, 0, C, C, C);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(160,240,255,.8)');
  g.addColorStop(1, 'rgba(95,225,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
}

// ---- tool icons -----------------------------------------------------------
function grad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

const ICONS = {
  GEMINI(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(0, 0, s, 0);
    ctx.quadraticCurveTo(0, 0, 0, s);
    ctx.quadraticCurveTo(0, 0, -s, 0);
    ctx.quadraticCurveTo(0, 0, 0, -s);
    ctx.fillStyle = grad(ctx, -s, -s, s, s, ['#4f8dff', '#9b6bff', '#e66bd6']);
    ctx.fill();
  },
  GEMS(ctx, s) {
    const t = -s * 0.55, mid = -s * 0.1;
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, t); ctx.lineTo(s * 0.55, t); ctx.lineTo(s * 0.95, mid); ctx.lineTo(0, s * 0.95); ctx.lineTo(-s * 0.95, mid); ctx.closePath();
    ctx.fillStyle = grad(ctx, -s, -s, s, s, ['#e3b5ff', '#9b4dff', '#5b2bd6']);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = s * 0.06;
    ctx.beginPath();
    ctx.moveTo(-s * 0.95, mid); ctx.lineTo(s * 0.95, mid);
    ctx.moveTo(-s * 0.55, t); ctx.lineTo(-s * 0.25, mid); ctx.lineTo(0, s * 0.95); ctx.lineTo(s * 0.25, mid); ctx.lineTo(s * 0.55, t);
    ctx.moveTo(-s * 0.25, mid); ctx.lineTo(0, t); ctx.lineTo(s * 0.25, mid);
    ctx.stroke();
  },
  'DEEP RESEARCH'(ctx, s) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = grad(ctx, -s, -s, s, s, ['#7fd7ff', '#3d7bff']);
    ctx.lineWidth = s * 0.16;
    ctx.beginPath(); ctx.arc(-s * 0.15, -s * 0.15, s * 0.52, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.25, s * 0.25); ctx.lineTo(s * 0.8, s * 0.8); ctx.stroke();
    ctx.lineWidth = s * 0.08; ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.0); ctx.lineTo(-s * 0.25, -s * 0.25); ctx.lineTo(-s * 0.05, -s * 0.1); ctx.lineTo(s * 0.15, -s * 0.4); ctx.stroke();
  },
  CANVAS(ctx, s) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = grad(ctx, -s, -s, s, s, ['#7ff2e0', '#2fb6d8']);
    ctx.lineWidth = s * 0.14;
    ctx.strokeRect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.15;
    ctx.beginPath(); ctx.moveTo(-s * 0.35, s * 0.35); ctx.lineTo(s * 0.45, -s * 0.45); ctx.stroke();
    ctx.fillStyle = '#ffd36b';
    ctx.beginPath(); ctx.moveTo(-s * 0.5, s * 0.5); ctx.lineTo(-s * 0.42, s * 0.2); ctx.lineTo(-s * 0.2, s * 0.42); ctx.closePath(); ctx.fill();
  },
  NOTEBOOKLM(ctx, s) {
    ctx.fillStyle = grad(ctx, -s, -s, s, s, ['#8fc4ff', '#3a6fe0']);
    ctx.beginPath(); ctx.roundRect(-s * 0.6, -s * 0.85, s * 1.25, s * 1.7, s * 0.15); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) ctx.fillRect(-s * 0.3, -s * 0.5 + i * s * 0.32, s * 0.7, s * 0.09);
    ctx.fillStyle = '#d6e8ff';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-s * 0.6, -s * 0.65 + i * s * 0.32, s * 0.08, 0, Math.PI * 2); ctx.fill(); }
  },
  IMAGEN(ctx, s) {
    ctx.fillStyle = grad(ctx, -s, -s, s, s, ['#ffd37a', '#f08a2c']);
    ctx.beginPath(); ctx.roundRect(-s * 0.8, -s * 0.65, s * 1.6, s * 1.35, s * 0.18); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-s * 0.65, s * 0.55); ctx.lineTo(-s * 0.2, -s * 0.05); ctx.lineTo(s * 0.1, s * 0.3); ctx.lineTo(s * 0.3, s * 0.1); ctx.lineTo(s * 0.65, s * 0.55); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.35, -s * 0.3, s * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(s * 0.75, -s * 0.75);
    ICONS.GEMINI(ctx, s * 0.32);
    ctx.restore();
  },
  WORKSPACE(ctx, s) {
    const cols = ['#ea4335', '#fbbc04', '#34a853', '#4285f4'];
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + i * Math.PI / 2);
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.ellipse(0, -s * 0.45, s * 0.26, s * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
};

/** Glass orb with icon and label underneath. Canvas should be 256 x 320. */
export function drawOrb(canvas, label) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, R = W * 0.4, cx = W / 2, cy = R + 14;
  ctx.clearRect(0, 0, W, canvas.height);
  // bubble
  const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
  g.addColorStop(0, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.55, 'rgba(120,200,255,0.18)');
  g.addColorStop(1, 'rgba(95,225,255,0.45)');
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  glowStroke(ctx, 'rgba(160,240,255,.95)', 4, 18);
  // highlight
  ctx.beginPath(); ctx.ellipse(cx - R * 0.35, cy - R * 0.5, R * 0.32, R * 0.14, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  // icon
  ctx.save();
  ctx.translate(cx, cy);
  (ICONS[label] || ICONS.GEMINI)(ctx, R * 0.52);
  ctx.restore();
  // label
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  fitFont(ctx, label, 800, 30, 16, W - 8);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.shadowBlur = 8;
  ctx.fillText(label, cx, cy + R + 40);
  ctx.restore();
}

// ---- selfie frame (mode 2, user request 2026-12-17) -------------------------
// A neon photo frame drawn over the camera picture: logo, heading and course on top, a floating
// name sign centred at the bottom, and the mascot with the 7 tool orbs circling it in the
// bottom-right corner. All sizes follow u = 1% of the short screen side, so the same code fits
// portrait and landscape. uiBottom / uiRight keep clear of the on-screen buttons.
export function selfieLayout(W, H, uiBottom, uiRight = 0) {
  const land = W > H, u = Math.min(W, H) / 100, m = 2.5 * u;
  const L = { land, u, m, W, H, uiRight, logoY: m + 3 * u, logoH: 6.5 * u, headY: m + 17 * u, courseY: m + 22.5 * u,
    headPx: 5.4 * u, coursePx: 3.6 * u };
  // landscape: logo + heading a bit smaller (user 2026-12-18)
  if (land) Object.assign(L, { logoH: 5.2 * u, headY: m + 14.2 * u, courseY: m + 19 * u, headPx: 4.4 * u, coursePx: 3 * u });
  // portrait: the top block a little lower (user 2026-12-18)
  else Object.assign(L, { logoY: m + 11 * u, headY: m + 25 * u, courseY: m + 30.5 * u });
  // floating name sign: horizontal, centred at the bottom (user 2026-12-17), both orientations.
  // k scales its text. Landscape (user: too big, covered people): smaller, almost on the frame
  // edge — the buttons sit in a column on the right there, so nothing covers the bottom.
  // The sign sits at the frame's bottom edge; the on-screen buttons may cover it while aiming —
  // they are not part of the photo (user 2026-12-18). The mascot stays clear of the buttons:
  // above the sign (portrait) or above the button row (landscape, uiBottom).
  const edge = H - m - 2 * u, aboveRow = H - Math.max(uiBottom, m + 2 * u);
  if (!land) {
    const sh = 28 * u, sw = W - 2 * m - 8 * u;
    L.sign = { x: (W - sw) / 2, y: edge - sh - 0.5 * u, w: sw, h: sh, k: 1 };
    L.mascot = { cx: W - m - 20 * u, by: L.sign.y - 2.5 * u, h: 30 * u };
  } else {
    const k = 0.65, sh = 28 * u * k, sw = Math.min(W * 0.325, 72 * u);   // 2026-12-18: another −10%
    L.sign = { x: (W - sw) / 2, y: edge - sh - 0.5 * u, w: sw, h: sh, k };
    L.mascot = { cx: W - uiRight - m - 22 * u, by: aboveRow, h: 28 * u };
  }
  return L;
}

/** Everything of the frame that does not move: border, logo, heading, name box. */
export function drawSelfieStatic(canvas, L, d) {
  const ctx = canvas.getContext('2d');
  const { W, H, u, m } = L;
  ctx.clearRect(0, 0, W, H);
  textBoxes.length = 0;
  // soft dark edge so the neon reads on any background
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(3,10,25,0)'); v.addColorStop(1, 'rgba(3,10,25,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  // border: chamfered neon frame + inner thin line + corner brackets
  const c = 7 * u;
  chamferPath(ctx, m, m, W - 2 * m, H - 2 * m, c);
  glowStroke(ctx, CYAN, 0.7 * u, 3 * u);
  chamferPath(ctx, m + 1.6 * u, m + 1.6 * u, W - 2 * m - 3.2 * u, H - 2 * m - 3.2 * u, c - 1.2 * u);
  glowStroke(ctx, 'rgba(180,107,255,.7)', 0.3 * u, 1.2 * u);
  ctx.save();
  ctx.strokeStyle = '#9ef3ff'; ctx.lineWidth = 1.1 * u; ctx.lineCap = 'round'; ctx.shadowColor = CYAN; ctx.shadowBlur = 2.2 * u;
  const k = 9 * u, e = m + 0.6 * u;
  [[e, e + c + k, e, e + c, e + c, e, e + c + k, e],
   [W - e, e + c + k, W - e, e + c, W - e - c, e, W - e - c - k, e],
   [e, H - e - c - k, e, H - e - c, e + c, H - e, e + c + k, H - e],
   [W - e, H - e - c - k, W - e, H - e - c, W - e - c, H - e, W - e - c - k, H - e]]
    .forEach((p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.lineTo(p[6], p[7]); ctx.stroke(); });
  ctx.restore();
  // logo on its white plate
  let ly = L.logoY;
  if (d.logo && d.logo.naturalWidth) {
    const lh = L.logoH, lw = d.logo.naturalWidth * lh / d.logo.naturalHeight, lx = (W - lw) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.93)'; ctx.shadowColor = 'rgba(95,225,255,.6)'; ctx.shadowBlur = 2 * u;
    ctx.beginPath(); ctx.roundRect(lx - 2.4 * u, ly - 1.2 * u, lw + 4.8 * u, lh + 2.4 * u, 1.6 * u); ctx.fill();
    ctx.restore();
    ctx.drawImage(d.logo, lx, ly, lw, lh);
  }
  // heading + course (as on the hologram certificate)
  const topW = W - 2 * m - 16 * u;
  ctx.save();
  ctx.shadowColor = CYAN; ctx.shadowBlur = 2 * u;
  drawLine(ctx, d.heading, 800, L.headPx, 2.6 * u, topW, W / 2, L.headY, '#c9fbff');
  ctx.restore();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 1.2 * u;
  drawLine(ctx, d.course, 800, L.coursePx, 2 * u, topW, W / 2, L.courseY, '#ffffff');
  ctx.restore();
  return textBoxes.slice();
}

/**
 * Floating name sign (drawn once into its own full-size canvas, moved up/down per frame):
 * label, Thai name, English name, date, trainers — the details of the hologram certificate.
 */
export function drawSelfieSign(canvas, L, d) {
  const ctx = canvas.getContext('2d');
  const s = L.sign, u = L.u * (s.k || 1);        // every size of the sign scales with k
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  textBoxes.length = 0;
  const c = 3.2 * u;
  // soft light under the sign (it hovers)
  ctx.save();
  const lg = ctx.createRadialGradient(s.x + s.w / 2, s.y + s.h + 1.4 * u, 0, s.x + s.w / 2, s.y + s.h + 1.4 * u, s.w * 0.45);
  lg.addColorStop(0, 'rgba(95,225,255,.35)'); lg.addColorStop(1, 'rgba(95,225,255,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.ellipse(s.x + s.w / 2, s.y + s.h + 1.4 * u, s.w * 0.45, 1.6 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // body like the hologram panel
  chamferPath(ctx, s.x, s.y, s.w, s.h, c);
  const g = ctx.createLinearGradient(0, s.y, 0, s.y + s.h);
  g.addColorStop(0, 'rgba(18, 70, 120, 0.84)'); g.addColorStop(1, 'rgba(8, 34, 70, 0.88)');
  ctx.fillStyle = g; ctx.fill();
  glowStroke(ctx, CYAN, 0.45 * u, 2.2 * u);
  chamferPath(ctx, s.x + 1 * u, s.y + 1 * u, s.w - 2 * u, s.h - 2 * u, c - 0.6 * u);
  glowStroke(ctx, 'rgba(140,230,255,.45)', 0.18 * u, 0);
  ctx.save();
  ctx.strokeStyle = '#9ef3ff'; ctx.lineWidth = 0.6 * u; ctx.lineCap = 'round'; ctx.shadowColor = CYAN; ctx.shadowBlur = 1.4 * u;
  const k = 4 * u;
  [[s.x, s.y + c + k, s.x, s.y + c, s.x + c, s.y, s.x + c + k, s.y],
   [s.x + s.w, s.y + c + k, s.x + s.w, s.y + c, s.x + s.w - c, s.y, s.x + s.w - c - k, s.y],
   [s.x, s.y + s.h - c - k, s.x, s.y + s.h - c, s.x + c, s.y + s.h, s.x + c + k, s.y + s.h],
   [s.x + s.w, s.y + s.h - c - k, s.x + s.w, s.y + s.h - c, s.x + s.w - c, s.y + s.h, s.x + s.w - c - k, s.y + s.h]]
    .forEach((p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.lineTo(p[6], p[7]); ctx.stroke(); });
  ctx.restore();
  const cx = s.x + s.w / 2, mw = s.w - 6 * u;
  drawLine(ctx, d.label, 500, 2.6 * u, 1.6 * u, mw, cx, s.y + 4.8 * u, '#a9dcf5');
  ctx.save();
  ctx.shadowColor = 'rgba(95,225,255,.8)'; ctx.shadowBlur = 1.2 * u;
  drawLine(ctx, d.name, 700, 5.2 * u, 2.4 * u, mw, cx, s.y + 10.6 * u, '#ffffff');
  if (d.nameEn) drawLine(ctx, d.nameEn, 600, 3.6 * u, 1.8 * u, mw, cx, s.y + 15.2 * u, '#ffffff');
  ctx.restore();
  if (d.date) drawLine(ctx, `${d.dateLabel} ${d.date}`, 400, 2.7 * u, 1.6 * u, mw, cx, s.y + 19.8 * u, '#a9dcf5');
  if (d.trainers) {
    ctx.save();
    ctx.shadowColor = 'rgba(95,225,255,.6)'; ctx.shadowBlur = 0.8 * u;
    drawLine(ctx, d.trainers, 600, 2.3 * u, 1.3 * u, mw, cx, s.y + 24.6 * u, '#d8f6ff');
    ctx.restore();
  }
  return textBoxes.slice();
}

/** Mascot in the bottom-right corner with the 7 tool orbs circling it (call every frame). */
export function drawSelfieMascot(ctx, L, d, t) {
  const { cx, by, h } = L.mascot, u = L.u;
  const rx = h * 0.45, ry = h * 0.13, cy = by - h * 0.2, os = h * 0.3;
  // glowing pad under the mascot
  ctx.save();
  const pg = ctx.createRadialGradient(cx, by - h * 0.03, 0, cx, by - h * 0.03, rx * 1.1);
  pg.addColorStop(0, 'rgba(95,225,255,.55)'); pg.addColorStop(1, 'rgba(95,225,255,0)');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.ellipse(cx, by - h * 0.03, rx * 1.1, ry * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(95,225,255,.8)'; ctx.lineWidth = 0.35 * u; ctx.shadowColor = CYAN; ctx.shadowBlur = 1.5 * u;
  ctx.beginPath(); ctx.ellipse(cx, by - h * 0.03, rx * 0.8, ry * 0.75, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  const n = d.orbs.length;
  const items = d.orbs.map((o, i) => {
    const a = t * 0.55 + (i / n) * Math.PI * 2;
    return { o, x: cx + Math.sin(a) * rx, y: cy + Math.cos(a) * ry, z: Math.cos(a) };
  });
  const drawOrbAt = (it) => {
    const s = os * (0.78 + 0.22 * (it.z + 1) / 2), w = s, hh = s * it.o.height / it.o.width;
    ctx.globalAlpha = 0.65 + 0.35 * (it.z + 1) / 2;
    ctx.drawImage(it.o, it.x - w / 2, it.y - w * 0.55, w, hh);
    ctx.globalAlpha = 1;
  };
  items.filter((it) => it.z < 0).sort((a, b) => a.z - b.z).forEach(drawOrbAt);
  if (d.mascot && d.mascot.naturalWidth) {
    const bob = Math.sin(t * 0.8) * h * 0.015, mw = h * d.mascot.naturalWidth / d.mascot.naturalHeight;
    ctx.drawImage(d.mascot, cx - mw / 2, by - h + bob - h * 0.04, mw, h);
  }
  items.filter((it) => it.z >= 0).sort((a, b) => a.z - b.z).forEach(drawOrbAt);
}

/** Plain branded background for the "full image" download (no camera). */
export function drawBackdrop(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#071226'); g.addColorStop(0.55, '#0b1c3a'); g.addColorStop(1, '#050b18');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = ctx.createRadialGradient(W / 2, H * 0.7, 0, W / 2, H * 0.7, Math.max(W, H) * 0.6);
  r.addColorStop(0, 'rgba(40,110,200,.35)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(95,225,255,.06)'; ctx.lineWidth = 1;
  const step = Math.round(40 * (W / 400));
  for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}
