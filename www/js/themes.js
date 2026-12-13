// Temas visuales de RiftPocket, inspirados en Riftbound y League of Legends.
// Los colores de cada tema están en css/app.css ([data-theme="…"]); aquí sólo el nombre y la muestra.
const KEY = 'rp-theme';

export const THEMES = [
  { id: 'hextech',       name: 'Hextech',             es: 'La Grieta: oro y cian hextech',          sw: ['#08101c', '#c8aa6e', '#0ac8b9', '#7b5cff'] },
  { id: 'piltover-zaun', name: 'Piltover & Zaun',     es: 'Latón de Piltover y quimtec de Zaun',     sw: ['#0a1415', '#d9b26a', '#9dff3f', '#ff3fa4'] },
  { id: 'kda',           name: 'K/DA',                es: 'Neón rosa y violeta, escenario pop',      sw: ['#0f0819', '#f3b8ea', '#ff3fb4', '#8a4dff'] },
  { id: 'pentakill',     name: 'Pentakill',           es: 'Acero, negro y rojo heavy metal',         sw: ['#0d0d0e', '#c8c8d0', '#e3202e', '#ff5a1a'] },
  { id: 'ionia',         name: 'Jonia',               es: 'Flor de cerezo y magia espiritual',       sw: ['#160c1a', '#ecb9cb', '#ff7fb7', '#b26dff'] },
  { id: 'noxus',         name: 'Noxus',               es: 'Bronce, carmesí y conquista',             sw: ['#120909', '#c9a27a', '#e5383b', '#ff6a2b'] },
  { id: 'demacia',       name: 'Demacia',             es: 'Plata, azul real y luz',                  sw: ['#0b1322', '#dccb94', '#62b6ff', '#cfe6ff'] },
  { id: 'shurima',       name: 'Shurima',             es: 'Arena dorada y turquesa del Ascenso',     sw: ['#171109', '#e9b65a', '#2fd4c5', '#ffb347'] },
  { id: 'shadow',        name: 'Islas de la Sombra',  es: 'Niebla negra y fantasmas verdes',         sw: ['#06110f', '#a3bdb1', '#3df5b4', '#2fffd0'] },
  { id: 'freljord',      name: 'Freljord',            es: 'Hielo puro y escarcha',                   sw: ['#0a1620', '#c3e4f5', '#80e1ff', '#e0f6ff'] },
];

export function currentTheme() {
  try { return localStorage.getItem(KEY) || 'hextech'; } catch { return 'hextech'; }
}

export function applyTheme(id) {
  const th = THEMES.find(x => x.id === id) || THEMES[0];
  document.documentElement.dataset.theme = th.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', th.sw[0]);
  try { localStorage.setItem(KEY, th.id); } catch {}
  return th;
}
