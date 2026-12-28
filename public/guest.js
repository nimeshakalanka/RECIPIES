import { TONES, phrase, phraseText, shopping, prepare } from './items.js';
import { Kitchen } from './scene.js';
import { Sounds, makeTimer, keepAwake, speak, hush } from './cook.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null && k !== '')); return e; };
const sm = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const bgOf = (r) => (TONES[r.tone] || TONES.leaf).bg;

const slug = location.pathname.split('/')[2];
const res = await fetch('/api/guest/' + encodeURIComponent(slug)).catch(() => null);
if (!res?.ok) stop(res ? 'This link does not work' : 'Could not load your recipes', res ? 'Check that the whole link was copied, or ask Priya Dream Kitchen to send it again.' : 'Check your internet connection and open the link again.');
else { const g = await res.json(); g.recipes = g.recipes.map(prepare); g.recipes.length ? start(g) : stop('No recipes here yet', 'Ask Priya Dream Kitchen to send you a new link.'); }

function stop(title, text) { document.querySelector('main').replaceChildren(el('div', 'missing', el('h1', '', title), el('p', '', text))); document.querySelector('.jump').remove(); $('again').remove(); }

function start(guest) {
  const { recipes } = guest; $('bye').textContent = `Come and cook with us again, ${guest.name}`;
  written(guest);
  let kitchen;
  const small = () => innerWidth <= 820;
  try {
    kitchen = new Kitchen($('pot'), (w, h) => small() ? { x0: 0, x1: w, y0: 44, y1: h * (h < 640 ? 0.5 : 0.56) } : { x0: w * 0.47, x1: w - 10, y0: 40, y1: h - 20 });
  } catch (e) { console.warn('3D is not available, showing the written recipe.', e); document.body.classList.add('flat'); return; }

  // ---- one text panel per scroll stop ----
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const timer = makeTimer($('timer')), sounds = new Sounds();
  const timers = (s) => { if (s.action !== 'cook') return null; const m = Number(s.minutes) || 0; return el('div', 'sets', ...(m ? [button('', `Start ${m} minute timer`, () => timer.start(m))] : [el('span', '', 'Set a timer'), ...[5, 10, 20].map((x) => button('', `${x} min`, () => timer.start(x)))])); };
  const segs = [];
  const go = (r) => { const s = segs.find((x) => x.type === 'intro' && x.r === r); scrollTo({ top: $('story').offsetTop + (s.at + s.len * 0.62) * unit(), behavior: calm ? 'auto' : 'smooth' }); };
  const dishes = el('ul', 'dishes', ...recipes.map((r, i) => { const b = el('button', '', r.name); b.type = 'button'; b.onclick = () => go(i); return el('li', '', b); }));
  segs.push({ type: 'hero', r: 0, len: 0.8, on: true, node: el('article', 'panel first', el('h1', '', `${guest.name}, you cooked this`), el('p', 'note', guest.message || 'Thank you for cooking with us. Here is everything you made, one step at a time.'), dishes, button('begin', 'Start cooking', () => step(1)), el('p', 'cue', 'Or just scroll')) });
  recipes.forEach((r, i) => {
    const facts = [r.serves && `Serves ${r.serves}`, r.minutes && `${r.minutes} minutes`].filter(Boolean).join(', ');
    segs.push({ type: 'intro', r: i, len: 1.3, node: el('article', 'panel', el('h2', '', r.name), r.blurb && el('p', 'note', r.blurb), facts && el('p', 'facts', facts), el('p', 'needs', el('b', '', 'You need '), shopping(r).join(', ') + '.'), button('list', `See the ${shopping(r).length} ingredients`, () => { ride = null; document.querySelectorAll('.card')[i].scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); })) });
    r.steps.forEach((s, j) => {
      const p = phrase(s), amt = p.amount && el('span', 'amt', p.amount);
      segs.push({ type: 'step', r: i, i: j, len: 1, node: el('article', 'panel', el('p', 'where', `${r.name}, step ${j + 1} of ${r.steps.length}`), el('h2', 'step', p.before + ' ', amt, p.after && (amt ? ' ' : '') + p.after), s.note && el('p', 'note', s.note), timers(s)), amt, step: s });
    });
  });
  let total = 0; for (const s of segs) { s.at = total; total += s.len; }
  $('panels').append(...segs.map((s) => s.node));

  // ---- layout ----
  let H = innerHeight, W = 0;
  const unit = () => H * 0.95;
  function layout() {
    if (innerWidth === W && Math.abs(innerHeight - H) < 140) return; // ignore the phone address bar sliding away
    const keep = W ? (scrollY - $('story').offsetTop) / unit() : null;
    W = innerWidth; H = innerHeight;
    $('story').style.height = total * unit() + $('stage').offsetHeight + 'px'; kitchen.resize();
    if (keep > 0 && keep < total) scrollTo(0, $('story').offsetTop + keep * unit());
  }
  layout(); addEventListener('resize', layout);
  kitchen.onDrag = () => $('hint').classList.add('off');

  // ---- cook-along: one press plays one whole step at a cooking pace ----
  const stop = (s) => $('story').offsetTop + (s.at + s.len * (s.type === 'hero' ? 0 : s.type === 'intro' ? 0.7 : 0.84)) * unit();
  let ride = null, voice = false, said = null;
  const current = () => { const at = ride ? ride.to : scrollY; let i = 0; segs.forEach((s, j) => { if ($('story').offsetTop + (s.at + (j ? 0.3 : 0) * s.len) * unit() <= at + 4) i = j; }); return i; };
  const cancel = () => { ride = null; };
  function step(d) {
    keepAwake(); const i = current() + d;
    if (i >= segs.length) { ride = null; $('written').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); return; }
    const to = stop(segs[Math.max(0, i)]); if (calm) return scrollTo(0, to);
    ride = { from: scrollY, to, t: 0, len: d > 0 ? Math.min(3.4, 1 + 2.1 * Math.abs(to - scrollY) / unit()) : 0.9 };
  }
  for (const e of ['wheel', 'touchmove']) addEventListener(e, cancel, { passive: true });
  addEventListener('keydown', (e) => { if (e.target.closest('input')) return; if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) cancel(); });
  $('next').onclick = () => step(1); $('back').onclick = () => step(-1);
  const flip = (id, fn) => { $(id).onclick = () => { const on = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', on); fn(on); }; };
  flip('sound', (on) => sounds.toggle(on)); flip('voice', (on) => { voice = on; said = null; if (!on) hush(); else keepAwake(); });
  if (!('speechSynthesis' in window)) $('voice').remove();
  const words = (s) => s.type === 'step' ? phraseText(s.step) + '. ' + (s.step.note || '') : s.type === 'intro' ? recipes[s.r].name : '';

  // ---- every frame: scroll position decides everything ----
  const where = () => Math.min(total - 0.001, Math.max(0, (scrollY - $('story').offsetTop) / unit()));
  let slow = 0, seen = 0; // slower phones get a slightly softer picture instead of a jerky one
  const tune = (ms) => { if (ms > 200 || kitchen.sharp <= 0.8) return; seen++; if (ms > 24) slow++; if (seen < 60) return; if (slow > 30) { kitchen.sharp = Math.max(0.8, Math.min(devicePixelRatio, kitchen.sharp) * 0.78); kitchen.resize(); } seen = slow = 0; };
  let pos = where(), last = performance.now(), bg = '';
  function frame(now) {
    requestAnimationFrame(frame);
    tune(now - last); const gap = Math.min(0.5, (now - last) / 1000), dt = Math.min(0.05, gap); last = now;
    if (ride) { ride.t = Math.min(1, ride.t + gap / ride.len); const q = ride.t, e = q * q * (3 - 2 * q) * 0.45 + q * 0.55; scrollTo({ top: ride.from + (ride.to - ride.from) * e, behavior: 'instant' }); if (q >= 1) ride = null; }
    const to = where(); pos = calm || Math.abs(to - pos) > 4 ? to : pos + (to - pos) * (1 - Math.exp(-dt * 9));
    const past = $('stage').getBoundingClientRect().bottom < 60; document.querySelector('.bar').classList.toggle('away', past);
    if (past) { sounds.mix(null); if (said) { hush(); said = null; } return; }
    const seg = segs.findLast((s) => pos >= s.at) || segs[0], t = (pos - seg.at) / seg.len;

    $('dock').classList.toggle('off', seg.type === 'hero'); $('next').textContent = seg === segs.at(-1) ? 'Written recipe' : segs[segs.indexOf(seg) + 1]?.type === 'intro' ? 'Next dish' : 'Next step';
    if (voice && t > (seg.type === 'intro' ? 0.3 : 0.1) && said !== seg) { said = seg; speak(words(seg)); }
    for (const s of segs) {
      if (s !== seg) { if (s.on) { s.node.style.visibility = 'hidden'; s.on = false; } continue; }
      const inn = s.type === 'hero' ? 1 : s.type === 'intro' ? sm(0.17, 0.34, t) : sm(0, 0.13, t), out = s === segs.at(-1) ? 0 : sm(s.type === 'hero' ? 0.6 : 0.88, 1, t);
      s.on = true; s.node.style.visibility = inn * (1 - out) > 0.01 ? 'visible' : 'hidden'; s.node.style.opacity = inn * (1 - out);
      s.node.style.transform = calm ? '' : `translateY(${(1 - inn) * 46 - out * 46}px)`;
      if (s.step?.action === 'cook' && s.step.minutes > 1) { const m = Math.round(s.step.minutes * sm(0.12, 0.8, t)); s.amt.textContent = `${Math.max(1, m)} ${m > 1 ? 'minutes' : 'minute'}`; }
    }

    let r = recipes[seg.r], P = 0, off = 0;
    if (seg.type === 'hero') P = r.steps.length;
    else if (seg.type === 'intro') { if (t < 0.22) { r = recipes[Math.max(0, seg.r - 1)]; P = r.steps.length; off = sm(0, 0.22, t); } else off = 1 - sm(0.22, 0.46, t); }
    else P = seg.i + t;
    const c = bgOf(r); if (c !== bg) { bg = c; document.body.style.setProperty('--tone', c); }
    kitchen.draw({ recipe: r, P, off, dt, still: calm, sway: Math.sin(pos * 0.8) * 0.28 }); sounds.mix(kitchen.mood);
    if (pos > 4) $('hint').classList.add('off');
    $('progress').style.transform = `scaleX(${pos / (total - 0.001)})`;
  }
  kitchen.ready.then(() => requestAnimationFrame((n) => { last = n; frame(n); $('pot').classList.add('ready'); }));
}

// Ticked ingredients are remembered on this phone only.
function tick(id, text) {
  const key = `pdk:${slug}:${id}:${text}`, box = el('input'), store = (fn) => { try { return fn(localStorage); } catch { return null; } };
  box.type = 'checkbox'; box.checked = store((s) => s.getItem(key)) === '1'; box.onchange = () => store((s) => box.checked ? s.setItem(key, '1') : s.removeItem(key));
  return el('li', '', el('label', '', box, el('span', '', text)));
}
function written({ name, recipes }) {
  $('written').append(el('h2', '', 'The written recipe'), el('p', 'lead', 'Tick things off as you put them on the counter.'), ...recipes.map((r) => {
    const card = el('article', 'card', el('h3', '', r.name),
      el('div', '', el('h4', '', 'You need'), el('ul', '', ...shopping(r).map((x) => tick(r.id, x)))),
      el('div', '', el('h4', '', 'What to do'), el('ol', '', ...r.steps.map((s) => el('li', '', phraseText(s), s.note && el('small', '', s.note))))));
    card.style.setProperty('--tone', bgOf(r)); return card;
  }));
}
