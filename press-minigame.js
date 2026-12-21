// Star Party · La Pressa delle Botole
// Tutti contro tutti nel cortile dell'Officina Stellare. Nel pavimento ci sono 8 botole e sopra il cortile pende
// una pressa gigante. A ogni round alcune botole si illuminano (2 secondi di preavviso), poi si aprono: sono
// sempre una in meno dei giocatori ancora in gara. Entra in una botola aperta per metterti al sicuro: chi resta
// fuori quando cala la pressa viene schiacciato. Puoi correre, saltare e dare PUGNI per sbalzare gli avversari e
// rubare il posto a chi è già dentro. Vince l'ultimo a restare in piedi.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria di sistema). I comandi viaggiano come quelli di Ruba Corona (crownKey /
// crownInputs, azione crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad } from './touch-pad.js?v=2';

export const PRESS_MS = 150000;
export const PRESS_DT = 50;
const DT = PRESS_DT, TICKS = PRESS_MS / DT, SUB = 2, SDT = DT / 1000 / SUB;
const TOUR = 7600, GRACE = 4000, END_SHOW = 3000;
const RUN = 6.6, R = .45, ACC = 55, GRAV = 30, JUMP_V = 9.5;
const PUNCH_CD = 22, PUNCH_R = 1.5, PUNCH_T = 6, KNOCK = 10.5, STUN_T = 12, HIT_IMM = 14, ENTRY_CD = 14;
const HS = 10.5, HR = 1.05, ENTER_R = .8, HG = 6;
export const PRESS_HATCHES = [[-HG, -HG], [0, -HG], [HG, -HG], [-HG, 0], [HG, 0], [-HG, HG], [0, HG], [HG, HG]];
const HATCH = PRESS_HATCHES;
const ROAM_T = n => n === 1 ? 50 : 40, GLOW_T = 40, OPEN_T = n => Math.max(50, 100 - (n - 1) * 9), SLAM_T = 30, IMPACT = 12, RISE_T = 30;
const check = (v, msg) => { if (!v) throw Error(msg) };

// ---------------------------------------------------------------------------------------------
// Matematica deterministica
// ---------------------------------------------------------------------------------------------
const TAU = 6.283185307179586, PI = 3.141592653589793, HPI = 1.5707963267948966;
const C3 = 1 / 6, C5 = 1 / 120, C7 = 1 / 5040, C9 = 1 / 362880, C11 = 1 / 39916800;
function dsin(x) {
  x = x - Math.floor(x / TAU) * TAU; if (x > PI) x -= TAU;
  if (x > HPI) x = PI - x; else if (x < -HPI) x = -PI - x;
  const q = x * x; return x * (1 - q * (C3 - q * (C5 - q * (C7 - q * (C9 - q * C11)))));
}
const dcos = x => dsin(x + HPI);
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
// 16 direzioni (0 = verso -Z, in alto sullo schermo), in senso orario visto dall'alto.
const S1 = .3826834323650898, C1 = .9238795325112867, S2 = .7071067811865476;
const DIRS = [[0, -1], [S1, -C1], [S2, -S2], [C1, -S1], [1, 0], [C1, S1], [S2, S2], [S1, C1], [0, 1], [-S1, C1], [-S2, S2], [-C1, S1], [-1, 0], [-C1, -S1], [-S2, -S2], [-S1, -C1]];
const SPEEDS = [0, .4, .7, 1];
// Maschera: bit 0-3 direzione, bit 4-5 intensità, bit 6 SALTO, bit 7 PUGNO.
export const pressValidMask = m => Number.isInteger(m) && m >= 0 && m <= 255;
export function pressMaskFor(vx, vz, jump, punch) {
  let len = Math.sqrt(vx * vx + vz * vz), lvl = len >= RUN * .85 ? 3 : len >= RUN * .55 ? 2 : len >= RUN * .12 ? 1 : 0, best = 0, bd = -9;
  if (lvl) for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * vx + DIRS[i][1] * vz; if (d > bd) { bd = d; best = i } }
  return (lvl ? best | lvl << 4 : 0) | (jump ? 64 : 0) | (punch ? 128 : 0);
}

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.pressIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash((r.mini.crownKey || 'x') + '|' + id);
  let skill = clampN(r.players[id]?.cpuSkill ?? (.45 + .4 * unit(base) + .2 * (unit(seed) - .5)), .3, .97);
  return { seed, skill, aggr: unit(base ^ 0x51c4af), mul: .84 + .12 * skill };
}
function initial(r) {
  let list = ids(r), n = list.length, seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, round: 1, ph: 'roam', phT: 0, lit: [], hat: HATCH.map(() => ({ open: false, occ: -1 })), crushed: [] };
  s.players = list.map((id, i) => {
    let a = i / n * TAU + .4, x = dcos(a) * 2.4, z = dsin(a) * 2.4, pr = profile(r, id);
    return { id, i, x, z, px: x, pz: z, y: 0, py: 0, vy: 0, vx: 0, vz: 0, fx: x / 2.4, fz: z / 2.4, mv: 0, mask: 0, prev: 0, cpu: false, stun: 0, imm: 0, cd: 0, pt: 0, entryCd: 0, in: -1, out: 0, dist: 0,
      punches: 0, hits: 0, ejects: 0, enters: 0, lost: 0, jumps: 0,
      skill: pr.skill, aggr: pr.aggr, mul: pr.mul, seed: pr.seed, tg: -1, tgT: 0, wx: x, wz: z, wT: 0, react: 0 };
  });
  return s;
}
function ev(s, k, p, x, z, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', x: x ?? p?.x ?? 0, z: z ?? p?.z ?? 0, ...extra }); if (s.ev.length > 60) s.ev.splice(0, s.ev.length - 60) }
const alive = s => s.players.filter(p => !p.out);
function punch(s, p) {
  p.cd = PUNCH_CD; p.pt = PUNCH_T; p.punches++;
  if (p.in < 0 && p.y < .05) { p.vx += p.fx * 4; p.vz += p.fz * 4 }
  let best = null, bd = 1e9;
  for (let q of s.players) {
    if (q === p || q.out || q.imm > 0) continue;
    let dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > PUNCH_R || d < 1e-6) continue;
    if (Math.abs(q.y - p.y) > .9) continue; // un salto schiva il pugno
    if ((dx * p.fx + dz * p.fz) / d < .3 && d > .75) continue;
    if (d < bd) { bd = d; best = q }
  }
  if (!best) { ev(s, 'whiff', p, p.x + p.fx, p.z + p.fz); return }
  let q = best, dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz) || 1, nx = dx / d * .6 + p.fx * .4, nz = dz / d * .6 + p.fz * .4, nl = Math.sqrt(nx * nx + nz * nz) || 1;
  nx /= nl; nz /= nl; p.hits++;
  if (q.in >= 0) {
    let k = q.in, [hx, hz] = HATCH[k]; s.hat[k].occ = -1; q.in = -1; q.lost++; p.ejects++;
    q.x = clampN(hx + nx * (HR + R + .1), -HS + R, HS - R); q.z = clampN(hz + nz * (HR + R + .1), -HS + R, HS - R); q.px = q.x; q.pz = q.z;
    ev(s, 'eject', q, q.x, q.z, { by: p.id, hatch: k });
  } else ev(s, 'hit', q, q.x, q.z, { by: p.id });
  q.stun = STUN_T; q.imm = HIT_IMM; q.entryCd = ENTRY_CD; q.vx = nx * KNOCK; q.vz = nz * KNOCK; q.vy = 4; q.y = Math.max(q.y, .02);
}
function move(s, p) {
  let lvl = p.mask >> 4 & 3, dir = DIRS[p.mask & 15], tx = 0, tz = 0, acc = ACC, air = p.y > .02;
  if (p.stun > 0) { acc = 7 }
  else if (lvl) { let sp = RUN * SPEEDS[lvl] * (p.cpu ? p.mul : 1); tx = dir[0] * sp; tz = dir[1] * sp }
  if (air && p.stun <= 0) acc *= .55;
  let lim = acc * SDT, ax = tx - p.vx, az = tz - p.vz, al = Math.sqrt(ax * ax + az * az);
  if (al > lim) { ax = ax / al * lim; az = az / al * lim } p.vx += ax; p.vz += az;
  p.x += p.vx * SDT; p.z += p.vz * SDT;
  if (air || p.vy > 0) { p.vy -= GRAV * SDT; p.y += p.vy * SDT; if (p.y <= 0) { p.y = 0; p.vy = 0 } }
  let lim2 = HS - R;
  if (p.x < -lim2) { p.x = -lim2; if (p.vx < 0) p.vx = 0 } if (p.x > lim2) { p.x = lim2; if (p.vx > 0) p.vx = 0 }
  if (p.z < -lim2) { p.z = -lim2; if (p.vz < 0) p.vz = 0 } if (p.z > lim2) { p.z = lim2; if (p.vz > 0) p.vz = 0 }
}
function shuffleLit(s) {
  let n = Math.max(1, Math.min(HATCH.length, alive(s).length - 1)), a = HATCH.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { let j = Math.floor(roll(s.seed, s.round, 300 + i) * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a.slice(0, n).sort((x, y) => x - y);
}
function step(r, s, maps) {
  let t = ++s.tick, P = s.players, dur;
  for (let p of P) {
    if (p.out) continue;
    let dx = p.x - p.px, dz = p.z - p.pz; p.mv = Math.sqrt(dx * dx + dz * dz);
    p.px = p.x; p.pz = p.z; p.py = p.y; p.cpu = cpuAt(r, p.id, t); p.prev = p.mask;
    if (p.cpu) p.mask = cpuMask(s, p);
    else { let m = maps.get(p.id)?.get(t); if (m !== undefined) p.mask = m }
    if (p.stun > 0) p.stun--; if (p.imm > 0) p.imm--; if (p.cd > 0) p.cd--; if (p.pt > 0) p.pt--; if (p.entryCd > 0) p.entryCd--;
    let lvl = p.mask >> 4 & 3; if (lvl && p.stun <= 0) { let d = DIRS[p.mask & 15]; p.fx = d[0]; p.fz = d[1] }
    let busy = s.ph === 'slam' && t - s.phT >= IMPACT;
    if (busy) continue;
    if ((p.mask & 64) && !(p.prev & 64) && p.in < 0 && p.y <= .02 && p.stun <= 0) { p.vy = JUMP_V; p.y = .03; p.jumps++; ev(s, 'jump', p) }
    if ((p.mask & 128) && !(p.prev & 128) && p.cd <= 0 && p.stun <= 0) punch(s, p);
  }
  let live = P.filter(p => !p.out);
  for (let k = 0; k < SUB; k++) {
    for (let p of live) { if (p.in >= 0) { p.vx = p.vz = 0; p.x = HATCH[p.in][0]; p.z = HATCH[p.in][1]; p.y = 0; p.vy = 0 } else move(s, p) }
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      let p = live[a], q = live[b]; if (p.in >= 0 && q.in >= 0) continue;
      if (Math.abs(p.y - q.y) > .9) continue;
      let dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz, mn = 2 * R;
      if (d2 >= mn * mn) continue;
      let d = Math.sqrt(d2); if (d < 1e-5) { dx = (b - a) * .01 + .01; dz = .01; d = Math.sqrt(dx * dx + dz * dz) }
      let o = (mn - d) / d;
      if (p.in >= 0) { q.x += dx * o; q.z += dz * o } else if (q.in >= 0) { p.x -= dx * o; p.z -= dz * o }
      else { o /= 2; p.x -= dx * o; p.z -= dz * o; q.x += dx * o; q.z += dz * o }
    }
  }
  // Entrare in una botola aperta e libera (va a chi ci sta più vicino, a terra).
  if (s.ph === 'open') for (let k of s.lit) {
    let h = s.hat[k]; if (!h.open || h.occ >= 0) continue;
    let best = null, bd = ENTER_R * ENTER_R;
    for (let p of live) {
      if (p.in >= 0 || p.y > .02 || p.entryCd > 0) continue;
      let dx = p.x - HATCH[k][0], dz = p.z - HATCH[k][1], d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = p }
    }
    if (best) { h.occ = best.i; best.in = k; best.enters++; best.x = HATCH[k][0]; best.z = HATCH[k][1]; best.vx = best.vz = 0; best.tg = -1; ev(s, 'enter', best, best.x, best.z, { hatch: k }) }
  }
  // Fasi del round.
  dur = t - s.phT;
  if (s.ph === 'roam' && dur >= ROAM_T(s.round)) { s.ph = 'glow'; s.phT = t; s.lit = shuffleLit(s); for (let p of live) p.react = Math.floor(3 + (1 - p.skill) * 14 + roll(p.seed, s.round, 7) * 6); ev(s, 'glow', null, 0, 0, { lit: s.lit.slice(), round: s.round }) }
  else if (s.ph === 'glow' && dur >= GLOW_T) { s.ph = 'open'; s.phT = t; for (let k of s.lit) s.hat[k].open = true; ev(s, 'open', null, 0, 0, { round: s.round }) }
  else if (s.ph === 'open' && dur >= OPEN_T(s.round)) { s.ph = 'slam'; s.phT = t; for (let h of s.hat) h.open = false; ev(s, 'close', null, 0, 0, { round: s.round }) }
  else if (s.ph === 'slam' && dur === IMPACT) {
    let out = [];
    for (let p of live) {
      if (p.in >= 0) continue;
      let bd = 1e9; for (let k of s.lit) { let dx = p.x - HATCH[k][0], dz = p.z - HATCH[k][1]; bd = Math.min(bd, Math.sqrt(dx * dx + dz * dz)) }
      p.out = s.round; p.dist = Math.round(bd * 10) / 10; p.vx = p.vz = p.vy = 0; p.y = 0; out.push(p.id);
    }
    s.crushed = out; ev(s, 'crush', null, 0, 0, { ids: out, round: s.round });
  }
  else if (s.ph === 'slam' && dur >= SLAM_T) {
    s.ph = 'rise'; s.phT = t;
    for (let p of live) if (p.in >= 0 && !p.out) { s.hat[p.in].occ = -1; p.in = -1; p.vy = 7; p.y = .03; p.entryCd = 0; p.vx = -p.x * .25; p.vz = -p.z * .25 }
    let left = s.players.filter(p => !p.out);
    if (left.length <= 1) { s.end = t; s.ph = 'end'; ev(s, 'win', left[0] || null, left[0]?.x ?? 0, left[0]?.z ?? 0, { round: s.round }) }
    else ev(s, 'rise', null, 0, 0, { round: s.round });
  }
  else if (s.ph === 'rise' && dur >= RISE_T) { s.round++; s.ph = 'roam'; s.phT = t; s.lit = []; s.crushed = [] }
  if (!s.end && t >= TICKS) { s.end = t; s.ph = 'end' }
}

// ---------------------------------------------------------------------------------------------
// CPU
// ---------------------------------------------------------------------------------------------
function cpuMask(s, p) {
  if (p.stun > 0 || p.out) return 0;
  let t = s.tick, ph = s.ph, dur = t - s.phT, live = s.players.filter(q => !q.out && q !== p), gx = p.x, gz = p.z, doPunch = false, jump = false, face = null, slow = 1;
  const near = (list, r) => { let b = null, bd = r; for (let q of list) { let d = Math.sqrt((q.x - p.x) ** 2 + (q.z - p.z) ** 2); if (d < bd) { bd = d; b = q } } return [b, bd] };
  // Schivata: se un avversario vicino ha il pugno carico, a volte si salta.
  if (p.in < 0 && p.y <= .02) for (let q of live) {
    if (q.cd > 0 || q.stun > 0) continue;
    let dx = p.x - q.x, dz = p.z - q.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 1.6 && d > .01 && (dx * q.fx + dz * q.fz) / d > .5 && roll(p.seed, t, 21) < p.skill * .1) { jump = true; break }
  }
  if (p.in >= 0) {
    // Dentro la botola: si difende a pugni da chi si avvicina.
    let [q, d] = near(live.filter(o => o.in < 0), 2.6);
    if (q) { face = [q.x - p.x, q.z - p.z]; if (d < PUNCH_R * .92 && p.cd <= 0 && Math.abs(q.y) < .6 && roll(p.seed, t, 22) < .12 + p.skill * .3) doPunch = true }
    let mask = face ? pressMaskFor(face[0], face[1], false, false) & 15 | 16 : 0;
    return mask | (doPunch && !(p.prev & 128) ? 128 : 0);
  }
  let hunting = (ph === 'glow' && dur >= p.react) || ph === 'open';
  if (hunting) {
    let cur = p.tg >= 0 ? p.tg : -1;
    if (cur >= 0 && (!s.lit.includes(cur) || (ph === 'open' && s.hat[cur].occ >= 0 && s.hat[cur].occ !== p.i))) cur = -1;
    if (cur < 0 || (t + p.i) % 6 === 0) {
      let best = -1, bc = 1e9;
      for (let k of s.lit) {
        if (ph === 'open' && s.hat[k].occ >= 0) continue;
        let [hx, hz] = HATCH[k], d = Math.sqrt((hx - p.x) ** 2 + (hz - p.z) ** 2), c = d;
        for (let q of live) { if (q.in >= 0) continue; let dq = Math.sqrt((hx - q.x) ** 2 + (hz - q.z) ** 2); if (dq < d - .3) c += 2.6 * p.skill + .6 }
        c += roll(p.seed, k, s.round * 7 + Math.floor(t / 30)) * (1.25 - p.skill) * 5;
        if (k === p.tg) c -= 1.2;
        if (c < bc) { bc = c; best = k }
      }
      p.tg = best;
    }
    if (p.tg >= 0) {
      [gx, gz] = HATCH[p.tg];
      // Chi mi passa davanti verso la stessa botola si prende un pugno.
      let [q, d] = near(live.filter(o => o.in < 0), 1.35);
      if (q && p.cd <= 0) { let dt = Math.sqrt((gx - q.x) ** 2 + (gz - q.z) ** 2), dm = Math.sqrt((gx - p.x) ** 2 + (gz - p.z) ** 2); if (dt < dm + .4 && roll(p.seed, t, 23) < .1 + p.aggr * .25) { face = [q.x - p.x, q.z - p.z]; doPunch = true } }
    } else if (ph === 'open') {
      // Tutte occupate: si attacca l'occupante più vicino.
      let [q, d] = near(live.filter(o => o.in >= 0), 99);
      if (q) {
        let dx = q.x - p.x, dz = q.z - p.z, l = d || 1;
        gx = q.x - dx / l * .95; gz = q.z - dz / l * .95;
        if (d < 1.4) { face = [dx, dz]; if (p.cd <= 0 && roll(p.seed, t, 24) < .2 + p.skill * .45) doPunch = true }
      }
    }
  } else if (ph === 'slam' || ph === 'end') {
    gx = p.x; gz = p.z;
  } else {
    // Attesa: si gironzola tra le botole, i più bravi restano verso il centro.
    if (t >= p.wT) {
      let a = roll(p.seed, t, 31) * TAU, rr = 1 + roll(p.seed, t, 32) * (2 + (1 - p.skill) * 6);
      p.wx = dcos(a) * rr; p.wz = dsin(a) * rr; p.wT = t + 20 + Math.floor(roll(p.seed, t, 33) * 30);
    }
    gx = p.wx; gz = p.wz; slow = .55;
  }
  let dx = gx - p.x, dz = gz - p.z, dl = Math.sqrt(dx * dx + dz * dz), vx = 0, vz = 0;
  if (dl > .12) { let sp = RUN * slow * (dl < .6 ? .5 : 1); vx = dx / dl * sp; vz = dz / dl * sp }
  if (hunting && roll(p.seed, Math.floor(t / 12), 3) < (1 - p.skill) * .25) { vx *= .5; vz *= .5 }
  if (doPunch && face) { let l = Math.sqrt(face[0] ** 2 + face[1] ** 2) || 1; if (dl <= .12 || !vx && !vz) { vx = face[0] / l * RUN * .2; vz = face[1] / l * RUN * .2 } else { vx = face[0] / l * RUN; vz = face[1] / l * RUN } }
  return pressMaskFor(vx, vz, jump && !(p.prev & 64), doPunch && !(p.prev & 128));
}

// ---------------------------------------------------------------------------------------------
// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
// ---------------------------------------------------------------------------------------------
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function pressSim(r, now, extraId = '', extra = []) {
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
export function pressClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e Ladri di galline)
// ---------------------------------------------------------------------------------------------
export function pressStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.pressIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + PRESS_MS;
  m.crownInputs = Object.fromEntries(m.pressIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function pressInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'press' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && pressValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  let end = s.end || s.tick;
  return [...s.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (b.out || 0) - (a.out || 0) || a.dist - b.dist || b.ejects - a.ejects || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !p.out, score: p.out ? p.out - 1 : s.round, round: p.out || 0, dist: p.out ? p.dist : 0, ejects: p.ejects, hits: p.hits, punches: p.punches, enters: p.enters, time: (p.out ? 0 : end) * DT }));
}
export function pressRows(r, now) { let m = r.mini; return rowsOf(pressSim(r, Math.min(now, m.deadline))) }
export function pressComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'press' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + END_SHOW) return true;
  let s = pressSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __pressTest = { initial, step, cpuMask, rowsOf, TICKS, DT, RUN, HATCH, HS, HR, OPEN_T, ROAM_T, GLOW_T, SLAM_T, RISE_T, IMPACT };


// =============================================================================================
// Vista 3D (three.js): il cortile dell'Officina Stellare visto dall'alto, con la pressa sospesa sopra.
// Personaggi = omini 3D col berretto del tuo colore e la foto del personaggio sopra la testa (come Ladri di galline).
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };
const PRESS_IDLE = 30, PRESS_LOW = 21, PRESS_HIT = 1.05;

const css = `
.pz-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.pz-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.pz-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffe35a 55%,#ff9d1a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #2a1c3a)}
.pz-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#9fe8ff 50%,#3aa8ff);-webkit-background-clip:text;background-clip:text}
.pz-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.pz-head p b{color:#ffe35a}
.pz-clock{text-align:right;background:linear-gradient(180deg,#2c2a44e6,#14121fe6);border:1px solid #ffe35a88;border-radius:16px;padding:6px 14px}
.pz-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.pz-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffe35a}
.pz-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:linear-gradient(#2a2c4a,#6a5a7a 55%,#3a3a44);border:3px solid #fff;box-shadow:0 0 0 5px #2a2238,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.pz-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.pz-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.pz-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.pz-pic{position:relative;width:40px;height:40px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.3rem}
.pz-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.pz-tag.me .pz-pic{width:48px;height:48px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.pz-name{padding:2px 9px 3px;border-radius:999px;font-size:.7rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(20,18,34,.8);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000}
.pz-tag.me .pz-name{background:var(--ink,#fff);color:#14121f;text-shadow:none}
.pz-name i{font-style:normal;margin-left:4px}
.pz-tag.stun .pz-pic{animation:pz-wob .3s infinite alternate}
.pz-tag.safe .pz-pic{box-shadow:0 0 0 3px #7dff8a,0 0 18px #7dff8a}
@keyframes pz-wob{from{transform:rotate(-12deg)}to{transform:rotate(12deg)}}
.pz-av{flex:none;width:24px;height:24px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem}
.pz-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.pz-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none;flex-wrap:wrap;max-width:calc(100% - 200px)}
.pz-chip{display:grid;place-items:center;min-width:64px;padding:5px 11px;border-radius:14px;background:rgba(20,18,34,.72);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.3);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.pz-chip b{font-size:1.3rem;line-height:1;color:#ffe35a;font-variant-numeric:tabular-nums}
.pz-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.pz-me{display:flex;gap:7px;align-items:center;background:linear-gradient(180deg,#e8432f,rgba(20,18,34,.85));border:2px solid #fff}
.pz-me span{font-size:1.5rem}.pz-me b{font-size:.95rem;color:#fff;text-shadow:0 2px 0 #0006;letter-spacing:.04em}
.pz-me.safe{background:linear-gradient(180deg,#2fb85a,rgba(20,18,34,.85))}
.pz-me.idle{background:linear-gradient(180deg,#5a5a7a,rgba(20,18,34,.85))}
.pz-phase{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:4;pointer-events:none;min-width:200px;padding:5px 16px 8px;border-radius:16px;background:#14121fd8;border:2px solid #ffe35a;box-shadow:0 4px 14px #0006;text-align:center}
.pz-phase b{display:block;font-size:1.05rem;font-weight:1000;color:#ffe35a;white-space:nowrap}
.pz-phase i{display:block;height:6px;margin-top:5px;border-radius:9px;background:#ffffff22;overflow:hidden}
.pz-phase i::after{content:'';display:block;height:100%;width:var(--k,0%);background:linear-gradient(90deg,#7dff8a,#ffe35a,#ff5a3a);border-radius:9px}
.pz-phase.glow{border-color:#ffe35a;animation:pz-pulse .35s infinite alternate}
.pz-phase.open{border-color:#7dff8a}.pz-phase.open b{color:#7dff8a}
.pz-phase.slam{border-color:#ff5a3a;background:#8a1a10e8}.pz-phase.slam b{color:#fff}
@keyframes pz-pulse{to{transform:translateX(-50%) scale(1.06)}}
.pz-board{position:absolute;z-index:4;top:10px;right:10px;display:grid;gap:4px;pointer-events:none;min-width:140px}
.pz-row{display:flex;align-items:center;gap:6px;padding:2px 10px 2px 2px;border-radius:999px;background:rgba(20,18,34,.74);border:2px solid var(--ink,#fff);font-weight:900;font-size:.8rem;transition:opacity .3s}
.pz-row.me{background:var(--ink,#fff);color:#14121f}
.pz-row.out{opacity:.45;filter:grayscale(.8)}
.pz-row b{margin-left:auto}
.pz-row .pz-av{width:22px;height:22px}
.pz-row .pz-rn{max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pz-banner{position:absolute;left:50%;top:clamp(130px,32%,280px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fffef0,#ffe98a);color:#3a2a06;box-shadow:0 10px 30px #0006;animation:pz-in .35s cubic-bezier(.2,1.5,.4,1)}
.pz-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.pz-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a5a);color:#4a0a0a}
.pz-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.pz-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px rgba(255,200,60,.7),0 10px 30px #0006}
@keyframes pz-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.pz-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.pz-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #2a1c3a;text-shadow:0 8px 0 #2a1c3a,0 0 40px #ffe35a;animation:pz-beat .9s ease both}
.pz-count span.go{color:#ffe35a}
@keyframes pz-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.pz-intro{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:6;width:min(600px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2c2a48f2,#14121ff2);border:3px solid #ffe35a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:pz-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes pz-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.pz-intro small{letter-spacing:.2em;font-weight:900;color:#ffe35a;font-size:.62rem}
.pz-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;color:#fff;text-shadow:0 3px 0 #2a1c3a}
.pz-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.pz-intro p b{color:#ffe35a}
.pz-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.pz-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.74rem;font-weight:900}
.pz-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff44 0 28%,#14121f88 70%);border:2px solid #ffffffa0;box-shadow:0 6px 18px #0005;touch-action:none}
.pz-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#ffe35a) 55%,#2a1c3a);box-shadow:0 4px 12px #0008;pointer-events:none}
.pz-btns{position:absolute;z-index:7;right:16px;bottom:18px;display:flex;align-items:flex-end;gap:12px}
.pz-btn{position:relative;width:96px;height:96px;border-radius:50%!important;border:3px solid #fff;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.9rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent}
.pz-btn b{position:relative;z-index:1;line-height:1.05}.pz-btn small{display:block;font-size:.55rem;opacity:.85}
.pz-btn span{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(rgba(10,14,22,.72) var(--cd,0%),transparent 0);pointer-events:none}
.pz-btn:active{transform:translateY(3px)}.pz-btn.wait{filter:grayscale(.6) brightness(.85)}
.pz-punch{width:108px;height:108px;background:radial-gradient(circle at 35% 30%,#ffc9a8,#ff5a3a 60%,#b0260e);box-shadow:0 6px 0 #7a1a08,0 10px 22px #0007}
.pz-jump{margin-bottom:58px;background:radial-gradient(circle at 35% 30%,#c8f0ff,#3aa8ff 60%,#14619a);box-shadow:0 6px 0 #0c3a60,0 10px 22px #0007}
.pz-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#14121fb0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.pz-hint{position:absolute;z-index:6;left:50%;bottom:44px;transform:translateX(-50%);padding:6px 14px;border-radius:12px;background:rgba(255,90,58,.92);font-weight:900;font-size:.82rem;pointer-events:none;display:none;white-space:nowrap;box-shadow:0 4px 14px #0005}
.pz-hint.safe{background:rgba(40,150,70,.92)}.pz-hint.go{background:rgba(200,150,10,.94)}
.pz-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none}
.pz-spect .pz-spec{display:block}
.pz-spect .pz-pad,.pz-spect .pz-btns,.pz-spect .pz-help,.pz-spect .pz-hint{display:none!important}
.pz-spec button{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(44,42,72,.94),rgba(20,18,31,.96));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap}
.pz-spec small{display:block;font-size:.58rem;letter-spacing:.16em;color:#ffe35a;text-align:left}
.pz-spec b{display:block;font-size:.95rem;color:var(--ink,#fff)}
.pz-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#14121fe0;font-weight:900}
.pz-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:#fff;opacity:0}
.pz-cine .pz-pad,.pz-cine .pz-btns,.pz-cine .pz-help,.pz-cine .pz-top,.pz-cine .pz-board,.pz-cine .pz-labels,.pz-cine .pz-phase{opacity:0;transition:opacity .4s}
.pz-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.pz-pad{opacity:.45}.pz-btns{opacity:.9}.pz-btn{width:84px;height:84px}.pz-punch{width:94px;height:94px}.pz-jump{margin-bottom:50px}}
@media(pointer:coarse){.pz-help{display:none}.pz-btn small{display:none}}
@media(max-width:980px){.pz-head{display:none}.pz-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:620px){.pz-top{max-width:calc(100% - 20px);top:70px}.pz-phase{top:8px;min-width:0;padding:4px 12px 6px}.pz-phase b{font-size:.9rem}.pz-board{top:124px;left:8px;right:8px;min-width:0;gap:3px;display:flex;flex-wrap:wrap;justify-content:center}.pz-row{font-size:.7rem;padding:1px 6px 1px 1px}.pz-row .pz-rn{display:none}.pz-row .pz-av{width:20px;height:20px}.pz-hint{bottom:178px;white-space:normal;text-align:center;width:max-content;max-width:86%}.pz-chip{min-width:52px;padding:4px 8px}.pz-me b{font-size:.8rem}.pz-me span{font-size:1.2rem}.pz-pad{width:136px;height:136px;left:10px;bottom:14px}.pz-stick{width:54px;height:54px}.pz-btns{right:10px;bottom:16px;gap:8px}.pz-btn{width:84px;height:84px}.pz-punch{width:100px;height:100px}.pz-jump{margin-bottom:64px}.pz-pic{width:32px;height:32px;border-width:2px;font-size:1rem}.pz-tag.me .pz-pic{width:38px;height:38px}.pz-name{font-size:.6rem}.pz-intro{bottom:auto;top:14%}.pz-intro p{font-size:.78rem}.pz-legend span{font-size:.66rem}}
@media(max-height:520px) and (orientation:landscape){.pz-head{display:none}.pz-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.pz-pad{width:124px;height:124px;left:12px;bottom:12px}.pz-btn{width:78px;height:78px}.pz-punch{width:90px;height:90px}.pz-jump{margin-bottom:44px}.pz-top{top:10px;gap:6px;max-width:30%}.pz-chip{min-width:48px;padding:3px 8px}.pz-chip b{font-size:1rem}.pz-me b{font-size:.75rem}.pz-phase{top:6px;padding:3px 12px 5px}.pz-phase b{font-size:.9rem}.pz-board{top:10px;min-width:0;gap:3px}.pz-row{font-size:.72rem;padding:1px 8px 1px 1px}.pz-row .pz-rn{display:none}.pz-row .pz-av{width:20px;height:20px}.pz-intro{transform:translateX(-50%) scale(.74);transform-origin:50% 100%;bottom:2%}.pz-pic{width:30px;height:30px;border-width:2px}.pz-tag.me .pz-pic{width:36px;height:36px}.pz-name{font-size:.58rem}.pz-hint{bottom:12px}}
`;

export function pressDispose() {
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
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? pressSim(v.r, now, v.ctx.uid, v.pending) : pressSim(v.r, now) }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); if (m.stage !== 'crownPlay' || now < m.startsAt || now >= m.deadline || !playing(v)) return false; let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !me?.out && !v.sim?.end }
const name = (v, id) => v.r.players[id]?.name || 'Concorrente';

export function pressView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    pressDispose();
    if (!document.getElementById('pz-style')) { let st = document.createElement('style'); st.id = 'pz-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="pz-wrap"><header class="pz-head"><div><small class="eyebrow">STAR PARTY · OFFICINA STELLARE</small><h1>La Pressa delle <em>Botole</em></h1><p>Entra in una <b>botola aperta</b> prima che cali la pressa!</p></div><div class="pz-clock"><small>ROUND</small><b id="pz-clock">1</b></div></header>
<div class="pz-stage pz-cine" id="pz-stage"><div class="pz-labels" id="pz-labels"></div><div class="pz-flash" id="pz-flash"></div>
<div class="pz-top"><div class="pz-chip pz-me idle" id="pz-me"><span>🏃</span><b id="pz-state">PRONTO</b></div><div class="pz-chip"><b id="pz-round">1</b><small>ROUND</small></div><div class="pz-chip"><b id="pz-alive">0</b><small>IN PIEDI</small></div></div>
<div class="pz-phase" id="pz-phase"><b id="pz-ph">Preparati…</b><i id="pz-bar"></i></div><div class="pz-board" id="pz-board"></div>
<div class="pz-intro" id="pz-intro"><small>STAR PARTY · MINIGIOCO · OFFICINA STELLARE</small><h2>🕳️ LA PRESSA DELLE BOTOLE!</h2>
<p>Nel cortile ci sono <b>8 botole</b>. A ogni round alcune <b>si illuminano</b> e dopo 2 secondi <b>si aprono</b>: sono sempre <b>una in meno</b> dei giocatori. Entra in una botola aperta prima che cali la pressa. Chi resta fuori viene schiacciato!</p>
<div class="pz-legend"><span>💡 Illuminata = sta per aprirsi</span><span>👊 PUGNO: ruba il posto a chi è dentro</span><span>🦘 SALTO: schiva i pugni</span><span>🏆 Vince l’ultimo in piedi</span></div>
<p>WASD o frecce per correre · SPAZIO per saltare · E per il PUGNO (su telefono pad e pulsanti).</p></div>
<div class="pz-count" id="pz-count"><span>3</span></div><div class="pz-banner" id="pz-banner"></div><div class="pz-hint" id="pz-hint"></div>
<div class="pz-spec"><button id="pz-spec" aria-label="Cambia concorrente da guardare"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="pz-spec-name">—</b></span></button></div>
<div class="pz-fallback" id="pz-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
<div class="pz-pad" id="pz-pad" role="application" aria-label="Joystick"><div class="pz-stick" id="pz-stick"></div></div>
<div class="pz-btns"><button class="pz-btn pz-jump" id="pz-jump" aria-label="Salta"><b>SALTA<small>SPAZIO</small></b></button><button class="pz-btn pz-punch" id="pz-punch" aria-label="Pugno"><span id="pz-cd"></span><b>👊 PUGNO<small>E</small></b></button></div>
<p class="pz-help">WASD / frecce per correre · SPAZIO per saltare · E per il PUGNO · entra in una botola aperta!</p>
</div></section>`;
    let stage = ctx.app.querySelector('#pz-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, jumpUntil: 0, punchUntil: 0, raf: 0, lastFrame: 0, runners: new Map(), evSeen: -1, count: -1, shake: 0, hudAt: 0, bot: /pzbot/.test(location.hash), recapShown: false, watch: '', once: new Set(), w: 0, h: 0, plateY: PRESS_IDLE, flash: 0 };
    if (v.bot) window.__pzView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    stage.querySelector('#pz-pad').style.setProperty('--ink', ctx.color(ctx.uid) || '#ffe35a');
    if (!playing(v)) stage.classList.add('pz-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: stage.querySelector('#pz-pad'), stick: stage.querySelector('#pz-stick'), on, tuning: { curve: 1.25 }, set: (x, y) => { v.padX = x; v.padY = y }, onDown: () => unlockAudio(v) });
    on(stage.querySelector('#pz-punch'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); press(v, 'punch') }, { passive: false });
    on(stage.querySelector('#pz-jump'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); press(v, 'jump') }, { passive: false });
    on(stage.querySelector('#pz-spec'), 'click', e => { e.preventDefault(); let s = v.sim; if (!s) return; let others = s.players.filter(p => p.id !== v.ctx.uid && !p.out); if (!others.length) return; let i = others.findIndex(p => p.id === v.watch); v.watch = others[(i + 1) % others.length].id; v.watchSet = true });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if (e.repeat) return;
      if (e.code === 'Space') press(v, 'jump');
      if (e.code === 'KeyE' || e.code === 'KeyJ' || e.code === 'KeyF' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Enter') press(v, 'punch');
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=3');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#pz-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Pressa delle Botole 3D non disponibile', e); stage.querySelector('#pz-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) pressDispose(); return }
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
  return `<span class="pz-av" style="--ink:${v.ctx.color(id)}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}</span>`;
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function press(v, what) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (what === 'punch') {
    if (me && (me.cd > 1 || me.stun > 0)) { v.stage.querySelector('#pz-punch')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
    v.punchUntil = curTick(v) + 2;
  } else v.jumpUntil = curTick(v) + 2;
}
function sampleInput(v) {
  if (v.ctx.watch) return;
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, has = a => a.some(c => k.has(c));
  let ix = (has(KEYS.right) ? 1 : 0) - (has(KEYS.left) ? 1 : 0), iz = (has(KEYS.down) ? 1 : 0) - (has(KEYS.up) ? 1 : 0), vx, vz;
  if (ix || iz) { let l = Math.hypot(ix, iz); vx = ix / l * RUN; vz = iz / l * RUN } else { vx = v.padX * RUN; vz = v.padY * RUN }
  let mask = pressMaskFor(vx, vz, cur + 1 <= v.jumpUntil, cur + 1 <= v.punchUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#pzbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me) { let b = v.botMem ||= {}, q = { ...me, ...b, skill: .95, aggr: .6, prev: v.lastMask }; mask = cpuMask(v.sim, q); for (let key of ['tg', 'wx', 'wz', 'wT', 'react']) b[key] = q[key] }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Pressa delle Botole: invio comandi', e) } }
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
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'punch') { noise('bandpass', 900, 2600, .14, .35, 0, 1.4) }
  else if (kind === 'hit') { noise('lowpass', 2200, 140, .22, .9); tone('square', 220, 70, .18, .16) }
  else if (kind === 'eject') { noise('lowpass', 2400, 120, .3, 1); tone('square', 300, 60, .3, .16); tone('triangle', 900, 300, .35, .12, .08) }
  else if (kind === 'enter') { tone('triangle', 330, 660, .12, .16); tone('sine', 880, 1320, .16, .12, .1); noise('highpass', 2000, 5000, .1, .08) }
  else if (kind === 'clang') { tone('square', 180, 160, .25, .12); tone('triangle', 1240, 1180, .5, .08); noise('bandpass', 3000, 2000, .25, .2, 0, 3) }
  else if (kind === 'jump') { tone('sine', 300, 700, .16, .12) }
  else if (kind === 'glow') { [880, 1175].forEach((f, i) => tone('triangle', f, f, .18, .14, i * .12)) }
  else if (kind === 'open') { tone('sawtooth', 120, 70, .5, .1); noise('bandpass', 400, 1600, .45, .25, 0, 2); [660, 990].forEach((f, i) => tone('triangle', f, f, .14, .14, .15 + i * .1)) }
  else if (kind === 'tick') { tone('square', 1500, 1500, .05, .08) }
  else if (kind === 'hiss') { noise('highpass', 1500, 6000, .6, .35) }
  else if (kind === 'slam') { noise('lowpass', 900, 40, 1.1, 1.3); tone('sine', 90, 30, .9, .5); tone('square', 60, 30, .5, .18) }
  else if (kind === 'squash') { tone('sawtooth', 500, 90, .35, .12); noise('lowpass', 1200, 200, .25, .4) }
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
  let R = prng(23), tx = {};
  // Lamiera mandorlata del cortile.
  tx.plate = canvasTex(T, 256, 256, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#8b93a6'); gr.addColorStop(1, '#79819a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++)for (let x = 0; x < 8; x++) { let cx = x * 32 + (y % 2) * 16 + 8, cy = y * 32 + 16; g.save(); g.translate(cx, cy); g.rotate((x + y) % 2 ? .7 : -.7); g.fillStyle = '#a4acbf'; g.fillRect(-9, -2.5, 18, 5); g.fillStyle = '#5a6070'; g.fillRect(-9, 2, 18, 1.5); g.restore() }
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(40,30,20,${.05 + R() * .1})`; g.beginPath(); g.arc(R() * w, R() * h, 2 + R() * 8, 0, 7); g.fill() }
    g.strokeStyle = '#4a5060'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
  });
  tx.hazard = canvasTex(T, 256, 32, (g, w, h) => { g.fillStyle = '#ffcf1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a22'; for (let x = -32; x < w + 32; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.closePath(); g.fill() } });
  tx.concrete = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#7a7470'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { g.fillStyle = ['#847e7a', '#6e6864', '#8e8884', '#726c68'][i % 4]; g.globalAlpha = .5; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3) } g.globalAlpha = 1; g.strokeStyle = '#5e5854'; g.lineWidth = 2; g.strokeRect(0, 0, w, h) });
  tx.steel = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#5a6272'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(255,255,255,${R() * .06})`; g.beginPath(); let y = R() * h; g.moveTo(0, y); g.lineTo(w, y + R() * 4 - 2); g.stroke() } for (let y = 0; y < 4; y++)for (let x = 0; x < 4; x++) { g.fillStyle = '#3a404c'; g.beginPath(); g.arc(x * 64 + 32, y * 64 + 32, 5, 0, 7); g.fill(); g.fillStyle = '#8a92a2'; g.beginPath(); g.arc(x * 64 + 31, y * 64 + 31, 3, 0, 7); g.fill() } });
  tx.brick = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#5a2a22'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++)for (let x = 0; x < 8; x++) { g.fillStyle = ['#9a4a3a', '#8a3e30', '#a65442', '#7e3a2e'][(x * 3 + y) % 4]; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14) } });
  // Coperchio della botola: ghisa con la stella e le scritte in rilievo.
  tx.cover = canvasTex(T, 256, 256, (g, w, h) => {
    let cx = w / 2, gr = g.createRadialGradient(cx, cx, 10, cx, cx, cx); gr.addColorStop(0, '#5c6068'); gr.addColorStop(1, '#3a3d44'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#6e737c'; g.lineWidth = 6; for (let r of [118, 92, 60]) { g.beginPath(); g.arc(cx, cx, r, 0, 7); g.stroke() }
    g.lineWidth = 4; for (let k = 0; k < 16; k++) { let a = k / 16 * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(a) * 62, cx + Math.sin(a) * 62); g.lineTo(cx + Math.cos(a) * 90, cx + Math.sin(a) * 90); g.stroke() }
    g.fillStyle = '#7a7f88'; g.beginPath(); for (let k = 0; k < 10; k++) { let a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 20 : 48; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cx + Math.sin(a) * rr) } g.closePath(); g.fill();
    g.fillStyle = '#2a2c32'; g.beginPath(); for (let k = 0; k < 10; k++) { let a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 14 : 36; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cx + Math.sin(a) * rr + 2) } g.closePath(); g.fill();
  });
  tx.beam = canvasTex(T, 32, 128, (g, w, h) => { let gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,240,140,.95)'); gr.addColorStop(.4, 'rgba(255,220,80,.35)'); gr.addColorStop(1, 'rgba(255,200,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.beam.wrapS = tx.beam.wrapT = T.ClampToEdgeWrapping;
  tx.glow = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.glow.wrapS = tx.glow.wrapT = T.ClampToEdgeWrapping;
  tx.shadow = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.75, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.shadow.wrapS = tx.shadow.wrapT = T.ClampToEdgeWrapping;
  return tx;
}
function build(v, T) {
  let stage = v.stage;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.fog = new T.Fog('#4a3a5a', 70, 210);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .35;
  v.camera = new T.PerspectiveCamera(56, 1, .1, 900);
  const tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .8, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  const texR = (t, rx, ry) => { let c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c };
  // Luci: tramonto viola sull'officina, con i lampioni gialli.
  scene.add(new T.HemisphereLight('#ffe8f0', '#4a4058', 1.25));
  let sunDir = new T.Vector3(.5, .75, .45).normalize(), sun = v.sun = new T.DirectionalLight('#ffd8b0', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera, ext = HS + 6; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 120; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  sun.position.copy(sunDir).multiplyScalar(50); scene.add(sun, sun.target);
  v.sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){float y=vP.y;vec3 top=vec3(.12,.1,.32),mid=vec3(.55,.32,.6),hor=vec3(1.,.62,.42);vec3 c=mix(hor,mid,smoothstep(-.02,.25,y));c=mix(c,top,smoothstep(.2,.8,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.7,.4)*pow(sd,8.)*.35+vec3(1.,.95,.8)*pow(sd,400.)*2.;
vec2 g=floor(vP.xz/(y+.2)*90.);float st=step(.997,h(g))*smoothstep(.25,.7,y)*(.6+.4*sin(time*2.+h(g+3.)*20.));c+=vec3(st);
if(y<0.)c=mix(hor,vec3(.25,.22,.28),clamp(-y*6.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // ---- Terreno: piazzale di cemento e cortile di lamiera ----
  let ground = add(new T.PlaneGeometry(400, 400), M({ map: texR(tx.concrete, 60, 60), color: '#9a948e' }), 0, -.02, 0, scene, false); ground.rotation.x = -Math.PI / 2;
  // Il pavimento del cortile ha i fori delle botole: lo si compone a strisce attorno a ogni foro.
  let floorMat = M({ map: texR(tx.plate, HS / 2, HS / 2), metalness: .35, roughness: .55 });
  let shape = new T.Shape(); shape.moveTo(-HS, -HS); shape.lineTo(HS, -HS); shape.lineTo(HS, HS); shape.lineTo(-HS, HS); shape.closePath();
  for (let [hx, hz] of HATCH) { let hole = new T.Path(); hole.absarc(hx, -hz, HR, 0, Math.PI * 2, true); shape.holes.push(hole) }
  let fg = new T.ShapeGeometry(shape, 40), uv = fg.attributes.uv, pos = fg.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + HS) / (2 * HS), (pos.getY(i) + HS) / (2 * HS));
  let floor = add(fg, floorMat, 0, .1, 0, scene, false); floor.rotation.x = -Math.PI / 2;
  // Bordo con le strisce gialle e nere e i paracolpi.
  let hz = M({ map: texR(tx.hazard, 6, 1), roughness: .6 });
  for (let s of [-1, 1]) { add(new T.BoxGeometry(2 * HS + 1.6, .5, .8), hz, 0, .25, s * (HS + .4)); let b = add(new T.BoxGeometry(2 * HS + 1.6, .5, .8), hz, s * (HS + .4), .25, 0); b.rotation.y = Math.PI / 2 }
  // ---- Le 8 botole ----
  v.hatches = [];
  let rimMat = M({ color: '#3a3d46', metalness: .7, roughness: .35 }), coverMat = M({ map: tx.cover, metalness: .55, roughness: .45 }), coverSide = M({ color: '#3a3d44', metalness: .6, roughness: .4 });
  let shaftMat = new T.MeshStandardMaterial({ color: '#2a2e3a', side: T.BackSide, roughness: .9 });
  HATCH.forEach(([x, z], k) => {
    let g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
    let rim = add(new T.TorusGeometry(HR + .06, .12, 8, 36), rimMat, 0, .12, 0, g); rim.rotation.x = Math.PI / 2;
    let shaft = add(new T.CylinderGeometry(HR, HR, 3, 28, 1, true), shaftMat, 0, -1.4, 0, g, false);
    let bottom = add(new T.CircleGeometry(HR, 28), new T.MeshBasicMaterial({ color: '#1a1c24' }), 0, -2.6, 0, g, false); bottom.rotation.x = -Math.PI / 2;
    let safeGlow = add(new T.CircleGeometry(HR * .98, 28), new T.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), 0, -2.55, 0, g, false); safeGlow.rotation.x = -Math.PI / 2;
    // Coperchio incernierato sul bordo posteriore.
    let hinge = new T.Group(); hinge.position.set(0, .16, -HR); g.add(hinge);
    let cover = add(new T.CylinderGeometry(HR - .02, HR - .02, .12, 32), [coverSide, coverMat, coverSide], 0, 0, HR, hinge);
    let ring = add(new T.RingGeometry(HR + .2, HR + .62, 40), new T.MeshBasicMaterial({ color: '#ffe35a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending }), 0, .13, 0, g, false); ring.rotation.x = -Math.PI / 2;
    let beam = add(new T.CylinderGeometry(HR * .95, HR * 1.05, 9, 24, 1, true), new T.MeshBasicMaterial({ map: tx.beam, color: '#ffe35a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide, blending: T.AdditiveBlending }), 0, 4.6, 0, g, false);
    let lamp = new T.Mesh(new T.SphereGeometry(.14, 10, 8), new T.MeshBasicMaterial({ color: '#555b66' })); lamp.position.set(HR + .35, .25, 0); g.add(lamp);
    v.hatches.push({ g, hinge, cover, ring, beam, lamp, safeGlow, ang: 0, glow: 0 });
  });
  // ---- La pressa: un'enorme lastra d'acciaio appesa a quattro pistoni ----
  let P = v.press = new T.Group(); scene.add(P);
  let PS = 2 * HS + 1.8, steel = M({ map: texR(tx.steel, 4, 4), metalness: .25, roughness: .45, color: '#c8d0e0' });
  add(new T.BoxGeometry(PS, 1.6, PS), [M({ map: texR(tx.hazard, 8, 1) }), M({ map: texR(tx.hazard, 8, 1) }), steel, M({ color: '#2a2e38', metalness: .5, roughness: .6 }), M({ map: texR(tx.hazard, 8, 1) }), M({ map: texR(tx.hazard, 8, 1) })], 0, .8, 0, P, false);
  add(new T.BoxGeometry(PS * .7, .8, PS * .7), steel, 0, 2, 0, P, false);
  let star = new T.Shape(); for (let k = 0; k < 10; k++) { let a = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 1.4 : 3.4; star[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr) } star.closePath();
  let st = add(new T.ExtrudeGeometry(star, { depth: .3, bevelEnabled: false }), M({ color: '#ffcf1a', metalness: .4, roughness: .35, emissive: '#5a4000' }), 0, 2.42, 0, P, false); st.rotation.x = -Math.PI / 2;
  // Bulloni sotto la lastra (si vedono quando scende).
  let boltGeo = new T.CylinderGeometry(.18, .18, .12, 8), bolts = new T.InstancedMesh(boltGeo, M({ color: '#6a7080', metalness: .8, roughness: .3 }), 36), dm = new T.Object3D(), bi = 0;
  for (let i = 0; i < 6; i++)for (let j = 0; j < 6; j++) { dm.position.set((i - 2.5) * PS / 6.4, -.05, (j - 2.5) * PS / 6.4); dm.updateMatrix(); bolts.setMatrixAt(bi++, dm.matrix) }
  P.add(bolts);
  v.rods = []; let rodMat = M({ color: '#d8dce6', metalness: .9, roughness: .18 }), sleeve = M({ color: '#3a3f4c', metalness: .6, roughness: .4 });
  for (let [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    let x = sx * PS * .36, z = sz * PS * .36;
    let rod = add(new T.CylinderGeometry(.55, .55, 1, 18), rodMat, x, 0, z, scene, false);
    let sl = add(new T.CylinderGeometry(1.1, 1.1, 14, 18), sleeve, x, 54, z, scene, false);
    v.rods.push({ rod, sl, x, z });
  }
  // Portale che regge i pistoni.
  let frame = M({ color: '#d84a2a', metalness: .4, roughness: .5 }), FH = 64, FX = HS + 4;
  for (let [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { add(new T.BoxGeometry(1.6, FH, 1.6), frame, sx * FX, FH / 2, sz * FX, scene, false); add(new T.BoxGeometry(2.6, .5, 2.6), M({ color: '#2a2c34' }), sx * FX, .25, sz * FX) }
  for (let s of [-1, 1]) { add(new T.BoxGeometry(2 * FX + 1.6, 2.4, 1.6), frame, 0, FH - 1, s * FX, scene, false); add(new T.BoxGeometry(1.6, 2.4, 2 * FX + 1.6), frame, s * FX, FH - 1, 0, scene, false); add(new T.BoxGeometry(2 * FX, 2, 1.4), frame, 0, FH - 1, s * PS * .36, scene, false) }
  // Ombra della pressa: cresce mentre scende.
  v.pshadow = add(new T.PlaneGeometry(PS + 4, PS + 4), new T.MeshBasicMaterial({ map: tx.shadow, color: '#000000', transparent: true, opacity: 0, depthWrite: false }), 0, .14, 0, scene, false); v.pshadow.rotation.x = -Math.PI / 2; v.pshadow.renderOrder = 2;
  // ---- Fuori dal cortile: capannoni, ciminiere, casse e lampioni ----
  let brick = M({ map: texR(tx.brick, 4, 2) }), roofM = M({ color: '#3a3e4a', metalness: .3, roughness: .6 }), winM = M({ color: '#ffd77a', emissive: '#ffb030', emissiveIntensity: .9 });
  const shed = (x, z, w, d, h, ry) => {
    let g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    add(new T.BoxGeometry(w, h, d), brick, 0, h / 2, 0, g);
    for (let k = 0; k < 3; k++) { let r = add(new T.BoxGeometry(w / 3 + .2, .3, d + .4), roofM, (k - 1) * w / 3, h + .9, 0, g); r.rotation.z = .5; add(new T.BoxGeometry(.2, 1.8, d), winM, (k - 1) * w / 3 + w / 6 - .2, h + .9, 0, g, false) }
    for (let k = 0; k < 4; k++) add(new T.BoxGeometry(1.4, 1.6, .1), winM, (k - 1.5) * w / 4.5, h * .55, d / 2 + .05, g, false);
    return g;
  };
  shed(0, -(HS + 24), 34, 12, 9, 0); shed(-(HS + 24), 6, 26, 10, 8, Math.PI / 2); shed(HS + 26, -4, 28, 11, 10, -Math.PI / 2);
  for (let [x, z, h] of [[-14, -(HS + 32), 26], [10, -(HS + 33), 32], [HS + 34, 14, 24]]) { add(new T.CylinderGeometry(1.4, 1.8, h, 14), brick, x, h / 2, z); add(new T.CylinderGeometry(1.6, 1.6, 1, 14), M({ color: '#2a2a2a' }), x, h, z) }
  let crateM = M({ color: '#b07a3a' }), crateGeo = new T.BoxGeometry(1.6, 1.6, 1.6), Rc = prng(5);
  for (let i = 0; i < 18; i++) { let a = Math.PI * (1.15 + Rc() * .7) + (i % 2 ? Math.PI * .35 : -Math.PI * .35), d = HS + 5 + Rc() * 9, c = add(crateGeo, crateM, Math.cos(a) * d, .8, Math.sin(a) * d); c.rotation.y = Rc() * 3; if (Rc() < .4) { let c2 = add(crateGeo, crateM, c.position.x, 2.4, c.position.z); c2.rotation.y = Rc() * 3 } }
  let drumM = M({ color: '#2a7ad8', metalness: .4, roughness: .5 }), drumGeo = new T.CylinderGeometry(.6, .6, 1.4, 14);
  for (let i = 0; i < 12; i++) { let a = Math.PI * (1.1 + Rc() * .8), d = HS + 4 + Rc() * 7; add(drumGeo, i % 3 ? drumM : M({ color: '#e84a2a', metalness: .4, roughness: .5 }), Math.cos(a) * d, .7, Math.sin(a) * d) }
  for (let [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let x = sx * (HS + 2.6) + (sz ? 7 : 0), z = sz * (HS + 2.6) + (sx ? 7 : 0);
    add(new T.CylinderGeometry(.12, .15, 6, 8), M({ color: '#2a2c34', metalness: .6 }), x, 3, z);
    add(new T.SphereGeometry(.4, 12, 8), new T.MeshBasicMaterial({ color: '#ffe9a0' }), x, 6.1, z, scene, false);
    let gl = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: '#ffc860', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); gl.scale.setScalar(4); gl.position.set(x, 6.1, z); scene.add(gl);
  }
  // ---- Particelle (scintille, polvere, stelline) ----
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.1, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 360), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh);
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 240), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  v.dm = dm; v.col = new T.Color();
  resize(v); v.ready = true;
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 64 : 52; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Personaggi (come in Ladri di galline e Caccia alle stelle)
// ---------------------------------------------------------------------------------------------
function makeRunner(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42, metalness: .05 }), dmm = new T.MeshStandardMaterial({ color: dark, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  part(new T.CapsuleGeometry(.34, .46, 6, 14), cm, 0, 1.02, 0);
  let belly = part(new T.SphereGeometry(.27, 14, 10), lm, 0, .95, -.14); belly.scale.set(1, 1.15, .7);
  part(new T.CylinderGeometry(.36, .36, .1, 16), dmm, 0, .76, 0);
  let head = new T.Group(); head.position.set(0, 1.66, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .05, .02, head); cap.rotation.x = -.18;
  let brim = part(new T.CylinderGeometry(.3, .3, .05, 16, 1, false, 0, Math.PI), dmm, 0, .07, -.22, head); brim.rotation.y = Math.PI / 2; brim.scale.z = 1.3;
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.06, 10, 8), black, s * .12, -.02, -.3, head); part(new T.SphereGeometry(.022, 6, 6), white, s * .12 + .02, .01, -.355, head); let ch = part(new T.SphereGeometry(.05, 8, 6), new T.MeshBasicMaterial({ color: '#ff9b9b', transparent: true, opacity: .6 }), s * .21, -.11, -.25, head); ch.scale.z = .4 }
  let mouth = part(new T.TorusGeometry(.06, .015, 6, 12, Math.PI), black, 0, -.13, -.31, head); mouth.rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.1, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .14, end.parameters?.depth ? -.06 : 0, piv); return piv };
  // Guantoni da boxe al posto delle mani.
  let glove = new T.MeshStandardMaterial({ color: '#e8302a', roughness: .35 });
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.17, 12, 10), glove), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.17, 12, 10), glove);
  let legL = limb(-.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm);
  let dizzy = new T.Group(); dizzy.position.y = 2.25; rig.add(dizzy);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.11, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .42, 0, Math.sin(i * 2.1) * .42); dizzy.add(st) }
  dizzy.visible = false;
  let ring = new T.Mesh(new T.RingGeometry(.55, .7, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .14; g.add(ring);
  let blob = new T.Mesh(new T.CircleGeometry(.7, 24), new T.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .3, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .13; v.scene.add(blob);
  // "Frittella": il personaggio schiacciato dalla pressa.
  let pancake = new T.Mesh(new T.CylinderGeometry(.95, 1, .1, 24), new T.MeshStandardMaterial({ color, roughness: .5 })); pancake.visible = false; v.scene.add(pancake);
  v.scene.add(g);
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'pz-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'pz-pic'; pic.textContent = ch?.icon || '🏃';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'pz-name';
  let nm = document.createElement('span'); nm.textContent = mine ? 'TU' : name(v, id).slice(0, 12); let cnt = document.createElement('i'); label.append(nm, cnt);
  tagEl.append(pic, label); v.stage.querySelector('#pz-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, dizzy, ring, blob, pancake, tagEl, cnt, yaw: 0, phase: 0, x: 0, z: 0, y: 0, init: false, shown: '', flat: 0 };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1) {
  if (!v.pfx) return;
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 350; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color: Array.isArray(color) ? color[i % color.length] : color }) }
}
function confetti(v, x, y, z, n) {
  if (!v.confetti) return;
  let L = v.confetti.list; for (let i = 0; i < n && L.length < 235; i++)L.push({ x: x + (Math.random() - .5) * 14, y: y + Math.random() * 2, z: z + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
}
function updateParticles(v, dt) {
  let dm = v.dm, col = v.col, n = 0, { mesh, list } = v.pfx;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .96; p.vz *= .96; if (p.y < .15) { p.y = .15; p.vy *= -.3 } }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let C = v.confetti; n = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.6, p.vy - 6 * dt); p.x += (p.vx + Math.sin(p.life * 4) * .8) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; p.rx += dt * 5; p.ry += dt * 3; if (p.y < .14) { p.y = .14; p.vx = p.vz = 0 } }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(Math.min(1, p.life * 2)); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && playing(v) && (!me.out || (s.ph !== 'roam' && me.out === s.round))) return me;
  let w = s.players.find(p => p.id === v.watch);
  if (!w || (w.out && !(s.ph !== 'roam' && w.out === s.round)) || !v.watchSet) { if (!w || w.out) { w = s.players.filter(p => !p.out).sort((a, b) => a.i - b.i)[0] || s.players[0]; v.watch = w?.id || '' } }
  return w || s.players[0];
}
// Altezza della pressa (y del fondo della lastra) in base alla fase del round.
function plateAt(s, alpha) {
  let dur = s.tick - s.phT + alpha, n = s.round;
  if (s.ph === 'roam') return PRESS_IDLE;
  if (s.ph === 'glow') return lerp(PRESS_IDLE, PRESS_LOW + 3, ease(clamp(dur / GLOW_T, 0, 1)));
  if (s.ph === 'open') return lerp(PRESS_LOW + 3, PRESS_LOW, clamp(dur / OPEN_T(n), 0, 1));
  if (s.ph === 'slam') { let k = clamp(dur / IMPACT, 0, 1); return dur < IMPACT ? lerp(PRESS_LOW, PRESS_HIT, k * k * k) : PRESS_HIT }
  if (s.ph === 'rise') return lerp(PRESS_HIT, PRESS_IDLE, ease(clamp(dur / RISE_T, 0, 1)));
  return PRESS_IDLE;
}
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  let s = v.sim = mySim(v), started = now >= m.startsAt, recap = m.stage === 'crownRecap';
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 1;
  let me = s.players.find(p => p.id === ctx.uid);
  events(v, s, me);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, wt = performance.now() / 1000, f = focusOf(v, s), dur = s.tick - s.phT + alpha;
  v.stage.classList.toggle('pz-cine', now < m.startsAt - 3300);
  // ---- Pressa ----
  let py = plateAt(s, alpha); v.plateY = py; v.press.position.y = py;
  if (s.ph === 'slam' && dur > IMPACT && dur < IMPACT + 3) v.press.position.y += Math.sin(dur * 9) * .05;
  for (let rd of v.rods) { let top = 47, len = Math.max(.5, top - (py + 2.4)); rd.rod.scale.y = len; rd.rod.position.y = py + 2.4 + len / 2 }
  v.pshadow.material.opacity = clamp(1 - (py - 2) / 24, 0, .85) * .8;
  // ---- Botole ----
  let lit = new Set(s.lit);
  v.hatches.forEach((h, k) => {
    let isLit = lit.has(k) && ['glow', 'open'].includes(s.ph), hs = s.hat[k], occ = hs.occ >= 0 ? s.players[hs.occ] : null;
    let open = (s.ph === 'open' && lit.has(k)) || (s.ph === 'rise' && lit.has(k) && dur < 14);
    let want = open ? -1.95 : 0; h.ang += (want - h.ang) * (1 - Math.exp(-dt * (open ? 9 : 16))); h.hinge.rotation.x = h.ang;
    let gl = isLit && !occ ? (s.ph === 'glow' ? .55 + Math.sin(wt * 14) * .35 : .75 + Math.sin(wt * 6) * .15) : occ && s.ph === 'open' ? .5 : 0;
    h.glow += (gl - h.glow) * (1 - Math.exp(-dt * 12));
    h.ring.material.opacity = h.glow; h.ring.material.color.set(occ ? ctx.color(occ.id) : s.ph === 'open' ? '#7dff8a' : '#ffe35a');
    h.beam.material.opacity = isLit && !occ ? h.glow * .7 : 0; h.beam.material.color.set(s.ph === 'open' ? '#9dffb0' : '#ffe35a');
    h.safeGlow.material.opacity = open ? .55 + Math.sin(wt * 5) * .2 : 0;
    h.lamp.material.color.set(isLit ? (Math.floor(wt * 6) % 2 ? '#ffe35a' : '#ff8a1a') : '#555b66');
  });
  // ---- Concorrenti ----
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) { k = makeRunner(v, p.id); v.runners.set(p.id, k) }
    let tx = lerp(p.px, p.x, alpha), tz = lerp(p.pz, p.z, alpha), ty = lerp(p.py ?? p.y, p.y, alpha);
    if (!k.init || p.id === ctx.uid && !ctx.watch || Math.abs(tx - k.x) + Math.abs(tz - k.z) > 5) { k.x = tx; k.z = tz; k.init = true }
    else { let q = 1 - Math.exp(-dt * 16); k.x += (tx - k.x) * q; k.z += (tz - k.z) * q }
    let inside = p.in >= 0, sink = inside ? -.95 : 0;
    if (inside && s.ph === 'slam') sink = -2.4;
    let wantY = ty + .1 + sink; k.y += (wantY - k.y) * (1 - Math.exp(-dt * (inside ? 10 : 30)));
    let crushed = p.out && p.out === s.round && (s.ph === 'slam' && dur >= IMPACT || s.ph === 'rise' || s.ph === 'end');
    if (crushed) { k.flat = Math.min(1, k.flat + dt * 8) } else if (!p.out) k.flat = 0;
    let gone = p.out && !crushed;
    k.g.visible = !gone && !crushed; k.blob.visible = !gone && !crushed && !inside; k.pancake.visible = crushed;
    if (crushed) { k.pancake.position.set(k.x, .17, k.z); k.pancake.scale.set(1 + k.flat * .3, 1, 1 + k.flat * .3) }
    k.g.position.set(k.x, k.y, k.z); k.blob.position.set(k.x, .13, k.z); k.blob.material.opacity = .3 * clamp(1 - ty / 2, .3, 1);
    let hv = Math.sqrt(p.vx * p.vx + p.vz * p.vz), lvl = p.mask >> 4 & 3;
    if (p.stun <= 0 && hv > .6 && !inside) k.yaw += angDiff(Math.atan2(-p.vx, -p.vz), k.yaw) * (1 - Math.exp(-dt * 12));
    else if (p.stun <= 0 && (inside || lvl)) k.yaw += angDiff(Math.atan2(-p.fx, -p.fz), k.yaw) * (1 - Math.exp(-dt * 12));
    k.g.rotation.y = k.yaw; k.rig.rotation.set(0, 0, 0); k.rig.position.y = 0; k.head.rotation.x = 0;
    k.phase += dt * (3 + hv * 1.6); let sw = Math.sin(k.phase) * Math.min(1, hv / 5) * .95, aL = -sw * .8, aR = sw * .8, lL = sw, lR = -sw;
    if (ty > .05) { lL = .7; lR = -.3; aL = aR = -2.4 }
    if (inside) { aL = aR = -.6 + Math.sin(wt * 5 + p.i) * .15 }
    if (p.pt > 0) { let side = (p.punches % 2) ? 'L' : 'R'; if (side === 'R') aR = -1.6; else aL = -1.6; k.rig.rotation.x = -.18 }
    let dizzy = p.stun > 0;
    if (dizzy) { k.rig.rotation.y = wt * 14; k.rig.rotation.z = Math.sin(wt * 9) * .25; aL = aR = -1.2 }
    if (!started) { aR = -2.6 + Math.sin(wt * 9 + p.i) * .4; k.rig.position.y = Math.abs(Math.sin(wt * 4 + p.i)) * .12 }
    if (s.ph === 'glow' || (s.ph === 'open' && !inside)) k.head.rotation.x = .25;
    if (s.end && !p.out) { k.rig.position.y = Math.abs(Math.sin(wt * 6)) * .45; aL = aR = -2.9 }
    k.armL.rotation.x = aL; k.armR.rotation.x = aR; k.legL.rotation.x = lL; k.legR.rotation.x = lR;
    k.armL.rotation.z = -.12; k.armR.rotation.z = .12;
    k.dizzy.visible = dizzy; k.dizzy.rotation.y = wt * 6;
    k.ring.visible = !inside; k.ring.material.opacity = p.imm > 0 && Math.floor(wt * 10) % 2 ? .25 : .8;
  }
  updateParticles(v, dt);
  v.sky.material.uniforms.time.value = wt;
  // ---- Telecamera: dall'alto sul cortile; quando cala la pressa, inquadratura larga di lato ----
  let fk = f ? v.runners.get(f.id) : null, fx = fk ? fk.x : 0, fz = fk ? fk.z : 0, P = v.portrait;
  let look = new T.Vector3(fx * .5, 0, fz * .5 + (P ? 0 : -.5)), want = look.clone().add(new T.Vector3(0, P ? 23 : 16, P ? 13 : 12.5)), smooth = 5;
  let tour = now - (m.tourAt || m.startsAt - TOUR), toFollow = m.startsAt - 3300 - now;
  let cine = 0;
  if (s.ph === 'slam') cine = ease(clamp(dur / 6, 0, 1)); else if (s.ph === 'rise') cine = 1 - ease(clamp((dur - 16) / 12, 0, 1)); else if (s.ph === 'end') cine = 1;
  if (cine > 0) {
    let wide = new T.Vector3(0, P ? 15 : 8.5, HS + (P ? 30 : 19)), wl = new T.Vector3(0, P ? 3 : 3.5, 0);
    want.lerp(wide, cine); look.lerp(wl, cine); smooth = 8;
  }
  if (!started && toFollow > -2000) {
    let a = .6 + tour / 1000 * .22, rad = HS + (P ? 26 : 18), orb = new T.Vector3(Math.sin(a) * rad, P ? 24 : 15, Math.cos(a) * rad), ol = new T.Vector3(0, lerp(17, 2, ease(clamp((tour - 600) / 4200, 0, 1))), 0);
    let k = toFollow > 0 ? 0 : ease(clamp(-toFollow / 2000, 0, 1));
    want = orb.lerp(want, k); look = ol.lerp(look, k); smooth = 30;
  }
  if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, q); v.look.lerp(look, q * 1.3) }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .9; cam.position.y += (Math.random() - .5) * v.shake * .8 }
  cam.lookAt(v.look); v.sky.position.copy(cam.position);
  v.sun.position.set(fx * .5 + 25, 38, fz * .5 + 22); v.sun.target.position.set(fx * .5, 0, fz * .5);
  if (v.flash > 0) { v.flash = Math.max(0, v.flash - dt * 2.5); let fl = v.stage.querySelector('#pz-flash'); if (fl) fl.style.opacity = v.flash }
  // ---- Etichette (dopo aver mosso la telecamera) ----
  let W = v.w, Hh = v.h, vec = v.tmpV || (v.tmpV = new T.Vector3());
  for (let p of s.players) {
    let k = v.runners.get(p.id), crushed = !k.g.visible && k.pancake.visible;
    vec.set(k.x, crushed ? .9 : Math.max(k.y + 2.45, .9), k.z).project(cam);
    let vis = (k.g.visible || crushed) && v.plateY > 4 && vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15 && !(cine > .5 && !crushed && p.in >= 0);
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(cam.position.distanceTo(k.g.position) * 10)); let tag = crushed ? '🥞' : p.in >= 0 ? '🕳️' : ''; if (k.shown !== tag) { k.shown = tag; k.cnt.textContent = tag } k.tagEl.classList.toggle('stun', p.stun > 0); k.tagEl.classList.toggle('safe', p.in >= 0) }
  }
  v.renderer.render(v.scene, cam);
}

// ---------------------------------------------------------------------------------------------
// Eventi, interfaccia e conclusione
// ---------------------------------------------------------------------------------------------
function events(v, s, me) {
  let uid = v.ctx.uid, nm = id => name(v, id), last = s.ev.at(-1)?.n ?? 0;
  if (v.evSeen < 0) { v.evSeen = last; return }
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    let mine = e.id === uid;
    if (e.k === 'punch' || e.k === 'whiff') { if (mine) sfx(v, 'punch') }
    else if (e.k === 'jump') { if (mine) sfx(v, 'jump', .8) }
    else if (e.k === 'hit') {
      burst(v, e.x, 1.2, e.z, 14, ['#ffffff', '#ffe35a', '#ff8a3a'], 4, 3, .45, 1.1); if (mine || e.by === uid) sfx(v, 'hit', 1); else sfx(v, 'hit', .3);
      if (mine) { v.shake = .4 } else if (e.by === uid) banner(v, '👊 Colpito ' + nm(e.id) + '!', '', 900, 'good');
    }
    else if (e.k === 'eject') {
      burst(v, e.x, 1.4, e.z, 26, ['#ffffff', '#ffe35a', '#ff5a3a'], 5, 4, .6, 1.3); sfx(v, 'eject', mine || e.by === uid ? 1 : .45);
      if (mine) { v.shake = .7; banner(v, '😱 ' + nm(e.by) + ' ti ha buttato fuori!', 'Trova un’altra botola o riprenditi il posto', 1500, 'bad') }
      else if (e.by === uid) banner(v, '👊 Hai cacciato ' + nm(e.id) + '!', 'Presto, salta dentro!', 1300, 'good');
    }
    else if (e.k === 'enter') {
      burst(v, e.x, .6, e.z, 16, ['#7dff8a', '#ffffff'], 2.5, 4, .5); sfx(v, 'enter', mine ? 1 : .35);
      if (mine) banner(v, '🕳️ Sei dentro!', 'Difendi la botola con i PUGNI', 1100, 'good');
    }
    else if (e.k === 'glow') {
      sfx(v, 'glow'); let n = e.lit.length;
      banner(v, '💡 Round ' + e.round + ': si illuminano ' + n + (n === 1 ? ' botola!' : ' botole!'), n === 1 ? 'Ce n’è una sola: tutti lì!' : 'Una in meno dei giocatori: corri!', 1600, 'gold');
    }
    else if (e.k === 'open') { sfx(v, 'open'); for (let k of s.lit) { let [x, z] = HATCH[k]; burst(v, x, .4, z, 8, '#c8ccd8', 2.5, 2, .5) } }
    else if (e.k === 'close') { sfx(v, 'clang'); sfx(v, 'hiss', .8) }
    else if (e.k === 'crush') {
      v.shake = 1.4; v.flash = .55; sfx(v, 'slam');
      for (let [x, z] of [[-HS, 0], [HS, 0], [0, -HS], [0, HS]]) burst(v, x, .4, z, 18, '#cfc8c0', 7, 1.5, .9, 1.6);
      for (let id of e.ids) { let p = s.players.find(q => q.id === id); if (p) burst(v, p.x, .5, p.z, 22, [v.ctx.color(id), '#ffe35a', '#ffffff'], 5, 3, .8, 1.2) }
      setTimeout(() => { if (view === v) sfx(v, 'squash') }, 120);
      if (e.ids.includes(uid)) banner(v, '🥞 Schiacciato!', 'Sei fuori: ora guardi la partita', 2200, 'bad');
      else if (e.ids.length) banner(v, '🥞 ' + e.ids.map(nm).join(', ') + (e.ids.length > 1 ? ' schiacciati!' : ' schiacciato!'), me && !me.out ? 'Ti sei salvato!' : '', 2000, '');
    }
    else if (e.k === 'win') { sfx(v, 'win'); if (v.camera) confetti(v, 0, 7, 0, 160); banner(v, e.id ? '🏆 ' + (e.id === uid ? 'Hai vinto!' : nm(e.id) + ' vince!') : '🥞 Tutti schiacciati!', e.id ? 'Ultimo a restare in piedi' : 'Vince chi era più vicino a una botola', 2800, 'gold') }
  }
  v.evSeen = Math.max(v.evSeen, last);
  // Ticchettio negli ultimi istanti prima che cali la pressa.
  if (s.ph === 'open') { let left = OPEN_T(s.round) - (s.tick - s.phT), key = 'tk' + s.round + ':' + Math.ceil(left / 10); if (left <= 30 && left > 0 && !v.once.has(key)) { v.once.add(key); sfx(v, 'tick') } }
}
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.pz-wrap')?.querySelector(sel), ctx = v.ctx, started = now >= m.startsAt;
  const set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let live = s.players.filter(p => !p.out), spect = !playing(v) || !!me?.out;
  set('#pz-round', s.round); set('#pz-clock', s.round); set('#pz-alive', live.length + '/' + s.players.length);
  st.classList.toggle('pz-spect', spect);
  // Fase del round con la barra.
  let dur = s.tick - s.phT, ph = q('#pz-phase'), txt = 'Preparati…', k = 0, cls = '';
  if (!started) txt = 'Preparati…';
  else if (s.ph === 'roam') { txt = '👀 Tieniti pronto…'; k = dur / ROAM_T(s.round) }
  else if (s.ph === 'glow') { txt = '💡 Si illuminano! Corri!'; k = dur / GLOW_T; cls = 'glow' }
  else if (s.ph === 'open') { txt = '🕳️ APERTE! Entra! ' + Math.max(0, (OPEN_T(s.round) - dur) * DT / 1000).toFixed(1) + ' s'; k = 1 - dur / OPEN_T(s.round); cls = 'open' }
  else if (s.ph === 'slam') { txt = '💥 CALA LA PRESSA!'; k = 1; cls = 'slam' }
  else if (s.ph === 'rise') { txt = '⬆️ La pressa risale…'; k = dur / RISE_T }
  else if (s.ph === 'end') { txt = '🏆 Fine!'; k = 1 }
  set('#pz-ph', txt); if (ph) { ph.className = 'pz-phase ' + cls; q('#pz-bar')?.style.setProperty('--k', clamp(k, 0, 1) * 100 + '%') }
  if (me && !spect) {
    let el = q('#pz-me'), safe = me.in >= 0, danger = ['glow', 'open', 'slam'].includes(s.ph) && !safe;
    if (el) { el.classList.toggle('safe', safe); el.classList.toggle('idle', !safe && !danger); el.querySelector('span').textContent = safe ? '🕳️' : danger ? '⚠️' : '🏃' }
    set('#pz-state', safe ? 'AL SICURO' : danger ? 'FUORI!' : 'IN GARA');
    let pb = q('#pz-punch'); if (pb) { pb.style.setProperty('--cd', (me.cd > 0 ? me.cd / PUNCH_CD * 100 : 0) + '%'); pb.classList.toggle('wait', me.cd > 0) }
    let hint = q('#pz-hint'), t = '', kind = '';
    if (racing(v) && me.stun <= 0) {
      let free = s.lit.filter(k => s.hat[k].occ < 0);
      if (safe && s.ph === 'open') { t = '🛡️ Sei dentro! Difendi la botola con i PUGNI'; kind = 'safe' }
      else if (s.ph === 'glow') { t = '💡 Mettiti sopra una botola illuminata'; kind = 'go' }
      else if (s.ph === 'open' && free.length) { t = '🕳️ Corri dentro una botola aperta!'; kind = 'go' }
      else if (s.ph === 'open') t = (MOBILE ? '👊 Tutte occupate! PUGNO a chi è dentro' : '👊 Tutte occupate! Premi E su chi è dentro');
    }
    if (hint) { hint.style.display = t ? 'block' : 'none'; hint.className = 'pz-hint ' + kind; if (hint.textContent !== t) hint.textContent = t }
  }
  if (me?.out) { set('#pz-state', 'SCHIACCIATO'); let el = q('#pz-me'); if (el) { el.classList.add('idle'); el.classList.remove('safe'); el.querySelector('span').textContent = '🥞' } }
  if (spect && !s.players.find(p => p.id === v.watch && !p.out)) { let w = s.players.find(p => !p.out); if (w) v.watch = w.id }
  if (spect) { let w = s.players.find(p => p.id === v.watch), t = w ? name(v, w.id) + (w.in >= 0 ? ' · 🕳️ dentro' : '') : '—'; set('#pz-spec-name', (me?.out ? '🥞 Sei fuori · ' : '') + t); q('#pz-spec')?.style.setProperty('--ink', w ? ctx.color(w.id) : '#fff') }
  let rows = [...s.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (b.out || 0) - (a.out || 0) || a.i - b.i);
  let bh = rows.map(p => `<div class="pz-row ${p.id === ctx.uid ? 'me' : ''} ${p.out ? 'out' : ''}" style="--ink:${ctx.color(p.id)}">${avatar(v, p.id)}<span class="pz-rn">${esc(p.id === ctx.uid ? 'Tu' : name(v, p.id))}</span><b>${p.out ? '🥞' : p.in >= 0 ? '🕳️' : '🏃'}</b></div>`).join(''), board = q('#pz-board');
  if (board && board.dataset.h !== bh) { board.dataset.h = bh; board.innerHTML = bh }
  let intro = q('#pz-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 1200; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#pz-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#pz-banner'); if (!b) return;
  b.className = 'pz-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · LA PRESSA DELLE BOTOLE</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(name(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '🏆 Ultimo in piedi' : '🥞 Schiacciato al round ' + x.round} · 👊 ${x.ejects || 0} cacciati</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
