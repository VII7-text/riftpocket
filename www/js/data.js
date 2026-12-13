// Datos de la app: cartas (Riftcodex), colección y mazos.
import { kv, cardsStore } from './db.js';
import { t } from './i18n.js';

const API = 'https://api.riftcodex.com';
// Sube este número si cambian los campos que guardamos de cada carta: fuerza una re-descarga
const CARDS_SCHEMA = 2;

export const DOMAINS = {
  Fury:  { es: 'Furia',   color: '#e5484d' },
  Calm:  { es: 'Calma',   color: '#3fb97a' },
  Mind:  { es: 'Mente',   color: '#3b8eea' },
  Body:  { es: 'Cuerpo',  color: '#f08c2e' },
  Chaos: { es: 'Caos',    color: '#a463f2' },
  Order: { es: 'Orden',   color: '#e8c547' },
};

export const TYPES_ES = {
  Legend: 'Leyenda', Unit: 'Unidad', Spell: 'Hechizo', Gear: 'Equipo',
  Rune: 'Runa', Battlefield: 'Campo de batalla', Token: 'Ficha',
};

export const RARITY_ES = {
  Common: 'Común', Uncommon: 'Infrecuente', Rare: 'Rara', Epic: 'Épica',
  Showcase: 'Showcase', Promo: 'Promo',
};

export const domainName = d => t(DOMAINS[d]?.es || d);
export const typeName = k => t(TYPES_ES[k] || k);
export const rarityName = k => t(RARITY_ES[k] || k);

// ---------- estado en memoria ----------
export const state = {
  cards: [],          // todas las cartas
  byId: new Map(),
  sets: [],           // [{id,label,count}]
  collection: {},     // { cardId: { n: normales, f: foil } }
  decks: [],          // ver decks.js
  lastSync: null,
};

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(what) { listeners.forEach(fn => fn(what)); }

// ---------- helpers de cartas ----------
export const typeOf = c => c.classification?.type || '';
export const supertypeOf = c => c.classification?.supertype || '';
export const domainsOf = c => (c.classification?.domain || []).filter(d => DOMAINS[d]);
export const isVariant = c => !!(c.metadata?.alternate_art || c.metadata?.overnumbered);
export const isSignature = c => !!c.metadata?.signature || /signature/i.test(supertypeOf(c));
export const isChampionUnit = c => typeOf(c) === 'Unit' && /champion/i.test(supertypeOf(c));
export const imageOf = c => c.media?.image_url || '';
// El CDN de Riot (Sanity) permite pedir la imagen redimensionada y en WebP:
// una miniatura pesa ~25 KB en vez de ~1 MB del PNG original.
export function imgUrl(c, w) {
  const u = imageOf(c);
  if (!u || !/cmsassets\.rgpub\.io|cdn\.sanity\.io/.test(u)) return u;
  return `${u}${u.includes('?') ? '&' : '?'}w=${w}&fm=webp&q=${w > 500 ? 85 : 72}`;
}
export const setCode = c => (c.set?.set_id || '').toUpperCase();

// Nombre sin el sufijo de variante: "Jinx - Rebel (Alternate Art)" -> "Jinx - Rebel"
export function baseName(c) {
  return (c.name || '').replace(/\s*\((alternate art|overnumbered|signature|showcase|foil|promo)[^)]*\)\s*$/i, '').trim();
}

// Campeón al que pertenece una carta (Leyenda, campeón o carta de firma)
export function championKey(c) {
  const n = baseName(c);
  const cut = n.split(/\s+-\s+|,\s+/)[0];
  return cut.toLowerCase();
}

export function normalize(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function indexCards(cards) {
  cards.forEach(c => {
    c._n = normalize(c.name); c._base = baseName(c);
    // Texto de búsqueda precalculado una sola vez (antes se recalculaba en cada tecla)
    c._hay = c._n + ' ' + normalize(c.riftbound_id) + ' ' + normalize((c.tags || []).join(' '));
  });
  state.byName = new Map();
  cards.forEach(c => { if (!state.byName.has(c._base)) state.byName.set(c._base, []); state.byName.get(c._base).push(c); });
  cards.sort((a, b) => (setCode(a).localeCompare(setCode(b))) || ((a.collector_number || 0) - (b.collector_number || 0)));
  state.cards = cards;
  state.byId = new Map(cards.map(c => [c.id, c]));
  const sets = new Map();
  cards.forEach(c => {
    const id = setCode(c);
    if (!id) return;
    if (!sets.has(id)) sets.set(id, { id, label: c.set?.label || id, count: 0 });
    sets.get(id).count++;
  });
  state.sets = [...sets.values()];
}

// ---------- carga inicial ----------
export async function loadAll() {
  const [cards, collection, decks, lastSync, schema] = await Promise.all([
    cardsStore.all(), kv.get('collection', {}), kv.get('decks', []), kv.get('lastSync', null), kv.get('cardsSchema', 1),
  ]);
  state.needsResync = cards.length > 0 && schema < CARDS_SCHEMA;
  indexCards(cards);
  state.collection = collection;
  state.decks = decks;
  state.lastSync = lastSync;
  emit('all');
}

// Descarga toda la base de cartas (paginada de 100 en 100)
export async function syncCards(onProgress = () => {}) {
  const all = [];
  let page = 1, pages = 1;
  do {
    const res = await fetch(`${API}/cards?size=100&page=${page}&sort=collector_number`);
    if (!res.ok) throw new Error(`Error ${res.status} al descargar cartas`);
    const json = await res.json();
    pages = json.pages || 1;
    all.push(...(json.items || []));
    onProgress(page, pages);
    page++;
  } while (page <= pages);
  if (!all.length) throw new Error('La API no devolvió cartas');
  // Guardamos sólo los campos que usamos para que ocupe menos
  const slim = all.map(c => ({
    id: c.id, name: c.name, riftbound_id: c.riftbound_id, collector_number: c.collector_number,
    attributes: c.attributes || {}, classification: c.classification || {},
    text: { plain: c.text?.plain || '', rich: c.text?.rich || '' }, set: c.set || {}, media: { image_url: c.media?.image_url || '' },
    tags: c.tags || [], orientation: c.orientation, metadata: c.metadata || {},
  }));
  await cardsStore.clear();
  await cardsStore.putMany(slim);
  state.lastSync = new Date().toISOString();
  await kv.set('lastSync', state.lastSync);
  await kv.set('cardsSchema', CARDS_SCHEMA);
  indexCards(slim);
  emit('cards');
  return slim.length;
}

// Para pruebas en navegador sin red: carga un JSON local con el mismo formato
export async function loadCardsFromArray(arr) {
  await cardsStore.clear();
  await cardsStore.putMany(arr);
  indexCards(arr);
  emit('cards');
}

// ---------- colección ----------
export const owned = id => {
  const e = state.collection[id];
  return e ? (e.n || 0) + (e.f || 0) : 0;
};
export function ownedByName(name) {
  let n = 0;
  for (const c of state.byName?.get(name) || []) n += owned(c.id);
  return n;
}
export async function addToCollection(id, delta = 1, foil = false) {
  const e = state.collection[id] || { n: 0, f: 0 };
  const k = foil ? 'f' : 'n';
  e[k] = Math.max(0, (e[k] || 0) + delta);
  if (!e.n && !e.f) delete state.collection[id]; else state.collection[id] = e;
  await kv.set('collection', state.collection);
  emit('collection');
}
export async function replaceCollection(obj) {
  state.collection = obj;
  await kv.set('collection', obj);
  emit('collection');
}

// ---------- mazos ----------
export async function saveDecks() {
  await kv.set('decks', state.decks);
  emit('decks');
}

// ---------- búsqueda ----------
export function search({ q = '', set = '', domains = [], type = '', ownedOnly = false, hideVariants = false } = {}) {
  const nq = normalize(q);
  const terms = nq ? nq.split(' ') : [];
  return state.cards.filter(c => {
    if (set && setCode(c) !== set) return false;
    if (type && typeOf(c) !== type) return false;
    if (hideVariants && isVariant(c)) return false;
    if (domains.length && !domainsOf(c).some(d => domains.includes(d))) return false;
    if (ownedOnly && !owned(c.id)) return false;
    if (terms.length) {
      if (!terms.every(w => c._hay.includes(w))) return false;
    }
    return true;
  });
}
