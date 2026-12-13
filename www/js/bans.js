// Lista de cartas prohibidas en Constructed (Standard y 2v2).
// Actualizada con la oleada en vigor desde el 23/11/2026. Cuando Riot publique cambios,
// basta con añadir o quitar líneas aquí (nombre y código de colección).
import { normalize } from './data.js';

export const BAN_LIST_DATE = '23/11/2026';

const STANDARD = [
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
];
const ONLY_2V2 = [['Master Yi - Wuju Bladesman', 'ogs-019']];

const build = list => ({ names: new Set(list.map(([n]) => normalize(n))), codes: list.map(([n, c]) => [c, normalize(n).split(' ')[0]]) });
const STD = build(STANDARD), DUO = build(ONLY_2V2);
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
