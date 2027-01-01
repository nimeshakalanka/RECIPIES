// The 3D kitchen. draw({ recipe, P }) shows any moment of any recipe:
// P = 2.5 means "halfway through the third step". It only depends on P,
// so scrolling backwards un-cooks the curry.
import * as T from './lib/three.min.js';
import { ITEMS, SPOONS, TONES, drawCount, prepare } from './items.js';
import { shapes, foodMaterial, powderMaterial, heap, gravy, flameMaterial, worktop, pot, hearth, FLOOR, spoon, jug, ladle, lid, innerR, floorY, rng } from './models.js';
import { pot as U } from './surface.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (a, b, t) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const BASE = 0.13, WHITE = new T.Color('#fff');
const BROWNS = { brinjalsticks: '#6b3a1c', mango: '#b07c42' }; // what long cooking turns them into
const LYING = ['egg', 'garlic'];
const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpQ2 = new T.Quaternion(), tmpV = new T.Vector3(), tmpS = new T.Vector3(), tmpE = new T.Euler(), tmpC = new T.Color(), axis = new T.Vector3();
// Mix like pigment, not like light: chilli + coconut milk = orange, not pale pink.
const mix = (a, b, m) => { for (const c of ['r', 'g', 'b']) a[c] = Math.pow(Math.max(a[c], 0.012), 1 - m) * Math.pow(Math.max(b[c], 0.012), m); return a; };
const spoony = (s) => { const d = ITEMS[s.item]; return d.kind === 'powder' || (d.kind === 'liquid' && SPOONS.includes(s.unit)); };

function liquidSize(s) {
  const q = Number(s.qty) || 1;
  if (s.unit === 'cup') return Math.pow(Math.min(q, 4), 0.7);
  if (s.unit === 'ml') return Math.pow(clamp(q / 250, 0.15, 4), 0.7);
  return 1;
}

// Work out what the pot looks like after every step.
function timeline(steps) {
  const heatFirst = !steps.some((s) => s.action === 'heat');
  let s = { pile: 0, vol: 0, col: new T.Color('#a8662e'), op: 0.5, tint: 0, cooked: 0, flame: heatFirst ? 1 : 0, rot: 0, dry: 0 }, pend = [];
  const out = [s], merge = [];
  steps.forEach((st, i) => {
    s = { ...s, col: s.col.clone() };
    const d = ITEMS[st.item];
    const blend = () => { for (const p of pend) { mix(s.col, p.c, p.m); s.tint = Math.min(0.8, s.tint + p.m * 0.9); s.op = lerp(s.op, 1, p.m * 1.4 > 1 ? 1 : p.m * 1.4); merge[p.i] = i; } pend = []; };
    if (st.action === 'add' && d) {
      if (d.kind === 'solid') {
        s.pile += d.pile; if (d.dye) pend.push({ i, c: new T.Color(d.dye[0]), m: d.dye[1] });
        if (d.vol) { if (d.dry && s.vol < 0.12) s.dry = 1; s.vol += d.vol; s.col.set(d.color); s.op = 1; }
      } else if (d.kind === 'powder') {
        if (st.item === 'sugar') s.sweet = true; // sugar darkens a spiced sauce as it cooks
        const q = SPOONS.includes(st.unit) ? Number(st.qty) || 1 : 1;
        pend.push({ i, c: new T.Color(d.color), m: Math.min(0.7, d.mix * (0.55 + 0.4 * q) * (st.unit === 'tsp' ? 0.7 : 1)) });
      } else {
        blend();
        s.dry = 0; const k = liquidSize(st), fat = d.fat && s.vol === 0, first = s.vol === 0 && s.tint < 0.1, was = s.vol;
        s.op = first || fat ? d.opacity : lerp(s.op, d.opacity, d.opacity === 1 && d.vol > 0.1 ? 0.85 : d.mix); s.vol += d.fat && /deep/i.test(st.note) ? 0.34 : d.vol * k;
        mix(s.col, tmpC.set(d.color), first ? 1 : Math.max(Math.min(0.8, d.mix * k), clamp(1 - s.tint / 0.25) * d.vol / (was + d.vol))); // milk into plain oil turns it milky
        if (d.opacity === 1) s.tint = Math.min(0.8, s.tint + 0.08);
      }
    }
    if (st.action === 'heat') s.flame = 1;
    if (st.action === 'stir') { blend(); s.rot += 2.6; }
    if (st.action === 'cook') { blend(); s.flame = 1; s.cooked = Math.min(1, s.cooked + 0.25 + (st.minutes || 15) / 30); s.rot += 0.5; if (s.op > 0.6) s.op = Math.min(1, s.op + 0.15); s.col.multiplyScalar(0.84); if (s.sweet && s.tint > 0.3) mix(s.col, tmpC.set('#2e1206'), 0.45); mix(s.col, tmpC.set('#7d3a0c'), 0.14 * Math.min(1, s.tint * 1.4)); }
    if (st.action === 'empty') { pend = []; s = { pile: 0, vol: 0, col: new T.Color('#a8662e'), op: 0.5, tint: 0, cooked: 0, flame: 0, rot: s.rot, dry: 0 }; }
    if (st.action === 'serve') { blend(); s.flame = 0.8; }
    out.push(s);
  });
  const most = (f) => Math.max(...out.map(f)) || 1, k = Math.min(1, 0.9 / most((o) => o.pile * 0.7 + o.vol), 0.92 / most((o) => o.pile)); // the fullest the pot ever gets
  for (const o of out) { o.pileY = BASE + o.pile * k; o.level = o.vol > 0 ? BASE + (o.pile * 0.7 * Math.min(1, o.vol / 0.14) + o.vol) * k : 0.05; o.top = Math.max(o.pileY, o.level); }
  return { snaps: out, merge, k };
}

function buildRecipe(recipe) {
  const steps = prepare(recipe).steps.filter((s) => s.action !== 'add' || ITEMS[s.item]);
  const { snaps, merge, k } = timeline(steps), contents = new T.Group(), tools = new T.Group(), parts = [];

  steps.forEach((st, i) => {
    if (st.action === 'stir') { const w = ladle(); tools.add(w); parts.push({ i, type: 'stir', w }); return; }
    if (st.action === 'cook' && st.lid) { const w = lid(); tools.add(w); parts.push({ i, type: 'lid', w }); return; }
    if (st.action !== 'add') return;
    const d = ITEMS[st.item], r = rng(i * 131 + st.item.length * 17 + 7);

    if (d.kind === 'solid') {
      const n = drawCount(st), grain = n > 40;
      const mat = foodMaterial(d.shape, grain), geos = shapes(d.shape, grain), coat = { value: 0 }; mat.userData.uniforms = { uCoat: coat };
      const meshes = geos.map((g, v) => { const m = new T.InstancedMesh(g, mat, Math.max(1, Math.ceil((n - v) / geos.length))); m.count = Math.ceil((n - v) / geos.length); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; contents.add(m); return m; });
      const list = [], phase = r() * 6.28;
      for (let j = 0; j < n; j++) {
        const h = r(), f = r() < (d.shape === 'rice' ? 0.85 : grain ? 0.45 : 0.8);
        let y = BASE + (lerp(snaps[i].pileY, snaps[i + 1].pileY, 0.15 + h * 0.7) - BASE) * 0.5 + d.size * 0.18;
        const R = Math.max(0.1, innerR(grain && f ? Math.max(y, snaps[i + 1].level) : y + 0.12) - d.size * (grain ? 0.5 : 0.62) - 0.05), rr = R * Math.sqrt((j + 0.35 + r() * 0.4) / n), a = phase + j * 2.39996 + r() * 0.4;
        tmpE.set((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7); const q = new T.Quaternion().setFromEuler(tmpE);
        q.premultiply(tmpQ.setFromAxisAngle(axis.set(0, 1, 0), r() * 6.28));
        if (LYING.includes(d.shape)) q.multiply(tmpQ.setFromAxisAngle(axis.set(1, 0, 0), 1.35 + r() * 0.4));
        y = Math.max(y, floorY(rr) + d.size * 0.2);
        list.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, y, q, s: d.size * (grain ? 1 : 1.4) * (0.88 + r() * 0.24), f, sink: r(), ax: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), sp: 2 + r() * 4, r: r() });
      }
      parts.push({ i, type: 'solid', meshes, mat, coat, base: snaps[i + 1].tint, list, n, grain, d });
    } else if (spoony(st)) {
      const q = SPOONS.includes(st.unit) ? Number(st.qty) || 1 : 1, n = clamp(Math.ceil(q), 1, 6), wet = d.kind === 'liquid', size = { tsp: 0.78, pinch: 0.55 }[st.unit] || 1;
      const g = new T.Group(), spoons = [], frac = q - Math.floor(q), P = wet ? 50 : 260;
      const dust = new T.InstancedMesh(new T.OctahedronGeometry(wet ? 0.026 : 0.0085, wet ? 2 : 0), wet ? new T.MeshStandardMaterial({ color: d.color, roughness: 0.1 }) : powderMaterial(d.color), n * P); dust.frustumCulled = false; g.add(dust);
      const seeds = Array.from({ length: n * P }, () => [r(), (r() + r() - 1) * 0.3, (r() + r() - 1) * 0.3]);
      for (let j = 0; j < n; j++) {
        const turn = [0, 0.75, -0.4, 0.4, -0.75][i % 5], a = (n === 1 ? 0.7 : lerp(0, Math.PI, j / (n - 1))) + turn, o = n === 1 ? 0.25 + (i % 3) * 0.3 : 0.62 + (i % 2) * 0.12;
        const holder = new T.Group(), sp = spoon(d.color, wet), full = j === n - 1 && frac ? Math.max(0.3, frac) : 1;
        holder.rotation.y = a; holder.add(sp); g.add(holder);
        const it = { holder, sp, a, x: Math.cos(a) * o, z: -Math.sin(a) * o, full, size };
        if (!wet) {
          const m = new T.Mesh(heap(), powderMaterial(d.color, { transparent: true }));
          m.receiveShadow = true; contents.add(m); it.mound = m;
        }
        spoons.push(it);
      }
      tools.add(g); parts.push({ i, type: 'spoon', g, spoons, dust, seeds, P, n, wet, merge: merge[i] ?? 1e9 });
    } else {
      const g = new T.Group(), w = jug(d.color), stream = new T.Mesh(new T.CylinderGeometry(0.055, 0.026, 1, 16, 10), new T.MeshPhysicalMaterial({ color: d.color, roughness: 0.06, clearcoat: 1, transparent: true, opacity: d.opacity < 1 ? 0.55 : 1 }));
      g.add(w, stream); tools.add(g); parts.push({ i, type: 'pour', g, w, stream });
    }
  });
  for (const q of parts) { const e = steps.findIndex((s, i) => i > q.i && s.action === 'empty'); q.end = e < 0 ? 1e9 : e; } // food that is lifted out again
  return { steps, snaps, k, contents, tools, parts, key: '' };
}
export class Kitchen {
  // region(w, h) returns the part of the canvas, in px, where the pot should sit.
  constructor(canvas, region) {
    this.canvas = canvas; this.region = region; this.yaw = 0; this.tilt = 0; this.spin = 0; this.built = new Map(); this.time = 0;
    const R = this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.setClearColor('#0b0a09');
    const S = this.scene = new T.Scene();
    // Light captured in a real apartment, so metal and gravy reflect a real room.
    this.ready = new Promise((done) => new T.EXRLoader().load('/lib/room.exr', (tex) => {
      tex.mapping = T.EquirectangularReflectionMapping; const pm = new T.PMREMGenerator(R); S.environment = pm.fromEquirectangular(tex).texture; S.environmentIntensity = 0.62; S.environmentRotation.y = 2.2; tex.dispose(); pm.dispose(); done();
    }, undefined, () => { S.add(new T.HemisphereLight('#fff4e4', '#3a332b', 1.6)); done(); }));
    this.camera = new T.PerspectiveCamera(22, 1, 1, 90);
    const sun = new T.DirectionalLight('#ffe2bd', 3); sun.position.set(-4.6, 6.4, -2.6); sun.castShadow = true; { const z = innerWidth <= 820 ? 1024 : 2048; sun.shadow.mapSize.set(z, z); } sun.shadow.radius = 7; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 });
    const fill = new T.DirectionalLight('#dfe8ff', 0.5); fill.position.set(3, 4, 6); S.add(sun, fill);
    this.glow = new T.PointLight('#ff7a2a', 0, 9, 1.6); this.glow.position.set(0, -0.45, 0); S.add(this.glow);
    this.tone = { value: new T.Color(TONES.leaf.bg) }; const top = worktop(this.tone); top.renderOrder = 1; S.add(top); // drawn after the pot, so hidden stone costs nothing
    R.shadowMap.autoUpdate = false; this.frame = 0;

    this.turn = new T.Group(); S.add(this.turn);
    this.pot = new T.Group(); this.pot.add(pot()); this.turn.add(hearth(), this.pot);
    U.uGravy.value = this._col = new T.Color('#c08040');

    const rings = 26, seg = 96, pos = [], idx = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) { const a = j / seg * 6.28318, r = i / rings; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); lg.setIndex(idx); lg.computeVertexNormals();
    this.liquid = new T.Mesh(lg, gravy()); this.liquid.receiveShadow = true; this.liquid.frustumCulled = false; this.pot.add(this.liquid);

    const r = rng(5), N = this.N = 110;
    this.bub = Array.from({ length: N }, (_, j) => { const c = (j % 7) * 0.9 + (r() - 0.5) * 0.55, q = 0.35 + (j % 5) * 0.14 + (r() - 0.5) * 0.12; return { a: c, r: Math.min(0.96, q), p: r(), s: 0.014 + Math.pow(r(), 3) * 0.055, v: 0.8 + r() * 1.3 }; });
    this.bubbles = new T.InstancedMesh(new T.SphereGeometry(1, 16, 10), new T.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.45, depthWrite: false }), N); this.bubbles.frustumCulled = false; this.pot.add(this.bubbles);

    const fg = new T.PlaneGeometry(1, 1); fg.translate(0, 0.5, 0);
    this.fire = Array.from({ length: 11 }, (_, j) => ({ a: j / 11 * 6.2832 + r() * 0.3, r: 0.85 + r() * 0.6, h: 1.05 + r() * 0.65, w: 0.95 + r() * 0.45 }));
    this.flames = new T.InstancedMesh(fg, flameMaterial(), 11); this.flames.frustumCulled = false; this.flames.renderOrder = 6; this.turn.add(this.flames);
    this.sparks = new T.InstancedMesh(new T.OctahedronGeometry(0.011), new T.MeshBasicMaterial({ color: '#ffb35c' }), 16); this.sparks.frustumCulled = false; this.turn.add(this.sparks);

    // steam: ragged wisps, not round puffs
    this.steam = []; const wisps = [0, 1, 2].map((k) => {
      const c = document.createElement('canvas'), Z = 96; c.width = c.height = Z; const x = c.getContext('2d'), im = x.createImageData(Z, Z), g = Array.from({ length: 400 }, r), v = (a, b) => { const X = Math.floor(a), Y = Math.floor(b), f = (q) => q * q * (3 - 2 * q), at = (m, n) => g[((m % 20 + 20) % 20) + ((n % 20 + 20) % 20) * 20]; return lerp(lerp(at(X, Y), at(X + 1, Y), f(a - X)), lerp(at(X, Y + 1), at(X + 1, Y + 1), f(a - X)), f(b - Y)); };
      for (let i = 0; i < Z * Z; i++) { const u = (i % Z) / Z, w = Math.floor(i / Z) / Z, d = Math.hypot(u - 0.5, w - 0.5) * 2, n = v(u * 4 + k * 5, w * 3) * 0.6 + v(u * 9, w * 6 + k * 3) * 0.3 + v(u * 18, w * 12) * 0.1; im.data.set([255, 255, 255, 255 * clamp((n - 0.3) * 1.9) * Math.pow(clamp(1 - d), 1.3)], i * 4); }
      x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
    });
    for (let j = 0; j < 14; j++) { const q = new T.Sprite(new T.SpriteMaterial({ map: wisps[j % 3], transparent: true, depthWrite: false, opacity: 0, color: '#f3efe8' })); q.userData = { p: r(), a: r() * 6.28, r: r() }; q.renderOrder = 8; this.pot.add(q); this.steam.push(q); }
    this.resize(); this._drag();
  }

  _drag() {
    const el = this.canvas; let last = null;
    el.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); el.classList.add('dragging'); });
    el.addEventListener('pointermove', (e) => {
      if (!last) return; const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY];
      this.yaw += dx * 0.009; this.spin = dx * 0.009; if (e.pointerType === 'mouse') this.tilt = clamp(this.tilt + dy * 0.004, -0.32, 0.42);
      if (Math.abs(dx) > 2) this.onDrag?.();
    });
    const up = () => { last = null; el.classList.remove('dragging'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); this.dragging = () => !!last;
  }

  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.sharp ||= w <= 820 ? 1.75 : 1.25)); this.renderer.setSize(w, h, false);
    const r = this.region(w, h), rw = r.x1 - r.x0, rh = r.y1 - r.y0;
    const per = Math.max(4.75 / rw, 4.7 / rh); // world units per pixel
    this.dist = per * h / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.camera.aspect = w / h; this.camera.setViewOffset(w, h, w / 2 - (r.x0 + rw / 2), h / 2 - (r.y0 + rh / 2), w, h); this.w = w; this.h = h;
  }

  forget() { for (const b of this.built.values()) { this.pot.remove(b.contents, b.tools); for (const g of [b.contents, b.tools]) g.traverse((o) => { o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); }); } this.built.clear(); this.cur = null; }

  draw({ recipe, P, off = 0, dt = 0.016, sway = 0, still = false }) {
    if (!still) this.time += dt; const time = this.time;
    let B = this.built.get(recipe);
    if (!B) { B = buildRecipe(recipe); this.built.set(recipe, B); this.pot.add(B.contents, B.tools); }
    if (this.cur !== B) { for (const o of this.built.values()) o.contents.visible = o.tools.visible = o === B; this.cur = B; B.key = ''; }

    const n = B.steps.length, p = clamp(P, 0, n), i = Math.min(n - 1, Math.floor(p)), t = p - i, st = B.steps[i], A = B.snaps[i], Z = B.snaps[i + 1];
    const d = st.action === 'add' ? ITEMS[st.item] : null, k = st.action === 'heat' ? sm(0.15, 0.5, t) : st.action === 'cook' ? sm(0.1, 0.9, t) : st.action === 'empty' ? sm(0.3, 0.75, t) : st.action === 'stir' ? sm(0.12, 0.88, t) : d?.kind === 'solid' ? sm(0.12, 0.85, t) : sm(0.3, 0.78, t);
    const s = {}; for (const f of ['level', 'op', 'tint', 'cooked', 'flame', 'rot', 'vol', 'top', 'dry']) s[f] = lerp(A[f], Z[f], k);
    if (st.action === 'empty') { s.tint = A.tint; s.cooked = A.cooked; }
    const col = this._col; col.copy(A.col).lerp(Z.col, st.action === 'empty' ? 0 : k).multiplyScalar(lerp(0.42, 1, clamp(s.vol / 0.16))); // a thick paste is darker than a sauce
    const cooking = st.action === 'cook' ? sm(0.08, 0.25, t) * (i === n - 1 ? 1 : 1 - 0.7 * sm(0.85, 1, t)) : 0;
    const wet = clamp(s.vol / 0.15) * (1 - s.dry), boil = Math.max(cooking, 0.22 * s.flame) * wet;

    // camera and turntable
    if (!this.dragging() && !still) { this.yaw += this.spin; this.spin *= 0.94; }
    this.turn.rotation.y = this.yaw + sway;
    const pitch = 0.66 + this.tilt; this.camera.position.set(0, 0.55 + Math.sin(pitch) * this.dist, Math.cos(pitch) * this.dist); this.camera.lookAt(0, 0.55, 0);
    this.renderer.toneMappingExposure = 1.02 * (1 - off); // a slow cut to black between dishes
    this.tone.value.set((TONES[recipe.tone] || TONES.leaf).bg);
    U.uLevel.value = s.vol > 0.004 && s.op > 0.7 ? Math.max(0.14, s.level) : -9; U.uTime.value = time; U.uBoil.value = boil; U.uFire.value = s.flame * (0.85 + 0.15 * Math.sin(time * 2.3)) * (1 - off);
    this.mood = { fire: s.flame, boil, fry: s.flame * (1 - wet) * (s.vol > 0 || s.top > 0.2 ? 1 : 0), stage: st.action };

    // gravy
    const L = this.liquid, lr = innerR(clamp(s.level, 0.13, 1.4)) + 0.02; L.visible = s.vol > 0.004; L.position.y = Math.max(0.14, s.level); L.scale.set(lr, 1, lr);
    L.material.color.copy(col); L.material.opacity = s.op; L.material.roughness = lerp(0.36, 0.95, s.dry); L.material.clearcoat = Math.max(0.01, 0.5 * (1 - s.dry)); L.material.userData.uOil.value = clamp(s.tint * 0.6 + s.cooked * 0.5 - 0.1); L.material.userData.uClear.value = clamp((1 - s.op) / 0.35);
    if (L.visible) {
      const a = L.geometry.attributes.position, amp = 0.0025 + boil * 0.013 + (st.action === 'stir' || d?.kind === 'liquid' ? 0.012 * sm(0.15, 0.35, t) * (1 - sm(0.75, 1, t)) : 0);
      if (amp > 0.0055 || !this.flat) for (let v = 0; v < a.count; v++) { const x = a.getX(v), z = a.getZ(v); a.setY(v, amp * (Math.sin(x * 9 + time * 3.1) * Math.sin(z * 7 - time * 2.3) + Math.sin((x - z) * 15 + time * 4.7) * 0.6)); }
      if (amp > 0.0055 || !this.flat) { a.needsUpdate = true; L.geometry.computeVertexNormals(); }
      this.flat = amp <= 0.0055;
    }
    this.bubbles.visible = L.visible && boil > 0.02; this.bubbles.material.color.copy(col).lerp(WHITE, 0.12);
    if (this.bubbles.visible) { this.bub.forEach((b, j) => { const u = (time * b.v + b.p) % 1, z = u > 0.88 ? 0 : b.s * Math.sqrt(u) * (j / this.N < boil * 1.1 ? 1 : 0); tmpM.makeScale(z, z * 0.7, z).setPosition(Math.cos(b.a) * b.r * lr * 0.97, L.position.y, Math.sin(b.a) * b.r * lr * 0.97); this.bubbles.setMatrixAt(j, tmpM); }); this.bubbles.instanceMatrix.needsUpdate = true; }

    // fire
    this.flames.visible = this.sparks.visible = s.flame > 0.02; const lick = 0.86 + 0.09 * Math.sin(time * 11) + 0.07 * Math.sin(time * 17.3) + 0.05 * Math.sin(time * 5.1);
    this.glow.intensity = s.flame * 15 * lick; this.glow.position.x = Math.sin(time * 7) * 0.12; this.flames.material.uniforms.uPower.value = s.flame * (1 - off);
    if (this.flames.visible) {
      tmpQ.setFromEuler(tmpE.set(-0.35, -this.turn.rotation.y, 0, 'YXZ')); tmpE.order = 'XYZ';
      this.fire.forEach((f, j) => { const h = f.h * (0.55 + 0.45 * s.flame) * (1 + 0.1 * Math.sin(time * 6 + j * 2.1)); this.flames.setMatrixAt(j, tmpM.compose(tmpV.set(Math.cos(f.a) * f.r, FLOOR + 0.12, Math.sin(f.a) * f.r), tmpQ, tmpS.set(f.w, h, 1))); });
      this.flames.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < 16; j++) { const e = this.bub[j], u = (time * (0.25 + e.v * 0.14) + e.p) % 1, a = j * 2.4, z = (1 - u) * s.flame * (1 - off); tmpM.makeScale(z, z, z).setPosition(Math.cos(a) * (1.5 + u * 0.7) + Math.sin(time * 2 + j) * 0.12, FLOOR + 0.3 + u * 3.2, Math.sin(a) * (1.5 + u * 0.7)); this.sparks.setMatrixAt(j, tmpM); }
      this.sparks.instanceMatrix.needsUpdate = true;
    }

    // steam
    const lidded = B.parts.find((q) => q.type === 'lid' && q.i === i), served = st.action === 'serve' ? sm(0, 0.3, t) : 0;
    const steam = Math.max(cooking * (lidded ? 0.3 : 1), served * 0.7, 0.2 * s.flame) * wet * (1 - off);
    for (const q of this.steam) { const e = q.userData, u = (time * 0.13 * (0.8 + e.r * 0.5) + e.p) % 1; q.material.opacity = 0.22 * steam * Math.pow(Math.sin(u * Math.PI), 1.2); q.material.rotation = e.a + time * 0.12 * (e.r - 0.5); const z = 0.8 + u * 2; q.scale.set(z, z * 1.35, 1); q.position.set(Math.cos(e.a) * e.r * 0.9 + (Math.sin(time * 0.5 + e.a) * 0.25 + 0.35) * u, s.top + 0.15 + u * 2.2, Math.sin(e.a) * e.r * 0.9); }

    // food
    B.contents.rotation.y = s.rot;
    const key = `${p.toFixed(4)}`, dirty = key !== B.key || cooking > 0; B.key = key;
    for (const q of B.parts) {
      const tt = p - q.i, on = q.i === i;
      if (q.type === 'solid') {
        for (const m of q.meshes) m.visible = tt > 0 && p < q.end + 0.8; if (tt <= 0 || p >= q.end + 0.8) continue;
        const it = B.steps[q.i].item, meat = ['chicken', 'mutton', 'beef', 'prawns', 'fish'].includes(it);
        q.mat.color.copy(WHITE); if (BROWNS[it]) q.mat.color.lerp(tmpC.set(BROWNS[it]), Math.min(1, s.cooked * 1.35)); else if (meat) q.mat.color.lerp(tmpC.set(it === 'prawns' ? '#ffb48a' : '#bb8350'), s.cooked * (it === 'prawns' ? 1 : 0.85)); else q.mat.color.multiplyScalar(1 - 0.16 * s.cooked);
        q.coat.value = clamp((s.tint - q.base) * ({ egg: 0.3, sprig: 0.25, herb: 0.1, pandan: 0.25, greenchilli: 0.2, redchilli: 0.2, onion: 0.55, prawn: 0.6, tomato: 0.4, drumstick: 1.15, meat: 1.2 }[q.d.shape] ?? 0.7));
        if (dirty) this._solids(q, tt, s, cooking * wet, time);
      } else if (q.type === 'spoon') { q.g.visible = on && t < 0.98; this._spoons(q, tt, s, p); }
      else if (q.type === 'pour') { q.g.visible = on && t < 0.97; if (on) this._pour(q, t, s, col); }
      else if (q.type === 'stir') { q.w.visible = on; if (on) { const o = 1 - sm(0, 0.14, t) + sm(0.86, 1, t), a = t * 12.5; q.w.position.set(Math.cos(a) * 0.95, Math.max(0.42, s.level) + o * 5.5, -Math.sin(a) * 0.95); q.w.rotation.set(0, 0, 0); q.w.rotateY(a); q.w.rotateZ(-0.42); } }
      else if (q.type === 'lid') { q.w.visible = on; const o = 1 - sm(0, 0.16, t) + sm(0.86, 1, t); q.w.position.set(0.1 + o * 0.5, 1.63 + o * 6 + (o < 0.01 ? Math.abs(Math.sin(time * 17)) * 0.004 : 0), 0); q.w.rotation.z = 0.075 - o * 0.22; }
    }
    // shadows: only when something that casts one has moved
    const pose = `${key}|${this.turn.rotation.y.toFixed(3)}`; this.frame++;
    if (pose !== this.pose || (cooking > 0 && this.frame % 4 === 0) || this.frame < 3) { this.renderer.shadowMap.needsUpdate = true; this.pose = pose; }
    this.camera.updateMatrixWorld(); this.renderer.render(this.scene, this.camera);
  }

  _solids(q, t, s, boil, time) {
    const land = q.grain ? 0.13 : 0.17, span = q.grain ? 0.62 : 0.54, V = q.meshes.length;
    for (let j = 0; j < q.n; j++) {
      const o = q.list[j], a = 0.06 + span * j / q.n, u = clamp((t - a) / land), e = u * u;
      let y = o.f ? Math.max(o.y, s.level + o.s * (0.06 - o.sink * 0.17)) : o.y;
      if (u >= 1 && o.f && !q.grain) y += boil * 0.009 * Math.sin(time * 5 + o.r * 20);
      if (t + q.i > q.end) y += Math.pow(clamp((t + q.i - q.end - 0.1 - 0.15 * o.r) / 0.5), 2) * 7;
      const near = lerp(q.grain ? 0.4 : 0.72, 1, u);
      tmpV.set(o.x * near, lerp(q.grain ? 4.6 : 5.4, y, e), o.z * near);
      tmpQ.copy(o.q); if (u < 1) tmpQ.premultiply(tmpQ2.setFromAxisAngle(o.ax, (1 - u) * o.sp * 0.45));
      const z = u > 0 ? o.s * (q.grain && q.d.shape === 'lentil' ? 1 - 0.35 * s.cooked : q.d.kind === 'solid' && !q.grain ? 1 - 0.07 * s.cooked : 1) : 0;
      q.meshes[j % V].setMatrixAt(Math.floor(j / V), tmpM.compose(tmpV, tmpQ, tmpS.set(z, z, z)));
    }
    for (const m of q.meshes) m.instanceMatrix.needsUpdate = true;
  }

  _spoons(q, t, s, p) {
    const w = 0.52 / q.n, gone = q.merge === 1e9 ? 0 : sm(0.1, 0.7, p - q.merge), rot = -s.rot;
    q.spoons.forEach((o, j) => {
      const a = 0.2 + w * j, tip = sm(a, a + w * 0.4, t), fall = sm(a + w * 0.22, a + w * 0.95, t), out = 1 - sm(0, 0.17, t) + sm(0.8, 0.97, t);
      if (o.mound) { const m = o.mound; m.visible = fall > 0.01 && gone < 0.99 && p < q.end + 0.4; if (m.visible) { const z = 0.44 * o.size * Math.cbrt(fall * o.full); m.position.set(o.x, Math.max(s.level, lerp(BASE, s.top, 0.5)) + 0.012 - gone * 0.05, o.z); m.rotation.y = j * 2 + q.i; m.scale.set(z * (1 + gone * 0.8), 0.17 * o.size * Math.sqrt(fall * o.full) * (1 - gone * 0.9), z * (1 + gone * 0.8)); m.material.opacity = 1 - gone; } }
      if (!q.g.visible) return;
      o.holder.position.set(o.x + Math.cos(o.a) * out * 1.1, 1.95 + out * 4.6, o.z - Math.sin(o.a) * out * 1.1);
      o.holder.scale.setScalar(o.size); o.sp.rotation.x = tip * 1.75 + (tip > 0.05 && tip < 0.99 || fall < 1 && fall > 0 ? Math.sin(t * 260) * 0.035 : 0); // a small shake, as a hand would
      const h = o.sp.userData.heap, f = Math.max(0.001, Math.cbrt((1 - fall) * o.full)); h.visible = fall < 0.99; h.scale.set(0.38 * f, (q.wet ? 0.02 : 0.22) * f, 0.29 * f);
      for (let g = 0; g < q.P; g++) { const [r0, dx, dz] = q.seeds[j * q.P + g], st = a + w * (0.2 + r0 * 0.66), u = (t - st) / 0.05, live = u > 0 && u < 1 ? 1 : 0; tmpV.set(o.x + dx * (0.45 + u), lerp(1.88, s.top, u * u), o.z + dz * (0.45 + u)); q.dust.setMatrixAt(j * q.P + g, tmpM.makeScale(live, q.wet ? live * 1.7 : live, live).setPosition(tmpV)); }
    });
    if (q.g.visible) q.dust.instanceMatrix.needsUpdate = true;
  }

  _pour(q, t, s) {
    const out = 1 - sm(0, 0.17, t) + sm(0.82, 0.97, t), tip = sm(0.16, 0.36, t) * (1 - sm(0.7, 0.82, t)), a = tip * 1.35;
    q.w.position.set(1.05 + out * 0.8, 2.15 + out * 4.8, -0.25); q.w.rotation.z = a;
    q.w.userData.top.visible = tip < 0.35;
    const sx = -0.68, sy = 0.55, x = q.w.position.x + sx * Math.cos(a) - sy * Math.sin(a), y = q.w.position.y + sx * Math.sin(a) + sy * Math.cos(a);
    const head = sm(0.3, 0.37, t), tail = sm(0.7, 0.76, t), hi = lerp(y, s.top, tail), lo = lerp(y, s.top, head), S = q.stream;
    S.visible = hi - lo > 0.02; S.scale.set(1, Math.max(0.01, hi - lo), 1.15); S.position.set(x, (hi + lo) / 2, -0.25);
  }
}
