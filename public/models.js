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
  mustard: () => join([[ball(0.5, 9, 7), '#221815']]),
  cumin: () => join([[ball(0.5, 9, 6), '#7c5a2c', M(0, 0, 0, 0, 0, 0, 1, 0.3, 0.3)]]),
  lentil: () => join([[ball(0.5, 12, 7), '#d9702a', M(0, 0, 0, 0, 0, 0, 1, 0.42, 1)]]),
  rice: () => join([[ball(0.5, 9, 6), '#eee6d2', M(0, 0, 0, 0, 0, 0, 1, 0.27, 0.27)]]),
  shred: () => join([[new T.CapsuleGeometry(0.06, 0.8, 2, 5), '#f3eee2', M(0, 0, 0, 0, 0, 1.57)]]),
};
const cache = {};
// Small grains need one shape; bigger pieces come in three so no two look alike.
export const shapes = (name, grain) => cache[name] ||= Array.from({ length: grain ? 1 : VARIANTS }, (_, i) => SHAPES[name](i));

const WET = ['drumstick', 'meat', 'fish', 'prawn', 'tomato'];
export function foodMaterial(shape, grain) {
  const wet = WET.includes(shape), m = new T.MeshPhysicalMaterial({ vertexColors: true, side: T.DoubleSide, roughness: wet ? 0.42 : 0.6, clearcoat: wet ? 0.55 : shape === 'egg' ? 0.2 : 0.15, clearcoatRoughness: 0.28, envMapIntensity: 0.9 });
  const leafy = ['sprig', 'pandan', 'herb'].includes(shape);
  return real(m, { scale: grain ? 2 : leafy ? 9 : 5, tint: grain ? 0.45 : shape === 'egg' ? 0.05 : 0.22, bump: grain ? 0 : shape === 'egg' ? 0.002 : leafy ? 0.004 : 0.014, shine: 0.22, food: true });
}

// ---------- pot ----------
const smooth = (pts, n) => new T.SplineCurve(pts.map((p) => new T.Vector2(p[0], p[1]))).getPoints(n);
const OUT = [[0, 0], [0.85, 0.01], [1.3, 0.2], [1.62, 0.6], [1.72, 1.0], [1.72, 1.26], [1.76, 1.38], [1.81, 1.41], [1.82, 1.435], [1.79, 1.455]];
const IN = [[1.79, 1.455], [1.71, 1.41], [1.67, 1.28], [1.67, 1.0], [1.56, 0.64], [1.25, 0.29], [0.85, 0.15], [0, 0.12]];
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
  // aged brass: uneven shine, faint hand-hammering, darker where the fire reaches it
  const brass = real(new T.MeshStandardMaterial({ color: '#a5854f', metalness: 1, roughness: 0.34 }), { scale: 2.2, tint: 0.2, bump: 0.004, shine: 0.24, extra: 'diffuseColor.rgb*=mix(.16,1.,smoothstep(-.05,.85,vPot.y+(n1-.5)*.5));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.13,.07),smoothstep(.56,.8,n1)*.45);' });
  const tin = real(new T.MeshStandardMaterial({ color: '#8f8b84', metalness: 1, roughness: 0.4, side: T.DoubleSide }), { scale: 3, stretch: [1, 5, 1], tint: 0.05, bump: 0.0008, shine: 0.09, crease: true, extra: 'if(uLevel>-5.){float ring=smoothstep(.1,.0,abs(vPot.y-uLevel-.05+(n1-.5)*.1));diffuseColor.rgb=mix(diffuseColor.rgb,uGravy*.55,ring*.65);}' });
  const o = new T.LatheGeometry(smooth(OUT, 110), 160), p = o.attributes.position, n = o.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y > 1.24 || y < 0.1) continue;
    const a = Math.atan2(z, x), row = Math.floor(y * 8), d = Math.sin(a * 34 + row * 1.7) * Math.sin(y * 50.26) * 0.07 * (0.5 + hash(row, Math.floor(a * 5.4), 1));
    n.setXYZ(i, n.getX(i) - Math.sin(a) * d, n.getY(i) + d, n.getZ(i) + Math.cos(a) * d);
  }
  const outer = new T.Mesh(o, brass), inner = new T.Mesh(new T.LatheGeometry(smooth(IN, 70), 128), tin);
  outer.castShadow = outer.receiveShadow = inner.receiveShadow = true; g.add(outer, inner);
  for (const s of [-1, 1]) {
    const h = new T.Mesh(new T.TubeGeometry(curve([[1.7, 1.1, -0.34], [1.92, 1.17, -0.33], [2.07, 1.24, -0.16], [2.09, 1.25, 0.16], [1.92, 1.17, 0.33], [1.7, 1.1, 0.34]]), 40, 0.05, 14), brass);
    if (s < 0) h.rotation.y = Math.PI; h.castShadow = true; g.add(h);
    for (const z of [-0.34, 0.34]) { const r = new T.Mesh(warp(ball(0.1), (v) => { v.x *= 0.45; }), brass); r.position.set(1.715 * s, 1.1, z); r.castShadow = true; g.add(r); }
  }
  return g;
}

// Cast-iron gas ring
export function stove() {
  const g = new T.Group(), iron = real(new T.MeshStandardMaterial({ color: '#26272a', metalness: 0.55, roughness: 0.62 }), { scale: 16, tint: 0.35, bump: 0.006, shine: 0.25 }), steel = real(new T.MeshStandardMaterial({ color: '#4b4a48', metalness: 1, roughness: 0.46 }), { scale: 2.5, tint: 0.14, bump: 0.0006, shine: 0.2 });
  const add = (geo, m, x, y, z, ry = 0) => { const q = new T.Mesh(geo, m); q.position.set(x, y, z); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; g.add(q); };
  add(new T.CylinderGeometry(2.0, 2.04, 0.11, 110), steel, 0, -0.68, 0);
  add(lathe([[0, -0.4], [0.62, -0.4], [0.78, -0.43], [0.82, -0.5], [0.8, -0.6], [0, -0.6]], 60), iron, 0, 0, 0);
  add(new T.TorusGeometry(1.52, 0.055, 10, 80).rotateX(1.5708), iron, 0, -0.1, 0);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.4; add(cut(0.42, 0.055, 0.05, 0.3, 0.02, 1), iron, Math.cos(a) * 1.2, -0.06, Math.sin(a) * 1.2, -a); if (i % 2) add(cut(0.055, 0.28, 0.055, 0.3, 0.02, 1), iron, Math.cos(a) * 1.56, -0.36, Math.sin(a) * 1.56, -a); }
  return g;
}

// Dark stone worktop; light falls off away from the pot like a window-lit kitchen.
export function worktop(uTone) {
  const m = real(new T.MeshStandardMaterial({ color: '#4c4a47', roughness: 0.5, metalness: 0 }), { scale: 0.9, tint: 0.5, bump: 0.01, shine: 0.3, extra: `
    float v=fbm(vObj*.55+fbm(vObj*1.1)*2.2);diffuseColor.rgb*=.6+v*.8;float sp1=vn(vObj*34.);diffuseColor.rgb*=1.+(sp1-.5)*.5;diffuseColor.rgb+=smoothstep(.86,.95,sp1)*.05;
    diffuseColor.rgb*=mix(vec3(1.),uTone*5.,.55);float fall=smoothstep(8.5,1.6,length(vPot.xz-vec2(-.5,.6)));diffuseColor.rgb*=.1+.9*fall;` });
  const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.uniforms.uTone = uTone; s.fragmentShader = 'uniform vec3 uTone;\n' + s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat ff=smoothstep(8.5,1.6,length(vPot.xz-vec2(-.5,.6)));float under=smoothstep(1.7,2.7,length(vPot.xz));reflectedLight.indirectDiffuse*=(.25+.75*under);reflectedLight.indirectSpecular*=(.08+.92*ff)*(.2+.8*under);'); };
  m.customProgramCacheKey = () => 'worktop';
  const q = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-1.5708), m); q.position.y = -0.74; q.receiveShadow = true; return q;
}

// ---------- gravy ----------
export function gravy() {
  const m = new T.MeshPhysicalMaterial({ roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.12, transparent: true, envMapIntensity: 0.9 });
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
        gH=a1+a2*.35+(a3*.06+gO*.12)*body;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(clamp(roughnessFactor+(a2-.5)*.3,.12,1.),.07,max(gO,uClear*.9));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=relief(normal,-vViewPosition,gH,.03+uBoil*.1);');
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
  const g = new T.Group(), steel = steelMat();
  const glass = new T.Mesh(new T.SphereGeometry(3.4, 72, 16, 0, 6.2832, 0, 0.522), new T.MeshPhysicalMaterial({ color: '#e8efec', transparent: true, opacity: 0.16, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false })); glass.position.y = -2.945; glass.renderOrder = 5;
  const fog = new T.Mesh(glass.geometry, new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0, roughness: 1, depthWrite: false })); fog.position.y = -2.96; fog.renderOrder = 4; g.userData.fog = fog;
  const rim = new T.Mesh(new T.TorusGeometry(1.705, 0.035, 12, 120).rotateX(1.5708), steel), knob = new T.Mesh(lathe([[0, 0], [0.13, 0], [0.1, 0.1], [0.12, 0.14], [0.21, 0.19], [0.21, 0.25], [0.15, 0.29], [0, 0.3]], 36), new T.MeshStandardMaterial({ color: '#17181a', roughness: 0.35 })); knob.position.y = 0.45; rim.castShadow = true; g.add(fog, glass, rim, knob); return g;
}
export function flameMaterial() {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPower: { value: 1 } },
    vertexShader: 'varying vec3 vN,vV;varying float vH;void main(){vec4 p=instanceMatrix*vec4(position,1.);vH=position.y;vec4 m=modelViewMatrix*p;vV=-m.xyz;vN=normalMatrix*mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*m;}',
    fragmentShader: 'uniform float uPower;varying vec3 vN,vV;varying float vH;void main(){float f=abs(dot(normalize(vN),normalize(vV)));float h=clamp(vH,0.,1.);vec3 c=mix(vec3(.05,.22,1.),vec3(.18,.45,1.),h);c=mix(c,vec3(1.,.5,.16),smoothstep(.72,1.,h)*.5);float a=pow(f,1.6)*(1.-h)*.75*smoothstep(0.,.08,h);gl_FragColor=vec4(c*a*uPower,a*uPower);}' });
}
