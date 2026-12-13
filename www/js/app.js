// Arranque y navegación por pestañas (hash router).
import { h, icon, sheet, toast } from './ui.js';
import { t, lang, setLang } from './i18n.js';
import { loadAll, state, syncCards } from './data.js';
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
    h('label', { class: 'lbl' }, t('Acerca de')),
    h('p', { class: 'muted small' }, 'RiftPocket 1.0 · ', t('App no oficial hecha por fans. Riftbound y League of Legends son marcas de Riot Games. Datos de cartas: Riftcodex.')));
  sheet(t('Ajustes de la app'), body);
}

async function start() {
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
  // Base de cartas de una versión anterior (sin iconos en el texto): se actualiza sola en segundo plano
  if (state.needsResync && navigator.onLine) {
    setTimeout(() => syncCards().then(() => { state.needsResync = false; toast(t('Base de cartas actualizada')); }).catch(() => {}), 1500);
  }
}
start();
