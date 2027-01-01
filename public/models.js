// All models are built in code. Shapes stay irregular on purpose: real food is never smooth.
import * as T from './lib/three.min.js';
import { real, NOISE, pot as U } from './surface.js';

export function rng(seed) { let a = seed * 2654435761 >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- noise for shaping ----------
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (v) => v * v * (3 - 2 * v), u = f(x - X), v = f(y - Y), w = f(z - Z), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(X, Y, Z), hash(X + 1, Y, Z), u), l(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v), l(l(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), l(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w);
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
const clamp = (v) => Math.min(1, Math.max(0, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Join parts. A part's colour is a hex, or a function (x, y, z) => hex-mix done per vertex.
function join(parts) {
  const pos = [], nor = [], col = [], c = new T.Color();
  for (const [g0, color, m] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0, local = g.attributes.position.array.slice(); if (m) g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]);
      if (typeof color === 'function') color(c, local[i], local[i + 1], local[i + 2]); else c.set(color);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
const C = (h) => new T.Color(h);
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
const ball = (r, w = 20, h = 14) => new T.SphereGeometry(r, w, h);
function warp(g, fn) { const p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }
const rough = (g, amt, f, s) => warp(g, (v) => v.multiplyScalar(1 + amt * (fbm(v.x * f + s, v.y * f + s * 2, v.z * f + 9) - 0.5) * 2));
// Hand-cut piece: a squared-off ball, then uneven. Low pow = sharper knife edges.
const cut = (sx, sy, sz, pow, amt, s, f = 2.6) => { const q = (v) => Math.sign(v) * Math.pow(Math.abs(v), pow); return rough(warp(ball(1, 26, 20), (v) => v.set(q(v.x) * sx, q(v.y) * sy, q(v.z) * sz)), amt, f, s); };
const lathe = (pts, seg = 20) => new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), seg);
const curve = (pts) => new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)));
// Tube whose thickness follows w(k), k = 0..1; flat squashes it into a strip.
function tube(pts, w, seg = 24, sides = 10, flat = 1) {
  const c = curve(pts), g = new T.TubeGeometry(c, seg, 1, sides, false), p = g.attributes.position, o = new T.Vector3();
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, o); const r = Math.max(0.002, w(i / seg)); for (let j = 0; j <= sides; j++) { const a = i * (sides + 1) + j; p.setXYZ(a, o.x + (p.getX(a) - o.x) * r, o.y + (p.getY(a) - o.y) * r * flat, o.z + (p.getZ(a) - o.z) * r); } }
  g.computeVertexNormals(); return g;
}
function leaf(len, wid, bend = 0.15, s = 0) {
  const g = new T.PlaneGeometry(wid, len, 6, 12); g.translate(0, len / 2, 0);
  return warp(g, (p) => { const v = p.y / len, x = p.x * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.03)), 0.7); p.set(x, p.y, Math.abs(x) * 0.4 + Math.sin(v * 2.6 + s) * bend * len + Math.sin(v * 17 + s) * 0.012 * len * Math.sign(x)); });
}
const leafCol = (a, b) => { const A = C(a), B = C(b), R = C('#a9b56a'); return (c, x, y) => c.copy(A).lerp(B, fbm(x * 9, y * 7, 3)).lerp(R, Math.abs(x) < 0.008 ? 0.45 : 0); };

const pepper = (skin, stem, s) => join([
  [tube([[-0.5, 0, 0], [-0.2, 0.05, 0.05 + s * 0.02], [0.2, 0.02, 0.1], [0.56, -0.05, 0.02 - s * 0.05]], (k) => 0.078 * Math.pow(1 - k, 0.55) * step(0, 0.08, k) * (1 + 0.08 * Math.sin(k * 23 + s))), (c, x, y, z) => c.copy(C(skin)).multiplyScalar(0.75 + fbm(x * 5, y * 5, z * 5 + s) * 0.5)],
  [tube([[-0.47, 0, 0], [-0.58, 0.03, 0], [-0.7, 0.1, 0]], (k) => 0.022 - 0.006 * k, 8, 7), stem]]);

const VARIANTS = 3;
const SHAPES = {
  // Bone-in curry cut: pale pink flesh, cream skin and fat on one side, a cut bone end.
  drumstick: (s) => {
    const F = C('#c9705f'), D = C('#9c453d'), K = C('#dfae86'), W = C('#ecd0b4');
    const col = (c, x, y, z) => { const n = fbm(x * 5 + s, y * 5, z * 5), m = fbm(x * 11, y * 3 + s, z * 11); c.copy(F).lerp(D, step(0.45, 0.75, n) * 0.75).lerp(W, step(0.56, 0.68, m) * 0.5).lerp(K, step(0.03, 0.2, (s === 1 ? z : y) + (n - 0.5) * 0.35) * 0.8); };
    const body = s === 1
      ? rough(lathe([[0, -0.5], [0.15, -0.48], [0.27, -0.36], [0.31, -0.2], [0.27, 0], [0.18, 0.17], [0.11, 0.3], [0.1, 0.36], [0, 0.37]], 30), 0.2, 3.4, 5)
      : cut(0.47, 0.21, 0.31, 0.62, 0.5, s * 7 + 2, 3.1);
    const lie = M(0, 0, 0, 1.5, 0, 0);
    return join([[body, col, s === 1 ? lie : null], s === 1 ? [cut(0.07, 0.1, 0.07, 0.8, 0.3, 2), '#e2cda8', lie.clone().multiply(M(0, 0.42, 0))] : [cut(0.085, 0.1, 0.085, 0.75, 0.25, s), (c, x, y, z) => c.copy(C('#efe0c6')).lerp(C('#9c4a3e'), step(0.055, 0.02, Math.hypot(x, z)) * 0.8), M(0.4, 0.02, 0.05, 0, 0, 1.4)]]);
  },
  meat: (s) => join([[cut(0.48, 0.38, 0.42, 0.55, 0.34, s * 5 + 1), (c, x, y, z) => { const m = fbm(x * 2 + s, y * 9, z * 3); c.copy(C('#8d3730')).lerp(C('#5f1f1c'), fbm(x * 5, y * 5, z * 5)).lerp(C('#e8cdb4'), step(0.6, 0.72, m) * 0.85); }]]),
  fish: (s) => join([[cut(0.52, 0.17, 0.36, 0.75, 0.16, s + 2), (c, x, y, z) => { const r = Math.hypot(x / 0.52, z / 0.36); c.copy(C('#e9cdbd')).lerp(C('#c98f7d'), step(0.4, 0.7, fbm(x * 3, y, z * 14 + s)) * 0.6).lerp(C('#6d7b80'), step(0.86, 0.97, r)); }], [ball(0.045), '#efe3cf', M(0.06, 0.16, 0, 0, 0, 0, 1, 0.5, 1)]]),
  prawn: (s) => {
    const n = 40, pts = Array.from({ length: 9 }, (_, i) => { const a = -0.5 + i * 0.55; return [Math.cos(a) * (0.34 - i * 0.008), Math.sin(a) * (0.34 - i * 0.008), Math.sin(i + s) * 0.015]; }), e = pts.at(-1);
    return join([[tube(pts, (k) => (0.155 - k * 0.085) * step(-0.03, 0.12, k) * (1 + 0.07 * Math.abs(Math.sin(k * 19))), n, 14), (c, x, y, z) => { const a = (Math.atan2(y, x) + 7) * 6; c.copy(C('#e8b296')).lerp(C('#d9683f'), step(0.2, 1, Math.sin(a)) * 0.75).lerp(C('#f3d8c6'), step(0.3, 0.24, Math.hypot(x, y)) * 0.6); }],
      ...[-0.4, 0, 0.4].map((r) => [leaf(0.24, 0.11, 0.05), '#c24d2a', M(e[0], e[1], e[2], r * 1.4, 0, 2.6 + r * 0.6)])]);
  },
  egg: () => join([[warp(ball(0.5, 40, 30), (v) => { const k = 0.78 - v.y * 0.15; v.x *= k; v.z *= k; }), '#f3ece0']]),
  cube: (s) => join([[cut(0.46, 0.4, 0.46, 0.22, 0.1, s + 3), '#f1e9d6']]),
  potato: (s) => join([[cut(0.48, 0.38 + s * 0.03, 0.42, 0.26, 0.13, s * 3 + 4), (c, x, y, z) => c.copy(C('#e8b340')).lerp(C('#f2d684'), fbm(x * 4, y * 4, z * 4 + s))]]),
  pumpkin: (s) => join([[cut(0.5, 0.34, 0.4, 0.32, 0.16, s * 3 + 4), (c, x, y, z) => c.copy(C('#d97a1c')).lerp(C('#eda43f'), fbm(x * 6, y * 3, z * 6)).lerp(C('#4a5a2e'), step(-0.24, -0.29, y))]]),
  carrot: (s) => join([[rough(new T.CylinderGeometry(0.48, 0.46, 0.2, 30, 3), 0.07, 3, s), (c, x, y, z) => { const r = Math.hypot(x, z); c.copy(C('#d8641a')).lerp(C('#ec9440'), step(0.24, 0.2, r) * 0.7).lerp(C('#a9430e'), step(0.44, 0.48, r) * 0.5); }]]),
  bean: (s) => join([[tube([[-0.5, 0, 0], [-0.1, 0.03 * s, 0.04], [0.5, 0, -0.02]], (k) => 0.078 * (1 + 0.1 * Math.sin(k * 26)) * step(-0.05, 0.05, k), 26, 10, 0.75), (c, x) => c.copy(C('#4c7a2c')).lerp(C('#7a9d4c'), fbm(x * 8, s, 1) * 0.8)]]),
  brinjal: (s) => join([[rough(new T.CylinderGeometry(0.48, 0.47, 0.24, 34, 3), 0.1, 2.5, s), (c, x, y, z) => { const r = Math.hypot(x, z); c.copy(C('#ddd0a4')).lerp(C('#a98f55'), step(0.52, 0.7, fbm(x * 9 + s, y, z * 9)) * step(0.4, 0.25, r) * 0.7).lerp(C('#2a1030'), step(0.44, 0.465, r)); }]]),
  // Thin curved slices rather than rings
  onion: (s) => join(Array.from({ length: 3 }, (_, i) => { const R = 0.47 - i * 0.1, a0 = i * 1.7 + s, sp = 1.9 + ((i + s) % 3) * 0.35, pts = Array.from({ length: 7 }, (_, j) => { const a = a0 + j / 6 * sp; return [Math.cos(a) * R, Math.sin(j * 0.9 + s) * 0.05 + i * 0.05, Math.sin(a) * R]; });
    return [tube(pts, (k) => 0.055 * Math.pow(Math.sin(Math.PI * Math.min(1, k * 0.96 + 0.02)), 0.5), 24, 8, 1.35), (c, x, y, z) => { const r = Math.hypot(x, z) - R; c.copy(C('#e6d3d2')).lerp(C('#8c3157'), step(0.012, 0.05, r) * 0.9).lerp(C('#c99ab0'), fbm(x * 8, y * 20, z * 8) * 0.5); }]; })),
  tomato: (s) => {
    const face = (ry) => [rough(new T.CircleGeometry(0.49, 34, -1.5708, 3.1416), 0.03, 4, s), (c, x, y) => { const r = Math.hypot(x, y), n = fbm(x * 7, y * 7, s); c.copy(C('#b8281a')).lerp(C('#d9614a'), step(0.36, 0.4, r)).lerp(C('#c98a3a'), step(0.5, 0.62, n) * step(0.36, 0.3, r) * 0.8).lerp(C('#e08a78'), step(0.1, 0.04, r)); }, M(0, 0, 0, 0, ry, 0)];
    return join([[rough(new T.SphereGeometry(0.5, 20, 20, 0, 1.35), 0.05, 2, s), (c, x, y, z) => c.copy(C('#a81a10')).lerp(C('#c8391f'), fbm(x * 3, y * 3, z * 3))], face(Math.PI), face(Math.PI - 1.35)]);
  },
  garlic: (s) => join([[rough(warp(lathe([[0, -0.42], [0.2, -0.38], [0.3, -0.15], [0.23, 0.15], [0.09, 0.38], [0, 0.46]], 22), (v) => { v.z *= 0.72; v.x += v.y * v.y * 0.35; }), 0.12, 3, s), (c, x, y, z) => c.copy(C('#e9dcbc')).lerp(C('#cdb98c'), step(-0.3, -0.42, y)).lerp(C('#f5eedb'), fbm(x * 14, y * 2, z * 14) * 0.5)]]),
  ginger: (s) => join([[cut(0.5, 0.1, 0.34, 0.7, 0.35, s + 3, 3), (c, x, y, z) => c.copy(C('#d9bd74')).lerp(C('#8c6a3a'), step(0.4, 0.47, Math.hypot(x, z * 1.4)) * 0.9)]]),
  greenchilli: (s) => pepper('#3f7a22', '#6e8a42', s),
  redchilli: (s) => pepper('#7a130c', '#8a7040', s),
  sprig: (s) => {
    const parts = [[tube([[-0.5, 0, 0], [0, 0.05, 0.02 * s], [0.45, 0, 0]], (k) => 0.013 * (1 - k * 0.5), 12, 6), '#6b7a3a']];
    for (let i = 0; i < 11; i++) { const d = i % 2 ? 1 : -1, x = -0.4 + i * 0.077; parts.push([leaf(0.25 + 0.06 * Math.sin(i * 1.7 + s), 0.105, 0.06, i + s), leafCol('#234d1c', '#41702c'), M(x, 0.02, 0, 1.38 * d, 0, 0).multiply(M(0, 0, 0, 0, 0.2 * Math.sin(i * 3 + s), -0.62))]); }
    parts.push([leaf(0.26, 0.11, 0.06, s), leafCol('#234d1c', '#41702c'), M(0.42, 0, 0, 0, 0, -1.5)]); return join(parts);
  },
  pandan: (s) => join([[leaf(1, 0.1, 0.1, s), leafCol('#2d5a25', '#4f7f38'), M(-0.5, 0, 0, 0, 0, -1.57).multiply(M(0, 0, 0, 0, 1.3, 0))]]),
  herb: (s) => join([-1, -0.35, 0.35, 1].map((a, i) => [leaf(0.5 + 0.1 * (i % 2), 0.36, 0.14, i + s), leafCol('#2f6426', '#568a3a'), M(0, 0, 0, 1.4, 0, 0).multiply(M(0, 0, 0, 0, 0, a))])),
  cinnamon: () => join([[rough(new T.CylinderGeometry(0.1, 0.095, 1, 22, 12, true, 0, 5), 0.06, 8, 1), (c, x, y, z) => c.copy(C('#7a4524')).lerp(C('#4c2611'), fbm(x * 12, y * 2, z * 12)), M(0, 0, 0, 0, 0, 1.57)], [rough(new T.CylinderGeometry(0.058, 0.06, 1, 16, 12, true, 1, 5), 0.06, 8, 2), '#57301a', M(0, 0, 0, 0, 0, 1.57)]]),
  cardamom: (s) => join([[warp(ball(0.5, 18, 12), (v) => { v.y *= 0.46; v.z *= 0.46; const a = Math.atan2(v.z, v.y); v.y *= 1 + 0.07 * Math.sin(a * 9); v.z *= 1 + 0.07 * Math.sin(a * 9); }), (c, x, y, z) => c.copy(C('#8a9450')).lerp(C('#b7b67c'), fbm(x * 3, y * 9, z * 9 + s))]]),
  cashew: (s) => join([[tube(Array.from({ length: 6 }, (_, i) => { const a = 0.1 + i * 0.52; return [Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0]; }), (k) => 0.15 * Math.pow(Math.sin(Math.PI * Math.min(0.985, k * 0.96 + 0.025)), 0.4), 22, 12), (c, x, y, z) => c.copy(C('#e2c792')).lerp(C('#c79c5a'), fbm(x * 5, y * 5, z * 5 + s) * 0.8)]]),
  // Unpeeled green mango wedge: speckled skin outside, pale flesh on the cut faces
  mango: (s) => {
    const arc = 1.25 + s * 0.2, long = (v) => { v.y *= 1.22; v.x *= 1 - v.y * 0.12; };
    const flesh = (c, x, y, z) => { const r = Math.hypot(x, y / 1.22); c.copy(C('#dfd9a2')).lerp(C('#cdb455'), step(0.45, 0.75, fbm(x * 5, y * 3, s + 1)) * 0.6).lerp(C('#8fa04a'), step(0.44, 0.48, r)); };
    const face = (ry) => [warp(rough(new T.CircleGeometry(0.495, 30, -1.5708, 3.1416), 0.02, 4, s), long), flesh, M(0, 0, 0, 0, ry, 0)];
    return join([[warp(rough(new T.SphereGeometry(0.5, 22, 24, 0, arc), 0.05, 2, s), long), (c, x, y, z) => c.copy(C('#55802a')).lerp(C('#7f9a3c'), fbm(x * 3, y * 3, z * 3 + s) * 0.7).lerp(C('#1f2c0e'), step(0.62, 0.72, fbm(x * 16, y * 16, z * 16 + s)) * 0.85)], face(Math.PI), face(Math.PI - arc)]);
  },
  brinjalstick: (s) => join([[warp(cut(0.56, 0.085, 0.1, 0.34, 0.2, s * 4 + 2), (v) => { v.y += Math.sin(v.x * 2.4 + s) * 0.05; }), (c, x, y, z) => { c.copy(C('#e9e2c4')).lerp(C('#cfc08a'), step(0.5, 0.7, fbm(x * 3, y * 14, z * 14 + s)) * 0.6); const k = step(0.045, 0.065, z); c.lerp(C('#6d2a63'), k).lerp(C('#d9c6d6'), k * step(0.5, 0.62, fbm(x * 1.5, y * 26, s)) * 0.8); }]]),
  friedbrinjal: (s) => join([[warp(cut(0.54, 0.06, 0.08, 0.5, 0.5, s * 4 + 2, 3.2), (v) => { v.y += Math.sin(v.x * 4 + s * 2) * 0.1; v.z += Math.cos(v.x * 3 + s) * 0.05; }), (c, x, y, z) => c.copy(C('#5d3016')).lerp(C('#a86a2b'), step(0.5, 0.72, fbm(x * 5, y * 9, z * 9 + s))).lerp(C('#331a0c'), step(0.02, 0.05, z) * 0.8)]]),
  // Torn oyster mushroom: a ruffled cap, pale gills, short stem
  mushroom: (s) => join([[warp(cut(0.46, 0.09, 0.36, 0.85, 0.3, s + 6, 2.4), (v) => { v.y += Math.sin(v.x * 7 + s) * 0.04 - (v.x * v.x + v.z * v.z) * 0.35; }), (c, x, y, z) => c.copy(C('#cbb798')).lerp(C('#8d7355'), fbm(x * 3 + s, 2, z * 3) * 0.9).lerp(C('#efe5d0'), step(0.02, -0.06, y + (x * x + z * z) * 0.35) * 0.8)], [tube([[0.1, -0.03, 0], [0.32, -0.1, 0.03], [0.55, -0.14, 0.02 * s]], (k) => 0.12 - 0.05 * k, 14, 10), '#ebdfc8']]),
  okra: (s) => join([[warp(new T.CylinderGeometry(0.46, 0.44, 0.42 + s * 0.12, 40, 4), (v) => { const a = Math.atan2(v.z, v.x), k = 1 + 0.09 * Math.cos(a * 5); v.x *= k; v.z *= k; }), (c, x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); c.copy(C('#c9d59a')).lerp(C('#f0ead0'), step(0.07, 0.03, Math.hypot(r - 0.24, Math.sin(a * 2.5) * 0.12)) * 0.9).lerp(C('#4d7a2b'), step(0.37, 0.43, r)); }]]),
  jackfruit: (s) => join([[cut(0.5, 0.24, 0.36, 0.5, 0.3, s * 4 + 3, 3.4), (c, x, y, z) => c.copy(C('#e6cf92')).lerp(C('#c39a52'), step(0.45, 0.7, fbm(x * 2, y * 12, z * 12 + s)) * 0.8).lerp(C('#f2e6c2'), fbm(x * 7, y * 7, z * 7) * 0.5)]]),
  jackseed: (s) => join([[cut(0.5, 0.3, 0.32, 0.95, 0.1, s), (c, x, y, z) => c.copy(C('#d9c3a0')).lerp(C('#8f6338'), step(0.42, 0.6, fbm(x * 3, y * 3, z * 3 + s)) * 0.9)]]),
  beetroot: (s) => join([[cut(0.48, 0.32, 0.42, 0.28, 0.13, s * 3 + 8), (c, x, y, z) => c.copy(C('#5c0c2b')).lerp(C('#8e1f48'), step(0.4, 0.7, fbm(x * 2, y * 2, Math.hypot(x, z) * 14)) * 0.7)]]),
  bittergourd: (s) => join([[warp(new T.TorusGeometry(0.34, 0.12, 12, 90).rotateX(1.5708), (v) => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), k = 1 + step(0.32, 0.46, r) * 0.07 * Math.sin(a * 11 + s) * (0.6 + 0.4 * Math.sin(a * 3 + s)) + 0.04 * Math.sin(a * 2 + s); v.x *= k; v.z *= k; v.y *= 0.75; }), (c, x, y, z) => c.copy(C('#d6dba4')).lerp(C('#4f7d30'), step(0.36, 0.44, Math.hypot(x, z))).lerp(C('#8a6a34'), fbm(x * 7, y * 7, z * 7 + s) * 0.35)]]),
  capsicum: (s) => join([[tube(Array.from({ length: 6 }, (_, i) => { const a = i * 0.42 + s * 0.3; return [Math.cos(a) * 0.46, Math.sin(i + s) * 0.03, Math.sin(a) * 0.46]; }), (k) => 0.1 * Math.pow(Math.sin(Math.PI * Math.min(0.98, k * 0.94 + 0.03)), 0.35), 26, 12, 0.42), (c, x, y, z) => c.copy(C('#9fb53a')).lerp(C('#d8d47a'), step(0.46, 0.4, Math.hypot(x, z)) * 0.8)]]),
  leek: (s) => join([0, 1].map((i) => [warp(new T.TorusGeometry(0.42 - i * 0.16, 0.045, 7, 44).rotateX(1.5708), (v) => { v.y *= 2.4; v.x *= 1 + 0.12 * Math.sin(s * 2 + i); }), s === 1 ? '#e4ebc4' : i ? '#c9da98' : '#7ba04a'])),
  driedfish: (s) => join([[cut(0.52, 0.13, 0.28, 0.6, 0.45, s * 3 + 1, 3.6), (c, x, y, z) => c.copy(C('#a9794a')).lerp(C('#5d3a20'), step(0.4, 0.65, fbm(x * 3, y * 6, z * 12 + s))).lerp(C('#d9bf95'), step(0.66, 0.78, fbm(x * 12, y * 12, z * 12)) * 0.6)]]),
  goraka: (s) => join([[cut(0.46, 0.17, 0.3, 0.9, 0.8, s * 3 + 2, 4), (c, x, y, z) => c.copy(C('#1c0f0b')).lerp(C('#4a2417'), fbm(x * 6, y * 6, z * 6))]]),
  rawegg: (s) => join([[warp(ball(0.5, 48, 20), (v) => { const a = Math.atan2(v.z, v.x), k = 1 + 0.12 * Math.sin(a * 3 + s) + 0.06 * Math.sin(a * 7); v.x *= k; v.z *= k; v.y *= 0.1; }), '#f6f1e6'], [warp(ball(0.19, 32, 20), (v) => { v.y *= 0.62; }), '#f09a12', M(0.05, 0.06, 0.02)]]),
  roti: (s) => join([[warp(cut(0.52, 0.045, 0.17, 0.35, 0.16, s * 5 + 2), (v) => { v.y += Math.sin(v.x * 4 + s) * 0.06; }), (c, x, y, z) => c.copy(C('#ead9b4')).lerp(C('#8a5426'), step(0.56, 0.7, fbm(x * 6 + s, 1, z * 8)) * 0.85)]]),
  dough: (s) => join([[cut(0.5, 0.27, 0.48, 0.92, 0.1, s + 4), (c, x, y, z) => c.copy(C('#eadfc6')).lerp(C('#f7f1e2'), fbm(x * 4, y * 4, z * 4 + s)).lerp(C('#6b8a3f'), step(0.74, 0.8, fbm(x * 15, y * 15, z * 15)) * 0.7)]]),
  crumb: () => join([[rough(ball(0.5, 8, 6), 0.5, 3, 1), '#f4ecdc']]),
  chickpea: () => join([[rough(ball(0.5, 12, 9), 0.2, 2.4, 3), (c, x, y, z) => c.copy(C('#d8b272')).lerp(C('#b98a48'), fbm(x * 4, y * 4, z * 4))]]),
  mustard: () => join([[ball(0.5, 9, 7), '#221815']]),
  cumin: () => join([[ball(0.5, 9, 6), '#7c5a2c', M(0, 0, 0, 0, 0, 0, 1, 0.3, 0.3)]]),
  lentil: () => join([[ball(0.5, 12, 7), '#d9702a', M(0, 0, 0, 0, 0, 0, 1, 0.42, 1)]]),
  rice: () => join([[ball(0.5, 9, 6), '#eee6d2', M(0, 0, 0, 0, 0, 0, 1, 0.27, 0.27)]]),
  shred: () => join([[new T.CapsuleGeometry(0.06, 0.8, 2, 5), '#f3eee2', M(0, 0, 0, 0, 0, 1.57)]]),
};
const cache = {};
// Small grains need one shape; bigger pieces come in three so no two look alike.
export const shapes = (name, grain) => cache[name] ||= Array.from({ length: grain ? 1 : VARIANTS }, (_, i) => SHAPES[name](i));

const WET = ['drumstick', 'meat', 'fish', 'prawn', 'tomato', 'beetroot', 'jackfruit', 'rawegg', 'capsicum'];
export function foodMaterial(shape, grain) {
  const wet = WET.includes(shape), m = new T.MeshPhysicalMaterial({ vertexColors: true, side: T.DoubleSide, roughness: wet ? 0.42 : 0.6, clearcoat: wet ? 0.55 : shape === 'egg' ? 0.2 : 0.15, clearcoatRoughness: 0.28, envMapIntensity: 0.9 });
  const leafy = ['sprig', 'pandan', 'herb'].includes(shape);
  return real(m, { scale: grain ? 2 : leafy ? 9 : 5, tint: grain ? 0.45 : shape === 'egg' ? 0.05 : 0.22, bump: grain ? 0 : shape === 'egg' ? 0.002 : leafy ? 0.004 : 0.014, shine: 0.22, food: true });
}

// ---------- pot ----------
const smooth = (pts, n) => new T.SplineCurve(pts.map((p) => new T.Vector2(p[0], p[1]))).getPoints(n);
const OUT = [[0, 0], [0.85, 0.02], [1.34, 0.22], [1.68, 0.62], [1.78, 1.0], [1.75, 1.22], [1.77, 1.33], [1.88, 1.43], [1.95, 1.5], [1.93, 1.56], [1.85, 1.57]];
const IN = [[1.85, 1.57], [1.76, 1.5], [1.67, 1.34], [1.67, 1.0], [1.56, 0.64], [1.25, 0.29], [0.85, 0.15], [0, 0.12]];
export function innerR(y) {
  for (let i = 0; i < IN.length - 1; i++) { const [r1, y1] = IN[i], [r2, y2] = IN[i + 1]; if (y <= y1 && y >= y2) return r2 + (r1 - r2) * (y - y2) / (y1 - y2 || 1); }
  return y > 1.4 ? 1.72 : 0.85;
}
// Height of the pan floor at a given distance from the middle.
export function floorY(r) {
  for (let i = 0; i < IN.length - 1; i++) { const [r1, y1] = IN[i], [r2, y2] = IN[i + 1]; if (r <= r1 && r >= r2 && r1 > r2) return y2 + (y1 - y2) * (r - r2) / (r1 - r2); }
  return 0.13;
}
export function pot() {
  const g = new T.Group();
  // Hand-thrown clay: faint turning lines outside, black where the fire has licked it, dark glaze inside
  const clay = clayMat("float soot=smoothstep(1.3,.2,vPot.y+(n1-.5)*1.5);diffuseColor.rgb*=mix(vec3(1.),vec3(.13,.11,.1),soot);");
  const glaze = real(new T.MeshStandardMaterial({ color: '#4f2a1c', roughness: 0.46, envMapIntensity: 0.75, side: T.DoubleSide }), { scale: 2.6, stretch: [1, 3.2, 1], tint: 0.42, bump: 0.004, shine: 0.22, crease: true, extra: 'diffuseColor.rgb*=1.+.14*(vn(vec3(3.,vObj.y*30.,length(vObj.xz)*22.))-.5);if(uLevel>-5.){float ring=smoothstep(.1,.0,abs(vPot.y-uLevel-.05+(n1-.5)*.1));diffuseColor.rgb=mix(diffuseColor.rgb,uGravy*.55,ring*.65);}' });
  const outer = new T.Mesh(warp(new T.LatheGeometry(smooth(OUT, 110), 160), (v) => { const a = Math.atan2(v.z, v.x), k = 1 + 0.006 * Math.sin(a * 2 + 1) + 0.004 * Math.sin(a * 5); v.x *= k; v.z *= k; }), clay), inner = new T.Mesh(new T.LatheGeometry(smooth(IN, 80), 128), glaze);
  outer.castShadow = outer.receiveShadow = inner.receiveShadow = true; g.add(outer, inner); return g;
}
function clayMat(extra = '') { return real(new T.MeshStandardMaterial({ color: '#94502f', roughness: 0.97, envMapIntensity: 0.55, side: T.DoubleSide }), { scale: 2.4, tint: 0.5, bump: 0.012, shine: 0.05, extra: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.19,.12),smoothstep(.45,.72,n1)*.5);diffuseColor.rgb*=.82+.4*n2;diffuseColor.rgb*=1.+.2*(vn(vec3(1.,vObj.y*34.,2.+n1))-.5);' + extra }); }

// Three hearth stones, burning firewood and a few things from the kitchen
export const FLOOR = -0.95;
export function hearth() {
  const g = new T.Group(), add = (geo, m, x, y, z, ry = 0, rz = 0) => { const q = new T.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(0, ry, rz); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
  const stone = real(new T.MeshStandardMaterial({ color: '#8c7d6c', roughness: 0.92 }), { scale: 3.4, tint: 0.5, bump: 0.03, shine: 0.1, extra: 'float hr=length(vPot.xz);diffuseColor.rgb*=mix(.14,1.,smoothstep(1.05,1.75,hr+(n1-.5)*.5));' });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; add(cut(0.36, 0.58, 0.42, 0.55, 0.22, i * 4 + 2, 1.8), stone, Math.cos(a) * 1.5, FLOOR + 0.5, Math.sin(a) * 1.5, -a); }
  const wood = real(new T.MeshStandardMaterial({ color: '#7a5638', roughness: 0.95 }), { scale: 3, stretch: [0.5, 5, 5], tint: 0.7, bump: 0.03, shine: 0.05, extra: 'float hr=length(vPot.xz)+(n1-.5)*.7;diffuseColor.rgb*=mix(.09,1.,smoothstep(1.25,1.95,hr));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34),smoothstep(.62,.75,n2)*smoothstep(1.7,1.2,hr)*.6);float em=smoothstep(.5,.72,n2+.12*sin(uTime*1.3+n1*20.))*smoothstep(1.75,1.0,hr);totalEmissiveRadiance+=vec3(1.,.2,.025)*em*uFire*3.;' });
  [[1.57, 1.5, 0.13], [2.1, 1.35, 0.1], [3.55, 1.45, 0.14], [4.4, 1.3, 0.1], [5.65, 1.5, 0.13], [0.05, 1.25, 0.1]].forEach(([a, r, w], i) => add(rough(new T.CylinderGeometry(w * 0.85, w, 2.1, 18, 24).rotateZ(1.5708), 0.16, 3, i), wood, Math.cos(a) * r, FLOOR + w + 0.05, Math.sin(a) * r, -a + 0.12, 0.05));
  // spices waiting by the fire
  const clay = clayMat(), bowl = lathe([[0, 0], [0.24, 0], [0.4, 0.13], [0.46, 0.27], [0.43, 0.29], [0.36, 0.15], [0.2, 0.06], [0, 0.05]], 56);
  for (const [x, z, c, s] of [[2.5, 1.35, '#c4210f', 1], [2.95, 0.55, '#e59206', 0.8], [-2.65, 1.1, '#b5701d', 0.9]]) { add(bowl, clay, x, FLOOR, z).scale.setScalar(s); const h = add(heap(), powderMaterial(c), x, FLOOR + 0.14 * s, z, x); h.scale.set(0.36 * s, 0.2 * s, 0.36 * s); }
  const lay = (name, v, x, z, s, ry, up) => { const q = add(shapes(name)[v], foodMaterial(name), x, FLOOR + up, z, ry); q.scale.setScalar(s); return q; };
  lay('sprig', 0, 2.35, -1.35, 0.9, 0.5, 0.06); lay('sprig', 1, 2.7, -1.0, 0.8, 2.2, 0.08); lay('redchilli', 0, 3.1, 1.6, 0.6, 0.7, 0.05); lay('redchilli', 1, 2.0, 2.1, 0.6, 2.5, 0.05); lay('garlic', 0, 1.7, 2.3, 0.4, 1, 0.12).rotation.x = 1.4; lay('garlic', 2, -2.1, 1.95, 0.38, 2, 0.12).rotation.x = 1.4; lay('cinnamon', 0, -2.6, 0.35, 0.8, 0.9, 0.08); lay('cardamom', 0, -2.3, 1.7, 0.18, 0.4, 0.05); lay('cardamom', 1, 2.15, 1.85, 0.18, 1.4, 0.05);
  return g;
}

// Packed clay floor with ash around the fire, lit by the flames and dark beyond.
export function worktop(uTone) {
  const m = real(new T.MeshStandardMaterial({ color: '#5d4a3a', roughness: 0.94, metalness: 0 }), { scale: 0.9, tint: 0.45, bump: 0.02, shine: 0.1, extra: `
    float v=fbm(vObj*.7+4.),gr=vn(vObj*21.)*.6+vn(vObj*47.)*.4;diffuseColor.rgb*=.72+v*.6;diffuseColor.rgb*=1.+(gr-.5)*.38;
    float hr=length(vPot.xz)+(n1-.5)*1.5;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.185,.17)*(.6+gr*.8),smoothstep(2.4,1.5,hr)*.75);diffuseColor.rgb*=mix(.35,1.,smoothstep(1.1,2.1,hr));
    totalEmissiveRadiance+=vec3(1.,.2,.03)*smoothstep(.68,.86,n2)*smoothstep(1.5,.8,hr)*uFire*2.5;
    diffuseColor.rgb*=mix(vec3(1.),uTone*5.,.22);float fall=smoothstep(8.5,1.6,length(vPot.xz-vec2(-.5,.6)));diffuseColor.rgb*=.1+.9*fall;` });
  const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.uniforms.uTone = uTone; s.fragmentShader = 'uniform vec3 uTone;\n' + s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat ff=smoothstep(8.5,1.6,length(vPot.xz-vec2(-.5,.6)));float under=smoothstep(1.7,2.7,length(vPot.xz));reflectedLight.indirectDiffuse*=(.25+.75*under);reflectedLight.indirectSpecular*=(.08+.92*ff)*(.2+.8*under);'); };
  m.customProgramCacheKey = () => 'worktop';
  const q = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-1.5708), m); q.position.y = FLOOR; q.receiveShadow = true; return q;
}

// ---------- gravy ----------
export function gravy() {
  const m = new T.MeshPhysicalMaterial({ roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.12, transparent: true, envMapIntensity: 0.62 });
  const uOil = { value: 0 }, uClear = { value: 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uOil, uClear });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;varying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=length(position.xz);vObj=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj;varying float vR;uniform float uTime,uBoil,uOil,uClear;float gH,gO;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q=vec3(vObj.xz*2.3,uTime*(.05+uBoil*.35));float a1=fbm(q),a2=fbm(q*3.1+5.),a3=vn(vec3(vObj.xz*46.,1.));
        float drops=vn(vec3(vObj.xz*9.+a1*1.6,uTime*.12)),pool=fbm(vec3(vObj.xz*1.7+4.,uTime*.05));
        gO=uOil*max(smoothstep(.7,.82,drops)*.8,smoothstep(.5,.74,pool)*.75);
        float body=1.-uClear;
        diffuseColor.rgb*=1.+body*((a1-.5)*.55+(a2-.5)*.35);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.34,.2,.14),body*smoothstep(.8,.92,a3)*.7);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.95,.42,.16),gO*.62);
        diffuseColor.rgb*=mix(1.,.55,smoothstep(.86,1.,vR));
        gH=a1+a2*.3+gO*.1*body;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(clamp(roughnessFactor+(a2-.5)*.3,.26,1.),.2,max(gO,uClear*.9));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=relief(normal,-vViewPosition,gH,.014+uBoil*.012);');
  };
  m.userData = { uOil, uClear }; return m;
}

// ---------- powders ----------
// Ground spice is duller than a flat colour swatch.
const powderTone = (h) => { const c = C(h), g = (c.r + c.g + c.b) / 3; return c.lerp(new T.Color(g, g * 0.7, g * 0.5), h === '#ffffff' ? 0 : 0.2).multiplyScalar(g > 0.8 ? 0.95 : 0.62); };
export const powderMaterial = (color, x = {}) => real(new T.MeshStandardMaterial({ color: powderTone(color), roughness: 1, envMapIntensity: 0.6, ...x }), { scale: 26, tint: 0.34, bump: 0.012, shine: 0 });
let _heap;
export function heap() {
  if (_heap) return _heap;
  const g = new T.CircleGeometry(1, 72).toNonIndexed(); g.dispose();
  const rings = 26, seg = 72, pos = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const a = j / seg * 6.28318, r = i / rings, e = 1 + 0.32 * (fbm(Math.cos(a) * 1.7 + 4, Math.sin(a) * 1.7, 2) - 0.5) * 2, x = Math.cos(a) * r * e, z = Math.sin(a) * r * e; pos.push(x, Math.pow(1 - r, 1.25) * (0.75 + 0.6 * fbm(x * 3, 3, z * 3)) + (fbm(x * 9, 1, z * 9) - 0.5) * 0.16 * (1 - r), z); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); h.setIndex(idx); h.computeVertexNormals(); return _heap = h;
}

// ---------- tools ----------
const steelMat = (x = {}) => real(new T.MeshStandardMaterial({ color: '#b9b7b2', metalness: 1, roughness: 0.24, side: T.DoubleSide, ...x }), { scale: 5, stretch: [0.6, 3, 6], tint: 0.03, bump: 0.0003, shine: 0.06 });
export function spoon(color, wet) {
  const g = new T.Group(), steel = steelMat();
  const bowl = new T.Mesh(warp(new T.SphereGeometry(0.34, 40, 18, 0, 6.2832, 1.5708, 1.5708), (v) => { v.x *= 1.28 - v.x * 0.25; v.y *= 0.52; v.z *= 0.92; }), steel);
  const handle = new T.Mesh(tube([[0.33, 0.0, 0], [0.6, 0.09, 0], [1.1, 0.2, 0], [2.6, 0.3, 0]], (k) => 0.05 + 0.055 * step(0.35, 1, k), 40, 14, 0.38), steel);
  const h = new T.Mesh(heap(), wet ? new T.MeshPhysicalMaterial({ color, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85 }) : powderMaterial(color));
  h.scale.set(0.38, wet ? 0.02 : 0.22, 0.29); h.position.y = -0.015; g.add(bowl, handle, h); g.userData.heap = h; bowl.castShadow = handle.castShadow = h.castShadow = true; h.receiveShadow = true; return g;
}
export function jug(color) {
  const g = new T.Group(), steel = steelMat({ roughness: 0.2 });
  const b = warp(lathe([[0, -0.55], [0.4, -0.55], [0.47, -0.51], [0.52, -0.3], [0.52, -0.1], [0.45, 0.2], [0.41, 0.38], [0.42, 0.5], [0.45, 0.56], [0.435, 0.565], [0.4, 0.5], [0.39, 0.38]], 60), (v) => { if (v.y > 0.2 && v.x < 0) v.x -= Math.max(0, 1 - Math.abs(v.z) * 5) * (v.y - 0.2) * 0.62; });
  const h = new T.Mesh(tube([[0.4, 0.42, 0], [0.7, 0.44, 0], [0.8, 0.12, 0], [0.5, -0.28, 0]], () => 0.045, 30, 12, 1), steel);
  const top = new T.Mesh(new T.CircleGeometry(0.4, 40), new T.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 0.6 })); top.rotation.x = -1.5708; top.position.y = 0.36;
  const body = new T.Mesh(b, steel); body.castShadow = h.castShadow = true; g.add(body, h, top); g.userData.top = top; return g;
}
export function ladle() {
  const g = new T.Group(), wood = real(new T.MeshStandardMaterial({ color: '#8a5a30', roughness: 0.62 }), { scale: 5, stretch: [3, 0.35, 3], tint: 0.6, bump: 0.008, shine: 0.2, food: true });
  const b = new T.Mesh(warp(ball(0.3, 28, 20), (v) => { v.y *= 1.3; v.z = v.z * 0.24 + v.x * v.x * 0.5; }), wood), h = new T.Mesh(tube([[0, 0.25, 0], [0, 1, 0.02], [0, 2.2, 0], [0, 4.2, -0.05]], (k) => 0.075 - 0.02 * k, 30, 14, 1), wood); b.castShadow = h.castShadow = true; g.add(b, h); return g;
}
export function lid() {
  const g = new T.Group(), clay = clayMat();
  const dome = new T.Mesh(lathe([[1.7, 0.02], [1.8, 0], [1.84, 0.05], [1.8, 0.1], [1.6, 0.15], [1.2, 0.32], [0.6, 0.48], [0, 0.53]], 128), clay), knob = new T.Mesh(lathe([[0.17, 0], [0.13, 0.08], [0.15, 0.13], [0.25, 0.19], [0.25, 0.25], [0.16, 0.3], [0, 0.31]], 44), clay);
  knob.position.y = 0.48; dome.castShadow = dome.receiveShadow = knob.castShadow = true; g.add(dome, knob); return g;
}
// Wood fire: sheets of moving noise that always face the camera
export function flameMaterial() {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uPower: { value: 1 }, uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec2 vU;varying float vS;void main(){vU=uv;vS=float(gl_InstanceID)*7.31;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + `uniform float uPower,uTime;varying vec2 vU;varying float vS;void main(){
      float y=vU.y,x=(vU.x-.5)*2.,T=uTime*(1.5+.35*sin(vS));
      float a=fbm(vec3(x*1.7+vS,y*2.1-T,vS+uTime*.35)),b=fbm(vec3(x*4.6-vS,y*4.2-T*1.7,uTime*.6));
      x+=(a-.5)*1.5*y;float w=(1.-y)*(.45+.55*smoothstep(0.,.25,y));
      float d=w-abs(x)*1.1+(b-.5)*1.15*(.25+y)-(1.-uPower)*.75;
      float k=smoothstep(0.,.55,d)*smoothstep(0.,.16,y)*smoothstep(1.,.55,y)*smoothstep(1.,.75,abs(vU.x-.5)*2.);
      vec3 c=mix(vec3(.75,.1,.01),vec3(1.,.42,.06),smoothstep(.05,.4,d));c=mix(c,vec3(1.,.82,.42),smoothstep(.35,.85,d));
      gl_FragColor=vec4(c*k*.85,k);}` });
}
