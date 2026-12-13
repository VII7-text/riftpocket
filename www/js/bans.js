// Lista de cartas prohibidas en Constructed (Standard y 2v2).
//
// La lista "de verdad" está en el archivo bans.json de la raíz de tu repositorio de GitHub.
// La app la descarga al arrancar (si hay internet) y la guarda para usarla sin conexión.
// Para actualizar los baneos: edita bans.json en GitHub. No hace falta compilar ni reinstalar.
// La lista de abajo es sólo la de respaldo (la que trae la app si nunca pudo descargar nada).
import { normalize, state } from './data.js';
import { kv } from './db.js';

export const BANS_URL = 'https://raw.githubusercontent.com/VII7-text/riftpocket/main/bans.json';

const FALLBACK = {
  updated: '2026-11-23',
  standard: [
    // Campos de batalla
    ['Aspirant\'s Climb', 'ogn-276'], ['Emperor\'s Dais', 'sfd-207'], ['Obelisk of Power', 'ogn-284'],
    ['Reaver\'s Row', 'ogn-285'], ['Star Spring', 'unl-215'], ['The Arena\'s Greatest', 'ogn-290'], ['The Dreaming Tree', 'ogn-292'],
    // Equipo
    ['Baited Hook', 'ogn-242'], ['Dazzling Aurora', 'ogn-160'], ['Scrapheap', 'ogn-182'], ['Zhonya\'s Hourglass', 'ogn-077'],
    // Hechizos
    ['Called Shot', 'sfd-122'], ['Fight or Flight', 'ogn-168'], ['Stacked Deck', 'ogn-183'],
    // Unidades
    ['Brynhir Thundersong', 'ogn-026'], ['Draven - Vanquisher', 'sfd-020'], ['Ekko - Recurrent', 'ogn-110'],
    ['Nocturne - Horrifying', 'ogn-194'], ['Rhasa the Sunderer', 'ogn-195'], ['Riven - Broken Blade', 'rad-043'],
    ['Stealthy Pursuer', 'ogn-177'], ['Stellacorn Herder', 'sfd-048'],
  ].map(([name, code]) => ({ name, code })),
  only2v2: [{ name: 'Master Yi - Wuju Bladesman', code: 'ogs-019' }],
};

let current = FALLBACK;
let STD, DUO;

const build = list => ({
  names: new Set(list.map(x => normalize(x.name))),
  codes: list.filter(x => x.code).map(x => [x.code.toLowerCase(), normalize(x.name).split(' ')[0]]),
});
function apply(list) {
  current = list;
  STD = build(list.standard || []);
  DUO = build(list.only2v2 || []);
  state.cards.forEach(c => { delete c._ban; });   // recalcular marcas
}
apply(FALLBACK);

const valid = j => j && Array.isArray(j.standard) && j.standard.every(x => x && typeof x.name === 'string');

// Al arrancar: primero la copia guardada, luego la de GitHub (si hay red)
export async function loadBans() {
  const saved = await kv.get('bans', null);
  if (valid(saved)) apply(saved);
  if (!navigator.onLine) return false;
  try {
    const res = await fetch(BANS_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return false;
    const j = await res.json();
    if (!valid(j)) return false;
    const changed = JSON.stringify(j) !== JSON.stringify(saved);
    await kv.set('bans', j);
    apply(j);
    return changed;
  } catch { return false; }
}

export function banDate() {
  const d = current.updated || '';
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
}
// Compatibilidad con el código anterior
export const BAN_LIST_DATE = FALLBACK.updated.split('-').reverse().join('/');

// Coincide por nombre; el código de colección sólo cuenta si además coincide la primera palabra del nombre
const hit = (set, card) => {
  const base = normalize(card._base || card.name);
  if (set.names.has(base)) return true;
  const id = (card.riftbound_id || '').toLowerCase();
  return set.codes.some(([c, w]) => (id === c || id.startsWith(c + '-')) && base.split(' ')[0] === w);
};

// 'standard' = prohibida en Standard (y 2v2) · '2v2' = sólo en 2v2 · null = legal
export function banInfo(card) {
  if (!card) return null;
  if (card._ban !== undefined) return card._ban;
  card._ban = hit(STD, card) ? 'standard' : hit(DUO, card) ? '2v2' : null;
  return card._ban;
}
