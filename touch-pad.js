// Pad scorrevole (joystick touch) condiviso dai minigiochi.
// Qui si regola la sensibilità per tutti: corsa del dito, zona morta e curva di risposta.
// La tastiera non passa da qui e resta invariata.
export const PAD_TUNING = {
  travel: .46,  // corsa del dito per arrivare al massimo, in frazione della larghezza del pad (prima .34-.36)
  look: .34,    // quanto si sposta la levetta disegnata, in frazione della larghezza del pad
  dead: .16,    // zona morta al centro: sotto questa frazione della corsa il comando è zero
  curve: 1.6    // curva di risposta: >1 rende i piccoli movimenti più delicati
};

// Valore di uscita da -1 a 1 a partire dallo spostamento normalizzato (0..1 della corsa).
export function padShape(r, t = PAD_TUNING) {
  if (r <= t.dead) return 0;
  return Math.pow(Math.min(1, (r - t.dead) / (1 - t.dead)), t.curve);
}

// Collega il pad. `set(x, y)` riceve i valori già ammorbiditi, (0, 0) al rilascio.
// axis: 'x' per i giochi che usano solo lo sterzo, 'xy' per il movimento libero.
export function bindPad({ pad, stick, on, set, onDown, axis = 'xy', tuning }) {
  const t = { ...PAD_TUNING, ...tuning };
  let pid = null;
  const move = e => {
    if (pid !== e.pointerId) return; e.preventDefault();
    let b = pad.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2), max = b.width * t.travel, len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max }
    let k = t.look / t.travel;
    stick.style.left = 50 + dx * k / b.width * 100 + '%'; stick.style.top = 50 + dy * k / b.height * 100 + '%';
    if (axis === 'x') { let r = Math.abs(dx) / max; set(padShape(r, t) * Math.sign(dx), 0); return }
    let r = len / max, s = len ? padShape(r, t) / len * max : 0;
    set(dx / max * s, dy / max * s);
  };
  const up = e => { if (pid !== e.pointerId) return; pid = null; set(0, 0); stick.style.left = '50%'; stick.style.top = '50%' };
  on(pad, 'pointerdown', e => { e.preventDefault(); pid = e.pointerId; pad.setPointerCapture?.(e.pointerId); move(e); onDown?.(e) }, { passive: false });
  on(pad, 'pointermove', move, { passive: false }); on(pad, 'pointerup', up); on(pad, 'pointercancel', up); on(pad, 'lostpointercapture', up);
}
