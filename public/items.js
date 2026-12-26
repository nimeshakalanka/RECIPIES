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
  dhal: S('red lentils (dhal)', 'lentil', 520, 0, 0.055, { vol: 0.34, mix: 1, color: '#ef8a3c' }),
  rice: S('rice', 'rice', 900, 0, 0.12, { vol: 0.42, mix: 1, color: '#f4eddb' }),
  coconut: S('grated coconut', 'shred', 220, 0.03, 0.09),

  chilli: P('chilli powder', '#c4210f', 0.34),
  turmeric: P('turmeric powder', '#e59206', 0.42),
  currypowder: P('curry powder', '#b5701d', 0.28),
  roastedcurry: P('roasted curry powder', '#5d3116', 0.3),
  corianderpowder: P('coriander powder', '#a88243', 0.2),
  garammasala: P('garam masala', '#6f3f1d', 0.2),
  pepper: P('black pepper', '#33291f', 0.12),
  salt: P('salt', '#ffffff', 0.02),
  sugar: P('sugar', '#fff8ea', 0.02),

  oil: L('oil', '#f2bd2c', 0.05, 0.25, 0.72),
  ghee: L('ghee', '#f7c545', 0.05, 0.25, 0.8),
  water: L('water', '#cfe3e2', 0.26, 0.1, 0.5),
  coconutmilk: L('coconut milk', '#fff3dc', 0.26, 0.26),
  yogurt: L('yogurt', '#fffaf0', 0.16, 0.24),
  tomatopuree: L('tomato puree', '#cf3418', 0.16, 0.5),
  tamarind: L('tamarind water', '#7b4420', 0.12, 0.3),
  lime: L('lime juice', '#eaf0b0', 0.03, 0.04, 0.7),
  vinegar: L('vinegar', '#f1ead2', 0.03, 0.03, 0.6),
  soysauce: L('soy sauce', '#2a130a', 0.04, 0.4),
};

export const ACTIONS = { heat: 'Light the stove', add: 'Add an ingredient', stir: 'Stir', cook: 'Cook', serve: 'Ready to serve' };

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
  if (step.action === 'stir') return { before: 'Stir', amount: '', after: 'everything together' };
  if (step.action === 'heat') return { before: 'Put the pot', amount: '', after: 'on the stove' };
  return { before: 'Ready', amount: '', after: 'to serve' };
}
export const phraseText = (s) => { const p = phrase(s); return [p.before, p.amount, p.after].filter(Boolean).join(' '); };

// "500 g chicken, 2 spoons chilli powder…" with repeated ingredients added up.
export function shopping(recipe) {
  const m = new Map();
  for (const s of recipe.steps) if (s.action === 'add') {
    const k = (s.label || s.item) + '|' + (s.unit || '');
    if (m.has(k)) m.get(k).qty += Number(s.qty) || 0; else m.set(k, { ...s, qty: Number(s.qty) || 0 });
  }
  return [...m.values()].map((s) => [amount(s), itemName(s)].filter(Boolean).join(' '));
}

// How many models to draw for a solid ingredient.
export function drawCount(step) {
  const d = ITEMS[step.item], q = Number(step.qty) || 0;
  if (d.count > 40 || !q || !COUNTED.includes(step.unit || '')) return d.count;
  if (['onion', 'tomato', 'potato', 'carrot', 'brinjal'].includes(step.item) && step.unit !== 'piece') return Math.min(14, Math.max(4, Math.round(q * 4)));
  return Math.min(14, Math.max(1, Math.ceil(q)));
}
