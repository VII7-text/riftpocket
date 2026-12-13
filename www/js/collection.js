// Colección: base de cartas, filtros, ficha de carta y cantidades (normal / foil).
import { t, locale } from './i18n.js';
import { renderCardText } from './cardtext.js';
import { banInfo } from './bans.js';
import { debounce } from './ui.js';
import { h, icon, sheet, toast, cardTile, cardImg, domainPips, emptyState } from './ui.js';
import {
  state, search, syncCards, owned, addToCollection, replaceCollection, onChange,
  DOMAINS, TYPES_ES, typeOf, domainName, typeName, rarityName, imgUrl, setCode, domainsOf, isVariant, saveDecks,
} from './data.js';

const filters = { q: '', set: '', type: '', domains: [], ownedOnly: false, hideVariants: false };
let root, grid, results = [], shown = 0, observer;
const PAGE = 60;

export function renderCollection(container) {
  root = container;
  if (!state.cards.length) return renderEmpty();

  const stats = collectionStats();
  const searchInput = h('input', { class: 'input search', type: 'search', placeholder: t('Nombre, código (OGN-012) o etiqueta…'), value: filters.q,
    oninput: debounce(e => { filters.q = e.target.value; refresh(); }) });

  const setSel = h('select', { class: 'input mini', onchange: e => { filters.set = e.target.value; refresh(); } },
    h('option', { value: '' }, t('Todas las expansiones')),
    state.sets.map(s => h('option', { value: s.id, selected: filters.set === s.id }, `${s.label} (${s.id})`)));
  const typeSel = h('select', { class: 'input mini', onchange: e => { filters.type = e.target.value; refresh(); } },
    h('option', { value: '' }, t('Todos los tipos')),
    Object.keys(TYPES_ES).map(k => h('option', { value: k, selected: filters.type === k }, typeName(k))));

  const domRow = h('div', { class: 'dom-filter' }, Object.entries(DOMAINS).map(([k, d]) =>
    h('button', { class: 'dom-chip' + (filters.domains.includes(k) ? ' on' : ''), style: { '--dc': d.color },
      onclick: e => {
        filters.domains = filters.domains.includes(k) ? filters.domains.filter(x => x !== k) : [...filters.domains, k];
        e.currentTarget.classList.toggle('on'); refresh();
      } }, domainName(k))));

  const toggles = h('div', { class: 'toggles' },
    toggle(t('Sólo mi colección'), 'ownedOnly'),
    toggle(t('Ocultar variantes'), 'hideVariants'));

  grid = h('div', { class: 'grid' });
  const count = h('div', { class: 'result-count' });

  root.replaceChildren(h('div', { class: 'collection' },
    h('div', { class: 'stats-strip frame' },
      stat(stats.unique, t('Únicas')), stat(stats.copies, t('Copias')), stat(stats.foil, t('Foil')),
      h('button', { class: 'icon-btn', 'aria-label': t('Progreso y opciones'), onclick: openCollectionMenu }, icon('gear'))),
    h('div', { class: 'filters' }, searchInput, h('div', { class: 'row2' }, setSel, typeSel), domRow, toggles),
    count, grid, h('div', { class: 'sentinel' })));

  refresh();
  function refresh() {
    results = search(filters);
    count.textContent = t('{n} cartas', { n: results.length });
    grid.replaceChildren();
    shown = 0;
    more();
  }
  observer?.disconnect();
  observer = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { rootMargin: '600px' });
  observer.observe(root.querySelector('.sentinel'));
}

function toggle(label, key) {
  return h('label', { class: 'switch' },
    h('input', { type: 'checkbox', checked: filters[key], onchange: e => { filters[key] = e.target.checked; renderCollection(root); } }),
    h('span', { class: 'sw' }), label);
}

function stat(n, label) {
  return h('div', { class: 'stat' }, h('b', {}, n), h('span', {}, label));
}

function more() {
  const slice = results.slice(shown, shown + PAGE);
  shown += slice.length;
  grid.append(...slice.map(c => cardTile(c, { onClick: card => openCard(card, { list: results }) })));
}

function collectionStats() {
  let unique = 0, copies = 0, foil = 0;
  for (const [id, e] of Object.entries(state.collection)) {
    if (!state.byId.has(id)) continue;
    unique++; copies += (e.n || 0) + (e.f || 0); foil += e.f || 0;
  }
  return { unique, copies, foil };
}

function renderEmpty() {
  const progress = h('div', { class: 'progress' }, h('i'));
  const label = h('p', { class: 'muted center' }, '');
  const btn = h('button', { class: 'btn gold big', onclick: async () => {
    btn.disabled = true; progress.classList.add('on');
    try {
      const n = await syncCards((p, tt) => { progress.firstChild.style.width = (p / tt * 100) + '%'; label.textContent = t('Página {p} de {t}', { p, t: tt }); });
      toast(t('{n} cartas descargadas', { n }));
      renderCollection(root);
    } catch (e) {
      label.textContent = t('No se pudo descargar: {msg}. Comprueba la conexión.', { msg: e.message });
      btn.disabled = false;
    }
  } }, icon('sync', 20), ' ', t('Descargar base de cartas'));
  root.replaceChildren(emptyState('grimoire', t('Tu grimorio está vacío'),
    t('Descarga una vez la base de datos de cartas de Riftbound (≈1.500 cartas). Después funciona sin conexión; las imágenes se cargan cuando hay red.'),
    h('div', { class: 'btn-col' }, btn, progress, label)));
}

// ---------- ficha de carta ----------
// Ficha de carta. Con `list` (los resultados filtrados) se puede deslizar a la siguiente / anterior.
export function openCard(card, { onAfter, list = null } = {}) {
  let idx = list ? list.indexOf(card) : -1;
  const nav = list && idx >= 0 && list.length > 1;
  const touched = new Set([card]);
  const holder = h('div', { class: 'cd-holder' });
  let sh;

  const preload = i => { const c = list?.[i]; if (c) { const im = new Image(); im.src = imgUrl(c, 744); } };
  const show = (c, dir = 0) => {
    card = c; touched.add(c);
    const el = detailBody(c);
    if (dir) el.classList.add(dir > 0 ? 'from-right' : 'from-left');
    holder.replaceChildren(el);
    if (sh) {
      sh.el.querySelector('.sheet-head h2').textContent = c.name;
      sh.el.querySelector('.sheet-body').scrollTop = 0;
    }
    if (nav) {
      counter.textContent = `${idx + 1} / ${list.length}`;
      prevBtn.disabled = idx === 0; nextBtn.disabled = idx === list.length - 1;
      preload(idx + 1); preload(idx - 1);
    }
  };
  const go = d => {
    if (!nav) return;
    const n = idx + d;
    if (n < 0 || n >= list.length) { holder.firstChild?.classList.add(d > 0 ? 'bounce-l' : 'bounce-r'); setTimeout(() => holder.firstChild?.classList.remove('bounce-l', 'bounce-r'), 300); return; }
    idx = n; show(list[idx], d);
  };

  const prevBtn = h('button', { class: 'cd-nav prev', 'aria-label': t('Anterior'), onclick: () => go(-1) }, icon('back', 20));
  const nextBtn = h('button', { class: 'cd-nav next', 'aria-label': t('Siguiente'), onclick: () => go(1) }, icon('back', 20));
  const counter = h('span', { class: 'cd-count' });
  const content = h('div', { class: 'cd-swipe' }, holder, nav ? h('div', { class: 'cd-navbar' }, prevBtn, counter, nextBtn) : null);

  // Deslizar con el dedo: la ficha sigue al dedo y, si el gesto es horizontal y largo, cambia de carta
  if (nav) {
    let x0 = 0, y0 = 0, dx = 0, horiz = null;
    content.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; horiz = null; }, { passive: true });
    content.addEventListener('touchmove', e => {
      const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (horiz === null && (Math.abs(mx) > 10 || Math.abs(my) > 10)) horiz = Math.abs(mx) > Math.abs(my) * 1.3;
      if (!horiz) return;
      dx = mx;
      const el = holder.firstChild;
      if (el) { el.style.transition = 'none'; el.style.transform = `translateX(${dx * 0.6}px)`; el.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / 600)); }
    }, { passive: true });
    content.addEventListener('touchend', () => {
      const el = holder.firstChild;
      if (el) { el.style.transition = ''; el.style.transform = ''; el.style.opacity = ''; }
      if (horiz && Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
      horiz = null; dx = 0;
    });
  }

  show(card);
  sh = sheet(card.name, content, { full: true, onClose: () => {
    onAfter && onAfter();
    if (root?.isConnected && root.querySelector('.collection')) touched.forEach(c => refreshStats(c));
  } });
  return sh;
}

function detailBody(card) {
  const a = card.attributes || {};
  const qty = foil => {
    const e = state.collection[card.id] || {};
    const val = h('b', { class: 'qty-val' }, (foil ? e.f : e.n) || 0);
    const upd = async d => { await addToCollection(card.id, d, foil); val.textContent = ((foil ? state.collection[card.id]?.f : state.collection[card.id]?.n) || 0); };
    return h('div', { class: 'qty' + (foil ? ' foil' : '') },
      h('span', { class: 'qty-label' }, foil ? t('Foil') : t('Normal')),
      h('button', { class: 'icon-btn', 'aria-label': t('Quitar'), onclick: () => upd(-1) }, icon('minus')),
      val,
      h('button', { class: 'icon-btn', 'aria-label': t('Añadir'), onclick: () => upd(+1) }, icon('plus')));
  };
  const sel = state.decks.length ? h('select', { class: 'input' }, state.decks.map(d => h('option', { value: d.id }, d.name))) : null;
  const deckSel = sel ? h('div', { class: 'add-deck' }, sel,
    h('button', { class: 'btn small gold', onclick: async () => {
      const deck = state.decks.find(d => d.id === sel.value);
      const { addCardToDeck } = await import('./decks.js');
      const r = addCardToDeck(deck, card);
      await saveDecks();
      toast(r ? t('Añadida a {name}', { name: deck.name }) : t('No se pudo añadir'), r ? '' : 'warn');
    } }, t('Añadir al mazo'))) : null;

  return h('div', { class: 'card-detail' },
    cardImg(card, 'big'),
    h('div', { class: 'cd-info' },
      h('div', { class: 'cd-meta' },
        domainPips(card, 14),
        h('span', {}, typeName(typeOf(card))),
        card.classification?.supertype ? h('span', {}, card.classification.supertype) : null,
        h('span', {}, card.classification?.rarity ? rarityName(card.classification.rarity) : ''),
        h('span', { class: 'code' }, (card.riftbound_id || '').toUpperCase())),
      banInfo(card) ? h('div', { class: 'ban-note' }, icon('warn', 16), ' ', banInfo(card) === '2v2' ? t('Prohibida en 2v2 Constructed') : t('Prohibida en Constructed (Standard y 2v2)')) : null,
      h('div', { class: 'cd-stats' },
        a.energy != null ? h('span', { class: 'st energy' }, h('b', {}, a.energy), t('Energía')) : null,
        a.power != null ? h('span', { class: 'st power' }, h('b', {}, a.power), t('Poder')) : null,
        a.might != null ? h('span', { class: 'st might' }, h('b', {}, a.might), t('Fuerza')) : null),
      renderCardText(card),
      h('div', { class: 'qty-box frame' }, qty(false), qty(true)),
      deckSel));
}

function refreshStats(card) {
  // Actualiza sólo la miniatura tocada y los contadores, sin perder el scroll
  const tile = grid?.querySelector(`.tile[data-id="${card.id}"]`);
  if (tile) tile.replaceWith(cardTile(card, { onClick: c => openCard(c, { list: results }) }));
  const st = collectionStats();
  const vals = root.querySelectorAll('.stats-strip .stat b');
  if (vals.length === 3) { vals[0].textContent = st.unique; vals[1].textContent = st.copies; vals[2].textContent = st.foil; }
}

// ---------- menú de colección ----------
function openCollectionMenu() {
  const bySet = state.sets.map(s => {
    const base = state.cards.filter(c => setCode(c) === s.id && !isVariant(c));
    const have = base.filter(c => owned(c.id)).length;
    return { ...s, have, total: base.length };
  });
  let sh;
  const body = h('div', { class: 'menu' },
    h('h3', { class: 'sub' }, t('Progreso por expansión')),
    bySet.map(s => h('div', { class: 'set-prog' },
      h('div', { class: 'sp-head' }, h('span', {}, s.label), h('span', { class: 'muted' }, `${s.have}/${s.total}`)),
      h('div', { class: 'progress on' }, h('i', { style: { width: (s.total ? s.have / s.total * 100 : 0) + '%' } })))),
    h('h3', { class: 'sub' }, t('Datos')),
    h('div', { class: 'btn-col' },
      h('button', { class: 'btn rift', onclick: async () => {
        sh.close(); toast(t('Actualizando base de cartas…'));
        try { const n = await syncCards(); toast(t('{n} cartas actualizadas', { n })); renderCollection(root); } catch (e) { toast(t('Error: {msg}', { msg: e.message }), 'warn'); }
      } }, icon('sync', 18), ' ', t('Actualizar base de cartas')),
      h('button', { class: 'btn rift', onclick: async () => {
        const txt = exportCollection();
        try { await navigator.clipboard.writeText(txt); toast(t('Colección copiada al portapapeles')); } catch { sheet(t('Exportar'), h('textarea', { class: 'input area' }, txt)); }
      } }, icon('copy', 18), ' ', t('Exportar colección (texto)')),
      h('button', { class: 'btn arcane', onclick: () => { sh.close(); importDialog(); } }, icon('paste', 18), ' ', t('Importar colección'))),
    h('p', { class: 'muted small' }, state.lastSync ? t('Base de cartas: {date} · Datos de Riftcodex (api.riftcodex.com)', { date: new Date(state.lastSync).toLocaleString(locale()) }) : ''));
  sh = sheet(t('Colección'), body, { full: true });
}

// Formato: "2 OGN-012 Jinx - Rebel *F*"  (una línea por carta; *F* = foil)
function exportCollection() {
  const lines = [];
  for (const [id, e] of Object.entries(state.collection)) {
    const c = state.byId.get(id); if (!c) continue;
    if (e.n) lines.push(`${e.n} ${(c.riftbound_id || '').toUpperCase()} ${c.name}`);
    if (e.f) lines.push(`${e.f} ${(c.riftbound_id || '').toUpperCase()} ${c.name} *F*`);
  }
  return lines.join('\n');
}

function importDialog() {
  const ta = h('textarea', { class: 'input area', placeholder: '2 OGN-012 Jinx - Rebel\n1 OGN-045 … *F*' });
  let sh;
  sh = sheet(t('Importar colección'), h('div', {},
    h('p', { class: 'muted' }, t('Pega una lista con el formato de exportación. Se sumará a tu colección actual.')),
    ta,
    h('button', { class: 'btn gold', onclick: async () => {
      const col = { ...state.collection };
      const byCode = new Map(state.cards.map(c => [(c.riftbound_id || '').toUpperCase(), c]));
      let ok = 0, bad = 0;
      ta.value.split('\n').forEach(line => {
        const m = line.trim().match(/^(\d+)\s+(\S+)/);
        if (!m) { if (line.trim()) bad++; return; }
        const c = byCode.get(m[2].toUpperCase());
        if (!c) { bad++; return; }
        const e = col[c.id] = { ...(col[c.id] || { n: 0, f: 0 }) };
        if (/\*F\*\s*$/.test(line)) e.f = (e.f || 0) + +m[1]; else e.n = (e.n || 0) + +m[1];
        ok++;
      });
      await replaceCollection(col);
      sh.close(); toast(t('{ok} líneas importadas', { ok }) + (bad ? t(' · {bad} sin reconocer', { bad }) : ''));
      renderCollection(root);
    } }, t('Importar'))), { full: true });
}

onChange(what => {
  if (!root?.isConnected) return;
  if (what === 'cards') return renderCollection(root);
  if (what === 'collection' && root.querySelector('.collection')) {
    const st = collectionStats();
    const vals = root.querySelectorAll('.stats-strip .stat b');
    if (vals.length === 3) { vals[0].textContent = st.unique; vals[1].textContent = st.copies; vals[2].textContent = st.foil; }
    grid?.querySelectorAll('.tile').forEach(t => {
      const c = state.byId.get(t.dataset.id);
      const n = c ? owned(c.id) : 0;
      if (c && t.classList.contains('has') !== !!n || (n && t.querySelector('.badge')?.textContent !== '×' + n)) t.replaceWith(cardTile(c, { onClick: cc => openCard(cc, { list: results }) }));
    });
  }
});
