// Reloj de ronda (cuenta atrás). Se guarda aparte de la partida para que:
//  - "Deshacer" no lo altere
//  - siga corriendo entre partidas de la misma ronda (al 2 de 3)
// Funciona con la hora de fin, así que sigue bien aunque cierres la app.
import { kv } from './db.js';

const DEF_MIN = 50;
let c = { duration: DEF_MIN * 60000, left: DEF_MIN * 60000, endAt: null, running: false, alerted: false };

export async function initClock() {
  c = { ...c, ...(await kv.get('clock', {})) };
}
const save = () => kv.set('clock', c);

export const clock = () => c;
export const remaining = () => (c.running ? c.endAt - Date.now() : c.left);
// Tiempo de ronda consumido: sólo avanza con el reloj en marcha (sirve para medir los turnos)
export const roundElapsed = () => c.duration - remaining();

export function startClock() {
  if (c.running) return;
  c.endAt = Date.now() + c.left; c.running = true; save();
}
export function pauseClock() {
  if (!c.running) return;
  c.left = c.endAt - Date.now(); c.running = false; c.endAt = null; save();
}
export function toggleClock() { c.running ? pauseClock() : startClock(); }
export function setDuration(min) {
  c.duration = Math.max(1, min) * 60000; resetClock();
}
export function resetClock() {
  c.left = c.duration; c.running = false; c.endAt = null; c.alerted = false; save();
}
// Devuelve true sólo la primera vez que el tiempo llega a 0
export function checkTimeUp() {
  if (remaining() <= 0 && !c.alerted) { c.alerted = true; save(); return true; }
  return false;
}

export function fmt(ms) {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const body = hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  return (neg ? '−' : '') + body;
}
