// Ties the page to the tree: scrolling turns it, and each project wakes as it comes round to the front.
import { growTree, nodePositions, TURN, SLOTS } from './tree.js';
import { makeAtlas, logoCells, glyph, ASPECT } from './glyphs.js';
import { createRenderer } from './render.js';
import { nameCells } from './name.js';

const $ = (s, r = document) => r.querySelector(s), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const FOV = (34 * Math.PI) / 180, TAN = Math.tan(FOV / 2), STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;

const items = [...document.querySelectorAll('#projects > li')], N = items.length;
const colors = items.map((li) => hex(li.dataset.color));
const track = $('#track'), stage = $('#stage'), canvas = $('#tree'), labels = $('#labels'), cards = $('#cards'), about = $('#about');

start().catch((e) => { console.error(e); document.documentElement.classList.remove('live'); });

async function start() {
  await document.fonts.load('700 100px "Ubuntu Sans Mono"');
  const atlas = makeAtlas(), view = createRenderer(canvas, atlas);
  if (!view) return;                                              // no WebGL: the plain list is the page
  const logos = await Promise.all(items.map((li) => logoCells(li.dataset.logo, atlas, { ink: li.dataset.ink ? hex(li.dataset.ink) : null })));
  const small = Math.min(innerWidth, innerHeight) < 600, name = nameCells($('h1').textContent.trim().toUpperCase().split(/\s+/), atlas), tree = growTree({ logos, colors, glyph, name, density: small ? 0.8 : 1 });
  view.setTree(tree);
  document.documentElement.style.setProperty('--name', 1 / name.ratio); document.documentElement.classList.add('live');
  track.style.height = `${(N + 1) * 85 + 100}svh`;

  // ---- one label on the tree and one card for each project, both made from the list in the page
  const tags = items.map((li, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tag'; b.style.setProperty('--c', li.dataset.color); b.innerHTML = `<span>${$('h3', li).textContent}</span>`;
    b.onclick = () => go(i + 1); b.onpointerenter = () => { hover = i; }; b.onpointerleave = () => { if (hover === i) hover = -1; }; b.onfocus = () => { if (b.matches(':focus-visible')) hover = i; }; b.onblur = () => { hover = -1; };
    labels.append(b); return b;
  });
  const cardEls = items.map((li) => { const a = document.createElement('article'); a.className = 'card'; a.style.setProperty('--c', li.dataset.color); a.innerHTML = li.innerHTML; a.inert = true; cards.append(a); return a; });

  let toAbout = false, hover = -1, active = -1, W = 0, H = 0, wide = true, textEnd = 0, nameBox = null, pS = progress(), drag = 0, dragV = 0, grow = pS > 0.5 || STILL ? tree.grown : -0.35, T = 0, last = 0, quality = 1, slow = 0;
  const bloom = new Float32Array(N), pulse = new Float32Array(N).fill(-1), wake = new Float32Array(N);
  const gust = new Float32Array(32), gustT = new Float32Array(8).fill(-99), shock = new Float32Array(9).fill(-99), ptr = [0, 0, 0], ptrTo = [0, 0, 0]; let gi = 0, si = 0, dim = 0, tint = [1, 1, 1];
  const pos = nodePositions(N), nodeFlat = new Float32Array(N * 3), colFlat = new Float32Array(N * 3); pos.forEach((p, i) => { nodeFlat.set(p, i * 3); colFlat.set(colors[i], i * 3); });
  const ramp = [...' .:;=+*oO#%@'].map(glyph), edge = [...'-/|\\'].map(glyph), leafy = [...".',:;~+*o%&@"].map(glyph);

  function progress() { const r = track.getBoundingClientRect(), h = track.offsetHeight - innerHeight; return clamp(-r.top / h) * (N + 1); }
  function go(k) { const h = track.offsetHeight - innerHeight; scrollTo({ top: track.offsetTop + (h * k) / (N + 1), behavior: STILL ? 'auto' : 'smooth' }); }
  function size() {
    W = stage.clientWidth; H = stage.clientHeight; wide = W > 820 && W > H * 0.95; const hero = $('.hero'), h1 = $('h1'); textEnd = hero.offsetTop + hero.offsetHeight;
    nameBox = { x: h1.offsetLeft + h1.offsetWidth / 2, y: (wide ? (H - hero.offsetHeight) / 2 : hero.offsetTop) + h1.offsetTop + h1.offsetHeight / 2, w: h1.offsetWidth };
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(2.8e6 / (W * H)))) * quality;   // sharp, but never much more than 3 million pixels
     view.resize(Math.round(W * dpr), Math.round(H * dpr));
  }
  new ResizeObserver(() => { quality = 1; slow = 0; size(); }).observe(stage); size();

  // ---- where the camera is at each stop: 0 the whole tree, 1 to N the projects, N+1 the whole tree with its roots
  function key(k) {
    const asp = W / H;
    if (k <= 0 && !wide) {                                         // narrow screens: the crown starts just under the text, whatever its height
      const top = Math.min(0.55, (textEnd + 14) / H), h = Math.max(7.9 / (1 - top), 5.8 / asp);
      return { yaw: -1.5, f: [0, 6.85 + top * h - h / 2, 0], d: h / 2 / TAN, ox: 0, oy: 0, pitch: 0.04 };
    }
    if (k > N && !wide) {                                         // the whole tree stands above the text
      const top = 0.1, h = Math.max(10.4 / Math.max(0.25, 1 - top - about.offsetHeight / H), 6.6 / asp);
      return { yaw: (N - 1) * TURN + 1.6, f: [0, 7 + top * h - h / 2, 0], d: h / 2 / TAN, ox: 0, oy: 0, pitch: 0.05 };
    }
    if (k <= 0 || k > N) {                                         // wide screens: the crown starts just under the menu
      const out = k > N, top = Math.min(0.2, 84 / H), h = Math.max((out ? 10.7 : 7.6) / (1 - top), (out ? 7.6 : 7.2) / asp);
      return { yaw: out ? (N - 1) * TURN + 1.6 : -1.5, f: [0, 6.95 + top * h - h / 2, 0], d: h / 2 / TAN, ox: out ? 0.42 : 0.47, oy: 0, pitch: out ? 0.08 : 0.1 };
    }
    const p = pos[k - 1]; return { yaw: (k - 1) * TURN, f: p, d: wide ? 6.1 : Math.max(5.6, 1.32 / (TAN * asp) + 0.55), ox: wide ? -0.42 * Math.min(1, asp / 1.6) : 0, oy: wide ? 0 : 0.36, pitch: p[1] < 0 ? -0.03 : 0.07 };
  }
  function cameraAt(p) {
    const k = Math.min(Math.floor(p), N), f = ease(clamp((p - k - 0.16) / 0.68)), a = key(k), b = key(k + 1), o = {};
    for (const n of ['yaw', 'd', 'ox', 'oy', 'pitch']) o[n] = lerp(a[n], b[n], f);
    o.f = a.f.map((x, i) => lerp(x, b.f[i], f)); o.d += (k > 0 && k < N ? 1.5 : 0) * Math.sin(Math.PI * f); o.whole = k === 0 ? 1 - f : k === N ? f : 0; return o;
  }

  // ---- pointer: wind, a drag to turn by hand, a click for a shock wave
  let downAt = null, lx = 0, ly = 0, lt = 0;
  const ndc = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]; };
  stage.addEventListener('pointermove', (e) => {
    const [x, y] = ndc(e), now = performance.now(), dt = Math.max(8, now - lt), vx = ((x - lx) * W) / H, vy = y - ly;
    if (e.pointerType === 'mouse' || downAt) { ptrTo[0] = x; ptrTo[1] = y; ptrTo[2] = 1; }
    if (Math.hypot(vx, vy) / dt > 0.0012 && now - (stage._g || 0) > 45 && !STILL) { stage._g = now; const m = Math.min(1, 0.16 / Math.hypot(vx, vy)); gust.set([x, y, vx * 0.85 * m, vy * 0.85 * m], gi * 4); gustT[gi] = T; gi = (gi + 1) % 8; }
    if (downAt) { dragV = ((e.clientX - downAt.x) / W) * -4.2; drag += dragV; downAt.x = e.clientX; downAt.m += Math.abs(dragV); }
    lx = x; ly = y; lt = now;
  });
  stage.addEventListener('pointerleave', () => { ptrTo[2] = 0; });
  stage.addEventListener('pointerdown', (e) => { if (e.target.closest('a,button') || e.button) return; downAt = { x: e.clientX, m: 0, at: ndc(e) }; [lx, ly] = downAt.at; if (e.pointerType === 'mouse') stage.setPointerCapture(e.pointerId); });
  for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, (e) => { if (downAt && downAt.m < 0.02 && n === 'pointerup' && !STILL) { shock.set([downAt.at[0], downAt.at[1], T], si * 3); si = (si + 1) % 3; } downAt = null; if (e.pointerType !== 'mouse') ptrTo[2] = 0; });
  addEventListener('keydown', (e) => { const at = Math.round(progress()); if (e.key === 'ArrowRight') go(Math.min(N + 1, at + 1)); if (e.key === 'ArrowLeft') go(Math.max(0, at - 1)); });
  document.querySelectorAll('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toAbout = a.dataset.go === 'end'; go(toAbout ? N + 1 : +a.dataset.go); }));

  let seen = true; new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(stage);
  about.inert = true; if (location.hash === '#about') { history.scrollRestoration = 'manual'; go(N + 1); }
  requestAnimationFrame(frame);

  function frame(now) {
    requestAnimationFrame(frame); if (!seen || document.hidden) { last = now; return; }
    if (now - last < 12.5) return;                                 // 60 frames a second is plenty, also on faster screens
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; if (!STILL) T += dt;
    if (raw < 0.2) { slow = lerp(slow, raw, 0.04); if (slow > 0.03 && quality > 0.7 && T > 6) { quality -= 0.15; slow = 0.016; size(); } }     // fewer pixels when frames run slow
    if (grow < tree.grown) grow += dt * 1.9;
    const to = STILL ? Math.round(progress()) : progress(); pS += (to - pS) * (STILL ? 1 : 1 - Math.exp(-dt * 7));
    const c = cameraAt(clamp(pS, 0, N + 0.9999));
    if (!downAt) { dragV *= Math.exp(-dt * 4); drag += dragV * dt * 20; drag *= Math.exp(-dt * (c.whole > 0.5 ? 0.25 : 1.6)); }
    for (let i = 0; i < 3; i++) ptr[i] += (ptrTo[i] - ptr[i]) * (1 - Math.exp(-dt * 11));

    // which project is awake
    const near = Math.round(pS), stop = near >= 1 && near <= N && Math.abs(pS - near) < 0.33 ? near - 1 : -1, want = grow < 7.5 ? -1 : stop >= 0 ? stop : c.whole > 0.8 ? hover : -1;
    if (want !== active) { if (want >= 0) { pulse[want] = 0; wake[want] = 0; } active = want; }
    for (let i = 0; i < N; i++) {
      if (i === active) { wake[i] += dt; pulse[i] += dt * 11; const delay = stop >= 0 ? Math.min(0.45, tree.reach[i] / 11) : 0.12; if (wake[i] > delay || STILL) bloom[i] = STILL ? 1 : Math.min(1, bloom[i] + dt / 1.05); }
      else { bloom[i] = STILL ? 0 : Math.max(0, bloom[i] - dt / 0.7); pulse[i] = -1; }
    }
    dim += ((active >= 0 ? 1 : 0) - dim) * (1 - Math.exp(-dt * 4)); if (active >= 0) tint = tint.map((x, i) => lerp(x, colors[active][i], 1 - Math.exp(-dt * 5)));

    // camera
    const yaw = c.yaw + drag + (STILL ? 0 : c.whole * 0.34 * Math.sin(T * 0.23) + 0.05 * Math.sin(T * 0.4)) + (wide ? ptr[0] * ptr[2] * -0.05 : 0), pit = c.pitch + (wide ? ptr[1] * ptr[2] * -0.04 : 0);
    const back = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)], right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
    const cam = c.f.map((x, i) => x + back[i] * c.d), asp = W / H, near_ = 0.4, far_ = 60, sx = 1 / (TAN * asp), sy = 1 / TAN, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const tx = -dot(right, cam), ty = -dot(up, cam), tz = -dot(back, cam), A = (far_ + near_) / (near_ - far_), B = (2 * far_ * near_) / (near_ - far_), VP = new Float32Array(16);
    for (let i = 0; i < 3; i++) { VP[i * 4] = sx * right[i] - c.ox * back[i]; VP[i * 4 + 1] = sy * up[i] - c.oy * back[i]; VP[i * 4 + 2] = A * back[i]; VP[i * 4 + 3] = -back[i]; }
    VP[12] = sx * tx - c.ox * tz; VP[13] = sy * ty - c.oy * tz; VP[14] = A * tz + B; VP[15] = -tz;
    const under = clamp((0.4 - c.f[1]) / 1.6) * (1 - c.whole), bg = [lerp(0.027, 0.045, under), lerp(0.035, 0.031, under), lerp(0.062, 0.028, under)];

    const nd = 5, unit = (2 * TAN * nd) / H, nameAt = [(nameBox.x + nameBox.w * 0.012 - W / 2 - (c.ox * W) / 2) * unit, (H / 2 - nameBox.y - (c.oy * H) / 2) * unit, nd, (nameBox.w / 2) * unit * 0.95];   // over the heading, wherever the page puts it
    const tilt = STILL ? [0.1, 0.05] : [0.13 * Math.sin(T * 0.45) + ptr[0] * ptr[2] * 0.3, 0.05 * Math.sin(T * 0.6) - ptr[1] * ptr[2] * 0.22], fly = pS > N ? 1 : clamp(pS * 1.45);

    view.draw({ uName: nameAt, uNameTilt: tilt, uFly: fly, uLeaf: leafy, uVP: VP, uRight: right, uUp: up, uBack: back, uCam: cam, uTime: T, uGrow: grow, uAspect: asp, uFocus: c.d - 0.4, uDim: dim * (stop >= 0 ? 1 : 0.55), uGlyphAspect: ASPECT, uLogo: stop >= 0 || c.whole < 0.5 ? 1.0 : 0.82, uIntro: c.whole, uCalm: STILL ? 0 : 1,
      uBloom: bloom, uPulse: pulse, uNode: nodeFlat, uCol: colFlat, uTint: tint, uBg: bg, uGust: gust, uGustT: gustT, uPtr: STILL ? [0, 0, 0] : ptr, uShock: shock, uActive: active, uRamp: ramp, uEdge: edge }, 1, tree.core);

    // the page on top
    const showTags = c.whole > 0.75 && grow > 7.6; labels.classList.toggle('on', showTags);
    if (showTags) tags.forEach((b, i) => {
      const p = pos[i], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15], x = ((VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w) * 0.5 + 0.5, y = 0.5 - ((VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w) * 0.5, face = clamp((c.d - w) / 2.6 + 0.8);
      b.style.transform = `translate(${(x * W).toFixed(1)}px, ${(y * H).toFixed(1)}px)`; b.classList.toggle('behind', i !== hover && face < 0.55); b.classList.toggle('hot', i === hover); b.classList.toggle('left', x * W + b.firstChild.offsetWidth + (i === hover ? 110 : 44) > W);
    });
    cardEls.forEach((el, i) => { const on = i === stop && grow > 7.5; if (el.classList.contains('on') !== on) { el.classList.toggle('on', on); el.inert = !on; } });
    document.documentElement.style.setProperty('--hero', clamp(1 - pS * 3.2).toFixed(3)); const end = pS > N + 0.62; if (about.classList.contains('on') !== end) { about.classList.toggle('on', end); about.inert = !end; if (end && toAbout) { toAbout = false; setTimeout(() => about.focus({ preventScroll: true }), 450); } }
  }
  if (location.search === '?debug') globalThis.__tree = { count: tree.count, title: tree.titleCount, go, jump(k) { const h = track.offsetHeight - innerHeight; scrollTo({ top: track.offsetTop + (h * k) / (N + 1), behavior: 'instant' }); }, get fps() { return 1 / slow; }, get quality() { return quality; }, cells: logos.map((l) => l.length) };
}
