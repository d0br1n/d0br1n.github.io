// The name: a letter set drawn as single strokes, so each letter can grow along its own line like a branch.
// Boxes are 70 wide and 100 tall, measured at the middle of a stroke 24 thick.
import { cellsOf, CELL } from './glyphs.js';

const LETTERS = {
  A: [70, 'M0 100V38Q0 0 35 0Q70 0 70 38V100M0 64H70'],
  B: [70, 'M0 0V100H40Q70 100 70 75Q70 50 40 50H0M40 50Q65 50 65 25Q65 0 40 0H0'],
  D: [70, 'M0 0V100H28Q70 100 70 58V42Q70 0 28 0H0'],
  E: [60, 'M60 0H0V100H60M0 50H50'],
  I: [0, 'M0 0V100'],
  L: [58, 'M0 0V100H58'],
  N: [70, 'M0 100V0L70 100V0'],
  O: [70, 'M35 0Q0 0 0 40V60Q0 100 35 100Q70 100 70 60V40Q70 0 35 0Z'],
  R: [70, 'M0 100V0H40Q70 0 70 28Q70 56 40 56H0M32 56L70 100'],
  U: [70, 'M0 0V60Q0 100 35 100Q70 100 70 60V0'],
  X: [70, 'M0 0L70 100M70 0L0 100'],
};
const STROKE = 24, GAP = 17, LEAD = 26;
const width = (w) => [...w].reduce((s, c) => s + LETTERS[c][0] + STROKE, 0) + GAP * (w.length - 1);

/** Both words set to the same width, as cells: x in -1..1, y to scale, a character, and when it grows. */
export function nameCells(words, atlas, rows = 32) {
  const full = Math.max(...words.map(width)), scale = words.map((w) => full / width(w));
  const height = scale.reduce((s, k) => s + (100 + STROKE) * k, 0) + LEAD * (words.length - 1);
  const px = (rows * CELL.h) / height, cols = Math.round((full * px) / CELL.w);
  const c = document.createElement('canvas'); c.width = cols * CELL.w; c.height = rows * CELL.h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.lineWidth = STROKE; g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = '#fff';
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'), marks = []; let y = 0, n = 0;
  words.forEach((w, wi) => {
    const k = scale[wi]; let x = 0;
    for (const ch of w) {
      const [lw, d] = LETTERS[ch], ox = (x + STROKE / 2) * k, oy = y + (STROKE / 2) * k;
      g.setTransform(px * k, 0, 0, px * k, ox * px, oy * px); g.stroke(new Path2D(d));
      for (const [ex, ey] of ends(d)) { g.fillStyle = '#fff'; g.fillRect(ex - STROKE / 2, ey - STROKE / 2, STROKE, STROKE); }
      line.setAttribute('d', d); const L = line.getTotalLength();
      for (let s = 0; s <= L; s += 5) { const p = line.getPointAtLength(s); marks.push([(ox + p.x * k) * px, (oy + p.y * k) * px, n * 0.11 + (s / L) * 1.5]); }
      x += lw + STROKE + GAP; n++;
    }
    y += (100 + STROKE) * k + LEAD;
  });
  const cells = cellsOf(g, cols, rows, { ink: [1, 1, 1] }), taken = new Set(cells.map((q) => q.cy * 1000 + q.cx)), has = (cx, cy) => taken.has(cy * 1000 + cx), ratio = c.height / c.width;
  return { ratio, cell: (2 / cols) / (CELL.w / CELL.h), cells: cells.map((q) => {
    const qx = (q.cx + 0.5) * CELL.w, qy = (q.cy + 0.5) * CELL.h; let best = 1e9, at = 0;
    for (const m of marks) { const e = (m[0] - qx) ** 2 + (m[1] - qy) ** 2; if (e < best) { best = e; at = m[2]; } }
    let open = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!has(q.cx + dx, q.cy + dy)) open++;
    return { x: q.x, y: q.y * ratio, ch: q.ch, birth: at, edge: open > 0, top: !cells.some((o) => o.cx === q.cx && o.cy < q.cy) };
  }) };
}
// square caps only where a stroke starts or stops, so corners stay round
const ends = (d) => { const pts = []; for (const part of d.split('M').filter(Boolean)) { if (part.includes('Z')) continue; let x = 0, y = 0, first = null; for (const m of ('L' + part).matchAll(/([LHVQ])([^LHVQ]*)/g)) { const v = m[2].trim().split(/\s+/).map(Number); if (m[1] === 'H') x = v[0]; else if (m[1] === 'V') y = v[0]; else [x, y] = v.slice(-2); first ??= [x, y]; } pts.push(first, [x, y]); } return pts.filter(([x, y]) => y === 0 || y === 100); };
