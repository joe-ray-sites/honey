/* The honey jar: the logo's hexagon as a thick glass jar that fills with honey, in real time.
   No library: one WebGL2 shader follows each ray through glass and honey, and a small simulation on
   the CPU moves the honey (it lands in a mound, coils, sinks back, and finds its level slowly).
     createJar({ still, mono }) → { canvas, play(el, onWhole), rest(el), box(), push(x, y), letGo(), nudge(), mono(on), at(seconds) }
   Throws if WebGL2 cannot run; the page then draws the flat cell instead. */

const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 uC; uniform float uS, uT, uWave, uLid, uSpin, uMono, uRim; uniform mat3 uR; uniform vec4 uStream, uCoil; uniform vec2 uTilt; uniform sampler2D uH;
out vec4 O;
const float D = 6.5, WALL = .078;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
// the logo's hexagon, point up, with softened corners
float hex(vec2 p, float r) { p = abs(p.yx); const vec3 k = vec3(-.8660254, .5, .5773503); p -= 2. * min(dot(k.xy, p), 0.) * k.xy; p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }
float body(vec3 p) {
  float a = hex(p.xy, .766) - .10, b = abs(p.z) - (.47 - .12 * dot(p.xy, p.xy));
  vec2 w = vec2(a, b) + .11; return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .11;
}
float cyl(vec3 p, float r, float y0, float y1, float k) { vec2 w = vec2(length(p.xz) - r, abs(p.y - .5 * (y0 + y1)) - .5 * (y1 - y0)) + k; return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - k; }
float glass(vec3 p) {
  float d = smin(body(p), cyl(p, .425, .4, 1.0, .02), .10);
  float lip = length(vec2(length(p.xz) - .428, p.y - .985)) - .032;
  d = smin(d, lip, .03);
  return smax(d, -cyl(p, .345, .55, 1.6, .02), .03);
}
float lid(vec3 p) {
  p.y -= uLid; float a = atan(p.z, p.x) + uSpin, side = smoothstep(.02, .05, p.y - .93) * smoothstep(1.165, 1.13, p.y);
  float d = cyl(p, .505 + side * .007 * cos(a * 52.), .915, 1.195, .04);
  d = max(d, -(length(vec2(length(p.xz) - .40, (p.y - 1.195) * 1.4)) - .018));
  return d;
}
float level(vec2 q) {
  vec2 g = vec2(q.x / 1.76 + .5, q.y / .98 + .5);
  float w = sin(q.x * 3.5 + .5 - uT * .75) * .72 + sin(q.x * 1.9 + q.y * 3.2 + uT * .5) * .28;
  return texture(uH, clamp(g, .012, .988)).r + dot(uTilt, q) - uWave * w;
}
float stream(vec3 p) {
  if (uStream.x >= uStream.y) return 9.;
  float near = smoothstep(.5, 0., p.y - uCoil.z), a = uCoil.y - (p.y - uCoil.z) * 5.;
  vec3 q = p; q.xz -= uCoil.x * near * vec2(cos(a), sin(a) * .7);
  float y = clamp(q.y, uStream.x, uStream.y), r = uStream.z * (.74 + .26 * smoothstep(-.6, 2.4, y)) + uStream.w * exp(-(y - uStream.x) * 9.);
  r *= smoothstep(-.02, .5, uStream.y - y) * .85 + .15; q.y -= y; return length(q) - r;
}
float honey(vec3 p) {
  float d = smax(body(p) + WALL, (p.y - level(p.xz)) * .8, .035);
  return smin(d, stream(p), .085);
}
// a warm studio: tall window left, soft panel above right, low glow behind
vec3 env(vec3 d) {
  d = d * uR;                                                      // the room stays still while the jar turns
  vec3 c = mix(vec3(.10, .045, .025), vec3(.62, .42, .26), smoothstep(-.7, .9, d.y));
  float a = atan(d.x, d.z);
  float win = smoothstep(.36, .30, abs(a + .85)) * smoothstep(-.18, -.10, d.y) * smoothstep(.78, .70, d.y);
  win *= .35 + .65 * smoothstep(.012, .03, abs(a + .85)) * smoothstep(.012, .03, abs(d.y - .32));
  c += vec3(4.6, 4.1, 3.3) * win;
  c += vec3(2.6, 1.9, 1.15) * smoothstep(.24, .12, abs(a - 1.25)) * smoothstep(-.5, -.2, d.y) * smoothstep(.9, .6, d.y);
  c += vec3(5.2, 4.3, 3.0) * smoothstep(.17, .07, abs(a - .66 - d.y * .12)) * smoothstep(-.42, .05, d.y) * smoothstep(.62, .40, d.y);
  c += vec3(3.2, 2.7, 2.1) * smoothstep(.80, .93, d.y);
  c += vec3(1.5, .82, .34) * pow(max(-d.z, 0.), 3.) * smoothstep(-.7, .3, d.y);
  return c;
}
#define NORMAL(F) vec3 e = vec3(1., -1., 0.) * .0022; return normalize(e.xyy * F(p + e.xyy) + e.yyx * F(p + e.yyx) + e.yxy * F(p + e.yxy) + e.xxx * F(p + e.xxx));
vec3 nGlass(vec3 p) { NORMAL(glass) }
vec3 nLid(vec3 p) { NORMAL(lid) }
vec3 nHoney(vec3 p) { vec3 e = vec3(1., -1., 0.) * .006; return normalize(e.xyy * honey(p + e.xyy) + e.yyx * honey(p + e.yyx) + e.yxy * honey(p + e.yxy) + e.xxx * honey(p + e.xxx)); }
float fres(float c, float f0) { return f0 + (1. - f0) * pow(1. - clamp(c, 0., 1.), 5.); }

vec4 shadeHoney(vec3 p, vec3 rd) {
  vec3 n = nHoney(p), rf = refract(rd, n, 1. / 1.34); if (dot(rf, rf) < .1) rf = rd;
  float th = 0., s = .02; for (int i = 0; i < 12; i++) { float d = honey(p + rf * s); th += smoothstep(.015, -.03, d) * .085; s += .085; }
  vec3 q = p + rf * th;
  // light comes through from behind: thin honey is gold, deep honey is amber
  vec3 T = exp(-vec3(.48, 1.80, 7.0) * (th * 1.1 + .085));
  float back = .50 + .92 * exp(-dot(q.xy - vec2(-.1, .05), q.xy - vec2(-.1, .05)) * 1.5) + .30 * smoothstep(-.9, .5, q.y);
  vec3 c = T * vec3(1.9, 1.62, 1.2) * back;
  // and glows inside it
  c += vec3(.92, .37, .024) * (1. - T.g) * (.10 + .20 * smoothstep(-1., .6, p.y) + .20 * max(dot(n, normalize(vec3(-.5, .7, .6))), 0.));
  for (int i = 0; i < 11; i++) {                                // small bubbles, held where they are
    float f = float(i), r = .009 + .017 * hash(f + 3.); float yy = fract(hash(f + 9.) + uT * .006 * (1. + r * 40.)) * 1.12 - .84;
    vec3 b = vec3((hash(f) - .5) * 1.15 * min(1., (yy + 1.02) * 1.7), yy, (hash(f + 5.) - .3) * .42) - p; float k = dot(b, rf);
    if (k < .03 || k > th - .02) continue; float m = length(b - rf * k) / r;
    if (m < 1. && level((p + b).xz) - (p + b).y > r * 1.3) { vec3 bt = exp(-vec3(.3, 1., 3.2) * k); vec2 o = (b - rf * k).xy / r; c = mix(c, c * .62, smoothstep(.55, .95, m) * .8); c += bt * vec3(2.4, 1.9, 1.2) * (smoothstep(.42, .0, length(o - vec2(.42, -.42))) * .9 + smoothstep(.5, .0, length(o + vec2(.4, -.4))) * .35); }
  }
  // the light gathers low on the far side, as it does in a jar on a windowsill
  c += vec3(1.5, .62, .06) * .55 * exp(-dot((q.xy - vec2(.34, -.42)) * vec2(1.5, 2.1), (q.xy - vec2(.34, -.42)) * vec2(1.5, 2.1)) * 2.2) * (1. - T.g);
  c *= vec3(.93, .86, .8) * mix(vec3(1.), vec3(.78, .56, .42), smoothstep(.15, -.75, p.y) * smoothstep(.2, .9, th));
  c += env(reflect(rd, n)) * fres(-dot(n, rd), .045) * vec3(1., .95, .86);
  return vec4(c, 1. - .22 * T.g);
}
void add(inout vec4 acc, vec4 c) { acc.rgb += (1. - acc.a) * c.rgb * c.a; acc.a += (1. - acc.a) * c.a; }

void main() {
  vec2 s = (gl_FragCoord.xy - uC) / uS; O = vec4(0.);
  bool jar = abs(s.x) < 1.12 && s.y > -1.22 && s.y < 1.5 + uLid * 1.1, pour = uStream.x < uStream.y && abs(s.x) < .17 && s.y > 0.;
  if (!jar && !pour) return;
  vec3 ro = uR * vec3(0., 0., D), rd = uR * normalize(vec3(s, -D));
  vec4 acc = vec4(0.); vec3 spec = vec3(0.);
  float tl = 99., tg = 99., ts = 99., t, nearest = 1.;
  if (jar) {
    t = D - 1.35; for (int i = 0; i < 76; i++) { vec3 p = ro + rd * t; float d = glass(p); nearest = min(nearest, d); if (d < .0012) { tg = t; break; } t += d * .86; if (t > D + 1.4) break; }
    if (uLid < 6.) { t = D - 1.; for (int i = 0; i < 40; i++) { vec3 p = ro + rd * t; float d = lid(p); nearest = min(nearest, d); if (d < .0012) { tl = t; break; } t += d * .9; if (t > D + 1.2) break; } }
  }
  if (pour) { t = D - .5; for (int i = 0; i < 34; i++) { vec3 p = ro + rd * t; float d = stream(p); if (d < .002) { if (p.y > .97) ts = t; break; } t += d * .85; if (t > D + .6) break; } }

  if (tl < min(tg, ts)) {
    vec3 p = ro + rd * tl, n = nLid(p), r = reflect(rd, n); float y = p.y - uLid;
    n = normalize(n + .012 * vec3(sin(p.x * 160.), 0., sin(p.z * 160.)) * step(1.18, y));
    vec3 c = env(r) * mix(vec3(1., .66, .26), vec3(1., .92, .75), pow(1. - max(-dot(n, rd), 0.), 4.)) * 1.05 + vec3(.20, .105, .03);
    c *= .55 + .45 * smoothstep(.91, .97, y); O = vec4(c, 1.);
  } else {
    if (ts < tg) { add(acc, shadeHoney(ro + rd * ts, rd)); }
    if (tg < 90. && acc.a < .98) {
      vec3 p = ro + rd * tg, n = nGlass(p); float c0 = max(-dot(n, rd), 0.), f = fres(c0, .05), edge = pow(1. - c0, 2.2);
      spec = env(reflect(rd, n)) * f;
      // the thick glass carries the honey's gold round its edge, which is the logo's outline
      vec3 g = refract(rd, n, 1. / 1.5); add(acc, vec4(env(g) * vec3(1., .62, .22) * .60 * (.25 + 1.9 * edge) + vec3(.10, .042, .008), clamp(edge * .80 + .02, 0., .82)));
      // over a bright picture the rim is deeper, so the jar keeps its outline
      if (uRim > 0.) { float k = pow(1. - c0, 1.5) * uRim; acc.rgb = mix(acc.rgb, vec3(.30, .115, .022) * (.55 + .9 * env(g).r * .35), k * .78); acc.a = max(acc.a, k * .86); }
      vec3 r2 = refract(rd, n, 1. / 1.09); if (dot(r2, r2) < .1) r2 = rd;
      float th = .02, hit = -1., out_ = 99.; for (int i = 0; i < 84; i++) { vec3 q = p + r2 * th; float d = honey(q); if (d < .0016) { hit = th; break; } th += max(d * .9, .009); if (th > 2.2) break; if (abs(q.z) > .6 || abs(q.x) > .95) break; }
      if (hit > 0.) add(acc, shadeHoney(p + r2 * hit, r2));
      else { // the far side of the empty glass
        float u = .3; for (int i = 0; i < 26; i++) { float d = -body(p + r2 * u); if (d < .003) break; u += max(d, .01); }
        vec3 q = p + r2 * u, m = nGlass(q); float fb = pow(1. - abs(dot(m, r2)), 2.); add(acc, vec4(env(reflect(r2, -m)) * vec3(1., .84, .6) * .55 + .05, clamp(fb * .55, 0., .6)));
      }
    }
    if (tg > 90. && acc.a < .01) { float k = smoothstep(1.1, .1, nearest * uS); acc = vec4(vec3(.62, .33, .10) * k * .7, k * .7); }     // soft outline, no stair-steps
    O = vec4(acc.rgb + spec, max(acc.a, min(1., dot(spec, vec3(.4)))));
  }
  float a = clamp(O.a, 0., 1.); vec3 c = O.rgb / max(a, .001);
  c = c * (1. + c * .10) / (1. + c * .62); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  if (uMono > .5) { float l = dot(c, vec3(.3, .59, .11)); c = vec3(smoothstep(.05, .95, l)); }
  O = vec4(c * a, a);
}`;
const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, ease = (x) => 1 - Math.pow(1 - clamp(x), 3);

/* ── How the honey moves ──
   base: the body of honey, which finds its level; relief: the coils and mound under the stream, which
   sink back in about a third of a second. Real honey does the same, about ten times slower. */
const NX = 48, NZ = 22, WX = 1.76, WZ = 0.98, FULL = 0.27;
function honeySim() {
  const n = NX * NZ, base = new Float32Array(n), relief = new Float32Array(n), next = new Float32Array(n), floor = new Float32Array(n), sum = new Float32Array(n), inside = new Uint8Array(n);
  const dx = WX / NX, dz = WZ / NZ, X = (i) => (i + 0.5) * dx - WX / 2, Z = (k) => (k + 0.5) * dz - WZ / 2;
  let room = 0;
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const j = k * NX + i, x = X(i); floor[j] = -0.95 + Math.abs(x) * 0.577; inside[j] = Math.abs(x) < 0.80 && Math.abs(Z(k)) < 0.40 ? 1 : 0; if (inside[j]) room += FULL - floor[j]; }
  const reset = (full) => { for (let j = 0; j < n; j++) { base[j] = full ? FULL : floor[j] - 0.03; relief[j] = 0; } };
  // add: share of the whole jar poured in this step, at (x, z)
  function step(dt, add, x, z) {
    let w = 0; const g = [];
    if (add > 0) {
      for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const j = k * NX + i, r = (X(i) - x) ** 2 + (Z(k) - z) ** 2; if (inside[j]) { const v = Math.exp(-r / 0.012); w += v; g.push(j, v); } relief[j] += dt * 1.25 * Math.exp(-r / 0.0042); }
      for (let q = 0; q < g.length; q += 2) base[g[q]] += add * room * g[q + 1] / w;
    }
    const N = 14, h = dt / N, ax = 0.34 * h / (dx * dx), az = 0.34 * h / (dz * dz);
    for (let s = 0; s < N; s++) {
      next.set(base);
      for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
        const j = k * NX + i; if (!inside[j]) continue;
        for (const [o, a, ok] of [[1, ax, i < NX - 1], [NX, az, k < NZ - 1]]) {
          const m = j + o; if (!ok || !inside[m]) continue;
          const dif = base[j] - base[m], up = dif > 0 ? j : m, deep = Math.max(0, base[up] - floor[up]), mob = Math.min(1, deep * 5 + 0.02) * a; let q = clamp(dif * Math.min(mob, 0.24), -deep * 0.24, deep * 0.24);
          next[j] -= q; next[m] += q;
        }
      }
      base.set(next);
    }
    // past the glass the surface carries straight on, so it meets the wall cleanly
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const j = k * NX + i; if (!inside[j]) { const a = clamp(i, Math.ceil((WX / 2 - 0.80) / dx), NX - 1 - Math.ceil((WX / 2 - 0.80) / dx)), b = clamp(k, Math.ceil((WZ / 2 - 0.40) / dz), NZ - 1 - Math.ceil((WZ / 2 - 0.40) / dz)); base[j] = base[b * NX + a]; } }
    const keep = Math.exp(-dt / 0.34); for (let j = 0; j < n; j++) relief[j] *= keep;
    // the relief spreads a little as it sinks
    for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const j = k * NX + i; next[j] = relief[j] + 0.05 * (relief[j - 1] + relief[j + 1] + relief[j - NX] + relief[j + NX] - 4 * relief[j]); }
    for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) relief[k * NX + i] = next[k * NX + i];
  }
  function at(x, z) { const i = clamp(Math.round((x + WX / 2) / dx - 0.5), 0, NX - 1), k = clamp(Math.round((z + WZ / 2) / dz - 0.5), 0, NZ - 1), j = k * NX + i; return base[j] + relief[j]; }
  function out() { for (let j = 0; j < n; j++) sum[j] = base[j] + relief[j]; return sum; }
  return { reset, step, at, out };
}

/* seconds: the stream arrives, fills the jar, lets go; the lid drops and turns shut */
const T = { fall: 0.25, land: 0.8, cut: 4.15, full: 4.75, lid: 4.85, shut: 5.75 };

export function createJar({ still = false, mono = false } = {}) {
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no WebGL2');
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const P = gl.createProgram(), vs = make(gl.VERTEX_SHADER, VERT), fs = make(gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(P, vs); gl.attachShader(P, fs); gl.linkProgram(P);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(P) || 'shader');
  gl.useProgram(P); const U = {}; ['uC', 'uS', 'uT', 'uWave', 'uLid', 'uSpin', 'uMono', 'uRim', 'uR', 'uStream', 'uCoil', 'uTilt', 'uH'].forEach((k) => { U[k] = gl.getUniformLocation(P, k); });
  gl.bindVertexArray(gl.createVertexArray()); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.uniform1i(U.uH, 0);

  const sim = honeySim(); const sharp = () => Math.max(1.5, Math.min(2, window.devicePixelRatio || 1)); let ratio = sharp();
  let mode = '', e = 0, t = 0, last = 0, raf = 0, seen = true, whole = null, slow = 0, frames = 0, spare = 0, t0 = 0, rim = 0, leaving = false;
  let yaw = 0, roll = 0, pitch = 0.15, vy = 0, vr = 0, hold = false, dragX = 0, dragY = 0, tiltX = 0, tiltZ = 0, ang = 0, cx = 0, cz = 0, top = 4;

  // where the jar stands on the canvas, in CSS pixels: middle, and pixels to one unit (it is 1.73 wide, 2.3 tall)
  function box() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (mode === 'play') { const s = Math.min(w * 0.36, h * 0.205, 190); return { x: w / 2, y: h * 0.45 + s * 0.12, s, w, h }; }
    return boxIn(w, h);
  }
  function boxIn(w, h) { const s = Math.min(w / 2.12, h / 2.66); return { x: w / 2, y: h / 2 + s * 0.13, s, w, h }; }       // where it stands at rest in a place this size
  function move(dt) {                                                    // one step of the honey and the jar
    t += dt; e += dt;
    if (mode === 'play') {
      const pouring = e > T.land && e < T.full; ang += dt * 10.5; const R = 0.075 * smooth((e - T.land) / 0.5) * (1 - smooth((e - T.cut) / 0.5)); cx = R * Math.cos(ang); cz = R * 0.7 * Math.sin(ang);
      const u0 = clamp((e - T.land) / (T.full - T.land)), u1 = clamp((e - dt - T.land) / (T.full - T.land)), poured = (u) => u - 0.10 * Math.sin(Math.PI * 2 * u) / (Math.PI * 2);
      sim.step(dt, pouring ? poured(u0) - poured(u1) : 0, cx, cz);
      yaw = mix(-0.62, -0.26, ease(e / 5)) + Math.sin(e * 0.7) * 0.03; roll = 0; const knock = e - (T.lid + 0.42); pitch = 0.15 + (knock > 0 ? 0.035 * Math.exp(-knock * 5) * Math.sin(knock * 16) : 0);
      roll = knock > 0 ? 0.05 * Math.exp(-knock * 2.6) * Math.sin(knock * 9) : 0;
    } else {
      sim.step(dt, 0, 0, 0);
      const u = t - t0, wantY = -0.26 + Math.sin(u * 0.42) * 0.17 + dragX * 0.9, wantR = Math.sin(u * 0.55) * 0.05 - dragX * 0.34;
      vy += ((wantY - yaw) * 22 - vy * 6.5) * dt; vr += ((wantR - roll) * 20 - vr * 5) * dt; yaw += vy * dt; roll += vr * dt; pitch += (0.15 + dragY * 0.22 - pitch) * (1 - Math.exp(-dt * 5));
      if (!hold) { const k = Math.exp(-dt * 3.2); dragX *= k; dragY *= k; }
    }
    // tip the jar and the honey goes with it, then takes its time coming level
    const lag = 1 - Math.exp(-dt / 0.62); tiltX += (-Math.tan(roll) * 1.0 - tiltX) * lag; tiltZ += ((pitch - 0.15) * 0.8 - tiltZ) * lag;
  }
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const b = box(), W = canvas.width, H = canvas.height, k = W / w;
    top = b.y / b.s + 0.6; const bob = mode === 'rest' && !still ? Math.sin((t - t0) * 0.8) * 0.022 : 0;
    gl.viewport(0, 0, W, H); gl.uniform2f(U.uC, b.x * k, H - (b.y - bob * b.s) * k); gl.uniform1f(U.uS, b.s * k); gl.uniform1f(U.uT, t); gl.uniform1f(U.uMono, mono ? 1 : 0); rim += ((mode === 'rest' || leaving ? 1 : 0) - rim) * (still ? 1 : 0.09); gl.uniform1f(U.uRim, rim);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(-roll), sr = Math.sin(-roll);
    // canvas space → jar space: undo roll, then pitch, then yaw (column by column)
    const A = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], B = [[1, 0, 0], [0, cp, sp], [0, -sp, cp]], C = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]], M = (p, q) => p.map((r) => [0, 1, 2].map((j) => r[0] * q[0][j] + r[1] * q[1][j] + r[2] * q[2][j])), R = M(A, M(B, C));
    gl.uniformMatrix3fv(U.uR, false, [R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]);
    let bot = 1, tp = 0, lidY = 0, spin = 0, wave = 0.05, surf = sim.at(cx, cz);
    if (mode === 'play') {
      const f = clamp((e - T.fall) / (T.land - T.fall)), c = clamp((e - T.cut) / 0.62); bot = e < T.land ? mix(top + 0.4, -0.9, f * f) : surf - 0.05; tp = e < T.cut ? top + 1 : mix(top + 1, surf - 0.12, c * c); if (e < T.fall || c >= 1) { bot = 1; tp = 0; }
      const l = clamp((e - T.lid) / 0.42); lidY = e < T.lid ? 9 : e < T.lid + 0.42 ? mix(top - 0.4, 0.075, l * l) : 0.075 * (1 - ease((e - T.lid - 0.42) / 0.42)); spin = (1 - ease((e - T.lid - 0.3) / 0.6)) * 2.4;
      wave = 0.05 * smooth((e - T.cut) / 1.5);
    }
    gl.uniform4f(U.uStream, bot, tp, 0.066, mode === 'play' && e < T.land + 0.1 ? 0.03 : 0.012); gl.uniform4f(U.uCoil, Math.hypot(cx, cz / 0.7), ang, surf, 0);
    gl.uniform1f(U.uLid, lidY); gl.uniform1f(U.uSpin, spin); gl.uniform1f(U.uWave, wave); gl.uniform2f(U.uTilt, tiltX, tiltZ);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NX, NZ, 0, gl.RED, gl.FLOAT, sim.out());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (mode === 'play' && e >= T.shut && whole) { const f = whole; whole = null; f(); }
  }
  function fit() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const W = Math.round(w * ratio), H = Math.round(h * ratio); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } }
  function advance(s) { spare += s; while (spare > 1 / 120) { const d = Math.min(spare, 1 / 60); move(d); spare -= d; } }
  function tick(ms) {
    raf = requestAnimationFrame(tick); const dt = (ms - last) / 1000; if (mode === 'rest' && dt < 0.03 && !hold && Math.abs(dragX) < 0.02) return;     // at rest, 30 pictures a second are plenty
    last = ms; advance(Math.min(dt, 0.1));
    // a slow device gets a softer picture before it gets a stuttering one
    if (++frames > 6) { slow = mix(slow, dt, 0.15); if (slow > 0.036 && ratio > 0.8 && mode === 'play') { ratio = Math.max(0.8, ratio * 0.75); fit(); slow = 0; frames = 0; } }
    draw();
  }
  function run() { cancelAnimationFrame(raf); raf = 0; if (!mode || !seen || document.hidden || !canvas.clientWidth) return; if (still) { draw(); return; } last = performance.now(); raf = requestAnimationFrame(tick); }
  function put(el, m) { mode = m; el.appendChild(canvas); seen = true; fit(); }
  function settle() { e = 99; cx = cz = 0; yaw = -0.26; roll = 0; pitch = 0.15; tiltX = tiltZ = 0; sim.reset(true); }
  new ResizeObserver(() => { fit(); if (mode) { draw(); if (!raf) run(); } }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  new IntersectionObserver((en) => { seen = en[en.length - 1].isIntersecting; run(); }).observe(canvas);
  return {
    canvas, box, boxIn,
    leave() { leaving = true; },                                               // on its way to Home
    play(el, onWhole) { put(el, 'play'); rim = 0; leaving = false; whole = onWhole || null; spare = 0; ang = 0; tiltX = tiltZ = 0; if (still) settle(); else { e = 0; sim.reset(false); } draw(); run(); },
    rest(el) { const from = mode === 'play' && e > T.shut; whole = null; if (!from) { settle(); rim = 1; } vy = vr = 0; t0 = t; if (ratio >= 1) ratio = sharp(); put(el, 'rest'); draw(); run(); },
    push(x, y) { hold = true; dragX = clamp(x, -1.3, 1.3); dragY = clamp(y, -1, 1); }, letGo() { hold = false; }, nudge() { vr += 3.2; vy += 2; },
    mono(on) { mono = on; if (mode) draw(); }, filled: () => clamp((e - T.land) / (T.full - T.land)),
    at(s, m = 'play') { cancelAnimationFrame(raf); raf = 0; mode = m; e = 0; t = 0; spare = 0; ang = 0; tiltX = tiltZ = roll = 0; if (m === 'play') sim.reset(false); else settle(); for (let i = 0; i < Math.round(s * 60); i++) move(1 / 60); fit(); draw(); },   // for looking at one moment
    stats: () => ({ ratio, slow })
  };
}
