// Convierte el texto de reglas de Riftcodex en texto con iconos y palabras clave.
//  [Assault 2]  → etiqueta de palabra clave con su color
//  :rb_might:   → icono de Fuerza,  :rb_energy_2: → círculo de energía "2"
//  :rb_rune_fury: → rombo del dominio,  (texto recordatorio) → cursiva atenuada
import { h } from './ui.js';
import { DOMAINS, domainName } from './data.js';
import { t } from './i18n.js';

// Colores por palabra clave (aproximados al estilo de las cartas)
const KW = {
  assault: '#b8432f', shield: '#2f6fb0', tank: '#5d6f86', ganking: '#2f8a55', deflect: '#1d8c8c',
  accelerate: '#c07a14', hidden: '#6a3fa8', legion: '#b35a1f', deathknell: '#4b2a6b', vision: '#1f8fb5',
  temporary: '#5b5f66', action: '#8a6d2f', reaction: '#2d6a9a', equip: '#7a6a3a', 'quick-draw': '#9a4f1c',
  weaponmaster: '#7d3b2a', level: '#3d6f3d', unique: '#8a7a2a', repeat: '#4f5f8a', mighty: '#a3471f', buff: '#2f7a6a',
};

const SVG = {
  might: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 4l-1.5 5L9 18.5 5.5 15 15 5.5z"/><path d="M4 13.5l6.5 6.5M3 21l3.5-3.5"/></svg>',
  exhaust: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 12a8 8 0 11-3-6.2"/><path d="M17 2v4h4"/></svg>',
  power: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L5 14h6l-1 8 8-12h-6z"/></svg>',
};

function iconFor(code) {
  const c = code.toLowerCase();
  if (c === 'might') return h('span', { class: 'rbi', style: { color: '#ffb07a' }, title: t('Fuerza'), html: SVG.might });
  if (c === 'exhaust' || c === 'tap') return h('span', { class: 'rbi', style: { color: '#9fd8ff' }, title: 'Exhaust', html: SVG.exhaust });
  if (c === 'power') return h('span', { class: 'rbi', style: { color: '#e0a8ff' }, title: t('Poder'), html: SVG.power });
  let m = c.match(/^energy_?(\d+|x)$/);
  if (m) return h('span', { class: 'rbi energy', title: t('Energía') }, m[1].toUpperCase());
  m = c.match(/^rune_?(\w+)$/);
  if (m) {
    const key = Object.keys(DOMAINS).find(d => d.toLowerCase() === m[1]);
    if (key) return h('span', { class: 'rbi rune', title: domainName(key), style: { '--rc': DOMAINS[key].color } });
    return h('span', { class: 'rbi rune rainbow', title: m[1] });
  }
  const key = Object.keys(DOMAINS).find(d => d.toLowerCase() === c);
  if (key) return h('span', { class: 'rbi rune', title: domainName(key), style: { '--rc': DOMAINS[key].color } });
  // Desconocido: etiqueta legible en vez del código
  return h('span', { class: 'rbi chip' }, c.replace(/_/g, ' '));
}

function keyword(raw) {
  const base = raw.trim().toLowerCase().replace(/\s*\d+$/, '').replace(/\s+/g, '-');
  return h('span', { class: 'kw', style: { '--kw': KW[base] || '#6a5530' } }, raw.trim());
}

const TOKEN = /\[([^\]]+)\]|:rb_([a-z0-9_]+):|\(([^()]*)\)/gi;

function renderInline(text, inReminder = false) {
  const out = [];
  let last = 0, m;
  TOKEN.lastIndex = 0;
  const re = new RegExp(TOKEN.source, 'gi');
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(keyword(m[1]));
    else if (m[2] !== undefined) out.push(iconFor(m[2]));
    else if (m[3] !== undefined) out.push(inReminder ? `(${m[3]})` : h('span', { class: 'reminder' }, '(', renderInline(m[3], true), ')'));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// Texto rico (HTML de la API) → líneas de texto plano, sin interpretar HTML en la página
function richToLines(rich) {
  const marked = rich.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n');
  const doc = new DOMParser().parseFromString(marked, 'text/html');
  return (doc.body.textContent || '').split('\n');
}

export function renderCardText(card) {
  const rich = card.text?.rich;
  let lines = rich ? richToLines(rich) : (card.text?.plain || '').split('\n');
  // En el texto plano se pierden los saltos tras el recordatorio: "...battlefield.)I enter" → salto
  if (!rich) lines = lines.flatMap(l => l.replace(/\)(?=[A-Z])/g, ')\n').split('\n'));
  lines = lines.map(l => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  return h('div', { class: 'cd-text' }, lines.map(l => h('p', {}, renderInline(l))));
}
