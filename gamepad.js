// Controller (Gamepad API): Xbox, PlayStation e simili, anche dal browser Edge di Xbox.
// - Nei menu, in lobby e nei minigiochi a pulsanti: croce/stick spostano il riquadro di selezione, A sceglie, B torna indietro.
// - Nei minigiochi d'azione: lo stick e i tasti diventano i tasti della tastiera che il gioco già conosce (frecce, SPAZIO, E, Q…).
// - Quando il controller è in uso si nasconde il puntatore e le icone <kbd> mostrano i tasti del controller.
// Indici del layout standard: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 L3, 11 R3, 12-15 croce (su, giù, sinistra, destra).

const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9 };
const ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const KEY_OF = { Space: ' ', Enter: 'Enter', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', Backspace: 'Backspace' };
const keyOf = code => KEY_OF[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code);
const KEYCODE = { Space: 32, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Backspace: 8 };

// Profili dei minigiochi d'azione. stages: fasi in cui il controller pilota il gioco (fuori da queste si naviga tra i pulsanti).
// move: 'xy' stick a 8 direzioni, 'x' solo sinistra/destra, 'y' solo su/giù, 'pointer' mirino virtuale, null niente.
// btn: tasto del controller -> codice tastiera. hints: legenda mostrata a schermo.
const P = (stages, move, btn, hints) => ({ stages, move, btn, hints });
export const GP_PROFILES = {
  logs: P(['logRacePlay'], 'xy', { a: 'Space', x: 'KeyE', b: 'KeyQ', rt: 'KeyE', lt: 'KeyQ' }, [['ls', 'Corri'], ['a', 'Salta'], ['x', 'Spintona'], ['b', 'Oggetto']]),
  sail: P(['sailRacePlay'], 'x', { a: 'Space', rt: 'Space' }, [['ls', 'Timone'], ['a', 'Raffica']]),
  brawl: P(['brawlPlay'], 'xy', { a: 'KeyQ', rt: 'KeyQ', x: 'Space', lt: 'Space', menu: 'Escape' }, [['ls', 'Muoviti'], ['a', 'Attacco (tieni premuto)'], ['x', 'Super'], ['menu', 'Pausa']]),
  fish: P(['fishPlay'], 'pointer', { a: 'Space', x: 'Digit1', y: 'Digit2' }, [['ls', 'Mira'], ['a', 'Lancia'], ['x', 'Amo d’oro'], ['y', 'Lampara']]),
  orbit: P(['orbitPlay'], null, { a: 'Space', rt: 'Space' }, [['a', 'Salta']]),
  floor: P(['floorPlay'], 'xy', { lb: 'KeyQ', rb: 'KeyE', x: 'KeyQ', b: 'KeyE' }, [['ls', 'Muoviti'], ['lb', 'Gira'], ['rb', 'Gira']]),
  hotel: P(['hotelPlay'], 'xy', { a: 'Space' }, [['ls', 'Muoviti'], ['a', 'Azione / blocca porta']]),
  pogo: P(['pogoRace'], 'x', { a: 'Space', x: 'KeyE', rt: 'KeyE' }, [['ls', 'Sterza'], ['a', 'Salta (tieni = super salto)'], ['x', 'Oggetto']]),
  museum: P(['museumPlay'], 'xy', {}, [['ls', 'Muoviti']]),
  duel: P(['duelPlay'], 'xy', { a: 'Space', rt: 'Space', x: 'KeyQ', lb: 'KeyQ' }, [['ls', 'Muoviti'], ['a', 'Lancia'], ['x', 'Cambia magia']]),
  sky: P(['skyPlay'], 'y', {}, [['ls', 'Sali / scendi']]),
  pole: P(['polePlay'], 'x', { a: 'Space' }, [['ls', 'Cambia lato'], ['a', 'Cambia lato']]),
  tnt: P(['crownPlay'], 'xy', { a: 'Space', rt: 'Space' }, [['ls', 'Muoviti'], ['a', 'Scatto']]),
  crown: P(['crownPlay'], 'xy', { a: 'Space', rt: 'Space' }, [['ls', 'Muoviti'], ['a', 'Scatto']]),
  clock: P(['clockPlay'], null, { a: 'Space' }, [['a', 'Salta']]),
  pinball: P(['pinRace'], null, { lb: 'ArrowLeft', rb: 'ArrowRight', lt: 'ArrowLeft', rt: 'ArrowRight', x: 'ArrowLeft', b: 'ArrowRight', left: 'ArrowLeft', right: 'ArrowRight' }, [['lb', 'Scossa sinistra'], ['rb', 'Scossa destra']]),
  cake: P(['cakePlay'], null, { a: 'Space' }, [['a', 'Posa lo strato']]),
  kart: P(['kartRace'], 'x', { a: 'Space', rt: 'Space', x: 'KeyE', y: 'KeyE', b: 'ArrowDown', lt: 'ArrowDown', down: 'ArrowDown' }, [['ls', 'Sterza'], ['a', 'Derapata'], ['x', 'Oggetto'], ['b', 'Freno']]),
  paint: P(['paintPlay'], 'xy', {}, [['ls', 'Corri e dipingi']]),
  tower: P(['towerPlay'], 'xy', { a: 'Space' }, [['ls', 'Muoviti'], ['a', 'Salta']]),
  rhythm: P(['rhythmPlay', 'rhythmLoad'], null, { left: 'ArrowLeft', down: 'ArrowDown', up: 'ArrowUp', right: 'ArrowRight', x: 'ArrowLeft', a: 'ArrowDown', y: 'ArrowUp', b: 'ArrowRight', lb: 'ArrowLeft', rb: 'ArrowRight' }, [['dpad', 'Frecce'], ['x', '←'], ['a', '↓'], ['y', '↑'], ['b', '→']]),
  ice: P(['icePlay'], 'xy', { a: 'Space', rt: 'Space' }, [['ls', 'Muoviti'], ['a', 'Spinta']]),
  balloon: P(['balloonPlay'], null, { a: 'Space', y: 'Enter' }, [['a', 'Gonfia'], ['y', 'Fermati e salva']]),
  rocket: P(['rocketFuel'], null, { a: 'Enter', rt: 'Enter', x: 'Enter' }, [['a', 'Carica carburante (premi tante volte)']]),
  veg: P(['vegPlay'], 'pointer', { a: 'pointer' }, [['ls', 'Muovi la matita'], ['a', 'Tieni premuto e traccia']]),
};
// Il quadro dello spareggio con i dadi può comparire in qualunque minigioco.
const TIE = P([], null, { a: 'Space' }, [['a', 'Ferma il dado']]);

const ICON_TEXT = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', menu: '☰', view: '⧉', ls: 'L', rs: 'R', dpad: '✚' };
export const gpIcon = (b, small) => `<span class="gpi gpi-${b}${small ? ' gpi-s' : ''}" aria-label="${b.toUpperCase()}">${ICON_TEXT[b] || b}</span>`;

const CSS = `
html.gp-on,html.gp-on *{cursor:none!important}
.gp-focus{outline:4px solid #ffd84d!important;outline-offset:3px!important;box-shadow:0 0 0 7px rgba(255,216,77,.28),0 0 26px 6px rgba(255,216,77,.55)!important;position:relative;z-index:5;transition:outline-offset .12s}
.gp-focus:is(input,select){outline-offset:1px!important}
.gpi{display:inline-grid;place-items:center;min-width:1.55em;height:1.55em;padding:0 .2em;border-radius:999px;font:800 .78em/1 system-ui,'Segoe UI',sans-serif;color:#fff;background:#3b3f4c;box-shadow:inset 0 -2px 0 rgba(0,0,0,.35),0 0 0 2px rgba(255,255,255,.18);vertical-align:-.25em;letter-spacing:0}
.gpi-a{background:#2fb24c}.gpi-b{background:#d8383a}.gpi-x{background:#2c7be5}.gpi-y{background:#e3b21a;color:#2a2000}
.gpi-lb,.gpi-rb,.gpi-lt,.gpi-rt{border-radius:.45em;min-width:2.1em;background:#555b6e}
.gpi-ls,.gpi-rs{background:radial-gradient(circle at 50% 40%,#6c7285,#2b2f3a);box-shadow:0 0 0 2px #9aa3b8}
.gpi-dpad{background:#2b2f3a;font-size:.95em}
html.gp-on .gp-dup,html.gp-on .gp-sep{display:none!important}
html.gp-play :is(.sk-pad,.sk-btns,.lr2-pad,.pr-pad,.sr-pad,.tt-pad,.ib-pad,.df-pad,.bw-pad,.pb-btns,.shared-stick,.crown-stick,.hotel-pad){visibility:hidden!important}
kbd[data-gp]{background:none!important;border:0!important;box-shadow:none!important;padding:0!important}
#gpHud{position:fixed;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;display:none;gap:14px;align-items:center;padding:7px 14px;border-radius:999px;background:rgba(16,12,40,.78);color:#fff;font:700 14px/1.2 system-ui,'Segoe UI',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap;max-width:96vw;overflow:hidden}
html.gp-on #gpHud.show{display:flex}
#gpHud.nav{left:auto;right:12px;transform:none;font-size:12px;gap:9px;padding:5px 11px;opacity:.82}
#gpHud span.it{display:inline-flex;gap:6px;align-items:center}
#gpReticle{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 3px rgba(0,0,0,.45),inset 0 0 0 3px rgba(0,0,0,.35);z-index:2147483001;pointer-events:none;display:none}
#gpReticle::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#ffd84d}
#gpReticle.down{border-color:#ffd84d;transform:scale(.8)}
#gpToast{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483002;padding:9px 16px;border-radius:999px;background:rgba(16,12,40,.9);color:#fff;font:700 15px system-ui,'Segoe UI',sans-serif;opacity:0;transition:opacity .3s;pointer-events:none}
#gpToast.show{opacity:1}
@media (max-width:640px){#gpHud{font-size:12px;gap:9px;padding:6px 10px}}
`;

const FOCUSABLE = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[role=button],[role=tab],[role=option],[role=radio],[role=checkbox],[contenteditable=true],[data-game],[data-cup],[data-tooth-pick],[data-liquid-bottle],[data-puzzle-tile]';

let getState = () => ({});
let active = false, started = false;
let held = new Set();            // codici tastiera tenuti premuti dal controller
let prevBtns = [], navRepeat = { dir: null, next: 0 };
let focusEl = null, focusSig = null, focusRect = null;
let hud, reticle, toast, hudKey = '';
let ptr = { x: innerWidth / 2, y: innerHeight / 2, down: false, target: null, on: false };
let lastKbdScan = 0, lastMode = '', lastPadAt = -1e9;

function injectCss() {
  if (document.getElementById('gpCss')) return;
  let s = document.createElement('style'); s.id = 'gpCss'; s.textContent = CSS; document.head.appendChild(s);
  hud = document.createElement('div'); hud.id = 'gpHud'; hud.setAttribute('aria-hidden', 'true');
  reticle = document.createElement('div'); reticle.id = 'gpReticle';
  toast = document.createElement('div'); toast.id = 'gpToast';
  document.body.append(hud, reticle, toast);
}

function setActive(on) {
  if (active === on) return; active = on;
  document.documentElement.classList.toggle('gp-on', on);
  if (!on) { releaseAll(); clearFocus(); restoreKbd(); reticle.style.display = 'none'; document.documentElement.classList.remove('gp-play') }
  else scanKbd(true);
}

function showToast(t) { toast.textContent = t; toast.classList.add('show'); clearTimeout(showToast.t); showToast.t = setTimeout(() => toast.classList.remove('show'), 2600) }

// ---------- tastiera sintetica ----------
function sendKey(type, code, target, repeat = false) {
  let t = target || document.body;
  let ev = new KeyboardEvent(type, { code, key: keyOf(code), bubbles: true, cancelable: true, repeat, composed: true });
  try { Object.defineProperty(ev, 'keyCode', { get: () => KEYCODE[code] || 0 }); Object.defineProperty(ev, 'which', { get: () => KEYCODE[code] || 0 }) } catch { }
  t.dispatchEvent(ev); return ev;
}
function setHeld(want) {
  for (let c of held) if (!want.has(c)) sendKey('keyup', c);
  for (let c of want) if (!held.has(c)) sendKey('keydown', c);
  held = want;
}
function releaseAll() { setHeld(new Set()); if (ptr.down) pointerUp() }

// ---------- lettura controller ----------
function readPads() {
  let pads = [];
  try { pads = [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected) } catch { }
  if (!pads.length) return null;
  let s = { btn: [], ax: [0, 0, 0, 0] };
  for (let p of pads) {
    p.buttons.forEach((b, i) => { s.btn[i] = s.btn[i] || b.pressed || b.value > .5 });
    p.axes.forEach((v, i) => { if (i < 4 && Math.abs(v) > Math.abs(s.ax[i])) s.ax[i] = v });
  }
  return s;
}
const pressed = (s, i) => !!s.btn[i];
const edge = (s, i) => !!s.btn[i] && !prevBtns[i];

function stickDir(x, y, dead = .42) {
  if (Math.hypot(x, y) < dead) return { x: 0, y: 0 };
  let a = Math.atan2(y, x), dx = Math.cos(a), dy = Math.sin(a);
  return { x: Math.abs(dx) > .38 ? Math.sign(dx) : 0, y: Math.abs(dy) > .38 ? Math.sign(dy) : 0 };
}
function dirOf(s, useStick = true) {
  let x = (pressed(s, 15) ? 1 : 0) - (pressed(s, 14) ? 1 : 0), y = (pressed(s, 13) ? 1 : 0) - (pressed(s, 12) ? 1 : 0);
  if (!x && !y && useStick) ({ x, y } = stickDir(s.ax[0], s.ax[1]));
  return { x, y };
}

// ---------- contesto: gioco d'azione o navigazione ----------
function modalRoot() {
  let ds = [...document.querySelectorAll('[aria-modal="true"],[role=dialog]')].filter(visible);
  return ds.length ? ds[ds.length - 1] : null;
}
function currentProfile() {
  let st = getState() || {}, r = st.room;
  if (document.getElementById('tieArena') && !modalRoot()) return { key: 'tie', p: TIE };
  if (!r || r.phase !== 'mini' || !r.mini) return null;
  let p = GP_PROFILES[r.mini.type]; if (!p) return null;
  return { key: r.mini.type, p, play: p.stages.includes(r.mini.stage) && !modalRoot() && !pausedOverlay() };
}
function pausedOverlay() { return [...document.querySelectorAll('.bw-pause')].some(visible) }

// ---------- navigazione a riquadro ----------
function visible(el) {
  if (!el || !el.isConnected) return false;
  let r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
  let cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false;
  if (el.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
  return true;
}
function usable(el) {
  if (!visible(el) || el.disabled || el.closest('fieldset[disabled]') || el.getAttribute('aria-disabled') === 'true') return false;
  if (el.closest('#gpHud,#gpReticle')) return false;
  let r = el.getBoundingClientRect();
  if (r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) {
    let x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    let hit = document.elementFromPoint(x, y);
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
      // coperto da un altro elemento: accettalo solo se un altro punto è libero
      let ok = [[.2, .2], [.8, .8], [.2, .8], [.8, .2]].some(([fx, fy]) => { let h = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); return h && (h === el || el.contains(h)) });
      if (!ok) return false;
    }
  }
  return true;
}
function candidates() {
  let root = modalRoot() || document.body;
  let list = new Set([...root.querySelectorAll(FOCUSABLE)]);
  // elementi cliccabili senza ruolo (div con cursor:pointer), solo il più esterno
  for (let el of root.querySelectorAll('div,li,span,label,img,figure,article,section,svg,g')) {
    if (el.closest(FOCUSABLE)) continue;
    let cs = getComputedStyle(el); if (cs.cursor !== 'pointer') continue;
    let par = el.parentElement; if (par && getComputedStyle(par).cursor === 'pointer') continue;
    list.add(el);
  }
  return [...list].filter(el => !el.closest('#spSfxControls') && !(el.parentElement?.closest(FOCUSABLE) && el.matches('[tabindex],[role=button]') === false) && usable(el) && !el.querySelector('button,a[href],input,select'));
}
function sigOf(el) {
  let a = [el.tagName, el.id];
  for (let at of el.attributes) if (at.name.startsWith('data-') && at.name !== 'data-gp') a.push(at.name + '=' + at.value);
  a.push((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40));
  return a.join('|');
}
function clearFocus() { focusEl?.classList.remove('gp-focus'); focusEl = null; focusSig = null }
function setFocus(el, scroll = true) {
  if (focusEl && focusEl !== el) focusEl.classList.remove('gp-focus');
  focusEl = el; focusSig = sigOf(el); el.classList.add('gp-focus');
  if (!el.matches('input,select,textarea,button,a[href],[tabindex]')) el.setAttribute('tabindex', '-1');
  if (document.activeElement !== el && !el.matches('input[type=text],input:not([type]),textarea,input[type=search]')) { try { el.focus({ preventScroll: true }) } catch { } }
  else if (document.activeElement && document.activeElement !== el && document.activeElement.matches?.('input,textarea')) document.activeElement.blur();
  if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  let r = el.getBoundingClientRect(); focusRect = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
function bestDefault(list) {
  let inView = list.filter(el => { let r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight });
  let pool = inView.length ? inView : list; if (!pool.length) return null;
  let score = el => { let r = el.getBoundingClientRect(), s = Math.min(r.width * r.height, 160000); if (/primary|cta|main|ready|start|go\b/i.test(el.className + ' ' + el.id)) s *= 2.5; if (el.matches('input,select,textarea,a')) s *= .35; if (el.matches('header *')) s *= .2; return s };
  return pool.reduce((a, b) => score(b) > score(a) ? b : a);
}
function refreshFocus() {
  if (focusEl && focusEl.isConnected && usable(focusEl)) { if (!focusEl.classList.contains('gp-focus')) focusEl.classList.add('gp-focus'); let r = focusEl.getBoundingClientRect(); focusRect = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; return }
  if (!focusSig) return;
  let list = candidates(), same = list.find(el => sigOf(el) === focusSig);
  if (same) { setFocus(same, false); return }
  if (!list.length) { focusEl?.classList.remove('gp-focus'); focusEl = null; return }
  let near = focusRect ? list.reduce((a, b) => dist(b) < dist(a) ? b : a) : bestDefault(list);
  function dist(el) { let r = el.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - focusRect.x, r.top + r.height / 2 - focusRect.y) }
  setFocus(near, false);
}
function move(dx, dy) {
  let list = candidates();
  if (!focusEl || !list.includes(focusEl)) { let d = bestDefault(list); if (d) setFocus(d); return }
  let a = focusEl.getBoundingClientRect(), best = null, bs = Infinity;
  for (let el of list) {
    if (el === focusEl || focusEl.contains(el)) continue;
    let b = el.getBoundingClientRect();
    // distanza tra i bordi nella direzione richiesta e sovrapposizione sull'asse ortogonale
    let main, ortho, overlap;
    if (dx) {
      main = dx > 0 ? b.left - a.right : a.left - b.right;
      if (dx > 0 ? b.left + b.width / 2 <= a.left + a.width / 2 + 1 : b.left + b.width / 2 >= a.left + a.width / 2 - 1) continue;
      overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      ortho = Math.abs((b.top + b.height / 2) - (a.top + a.height / 2));
    } else {
      main = dy > 0 ? b.top - a.bottom : a.top - b.bottom;
      if (dy > 0 ? b.top + b.height / 2 <= a.top + a.height / 2 + 1 : b.top + b.height / 2 >= a.top + a.height / 2 - 1) continue;
      overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      ortho = Math.abs((b.left + b.width / 2) - (a.left + a.width / 2));
    }
    let s = Math.max(-20, main) + ortho * (overlap > 0 ? .35 : 2.2) + (overlap > 0 ? 0 : 60);
    if (s < bs) { bs = s; best = el }
  }
  if (best) setFocus(best);
  else if (dy) window.scrollBy({ top: dy * innerHeight * .4, behavior: 'smooth' });
}
function adjustValue(el, d) {
  if (el.matches('input[type=range]')) {
    let step = +el.step || 1, span = (+el.max || 100) - (+el.min || 0); if (step < span / 25) step = span / 20;
    el.value = String(Math.min(+el.max || 100, Math.max(+el.min || 0, +el.value + d * step)));
  } else if (el.matches('select')) {
    let n = el.options.length; if (!n) return; let i = el.selectedIndex;
    do { i = (i + d + n) % n } while (el.options[i].disabled && i !== el.selectedIndex);
    el.selectedIndex = i;
  } else return false;
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}
function activate(el) {
  if (el.matches('input[type=text],input:not([type]),input[type=search],input[type=number],input[type=email],textarea')) {
    // Sull'Xbox mettere il focus su un campo apre la tastiera a schermo.
    el.focus(); el.click?.(); return;
  }
  if (el.matches('select')) { adjustValue(el, 1); return }
  if (el.matches('input[type=range]')) return;
  let enter = sendKey('keydown', 'Enter', el); sendKey('keyup', 'Enter', el);
  if (enter.defaultPrevented) return;
  let r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  let o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, pointerId: 41, pointerType: 'mouse', isPrimary: true, view: window };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 })); el.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
  el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('mouseup', o));
  if (el.isConnected) el.click();
}
const BACK_RE = /^(✕|×|x|chiudi|annulla|indietro|torna( indietro)?|← ?.*|‹ ?.*|esci dal negozio|non ora|salta)$/i;
function goBack() {
  sendKey('keydown', 'Escape'); sendKey('keyup', 'Escape');
  let root = modalRoot() || document.body;
  let btn = [...root.querySelectorAll('button,a[href],[role=button]')].find(b => usable(b) && (BACK_RE.test((b.textContent || '').trim()) || /chiudi|indietro|annulla/i.test(b.getAttribute('aria-label') || '')));
  if (btn) { activate(btn); return true }
  return false;
}

// ---------- mirino virtuale (minigiochi che si giocano col puntatore) ----------
function pointerEvt(type, extra = {}) {
  let o = { bubbles: true, cancelable: true, composed: true, clientX: ptr.x, clientY: ptr.y, button: 0, buttons: ptr.down ? 1 : 0, pointerId: 42, pointerType: 'mouse', isPrimary: true, view: window, ...extra };
  let t = ptr.down && ptr.target?.isConnected ? ptr.target : document.elementFromPoint(ptr.x, ptr.y);
  if (!t) return;
  t.dispatchEvent(new PointerEvent(type, o));
  let mt = { pointerdown: 'mousedown', pointermove: 'mousemove', pointerup: 'mouseup' }[type]; if (mt) t.dispatchEvent(new MouseEvent(mt, o));
  return t;
}
function pointerDown() { ptr.down = true; ptr.target = null; ptr.target = pointerEvt('pointerdown', { buttons: 1 }); reticle.classList.add('down') }
function pointerUp() { if (!ptr.down) return; pointerEvt('pointerup', { buttons: 0 }); ptr.down = false; ptr.target = null; reticle.classList.remove('down') }
function stepPointer(s, dt, area) {
  if (!ptr.on) {
    let r = area?.getBoundingClientRect?.() || { left: 0, top: 0, width: innerWidth, height: innerHeight };
    ptr.x = r.left + r.width / 2; ptr.y = r.top + r.height / 2; ptr.on = true;
  }
  let x = s.ax[0], y = s.ax[1]; if (Math.abs(s.ax[2]) > Math.abs(x)) x = s.ax[2]; if (Math.abs(s.ax[3]) > Math.abs(y)) y = s.ax[3];
  x += (pressed(s, 15) ? 1 : 0) - (pressed(s, 14) ? 1 : 0); y += (pressed(s, 13) ? 1 : 0) - (pressed(s, 12) ? 1 : 0);
  let m = Math.hypot(x, y);
  if (m > .14) {
    let k = Math.min(1, (m - .14) / .86) ** 1.6, sp = 160 + 820 * k, fine = pressed(s, BTN.lb) || pressed(s, BTN.lt) ? .35 : 1;
    ptr.x = Math.min(innerWidth - 2, Math.max(2, ptr.x + x / m * sp * dt * fine)); ptr.y = Math.min(innerHeight - 2, Math.max(2, ptr.y + y / m * sp * dt * fine));
    pointerEvt('pointermove');
  }
  reticle.style.display = 'block'; reticle.style.transform = `translate(${ptr.x}px,${ptr.y}px)`;
}

// ---------- icone dei tasti ----------
const KBD_NAMES = { 'SPAZIO': 'Space', 'SPACE': 'Space', '␣': 'Space', 'INVIO': 'Enter', 'ENTER': 'Enter', 'ESC': 'Escape', 'E': 'KeyE', 'Q': 'KeyQ', 'F': 'KeyF', 'J': 'KeyJ', 'K': 'KeyK', 'X': 'KeyX', '1': 'Digit1', '2': 'Digit2', 'W': 'move', 'A': 'move', 'S': 'move', 'D': 'move', '←': 'move', '→': 'move', '↑': 'move', '↓': 'move', 'WASD': 'move', 'FRECCE': 'move' };
function iconFor(text, prof) {
  let name = KBD_NAMES[text.trim().toUpperCase()]; if (!name) return null;
  let p = prof?.p;
  if (name === 'move') {
    if (!p) return gpIcon('ls');
    let code = { '←': 'ArrowLeft', 'A': 'ArrowLeft', '→': 'ArrowRight', 'D': 'ArrowRight', '↑': 'ArrowUp', 'W': 'ArrowUp', '↓': 'ArrowDown', 'S': 'ArrowDown' }[text.trim().toUpperCase()];
    let b = code && Object.entries(p.btn).find(([k, c]) => c === code && BTN[k] !== undefined);
    if (b && !p.move) return gpIcon(b[0]);
    if (p.move === 'x' && code === 'ArrowDown') { let bb = Object.entries(p.btn).find(([k, c]) => c === code && BTN[k] !== undefined); if (bb) return gpIcon(bb[0]) }
    return gpIcon(p.move ? 'ls' : 'dpad');
  }
  if (!p) return name === 'Space' ? gpIcon('a') : null;
  let hit = Object.entries(p.btn).find(([k, c]) => c === name && BTN[k] !== undefined);
  if (!hit && name === 'KeyF') hit = Object.entries(p.btn).find(([k, c]) => c === 'KeyQ' && BTN[k] !== undefined);
  return hit ? gpIcon(hit[0]) : null;
}
function scanKbd(force) {
  let now = performance.now(); if (!force && now - lastKbdScan < 400) return; lastKbdScan = now;
  let prof = currentProfile();
  for (let k of document.querySelectorAll('kbd')) {
    if (k.closest('#gpHud')) continue;
    let orig = k.dataset.gpOrig ?? k.innerHTML;
    let txt = k.dataset.gpOrig !== undefined ? k.dataset.gpText : k.textContent;
    let icon = iconFor(txt, prof);
    if (!icon) { if (k.dataset.gp) { k.innerHTML = orig; delete k.dataset.gp; delete k.dataset.gpOrig } continue }
    if (k.dataset.gp === icon) continue;
    if (k.dataset.gpOrig === undefined) { k.dataset.gpOrig = orig; k.dataset.gpText = k.textContent }
    k.dataset.gp = icon; k.innerHTML = icon;
  }
  collapseKbd();
}
const SEP_RE = /^[\s,/+·]*(o|or|e)?[\s,/+·]*$/i;
function collapseKbd() {
  let parents = new Set([...document.querySelectorAll('kbd[data-gp]')].map(k => k.parentElement));
  for (let par of parents) {
    let last = null, between = [];
    for (let n of [...par.childNodes]) {
      if (n.nodeType === 1 && n.tagName === 'KBD' && n.dataset.gp) {
        if (last && last.dataset.gp === n.dataset.gp && between.every(b => b.nodeType === 3 ? SEP_RE.test(b.textContent) : b.classList?.contains('gp-sep'))) {
          n.classList.add('gp-dup');
          for (let b of between) if (b.nodeType === 3 && b.textContent.trim()) { let sp = document.createElement('span'); sp.className = 'gp-sep'; b.replaceWith(sp); sp.appendChild(b) }
        } else last = n;
        between = [];
      } else if (n.nodeType === 1 && n.tagName === 'KBD') { last = null; between = [] }
      else between.push(n);
    }
  }
}
function restoreKbd() {
  for (let sp of document.querySelectorAll('.gp-sep')) sp.replaceWith(...sp.childNodes);
  for (let k of document.querySelectorAll('.gp-dup')) k.classList.remove('gp-dup'); for (let k of document.querySelectorAll('kbd[data-gp]')) { k.innerHTML = k.dataset.gpOrig; delete k.dataset.gp; delete k.dataset.gpOrig } }
function renderHud(prof, mode) {
  let items;
  if (mode === 'play') items = prof.p.hints;
  else if (mode === 'pointer') items = prof.p.hints;
  else items = [['dpad', 'Muoviti'], ['a', 'Scegli'], ['b', 'Indietro'], ['rs', 'Scorri']];
  let key = mode + ':' + (prof?.key || '');
  if (key === hudKey) return; hudKey = key;
  hud.classList.toggle('nav', mode === 'nav');
  hud.innerHTML = items.map(([b, t]) => `<span class="it">${gpIcon(b)}${t}</span>`).join('');
  hud.classList.add('show');
}

// ---------- ciclo principale ----------
let lastT = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  let dt = Math.min(.05, (t - lastT) / 1000); lastT = t;
  let s = readPads();
  if (!s) { if (active) { setActive(false); hud?.classList.remove('show'); hudKey = '' } prevBtns = []; return }
  let any = s.btn.some(Boolean) || s.ax.some(v => Math.abs(v) > .5);
  if (any) lastPadAt = t;
  if (!active) { if (!any) { prevBtns = s.btn.slice(); return } setActive(true); prevBtns = s.btn.slice(); if (!currentProfile()?.play) { let d = bestDefault(candidates()); if (d) setFocus(d) } showToast('🎮 Controller attivo: ' + 'croce o stick per muoverti, A per scegliere'); return }

  let prof = currentProfile();
  let mode = prof?.play ? (prof.p.move === 'pointer' ? 'pointer' : 'play') : prof?.key === 'tie' ? 'play' : 'nav';
  document.documentElement.classList.toggle('gp-play', mode !== 'nav');
  if (mode !== lastMode) { if (lastMode === 'play' || lastMode === 'pointer') releaseAll(); if (mode !== 'pointer') { ptr.on = false; reticle.style.display = 'none' } if (mode !== 'nav') { clearFocus(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.() } lastMode = mode }
  renderHud(prof, mode); scanKbd();

  if (mode === 'play' || mode === 'pointer') {
    let p = prof.p, want = new Set();
    if (mode === 'play' && p.move) {
      let d = dirOf(s);
      if (p.move === 'x') d.y = 0; if (p.move === 'y') d.x = 0;
      if (d.x < 0) want.add(ARROWS.left); if (d.x > 0) want.add(ARROWS.right);
      if (d.y < 0) want.add(ARROWS.up); if (d.y > 0) want.add(ARROWS.down);
    }
    for (let [b, code] of Object.entries(p.btn)) {
      if (code === 'pointer') continue;
      let i = BTN[b] ?? { up: 12, down: 13, left: 14, right: 15 }[b];
      if (i === undefined) continue;
      // Invio è un tocco singolo (razzi, palloncino): una pressione = un evento
      if (code === 'Enter') { if (edge(s, i)) { let tg = document.getElementById('rocketTap') || document.body; sendKey('keydown', 'Enter', tg); sendKey('keyup', 'Enter', tg) } continue }
      if (pressed(s, i)) want.add(code);
    }
    setHeld(want);
    if (mode === 'pointer') {
      let area = document.querySelector('#vegArena,#vegCanvas,.pf-world,[id^=pf-]') || null;
      stepPointer(s, dt, area);
      if (p.btn.a === 'pointer') { if (pressed(s, BTN.a) && !ptr.down) pointerDown(); else if (!pressed(s, BTN.a) && ptr.down) pointerUp() }
    }
    if (edge(s, BTN.view)) goBack();
  } else {
    refreshFocus();
    let d = dirOf(s), dir = d.x || d.y ? (Math.abs(d.x) >= Math.abs(d.y) && d.x ? 'x' + d.x : 'y' + d.y) : null;
    let range = focusEl?.matches('input[type=range],select');
    if (dir && (dir !== navRepeat.dir || t >= navRepeat.next)) {
      let first = dir !== navRepeat.dir;
      navRepeat = { dir, next: t + (first ? 380 : 130) };
      if (range && dir[0] === 'x') adjustValue(focusEl, +dir.slice(1));
      else move(dir[0] === 'x' ? +dir.slice(1) : 0, dir[0] === 'y' ? +dir.slice(1) : 0);
    } else if (!dir) navRepeat.dir = null;
    if (edge(s, BTN.a)) { if (focusEl && focusEl.isConnected) activate(focusEl); else { let dflt = bestDefault(candidates()); if (dflt) setFocus(dflt) } }
    if (edge(s, BTN.b)) { if (document.activeElement?.matches?.('input,textarea')) document.activeElement.blur(); else goBack() }
    if (edge(s, BTN.lb) && focusEl && adjustValue(focusEl, -1)) { }
    if (edge(s, BTN.rb) && focusEl && adjustValue(focusEl, 1)) { }
    // stick destro: scorre la pagina (o il riquadro scorrevole che contiene la selezione)
    let ry = Math.abs(s.ax[3]) > .25 ? s.ax[3] : 0, rx = Math.abs(s.ax[2]) > .25 ? s.ax[2] : 0;
    if (ry || rx) {
      let box = scrollParent(focusEl);
      (box || window).scrollBy(rx * 900 * dt, ry * 900 * dt);
    }
  }
  prevBtns = s.btn.slice();
}
function scrollParent(el) {
  for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) { let cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 4) return p }
  return null;
}

// Mouse, tocco o tastiera veri riportano le icone normali.
function humanInput(e) {
  if (!active || !e.isTrusted) return;
  if (e.type === 'pointermove' && e.pointerType === 'mouse' && Math.hypot(e.movementX || 0, e.movementY || 0) < 6) return;
  // Il browser dell'Xbox può trasformare il controller anche in frecce/Invio: quelli non contano.
  if (e.type === 'keydown' && document.activeElement?.matches?.('input,textarea,select')) return;
  if (e.type === 'keydown' && (/^Gamepad/.test(e.key || '') || performance.now() - lastPadAt < 400)) return;
  setActive(false); hud.classList.remove('show'); hudKey = ''; lastMode = '';
}

export function initGamepad(opts = {}) {
  if (started) return; started = true;
  if (opts.getState) getState = opts.getState;
  // Vecchio Edge per Xbox: senza questa riga il controller muove un cursore al posto della pagina.
  try { if ('gamepadInputEmulation' in navigator) navigator.gamepadInputEmulation = 'gamepad' } catch { }
  let go = () => { injectCss(); requestAnimationFrame(frame) };
  if (document.body) go(); else addEventListener('DOMContentLoaded', go);
  addEventListener('gamepadconnected', e => { injectCss(); showToast('🎮 ' + (/xbox|xinput|045e/i.test(e.gamepad.id) ? 'Controller Xbox' : 'Controller') + ' collegato: premi un tasto') });
  addEventListener('gamepaddisconnected', () => { if (!readPads()) { setActive(false); hud?.classList.remove('show'); hudKey = '' } });
  for (let t of ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel']) addEventListener(t, humanInput, { capture: true, passive: true });
  // Se il browser (Xbox) genera anche tasti veri dal controller, li fermiamo: il controller è già gestito qui.
  for (let t of ['keydown', 'keyup']) addEventListener(t, e => {
    if (active && e.isTrusted && performance.now() - lastPadAt < 150 && /^(Gamepad|Arrow|Enter$| $|Escape$)/.test(e.key || '') && !document.activeElement?.matches?.('input,textarea')) { e.preventDefault(); e.stopImmediatePropagation() }
  }, { capture: true });
}
export const gamepadActive = () => active;
// Per i test e per capire cosa succede dalla console.
window.__gpDebug = () => { let r = getState()?.room; return { active, mode: lastMode, held: [...held], stage: r?.mini?.stage, type: r?.mini?.type, phase: r?.phase, focus: focusEl ? sigOf(focusEl) : null } };
