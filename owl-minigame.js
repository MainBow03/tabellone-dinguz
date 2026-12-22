// Star Party · Uno, due, tre, stella!
// Il gufo gigante canta "Uno, due, tre..." voltato di spalle: tutti corrono verso di lui. Su "STELLA!" si gira e
// chi si muove ancora mentre guarda (o cade in acqua) torna alla partenza. A ogni round chi arriva ultimo perde e
// va in panchina; si prosegue su un percorso nuovo (10 in tutto) finché ne resta uno. Più giocatori ci sono, più
// il percorso è corto. Ogni round ha un timer: chi non arriva in tempo va in panchina, anche se sono in tanti.
// Simulazione deterministica a passo fisso (50 ms), identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria di sistema). I comandi viaggiano come quelli di Ruba Corona (crownKey /
// crownInputs, azione crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad } from './touch-pad.js?v=3';

export const OWL_MS = 330000;
export const OWL_DT = 50;
const DT = OWL_DT, TICKS = OWL_MS / DT, SUB = 2, SDT = DT / 1000 / SUB;
const TOUR = 7600, GRACE = 4000, END_SHOW = 3200;
const RUN = 5.6, R = .42, ACC = 46, ICE_ACC = 11, MOVE_EPS = .55, BOOST_V = 11, BOOST_T = 14;
const TURN_T = 12, CAUGHT_T = 18, INTRO_FIRST = 8, INTRO_T = 62, OUTRO_T = 66;
const START_Z = 1.6, BACK_Z = 3.4, ARRIVE_Z = 2.4;
const check = (v, msg) => { if (!v) throw Error(msg) };

// Più concorrenti = percorso più corto, così la partita non diventa infinita.
export const owlLength = n => Math.round((32 + (8 - Math.max(2, Math.min(8, n))) * 7.5) * 10) / 10;
// Timer del round: circa 5 volte il tempo di corsa pura, più 10 secondi.
export const owlLimit = L => Math.round(L / RUN * 5 * 1000 / DT) + 200;

// ---------------------------------------------------------------------------------------------
// I 10 percorsi. Posizioni: x in metri (0 = centro), f = frazione del percorso (0 partenza, 1 gufo).
// box/post = ostacoli solidi · bush = cespuglio/ombrellone (ti nasconde, rallenta) · mud = fango/sabbia (k)
// ice = ghiaccio (scivoli!) · water = acqua o buca (ci cadi: torni alla partenza) · belt = nastro che ti spinge
// boost = pedana turbo (scatto in avanti: attento se il gufo si gira!)
// ---------------------------------------------------------------------------------------------
const river = (f, d, W, gaps) => { let out = [], a = -W / 2 - .5; for (let [g0, g1] of [...gaps, [W / 2 + .5, W / 2 + .5]]) { if (g0 > a) out.push({ t: 'water', x: (a + g0) / 2, f, w: g0 - a, d }); a = g1 } return out };
export const OWL_COURSES = [
  { id: 'meadow', name: 'Prato dei Girasoli', icon: '🌻', W: 12, items: [
    ...[[-3, .14], [2.6, .2], [-.4, .3], [4, .38], [-4, .45], [1.2, .52], [-2, .62], [3.6, .7], [.2, .8], [-3.6, .87], [2.4, .92]].map(([x, f]) => ({ t: 'post', x, f, r: .55 })),
    ...[[.4, .23, 1.4], [-4.3, .58], [4.3, .48], [1.6, .74], [-1.6, .9]].map(([x, f, r]) => ({ t: 'bush', x, f, r: r || 1.25 }))] },
  { id: 'pond', name: 'Ponti del Laghetto', icon: '🦆', W: 12, items: [
    ...river(.2, 3.4, 12, [[-5, -3], [1, 3]]), ...river(.42, 3.4, 12, [[-1.1, 1.1]]), ...river(.64, 3.4, 12, [[-5.6, -3.6], [3.4, 5.4]]), ...river(.86, 3.4, 12, [[-2.6, -.4]]),
    ...[[-4.6, .3], [4.6, .53], [0, .75], [4.4, .95]].map(([x, f]) => ({ t: 'bush', x, f, r: 1.1 }))] },
  { id: 'ice', name: 'Lago Ghiacciato', icon: '❄️', W: 12, items: [
    { t: 'ice', x: 0, f: .25, w: 12, d: .14 }, { t: 'ice', x: -2, f: .55, w: 8, d: .12 }, { t: 'ice', x: 2.5, f: .8, w: 7, d: .11 },
    ...[[-3, .14], [3, .3], [0, .45], [4, .62], [-4.2, .7], [-1, .88]].map(([x, f]) => ({ t: 'post', x, f, r: .6 })),
    { t: 'box', x: -3.5, f: .38, w: 4, d: 1 }, { t: 'box', x: 3.6, f: .7, w: 3.6, d: 1 },
    ...[[4.4, .45], [-4.4, .92]].map(([x, f]) => ({ t: 'bush', x, f, r: 1.1 }))] },
  { id: 'swamp', name: 'Palude Melmosa', icon: '🐸', W: 12, items: [
    { t: 'mud', x: 2, f: .2, w: 8, d: .12, k: .42 }, { t: 'mud', x: -2.2, f: .42, w: 7.6, d: .13, k: .42 }, { t: 'mud', x: 1.6, f: .66, w: 8.8, d: .12, k: .42 }, { t: 'mud', x: -1, f: .88, w: 10, d: .09, k: .42 },
    ...[[-4.4, .2], [4.5, .42], [-4.6, .66], [4.6, .78], [0, .32], [-3, .55]].map(([x, f]) => ({ t: 'bush', x, f, r: 1.15 })),
    ...[[3.5, .3], [-3.5, .76]].map(([x, f]) => ({ t: 'post', x, f, r: .5 }))] },
  { id: 'hedge', name: 'Labirinto di Siepi', icon: '🌳', W: 12, items: [
    { t: 'box', x: -2, f: .15, w: 8, d: 1 }, { t: 'box', x: 2, f: .3, w: 8, d: 1 }, { t: 'box', x: -2.4, f: .46, w: 7.2, d: 1 },
    { t: 'box', x: 2.4, f: .62, w: 7.2, d: 1 }, { t: 'box', x: -2, f: .78, w: 8, d: 1 }, { t: 'box', x: 2.6, f: .92, w: 6.8, d: 1 },
    ...[[4.6, .22], [-4.6, .38], [4.6, .54], [-4.6, .7], [4.6, .85]].map(([x, f]) => ({ t: 'bush', x, f, r: 1 }))] },
  { id: 'factory', name: 'Fabbrica dei Nastri', icon: '🏭', W: 12, items: [
    { t: 'belt', x: 0, f: .22, w: 12, d: .08, px: 0, pz: 1.3 }, { t: 'belt', x: 0, f: .52, w: 12, d: .09, px: 0, pz: 1.5 }, { t: 'belt', x: 0, f: .8, w: 12, d: .08, px: 0, pz: 1.3 },
    { t: 'belt', x: -3, f: .37, w: 6, d: .07, px: 1.8, pz: 0 }, { t: 'belt', x: 3, f: .66, w: 6, d: .07, px: -1.8, pz: 0 },
    ...[[-4.2, .1], [3.8, .3], [-.8, .44], [4.2, .6], [-3.8, .72], [1, .92]].map(([x, f]) => ({ t: 'box', x, f, w: 1.6, d: 1.6 }))] },
  { id: 'mushroom', name: 'Viale dei Funghi Turbo', icon: '🍄', W: 12, items: [
    ...[[-3, .16], [3, .32], [0, .48], [-3.4, .64], [3.2, .8]].map(([x, f]) => ({ t: 'boost', x, f, w: 2.2, d: 2.2 })),
    ...[[0, .24], [-4.4, .38], [4.2, .5], [1.4, .62], [-1.6, .74], [4.4, .9], [-4, .93]].map(([x, f]) => ({ t: 'post', x, f, r: .75 })),
    ...[[4.5, .14], [-4.5, .55]].map(([x, f]) => ({ t: 'bush', x, f, r: 1.1 }))] },
  { id: 'canyon', name: 'Canyon dei Cactus', icon: '🌵', W: 12, items: [
    { t: 'box', x: -4.2, f: .2, w: 3.6, d: 3 }, { t: 'box', x: 4.2, f: .2, w: 3.6, d: 3 },
    { t: 'box', x: -3.4, f: .45, w: 5.2, d: 3 }, { t: 'box', x: 4.6, f: .45, w: 2.8, d: 3 },
    { t: 'box', x: -4.6, f: .7, w: 2.8, d: 3 }, { t: 'box', x: 3.4, f: .7, w: 5.2, d: 3 },
    ...[[0, .1], [-1.5, .32], [2, .58], [-.6, .84], [3.6, .92]].map(([x, f]) => ({ t: 'post', x, f, r: .5 })),
    ...[[2.6, .33], [-2.4, .58], [0, .95]].map(([x, f]) => ({ t: 'bush', x, f, r: 1 }))] },
  { id: 'beach', name: 'Spiaggia degli Ombrelloni', icon: '🏖️', W: 12, items: [
    { t: 'mud', x: 0, f: .3, w: 12, d: .12, k: .62 }, { t: 'mud', x: 0, f: .72, w: 12, d: .12, k: .62 },
    { t: 'water', x: -2.8, f: .17, w: 4.4, d: 3 }, { t: 'water', x: 3.4, f: .46, w: 4, d: 3.2 }, { t: 'water', x: -3, f: .6, w: 4.6, d: 3 }, { t: 'water', x: 1.6, f: .88, w: 4.4, d: 3 },
    ...[[2.6, .22], [-1, .38], [-4.3, .48], [1.4, .66], [-3.8, .8], [4.4, .76]].map(([x, f]) => ({ t: 'bush', x, f, r: 1.3, look: 'umbrella' }))] },
  { id: 'statues', name: 'Giardino delle Statue', icon: '🗿', W: 12, items: [
    ...[[-4, .12], [-1.4, .2], [1.8, .14], [4.4, .24], [0, .36], [-3.2, .42], [3, .48], [-.8, .58], [2, .7], [-4.2, .68], [4.4, .8], [-2, .86], [.6, .92]].map(([x, f]) => ({ t: 'post', x, f, r: .6 })),
    { t: 'water', x: 2, f: .28, w: 3, d: 2.4, look: 'pit' }, { t: 'water', x: -2.4, f: .52, w: 3.2, d: 2.4, look: 'pit' }, { t: 'water', x: 3.4, f: .62, w: 3, d: 2.4, look: 'pit' }, { t: 'water', x: -1, f: .76, w: 3.4, d: 2.2, look: 'pit' },
    ...[[-4.6, .3], [4.6, .4], [4.6, .92]].map(([x, f]) => ({ t: 'bush', x, f, r: 1 }))] },
];

// Geometria del percorso per una certa lunghezza: d (profondità) < 1 è una frazione di L, altrimenti metri.
const geoCache = new Map();
export function owlGeo(ci, L) {
  let key = ci + ':' + L, g = geoCache.get(key); if (g) return g;
  let c = OWL_COURSES[ci], items = c.items.map(it => {
    let z = -it.f * L, d = it.d == null ? 0 : it.d < 1 ? it.d * L : it.d;
    return { ...it, z, d, x0: it.x - (it.w || 0) / 2, x1: it.x + (it.w || 0) / 2, z0: z - d / 2, z1: z + d / 2 };
  });
  g = { ci, L, W: c.W, hw: c.W / 2, items, solid: items.filter(i => i.t === 'box' || i.t === 'post'), zones: items.filter(i => !['box', 'post'].includes(i.t)) };
  if (geoCache.size > 40) geoCache.clear(); geoCache.set(key, g); return g;
}
const inRect = (it, x, z, pad = 0) => x >= it.x0 - pad && x <= it.x1 + pad && z >= it.z0 - pad && z <= it.z1 + pad;
function surface(g, x, z) {
  let o = { k: 1, ice: false, hide: false, haz: false, bx: 0, bz: 0, boost: false };
  for (let it of g.zones) {
    if (it.t === 'bush') { let dx = x - it.x, dz = z - it.z; if (dx * dx + dz * dz < it.r * it.r) { o.hide = true; o.k = Math.min(o.k, .62) } }
    else if (!inRect(it, x, z)) continue;
    else if (it.t === 'mud') o.k = Math.min(o.k, it.k || .45);
    else if (it.t === 'ice') o.ice = true;
    else if (it.t === 'water') o.haz = true;
    else if (it.t === 'belt') { o.bx += it.px; o.bz += it.pz }
    else if (it.t === 'boost') o.boost = true;
  }
  return o;
}
function solidHit(g, x, z, rad) {
  if (x < -g.hw + rad || x > g.hw - rad) return true;
  for (let it of g.solid) {
    if (it.t === 'post') { let dx = x - it.x, dz = z - it.z, rr = it.r + rad; if (dx * dx + dz * dz < rr * rr) return true }
    else if (inRect(it, x, z, rad)) return true;
  }
  return false;
}
function collide(g, p) {
  let hw = g.hw - R; if (p.x < -hw) { p.x = -hw; if (p.vx < 0) p.vx = 0 } if (p.x > hw) { p.x = hw; if (p.vx > 0) p.vx = 0 }
  if (p.z > BACK_Z) { p.z = BACK_Z; if (p.vz > 0) p.vz = 0 }
  for (let it of g.solid) {
    if (it.t === 'post') {
      let dx = p.x - it.x, dz = p.z - it.z, rr = it.r + R, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue; let d = Math.sqrt(d2) || .001; if (d2 < 1e-6) { dx = .001; dz = .001 }
      let nx = dx / d, nz = dz / d; p.x = it.x + nx * rr; p.z = it.z + nz * rr; let vn = p.vx * nx + p.vz * nz; if (vn < 0) { p.vx -= vn * nx; p.vz -= vn * nz }
    } else {
      let cx = p.x < it.x0 ? it.x0 : p.x > it.x1 ? it.x1 : p.x, cz = p.z < it.z0 ? it.z0 : p.z > it.z1 ? it.z1 : p.z, dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-8) { let d = Math.sqrt(d2), nx = dx / d, nz = dz / d; p.x = cx + nx * R; p.z = cz + nz * R; let vn = p.vx * nx + p.vz * nz; if (vn < 0) { p.vx -= vn * nx; p.vz -= vn * nz } }
      else { // dentro il rettangolo: esce dal lato più vicino
        let l = p.x - it.x0, rr = it.x1 - p.x, b = p.z - it.z0, f = it.z1 - p.z, m = Math.min(l, rr, b, f);
        if (m === l) { p.x = it.x0 - R; p.vx = Math.min(0, p.vx) } else if (m === rr) { p.x = it.x1 + R; p.vx = Math.max(0, p.vx) } else if (m === b) { p.z = it.z0 - R; p.vz = Math.min(0, p.vz) } else { p.z = it.z1 + R; p.vz = Math.max(0, p.vz) }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Matematica deterministica
// ---------------------------------------------------------------------------------------------
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
// 16 direzioni (0 = verso -Z, cioè verso il gufo), in senso orario visto dall'alto.
const S1 = .3826834323650898, C1 = .9238795325112867, S2 = .7071067811865476;
const DIRS = [[0, -1], [S1, -C1], [S2, -S2], [C1, -S1], [1, 0], [C1, S1], [S2, S2], [S1, C1], [0, 1], [-S1, C1], [-S2, S2], [-C1, S1], [-1, 0], [-C1, -S1], [-S2, -S2], [-S1, -C1]];
const SPEEDS = [0, .4, .7, 1];
// Maschera: bit 0-3 direzione, bit 4-5 intensità.
export const owlValidMask = m => Number.isInteger(m) && m >= 0 && m <= 63;
export function owlMaskFor(vx, vz) {
  let len = Math.sqrt(vx * vx + vz * vz), lvl = len >= RUN * .85 ? 3 : len >= RUN * .55 ? 2 : len >= RUN * .12 ? 1 : 0, best = 0, bd = -9;
  if (lvl) for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * vx + DIRS[i][1] * vz; if (d > bd) { bd = d; best = i } }
  return lvl ? best | lvl << 4 : 0;
}

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.owlIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash((r.mini.crownKey || 'x') + '|' + id);
  let skill = clampN(r.players[id]?.cpuSkill ?? (.45 + .4 * unit(base) + .2 * (unit(seed) - .5)), .3, .97);
  return { seed, skill, mul: .86 + .12 * skill };
}
function slot(s, p) { let n = s.players.length, hw = s.geo.hw - .9; return n === 1 ? 0 : -hw + p.i * (2 * hw) / (n - 1) }
function placeAtStart(s, p) { p.x = p.px = slot(s, p); p.z = p.pz = START_Z; p.vx = p.vz = 0; p.boost = 0; p.boostCd = 0; p.hid = false }
function setupRound(s) {
  s.geo = owlGeo(s.courses[(s.round - 1) % s.courses.length], s.L); s.ci = s.geo.ci;
  s.ph = 'intro'; s.phT = s.tick; s.phLen = s.round === 1 ? INTRO_FIRST : INTRO_T; s.rT = 0; s.lim = owlLimit(s.L); s.arr = 0; s.loser = []; s.bench = false; s.chant = [];
  for (let p of s.players) { p.fin = 0; p.caught = 0; p.kind = ''; p.roundCaught = 0; p.best = s.L; if (!p.out) placeAtStart(s, p); else { p.vx = p.vz = 0 } }
}
function initial(r) {
  let list = ids(r), n = list.length, seed = hash(r.mini.crownKey || 'x'), order = OWL_COURSES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { let j = Math.floor(roll(seed, 77, i) * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, round: 1, L: owlLength(n), courses: order, ph: 'intro', phT: 0, phLen: 0, fakeAt: -1 };
  s.players = list.map((id, i) => {
    let pr = profile(r, id);
    return { id, i, x: 0, z: START_Z, px: 0, pz: START_Z, vx: 0, vz: 0, mask: 0, prev: 0, cpu: false, out: 0, bench: false, fin: 0, finN: 0, caught: 0, kind: '', boost: 0, boostCd: 0, hid: false,
      left: 0, best: 0, caughtN: 0, falls: 0, clean: 0, arrivals: 0, roundCaught: 0,
      skill: pr.skill, mul: pr.mul, seed: pr.seed, tx: null, side: 0, stuckZ: 9, stuckT: 0, react: 0, slowIce: false };
  });
  setupRound(s);
  return s;
}
function ev(s, k, p, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', x: p?.x ?? 0, z: p?.z ?? 0, ...extra }); if (s.ev.length > 60) s.ev.splice(0, s.ev.length - 60) }
const racers = s => s.players.filter(p => !p.out && !p.fin);
function startGreen(s, t) {
  let k = s.rT++, first = k === 0, G = (first ? 40 : 24) + Math.floor(roll(s.seed, s.round * 131 + k, 1) * (first ? 30 : 62));
  // Il canto: UNO, DUE, TRE a ritmo variabile, poi STELLA (= fine del verde).
  let w = [.6 + roll(s.seed, s.round * 131 + k, 2), .6 + roll(s.seed, s.round * 131 + k, 3), .6 + roll(s.seed, s.round * 131 + k, 4), .35 + roll(s.seed, s.round * 131 + k, 5) * .8], sum = w[0] + w[1] + w[2] + w[3];
  s.chant = [0, Math.round(w[0] / sum * G), Math.round((w[0] + w[1]) / sum * G)];
  s.ph = 'green'; s.phT = t; s.phLen = G; if (first) s.raceT = t;
  s.fakeAt = !first && roll(s.seed, s.round * 131 + k, 6) < .3 ? Math.floor(G * (.3 + roll(s.seed, s.round * 131 + k, 7) * .4)) : -1;
  ev(s, 'green', null, { round: s.round });
}
function surf(s, p) { return surface(s.geo, p.x, p.z) }
function move(s, p, su) {
  let lvl = p.mask >> 4 & 3, dir = DIRS[p.mask & 15], tx = 0, tz = 0, acc = su.ice ? ICE_ACC : ACC;
  if (p.boost > 0) { let l = lvl ? dir : [0, -1]; tx = l[0] * BOOST_V * .35; tz = -BOOST_V; acc = ACC * 1.4 }
  else if (lvl) { let sp = RUN * SPEEDS[lvl] * (p.cpu ? p.mul : 1) * su.k; tx = dir[0] * sp; tz = dir[1] * sp }
  let lim = acc * SDT, ax = tx - p.vx, az = tz - p.vz, al = Math.sqrt(ax * ax + az * az);
  if (al > lim) { ax = ax / al * lim; az = az / al * lim } p.vx += ax; p.vz += az;
  p.x += (p.vx + su.bx) * SDT; p.z += (p.vz + su.bz) * SDT;
  collide(s.geo, p);
}
function eliminate(s, p, kind) { p.out = s.round; p.kind = kind; p.left = Math.round(Math.max(0, p.z + s.L) * 10) / 10; p.vx = p.vz = 0; p.boost = 0 }
function endRound(s, t, why) {
  let rs = racers(s), arrived = s.players.filter(p => !p.out && p.fin);
  if (why === 'timer') { for (let p of rs) eliminate(s, p, 'bench'); s.bench = true }
  else for (let p of rs) eliminate(s, p, 'last');
  s.loser = rs.map(p => p.id);
  s.ph = 'outro'; s.phT = t; s.phLen = OUTRO_T;
  ev(s, 'roundEnd', null, { ids: s.loser.slice(), why, round: s.round, safe: arrived.length });
}
function step(r, s, maps) {
  let t = ++s.tick, P = s.players, dur = t - s.phT;
  for (let p of P) {
    p.px = p.x; p.pz = p.z; p.cpu = cpuAt(r, p.id, t); p.prev = p.mask;
    if (p.out || p.fin) { p.mask = 0; continue }
    if (p.cpu) p.mask = cpuMask(s, p);
    else { let m = maps.get(p.id)?.get(t); if (m !== undefined) p.mask = m }
  }
  // Fasi del gufo.
  if (s.ph === 'intro' && dur >= s.phLen) startGreen(s, t);
  else if (s.ph === 'green' && dur === s.fakeAt) ev(s, 'fake', null);
  else if (s.ph === 'green' && dur >= s.phLen) { s.ph = 'turn'; s.phT = t; s.phLen = TURN_T; ev(s, 'stella', null, { round: s.round }) }
  else if (s.ph === 'turn' && dur >= s.phLen) { s.ph = 'watch'; s.phT = t; s.phLen = 30 + Math.floor(roll(s.seed, s.round * 131 + s.rT, 9) * 36); ev(s, 'watch', null) }
  else if (s.ph === 'watch' && dur >= s.phLen) startGreen(s, t);
  else if (s.ph === 'outro' && dur >= s.phLen) {
    let left = P.filter(p => !p.out);
    if (left.length <= 1 || s.round >= 40) { s.end = t; s.ph = 'end'; ev(s, 'win', left[0] || null, { round: s.round }) }
    else { s.round++; setupRound(s); ev(s, 'round', null, { round: s.round, ci: s.ci }) }
  }
  let moving = ['green', 'turn', 'watch'].includes(s.ph);
  let live = P.filter(p => !p.out && !p.fin);
  if (moving) {
    for (let k = 0; k < SUB; k++) {
      for (let p of live) {
        if (p.caught > 0) { p.vx = p.vz = 0; continue }
        let su = surf(s, p);
        if (su.boost && p.boostCd <= 0 && p.boost <= 0) { p.boost = BOOST_T; p.boostCd = BOOST_T + 16; ev(s, 'boost', p) }
        move(s, p, su);
      }
      for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
        let p = live[a], q = live[b]; if (p.caught > 0 || q.caught > 0) continue;
        let dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz, mn = 2 * R;
        if (d2 >= mn * mn) continue;
        let d = Math.sqrt(d2); if (d < 1e-5) { dx = (b - a) * .01 + .01; dz = .01; d = Math.sqrt(dx * dx + dz * dz) }
        let o = (mn - d) / d / 2; p.x -= dx * o; p.z -= dz * o; q.x += dx * o; q.z += dz * o;
      }
    }
    for (let p of live) {
      if (p.boost > 0) p.boost--; if (p.boostCd > 0) p.boostCd--;
      if (p.caught > 0) { if (--p.caught === 0) { placeAtStart(s, p); ev(s, 'respawn', p) } continue }
      collide(s.geo, p);
      let su = surf(s, p); p.hid = su.hide;
      p.best = Math.min(p.best, Math.max(0, p.z + s.L));
      if (su.haz) { p.caught = CAUGHT_T; p.ck = 'fall'; p.falls++; p.roundCaught++; p.vx = p.vz = 0; p.boost = 0; ev(s, 'splash', p, { look: s.geo.zones.find(it => it.t === 'water' && inRect(it, p.x, p.z))?.look || 'water' }); continue }
      // Il gufo guarda: chi si muove (e non è nascosto) torna alla partenza.
      if (s.ph === 'watch' && !p.hid) {
        let sp = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
        if (sp > MOVE_EPS) { p.caught = CAUGHT_T; p.ck = 'seen'; p.caughtN++; p.roundCaught++; p.boost = 0; ev(s, 'caught', p, { sp: Math.round(sp * 10) / 10 }); p.vx = p.vz = 0; continue }
      }
      if (p.z <= -s.L) {
        p.fin = s.round; p.finN = ++s.arr; p.arrivals++; if (!p.roundCaught) p.clean++;
        p.vx = p.vz = 0; p.boost = 0; ev(s, 'arrive', p, { n: p.finN });
      }
    }
    // Fine del round: resta un solo concorrente in corsa (o nessuno: arrivi nello stesso istante).
    let rs = racers(s), alive = P.filter(p => !p.out);
    if (rs.length === 0 && alive.length) {
      let same = alive.filter(p => p.fin && p.finN === s.arr), worst = same.sort((a, b) => b.pz - a.pz || b.i - a.i)[0];
      if (worst && alive.length > 1) { worst.fin = 0; worst.arrivals--; s.arr--; if (!worst.roundCaught) worst.clean--; worst.z = -s.L + .05 }
    }
    rs = racers(s);
    if (s.arr > 0 && rs.length <= 1) endRound(s, t, 'last');
    else if (t - (s.raceT || 0) >= s.lim && s.ph !== 'outro') endRound(s, t, 'timer');
  }
  if (!s.end && t >= TICKS) { s.end = t; s.ph = 'end'; for (let p of racers(s)) eliminate(s, p, 'bench') }
}

// ---------------------------------------------------------------------------------------------
// CPU
// ---------------------------------------------------------------------------------------------
function laneFree(g, x, z, reach) {
  for (let d = .5; d <= reach; d += .5) { let zz = z - d; if (zz < -g.L - 1) return true; if (solidHit(g, x, zz, R + .08)) return false; if (surface(g, x - .4, zz).haz || surface(g, x + .4, zz).haz || surface(g, x, zz).haz) return false }
  return true;
}
function cpuMask(s, p) {
  if (p.caught > 0 || p.out || p.fin) return 0;
  let t = s.tick, ph = s.ph, dur = t - s.phT, g = s.geo;
  if (ph === 'intro' || ph === 'outro' || ph === 'end') return 0;
  if (ph === 'watch') return 0;
  // Reazione allo STELLA: i più bravi si fermano subito, gli altri a volte troppo tardi.
  if (ph === 'turn') {
    if (p.reactK !== s.rT) { p.reactK = s.rT; let late = roll(p.seed, t, 41) < (1 - p.skill) * .12; p.react = late ? TURN_T + 1 + Math.floor(roll(p.seed, t, 42) * 4) : 1 + Math.floor((1 - p.skill) * 5 + roll(p.seed, t, 43) * 3) }
    if (dur >= p.react) return 0;
  }
  let su = surface(g, p.x, p.z);
  if (ph === 'green' && p.iceK !== s.rT) { p.iceK = s.rT; p.slowIce = roll(p.seed, t, 44) < .5 + p.skill / 2 }
  // Percorso: avanti se la corsia è libera, altrimenti verso il varco più vicino.
  let reach = 3.5, gx = p.x, gz = p.z - 2, free = laneFree(g, p.x, p.z, reach);
  if (free) { p.tx = null }
  else {
    if (p.tx == null || !laneFree(g, p.tx, p.z, reach) || Math.abs(p.tx - p.x) < .15) {
      let best = null, bd = 1e9;
      for (let x = -g.hw + .6; x <= g.hw - .6; x += .2) { if (!laneFree(g, x, p.z, reach)) continue; let d = Math.abs(x - p.x) + (p.side && Math.sign(x - p.x) !== p.side ? 1.5 : 0); if (d < bd) { bd = d; best = x } }
      p.tx = best; p.side = best == null ? 0 : Math.sign(best - p.x);
    }
    if (p.tx != null) { gx = p.tx; gz = p.z - (Math.abs(p.tx - p.x) > .3 ? 0 : 1.2) }
  }
  // Bloccato? Prova un'altra strada per un po'.
  if (t % 30 === 0) { if (p.z > p.stuckZ - .4) { p.stuckT = t + 24; p.side = roll(p.seed, t, 45) < .5 ? -1 : 1 } p.stuckZ = p.z }
  if (t < p.stuckT) { gx = p.x + p.side * 2; gz = p.z + .3 }
  let dx = gx - p.x, dz = gz - p.z, dl = Math.sqrt(dx * dx + dz * dz) || 1, sp = RUN;
  if ((su.ice || surface(g, p.x, p.z - 1).ice) && p.slowIce) sp = RUN * .45;
  // Prudenza: verso la fine del canto i più cauti rallentano.
  if (ph === 'green' && dur > s.chant[2] && roll(p.seed, s.round * 131 + s.rT, 46) < (p.skill - .5) * .5) sp = Math.min(sp, RUN * .45);
  return owlMaskFor(dx / dl * sp, dz / dl * sp);
}

// ---------------------------------------------------------------------------------------------
// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
// ---------------------------------------------------------------------------------------------
const caches = new Map();
const clone = s => { let c = typeof structuredClone === 'function' ? structuredClone({ ...s, geo: null }) : JSON.parse(JSON.stringify({ ...s, geo: null })); c.geo = s.geo; return c };
export function owlSim(r, now, extraId = '', extra = []) {
  let m = r.mini, tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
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
    step(r, c.sim, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}
export function owlClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e La Pressa delle Botole)
// ---------------------------------------------------------------------------------------------
export function owlStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.owlIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + OWL_MS;
  m.crownInputs = Object.fromEntries(m.owlIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function owlInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'owl' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && owlValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  let end = s.end || s.tick;
  return [...s.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (b.out || 0) - (a.out || 0) || a.left - b.left || a.caughtN + a.falls - b.caughtN - b.falls || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !p.out, score: p.out ? p.out - 1 : s.round, round: p.out || 0, bench: p.kind === 'bench', left: p.out ? p.left : 0, caught: p.caughtN, falls: p.falls, clean: p.clean, time: (p.out ? 0 : end) * DT }));
}
export function owlRows(r, now) { let m = r.mini; return rowsOf(owlSim(r, Math.min(now, m.deadline))) }
export function owlComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'owl' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + END_SHOW) return true;
  let s = owlSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __owlTest = { initial, step, cpuMask, rowsOf, TICKS, DT, RUN, owlGeo, surface, solidHit, laneFree };


// =============================================================================================
// Vista 3D (three.js): la telecamera segue il tuo concorrente da dietro, il gufo gigante aspetta in fondo.
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };
const WORDS = ['UNO', 'DUE', 'TRE', 'STELLA!'];
const THEMES = {
  meadow: { ground: '#7cc45a', track: '#93d36a', stripe: '#86c95e', out: '#5fae45', fog: '#cfe8ff' },
  pond: { ground: '#6dbb5a', track: '#a8d67a', stripe: '#9ccc70', out: '#58a84a', fog: '#cfe8ff' },
  ice: { ground: '#e8f2fa', track: '#f4f9ff', stripe: '#e3eef8', out: '#dfeaf4', fog: '#e4f0ff' },
  swamp: { ground: '#5f8a4a', track: '#7a9a56', stripe: '#70904e', out: '#4a7040', fog: '#c8dcc4' },
  hedge: { ground: '#78b858', track: '#c9b48a', stripe: '#bfa97e', out: '#5ea045', fog: '#d8ecff' },
  factory: { ground: '#8a8a94', track: '#a3a6b0', stripe: '#9599a4', out: '#74767f', fog: '#d6d4de' },
  mushroom: { ground: '#8fcf78', track: '#c6a3e6', stripe: '#b995dc', out: '#79bd66', fog: '#efdcff' },
  canyon: { ground: '#d69a5e', track: '#e6b47a', stripe: '#dcaa70', out: '#c9884e', fog: '#ffe2c4' },
  beach: { ground: '#f2dca0', track: '#f6e4b0', stripe: '#efd9a0', out: '#5cc3e0', fog: '#d6f0ff' },
  statues: { ground: '#7fbf68', track: '#d8d2c4', stripe: '#cdc6b6', out: '#6aac56', fog: '#e4eef8' },
};

const css = `
.ow-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.ow-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.ow-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffe35a 55%,#ff9d1a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #2a1c3a)}
.ow-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#b8f59a 50%,#3ac46a);-webkit-background-clip:text;background-clip:text}
.ow-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.ow-head p b{color:#ffe35a}
.ow-clock{text-align:right;background:linear-gradient(180deg,#2c2a44e6,#14121fe6);border:1px solid #ffe35a88;border-radius:16px;padding:6px 14px}
.ow-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.ow-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffe35a}
.ow-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:linear-gradient(#8ac8ff,#d8f0ff 60%,#7cc45a);border:3px solid #fff;box-shadow:0 0 0 5px #2a2238,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.ow-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.ow-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.ow-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.ow-pic{position:relative;width:38px;height:38px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.2rem}
.ow-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.ow-tag.me .ow-pic{width:46px;height:46px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.ow-name{padding:2px 9px 3px;border-radius:999px;font-size:.68rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(20,18,34,.8);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000}
.ow-tag.me .ow-name{background:var(--ink,#fff);color:#14121f;text-shadow:none}
.ow-name i{font-style:normal;margin-left:4px}
.ow-tag.caught .ow-pic{animation:ow-wob .25s infinite alternate;border-color:#ff3a3a}
.ow-tag.hid{opacity:.75}
@keyframes ow-wob{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
.ow-av{flex:none;width:24px;height:24px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem}
.ow-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.ow-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none;flex-wrap:wrap;max-width:calc(50% - 150px)}
.ow-chip{display:grid;place-items:center;min-width:60px;padding:5px 11px;border-radius:14px;background:rgba(20,18,34,.72);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.3);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.ow-chip b{font-size:1.25rem;line-height:1;color:#ffe35a;font-variant-numeric:tabular-nums}
.ow-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.ow-chip.low b{color:#ff6a5a;animation:ow-beat .5s infinite alternate}
@keyframes ow-beat{to{transform:scale(1.15)}}
.ow-me{display:flex;gap:7px;align-items:center;background:linear-gradient(180deg,#2fb85a,rgba(20,18,34,.85));border:2px solid #fff}
.ow-me span{font-size:1.45rem}.ow-me b{font-size:.92rem;color:#fff;text-shadow:0 2px 0 #0006;letter-spacing:.04em}
.ow-me.stop{background:linear-gradient(180deg,#e8432f,rgba(20,18,34,.85))}.ow-me.safe{background:linear-gradient(180deg,#e8b21a,rgba(20,18,34,.85))}.ow-me.idle{background:linear-gradient(180deg,#5a5a7a,rgba(20,18,34,.85))}
.ow-chant{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:4;pointer-events:none;padding:6px 14px 8px;border-radius:18px;background:#14121fd8;border:3px solid #7dff8a;box-shadow:0 4px 14px #0006;text-align:center;min-width:250px}
.ow-words{display:flex;gap:8px;justify-content:center;align-items:baseline}
.ow-words span{font-size:1.15rem;font-weight:1000;letter-spacing:.04em;color:#ffffff38}
.ow-words span.on{color:#7dff8a;transform:scale(1.12)}
.ow-words span.star.on{color:#ff5a4a;transform:scale(1.3)}
.ow-chant small{display:block;font-size:.68rem;font-weight:900;letter-spacing:.06em;margin-top:2px;opacity:.95}
.ow-chant i{display:block;height:5px;margin-top:4px;border-radius:9px;background:#ffffff22;overflow:hidden}
.ow-chant i::after{content:'';display:block;height:100%;width:var(--k,0%);background:linear-gradient(90deg,#7dff8a,#ffe35a);border-radius:9px}
.ow-chant.turn,.ow-chant.watch{border-color:#ff4a3a;background:#7a1010e6}
.ow-chant.watch{animation:ow-glare .6s infinite alternate}
.ow-chant.intro{border-color:#ffe35a}
@keyframes ow-glare{to{box-shadow:0 0 26px #ff4a3a}}
.ow-board{position:absolute;z-index:4;top:10px;right:10px;display:grid;gap:4px;pointer-events:none;min-width:150px}
.ow-row{display:flex;align-items:center;gap:6px;padding:2px 10px 2px 2px;border-radius:999px;background:rgba(20,18,34,.74);border:2px solid var(--ink,#fff);font-weight:900;font-size:.78rem;transition:opacity .3s}
.ow-row.me{background:var(--ink,#fff);color:#14121f}
.ow-row.out{opacity:.45;filter:grayscale(.8)}
.ow-row.fin{box-shadow:0 0 0 2px #ffe35a}
.ow-row b{margin-left:auto;white-space:nowrap}
.ow-row .ow-av{width:22px;height:22px}
.ow-row .ow-rn{max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ow-banner{position:absolute;left:50%;top:clamp(130px,30%,260px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fffef0,#ffe7a0);color:#3a2400;box-shadow:0 10px 30px #0006;animation:ow-in .25s ease both}
.ow-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.ow-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a5a);color:#4a0a0a}
.ow-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.ow-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px rgba(255,200,60,.7),0 10px 30px #0006}
@keyframes ow-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.ow-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.ow-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #2a1c3a;text-shadow:0 8px 0 #2a1c3a,0 0 40px #ffe35a;animation:ow-pop .9s ease both}
.ow-count span.go{color:#7dff8a}
@keyframes ow-pop{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.ow-intro{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:6;width:min(620px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2c2a48f2,#14121ff2);border:3px solid #ffe35a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:ow-rise .5s ease both}
@keyframes ow-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.ow-intro small{letter-spacing:.2em;font-weight:900;color:#ffe35a;font-size:.62rem}
.ow-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;color:#fff;text-shadow:0 3px 0 #2a1c3a}
.ow-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.ow-intro p b{color:#ffe35a}
.ow-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.ow-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.74rem;font-weight:900}
.ow-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff44 0 28%,#14121f88 70%);border:2px solid #ffffffa0;box-shadow:0 6px 18px #0005;touch-action:none}
.ow-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#ffe35a) 55%,#2a1c3a);box-shadow:0 4px 12px #0008;pointer-events:none}
.ow-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#14121fb0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.ow-hint{position:absolute;z-index:6;left:50%;bottom:44px;transform:translateX(-50%);padding:7px 16px;border-radius:12px;background:rgba(40,150,70,.92);font-weight:900;font-size:.9rem;pointer-events:none;display:none;white-space:nowrap;box-shadow:0 4px 14px #0005}
.ow-hint.stop{background:rgba(220,40,30,.95);font-size:1.05rem}.ow-hint.hid{background:rgba(40,110,60,.95)}.ow-hint.ice{background:rgba(40,130,200,.94)}
.ow-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none}
.ow-spect .ow-spec{display:block}
.ow-spect .ow-pad,.ow-spect .ow-help,.ow-spect .ow-hint{display:none!important}
.ow-spec button{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(44,42,72,.94),rgba(20,18,31,.96));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap}
.ow-spec small{display:block;font-size:.58rem;letter-spacing:.16em;color:#ffe35a;text-align:left}
.ow-spec b{display:block;font-size:.95rem;color:var(--ink,#fff)}
.ow-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#14121fe0;font-weight:900}
.ow-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:#ff2a1a;opacity:0}
.ow-vign{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;transition:opacity .25s;box-shadow:inset 0 0 120px 30px #ff1a0aaa}
.ow-cine .ow-pad,.ow-cine .ow-help,.ow-cine .ow-top,.ow-cine .ow-board,.ow-cine .ow-labels,.ow-cine .ow-chant{opacity:0;transition:opacity .4s}
.ow-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.ow-pad{opacity:.45}}
@media(pointer:coarse){.ow-help{display:none}}
@media(max-width:980px){.ow-head{display:none}.ow-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:620px){.ow-top{max-width:calc(100% - 20px);top:84px}.ow-chant{top:8px;min-width:0;width:calc(100% - 24px);padding:4px 10px 6px}.ow-words span{font-size:1rem}.ow-board{top:136px;left:8px;right:8px;min-width:0;gap:3px;display:flex;flex-wrap:wrap;justify-content:center}.ow-row{font-size:.68rem;padding:1px 6px 1px 1px}.ow-row .ow-rn{max-width:54px}.ow-row .ow-av{width:18px;height:18px}.ow-chip{min-width:48px;padding:3px 8px}.ow-chip b{font-size:1rem}.ow-me b{font-size:.78rem}.ow-pad{width:136px;height:136px;left:50%;transform:translateX(-50%);bottom:18px}.ow-hint{bottom:166px}}
@media(max-height:520px) and (orientation:landscape){.ow-head{display:none}.ow-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.ow-pad{width:124px;height:124px;left:12px;bottom:12px}.ow-top{top:8px;left:8px}.ow-chant{top:6px;padding:3px 12px 5px}.ow-words span{font-size:.95rem}.ow-board{top:8px;right:8px;gap:2px}.ow-row{font-size:.66rem}.ow-banner{top:42%}.ow-hint{bottom:12px}}
`;

export function owlDispose() {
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
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? owlSim(v.r, now, v.ctx.uid, v.pending) : owlSim(v.r, now) }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); if (m.stage !== 'crownPlay' || now < m.startsAt || now >= m.deadline || !playing(v)) return false; let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.out && !me.fin && !v.sim?.end }
const name = (v, id) => v.r.players[id]?.name || 'Concorrente';

export function owlView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    owlDispose();
    if (!document.getElementById('ow-style')) { let st = document.createElement('style'); st.id = 'ow-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="ow-wrap"><header class="ow-head"><div><small class="eyebrow">STAR PARTY · IL GUFO GIGANTE</small><h1>Uno, due, tre, <em>stella!</em></h1><p>Corri quando il gufo canta, <b>resta immobile</b> quando si gira!</p></div><div class="ow-clock"><small>ROUND</small><b id="ow-clock">1</b></div></header>
<div class="ow-stage ow-cine" id="ow-stage"><div class="ow-labels" id="ow-labels"></div><div class="ow-vign" id="ow-vign"></div><div class="ow-flash" id="ow-flash"></div>
<div class="ow-top"><div class="ow-chip ow-me idle" id="ow-me"><span>🏃</span><b id="ow-state">PRONTO</b></div><div class="ow-chip"><b id="ow-round">1</b><small>ROUND</small></div><div class="ow-chip" id="ow-timechip"><b id="ow-time">—</b><small>TEMPO</small></div><div class="ow-chip"><b id="ow-arr">0</b><small>SALVI</small></div></div>
<div class="ow-chant" id="ow-chant"><div class="ow-words">${WORDS.map((w, i) => `<span class="${i === 3 ? 'star' : ''}">${w}</span>`).join('')}</div><small id="ow-sub">Preparati…</small><i id="ow-bar"></i></div><div class="ow-board" id="ow-board"></div>
<div class="ow-intro" id="ow-intro"><small>STAR PARTY · MINIGIOCO · RIFLESSI</small><h2>🦉 UNO, DUE, TRE, STELLA!</h2>
<p>Il <b>gufo gigante</b> canta voltato di spalle: <b>corri</b> verso di lui! Quando grida <b>STELLA!</b> si gira: se ti vede muovere <b>torni alla partenza</b>. A ogni round <b>chi arriva ultimo va in panchina</b> e si cambia percorso. Allo scadere del tempo, <b>tutti</b> quelli ancora in corsa vanno in panchina!</p>
<div class="ow-legend"><span>🌿 Nei cespugli il gufo non ti vede</span><span>❄️ Sul ghiaccio scivoli</span><span>💦 In acqua torni indietro</span><span>🍄 Pedane turbo</span><span>🏆 Vince l’ultimo rimasto</span></div>
<p>WASD o frecce per correre, lascia i tasti per fermarti (su telefono il pad).</p></div>
<div class="ow-count" id="ow-count"><span>3</span></div><div class="ow-banner" id="ow-banner"></div><div class="ow-hint" id="ow-hint"></div>
<div class="ow-spec"><button id="ow-spec" aria-label="Cambia concorrente da guardare"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="ow-spec-name">—</b></span></button></div>
<div class="ow-fallback" id="ow-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
<div class="ow-pad" id="ow-pad" role="application" aria-label="Joystick"><div class="ow-stick" id="ow-stick"></div></div>
<p class="ow-help">WASD / frecce per correre · lascia i tasti per restare immobile · nasconditi nei cespugli!</p>
</div></section>`;
    let stage = ctx.app.querySelector('#ow-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, raf: 0, lastFrame: 0, runners: new Map(), evSeen: -1, count: -1, shake: 0, hudAt: 0, bot: /owlbot/.test(location.hash), recapShown: false, watch: '', once: new Set(), w: 0, h: 0, flash: 0, beams: [] };
    if (v.bot) window.__owlView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    stage.querySelector('#ow-pad').style.setProperty('--ink', ctx.color(ctx.uid) || '#ffe35a');
    if (!playing(v)) stage.classList.add('ow-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: stage.querySelector('#ow-pad'), stick: stage.querySelector('#ow-stick'), on, tuning: { curve: 1.2 }, set: (x, y) => { v.padX = x; v.padY = y; if (!x && !y) try { v.sim = mySim(v); sampleInput(v); flush(v) } catch { } }, onDown: () => unlockAudio(v) });
    on(stage.querySelector('#ow-spec'), 'click', e => { e.preventDefault(); let s = v.sim; if (!s) return; let others = s.players.filter(p => p.id !== v.ctx.uid && !p.out); if (!others.length) return; let i = others.findIndex(p => p.id === v.watch); v.watch = others[(i + 1) % others.length].id; v.watchSet = true });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
    });
    on(window, 'keyup', e => { v.keys.delete(e.code); try { v.sim = mySim(v); sampleInput(v); flush(v) } catch { } });
    on(window, 'blur', () => v.keys.clear());
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=3');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#ow-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Uno, due, tre, stella 3D non disponibile', e); stage.querySelector('#ow-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) owlDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
    v.iv = setInterval(() => { if (view !== v) return; try { v.sim = mySim(v); sampleInput(v); flush(v) } catch { } }, 25);
  } else { view.r = r; view.ctx = ctx }
}
function avatar(v, id) {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="ow-av" style="--ink:${v.ctx.color(id)}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}</span>`;
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function sampleInput(v) {
  if (v.ctx.watch) return;
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, has = a => a.some(c => k.has(c));
  let ix = (has(KEYS.right) ? 1 : 0) - (has(KEYS.left) ? 1 : 0), iz = (has(KEYS.down) ? 1 : 0) - (has(KEYS.up) ? 1 : 0), vx, vz;
  if (ix || iz) { let l = Math.hypot(ix, iz); vx = ix / l * RUN; vz = iz / l * RUN } else { vx = v.padX * RUN; vz = v.padY * RUN }
  let mask = owlMaskFor(vx, vz);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#owlbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me) { let b = v.botMem ||= {}, q = { ...me, ...b, skill: .95, mul: 1, prev: v.lastMask }; mask = cpuMask(v.sim, q); for (let key of ['tx', 'side', 'stuckZ', 'stuckT', 'react', 'reactK', 'iceK', 'slowIce']) b[key] = q[key] }
  }
  if (mask === v.lastMask) return;
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > TICKS) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
}
async function flush(v) {
  if (v.ctx.watch) return;
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'crownPlay' || v.sending || now - v.lastSend < 90 || now > m.deadline + GRACE) return;
  let ack = new Set((m.crownInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'crownInput', key: m.crownKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Uno, due, tre, stella: invio comandi', e) } }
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
    let master = c.createGain(); master.gain.value = .65; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g); g.connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t + delay); s.stop(t + delay + dur + .05) };
  if (kind === 'w0') { tone('triangle', 523, 523, .22, .22); tone('sine', 1046, 1046, .12, .06) }
  else if (kind === 'w1') { tone('triangle', 587, 587, .22, .22); tone('sine', 1175, 1175, .12, .06) }
  else if (kind === 'w2') { tone('triangle', 659, 659, .22, .22); tone('sine', 1318, 1318, .12, .06) }
  else if (kind === 'stella') { tone('square', 784, 1046, .18, .12); tone('triangle', 1046, 1568, .45, .2, .08); noise('highpass', 1800, 6000, .35, .12); tone('sine', 300, 180, .5, .18, .05) }
  else if (kind === 'hoot') { tone('sine', 420, 340, .28, .25); tone('sine', 380, 300, .4, .22, .34) }
  else if (kind === 'caught') { tone('sawtooth', 220, 210, .45, .16); tone('square', 110, 105, .45, .1); noise('bandpass', 1200, 900, .3, .2, 0, 3) }
  else if (kind === 'splash') { noise('lowpass', 2600, 300, .5, .8); tone('sine', 500, 120, .3, .1) }
  else if (kind === 'poof') { noise('bandpass', 3000, 800, .25, .3, 0, 1.2); tone('triangle', 900, 1400, .15, .08) }
  else if (kind === 'boost') { noise('bandpass', 600, 3200, .45, .35, 0, 1.5); tone('sawtooth', 200, 800, .4, .06) }
  else if (kind === 'arrive') { [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, .22, .18, i * .08)) }
  else if (kind === 'lose') { [392, 370, 349, 262].forEach((f, i) => tone('sawtooth', f, f * .98, i === 3 ? .7 : .26, .1, i * .28)) }
  else if (kind === 'tick') { tone('square', 1500, 1500, .05, .07) }
  else if (kind === 'fake') { tone('sine', 380, 460, .2, .16) }
  else if (kind === 'win') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .32, .2, i * .11)) }
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const prng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 };
function textures(T) {
  let R = prng(31), tx = {};
  tx.grain = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2200; i++) { let k = 200 + R() * 55 | 0; g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3) } });
  tx.stripes = canvasTex(T, 64, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h / 2); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${R() * .05})`; g.fillRect(R() * w, R() * h, 2, 2) } });
  tx.check = canvasTex(T, 128, 32, (g, w, h) => { for (let y = 0; y < 2; y++)for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#1a1a22' : '#ffffff'; g.fillRect(x * 16, y * 16, 16, 16) } });
  tx.water = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#3aa6e8'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for (let i = 0; i < 18; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 4, x + 16, y); g.stroke() } });
  tx.mud = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#7a5530'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${60 + R() * 40 | 0},${40 + R() * 20 | 0},20,.5)`; g.beginPath(); g.ellipse(R() * w, R() * h, 4 + R() * 12, 3 + R() * 8, R() * 3, 0, 7); g.fill() } for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(200,170,120,.4)'; g.beginPath(); g.arc(R() * w, R() * h, 2 + R() * 3, 0, 7); g.stroke() } });
  tx.sand = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#e8cf8e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = R() < .5 ? '#d8bb78' : '#f6e2a8'; g.fillRect(R() * w, R() * h, 1.5, 1.5) } });
  tx.ice = canvasTex(T, 256, 256, (g, w, h) => { let gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#bfe8ff'); gr.addColorStop(1, '#e6f7ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; for (let i = 0; i < 14; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += R() * 40 - 20; y += R() * 40 - 20; g.lineTo(x, y) } g.stroke() } });
  tx.belt = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#3a3d46'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2c34'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 3); g.fillStyle = '#ffcf1a'; for (let k = 0; k < 2; k++) { let y = 24 + k * 64; g.beginPath(); g.moveTo(w / 2, y + 30); g.lineTo(w / 2 + 26, y); g.lineTo(w / 2 + 12, y); g.lineTo(w / 2, y + 14); g.lineTo(w / 2 - 12, y); g.lineTo(w / 2 - 26, y); g.closePath(); g.fill() } });
  tx.boost = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff4ad8'); gr.addColorStop(1, '#ffb01a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { let y = 14 + k * 40; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w - 20, y + 26); g.lineTo(w - 36, y + 26); g.lineTo(w / 2, y + 12); g.lineTo(36, y + 26); g.lineTo(20, y + 26); g.closePath(); g.fill() } });
  tx.hedge = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#2f7a2e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = ['#3e9a3a', '#256a26', '#4aac44', '#1e5a20'][i % 4]; g.beginPath(); g.ellipse(R() * w, R() * h, 3 + R() * 5, 2 + R() * 3, R() * 3, 0, 7); g.fill() } });
  tx.crate = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#b8823e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a5020'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke(); g.fillStyle = 'rgba(80,50,20,.25)'; for (let y = 0; y < h; y += 21) g.fillRect(0, y, w, 2) });
  tx.rock = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#c4703e'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = `rgba(${150 + R() * 60 | 0},${70 + R() * 30 | 0},40,.5)`; g.fillRect(0, y, w, 4 + R() * 6) } });
  tx.stone = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#a8a29a'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++)for (let x = 0; x < 4; x++) { g.fillStyle = ['#b4aea6', '#9c968e', '#aca69e'][(x + y * 2) % 3]; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 32 + 1, 30, 30) } });
  tx.glow = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.glow.wrapS = tx.glow.wrapT = T.ClampToEdgeWrapping;
  tx.fan = canvasTex(T, 256, 256, (g, w, h) => { let gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,60,40,.9)'); gr.addColorStop(.7, 'rgba(255,60,40,.35)'); gr.addColorStop(1, 'rgba(255,60,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.fan.wrapS = tx.fan.wrapT = T.ClampToEdgeWrapping;
  tx.sign = canvasTex(T, 512, 128, (g, w, h) => { g.fillStyle = '#ffe35a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1c3a'; g.font = '900 72px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PARTENZA', w / 2, h / 2 + 4); g.strokeStyle = '#2a1c3a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10) });
  tx.sign.wrapS = tx.sign.wrapT = T.ClampToEdgeWrapping;
  return tx;
}
function build(v, T) {
  let stage = v.stage;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.fog = new T.Fog('#cfe8ff', 60, 190);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .35;
  v.camera = new T.PerspectiveCamera(56, 1, .1, 900);
  const tx = v.tx = textures(T);
  scene.add(new T.HemisphereLight('#fff6e8', '#5a7a4a', 1.35));
  let sunDir = new T.Vector3(-.45, .8, .35).normalize(), sun = v.sun = new T.DirectionalLight('#fff0d0', 2.5);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 140; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  v.sunDir = sunDir; scene.add(sun, sun.target);
  v.sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, time: { value: 0 }, tint: { value: new T.Color('#cfe8ff') } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;uniform vec3 tint;
void main(){float y=vP.y;vec3 top=vec3(.22,.48,.92),hor=mix(vec3(1.,.93,.82),tint,.5);vec3 c=mix(hor,top,smoothstep(-.02,.55,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.9,.7)*pow(sd,10.)*.3+vec3(1.)*pow(sd,500.)*1.5;
float cl=smoothstep(.55,.9,sin(vP.x*9.+time*.05)*sin(vP.z*7.)*.5+.5)*smoothstep(.04,.25,y)*(1.-smoothstep(.4,.7,y));c=mix(c,vec3(1.),cl*.55);
if(y<0.)c=mix(hor,vec3(.45,.6,.4),clamp(-y*6.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);
  // Il gufo gigante sul suo trespolo.
  v.owl = makeOwl(v, T);
  // La panchina degli eliminati, di lato alla partenza.
  let bench = v.bench = new T.Group(); scene.add(bench);
  let wood = new T.MeshStandardMaterial({ color: '#b06a32', roughness: .7 }), iron = new T.MeshStandardMaterial({ color: '#2a2c34', metalness: .6, roughness: .4 });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  add(new T.BoxGeometry(1.1, .14, 11.6), wood, 0, .62, 0, bench); add(new T.BoxGeometry(.14, .9, 11.6), wood, -.55, 1.15, 0, bench);
  for (let z of [-5.4, -1.8, 1.8, 5.4]) { add(new T.BoxGeometry(1, .6, .12), iron, 0, .3, z, bench); add(new T.BoxGeometry(.1, 1.4, .12), iron, -.58, .9, z, bench) }
  let bsign = canvasTex(T, 256, 64, (g, w, h) => { g.fillStyle = '#2a3a6a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🪑 PANCHINA', w / 2, h / 2 + 2) });
  bsign.wrapS = bsign.wrapT = T.ClampToEdgeWrapping;
  let bs = add(new T.PlaneGeometry(3.2, .8), new T.MeshBasicMaterial({ map: bsign, side: T.DoubleSide }), -.62, 2.2, 0, bench, false); bs.rotation.y = Math.PI / 2;
  // Particelle.
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.1, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 360), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh);
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 240), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  // Raggio rosso dagli occhi del gufo verso chi viene beccato.
  v.dm = new T.Object3D(); v.col = new T.Color();
  resize(v); v.ready = true;
}
function makeOwl(v, T) {
  let g = new T.Group(), body = new T.Group(); g.add(body); v.scene.add(g);
  const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .7, ...o });
  const part = (geo, mat, x, y, z, parent = body, sh = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; parent.add(o); return o };
  let brown = M('#8a5a34'), dark = M('#5a3a22'), cream = M('#f2dcb0'), beakM = M('#ffb02a', { roughness: .4 }), bark = M('#6a4a2a'), leaf = M('#3e9a3a');
  // Trespolo: un grosso ceppo con le foglie.
  part(new T.CylinderGeometry(2.4, 2.9, 2.2, 18), bark, 0, 1.1, 0, g); part(new T.CylinderGeometry(2.45, 2.45, .2, 18), M('#c89a62'), 0, 2.22, 0, g);
  for (let k = 0; k < 7; k++) { let a = k / 7 * 6.283; part(new T.SphereGeometry(1.1, 10, 8), leaf, Math.cos(a) * 3, .5, Math.sin(a) * 3, g) }
  // Corpo.
  let b = part(new T.SphereGeometry(2.3, 28, 20), brown, 0, 4.6, 0); b.scale.set(1, 1.18, .92);
  let belly = part(new T.SphereGeometry(1.75, 24, 16), cream, 0, 4.3, .95); belly.scale.set(1, 1.15, .6);
  // Piume sul petto (a V) e sulla schiena.
  for (let r = 0; r < 4; r++)for (let k = -2; k <= 2; k++) { let f = part(new T.ConeGeometry(.16, .3, 4), M('#d8b882'), k * .45 + (r % 2) * .22, 5.2 - r * .55, 2.0 - Math.abs(k) * .12, body, false); f.rotation.x = Math.PI }
  for (let r = 0; r < 4; r++)for (let k = -2; k <= 2; k++) { let f = part(new T.SphereGeometry(.24, 8, 6), dark, k * .55 + (r % 2) * .27, 5.6 - r * .7, -2.0 + Math.abs(k) * .15, body, false); f.scale.set(1, .6, .5) }
  // Ali.
  let wings = [];
  for (let s of [-1, 1]) { let w = new T.Group(); w.position.set(s * 2.05, 5.2, -.1); body.add(w); let wm = part(new T.SphereGeometry(1.2, 16, 12), dark, 0, -1, 0, w); wm.scale.set(.42, 1.35, .9); wings.push(w) }
  // Zampe.
  for (let s of [-1, 1]) for (let k = -1; k <= 1; k++) { let c = part(new T.CapsuleGeometry(.12, .35, 4, 8), beakM, s * .8 + k * .22, 2.45, .9, body); c.rotation.x = 1.3 }
  // Testa.
  let head = new T.Group(); head.position.set(0, 7.6, 0); body.add(head);
  let hd = part(new T.SphereGeometry(1.75, 28, 20), brown, 0, 0, 0, head); hd.scale.set(1.12, .95, 1);
  let face = part(new T.SphereGeometry(1.45, 24, 16), cream, 0, -.05, .55, head); face.scale.set(1.15, .85, .7);
  for (let s of [-1, 1]) { let ear = part(new T.ConeGeometry(.45, 1.3, 8), dark, s * 1.15, 1.45, -.1, head); ear.rotation.z = -s * .45 }
  let eyes = [], pupils = [], lids = [];
  for (let s of [-1, 1]) {
    let ring = part(new T.TorusGeometry(.62, .12, 8, 24), M('#ffb02a', { emissive: '#7a4000', emissiveIntensity: .3 }), s * .7, .15, 1.38, head, false);
    let eye = part(new T.SphereGeometry(.6, 20, 16), new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .25, roughness: .25 }), s * .7, .15, 1.22, head, false);
    let pupil = part(new T.SphereGeometry(.32, 16, 12), new T.MeshStandardMaterial({ color: '#141018', roughness: .2, emissive: '#000000' }), s * .7, .15, 1.7, head, false);
    let shine = part(new T.SphereGeometry(.09, 8, 6), new T.MeshBasicMaterial({ color: '#ffffff' }), s * .7 + .12, .3, 1.98, head, false);
    let lid = part(new T.SphereGeometry(.64, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), brown, s * .7, .15, 1.22, head, false); lid.rotation.x = -.2;
    eyes.push(eye); pupils.push(pupil); lids.push(lid); ring.rotation.y = 0;
  }
  let beak = part(new T.ConeGeometry(.28, .8, 10), beakM, 0, -.45, 1.85, head); beak.rotation.x = Math.PI / 2 + .5;
  // Cappellino da stella sopra la testa (il gufo di Star Party!).
  let star = new T.Shape(); for (let k = 0; k < 10; k++) { let a = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? .3 : .7; star[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr) } star.closePath();
  let st = part(new T.ExtrudeGeometry(star, { depth: .2, bevelEnabled: false }), M('#ffd21a', { emissive: '#6a4a00', emissiveIntensity: .6, roughness: .35 }), 0, 2.05, -.1, head); st.rotation.y = 0;
  // Ventaglio rosso dello sguardo sul percorso.
  let fan = new T.Mesh(new T.CircleGeometry(1, 40, Math.PI / 2 - .34, .68), new T.MeshBasicMaterial({ map: v.tx.fan, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide })); fan.rotation.x = Math.PI / 2; fan.position.y = .2; fan.renderOrder = 3; v.scene.add(fan);
  return { g, body, head, wings, eyes, pupils, lids, fan, yaw: Math.PI, blink: 0 };
}
// Il percorso del round (si ricostruisce a ogni round).
function buildCourse(v, s) {
  let T = v.T, scene = v.scene, g = s.geo, c = OWL_COURSES[g.ci], th = THEMES[c.id], L = g.L, W = g.W, hw = g.hw, tx = v.tx;
  if (v.course) { scene.remove(v.course); v.course.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { if (q.map && q.map.userData?.own) q.map.dispose(); q.dispose?.() }) }) }
  let G = v.course = new T.Group(); scene.add(G); v.courseKey = s.round + ':' + g.ci; v.anim = [];
  const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .8, ...o });
  const add = (geo, mat, x, y, z, parent = G, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  const texR = (t, rx, ry) => { let q = t.clone(); q.repeat.set(rx, ry); q.needsUpdate = true; q.userData = { own: true }; return q };
  const flat = (w, d, mat, x, y, z) => { let o = add(new T.PlaneGeometry(w, d), mat, x, y, z, G, false); o.rotation.x = -Math.PI / 2; return o };
  scene.fog.color.set(th.fog); v.sky.material.uniforms.tint.value.set(th.fog);
  // Terreno attorno e pista.
  let ground = flat(400, 400, M(th.out, { map: texR(tx.grain, 60, 60) }), 0, -.03, -L / 2);
  let len = L + 14, tr = flat(W, len, M(th.track, { map: texR(tx.stripes, 1, len / 4) }), 0, 0, -L / 2 + 1);
  tr.material.color.set(th.track);
  // Bordi della pista.
  for (let sx of [-1, 1]) add(new T.BoxGeometry(.35, .35, len), M('#ffffff'), sx * (hw + .18), .17, -L / 2 + 1);
  // Linea di partenza e traguardo.
  flat(W, .5, M('#ffffff'), 0, .02, 0);
  flat(W, 1, M('#ffffff', { map: texR(tx.check, W / 2, 1) }), 0, .02, -L - .5);
  // Arco della partenza.
  for (let sx of [-1, 1]) { add(new T.CylinderGeometry(.12, .12, 3, 10), M('#ffe35a'), sx * (hw + .5), 1.5, -.2); let fl = add(new T.PlaneGeometry(1, .6), new T.MeshStandardMaterial({ color: '#ff5a7a', side: T.DoubleSide }), sx * (hw + 1), 2.65, -.2, G, false); fl.rotation.y = Math.PI / 2; v.anim.push({ k: 'flag', o: fl, ph: sx }) }
  let decal = flat(4.4, 1.1, new T.MeshBasicMaterial({ map: tx.sign, transparent: true, opacity: .9 }), 0, .025, 2.6); decal.rotation.z = 0;
  // Elementi del percorso.
  for (let it of g.items) {
    if (it.t === 'post') makePost(v, c.id, it, add, M, G);
    else if (it.t === 'box') makeBox(v, c.id, it, add, M, texR);
    else if (it.t === 'bush') {
      if (it.look === 'umbrella') {
        add(new T.CylinderGeometry(.07, .07, 2.6, 8), M('#ffffff'), it.x, 1.3, it.z);
        let um = new T.Mesh(new T.ConeGeometry(it.r + .25, .8, 12, 1, true), new T.MeshStandardMaterial({ color: ['#ff5a7a', '#3ab0ff', '#ffcf1a', '#7a5aff'][Math.abs(Math.round(it.x * 7 + it.f * 13)) % 4], side: T.DoubleSide, roughness: .6 }));
        um.position.set(it.x, 2.75, it.z); um.castShadow = true; G.add(um);
        let sh = flat(it.r * 2, it.r * 2, new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .22, depthWrite: false }), it.x, .03, it.z); sh.geometry = new T.CircleGeometry(it.r, 24);
      } else {
        let bm = new T.MeshStandardMaterial({ color: c.id === 'swamp' || c.id === 'pond' ? '#4a8a3a' : '#3a9a3e', roughness: .9, transparent: true, opacity: .9 });
        let R0 = prng(Math.round(it.x * 100 + it.f * 1000) + 5);
        for (let k = 0; k < 6; k++) { let a = k / 6 * 6.283 + R0(), d = it.r * .45, b = add(new T.SphereGeometry(it.r * (.42 + R0() * .14), 12, 10), bm, it.x + Math.cos(a) * d, .55 + R0() * .35, it.z + Math.sin(a) * d, G, false); b.scale.y = .9 }
        add(new T.SphereGeometry(it.r * .55, 12, 10), bm, it.x, 1.05, it.z, G, false);
        if (c.id === 'swamp' || c.id === 'pond') for (let k = 0; k < 5; k++) { let a = k * 1.3, cat = add(new T.CylinderGeometry(.03, .03, 2, 5), M('#5a7a2a'), it.x + Math.cos(a) * it.r * .6, 1, it.z + Math.sin(a) * it.r * .6, G, false); add(new T.CapsuleGeometry(.08, .3, 4, 6), M('#6a3a1a'), cat.position.x, 2, cat.position.z, G, false) }
      }
    } else if (it.t === 'mud') {
      let sand = (it.k || .45) > .55, m = flat(it.w, it.d, M(sand ? '#f0d99a' : '#7a5530', { map: texR(sand ? tx.sand : tx.mud, it.w / 4, it.d / 4), roughness: 1 }), it.x, .03, it.z);
      m.renderOrder = 1;
    } else if (it.t === 'ice') {
      flat(it.w, it.d, M('#dff4ff', { map: texR(tx.ice, it.w / 6, it.d / 6), roughness: .08, metalness: .2 }), it.x, .035, it.z);
    } else if (it.t === 'water') {
      if (it.look === 'pit') {
        flat(it.w, it.d, new T.MeshBasicMaterial({ color: '#120e18' }), it.x, .04, it.z);
        for (let sz of [-1, 1]) add(new T.BoxGeometry(it.w + .3, .2, .15), M('#6a6058'), it.x, .1, it.z + sz * it.d / 2);
        for (let sx of [-1, 1]) add(new T.BoxGeometry(.15, .2, it.d), M('#6a6058'), it.x + sx * it.w / 2, .1, it.z);
      } else {
        let wt = texR(tx.water, it.w / 3, it.d / 3), wm = flat(it.w, it.d, M('#4ab4f0', { map: wt, roughness: .15, metalness: .1, transparent: true, opacity: .92 }), it.x, .04, it.z);
        v.anim.push({ k: 'water', t: wt });
        for (let sz of [-1, 1]) flat(it.w, .25, M('#e8f6ff'), it.x, .045, it.z + sz * (it.d / 2 - .12));
        // Ponticelli di legno sopra i varchi: solo estetica ai bordi.
      }
    } else if (it.t === 'belt') {
      let bt = texR(tx.belt, it.w / 2, it.d / 2); if (it.px) bt.rotation = it.px > 0 ? -Math.PI / 2 : Math.PI / 2; else bt.rotation = 0;
      bt.center.set(.5, .5);
      flat(it.w, it.d, M('#ffffff', { map: bt, roughness: .6 }), it.x, .04, it.z);
      v.anim.push({ k: 'belt', t: bt, sp: Math.hypot(it.px, it.pz) / 2, side: !!it.px });
      for (let sz of [-1, 1]) add(new T.CylinderGeometry(.18, .18, it.w, 10), M('#c8ccd6', { metalness: .6, roughness: .3 }), it.x, .12, it.z + sz * it.d / 2, G, false).rotation.z = Math.PI / 2;
    } else if (it.t === 'boost') {
      let bt = texR(tx.boost, 1, 1), pad = flat(it.w, it.d, new T.MeshBasicMaterial({ map: bt, toneMapped: false }), it.x, .05, it.z);
      v.anim.push({ k: 'boost', t: bt, m: pad.material });
    }
  }
  // Decorazioni ai lati, a tema.
  let R0 = prng(g.ci * 97 + 3), deco = new T.Group(), decoPts = []; G.add(deco);
  const addDeco = (geo, mat, x, y, z, parent, shadow) => add(geo, mat, x, y, z, parent && parent !== G ? parent : deco, shadow);
  for (let z = 4; z > -L - 12; z -= 3.6 + R0() * 2.4) for (let sx of [-1, 1]) {
    if (sx < 0 && z > -7 && z < 6) continue; // lascia spazio alla panchina
    let x = sx * (hw + 2 + R0() * 4); decoPts.push({ x, z, r: R0() }); sideDeco(v, c.id, x, z, addDeco, M, R0);
  }
  decorateCourse(v, G, c.id, th, ground, deco, decoPts, L, hw);
  // Ombra blu del gufo sul percorso: il ventaglio dello sguardo.
  v.owl.g.position.set(0, 0, -L - 6.5); v.owl.fan.position.set(0, .2, -L - 4); v.owl.fan.scale.setScalar(L + 8);
  v.bench.position.set(-(hw + 2.2), 0, 1);
}
// Dettagli veri per ogni tema: alberi/rocce/palme Quaternius (CC0), terreno con rilievo, erba al vento, luce HDR.
const OWL_LOOK = {
  meadow: ['park', 'grass', 'forest'], pond: ['park', 'grass', 'forest'], hedge: ['park', 'grass', 'forest'], statues: ['park', 'grass', 'forest'],
  mushroom: ['park', 'grass', 'forest'], swamp: ['forest', 'grass', 'forest'], ice: ['sky', 'snow', 'snow'], beach: ['sky', 'sand', 'beach'],
  canyon: ['sunrise', 'sand', 'beach'], factory: ['warehouse', 'stone', null],
};
function decorateCourse(v, G, id, th, ground, deco, pts, L, hw) {
  let T = v.T, look = OWL_LOOK[id] || OWL_LOOK.meadow;
  (v.assets ||= import('./three-assets.js?v=2')).then(X => {
    if (v.course !== G) return;
    if (v.envName !== look[0]) { v.envName = look[0]; X.useEnvironment(T, v.renderer, v.scene, look[0], .45) }
    // Terreno attorno al percorso.
    let c = new T.Color(th.out), surf = X.surface(T, look[1], [c.r * 255, c.g * 255, c.b * 255].map(q => Math.pow(q / 255, 1 / 2.2) * 255), { bump: look[1] === 'snow' ? 1.2 : 2 });
    let m = ground.material, rep = 400 / 7;
    m.map = surf.map.clone(); m.map.repeat.set(rep, rep); m.map.needsUpdate = true; m.normalMap = surf.normalMap.clone(); m.normalMap.repeat.set(rep, rep); m.normalMap.needsUpdate = true; m.normalScale = new T.Vector2(.7, .7); m.color.set('#ffffff'); m.needsUpdate = true;
    // Erba ai lati sui temi verdi.
    if (look[1] === 'grass') {
      let n = MOBILE ? 1400 : 4200, gr = X.makeGrass(T, { count: n, rMin: 0, rMax: 1, seed: 5 + L | 0, height: .42, blades: MOBILE ? 3 : 5 }), mm = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(), up = new T.Vector3(0, 1, 0), k = 0;
      for (let pt of X.scatterPoints(L | 0, n, R => ({ x: (R() < .5 ? -1 : 1) * (hw + .7 + R() * 15), z: 8 - R() * (L + 24), r: R() }), (x, z) => !(x < 0 && Math.abs(x + hw + 2.2) < 1.2 && z > -6 && z < 7))) {
        let h = .42 * (.6 + pt.r * .8); q.setFromAxisAngle(up, pt.r * 40); p.set(pt.x, -.03, pt.z); sc.set(h, h, h); mm.compose(p, q, sc); gr.setMatrixAt(k++, mm);
      }
      gr.count = k; gr.instanceMatrix.needsUpdate = true; gr.computeBoundingSphere(); G.add(gr); v.grass = [gr];
    } else v.grass = null;
    if (!look[2] || ['mushroom', 'factory'].includes(id)) return;
    X.loadKit(`./models/kit-${look[2]}.glb`).then(kit => {
      if (v.course !== G) return;
      let names = id === 'ice' ? ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4', 'Rock_Snow_1', 'PineTree_Snow_1', 'Bush_Snow_1']
        : id === 'beach' ? ['PalmTree_1', 'PalmTree_3', 'Bush_1', 'PalmTree_2', 'Plant_3', 'Rock_3']
        : id === 'canyon' ? ['Rock_1', 'Rock_5', 'Rock_3', 'Plant_1', 'Rock_1', 'Bush_2']
        : id === 'swamp' ? ['Willow_1', 'CommonTree_3', 'TreeStump', 'Willow_1', 'Plant_3', 'Rock_Moss_1']
        : id === 'statues' ? ['PineTree_1', 'CommonTree_4', 'PineTree_3', 'Bush_2', 'BirchTree_1', 'Flowers']
        : ['CommonTree_1', 'CommonTree_2', 'BushBerries_1', 'CommonTree_4', 'Bush_1', 'BirchTree_1', 'Flowers', 'CommonTree_3'];
      let specs = {};
      pts.forEach((p, i) => { let nm = names[i % names.length], tree = /Tree|Willow|Palm/.test(nm), rock = /Rock/.test(nm); (specs[nm] ||= []).push({ x: p.x, y: 0, z: p.z, s: tree ? 1.5 + p.r * .7 : rock ? (id === 'canyon' ? 3 + p.r * 3 : 1.4 + p.r) : 1 + p.r * .4, ry: p.r * 20 }) });
      // Qualche fiore e sasso in più vicino alla pista.
      if (names.includes('Flowers')) X.scatterPoints(L * 3 | 0, MOBILE ? 20 : 40, R => ({ x: (R() < .5 ? -1 : 1) * (hw + 1 + R() * 5), z: 4 - R() * (L + 10), r: R() })).forEach(p => (specs.Flowers ||= []).push({ x: p.x, y: 0, z: p.z, s: .9 + p.r * .5, ry: p.r * 30 }));
      deco.visible = false; G.add(X.placeKit(T, kit, specs, { shadow: !MOBILE }));
    }).catch(e => console.warn('Uno due tre stella: modelli non caricati', e));
  }).catch(e => console.warn('Uno due tre stella: dettagli 3D non caricati', e));
}
function makePost(v, id, it, add, M, G) {
  let T = v.T, x = it.x, z = it.z, r = it.r;
  if (id === 'meadow') { add(new T.CylinderGeometry(r * .4, r * .5, 3.2, 8), M('#4a9a2a'), x, 1.6, z); let f = add(new T.CylinderGeometry(r * 1.6, r * 1.6, .25, 16), M('#ffcf1a'), x, 3.3, z + .2); f.rotation.x = 1.2; let cc = add(new T.CylinderGeometry(r * .8, r * .8, .3, 14), M('#6a3a1a'), x, 3.32, z + .28); cc.rotation.x = 1.2; for (let s of [-1, 1]) { let l = add(new T.SphereGeometry(.4, 8, 6), M('#3e9a3a'), x + s * .45, 1.6, z); l.scale.set(1, .3, .6) } }
  else if (id === 'ice') { add(new T.SphereGeometry(r * 1.1, 16, 12), M('#ffffff'), x, r * 1.05, z); add(new T.SphereGeometry(r * .75, 16, 12), M('#ffffff'), x, r * 2.55, z); add(new T.SphereGeometry(r * .52, 14, 10), M('#ffffff'), x, r * 3.6, z); let n = add(new T.ConeGeometry(.08, .45, 8), M('#ff8a1a'), x, r * 3.6, z + r * .6); n.rotation.x = Math.PI / 2; add(new T.CylinderGeometry(r * .5, r * .5, .45, 12), M('#2a2a34'), x, r * 4.15, z) }
  else if (id === 'mushroom') { add(new T.CylinderGeometry(r * .45, r * .6, 2.2, 12), M('#f6eedc'), x, 1.1, z); let cap = add(new T.SphereGeometry(r * 1.7, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(['#ff4a5a', '#ffb01a', '#9a5aff'][Math.abs(Math.round(x * 3 + it.f * 10)) % 3]), x, 2.1, z); cap.scale.y = .75; for (let k = 0; k < 5; k++) { let a = k * 1.26; add(new T.SphereGeometry(.14, 8, 6), M('#ffffff'), x + Math.cos(a) * r, 2.1 + r * .9, z + Math.sin(a) * r, G, false) } }
  else if (id === 'canyon') { let cm = M('#3a9a4a'); add(new T.CapsuleGeometry(r * .8, 2.2, 6, 10), cm, x, 1.5, z); for (let s of [-1, 1]) { let a = add(new T.CapsuleGeometry(r * .45, .7, 4, 8), cm, x + s * r * 1.2, 1.8 + s * .3, z); a.rotation.z = s * .1; add(new T.CapsuleGeometry(r * .45, .4, 4, 8), cm, x + s * r * .8, 1.6 + s * .3, z).rotation.z = Math.PI / 2 } }
  else if (id === 'statues') { add(new T.BoxGeometry(r * 1.8, 1, r * 1.8), M('#d8d2c4'), x, .5, z); add(new T.CylinderGeometry(r * .55, r * .7, 1.3, 10), M('#c8c2b4'), x, 1.65, z); add(new T.SphereGeometry(r * .65, 14, 10), M('#c8c2b4'), x, 2.65, z); let st = add(new T.BoxGeometry(r * 1.4, .3, .3), M('#c8c2b4'), x, 2.1, z); st.rotation.z = .4 }
  else if (id === 'swamp') { add(new T.CylinderGeometry(r * .7, r, 1.6, 9), M('#5a4028'), x, .8, z); add(new T.CylinderGeometry(r * .72, r * .72, .1, 9), M('#c8a070'), x, 1.62, z) }
  else add(new T.CylinderGeometry(r, r * 1.08, 2.4, 14), M('#d8d2c4', { map: v.tx.stone }), x, 1.2, z);
}
function makeBox(v, id, it, add, M, texR) {
  let T = v.T, w = it.w, d = it.d, h = id === 'hedge' ? 2.2 : id === 'canyon' ? 3.4 : id === 'factory' ? 1.6 : id === 'ice' ? 1.4 : 1.4;
  let mat = id === 'hedge' ? M('#ffffff', { map: texR(v.tx.hedge, w / 2, h / 2) }) : id === 'factory' ? M('#ffffff', { map: v.tx.crate }) : id === 'canyon' ? M('#ffffff', { map: texR(v.tx.rock, w / 3, h / 2) }) : id === 'ice' ? M('#cfeeff', { roughness: .1, metalness: .1, transparent: true, opacity: .85 }) : M('#ffffff', { map: texR(v.tx.stone, w / 2, h / 2) });
  add(new T.BoxGeometry(w, h, d), mat, it.x, h / 2, it.z);
  if (id === 'factory') add(new T.BoxGeometry(w * .8, h * .8, d * .8), M('#ffffff', { map: v.tx.crate }), it.x + .1, h + h * .4, it.z - .05).rotation.y = .3;
  if (id === 'canyon') for (let k = 0; k < 3; k++) add(new T.DodecahedronGeometry(.7 + k * .2, 0), M('#b8643a'), it.x + (k - 1) * w * .3, h + .2, it.z + (k % 2 - .5) * d * .4).rotation.set(k, k * 2, 0);
}
function sideDeco(v, id, x, z, add, M, R0) {
  let T = v.T, s = .8 + R0() * .5;
  if (id === 'meadow' || id === 'pond' || id === 'hedge') { add(new T.CylinderGeometry(.22 * s, .3 * s, 2 * s, 8), M('#7a4a2a'), x, s, z); add(new T.SphereGeometry(1.4 * s, 12, 10), M(R0() < .5 ? '#4aa63e' : '#62b84a'), x, 2.6 * s, z); if (id === 'meadow' && R0() < .5) add(new T.SphereGeometry(.18, 6, 5), M('#ff7ab8'), x + .8, .2, z + .6, v.course, false) }
  else if (id === 'ice') { add(new T.ConeGeometry(1.2 * s, 3.4 * s, 9), M('#2e6a4a'), x, 1.7 * s, z); add(new T.ConeGeometry(.9 * s, 1.4 * s, 9), M('#ffffff'), x, 3 * s, z) }
  else if (id === 'swamp') { let t = add(new T.CylinderGeometry(.15 * s, .35 * s, 3.4 * s, 7), M('#4a3a2a'), x, 1.7 * s, z); t.rotation.z = (R0() - .5) * .4; add(new T.SphereGeometry(1 * s, 8, 6), M('#5a7a3a'), x, 3.3 * s, z).scale.y = .5 }
  else if (id === 'factory') { add(new T.BoxGeometry(2.6, 3 * s, 2.6), M(R0() < .5 ? '#8a8e98' : '#b0624a'), x, 1.5 * s, z); add(new T.CylinderGeometry(.3, .3, 2, 8), M('#c8ccd6', { metalness: .6 }), x, 3 * s + 1, z) }
  else if (id === 'mushroom') { add(new T.CylinderGeometry(.35 * s, .5 * s, 2.4 * s, 10), M('#f6eedc'), x, 1.2 * s, z); let c = add(new T.SphereGeometry(1.6 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(['#ff4a5a', '#ffb01a', '#9a5aff', '#3ab0ff'][Math.floor(R0() * 4)]), x, 2.4 * s, z); c.scale.y = .7 }
  else if (id === 'canyon') { add(new T.BoxGeometry(3, 5 * s, 3.2), M('#c4703e', { map: v.tx.rock }), x, 2.5 * s, z) }
  else if (id === 'beach') { let t = add(new T.CylinderGeometry(.16, .24, 4 * s, 7), M('#a8783a'), x, 2 * s, z); t.rotation.z = (x > 0 ? -1 : 1) * .15; for (let k = 0; k < 5; k++) { let l = add(new T.BoxGeometry(2, .08, .5), M('#3aa63e'), x + (x > 0 ? -.3 : .3) + Math.cos(k * 1.26) * .9, 4 * s, z + Math.sin(k * 1.26) * .9); l.rotation.y = -k * 1.26; l.rotation.z = -.3 } }
  else if (id === 'statues') { if (R0() < .5) add(new T.ConeGeometry(.6 * s, 3.6 * s, 8), M('#2e6a3a'), x, 1.8 * s, z); else { add(new T.CylinderGeometry(.35, .4, 3.4 * s, 12), M('#e8e2d4'), x, 1.7 * s, z); add(new T.BoxGeometry(1, .3, 1), M('#e8e2d4'), x, 3.4 * s + .15, z) } }
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 66 : 54; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Personaggi (omini col berretto del tuo colore e la foto del personaggio sopra la testa)
// ---------------------------------------------------------------------------------------------
function makeRunner(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42, metalness: .05 }), dmm = new T.MeshStandardMaterial({ color: dark, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#1a1a22', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  part(new T.CapsuleGeometry(.34, .46, 6, 14), cm, 0, 1.02, 0);
  let belly = part(new T.SphereGeometry(.27, 14, 10), lm, 0, .95, -.14); belly.scale.set(1, 1.15, .7);
  part(new T.CylinderGeometry(.36, .36, .1, 16), dmm, 0, .76, 0);
  let head = new T.Group(); head.position.set(0, 1.66, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .05, .02, head); cap.rotation.x = -.18;
  let brim = part(new T.CylinderGeometry(.3, .3, .05, 16, 1, false, 0, Math.PI), dmm, 0, .07, -.22, head); brim.rotation.y = Math.PI / 2; brim.scale.z = 1.3;
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.06, 10, 8), black, s * .12, -.02, -.3, head); part(new T.SphereGeometry(.022, 6, 6), white, s * .12 + .02, .01, -.355, head) }
  let mouth = part(new T.TorusGeometry(.06, .015, 6, 12, Math.PI), black, 0, -.13, -.31, head); mouth.rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.1, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .14, end.parameters?.depth ? -.06 : 0, piv); return piv };
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.12, 10, 8), skin), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.12, 10, 8), skin);
  let legL = limb(-.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm);
  let alarm = new T.Mesh(new T.RingGeometry(.6, .85, 32), new T.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); alarm.rotation.x = -Math.PI / 2; alarm.position.y = .16; g.add(alarm);
  let ring = new T.Mesh(new T.RingGeometry(.5, .64, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .14; g.add(ring);
  let blob = new T.Mesh(new T.CircleGeometry(.6, 24), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .3, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .12; v.scene.add(blob);
  v.scene.add(g);
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'ow-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'ow-pic'; pic.textContent = ch?.icon || '🏃';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'ow-name';
  let nm = document.createElement('span'); nm.textContent = mine ? 'TU' : name(v, id).slice(0, 12); let cnt = document.createElement('i'); label.append(nm, cnt);
  tagEl.append(pic, label); v.stage.querySelector('#ow-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, alarm, ring, blob, tagEl, cnt, yaw: Math.PI * 0, phase: 0, x: 0, z: 0, y: 0, init: false, shown: '', cls: '' };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1) {
  if (!v.pfx) return;
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 350; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color: Array.isArray(color) ? color[i % color.length] : color }) }
}
function confetti(v, x, y, z, n, spread = 14) {
  if (!v.confetti) return;
  let L = v.confetti.list, cols = ['#ff5a7a', '#ffe35a', '#5ad8ff', '#7dff8a', '#c08aff', '#ffffff'];
  for (let i = 0; i < n && L.length < 235; i++)L.push({ x: x + (Math.random() - .5) * spread, y: y + Math.random() * 2, z: z + (Math.random() - .5) * spread * .6, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: cols[i % cols.length] });
}
function updateParticles(v, dt) {
  let dm = v.dm, col = v.col, n = 0, { mesh, list } = v.pfx;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .96; p.vz *= .96; if (p.y < .15) { p.y = .15; p.vy *= -.3 } }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let C = v.confetti; n = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.6, p.vy - 6 * dt); p.x += (p.vx + Math.sin(p.life * 4) * .8) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; p.rx += dt * 5; p.ry += dt * 3; if (p.y < .14) { p.y = .14; p.vy = 0; p.vx = p.vz = 0 } }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(Math.min(1, p.life * 2)); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && playing(v) && !me.out && !me.fin) return me;
  if (me && playing(v) && !v.watchSet && (me.fin || (me.out === s.round && s.ph === 'outro'))) return me;
  let w = s.players.find(p => p.id === v.watch);
  if (!w || w.out || (w.fin && racers(s).length)) { w = racers(s).sort((a, b) => a.z - b.z)[0] || s.players.find(p => !p.out) || s.players[0]; v.watch = w?.id || '' }
  return w;
}
// Angolo del gufo: PI = di spalle (guarda il bosco), 0 = guarda i concorrenti.
function owlYaw(s, alpha) {
  let dur = s.tick - s.phT + alpha;
  if (s.ph === 'turn') return Math.PI * (1 - ease(clamp(dur / (TURN_T * .75), 0, 1)));
  if (s.ph === 'watch' || s.ph === 'outro' || s.ph === 'end') return 0;
  if (s.ph === 'green') { let back = Math.PI * ease(clamp(dur / 7, 0, 1)); if (s.fakeAt >= 0 && dur > s.fakeAt && dur < s.fakeAt + 10) back -= Math.sin((dur - s.fakeAt) / 10 * Math.PI) * .55; return back }
  return s.round === 1 ? Math.PI : 0;
}
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  let s = v.sim = mySim(v), started = now >= m.startsAt, recap = m.stage === 'crownRecap';
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 1;
  let me = s.players.find(p => p.id === ctx.uid);
  if (v.ready && v.courseKey !== s.round + ':' + s.ci) buildCourse(v, s);
  events(v, s, me);
  if (now - v.hudAt > 90) { v.hudAt = now; hud(v, s, me, now) }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, wt = performance.now() / 1000, f = focusOf(v, s), dur = s.tick - s.phT + alpha, L = s.L, hw = s.geo.hw;
  v.stage.classList.toggle('ow-cine', now < m.startsAt - 3300);
  // ---- Gufo ----
  let O = v.owl, yaw = owlYaw(s, alpha); O.yaw += angDiff(yaw, O.yaw) * (1 - Math.exp(-dt * 22)); O.g.rotation.y = O.yaw;
  let watching = s.ph === 'watch' || (s.ph === 'turn' && dur > TURN_T * .6);
  O.head.rotation.z = s.ph === 'green' ? Math.sin(wt * 3.2) * .12 : 0;
  O.body.position.y = s.ph === 'green' ? Math.abs(Math.sin(wt * 3.2)) * .15 : 0;
  O.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (s.ph === 'green' ? .15 + Math.sin(wt * 6.4) * .12 : s.end ? .9 + Math.sin(wt * 10) * .4 : .05) });
  O.blink = Math.max(0, O.blink - dt); if (Math.random() < dt * .3 && !watching) O.blink = .14;
  for (let i = 0; i < 2; i++) { O.lids[i].visible = O.blink > 0; O.eyes[i].material.emissive.set(watching ? '#ff3a1a' : '#ffffff'); O.eyes[i].material.emissiveIntensity = watching ? .9 + Math.sin(wt * 12) * .3 : .25; let px = f ? clamp((f.x - 0) / 30, -.12, .12) : 0; O.pupils[i].position.x = (i ? .7 : -.7) + px; O.pupils[i].scale.setScalar(watching ? .7 : 1) }
  O.fan.material.opacity += ((watching ? .42 + Math.sin(wt * 8) * .06 : 0) - O.fan.material.opacity) * (1 - Math.exp(-dt * 10));
  O.fan.rotation.z = Math.sin(wt * 1.6) * .08;
  v.stage.querySelector('#ow-vign').style.opacity = watching && me && !me.out && !me.fin && playing(v) ? .9 : 0;
  // ---- Animazioni del percorso ----
  for (let a of v.anim || []) {
    if (a.k === 'water') { a.t.offset.x = Math.sin(wt * .4) * .2; a.t.offset.y = wt * .05 }
    else if (a.k === 'belt') { a.t.offset.y = -wt * a.sp }
    else if (a.k === 'boost') { a.t.offset.y = -wt * 1.2 }
    else if (a.k === 'flag') { a.o.rotation.x = Math.sin(wt * 4 + a.ph) * .25 }
  }
  // ---- Concorrenti ----
  let benchList = s.players.filter(p => p.out).sort((a, b) => a.out - b.out || a.i - b.i);
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) { k = makeRunner(v, p.id); v.runners.set(p.id, k) }
    let tx = lerp(p.px, p.x, alpha), tz = lerp(p.pz, p.z, alpha), ty = 0, onBench = p.out && !(p.out === s.round && s.ph === 'outro' && s.tick - s.phT < 26);
    if (onBench) { let bi = benchList.indexOf(p); tx = v.bench.position.x + .1; tz = v.bench.position.z + 5 - bi * 1.45; ty = .25 }
    let jump = Math.abs(tx - k.x) + Math.abs(tz - k.z) > 5;
    if (!k.init || jump || (p.id === ctx.uid && !ctx.watch && !onBench)) { if (jump && k.init && !onBench) burst(v, tx, .8, tz, 18, ['#ffffff', ctx.color(p.id)], 3, 3, .6); k.x = tx; k.z = tz; k.init = true }
    else { let q = 1 - Math.exp(-dt * 16); k.x += (tx - k.x) * q; k.z += (tz - k.z) * q }
    let caught = p.caught > 0 && !p.out, sinking = caught && p.ck === 'fall', cp = caught ? 1 - p.caught / CAUGHT_T : 0;
    let wantY = ty + (sinking ? -1.6 * cp : caught ? Math.abs(Math.sin(cp * 9)) * .5 : 0); k.y += (wantY - k.y) * (1 - Math.exp(-dt * 18));
    k.g.position.set(k.x, k.y, k.z); k.blob.position.set(k.x, .12, k.z); k.blob.visible = !sinking && !onBench;
    let hv = Math.sqrt(p.vx * p.vx + p.vz * p.vz), lvl = p.mask >> 4 & 3;
    if (onBench) k.yaw += angDiff(-Math.PI / 2, k.yaw) * (1 - Math.exp(-dt * 8));
    else if (p.fin) k.yaw += angDiff(0, k.yaw) * (1 - Math.exp(-dt * 6));
    else if (hv > .5) k.yaw += angDiff(Math.atan2(-p.vx, -p.vz), k.yaw) * (1 - Math.exp(-dt * 12));
    k.g.rotation.y = k.yaw; k.rig.rotation.set(0, 0, 0); k.rig.position.y = 0; k.head.rotation.set(0, 0, 0);
    k.phase += dt * (3 + hv * 1.8); let sw = Math.sin(k.phase) * Math.min(1, hv / 4.5) * .95, aL = -sw * .8, aR = sw * .8, lL = sw, lR = -sw;
    if (onBench) { lL = lR = -1.45; aL = aR = -.3; k.rig.position.y = -.38; k.head.rotation.x = .3 + Math.sin(wt * 1.2 + p.i) * .08 }
    else if (caught) { k.rig.rotation.y = wt * 16; aL = aR = -2.8 }
    else if (p.fin || s.end && !p.out) { k.rig.position.y = Math.abs(Math.sin(wt * 6 + p.i)) * .4; aL = aR = -2.8 + Math.sin(wt * 9 + p.i) * .3 }
    else if (!started || s.ph === 'intro') { aR = -2.4 + Math.sin(wt * 8 + p.i) * .4; k.rig.position.y = Math.abs(Math.sin(wt * 4 + p.i)) * .08 }
    else if ((s.ph === 'watch' || s.ph === 'turn') && hv < MOVE_EPS) { aL = -.15; aR = -.15; lL = lR = 0; k.rig.rotation.z = Math.sin(wt * 23 + p.i) * .02 } // statua!
    if (p.boost > 0) { k.rig.rotation.x = -.35 }
    k.armL.rotation.x = aL; k.armR.rotation.x = aR; k.legL.rotation.x = lL; k.legR.rotation.x = lR;
    k.armL.rotation.z = -.12; k.armR.rotation.z = .12;
    k.ring.visible = !onBench && !sinking; k.ring.material.opacity = p.hid ? .25 : .8;
    k.alarm.material.opacity = caught ? .6 + Math.sin(wt * 20) * .4 : 0; k.alarm.scale.setScalar(1 + cp * .8);
    k.g.visible = !(sinking && cp > .85);
  }
  updateParticles(v, dt);
  // Raggi rossi dagli occhi del gufo.
  for (let i = v.beams.length - 1; i >= 0; i--) { let b = v.beams[i]; b.life -= dt; let k = v.runners.get(b.id); if (b.life <= 0 || !k) { v.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); v.beams.splice(i, 1); continue } let from = new T.Vector3(0, 7.9, -L - 4.6), to = new T.Vector3(k.x, k.y + 1.1, k.z), mid = from.clone().add(to).multiplyScalar(.5), len = from.distanceTo(to); b.mesh.position.copy(mid); b.mesh.scale.set(1, len, 1); b.mesh.lookAt(to); b.mesh.rotateX(Math.PI / 2); b.mesh.material.opacity = Math.min(1, b.life * 2) * .85 }
  v.sky.material.uniforms.time.value = wt; if (v.grass) for (let g of v.grass) g.userData.time.value = wt;
  // ---- Telecamera: alle spalle del concorrente, con il gufo davanti ----
  let fk = f ? v.runners.get(f.id) : null, fx = fk ? fk.x : 0, fz = fk ? fk.z : START_Z, P = v.portrait;
  if (f?.out) { fx = 0; fz = Math.min(START_Z, fz) }
  let want = new T.Vector3(fx * .55, P ? 9.5 : 6.2, fz + (P ? 11.5 : 9)), look = new T.Vector3(fx * .35, P ? .6 : 1.2, fz - (P ? 9 : 8)), smooth = 5;
  if (f?.fin) { want.set(fx * .4 + 3, 6.5, -L + 9); look.set(0, 4, -L - 5) }
  // Introduzione di ogni round: volo dal gufo alla partenza.
  if (s.ph === 'intro' && s.round > 1) {
    let k = ease(clamp(dur / (INTRO_T * .8), 0, 1)), ow = new T.Vector3(hw * .3, 11, -L + 8), ol = new T.Vector3(0, 0, -L * .4);
    want = ow.lerp(want, k); look = ol.lerp(look, k); smooth = 12;
  }
  if (s.ph === 'outro' && s.loser.length) { let lk = v.runners.get(s.loser[0]); if (lk && s.tick - s.phT < 30) { want.set(lk.x + 2.5, 4.5, lk.z + 6); look.set(lk.x, 1, lk.z); smooth = 4 } }
  let tour = now - (m.tourAt || m.startsAt - TOUR), toFollow = m.startsAt - 3300 - now;
  if (!started && toFollow > -2000) {
    let k0 = clamp(tour / 5200, 0, 1), orb = new T.Vector3(lerp(8, 3, k0), lerp(9, 7, k0), lerp(-L + 2, START_Z + 12, ease(k0))), ol = new T.Vector3(0, lerp(6, 1.5, k0), lerp(-L - 6, -L * .5, ease(k0)));
    let k = toFollow > 0 ? 0 : ease(clamp(-toFollow / 2000, 0, 1));
    want = orb.lerp(want, k); look = ol.lerp(look, k); smooth = 30;
  }
  if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, q); v.look.lerp(look, q * 1.3) }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .8; cam.position.y += (Math.random() - .5) * v.shake * .6 }
  cam.lookAt(v.look); v.sky.position.copy(cam.position);
  v.sun.position.set(fx + v.sunDir.x * 50, v.sunDir.y * 50, fz - 8 + v.sunDir.z * 50); v.sun.target.position.set(fx, 0, fz - 8);
  if (v.flash > 0) { v.flash = Math.max(0, v.flash - dt * 2.5); let fl = v.stage.querySelector('#ow-flash'); if (fl) fl.style.opacity = v.flash }
  // ---- Etichette (dopo aver mosso la telecamera) ----
  let W = v.w, Hh = v.h, vec = v.tmpV || (v.tmpV = new T.Vector3());
  for (let p of s.players) {
    let k = v.runners.get(p.id);
    vec.set(k.x, Math.max(k.y, 0) + 2.45, k.z).project(cam);
    let vis = k.g.visible && vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15;
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) {
      k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(cam.position.distanceTo(k.g.position) * 10));
      let tag = p.out ? '🪑' : p.fin ? '⭐' : p.caught > 0 ? (p.ck === 'fall' ? '💦' : '🚨') : p.hid ? '🌿' : '';
      if (k.shown !== tag) { k.shown = tag; k.cnt.textContent = tag }
      let cls = 'ow-tag' + (p.id === ctx.uid ? ' me' : '') + (p.caught > 0 ? ' caught' : '') + (p.hid ? ' hid' : ''); if (k.cls !== cls) { k.cls = cls; k.tagEl.className = cls }
    }
  }
  v.renderer.render(v.scene, cam);
}
function beam(v, id) {
  let T = v.T; if (!T) return;
  let mesh = new T.Mesh(new T.CylinderGeometry(.07, .2, 1, 8, 1, true), new T.MeshBasicMaterial({ color: '#ff3a1a', transparent: true, opacity: .85, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending }));
  v.scene.add(mesh); v.beams.push({ id, mesh, life: .9 });
}

// ---------------------------------------------------------------------------------------------
// Eventi, interfaccia e conclusione
// ---------------------------------------------------------------------------------------------
function events(v, s, me) {
  let uid = v.ctx.uid, nm = id => name(v, id), last = s.ev.at(-1)?.n ?? 0, f = v.watch;
  if (v.evSeen < 0) { v.evSeen = last; return }
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    let mine = e.id === uid;
    if (e.k === 'stella') { sfx(v, 'stella'); setTimeout(() => { if (view === v) sfx(v, 'hoot', .7) }, 260) }
    else if (e.k === 'fake') { sfx(v, 'fake'); if (me && !me.out && !me.fin) banner(v, '🦉 Finta!', 'Il gufo ti ha fatto prendere un colpo…', 900, '') }
    else if (e.k === 'caught') {
      beam(v, e.id); sfx(v, 'caught', mine ? 1 : .4); burst(v, e.x, 1.2, e.z, 12, ['#ff3a1a', '#ffffff'], 3, 3, .5);
      if (mine) { v.shake = .6; v.flash = .45; banner(v, '🚨 Ti ha visto muovere!', 'Torni alla partenza', 1600, 'bad') }
      else if (e.id === f) banner(v, '🚨 ' + nm(e.id) + ' si è mosso!', 'Torna alla partenza', 1100, '');
    }
    else if (e.k === 'splash') {
      let pit = e.look === 'pit'; burst(v, e.x, .3, e.z, 26, pit ? ['#3a3040', '#8a8090'] : ['#ffffff', '#8ad8ff', '#3aa6e8'], 3.5, 6, .7, 1.2); sfx(v, 'splash', mine ? 1 : .35);
      if (mine) { v.shake = .4; banner(v, pit ? '🕳️ Sei caduto nella buca!' : '💦 Splash! Sei caduto in acqua!', 'Torni alla partenza', 1500, 'bad') }
    }
    else if (e.k === 'respawn') { if (mine) sfx(v, 'poof', .8); let sx = slot(s, s.players.find(p => p.id === e.id)); burst(v, sx, .8, START_Z, 16, ['#ffffff', v.ctx.color(e.id)], 2.5, 3, .5) }
    else if (e.k === 'boost') { sfx(v, 'boost', mine ? 1 : .3); burst(v, e.x, .3, e.z, 14, ['#ff4ad8', '#ffb01a', '#ffffff'], 2, 3, .45); if (mine) banner(v, '🍄 TURBO!', s.ph === 'green' ? '' : 'Attento al gufo!', 800, 'gold') }
    else if (e.k === 'arrive') {
      sfx(v, 'arrive', mine ? 1 : .4); confetti(v, e.x, 3, e.z, mine ? 60 : 14, 4);
      if (mine) banner(v, '⭐ Ce l’hai fatta!', e.n === 1 ? 'Primo ad arrivare: sei salvo!' : 'Arrivato ' + e.n + '°: sei salvo!', 1800, 'good');
      else if (me && !me.fin && !me.out) { let rs = racers(s).length; if (rs <= 2) banner(v, '⭐ ' + nm(e.id) + ' è arrivato!', rs === 2 ? 'Restate in due: chi arriva ultimo perde!' : '', 1300, '') }
    }
    else if (e.k === 'roundEnd') {
      let lost = e.ids.includes(uid), names = e.ids.map(nm).join(', ');
      if (lost) { sfx(v, 'lose'); v.shake = .4; banner(v, e.why === 'timer' ? '⏰ Tempo scaduto!' : '🪑 Sei arrivato ultimo!', 'Vai in panchina', 2600, 'bad') }
      else { sfx(v, e.ids.length ? 'lose' : 'arrive', .45); banner(v, e.why === 'timer' ? '⏰ Tempo scaduto! In panchina: ' + (names || 'nessuno') : '🪑 ' + names + ' arriva ultimo!', e.why === 'timer' ? (e.ids.length > 1 ? 'Tutti quelli ancora in corsa sono fuori' : '') : 'Va in panchina', 2600, '') }
    }
    else if (e.k === 'round') { let c = OWL_COURSES[e.ci]; banner(v, 'Round ' + e.round + ' · ' + c.icon + ' ' + c.name, 'Tutti alla partenza!', 2400, 'gold') }
    else if (e.k === 'win') { sfx(v, 'win'); if (v.camera) confetti(v, 0, 8, -s.L, 160); banner(v, e.id ? '🏆 ' + (e.id === uid ? 'Hai vinto!' : nm(e.id) + ' vince!') : '🪑 Tutti in panchina!', e.id ? 'L’ultimo rimasto in gara' : 'Vince chi era più vicino al gufo', 2800, 'gold') }
  }
  v.evSeen = Math.max(v.evSeen, last);
  // Il canto del gufo, parola per parola.
  if (s.ph === 'green') { let dur = s.tick - s.phT, w = s.chant.filter(x => dur >= x).length - 1, key = 'w' + s.round + ':' + s.rT + ':' + w; if (w >= 0 && !v.once.has(key)) { v.once.add(key); sfx(v, 'w' + w) } }
  // Ultimi 5 secondi del timer.
  if (['green', 'turn', 'watch'].includes(s.ph)) { let left = s.lim - (s.tick - (s.raceT || s.tick)), key = 'tk' + s.round + ':' + Math.ceil(left / 20); if (left <= 100 && left > 0 && !v.once.has(key)) { v.once.add(key); sfx(v, 'tick') } }
}
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.ow-wrap')?.querySelector(sel), ctx = v.ctx, started = now >= m.startsAt;
  const set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let alive = s.players.filter(p => !p.out), spect = !playing(v) || !!me?.out || !!me?.fin, dur = s.tick - s.phT;
  set('#ow-round', s.round); set('#ow-clock', s.round); set('#ow-arr', s.players.filter(p => p.fin && !p.out).length + '/' + Math.max(0, alive.length - 1));
  let left = ['green', 'turn', 'watch'].includes(s.ph) ? Math.max(0, s.lim - (s.tick - (s.raceT || s.tick))) : s.ph === 'intro' ? s.lim : 0;
  set('#ow-time', started && s.ph !== 'end' ? Math.ceil(left * DT / 1000) + 's' : '—'); q('#ow-timechip')?.classList.toggle('low', left > 0 && left <= 200);
  st.classList.toggle('ow-spect', spect);
  // Canto e fase.
  let ch = q('#ow-chant'), words = ch?.querySelectorAll('.ow-words span') || [], on = -1, sub = 'Preparati…', k = 0, cls = '';
  if (!started) sub = 'Preparati…';
  else if (s.ph === 'intro') { let c = OWL_COURSES[s.ci]; sub = 'Round ' + s.round + ' · ' + c.icon + ' ' + c.name; k = dur / Math.max(1, s.phLen); cls = 'intro' }
  else if (s.ph === 'green') { on = s.chant.filter(x => dur >= x).length - 1; sub = '🏃 Corri! Il gufo è girato'; k = 0 }
  else if (s.ph === 'turn') { on = 3; sub = '🛑 FERMATI!'; cls = 'turn' }
  else if (s.ph === 'watch') { on = 3; sub = '🦉 TI GUARDA… immobile!'; cls = 'watch'; k = 1 - dur / Math.max(1, s.phLen) }
  else if (s.ph === 'outro') { sub = s.bench ? '⏰ Tempo scaduto!' : '🪑 Fine del round'; cls = 'intro' }
  else if (s.ph === 'end') { sub = '🏆 Fine!' }
  words.forEach((el, i) => el.classList.toggle('on', i <= on));
  set('#ow-sub', sub); if (ch) { ch.className = 'ow-chant ' + cls; q('#ow-bar')?.style.setProperty('--k', clamp(k, 0, 1) * 100 + '%') }
  if (me && playing(v)) {
    let el = q('#ow-me'), moving = Math.sqrt(me.vx * me.vx + me.vz * me.vz) > MOVE_EPS, danger = s.ph === 'turn' || s.ph === 'watch', icon = '🏃', txt = 'IN GARA', c2 = '';
    if (me.out) { icon = '🪑'; txt = 'PANCHINA'; c2 = 'idle' }
    else if (me.fin) { icon = '⭐'; txt = 'SALVO!'; c2 = 'safe' }
    else if (me.caught > 0) { icon = me.ck === 'fall' ? '💦' : '🚨'; txt = 'PRESO!'; c2 = 'stop' }
    else if (me.hid && danger) { icon = '🌿'; txt = 'NASCOSTO'; c2 = 'safe' }
    else if (danger) { icon = moving ? '⚠️' : '🧊'; txt = moving ? 'FERMATI!' : 'IMMOBILE'; c2 = 'stop' }
    else if (!started || s.ph === 'intro') { icon = '🏁'; txt = 'PRONTO'; c2 = 'idle' }
    if (el) { el.className = 'ow-chip ow-me ' + c2; el.querySelector('span').textContent = icon }
    set('#ow-state', txt);
    let hint = q('#ow-hint'), t = '', kind = '';
    if (racing(v) && me.caught <= 0) {
      let su = surface(s.geo, me.x, me.z);
      if (s.ph === 'turn' && moving) { t = '🛑 STELLA! Fermati subito!'; kind = 'stop' }
      else if (s.ph === 'watch' && me.hid) { t = '🌿 Sei nascosto: il gufo non ti vede'; kind = 'hid' }
      else if (s.ph === 'watch') { t = '🧊 Immobile! Il gufo ti guarda'; kind = 'stop' }
      else if (s.ph === 'green' && su.ice) { t = '❄️ Sul ghiaccio scivoli: fermati in anticipo!'; kind = 'ice' }
      else if (s.ph === 'green' && racers(s).length === 2 && alive.length > 2) { t = '⚠️ Siete rimasti in due: non arrivare ultimo!'; kind = '' }
    }
    if (hint) { hint.style.display = t ? 'block' : 'none'; hint.className = 'ow-hint ' + kind; if (hint.textContent !== t) hint.textContent = t }
  }
  if (spect && !s.players.find(p => p.id === v.watch && !p.out)) { let w = racers(s)[0] || s.players.find(p => !p.out); if (w) v.watch = w.id }
  if (spect) { let w = s.players.find(p => p.id === v.watch), t = w ? name(v, w.id) + (w.fin ? ' · ⭐ salvo' : '') : '—'; set('#ow-spec-name', (me?.out ? '🪑 Sei in panchina · ' : me?.fin ? '⭐ Sei salvo · ' : '') + t); q('#ow-spec')?.style.setProperty('--ink', w ? ctx.color(w.id) : '#fff') }
  let rows = [...s.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (b.out || 0) - (a.out || 0) || (b.fin ? 1 : 0) - (a.fin ? 1 : 0) || (a.fin && b.fin ? a.finN - b.finN : a.z - b.z) || a.i - b.i);
  let bh = rows.map(p => `<div class="ow-row ${p.id === ctx.uid ? 'me' : ''} ${p.out ? 'out' : ''} ${p.fin && !p.out ? 'fin' : ''}" style="--ink:${ctx.color(p.id)}">${avatar(v, p.id)}<span class="ow-rn">${esc(p.id === ctx.uid ? 'Tu' : name(v, p.id))}</span><b>${p.out ? '🪑' : p.fin ? '⭐ ' + p.finN + '°' : p.caught > 0 ? '🚨' : Math.max(0, Math.ceil(p.z + s.L)) + ' m'}</b></div>`).join(''), board = q('#ow-board');
  if (board && board.dataset.h !== bh) { board.dataset.h = bh; board.innerHTML = bh }
  let intro = q('#ow-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 1200; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  // Conto alla rovescia: prima della partenza e all'inizio di ogni round.
  let cEl = q('#ow-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (s.ph === 'intro' && s.round > 1) { let rem = (s.phLen - dur) * DT; n = rem > 2400 ? -1 : rem > 0 ? Math.ceil(rem / 800) : -1 }
  if (s.ph === 'green' && s.rT === 1 && s.round > 1 && dur < 14) n = 0;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#ow-banner'); if (!b) return;
  b.className = 'ow-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
export function owlDetail(x) { return x.arrived ? '🏆 Ultimo rimasto in gara' : (x.bench ? '⏰ Fuori tempo al round ' : '🪑 Ultimo al round ') + x.round + ' · 🚨 ' + ((x.caught || 0) + (x.falls || 0)) + ' volte alla partenza' }
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · UNO, DUE, TRE, STELLA!</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(name(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${esc(owlDetail(x))}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
