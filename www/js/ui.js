// Utilidades de interfaz: creación de elementos, iconos, avisos y hojas modales.
import { DOMAINS, domainsOf, imageOf, imgUrl, owned, domainName } from './data.js';
import { t } from './i18n.js';
import { banInfo } from './bans.js';

// Espera a que el usuario deje de escribir antes de buscar
export function debounce(fn, ms = 160) {
  let id;
  return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); };
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv);
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const ch of children.flat(Infinity)) {
    if (ch == null || ch === false) continue;
    el.append(ch instanceof Node ? ch : document.createTextNode(String(ch)));
  }
  return el;
}

// Iconos SVG propios (trazo fino, estilo hextech)
const P = {
  swords: '<path d="M4 4l9 9M4 4v4M4 4h4M20 4l-9 9M20 4v4M20 4h-4M7 17l-3 3M17 17l3 3M9 15l-2 2 2 2 2-2M15 15l2 2-2 2-2-2"/>',
  grimoire: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11"/><path d="M12 6.5l1.5 2.5-1.5 2.5-1.5-2.5z"/>',
  eye: '<path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3"/><path d="M12 8l4 4-4 4-4-4z"/><circle cx="12" cy="12" r="1"/>',
  deck: '<rect x="6" y="5" width="11" height="15" rx="1.5"/><path d="M9 3h9a2 2 0 012 2v12"/><path d="M11.5 9.5l2 3-2 3-2-3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  reset: '<path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9"/><path d="M4 4v5h5"/>',
  split: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 12h16"/><path d="M10 7.5h4M10 16.5h4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  sync: '<path d="M20 11a8 8 0 00-14-4.5L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0014 4.5l2-2.5"/><path d="M20 20v-5h-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  shield: '<path d="M12 3l7 3v6c0 4-3 7.5-7 9-4-1.5-7-5-7-9V6z"/>',
  crown: '<path d="M4 18h16M5 18L3 8l5 4 4-7 4 7 5-4-2 10"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V4H4v12h4"/>',
  paste: '<path d="M9 4h6v3H9z"/><path d="M15 5h3v15H6V5h3"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  turn: '<path d="M12 4a8 8 0 11-7.4 5"/><path d="M3 4l1.6 5 5-1.6"/>',
  sparkle: '<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/><path d="M12 9l3 3-3 3-3-3z"/>',
};
export function icon(name, size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.6'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.classList.add('ico');
  s.innerHTML = P[name] || '';
  return s;
}

export function domainPips(card, size = 12) {
  return h('span', { class: 'pips' }, domainsOf(card).map(d =>
    h('i', { class: 'pip', title: domainName(d), style: { background: DOMAINS[d].color, width: size + 'px', height: size + 'px' } })));
}

// Miniatura de carta (imagen con carga perezosa y nombre de respaldo)
// Tamaño de imagen según dónde se muestra (px reales en pantalla × densidad)
const IMG_W = { big: 744, 'bf-big': 600, 'bf-card': 400, 'bf-thumb': 300 };
export function cardImg(card, cls = '') {
  const original = imageOf(card);
  const url = imgUrl(card, IMG_W[cls] || 300);
  const fallback = h('div', { class: 'card-fallback' },
    h('span', { class: 'cf-name' }, card.name), domainPips(card, 10));
  const wrap = h('div', { class: `card-img ${cls} ${card.orientation === 'landscape' ? 'landscape' : ''}` }, fallback);
  const ban = banInfo(card);
  if (ban) wrap.append(h('span', { class: 'ban-ribbon' + (ban === '2v2' ? ' duo' : ''), title: ban === '2v2' ? t('Prohibida en 2v2') : t('Prohibida en Standard') }, ban === '2v2' ? 'BAN 2v2' : 'BAN'));
  if (url) {
    const img = h('img', { loading: 'lazy', alt: card.name, src: url, decoding: 'async', fetchpriority: 'low' });
    img.addEventListener('load', () => wrap.classList.add('loaded'));
    // Si el CDN no acepta el redimensionado, se usa la imagen original
    img.addEventListener('error', () => { if (img.src !== original && original) img.src = original; else img.remove(); });
    wrap.prepend(img);
  }
  return wrap;
}

export function cardTile(card, { onClick, badge } = {}) {
  const n = badge !== undefined ? badge : owned(card.id);
  return h('button', { class: 'tile' + (n ? ' has' : ''), 'data-id': card.id, onclick: () => onClick && onClick(card) },
    cardImg(card),
    n ? h('span', { class: 'badge' }, '×' + n) : null);
}

// ---------- avisos ----------
let toastTimer;
export function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, 2600);
}

// ---------- hoja modal ----------
export function sheet(title, content, { full = false, onClose } = {}) {
  const root = document.getElementById('modal-root');
  const close = () => {
    overlay.classList.remove('open');
    setTimeout(() => overlay.remove(), 220);
    onClose && onClose();
    document.removeEventListener('backbutton', close);
  };
  const overlay = h('div', { class: 'overlay', onclick: e => { if (e.target === overlay) close(); } },
    h('div', { class: 'sheet' + (full ? ' full' : '') },
      h('div', { class: 'sheet-head' },
        h('h2', {}, title),
        h('button', { class: 'icon-btn', 'aria-label': t('Cerrar'), onclick: close }, icon('close'))),
      h('div', { class: 'sheet-body' }, content)));
  root.append(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  return { close, el: overlay };
}

export function confirmDialog(title, text, buttons) {
  return new Promise(resolve => {
    let s;
    const body = h('div', { class: 'confirm' },
      h('p', {}, text),
      h('div', { class: 'btn-row' }, buttons.map(b =>
        h('button', { class: 'btn ' + (b.kind || ''), onclick: () => { resolve(b.value); s.close(); } }, b.label))));
    s = sheet(title, body, { onClose: () => resolve(null) });
  });
}

export function emptyState(iconName, title, text, action) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-sigil' }, icon(iconName, 40)),
    h('h3', {}, title), h('p', {}, text), action || null);
}
