// Contador de puntos de Riftbound para 1 contra 1.
// Reglas aplicadas (Core Rules): se gana con 8 puntos (11 en 2v2) y más puntos que el rival.
// El último punto no puede conseguirse conquistando salvo que ese turno hayas puntuado
// en todos los campos de batalla; si no, robas una carta en su lugar. Mantener sí puntúa.
import { h, icon, sheet, toast, confirmDialog, cardImg, domainPips, debounce } from './ui.js';
import { kv } from './db.js';
import { t, locale } from './i18n.js';
import { initClock, clock, remaining, roundElapsed, toggleClock, setDuration, resetClock, checkTimeUp, fmt } from './clock.js';
import { flipCoin } from './coin.js';
import { state, DOMAINS, domainName, typeOf, isVariant, baseName, normalize, domainsOf, imageOf, imgUrl } from './data.js';

const DEFAULT = () => ({
  vs: 8,
  split: true,
  turn: 1,
  active: 0,
  first: 0,       // quién empezó: el turno sube cuando le vuelve a tocar a este jugador
  players: [
    { name: t('Jugador {n}', { n: 1 }), score: 0, color: 'Mind', deckId: null, legendId: null },
    { name: t('Jugador {n}', { n: 2 }), score: 0, color: 'Fury', deckId: null, legendId: null },
  ],
  battlefields: [
    { cardId: null, name: '', controller: null },
    { cardId: null, name: '', controller: null },
  ],
  gameNo: 1,      // partida dentro de la ronda (1, 2, 3…)
  turnStartR: 0,  // momento del reloj de ronda en que empezó el turno (el turno sólo cuenta con el reloj en marcha)
  turnLog: [],    // duración de cada turno: { turn, p, ms }
  events: [],     // historial de puntos: { turn, p, kind: hold|conquer|draw|manual, delta, score, bf }
  started: Date.now(),
  scored: [],     // índices de campos en los que ha puntuado el jugador activo este turno
  history: [],
  log: [],
  winner: null,
});

let game = null;
let root = null;
let bumped = null;

export async function initCounter() {
  game = await kv.get('game', null) || DEFAULT();
  game.turnLog = game.turnLog || []; game.turnStartR = game.turnStartR ?? 0; delete game.turnStart; game.gameNo = game.gameNo || 1;
  await initClock();
}

function save() { kv.set('game', game); }

function snapshot() {
  const { history, log, ...rest } = game;
  game.history.push(JSON.stringify(rest));
  if (game.history.length > 60) game.history.shift();
}

function addLog(text) {
  game.log.unshift({ t: Date.now(), turn: game.turn, text });
  game.log = game.log.slice(0, 80);
}

function undo() {
  const prev = game.history.pop();
  if (!prev) return toast(t('Nada que deshacer'));
  Object.assign(game, JSON.parse(prev));
  addLog(t('↶ Deshecho'));
  save(); render();
}

function checkWinner() {
  const [a, b] = game.players;
  let w = null;
  if (a.score >= game.vs && a.score > b.score) w = 0;
  if (b.score >= game.vs && b.score > a.score) w = 1;
  if (w !== null && game.winner === null) {
    game.winner = w;
    setTimeout(() => showVictory(w), 350);
  }
  if (w === null) game.winner = null;
}

function addEvent(p, kind, delta, bf = '') {
  game.events = game.events || [];
  game.events.push({ turn: game.turn, a: game.active ?? 0, p, kind, delta, score: game.players[p].score, bf, t: Date.now() });
}

function changeScore(p, delta, reason) {
  snapshot();
  const pl = game.players[p];
  const before = pl.score;
  pl.score = Math.max(0, pl.score + delta);
  if (pl.score === before) { game.history.pop(); return; }
  bumped = p;
  addEvent(p, 'manual', pl.score - before);
  addLog(`${pl.name}: ${before} → ${pl.score}${reason ? ' · ' + reason : ''}`);
  checkWinner();
  save(); render();
}

// Puntuar: kind = 'conquer' (conquista) o 'hold' (mantener). Cada pulsación suma 1 punto.
async function score(p, kind) {
  const pl = game.players[p];
  // Regla del último punto: por conquista sólo vale si ese turno has puntuado en todos los campos
  if (kind === 'conquer' && pl.score === game.vs - 1) {
    const ok = await confirmDialog(t('Último punto'), t('Para ganar conquistando tienes que haber puntuado en todos los campos de batalla este turno. ¿Es así?'), [
      { label: t('No · robo carta'), value: 'draw', kind: 'ghost' }, { label: t('Sí · +1 punto'), value: 'yes', kind: 'conquer' }]);
    if (!ok) return;
    if (ok === 'draw') {
      snapshot();
      addEvent(p, 'draw', 0);
      addLog(t('{name}: conquista en el último punto · roba carta', { name: pl.name }));
      save(); render(); toast(t('Roba 1 carta en lugar del punto'), 'warn');
      return;
    }
  }
  snapshot();
  pl.score += 1;
  bumped = p;
  addEvent(p, kind, 1);
  addLog(t(kind === 'hold' ? '{name} mantiene → {score}' : '{name} conquista → {score}', { name: pl.name, score: pl.score }));
  checkWinner();
  save(); render();
}

// Cambiar turno: sólo con el botón central (sumar puntos no cambia el turno)
function turnElapsed() {
  return Math.max(0, roundElapsed() - (game.turnStartR || 0));
}

function nextTurn() {
  snapshot();
  const now = Date.now();
  const prev = game.active ?? 0;
  const ms = turnElapsed();
  game.turnLog.push({ turn: game.turn, p: prev, ms });
  addLog(t('Turno {turn} de {name}: {time}', { turn: game.turn, name: game.players[prev].name, time: fmt(ms) }));
  const next = 1 - prev;
  // Turno 1 jugador 1 → turno 1 jugador 2 → turno 2 jugador 1…
  if (next === (game.first ?? 0)) game.turn++;
  game.active = next;
  game.turnStartR = roundElapsed();
  addLog(t('Turno {turn} · {name}', { turn: game.turn, name: game.players[next].name }));
  save(); render();
}

async function resetAll() {
  const ok = await confirmDialog(t('Reiniciar todo'), t('Se borran puntos, leyendas, mazos asignados, turnos y el reloj de ronda. Se mantienen los nombres. La partida actual se guarda en el historial.'), [
    { label: t('Cancelar'), value: false, kind: 'ghost' }, { label: t('Reiniciar todo'), value: true, kind: 'danger' }]);
  if (!ok) return;
  const old = game;
  archiveGame(old);
  game = DEFAULT();
  game.split = old.split; game.vs = old.vs;
  game.players.forEach((p, i) => { p.name = old.players[i].name; });
  resetClock();
  save(); render();
  toast(t('Marcador reiniciado'));
  chooseStarter();
}

function bfName(bf) {
  return bf.name || t('campo');
}

function newGame(keepSetup = true) {
  const old = game;
  archiveGame(old);
  game = DEFAULT();
  game.events = [];
  if (keepSetup && old) {
    game.gameNo = (old.gameNo || 1) + 1;
    game.turnStartR = roundElapsed();
    game.vs = old.vs; game.split = old.split;
    game.players.forEach((p, i) => { p.name = old.players[i].name; p.color = old.players[i].color; p.deckId = old.players[i].deckId; p.legendId = old.players[i].legendId || null; });
    game.battlefields = old.battlefields.map(b => ({ ...b, controller: null }));
  }
  save(); render();
  if (keepSetup) toast(t('Partida {n} · el reloj de ronda sigue', { n: game.gameNo }));
}

// ---------- victoria ----------
function showVictory(p) {
  const pl = game.players[p];
  const col = DOMAINS[pl.color].color;
  const ov = h('div', { class: 'victory', style: { '--pc': col } },
    h('div', { class: 'victory-rays' }),
    h('div', { class: 'victory-box' },
      h('div', { class: 'victory-kicker' }, t('La Grieta ha hablado')),
      h('h1', {}, t('Victoria')),
      h('div', { class: 'victory-name' }, pl.name),
      legendOf(p) ? h('div', { class: 'victory-legend' }, baseName(legendOf(p))) : null,
      h('div', { class: 'victory-score' }, `${game.players[0].score} — ${game.players[1].score}`),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn ghost', onclick: () => ov.remove() }, t('Seguir')),
        h('button', { class: 'btn steel', onclick: () => { ov.remove(); showLog(); } }, t('Historial')),
        h('button', { class: 'btn gold', onclick: () => { ov.remove(); newGame(true); } }, t('Siguiente partida')))));
  if (game.split && p === 1) ov.classList.add('flip');
  document.body.append(ov);
}

// ---------- leyenda de cada jugador ----------
function legendOf(i) {
  const id = game.players[i].legendId;
  return id ? state.byId.get(id) : null;
}

function setLegend(i, card) {
  const p = game.players[i];
  p.legendId = card ? card.id : null;
  // El color del jugador pasa a ser el primer dominio de su Leyenda
  const d = card ? domainsOf(card)[0] : null;
  if (d) p.color = d;
  addLog(t('{name} juega con {legend}', { name: p.name, legend: card ? baseName(card) : t('ninguna leyenda') }));
  save(); render();
}

export function pickLegend(i) {
  const p = game.players[i];
  const legends = state.cards.filter(c => typeOf(c) === 'Legend' && !isVariant(c));
  const input = h('input', { class: 'input', type: 'search', placeholder: t('Buscar leyenda o campeón…') });
  const grid = h('div', { class: 'grid legend-grid' });
  let s;
  const draw = () => {
    const q = normalize(input.value);
    grid.replaceChildren(...legends.filter(c => !q || c._n.includes(q)).map(c =>
      h('button', { class: 'tile legend-opt' + (c.id === p.legendId ? ' has' : ''), onclick: () => { setLegend(i, c); s.close(); } },
        cardImg(c), h('span', { class: 'lo-name' }, baseName(c)), domainPips(c, 10))));
  };
  input.addEventListener('input', draw);
  const body = legends.length
    ? h('div', {}, input,
        h('div', { class: 'btn-row wrap legend-quick' },
          p.legendId ? h('button', { class: 'btn small ghost', onclick: () => { setLegend(i, null); s.close(); } }, t('Quitar leyenda')) : null),
        grid)
    : h('p', { class: 'muted' }, t('Descarga primero la base de cartas en la pestaña Colección para poder elegir Leyenda.'));
  s = sheet(t('Leyenda de {name}', { name: p.name }), body, { full: true });
  if (legends.length) draw();
}

// ---------- selector de campo de batalla ----------
function battlefieldCards() {
  return state.cards.filter(c => typeOf(c) === 'Battlefield' && !isVariant(c));
}

function deckBattlefields(p) {
  const deck = state.decks.find(d => d.id === game.players[p].deckId);
  return deck ? (deck.battlefields || []).map(id => state.byId.get(id)).filter(Boolean) : [];
}

function setBattlefield(i, card, name) {
  snapshot();
  game.battlefields[i] = { cardId: card ? card.id : null, name: card ? baseName(card) : (name || ''), controller: null };
  save(); render();
}

function pickBattlefield(i) {
  const all = battlefieldCards();
  const list = h('div', { class: 'bf-list' });
  const input = h('input', { class: 'input', placeholder: t('Buscar campo de batalla…'), type: 'search' });
  let s;
  const draw = () => {
    const q = normalize(input.value);
    list.replaceChildren(...all.filter(c => !q || c._n.includes(q)).slice(0, 80).map(c =>
      h('button', { class: 'bf-option', onclick: () => { setBattlefield(i, c); s.close(); } },
        cardImg(c, 'bf-thumb'), h('span', {}, baseName(c)))));
    if (!all.length) {
      list.append(h('p', { class: 'muted' }, t('Descarga la base de cartas en Colección para elegir campos con imagen. Mientras, puedes escribir el nombre:')),
        h('button', { class: 'btn', onclick: () => { if (input.value.trim()) { setBattlefield(i, null, input.value.trim()); s.close(); } } }, t('Usar el nombre escrito')));
    }
  };
  input.addEventListener('input', debounce(draw));
  const quick = h('div', { class: 'btn-row wrap' },
    [0, 1].map(p => {
      const bfs = deckBattlefields(p);
      return bfs.length ? h('button', { class: 'btn small arcane', onclick: () => {
        setBattlefield(i, bfs[Math.floor(Math.random() * bfs.length)]); s.close(); toast(t('Campo elegido al azar del mazo de {name}', { name: game.players[p].name }));
      } }, icon('dice', 16), ' ', t('Azar: mazo {name}', { name: game.players[p].name })) : null;
    }),
    all.length ? h('button', { class: 'btn small arcane', onclick: () => { setBattlefield(i, all[Math.floor(Math.random() * all.length)]); s.close(); } }, icon('dice', 16), ' ', t('Azar: todos')) : null,
    h('button', { class: 'btn small ghost', onclick: () => { setBattlefield(i, null, ''); s.close(); } }, t('Vaciar')));
  s = sheet(t('Campo de batalla {n}', { n: i + 1 }), h('div', {}, quick, input, list), { full: true });
  draw();
}

// Sorteo estilo "Duelo": un campo al azar de los 3 de cada jugador
function drawDuelBattlefields() {
  const a = deckBattlefields(0), b = deckBattlefields(1);
  if (!a.length || !b.length) return toast(t('Asigna un mazo con campos de batalla a cada jugador'), 'warn');
  snapshot();
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const ca = pick(a), cb = pick(b);
  game.battlefields = [
    { cardId: ca.id, name: baseName(ca), controller: null },
    { cardId: cb.id, name: baseName(cb), controller: null },
  ];
  save(); render();
  toast(t('Campos sorteados de cada mazo'));
}

// Acciones sobre un campo (tocar)
function battlefieldActions(i) {
  const bf = game.battlefields[i];
  let s;
  const body = h('div', { class: 'bf-actions' },
    bf.cardId && state.byId.get(bf.cardId) ? cardImg(state.byId.get(bf.cardId), 'bf-big') : null,
    h('div', { class: 'btn-col' },
      game.players.map((p, pi) => h('button', {
        class: 'btn player-pick' + (bf.controller === pi ? ' on' : ''), style: { '--pc': DOMAINS[p.color].color },
        onclick: () => { snapshot(); bf.controller = pi; addLog(t('{name} controla {bf}', { name: p.name, bf: bfName(bf) })); save(); render(); s.close(); },
      }, icon('flag', 18), ' ', t('Lo controla {name}', { name: p.name }))),
      h('button', { class: 'btn ghost', onclick: () => { snapshot(); bf.controller = null; save(); render(); s.close(); } }, icon('close', 16), ' ', t('Dejar sin control')),
      h('button', { class: 'btn steel', onclick: () => { s.close(); pickBattlefield(i); } }, icon('sync', 16), ' ', t('Cambiar campo'))));
  s = sheet(bf.name || t('Campo {n}', { n: i + 1 }), body);
}

// ---------- ajustes ----------
function openSettings() {
  let s;
  const playerBlock = (p, i) => h('div', { class: 'set-player' },
    h('label', { class: 'lbl' }, t('Jugador {n}', { n: i + 1 })),
    h('input', { class: 'input', value: p.name, maxlength: 16, oninput: e => { p.name = e.target.value || t('Jugador {n}', { n: i + 1 }); save(); render(); } }),
    h('div', { class: 'color-row' }, Object.entries(DOMAINS).map(([k, d]) =>
      h('button', { class: 'color-chip' + (p.color === k ? ' on' : ''), style: { background: d.color }, title: domainName(k),
        onclick: e => { p.color = k; save(); render(); e.currentTarget.parentNode.querySelectorAll('.color-chip').forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }))),
    h('button', { class: 'btn steel legend-btn', onclick: () => { s.close(); pickLegend(i); } },
      icon('crown', 18), ' ', legendOf(i) ? baseName(legendOf(i)) : t('Elegir leyenda')),
    h('select', { class: 'input', onchange: e => {
      p.deckId = e.target.value || null;
      const deck = state.decks.find(d => d.id === p.deckId);
      if (deck?.legendId && state.byId.get(deck.legendId)) { setLegend(i, state.byId.get(deck.legendId)); toast(t('Leyenda tomada del mazo')); }
      save();
    } },
      h('option', { value: '' }, t('— Sin mazo asignado —')),
      state.decks.map(d => h('option', { value: d.id, selected: d.id === p.deckId }, d.name))));

  const body = h('div', { class: 'settings' },
    game.players.map(playerBlock),
    h('label', { class: 'lbl' }, t('Puntos para ganar')),
    h('div', { class: 'seg' }, [8, 11].map(v => h('button', { class: game.vs === v ? 'on' : '', onclick: e => {
      game.vs = v; save(); render(); e.currentTarget.parentNode.querySelectorAll('button').forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on');
    } }, v === 8 ? t('8 · 1 contra 1') : t('11 · 2 contra 2')))),
    h('div', { class: 'btn-col' },
      h('button', { class: 'btn rift', onclick: () => { s.close(); game.split = !game.split; save(); render(); toast(game.split ? t('Pantalla dividida: cara a cara') : t('Vista normal')); } },
        icon('split', 18), ' ', game.split ? t('Quitar pantalla dividida') : t('Pantalla dividida')),
      h('button', { class: 'btn arcane', onclick: () => { s.close(); chooseStarter(); } }, icon('crown', 18), ' ', t('¿Quién empieza?')),
      h('button', { class: 'btn rift', onclick: () => { s.close(); openClock(); } }, icon('turn', 18), ' ', t('Reloj de ronda')),
      h('button', { class: 'btn steel', onclick: () => { s.close(); showLog(); } }, icon('grimoire', 18), ' ', t('Historial de la partida')),
      h('button', { class: 'btn warn', onclick: () => { s.close(); openResetMenu(); } }, icon('reset', 18), ' ', t('Siguiente partida / Reiniciar'))));
  s = sheet(t('Ajustes de partida'), body, { full: true });
}

// ---------- quién empieza, moneda, reinicios y reloj ----------
const notStarted = () => game.turn === 1 && !(game.events || []).length && !(game.turnLog || []).length;

function setStarter(r, how) {
  snapshot();
  game.active = r;
  if (notStarted()) { game.first = r; game.turnStartR = roundElapsed(); }
  addLog(how === 'coin' ? t('Moneda: empieza {name}', { name: game.players[r].name }) : t('Empieza {name}', { name: game.players[r].name }));
  save(); render();
}

// Hoja para elegir quién empieza la partida: a mano o con la moneda
function chooseStarter() {
  let s;
  s = sheet(t('¿Quién empieza la partida?'), h('div', { class: 'starter' },
    h('p', { class: 'muted' }, t('Partida {n}. Elige el jugador que juega el primer turno.', { n: game.gameNo || 1 })),
    h('div', { class: 'starter-row' }, game.players.map((p, i) => h('button', {
      class: 'starter-btn' + ((game.first ?? 0) === i ? ' on' : ''), style: { '--pc': DOMAINS[p.color].color },
      onclick: () => { s.close(); setStarter(i, 'pick'); toast(t('Empieza {name}', { name: p.name })); },
    }, h('span', { class: 'sb-initial' }, (p.name || '?').charAt(0).toUpperCase()), h('b', {}, p.name),
      legendOf(i) ? h('small', {}, baseName(legendOf(i))) : null))),
    h('button', { class: 'btn arcane starter-coin', onclick: () => { s.close(); coinToss(); } }, icon('crown', 18), ' ', t('Tirar moneda'))));
}

async function coinToss() {
  const r = await flipCoin(game.players);
  if (r === null) return;
  setStarter(r, 'coin');
}

function openResetMenu() {
  let s;
  const opt = (cls, ic, title, desc, fn) => h('button', { class: 'reset-opt ' + cls, onclick: () => { s.close(); fn(); } },
    h('span', { class: 'ro-ico' }, icon(ic, 22)),
    h('span', { class: 'ro-txt' }, h('b', {}, title), h('small', {}, desc)));
  s = sheet(t('Reiniciar'), h('div', { class: 'reset-menu' },
    opt('next', 'reset', t('Siguiente partida → Partida {n}', { n: (game.gameNo || 1) + 1 }),
      t('Puntos y turnos a 0. Se mantienen nombres y leyendas. El reloj de ronda NO se reinicia.'),
      () => { newGame(true); chooseStarter(); }),
    opt('all', 'trash', t('Reiniciar todo'), t('Todo a cero: puntos, leyendas, partidas de la ronda y reloj.'), resetAll),
    opt('flip', 'crown', t('¿Quién empieza?'), t('Elige el jugador o tira la moneda.'), chooseStarter)));
}

function openClock() {
  let s;
  const c = clock();
  const big = h('div', { class: 'clock-big' }, fmt(remaining()));
  const playBtn = h('button', { class: 'btn ' + (c.running ? 'warn' : 'rift'), onclick: () => { toggleClock(); s.close(); render(); } },
    icon(c.running ? 'minus' : 'turn', 18), ' ', c.running ? t('Pausar') : t('Iniciar'));
  const custom = h('input', { class: 'input mini', type: 'number', min: 1, max: 300, placeholder: t('Minutos'), inputmode: 'numeric' });
  const presets = [25, 30, 40, 50, 55, 60, 75];
  const body = h('div', { class: 'clock-sheet' },
    big,
    h('p', { class: 'muted center small' }, t('Duración de ronda: {min} min', { min: Math.round(c.duration / 60000) })),
    h('div', { class: 'btn-row' }, playBtn,
      h('button', { class: 'btn warn', onclick: () => { resetClock(); game.turnStartR = 0; save(); s.close(); render(); toast(t('Reloj reiniciado')); } }, icon('reset', 18), ' ', t('Reiniciar reloj'))),
    h('label', { class: 'lbl' }, t('Duración de la ronda')),
    h('div', { class: 'preset-row' }, presets.map(m => h('button', { class: 'preset' + (c.duration === m * 60000 ? ' on' : ''),
      onclick: () => { setDuration(m); game.turnStartR = 0; save(); s.close(); render(); toast(t('Ronda de {min} minutos', { min: m })); } }, m + "'"))),
    h('div', { class: 'add-deck' }, custom,
      h('button', { class: 'btn small gold', onclick: () => { const m = parseInt(custom.value, 10); if (m > 0) { setDuration(m); game.turnStartR = 0; save(); s.close(); render(); toast(t('Ronda de {min} minutos', { min: m })); } } }, t('Usar'))),
    h('p', { class: 'muted small' }, t('El reloj sigue corriendo entre partidas de la misma ronda y aunque cierres la app. Sólo se reinicia con «Reiniciar reloj» o «Reiniciar todo».')));
  s = sheet(t('Reloj de ronda'), body);
  const id = setInterval(() => { if (!big.isConnected) return clearInterval(id); big.textContent = fmt(remaining()); }, 500);
}

// Actualiza los relojes de la pantalla cada segundo sin repintar todo
let ticker = null;
function tick() {
  const r = remaining();
  const el = root?.querySelector('.clock-time');
  if (el) { el.textContent = fmt(r); el.parentElement.classList.toggle('low', r < 5 * 60000 && r > 0); el.parentElement.classList.toggle('over', r <= 0); }
  const te = root?.querySelector('.turn-time');
  if (te) { te.textContent = fmt(turnElapsed()); te.parentElement.classList.toggle('paused', !clock().running); }
  if (checkTimeUp()) { navigator.vibrate?.([300, 150, 300, 150, 600]); toast(t('¡Tiempo de ronda agotado!'), 'warn'); }
}

function clockStrip() {
  const c = clock();
  return h('div', { class: 'clock-strip' },
    h('button', { class: 'cs-round' + (c.running ? ' running' : ''), onclick: openClock },
      h('span', { class: 'cs-lbl' }, t('Ronda')),
      h('span', { class: 'clock-time' }, fmt(remaining()))),
    h('button', { class: 'cs-play' + (c.running ? ' on' : ''), 'aria-label': c.running ? t('Pausar') : t('Iniciar'),
      onclick: () => { toggleClock(); render(); } }, c.running ? h('span', { class: 'pause-ico' }) : h('span', { class: 'play-ico' })),
    h('span', { class: 'cs-game' }, t('Partida {n}', { n: game.gameNo || 1 })),
    h('div', { class: 'cs-turn' },
      h('span', { class: 'cs-lbl' }, t('Turno')),
      h('span', { class: 'turn-time' }, fmt(turnElapsed()))));
}

// ---------- historial de puntos ----------
const KIND = {
  hold: { icon: 'shield', label: 'Hold' },
  conquer: { icon: 'flag', label: 'Conquista' },
  draw: { icon: 'grimoire', label: 'Conquista · roba carta' },
  manual: { icon: 'gear', label: 'Ajuste manual' },
};

function archiveGame(g) {
  if (!g || !(g.events || []).length) return;
  const players = g.players.map(p => ({ name: p.name, color: p.color, score: p.score, legendId: p.legendId || null }));
  const turnLog = [...(g.turnLog || []), { turn: g.turn, p: g.active ?? 0, ms: g === game ? turnElapsed() : 0 }];
  const entry = {
    id: Date.now().toString(36), date: g.started || Date.now(), ended: Date.now(), vs: g.vs, turns: g.turn,
    winner: g.winner, players, events: g.events, turnLog, gameNo: g.gameNo || 1,
  };
  kv.get('pastGames', []).then(list => { list.unshift(entry); kv.set('pastGames', list.slice(0, 40)); });
}

function summary(g) {
  return g.players.map((p, i) => {
    const ev = (g.events || []).filter(e => e.p === i);
    const sum = k => ev.filter(e => e.kind === k).reduce((a, e) => a + e.delta, 0);
    return { hold: sum('hold'), conquer: sum('conquer'), manual: sum('manual'), draws: ev.filter(e => e.kind === 'draw').length };
  });
}

function timeline(g) {
  const sums = summary(g);
  const head = h('div', { class: 'hist-sum' }, g.players.map((p, i) => {
    const legend = p.legendId ? state.byId.get(p.legendId) : null;
    return h('div', { class: 'hs-player' + (g.winner === i ? ' won' : ''), style: { '--pc': DOMAINS[p.color]?.color || '#888' } },
      h('div', { class: 'hs-top' }, h('span', { class: 'hs-name' }, p.name), h('b', { class: 'hs-score' }, p.score)),
      legend ? h('div', { class: 'hs-legend' }, baseName(legend)) : null,
      h('div', { class: 'hs-break' },
        h('span', {}, icon('shield', 14), ` ${sums[i].hold}`),
        h('span', {}, icon('flag', 14), ` ${sums[i].conquer}`),
        sums[i].manual ? h('span', {}, icon('gear', 14), ` ${sums[i].manual > 0 ? '+' : ''}${sums[i].manual}`) : null,
        sums[i].draws ? h('span', {}, icon('grimoire', 14), ` ${sums[i].draws}`) : null));
  }));
  const ev = g.events || [];
  // Turnos: los terminados (turnLog), los que tienen puntos y el turno en curso
  // Cada tramo es (turno, jugador): T1·J1, T1·J2, T2·J1…
  const turns = new Map();
  let seq = 0;
  const get = (n, p) => { const k = n + '-' + p; if (!turns.has(k)) turns.set(k, { turn: n, p, ms: null, live: false, events: [], seq: seq++ }); return turns.get(k); };
  (g.turnLog || []).forEach(x => { get(x.turn, x.p).ms = x.ms; });
  ev.forEach(e => { const tu = get(e.turn, e.a ?? e.p); tu.events.push(e); });
  if (g === game) { const cur = get(g.turn, g.active ?? 0); cur.ms = turnElapsed(); cur.live = true; }
  const first = g.first ?? 0;
  const list = [...turns.values()].sort((a, b) => (b.turn - a.turn) || ((b.p === first ? 0 : 1) - (a.p === first ? 0 : 1)) || (b.seq - a.seq));
  const done = (g.turnLog || []).filter(x => x.ms > 0);
  const total = done.reduce((a, x) => a + x.ms, 0) + (g === game ? turnElapsed() : 0);
  const avg = done.length ? done.reduce((a, x) => a + x.ms, 0) / done.length : 0;
  const stats = h('div', { class: 'hist-stats' },
    h('span', {}, icon('turn', 14), ' ', t('Duración: {time}', { time: fmt(total) })),
    avg ? h('span', {}, t('Media por turno: {time}', { time: fmt(avg) })) : null,
    g.gameNo ? h('span', {}, t('Partida {n}', { n: g.gameNo })) : null);
  if (!list.length) return h('div', {}, head, stats, h('p', { class: 'muted center pad' }, t('Aún no se ha puntuado')));
  return h('div', {}, head, stats,
    h('div', { class: 'legend-key' },
      h('span', {}, icon('shield', 14), ' ', t('Hold')), h('span', {}, icon('flag', 14), ' ', t('Conquista')), h('span', {}, icon('gear', 14), ' ', t('Manual'))),
    h('div', { class: 'tl' }, list.map(tu => {
      const tp = tu.p !== null ? g.players[tu.p] : null;
      return h('div', { class: 'tl-turn' },
        h('div', { class: 'tl-mark' },
          h('span', {}, t('Turno {n}', { n: tu.turn })),
          tp ? h('span', { class: 'tl-mark-who', style: { color: DOMAINS[tp.color]?.color || '' } }, tp.name) : null,
          tu.p !== (g.first ?? 0) ? h('span', { class: 'tl-round-end' }, '· ' + t('fin de ronda {n}', { n: tu.turn })) : null,
          tu.ms !== null ? h('span', { class: 'tl-dur' + (tu.live ? ' live' : '') }, icon('turn', 12), ' ', fmt(tu.ms), tu.live ? ' · ' + t('en curso') : '') : null),
        tu.events.length ? tu.events.map(e => {
          const p = g.players[e.p];
          const k = KIND[e.kind] || KIND.manual;
          return h('div', { class: 'tl-ev kind-' + e.kind, style: { '--pc': DOMAINS[p.color]?.color || '#888' } },
            h('span', { class: 'tl-ico' }, icon(k.icon, 16)),
            h('div', { class: 'tl-txt' },
              h('div', { class: 'tl-who' }, p.name, ' · ', t(k.label)),
              e.bf ? h('div', { class: 'tl-bf' }, e.bf) : null),
            h('div', { class: 'tl-pts' },
              e.delta ? h('b', {}, (e.delta > 0 ? '+' : '') + e.delta) : h('b', { class: 'muted' }, '±0'),
              h('span', {}, '→ ' + e.score)));
        }) : h('div', { class: 'tl-none' }, t('Sin puntos este turno')));
    })));
}

function fmtDate(ts) {
  return new Date(ts).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

async function pastGamesList(container) {
  const list = await kv.get('pastGames', []);
  if (!list.length) return container.replaceChildren(h('p', { class: 'muted center pad' }, t('Todavía no hay partidas guardadas. Se guardan al empezar una nueva partida.')));
  container.replaceChildren(h('div', { class: 'past-list' }, list.map(g =>
    h('button', { class: 'past-game frame', onclick: () => sheet(fmtDate(g.date), timeline(g), { full: true }) },
      h('div', { class: 'pg-date' }, fmtDate(g.date), ' · ', g.gameNo ? t('Partida {n}', { n: g.gameNo }) + ' · ' : '', t('{n} turnos', { n: g.turns })),
      h('div', { class: 'pg-score' }, g.players.map((p, i) => h('span', { class: g.winner === i ? 'won' : '', style: { '--pc': DOMAINS[p.color]?.color || '#888' } },
        i === g.winner ? icon('crown', 14) : null, `${p.name} ${p.score}`)).flatMap((x, i) => (i ? [h('i', {}, '—'), x] : [x])))))));
}

export function showLog(start = 'points') {
  const body = h('div', {});
  const tabs = [['points', t('Puntos')], ['log', t('Registro')], ['past', t('Partidas anteriores')]];
  const seg = h('div', { class: 'seg hist-tabs' });
  const draw = which => {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === which));
    if (which === 'points') body.replaceChildren(timeline(game));
    if (which === 'log') body.replaceChildren(h('ul', { class: 'log' }, game.log.length
      ? game.log.map(l => h('li', {}, h('span', { class: 'log-turn' }, 'T' + l.turn), l.text))
      : [h('li', { class: 'muted' }, t('Aún no hay movimientos'))]));
    if (which === 'past') pastGamesList(body);
  };
  tabs.forEach(([k, l]) => seg.append(h('button', { 'data-k': k, onclick: () => draw(k) }, l)));
  sheet(t('Historial'), h('div', {}, seg, body), { full: true });
  draw(start);
}

// ---------- render ----------
function playerPanel(i) {
  const p = game.players[i];
  const col = DOMAINS[p.color].color;
  const flipped = game.split && i === 1;
  const isActive = game.active === i;
  const track = h('div', { class: 'track' },
    Array.from({ length: game.vs }, (_, k) => h('i', { class: 'slot' + (k < p.score ? ' on' : '') + (k === game.vs - 1 ? ' last' : '') })));
  const scoreEl = h('div', { class: 'score' + (bumped === i ? ' bump' : '') }, p.score);
  const legend = legendOf(i);
  const art = legend && imgUrl(legend, 480);
  return h('section', { class: `player p${i} ${flipped ? 'flipped' : ''} ${isActive ? 'active' : ''}`, style: { '--pc': col } },
    h('div', { class: 'player-bg' }),
    art ? h('div', { class: 'player-legend', style: { backgroundImage: `url("${art}")` } }) : null,
    h('div', { class: 'player-head' },
      h('span', { class: 'pname' }, p.name),
      isActive ? h('span', { class: 'turn-tag' }, t('Su turno')) : null),
    h('button', { class: 'legend-chip' + (legend ? '' : ' no-legend'), onclick: () => pickLegend(i) },
      legend ? [domainPips(legend, 9), h('span', {}, baseName(legend))] : [icon('crown', 14), h('span', {}, t('Elegir leyenda'))]),
    h('div', { class: 'score-row' },
      h('button', { class: 'fix-btn', 'aria-label': t('Restar punto'), onclick: () => changeScore(i, -1, t('manual')) }, icon('minus', 18), h('span', {}, '1')),
      h('div', { class: 'score-wrap' }, scoreEl, h('div', { class: 'of' }, t('de {n}', { n: game.vs }))),
      h('span', { class: 'fix-spacer' })),
    track,
    h('div', { class: 'score-btns' },
      h('button', { class: 'score-btn conquer', onclick: () => score(i, 'conquer') },
        h('span', { class: 'sb-ico' }, icon('flag', 22)), h('span', { class: 'sb-txt' }, h('b', {}, t('Conquista')), h('small', {}, '+1'))),
      h('button', { class: 'score-btn hold', onclick: () => score(i, 'hold') },
        h('span', { class: 'sb-ico' }, icon('shield', 22)), h('span', { class: 'sb-txt' }, h('b', {}, t('Hold')), h('small', {}, '+1')))));
}

function bfSlot(i) {
  const bf = game.battlefields[i];
  const card = bf.cardId ? state.byId.get(bf.cardId) : null;
  const ctrl = bf.controller;
  const col = ctrl !== null ? DOMAINS[game.players[ctrl].color].color : null;
  return h('button', {
    class: `bf ${ctrl !== null ? 'held' : ''} ${ctrl === 1 ? 'to-top' : ctrl === 0 ? 'to-bottom' : ''}`,
    style: col ? { '--cc': col } : {},
    onclick: () => (bf.name || card ? battlefieldActions(i) : pickBattlefield(i)),
  },
    card ? cardImg(card, 'bf-card') : h('div', { class: 'bf-empty' }, bf.name ? h('span', { class: 'bf-text' }, bf.name) : [icon('plus', 20), h('span', {}, t('Elegir campo'))]),
    ctrl !== null ? h('span', { class: 'bf-owner' }, game.players[ctrl].name) : null);
}

function turnButton() {
  const act = game.active ?? 0;
  const pl = game.players[act];
  const flip = game.split && act === 1;
  return h('button', { class: 'turn-btn' + (flip ? ' up' : ''), style: { '--pc': DOMAINS[pl.color].color }, onclick: nextTurn, 'aria-label': t('Cambiar turno') },
    h('span', { class: 'tb-arrow' }, icon('turn', 18)),
    h('span', { class: 'tb-main' },
      h('span', { class: 'tb-num' }, t('Turno {n}', { n: game.turn })),
      h('span', { class: 'tb-who' }, pl.name)),
    h('span', { class: 'tb-act' }, t('Cambiar turno')));
}

function tool(ic, label, kind, onclick) {
  return h('button', { class: 'tool ' + kind, 'aria-label': label, onclick }, h('span', { class: 'tool-ico' }, icon(ic, 18)), h('span', { class: 'tool-lbl' }, label));
}

export function render(container) {
  if (container) root = container;
  if (!root || !game) return;
  document.body.classList.toggle('immersive', !!game.split && root.isConnected);
  const view = h('div', { class: 'counter' + (game.split ? ' split' : '') },
    playerPanel(1),
    h('div', { class: 'midband' },
      clockStrip(),
      h('div', { class: 'mid-grid' },
        h('div', { class: 'tool-group' },
          tool('undo', t('Deshacer'), 'neutral', undo),
          tool('reset', t('Reiniciar'), 'danger', openResetMenu)),
        turnButton(),
        h('div', { class: 'tool-group' },
          tool('grimoire', t('Historial'), 'arcane', () => showLog()),
          tool('gear', t('Ajustes'), 'neutral', openSettings)))),
    playerPanel(0));
  root.replaceChildren(view);
  bumped = null;
  clearInterval(ticker);
  ticker = setInterval(() => { if (!root.isConnected) return clearInterval(ticker); tick(); }, 1000);
}

export function leaveCounter() {
  document.body.classList.remove('immersive');
}
