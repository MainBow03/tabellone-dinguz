// Star Party · Star Pogo Rush — corsa 3D sui pogo con tre circuiti, oggetti e gara condivisa.
// Ogni dispositivo riceve i comandi di tutti (tick + maschera) e simula la stessa identica gara:
// salti, colpi, oggetti e CPU sono uguali per tutti. Il circuito viene estratto a caso.
// Comandi semplici: il pogo avanza da solo, si sterza e si tiene premuto SALTA per caricare la molla.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=6';
export const POGO_MS = 150000;
export const POGO_DT = 50;
export const POGO_GRACE = 4000;
const DT = POGO_DT, TICKS = POGO_MS / DT, SDT = DT / 1000;
const LAPS = 2, RECAP = 6500, TOUR = 6500;
const ROAD = 6.4, EDGE = ROAD - .7;
// Velocità (m/s): normale, mentre carichi, con il turbo del super salto, nel fango, con la stella.
const VBASE = 17, VCHARGE = 11.5, VSUPER = 27, VMUD = 8.5, VSTAR = 25, LAT = 9.5;
// Salti: gravità, saltino (tocco), super salto (molla carica), mega molla (oggetto).
const G = 30, HOP = 8.5, SUPERV = 12.5, MEGAV = 17, CH_FULL = 16, HURDLE_H = .72, SUPER_BOOST = 36;
const BOX_LANES = [-4.6, -2.3, 0, 2.3, 4.6];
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
const dmod = (a, b) => a - Math.floor(a / b) * b;
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// ---------------------------------------------------------------------------------------------
// I tre circuiti: spline chiusa (metri) + ostacoli in frazioni del giro.
//   hurdles: barriere basse da saltare (o da evitare passando nel varco) {f, x0, x1}
//   mud: fango / catrame / neve alta che rallenta chi tocca terra {f0, f1, x0, x1}
//   pads: molle a terra che lanciano in un super salto {f, x}
//   boxes: file di cubi oggetto
// ---------------------------------------------------------------------------------------------
const R = ROAD;
const CIRCUITS = [
  {
    id: 'giardino', name: 'Giardino Molleggiato', icon: '🌷', sub: 'Siepi, pozzanghere e funghi a molla',
    pts: [[0, 0], [62, 0], [112, -8], [142, 20], [132, 62], [96, 80], [72, 112], [86, 152], [60, 186], [10, 192], [-30, 166], [-40, 122], [-76, 96], [-96, 54], [-72, 14], [-36, 2]],
    boxes: [.1, .43, .76],
    pads: [{ f: .2, x: 0 }, { f: .55, x: -3 }, { f: .86, x: 3 }],
    hurdles: [{ f: .15, x0: -R, x1: 1.2 }, { f: .26, x0: -1.2, x1: R }, { f: .33, x0: -R, x1: R }, { f: .5, x0: -R, x1: -.5 }, { f: .62, x0: .5, x1: R }, { f: .7, x0: -R, x1: R }, { f: .92, x0: -2.6, x1: 2.6 }],
    mud: [{ f0: .37, f1: .4, x0: -R, x1: .8 }, { f0: .65, f1: .675, x0: -1, x1: R }, { f0: .8, f1: .83, x0: -R, x1: R }]
  },
  {
    id: 'tetti', name: 'Tetti al Tramonto', icon: '🌇', sub: 'Salti tra comignoli, catrame e trampolini',
    pts: [[0, 0], [80, 0], [120, 10], [136, 46], [116, 76], [72, 82], [52, 112], [72, 142], [112, 152], [122, 188], [92, 212], [32, 206], [-10, 182], [-20, 132], [-52, 102], [-62, 52], [-40, 12]],
    boxes: [.13, .47, .8],
    pads: [{ f: .24, x: 3 }, { f: .58, x: -3 }, { f: .9, x: 0 }],
    hurdles: [{ f: .18, x0: -R, x1: R }, { f: .3, x0: -R, x1: 0 }, { f: .35, x0: 0, x1: R }, { f: .52, x0: -2, x1: R }, { f: .66, x0: -R, x1: R }, { f: .74, x0: -R, x1: 2 }, { f: .95, x0: -R, x1: -1.5 }, { f: .95, x0: 1.5, x1: R }],
    mud: [{ f0: .4, f1: .43, x0: -R, x1: R }, { f0: .62, f1: .645, x0: -R, x1: 0 }, { f0: .84, f1: .87, x0: -.5, x1: R }]
  },
  {
    id: 'ghiaccio', name: 'Ghiacciaio Aurora', icon: '❄️', sub: 'Notte polare, blocchi di ghiaccio e neve alta',
    pts: [[0, 0], [70, -5], [120, 15], [126, 56], [92, 72], [52, 62], [26, 86], [40, 122], [90, 132], [130, 162], [116, 202], [62, 218], [2, 202], [-34, 162], [-30, 116], [-66, 86], [-72, 40], [-42, 8]],
    boxes: [.12, .45, .77],
    pads: [{ f: .22, x: -3 }, { f: .52, x: 3 }, { f: .88, x: 0 }],
    hurdles: [{ f: .17, x0: -R, x1: R }, { f: .3, x0: -R, x1: -1 }, { f: .3, x0: 2.5, x1: R }, { f: .4, x0: -1, x1: R }, { f: .6, x0: -R, x1: R }, { f: .69, x0: -R, x1: 1 }, { f: .82, x0: -1.5, x1: R }, { f: .94, x0: -R, x1: R }],
    mud: [{ f0: .34, f1: .37, x0: -R, x1: R }, { f0: .63, f1: .66, x0: 0, x1: R }, { f0: .73, f1: .755, x0: -R, x1: -.5 }]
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
  let tx = new Float64Array(N), tz = new Float64Array(N), k = new Float64Array(N);
  for (let i = 0; i < N; i++) { let a = (i - 1 + N) % N, b = (i + 1) % N, dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.sqrt(dx * dx + dz * dz) || 1; tx[i] = dx / l; tz[i] = dz / l }
  for (let i = 0; i < N; i++) { let b = (i + 1) % N; k[i] = (tx[i] * tz[b] - tz[i] * tx[b]) / step }
  let L = total;
  return {
    def, N, L, step, px, pz, tx, tz, k,
    hurdles: def.hurdles.map((h, i) => ({ ...h, i, s: h.f * L })),
    mud: def.mud.map((m, i) => ({ ...m, i, s0: m.f0 * L, s1: m.f1 * L })),
    pads: def.pads.map((p, i) => ({ ...p, i, s: p.f * L })),
    boxes: def.boxes.map((f, i) => ({ f, i, s: f * L }))
  };
}
function track(idx) { if (!tracks.has(idx)) tracks.set(idx, buildTrack(CIRCUITS[idx])); return tracks.get(idx) }
function at(T, s) { let u = dmod(s, T.L) / T.step, i = Math.floor(u), f = u - i; if (i >= T.N) { i = 0; f = 0 } return [i, f] }
export function pogoWorld(T, s, lane = 0) {
  let [i, f] = at(T, s), j = (i + 1) % T.N;
  let x = T.px[i] + (T.px[j] - T.px[i]) * f, z = T.pz[i] + (T.pz[j] - T.pz[i]) * f;
  let ux = T.tx[i] + (T.tx[j] - T.tx[i]) * f, uz = T.tz[i] + (T.tz[j] - T.tz[i]) * f, l = Math.sqrt(ux * ux + uz * uz) || 1; ux /= l; uz /= l;
  return { x: x - uz * lane, z: z + ux * lane, tx: ux, tz: uz, nx: -uz, nz: ux };
}
function circuitIndex(m) { return Number.isInteger(m.pogoCircuit) && m.pogoCircuit >= 0 && m.pogoCircuit < 3 ? m.pogoCircuit : (m.seed >>> 0) % 3 }
// Distanza in avanti (lungo il giro) da s al punto a.
const ahead = (T, s, a) => dmod(a - s, T.L);
// Il tratto ps→s attraversa il punto a?
const crossed = (T, ps, s, a) => s > ps && ahead(T, ps, a) <= s - ps;
function inMud(T, s, x) { let p = dmod(s, T.L); for (let m of T.mud) if (p >= m.s0 && p <= m.s1 && x >= m.x0 - .3 && x <= m.x1 + .3) return m; return null }

// ---------------------------------------------------------------------------------------------
// Oggetti
// ---------------------------------------------------------------------------------------------
export const POGO_ITEMS = {
  turbo: { icon: '🚀', name: 'Turbo', tip: 'Scatto di velocità immediato' },
  banana: { icon: '🍌', name: 'Banana', tip: 'Lasciala dietro: chi la tocca inciampa' },
  rocket: { icon: '🎯', name: 'Razzo cercatore', tip: 'Insegue chi ti sta davanti e lo fa cadere' },
  shield: { icon: '🛡️', name: 'Scudo', tip: 'Ti protegge da un colpo per 8 secondi' },
  bolt: { icon: '⚡', name: 'Fulmine', tip: 'Fa inciampare e rallenta tutti quelli davanti' },
  star: { icon: '⭐', name: 'Stella', tip: 'Veloce e invincibile: sfondi ostacoli e avversari' },
  mega: { icon: '🌀', name: 'Mega molla', tip: 'Salto altissimo che vola sopra a tutto' }
};
const ITEM_IDS = ['turbo', 'banana', 'rocket', 'shield', 'bolt', 'star', 'mega'];
// Probabilità per posizione: primo, a metà, ultimo.
const W_FIRST = [14, 40, 6, 28, 0, 0, 12], W_MID = [22, 12, 22, 10, 6, 10, 18], W_LAST = [26, 4, 22, 6, 16, 14, 12];
function rollItem(u, rank, n) {
  let pr = n > 1 ? rank / (n - 1) : 0;
  let w = ITEM_IDS.map((_, i) => pr < .5 ? W_FIRST[i] + (W_MID[i] - W_FIRST[i]) * pr * 2 : W_MID[i] + (W_LAST[i] - W_MID[i]) * (pr - .5) * 2);
  let tot = 0; for (let x of w) tot += x; let x = u * tot;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return ITEM_IDS[i] }
  return 'turbo';
}

// ---------------------------------------------------------------------------------------------
// Comandi: bit 0-3 sterzo (0..14, 7 = dritto), bit 4 SALTA tenuto premuto, bit 5 oggetto.
// ---------------------------------------------------------------------------------------------
export const pogoValidMask = m => Number.isInteger(m) && m >= 0 && m <= 63 && (m & 15) <= 14;
export function pogoMaskFor(steer, jump, item) { return clampN(Math.round(steer * 7) + 7, 0, 14) | (jump ? 16 : 0) | (item ? 32 : 0) }
const steerOf = m => ((m & 15) - 7) / 7;

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let m = r.mini, base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash(m.pogoKey + '|' + id);
  let skill = clampN(.45 + .4 * unit(base) + .2 * (unit(seed) - .5), .3, .97);
  return { seed, skill, mul: .87 + .08 * skill, bias: (unit(seed ^ 0x2f1) - .5) * 5 };
}
function initial(r) {
  let m = r.mini, ids = m.pogoIds || r.order, n = ids.length, per = Math.min(n, 4);
  return {
    tick: 0, serial: 0, objs: [], booms: [], bolt: null, boxes: [],
    runners: ids.map((id, i) => {
      let a = profile(r, id), s0 = -3 - Math.floor(i / 4) * 4.5, x0 = ((i % 4) - (per - 1) / 2) * 2.7;
      return {
        id, i, s: s0, ps: s0, pz: 0, x: x0, px: x0, z: 0, vz: 0, v: 0, mask: 7, prev: 7, cpu: false,
        charge: 0, buf: 0, boost: 0, spin: 0, spinKind: '', shield: 0, shrink: 0, star: 0, item: '', roll: 0, rollItem: '', holdT: 0,
        finish: 0, hitT: -99, hitBy: '', hitKind: '', getT: -99, useT: -99, useKind: '', jumpT: -99, jumpKind: '', landT: -99, padT: -99, smashT: -99,
        supers: 0, combo: 0, best: 0, trips: 0, mode: 0, wait: 0,
        skill: a.skill, mul: a.mul, bias: a.bias, seed: a.seed
      };
    })
  };
}
function progress(k) { return k.finish ? 1e9 - k.finish : k.s }
function order(s) { return [...s.runners].sort((a, b) => progress(b) - progress(a) || a.i - b.i) }
function hitRunner(s, k, kind, by) {
  if (k.finish || k.star > 0) return false;
  if (k.shield > 0) { k.shield = 0; k.hitT = s.tick; k.hitKind = 'block'; k.hitBy = by; return false }
  let big = kind === 'rocket';
  k.spin = big ? 28 : kind === 'bolt' ? 14 : 20; k.spinKind = kind; k.v *= big ? .25 : .4; k.charge = 0; k.boost = 0; k.combo = 0; k.trips++;
  k.hitT = s.tick; k.hitKind = kind; k.hitBy = by;
  return true;
}
function launch(s, k, kind) {
  let t = s.tick;
  if (kind === 'super') { k.vz = SUPERV; k.boost = Math.max(k.boost, SUPER_BOOST); k.v = Math.max(k.v, VBASE + 4); k.supers++; k.combo++; if (k.combo > k.best) k.best = k.combo }
  else if (kind === 'pad') { k.vz = SUPERV + 1.5; k.boost = Math.max(k.boost, 30); k.padT = t }
  else if (kind === 'mega') { k.vz = MEGAV; k.boost = Math.max(k.boost, 50) }
  else if (kind === 'mid') { k.vz = HOP + 2.5 * k.charge / CH_FULL; k.boost = Math.max(k.boost, k.charge - 3) }
  else k.vz = HOP;
  if (k.z <= 0) k.z = .01;
  k.jumpT = t; k.jumpKind = kind; k.charge = 0; k.buf = 0;
}
function useItem(r, s, T, k) {
  let it = k.item; if (!it || k.roll > 0 || k.finish) return;
  k.useT = s.tick; k.useKind = it; k.item = '';
  const add = o => { o.id = ++s.serial; o.owner = k.id; o.born = s.tick; s.objs.push(o); if (s.objs.length > 40) s.objs.splice(0, s.objs.length - 40) };
  if (it === 'turbo') { k.boost = Math.max(k.boost, 44); k.v = Math.max(k.v, VSUPER) }
  if (it === 'banana') add({ t: 'banana', s: k.s - 2.4, x: clampN(k.x, -EDGE, EDGE), v: 0, life: 3000 });
  if (it === 'rocket') {
    let o = order(s), idx = o.indexOf(k), target = idx > 0 ? o[idx - 1] : null;
    if (target?.finish) target = null;
    add({ t: 'rocket', s: k.s + 2.2, x: k.x, v: Math.max(k.v + 20, 42), target: target ? target.id : '', life: 170 });
  }
  if (it === 'shield') k.shield = 160;
  if (it === 'bolt') {
    let mine = progress(k);
    for (let q of s.runners) { if (q === k || q.finish || progress(q) <= mine) continue; if (hitRunner(s, q, 'bolt', k.id)) q.shrink = 60 }
    s.bolt = { tick: s.tick, by: k.id };
  }
  if (it === 'star') { k.star = 140; k.v = Math.max(k.v, VSTAR) }
  if (it === 'mega') launch(s, k, 'mega');
}
function step(r, s, T, maps) {
  let t = ++s.tick, K = s.runners, goal = (r.mini.pogoLaps || LAPS) * T.L, n = K.length;
  let humans = K.filter(k => !k.cpu && !k.finish), hiH = humans.length ? Math.max(...humans.map(k => k.s)) : null, loH = humans.length ? Math.min(...humans.map(k => k.s)) : null;
  for (let k of K) {
    k.ps = k.s; k.px = k.x; k.pz = k.z; k.prev = k.mask;
    k.cpu = cpuAt(r, k.id, t);
    if (k.cpu || k.finish) k.mask = cpuMask(r, s, T, k);
    else { let m = maps.get(k.id)?.get(t); if (m !== undefined) k.mask = m }
    if (k.spin > 0) k.spin--; if (k.boost > 0) k.boost--; if (k.shield > 0) k.shield--; if (k.shrink > 0) k.shrink--; if (k.star > 0) k.star--; if (k.buf > 0) k.buf--;
    if (k.roll > 0 && --k.roll === 0) { k.item = k.rollItem; k.holdT = t }
    if ((k.mask & 32) && !(k.prev & 32) && k.spin <= 0) useItem(r, s, T, k);
  }
  for (let k of K) {
    let m = k.mask, hold = !!(m & 16), air = k.z > 0;
    // Sterzo (un po' meno in volo, niente mentre si rialza)
    k.x = clampN(k.x + steerOf(m) * LAT * SDT * (k.spin > 0 ? 0 : air ? .8 : 1), -EDGE, EDGE);
    // Molla: tieni premuto a terra per caricarla, lascia per saltare
    if (k.spin > 0) k.charge = 0;
    else if (!air) {
      if (hold) k.charge = k.charge < CH_FULL ? k.charge + 1 : CH_FULL;
      else if (k.charge > 0) launch(s, k, k.charge >= CH_FULL ? 'super' : k.charge <= 3 ? 'hop' : 'mid');
      else if (k.buf > 0) launch(s, k, 'hop');
    } else if (!hold && (k.prev & 16)) k.buf = 5;
    // Volo
    if (k.z > 0) {
      k.z += k.vz * SDT; k.vz -= G * SDT;
      if (k.z <= 0) { k.z = 0; k.vz = 0; k.landT = t }
    }
    let ground = k.z <= 0, mud = ground && k.star <= 0 ? inMud(T, k.s, k.x) : null;
    // Velocità
    let vt = VBASE;
    if (k.charge > 0 && ground) vt = VCHARGE;
    if (k.boost > 0) vt = VSUPER;
    if (mud) vt = Math.min(vt, VMUD);
    if (k.star > 0) vt = Math.max(vt, VSTAR);
    if (k.shrink > 0) vt *= .72;
    if (k.cpu && !k.finish) {
      vt *= k.mul;
      // Elastico leggero: le CPU troppo avanti rallentano un po', quelle molto indietro spingono.
      if (hiH !== null) { if (k.s > hiH + 60) vt *= .94; else if (k.s < loH - 80) vt *= 1.05 }
    }
    if (k.finish) vt = VBASE * .6;
    if (k.spin > 0) vt = 2.5;
    if (k.v < vt) k.v = Math.min(vt, k.v + (k.boost > 0 || k.star > 0 ? 40 : 15) * SDT);
    else k.v = Math.max(vt, k.v - (k.spin > 0 ? 70 : mud ? 45 : 20) * SDT);
    k.s += k.v * SDT;
    if (k.finish) continue;
    // Molle a terra
    if (ground && k.spin <= 0) for (let p of T.pads) if (crossed(T, k.ps - 1.2, k.s, p.s) && absN(k.x - p.x) < 1.9) { launch(s, k, 'pad'); break }
    // Barriere: si passano solo saltando abbastanza in alto o nel varco
    for (let h of T.hurdles) {
      if (!crossed(T, k.ps, k.s, h.s) || k.x < h.x0 - .45 || k.x > h.x1 + .45) continue;
      if (k.star > 0) { k.smashT = t; continue }
      if (k.z < HURDLE_H) hitRunner(s, k, 'hurdle', '');
    }
    // Cubi oggetto
    for (let b of T.boxes) {
      if (!crossed(T, k.ps, k.s, b.s)) continue;
      for (let j = 0; j < BOX_LANES.length; j++) {
        let id = b.i * BOX_LANES.length + j;
        if (absN(k.x - BOX_LANES[j]) > 1.35 || k.z > 3.4 || (s.boxes[id] || 0) > t) continue;
        s.boxes[id] = t + 60;
        if (!k.item && k.roll <= 0) { k.roll = 18; k.rollItem = rollItem(roll(k.seed, t, 11), order(s).indexOf(k), n); k.getT = t }
        break;
      }
    }
    if (k.s >= goal) { k.finish = t; k.boost = 0; k.charge = 0 }
  }
  // Banane e razzi
  let dead = new Set();
  for (let o of s.objs) {
    if (--o.life <= 0) { dead.add(o.id); continue }
    if (o.t === 'rocket') {
      let q = o.target ? K.find(k => k.id === o.target) : null;
      if (q && q.finish) q = null;
      o.s += o.v * SDT;
      if (q) { let dx = q.x - o.x; o.x += clampN(dx, -9 * SDT, 9 * SDT); if (q.s - o.s > 4) o.v = Math.max(o.v, q.v + 18) }
      for (let k of K) {
        if (k.id === o.owner && t - o.born < 30) continue;
        if (q && k !== q) continue;
        let d = k.s - o.s; if (d < -1.6 || d > 1.6 || absN(k.x - o.x) > 1.6) continue;
        hitRunner(s, k, 'rocket', o.owner); dead.add(o.id); s.booms.push({ tick: t, s: o.s, x: o.x }); break;
      }
      if (!q && o.target) o.target = '';
    } else if (o.t === 'banana') {
      for (let k of K) {
        if (k.finish || (k.id === o.owner && t - o.born < 20) || k.z > .8) continue;
        let d = k.s - o.s; if (d < -1.2 || d > 1.2 || absN(k.x - o.x) > 1.2) continue;
        hitRunner(s, k, 'banana', o.owner); dead.add(o.id); break;
      }
    }
  }
  if (dead.size) s.objs = s.objs.filter(o => !dead.has(o.id));
  if (s.booms.length > 8) s.booms.splice(0, s.booms.length - 8);
  // Chi ha la stella travolge chi tocca
  for (let k of K) {
    if (k.star <= 0 || k.finish) continue;
    for (let q of K) { if (q === k || q.finish || q.spin > 0) continue; let d = q.s - k.s; if (d > -1.5 && d < 1.5 && absN(q.x - k.x) < 1.4) hitRunner(s, q, 'star', k.id) }
  }
}
// Pilota automatico (CPU, chi è arrivato e il bot di prova).
function cpuMask(r, s, T, k) {
  if (k.spin > 0) { k.mode = 0; return 7 }
  let t = s.tick, v = k.v > 6 ? k.v : 6, pos = k.s, item = 0;
  // Corsia preferita con una leggera onda, poi cubi, molle, ostacoli
  let tgt = k.bias * .6 + 1.6 * dsin(t * .021 + (k.seed % 97));
  if (!k.item && k.roll <= 0 && !k.finish) for (let b of T.boxes) {
    let d = ahead(T, pos, b.s); if (d < 3 || d > 32) continue;
    let best = 99; for (let j = 0; j < BOX_LANES.length; j++) { if ((s.boxes[b.i * 5 + j] || 0) > t + d / v * 20) continue; let e = absN(BOX_LANES[j] - k.x); if (e < best) { best = e; tgt = BOX_LANES[j] } }
    break;
  }
  if (k.skill > .5) for (let p of T.pads) { let d = ahead(T, pos, p.s); if (d > 2 && d < 26) { tgt = p.x; break } }
  // Barriera in arrivo: se c'è un varco ci si sposta, altrimenti si salta
  let wall = null, dw = 99;
  for (let h of T.hurdles) { let d = ahead(T, pos, h.s); if (d > 0 && d < 30 && k.x > h.x0 - 1 && k.x < h.x1 + 1 && d < dw) { dw = d; wall = h } }
  if (wall && dw > 7 && roll(k.seed, wall.i, Math.floor(t / 400)) < .35 + .5 * k.skill) {
    let gapL = wall.x0 > -R + 2 ? (wall.x0 - R) / 2 - .6 : null, gapR = wall.x1 < R - 2 ? (wall.x1 + R) / 2 + .6 : null;
    if (gapL !== null && (gapR === null || absN(gapL - k.x) < absN(gapR - k.x))) tgt = gapL; else if (gapR !== null) tgt = gapR;
  }
  // Fango: si cerca il lato pulito
  for (let mz of T.mud) { let d = ahead(T, pos, mz.s0); if (d < 0 || d > 24) continue; if (tgt >= mz.x0 - .5 && tgt <= mz.x1 + .5) { let l = mz.x0 - 1.3, rr = mz.x1 + 1.3; if (l > -EDGE && (rr > EDGE || absN(l - k.x) < absN(rr - k.x))) tgt = l; else if (rr < EDGE) tgt = rr } break }
  // Banane da evitare
  for (let o of s.objs) { if (o.t !== 'banana') continue; let d = o.s - pos; if (d < 1 || d > 22) continue; if (absN(o.x - tgt) < 1.8 && roll(k.seed, o.id, 5) < .4 + .55 * k.skill) tgt = o.x + (o.x > tgt ? -2.4 : 2.4) }
  tgt = clampN(tgt, -EDGE + .3, EDGE - .3);
  let steer = clampN((tgt - k.x) * .7, -1, 1);
  // Salto: dopo il lancio si torna liberi; il saltino per le barriere, la molla carica sul dritto.
  let hold = false, ground = k.z <= 0, hop = dw < 99 && dw > v * .2 && dw < v * .34;
  if (ground && k.charge <= 0 && k.mode) k.mode = 0;
  if (!ground) hold = false;
  else if (k.charge > 0) {
    if (k.mode === 1) hold = false;
    else if (k.charge >= CH_FULL) { if (hop || k.wait <= 0) hold = false; else { k.wait--; hold = true } }
    else hold = !(hop && dw < v * .3);
  } else if (!k.finish) {
    if (hop && roll(k.seed, wall.i, Math.floor(pos / T.L) * 7 + 3) > .05 + .28 * (1 - k.skill)) { hold = true; k.mode = 1 }
    else if ((dw > 13 || dw < 2) && k.boost < 6 && roll(k.seed, t, 17) < .25 + .55 * k.skill) { hold = true; k.mode = 2; k.wait = Math.floor((1 - k.skill) * 9 * roll(k.seed, t, 19)) }
  }
  // Oggetti
  if (k.item && k.roll <= 0 && !k.finish && t - k.holdT > 12 + Math.floor(roll(k.seed, k.holdT, 9) * 40)) {
    let held = t - k.holdT, fwd = null, back = null;
    for (let q of s.runners) { if (q === k || q.finish) continue; let d = q.s - k.s; if (d > 0 && (!fwd || d < fwd.s - k.s)) fwd = q; if (d < 0 && (!back || d > back.s - k.s)) back = q }
    let dA = fwd ? fwd.s - k.s : 1e9, dB = back ? k.s - back.s : 1e9, it = k.item, incoming = s.objs.some(o => o.t === 'rocket' && o.target === k.id);
    if (it === 'turbo' && (dw > 20 || held > 100)) item = 1;
    if (it === 'banana' && (dB < 16 || held > 160)) item = 1;
    if (it === 'rocket' && (dA < 120 || held > 200)) item = 1;
    if (it === 'shield' && (incoming || held > 80)) item = 1;
    if (it === 'bolt') item = 1;
    if (it === 'star' && (dA < 25 || dB < 15 || held > 70)) item = 1;
    if (it === 'mega' && ((dw > 4 && dw < 14) || held > 120)) item = 1;
    if (item && (k.prev & 32)) item = 0;
  }
  return pogoMaskFor(steer, hold, item);
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function pogoSim(r, now, extraId = '', extra = []) {
  let m = r.mini, T = track(circuitIndex(m)), tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.pogoInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].map(([tick, mask]) => ({ tick, mask })) }
  let key = m.pogoKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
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
export function pogoClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza
// ---------------------------------------------------------------------------------------------
export function pogoStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'pogoRace'; m.parallelInputs = r.code !== 'LOCALE';
  m.pogoKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.pogoIds = r.order.slice();
  m.pogoCircuit = ((hash(m.pogoKey) ^ m.seed) >>> 0) % 3; m.pogoLaps = LAPS;
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 3500 : 6000); m.deadline = m.startsAt + POGO_MS;
  m.pogoInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function pogoInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'pogo' && m.stage === 'pogoRace' && !r.players[actor]?.cpu && a.key === m.pogoKey && now <= m.deadline + POGO_GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.max(1, Math.floor((now - m.startsAt) / DT) + 8)), map = new Map((m.pogoInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && pogoValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.pogoInputs[actor] = [...map].map(([tick, mask]) => ({ tick, mask })).sort((x, y) => x.tick - y.tick);
}
export function pogoRows(r, now) {
  let m = r.mini, T = track(circuitIndex(m)), laps = m.pogoLaps || LAPS, goal = laps * T.L, s = pogoSim(r, Math.min(now, m.deadline));
  return s.runners.map(k => ({ id: k.id, arrived: !!k.finish, time: k.finish ? k.finish * DT : null, progress: k.finish ? 1 : clampN(k.s / goal, 0, .999), lap: clampN(Math.floor(k.s / T.L) + 1, 1, laps), perfect: k.supers, best: k.best, trips: k.trips }))
    .sort((a, b) => Number(b.arrived) - Number(a.arrived) || (a.arrived && b.arrived ? a.time - b.time : b.progress - a.progress))
    .map((v, i) => ({ ...v, score: v.arrived ? POGO_MS - v.time + 1000 : Math.round(v.progress * 999), place: i + 1 }));
}
// La gara finisce quando arriva anche il penultimo (o allo scadere del tempo massimo).
export function pogoComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.stage !== 'pogoRace' || now < m.startsAt) return false;
  if (now >= m.deadline + POGO_GRACE) return true;
  let s = pogoSim(r, Math.min(now, m.deadline)), times = s.runners.filter(k => k.finish).map(k => k.finish * DT).sort((a, b) => a - b), n = s.runners.length;
  if (times.length >= n) return now >= m.startsAt + times.at(-1) + 1200;
  return times.length >= Math.max(1, n - 1) && now >= m.startsAt + times[n - 2] + 1800;
}
export function pogoFinish(r, now) {
  let m = r.mini;
  check(pogoComplete(r, now), 'Gara ancora in corso.');
  m.revealRows = pogoRows(r, now); m.stage = 'pogoRecap'; m.revealAt = now; r.nextAt = now + RECAP;
}
export function pogoRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'pogoRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}
export function pogoCircuitName(r) { let c = CIRCUITS[circuitIndex(r.mini)]; return c.icon + ' ' + c.name }

// Solo per i test automatici
export const __pogoTest = { CIRCUITS, track, initial, step, cpuMask, order, CH_FULL, LAPS };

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
const HIT_TEXT = { hurdle: '💥 Inciampato! Salta le barriere con un tocco', banana: '🍌 Scivolato sulla banana!', rocket: '🎯 Colpito dal razzo!', bolt: '⚡ Fulminato! Sei piccolissimo', star: '⭐ Travolto dalla stella!', block: '🛡️ Lo scudo ti ha protetto!' };
const KIND_ICON = { banana: '🍌', rocket: '🎯', bolt: '⚡', star: '⭐' };
const SUPER_FILL = .82; // la barra arriva all'82% mentre carichi e diventa piena (verde) quando il super salto è pronto
const css = `
.pr-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.pr-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:2px 0 10px}
.pr-head h1{font-size:clamp(2rem,4.2vw,3.5rem);margin:2px 0;line-height:1;font-weight:1000;font-style:italic;background:linear-gradient(180deg,#fff4fb,#ff9bd2 45%,#a35bff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(60,10,80,.55))}
.pr-head h1 em{background:linear-gradient(180deg,#f0fff4,#6dffb0 55%,#16b36b);-webkit-background-clip:text;background-clip:text}
.pr-head p{margin:4px 0 0;color:#e2dcff;font-size:.9rem}.pr-head p b{color:#ffe28a}
.pr-clock{padding:9px 16px;border-radius:16px;text-align:center;min-width:120px;background:linear-gradient(180deg,rgba(60,36,100,.9),rgba(22,14,48,.92));border:1px solid rgba(220,180,255,.45);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.pr-clock b{display:block;font-size:1.55rem;color:#fff1b8;font-variant-numeric:tabular-nums}.pr-clock small{font-size:.62rem;letter-spacing:.12em;opacity:.85}
.pr-layout{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:12px}
.pr-world{position:relative;height:clamp(440px,70vh,780px);overflow:hidden;border-radius:24px;border:2px solid rgba(220,180,255,.55);background:linear-gradient(#8fd0ff,#e6f6ff);box-shadow:0 14px 40px rgba(0,0,0,.45);isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.pr-world canvas.pr-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.pr-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.pr-label{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.pr-pic{width:34px;height:34px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:var(--ink,#fff);border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.4);font-size:1.1rem}
.pr-pic img{width:100%;height:100%;object-fit:cover}
.pr-name{padding:1px 8px;border-radius:999px;font-size:.66rem;font-weight:900;white-space:nowrap;background:rgba(14,12,36,.78);border:2px solid var(--ink,#fff);text-shadow:0 1px 2px #000}
.pr-name em{font-style:normal;color:#ffe28a;margin-left:4px}
.pr-gauge{position:absolute;left:0;top:0;z-index:3;width:62px;height:62px;border-radius:50%;pointer-events:none;display:none;place-items:center;background:conic-gradient(var(--c,#ffd447) calc(var(--p,0)*1turn),rgba(20,16,50,.55) 0);box-shadow:0 0 0 3px rgba(255,255,255,.85),0 4px 14px rgba(0,0,0,.4);will-change:transform}
.pr-gauge:after{content:'';position:absolute;inset:9px;border-radius:50%;background:rgba(20,16,50,.88)}
.pr-gauge b{position:relative;z-index:1;font-size:.62rem;font-weight:1000;letter-spacing:.02em;text-align:center;line-height:1}
.pr-gauge.full{--c:#3dff8a;animation:pr-glow .35s infinite alternate}
@keyframes pr-glow{to{box-shadow:0 0 0 4px #fff,0 0 26px #3dff8a}}
.pr-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none}
.pr-pos{display:flex;align-items:baseline;padding:2px 14px 4px;border-radius:16px;background:linear-gradient(180deg,rgba(40,20,70,.78),rgba(14,8,34,.78));border:1px solid rgba(255,255,255,.28)}
.pr-pos b{font-size:clamp(2.1rem,5vw,3.3rem);font-weight:1000;font-style:italic;line-height:1;background:linear-gradient(180deg,#fff,#ffd447 55%,#ff8a1f);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 rgba(0,0,0,.6))}
.pr-pos sup{font-size:1rem;font-weight:900;color:#ffd447}.pr-pos small{font-size:.9rem;font-weight:900;opacity:.75;margin-left:3px}
.pr-chip{display:grid;place-items:center;align-content:center;min-width:66px;padding:5px 11px;border-radius:14px;background:rgba(20,12,44,.72);border:1px solid rgba(255,255,255,.25)}
.pr-chip b{font-size:1.3rem;line-height:1;color:#fff3c0;font-variant-numeric:tabular-nums;font-weight:1000}.pr-chip small{font-size:.55rem;letter-spacing:.14em;opacity:.8;margin-top:3px}
.pr-chip.final b{color:#ff8f6b;animation:pr-blink .6s infinite alternate}
@keyframes pr-blink{to{filter:brightness(1.6)}}
.pr-item{position:absolute;z-index:4;top:10px;left:50%;transform:translateX(-50%);width:clamp(70px,10vw,96px);aspect-ratio:1;border-radius:20px;display:grid;place-items:center;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.22),rgba(40,20,80,.82) 70%);border:3px solid rgba(255,255,255,.75);box-shadow:0 0 0 3px rgba(80,40,140,.7),0 6px 18px rgba(0,0,0,.4);pointer-events:none}
.pr-item span{font-size:clamp(2.1rem,5.4vw,3.2rem);line-height:1;filter:drop-shadow(0 3px 2px rgba(0,0,0,.45))}
.pr-item small{position:absolute;bottom:-20px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:.66rem;font-weight:900;letter-spacing:.06em;padding:2px 8px;border-radius:8px;background:rgba(20,12,44,.85)}
.pr-item.rolling{animation:pr-roll .12s infinite alternate}
.pr-item.ready{border-color:#ffe48b;box-shadow:0 0 0 3px rgba(255,180,60,.75),0 0 24px rgba(255,214,110,.8)}
@keyframes pr-roll{to{transform:translateX(-50%) scale(1.06)}}
.pr-map{position:absolute;z-index:3;right:10px;top:10px;width:clamp(104px,16vw,180px);aspect-ratio:1;border-radius:18px;background:rgba(20,12,44,.5);border:1px solid rgba(255,255,255,.25);pointer-events:none}
.pr-banner{position:absolute;z-index:6;top:30%;left:50%;transform:translate(-50%,-50%);padding:10px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(255,250,230,.96),rgba(255,226,150,.96));color:#4a2a06;font-size:clamp(1rem,3vw,1.9rem);font-weight:1000;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:none;display:none;max-width:92%;animation:pr-pop .35s cubic-bezier(.2,1.5,.4,1)}
.pr-banner.bad{background:linear-gradient(180deg,#ffe0d6,#ff9b7a);color:#5a1406}
.pr-banner.good{background:linear-gradient(180deg,#e9ffe0,#8ff0a4);color:#0c3d1a}
.pr-banner.blue{background:linear-gradient(180deg,#e6f6ff,#8fd3ff);color:#0b2c50}
@keyframes pr-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.pr-feed{position:absolute;z-index:5;left:10px;top:84px;display:grid;gap:5px;pointer-events:none;max-width:46%}
.pr-feed div{padding:4px 10px;border-radius:10px;font-size:.72rem;font-weight:800;background:rgba(20,12,44,.74);border-left:4px solid var(--ink,#ffd447);animation:pr-feed 4s ease forwards;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes pr-feed{0%{opacity:0;transform:translateX(-12px)}8%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0}}
.pr-warn{position:absolute;z-index:6;left:50%;top:clamp(116px,21%,170px);transform:translateX(-50%);padding:6px 16px;border-radius:12px;background:rgba(220,30,40,.88);font-weight:1000;font-size:.9rem;pointer-events:none;display:none;white-space:nowrap;animation:pr-blink .3s infinite alternate}
.pr-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:radial-gradient(circle,rgba(255,255,220,.95),rgba(255,240,120,.6));opacity:0;transition:opacity .45s}
.pr-count{position:absolute;inset:0;z-index:5;display:none;place-items:center;pointer-events:none}
.pr-count span{font-size:clamp(4rem,14vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #3a1a5e;text-shadow:0 8px 0 #3a1a5e,0 0 40px rgba(255,160,220,.8);animation:pr-beat 1s infinite}
.pr-count span.go{color:#7dff8a}
@keyframes pr-beat{0%{transform:scale(1.35);opacity:.2}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
.pr-tour{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:8;padding:8px 16px;border-radius:14px;background:rgba(20,12,44,.8);font-weight:900;font-size:.95rem;pointer-events:none;display:none;white-space:nowrap;text-align:center}
.pr-tour small{display:block;font-weight:700;opacity:.8;font-size:.72rem}
.pr-meter{position:absolute;z-index:6;left:50%;bottom:16px;transform:translateX(-50%);width:clamp(230px,42%,520px);pointer-events:none;text-align:center}
.pr-meter-bar{position:relative;height:30px;border-radius:16px;overflow:hidden;background:linear-gradient(90deg,rgba(120,150,230,.55) 0 18%,rgba(255,205,80,.35) 18% ${SUPER_FILL * 100}%,rgba(60,255,140,.35) ${SUPER_FILL * 100}%);border:3px solid #fff;box-shadow:0 4px 16px rgba(0,0,0,.45)}
.pr-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#7aa8ff,#ffd447 60%,#ff9f2a);box-shadow:inset 0 -6px 0 rgba(0,0,0,.15)}
.pr-meter.full .pr-fill{background:linear-gradient(90deg,#3dff8a,#b6ffcf);animation:pr-full .25s infinite alternate}
@keyframes pr-full{to{filter:brightness(1.35)}}
.pr-z{position:absolute;top:0;bottom:0;display:grid;place-items:center;font-size:.62rem;font-weight:1000;letter-spacing:.06em;color:#1a1030;text-shadow:0 1px 0 rgba(255,255,255,.6)}
.pr-z{white-space:nowrap;overflow:hidden}.pr-z em{font-style:normal}.pr-z.z1{left:0;width:18%}.pr-z.z2{left:18%;width:${(SUPER_FILL - .18) * 100}%}.pr-z.z3{left:${SUPER_FILL * 100}%;right:0}
.pr-z:not(:last-child){border-right:2px dashed rgba(255,255,255,.75)}
.pr-meter b{display:inline-block;margin-top:5px;padding:3px 12px;border-radius:10px;background:rgba(20,12,44,.82);font-size:.8rem;font-weight:1000;letter-spacing:.04em}
.pr-meter.full b{background:#1fbf63;color:#fff;animation:pr-full .25s infinite alternate}
.pr-tip{position:absolute;z-index:7;left:50%;top:44%;transform:translate(-50%,-50%);width:min(440px,88%);padding:12px 16px;border-radius:18px;background:rgba(20,12,44,.88);border:2px solid #ffd447;font-size:.9rem;font-weight:800;text-align:center;pointer-events:none;display:none;line-height:1.35}
.pr-tip b{color:#7dff8a}.pr-tip i{font-style:normal;color:#ffd447}
.pr-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.16) 0 30%,rgba(30,20,60,.55) 70%);border:2px solid rgba(255,255,255,.45);box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none}
.pr-pad:before,.pr-pad:after{content:'◀';position:absolute;top:50%;left:9px;transform:translateY(-50%);font-size:.9rem;opacity:.6}
.pr-pad:after{content:'▶';left:auto;right:9px}
.pr-stick{position:absolute;left:50%;top:50%;width:58px;height:58px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#e4c9ff 45%,#8a5ad6);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:none}
.pr-btns{position:absolute;z-index:7;right:14px;bottom:14px;display:flex;gap:12px;align-items:flex-end}
.pr-btns button{position:relative;border-radius:50%!important;padding:0;display:grid;place-items:center;font-weight:1000;line-height:1.05;touch-action:none;color:#fff;cursor:pointer;text-shadow:0 2px 2px rgba(0,0,0,.45);-webkit-tap-highlight-color:transparent}
.pr-btns button small{display:block;font-size:.55rem;opacity:.85;letter-spacing:.08em}
button.pr-b-item{width:76px;height:76px;font-size:.72rem;background:radial-gradient(circle at 35% 30%,#ffe9a0,#ffb21e 60%,#d26b00);border:3px solid #fff4d0;box-shadow:0 5px 0 #8a4300,0 10px 22px rgba(0,0,0,.45)}
button.pr-b-item span{font-size:1.7rem;line-height:1}
button.pr-b-item:disabled{filter:grayscale(.85) brightness(.7)}
button.pr-b-jump{width:120px;height:120px;font-size:1rem;border:0;background:conic-gradient(var(--c,#ffd447) calc(var(--p,0)*1turn),rgba(255,255,255,.35) 0);box-shadow:0 6px 0 #3a1a6e,0 10px 24px rgba(0,0,0,.45)}
button.pr-b-jump:before{content:'';position:absolute;inset:9px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e6c8ff,#9a5bff 60%,#5a24b8);border:2px solid #f2e6ff}
button.pr-b-jump b{position:relative;z-index:1}
button.pr-b-jump.full{--c:#3dff8a;animation:pr-glow .3s infinite alternate}
button.pr-b-jump.full:before{background:radial-gradient(circle at 35% 30%,#d6ffe4,#2fd16f 60%,#11834a)}
.pr-btns button:active,.pr-btns button.held{transform:translateY(3px) scale(.97)}
.pr-help{position:absolute;z-index:4;left:50%;bottom:72px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:rgba(20,12,44,.6);font-size:.7rem;white-space:nowrap;pointer-events:none}
.pr-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:rgba(10,14,22,.85)}
.pr-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,rgba(52,30,94,.95),rgba(18,12,40,.95));border:1px solid rgba(220,180,255,.3)}
.pr-side h2{margin:0 0 4px;color:#fff1b8;font-size:1.2rem}.pr-side>p{font-size:.74rem;opacity:.8;margin:0 0 10px}
.pr-rank{display:flex;align-items:center;gap:7px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:.8rem}
.pr-rank>span{width:24px;font-weight:1000;color:#ffe28a;font-style:italic}
.pr-rank b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pr-rank small{opacity:.85;white-space:nowrap}
.pr-rank.me b{color:#ffe7a1}
.pr-dot{width:11px;height:11px;border-radius:50%;background:var(--ink,#fff);box-shadow:0 0 0 2px rgba(255,255,255,.3);flex:none}
.pr-legend{margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:5px;font-size:.68rem}
.pr-legend div{display:flex;gap:5px;align-items:center;padding:4px 6px;border-radius:8px;background:rgba(255,255,255,.06)}.pr-legend span{font-size:1rem}
.pr-how{margin-top:12px;font-size:.74rem;display:grid;gap:6px}.pr-how div{padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.07)}.pr-how b{color:#ffe28a}
.pr-how kbd{display:inline-block;min-width:20px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);font:inherit;font-weight:800;text-align:center}
@media(max-width:900px){.pr-layout{grid-template-columns:1fr}.pr-world{height:64vh;height:64dvh;min-height:360px}.pr-side{order:2}#pr-ranks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}}
@media(max-width:560px),(max-height:520px){.pr-head{align-items:center}.pr-head p{display:none}.pr-head h1{font-size:1.6rem}.pr-clock{padding:5px 10px;min-width:96px}.pr-clock b{font-size:1.1rem}.pr-pad{width:118px;height:118px;left:10px;bottom:10px}.pr-stick{width:50px;height:50px}button.pr-b-jump{width:104px;height:104px}button.pr-b-item{width:64px;height:64px}.pr-btns{right:10px;bottom:10px;gap:8px}.pr-chip{min-width:50px;padding:4px 8px}.pr-chip b{font-size:1.05rem}.pr-pos b{font-size:2rem}.pr-help{display:none}.pr-item{width:64px}.pr-item span{font-size:2rem}.pr-map{width:92px}.pr-feed{top:70px}}
@media(max-width:560px) and (orientation:portrait){.pr-banner{font-size:1.05rem;top:26%}.pr-z{font-size:.56rem}.pr-top{flex-direction:column;gap:5px}.pr-feed{top:auto;bottom:205px;max-width:70%}.pr-warn{top:96px}.pr-meter{bottom:138px;width:86%}}
@media(max-height:520px) and (orientation:landscape){.pr-head{display:none}.pr-layout{grid-template-columns:minmax(0,1fr) 160px}.pr-world{height:calc(100vh - 16px);height:calc(100dvh - 16px);min-height:240px;border-radius:16px}.pr-side{order:0;padding:8px;max-height:calc(100dvh - 16px);overflow:auto}.pr-side>p,.pr-legend,.pr-how{display:none}#pr-ranks{display:block}.pr-rank{padding:3px 0;font-size:.7rem}.pr-meter{width:clamp(200px,40%,380px);bottom:10px}.pr-meter-bar{height:24px}.pr-meter b{font-size:.6rem;white-space:nowrap;padding:2px 8px}.pr-z{font-size:.52rem}.pr-z em{display:none}.pr-banner{font-size:1rem;top:24%;padding:7px 16px}.pr-tip{font-size:.78rem;top:40%;padding:9px 12px}}
@media(pointer:coarse){.pr-help{display:none}.pr-btns button small{display:none}}
@media(pointer:fine){.pr-pad{opacity:.5}.pr-btns{opacity:.8}}
.pr-spect .pr-pad,.pr-spect .pr-btns,.pr-spect .pr-item,.pr-spect .pr-meter,.pr-spect .pr-help{display:none}
`;

export function pogoDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { for (let k of ['map', 'emissiveMap']) x[k]?.dispose?.(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
  try { v.audio?.ctx.close() } catch { }
}

function racerIds(r) { return r.mini.pogoIds || r.order }
function playing(v) { let r = v.r, m = r.mini; return racerIds(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !(Number.isInteger(m.cpuSwitch?.[v.ctx.uid])) }

export function pogoView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.pogoKey || !view.world.isConnected) {
    pogoDispose();
    if (!document.getElementById('pr-style')) { let st = document.createElement('style'); st.id = 'pr-style'; st.textContent = css; document.head.append(st) }
    let C = CIRCUITS[circuitIndex(m)], legend = ITEM_IDS.map(id => `<div><span>${POGO_ITEMS[id].icon}</span>${POGO_ITEMS[id].name}</div>`).join('');
    ctx.app.innerHTML = `<section class="pr-wrap"><header class="pr-head"><div><small class="eyebrow">STAR PARTY · CORSA SUI POGO 3D</small><h1>Star Pogo <em>Rush</em></h1><p>Circuito: <b>${C.icon} ${esc(C.name)}</b> · ${esc(C.sub)} · ${LAPS} giri</p></div><div class="pr-clock"><small>TEMPO DI GARA</small><b id="pr-clock">00:00.00</b><small id="pr-note">PREPARATI</small></div></header>
<div class="pr-layout"><div class="pr-world" id="pr-world">
<div class="pr-labels" id="pr-labels"></div>
<div class="pr-gauge" id="pr-gauge"><b id="pr-gauge-t"></b></div>
<div class="pr-top"><div class="pr-pos"><b id="pr-pos">1</b><sup>°</sup><small id="pr-of">/8</small></div><div class="pr-chip" id="pr-lapchip"><b id="pr-lap">1/${LAPS}</b><small>GIRO</small></div></div>
<div class="pr-item" id="pr-item"><span id="pr-item-ico">　</span><small id="pr-item-name">NESSUN OGGETTO</small></div>
<canvas class="pr-map" id="pr-map" width="240" height="240"></canvas>
<div class="pr-feed" id="pr-feed"></div>
<div class="pr-warn" id="pr-warn">🎯 RAZZO IN ARRIVO!</div>
<div class="pr-flash" id="pr-flash"></div>
<div class="pr-banner" id="pr-banner"></div>
<div class="pr-count" id="pr-count"><span>3</span></div>
<div class="pr-tour" id="pr-tour">🎥 ${C.icon} ${esc(C.name)}<small>${esc(C.sub)} · ${LAPS} giri</small></div>
<div class="pr-tip" id="pr-tip">Il pogo avanza da solo: tu sterzi e salti.<br><i>TOCCA SALTA</i> = saltino per superare le barriere.<br><i>TIENI PREMUTO SALTA</i>: la barra si riempie, quando diventa <b>VERDE</b> lascia = <b>⭐ SUPER SALTO</b> e turbo!</div>
<div class="pr-meter" id="pr-meter"><div class="pr-meter-bar"><i class="pr-fill" id="pr-fill"></i><span class="pr-z z1">SALTINO</span><span class="pr-z z2">SALTO</span><span class="pr-z z3"><span>⭐<em> SUPER</em></span></span></div><b id="pr-meter-t">TIENI PREMUTO SALTA PER CARICARE</b></div>
<div class="pr-pad" id="pr-pad" role="application" aria-label="Sterzo"><div class="pr-stick" id="pr-stick"></div></div>
<div class="pr-btns"><button class="pr-b-item" id="pr-b-item" aria-label="Usa oggetto"><b><span id="pr-b-item-ico">❓</span><small>E</small></b></button><button class="pr-b-jump" id="pr-b-jump" aria-label="Salta"><b id="pr-b-jump-t">SALTA<small>SPAZIO</small></b></button></div>
<p class="pr-help">A/D o ←/→ sterzo · SPAZIO: tocca = saltino, tieni e lascia sul verde = SUPER SALTO · E oggetto</p>
<div class="pr-fallback" id="pr-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div><aside class="pr-side"><h2>Classifica live</h2><p>${C.icon} ${esc(C.name)} · ${LAPS} giri. Passa sui cubi ❓ per prendere un oggetto.</p><div id="pr-ranks"></div>
<div class="pr-how"><div><b>Sterza</b> con <kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> o con il pad: il pogo va avanti da solo.</div><div><b>Saltino</b>: tocca <kbd>SPAZIO</kbd> per scavalcare le barriere basse.</div><div><b>Super salto</b>: tieni premuto <kbd>SPAZIO</kbd> finché la barra è <b>verde</b>, poi lascia. Mentre carichi rallenti un po'.</div><div>🍄 Le <b>molle a terra</b> ti lanciano gratis · il <b>fango</b> rallenta solo se lo tocchi.</div></div>
<div class="pr-legend">${legend}</div></aside></div></section>`;
    let world = ctx.app.querySelector('#pr-world');
    let v = view = { bot: /pogobot/.test(location.hash), key: m.pogoKey, r, ctx, world, C, track: track(circuitIndex(m)), keys: new Set(), listeners: [], raf: 0, lastFrame: 0, pending: [], lastTick: 0, lastMask: 7, sending: false, lastSend: 0, itemUntil: 0, jumpHeld: false, jumpUntil: 0, padX: 0, kSteer: 0, runners: new Map(), seen: new Map(), objs: new Map(), boomSeen: -1, camInit: false, hudAt: 0, mapAt: 0, tipUntil: 0 };
    let mine = (m.pogoInputs?.[ctx.uid] || []).at(-1); if (mine) { v.lastTick = mine.tick; v.lastMask = mine.mask }
    if (!playing(v)) world.classList.add('pr-spect');
    // Telefono in orizzontale: porta subito la pista a tutto schermo (sotto la barra del sito)
    if (typeof matchMedia === 'function' && matchMedia('(max-height:520px) and (orientation:landscape)').matches) requestAnimationFrame(() => world.scrollIntoView({ block: 'start' }));
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: world.querySelector('#pr-pad'), stick: world.querySelector('#pr-stick'), on, axis: 'x', set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    let jb = world.querySelector('#pr-b-jump');
    on(jb, 'pointerdown', e => { e.preventDefault(); jb.setPointerCapture?.(e.pointerId); jb.classList.add('held'); pressJump(v); unlockAudio(v) }, { passive: false });
    const up = () => { jb.classList.remove('held'); v.jumpHeld = false };
    on(jb, 'pointerup', up); on(jb, 'pointercancel', up); on(jb, 'lostpointercapture', up);
    on(world.querySelector('#pr-b-item'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressItem(v) }, { passive: false });
    on(world, 'contextmenu', e => e.preventDefault());
    const JUMP_KEYS = ['Space', 'KeyW', 'ArrowUp', 'KeyJ'];
    on(window, 'keydown', e => {
      if (!view || view !== v) return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if (JUMP_KEYS.includes(e.code) && !e.repeat) pressJump(v);
      if (['KeyE', 'KeyX', 'KeyK', 'ControlLeft', 'ControlRight', 'Enter', 'ShiftLeft', 'ShiftRight'].includes(e.code) && !e.repeat) pressItem(v);
    });
    on(window, 'keyup', e => { v.keys.delete(e.code); if (JUMP_KEYS.includes(e.code) && !JUMP_KEYS.some(k => v.keys.has(k))) v.jumpHeld = false });
    on(window, 'blur', () => { v.keys.clear(); v.jumpHeld = false });
    ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Star Pogo Rush 3D non disponibile', e); world.querySelector('#pr-fallback').style.display = 'grid' });
    let loop = ts => {
      if (view !== v || !world.isConnected) { if (view === v) pogoDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
    let iv = setInterval(() => { if (view !== v) { clearInterval(iv); return } try { if (v.bot) v.sim = pogoSim(v.r, Math.min(v.ctx.now(), v.r.mini.deadline), v.ctx.uid, v.pending); sampleInput(v); flush(v) } catch { } }, 25);
    v.listeners.push([{ removeEventListener: () => clearInterval(iv) }, 'x', null]);
  } else { view.r = r; view.ctx = ctx }
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function racing(v) { let r = v.r, m = r.mini, now = v.ctx.now(); return m.stage === 'pogoRace' && now >= m.startsAt && now < m.deadline && playing(v) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
// Anche un tocco brevissimo vale almeno un tick: così il saltino parte sempre.
function pressJump(v) { v.jumpHeld = true; if (racing(v)) v.jumpUntil = curTick(v) + 1 }
function pressItem(v) {
  if (!racing(v)) return;
  let me = v.sim?.runners.find(k => k.id === v.ctx.uid);
  if (me && !me.item) { if (me.roll <= 0) showBanner(v, '❓ Prendi un cubo oggetto!', 800, 'blue'); return }
  if (me && me.roll > 0) return;
  v.itemUntil = curTick(v) + 3;
}
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  let t = performance.now(), dts = Math.min(.1, (t - (v.steerAt || t)) / 1000); v.steerAt = t;
  if (kx) v.kSteer = clamp(v.kSteer + kx * dts * (Math.sign(v.kSteer) === -kx ? 14 : 7), -1, 1); else v.kSteer = 0;
  let steer = kx ? v.kSteer : v.padX;
  let mask = pogoMaskFor(steer, v.jumpHeld || cur + 1 <= v.jumpUntil, cur + 1 <= v.itemUntil);
  // Pilota automatico solo per i test (#pogobot nell'indirizzo).
  if (v.bot && v.sim) { let me = v.sim.runners.find(p => p.id === v.ctx.uid); if (me && !me.finish) { let c = { ...me, skill: 1, wait: 0 }; mask = cpuMask(v.r, v.sim, v.track, c) | (mask & 32) } }
  if (mask === v.lastMask) return;
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > TICKS) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
}
async function flush(v) {
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'pogoRace' || v.sending || now - v.lastSend < 90 || now > m.deadline + POGO_GRACE) return;
  let ack = new Set((m.pogoInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'pogoInput', key: m.pogoKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Star Pogo Rush: invio comandi', e) } }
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
    let master = c.createGain(); master.gain.value = .6; master.connect(c.destination);
    // Ronzio della molla in carica
    let cg = c.createGain(); cg.gain.value = 0; let co = c.createOscillator(); co.type = 'triangle'; co.frequency.value = 180; co.connect(cg).connect(master); co.start();
    v.audio = { ctx: c, master, noise: buf, charge: { gain: cg, o: co } };
  } catch { }
}
function sfx(v, kind) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume(); if (!vol) return; if (window.spSample?.('pogo', kind, 1)) return;
  let c = a.ctx, t = c.currentTime, g = c.createGain(); g.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), gg = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); gg.gain.setValueAtTime(0, t + delay); gg.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); o.connect(gg).connect(g); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f, dur, gain, delay = 0) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; let gg = c.createGain(); gg.gain.setValueAtTime(gain * vol, t + delay); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); s.connect(fl).connect(gg).connect(g); s.start(t + delay); s.stop(t + delay + dur + .05) };
  if (kind === 'count') tone('square', 520, 520, .22, .1);
  if (kind === 'go') tone('square', 1040, 1040, .5, .12);
  if (kind === 'hop') tone('sine', 260, 620, .16, .14);
  if (kind === 'mid') { tone('sine', 220, 760, .22, .15) }
  if (kind === 'super') { tone('sine', 180, 1100, .35, .18); tone('triangle', 660, 1320, .25, .08, .08); noise('bandpass', 1500, .4, .3) }
  if (kind === 'full') tone('triangle', 1175, 1568, .12, .09);
  if (kind === 'land') noise('lowpass', 500, .1, .25);
  if (kind === 'roll') for (let i = 0; i < 8; i++)tone('triangle', 700 + (i % 2) * 300, 700 + (i % 2) * 300, .05, .06, i * .08);
  if (kind === 'got') { tone('triangle', 660, 660, .1, .1); tone('triangle', 990, 990, .18, .1, .09) }
  if (kind === 'boost') { noise('bandpass', 1400, .6, .45); tone('sawtooth', 200, 600, .5, .08) }
  if (kind === 'throw') tone('sine', 400, 200, .2, .12);
  if (kind === 'rocket') { noise('bandpass', 800, .8, .5); tone('sawtooth', 300, 900, .6, .06) }
  if (kind === 'hit') { tone('sawtooth', 300, 60, .45, .16); noise('lowpass', 900, .3, .5) }
  if (kind === 'boom') { noise('lowpass', 500, .9, .9); tone('sine', 120, 40, .7, .3) }
  if (kind === 'bolt') { noise('highpass', 2000, .5, .7); tone('sawtooth', 1800, 80, .6, .14) }
  if (kind === 'shield') { tone('sine', 400, 1200, .4, .1); tone('sine', 600, 1800, .4, .06, .05) }
  if (kind === 'block') tone('triangle', 1500, 900, .25, .12);
  if (kind === 'lap') [659, 784, 988].forEach((f, i) => tone('triangle', f, f, .2, .12, i * .1));
  if (kind === 'finish') [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .32, .14, i * .11));
  if (kind === 'star') [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => tone('square', f, f, .1, .06, i * .08));
  if (kind === 'smash') { noise('lowpass', 700, .35, .6); tone('square', 200, 90, .25, .08) }
  if (kind === 'mega') { tone('sine', 120, 1400, .7, .2); noise('bandpass', 900, .7, .4) }
}

// ---------------------------------------------------------------------------------------------
// Temi dei circuiti e texture disegnate su canvas
// ---------------------------------------------------------------------------------------------
const THEMES = {
  giardino: {
    top: [.16, .46, .92], mid: [.5, .78, .98], hor: [1, .94, .84], sun: [-.4, .62, .4], cloud: .85, cloudTint: [1, 1, 1], fog: '#d3ecf6', fogN: 160, fogF: 600,
    hemi: ['#eef8ff', '#86b85c', 1.3], sunC: '#fff4dc', sunI: 2.6, ground: ['#6dbf55', ['#7dd062', '#5aa847', '#8bd66e']], road: ['#e9cf9f', '#d8b983', '#f4dfb4'],
    edge: ['#ffffff', '#ff6f9a'], border: '#ffffff', accent: ['#ff5a9a', '#ffd04a', '#5ac8ff', '#9a6bff', '#7dff8a'], hurdle: '#3f9a3f', mud: '#6b4a2c', pad: '#ff4d5e'
  },
  tetti: {
    top: [.18, .1, .36], mid: [.85, .38, .45], hor: [1, .72, .38], sun: [.55, .16, -.55], cloud: .55, cloudTint: [1, .7, .6], fog: '#e8a17c', fogN: 140, fogF: 560,
    hemi: ['#ffd9c2', '#5a3a52', 1.15], sunC: '#ffb27a', sunI: 2.4, ground: ['#5c5a66', ['#6a6874', '#4e4c58', '#77757f']], road: ['#b5573c', '#9c4632', '#c8694a'],
    edge: ['#f4f0e8', '#3a3a44'], border: '#d9cfc2', accent: ['#ffd04a', '#ff6f5a', '#6fd4ff', '#ffffff', '#ff9ad6'], hurdle: '#9c4a3a', mud: '#141418', pad: '#2f8cff'
  },
  ghiaccio: {
    top: [.01, .02, .07], mid: [.04, .08, .22], hor: [.2, .28, .52], sun: [.3, .55, -.6], cloud: .25, cloudTint: [.4, .45, .6], night: 1, fog: '#18264a', fogN: 120, fogF: 520,
    hemi: ['#b2c8ff', '#2a3550', 1.2], sunC: '#d6e4ff', sunI: 1.9, ground: ['#e6eefa', ['#ffffff', '#d3dff0', '#edf3ff']], road: ['#9fd4f2', '#86c2e6', '#bfe6ff'],
    edge: ['#7de3ff', '#ffffff'], border: '#f4f8ff', accent: ['#7de3ff', '#b06bff', '#5aff9a', '#ffffff', '#ff9ad6'], hurdle: '#a8ecff', mud: '#ffffff', pad: '#b06bff'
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
  rndSeed = 77;
  const tx = {};
  tx.road = canvasTex(T, 256, 512, (g, w, h) => {
    g.fillStyle = th.road[0]; g.fillRect(0, 0, w, h);
    if (id === 'giardino') { // vialetto di mattonelle
      for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * -24; x < w; x += 48) { g.fillStyle = th.road[1 + Math.floor(rnd() * 2)]; g.fillRect(x + 2, y + 2, 44, 28) }
    } else if (id === 'tetti') { // tegole
      for (let y = 0; y < h; y += 28) for (let x = (y / 28 % 2) * -16; x < w; x += 32) { g.fillStyle = th.road[1 + Math.floor(rnd() * 2)]; g.beginPath(); g.ellipse(x + 16, y + 16, 15, 14, 0, 0, Math.PI); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + 26, 32, 2) }
    } else { // ghiaccio liscio con crepe
      let grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, th.road[2]); grd.addColorStop(1, th.road[1]); g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.5; for (let i = 0; i < 26; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (rnd() - .5) * 60; y += (rnd() - .5) * 60; g.lineTo(x, y) } g.stroke() }
    }
    for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#000000'; g.globalAlpha = .03 + rnd() * .06; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5) } g.globalAlpha = 1;
    let grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, 'rgba(0,0,0,.2)'); grd.addColorStop(.15, 'rgba(0,0,0,0)'); grd.addColorStop(.85, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  tx.edge = canvasTex(T, 32, 64, (g, w, h) => { g.fillStyle = th.edge[0]; g.fillRect(0, 0, w, h / 2); g.fillStyle = th.edge[1]; g.fillRect(0, h / 2, w, h / 2) });
  tx.ground = canvasTex(T, 512, 512, (g, w, h) => {
    speckle(g, w, h, th.ground[0], th.ground[1], 9000, 5);
    if (id === 'giardino') { for (let i = 0; i < 1500; i++) { g.strokeStyle = ['#4f9a3c', '#9be07a', '#3f8a32'][i % 3]; g.globalAlpha = .5; let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 4, y - 5 - rnd() * 6); g.stroke() } g.globalAlpha = 1; for (let i = 0; i < 90; i++) { g.fillStyle = th.accent[i % 5]; g.beginPath(); g.arc(rnd() * w, rnd() * h, 2.5, 0, 7); g.fill() } }
    if (id === 'tetti') { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke() } }
    if (id === 'ghiaccio') { for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(150,180,230,' + (rnd() * .35) + ')'; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * 9, 0, 7); g.fill() } }
  }, 120, 120);
  tx.box = canvasTex(T, 128, 128, (g, w, h) => {
    let grd = g.createLinearGradient(0, 0, w, h); ['#ff5a9a', '#ffd04a', '#7dff8a', '#5ad1ff', '#c88bff'].forEach((c, i) => grd.addColorStop(i / 4, c)); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(6, 6, w - 12, h - 12); g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.font = '900 96px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = '#5a3a9a'; g.strokeText('?', w / 2, h / 2 + 6); g.fillStyle = '#ffffff'; g.fillText('?', w / 2, h / 2 + 6);
  });
  tx.arrow = canvasTex(T, 128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffd447'; for (let k = 0; k < 2; k++) { let y = k * h / 2; g.beginPath(); g.moveTo(14, y + 52); g.lineTo(w / 2, y + 14); g.lineTo(w - 14, y + 52); g.lineTo(w - 14, y + 34); g.lineTo(w / 2, y - 4); g.lineTo(14, y + 34); g.closePath(); g.fill() } });
  tx.checker = canvasTex(T, 128, 32, (g) => { for (let i = 0; i < 16; i++)for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 8, j * 8, 8, 8) } });
  tx.windows = canvasTex(T, 128, 256, (g, w, h) => { g.fillStyle = '#3a2c44'; g.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 22) for (let x = 8; x < w; x += 24) { g.fillStyle = rnd() < .55 ? ['#ffd88a', '#ffe9b8', '#ffb86a'][Math.floor(rnd() * 3)] : '#241a2e'; g.fillRect(x, y, 14, 14) } });
  tx.brick = canvasTex(T, 128, 64, (g, w, h) => { g.fillStyle = '#d8c6b2'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * -16; x < w; x += 32) { g.fillStyle = ['#a8513e', '#9a4634', '#b85d46'][Math.floor(rnd() * 3)]; g.fillRect(x + 1, y + 1, 30, 14) } });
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
// Dettagli veri: alberi e pini Quaternius (CC0), erba al vento, terreni con rilievo, luce HDR.
const POGO_LOOK = {
  giardino: { env: 'park', kit: 'forest', trees: ['CommonTree_1', 'CommonTree_2', 'BirchTree_1', 'CommonTree_3', 'CommonTree_Autumn_1', 'CommonTree_4'], tall: 7, ground: 'grass', props: ['Bush_1', 'Flowers', 'BushBerries_1', 'Plant_3', 'Rock_Moss_1', 'Flowers'] },
  tetti: { env: 'sunset' },
  ghiaccio: { env: 'night', kit: 'snow', trees: ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4'], tall: 7.6, ground: 'snow', props: ['Bush_Snow_1', 'Rock_Snow_1', 'Rock_Snow_3', 'TreeStump_Snow'] }
};
function decorate(v, T, scatter) {
  let L = POGO_LOOK[v.C.id]; if (!L) return;
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    let scene = v.scene, mob = X.ASSET_MOBILE;
    X.useEnvironment(T, v.renderer, scene, L.env, v.C.id === 'ghiaccio' ? .25 : .4);
    if (L.ground) X.retexture(T, scene, v.tx.ground, L.ground, { bump: 2, normalScale: .8 });
    if (L.ground === 'grass') {
      let pts = scatter(mob ? 1300 : 4000, 1.4, 30), n = pts.length;
      let gr = X.makeGrass(T, { count: n, rMin: 0, rMax: 1, seed: 9, height: .55, blades: mob ? 3 : 5 }), m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(), up = new T.Vector3(0, 1, 0);
      pts.forEach((pt, i) => { let h = .55 * (.7 + (i * .618 % 1) * .7); q.setFromAxisAngle(up, i * 2.4); p.set(pt.x, 0, pt.z); sc.set(h, h, h); m.compose(p, q, sc); gr.setMatrixAt(i, m) });
      gr.count = n; gr.instanceMatrix.needsUpdate = true; gr.computeBoundingSphere(); scene.add(gr); v.grass = [gr];
    }
    if (!L.kit) return;
    return X.loadKit('./models/kit-' + L.kit + '.glb').then(kit => {
      if (view !== v) return;
      let specs = {};
      v.swap.pts.forEach((pt, i) => { if (mob && i % 3 === 2) return; let nm = L.trees[i % L.trees.length], s = L.tall / 3.3 * (.8 + (i * .37 % 1) * .45); (specs[nm] ||= []).push({ x: pt.x, y: 0, z: pt.z, s, ry: i * 2.1 }) });
      for (let mm of v.swap.meshes) mm.visible = false;
      scatter(mob ? 50 : 130, 1.5, 20).forEach((pt, i) => { let nm = L.props[i % L.props.length]; (specs[nm] ||= []).push({ x: pt.x, y: 0, z: pt.z, s: 1.5 + (i * .53 % 1) * 1.1, ry: i * 1.7 }) });
      scene.add(X.placeKit(T, kit, specs, { shadow: !mob }));
    });
  }).catch(e => console.warn('Pogo Rush: dettagli 3D non caricati', e));
}

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#pr-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.6)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.classList.add('pr-gl');
  v.world.prepend(renderer.domElement);
  const C = v.C, TR = v.track, th = THEMES[C.id], id = C.id;
  let scene = v.scene = new T.Scene(); scene.background = new T.Color(th.fog); scene.fog = new T.Fog(th.fog, th.fogN, th.fogF);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .35;
  let camera = v.camera = new T.PerspectiveCamera(64, 1, .1, 1800);
  const tx = v.tx = makeTextures(T, th, id);
  const mats = new Map(), M = (key, opts) => { if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ roughness: .85, ...opts })); return mats.get(key) };
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  rndSeed = 5151 + circuitIndex(v.r.mini) * 91;
  scene.add(new T.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
  let sun = v.sun = new T.DirectionalLight(th.sunC, th.sunI), sd = new T.Vector3(...th.sun).normalize();
  v.sunDir = sd; sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 260; sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  // Cielo con nuvole (e aurora di notte)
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
  let gr = add(new T.PlaneGeometry(3200, 3200), M('ground', { map: tx.ground, roughness: id === 'ghiaccio' ? .7 : .95 }), cx, -.02, cz, scene, false); gr.rotation.x = -Math.PI / 2;

  // ---------------- Pista ----------------
  const ribbon = (l0, l1, y0, y1, mat, vLen, s0 = 0, s1 = TR.L, stepM = 2, cast = false) => {
    let verts = [], uvs = [], idx = [], n = Math.max(1, Math.round((s1 - s0) / stepM));
    for (let i = 0; i <= n; i++) {
      let s = s0 + (s1 - s0) * i / n, a = pogoWorld(TR, s, l0), b = pogoWorld(TR, s, l1);
      verts.push(a.x, y0, a.z, b.x, y1, b.z); uvs.push(0, (s - s0) / vLen, 1, (s - s0) / vLen);
      if (i < n) { let k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) }
    }
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    let o = new T.Mesh(g, mat); o.receiveShadow = true; o.castShadow = cast; scene.add(o); return o;
  };
  ribbon(-ROAD - .1, ROAD + .1, .04, .04, M('road', { map: tx.road, roughness: id === 'ghiaccio' ? .15 : .8, metalness: id === 'ghiaccio' ? .15 : 0, side: T.DoubleSide }), 14);
  let edgeM = M('edge', { map: tx.edge, roughness: .6, side: T.DoubleSide });
  for (let sg of [-1, 1]) ribbon(sg * (ROAD + .05), sg * (ROAD + 1), .07, .07, edgeM, 3);
  // Bordi: staccionata (giardino), parapetto (tetti), muro di neve (ghiaccio)
  let bordM = M('border', { color: th.border, roughness: id === 'ghiaccio' ? .9 : .6, side: T.DoubleSide });
  for (let sg of [-1, 1]) { ribbon(sg * (ROAD + 1.15), sg * (ROAD + 1.15), 0, id === 'ghiaccio' ? 1.1 : .85, bordM, 8, 0, TR.L, 2, true); ribbon(sg * (ROAD + 1.1), sg * (ROAD + 1.5), id === 'ghiaccio' ? 1.1 : .85, id === 'ghiaccio' ? .9 : .85, bordM, 8) }
  if (id === 'giardino') { let posts = []; for (let s = 0; s < TR.L; s += 2.2) for (let sg of [-1, 1]) posts.push(pogoWorld(TR, s, sg * (ROAD + 1.15))); let im = new T.InstancedMesh(new T.ConeGeometry(.16, .35, 4), M('border', {}), posts.length), d = new T.Object3D(); posts.forEach((p, i) => { d.position.set(p.x, 1.02, p.z); d.updateMatrix(); im.setMatrixAt(i, d.matrix) }); scene.add(im) }
  // Traguardo e arco di partenza
  ribbon(-ROAD, ROAD, .06, .06, M('checker', { map: tx.checker, roughness: .6, side: T.DoubleSide }), 3, -1.5, 1.5, 3);
  let st = pogoWorld(TR, 0, 0), gate = new T.Group(); gate.position.set(st.x, 0, st.z); gate.rotation.y = Math.atan2(-st.tx, -st.tz); scene.add(gate);
  let pillarM = M('pillar', { color: th.accent[2], roughness: .4, metalness: .2 });
  for (let sg of [-1, 1]) { add(new T.CylinderGeometry(.55, .65, 7.4, 16), pillarM, sg * (ROAD + 2.2), 3.7, 0, gate); add(new T.SphereGeometry(.85, 16, 12), M('pball', { color: th.accent[1], roughness: .3 }), sg * (ROAD + 2.2), 7.8, 0, gate) }
  add(new T.BoxGeometry(2 * ROAD + 5.6, 2.1, .7), new T.MeshStandardMaterial({ map: bannerTex(T, ['STAR POGO RUSH', C.icon + ' ' + C.name.toUpperCase()], [th.accent[0], '#2a1240'], '#ffffff'), roughness: .5 }), 0, 7.3, 0, gate);
  v.lights = [];
  for (let i = 0; i < 5; i++) { let l = add(new T.SphereGeometry(.34, 16, 12), new T.MeshBasicMaterial({ color: '#331111', toneMapped: false }), (i - 2) * 1.2, 5.75, -.45, gate, false); v.lights.push(l) }

  // ---------------- Ostacoli ----------------
  const yawAt = s => { let p = pogoWorld(TR, s, 0); return Math.atan2(-p.tx, -p.tz) };
  for (let h of TR.hurdles) {
    let w = h.x1 - h.x0, c = (h.x0 + h.x1) / 2, p = pogoWorld(TR, h.s, c), g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = yawAt(h.s); scene.add(g);
    if (id === 'giardino') {
      add(new T.BoxGeometry(w, .62, .9), M('hedge', { color: th.hurdle, roughness: .95, flatShading: true }), 0, .31, 0, g);
      for (let i = 0; i < w * 2; i++) add(new T.IcosahedronGeometry(.13, 0), M('fl' + i % 4, { color: th.accent[i % 4], roughness: .5 }), -w / 2 + .25 + i * .5, .66, (i % 2 - .5) * .4, g, false);
    } else if (id === 'tetti') {
      add(new T.BoxGeometry(w, .62, .7), M('brick', { map: tx.brick, roughness: .9 }), 0, .31, 0, g);
      add(new T.BoxGeometry(w + .1, .1, .82), M('cap', { color: '#e8ded2', roughness: .6 }), 0, .66, 0, g);
    } else {
      for (let x = -w / 2 + .45; x < w / 2; x += .9) add(new T.BoxGeometry(.86, .64, .86), M('iceb', { color: th.hurdle, roughness: .08, metalness: .1, transparent: true, opacity: .82, emissive: '#2a8cff', emissiveIntensity: .25 }), x, .32, 0, g);
    }
    // Paletti a strisce alle estremità e frecce "SALTA" sulla strada
    for (let e of [h.x0, h.x1]) if (Math.abs(e) < ROAD - .1) { add(new T.CylinderGeometry(.09, .09, 1.3, 8), M('warn', { color: '#ff3b4a', roughness: .5 }), e - c, .65, 0, g); add(new T.SphereGeometry(.16, 10, 8), M('warnb', { color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .5 }), e - c, 1.32, 0, g, false) }
  }
  let arrowM = new T.MeshBasicMaterial({ map: tx.arrow, transparent: true, depthWrite: false, toneMapped: false, opacity: .85, side: T.DoubleSide }); v.arrowTex = tx.arrow;
  for (let h of TR.hurdles) ribbon(Math.max(h.x0, -ROAD + .3), Math.min(h.x1, ROAD - .3), .075, .075, arrowM, 2.5, h.s - 7, h.s - 2, 1);
  for (let mz of TR.mud) {
    let mm = id === 'tetti' ? M('tar', { color: '#1d1626', roughness: .12, metalness: .35, side: T.DoubleSide }) : id === 'ghiaccio' ? M('snowd', { color: th.mud, roughness: 1, side: T.DoubleSide }) : M('mud', { color: th.mud, roughness: .18, metalness: .1, side: T.DoubleSide });
    let x0 = Math.max(mz.x0, -ROAD), x1 = Math.min(mz.x1, ROAD);
    ribbon(x0, x1, .09, .09, mm, 4, mz.s0, mz.s1, 1);
    // bordo irregolare e bolle / cumuli di neve
    let blobs = Math.round((mz.s1 - mz.s0) * (x1 - x0) / (id === 'ghiaccio' ? 7 : 14));
    for (let i = 0; i < blobs; i++) { let p = pogoWorld(TR, mz.s0 + .5 + rnd() * (mz.s1 - mz.s0 - 1), x0 + .5 + rnd() * (x1 - x0 - 1)), big = id === 'ghiaccio'; let b = add(new T.SphereGeometry(big ? .6 + rnd() * .5 : .15 + rnd() * .2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mm, p.x, .08, p.z, scene, false); b.scale.y = big ? .45 : .6 }
  }
  v.pads = [];
  for (let pd of TR.pads) {
    let p = pogoWorld(TR, pd.s, pd.x), g = new T.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
    add(new T.CylinderGeometry(1.5, 1.7, .28, 24), M('padbase', { color: '#3a3448', roughness: .5 }), 0, .14, 0, g);
    let coil = add(new T.TorusGeometry(1.05, .12, 8, 24), M('coil', { color: '#d9dde6', metalness: .8, roughness: .25 }), 0, .4, 0, g); coil.rotation.x = Math.PI / 2;
    let top = new T.Group(); top.position.y = .55; g.add(top);
    if (id === 'giardino') { let cap = add(new T.SphereGeometry(1.55, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M('mush', { color: th.pad, roughness: .4 }), 0, 0, 0, top); cap.scale.y = .45; for (let i = 0; i < 7; i++) { let a = i / 7 * 6.28; add(new T.SphereGeometry(.2, 8, 6), M('dot', { color: '#ffffff' }), Math.cos(a) * .9, .45, Math.sin(a) * .9, top, false).scale.y = .4 } }
    else { add(new T.CylinderGeometry(1.45, 1.45, .16, 24), M('padtop', { color: th.pad, roughness: .3, emissive: th.pad, emissiveIntensity: .35 }), 0, .08, 0, top); add(new T.TorusGeometry(1.45, .1, 8, 24), M('padrim', { color: '#ffffff' }), 0, .16, 0, top).rotation.x = Math.PI / 2 }
    let arr = add(new T.ConeGeometry(.42, .7, 4), new T.MeshBasicMaterial({ color: '#ffe46b', toneMapped: false }), 0, 2.2, 0, g, false);
    v.pads.push({ top, arr, pd });
  }
  // Cubi oggetto
  v.boxes = [];
  let boxGeo = new T.BoxGeometry(1.2, 1.2, 1.2), boxMat = new T.MeshStandardMaterial({ map: tx.box, emissive: '#ffffff', emissiveMap: tx.box, emissiveIntensity: .55, transparent: true, opacity: .92, roughness: .25 });
  for (let b of TR.boxes) for (let j = 0; j < BOX_LANES.length; j++) { let p = pogoWorld(TR, b.s, BOX_LANES[j]), g = new T.Group(); g.position.set(p.x, 1.3, p.z); let m = new T.Mesh(boxGeo, boxMat); m.castShadow = true; g.add(m); scene.add(g); v.boxes.push({ g, b: m, ph: b.i * 1.3 + j * .7 }) }

  // ---------------- Decorazioni ----------------
  const pts = []; for (let i = 0; i < TR.N; i += 4) pts.push([TR.px[i], TR.pz[i]]);
  const free = (x, z, d) => { for (let p of pts) { let dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < d * d) return false } return true };
  const dummy = new T.Object3D(); v.swap = { meshes: [], pts: [] };
  const scatter = (n, minD, maxD) => { let out = []; for (let i = 0; i < n * 6 && out.length < n; i++) { let s = rnd() * TR.L, side = rnd() < .5 ? -1 : 1, off = ROAD + 2 + minD + rnd() * (maxD - minD), p = pogoWorld(TR, s, side * off); if (free(p.x, p.z, ROAD + 1 + minD)) out.push(p) } return out };
  const instanced = (geo, mat, list, setup, cast = true) => { let im = new T.InstancedMesh(geo, mat, Math.max(1, list.length)); im.castShadow = cast; im.receiveShadow = true; list.forEach((p, i) => { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); setup(dummy, p, i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix) }); im.count = list.length; scene.add(im); return im };
  const tint = (im, list, fn) => { let c = new T.Color(); list.forEach((p, i) => im.setColorAt(i, c.set(fn(p, i)))); if (im.instanceColor) im.instanceColor.needsUpdate = true; return im };
  v.anim = [];
  // Bandierine colorate lungo la pista
  let flagPts = []; for (let s = 14; s < TR.L; s += 30) for (let sg of [-1, 1]) flagPts.push({ ...pogoWorld(TR, s + sg * 7, sg * (ROAD + 2.2)) });
  instanced(new T.CylinderGeometry(.06, .08, 4.6, 6), M('fpole', { color: '#f0f0f6', metalness: .4, roughness: .3 }), flagPts, (d, p) => d.position.set(p.x, 2.3, p.z));
  v.flags = flagPts.map((p, i) => { let f = add(new T.PlaneGeometry(1.6, 1, 6, 1), new T.MeshStandardMaterial({ color: th.accent[i % th.accent.length], side: T.DoubleSide, roughness: .7 }), p.x, 4.05, p.z, scene, false); f.rotation.y = Math.atan2(-p.tx, -p.tz) + Math.PI / 2; f.geometry.translate(.8, 0, 0); f.userData.base = f.geometry.attributes.position.array.slice(); f.userData.ph = i; return f });
  if (id === 'giardino') {
    let trees = scatter(120, 2, 60); v.swap.pts = trees;
    v.swap.meshes.push(instanced(new T.CylinderGeometry(.26, .38, 3.2, 7), M('trunk', { color: '#7a5235' }), trees, (d, p) => d.position.set(p.x, 1.6, p.z)));
    let blobs = []; trees.forEach(p => { let s = 1.6 + rnd() * 1.3, c = rnd() < .25 ? ['#ff9ad6', '#ffd04a'][Math.floor(rnd() * 2)] : ['#4fa83a', '#5cb845', '#3f9433'][Math.floor(rnd() * 3)]; for (let i = 0; i < 3; i++)blobs.push({ x: p.x + (rnd() - .5) * s, z: p.z + (rnd() - .5) * s, y: 3.7 + i * s * .55, r: s * (1 - i * .25), c }) });
    v.swap.meshes.push(tint(instanced(new T.IcosahedronGeometry(1, 1), M('canopy', { color: '#ffffff', roughness: .85, flatShading: true }), blobs, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.setScalar(p.r) }), blobs, p => p.c));
    // Fiori giganti
    let flowers = scatter(46, 1, 22);
    instanced(new T.CylinderGeometry(.08, .1, 1, 6), M('stem', { color: '#3f9a3f' }), flowers, (d, p) => { p.h = 1.4 + rnd() * 2; d.position.set(p.x, p.h / 2, p.z); d.scale.y = p.h });
    let petals = []; flowers.forEach((p, i) => { let c = th.accent[i % 5]; for (let k = 0; k < 6; k++) { let a = k / 6 * 6.28; petals.push({ x: p.x + Math.cos(a) * .42, z: p.z + Math.sin(a) * .42, y: p.h + .05, c }) } });
    tint(instanced(new T.SphereGeometry(.32, 10, 8), M('petal', { color: '#ffffff', roughness: .5 }), petals, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.set(1, .45, 1) }), petals, p => p.c);
    instanced(new T.SphereGeometry(.26, 10, 8), M('fcenter', { color: '#ffd04a' }), flowers, (d, p) => d.position.set(p.x, p.h + .12, p.z));
    // Funghi giganti
    let mush = scatter(14, 6, 30);
    instanced(new T.CylinderGeometry(.5, .7, 2.4, 10), M('mstem', { color: '#f6ead6' }), mush, (d, p) => d.position.set(p.x, 1.2, p.z));
    instanced(new T.SphereGeometry(2, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('mcap', { color: '#ff4d5e', roughness: .4 }), mush, (d, p) => { d.position.set(p.x, 2.3, p.z); d.scale.set(1, .6, 1) });
    // Palloncini che fluttuano
    let balloons = []; for (let i = 0; i < 22; i++) { let p = pogoWorld(TR, rnd() * TR.L, (rnd() < .5 ? -1 : 1) * (ROAD + 6 + rnd() * 30)); balloons.push({ x: p.x, z: p.z, y: 10 + rnd() * 16, ph: rnd() * 6, c: th.accent[i % 5] }) }
    let bim = tint(instanced(new T.SphereGeometry(.9, 12, 10), M('balloon', { color: '#ffffff', roughness: .3 }), balloons, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.set(1, 1.2, 1) }, false), balloons, p => p.c);
    v.anim.push(wt => { balloons.forEach((p, i) => { dummy.position.set(p.x + Math.sin(wt * .3 + p.ph) * 2, p.y + Math.sin(wt * .7 + p.ph) * 1.2, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1.2, 1); dummy.updateMatrix(); bim.setMatrixAt(i, dummy.matrix) }); bim.instanceMatrix.needsUpdate = true });
    // Mulino a vento
    let mp = pogoWorld(TR, TR.L * .3, -(ROAD + 26)), mill = new T.Group(); mill.position.set(mp.x, 0, mp.z); scene.add(mill);
    add(new T.CylinderGeometry(2.2, 3.4, 11, 10), M('mill', { color: '#fff3e0' }), 0, 5.5, 0, mill); add(new T.ConeGeometry(2.8, 3, 10), M('mroof', { color: '#ff6f5a' }), 0, 12.5, 0, mill);
    let blades = new T.Group(); blades.position.set(0, 10, 2.6); mill.add(blades); for (let i = 0; i < 4; i++) { let b = add(new T.BoxGeometry(1.2, 7, .15), M('blade', { color: '#ffffff' }), 0, 3.5, 0, new T.Group()); let piv = new T.Group(); piv.add(b.parent); piv.rotation.z = i * Math.PI / 2; blades.add(piv) }
    v.anim.push(wt => { blades.rotation.z = wt * .8 });
  }
  if (id === 'tetti') {
    // Palazzi tutto intorno, con finestre accese
    let blds = scatter(140, 3, 70);
    let winM = new T.MeshStandardMaterial({ map: tx.windows, emissive: '#ffffff', emissiveMap: tx.windows, emissiveIntensity: .55, roughness: .8 });
    tint(instanced(new T.BoxGeometry(1, 1, 1), winM, blds, (d, p) => { let w = 6 + rnd() * 9, h = 4 + rnd() * 26; p.h = h; d.position.set(p.x, h / 2 - 6, p.z); d.scale.set(w, h, w * (.7 + rnd() * .6)); d.rotation.y = rnd() * 3 }), blds, (p, i) => ['#ffe2cc', '#d8c8ff', '#ffd0d8', '#fff4dc'][i % 4]);
    // Torri dell'acqua, antenne e lucine
    let towers = scatter(10, 6, 24);
    instanced(new T.CylinderGeometry(1.8, 1.8, 3, 14), M('tank', { color: '#8a5a3c', roughness: .8 }), towers, (d, p) => d.position.set(p.x, 5, p.z));
    instanced(new T.ConeGeometry(2, 1.4, 14), M('tankr', { color: '#5a3a2a' }), towers, (d, p) => d.position.set(p.x, 7.2, p.z));
    for (let lg of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) instanced(new T.CylinderGeometry(.1, .1, 3.5, 6), M('leg', { color: '#3a3040' }), towers, (d, p) => d.position.set(p.x + lg[0] * 1.3, 1.75, p.z + lg[1] * 1.3));
    let ants = scatter(30, 2, 18);
    instanced(new T.CylinderGeometry(.06, .06, 6, 5), M('ant', { color: '#2a2630', metalness: .6 }), ants, (d, p) => d.position.set(p.x, 3, p.z));
    instanced(new T.SphereGeometry(.18, 8, 6), new T.MeshBasicMaterial({ color: '#ff3b3b', toneMapped: false }), ants, (d, p) => d.position.set(p.x, 6.05, p.z), false);
    let bulbs = []; for (let s = 0; s < TR.L; s += 2.4) for (let sg of [-1, 1]) { let p = pogoWorld(TR, s, sg * (ROAD + 2.2)); bulbs.push({ x: p.x, z: p.z, y: 3.4 + Math.abs(Math.sin(s / 30 * Math.PI)) * -.9, c: th.accent[Math.floor(s / 2.4) % 4] }) }
    tint(instanced(new T.SphereGeometry(.13, 8, 6), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), bulbs, (d, p) => d.position.set(p.x, p.y, p.z), false), bulbs, p => p.c);
    // Skyline lontano
    let far = []; for (let i = 0; i < 70; i++) { let a = i / 70 * 6.283, d = rad + 160 + rnd() * 140; far.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, h: 30 + rnd() * 90, w: 14 + rnd() * 20 }) }
    instanced(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ map: tx.windows, emissive: '#ffffff', emissiveMap: tx.windows, emissiveIntensity: .7, color: '#9a7a9a' }), far, (d, p) => { d.position.set(p.x, p.h / 2 - 6, p.z); d.scale.set(p.w, p.h, p.w) }, false);
  }
  if (id === 'ghiaccio') {
    let pines = scatter(150, 2, 60); v.swap.pts = pines;
    v.swap.meshes.push(instanced(new T.CylinderGeometry(.22, .3, 2.2, 6), M('ptrunk', { color: '#5a3e28' }), pines, (d, p) => d.position.set(p.x, 1.1, p.z)));
    let cones = []; pines.forEach(p => { let s = .9 + rnd() * .8; for (let i = 0; i < 3; i++)cones.push({ x: p.x, z: p.z, y: 2.2 + i * 1.6 * s, r: (2.4 - i * .6) * s, h: 2.6 * s }) });
    v.swap.meshes.push(instanced(new T.ConeGeometry(1, 1, 8), M('pine', { color: '#1f4a3a', roughness: .9, flatShading: true }), cones, (d, p) => { d.position.set(p.x, p.y, p.z); d.scale.set(p.r, p.h, p.r) }));
    v.swap.meshes.push(instanced(new T.ConeGeometry(1, 1, 8), M('pinesnow', { color: '#ffffff', roughness: .7, flatShading: true }), cones, (d, p) => { d.position.set(p.x, p.y + p.h * .22, p.z); d.scale.set(p.r * .62, p.h * .55, p.r * .62) }));
    let ice = scatter(50, 2, 26);
    tint(instanced(new T.OctahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#4ab8ff', emissiveIntensity: .9, roughness: .1, metalness: .2, transparent: true, opacity: .88 }), ice, (d, p) => { let s = .6 + rnd() * 1.5; d.position.set(p.x, s, p.z); d.scale.set(s * .5, s * 1.9, s * .5); d.rotation.set(rnd() * .5, rnd() * 3, rnd() * .5) }), ice, (p, i) => i % 3 ? '#bfeaff' : '#e0c8ff');
    let igloos = scatter(8, 6, 22);
    instanced(new T.SphereGeometry(3, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('igloo', { color: '#f4f8ff', roughness: .8 }), igloos, (d, p) => d.position.set(p.x, 0, p.z));
    instanced(new T.CircleGeometry(1, 16), new T.MeshBasicMaterial({ color: '#ffb86a', toneMapped: false, side: T.DoubleSide }), igloos, (d, p) => { d.position.set(p.x + 2.9, .9, p.z); d.rotation.y = Math.PI / 2 }, false);
    let mts = []; for (let i = 0; i < 26; i++) { let a = i / 26 * 6.283 + rnd() * .2, d = rad + 150 + rnd() * 120; mts.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, h: 110 + rnd() * 150, r: 70 + rnd() * 60 }) }
    instanced(new T.ConeGeometry(1, 1, 7), M('mt', { color: '#41506e', roughness: 1, flatShading: true }), mts, (d, p) => { d.position.set(p.x, p.h / 2 - 4, p.z); d.scale.set(p.r, p.h, p.r) }, false);
    instanced(new T.ConeGeometry(1, 1, 7), M('mtcap', { color: '#f4f8ff', roughness: .9, flatShading: true }), mts, (d, p) => { d.position.set(p.x, p.h - 4 - p.h * .2, p.z); d.scale.set(p.r * .42, p.h * .42, p.r * .42) }, false);
    let lamps = []; for (let s = 10; s < TR.L; s += 22) { let p = pogoWorld(TR, s, (Math.round(s / 22) % 2 ? 1 : -1) * (ROAD + 2.4)); lamps.push(p) }
    instanced(new T.CylinderGeometry(.08, .12, 4.4, 6), M('lamppole', { color: '#2a3148', metalness: .5, roughness: .4 }), lamps, (d, p) => d.position.set(p.x, 2.2, p.z));
    instanced(new T.SphereGeometry(.34, 12, 8), new T.MeshBasicMaterial({ color: '#bfe8ff', toneMapped: false }), lamps, (d, p) => d.position.set(p.x, 4.5, p.z), false);
    let n = MOBILE ? 500 : 1000, g = new T.BufferGeometry(), arr = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++)arr[i] = (rnd() - .5) * 110;
    g.setAttribute('position', new T.BufferAttribute(arr, 3));
    v.flakes = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: .26, transparent: true, opacity: .9, depthWrite: false })); v.flakes.frustumCulled = false; scene.add(v.flakes);
  }

  // ---------------- Oggetti in pista ----------------
  v.geo = {
    banana: (() => { let g = new T.TorusGeometry(.36, .12, 8, 16, Math.PI * .95); g.rotateZ(-Math.PI * .02); return g })(), stem: new T.CylinderGeometry(.05, .06, .16, 6),
    rocket: new T.CylinderGeometry(.22, .22, 1.2, 12), nose: new T.ConeGeometry(.22, .45, 12), fin: new T.BoxGeometry(.06, .36, .36), flame: new T.ConeGeometry(.2, .8, 10), boom: new T.SphereGeometry(1, 20, 14)
  };
  v.mat = {
    banana: new T.MeshStandardMaterial({ color: '#ffe14a', emissive: '#6a5200', emissiveIntensity: .25, roughness: .45 }), stem: new T.MeshStandardMaterial({ color: '#5a3a1f' }),
    rocket: new T.MeshStandardMaterial({ color: '#e8283c', roughness: .35, metalness: .3 }), white: new T.MeshStandardMaterial({ color: '#ffffff', roughness: .4 }),
    flame: new T.MeshBasicMaterial({ color: '#ffb02a', transparent: true, opacity: .9, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending }),
    boom: new T.MeshBasicMaterial({ color: '#ff9a2a', transparent: true, opacity: .9, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })
  };
  v.booms = [];
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.14, 0), new T.MeshBasicMaterial({ toneMapped: false }), 420), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh); v.dm = new T.Object3D(); v.col = new T.Color();
  for (let i = 0; i < 420; i++)v.pfx.mesh.setColorAt(i, v.col.set('#ffffff'));
  v.conf = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.22, .34), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 260), list: [] };
  v.conf.mesh.frustumCulled = false; v.conf.mesh.count = 0; scene.add(v.conf.mesh); for (let i = 0; i < 260; i++)v.conf.mesh.setColorAt(i, v.col.set('#ffffff'));
  // Minimappa
  let mc = v.world.querySelector('#pr-map'), sz = 240, span = Math.max(maxX - minX, maxZ - minZ) + 40;
  v.mapF = (x, z) => [(x - cx) / span * (sz - 24) + sz / 2, (z - cz) / span * (sz - 24) + sz / 2];
  v.mapPath = new Path2D(); for (let i = 0; i <= TR.N; i += 3) { let [a, b] = v.mapF(TR.px[i % TR.N], TR.pz[i % TR.N]); i ? v.mapPath.lineTo(a, b) : v.mapPath.moveTo(a, b) } v.mapPath.closePath(); v.mapCtx = mc.getContext('2d');
  let resize = () => { let w = v.world.clientWidth, h = v.world.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; v.baseFov = w / h < .9 ? 76 : 62; camera.updateProjectionMatrix() };
  v.ro = new ResizeObserver(resize); v.ro.observe(v.world); resize();
  v.ready = true;
  decorate(v, T, scatter);
}

// ---------------------------------------------------------------------------------------------
// Concorrenti sul pogo
// ---------------------------------------------------------------------------------------------
function makeRunner(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .5);
  let g = new T.Group(), body = new T.Group(); g.add(body);
  let cm = new T.MeshStandardMaterial({ color, roughness: .35, metalness: .1 }), dm = new T.MeshStandardMaterial({ color: dark, roughness: .5 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .4 });
  let chrome = new T.MeshStandardMaterial({ color: '#dfe3ec', roughness: .2, metalness: .85 }), black = new T.MeshStandardMaterial({ color: '#1c1b24', roughness: .6 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 });
  let springM = new T.MeshStandardMaterial({ color: '#ffd447', roughness: .25, metalness: .6, emissive: '#000000' });
  const part = (geo, mat, x, y, z, parent = body) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  // Pogo: puntale, molla, asta, pedane e manubrio
  let pogo = new T.Group(); body.add(pogo);
  part(new T.SphereGeometry(.13, 10, 8), black, 0, .1, 0, pogo);
  let spring = new T.Group(); spring.position.y = .18; pogo.add(spring);
  for (let i = 0; i < 6; i++) { let c = part(new T.TorusGeometry(.17, .045, 6, 16), springM, 0, i * .09, 0, spring); c.rotation.x = Math.PI / 2 }
  let upper = new T.Group(); upper.position.y = .72; pogo.add(upper);
  part(new T.CylinderGeometry(.07, .07, 1.55, 10), chrome, 0, .72, 0, upper);
  for (let s of [-1, 1]) part(new T.BoxGeometry(.32, .06, .22), cm, s * .22, .06, 0, upper);
  part(new T.CylinderGeometry(.045, .045, .8, 8), black, 0, 1.48, 0, upper).rotation.z = Math.PI / 2;
  for (let s of [-1, 1]) part(new T.CylinderGeometry(.06, .06, .18, 8), cm, s * .42, 1.48, 0, upper).rotation.z = Math.PI / 2;
  // Pilota
  let rider = new T.Group(); rider.position.y = .1; upper.add(rider);
  for (let s of [-1, 1]) { let leg = part(new T.CapsuleGeometry(.1, .42, 4, 8), dm, s * .2, .32, 0, rider); leg.rotation.z = s * .08 }
  part(new T.CapsuleGeometry(.26, .38, 4, 10), cm, 0, .9, .02, rider);
  part(new T.BoxGeometry(.5, .08, .3), lm, 0, .78, .04, rider);
  for (let s of [-1, 1]) { let arm = part(new T.CapsuleGeometry(.075, .36, 4, 8), cm, s * .32, 1.12, -.12, rider); arm.rotation.x = .9; arm.rotation.z = s * -.3 }
  let head = new T.Group(); head.position.set(0, 1.5, 0); rider.add(head);
  part(new T.SphereGeometry(.28, 18, 14), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.31, 18, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .04, .02, head);
  let brim = part(new T.BoxGeometry(.36, .05, .2), lm, 0, .06, -.26, head);
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.05, 8, 6), new T.MeshBasicMaterial({ color: '#1a1a22' }), s * .1, -.02, -.25, head) }
  // Effetti: scudo, aura stella, stelline del capogiro, anello a terra
  let shield = new T.Mesh(new T.SphereGeometry(1.35, 24, 16), new T.MeshBasicMaterial({ color: '#7de3ff', transparent: true, opacity: .28, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })); shield.position.y = 1.4; shield.visible = false; g.add(shield);
  let aura = new T.Mesh(new T.SphereGeometry(1.2, 20, 14), new T.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: .32, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })); aura.position.y = 1.4; aura.scale.set(1, 1.4, 1); aura.visible = false; g.add(aura);
  let ring = new T.Mesh(new T.RingGeometry(.75, .95, 28), new T.MeshBasicMaterial({ color, transparent: true, opacity: .85, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .07; v.scene.add(ring);
  let shadow = new T.Mesh(new T.CircleGeometry(.6, 20), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .28, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = .06; v.scene.add(shadow);
  let stars = new T.Group(); stars.position.y = 2.75; g.add(stars);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.13, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .5, 0, Math.sin(i * 2.1) * .5); stars.add(st) }
  stars.visible = false;
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { r: .28, h: 1.6, hide: [cap, brim] });
  v.scene.add(g);
  // Etichetta con il ritratto del personaggio
  let p = v.r.players[id], ch = v.ctx.roster?.[p?.char], label = document.createElement('div'), mine = id === v.ctx.uid;
  label.className = 'pr-label' + (mine ? ' me' : ''); label.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'pr-pic'; pic.textContent = ch?.icon || '🦘';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.textContent = ''; pic.append(im) }
  let nm = document.createElement('div'); nm.className = 'pr-name'; nm.innerHTML = `${esc(p?.name || 'Concorrente')}<em></em>`;
  label.append(pic, nm); v.world.querySelector('#pr-labels').append(label);
  return { g, body, pogo, spring, upper, rider, head, springM, shield, aura, ring, shadow, stars, label, tag: nm.querySelector('em'), s: 0, x: 0, init: false, ph: Math.random() * 6, spinA: 0, lean: 0, tilt: 0, sc: 1, squash: 1 };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1, grav = 9) {
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 420; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color, grav }) }
}
function confetti(v, x, y, z, n) {
  let L = v.conf.list; for (let i = 0; i < n && L.length < 260; i++)L.push({ x: x + (Math.random() - .5) * 14, y: y + Math.random() * 3, z: z + (Math.random() - .5) * 4, vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 5, vz: (Math.random() - .5) * 4, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a9a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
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
function name(v, id) { return v.r.players[id]?.name || 'Concorrente' }
function feed(v, text, ink) {
  let f = v.world.querySelector('#pr-feed'); if (!f) return;
  let d = document.createElement('div'); d.textContent = text; if (ink) d.style.setProperty('--ink', ink); f.prepend(d);
  while (f.children.length > 4) f.lastChild.remove();
  setTimeout(() => d.remove(), 4100);
}
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now();
  sampleInput(v); flush(v);
  let recap = m.stage === 'pogoRecap';
  if (recap && !v.concluded) { v.concluded = true; showConclusion(v, m.revealRows || []) }
  let simNow = recap ? Math.min(m.revealAt || now, m.deadline) : Math.min(now, m.deadline);
  let s = v.sim = pogoSim(r, simNow, ctx.uid, v.pending);
  if (!v.ready) { hud(v, s, now); return }
  let T = v.T, TR = v.track, alpha = simNow < m.startsAt ? 0 : clamp((simNow - m.startsAt) / DT - s.tick, 0, 1), wt = performance.now() / 1000, laps = m.pogoLaps || LAPS;
  v.sky.material.uniforms.time.value = wt; if (v.grass) for (let g of v.grass) g.userData.time.value = wt;
  v.arrowTex.offset.y = -wt * 1.2;
  v.boxes.forEach((b, i) => { let on = (s.boxes[i] || 0) <= s.tick; if (on && !b.on) b.pop = 0; b.on = on; b.g.visible = on; if (on) { b.pop = Math.min(1, (b.pop ?? 1) + dt * 2.5); let k = b.pop < 1 ? 1 - Math.pow(1 - b.pop, 3) : 1; b.g.scale.setScalar(k); b.b.rotation.set(wt * .7 + b.ph, wt * 1.1 + b.ph, 0); b.g.position.y = 1.3 + Math.sin(wt * 2.4 + b.ph) * .15 } });
  for (let p of v.pads) { let k = Math.abs(Math.sin(wt * 3 + p.pd.i)); p.top.position.y = .5 + k * .12; p.arr.position.y = 2.1 + k * .5; p.arr.rotation.y = wt * 2 }
  for (let f of v.flags) { let p = f.geometry.attributes.position, base = f.userData.base; for (let i = 0; i < p.count; i++) { let x = base[i * 3]; p.setZ(i, Math.sin(wt * 6 + x * 2.2 + f.userData.ph) * .15 * x / 1.6) } p.needsUpdate = true }
  for (let fn of v.anim) fn(wt, dt);
  // Concorrenti
  let me = s.runners.find(k => k.id === ctx.uid), ranks = order(s), focus = me && playing(v) ? me : ranks[0];
  let W = v.world.clientWidth, Hh = v.world.clientHeight, cam = v.camera, vec = v.tmp || (v.tmp = new T.Vector3());
  for (let k of s.runners) {
    let kv = v.runners.get(k.id); if (!kv) { kv = makeRunner(v, k.id); v.runners.set(k.id, kv) }
    let ts = lerp(k.ps, k.s, alpha), tx = lerp(k.px, k.x, alpha), tz = Math.max(0, lerp(k.pz, k.z, alpha)), mine = k.id === ctx.uid;
    if (!kv.init || mine || Math.abs(ts - kv.s) > 14) { kv.s = ts; kv.x = tx; kv.z = tz; kv.init = true }
    else { let q = 1 - Math.exp(-dt * 14); kv.s += (ts - kv.s) * q; kv.x += (tx - kv.x) * q; kv.z += (tz - kv.z) * Math.min(1, q * 1.5) }
    let w = pogoWorld(TR, kv.s, kv.x), yaw = Math.atan2(-w.tx, -w.tz), steer = steerOf(k.mask);
    kv.tx = w.tx; kv.tz = w.tz;
    // Rimbalzo continuo a terra, molla compressa mentre si carica, molla distesa in volo
    let air = kv.z > .02, chargeK = k.charge / CH_FULL, bounce = 0, squash = 1;
    if (air) { squash = 1.25; }
    else if (k.charge > 0) { squash = 1 - .55 * chargeK; bounce = 0 }
    else if (k.spin <= 0) { kv.ph += dt * (4 + k.v * .32); let b = Math.abs(Math.sin(kv.ph)); bounce = b * .32; squash = .75 + b * .35 }
    kv.squash += (squash - kv.squash) * (1 - Math.exp(-dt * 18));
    kv.spring.scale.y = kv.squash; kv.upper.position.y = .18 + .54 * kv.squash;
    let full = k.charge >= CH_FULL; kv.springM.color.set(full ? '#3dff8a' : k.charge > 0 ? '#ffb02a' : '#ffd447'); kv.springM.emissive.set(full && Math.floor(wt * 10) % 2 ? '#1a8a3a' : '#000000');
    kv.lean += ((air ? -.12 : -.06 - k.v * .006) - kv.lean) * (1 - Math.exp(-dt * 6));
    kv.tilt += (-steer * .22 - kv.tilt) * (1 - Math.exp(-dt * 8));
    if (k.spin > 0) kv.spinA += dt * 14; else { kv.spinA = ((kv.spinA % 6.283) + 6.283) % 6.283; kv.spinA = kv.spinA > 3.14 ? Math.min(6.283, kv.spinA + dt * 9) : Math.max(0, kv.spinA - dt * 9); if (kv.spinA >= 6.283) kv.spinA = 0 }
    let flip = k.jumpKind === 'mega' && air ? clamp((s.tick - k.jumpT + alpha) / 22, 0, 1) * Math.PI * 2 : 0;
    let sc = k.shrink > 0 ? .6 : 1; kv.sc = lerp(kv.sc, sc, 1 - Math.exp(-dt * 8));
    let shake = full && !air ? (Math.random() - .5) * .05 : 0;
    kv.g.position.set(w.x + shake, kv.z + bounce, w.z); kv.g.rotation.y = yaw; kv.g.scale.setScalar(kv.sc * 1.15);
    kv.body.rotation.set(kv.lean + flip, kv.spinA, kv.tilt);
    kv.g.visible = mine || !v.camInit || cam.position.distanceToSquared(kv.g.position) > 22;
    kv.ring.position.set(w.x, .07, w.z); kv.shadow.position.set(w.x, .06, w.z); let sh = clamp(1 - kv.z / 7, .3, 1); kv.shadow.scale.setScalar(sh); kv.shadow.material.opacity = .3 * sh;
    kv.aura.visible = k.star > 0 && (k.star > 30 || Math.floor(wt * 8) % 2 === 0); if (kv.aura.visible) kv.aura.material.color.setHSL((wt * 1.5) % 1, 1, .6);
    kv.shield.visible = k.shield > 0 && (k.shield > 40 || Math.floor(wt * 8) % 2 === 0); kv.shield.scale.setScalar(1 + Math.sin(wt * 6) * .03);
    kv.stars.visible = k.spin > 0; kv.stars.rotation.y = wt * 7;
    kv.ring.material.opacity = k.spin > 0 ? .3 : .85;
    let near = Math.abs(kv.s - (focus ? focus.s : 0)) < 60, rate = dt * 60;
    if (near && k.star > 0 && Math.random() < rate * .7) burst(v, w.x, 1 + Math.random(), w.z, 1, '#' + new T.Color().setHSL(Math.random(), 1, .6).getHexString(), 2, 2, .4, 1.2, 2);
    if (near && k.boost > 0 && Math.random() < rate * .6) burst(v, w.x - w.tx * .6, .4 + kv.z, w.z - w.tz * .6, 1, '#ffd36b', 1, 1, .3, 1.2, 0);
    if (near && full && !air && Math.random() < rate * .5) burst(v, w.x, .3, w.z, 1, '#7dff8a', 1.5, 3, .35, 1);
    // Eventi
    let sn = v.seen.get(k.id), lapNow = Math.floor(Math.max(0, k.s) / TR.L);
    if (sn) {
      if (k.hitT !== sn.hitT) {
        if (near) burst(v, w.x, 1.2, w.z, k.hitKind === 'block' ? 12 : 18, k.hitKind === 'block' ? '#7de3ff' : '#ffe14a', 4, 3, .6);
        if (mine) { sfx(v, k.hitKind === 'block' ? 'block' : 'hit'); v.shake = k.hitKind === 'block' ? .15 : .45; showBanner(v, (HIT_TEXT[k.hitKind] || 'Ahia!') + (k.hitBy && k.hitBy !== k.id && k.hitKind !== 'block' ? ' · ' + name(v, k.hitBy) : ''), 1500, k.hitKind === 'block' ? 'blue' : 'bad') }
        if (k.hitBy && k.hitBy !== k.id && k.hitKind !== 'block' && k.hitKind !== 'bolt') feed(v, (KIND_ICON[k.hitKind] || '💥') + ' ' + name(v, k.hitBy) + ' ha colpito ' + name(v, k.id), ctx.color(k.hitBy));
        if (k.hitBy === ctx.uid && !mine && k.hitKind !== 'block') showBanner(v, '🎯 Hai colpito ' + name(v, k.id) + '!', 1100, 'good');
      }
      if (k.jumpT !== sn.jumpT && near) { let big = k.jumpKind === 'super' || k.jumpKind === 'pad' || k.jumpKind === 'mega'; burst(v, w.x, .2, w.z, big ? 14 : 5, big ? '#fff3a0' : '#ffffff', big ? 4 : 2, 2, .45, big ? 1.4 : 1) }
      if (k.landT !== sn.landT && near) burst(v, w.x, .15, w.z, 6, v.C.id === 'ghiaccio' ? '#ffffff' : v.C.id === 'tetti' ? '#c9b8a6' : '#9be07a', 2.5, 1.5, .4, 1);
      if (k.smashT !== sn.smashT && near) { burst(v, w.x, .8, w.z, 22, THEMES[v.C.id].hurdle, 6, 5, .8, 1.8); if (mine) sfx(v, 'smash') }
      if (mine) {
        if (k.getT !== sn.getT) sfx(v, 'roll');
        if (k.item && !sn.item) sfx(v, 'got');
        if (k.useT !== sn.useT) sfx(v, { turbo: 'boost', rocket: 'rocket', shield: 'shield', bolt: '', star: 'star', mega: 'mega' }[k.useKind] ?? 'throw');
        if (k.jumpT !== sn.jumpT) { sfx(v, k.jumpKind === 'super' || k.jumpKind === 'pad' ? 'super' : k.jumpKind === 'mega' ? '' : k.jumpKind === 'mid' ? 'mid' : 'hop'); if (k.jumpKind === 'super') showBanner(v, k.combo > 1 ? '⭐ SUPER SALTO! ×' + k.combo : '⭐ SUPER SALTO!', 800, 'good'); if (k.jumpKind === 'pad') showBanner(v, '🍄 MOLLA! Super salto gratis', 800, 'good'); if (k.jumpKind === 'mega') showBanner(v, '🌀 MEGA MOLLA!', 1100, 'good') }
        if (k.landT !== sn.landT) sfx(v, 'land');
        if (full && !sn.full) sfx(v, 'full');
        if (k.useT !== sn.useT && k.useKind === 'star') showBanner(v, '⭐ STELLA! Sfondi tutto', 1300, 'good');
        if (lapNow > sn.lap && !k.finish && lapNow < laps) { sfx(v, 'lap'); showBanner(v, lapNow === laps - 1 ? '🔔 ULTIMO GIRO!' : '🏁 GIRO ' + (lapNow + 1) + '/' + laps, 1600, 'good') }
      }
      if (k.finish && !sn.finish) {
        let pos = s.runners.filter(q => q.finish && q.finish <= k.finish).length;
        feed(v, '🏁 ' + name(v, k.id) + ' arriva ' + ord(pos) + ' · ' + fmt(k.finish * DT), ctx.color(k.id));
        if (mine) { sfx(v, 'finish'); confetti(v, w.x, 6, w.z, 160); showBanner(v, '🏁 TRAGUARDO! ' + ord(pos) + ' · ' + fmt(k.finish * DT), 3500, 'good') } else if (near) confetti(v, w.x, 5, w.z, 40);
      }
    }
    v.seen.set(k.id, { hitT: k.hitT, getT: k.getT, item: k.item, useT: k.useT, jumpT: k.jumpT, landT: k.landT, smashT: k.smashT, lap: lapNow, finish: k.finish, full });
    kv.anchor = [w.x, kv.z + bounce + 3.4 * kv.sc, w.z]; kv.k = k;
  }
  // Banane e razzi
  let alive = new Set();
  for (let o of s.objs) {
    alive.add(o.id);
    let ob = v.objs.get(o.id);
    if (!ob) { ob = makeObj(v, o); v.objs.set(o.id, ob) }
    let os = o.s + (o.t === 'rocket' ? o.v * SDT * alpha : 0), w = pogoWorld(TR, os, clamp(o.x, -EDGE, EDGE));
    ob.g.position.set(w.x, .28, w.z); ob.g.rotation.y = Math.atan2(-w.tx, -w.tz);
    if (o.t === 'banana') { ob.g.rotation.y += o.id; ob.g.position.y = .3 }
    if (o.t === 'rocket') { ob.g.position.y = 1.1 + Math.sin(wt * 20 + o.id) * .05; ob.flame.scale.y = .8 + Math.random() * .6; if (Math.abs(os - (focus?.s ?? 0)) < 80 && Math.random() < dt * 40) burst(v, w.x - w.tx * .9, 1.1, w.z - w.tz * .9, 1, '#d0d0d0', .6, 1.2, .6, 2.2, -1) }
  }
  for (let [id, ob] of v.objs) if (!alive.has(id)) { v.scene.remove(ob.g); v.objs.delete(id) }
  for (let b of s.booms) {
    if (b.tick <= v.boomSeen) continue;
    let w = pogoWorld(TR, b.s, b.x);
    if (s.tick - b.tick < 20) {
      let fx = new T.Mesh(v.geo.boom, v.mat.boom.clone()); fx.position.set(w.x, 1, w.z); v.scene.add(fx); v.booms.push({ o: fx, t: 0, max: 3.5 });
      burst(v, w.x, 1, w.z, 22, '#ffb02a', 6, 5, .8, 1.6);
      let d = focus ? Math.abs(b.s - focus.s) : 999; if (d < 90) { sfx(v, 'boom'); if (d < 25) v.shake = Math.max(v.shake || 0, .3) }
    }
  }
  if (s.booms.length) v.boomSeen = Math.max(v.boomSeen, s.booms.at(-1).tick);
  for (let i = v.booms.length - 1; i >= 0; i--) { let b = v.booms[i]; b.t += dt; let e = b.t / .55; if (e >= 1) { v.scene.remove(b.o); b.o.material.dispose(); v.booms.splice(i, 1); continue } b.o.scale.setScalar(.5 + b.max * (1 - Math.pow(1 - e, 3))); b.o.material.opacity = .9 * (1 - e) }
  if (s.bolt && s.bolt.tick !== v.boltSeen) {
    if (v.boltSeen !== undefined && s.tick - s.bolt.tick < 20) {
      let fl = v.world.querySelector('#pr-flash'); fl.style.transition = 'none'; fl.style.opacity = '1'; void fl.offsetWidth; fl.style.transition = 'opacity .6s'; fl.style.opacity = '0';
      sfx(v, 'bolt'); feed(v, '⚡ ' + name(v, s.bolt.by) + ' ha usato il Fulmine!', ctx.color(s.bolt.by));
      if (s.bolt.by === ctx.uid) showBanner(v, '⚡ Fulmine! Tutti quelli davanti inciampano', 1500, 'good');
    }
    v.boltSeen = s.bolt.tick;
  } else if (v.boltSeen === undefined) v.boltSeen = s.bolt?.tick ?? null;
  updateParticles(v, dt);
  if (v.flakes) { let p = v.flakes.geometry.attributes.position, a = p.array; for (let i = 0; i < a.length; i += 3) { a[i + 1] -= 3.5 * dt * (.6 + (i % 7) * .1); a[i] += Math.sin(wt + i) * dt * .6; if (a[i + 1] < -5) a[i + 1] += 55 } p.needsUpdate = true; v.flakes.position.set(Math.round(cam.position.x / 4) * 4, 0, Math.round(cam.position.z / 4) * 4) }
  // Telecamera: dietro e un po' in alto, per vedere bene le barriere in arrivo
  let pre = now < m.startsAt, tourEnd = m.startsAt - 3200, f = focus ? v.runners.get(focus.id) : null;
  if (f) {
    let ta = Math.atan2(f.tx, f.tz);
    if (v.camA === undefined) v.camA = ta; v.camA += angDiff(ta, v.camA) * (1 - Math.exp(-dt * 4.5));
    let fx = Math.sin(v.camA), fz = Math.cos(v.camA), sp = focus.v, tall = cam.aspect < .9, dist = 6.4 + sp * .045 + (tall ? 2.4 : 0), hgt = 3.2 + sp * .02 + (tall ? 1.3 : 0);
    let fy = f.g.position.y * .45;
    let want = new T.Vector3(f.g.position.x - fx * dist, fy + hgt, f.g.position.z - fz * dist), look = new T.Vector3(f.g.position.x + fx * 7, fy + 1.2, f.g.position.z + fz * 7);
    if (pre && now < tourEnd && m.tourAt) {
      let k = clamp((now - m.tourAt) / Math.max(1, tourEnd - m.tourAt), 0, 1), e = k * k * (3 - 2 * k), a = -1.2 + e * 2.6, R2 = v.center.r;
      want.set(v.center.x + Math.cos(a) * R2 * 1.05, R2 * (.75 - .35 * e) + 20, v.center.z + Math.sin(a) * R2 * 1.05); look.set(v.center.x + (f.g.position.x - v.center.x) * e * .6, 0, v.center.z + (f.g.position.z - v.center.z) * e * .6);
      v.camInit = false; v.camBlend = 0;
    }
    if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = !pre || now >= tourEnd }
    else { v.camBlend = Math.min(1, (v.camBlend ?? 1) + dt * .7); let q = 1 - Math.exp(-dt * (2 + 8 * v.camBlend * v.camBlend)); cam.position.lerp(want, q); v.look.lerp(look, Math.min(1, q * 1.4)) }
    if (cam.position.y < .8) cam.position.y = .8;
    if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .6; cam.position.y += (Math.random() - .5) * v.shake * .4 }
    cam.lookAt(v.look);
    let fov = (v.baseFov || 62) + (focus.boost > 0 ? 8 : 0); cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 5)); cam.updateProjectionMatrix();
    let sd = v.sunDir; v.sun.position.set(f.g.position.x + sd.x * 90, sd.y * 90, f.g.position.z + sd.z * 90); v.sun.target.position.copy(f.g.position);
  }
  v.sky.position.copy(cam.position);
  // Etichette proiettate dopo aver mosso la telecamera (non sopra di te: per te c'è l'indicatore della molla)
  cam.updateMatrixWorld();
  for (let [id, kv] of v.runners) {
    let k = kv.k; if (!k || !kv.anchor) continue;
    let mine = id === ctx.uid; vec.set(...kv.anchor).project(cam);
    let px = (vec.x * .5 + .5) * W, py = (-vec.y * .5 + .5) * Hh, inView = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1;
    let vis = inView && cam.position.distanceToSquared(kv.g.position) < 70 * 70 && !(mine && playing(v));
    kv.label.style.display = vis ? 'flex' : 'none';
    if (vis) { kv.label.style.transform = `translate(${px}px,${py}px) translate(-50%,-100%)`; let rk = ranks.indexOf(k) + 1, tag = k.finish ? '🏁' : k.spin > 0 ? '💫' : k.shield > 0 ? '🛡️' : ord(rk); if (kv.tagT !== tag) { kv.tagT = tag; kv.tag.textContent = tag } }
    if (mine) v.gaugePos = inView ? [px, py] : null;
  }
  hud(v, s, now);
  // Ronzio della molla mentre carichi
  let au = v.audio; if (au?.charge && au.ctx.state === 'running') { let c = au.charge, t = au.ctx.currentTime, on = !!me && playing(v) && me.charge > 0 && !recap; c.gain.gain.setTargetAtTime(on ? sfxVolume() * .05 : 0, t, .04); c.o.frequency.setTargetAtTime(160 + (me?.charge || 0) * 30, t, .03) }
  v.renderer.render(v.scene, cam);
}
function makeObj(v, o) {
  let T = v.T, G = v.geo, Mt = v.mat, g = new T.Group(), ob = { g };
  const p = (geo, mat, x, y, z) => { let m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m };
  if (o.t === 'banana') { let b = p(G.banana, Mt.banana, 0, 0, 0); b.rotation.x = -Math.PI / 2; b.scale.setScalar(1.35); p(G.stem, Mt.stem, .45, .05, 0).rotation.z = 1.2 }
  if (o.t === 'rocket') { let b = p(G.rocket, Mt.rocket, 0, 0, 0); b.rotation.x = Math.PI / 2; let n = p(G.nose, Mt.white, 0, 0, -.82); n.rotation.x = -Math.PI / 2; for (let i = 0; i < 3; i++) { let f = p(G.fin, Mt.white, Math.cos(i * 2.1) * .24, Math.sin(i * 2.1) * .24, .48); f.rotation.z = i * 2.1 } ob.flame = p(G.flame, Mt.flame, 0, 0, 1); ob.flame.rotation.x = -Math.PI / 2; g.scale.setScalar(1.25) }
  v.scene.add(g); return ob;
}
function showBanner(v, text, ms, kind) {
  let b = v.world.querySelector('#pr-banner'); if (!b) return;
  b.textContent = text; b.className = 'pr-banner' + (kind ? ' ' + kind : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + RECAP, medal = ['🥇', '🥈', '🥉'];
  v.world.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">GARA TERMINATA · ${esc(v.C.icon + ' ' + v.C.name)}</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? fmt(x.time) : 'Giro ' + (x.lap || 1) + ' · ' + Math.round((x.progress || 0) * 100) + '%'} · ⭐${x.perfect || 0}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.world.append(el); sfx(v, 'finish');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

function hud(v, s, now) {
  let r = v.r, ctx = v.ctx, m = r.mini, laps = m.pogoLaps || LAPS, root = v.world.closest('.pr-wrap') || v.world, q = sel => root.querySelector(sel), TR = v.track;
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let me = s.runners.find(k => k.id === ctx.uid), started = now >= m.startsAt, ranks = order(s), focus = me && playing(v) ? me : ranks[0];
  set('#pr-clock', me?.finish ? fmt(me.finish * DT) : fmt(started ? Math.min(POGO_MS, now - m.startsAt) : 0));
  set('#pr-note', m.stage === 'pogoRecap' ? 'GARA CONCLUSA' : me?.finish ? 'ARRIVATO!' : started ? 'IN GARA' : 'PARTENZA TRA ' + Math.max(0, Math.ceil((m.startsAt - now) / 1000)) + ' s');
  let left = (m.startsAt - now) / 1000, cnt = q('#pr-count');
  if (cnt) { let show = left > -.8 && left <= 3.2; cnt.style.display = show ? 'grid' : 'none'; let txt = left > 0 ? String(Math.ceil(left)) : 'VIA!', sp = cnt.querySelector('span'); if (sp.textContent !== txt) { sp.textContent = txt; sp.className = left > 0 ? '' : 'go'; if (show) sfx(v, left > 0 ? 'count' : 'go') } }
  if (v.lights) { let lit = left > 3 ? 0 : left > 0 ? clamp(Math.ceil((3 - left) / .6), 0, 5) : 6; v.lights.forEach((l, i) => l.material.color.set(lit === 6 ? '#3dff6a' : i < lit ? '#ff2a2a' : '#331111')) }
  let tour = q('#pr-tour'); if (tour) tour.style.display = left > 3.2 ? 'block' : 'none';
  // Spiegazione dei comandi: durante il conto alla rovescia e nei primi secondi
  let tip = q('#pr-tip'); if (tip) { let showTip = playing(v) && m.stage === 'pogoRace' && left <= 3.4 && left > -5 && !(me && me.supers > 0); tip.style.display = showTip ? 'block' : 'none' }
  if (focus) {
    set('#pr-pos', ranks.indexOf(focus) + 1); set('#pr-of', '/' + s.runners.length);
    let lap = Math.min(laps, Math.floor(Math.max(0, focus.s) / TR.L) + 1); set('#pr-lap', (focus.finish ? laps : lap) + '/' + laps); q('#pr-lapchip')?.classList.toggle('final', lap === laps && !focus.finish && started);
  }
  if (me) {
    let box = q('#pr-item');
    if (me.roll > 0) { let i = Math.floor(now / 90) % ITEM_IDS.length; set('#pr-item-ico', POGO_ITEMS[ITEM_IDS[i]].icon); set('#pr-item-name', '…'); box.classList.add('rolling'); box.classList.remove('ready') }
    else if (me.item) { let it = POGO_ITEMS[me.item]; set('#pr-item-ico', it.icon); set('#pr-item-name', it.name.toUpperCase()); box.classList.remove('rolling'); box.classList.add('ready') }
    else { set('#pr-item-ico', '　'); set('#pr-item-name', 'NESSUN OGGETTO'); box.classList.remove('rolling', 'ready') }
    let ib = q('#pr-b-item'); if (ib) ib.disabled = !racing(v) || !me.item || me.roll > 0;
    set('#pr-b-item-ico', me.item && me.roll <= 0 ? POGO_ITEMS[me.item].icon : '❓');
    let warn = q('#pr-warn'), inc = !me.finish && s.objs.some(o => o.t === 'rocket' && o.target === me.id);
    if (warn) warn.style.display = inc ? 'block' : 'none';
    // Molla: barra grande, anello sul pulsante e indicatore sopra il personaggio
    let c = me.charge, full = c >= CH_FULL, fill = full ? 1 : c / CH_FULL * SUPER_FILL, air = me.z > 0;
    let meter = q('#pr-meter'); if (meter) { meter.classList.toggle('full', full); q('#pr-fill').style.width = (fill * 100).toFixed(1) + '%' }
    set('#pr-meter-t', !started ? 'TIENI PREMUTO SALTA PER CARICARE' : me.finish ? '🏁 ARRIVATO!' : me.spin > 0 ? '💫 RIALZATI…' : full ? '⭐ PRONTO! LASCIA ORA = SUPER SALTO' : c > 3 ? 'CARICA… ASPETTA IL VERDE' : c > 0 ? 'CONTINUA A TENERE PREMUTO…' : air ? 'IN VOLO!' : 'TOCCA = SALTINO · TIENI = SUPER SALTO');
    let jb = q('#pr-b-jump'); if (jb) { jb.style.setProperty('--p', fill.toFixed(3)); jb.classList.toggle('full', full) }
    set('#pr-b-jump-t', full ? 'LASCIA!' : c > 0 ? 'CARICA' : 'SALTA');
    let gauge = q('#pr-gauge');
    if (gauge) {
      let show = playing(v) && c > 0 && v.gaugePos && !me.finish;
      gauge.style.display = show ? 'grid' : 'none';
      if (show) { gauge.style.transform = `translate(${v.gaugePos[0]}px,${v.gaugePos[1]}px) translate(-50%,-100%)`; gauge.style.setProperty('--p', fill.toFixed(3)); gauge.classList.toggle('full', full); set('#pr-gauge-t', full ? 'LASCIA!' : Math.round(fill * 100) + '%') }
    }
  }
  if (now - v.hudAt > 150) {
    v.hudAt = now;
    let list = q('#pr-ranks');
    if (list) {
      let html = ranks.map((k, i) => `<div class="pr-rank ${k.id === ctx.uid ? 'me' : ''}"><span>${i + 1}°</span><i class="pr-dot" style="--ink:${ctx.color(k.id)}"></i><b>${esc(r.players[k.id]?.name || 'Concorrente')}${k.id === ctx.uid ? ' (tu)' : ''}</b><small>${k.finish ? '🏁 ' + fmt(k.finish * DT) : (k.item ? POGO_ITEMS[k.item].icon + ' ' : '') + 'Giro ' + Math.min(laps, Math.floor(Math.max(0, k.s) / TR.L) + 1) + '/' + laps}</small></div>`).join('');
      if (list._h !== html) { list._h = html; list.innerHTML = html }
    }
  }
  if (v.mapCtx && now - v.mapAt > 90) {
    v.mapAt = now; let g = v.mapCtx; g.clearRect(0, 0, 240, 240);
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 15; g.stroke(v.mapPath); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 9; g.stroke(v.mapPath);
    let st = pogoWorld(TR, 0, 0), [sx, sy] = v.mapF(st.x, st.z); g.fillStyle = '#111'; g.fillRect(sx - 6, sy - 6, 12, 12); g.fillStyle = '#fff'; g.fillRect(sx - 6, sy - 6, 6, 6); g.fillRect(sx, sy, 6, 6);
    for (let h of TR.hurdles) { let w = pogoWorld(TR, h.s, (h.x0 + h.x1) / 2), [x, y] = v.mapF(w.x, w.z); g.fillStyle = '#ff5a5a'; g.fillRect(x - 3, y - 3, 6, 6) }
    for (let k of [...s.runners].reverse()) { let w = pogoWorld(TR, k.s, k.x), [x, y] = v.mapF(w.x, w.z), mine = k.id === ctx.uid; g.beginPath(); g.arc(x, y, mine ? 9 : 6.5, 0, 7); g.fillStyle = ctx.color(k.id); g.fill(); g.lineWidth = mine ? 3.5 : 2; g.strokeStyle = mine ? '#fff' : '#10131f'; g.stroke() }
  }
}
