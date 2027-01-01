import seed, { ADDED } from '../seed-complete.js';

const KITCHEN = 'Priya Dream Kitchen';
const CATALOG_VERSION = 'srilankan-17';
const ACTIONS = ['heat', 'add', 'stir', 'cook', 'empty', 'serve'];
const COOKIE_MAX_AGE_MS = 30 * 864e5;
const MAX_LOGIN_FAILS = 20;
const LOGIN_WINDOW_MS = 6e5;
const encoder = new TextEncoder();

// ---------- seed & text helpers ----------
const cleanSinhala = (value) => {
  if (typeof value === 'string') {
    return value
      .replace(/\s*\([^)]*[\u0D80-\u0DFF][^)]*\)/g, '')
      .replace(/[\u0D80-\u0DFF]+/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  if (Array.isArray(value)) return value.map(cleanSinhala);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanSinhala(v)]));
  }
  return value;
};
const cleanSeed = cleanSinhala(seed);

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const num = (v, max) => Math.min(max, Math.max(0, Number(v) || 0));
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function rand(n) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- crypto helpers (Web Crypto API) ----------
async function hmacHex(keyStr, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(keyStr),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return toHex(sig);
}

async function timingSafeEqualStr(a, b) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode('pdk-compare'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const [sa, sb] = await Promise.all([
    crypto.subtle.sign('HMAC', key, encoder.encode(String(a))),
    crypto.subtle.sign('HMAC', key, encoder.encode(String(b))),
  ]);
  const x = new Uint8Array(sa);
  const y = new Uint8Array(sb);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// ---------- validation ----------
function cleanRecipe(b) {
  const name = str(b.name, 80);
  if (!name) throw new Error('Give the recipe a name.');
  const steps = (Array.isArray(b.steps) ? b.steps : [])
    .slice(0, 40)
    .filter((s) => ACTIONS.includes(s?.action))
    .map((s) => {
      const o = { action: s.action, note: str(s.note, 240) };
      if (s.action === 'add') {
        Object.assign(o, {
          item: str(s.item, 30),
          label: str(s.label, 50),
          qty: num(s.qty, 100000),
          unit: str(s.unit, 12),
        });
      }
      if (s.action === 'cook') {
        Object.assign(o, { minutes: num(s.minutes, 1440), lid: !!s.lid });
      }
      return o;
    });
  if (!steps.length) throw new Error('Add at least one step.');
  return {
    name,
    blurb: str(b.blurb, 160),
    serves: num(b.serves, 100),
    minutes: num(b.minutes, 1440),
    tone: str(b.tone, 12) || 'leaf',
    steps,
  };
}

// ---------- D1 helpers ----------
function rowToRecipe(row) {
  return {
    id: row.id,
    name: row.name,
    blurb: row.blurb,
    serves: row.serves,
    minutes: row.minutes,
    tone: row.tone,
    steps: JSON.parse(row.steps_json || '[]'),
  };
}

function rowToGuest(row) {
  return {
    slug: row.slug,
    name: row.name,
    message: row.message,
    recipes: JSON.parse(row.recipes_json || '[]'),
    created: row.created,
  };
}

async function ensureSeeded(db) {
  const versionRow = await db.prepare('SELECT value FROM meta WHERE key = ?').bind('catalogVersion').first();
  if (versionRow?.value === CATALOG_VERSION) return;

  const stmts = [
    db.prepare('DELETE FROM recipes'),
    ...cleanSeed.map((r, idx) =>
      db
        .prepare(
          'INSERT INTO recipes (id, name, blurb, serves, minutes, tone, steps_json, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(r.id, r.name, r.blurb || '', r.serves || 0, r.minutes || 0, r.tone || 'leaf', JSON.stringify(r.steps || []), idx)
    ),
    db
      .prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .bind('catalogVersion', CATALOG_VERSION),
  ];

  // Clear recipe references only if resetting from an older catalog version
  if (versionRow) {
    stmts.push(db.prepare("UPDATE guests SET recipes_json = '[]'"));
  }
  await db.batch(stmts);
}

// Puts recipes that came after the first launch into the site, once each.
// A recipe the admin later edits or deletes is left that way.
async function ensureAdded(db) {
  const want = JSON.stringify(ADDED);
  const row = await db.prepare('SELECT value FROM meta WHERE key = ?').bind('added').first();
  if (row?.value === want) return;
  const done = new Set(JSON.parse(row?.value || '[]'));
  const fresh = cleanSeed.filter((r) => ADDED.includes(r.id) && !done.has(r.id));
  await db.batch([
    ...fresh.map((r) =>
      db
        .prepare(
          'INSERT OR IGNORE INTO recipes (id, name, blurb, serves, minutes, tone, steps_json, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM recipes))'
        )
        .bind(r.id, r.name, r.blurb || '', r.serves || 0, r.minutes || 0, r.tone || 'leaf', JSON.stringify(r.steps || []))
    ),
    db
      .prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .bind('added', want),
  ]);
}

async function getSessionSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  const existing = await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind('secret').first();
  if (existing?.value) return existing.value;
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const generated = toHex(bytes);
  await env.DB.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)').bind('secret', generated).run();
  const row = await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind('secret').first();
  return row.value;
}

async function listRecipes(db) {
  const { results } = await db.prepare('SELECT * FROM recipes ORDER BY sort_order ASC, rowid ASC').all();
  return (results || []).map(rowToRecipe);
}

async function listGuests(db) {
  const { results } = await db.prepare('SELECT * FROM guests ORDER BY created DESC').all();
  return (results || []).map(rowToGuest);
}

// ---------- response helpers ----------
function securityHeaders(type, cache = 'no-store') {
  return {
    'Content-Type': type,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'SAMEORIGIN',
  };
}

function send(status, body, type, cache = 'no-store', extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: { ...securityHeaders(type, cache), ...extraHeaders },
  });
}

function json(status, obj, extraHeaders = {}) {
  return send(status, JSON.stringify(obj), 'application/json; charset=utf-8', 'no-store', extraHeaders);
}

async function readJson(req) {
  const ct = req.headers.get('content-type') || '';
  if (!/^application\/json/i.test(ct)) throw new Error('Expected JSON.');
  const text = await req.text();
  if (text.length > 200000) throw new Error('That is too large.');
  return JSON.parse(text || '{}');
}

// ---------- auth helpers ----------
async function getAuthKey(env) {
  const secret = await getSessionSecret(env);
  return secret + (env.ADMIN_PASSWORD || '');
}

async function signExp(env, exp) {
  return hmacHex(await getAuthKey(env), exp);
}

async function isLoggedIn(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const cookie = req.headers.get('cookie') || '';
  const m = /(?:^|;\s*)pdk=(\d+)\.([0-9a-f]+)/.exec(cookie);
  if (!m) return false;
  if (Number(m[1]) <= Date.now()) return false;
  const expected = await signExp(env, m[1]);
  return timingSafeEqualStr(m[2], expected);
}

async function buildSessionCookie(req, env, url) {
  const exp = String(Date.now() + COOKIE_MAX_AGE_MS);
  const sig = await signExp(env, exp);
  const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  return `pdk=${exp}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${isHttps ? '; Secure' : ''}`;
}

// ---------- API router ----------
async function handleApi(req, env, url) {
  const [, , kind, id] = url.pathname.split('/');
  const m = req.method;
  const db = env.DB;

  if (kind === 'guest' && m === 'GET') {
    if (!id) return json(404, { error: 'not found' });
    const gRow = await db.prepare('SELECT * FROM guests WHERE slug = ?').bind(id).first();
    if (!gRow) return json(404, { error: 'not found' });
    const guest = rowToGuest(gRow);
    const allRecipes = await listRecipes(db);
    const byId = new Map(allRecipes.map((r) => [r.id, r]));
    return json(200, {
      name: guest.name,
      message: guest.message,
      recipes: guest.recipes.map((rid) => byId.get(rid)).filter(Boolean),
    });
  }

  if (kind === 'session') {
    const hasPw = !!env.ADMIN_PASSWORD;
    if (m === 'GET') {
      return json(200, { in: await isLoggedIn(req, env), setup: !hasPw, local: false });
    }
    if (m === 'DELETE') {
      return json(200, { ok: true }, { 'Set-Cookie': 'pdk=; Path=/; Max-Age=0' });
    }
    if (m === 'POST') {
      const pw = String((await readJson(req)).password || '').slice(0, 200);
      if (!hasPw) {
        return json(403, { error: 'Set ADMIN_PASSWORD on the server first.' });
      }
      const cutoff = Date.now() - LOGIN_WINDOW_MS;
      await db.prepare('DELETE FROM login_attempts WHERE ts <= ?').bind(cutoff).run();
      const countRow = await db.prepare('SELECT COUNT(*) as n FROM login_attempts').first();
      if ((countRow?.n || 0) >= MAX_LOGIN_FAILS) {
        return json(429, { error: 'Too many tries. Wait 10 minutes.' });
      }
      const ok = await timingSafeEqualStr(pw, env.ADMIN_PASSWORD);
      if (!ok) {
        await db.prepare('INSERT INTO login_attempts (ts) VALUES (?)').bind(Date.now()).run();
        return json(401, { error: 'That password is not right.' });
      }
      const cookie = await buildSessionCookie(req, env, url);
      return json(200, { ok: true }, { 'Set-Cookie': cookie });
    }
  }

  if (!(await isLoggedIn(req, env))) {
    return json(401, { error: 'Please sign in.' });
  }

  if (kind === 'all' && m === 'GET') {
    const [recipes, guests] = await Promise.all([listRecipes(db), listGuests(db)]);
    return json(200, { recipes, guests });
  }

  if (kind === 'recipes') {
    if (m === 'POST') {
      const r = cleanRecipe(await readJson(req));
      r.id = `${slugify(r.name) || 'recipe'}-${rand(4)}`;
      const maxRow = await db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM recipes').first();
      await db
        .prepare(
          'INSERT INTO recipes (id, name, blurb, serves, minutes, tone, steps_json, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(r.id, r.name, r.blurb, r.serves, r.minutes, r.tone, JSON.stringify(r.steps), (maxRow?.m ?? -1) + 1)
        .run();
      return json(200, r);
    }
    if (!id) return json(404, { error: 'That recipe no longer exists.' });
    const existing = await db.prepare('SELECT id FROM recipes WHERE id = ?').bind(id).first();
    if (!existing) return json(404, { error: 'That recipe no longer exists.' });

    if (m === 'PUT') {
      const r = cleanRecipe(await readJson(req));
      r.id = id;
      await db
        .prepare('UPDATE recipes SET name = ?, blurb = ?, serves = ?, minutes = ?, tone = ?, steps_json = ? WHERE id = ?')
        .bind(r.name, r.blurb, r.serves, r.minutes, r.tone, JSON.stringify(r.steps), id)
        .run();
      return json(200, r);
    }
    if (m === 'DELETE') {
      const { results } = await db.prepare('SELECT slug, recipes_json FROM guests').all();
      const updates = [];
      for (const row of results || []) {
        const list = JSON.parse(row.recipes_json || '[]');
        const next = list.filter((x) => x !== id);
        if (next.length !== list.length) {
          updates.push(db.prepare('UPDATE guests SET recipes_json = ? WHERE slug = ?').bind(JSON.stringify(next), row.slug));
        }
      }
      await db.batch([db.prepare('DELETE FROM recipes WHERE id = ?').bind(id), ...updates]);
      return json(200, { ok: true });
    }
  }

  if (kind === 'guests') {
    if (m === 'POST') {
      const b = await readJson(req);
      const name = str(b.name, 60);
      const rawRecipes = [...new Set(Array.isArray(b.recipes) ? b.recipes : [])];
      const { results } = await db.prepare('SELECT id FROM recipes').all();
      const validIds = new Set((results || []).map((r) => r.id));
      const recipes = rawRecipes.filter((rid) => validIds.has(rid));
      if (!name) throw new Error('Type the guest name.');
      if (!recipes.length) throw new Error('Choose at least one recipe.');
      const g = {
        slug: `${slugify(name) || 'guest'}-${rand(6)}`,
        name,
        message: str(b.message, 300),
        recipes,
        created: new Date().toISOString(),
      };
      await db
        .prepare('INSERT INTO guests (slug, name, message, recipes_json, created) VALUES (?, ?, ?, ?, ?)')
        .bind(g.slug, g.name, g.message, JSON.stringify(g.recipes), g.created)
        .run();
      return json(200, g);
    }
    if (!id) return json(404, { error: 'That link no longer exists.' });
    const existing = await db.prepare('SELECT slug FROM guests WHERE slug = ?').bind(id).first();
    if (!existing) return json(404, { error: 'That link no longer exists.' });
    if (m === 'DELETE') {
      await db.prepare('DELETE FROM guests WHERE slug = ?').bind(id).run();
      return json(200, { ok: true });
    }
  }

  return json(404, { error: 'not found' });
}

// ---------- Worker entry ----------
export default {
  async fetch(req, env) {
    try {
      const url = new URL(req.url);

      if (url.pathname.startsWith('/api/')) {
        await ensureSeeded(env.DB);
        await ensureAdded(env.DB);
        return await handleApi(req, env, url);
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return send(405, 'Not allowed', 'text/plain; charset=utf-8');
      }

      if (url.pathname === '/') {
        const asset = await env.ASSETS.fetch(new Request(new URL('/admin.html', url), req));
        const html = req.method === 'HEAD' ? null : await asset.text();
        return send(200, html, 'text/html; charset=utf-8', 'no-store');
      }

      const gMatch = /^\/g\/([a-z0-9-]+)\/?$/.exec(url.pathname);
      if (gMatch) {
        await ensureSeeded(env.DB);
        const guest = await env.DB.prepare('SELECT name FROM guests WHERE slug = ?').bind(gMatch[1]).first();
        const title = guest ? `${guest.name}, here are your recipes` : 'Recipes';
        const asset = await env.ASSETS.fetch(new Request(new URL('/guest.html', url), req));
        const raw = await asset.text();
        const html = req.method === 'HEAD' ? null : raw.replaceAll('{{TITLE}}', () => esc(`${title} | ${KITCHEN}`));
        return send(guest ? 200 : 404, html, 'text/html; charset=utf-8', 'no-store');
      }

      if (url.pathname.endsWith('.html')) {
        return send(404, 'Page not found', 'text/plain; charset=utf-8');
      }

      return env.ASSETS.fetch(req);
    } catch (e) {
      return json(400, { error: e instanceof SyntaxError ? 'Bad request.' : e.message || 'Something went wrong.' });
    }
  },
};
