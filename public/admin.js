import { ITEMS, ACTIONS, UNITS, TONES, phrase, phraseText } from './items.js';

const app = document.getElementById('app');
// el('button.btn', { onclick }, 'Save'): text is always set as text, never as HTML.
function el(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else if (k === 'tone') e.style.setProperty('--tone', (TONES[v] || TONES.leaf).bg); else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((k) => k != null && k !== false && k !== '')); return e;
}
const icon = (d, label, onclick, disabled) => { const b = el('button.ic', { type: 'button', 'aria-label': label, title: label, onclick, disabled }); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return b; };
const UP = 'M12 19V5M6 11l6-6 6 6', DOWN = 'M12 5v14M6 13l6 6 6-6', X = 'M6 6l12 12M18 6L6 18';
async function call(method, path, body) {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }).catch(() => { throw new Error('Cannot reach the site. Check that it is running.'); });
  const o = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'session') { login({ setup: false }); }
  if (!r.ok) throw new Error(o.error || 'Something went wrong.');
  return o;
}
let timer; const toast = (t) => { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => e.classList.remove('on'), 2800); };
const tryIt = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
const linkOf = (g) => `${location.origin}/g/${g.slug}`;
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Link copied'); } catch { toast('Press and hold the link to copy it'); } }
const waText = (g) => `Hi ${g.name}, here are the recipes you cooked at Priya Dream Kitchen: ${linkOf(g)}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let data = { recipes: [], guests: [] }, draft = { name: '', message: '', recipes: [] }, made = null, dirty = false, stopPreview = null;
const refresh = async () => { data = await call('GET', 'all'); };

boot();
async function boot() { const s = await call('GET', 'session').catch((e) => { app.replaceChildren(el('p', {}, e.message)); }); if (!s) return; if (s.in) { await refresh(); show('make'); } else login(s); }

function login(s) {
  stopPreview?.();
  const pw = el('input', { type: 'password', autocomplete: s.setup ? 'new-password' : 'current-password', required: true, minlength: s.setup ? 8 : null }), err = el('p.err', { role: 'alert' });
  const blocked = s.setup && !s.local;
  app.replaceChildren(el('main.login', {}, el('form', { onsubmit: async (e) => { e.preventDefault(); try { await call('POST', 'session', { password: pw.value }); await refresh(); show('make'); } catch (x) { err.textContent = x.message; } } },
    el('h1', {}, 'Priya Dream Kitchen'),
    blocked ? el('p', {}, 'This site has no admin password yet. Set ADMIN_PASSWORD on the server, then reload.') : [
      el('p', {}, s.setup ? 'Welcome. Choose a password for this admin site. Guests never need it.' : 'Sign in to choose recipes and make guest links.'),
      el('label', {}, s.setup ? 'New password, 8 characters or more' : 'Password', pw), err, el('button.btn', {}, s.setup ? 'Save password' : 'Sign in')])));
  if (!blocked) pw.focus();
}

function show(view, arg) {
  if (dirty && !confirm('Leave without saving this recipe?')) return;
  dirty = false; stopPreview?.(); stopPreview = null;
  const tab = (id, label) => el('button', { type: 'button', 'aria-current': (view === id || (id === 'recipes' && view === 'edit')) && 'page', onclick: () => show(id) }, label);
  const main = el('main.wrap');
  app.replaceChildren(el('nav.top', {}, el('a.brand', { href: 'https://priyadreamkitchen.netlify.app/', target: '_blank', rel: 'noreferrer', title: 'Open our main website' }, el('img', { src: 'https://priyadreamkitchen.netlify.app/images/logo-black.png', alt: '', onerror: (e) => e.target.remove() }), el('span', {}, 'Priya Dream Kitchen')), tab('make', 'Make a link'), tab('recipes', 'Recipes'), tab('guests', 'Guest links'),
    el('button', { type: 'button', onclick: tryIt(async () => { await call('DELETE', 'session'); location.reload(); }) }, 'Sign out')), main);
  ({ make, recipes, guests, edit })[view](main, arg); scrollTo(0, 0);
}

// ---------- make a link ----------
function make(main) {
  const side = el('aside.side'), grid = el('div.grid');
  const cards = data.recipes.map((r) => {
    const box = el('input', { type: 'checkbox', checked: draft.recipes.includes(r.id), onchange: () => { draft.recipes = box.checked ? [...draft.recipes, r.id] : draft.recipes.filter((x) => x !== r.id); made = null; paint(); } }), num = el('i', { 'aria-hidden': 'true' });
    const card = el('label.pick', { tone: r.tone }, box, num, el('h3', {}, r.name), el('span', {}, plural(r.steps.length, 'step')));
    return { r, box, num, card };
  });
  grid.append(...cards.map((c) => c.card));
  const name = el('input', { value: draft.name, maxlength: 60, autocomplete: 'off', oninput: () => { draft.name = name.value; ready(); } });
  const msg = el('textarea', { rows: 2, maxlength: 300, oninput: () => { draft.message = msg.value; } }); msg.value = draft.message;
  const go = el('button.btn.big', { type: 'submit' }, 'Make link'), ready = () => { go.disabled = !draft.name.trim() || !draft.recipes.length; };
  function paint() {
    for (const c of cards) { const i = draft.recipes.indexOf(c.r.id); c.box.checked = i >= 0; c.num.textContent = i >= 0 ? i + 1 : ''; }
    if (made) return side.replaceChildren(...result(made));
    const move = (i, d) => { const a = draft.recipes; [a[i], a[i + d]] = [a[i + d], a[i]]; paint(); };
    side.replaceChildren(el('form', { style: 'display:grid;gap:16px', onsubmit: (e) => { e.preventDefault(); tryIt(async () => { go.disabled = true; try { made = await call('POST', 'guests', draft); } finally { ready(); } data.guests.unshift(made); draft = { name: '', message: '', recipes: [] }; name.value = msg.value = ''; paint(); side.scrollIntoView({ block: 'nearest' }); })(); } },
      el('h2', {}, 'Guest link'), el('label', {}, 'Guest name', name),
      draft.recipes.length ? el('ol.chosen', {}, draft.recipes.map((id, i) => el('li', {}, el('span', {}, data.recipes.find((r) => r.id === id)?.name), icon(UP, 'Move up', () => move(i, -1), !i), icon(DOWN, 'Move down', () => move(i, 1), i === draft.recipes.length - 1)))) : el('p.soft', {}, 'Tick the recipes this guest cooked.'),
      el('label', {}, 'Message (optional)', msg), go)); ready();
  }
  function result(g) {
    return [el('h2', {}, `Link for ${g.name}`), el('p.link', {}, linkOf(g)), isLocal() && localNote(),
      el('button.btn.main', { type: 'button', onclick: () => copy(linkOf(g)) }, 'Copy link'),
      el('div.row', {}, el('a.btn', { href: linkOf(g), target: '_blank' }, 'Open page'), el('a.btn', { href: 'https://wa.me/?text=' + encodeURIComponent(waText(g)), target: '_blank', rel: 'noreferrer' }, 'Send on WhatsApp')),
      el('button.btn', { type: 'button', onclick: () => { made = null; paint(); name.focus(); } }, 'Make another link')];
  }
  main.append(el('div.head', {}, el('div', {}, el('h1', {}, 'What did your guest cook?'), el('p.soft', {}, 'Tick the recipes, type their name, then make the link.'))), el('div.make', {}, data.recipes.length ? grid : el('div.empty', {}, el('p', {}, 'No recipes yet. Add your first one.'), el('button.btn.main', { onclick: () => show('edit') }, 'Add recipe')), side));
  paint();
}
const isLocal = () => /^(localhost|127\.|\[::1\])/.test(location.hostname);
const localNote = () => el('p.warn', {}, 'This link opens only on this computer for now. Guests can open it once the site is online.');

// ---------- recipes ----------
function recipes(main) {
  main.append(el('div.head', {}, el('h1', {}, 'Recipes'), el('button.btn.main', { type: 'button', onclick: () => show('edit') }, 'Add recipe')),
    data.recipes.length ? el('ul.list', {}, data.recipes.map((r) => el('li', {}, el('div.grow', {}, el('b', {}, r.name), el('p.soft', {}, [plural(r.steps.length, 'step'), r.minutes && `${r.minutes} minutes`].filter(Boolean).join(', '))),
      el('button.btn', { type: 'button', onclick: () => show('edit', r) }, 'Edit'),
      el('button.btn', { type: 'button', onclick: () => show('edit', { ...structuredClone(r), id: null, name: r.name + ' (copy)' }) }, 'Copy'),
      el('button.btn.danger', { type: 'button', onclick: tryIt(async () => {
        const n = data.guests.filter((g) => g.recipes.includes(r.id)).length;
        if (!confirm(`Delete ${r.name}? This cannot be undone.` + (n ? ` It will also disappear from ${plural(n, 'guest link')}.` : ''))) return;
        await call('DELETE', 'recipes/' + r.id); draft.recipes = draft.recipes.filter((x) => x !== r.id); await refresh(); show('recipes'); toast('Recipe deleted'); }) }, 'Delete')))) : el('p.empty', {}, 'No recipes yet. Press Add recipe to write your first one.'));
}

// ---------- guest links ----------
function guests(main) {
  const list = el('ul.list'), find = el('input', { type: 'search', placeholder: 'Search by guest name', 'aria-label': 'Search by guest name', oninput: () => paint() });
  const paint = () => { const q = find.value.trim().toLowerCase(), rows = data.guests.filter((g) => g.name.toLowerCase().includes(q));
    list.replaceChildren(...(rows.length ? rows.map((g) => el('li', {}, el('div.grow', {}, el('b', {}, g.name), el('p.soft', {}, g.recipes.map((id) => data.recipes.find((r) => r.id === id)?.name).filter(Boolean).join(', ') || 'No recipes left'), el('p.soft.small', {}, new Date(g.created).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))),
      el('button.btn', { type: 'button', onclick: () => copy(linkOf(g)) }, 'Copy link'), el('a.btn', { href: linkOf(g), target: '_blank' }, 'Open'),
      el('button.btn.danger', { type: 'button', onclick: tryIt(async () => { if (!confirm(`Delete the link for ${g.name}? It will stop working for them.`)) return; await call('DELETE', 'guests/' + g.slug); if (made?.slug === g.slug) made = null; await refresh(); show('guests'); toast('Link deleted'); }) }, 'Delete'))) : [el('li', {}, el('p', {}, 'No guest has that name.'))])); };
  main.append(el('div.head', {}, el('h1', {}, 'Guest links'), data.guests.length > 0 && el('div', { style: 'width:min(320px,100%)' }, find)), ...(isLocal() && data.guests.length ? [el('div', { style: 'margin-bottom:16px' }, localNote())] : []),
    data.guests.length ? list : el('div.empty.row', {}, el('p', {}, 'Links you make will be kept here.'), el('button.btn.main', { onclick: () => show('make') }, 'Make a link')));
  if (data.guests.length) paint();
}

// ---------- recipe editor with live 3D ----------
function edit(main, src) {
  const r = structuredClone(src || { name: '', blurb: '', serves: 4, minutes: 30, tone: 'leaf', steps: [] });
  let at = 0, kitchen = null, P = r.steps.length, target = P;
  const err = el('p.err', { role: 'alert' }), list = el('ol.steps'), canvas = el('canvas', { 'aria-label': '3D preview' }), title = el('h3'), range = el('input', { type: 'range', min: 0, step: 0.01, 'aria-label': 'Move through the recipe', oninput: () => { P = target = +range.value; mark(); } });
  const preview = el('aside.preview', { tone: r.tone }, canvas, el('div', {}, title, range));
  const field = (key, label, cls, props = {}, tag = 'input') => { const i = el(tag, { ...props, value: r[key], oninput: () => { r[key] = props.type === 'number' ? +i.value : i.value; dirty = true; if (key === 'tone') preview.style.setProperty('--tone', TONES[r.tone].bg); } }, props.kids); if (tag === 'select') i.value = r[key]; return el('label.' + cls, {}, label, i); };
  const num = { type: 'number', min: 0, step: 'any', inputmode: 'decimal' };

  const mark = () => { at = Math.min(r.steps.length - 1, Math.max(0, Math.ceil(target > P ? target : P) - 1)); [...list.children].forEach((c, i) => c.classList.toggle('on', i === at)); const s = r.steps[at]; if (!s) return title.replaceChildren('Add a step to see it here'); const p = phrase(s); title.replaceChildren(...[p.before + ' ', p.amount && el('em', {}, p.amount + ' '), p.after].filter(Boolean)); };
  const changed = () => { dirty = true; kitchen?.forget(); mark(); };
  const play = (i) => { P = i; target = i + 1; mark(); };
  function paint() {
    range.max = Math.max(1, r.steps.length); range.disabled = !r.steps.length;
    list.replaceChildren(...r.steps.map((s, i) => box(s, i))); P = target = Math.min(P, r.steps.length); mark();
  }
  function box(s, i) {
    const head = el('b', {}, `${i + 1}. ${phraseText(s)}`), upd = () => { head.textContent = `${i + 1}. ${phraseText(s)}`; changed(); play(i); };
    const inp = (key, label, cls, props = {}) => { const e = el('input', { ...props, value: s[key] ?? '', oninput: () => { s[key] = props.type === 'number' ? +e.value : e.value; if (key === 'note') dirty = true; else upd(); } }); return el('label.' + cls, {}, label, e); };
    const sel = (key, label, cls, opts, after) => { const e = el('select', { onchange: () => { s[key] = e.value; after?.(); upd(); } }, opts); e.value = s[key] ?? ''; return el('label.' + cls, {}, label, e); };
    const move = (d) => { [r.steps[i], r.steps[i + d]] = [r.steps[i + d], r.steps[i]]; changed(); paint(); };
    const f = el('div.fields', {}, sel('action', 'What happens', s.action === 'add' ? 'c6' : 'c6', Object.entries(ACTIONS).map(([v, t]) => el('option', { value: v }, t)), () => { if (s.action === 'add' && !s.item) Object.assign(s, { item: 'onion', qty: 1, unit: '' }); if (s.action === 'cook' && !s.minutes) s.minutes = 10; queueMicrotask(() => { paint(); play(i); }); }));
    if (s.action === 'add') {
      const group = (label, kinds) => el('optgroup', { label }, Object.entries(ITEMS).filter(([, d]) => d.kind === kinds).map(([v, d]) => el('option', { value: v }, d.label[0].toUpperCase() + d.label.slice(1))));
      f.append(sel('item', '3D ingredient', 'c6', [group('Food', 'solid'), group('Powders', 'powder'), group('Liquids', 'liquid')], () => { const k = ITEMS[s.item].kind; s.label = ''; s.unit = k === 'powder' ? 'spoon' : k === 'liquid' ? 'cup' : ''; s.qty = 1; queueMicrotask(() => { paint(); play(i); }); }),
        inp('qty', 'Amount', 'c3', num), sel('unit', 'Measure', 'c3', Object.entries(UNITS).map(([v, u]) => el('option', { value: v }, v ? u[1] : 'whole'))),
        inp('label', 'Your own name for it (optional)', 'c6', { maxlength: 50, placeholder: ITEMS[s.item]?.label }));
    }
    if (s.action === 'cook') { const c = el('input', { type: 'checkbox', checked: !!s.lid, onchange: () => { s.lid = c.checked; upd(); } }); f.append(inp('minutes', 'Minutes', 'c3', num), el('label.c3.check', {}, c, 'Lid on')); }
    f.append(inp('note', 'Extra note for the guest (optional)', 'c12', { maxlength: 240 }));
    const li = el('li.stepbox', {}, el('header', {}, head, icon(UP, 'Move step up', () => move(-1), !i), icon(DOWN, 'Move step down', () => move(1), i === r.steps.length - 1), icon(X, 'Remove step', () => { r.steps.splice(i, 1); changed(); paint(); })), f);
    li.addEventListener('focusin', (e) => { if (at !== i && !e.target.closest('header')) play(i); }); return li;
  }
  const addStep = (s) => { const end = r.steps.at(-1)?.action === 'serve' && s.action !== 'serve' ? r.steps.length - 1 : r.steps.length; r.steps.splice(end, 0, s); changed(); paint(); play(end); list.children[end].scrollIntoView({ block: 'center' }); list.children[end].querySelectorAll('select')[s.action === 'add' ? 1 : 0].focus({ preventScroll: true }); };
  const quick = (label, s) => el('button.btn', { type: 'button', onclick: () => addStep({ note: '', ...s }) }, label);

  main.append(el('div.head', {}, el('h1', {}, r.id ? 'Edit recipe' : 'New recipe')), el('div.edit', {}, el('form', { onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; try { await call(r.id ? 'PUT' : 'POST', r.id ? 'recipes/' + r.id : 'recipes', r); dirty = false; await refresh(); show('recipes'); toast('Recipe saved'); } catch (x) { err.textContent = x.message; } } },
    el('div.basics', {}, field('name', 'Recipe name', 'w4', { required: true, maxlength: 80 }), field('tone', 'Page colour', 'w2', { kids: Object.entries(TONES).map(([v, t]) => el('option', { value: v }, t.label)) }, 'select'),
      field('blurb', 'One line about it', 'w6', { maxlength: 160 }), field('serves', 'Serves', 'w2', num), field('minutes', 'Total minutes', 'w2', num)),
    el('h2', {}, 'Steps'), el('p.soft', {}, 'Each step is one scroll on the guest page.'), list,
    el('div.row', {}, quick('+ Ingredient', { action: 'add', item: 'onion', qty: 1, unit: '', label: '' }), quick('+ Stir', { action: 'stir' }), quick('+ Light the fire', { action: 'heat' }), quick('+ Cook', { action: 'cook', minutes: 10, lid: false }), quick('+ Take everything out', { action: 'empty' }), quick('+ Ready to serve', { action: 'serve' })),
    el('div.savebar.row', { style: 'margin-top:24px' }, el('button.btn.main', {}, 'Save recipe'), el('button.btn', { type: 'button', onclick: () => show('recipes') }, 'Cancel'), err)), preview));
  paint();

  let alive = true, last = performance.now(); const size = () => kitchen?.resize();
  stopPreview = () => { alive = false; removeEventListener('resize', size); kitchen?.renderer.dispose(); kitchen?.renderer.forceContextLoss(); };
  import('./scene.js').then(({ Kitchen }) => {
    if (!alive) return;
    kitchen = new Kitchen(canvas, (w, h) => ({ x0: 0, x1: w, y0: 0, y1: h * 0.95 })); addEventListener('resize', size);
    const empty = { steps: [{ action: 'heat' }] };
    kitchen.ready.then(function frame(now) {
      if (!alive) return; requestAnimationFrame(frame); const dt = Math.min(0.05, ((now || last) - last) / 1000); last = now || last;
      if (P < target) { P = Math.min(target, P + dt / 2.6); range.value = P; } else if (document.activeElement !== range) range.value = P;
      kitchen.draw({ recipe: r.steps.length ? r : empty, P: r.steps.length ? P : 0, dt });
    });
  }).catch(() => { canvas.remove(); });
}
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
