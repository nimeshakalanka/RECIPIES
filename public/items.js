// Every ingredient the 3D kitchen can draw.
// kind decides the animation: solid = drops in, powder = tipped from spoons, liquid = poured.
// pile = how much room it takes in the pot, vol = how much it raises the liquid,
// mix = how strongly it colours the gravy.
const S = (label, shape, count, pile, size, x = {}) => ({ label, kind: 'solid', shape, count, pile, size, ...x });
const P = (label, color, mix = 0.3) => ({ label, kind: 'powder', color, mix });
const L = (label, color, vol, mix, opacity = 1) => ({ label, kind: 'liquid', color, vol, mix, opacity });

export const ITEMS = {
  chicken: S('chicken', 'drumstick', 9, 0.34, 0.5),
  mutton: S('mutton', 'meat', 12, 0.32, 0.27),
  beef: S('beef', 'meat', 12, 0.32, 0.27),
  fish: S('fish', 'fish', 6, 0.26, 0.42),
  prawns: S('prawns', 'prawn', 12, 0.24, 0.3),
  egg: S('boiled egg', 'egg', 4, 0.26, 0.32, { many: 'boiled eggs' }),
  paneer: S('paneer', 'cube', 12, 0.24, 0.22),
  potato: S('potato', 'potato', 12, 0.3, 0.26, { many: 'potatoes' }),
  carrot: S('carrot', 'carrot', 12, 0.14, 0.2, { many: 'carrots' }),
  beans: S('green beans', 'bean', 18, 0.14, 0.26),
  brinjal: S('brinjal', 'brinjal', 9, 0.2, 0.3, { many: 'brinjals' }),
  pumpkin: S('pumpkin', 'pumpkin', 11, 0.28, 0.28),
  onion: S('onion', 'onion', 10, 0.1, 0.32, { many: 'onions' }),
  tomato: S('tomato', 'tomato', 8, 0.16, 0.32, { many: 'tomatoes' }),
  garlic: S('garlic', 'garlic', 7, 0.04, 0.15),
  ginger: S('ginger', 'ginger', 6, 0.04, 0.17),
  greenchilli: S('green chilli', 'greenchilli', 4, 0.04, 0.4, { many: 'green chillies' }),
  redchilli: S('dried red chilli', 'redchilli', 4, 0.04, 0.4, { many: 'dried red chillies' }),
  curryleaves: S('curry leaves', 'sprig', 4, 0.03, 0.46),
  pandan: S('pandan leaf (rampe)', 'pandan', 4, 0.03, 0.55),
  coriander: S('coriander leaves', 'herb', 16, 0.03, 0.17),
  cinnamon: S('cinnamon', 'cinnamon', 2, 0.03, 0.5, { many: 'cinnamon' }),
  cardamom: S('cardamom pod', 'cardamom', 5, 0.02, 0.12, { many: 'cardamom pods' }),
  cashew: S('cashew nuts', 'cashew', 14, 0.06, 0.16),
  mustard: S('mustard seeds', 'mustard', 90, 0.01, 0.032),
  cumin: S('cumin seeds', 'cumin', 90, 0.01, 0.05),
  mango: S('green mango', 'mango', 19, 0.4, 0.46, { many: 'green mangoes', cut: true }),
  brinjalsticks: S('brinjal', 'brinjalstick', 34, 0.34, 0.42, { many: 'brinjals', cut: true }),
  friedbrinjal: S('fried brinjal', 'friedbrinjal', 40, 0.42, 0.46, { cut: true, made: true }),
  mushroom: S('mushrooms', 'mushroom', 16, 0.24, 0.34),
  okra: S('lady fingers (okra)', 'okra', 20, 0.18, 0.2),
  jackfruit: S('young jackfruit', 'jackfruit', 12, 0.28, 0.32),
  jackseed: S('jackfruit seeds', 'jackseed', 9, 0.08, 0.2),
  beetroot: S('beetroot', 'beetroot', 13, 0.26, 0.25, { dye: ['#7d0f3a', 0.6] }),
  bittergourd: S('bitter gourd', 'bittergourd', 13, 0.18, 0.3),
  capsicum: S('capsicum', 'capsicum', 10, 0.12, 0.36),
  leek: S('leeks', 'leek', 20, 0.1, 0.2),
  greens: S('mukunuwenna leaves', 'herb', 40, 0.34, 0.3),
  driedfish: S('dried fish', 'driedfish', 7, 0.12, 0.3),
  goraka: S('goraka', 'goraka', 4, 0.04, 0.26),
  rawegg: S('egg', 'rawegg', 1, 0.05, 0.85, { many: 'eggs' }),
  roti: S('chopped roti', 'roti', 34, 0.34, 0.36),
  dough: S('roti dough', 'dough', 5, 0.3, 0.55),
  flour: S('flour', 'crumb', 420, 0, 0.05, { vol: 0.42, mix: 1, color: '#f1e8d6', dry: true }),
  chickpeas: S('chickpeas', 'chickpea', 260, 0, 0.12, { vol: 0.3, mix: 1, color: '#d9b877', dry: true }),
  dhal: S('red lentils (dhal)', 'lentil', 520, 0, 0.055, { vol: 0.34, mix: 1, color: '#ef8a3c', dry: true }),
  rice: S('rice', 'rice', 900, 0, 0.12, { vol: 0.42, mix: 1, color: '#f4eddb', dry: true }),
  coconut: S('grated coconut', 'shred', 220, 0.03, 0.09),

  chilli: P('chilli powder', '#ab1d0c', 0.34),
  chilliflakes: P('chilli flakes', '#8a1d0b', 0.34),
  mustardpowder: P('ground mustard', '#a58a1e', 0.2),
  turmeric: P('turmeric powder', '#e59206', 0.42),
  currypowder: P('curry powder', '#b5701d', 0.28),
  roastedcurry: P('roasted curry powder', '#43200e', 0.6),
  corianderpowder: P('coriander powder', '#a88243', 0.2),
  garammasala: P('garam masala', '#6f3f1d', 0.2),
  pepper: P('black pepper', '#33291f', 0.12),
  salt: P('salt', '#ffffff', 0.02),
  sugar: P('sugar', '#fff8ea', 0.02),

  oil: { ...L('oil', '#d99c2b', 0.05, 0.25, 0.42), fat: true },
  ghee: { ...L('ghee', '#e8b340', 0.05, 0.25, 0.5), fat: true },
  water: L('water', '#cfe3e2', 0.26, 0.05, 0.5),
  coconutmilk: L('coconut milk', '#fff3dc', 0.26, 0.26),
  batter: L('hopper batter', '#f3ead6', 0.2, 0.8),
  yogurt: L('yogurt', '#fffaf0', 0.16, 0.24),
  tomatopuree: L('tomato puree', '#cf3418', 0.16, 0.5),
  tamarind: L('tamarind water', '#7b4420', 0.12, 0.3),
  lime: L('lime juice', '#eaf0b0', 0.03, 0.04, 0.7),
  vinegar: L('vinegar', '#f1ead2', 0.03, 0.03, 0.6),
  soysauce: L('soy sauce', '#2a130a', 0.04, 0.4),
};

export const ACTIONS = { heat: 'Light the fire', add: 'Add an ingredient', stir: 'Stir', cook: 'Cook', empty: 'Take everything out', serve: 'Ready to serve' };

// value: [singular, plural]
export const UNITS = {
  '': ['', ''], spoon: ['spoon', 'spoons'], tsp: ['teaspoon', 'teaspoons'], tbsp: ['tablespoon', 'tablespoons'],
  cup: ['cup', 'cups'], g: ['g', 'g'], kg: ['kg', 'kg'], ml: ['ml', 'ml'], piece: ['piece', 'pieces'],
  clove: ['clove', 'cloves'], sprig: ['sprig', 'sprigs'], stick: ['stick', 'sticks'], pinch: ['pinch', 'pinches'], handful: ['handful', 'handfuls'],
};
export const SPOONS = ['spoon', 'tsp', 'tbsp', 'pinch'];
const COUNTED = ['', 'piece', 'clove', 'sprig', 'stick'];

export const TONES = {
  leaf: { label: 'Banana leaf', bg: '#0c4a37' },
  chilli: { label: 'Dried chilli', bg: '#7b2017' },
  sea: { label: 'Deep sea', bg: '#0c4560' },
  brinjal: { label: 'Brinjal', bg: '#482244' },
  clove: { label: 'Clove', bg: '#43291c' },
};

const FRACTIONS = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
export function amount(step) {
  const q = Number(step.qty) || 0;
  if (!q) return '';
  const whole = Math.floor(q), f = FRACTIONS[+(q - whole).toFixed(2)];
  const n = f ? (whole || '') + f : String(q);
  const u = UNITS[step.unit] || UNITS[''];
  return (n + ' ' + (q > 1 ? u[1] : u[0])).trim();
}
export const itemName = (step) => {
  const d = ITEMS[step.item] || {}, counted = !step.unit && Number(step.qty) > 1;
  return step.label || (counted && d.many) || d.label || '';
};

// Short headline, split so the amount can be highlighted.
export function phrase(step) {
  if (step.action === 'add') return { before: 'Add', amount: amount(step), after: itemName(step) };
  if (step.action === 'cook') {
    const m = Number(step.minutes) || 0;
    return { before: step.lid ? 'Cover and cook' : 'Cook', amount: m ? `${m} ${m > 1 ? 'minutes' : 'minute'}` : '', after: '' };
  }
  if (step.action === 'empty') return { before: 'Lift', amount: '', after: 'everything out' };
  if (step.action === 'stir') return { before: 'Stir', amount: '', after: 'everything together' };
  if (step.action === 'heat') return { before: 'Put the pot', amount: '', after: 'on the heat' };
  return { before: 'Ready', amount: '', after: 'to serve' };
}
export const phraseText = (s) => { const p = phrase(s); return [p.before, p.amount, p.after].filter(Boolean).join(' '); };

// "500 g chicken, 2 spoons chilli powder…" with repeated ingredients added up.
export function shopping(recipe) {
  const m = new Map();
  for (const s of recipe.steps) if (s.action === 'add' && !ITEMS[s.item]?.made) {
    const k = (s.label || s.item) + '|' + (s.unit || '');
    if (m.has(k)) m.get(k).qty += Number(s.qty) || 0; else m.set(k, { ...s, qty: Number(s.qty) || 0 });
  }
  return [...m.values()].map((s) => [amount(s), itemName(s)].filter(Boolean).join(' '));
}

// Recipes often name a food we had no 3D model for when they were written, such as
// "Beetroot" typed over a tomato. Draw the food in the name, not the stand-in.
const ALIAS = [[/mushroom/i, 'mushroom'], [/lad(y|ies).?fingers?|okra|bandakka/i, 'okra'], [/jackfruit seed/i, 'jackseed'], [/jackfruit|polos/i, 'jackfruit'], [/beet/i, 'beetroot'], [/bitter ?gourd|karela|karawila/i, 'bittergourd'],
  [/capsicum|banana pepper|bell pepper/i, 'capsicum'], [/leek|spring onion/i, 'leek'], [/mukunuwenna|gotukola|spinach|kankun/i, 'greens'], [/dried (fish|mackerel|sprat)|maldive/i, 'driedfish'], [/goraka/i, 'goraka'], [/dough/i, 'dough'], [/batter/i, 'batter'], [/roti|paratha/i, 'roti'], [/flour/i, 'flour'], [/chickpea|kadala/i, 'chickpeas']];
export function prepare(recipe) {
  const names = {};
  return { ...recipe, steps: recipe.steps.map((s) => {
    const o = { ...s, note: (s.note || '').replace(/[;,.]?\s*exact (heat and )?time (unknown|cannot be determined)\.?/i, '') };
    if (s.action !== 'add') return o;
    const hit = ALIAS.find(([re]) => re.test(s.label || (s.item === 'paneer' ? s.note : '') || ''));
    if (hit) { o.item = hit[1]; o.label = s.label || names[hit[1]] || ''; names[hit[1]] ||= o.label; }
    if (s.item === 'egg' && /crack|scrambl|per hopper/i.test(s.note)) o.item = 'rawegg';
    if (o.note.toLowerCase() === itemName(o).toLowerCase()) o.note = ''; // "Add salt. Salt"
    return o;
  }) };
}

// How many models to draw for a solid ingredient.
export function drawCount(step) {
  const d = ITEMS[step.item], q = Number(step.qty) || 0;
  if (d.cut || d.count > 40 || !q || !COUNTED.includes(step.unit || '')) return d.count;
  if (['onion', 'tomato', 'potato', 'carrot', 'brinjal'].includes(step.item) && step.unit !== 'piece') return Math.min(14, Math.max(4, Math.round(q * 4)));
  return Math.min(14, Math.max(1, Math.ceil(q)));
}
