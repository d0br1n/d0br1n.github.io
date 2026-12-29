// The characters: one texture holding all of them, and the matcher that turns a logo into characters.
const COLS = 16, CW = 80, CH = 128, FIRST = 32, COUNT = 96;             // ASCII 32 to 126, then a solid block
export const ASPECT = CW / CH;
export const glyph = (c) => (c === '█' ? 95 : c.charCodeAt(0) - FIRST);
const FONT = (px) => `700 ${px}px "Ubuntu Sans Mono", ui-monospace, monospace`;

export function makeAtlas() {
  const c = document.createElement('canvas'); c.width = COLS * CW; c.height = Math.ceil(COUNT / COLS) * CH;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.font = FONT(108); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < COUNT; i++) {
    const x = (i % COLS) * CW, y = ((i / COLS) | 0) * CH;
    if (i === 95) { g.fillRect(x + 12, y + 14, CW - 24, CH - 28); continue; }
    g.save(); g.beginPath(); g.rect(x + 2, y + 2, CW - 4, CH - 4); g.clip();
    g.fillText(String.fromCharCode(FIRST + i), x + CW / 2, y + CH / 2 + 6); g.restore();
  }
  return { canvas: c, cols: COLS, rows: Math.ceil(COUNT / COLS) };
}

// Coarse picture of every character, so a logo cell can take the one whose shape fits it best.
const SX = 5, SY = 8; let SET = null;
export const CELL = { w: SX, h: SY };
function shapes(atlas) {
  const s = document.createElement('canvas'); s.width = COLS * SX; s.height = atlas.rows * SY;
  const g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(atlas.canvas, 0, 0, s.width, s.height);
  const d = g.getImageData(0, 0, s.width, s.height).data, out = [];
  for (let i = 1; i < 95; i++) {
    const v = new Float32Array(SX * SY);
    for (let y = 0; y < SY; y++) for (let x = 0; x < SX; x++) v[y * SX + x] = Math.min(1, (d[(((i / COLS) | 0) * SY + y) * s.width * 4 + ((i % COLS) * SX + x) * 4 + 3] / 255) * 1.7);
    out.push({ i, v });
  }
  return out;
}

// Firefox draws an SVG that states no size into a frame twice as wide as it is tall, so give such files their viewBox size.
async function load(src) {
  if (src.endsWith('.svg')) {
    const svg = new DOMParser().parseFromString(await (await fetch(src)).text(), 'image/svg+xml').documentElement, box = svg.viewBox?.baseVal;
    if (box?.width && !(svg.hasAttribute('width') && svg.hasAttribute('height'))) {
      svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
      src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    }
  }
  const im = new Image(); im.src = src; await im.decode(); return im;
}

/** A logo as cells: position in -1..1, the character that fits, and its colour. `ink` recolours a mark too dark for night. */
export async function logoCells(src, atlas, { rows = 34, ink = null } = {}) {
  SET ??= shapes(atlas);
  const im = await load(src), cols = Math.round(rows / ASPECT), W = cols * SX, H = rows * SY;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
  return cellsOf(g, cols, rows, { ink });
}

/** The same for anything already drawn on a canvas of cols x rows cells. Call logoCells once first. */
export function cellsOf(g, cols, rows, { ink = null } = {}) {
  const W = cols * SX, H = rows * SY, d = g.getImageData(0, 0, W, H).data, set = SET, solid = '@#%&8B$MW0Q'.split('').map(glyph), cells = [];
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    let r = 0, gg = 0, b = 0, n = 0; const px = [];
    for (let y = 0; y < SY; y++) for (let x = 0; x < SX; x++) {
      const o = ((cy * SY + y) * W + cx * SX + x) * 4, a = d[o + 3] / 255;
      px.push(a, d[o], d[o + 1], d[o + 2]); r += d[o] * a; gg += d[o + 1] * a; b += d[o + 2] * a; n += a;
    }
    if (n < 2.5) continue;
    let rgb = [r / n / 255, gg / n / 255, b / n / 255];
    // within a cell, the part brighter than the cell's mean carries the shape; a flat cell is solid
    const mean = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2], cov = new Float32Array(SX * SY); let lit = 0, spread = 0;
    for (let k = 0; k < SX * SY; k++) { const l = px[k * 4] * (0.3 * px[k * 4 + 1] + 0.59 * px[k * 4 + 2] + 0.11 * px[k * 4 + 3]) / 255; cov[k] = l; spread = Math.max(spread, Math.abs(l - mean)); }
    if (ink) { rgb = ink; for (let k = 0; k < SX * SY; k++) cov[k] = px[k * 4]; spread = n < SX * SY * 0.96 ? 1 : 0; }
    else if (mean < 0.1 && spread < 0.12) continue;                     // night is already dark: no characters for black
    let ch;
    if (spread < 0.16) ch = solid[(cx * 7 + cy * 13 + ((cx * cy) % 5)) % solid.length];
    else {
      if (!ink) {
        let R = 0, G = 0, B = 0, m = 0;
        for (let k = 0; k < SX * SY; k++) { const on = cov[k] > mean * 0.98 && px[k * 4] > 0.4; cov[k] = on ? 1 : 0; if (on) { R += px[k * 4 + 1]; G += px[k * 4 + 2]; B += px[k * 4 + 3]; m++; } }
        if (m) rgb = [R / m / 255, G / m / 255, B / m / 255];
      }
      let best = 1e9; for (const s of set) { let e = 0; for (let k = 0; k < SX * SY; k++) { const q = s.v[k] - cov[k]; e += q * q; } if (e < best) { best = e; ch = s.i; } }
    }
    for (let k = 0; k < SX * SY; k++) lit += cov[k];
    const top = Math.max(...rgb), lift = top < 0.5 ? 0.5 / Math.max(top, 0.05) : 1;
    cells.push({ cx, cy, x: ((cx + 0.5) / cols) * 2 - 1, y: 1 - ((cy + 0.5) / rows) * 2, ch, rgb: rgb.map((x) => Math.min(1, x * lift)) });
  }
  return cells;
}
