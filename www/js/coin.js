// Tirada de moneda animada para decidir quién empieza.
// Cara A = jugador 1, cara B = jugador 2. Devuelve el índice del ganador (o null si se cierra).
import { h, icon } from './ui.js';
import { t } from './i18n.js';
import { DOMAINS } from './data.js';

export function flipCoin(players) {
  return new Promise(resolve => {
    const face = (p, cls) => h('div', { class: 'coin-face ' + cls, style: { '--pc': DOMAINS[p.color]?.color || '#c8aa6e' } },
      h('span', { class: 'cf-ring' }),
      h('span', { class: 'cf-initial' }, (p.name || '?').trim().charAt(0).toUpperCase()),
      h('span', { class: 'cf-label' }, p.name));
    const coin = h('div', { class: 'coin' }, face(players[0], 'front'), face(players[1], 'back'));
    const hop = h('div', { class: 'coin-hop' }, coin);
    const result = h('div', { class: 'coin-result' });
    const btns = h('div', { class: 'btn-row coin-btns' });
    const ov = h('div', { class: 'coin-overlay' },
      h('div', { class: 'coin-box' },
        h('div', { class: 'coin-kicker' }, t('¿Quién empieza?')),
        h('div', { class: 'coin-stage' }, h('div', { class: 'coin-shadow' }), hop),
        result, btns));
    document.body.append(ov);

    let spins = 0;
    const toss = () => {
      result.textContent = ''; btns.replaceChildren();
      const r = Math.random() < 0.5 ? 0 : 1;
      spins += 6 + Math.floor(Math.random() * 3);           // vueltas completas
      const deg = spins * 360 + (r ? 180 : 0);
      hop.classList.remove('jump'); void hop.offsetWidth; hop.classList.add('jump');
      coin.style.transform = `rotateY(${deg}deg)`;
      navigator.vibrate?.(30);
      setTimeout(() => {
        navigator.vibrate?.([40, 40, 60]);
        result.replaceChildren(icon('crown', 20), ' ', t('Empieza {name}', { name: players[r].name }));
        result.style.color = DOMAINS[players[r].color]?.color || '';
        // El ganador se aplica automáticamente al caer la moneda
        done = true; resolve(r);
        const close = () => { ov.classList.remove('open'); setTimeout(() => ov.remove(), 250); };
        btns.replaceChildren(h('button', { class: 'btn gold', onclick: close }, t('Continuar')));
        setTimeout(close, 2200);
      }, 2300);
    };
    let done = false;
    ov.addEventListener('click', e => { if (e.target === ov && !done) { ov.remove(); resolve(null); } });
    requestAnimationFrame(() => { ov.classList.add('open'); setTimeout(toss, 250); });
  });
}
