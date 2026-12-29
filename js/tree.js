// Grows the tree. Pure data, no drawing: the same input always gives the same tree.
// Every character is one row of STRIDE floats, laid out as the vertex shader reads them.
export const STRIDE = 28;
export const TURN = 2.39996;           // angle between one project and the next: the golden angle, as real branches do
export const KIND = { bark: 0, leaf: 1, logo: 2, ground: 3, fall: 4, star: 5, vine: 6, name: 8 };

// Where each project sits: height, and distance from the trunk. Above 0 is the crown, below is the roots.
export const SLOTS = [
  { y: 6.5, r: 0 }, { y: 5.0, r: 1.8 }, { y: 4.45, r: 2.2 }, { y: 3.85, r: 2.4 }, { y: 3.25, r: 2.55 }, { y: 2.65, r: 2.6 }, { y: 2.05, r: 2.3 },
  { y: -1.0, r: 2.2 }, { y: -1.75, r: 1.9 }, { y: -2.75, r: 1.0 },
];

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export const trunkAt = (t) => [0.2 * Math.sin(t * 4.4), -0.2 + t * 6.1, 0.16 * Math.sin(t * 3.3 + 0.6) - 0.09];
const trunkR = (t) => 0.05 + 0.34 * Math.pow(1 - t, 1.1) + 0.3 * Math.exp(-t * 15);

export function nodePositions(n = SLOTS.length) {
  return SLOTS.slice(0, n).map((s, i) => {
    const a = i * TURN;
    return s.r ? [Math.sin(a) * s.r, s.y, Math.cos(a) * s.r] : [trunkAt(1)[0], s.y, trunkAt(1)[2]];
  });
}

/**
 * @param {{logos: {x:number,y:number,ch:number,rgb:number[]}[][], colors: number[][], glyph: (c:string)=>number,
 *          density?: number, seed?: number}} input
 * @returns {{data: Float32Array, count: number, title: Float32Array, titleCount: number, core: number, nodes: number[][], reach: number[], grown: number,
 *            }}  `core` characters come first and are never dropped; the rest are leaves.
 */
export function growTree({ logos, colors, glyph, name = null, density = 1, seed = 7 }) {
  const R = rng(seed), rr = (a, b) => a + (b - a) * R(), pick = (s) => glyph(s[(R() * s.length) | 0]);
  const nodes = nodePositions(logos.length), core = [], leaves = [], title = [], reach = [];
  const ZERO = [0, 0, 0];
  const put = (list, o) => list.push([
    ...o.p, o.birth ?? 0, ...(o.n ?? ZERO), R(), ...(o.t ?? ZERO), o.size, ...o.col, o.kind,
    o.ch ?? -1, o.node ?? -1, o.mask ?? 0, o.s ?? -99, ...(o.logo ?? [0, 0, 0, 0]), ...(o.logoCol ?? ZERO), o.flag ?? 0]);

  const BARK = [0.80, 0.70, 0.58], ROOT = [0.80, 0.62, 0.44], LEAF = [0.46, 0.66, 0.50];

  // the nearest project tints whatever grows around it
  const near = (p, below) => {
    let best = -1, bd = 1e9;
    nodes.forEach((n, i) => { if ((n[1] < 0) !== below) return; const d = len(sub(p, n)); if (d < bd) { bd = d; best = i; } });
    return [best, bd];
  };

  // characters wrapped round a tube, in rings, like text on a pole
  function tube(pts, radii, { col, mask = 0, s0 = 0, birth0 = 0, row = 0.105, thin = false }) {
    let s = s0, carry = 0, twist = R() * 6;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], d = sub(b, a), L = len(d), t = norm(d);
      const u = norm(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(t, u);
      let q = carry;
      for (; q < L; q += row) {
        const k = q / L, r = mix(radii[i], radii[i + 1], k), c = mix3(a, b, k);
        const m = r < 0.028 ? 1 : Math.max(3, Math.round((6.283 * r) / 0.078));
        twist += 0.31;
        for (let j = 0; j < m; j++) {
          const th = twist + (j / m) * 6.283, nn = m === 1 ? t.map(() => 0) : add([u[0] * Math.cos(th), u[1] * Math.cos(th), u[2] * Math.cos(th)], v, Math.sin(th));
          const shade = rr(0.85, 1.1) * (r > 0.05 ? 0.8 + 0.34 * Math.sin(th * 5 + Math.sin((s + q) * 1.7) * 1.6) * Math.sin(th * 2 + (s + q) * 0.5) : 1);   // grooves in the bark
          put(core, { p: add(c, nn, r), n: nn, t, birth: birth0 + (s + q - s0), size: r < 0.028 ? 0.105 : rr(0.118, 0.142),
            col: col.map((x) => x * shade), kind: KIND.bark, ch: thin || m === 1 ? -2 : -1, mask, s: s + q });
        }
      }
      carry = q - L;
      s += L;
    }
    return s;
  }

  function curve(a, b, c1, c2, n, wob) {
    const pts = [], f1 = rr(2, 5), f2 = rr(2, 5), h1 = R() * 6, h2 = R() * 6;
    for (let i = 0; i <= n; i++) {
      const t = i / n, m = 1 - t, w = wob * Math.sin(Math.PI * t);
      pts.push([0, 1, 2].map((k) => m * m * m * a[k] + 3 * m * m * t * c1[k] + 3 * m * t * t * c2[k] + t * t * t * b[k])
        .map((x, k) => x + w * (k === 1 ? Math.sin(t * f2 * 3 + h2) : Math.sin(t * f1 * 3 + h1 + k * 2))));
    }
    return pts;
  }

  // a puff of leaves: most sit near its surface, so the light can model it as a round thing
  function cloud(c, radius, count, birth) {
    const out = norm(sub(c, [0, 3.6, 0])), warm = rr(0.88, 1.12);
    for (let i = 0; i < count * density; i++) {
      const d = norm([R() - 0.5, R() - 0.5, R() - 0.5]), r = radius * (0.5 + 0.55 * Math.pow(R(), 0.6));
      const p = [c[0] + d[0] * r * 1.2, c[1] + d[1] * r * 0.78, c[2] + d[2] * r * 1.2];
      const [k, kd] = near(p, false); if (kd < 0.52) continue;             // nothing grows over a project
      const deep = Math.min(1, len(sub(p, [0, 3.9, 0])) / 2.1), tint = 0.68 * Math.exp(-kd * 0.5), big = R();
      const size = big > 0.991 ? rr(0.4, 0.6) : big > 0.93 ? rr(0.19, 0.28) : rr(0.095, 0.15);
      put(leaves, { p, n: norm(add(d, out, 0.4)), birth: birth + rr(0.1, 1.0), kind: KIND.leaf, node: k, size,
        col: mix3(LEAF, colors[k], tint).map((x) => x * warm * rr(0.88, 1.12) * (0.5 + 0.55 * deep)), ch: big > 0.93 ? pick('*&%@{}$') : -1 });
    }
  }

  // ---- trunk
  const TN = 60, tp = [], trad = [], arc = [0];
  for (let i = 0; i <= TN; i++) { tp.push(trunkAt(i / TN)); trad.push(trunkR(i / TN)); if (i) arc.push(arc[i - 1] + len(sub(tp[i], tp[i - 1]))); }
  const limbT = [1, 0.67, 0.59, 0.51, 0.43, 0.36, 0.3];                     // where each upper project's limb leaves the trunk
  for (let i = 0; i < TN; i++) {
    let mask = 0;
    nodes.forEach((n, k) => { if (n[1] > 0 && i / TN <= limbT[k]) mask |= 1 << k; });
    tube([tp[i], tp[i + 1]], [trad[i], trad[i + 1]], { col: BARK, mask, s0: arc[i], birth0: arc[i], row: 0.1 });
  }
  reach[0] = arc[TN] + 0.3;

  // ---- limbs: one for each project in the crown, then others to fill it out
  function limb(t0, end, r0, mask, node) {
    const i = Math.round(t0 * TN), a = tp[i], d = sub(end, a), L = len(d), out = norm([d[0], 0, d[2]]);
    const pts = curve(a, end, add(add(a, out, L * 0.42), [0, 1, 0], L * 0.05), add(add(end, out, -L * 0.3), [0, 1, 0], -L * 0.1), 18, 0.09);
    const radii = pts.map((_, k) => mix(r0, 0.026, Math.pow(k / 18, 0.62)));
    const s1 = tube(pts, radii, { col: BARK, mask, s0: arc[i], birth0: arc[i] });
    // boughs fork off the limb, turning round it by the golden angle; each forks again, and a puff of leaves ends every twig
    const side = norm(cross(out, [0, 1, 0])), boughs = 6;
    for (let k = 0; k < boughs; k++) {
      const u = mix(0.36, 0.95, (k + R() * 0.6) / boughs), at = Math.round(u * 18), q = pts[at], b0 = arc[i] + u * L, w = k * TURN + t0 * 9;
      const dir = norm(add(add(add([0, 0, 0], out, 0.62), side, Math.sin(w) * 0.95), [0, 1, 0], 0.32 + Math.cos(w) * 0.5));
      const bl = rr(0.55, 0.95) * (1.2 - u * 0.45), e = add(q, dir, bl);
      if (node >= 0 && len(sub(e, nodes[node])) < 0.62) continue;       // leave air around the project itself
      const bw = curve(q, e, add(q, out, bl * 0.35), add(e, dir, -bl * 0.3), 8, 0.04);
      tube(bw, bw.map((_, j) => mix(Math.max(0.03, radii[at] * 0.62), 0.012, j / 8)), { col: BARK, s0: b0, birth0: b0, thin: true, row: 0.095 });
      for (let j = 0; j < 2; j++) {
        const f = bw[j ? 8 : 5], td = norm(add(add(dir, side, (j ? 0.5 : -0.9) * Math.sign(Math.sin(w) || 1)), [rr(-0.4, 0.4), rr(0.1, 0.7), rr(-0.4, 0.4)])), tip = add(f, td, rr(0.2, 0.38));
        const tw = curve(f, tip, add(f, td, 0.1), add(tip, td, -0.08), 4, 0.02);
        tube(tw, tw.map(() => 0.01), { col: BARK, s0: b0 + bl, birth0: b0 + bl, thin: true });
        cloud(tip, rr(0.28, 0.48), 48, b0 + bl + 0.3);
      }
    }
    return s1;
  }
  nodes.forEach((n, i) => { if (n[1] > 0 && SLOTS[i].r) reach[i] = limb(limbT[i], add(n, norm([n[0], 0, n[2]]), -0.2), 0.17, 1 << i, i); });
  for (let k = 0; k < 13; k++) {
    const u = k / 12, a = k * TURN + 1.15, y = mix(2.0, 5.35, u) + rr(-0.2, 0.2), r = mix(2.35, 0.75, Math.pow(u, 1.5)) * rr(0.86, 1.1);
    limb(mix(0.32, 0.86, u), [Math.sin(a) * r, y, Math.cos(a) * r], mix(0.15, 0.07, u), 0, -1);
  }

  // ---- roots
  function root(end, r0, mask, wob) {
    const a = [rr(-0.12, 0.12), 0.02, rr(-0.12, 0.12)], d = sub(end, a), L = len(d), out = norm([d[0], 0, d[2]]);
    const flat = Math.hypot(d[0], d[2]);
    const pts = curve(a, end, add(add(a, out, flat * 0.55), [0, 1, 0], -0.12), add(add(end, out, -flat * 0.18), [0, 1, 0], L * 0.22), 22, wob);
    const s1 = tube(pts, pts.map((_, k) => mix(r0, 0.02, Math.pow(k / 22, 0.7))), { col: ROOT, mask, row: 0.105 });
    for (let k = 0; k < 6; k++) {
      const u = rr(0.25, 0.95), q = pts[Math.round(u * 22)], dir = norm([rr(-1, 1) + out[0] * 0.7, rr(-1.3, 0.05), rr(-1, 1) + out[2] * 0.7]);
      const e = add(q, dir, rr(0.35, 1.0)), tw = curve(q, e, add(q, dir, 0.2), add(e, [0, 1, 0], 0.12), 7, 0.08);
      tube(tw, tw.map(() => 0.01), { col: ROOT.map((x) => x * 0.8), s0: u * L, birth0: u * L, thin: true });
    }
    return s1;
  }
  nodes.forEach((n, i) => { if (n[1] < 0) reach[i] = root(add(n, [0, 1, 0], 0.18), 0.15, 1 << i, 0.12); });
  for (let k = 0; k < 11; k++) {
    const a = k * TURN + 0.6, r = rr(1.3, 3.5);
    root([Math.sin(a) * r, -rr(0.5, 3.3), Math.cos(a) * r], rr(0.07, 0.15), 0, 0.16);
  }

  // ---- the names climb the trunk as one line of text
  const line = 'd0br1n.github.io   phage   steadyplan   burnrate   cadpilot   talkative   syncly   christmas-tree   fire   genre   huffman   ';
  for (let i = 0; i < line.length; i++) {
    const u = i / line.length, t = 0.045 + u * 0.9, a = -0.5 + u * 6.283 * 2.7, c = trunkAt(t), r = trunkR(t) + 0.075;
    if (line[i] === ' ') continue;
    const n = [Math.sin(a), 0, Math.cos(a)];
    put(core, { p: add(c, n, r), n, birth: t * 6.1 + 0.8, size: 0.2, col: [1, 0.96, 0.88], kind: KIND.vine, ch: glyph(line[i]) });
  }

  const calm = colors.map((c) => Math.min(1, 0.62 / (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2])));   // pale colours glow no harder than deep ones

  // ---- the projects: a bud at rest, the logo when awake. Spare characters hide in the growth around it.
  logos.forEach((cells, i) => {
    const order = cells.map((_, k) => k), c = nodes[i], below = c[1] < 0, bud = Math.min(240, cells.length), rad = i ? 0.23 : 0.3;
    for (let k = order.length - 1; k > 0; k--) { const j = (R() * (k + 1)) | 0; [order[k], order[j]] = [order[j], order[k]]; }
    order.forEach((ci, k) => {
      const cell = cells[ci], inBud = k < bud;
      let off;
      if (inBud) { const y = 1 - (2 * (k + 0.5)) / bud, q = Math.sqrt(1 - y * y); off = [Math.cos(k * TURN) * q * rad, y * rad, Math.sin(k * TURN) * q * rad]; }
      else { const d = norm([R() - 0.5, R() - 0.5, R() - 0.5]); off = d.map((x) => x * rr(0.4, 1.15)); }
      const p = add(c, off), col = inBud ? colors[i].map((x) => Math.min(1, x * rr(0.8, 1.2) + 0.08) * calm[i]) : below ? ROOT.map((x) => x * 0.4) : mix3(LEAF, colors[i], 0.45).map((x) => x * 0.8);
      put(core, { p, n: norm(off), birth: reach[i] + (inBud ? 0.25 : 0.6) + R() * 0.5, size: inBud ? 0.105 : rr(0.07, 0.12), col, kind: KIND.logo, node: i,
        ch: pick(inBud ? '@%#&*+o' : below ? '.:,\'' : "*+'.~"), logo: [cell.x, cell.y, cell.ch, 0.5 * (0.5 + 0.5 * Math.hypot(cell.x, cell.y)) * R() + 0.25 * (cell.x * 0.5 + 0.5)], logoCol: cell.rgb, flag: inBud ? 1 : 0 });
    });
  });

  // ---- the name, in its own flat space. It keeps a place in the crown to fly to: `t` holds it.
  if (name) {
    const roost = () => { const l = leaves[(R() * leaves.length) | 0]; return [l[0], l[1], l[2]]; };
    const shade = (x) => { const f = ((x + 1) / 2) * (colors.length - 1), i = Math.min(colors.length - 2, f | 0); return mix3(colors[i], colors[i + 1], f - i); };
    for (const c of name.cells) {
      const go = 0.55 * (1 - (c.x + 1) / 2) + 0.45 * R(), base = { t: roost(), birth: 0.1 + c.birth, kind: KIND.name, ch: c.ch, logo: [0, 0, 0, go] };
      put(title, { ...base, p: [c.x, c.y, 0], size: name.cell * 1.06, col: [0.95, 0.92, 0.86] });
      if (c.edge) for (let k = 1; k <= 3; k++) put(title, { ...base, p: [c.x, c.y, k], birth: base.birth + 0.5 + k * 0.12, size: name.cell, col: shade(c.x).map((x) => x * (0.74 - k * 0.12)), ch: pick('#%&@$8') });
      if (c.top && R() < 0.3) for (let k = 0, m = 3 + R() * 6; k < m; k++)       // leaves sprout along the tops of the letters
        put(title, { ...base, p: [c.x + rr(-0.025, 0.025), c.y + name.cell * (0.6 + 1.5 * R()), -0.4 - R()], birth: 5 + c.birth * 1.4 + R(), size: name.cell * rr(0.8, 1.9), col: mix3(LEAF, shade(c.x), 0.55), ch: pick("*'&,%~"), flag: 1 });
    }
  }

  // ---- ground, soil, falling leaves, stars
  for (let k = 0; k < 1500; k++) {
    const r = 0.45 + 6.6 * Math.sqrt(k / 1500), a = k * TURN, x = Math.sin(a) * r, z = Math.cos(a) * r;
    put(core, { p: [x, 0.05 * Math.sin(x * 1.7) + 0.05 * Math.cos(z * 1.9) - 0.02, z], n: [0, 1, 0], birth: 0.2 + r * 0.55, size: rr(0.09, 0.16),
      col: mix3([0.36, 0.42, 0.34], [0.2, 0.22, 0.2], r / 7), kind: KIND.ground, ch: pick("~-_.,~-^\"'"), s: r });
  }
  for (let k = 0; k < 700; k++) {
    const r = 5.2 * Math.sqrt(R()), a = R() * 6.283;
    put(core, { p: [Math.sin(a) * r, -0.15 - 3.9 * R(), Math.cos(a) * r], birth: 1 + R() * 4, size: rr(0.05, 0.13), col: [0.34, 0.27, 0.2], kind: KIND.ground, ch: pick('.:,\'`o0'), s: -9 });
  }
  for (let k = 0; k < 90; k++) {
    const r = rr(0.6, 3.2), a = R() * 6.283, i = (R() * Math.min(6, colors.length)) | 0;
    put(core, { p: [Math.sin(a) * r, 5.2 * R(), Math.cos(a) * r], birth: 7.5, size: rr(0.1, 0.2), col: mix3(LEAF, colors[i], 0.6), kind: KIND.fall, ch: pick("*'~,&") });
  }
  for (let k = 0; k < 340; k++) {
    const y = rr(-0.25, 1), a = R() * 6.283, q = Math.sqrt(1 - y * y);
    put(core, { p: [Math.sin(a) * q * 27, y * 27, Math.cos(a) * q * 27], birth: R() * 3, size: R() > 0.93 ? rr(0.5, 0.8) : rr(0.16, 0.36), col: mix3([0.55, 0.62, 0.8], [0.9, 0.85, 0.75], R()), kind: KIND.star, ch: pick('....++*\'') });
  }

  for (let k = leaves.length - 1; k > 0; k--) { const j = (R() * (k + 1)) | 0; [leaves[k], leaves[j]] = [leaves[j], leaves[k]]; }

  const pack = (rows) => { const d = new Float32Array(rows.length * STRIDE); rows.forEach((row, i) => d.set(row, i * STRIDE)); return d; };
  return { data: pack(core.concat(leaves)), count: core.length + leaves.length, title: pack(title), titleCount: title.length, core: core.length, nodes, reach, grown: 9 };
}
