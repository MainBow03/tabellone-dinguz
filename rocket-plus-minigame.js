// Star Party · Razzi al decollo Plus
// Prima si carica il carburante cliccando (fase 'rocketFuel' di Razzi al decollo, 10 secondi), poi si pilota davvero:
// tutti i razzi salgono nello stesso cielo 3D, con la telecamera dietro (sotto) al proprio razzo.
// Ti muovi a destra/sinistra/su/giù, col TURBO sali più veloce ma consumi il doppio, raccogli le taniche ⛽ per
// continuare e passi negli anelli per una spinta gratis. Se sbatti perdi carburante e sbandi un attimo.
// Quattro zone sempre più difficili: Cielo (uccelli e mongolfiere), Tempesta (fulmini segnalati e vento),
// Orbita (satelliti e rottami), Spazio (meteoriti e buchi neri che attirano). A serbatoio vuoto il razzo si spegne
// e scende col paracadute. Vince chi è arrivato più in alto.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria). I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione
// crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad as sharedPad } from './touch-pad.js?v=3';

export const RP_MS = 75000;
export const RP_DT = 50;
const DT = RP_DT, TICKS = RP_MS / DT, H = DT / 1000;
const TOUR = 5200, GRACE = 4000, END_SHOW = 3500;
export const RP_ALT_M = 50;            // metri per unità di quota
export const RP_R = 11;                // raggio del corridoio di volo
const PR = 1, LAT = 11, V0 = 1, VT = 1.9, RING_ADD = .7, RING_T = 40;
const TANK = 60, HIT_FUEL = 50, HOLE_FUEL = 80, STUN_T = 16, HOLE_STUN = 26, INV_T = 30, SHOVE_STUN = 9;
const FUEL_MIN = 200, FUEL_PER_CLICK = 9, FUEL_MAX = 1300;
const COURSE_TOP = 3200, BK = 10;
export const RP_ZONES = [
  { id: 'sky', from: 0, name: 'Cielo', icon: '☁️', sub: 'Uccelli e mongolfiere' },
  { id: 'storm', from: 350, name: 'Tempesta', icon: '⛈️', sub: 'Fulmini e vento che ti sposta' },
  { id: 'orbit', from: 720, name: 'Orbita', icon: '🛰️', sub: 'Satelliti e rottami' },
  { id: 'space', from: 1080, name: 'Spazio', icon: '🌌', sub: 'Meteoriti e buchi neri' }
];
export const rpZoneAt = h => { let z = 0; for (let i = 0; i < RP_ZONES.length; i++) if (h >= RP_ZONES[i].from) z = i; return z };
const check = (v, msg) => { if (!v) throw Error(msg) };
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
// onda triangolare -1..1 (periodo 1), al posto del seno
const tri = u => { let f = u - Math.floor(u); return f < .5 ? 4 * f - 1 : 3 - 4 * f };

// Comandi: 1 sinistra, 2 destra, 16 turbo, 32 metà sterzo (4, 8 e 64 restano validi ma non si usano: si vola su un piano)
export const rpValidMask = m => Number.isInteger(m) && m >= 0 && m <= 127;
export function rpMaskFor(x, z, turbo) {
  let m = 0, ax = absN(x), az = absN(z);
  if (ax > .15) { m |= x < 0 ? 1 : 2; if (ax < .6) m |= 32 }
  if (az > .15) { m |= z < 0 ? 4 : 8; if (az < .6) m |= 64 }
  if (turbo) m |= 16;
  return m;
}
const axOf = m => ((m & 2 ? 1 : 0) - (m & 1 ? 1 : 0)) * (m & 32 ? .5 : 1);
const azOf = m => ((m & 8 ? 1 : 0) - (m & 4 ? 1 : 0)) * (m & 64 ? .5 : 1);

// ---------------------------------------------------------------------------------------------
// Il cielo: ostacoli, taniche, anelli, fulmini, vento e buchi neri (deterministici dalla chiave)
// ---------------------------------------------------------------------------------------------
export const RP_KINDS = {
  bird: { r: .9, zone: 0 }, balloon: { r: 2.6, zone: 0 }, bolt: { r: 2.4, zone: 1 }, sat: { r: 1.9, zone: 2 }, junk: { r: 1, zone: 2 },
  meteor: { r: 1.6, zone: 3 }, hole: { r: 1.4, zone: 3 }, tank: { r: 1.4 }, ring: { r: 2.4 }
};
export const BOLT_P = 84, BOLT_WARN = 30, BOLT_HIT = 9, BOLT_BAND = 22, HOLE_BAND = 70;
const courses = new Map();
export function rpCourse(key) {
  if (courses.has(key)) return courses.get(key);
  let seed = hash(key), objs = [], n = 0;
  const R = (a, b = 0) => roll(seed, a, b);
  const pos = (j, rad = RP_R - 1.5) => { // punto uniforme nel cerchio (senza trigonometria: rifiuto)
    for (let k = 0; k < 12; k++) { let x = (R(j, k * 2) * 2 - 1) * rad, z = (R(j, k * 2 + 1) * 2 - 1) * rad; if (x * x + z * z <= rad * rad) return [x, z] }
    return [0, 0];
  };
  const add = (k, h, j, o = {}) => { let [x, z] = o.at || pos(j, o.rad); let q = { i: n++, k, h, x, z, r: RP_KINDS[k].r, mx: 0, mz: 0, P: 1, ph: 0, ...o }; delete q.at; delete q.rad; objs.push(q); return q };
  let j = 1;
  for (let h = 44; h < COURSE_TOP; h += 12) {
    let zi = rpZoneAt(h), cnt = 1 + (h >= 120 && R(j++, 7) < [.25, .4, .55, .6][zi] ? 1 : 0);
    for (let c = 0; c < cnt; c++) {
      let hh = h + R(j, 3) * 10, u = R(j, 4), sweep = (R(j, 5) * 2 - 1);
      if (zi === 0) {
        if (u < .66) add('bird', hh, j, { mx: R(j, 6) < .5 ? 5 + 3 * R(j, 8) : 0, mz: 0, P: 60 + Math.floor(40 * R(j, 9)), ph: Math.floor(R(j, 10) * 100) });
        else add('balloon', hh, j, { mx: 1.5 * sweep, mz: 1.5 * (R(j, 11) * 2 - 1), P: 220, ph: Math.floor(R(j, 10) * 220) });
        let b = objs.at(-1); if (b.k === 'bird' && !b.mx) b.mz = 5 + 3 * R(j, 8);
      } else if (zi === 1) {
        if (u < .45) add('bolt', hh, j, { ph: Math.floor(R(j, 6) * BOLT_P), rad: RP_R - 2.5 });
        else if (u < .8) add('bird', hh, j, { mx: 6 * sweep, mz: 3 * (R(j, 9) * 2 - 1), P: 50 + Math.floor(30 * R(j, 9)), ph: Math.floor(R(j, 10) * 80), storm: 1 });
        else add('balloon', hh, j, { mx: 3 * sweep, mz: 0, P: 140, ph: Math.floor(R(j, 10) * 140), storm: 1 });
      } else if (zi === 2) {
        if (u < .5) add('sat', hh, j, { mx: 5 * sweep, mz: 5 * (R(j, 9) * 2 - 1), P: 120 + Math.floor(60 * R(j, 8)), ph: Math.floor(R(j, 10) * 160) });
        else add('junk', hh, j, { mx: 8 * sweep, mz: 8 * (R(j, 9) * 2 - 1), P: 46 + Math.floor(30 * R(j, 8)), ph: Math.floor(R(j, 10) * 80) });
      } else {
        add('meteor', hh, j, { mx: 9 * sweep, mz: 9 * (R(j, 9) * 2 - 1), P: 40 + Math.floor(24 * R(j, 8)), ph: Math.floor(R(j, 10) * 60) });
      }
      j++;
    }
    // una tanica ogni 36 unità circa, un anello ogni 60
    if (h % 48 < 12 && h > 50) add('tank', h + 4 + R(j, 12) * 6, j++, { rad: RP_R - 2 });
    if ((h + 30) % 72 < 12 && h > 70) add('ring', h + 2 + R(j, 13) * 6, j++, { rad: RP_R - 3 });
    // buchi neri nello spazio: uno ogni ~210 unità
    if (zi === 3 && h % 210 < 12 && h > RP_ZONES[3].from + 60) add('hole', h + 6, j++, { rad: RP_R - 4, at: null });
  }
  for (let o of objs) if (o.at === null) delete o.at;
  let b = [];
  for (let o of objs) {
    let lo = o.h - (o.k === 'bolt' ? BOLT_BAND : o.k === 'hole' ? HOLE_BAND : 3), hi = o.h + (o.k === 'bolt' ? BOLT_BAND : o.k === 'hole' ? HOLE_BAND : 3);
    for (let q = Math.floor(lo / BK); q <= Math.floor(hi / BK); q++) { if (q < 0) continue; (b[q] ||= []).push(o) }
  }
  // vento della tempesta a fasce di 60 unità
  let wind = [];
  for (let q = 0; q * 60 < COURSE_TOP; q++) { let hh = q * 60 + 30, on = rpZoneAt(hh) === 1; wind.push(on ? [(roll(seed, q, 91) * 2 - 1) * 6, (roll(seed, q, 92) * 2 - 1) * 6] : [0, 0]) }
  // tutto su un piano (visuale di lato): niente profondità, ci si muove solo a destra e sinistra
  for (let o of objs) { o.z = 0; if (!o.mx && o.mz) o.mx = o.mz; o.mz = 0; o.x = (roll(seed, o.i, 77) * 2 - 1) * (o.k === 'hole' ? RP_R - 4 : o.k === 'tank' || o.k === 'ring' ? RP_R - 2 : RP_R - 1.5) }
  for (let w of wind) w[1] = 0;
  let C = { key, seed, objs, b, wind };
  if (courses.size > 4) courses.clear(); courses.set(key, C);
  return C;
}
export function rpObjPos(o, t, out = [0, 0]) {
  if (!o.mx && !o.mz) { out[0] = o.x; out[1] = o.z; return out }
  let w = tri((t + o.ph) / o.P); out[0] = o.x + o.mx * w; out[1] = o.z + o.mz * w;
  let rr = out[0] * out[0] + out[1] * out[1], lim = RP_R + 2; if (rr > lim * lim) { let k = lim / Math.sqrt(rr); out[0] *= k; out[1] *= k }
  return out;
}
// fase di un fulmine: 0 calmo, 1 preavviso, 2 colpisce
export function rpBoltPhase(o, t) { let u = (t + o.ph) % BOLT_P; return u >= BOLT_P - BOLT_HIT ? 2 : u >= BOLT_P - BOLT_HIT - BOLT_WARN ? 1 : 0 }
export function rpWindAt(C, h) { let q = Math.floor(h / 60); return C.wind[q] || [0, 0] }
function near(C, lo, hi, fn) {
  let seen = null;
  for (let q = Math.max(0, Math.floor(lo / BK)); q <= Math.floor(hi / BK); q++) {
    let l = C.b[q]; if (!l) continue;
    for (let o of l) { if (seen?.has(o.i)) continue; (seen ||= new Set()).add(o.i); if (fn(o)) return }
  }
}

function ids(r) { return r.mini.rpIds || r.order }
function courseOf(r) { return rpCourse(r.mini.crownKey || 'x') }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }
export function rpFuelFor(clicks) { return clampN(FUEL_MIN + Math.floor(clicks) * FUEL_PER_CLICK, FUEL_MIN, FUEL_MAX) }

function initial(r) {
  let list = ids(r), n = list.length, m = r.mini, seed = hash(m.crownKey || 'x');
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, offs: 0 };
  // in cerchio sulla rampa di lancio (punti fissi, niente trigonometria)
  const RING = [[0, -1], [.71, -.71], [1, 0], [.71, .71], [0, 1], [-.71, .71], [-1, 0], [-.71, -.71]];
  s.players = list.map((id, i) => {
    let a = [n > 1 ? (i - (n - 1) / 2) * Math.min(2.6, 16 / (n - 1)) : 0, 0], rad = 1, clicks = m.rpClicks?.[id] || 0, fuel = rpFuelFor(clicks);
    return { id, i, x: a[0] * rad, z: a[1] * rad, a: 0, vx: 0, vz: 0, vy: 0, fuel, fuel0: fuel, clicks, maxA: 0, mask: 0, last: 0, stun: 0, inv: 0, ring: 0, turbo: 0, off: 0, chute: 0, tk: {}, rg: {}, tanks: 0, rings: 0, hits: 0, shoves: 0, turboT: 0, skill: skillOf(r, id), cmd: null, cmdT: -99, daze: 0, spin: 0 };
  });
  return s;
}
function ev(s, k, p, o = -1, x, z, h) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', x: x ?? p?.x ?? 0, z: z ?? p?.z ?? 0, h: h ?? p?.a ?? 0, o }); if (s.ev.length > 60) s.ev.splice(0, s.ev.length - 60) }

// CPU: prova 9 direzioni e guarda in avanti (più lontano se è brava), evita ostacoli, fulmini e buchi neri,
// cerca taniche e anelli. Ogni tanto si distrae (meno spesso se è brava).
const DIRS = [[0, 0], [1, 0], [-1, 0], [.5, 0], [-.5, 0]];
const PP = [0, 0];
function cpuCmd(r, s, C, p, t) {
  if (p.cmd && t - p.cmdT < 3) return p.cmd;
  p.cmdT = t;
  if (t % 14 === 0) p.daze = roll(s.seed, t, p.i * 7 + 3) < (1 - p.skill) * .3 ? t + 6 + Math.floor(roll(s.seed, t, p.i) * 8) : p.daze;
  let look = 18 + 26 * p.skill, vy = Math.max(.6, p.vy), best = -1e9, bd = DIRS[0];
  let lo = p.a - 1, hi = p.a + vy * look + 2;
  let objs = []; near(C, lo, hi, o => { objs.push(o) });
  for (let d of DIRS) {
    let sc = 0;
    for (let o of objs) {
      if (o.k === 'hole') {
        let dh = absN(o.h - p.a); if (dh > HOLE_BAND) continue;
        let fx = p.x + d[0] * LAT * H * 10, fz = p.z + d[1] * LAT * H * 10, dx = fx - o.x, dz = fz - o.z, dd = Math.sqrt(dx * dx + dz * dz);
        sc -= (1 - dh / HOLE_BAND) * 60 / (dd + 1.5); continue;
      }
      let tau = o.k === 'bolt' ? 0 : (o.h - p.a) / vy; if (o.k !== 'bolt' && (tau < 0 || tau > look)) continue;
      if (o.k === 'tank' && p.tk[o.i]) continue; if (o.k === 'ring' && p.rg[o.i]) continue;
      let mv = Math.max(0, tau - 2), fx = p.x + p.vx * H * Math.min(tau, 2) + d[0] * LAT * H * mv, fz = p.z + p.vz * H * Math.min(tau, 2) + d[1] * LAT * H * mv;
      let rr = Math.sqrt(fx * fx + fz * fz); if (rr > RP_R - PR) { let k = (RP_R - PR) / rr; fx *= k; fz *= k }
      rpObjPos(o, t + tau, PP); let dx = fx - PP[0], dz = fz - PP[1], dd = Math.sqrt(dx * dx + dz * dz);
      if (o.k === 'tank') { if (dd < 2.2) sc += 45 * (1 - tau / (look + 1)) + 10; else sc += 8 / (dd + 1) }
      else if (o.k === 'ring') { if (dd < 1.8) sc += 30 * (1 - tau / (look + 1)) + 6; else sc += 5 / (dd + 1) }
      else if (o.k === 'bolt') {
        if (absN(o.h - p.a) > BOLT_BAND + 6) continue;
        let ph = rpBoltPhase(o, t + 8); if (!ph && rpBoltPhase(o, t + 18) === 0) continue;
        let fx2 = p.x + d[0] * LAT * H * 8, fz2 = p.z + d[1] * LAT * H * 8, ex = fx2 - o.x, ez = fz2 - o.z, de = Math.sqrt(ex * ex + ez * ez);
        if (de < o.r + PR + 1.2) sc -= 120;
      }
      else { let lim = o.r + PR + .9; if (dd < lim) sc -= 140 * (1 - tau / (look + 4)) + 20 }
    }
    let fx = p.x + d[0] * 3, fz = p.z + d[1] * 3, rr = Math.sqrt(fx * fx + fz * fz);
    if (rr > RP_R - 2) sc -= (rr - RP_R + 2) * 12;
    sc -= rr * .15 + (d[0] || d[1] ? .4 : 0);
    // rimanere vicino a quello che si stava facendo (niente zig-zag)
    if (p.cmd && p.cmd.ax === d[0] && p.cmd.az === d[1]) sc += 2;
    if (sc > best) { best = sc; bd = d }
  }
  if (p.daze > t && p.cmd) return p.cmd;
  let left = TICKS - t, turbo = p.fuel > left + 50 || (p.fuel > 160 && roll(s.seed, Math.floor(t / 40), p.i + 50) < .15 * p.skill);
  return p.cmd = { ax: bd[0], az: bd[1], turbo };
}

function hit(s, p, t, o, kind) {
  let dx = p.x - o.x, dz = p.z - o.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
  let fl = kind === 'hole' ? HOLE_FUEL : HIT_FUEL;
  p.fuel = Math.max(0, p.fuel - fl); p.stun = t + (kind === 'hole' ? HOLE_STUN : STUN_T); p.inv = p.stun + INV_T; p.hits++;
  let push = kind === 'hole' ? 14 : 9; p.vx = dx / d * push; p.vz = dz / d * push; p.vy = Math.min(p.vy, .25);
  if (kind === 'hole') { p.x = o.x + dx / d * 6; p.z = o.z + dz / d * 6; let rr = Math.sqrt(p.x * p.x + p.z * p.z); if (rr > RP_R - PR) { p.x *= (RP_R - PR) / rr; p.z *= (RP_R - PR) / rr } }
  ev(s, 'hit', p, Object.keys(RP_KINDS).indexOf(kind));
}

function step(r, s, C, maps) {
  if (s.end) return;
  let t = ++s.tick;
  for (let p of s.players) {
    let cmd = maps.get(p.id)?.get(t);
    if (cmd !== undefined) { p.mask = cmd; p.last = t }
    if (p.off) { // motore spento: sale per inerzia, poi paracadute
      p.vy -= p.chute ? .02 : .05; if (!p.chute && p.vy < -.05) { p.chute = t; ev(s, 'chute', p) }
      if (p.chute) p.vy = Math.max(p.vy, -.32);
      p.a = Math.max(0, p.a + p.vy); if (p.a > p.maxA) p.maxA = p.a;
      p.vx *= .92; p.vz *= .92; p.x += p.vx * H; p.z += p.vz * H; continue;
    }
    let ax = 0, az = 0, turbo = false;
    if (cpuAt(r, p.id, t)) { let c = cpuCmd(r, s, C, p, t); ax = c.ax; az = c.az; turbo = c.turbo }
    else { if (t - p.last > 40) p.mask &= 16; ax = axOf(p.mask); turbo = !!(p.mask & 16) }
    let stun = p.stun > t;
    if (stun) { ax = 0; az = 0; turbo = false; p.spin = 1 } else p.spin = 0;
    if (turbo && !p.turbo) ev(s, 'turbo', p);
    p.turbo = turbo ? 1 : 0; if (turbo) p.turboT++;
    let k = stun ? .06 : .22; p.vx += (ax * LAT - p.vx) * k; p.vz += (az * LAT - p.vz) * k;
    let target = stun ? .35 : (turbo ? VT : V0) + (p.ring > t ? RING_ADD : 0);
    p.vy += (target - p.vy) * (target > p.vy ? .14 : .2);
    p.fuel -= stun ? 1 : turbo ? 2 : 1;
    // vento e buchi neri
    let w = rpWindAt(C, p.a), px = w[0], pz = w[1];
    near(C, p.a - 1, p.a + 1, o => {
      if (o.k !== 'hole') return; let dh = absN(o.h - p.a); if (dh > HOLE_BAND) return;
      let dx = o.x - p.x, dz = o.z - p.z, d = Math.sqrt(dx * dx + dz * dz) || 1, f = Math.min(8, 46 * (1 - dh / HOLE_BAND) / (d + 2));
      px += dx / d * f; pz += dz / d * f;
    });
    let a0 = p.a;
    p.x += (p.vx + px) * H; p.z += (p.vz + pz) * H; p.a += p.vy; if (p.a > p.maxA) p.maxA = p.a;
    p.z = 0; p.vz = 0;
    let rr = Math.sqrt(p.x * p.x + p.z * p.z);
    if (rr > RP_R - PR) { let k2 = (RP_R - PR) / rr; p.x *= k2; p.z *= k2; let nx = p.x / (RP_R - PR), nz = p.z / (RP_R - PR), vn = p.vx * nx + p.vz * nz; if (vn > 0) { p.vx -= vn * nx * 1.4; p.vz -= vn * nz * 1.4 } }
    // ostacoli, taniche, anelli
    near(C, a0 - 3, p.a + 3, o => {
      if (o.k === 'hole') {
        if (p.inv > t || absN(o.h - p.a) > 2.5) return; let dx = p.x - o.x, dz = p.z - o.z;
        if (dx * dx + dz * dz < (o.r + PR * .5) * (o.r + PR * .5)) { hit(s, p, t, o, 'hole'); return true } return;
      }
      if (o.k === 'bolt') {
        if (p.inv > t || absN(o.h - p.a) > BOLT_BAND || rpBoltPhase(o, t) !== 2) return; let dx = p.x - o.x, dz = p.z - o.z;
        if (dx * dx + dz * dz < (o.r + PR) * (o.r + PR)) { hit(s, p, t, o, 'bolt'); return true } return;
      }
      if (o.h < a0 - 1.6 || o.h > p.a + 1.6) return;
      rpObjPos(o, t, PP); let dx = p.x - PP[0], dz = p.z - PP[1], d2 = dx * dx + dz * dz, lim = o.r + PR;
      if (o.k === 'tank') { if (!p.tk[o.i] && d2 < lim * lim) { p.tk[o.i] = 1; p.tanks++; p.fuel += TANK; ev(s, 'tank', p, o.i) } return }
      if (o.k === 'ring') { if (!p.rg[o.i] && o.h >= a0 && o.h <= p.a && d2 < o.r * o.r) { p.rg[o.i] = 1; p.rings++; p.ring = t + RING_T; ev(s, 'ring', p, o.i) } return }
      if (p.inv > t || d2 >= lim * lim) return;
      hit(s, p, t, { x: PP[0], z: PP[1] }, o.k); return true;
    });
    if (p.fuel <= 0 || t >= TICKS) { p.fuel = 0; p.off = t; p.turbo = 0; s.offs++; ev(s, 'off', p) }
  }
  // spintoni tra razzi
  let live = s.players.filter(p => !p.off);
  for (let a = 0; a < live.length; a++)for (let b = a + 1; b < live.length; b++) {
    let A = live[a], B = live[b]; if (absN(A.a - B.a) > 2.2) continue;
    let dx = B.x - A.x, dz = B.z - A.z, d2 = dx * dx + dz * dz, lim = PR * 2 + .2; if (d2 >= lim * lim) continue;
    let d = Math.sqrt(d2), nx = d > .01 ? dx / d : (A.i < B.i ? 1 : -1), nz = d > .01 ? dz / d : 0, push = (lim - d) / 2;
    A.x -= nx * push; A.z -= nz * push; B.x += nx * push; B.z += nz * push;
    let rel = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
    let kA = 5 + (B.turbo ? 5 : 0) + (rel < 0 ? -rel * .4 : 0), kB = 5 + (A.turbo ? 5 : 0) + (rel > 0 ? rel * .4 : 0);
    A.vx -= nx * kA; A.vz -= nz * kA; B.vx += nx * kB; B.vz += nz * kB;
    if (A.turbo && !B.turbo && B.stun <= t) B.stun = t + SHOVE_STUN;
    if (B.turbo && !A.turbo && A.stun <= t) A.stun = t + SHOVE_STUN;
    if (t - (A.shT || 0) > 10 || t - (B.shT || 0) > 10) { A.shT = B.shT = t; A.shoves++; B.shoves++; ev(s, 'shove', A, -1, (A.x + B.x) / 2, (A.z + B.z) / 2, (A.a + B.a) / 2); s.ev.at(-1).o2 = B.id }
  }
  let lastOff = 0, all = true; for (let p of s.players) { if (!p.off) all = false; else lastOff = Math.max(lastOff, p.off) }
  if (all && t >= lastOff + 50) s.end = t;
  if (!s.end && t >= TICKS + 50) s.end = t;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
const LAST_T = TICKS + 60;
export function rpSim(r, now, extraId = '', extra = []) {
  let m = r.mini, C = courseOf(r), tick = Math.max(0, Math.min(LAST_T, Math.floor((now - m.startsAt) / DT)));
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
export function rpClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e Slittino)
// ---------------------------------------------------------------------------------------------
// clicks: { id: clic di carburante } dalla fase di carica
export function rpStart(r, now, clicks) {
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false; m.rplus = true;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':rp:' + now; m.rpIds = r.order.slice();
  m.rpClicks = Object.fromEntries(r.order.map(id => [id, Math.max(0, Math.floor(clicks?.[id] || 0))]));
  m.tourAt = now; m.startsAt = now + TOUR + 3300; m.deadline = m.startsAt + RP_MS + 60 * DT;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function rpInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'rocket' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(LAST_T, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && rpValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return [...s.players].sort((a, b) => b.maxA - a.maxA || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, height: Math.round(p.maxA * RP_ALT_M), score: Math.round(p.maxA * RP_ALT_M), clicks: p.clicks, tanks: p.tanks, rings: p.rings, hits: p.hits, shoves: p.shoves, time: (p.off || s.tick) * DT, rplus: true }));
}
export function rpRows(r, now) { let m = r.mini; return rowsOf(rpSim(r, Math.min(now, m.deadline))) }
export function rpComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'rocket' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = rpSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __rpTest = { initial, step, cpuCmd, rowsOf, rpCourse, TICKS, DT, LAST_T };


// =============================================================================================
// Vista 3D (three.js): telecamera dietro (sotto) al tuo razzo che sale; il cielo cambia colore con la quota.
// Personaggi = PNG del roster (in DOM) accanto ai razzi.
// =============================================================================================
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = t => t * t * (3 - 2 * t);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const km = a => (Math.max(0, a) * RP_ALT_M / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km';
const INKS = ['#ff4b5c', '#3b8bff', '#3fd46a', '#ffd23f', '#b46bff', '#ff8a2a', '#ff6fc8', '#38d9ff'];
const MOBILE = typeof matchMedia !== 'undefined' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const KEYX = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }, KEYZ = {};
const TURBO_KEYS = ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyJ', 'ArrowUp', 'KeyW'];
// colori del cielo per zona: [alto, basso, nebbia, stelle, luce]
const SKY = [
  { top: [.25, .56, .9], bot: [.8, .9, 1], fog: '#bcd9f5', fogN: 40, fogF: 175, stars: 0, hemi: 1.1, sun: 2.6 },
  { top: [.13, .14, .24], bot: [.38, .4, .5], fog: '#4d5168', fogN: 22, fogF: 120, stars: 0, hemi: .75, sun: 1 },
  { top: [.02, .03, .12], bot: [.12, .22, .52], fog: '#14204a', fogN: 60, fogF: 230, stars: .8, hemi: .7, sun: 2.4 },
  { top: [.005, .005, .03], bot: [.06, .03, .14], fog: '#0a0618', fogN: 60, fogF: 250, stars: 1, hemi: .6, sun: 2.2 }
];
let view = null;

const css = `
.rp-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.rp-stage{position:relative;height:clamp(420px,calc(100svh - 70px),900px);border-radius:24px;overflow:hidden;background:#0b1430;border:3px solid #fff;box-shadow:0 0 0 5px #3a2a8a,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.rp-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.rp-chars{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.rp-ch{position:absolute;left:0;top:0;will-change:transform;display:flex;align-items:center;gap:3px;padding:2px 7px 2px 2px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 10px #0007;font:1000 12px system-ui;white-space:nowrap;transform-origin:0 50%}
.rp-ch.me{background:#160c3a;border-color:var(--ink)}
.rp-ch.dim{opacity:.55}
.rp-ch img,.rp-ch .fb{width:22px;height:22px;border-radius:50%;object-fit:contain;object-position:center top;background:radial-gradient(circle at 40% 30%,#fff,var(--ink) 80%);display:grid;place-items:center;font-size:.8rem}
.rp-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#160c3ae0;font-weight:900}
.rp-top{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none;z-index:4}
.rp-chip{display:flex;align-items:center;gap:4px;padding:2px 9px 2px 2px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 0 #0004,0 4px 12px #0005;color:#fff;font-weight:1000;text-shadow:0 1px 2px #0009;font-size:.8rem}
.rp-chip.me{outline:3px solid #fff8;outline-offset:1px;transform:scale(1.06)}
.rp-chip.off{filter:saturate(.45) brightness(.85)}
.rp-chip i{font-style:normal}
.rp-av{flex:none;width:24px;height:24px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.85rem}
.rp-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.rp-alt{position:absolute;left:10px;top:46px;z-index:4;pointer-events:none;padding:4px 14px 6px;border-radius:16px;background:linear-gradient(180deg,#1c1450e0,#0a0820e0);border:2px solid #b9a8ff;box-shadow:0 4px 14px #0006;min-width:120px}
.rp-alt small{display:block;font:900 .6rem system-ui;letter-spacing:.16em;color:#cfc4ff}
.rp-alt b{display:block;font:1000 1.6rem ui-monospace,Menlo,monospace;color:#fff;line-height:1.1}
.rp-alt em{display:block;font:900 .74rem system-ui;font-style:normal;color:#ffe48a}
.rp-pos{position:absolute;left:10px;top:136px;z-index:4;pointer-events:none;padding:0 12px;border-radius:12px;background:#ffffffe0;color:#2a1670;font:1000 1.4rem system-ui;font-style:italic;box-shadow:0 4px 12px #0004}
.rp-pos small{font-size:.55em;opacity:.7}
.rp-timer{position:absolute;right:10px;top:46px;z-index:4;pointer-events:none;padding:2px 14px;border-radius:14px;background:#0a0820d0;border:2px solid #b9a8ff;font:1000 1.2rem ui-monospace,Menlo,monospace;color:#e6deff;box-shadow:0 4px 14px #0006}
.rp-wind{position:absolute;right:10px;top:88px;z-index:4;pointer-events:none;display:none;align-items:center;gap:6px;padding:3px 12px;border-radius:999px;background:#2a2e48e0;border:2px solid #cfd6ff;font:900 .8rem system-ui}
.rp-wind.on{display:flex}.rp-wind span{display:inline-block;font-size:1.2rem;transition:transform .3s}
.rp-fuel{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:5;width:min(420px,52%);pointer-events:none;text-align:center}
.rp-fuel small{display:flex;justify-content:space-between;white-space:nowrap;gap:8px;font:1000 .72rem system-ui;letter-spacing:.06em;text-shadow:0 1px 3px #000;margin:0 4px 3px}
.rp-fuel .bar{height:18px;border-radius:10px;background:#0a0820c8;border:2px solid #fff;overflow:hidden;box-shadow:0 4px 14px #0007}
.rp-fuel .bar i{display:block;height:100%;width:var(--f,100%);background:linear-gradient(90deg,#ffb02e,#ffe36a);transition:width .12s linear}
.rp-fuel.low .bar i{background:linear-gradient(90deg,#ff3b3b,#ff8a5a);animation:rp-blink .4s infinite alternate}
.rp-fuel.turbo .bar i{background:linear-gradient(90deg,#3ad6ff,#b6f3ff)}
.rp-fuel.turbo .bar{box-shadow:0 0 16px #3ad6ff,0 4px 14px #0007}
@keyframes rp-blink{to{opacity:.55}}
.rp-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.rp-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #2a1670;text-shadow:0 8px 0 #2a1670,0 0 40px #b46bff;animation:rp-beat .9s ease both}
.rp-count span.go{color:#ffe48a}
@keyframes rp-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.rp-banner{position:absolute;left:50%;top:clamp(150px,34%,300px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:9px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.5vw,1.5rem);max-width:92%;background:linear-gradient(180deg,#fff,#e6deff);color:#2a1670;box-shadow:0 10px 30px #0006;animation:rp-pop .35s cubic-bezier(.2,1.5,.4,1)}
.rp-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.rp-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a6a);color:#4a0a0a}
.rp-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.rp-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00}
.rp-banner.zone{background:linear-gradient(180deg,#2a1670f0,#120a36f0);color:#fff;border:2px solid #ffe48a}
@keyframes rp-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.rp-intro{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);z-index:6;width:min(600px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2a1670f2,#0a0820f2);border:3px solid #cfc4ff;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:rp-rise .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes rp-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.rp-intro small{letter-spacing:.2em;font-weight:900;color:#cfc4ff;font-size:.62rem}
.rp-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;font-style:italic;color:#fff;text-shadow:0 3px 0 #2a1670}
.rp-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.rp-intro p b{color:#ffe48a}
.rp-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.rp-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.74rem;font-weight:900}
.rp-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff44 0 28%,#2a167088 70%);border:2px solid #ffffffa0;box-shadow:0 6px 18px #0005;touch-action:none}
.rp-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#cfc4ff) 55%,#2a1670);box-shadow:0 4px 12px #0008;pointer-events:none}
.rp-turbo{position:absolute;z-index:7;right:16px;bottom:24px;width:112px;height:112px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:radial-gradient(circle at 35% 30%,#d8f8ff,#2ab4ff 60%,#1a3a9a);border:3px solid #e6f6ff;box-shadow:0 6px 0 #12305a,0 10px 24px #0007}
.rp-turbo b{line-height:1.05}.rp-turbo small{display:block;font-size:.55rem;opacity:.85}
.rp-turbo.on{transform:translateY(3px);box-shadow:0 3px 0 #12305a,0 0 24px #3ad6ff}
.rp-help{position:absolute;z-index:4;left:50%;bottom:52px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#0a0820b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.rp-spect .rp-pad,.rp-spect .rp-turbo,.rp-spect .rp-help{display:none}
.rp-watch{position:absolute;left:50%;bottom:58px;transform:translateX(-50%);z-index:5;display:none;padding:4px 14px;border-radius:999px;background:#0a0820c8;font-weight:900;font-size:.85rem;pointer-events:none;white-space:nowrap}
.rp-spect .rp-watch{display:block}
.rp-flash{position:absolute;inset:0;z-index:3;pointer-events:none;background:#e8f0ff;opacity:0}
.rp-hurt{position:absolute;inset:0;z-index:3;pointer-events:none;box-shadow:inset 0 0 90px 30px #ff2a2a;opacity:0;transition:opacity .25s}
.rp-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.rp-pad{opacity:.45}.rp-turbo{width:96px;height:96px;opacity:.85}}
@media(pointer:coarse){.rp-help{display:none}}
@media(max-width:980px){.rp-stage{height:calc(100svh - 24px);min-height:380px;border-radius:18px}}
@media(max-width:560px){
.rp-banner{top:28%;font-size:1rem;padding:6px 14px;max-width:80%}.rp-chip{font-size:.7rem;padding:2px 6px 2px 2px}.rp-av{width:20px;height:20px}.rp-pad{width:136px;height:136px;left:10px;bottom:14px}.rp-stick{width:54px;height:54px}.rp-turbo{width:100px;height:100px;right:10px;bottom:22px}
.rp-alt{top:auto;bottom:178px;left:10px;min-width:0;padding:3px 10px 4px}.rp-alt b{font-size:1.2rem}.rp-pos{top:auto;bottom:146px;font-size:1.1rem}.rp-timer{top:auto;bottom:178px;font-size:1rem}.rp-wind{top:auto;bottom:146px}
.rp-fuel{bottom:auto;top:46px;width:70%}.rp-fuel small{font-size:.62rem}.rp-intro{transform:translateX(-50%) scale(.82);transform-origin:50% 100%;bottom:2%}}
@media(max-height:520px) and (orientation:landscape){
.rp-banner{top:30%;font-size:.95rem;padding:5px 14px}.rp-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.rp-pad{width:124px;height:124px;left:12px;bottom:12px}.rp-turbo{width:90px;height:90px;bottom:16px}.rp-intro{transform:translateX(-50%) scale(.72);transform-origin:50% 100%;bottom:2%}.rp-chip{font-size:.7rem}.rp-chip .rp-av{width:20px;height:20px}.rp-alt{top:40px;padding:2px 10px}.rp-alt b{font-size:1.15rem}.rp-pos{top:104px;font-size:1.05rem}.rp-timer{top:40px;font-size:1rem}.rp-wind{top:78px}.rp-fuel{width:40%;bottom:10px}.rp-help{display:none}}
`;

export function rpDispose() {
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
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? rpSim(v.r, now, v.ctx.uid, v.pending) : rpSim(v.r, now) }
function active(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.off && !v.sim?.end }
function flying(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && active(v) }
function inkOf(i) { return INKS[i % INKS.length] }

export function rpView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    rpDispose();
    if (!document.getElementById('rp-style')) { let st = document.createElement('style'); st.id = 'rp-style'; st.textContent = css; document.head.append(st) }
    let list = ids(r);
    ctx.app.innerHTML = `<section class="rp-wrap"><div class="rp-stage" id="rp-stage"><div class="rp-chars" id="rp-chars"></div><div class="rp-flash" id="rp-flash"></div><div class="rp-hurt" id="rp-hurt"></div>
<div class="rp-top" id="rp-top"></div><div class="rp-alt" id="rp-alt"><small>QUOTA</small><b>0,0 km</b><em>☁️ Cielo</em></div><div class="rp-pos" id="rp-pos"></div><div class="rp-timer" id="rp-timer">1:15</div><div class="rp-wind" id="rp-wind"><span>➜</span>Vento</div>
<div class="rp-fuel" id="rp-fuel"><small><span>⛽ CARBURANTE</span><span id="rp-fuel-s">0 s</span></small><div class="bar"><i></i></div></div>
<div class="rp-intro" id="rp-intro"><small>STAR PARTY · MINIGIOCO PLUS</small><h2>🚀 RAZZI AL DECOLLO PLUS!</h2>
<p>Questa volta <b>il razzo lo piloti tu</b>! Sali più in alto che puoi: quando il serbatoio è vuoto si apre il paracadute. Vince chi arriva più in alto.</p>
<div class="rp-legend"><span>⛽ Tanica = più carburante</span><span>🟡 Anello = spinta gratis</span><span>🔥 TURBO: sali veloce, consumi il doppio</span><span>💥 Se sbatti perdi carburante</span><span>☁️ ⛈️ 🛰️ 🌌 Quattro zone</span></div>
<p>Spostati a destra e sinistra con A/D o ← → · TURBO tenendo premuto SPAZIO o ↑ (su telefono il pad e il pulsante TURBO).</p></div>
<div class="rp-count" id="rp-count"><span>3</span></div><div class="rp-banner" id="rp-banner"></div>
<div class="rp-watch" id="rp-watch"></div><div class="rp-fallback" id="rp-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
<div class="rp-pad" id="rp-pad" role="application" aria-label="Direzione"><div class="rp-stick" id="rp-stick"></div></div>
<button class="rp-turbo" id="rp-turbo" aria-label="Turbo"><b>🔥 TURBO<small>TIENI PREMUTO</small></b></button>
<p class="rp-help">A/D o ← → per spostarti · tieni premuto SPAZIO o ↑ per il TURBO</p>
</div></section>`;
    let stage = ctx.app.querySelector('#rp-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, C: courseOf(r), imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padZ: 0, turboTouch: false, raf: 0, lastFrame: 0, disp: new Map(), evSeen: 0, count: -1, shake: 0, hudAt: 0, w: 0, h: 0, bot: /rpbot/.test(location.hash), time: 0, recapShown: false, endShown: false, cam: null, watch: '', objMesh: new Map(), zone: -1, flash: 0, hurt: 0 };
    if (v.bot || /rpidle/.test(location.hash)) window.__rpView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    let chars = stage.querySelector('#rp-chars');
    list.forEach((id, i) => {
      let ch = ctx.roster?.[r.players[id]?.char], el = document.createElement('div'), ink = inkOf(i);
      el.className = 'rp-ch' + (id === ctx.uid ? ' me' : ''); el.style.setProperty('--ink', ink); el.style.display = 'none';
      if (ch?.img) { let im = document.createElement('img'); im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.alt = ''; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else { im.replaceWith(Object.assign(document.createElement('span'), { className: 'fb', textContent: ch.icon || '★' })) } }; im.src = ch.img; el.append(im) }
      else el.insertAdjacentHTML('beforeend', `<span class="fb">${esc(ch?.icon || '★')}</span>`);
      el.insertAdjacentHTML('beforeend', `<span>${id === ctx.uid ? 'TU' : esc((r.players[id]?.name || '').slice(0, 10))}</span>`);
      chars.append(el);
      v.imgs[id] = { el, icon: ch?.icon || '★', src: ch?.img || '', color: ink };
    });
    stage.querySelector('#rp-pad').style.setProperty('--ink', v.imgs[ctx.uid]?.color || '#cfc4ff');
    if (!playing(v)) stage.classList.add('rp-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    sharedPad({ pad: stage.querySelector('#rp-pad'), stick: stage.querySelector('#rp-stick'), on, axis: 'x', set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    let tb = stage.querySelector('#rp-turbo');
    on(tb, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); v.turboTouch = true; tb.classList.add('on'); try { tb.setPointerCapture(e.pointerId) } catch { } }, { passive: false });
    for (let ty of ['pointerup', 'pointercancel', 'lostpointercapture']) on(tb, ty, () => { v.turboTouch = false; tb.classList.remove('on') });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (KEYX[e.code] !== undefined || KEYZ[e.code] !== undefined || TURBO_KEYS.includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => { v.keys.clear(); v.turboTouch = false });
    on(stage, 'pointerdown', () => unlockAudio(v));
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#rp-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Razzi Plus 3D non disponibile', e); stage.querySelector('#rp-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) rpDispose(); return }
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
function sampleInput(v) {
  if (!flying(v)) return;
  let cur = curTick(v), x = 0, z = 0;
  for (let c in KEYX) if (v.keys.has(c)) x += KEYX[c];
  for (let c in KEYZ) if (v.keys.has(c)) z += KEYZ[c];
  if (!x) x = v.padX; z = 0;
  let turbo = v.turboTouch || TURBO_KEYS.some(k => v.keys.has(k));
  let mask = rpMaskFor(clamp(x, -1, 1), clamp(z, -1, 1), turbo);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#rpbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && !me.off) { let b = v.botState ||= { cmd: null, cmdT: -99, daze: 0 }, q = { ...me, skill: 1, cmd: b.cmd, cmdT: b.cmdT, daze: 0 }, c = cpuCmd(v.r, v.sim, v.C, q, v.sim.tick + 1); b.cmd = q.cmd; b.cmdT = q.cmdT; mask = rpMaskFor(c.ax, c.az, c.turbo) }
  }
  if (mask === v.lastMask) return;
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > LAST_T) return;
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Razzi Plus: invio comandi', e) } }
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
    // rombo del motore continuo (volume regolato nel frame)
    let src = c.createBufferSource(); src.buffer = buf; src.loop = true; let fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 380; let eg = c.createGain(); eg.gain.value = 0; src.connect(fl).connect(eg).connect(master); src.start();
    v.audio = { ctx: c, master, noise: buf, engine: eg, engineF: fl };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('rocket', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'tank') { [660, 880, 1320].forEach((f, i) => tone('triangle', f, f * 1.02, .12, .22, i * .06)); noise('highpass', 2000, 5000, .2, .08) }
  else if (kind === 'ring') { tone('sine', 520, 1560, .45, .25); tone('triangle', 780, 2340, .45, .12, .05) }
  else if (kind === 'hit') { noise('lowpass', 2400, 120, .5, 1); tone('square', 220, 60, .35, .14) }
  else if (kind === 'bolt') { noise('lowpass', 6000, 100, 1.1, 1.3); tone('sawtooth', 90, 40, .9, .2) }
  else if (kind === 'thunder') { noise('lowpass', 700, 60, 1.6, .5 * k) }
  else if (kind === 'hole') { tone('sine', 300, 40, 1.2, .35); noise('bandpass', 1200, 100, 1.2, .5, 0, 2) }
  else if (kind === 'shove') { noise('bandpass', 900, 300, .25, .5, 0, 1.4); tone('square', 160, 90, .18, .1) }
  else if (kind === 'turbo') { noise('bandpass', 400, 2600, .5, .4, 0, 1); tone('sawtooth', 180, 520, .4, .06) }
  else if (kind === 'off') { tone('sine', 440, 110, .8, .25); noise('lowpass', 900, 100, .6, .3) }
  else if (kind === 'chute') { noise('highpass', 1500, 400, .35, .35); tone('triangle', 520, 780, .2, .12, .1) }
  else if (kind === 'zone') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .2, .2, i * .09)) }
  else if (kind === 'launch') { noise('lowpass', 1600, 120, 2.4, 1.1); tone('sawtooth', 70, 140, 2, .18) }
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw) { let c = document.createElement('canvas'); c.width = w; c.height = h; let g = c.getContext('2d'); draw(g, w, h); let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t }
function prng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const SKY_FRAG = `uniform vec3 uTop;uniform vec3 uBot;uniform float uStars;uniform float uFlash;uniform float uTime;varying vec3 vD;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){vec3 d=normalize(vD);float y=d.y*.5+.5;vec3 col=mix(uBot,uTop,smoothstep(.15,.95,y));
 if(uStars>0.){vec3 q=floor(d*190.);float s=h3(q);float st=smoothstep(.9965,1.,s)*(.6+.4*sin(uTime*2.+s*40.));col+=vec3(st)*uStars*1.6;
  float neb=h3(floor(d*7.))*h3(floor(d*13.+3.));col+=vec3(.35,.12,.5)*neb*.18*uStars;}
 col+=vec3(.75,.8,1.)*uFlash;gl_FragColor=vec4(col,1.);}`;

// Prato vero intorno alla rampa (erba con rilievo, ciuffi, alberi e cespugli Quaternius CC0) e luce HDR del cielo.
function decorate(v, T) {
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    X.dressScene(T, v.renderer, v.scene, 'sky', .35);
    let m = v.grassDisc.material, s = X.surface(T, 'grass', [111, 191, 90], { bump: 1.6 });
    m.map = s.map.clone(); m.map.repeat.set(70, 70); m.map.needsUpdate = true; m.normalMap = s.normalMap.clone(); m.normalMap.repeat.set(70, 70); m.normalMap.needsUpdate = true; m.normalScale = new T.Vector2(.7, .7); m.color.set('#ffffff'); m.needsUpdate = true;
    let pts = X.scatterPoints(5, MOBILE ? 900 : 2600, R => { let a = R() * 6.283, r = 10 + R() * 40; return { x: Math.cos(a) * r, z: Math.sin(a) * r } }, p => Math.hypot(p.x + 10.5, p.z + 2) > 3);
    let gr = X.makeGrass(T, { count: pts.length, rMin: 0, rMax: 1, seed: 3, height: .6, blades: MOBILE ? 3 : 5 }), mm = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    pts.forEach((pt, i) => { let h = .6 * (.7 + (i * .618 % 1) * .7); q.setFromAxisAngle(up, i * 2.4); p.set(pt.x, -2.2, pt.z); sc.set(h, h, h); mm.compose(p, q, sc); gr.setMatrixAt(i, mm) });
    gr.count = pts.length; gr.instanceMatrix.needsUpdate = true; gr.computeBoundingSphere(); v.ground.add(gr); v.grass = gr;
    return X.loadKit('./models/kit-forest.glb').then(kit => {
      if (view !== v) return;
      let specs = {}, nm = ['CommonTree_1', 'CommonTree_2', 'PineTree_1', 'CommonTree_3', 'BirchTree_1', 'PineTree_3'], pr = ['Bush_1', 'Flowers', 'Rock_Moss_1', 'BushBerries_1', 'Plant_3'];
      X.scatterPoints(8, MOBILE ? 50 : 110, R => { let a = R() * 6.283, r = 26 + R() * 90; return { x: Math.cos(a) * r, z: Math.sin(a) * r, r: R() } }).forEach((pt, i) => (specs[nm[i % nm.length]] ||= []).push({ x: pt.x, y: -2.2, z: pt.z, s: 2.4 + pt.r * 1.6, ry: i * 2.1 }));
      X.scatterPoints(9, MOBILE ? 30 : 70, R => { let a = R() * 6.283, r = 11 + R() * 30; return { x: Math.cos(a) * r, z: Math.sin(a) * r, r: R() } }).forEach((pt, i) => (specs[pr[i % pr.length]] ||= []).push({ x: pt.x, y: -2.2, z: pt.z, s: 1.8 + pt.r, ry: i }));
      v.ground.add(X.placeKit(T, kit, specs, { shadow: !MOBILE }));
    });
  }).catch(e => console.warn('Razzi Plus: dettagli 3D non caricati', e));
}

function build(v, T) {
  let stage = v.stage;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.setClearColor('#bcd9f5');
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene();
  scene.userData.spFxNoMotes = true; scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .12;
  scene.fog = new T.Fog('#bcd9f5', 40, 175);
  v.camera = new T.PerspectiveCamera(62, 1, .1, 1400);
  let skyU = v.skyU = { uTop: { value: new T.Vector3(...SKY[0].top) }, uBot: { value: new T.Vector3(...SKY[0].bot) }, uStars: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 } };
  let sky = new T.Mesh(new T.SphereGeometry(1000, 32, 16), new T.ShaderMaterial({ uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD;void main(){vD=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_FRAG }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky); v.sky = sky;
  let hemi = v.hemi = new T.HemisphereLight('#dfeaff', '#6a7a9a', 1.1); scene.add(hemi);
  let sun = v.sun = new T.DirectionalLight('#fff3dc', 2.6); sun.position.set(30, 60, 20); scene.add(sun, sun.target);
  const M = o => new T.MeshStandardMaterial(o);
  const glowTex = canvasTex(T, 64, 64, (g, w, h) => { let gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  v.glowTex = glowTex;
  const cloudTex = canvasTex(T, 256, 128, (g, w, h) => { let R = prng(7); for (let i = 0; i < 26; i++) { let x = w * (.15 + .7 * R()), y = h * (.45 + .25 * (R() - .5)), rr = 18 + R() * 34, gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) } });

  // ---- rampa di lancio e terreno (visibili solo all'inizio)
  let ground = new T.Group(); scene.add(ground); v.ground = ground;
  let grass = new T.Mesh(new T.CircleGeometry(420, 48), M({ color: '#6fbf5a', roughness: 1 })); grass.rotation.x = -Math.PI / 2; grass.position.y = -2.2; ground.add(grass); v.grassDisc = grass;
  let pad = new T.Mesh(new T.CylinderGeometry(8, 8.6, .8, 40), M({ color: '#d8dde8', roughness: .7 })); pad.position.y = -1.9; ground.add(pad);
  let padRing = new T.Mesh(new T.TorusGeometry(6.5, .18, 8, 48), M({ color: '#ffcf3a', emissive: '#ff9a1a', emissiveIntensity: .6 })); padRing.rotation.x = Math.PI / 2; padRing.position.y = -1.45; ground.add(padRing);
  let tower = new T.Group(); let tMat = M({ color: '#e0463c', roughness: .6, metalness: .3 });
  for (let k = 0; k < 4; k++) { let leg = new T.Mesh(new T.BoxGeometry(.25, 14, .25), tMat); leg.position.set(k % 2 ? 1 : -1, 5, k > 1 ? 1 : -1); tower.add(leg) }
  for (let y = 0; y < 13; y += 2) { let bar = new T.Mesh(new T.BoxGeometry(2.2, .15, 2.2), tMat); bar.position.y = y - 1; tower.add(bar) }
  tower.position.set(-10.5, -1.6, -2); ground.add(tower);
  let R0 = prng(11), bMat = [M({ color: '#cfd8ea' }), M({ color: '#a9b6d6' }), M({ color: '#f2d7b0' })];
  for (let i = 0; i < 46; i++) { let a = R0() * Math.PI * 2, d = 40 + R0() * 120, hh = 4 + R0() * 22, b = new T.Mesh(new T.BoxGeometry(4 + R0() * 6, hh, 4 + R0() * 6), bMat[i % 3]); b.position.set(Math.cos(a) * d, -2.2 + hh / 2, Math.sin(a) * d); ground.add(b) }
  for (let i = 0; i < 30; i++) { let a = R0() * Math.PI * 2, d = 16 + R0() * 60, tr = new T.Mesh(new T.ConeGeometry(1.4, 4, 7), M({ color: '#3f9a4a', flatShading: true })); tr.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); ground.add(tr) }

  // ---- anelli guida del corridoio (danno il senso della velocità)
  v.guides = [];
  let gMat = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .22, depthWrite: false });
  for (let k = 0; k < 9; k++) { let g = new T.Mesh(new T.TorusGeometry(RP_R + .6, .07, 6, 64), gMat); g.rotation.x = Math.PI / 2; scene.add(g); v.guides.push(g) }
  v.gMat = gMat;
  // bordi del corridoio (si vedono bene di lato)
  let railM = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35, depthWrite: false, fog: false });
  v.rails = [-1, 1].map(sg => { let m = new T.Mesh(new T.BoxGeometry(.18, 140, .18), railM); m.position.x = sg * (RP_R + .2); scene.add(m); return m });
  v.railM = railM;

  // ---- nuvole (fuori dal corridoio e qualche velo dentro)
  v.clouds = [];
  let R1 = prng(23);
  for (let h = 10; h < RP_ZONES[2].from - 20; h += 7) {
    let storm = rpZoneAt(h) === 1, mat = new T.SpriteMaterial({ map: cloudTex, color: storm ? '#7d8299' : '#ffffff', transparent: true, opacity: storm ? .85 : .9, depthWrite: false, fog: true });
    let inside = R1() < .1, a = R1() * Math.PI * 2, d = inside ? R1() * (RP_R - 2) : RP_R + 4 + R1() * 34, sp = new T.Sprite(mat), sc = inside ? 9 + R1() * 6 : 16 + R1() * 26;
    if (inside) mat.opacity = storm ? .3 : .22;
    sp.scale.set(sc, sc * .5, 1); sp.userData.op = mat.opacity; sp.position.set(Math.cos(a) * d, h + R1() * 6, Math.sin(a) * d); scene.add(sp); v.clouds.push(sp);
  }
  // ---- pianeta con anelli e luna (lontani, seguono la telecamera)
  let planet = v.planet = new T.Group();
  let pTex = canvasTex(T, 256, 128, (g, w, h) => { let R = prng(5); for (let y = 0; y < h; y += 4) { let c = 150 + R() * 60; g.fillStyle = `rgb(${c + 40},${c - 10},${c - 60})`; g.fillRect(0, y, w, 4 + R() * 6) } });
  planet.add(new T.Mesh(new T.SphereGeometry(40, 32, 16), new T.MeshStandardMaterial({ map: pTex, roughness: 1, fog: false })));
  let pr = new T.Mesh(new T.RingGeometry(52, 74, 64), new T.MeshBasicMaterial({ color: '#e8cfa0', transparent: true, opacity: .55, side: T.DoubleSide, fog: false })); pr.rotation.x = Math.PI / 2.4; planet.add(pr);
  scene.add(planet); planet.visible = false;

  // ---- materiali e geometrie condivise per gli oggetti del cielo
  let G = v.G = {
    birdBody: new T.SphereGeometry(.45, 12, 8), wing: new T.BoxGeometry(1.25, .07, .5), beak: new T.ConeGeometry(.12, .35, 6),
    env: new T.SphereGeometry(2.4, 20, 14), basket: new T.BoxGeometry(1, .8, 1),
    cloud: new T.SphereGeometry(2.6, 12, 8), boltCol: new T.CylinderGeometry(1, 1, 1, 16, 1, true), boltSeg: new T.CylinderGeometry(.13, .13, 1, 5),
    satBody: new T.BoxGeometry(1.1, 1.1, 1.4), panel: new T.BoxGeometry(2.4, .06, 1), dish: new T.ConeGeometry(.45, .35, 12, 1, true),
    junk: new T.DodecahedronGeometry(.9, 0), meteor: (() => { let g = new T.IcosahedronGeometry(1.55, 1), p = g.attributes.position, R = prng(31); for (let i = 0; i < p.count; i++) { let k = .82 + R() * .3; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) } g.computeVertexNormals(); return g })(),
    trail: new T.ConeGeometry(.95, 3.6, 10, 1, true), hole: new T.SphereGeometry(1.4, 24, 16), disk: new T.RingGeometry(1.7, 6.5, 64, 1),
    can: new T.BoxGeometry(.9, 1.15, .45), handle: new T.TorusGeometry(.22, .07, 6, 12), cap: new T.CylinderGeometry(.12, .12, .25, 8),
    ring: new T.TorusGeometry(2.4, .22, 10, 40)
  };
  let MT = v.MT = {
    bird: M({ color: '#4a4f66', roughness: .8 }), birdW: M({ color: '#e9edf5', roughness: .8 }), stormBird: M({ color: '#1e2130', roughness: .8 }), beak: M({ color: '#ffb02e' }),
    basket: M({ color: '#8a5a2a', roughness: .9 }), cloud: M({ color: '#7a7f98', roughness: 1, flatShading: true, emissive: '#2a2e44', emissiveIntensity: .5 }),
    warn: new T.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: .2, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false }),
    bolt: new T.MeshBasicMaterial({ color: '#e8f2ff', fog: false }),
    sat: M({ color: '#d9b24a', metalness: .8, roughness: .35 }), panel: M({ color: '#1d3f9a', metalness: .4, roughness: .3, emissive: '#0a2a7a', emissiveIntensity: .5 }), dish: M({ color: '#e8eaf0', side: T.DoubleSide }),
    junk: M({ color: '#8d8f98', metalness: .6, roughness: .5, flatShading: true }),
    meteor: M({ color: '#6a3a26', roughness: .95, flatShading: true, emissive: '#ff4a10', emissiveIntensity: .25 }),
    trail: new T.MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: .28, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }),
    hole: new T.MeshBasicMaterial({ color: '#000000' }),
    disk: new T.MeshBasicMaterial({ map: canvasTex(T, 256, 256, (g, w, h) => { let gr = g.createRadialGradient(w / 2, h / 2, w * .13, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,150,60,.95)'); gr.addColorStop(.55, 'rgba(190,60,200,.6)'); gr.addColorStop(1, 'rgba(60,20,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 18; i++) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, w * (.18 + i * .018), i, i + 2.4); g.stroke() } }), transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false }),
    can: M({ color: '#e8282e', roughness: .4, metalness: .2, emissive: '#7a0a0a', emissiveIntensity: .4 }), capM: M({ color: '#ffd23f' }),
    glow: new T.SpriteMaterial({ map: glowTex, color: '#ffd76a', transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    ring: M({ color: '#ffd23f', emissive: '#ffae00', emissiveIntensity: 1.1, metalness: .5, roughness: .3 })
  };
  let envMats = ['#ff5a5a', '#ffb02e', '#3fb6ff', '#7ad94a', '#c66bff'].map((c, i) => M({ map: canvasTex(T, 128, 64, (g, w, h) => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#fff6e0' : c; g.fillRect(k * w / 8, 0, w / 8, h) } }), roughness: .8 }));
  v.envMats = envMats;

  // ---- razzi
  v.rockets = new Map();
  ids(v.r).forEach((id, i) => v.rockets.set(id, makeRocket(v, T, inkOf(i))));

  // ---- particelle (scia dei motori, scintille)
  let N = MOBILE ? 500 : 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  let geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  let pts = new T.Points(geo, new T.PointsMaterial({ size: 1.1, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true }));
  pts.frustumCulled = false; scene.add(pts);
  v.pt = { N, pos, col, geo, pts, life: new Float32Array(N), max: new Float32Array(N), vel: new Float32Array(N * 3), c0: new Float32Array(N * 3), next: 0 };
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -9999;

  resize(v);
  v.ready = true;
  decorate(v, T);
}
function makeRocket(v, T, ink) {
  let g = new T.Group(), M = o => new T.MeshStandardMaterial(o);
  let white = M({ color: '#f4f6fb', roughness: .35, metalness: .25 }), color = M({ color: ink, roughness: .4, metalness: .2 }), dark = M({ color: '#3a3f52', roughness: .5, metalness: .6 });
  let body = new T.Mesh(new T.CylinderGeometry(.55, .6, 2.2, 20), white); g.add(body);
  let band = new T.Mesh(new T.CylinderGeometry(.565, .585, .35, 20), color); band.position.y = -.45; g.add(band);
  let nose = new T.Mesh(new T.ConeGeometry(.55, 1.1, 20), color); nose.position.y = 1.65; g.add(nose);
  let win = new T.Mesh(new T.SphereGeometry(.24, 12, 8), M({ color: '#8fd8ff', emissive: '#3a9aff', emissiveIntensity: .6, metalness: .3, roughness: .1 })); win.position.set(0, .45, -.5); win.scale.z = .5; g.add(win);
  for (let k = 0; k < 3; k++) { let fin = new T.Mesh(new T.BoxGeometry(.08, .8, .7), color); let a = k * Math.PI * 2 / 3; fin.position.set(Math.sin(a) * .62, -.85, Math.cos(a) * .62); fin.rotation.y = a; g.add(fin) }
  let noz = new T.Mesh(new T.CylinderGeometry(.32, .45, .4, 14), dark); noz.position.y = -1.3; g.add(noz);
  let fl = new T.Group(); fl.position.y = -1.5; g.add(fl);
  let f1 = new T.Mesh(new T.ConeGeometry(.42, 1.8, 14, 1, true), new T.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: .85, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
  f1.rotation.x = Math.PI; f1.position.y = -.9; fl.add(f1);
  let f2 = new T.Mesh(new T.ConeGeometry(.22, 1.1, 10, 1, true), new T.MeshBasicMaterial({ color: '#fff4c0', transparent: true, opacity: .95, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
  f2.rotation.x = Math.PI; f2.position.y = -.55; fl.add(f2);
  let gl = new T.Sprite(new T.SpriteMaterial({ map: v.glowTex, color: '#ffb050', transparent: true, depthWrite: false, blending: T.AdditiveBlending })); gl.scale.set(1.7, 1.7, 1); gl.position.y = -.9; fl.add(gl);
  // paracadute
  let chute = new T.Group(); chute.position.y = 2.2; chute.visible = false; g.add(chute);
  let can = new T.Mesh(new T.SphereGeometry(2.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M({ map: canvasTex(T, 128, 32, (q, w, h) => { for (let k = 0; k < 8; k++) { q.fillStyle = k % 2 ? '#ffffff' : ink; q.fillRect(k * w / 8, 0, w / 8, h) } }), side: T.DoubleSide, roughness: .8 }));
  can.position.y = 2.2; can.scale.y = .55; chute.add(can);
  let lineM = new T.LineBasicMaterial({ color: '#ffffff' }), lp = [];
  for (let k = 0; k < 6; k++) { let a = k * Math.PI / 3; lp.push(0, 0, 0, Math.cos(a) * 2.1, 2.2, Math.sin(a) * 2.1) }
  let lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); chute.add(new T.LineSegments(lg, lineM));
  g.scale.setScalar(1.35); v.scene.add(g);
  return { g, fl, f1, f2, gl, chute, color };
}
function objMesh(v, o) {
  let T = v.T, G = v.G, MT = v.MT, g = new T.Group(), R = prng(o.i * 77 + 5);
  if (o.k === 'bird') {
    let mat = o.storm ? MT.stormBird : MT.bird, b = new T.Mesh(G.birdBody, mat); b.scale.set(.9, .8, 1.5); g.add(b);
    let wl = new T.Group(), wr = new T.Group(), a = new T.Mesh(G.wing, MT.birdW), c = new T.Mesh(G.wing, MT.birdW); a.position.x = -.62; c.position.x = .62; wl.add(a); wr.add(c); g.add(wl, wr);
    let bk = new T.Mesh(G.beak, MT.beak); bk.rotation.x = -Math.PI / 2; bk.position.z = -.75; g.add(bk);
    g.userData.wings = [wl, wr]; g.scale.setScalar(1.25);
  } else if (o.k === 'balloon') {
    let e = new T.Mesh(G.env, v.envMats[o.i % v.envMats.length]); e.scale.y = 1.15; g.add(e);
    let bs = new T.Mesh(G.basket, MT.basket); bs.position.y = -3.4; g.add(bs);
    let fire = new T.Sprite(MT.glow); fire.scale.set(1.4, 1.4, 1); fire.position.y = -2.7; g.add(fire);
  } else if (o.k === 'bolt') {
    for (let k = 0; k < 4; k++) { let c = new T.Mesh(G.cloud, MT.cloud); c.position.set((R() - .5) * 4, BOLT_BAND + 2 + R() * 1.5, (R() - .5) * 4); c.scale.set(.8 + R() * .3, .45 + R() * .15, .8 + R() * .3); g.add(c) }
    let col = new T.Mesh(G.boltCol, MT.warn.clone()); col.scale.set(o.r, BOLT_BAND * 2, o.r); col.visible = false; g.add(col);
    let bolt = new T.Group(); bolt.visible = false; g.add(bolt);
    let y = BOLT_BAND + 1.5, x = 0, z = 0;
    for (let k = 0; k < 9; k++) { let y2 = y - (BOLT_BAND * 2 + 2) / 9, x2 = (R() - .5) * 1.8, z2 = (R() - .5) * 1.8, s = new T.Mesh(G.boltSeg, MT.bolt), dx = x2 - x, dy = y2 - y, dz = z2 - z, len = Math.sqrt(dx * dx + dy * dy + dz * dz); s.scale.y = len; s.position.set((x + x2) / 2, (y + y2) / 2, (z + z2) / 2); s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len)); bolt.add(s); x = x2; y = y2; z = z2 }
    let gl = new T.Sprite(new T.SpriteMaterial({ map: v.glowTex, color: '#b8d4ff', transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending })); gl.scale.set(5, BOLT_BAND * 2.2, 1); bolt.add(gl);
    g.userData.col = col; g.userData.bolt = bolt;
  } else if (o.k === 'sat') {
    g.add(new T.Mesh(G.satBody, MT.sat));
    let p1 = new T.Mesh(G.panel, MT.panel), p2 = new T.Mesh(G.panel, MT.panel); p1.position.x = -1.8; p2.position.x = 1.8; g.add(p1, p2);
    let d = new T.Mesh(G.dish, MT.dish); d.position.y = .85; g.add(d);
    g.userData.spin = .4 + R() * .6;
  } else if (o.k === 'junk') {
    let j = new T.Mesh(G.junk, MT.junk); j.scale.set(1 + R() * .5, .7 + R() * .4, 1 + R() * .3); g.add(j); g.userData.spin = 1.5 + R() * 2;
  } else if (o.k === 'meteor') {
    g.add(new T.Mesh(G.meteor, MT.meteor));
    let tr = new T.Mesh(G.trail, MT.trail); tr.position.y = 0; g.userData.trail = tr; g.add(tr); g.userData.spin = 1 + R();
  } else if (o.k === 'hole') {
    g.add(new T.Mesh(G.hole, MT.hole));
    let d = new T.Mesh(G.disk, MT.disk); d.rotation.x = Math.PI / 2 - .5; g.add(d); g.userData.disk = d;
    let halo = new T.Sprite(new T.SpriteMaterial({ map: v.glowTex, color: '#8a4aff', transparent: true, opacity: .7, depthWrite: false, blending: T.AdditiveBlending })); halo.scale.set(16, 16, 1); g.add(halo);
  } else if (o.k === 'tank') {
    let c = new T.Mesh(G.can, MT.can); g.add(c);
    let hd = new T.Mesh(G.handle, MT.capM); hd.position.y = .7; g.add(hd);
    let cp = new T.Mesh(G.cap, MT.capM); cp.position.set(.3, .7, 0); g.add(cp);
    let gl = new T.Sprite(MT.glow); gl.scale.set(3.4, 3.4, 1); g.add(gl);
    g.scale.setScalar(1.15);
  } else if (o.k === 'ring') {
    let t = new T.Mesh(G.ring, MT.ring); t.rotation.x = Math.PI / 2 - .55; g.add(t);
    let gl = new T.Sprite(new T.SpriteMaterial({ map: v.glowTex, color: '#ffd23f', transparent: true, opacity: .35, depthWrite: false, blending: T.AdditiveBlending })); gl.scale.set(7, 7, 1); g.add(gl);
  }
  v.scene.add(g);
  return g;
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 74 : 62; v.camera.updateProjectionMatrix();
}
function emit(v, x, y, z, n, o = {}) {
  let P = v.pt; if (!P) return;
  for (let k = 0; k < n; k++) {
    let i = P.next; P.next = (P.next + 1) % P.N;
    let sp = o.sp ?? 2, a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
    P.pos[i * 3] = x + (Math.random() - .5) * (o.jit ?? .3); P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z + (Math.random() - .5) * (o.jit ?? .3);
    P.vel[i * 3] = Math.cos(a) * s * sp + (o.vx || 0); P.vel[i * 3 + 1] = u * sp + (o.vy || 0); P.vel[i * 3 + 2] = Math.sin(a) * s * sp + (o.vz || 0);
    let c = o.col || [1, .7, .3]; P.c0[i * 3] = c[0]; P.c0[i * 3 + 1] = c[1]; P.c0[i * 3 + 2] = c[2];
    P.life[i] = P.max[i] = (o.life ?? .6) * (.7 + Math.random() * .6);
  }
}
function updateParticles(v, dt) {
  let P = v.pt; if (!P) return;
  for (let i = 0; i < P.N; i++) {
    if (P.life[i] <= 0) { if (P.pos[i * 3 + 1] > -9000) P.pos[i * 3 + 1] = -9999; continue }
    P.life[i] -= dt; let k = Math.max(0, P.life[i] / P.max[i]);
    P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
    P.col[i * 3] = P.c0[i * 3] * k; P.col[i * 3 + 1] = P.c0[i * 3 + 1] * k * k; P.col[i * 3 + 2] = P.c0[i * 3 + 2] * k * k;
  }
  P.geo.attributes.position.needsUpdate = true; P.geo.attributes.color.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
const KIND_KEYS = Object.keys(RP_KINDS);
const HIT_TXT = { bird: '🐦 Preso in pieno un uccello!', balloon: '🎈 Contro una mongolfiera!', bolt: '⚡ Colpito dal fulmine!', sat: '🛰️ Contro un satellite!', junk: '🔩 Colpito dai rottami!', meteor: '☄️ Colpito da un meteorite!', hole: '🕳️ Risucchiato dal buco nero!' };
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && (!me.off || s.tick - me.off < 45)) { v.watch = ''; return me }
  let pick = s.players.filter(p => !p.off).sort((a, b) => b.a - a.a)[0] || [...s.players].sort((a, b) => b.maxA - a.maxA)[0];
  v.watch = pick && pick !== me ? pick.id : '';
  return pick;
}
const PO = [0, 0];
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  v.time += dt;
  let s = v.sim = mySim(v), started = now >= m.startsAt;
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  let me = s.players.find(p => p.id === ctx.uid);
  for (let p of s.players) {
    let d = v.disp.get(p.id), run = started && !s.end, tx = p.x + (run ? p.vx * alpha * H : 0), tz = p.z + (run ? p.vz * alpha * H : 0), ta = p.a + (run ? p.vy * alpha : 0);
    if (!d) { d = { x: tx, z: tz, a: ta, spin: 0 }; v.disp.set(p.id, d) }
    let k = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .08));
    if (Math.abs(tx - d.x) > 5 || Math.abs(tz - d.z) > 5 || Math.abs(ta - d.a) > 12) { d.x = tx; d.z = tz; d.a = ta } else { d.x += (tx - d.x) * k; d.z += (tz - d.z) * k; d.a += (ta - d.a) * Math.min(1, k * 1.6) }
    d.spin = p.spin ? d.spin + dt * 14 : d.spin * Math.max(0, 1 - dt * 6);
  }
  events(v, s, me, now);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, f = focusOf(v, s), fd = v.disp.get(f.id); v.focusId = f.id;
  // telecamera: dietro (sotto) il razzo, panoramica sulla rampa prima del via
  // visuale di lato: il razzo sale verso l'alto dello schermo, gli ostacoli arrivano dall'alto
  let CP = window.__rpCam || [28, 9.5, .3], dist = CP[0] * (v.portrait ? 1.05 : 1), lift = CP[1] * (v.portrait ? .62 : 1), fx = fd.x * (v.portrait ? .6 : CP[2]);
  let tp = new T.Vector3(fx, fd.a + lift, dist), lk = new T.Vector3(fx, fd.a + lift, 0), up = new T.Vector3(0, 1, 0);
  if (!started) {
    let tau = (now - (m.tourAt || now)) / 1000, tourS = (m.startsAt - (m.tourAt || now)) / 1000 - 3.3, k = smooth(clamp((tau - tourS) / 3.3, 0, 1)), ang = .9 + tau * .22, rad = lerp(30, 20, clamp(tau / tourS, 0, 1));
    let p0 = new T.Vector3(Math.cos(ang) * rad, lerp(2, 8, clamp(tau / tourS, 0, 1)), Math.sin(ang) * rad), l0 = new T.Vector3(0, 2.5, 0);
    tp = p0.lerp(tp, k); lk = l0.lerp(lk, k);
    if (!v.launchSfx && m.startsAt - now < 600) { v.launchSfx = 1; sfx(v, 'launch') }
  }
  if (!v.cam) v.cam = { p: tp.clone(), l: lk.clone(), u: up.clone() };
  let ck = Math.min(1, dt * (started ? 8 : 14));
  if (v.cam.p.distanceTo(tp) > 60 && started) { v.cam.p.copy(tp); v.cam.l.copy(lk) } else { v.cam.p.lerp(tp, ck); v.cam.l.lerp(lk, Math.min(1, dt * 10)) }
  v.cam.u.lerp(up, Math.min(1, dt * 10)).normalize();
  v.shake = Math.max(0, v.shake - dt * 2.4);
  cam.up.copy(v.cam.u); cam.position.copy(v.cam.p); cam.position.x += (Math.random() - .5) * v.shake; cam.position.y += (Math.random() - .5) * v.shake;
  cam.lookAt(v.cam.l);
  let camA = fd.a;
  updateSky(v, camA, dt);
  updateRockets(v, s, dt, camA);
  updateObjs(v, s, alpha, camA, me, dt);
  updateParticles(v, dt);
  // sole e luci seguono la quota
  v.sun.position.set(cam.position.x + 30, cam.position.y + 60, cam.position.z + 20); v.sun.target.position.set(cam.position.x, cam.position.y, cam.position.z);
  for (let rl of v.rails) { rl.position.y = camA + 30; rl.visible = camA > 25 }
  for (let k = 0; k < v.guides.length; k++) { let g = v.guides[k], b = Math.floor(camA / 22) * 22 + (k - 1) * 22; g.position.y = b; g.visible = b > 4 }
  for (let c of v.clouds) { let on = c.position.y > camA - 30 && c.position.y < camA + 170, dd = on ? c.position.distanceTo(cam.position) : 0, fade = clamp((dd - c.scale.x * .45) / 18, 0, 1); on = on && fade > .02; if (c.visible !== on) c.visible = on; if (on) c.material.opacity = c.userData.op * fade }
  v.ground.visible = camA < 160; if (v.grass) v.grass.userData.time.value = performance.now() / 1000;
  chars(v, s, f);
  // rombo del motore
  if (v.audio?.engine) { let on = me && !me.off && started && !s.end, g = on ? (me.turbo ? .3 : .17) * sfxVolume() : 0; v.audio.engine.gain.value += (g - v.audio.engine.gain.value) * Math.min(1, dt * 6); v.audio.engineF.frequency.value = me?.turbo ? 900 : 380 }
  let fl = v.stage.querySelector('#rp-flash'); fl.style.opacity = (v.flash * .32).toFixed(3);
  let hu = v.stage.querySelector('#rp-hurt'); let ho = v.hurt > 0 ? '1' : '0'; if (hu.style.opacity !== ho) hu.style.opacity = ho; v.hurt = Math.max(0, v.hurt - dt);
  v.renderer.render(v.scene, cam);
}
function updateSky(v, a, dt) {
  let zi = rpZoneAt(a), A = SKY[zi], B = SKY[Math.min(3, zi + 1)], nx = RP_ZONES[zi + 1], k = nx ? smooth(clamp((a - (nx.from - 60)) / 60, 0, 1)) : 0;
  let mix = (x, y) => x.map((q, i) => lerp(q, y[i], k)), top = mix(A.top, B.top), bot = mix(A.bot, B.bot);
  // vicino a terra il cielo è più chiaro
  let g = clamp(1 - a / 120, 0, 1); bot = bot.map((q, i) => lerp(q, [.86, .93, 1][i], g * .5));
  v.skyU.uTop.value.set(...top); v.skyU.uBot.value.set(...bot); v.skyU.uStars.value = lerp(A.stars, B.stars, k); v.skyU.uTime.value = v.time;
  v.flash = Math.max(0, v.flash - dt * 3.2); v.skyU.uFlash.value = v.flash * .7;
  let fc = new v.T.Color(A.fog).lerp(new v.T.Color(B.fog), k); v.scene.fog.color.copy(fc); v.renderer.setClearColor(fc);
  v.scene.fog.near = lerp(A.fogN, B.fogN, k) * (MOBILE ? .8 : 1); v.scene.fog.far = lerp(A.fogF, B.fogF, k) * (MOBILE ? .85 : 1);
  v.hemi.intensity = lerp(A.hemi, B.hemi, k) + v.flash * 2.5; v.sun.intensity = lerp(A.sun, B.sun, k);
  let pv = clamp((a - (RP_ZONES[2].from - 120)) / 160, 0, 1); v.planet.visible = pv > 0;
  if (pv > 0) { let c = v.camera.position; v.planet.position.set(c.x + (v.portrait ? 30 : 70), c.y + 40, c.z - 300); v.planet.rotation.y += dt * .02 }
  v.gMat.color.set(zi === 1 ? '#c8d0ff' : zi >= 2 ? '#9ad0ff' : '#ffffff'); v.gMat.opacity = zi >= 2 ? .3 : .22;
}
function updateRockets(v, s, dt, camA) {
  for (let p of s.players) {
    let R = v.rockets.get(p.id), d = v.disp.get(p.id); if (!R || !d) continue;
    let g = R.g; g.position.set(d.x, d.a, d.z);
    let far = Math.abs(d.a - camA) > 140; g.visible = !far; if (far) continue;
    let tz = clamp(-p.vx / LAT, -1, 1) * .35, tx = 0;
    if (p.chute) { tz = Math.sin(v.time * 1.6 + p.i) * .12; tx = Math.cos(v.time * 1.3 + p.i) * .1 }
    g.rotation.z += (tz - g.rotation.z) * Math.min(1, dt * 8); g.rotation.x += (tx - g.rotation.x) * Math.min(1, dt * 8); g.rotation.y = d.spin + .5;
    let on = !p.off && v.ctx.now() >= v.r.mini.startsAt - 400;
    R.fl.visible = on;
    if (on) {
      let tb = p.turbo, fk = (tb ? 1.8 : 1) * (p.spin ? .45 : 1) * (1 + Math.sin(v.time * 40 + p.i) * .08);
      R.fl.scale.set(tb ? 1.25 : 1, fk, tb ? 1.25 : 1);
      R.f1.material.color.set(tb ? '#4ad0ff' : p.ring > s.tick ? '#ffd23f' : '#ff8a2a'); R.gl.material.color.set(tb ? '#7ae0ff' : '#ffb050');
      let n = tb ? 3 : 1 + (Math.random() < .5 ? 1 : 0);
      if (Math.abs(d.a - camA) < 60) emit(v, d.x, d.a - 2.6, d.z, n, { sp: .8, vy: -(tb ? 14 : 9), life: tb ? .5 : .4, col: tb ? [.4, .85, 1] : [1, .6, .25], jit: .4 });
    } else if (v.ctx.now() < v.r.mini.startsAt && v.ctx.now() > v.r.mini.startsAt - 3300) {
      // fumo dei motori durante il conto alla rovescia
      if (Math.random() < .5) emit(v, d.x, -1.4, d.z, 2, { sp: 2.5, vy: .5, life: .9, col: [.6, .6, .65], jit: 1.4 });
    }
    R.chute.visible = !!p.chute; if (p.chute) R.chute.scale.setScalar(clamp((s.tick - p.chute) / 10, .2, 1));
  }
}
function updateObjs(v, s, alpha, camA, me, dt) {
  let C = v.C, lo = camA - 30, hi = camA + 70, seen = new Set(), tf = s.tick + alpha, T = v.T;
  for (let q = Math.max(0, Math.floor(lo / BK)); q <= Math.floor(hi / BK); q++) {
    let l = C.b[q]; if (!l) continue;
    for (let o of l) {
      if (seen.has(o.i) || o.h + (o.k === 'bolt' ? BOLT_BAND : 0) < lo || o.h > hi) continue; seen.add(o.i);
      let g = v.objMesh.get(o.i); if (!g) { g = objMesh(v, o); v.objMesh.set(o.i, g) }
      let hide = (o.k === 'tank' && me?.tk[o.i]) || (o.k === 'ring' && me?.rg[o.i]);
      g.visible = !hide; if (hide) continue;
      rpObjPos(o, tf, PO); g.position.set(PO[0], o.h, PO[1]);
      let u = g.userData;
      if (o.k === 'bird') { let fw = Math.sin(v.time * 14 + o.i) * .7; u.wings[0].rotation.z = fw; u.wings[1].rotation.z = -fw; rpObjPos(o, tf + 1, PP); let dx = PP[0] - PO[0], dz = PP[1] - PO[1]; if (dx * dx + dz * dz > 1e-5) g.rotation.y = Math.atan2(-dx, -dz) }
      else if (o.k === 'balloon') g.rotation.y = o.i + v.time * .1;
      else if (o.k === 'bolt') {
        let ph = rpBoltPhase(o, s.tick); u.col.visible = ph === 1; u.bolt.visible = ph === 2 && Math.random() < .85;
        if (ph === 1) u.col.material.opacity = .08 + .1 * Math.abs(Math.sin(v.time * 14));
        let cyc = Math.floor((s.tick + o.ph) / BOLT_P);
        if (ph === 2 && u.cyc !== cyc) { u.cyc = cyc; let dd = Math.abs(o.h - camA); if (dd < 70) { v.flash = Math.max(v.flash, 1 - dd / 70); if (v.time - (v.thAt || 0) > .5) { v.thAt = v.time; sfx(v, 'thunder', clamp(1 - dd / 70, .2, 1)) } } }
      }
      else if (o.k === 'sat' || o.k === 'junk') { g.rotation.y += dt * u.spin; g.rotation.x += dt * u.spin * .5 }
      else if (o.k === 'meteor') {
        g.children[0].rotation.x += dt * u.spin; g.children[0].rotation.z += dt * u.spin * .7;
        rpObjPos(o, tf + 1, PP); let dx = PP[0] - PO[0], dz = PP[1] - PO[1], l2 = Math.sqrt(dx * dx + dz * dz);
        if (l2 > 1e-4) { let dir = new T.Vector3(-dx / l2, 0, -dz / l2); u.trail.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); u.trail.position.copy(dir.multiplyScalar(2.2)) }
      }
      else if (o.k === 'hole') u.disk.rotation.z += dt * 1.6;
      else if (o.k === 'tank') { g.rotation.y = v.time * 1.8 + o.i; g.position.y += Math.sin(v.time * 3 + o.i) * .25 }

    }
  }
  for (let [i, g] of v.objMesh) if (!seen.has(i) && g.visible) g.visible = false;
}
function chars(v, s, f) {
  let T = v.T, cam = v.camera, w = v.w, h = v.h, P = v.tmpV ||= new T.Vector3();
  for (let p of s.players) {
    let im = v.imgs[p.id], d = v.disp.get(p.id); if (!im || !d) continue;
    P.set(d.x, d.a + 2.6, d.z); let dist = P.distanceTo(cam.position); P.project(cam);
    let vis = P.z < 1 && P.z > -1 && Math.abs(P.x) < 1.1 && Math.abs(P.y) < 1.1 && dist < 110;
    if (!vis) { if (im.el.style.display !== 'none') im.el.style.display = 'none'; continue }
    if (im.el.style.display === 'none') im.el.style.display = '';
    let sc = clamp(16 / dist, .55, 1.1), x = (P.x * .5 + .5) * w + 18 * sc, y = (-P.y * .5 + .5) * h;
    im.el.style.transform = `translate(${x.toFixed(1)}px,${(y - 12).toFixed(1)}px) scale(${sc.toFixed(2)})`;
    im.el.classList.toggle('dim', !!p.off);
  }
}

// ---------------------------------------------------------------------------------------------
// Eventi, HUD e conclusione
// ---------------------------------------------------------------------------------------------
function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', m = v.r.mini, uid = ctx.uid;
  if (now < m.startsAt) return;
  let f = focusOf(v, s), fa = v.disp.get(f.id)?.a ?? 0;
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    if (s.tick - e.t > 24) continue;
    let mine = e.id === uid, near = Math.abs(e.h - fa) < 40;
    if (e.k === 'hit') {
      let kind = KIND_KEYS[e.o]; if (mine || near) sfx(v, kind === 'bolt' ? 'bolt' : kind === 'hole' ? 'hole' : 'hit', mine ? 1 : .35);
      if (mine) { banner(v, HIT_TXT[kind] || '💥 Bang!', (kind === 'hole' ? '-4 s' : '-2,5 s') + ' di carburante · sbandi un attimo', 1300, 'bad'); v.shake = Math.max(v.shake, .8); v.hurt = .35 }
      emit(v, e.x, e.h, e.z, 26, { sp: 6, life: .7, col: kind === 'bolt' ? [.7, .85, 1] : kind === 'hole' ? [.7, .4, 1] : [1, .75, .35] });
      if (kind === 'bolt' && near) v.flash = 1;
    }
    else if (e.k === 'tank') { if (mine) { sfx(v, 'tank'); banner(v, '⛽ Tanica presa!', '+3 s di carburante', 900, 'good') } emit(v, e.x, e.h, e.z, 14, { sp: 4, life: .5, col: [1, .4, .3] }) }
    else if (e.k === 'ring') { if (mine) { sfx(v, 'ring'); banner(v, '🟡 Anello!', 'Spinta gratis', 800, 'gold') } emit(v, e.x, e.h, e.z, 18, { sp: 5, life: .6, col: [1, .85, .3] }) }
    else if (e.k === 'shove') { let me2 = mine || e.o2 === uid; if (me2 || near) sfx(v, 'shove', me2 ? 1 : .35); if (me2) { v.shake = Math.max(v.shake, .45); let other = mine ? e.o2 : e.id; if (v.time - (v.shoveAt || 0) > 2) { v.shoveAt = v.time; banner(v, '💢 Spintone con ' + name(other) + '!', 'Col TURBO li fai sbandare', 900) } } emit(v, e.x, e.h, e.z, 10, { sp: 4, life: .4, col: [1, 1, 1] }) }
    else if (e.k === 'turbo') { if (mine) sfx(v, 'turbo', .7) }
    else if (e.k === 'off') {
      if (mine) { sfx(v, 'off'); banner(v, '⛽ Serbatoio vuoto!', 'Arrivato a ' + km(me?.maxA ?? e.h) + ' · ora si apre il paracadute', 2200, 'gold'); try { ctx.sfx?.('result') } catch { } }
      else if (!s.end && near) banner(v, '🪂 ' + name(e.id) + ' ha finito il carburante', km(e.h), 1100);
    }
    else if (e.k === 'chute') { if (mine) sfx(v, 'chute') }
  }
  if (s.ev.length) v.evSeen = Math.max(v.evSeen, s.ev.at(-1).n);
  // cambio di zona
  let zi = rpZoneAt(fa);
  if (zi !== v.zone) { let first = v.zone < 0; v.zone = zi; if (!first && zi > 0) { let Z = RP_ZONES[zi]; banner(v, Z.icon + ' Zona ' + Z.name, Z.sub, 1800, 'zone'); sfx(v, 'zone') } }
  // fulmine in arrivo vicino a me
  if (me && !me.off && v.time - (v.warnAt || 0) > 2.2) {
    near(v.C, me.a - BOLT_BAND, me.a + BOLT_BAND, o => {
      if (o.k !== 'bolt' || Math.abs(o.h - me.a) > BOLT_BAND || rpBoltPhase(o, s.tick) !== 1) return;
      let dx = me.x - o.x, dz = me.z - o.z; if (dx * dx + dz * dz < (o.r + 3) * (o.r + 3)) { v.warnAt = v.time; banner(v, '⚡ Fulmine in arrivo!', 'Esci dalla colonna gialla', 1000, 'bad'); return true }
    });
  }
  if (me && !me.off && me.fuel < 100 && me.fuel > 0 && !v.lowShown) { v.lowShown = true; banner(v, '⛽ Riserva!', 'Cerca una tanica, presto!', 1200, 'bad') }
  if (me && me.fuel > 160) v.lowShown = false;
  if (s.end && !v.endShown) {
    v.endShown = true; let best = [...s.players].sort((a, b) => b.maxA - a.maxA)[0];
    banner(v, '🏁 Volo finito!', 'Vince ' + (best.id === uid ? 'tu' : name(best.id)) + ' con ' + km(best.maxA), 2600, 'good');
  }
}
function avatar(v, id) { let a = v.imgs[id]; return `<span class="rp-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel);
  let left = now < m.startsAt ? RP_MS : Math.max(0, m.startsAt + RP_MS - now), sec = Math.ceil(left / 1000), ts = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  let tm = q('#rp-timer'); if (tm.textContent !== ts) tm.textContent = ts;
  let html = s.players.map(p => `<div class="rp-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.off ? 'off' : ''}" style="--ink:${v.imgs[p.id].color}">${avatar(v, p.id)}<i>${p.off ? (p.chute ? '🪂 ' : '') : ''}${km(p.maxA)}</i></div>`).join(''), top = q('#rp-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let f = focusOf(v, s), fa = f ? f.a : 0, zi = rpZoneAt(fa), Z = RP_ZONES[zi];
  let ah = `<small>${v.watch ? 'QUOTA DI ' + esc((r.players[v.watch]?.name || '').toUpperCase().slice(0, 12)) : 'QUOTA'}</small><b>${km(fa)}</b><em>${Z.icon} ${Z.name}</em>`, al = q('#rp-alt');
  if (al.dataset.h !== ah) { al.dataset.h = ah; al.innerHTML = ah }
  let ord = [...s.players].sort((a, b) => b.maxA - a.maxA || a.i - b.i), pos = q('#rp-pos'), ph = me && now >= m.startsAt ? `${ord.indexOf(me) + 1}°<small> / ${s.players.length}</small>` : '';
  if (pos.dataset.h !== ph) { pos.dataset.h = ph; pos.innerHTML = ph; pos.style.display = ph ? 'block' : 'none' }
  let fu = q('#rp-fuel');
  if (me && !me.off) {
    v.fuelPeak = Math.max(v.fuelPeak || 0, me.fuel, me.fuel0);
    fu.style.display = ''; fu.style.setProperty('--f', (100 * clamp(me.fuel / v.fuelPeak, 0, 1)).toFixed(1) + '%');
    let fs = (me.fuel / 20).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s' + (me.turbo ? ' · 🔥 TURBO' : ''), fe = q('#rp-fuel-s'); if (fe.textContent !== fs) fe.textContent = fs;
    fu.classList.toggle('low', me.fuel < 100); fu.classList.toggle('turbo', !!me.turbo);
  } else if (fu.style.display !== 'none') fu.style.display = 'none';
  let wd = q('#rp-wind'), w = rpWindAt(v.C, fa), wOn = zi === 1 && (w[0] || w[1]) && now >= m.startsAt;
  wd.classList.toggle('on', !!wOn); if (wOn) { let ang = Math.atan2(w[1], w[0]) * 180 / Math.PI, sp = wd.querySelector('span'); sp.style.transform = `rotate(${ang.toFixed(0)}deg)` }
  if (me?.off && s.tick - me.off > 45 && !st.classList.contains('rp-spect')) st.classList.add('rp-spect');
  let wt = q('#rp-watch'), wtx = v.watch ? '👀 Stai guardando ' + (r.players[v.watch]?.name || 'Concorrente') : ''; if (wt.textContent !== wtx) wt.textContent = wtx;
  let intro = q('#rp-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 500; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#rp-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">DECOLLO!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#rp-banner'); b.className = 'rp-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
  return b;
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'], list = ids(r);
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · RAZZI AL DECOLLO PLUS</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(list.indexOf(x.id))};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>🚀 ${km(x.height / RP_ALT_M)} · ⛽ ${x.tanks || 0} · 🟡 ${x.rings || 0} · 💥 ${x.hits || 0}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
