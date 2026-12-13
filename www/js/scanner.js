// Escáner de cartas: cámara trasera + OCR (Tesseract, sin conexión) + emparejado con la base de cartas.
// 1) Busca el código de colección impreso (p. ej. "OGN · 012/298").
// 2) Si no lo encuentra, compara el texto leído con los nombres de todas las cartas.
import { h, icon, toast, cardImg, sheet, emptyState } from './ui.js';
import { state, addToCollection, normalize, setCode, isVariant, search, owned } from './data.js';
import { openCard } from './collection.js';
import { debounce } from './ui.js';
import { t } from './i18n.js';

let root, video, stream, worker, workerReady, busy = false, autoTimer = null;
let foil = false, auto = false;
const session = []; // { card, foil }
let nameIndex = null;

const base = p => new URL(p, location.href).href;

async function getWorker() {
  if (workerReady) return workerReady;
  workerReady = (async () => {
    // tesseract.min.js se carga como script global
    if (!window.Tesseract) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'vendor/tesseract/tesseract.min.js'; s.onload = res; s.onerror = rej;
        document.head.append(s);
      });
    }
    worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: base('vendor/tesseract/worker.min.js'),
      corePath: base('vendor/tesseract/core/'),
      langPath: base('vendor/tesseract/lang/'),
      gzip: true,
    });
    return worker;
  })();
  workerReady.catch(() => { workerReady = null; });
  return workerReady;
}

// ---------- emparejado ----------
function bigrams(s) {
  const tx = ' ' + s + ' ', out = new Map();
  for (let i = 0; i < tx.length - 1; i++) { const g = tx.slice(i, i + 2); out.set(g, (out.get(g) || 0) + 1); }
  return out;
}
function dice(a, b) {
  let inter = 0, na = 0, nb = 0;
  a.forEach(v => { na += v; }); b.forEach(v => { nb += v; });
  a.forEach((v, k) => { if (b.has(k)) inter += Math.min(v, b.get(k)); });
  return na + nb ? (2 * inter) / (na + nb) : 0;
}
function lev1(a, b) { // ¿distancia de edición <= 1?
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
}

function buildIndex() {
  const seen = new Map();
  for (const c of state.cards) {
    if (isVariant(c)) continue;
    if (!seen.has(c._base)) {
      const n = normalize(c._base);
      seen.set(c._base, { card: c, n, bg: bigrams(n), tokens: n.split(' ').filter(t => t.length >= 3) });
    }
  }
  nameIndex = [...seen.values()];
}

// Confusiones típicas del OCR entre letras y números
const toLetters = x => x.replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/6/g, 'G').replace(/2/g, 'Z');
const toDigits = x => x.replace(/[OQD]/g, '0').replace(/[IlL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');
let setTotals = null;
function totals() {
  if (setTotals) return setTotals;
  setTotals = new Map();
  for (const c of state.cards) {
    if (c.metadata?.overnumbered) continue;
    const k = setCode(c);
    setTotals.set(k, Math.max(setTotals.get(k) || 0, c.collector_number || 0));
  }
  return setTotals;
}

export function matchText(text, nameText = '') {
  if (!nameIndex) buildIndex();
  const candidates = new Map(); // id -> {card, score, how}
  const put = (card, score, how) => {
    const cur = candidates.get(card.id);
    if (!cur || cur.score < score) candidates.set(card.id, { card, score, how });
  };
  const bySetNum = (set, num, score) => state.cards
    .filter(c => setCode(c) === set && c.collector_number === num)
    .forEach(c => put(c, isVariant(c) ? score - 0.03 : score, 'código'));

  // 1) Código de colección: "SFD • 059/221", "OGN-012", con errores típicos de OCR
  const up = text.toUpperCase();
  const setIds = new Set(state.sets.map(s => s.id));
  // con barra (059/221, la barra a veces sale como W/V/Y) o sin ella (059221 = número + total)
  const re = /([A-Z0-9]{3})\W{0,4}(?:([0-9OQDILSBZG|!]{1,3})\s*[\/\\|WVY]\s*([0-9OQDILSBZG]{3})|([0-9OQD]{3})([0-9OQD]{3}))(?![0-9])/g;
  let m;
  while ((m = re.exec(up))) {
    const set = toLetters(m[1]);
    const num = +toDigits(m[2] ?? m[4]);
    const tot = +toDigits(m[3] ?? m[5]);
    if (setIds.has(set) && num) bySetNum(set, num, 1);
    else if (num) {
      // La expansión no se leyó bien: la deducimos por el total impreso (/221, /298…)
      for (const [k, total] of totals()) if (Math.abs(total - tot) <= 2 && num <= tot + 30) bySetNum(k, num, 0.9);
    }
  }
  // Sólo "059/221" sin expansión legible
  const re3 = /(?:^|\s)([0-9OQDIL]{2,3})\s*[\/\\|]\s*([0-9OQDIL]{3})(?!\d)/g;
  while ((m = re3.exec(up))) {
    const num = +toDigits(m[1]), tot = +toDigits(m[2]);
    if (num) for (const [k, total] of totals()) if (Math.abs(total - tot) <= 2) bySetNum(k, num, 0.85);
  }
  const re2 = /\b([A-Z]{3})-(\d{3})\b/g;
  while ((m = re2.exec(up))) if (setIds.has(m[1])) bySetNum(m[1], +m[2], 0.99);

  // 2) Nombre: la franja del nombre pesa más que el resto de la carta
  const scoreLines = (src, weight) => {
    const lines = src.split('\n').map(normalize).filter(l => l.length >= 3);
    if (!lines.length) return;
    const lineBg = lines.map(bigrams);
    const words = new Set(normalize(src).split(' ').filter(w => w.length >= 3));
    const wordArr = [...words];
    for (const e of nameIndex) {
      let best = 0;
      for (const bg of lineBg) { const d = dice(e.bg, bg); if (d > best) best = d; }
      let cover = 0;
      if (e.tokens.length) {
        const hit = e.tokens.filter(tk => words.has(tk) || wordArr.some(w => lev1(w, tk))).length;
        cover = (hit / e.tokens.length) * (e.tokens.length === 1 ? 0.8 : 0.92);
      }
      const score = Math.max(best, cover) * weight;
      if (score >= 0.42) put(e.card, score, 'nombre');
    }
  };
  if (nameText) scoreLines(nameText, 1);
  scoreLines(text, 0.92);
  // Si el código y el nombre no coinciden, manda el nombre (un dígito mal leído da otra carta)
  if (nameText) {
    const nb = bigrams(normalize(nameText));
    const strongName = [...candidates.values()].some(c => c.how === 'nombre' && c.score >= 0.85);
    for (const c of candidates.values()) {
      if (c.how !== 'código') continue;
      const agree = dice(bigrams(normalize(c.card._base)), nb) >= 0.45 || normalize(nameText).includes(normalize(c.card._base).split(' ')[0]);
      if (agree) c.score = Math.min(1.05, c.score + 0.05);
      else if (strongName) c.score = 0.6;
    }
  }
  return [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 8);
}

// ---------- captura ----------
function frameRect() {
  // Zona del marco (en coordenadas de la imagen de vídeo), teniendo en cuenta object-fit: cover
  const vw = video.videoWidth, vh = video.videoHeight;
  const box = video.getBoundingClientRect();
  const frame = root.querySelector('.scan-frame').getBoundingClientRect();
  const scale = Math.max(box.width / vw, box.height / vh);
  const offX = (box.width - vw * scale) / 2, offY = (box.height - vh * scale) / 2;
  return {
    x: (frame.left - box.left - offX) / scale, y: (frame.top - box.top - offY) / scale,
    w: frame.width / scale, h: frame.height / scale,
  };
}

function prep(src, sx, sy, sw, sh, targetW, { binarize = true } = {}) {
  sx = Math.max(0, sx); sy = Math.max(0, sy);
  const k = targetW / sw;
  const c = document.createElement('canvas');
  c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
  const hist = new Array(256).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    const g = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
    d[i] = g; hist[g]++;
  }
  if (binarize) {
    // Otsu: umbral que mejor separa texto y fondo
    const total = d.length / 4;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, th = 128;
    for (let i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue;
      const wF = total - wB; if (!wF) break;
      sumB += i * hist[i];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) ** 2;
      if (between > best) { best = between; th = i; }
    }
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] <= th) dark++;
    const invert = dark > total / 2; // fondo oscuro → texto claro → invertimos (Tesseract prefiere texto negro)
    for (let i = 0; i < d.length; i += 4) {
      let v = d[i] > th ? 255 : 0;
      if (invert) v = 255 - v;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  } else {
    for (let i = 0; i < d.length; i += 4) d[i + 1] = d[i + 2] = d[i];
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

let lastOcr = { text: '', name: '', res: '' };

async function ocr(w, canvas, psm, whitelist = '') {
  await w.setParameters({ tessedit_pageseg_mode: String(psm), tessedit_char_whitelist: whitelist });
  return (await w.recognize(canvas)).data.text || '';
}

async function scanSource(src, rect) {
  if (busy) return;
  busy = true;
  setStatus(t('Leyendo carta…'), true);
  try {
    const w = await getWorker();
    const R = (x, y, ww, hh) => [rect.x + rect.w * x, rect.y + rect.h * y, rect.w * ww, rect.h * hh];
    // 1º Código de colección: esquina inferior izquierda, muy ampliada y en grises
    const codeWL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/•·- ';
    let text = await ocr(w, prep(src, ...R(0, 0.925, 0.62, 0.075), 2400, { binarize: false }), 6, codeWL);
    if (!matchText(text).some(r => r.how === 'código')) {
      // por si la carta no llena el marco del todo: franja inferior más alta
      text += '\n' + await ocr(w, prep(src, ...R(0, 0.86, 0.7, 0.14), 2400, { binarize: false }), 6, codeWL);
    }
    // 2º Franja del nombre (texto claro sobre banda de color). Se lee siempre para confirmar el código.
    const nameText = await ocr(w, prep(src, ...R(0.02, 0.5, 0.96, 0.18), 1300), 6);
    let res = matchText(text, nameText);
    if (!res.length || res[0].score < 0.75) {
      // 3º Carta completa en grises (lento, último recurso)
      text += '\n' + await ocr(w, prep(src, rect.x, rect.y, rect.w, rect.h, 1100, { binarize: false }), 3);
      res = matchText(text, nameText);
    }
    lastOcr = { text, name: nameText, res: video?.videoWidth ? `${video.videoWidth}×${video.videoHeight}` : `${Math.round(rect.w)}×${Math.round(rect.h)}` };
    showResults(res, text);
    setStatus(res.length ? t('Toca la carta correcta para guardarla') : t('No se reconoció. Acerca la carta y evita reflejos.'));
  } catch (e) {
    console.error(e);
    setStatus(t('Error de OCR: {msg}', { msg: e.message || e }));
  } finally { busy = false; }
}

function captureVideo() {
  if (!video || !video.videoWidth) return toast(t('La cámara aún no está lista'));
  scanSource(video, frameRect());
}

function fromFile(file) {
  const img = new Image();
  img.onload = () => {
    // La carta ocupa la foto: recortamos al formato de carta centrado
    const ratio = 63 / 88;
    let w = img.width, hh = img.height;
    if (w / hh > ratio) w = hh * ratio; else hh = w / ratio;
    scanSource(img, { x: (img.width - w) / 2, y: (img.height - hh) / 2, w, h: hh });
  };
  img.src = URL.createObjectURL(file);
}

// ---------- resultados ----------
function showResults(list, rawText) {
  const panel = root.querySelector('.scan-results');
  if (!list.length) {
    panel.replaceChildren(h('div', { class: 'sr-empty' },
      h('span', {}, t('Sin coincidencias')),
      h('button', { class: 'btn small steel', onclick: () => manualSearch(rawText) }, icon('search', 16), ' ', t('Buscar a mano')),
      h('button', { class: 'link', onclick: showOcrText }, t('Ver texto leído'))));
    return;
  }
  panel.replaceChildren(
    h('div', { class: 'sr-row' }, list.map((r, idx) =>
      h('button', { class: 'sr-item' + (idx === 0 ? ' best' : ''), onclick: () => save(r.card) },
        cardImg(r.card),
        h('span', { class: 'sr-name' }, r.card.name),
        h('span', { class: 'sr-conf' }, `${Math.min(100, Math.round(r.score * 100))}% · ${t(r.how)}`)))),
    h('div', { class: 'sr-links' },
      h('button', { class: 'link', onclick: () => manualSearch(rawText) }, t('¿No está? Buscar a mano')),
      h('button', { class: 'link', onclick: showOcrText }, t('Ver texto leído'))));
}

function showOcrText() {
  sheet(t('Texto leído'), h('div', {},
    h('p', { class: 'muted small' }, t('Resolución de cámara: {r}. Si el texto sale vacío o sin sentido: más luz, sin reflejos y que la carta llene el marco.', { r: lastOcr.res })),
    h('label', { class: 'lbl' }, t('Código / carta')), h('pre', { class: 'ocr-pre' }, lastOcr.text.trim() || '—'),
    h('label', { class: 'lbl' }, t('Nombre')), h('pre', { class: 'ocr-pre' }, lastOcr.name.trim() || '—')), { full: true });
}

async function save(card) {
  await addToCollection(card.id, 1, foil);
  session.unshift({ card, foil });
  toast(t('✓ {name} · tienes {n}', { name: card.name + (foil ? t(' (foil)') : ''), n: owned(card.id) }));
  root.querySelector('.scan-results').replaceChildren();
  drawSession();
  setStatus(t('Guardada. Coloca la siguiente carta.'));
}

function manualSearch(seed = '') {
  const input = h('input', { class: 'input', type: 'search', placeholder: t('Nombre o código…'), value: '' });
  const list = h('div', { class: 'grid small' });
  let s;
  const draw = () => {
    const r = input.value.trim() ? search({ q: input.value }).slice(0, 40) : [];
    list.replaceChildren(...r.map(c => h('button', { class: 'tile', onclick: () => { s.close(); save(c); } }, cardImg(c))));
  };
  input.addEventListener('input', debounce(draw));
  s = sheet(t('Buscar carta'), h('div', {}, input, list), { full: true });
  setTimeout(() => input.focus(), 250);
}

function drawSession() {
  const el = root.querySelector('.scan-session');
  if (!el) return;
  el.replaceChildren(
    h('div', { class: 'ss-head' }, h('span', {}, t('Escaneadas: {n}', { n: session.length })),
      session.length ? h('button', { class: 'link', onclick: async () => {
        const last = session.shift();
        await addToCollection(last.card.id, -1, last.foil);
        toast(t('Deshecho: {name}', { name: last.card.name })); drawSession();
      } }, icon('undo', 14), ' ', t('Deshacer última')) : null),
    h('div', { class: 'ss-row' }, session.slice(0, 20).map(s =>
      h('button', { class: 'ss-item' + (s.foil ? ' foil' : ''), onclick: () => openCard(s.card) }, cardImg(s.card)))));
}

function setStatus(t, spin = false) {
  const el = root?.querySelector('.scan-status');
  if (el) { el.textContent = t; el.classList.toggle('spin', spin); }
}

// ---------- vista ----------
async function renderLive(container) {
  root = container;
  if (!state.cards.length) {
    root.replaceChildren(emptyState('eye', t('Primero, la base de cartas'),
      t('El escáner compara lo que ve con la base de datos. Descárgala desde la pestaña Colección.'),
      h('button', { class: 'btn gold', onclick: () => { location.hash = '#/coleccion'; } }, t('Ir a Colección'))));
    return;
  }
  nameIndex = null; setTotals = null;
  video = h('video', { autoplay: true, playsinline: true, muted: true });
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => { if (e.target.files[0]) fromFile(e.target.files[0]); e.target.value = ''; } });

  root.replaceChildren(h('div', { class: 'scanner' },
    h('div', { class: 'scan-stage' },
      video,
      h('div', { class: 'scan-mask' }),
      h('div', { class: 'scan-frame' }, h('i', { class: 'c tl' }), h('i', { class: 'c tr' }), h('i', { class: 'c bl' }), h('i', { class: 'c br' }),
        h('div', { class: 'scan-beam' }), h('div', { class: 'code-zone' }, t('código'))),
      h('div', { class: 'scan-status' }, t('Carta recta llenando el marco, con buena luz y sin reflejos')),
      h('div', { class: 'scan-results' })),
    h('div', { class: 'scan-controls' },
      h('button', { class: 'pill' + (foil ? ' on' : ''), onclick: e => { foil = !foil; e.currentTarget.classList.toggle('on', foil); } }, icon('sparkle', 16), ' ', t('Foil')),
      h('button', { class: 'shutter', 'aria-label': t('Escanear'), onclick: captureVideo }, h('span')),
      h('button', { class: 'pill' + (auto ? ' on' : ''), onclick: e => { auto = !auto; e.currentTarget.classList.toggle('on', auto); setAuto(); } }, icon('eye', 16), ' ', t('Auto'))),
    h('div', { class: 'scan-extra' },
      h('button', { class: 'link', onclick: () => fileIn.click() }, icon('image', 16), ' ', t('Escanear desde una foto')),
      h('button', { class: 'link', onclick: () => manualSearch() }, icon('search', 16), ' ', t('Añadir a mano')),
      fileIn),
    h('div', { class: 'scan-session' }),
    h('button', { class: 'link small center-link back-native', hidden: true, onclick: () => { localStorage.removeItem('rp-live-scan'); stopScanner(); renderScanner(root); } }, t('Volver al escáner de Google'))));
  nativeApi().then(a => { const b = root.querySelector('.back-native'); if (a && b) b.hidden = false; });
  const fr = root.querySelector('.scan-frame');
  requestAnimationFrame(() => fr.style.setProperty('--fh', fr.offsetHeight + 'px'));
  drawSession();
  getWorker().catch(() => setStatus(t('No se pudo cargar el OCR')));
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false,
    });
    if (!root.isConnected) return stopScanner();
    video.srcObject = stream;
    // Enfoque continuo (si el móvil lo permite): imprescindible para leer el texto pequeño
    const track = stream.getVideoTracks()[0];
    try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch {}
  } catch (e) {
    setStatus(t('Sin acceso a la cámara. Concede el permiso o escanea desde una foto.'));
  }
  setAuto();
}

function setAuto() {
  clearInterval(autoTimer);
  if (auto) autoTimer = setInterval(() => {
    if (!busy && !document.querySelector('.overlay') && !root.querySelector('.sr-item')) captureVideo();
  }, 2500);
}

export function stopScanner() {
  clearInterval(autoTimer);
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
}


// =====================================================================
//  ESCÁNER NATIVO (Google ML Kit): cámara de Google + reconocimiento de texto
// =====================================================================
let nativeP = null;
async function nativeApi() {
  if (!nativeP) nativeP = import('../vendor/native.js').then(m => (m.Capacitor.isNativePlatform() ? m : null)).catch(() => null);
  return nativeP;
}

export async function renderScanner(container) {
  root = container;
  if (!state.cards.length) return renderLive(container);   // muestra el aviso de "descarga la base"
  const api = await nativeApi();
  if (!api || localStorage.getItem('rp-live-scan') === '1') return renderLive(container);
  renderNative(container, api);
}

let batch = []; // { uri, src, matches, pick, foil, on, text, nameText }

function renderNative(container, api) {
  root = container;
  nameIndex = null; setTotals = null;
  root.replaceChildren(h('div', { class: 'nscan' },
    h('div', { class: 'nscan-hero frame' },
      h('div', { class: 'nscan-sigil' }, icon('eye', 34)),
      h('h3', {}, t('Escáner de cartas')),
      h('p', { class: 'muted' }, t('Usa la cámara de Google: enfoca sola, detecta los bordes y endereza la carta. Puedes escanear varias seguidas y revisarlas al final.')),
      h('button', { class: 'btn gold big', onclick: () => runNative(api) }, icon('camera', 20), ' ', t('Escanear cartas')),
      h('div', { class: 'nscan-opts' },
        h('button', { class: 'pill' + (foil ? ' on' : ''), onclick: e => { foil = !foil; e.currentTarget.classList.toggle('on', foil); } }, icon('sparkle', 16), ' ', t('Foil')),
        h('button', { class: 'link', onclick: () => manualSearch() }, icon('search', 16), ' ', t('Añadir a mano')))),
    h('div', { class: 'scan-status nstatus' }),
    h('div', { class: 'nbatch' }),
    h('div', { class: 'scan-session' }),
    h('button', { class: 'link small center-link', onclick: () => { localStorage.setItem('rp-live-scan', '1'); renderLive(container); } }, t('Usar la cámara en directo (modo antiguo)'))));
  drawBatch();
  drawSession();
}

async function runNative(api) {
  const { DocumentScanner, TextRecognition, Capacitor } = api;
  const status = msg => { const el = root.querySelector('.nstatus'); if (el) { el.textContent = msg || ''; el.classList.toggle('spin', !!msg && msg.endsWith('…')); el.style.display = msg ? '' : 'none'; } };
  try {
    const { available } = await DocumentScanner.isGoogleDocumentScannerModuleAvailable();
    if (!available) {
      status(t('Descargando el escáner de Google (sólo la primera vez)…'));
      const l = await DocumentScanner.addListener('googleDocumentScannerModuleInstallProgress', e => { if (e.progress != null) status(t('Descargando el escáner de Google… {p}%', { p: e.progress })); });
      await DocumentScanner.installGoogleDocumentScannerModule();
      await new Promise(r => setTimeout(r, 800));
      l.remove();
    }
    const res = await DocumentScanner.scanDocument({ pageLimit: 20, galleryImportAllowed: true, resultFormats: 'JPEG', scannerMode: 'BASE' });
    const uris = res.scannedImages || [];
    if (!uris.length) { status(''); return; }
    let i = 0;
    for (const uri of uris) {
      i++;
      status(t('Leyendo carta {i} de {n}…', { i, n: uris.length }));
      batch.push(await readCard(uri, Capacitor, TextRecognition));
      drawBatch();
    }
    status('');
  } catch (e) {
    const msg = String(e?.message || e);
    if (/cancel/i.test(msg)) { status(''); return; }
    console.error(e);
    status(t('No se pudo usar el escáner de Google: {msg}', { msg }));
    toast(t('Puedes usar el modo de cámara en directo'), 'warn');
  }
}

function loadImg(src) {
  return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}

async function readCard(uri, Capacitor, TextRecognition) {
  const src = Capacitor.convertFileSrc(uri);
  const [img, ocrRes] = await Promise.all([loadImg(src), TextRecognition.processImage({ path: uri })]);
  const H = img?.naturalHeight || 1;
  const lines = (ocrRes.blocks || []).flatMap(b => b.lines || []);
  const yOf = l => (l.boundingBox ? (l.boundingBox.top + l.boundingBox.bottom) / 2 / H : 0.5);
  // La carta sale recortada y recta: el nombre está hacia la mitad y el código abajo del todo
  const nameText = lines.filter(l => { const y = yOf(l); return y > 0.45 && y < 0.72; }).map(l => l.text).join('\n');
  const codeText = lines.filter(l => yOf(l) > 0.86).map(l => l.text).join('\n');
  const text = ocrRes.text || '';
  let matches = matchText(codeText + '\n' + text, nameText);
  if (!matches.length) matches = matchText(text, text); // p. ej. campos de batalla (horizontales)
  return { uri, src, matches, pick: matches[0]?.card || null, foil, on: !!matches.length, text: codeText + '\n—\n' + text, nameText };
}

function drawBatch() {
  const box = root?.querySelector('.nbatch');
  if (!box) return;
  if (!batch.length) return box.replaceChildren();
  const sel = batch.filter(b => b.on && b.pick);
  box.replaceChildren(...[
    h('div', { class: 'nb-head' }, h('b', {}, t('Revisa las cartas escaneadas ({n})', { n: batch.length })),
      h('button', { class: 'link', onclick: () => { batch = []; drawBatch(); } }, t('Descartar todo'))),
    batch.map((b, i) => h('div', { class: 'nb-row' + (b.on ? '' : ' off') },
      h('button', { class: 'nb-check' + (b.on ? ' on' : ''), 'aria-label': t('Incluir'), onclick: () => { b.on = !b.on; drawBatch(); } }, b.on ? icon('check', 18) : null),
      h('img', { class: 'nb-shot', src: b.src, alt: '' }),
      h('div', { class: 'nb-info' },
        b.pick ? [h('div', { class: 'nb-name' }, b.pick.name),
          h('div', { class: 'nb-meta' }, (b.pick.riftbound_id || '').toUpperCase(), ' · ',
            `${Math.min(100, Math.round((b.matches.find(m => m.card === b.pick)?.score || 1) * 100))}%`)]
          : h('div', { class: 'nb-name muted' }, t('Sin coincidencias')),
        h('div', { class: 'nb-actions' },
          h('button', { class: 'chip-btn' + (b.foil ? ' on' : ''), onclick: () => { b.foil = !b.foil; drawBatch(); } }, icon('sparkle', 14), ' ', t('Foil')),
          h('button', { class: 'chip-btn', onclick: () => chooseFor(b) }, icon('search', 14), ' ', t('Cambiar')),
          h('button', { class: 'chip-btn', onclick: () => { lastOcr = { text: b.text, name: b.nameText, res: 'ML Kit' }; showOcrText(); } }, t('Texto')))),
      b.pick ? h('div', { class: 'nb-card' }, cardImg(b.pick)) : null)),
    h('button', { class: 'btn gold big nb-add', disabled: !sel.length, onclick: addBatch }, icon('plus', 18), ' ', t('Añadir {n} a la colección', { n: sel.length }))].flat());
}

function chooseFor(b) {
  let s;
  const input = h('input', { class: 'input', type: 'search', placeholder: t('Nombre o código…') });
  const grid = h('div', { class: 'grid small' });
  const draw = () => {
    const list = input.value.trim() ? search({ q: input.value }).slice(0, 40) : b.matches.map(m => m.card);
    grid.replaceChildren(...list.map(c => h('button', { class: 'tile', onclick: () => { b.pick = c; b.on = true; s.close(); drawBatch(); } }, cardImg(c))));
  };
  input.addEventListener('input', debounce(draw));
  s = sheet(t('Elige la carta correcta'), h('div', {},
    h('img', { class: 'choose-shot', src: b.src, alt: '' }),
    input, h('p', { class: 'muted small' }, t('Sugerencias del escáner, o busca por nombre o código.')), grid), { full: true });
  draw();
}

async function addBatch() {
  const sel = batch.filter(b => b.on && b.pick);
  for (const b of sel) {
    await addToCollection(b.pick.id, 1, b.foil);
    session.unshift({ card: b.pick, foil: b.foil });
  }
  toast(t('{n} cartas añadidas a tu colección', { n: sel.length }));
  batch = [];
  drawBatch(); drawSession();
}
