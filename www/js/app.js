// Arranque y navegación por pestañas (hash router).
import { h, icon, sheet, toast } from './ui.js';
import { t, lang, setLang } from './i18n.js';
import { THEMES, currentTheme, applyTheme } from './themes.js';
import { loadAll, state, syncCards } from './data.js';
import { loadBans, banDate } from './bans.js';
import { initCounter, render as renderCounter, leaveCounter } from './counter.js';
import { renderCollection } from './collection.js';
import { renderScanner, stopScanner } from './scanner.js';
import { renderDecks } from './decks.js';

const TABS = [
  { id: 'partida', label: 'Partida', icon: 'swords', title: 'Marcador' },
  { id: 'coleccion', label: 'Colección', icon: 'grimoire', title: 'Colección' },
  { id: 'escaner', label: 'Escáner', icon: 'eye', title: 'Escáner' },
  { id: 'mazos', label: 'Mazos', icon: 'deck', title: 'Mazos' },
];
let current = null;

function buildNav() {
  const nav = document.getElementById('tabbar');
  nav.replaceChildren(...TABS.map(tb => h('a', { href: '#/' + tb.id, class: 'tab', 'data-tab': tb.id },
    h('span', { class: 'tab-glyph' }, icon(tb.icon, 24)), h('span', { class: 'tab-label' }, t(tb.label)))));
}

function route() {
  const [, tabId = 'coleccion', sub] = location.hash.split('/');
  const tab = TABS.find(tb => tb.id === tabId) || TABS[0];
  if (current === 'escaner' && tab.id !== 'escaner') stopScanner();
  if (current === 'partida' && tab.id !== 'partida') leaveCounter();
  current = tab.id;
  // Con el botón atrás de Android cambia el hash: cerramos hojas abiertas
  document.getElementById('modal-root').replaceChildren();
  document.querySelectorAll('.victory').forEach(v => v.remove());
  document.querySelectorAll('.tab').forEach(a => a.classList.toggle('on', a.dataset.tab === tab.id));
  document.getElementById('view-title').textContent = t(tab.title);
  document.body.dataset.view = tab.id;
  const view = document.getElementById('view');
  view.scrollTop = 0;
  const box = h('div', { class: 'view-inner' });
  view.replaceChildren(box);
  if (tab.id === 'partida') renderCounter(box);
  if (tab.id === 'coleccion') renderCollection(box);
  if (tab.id === 'escaner') renderScanner(box);
  if (tab.id === 'mazos') renderDecks(box, sub);
}


// Ajustes generales de la app (idioma)
function openAppSettings() {
  const body = h('div', { class: 'settings' },
    h('label', { class: 'lbl' }, t('Idioma')),
    h('div', { class: 'seg' },
      [['es', 'Español'], ['en', 'English']].map(([code, name]) =>
        h('button', { class: lang === code ? 'on' : '', onclick: () => { if (code !== lang) setLang(code); } }, name))),
    h('p', { class: 'muted small' }, t('La app se recargará para aplicar el idioma.')),
    h('label', { class: 'lbl' }, t('Tema')),
    h('div', { class: 'theme-grid' }, THEMES.map(th => h('button', {
      class: 'theme-card' + (currentTheme() === th.id ? ' on' : ''), 'data-id': th.id,
      onclick: e => {
        applyTheme(th.id);
        e.currentTarget.parentNode.querySelectorAll('.theme-card').forEach(c => c.classList.toggle('on', c.dataset.id === th.id));
      },
    },
      h('span', { class: 'th-swatch', style: { background: th.sw[0] } }, th.sw.slice(1).map(c => h('i', { style: { background: c } }))),
      h('b', {}, th.name), h('small', {}, t(th.es))))),
    h('label', { class: 'lbl' }, t('Acerca de')),
    h('p', { class: 'muted small' }, 'RiftPocket 1.0 · ', t('App no oficial hecha por fans. Riftbound y League of Legends son marcas de Riot Games. Datos de cartas: Riftcodex.')));
  sheet(t('Ajustes de la app'), body, { full: true });
}

async function start() {
  applyTheme(currentTheme());
  buildNav();
  document.getElementById('brand-sigil').append(icon('sparkle', 20));
  const gear = document.getElementById('app-settings');
  gear.append(icon('gear'));
  gear.setAttribute('aria-label', t('Ajustes de la app'));
  gear.addEventListener('click', openAppSettings);
  await Promise.all([loadAll(), initCounter()]);
  window.addEventListener('hashchange', route);
  if (!location.hash) location.hash = '#/coleccion';
  route();
  document.getElementById('splash').classList.add('gone');
  window.__rp = state; // depuración
  // Lista de prohibidas: copia guardada + la última de GitHub (si hay internet)
  loadBans().then(changed => { if (changed && state.cards.length) toast(t('Lista de cartas prohibidas actualizada ({date})', { date: banDate() })); });
  // Base de cartas: se actualiza sola en segundo plano si tiene más de 7 días (o si es de una versión antigua)
  const week = 7 * 24 * 3600 * 1000;
  const old = state.lastSync && Date.now() - new Date(state.lastSync).getTime() > week;
  if (state.cards.length && navigator.onLine && (state.needsResync || old)) {
    setTimeout(async () => {
      const before = new Set(state.cards.map(c => c.id));
      try {
        await syncCards();
        state.needsResync = false;
        const added = state.cards.filter(c => !before.has(c.id)).length;
        if (added) toast(t('{n} cartas nuevas añadidas a la base', { n: added }));
      } catch {}
    }, 2500);
  }
}
start();
