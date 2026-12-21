// Pad scorrevole (joystick touch) condiviso dai minigiochi.
// Qui si regola la sensibilità per tutti: corsa del dito, zona morta e curva di risposta.
// La tastiera non passa da qui e resta invariata.
export const PAD_TUNING = {
  travel: .46,  // corsa del dito per arrivare al massimo, in frazione della larghezza del pad (prima .34-.36)
  look: .34,    // quanto si sposta la levetta disegnata, in frazione della larghezza del pad
  dead: .16,    // zona morta al centro per partire: sotto questa frazione della corsa il comando è zero
  live: .07,    // zona morta più piccola mentre ti stai già muovendo: le inversioni non hanno vuoti
  full: .8,     // da questa frazione della corsa in poi si va già al massimo (bordo del pad non necessario)
  vy: 1.2,      // il su/giù del pollice è più corto del destra/sinistra: conta un po' di più
  curve: 1.4    // curva di risposta: >1 rende i piccoli movimenti più delicati
};

// Valore di uscita da 0 a 1 a partire dallo spostamento normalizzato (0..1 della corsa).
// `moving`: già in movimento, si usa la zona morta piccola.
export function padShape(r, t = PAD_TUNING, moving = false) {
  let dead = moving ? Math.min(t.dead, t.live ?? t.dead) : t.dead, full = Math.max(dead + .05, t.full ?? 1);
  if (r <= dead) return 0;
  return Math.pow(Math.min(1, (r - dead) / (full - dead)), t.curve);
}

// Collega il pad. `set(x, y)` riceve i valori già ammorbiditi, (0, 0) al rilascio.
// axis: 'x' per i giochi che usano solo lo sterzo, 'xy' per il movimento libero.
// arrows: false per i pad che non sono di movimento (es. mira), che restano sempre a scorrimento.
// Il centro "segue" il dito quando esce dalla corsa massima: tornando indietro la risposta è immediata,
// senza dover prima riportare il dito fino al bordo del pad.
export function bindPad({ pad, stick, on, set, onDown, axis = 'xy', tuning, arrows = true, style }) {
  let st = style || (arrows ? getPadStyle() : 'pad');
  if (st !== 'pad') return bindArrows({ pad, on, set, onDown, axis, style: st });
  const t = { ...PAD_TUNING, ...tuning };
  let pid = null, ox = 0, oy = 0, moving = false;
  const move = e => {
    if (pid !== e.pointerId) return; e.preventDefault();
    let b = pad.getBoundingClientRect(), max = b.width * t.travel, vy = axis === 'x' ? 1 : (t.vy || 1);
    let dx = e.clientX - (b.left + b.width / 2) - ox, dy = (e.clientY - (b.top + b.height / 2) - oy) * vy;
    if (axis === 'x') dy = 0;
    let len = Math.hypot(dx, dy);
    if (len > max) { // il centro trascinato verso il dito
      let k = (len - max) / len; ox += dx * k; oy += dy * k / vy;
      // ma senza uscire dal pad, così la levetta resta sotto il pollice
      let o = Math.hypot(ox, oy), lim = b.width * .5; if (o > lim) { ox *= lim / o; oy *= lim / o }
      dx *= max / len; dy *= max / len; len = max;
    }
    let k = t.look / t.travel, sy = axis === 'x' ? 0 : dy / vy;
    stick.style.left = 50 + dx * k / b.width * 100 + '%'; stick.style.top = 50 + sy * k / b.height * 100 + '%';
    let r = len / max, p = padShape(r, t, moving);
    moving = p > 0;
    if (axis === 'x') { set(p * Math.sign(dx), 0); return }
    set(len ? dx / len * p : 0, len ? dy / len * p : 0);
  };
  const up = e => { if (pid !== e.pointerId) return; pid = null; ox = oy = 0; moving = false; set(0, 0); stick.style.left = '50%'; stick.style.top = '50%' };
  on(pad, 'pointerdown', e => { e.preventDefault(); pid = e.pointerId; ox = oy = 0; moving = false; pad.setPointerCapture?.(e.pointerId); move(e); onDown?.(e) }, { passive: false });
  on(pad, 'pointermove', move, { passive: false }); on(pad, 'pointerup', up); on(pad, 'pointercancel', up); on(pad, 'lostpointercapture', up);
}

// ---------------------------------------------------------------------------------------------
// Frecce direzionali: alternativa al pad, scelta nelle Impostazioni del menu principale.
// 'pad' = pad scorrevole, 'keys' = frecce distaccate come sulla tastiera, 'dpad' = frecce unite a croce.
// La scelta vale per tutti i minigiochi che usano bindPad (e per il joystick condiviso di index.html).
// ---------------------------------------------------------------------------------------------
export const PAD_STYLES = {
  pad: { name: 'Pad scorrevole', desc: 'Trascina il dito: più lo sposti, più vai veloce.' },
  keys: { name: 'Frecce distaccate', desc: 'Quattro tasti separati, come le frecce della tastiera.' },
  dpad: { name: 'Frecce unite', desc: 'Una croce unica: scorri il dito per cambiare direzione, anche in diagonale.' }
};
const STYLE_KEY = 'sp-pad-style';
export function getPadStyle() { try { let s = localStorage.getItem(STYLE_KEY); return PAD_STYLES[s] ? s : 'pad' } catch { return 'pad' } }
export function setPadStyle(s) { if (!PAD_STYLES[s]) return; try { localStorage.setItem(STYLE_KEY, s) } catch { } }

const ARROW_CSS = `
.tp-host.tp-host.tp-host.tp-host{background:none!important;border-color:transparent!important;box-shadow:none!important;overflow:visible!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.tp-host.tp-host.tp-host::before,.tp-host.tp-host.tp-host::after{display:none!important}
.tp-host.tp-host.tp-host>*:not(.tp-keys){visibility:hidden!important}
.tp-keys{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
.tp-key{position:absolute;display:grid;place-items:center;box-sizing:border-box;color:#2b2f45;background:linear-gradient(#fbfbff,#d9dcea);border:1px solid rgba(255,255,255,.9);border-radius:18%;box-shadow:0 .32em 0 #7d8299,0 .5em .7em rgba(0,0,0,.4);opacity:.9;transition:transform .05s,box-shadow .05s,background .05s}
.tp-key svg{width:44%;height:44%;fill:currentColor}
.tp-key.on{transform:translateY(.22em);box-shadow:0 .1em 0 #7d8299,0 .2em .4em rgba(0,0,0,.35);background:linear-gradient(#fff4b8,#ffc93c);color:#6b3e00}
.tp-dpad .tp-key{border-radius:0;border:0}
.tp-dpad .tp-up{border-radius:20% 20% 0 0}.tp-dpad .tp-down{border-radius:0 0 20% 20%}
.tp-dpad .tp-left{border-radius:20% 0 0 20%}.tp-dpad .tp-right{border-radius:0 20% 20% 0}
.tp-dpad .tp-mid{position:absolute;box-sizing:border-box;background:linear-gradient(#f1f2f8,#d9dcea);box-shadow:0 .32em 0 #7d8299;opacity:.9}
.tp-dpad .tp-mid::after{content:'';position:absolute;inset:28%;border-radius:50%;background:radial-gradient(circle at 40% 35%,#cfd3e2,#aeb3c8)}
.tp-dpad.tp-x .tp-mid{background:linear-gradient(#f1f2f8,#d9dcea)}
.tp-dpad.tp-x .tp-mid::after{inset:20% 42%;border-radius:4px}
.tp-dpad .tp-key.on{transform:none;box-shadow:0 .32em 0 #c58a00}
`;
function injectArrowCss() {
  if (typeof document === 'undefined' || document.getElementById('tp-arrow-css')) return;
  let s = document.createElement('style'); s.id = 'tp-arrow-css'; s.textContent = ARROW_CSS; document.head.appendChild(s);
}
const ARROW_PATH = { up: 'M12 4 21 18H3z', down: 'M12 20 3 6h18z', left: 'M4 12 18 3v18z', right: 'M20 12 6 21V3z' };
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

// Geometria dei tasti in frazioni del riquadro quadrato (x, y, larghezza, altezza).
function arrowLayout(style, axis) {
  if (axis === 'x') return style === 'dpad'
    ? { left: [0, .3, .42, .4], right: [.58, .3, .42, .4], mid: [.42, .3, .16, .4] }
    : { left: [0, .29, .44, .42], right: [.56, .29, .44, .42] };
  if (style === 'dpad') return { up: [.33, 0, .34, .34], down: [.33, .66, .34, .34], left: [0, .33, .34, .34], right: [.66, .33, .34, .34], mid: [.33, .33, .34, .34] };
  let s = .31, g = .035, top = (1 - 2 * s - g) / 2;
  return { up: [s + g, top, s, s], left: [0, top + s + g, s, s], down: [s + g, top + s + g, s, s], right: [2 * (s + g), top + s + g, s, s] };
}

// Direzioni premute da un dito in (fx, fy), frazioni del riquadro dei tasti.
function arrowHit(style, axis, L, fx, fy) {
  let cx = fx - .5, cy = fy - .5;
  if (fx < -.25 || fx > 1.25 || fy < -.25 || fy > 1.25) return [];
  if (axis === 'x') return Math.abs(cx) < .06 ? [] : [cx < 0 ? 'left' : 'right'];
  if (style === 'dpad') {
    if (Math.hypot(cx, cy) < .09) return [];
    let a = Math.atan2(cy, cx) * 180 / Math.PI, out = [];
    // Le direzioni dritte occupano 60°, le diagonali 30°: è più facile restare dritti.
    if (Math.abs(a) < 75) out.push('right'); if (Math.abs(a) > 105) out.push('left');
    if (a > 15 && a < 165) out.push('down'); if (a < -15 && a > -165) out.push('up');
    return out;
  }
  // Frecce distaccate: il tasto più vicino; negli angoli vuoti accanto alla freccia su, la diagonale.
  let best = null, bd = 1e9;
  for (let k in DIR) { let r = L[k], d = Math.hypot(fx - (r[0] + r[2] / 2), fy - (r[1] + r[3] / 2)); if (d < bd) { bd = d; best = k } }
  if (bd > .3) return [];
  let up = L.up;
  if (fy < up[1] + up[3] * .85 && fy > up[1] - .1) { if (fx < up[0] - .02) return ['up', 'left']; if (fx > up[0] + up[2] + .02) return ['up', 'right'] }
  return [best];
}

// Disegna le frecce dentro il riquadro del pad e le collega. Restituisce l'elemento creato.
export function bindArrows({ pad, on, set, onDown, axis = 'xy', style = getPadStyle() }) {
  injectArrowCss();
  pad.querySelector(':scope>.tp-keys')?.remove();
  pad.classList.add('tp-host');
  let L = arrowLayout(style, axis), box = document.createElement('div'), keys = {};
  box.className = 'tp-keys tp-' + style + (axis === 'x' ? ' tp-x' : '');
  for (let k in L) {
    let r = L[k], el = document.createElement('div');
    el.className = k === 'mid' ? 'tp-mid' : 'tp-key tp-' + k;
    Object.assign(el.style, { left: r[0] * 100 + '%', top: r[1] * 100 + '%', width: r[2] * 100 + '%', height: r[3] * 100 + '%' });
    if (k !== 'mid') { el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ARROW_PATH[k]}"/></svg>`; keys[k] = el }
    box.appendChild(el);
  }
  pad.appendChild(box);
  const fit = () => {
    let w = pad.clientWidth, h = pad.clientHeight, side = Math.max(40, Math.min(w, h) || 120);
    box.style.width = box.style.height = side + 'px'; box.style.fontSize = Math.max(6, side / 16) + 'px';
  };
  fit();
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(pad);
  let touches = new Map(), lastX = 0, lastY = 0;
  const update = () => {
    let held = new Set(); for (let d of touches.values()) for (let k of d) held.add(k);
    for (let k in keys) keys[k].classList.toggle('on', held.has(k));
    let x = 0, y = 0; for (let k of held) { x += DIR[k][0]; y += DIR[k][1] }
    if (axis === 'x') y = 0;
    let l = Math.hypot(x, y); if (l) { x /= l; y /= l }
    if (x !== lastX || y !== lastY) { lastX = x; lastY = y; set(x, y) }
  };
  const hit = e => {
    let b = box.getBoundingClientRect();
    touches.set(e.pointerId, arrowHit(style, axis, L, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height)); update();
  };
  const up = e => { if (!touches.has(e.pointerId)) return; touches.delete(e.pointerId); update() };
  on(pad, 'pointerdown', e => { e.preventDefault(); try { pad.setPointerCapture?.(e.pointerId) } catch { } hit(e); onDown?.(e) }, { passive: false });
  on(pad, 'pointermove', e => { if (!touches.has(e.pointerId)) return; e.preventDefault(); hit(e) }, { passive: false });
  on(pad, 'pointerup', up); on(pad, 'pointercancel', up); on(pad, 'lostpointercapture', up);
  return box;
}
