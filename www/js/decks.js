// Creador de mazos con las reglas de construcción de Riftbound:
//  Leyenda (1) · Campeón elegido (coincide con la Leyenda) · Mazo principal ≥ 40 (incluye al campeón)
//  Máx. 3 copias por nombre · 12 runas · 3 campos de batalla distintos · Máx. 3 cartas de firma
//  Todas las cartas dentro de la identidad de dominio de la Leyenda.
import { h, icon, sheet, toast, cardImg, domainPips, confirmDialog, emptyState } from './ui.js';
import {
  state, saveDecks, search, typeOf, domainsOf, isVariant, isSignature, isChampionUnit, baseName,
  championKey, owned, ownedByName, DOMAINS, typeName, domainName, normalize,
} from './data.js';
import { openCard } from './collection.js';
import { debounce } from './ui.js';
import { t } from './i18n.js';
import { saveTxt, shareTxt, pickTxt, safeName } from './files.js';
import { banInfo, BAN_LIST_DATE } from './bans.js';

const MAIN_TYPES = ['Unit', 'Spell', 'Gear'];
let root;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const card = id => state.byId.get(id);

export function newDeck(name = t('Nuevo mazo')) {
  return { id: uid(), name, legendId: null, championId: null, main: {}, runes: {}, battlefields: [], side: {}, updated: Date.now() };
}

// ---------- reglas ----------
function legendOf(d) { return d.legendId ? card(d.legendId) : null; }
function identity(d) { const l = legendOf(d); return l ? domainsOf(l) : null; }
function sameChampion(a, b) {
  if (!a || !b) return false;
  if (championKey(a) === championKey(b)) return true;
  const ta = (a.tags || []).map(t => t.toLowerCase());
  return (b.tags || []).some(t => ta.includes(t.toLowerCase()));
}
export function isLegal(d, c) {
  const id = identity(d);
  if (!id) return true;
  return domainsOf(c).every(x => id.includes(x));
}
function countByName(d, name) {
  let n = 0;
  for (const [id, q] of Object.entries(d.main)) if (card(id)?._base === name) n += q;
  if (d.championId && card(d.championId)?._base === name) n += 1;
  for (const [id, q] of Object.entries(d.side || {})) if (card(id)?._base === name) n += q;
  return n;
}
export const sideCount = d => Object.values(d.side || {}).reduce((a, b) => a + b, 0);
export const mainCount = d => Object.values(d.main).reduce((a, b) => a + b, 0) + (d.championId ? 1 : 0);
export const runeCount = d => Object.values(d.runes).reduce((a, b) => a + b, 0);

export function validate(d) {
  const L = legendOf(d);
  const champ = d.championId ? card(d.championId) : null;
  const out = [];
  out.push({ ok: !!L, text: L ? t('Leyenda: {name}', { name: baseName(L) }) : t('Elige una Leyenda') });
  out.push({ ok: !!champ && sameChampion(L, champ), text: champ ? (sameChampion(L, champ) ? t('Campeón elegido: {name}', { name: baseName(champ) }) : t('El campeón no coincide con la Leyenda')) : t('Elige tu campeón') });
  const mc = mainCount(d);
  out.push({ ok: mc === 40, text: t('Mazo principal: {n}/40', { n: mc }) + (mc > 40 ? ' · ' + t('en torneo deben ser 40 exactas') : '') });
  const names = new Map();
  Object.entries(d.main).forEach(([id, q]) => { const c = card(id); if (c) names.set(c._base, (names.get(c._base) || 0) + q); });
  if (champ) names.set(champ._base, (names.get(champ._base) || 0) + 1);
  Object.entries(d.side || {}).forEach(([id, q]) => { const c = card(id); if (c) names.set(c._base, (names.get(c._base) || 0) + q); });
  const over = [...names].filter(([, q]) => q > 3).map(([n]) => n);
  out.push({ ok: !over.length, text: over.length ? t('Más de 3 copias: {list}', { list: over.join(', ') }) : t('Máximo 3 copias por nombre (principal + banquillo)') });
  const rc = runeCount(d);
  out.push({ ok: rc === 12, text: t('Runas: {n}/12', { n: rc }) });
  const bfNames = new Set(d.battlefields.map(id => card(id)?._base));
  out.push({ ok: d.battlefields.length === 3 && bfNames.size === 3, text: t('Campos de batalla: {n}/3', { n: d.battlefields.length }) + (bfNames.size < d.battlefields.length ? t(' (repetidos)') : '') });
  let sig = 0, sigBad = false;
  Object.entries(d.main).forEach(([id, q]) => { const c = card(id); if (c && isSignature(c)) { sig += q; if (L && (c.tags || []).length && !sameChampion(L, c)) sigBad = true; } });
  out.push({ ok: sig <= 3 && !sigBad, text: sigBad ? t('Hay cartas de firma de otro campeón') : t('Cartas de firma: {n}/3', { n: sig }) });
  const illegal = [...Object.keys(d.main), ...Object.keys(d.runes), d.championId].filter(Boolean).map(card).filter(c => c && !isLegal(d, c));
  out.push({ ok: !illegal.length, text: illegal.length ? t('Fuera de dominio: {list}', { list: illegal.map(baseName).slice(0, 3).join(', ') + (illegal.length > 3 ? '…' : '') }) : t('Identidad de dominio correcta') });
  // Banquillo: 10 cartas o menos (Tournament Rules 601.1.c.1)
  const sc = sideCount(d);
  out.push({ ok: sc <= 10, text: t('Banquillo: {n}/10', { n: sc }) + (sc > 10 ? ' · ' + t('máximo 10') : '') });
  // Cartas prohibidas
  const all = [d.legendId, d.championId, ...Object.keys(d.main), ...Object.keys(d.runes), ...d.battlefields, ...Object.keys(d.side || {})]
    .filter(Boolean).map(card).filter(Boolean);
  const banned = [...new Set(all.filter(c => banInfo(c) === 'standard').map(c => c._base))];
  out.push({ ok: !banned.length, text: banned.length ? t('Prohibidas: {list}', { list: banned.join(', ') }) : t('Sin cartas prohibidas (lista del {date})', { date: BAN_LIST_DATE }) });
  const ban2 = [...new Set(all.filter(c => banInfo(c) === '2v2').map(c => c._base))];
  if (ban2.length) out.push({ ok: true, warn: true, text: t('Prohibida sólo en 2v2: {list}', { list: ban2.join(', ') }) });
  return out;
}
export const isValid = d => validate(d).every(r => r.ok);

// Añade una carta donde corresponda según su tipo
export function addCardToDeck(d, c) {
  const tp = typeOf(c);
  d.updated = Date.now();
  if (tp === 'Legend') { d.legendId = c.id; return true; }
  if (tp === 'Battlefield') {
    if (d.battlefields.length >= 3) { toast(t('Ya tienes 3 campos de batalla'), 'warn'); return false; }
    if (d.battlefields.some(id => card(id)?._base === c._base)) { toast(t('Ese campo ya está en el mazo'), 'warn'); return false; }
    d.battlefields.push(c.id); return true;
  }
  if (tp === 'Rune') {
    if (runeCount(d) >= 12) { toast(t('Ya tienes 12 runas'), 'warn'); return false; }
    d.runes[c.id] = (d.runes[c.id] || 0) + 1; return true;
  }
  if (MAIN_TYPES.includes(tp)) {
    if (countByName(d, c._base) >= 3) { toast(t('Máximo 3 copias de {name}', { name: c._base }), 'warn'); return false; }
    // Si es el primer campeón compatible con la Leyenda, pasa a ser el campeón elegido
    if (!d.championId && isChampionUnit(c) && sameChampion(legendOf(d), c) && !isSignature(c)) { d.championId = c.id; toast(t('Campeón elegido: {name}', { name: c._base })); return true; }
    d.main[c.id] = (d.main[c.id] || 0) + 1; return true;
  }
  toast(t('Este tipo de carta no va en el mazo'), 'warn');
  return false;
}

// Banquillo (Sideboard): cartas de Unidad/Hechizo/Equipo; no cuenta para la validación del mazo
function addToSide(d, c) {
  d.side = d.side || {};
  if (!MAIN_TYPES.includes(typeOf(c))) { toast(t('En el banquillo sólo van unidades, hechizos y equipo'), 'warn'); return false; }
  if (countByName(d, c._base) >= 3) { toast(t('Máximo 3 copias de {name}', { name: c._base }), 'warn'); return false; }
  if (sideCount(d) >= 10) { toast(t('El banquillo admite 10 cartas como máximo'), 'warn'); return false; }
  d.side[c.id] = (d.side[c.id] || 0) + 1; d.updated = Date.now(); return true;
}

function removeOne(d, section, id) {
  d.updated = Date.now();
  if (section === 'battlefields') d.battlefields = d.battlefields.filter(x => x !== id);
  else { d[section][id]--; if (d[section][id] <= 0) delete d[section][id]; }
}

// ---------- lista de mazos ----------
export function renderDecks(container, deckId) {
  root = container;
  if (deckId) {
    const d = state.decks.find(x => x.id === deckId);
    if (d) return renderEditor(d);
  }
  const list = state.decks.slice().sort((a, b) => b.updated - a.updated);
  root.replaceChildren(h('div', { class: 'decks' },
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn gold', onclick: async () => {
        const d = newDeck(t('Mazo {n}', { n: state.decks.length + 1 }));
        state.decks.push(d); await saveDecks(); location.hash = '#/mazos/' + d.id;
      } }, icon('plus', 18), ' ', t('Nuevo mazo')),
      h('button', { class: 'btn arcane', onclick: importDeckDialog }, icon('paste', 18), ' ', t('Importar'))),
    list.length ? h('div', { class: 'deck-list' }, list.map(deckCard)) :
      emptyState('deck', t('Sin mazos todavía'), t('Crea tu primer mazo: elige una Leyenda y el resto de cartas se filtrarán por su identidad de dominio.'))));
}

function deckCard(d) {
  const L = legendOf(d);
  const ok = isValid(d);
  return h('button', { class: 'deck-card frame', onclick: () => { location.hash = '#/mazos/' + d.id; } },
    h('div', { class: 'dc-art' }, L ? cardImg(L) : h('div', { class: 'dc-noart' }, icon('deck', 32))),
    h('div', { class: 'dc-info' },
      h('div', { class: 'dc-name' }, d.name),
      h('div', { class: 'dc-sub' }, L ? domainPips(L, 12) : null, L ? baseName(L) : t('Sin Leyenda')),
      h('div', { class: 'dc-counts' },
        h('span', {}, `${mainCount(d)}/40`), h('span', {}, t('Runas {n}/12', { n: runeCount(d) })), h('span', {}, t('Campos {n}/3', { n: d.battlefields.length })), h('span', {}, `Side ${sideCount(d)}/10`)),
      h('span', { class: 'dc-status ' + (ok ? 'ok' : 'bad') }, ok ? t('Legal') : validate(d).some(r => !r.ok && /^(Prohibidas|Banned)/.test(r.text)) ? t('Con prohibidas') : t('Incompleto'))));
}

// ---------- editor ----------
let tab = 'main';

function renderEditor(d) {
  const L = legendOf(d);
  const C = d.championId ? card(d.championId) : null;
  const v = validate(d);
  const okCount = v.filter(x => x.ok).length;

  const slot = (c, label, onPick) => h('button', { class: 'slot-card' + (c ? '' : ' is-empty'), onclick: onPick },
    c ? cardImg(c) : h('div', { class: 'slot-empty' }, icon('plus', 22), h('span', {}, label)),
    h('span', { class: 'slot-label' }, label));

  const tabs = h('div', { class: 'seg tabs' },
    [['main', t('Principal {n}', { n: mainCount(d) })], ['runes', `${t('Runas:').replace(':', '')} ${runeCount(d)}`], ['battlefields', `${t('Campos:').replace(':', '')} ${d.battlefields.length}`], ['side', `${t('Side')} ${Object.values(d.side || {}).reduce((a, b) => a + b, 0)}`]].map(([k, l]) =>
      h('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; renderEditor(d); } }, l)));

  root.replaceChildren(h('div', { class: 'editor' },
    h('div', { class: 'ed-head' },
      h('button', { class: 'icon-btn', 'aria-label': t('Volver'), onclick: () => { location.hash = '#/mazos'; } }, icon('back')),
      h('input', { class: 'input title-input', value: d.name, maxlength: 30, onchange: async e => { d.name = e.target.value || t('Mazo'); d.updated = Date.now(); await saveDecks(); } }),
      h('button', { class: 'icon-btn', 'aria-label': t('Opciones'), onclick: () => deckMenu(d) }, icon('gear'))),
    h('div', { class: 'ed-top' },
      slot(L, t('Leyenda'), () => picker(d, 'legend')),
      slot(C, t('Campeón'), () => picker(d, 'champion')),
      h('div', { class: 'ed-side' },
        L ? h('div', { class: 'identity' }, domainsOf(L).map(x => h('span', { class: 'id-chip', style: { '--dc': DOMAINS[x].color } }, domainName(x)))) : null,
        h('button', { class: 'valid-box ' + (okCount === v.length ? 'ok' : ''), onclick: () => showValidation(v) },
          h('b', {}, okCount === v.length ? t('Mazo legal') : t('{ok}/{n} requisitos', { ok: okCount, n: v.length })),
          h('span', {}, t('Ver detalles'))),
        tab === 'main' ? curve(d) : null)),
    tabs,
    sectionList(d, tab),
    h('button', { class: 'fab', 'aria-label': t('Añadir cartas'), onclick: () => picker(d, tab) }, icon('plus', 26))));
}

function showValidation(v) {
  sheet(t('Requisitos del mazo'), h('ul', { class: 'checks' }, v.map(r =>
    h('li', { class: r.warn ? 'bad' : r.ok ? 'ok' : 'bad' }, icon(r.ok && !r.warn ? 'check' : 'warn', 18), r.text))));
}

function curve(d) {
  const buckets = Array(8).fill(0);
  const all = [...Object.entries(d.main)];
  if (d.championId) all.push([d.championId, 1]);
  all.forEach(([id, q]) => { const e = card(id)?.attributes?.energy ?? 0; buckets[Math.min(7, e)] += q; });
  const max = Math.max(1, ...buckets);
  return h('div', { class: 'curve' }, buckets.map((n, i) =>
    h('div', { class: 'bar' }, h('i', { style: { height: (n / max * 100) + '%' } }), h('span', {}, i === 7 ? '7+' : i))));
}

function sectionList(d, section) {
  let entries;
  if (section === 'battlefields') entries = d.battlefields.map(id => [id, 1]);
  else entries = Object.entries(d[section] || {});
  entries = entries.map(([id, q]) => [card(id), q]).filter(([c]) => c);
  if (!entries.length) return h('p', { class: 'muted center pad' }, t('Pulsa + para añadir cartas'));
  const groups = new Map();
  entries.sort((a, b) => (a[0].attributes?.energy ?? 0) - (b[0].attributes?.energy ?? 0) || a[0].name.localeCompare(b[0].name))
    .forEach(([c, q]) => { const tp = typeOf(c); if (!groups.has(tp)) groups.set(tp, []); groups.get(tp).push([c, q]); });
  return h('div', { class: 'deck-sections' }, [...groups].map(([tp, rows]) => h('div', { class: 'grp' },
    h('h4', {}, `${typeName(tp)} · ${rows.reduce((a, [, q]) => a + q, 0)}`),
    rows.map(([c, q]) => {
      const have = ownedByName(c._base);
      return h('div', { class: 'row-card' },
        h('button', { class: 'rc-main', onclick: () => openCard(c, { onAfter: () => renderEditor(d) }) },
          h('span', { class: 'rc-cost' }, c.attributes?.energy ?? '·'),
          h('span', { class: 'rc-name' }, c.name), domainPips(c, 9),
          banInfo(c) ? h('span', { class: 'ban-tag' + (banInfo(c) === '2v2' ? ' duo' : '') }, banInfo(c) === '2v2' ? 'BAN 2v2' : 'BAN') : null,
          have < q ? h('span', { class: 'rc-miss', title: t('Te faltan copias') }, t('tienes {n}', { n: have })) : null),
        h('div', { class: 'rc-qty' },
          h('button', { class: 'icon-btn sm', onclick: async () => { removeOne(d, section, c.id); await saveDecks(); renderEditor(d); } }, icon('minus', 16)),
          h('b', {}, q),
          section !== 'battlefields' ? h('button', { class: 'icon-btn sm', onclick: async () => { if (section === 'side' ? addToSide(d, c) : addCardToDeck(d, c)) { await saveDecks(); renderEditor(d); } } }, icon('plus', 16)) : null));
    }))));
}

// ---------- selector de cartas ----------
function picker(d, mode) {
  const L = legendOf(d);
  const opts = { legalOnly: true, ownedOnly: false };
  const title = t({ legend: 'Elige Leyenda', champion: 'Elige campeón', main: 'Añadir al mazo principal', runes: 'Añadir runas', battlefields: 'Añadir campos de batalla', side: 'Añadir al banquillo' }[mode]);
  if ((mode === 'champion' || mode === 'main' || mode === 'runes') && !L) toast(t('Consejo: elige antes la Leyenda para filtrar por dominio'));
  const input = h('input', { class: 'input', type: 'search', placeholder: t('Buscar…') });
  const grid = h('div', { class: 'grid' });
  const info = h('div', { class: 'picker-info' });
  let s;
  const filterFn = c => {
    if (isVariant(c)) return false;
    const tp = typeOf(c);
    if (mode === 'legend') return tp === 'Legend';
    if (mode === 'champion') return isChampionUnit(c) && !isSignature(c) && (!L || sameChampion(L, c));
    if (mode === 'runes') return tp === 'Rune' && (!opts.legalOnly || isLegal(d, c));
    if (mode === 'battlefields') return tp === 'Battlefield';
    if (!MAIN_TYPES.includes(tp)) return false;
    if (mode === 'side') return !opts.legalOnly || isLegal(d, c);
    if (opts.legalOnly && !isLegal(d, c)) return false;
    if (opts.legalOnly && isSignature(c) && L && (c.tags || []).length && !sameChampion(L, c)) return false;
    return true;
  };
  const inDeck = c => mode === 'battlefields' ? (d.battlefields.includes(c.id) ? 1 : 0)
    : mode === 'runes' ? (d.runes[c.id] || 0) : mode === 'main' ? countByName(d, c._base) : mode === 'side' ? ((d.side || {})[c.id] || 0) : 0;
  const draw = () => {
    const res = search({ q: input.value, ownedOnly: opts.ownedOnly }).filter(filterFn).slice(0, 150);
    info.textContent = mode === 'main' ? t('Principal: {n}/40', { n: mainCount(d) }) : mode === 'runes' ? t('Runas: {n}/12', { n: runeCount(d) }) : mode === 'battlefields' ? t('Campos de batalla: {n}/3', { n: d.battlefields.length }) : t('{n} opciones', { n: res.length });
    grid.replaceChildren(...res.map(c => {
      const n = inDeck(c);
      return h('button', { class: 'tile' + (n ? ' has' : '') + (owned(c.id) ? '' : ' unowned'), onclick: async () => {
        if (mode === 'legend') { d.legendId = c.id; if (d.championId && !sameChampion(c, card(d.championId))) d.championId = null; s.close(); }
        else if (mode === 'champion') { d.championId = c.id; s.close(); }
        else if (mode === 'side' ? !addToSide(d, c) : !addCardToDeck(d, c)) return;
        d.updated = Date.now();
        await saveDecks();
        if (mode !== 'legend' && mode !== 'champion') draw();
      } }, cardImg(c), n ? h('span', { class: 'badge' }, '×' + n) : null);
    }));
  };
  input.addEventListener('input', debounce(draw));
  const sw = (label, key) => h('label', { class: 'switch' },
    h('input', { type: 'checkbox', checked: opts[key], onchange: e => { opts[key] = e.target.checked; draw(); } }), h('span', { class: 'sw' }), label);
  s = sheet(title, h('div', { class: 'picker' }, input,
    h('div', { class: 'toggles' }, (mode === 'main' || mode === 'runes' || mode === 'side') ? sw(t('Sólo legales'), 'legalOnly') : null, sw(t('Sólo mi colección'), 'ownedOnly')),
    info, grid), { full: true, onClose: () => renderEditor(d) });
  draw();
}

// ---------- exportar / importar / borrar ----------
// ---------- exportar / importar en formato Piltover Archive ----------
// Legend: / Champion: / MainDeck: / Battlefields: / Runes: / Sideboard:   ·   "3 Diana, Lunari"
// Los nombres van como en Piltover Archive ("Campeón, Título"); en la base de datos vienen como "Campeón - Título".
const pilName = c => (c?._base || '').replace(/\s+-\s+/, ', ');

export function deckToText(d) {
  const line = (id, q) => `${q} ${pilName(card(id)) || id}`;
  const sect = (title, rows) => [title + ':', ...rows, ''];
  const out = [];
  out.push(...sect('Legend', d.legendId ? [line(d.legendId, 1)] : []));
  out.push(...sect('Champion', d.championId ? [line(d.championId, 1)] : []));
  out.push(...sect('MainDeck', Object.entries(d.main).map(([id, q]) => line(id, q))));
  out.push(...sect('Battlefields', d.battlefields.map(id => line(id, 1))));
  out.push(...sect('Runes', Object.entries(d.runes).map(([id, q]) => line(id, q))));
  const side = Object.entries(d.side || {});
  if (side.length) out.push(...sect('Sideboard', side.map(([id, q]) => line(id, q))));
  return out.join('\n').trim() + '\n';
}

// Búsqueda tolerante: "Diana, Lunari" = "Diana - Lunari"; ignora mayúsculas, tildes y signos
let nameMap = null;
function findByName(name) {
  if (!nameMap || nameMap.size === 0 || nameMap._n !== state.cards.length) {
    nameMap = new Map(); nameMap._n = state.cards.length;
    for (const c of state.cards) {
      for (const key of [normalize(c._base), normalize(c.name)]) {
        const cur = nameMap.get(key);
        if (!cur || (isVariant(cur) && !isVariant(c))) nameMap.set(key, c);
      }
    }
  }
  return nameMap.get(normalize(name)) || null;
}

const SECTIONS = [
  [/^(legend|leyenda)s?$/, 'legend'], [/^(champion|campe[oó]n)$/, 'champion'],
  [/^(maindeck|main deck|main|principal|mazo)$/, 'main'], [/^(battlefields?|campos?)$/, 'battlefields'],
  [/^(runes?|runas?)$/, 'runes'], [/^(sideboard|side|banquillo)$/, 'side'],
];

export function parseDeckText(txt, name) {
  const d = newDeck(name || t('Mazo importado'));
  d.side = {};
  let section = 'main';
  const miss = [];
  txt.split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith('//')) { if (!name && line.slice(2).trim()) d.name = line.slice(2).trim(); return; }
    const head = line.toLowerCase().replace(/:$/, '').trim();
    const sec = SECTIONS.find(([re]) => re.test(head));
    if (sec && !/^\d/.test(line)) { section = sec[1]; return; }
    const m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!m) return;
    const c = findByName(m[2]);
    if (!c) { miss.push(m[2]); return; }
    const q = +m[1];
    if (section === 'side') d.side[c.id] = (d.side[c.id] || 0) + q;
    else if (section === 'legend' || typeOf(c) === 'Legend') d.legendId = c.id;
    else if (section === 'champion') d.championId = c.id;
    else if (section === 'battlefields' || typeOf(c) === 'Battlefield') { if (!d.battlefields.includes(c.id)) d.battlefields.push(c.id); }
    else if (section === 'runes' || typeOf(c) === 'Rune') d.runes[c.id] = (d.runes[c.id] || 0) + q;
    else d.main[c.id] = (d.main[c.id] || 0) + q;
  });
  return { deck: d, miss };
}

function importDeckDialog() {
  const ta = h('textarea', { class: 'input area', placeholder: 'Legend:\n1 Diana, Scorn of the Moon\n\nChampion:\n1 Diana, Lunari\n\nMainDeck:\n3 …\n\nBattlefields:\n1 …\n\nRunes:\n6 …\n\nSideboard:\n3 …' });
  let fileName = '';
  let s;
  s = sheet(t('Importar mazo'), h('div', {},
    h('p', { class: 'muted' }, t('Pega una lista en formato Piltover Archive (Legend / Champion / MainDeck / Battlefields / Runes / Sideboard) o carga un .txt.')),
    h('button', { class: 'btn small arcane', onclick: async () => { const f = await pickTxt(); if (f) { ta.value = f.text; fileName = f.name; } } }, icon('grimoire', 16), ' ', t('Cargar archivo .txt')),
    ta,
    h('button', { class: 'btn gold', onclick: async () => {
      const { deck, miss } = parseDeckText(ta.value, fileName);
      state.decks.push(deck); await saveDecks(); s.close();
      if (miss.length) sheet(t('Importado · {n} cartas no encontradas', { n: miss.length }), h('ul', { class: 'checks' }, miss.map(n => h('li', { class: 'bad' }, icon('warn', 18), n))));
      else toast(t('Mazo importado'));
      location.hash = '#/mazos/' + deck.id;
    } }, t('Importar'))), { full: true });
}

function deckMenu(d) {
  let s;
  s = sheet(d.name, h('div', { class: 'btn-col' },
    h('button', { class: 'btn rift', onclick: async () => {
      const txt = deckToText(d);
      try { await navigator.clipboard.writeText(txt); toast(t('Lista copiada al portapapeles')); s.close(); }
      catch { s.close(); sheet(t('Exportar'), h('textarea', { class: 'input area' }, txt)); }
    } }, icon('copy', 18), ' ', t('Copiar lista')),
    h('button', { class: 'btn rift', onclick: async () => {
      try { const where = await saveTxt(safeName(d.name) + '.txt', deckToText(d)); s.close(); toast(t('Guardado en {path}', { path: where })); }
      catch (e) {
        // Si no se puede escribir en Documentos, se ofrece la hoja de compartir (Guardar en Archivos, Drive…)
        try { await shareTxt(safeName(d.name) + '.txt', deckToText(d), d.name); s.close(); }
        catch { toast(t('No se pudo guardar: {msg}', { msg: e.message || e }), 'warn'); }
      }
    } }, icon('deck', 18), ' ', t('Guardar como .txt')),
    h('button', { class: 'btn arcane', onclick: async () => {
      try { await shareTxt(safeName(d.name) + '.txt', deckToText(d), d.name); s.close(); }
      catch (e) { if (!/cancel/i.test(e.message || '')) toast(t('No se pudo compartir: {msg}', { msg: e.message || e }), 'warn'); }
    } }, icon('sparkle', 18), ' ', t('Compartir .txt')),
    h('button', { class: 'btn steel', onclick: async () => {
      const copy = JSON.parse(JSON.stringify(d)); copy.id = uid(); copy.name = d.name + t(' (copia)'); copy.updated = Date.now();
      state.decks.push(copy); await saveDecks(); s.close(); location.hash = '#/mazos/' + copy.id;
    } }, icon('deck', 18), ' ', t('Duplicar')),
    h('button', { class: 'btn steel', onclick: () => { s.close(); missingCards(d); } }, icon('grimoire', 18), ' ', t('Cartas que me faltan')),
    h('button', { class: 'btn danger', onclick: async () => {
      s.close();
      const ok = await confirmDialog(t('Borrar mazo'), t('¿Seguro que quieres borrar "{name}"?', { name: d.name }), [
        { label: t('Cancelar'), value: false, kind: 'ghost' }, { label: t('Borrar'), value: true, kind: 'danger' }]);
      if (!ok) return;
      state.decks = state.decks.filter(x => x.id !== d.id); await saveDecks(); location.hash = '#/mazos';
    } }, icon('trash', 18), ' ', t('Borrar mazo'))));
}

function missingCards(d) {
  const need = new Map();
  const add = (id, q) => { const c = card(id); if (c) need.set(c._base, (need.get(c._base) || 0) + q); };
  if (d.legendId) add(d.legendId, 1);
  if (d.championId) add(d.championId, 1);
  Object.entries(d.main).forEach(([id, q]) => add(id, q));
  Object.entries(d.runes).forEach(([id, q]) => add(id, q));
  d.battlefields.forEach(id => add(id, 1));
  Object.entries(d.side || {}).forEach(([id, q]) => add(id, q));
  const miss = [...need].map(([n, q]) => [n, q - ownedByName(n)]).filter(([, m]) => m > 0);
  sheet(t('Te faltan'), miss.length
    ? h('ul', { class: 'checks' }, miss.map(([n, m]) => h('li', { class: 'bad' }, h('b', {}, m + '×'), ' ', n)))
    : h('p', { class: 'center' }, t('¡Tienes todas las cartas de este mazo!')), { full: true });
}
