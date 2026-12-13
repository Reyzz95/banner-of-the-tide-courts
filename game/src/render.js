// Canvas painting for Banner of the Tide Courts: the drowned court board,
// hand-drawn unit sprites, range overlays, turn-order bar and every panel.
// No image assets — terrain, banners and heroes are all vector shapes.

import { CLASSES, COLS, MISSIONS, ROWS, STATUS_INFO, TERRAIN } from './data.js';
import { activeUnit, effectiveAtk, effectiveMove, living, terrainAt, tileAt, unitById } from './engine.js';

export const W = 1280;
export const H = 800;
export const TILE = 71;
export const BOARD_X = 22;
export const BOARD_Y = 86;
export const PANEL_X = 892;

const INK = '#eaf4fb';
const DIM = '#9db8c9';
const GOLD = '#e3b964';
const PANEL = 'rgba(13,34,52,0.97)';
const EDGE = 'rgba(227,185,100,0.45)';

export const tileCenter = (x, y) => ({
  x: BOARD_X + x * TILE + TILE / 2,
  y: BOARD_Y + y * TILE + TILE / 2,
});
export function pixelToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || PANEL; ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, str, x, y, size, color, align, weight, font) {
  ctx.font = (weight || '600') + ' ' + size + 'px ' + (font || 'Georgia, serif');
  ctx.fillStyle = color || INK;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxWidth, lineHeight, size, color) {
  ctx.font = '400 ' + size + 'px Georgia, serif';
  ctx.fillStyle = color || DIM;
  ctx.textAlign = 'left';
  const words = String(str).split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy); yy += lineHeight; line = word;
    } else line = trial;
  }
  if (line) { ctx.fillText(line, x, yy); yy += lineHeight; }
  return yy;
}

export function button(ctx, view, id, x, y, w, h, label, opts) {
  const o = opts || {};
  const hover = view.mouse && view.mouse.x >= x && view.mouse.x <= x + w
    && view.mouse.y >= y && view.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 9);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (o.disabled) { grad.addColorStop(0, '#22384c'); grad.addColorStop(1, '#182a3c'); }
  else if (o.primary) { grad.addColorStop(0, hover ? '#f0cd82' : '#dfb45e'); grad.addColorStop(1, '#b98a35'); }
  else { grad.addColorStop(0, hover ? '#2c5878' : '#21455f'); grad.addColorStop(1, '#16334a'); }
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = o.primary ? '#ffe9b0' : EDGE; ctx.lineWidth = 1.3; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (o.sub ? -2 : 5), o.size || 16,
    o.disabled ? '#6d8799' : o.primary ? '#2a1d05' : INK, 'center', '700');
  if (o.sub) text(ctx, o.sub, x + w / 2, y + h / 2 + 15, 11.5,
    o.disabled ? '#5c7486' : o.primary ? '#5c4512' : DIM, 'center', '400');
  if (!o.disabled) view.buttons.push({ id, x, y, w, h, data: o.data });
}

// --- Background sea and sky --------------------------------------------------
function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0d2a42');
  sky.addColorStop(0.55, '#0a2033');
  sky.addColorStop(1, '#071826');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // Moon and drifting mist bands.
  const moon = ctx.createRadialGradient(1140, 86, 6, 1140, 86, 120);
  moon.addColorStop(0, 'rgba(240,248,255,0.95)');
  moon.addColorStop(0.25, 'rgba(190,220,245,0.35)');
  moon.addColorStop(1, 'rgba(190,220,245,0)');
  ctx.fillStyle = moon; ctx.fillRect(1000, 0, 280, 240);
  ctx.fillStyle = '#eef6fd';
  ctx.beginPath(); ctx.arc(1140, 86, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(180,205,225,0.5)';
  ctx.beginPath(); ctx.arc(1130, 78, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1152, 96, 4, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(150,195,225,' + (0.045 + i * 0.012) + ')';
    const yy = 120 + i * 150 + Math.sin(time / 2600 + i * 1.7) * 8;
    ctx.beginPath();
    ctx.ellipse(640 + Math.sin(time / 3400 + i) * 60, yy, 760, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant drowned towers.
  ctx.fillStyle = 'rgba(16,44,66,0.85)';
  for (const [tx, th, tw] of [[40, 210, 54], [118, 150, 40], [1086, 180, 48], [1176, 250, 60]]) {
    ctx.fillRect(tx, H - th, tw, th);
    ctx.beginPath();
    ctx.moveTo(tx - 6, H - th); ctx.lineTo(tx + tw / 2, H - th - 44); ctx.lineTo(tx + tw + 6, H - th);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,205,110,0.75)';
    for (let wy = H - th + 26; wy < H - 30; wy += 34) {
      if (hash(tx, wy, 7) > 0.45) ctx.fillRect(tx + tw / 2 - 4, wy, 8, 11);
    }
    ctx.fillStyle = 'rgba(16,44,66,0.85)';
  }
  // Sea sparkle at the foot of the screen.
  ctx.strokeStyle = 'rgba(140,205,240,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const sx = hash(i, 3, 11) * W;
    const sy = H - 8 - hash(i, 5, 13) * 46;
    const len = 18 + hash(i, 7, 17) * 42 + Math.sin(time / 700 + i) * 6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + len, sy); ctx.stroke();
  }
}

// --- Terrain tiles -----------------------------------------------------------
function drawTile(ctx, state, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const kind = tileAt(state, x, y);
  const checker = (x + y) % 2 === 0;
  const bases = {
    '.': checker ? '#31536b' : '#2b4a61',
    ',': checker ? '#3d6b52' : '#37634b',
    'F': checker ? '#2c5a44' : '#27523e',
    'H': checker ? '#6d7a52' : '#64704b',
    '~': '#155e86',
    '=': '#8a6a45',
    '+': checker ? '#54677f' : '#4c5f76',
    '#': '#3c4654',
    's': checker ? '#9c8a5e' : '#928052',
  };
  ctx.fillStyle = bases[kind];
  ctx.fillRect(px, py, TILE, TILE);
  // Stone seams / grass flecks, deterministic per tile.
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  for (let i = 0; i < 4; i++) {
    const fx = px + 8 + hash(x, y, i) * (TILE - 16);
    const fy = py + 8 + hash(y, x, i + 9) * (TILE - 16);
    ctx.fillStyle = kind === '~' ? 'rgba(190,235,255,0.5)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.ellipse(fx, fy, 3.2, 1.6, hash(x, y, i + 3), 0, Math.PI * 2); ctx.fill();
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (kind === '~') {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, '#1a6f9c'); grad.addColorStop(1, '#0f4a73');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,235,255,0.55)'; ctx.lineWidth = 2.2;
    for (let r = 0; r < 3; r++) {
      const wy = py + 16 + r * 20 + Math.sin(time / 520 + x * 1.3 + r) * 2.4;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 8 + s * 14;
        const yy = wy + Math.sin(time / 380 + s * 1.4 + y) * 2.2;
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (kind === '=') {
    ctx.fillStyle = '#a37c4f'; ctx.fillRect(px, py + 6, TILE, TILE - 12);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 1; i < 5; i++) ctx.fillRect(px + i * TILE / 5 - 1, py + 6, 2, TILE - 12);
    ctx.fillStyle = '#c9a06a';
    ctx.fillRect(px, py + 3, TILE, 5); ctx.fillRect(px, py + TILE - 8, TILE, 5);
    ctx.fillStyle = '#e8d9b8';
    for (const [sx, sy] of [[10, 14], [TILE - 12, 20], [16, TILE - 18], [TILE - 18, TILE - 14]]) {
      ctx.beginPath(); ctx.arc(px + sx, py + sy, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'F') {
    for (const [ox, oy, s] of [[-16, 8, 1], [14, 4, 0.85], [0, -10, 1.12]]) {
      const tx = cx + ox, ty = cy + oy;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(tx, ty + 20 * s, 15 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3520'; ctx.fillRect(tx - 2.4 * s, ty + 8 * s, 4.8 * s, 13 * s);
      for (let layer = 0; layer < 3; layer++) {
        const wdt = (24 - layer * 6) * s, top = ty - (22 - layer * 11) * s;
        ctx.fillStyle = ['#1e4d36', '#256244', '#2f7a52'][layer];
        ctx.beginPath();
        ctx.moveTo(tx - wdt / 2, top + 18 * s);
        ctx.lineTo(tx, top);
        ctx.lineTo(tx + wdt / 2, top + 18 * s);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(160,255,205,0.35)';
      ctx.beginPath(); ctx.arc(tx - 4 * s, ty - 14 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'H') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 16, 27, 9, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(cx, cy - 26, cx, cy + 20);
    grad.addColorStop(0, '#97a468'); grad.addColorStop(1, '#5d6a42');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - 29, cy + 18); ctx.quadraticCurveTo(cx - 12, cy - 24, cx + 2, cy - 25);
    ctx.quadraticCurveTo(cx + 20, cy - 22, cx + 29, cy + 18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,235,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 14, cy + 6); ctx.quadraticCurveTo(cx, cy - 8, cx + 15, cy + 4); ctx.stroke();
    ctx.fillStyle = '#7d8a5c';
    ctx.beginPath(); ctx.ellipse(cx + 16, cy + 14, 7, 4.4, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === '+') {
    ctx.fillStyle = '#687d99'; ctx.fillRect(px + 7, py + 12, TILE - 14, TILE - 16);
    ctx.fillStyle = '#7d94b2'; ctx.fillRect(px + 7, py + 12, TILE - 14, 9);
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 9 + i * 15, py + 4, 9, 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.strokeRect(px + 7.5, py + 12.5, TILE - 15, TILE - 17);
    // Banner pole with a gold tide-wave pennant.
    ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, py + 34); ctx.lineTo(cx, py - 2); ctx.stroke();
    const wave = Math.sin(time / 300 + x) * 2.4;
    ctx.fillStyle = '#c94f43';
    ctx.beginPath();
    ctx.moveTo(cx, py - 2); ctx.lineTo(cx + 24, py + 4 + wave); ctx.lineTo(cx, py + 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx + 8, py + 5 + wave / 2, 4.4, Math.PI * 0.15, Math.PI * 1.25); ctx.stroke();
  } else if (kind === '#') {
    ctx.fillStyle = '#4a5566';
    for (const [ox, oy, w2, h2] of [[-20, 6, 30, 20], [4, -8, 26, 26], [-8, 16, 36, 14], [14, 12, 20, 16]]) {
      rr(ctx, cx + ox, cy + oy, w2, h2, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(cx + ox + 3, cy + oy + 3, w2 - 6, 4);
      ctx.fillStyle = '#4a5566';
    }
    ctx.strokeStyle = 'rgba(120,220,190,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 18, cy + 22); ctx.quadraticCurveTo(cx - 6, cy + 6, cx + 8, cy + 18); ctx.stroke();
  } else if (kind === ',') {
    ctx.strokeStyle = 'rgba(190,255,200,0.55)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 7; i++) {
      const gx = px + 9 + hash(x, y, i + 21) * (TILE - 18);
      const gy = py + 14 + hash(y, x, i + 31) * (TILE - 24);
      const sway = Math.sin(time / 620 + gx * 0.08) * 2;
      ctx.beginPath(); ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + sway, gy - 7, gx + sway + 2, gy - 12); ctx.stroke();
    }
  } else if (kind === 's') {
    ctx.strokeStyle = 'rgba(255,240,200,0.4)'; ctx.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.arc(px + 14 + r * 20, py + 20 + (r % 2) * 26, 10, Math.PI * 1.05, Math.PI * 1.8);
      ctx.stroke();
    }
  } else {
    // Court stone: a faint carved tide spiral on some tiles.
    if (hash(x, y, 41) > 0.62) {
      ctx.strokeStyle = 'rgba(190,225,245,0.16)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 13, 0.4, Math.PI * 1.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 7, Math.PI, Math.PI * 2.6); ctx.stroke();
    }
  }
}

// --- Unit sprites ------------------------------------------------------------
export function drawUnit(ctx, unit, cx, cy, scale, time, opts) {
  const o = opts || {};
  const c = CLASSES[unit.cls];
  const s = (scale || 1) * (c.boss ? 1.22 : 1);
  const bob = o.still ? 0 : Math.sin(time / 420 + unit.id * 1.7) * 1.6;
  const face = unit.side === 'hero' ? 1 : -1;
  ctx.save();
  ctx.translate(cx, cy + bob);
  if (o.dim) ctx.globalAlpha = 0.55;
  // Shadow and team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(0, 24 * s, 19 * s, 6.4 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? 'rgba(94,196,255,0.95)' : 'rgba(255,110,90,0.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 24 * s, 20 * s, 7 * s, 0, 0, Math.PI * 2); ctx.stroke();
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -16 * s, 0, 24 * s);
  cloak.addColorStop(0, c.color); cloak.addColorStop(1, shade(c.color, -42));
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-13 * s, 23 * s);
  ctx.quadraticCurveTo(-15 * s, -2 * s, -8 * s, -13 * s);
  ctx.lineTo(8 * s, -13 * s);
  ctx.quadraticCurveTo(15 * s, -2 * s, 13 * s, 23 * s);
  ctx.quadraticCurveTo(0, 18 * s, -13 * s, 23 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  // Chest plate / robe front and belt.
  ctx.fillStyle = shade(c.color, 26);
  ctx.beginPath();
  ctx.moveTo(-7 * s, -11 * s); ctx.lineTo(7 * s, -11 * s);
  ctx.lineTo(5 * s, 9 * s); ctx.lineTo(-5 * s, 9 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.fillRect(-7 * s, 8 * s, 14 * s, 3 * s);
  ctx.beginPath(); ctx.arc(0, -3 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  // Head.
  ctx.fillStyle = unit.cls === 'tyrant' ? '#9fd8e8' : '#f0c49a';
  ctx.beginPath(); ctx.arc(0, -19 * s, 8.4 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26313d';
  ctx.beginPath(); ctx.arc(3.2 * face * s, -19.5 * s, 1.35 * s, 0, Math.PI * 2); ctx.fill();
  // Headgear per class.
  ctx.fillStyle = shade(c.color, -18);
  if (unit.cls === 'knight' || unit.cls === 'brute') {
    ctx.beginPath(); ctx.arc(0, -21 * s, 9.4 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-9.4 * s, -21 * s, 18.8 * s, 3 * s);
    ctx.fillStyle = c.trim;
    ctx.beginPath();
    ctx.moveTo(-2 * s, -30 * s); ctx.quadraticCurveTo(6 * face * s, -36 * s, 11 * face * s, -29 * s);
    ctx.quadraticCurveTo(4 * face * s, -28 * s, -2 * s, -27 * s);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'tyrant') {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-9 * s, -24 * s);
    for (let i = 0; i <= 4; i++) {
      ctx.lineTo((-9 + i * 4.5) * s, (i % 2 ? -33 : -26) * s);
    }
    ctx.lineTo(9 * s, -24 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#54d8f0';
    ctx.beginPath(); ctx.arc(0, -26 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'mender') {
    ctx.fillStyle = '#f4e3ba';
    ctx.beginPath(); ctx.arc(0, -20 * s, 10 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -29 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  } else {
    // Hood.
    ctx.beginPath();
    ctx.moveTo(-9.6 * s, -15 * s);
    ctx.quadraticCurveTo(-8 * s, -30 * s, 1 * s, -30 * s);
    ctx.quadraticCurveTo(10 * s, -28 * s, 9.6 * s, -15 * s);
    ctx.quadraticCurveTo(0, -21 * s, -9.6 * s, -15 * s);
    ctx.closePath(); ctx.fill();
  }
  drawWeapon(ctx, unit, s, face, time);
  ctx.restore();
}

function drawWeapon(ctx, unit, s, face, time) {
  const c = CLASSES[unit.cls];
  ctx.save();
  ctx.scale(face, 1);
  ctx.lineCap = 'round';
  const glow = (color, x, y, r) => {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  switch (unit.cls) {
    case 'knight': case 'raider': {
      // Sword / cutlass raised, plus a shield on the far arm for the knight.
      ctx.strokeStyle = '#dfeaf2'; ctx.lineWidth = 3.4 * s;
      ctx.beginPath(); ctx.moveTo(11 * s, -4 * s); ctx.lineTo(24 * s, -22 * s); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(8 * s, -8 * s); ctx.lineTo(14 * s, -1 * s); ctx.stroke();
      if (unit.cls === 'knight') {
        ctx.fillStyle = '#2e6ea8';
        ctx.beginPath();
        ctx.moveTo(-16 * s, -10 * s); ctx.lineTo(-6 * s, -12 * s); ctx.lineTo(-6 * s, 4 * s);
        ctx.quadraticCurveTo(-11 * s, 12 * s, -16 * s, 4 * s);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8 * s; ctx.stroke();
        ctx.strokeStyle = '#bfe6ff';
        ctx.beginPath(); ctx.arc(-11 * s, -2 * s, 3.6 * s, Math.PI * 0.1, Math.PI * 1.3); ctx.stroke();
      }
      break;
    }
    case 'archer': {
      ctx.strokeStyle = '#7a4f26'; ctx.lineWidth = 3.2 * s;
      ctx.beginPath(); ctx.arc(13 * s, -8 * s, 17 * s, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(24.5 * s, -19.5 * s); ctx.lineTo(17 * s, -8 * s); ctx.lineTo(24.5 * s, 3.5 * s);
      ctx.stroke();
      ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(9 * s, -8 * s); ctx.lineTo(27 * s, -8 * s); ctx.stroke();
      ctx.fillStyle = '#dfeaf2';
      ctx.beginPath(); ctx.moveTo(27 * s, -8 * s); ctx.lineTo(22 * s, -11 * s); ctx.lineTo(22 * s, -5 * s);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'sage': case 'hexer': {
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(12 * s, 14 * s); ctx.lineTo(17 * s, -24 * s); ctx.stroke();
      const orbColor = unit.cls === 'sage' ? '#b78cff' : '#7ee08a';
      glow(orbColor, 17.5 * s, -27 * s, 13 * s);
      ctx.fillStyle = orbColor;
      ctx.beginPath(); ctx.arc(17.5 * s, -27 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4 * s;
      const spark = Math.sin(time / 160 + unit.id) * 3;
      ctx.beginPath();
      ctx.moveTo(11 * s, -30 * s); ctx.lineTo(15 * s, -26 * s + spark * 0.4);
      ctx.lineTo(20 * s, -31 * s); ctx.stroke();
      break;
    }
    case 'mender': {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(11 * s, -8 * s); ctx.lineTo(19 * s, 2 * s); ctx.stroke();
      glow('rgba(255,220,130,0.9)', 20 * s, 7 * s, 12 * s);
      ctx.fillStyle = '#c9973f';
      ctx.beginPath(); ctx.arc(20 * s, 7 * s, 5.4 * s, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#fff0bd';
      ctx.beginPath(); ctx.arc(20 * s, 5 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'crossbow': {
      ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.moveTo(4 * s, -6 * s); ctx.lineTo(24 * s, -8 * s); ctx.stroke();
      ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.arc(24 * s, -8 * s, 11 * s, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke();
      ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = 1.8 * s;
      ctx.beginPath(); ctx.moveTo(14 * s, -7 * s); ctx.lineTo(29 * s, -8 * s); ctx.stroke();
      break;
    }
    case 'brute': {
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 4.4 * s;
      ctx.beginPath(); ctx.moveTo(10 * s, 8 * s); ctx.lineTo(22 * s, -18 * s); ctx.stroke();
      ctx.fillStyle = '#39434f';
      rr(ctx, 15 * s, -28 * s, 15 * s, 12 * s, 3 * s); ctx.fill();
      ctx.strokeStyle = '#8fa3b5'; ctx.lineWidth = 2 * s; ctx.stroke();
      break;
    }
    case 'tyrant': {
      ctx.strokeStyle = '#2c5a7a'; ctx.lineWidth = 3.6 * s;
      ctx.beginPath(); ctx.moveTo(13 * s, 16 * s); ctx.lineTo(19 * s, -26 * s); ctx.stroke();
      glow('rgba(84,216,240,0.95)', 19.5 * s, -30 * s, 16 * s);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6 * s;
      ctx.beginPath(); ctx.arc(19.5 * s, -30 * s, 6.4 * s, Math.PI * 0.1, Math.PI * 1.5); ctx.stroke();
      ctx.fillStyle = '#54d8f0';
      ctx.beginPath(); ctx.arc(19.5 * s, -30 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
  ctx.restore();
  void c;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 255) + amt), b = clamp((n & 255) + amt);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function drawHpBar(ctx, unit, cx, cy, width) {
  const w = width || 52, h = 7;
  const x = cx - w / 2, y = cy;
  rr(ctx, x - 1, y - 1, w + 2, h + 2, 3.5);
  ctx.fillStyle = 'rgba(4,14,24,0.85)'; ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  rr(ctx, x, y, Math.max(3, w * frac), h, 3);
  ctx.fillStyle = frac > 0.5 ? '#57d977' : frac > 0.25 ? '#f2c14e' : '#f2604d';
  ctx.fill();
  if (unit.shield > 0) {
    const sw = Math.min(w, w * unit.shield / unit.maxHp);
    rr(ctx, x, y, sw, 3, 2);
    ctx.fillStyle = 'rgba(159,232,255,0.95)'; ctx.fill();
  }
  if (w <= 60) text(ctx, unit.hp + '', cx, y - 3, 11, '#ffffff', 'center', '800', 'Verdana, sans-serif');
  // Status pips under the bar.
  const kinds = Object.keys(unit.status).filter((k) => k !== 'shield');
  kinds.forEach((kind, i) => {
    const info = STATUS_INFO[kind];
    if (!info) return;
    const px = cx - (kinds.length - 1) * 7 + i * 14;
    ctx.fillStyle = info.color;
    ctx.beginPath(); ctx.arc(px, y + h + 7, 4.6, 0, Math.PI * 2); ctx.fill();
    text(ctx, info.label[0], px, y + h + 10.5, 8, '#10222f', 'center', '800', 'Verdana, sans-serif');
  });
}

// --- Battle screen -----------------------------------------------------------
export function drawBattle(ctx, view, time) {
  const state = view.battle;
  const active = activeUnit(state);
  drawBackdrop(ctx, time);
  view.buttons = [];

  // Top bar.
  panel(ctx, 14, 12, W - 28, 62);
  text(ctx, 'BANNER OF THE TIDE COURTS', 32, 40, 19, GOLD, 'left', '800');
  text(ctx, state.mission.title + ' · ' + state.mission.place, 32, 63, 14.5, DIM);
  const heroesLeft = living(state, 'hero').length;
  const foesLeft = living(state, 'foe').length;
  text(ctx, 'ROUND ' + state.round, 560, 40, 19, INK, 'center', '800');
  text(ctx, heroesLeft + ' heroes standing · ' + foesLeft + ' foes remain', 560, 63, 13.5, DIM, 'center');
  text(ctx, state.mission.objective, 802, 40, 13.5, '#ffe2a0', 'center', '700');
  button(ctx, view, 'help', 1010, 24, 104, 38, '?  Help (H)', { size: 14 });
  button(ctx, view, 'mute', 1126, 24, 124, 38, view.muted ? 'Sound: off' : 'Sound: on', { size: 14 });
  text(ctx, 'Level ' + state.level + ' party', 802, 63, 13, DIM, 'center');

  // Board frame.
  const bw = COLS * TILE, bh = ROWS * TILE;
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, bw + 16, bh + 16, 14);
  ctx.fillStyle = 'rgba(8,24,38,0.92)'; ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, bw, bh, 8); ctx.clip();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);
  drawHighlights(ctx, view, time);
  // Units sorted by row so southern sprites overlap northern ones.
  const sorted = living(state).slice().sort((a, b) => a.y - b.y || a.id - b.id);
  for (const unit of sorted) {
    const pos = view.unitPos(unit);
    const isActive = active && unit.id === active.id && !state.over;
    if (isActive) {
      const pulse = 1 + Math.sin(time / 240) * 0.07;
      ctx.strokeStyle = unit.side === 'hero' ? '#ffe27a' : '#ff9a7a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 25, 27 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Bouncing banner marker above the active unit.
      const my = pos.y - 52 + Math.sin(time / 260) * 3;
      ctx.fillStyle = unit.side === 'hero' ? '#ffe27a' : '#ff9a7a';
      ctx.beginPath();
      ctx.moveTo(pos.x - 8, my); ctx.lineTo(pos.x + 8, my); ctx.lineTo(pos.x, my + 11);
      ctx.closePath(); ctx.fill();
    }
    const exhausted = state.queue && !state.queue.includes(unit.id)
      && (!active || unit.id !== active.id);
    drawUnit(ctx, unit, pos.x, pos.y, 1, time, { dim: exhausted && !state.over });
    drawHpBar(ctx, unit, pos.x, pos.y - 46);
    if (CLASSES[unit.cls].boss) {
      text(ctx, 'BOSS', pos.x, pos.y - 56, 11, '#9fe8ff', 'center', '800', 'Verdana, sans-serif');
    }
  }
  drawEffects(ctx, view, time);
  ctx.restore();

  // Cursor / hover frame.
  const focus = view.hoverTile || view.cursor;
  if (focus && !state.over) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
    rr(ctx, BOARD_X + focus.x * TILE + 2, BOARD_Y + focus.y * TILE + 2, TILE - 4, TILE - 4, 7);
    ctx.stroke();
  }

  drawSidePanel(ctx, view, time);
  drawLogStrip(ctx, view);

  if (view.banner && time < view.banner.until) {
    const remain = (view.banner.until - time) / view.banner.span;
    ctx.save();
    ctx.globalAlpha = Math.min(1, remain * 2.4);
    panel(ctx, W / 2 - 300, 300, 600, 92, 'rgba(10,28,44,0.94)');
    text(ctx, view.banner.title, W / 2, 342, 34, view.banner.color || GOLD, 'center', '800');
    if (view.banner.sub) text(ctx, view.banner.sub, W / 2, 370, 16, DIM, 'center');
    ctx.restore();
  }
  if (view.help) drawHelp(ctx, view);
  if (state.over) drawEndOverlay(ctx, view, time);
}

function drawHighlights(ctx, view, time) {
  const state = view.battle;
  const active = activeUnit(state);
  if (!active || state.over || view.animating) return;
  const pulse = 0.23 + Math.sin(time / 300) * 0.05;
  if (view.phase === 'move' && active.side === 'hero' && view.reachable) {
    for (const tile of view.reachable.values()) {
      if (tile.x === active.x && tile.y === active.y) continue;
      ctx.fillStyle = 'rgba(84,178,255,' + pulse + ')';
      ctx.fillRect(BOARD_X + tile.x * TILE + 2, BOARD_Y + tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,215,255,0.55)'; ctx.lineWidth = 1.4;
      ctx.strokeRect(BOARD_X + tile.x * TILE + 2.5, BOARD_Y + tile.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    // Path preview to the hovered destination.
    if (view.pathPreview && view.pathPreview.length > 1) {
      ctx.strokeStyle = 'rgba(255,240,180,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      view.pathPreview.forEach((p, i) => {
        const c = tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      const end = view.pathPreview[view.pathPreview.length - 1];
      const c = tileCenter(end.x, end.y);
      ctx.fillStyle = '#fff0b4';
      ctx.beginPath(); ctx.arc(c.x, c.y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if ((view.phase === 'target' || view.phase === 'move') && view.strikeSet) {
    const allyMode = view.pendingAction && view.pendingAction.ally;
    for (const tile of view.strikeSet) {
      ctx.fillStyle = allyMode ? 'rgba(120,255,170,' + pulse + ')' : 'rgba(255,84,64,' + pulse + ')';
      ctx.fillRect(BOARD_X + tile.x * TILE + 2, BOARD_Y + tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = allyMode ? 'rgba(150,255,190,0.6)' : 'rgba(255,140,110,0.6)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(BOARD_X + tile.x * TILE + 2.5, BOARD_Y + tile.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    // Area preview for volley / tidal slam.
    if (view.hoverTile && view.pendingAction && view.pendingAction.area) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = view.hoverTile.x + dx, y = view.hoverTile.y + dy;
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
        ctx.fillStyle = 'rgba(255,210,90,0.4)';
        ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
  }
}

function drawEffects(ctx, view, time) {
  for (const fx of view.effects) {
    const t = (time - fx.start) / fx.span;
    if (t < 0 || t > 1) continue;
    if (fx.kind === 'slash') {
      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.rotate(-0.7 + t * 1.5);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * (1 - t)) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 30, -0.9, 0.5); ctx.stroke();
      ctx.strokeStyle = 'rgba(150,220,255,' + (0.7 * (1 - t)) + ')';
      ctx.beginPath(); ctx.arc(0, 0, 38, -0.9, 0.5); ctx.stroke();
      ctx.restore();
    } else if (fx.kind === 'projectile') {
      const x = fx.x + (fx.tx - fx.x) * t;
      const y = fx.y + (fx.ty - fx.y) * t - Math.sin(t * Math.PI) * 46;
      ctx.strokeStyle = 'rgba(255,240,200,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 14, y + 5); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#fff6da';
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    } else if (fx.kind === 'burst' || fx.kind === 'healburst' || fx.kind === 'wave') {
      const r = 10 + t * (fx.kind === 'wave' ? 120 : 46);
      ctx.strokeStyle = fx.color.replace('A', String(0.85 * (1 - t)));
      ctx.lineWidth = fx.kind === 'wave' ? 7 : 4;
      ctx.beginPath(); ctx.ellipse(fx.x, fx.y + 14, r, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + fx.seed;
        const px = fx.x + Math.cos(ang) * r * 0.9;
        const py = fx.y + Math.sin(ang) * r * 0.5 - t * 26;
        ctx.fillStyle = fx.color.replace('A', String(0.9 * (1 - t)));
        ctx.beginPath(); ctx.arc(px, py, 3.2 * (1 - t) + 1, 0, Math.PI * 2); ctx.fill();
      }
    } else if (fx.kind === 'arc') {
      ctx.strokeStyle = 'rgba(190,150,255,' + (0.95 * (1 - t)) + ')';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      const steps = 7;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const jitter = i === 0 || i === steps ? 0 : (hash(i, fx.seed * 100, 3) - 0.5) * 30;
        const x = fx.x + (fx.tx - fx.x) * f + jitter;
        const y = fx.y + (fx.ty - fx.y) * f - 18 + jitter * 0.6;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (fx.kind === 'volley') {
      for (let i = 0; i < 9; i++) {
        const ox = (hash(i, fx.seed * 77, 5) - 0.5) * 150;
        const oy = (hash(i, fx.seed * 91, 6) - 0.5) * 110;
        const fall = Math.min(1, t * 1.5 - hash(i, 2, 8) * 0.4);
        if (fall < 0) continue;
        const x = fx.x + ox + 40 * (1 - fall);
        const y = fx.y + oy - 130 * (1 - fall);
        ctx.strokeStyle = 'rgba(255,240,200,' + (0.9 * (1 - t * 0.5)) + ')';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(x + 12, y - 26); ctx.lineTo(x, y); ctx.stroke();
      }
    }
  }
  // Floating damage / heal numbers.
  for (const fl of view.floaters) {
    const t = (time - fl.start) / fl.span;
    if (t < 0 || t > 1) continue;
    ctx.save();
    ctx.globalAlpha = 1 - t * t;
    const y = fl.y - 44 - t * 52;
    text(ctx, fl.text, fl.x, y, fl.big ? 30 : 21, fl.color, 'center', '800', 'Verdana, sans-serif');
    ctx.restore();
  }
}

function shortName(unit) {
  const parts = unit.name.split(' ');
  return (parts[0] === 'Ser' || parts[0] === 'Sister') ? parts[1] : parts[0];
}

function drawSidePanel(ctx, view, time) {
  const state = view.battle;
  const active = activeUnit(state);
  const x = PANEL_X, w = W - PANEL_X - 14;
  panel(ctx, x, BOARD_Y - 8, w, ROWS * TILE + 16);

  // Turn order bar: active first, then the rest of the queue.
  text(ctx, 'TURN ORDER', x + 16, BOARD_Y + 20, 13, GOLD, 'left', '800', 'Verdana, sans-serif');
  text(ctx, 'fastest acts first', x + w - 16, BOARD_Y + 20, 11.5, DIM, 'right');
  const order = [];
  if (active) order.push(active.id);
  for (const id of state.queue) if (!order.includes(id)) order.push(id);
  const shown = order.slice(0, 7);
  shown.forEach((id, i) => {
    const unit = unitById(state, id);
    if (!unit) return;
    const cx = x + 34 + i * 48;
    const cy = BOARD_Y + 64;
    rr(ctx, cx - 21, cy - 24, 42, 52, 9);
    ctx.fillStyle = i === 0 ? 'rgba(227,185,100,0.28)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = i === 0 ? GOLD : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = i === 0 ? 2.2 : 1.1; ctx.stroke();
    drawUnit(ctx, unit, cx, cy + 2, 0.52, time, { still: true });
    text(ctx, unit.hp + '', cx, cy + 40, 11, INK, 'center', '700', 'Verdana, sans-serif');
    if (i === 0) text(ctx, 'NOW', cx, cy - 29, 10, GOLD, 'center', '800', 'Verdana, sans-serif');
  });
  if (order.length > shown.length) {
    text(ctx, '+' + (order.length - shown.length), x + w - 14, BOARD_Y + 66, 14, DIM, 'right', '700');
  }

  // Active / inspected unit card.
  const focus = view.inspect || active;
  let cy = BOARD_Y + 108;
  if (focus) {
    const c = CLASSES[focus.cls];
    rr(ctx, x + 12, cy, w - 24, 118, 11);
    ctx.fillStyle = 'rgba(255,255,255,0.055)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.stroke();
    drawUnit(ctx, focus, x + 52, cy + 52, 0.95, time, { still: true });
    text(ctx, focus.name, x + 96, cy + 30, focus.name.length > 24 ? 15.5 : 17.5, INK, 'left', '800');
    text(ctx, c.name + ' · Lv ' + focus.level, x + 96, cy + 50, 13, DIM);
    drawHpBar(ctx, focus, x + 96 + 62, cy + 62, 124);
    text(ctx, focus.hp + ' / ' + focus.maxHp + ' HP' + (focus.shield ? '  +' + focus.shield + ' shield' : ''),
      x + 96, cy + 92, 13, '#bfe6ff');
    const stats = 'ATK ' + effectiveAtk(focus) + '   DEF ' + focus.def + '   MOV ' + effectiveMove(focus)
      + '   RNG ' + focus.range[0] + '-' + focus.range[1] + '   SPD ' + focus.spd;
    text(ctx, stats, x + 96, cy + 110, 12.5, DIM, 'left', '700', 'Verdana, sans-serif');
    cy += 130;
  }

  // Action buttons / phase prompt.
  if (state.over) {
    text(ctx, state.over === 'victory' ? 'The banner holds!' : 'The court has fallen.',
      x + w / 2, cy + 30, 20, GOLD, 'center', '800');
  } else if (active && active.side === 'foe') {
    text(ctx, 'Enemy turn', x + w / 2, cy + 26, 19, '#ff9a7a', 'center', '800');
    text(ctx, active.name + ' is moving…', x + w / 2, cy + 50, 14, DIM, 'center');
  } else if (active) {
    const c = CLASSES[active.cls];
    const ability = c.ability;
    const prompt = view.phase === 'move'
      ? (active.moved ? 'Choose an action' : 'Move ' + shortName(active) + ' — blue tiles')
      : view.phase === 'action' ? 'Choose an action'
      : view.pendingAction && view.pendingAction.ally ? 'Pick an ally to mend'
      : 'Pick a target in the red tiles';
    text(ctx, prompt, x + 16, cy + 18, 15.5, '#ffe2a0', 'left', '700');
    cy += 30;
    const bw2 = (w - 36) / 2;
    button(ctx, view, 'act-attack', x + 12, cy, bw2, 52, '⚔ Attack',
      { sub: c.weapon + ' · rng ' + active.range[0] + '-' + active.range[1], size: 16,
        primary: view.phase === 'target' && view.pendingAction && view.pendingAction.kind === 'attack' });
    button(ctx, view, 'act-ability', x + 24 + bw2, cy, bw2, 52, '✦ ' + ability.name,
      { sub: active.cooldown > 0 ? 'ready in ' + active.cooldown + ' round(s)' : 'signature ability',
        size: 15, disabled: active.cooldown > 0,
        primary: view.phase === 'target' && view.pendingAction && view.pendingAction.kind === 'ability' });
    cy += 62;
    button(ctx, view, 'act-wait', x + 12, cy, bw2, 44, '⛨ Wait / End turn', { size: 14.5 });
    button(ctx, view, 'act-undo', x + 24 + bw2, cy, bw2, 44, '↩ Undo move',
      { size: 14.5, disabled: !view.canUndo });
    cy += 56;
    wrap(ctx, ability.name + ': ' + ability.text + ' ' + c.passive, x + 16, cy + 4, w - 32, 16, 12.5, DIM);
    cy += 52;
  }

  // Forecast or terrain readout.
  const infoY = BOARD_Y + ROWS * TILE - 118;
  rr(ctx, x + 12, infoY, w - 24, 106, 11);
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.stroke();
  if (view.forecast) {
    const f = view.forecast;
    text(ctx, 'FORECAST', x + 24, infoY + 24, 12, GOLD, 'left', '800', 'Verdana, sans-serif');
    text(ctx, f.attacker.name + '  →  ' + f.defender.name, x + 24, infoY + 46, 14.5, INK, 'left', '700');
    text(ctx, 'Damage ' + f.dmg + '   Hit ' + f.hit + '%   Crit ' + f.crit + '%'
      + (f.lethal ? '   ☠ LETHAL' : ''), x + 24, infoY + 68, 14,
      f.lethal ? '#ff9a7a' : '#bfe6ff', 'left', '700', 'Verdana, sans-serif');
    text(ctx, f.counter
      ? 'Counter: ' + f.counter.dmg + ' damage at ' + f.counter.hit + '%'
      : 'No counterattack possible', x + 24, infoY + 90, 13, DIM);
  } else if (view.hoverTile) {
    const t = terrainAt(state, view.hoverTile.x, view.hoverTile.y);
    text(ctx, t.name.toUpperCase(), x + 24, infoY + 24, 12, GOLD, 'left', '800', 'Verdana, sans-serif');
    wrap(ctx, t.note, x + 24, infoY + 48, w - 48, 17, 13.5, INK);
    text(ctx, 'Move cost ' + (t.pass ? t.cost : '—') + ' · Defence +' + t.def + ' · Evasion +' + t.evade,
      x + 24, infoY + 92, 12.5, DIM, 'left', '600', 'Verdana, sans-serif');
  } else {
    text(ctx, 'HOW TO PLAY', x + 24, infoY + 24, 12, GOLD, 'left', '800', 'Verdana, sans-serif');
    wrap(ctx, 'Click a blue tile to move, then attack or use a signature ability. '
      + 'Forest and forts soak damage; hills stretch a bow. Press H for the full field guide.',
      x + 24, infoY + 48, w - 48, 17, 13.5, DIM);
  }
}

function drawLogStrip(ctx, view) {
  const y = BOARD_Y + ROWS * TILE + 14;
  panel(ctx, 14, y, W - 28, H - y - 12);
  const lines = view.battle.log.slice(-2);
  lines.forEach((line, i) => {
    const isLast = i === lines.length - 1;
    text(ctx, (isLast ? '▸ ' : '  ') + line, 32, y + 24 + i * 20, 14.5,
      isLast ? INK : DIM, 'left', isLast ? '700' : '400');
  });
  text(ctx, 'Arrows/WASD cursor · Enter confirm · Esc cancel · 1 attack · 2 ability · Space wait · H help',
    W - 32, y + 24, 12.5, DIM, 'right');
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(4,12,20,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 92, 800, 616, 'rgba(11,30,47,0.98)');
  text(ctx, 'FIELD GUIDE OF THE TIDE COURTS', W / 2, 140, 25, GOLD, 'center', '800');
  const cols = [
    ['Taking a turn', [
      'Units act in initiative order (fastest first) — watch the TURN ORDER bar.',
      'On your turn: move along the blue tiles, then Attack, use your signature',
      'ability, or Wait. You may attack without moving, and undo a move.',
      'Defenders counterattack if you stand inside their range. Bows cannot',
      'shoot point-blank (range 2-4) — keep them behind the knight.',
    ]],
    ['Terrain wins battles', [
      'Kelpwood forest: -2 damage, +15 evasion. Banner fort: -3 damage,',
      '+20 evasion, heals 4 HP a round. Tide hill: +1 range for bows and',
      'staves. Deep channels block movement — bridges are chokepoints.',
    ]],
    ['Your banner', [
      'Ser Maren (Tide Knight) — Aegis Slam stuns and shields.',
      'Tamsin (Longbow) — Rain of Arrows splashes a 3x3 area.',
      'Odo (Storm Sage) — Chain Storm arcs between foes and burns them.',
      'Sister Pell (Mender) — Mend & Bless heals, buffs and shields.',
      'Status effects tick at turn start: burn, poison, stun, slow, bless, hex.',
    ]],
    ['Keys', [
      'Mouse: move / target / buttons. Arrows or WASD: cursor. Enter: confirm.',
      '1: attack · 2: ability · Space: wait · Esc: cancel · H: help · M: mute.',
    ]],
  ];
  let yy = 178;
  for (const [title, lines] of cols) {
    text(ctx, title, 290, yy, 17, '#ffe2a0', 'left', '800');
    yy += 24;
    for (const line of lines) { text(ctx, line, 290, yy, 14.5, INK); yy += 21; }
    yy += 14;
  }
  button(ctx, view, 'close-help', W / 2 - 110, 636, 220, 48, 'Back to battle', { primary: true });
}

function drawEndOverlay(ctx, view, time) {
  const state = view.battle;
  const stats = view.endStats;
  ctx.fillStyle = 'rgba(4,12,20,0.62)';
  ctx.fillRect(0, 0, W, H);
  const victory = state.over === 'victory';
  panel(ctx, 350, 168, 580, 452, 'rgba(11,30,47,0.98)');
  text(ctx, victory ? '✦ VICTORY ✦' : 'THE TIDE PREVAILS', W / 2, 238, 42,
    victory ? GOLD : '#ff9a7a', 'center', '800');
  text(ctx, victory
    ? state.mission.title + ' is won. The banner of the Tide Courts flies again.'
    : 'Your banner falls at ' + state.mission.place + '. Regroup and try again.',
    W / 2, 272, 15.5, DIM, 'center');
  if (victory && stats) {
    for (let i = 0; i < 3; i++) {
      const sx = W / 2 - 56 + i * 56;
      drawStar(ctx, sx, 322, 22, i < stats.stars ? GOLD : 'rgba(255,255,255,0.18)');
    }
    const rows = [
      ['Rounds taken', stats.rounds + '  (par ' + state.mission.par + ')'],
      ['Heroes fallen', stats.fallen + ' of 4'],
      ['Damage dealt', stats.damage],
      ['Healing done', stats.healing],
      ['Foes defeated', stats.kills],
    ];
    rows.forEach(([label, value], i) => {
      text(ctx, label, W / 2 - 170, 382 + i * 30, 15.5, DIM);
      text(ctx, String(value), W / 2 + 170, 382 + i * 30, 15.5, INK, 'right', '800');
    });
  }
  // Surviving heroes take a bow.
  living(state, 'hero').forEach((unit, i, arr) => {
    drawUnit(ctx, unit, W / 2 + (i - (arr.length - 1) / 2) * 74, 540, 0.9, time);
  });
  const hasNext = victory && state.missionIndex < MISSIONS.length - 1;
  if (hasNext) {
    button(ctx, view, 'next-mission', W / 2 - 250, 566, 240, 50,
      'Next: ' + MISSIONS[state.missionIndex + 1].title.split('. ')[1], { primary: true, size: 15 });
    button(ctx, view, 'to-title', W / 2 + 10, 566, 240, 50, 'Mission select');
  } else if (victory) {
    text(ctx, 'The Drowned Court is free. Campaign complete!', W / 2, 552, 16, '#ffe2a0', 'center', '700');
    button(ctx, view, 'to-title', W / 2 - 130, 566, 260, 50, 'Mission select', { primary: true });
  } else {
    button(ctx, view, 'retry', W / 2 - 250, 566, 240, 50, 'Retry mission', { primary: true });
    button(ctx, view, 'to-title', W / 2 + 10, 566, 240, 50, 'Mission select');
  }
}

function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 ? r * 0.45 : r;
    const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
}

// --- Title / mission select --------------------------------------------------
export function drawTitle(ctx, view, time) {
  drawBackdrop(ctx, time);
  view.buttons = [];
  // Grand banner.
  const bx = W / 2;
  ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(bx - 330, 66); ctx.lineTo(bx + 330, 66); ctx.stroke();
  const sway = Math.sin(time / 900) * 4;
  const grad = ctx.createLinearGradient(0, 66, 0, 236);
  grad.addColorStop(0, '#17456b'); grad.addColorStop(1, '#0e2f4d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(bx - 320, 70);
  ctx.quadraticCurveTo(bx, 88 + sway, bx + 320, 70);
  ctx.lineTo(bx + 320, 196);
  ctx.lineTo(bx, 238 + sway);
  ctx.lineTo(bx - 320, 196);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  // Tide-wave crest.
  ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    ctx.arc(bx, 108 + r * 4, 32 - r * 9, Math.PI * 0.08, Math.PI * 1.35);
    ctx.stroke();
  }
  text(ctx, 'BANNER OF THE', bx, 162, 21, '#bfe6ff', 'center', '700', 'Verdana, sans-serif');
  text(ctx, 'TIDE COURTS', bx, 202, 44, '#ffffff', 'center', '800');
  text(ctx, 'A turn-based tactics campaign of bridges, kelpwood and the drowned throne',
    bx, 268, 17, DIM, 'center', '400');

  // The four heroes muster under the banner.
  const heroCls = ['knight', 'archer', 'sage', 'mender'];
  heroCls.forEach((cls, i) => {
    const unit = { id: 90 + i, cls, side: 'hero', hp: CLASSES[cls].hp, maxHp: CLASSES[cls].hp,
      shield: 0, status: {}, level: view.level };
    const hx = bx - 255 + i * 170;
    drawUnit(ctx, unit, hx, 330, 1.25, time);
    text(ctx, ['Ser Maren', 'Tamsin', 'Odo', 'Sister Pell'][i], hx, 382, 15, INK, 'center', '700');
    text(ctx, CLASSES[cls].name, hx, 402, 12, DIM, 'center');
  });

  // Mission cards.
  MISSIONS.forEach((mission, i) => {
    const x = 92 + i * 384, y = 432, w = 352, h = 218;
    const unlocked = i <= view.unlocked;
    const hover = view.mouse && view.mouse.x >= x && view.mouse.x <= x + w
      && view.mouse.y >= y && view.mouse.y <= y + h;
    panel(ctx, x, y, w, h, hover && unlocked ? 'rgba(20,52,78,0.96)' : 'rgba(13,34,52,0.94)');
    // Mini map preview.
    const cell = 13, mx = x + 18, my = y + 52;
    const colors = { '.': '#31536b', ',': '#3d6b52', 'F': '#256244', 'H': '#7d8a5c',
      '~': '#1a6f9c', '=': '#a37c4f', '+': '#687d99', '#': '#4a5566', 's': '#9c8a5e' };
    mission.map.forEach((row, ry) => {
      [...row].forEach((ch, rx) => {
        ctx.fillStyle = colors[ch];
        ctx.fillRect(mx + rx * cell, my + ry * cell, cell - 1, cell - 1);
      });
    });
    for (const [hx, hy] of mission.heroes) {
      ctx.fillStyle = '#5ec4ff';
      ctx.beginPath(); ctx.arc(mx + hx * cell + 6, my + hy * cell + 6, 4, 0, Math.PI * 2); ctx.fill();
    }
    for (const foe of mission.foes) {
      ctx.fillStyle = foe.cls === 'tyrant' ? '#ffd94d' : '#ff7a5c';
      ctx.beginPath(); ctx.arc(mx + foe.x * cell + 6, my + foe.y * cell + 6,
        foe.cls === 'tyrant' ? 5.6 : 4, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, mission.title, x + 18, y + 34, 18, unlocked ? GOLD : DIM, 'left', '800');
    const stars = view.stars[i] || 0;
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      drawStar(ctx, x + w - 78 + sIdx * 26, y + 27, 10,
        sIdx < stars ? GOLD : 'rgba(255,255,255,0.16)');
    }
    wrap(ctx, mission.brief, x + 186, y + 66, w - 202, 17, 12.5, DIM);
    text(ctx, unlocked ? mission.objective : 'Win the previous mission to unlock.',
      x + 18, y + h - 40, 12.5, unlocked ? '#ffe2a0' : DIM);
    button(ctx, view, 'mission', x + 18, y + h - 32 + 6, w - 36, 0, '', { disabled: true });
    view.buttons.pop();
    if (unlocked) view.buttons.push({ id: 'mission', x, y, w, h, data: i });
    text(ctx, unlocked ? '▶  March to battle' : '🔒 Locked', x + w / 2, y + h - 12, 15,
      unlocked ? '#bfe6ff' : DIM, 'center', '800');
  });

  text(ctx, 'Mouse + keyboard · H for the field guide · M to mute · Party level ' + view.level
    + ' (heroes grow after each victory)', bx, 692, 14.5, DIM, 'center');
  button(ctx, view, 'help', bx - 230, 712, 210, 46, '?  Field guide (H)');
  button(ctx, view, 'mute', bx + 20, 712, 210, 46, view.muted ? 'Sound: off (M)' : 'Sound: on (M)');
  if (view.help) drawHelp(ctx, view);
}
