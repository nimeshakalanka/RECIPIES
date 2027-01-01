// Priya Dream Kitchen: no dependencies, just Node 18+.   Start with:  node server.js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import seed, { ADDED } from './seed-complete.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB = path.join(DATA, 'db.json');
const PORT = Number(process.env.PORT) || 4173;
const KITCHEN = 'Priya Dream Kitchen';

const cleanSinhala = (value) => {
  if (typeof value === 'string') {
    return value.replace(/\s*\([^)]*[\u0D80-\u0DFF][^)]*\)/g, '').replace(/[\u0D80-\u0DFF]+/g, '').replace(/\s{2,}/g, ' ').trim();
  }
  if (Array.isArray(value)) return value.map(cleanSinhala);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanSinhala(item)]));
  return value;
};
const cleanSeed = cleanSinhala(seed);

// ---------- storage: one JSON file, written atomically ----------
fs.mkdirSync(DATA, { recursive: true });
let db = fs.existsSync(DB)
  ? JSON.parse(fs.readFileSync(DB, 'utf8'))
  : { secret: crypto.randomBytes(32).toString('hex'), password: null, recipes: cleanSeed, guests: [], catalogVersion: 'srilankan-17' };
db = cleanSinhala(db);
if (db.catalogVersion !== 'srilankan-17') {
  db.recipes = cleanSeed;
  db.guests = (db.guests || []).map((g) => ({ ...g, recipes: [] }));
  db.catalogVersion = 'srilankan-17';
}
const addedBefore = db.added || [];
for (const r of cleanSeed) if (ADDED.includes(r.id) && !addedBefore.includes(r.id) && !db.recipes.some((x) => x.id === r.id)) db.recipes.push(r);
db.added = ADDED;
function save() {
  fs.writeFileSync(DB + '.tmp', JSON.stringify(db, null, 2));
  fs.renameSync(DB + '.tmp', DB);
}
save();

// ---------- password + login cookie ----------
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const ENV_PW = process.env.ADMIN_PASSWORD;
const checkPw = (pw) => ENV_PW ? same(hash(pw, 'env'), hash(ENV_PW, 'env')) : !!db.password && same(hash(pw, db.password.salt), db.password.hash);
const hasPw = () => !!(ENV_PW || db.password);
// Tied to the password, so changing it signs everyone out.
const sign = (v) => crypto.createHmac('sha256', db.secret + (ENV_PW || db.password?.hash || '')).update(v).digest('hex');
function loggedIn(req) {
  const m = /(?:^|;\s*)pdk=(\d+)\.([0-9a-f]+)/.exec(req.headers.cookie || '');
  return !!m && hasPw() && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
}
function setCookie(req, res) {
  const exp = String(Date.now() + 30 * 864e5);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `pdk=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`);
}
// The first password can only be chosen on the computer running the server.
const isLocal = (req) => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '') && !req.headers['x-forwarded-for']
  && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '');
let fails = [];

// ---------- cleaning what the admin sends ----------
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const num = (v, max) => Math.min(max, Math.max(0, Number(v) || 0));
const ACTIONS = ['heat', 'add', 'stir', 'cook', 'empty', 'serve'];
function cleanRecipe(b) {
  const name = str(b.name, 80);
  if (!name) throw new Error('Give the recipe a name.');
  const steps = (Array.isArray(b.steps) ? b.steps : []).slice(0, 40).filter((s) => ACTIONS.includes(s?.action)).map((s) => {
    const o = { action: s.action, note: str(s.note, 240) };
    if (s.action === 'add') Object.assign(o, { item: str(s.item, 30), label: str(s.label, 50), qty: num(s.qty, 100000), unit: str(s.unit, 12) });
    if (s.action === 'cook') Object.assign(o, { minutes: num(s.minutes, 1440), lid: !!s.lid });
    return o;
  });
  if (!steps.length) throw new Error('Add at least one step.');
  return { name, blurb: str(b.blurb, 160), serves: num(b.serves, 100), minutes: num(b.minutes, 1440), tone: str(b.tone, 12), steps };
}
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
const rand = (n) => Array.from(crypto.randomBytes(n), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

// ---------- http ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
function send(req, res, code, body, type, cache = 'no-store') {
  let buf = Buffer.from(body);
  res.setHeader('Content-Type', type); res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (!type.startsWith('font') && buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { buf = zlib.gzipSync(buf); res.setHeader('Content-Encoding', 'gzip'); }
  res.writeHead(code); res.end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, code, o) => send(req, res, code, JSON.stringify(o), 'application/json; charset=utf-8');
async function body(req) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Error('Expected JSON.');
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > 200000) throw new Error('That is too large.'); parts.push(c); }
  return JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
}
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (f) => fs.readFileSync(path.join(PUBLIC, f), 'utf8');

async function api(req, res, url) {
  const out = (o, code = 200) => json(req, res, code, o);
  const [, , kind, id] = url.pathname.split('/');
  const m = req.method;

  if (kind === 'guest' && m === 'GET') { // the only public data: one guest's own recipes
    const g = db.guests.find((x) => x.slug === id);
    if (!g) return out({ error: 'not found' }, 404);
    return out({ name: g.name, message: g.message, recipes: g.recipes.map((r) => db.recipes.find((x) => x.id === r)).filter(Boolean) });
  }
  if (kind === 'session') {
    if (m === 'GET') return out({ in: loggedIn(req), setup: !hasPw(), local: isLocal(req) });
    if (m === 'DELETE') { res.setHeader('Set-Cookie', 'pdk=; Path=/; Max-Age=0'); return out({ ok: true }); }
    if (m === 'POST') {
      const pw = String((await body(req)).password || '').slice(0, 200);
      if (!hasPw()) {
        if (!isLocal(req)) return out({ error: 'Set ADMIN_PASSWORD on the server first.' }, 403);
        if (pw.length < 8) return out({ error: 'Use at least 8 characters.' }, 400);
        const salt = crypto.randomBytes(16).toString('hex');
        db.password = { salt, hash: hash(pw, salt) }; save();
      } else {
        fails = fails.filter((t) => t > Date.now() - 6e5);
        if (fails.length >= 20) return out({ error: 'Too many tries. Wait 10 minutes.' }, 429);
        if (!checkPw(pw)) { fails.push(Date.now()); return out({ error: 'That password is not right.' }, 401); }
      }
      setCookie(req, res); return out({ ok: true });
    }
  }
  if (!loggedIn(req)) return out({ error: 'Please sign in.' }, 401);

  if (kind === 'all' && m === 'GET') return out({ recipes: db.recipes, guests: db.guests });
  if (kind === 'recipes') {
    if (m === 'POST') {
      const r = cleanRecipe(await body(req));
      r.id = (slugify(r.name) || 'recipe') + '-' + rand(4);
      db.recipes.push(r); save(); return out(r);
    }
    const i = db.recipes.findIndex((r) => r.id === id);
    if (i < 0) return out({ error: 'That recipe no longer exists.' }, 404);
    if (m === 'PUT') { const r = cleanRecipe(await body(req)); r.id = id; db.recipes[i] = r; save(); return out(r); }
    if (m === 'DELETE') { db.recipes.splice(i, 1); for (const g of db.guests) g.recipes = g.recipes.filter((x) => x !== id); save(); return out({ ok: true }); }
  }
  if (kind === 'guests') {
    if (m === 'POST') {
      const b = await body(req), name = str(b.name, 60);
      const recipes = [...new Set(Array.isArray(b.recipes) ? b.recipes : [])].filter((r) => db.recipes.some((x) => x.id === r));
      if (!name) throw new Error('Type the guest name.');
      if (!recipes.length) throw new Error('Choose at least one recipe.');
      const g = { slug: (slugify(name) || 'guest') + '-' + rand(6), name, message: str(b.message, 300), recipes, created: new Date().toISOString() };
      db.guests.unshift(g); save(); return out(g);
    }
    const i = db.guests.findIndex((g) => g.slug === id);
    if (i < 0) return out({ error: 'That link no longer exists.' }, 404);
    if (m === 'DELETE') { db.guests.splice(i, 1); save(); return out({ ok: true }); }
  }
  out({ error: 'not found' }, 404);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (!['GET', 'HEAD'].includes(req.method)) return send(req, res, 405, 'Not allowed', TYPES['.txt']);
    if (url.pathname === '/') return send(req, res, 200, page('admin.html'), TYPES['.html']);
    const g = /^\/g\/([a-z0-9-]+)\/?$/.exec(url.pathname);
    if (g) { // one page file serves every guest; only the title is filled in here
      const guest = db.guests.find((x) => x.slug === g[1]);
      const title = guest ? `${guest.name}, here are your recipes` : 'Recipes';
      return send(req, res, guest ? 200 : 404, page('guest.html').replaceAll('{{TITLE}}', () => esc(`${title} | ${KITCHEN}`)), TYPES['.html']);
    }
    const file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
    if (file.startsWith(PUBLIC + path.sep) && !file.endsWith('.html') && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const fixed = /[\\/](lib|fonts)[\\/]/.test(file);
      return send(req, res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream', fixed ? 'public, max-age=604800' : 'no-cache');
    }
    send(req, res, 404, 'Page not found', TYPES['.txt']);
  } catch (e) {
    if (!res.headersSent) json(req, res, 400, { error: e instanceof SyntaxError || e instanceof URIError ? 'Bad request.' : e.message });
  }
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. The site may already be running: http://localhost:${PORT}` : e.message); process.exit(1); }).listen(PORT, () => console.log(`${KITCHEN} is running: http://localhost:${PORT}`));
