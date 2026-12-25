// Star Party · Star Kart — corsa di kart 3D con oggetti, tre circuiti e gara condivisa.
// Ogni dispositivo riceve i comandi di tutti (tick + maschera di input) e simula la stessa
// identica gara in modo deterministico: posizioni, oggetti, colpi e CPU sono uguali per tutti.
// Il circuito viene estratto a caso (dal seme del minigioco) tra tre piste diverse.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=8';
export const KART_MS = 240000;
export const KART_DT = 50;
export const KART_GRACE = 4000;
const DT = KART_DT, TICKS = KART_MS / DT, SUB = 2, SDT = DT / 1000 / SUB;
const LAPS = 3, RECAP = 6500, TOUR = 6500;
// Versione Plus (Partita libera Plus, m.kartPlus): niente giri né traguardo; ogni PLUS_ELIM tick (30 s) il kart più
// indietro sul percorso viene eliminato (sparisce, il pilota diventa spettatore). Vince l'ultimo rimasto.
const PLUS_ELIM = 600;
export const KART_PLUS_ELIM_MS = PLUS_ELIM * KART_DT;
const ROAD = 7.4, WALL = 11.2, VMAX = 27, VBOOST = 36, VOFF = 13.5, ACC = 12, TURN = 2.05, HMAX = 1.1;
// Bomba: vola a velocità costante per BOMB_FUSE tick e scoppia dove atterra (lontano da chi la lancia).
const BOMB_ADD = 18, BOMB_FUSE = 20, BOMB_R = 7;
const check = (v, m) => { if (!v) throw Error(m) };

// ---------------------------------------------------------------------------------------------
// Matematica deterministica: solo + - * / e Math.floor/sqrt (risultati identici su ogni browser).
// ---------------------------------------------------------------------------------------------
const TAU = 6.283185307179586, PI = 3.141592653589793, HPI = 1.5707963267948966;
const C3 = 1 / 6, C5 = 1 / 120, C7 = 1 / 5040, C9 = 1 / 362880, C11 = 1 / 39916800;
function dsin(x) {
  x = x - Math.floor(x / TAU) * TAU; if (x > PI) x -= TAU;
  if (x > HPI) x = PI - x; else if (x < -HPI) x = -PI - x;
  const q = x * x; return x * (1 - q * (C3 - q * (C5 - q * (C7 - q * (C9 - q * C11)))));
}
const dcos = x => dsin(x + HPI);
const dmod = (a, b) => a - Math.floor(a / b) * b;
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// ---------------------------------------------------------------------------------------------
// I tre circuiti (punti di controllo di una spline chiusa, in metri).
// ---------------------------------------------------------------------------------------------
const CIRCUITS = [
  {
    id: 'baia', name: 'Baia Tropicale', icon: '🏝️', sub: 'Sabbia, palme e mare cristallino',
    pts: [[0, 0], [70, -6], [140, -2], [196, 30], [214, 92], [180, 140], [128, 128], [92, 96], [50, 112], [32, 168], [-24, 206], [-96, 196], [-140, 146], [-150, 84], [-118, 40], [-64, 10]],
    boxes: [.12, .37, .62, .85], pads: [.055, .3, .53, .78], ramps: [.69]
  },
  {
    id: 'parco', name: 'Parco Giochi', icon: '🛝', sub: 'Scivoli, altalene e giostre',
    pts: [[0, 0], [64, 0], [118, -11], [161, -43], [214, -32], [235, 11], [214, 54], [161, 64], [128, 96], [139, 150], [107, 193], [43, 203], [0, 171], [-32, 128], [-86, 118], [-118, 75], [-96, 32], [-53, 11]],
    boxes: [.07, .27, .55, .88], pads: [.03, .2, .6, .94], ramps: [.66]
  },
  {
    id: 'montagna', name: 'Picco di Cristallo', icon: '🏔️', sub: 'Tornanti nella notte, galleria e aurora',
    pts: [[0, 0], [79, 0], [141, -9], [176, 26], [158, 62], [106, 70], [62, 88], [62, 123], [106, 141], [167, 150], [194, 194], [158, 229], [88, 233], [18, 220], [-35, 185], [-53, 132], [-88, 97], [-97, 53], [-62, 13]],
    boxes: [.08, .26, .45, .66], pads: [.03, .57, .7, .95], ramps: [.39], tunnel: [.58, .71]
  }
];
const tracks = new Map();
function buildTrack(def) {
  let P = def.pts, n = P.length, dense = [];
  for (let i = 0; i < n; i++) {
    let p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (let j = 0; j < 80; j++) {
      let t = j / 80, t2 = t * t, t3 = t2 * t, pt = [0, 1].map(c => .5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3));
      dense.push(pt);
    }
  }
  dense.push(dense[0]);
  let acc = [0];
  for (let i = 1; i < dense.length; i++) { let dx = dense[i][0] - dense[i - 1][0], dz = dense[i][1] - dense[i - 1][1]; acc.push(acc[i - 1] + Math.sqrt(dx * dx + dz * dz)) }
  let total = acc.at(-1), N = Math.round(total), step = total / N, px = new Float64Array(N), pz = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    let want = i * step; while (acc[j + 1] < want) j++;
    let f = (want - acc[j]) / (acc[j + 1] - acc[j] || 1);
    px[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f; pz[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
  }
  let tx = new Float64Array(N), tz = new Float64Array(N), kr = new Float64Array(N), k = new Float64Array(N), line = new Float64Array(N);
  for (let i = 0; i < N; i++) { let a = (i - 1 + N) % N, b = (i + 1) % N, dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.sqrt(dx * dx + dz * dz) || 1; tx[i] = dx / l; tz[i] = dz / l }
  for (let i = 0; i < N; i++) { let b = (i + 1) % N; kr[i] = (tx[i] * tz[b] - tz[i] * tx[b]) / step }
  for (let i = 0; i < N; i++) { let s = 0; for (let j = -4; j <= 4; j++)s += kr[(i + j + N) % N]; k[i] = s / 9 }
  // Traiettoria ideale: verso l'interno delle curve in arrivo.
  for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < 26; j++)s += k[(i + j) % N] * (26 - j); line[i] = clampN(s / 351 * 190, -4.6, 4.6) }
  let sm = new Float64Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = -6; j <= 6; j++)s += line[(i + j + N) % N]; sm[i] = s / 13 }
  return { def, N, L: total, step, px, pz, tx, tz, k, line: sm };
}
function track(idx) { if (!tracks.has(idx)) tracks.set(idx, buildTrack(CIRCUITS[idx])); return tracks.get(idx) }
function at(T, s) { let u = dmod(s, T.L) / T.step, i = Math.floor(u), f = u - i; if (i >= T.N) { i = 0; f = 0 } return [i, f] }
function kAt(T, s) { let [i, f] = at(T, s); return T.k[i] + (T.k[(i + 1) % T.N] - T.k[i]) * f }
function lineAt(T, s) { let [i, f] = at(T, s); return T.line[i] + (T.line[(i + 1) % T.N] - T.line[i]) * f }
// Posizione nel mondo (solo per la grafica): centro + lane * normale (normale = destra del pilota).
export function kartWorld(T, s, lane = 0) {
  let [i, f] = at(T, s), j = (i + 1) % T.N;
  let x = T.px[i] + (T.px[j] - T.px[i]) * f, z = T.pz[i] + (T.pz[j] - T.pz[i]) * f;
  let ux = T.tx[i] + (T.tx[j] - T.tx[i]) * f, uz = T.tz[i] + (T.tz[j] - T.tz[i]) * f, l = Math.sqrt(ux * ux + uz * uz) || 1; ux /= l; uz /= l;
  return { x: x - uz * lane, z: z + ux * lane, tx: ux, tz: uz, nx: -uz, nz: ux };
}
function circuitIndex(m) { return Number.isInteger(m.kartCircuit) && m.kartCircuit >= 0 && m.kartCircuit < 3 ? m.kartCircuit : (m.seed >>> 0) % 3 }

// ---------------------------------------------------------------------------------------------
// Oggetti
// ---------------------------------------------------------------------------------------------
export const KART_ITEMS = {
  boost: { icon: '🍄', name: 'Turbo', tip: 'Scatto di velocità: funziona anche fuori pista' },
  banana: { icon: '🍌', name: 'Banana', tip: 'Lasciala dietro di te: chi la prende va in testacoda' },
  triple: { icon: '🍌', name: 'Tripla banana', tip: 'Tre banane da piazzare una alla volta' },
  rocket: { icon: '🚀', name: 'Razzo', tip: 'Insegue il kart davanti a te e lo ribalta' },
  shield: { icon: '🛡️', name: 'Scudo', tip: 'Invulnerabile per 8 secondi' },
  bolt: { icon: '⚡', name: 'Fulmine', tip: 'Rimpicciolisce tutti quelli davanti a te' },
  bomb: { icon: '💣', name: 'Bomba', tip: 'Lanciala lontano: il cerchio mostra dove esplode' },
  star: { icon: '⭐', name: 'Stella', tip: 'Più veloce e invulnerabile per 7 secondi: chi tocchi va in testacoda' },
  shells: { icon: '🟢', name: 'Triplo guscio verde', tip: 'Tre gusci dritti in avanti che rimbalzano sui muri' },
  bullet: { icon: '☄️', name: 'Velocità della luce', tip: 'Pilota automatico supersonico: travolgi chi incontri' },
  cloud: { icon: '⛈️', name: 'Nuvola giustiziera', tip: 'Insegue il primo lungo la pista e lo colpisce con un fulmine' }
};
const KIND_ICON = { banana: '🍌', rocket: '🚀', bomb: '💣', bolt: '⚡', star: '⭐', shell: '🟢', bullet: '☄️', cloud: '⛈️' };
const ITEM_IDS = ['boost', 'banana', 'triple', 'rocket', 'shield', 'bolt', 'bomb', 'star', 'shells', 'bullet', 'cloud'];
// Probabilità (in base alla posizione: 0 = primo, 1 = ultimo).
// La Velocità della luce non esce dai pesi: solo 20% per l'ultimo e 5% per il penultimo.
// La Nuvola giustiziera esce soprattutto a metà classifica, un po' meno agli ultimi posti e mai al primo.
const W_FIRST = [10, 36, 14, 0, 20, 0, 10, 0, 10, 0, 0], W_MID = [22, 8, 12, 20, 8, 0, 12, 6, 14, 0, 11], W_LAST = [26, 2, 6, 22, 6, 16, 6, 12, 8, 0, 7];
function pickItem(u, pr) {
  let w = ITEM_IDS.map((_, i) => pr < .5 ? W_FIRST[i] + (W_MID[i] - W_FIRST[i]) * pr * 2 : W_MID[i] + (W_LAST[i] - W_MID[i]) * (pr - .5) * 2);
  let tot = w.reduce((a, b) => a + b, 0), x = u * tot;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return ITEM_IDS[i] }
  return 'boost';
}
function rollItem(u, u2, rank, n) {
  let light = rank === n - 1 && n > 1 ? .2 : rank === n - 2 && rank > 0 ? .05 : 0;
  if (u2 < light) return 'bullet';
  return pickItem(u, n > 1 ? rank / (n - 1) : 0);
}

// ---------------------------------------------------------------------------------------------
// Comandi: bit 0-3 sterzo (0..14, 7 = dritto), bit 4 freno, bit 5 derapata, bit 6 oggetto.
// ---------------------------------------------------------------------------------------------
export const kartValidMask = m => Number.isInteger(m) && m >= 0 && m <= 127 && (m & 15) <= 14;
// Pad dello sterzo più morbido degli altri minigiochi (richiesta di simo): più corsa del dito,
// zona morta più ampia e curva più dolce, così le piccole correzioni non fanno sbandare il kart.
const KART_PAD = { travel: .52, dead: .2, live: .14, full: .95, curve: 2 };
export function kartMaskFor(steer, brake, drift, item) { return clampN(Math.round(steer * 7) + 7, 0, 14) | (brake ? 16 : 0) | (drift ? 32 : 0) | (item ? 64 : 0) }
const steerOf = m => ((m & 15) - 7) / 7;

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let m = r.mini, base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash(m.kartKey + '|' + id);
  let skill = clampN(.45 + .4 * unit(base) + .2 * (unit(seed) - .5), .3, .97);
  return { seed, skill, mul: .915 + .07 * skill, bias: (unit(seed ^ 0x2f1) - .5) * 2.6, aggr: unit(base ^ 0x51c4af) };
}
function initial(r) {
  let m = r.mini, ids = m.kartIds || r.order;
  return {
    tick: 0, serial: 0, objs: [], booms: [], bolt: null, boxes: [], feed: [], plus: !!m.kartPlus, end: 0,
    karts: ids.map((id, i) => {
      let a = profile(r, id);
      return {
        id, i, s: -5 - Math.floor(i / 2) * 5.2, lane: (i % 2 ? 2.6 : -2.6), h: 0, v: 0, ps: 0, pl: 0, mask: 7, prev: 7, cpu: false,
        drift: 0, charge: 0, boost: 0, spin: 0, spinKind: '', shield: 0, shrink: 0, item: '', count: 0, roll: 0, rollItem: '', holdT: 0,
        finish: 0, out: 0, lap: 0, lapT: [], hitT: -99, hitBy: '', hitKind: '', getT: -99, useT: -99, useKind: '', wallT: -99, padT: -99, mtT: -99, mtLvl: 0, hopT: -99, rampT: -99, air: 0, off: false,
        star: 0, bullet: 0, skill: a.skill, mul: a.mul, bias: a.bias, aggr: a.aggr, seed: a.seed, box: -1
      };
    })
  };
}
function progress(k) { return k.out ? -1e9 + k.out : k.finish ? 1e9 - k.finish : k.s }
function order(s) { return [...s.karts].sort((a, b) => progress(b) - progress(a) || a.i - b.i) }
function hitKart(s, k, kind, by) {
  if (k.finish || k.bullet > 0 || k.star > 0) return false;
  if (k.shield > 0) { k.hitT = s.tick; k.hitKind = 'block'; k.hitBy = by; return false }
  let big = kind === 'rocket' || kind === 'bomb' || kind === 'cloud';
  k.spin = big ? 30 : kind === 'bolt' ? 14 : 22; k.spinKind = kind; k.v *= big ? .3 : .45; k.drift = 0; k.charge = 0; k.boost = 0;
  k.hitT = s.tick; k.hitKind = kind; k.hitBy = by;
  return true;
}
function useItem(r, s, T, k) {
  let it = k.item; if (!it || k.roll > 0 || k.finish) return;
  k.useT = s.tick; k.useKind = it;
  const add = o => { o.id = ++s.serial; o.owner = k.id; o.born = s.tick; s.objs.push(o); if (s.objs.length > 48) s.objs.splice(0, s.objs.length - 48) };
  if (it === 'boost') { k.boost = Math.max(k.boost, 32); k.v = Math.max(k.v, 32); k.padT = s.tick }
  if (it === 'banana' || it === 'triple') add({ t: 'banana', s: k.s - 2.8, lane: clampN(k.lane, -WALL + .6, WALL - .6), v: 0, life: 4000 });
  if (it === 'rocket') {
    let o = order(s), idx = o.indexOf(k), target = idx > 0 ? o[idx - 1] : null;
    if (target?.finish) target = null;
    add({ t: 'rocket', s: k.s + 2.6, lane: k.lane, v: Math.max(k.v + 22, 50), target: target ? target.id : '', life: 170 });
  }
  if (it === 'shield') k.shield = 160;
  if (it === 'bolt') {
    let mine = progress(k);
    for (let q of s.karts) { if (q === k || q.finish || progress(q) <= mine) continue; if (q.shield > 0) { q.shield = 0; q.hitT = s.tick; q.hitKind = 'block'; q.hitBy = k.id; continue } if (hitKart(s, q, 'bolt', k.id)) q.shrink = 56 }
    s.bolt = { tick: s.tick, by: k.id };
  }
  if (it === 'bomb') add({ t: 'bomb', s: k.s + 3, lane: k.lane, v: Math.max(k.v, 10) + BOMB_ADD, fuse: BOMB_FUSE, life: 60 });
  if (it === 'star') { k.star = 140; k.v = Math.max(k.v, 29) }
  // Nuvola giustiziera: vola lungo la pista più veloce dei kart verso chi è primo
  if (it === 'cloud') add({ t: 'cloud', s: k.s + 1, lane: k.lane, v: 60, target: '', hover: 0, life: 4000 });
  if (it === 'bullet') { k.bullet = 90; k.spin = 0; k.drift = 0; k.charge = 0; k.shrink = 0 }
  if (it === 'shells') add({ t: 'shell', s: k.s + 2.4, lane: k.lane, v: Math.max(k.v + 20, 46), a: clampN(k.h + steerOf(k.mask) * .18, -.55, .55), bounces: 0, life: 110 });
  if ((it === 'triple' || it === 'shells') && --k.count > 0) return;
  k.item = ''; k.count = 0;
}
function step(r, s, T, maps) {
  let t = ++s.tick, K = s.karts, laps = r.mini.kartLaps || LAPS, goal = s.plus ? Infinity : laps * T.L;
  let humans = K.filter(k => !k.cpu && !k.finish), hiH = humans.length ? Math.max(...humans.map(k => k.s)) : null, loH = humans.length ? Math.min(...humans.map(k => k.s)) : null;
  for (let k of K) {
    k.ps = k.s; k.pl = k.lane; k.prev = k.mask;
    k.cpu = cpuAt(r, k.id, t);
    if (k.cpu || k.finish) k.mask = cpuMask(r, s, T, k);
    else { let m = maps.get(k.id)?.get(t); if (m !== undefined) k.mask = m }
    if (k.bullet > 0 && !k.cpu && !k.finish) k.mask = (cpuMask(r, s, T, k) & 15) | (k.mask & 64);
    if (k.spin > 0) k.spin--; if (k.boost > 0) k.boost--; if (k.shield > 0) k.shield--; if (k.shrink > 0) k.shrink--; if (k.air > 0) k.air--; if (k.star > 0) k.star--; if (k.bullet > 0) k.bullet--;
    if (k.roll > 0 && --k.roll === 0) { k.item = k.rollItem; k.count = k.item === 'triple' || k.item === 'shells' ? 3 : 1; k.holdT = t }
    if ((k.mask & 64) && !(k.prev & 64) && k.spin <= 0 && k.bullet <= 0) useItem(r, s, T, k);
  }
  // Fisica (coordinate di pista: s lungo il tracciato, lane di lato, h angolo rispetto alla pista).
  for (let sub = 0; sub < SUB; sub++) {
    for (let k of K) {
      let m = k.mask, steer = steerOf(m), brake = !!(m & 16) && !k.finish, driftBtn = !!(m & 32), ctrl = k.spin <= 0 && k.air <= 0;
      k.off = k.lane > ROAD || k.lane < -ROAD;
      let vt = VMAX * (k.cpu ? k.mul : 1);
      if (k.cpu && !k.finish && hiH !== null) { if (k.s > hiH + 70) vt *= .94; else if (k.s < loH - 90) vt *= 1.05 }
      if (k.finish) vt = VMAX * .55;
      if (k.drift) vt *= .98;
      if (k.off) vt = Math.min(vt, VOFF);
      if (k.star > 0) vt = Math.max(vt * 1.12, VMAX * 1.08);
      if (k.boost > 0) vt = VBOOST;
      if (k.bullet > 0) vt = 44;
      if (k.shrink > 0) vt *= .66;
      if (brake) vt = 3;
      if (k.spin > 0) { k.v *= .955; if (k.v < 2) k.v = 2 }
      else if (k.bullet > 0) k.v = Math.min(vt, k.v + 40 * SDT);
      else if (k.v < vt) k.v = Math.min(vt, k.v + (brake ? 0 : ACC * (1 - .45 * k.v / VBOOST)) * SDT);
      else k.v = Math.max(vt, k.v - (brake ? 34 : k.off ? 30 : 16) * SDT);
      // Derapata con mini-turbo
      if (ctrl && driftBtn && !k.drift && k.bullet <= 0 && (steer > .28 || steer < -.28) && k.v > 13 && !k.finish) { k.drift = steer > 0 ? 1 : -1; k.charge = 0; k.hopT = t }
      let w = 0;
      if (k.drift) {
        if (!driftBtn || !ctrl || k.v < 10) {
          if (ctrl && k.charge >= 2.3) { k.boost = Math.max(k.boost, 30); k.mtT = t; k.mtLvl = 2; k.v = Math.max(k.v, 31) }
          else if (ctrl && k.charge >= 1.15) { k.boost = Math.max(k.boost, 16); k.mtT = t; k.mtLvl = 1; k.v = Math.max(k.v, 30) }
          k.drift = 0; k.charge = 0;
        } else {
          let d = k.drift, sd = steer * d;
          w = d * (1.2 + .75 * sd) * clampN(k.v / 20, .5, 1.05);
          k.charge += SDT * (.75 + .65 * (sd > 0 ? sd : 0));
        }
      }
      if (!k.drift && ctrl) w = steer * TURN * clampN(.38 + k.v / 17, .38, 1);
      if (k.bullet > 0) w *= 1.7;
      if (k.spin > 0) { w = 0; k.h *= .9 }
      let kc = kAt(T, k.s), den = 1 - kc * k.lane; if (den < .4) den = .4;
      let ds = k.v * dcos(k.h) / den;
      k.h += (w - kc * ds) * SDT;
      if (k.h > HMAX) k.h = HMAX; else if (k.h < -HMAX) k.h = -HMAX;
      if (k.finish || (k.cpu && !ctrl)) k.h *= .97;
      k.lane += k.v * dsin(k.h) * SDT; k.s += ds * SDT;
      if (k.lane > WALL || k.lane < -WALL) {
        let side = k.lane > 0 ? 1 : -1; k.lane = side * WALL;
        let into = k.v * dsin(k.h) * side;
        if (into > 0) { if (into > 3) { k.v *= .8; k.wallT = t } k.h = -k.h * .25; k.drift = 0; k.charge = 0 }
      }
    }
    // Contatti tra kart
    for (let a = 0; a < K.length; a++)for (let b = a + 1; b < K.length; b++) {
      let p = K[a], q = K[b], ds = q.s - p.s, dl = q.lane - p.lane;
      if (ds > 2.4 || ds < -2.4 || dl > 1.75 || dl < -1.75) continue;
      let pp = p.bullet > 0 ? 2 : p.star > 0 ? 1 : 0, qp = q.bullet > 0 ? 2 : q.star > 0 ? 1 : 0;
      if (pp > qp && q.spin <= 0) hitKart(s, q, pp === 2 ? 'bullet' : 'star', p.id);
      else if (qp > pp && p.spin <= 0) hitKart(s, p, qp === 2 ? 'bullet' : 'star', q.id);
      let dir = dl > 0 ? 1 : dl < 0 ? -1 : (p.i < q.i ? 1 : -1), push = (1.75 - (dl < 0 ? -dl : dl)) * .5;
      let wp = p.shield > 0 ? .25 : q.shield > 0 ? 1.75 : 1, wq = 2 - wp;
      p.lane -= dir * push * wp; q.lane += dir * push * wq;
      if (dl < 1.1 && dl > -1.1) { let back = ds > 0 ? p : q, front = ds > 0 ? q : p; if (back.v > front.v) { let x = (back.v - front.v) * .5; back.v -= x; front.v += x * .6 } }
    }
  }
  // Scatole oggetto, pannelli turbo, rampe, giri e arrivo
  let ranks = order(s), n = s.plus ? K.filter(k => !k.out).length : K.length;
  // Plus: ogni 30 s esce chi è più indietro (a pari distanza chi parte più dietro in griglia).
  if (s.plus && !s.end && t % PLUS_ELIM === 0) {
    let live = K.filter(k => !k.out);
    if (live.length > 1) {
      let last = live.reduce((a, b) => b.s < a.s || (b.s === a.s && b.i > a.i) ? b : a);
      last.out = t; last.finish = 1; last.item = ''; last.roll = 0; last.drift = 0; last.boost = 0; last.star = 0; last.bullet = 0; last.shield = 0;
      if (live.length - 1 <= 1) s.end = t;
      ranks = order(s); n = live.length - 1;
    }
  }
  for (let k of K) {
    if (k.finish) continue;
    let lap = Math.floor(k.s / T.L);
    if (lap > k.lap && k.s >= 0) { k.lap = lap; k.lapT.push(t) }
    if (k.s >= goal) { let f = (goal - k.ps) / ((k.s - k.ps) || 1); k.finish = Math.max(1, Math.round((t - 1 + clampN(f, 0, 1)) * DT)); k.drift = 0; continue }
    let pos = dmod(k.s, T.L);
    for (let bi = 0; bi < T.def.boxes.length; bi++) {
      let bs = T.def.boxes[bi] * T.L, d = pos - bs; if (d > 1.9 || d < -1.9) continue;
      for (let j = 0; j < 4; j++) {
        let id = bi * 4 + j, bl = (j - 1.5) * 3.2; if ((s.boxes[id] || 0) > t) continue;
        let dl = k.lane - bl; if (dl > 1.7 || dl < -1.7) continue;
        s.boxes[id] = t + 70;
        if (!k.item && k.roll <= 0) { let pr = n > 1 ? ranks.indexOf(k) / (n - 1) : 0; k.rollItem = rollItem(roll(r.mini.seed ^ k.seed, t, id), roll(k.seed ^ 0x5bd1e995, t, id), ranks.indexOf(k), n); k.roll = 26; k.getT = t }
      }
    }
    for (let pi = 0; pi < T.def.pads.length; pi++) { let d = pos - T.def.pads[pi] * T.L; if (d < 3 && d > -3 && k.lane < 3.4 && k.lane > -3.4 && k.padT < t - 20) { k.boost = Math.max(k.boost, 22); k.v = Math.max(k.v, 31); k.padT = t } }
    for (let ri of T.def.ramps) { let d = pos - ri * T.L; if (d < 2 && d > -2 && k.lane < 5 && k.lane > -5 && k.rampT < t - 30 && k.v > 12) { k.air = 16; k.rampT = t; if (k.drift) { k.drift = 0; k.charge = 0 } } }
  }
  // Proiettili e trappole
  let dead = new Set();
  for (let o of s.objs) {
    if (dead.has(o.id)) continue;
    if (--o.life <= 0) { if (o.t === 'bomb') boom(s, o, dead); dead.add(o.id); continue }
    if (o.t === 'rocket') {
      let tg = o.target ? K.find(q => q.id === o.target && !q.finish) : null;
      if (tg) { let dl = tg.lane - o.lane, gap = tg.s - o.s, rate = gap < 12 ? 1 : .35; o.lane += clampN(dl, -rate * 2, rate * 2); if (gap < 9 && gap > -4) o.lane = tg.lane }
      else o.lane += (lineAt(T, o.s) - o.lane) * .05;
      o.ps = o.s; o.s += o.v * DT / 1000;
      for (let q of K) {
        if (q.finish || (q.id === o.owner && t - o.born < 30)) continue;
        if (tg && q !== tg && (q.lane - o.lane > 1.4 || q.lane - o.lane < -1.4)) continue;
        if (!tg || q === tg) { let rel = q.s - o.s, prev = q.s - (o.ps ?? o.s); if ((rel < 1.8 && rel > -2.5) || (prev > 0 && rel <= 0)) { let dl = q.lane - o.lane; if (dl < 2 && dl > -2) { hitKart(s, q, 'rocket', o.owner); boom(s, o, null); dead.add(o.id); break } } }
      }
      if (dead.has(o.id)) continue;
      for (let b of s.objs) { if (b.t !== 'banana' || dead.has(b.id)) continue; let d = b.s - o.s, dl = b.lane - o.lane; if (d < 2 && d > -2 && dl < 1.4 && dl > -1.4) { dead.add(b.id); dead.add(o.id); boom(s, o, null); break } }
    } else if (o.t === 'bomb') {
      if (o.fuse > 0) { o.s += o.v * DT / 1000; if (--o.fuse === 0) { boom(s, o, dead); dead.add(o.id) } }
    } else if (o.t === 'cloud') {
      if (o.hover > 0) {
        // Gira sopra la testa del bersaglio, poi scarica il fulmine
        let q = K.find(x => x.id === o.target);
        if (!q || q.finish) { dead.add(o.id); continue }
        o.ps = o.s; o.s = q.s; o.lane = q.lane;
        if (--o.hover === 0) {
          hitKart(s, q, 'cloud', o.owner);
          for (let x of K) { if (x === q || x.finish) continue; let d = x.s - q.s, dl = x.lane - q.lane; if (d < 4 && d > -4 && dl < 3.5 && dl > -3.5) hitKart(s, x, 'cloud', o.owner) }
          s.booms.push({ tick: t, s: q.s, lane: q.lane, big: true, kind: 'cloud' }); if (s.booms.length > 10) s.booms.shift();
          dead.add(o.id);
        }
      } else {
        let tg = order(s).find(x => !x.finish);
        if (!tg) { dead.add(o.id); continue }
        o.target = tg.id; o.ps = o.s;
        let gap = tg.s - o.s, step = o.v * DT / 1000;
        o.s += gap > step ? step : gap > 0 ? gap : 0;
        let dl = (gap < 40 ? tg.lane : lineAt(T, o.s)) - o.lane; o.lane += clampN(dl, -.7, .7);
        if (tg.s - o.s < 2.5) { o.hover = 26; o.s = tg.s }
      }
    } else if (o.t === 'shell') {
      o.ps = o.s; o.s += o.v * dcos(o.a) * DT / 1000; o.lane += o.v * dsin(o.a) * DT / 1000;
      if (o.lane > WALL - .4 || o.lane < -WALL + .4) { o.lane = o.lane > 0 ? WALL - .4 : -WALL + .4; o.a = -o.a; if (++o.bounces > 5) { dead.add(o.id); continue } }
      for (let q of K) {
        if (q.finish || (q.id === o.owner && t - o.born < 20)) continue;
        let rel = q.s - o.s, prev = q.s - o.ps, dl = q.lane - o.lane;
        if (dl > 1.5 || dl < -1.5) continue;
        if ((rel < 1.6 && rel > -1.6) || (prev > 0 && rel <= 0)) { hitKart(s, q, 'shell', o.owner); boom(s, o, null); dead.add(o.id); break }
      }
      if (dead.has(o.id)) continue;
      for (let b of s.objs) { if ((b.t !== 'banana' && b.t !== 'shell') || b === o || dead.has(b.id)) continue; let d = b.s - o.s, dl = b.lane - o.lane; if (d < 1.6 && d > -1.6 && dl < 1.4 && dl > -1.4) { dead.add(b.id); dead.add(o.id); boom(s, o, null); break } }
    } else if (o.t === 'banana') {
      for (let q of K) {
        if (q.finish || q.air > 0 || (q.id === o.owner && t - o.born < 24)) continue;
        let d = q.s - o.s, pd = q.ps - o.s, dl = q.lane - o.lane;
        if (dl > 1.35 || dl < -1.35) continue;
        if ((d < 1.2 && d > -1.2) || (pd < 0 && d >= 0)) { hitKart(s, q, 'banana', o.owner); dead.add(o.id); break }
      }
    }
  }
  if (dead.size) s.objs = s.objs.filter(o => !dead.has(o.id));
}
function boom(s, o, dead) {
  s.booms.push({ tick: s.tick, s: o.s, lane: o.lane, big: o.t === 'bomb' }); if (s.booms.length > 10) s.booms.shift();
  if (o.t !== 'bomb') return;
  for (let q of s.karts) { if (q.id === o.owner) continue; let d = q.s - o.s, dl = q.lane - o.lane; if (d < BOMB_R && d > -BOMB_R && dl < BOMB_R && dl > -BOMB_R && d * d + dl * dl < BOMB_R * BOMB_R) hitKart(s, q, 'bomb', o.owner) }
  if (dead) for (let b of s.objs) { if (b.t === 'banana') { let d = b.s - o.s, dl = b.lane - o.lane; if (d < 6 && d > -6 && dl < 6 && dl > -6) dead.add(b.id) } }
}
// Pilota automatico (CPU, chi è arrivato e il bot di prova).
function cpuMask(r, s, T, k, botMul = 0) {
  if (k.spin > 0) return 7;
  let t = s.tick, look = 7 + k.v * .38, sAhead = k.s + look, target = lineAt(T, sAhead) * (.55 + .45 * k.skill) + k.bias;
  let pos = dmod(k.s, T.L), item = 0;
  // Punta alle scatole se non ha oggetti
  if (!k.item && k.roll <= 0 && !k.finish) for (let bi = 0; bi < T.def.boxes.length; bi++) {
    let d = dmod(T.def.boxes[bi] * T.L - pos, T.L); if (d > 4 && d < 34) { let best = 9, bl = target; for (let j = 0; j < 4; j++) { let id = bi * 4 + j, l = (j - 1.5) * 3.2; if ((s.boxes[id] || 0) > t + d / Math.max(k.v, 5) * 20) continue; let e = Math.abs(l - k.lane); if (e < best) { best = e; bl = l } } target = bl; break }
  }
  // Pannelli turbo
  if (k.skill > .5 && !k.finish) for (let p of T.def.pads) { let d = dmod(p * T.L - pos, T.L); if (d > 2 && d < 30) { target = clampN(target, -2.2, 2.2); break } }
  // Evita banane e bombe
  for (let o of s.objs) {
    if (o.t === 'rocket' || o.t === 'cloud') continue;
    let d = o.s - k.s; if (d < 2 || d > 30) continue;
    let dl = o.lane - target; if (dl < 2.4 && dl > -2.4 && roll(k.seed, Math.floor(t / 20), o.id) < .35 + .6 * k.skill) target = o.lane + (dl > 0 ? -3.2 : 3.2);
  }
  target = clampN(target, -ROAD + .8, ROAD - .8);
  let hDes = clampN((target - k.lane) / look, -.45, .45), kc = kAt(T, k.s + 3);
  let w = kc * k.v + (hDes - k.h) * 4.2, steer = clampN(w / (TURN * clampN(.38 + k.v / 17, .38, 1) * (k.bullet > 0 ? 1.7 : 1)), -1, 1);
  // Oggetti
  if (k.item && k.roll <= 0 && !k.finish && t - k.holdT > 14 + Math.floor(roll(k.seed, k.holdT, 9) * 40)) {
    let held = t - k.holdT, ahead = null, behind = null;
    for (let q of s.karts) { if (q === k || q.finish) continue; let d = q.s - k.s; if (d > 0 && (!ahead || d < ahead.s - k.s)) ahead = q; if (d < 0 && (!behind || d > behind.s - k.s)) behind = q }
    let dA = ahead ? ahead.s - k.s : 1e9, dB = behind ? k.s - behind.s : 1e9, it = k.item;
    let incoming = s.objs.some(o => (o.t === 'rocket' || (o.t === 'cloud' && o.hover > 0)) && o.target === k.id);
    if (it === 'boost' && (Math.abs(kAt(T, k.s + 25)) < .012 || held > 120)) item = 1;
    if ((it === 'banana' || it === 'triple') && (dB < 18 || held > 160)) item = 1;
    if (it === 'rocket' && (dA < 140 || held > 200)) item = 1;
    if (it === 'shield' && (incoming || held > 60)) item = 1;
    if (it === 'bolt') item = 1;
    if (it === 'star' && (dA < 25 || dB < 15 || held > 70)) item = 1;
    if (it === 'bullet') item = 1;
    if (it === 'cloud' && (order(s).find(x => !x.finish) !== k || held > 300)) item = 1;
    if (it === 'shells' && ((dA > 4 && dA < 45 && Math.abs(ahead.lane - k.lane) < 2.5) || held > 140)) item = 1;
    if (it === 'bomb' && ((dA > 12 && dA < 32 && Math.abs(ahead.lane - k.lane) < 5) || held > 200)) item = 1;
    if (item && (k.prev & 64)) item = 0;
  }
  return kartMaskFor(steer, false, false, item);
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function kartSim(r, now, extraId = '', extra = []) {
  let m = r.mini, T = track(circuitIndex(m)), tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.kartInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].map(([tick, mask]) => ({ tick, mask })) }
  let key = m.kartKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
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
  while (c.sim.tick < tick) {
    step(r, c.sim, T, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza
// ---------------------------------------------------------------------------------------------
export function kartStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due piloti.');
  let m = r.mini; m.stage = 'kartRace'; m.parallelInputs = r.code !== 'LOCALE'; m.kartPlus = !!r.plus;
  m.kartKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.kartIds = r.order.slice();
  m.kartCircuit = ((hash(m.kartKey) ^ m.seed) >>> 0) % 3; m.kartLaps = LAPS;
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 3500 : 6000); m.deadline = m.startsAt + (m.kartPlus ? Math.min(TICKS, (r.order.length - 1) * PLUS_ELIM + 10) * DT : KART_MS);
  m.kartInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function kartInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'kart' && m.stage === 'kartRace' && !r.players[actor]?.cpu && a.key === m.kartKey && now <= m.deadline + KART_GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.max(1, Math.floor((now - m.startsAt) / DT) + 8)), map = new Map((m.kartInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && kartValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.kartInputs[actor] = [...map].map(([tick, mask]) => ({ tick, mask })).sort((x, y) => x.tick - y.tick);
}
export function kartRows(r, now) {
  let m = r.mini, T = track(circuitIndex(m)), goal = (m.kartLaps || LAPS) * T.L, s = kartSim(r, Math.min(now, m.deadline));
  // Plus: prima chi è rimasto in gara (più avanti = meglio), poi gli eliminati dal più recente.
  if (s.plus) return order(s).map((k, i) => ({ id: k.id, arrived: !k.out, time: null, out: k.out ? k.out * DT : 0, dist: Math.round(Math.max(0, k.s)), progress: clampN(k.s / (T.L * 6), 0, .999), lap: k.lap + 1, score: k.out ? k.out : 100000 + Math.round(Math.max(0, k.s)), place: i + 1 }));
  return s.karts.map(k => ({ id: k.id, arrived: !!k.finish, time: k.finish || null, progress: k.finish ? 1 : clampN(k.s / goal, 0, .999), lap: Math.min(m.kartLaps || LAPS, k.lap + 1) }))
    .sort((a, b) => Number(b.arrived) - Number(a.arrived) || (a.arrived && b.arrived ? a.time - b.time : b.progress - a.progress))
    .map((v, i) => ({ ...v, score: v.arrived ? KART_MS - v.time + 1000 : Math.round(v.progress * 999), place: i + 1 }));
}
// La gara finisce quando arriva anche il penultimo (o allo scadere del tempo massimo).
export function kartComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.stage !== 'kartRace' || now < m.startsAt) return false;
  if (now >= m.deadline + KART_GRACE) return true;
  if (m.kartPlus) { let s = kartSim(r, Math.min(now, m.deadline)); return !!s.end && now >= m.startsAt + s.end * DT + 2600 }
  let s = kartSim(r, Math.min(now, m.deadline)), times = s.karts.filter(k => k.finish).map(k => k.finish).sort((a, b) => a - b), n = s.karts.length;
  if (times.length >= n) return now >= m.startsAt + times.at(-1) + 1200;
  return times.length >= Math.max(1, n - 1) && now >= m.startsAt + times[n - 2] + 1800;
}
export function kartFinish(r, now) {
  let m = r.mini;
  check(kartComplete(r, now), 'Gara ancora in corso.');
  m.revealRows = kartRows(r, now); m.stage = 'kartRecap'; m.revealAt = now; r.nextAt = now + RECAP;
}
export function kartRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'kartRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}
export function kartCircuitName(r) { let c = CIRCUITS[circuitIndex(r.mini)]; return c.icon + ' ' + c.name }

// Solo per i test automatici
export const __kartTest = { CIRCUITS, track, initial, step, cpuMask, order };

// ---------------------------------------------------------------------------------------------
// Vista 3D
// ---------------------------------------------------------------------------------------------
let view = null;
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
function fmt(ms) { let n = Math.max(0, Math.floor(ms)), m = Math.floor(n / 60000), s = Math.floor(n / 1000) % 60, c = Math.floor(n % 1000 / 10); return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0') }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ord = n => n + '°';
const HIT_TEXT = { banana: '🍌 Scivolato sulla banana!', rocket: '🚀 Colpito dal razzo!', bomb: '💣 Travolto dalla bomba!', bolt: '⚡ Fulminato! Sei piccolissimo', star: '⭐ Travolto dalla stella!', shell: '🟢 Colpito dal guscio verde!', bullet: '☄️ Travolto dalla velocità della luce!', cloud: '⛈️ Fulminato dalla nuvola giustiziera!', block: '🛡️ Lo scudo ti ha protetto!' };

const css = `
.sk-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.sk-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:2px 0 10px}
.sk-head h1{font-size:clamp(2rem,4.2vw,3.5rem);margin:2px 0;line-height:1;font-weight:1000;font-style:italic;letter-spacing:-.01em;background:linear-gradient(180deg,#fff7c9,#ffcf3f 50%,#ff6b2c);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(90,20,0,.55))}
.sk-head h1 em{font-style:italic;background:linear-gradient(180deg,#e3f6ff,#5ac8ff 60%,#3a6dff);-webkit-background-clip:text;background-clip:text}
.sk-head p{margin:4px 0 0;color:#d7e2ff;font-size:.9rem}
.sk-head p b{color:#ffe28a}
.sk-clock{padding:9px 16px;border-radius:16px;text-align:center;min-width:120px;background:linear-gradient(180deg,rgba(40,44,90,.9),rgba(16,18,44,.92));border:1px solid rgba(160,190,255,.45);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.sk-clock b{display:block;font-size:1.55rem;color:#fff1b8;font-variant-numeric:tabular-nums}
.sk-clock small{font-size:.62rem;letter-spacing:.12em;opacity:.85}
.sk-layout{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:12px}
.sk-world{position:relative;height:clamp(440px,70vh,780px);overflow:hidden;border-radius:24px;border:2px solid rgba(170,200,255,.55);background:linear-gradient(#7cc4ff,#d9f2ff 60%,#c7b48a);box-shadow:0 14px 40px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.15);isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.sk-world canvas.sk-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.sk-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.sk-label{position:absolute;left:0;top:0;display:flex;align-items:center;gap:4px;padding:2px 8px 2px 2px;border-radius:999px;font-size:.68rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(14,18,36,.74);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000;will-change:transform}
.sk-label i{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--ink,#fff);font-style:normal;font-size:.72rem;overflow:hidden;flex:none;text-shadow:none}
.sk-label i img{width:100%;height:100%;object-fit:cover}
.sk-label em{font-style:normal;color:#ffe28a}
.sk-label.me{background:var(--ink,#fff);color:#10131f;text-shadow:none}.sk-label.me em{color:#10131f}
.sk-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none}
.sk-pos{display:flex;align-items:baseline;padding:2px 14px 4px;border-radius:16px;background:linear-gradient(180deg,rgba(20,24,60,.78),rgba(8,10,30,.78));border:1px solid rgba(255,255,255,.28);box-shadow:0 4px 14px rgba(0,0,0,.35)}
.sk-pos b{font-size:clamp(2.1rem,5vw,3.3rem);font-weight:1000;font-style:italic;line-height:1;background:linear-gradient(180deg,#fff,#ffd447 55%,#ff8a1f);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 rgba(0,0,0,.6))}
.sk-pos sup{font-size:1rem;font-weight:900;color:#ffd447;margin-left:1px}
.sk-pos small{font-size:.9rem;font-weight:900;opacity:.75;margin-left:3px}
.sk-chip{display:grid;place-items:center;align-content:center;min-width:66px;padding:5px 11px;border-radius:14px;background:rgba(12,16,40,.7);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.25);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.sk-chip b{font-size:1.3rem;line-height:1;color:#fff3c0;font-variant-numeric:tabular-nums;font-weight:1000}
.sk-chip small{font-size:.55rem;letter-spacing:.14em;opacity:.8;margin-top:3px}
.sk-chip.final b{color:#ff8f6b;animation:sk-blink .6s infinite alternate}
.sk-plus{display:inline-block;vertical-align:middle;margin-left:10px;padding:4px 10px;border-radius:10px;background:linear-gradient(180deg,#ff8ae0,#c43fd6);border:2px solid #fff;color:#fff;-webkit-text-fill-color:#fff;font-size:.34em;font-style:normal;letter-spacing:.14em;transform:rotate(-6deg)}
.sk-chip.elim{min-width:96px}.sk-chip.elim.danger{background:linear-gradient(180deg,#ff5a5a,#a01818);border-color:#ffd0d0}.sk-chip.elim.danger b{color:#fff;animation:sk-blink .35s infinite alternate}
.sk-rank.last{background:linear-gradient(90deg,#ff3a3a33,transparent)}.sk-rank.last small{color:#ff9a9a;font-weight:900}
.sk-rank.out{opacity:.45}.sk-rank.out b{text-decoration:line-through}
@keyframes sk-blink{to{filter:brightness(1.6)}}
.sk-item{position:absolute;z-index:4;top:10px;left:50%;transform:translateX(-50%);width:clamp(74px,11vw,104px);aspect-ratio:1;border-radius:20px;display:grid;place-items:center;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.22),rgba(20,24,70,.82) 70%);border:3px solid rgba(255,255,255,.75);box-shadow:0 0 0 3px rgba(40,50,120,.7),0 6px 18px rgba(0,0,0,.4);pointer-events:none}
.sk-item span{font-size:clamp(2.2rem,5.6vw,3.4rem);line-height:1;filter:drop-shadow(0 3px 2px rgba(0,0,0,.45))}
.sk-item small{position:absolute;bottom:-20px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:.66rem;font-weight:900;letter-spacing:.06em;padding:2px 8px;border-radius:8px;background:rgba(12,16,40,.8)}
.sk-item i{position:absolute;top:-8px;right:-8px;font-style:normal;font-weight:1000;font-size:.8rem;min-width:24px;height:24px;display:grid;place-items:center;border-radius:12px;background:#ffd447;color:#4a2a06;border:2px solid #fff}
.sk-item i[hidden]{display:none}
.sk-item.rolling{animation:sk-roll .12s infinite alternate}
.sk-item.ready{border-color:#ffe48b;box-shadow:0 0 0 3px rgba(255,180,60,.75),0 0 24px rgba(255,214,110,.8)}
@keyframes sk-roll{to{transform:translateX(-50%) scale(1.06)}}
.sk-map{position:absolute;z-index:3;right:10px;top:10px;width:clamp(110px,17vw,190px);aspect-ratio:1;border-radius:18px;background:rgba(10,14,34,.5);border:1px solid rgba(255,255,255,.25);pointer-events:none}
.sk-banner{position:absolute;z-index:6;top:30%;left:50%;transform:translate(-50%,-50%);padding:10px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(255,250,230,.96),rgba(255,226,150,.96));color:#4a2a06;font-size:clamp(1.05rem,3.2vw,2rem);font-weight:1000;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:none;display:none;white-space:nowrap;animation:sk-pop .35s cubic-bezier(.2,1.5,.4,1)}
.sk-banner.bad{background:linear-gradient(180deg,#ffe0d6,#ff9b7a);color:#5a1406}
.sk-banner.good{background:linear-gradient(180deg,#e9ffe0,#8ff0a4);color:#0c3d1a}
.sk-banner.blue{background:linear-gradient(180deg,#e6f6ff,#8fd3ff);color:#0b2c50}
@keyframes sk-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.sk-feed{position:absolute;z-index:5;left:10px;top:84px;display:grid;gap:5px;pointer-events:none;max-width:48%}
.sk-feed div{padding:4px 10px;border-radius:10px;font-size:.72rem;font-weight:800;background:rgba(12,16,40,.72);border-left:4px solid var(--ink,#ffd447);animation:sk-feed 4s ease forwards;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes sk-feed{0%{opacity:0;transform:translateX(-12px)}8%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0}}
.sk-warn{position:absolute;z-index:6;left:50%;top:clamp(116px,21%,170px);transform:translateX(-50%);padding:6px 16px;border-radius:12px;background:rgba(220,30,40,.88);font-weight:1000;font-size:.9rem;pointer-events:none;display:none;white-space:nowrap;animation:sk-blink .3s infinite alternate}
.sk-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:radial-gradient(circle,rgba(255,255,220,.95),rgba(255,240,120,.6));opacity:0;transition:opacity .45s}
.sk-count{position:absolute;inset:0;z-index:5;display:none;place-items:center;pointer-events:none}
.sk-count span{font-size:clamp(4rem,14vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #2a1a5e;text-shadow:0 8px 0 #2a1a5e,0 0 40px rgba(255,200,80,.8);animation:sk-beat 1s infinite}
.sk-count span.go{color:#7dff8a}
@keyframes sk-beat{0%{transform:scale(1.35);opacity:.2}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
.sk-tour{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:5;padding:8px 16px;border-radius:14px;background:rgba(12,16,40,.78);font-weight:900;font-size:.9rem;pointer-events:none;display:none;white-space:nowrap;text-align:center}
.sk-tour small{display:block;font-weight:700;opacity:.8;font-size:.7rem}
.sk-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.16) 0 30%,rgba(20,24,60,.55) 70%);border:2px solid rgba(255,255,255,.45);box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none}
.sk-pad:before,.sk-pad:after{content:'◀';position:absolute;top:50%;left:9px;transform:translateY(-50%);font-size:.9rem;opacity:.6}
.sk-pad:after{content:'▶';left:auto;right:9px}
.sk-stick{position:absolute;left:50%;top:50%;width:58px;height:58px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#c9d8ff 45%,#5a6fd6);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:none}
.sk-btns{position:absolute;z-index:7;right:14px;bottom:14px;display:grid;grid-template-columns:auto auto;grid-template-rows:auto auto;gap:10px;align-items:end;justify-items:center}
.sk-btns button{position:relative;border-radius:50%!important;padding:0;display:grid;place-items:center;font-weight:1000;line-height:1.05;touch-action:none;color:#fff;cursor:pointer;text-shadow:0 2px 2px rgba(0,0,0,.45);-webkit-tap-highlight-color:transparent}
.sk-btns button small{display:block;font-size:.55rem;opacity:.85;letter-spacing:.08em}
button.sk-b-item{grid-column:2;grid-row:1;width:92px;height:92px;font-size:.8rem;background:radial-gradient(circle at 35% 30%,#ffe9a0,#ffb21e 60%,#d26b00);border:3px solid #fff4d0;box-shadow:0 6px 0 #8a4300,0 10px 22px rgba(0,0,0,.45)}
button.sk-b-drift{grid-column:2;grid-row:2;width:84px;height:84px;font-size:.74rem;background:radial-gradient(circle at 35% 30%,#b7e6ff,#2f8cff 60%,#1046b8);border:3px solid #e0f2ff;box-shadow:0 5px 0 #0b2f80,0 10px 22px rgba(0,0,0,.45)}
button.sk-b-brake{grid-column:1;grid-row:2;width:62px;height:62px;font-size:.62rem;background:radial-gradient(circle at 35% 30%,#ffc1c9,#ff4b6a 60%,#b81838);border:3px solid #ffe0e6;box-shadow:0 4px 0 #7a0f24,0 8px 18px rgba(0,0,0,.45)}
.sk-btns button:active,.sk-btns button.held{transform:translateY(3px) scale(.96);filter:brightness(1.15)}
button.sk-b-item:disabled{filter:grayscale(.85) brightness(.7)}
.sk-help{position:absolute;z-index:4;left:50%;bottom:12px;transform:translateX(-50%);margin:0;padding:5px 12px;border-radius:10px;background:rgba(12,16,40,.66);font-size:.72rem;white-space:nowrap;pointer-events:none}
.sk-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:rgba(10,14,22,.85)}
.sk-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,rgba(32,36,84,.95),rgba(12,14,36,.95));border:1px solid rgba(170,200,255,.3)}
.sk-side h2{margin:0 0 4px;color:#fff1b8;font-size:1.2rem}.sk-side>p{font-size:.74rem;opacity:.8;margin:0 0 10px}
.sk-rank{display:flex;align-items:center;gap:7px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:.8rem}
.sk-rank>span{width:24px;font-weight:1000;color:#ffe28a;font-style:italic}
.sk-rank b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sk-rank small{opacity:.85;font-variant-numeric:tabular-nums;white-space:nowrap}
.sk-rank.me b{color:#ffe7a1}
.sk-dot{width:11px;height:11px;border-radius:50%;background:var(--ink,#fff);box-shadow:0 0 0 2px rgba(255,255,255,.3);flex:none}
.sk-legend{margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:5px;font-size:.68rem}
.sk-legend div{display:flex;gap:5px;align-items:center;padding:4px 6px;border-radius:8px;background:rgba(255,255,255,.06)}
.sk-legend span{font-size:1rem}
.sk-keys{margin-top:12px;font-size:.72rem;opacity:.85;display:grid;gap:4px}.sk-keys kbd{display:inline-block;min-width:20px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);font:inherit;font-weight:800;text-align:center}
@media(max-width:900px){.sk-layout{grid-template-columns:1fr}.sk-world{height:64vh;height:64dvh;min-height:360px}.sk-side{order:2}#sk-ranks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}}
@media(max-width:560px),(max-height:520px){.sk-head{align-items:center}.sk-head p{display:none}.sk-head h1{font-size:1.6rem}.sk-clock{padding:5px 10px;min-width:96px}.sk-clock b{font-size:1.1rem}.sk-pad{width:120px;height:120px;left:10px;bottom:10px}.sk-stick{width:50px;height:50px}button.sk-b-item{width:80px;height:80px}button.sk-b-drift{width:72px;height:72px}button.sk-b-brake{width:54px;height:54px}.sk-btns{right:10px;bottom:10px;gap:8px}.sk-chip{min-width:50px;padding:4px 8px}.sk-chip b{font-size:1.05rem}.sk-pos b{font-size:2rem}.sk-help{display:none}.sk-item{width:68px}.sk-item span{font-size:2.1rem}.sk-map{width:96px}.sk-feed{top:70px}}
@media(max-width:560px) and (orientation:portrait){.sk-top{flex-direction:column;gap:5px}.sk-item{top:10px}.sk-feed{top:auto;bottom:150px;max-width:70%}.sk-warn{top:96px}}
@media(max-height:520px) and (orientation:landscape){.sk-head{display:none}.sk-layout{grid-template-columns:minmax(0,1fr) 170px}.sk-world{height:calc(100vh - 16px);height:calc(100dvh - 16px);min-height:240px;border-radius:16px}.sk-side{order:0;padding:8px;max-height:calc(100dvh - 16px);overflow:auto}.sk-side>p,.sk-legend,.sk-keys{display:none}#sk-ranks{display:block}.sk-rank{padding:3px 0;font-size:.7rem}}
@media(pointer:coarse){.sk-help{display:none}.sk-btns button small{display:none}}
@media(pointer:fine){.sk-pad{opacity:.5}.sk-btns{opacity:.75}}
.sk-spect .sk-pad,.sk-spect .sk-btns,.sk-spect .sk-item{display:none}
`;

export function kartDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { for (let k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) x[k]?.dispose?.(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
  try { v.audio?.ctx.close() } catch { }
}

function racerIds(r) { return r.mini.kartIds || r.order }
function playing(v) { let r = v.r, m = r.mini; return racerIds(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !(Number.isInteger(m.cpuSwitch?.[v.ctx.uid])) && !v.sim?.karts.find(k => k.id === v.ctx.uid)?.out }
function plusNext(s) { return (Math.floor(s.tick / PLUS_ELIM) + 1) * PLUS_ELIM }

export function kartView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.kartKey || !view.world.isConnected) {
    kartDispose();
    if (!document.getElementById('sk-style')) { let st = document.createElement('style'); st.id = 'sk-style'; st.textContent = css; document.head.append(st) }
    let C = CIRCUITS[circuitIndex(m)], legend = ITEM_IDS.map(id => `<div><span>${KART_ITEMS[id].icon}${id === 'triple' || id === 'shells' ? '×3' : ''}</span>${KART_ITEMS[id].name}</div>`).join('');
    ctx.app.innerHTML = `<section class="sk-wrap"><header class="sk-head"><div><small class="eyebrow">STAR PARTY · CORSA DI KART 3D</small><h1>Star <em>Kart</em>${m.kartPlus ? '<span class="sk-plus">PLUS</span>' : ''}</h1><p>Circuito: <b>${C.icon} ${esc(C.name)}</b> · ${esc(C.sub)} · ${m.kartPlus ? 'niente giri: ogni 30 s esce il più indietro' : LAPS + ' giri'}</p></div><div class="sk-clock"><small>TEMPO DI GARA</small><b id="sk-clock">00:00.00</b><small id="sk-note">PREPARATI</small></div></header>
<div class="sk-layout"><div class="sk-world" id="sk-world">
<div class="sk-labels" id="sk-labels"></div>
<div class="sk-top"><div class="sk-pos"><b id="sk-pos">1</b><sup>°</sup><small id="sk-of">/8</small></div><div class="sk-chip${m.kartPlus ? ' elim' : ''}" id="sk-lapchip"><b id="sk-lap">${m.kartPlus ? '0:30' : '1/' + LAPS}</b><small>${m.kartPlus ? 'ELIMINAZIONE' : 'GIRO'}</small></div></div>
<div class="sk-item" id="sk-item"><span id="sk-item-ico">　</span><small id="sk-item-name">NESSUN OGGETTO</small><i id="sk-item-count" hidden></i></div>
<canvas class="sk-map" id="sk-map" width="240" height="240"></canvas>
<div class="sk-feed" id="sk-feed"></div>
<div class="sk-warn" id="sk-warn">🚀 RAZZO IN ARRIVO!</div>
<div class="sk-flash" id="sk-flash"></div>
<div class="sk-banner" id="sk-banner"></div>
<div class="sk-count" id="sk-count"><span>3</span></div>
<div class="sk-tour" id="sk-tour">🎥 ${C.icon} ${esc(C.name)}<small>${esc(C.sub)} · ${m.kartPlus ? 'PLUS: ogni 30 s esce l’ultimo' : LAPS + ' giri'}</small></div>
<div class="sk-pad" id="sk-pad" role="application" aria-label="Volante"><div class="sk-stick" id="sk-stick"></div></div>
<div class="sk-btns"><button class="sk-b-item" id="sk-b-item" aria-label="Usa oggetto"><b>OGGETTO<small>E</small></b></button><button class="sk-b-brake" id="sk-b-brake" aria-label="Freno"><b>FRENO<small>S</small></b></button><button class="sk-b-drift" id="sk-b-drift" aria-label="Derapata"><b>DERAPA<small>SPAZIO</small></b></button></div>
<p class="sk-help">A/D o ←/→ sterzo · il kart accelera da solo · S frena · SPAZIO derapata (mini-turbo) · E oggetto</p>
<div class="sk-fallback" id="sk-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div><aside class="sk-side"><h2>Classifica live</h2><p>${C.icon} ${esc(C.name)} · ${m.kartPlus ? "Plus: ogni 30 s esce il più indietro" : LAPS + " giri"}. Passa sui cubi ❓ per prendere un oggetto.</p><div id="sk-ranks"></div><div class="sk-legend">${legend}</div>
<div class="sk-keys"><span><kbd>A</kbd><kbd>D</kbd> o <kbd>←</kbd><kbd>→</kbd> sterza (il kart accelera da solo)</span><span><kbd>SPAZIO</kbd> derapata: tienila in curva, le scintille blu e poi arancioni danno il mini-turbo</span><span><kbd>E</kbd> usa l’oggetto · <kbd>S</kbd> frena</span></div></aside></div></section>`;
    let world = ctx.app.querySelector('#sk-world');
    let v = view = { bot: /kartbot/.test(location.hash), key: m.kartKey, r, ctx, world, C, track: track(circuitIndex(m)), keys: new Set(), listeners: [], raf: 0, lastFrame: 0, pending: [], lastTick: 0, lastMask: 7, sending: false, lastSend: 0, itemUntil: 0, driftHeld: false, brakeHeld: false, padX: 0, kSteer: 0, karts: new Map(), seen: new Map(), objs: new Map(), boomSeen: 0, boltSeen: -1, camInit: false, hudAt: 0, mapAt: 0 };
    let mine = (m.kartInputs?.[ctx.uid] || []).at(-1); if (mine) { v.lastTick = mine.tick; v.lastMask = mine.mask }
    if (!playing(v)) world.classList.add('sk-spect');
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: world.querySelector('#sk-pad'), stick: world.querySelector('#sk-stick'), on, axis: 'x', tuning: KART_PAD, set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    const holdBtn = (el, key) => {
      on(el, 'pointerdown', e => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.classList.add('held'); v[key] = true; unlockAudio(v) }, { passive: false });
      const up = () => { el.classList.remove('held'); v[key] = false };
      on(el, 'pointerup', up); on(el, 'pointercancel', up); on(el, 'lostpointercapture', up);
    };
    holdBtn(world.querySelector('#sk-b-drift'), 'driftHeld'); holdBtn(world.querySelector('#sk-b-brake'), 'brakeHeld');
    on(world.querySelector('#sk-b-item'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressItem(v) }, { passive: false });
    on(world, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (!view || view !== v) return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if (['KeyE', 'KeyX', 'ControlLeft', 'ControlRight', 'Enter'].includes(e.code) && !e.repeat) pressItem(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => { v.keys.clear(); v.driftHeld = v.brakeHeld = false });
    ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Star Kart 3D non disponibile', e); world.querySelector('#sk-fallback').style.display = 'grid' });
    let loop = ts => {
      if (view !== v || !world.isConnected) { if (view === v) kartDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
    let iv = setInterval(() => { if (view !== v) { clearInterval(iv); return } try { if (v.bot) v.sim = kartSim(v.r, Math.min(v.ctx.now(), v.r.mini.deadline), v.ctx.uid, v.pending); sampleInput(v); flush(v) } catch { } }, 25);
    v.listeners.push([{ removeEventListener: () => clearInterval(iv) }, 'x', null]);
  } else { view.r = r; view.ctx = ctx }
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function racing(v) { let r = v.r, m = r.mini, now = v.ctx.now(); return m.stage === 'kartRace' && now >= m.startsAt && now < m.deadline && playing(v) }
function pressItem(v) {
  if (!racing(v)) return;
  let m = v.r.mini, tick = Math.floor((v.ctx.now() - m.startsAt) / DT) + 1;
  let me = v.sim?.karts.find(k => k.id === v.ctx.uid);
  if (me && !me.item) { if (me.roll <= 0) showBanner(v, '❓ Prendi un cubo oggetto!', 800, 'blue'); return }
  if (me && me.roll > 0) return;
  v.itemUntil = tick + 3;
}
function sampleInput(v) {
  let m = v.r.mini, now = v.ctx.now(), cur = Math.floor((now - m.startsAt) / DT);
  if (!racing(v)) return;
  let k = v.keys, kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  // Sterzo da tastiera progressivo, così si può curvare con precisione.
  let t = performance.now(), dts = Math.min(.1, (t - (v.steerAt || t)) / 1000); v.steerAt = t;
  if (kx) v.kSteer = clamp(v.kSteer + kx * dts * (Math.sign(v.kSteer) === -kx ? 14 : 6.5), -1, 1); else v.kSteer = 0;
  let steer = kx ? v.kSteer : v.padX;
  let brake = v.brakeHeld || k.has('KeyS') || k.has('ArrowDown'), drift = v.driftHeld || k.has('Space') || k.has('ShiftLeft') || k.has('ShiftRight');
  let mask = kartMaskFor(steer, brake, drift, cur + 1 <= v.itemUntil);
  // Pilota automatico solo per i test (#kartbot nell'indirizzo).
  if (v.bot && v.sim) { let me = v.sim.karts.find(p => p.id === v.ctx.uid); if (me && !me.finish) mask = cpuMask(v.r, v.sim, v.track, { ...me }) | (mask & 64) }
  if (mask === v.lastMask) return;
  // Se il comando precedente non è ancora partito lo si aggiorna, così non si accumula ritardo.
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > TICKS) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
}
async function flush(v) {
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'kartRace' || v.sending || now - v.lastSend < 90 || now > m.deadline + KART_GRACE) return;
  let ack = new Set((m.kartInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'kartInput', key: m.kartKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Star Kart: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico
// ---------------------------------------------------------------------------------------------
function sfxVolume() {
  let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55;
  return Number.isFinite(x) ? x : .55;
}
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .6; master.connect(c.destination);
    // Motore: due oscillatori filtrati
    let eg = c.createGain(); eg.gain.value = 0; let lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 3;
    let o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 60; o2.frequency.value = 30;
    let g2 = c.createGain(); g2.gain.value = .5; o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(eg).connect(master); o1.start(); o2.start();
    v.audio = { ctx: c, master, noise: buf, engine: { gain: eg, lp, o1, o2 } };
  } catch { }
}
function sfx(v, kind) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume(); if (!vol) return; if (window.spSample?.('kart', kind, 1)) return;
  let c = a.ctx, t = c.currentTime, g = c.createGain(); g.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), gg = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); gg.gain.setValueAtTime(0, t + delay); gg.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); o.connect(gg).connect(g); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f, dur, gain, delay = 0) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; let gg = c.createGain(); gg.gain.setValueAtTime(gain * vol, t + delay); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); s.connect(fl).connect(gg).connect(g); s.start(t + delay); s.stop(t + delay + dur + .05) };
  if (kind === 'count') tone('square', 520, 520, .22, .1);
  if (kind === 'go') tone('square', 1040, 1040, .5, .12);
  if (kind === 'roll') for (let i = 0; i < 8; i++)tone('triangle', 700 + (i % 2) * 300, 700 + (i % 2) * 300, .05, .06, i * .08);
  if (kind === 'got') { tone('triangle', 660, 660, .1, .1); tone('triangle', 990, 990, .18, .1, .09) }
  if (kind === 'boost') { noise('bandpass', 1400, .6, .45); tone('sawtooth', 200, 600, .5, .08) }
  if (kind === 'mt') { tone('square', 500, 1200, .25, .07); noise('highpass', 3000, .3, .2) }
  if (kind === 'throw') tone('sine', 400, 200, .2, .12);
  if (kind === 'rocket') { noise('bandpass', 800, .8, .5); tone('sawtooth', 300, 900, .6, .06) }
  if (kind === 'hit') { tone('sawtooth', 300, 60, .45, .16); noise('lowpass', 900, .3, .5) }
  if (kind === 'boom') { noise('lowpass', 500, .9, .9); tone('sine', 120, 40, .7, .3) }
  if (kind === 'bolt') { noise('highpass', 2000, .5, .7); tone('sawtooth', 1800, 80, .6, .14) }
  if (kind === 'shield') { tone('sine', 400, 1200, .4, .1); tone('sine', 600, 1800, .4, .06, .05) }
  if (kind === 'block') tone('triangle', 1500, 900, .25, .12);
  if (kind === 'wall') noise('lowpass', 350, .18, .5);
  if (kind === 'lap') [659, 784, 988].forEach((f, i) => tone('triangle', f, f, .2, .12, i * .1));
  if (kind === 'finish') [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .32, .14, i * .11));
  if (kind === 'hop') tone('square', 300, 520, .1, .06);
  if (kind === 'star') [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => tone('square', f, f, .1, .06, i * .08));
  if (kind === 'bullet') { noise('bandpass', 600, 1.4, .8); tone('sawtooth', 120, 900, 1.2, .12) }
}

// ---------------------------------------------------------------------------------------------
// Temi dei circuiti e texture disegnate su canvas
// ---------------------------------------------------------------------------------------------
const THEMES = {
  baia: {
    top: [.13, .42, .9], mid: [.48, .77, .98], hor: [1, .92, .76], sun: [-.45, .6, .35], cloud: .9, cloudTint: [1, .98, .95], fog: '#cbe7f4', fogN: 170, fogF: 640,
    hemi: ['#e3f3ff', '#c9ad7c', 1.25], sunC: '#fff0d4', sunI: 2.7, ground: ['#ecd59d', ['#f6e3b2', '#dcc287', '#e9cf93']], infield: ['#6cbf55', ['#7fd164', '#5aa847', '#8bd66e']],
    shoulder: ['#e7d09a', ['#f3dfaa', '#d9bf84']], wall: ['#ff7a3d', '#ffffff', '#1d4f8f'], kerb: ['#ff3d4d', '#ffffff'], road: '#666d78', line: '#ffffff', sea: 'water', accent: ['#ff5a7a', '#ffd04a', '#2fb7ff', '#7dff8a']
  },
  parco: {
    top: [.2, .5, .92], mid: [.55, .8, .98], hor: [1, .95, .82], sun: [-.3, .55, .5], cloud: .8, cloudTint: [1, 1, 1], fog: '#d4ecf7', fogN: 150, fogF: 620,
    hemi: ['#eaf6ff', '#7fae5a', 1.3], sunC: '#fff3d6', sunI: 2.6, ground: ['#62b34c', ['#6fc257', '#58a443', '#7acb60']], infield: ['#74c45a', ['#82d067', '#66b64f', '#8bd66e']],
    shoulder: ['#ddd2b8', ['#e8dec6', '#cfc2a4']], wall: ['#ffd04a', '#ffffff', '#2f7dff'], kerb: ['#2f7dff', '#ffd04a'], road: '#676c78', line: '#ffffff', sea: 'flat', accent: ['#ff5a7a', '#ffd04a', '#2fb7ff', '#7dff8a']
  },
  montagna: {
    top: [.01, .015, .06], mid: [.03, .07, .2], hor: [.18, .26, .5], sun: [.35, .5, -.6], cloud: .3, cloudTint: [.4, .45, .6], night: 1, fog: '#16233f', fogN: 120, fogF: 540,
    hemi: ['#a8c2ff', '#2a3550', 1.15], sunC: '#d6e4ff', sunI: 1.9, ground: ['#e3ecf9', ['#ffffff', '#d3dff0', '#edf3ff']], infield: ['#8fcdf0', ['#a4dcf7', '#7cbfe6', '#b8e6ff']],
    shoulder: ['#e8eff9', ['#ffffff', '#d6e2f1']], wall: ['#1b2a4a', '#7de3ff', '#b06bff'], kerb: ['#7de3ff', '#ffffff'], road: '#4c5468', line: '#cfeeff', sea: 'flat', accent: ['#7de3ff', '#b06bff', '#5aff9a', '#ffffff']
  }
};
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
let rndSeed = 1;
const rnd = () => (rndSeed = (Math.imul(rndSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
function speckle(g, w, h, base, cols, n, size) { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = .25 + rnd() * .5; let s = size * (.4 + rnd()); g.fillRect(rnd() * w, rnd() * h, s, s) } g.globalAlpha = 1 }
function makeTextures(T, th, id) {
  rndSeed = 99;
  const tx = {};
  tx.road = canvasTex(T, 256, 512, (g, w, h) => {
    g.fillStyle = th.road; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16000; i++) { g.fillStyle = ['#ffffff', '#2a2e36', '#9aa0aa', '#3a3f48'][i % 4]; g.globalAlpha = .06 + rnd() * .14; g.fillRect(rnd() * w, rnd() * h, 1.2, 1.2) } g.globalAlpha = 1;
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(0,0,0,' + (rnd() * .06) + ')'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 30, 20 + rnd() * 60, 0, 0, 7); g.fill() }
    let grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, 'rgba(0,0,0,.18)'); grd.addColorStop(.2, 'rgba(0,0,0,0)'); grd.addColorStop(.8, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = th.line; g.fillRect(8, 0, 6, h); g.fillRect(w - 14, 0, 6, h);
    g.globalAlpha = .9; g.fillRect(w / 2 - 4, 30, 8, 190); g.fillRect(w / 2 - 4, 286, 8, 190); g.globalAlpha = 1;
    // segni di pneumatici
    g.strokeStyle = 'rgba(20,20,24,.14)'; g.lineWidth = 6; for (let i = 0; i < 4; i++) { let x = 50 + i * 50 + rnd() * 10; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 14, h * .3, x - 14, h * .7, x, h); g.stroke() }
  }, 1, 1);
  tx.kerb = canvasTex(T, 32, 64, (g, w, h) => { g.fillStyle = th.kerb[0]; g.fillRect(0, 0, w, h / 2); g.fillStyle = th.kerb[1]; g.fillRect(0, h / 2, w, h / 2); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(0, 0, 3, h) });
  tx.ground = canvasTex(T, 512, 512, (g, w, h) => {
    speckle(g, w, h, th.ground[0], th.ground[1], 9000, 5);
    if (id === 'baia') { g.strokeStyle = 'rgba(180,150,90,.25)'; g.lineWidth = 3; for (let i = 0; i < 26; i++) { let y = rnd() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16)g.lineTo(x, y + Math.sin(x / 40 + i) * 5); g.stroke() } }
    if (id === 'parco') { for (let i = 0; i < 1400; i++) { g.strokeStyle = ['#4f9a3c', '#9be07a', '#3f8a32'][i % 3]; g.globalAlpha = .5; let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 4, y - 5 - rnd() * 6); g.stroke() } g.globalAlpha = 1; for (let i = 0; i < 70; i++) { g.fillStyle = ['#ffffff', '#ffd04a', '#ff7ab0', '#b48bff'][i % 4]; g.beginPath(); g.arc(rnd() * w, rnd() * h, 2 + rnd() * 2, 0, 7); g.fill() } }
    if (id === 'montagna') { for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(150,180,230,' + (rnd() * .35) + ')'; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * 9, 0, 7); g.fill() } }
  }, 90, 90);
  tx.infield = canvasTex(T, 512, 512, (g, w, h) => {
    speckle(g, w, h, th.infield[0], th.infield[1], 12000, 4);
    if (id === 'baia') { for (let i = 0; i < 900; i++) { g.strokeStyle = ['#4f9a3c', '#9be07a', '#6cbf55'][i % 3]; g.globalAlpha = .6; let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 4, y - 6 - rnd() * 6); g.stroke() } g.globalAlpha = 1 }
    if (id === 'parco') { g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 8; i += 2) g.fillRect(i * w / 8, 0, w / 8, h) }
    if (id === 'montagna') { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; for (let i = 0; i < 40; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (rnd() - .5) * 70; y += (rnd() - .5) * 70; g.lineTo(x, y) } g.stroke() } }
  }, 40, 40);
  tx.shoulder = canvasTex(T, 128, 128, (g, w, h) => speckle(g, w, h, th.shoulder[0], th.shoulder[1], 2000, 4), 1, 1);
  tx.wall = canvasTex(T, 1024, 64, (g, w, h) => {
    g.fillStyle = th.wall[0]; g.fillRect(0, 0, w, h);
    let words = ['★ STAR KART ★', 'STAR PARTY', '🏁 TURBO', 'BOARD RUSH', '★ STAR KART ★', 'GRAN PREMIO'];
    for (let i = 0; i < 6; i++) { let x0 = i * w / 6; g.fillStyle = i % 2 ? th.wall[1] : th.wall[2]; g.fillRect(x0 + 4, 6, w / 6 - 8, h - 12); g.fillStyle = i % 2 ? th.wall[0] : '#ffffff'; g.font = '900 30px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words[i], x0 + w / 12, h / 2 + 1) }
  }, 1, 1);
  tx.box = canvasTex(T, 128, 128, (g, w, h) => {
    let grd = g.createLinearGradient(0, 0, w, h); ['#ff5a7a', '#ffd04a', '#7dff8a', '#5ad1ff', '#c88bff'].forEach((c, i) => grd.addColorStop(i / 4, c)); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(6, 6, w - 12, h - 12); g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.font = '900 96px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = '#5a3a9a'; g.strokeText('?', w / 2, h / 2 + 6); g.fillStyle = '#ffffff'; g.fillText('?', w / 2, h / 2 + 6);
  });
  tx.pad = canvasTex(T, 128, 128, (g, w, h) => {
    let grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#ff9a1f'); grd.addColorStop(1, '#ffe14a'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; for (let k = 0; k < 2; k++) { let y = k * h / 2; g.beginPath(); g.moveTo(14, y + 52); g.lineTo(w / 2, y + 14); g.lineTo(w - 14, y + 52); g.lineTo(w - 14, y + 30); g.lineTo(w / 2, y - 8); g.lineTo(14, y + 30); g.closePath(); g.fill() }
  });
  tx.checker = canvasTex(T, 128, 32, (g, w, h) => { for (let i = 0; i < 16; i++)for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 8, j * 8, 8, 8) } });
  tx.ramp = canvasTex(T, 128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffd04a' : '#2a2a33'; g.beginPath(); g.moveTo(i * 32 - 64, 0); g.lineTo(i * 32 - 32, 0); g.lineTo(i * 32 + 32, h); g.lineTo(i * 32, h); g.fill() } });
  return tx;
}
function bannerTex(T, lines, bg, fg, w = 1024, h = 160) {
  return canvasTex(T, w, h, (g) => {
    let grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, bg[0]); grd.addColorStop(1, bg[1]); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
    g.font = 'italic 900 ' + Math.round(h * .42) + 'px system-ui,sans-serif'; g.fillText(lines[0], w / 2, h * (lines[1] ? .38 : .52));
    if (lines[1]) { g.font = '800 ' + Math.round(h * .2) + 'px system-ui,sans-serif'; g.fillText(lines[1], w / 2, h * .76) }
  });
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
// Dettagli veri: palme, alberi e pini Quaternius (CC0), erba al vento, terreni con rilievo, luce HDR.
const KART_LOOK = {
  baia: { env: 'sky', kit: 'beach', trees: ['PalmTree_1', 'PalmTree_3', 'PalmTree_1', 'PalmTree_2'], tall: 7.4, ground: 'sand', infield: 'grass', shoulder: 'sand', props: ['Bush_1', 'Plant_3', 'Rock_Moss_3', 'Bush_2', 'Plant_1'] },
  parco: { env: 'park', kit: 'forest', trees: ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_Autumn_1', 'BirchTree_1'], tall: 7.2, ground: 'grass', infield: 'grass', shoulder: 'stone', props: ['Bush_1', 'BushBerries_1', 'Flowers', 'Plant_3', 'Rock_Moss_1', 'TreeStump'] },
  montagna: { env: 'night', kit: 'snow', trees: ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4', 'PineTree_Snow_1'], tall: 8, ground: 'snow', infield: 'ice', shoulder: 'snow', props: ['Bush_Snow_1', 'Rock_Snow_1', 'TreeStump_Snow', 'WoodLog_Snow', 'Rock_Snow_3'] }
};
function decorate(v, T, scatter) {
  let L = KART_LOOK[v.C.id]; if (!L) return;
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    let scene = v.scene, tx = v.tx, mob = X.ASSET_MOBILE;
    X.useEnvironment(T, v.renderer, scene, L.env, v.C.id === 'montagna' ? .25 : .4);
    X.retexture(T, scene, tx.ground, L.ground, { bump: 2, normalScale: .8 });
    X.retexture(T, scene, tx.infield, L.infield, { bump: 2, normalScale: .7, seed: 3 });
    X.retexture(T, scene, tx.shoulder, L.shoulder, { bump: 2.5, normalScale: .8, seed: 5 });
    if (L.ground === 'grass' || L.infield === 'grass') {
      let pts = scatter(mob ? 1400 : 4200, 1.2, 34, L.ground === 'grass' ? .5 : 0), n = pts.length;
      let gr = X.makeGrass(T, { count: n, rMin: 0, rMax: 1, seed: 9, height: .55, blades: mob ? 3 : 5 }), m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(), up = new T.Vector3(0, 1, 0);
      pts.forEach((pt, i) => { let h = .55 * (.7 + (i * .618 % 1) * .7); q.setFromAxisAngle(up, i * 2.4); p.set(pt.x, 0, pt.z); sc.set(h, h, h); m.compose(p, q, sc); gr.setMatrixAt(i, m) });
      gr.count = n; gr.instanceMatrix.needsUpdate = true; gr.computeBoundingSphere(); scene.add(gr); v.grass = [gr];
    }
    X.loadKit('./models/kit-' + L.kit + '.glb').then(kit => {
      if (view !== v) return;
      let specs = {}, pts = v.swap.pts;
      pts.forEach((pt, i) => { if (mob && i % 3 === 2) return; let nm = L.trees[i % L.trees.length], s = L.tall / 3.3 * (.8 + (i * .37 % 1) * .45); (specs[nm] ||= []).push({ x: pt.x, y: 0, z: pt.z, s, ry: i * 2.1 }) });
      for (let mm of v.swap.meshes) mm.visible = false;
      scatter(mob ? 60 : 160, 1.5, 22).forEach((pt, i) => { let nm = L.props[i % L.props.length]; (specs[nm] ||= []).push({ x: pt.x, y: 0, z: pt.z, s: 1.6 + (i * .53 % 1) * 1.2, ry: i * 1.7 }) });
      scene.add(X.placeKit(T, kit, specs, { shadow: !mob }));
    }).catch(e => console.warn('Star Kart: modelli non caricati', e));
  }).catch(e => console.warn('Star Kart: dettagli 3D non caricati', e));
}

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#sk-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.6)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.classList.add('sk-gl');
  v.world.prepend(renderer.domElement);
  const C = v.C, TR = v.track, th = THEMES[C.id], id = C.id;
  let scene = v.scene = new T.Scene(); scene.background = new T.Color(th.fog); scene.fog = new T.Fog(th.fog, th.fogN, th.fogF);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .35;
  let camera = v.camera = new T.PerspectiveCamera(66, 1, .1, 1800);
  const tx = v.tx = makeTextures(T, th, id);
  const mats = new Map(), M = (key, opts) => { if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ roughness: .85, ...opts })); return mats.get(key) };
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  rndSeed = 4242 + circuitIndex(v.r.mini) * 77;
  // Luci
  scene.add(new T.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
  let sun = v.sun = new T.DirectionalLight(th.sunC, th.sunI), sd = new T.Vector3(...th.sun).normalize();
  v.sunDir = sd; sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260; sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  // Cielo
  v.sky = new T.Mesh(new T.SphereGeometry(1500, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sd }, time: { value: 0 }, cTop: { value: new T.Vector3(...th.top) }, cMid: { value: new T.Vector3(...th.mid) }, cHor: { value: new T.Vector3(...th.hor) }, cCloud: { value: new T.Vector3(...th.cloudTint) }, amount: { value: th.cloud }, night: { value: th.night || 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun,cTop,cMid,cHor,cCloud;uniform float time,amount,night;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}
void main(){float y=vP.y;vec3 c=mix(cHor,cMid,smoothstep(-.02,.22,y));c=mix(c,cTop,smoothstep(.2,.8,y));float sd=max(dot(vP,sun),0.);c+=cHor*pow(sd,5.)*.35+vec3(1.,.96,.85)*pow(sd,600.)*3.;
if(y>0.){vec2 uv=vP.xz/(y+.12)*1.3+vec2(time*.01,0.);float cl=smoothstep(.5,.85,fbm(uv))*amount;float sh=smoothstep(.5,.95,fbm(uv+vec2(.06,.03)));vec3 cc=mix(cCloud,cCloud*.72,sh*.7);c=mix(c,cc,cl*smoothstep(0.,.14,y));}
if(night>.5&&y>0.){vec2 sp=vP.xz/(y+.35)*260.;float st=step(.9965,h(floor(sp)))*smoothstep(.05,.3,y);c+=vec3(st)*(.6+.4*sin(time*3.+h(floor(sp))*40.));
float ax=vP.x*3.+vP.z*1.2;float band=smoothstep(.08,.22,y)*smoothstep(.75,.3,y);float cur=n(vec2(ax*1.5+time*.05,time*.1))*n(vec2(ax*6.,y*3.-time*.2));float rib=pow(max(0.,sin(ax*2.+n(vec2(ax,time*.07))*5.)),3.);
c+=mix(vec3(.1,1.,.55),vec3(.6,.25,1.),smoothstep(.15,.5,y))*band*(rib*.9+cur*.6)*.75;}
if(y<0.)c=cHor*.85;gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // ---------------- Terreno ----------------
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < TR.N; i++) { minX = Math.min(minX, TR.px[i]); maxX = Math.max(maxX, TR.px[i]); minZ = Math.min(minZ, TR.pz[i]); maxZ = Math.max(maxZ, TR.pz[i]) }
  let cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, rad = Math.max(maxX - minX, maxZ - minZ) / 2;
  v.center = { x: cx, z: cz, r: rad };
  const groundMat = M('ground', { map: tx.ground, roughness: id === 'montagna' ? .65 : .95 });
  if (th.sea === 'flat') { let gr = add(new T.PlaneGeometry(3200, 3200), groundMat, cx, -.02, cz, scene, false); gr.rotation.x = -Math.PI / 2; tx.ground.repeat.set(180, 180) }
  else {
    let isl = add(new T.CircleGeometry(rad + 95, 96), groundMat, cx, -.02, cz, scene, false); isl.rotation.x = -Math.PI / 2; tx.ground.repeat.set(30, 30);
    // bordo dell'isola che scende verso il mare
    let rim = add(new T.CylinderGeometry(rad + 95, rad + 118, 3, 96, 1, true), M('rim', { color: id === 'baia' ? '#d9bd80' : '#231c1c', roughness: 1 }), cx, -1.52, cz, scene, false);
    let seaMat = new T.ShaderMaterial({
      fog: true, uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { time: { value: 0 }, sun: { value: sd }, lava: { value: th.sea === 'lava' ? 1 : 0 } }]),
      vertexShader: `varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
      fragmentShader: `uniform float time,lava;uniform vec3 sun;varying vec3 vW;\n#include <fog_pars_fragment>\nfloat h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 p=vW.xz*.04;float a=n(p+vec2(time*.15,time*.1))*.6+n(p*2.3-vec2(time*.2,0.))*.4;vec3 c;
if(lava>.5){float b=n(vW.xz*.03+vec2(time*.05,-time*.04))*.6+n(vW.xz*.09-time*.07)*.4;float crust=smoothstep(.45,.62,b);c=mix(vec3(3.2,1.1,.15),vec3(.09,.04,.04),crust)+vec3(1.6,.4,0.)*pow(1.-crust,3.)*(.5+.5*sin(time*2.+b*20.));}
else{vec3 deep=vec3(.02,.2,.42),shallow=vec3(.1,.62,.78);float d=clamp((length(vW.xz-vec2(${cx.toFixed(1)},${cz.toFixed(1)}))-${(rad + 95).toFixed(1)})/60.,0.,1.);c=mix(shallow,deep,d);c+=vec3(.9,.95,1.)*smoothstep(.62,.9,a)*.35*(1.-d*.6);float sp=pow(max(0.,a-.4),3.)*1.5;c+=vec3(1.,.95,.8)*sp*max(sun.y,0.);}
gl_FragColor=vec4(c,1.);\n#include <fog_fragment>\n}`
    });
    let sea = v.sea = new T.Mesh(new T.PlaneGeometry(3400, 3400, 1, 1), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(cx, -2.6, cz); scene.add(sea);
  }
  // Prato / lago all'interno del circuito
  let shape = new T.Shape(); for (let i = 0; i < TR.N; i += 3) { let p = kartWorld(TR, i * TR.step, 0); i ? shape.lineTo(p.x, -p.z) : shape.moveTo(p.x, -p.z) }
  let inf = add(new T.ShapeGeometry(shape, 2), M('infield', { map: tx.infield, roughness: id === 'montagna' ? .12 : .95, metalness: id === 'montagna' ? .25 : 0 }), 0, .005, 0, scene, false);
  inf.rotation.x = -Math.PI / 2; let uv = inf.geometry.attributes.uv, pos = inf.geometry.attributes.position; for (let i = 0; i < uv.count; i++)uv.setXY(i, pos.getX(i) / 24, pos.getY(i) / 24); tx.infield.repeat.set(1, 1);

  // ---------------- Pista ----------------
  const ribbon = (l0, l1, y0, y1, mat, vLen, s0 = 0, s1 = TR.L, stepM = 2, cast = false, yFn = null) => {
    let verts = [], uvs = [], idx = [], n = Math.max(1, Math.round((s1 - s0) / stepM));
    for (let i = 0; i <= n; i++) {
      let s = s0 + (s1 - s0) * i / n, a = kartWorld(TR, s, l0), b = kartWorld(TR, s, l1), ya = yFn ? yFn(s, 0) : y0, yb = yFn ? yFn(s, 1) : y1;
      verts.push(a.x, ya, a.z, b.x, yb, b.z); uvs.push(0, (s - s0) / vLen, 1, (s - s0) / vLen);
      if (i < n) { let k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) }
    }
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    let o = new T.Mesh(g, mat); o.receiveShadow = true; o.castShadow = cast; scene.add(o); return o;
  };
  M('road', { map: tx.road, roughness: .78 }).side = T.DoubleSide;
  ribbon(-ROAD - .2, ROAD + .2, .04, .04, mats.get('road'), 22);
  let kerbM = M('kerb', { map: tx.kerb, roughness: .6, side: T.DoubleSide });
  for (let sg of [-1, 1]) ribbon(sg * (ROAD + .1), sg * (ROAD + 1.3), .07, .1, kerbM, 4);
  let shM = M('shoulder', { map: tx.shoulder, side: T.DoubleSide }); tx.shoulder.repeat.set(2, 1);
  for (let sg of [-1, 1]) ribbon(sg * (ROAD + 1.3), sg * (WALL + .6), .03, .03, shM, 6);
  // Barriere con le scritte degli sponsor
  let wallM = M('wall', { map: tx.wall, roughness: .55, side: T.DoubleSide });
  for (let sg of [-1, 1]) { ribbon(sg * (WALL + .55), sg * (WALL + .55), 0, 1.05, wallM, 26, 0, TR.L, 2, true); let top = ribbon(sg * (WALL + .45), sg * (WALL + .75), 1.06, 1.06, M('walltop', { color: th.wall[1], roughness: .4, side: T.DoubleSide }), 8) }
  // Linea del traguardo e portale di partenza
  let chk = M('checker', { map: tx.checker, roughness: .6, side: T.DoubleSide }); tx.checker.repeat.set(1, 1);
  ribbon(-ROAD, ROAD, .06, .06, chk, 3, -1.5, 1.5, 3);
  let st = kartWorld(TR, 0, 0), yaw0 = Math.atan2(-st.tx, -st.tz), gate = new T.Group(); gate.position.set(st.x, 0, st.z); gate.rotation.y = yaw0; scene.add(gate);
  let pillarM = M('pillar', { color: th.wall[2], roughness: .4, metalness: .3 });
  for (let sg of [-1, 1]) { add(new T.BoxGeometry(1.1, 7.4, 1.1), pillarM, sg * (WALL + 1.2), 3.7, 0, gate); add(new T.BoxGeometry(1.6, .5, 1.6), M('pbase', { color: '#22252e' }), sg * (WALL + 1.2), .25, 0, gate) }
  let beam = add(new T.BoxGeometry(2 * WALL + 3.6, 2.1, .7), new T.MeshStandardMaterial({ map: bannerTex(T, ['STAR KART', C.icon + ' ' + C.name.toUpperCase()], [th.wall[2], '#1a1d33'], '#ffffff'), roughness: .5 }), 0, 7.3, 0, gate);
  v.lights = [];
  for (let i = 0; i < 5; i++) { let l = add(new T.SphereGeometry(.34, 16, 12), new T.MeshBasicMaterial({ color: '#331111', toneMapped: false }), (i - 2) * 1.2, 5.75, -.45, gate, false); add(new T.CylinderGeometry(.46, .46, .3, 16), M('lamp', { color: '#15161c' }), (i - 2) * 1.2, 5.75, -.25, gate, false).rotation.x = Math.PI / 2; v.lights.push(l) }
  // Cubi oggetto
  v.boxes = [];
  let boxGeo = new T.BoxGeometry(1.35, 1.35, 1.35), boxMat = new T.MeshStandardMaterial({ map: tx.box, emissive: '#ffffff', emissiveMap: tx.box, emissiveIntensity: .55, transparent: true, opacity: .9, roughness: .25 });
  let coreGeo = new T.OctahedronGeometry(.36, 0), coreMat = new T.MeshBasicMaterial({ color: '#fff6c0', toneMapped: false });
  TR.def.boxes.forEach((r, bi) => { for (let j = 0; j < 4; j++) { let p = kartWorld(TR, r * TR.L, (j - 1.5) * 3.2), g = new T.Group(); g.position.set(p.x, 1.15, p.z); let b = new T.Mesh(boxGeo, boxMat); b.castShadow = true; g.add(b, new T.Mesh(coreGeo, coreMat)); scene.add(g); v.boxes.push({ g, b, ph: bi * 1.3 + j * .7 }) } });
  // Pannelli turbo
  let padM = new T.MeshStandardMaterial({ map: tx.pad, emissive: '#ff8a1f', emissiveMap: tx.pad, emissiveIntensity: 1.1, roughness: .4, side: T.DoubleSide }); v.padTex = tx.pad; tx.pad.repeat.set(1, 1);
  for (let p of TR.def.pads) ribbon(-3.3, 3.3, .08, .08, padM, 3, p * TR.L - 3, p * TR.L + 3, 1);
  // Rampe
  let rampM = M('ramp', { map: tx.ramp, roughness: .6, side: T.DoubleSide });
  for (let rp of TR.def.ramps) { let s0 = rp * TR.L - 4.5, s1 = rp * TR.L + 1.6; ribbon(-5.2, 5.2, 0, 0, rampM, 3, s0, s1, .5, true, s => .05 + clamp((s - s0) / (s1 - s0), 0, 1) * 1.1); ribbon(-5.2, 5.2, 0, 1.15, M('rampb', { color: '#2a2a33', side: T.DoubleSide }), 3, s1, s1 + .05, 1) }

  // ---------------- Decorazioni ----------------
  const pts = []; for (let i = 0; i < TR.N; i += 4) pts.push([TR.px[i], TR.pz[i]]);
  const free = v.free = (x, z, d) => { for (let p of pts) { let dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < d * d) return false } return true };
  const dummy = new T.Object3D(); v.swap = { meshes: [], pts: [] };
  const scatter = (n, minD, maxD, inner, tries = 6) => { let out = []; for (let i = 0; i < n * tries && out.length < n; i++) { let s = rnd() * TR.L, side = rnd() < (inner ?? .5) ? -1 : 1, off = WALL + minD + rnd() * (maxD - minD), p = kartWorld(TR, s, side * off); if (free(p.x, p.z, WALL + minD - 1)) out.push(p) } return out };
  const instanced = (geo, mat, list, setup, cast = true) => { let im = new T.InstancedMesh(geo, mat, Math.max(1, list.length)); im.castShadow = cast; im.receiveShadow = true; list.forEach((p, i) => { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); setup(dummy, p, i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix) }); im.count = list.length; scene.add(im); return im };
  // Bandiere lungo il tracciato
  let flagPts = []; for (let s = 20; s < TR.L; s += 34) for (let sg of [-1, 1]) flagPts.push({ ...kartWorld(TR, s + sg * 8, sg * (WALL + 1.6)), sg, k: flagPts.length });
  instanced(new T.CylinderGeometry(.07, .09, 5.4, 6), M('pole', { color: '#e8e8f0', metalness: .5, roughness: .3 }), flagPts, (d, p) => d.position.set(p.x, 2.7, p.z));
  v.flags = flagPts.map((p, i) => { let f = add(new T.PlaneGeometry(1.8, 1.1, 6, 1), new T.MeshStandardMaterial({ color: th.accent[i % th.accent.length], side: T.DoubleSide, roughness: .7 }), p.x, 4.75, p.z, scene, false); f.rotation.y = Math.atan2(-p.tx, -p.tz) + Math.PI / 2; f.geometry.translate(.9, 0, 0); f.userData.base = f.geometry.attributes.position.array.slice(); return f });
  // Tribuna con il pubblico vicino al via
  let gs = kartWorld(TR, 30, -(WALL + 2.6)), gyaw = Math.atan2(-gs.tz, gs.tx), stand = new T.Group(); stand.position.set(gs.x, 0, gs.z); stand.rotation.y = gyaw; scene.add(stand);
  for (let i = 0; i < 5; i++) add(new T.BoxGeometry(44, .7, 2.2), M('tier', { color: i % 2 ? '#d8dbe6' : '#b9bdcc' }), 0, .35 + i * .75, -i * 2.2 - 2, stand).scale.y = 1 + i * 0;
  add(new T.BoxGeometry(46, .4, 14), M('roof', { color: th.wall[2], roughness: .5 }), 0, 8.2, -6, stand);
  for (let sg of [-1, 1]) add(new T.BoxGeometry(.4, 8, .4), M('pole', {}), sg * 22.5, 4, 0, stand);
  let crowd = []; for (let i = 0; i < 5; i++)for (let j = 0; j < 40; j++)if (rnd() < .8) crowd.push({ x: -21 + j * 1.08 + (rnd() - .5) * .2, y: 1.15 + i * .75, z: -i * 2.2 - 2, c: th.accent[Math.floor(rnd() * 4)] });
  let crowdMesh = new T.InstancedMesh(new T.CapsuleGeometry(.28, .45, 3, 6), new T.MeshStandardMaterial({ roughness: .7 }), crowd.length); stand.add(crowdMesh);
  let col = new T.Color(); crowd.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); crowdMesh.setMatrixAt(i, dummy.matrix); crowdMesh.setColorAt(i, col.set(p.c)) });
  v.crowd = { mesh: crowdMesh, list: crowd };
  // Pile di gomme nelle curve più strette
  let tires = []; for (let i = 0; i < TR.N; i += 9) { let kk = TR.k[i]; if (Math.abs(kk) > .028) { let p = kartWorld(TR, i * TR.step, -Math.sign(kk) * (WALL + 1.4)); for (let h = 0; h < 3; h++)tires.push({ x: p.x, z: p.z, y: .25 + h * .42 }) } }
  instanced(new T.TorusGeometry(.42, .2, 8, 16), M('tire', { color: '#1c1d22', roughness: .9 }), tires, (d, p, i) => { d.position.set(p.x, p.y, p.z); d.rotation.x = Math.PI / 2; d.rotation.z = i });
  // Montagne lontane
  let mts = [], lowH = id === 'baia'; for (let i = 0; i < 26; i++) { let a = i / 26 * Math.PI * 2 + rnd() * .2, d = rad + (id === 'montagna' ? 150 : id === 'parco' ? 380 : 420) + rnd() * (id === 'montagna' ? 120 : 200); mts.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, h: lowH ? 30 + rnd() * 60 : id === 'montagna' ? 120 + rnd() * 160 : 40 + rnd() * 50, r: lowH ? 70 + rnd() * 60 : id === 'montagna' ? 70 + rnd() * 60 : 110 + rnd() * 70 }) }
  let mtCol = { baia: '#3f8f4f', parco: '#5d9a5a', montagna: '#41506e' }[id];
  instanced(new T.ConeGeometry(1, 1, 7), M('mt', { color: mtCol, roughness: 1, flatShading: true }), mts, (d, p) => { d.position.set(p.x, p.h / 2 - 4, p.z); d.scale.set(p.r, p.h, p.r) }, false);
  if (id === 'montagna') instanced(new T.ConeGeometry(1, 1, 7), M('mtcap', { color: '#f4f8ff', roughness: .9, flatShading: true }), mts, (d, p) => { d.position.set(p.x, p.h - 4 - p.h * .2, p.z); d.scale.set(p.r * .42, p.h * .42, p.r * .42) }, false);
  // Rocce
  let rocks = scatter(id === 'parco' ? 20 : 70, 2, 40);
  instanced(new T.DodecahedronGeometry(1, 0), M('rock', { color: { baia: '#a89a86', parco: '#9a958c', montagna: '#5a6478' }[id], roughness: 1, flatShading: true }), rocks, (d, p) => { let s = .8 + rnd() * 2.6; d.position.set(p.x, s * .35, p.z); d.scale.set(s, s * (.6 + rnd() * .5), s * (.8 + rnd() * .4)); d.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3) });
  if (id === 'baia') {
    let palms = scatter(110, 3, 55); v.swap.pts = palms;
    v.swap.meshes.push(instanced(new T.CylinderGeometry(.2, .34, 7, 7), M('trunk', { color: '#9a6b3f', roughness: .95 }), palms, (d, p) => { d.position.set(p.x, 3.5, p.z); d.rotation.z = (rnd() - .5) * .25 }));
    let leaves = []; palms.forEach(p => { for (let i = 0; i < 7; i++)leaves.push({ x: p.x, z: p.z, a: i / 7 * Math.PI * 2 + rnd() * .3 }) });
    let leafGeo = new T.ConeGeometry(.6, 4.2, 4); leafGeo.translate(0, 2.1, 0); leafGeo.scale(1, 1, .18);
    v.swap.meshes.push(instanced(leafGeo, M('leaf', { color: '#3f9b3a', roughness: .8, side: T.DoubleSide }), leaves, (d, p) => { d.position.set(p.x, 6.9, p.z); d.rotation.set(0, p.a, 0, 'YXZ'); d.rotateX(1.95) }));
    v.swap.meshes.push(instanced(new T.SphereGeometry(.25, 8, 6), M('coco', { color: '#5a3a1f' }), palms, (d, p) => d.position.set(p.x + .2, 6.6, p.z)));
    // Ombrelloni
    let umb = scatter(16, 6, 30);
    instanced(new T.ConeGeometry(2.2, .9, 10, 1, true), M('umb', { color: '#ff5a7a', side: T.DoubleSide }), umb, (d, p) => d.position.set(p.x, 2.6, p.z));
    instanced(new T.CylinderGeometry(.05, .05, 2.6, 5), M('pole', {}), umb, (d, p) => d.position.set(p.x, 1.3, p.z));
    // Faro e barche
    let lh = new T.Group(); let la = Math.PI * .25; lh.position.set(cx + Math.cos(la) * (rad + 80), 0, cz + Math.sin(la) * (rad + 80)); scene.add(lh);
    for (let i = 0; i < 6; i++) add(new T.CylinderGeometry(2.4 - i * .25, 2.6 - i * .25, 3.2, 16), M('lh' + (i % 2), { color: i % 2 ? '#e2343f' : '#ffffff' }), 0, 1.6 + i * 3.2, 0, lh);
    add(new T.CylinderGeometry(1.3, 1.3, 2, 12), new T.MeshBasicMaterial({ color: '#fff3a0', toneMapped: false }), 0, 20.2, 0, lh, false); add(new T.ConeGeometry(1.8, 1.8, 12), M('lhroof', { color: '#22252e' }), 0, 22, 0, lh);
    v.boats = []; for (let i = 0; i < 6; i++) { let a = rnd() * Math.PI * 2, d = rad + 150 + rnd() * 200, b = new T.Group(); b.position.set(cx + Math.cos(a) * d, -2.4, cz + Math.sin(a) * d); b.rotation.y = rnd() * 6; add(new T.BoxGeometry(2.6, 1.2, 7), M('hull', { color: '#ffffff' }), 0, .4, 0, b); let sail = add(new T.ConeGeometry(2.2, 7, 3), M('sail' + i % 2, { color: i % 2 ? '#ff7a3d' : '#f3f6ff' }), 0, 4.6, 0, b); sail.scale.z = .15; scene.add(b); v.boats.push(b) }
  }
  // Punti fuori pista per le attrazioni (lontani da ogni tratto del tracciato)
  const spot = (fr, side, off) => { for (let k = 0; k < 14; k++) { let p = kartWorld(TR, (fr + k * .013) * TR.L, side * (WALL + off)); if (free(p.x, p.z, WALL + off - 3)) return { ...p, yaw: Math.atan2(-p.tx, -p.tz) } } return null };
  const tint = (im, list, fn) => { let c = new T.Color(); list.forEach((p, i) => im.setColorAt(i, c.set(fn(p, i)))); if (im.instanceColor) im.instanceColor.needsUpdate = true; return im };
  const archAt = (fr, cols) => {
    let p = kartWorld(TR, fr * TR.L, 0), g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.nz, p.nx); scene.add(g);
    cols.forEach((c, i) => { let a = add(new T.TorusGeometry(WALL + 1.6 + i * .9, .45, 10, 48, Math.PI), M('arch' + c, { color: c, roughness: .35 }), 0, 0, 0, g); a.castShadow = false });
    for (let sg of [-1, 1]) add(new T.CylinderGeometry(1.1, 1.3, .6, 16), M('archbase', { color: '#ffffff' }), sg * (WALL + 2.5), .3, 0, g);
    return g;
  };
  if (id === 'parco') {
    v.anim = [];
    // Alberi con chiome tonde (alcuni già autunnali)
    let trees = scatter(130, 3, 60); v.swap.pts = trees;
    v.swap.meshes.push(instanced(new T.CylinderGeometry(.26, .38, 3.4, 7), M('ptrunk', { color: '#7a5235' }), trees, (d, p) => d.position.set(p.x, 1.7, p.z)));
    let blobs = []; trees.forEach(p => { let s = 1.7 + rnd() * 1.3, c = rnd() < .2 ? ['#e8a23a', '#d9622b'][Math.floor(rnd() * 2)] : ['#4fa83a', '#5cb845', '#3f9433'][Math.floor(rnd() * 3)]; for (let i = 0; i < 3; i++)blobs.push({ x: p.x + (rnd() - .5) * s, z: p.z + (rnd() - .5) * s, y: 3.9 + i * s * .55, r: s * (1 - i * .25), c }) });
    v.swap.meshes.push(tint(instanced(new T.IcosahedronGeometry(1, 1), M('canopy', { color: '#ffffff', roughness: .85, flatShading: true }), blobs, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.setScalar(p.r) }), blobs, p => p.c));
    // Siepi, aiuole, panchine e lampioni
    let hedges = []; for (let sv = 70; sv < TR.L - 20; sv += 5.5) { let i = Math.floor(sv / TR.step); if (Math.abs(TR.k[i]) > .02) continue; for (let sg of [-1, 1]) { let p = kartWorld(TR, sv, sg * (WALL + 2.4)); if (free(p.x, p.z, WALL + 1.6)) hedges.push({ ...p }) } }
    instanced(new T.BoxGeometry(1.3, 1.1, 5.6), M('hedge', { color: '#3f8f35', roughness: .95, flatShading: true }), hedges, (d, p) => { d.position.set(p.x, .55, p.z); d.rotation.y = Math.atan2(p.tx, p.tz) });
    let flowers = []; scatter(26, 4, 30).forEach(p => { let c = ['#ff5a7a', '#ffd04a', '#b48bff', '#ffffff', '#ff8a3d'][Math.floor(rnd() * 5)]; for (let i = 0; i < 9; i++)flowers.push({ x: p.x + (rnd() - .5) * 3.4, z: p.z + (rnd() - .5) * 3.4, c }) });
    tint(instanced(new T.IcosahedronGeometry(.32, 0), M('flower', { color: '#ffffff', roughness: .6 }), flowers, (d, p) => d.position.set(p.x, .35, p.z)), flowers, p => p.c);
    let benches = scatter(26, 2.5, 8);
    instanced(new T.BoxGeometry(2.2, .14, .6), M('bench', { color: '#b0773f' }), benches, (d, p) => { d.position.set(p.x, .55, p.z); d.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI / 2 });
    instanced(new T.BoxGeometry(2.2, .5, .1), M('bench', {}), benches, (d, p) => { let a = Math.atan2(p.tx, p.tz) + Math.PI / 2; d.position.set(p.x + Math.sin(a + Math.PI / 2) * .28, .85, p.z + Math.cos(a + Math.PI / 2) * .28); d.rotation.y = a });
    let lamps = []; for (let sv = 40; sv < TR.L; sv += 38) { let p = kartWorld(TR, sv, (sv / 38 % 2 ? 1 : -1) * (WALL + 1.5)); if (free(p.x, p.z, WALL + 1)) lamps.push(p) }
    instanced(new T.CylinderGeometry(.08, .12, 4.4, 6), M('lamppole', { color: '#2f3a33', metalness: .4, roughness: .4 }), lamps, (d, p) => d.position.set(p.x, 2.2, p.z));
    instanced(new T.SphereGeometry(.34, 12, 8), new T.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe7a8', emissiveIntensity: .6 }), lamps, (d, p) => d.position.set(p.x, 4.5, p.z));
    // Archi arcobaleno che scavalcano la pista
    archAt(.13, ['#ff4d6d', '#ffd04a', '#2fb7ff']); archAt(.5, ['#7dff8a', '#ffffff', '#b06bff']);
    // Scivoli
    const slideAt = (p, c) => {
      let g = new T.Group(); g.scale.setScalar(1.6); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw + Math.PI / 2; scene.add(g);
      for (let x of [-.9, .9]) for (let z of [-.9, .9]) add(new T.CylinderGeometry(.09, .09, 3.2, 6), M('pgpole', { color: '#2f7dff', metalness: .3, roughness: .4 }), x, 1.6, z, g);
      add(new T.BoxGeometry(2, .2, 2), M('pgdeck', { color: '#ffd04a' }), 0, 3.1, 0, g);
      add(new T.ConeGeometry(1.6, 1.3, 4), M('pgroof', { color: c }), 0, 4.6, 0, g).rotation.y = Math.PI / 4;
      for (let x of [-.95, .95]) add(new T.CylinderGeometry(.06, .06, 3.3, 6), M('pgpole', {}), x * .5, 1.6, -1.25, g);
      for (let i = 0; i < 6; i++) add(new T.BoxGeometry(1, .08, .08), M('pgdeck', {}), 0, .4 + i * .5, -1.25, g);
      let sl = add(new T.BoxGeometry(1.1, .12, 5), M('slide' + c, { color: c, roughness: .25, metalness: .1 }), 0, 1.6, 3.05, g); sl.rotation.x = .62;
      for (let x of [-.6, .6]) { let r = add(new T.BoxGeometry(.1, .35, 5), M('slide' + c, {}), x, 1.8, 3.05, g); r.rotation.x = .62 }
    };
    // Altalene
    const swingAt = p => {
      let g = new T.Group(); g.scale.setScalar(1.6); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; scene.add(g);
      for (let sg of [-1, 1]) for (let lg of [-1, 1]) { let l = add(new T.CylinderGeometry(.08, .08, 3.6, 6), M('swpole', { color: '#ff5a7a', metalness: .3, roughness: .4 }), sg * 2.6, 1.7, lg * .55, g); l.rotation.x = lg * .3 }
      add(new T.CylinderGeometry(.1, .1, 5.4, 8), M('swpole', {}), 0, 3.45, 0, g).rotation.z = Math.PI / 2;
      for (let i = 0; i < 2; i++) {
        let piv = new T.Group(); piv.position.set(-1.1 + i * 2.2, 3.4, 0); g.add(piv);
        for (let sx of [-.35, .35]) add(new T.CylinderGeometry(.02, .02, 2.6, 4), M('rope', { color: '#d8d8d8' }), sx, -1.3, 0, piv, false);
        add(new T.BoxGeometry(.9, .1, .45), M('swseat', { color: i ? '#2fb7ff' : '#ffd04a' }), 0, -2.6, 0, piv);
        let ph = rnd() * 6; v.anim.push(wt => { piv.rotation.x = Math.sin(wt * 2.1 + ph) * .65 });
      }
    };
    // Altalena a dondolo
    const seesawAt = p => {
      let g = new T.Group(); g.scale.setScalar(1.6); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; scene.add(g);
      add(new T.ConeGeometry(.45, .8, 4), M('pgdeck', {}), 0, .4, 0, g);
      let plank = new T.Group(); plank.position.y = .8; g.add(plank);
      add(new T.BoxGeometry(5, .14, .5), M('plank', { color: '#7dff8a' }), 0, 0, 0, plank);
      for (let sg of [-1, 1]) add(new T.CylinderGeometry(.05, .05, .6, 6), M('pgpole', {}), sg * 2.1, .3, 0, plank).rotation.x = Math.PI / 2;
      let ph = rnd() * 6; v.anim.push(wt => { plank.rotation.z = Math.sin(wt * 1.6 + ph) * .26 });
    };
    // Giostra che gira
    const carouselAt = p => {
      let g = new T.Group(); g.scale.setScalar(1.5); g.position.set(p.x, 0, p.z); scene.add(g);
      add(new T.CylinderGeometry(3.2, 3.4, .3, 24), M('carbase', { color: '#e8e2d4' }), 0, .15, 0, g);
      let top = new T.Group(); g.add(top);
      add(new T.CylinderGeometry(3, 3, .2, 24), M('cardisc', { color: '#ff5a7a' }), 0, .4, 0, top);
      add(new T.CylinderGeometry(.18, .18, 2.2, 8), M('pgpole', {}), 0, 1.5, 0, top);
      add(new T.ConeGeometry(3.2, 1.2, 12), M('carroof', { color: '#ffd04a' }), 0, 3.2, 0, top);
      for (let i = 0; i < 6; i++) { let a = i / 6 * Math.PI * 2; add(new T.CylinderGeometry(.05, .05, 2.4, 6), M('pgpole', {}), Math.cos(a) * 2.3, 1.6, Math.sin(a) * 2.3, top); add(new T.BoxGeometry(.7, .5, .9), M('carseat' + i % 3, { color: ['#2fb7ff', '#7dff8a', '#b06bff'][i % 3] }), Math.cos(a) * 2.3, .8, Math.sin(a) * 2.3, top).rotation.y = -a }
      v.anim.push(wt => { top.rotation.y = wt * .9 });
    };
    // Cavallini a molla, sabbiera, cupola per arrampicarsi e fontana
    const springAt = p => {
      let g = new T.Group(); g.scale.setScalar(1.6); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; scene.add(g);
      add(new T.CylinderGeometry(.18, .18, .7, 8), M('spring', { color: '#9aa0aa', metalness: .7, roughness: .3 }), 0, .35, 0, g);
      let body = new T.Group(); body.position.y = .75; g.add(body);
      add(new T.CapsuleGeometry(.32, .8, 4, 8), M('horse', { color: '#ff8a3d' }), 0, .2, 0, body).rotation.z = Math.PI / 2;
      add(new T.SphereGeometry(.28, 10, 8), M('horse', {}), .55, .55, 0, body);
      let ph = rnd() * 6; v.anim.push(wt => { body.rotation.z = Math.sin(wt * 3.2 + ph) * .2 });
    };
    const sandAt = p => {
      let g = new T.Group(); g.scale.setScalar(1.6); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; scene.add(g);
      add(new T.BoxGeometry(6, .12, 6), M('sand', { color: '#f1d9a0', roughness: 1 }), 0, .1, 0, g);
      for (let sg of [-1, 1]) { add(new T.BoxGeometry(6.4, .4, .3), M('wood', { color: '#b0773f' }), 0, .2, sg * 3.1, g); add(new T.BoxGeometry(.3, .4, 6.4), M('wood', {}), sg * 3.1, .2, 0, g) }
      add(new T.ConeGeometry(.9, .8, 10), M('sand', {}), -1.2, .4, .8, g); add(new T.CylinderGeometry(.3, .22, .5, 10), M('bucket', { color: '#ff4d6d' }), 1.1, .35, -.9, g);
    };
    const domeAt = p => { let d = add(new T.IcosahedronGeometry(3.6, 1), new T.MeshStandardMaterial({ color: '#ff8a3d', wireframe: true }), p.x, 0, p.z); d.scale.y = 1.1 };
    const fountainAt = p => {
      add(new T.CylinderGeometry(4, 4.3, .8, 28), M('stone', { color: '#d6d2c8' }), p.x, .4, p.z);
      let w = add(new T.CylinderGeometry(3.6, 3.6, .1, 28), new T.MeshStandardMaterial({ color: '#5ad1ff', roughness: .1, metalness: .2, transparent: true, opacity: .85 }), p.x, .78, p.z, scene, false);
      add(new T.CylinderGeometry(.5, .7, 2, 12), M('stone', {}), p.x, 1.5, p.z);
      let jet = add(new T.ConeGeometry(1.2, 3.2, 16, 1, true), new T.MeshStandardMaterial({ color: '#bfeaff', transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false }), p.x, 3.4, p.z, scene, false); jet.rotation.x = Math.PI;
      v.anim.push(wt => { jet.scale.set(1 + Math.sin(wt * 5) * .08, 1 + Math.sin(wt * 3) * .12, 1 + Math.sin(wt * 5) * .08); w.position.y = .78 + Math.sin(wt * 2) * .02 });
    };
    const kinds = [slideAt, swingAt, carouselAt, seesawAt, slideAt, springAt, sandAt, swingAt, domeAt, seesawAt, carouselAt, slideAt, springAt, swingAt, slideAt, carouselAt, seesawAt, swingAt, domeAt, slideAt];
    kinds.forEach((fn, i) => { let p = spot(.06 + i * .047, i % 2 ? 1 : -1, 7.5 + (i % 3) * 2.5); if (p) fn(p, ['#ff4d6d', '#2fb7ff', '#7dff8a'][i % 3]) });
    for (let i = 0; i < 2; i++) { let p = spot(.33 + i * .42, i ? -1 : 1, 26); if (p) fountainAt(p) }
    // Palloncini che fluttuano nel cielo
    let balloons = []; for (let i = 0; i < 24; i++) { let p = kartWorld(TR, rnd() * TR.L, (rnd() < .5 ? -1 : 1) * (WALL + 6 + rnd() * 30)); balloons.push({ x: p.x, z: p.z, y: 12 + rnd() * 18, ph: rnd() * 6, c: th.accent[i % 4] }) }
    let bim = tint(instanced(new T.SphereGeometry(.9, 12, 10), M('balloon', { color: '#ffffff', roughness: .3 }), balloons, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.set(1, 1.2, 1) }, false), balloons, p => p.c);
    v.anim.push(wt => { balloons.forEach((p, i) => { dummy.position.set(p.x + Math.sin(wt * .3 + p.ph) * 2, p.y + Math.sin(wt * .7 + p.ph) * 1.2, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1.2, 1); dummy.updateMatrix(); bim.setMatrixAt(i, dummy.matrix) }); bim.instanceMatrix.needsUpdate = true });
  }
  if (id === 'montagna') {
    v.anim = [];
    // Pini innevati
    let pines = scatter(170, 3, 60); v.swap.pts = pines;
    v.swap.meshes.push(instanced(new T.CylinderGeometry(.22, .3, 2.2, 6), M('ptrunk', { color: '#5a3e28' }), pines, (d, p) => d.position.set(p.x, 1.1, p.z)));
    let cones = []; pines.forEach(p => { let s = .9 + rnd() * .8; for (let i = 0; i < 3; i++)cones.push({ x: p.x, z: p.z, y: 2.2 + i * 1.6 * s, r: (2.4 - i * .6) * s, h: 2.6 * s }) });
    v.swap.meshes.push(instanced(new T.ConeGeometry(1, 1, 8), M('pine', { color: '#1f4a3a', roughness: .9, flatShading: true }), cones, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.set(p.r, p.h, p.r) }));
    v.swap.meshes.push(instanced(new T.ConeGeometry(1, 1, 8), M('pinesnow', { color: '#ffffff', roughness: .7, flatShading: true }), cones, (d, p) => { d.position.set(p.x, p.y + p.h * .22, p.z); d.scale.set(p.r * .62, p.h * .55, p.r * .62) }));
    // Pareti di roccia con la neve in cima
    let cliffs = scatter(70, 16, 80);
    instanced(new T.DodecahedronGeometry(1, 0), M('cliff', { color: '#4a5468', roughness: 1, flatShading: true }), cliffs, (d, p, i) => { let s = 6 + rnd() * 11; p.s2 = s; d.position.set(p.x, s * .55, p.z); d.scale.set(s, s * (1 + rnd() * .9), s * .9); d.rotation.set(0, rnd() * 3, 0); p.h2 = d.scale.y });
    instanced(new T.DodecahedronGeometry(1, 0), M('cliffsnow', { color: '#f2f6ff', roughness: .8, flatShading: true }), cliffs, (d, p) => { d.position.set(p.x, p.s2 * .55 + p.h2 * .62, p.z); d.scale.set(p.s2 * .7, p.h2 * .45, p.s2 * .62) });
    // Cristalli di ghiaccio luminosi
    let ice = scatter(46, 3, 30);
    tint(instanced(new T.OctahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#4ab8ff', emissiveIntensity: .9, roughness: .1, metalness: .2, transparent: true, opacity: .88 }), ice, (d, p) => { let s = .6 + rnd() * 1.5; d.position.set(p.x, s, p.z); d.scale.set(s * .5, s * 1.9, s * .5); d.rotation.set(rnd() * .5, rnd() * 3, rnd() * .5) }), ice, (p, i) => i % 3 ? '#bfeaff' : '#e0c8ff');
    // Lampioni lungo la pista
    let lamps = []; for (let sv = 15; sv < TR.L; sv += 24) { let p = kartWorld(TR, sv, (Math.round(sv / 24) % 2 ? 1 : -1) * (WALL + 1.4)); if (free(p.x, p.z, WALL + 1)) lamps.push(p) }
    instanced(new T.CylinderGeometry(.08, .12, 5, 6), M('lamppole', { color: '#2a3148', metalness: .5, roughness: .4 }), lamps, (d, p) => d.position.set(p.x, 2.5, p.z));
    instanced(new T.SphereGeometry(.36, 12, 8), new T.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }), lamps, (d, p) => d.position.set(p.x, 5.1, p.z), false);
    let pools = instanced(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: .16, depthWrite: false }), lamps, (d, p) => { d.position.set(p.x, .09, p.z); d.rotation.x = -Math.PI / 2; d.scale.setScalar(5) }, false); pools.receiveShadow = false;
    // Baite con le finestre accese
    for (let i = 0; i < 4; i++) {
      let p = spot(.1 + i * .24, i % 2 ? 1 : -1, 14); if (!p) continue;
      let g = new T.Group(); g.scale.setScalar(1.6); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw + (i % 2 ? Math.PI / 2 : -Math.PI / 2); scene.add(g);
      add(new T.BoxGeometry(7, 3.6, 5.5), M('chalet', { color: '#6b4a2f', roughness: .9 }), 0, 1.8, 0, g);
      let roof = add(new T.CylinderGeometry(.01, 4.6, 2.6, 4, 1), M('roof2', { color: '#3a2a20' }), 0, 4.9, 0, g); roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, .9);
      let rs = add(new T.CylinderGeometry(.01, 4.4, 2.2, 4, 1), M('roofsnow', { color: '#ffffff', roughness: .7 }), 0, 5.25, 0, g); rs.rotation.y = Math.PI / 4; rs.scale.set(1.15, 1, .9);
      for (let x of [-2, 0, 2]) add(new T.PlaneGeometry(1, 1.1), new T.MeshBasicMaterial({ color: '#ffc85a', toneMapped: false }), x, 2, 2.76, g, false);
      add(new T.BoxGeometry(.7, 2, .7), M('chim', { color: '#5a5a62' }), 2, 6, -.8, g);
    }
    // Seggiovia che sale verso le vette
    let a0 = kartWorld(TR, .3 * TR.L, -(WALL + 30)), ang = Math.atan2(a0.z - cz, a0.x - cx), A = { x: a0.x, y: 6, z: a0.z }, B = { x: cx + Math.cos(ang) * (rad + 170), y: 90, z: cz + Math.sin(ang) * (rad + 170) };
    let towers = []; for (let i = 0; i <= 8; i++) { let u = i / 8; towers.push({ x: A.x + (B.x - A.x) * u, z: A.z + (B.z - A.z) * u, y: A.y + (B.y - A.y) * u }) }
    instanced(new T.CylinderGeometry(.25, .35, 1, 6), M('tower', { color: '#9aa4b8', metalness: .5 }), towers, (d, p) => { d.position.set(p.x, p.y / 2, p.z); d.scale.set(1, p.y + 1.5, 1) });
    let cab = new T.BufferGeometry().setFromPoints([new T.Vector3(A.x, A.y + 1, A.z), new T.Vector3(B.x, B.y + 1, B.z)]); scene.add(new T.Line(cab, new T.LineBasicMaterial({ color: '#202634' })));
    let chairs = []; for (let i = 0; i < 14; i++) chairs.push({ u: i / 14 });
    let cim = tint(instanced(new T.BoxGeometry(1.2, 1, .9), M('chair', { color: '#ffffff' }), chairs, d => d.position.set(0, -99, 0), false), chairs, (p, i) => ['#ff4d6d', '#ffd04a', '#7de3ff'][i % 3]);
    v.anim.push(wt => { chairs.forEach((c, i) => { let u = (c.u + wt * .012) % 1; dummy.position.set(A.x + (B.x - A.x) * u, A.y + (B.y - A.y) * u - .6, A.z + (B.z - A.z) * u); dummy.rotation.set(0, ang, Math.sin(wt * 1.5 + i) * .05); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); cim.setMatrixAt(i, dummy.matrix) }); cim.instanceMatrix.needsUpdate = true });
  }
  // Galleria scavata nella montagna
  if (TR.def.tunnel) {
    let s0 = TR.def.tunnel[0] * TR.L, s1 = TR.def.tunnel[1] * TR.L, tw = WALL + .9, H = 7.2;
    let tm = M('tunnel', { color: '#5d667e', roughness: .95, side: T.DoubleSide });
    for (let sg of [-1, 1]) ribbon(sg * tw, sg * tw, 0, H, tm, 6, s0, s1, 2, true);
    ribbon(-tw, tw, H, H, tm, 6, s0, s1, 2, true);
    let tl = []; for (let sv = s0 + 3; sv < s1; sv += 6) for (let sg of [-1, 1]) tl.push(kartWorld(TR, sv, sg * (tw - .15)));
    instanced(new T.BoxGeometry(.2, .35, 2.2), new T.MeshBasicMaterial({ color: '#ffd88a', toneMapped: false }), tl, (d, p) => { d.position.set(p.x, H - .9, p.z); d.rotation.y = Math.atan2(p.tx, p.tz) }, false);
    for (let sv = s0; sv <= s1; sv += 10) { let p = kartWorld(TR, sv, 0), sy = 7 + rnd() * 6; add(new T.DodecahedronGeometry(1, 0), M('cliff', {}), p.x, H + sy + .4, p.z).scale.set(18 + rnd() * 6, sy, 15); add(new T.DodecahedronGeometry(1, 0), M('cliffsnow', {}), p.x, H + sy * 1.7 + .4, p.z).scale.set(13, sy * .5, 11) }
    for (let sv of [s0, s1]) {
      let p = kartWorld(TR, sv, 0), g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.tx, -p.tz); scene.add(g);
      add(new T.BoxGeometry(2 * tw + 3, 1.6, 1.4), M('portal', { color: '#2a3148' }), 0, H + .8, 0, g);
      for (let sg of [-1, 1]) add(new T.BoxGeometry(1.5, H, 1.4), M('portal', {}), sg * (tw + .75), H / 2, 0, g);
      if (sv === s0) add(new T.PlaneGeometry(2 * tw - 2, 1), new T.MeshBasicMaterial({ map: bannerTex(T, ['GALLERIA DI CRISTALLO'], ['#1b2a4a', '#0b1226'], '#7de3ff', 1024, 96), toneMapped: false, side: T.DoubleSide }), 0, H + .8, .71, g, false);
    }
  }
  // Fiocchi di neve o braci che fluttuano
  if (id === 'montagna') {
    let n = MOBILE ? 500 : 1100, g = new T.BufferGeometry(), arr = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++)arr[i] = (rnd() - .5) * 120;
    g.setAttribute('position', new T.BufferAttribute(arr, 3));
    v.flakes = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: .28, transparent: true, opacity: .9, depthWrite: false }));
    v.flakes.frustumCulled = false; scene.add(v.flakes); v.flakeKind = id;
  }

  // ---------------- Oggetti in pista ----------------
  v.geo = {
    banana: (() => { let g = new T.TorusGeometry(.36, .12, 8, 16, Math.PI * .95); g.rotateZ(-Math.PI * .02); return g })(),
    stem: new T.CylinderGeometry(.05, .06, .16, 6),
    rocket: new T.CylinderGeometry(.24, .24, 1.4, 12), nose: new T.ConeGeometry(.24, .5, 12), fin: new T.BoxGeometry(.06, .4, .4), flame: new T.ConeGeometry(.2, .9, 10),
    bomb: new T.SphereGeometry(.55, 16, 12), shell: new T.SphereGeometry(.75, 18, 12), band: new T.TorusGeometry(.76, .1, 8, 24), fuse: new T.CylinderGeometry(.06, .06, .3, 6), spark: new T.SphereGeometry(.14, 8, 6), puff: new T.IcosahedronGeometry(1, 1), eye: new T.SphereGeometry(.22, 12, 10), pupil: new T.SphereGeometry(.1, 8, 6), brow: new T.BoxGeometry(.42, .08, .06), boom: new T.SphereGeometry(1, 20, 14)
  };
  v.mat = {
    banana: new T.MeshStandardMaterial({ color: '#ffe14a', emissive: '#6a5200', emissiveIntensity: .25, roughness: .45 }), stem: new T.MeshStandardMaterial({ color: '#5a3a1f' }),
    rocket: new T.MeshStandardMaterial({ color: '#e8283c', roughness: .35, metalness: .3 }), white: new T.MeshStandardMaterial({ color: '#ffffff', roughness: .4 }), pupil: new T.MeshBasicMaterial({ color: '#12121a' }),
    flame: new T.MeshBasicMaterial({ color: '#ffb02a', transparent: true, opacity: .9, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending }),
    shell: new T.MeshStandardMaterial({ color: '#2fd15a', emissive: '#0a5a1f', emissiveIntensity: .4, roughness: .25 }),
    bomb: new T.MeshStandardMaterial({ color: '#1b1d26', roughness: .25, metalness: .4 }), spark: new T.MeshBasicMaterial({ color: '#fff070', toneMapped: false }),
    boom: new T.MeshBasicMaterial({ color: '#ff9a2a', transparent: true, opacity: .9, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })
  };
  v.booms = [];
  // Particelle (un solo InstancedMesh)
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.14, 0), new T.MeshBasicMaterial({ toneMapped: false }), 420), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh); v.dm = new T.Object3D(); v.col = new T.Color();
  for (let i = 0; i < 420; i++)v.pfx.mesh.setColorAt(i, v.col.set('#ffffff'));
  v.conf = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.22, .34), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 260), list: [] };
  v.conf.mesh.frustumCulled = false; v.conf.mesh.count = 0; scene.add(v.conf.mesh); for (let i = 0; i < 260; i++)v.conf.mesh.setColorAt(i, v.col.set('#ffffff'));
  // Minimappa
  let mc = v.world.querySelector('#sk-map'), sz = 240, span = Math.max(maxX - minX, maxZ - minZ) + 40;
  v.mapF = (x, z) => [(x - cx) / span * (sz - 24) + sz / 2, (z - cz) / span * (sz - 24) + sz / 2];
  v.mapPath = new Path2D(); for (let i = 0; i <= TR.N; i += 3) { let [a, b] = v.mapF(TR.px[i % TR.N], TR.pz[i % TR.N]); i ? v.mapPath.lineTo(a, b) : v.mapPath.moveTo(a, b) } v.mapPath.closePath(); v.mapCtx = mc.getContext('2d');

  let resize = () => { let w = v.world.clientWidth, h = v.world.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; v.baseFov = w / h < .9 ? 78 : 64; camera.updateProjectionMatrix() };
  v.ro = new ResizeObserver(resize); v.ro.observe(v.world); resize();
  v.ready = true;
  decorate(v, T, scatter);
}

// ---------------------------------------------------------------------------------------------
// Kart e piloti
// ---------------------------------------------------------------------------------------------
function makeKart(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.4), light = color.clone().lerp(new T.Color('#ffffff'), .5);
  let g = new T.Group(), body = new T.Group(); g.add(body);
  let cm = new T.MeshStandardMaterial({ color, roughness: .3, metalness: .25 }), dm = new T.MeshStandardMaterial({ color: dark, roughness: .5, metalness: .2 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .4 });
  let black = new T.MeshStandardMaterial({ color: '#16171d', roughness: .6 }), chrome = new T.MeshStandardMaterial({ color: '#d9dde6', roughness: .2, metalness: .9 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), glass = new T.MeshStandardMaterial({ color: '#1a2a4a', roughness: .1, metalness: .6 });
  const part = (geo, mat, x, y, z, parent = body) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  // Telaio
  part(new T.BoxGeometry(1.5, .26, 2.5), dm, 0, .38, 0);
  part(new T.BoxGeometry(1.25, .34, 1.7), cm, 0, .58, .15);
  let nose = part(new T.BoxGeometry(1.0, .26, .9), cm, 0, .5, -1.25); nose.rotation.x = .12;
  part(new T.BoxGeometry(1.7, .18, .28), black, 0, .36, -1.68);
  for (let s of [-1, 1]) { let pod = part(new T.BoxGeometry(.34, .3, 1.2), lm, s * .86, .46, .1); pod.rotation.z = s * -.08 }
  part(new T.BoxGeometry(.9, .1, .7), lm, 0, .78, -.65);
  // Alettone
  for (let s of [-1, 1]) part(new T.BoxGeometry(.08, .5, .12), black, s * .55, .85, 1.25);
  part(new T.BoxGeometry(1.55, .08, .48), cm, 0, 1.12, 1.3);
  for (let s of [-1, 1]) part(new T.BoxGeometry(.06, .3, .5), dm, s * .78, 1.05, 1.3);
  // Scarichi e fiamme del turbo
  let flames = [];
  for (let s of [-1, 1]) { let ex = part(new T.CylinderGeometry(.09, .11, .4, 10), chrome, s * .32, .62, 1.38); ex.rotation.x = Math.PI / 2; let f = new T.Mesh(v.geo.flame, v.mat.flame.clone()); f.rotation.x = -Math.PI / 2; f.position.set(s * .32, .62, 1.95); body.add(f); f.visible = false; flames.push(f) }
  // Ruote
  let wheelGeo = new T.CylinderGeometry(.36, .36, .34, 16), rimGeo = new T.CylinderGeometry(.2, .2, .36, 10), wheels = [], steerers = [];
  for (let [x, z, front] of [[-.86, -.95, 1], [.86, -.95, 1], [-.88, .95, 0], [.88, .95, 0]]) {
    let piv = new T.Group(); piv.position.set(x, .36, z); body.add(piv);
    let w = new T.Group(); piv.add(w);
    let tire = new T.Mesh(wheelGeo, black); tire.rotation.z = Math.PI / 2; tire.castShadow = true; w.add(tire);
    let rim = new T.Mesh(rimGeo, chrome); rim.rotation.z = Math.PI / 2; w.add(rim);
    if (!front) { tire.scale.set(1.12, 1.25, 1.12); rim.scale.set(1.1, 1.25, 1.1) }
    wheels.push(w); if (front) steerers.push(piv);
  }
  // Pilota
  let drv = new T.Group(); drv.position.set(0, .7, .35); body.add(drv);
  let torsoK = part(new T.CylinderGeometry(.3, .38, .62, 12), cm, 0, .32, 0, drv);
  let head = new T.Group(); head.position.set(0, .9, -.02); drv.add(head);
  part(new T.SphereGeometry(.32, 18, 14), skin, 0, 0, 0, head);
  let helm = part(new T.SphereGeometry(.38, 20, 14, 0, Math.PI * 2, 0, Math.PI * .58), cm, 0, .04, .02, head);
  let visor = part(new T.SphereGeometry(.385, 20, 8, Math.PI * .62, Math.PI * .76, Math.PI * .3, Math.PI * .22), glass, 0, .04, .02, head);
  part(new T.BoxGeometry(.5, .08, .5), lm, 0, .32, 0, head).visible = false;
  for (let s of [-1, 1]) { let arm = part(new T.CapsuleGeometry(.09, .42, 4, 8), cm, s * .3, .38, -.32, drv); arm.rotation.x = 1.1; arm.rotation.z = s * .25 }
  let wheel = part(new T.TorusGeometry(.22, .04, 8, 18), black, 0, .52, -.62, drv); wheel.rotation.x = -.9;
  // Scudo e ombra
  let shield = new T.Mesh(new T.SphereGeometry(1.9, 24, 16), new T.MeshBasicMaterial({ color: '#7de3ff', transparent: true, opacity: .28, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })); shield.position.y = .8; shield.visible = false; g.add(shield);
  let aura = new T.Mesh(new T.SphereGeometry(1.7, 20, 14), new T.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: .32, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })); aura.position.y = .8; aura.scale.set(1, .8, 1.3); aura.visible = false; g.add(aura);
  let bullet = new T.Group(); bullet.visible = false; g.add(bullet);
  { let bm = new T.MeshStandardMaterial({ color: '#15161c', roughness: .25, metalness: .6 }), wm = new T.MeshBasicMaterial({ color: '#ffffff' }), rm = new T.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false });
    let body2 = new T.Mesh(new T.CylinderGeometry(1.25, 1.25, 3.4, 20), bm); body2.rotation.x = Math.PI / 2; body2.position.set(0, 1.3, .3); body2.castShadow = true; bullet.add(body2);
    let nose2 = new T.Mesh(new T.SphereGeometry(1.25, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bm); nose2.rotation.x = -Math.PI / 2; nose2.position.set(0, 1.3, -1.4); bullet.add(nose2);
    for (let sg of [-1, 1]) { let e = new T.Mesh(new T.SphereGeometry(.3, 12, 8), wm); e.position.set(sg * .55, 1.75, -1.9); bullet.add(e); let pu = new T.Mesh(new T.SphereGeometry(.14, 8, 6), rm); pu.position.set(sg * .55, 1.75, -2.15); bullet.add(pu); let arm = new T.Mesh(new T.BoxGeometry(.18, .9, .6), wm); arm.position.set(sg * 1.3, 1.1, .2); arm.rotation.z = sg * .6; bullet.add(arm) }
    let fl = new T.Mesh(new T.ConeGeometry(1, 3, 14), v.mat.flame); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 1.3, 3.3); bullet.add(fl); bullet.userData.flame = fl }
  let ring = new T.Mesh(new T.RingGeometry(1.45, 1.7, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; g.add(ring);
  let stars = new T.Group(); stars.position.y = 2.6; g.add(stars);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.14, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .55, 0, Math.sin(i * 2.1) * .55); stars.add(st) }
  stars.visible = false;
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { r: .32, hide: [helm, visor], auraScale: 1.5, h: .6, torso: torsoK });
  v.scene.add(g);
  let p = v.r.players[id], ro = v.ctx.roster?.[p?.char] || {}, label = document.createElement('div');
  label.className = 'sk-label' + (id === v.ctx.uid ? ' me' : ''); label.style.setProperty('--ink', v.ctx.color(id));
  label.innerHTML = `<i>${ro.img ? `<img src="${esc(ro.img)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('${esc(ro.icon || '🏎️')}'))">` : esc(ro.icon || '🏎️')}</i><span>${esc(p?.name || 'Pilota')}</span><em></em>`;
  v.world.querySelector('#sk-labels').append(label);
  return { g, body, flames, wheels, steerers, shield, aura, bullet, ring, stars, label, tag: label.querySelector('em'), head, yaw: 0, s: 0, lane: 0, init: false, roll: 0, spinA: 0, wheelA: 0, driftYaw: 0 };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1, grav = 9) {
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 420; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color, grav }) }
}
function confetti(v, x, y, z, n) {
  let L = v.conf.list; for (let i = 0; i < n && L.length < 260; i++)L.push({ x: x + (Math.random() - .5) * 18, y: y + Math.random() * 3, z: z + (Math.random() - .5) * 4, vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 5, vz: (Math.random() - .5) * 4, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
}
function updateParticles(v, dt) {
  let { mesh, list } = v.pfx, dm = v.dm, col = v.col, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; if (p.y < .05) { p.y = .05; p.vy *= -.3 } }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.25 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let C = v.conf; n = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.6, p.vy - 6 * dt); p.x += (p.vx + Math.sin(p.life * 3) * .6) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 5; p.ry += dt * 3 }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(1); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
const SPIN_TOTAL = { banana: 22, rocket: 30, bomb: 30, bolt: 14, star: 22, shell: 22, bullet: 22, cloud: 30 };
function name(v, id) { return v.r.players[id]?.name || 'Pilota' }
function feed(v, text, ink) {
  let f = v.world.querySelector('#sk-feed'); if (!f) return;
  let d = document.createElement('div'); d.textContent = text; if (ink) d.style.setProperty('--ink', ink); f.prepend(d);
  while (f.children.length > 4) f.lastChild.remove();
  setTimeout(() => d.remove(), 4100);
}
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now();
  sampleInput(v); flush(v);
  let recap = m.stage === 'kartRecap';
  if (recap && !v.concluded) { v.concluded = true; showConclusion(v, m.revealRows || []) }
  let simNow = recap ? Math.min(m.revealAt || now, m.deadline) : Math.min(now, m.deadline);
  let s = v.sim = kartSim(r, simNow, ctx.uid, v.pending);
  hud(v, s, now);
  if (!v.ready) return;
  let T = v.T, TR = v.track, alpha = simNow < m.startsAt ? 0 : clamp((simNow - m.startsAt) / DT - s.tick, 0, 1), wt = performance.now() / 1000, laps = m.kartLaps || LAPS;
  // Scenario animato
  v.sky.material.uniforms.time.value = wt; if (v.sea) v.sea.material.uniforms.time.value = wt; if (v.grass) for (let g of v.grass) g.userData.time.value = wt;
  v.padTex.offset.y = -wt * 1.8;
  v.boxes.forEach((b, i) => { let on = (s.boxes[i] || 0) <= s.tick; if (on && !b.on) b.pop = 0; b.on = on; b.g.visible = on; if (on) { b.pop = Math.min(1, (b.pop ?? 1) + dt * 2.5); let k = b.pop < 1 ? 1 - Math.pow(1 - b.pop, 3) : 1; b.g.scale.setScalar(k); b.b.rotation.set(wt * .7 + b.ph, wt * 1.1 + b.ph, 0); b.g.position.y = 1.15 + Math.sin(wt * 2.4 + b.ph) * .15 } });
  for (let f of v.flags) { let p = f.geometry.attributes.position, base = f.userData.base; for (let i = 0; i < p.count; i++) { let x = base[i * 3]; p.setZ(i, Math.sin(wt * 6 + x * 2.2 + f.id) * .16 * x / 1.8) } p.needsUpdate = true }
  if ((v.fc = (v.fc || 0) + 1) % 2 === 0) { let { mesh, list } = v.crowd, d = v.dm, excite = recap || s.karts.some(k => k.finish) ? 2 : 1; list.forEach((p, i) => { d.position.set(p.x, p.y + Math.max(0, Math.sin(wt * 7 * excite + i * 1.7)) * .18 * excite, p.z); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix) }); mesh.instanceMatrix.needsUpdate = true }
  v.boats?.forEach((b, i) => { b.position.y = -2.4 + Math.sin(wt * 1.3 + i) * .25; b.rotation.z = Math.sin(wt * 1.1 + i) * .06 });
  if (v.anim) for (let fn of v.anim) fn(wt, dt);
  // Kart
  let me = s.karts.find(k => k.id === ctx.uid), ranks = order(s), focus = me && playing(v) ? me : ranks[0];
  if (s.plus) plusEvents(v, s, me, ranks, now);
  let W = v.world.clientWidth, Hh = v.world.clientHeight, cam = v.camera, vec = v.tmp || (v.tmp = new T.Vector3());
  for (let k of s.karts) {
    let kv = v.karts.get(k.id); if (!kv) { kv = makeKart(v, k.id); v.karts.set(k.id, kv) }
    let ts = lerp(k.ps, k.s, alpha), tl = lerp(k.pl, k.lane, alpha), mine = k.id === ctx.uid;
    if (!kv.init || mine || Math.abs(ts - kv.s) > 14) { kv.s = ts; kv.lane = tl; kv.h = k.h; kv.init = true }
    else { let q = 1 - Math.exp(-dt * 14); kv.s += (ts - kv.s) * q; kv.lane += (tl - kv.lane) * q; kv.h += (k.h - kv.h) * q }
    let w = kv.w = kartWorld(TR, kv.s, kv.lane), ch = Math.cos(kv.h), sh = Math.sin(kv.h), dx = ch * w.tx + sh * w.nx, dz = ch * w.tz + sh * w.nz;
    kv.yaw = Math.atan2(-dx, -dz); kv.fx = dx; kv.fz = dz; kv.tx = w.tx; kv.tz = w.tz;
    let y = 0, flip = 0, tot = SPIN_TOTAL[k.spinKind] || 22;
    if (k.air > 0) { let e = clamp((16 - k.air + alpha) / 16, 0, 1); y = Math.sin(e * Math.PI) * 2.4 }
    if (s.tick - k.hopT < 5) y += Math.sin((s.tick - k.hopT + alpha) / 5 * Math.PI) * .35;
    if (k.spin > 0 && (k.spinKind === 'rocket' || k.spinKind === 'bomb' || k.spinKind === 'cloud')) { let e = clamp((tot - k.spin + alpha) / tot, 0, 1); flip = e * Math.PI * 2; y += Math.sin(e * Math.PI) * 2.6 }
    if (k.spin > 0 && !flip) kv.spinA += dt * 15; else { kv.spinA = ((kv.spinA % 6.283) + 6.283) % 6.283; kv.spinA = kv.spinA > 3.14 ? Math.min(6.283, kv.spinA + dt * 8) : Math.max(0, kv.spinA - dt * 8); if (kv.spinA >= 6.283) kv.spinA = 0 }
    let steer = steerOf(k.mask);
    kv.driftYaw += ((k.drift ? -k.drift * .42 : 0) - kv.driftYaw) * (1 - Math.exp(-dt * 10));
    kv.roll += ((k.drift ? k.drift * .09 : steer * .05) - kv.roll) * (1 - Math.exp(-dt * 8));
    let sc = k.shrink > 0 ? .55 : 1; kv.sc = lerp(kv.sc ?? 1, sc, 1 - Math.exp(-dt * 8));
    kv.g.position.set(w.x, y, w.z); kv.g.rotation.y = kv.yaw; kv.g.scale.setScalar(kv.sc);
    kv.g.visible = mine || !v.camInit || cam.position.distanceToSquared(kv.g.position) > 30;
    kv.body.rotation.set(flip, kv.driftYaw + kv.spinA, kv.roll);
    kv.wheelA += k.v * dt / .36; for (let wh of kv.wheels) wh.rotation.x = -kv.wheelA; for (let st of kv.steerers) st.rotation.y = -steer * .45;
    let fl = k.boost > 0; kv.flames.forEach((f, i) => { f.visible = fl; if (fl) { f.scale.set(1, .8 + Math.random() * .7 + (k.boost > 20 ? .5 : 0), 1); f.material.color.set(k.mtLvl === 1 && s.tick - k.mtT < 20 ? '#5ab8ff' : '#ffb02a') } });
    kv.aura.visible = k.star > 0 && (k.star > 30 || Math.floor(wt * 8) % 2 === 0); if (kv.aura.visible) kv.aura.material.color.setHSL((wt * 1.5) % 1, 1, .6);
    kv.bullet.visible = k.bullet > 0; kv.body.visible = k.bullet <= 0; if (k.bullet > 0) kv.bullet.userData.flame.scale.set(1, .8 + Math.random() * .6, 1);
    kv.shield.visible = k.shield > 0 && (k.shield > 40 || Math.floor(wt * 8) % 2 === 0); kv.shield.rotation.y = wt * 2; kv.shield.scale.setScalar(1 + Math.sin(wt * 6) * .03);
    kv.stars.visible = k.spin > 0 && !flip; kv.stars.rotation.y = wt * 7;
    kv.ring.material.opacity = k.spin > 0 ? .3 : .8;
    // Scintille della derapata, polvere fuori pista e scia del turbo
    let near = Math.abs(kv.s - (focus ? focus.s : 0)) < 60, rx = w.x - dx * 1.1, rz = w.z - dz * 1.1, rate = dt * 60;
    if (near && k.star > 0 && Math.random() < rate * .7) burst(v, w.x, 1 + Math.random(), w.z, 1, '#' + new T.Color().setHSL(Math.random(), 1, .6).getHexString(), 2, 2, .4, 1.2, 2);
    if (near && k.drift && Math.random() < rate * .9) { let c = k.charge >= 2.3 ? '#ff8a1f' : k.charge >= 1.15 ? '#3fa4ff' : '#fff6c0'; for (let sg of [-1, 1]) burst(v, rx + sg * w.nx * .9, .2, rz + sg * w.nz * .9, k.charge >= 1.15 ? 2 : 1, c, 2.5, 2, .28, k.charge >= 2.3 ? 1.5 : 1) }
    if (near && k.off && k.v > 6 && Math.random() < rate * .5) burst(v, rx, .3, rz, 1, v.C.id === 'montagna' ? '#ffffff' : v.C.id === 'parco' ? '#6fae4a' : '#e0c48a', 1.5, 2, .5, 1.3, 4);
    if (near && fl && Math.random() < rate * .6) burst(v, rx, .65, rz, 1, '#ffd36b', 1, 1, .25, 1.2, 0);
    // Eventi
    let sn = v.seen.get(k.id), lapNow = k.s < 0 ? 0 : k.lap;
    if (k.out) {
      if (sn && !sn.out) { burst(v, w.x, 1.2, w.z, 60, '#ff8a3a', 9, 7, 1, 1.8); burst(v, w.x, 1.5, w.z, 40, '#3a3a3a', 5, 6, 1.4, 2.4, 2); if (Math.abs(kv.s - (focus ? focus.s : 0)) < 80) sfx(v, 'boom') }
      kv.g.visible = false; kv.label.style.display = 'none'; v.seen.set(k.id, { ...(sn || {}), out: k.out, finish: k.finish }); continue;
    }
    if (sn) {
      if (k.hitT !== sn.hitT) {
        if (near) burst(v, w.x, 1.2, w.z, k.hitKind === 'block' ? 12 : 18, k.hitKind === 'block' ? '#7de3ff' : '#ffe14a', 4, 3, .6);
        if (mine) { sfx(v, k.hitKind === 'block' ? 'block' : 'hit'); v.shake = k.hitKind === 'block' ? .15 : .5; showBanner(v, (HIT_TEXT[k.hitKind] || 'Ahia!') + (k.hitBy && k.hitBy !== k.id && k.hitKind !== 'block' ? ' · ' + name(v, k.hitBy) : ''), 1400, k.hitKind === 'block' ? 'blue' : 'bad') }
        if (k.hitBy && k.hitBy !== k.id && k.hitKind !== 'block' && k.hitKind !== 'bolt') feed(v, (KIND_ICON[k.hitKind] || '💥') + ' ' + name(v, k.hitBy) + ' ha colpito ' + name(v, k.id), ctx.color(k.hitBy));
        if (k.hitBy === ctx.uid && !mine && k.hitKind !== 'block') { showBanner(v, '🎯 Hai colpito ' + name(v, k.id) + '!', 1100, 'good') }
      }
      if (mine) {
        if (k.getT !== sn.getT) sfx(v, 'roll');
        if (k.item && !sn.item) sfx(v, 'got');
        if (k.useT !== sn.useT) sfx(v, { boost: 'boost', rocket: 'rocket', shield: 'shield', bolt: '', star: 'star', bullet: 'bullet' }[k.useKind] ?? 'throw');
        if (k.mtT !== sn.mtT) { sfx(v, 'mt'); showBanner(v, k.mtLvl === 2 ? '🔥 SUPER MINI-TURBO!' : '💨 Mini-turbo!', 700, 'blue') }
        if (k.padT !== sn.padT && k.useT !== s.tick) sfx(v, 'boost');
        if (k.wallT !== sn.wallT) { sfx(v, 'wall'); v.shake = Math.max(v.shake || 0, .2) }
        if (k.hopT !== sn.hopT) sfx(v, 'hop');
        if (k.useT !== sn.useT && k.useKind === 'bullet') showBanner(v, '☄️ VELOCITÀ DELLA LUCE!', 1500, 'good');
        if (k.useT !== sn.useT && k.useKind === 'cloud') showBanner(v, '⛈️ NUVOLA GIUSTIZIERA! Va a prendere il primo', 1600, 'blue');
        if (k.useT !== sn.useT && k.useKind === 'star') showBanner(v, '⭐ STELLA! Travolgi tutti', 1300, 'good');
        if (lapNow > sn.lap && !k.finish && lapNow < laps && !s.plus) { sfx(v, 'lap'); showBanner(v, lapNow === laps - 1 ? '🔔 ULTIMO GIRO!' : '🏁 GIRO ' + (lapNow + 1) + '/' + laps, 1600, 'good') }
      }
      if (k.finish && !sn.finish && !k.out) {
        let pos = s.karts.filter(q => q.finish && q.finish <= k.finish).length;
        feed(v, '🏁 ' + name(v, k.id) + ' arriva ' + ord(pos) + ' · ' + fmt(k.finish), ctx.color(k.id));
        if (mine) { sfx(v, 'finish'); confetti(v, w.x, 6, w.z, 160); showBanner(v, '🏁 TRAGUARDO! ' + ord(pos) + ' · ' + fmt(k.finish), 3500, 'good') } else if (near) confetti(v, w.x, 5, w.z, 40);
      }
    }
    v.seen.set(k.id, { hitT: k.hitT, getT: k.getT, item: k.item, useT: k.useT, mtT: k.mtT, padT: k.padT, wallT: k.wallT, hopT: k.hopT, lap: lapNow, finish: k.finish, out: k.out });
    // Etichetta
    vec.set(w.x, y + 2.75 * kv.sc, w.z).project(cam);
    let vis = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1 && cam.position.distanceToSquared(kv.g.position) < 75 * 75 && !(mine && playing(v));
    kv.label.style.display = vis ? 'flex' : 'none';
    if (vis) { kv.label.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; let rk = ranks.indexOf(k) + 1, tag = k.finish && !k.out ? '🏁' : s.plus && ranks.filter(q => !q.out).at(-1) === k && ranks.filter(q => !q.out).length > 1 ? '⚠️' : k.spin > 0 ? '💫' : k.shield > 0 ? '🛡️' : ord(rk); if (kv.tagT !== tag) { kv.tagT = tag; kv.tag.textContent = tag } }
  }
  // Banane, razzi e bombe
  let alive = new Set();
  for (let o of s.objs) {
    alive.add(o.id);
    let ob = v.objs.get(o.id);
    if (!ob) { ob = makeObj(v, o); v.objs.set(o.id, ob); if (o.t === 'rocket') ob.trail = 0 }
    let os = o.s + (o.t === 'rocket' || (o.t === 'bomb' && o.fuse > 0) ? o.v * DT / 1000 * alpha : o.t === 'shell' ? o.v * Math.cos(o.a) * DT / 1000 * alpha : 0), ol = o.lane + (o.t === 'shell' ? o.v * Math.sin(o.a) * DT / 1000 * alpha : 0), w = kartWorld(TR, os, clamp(ol, -WALL + .4, WALL - .4));
    ob.g.position.set(w.x, .28, w.z); ob.g.rotation.y = Math.atan2(-w.tx, -w.tz);
    if (o.t === 'banana') { ob.g.rotation.y += o.id; ob.g.position.y = .3 }
    if (o.t === 'shell') { ob.g.position.y = .65; ob.spin.rotation.y = wt * 18 }
    if (o.t === 'rocket') { ob.g.position.y = .95 + Math.sin(wt * 20 + o.id) * .05; ob.flame.scale.y = .8 + Math.random() * .6; if (Math.abs(os - (focus?.s ?? 0)) < 80 && Math.random() < dt * 40) burst(v, w.x - w.tx * .9, .95, w.z - w.tz * .9, 1, '#d0d0d0', .6, 1.2, .6, 2.2, -1) }
    if (o.t === 'cloud') {
      let tk = o.hover > 0 ? v.karts.get(o.target) : null;
      if (tk?.w) { let a = wt * 7; ob.g.position.set(tk.w.x + Math.cos(a) * 2, 3.5 + Math.sin(wt * 9) * .15, tk.w.z + Math.sin(a) * 2); ob.g.rotation.y = -a }
      else { let cw = kartWorld(TR, o.s + (o.hover > 0 ? 0 : o.v * DT / 1000 * alpha), clamp(o.lane, -WALL + .4, WALL - .4)); ob.g.position.set(cw.x, 4.2 + Math.sin(wt * 3 + o.id) * .35, cw.z); ob.g.rotation.y = Math.atan2(-cw.tx, -cw.tz) }
      let charge = o.hover > 0 ? 1 - o.hover / 26 : 0; ob.mat.emissiveIntensity = .1 + charge * 1.1 * (Math.floor(wt * 14) % 2 ? 1 : .4);
      ob.sparks.rotation.y = wt * 5; ob.sparks.visible = o.hover > 0 || Math.floor(wt * 8) % 3 === 0;
    }
    if (o.t === 'bomb') { let e = o.fuse > 0 ? clamp((BOMB_FUSE - o.fuse + alpha) / BOMB_FUSE, 0, 1) : 1; ob.g.position.y = .55 + Math.sin(e * Math.PI) * 5; if (ob.ring) { let lw = kartWorld(TR, o.s + o.v * o.fuse * DT / 1000, clamp(o.lane, -WALL + .4, WALL - .4)); ob.ring.position.set(lw.x, .14, lw.z); ob.ring.visible = o.fuse > 0; ob.ring.scale.setScalar(1 + Math.sin(wt * 10) * .04); ob.ring.userData.arrow.position.y = 6.5 + Math.sin(wt * 6) * .6 } ob.g.rotation.x = e * 6; ob.spark.visible = Math.floor(wt * 12) % 2 === 0 }
  }
  for (let [id, ob] of v.objs) if (!alive.has(id)) { v.scene.remove(ob.g); if (ob.ring) v.scene.remove(ob.ring); v.objs.delete(id) }
  aimBomb(v, me, TR, wt);
  // Esplosioni e fulmini
  for (let b of s.booms) {
    if (b.tick <= (v.boomSeen ?? -1)) continue;
    let w = kartWorld(TR, b.s, b.lane), fresh = s.tick - b.tick < 20;
    if (fresh) {
      if (b.kind === 'cloud') zap(v, w);
      let fx = new T.Mesh(v.geo.boom, v.mat.boom.clone()); fx.position.set(w.x, 1, w.z); v.scene.add(fx); v.booms.push({ o: fx, t: 0, max: b.big ? 7 : 3.5 });
      burst(v, w.x, 1, w.z, b.big ? 40 : 18, '#ffb02a', b.big ? 9 : 5, 6, .8, 1.6); burst(v, w.x, 1, w.z, b.big ? 20 : 8, '#3a3030', b.big ? 5 : 3, 4, 1.2, 2.4, 2);
      let d = focus ? Math.abs(b.s - focus.s) : 999; if (d < 90) { sfx(v, 'boom'); if (d < 25) v.shake = Math.max(v.shake || 0, b.big ? .6 : .3) }
    }
  }
  if (s.booms.length) v.boomSeen = Math.max(v.boomSeen ?? -1, s.booms.at(-1).tick);
  updateZaps(v, dt);
  for (let i = v.booms.length - 1; i >= 0; i--) { let b = v.booms[i]; b.t += dt; let e = b.t / .55; if (e >= 1) { v.scene.remove(b.o); b.o.material.dispose(); v.booms.splice(i, 1); continue } b.o.scale.setScalar(.5 + b.max * (1 - Math.pow(1 - e, 3))); b.o.material.opacity = .9 * (1 - e) }
  if (s.bolt && s.bolt.tick !== v.boltSeen) {
    if (v.boltSeen !== undefined && s.tick - s.bolt.tick < 20) {
      let fl = v.world.querySelector('#sk-flash'); fl.style.transition = 'none'; fl.style.opacity = '1'; void fl.offsetWidth; fl.style.transition = 'opacity .6s'; fl.style.opacity = '0';
      sfx(v, 'bolt'); feed(v, '⚡ ' + name(v, s.bolt.by) + ' ha usato il Fulmine!', ctx.color(s.bolt.by));
      if (s.bolt.by === ctx.uid) showBanner(v, '⚡ Fulmine! Tutti quelli davanti sono piccolissimi', 1500, 'good');
    }
    v.boltSeen = s.bolt.tick;
  } else if (v.boltSeen === undefined) v.boltSeen = s.bolt?.tick ?? null;
  updateParticles(v, dt);
  // Neve / braci
  if (v.flakes) { let p = v.flakes.geometry.attributes.position, a = p.array, fall = -4; for (let i = 0; i < a.length; i += 3) { a[i + 1] += fall * dt * (.6 + (i % 7) * .1); a[i] += Math.sin(wt + i) * dt * .6; if (a[i + 1] < -5) a[i + 1] += 60; if (a[i + 1] > 55) a[i + 1] -= 60 } p.needsUpdate = true; v.flakes.position.set(Math.round(cam.position.x / 4) * 4, 0, Math.round(cam.position.z / 4) * 4) }
  // Telecamera
  let pre = now < m.startsAt, tourEnd = m.startsAt - 3200, f = focus ? v.karts.get(focus.id) : null;
  if (f) {
    let spinning = focus.spin > 0, tdx = spinning ? f.tx : f.fx, tdz = spinning ? f.tz : f.fz, ta = Math.atan2(tdx, tdz);
    if (v.camA === undefined) v.camA = ta; v.camA += angDiff(ta, v.camA) * (1 - Math.exp(-dt * (spinning ? 2 : 5.5)));
    let fx = Math.sin(v.camA), fz = Math.cos(v.camA), sp = focus.v, tall = cam.aspect < .9, dist = 6.2 + sp * .05 + (tall ? 2.2 : 0), hgt = 2.9 + sp * .02 + (tall ? .9 : 0);
    let want = new T.Vector3(f.g.position.x - fx * dist, Math.max(0, f.g.position.y * .6) + hgt, f.g.position.z - fz * dist), look = new T.Vector3(f.g.position.x + fx * 5, f.g.position.y * .6 + 1.1, f.g.position.z + fz * 5);
    if (pre && now < tourEnd && m.tourAt) {
      let k = clamp((now - m.tourAt) / Math.max(1, tourEnd - m.tourAt), 0, 1), e = k * k * (3 - 2 * k), a = -1.2 + e * 2.6, R = v.center.r;
      want.set(v.center.x + Math.cos(a) * R * 1.05, R * (.75 - .35 * e) + 20, v.center.z + Math.sin(a) * R * 1.05); look.set(v.center.x + (f.g.position.x - v.center.x) * e * .6, 0, v.center.z + (f.g.position.z - v.center.z) * e * .6);
      v.camInit = false; v.camBlend = 0;
    }
    if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = !pre || now >= tourEnd }
    else { v.camBlend = Math.min(1, (v.camBlend ?? 1) + dt * .7); let q = 1 - Math.exp(-dt * (2 + 8 * v.camBlend * v.camBlend)); cam.position.lerp(want, q); v.look.lerp(look, Math.min(1, q * 1.4)) }
    if (cam.position.y < .6) cam.position.y = .6;
    if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .6; cam.position.y += (Math.random() - .5) * v.shake * .4 }
    cam.lookAt(v.look);
    let fov = (v.baseFov || 64) + (focus.boost > 0 ? 9 : 0) + clamp(focus.v - 20, 0, 12) * .25; cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 5)); cam.updateProjectionMatrix();
    let sd = v.sunDir; v.sun.position.set(f.g.position.x + sd.x * 90, sd.y * 90, f.g.position.z + sd.z * 90); v.sun.target.position.copy(f.g.position);
  }
  v.sky.position.copy(cam.position);
  // Motore
  let au = v.audio; if (au?.engine && au.ctx.state === 'running') { let e = au.engine, t = au.ctx.currentTime, on = !!me && playing(v) && !recap && !me.finish && now > m.startsAt - 3500, sp = me ? me.v : 0, vol = on ? sfxVolume() * .07 : 0; e.gain.gain.setTargetAtTime(vol, t, .1); e.o1.frequency.setTargetAtTime(48 + sp * 5.2 + (me?.boost > 0 ? 40 : 0), t, .06); e.o2.frequency.setTargetAtTime(24 + sp * 2.6, t, .06); e.lp.frequency.setTargetAtTime(380 + sp * 38, t, .1) }
  v.renderer.render(v.scene, cam);
}
// Fulmine della nuvola: saetta a zig-zag dal cielo al bersaglio, lampo a terra
function zap(v, w) {
  let T = v.T, g = new T.Group(), mat = new T.MeshBasicMaterial({ color: '#fff6a0', transparent: true, opacity: 1, toneMapped: false, depthWrite: false });
  let pts = [], x = 0, z = 0; for (let i = 0; i <= 8; i++) { pts.push(new T.Vector3(w.x + x, 18 - i * 2.2, w.z + z)); x = (Math.random() - .5) * 1.6; z = (Math.random() - .5) * 1.6 } pts[8].set(w.x, .3, w.z);
  for (let i = 0; i < 8; i++) { let a = pts[i], b = pts[i + 1], m = new T.Mesh(new T.BoxGeometry(.32, .32, a.distanceTo(b)), mat); m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); g.add(m) }
  let ring = new T.Mesh(new T.RingGeometry(.5, 4.5, 32), mat); ring.rotation.x = -Math.PI / 2; ring.position.set(w.x, .2, w.z); g.add(ring);
  v.scene.add(g); (v.zaps || (v.zaps = [])).push({ g, mat, t: 0 });
  burst(v, w.x, 1, w.z, 30, '#fff6a0', 8, 7, .5, 1.4); sfx(v, 'bolt');
}
function updateZaps(v, dt) {
  if (!v.zaps) return;
  for (let i = v.zaps.length - 1; i >= 0; i--) { let z = v.zaps[i]; z.t += dt; z.mat.opacity = z.t < .3 ? (Math.floor(z.t * 30) % 2 ? 1 : .45) : Math.max(0, 1 - (z.t - .3) * 4); if (z.t > .55) { v.scene.remove(z.g); z.g.traverse(o => o.geometry?.dispose()); z.mat.dispose(); v.zaps.splice(i, 1) } }
}
// Cerchio rosso dove atterra la bomba
function bombRing(v) {
  let T = v.T, g = new T.Group();
  let ring = new T.Mesh(new T.RingGeometry(BOMB_R - .7, BOMB_R, 48), new T.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: .85, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
  let fill = new T.Mesh(new T.CircleGeometry(BOMB_R - .7, 48), new T.MeshBasicMaterial({ color: '#ff6a3d', transparent: true, opacity: .18, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
  let dot = new T.Mesh(new T.RingGeometry(.6, 1.1, 24), ring.material);
  for (let m of [ring, fill, dot]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 3; g.add(m) }
  // Colonna di luce e freccia sopra il punto d'arrivo, visibili anche da lontano
  let beam = new T.Mesh(new T.CylinderGeometry(.35, .35, 9, 12, 1, true), new T.MeshBasicMaterial({ color: '#ff5a3d', transparent: true, opacity: .35, depthWrite: false, toneMapped: false, side: T.DoubleSide })); beam.position.y = 4.5; g.add(beam);
  let arrow = new T.Mesh(new T.ConeGeometry(1.1, 1.8, 4), new T.MeshBasicMaterial({ color: '#ff3b2f', toneMapped: false })); arrow.rotation.x = Math.PI; arrow.position.y = 6.5; g.add(arrow); g.userData.arrow = arrow;
  return g;
}
// Mira della bomba: traiettoria tratteggiata e cerchio d'arrivo mentre la tieni in mano
function aimBomb(v, me, TR, wt) {
  let T = v.T, show = !!(me && me.item === 'bomb' && me.roll <= 0 && !me.finish && me.spin <= 0 && playing(v));
  if (!v.aim) {
    if (!show) return;
    let g = new T.Group(), mat = new T.MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: .95, depthWrite: false, toneMapped: false }), geo = new T.BoxGeometry(.34, .34, 1);
    let dashes = []; for (let i = 0; i < 18; i++) { let d = new T.Mesh(geo, mat); d.renderOrder = 3; g.add(d); dashes.push(d) }
    let ring = bombRing(v); g.add(ring);
    v.aim = { g, dashes, ring, a: new T.Vector3(), b: new T.Vector3() }; v.scene.add(g);
  }
  let A = v.aim; A.g.visible = show; if (!show) return;
  let kv = v.karts.get(me.id), s0 = (kv?.s ?? me.s) + 3, lane = clamp(kv?.lane ?? me.lane, -WALL + .4, WALL - .4), dist = (Math.max(me.v, 10) + BOMB_ADD) * BOMB_FUSE * DT / 1000, n = A.dashes.length, flow = (wt * 1.6) % 1;
  const pt = (u, out) => { let w = kartWorld(TR, s0 + dist * u, lane); return out.set(w.x, .55 + Math.sin(u * Math.PI) * 5, w.z) };
  A.dashes.forEach((d, i) => { let u0 = (i + flow) / n, u1 = Math.min(1, u0 + .45 / n); if (u0 >= 1) { d.visible = false; return } d.visible = true; pt(u0, A.a); pt(u1, A.b); d.position.copy(A.a).add(A.b).multiplyScalar(.5); d.scale.z = A.a.distanceTo(A.b); d.lookAt(A.b) });
  let lw = kartWorld(TR, s0 + dist, lane); A.ring.position.set(lw.x, .14, lw.z); A.ring.scale.setScalar(1 + Math.sin(wt * 8) * .05); A.ring.userData.arrow.position.y = 6.5 + Math.sin(wt * 6) * .6; A.ring.userData.arrow.rotation.y = wt * 2;
}
function makeObj(v, o) {
  let T = v.T, G = v.geo, Mt = v.mat, g = new T.Group(), ob = { g };
  const p = (geo, mat, x, y, z) => { let m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m };
  if (o.t === 'banana') { let b = p(G.banana, Mt.banana, 0, 0, 0); b.rotation.x = -Math.PI / 2; b.scale.setScalar(1.35); p(G.stem, Mt.stem, .45, .05, 0).rotation.z = 1.2 }
  if (o.t === 'rocket') { let b = p(G.rocket, Mt.rocket, 0, 0, 0); b.rotation.x = Math.PI / 2; let n = p(G.nose, Mt.white, 0, 0, -.95); n.rotation.x = -Math.PI / 2; for (let i = 0; i < 3; i++) { let f = p(G.fin, Mt.white, Math.cos(i * 2.1) * .26, Math.sin(i * 2.1) * .26, .55); f.rotation.z = i * 2.1 } ob.flame = p(G.flame, Mt.flame, 0, 0, 1.15); ob.flame.rotation.x = -Math.PI / 2; g.scale.setScalar(1.25) }
  if (o.t === 'shell') { let sh = p(G.shell, Mt.shell, 0, 0, 0); sh.scale.set(1, .75, 1); let band = p(G.band, Mt.white, 0, 0, 0); band.rotation.x = Math.PI / 2; ob.spin = sh }
  if (o.t === 'cloud') {
    // Nuvola temporalesca con occhi arrabbiati e scintille che le girano attorno
    ob.mat = new T.MeshStandardMaterial({ color: '#4a4766', emissive: '#bcd2ff', emissiveIntensity: .1, roughness: .9, flatShading: true });
    [[0, 0, 0, 1.15], [1, -.1, .1, .85], [-1, -.1, .05, .9], [.5, .45, -.1, .8], [-.45, .5, .1, .75], [0, -.25, .6, .7], [0, -.1, -.6, .75]].forEach(([x, y, z, r]) => { let m = p(G.puff, ob.mat, x, y, z); m.scale.setScalar(r) });
    for (let sg of [-1, 1]) {
      let e = p(G.eye, Mt.white, sg * .38, .08, -1.02); e.scale.set(1, 1.2, .6); p(G.pupil, Mt.pupil, sg * .34, .02, -1.2);
      let br = p(G.brow, Mt.pupil, sg * .38, .38, -1.12); br.rotation.z = sg * .45;
    }
    ob.sparks = new T.Group(); g.add(ob.sparks);
    for (let i = 0; i < 4; i++) { let a = i / 4 * Math.PI * 2, m = new T.Mesh(G.spark, Mt.spark); m.position.set(Math.cos(a) * 1.7, -.4 + (i % 2) * .5, Math.sin(a) * 1.7); m.scale.setScalar(1.6); ob.sparks.add(m) }
    g.scale.setScalar(1.6);
  }
  if (o.t === 'bomb') { p(G.bomb, Mt.bomb, 0, 0, 0); p(G.fuse, Mt.stem, 0, .6, 0); ob.spark = p(G.spark, Mt.spark, 0, .78, 0); g.scale.setScalar(1.15); ob.ring = bombRing(v); v.scene.add(ob.ring) }
  v.scene.add(g); return ob;
}

function showBanner(v, text, ms, kind) {
  let b = v.world.querySelector('#sk-banner'); if (!b) return;
  b.textContent = text; b.className = 'sk-banner' + (kind ? ' ' + kind : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
// Plus: avvisi prima dell'eliminazione, chi esce, chi vince.
function plusEvents(v, s, me, ranks, now) {
  let m = v.r.mini, ctx = v.ctx, live = ranks.filter(k => !k.out), started = now >= m.startsAt;
  if (!v.plusSeen) v.plusSeen = new Set();
  if (started && !s.end && live.length > 1) {
    let left = plusNext(s) * DT - (now - m.startsAt), k5 = 'w' + plusNext(s), last = live.at(-1);
    if (left <= 5000 && left > 4000 && !v.plusSeen.has(k5)) {
      v.plusSeen.add(k5); sfx(v, 'count');
      if (me && !me.out && last === me) showBanner(v, '⚠️ SEI ULTIMO! Eliminazione tra 5 s · supera qualcuno!', 2600, 'bad');
      else showBanner(v, '⏱️ Eliminazione tra 5 s · ultimo ora: ' + name(v, last.id), 2200, 'blue');
    }
  }
  for (let k of s.karts) if (k.out && !v.plusSeen.has('o' + k.id)) {
    v.plusSeen.add('o' + k.id); let left = live.length;
    if (s.tick - k.out > 60) continue;
    feed(v, '💥 ' + name(v, k.id) + ' eliminato · restano ' + left, ctx.color(k.id));
    if (k.id === ctx.uid) { v.shake = .6; showBanner(v, '💥 SEI STATO ELIMINATO! Ora guardi la gara', 3200, 'bad') }
    else if (!s.end) showBanner(v, '💥 ' + name(v, k.id) + ' ELIMINATO! Restano ' + left, 2200, 'bad');
  }
  if (s.end && !v.plusSeen.has('end')) {
    v.plusSeen.add('end'); let w = live[0];
    if (w) { sfx(v, 'finish'); showBanner(v, w.id === ctx.uid ? '🏆 HAI VINTO! Sei l’ultimo rimasto' : '🏆 ' + name(v, w.id) + ' è l’ultimo rimasto!', 3500, 'good'); let kv = v.karts.get(w.id); if (kv?.w) confetti(v, kv.w.x, 6, kv.w.z, 160) }
  }
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + RECAP, medal = ['🥇', '🥈', '🥉'];
  v.world.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">GARA TERMINATA · ${esc(v.C.icon + ' ' + v.C.name)}</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Pilota')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${r.mini.kartPlus ? (x.arrived ? '🏆 ultimo rimasto' : '💥 fuori a ' + fmt(x.out).slice(0, 5)) : x.arrived ? fmt(x.time) : 'Giro ' + (x.lap || 1) + ' · ' + Math.round((x.progress || 0) * 100) + '%'}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.world.append(el); sfx(v, 'finish');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

function hud(v, s, now) {
  let r = v.r, ctx = v.ctx, m = r.mini, laps = m.kartLaps || LAPS, root = v.world.closest('.sk-wrap') || v.world, q = sel => root.querySelector(sel);
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let me = s.karts.find(k => k.id === ctx.uid), started = now >= m.startsAt, ranks = order(s), focus = me && playing(v) ? me : ranks[0];
  if (s.plus && me?.out) focus = ranks[0];
  set('#sk-clock', me?.finish && !me.out ? fmt(me.finish) : fmt(started ? Math.min(s.plus && s.end ? s.end * DT : KART_MS, now - m.startsAt) : 0));
  set('#sk-note', m.stage === 'kartRecap' ? 'GARA CONCLUSA' : s.plus && s.end ? 'ULTIMO RIMASTO!' : me?.out ? 'ELIMINATO · GUARDI' : me?.finish ? 'ARRIVATO!' : started ? 'IN GARA' : 'PARTENZA TRA ' + Math.max(0, Math.ceil((m.startsAt - now) / 1000)) + ' s');
  // Conto alla rovescia, semaforo e panoramica
  let left = (m.startsAt - now) / 1000, cnt = q('#sk-count');
  if (cnt) { let show = left > -.8 && left <= 3.2; cnt.style.display = show ? 'grid' : 'none'; let txt = left > 0 ? String(Math.ceil(left)) : 'VIA!', sp = cnt.querySelector('span'); if (sp.textContent !== txt) { sp.textContent = txt; sp.className = left > 0 ? '' : 'go'; if (show) sfx(v, left > 0 ? 'count' : 'go') } }
  if (v.lights) { let lit = left > 3 ? 0 : left > 0 ? clamp(Math.ceil((3 - left) / .6), 0, 5) : 6; v.lights.forEach((l, i) => l.material.color.set(lit === 6 ? '#3dff6a' : i < lit ? '#ff2a2a' : '#331111')) }
  let tour = q('#sk-tour'); if (tour) tour.style.display = left > 3.2 ? 'block' : 'none';
  if (focus) {
    set('#sk-pos', ranks.indexOf(focus) + 1); set('#sk-of', '/' + s.karts.length);
    if (s.plus) {
      let live = ranks.filter(k => !k.out), left = s.end ? 0 : started ? Math.max(0, plusNext(s) * DT - (now - m.startsAt)) : KART_PLUS_ELIM_MS, sec = Math.ceil(left / 1000);
      set('#sk-pos', live.indexOf(focus) + 1 || '–'); set('#sk-of', '/' + live.length);
      set('#sk-lap', s.end ? '🏆' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')); q('#sk-lapchip')?.classList.toggle('danger', started && !s.end && sec <= 5);
    } else {
    let lap = Math.min(laps, (focus.s < 0 ? 0 : focus.lap) + 1); set('#sk-lap', (focus.finish ? laps : lap) + '/' + laps); q('#sk-lapchip')?.classList.toggle('final', lap === laps && !focus.finish && started);
    }
  }
  if (me) {
    let box = q('#sk-item'), ico = q('#sk-item-ico'), nm = q('#sk-item-name'), cnum = q('#sk-item-count');
    if (me.roll > 0) { let i = Math.floor(now / 90) % ITEM_IDS.length; set('#sk-item-ico', KART_ITEMS[ITEM_IDS[i]].icon); set('#sk-item-name', '…'); box.classList.add('rolling'); box.classList.remove('ready'); cnum.hidden = true }
    else if (me.item) { let it = KART_ITEMS[me.item]; set('#sk-item-ico', it.icon); set('#sk-item-name', it.name.toUpperCase()); box.classList.remove('rolling'); box.classList.add('ready'); cnum.hidden = me.item !== 'triple' && me.item !== 'shells'; set('#sk-item-count', '×' + me.count) }
    else { set('#sk-item-ico', '　'); set('#sk-item-name', 'NESSUN OGGETTO'); box.classList.remove('rolling', 'ready'); cnum.hidden = true }
    let ib = q('#sk-b-item'); if (ib) ib.disabled = !racing(v) || !me.item || me.roll > 0;
    let warn = q('#sk-warn'), cl = !me.finish && s.objs.some(o => o.t === 'cloud' && o.target === me.id), inc = cl || (!me.finish && s.objs.some(o => o.t === 'rocket' && o.target === me.id));
    if (warn) { warn.style.display = inc ? 'block' : 'none'; let txt = cl ? '⛈️ LA NUVOLA GIUSTIZIERA TI INSEGUE!' : '🚀 RAZZO IN ARRIVO!'; if (warn.textContent !== txt) warn.textContent = txt }
  }
  if (now - v.hudAt > 150) {
    v.hudAt = now;
    let list = q('#sk-ranks');
    if (list) {
      let lastLive = ranks.filter(k => !k.out); lastLive = lastLive.length > 1 ? lastLive.at(-1) : null;
      let html = ranks.map((k, i) => `<div class="sk-rank ${k.id === ctx.uid ? 'me' : ''} ${k.out ? 'out' : ''} ${k === lastLive ? 'last' : ''}"><span>${i + 1}°</span><i class="sk-dot" style="--ink:${ctx.color(k.id)}"></i><b>${esc(r.players[k.id]?.name || 'Pilota')}${k.id === ctx.uid ? ' (tu)' : ''}</b><small>${s.plus ? (k.out ? '💥 fuori a ' + fmt(k.out * DT).slice(0, 5) : k === lastLive ? '⚠️ ultimo' : (k.item ? KART_ITEMS[k.item].icon + ' ' : '') + 'in gara') : k.finish ? '🏁 ' + fmt(k.finish) : (k.item ? KART_ITEMS[k.item].icon + ' ' : '') + 'Giro ' + Math.min(laps, (k.s < 0 ? 0 : k.lap) + 1) + '/' + laps}</small></div>`).join('');
      if (list._h !== html) { list._h = html; list.innerHTML = html }
    }
  }
  if (v.mapCtx && now - v.mapAt > 90) {
    v.mapAt = now; let g = v.mapCtx, TR = v.track; g.clearRect(0, 0, 240, 240);
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 15; g.stroke(v.mapPath); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 9; g.stroke(v.mapPath);
    let st = kartWorld(TR, 0, 0), [sx, sy] = v.mapF(st.x, st.z); g.fillStyle = '#111'; g.fillRect(sx - 6, sy - 6, 12, 12); g.fillStyle = '#fff'; g.fillRect(sx - 6, sy - 6, 6, 6); g.fillRect(sx, sy, 6, 6);
    for (let o of s.objs) { let w = kartWorld(TR, o.s, o.lane), [x, y] = v.mapF(w.x, w.z); g.font = '14px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.t === 'banana' ? '🍌' : o.t === 'rocket' ? '🚀' : o.t === 'shell' ? '🟢' : o.t === 'cloud' ? '⛈️' : '💣', x, y) }
    for (let k of [...s.karts].reverse()) { let w = kartWorld(TR, k.s, k.lane), [x, y] = v.mapF(w.x, w.z), mine = k.id === ctx.uid; g.beginPath(); g.arc(x, y, mine ? 9 : 6.5, 0, 7); g.fillStyle = ctx.color(k.id); g.fill(); g.lineWidth = mine ? 3.5 : 2; g.strokeStyle = mine ? '#fff' : '#10131f'; g.stroke() }
  }
}
