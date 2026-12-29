// Draws the characters with WebGL2: one instanced quad each, then a soft glow over the picture.
import { STRIDE } from './tree.js';

const N = 10;
const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
layout(location=4) in vec4 a4; layout(location=5) in vec4 a5; layout(location=6) in vec4 a6;
uniform mat4 uVP; uniform vec3 uRight, uUp, uBack, uCam; uniform float uTime, uGrow, uAspect, uFocus, uDim, uGlyphAspect, uLogo, uIntro, uCalm;
uniform float uBloom[${N}], uPulse[${N}]; uniform vec3 uNode[${N}], uCol[${N}], uTint, uBg;
uniform vec4 uGust[8]; uniform float uGustT[8]; uniform vec3 uPtr; uniform vec3 uShock[3]; uniform int uActive;
uniform vec4 uName; uniform vec2 uNameTilt; uniform float uFly; uniform float uLeaf[12]; uniform float uRamp[12]; uniform float uEdge[4]; uniform vec2 uGrid;
out vec2 vUv; out vec3 vCol; out float vBias;
float front2 = 0.0;                                             // a formed logo is drawn over whatever grows before it
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) - 0.5;
  vec3 pos = a0.xyz, nor = a1.xyz, tan_ = a2.xyz, col = a3.rgb; float birth=a0.w, seed=a1.w, size=a2.w, kind=a3.w, ch=a4.x; int node=int(a4.y); uint mask=uint(a4.z+0.5); float s=a4.w;
  float t = uTime, light = 1.0, hot = 0.0, spin = 0.0, soft = 1.0; vBias = -0.35;
  float g = clamp((uGrow - birth) / 0.45, 0.0, 1.0); g = g*g*(3.0-2.0*g);
  float front = exp(-pow((uGrow - birth - 0.25)*2.4, 2.0)) * step(birth, uGrow) * uCalm;

  // ---- wind: everything above ground sways, more the higher and the further out it is
  float hgt = max(pos.y, 0.0), reach = length(pos.xz);
  if (kind != 5.0 && kind != 3.0 && kind != 8.0) {
    vec3 sway = vec3(sin(t*0.8 + pos.y*0.5 + pos.z*0.3) + 0.5*sin(t*1.9 + pos.x*1.3), 0.35*sin(t*1.1 + pos.x), cos(t*0.7 + pos.y*0.4 + pos.x*0.3));
    pos += sway * (0.006*hgt + 0.012*reach*step(0.0, a0.y)) ;
  }
  float L = 0.0;
  vec3 ldir = normalize(uBack*0.55 + uUp*0.65 - uRight*0.6);

  if (kind == 0.0) {                                            // bark: the shading picks the character
    float f = dot(nor, uBack), dif = max(dot(nor, ldir), 0.0); L = 0.16 + 1.0*dif;
    vec2 tv = vec2(dot(tan_, uRight), dot(tan_, uUp)); float ang = atan(tv.y, tv.x);
    float e = uEdge[int(mod(floor(ang/0.785398 + 0.5) + 8.0, 4.0))];
    if (ch < -1.5) { ch = e; L = 0.75; }
    else { if (f < -0.12) g = 0.0; ch = f < 0.38 ? e : uRamp[int(clamp(L*8.5 + (seed-0.5)*3.0, 1.0, 11.0))]; L *= 0.75 + 0.5*seed; }
  } else if (kind == 1.0) {                                     // leaves
    float lit = max((dot(nor, ldir) + 0.4)/1.4, 0.0); L = 0.13 + 1.12*pow(lit, 1.35); L *= 0.9 + 0.2*sin(t*(0.6+seed) + seed*40.0);
    if (ch < -0.5) ch = uLeaf[int(clamp(lit*10.5 + (seed-0.5)*3.6, 0.0, 11.0))];                    // thin marks in shade, full ones in light
    col *= mix(vec3(0.62,0.80,1.12), vec3(1.10,1.02,0.86), lit);
    pos += vec3(sin(t*1.7+seed*30.0), cos(t*1.3+seed*50.0), sin(t*1.1+seed*70.0)) * 0.022; spin = sin(t*0.9 + seed*20.0) * 0.45;
    if (h1(floor(t*0.7+seed*9.0) + seed*77.0) > 0.985) hot += 0.35;
  } else if (kind == 3.0) {                                     // ground and soil
    L = 0.9; if (s > 0.0) { pos.y += 0.035*sin(s*2.2 - t*1.2); L = 0.75 + 0.35*sin(s*2.2 - t*1.2); }
  } else if (kind == 4.0) {                                     // falling leaves
    float fall = fract(pos.y/5.2 - t*0.028*(0.6+seed)); float a = t*0.4*(0.5+seed) + seed*6.28; pos = vec3(pos.x + cos(a)*0.4, fall*5.2, pos.z + sin(a)*0.4);
    g *= smoothstep(0.0,0.06,fall)*smoothstep(1.0,0.9,fall); spin = a*1.4; L = 0.95;
  } else if (kind == 5.0) { L = 0.35 + 0.65*pow(0.5+0.5*sin(t*(0.5+seed*1.3)+seed*60.0), 2.0); }
  else if (kind == 6.0) { float f = dot(nor, uBack); if (f < -0.05) g = 0.0; L = 0.3 + 0.62*max(f,0.0); hot += 0.4*exp(-pow(fract(t*0.09) *8.0 - a0.y - 1.0, 2.0)*3.0); }
  else if (kind == 2.0) {                                       // a project: bud at rest, logo when awake
    vec3 c = uNode[node], rel = pos - c; float bud = a6.w; float a = t*0.55; if (bud > 0.5) rel.xz = mat2(cos(a),sin(a),-sin(a),cos(a))*rel.xz;
    float b = uBloom[node], e = clamp((b*1.75 - a5.w*1.25), 0.0, 1.0); e = e*e*(3.0-2.0*e);
    vec3 nn = normalize(rel); L = bud > 0.5 ? 0.62 + 0.6*max(dot(nn, ldir), 0.0) + 0.12*sin(t*1.6+float(node)) : 0.55;
    if (bud > 0.5 && dot(nn, uBack) < -0.25) g *= smoothstep(0.0, 0.2, e);
    vec3 rest = c + rel, goal = c + uBack*0.55 + (uRight*a5.x + uUp*a5.y)*uLogo;
    goal += uBack*0.05*sin(t*1.3 + a5.x*3.0 + a5.y*2.0)*uCalm;
    vec3 swirl = cross(uBack, normalize(rel + 0.001)) * (0.5+seed) + normalize(rel+0.001)*0.5;
    pos = mix(rest, goal, e) + swirl * sin(3.14159*e) * 0.55;
    size = mix(size * (1.0 + 0.10*sin(t*1.6+float(node))), uLogo*2.0/34.0*1.08, e);
    if (e > 0.02 && e < 0.85) ch = floor(1.0 + 93.0*h1(floor(t*14.0) + seed*131.0)); else if (e >= 0.85) ch = a5.z;
    col = mix(col, a6.rgb, e); L = mix(L, 1.0, e);
    float sweep = fract(t*0.22)*5.0 - 2.5; hot += 0.55*e*step(0.95,b)*exp(-pow((a5.x + a5.y*0.35 - sweep)*3.2, 2.0));
    col = mix(col, uCol[node], 0.75*e*step(0.95,b)*exp(-pow((a5.x + a5.y*0.35 - sweep)*2.2, 2.0)));
    hot += 0.8*sin(3.14159*e); soft = 1.0 - e; front2 = smoothstep(0.35, 0.8, e); spin = sin(3.14159*e)*(seed-0.5)*3.0;
  }

  float flown = 0.0;
  if (kind == 8.0) {                                            // the name: fixed to the screen, until scrolling sends it into the crown
    float layer = a0.z, leafy = a6.w; vec3 p = vec3(a0.xy, -layer*0.0115);
    p.z += uCalm*0.022*sin(t*1.1 + a0.x*3.6 + a0.y*5.0); if (leafy > 0.5) p.xy += uCalm*0.007*vec2(sin(t*1.9 + seed*30.0 + a0.x*8.0), cos(t*1.5 + seed*50.0));
    float cy = cos(uNameTilt.x), sy = sin(uNameTilt.x), cx = cos(uNameTilt.y), sx = sin(uNameTilt.y); p.xz = mat2(cy,-sy,sy,cy)*p.xz; p.yz = mat2(cx,sx,-sx,cx)*p.yz;
    vec3 here = uCam + uRight*(uName.x + p.x*uName.w) + uUp*(uName.y + p.y*uName.w) - uBack*(uName.z - p.z*uName.w);
    float f = clamp(uFly*1.75 - a5.w*0.75, 0.0, 1.0); f = f*f*(3.0-2.0*f); flown = f; float arc = sin(3.14159*f);
    pos = mix(here, a2.xyz, f) + uUp*arc*(0.35 + seed*1.1) + uRight*arc*sin(seed*40.0 + f*7.0)*0.55 + uBack*arc*seed*1.4;
    size = mix(size*uName.w, 0.13, f) * (1.0 - smoothstep(0.88, 1.0, f)); spin = arc*(seed-0.5)*9.0 + leafy*0.5*sin(t*1.2+seed*20.0);
    L = layer > 0.5 ? 0.85 : 1.0; float w = exp(-pow((a0.x + a0.y*0.9 - (fract(t*0.075)*4.0 - 2.0))*2.6, 2.0));
    vec3 any = uCol[int(mod(seed*37.0, ${N}.0))]; if (layer < 0.5 && leafy < 0.5) { col = mix(col, any*1.15, max(w, f)); L += 0.25*w; if (h1(floor(t*2.5 + seed*31.0) + seed*17.0) > 0.988) ch = floor(1.0 + 93.0*seed); }
    if (f > 0.04) { ch = floor(1.0 + 93.0*h1(floor(t*9.0) + seed*131.0)); hot += 0.3*arc; }
  }

  // ---- light running from the trunk to the project being woken
  bool onPath = false; float pul = 0.0;
  if (kind == 0.0) for (int i=0;i<${N};i++) if (uPulse[i] >= 0.0 && (mask & (1u<<uint(i))) != 0u) { float d = s - uPulse[i]; pul += exp(-d*d*5.0) + 0.35*exp(-max(-d,0.0)*0.9)*step(d,0.0); if (i==uActive) onPath = true; }
  if (pul > 0.0 && uActive >= 0) { col = mix(col, uCol[uActive]*1.25, min(pul,1.0)); L += pul*0.9; size *= 1.0 + 0.35*min(pul,1.0); }

  if (front > 0.02 && (kind < 3.0 || kind == 8.0)) { ch = floor(1.0 + 93.0*h1(floor(t*16.0) + seed*57.0)); hot += front*(kind == 1.0 ? 0.32 : 1.0); size *= 1.0 + front*0.6; }
  col *= L; col += (vec3(1.0,0.93,0.8)*0.55 + col*0.6) * hot;

  vec4 clip = uVP * vec4(pos, 1.0);
  if (kind == 5.0) size *= smoothstep(20.0, 30.0, clip.w);                                      // no star comes between the reader and the text
  // ---- depth: near characters are brighter, far ones sink into the night
  if (kind != 5.0 && kind != 8.0) { float rel = clip.w - uFocus; float fog = smoothstep(-0.2, 1.0, rel/5.2); vec3 far = mix(uBg, col, 0.26); col = mix(col, far, fog); col *= 1.0 + 0.32*clamp(-rel/2.5, 0.0, 1.0); vBias = -0.35 + 1.2*clamp(-rel/3.0 - 0.6, 0.0, 1.0); }
  float mine = (kind == 2.0 && node == uActive) ? 0.0 : onPath ? 0.35 : 1.0;
  if (kind != 5.0 && kind != 8.0) { float lum = dot(col, vec3(0.3,0.59,0.11)); col = mix(col, mix(col*0.42, lum*uTint*0.62, 0.45), uDim*mine); }

  // ---- the pointer is a gust: characters bend away in screen space and spring back
  vec2 asp = vec2(uAspect, 1.0), ndc = clip.xy/clip.w, push = vec2(0.0); float stiff = kind==1.0||kind==4.0 ? 1.0 : kind==2.0 ? mix(0.3,0.55,soft) : kind==0.0 ? (a4.x < -1.5 ? 0.6 : 0.16) : kind==5.0 ? 0.12 : kind==8.0 ? 0.85 : 0.4;
  vec2 dp = (ndc - uPtr.xy)*asp; float fp = uPtr.z*exp(-dot(dp,dp)*26.0); push += normalize(dp+1e-4)*fp*0.075;
  for (int i=0;i<8;i++) { float dt = uTime - uGustT[i]; if (dt < 0.0 || dt > 2.6) continue; vec2 d = (ndc - uGust[i].xy)*asp; float f = exp(-dot(d,d)*13.0)*exp(-2.1*dt)*sin(min(dt*9.0, 1.57) + max(dt*9.0-1.57, 0.0)*0.85); push += uGust[i].zw * f; }
  for (int i=0;i<3;i++) { float dt = uTime - uShock[i].z; if (dt < 0.0 || dt > 2.2) continue; vec2 d = (ndc - uShock[i].xy)*asp; float r = length(d), w = exp(-pow((r - dt*1.35)*7.0, 2.0))*exp(-dt*1.5); push += normalize(d+1e-4)*w*0.16; col = col*(1.0 + w*0.9) + uTint*w*0.06; size *= 1.0 + w*0.6; }
  clip.xy += push*stiff/asp*clip.w; col *= 1.0 + fp*0.55*stiff; size *= 1.0 + fp*0.35*stiff; spin += (push.x*5.0)*stiff;

  float c = cos(spin), sn = sin(spin); vec2 o = mat2(c,sn,-sn,c) * vec2(q.x*uGlyphAspect, q.y) * size * g;
  vec4 dx = uVP * vec4(uRight*o.x + uUp*o.y, 0.0); clip += dx;
  gl_Position = clip; if (kind == 2.0) gl_Position.z = mix(clip.z - 0.0008*clip.w, -0.92*clip.w, front2);
  vec2 cell = vec2(mod(ch, uGrid.x), floor(ch/uGrid.x)); vUv = (cell + vec2(q.x+0.5, 0.5-q.y)) / uGrid; vCol = col;
}`;
const FS = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vCol; in float vBias; uniform sampler2D uTex; out vec4 o;
void main(){ float a = texture(uTex, vUv, vBias).a; a = smoothstep(0.12, 0.72, a); if (a < 0.28) discard; o = vec4(vCol, a); }`;
const QUAD = `#version 300 es
out vec2 v; void main(){ v = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position = vec4(v*2.0-1.0, 0.0, 1.0); }`;
const BLUR = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D uTex; uniform vec2 uDir; uniform float uCut; out vec4 o;
void main(){ vec3 c = vec3(0.0); float w[5] = float[5](0.227,0.194,0.121,0.054,0.016);
  for (int i=-4;i<=4;i++){ vec3 s = texture(uTex, v + uDir*float(i)*1.35).rgb; if (uCut > 0.0) { float l = max(s.r,max(s.g,s.b)); s *= smoothstep(uCut, uCut+0.45, l); } c += s*w[abs(i)]; } o = vec4(c,1.0); }`;
const MIX = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D uTex, uB1, uB2; uniform float uT; out vec4 o;
void main(){ vec3 c = texture(uTex,v).rgb; c += texture(uB1,v).rgb*0.55 + texture(uB2,v).rgb*0.75; vec2 d = v-0.5; c *= 1.0 - 0.5*dot(d,d);
  c += (fract(sin(dot(gl_FragCoord.xy + uT, vec2(12.9898,78.233)))*43758.5453)-0.5)/200.0; o = vec4(c,1.0); }`;

export function createRenderer(canvas, atlas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const main = prog(VS, FS), blur = prog(QUAD, BLUR), comp = prog(QUAD, MIX);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5);

  const mesh = (data) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (let i = 0; i < 7; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
    return vao;
  };
  let tree, title, count = 0, titleCount = 0, W = 0, H = 0, T = {};
  const target = (w, h, depth) => {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let r = null;
    if (depth) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
    return { t, f, w, h, r };
  };
  const quad = (p, out, tx, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null); gl.viewport(0, 0, out ? out.w : W, out ? out.h : H); gl.useProgram(p.p); tx.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(p.u[n], i); }); set(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  return {
    gl,
    setTree(t) { tree = mesh(t.data); count = t.count; title = mesh(t.title); titleCount = t.titleCount; },
    resize(w, h) {
      if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
      for (const k in T) { gl.deleteTexture(T[k].t); gl.deleteFramebuffer(T[k].f); if (T[k].r) gl.deleteRenderbuffer(T[k].r); }
      const a = [Math.max(1, w >> 2), Math.max(1, h >> 2)], b = [Math.max(1, w >> 4), Math.max(1, h >> 4)];
      T = { scene: target(w, h, true), a1: target(...a), a2: target(...a), b1: target(...b), b2: target(...b) };
    },
    draw(u, fraction, core) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.f); gl.viewport(0, 0, W, H); gl.clearColor(u.uBg[0], u.uBg[1], u.uBg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(main.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(main.u.uTex, 0); gl.uniform2f(main.u.uGrid, atlas.cols, atlas.rows);
      for (const k in u) {
        const loc = main.u[k], v = u[k]; if (loc === undefined) continue;
        if (typeof v === 'number') (k === 'uActive' ? gl.uniform1i(loc, v) : gl.uniform1f(loc, v));
        else if (k === 'uVP') gl.uniformMatrix4fv(loc, false, v);
        else if (['uBloom', 'uPulse', 'uGustT', 'uRamp', 'uEdge', 'uLeaf'].includes(k)) gl.uniform1fv(loc, v);
        else if (k === 'uGust' || k === 'uName') gl.uniform4fv(loc, v); else if (k === 'uNameTilt') gl.uniform2fv(loc, v); else gl.uniform3fv(loc, v);
      }
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(tree); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(core + (count - core) * fraction));
      if (u.uFly < 1) { gl.bindVertexArray(title); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, titleCount); }
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND); gl.bindVertexArray(null);
      const bl = (src, dst, x, y, cut) => quad(blur, dst, [['uTex', src]], (l) => { gl.uniform2f(l.uDir, x / dst.w, y / dst.h); gl.uniform1f(l.uCut, cut); });
      bl(T.scene, T.a2, 1, 0, 0.42); bl(T.a2, T.a1, 0, 1, 0); bl(T.a1, T.b2, 1, 0, 0); bl(T.b2, T.b1, 0, 1, 0); bl(T.b1, T.b2, 1.6, 0, 0); bl(T.b2, T.b1, 0, 1.6, 0);
      quad(comp, null, [['uTex', T.scene], ['uB1', T.a1], ['uB2', T.b1]], (l) => gl.uniform1f(l.uT, (u.uTime * 60) % 97));
    },
  };
}
