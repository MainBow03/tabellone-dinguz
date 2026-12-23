// Star Party · Slittino a valanga
// Discesa sulla neve con lo slittino, in 3D: tutti partono dalla vetta del Monte Brinamoro e scendono verso il villaggio,
// mentre dietro di loro si stacca una valanga che accelera e travolge chi resta indietro. Lungo la pista ci sono
// trampolini (in aria puoi fare un TRICK che dà il turbo all'atterraggio), porte turbo, lastre di ghiaccio veloci,
// neve fresca che rallenta, alberi, rocce e pupazzi di neve. Due volte la pista si divide: una corsia è una
// scorciatoia ghiacciata con i crepacci (da saltare col trampolino o con un saltello), l'altra è più lenta ma sicura.
// Lungo la pista ci sono file di cubi oggetto ❓ (razzo, sci d'oro, tronco, triplo guscio, scudo, banana, fungo,
// doppio fungo, bomba, inchiostro): l'oggetto dipende dalla posizione, chi è indietro riceve quelli più forti.
// Vince chi taglia per primo il traguardo; chi viene travolto dalla valanga è fuori (più tardi vieni travolto,
// meglio ti classifichi). Dura al massimo 1:40, poi conta la distanza percorsa.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria). I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione
// crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad as sharedPad } from './touch-pad.js?v=3';

export const SLED_MS = 100000;
export const SLED_DT = 50;
const DT = SLED_DT, TICKS = SLED_MS / DT, H = DT / 1000;
const TOUR = 8000, GRACE = 4000, END_SHOW = 3000;
export const SL_LEN = 1250;
const SEG = 70, OFF = 90, BK = 8;
// Fisica (unità al secondo / tick)
const MAXS = 22, ICE_S = 27.5, DEEP_S = 12.5, BOOST_ADD = 9, LAT = 14, PR = .62, EDGE = 4.5;
const HOP_T = 9, RAMP_T = 22, JUMP_CD = 15, STUN_T = 16, FALL_T = 30, INV_T = 34, BOOST_T = 30, TRICK_BOOST = 26;
// Valanga: parte dietro la linea di partenza, accelera col tempo e non resta mai troppo lontana dall'ultimo.
const AV_START = -40, AV0 = 11, AV_ACC = .26, AV_MAX = 31, AV_GAP = 42;
const check = (v, msg) => { if (!v) throw Error(msg) };

// ---------------------------------------------------------------------------------------------
// Matematica deterministica
// ---------------------------------------------------------------------------------------------
const TAU = 6.283185307179586, PI = 3.141592653589793;
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const sm = t => t * t * (3 - 2 * t);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// Comando: 1 = sinistra, 2 = destra, 4 = SALTA / TRICK, 8 = pad poco inclinato (sterza piano), 16 = OGGETTO.
export const sledValidMask = m => Number.isInteger(m) && m >= 0 && m <= 31;
export function sledMaskFor(x, jump, item = false) {
  let m = 0;
  if (x < -.15) m = 1; else if (x > .15) m = 2;
  if (m && Math.abs(x) < .55) m |= 8;
  return m | (jump ? 4 : 0) | (item ? 16 : 0);
}

// Oggetti dei cubi ❓
export const SLED_ITEMS = {
  rocket: { icon: '🚀', name: 'Razzo', hint: 'insegue chi ti sta davanti' },
  skis: { icon: '🎿', name: 'Sci d’oro', hint: 'due trick in volo e super scatto' },
  log: { icon: '🪵', name: 'Tronco', hint: 'lascia un tronco dietro di te' },
  shell: { icon: '🟢', name: 'Triplo guscio', hint: 'tre gusci che rimbalzano', n: 3 },
  shield: { icon: '🛡️', name: 'Scudo', hint: '5 secondi intoccabile' },
  banana: { icon: '🍌', name: 'Banana', hint: 'lasciala dietro di te' },
  mush: { icon: '🍄', name: 'Fungo', hint: 'uno scatto' },
  dmush: { icon: '🍄', name: 'Doppio fungo', hint: 'due scatti', n: 2 },
  bomb: { icon: '💣', name: 'Bomba', hint: 'esplode dopo 3 secondi o se la calpestano' },
  ink: { icon: '🦑', name: 'Inchiostro', hint: 'macchia lo schermo di chi ti sta davanti' }
};
const ITEM_TABLE = [
  [['banana', 3], ['shell', 3], ['log', 3], ['shield', 2], ['mush', 1], ['bomb', 1]],
  [['shell', 2], ['mush', 2], ['bomb', 2], ['banana', 1], ['log', 1], ['ink', 2], ['dmush', 1], ['skis', 1], ['shield', 1]],
  [['rocket', 3], ['dmush', 3], ['skis', 3], ['ink', 2], ['mush', 2], ['bomb', 1], ['shell', 1]]
];
const SHIELD_T = 100, INK_T = 100, MUSH_T = 36, BOX_RESPAWN = 60, BOMB_FUSE = 60, BOOM_R = 3.6;

// ---------------------------------------------------------------------------------------------
// Pista: linea centrale morbida (punti di controllo + smoothstep), larghezza che dipende dai giocatori,
// due bivi con isola centrale. Tutti gli oggetti sono generati dal seme della partita.
// ---------------------------------------------------------------------------------------------
export const SLED_THEMES = [
  { name: 'Monte Brinamoro', icon: '🏔️' },
  { name: 'Bosco dell’Aurora', icon: '🌌' }
];
const courses = new Map();
export function sledCourse(key, n) {
  let ck = key + '|' + n, C = courses.get(ck); if (C) return C;
  let h = hash(String(key)), L = SL_LEN, HW = 10 + n * .7, IH = 5;
  let np = Math.ceil((L + OFF + 80) / SEG) + 3, P = [];
  for (let i = 0; i < np; i++) P.push(i < 3 ? 0 : clampN(P[i - 1] + (roll(h, i, 1) - .5) * 36, -30, 30));
  let a1 = 360 + Math.floor(roll(h, 2, 2) * 60), a2 = 820 + Math.floor(roll(h, 3, 2) * 60);
  let forks = [{ a: a1, b: a1 + 165, s: roll(h, 4, 2) < .5 ? -1 : 1 }, { a: a2, b: a2 + 165, s: roll(h, 5, 2) < .5 ? -1 : 1 }];
  let N = L + OFF + 70, cx = new Array(N), hw = new Array(N), ih = new Array(N);
  for (let k = 0; k < N; k++) {
    let y = k - OFF, q = (y + OFF) / SEG, i = Math.floor(q), f = q - i;
    cx[k] = P[i] + (P[i + 1] - P[i]) * sm(f);
    let e = 0;
    for (let F of forks) if (y > F.a && y < F.b) e = sm(clampN((y - F.a) / 28, 0, 1)) * sm(clampN((F.b - y) / 28, 0, 1));
    hw[k] = HW + e * (IH + HW * .18); ih[k] = e * IH;
  }
  C = { key, n, L, HW, IH, cx, hw, ih, forks, theme: (h >>> 5) % SLED_THEMES.length, obs: [], ramps: [], gates: [], pads: [], crevs: [] };
  let T = y => trkAt(C, y);
  const obs = (k, x, y) => C.obs.push({ k, x, y, r: k === 'tree' ? 1.05 : k === 'rock' ? .95 : k === 'snowman' ? .8 : .45, w: k === 'log' ? 3.1 : 0, tall: k === 'tree' ? 1 : 0, i: C.obs.length });
  const inFork = y => forks.some(F => y > F.a - 18 && y < F.b + 18);
  // file di oggetti sulla pista normale
  let k = 0;
  for (let y = 46; y < L - 36; y += 24, k++) {
    if (inFork(y) || inFork(y + 20)) continue;
    let t = T(y), pat = Math.floor(roll(h, k, 11) * 10), R = j => roll(h, k, 20 + j), span = t.hw - 1.6;
    if (pat <= 2) {
      let c = 2 + Math.floor(R(0) * 2) + (n > 5 ? 1 : 0);
      for (let j = 0; j < c; j++) { let yy = y + R(j * 3 + 1) * 14, tt = T(yy), kk = R(j * 3 + 2); obs(kk < .4 ? 'rock' : kk < .75 ? 'snowman' : 'tree', tt.cx + (R(j * 3 + 3) * 2 - 1) * span, yy) }
    } else if (pat === 3) {
      let u = (R(1) * 2 - 1) * (t.hw - 4);
      C.ramps.push({ x: t.cx + u, y, w: 2.3 });
      let yy = y + 9, tt = T(yy); obs('tree', tt.cx + u + (R(2) < .5 ? -1 : 1) * 1.2, yy); obs('rock', tt.cx - u * .8 + (R(3) - .5) * 4, y + 15);
    } else if (pat === 4) {
      let u = (R(1) * 2 - 1) * (t.hw - 4);
      C.gates.push({ x: t.cx + u, y, w: 2.5 });
      let tt = T(y + 12); obs(R(2) < .5 ? 'snowman' : 'rock', tt.cx - u * .6, y + 12);
    } else if (pat === 5) {
      let u = (R(1) * 2 - 1) * (t.hw - 4.5);
      obs('log', t.cx + u, y);
      let tt = T(y + 13); obs('rock', tt.cx - u * .7 + (R(2) - .5) * 3, y + 13);
    } else if (pat === 6) {
      C.pads.push({ k: 'ice', y0: y - 2, y1: y + 18, u: (R(1) - .5) * t.hw * .5, w: t.hw * .55 });
      let tt = T(y + 20); C.gates.push({ x: tt.cx + (R(2) - .5) * t.hw * .6, y: y + 20, w: 2.5 });
    } else if (pat === 7) {
      let side = R(1) < .5 ? -1 : 1;
      C.pads.push({ k: 'deep', y0: y, y1: y + 12, u: side * t.hw * .45, w: t.hw * .5 });
      let tt = T(y + 6); obs('rock', tt.cx - side * t.hw * .35, y + 6);
    } else if (pat === 8) {
      let s0 = R(1) < .5 ? -1 : 1;
      for (let j = 0; j < 3; j++) { let yy = y + j * 7, tt = T(yy); obs('tree', tt.cx + (j % 2 ? -s0 : s0) * tt.hw * (.35 + R(j + 2) * .2), yy) }
    } else {
      let u0 = (R(1) * 2 - 1) * (t.hw - 6);
      for (let j = -1; j <= 1; j++) obs('snowman', t.cx + u0 + j * 3.3, y + j * .8);
    }
  }
  // bivi: da una parte la scorciatoia ghiacciata con i crepacci, dall'altra la corsia lenta ma sicura
  forks.forEach((F, fi) => {
    let laneU = IH + HW * .59, lw = HW * .59 - .3, s = F.s, R = j => roll(h, fi + 70, j);
    let lc = y => T(y).cx + s * laneU, oc = y => T(y).cx - s * laneU;
    // scorciatoia
    C.pads.push({ k: 'ice', y0: F.a + 32, y1: F.a + 56, u: s * laneU, w: lw });
    C.ramps.push({ x: lc(F.a + 58), y: F.a + 58, w: 2.6, fork: fi });
    C.crevs.push({ y0: F.a + 62, y1: F.a + 66.5, u: s * laneU, w: lw + .4 });
    C.pads.push({ k: 'ice', y0: F.a + 70, y1: F.a + 100, u: s * laneU, w: lw });
    C.ramps.push({ x: lc(F.a + 104) + (R(1) - .5) * 3, y: F.a + 104, w: 2.6, fork: fi });
    C.crevs.push({ y0: F.a + 108, y1: F.a + 112.5, u: s * laneU, w: lw + .4 });
    C.gates.push({ x: lc(F.b - 40), y: F.b - 40, w: 2.6 });
    // corsia sicura
    C.pads.push({ k: 'deep', y0: F.a + 44, y1: F.a + 64, u: -s * laneU, w: lw + .4 });
    obs('rock', oc(F.a + 78) + (R(2) - .5) * lw, F.a + 78);
    obs('snowman', oc(F.a + 92) - (R(2) - .5) * lw, F.a + 92);
    C.pads.push({ k: 'deep', y0: F.a + 104, y1: F.a + 116, u: -s * laneU + (R(3) < .5 ? -1 : 1) * lw * .45, w: lw * .6 });
    obs('tree', oc(F.a + 126) + (R(4) - .5) * lw, F.a + 126);
    // porta turbo all'ingresso per invogliare a scegliere
    C.gates.push({ x: T(F.a - 6).cx + s * 3, y: F.a - 6, w: 2.4 });
  });
  // file di cubi oggetto ❓ (5 per fila, evitano l'isola dei bivi)
  C.boxes = [];
  for (let y = 70, j = 0; y < L - 60; y += 92, j++) {
    let t = T(y);
    for (let k = -2; k <= 2; k++) { let x = t.cx + k / 2 * (t.hw - 2); if (t.ih > .4 && absN(x - t.cx) < t.ih + 1.2) continue; C.boxes.push({ x, y: y + (roll(h, j, 90 + k) - .5) * 1.2, i: C.boxes.length }) }
  }
  const bucket = list => { let b = []; for (let o of list) { let lo = Math.floor(((o.y0 ?? o.y) - 4) / BK), hi = Math.floor(((o.y1 ?? o.y) + 4) / BK); for (let j = lo; j <= hi; j++) { if (j < -20) continue; (b[j + 20] ||= []).push(o) } } return b };
  C.bObs = bucket(C.obs); C.bRamps = bucket(C.ramps); C.bGates = bucket(C.gates); C.bPads = bucket(C.pads); C.bCrevs = bucket(C.crevs); C.bBoxes = bucket(C.boxes);
  if (courses.size > 8) courses.clear(); courses.set(ck, C);
  return C;
}
const TR = { cx: 0, hw: 0, ih: 0 };
export function trkAt(C, y, out = { cx: 0, hw: 0, ih: 0 }) {
  let q = clampN(y + OFF, 0, C.cx.length - 1.001), i = Math.floor(q), f = q - i;
  out.cx = C.cx[i] + (C.cx[i + 1] - C.cx[i]) * f; out.hw = C.hw[i] + (C.hw[i + 1] - C.hw[i]) * f; out.ih = C.ih[i] + (C.ih[i + 1] - C.ih[i]) * f;
  return out;
}
function near(b, y0, y1, fn) { let seen = null; for (let j = Math.floor(y0 / BK); j <= Math.floor(y1 / BK); j++) { let l = b[j + 20]; if (!l) continue; for (let o of l) { if (l.length && seen?.has(o)) continue; (seen ||= new Set()).add(o); if (fn(o) === true) return true } } return false }
function padAt(C, x, y) { let k = ''; near(C.bPads, y, y, p => { if (y >= p.y0 && y <= p.y1 && absN(x - trkAt(C, y, TR).cx - p.u) <= p.w) { k = p.k; return true } }); return k }
export function sledForkAt(C, y) { for (let i = 0; i < C.forks.length; i++) { let F = C.forks[i]; if (y > F.a + 14 && y < F.b - 14) return i } return -1 }

function ids(r) { return r.mini.sledIds || r.order }
function courseOf(r) { return sledCourse(r.mini.crownKey || 'x', ids(r).length) }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }

function initial(r) {
  let list = ids(r), n = list.length, seed = hash(r.mini.crownKey || 'x'), C = courseOf(r);
  let s = { tick: 0, seed, end: 0, av: AV_START, avV: AV0, ev: [], evn: 0, fins: 0, outs: 0, brk: {}, boxT: {}, objs: [], on: 0 };
  s.players = list.map((id, i) => {
    let x = C.cx[OFF] + (i - (n - 1) / 2) * Math.min(2.6, (C.HW * 2 - 3) / Math.max(1, n - 1));
    return { id, i, x, y: -2 - (i % 2) * 1.2, vx: 0, sp: 0, air: 0, airMax: 0, airK: 0, trick: 0, tricks: 0, jcd: 0, stun: 0, inv: 0, boost: 0, out: 0, fin: 0, place: 0, mask: 0, prev: 0, last: 0, crashes: 0, gates: 0, ramps: 0, falls: 0, skill: skillOf(r, id), goal: x, cmd: null, daze: 0, sc: 0, fk: 0, item: '', ic: 0, hold: 0, shieldT: 0, inkT: 0, gold: 0, hits: 0, used: 0 };
  });
  return s;
}
function ev(s, k, p, x, y, o = -1) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', x: x ?? p?.x ?? 0, y: y ?? p?.y ?? 0, o }); if (s.ev.length > 60) s.ev.splice(0, s.ev.length - 60) }

// CPU: guarda avanti 26 unità, valuta 13 traiettorie (ostacoli, trampolini, porte, neve fresca, crepacci, bivi)
// e salta quando un ostacolo basso o un crepaccio è troppo vicino per sterzare.
function cpuCmd(r, s, C, p, t) {
  let prev = p.cmd || { dir: 0, k: 1, jump: false };
  if (p.daze > t) return { dir: prev.dir, k: prev.k, jump: false };
  if (roll(s.seed, t, p.i + 40) < (1 - p.skill) * .035) { p.daze = t + 5 + Math.floor(roll(s.seed, t, p.i + 41) * 10); return { dir: prev.dir, k: prev.k, jump: false } }
  let ya = p.y + 2, yb = p.y + 22 + p.skill * 6, ta = trkAt(C, p.y + 12, { cx: 0, hw: 0, ih: 0 });
  let fi = sledForkAt(C, p.y + 14), want = fi >= 0 ? roll(s.seed, fi + 300, p.i) < .2 + .65 * p.skill : false;
  if ((t + p.i) % 3 === 0 || !p.cmd) {
    let lo = ta.cx - ta.hw + 1.3, hi = ta.cx + ta.hw - 1.3, best = -1e9, bx = p.goal;
    for (let j = 0; j <= 13; j++) {
      let c = j === 13 ? p.goal : lo + (hi - lo) * j / 12, sc = -absN(c - p.x) * .12 - absN(c - p.goal) * .05;
      if (ta.ih > 0 && absN(c - ta.cx) < ta.ih + 1.3) sc -= 60;
      if (fi >= 0) { let side = c > ta.cx ? 1 : -1; sc += side === C.forks[fi].s ? (want ? 9 : -9) : 0 }
      near(C.bObs, ya, yb, o => { if (s.brk[o.i]) return; let dy = o.y - p.y; if (dy < 1.5 || dy > yb - p.y) return; let rr = o.r + o.w + 1.35; if (absN(c - o.x) < rr) sc -= (o.tall ? 15 : 10) * (1.25 - dy / 30) });
      near(C.bRamps, ya, yb, o => { let dy = o.y - p.y; if (dy > 1 && dy < 24 && absN(c - o.x) < o.w * .8) sc += (o.fork !== undefined ? 14 : 6) * (.4 + p.skill) });
      near(C.bGates, ya, yb, o => { let dy = o.y - p.y; if (dy > 1 && dy < 24 && absN(c - o.x) < o.w * .8) sc += 6 * (.3 + p.skill) });
      near(C.bPads, ya, yb, o => { let my = clampN(p.y + 10, o.y0, o.y1), xc = trkAt(C, my, TR).cx + o.u; if (absN(c - xc) < o.w) sc += o.k === 'deep' ? -7 : 2 });
      near(C.bCrevs, ya, yb, o => { let xc = trkAt(C, o.y0, TR).cx + o.u; if (absN(c - xc) < o.w) { let ok = C.ramps.some(q => q.y < o.y0 && q.y > o.y0 - 8 && absN(c - q.x) < q.w * .8); if (!ok) sc -= 12 * p.skill } });
      if (!p.item) near(C.bBoxes, ya, yb, o => { let dy = o.y - p.y; if (dy > 2 && dy < 22 && absN(c - o.x) < 1.2 && !(s.boxT[o.i] && s.tick - s.boxT[o.i] < BOX_RESPAWN)) sc += 4 * (.3 + p.skill) });
      for (let o of s.objs) { if (o.k !== 'banana' && o.k !== 'log' && o.k !== 'bomb') continue; let dy = o.y - p.y; if (dy > 1.5 && dy < 18 && absN(c - o.x) < (o.k === 'log' ? 3.2 : o.k === 'bomb' ? 4 : 1.6)) sc -= 9 * p.skill }
      if (absN(c - trkAt(C, p.y + 12, TR).cx) > ta.hw) sc -= 6;
      if (sc > best) { best = sc; bx = c }
    }
    p.goal = bx;
  }
  let d = p.goal - p.x, dir = absN(d) < .35 ? 0 : d > 0 ? 1 : -1, k = absN(d) < 1.4 ? .5 : 1, jump = false;
  if (!p.air && t >= p.jcd && p.stun <= t) {
    let need = near(C.bObs, p.y + 1, p.y + 5, o => { if (s.brk[o.i] || o.tall) return; let dy = o.y - p.y; if (dy > 1.4 && dy < 4.2 && absN(p.x - o.x) < o.r + o.w + PR + .2) return true });
    if (!need) need = near(C.bCrevs, p.y, p.y + 5, o => { let dy = o.y0 - p.y; if (dy > .4 && dy < 3.2 && absN(p.x - trkAt(C, o.y0, TR).cx - o.u) < o.w) return true });
    if (need && roll(s.seed, t, p.i + 60) < .25 + .65 * p.skill) jump = true;
  } else if (p.air > 3 && p.airK === 2 && !p.trick && p.air < p.airMax - 3 && roll(s.seed, t, p.i + 61) < .08 + .2 * p.skill) jump = true;
  let item = false;
  if (p.item && t - p.hold > 16 + (1 - p.skill) * 40 && p.stun <= t && roll(s.seed, t, p.i + 80) < .35) {
    let ahead = s.players.filter(q => q !== p && !q.out && !q.fin && q.y > p.y), behind = s.players.filter(q => q !== p && !q.out && !q.fin && q.y < p.y && q.y > p.y - 14);
    let k2 = p.item, wait = t - p.hold;
    if (k2 === 'rocket' || k2 === 'ink') item = ahead.length > 0 || wait > 160;
    else if (k2 === 'shell') item = ahead.some(q => q.y - p.y < 28 && absN(q.x - p.x) < 2.6) || wait > 220;
    else if (k2 === 'banana' || k2 === 'log') item = behind.length > 0 || wait > 170;
    else if (k2 === 'bomb') item = ahead.some(q => q.y - p.y > 5 && q.y - p.y < 24) || wait > 220;
    else if (k2 === 'shield') item = s.objs.some(o => (o.k === 'shell' || o.k === 'rocket') && absN(o.y - p.y) < 12) || wait > 80;
    else item = !p.air;
  }
  p.cmd = { dir, k, jump, item };
  return p.cmd;
}

function crash(s, p, t, dx, o) {
  if (p.shieldT > t) return;
  p.stun = t + STUN_T; p.inv = t + INV_T; p.sp = 4; p.vx = (dx >= 0 ? 1 : -1) * 7; p.crashes++; p.boost = 0;
  ev(s, 'crash', p, p.x, p.y, o ? o.i : -1);
}
// ---------------------------------------------------------------------------------------------
// Oggetti
// ---------------------------------------------------------------------------------------------
function rankOf(s, p) { let a = 0, n = 0; for (let q of s.players) { if (q.out || q.fin || q === p) continue; n++; if (q.y > p.y) a++ } return n ? a / n : 0 }
function pickItem(s, p, t) {
  let f = rankOf(s, p), tab = ITEM_TABLE[f < .34 ? 0 : f < .67 ? 1 : 2], tot = 0; for (let [, w] of tab) tot += w;
  let x = roll(s.seed, t, p.i + 500) * tot; for (let [k, w] of tab) { x -= w; if (x < 0) return k } return tab[0][0];
}
function hitBy(s, p, t, kind, stunT) {
  if (p.out || p.fin) return false;
  if (p.shieldT > t) { ev(s, 'block', p); return true }
  p.stun = t + stunT; p.inv = t + stunT + 14; p.sp = Math.min(p.sp, 4); p.vx = 0; p.boost = 0; p.hits++; p.trick = 0;
  ev(s, 'hit', p, p.x, p.y, kind === 'rocket' ? 1 : kind === 'shell' ? 2 : kind === 'banana' ? 3 : kind === 'log' ? 4 : 5);
  return true;
}
function useItem(s, C, p, t) {
  let k = p.item, ahead = s.players.filter(q => q !== p && !q.out && !q.fin && q.y > p.y).sort((a, b) => a.y - b.y);
  p.used++;
  if (k === 'mush' || k === 'dmush') { p.boost = Math.max(p.boost, t + MUSH_T); p.sp = Math.max(p.sp, MAXS + 6) }
  else if (k === 'shield') p.shieldT = t + SHIELD_T;
  else if (k === 'skis') { p.air = RAMP_T + 8; p.airMax = p.air; p.airK = 2; p.trick = 2; p.tricks += 2; p.gold = t + p.air; p.sp = Math.max(p.sp, 22) + 3 }
  else if (k === 'banana') s.objs.push({ n: ++s.on, k, x: p.x, y: p.y - 1.9, t0: t, own: p.id });
  else if (k === 'log') s.objs.push({ n: ++s.on, k, x: p.x, y: p.y - 2.6, w: 2.3, t0: t, own: p.id });
  else if (k === 'shell') s.objs.push({ n: ++s.on, k, x: p.x, y: p.y + 1.4, vx: p.vx * .4, vy: Math.max(p.sp, 12) + 15, b: 0, t0: t, own: p.id });
  else if (k === 'rocket') s.objs.push({ n: ++s.on, k, x: p.x, y: p.y + 1, tg: ahead[0]?.id || '', t0: t, own: p.id });
  else if (k === 'bomb') { let fw = ahead.length > 0; s.objs.push({ n: ++s.on, k, x: p.x, y: p.y + (fw ? 1 : -1), vx: p.vx * .3, vy: fw ? p.sp + 14 : 2, land: t + 12, fuse: t + BOMB_FUSE, t0: t, own: p.id, back: fw ? 0 : 1 }) }
  else if (k === 'ink') { let tg = ahead.length ? ahead : s.players.filter(q => q !== p && !q.out && !q.fin); for (let q of tg) { q.inkT = t + INK_T; ev(s, 'ink', q) } }
  ev(s, 'use', p, p.x, p.y, Object.keys(SLED_ITEMS).indexOf(k));
  if (--p.ic <= 0) { p.item = ''; p.ic = 0 }
}
function stepObjs(s, C, t) {
  let keep = [], tr = { cx: 0, hw: 0, ih: 0 }, live = s.players.filter(q => !q.out && !q.fin);
  for (let o of s.objs) {
    let dead = false;
    if (o.k === 'banana' || o.k === 'log') {
      if (t - o.t0 > 600) dead = true;
      else for (let q of live) {
        if (q.air || (q.id === o.own && t - o.t0 < 12)) continue;
        let dx = q.x - o.x, dy = q.y - o.y;
        if (o.k === 'banana' ? dx * dx + dy * dy < 1.1 * 1.1 : absN(dx) < o.w + PR * .6 && absN(dy) < .8) { hitBy(s, q, t, o.k, o.k === 'banana' ? 14 : 16); dead = true; break }
      }
    } else if (o.k === 'shell') {
      o.x += o.vx * H; o.y += o.vy * H; trkAt(C, o.y, tr);
      let rel = o.x - tr.cx;
      if (absN(rel) > tr.hw + 1) { o.x = tr.cx + (rel > 0 ? 1 : -1) * (tr.hw + 1); o.vx = -(o.vx || (rel > 0 ? 4 : -4)) ; o.b++; ev(s, 'bounce', null, o.x, o.y) }
      if (tr.ih > .4 && absN(rel) < tr.ih + .3) { o.x = tr.cx + (rel >= 0 ? 1 : -1) * (tr.ih + .3); o.vx = (rel >= 0 ? 1 : -1) * Math.max(3, absN(o.vx)); o.b++ }
      if (o.b > 5 || t - o.t0 > 90) dead = true;
      if (!dead) near(C.bObs, o.y - 1, o.y + 1, b => { if (s.brk[b.i]) return; let dx = o.x - b.x, dy = o.y - b.y; if (b.k === 'log' ? absN(dx) < b.w && absN(dy) < .6 : dx * dx + dy * dy < (b.r + .4) * (b.r + .4)) { dead = true; ev(s, 'pop', null, o.x, o.y); return true } });
      if (!dead) for (let q of live) { if ((q.id === o.own && t - o.t0 < 14) || (q.air && q.airK === 2)) continue; let dx = q.x - o.x, dy = q.y - o.y; if (dx * dx + dy * dy < 1.2 * 1.2) { hitBy(s, q, t, 'shell', 18); dead = true; break } }
    } else if (o.k === 'rocket') {
      let tg = live.find(q => q.id === o.tg), sp = 40 * H;
      if (tg) { let dx = tg.x - o.x, dy = tg.y - o.y; o.x += clampN(dx, -sp * .6, sp * .6); o.y += clampN(dy, -sp, sp); if (absN(dx) < 1.2 && absN(dy) < 1.4) { hitBy(s, tg, t, 'rocket', 22); dead = true } }
      else o.y += sp;
      if (t - o.t0 > (tg ? 200 : 60)) dead = true;
    } else if (o.k === 'bomb') {
      if (t < o.land) { o.x += o.vx * H; o.y += o.vy * H; trkAt(C, o.y, tr); o.x = clampN(o.x, tr.cx - tr.hw, tr.cx + tr.hw) }
      let boom = t >= o.fuse || (t > o.land + 2 && live.some(q => !q.air && (q.x - o.x) * (q.x - o.x) + (q.y - o.y) * (q.y - o.y) < 1.2 * 1.2));
      if (boom) { ev(s, 'boom', null, o.x, o.y); for (let q of live) { let dx = q.x - o.x, dy = q.y - o.y; if (dx * dx + dy * dy < BOOM_R * BOOM_R) hitBy(s, q, t, 'bomb', 20) } dead = true }
    }
    if (!dead) keep.push(o);
  }
  s.objs = keep;
}

function step(r, s, C, maps) {
  if (s.end) return;
  let t = ++s.tick, n = s.players.length, tr = { cx: 0, hw: 0, ih: 0 };
  // valanga
  let tail = Infinity; for (let p of s.players) if (!p.out && !p.fin && p.y < tail) tail = p.y;
  if (tail === Infinity) tail = s.av;
  let base = Math.min(AV_MAX, AV0 + AV_ACC * t * H), gap = tail - s.av;
  s.avV = base + (gap > AV_GAP ? (gap - AV_GAP) * .3 : 0); s.av += s.avV * H;
  for (let p of s.players) {
    if (p.out) continue;
    if (p.fin) { p.y += p.sp * H; p.sp *= .95; p.vx *= .9; p.x += p.vx * H; continue }
    let cmd = maps.get(p.id)?.get(t);
    if (cmd !== undefined) { p.mask = cmd; p.last = t }
    let dir = 0, k = 1, jump = false, use = false;
    if (cpuAt(r, p.id, t)) { let c = cpuCmd(r, s, C, p, t); dir = c.dir; k = c.k; jump = c.jump; use = c.item }
    else {
      if (t - p.last > 40) p.mask = 0;
      dir = (p.mask & 2 ? 1 : 0) - (p.mask & 1 ? 1 : 0); if (p.mask & 8) k = .5;
      jump = !!(p.mask & 4) && !(p.prev & 4); use = !!(p.mask & 16) && !(p.prev & 16);
      p.prev = p.mask;
    }
    trkAt(C, p.y, tr);
    let pad = padAt(C, p.x, p.y), off = absN(p.x - tr.cx) > tr.hw, ice = pad === 'ice' && !off, deep = pad === 'deep' || off;
    p.sc = ice ? 1 : deep ? 2 : 0;
    let stun = p.stun > t, target = stun ? 3 : ice ? ICE_S : deep ? DEEP_S : MAXS;
    if (p.boost > t && !stun) target += BOOST_ADD;
    if (use && p.item && !stun) useItem(s, C, p, t);
    if (!p.air) p.sp += (target - p.sp) * (target > p.sp ? (ice ? .04 : .05) : .1);
    let lat = stun ? 0 : dir * k * LAT, resp = p.air ? .07 : ice ? .07 : .28;
    p.vx += (lat - p.vx) * resp;
    if (!p.air && !stun && absN(p.vx) > 10) p.sp -= .03;
    let y0 = p.y;
    p.x += p.vx * H; p.y += p.sp * H;
    trkAt(C, p.y, tr);
    let rel = p.x - tr.cx;
    if (tr.ih > .4 && absN(rel) < tr.ih + PR) { let sd = rel > 0 ? 1 : rel < 0 ? -1 : (p.i % 2 ? 1 : -1); p.x = tr.cx + sd * (tr.ih + PR); if (p.vx * sd < 0) p.vx = 0; p.sp *= .985 }
    if (absN(rel) > tr.hw + EDGE) { p.x = tr.cx + (rel > 0 ? 1 : -1) * (tr.hw + EDGE); p.vx = 0; p.sp *= .97 }
    // aria
    if (p.air > 0) {
      p.air--;
      if (!p.air) { if (p.trick) { p.boost = Math.max(p.boost, t + TRICK_BOOST * p.trick); ev(s, 'boost', p) } p.trick = 0; p.airK = 0; ev(s, 'land', p) }
    }
    if (jump && !p.air && t >= p.jcd && !stun) { p.air = HOP_T; p.airMax = HOP_T; p.airK = 1; p.jcd = t + JUMP_CD; ev(s, 'hop', p) }
    else if (jump && p.air > 3 && p.airK === 2 && !p.trick) { p.trick = 1; p.tricks++; ev(s, 'trick', p) }
    // trampolini, porte, crepacci, ostacoli
    if (!p.air && !stun) near(C.bRamps, y0 - 2, p.y + 2, o => {
      if (absN(p.x - o.x) < o.w && y0 <= o.y + 1.2 && p.y >= o.y - 1.2) { p.air = RAMP_T; p.airMax = RAMP_T; p.airK = 2; p.trick = 0; p.sp = Math.max(p.sp, 20) + 4; p.ramps++; ev(s, 'ramp', p); return true }
    });
    near(C.bGates, y0 - 1, p.y + 1, o => { if (y0 < o.y && p.y >= o.y && absN(p.x - o.x) < o.w && !stun) { p.boost = t + BOOST_T; p.gates++; ev(s, 'gate', p) } });
    if (!p.air && !stun && p.shieldT <= t) near(C.bCrevs, y0, p.y, o => {
      if (p.y >= o.y0 && p.y <= o.y1 && absN(p.x - trkAt(C, p.y, TR).cx - o.u) < o.w) { ev(s, 'fall', p); p.stun = t + FALL_T; p.inv = t + FALL_T + 16; p.y = o.y1 + .8; p.sp = 4; p.vx = 0; p.falls++; p.boost = 0; return true }
    });
    near(C.bBoxes, y0 - 1, p.y + 1, o => {
      if (s.boxT[o.i] && t - s.boxT[o.i] < BOX_RESPAWN) return;
      let dx = p.x - o.x, dy = p.y - o.y; if (dx * dx + dy * dy > 1.7 * 1.7 && !(y0 < o.y && p.y >= o.y && absN(dx) < 1.3)) return;
      s.boxT[o.i] = t; ev(s, 'box', p, o.x, o.y, o.i);
      if (!p.item) { p.item = pickItem(s, p, t); p.ic = SLED_ITEMS[p.item].n || 1; p.hold = t; ev(s, 'got', p) }
    });
    if (p.inv <= t && p.stun <= t && p.shieldT <= t && !(p.air && p.airK === 2)) near(C.bObs, p.y - 2, p.y + 2, o => {
      if (s.brk[o.i] || (p.air && !o.tall)) return;
      let dx = p.x - o.x, dy = p.y - o.y;
      let hit = o.k === 'log' ? absN(dx) < o.w + PR * .6 && absN(dy) < o.r + PR * .7 : dx * dx + dy * dy < (o.r + PR) * (o.r + PR);
      if (hit) { if (o.k === 'snowman') s.brk[o.i] = t; crash(s, p, t, o.k === 'log' ? (p.i % 2 ? 1 : -1) : dx, o); return true }
    });
    if (p.fk !== 3) { let fi = sledForkAt(C, p.y); if (fi >= 0 && !(p.fk & (1 << fi)) && p.y > C.forks[fi].a + 30) { p.fk |= 1 << fi; trkAt(C, p.y, tr); if ((p.x > tr.cx ? 1 : -1) === C.forks[fi].s) ev(s, 'short', p) } }
    if (p.y >= C.L) { p.fin = t; p.place = ++s.fins; ev(s, 'fin', p) }
    else if (p.y < s.av + .4) { p.out = t; s.outs++; p.vx = 0; ev(s, 'eaten', p) }
  }
  stepObjs(s, C, t);
  // gli slittini si urtano
  let live = s.players.filter(p => !p.out && !p.fin);
  for (let a = 0; a < live.length; a++)for (let b = a + 1; b < live.length; b++) {
    let A = live[a], B = live[b]; if ((A.air > 0) !== (B.air > 0)) continue;
    let dx = B.x - A.x, dy = B.y - A.y; if (absN(dy) > 1.5 || absN(dx) > 1.25) continue;
    let push = (1.25 - absN(dx)) / 2, sg = dx > 0 ? 1 : dx < 0 ? -1 : (A.i < B.i ? 1 : -1);
    A.x -= sg * push; B.x += sg * push; let vx = A.vx; A.vx = B.vx * .6 - sg * 2; B.vx = vx * .6 + sg * 2;
    if (dy > 0) A.sp *= .97; else B.sp *= .97;
  }
  // Finisce quando resta in pista un solo slittino: la sua posizione (dopo gli arrivati, prima dei travolti) è già decisa.
  if (live.length <= (s.players.length > 1 ? 1 : 0)) s.end = t;
  if (!s.end && t >= TICKS) s.end = t;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function sledSim(r, now, extraId = '', extra = []) {
  let m = r.mini, C = courseOf(r), tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.crownInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].sort((a, b) => a[0] - b[0]).map(([tick, mask]) => ({ tick, mask })) }
  let key = m.crownKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
  let c = caches.get(key);
  if (!c || c.sig !== sig || c.sim.tick > tick) {
    let maps = new Map(Object.entries(all).map(([id, a]) => [id, new Map(a.map(v => [v.tick, v.mask]))]));
    let from = Infinity;
    if (c) {
      if (c.sim.tick > tick) from = tick + 1;
      for (let [id, b] of maps) { let a = c.maps.get(id) || new Map(); if (a.size === b.size) continue; for (let [t, v] of b) if (t <= c.sim.tick && a.get(t) !== v) from = Math.min(from, t) }
    }
    let sim, cps = c?.cps || [];
    if (!c) sim = initial(r);
    else if (from === Infinity) sim = c.sim;
    else { cps = cps.filter(v => v.tick < from && v.tick <= tick); sim = cps.length ? clone(cps.at(-1).state) : initial(r) }
    c = { sig, maps, sim, cps };
    if (caches.size > 6) caches.clear(); caches.set(key, c);
  }
  while (c.sim.tick < tick && !c.sim.end) {
    step(r, c.sim, C, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}
export function sledClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e Lancia-bombe)
// ---------------------------------------------------------------------------------------------
export function sledStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.sledIds = r.order.slice();
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + SLED_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function sledInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'sled' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && sledValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s, L = SL_LEN) {
  let end = s.end || s.tick, grp = p => p.fin ? 0 : !p.out ? 1 : 2;
  return [...s.players].sort((a, b) => grp(a) - grp(b) || (grp(a) === 0 ? a.fin - b.fin || a.place - b.place : grp(a) === 1 ? b.y - a.y : b.out - a.out || b.y - a.y) || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !!p.fin, eaten: !!p.out, time: (p.fin || p.out || end) * DT, dist: Math.round(clampN(p.y, 0, L)), score: Math.round(clampN(p.y, 0, L)), tricks: p.tricks, crashes: p.crashes, gates: p.gates, hits: p.hits, used: p.used }));
}
export function sledRows(r, now) { let m = r.mini; return rowsOf(sledSim(r, Math.min(now, m.deadline))) }
export function sledComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'sled' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = sledSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __sledTest = { initial, step, sledCourse, trkAt, cpuCmd, rowsOf, padAt, pickItem, useItem, TICKS, DT, MAXS };


// =============================================================================================
// Vista 3D (three.js): pista in discesa, telecamera alle spalle del tuo slittino, valanga che rotola dietro,
// specchietto retrovisore quando si avvicina. Personaggi = PNG del roster (in DOM) seduti sugli slittini 3D.
// =============================================================================================
const SLOPE = .2, CHAR_H = 2.1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = ms => (Math.max(0, ms) / 1000).toFixed(1) + ' s';
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const INKS = ['#ff4b5c', '#3b8bff', '#3fd46a', '#ffd23f', '#b46bff', '#ff8a2a', '#ff6fc8', '#38d9ff'];
const ITEM_KEYS = Object.keys(SLED_ITEMS);
const MOBILE = typeof matchMedia !== 'undefined' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const THEME3 = [
  { zen: [.16, .38, .78], hor: [.78, .88, 1], low: [.86, .9, .97], sun: [-.35, .5, -.79], sunCol: '#fff3dc', sunI: 3.2, hemi: ['#cfe3ff', '#8a9ab8', .8], fog: '#cfdff4', fogN: 70, fogF: 330, exp: 1.05 },
  { zen: [.03, .04, .14], hor: [.42, .3, .62], low: [.3, .28, .45], sun: [.4, .22, -.89], sunCol: '#ffc8e8', sunI: 1.9, hemi: ['#8a90e0', '#3a3060', .9], fog: '#5a4a86', fogN: 60, fogF: 300, exp: 1.15, aurora: 1 }
];
let view = null;

const css = `
.sl-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.sl-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.sl-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;font-style:italic;background:linear-gradient(180deg,#fff,#bfe8ff 45%,#5aa8ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #12305a)}
.sl-head p{margin:4px 0 0;opacity:.9;font-size:.9rem}.sl-head p b{color:#bfe8ff}
.sl-clock{text-align:right;background:linear-gradient(180deg,#163a6ae6,#0a1a36e6);border:1px solid #9fd4ff88;border-radius:16px;padding:6px 14px}
.sl-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.sl-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#bfe8ff}
.sl-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:#dfe9f7;border:3px solid #fff;box-shadow:0 0 0 5px #2a5a9a,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.sl-stage>canvas:not(.sl-map){position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.sl-chars{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.sl-ch{position:absolute;left:0;top:0;transform-origin:50% 100%;will-change:transform;display:flex;flex-direction:column;align-items:center}
.sl-ch img{display:block;height:100%;width:auto;max-width:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}
.sl-ch .fb{width:70%;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#fff,var(--ink) 70%);font-size:1.4em}
.sl-ch i{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);font-style:normal;font:1000 13px system-ui;color:#fff;background:var(--ink);border:2px solid #fff;border-radius:8px;padding:0 5px;white-space:nowrap;box-shadow:0 2px 6px #0006;margin-bottom:2px}
.sl-ch.me i{background:#12305a;border-color:var(--ink)}
.sl-ch.dim{opacity:.55}
.sl-map{position:absolute;right:6px;top:0;height:100%;width:30px;pointer-events:none;z-index:3}
.sl-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#12305ae0;font-weight:900}
.sl-item{position:absolute;right:44px;top:44px;z-index:5;width:74px;height:74px;border-radius:18px;background:linear-gradient(180deg,#ffffffe8,#cfe6ffe8);border:3px solid #12305a;box-shadow:0 4px 14px #0006;display:grid;place-items:center;font-size:2.4rem;pointer-events:none}
.sl-item b{position:absolute;right:-6px;bottom:-6px;min-width:24px;height:24px;border-radius:12px;background:#ff8a2a;color:#fff;font:1000 .85rem system-ui;display:grid;place-items:center;border:2px solid #fff}
.sl-item small{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:4px;white-space:nowrap;font:900 .66rem system-ui;color:#fff;background:#12305ad0;padding:1px 7px;border-radius:8px}
.sl-item.roll{animation:sl-roll .12s steps(1) infinite}.sl-item.new{animation:sl-new .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes sl-bh{from{opacity:.55}to{opacity:1}}
.sl-behind{position:absolute;left:0;right:0;bottom:0;height:20%;z-index:1;pointer-events:none;display:none;background:linear-gradient(to top,rgba(255,50,60,.55),rgba(255,50,60,0));animation:sl-bh .45s ease-in-out infinite alternate}
.sl-behind.on{display:block}
.sl-behind b{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);font:1000 .8rem system-ui;letter-spacing:.08em;color:#fff;text-shadow:0 2px 6px #900;white-space:nowrap}
@keyframes sl-new{from{transform:scale(.4)}to{transform:scale(1)}}
.sl-item.empty{opacity:.45;font-size:1.6rem}
.sl-use{position:absolute;z-index:7;right:30px;bottom:156px;width:84px;height:84px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.78rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:radial-gradient(circle at 35% 30%,#ffe6b0,#ff8a2a 60%,#a0401a);border:3px solid #fff3dc;box-shadow:0 5px 0 #6a2a10,0 8px 20px #0007}
.sl-use span{font-size:1.7rem;line-height:1}.sl-use.off{filter:grayscale(.8) brightness(.8)}
.sl-use:active{transform:translateY(3px)}
.sl-ink{position:absolute;inset:0;z-index:4;pointer-events:none;display:none}
.sl-ink div{position:absolute;background:radial-gradient(circle at 40% 40%,#120a1a 0 55%,#1a1024 70%,transparent 72%);border-radius:50%;filter:drop-shadow(0 0 6px #000)}
.sl-mirror{position:absolute;left:50%;transform:translateX(-50%);z-index:3;border:4px solid #fff;border-radius:16px;box-shadow:0 6px 18px #0007;pointer-events:none;display:none}
.sl-mirror small{position:absolute;left:50%;bottom:-12px;transform:translateX(-50%);background:#d8203a;color:#fff;font:1000 .62rem system-ui;letter-spacing:.08em;padding:1px 8px;border-radius:8px;white-space:nowrap}

.sl-top{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none;z-index:4}
.sl-chip{display:flex;align-items:center;gap:4px;padding:2px 9px 2px 2px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 0 #0004,0 4px 12px #0005;color:#fff;font-weight:1000;text-shadow:0 1px 2px #0009;font-size:.86rem;transition:transform .2s,filter .3s,opacity .3s}
.sl-chip.me{outline:3px solid #12305a;outline-offset:1px;transform:scale(1.08)}
.sl-chip.out{filter:grayscale(1) brightness(.75);opacity:.8}
.sl-chip i{font-style:normal}
.sl-av{flex:none;width:26px;height:26px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem}
.sl-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.sl-timer{position:absolute;left:10px;top:44px;z-index:4;pointer-events:none;padding:2px 14px;border-radius:14px;background:#0a1a36d0;border:2px solid #bfe8ff;font:1000 1.3rem ui-monospace,Menlo,monospace;color:#bfe8ff;box-shadow:0 4px 14px #0006}
.sl-pos{position:absolute;left:10px;top:84px;z-index:4;pointer-events:none;padding:0 12px;border-radius:12px;background:#ffffffd8;color:#12305a;font:1000 1.5rem system-ui;font-style:italic;box-shadow:0 4px 12px #0004}
.sl-pos small{font-size:.55em;opacity:.7}
.sl-danger{position:absolute;left:50%;top:44px;transform:translateX(-50%);z-index:4;pointer-events:none;padding:3px 14px;border-radius:999px;background:#0a1a36c8;border:2px solid #bfe8ff;font-weight:1000;font-size:.92rem;white-space:nowrap;transition:background .2s}
.sl-danger.warn{background:#d86a1ae0;border-color:#fff}
.sl-danger.hot{background:#d8203ae8;border-color:#fff;animation:sl-pulse .35s infinite alternate}
@keyframes sl-pulse{to{transform:translateX(-50%) scale(1.08)}}
.sl-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.sl-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #12305a;text-shadow:0 8px 0 #12305a,0 0 40px #5aa8ff;animation:sl-beat .9s ease both}
.sl-count span.go{color:#bfe8ff}
@keyframes sl-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.sl-banner{position:absolute;left:50%;top:clamp(150px,36%,300px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fff,#d8f0ff);color:#12305a;box-shadow:0 10px 30px #0006;animation:sl-pop .35s cubic-bezier(.2,1.5,.4,1)}
.sl-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.sl-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a6a);color:#4a0a0a}
.sl-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.sl-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00}
@keyframes sl-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.sl-intro{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);z-index:6;width:min(580px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#163a6af2,#0a1a36f2);border:3px solid #bfe8ff;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:sl-rise .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes sl-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.sl-intro small{letter-spacing:.2em;font-weight:900;color:#bfe8ff;font-size:.62rem}
.sl-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;font-style:italic;color:#fff;text-shadow:0 3px 0 #12305a}
.sl-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.sl-intro p b{color:#bfe8ff}
.sl-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.sl-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.74rem;font-weight:900}
.sl-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff44 0 28%,#12305a88 70%);border:2px solid #ffffffa0;box-shadow:0 6px 18px #0005;touch-action:none}
.sl-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#bfe8ff) 55%,#12305a);box-shadow:0 4px 12px #0008;pointer-events:none}
.sl-jump{position:absolute;z-index:7;right:16px;bottom:30px;width:112px;height:112px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:conic-gradient(#bfe8ff calc(var(--p,1)*1turn),#ffffff40 0);box-shadow:0 6px 0 #12305a,0 10px 24px #0007}
.sl-jump:before{content:'';position:absolute;inset:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#d8f4ff,#3a9aff 60%,#1a3a9a);border:2px solid #e6f6ff}
.sl-jump.trick:before{background:radial-gradient(circle at 35% 30%,#fff6c8,#ffb43a 60%,#b0501a);border-color:#fff0c0}
.sl-jump b{position:relative;z-index:1;line-height:1.05}.sl-jump small{display:block;font-size:.55rem;opacity:.85}
.sl-jump.wait:before{filter:grayscale(.7) brightness(.75)}
.sl-jump:active{transform:translateY(3px)}
.sl-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#0a1a36b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.sl-spect .sl-pad,.sl-spect .sl-jump,.sl-spect .sl-help,.sl-spect .sl-use,.sl-spect .sl-item{display:none}
.sl-watch{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);z-index:5;display:none;padding:4px 14px;border-radius:999px;background:#0a1a36c8;font-weight:900;font-size:.85rem;pointer-events:none;white-space:nowrap}
.sl-spect .sl-watch{display:block}
.sl-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.sl-pad{opacity:.45}.sl-jump{width:96px;height:96px;opacity:.85}.sl-use{display:none}}
@media(pointer:coarse){.sl-help{display:none}}
@media(max-width:980px){.sl-head{display:none}.sl-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){
.sl-banner{top:25%;font-size:1rem;padding:6px 14px;max-width:78%}.sl-chip{font-size:.74rem;padding:2px 7px 2px 2px}.sl-chip .sl-av{width:22px;height:22px}.sl-pad{width:136px;height:136px;left:10px;bottom:14px}.sl-stick{width:54px;height:54px}.sl-jump{width:104px;height:104px;right:10px;bottom:24px}.sl-danger{top:auto;bottom:168px;font-size:.8rem}.sl-item{width:60px;height:60px;font-size:2rem;top:80px;right:40px}.sl-use{right:18px;bottom:138px;width:76px;height:76px}.sl-pos{top:80px;font-size:1.25rem}}
@media(max-height:520px) and (orientation:landscape){
.sl-banner{top:30%;font-size:.95rem;padding:5px 14px}.sl-head{display:none}.sl-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.sl-pad{width:124px;height:124px;left:12px;bottom:12px}.sl-jump{width:94px;height:94px;bottom:20px}.sl-intro{transform:translateX(-50%) scale(.78);transform-origin:50% 100%;bottom:2%}.sl-chip{font-size:.72rem}.sl-chip .sl-av{width:20px;height:20px}.sl-timer{top:38px;font-size:1.05rem}.sl-pos{top:72px;font-size:1.15rem}.sl-danger{top:38px}.sl-item{top:38px;width:56px;height:56px;font-size:1.8rem}.sl-use{bottom:120px;right:22px;width:70px;height:70px}}
/* telefono: avvisi piccoli in alto (una riga, senza sottotitolo), mai sopra la pista */
@media(pointer:coarse),(max-width:560px){.sl-stage .sl-banner{top:168px;font-size:.82rem;padding:4px 12px;border-radius:11px;max-width:64%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 4px 12px #0005;opacity:.93}.sl-stage .sl-banner small{display:none}}
@media(max-height:520px) and (orientation:landscape){.sl-stage .sl-banner{top:118px;max-width:44%}}
`;


export function sledDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? sledSim(v.r, now, v.ctx.uid, v.pending) : sledSim(v.r, now) }
function active(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.out && !me.fin && !v.sim?.end }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && active(v) }
function inkOf(i) { return INKS[i % INKS.length] }

export function sledView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    sledDispose();
    if (!document.getElementById('sl-style3')) { document.getElementById('sl-style')?.remove(); let st = document.createElement('style'); st.id = 'sl-style3'; st.textContent = css; document.head.append(st) }
    let C = courseOf(r), TH = SLED_THEMES[C.theme], list = ids(r);
    ctx.app.innerHTML = `<section class="sl-wrap"><header class="sl-head"><div><small class="eyebrow">STAR PARTY · ${esc(TH.name.toUpperCase())}</small><h1>Slittino a valanga!</h1><p>Scendi a tutta velocità · <b>la valanga travolge chi resta indietro</b></p></div><div class="sl-clock"><small>TEMPO</small><b id="sl-clock">00:00</b></div></header>
<div class="sl-stage" id="sl-stage"><div class="sl-chars" id="sl-chars"></div><canvas class="sl-map" id="sl-map"></canvas><div class="sl-mirror" id="sl-mirror"><small>⚠️ VALANGA DIETRO DI TE</small></div><div class="sl-ink" id="sl-ink"></div><div class="sl-behind" id="sl-behind"><b>🌨️ VALANGA DIETRO!</b></div>
<div class="sl-top" id="sl-top"></div><div class="sl-timer" id="sl-timer">1:40</div><div class="sl-pos" id="sl-pos"></div><div class="sl-danger" id="sl-danger">🏔️ Pronti in vetta</div>
<div class="sl-item empty" id="sl-item">❓</div>
<div class="sl-intro" id="sl-intro"><small>STAR PARTY · MINIGIOCO · ${TH.icon} ${esc(TH.name.toUpperCase())}</small><h2>🛷 SLITTINO A VALANGA!</h2>
<p>Una valanga si stacca dalla vetta e <b>accelera sempre di più</b>: scendi più veloce che puoi! Se ti raggiunge sei fuori. Vince chi taglia per primo il traguardo.</p>
<div class="sl-legend"><span>❓ Cubi oggetto: 🚀 🎿 🪵 🟢 🛡️ 🍌 🍄 💣 🦑</span><span>🛷 Trampolino: in aria SALTA = <b>TRICK</b> e turbo</span><span>🚩 Porta turbo</span><span>🧊 Ghiaccio veloce</span><span>❄️ Neve fresca lenta</span><span>🔀 Scorciatoia coi crepacci</span></div>
<p>Sterza con A/D o ← → · SALTA con SPAZIO · OGGETTO con E (su telefono i pulsanti a destra).</p></div>
<div class="sl-count" id="sl-count"><span>3</span></div><div class="sl-banner" id="sl-banner"></div>
<div class="sl-watch" id="sl-watch"></div><div class="sl-fallback" id="sl-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
<div class="sl-pad" id="sl-pad" role="application" aria-label="Sterzo"><div class="sl-stick" id="sl-stick"></div></div>
<button class="sl-use off" id="sl-use" aria-label="Oggetto"><span>❓</span>OGGETTO</button>
<button class="sl-jump" id="sl-jump" aria-label="Salta"><b>SALTA<small>SPAZIO</small></b></button>
<p class="sl-help">A/D o ← → sterzo · SPAZIO salta (in aria: TRICK!) · E usa l’oggetto</p>
</div></section>`;
    let stage = ctx.app.querySelector('#sl-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, C, th: THEME3[C.theme], imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, jumpUntil: 0, useUntil: 0, raf: 0, lastFrame: 0, disp: new Map(), evSeen: 0, count: -1, shake: 0, hudAt: 0, w: 0, h: 0, bot: /slbot/.test(location.hash), time: 0, recapShown: false, endShown: false, cam: null, rumbleAt: 0, watch: '', objMesh: new Map(), parts: [], inkBlobs: 0, mirrorOn: false };
    if (v.bot || /slidle/.test(location.hash)) window.__slView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    let chars = stage.querySelector('#sl-chars');
    list.forEach((id, i) => {
      let ch = ctx.roster?.[r.players[id]?.char], el = document.createElement('div'), ink = inkOf(i);
      el.className = 'sl-ch' + (id === ctx.uid ? ' me' : ''); el.style.setProperty('--ink', ink);
      el.innerHTML = `<i>${id === ctx.uid ? 'TU' : esc((r.players[id]?.name || '').slice(0, 10))}</i>`;
      if (ch?.img) { let im = document.createElement('img'); im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.alt = ''; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else { im.remove(); el.insertAdjacentHTML('beforeend', `<span class="fb">${esc(ch.icon || '★')}</span>`) } }; im.src = ch.img; el.append(im) }
      else el.insertAdjacentHTML('beforeend', `<span class="fb">${esc(ch?.icon || '★')}</span>`);
      chars.append(el);
      v.imgs[id] = { el, tag: el.querySelector('i'), icon: ch?.icon || '★', src: ch?.img || '', color: ink };
    });
    stage.querySelector('#sl-pad').style.setProperty('--ink', v.imgs[ctx.uid]?.color || '#bfe8ff');
    if (!playing(v)) stage.classList.add('sl-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    sharedPad({ pad: stage.querySelector('#sl-pad'), stick: stage.querySelector('#sl-stick'), on, axis: 'x', tuning: { travel: .42, look: .336, dead: .12, curve: 1.2 }, set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    on(stage.querySelector('#sl-jump'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressJump(v) }, { passive: false });
    on(stage.querySelector('#sl-use'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressUse(v) }, { passive: false });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (KEYS[e.code] !== undefined || e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'KeyJ' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) pressJump(v);
      if ((e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK' || e.code === 'ArrowDown' || e.code === 'KeyS') && !e.repeat) pressUse(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    on(stage, 'pointerdown', () => unlockAudio(v));
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#sl-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Slittino 3D non disponibile', e); stage.querySelector('#sl-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) sledDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    v.iv = setInterval(() => { if (view !== v) return; try { v.sim = mySim(v); sampleInput(v); flush(v) } catch { } }, 25);
  } else { view.r = r; view.ctx = ctx }
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function pressJump(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && !me.air && me.jcd > curTick(v) + 1) { v.stage.querySelector('#sl-jump')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
  v.jumpUntil = curTick(v) + 2;
}
function pressUse(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (!me?.item) return;
  v.useUntil = curTick(v) + 2;
}
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), x = 0;
  for (let c in KEYS) if (v.keys.has(c)) x += KEYS[c];
  if (!x) x = v.padX;
  let mask = sledMaskFor(x, cur + 1 <= v.jumpUntil, cur + 1 <= v.useUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#slbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && !me.out && !me.fin) { let b = v.botState ||= { goal: me.x, cmd: null }, q = { ...me, skill: 1, goal: b.goal, cmd: b.cmd, daze: 0 }, c = cpuCmd(v.r, v.sim, v.C, q, v.sim.tick + 1); b.goal = q.goal; b.cmd = q.cmd; mask = sledMaskFor(c.dir * c.k, c.jump, c.item && !(v.lastMask & 16)) }
  }
  if (mask === v.lastMask) return;
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > TICKS) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
}
async function flush(v) {
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'crownPlay' || v.sending || now - v.lastSend < 90 || now > m.deadline + GRACE) return;
  let ack = new Set((m.crownInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'crownInput', key: m.crownKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Slittino a valanga: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .7; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('sled', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'hop') { tone('sine', 330, 660, .14, .22); noise('highpass', 3000, 6000, .12, .08) }
  else if (kind === 'ramp') { tone('triangle', 260, 880, .35, .25); noise('bandpass', 800, 3200, .4, .2, 0, 1) }
  else if (kind === 'land') { noise('lowpass', 1800, 200, .25, .45); tone('sine', 140, 70, .18, .3) }
  else if (kind === 'trick') { [660, 880, 1175].forEach((f, i) => tone('square', f, f * 1.02, .1, .08, i * .06)) }
  else if (kind === 'boost') { noise('bandpass', 500, 3000, .5, .35, 0, 1.3); tone('sawtooth', 220, 660, .4, .07) }
  else if (kind === 'gate') { tone('triangle', 880, 1320, .16, .2); tone('triangle', 1320, 1760, .16, .14, .08) }
  else if (kind === 'crash') { noise('lowpass', 2400, 120, .45, 1); tone('square', 200, 60, .3, .12); [0, .12, .24].forEach(d => tone('sine', 1400, 1800, .08, .06, .2 + d)) }
  else if (kind === 'fall') { tone('sine', 700, 90, .8, .3); noise('lowpass', 900, 100, .9, .4, .3) }
  else if (kind === 'rumble') { noise('lowpass', 220, 60, .9, .9 * k); tone('sine', 52, 40, .9, .4 * k) }
  else if (kind === 'eaten') { noise('lowpass', 1200, 50, 1.4, 1.2); tone('sine', 300, 60, 1, .3) }
  else if (kind === 'short') { [523, 784].forEach((f, i) => tone('triangle', f, f, .14, .18, i * .1)) }
  else if (kind === 'box') { [880, 1175, 1568].forEach((f, i) => tone('square', f, f, .07, .07, i * .04)) }
  else if (kind === 'rocket') { noise('bandpass', 300, 2400, .8, .5, 0, .8); tone('sawtooth', 160, 420, .6, .08) }
  else if (kind === 'throw') { noise('bandpass', 500, 1500, .25, .3, 0, 1.2) }
  else if (kind === 'boom') { noise('lowpass', 1800, 60, 1, 1.4); tone('sine', 110, 36, .8, .9) }
  else if (kind === 'hit') { tone('square', 520, 120, .35, .15); noise('lowpass', 1600, 200, .3, .5) }
  else if (kind === 'shield') { tone('sine', 520, 1040, .3, .2); tone('triangle', 780, 1560, .3, .12, .05) }
  else if (kind === 'block') { tone('triangle', 1400, 900, .15, .2) }
  else if (kind === 'ink') { noise('lowpass', 900, 200, .5, .6); tone('sine', 300, 120, .4, .2) }
  else if (kind === 'skis') { [523, 784, 1047, 1568].forEach((f, i) => tone('triangle', f, f, .16, .2, i * .07)) }
  else if (kind === 'fin') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .22, .3, i * .1)) }
}


// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
const TRV = { cx: 0, hw: 0, ih: 0 };
function sideH(C, x, y) {
  trkAt(C, y, TRV); let d = Math.abs(x - TRV.cx) - TRV.hw - 3;
  if (d <= 0) return 0;
  let n = (Math.sin(x * .13 + y * .071) + Math.sin(y * .043 - x * .092) * .8 + Math.sin(x * .31 - y * .17) * .3) * .9;
  return d * d * .011 + d * .16 + n * Math.min(1, d / 8);
}
const gy = (C, x, y) => -y * SLOPE + sideH(C, x, y);
function canvasTex(T, w, h, draw, rep) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]) }
  return t;
}
function prng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const SKY_FRAG = `uniform vec3 uZen;uniform vec3 uHor;uniform vec3 uLow;uniform vec3 uSun;uniform float uTime;uniform float uAurora;varying vec3 vD;
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec3 d=normalize(vD);float h=d.y;
 vec3 c=mix(uHor,uZen,smoothstep(0.,.55,max(h,0.)));
 if(h<0.)c=mix(uHor,uLow,smoothstep(0.,-.25,h));
 float s=max(dot(d,normalize(uSun)),0.);
 c+=vec3(1.,.9,.75)*(pow(s,8.)*.35+pow(s,64.)*.9)*(1.-uAurora*.6);
 c+=vec3(6.,5.,4.)*smoothstep(.9993,.9997,s)*(1.-uAurora);
 if(uAurora>.5&&h>0.){vec2 g=floor(d.xz/(h+.2)*180.);float st=step(.996,hh(g));c+=vec3(st)*smoothstep(.05,.3,h)*.9;
  float a=0.;for(int i=0;i<3;i++){float fi=float(i);float x=d.x*3.+fi*1.7+sin(d.z*2.+uTime*.15+fi)*.8;float band=exp(-pow((h-.28-fi*.07+sin(x*1.3+uTime*.2)*.05)*14.,2.));a+=band*(.6+.4*sin(x*5.+uTime*.5+fi));}
  c+=mix(vec3(.1,1.,.55),vec3(.7,.3,1.),smoothstep(.2,.5,h))*a*.55;}
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

function build(v, T) {
  let stage = v.stage, C = v.C, th = v.th, r = v.r;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = th.exp;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setClearColor(th.fog);
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene();
  scene.userData.spFxNoMotes = true; scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .1;
  scene.fog = new T.Fog(th.fog, MOBILE ? th.fogN * .7 : th.fogN, MOBILE ? 210 : th.fogF);
  v.camera = new T.PerspectiveCamera(60, 1, .1, 1600);
  v.mirrorCam = new T.PerspectiveCamera(55, 2, .1, 400);
  // cielo
  let skyU = v.skyU = { uZen: { value: new T.Vector3(...th.zen) }, uHor: { value: new T.Vector3(...th.hor) }, uLow: { value: new T.Vector3(...th.low) }, uSun: { value: new T.Vector3(...th.sun) }, uTime: { value: 0 }, uAurora: { value: th.aurora ? 1 : 0 } };
  let skyMat = new T.ShaderMaterial({ uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD;void main(){vD=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_FRAG });
  let sky = v.sky = new T.Mesh(new T.SphereGeometry(1200, 32, 16), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  try { let es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(100, 24, 12), skyMat.clone())); let pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, .03).texture; pm.dispose(); if ('environmentIntensity' in scene) scene.environmentIntensity = .7 } catch { }
  // luci
  let hemi = new T.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]); scene.add(hemi);
  let sun = v.sun = new T.DirectionalLight(th.sunCol, th.sunI);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; scene.add(sun, sun.target);
  v.sunDir = new T.Vector3(...th.sun).normalize();

  const M = (o) => new T.MeshStandardMaterial(o);
  // ---- terreno (a pezzi da 100 m per il frustum culling)
  let snowTex = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); let R = prng(3); for (let i = 0; i < 2500; i++) { let a = R(); g.fillStyle = `rgba(${a < .5 ? '170,190,225' : '255,255,255'},${.08 + R() * .15})`; let s = 1 + R() * 3; g.fillRect(R() * w, R() * h, s, s) } }, [1, 1]);
  v.snowTex = snowTex;
  let terrMat = M({ vertexColors: true, map: snowTex, roughness: .92, metalness: 0 });
  const tcol = new T.Color(), cA = new T.Color(th.aurora ? '#dfe4fb' : '#f2f7ff'), cB = new T.Color(th.aurora ? '#aab2e0' : '#c9d8f0');
  for (let y0 = -110; y0 < C.L + 160; y0 += 100) {
    let rows = 51, cols = 57, pos = [], col = [], uv = [], idx = [];
    for (let i = 0; i < rows; i++) {
      let y = y0 + i * 2; trkAt(C, y, TRV);
      for (let j = 0; j < cols; j++) {
        let u = (j / (cols - 1) * 2 - 1), x = TRV.cx + Math.sign(u) * (Math.abs(u) < .14 ? Math.abs(u) / .14 * (TRV.hw + 1) : TRV.hw + 1 + Math.pow((Math.abs(u) - .14) / .86, 1.5) * 95);
        let hgt = gy(C, x, y); pos.push(x, hgt - (Math.abs(x - TRV.cx) < TRV.hw + 2 ? .02 : 0), -y); uv.push(x / 9, y / 9);
        let k = clamp(sideH(C, x, y) / 14, 0, 1) * .55 + (Math.sin(x * .7) * Math.sin(y * .5) * .5 + .5) * .25; tcol.copy(cA).lerp(cB, k); col.push(tcol.r, tcol.g, tcol.b);
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { let a = i * cols + j, b = a + 1, c2 = a + cols, d = c2 + 1; idx.push(a, c2, b, b, c2, d) }
    let gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); gg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals();
    let mesh = new T.Mesh(gg, terrMat); mesh.receiveShadow = true; scene.add(mesh);
  }
  // ---- pista battuta
  let trackTex = canvasTex(T, 256, 512, (g, w, h) => {
    g.fillStyle = '#fbfdff'; g.fillRect(0, 0, w, h);
    for (let x = 14; x < w - 14; x += 9) { g.fillStyle = 'rgba(140,170,215,.22)'; g.fillRect(x, 0, 3, h) }
    let R = prng(9); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,175,220,${R() * .18})`; g.fillRect(R() * w, R() * h, 2, 2) }
    let e = g.createLinearGradient(0, 0, 14, 0); e.addColorStop(0, 'rgba(90,140,230,.9)'); e.addColorStop(1, 'rgba(90,140,230,0)'); g.fillStyle = e; g.fillRect(0, 0, 14, h);
    e = g.createLinearGradient(w, 0, w - 14, 0); e.addColorStop(0, 'rgba(90,140,230,.9)'); e.addColorStop(1, 'rgba(90,140,230,0)'); g.fillStyle = e; g.fillRect(w - 14, 0, 14, h);
  }, [1, 1]);
  let trackMat = M({ map: trackTex, roughness: .78, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const ribbon = (ya, yb, step, fn, mat, lift = .02, uvScale = 16) => {
    let pos = [], uv = [], idx = [], n = 0;
    for (let y = ya; y <= yb + 1e-6; y += step) { let [xa, xb] = fn(y); if (xb - xa < .01) { xa -= .005; xb += .005 } let h = -y * SLOPE + lift; pos.push(xa, h, -y, xb, h, -y); uv.push(0, y / uvScale, 1, y / uvScale); n++ }
    for (let i = 0; i < n - 1; i++) { let a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
    let gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals();
    let mesh = new T.Mesh(gg, mat); mesh.receiveShadow = true; scene.add(mesh); return mesh;
  };
  for (let y0 = -100; y0 < C.L + 140; y0 += 100) ribbon(y0, Math.min(C.L + 140, y0 + 100), 1.5, y => { trkAt(C, y, TRV); return [TRV.cx - TRV.hw - .6, TRV.cx + TRV.hw + .6] }, trackMat, .03);
  // ---- isole dei bivi (cresta di roccia innevata)
  let rockMat = M({ vertexColors: true, roughness: .95, flatShading: true });
  for (let F of C.forks) {
    let pos = [], col = [], idx = [], cols = 11, rows = 0, rc = new T.Color(th.aurora ? '#5c6288' : '#6f7a8e'), wc = new T.Color('#f6f9ff');
    for (let y = F.a + 2; y <= F.b - 2; y += 1.5, rows++) {
      trkAt(C, y, TRV); let ih = Math.max(.05, TRV.ih);
      for (let j = 0; j < cols; j++) { let u = j / (cols - 1) * 2 - 1, x = TRV.cx + u * ih, k = 1 - u * u, hh2 = Math.pow(k, .7) * Math.min(3.2, ih * .7) + Math.sin(y * .9 + j) * .12 * k; pos.push(x, -y * SLOPE + .03 + hh2, -y); tcol.copy(rc).lerp(wc, clamp(k * 1.4 - .3 + Math.sin(y * 1.7 + j * 2) * .15, 0, 1)); col.push(tcol.r, tcol.g, tcol.b) }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { let a = i * cols + j, b = a + 1, c2 = a + cols, d = c2 + 1; idx.push(a, c2, b, b, c2, d) }
    let gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); gg.setIndex(idx); gg.computeVertexNormals();
    let mesh = new T.Mesh(gg, rockMat); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  }
  // ---- ghiaccio, neve fresca, crepacci
  let iceTex = canvasTex(T, 256, 256, (g, w, h) => { let gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#9fe0ff'); gr.addColorStop(.5, '#d8f6ff'); gr.addColorStop(1, '#8fd0ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; let R = prng(5); for (let i = 0; i < 26; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + R() * 40, y + 10 + R() * 30); g.stroke() } }, [1, 1]);
  let iceMat = M({ map: iceTex, roughness: .06, metalness: .15, transparent: true, opacity: .92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  let deepMat = M({ color: '#ffffff', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  let bumps = [];
  for (let p of C.pads) {
    const fn = y => { trkAt(C, y, TRV); let e = Math.min(1, (y - p.y0) / 2.5, (p.y1 - y) / 2.5), ww = p.w * (.55 + .45 * Math.sqrt(clamp(e, 0, 1))); return [TRV.cx + p.u - ww, TRV.cx + p.u + ww] };
    ribbon(p.y0, p.y1, 1, fn, p.k === 'ice' ? iceMat : deepMat, .06, 8);
    if (p.k === 'deep') for (let y = p.y0 + 1.4; y < p.y1 - 1; y += 2.6) { let [xa, xb] = fn(y); for (let x = xa + 1 + (Math.round(y) % 2) * 1.1; x < xb - .8; x += 2.4) bumps.push([x + Math.sin(y * 3 + x) * .5, y + Math.cos(x * 2 + y) * .5]) }
  }
  if (bumps.length) { let im = new T.InstancedMesh(new T.SphereGeometry(.7, 10, 6), deepMat, bumps.length), d = new T.Object3D(); bumps.forEach(([x, y], i) => { d.position.set(x, -y * SLOPE + .02, -y); d.scale.set(1.5 + Math.sin(i) * .3, .2, 1.3 + Math.cos(i) * .2); d.updateMatrix(); im.setMatrixAt(i, d.matrix) }); im.receiveShadow = true; scene.add(im) }
  let crevTex = canvasTex(T, 256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#bfe8ff'); gr.addColorStop(.18, '#2a5aa8'); gr.addColorStop(.5, '#040c22'); gr.addColorStop(.82, '#2a5aa8'); gr.addColorStop(1, '#bfe8ff'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 10); for (let x = 0; x <= w; x += 16) g.lineTo(x, 6 + Math.random() * 14); g.lineTo(w, h - 10); for (let x = w; x >= 0; x -= 16) g.lineTo(x, h - 6 - Math.random() * 14); g.closePath(); g.fill() });
  let crevMat = new T.MeshBasicMaterial({ map: crevTex, transparent: true, alphaTest: .2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  let shards = [], flags = [];
  for (let o of C.crevs) {
    trkAt(C, (o.y0 + o.y1) / 2, TRV); let xc = TRV.cx + o.u, gg = new T.PlaneGeometry(o.w * 2, o.y1 - o.y0 + 1.2), mesh = new T.Mesh(gg, crevMat);
    mesh.rotation.x = -Math.PI / 2 + Math.atan(SLOPE); mesh.position.set(xc, -(o.y0 + o.y1) / 2 * SLOPE + .07, -(o.y0 + o.y1) / 2); scene.add(mesh);
    for (let k = 0; k < 10; k++) { let x = xc - o.w + (k + .5) / 10 * o.w * 2; shards.push([x, o.y0 - .2, .3 + Math.random() * .4], [x + .3, o.y1 + .2, .3 + Math.random() * .4]) }
    flags.push([xc - o.w - .4, o.y0 - 1.2], [xc + o.w + .4, o.y0 - 1.2]);
  }
  if (shards.length) { let im = new T.InstancedMesh(new T.ConeGeometry(.25, 1, 5), M({ color: '#cfeeff', roughness: .1, metalness: .2, transparent: true, opacity: .9 }), shards.length), d = new T.Object3D(); shards.forEach(([x, y, s], i) => { d.position.set(x, -y * SLOPE + s * .4, -y); d.rotation.set(Math.sin(i) * .4, i, Math.cos(i) * .4); d.scale.set(s * 1.4, s * 1.5, s * 1.4); d.updateMatrix(); im.setMatrixAt(i, d.matrix) }); scene.add(im) }
  // ---- paletti di bordo e bandierine
  let poles = [];
  for (let y = 0; y < C.L; y += 9) { trkAt(C, y, TRV); poles.push([TRV.cx - TRV.hw - .9, y, (y / 9) % 2], [TRV.cx + TRV.hw + .9, y, (y / 9) % 2]) }
  for (let [x, y] of flags) poles.push([x, y, 2]);
  { let im = new T.InstancedMesh(new T.CylinderGeometry(.07, .07, 1.6, 6), M({ color: '#ffffff', roughness: .5 }), poles.length), d = new T.Object3D(), c = new T.Color(); poles.forEach(([x, y, k], i) => { d.position.set(x, gy(C, x, y) + .8, -y); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.set(k === 2 ? '#ff2a2a' : k ? '#ff5a4a' : '#3a7aff')) }); im.castShadow = true; scene.add(im) }
  // ---- alberi (ostacoli + contorno), rocce, pupazzi, tronchi
  let trees = [], R = prng(hash(C.key) ^ 77);
  for (let o of C.obs) if (o.k === 'tree') trees.push([o.x, o.y, 1.05, 0]);
  for (let yy = -100; yy < C.L + 150; yy += 2.6) {
    trkAt(C, yy, TRV);
    for (let sd of [-1, 1]) for (let layer = 0; layer < 5; layer++) {
      if (R() > [.75, .6, .5, .42, .35][layer]) continue;
      let x = TRV.cx + sd * (TRV.hw + EDGE + 1.6 + layer * 9 + R() * 9), y = yy + R() * 2.6;
      trees.push([x, y, .85 + R() * .6 + layer * .08, layer]);
    }
    if (TRV.ih > 2.6 && R() < .7) trees.push([TRV.cx + (R() - .5) * (TRV.ih - 1.6) * 1.4, yy, .7 + R() * .3, 9]);
  }
  makeTrees(v, T, trees);
  let rockL = C.obs.filter(o => o.k === 'rock');
  if (rockL.length) {
    let g1 = new T.DodecahedronGeometry(1, 0), im = new T.InstancedMesh(g1, M({ color: th.aurora ? '#5a5f80' : '#747f93', roughness: .95, flatShading: true }), rockL.length), cap = new T.InstancedMesh(new T.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), M({ color: '#ffffff', roughness: .9 }), rockL.length), d = new T.Object3D();
    rockL.forEach((o, i) => { d.position.set(o.x, gy(C, o.x, o.y) + .35, -o.y); d.rotation.set(i, i * 2.1, 0); d.scale.set(1.05, .8, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); d.rotation.set(0, i, 0); d.position.y += .32; d.scale.set(.92, .55, .85); d.updateMatrix(); cap.setMatrixAt(i, d.matrix) });
    im.castShadow = cap.castShadow = true; im.receiveShadow = true; scene.add(im, cap);
  }
  v.snowmen = new Map();
  let snowMat = M({ color: '#ffffff', roughness: .85 }), coal = M({ color: '#1a1a22', roughness: .6 }), carrot = M({ color: '#ff8a2a', roughness: .6 }), scarf = M({ color: '#d0283a', roughness: .8 });
  for (let o of C.obs.filter(o => o.k === 'snowman')) {
    let g2 = new T.Group(); g2.position.set(o.x, gy(C, o.x, o.y), -o.y);
    [[.75, .72], [.55, 1.75], [.4, 2.5]].forEach(([rr, y]) => { let b = new T.Mesh(new T.SphereGeometry(rr, 16, 12), snowMat); b.position.y = y; b.castShadow = true; g2.add(b) });
    let hat = new T.Mesh(new T.CylinderGeometry(.3, .3, .45, 12), coal); hat.position.y = 3; let brim = new T.Mesh(new T.CylinderGeometry(.45, .45, .06, 14), coal); brim.position.y = 2.78; let nose = new T.Mesh(new T.ConeGeometry(.08, .45, 8), carrot); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.5, .5); let sc2 = new T.Mesh(new T.TorusGeometry(.45, .1, 6, 16), scarf); sc2.rotation.x = Math.PI / 2; sc2.position.y = 2.15;
    for (let k of [-1, 1]) { let e = new T.Mesh(new T.SphereGeometry(.06, 6, 4), coal); e.position.set(k * .14, 2.62, .36); g2.add(e) }
    g2.add(hat, brim, nose, sc2); scene.add(g2); v.snowmen.set(o.i, g2);
  }
  let woodMat = M({ color: '#8a5a30', roughness: .85 }), woodEnd = M({ color: '#d8a868', roughness: .8 });
  let logGeo = new T.CylinderGeometry(.5, .5, 1, 14);
  v.logGeo = logGeo; v.woodMat = woodMat;
  for (let o of C.obs.filter(o => o.k === 'log')) { let l = new T.Mesh(logGeo, [woodMat, woodEnd, woodEnd]); l.rotation.z = Math.PI / 2; l.scale.set(1, o.w * 2, 1); l.position.set(o.x, gy(C, o.x, o.y) + .5, -o.y); l.castShadow = true; scene.add(l); let sn = new T.Mesh(new T.CylinderGeometry(.2, .2, o.w * 1.8, 8), snowMat); sn.rotation.z = Math.PI / 2; sn.position.set(o.x, gy(C, o.x, o.y) + .95, -o.y); sn.scale.set(1, 1, .6); scene.add(sn) }
  // ---- trampolini
  let rampTop = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#f4faff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff8a2a'; for (let k = 0; k < 2; k++) { let y = 30 + k * 50; g.beginPath(); g.moveTo(20, y); g.lineTo(64, y + 26); g.lineTo(108, y); g.lineTo(108, y + 16); g.lineTo(64, y + 42); g.lineTo(20, y + 16); g.closePath(); g.fill() } g.fillStyle = '#ffb43a'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h) });
  let rampMatTop = M({ map: rampTop, roughness: .6 });
  for (let o of C.ramps) {
    let L2 = 3, H2 = 1.05, sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(L2, 0); sh.lineTo(L2, H2); sh.lineTo(0, .02); sh.closePath();
    let gg = new T.ExtrudeGeometry(sh, { depth: o.w * 2, bevelEnabled: false }); gg.translate(0, 0, -o.w);
    let mesh = new T.Mesh(gg, [woodMat, rampMatTop]); mesh.castShadow = mesh.receiveShadow = true;
    let grp = new T.Group(); grp.position.set(o.x, -(o.y - 1.8) * SLOPE + .02, -(o.y - 1.8)); grp.rotation.x = -Math.atan(SLOPE);
    mesh.rotation.y = Math.PI / 2; grp.add(mesh); scene.add(grp);
    // fianchi rinforzati
    let top = new T.Mesh(new T.PlaneGeometry(o.w * 2, Math.hypot(L2, H2)), rampMatTop); top.rotation.x = -Math.PI / 2 + Math.atan2(H2, L2); top.position.set(0, H2 / 2 + .01, -L2 / 2); grp.add(top);
  }
  // ---- porte turbo
  let banTex = canvasTex(T, 256, 64, (g, w, h) => { let gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#1a6aff'); gr.addColorStop(.5, '#38d9ff'); gr.addColorStop(1, '#1a6aff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 40px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TURBO ▼', w / 2, h / 2 + 2) });
  let banMat = new T.MeshBasicMaterial({ map: banTex, side: T.DoubleSide, toneMapped: false }), poleMat = M({ color: '#ffffff', roughness: .4, metalness: .2 });
  let arrowTex = canvasTex(T, 128, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(80,220,255,.85)'; for (let k = 0; k < 3; k++) { let y = 20 + k * 78; g.beginPath(); g.moveTo(10, y); g.lineTo(64, y + 50); g.lineTo(118, y); g.lineTo(118, y + 22); g.lineTo(64, y + 72); g.lineTo(10, y + 22); g.closePath(); g.fill() } });
  let arrowMat = new T.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  v.gateArrows = [];
  for (let o of C.gates) {
    let h0 = -o.y * SLOPE;
    for (let s2 of [-1, 1]) { let p2 = new T.Mesh(new T.CylinderGeometry(.09, .09, 2.8, 8), poleMat); p2.position.set(o.x + s2 * o.w, h0 + 1.4, -o.y); p2.castShadow = true; scene.add(p2) }
    let b = new T.Mesh(new T.PlaneGeometry(o.w * 2, .6), banMat); b.position.set(o.x, h0 + 2.6, -o.y); scene.add(b);
    let a = new T.Mesh(new T.PlaneGeometry(o.w * 1.6, 3.2), arrowMat); a.rotation.x = -Math.PI / 2 + Math.atan(SLOPE); a.position.set(o.x, -(o.y - 2.2) * SLOPE + .09, -(o.y - 2.2)); scene.add(a); v.gateArrows.push(a);
  }
  // ---- archi di partenza e traguardo, villaggio
  for (let [yy, fin] of [[0, 0], [C.L, 1]]) {
    trkAt(C, yy, TRV); let w2 = TRV.hw + 1.4, h0 = -yy * SLOPE, colA = fin ? '#ffd23f' : '#3a7aff';
    for (let s2 of [-1, 1]) { let p2 = new T.Mesh(new T.BoxGeometry(.7, 5.2, .7), M({ color: colA, roughness: .5 })); p2.position.set(TRV.cx + s2 * w2, h0 + 2.6, -yy); p2.castShadow = true; scene.add(p2) }
    let tx = canvasTex(T, 1024, 128, (g, w, h) => { g.fillStyle = fin ? '#d02a4a' : '#1a4aa0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#fff'; g.font = '1000 72px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fin ? '🏁 TRAGUARDO 🏁' : 'PARTENZA · ' + (C.theme ? 'BOSCO DELL’AURORA' : 'MONTE BRINAMORO'), w / 2, h / 2 + 4) });
    let b = new T.Mesh(new T.BoxGeometry(w2 * 2 + .7, 1.3, .3), [M({ color: colA }), M({ color: colA }), M({ color: colA }), M({ color: colA }), new T.MeshBasicMaterial({ map: tx, toneMapped: false }), new T.MeshBasicMaterial({ map: tx, toneMapped: false })]);
    b.position.set(TRV.cx, h0 + 5, -yy); b.castShadow = true; scene.add(b);
    let ck = canvasTex(T, 256, 32, (g, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? (fin ? '#111' : '#3a7aff') : '#fff'; g.fillRect(i * 16, j * 16, 16, 16) } });
    let line = new T.Mesh(new T.PlaneGeometry(TRV.hw * 2, 1.2), new T.MeshStandardMaterial({ map: ck, roughness: .7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); line.rotation.x = -Math.PI / 2 + Math.atan(SLOPE); line.position.set(TRV.cx, h0 + .08, -yy); scene.add(line);
  }
  let huts = [], hutCols = ['#c0583a', '#7a4a2a', '#3a6a9a', '#8a3a5a'];
  for (let yy = C.L + 14; yy < C.L + 120; yy += 9) { trkAt(C, yy, TRV); for (let s2 of [-1, 1]) if (R() < .75) huts.push([TRV.cx + s2 * (TRV.hw - 3 + R() * 10), yy + R() * 4, hutCols[Math.floor(R() * 4)]]) }
  let winMat = new T.MeshStandardMaterial({ color: '#ffd77a', emissive: '#ffb84a', emissiveIntensity: 1.4 });
  for (let [x, y, c] of huts) {
    let g2 = new T.Group(), h0 = gy(C, x, y); g2.position.set(x, h0, -y); g2.rotation.y = R() * .6 - .3;
    let body = new T.Mesh(new T.BoxGeometry(3.4, 2.4, 3), M({ color: c, roughness: .9 })); body.position.y = 1.2; body.castShadow = body.receiveShadow = true;
    let roof = new T.Mesh(new T.ConeGeometry(2.9, 1.8, 4), snowMat); roof.rotation.y = Math.PI / 4; roof.position.y = 3.3; roof.scale.set(1, 1, .85); roof.castShadow = true;
    for (let k of [-.8, .8]) { let w2 = new T.Mesh(new T.PlaneGeometry(.6, .6), winMat); w2.position.set(k, 1.4, 1.51); g2.add(w2) }
    g2.add(body, roof); scene.add(g2);
  }
  // ---- montagne lontane
  let mts = [];
  for (let yy = -200; yy < C.L + 500; yy += 70) { trkAt(C, Math.min(C.L, Math.max(0, yy)), TRV); for (let s2 of [-1, 1]) mts.push([TRV.cx + s2 * (150 + R() * 120), yy + R() * 40, 60 + R() * 80]) }
  for (let k = 0; k < 9; k++) mts.push([(k - 4) * 90 + R() * 30, C.L + 420 + R() * 80, 90 + R() * 70]);
  { let im = new T.InstancedMesh(new T.ConeGeometry(1, 1, 7), M({ color: th.aurora ? '#3c3a66' : '#7d8fae', roughness: 1, flatShading: true }), mts.length), cap = new T.InstancedMesh(new T.ConeGeometry(1, 1, 7), M({ color: '#f4f8ff', roughness: .9, flatShading: true }), mts.length), d = new T.Object3D(); mts.forEach(([x, y, hh2], i) => { let base = -Math.max(0, y) * SLOPE - 20; d.position.set(x, base + hh2 / 2, -y); d.scale.set(hh2 * .7, hh2, hh2 * .7); d.rotation.y = i; d.updateMatrix(); im.setMatrixAt(i, d.matrix); d.position.y = base + hh2 * .82; d.scale.set(hh2 * .26, hh2 * .37, hh2 * .26); d.updateMatrix(); cap.setMatrixAt(i, d.matrix) }); scene.add(im, cap) }
  // ---- cubi oggetto
  let qTex = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createLinearGradient(0, 0, w, h); ['#ff5ad0', '#ffd23f', '#3fe0a0', '#3a9aff'].forEach((c, i) => gr.addColorStop(i / 3, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#fff'; g.font = '1000 92px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#12305a'; g.strokeText('?', w / 2, h / 2 + 6); g.fillText('?', w / 2, h / 2 + 6) });
  v.boxMesh = new T.InstancedMesh(new T.BoxGeometry(1.1, 1.1, 1.1), new T.MeshStandardMaterial({ map: qTex, emissive: '#ffffff', emissiveMap: qTex, emissiveIntensity: .45, roughness: .3, transparent: true, opacity: .93 }), C.boxes.length);
  v.boxMesh.castShadow = true; v.boxMesh.frustumCulled = false; scene.add(v.boxMesh);
  // ---- slittini
  v.sleds = new Map();
  ids(r).forEach(id => { let s3 = makeSled(T, v.imgs[id].color); scene.add(s3.g); v.sleds.set(id, s3) });
  // ---- valanga
  makeAvalanche(v, T);
  // ---- particelle (neve sollevata, scintille, esplosioni) e nevicata
  makeParticles(v, T);
  // ---- materiali oggetti dinamici
  v.objMats = { banana: M({ color: '#ffd93a', roughness: .5 }), shell: M({ color: '#2fd05a', roughness: .3, metalness: .1 }), white: M({ color: '#ffffff', roughness: .4 }), red: M({ color: '#e8283a', roughness: .4, metalness: .2 }), dark: M({ color: '#1a1a22', roughness: .5, metalness: .2 }), flame: new T.MeshBasicMaterial({ color: '#ffb43a', transparent: true, opacity: .85, toneMapped: false }), shield: new T.MeshStandardMaterial({ color: '#7fdcff', emissive: '#3ab0ff', emissiveIntensity: .8, transparent: true, opacity: .28, depthWrite: false }), gold: M({ color: '#ffd23f', metalness: .9, roughness: .2, emissive: '#7a5000', emissiveIntensity: .4 }) };
  // Riscaldamento: oggetti e scudo disegnati per qualche fotogramma sotto la neve, così il telefono prepara gli shader
  // subito e non si blocca la prima volta che qualcuno usa un oggetto.
  v.warm = ['banana', 'log', 'shell', 'rocket', 'bomb'].map(k => objMesh(v, { k, w: 1 }));
  { let sh = [...v.sleds.values()][0]?.shield.clone(); if (sh) { sh.visible = true; v.scene.add(sh); v.warm.push(sh) } }
  for (let g of v.warm) { g.position.set(0, -40, 10); g.traverse(o => { o.frustumCulled = false }) }
  v.warmF = 0;
  // Pezzi fermi della pista: si nascondono quelli lontani o alle spalle (oltre la nebbia), meno draw call sul telefono.
  { let dyn = new Set([...v.sleds.values()].map(q => q.g).concat([...v.snowmen.values()])), b = new T.Box3(); scene.updateMatrixWorld(true); v.statics = [];
    for (let o of scene.children) { if (dyn.has(o) || o.isLight || o.isPoints || o === v.sky || o === v.boxMesh || v.warm.includes(o) || o === v.av.im || o === v.av.mass || o === v.av.chunks) continue; b.setFromObject(o); if (b.isEmpty() || b.max.z - b.min.z > 260) continue; v.statics.push([o, b.min.z, b.max.z]) } }
  v.ready = true; resize(v);
  decorate(v, T);
}

// Dettagli veri: pini innevati Quaternius (CC0) vicino alla pista e neve con rilievo.
// Su telefono solo gli alberi-ostacolo, per non appesantire (i coni lontani restano).
function decorate(v, T) {
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    X.retexture(T, v.scene, v.snowTex, 'snow', { bump: 2, normalScale: .7 });
    return X.loadKit('./models/kit-pines-lo.glb').then(kit => {
      if (view !== v || !v.statics) return;
      let names = ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4', 'PineTree_Snow_1', 'PineTree_Snow_2'], C = v.C;
      for (let b of v.treeBlocks) {
        if (!b.near) continue;
        let specs = {}, keep = [], z0 = 1e9, z1 = -1e9;
        for (let t of b.list) {
          let [x, y, s, layer, idx] = t;
          if (MOBILE && layer !== 0 && idx % 2) { keep.push(t); continue }
          let nm = names[idx % names.length], z = -y; z0 = Math.min(z0, z - 4); z1 = Math.max(z1, z + 4);
          (specs[nm] ||= []).push({ x, y: gy(C, x, y) - .05, z, s: s * 1.3, ry: (x * 13.1 + y * 7.7) % 6.28 });
        }
        if (!Object.keys(specs).length) continue;
        let g = X.placeKit(T, kit, specs, { shadow: true }); g.traverse(o => { if (o.isMesh) { o.receiveShadow = !MOBILE; o.userData.spFxShadow = true } });
        v.scene.add(g); v.statics.push([g, z0, z1]);
        // gli alberi rimasti a coni (su telefono) restano visibili, gli altri spariscono
        let d = new T.Matrix4(), zero = new T.Matrix4().makeScale(0, 0, 0);
        b.list.forEach((t, i) => { if (keep.includes(t)) return; for (let m of b.meshes) m.setMatrixAt(i, zero) });
        for (let m of b.meshes) m.instanceMatrix.needsUpdate = true;
      }
    });
  }).catch(e => console.warn('Slittino: dettagli 3D non caricati', e));
}

function makeTrees(v, T, trees) {
  // Alberi divisi in blocchi di 120 m: three.js scarta quelli fuori dalla visuale (prima si disegnava tutta la pista).
  let th = v.th, d = new T.Object3D(), c = new T.Color(), C = v.C, seg = MOBILE ? 6 : 8;
  let trunkGeo = new T.CylinderGeometry(.18, .26, 1.3, 5), trunkMat = new T.MeshStandardMaterial({ color: '#5a3a22', roughness: 1 });
  let leafMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .9, flatShading: true }), capMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .85, flatShading: true });
  // i tre coni (e i tre cappucci di neve) uniti in una sola geometria: 3 draw call per blocco invece di 7
  const merge = list => { let pos = [], nor = []; for (let [g, y] of list) { g = g.toNonIndexed(); g.translate(0, y, 0); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose() } let m = new T.BufferGeometry(); m.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return m };
  let L3 = [[1.45, 1.9, 1.5], [1.12, 1.6, 2.45], [.78, 1.35, 3.3]];
  let leafGeo = merge(L3.map(([rr, hh, y]) => [new T.ConeGeometry(rr, hh, seg), y])), capGeo = merge(L3.map(([rr, hh, y]) => [new T.ConeGeometry(rr * .62, hh * .45, seg), y + hh * .3]));
  let greens = th.aurora ? ['#1f4a52', '#24586a', '#2c6a6a'] : ['#1f5a44', '#2c7a58', '#3d8a60'];
  let groups = new Map(); v.treeBlocks = [];
  trees.forEach((t, i) => { let k = Math.floor(t[1] / 120) * 2 + (t[3] === 0 || t[3] === 9 ? 0 : 1); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([...t, i]) });
  for (let [k, list] of groups) {
    let n = list.length, near = k % 2 === 0, shadow = near || !MOBILE;
    let trunk = new T.InstancedMesh(trunkGeo, trunkMat, n), leaf = new T.InstancedMesh(leafGeo, leafMat, n), cap = new T.InstancedMesh(capGeo, capMat, n);
    list.forEach(([x, y, s, layer, idx], i) => {
      let h0 = gy(C, x, y), rot = (x * 13.1 + y * 7.7) % 6.28; d.rotation.set(0, rot, 0);
      d.position.set(x, h0 + .6 * s, -y); d.scale.set(s, s, s); d.updateMatrix(); trunk.setMatrixAt(i, d.matrix);
      c.set(greens[idx % 3]).offsetHSL(0, 0, (Math.sin(idx * 1.7) * .04));
      d.position.set(x, h0, -y); d.updateMatrix(); leaf.setMatrixAt(i, d.matrix); leaf.setColorAt(i, c); cap.setMatrixAt(i, d.matrix);
    });
    v.treeBlocks.push({ list, near, meshes: [trunk, leaf, cap] });
    for (let m of [trunk, leaf, cap]) { m.computeBoundingSphere(); m.castShadow = shadow; m.receiveShadow = !MOBILE; m.userData.spFxShadow = true; v.scene.add(m) }
  }
}
function makeSled(T, color) {
  let g = new T.Group(), body = new T.Group(); g.add(body);
  let cm = new T.MeshStandardMaterial({ color, roughness: .45, metalness: .1 }), dm = new T.MeshStandardMaterial({ color: '#2a2a3a', roughness: .4, metalness: .6 }), wm = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .6 });
  let deck = new T.Mesh(new T.BoxGeometry(1.35, .2, 2.1), cm); deck.position.y = .42; deck.castShadow = true;
  let seat = new T.Mesh(new T.BoxGeometry(1.1, .14, 1.1), wm); seat.position.set(0, .58, .3);
  let curl = new T.Mesh(new T.TorusGeometry(.42, .1, 8, 16, Math.PI), cm); curl.rotation.y = Math.PI / 2; curl.position.set(0, .42, -1.05); curl.rotation.z = 0; curl.scale.set(1, 1, 1.6);
  let front = new T.Mesh(new T.BoxGeometry(1.35, .5, .16), cm); front.position.set(0, .62, -1.05); front.rotation.x = -.5; front.castShadow = true;
  body.add(deck, seat, front);
  for (let s of [-1, 1]) { let run = new T.Mesh(new T.BoxGeometry(.1, .08, 2.4), dm); run.position.set(s * .55, .08, 0); let tip = new T.Mesh(new T.TorusGeometry(.25, .05, 6, 10, Math.PI), dm); tip.rotation.y = Math.PI / 2; tip.position.set(s * .55, .33, -1.2); tip.rotation.x = 0; for (let z of [-.6, .6]) { let st = new T.Mesh(new T.BoxGeometry(.08, .32, .08), dm); st.position.set(s * .55, .25, z); body.add(st) } body.add(run, tip) }
  let blob = new T.Mesh(new T.CircleGeometry(1.2, 20), new T.MeshBasicMaterial({ color: '#203058', transparent: true, opacity: .25, depthWrite: false })); blob.rotation.x = -Math.PI / 2;
  let shield = new T.Mesh(new T.SphereGeometry(1.8, 20, 14), new T.MeshStandardMaterial({ color: '#7fdcff', emissive: '#3ab0ff', emissiveIntensity: .9, transparent: true, opacity: .25, depthWrite: false })); shield.position.y = 1.3; shield.visible = false;
  g.add(shield);
  return { g, body, blob, shield, cm, base: new T.Color(color), gold: new T.Color('#ffd23f'), lean: 0, spin: 0 };
}
function makeAvalanche(v, T) {
  let n = MOBILE ? 150 : 240, geo = new T.IcosahedronGeometry(1, 2), mat = new T.MeshStandardMaterial({ color: '#f4f8ff', roughness: .85, emissive: '#5a6a90', emissiveIntensity: .12 });
  let im = new T.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.castShadow = true; v.scene.add(im);
  let balls = []; for (let i = 0; i < n; i++) { let row = i % 4; balls.push({ u: Math.random() * 2 - 1, row, r: 2.2 + Math.random() * 2.4 + row * .9, ph: Math.random() * 6.28, sp: .6 + Math.random() }) }
  let mass = new T.Mesh(new T.BoxGeometry(320, 26, 90), new T.MeshStandardMaterial({ color: '#e9eff9', roughness: 1 })); mass.frustumCulled = false; v.scene.add(mass);
  let chunks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: '#f8fbff', roughness: .8 }), 18); chunks.castShadow = true; chunks.frustumCulled = false; v.scene.add(chunks);
  v.av = { im, balls, mass, chunks, d: new T.Object3D() };
}
function makeParticles(v, T) {
  let N = MOBILE ? 900 : 1600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N), al = new Float32Array(N);
  let g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('size', new T.BufferAttribute(sz, 1)); g.setAttribute('alpha', new T.BufferAttribute(al, 1));
  let mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 300 } }, vertexShader: 'attribute float size;attribute float alpha;attribute vec3 color;varying vec3 vC;varying float vA;uniform float uScale;void main(){vC=color;vA=alpha;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*uScale/max(1.,-mv.z);gl_Position=projectionMatrix*mv;}', fragmentShader: 'varying vec3 vC;varying float vA;void main(){vec2 p=gl_PointCoord-.5;float d=length(p);if(d>.5)discard;gl_FragColor=vec4(vC,vA*smoothstep(.5,.15,d));}' });
  let pts = new T.Points(g, mat); pts.frustumCulled = false; v.scene.add(pts);
  v.pt = { N, pos, col, sz, al, g, mat, list: [], next: 0 };
  // nevicata
  let F = MOBILE ? 700 : 1400, fp = new Float32Array(F * 3); for (let i = 0; i < F; i++) { fp[i * 3] = Math.random() * 80 - 40; fp[i * 3 + 1] = Math.random() * 30; fp[i * 3 + 2] = Math.random() * 80 - 40 }
  let fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fp, 3));
  let flakes = new T.Points(fg, new T.PointsMaterial({ color: '#ffffff', size: .16, transparent: true, opacity: .85, depthWrite: false })); flakes.frustumCulled = false; v.scene.add(flakes);
  v.flakes = { pts: flakes, fp, F };
}
function emit(v, x, h, y, n, o = {}) {
  let P = v.pt; if (!P) return;
  for (let i = 0; i < n; i++) {
    let a = Math.random() * 6.28, sp = (o.sp ?? 4) * (.4 + Math.random() * .8);
    P.list.push({ x: x + (Math.random() - .5) * (o.spread ?? .8), h: h + Math.random() * (o.hs ?? .3), z: -y + (Math.random() - .5) * (o.spread ?? .8), vx: Math.cos(a) * sp + (o.vx || 0), vh: (o.up ?? 3) * (.5 + Math.random()), vz: Math.sin(a) * sp + (o.vz || 0), life: (o.life ?? .7) * (.6 + Math.random() * .6), t: 0, s: (o.size ?? .5) * (.6 + Math.random() * .8), c: o.col || [1, 1, 1], g: o.g ?? 6, add: o.add });
  }
  if (P.list.length > P.N) P.list.splice(0, P.list.length - P.N);
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 66 : 58; v.camera.updateProjectionMatrix();
  if (v.pt) v.pt.mat.uniforms.uScale.value = v.h * .9 * (v.renderer.getPixelRatio() || 1) / (v.portrait ? 1.6 : 1.1);
  let mc = v.stage.querySelector('#sl-map'); if (mc) { let dpr = Math.min(2, devicePixelRatio || 1); mc.width = 30 * dpr; mc.height = v.h * dpr; mc.style.height = v.h + 'px' }
}
const hgtOf = (p, alpha) => { if (!p.air || !p.airMax) return 0; let u = clamp(1 - (p.air - alpha) / p.airMax, 0, 1); return 4 * u * (1 - u) * (p.airK === 2 ? 2.7 : 1) };
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && !me.out && (!me.fin || s.tick - me.fin < 50)) { v.watch = ''; return me }
  let pick = s.players.filter(p => !p.out && !p.fin).sort((a, b) => b.y - a.y)[0] || me || s.players[0];
  v.watch = pick && pick !== me ? pick.id : '';
  return pick;
}
const smooth = t => t * t * (3 - 2 * t);
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), C = v.C;
  v.time += dt;
  let s = v.sim = mySim(v), started = now >= m.startsAt;
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  let me = s.players.find(p => p.id === ctx.uid);
  for (let p of s.players) {
    let d = v.disp.get(p.id), run = !p.out && !s.end, tx = p.x + (run ? p.vx * alpha * H : 0), ty = p.y + (run || p.fin ? p.sp * alpha * H : 0);
    if (!d) { d = { x: tx, y: ty, spin: 0, lean: 0 }; v.disp.set(p.id, d) }
    let k = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .07));
    if (Math.abs(tx - d.x) > 4 || Math.abs(ty - d.y) > 6) { d.x = tx; d.y = ty } else { d.x += (tx - d.x) * k; d.y += (ty - d.y) * k }
    d.h = hgtOf(p, alpha); d.lean += (clamp(p.vx / 30, -.35, .35) - d.lean) * Math.min(1, dt * 8);
    if (p.trick && p.air) d.spin += dt * (p.trick > 1 ? 18 : 13); else d.spin = 0;
  }
  events(v, s, me, now);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, f = focusOf(v, s), fd = v.disp.get(f.id);
  // telecamera alle spalle (in volo panoramico prima del via)
  let avY = s.av + (started && !s.end ? s.avV * alpha * H : 0), avD = fd.y - avY;
  // con la valanga vicina la telecamera si avvicina allo slittino e sale, così non finisce dentro la neve
  let close = started && !s.end && !f.out && !f.fin ? clamp(1 - (avD - 4) / 16, 0, 1) : 0;
  let back = (v.portrait ? 10.5 : 8.6) * (1 - .45 * close), up = (v.portrait ? 5.4 : 4.3) + close * 1.6, ahead = 8;
  let cy = fd.y - back, cx = lerp(trkAt(C, cy, TRV).cx, fd.x, .72), tp = new T.Vector3(cx, -cy * SLOPE + up + fd.h * .45, -cy), lk = new T.Vector3(lerp(trkAt(C, fd.y + ahead, TRV).cx, fd.x, .8), -(fd.y + ahead) * SLOPE + .8 + fd.h * .3, -(fd.y + ahead));
  if (!started) {
    let tau = (now - (m.tourAt || now)) / 1000, k = smooth(clamp((tau - .3) / 5.6, 0, 1)), yy = lerp(150, cy, k);
    trkAt(C, yy, TRV); let p0 = new T.Vector3(TRV.cx + (1 - k) * 18, -yy * SLOPE + lerp(38, up, k), -yy + (1 - k) * 30); tp.lerp(p0, 1 - k); tp.copy(k >= 1 ? tp : p0.lerp(tp, k));
    let l0 = new T.Vector3(trkAt(C, yy + 60, TRV).cx, -(yy + 60) * SLOPE, -(yy + 60)); lk.lerp(l0, 1 - k);
  }
  if (!v.cam) v.cam = { p: tp.clone(), l: lk.clone() };
  let ck = Math.min(1, dt * (started ? 7 : 12));
  if (v.cam.p.distanceTo(tp) > 60 && started) { v.cam.p.copy(tp); v.cam.l.copy(lk) } else { v.cam.p.lerp(tp, ck); v.cam.l.lerp(lk, Math.min(1, dt * 9)) }
  v.shake = Math.max(v.shake - dt * 2.2, started && !s.end && avD < 22 && !f.out && !f.fin ? (1 - avD / 22) * .35 : 0);
  if (started && !s.end && avD < 45 && v.time - v.rumbleAt > .7) { v.rumbleAt = v.time; sfx(v, 'rumble', clamp(1 - avD / 45, .15, 1)) }
  cam.position.copy(v.cam.p); cam.position.x += (Math.random() - .5) * v.shake * .6; cam.position.y += (Math.random() - .5) * v.shake * .4;
  cam.lookAt(v.cam.l);
  v.sun.target.position.set(fd.x, -fd.y * SLOPE, -fd.y - 8); v.sun.position.copy(v.sun.target.position).addScaledVector(v.sunDir, 90);
  v.skyU.uTime.value = v.time;
  updateSleds(v, s, alpha, f);
  updateBoxes(v, s);
  updateObjs(v, s, alpha);
  updateAvalanche(v, s, avY, dt);
  updateParticles(v, dt);
  // nevicata attorno alla telecamera
  { let F = v.flakes, fp = F.fp; for (let i = 0; i < F.F; i++) { fp[i * 3 + 1] -= dt * (2.2 + (i % 5) * .3); fp[i * 3] += Math.sin(v.time + i) * dt * .3; if (fp[i * 3 + 1] < -4) fp[i * 3 + 1] += 30 } F.pts.geometry.attributes.position.needsUpdate = true; F.pts.position.set(cam.position.x, cam.position.y - 12, cam.position.z - 20) }
  if (v.gateArrows[0]) v.gateArrows[0].material.map.offset.y = (v.time * 1.5) % 1;
  { let cz = cam.position.z, far = MOBILE ? 215 : 335; for (let [i, g] of v.snowmen) { let br = !!s.brk[i]; if (br && !g.userData.br) emit(v, g.position.x, g.position.y + 1.2, -g.position.z, 30, { sp: 5, up: 5, size: .7, life: .9 }); g.userData.br = br; let on = !br && g.position.z < cz + 40 && g.position.z > cz - far; if (g.visible !== on) g.visible = on } }
  { let cz = cam.position.z, far = MOBILE ? 215 : 335; for (let [o, z0, z1] of v.statics) { let on = z0 < cz + 40 && z1 > cz - far; if (o.visible !== on) o.visible = on } }
  if (v.warm && ++v.warmF > 120) { for (let g of v.warm) v.scene.remove(g); v.warm = null }
  let R = v.renderer; R.setScissorTest(false); R.setViewport(0, 0, v.w, v.h); R.render(v.scene, cam);
  // specchietto: la valanga alle tue spalle
  let mirror = started && !s.end && me && !me.out && !me.fin && me.y - avY < 48 && f === me && !MOBILE && !v.portrait && v.h >= 520, mEl = v.stage.querySelector('#sl-mirror');
  if (mirror) {
    let mw = Math.round(clamp(v.w * .19, 180, 260)), mh = Math.round(mw * .5), mx = 18, my = 128; v.mRect = [mx - 4, my - 4, mx + mw + 4, my + mh + 4];
    let mc = v.mirrorCam; mc.aspect = mw / mh; mc.updateProjectionMatrix(); let md = v.disp.get(me.id);
    mc.position.set(md.x, -(md.y + 4) * SLOPE + 4.6 + md.h, -(md.y + 4)); mc.lookAt(md.x, -(md.y - 16) * SLOPE + 2.4, -(md.y - 16));
    R.setScissorTest(true); R.setScissor(mx, v.h - my - mh, mw, mh); R.setViewport(mx, v.h - my - mh, mw, mh); v.scene.userData.spFxOff = true; R.shadowMap.autoUpdate = false; let tm = R.toneMapping; R.toneMapping = T.NeutralToneMapping; R.render(v.scene, mc); R.toneMapping = tm; R.shadowMap.autoUpdate = true; v.scene.userData.spFxOff = false; R.setScissorTest(false); R.setViewport(0, 0, v.w, v.h);
    Object.assign(mEl.style, { display: 'block', left: (mx - 4) + 'px', top: (my - 4) + 'px', width: mw + 8 + 'px', height: mh + 8 + 'px', transform: 'none' });
  } else { v.mRect = null; if (mEl.style.display !== 'none') mEl.style.display = 'none' }
  let bh = v.stage.querySelector('#sl-behind'), bOn = started && !s.end && me && !me.out && !me.fin && f === me && me.y - avY < 26; if (bh && bh.classList.contains('on') !== !!bOn) bh.classList.toggle('on', !!bOn);
  drawMap(v, s, avY);
  inkFx(v, me, s);
}

function updateSleds(v, s, alpha, f) {
  let T = v.T, cam = v.camera, vec = v._vec ||= new T.Vector3(), vec2 = v._vec2 ||= new T.Vector3(), t = s.tick, W = v.w, Hh = v.h;
  for (let p of s.players) {
    let sl = v.sleds.get(p.id), d = v.disp.get(p.id), a = v.imgs[p.id], el = a.el;
    let gone = p.out && (t - p.out) * DT > 900;
    sl.g.visible = !gone;
    if (gone) { el.style.display = 'none'; continue }
    let gh = -d.y * SLOPE, sink = p.out ? clamp((t - p.out) * DT / 900, 0, 1) * 1.5 : 0;
    sl.g.position.set(d.x, gh + d.h - sink, -d.y);
    sl.g.rotation.set(-Math.atan(SLOPE) + (p.air ? -.12 : 0), -p.vx * .035, 0);
    let wob = p.stun > t ? Math.sin(v.time * 30) * .35 : 0;
    sl.body.rotation.set(0, d.spin + wob * .6, -d.lean * .8 + wob * .3);
    let gold = p.gold > t, bo = p.boost > t; sl.cm.color.copy(gold ? sl.gold : sl.base); sl.cm.emissive?.set(gold ? '#5a3a00' : bo ? '#1a4a80' : '#000000');
    sl.shield.visible = p.shieldT > t; if (sl.shield.visible) { let k = 1 + Math.sin(v.time * 8) * .05; sl.shield.scale.setScalar(k); sl.shield.material.opacity = (p.shieldT - t < 20 && Math.floor(v.time * 10) % 2) ? .08 : .28 }
    // scia di neve / scintille turbo
    if (!p.air && !p.fin && !p.out && p.sp > 12 && Math.random() < .7) emit(v, d.x + (Math.random() - .5), gh + .1, d.y - .9, 1, { sp: 1.2, up: 2.2, size: .5, life: .5, vz: 3, g: 4 });
    if (p.boost > t && Math.random() < .8) emit(v, d.x, gh + .5 + d.h, d.y - 1.2, 1, { sp: .6, up: 1, size: .35, life: .4, col: [.5, .9, 1], g: 0 });
    // personaggio (PNG) seduto
    vec.set(d.x, gh + d.h + .62 - sink, -d.y); vec2.set(d.x, gh + d.h + .62 + CHAR_H - sink, -d.y);
    let dist = cam.position.distanceTo(vec); vec.project(cam); vec2.project(cam);
    let vis = vec.z < 1 && dist < 150 && vec.x > -1.3 && vec.x < 1.3 && vec.y > -1.4 && vec.y < 1.6;
    if (vis && v.mRect) { let qx = (vec2.x * .5 + .5) * W, qy = (-vec2.y * .5 + .5) * Hh, R = v.mRect; if (qx > R[0] && qx < R[2] && qy > R[1] && qy < R[3] + 30) vis = false }
    el.style.display = vis ? 'flex' : 'none';
    if (vis) {
      let px = (vec.x * .5 + .5) * W, py = (-vec.y * .5 + .5) * Hh, ph = Math.max(6, (vec.y - vec2.y) * -.5 * Hh), hp = Math.round(ph);
      if (el._h !== hp) { el._h = hp; el.style.height = hp + 'px'; el.style.fontSize = Math.max(9, hp * .3) + 'px' }
      el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%) rotate(${((-d.lean * .6 + wob * .3 + (p.trick && p.air ? Math.sin(d.spin) * .4 : 0)) * 57).toFixed(1)}deg)`;
      el.style.zIndex = String(1000 - Math.round(dist * 4));
      el.style.opacity = p.out ? String(1 - clamp((t - p.out) * DT / 900, 0, 1)) : (p.inv > t && p.stun <= t && Math.floor(v.time * 12) % 2 ? '.5' : '1');
      a.tag.style.display = hp < 26 && p.id !== v.ctx.uid ? 'none' : '';
      let tg = p.fin ? '🏁 ' + p.place + '°' : p.id === v.ctx.uid ? 'TU' : (v.r.players[p.id]?.name || '').slice(0, 10); if (a.tagT !== tg) { a.tagT = tg; a.tag.textContent = tg }
    }
  }
}
function updateBoxes(v, s) {
  let im = v.boxMesh, d = v.av.d, C = v.C, t = s.tick, cy = v.cam.p.z;
  C.boxes.forEach((o, i) => {
    let tk = s.boxT[o.i], gone = tk && t - tk < BOX_RESPAWN, back = tk ? clamp((t - tk - BOX_RESPAWN) / 8, 0, 1) : 1;
    let far = Math.abs(-o.y - cy) > 170;
    d.position.set(o.x, -o.y * SLOPE + 1.1 + Math.sin(v.time * 2 + i) * .15, -o.y); d.rotation.set(.5, v.time * 1.4 + i, .3); d.scale.setScalar(gone || far ? 0 : back); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
}
function objMesh(v, o) {
  let T = v.T, M = v.objMats, g = new T.Group();
  if (o.k === 'banana') { let b = new T.Mesh(new T.TorusGeometry(.38, .13, 8, 14, Math.PI * 1.15), M.banana); b.rotation.set(Math.PI / 2, 0, .4); b.position.y = .15; b.castShadow = true; g.add(b); let tip = new T.Mesh(new T.SphereGeometry(.07, 6, 4), M.dark); tip.position.set(.38, .15, 0); g.add(tip) }
  else if (o.k === 'log') { let l = new T.Mesh(v.logGeo, v.woodMat); l.rotation.z = Math.PI / 2; l.scale.set(.9, o.w * 2, .9); l.position.y = .45; l.castShadow = true; g.add(l) }
  else if (o.k === 'shell') { let sh = new T.Mesh(new T.SphereGeometry(.55, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.shell); sh.position.y = .2; let band = new T.Mesh(new T.CylinderGeometry(.57, .57, .2, 16), M.white); band.position.y = .15; sh.castShadow = true; g.add(sh, band) }
  else if (o.k === 'rocket') { let bd = new T.Group(); let c1 = new T.Mesh(new T.CylinderGeometry(.28, .28, 1.3, 12), M.red); c1.rotation.x = Math.PI / 2; let nose = new T.Mesh(new T.ConeGeometry(.28, .55, 12), M.white); nose.rotation.x = -Math.PI / 2; nose.position.z = -.9; let fl = new T.Mesh(new T.ConeGeometry(.22, .8, 10), M.flame); fl.rotation.x = Math.PI / 2; fl.position.z = 1.05; for (let k = 0; k < 3; k++) { let fin = new T.Mesh(new T.BoxGeometry(.04, .4, .4), M.white); fin.position.set(Math.cos(k * 2.1) * .3, Math.sin(k * 2.1) * .3, .5); fin.rotation.z = k * 2.1; bd.add(fin) } bd.add(c1, nose, fl); bd.position.y = 1.1; c1.castShadow = true; g.add(bd); g.userData.fl = fl }
  else if (o.k === 'bomb') { let b = new T.Mesh(new T.SphereGeometry(.48, 16, 12), M.dark); b.position.y = .48; b.castShadow = true; let cap = new T.Mesh(new T.CylinderGeometry(.13, .13, .16, 8), M.white); cap.position.y = .98; let spark = new T.Mesh(new T.SphereGeometry(.1, 6, 4), M.flame); spark.position.y = 1.12; g.add(b, cap, spark); g.userData.b = b }
  v.scene.add(g); return g;
}
function updateObjs(v, s, alpha) {
  let seen = new Set(), t = s.tick;
  for (let o of s.objs) {
    seen.add(o.n); let g = v.objMesh.get(o.n); if (!g) { g = objMesh(v, o); v.objMesh.set(o.n, g); g.userData.x = o.x; g.userData.y = o.y }
    let x = o.x, y = o.y, lift = 0;
    if (o.k === 'shell') { x += (o.vx || 0) * alpha * H; y += o.vy * alpha * H; g.rotation.y += .4 }
    if (o.k === 'rocket') { let tx = x, ty = y + 2 * alpha; g.rotation.y = Math.atan2(-(tx - g.userData.x), -(ty - g.userData.y)) || 0; if (Math.random() < .9) emit(v, x, -y * SLOPE + 1.1, y - 1, 1, { sp: .4, up: .6, size: .6, life: .6, col: [.85, .85, .9], g: -1 }); if (g.userData.fl) g.userData.fl.scale.setScalar(.8 + Math.random() * .5) }
    if (o.k === 'bomb') { if (t < o.land) { let u = clamp((t + alpha - o.t0) / (o.land - o.t0), 0, 1); lift = 4 * u * (1 - u) * 3; x += o.vx * alpha * H; y += o.vy * alpha * H } let left = o.fuse - t; let pul = left < 20 ? 1 + Math.abs(Math.sin(v.time * 18)) * .25 : 1; g.userData.b.scale.setScalar(pul); g.userData.b.material = left < 20 && Math.floor(v.time * 10) % 2 ? v.objMats.red : v.objMats.dark; if (Math.random() < .5) emit(v, x, -y * SLOPE + 1.15 + lift, y, 1, { sp: .8, up: 1.5, size: .25, life: .3, col: [1, .8, .3], g: 2 }) }
    let k = Math.min(1, .5); g.userData.x += (x - g.userData.x) * k; g.userData.y += (y - g.userData.y) * k; if (Math.abs(x - g.userData.x) > 3 || Math.abs(y - g.userData.y) > 3) { g.userData.x = x; g.userData.y = y }
    g.position.set(g.userData.x, -g.userData.y * SLOPE + .04 + lift, -g.userData.y);
  }
  for (let [n, g] of v.objMesh) if (!seen.has(n)) { v.scene.remove(g); g.traverse(q => q.geometry !== v.logGeo && q.geometry?.dispose?.()); v.objMesh.delete(n) }
}
function updateAvalanche(v, s, avY, dt) {
  let A = v.av, C = v.C, d = A.d, camY = -v.cam.p.z, vis = avY > camY - 140;
  A.im.visible = A.mass.visible = A.chunks.visible = vis; if (!vis) return;
  trkAt(C, avY, TRV); let cx = TRV.cx;
  A.balls.forEach((b, i) => {
    let x = cx + b.u * 85, yy = avY - b.row * 2.6 - (b.u * b.u) * 4 + Math.sin(v.time * b.sp + b.ph) * .5, hh = gy(C, x, yy) + b.r * (.45 + b.row * .25) + Math.abs(Math.sin(v.time * b.sp * 1.6 + b.ph)) * .7;
    let cp = v.camera.position, inCam = yy + b.r * .9 > -cp.z - 1 && Math.abs(x - cp.x) < b.r + 5; // palle davanti alla telecamera: nascoste, se no coprono la pista d.position.set(x, hh, -yy); d.rotation.set(v.time * b.sp * 2 + b.ph, b.ph, 0); d.scale.setScalar(inCam ? 0 : b.r * (1 + Math.sin(v.time * 2 + b.ph) * .06)); d.updateMatrix(); A.im.setMatrixAt(i, d.matrix);
  });
  A.im.instanceMatrix.needsUpdate = true;
  A.mass.position.set(cx, -(avY - 50) * SLOPE + 6, -(avY - 50));
  A.mass.rotation.x = -Math.atan(SLOPE);
  for (let i = 0; i < 18; i++) { let ph = v.time * (1.5 + (i % 3) * .4) + i * 1.7, x = cx + ((i * 37) % 60) - 30 + Math.sin(ph * .3) * 4, yy = avY + 1 + (i % 4) * .8, hh = gy(C, x, yy) + .5 + Math.abs(Math.sin(ph * 2)) * 1.6; let cd = Math.hypot(x - v.cam.p.x, -yy - v.cam.p.z); d.position.set(x, hh, -yy); d.rotation.set(ph * 2, ph, ph * 1.3); d.scale.setScalar(cd < 7 ? 0 : .3 + (i % 3) * .15); d.updateMatrix(); A.chunks.setMatrixAt(i, d.matrix) }
  A.chunks.instanceMatrix.needsUpdate = true;
  let n = Math.round(dt * (MOBILE ? 50 : 90)); for (let i = 0; i < n; i++) { let x = cx + (Math.random() * 2 - 1) * 40; emit(v, x, gy(C, x, avY) + Math.random() * 5, avY + .5, 1, { sp: 3, up: 3, size: 1.4 + Math.random() * 1.4, life: .9, vz: -9 - Math.random() * 6, g: 2, col: [.95, .97, 1] }) }
}
function updateParticles(v, dt) {
  let P = v.pt, n = 0;
  P.list = P.list.filter(q => (q.t += dt) < q.life);
  for (let q of P.list) {
    q.x += q.vx * dt; q.h += q.vh * dt; q.z += q.vz * dt; q.vh -= q.g * dt; q.vx *= .96; q.vz *= .96;
    let k = q.t / q.life; P.pos[n * 3] = q.x; P.pos[n * 3 + 1] = q.h; P.pos[n * 3 + 2] = q.z; P.col[n * 3] = q.c[0]; P.col[n * 3 + 1] = q.c[1]; P.col[n * 3 + 2] = q.c[2]; P.sz[n] = q.s * (1 + k * .8); P.al[n] = (1 - k) * .85; n++;
    if (n >= P.N) break;
  }
  P.g.setDrawRange(0, n); for (let a of ['position', 'color', 'size', 'alpha']) P.g.attributes[a].needsUpdate = true;
}
function drawMap(v, s, avY) {
  let c = v.stage.querySelector('#sl-map'); if (!c) return; let g = c.getContext('2d'), dpr = c.width / 30, C = v.C;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 30, v.h);
  let x = 15, top = v.w < 560 ? 150 : 128, bot = v.h - (v.portrait ? 270 : MOBILE ? 250 : 30), hh = bot - top; if (hh < 80) return;
  const Y = y => top + clamp(y / C.L, 0, 1) * hh;
  g.fillStyle = 'rgba(10,26,54,.55)'; g.beginPath(); g.roundRect ? g.roundRect(x - 7, top - 8, 14, hh + 16, 7) : g.rect(x - 7, top - 8, 14, hh + 16); g.fill();
  g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(x - 1.5, top, 3, hh);
  for (let F of C.forks) { g.fillStyle = 'rgba(150,220,255,.8)'; g.fillRect(x - 4, Y(F.a), 8, Y(F.b) - Y(F.a)) }
  if (avY > -10) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x - 6, top - 6, 12, Math.max(0, Y(avY) - top + 6)); g.fillStyle = '#ff4a4a'; g.fillRect(x - 7, Y(avY) - 1.5, 14, 3) }
  g.font = '12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏁', x, bot + 3);
  for (let p of [...s.players].sort((a, b) => (a.id === v.ctx.uid) - (b.id === v.ctx.uid))) { if (p.out) continue; let yy = Y(v.disp.get(p.id)?.y ?? p.y), me = p.id === v.ctx.uid; g.fillStyle = v.imgs[p.id].color; g.strokeStyle = '#fff'; g.lineWidth = me ? 2.5 : 1.5; g.beginPath(); g.arc(x, yy, me ? 6 : 4.5, 0, 6.283); g.fill(); g.stroke() }
}
function inkFx(v, me, s) {
  let el = v.stage.querySelector('#sl-ink'), on = me && me.inkT > s.tick && !me.out && !me.fin;
  if (!on) { if (el.style.display !== 'none') { el.style.display = 'none'; v.inkBlobs = 0 } return }
  if (v.inkBlobs !== me.inkT) { v.inkBlobs = me.inkT; let R = prng(me.inkT * 31 + 7), html = ''; for (let i = 0; i < 7; i++) { let sz = 16 + R() * 16, x = 8 + R() * 74, y = 18 + R() * 60; html += `<div style="left:${x}%;top:${y}%;width:${sz}vmin;height:${sz * (.8 + R() * .4)}vmin;transform:translate(-50%,-50%) rotate(${R() * 360}deg)"></div>` } el.innerHTML = html }
  el.style.display = 'block'; el.style.opacity = String(clamp((me.inkT - s.tick) / 25, 0, 1));
}

// ---------------------------------------------------------------------------------------------
// Eventi, HUD e conclusione
// ---------------------------------------------------------------------------------------------
const HIT_TXT = ['', 'Colpito dal razzo!', 'Colpito dal guscio!', 'Scivolato sulla banana!', 'Contro il tronco!', 'Preso dalla bomba!'];
function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', m = v.r.mini, uid = ctx.uid;
  if (now < m.startsAt) return;
  let fy = v.disp.get(focusOf(v, s).id)?.y ?? 0;
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    if (s.tick - e.t > 24) continue;
    let mine = e.id === uid, p = s.players.find(q => q.id === e.id), near = Math.abs(e.y - fy) < 40, gh = -e.y * SLOPE;
    if (e.k === 'ramp') { if (mine) { sfx(v, 'ramp'); v.ramps = (v.ramps || 0) + 1; if (v.ramps <= 3) banner(v, '🛷 Trampolino!', 'Premi SALTA in aria per il TRICK', 1100) } emit(v, e.x, gh, e.y, 10, { sp: 3, up: 4 }) }
    else if (e.k === 'trick') { if (mine) { sfx(v, 'trick'); banner(v, '✨ TRICK!', 'Turbo all’atterraggio', 900, 'gold') } emit(v, e.x, gh + 2.5, e.y, 18, { sp: 6, up: 3, size: .35, col: [1, .85, .25], g: 1, life: .6 }) }
    else if (e.k === 'boost') { if (mine) sfx(v, 'boost'); emit(v, e.x, gh + .5, e.y, 10, { sp: 3, up: 2, size: .35, col: [.5, .9, 1], g: 0 }) }
    else if (e.k === 'gate') { if (mine) sfx(v, 'gate'); emit(v, e.x, gh + 1, e.y, 12, { sp: 4, up: 3, size: .35, col: [.55, .85, 1], g: 1 }) }
    else if (e.k === 'hop') { if (mine) sfx(v, 'hop'); emit(v, e.x, gh, e.y, 5, { sp: 2, up: 2 }) }
    else if (e.k === 'land') { if (mine) sfx(v, 'land', .7); emit(v, e.x, gh, e.y, 10, { sp: 3, up: 2.5 }) }
    else if (e.k === 'crash') { if (mine || near) sfx(v, 'crash', mine ? 1 : .35); if (mine) { banner(v, '💥 Schianto!', 'Riparti, la valanga si avvicina!', 1100, 'bad'); v.shake = Math.max(v.shake, .7) } emit(v, e.x, gh + .5, e.y, 24, { sp: 5, up: 4, size: .7 }) }
    else if (e.k === 'fall') { if (mine) { sfx(v, 'fall'); banner(v, '🕳️ Nel crepaccio!', 'Serviva il trampolino o un salto', 1400, 'bad') } emit(v, e.x, gh, e.y, 14, { sp: 3, up: 3 }) }
    else if (e.k === 'short') { if (mine) { sfx(v, 'short'); banner(v, '🔀 Scorciatoia!', 'Ghiaccio veloce, ma attento ai crepacci', 1300, 'gold') } }
    else if (e.k === 'box') { if (mine) sfx(v, 'box'); emit(v, e.x, gh + 1.1, e.y, 16, { sp: 4, up: 3, size: .4, col: [1, .85, .3], g: 3, life: .5 }) }
    else if (e.k === 'got') { if (mine) { v.rollUntil = now + 400 } }
    else if (e.k === 'use') {
      let k = ITEM_KEYS[e.o], I = SLED_ITEMS[k];
      if (mine || near) sfx(v, k === 'rocket' ? 'rocket' : k === 'bomb' || k === 'shell' || k === 'banana' || k === 'log' ? 'throw' : k === 'shield' ? 'shield' : k === 'skis' ? 'skis' : k === 'ink' ? 'ink' : 'boost', mine ? 1 : .4);
      if (mine && (k === 'skis' || k === 'shield')) banner(v, I.icon + ' ' + I.name + '!', k === 'skis' ? 'Doppio trick e super turbo' : '5 secondi intoccabile', 1000, 'gold');
      else if (!mine && (k === 'rocket' || k === 'ink') && near) banner(v, I.icon + ' ' + name(e.id) + ' usa ' + I.name + '!', '', 900);
      if (k === 'mush' || k === 'dmush') emit(v, e.x, gh + .6, e.y - 1, 14, { sp: 3, up: 2, size: .4, col: [1, .45, .4], g: 1 })
    }
    else if (e.k === 'hit') { if (mine || near) sfx(v, 'hit', mine ? 1 : .4); if (mine) { banner(v, '💥 ' + HIT_TXT[e.o], 'Riparti subito!', 1100, 'bad'); v.shake = Math.max(v.shake, .6) } emit(v, e.x, gh + .8, e.y, 20, { sp: 5, up: 4, size: .5, col: e.o === 3 ? [1, .9, .3] : [1, 1, 1] }) }
    else if (e.k === 'block') { if (mine || near) sfx(v, 'block', mine ? 1 : .4); emit(v, e.x, gh + 1, e.y, 14, { sp: 5, up: 2, size: .3, col: [.5, .85, 1], g: 0 }) }
    else if (e.k === 'boom') { if (near) { sfx(v, 'boom', clamp(1 - Math.abs(e.y - fy) / 40, .3, 1)); v.shake = Math.max(v.shake, .5) } emit(v, e.x, gh + .6, e.y, 40, { sp: 8, up: 6, size: 1.1, col: [1, .6, .2], g: 3, life: .7 }); emit(v, e.x, gh + .6, e.y, 30, { sp: 6, up: 5, size: 1.2, g: 2, life: 1 }) }
    else if (e.k === 'bounce' || e.k === 'pop') { if (e.k === 'pop') emit(v, e.x, gh + .4, e.y, 10, { sp: 3, up: 3, size: .35, col: [.4, 1, .45] }) }
    else if (e.k === 'ink') { if (mine) { sfx(v, 'ink'); banner(v, '🦑 Inchiostro!', 'Non vedi bene per 5 secondi', 1100, 'bad') } }
    else if (e.k === 'fin') { if (mine) { sfx(v, 'fin'); banner(v, '🏁 Arrivato ' + p.place + '°!', p.place === 1 ? 'Primo al villaggio!' : 'Ce l’hai fatta, sei salvo!', 2200, 'good') } else if (p?.place === 1) banner(v, '🏁 ' + name(e.id) + ' taglia per primo il traguardo!', '', 1500, 'good'); try { if (mine) ctx.sfx?.('win') } catch { } }
    else if (e.k === 'eaten') { sfx(v, 'eaten', mine ? 1 : .5); if (mine) { banner(v, '🌨️ Travolto dalla valanga!', 'Ora fai il tifo per gli altri', 2200, 'bad'); v.shake = 1 } else if (!s.end) banner(v, '🌨️ ' + name(e.id) + ' è stato travolto!', '', 1300, 'bad'); emit(v, e.x, gh + 1, e.y, 40, { sp: 6, up: 6, size: 1.2 }) }
  }
  if (s.ev.length) v.evSeen = Math.max(v.evSeen, s.ev.at(-1).n);
  for (let [tk, txt] of [[600, 'La valanga accelera!'], [1100, 'La valanga è velocissima!']]) if (s.tick >= tk && s.tick < tk + 20 && v.ms !== tk) { v.ms = tk; banner(v, '🌨️ ' + txt, 'Non restare ultimo', 1400, 'bad') }
  if (s.end && !v.endShown) {
    v.endShown = true; let first = s.players.filter(p => p.fin).sort((a, b) => a.fin - b.fin)[0];
    if (first) banner(v, '🏁 Discesa finita!', 'Vince ' + (first.id === uid ? 'tu!' : name(first.id)), 2600, 'good');
    else banner(v, '🌨️ La valanga ha travolto tutti!', 'Conta chi è arrivato più lontano', 2600, 'bad');
  }
}
function avatar(v, id) { let a = v.imgs[id]; return `<span class="sl-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
function liveOrder(s) { let grp = p => p.fin ? 0 : !p.out ? 1 : 2; return [...s.players].sort((a, b) => grp(a) - grp(b) || (grp(a) === 0 ? a.fin - b.fin : grp(a) === 1 ? b.y - a.y : b.out - a.out)) }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.sl-wrap')?.querySelector(sel);
  let el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), left = s.end ? Math.max(0, SLED_MS - s.end * DT) : now < m.startsAt ? SLED_MS : Math.max(0, m.deadline - now);
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  let cl = q('#sl-clock'); if (cl && cl.textContent !== mm) cl.textContent = mm;
  let tm = q('#sl-timer'), sec = Math.ceil(left / 1000), ts = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); if (tm.textContent !== ts) tm.textContent = ts;
  let html = s.players.map(p => `<div class="sl-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.out ? 'out' : ''}" style="--ink:${v.imgs[p.id].color}">${avatar(v, p.id)}<i>${p.out ? '🌨️' : p.fin ? '🏁' + p.place : p.item ? SLED_ITEMS[p.item].icon : '🛷'}</i></div>`).join(''), top = q('#sl-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let ord = liveOrder(s), pos = q('#sl-pos'), ph = me ? `${ord.indexOf(me) + 1}°<small> / ${s.players.length}</small>` : '';
  if (pos.dataset.h !== ph) { pos.dataset.h = ph; pos.innerHTML = ph; pos.style.display = ph ? 'block' : 'none' }
  let dg = q('#sl-danger'), txt = '🏔️ Pronti in vetta', cls = '';
  if (now >= m.startsAt) {
    if (me?.fin) txt = '🏁 Al sicuro al villaggio'; else if (me?.out) txt = '🌨️ Travolto dalla valanga';
    else if (me) { let dd = Math.max(0, Math.round(me.y - s.av)); txt = '🌨️ Valanga a ' + dd + ' m'; cls = dd < 12 ? 'hot' : dd < 26 ? 'warn' : '' }
    else { let alive = s.players.filter(p => !p.out && !p.fin); txt = alive.length ? '🌨️ Valanga a ' + Math.max(0, Math.round(Math.min(...alive.map(p => p.y)) - s.av)) + ' m dall’ultimo' : '🏁 Discesa finita' }
  }
  if (dg.textContent !== txt) dg.textContent = txt; dg.className = 'sl-danger ' + cls;
  // oggetto in mano
  let it = q('#sl-item'), ub = q('#sl-use'), rolling = now < (v.rollUntil || 0), ih, ic = '';
  if (me && rolling) { ih = esc(SLED_ITEMS[ITEM_KEYS[Math.floor(now / 90) % ITEM_KEYS.length]].icon); ic = 'roll' }
  else if (me?.item) { let I = SLED_ITEMS[me.item]; ih = esc(I.icon) + (me.ic > 1 ? `<b>×${me.ic}</b>` : '') + `<small>${esc(I.name)}</small>`; ic = v.lastItem !== me.item + me.ic ? 'new' : '' }
  else { ih = '❓'; ic = 'empty' }
  if (it.dataset.h !== ih) { it.dataset.h = ih; it.innerHTML = ih; it.className = 'sl-item ' + ic; if (!rolling) v.lastItem = me?.item ? me.item + me.ic : '' }
  if (ub) { let on = !!me?.item && !rolling && racing(v), uh = me?.item && !rolling ? SLED_ITEMS[me.item].icon : '❓'; ub.classList.toggle('off', !on); let sp = ub.querySelector('span'); if (sp.textContent !== uh) sp.textContent = uh }
  let jb = q('#sl-jump'); if (jb && me) { let cd = clamp((me.jcd - s.tick) / JUMP_CD, 0, 1), tr = me.air > 3 && me.airK === 2 && !me.trick; jb.style.setProperty('--p', (1 - (me.air ? 0 : cd)).toFixed(2)); jb.classList.toggle('wait', !me.air && cd > 0); jb.classList.toggle('trick', tr); let lab = tr ? 'TRICK!<small>ORA!</small>' : 'SALTA<small>SPAZIO</small>'; if (jb.dataset.l !== lab) { jb.dataset.l = lab; jb.querySelector('b').innerHTML = lab } }
  if ((me?.out || (me?.fin && s.tick - me.fin > 50)) && !st.classList.contains('sl-spect')) st.classList.add('sl-spect');
  let wt = q('#sl-watch'), wtx = v.watch ? '👀 Stai guardando ' + (r.players[v.watch]?.name || 'Concorrente') : ''; if (wt.textContent !== wtx) wt.textContent = wtx;
  let intro = q('#sl-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 5600; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#sl-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#sl-banner'); b.className = 'sl-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
  return b;
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'], list = ids(r);
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · SLITTINO A VALANGA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(list.indexOf(x.id))};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '🏁 ' + fmtS(x.time) : x.eaten ? '🌨️ travolto a ' + x.dist + ' m' : '⏱️ ' + x.dist + ' m'} · ✨ ${x.tricks || 0} · 🎁 ${x.used || 0}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
