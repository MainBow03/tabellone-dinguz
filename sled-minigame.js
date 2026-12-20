// Star Party · Slittino a valanga
// Discesa sulla neve con lo slittino: tutti partono dalla vetta del Monte Brinamoro e scendono verso il villaggio,
// mentre dietro di loro si stacca una valanga che accelera e travolge chi resta indietro. Lungo la pista ci sono
// trampolini (in aria puoi fare un TRICK che dà il turbo all'atterraggio), porte turbo, lastre di ghiaccio veloci,
// neve fresca che rallenta, alberi, rocce e pupazzi di neve. Due volte la pista si divide: una corsia è una
// scorciatoia ghiacciata con i crepacci (da saltare col trampolino o con un saltello), l'altra è più lenta ma sicura.
// Vince chi taglia per primo il traguardo; chi viene travolto dalla valanga è fuori (più tardi vieni travolto,
// meglio ti classifichi). Dura al massimo 1:40, poi conta la distanza percorsa.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria). I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione
// crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad as sharedPad } from './touch-pad.js?v=2';

export const SLED_MS = 100000;
export const SLED_DT = 50;
const DT = SLED_DT, TICKS = SLED_MS / DT, H = DT / 1000;
const TOUR = 8000, GRACE = 4000, END_SHOW = 3000;
export const SL_LEN = 1250;
const SEG = 70, OFF = 90, BK = 8;
// Fisica (unità al secondo / tick)
const MAXS = 22, ICE_S = 27.5, DEEP_S = 12.5, BOOST_ADD = 9, LAT = 14, PR = .62, EDGE = 4.5;
const HOP_T = 9, RAMP_T = 22, JUMP_CD = 34, STUN_T = 16, FALL_T = 30, INV_T = 34, BOOST_T = 30, TRICK_BOOST = 26;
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

// Comando: 1 = sinistra, 2 = destra, 4 = SALTA / TRICK, 8 = pad poco inclinato (sterza piano).
export const sledValidMask = m => Number.isInteger(m) && m >= 0 && m <= 15;
export function sledMaskFor(x, jump) {
  let m = 0;
  if (x < -.15) m = 1; else if (x > .15) m = 2;
  if (m && Math.abs(x) < .55) m |= 8;
  return m | (jump ? 4 : 0);
}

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
  const bucket = list => { let b = []; for (let o of list) { let lo = Math.floor(((o.y0 ?? o.y) - 4) / BK), hi = Math.floor(((o.y1 ?? o.y) + 4) / BK); for (let j = lo; j <= hi; j++) { if (j < -20) continue; (b[j + 20] ||= []).push(o) } } return b };
  C.bObs = bucket(C.obs); C.bRamps = bucket(C.ramps); C.bGates = bucket(C.gates); C.bPads = bucket(C.pads); C.bCrevs = bucket(C.crevs);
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
  let s = { tick: 0, seed, end: 0, av: AV_START, avV: AV0, ev: [], evn: 0, fins: 0, outs: 0, brk: {} };
  s.players = list.map((id, i) => {
    let x = C.cx[OFF] + (i - (n - 1) / 2) * Math.min(2.6, (C.HW * 2 - 3) / Math.max(1, n - 1));
    return { id, i, x, y: -2 - (i % 2) * 1.2, vx: 0, sp: 0, air: 0, airMax: 0, airK: 0, trick: 0, tricks: 0, jcd: 0, stun: 0, inv: 0, boost: 0, out: 0, fin: 0, place: 0, mask: 0, prev: 0, last: 0, crashes: 0, gates: 0, ramps: 0, falls: 0, skill: skillOf(r, id), goal: x, cmd: null, daze: 0, sc: 0, fk: 0 };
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
  p.cmd = { dir, k, jump };
  return p.cmd;
}

function crash(s, p, t, dx, o) {
  p.stun = t + STUN_T; p.inv = t + INV_T; p.sp = 4; p.vx = (dx >= 0 ? 1 : -1) * 7; p.crashes++; p.boost = 0;
  ev(s, 'crash', p, p.x, p.y, o ? o.i : -1);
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
    let dir = 0, k = 1, jump = false;
    if (cpuAt(r, p.id, t)) { let c = cpuCmd(r, s, C, p, t); dir = c.dir; k = c.k; jump = c.jump }
    else {
      if (t - p.last > 40) p.mask = 0;
      dir = (p.mask & 2 ? 1 : 0) - (p.mask & 1 ? 1 : 0); if (p.mask & 8) k = .5;
      jump = !!(p.mask & 4) && !(p.prev & 4);
      p.prev = p.mask;
    }
    trkAt(C, p.y, tr);
    let pad = padAt(C, p.x, p.y), off = absN(p.x - tr.cx) > tr.hw, ice = pad === 'ice' && !off, deep = pad === 'deep' || off;
    p.sc = ice ? 1 : deep ? 2 : 0;
    let stun = p.stun > t, target = stun ? 3 : ice ? ICE_S : deep ? DEEP_S : MAXS;
    if (p.boost > t && !stun) target += BOOST_ADD;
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
      if (!p.air) { if (p.trick) { p.boost = t + TRICK_BOOST; ev(s, 'boost', p) } p.trick = 0; p.airK = 0; ev(s, 'land', p) }
    }
    if (jump && !p.air && t >= p.jcd && !stun) { p.air = HOP_T; p.airMax = HOP_T; p.airK = 1; p.jcd = t + JUMP_CD; ev(s, 'hop', p) }
    else if (jump && p.air > 3 && p.airK === 2 && !p.trick) { p.trick = 1; p.tricks++; ev(s, 'trick', p) }
    // trampolini, porte, crepacci, ostacoli
    if (!p.air && !stun) near(C.bRamps, y0 - 2, p.y + 2, o => {
      if (absN(p.x - o.x) < o.w && y0 <= o.y + 1.2 && p.y >= o.y - 1.2) { p.air = RAMP_T; p.airMax = RAMP_T; p.airK = 2; p.trick = 0; p.sp = Math.max(p.sp, 20) + 4; p.ramps++; ev(s, 'ramp', p); return true }
    });
    near(C.bGates, y0 - 1, p.y + 1, o => { if (y0 < o.y && p.y >= o.y && absN(p.x - o.x) < o.w && !stun) { p.boost = t + BOOST_T; p.gates++; ev(s, 'gate', p) } });
    if (!p.air && !stun) near(C.bCrevs, y0, p.y, o => {
      if (p.y >= o.y0 && p.y <= o.y1 && absN(p.x - trkAt(C, p.y, TR).cx - o.u) < o.w) { ev(s, 'fall', p); p.stun = t + FALL_T; p.inv = t + FALL_T + 16; p.y = o.y1 + .8; p.sp = 4; p.vx = 0; p.falls++; p.boost = 0; return true }
    });
    if (p.inv <= t && p.stun <= t && !(p.air && p.airK === 2)) near(C.bObs, p.y - 2, p.y + 2, o => {
      if (s.brk[o.i] || (p.air && !o.tall)) return;
      let dx = p.x - o.x, dy = p.y - o.y;
      let hit = o.k === 'log' ? absN(dx) < o.w + PR * .6 && absN(dy) < o.r + PR * .7 : dx * dx + dy * dy < (o.r + PR) * (o.r + PR);
      if (hit) { if (o.k === 'snowman') s.brk[o.i] = t; crash(s, p, t, o.k === 'log' ? (p.i % 2 ? 1 : -1) : dx, o); return true }
    });
    if (p.fk !== 3) { let fi = sledForkAt(C, p.y); if (fi >= 0 && !(p.fk & (1 << fi)) && p.y > C.forks[fi].a + 30) { p.fk |= 1 << fi; trkAt(C, p.y, tr); if ((p.x > tr.cx ? 1 : -1) === C.forks[fi].s) ev(s, 'short', p) } }
    if (p.y >= C.L) { p.fin = t; p.place = ++s.fins; ev(s, 'fin', p) }
    else if (p.y < s.av + .4) { p.out = t; s.outs++; p.vx = 0; ev(s, 'eaten', p) }
  }
  // gli slittini si urtano
  let live = s.players.filter(p => !p.out && !p.fin);
  for (let a = 0; a < live.length; a++)for (let b = a + 1; b < live.length; b++) {
    let A = live[a], B = live[b]; if ((A.air > 0) !== (B.air > 0)) continue;
    let dx = B.x - A.x, dy = B.y - A.y; if (absN(dy) > 1.5 || absN(dx) > 1.25) continue;
    let push = (1.25 - absN(dx)) / 2, sg = dx > 0 ? 1 : dx < 0 ? -1 : (A.i < B.i ? 1 : -1);
    A.x -= sg * push; B.x += sg * push; let vx = A.vx; A.vx = B.vx * .6 - sg * 2; B.vx = vx * .6 + sg * 2;
    if (dy > 0) A.sp *= .97; else B.sp *= .97;
  }
  if (!live.length) s.end = t;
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
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !!p.fin, eaten: !!p.out, time: (p.fin || p.out || end) * DT, dist: Math.round(clampN(p.y, 0, L)), score: Math.round(clampN(p.y, 0, L)), tricks: p.tricks, crashes: p.crashes, gates: p.gates }));
}
export function sledRows(r, now) { let m = r.mini; return rowsOf(sledSim(r, Math.min(now, m.deadline))) }
export function sledComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'sled' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = sledSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __sledTest = { initial, step, sledCourse, trkAt, cpuCmd, rowsOf, padAt, TICKS, DT, MAXS };

// =============================================================================================
// Vista (canvas 2D dall'alto, un po' inclinata): la telecamera segue il tuo slittino, la valanga arriva
// dall'alto dello schermo. Personaggi = PNG del roster seduti sullo slittino del loro colore.
// =============================================================================================
const YS = .8, CHAR_H = 2.25;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = ms => (Math.max(0, ms) / 1000).toFixed(1) + ' s';
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const INKS = ['#ff4b5c', '#3b8bff', '#3fd46a', '#ffd23f', '#b46bff', '#ff8a2a', '#ff6fc8', '#38d9ff'];
const THEME = [
  { powder: ['#e6eefa', '#d3e0f3'], groom: '#f7fbff', groove: 'rgba(150,180,225,.35)', edge: '#a9c3ea', pine: ['#1f5a44', '#2c7a58', '#3d9468'], rock: '#7d8798', sky: '#cfe0f6', label: 'MONTE BRINAMORO', tint: 'rgba(255,240,220,0)' },
  { powder: ['#cdd8f2', '#b7c4e8'], groom: '#eaf0ff', groove: 'rgba(120,140,220,.35)', edge: '#8f9fe0', pine: ['#173a46', '#1f5560', '#2a6e70'], rock: '#6a7090', sky: '#1a2050', label: 'BOSCO DELL’AURORA', tint: 'rgba(60,40,140,.10)', aurora: 1 }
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
.sl-stage canvas.sl-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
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
.sl-spect .sl-pad,.sl-spect .sl-jump,.sl-spect .sl-help{display:none}
.sl-watch{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);z-index:5;display:none;padding:4px 14px;border-radius:999px;background:#0a1a36c8;font-weight:900;font-size:.85rem;pointer-events:none;white-space:nowrap}
.sl-spect .sl-watch{display:block}
.sl-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.sl-pad{opacity:.45}.sl-jump{width:96px;height:96px;opacity:.85}}
@media(pointer:coarse){.sl-help{display:none}}
@media(max-width:980px){.sl-head{display:none}.sl-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.sl-chip{font-size:.74rem;padding:2px 7px 2px 2px}.sl-chip .sl-av{width:22px;height:22px}.sl-pad{width:136px;height:136px;left:10px;bottom:14px}.sl-stick{width:54px;height:54px}.sl-jump{width:104px;height:104px;right:10px;bottom:24px}.sl-danger{top:auto;bottom:168px;font-size:.8rem}.sl-pos{top:80px;font-size:1.25rem}}
@media(max-height:520px) and (orientation:landscape){.sl-head{display:none}.sl-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.sl-pad{width:124px;height:124px;left:12px;bottom:12px}.sl-jump{width:94px;height:94px;bottom:20px}.sl-intro{transform:translateX(-50%) scale(.78);transform-origin:50% 100%;bottom:2%}.sl-chip{font-size:.72rem}.sl-chip .sl-av{width:20px;height:20px}.sl-timer{top:38px;font-size:1.05rem}.sl-pos{top:72px;font-size:1.15rem}.sl-danger{top:38px}}
`;

export function sledDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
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
    if (!document.getElementById('sl-style')) { let st = document.createElement('style'); st.id = 'sl-style'; st.textContent = css; document.head.append(st) }
    let C = courseOf(r), TH = SLED_THEMES[C.theme], list = ids(r);
    ctx.app.innerHTML = `<section class="sl-wrap"><header class="sl-head"><div><small class="eyebrow">STAR PARTY · ${esc(TH.name.toUpperCase())}</small><h1>Slittino a valanga!</h1><p>Scendi a tutta velocità · <b>la valanga travolge chi resta indietro</b></p></div><div class="sl-clock"><small>TEMPO</small><b id="sl-clock">00:00</b></div></header>
<div class="sl-stage" id="sl-stage"><canvas class="sl-cv" id="sl-cv"></canvas>
<div class="sl-top" id="sl-top"></div><div class="sl-timer" id="sl-timer">1:40</div><div class="sl-pos" id="sl-pos"></div><div class="sl-danger" id="sl-danger">🏔️ Pronti in vetta</div>
<div class="sl-intro" id="sl-intro"><small>STAR PARTY · MINIGIOCO · ${TH.icon} ${esc(TH.name.toUpperCase())}</small><h2>🛷 SLITTINO A VALANGA!</h2>
<p>Una valanga si stacca dalla vetta e <b>accelera sempre di più</b>: scendi più veloce che puoi! Se ti raggiunge sei fuori. Vince chi taglia per primo il traguardo.</p>
<div class="sl-legend"><span>🛷 Trampolino: in aria premi SALTA per il <b>TRICK</b> = turbo</span><span>🚩 Porta turbo</span><span>🧊 Ghiaccio veloce</span><span>❄️ Neve fresca lenta</span><span>🔀 Scorciatoia coi crepacci</span></div>
<p>Sterza con A/D o ← → (o il pad) · SALTA con SPAZIO per scavalcare rocce, tronchi e crepacci.</p></div>
<div class="sl-count" id="sl-count"><span>3</span></div><div class="sl-banner" id="sl-banner"></div>
<div class="sl-watch" id="sl-watch"></div>
<div class="sl-pad" id="sl-pad" role="application" aria-label="Sterzo"><div class="sl-stick" id="sl-stick"></div></div>
<button class="sl-jump" id="sl-jump" aria-label="Salta"><b>SALTA<small>SPAZIO</small></b></button>
<p class="sl-help">A/D o frecce ← → per sterzare · SPAZIO salta (in aria dopo un trampolino: TRICK!)</p>
</div></section>`;
    let stage = ctx.app.querySelector('#sl-stage'), canvas = stage.querySelector('#sl-cv');
    let v = view = { key: m.crownKey, r, ctx, stage, canvas, g: canvas.getContext('2d'), C, th: THEME[C.theme], imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, jumpUntil: 0, raf: 0, lastFrame: 0, disp: new Map(), fx: [], parts: [], flakes: [], evSeen: 0, count: -1, shake: 0, hudAt: 0, w: 0, h: 0, dpr: 1, bot: /slbot/.test(location.hash), time: 0, recapShown: false, endShown: false, cam: null, rumbleAt: 0, watch: '' };
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    list.forEach((id, i) => {
      let ch = ctx.roster?.[r.players[id]?.char], img = null;
      if (ch?.img) { img = new Image(); img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { if (ch.marbleImg && img.src !== ch.marbleImg) img.src = ch.marbleImg; else img.failed = true }; img.src = ch.img }
      v.imgs[id] = { img, icon: ch?.icon || '★', src: ch?.img || '', color: inkOf(i) };
    });
    stage.querySelector('#sl-pad').style.setProperty('--ink', v.imgs[ctx.uid]?.color || '#bfe8ff');
    buildSprites(v);
    if (!playing(v)) stage.classList.add('sl-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    sharedPad({ pad: stage.querySelector('#sl-pad'), stick: stage.querySelector('#sl-stick'), on, axis: 'x', tuning: { travel: .42, look: .336, dead: .12, curve: 1.2 }, set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    on(stage.querySelector('#sl-jump'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressJump(v) }, { passive: false });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (KEYS[e.code] !== undefined || e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'KeyJ' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) pressJump(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    on(stage, 'pointerdown', () => unlockAudio(v));
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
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
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), x = 0;
  for (let c in KEYS) if (v.keys.has(c)) x += KEYS[c];
  if (!x) x = v.padX;
  let mask = sledMaskFor(x, cur + 1 <= v.jumpUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#slbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && !me.out && !me.fin) { let b = v.botState ||= { goal: me.x, cmd: null }, q = { ...me, skill: 1, goal: b.goal, cmd: b.cmd, daze: 0 }, c = cpuCmd(v.r, v.sim, v.C, q, v.sim.tick + 1); b.goal = q.goal; b.cmd = q.cmd; mask = sledMaskFor(c.dir * c.k, c.jump) }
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
  let vol = sfxVolume() * k; if (!vol) return;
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
  else if (kind === 'fin') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .22, .3, i * .1)) }
}

// ---------------------------------------------------------------------------------------------
// Sprite
// ---------------------------------------------------------------------------------------------
function mkCanvas(w, h) { let c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
function radial(size, stops) { let c = mkCanvas(size, size), g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([k, col]) => gr.addColorStop(k, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size); return c }
function buildSprites(v) {
  let th = v.th;
  // tessera di neve fresca (puntini e gobbe) che scorre con la telecamera
  let tile = mkCanvas(256, 256), g = tile.getContext('2d');
  g.fillStyle = th.powder[0]; g.fillRect(0, 0, 256, 256);
  let s = 11; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 };
  for (let i = 0; i < 70; i++) { let x = rnd() * 256, y = rnd() * 256, r = 6 + rnd() * 18; for (let dx of [-256, 0, 256]) for (let dy of [-256, 0, 256]) { let q = g.createRadialGradient(x + dx - r * .3, y + dy - r * .4, 0, x + dx, y + dy, r); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(.7, 'rgba(255,255,255,.08)'); q.addColorStop(1, 'rgba(120,150,210,.10)'); g.fillStyle = q; g.beginPath(); g.ellipse(x + dx, y + dy, r, r * .6, 0, 0, TAU); g.fill() } }
  for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.8)' : 'rgba(140,170,220,.25)'; g.fillRect(rnd() * 256, rnd() * 256, 1.4, 1.4) }
  v.spr = {
    tile,
    glow: radial(64, [[0, 'rgba(255,255,255,1)'], [.3, 'rgba(220,240,255,.7)'], [1, 'rgba(180,220,255,0)']]),
    shadow: radial(64, [[0, 'rgba(40,60,110,.45)'], [.6, 'rgba(40,60,110,.22)'], [1, 'rgba(40,60,110,0)']]),
    puff: radial(64, [[0, 'rgba(255,255,255,1)'], [.55, 'rgba(250,252,255,.9)'], [.8, 'rgba(220,232,250,.5)'], [1, 'rgba(200,215,240,0)']]),
    apuff: (() => { let c = mkCanvas(96, 96), q = c.getContext('2d'), gr = q.createRadialGradient(36, 32, 4, 48, 48, 47); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.45, '#eef4ff'); gr.addColorStop(.8, '#a9bde0'); gr.addColorStop(.97, 'rgba(120,145,200,.9)'); gr.addColorStop(1, 'rgba(120,145,200,0)'); q.fillStyle = gr; q.beginPath(); q.arc(48, 48, 47, 0, TAU); q.fill(); return c })(),
    spark: radial(32, [[0, 'rgba(255,255,255,1)'], [.3, 'rgba(255,240,150,.9)'], [1, 'rgba(255,190,60,0)']]),
    boost: radial(32, [[0, 'rgba(255,255,255,1)'], [.3, 'rgba(150,230,255,.9)'], [1, 'rgba(60,160,255,0)']])
  };
  v.pine = [];
  for (let k = 0; k < 3; k++) {
    let c = mkCanvas(120, 170), q = c.getContext('2d'), cx = 60;
    q.fillStyle = '#5a3a22'; q.fillRect(cx - 7, 140, 14, 26);
    for (let j = 0; j < 4; j++) {
      let top = 8 + j * 32, wdt = 30 + j * 14 + k * 3, bot = top + 56;
      q.fillStyle = th.pine[j % 3]; q.beginPath(); q.moveTo(cx, top); q.lineTo(cx + wdt, bot); q.lineTo(cx - wdt, bot); q.closePath(); q.fill();
      q.fillStyle = 'rgba(0,0,0,.18)'; q.beginPath(); q.moveTo(cx, top); q.lineTo(cx + wdt, bot); q.lineTo(cx + 4, bot); q.closePath(); q.fill();
      q.fillStyle = '#fff'; q.beginPath(); q.moveTo(cx, top); q.lineTo(cx + wdt * .5, top + 28); q.quadraticCurveTo(cx + wdt * .15, top + 22, cx, top + 30); q.quadraticCurveTo(cx - wdt * .2, top + 22, cx - wdt * .55, top + 30); q.closePath(); q.fill();
    }
    v.pine.push(c);
  }
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.dpr = dpr;
  v.canvas.width = Math.round(v.w * dpr); v.canvas.height = Math.round(v.h * dpr);
  let portrait = v.h > v.w * 1.1, refW = v.C.HW * 2 + (portrait ? 5 : 14);
  v.z = Math.min(v.w / refW, v.h / (52 * YS)); v.portrait = portrait;
  v.cs = clamp(30 / v.z, 1, 1.6);
  v.fy0 = portrait ? .3 : v.h < 500 ? .36 : .27; v.fy = v.h * v.fy0;
}
const SX = (v, x) => v.w / 2 + (x - v.camX) * v.z + v.shx, SY = (v, y) => v.fy + (y - v.camY) * v.z * YS + v.shy;

// ---------------------------------------------------------------------------------------------
// Disegno
// ---------------------------------------------------------------------------------------------
const hgtOf = (p, alpha) => { if (!p.air || !p.airMax) return 0; let u = clamp(1 - (p.air - alpha) / p.airMax, 0, 1); return 4 * u * (1 - u) * (p.airK === 2 ? 2.5 : .95) };
function imgOk(img) { return img && !img.failed && img.complete && img.naturalWidth > 0 }
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && !me.out && (!me.fin || s.tick - me.fin < 50)) { v.watch = ''; return me }
  let alive = s.players.filter(p => !p.out && !p.fin);
  let pick = alive.sort((a, b) => b.y - a.y)[0] || me || s.players[0];
  v.watch = pick && pick !== me ? pick.id : '';
  return pick;
}
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), g = v.g, z = v.z, C = v.C;
  v.time += dt;
  let s = v.sim = mySim(v), started = now >= m.startsAt;
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  let me = s.players.find(p => p.id === ctx.uid);
  // posizioni visualizzate (ammorbidite)
  for (let p of s.players) {
    let d = v.disp.get(p.id), run = !p.out && !s.end, tx = p.x + (run ? p.vx * alpha * H : 0), ty = p.y + (run || p.fin ? p.sp * alpha * H : 0);
    if (!d) { d = { x: tx, y: ty, spin: 0, lean: 0, trickAt: -1 }; v.disp.set(p.id, d) }
    let k = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .07));
    if (Math.abs(tx - d.x) > 4 || Math.abs(ty - d.y) > 6) { d.x = tx; d.y = ty } else { d.x += (tx - d.x) * k; d.y += (ty - d.y) * k }
    d.h = hgtOf(p, alpha); d.lean += (clamp(p.vx / 40, -.3, .3) - d.lean) * Math.min(1, dt * 10);
    if (p.trick && p.air) { d.spin += dt * 13 } else if (d.spin) { d.spin = 0 }
  }
  events(v, s, me, now);
  // telecamera
  let f = focusOf(v, s), fd = v.disp.get(f.id), tcY = fd.y, tcX = lerp(trkAt(C, fd.y + 8, TR).cx, fd.x, v.portrait ? .7 : .45), mx = v.w * (v.portrait ? .3 : .38) / v.z; tcX = clamp(tcX, fd.x - mx, fd.x + mx);
  if (!started) {
    let tau = (now - (m.tourAt || now)) / 1000, k = sm(clamp((tau - .6) / 5, 0, 1));
    tcY = lerp(C.L - 10, fd.y, k); tcX = lerp(trkAt(C, tcY + 8, TR).cx, tcX, k);
  }
  if (!v.cam) v.cam = { x: tcX, y: tcY };
  let ck = Math.min(1, dt * (started ? 9 : 14));
  if (Math.abs(tcY - v.cam.y) > 60 && started) { v.cam.x = tcX; v.cam.y = tcY } else { v.cam.x += (tcX - v.cam.x) * ck; v.cam.y += (tcY - v.cam.y) * ck }
  v.camX = v.cam.x; v.camY = v.cam.y;
  let avY = s.av + (started && !s.end ? s.avV * alpha * H : 0), avD = fd.y - avY;
  // con la valanga vicina la telecamera scende un po' per fartela vedere alle spalle
  let close = started && !s.end && !f.out && !f.fin ? clamp(1 - (avD - 6) / 34, 0, 1) : 0, fyT = v.h * lerp(v.fy0, .5, close);
  v.fy += (fyT - v.fy) * Math.min(1, dt * 3);
  v.shake = Math.max(v.shake - dt * 2.4, started && !s.end && avD < 20 && !f.out ? (1 - avD / 20) * .35 : 0);
  v.shx = (Math.random() - .5) * v.shake * 12; v.shy = (Math.random() - .5) * v.shake * 9;
  if (started && !s.end && avD < 42 && v.time - v.rumbleAt > .7) { v.rumbleAt = v.time; sfx(v, 'rumble', clamp(1 - avD / 42, .15, 1)) }
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  let y0 = v.camY - v.fy / (z * YS) - 6, y1 = v.camY + (v.h - v.fy) / (z * YS) + 8;
  drawGround(v, g, s, y0, y1);
  drawSprites(v, g, s, y0, y1, me);
  drawAvalanche(v, g, s, avY, dt);
  drawFx(v, g, dt);
  drawSnow(v, g, dt, f);
  drawMap(v, g, s, avY);
  if (!started) { let tau = (now - (m.tourAt || now)) / 1000; if (tau > 5.6 && m.startsAt - now > 3300) { g.fillStyle = `rgba(8,20,50,${clamp((tau - 5.6) * .5, 0, .3)})`; g.fillRect(0, 0, v.w, v.h) } }
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
}

function drawGround(v, g, s, y0, y1) {
  let C = v.C, z = v.z, th = v.th, w = v.w, h = v.h, t = { cx: 0, hw: 0, ih: 0 };
  // neve fresca fuori pista (tessera che scorre)
  let T = 256, ox = (((-v.camX * z + w / 2) % T) + T) % T - T, oy = (((-v.camY * z * YS + v.fy) % T) + T) % T - T;
  for (let x = ox + v.shx; x < w; x += T) for (let y = oy + v.shy; y < h; y += T) g.drawImage(v.spr.tile, x, y, T + 1, T + 1);
  if (th.tint) { g.fillStyle = th.tint; g.fillRect(0, 0, w, h) }
  // pista battuta
  let L = [], R = [], st = 1.5, ya = Math.max(y0, -OFF + 1), yb = Math.min(y1, C.L + 60);
  for (let y = ya; y <= yb + st; y += st) { trkAt(C, y, t); L.push([SX(v, t.cx - t.hw), SY(v, y)]); R.push([SX(v, t.cx + t.hw), SY(v, y)]) }
  if (L.length > 1) {
    g.save();
    g.beginPath(); L.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.closePath();
    g.shadowColor = 'rgba(60,90,150,.35)'; g.shadowBlur = z * .8; g.fillStyle = th.groom; g.fill(); g.shadowBlur = 0;
    g.clip();
    // righe del gatto delle nevi
    g.strokeStyle = th.groove; g.lineWidth = Math.max(1, z * .06);
    for (let u = -1; u <= 1.001; u += .14) { g.beginPath(); for (let y = ya; y <= yb + st; y += st * 2) { trkAt(C, y, t); let x = SX(v, t.cx + u * t.hw), yy = SY(v, y); y === ya ? g.moveTo(x, yy) : g.lineTo(x, yy) } g.stroke() }
    g.restore();
    g.lineWidth = Math.max(2, z * .3); g.strokeStyle = th.edge; g.lineJoin = 'round';
    for (let side of [L, R]) { g.beginPath(); side.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke() }
    // paletti di bordo pista
    for (let y = Math.ceil(ya / 9) * 9; y <= yb; y += 9) { trkAt(C, y, t); for (let sd of [-1, 1]) { let x = SX(v, t.cx + sd * (t.hw + .4)), yy = SY(v, y); g.fillStyle = (y / 9) % 2 ? '#ff5a4a' : '#3a7aff'; g.fillRect(x - z * .09, yy - z * 1.1, z * .18, z * 1.1); g.fillStyle = 'rgba(40,60,110,.25)'; g.beginPath(); g.ellipse(x + z * .3, yy, z * .4, z * .1, 0, 0, TAU); g.fill() } }
  }
  // isola del bivio (rocce e neve)
  let I = [], J = [];
  for (let y = ya; y <= yb + st; y += st) { trkAt(C, y, t); if (t.ih > .3) { I.push([SX(v, t.cx - t.ih), SY(v, y)]); J.push([SX(v, t.cx + t.ih), SY(v, y)]) } else if (I.length) { drawIsland(v, g, I, J); I = []; J = [] } }
  if (I.length) drawIsland(v, g, I, J);
  // piastre: ghiaccio e neve fresca
  near(C.bPads, y0, y1, p => {
    let a = Math.max(p.y0, y0), b = Math.min(p.y1, y1); if (a >= b) return;
    let PL = [], PR2 = [];
    for (let y = a; y <= b + .01; y += Math.min(1.5, b - a || 1)) { trkAt(C, y, t); let e = Math.min(1, (y - p.y0) / 2.5, (p.y1 - y) / 2.5), ww = p.w * (.55 + .45 * Math.sqrt(clamp(e, 0, 1))); PL.push([SX(v, t.cx + p.u - ww), SY(v, y)]); PR2.push([SX(v, t.cx + p.u + ww), SY(v, y)]) }
    g.beginPath(); PL.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = PR2.length - 1; i >= 0; i--) g.lineTo(PR2[i][0], PR2[i][1]); g.closePath();
    if (p.k === 'ice') {
      let gy0 = SY(v, a), gr = g.createLinearGradient(0, gy0, 0, SY(v, b)); gr.addColorStop(0, '#9fe0ff'); gr.addColorStop(.5, '#c8f0ff'); gr.addColorStop(1, '#8fd0ff'); g.fillStyle = gr; g.globalAlpha = .9; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1.5, z * .12); g.stroke();
      g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, z * .1);
      for (let yy = Math.ceil(a / 4) * 4; yy < b; yy += 4) { trkAt(C, yy, t); let x = SX(v, t.cx + p.u - p.w * .6), q = SY(v, yy); g.beginPath(); g.moveTo(x, q); g.lineTo(x + z * p.w * .5, q + z * 1.6); g.moveTo(x + z * p.w * .7, q + z * .4); g.lineTo(x + z * p.w * 1.0, q + z * 1.4); g.stroke() }
      g.restore();
    } else {
      g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
      g.save(); g.clip();
      for (let yy = Math.floor(a); yy < b; yy += 1.6) for (let j = -2; j <= 2; j++) { trkAt(C, yy, t); let rr = unit(Math.floor(yy * 7) * 31 + j + 9); let x = SX(v, t.cx + p.u + j * p.w * .42 + (rr - .5)), q = SY(v, yy); g.fillStyle = 'rgba(150,175,225,.35)'; g.beginPath(); g.ellipse(x + z * .2, q + z * .25, z * .9, z * .35, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, q, z * .85, z * .38, 0, 0, TAU); g.fill() }
      g.restore();
    }
  });
  // crepacci
  near(C.bCrevs, y0, y1, o => {
    trkAt(C, (o.y0 + o.y1) / 2, t); let x0 = t.cx + o.u - o.w, x1 = t.cx + o.u + o.w, n = 12;
    g.beginPath();
    for (let i = 0; i <= n; i++) { let x = lerp(x0, x1, i / n), j = unit(i * 13 + o.y0 * 7) * .9; g[i ? 'lineTo' : 'moveTo'](SX(v, x), SY(v, o.y0 + j)) }
    for (let i = n; i >= 0; i--) { let x = lerp(x0, x1, i / n), j = unit(i * 17 + o.y1 * 5) * .9; g.lineTo(SX(v, x), SY(v, o.y1 - j)) }
    g.closePath();
    let gr = g.createLinearGradient(0, SY(v, o.y0), 0, SY(v, o.y1)); gr.addColorStop(0, '#0a1f4a'); gr.addColorStop(.6, '#163a7a'); gr.addColorStop(1, '#5aa0e0'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#d8f2ff'; g.lineWidth = Math.max(2, z * .18); g.stroke();
    for (let sd of [-1, 1]) { let x = SX(v, t.cx + o.u + sd * (o.w + .3)), yy = SY(v, o.y0 - 1); g.fillStyle = '#5a3a22'; g.fillRect(x - z * .07, yy - z * 1.4, z * .14, z * 1.4); g.fillStyle = '#ff3a3a'; g.beginPath(); g.moveTo(x, yy - z * 1.4); g.lineTo(x + z * .7 * -sd, yy - z * 1.15); g.lineTo(x, yy - z * .9); g.fill() }
  });
  // trampolini
  near(C.bRamps, y0, y1, o => {
    let xa = SX(v, o.x - o.w), xb = SX(v, o.x + o.w), ya2 = SY(v, o.y - 1.8), yb2 = SY(v, o.y + 1.2), lift = z * .7;
    g.fillStyle = 'rgba(40,60,110,.28)'; g.fillRect(xa + z * .3, yb2 - z * .1, xb - xa, z * .5);
    g.fillStyle = '#8a5a30'; g.fillRect(xa, yb2 - lift, xb - xa, lift);
    g.fillStyle = '#6a4220'; for (let k = 1; k < 4; k++) g.fillRect(xa + (xb - xa) * k / 4 - 1, yb2 - lift, 2, lift);
    let gr = g.createLinearGradient(0, ya2, 0, yb2 - lift); gr.addColorStop(0, '#e8f4ff'); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(xa, ya2); g.lineTo(xb, ya2); g.lineTo(xb, yb2 - lift); g.lineTo(xa, yb2 - lift); g.closePath(); g.fill(); g.strokeStyle = '#ffb43a'; g.lineWidth = Math.max(2, z * .14); g.stroke();
    g.fillStyle = '#ff8a2a'; for (let k = 0; k < 2; k++) { let cy = lerp(ya2, yb2 - lift, .3 + k * .35), cx = (xa + xb) / 2, aw = (xb - xa) * .28; g.beginPath(); g.moveTo(cx - aw, cy - z * .25); g.lineTo(cx, cy + z * .2); g.lineTo(cx + aw, cy - z * .25); g.lineTo(cx + aw, cy); g.lineTo(cx, cy + z * .45); g.lineTo(cx - aw, cy); g.closePath(); g.fill() }
  });
  // linee di partenza e traguardo
  for (let [yy, kind] of [[0, 0], [C.L, 1]]) {
    if (yy < y0 - 2 || yy > y1 + 2) continue;
    trkAt(C, yy, t); let xa = SX(v, t.cx - t.hw), xb = SX(v, t.cx + t.hw), q = SY(v, yy), cw = z * .8, n = Math.ceil((xb - xa) / cw);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? (kind ? '#111' : '#3a7aff') : '#fff'; g.fillRect(xa + i * cw, q + j * cw * .5 * YS, Math.min(cw, xb - xa - i * cw), cw * .5 * YS) }
  }
}
function drawIsland(v, g, I, J) {
  let z = v.z;
  g.beginPath(); I.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = J.length - 1; i >= 0; i--) g.lineTo(J[i][0], J[i][1]); g.closePath();
  g.save(); g.shadowColor = 'rgba(30,50,100,.45)'; g.shadowBlur = z * .8; g.fillStyle = v.th.rock; g.fill(); g.restore();
  g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.85)';
  for (let k = 0; k < I.length; k += 2) { let [xa, y] = I[k], xb = J[k][0], u = unit(Math.round(y) * 7 + k), cx = lerp(xa, xb, .3 + u * .4); g.beginPath(); g.ellipse(cx, y, Math.max(2, (xb - xa) * (.15 + u * .2)), z * (.5 + u * .5), 0, 0, TAU); g.fill() }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(2, z * .16); g.stroke();
}

function drawSprites(v, g, s, y0, y1, me) {
  let C = v.C, z = v.z, list = [], t = { cx: 0, hw: 0, ih: 0 };
  // alberi di contorno
  for (let yy = Math.floor(y0 / 3) * 3; yy < y1 + 4; yy += 3) {
    if (yy < -OFF + 2) continue;
    trkAt(C, yy, t);
    for (let sd of [-1, 1]) for (let layer = 0; layer < 2; layer++) {
      let h = Math.imul(yy * 4 + (sd + 1) + layer * 2 + 77, 2654435761) >>> 0, a = unit(h), b = unit(h ^ 0x5bd1e995), c = unit(h ^ 0x27d4eb2d);
      if (a > (layer ? .8 : .72)) continue;
      let x = t.cx + sd * (t.hw + EDGE + 1.6 + layer * 8 + b * (layer ? 14 : 6)), y = yy + c * 3;
      list.push({ y, k: 'pine', x, s: .85 + c * .5 + layer * .15, v: (h >>> 7) % 3 });
    }
    if (t.ih > 2.8 && unit(yy * 131 + 7) < .8) list.push({ y: yy + .5, k: 'pine', x: t.cx + (unit(yy * 17 + 3) - .5) * (t.ih - 1.8) * 1.6, s: .75 + unit(yy * 5 + 1) * .3, v: yy % 3 });
    if (yy > C.L + 8 && unit(yy * 7 + 3) < .45) list.push({ y: yy, k: 'hut', x: t.cx + (unit(yy * 3 + 1) < .5 ? -1 : 1) * (t.hw - 2 - unit(yy * 11) * 4), s: 1, v: yy % 4 });
  }
  near(C.bObs, y0, y1, o => { list.push({ y: o.y, k: o.k, x: o.x, o }) });
  near(C.bGates, y0, y1, o => { list.push({ y: o.y, k: 'gate', x: o.x, o }) });
  for (let yy of [0, C.L]) if (yy > y0 && yy < y1 + 4) { trkAt(C, yy, t); list.push({ y: yy + .01, k: 'arch', x: t.cx, w: t.hw, fin: yy > 0 }) }
  for (let p of s.players) { let d = v.disp.get(p.id); if (d.y > y0 - 3 && d.y < y1 + 3) list.push({ y: d.y, k: 'p', p, d }) }
  list.sort((a, b) => a.y - b.y);
  for (let e of list) {
    let x = SX(v, e.x ?? 0), y = SY(v, e.y);
    if (e.k === 'pine') { let hh = z * 3.1 * e.s, ww = hh * 120 / 170; g.drawImage(v.spr.shadow, x - ww * .1, y - z * .35, ww * .9, z * .9); g.drawImage(v.pine[e.v], x - ww / 2, y - hh * .97, ww, hh) }
    else if (e.k === 'tree') { let hh = z * 3.4, ww = hh * 120 / 170; g.drawImage(v.spr.shadow, x - ww * .25, y - z * .45, ww, z * 1.1); g.drawImage(v.pine[e.o.i % 3], x - ww / 2, y - hh * .97, ww, hh) }
    else if (e.k === 'rock') drawRock(v, g, x, y, e.o);
    else if (e.k === 'snowman') drawSnowman(v, g, x, y, s.brk[e.o.i] ? (s.tick - s.brk[e.o.i]) : -1);
    else if (e.k === 'log') drawLog(v, g, x, y, e.o);
    else if (e.k === 'gate') drawGate(v, g, e.o);
    else if (e.k === 'arch') drawArch(v, g, e);
    else if (e.k === 'hut') drawHut(v, g, x, y, e.v);
    else if (e.k === 'p') drawPlayer(v, g, s, e.p, e.d);
  }
}
function drawRock(v, g, x, y, o) {
  let z = v.z, r = o.r * z * 1.15;
  g.drawImage(v.spr.shadow, x - r * .9, y - r * .25, r * 2.2, r * .8);
  g.fillStyle = v.th.rock; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x - r * .8, y - r * .8); g.lineTo(x - r * .2, y - r * 1.2); g.lineTo(x + r * .5, y - r * 1.0); g.lineTo(x + r, y - r * .3); g.lineTo(x + r * .9, y); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.moveTo(x + r * .1, y); g.lineTo(x + r * .5, y - r * 1.0); g.lineTo(x + r, y - r * .3); g.lineTo(x + r * .9, y); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - r * .8, y - r * .8); g.lineTo(x - r * .2, y - r * 1.2); g.lineTo(x + r * .5, y - r * 1.0); g.lineTo(x + r * .3, y - r * .78); g.lineTo(x - r * .1, y - r * .92); g.lineTo(x - r * .5, y - r * .7); g.closePath(); g.fill();
}
function drawSnowman(v, g, x, y, broken) {
  let z = v.z;
  if (broken >= 0) {
    g.fillStyle = 'rgba(40,60,110,.2)'; g.beginPath(); g.ellipse(x + z * .2, y, z * 1.1, z * .35, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(x + (i - 1.5) * z * .5, y - z * .15, z * .45, z * .25, 0, 0, TAU); g.fill() }
    g.fillStyle = '#222'; g.fillRect(x + z * .3, y - z * .45, z * .5, z * .3); g.fillStyle = '#ff8a2a'; g.fillRect(x - z * .6, y - z * .25, z * .35, z * .1);
    return;
  }
  g.drawImage(v.spr.shadow, x - z * .7, y - z * .25, z * 1.8, z * .6);
  const ball = (cy, rr) => { let gr = g.createRadialGradient(x - rr * .35, cy - rr * .4, rr * .1, x, cy, rr); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#c8d8f0'); g.fillStyle = gr; g.beginPath(); g.arc(x, cy, rr, 0, TAU); g.fill() };
  ball(y - z * .55, z * .62); ball(y - z * 1.4, z * .45); ball(y - z * 2.0, z * .32);
  g.fillStyle = '#222'; g.fillRect(x - z * .3, y - z * 2.32, z * .6, z * .08); g.fillRect(x - z * .2, y - z * 2.68, z * .4, z * .38);
  g.fillStyle = '#d02a2a'; g.fillRect(x - z * .42, y - z * 1.72, z * .84, z * .14);
  g.fillStyle = '#ff8a2a'; g.beginPath(); g.moveTo(x, y - z * 2.0); g.lineTo(x + z * .32, y - z * 1.95); g.lineTo(x, y - z * 1.9); g.fill();
  g.fillStyle = '#222'; for (let k of [-1, 1]) { g.beginPath(); g.arc(x + k * z * .12, y - z * 2.08, z * .04, 0, TAU); g.fill() }
}
function drawLog(v, g, x, y, o) {
  let z = v.z, hw = o.w * z, hh = z * .55;
  g.fillStyle = 'rgba(40,60,110,.25)'; g.beginPath(); g.ellipse(x + z * .3, y + z * .1, hw + z * .3, hh * .6, 0, 0, TAU); g.fill();
  let gr = g.createLinearGradient(0, y - hh * 1.6, 0, y); gr.addColorStop(0, '#a8703c'); gr.addColorStop(1, '#5a3a1c'); g.fillStyle = gr;
  g.beginPath(); g.roundRect ? g.roundRect(x - hw, y - hh * 1.6, hw * 2, hh * 1.4, hh * .6) : g.rect(x - hw, y - hh * 1.6, hw * 2, hh * 1.4); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y - hh * 1.55, hw * .9, hh * .25, 0, 0, TAU); g.fill();
  for (let sd of [-1, 1]) { g.fillStyle = '#d8a868'; g.beginPath(); g.ellipse(x + sd * hw, y - hh * .9, hh * .35, hh * .7, 0, 0, TAU); g.fill(); g.strokeStyle = '#8a5a30'; g.lineWidth = 1; g.beginPath(); g.ellipse(x + sd * hw, y - hh * .9, hh * .18, hh * .38, 0, 0, TAU); g.stroke() }
}
function drawGate(v, g, o) {
  let z = v.z, y = SY(v, o.y), xa = SX(v, o.x - o.w), xb = SX(v, o.x + o.w), top = y - z * 2.3, wave = Math.sin(v.time * 6 + o.y) * z * .08;
  g.fillStyle = 'rgba(80,200,255,.18)'; g.beginPath(); g.ellipse((xa + xb) / 2, y, (xb - xa) / 2, z * .5, 0, 0, TAU); g.fill();
  for (let x of [xa, xb]) { g.fillStyle = '#fff'; g.fillRect(x - z * .08, top, z * .16, y - top); g.drawImage(v.spr.shadow, x - z * .2, y - z * .15, z * .9, z * .35) }
  g.fillStyle = '#1a8aff'; g.beginPath(); g.moveTo(xa, top); g.quadraticCurveTo((xa + xb) / 2, top - z * .35 + wave, xb, top); g.lineTo(xb, top + z * .6); g.quadraticCurveTo((xa + xb) / 2, top + z * .25 + wave, xa, top + z * .6); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = `1000 ${Math.max(8, Math.round(z * .42))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TURBO ▼', (xa + xb) / 2, top + z * .22 + wave * .6);
}
function drawArch(v, g, e) {
  let z = v.z, y = SY(v, e.y), xa = SX(v, e.x - e.w - .6), xb = SX(v, e.x + e.w + .6), top = y - z * 3.6;
  for (let x of [xa, xb]) { g.fillStyle = e.fin ? '#ffd23f' : '#3a7aff'; g.fillRect(x - z * .22, top, z * .44, y - top); g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) g.fillRect(x - z * .22, top + k * z * .9, z * .44, z * .3) }
  g.fillStyle = e.fin ? '#d02a4a' : '#1a4aa0'; g.fillRect(xa, top - z * .2, xb - xa, z * 1.1);
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, z * .08); g.strokeRect(xa, top - z * .2, xb - xa, z * 1.1);
  g.fillStyle = '#fff'; g.font = `1000 ${Math.max(10, Math.round(z * .75))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(e.fin ? '🏁 TRAGUARDO 🏁' : 'PARTENZA · MONTE ' + (v.C.theme ? 'AURORA' : 'BRINAMORO'), (xa + xb) / 2, top + z * .35);
}
function drawHut(v, g, x, y, k) {
  let z = v.z, w = z * 3.2, h = z * 2.2, cols = ['#c0583a', '#7a4a2a', '#3a6a9a', '#8a3a5a'];
  g.drawImage(v.spr.shadow, x - w * .6, y - z * .4, w * 1.6, z * 1.2);
  g.fillStyle = cols[k % 4]; g.fillRect(x - w / 2, y - h, w, h);
  g.fillStyle = '#ffd77a'; g.fillRect(x - w * .3, y - h * .7, w * .2, h * .3); g.fillRect(x + w * .1, y - h * .7, w * .2, h * .3);
  g.fillStyle = '#4a2a1a'; g.fillRect(x - w * .08, y - h * .55, w * .16, h * .55);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - w * .62, y - h); g.lineTo(x, y - h - z * 1.5); g.lineTo(x + w * .62, y - h); g.closePath(); g.fill();
}
function drawPlayer(v, g, s, p, d) {
  let z = v.z, a = v.imgs[p.id], ink = a.color, x = SX(v, d.x), gy = SY(v, d.y), lift = d.h * z, cs = v.cs, t = s.tick;
  if (p.out) {
    let tt = (t - p.out) * DT / 1000; if (tt > 1.2) return;
    g.save(); g.globalAlpha = clamp(1 - tt / 1.2, 0, 1); g.translate(x, gy - z * tt * 1.5); g.rotate(tt * 4); let hh = CHAR_H * z * cs * (1 - tt * .5);
    if (imgOk(a.img)) g.drawImage(a.img, -hh * .4, -hh * .5, hh * .8, hh); else { g.fillStyle = ink; g.beginPath(); g.arc(0, 0, hh * .3, 0, TAU); g.fill() }
    g.restore(); return;
  }
  // ombra
  let sh = 1 / (1 + d.h * .35); g.globalAlpha = .9 * sh; g.drawImage(v.spr.shadow, x - z * 1.3 * sh + d.h * z * .25, gy - z * .45 * sh, z * 2.6 * sh, z * .9 * sh); g.globalAlpha = 1;
  if (p.boost > t && !p.out && !p.fin) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(v.spr.boost, x - z * 1.6, gy - lift - z * 2.6, z * 3.2, z * 3.2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
  let blink = p.inv > t && p.stun <= t && Math.floor(v.time * 12) % 2;
  g.save(); g.globalAlpha = blink ? .45 : 1; g.translate(x, gy - lift);
  let wob = p.stun > t ? Math.sin(v.time * 30) * .25 : 0;
  g.rotate(d.lean + wob + d.spin);
  // slittino
  let sw = z * 1.05 * cs, sl = z * .55 * cs;
  g.fillStyle = '#2a2a3a'; g.fillRect(-sw * .95, -z * .05, sw * 1.9, z * .12 * cs);
  g.beginPath(); g.moveTo(sw * .95, -z * .05); g.quadraticCurveTo(sw * 1.25, -z * .1, sw * 1.15, -sl * .9); g.lineWidth = Math.max(1.5, z * .1); g.strokeStyle = '#2a2a3a'; g.stroke();
  let gr = g.createLinearGradient(0, -sl, 0, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, ink); gr.addColorStop(1, ink); g.fillStyle = gr;
  g.beginPath(); g.roundRect ? g.roundRect(-sw, -sl, sw * 2, sl * .8, sl * .3) : g.rect(-sw, -sl, sw * 2, sl * .8); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.stroke();
  // personaggio seduto
  let hh = CHAR_H * z * cs, img = a.img, ok = imgOk(img), ww = ok ? hh * img.naturalWidth / img.naturalHeight : hh * .8; if (ww > hh * 1.2) ww = hh * 1.2;
  if (p.vx < -1) g.scale(-1, 1);
  if (ok) g.drawImage(img, -ww / 2, -sl * .55 - hh, ww, hh);
  else { g.fillStyle = ink; g.beginPath(); g.arc(0, -sl - hh * .4, hh * .33, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = `${Math.round(hh * .38)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.icon, 0, -sl - hh * .4) }
  g.restore();
  if (p.stun > t) { for (let k = 0; k < 3; k++) { let an = v.time * 6 + k * TAU / 3; g.fillStyle = '#ffd23f'; g.font = `${Math.round(z * .7)}px system-ui`; g.textAlign = 'center'; g.fillText('★', x + Math.cos(an) * z * .9, gy - lift - hh - z * .2 + Math.sin(an) * z * .3) } }
  if (p.fin) { g.font = `1000 ${Math.max(11, Math.round(z * .6))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = '#12305a'; let tx = '🏁 ' + p.place + '°'; g.strokeText(tx, x, gy - hh - z * .5); g.fillStyle = '#fff'; g.fillText(tx, x, gy - hh - z * .5) }
  else if (p.id === v.ctx.uid) { let ty = gy - lift - hh - z * .5 - Math.sin(v.time * 5) * z * .1; g.fillStyle = ink; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, ty + z * .3); g.lineTo(x - z * .25, ty); g.lineTo(x + z * .25, ty); g.closePath(); g.fill(); g.stroke(); g.font = `1000 ${Math.max(10, Math.round(z * .38))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = '#12305a'; g.strokeText('TU', x, ty - 2); g.fillStyle = '#fff'; g.fillText('TU', x, ty - 2) }
  // scia di neve
  if (!p.air && !p.fin && p.sp > 12 && Math.random() < .5) v.parts.push({ x: d.x + (Math.random() - .5) * 1.4, y: d.y - .3, vx: (Math.random() - .5) * 3 - p.vx * .2, vy: -2 - Math.random() * 2, life: .5 + Math.random() * .3, t: 0, kind: 'snow', s: .25 + Math.random() * .35 });
}

function drawAvalanche(v, g, s, avY, dt) {
  let z = v.z, w = v.w, front = SY(v, avY);
  if (front < -z * 8) {
    let me = v.sim?.players.find(p => p.id === v.ctx.uid), d = me && !me.out && !me.fin ? me.y - avY : 99;
    if (d < 45) { let k = clamp(1 - d / 45, 0, 1), gr = g.createLinearGradient(0, 0, 0, z * 6); gr.addColorStop(0, `rgba(255,255,255,${.9 * k})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, z * 6) }
    return;
  }
  let gr = g.createLinearGradient(0, front - z * 14, 0, front + z * 2.5);
  gr.addColorStop(0, '#8ea4cc'); gr.addColorStop(.6, '#c9d7ef'); gr.addColorStop(.9, 'rgba(240,246,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  let sg = g.createLinearGradient(0, front, 0, front + z * 4); sg.addColorStop(0, 'rgba(40,60,120,.45)'); sg.addColorStop(1, 'rgba(40,60,120,0)'); g.fillStyle = sg; g.fillRect(0, front, w, z * 4);
  g.fillStyle = gr; g.fillRect(0, 0, w, front + z * 2.5);
  // sbuffi del fronte (tre file che rotolano)
  for (let row = 2; row >= 0; row--) {
    let step = z * (2.4 - row * .3), off = (v.time * z * (3 + row) + row * 37) % step;
    for (let x = -step + off; x < w + step; x += step) {
      let ph = x * .05 + v.time * (2.5 + row) + row, rr = z * (2.1 + row * .5 + Math.sin(ph) * .5), py = front - row * z * 1.8 + Math.sin(ph * 1.3) * z * .45;
      g.drawImage(v.spr.apuff, x - rr, py - rr, rr * 2, rr * 2);
    }
  }
  // blocchi di neve che rotolano davanti
  for (let k = 0; k < 6; k++) {
    let ph = v.time * 1.7 + k * 1.9, x = ((k * 173 + v.time * 40 * (k % 2 ? 1 : -1)) % (w + 80) + w + 80) % (w + 80) - 40, y = front + z * .3 - Math.abs(Math.sin(ph * 2)) * z * 1.2, rr = z * (.35 + (k % 3) * .12);
    g.save(); g.translate(x, y); g.rotate(ph * 2); g.fillStyle = '#f4f8ff'; g.strokeStyle = '#b8c8e4'; g.lineWidth = 1; g.beginPath(); g.rect(-rr, -rr, rr * 2, rr * 2); g.fill(); g.stroke(); g.restore();
  }
  if (Math.random() < dt * 40) v.parts.push({ x: v.camX + (Math.random() - .5) * w / z, y: avY + .5, vx: (Math.random() - .5) * 6, vy: 6 + Math.random() * 8, life: .6 + Math.random() * .5, t: 0, kind: 'snow', s: .4 + Math.random() * .7 });
}
function drawFx(v, g, dt) {
  let z = v.z;
  v.fx = v.fx.filter(f => (f.t += dt) < f.life);
  for (let f of v.fx) {
    let k = f.t / f.life, x = SX(v, f.x), y = SY(v, f.y);
    if (f.kind === 'ring') { g.globalAlpha = 1 - k; g.strokeStyle = f.col || '#fff'; g.lineWidth = z * .15 * (1 - k) + 1; g.beginPath(); g.ellipse(x, y, z * (.5 + k * 2.5), z * (.5 + k * 2.5) * .5, 0, 0, TAU); g.stroke() }
    else if (f.kind === 'text') { g.globalAlpha = 1 - k * k; g.font = `1000 ${Math.round(z * .9)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = '#12305a'; g.strokeText(f.text, x, y - z * (3 + k * 2)); g.fillStyle = f.col || '#fff'; g.fillText(f.text, x, y - z * (3 + k * 2)) }
  }
  g.globalAlpha = 1;
  v.parts = v.parts.filter(p => (p.t += dt) < p.life);
  if (v.parts.length > 420) v.parts.splice(0, v.parts.length - 420);
  for (let p of v.parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .97; p.vy *= .97;
    let k = p.t / p.life;
    if (p.kind === 'spark' || p.kind === 'blue') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k; let rr = z * .22; g.drawImage(p.kind === 'blue' ? v.spr.boost : v.spr.spark, SX(v, p.x) - rr, SY(v, p.y) - rr - (p.h || 0) * z, rr * 2, rr * 2); g.globalCompositeOperation = 'source-over' }
    else { g.globalAlpha = (1 - k) * .9; let rr = z * p.s * (1 + k); g.drawImage(v.spr.puff, SX(v, p.x) - rr, SY(v, p.y) - rr, rr * 2, rr * 2) }
  }
  g.globalAlpha = 1;
}
function drawSnow(v, g, dt, f) {
  let w = v.w, h = v.h;
  if (!v.flakes.length) for (let i = 0; i < 70; i++) v.flakes.push({ x: Math.random() * w, y: Math.random() * h, s: .6 + Math.random() * 1.8, ph: Math.random() * 6 });
  let vy = (f?.sp || 0) * v.z * YS * .25;
  g.fillStyle = 'rgba(255,255,255,.85)';
  for (let q of v.flakes) { q.y += (30 * q.s - vy * q.s * .3) * dt; q.x += Math.sin(v.time + q.ph) * 12 * dt; if (q.y > h + 4) { q.y = -4; q.x = Math.random() * w } if (q.y < -6) { q.y = h + 2; q.x = Math.random() * w } g.beginPath(); g.arc(q.x, q.y, q.s, 0, TAU); g.fill() }
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && me.boost > v.sim.tick && !me.fin && !me.out) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { let x = Math.random() * w, y = Math.random() * h, l = 30 + Math.random() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - l); g.stroke() } }
}
function drawMap(v, g, s, avY) {
  let C = v.C, x = v.w - (v.w < 560 ? 14 : 20), top = v.w < 560 ? 112 : 84, bot = v.h - (v.portrait ? 190 : 24), hh = bot - top; if (hh < 80) return;
  const Y = y => top + clamp(y / C.L, 0, 1) * hh;
  g.fillStyle = 'rgba(10,26,54,.55)'; g.beginPath(); g.roundRect ? g.roundRect(x - 7, top - 8, 14, hh + 16, 7) : g.rect(x - 7, top - 8, 14, hh + 16); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - 1.5, top, 3, hh);
  for (let F of C.forks) { g.fillStyle = 'rgba(150,220,255,.7)'; g.fillRect(x - 4, Y(F.a), 8, Y(F.b) - Y(F.a)) }
  if (avY > -10) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x - 6, top - 6, 12, Math.max(0, Y(avY) - top + 6)); g.fillStyle = '#ff4a4a'; g.fillRect(x - 7, Y(avY) - 1.5, 14, 3) }
  g.font = '12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏁', x, bot + 2);
  let list = [...s.players].sort((a, b) => (a.id === v.ctx.uid) - (b.id === v.ctx.uid));
  for (let p of list) { if (p.out) continue; let yy = Y(v.disp.get(p.id)?.y ?? p.y), me = p.id === v.ctx.uid; g.fillStyle = v.imgs[p.id].color; g.strokeStyle = '#fff'; g.lineWidth = me ? 2.5 : 1.5; g.beginPath(); g.arc(x, yy, me ? 6 : 4.5, 0, TAU); g.fill(); g.stroke() }
}

// ---------------------------------------------------------------------------------------------
// Eventi, HUD e conclusione
// ---------------------------------------------------------------------------------------------
function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', m = v.r.mini, uid = ctx.uid;
  if (now < m.startsAt) return;
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    if (s.tick - e.t > 24) continue;
    let mine = e.id === uid, p = s.players.find(q => q.id === e.id), d = v.disp.get(e.id), near = d && Math.abs(d.y - v.camY) < 30;
    if (e.k === 'ramp') { if (mine) { sfx(v, 'ramp'); v.ramps = (v.ramps || 0) + 1; if (v.ramps <= 3) banner(v, '🛷 Trampolino!', 'Premi SALTA in aria per il TRICK', 1100) } puff(v, e.x, e.y, 8) }
    else if (e.k === 'trick') { if (mine) { sfx(v, 'trick'); banner(v, '✨ TRICK!', 'Turbo all’atterraggio', 900, 'gold') } v.fx.push({ kind: 'text', x: e.x, y: e.y, text: '✨ TRICK', col: '#ffd23f', t: 0, life: .9 }); for (let i = 0; i < 14; i++) { let a = Math.random() * TAU; v.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, life: .6, t: 0, kind: 'spark', h: 2 }) } }
    else if (e.k === 'boost') { if (mine) sfx(v, 'boost') }
    else if (e.k === 'gate') { if (mine) { sfx(v, 'gate'); v.fx.push({ kind: 'text', x: e.x, y: e.y, text: '🚀 TURBO', col: '#9fe0ff', t: 0, life: .8 }) } for (let i = 0; i < 10; i++) { let a = Math.random() * TAU; v.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: .5, t: 0, kind: 'blue', h: 1 }) } }
    else if (e.k === 'hop') { if (mine) sfx(v, 'hop') }
    else if (e.k === 'land') { if (mine) sfx(v, 'land', .7); puff(v, e.x, e.y, 6) }
    else if (e.k === 'crash') { if (mine || near) sfx(v, 'crash', mine ? 1 : .35); if (mine) { banner(v, '💥 Schianto!', 'Riparti, la valanga si avvicina!', 1100, 'bad'); v.shake = Math.max(v.shake, .7) } puff(v, e.x, e.y, 16); v.fx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, life: .45 }) }
    else if (e.k === 'fall') { if (mine) { sfx(v, 'fall'); banner(v, '🕳️ Nel crepaccio!', 'Serviva il trampolino o un salto', 1400, 'bad') } puff(v, e.x, e.y, 10) }
    else if (e.k === 'short') { if (mine) { sfx(v, 'short'); banner(v, '🔀 Scorciatoia!', 'Ghiaccio veloce, ma attento ai crepacci', 1300, 'gold') } }
    else if (e.k === 'fin') { if (mine) { sfx(v, 'fin'); banner(v, '🏁 Arrivato ' + p.place + '°!', p.place === 1 ? 'Primo al villaggio!' : 'Ce l’hai fatta, sei salvo!', 2200, 'good') } else if (p?.place === 1) banner(v, '🏁 ' + name(e.id) + ' taglia per primo il traguardo!', '', 1500, 'good'); try { if (mine) ctx.sfx?.('win') } catch { } }
    else if (e.k === 'eaten') { sfx(v, 'eaten', mine ? 1 : .5); if (mine) { banner(v, '🌨️ Travolto dalla valanga!', 'Ora fai il tifo per gli altri', 2200, 'bad'); v.shake = 1 } else if (!s.end) banner(v, '🌨️ ' + name(e.id) + ' è stato travolto!', '', 1300, 'bad') }
  }
  if (s.ev.length) v.evSeen = Math.max(v.evSeen, s.ev.at(-1).n);
  for (let [tk, txt] of [[600, 'La valanga accelera!'], [1100, 'La valanga è velocissima!']]) if (s.tick >= tk && s.tick < tk + 20 && v.ms !== tk) { v.ms = tk; banner(v, '🌨️ ' + txt, 'Non restare ultimo', 1400, 'bad') }
  if (s.end && !v.endShown) {
    v.endShown = true; let first = s.players.filter(p => p.fin).sort((a, b) => a.fin - b.fin)[0];
    if (first) banner(v, '🏁 Discesa finita!', 'Vince ' + (first.id === uid ? 'tu!' : name(first.id)), 2600, 'good');
    else banner(v, '🌨️ La valanga ha travolto tutti!', 'Conta chi è arrivato più lontano', 2600, 'bad');
  }
}
function puff(v, x, y, n) { for (let i = 0; i < n; i++) v.parts.push({ x: x + (Math.random() - .5), y: y + (Math.random() - .5) * .6, vx: (Math.random() - .5) * 7, vy: (Math.random() - .5) * 5, life: .5 + Math.random() * .4, t: 0, kind: 'snow', s: .3 + Math.random() * .5 }) }
function avatar(v, id) { let a = v.imgs[id]; return `<span class="sl-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
function liveOrder(s) { let grp = p => p.fin ? 0 : !p.out ? 1 : 2; return [...s.players].sort((a, b) => grp(a) - grp(b) || (grp(a) === 0 ? a.fin - b.fin : grp(a) === 1 ? b.y - a.y : b.out - a.out)) }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.sl-wrap')?.querySelector(sel);
  let el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), left = s.end ? Math.max(0, SLED_MS - s.end * DT) : now < m.startsAt ? SLED_MS : Math.max(0, m.deadline - now);
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  let cl = q('#sl-clock'); if (cl && cl.textContent !== mm) cl.textContent = mm;
  let tm = q('#sl-timer'), sec = Math.ceil(left / 1000), ts = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); if (tm.textContent !== ts) tm.textContent = ts;
  let html = s.players.map(p => `<div class="sl-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.out ? 'out' : ''}" style="--ink:${v.imgs[p.id].color}">${avatar(v, p.id)}<i>${p.out ? '🌨️' : p.fin ? '🏁' + p.place : '🛷'}</i></div>`).join(''), top = q('#sl-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let ord = liveOrder(s), pos = q('#sl-pos'), ph = me ? `${ord.indexOf(me) + 1}°<small> / ${s.players.length}</small>` : '';
  if (pos.dataset.h !== ph) { pos.dataset.h = ph; pos.innerHTML = ph; pos.style.display = ph ? 'block' : 'none' }
  let dg = q('#sl-danger'), txt = '🏔️ Pronti in vetta', cls = '';
  if (now >= m.startsAt) {
    if (me?.fin) txt = '🏁 Al sicuro al villaggio'; else if (me?.out) txt = '🌨️ Travolto dalla valanga';
    else if (me) { let dd = Math.max(0, Math.round(me.y - s.av)); txt = '🌨️ Valanga a ' + dd + ' m'; cls = dd < 12 ? 'hot' : dd < 26 ? 'warn' : '' }
    else { let f = ord.find(p => !p.out && !p.fin); txt = f ? '🌨️ Valanga a ' + Math.max(0, Math.round(Math.min(...s.players.filter(p => !p.out && !p.fin).map(p => p.y)) - s.av)) + ' m dall’ultimo' : '🏁 Discesa finita' }
  }
  if (dg.textContent !== txt) dg.textContent = txt; dg.className = 'sl-danger ' + cls;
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
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · SLITTINO A VALANGA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(list.indexOf(x.id))};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '🏁 ' + fmtS(x.time) : x.eaten ? '🌨️ travolto a ' + x.dist + ' m' : '⏱️ ' + x.dist + ' m'} · ✨ ${x.tricks || 0}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
