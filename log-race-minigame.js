// Star Party · Tronchi Rotanti — corsa a ostacoli 3D in una mappa condivisa.
// Tutti i concorrenti corrono nello stesso percorso. Ogni dispositivo riceve i comandi di tutti
// (tick + maschera di input) e simula la stessa identica gara in modo deterministico: posizioni,
// ostacoli, cadute, spintoni e CPU sono uguali per tutti.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=5';
export const LOG_RACE_MS = 180000;
export const LOGS_DT = 50;
const DT = LOGS_DT, TICKS = LOG_RACE_MS / DT, SUB = 2, SDT = DT / 1000 / SUB;
const GRAV = 26, JUMP_V = 9.6, RUN = 7.4, R = .42, H = 1.7;
const GRACE = 4000, RECAP = 6500, TOUR = 4500;
const SHOVE_RANGE = 1.8, SHOVE_HOLD = 20, SHOVE_CD = 160, SHOVE_IMMUNE = 70;
// Oggetti dei cubi: 1 scarpe, 2 braccia allungabili, 3 raggio laser, 4 scudo, 5 banana, 6 ferma tempo, 7 tripla banana.
export const LOG_ITEMS = [null,
  { key: 'shoes', icon: '👟', name: 'Scarpe da corsa', tip: 'Sprint potenziato per 3 secondi' },
  { key: 'arms', icon: '🦾', name: 'Braccia allungabili', tip: 'Afferri da lontano il bersaglio più vicino e lo lanci dietro di te' },
  { key: 'laser', icon: '🔆', name: 'Raggio laser', tip: 'Per 2 secondi spari un raggio davanti a te: chi viene colpito riparte dal checkpoint' },
  { key: 'shield', icon: '🛡️', name: 'Scudo', tip: 'Per 10 secondi nessuno può colpirti o afferrarti' },
  { key: 'banana', icon: '🍌', name: 'Banana', tip: 'Piazzi una banana dietro di te' },
  { key: 'freeze', icon: '⏸️', name: 'Ferma tempo', tip: 'Blocchi tutti gli avversari per 1,5 secondi' },
  { key: 'triple', icon: '🍌', name: 'Tripla banana', tip: 'Hai 3 banane da piazzare' }
];
// Sei file da sei cubi: piazza di partenza, isolotto nel fiume (a coppie davanti ai tronchi), fine del mulino,
// uscita dal ponte dei pistoni, metà del canyon (tra i pilastri), sprint finale.
const BOX_ROWS = [{ z: -8, xs: [-6.25, -3.75, -1.25, 1.25, 3.75, 6.25] }, { z: -95, xs: [-5.2, -3.6, -.8, .8, 3.6, 5.2] }, { z: -158, xs: [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5] }, { z: -202, xs: [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5] }, { z: -242.5, xs: [-7.4, -5.2, -1.4, 1.4, 5.2, 7.4] }, { z: -302, xs: [-6.25, -3.75, -1.25, 1.25, 3.75, 6.25] }];
const BOXES = BOX_ROWS.flatMap(row => row.xs.map(x => ({ x, z: row.z })));
const BOX_RESPAWN = 80, BOX_PICK = .55 + R, ROULETTE = 22;
const BOOST_T = 60, BOOST_MUL = 1.45, SHIELD_T = 200, LASER_T = 40, LASER_WARM = 4, LASER_LEN = 24, LASER_HW = 1.35, FREEZE_T = 30;
const ARM_RANGE = 6.5, ARM_HOLD = 14, BANANA_SLIP = 52, BANANA_R = .4 + R, BANANA_MAX = 24;
// Probabilità degli oggetti: chi è in testa trova più banane e scudi, chi è indietro più laser e ferma tempo.
const W_LEAD = [14, 10, 5, 18, 28, 3, 22], W_LAST = [20, 16, 20, 10, 8, 18, 8];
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
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
// 16 direzioni (0 = avanti, verso il traguardo = -Z), in senso orario visto dall'alto.
const S1 = .3826834323650898, C1 = .9238795325112867, S2 = .7071067811865476;
const DIRS = [[0, -1], [S1, -C1], [S2, -S2], [C1, -S1], [1, 0], [C1, S1], [S2, S2], [S1, C1], [0, 1], [-S1, C1], [-S2, S2], [-C1, S1], [-1, 0], [-C1, -S1], [-S2, -S2], [-S1, -C1]];
const SPEEDS = [0, .4, .7, 1];
// Maschera: bit 0-3 direzione, bit 4-5 intensità, bit 6 salto, bit 7 spintona, bit 8 usa oggetto.
export const logsValidMask = m => Number.isInteger(m) && m >= 0 && m <= 511;
function maskFor(vx, vz, jump, shove, use) {
  let len = Math.sqrt(vx * vx + vz * vz), lvl = len >= RUN * .85 ? 3 : len >= RUN * .55 ? 2 : len >= RUN * .18 ? 1 : 0, best = 0, bd = -9;
  if (lvl) for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * vx + DIRS[i][1] * vz; if (d > bd) { bd = d; best = i } }
  return (lvl ? best | lvl << 4 : 0) | (jump ? 64 : 0) | (shove ? 128 : 0) | (use ? 256 : 0);
}

// ---------------------------------------------------------------------------------------------
// Il percorso (tutto in metri; si corre verso -Z). Otto zone diverse.
// ---------------------------------------------------------------------------------------------
export const FIN_Z = -332;
const START_Z = 3, Y1 = 2.72, Y2 = 5.42;
const ZONES = [
  { z: 12, name: 'Piazza della partenza', icon: '🚩' },
  { z: -12, name: 'Discesa dei tronchi', icon: '🪵' },
  { z: -46, name: 'Giostra dei bracci', icon: '🌀' },
  { z: -80, name: 'Fiume dei tronchi rotanti', icon: '🌊' },
  { z: -110, name: 'Mulino dei martelli', icon: '🔨' },
  { z: -160, name: 'Ponte dei pistoni', icon: '⚙️' },
  { z: -204, name: 'Canyon dei massi', icon: '🪨' },
  { z: -260, name: 'Piattaforme sul precipizio', icon: '☁️' },
  { z: -300, name: 'Sprint finale', icon: '🏁' }
];
const ROLL = { zTop: -46, zBot: -12, v: 6.5, P: 3.1, r: .5 };
const SWEEPERS = [{ z: -55, w: 1.15, a0: 0, len: 7 }, { z: -70, w: -1.45, a0: 1.2, len: 7 }, { z: -310, w: 1.6, a0: .4, len: 7.2 }, { z: -323, w: -1.9, a0: 2.1, len: 7.2 }];
const RIVER = [[-4.4, -.9], [0, .9], [4.4, -.9]];
const HAMMERS = [{ z: -122, w: 2.1, ph: 0 }, { z: -133, w: 2.35, ph: 2.2 }, { z: -144, w: 2.0, ph: 4.1 }, { z: -155, w: 2.5, ph: 1.1 }];
const HAM = { A: 1.05, L: 6.4, piv: 8.2, hr: .95, hz: .8 };
const BOULDERS = [{ x: -6.6, P: 5.6, ph: 0 }, { x: -1.6, P: 4.9, ph: 2.3 }, { x: 2.4, P: 5.3, ph: 3.9 }, { x: 7, P: 5.0, ph: 1.4 }];
const BOUL = { zTop: -260, zBot: -205, v: 8.5, r: 1.25 };
const PILLARS = [[-4.1, -222, .85], [4.7, -236, .8], [-4.1, -249, .85]];
const PLATS = [0, 1, 2, 3, 4, 5].map(k => ({ z: -265.5 - 6 * k, w: 1.25 + .17 * k, ph: k * 1.7 }));
const PLAT_A = 1.5, PLAT_X = 3.4, PLAT_HW = 1.85, PLAT_HD = 1.8;
// Ponte dei pistoni (tra il mulino e il canyon): passerella stretta sopra una gola di lava, con due buchi da saltare
// e pistoni che escono dalle pareti a ritmo e ti spingono di lato (giù dal ponte se non stai attento).
const BRIDGE = { z0: -164.5, z1: -200, hw: 3.2, gaps: [[-176, -178.4], [-190, -192.4]] };
const PISTONS = [{ z: -168.5, side: -1, ph: 0 }, { z: -172.8, side: 1, ph: .45 }, { z: -182.2, side: 1, ph: .2 }, { z: -186.4, side: -1, ph: .7 }, { z: -196, side: 1, ph: .35 }];
const PIST = { P: 2.4, hd: .65, reach: 4.2, top: 1.25 };
const onBridge = z => z <= BRIDGE.z0 && z > BRIDGE.z1;
const bridgeGap = z => { for (let [a, b] of BRIDGE.gaps) if (z <= a && z > b) return true; return false };
// Estensione 0..1 del pistone: scatto rapido, pausa fuori, rientro lento, pausa dentro.
function pistonOut(k, ts) { let u = dmod(ts / PIST.P + k.ph, 1); return u < .08 ? u / .08 : u < .3 ? 1 : u < .55 ? 1 - (u - .3) / .25 : 0 }
// Bordo interno della testa del pistone (la testa occupa da qui fino alla parete).
const pistonFace = (k, e) => k.side * (BRIDGE.hw + .2 - PIST.reach * e);
const CPS = [{ z: 99, rz: START_Z }, { z: -46, rz: -47.5 }, { z: -77, rz: -78 }, { z: -111, rz: -112.5 }, { z: -160, rz: -161.8 }, { z: -200.2, rz: -202.6 }, { z: -259, rz: -259.6 }, { z: -299.8, rz: -300.5 }];
function halfWidth(z) { return z > -12 ? 8 : z > -46 ? 7.5 : z > -80 ? 8 : z > -110 ? 7.2 : z > BRIDGE.z0 ? 6.5 : z > BRIDGE.z1 ? BRIDGE.hw : z > -204 ? 6.5 : z > -258 ? 9 : 8 }
const solidZone = z => !(z <= -80 && z > -110) && !onBridge(z) && !(z <= -261.4 && z > -299.6);
function refY(z) { return z > -12 ? 0 : z > -46 ? (-12 - z) * .08 : z > -204 ? Y1 : z > -258 ? Y1 + (-204 - z) * .05 : Y2 }
function platX(p, side, ts) { return side * PLAT_X + PLAT_A * dsin(p.w * ts + p.ph) }
// Pavimento sotto (x,z) al tempo ts: [quota, trascinamento laterale] oppure null (acqua o vuoto).
function floorAt(x, z, ts) {
  if (z > -80 || (z <= -110 && z > BRIDGE.z0) || (z <= BRIDGE.z1 && z > -261.4) || z <= -299.6) return [refY(z), 0];
  if (onBridge(z)) return !bridgeGap(z) && x <= BRIDGE.hw && -x <= BRIDGE.hw ? [Y1, 0] : null;
  if (z > -110) {
    if (z <= -93 && z >= -97) return [Y1, 0];
    for (let [lx, cv] of RIVER) if (x - lx <= .95 && lx - x <= .95) return [Y1, cv];
    return null;
  }
  for (let p of PLATS) {
    if (z - p.z > PLAT_HD || p.z - z > PLAT_HD) continue;
    for (let side = -1; side <= 1; side += 2) { let px = platX(p, side, ts); if (x - px <= PLAT_HW && px - x <= PLAT_HW) return [Y2, PLAT_A * p.w * dcos(p.w * ts + p.ph)] }
    return null;
  }
  return null;
}
// Ostacoli: restituisce la spinta subita se il personaggio (piedi in y) tocca davvero un ostacolo.
function obstacleHit(x, y, z, ts) {
  if (z < -10 && z > -48.5) {
    let u = dmod(ts, ROLL.P);
    for (let j = 0; j < 3; j++) {
      let zl = ROLL.zTop + ROLL.v * (u + j * ROLL.P); if (zl > ROLL.zBot + .4) break;
      let dz = z - zl; if (dz < .5 + R * .8 && -dz < .5 + R * .8 && y < refY(zl) + 2 * ROLL.r - .1) return { vx: 0, vy: 5, vz: 6.5, stun: 9, kind: 'log', jump: true };
    }
  }
  for (let s of SWEEPERS) {
    let rz = z - s.z; if (rz > s.len + 1 || -rz > s.len + 1) continue;
    let rel = y - refY(s.z); if (rel > .78) continue;
    let a = s.a0 + s.w * ts, c = dcos(a), sn = dsin(a), p = x * c + rz * sn;
    if (p > s.len) p = s.len; if (p < -s.len) p = -s.len;
    let dx = x - p * c, dz = rz - p * sn;
    if (dx * dx + dz * dz < (.3 + R) * (.3 + R)) { let d = s.w * p >= 0 ? 1 : -1; return { vx: -sn * d * 7.5, vy: 4.5, vz: c * d * 7.5, stun: 10, kind: 'arm', jump: true } }
  }
  if (z < -112 && z > -158) for (let h of HAMMERS) {
    let dz = z - h.z; if (dz > HAM.hz + R || -dz > HAM.hz + R) continue;
    let ph = h.w * ts + h.ph, th = HAM.A * dsin(ph), hx = HAM.L * dsin(th), hy = Y1 + HAM.piv - HAM.L * dcos(th), dx = x - hx;
    if (dx < HAM.hr + R && -dx < HAM.hr + R && y < hy + HAM.hr && y + H > hy - HAM.hr) { let d = dcos(ph) >= 0 ? 1 : -1; return { vx: d * 10, vy: 4.5, vz: .8, stun: 11, kind: 'hammer' } }
  }
  if (z < -166 && z > -198.5 && y < Y1 + PIST.top) for (let k of PISTONS) {
    let dz = z - k.z; if (dz > PIST.hd + R || -dz > PIST.hd + R) continue;
    let e = pistonOut(k, ts); if (e < .12) continue;
    let f = pistonFace(k, e), inside = k.side < 0 ? x - R < f : x + R > f;
    if (inside) return { vx: -k.side * 10.5, vy: 3.2, vz: 0, stun: 12, kind: 'piston' };
  }
  if (z < -200 && z > -262.5) for (let b of BOULDERS) {
    let u = dmod(ts + b.ph, b.P);
    for (let j = 0; j < 2; j++) {
      let zb = BOUL.zTop + BOUL.v * (u + j * b.P); if (zb > BOUL.zBot) break;
      let dx = x - b.x, dz = z - zb, rr = BOUL.r + R;
      if (dx * dx + dz * dz < rr * rr && y < refY(zb) + 2 * BOUL.r - .15) return { vx: (dx >= 0 ? 1 : -1) * 3.5, vy: 5.5, vz: 7.5, stun: 11, kind: 'boulder' };
    }
  }
  return null;
}
// Colonne solide (perni dei bracci e pilastri del canyon): spingono fuori il personaggio.
function solids(p) {
  for (let s of SWEEPERS) push(p, 0, s.z, .55);
  for (let [x, z, r] of PILLARS) push(p, x, z, r);
}
function push(p, x, z, r) {
  let dx = p.x - x, dz = p.z - z, d2 = dx * dx + dz * dz, rr = r + R;
  if (d2 >= rr * rr || p.y > refY(z) + 3) return;
  let d = Math.sqrt(d2); if (d < 1e-6) { dx = 1; dz = 0; d = 1 }
  p.x = x + dx / d * rr; p.z = z + dz / d * rr;
}

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let m = r.mini, base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash(m.logsKey + '|' + id);
  let skill = Math.max(.35, Math.min(.97, .45 + .4 * unit(base) + .2 * (unit(seed) - .5)));
  return { seed, skill, aggr: unit(base ^ 0x51c4af), mul: .84 + .08 * skill };
}
function spawnSlot(i) { return [((i % 4) - 1.5) * 1.7, Math.floor(i / 4) * 1.7] }
function initial(r) {
  let ids = r.mini.logsIds || r.order;
  return {
    tick: 0, players: ids.map((id, i) => {
      let [sx, sz] = spawnSlot(i), a = profile(r, id);
      return {
        id, i, x: sx, y: 0, z: START_Z + sz, px: sx, py: 0, pz: START_Z + sz, vx: 0, vy: 0, vz: 0, ground: true, carry: 0, mask: 0, prev: 0,
        cp: 0, finish: 0, stun: 0, immune: 0, respawn: 0, coyote: 0, jumpLock: 0, cd: 0, grab: -1, grabT: 0, held: -1, grabImm: 0,
        best: 0, hitT: -99, hitKind: '', landT: -99, fallT: -99, grabAt: -99, throwT: -99, shovedBy: -1, cpu: false,
        skill: a.skill, aggr: a.aggr, mul: a.mul, seed: a.seed, lane: ((i % 5) - 2) * 1.5, river: i % 3, dodge: 0,
        item: 0, itemN: 0, itemAt: 0, boxT: -99, useT: -99, useKind: 0, missT: -99, boost: 0, shield: 0, laser: 0, frozen: 0,
        armGrab: false, slipT: -99, zapT: -99, zapBy: -1
      };
    }),
    boxes: BOXES.map(() => 0), bananas: [], banSeq: 0, freezeBy: -1, freezeT: -99
  };
}
function hit(s, p, h) {
  if (p.immune > 0 || p.shield > 0 || p.respawn > 0 || p.held >= 0 || p.finish) return;
  p.vx = h.vx; p.vy = h.vy; p.vz = h.vz; p.ground = false; p.stun = h.stun; p.immune = 14; p.hitT = s.tick; p.hitKind = h.kind;
  release(s, p);
}
function release(s, p) {
  if (p.grab < 0) return;
  let q = s.players[p.grab]; p.grab = -1;
  if (q && q.held === p.i) { q.held = -1; q.vy = 2; q.ground = false; q.stun = 6 }
}
function respawn(s, p) {
  let cp = CPS[p.cp], [ox, oz] = spawnSlot(p.i);
  p.x = ox * .9; p.z = cp.rz + oz * .5; p.y = refY(p.z); p.px = p.x; p.pz = p.z; p.py = p.y;
  p.vx = p.vy = p.vz = 0; p.ground = true; p.stun = 0; p.immune = 30; p.grabImm = 30; p.carry = 0; p.laser = 0; p.frozen = 0; p.boost = 0;
}
// Bersaglio valido per prese, laser e ferma tempo.
const target = q => !q.finish && q.respawn <= 0 && q.held < 0 && q.shield <= 0;
// Quanti concorrenti sono davanti a p (chi è già arrivato conta come davanti).
function aheadOf(s, p) { let k = 0; for (let q of s.players) if (q !== p && (q.finish || q.z < p.z)) k++; return k }
function rollItem(s, p, t) {
  let n = s.players.length, k = aheadOf(s, p), f = n > 1 ? k / (n - 1) : 0, w = W_LEAD.map((a, i) => a + (W_LAST[i] - a) * f), tot = 0;
  // Ultimo e penultimo non trovano banane (con due soli concorrenti vale solo per l'ultimo).
  if (k >= n - 1 || (n >= 3 && k >= n - 2)) w[4] = w[6] = 0;
  for (let x of w) tot += x;
  let u = roll(p.seed, t, 91) * tot; for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i + 1 }
  return 1;
}
// Usa l'oggetto in mano. Restituisce false se non è successo nulla (es. braccia senza bersaglio).
function useItem(s, p, t, ts) {
  let it = p.item, P = s.players;
  if (it === 1) p.boost = BOOST_T;
  else if (it === 2) {
    let best = null, bd = ARM_RANGE * ARM_RANGE;
    for (let q of P) {
      if (q === p || !target(q) || q.grab >= 0 || q.grabImm > 0) continue;
      let dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, d2 = dx * dx + dz * dz;
      if (d2 < bd && dy < 2.5 && -dy < 2.5) { bd = d2; best = q }
    }
    if (!best) { p.missT = t; return false }
    release(s, best); p.grab = best.i; p.grabT = ARM_HOLD; p.grabAt = t; p.armGrab = true; best.held = p.i; best.shovedBy = p.i; p.vx = p.vz = 0;
  }
  else if (it === 3) p.laser = LASER_T;
  else if (it === 4) p.shield = SHIELD_T;
  else if (it === 5 || it === 7) {
    let bx = p.x, bz = p.z + 1.1, f = floorAt(bx, bz, ts), solid = bz > -80 || (bz <= -110 && bz > -261.4) || bz <= -299.6 || (bz <= -93 && bz >= -97);
    if (f && f[1] === 0 && solid && f[0] <= p.y + .6) { s.bananas.push({ id: ++s.banSeq, x: bx, y: f[0], z: bz, owner: p.i, t }); if (s.bananas.length > BANANA_MAX) s.bananas.shift() }
  }
  else if (it === 6) { for (let q of P) if (q !== p && target(q)) { q.frozen = FREEZE_T; release(s, q) } s.freezeBy = p.i; s.freezeT = t }
  p.useT = t; p.useKind = it;
  if (it === 7 && --p.itemN > 0) return true;
  p.item = 0; p.itemN = 0; return true;
}
function step(r, s, maps) {
  let t = ++s.tick, ts = (t - 1) * DT / 1000, P = s.players;
  for (let p of P) {
    p.px = p.x; p.py = p.y; p.pz = p.z;
    p.cpu = cpuAt(r, p.id, t);
    p.prev = p.mask;
    if (p.cpu) p.mask = p.finish ? 0 : cpuMask(r, s, p, ts);
    else { let m = maps.get(p.id)?.get(t); if (m !== undefined) p.mask = m }
    if (p.stun > 0) p.stun--; if (p.immune > 0) p.immune--; if (p.cd > 0) p.cd--; if (p.grabImm > 0) p.grabImm--; if (p.jumpLock > 0) p.jumpLock--; if (p.coyote > 0) p.coyote--;
    if (p.boost > 0) p.boost--; if (p.shield > 0) p.shield--; if (p.laser > 0) p.laser--; if (p.frozen > 0) p.frozen--;
    if (p.respawn > 0) { if (--p.respawn === 0) respawn(s, p); continue }
    // Spintona: afferra il concorrente più vicino (solo se molto vicino).
    if ((p.mask & 128) && !(p.prev & 128) && p.cd <= 0 && p.grab < 0 && p.held < 0 && p.stun <= 0 && !p.finish) {
      let best = null, bd = SHOVE_RANGE * SHOVE_RANGE;
      for (let q of P) {
        if (q === p || q.finish || q.held >= 0 || q.grab >= 0 || q.respawn > 0 || q.grabImm > 0 || q.shield > 0) continue;
        let dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, d2 = dx * dx + dz * dz;
        if (d2 < bd && dy < 1.3 && -dy < 1.3) { bd = d2; best = q }
      }
      if (best) { p.grab = best.i; p.grabT = SHOVE_HOLD; p.grabAt = t; p.armGrab = false; p.cd = SHOVE_CD; best.held = p.i; best.shovedBy = p.i; release(s, best); p.vx = p.vz = 0 }
    }
    // Oggetto: si usa con il bit 256 (fronte di salita), finita la roulette.
    if ((p.mask & 256) && !(p.prev & 256) && p.item && t >= p.itemAt && p.stun <= 0 && p.frozen <= 0 && p.grab < 0 && p.held < 0 && !p.finish) useItem(s, p, t, ts);
  }
  for (let k = 0; k < SUB; k++) {
    let tt = ts + k * SDT;
    for (let p of P) {
      if (p.respawn > 0 || p.held >= 0 || p.frozen > 0) continue;
      let control = p.stun <= 0 && p.grab < 0 && !p.finish, lvl = p.mask >> 4 & 3, dir = DIRS[p.mask & 15];
      let tx = 0, tz = 0;
      if (control && lvl) { let sp = RUN * SPEEDS[lvl] * (p.cpu ? p.mul : 1) * (p.boost > 0 ? BOOST_MUL : 1) * (p.laser > 0 ? .85 : 1); tx = dir[0] * sp; tz = dir[1] * sp }
      if (p.finish && p.z < FIN_Z - 6) tz = 0;
      let acc = p.ground ? (control ? 58 : (p.stun > 0 ? 7 : 20)) : (control ? 15 : 1.2), lim = acc * SDT;
      let ax = tx - p.vx, az = tz - p.vz, al = Math.sqrt(ax * ax + az * az);
      if (al > lim) { ax = ax / al * lim; az = az / al * lim } p.vx += ax; p.vz += az;
      if (control && (p.mask & 64) && (p.ground || p.coyote > 0) && p.jumpLock <= 0) { p.vy = JUMP_V; p.ground = false; p.coyote = 0; p.jumpLock = 6 }
      let carry = p.ground ? p.carry : 0, nx = p.x + (p.vx + carry) * SDT, nz = p.z + p.vz * SDT;
      if (nz > 11.5) nz = 11.5; if (nz < -343) nz = -343;
      let hw = halfWidth(nz), lim2 = solidZone(nz) ? hw - R : hw + 1.4;
      if (nx > lim2) { nx = lim2; if (p.vx > 0) p.vx = 0 } if (nx < -lim2) { nx = -lim2; if (p.vx < 0) p.vx = 0 }
      let f = floorAt(nx, nz, tt + SDT);
      // Gradini troppo alti (bordi delle piattaforme) bloccano il passo invece di teletrasportare.
      if (f && f[0] > p.y + .45 && p.y > f[0] - 1.6) { nx = p.x; nz = p.z; f = floorAt(nx, nz, tt + SDT); p.vx *= .3; p.vz *= .3 }
      p.x = nx; p.z = nz;
      if (p.ground) {
        if (f && f[0] <= p.y + .45 && f[0] >= p.y - .55) { p.y = f[0]; p.carry = f[1]; p.vy = 0 }
        else { p.ground = false; p.coyote = 2; p.carry = 0 }
      }
      if (!p.ground) {
        p.vy -= GRAV * SDT; let ny = p.y + p.vy * SDT;
        if (f && p.vy <= 0 && ny <= f[0] && p.y >= f[0] - .45) { p.y = f[0]; p.vy = 0; p.ground = true; p.carry = f[1]; p.landT = s.tick }
        else p.y = ny;
      }
      solids(p);
      if (p.immune <= 0 && !p.finish) { let h = obstacleHit(p.x, p.y, p.z, tt + SDT); if (h) hit(s, p, h) }
    }
    // I concorrenti non si compenetrano: si spingono dolcemente.
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      let p = P[a], q = P[b];
      if (p.respawn > 0 || q.respawn > 0 || p.held >= 0 || q.held >= 0 || p.grab === q.i || q.grab === p.i) continue;
      let dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, d2 = dx * dx + dz * dz, mn = 2 * R * 1.02;
      if (d2 >= mn * mn || dy > 1.4 || -dy > 1.4) continue;
      let d = Math.sqrt(d2); if (d < 1e-5) { dx = (b - a) * .01; dz = .01; d = Math.sqrt(dx * dx + dz * dz) }
      let o = (mn - d) / 2 / d; p.x -= dx * o; p.z -= dz * o; q.x += dx * o; q.z += dz * o;
    }
  }
  for (let p of P) {
    // Presa: l'avversario viene sollevato per un secondo e poi lanciato all'indietro.
    if (p.grab >= 0) {
      let q = P[p.grab];
      if (!q || q.held !== p.i || p.respawn > 0) { p.grab = -1 }
      else if (--p.grabT <= 0) {
        let arm = p.armGrab;
        q.held = -1; q.ground = false; q.vx = -q.x * .12; q.vy = arm ? 7.2 : 6.4; q.vz = arm ? 7.4 : 4.6; q.stun = arm ? 20 : 16; q.grabImm = SHOVE_IMMUNE; q.immune = 4; q.throwT = t;
        q.x = p.x; q.z = p.z + .7; q.y = p.y + 1.25; p.grab = -1; p.armGrab = false;
      } else if (p.armGrab) {
        // Braccia allungabili: il bersaglio viene tirato verso di te, poi sollevato.
        let fx = q.x - p.x, fz = q.z - p.z, fl = Math.sqrt(fx * fx + fz * fz) || 1, d = Math.max(.85, fl * .55), k = Math.min(1, (ARM_HOLD - p.grabT) / 6);
        q.x = p.x + fx / fl * d; q.z = p.z + fz / fl * d; q.y = q.y + (p.y + k * 1.25 - q.y) * .5; q.vx = q.vy = q.vz = 0;
      } else {
        let k = Math.min(1, (SHOVE_HOLD - p.grabT) / 7), fx = q.x - p.x, fz = q.z - p.z, fl = Math.sqrt(fx * fx + fz * fz) || 1;
        q.x = p.x + fx / fl * .85; q.z = p.z + fz / fl * .85; q.y = p.y + k * 1.25; q.vx = q.vy = q.vz = 0;
      }
    }
    if (p.respawn > 0) continue;
    while (p.cp + 1 < CPS.length && p.z < CPS[p.cp + 1].z) p.cp++;
    if (p.y < refY(p.z) - 2.6 && p.held < 0) { release(s, p); p.respawn = 18; p.fallT = t; p.vx = p.vy = p.vz = 0; continue }
    if (!p.finish && p.z <= FIN_Z) { let f = p.pz > p.z ? (p.pz - FIN_Z) / (p.pz - p.z) : 1; p.finish = Math.max(1, Math.round((t - 1 + Math.min(1, Math.max(0, f))) * DT)); release(s, p); p.laser = 0 }
    let pr = (START_Z - p.z) / (START_Z - FIN_Z); if (pr > p.best) p.best = pr;
  }
  items(s, t, ts + DT / 1000);
}
// Cubi oggetto, banane e raggi laser.
function items(s, t, ts) {
  let P = s.players;
  for (let p of P) {
    if (p.respawn > 0 || p.held >= 0 || p.finish) continue;
    for (let i = 0; i < BOXES.length; i++) {
      let b = BOXES[i]; if (t < s.boxes[i] || p.z - b.z > BOX_PICK || b.z - p.z > BOX_PICK) continue;
      let dx = p.x - b.x, dz = p.z - b.z, by = refY(b.z), dy = p.y - by;
      if (dx * dx + dz * dz < BOX_PICK * BOX_PICK && dy < 2.2 && dy > -1.2) {
        s.boxes[i] = t + BOX_RESPAWN; p.boxT = t;
        if (!p.item) { p.item = rollItem(s, p, t); p.itemN = p.item === 7 ? 3 : 1; p.itemAt = t + ROULETTE }
      }
    }
  }
  // Banane: chi ci passa sopra scivola, gira su se stesso e cade a terra.
  for (let k = s.bananas.length - 1; k >= 0; k--) {
    let b = s.bananas[k], gone = false;
    let f = floorAt(b.x, b.z, ts); if (!f) { s.bananas.splice(k, 1); continue }
    for (let p of P) {
      if (p.respawn > 0 || p.held >= 0 || p.finish || (p.i === b.owner && t - b.t < 20)) continue;
      let dx = p.x - b.x, dz = p.z - b.z, dy = p.y - b.y;
      if (dx * dx + dz * dz < BANANA_R * BANANA_R && dy < .5 && dy > -.6) {
        gone = true;
        if (p.shield > 0) break;
        release(s, p); p.stun = BANANA_SLIP; p.immune = Math.max(p.immune, 24); p.slipT = t; p.laser = 0;
        p.vx = p.vx * .6; p.vz = p.vz * .6; p.vy = 2.2; p.ground = false;
        break;
      }
    }
    if (gone) s.bananas.splice(k, 1);
  }
  // Laser: un raggio davanti a te (verso il traguardo) per tutta la durata.
  for (let p of P) {
    if (p.laser <= 0 || LASER_T - p.laser < LASER_WARM || p.respawn > 0 || p.held >= 0) continue;
    for (let q of P) {
      if (q === p || !target(q)) continue;
      let ahead = p.z - q.z, dx = q.x - p.x, dy = q.y - p.y;
      if (ahead > -.3 && ahead < LASER_LEN && dx < LASER_HW + R && -dx < LASER_HW + R && dy < 3 && dy > -3) {
        release(s, q); q.respawn = 18; q.fallT = t; q.zapT = t; q.zapBy = p.i; q.vx = q.vy = q.vz = 0; q.frozen = 0;
      }
    }
  }
}

// CPU: guarda avanti con la stessa fisica del gioco, salta tronchi e bracci, aspetta i martelli,
// schiva i massi e mira alle piattaforme. Ogni tanto si distrae (in base all'abilità).
function cpuMask(r, s, p, ts) {
  if (p.stun > 0 || p.held >= 0 || p.grab >= 0 || p.frozen > 0) return 0;
  let x = p.x, z = p.z, dvx = (p.lane - x) * 1.3, dvz = -RUN, jump = false, shove = false;
  let block = Math.floor(s.tick / 14), distracted = roll(p.seed, block, 3) < (1 - p.skill) * .5;
  // Senza oggetto punta al cubo libero più vicino della prossima fila.
  if (!p.item && solidZone(z)) for (let row of BOX_ROWS) {
    let dz = z - row.z; if (dz < .6 || dz > 12 || !solidZone(row.z)) continue;
    let bx = null, bd = 99;
    for (let i = 0; i < BOXES.length; i++) { let b = BOXES[i]; if (b.z !== row.z || s.boxes[i] > s.tick + 6) continue; let d = Math.abs(b.x - x); if (d < bd) { bd = d; bx = b.x } }
    if (bx !== null && bd < 3.2) dvx = (bx - x) * 2.2;
    break;
  }
  if (z <= -76 && z > -111) { // fiume: resta sul proprio tronco e compensa la rotazione
    let [lx, cv] = RIVER[p.river], off = Math.abs(lx - x); dvx = (lx - x) * 4.5 - cv; dvz = -RUN * .78;
    if (z <= -91.5 && z > -98.5) dvz = -RUN;
    // Sul bordo prima del tronco si aspetta di essere allineati.
    if (off > .5 && ((z <= -79.4 && z > -80.6) || (z <= -96.4 && z > -97.6))) dvz = 0;
  } else if (z <= -160.5 && z > -201) { // ponte dei pistoni: resta al centro, salta i buchi, aspetta i pistoni
    let lane = Math.max(-1.1, Math.min(1.1, p.lane * .45));
    // Vicino a un pistone si sposta sul lato opposto a quello da cui esce.
    for (let k of PISTONS) { let d = z - k.z; if (d > -1.2 && d < 9) { lane = -k.side * 2.2; break } }
    dvx = (lane - x) * 4.5; dvz = -RUN;
    if (p.ground) for (let d of [.9, 1.6]) { let f = floorAt(x, z - d, ts); if (!f && onBridge(z - d) && bridgeGap(z - d) && z > BRIDGE.z1 - 1) { if (d < 1.2 || p.vz < -5.5) jump = true; dvx *= .3; break } }
  } else if (z <= -256 && z > -300.5) { // precipizio
    let edge, next = null, cur = null;
    if (z > -261.4) { edge = -261.4; next = PLATS[0] }
    else {
      let k = PLATS.findIndex(q => z <= q.z + PLAT_HD + .3 && z >= q.z - PLAT_HD - .3); if (k < 0) k = 0;
      edge = PLATS[k].z - PLAT_HD; next = PLATS[k + 1] || null;
      for (let side = -1; side <= 1; side += 2) { let px = platX(PLATS[k], side, ts); if (Math.abs(x - px) <= PLAT_HW + .2) cur = px }
    }
    let dist = z - edge, tl = Math.max(.1, dist / RUN) + .74, carry = p.ground ? p.carry : 0;
    if (next) {
      let a = platX(next, -1, ts + tl), b = platX(next, 1, ts + tl), tx = Math.abs(a - x) < Math.abs(b - x) ? a : b;
      if (cur !== null) tx = Math.max(cur - 1.1, Math.min(cur + 1.1, tx));
      dvx = (tx - x) * 2.4 - carry;
      let lz = edge - 3.0, aligned = !!floorAt(x - .6, lz, ts + tl) && !!floorAt(x + .6, lz, ts + tl);
      if (dist < 2.7 && p.ground) {
        if (aligned) { if (dist < 1.2 && p.vz < -5) jump = true }
        else dvz = dist < 2.0 ? RUN * .45 : 0;
      }
    } else { dvx = (cur !== null ? Math.max(cur - 1.1, Math.min(cur + 1.1, 0)) - x : -x) * 1.6 - carry; if (dist < 1.2 && p.ground && p.vz < -5) jump = true }
  } else if (z <= -202 && z > -263) { // canyon: scegli una corsia libera
    let opts = [0, -2.6, 2.6, -5, 5], found = false;
    for (let o of opts) {
      let cx = Math.max(-7.8, Math.min(7.8, x + o + (o === 0 ? (p.lane - x) * .2 : 0))), safe = true;
      for (let k = 1; k <= 6 && safe; k++) { let tt = k * .16, mv = Math.min(Math.abs(cx - x), 6 * tt), fx = x + (cx >= x ? mv : -mv), fz = z - (o === 0 ? RUN : 4.2) * tt; if (obstacleHit(fx, refY(fz) + .05, fz, ts + tt)) safe = false }
      if (safe) { dvx = (cx - x) * 3; dvz = o === 0 ? -RUN : -4.2; found = true; break }
    }
    if (!found) { dvx = 0; dvz = RUN * .6 }
  }
  // Martelli: si aspetta che la testa sia passata.
  if (z <= -110 && z > -160) {
    let danger = false;
    for (let k = 1; k <= 5; k++) { let tt = k * .14, fz = z + dvz * tt * .9, fx = x + dvx * tt * .5, h = obstacleHit(fx, Y1 + .05, fz, ts + tt); if (h && h.kind === 'hammer') { danger = true; break } }
    if (danger) { let now = obstacleHit(x, Y1 + .05, z - .8, ts + .1); dvz = now ? RUN * .5 : 0; dvx = (p.lane * .3 - x) * 1.2 }
  }
  // Pistoni: se la testa sta per uscire sulla sua traiettoria si ferma (o arretra) prima della fila.
  if (z <= -160.5 && z > -199 && p.ground) {
    let danger = false;
    for (let k = 1; k <= 6; k++) { let tt = k * .12, fz = z + dvz * tt, fx = x + dvx * tt * .5, h = obstacleHit(fx, Y1 + .05, fz, ts + tt); if (h && h.kind === 'piston') { danger = true; break } }
    if (danger && !jump) { let now = obstacleHit(x, Y1 + .05, z - .6, ts + .12); dvz = now ? RUN * .45 : 0 }
  }
  // Salti su tronchi e bracci (tempo d'impatto previsto tra 0,13 e 0,33 s).
  if (p.ground && !distracted) for (let k = 0; k < 4; k++) {
    let tt = .13 + k * .065, fx = x + dvx * tt * .7, fz = z + dvz * tt, h = obstacleHit(fx, p.y + .02, fz, ts + tt);
    if (h && h.jump) { jump = true; break }
  }
  // Spintona chi è a portata, a seconda del carattere.
  if (p.cd <= 0 && roll(p.seed, Math.floor(s.tick / 10), 77) < p.aggr * .3) {
    for (let q of s.players) { if (q === p || q.finish || q.held >= 0 || q.respawn > 0 || q.grabImm > 0) continue; let dx = q.x - x, dz = q.z - z; if (dx * dx + dz * dz < 1.5 * 1.5) { shove = true; break } }
  }
  // Banane: chi è attento le schiva.
  if (!distracted && !(z <= -76 && z > -111) && !(z <= -160.5 && z > -201) && !(z <= -256 && z > -300.5)) for (let b of s.bananas) {
    let dz = z - b.z, dx = x - b.x; if (dz > 0 && dz < 4.5 && dx < 1.1 && -dx < 1.1) { dvx = (dx >= 0 ? 1 : -1) * RUN * .8; break }
  }
  return maskFor(dvx, dvz, jump, shove && !(p.prev & 128), cpuUse(s, p, ts) && !(p.prev & 256));
}
// Quando una CPU usa il suo oggetto.
function cpuUse(s, p, ts) {
  let t = s.tick; if (!p.item || t < p.itemAt) return false;
  let wait = p.itemAt + 6 + Math.floor(roll(p.seed, p.itemAt, 5) * 50), held = t - p.itemAt, z = p.z, x = p.x;
  let hard = (z <= -110 && z > -204) || (z <= -202 && z > -263) || (z <= -46 && z > -80) || z <= -302;
  let it = p.item, P = s.players;
  if (it === 1) return t >= wait && solidZone(z) && !(z <= -110 && z > -204) && !(z <= -256 && z > -300.5);
  if (it === 2) { for (let q of P) { if (q === p || !target(q) || q.grabImm > 0) continue; let dx = q.x - x, dz = q.z - z; if (dx * dx + dz * dz < (ARM_RANGE - .6) * (ARM_RANGE - .6) && (dz < 1 || held > 300)) return true } return false }
  if (it === 3) { for (let q of P) { if (q === p || !target(q)) continue; let a = z - q.z, dx = q.x - x; if (a > .5 && a < LASER_LEN - 3 && dx < LASER_HW && -dx < LASER_HW) return true } return held > 600 }
  if (it === 4) return t >= wait && (hard || held > 200);
  if (it === 5 || it === 7) {
    if (!solidZone(z + 1.1) && !(z + 1.1 <= -93 && z + 1.1 >= -97)) return false;
    for (let q of P) { if (q === p || q.finish) continue; let a = q.z - z, dx = q.x - x; if (a > 1.5 && a < 9 && dx < 2.5 && -dx < 2.5) return t >= p.useT + 12 }
    return t >= wait + 60 && t >= p.useT + 30;
  }
  if (it === 6) { if (t < wait) return false; for (let q of P) if (q !== p && !q.finish && q.z < z) return true; return held > 400 }
  return false;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function logsSim(r, now, extraId = '', extra = []) {
  let m = r.mini, tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.logsInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].map(([tick, mask]) => ({ tick, mask })) }
  let key = m.logsKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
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
    step(r, c.sim, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza
// ---------------------------------------------------------------------------------------------
export function logRaceStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'logRacePlay'; m.parallelInputs = r.code !== 'LOCALE';
  m.logsKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.logsIds = r.order.slice();
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 3500 : 6000); m.deadline = m.startsAt + LOG_RACE_MS;
  m.logsInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function logsInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'logs' && m.stage === 'logRacePlay' && !r.players[actor]?.cpu && a.key === m.logsKey && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.max(1, Math.floor((now - m.startsAt) / DT) + 8)), map = new Map((m.logsInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && logsValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.logsInputs[actor] = [...map].map(([tick, mask]) => ({ tick, mask })).sort((x, y) => x.tick - y.tick);
}
export function logRaceRows(r, now) {
  let s = logsSim(r, Math.min(now, r.mini.deadline));
  return s.players.map(p => ({ id: p.id, arrived: !!p.finish, time: p.finish || null, progress: Math.min(.999, Math.max(0, p.finish ? 1 : (START_Z - p.z) / (START_Z - FIN_Z))), best: p.best }))
    .sort((a, b) => Number(b.arrived) - Number(a.arrived) || (a.arrived && b.arrived ? a.time - b.time : b.progress - a.progress))
    .map((v, i) => ({ ...v, score: v.arrived ? LOG_RACE_MS - v.time + 1000 : Math.round(v.progress * 999), place: i + 1 }));
}
// La gara finisce quando arriva anche il penultimo (o allo scadere dei 3 minuti).
export function logRaceComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.stage !== 'logRacePlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = logsSim(r, Math.min(now, m.deadline)), times = s.players.filter(p => p.finish).map(p => p.finish).sort((a, b) => a - b), n = s.players.length;
  if (times.length >= n) return now >= m.startsAt + times.at(-1) + 1200;
  return times.length >= Math.max(1, n - 1) && now >= m.startsAt + times[n - 2] + 1800;
}
export function logRaceEnd(r, now) {
  let m = r.mini;
  check(logRaceComplete(r, now), 'Gara ancora in corso.');
  m.revealRows = logRaceRows(r, now); m.stage = 'logRaceRecap'; m.revealAt = now; r.nextAt = now + RECAP;
}
export function logRaceRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'logRaceRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}

// ---------------------------------------------------------------------------------------------
// Vista 3D
// ---------------------------------------------------------------------------------------------
let view = null;
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
function fmt(ms) { let n = Math.max(0, Math.floor(ms)), m = Math.floor(n / 60000), s = Math.floor(n / 1000) % 60, c = Math.floor(n % 1000 / 10); return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0') }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const zoneAt = z => { let k = 0; for (let i = 0; i < ZONES.length; i++)if (z <= ZONES[i].z) k = i; return k };

const css = `
.lr2-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.lr2-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:2px 0 12px}
.lr2-head h1{font-size:clamp(2rem,4.2vw,3.6rem);margin:2px 0;line-height:1;background:linear-gradient(180deg,#fff3c4,#ffb84a 60%,#ff7b39);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(80,30,0,.45))}
.lr2-head h1 em{font-style:normal;background:linear-gradient(180deg,#d6ffb0,#55d67a);-webkit-background-clip:text;background-clip:text}
.lr2-head p{margin:4px 0 0;color:#cfe3d4;font-size:.9rem}
.lr2-clock{padding:9px 16px;border-radius:16px;text-align:center;min-width:120px;background:linear-gradient(180deg,rgba(40,70,50,.9),rgba(16,32,26,.92));border:1px solid rgba(214,255,190,.45);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.lr2-clock b{display:block;font-size:1.55rem;color:#fff1b8;font-variant-numeric:tabular-nums}
.lr2-clock small{font-size:.62rem;letter-spacing:.12em;opacity:.85}
.lr2-layout{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:12px}
.lr2-world{position:relative;height:clamp(440px,68vh,760px);overflow:hidden;border-radius:24px;border:2px solid rgba(214,255,190,.55);background:linear-gradient(#8fd3ff,#cfeec0 60%,#4d8a4f);box-shadow:0 14px 40px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.15);isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none}
.lr2-world canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.lr2-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.lr2-label{position:absolute;left:0;top:0;transform:translate(-50%,-100%);padding:2px 9px 3px;border-radius:999px;font-size:.7rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(14,20,34,.72);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000;will-change:transform}
.lr2-label.me{background:var(--ink,#fff);color:#10131f;text-shadow:none}
.lr2-label i{font-style:normal;margin-left:4px}
.lr2-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;transform:translate(-50%,-100%);will-change:transform}
.lr2-tag .lr2-label{position:static;transform:none}
.lr2-pic{position:relative;width:42px;height:42px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.3rem}
.lr2-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.lr2-tag.me .lr2-pic{width:50px;height:50px;border-width:3px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
@media(max-width:560px),(max-height:520px){.lr2-pic{width:34px;height:34px;border-width:2px;font-size:1rem}.lr2-tag.me .lr2-pic{width:40px;height:40px}}
.lr2-top{position:absolute;z-index:4;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:flex-start;pointer-events:none;flex-wrap:wrap}
.lr2-chip{display:grid;place-items:center;min-width:64px;padding:6px 11px;border-radius:14px;background:rgba(12,22,30,.66);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.25);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.lr2-chip b{font-size:1.25rem;line-height:1;color:#fff3c0;font-variant-numeric:tabular-nums}
.lr2-chip small{font-size:.55rem;letter-spacing:.14em;opacity:.8;margin-top:2px}
.lr2-zone{flex:1;min-width:150px;display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:14px;background:rgba(12,22,30,.66);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.25)}
.lr2-zone span{font-size:1.3rem}.lr2-zone b{font-size:.85rem}.lr2-zone small{display:block;font-size:.6rem;opacity:.75;letter-spacing:.1em}
.lr2-track{position:absolute;z-index:4;left:50%;transform:translateX(-50%);top:64px;width:min(560px,70%);height:14px;border-radius:9px;background:rgba(10,18,26,.6);border:1px solid rgba(255,255,255,.25);pointer-events:none}
.lr2-track:before{content:'';position:absolute;inset:3px;border-radius:6px;background:linear-gradient(90deg,#8ee07b 0 15%,#d7b06b 15% 25%,#7fd0ff 25% 34%,#c79a63 34% 49%,#ff6a2a 49% 62%,#e08c5a 62% 78%,#a8b6ff 78% 90%,#ffd76a 90%)}
.lr2-track i{position:absolute;top:50%;width:12px;height:12px;border-radius:50%;background:var(--ink,#fff);border:2px solid #10131f;transform:translate(-50%,-50%);transition:left .15s linear}
.lr2-track i.me{width:16px;height:16px;border-color:#fff;z-index:2;box-shadow:0 0 10px #fff}
.lr2-track em{position:absolute;right:-6px;top:50%;transform:translate(100%,-50%);font-style:normal;font-size:.9rem}
.lr2-banner{position:absolute;z-index:6;top:30%;left:50%;transform:translate(-50%,-50%);padding:10px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(255,250,230,.95),rgba(255,226,150,.95));color:#4a2a06;font-size:clamp(1.05rem,3.2vw,2rem);font-weight:1000;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:none;display:none;white-space:nowrap;animation:lr2-pop .35s cubic-bezier(.2,1.5,.4,1)}
.lr2-banner.bad{background:linear-gradient(180deg,#ffe0d6,#ff9b7a);color:#5a1406}
.lr2-banner.good{background:linear-gradient(180deg,#e9ffe0,#8ff0a4);color:#0c3d1a}
@keyframes lr2-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.lr2-count{position:absolute;inset:0;z-index:5;display:none;place-items:center;pointer-events:none}
.lr2-count span{font-size:clamp(4rem,14vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #4a2a06;text-shadow:0 8px 0 #4a2a06,0 0 40px rgba(255,200,80,.8);animation:lr2-beat 1s infinite}
@keyframes lr2-beat{0%{transform:scale(1.35);opacity:.2}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
.lr2-tour{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:5;padding:8px 16px;border-radius:14px;background:rgba(12,22,30,.7);font-weight:900;font-size:.85rem;pointer-events:none;display:none;white-space:nowrap}
.lr2-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:132px;height:132px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.18) 0 30%,rgba(20,40,40,.55) 70%);border:2px solid rgba(255,255,255,.45);box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none}
.lr2-stick{position:absolute;left:50%;top:50%;width:54px;height:54px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#bfe9c9 45%,#4f9b6b);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:none}
.lr2-btns{position:absolute;z-index:7;right:16px;bottom:16px;display:flex;flex-direction:column;align-items:center;gap:10px}
.lr2-btns button{position:relative;border-radius:50%!important;padding:0;display:grid;place-items:center;font-weight:1000;line-height:1.05;touch-action:none;color:#fff;cursor:pointer;text-shadow:0 2px 2px rgba(0,0,0,.45)}
.lr2-btns button small{display:block;font-size:.55rem;opacity:.85;letter-spacing:.08em}
button.lr2-jump{width:92px;height:92px;font-size:1rem;background:radial-gradient(circle at 35% 30%,#9dffb0,#22b45a 60%,#0e7a39);border:3px solid #e4ffe9;box-shadow:0 6px 0 #0b5a2a,0 10px 22px rgba(0,0,0,.45)}
button.lr2-shove{width:74px;height:74px;font-size:.72rem;background:radial-gradient(circle at 35% 30%,#ffc9a8,#ff6d3a 60%,#c23d12);border:3px solid #ffe6d8;box-shadow:0 5px 0 #8f2a0a,0 10px 22px rgba(0,0,0,.45)}
.lr2-btns button:active,.lr2-btns button.held{transform:translateY(3px) scale(.96);filter:brightness(1.12)}
button.lr2-shove:disabled{filter:grayscale(.85) brightness(.75);cursor:default}
.lr2-shove .lr2-cd{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(rgba(10,14,22,.72) var(--cd,0%),transparent 0);pointer-events:none}
.lr2-shove b{position:relative;z-index:1}
.lr2-help{position:absolute;z-index:4;left:50%;bottom:12px;transform:translateX(-50%);margin:0;padding:5px 12px;border-radius:10px;background:rgba(12,22,30,.62);font-size:.72rem;white-space:nowrap;pointer-events:none}
.lr2-hint{position:absolute;z-index:6;left:50%;bottom:52px;transform:translateX(-50%);padding:6px 14px;border-radius:12px;background:rgba(255,109,58,.9);font-weight:900;font-size:.8rem;pointer-events:none;display:none;white-space:nowrap}
.lr2-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:rgba(10,14,22,.85)}
.lr2-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,rgba(26,48,40,.95),rgba(12,22,26,.95));border:1px solid rgba(214,255,190,.3)}
.lr2-side h2{margin:0 0 4px;color:#fff1b8;font-size:1.2rem}.lr2-side>p{font-size:.74rem;opacity:.8;margin:0 0 10px}
.lr2-rank{padding:7px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.lr2-rank-top{display:flex;align-items:center;gap:7px;font-size:.8rem}
.lr2-rank-top b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lr2-rank-top small{opacity:.85;font-variant-numeric:tabular-nums;white-space:nowrap}
.lr2-dot{width:11px;height:11px;border-radius:50%;background:var(--ink,#fff);box-shadow:0 0 0 2px rgba(255,255,255,.3);flex:none}
.lr2-bar{height:6px;margin-top:5px;border-radius:6px;background:rgba(0,0,0,.35);overflow:hidden}.lr2-bar i{display:block;height:100%;background:linear-gradient(90deg,#7be07f,#ffd46b);border-radius:6px}
.lr2-rank.me b{color:#ffe7a1}
.lr2-keys{margin-top:12px;font-size:.72rem;opacity:.85;display:grid;gap:4px}.lr2-keys kbd{display:inline-block;min-width:20px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);font:inherit;font-weight:800;text-align:center}
@media(max-width:900px){.lr2-layout{grid-template-columns:1fr}.lr2-world{height:62vh;min-height:360px}.lr2-side{order:2}#lr2-ranks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}}
@media(max-width:560px),(max-height:520px){.lr2-head{flex-direction:row;align-items:center}.lr2-head p{display:none}.lr2-head h1{font-size:1.6rem}.lr2-clock{padding:5px 10px;min-width:96px}.lr2-clock b{font-size:1.1rem}.lr2-pad{width:112px;height:112px;left:10px;bottom:10px}.lr2-stick{width:46px;height:46px}button.lr2-jump{width:80px;height:80px}button.lr2-shove{width:64px;height:64px}.lr2-btns{right:10px;bottom:10px}.lr2-chip{min-width:52px;padding:4px 8px}.lr2-chip b{font-size:1rem}.lr2-zone{min-width:0;padding:5px 9px}.lr2-zone b{font-size:.72rem}.lr2-track{top:auto;bottom:8px;width:44%}.lr2-help{display:none}}
@media(max-height:520px) and (orientation:landscape){.lr2-head p{display:none}.lr2-layout{grid-template-columns:minmax(0,1fr) 200px}.lr2-world{height:calc(100vh - 64px);height:calc(100dvh - 64px);min-height:260px}.lr2-side{order:0;padding:10px;max-height:calc(100dvh - 64px);overflow:auto}#lr2-ranks{display:block}.lr2-help{display:none}}
button.lr2-shove b{font-size:.62rem;letter-spacing:0}
button.lr2-item{position:absolute;z-index:7;right:118px;bottom:22px;width:78px;height:78px;border-radius:22px!important;padding:0;display:grid;place-items:center;touch-action:none;cursor:pointer;color:#fff;background:radial-gradient(circle at 35% 25%,#fff6c8,#ffcf3a 45%,#e08a00);border:3px solid #fff3c0;box-shadow:0 5px 0 #9a5a00,0 10px 22px rgba(0,0,0,.45);font-weight:1000}
button.lr2-item span{font-size:2.3rem;line-height:1;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}
button.lr2-item small{position:absolute;bottom:-18px;left:50%;transform:translateX(-50%);font-size:.6rem;letter-spacing:.08em;white-space:nowrap;text-shadow:0 1px 2px #000}
button.lr2-item em{position:absolute;top:-8px;right:-8px;min-width:24px;height:24px;border-radius:12px;background:#ff3b6b;border:2px solid #fff;font-style:normal;font-size:.8rem;display:none;place-items:center}
button.lr2-item.empty{background:rgba(20,30,40,.55);border-color:rgba(255,255,255,.4);box-shadow:0 4px 12px rgba(0,0,0,.35)}
button.lr2-item.empty span{opacity:.35;font-size:1.6rem}
button.lr2-item.spin span{animation:lr2-spin .12s linear infinite}
button.lr2-item.ready{animation:lr2-glow 1s ease-in-out infinite}
button.lr2-item:active{transform:translateY(3px) scale(.96)}
@keyframes lr2-spin{0%{transform:translateY(-4px)}50%{transform:translateY(4px)}100%{transform:translateY(-4px)}}
@keyframes lr2-glow{0%,100%{box-shadow:0 5px 0 #9a5a00,0 0 0 0 rgba(255,220,80,.7),0 10px 22px rgba(0,0,0,.45)}50%{box-shadow:0 5px 0 #9a5a00,0 0 0 10px rgba(255,220,80,0),0 10px 22px rgba(0,0,0,.45)}}
.lr2-freeze{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;transition:opacity .15s;background:radial-gradient(ellipse at center,rgba(160,220,255,0) 45%,rgba(150,210,255,.55));box-shadow:inset 0 0 60px rgba(200,240,255,.8)}
.lr2-freeze.on{opacity:1}
.lr2-ri{font-style:normal;margin-left:4px}
@media(max-width:560px),(max-height:520px){button.lr2-item{width:64px;height:64px;right:100px;bottom:16px;border-radius:18px!important}button.lr2-item span{font-size:1.9rem}.lr2-track{top:58px;bottom:auto;width:58%}}
@media(pointer:coarse){button.lr2-item small{display:none}}
.lr2-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none;flex-direction:column;align-items:center;gap:8px;max-width:calc(100% - 20px)}
.lr2-world.spectating .lr2-spec{display:flex}
.lr2-world.spectating .lr2-pad,.lr2-world.spectating .lr2-btns,.lr2-world.spectating .lr2-item,.lr2-world.spectating .lr2-help,.lr2-world.spectating .lr2-hint{display:none!important}
.lr2-spec-bar{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(40,30,80,.92),rgba(16,12,40,.94));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap;max-width:100%}
.lr2-spec-bar .eye{font-size:1.2rem}
.lr2-spec-bar small{display:block;font-size:.58rem;letter-spacing:.16em;color:#c9b8ff;text-align:left}
.lr2-spec-bar b{display:block;font-size:.95rem;overflow:hidden;text-overflow:ellipsis;color:var(--ink,#fff)}
.lr2-spec-bar .arr{opacity:.8;font-size:.8rem}
.lr2-spec-list{display:none;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;width:min(520px,calc(100vw - 40px));max-height:min(46vh,300px);overflow:auto;padding:10px;border-radius:18px;background:rgba(14,12,34,.94);border:1px solid rgba(255,255,255,.3);box-shadow:0 10px 30px rgba(0,0,0,.5)}
.lr2-spec.open .lr2-spec-list{display:grid}
.lr2-spec-list button{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;border:2px solid transparent;background:rgba(255,255,255,.08);color:#fff;font:inherit;font-weight:800;font-size:.8rem;cursor:pointer;text-align:left}
.lr2-spec-list button.on{border-color:var(--ink,#fff);background:rgba(255,255,255,.16)}
.lr2-spec-list button i{width:12px;height:12px;border-radius:50%;background:var(--ink,#fff);flex:none}
.lr2-spec-list button span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lr2-spec-list button em{font-style:normal;opacity:.75;font-size:.72rem}
@media(pointer:coarse){.lr2-help{display:none}.lr2-btns button small{display:none}}
@media(pointer:fine){.lr2-pad{opacity:.55}}
`;

export function logRaceDispose() {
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

export function logRaceView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.logsKey || !view.world.isConnected) {
    logRaceDispose();
    if (!document.getElementById('lr2-style')) { let st = document.createElement('style'); st.id = 'lr2-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="lr2-wrap"><header class="lr2-head"><div><small class="eyebrow">STAR PARTY · CORSA A OSTACOLI 3D</small><h1>Tronchi <em>Rotanti</em></h1><p>Tutti nello stesso percorso: salta, schiva, spintona e taglia il traguardo per primo!</p></div><div class="lr2-clock"><small>TEMPO DI GARA</small><b id="lr2-clock">00:00.00</b><small id="lr2-note">PREPARATI</small></div></header>
<div class="lr2-layout"><div class="lr2-world" id="lr2-world">
<div class="lr2-labels" id="lr2-labels"></div>
<div class="lr2-top"><div class="lr2-chip"><b id="lr2-pos">1°</b><small>POSIZIONE</small></div><div class="lr2-zone"><span id="lr2-zicon">🚩</span><div><small id="lr2-znum">ZONA 1/9</small><b id="lr2-zname">Piazza della partenza</b></div></div><div class="lr2-chip"><b id="lr2-pct">0%</b><small>PERCORSO</small></div></div>
<div class="lr2-track" id="lr2-track"><em>🏁</em></div>
<div class="lr2-banner" id="lr2-banner"></div>
<div class="lr2-count" id="lr2-count"><span>3</span></div>
<div class="lr2-tour" id="lr2-tour">🎥 Ecco il percorso…</div>
<div class="lr2-hint" id="lr2-hint">Premi E per spintonare!</div>
<div class="lr2-freeze" id="lr2-freeze"></div>
<div class="lr2-pad" id="lr2-pad" role="application" aria-label="Joystick"><div class="lr2-stick" id="lr2-stick"></div></div>
<div class="lr2-btns"><button class="lr2-shove" id="lr2-shove" aria-label="Spintona"><span class="lr2-cd" id="lr2-cd"></span><b>SPINTONA<small>E</small></b></button><button class="lr2-jump" id="lr2-jump" aria-label="Salta"><b>SALTA<small>SPAZIO</small></b></button></div>
<button class="lr2-item empty" id="lr2-item" aria-label="Usa oggetto"><span id="lr2-item-ic">🎁</span><em id="lr2-item-n"></em><small>OGGETTO · Q</small></button>
<div class="lr2-spec" id="lr2-spec"><div class="lr2-spec-list" id="lr2-spec-list"></div><button class="lr2-spec-bar" id="lr2-spec-bar" aria-label="Scegli chi guardare"><span class="eye">👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="lr2-spec-name">—</b></span><span class="arr">▲</span></button></div>
<p class="lr2-help">WASD / frecce per correre · SPAZIO salta · E spintona · Q usa l'oggetto dei cubi 🎁</p>
<div class="lr2-fallback" id="lr2-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div><aside class="lr2-side"><h2>Classifica live</h2><p>Tutti corrono nella stessa mappa. Nove zone, un solo traguardo.</p><div id="lr2-ranks"></div>
<div class="lr2-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o frecce · corri</span><span><kbd>SPAZIO</kbd> salta</span><span><kbd>E</kbd> spintona: afferra chi ti è attaccato e lo lancia indietro (ricarica 8 s)</span><span><kbd>Q</kbd> usa l'oggetto trovato nei cubi 🎁 (6 file lungo il percorso)</span></div></aside></div></section>`;
    let world = ctx.app.querySelector('#lr2-world');
    let v = view = { bot: /lrbot/.test(location.hash), key: m.logsKey, r, ctx, world, keys: new Set(), listeners: [], raf: 0, lastFrame: 0, pending: [], lastTick: 0, lastMask: 0, sending: false, lastSend: 0, shoveUntil: 0, useUntil: 0, jumpHeld: false, padX: 0, padY: 0, runners: new Map(), seen: new Map(), fx: [], camInit: false, rankAt: 0, hudAt: 0 };
    let mine = (m.logsInputs?.[ctx.uid] || []).at(-1); if (mine) { v.lastTick = mine.tick; v.lastMask = mine.mask }
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: world.querySelector('#lr2-pad'), stick: world.querySelector('#lr2-stick'), on, tuning: { curve: 1.25 }, set: (x, y) => { v.padX = x; v.padY = y }, onDown: () => unlockAudio(v) });
    const jb = world.querySelector('#lr2-jump'), sb = world.querySelector('#lr2-shove');
    on(jb, 'pointerdown', e => { e.preventDefault(); jb.setPointerCapture?.(e.pointerId); jb.classList.add('held'); v.jumpHeld = true; unlockAudio(v) }, { passive: false });
    const jUp = () => { jb.classList.remove('held'); v.jumpHeld = false };
    on(jb, 'pointerup', jUp); on(jb, 'pointercancel', jUp); on(jb, 'lostpointercapture', jUp);
    on(sb, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressShove(v) }, { passive: false });
    // Spettatore: la barra apre l'elenco dei concorrenti da seguire.
    const spec = world.querySelector('#lr2-spec');
    on(world.querySelector('#lr2-spec-bar'), 'click', e => { e.preventDefault(); spec.classList.toggle('open'); v.specListKey = '' });
    on(world.querySelector('#lr2-spec-list'), 'click', e => { let b = e.target.closest('button[data-id]'); if (!b) return; v.watch = b.dataset.id; v.watchAuto = false; spec.classList.remove('open'); v.specListKey = '' });
    const ib = world.querySelector('#lr2-item');
    on(ib, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressItem(v) }, { passive: false });
    on(window, 'keydown', e => {
      if (!view || view !== v) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if (e.code === 'KeyE' && !e.repeat) pressShove(v);
      if ((e.code === 'KeyQ' || e.code === 'KeyF' || e.code === 'ShiftRight') && !e.repeat) pressItem(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => { v.keys.clear(); v.jumpHeld = false });
    ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Tronchi Rotanti 3D non disponibile', e); world.querySelector('#lr2-fallback').style.display = 'grid' });
    let loop = ts => {
      if (view !== v || !world.isConnected) { if (view === v) logRaceDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
    let iv = setInterval(() => { if (view !== v) { clearInterval(iv); return } try { if (v.bot) v.sim = logsSim(v.r, Math.min(v.ctx.now(), v.r.mini.deadline), v.ctx.uid, v.pending); sampleInput(v); flush(v) } catch { } }, 25);
    v.listeners.push([{ removeEventListener: () => clearInterval(iv) }, 'x', null]);
  } else { view.r = r; view.ctx = ctx }
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function racing(v) { let r = v.r, m = r.mini, now = v.ctx.now(); return m.stage === 'logRacePlay' && now >= m.startsAt && now < m.deadline && (m.logsIds || []).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu }
function pressShove(v) {
  if (!racing(v)) return;
  let m = v.r.mini, tick = Math.floor((v.ctx.now() - m.startsAt) / DT) + 1;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && me.cd > 0) { showBanner(v, '⏳ Spintona in ricarica · ' + Math.ceil(me.cd * DT / 1000) + ' s', 900, 'bad'); return }
  if (me && !nearest(v.sim, me)) { showBanner(v, '🤚 Nessuno abbastanza vicino!', 900, 'bad'); return }
  v.shoveUntil = tick + 3;
}
function pressItem(v) {
  if (!racing(v)) return;
  let m = v.r.mini, tick = Math.floor((v.ctx.now() - m.startsAt) / DT) + 1, me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && !me.item) { showBanner(v, '🎁 Nessun oggetto: passa attraverso un cubo!', 900, 'bad'); return }
  if (me && v.sim.tick < me.itemAt) return;
  v.useUntil = tick + 3;
}
function nearest(s, me) {
  for (let q of s.players) { if (q === me || q.finish || q.held >= 0 || q.respawn > 0 || q.grabImm > 0 || q.shield > 0) continue; let dx = q.x - me.x, dz = q.z - me.z, dy = q.y - me.y; if (dx * dx + dz * dz < SHOVE_RANGE * SHOVE_RANGE && Math.abs(dy) < 1.3) return q }
  return null;
}
function sampleInput(v) {
  if (v.ctx.watch) return;
  let m = v.r.mini, now = v.ctx.now(), cur = Math.floor((now - m.startsAt) / DT);
  if (!racing(v)) return;
  let k = v.keys, ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), iz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  let vx, vz;
  if (ix || iz) { let l = Math.hypot(ix, iz); vx = ix / l * RUN; vz = iz / l * RUN } else { vx = v.padX * RUN; vz = v.padY * RUN }
  let mask = maskFor(vx, vz, v.jumpHeld || k.has('Space'), cur + 1 <= v.shoveUntil, cur + 1 <= v.useUntil);
  // Pilota automatico solo per i test (#lrbot nell'indirizzo).
  if (v.bot && v.sim) { let me = v.sim.players.find(p => p.id === v.ctx.uid); if (me && !me.finish) mask = cpuMask(v.r, v.sim, { ...me, mul: 1 }, v.sim.tick * DT / 1000) & ~128 }
  if (mask === v.lastMask) return;
  // Se il comando precedente non è ancora partito lo si aggiorna, così non si accumula ritardo.
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > TICKS) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
}
async function flush(v) {
  if (v.ctx.watch) return;
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'logRacePlay' || v.sending || now - v.lastSend < 90 || now > m.deadline + GRACE) return;
  let ack = new Set((m.logsInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'logsInput', key: m.logsKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Tronchi Rotanti: invio comandi', e) } }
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
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume(); if (!vol) return; if (window.spSample?.('logs', kind, 1)) return;
  let c = a.ctx, t = c.currentTime, g = c.createGain(); g.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), gg = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); gg.gain.setValueAtTime(0, t + delay); gg.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); o.connect(gg).connect(g); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f, dur, gain, delay = 0) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; let gg = c.createGain(); gg.gain.setValueAtTime(gain * vol, t + delay); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); s.connect(fl).connect(gg).connect(g); s.start(t + delay); s.stop(t + delay + dur + .05) };
  if (kind === 'jump') tone('square', 300, 620, .14, .08);
  if (kind === 'land') noise('lowpass', 400, .12, .25);
  if (kind === 'hit') { tone('sawtooth', 180, 60, .3, .18); noise('lowpass', 900, .25, .5) }
  if (kind === 'splash') { noise('bandpass', 1200, .6, .6); noise('lowpass', 300, .5, .5, .05) }
  if (kind === 'grab') tone('triangle', 200, 520, .5, .14);
  if (kind === 'throw') { noise('bandpass', 900, .35, .4); tone('sine', 700, 180, .35, .12) }
  if (kind === 'count') tone('square', 660, 660, .16, .1);
  if (kind === 'go') tone('square', 990, 990, .35, .12);
  if (kind === 'zone') { tone('triangle', 523, 523, .12, .1); tone('triangle', 784, 784, .2, .1, .1) }
  if (kind === 'finish') [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .3, .14, i * .11));
  if (kind === 'box') { tone('square', 880, 1320, .08, .07); tone('triangle', 660, 990, .12, .08, .06) }
  if (kind === 'item') [784, 988, 1175].forEach((f, i) => tone('triangle', f, f, .14, .1, i * .06));
  if (kind === 'boost') { tone('sawtooth', 220, 880, .35, .08); noise('bandpass', 1600, .3, .25) }
  if (kind === 'shield') { tone('sine', 440, 880, .4, .12); tone('sine', 660, 1320, .4, .06, .05) }
  if (kind === 'laser') { tone('sawtooth', 1400, 300, .5, .07); tone('square', 90, 60, .9, .06) }
  if (kind === 'zap') { tone('sawtooth', 900, 120, .45, .14); noise('highpass', 3000, .3, .35) }
  if (kind === 'banana') tone('triangle', 500, 260, .15, .1);
  if (kind === 'slip') { tone('sine', 300, 900, .25, .12); tone('sine', 900, 200, .35, .1, .2) }
  if (kind === 'freeze') { tone('sine', 1800, 1800, .5, .06); tone('triangle', 1200, 300, .9, .1); noise('highpass', 5000, .6, .2) }
  if (kind === 'stretch') tone('triangle', 260, 900, .3, .12);
  if (kind === 'miss') tone('square', 200, 150, .15, .06);
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = (() => { let s = 1234567; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })();
function speckle(g, w, h, base, cols, n, size) { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; let s = size * (.4 + rnd()); g.globalAlpha = .25 + rnd() * .5; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, s, s * (.4 + rnd() * .6), rnd() * 3, 0, 7); g.fill() } g.globalAlpha = 1 }
function makeTextures(T) {
  const tx = {};
  tx.grass = canvasTex(T, 256, 256, (g, w, h) => { speckle(g, w, h, '#5fae48', ['#4d9a3c', '#77c45a', '#3f8a35', '#8fd46a'], 1400, 3); for (let i = 0; i < 40; i++) { g.fillStyle = ['#fff6a8', '#ffffff', '#ffb3d1', '#c8b6ff'][i % 4]; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1.6, 0, 7); g.fill() } });
  tx.dirt = canvasTex(T, 256, 256, (g, w, h) => speckle(g, w, h, '#b88a58', ['#a27547', '#c99d6a', '#8e6640', '#d8b27e'], 1600, 3));
  tx.bark = canvasTex(T, 256, 128, (g, w, h) => { g.fillStyle = '#7b4a29'; g.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { let y = rnd() * h; g.strokeStyle = rnd() < .5 ? '#5a3219' : '#9a6538'; g.lineWidth = 1 + rnd() * 3; g.globalAlpha = .6; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16)g.lineTo(x, y + Math.sin(x * .05 + i) * 3); g.stroke() } g.globalAlpha = 1; for (let i = 0; i < 18; i++) { g.fillStyle = '#4a2812'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 8, 2 + rnd() * 2, 0, 0, 7); g.fill() } });
  tx.ring = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#e8c48a'; g.fillRect(0, 0, w, h); for (let r = 60; r > 2; r -= 5 + rnd() * 3) { g.strokeStyle = r > 54 ? '#6b3d1e' : '#b9884f'; g.lineWidth = r > 54 ? 8 : 1.6; g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke() } });
  tx.planks = canvasTex(T, 256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { let y = i * 32; g.fillStyle = ['#b27b45', '#a66f3c', '#bd874f', '#9e6a3a'][i % 4]; g.fillRect(0, y, w, 32); for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(70,40,15,.35)'; g.lineWidth = 1; g.beginPath(); let yy = y + 3 + rnd() * 26; g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + rnd() * 4 - 2, w * .6, yy + rnd() * 4 - 2, w, yy); g.stroke() } g.fillStyle = '#5b3517'; g.fillRect(0, y, w, 2); let cut = rnd() * w; g.fillRect(cut, y, 2, 32); g.fillStyle = '#3b2210'; for (let n of [cut - 8, cut + 8]) { g.beginPath(); g.arc(n, y + 8, 1.8, 0, 7); g.arc(n, y + 24, 1.8, 0, 7); g.fill() } } });
  tx.stone = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#8c8a86'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++)for (let x = 0; x < 4; x++) { let ox = (y % 2) * 32, c = 150 + rnd() * 50 | 0; g.fillStyle = `rgb(${c},${c - 4},${c - 12})`; g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 28); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 4) } });
  tx.rock = canvasTex(T, 256, 256, (g, w, h) => { for (let y = 0; y < h; y += 4) { let k = Math.sin(y * .09) * .5 + Math.sin(y * .23) * .3; g.fillStyle = `hsl(${18 + k * 8},${52 + k * 10}%,${46 + k * 9}%)`; g.fillRect(0, y, w, 4) } speckle(g, 0, 0, 'transparent', [], 0, 0); for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < .5 ? 'rgba(80,30,10,.25)' : 'rgba(255,220,180,.18)'; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 1 + rnd() * 2) } });
  tx.sand = canvasTex(T, 256, 256, (g, w, h) => speckle(g, w, h, '#d9a66b', ['#c9925a', '#e8bb82', '#b97f4a'], 1500, 2.5));
  tx.stripe = canvasTex(T, 128, 32, (g, w, h) => { for (let i = -2; i < 10; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff4b3a'; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 16, 0); g.lineTo(i * 16 + 32, h); g.lineTo(i * 16 + 16, h); g.fill() } });
  tx.gold = canvasTex(T, 128, 32, (g, w, h) => { for (let i = -2; i < 10; i++) { g.fillStyle = i % 2 ? '#fff1b0' : '#7a4dff'; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 16, 0); g.lineTo(i * 16 + 32, h); g.lineTo(i * 16 + 16, h); g.fill() } });
  tx.checker = canvasTex(T, 128, 32, (g, w, h) => { for (let x = 0; x < 16; x++)for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8) } });
  tx.disc = canvasTex(T, 512, 512, (g, w, h) => { let c = w / 2; for (let i = 9; i > 0; i--) { g.fillStyle = i % 2 ? '#f6e3b8' : '#e65a3d'; g.beginPath(); g.arc(c, c, i * 28, 0, 7); g.fill() } g.strokeStyle = 'rgba(80,40,10,.25)'; for (let a = 0; a < 24; a++) { g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a / 24 * 6.283) * 256, c + Math.sin(a / 24 * 6.283) * 256); g.stroke() } });
  return tx;
}
function banner(T, text, bg, fg) {
  return canvasTex(T, 1024, 192, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, w, 14); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h - 14, w, 14);
    g.font = '900 112px Outfit, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = 'rgba(40,20,0,.6)'; g.strokeText(text, w / 2, h / 2 + 6); g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 6);
  });
}

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#lr2-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  v.world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#a8d8f5'); scene.fog = new T.Fog('#cfe6ee', 80, 260);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .4;
  let camera = v.camera = new T.PerspectiveCamera(60, 1, .1, 700);
  const tx = v.tx = makeTextures(T);
  const mats = new Map(), M = (key, opts) => { if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ roughness: .85, ...opts })); return mats.get(key) };
  const texR = (t, rx, ry) => { let c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c };
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  // Luci: sole del pomeriggio dorato.
  scene.add(new T.HemisphereLight('#d6ecff', '#6d5a3c', 1.25));
  let sun = v.sun = new T.DirectionalLight('#fff0d0', 2.6); sun.position.set(-30, 55, 25); sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  // Cielo con nuvole procedurali.
  let sunDir = new T.Vector3(-30, 55, 25).normalize();
  v.sky = new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}
void main(){float y=vP.y;vec3 top=vec3(.18,.45,.9),mid=vec3(.5,.75,.97),hor=vec3(1.,.9,.74);vec3 c=mix(hor,mid,smoothstep(-.02,.22,y));c=mix(c,top,smoothstep(.18,.75,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.82,.55)*pow(sd,6.)*.28+vec3(1.,.96,.85)*pow(sd,500.)*3.;
if(y>0.){vec2 uv=vP.xz/(y+.1)*1.2+vec2(time*.008,0.);float cl=smoothstep(.48,.82,fbm(uv));float sh=smoothstep(.5,.95,fbm(uv+vec2(.05,.03)));vec3 cc=mix(vec3(1.,.97,.93),vec3(.78,.82,.92),sh*.7);c=mix(c,cc,cl*.85*smoothstep(0.,.12,y));}
if(y<0.)c=mix(hor,vec3(.55,.68,.6),clamp(-y*5.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // ---------------- Pavimenti (piastre che seguono la quota del percorso) ----------------
  const deck = (z0, z1, hw, mat, thick = 1.4, seg = 1) => {
    let len = z0 - z1, g = new T.BoxGeometry(hw * 2, 1, len, 1, 1, seg), pos = g.attributes.position, cz = (z0 + z1) / 2;
    for (let i = 0; i < pos.count; i++) { let wz = cz + pos.getZ(i), y = refY(wz); pos.setY(i, pos.getY(i) > 0 ? y : y - thick) }
    g.computeVertexNormals(); let o = add(g, mat, 0, 0, cz, scene, false); return o;
  };
  deck(12, -12, 8, M('stone', { map: texR(tx.stone, 4, 6) }));
  deck(-12, -46.2, 7.5, M('dirt', { map: texR(tx.dirt, 3, 8) }), 1.4, 12);
  deck(-46.2, -80, 8, M('grassdeck', { map: texR(tx.grass, 4, 8) }));
  deck(-110, -160, 6.5, M('planks', { map: texR(tx.planks, 3, 14), roughness: .7 }), .9);
  deck(-204, -258.1, 9, M('sand', { map: texR(tx.sand, 4, 14) }), 1.4, 10);
  deck(-258, -261.4, 8, M('stone2', { map: texR(tx.stone, 4, 1.5), color: '#c9c3bb' }), 2.4);
  deck(-299.6, -344, 8, M('stone3', { map: texR(tx.stone, 4, 14), color: '#e8dccb' }), 2.4);
  // Ponte dei pistoni: piazzole di ingresso e uscita in ferro, tre tratti di passerella separati da due buchi.
  const plateMat = M('plate', { map: texR(tx.stone, 3, 1.5), color: '#9aa3b4', metalness: .45, roughness: .5 });
  deck(-160, BRIDGE.z0, 6.5, plateMat, 1.6); deck(BRIDGE.z1, -204, 6.5, plateMat, 1.6);
  const bridgeMat = M('bridge', { map: texR(tx.planks, 1.2, 3), color: '#e0b07a', roughness: .7 });
  let segs = [], zc = BRIDGE.z0; for (let [a, b] of BRIDGE.gaps) { segs.push([zc, a]); zc = b } segs.push([zc, BRIDGE.z1]);
  deck(-93, -97, 7.2, M('grass2', { map: texR(tx.grass, 3, 2) }), 1.2);
  // Dischi dipinti sotto i bracci rotanti.
  for (let s of SWEEPERS) { let d = add(new T.CylinderGeometry(s.len + .5, s.len + .5, .06, 48), M('disc' + (s.z < -200), { map: tx.disc, color: s.z < -200 ? '#ffe9a8' : '#ffffff', roughness: .6 }), 0, refY(s.z) + .03, s.z, scene, false) }

  // ---------------- Bordi, staccionate e ringhiere ----------------
  const woodMat = M('wood', { map: texR(tx.bark, 1, 1), color: '#c08a5a' });
  const railing = (z0, z1, x, h = 1) => { let len = z0 - z1, cz = (z0 + z1) / 2, y0 = Math.min(refY(z0), refY(z1)); let rail = add(new T.CylinderGeometry(.09, .09, len, 6), woodMat, x, refY(cz) + h, cz); rail.rotation.x = Math.PI / 2; rail.rotation.y = 0; let tilt = Math.atan2(refY(z1) - refY(z0), len); rail.rotation.x = Math.PI / 2 + tilt; for (let z = z0; z >= z1; z -= 3) add(new T.CylinderGeometry(.11, .13, h + .2, 6), woodMat, x, refY(z) + h / 2, z) };
  for (let side of [-1, 1]) { railing(-12, -46, side * 7.75); railing(-46.5, -80, side * 8.25, .8); railing(-110, -160, side * 6.75, 1.1); railing(-300, -344, side * 8.25, .9) }
  // Fossato in cui cadono i tronchi e fossa dei massi.
  add(new T.BoxGeometry(15.6, .4, 1.4), M('ditch', { color: '#3a2a1c' }), 0, -.15, -11.6, scene, false);
  add(new T.BoxGeometry(18.4, .4, 2), M('ditch2', { color: '#4b2d1a' }), 0, Y1 - .1, -204.6, scene, false);

  // ---------------- Arco di partenza ----------------
  const arch = (z, y, text, colors) => {
    let grp = new T.Group(); grp.position.set(0, y, z); scene.add(grp);
    for (let s of [-1, 1]) { add(new T.CylinderGeometry(.45, .55, 6.4, 10), M('archpost', { color: '#7a4b2a', map: texR(tx.bark, 1, 2) }), s * 8.6, 3.2, 0, grp); add(new T.SphereGeometry(.7, 16, 12), M('archball', { color: '#ffcf4a', metalness: .3, roughness: .35, emissive: '#5a3a00' }), s * 8.6, 6.7, 0, grp) }
    let b = add(new T.BoxGeometry(16.4, 1.7, .5), new T.MeshStandardMaterial({ map: banner(T, text, colors, '#fff7dc'), roughness: .6 }), 0, 6.1, 0, grp);
    return grp;
  };
  arch(.6, 0, 'TRONCHI ROTANTI', ['#ff7b39', '#d94a1b']);
  let fin = arch(FIN_Z, Y2, 'TRAGUARDO', ['#7a4dff', '#4b28c9']);
  let chk = add(new T.BoxGeometry(16.4, .5, .52), new T.MeshStandardMaterial({ map: texR(tx.checker, 8, 1) }), 0, 5, 0, fin);
  add(new T.BoxGeometry(16, .02, .9), new T.MeshStandardMaterial({ map: texR(tx.checker, 16, 2) }), 0, .02, 0, fin, false);
  for (let i = 0; i < 10; i++) { let s = i % 2 ? 1 : -1, b = add(new T.SphereGeometry(.55, 16, 12), new T.MeshStandardMaterial({ color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff'][i % 5], roughness: .25, metalness: .1 }), s * (9.6 + (i % 3) * .6), 7.6 + (i % 4) * .7, (i % 3) * .5 - .5, fin); b.scale.y = 1.15 }

  // ---------------- Zona 1: tronchi che rotolano ----------------
  const barkMat = M('bark', { map: tx.bark, roughness: .9 }), ringMat = M('ring', { map: tx.ring, roughness: .8 });
  const logGeo = new T.CylinderGeometry(ROLL.r, ROLL.r, 14.6, 20, 1);
  v.rollLogs = [0, 1, 2].map(() => { let o = new T.Mesh(logGeo, [barkMat, ringMat, ringMat]); o.castShadow = true; o.receiveShadow = true; scene.add(o); return o });
  // Capanno che sgancia i tronchi
  let hut = new T.Group(); hut.position.set(0, Y1, -48.5); scene.add(hut);
  for (let s of [-1, 1]) add(new T.BoxGeometry(.5, 4.2, .5), woodMat, s * 7.6, 2.1, 0, hut);
  let roof = add(new T.BoxGeometry(16.4, .5, 3.4), M('roof', { color: '#b5462e' }), 0, 4.4, 0, hut); roof.rotation.x = .12;
  add(new T.BoxGeometry(15.6, .6, .6), woodMat, 0, 3.6, 1.1, hut);
  for (let i = 0; i < 4; i++) { let pile = new T.Mesh(logGeo, [barkMat, ringMat, ringMat]); pile.scale.set(1, .2, 1); pile.rotation.z = Math.PI / 2; pile.position.set(s4(i), Y1 + .5 + (i > 1 ? .85 : 0), -50.5 - (i % 2) * 1); scene.add(pile) }
  function s4(i) { return i % 2 ? 9.5 : -9.5 }

  // ---------------- Zona 2: bracci rotanti ----------------
  v.arms = SWEEPERS.map(s => {
    let g = new T.Group(); g.position.set(0, refY(s.z), s.z); scene.add(g);
    let gold = s.z < -200, armMat = new T.MeshStandardMaterial({ map: texR(gold ? tx.gold : tx.stripe, 6, 1), roughness: .4, metalness: .1 });
    let arm = add(new T.CylinderGeometry(.3, .3, s.len * 2, 16), armMat, 0, .52, 0, g); arm.rotation.z = Math.PI / 2;
    for (let e of [-1, 1]) add(new T.SphereGeometry(.38, 16, 12), M('armcap' + gold, { color: gold ? '#ffd45a' : '#ff4b3a', roughness: .3 }), e * s.len, .52, 0, g);
    add(new T.CylinderGeometry(.5, .62, 1.9, 16), M('post' + gold, { color: gold ? '#7a4dff' : '#3c6fd6', roughness: .4, metalness: .2 }), 0, .95, 0, g);
    add(new T.CylinderGeometry(.75, .75, .3, 12), M('gear', { color: '#ffd45a', metalness: .6, roughness: .3 }), 0, 1.95, 0, g);
    return g;
  });

  // ---------------- Zona 3: fiume con tronchi rotanti ----------------
  v.water = new T.Mesh(new T.PlaneGeometry(70, 32, 70, 32), new T.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: false,
    vertexShader: 'uniform float time;varying vec2 vU;varying float vH;void main(){vU=position.xy;vec3 p=position;float h=sin(p.x*.6+time*2.)*.08+sin(p.y*.9-time*1.4)*.06+sin((p.x+p.y)*1.7+time*3.)*.03;p.z+=h;vH=h;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform float time;varying vec2 vU;varying float vH;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 uv=vU*vec2(.35,.5)+vec2(time*.9,0.);float a=n(uv)*.6+n(uv*2.3+vec2(time*.5,0.))*.4;vec3 deep=vec3(.05,.38,.55),sh=vec3(.25,.75,.85);vec3 c=mix(deep,sh,a*.8+vH*2.);float foam=smoothstep(.72,.8,n(uv*3.1+vec2(time*.7,0.)));c=mix(c,vec3(.95,1.,1.),foam*.55);float edge=smoothstep(13.,16.,abs(vU.y));c=mix(c,vec3(.8,.95,.9),edge*.25);gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.water.rotation.x = -Math.PI / 2; v.water.position.set(0, Y1 - 1.2, -95); v.water.receiveShadow = true; scene.add(v.water);
  v.riverLogs = [];
  for (let [lx] of RIVER) for (let [z0, z1] of [[-80, -93], [-97, -110]]) {
    let len = z0 - z1, g = new T.CylinderGeometry(.95, .95, len, 22), o = new T.Mesh(g, [barkMat, ringMat, ringMat]);
    o.position.set(lx, Y1 - .95, (z0 + z1) / 2); o.rotation.x = Math.PI / 2; o.castShadow = o.receiveShadow = true; scene.add(o); v.riverLogs.push({ o, lx });
  }
  // Cascata laterale e rocce sulle sponde
  v.fall = canvasTex(T, 64, 256, (g, w, h) => { g.fillStyle = '#bfefff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${.3 + rnd() * .6})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 8 + rnd() * 30) } }, 3, 1);
  let falls = add(new T.PlaneGeometry(10, 14), new T.MeshBasicMaterial({ map: v.fall, transparent: true, opacity: .85, depthWrite: false }), -24, Y1 + 5.5, -95, scene, false); falls.rotation.y = Math.PI / 2;
  for (let [dx, dy, dz, rr] of [[0, 3, 0, 7], [1, 9, -5, 5.5], [-1, 8, 5, 6], [2, 13, 1, 4.5]]) { let o = add(new T.DodecahedronGeometry(rr, 1), M('cliffL', { map: texR(tx.stone, 2, 2), color: '#a9a49a', roughness: .95, flatShading: true }), -29 + dx, Y1 + dy - 2, -95 + dz); o.rotation.set(rnd() * 3, rnd() * 3, 0) }
  for (let i = 0; i < 14; i++) { let s = i % 2 ? 1 : -1, rr = .8 + rnd() * 1.4, o = add(new T.DodecahedronGeometry(rr, 0), M('rock', { color: '#8d8a82', roughness: .95 }), s * (9 + rnd() * 6), Y1 - .8 + rr * .4, -81 - rnd() * 28); o.rotation.set(rnd() * 3, rnd() * 3, 0) }
  for (let i = 0; i < 26; i++) { let reed = add(new T.ConeGeometry(.08, 1.4 + rnd(), 5), M('reed', { color: '#5c8f3a' }), -6.8 + rnd() * 13.6, Y1 + .6, -93.2 - rnd() * 3.6); reed.rotation.z = (rnd() - .5) * .3 }
  add(new T.CylinderGeometry(.08, .08, 2.2, 6), woodMat, 6.5, Y1 + 1.1, -95); add(new T.SphereGeometry(.28, 12, 10), M('lantern', { color: '#ffd98a', emissive: '#ffb030', emissiveIntensity: 1.6 }), 6.5, Y1 + 2.3, -95);

  // ---------------- Zona 4: mulino dei martelli ----------------
  const ironMat = M('iron', { color: '#4a4f5a', metalness: .7, roughness: .35 });
  v.hammers = HAMMERS.map(h => {
    for (let s of [-1, 1]) { let post = add(new T.BoxGeometry(.6, HAM.piv + 1, .6), woodMat, s * 7.3, Y1 + (HAM.piv + 1) / 2, h.z); let brace = add(new T.BoxGeometry(.3, 3, .3), woodMat, s * 6.6, Y1 + HAM.piv - .8, h.z); brace.rotation.z = s * .6 }
    add(new T.BoxGeometry(15.2, .7, .8), woodMat, 0, Y1 + HAM.piv + .45, h.z);
    let piv = new T.Group(); piv.position.set(0, Y1 + HAM.piv, h.z); scene.add(piv);
    add(new T.BoxGeometry(.28, HAM.L, .28), woodMat, 0, -HAM.L / 2, 0, piv);
    let head = add(new T.CylinderGeometry(HAM.hr, HAM.hr, HAM.hz * 2, 20), new T.MeshStandardMaterial({ map: texR(tx.stripe, 3, 1), roughness: .45 }), 0, -HAM.L, 0, piv); head.rotation.x = Math.PI / 2;
    for (let e of [-1, 1]) { let band = add(new T.CylinderGeometry(HAM.hr + .05, HAM.hr + .05, .18, 20), ironMat, 0, -HAM.L, e * (HAM.hz - .12), piv); band.rotation.x = Math.PI / 2 }
    return piv;
  });
  // Casa del mulino con ruota che gira
  let mill = new T.Group(); mill.position.set(13, Y1 - 1, -135); scene.add(mill);
  add(new T.BoxGeometry(6, 6, 8), M('millwall', { color: '#efe2c8' }), 0, 3, 0, mill);
  let mr = add(new T.ConeGeometry(6, 3.4, 4), M('roof', { color: '#b5462e' }), 0, 7.6, 0, mill); mr.rotation.y = Math.PI / 4; mr.scale.set(1, 1, 1.3);
  v.wheel = new T.Group(); v.wheel.position.set(-3.6, 3, 0); mill.add(v.wheel);
  let rim = add(new T.TorusGeometry(3, .22, 8, 28), woodMat, 0, 0, 0, v.wheel); rim.rotation.y = Math.PI / 2;
  for (let i = 0; i < 8; i++) { let sp = add(new T.BoxGeometry(.2, 6, .5), woodMat, 0, 0, 0, v.wheel); sp.rotation.x = i * Math.PI / 8 * 2 / 2 }

  // ---------------- Zona 5: ponte dei pistoni sulla gola di lava ----------------
  v.lava = new T.Mesh(new T.PlaneGeometry(90, 46, 45, 23), new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'uniform float time;varying vec2 vU;void main(){vU=position.xy;vec3 p=position;p.z+=sin(p.x*.5+time*1.3)*.12+sin(p.y*.7-time)*.1;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform float time;varying vec2 vU;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 uv=vU*.22+vec2(time*.05,time*.03);float a=n(uv)*.55+n(uv*2.6-vec2(time*.08,0.))*.3+n(uv*6.1+time*.1)*.15;vec3 c=mix(vec3(.35,.04,.01),vec3(1.,.42,.05),smoothstep(.3,.75,a));c=mix(c,vec3(1.,.9,.45),smoothstep(.78,.92,a));gl_FragColor=vec4(pow(c,vec3(2.2))*1.6,1.);}`
  }));
  v.lava.rotation.x = -Math.PI / 2; v.lava.position.set(0, -1.1, -182.2); scene.add(v.lava);
  let lavaLight = new T.PointLight('#ff7a2a', 40, 34, 1.6); lavaLight.position.set(0, .5, -182); scene.add(lavaLight);
  const gorgeMat = M('gorge', { map: texR(tx.rock, 2, 3), color: '#6b4a3e', roughness: .95, flatShading: true });
  for (let side of [-1, 1]) for (let z = -161; z > -204; z -= 5.5) { let w = 5 + rnd() * 4, h = 6 + rnd() * 7, o = add(new T.BoxGeometry(w, h, 6.2), gorgeMat, side * (11.5 + w / 2 + rnd() * 2), -2 + h / 2, z, scene, false); o.rotation.y = (rnd() - .5) * .3 }
  for (let [z0, z1] of segs) {
    let len = z0 - z1, cz = (z0 + z1) / 2;
    add(new T.BoxGeometry(BRIDGE.hw * 2, .5, len), bridgeMat, 0, Y1 - .25, cz);
    for (let side of [-1, 1]) add(new T.BoxGeometry(.22, .62, len), ironMat, side * (BRIDGE.hw + .05), Y1 - .26, cz);
    // Bordi luminosi sui buchi e piloni che scendono nella lava.
    for (let ez of [z0, z1]) if (ez !== BRIDGE.z0 && ez !== BRIDGE.z1) add(new T.BoxGeometry(BRIDGE.hw * 2, .1, .16), M('gapglow', { color: '#ffd36a', emissive: '#ff9a1a', emissiveIntensity: 2 }), 0, Y1 + .02, ez + (ez === z0 ? -.08 : .08), scene, false);
    for (let pz = z0 - 1.2; pz > z1; pz -= 4.5) for (let side of [-1, 1]) add(new T.CylinderGeometry(.28, .36, Y1 + 1.6, 8), ironMat, side * (BRIDGE.hw - .5), (Y1 - 1.6) / 2 - .4, pz);
  }
  const pistonMat = new T.MeshStandardMaterial({ map: texR(tx.stripe, 2, 1), roughness: .4, metalness: .2 });
  v.pistons = PISTONS.map(k => {
    let base = k.side * (BRIDGE.hw + 1.45);
    add(new T.BoxGeometry(2.3, 2.2, 2.1), M('pbox', { color: '#5c6474', metalness: .6, roughness: .4 }), base, Y1 + .55, k.z);
    add(new T.CylinderGeometry(.5, .7, Y1 + 3, 10), ironMat, base, (Y1 - 3) / 2 - .3, k.z);
    let lamp = add(new T.SphereGeometry(.22, 12, 10), new T.MeshStandardMaterial({ color: '#ff5a3a', emissive: '#ff2a00', emissiveIntensity: 0 }), base, Y1 + 1.8, k.z, scene, false);
    let head = add(new T.BoxGeometry(.5, PIST.top - .1, PIST.hd * 2), pistonMat, 0, Y1 + .1 + (PIST.top - .1) / 2, k.z);
    let rod = add(new T.CylinderGeometry(.18, .18, 1, 10), M('rod', { color: '#d8dde6', metalness: .8, roughness: .25 }), 0, Y1 + .65, k.z); rod.rotation.z = Math.PI / 2;
    return { k, head, rod, lamp, base };
  });
  // Ingranaggi decorativi che girano ai lati del ponte.
  const gearMat = M('biggear', { color: '#c9a04a', metalness: .7, roughness: .35 });
  v.gears = [[-1, -166, 3.2], [1, -179, 4], [-1, -191, 3.6], [1, -201, 2.8]].map(([side, z, r], i) => {
    let g = new T.Group(); g.position.set(side * (BRIDGE.hw + 6.4 + r * .4), Y1 + r * .5, z); g.rotation.y = Math.PI / 2; scene.add(g);
    let wheel = add(new T.CylinderGeometry(r, r, .5, 24), gearMat, 0, 0, 0, g); wheel.rotation.x = Math.PI / 2;
    for (let t = 0; t < 12; t++) { let a = t / 12 * Math.PI * 2, tooth = add(new T.BoxGeometry(.6, .7, .5), gearMat, Math.cos(a) * (r + .25), Math.sin(a) * (r + .25), 0, g); tooth.rotation.z = a }
    add(new T.CylinderGeometry(r * .3, r * .3, .7, 12), ironMat, 0, 0, 0, g).rotation.x = Math.PI / 2;
    return { g, dir: i % 2 ? 1 : -1, sp: 1.2 / r };
  });

  // ---------------- Zona 6: canyon dei massi ----------------
  const rockMat = M('canyon', { map: texR(tx.rock, 2, 2), roughness: .95 });
  for (let side of [-1, 1]) for (let z = -202; z > -264; z -= 6.5) { let h = 9 + rnd() * 9, w = 4 + rnd() * 3, o = add(new T.BoxGeometry(w, h, 7.5), rockMat, side * (9.4 + w / 2 + rnd() * 1.5), refY(z) + h / 2 - 1, z); o.rotation.y = (rnd() - .5) * .25; o.rotation.z = side * (rnd() * .08) }
  for (let [x, z, r] of PILLARS) { add(new T.CylinderGeometry(r * .85, r, 3.6, 9), rockMat, x, refY(z) + 1.8, z); add(new T.DodecahedronGeometry(r * 1.05, 0), rockMat, x, refY(z) + 3.7, z) }
  let boulderGeo = new T.IcosahedronGeometry(BOUL.r, 2), bp = boulderGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) { let x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), k = 1 + (Math.sin(x * 3.1) * Math.sin(y * 2.7) * Math.sin(z * 3.3)) * .12; bp.setXYZ(i, x * k, y * k, z * k) }
  boulderGeo.computeVertexNormals();
  const boulderMat = M('boulder', { map: texR(tx.rock, 1, 1), color: '#c9a88a', roughness: .95, flatShading: true });
  v.boulders = BOULDERS.map(b => [0, 1].map(() => { let o = new T.Mesh(boulderGeo, boulderMat); o.castShadow = o.receiveShadow = true; scene.add(o); return o }));
  // Rampa da cui partono i massi
  add(new T.BoxGeometry(19, 3, 3), rockMat, 0, Y2 + .9, -262.4 + .2, scene).visible = false;

  // ---------------- Zona 7: piattaforme sul precipizio ----------------
  const platMat = M('plat', { map: texR(tx.stone, 1, 1), color: '#d6d0ff', roughness: .6 }), glowMat = M('glow', { color: '#7ff3ff', emissive: '#38d8ff', emissiveIntensity: 2.2 });
  v.plats = PLATS.map(p => [-1, 1].map(side => {
    let g = new T.Group(); scene.add(g);
    add(new T.BoxGeometry(PLAT_HW * 2, .7, PLAT_HD * 2), platMat, 0, Y2 - .35, 0, g);
    for (let e of [-1, 1]) { add(new T.BoxGeometry(PLAT_HW * 2 + .04, .08, .1), glowMat, 0, Y2 - .02, e * PLAT_HD, g, false); add(new T.BoxGeometry(.1, .08, PLAT_HD * 2), glowMat, e * PLAT_HW, Y2 - .02, 0, g, false) }
    let cr = add(new T.ConeGeometry(1.2, 2.6, 6), M('crystal', { color: '#a58dff', emissive: '#5a3ad8', emissiveIntensity: .8, roughness: .25, metalness: .3 }), 0, Y2 - 2, 0, g); cr.rotation.x = Math.PI;
    g.position.z = p.z; return g;
  }));
  let abyss = add(new T.PlaneGeometry(160, 70), new T.MeshBasicMaterial({ color: '#1d2448' }), 0, -45, -280, scene, false); abyss.rotation.x = -Math.PI / 2;
  // Pareti di roccia che precipitano nel vuoto e nebbia sotto le piattaforme
  const cliffMat = M('cliff', { map: texR(tx.rock, 2, 6), color: '#b7a4c4', roughness: .95 });
  for (let side of [-1, 1]) for (let z = -256; z > -304; z -= 6) { let w = 6 + rnd() * 4, o = add(new T.BoxGeometry(w, 52, 7), cliffMat, side * (10.5 + w / 2 + rnd() * 2), Y2 - 25.5 + rnd() * 2, z, scene, false); o.rotation.y = (rnd() - .5) * .2 }
  add(new T.BoxGeometry(18, 48, 3), cliffMat, 0, Y2 - 26.4, -259.8, scene, false); add(new T.BoxGeometry(18, 48, 3), cliffMat, 0, Y2 - 26.4, -301.2, scene, false);
  let mistTex = canvasTex(T, 256, 256, (g, w, h) => { for (let i = 0; i < 40; i++) { let x = rnd() * w, y = rnd() * h, r0 = 30 + rnd() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r0); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) } });
  v.mist = [-6, -14, -24].map((dy, i) => { let o = add(new T.PlaneGeometry(40, 50), new T.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: .75 - i * .15, depthWrite: false, color: i ? '#d9d4ff' : '#ffffff' }), 0, Y2 + dy, -280, scene, false); o.rotation.x = -Math.PI / 2; return o });
  for (let i = 0; i < 12; i++) { let s = i % 2 ? 1 : -1, r0 = 1 + rnd() * 2.5, isl = add(new T.ConeGeometry(r0, r0 * 2.4, 7), M('isle', { color: '#8a7a9a' }), s * (20 + rnd() * 22), Y2 - 2 - rnd() * 12, -258 - rnd() * 44); isl.rotation.x = Math.PI; let top = add(new T.CylinderGeometry(r0, r0 * .95, .5, 7), M('isletop', { color: '#6fbf5a' }), isl.position.x, isl.position.y + r0 * 1.2 + .2, isl.position.z) }

  // ---------------- Paesaggio: colline, montagne, alberi, fiori, nuvole ----------------
  for (let i = 0; i < 26; i++) { let s = i % 2 ? 1 : -1, z = 20 - i * 13; if (z < -249 && z > -312) continue; let r0 = 14 + rnd() * 16, hill = add(new T.SphereGeometry(r0, 18, 12), M('hill', { map: texR(tx.grass, 6, 6), color: '#9fd88a' }), s * (26 + r0 * .55 + rnd() * 8), -r0 * .55, z, scene, false); hill.scale.y = .55 }
  for (let i = 0; i < 18; i++) { let s = i % 2 ? 1 : -1, h = 50 + rnd() * 60, mtn = add(new T.ConeGeometry(30 + rnd() * 25, h, 7), M('mtn', { color: '#8aa7c8', roughness: 1 }), s * (110 + rnd() * 80), h / 2 - 12, 40 - i * 22, scene, false); let cap = add(new T.ConeGeometry(12, h * .28, 7), M('snow', { color: '#f4f8ff' }), mtn.position.x, h * .86 - 12, mtn.position.z, scene, false) }
  let treeN = MOBILE ? 110 : 200, trunk = new T.InstancedMesh(new T.CylinderGeometry(.25, .35, 2, 6), M('trunk', { color: '#6b4428' }), treeN), crown = new T.InstancedMesh(new T.ConeGeometry(1.8, 4.2, 8), M('pine', { color: '#ffffff', roughness: .9 }), treeN * 2), dm = new T.Object3D(), col = new T.Color();
  let ti = 0;
  for (let i = 0; i < treeN; i++) {
    let s = i % 2 ? 1 : -1, z = 22 - rnd() * 374; if (z < -158 && z > -264) z += 110; if (z < -252 && z > -306) z -= 60;
    let x = s * (12.5 + rnd() * 38), y = Math.max(-1, refY(Math.max(-343, Math.min(12, z))) - 1.2), k = .7 + rnd() * .9;
    dm.position.set(x, y + k, z); dm.scale.set(k, k, k); dm.rotation.set(0, rnd() * 6, 0); dm.updateMatrix(); trunk.setMatrixAt(i, dm.matrix);
    for (let j = 0; j < 2; j++) { dm.position.set(x, y + k * (2.6 + j * 1.6), z); dm.scale.set(k * (1 - j * .28), k * (1 - j * .15), k * (1 - j * .28)); dm.updateMatrix(); crown.setMatrixAt(ti, dm.matrix); col.setHSL(.3 + rnd() * .08, .45 + rnd() * .2, .26 + rnd() * .12); crown.setColorAt(ti, col); ti++ }
  }
  trunk.castShadow = crown.castShadow = true; scene.add(trunk, crown); v.oldTrees = { trunk, crown };
  let flowerN = MOBILE ? 160 : 320, fl = new T.InstancedMesh(new T.IcosahedronGeometry(.16, 0), M('flower', { color: '#ffffff', roughness: .6 }), flowerN);
  for (let i = 0; i < flowerN; i++) { let s = i % 2 ? 1 : -1, z = 12 - rnd() * 92, x = s * (8.6 + rnd() * 9); dm.position.set(x, refY(z) + .1, z); dm.scale.setScalar(.7 + rnd() * .8); dm.updateMatrix(); fl.setMatrixAt(i, dm.matrix); fl.setColorAt(i, col.set(['#ffd84a', '#ff7ab6', '#ffffff', '#9b8cff', '#ff8a4a'][i % 5])) }
  scene.add(fl); v.oldFlowers = fl;
  let grassBand = (z0, z1, x0, w) => { let o = add(new T.PlaneGeometry(w, z0 - z1), M('gband', { map: texR(tx.grass, w / 6, (z0 - z1) / 6), color: '#b8e6a0' }), x0, -1.25, (z0 + z1) / 2, scene, false); o.rotation.x = -Math.PI / 2 };
  grassBand(30, -160, -30, 44); grassBand(30, -160, 30, 44); grassBand(-306, -364, -30, 44); grassBand(-306, -364, 30, 44);
  // Bandierine colorate lungo il percorso
  for (let i = 0; i < 26; i++) { let s = i % 2 ? 1 : -1, z = 8 - i * 11.5; if (!solidZone(z)) continue; let hw = halfWidth(z) + .9, pole = add(new T.CylinderGeometry(.05, .05, 3.4, 6), M('pole', { color: '#eeeeee', metalness: .5, roughness: .3 }), s * hw, refY(z) + 1.7, z); let flag = add(new T.PlaneGeometry(1, .6), new T.MeshStandardMaterial({ color: ['#ff5a5a', '#ffd04a', '#4ad0ff', '#7dff8a', '#c88bff'][i % 5], side: T.DoubleSide, roughness: .8 }), s * hw - s * .5, refY(z) + 3.1, z, scene, false); flag.rotation.y = Math.PI / 2 }

  // ---------------- Cubi oggetto e banane ----------------
  let boxTex = canvasTex(T, 256, 256, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ffe37a'); gr.addColorStop(.5, '#ff9de2'); gr.addColorStop(1, '#7fd8ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 18; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(18, 18, w - 36, 40);
    g.font = '900 170px Outfit, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#7a3a00'; g.strokeText('?', w / 2, h / 2 + 10); g.fillStyle = '#fff'; g.fillText('?', w / 2, h / 2 + 10);
  });
  let boxGeo = new T.BoxGeometry(.85, .85, .85), boxMat = new T.MeshStandardMaterial({ map: boxTex, emissive: '#ffb84a', emissiveIntensity: .35, roughness: .3, metalness: .1, transparent: true, opacity: .93 });
  let haloMat = new T.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: .35, depthWrite: false, toneMapped: false });
  v.boxes = BOXES.map((b, i) => { let g = new T.Group(); g.position.set(b.x, refY(b.z) + 1.05, b.z); let c = add(boxGeo, boxMat, 0, 0, 0, g); let halo = new T.Mesh(new T.RingGeometry(.5, .62, 28), haloMat); halo.rotation.x = -Math.PI / 2; halo.position.y = -1; g.add(halo); scene.add(g); return { g, c, pop: 1, was: true, ph: i * .7 } });
  let banGeo = new T.TorusGeometry(.26, .085, 8, 18, Math.PI * 1.15), banMat = new T.MeshStandardMaterial({ color: '#ffd93a', roughness: .45, emissive: '#5a4300', emissiveIntensity: .25 }), tipMat = new T.MeshStandardMaterial({ color: '#5a3a14' });
  v.banPool = Array.from({ length: BANANA_MAX }, () => {
    let g = new T.Group(), b = new T.Mesh(banGeo, banMat); b.castShadow = true; b.rotation.x = -Math.PI / 2; b.position.y = .1; g.add(b);
    for (let a of [0, Math.PI * 1.15]) { let tip = new T.Mesh(new T.SphereGeometry(.06, 6, 5), tipMat); tip.position.set(Math.cos(a) * .26, .1, -Math.sin(a) * .26); g.add(tip) }
    g.visible = false; scene.add(g); return g;
  });

  // ---------------- Particelle ----------------
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.12, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 260), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh);
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 240), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  v.dm = dm; v.col = col;

  let resize = () => { let w = v.world.clientWidth, h = v.world.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < .9 ? 72 : 60; camera.updateProjectionMatrix() };
  v.ro = new ResizeObserver(resize); v.ro.observe(v.world); resize();
  v.ready = true;
  decorate(v, T);
}
// Modelli 3D veri (Quaternius, CC0), superfici con rilievo, erba al vento e luce HDR: arrivano dopo la scena base.
function decorate(v, T) {
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    let scene = v.scene, tx = v.tx;
    X.useEnvironment(T, v.renderer, scene, 'park', .4);
    X.retexture(T, scene, tx.grass, 'grass', { bump: 1.6, normalScale: .6 });
    X.retexture(T, scene, tx.dirt, 'dirt', { bump: 2.2, normalScale: .9 });
    X.retexture(T, scene, tx.stone, 'stone', { bump: 3, normalScale: 1 });
    X.retexture(T, scene, tx.planks, 'planks', { bump: 2.5, normalScale: .8 });
    X.retexture(T, scene, tx.sand, 'sand', { bump: 1.2, normalScale: .5 });
    X.retexture(T, scene, tx.rock, 'rock', { bump: 2.5, normalScale: .9 });
    // Erba a ciuffi sui prati ai lati del percorso.
    let off = (x, z) => Math.abs(x) > halfWidth(Math.max(-343, Math.min(12, z))) + .7;
    let tufts = [];
    for (let [z0, z1, n] of [[12, -46, MOBILE ? 1100 : 3200], [-46, -80, MOBILE ? 700 : 2000], [-300, -344, MOBILE ? 600 : 1600]]) {
      let g = X.makeGrass(T, { count: n, rMin: 0, rMax: 1, seed: 3 + tufts.length, height: .45, blades: MOBILE ? 3 : 5 });
      // makeGrass lavora su un anello: qui ricalcolo le posizioni sulla fascia rettangolare.
      let m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(), up = new T.Vector3(0, 1, 0), k = 0;
      for (let pt of X.scatterPoints(11 + z0, n, R => ({ x: (R() < .5 ? -1 : 1) * (6 + R() * 16), z: z0 + (z1 - z0) * R(), r: R() }), off)) {
        let y = refY(pt.z) - .02, h = .42 * (.6 + pt.r * .8); q.setFromAxisAngle(up, pt.r * 40); p.set(pt.x, y, pt.z); sc.set(h, h, h); m.compose(p, q, sc); g.setMatrixAt(k++, m);
      }
      g.count = k; g.instanceMatrix.needsUpdate = true; g.computeBoundingSphere(); tufts.push(g); scene.add(g);
    }
    v.grass = tufts;
    X.loadKit('./models/kit-forest.glb').then(kit => {
      if (view !== v) return;
      // Alberi veri al posto dei coni vicino al percorso (quelli lontani restano, nella nebbia).
      let { trunk, crown } = v.oldTrees, m = new T.Matrix4(), pos = new T.Vector3(), qq = new T.Quaternion(), sc = new T.Vector3(), specs = {}, names = ['CommonTree_1', 'CommonTree_2', 'PineTree_1', 'CommonTree_4', 'BirchTree_1', 'PineTree_3', 'CommonTree_3', 'Willow_1'];
      let near = [], keep = [];
      for (let i = 0; i < trunk.count; i++) { trunk.getMatrixAt(i, m); m.decompose(pos, qq, sc); (Math.abs(pos.x) < (MOBILE ? 22 : 30) ? near : keep).push(i) }
      for (let i of near) { trunk.getMatrixAt(i, m); m.decompose(pos, qq, sc); let k = sc.x, nm = names[i % names.length]; (specs[nm] ||= []).push({ x: pos.x, y: pos.y - k, z: pos.z, s: k * 2.3, ry: i * 1.7 }) }
      // I coni vicini spariscono: li sposto sotto terra.
      let hide = new T.Matrix4().makeScale(0, 0, 0);
      for (let i of near) { trunk.setMatrixAt(i, hide); crown.setMatrixAt(i * 2, hide); crown.setMatrixAt(i * 2 + 1, hide) }
      trunk.instanceMatrix.needsUpdate = crown.instanceMatrix.needsUpdate = true;
      // Fiori, cespugli e piante al posto delle palline colorate.
      let fl = v.oldFlowers, fnames = ['Flowers', 'Plant_1', 'Flowers', 'Bush_1', 'Plant_3', 'Flowers', 'Bush_2', 'BushBerries_1'];
      for (let i = 0; i < fl.count; i++) { fl.getMatrixAt(i, m); m.decompose(pos, qq, sc); let nm = fnames[i % fnames.length], big = /Bush/.test(nm); if (big && i % 3) continue; (specs[nm] ||= []).push({ x: pos.x, y: pos.y - .1, z: pos.z, s: big ? .9 : 1.1, ry: i * 2.1 }) }
      fl.visible = false;
      // Sassi con muschio, ceppi e tronchi caduti sparsi sui prati.
      let props = X.scatterPoints(77, MOBILE ? 16 : 30, R => ({ x: (R() < .5 ? -1 : 1) * (9 + R() * 14), z: 10 - R() * 90, r: R() }), off);
      props.forEach((pt, i) => { let nm = ['Rock_Moss_1', 'Rock_Moss_3', 'Rock_3', 'TreeStump', 'WoodLog', 'Rock_5'][i % 6]; (specs[nm] ||= []).push({ x: pt.x, y: refY(pt.z), z: pt.z, s: /Rock/.test(nm) ? 1.6 + pt.r * 1.6 : 1.2, ry: pt.r * 9 }) });
      scene.add(X.placeKit(T, kit, specs, { shadow: !MOBILE }));
    }).catch(e => console.warn('Tronchi: modelli non caricati', e));
  }).catch(e => console.warn('Tronchi: dettagli 3D non caricati', e));
}

// ---------------------------------------------------------------------------------------------
// Personaggi
// ---------------------------------------------------------------------------------------------
function makeRunner(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42, metalness: .05 }), dm = new T.MeshStandardMaterial({ color: dark, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  part(new T.CapsuleGeometry(.34, .46, 6, 14), cm, 0, 1.02, 0);
  let belly = part(new T.SphereGeometry(.27, 14, 10), lm, 0, .95, -.14); belly.scale.set(1, 1.15, .7);
  part(new T.CylinderGeometry(.36, .36, .1, 16), dm, 0, .76, 0);
  let head = new T.Group(); head.position.set(0, 1.66, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .05, .02, head); cap.rotation.x = -.18;
  let brim = part(new T.CylinderGeometry(.3, .3, .05, 16, 1, false, 0, Math.PI), dm, 0, .07, -.22, head); brim.rotation.y = Math.PI / 2; brim.scale.z = 1.3;
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.06, 10, 8), black, s * .12, -.02, -.3, head); part(new T.SphereGeometry(.022, 6, 6), white, s * .12 + .02, .01, -.355, head); let ch = part(new T.SphereGeometry(.05, 8, 6), new T.MeshBasicMaterial({ color: '#ff9b9b', transparent: true, opacity: .6 }), s * .21, -.11, -.25, head); ch.scale.z = .4 }
  let mouth = part(new T.TorusGeometry(.06, .015, 6, 12, Math.PI), black, 0, -.13, -.31, head); mouth.rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.1, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .14, end.parameters?.depth ? -.06 : 0, piv); return piv };
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.11, 10, 8), skin), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.11, 10, 8), skin);
  let legL = limb(-.17, .72, .32, dm, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dm, new T.BoxGeometry(.22, .14, .34), lm);
  let stars = new T.Group(); stars.position.y = 2.2; rig.add(stars);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.11, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .42, 0, Math.sin(i * 2.1) * .42); stars.add(st) }
  stars.visible = false;
  let ring = new T.Mesh(new T.RingGeometry(.55, .7, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .75, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .04; g.add(ring);
  // Effetti degli oggetti: scudo, blocco di ghiaccio, raggio laser, braccio allungabile, scarpe luminose.
  let shield = new T.Mesh(new T.SphereGeometry(1.15, 24, 16), new T.MeshBasicMaterial({ color: '#6ff0ff', transparent: true, opacity: .28, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending })); shield.position.y = 1.05; shield.visible = false; g.add(shield);
  let ice = new T.Mesh(new T.BoxGeometry(1.25, 2.3, 1.25), new T.MeshStandardMaterial({ color: '#bfefff', transparent: true, opacity: .5, roughness: .05, metalness: .2, emissive: '#3aa8ff', emissiveIntensity: .35, depthWrite: false })); ice.position.y = 1.1; ice.visible = false; g.add(ice);
  let beam = new T.Group(); beam.visible = false; v.scene.add(beam);
  let core = new T.Mesh(new T.CylinderGeometry(.32, .32, LASER_LEN, 12), new T.MeshBasicMaterial({ color: '#ffe6f6', toneMapped: false })); core.rotation.x = Math.PI / 2; core.position.z = -LASER_LEN / 2; beam.add(core);
  let glow = new T.Mesh(new T.CylinderGeometry(LASER_HW, LASER_HW, LASER_LEN, 20, 1, true), new T.MeshBasicMaterial({ color: '#ff1f8f', transparent: true, opacity: .55, toneMapped: false, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); glow.rotation.x = Math.PI / 2; glow.position.z = -LASER_LEN / 2; beam.add(glow);
  let floorBeam = new T.Mesh(new T.PlaneGeometry(LASER_HW * 2, LASER_LEN), new T.MeshBasicMaterial({ color: '#ff4fb0', transparent: true, opacity: .35, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending })); floorBeam.rotation.x = -Math.PI / 2; floorBeam.position.set(0, -1.1, -LASER_LEN / 2); beam.add(floorBeam);
  let orb = new T.Mesh(new T.SphereGeometry(.32, 16, 12), new T.MeshBasicMaterial({ color: '#ff7ad0', toneMapped: false })); orb.position.set(0, 1.15, -.55); orb.visible = false; g.add(orb);
  let stretch = new T.Mesh(new T.CylinderGeometry(.09, .09, 1, 8), cm); stretch.visible = false; v.scene.add(stretch);
  let hand = new T.Mesh(new T.SphereGeometry(.2, 10, 8), skin); stretch.add(hand); hand.position.y = .5;
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { hide: [cap, brim] });
  v.scene.add(g);
  // Etichetta: ritratto del personaggio scelto sopra il nome.
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'lr2-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'lr2-pic'; pic.textContent = ch?.icon || '🏃';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'lr2-label' + (mine ? ' me' : ''); label.textContent = v.r.players[id]?.name || 'Concorrente';
  tagEl.append(pic, label); v.world.querySelector('#lr2-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, stars, ring, label, tagEl, shield, ice, beam, core, glow, orb, stretch, yaw: 0, phase: 0, x: 0, y: 0, z: 0, init: false, pop: 1 };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1) {
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 250; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color }) }
}
function confetti(v, x, y, z, n) {
  let L = v.confetti.list; for (let i = 0; i < n && L.length < 235; i++)L.push({ x: x + (Math.random() - .5) * 14, y: y + Math.random() * 2, z: z + (Math.random() - .5) * 2, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
}
function updateParticles(v, dt) {
  let { mesh, list } = v.pfx, dm = v.dm, col = v.col, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let C = v.confetti; n = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.6, p.vy - 6 * dt); p.x += (p.vx + Math.sin(p.life * 3) * .6) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 5; p.ry += dt * 3 }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(1); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now();
  sampleInput(v); flush(v);
  let recap = m.stage === 'logRaceRecap';
  if (recap && !v.concluded) { v.concluded = true; showConclusion(v, m.revealRows || []) }
  let simNow = recap ? Math.min(m.revealAt || now, m.deadline) : Math.min(now, m.deadline);
  let s = v.sim = logsSim(r, simNow, ctx.uid, v.pending);
  hud(v, s, now);
  if (!v.ready) return;
  let T = v.T, tsv = (simNow - m.startsAt) / 1000, alpha = clamp((simNow - m.startsAt) / DT - s.tick, 0, 1), wt = performance.now() / 1000;
  // Ostacoli
  let u = dmod(tsv, ROLL.P);
  v.rollLogs.forEach((o, j) => { let zl = ROLL.zTop + ROLL.v * (u + j * ROLL.P); o.visible = zl <= ROLL.zBot + .4 && zl >= ROLL.zTop - .1; o.position.set(0, refY(zl) + ROLL.r, zl); o.rotation.set((zl - ROLL.zTop) / ROLL.r, 0, Math.PI / 2) });
  SWEEPERS.forEach((sw, i) => v.arms[i].rotation.y = -(sw.a0 + sw.w * tsv));
  for (let { o, lx } of v.riverLogs) { let cv = RIVER.find(q => q[0] === lx)[1]; o.rotation.set(Math.PI / 2, -cv / .95 * tsv, 0) }
  HAMMERS.forEach((h, i) => v.hammers[i].rotation.z = HAM.A * dsin(h.w * tsv + h.ph));
  BOULDERS.forEach((b, i) => { let ub = dmod(tsv + b.ph, b.P); v.boulders[i].forEach((o, j) => { let zb = BOUL.zTop + BOUL.v * (ub + j * b.P); o.visible = zb <= BOUL.zBot; o.position.set(b.x, refY(zb) + BOUL.r, zb); o.rotation.set((zb - BOUL.zTop) / BOUL.r, 0, 0) }) });
  PLATS.forEach((p, k) => v.plats[k].forEach((g, j) => g.position.x = platX(p, j ? 1 : -1, tsv)));
  v.water.material.uniforms.time.value = wt; v.mist?.forEach((o, i) => { o.material.map.offset.x = wt * (.006 + i * .004) }); v.sky.material.uniforms.time.value = wt; if (v.grass) for (let g of v.grass) g.userData.time.value = wt; v.fall.offset.y = -wt * 1.6; if (v.wheel) v.wheel.rotation.x = -wt * .8;
  if (v.lava) v.lava.material.uniforms.time.value = wt;
  v.gears?.forEach(g => g.g.rotation.z = wt * g.sp * g.dir);
  v.pistons?.forEach(o => { let e = pistonOut(o.k, tsv), f = pistonFace(o.k, e), hx = f + o.k.side * .25, wall = o.base - o.k.side * 1.15, len = Math.max(.05, Math.abs(wall - hx)); o.head.position.x = hx; o.rod.position.x = (wall + hx) / 2; o.rod.scale.y = len; let warn = dmod(tsv / PIST.P + o.k.ph, 1); o.lamp.material.emissiveIntensity = warn > .82 ? 3 : e > 0 ? 1.2 : .1 });
  // Concorrenti
  let me = s.players.find(p => p.id === ctx.uid), focus = spectating(v, s) ? spectTarget(v, s) : me && !r.players[ctx.uid]?.cpu ? me : [...s.players].sort((a, b) => (b.finish ? 1e9 - b.finish : 0) - (a.finish ? 1e9 - a.finish : 0) || a.z - b.z)[0];
  let W = v.world.clientWidth, Hh = v.world.clientHeight, cam = v.camera, vec = v.tmp || (v.tmp = new T.Vector3());
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) { k = makeRunner(v, p.id); v.runners.set(p.id, k) }
    let tx = lerp(p.px, p.x, alpha), ty = lerp(p.py, p.y, alpha), tz = lerp(p.pz, p.z, alpha);
    if (!k.init || p.id === ctx.uid && !ctx.watch || Math.abs(tx - k.x) + Math.abs(tz - k.z) > 6) { k.x = tx; k.y = ty; k.z = tz; k.init = true }
    else { let q = 1 - Math.exp(-dt * 16); k.x += (tx - k.x) * q; k.y += (ty - k.y) * q; k.z += (tz - k.z) * q }
    let hidden = p.respawn > 0 && s.tick - p.fallT > 4;
    k.g.visible = !hidden; k.g.position.set(k.x, k.y, k.z);
    // Eventi: suoni, particelle e messaggi
    let seen = v.seen.get(p.id) || {}, near = Math.abs(p.z - (focus?.z ?? 0)) < 40, mine = p.id === ctx.uid;
    if (seen.landT !== undefined && p.landT !== seen.landT && near) { burst(v, k.x, k.y + .05, k.z, 6, '#f4e6cf', 2, 1.2, .45); if (mine) sfx(v, 'land') }
    if (seen.hitT !== undefined && p.hitT !== seen.hitT) { if (near) burst(v, k.x, k.y + 1.4, k.z, 14, '#ffe14a', 4, 3, .6); if (mine) { sfx(v, 'hit'); v.shake = .5; showBanner(v, { log: '🪵 Travolto dal tronco!', arm: '🌀 Colpito dal braccio!', hammer: '🔨 Martellata!', boulder: '🪨 Travolto dal masso!', piston: '⚙️ Spinto dal pistone!' }[p.hitKind] || 'Ahia!', 1100, 'bad') } }
    if (seen.fallT !== undefined && p.fallT !== seen.fallT && p.zapT !== p.fallT) { let wet = p.z <= -78 && p.z > -112, hot = p.z <= -162 && p.z > -202; if (near) burst(v, k.x, wet ? Y1 - 1.1 : k.y, k.z, wet || hot ? 26 : 10, wet ? '#bff3ff' : hot ? '#ff8a2a' : '#c8b8ff', wet || hot ? 3 : 2, wet || hot ? 6 : 2, .8, 1.3); if (mine) { sfx(v, wet ? 'splash' : 'hit'); showBanner(v, wet ? '💦 Splash! Riparti dal checkpoint' : hot ? '🔥 Giù nella lava! Riparti dal checkpoint' : '😵 Sei caduto! Riparti dal checkpoint', 1500, 'bad') } }
    if (seen.respawn > 0 && p.respawn === 0) { k.pop = 0; if (near) burst(v, k.x, k.y + .8, k.z, 12, '#ffffff', 2.5, 2, .5) }
    if (seen.grabAt !== undefined && p.grabAt !== seen.grabAt) { let q = s.players[p.grab], arm = p.armGrab; if (near) sfx(v, arm ? 'stretch' : 'grab'); if (mine && q) showBanner(v, (arm ? '🦾 Braccia allungabili! Hai preso ' : '💪 Hai afferrato ') + (r.players[q.id]?.name || 'un avversario') + '!', 1100, 'good'); if (q?.id === ctx.uid) showBanner(v, (arm ? '🦾 ' : '😱 ') + (r.players[p.id]?.name || 'Qualcuno') + (arm ? ' ti ha preso con le braccia allungabili!' : ' ti ha afferrato!'), 1300, 'bad') }
    let pname = r.players[p.id]?.name || 'Qualcuno';
    if (seen.boxT !== undefined && p.boxT !== seen.boxT) { if (near) burst(v, k.x, k.y + 1.3, k.z, 16, ['#ffe37a', '#ff9de2', '#7fd8ff'][p.boxT % 3], 3.5, 3, .6); if (mine) sfx(v, 'box') }
    if (mine && p.item && s.tick >= p.itemAt && v.announced !== p.itemAt && p.boxT > 0) { v.announced = p.itemAt; let it = LOG_ITEMS[p.item]; sfx(v, 'item'); showBanner(v, it.icon + ' ' + it.name + (p.item === 7 ? ' ×3' : '') + '! · ' + it.tip, 2200, 'good') }
    if (seen.useT !== undefined && p.useT !== seen.useT) {
      let kind = p.useKind;
      if (kind === 1) { if (near) sfx(v, 'boost'); if (mine) showBanner(v, '👟 Turbo!', 800, 'good') }
      if (kind === 3 && near) sfx(v, 'laser');
      if (kind === 4) { if (near) sfx(v, 'shield'); if (mine) showBanner(v, '🛡️ Scudo attivo per 10 secondi!', 1200, 'good') }
      if ((kind === 5 || kind === 7) && near) sfx(v, 'banana');
      if (kind === 6) { sfx(v, 'freeze'); showBanner(v, mine ? '⏸️ Hai fermato il tempo!' : '⏸️ ' + pname + ' ha fermato il tempo!', 1700, mine ? 'good' : 'bad') }
    }
    if (mine && seen.missT !== undefined && p.missT !== seen.missT) { sfx(v, 'miss'); showBanner(v, '🦾 Nessuno a portata delle braccia!', 1000, 'bad') }
    if (seen.zapT !== undefined && p.zapT !== seen.zapT) {
      let by = s.players[p.zapBy], byName = by ? r.players[by.id]?.name || 'Qualcuno' : 'Qualcuno';
      if (near) { burst(v, k.x, k.y + 1, k.z, 26, '#ff5ac8', 5, 4, .7, 1.2); sfx(v, 'zap') }
      if (mine) { v.shake = .6; showBanner(v, '🔆 ' + byName + ' ti ha colpito col laser! Riparti dal checkpoint', 1800, 'bad') }
      else if (by?.id === ctx.uid) showBanner(v, '🔆 Hai colpito ' + pname + '!', 1200, 'good');
    }
    if (seen.slipT !== undefined && p.slipT !== seen.slipT) { if (near) { burst(v, k.x, k.y + .3, k.z, 10, '#ffd93a', 3, 2, .5); sfx(v, 'slip') } if (mine) showBanner(v, '🍌 Sei scivolato su una banana!', 1400, 'bad') }
    if (seen.throwT !== undefined && p.throwT !== seen.throwT) { if (near) { sfx(v, 'throw'); burst(v, k.x, k.y + 1, k.z, 10, '#ffffff', 3, 2, .5) } }
    if (seen.finish !== undefined && !seen.finish && p.finish) { confetti(v, 0, Y2 + 6, FIN_Z, mine ? 140 : 40); if (mine) { sfx(v, 'finish'); let pos = s.players.filter(q => q.finish && q.finish <= p.finish).length; showBanner(v, '🏁 TRAGUARDO! ' + fmt(p.finish) + ' · ' + pos + '°', 3500, 'good') } }
    if (mine && seen.zone !== undefined && zoneAt(p.z) > seen.zone) { let zn = ZONES[zoneAt(p.z)]; showBanner(v, zn.icon + ' ' + zn.name, 1500); sfx(v, 'zone') }
    v.seen.set(p.id, { landT: p.landT, hitT: p.hitT, fallT: p.fallT, respawn: p.respawn, grabAt: p.grabAt, throwT: p.throwT, finish: p.finish, zone: mine ? Math.max(seen.zone ?? 0, zoneAt(p.z)) : 0, boxT: p.boxT, useT: p.useT, missT: p.missT, zapT: p.zapT, slipT: p.slipT });
    // Animazione
    let hv = Math.sqrt(p.vx * p.vx + p.vz * p.vz), moving = hv > .6;
    if (p.grab >= 0) { let q = s.players[p.grab]; if (q) k.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)) }
    else if (moving && p.stun <= 0) k.yaw += angDiff(Math.atan2(-p.vx, -p.vz), k.yaw) * (1 - Math.exp(-dt * 12));
    k.rig.rotation.set(0, 0, 0); k.g.rotation.y = k.yaw;
    k.phase += dt * (3 + hv * 1.6); let sw = Math.sin(k.phase) * Math.min(1, hv / 5) * .95;
    let aL = -sw * .8, aR = sw * .8, lL = sw, lR = -sw;
    if (!p.ground && p.held < 0) { lL = -.9; lR = .4; aL = aR = -2.4 + Math.sin(wt * 18) * .15 }
    if (p.stun > 0 && p.held < 0) { k.rig.rotation.y = wt * 14; k.rig.rotation.z = Math.sin(wt * 9) * .25; aL = -1.2; aR = 1.2 - 2.4 }
    if (p.grab >= 0) { aL = aR = -2.6; k.rig.rotation.x = -.15; lL = .3; lR = -.2 }
    if (p.held >= 0) { aL = -2.8 + Math.sin(wt * 25) * .6; aR = -2.8 - Math.sin(wt * 25) * .6; lL = Math.sin(wt * 22) * .8; lR = -lL; k.rig.rotation.z = Math.sin(wt * 12) * .3 }
    if (p.throwT > 0 && s.tick - p.throwT < 16 && !p.ground) { k.rig.rotation.x = (s.tick - p.throwT + alpha) * .45 }
    if (p.finish && p.ground) { k.rig.position.y = Math.abs(Math.sin(wt * 5 + p.i)) * .45; aL = aR = -2.9 + Math.sin(wt * 10 + p.i) * .2 } else k.rig.position.y = 0;
    // Banana: gira su se stesso, cade a terra e poi si rialza.
    let se = s.tick - p.slipT + alpha;
    if (p.stun > 0 && p.held < 0 && se >= 0 && se < BANANA_SLIP) {
      if (se < 12) { k.rig.rotation.set(-se / 12 * .4, se * 1.1, 0); aL = -2.6; aR = -.4; lL = -.8; lR = .6 }
      else { let up = clamp((BANANA_SLIP - se) / 6, 0, 1), down = clamp((se - 12) / 3, 0, 1) * up; k.rig.rotation.set(down * 1.45, 0, 0); k.rig.position.y = down * .25; aL = aR = -2.9 * down; lL = lR = .2; k.stars.position.y = 2.2 - down * 1.6 }
    } else k.stars.position.y = 2.2;
    if (p.frozen > 0) { aL = aR = -1.2; lL = .5; lR = -.5; k.rig.rotation.set(0, 0, 0) }
    // Oggetti attivi
    k.shield.visible = p.shield > 0 && !(p.shield < 40 && Math.floor(wt * 8) % 2); if (k.shield.visible) { let sp = 1 + Math.sin(wt * 6) * .04; k.shield.scale.setScalar(sp); k.shield.rotation.y = wt * 1.5 }
    k.ice.visible = p.frozen > 0;
    let las = p.laser > 0 && !p.finish && p.respawn <= 0, warm = LASER_T - p.laser < LASER_WARM;
    k.orb.visible = las; k.beam.visible = las && !warm && k.g.visible;
    if (las) { k.orb.scale.setScalar(.8 + Math.sin(wt * 30) * .2); }
    if (k.beam.visible) { k.beam.position.set(k.x, k.y + 1.15, k.z - .5); let fl = 1 + Math.sin(wt * 40) * .12; k.glow.scale.set(fl, 1, fl); k.core.scale.set(fl, 1, fl); k.glow.material.opacity = .5 + Math.sin(wt * 25) * .1; if (Math.random() < .5) burst(v, k.x + (Math.random() - .5) * 2.4, k.y + .3 + Math.random() * 1.6, k.z - 1 - Math.random() * LASER_LEN, 1, '#ff7ad0', .5, .5, .3) }
    let armQ = p.grab >= 0 && p.armGrab ? v.runners.get(s.players[p.grab]?.id) : null;
    k.stretch.visible = !!armQ;
    if (armQ) { let ax = k.x, ay = k.y + 1.25, az = k.z, bx = armQ.x, by = armQ.y + 1.1, bz = armQ.z, dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.max(.3, Math.sqrt(dx * dx + dy * dy + dz * dz)); k.stretch.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); k.stretch.scale.set(1, len, 1); k.stretch.children[0].scale.set(1, 1 / len, 1); k.stretch.quaternion.setFromUnitVectors(v.up || (v.up = new T.Vector3(0, 1, 0)), (v.tmp2 || (v.tmp2 = new T.Vector3())).set(dx / len, dy / len, dz / len)) }
    if (p.boost > 0 && p.ground && k.g.visible && Math.random() < .7 && near) burst(v, k.x + (Math.random() - .5) * .4, k.y + .15, k.z + .3, 1, Math.random() < .5 ? '#ffb43a' : '#fff3a0', 1, 1.2, .35, .9);
    k.armL.rotation.x = aL; k.armR.rotation.x = aR; k.legL.rotation.x = lL; k.legR.rotation.x = lR;
    k.armL.rotation.z = p.grab >= 0 ? .25 : -.12; k.armR.rotation.z = p.grab >= 0 ? -.25 : .12;
    k.stars.visible = p.stun > 0 && p.held < 0; k.stars.rotation.y = wt * 6;
    k.pop = Math.min(1, k.pop + dt * 3); let sc = k.pop < 1 ? .4 + .6 * (1 - Math.pow(1 - k.pop, 3)) + Math.sin(k.pop * 9) * .08 * (1 - k.pop) : 1; k.g.scale.setScalar(sc);
    k.ring.visible = p.ground; let fy = p.ground ? 0 : Math.max(-6, (floorAt(k.x, k.z, tsv)?.[0] ?? -99) - k.y); k.ring.position.y = fy > -6 ? fy + .04 : -999;
    k.ring.material.opacity = p.immune > 0 && Math.floor(wt * 10) % 2 ? .2 : .75;
    // Etichetta con il nome
    vec.set(k.x, k.y + 2.55, k.z).project(cam);
    let visible = k.g.visible && vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1 && Math.abs(k.z - cam.position.z) < 70;
    k.tagEl.style.display = visible ? 'flex' : 'none';
    if (visible) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(Math.abs(k.z - cam.position.z) * 10)); let tag = p.finish ? ' 🏁' : p.frozen > 0 ? ' 🧊' : p.stun > 0 ? ' 💫' : p.grab >= 0 ? (p.armGrab ? ' 🦾' : ' 💪') : p.shield > 0 ? ' 🛡️' : p.boost > 0 ? ' 👟' : ''; if (k.tag !== tag) { k.tag = tag; k.label.textContent = (r.players[p.id]?.name || 'Concorrente') + tag } }
  }
  // Cubi oggetto e banane
  for (let i = 0; i < BOXES.length; i++) {
    let b = v.boxes[i], on = s.tick >= s.boxes[i];
    if (on && !b.was) b.pop = 0; b.was = on;
    b.g.visible = on; if (!on) continue;
    b.pop = Math.min(1, b.pop + dt * 2.5); let sc = b.pop < 1 ? (1 - Math.pow(1 - b.pop, 3)) * (1 + Math.sin(b.pop * 10) * .15 * (1 - b.pop)) : 1;
    b.c.scale.setScalar(sc); b.c.rotation.set(.5, wt * 1.6 + b.ph, .3); b.c.position.y = Math.sin(wt * 2.4 + b.ph) * .14;
  }
  v.banPool.forEach((g, i) => { let b = s.bananas[i]; g.visible = !!b; if (b) { g.position.set(b.x, b.y + .02, b.z); g.rotation.y = b.id * 1.7 } });
  let fz = q => v.world.querySelector(q); let frozenMe = me && me.frozen > 0, fe = fz('#lr2-freeze'); if (fe) fe.classList.toggle('on', !!frozenMe);
  updateParticles(v, dt);
  // Telecamera
  // Cambio di concorrente osservato: la telecamera salta subito sulla sua visuale.
  if (focus && v.lastFocus !== focus.id) { if (v.lastFocus !== undefined && now >= m.startsAt) v.camInit = false; v.lastFocus = focus.id }
  let pre = now < m.startsAt, tourEnd = m.startsAt - 2600, f = focus ? v.runners.get(focus.id) : null;
  let tx = f ? f.x : 0, ty = f ? f.y : 0, tz = f ? f.z : START_Z;
  let want = new T.Vector3(tx * .55, ty + 4.6, tz + 7.6), look = new T.Vector3(tx * .75, ty + 1.3, tz - 6.5);
  if (pre && now < tourEnd && m.tourAt) {
    let k = clamp((now - m.tourAt) / Math.max(1, tourEnd - m.tourAt), 0, 1), e = k * k * (3 - 2 * k), z = lerp(FIN_Z - 8, START_Z + 4, e);
    want.set(Math.sin(e * 5) * 7, refY(z) + 11 - e * 3, z + 10); look.set(0, refY(z - 14) + 1, z - 16); v.camInit = false;
  }
  if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = !pre || now >= tourEnd }
  else { let q = 1 - Math.exp(-dt * 6); cam.position.lerp(want, q); v.look.lerp(look, q * 1.3) }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .5; cam.position.y += (Math.random() - .5) * v.shake * .4 }
  cam.lookAt(v.look);
  v.sky.position.copy(cam.position);
  v.sun.position.set(tx - 30, ty + 55, tz + 25); v.sun.target.position.set(tx, ty, tz - 8);
  v.renderer.render(v.scene, cam);
}

// Chi è arrivato (o non corre) guarda la gara con la visuale di un altro concorrente.
function spectating(v, s) {
  let m = v.r.mini, me = s.players.find(p => p.id === v.ctx.uid);
  return m.stage === 'logRacePlay' && s.players.some(p => !p.finish) && (!me || !!me.finish || !!v.r.players[v.ctx.uid]?.cpu);
}
function spectTarget(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid), others = s.players.filter(p => p !== me), w = others.find(p => p.id === v.watch);
  // Se chi guardavo arriva, dopo un attimo passo al primo ancora in gara (a meno che l'abbia scelto io).
  if (!w || (w.finish && v.watchAuto && s.tick * DT - w.finish > 2500)) {
    let racing = others.filter(p => !p.finish).sort((a, b) => a.z - b.z);
    w = racing[0] || others[0]; if (w) { v.watch = w.id; v.watchAuto = true }
  }
  return w || me;
}
function specHud(v, s, on) {
  v.world.classList.toggle('spectating', on);
  if (!on) { v.world.querySelector('#lr2-spec')?.classList.remove('open'); return }
  let r = v.r, w = spectTarget(v, s), nm = v.world.querySelector('#lr2-spec-name');
  if (w && nm) { let t = (r.players[w.id]?.name || 'Concorrente') + (w.finish ? ' 🏁' : ''); if (nm.textContent !== t) nm.textContent = t; v.world.querySelector('#lr2-spec-bar').style.setProperty('--ink', v.ctx.color(w.id)) }
  let spec = v.world.querySelector('#lr2-spec'), list = v.world.querySelector('#lr2-spec-list');
  if (!spec.classList.contains('open') || !list) return;
  let rows = s.players.filter(p => p.id !== v.ctx.uid).map(p => ({ p, prog: p.finish ? 1 : clamp((START_Z - p.z) / (START_Z - FIN_Z), 0, .999) })).sort((a, b) => b.prog - a.prog);
  // L'elenco si ricostruisce solo quando cambia l'ordine, così i tocchi non vanno persi.
  let key = rows.map(x => x.p.id).join('|');
  if (v.specListKey !== key) { v.specListKey = key; list.innerHTML = rows.map(x => `<button data-id="${esc(x.p.id)}" style="--ink:${v.ctx.color(x.p.id)}"><i></i><span>${esc(r.players[x.p.id]?.name || 'Concorrente')}</span><em></em></button>`).join('') }
  for (let b of list.children) { let x = rows.find(y => y.p.id === b.dataset.id); if (!x) continue; b.classList.toggle('on', x.p.id === v.watch); let t = x.p.finish ? '🏁' : Math.round(x.prog * 100) + '%', em = b.querySelector('em'); if (em.textContent !== t) em.textContent = t }
}
function showBanner(v, text, ms, kind) {
  let b = v.world.querySelector('#lr2-banner'); if (!b) return;
  b.textContent = text; b.className = 'lr2-banner' + (kind ? ' ' + kind : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + RECAP, medal = ['🥇', '🥈', '🥉'];
  v.world.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">GARA TERMINATA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? fmt(x.time) : 'Non arrivato · ' + Math.round((x.progress || 0) * 100) + '%'}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.world.append(el); sfx(v, 'finish');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

function hud(v, s, now) {
  let r = v.r, ctx = v.ctx, m = r.mini, q = sel => v.world.closest('.lr2-wrap')?.querySelector(sel) || v.world.querySelector(sel);
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let me = s.players.find(p => p.id === ctx.uid), started = now >= m.startsAt, spect = started && spectating(v, s);
  specHud(v, s, spect);
  // Da spettatore posizione, zona e percorso sono quelli del concorrente osservato.
  let who = spect ? spectTarget(v, s) : me;
  set('#lr2-clock', me?.finish ? fmt(me.finish) : fmt(started ? Math.min(LOG_RACE_MS, now - m.startsAt) : 0));
  set('#lr2-note', m.stage === 'logRaceRecap' ? 'GARA CONCLUSA' : me?.finish ? 'ARRIVATO!' : started ? 'IN GARA' : 'PARTENZA TRA ' + Math.max(0, Math.ceil((m.startsAt - now) / 1000)) + ' s');
  // Conto alla rovescia e tour del percorso
  let cnt = q('#lr2-count'), left = (m.startsAt - now) / 1000;
  if (cnt) { let show = left > -.8 && left <= 3.2; cnt.style.display = show ? 'grid' : 'none'; let txt = left > 0 ? String(Math.ceil(left)) : 'VIA!'; let sp = cnt.querySelector('span'); if (sp.textContent !== txt) { sp.textContent = txt; if (show) sfx(v, left > 0 ? 'count' : 'go') } }
  let tour = q('#lr2-tour'); if (tour) tour.style.display = left > 3.2 ? 'block' : 'none';
  let rows = s.players.map(p => ({ p, prog: p.finish ? 1 : clamp((START_Z - p.z) / (START_Z - FIN_Z), 0, .999) })).sort((a, b) => (a.p.finish && b.p.finish) ? a.p.finish - b.p.finish : a.p.finish ? -1 : b.p.finish ? 1 : b.prog - a.prog);
  if (who && who !== me) { set('#lr2-pos', (rows.findIndex(x => x.p === who) + 1) + '°'); set('#lr2-pct', Math.round((who.finish ? 1 : clamp((START_Z - who.z) / (START_Z - FIN_Z), 0, 1)) * 100) + '%'); let zi = zoneAt(who.z), zn = ZONES[zi]; set('#lr2-zicon', zn.icon); set('#lr2-zname', zn.name); set('#lr2-znum', 'ZONA ' + (zi + 1) + '/' + ZONES.length) }
  else if (me) {
    set('#lr2-pos', (rows.findIndex(x => x.p === me) + 1) + '°'); set('#lr2-pct', Math.round((me.finish ? 1 : clamp((START_Z - me.z) / (START_Z - FIN_Z), 0, 1)) * 100) + '%');
    let zi = zoneAt(me.z), zn = ZONES[zi]; set('#lr2-zicon', zn.icon); set('#lr2-zname', zn.name); set('#lr2-znum', 'ZONA ' + (zi + 1) + '/' + ZONES.length);
    let sb = q('#lr2-shove'), cdEl = q('#lr2-cd');
    if (sb) { let cdp = me.cd > 0 ? me.cd / SHOVE_CD * 100 : 0; cdEl.style.setProperty('--cd', cdp + '%'); sb.disabled = !racing(v) || !!me.finish; sb.classList.toggle('ready', me.cd <= 0) }
    let hint = q('#lr2-hint'), canShove = racing(v) && me.cd <= 0 && !me.finish && me.grab < 0 && me.held < 0 && nearest(s, me);
    if (hint) { hint.style.display = canShove ? 'block' : 'none'; hint.textContent = MOBILE ? '💪 Premi SPINTONA!' : '💪 Premi E per spintonare!' }
    // Casella oggetto: roulette, icona e numero di banane.
    let ib = q('#lr2-item');
    if (ib) {
      let spin = me.item && s.tick < me.itemAt, ic = !me.item ? '🎁' : spin ? LOG_ITEMS[1 + Math.floor(now / 90) % 7].icon : LOG_ITEMS[me.item].icon;
      set('#lr2-item-ic', ic);
      let cls = 'lr2-item' + (!me.item ? ' empty' : spin ? ' spin' : ' ready');
      if (ib.className !== cls) ib.className = cls;
      let n = q('#lr2-item-n'), cnt = me.item === 7 && !spin ? String(me.itemN) : ''; if (n.textContent !== cnt) { n.textContent = cnt; n.style.display = cnt ? 'grid' : 'none' }
      let lab = me.item && !spin ? LOG_ITEMS[me.item].name : 'Usa oggetto'; if (ib.getAttribute('aria-label') !== lab) { ib.setAttribute('aria-label', lab); ib.title = me.item && !spin ? LOG_ITEMS[me.item].name + ': ' + LOG_ITEMS[me.item].tip : 'Passa attraverso un cubo ? per trovare un oggetto' }
    }
  }
  if (now - v.hudAt > 140) {
    v.hudAt = now;
    let track = q('#lr2-track');
    if (track) {
      if (!v.dots) { v.dots = new Map(); for (let p of s.players) { let d = document.createElement('i'); d.style.setProperty('--ink', ctx.color(p.id)); if (p.id === ctx.uid) d.className = 'me'; d.title = r.players[p.id]?.name || ''; track.append(d); v.dots.set(p.id, d) } }
      for (let x of rows) { let d = v.dots.get(x.p.id); if (d) d.style.left = (x.prog * 100) + '%' }
    }
    let root = q('#lr2-ranks');
    if (root) {
      let html = rows.map((x, i) => `<div class="lr2-rank ${x.p.id === ctx.uid ? 'me' : ''}"><div class="lr2-rank-top"><span class="lr2-dot" style="--ink:${ctx.color(x.p.id)}"></span><b>${i + 1}° · ${esc(r.players[x.p.id]?.name || 'Concorrente')}${x.p.id === ctx.uid ? ' (tu)' : ''}</b><small>${x.p.item && s.tick >= x.p.itemAt ? '<i class="lr2-ri" title="' + LOG_ITEMS[x.p.item].name + '">' + LOG_ITEMS[x.p.item].icon + '</i> ' : ''}${x.p.finish ? '🏁 ' + fmt(x.p.finish) : ZONES[zoneAt(x.p.z)].icon + ' ' + Math.round(x.prog * 100) + '%'}</small></div><div class="lr2-bar"><i style="width:${x.prog * 100}%"></i></div></div>`).join('');
      if (root._h !== html) { root._h = html; root.innerHTML = html }
    }
  }
}
