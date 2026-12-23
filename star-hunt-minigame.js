// Star Party · Caccia alle stelle — un'isoletta 3D aperta, con la stessa grafica, gli stessi movimenti
// e la stessa visuale di Tronchi Rotanti. Una stella cadente si frantuma sulla fontana della piazza e
// le stelline finiscono in giro per l'isola: tetti, grotta, collina del faro, spiaggia e molo.
// Chi ne raccoglie di più in 60 secondi vince. Spintonare un avversario gli fa cadere delle stelle.
// Come in Tronchi Rotanti ogni dispositivo riceve i comandi di tutti (tick + maschera) e simula la
// stessa identica partita in modo deterministico.
import { bindPad } from './touch-pad.js?v=3';
export const STARHUNT_MS = 60000;
export const STARHUNT_DT = 50;
const DT = STARHUNT_DT, TICKS = STARHUNT_MS / DT, SUB = 2, SDT = DT / 1000 / SUB;
const GRAV = 26, JUMP_V = 9.6, RUN = 7.4, R = .42, H = 1.7, STEP = .45;
export const STARHUNT_INTRO = 12500;
const INTRO_ONLINE = 2000, GRACE = 4000, RECAP = 7000;
const SHOVE_RANGE = 1.8, SHOVE_HOLD = 14, SHOVE_CD = 100, SHOVE_IMMUNE = 50;
const RAIN_TICKS = 300, RAIN_AT = TICKS - RAIN_TICKS;           // ultimi 15 secondi: pioggia di stelle
const STAR_PICK = .95, STAR_RESPAWN = 30, DROP_LIFE = 180, DROP_ARM = 12, DROP_MAX = 40, FALL_RESPAWN = 20;
// Momenti dell'introduzione (ms dall'inizio): giro dell'isola, il guardiano vede la stella, schianto, stelline in volo.
const I_KEEPER = 3200, I_COMET = 4300, I_IMPACT = 6300, I_SPREAD = 6300, I_SPREAD_END = 8900, I_FOLLOW = 9200;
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
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
// 16 direzioni (0 = verso il faro = -Z), in senso orario visto dall'alto.
const S1 = .3826834323650898, C1 = .9238795325112867, S2 = .7071067811865476;
const DIRS = [[0, -1], [S1, -C1], [S2, -S2], [C1, -S1], [1, 0], [C1, S1], [S2, S2], [S1, C1], [0, 1], [-S1, C1], [-S2, S2], [-C1, S1], [-1, 0], [-C1, -S1], [-S2, -S2], [-S1, -C1]];
const SPEEDS = [0, .4, .7, 1];
// Maschera: bit 0-3 direzione, bit 4-5 intensità, bit 6 salto, bit 7 spintona.
export const starhuntValidMask = m => Number.isInteger(m) && m >= 0 && m <= 255;
function maskFor(vx, vz, jump, shove) {
  let len = Math.sqrt(vx * vx + vz * vz), lvl = len >= RUN * .85 ? 3 : len >= RUN * .55 ? 2 : len >= RUN * .18 ? 1 : 0, best = 0, bd = -9;
  if (lvl) for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * vx + DIRS[i][1] * vz; if (d > bd) { bd = d; best = i } }
  return (lvl ? best | lvl << 4 : 0) | (jump ? 64 : 0) | (shove ? 128 : 0);
}

// ---------------------------------------------------------------------------------------------
// L'isoletta (in metri; il faro è a nord = -Z, la spiaggia a sud = +Z)
// ---------------------------------------------------------------------------------------------
// Terra emersa: unione di cerchi [x, z, raggio]. Fuori si cade in mare.
const LAND = [[0, 0, 24], [0, -19, 13], [17, -4, 11.5], [-15, -1, 12], [-9, 14, 10], [9, 15, 11]];
// Collina del faro (morbida, si sale camminando).
const HILLS = [{ x: 0, z: -19, r0: 4.2, r1: 10.5, h: 3.6 }, { x: -9, z: 15.5, r0: .8, r1: 4.2, h: .9 }];
// Volumi solidi: blocchi [x0,x1,z0,z1,fondo,cima], cilindri {x,z,r,b,t}, rampe (cima che sale lungo un asse).
const BOXES = [
  // Grotta dei cristalli: due pareti di roccia e il tetto (si passa sotto, si cammina sopra).
  { x0: 12.5, x1: 21.5, z0: -7.4, z1: -6, b: -9, t: 3, k: 'cave' },
  { x0: 12.5, x1: 21.5, z0: -2, z1: -.6, b: -9, t: 3, k: 'cave' },
  { x0: 12.5, x1: 21.5, z0: -6, z1: -2, b: 2.3, t: 3, k: 'roof' },
  // Casette bianche con il tetto piatto.
  { x0: -21, x1: -15.6, z0: -6.2, z1: -.5, b: -9, t: 2.8, k: 'houseA' },
  { x0: -14.2, x1: -9.6, z0: 7.6, z1: 12, b: -9, t: 2.2, k: 'houseB' },
  // Casse accanto alla casetta piccola e casse al molo.
  { x0: -9.6, x1: -8.4, z0: 10.6, z1: 11.8, b: -9, t: 1.1, k: 'crate' },
  { x0: 3.4, x1: 4.6, z0: 20.2, z1: 21.4, b: -9, t: 1.1, k: 'crate' },
  // Molo di legno sul mare.
  { x0: 5.6, x1: 8, z0: 21, z1: 34.5, b: -9, t: .35, k: 'dock' },
  // Panchine della piazza (ci si sale con un saltello).
  { x0: -6.6, x1: -5.6, z0: -1.4, z1: 1.4, b: -9, t: .55, k: 'bench' },
  { x0: 5.6, x1: 6.6, z0: -1.4, z1: 1.4, b: -9, t: .55, k: 'bench' }
];
const CYLS = [
  { x: 0, z: -19, r: 1.65, b: -9, t: 13, k: 'light' },         // faro
  { x: 0, z: 0, r: 1.75, b: -9, t: .75, k: 'basin' },          // vasca della fontana
  { x: 0, z: 0, r: .5, b: -9, t: 1.6, k: 'column' },           // colonna della fontana
  { x: -5.5, z: -10.5, r: 1.05, b: -9, t: .95, k: 'rock' }, { x: 8.5, z: -12.5, r: 1.25, b: -9, t: 1.35, k: 'rock' }, { x: 13, z: 8.5, r: .95, b: -9, t: .8, k: 'rock' }, { x: -19, z: 6.5, r: 1.1, b: -9, t: 1.2, k: 'rock' },
  { x: -3.5, z: 19, r: .32, b: -9, t: 7, k: 'palm' }, { x: 12.5, z: 19.5, r: .32, b: -9, t: 7, k: 'palm' }, { x: 2, z: 13.5, r: .32, b: -9, t: 7, k: 'palm' }, { x: -14, z: 15.5, r: .32, b: -9, t: 7, k: 'palm' }, { x: 16, z: 13, r: .32, b: -9, t: 7, k: 'palm' },
  { x: -10, z: -14, r: .4, b: -9, t: 6, k: 'tree' }, { x: 9.5, z: -18, r: .4, b: -9, t: 6, k: 'tree' }, { x: -22, z: -9, r: .4, b: -9, t: 6, k: 'tree' }, { x: 22.5, z: 4, r: .4, b: -9, t: 6, k: 'tree' }
];
const RAMPS = [
  { x0: 21.5, x1: 26, z0: -6, z1: -2, ax: 'x', c0: 26, c1: 21.5, h0: 0, h1: 3 },        // scalinata di roccia sul tetto della grotta
  { x0: -17.6, x1: -15.6, z0: -.5, z1: 4.4, ax: 'z', c0: 4.4, c1: -.5, h0: 0, h1: 2.8 }  // scala di legno della casetta grande
];
const SPAWN_R = 4.3;
function spawnSlot(i) { let d = DIRS[(i * 2 + (i >= 8 ? 1 : 0)) % 16]; return [d[0] * SPAWN_R, d[1] * SPAWN_R] }
// Zone (solo per l'interfaccia).
const AREAS = [
  { name: 'Piazza della fontana', icon: '⛲' }, { name: 'Collina del faro', icon: '🗼' }, { name: 'Grotta dei cristalli', icon: '💎' },
  { name: 'Casette bianche', icon: '🏠' }, { name: 'Spiaggia delle palme', icon: '🌴' }, { name: 'Molo', icon: '⚓' }, { name: 'In mare!', icon: '🌊' }
];
function areaAt(x, z) {
  if (x > 5.4 && x < 8.2 && z > 21) return 5;
  if (landDist(x, z) <= 0) return 6;
  let dz = z + 19; if (x * x + dz * dz < 11 * 11) return 1;
  if (x > 11 && z < 2 && z > -10) return 2;
  if (x < -8 && z < 13) return 3;
  if (z > 9) return 4;
  return 0;
}

function landDist(x, z) { let b = -99; for (let [cx, cz, r] of LAND) { let dx = x - cx, dz = z - cz, d = Math.sqrt(dx * dx + dz * dz); if (r - d > b) b = r - d } return b }
function hillH(x, z) {
  let y = 0;
  for (let h of HILLS) { let dx = x - h.x, dz = z - h.z, d2 = dx * dx + dz * dz; if (d2 >= h.r1 * h.r1) continue; let k = (h.r1 - Math.sqrt(d2)) / (h.r1 - h.r0); if (k > 1) k = 1; let s = k * k * (3 - 2 * k) * h.h; if (s > y) y = s }
  return y;
}
// Terreno nudo: null = mare.
function groundAt(x, z) { let ld = landDist(x, z); if (ld <= 0) return null; return (ld >= 1 ? 0 : -.25 * (1 - ld)) + hillH(x, z) }
function rampH(p, x, z) { let c = p.ax === 'x' ? x : z, k = (c - p.c0) / (p.c1 - p.c0); if (k < 0) k = 0; if (k > 1) k = 1; return p.h0 + (p.h1 - p.h0) * k }
// Colonne solide sopra (x,z): coppie [fondo, cima].
function columns(x, z, out) {
  out.length = 0;
  for (let b of BOXES) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) out.push(b.b, b.t);
  for (let c of CYLS) { let dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r) out.push(c.b, c.t) }
  for (let p of RAMPS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) out.push(-9, rampH(p, x, z));
  return out;
}
const COL = [];
// Pavimento più alto raggiungibile da un personaggio con i piedi a quota y (null = vuoto/mare).
function floorAt(x, z, y) {
  let g = groundAt(x, z), best = g === null ? null : g;
  columns(x, z, COL);
  for (let i = 0; i < COL.length; i += 2) { let t = COL[i + 1]; if (t <= y + STEP && (best === null || t > best)) best = t }
  return best;
}
// Superficie più alta in assoluto (per posare le stelle).
function topAt(x, z) { let g = groundAt(x, z), best = g; columns(x, z, COL); for (let i = 0; i < COL.length; i += 2) if (best === null || COL[i + 1] > best) best = COL[i + 1]; return best }
// Il corpo (piedi a y) urterebbe qualcosa in (x,z)?
function blocked(x, z, y) {
  let g = groundAt(x, z); if (g !== null && g > y + STEP) return true;
  columns(x, z, COL);
  for (let i = 0; i < COL.length; i += 2) if (COL[i + 1] > y + STEP && COL[i] < y + H - .05) return true;
  return false;
}
function ceilingAt(x, z, y) { let c = 99; columns(x, z, COL); for (let i = 0; i < COL.length; i += 2) if (COL[i] > y + STEP && COL[i] < c) c = COL[i]; return c }

// Punti in cui possono comparire le stelle; path = tappe per salirci (scale, casse).
const SPOT_DEFS = [
  // piazza e dintorni
  [0, 0, 'f'], [-3.5, -5], [4, 5.5], [-6.1, 0], [6.1, 0], [3, -6.5], [-8.5, 6.5], [9.5, -3],
  // collina del faro
  [-2.6, -21.6], [2.8, -16.6], [3.4, -22.5], [-4.6, -17.2], [0, -24.6], [-7.5, -20], [7.4, -19.5], [8.5, -12.5],
  // grotta (dentro, sul tetto, all'ingresso) e scogli a est
  [17, -4, 'c'], [14, -4, 'c'], [19.5, -4, 'c'], [16.5, -4, [[27, -4], [22, -4]]], [24.5, -9], [26.5, 0], [20, 7], [13, 8.5],
  // casette bianche
  [-18.3, -3.3, [[-16.6, 5.2], [-16.6, -1]]], [-20, -1.6, [[-16.6, 5.2], [-16.6, -1]]], [-11.9, 9.8, [[-7.6, 11.2], [-9, 11.2]]], [-9, 11.2], [-23, -2], [-19, 6.5], [-12.5, -9], [-22, -12],
  // spiaggia, palme e molo
  [-6, 17], [0, 20], [6, 18], [14.5, 15], [17.5, 9], [-12, 19], [4, 20.8], [6.8, 28], [6.8, 33.5], [-5.5, -10.5]
];
// Le stelle nella grotta si raggiungono solo dall'ingresso a ovest (a est c'è la scalinata per il tetto).
const CAVE_PATH = [[10, -4], [13.4, -4]];
const inCave = (x, z, y) => x > 12.3 && x < 21.7 && z > -6.1 && z < -1.9 && y < 2;
const SPOTS = SPOT_DEFS.map(([x, z, p]) => { let path = p === 'c' ? CAVE_PATH : Array.isArray(p) ? p : []; return { x, z, y: p === 'c' ? groundAt(x, z) : topAt(x, z) ?? 0, path: path.map(([a, b]) => ({ x: a, z: b, y: topAt(a, b) ?? 0 })), cave: p === 'c' } });
// Servono le tappe? (non serve se si è già sul tetto o dentro la grotta)
const needPath = (sp, p) => sp.path?.length && (sp.cave ? !inCave(p.x, p.z, p.y) : p.y < sp.y - 1);

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let m = r.mini, base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash(m.starhuntKey + '|' + id);
  let skill = Math.max(.35, Math.min(.97, .45 + .4 * unit(base) + .2 * (unit(seed) - .5)));
  return { seed, skill, aggr: unit(base ^ 0x51c4af), mul: .84 + .08 * skill };
}
const starCount = n => Math.max(5, Math.min(10, 3 + n));
function pickSpot(s, seed, t, k, avoid) {
  let used = new Set(s.stars.filter(x => x.on).map(x => x.spot)), best = -1;
  for (let a = 0; a < 12; a++) {
    let i = Math.floor(roll(seed, t, k * 31 + a) * SPOTS.length); if (i >= SPOTS.length) i = SPOTS.length - 1;
    if (used.has(i)) continue;
    let sp = SPOTS[i], far = true;
    if (avoid) { let dx = sp.x - avoid.x, dz = sp.z - avoid.z; far = dx * dx + dz * dz > 81 }
    best = i; if (far) break;
  }
  if (best < 0) for (let i = 0; i < SPOTS.length; i++) if (!used.has(i)) { best = i; break }
  return best < 0 ? 0 : best;
}
function initial(r) {
  let m = r.mini, ids = m.starhuntIds || r.order, seed = hash(m.starhuntKey);
  let s = {
    tick: 0, seed, players: ids.map((id, i) => {
      let [sx, sz] = spawnSlot(i), a = profile(r, id);
      return {
        id, i, x: sx, y: 0, z: sz, px: sx, py: 0, pz: sz, vx: 0, vy: 0, vz: 0, ground: true, mask: 0, prev: 0, mv: 0,
        stars: 0, got: 0, thrown: 0, lost: 0, falls: 0, gold: 0,
        stun: 0, immune: 0, respawn: 0, coyote: 0, jumpLock: 0, cd: 0, grab: -1, grabT: 0, held: -1, grabImm: 0,
        hitT: -99, landT: -99, fallT: -99, grabAt: -99, throwT: -99, pickT: -99, pickV: 0, dropT: -99, dropN: 0, shovedBy: -1, cpu: false,
        skill: a.skill, aggr: a.aggr, mul: a.mul, seed: a.seed, tk: 0, tg: -1, wp: 0, stk: 0, side: 0, sideT: 0, tgAt: 0, chkT: 0, chkD: 0, fails: 0, ban: -1, banT: 0
      };
    }),
    stars: [], drops: [], dropSeq: 0, rain: false
  };
  let n = starCount(ids.length) + 4;
  for (let k = 0; k < n; k++) {
    let st = { on: false, spot: 0, val: 1, at: 0, born: 0, k };
    s.stars.push(st);
    if (k < starCount(ids.length)) { st.spot = pickSpot(s, seed, 0, k, null); st.on = true; st.val = roll(seed, 0, 900 + k) < .1 ? 3 : 1 }
  }
  return s;
}
function release(s, p) {
  if (p.grab < 0) return;
  let q = s.players[p.grab]; p.grab = -1;
  if (q && q.held === p.i) { q.held = -1; q.vy = 2; q.ground = false; q.stun = 6 }
}
function respawn(s, p) {
  let [ox, oz] = spawnSlot(p.i);
  p.x = ox; p.z = oz; p.y = 0; p.px = p.x; p.pz = p.z; p.py = p.y;
  p.vx = p.vy = p.vz = 0; p.ground = true; p.stun = 0; p.immune = 30; p.grabImm = 30; p.tg = -1; p.wp = 0;
}
// Le stelle perse volano intorno al personaggio e restano a terra per qualche secondo.
function scatter(s, p, n, t) {
  let y0 = Math.min(p.y + 1.3, ceilingAt(p.x, p.z, p.y) - .45);
  for (let k = 0; k < n; k++) {
    let d = DIRS[(k * 5 + t + p.i * 3) % 16], sp = 2.6 + k * .55;
    s.drops.push({ id: ++s.dropSeq, x: p.x, y: y0, z: p.z, vx: d[0] * sp, vy: 5.5 + (k % 3) * .8, vz: d[1] * sp, ground: false, t, by: p.i });
  }
  while (s.drops.length > DROP_MAX) s.drops.shift();
}
function move(s, p, tt) {
  let control = p.stun <= 0 && p.grab < 0, lvl = p.mask >> 4 & 3, dir = DIRS[p.mask & 15], tx = 0, tz = 0;
  if (control && lvl) { let sp = RUN * SPEEDS[lvl] * (p.cpu ? p.mul : 1); tx = dir[0] * sp; tz = dir[1] * sp }
  let acc = p.ground ? (control ? 58 : (p.stun > 0 ? 7 : 20)) : (control ? 15 : 1.2), lim = acc * SDT;
  let ax = tx - p.vx, az = tz - p.vz, al = Math.sqrt(ax * ax + az * az);
  if (al > lim) { ax = ax / al * lim; az = az / al * lim } p.vx += ax; p.vz += az;
  if (control && (p.mask & 64) && (p.ground || p.coyote > 0) && p.jumpLock <= 0) { p.vy = JUMP_V; p.ground = false; p.coyote = 0; p.jumpLock = 6 }
  let nx = p.x + p.vx * SDT, nz = p.z + p.vz * SDT;
  if (nx > 46) nx = 46; if (nx < -46) nx = -46; if (nz > 46) nz = 46; if (nz < -46) nz = -46;
  // Muri: si scivola lungo l'asse libero.
  if (blocked(nx, nz, p.y)) {
    if (!blocked(nx, p.z, p.y)) { nz = p.z; p.vz = 0 }
    else if (!blocked(p.x, nz, p.y)) { nx = p.x; p.vx = 0 }
    else { nx = p.x; nz = p.z; p.vx *= .2; p.vz *= .2 }
  }
  p.x = nx; p.z = nz;
  let f = floorAt(p.x, p.z, p.y);
  if (p.ground) {
    if (f !== null && f >= p.y - .55) { p.y = f; p.vy = 0 }
    else { p.ground = false; p.coyote = 2 }
  }
  if (!p.ground) {
    p.vy -= GRAV * SDT; let ny = p.y + p.vy * SDT;
    if (p.vy > 0) { let c = ceilingAt(p.x, p.z, p.y); if (ny + H > c) { ny = Math.max(p.y, c - H); p.vy = 0 } }
    if (f !== null && p.vy <= 0 && ny <= f && p.y >= f - STEP) { p.y = f; p.vy = 0; p.ground = true; p.landT = s.tick }
    else p.y = ny;
  }
}
function step(r, s, maps) {
  let t = ++s.tick, P = s.players;
  for (let p of P) {
    let dx = p.x - p.px, dz = p.z - p.pz; p.mv = Math.sqrt(dx * dx + dz * dz);
    p.px = p.x; p.py = p.y; p.pz = p.z;
    p.cpu = cpuAt(r, p.id, t);
    p.prev = p.mask;
    if (p.cpu) p.mask = cpuMask(r, s, p);
    else { let m = maps.get(p.id)?.get(t); if (m !== undefined) p.mask = m }
    if (p.stun > 0) p.stun--; if (p.immune > 0) p.immune--; if (p.cd > 0) p.cd--; if (p.grabImm > 0) p.grabImm--; if (p.jumpLock > 0) p.jumpLock--; if (p.coyote > 0) p.coyote--;
    if (p.respawn > 0) { if (--p.respawn === 0) respawn(s, p); continue }
    // Spintona: afferra il concorrente più vicino (solo se molto vicino).
    if ((p.mask & 128) && !(p.prev & 128) && p.cd <= 0 && p.grab < 0 && p.held < 0 && p.stun <= 0) {
      let best = null, bd = SHOVE_RANGE * SHOVE_RANGE;
      for (let q of P) {
        if (q === p || q.held >= 0 || q.grab >= 0 || q.respawn > 0 || q.grabImm > 0) continue;
        let dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, d2 = dx * dx + dz * dz;
        if (d2 < bd && dy < 1.3 && -dy < 1.3) { bd = d2; best = q }
      }
      if (best) { p.grab = best.i; p.grabT = SHOVE_HOLD; p.grabAt = t; p.cd = SHOVE_CD; best.held = p.i; best.shovedBy = p.i; release(s, best); p.vx = p.vz = 0 }
    }
  }
  for (let k = 0; k < SUB; k++) {
    for (let p of P) { if (p.respawn > 0 || p.held >= 0) continue; move(s, p, 0) }
    // I concorrenti non si compenetrano: si spingono dolcemente.
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      let p = P[a], q = P[b];
      if (p.respawn > 0 || q.respawn > 0 || p.held >= 0 || q.held >= 0 || p.grab === q.i || q.grab === p.i) continue;
      let dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y, d2 = dx * dx + dz * dz, mn = 2 * R * 1.02;
      if (d2 >= mn * mn || dy > 1.4 || -dy > 1.4) continue;
      let d = Math.sqrt(d2); if (d < 1e-5) { dx = (b - a) * .01; dz = .01; d = Math.sqrt(dx * dx + dz * dz) }
      let o = (mn - d) / 2 / d;
      if (!blocked(p.x - dx * o, p.z - dz * o, p.y)) { p.x -= dx * o; p.z -= dz * o }
      if (!blocked(q.x + dx * o, q.z + dz * o, q.y)) { q.x += dx * o; q.z += dz * o }
    }
  }
  for (let p of P) {
    // Presa: l'avversario viene sollevato e poi lanciato lontano. Nel volo perde delle stelle.
    if (p.grab >= 0) {
      let q = P[p.grab];
      if (!q || q.held !== p.i || p.respawn > 0) { p.grab = -1 }
      else if (--p.grabT <= 0) {
        let fx = q.x - p.x, fz = q.z - p.z, fl = Math.sqrt(fx * fx + fz * fz);
        if (fl < .05) { let d = DIRS[p.mask & 15]; fx = d[0]; fz = d[1]; fl = 1 }
        fx /= fl; fz /= fl;
        q.held = -1; q.ground = false; q.vx = fx * 8.2; q.vz = fz * 8.2; q.vy = 6.6; q.stun = 16; q.grabImm = SHOVE_IMMUNE; q.immune = 4; q.throwT = t;
        q.x = p.x + fx * .7; q.z = p.z + fz * .7; q.y = Math.min(p.y + 1.25, ceilingAt(p.x, p.z, p.y) - H - .05); p.grab = -1;
        if (blocked(q.x, q.z, q.y)) { q.x = p.x; q.z = p.z }
        let n = Math.min(q.stars, 1 + Math.floor(q.stars / 5), 3);
        if (n > 0) { q.stars -= n; q.lost += n; q.dropT = t; q.dropN = n; scatter(s, q, n, t) }
        p.thrown++;
      } else {
        let k = Math.min(1, (SHOVE_HOLD - p.grabT) / 6), fx = q.x - p.x, fz = q.z - p.z, fl = Math.sqrt(fx * fx + fz * fz) || 1;
        let nx = p.x + fx / fl * .85, nz = p.z + fz / fl * .85; if (!blocked(nx, nz, p.y)) { q.x = nx; q.z = nz }
        q.y = Math.min(p.y + k * 1.25, Math.max(p.y, ceilingAt(p.x, p.z, p.y) - H - .05)); q.vx = q.vy = q.vz = 0;
      }
    }
    if (p.respawn > 0) continue;
    // In mare: si riparte dalla piazza e si perde una stella.
    if (p.y < -2.2 && p.held < 0) {
      release(s, p); p.respawn = FALL_RESPAWN; p.fallT = t; p.vx = p.vy = p.vz = 0; p.falls++;
      if (p.stars > 0) { p.stars--; p.lost++; p.dropN = 1 } else p.dropN = 0;
      continue;
    }
  }
  stars(s, t);
}
function stars(s, t) {
  let P = s.players;
  // Pioggia di stelle: negli ultimi 15 secondi compaiono altre stelle e più stelle d'oro.
  if (t >= RAIN_AT && !s.rain) {
    s.rain = true;
    for (let st of s.stars) if (!st.on && st.at === 0) { st.on = true; st.spot = pickSpot(s, s.seed, t, st.k, null); st.val = roll(s.seed, t, 700 + st.k) < .3 ? 3 : 1; st.born = t }
  }
  for (let st of s.stars) {
    if (!st.on && st.at > 0 && t >= st.at) { st.on = true; st.at = 0; st.born = t }
  }
  for (let p of P) {
    if (p.respawn > 0 || p.held >= 0) continue;
    for (let st of s.stars) {
      if (!st.on) continue;
      let sp = SPOTS[st.spot], dx = p.x - sp.x, dz = p.z - sp.z, dy = p.y - sp.y;
      if (dx * dx + dz * dz < STAR_PICK * STAR_PICK && dy > -1.25 && dy < 1.1) {
        p.stars += st.val; p.got += st.val; p.pickT = t; p.pickV = st.val; if (st.val > 1) p.gold++;
        st.on = false; st.at = t + STAR_RESPAWN;
        st.spot = pickSpot(s, s.seed, t, st.k + p.i * 13, p); st.val = roll(s.seed, t, 500 + st.k) < (s.rain ? .3 : .1) ? 3 : 1;
      }
    }
  }
  // Stelle cadute: volano, rimbalzano a terra, si possono raccogliere e dopo un po' svaniscono.
  for (let k = s.drops.length - 1; k >= 0; k--) {
    let d = s.drops[k];
    if (t - d.t > DROP_LIFE) { s.drops.splice(k, 1); continue }
    if (!d.ground) {
      d.vy -= GRAV * DT / 1000 * .8;
      let nx = d.x + d.vx * DT / 1000, nz = d.z + d.vz * DT / 1000, ny = d.y + d.vy * DT / 1000;
      if (blocked(nx, nz, d.y - .2)) { d.vx *= -.4; d.vz *= -.4; nx = d.x; nz = d.z }
      if (d.vy > 0) { let c = ceilingAt(nx, nz, d.y); if (ny > c - .35) { ny = Math.max(d.y, c - .35); d.vy = 0 } }
      let f = floorAt(nx, nz, d.y);
      if (f !== null && d.vy <= 0 && ny <= f + .05) { ny = f; d.ground = true; d.vx = d.vz = d.vy = 0 }
      d.x = nx; d.z = nz; d.y = ny;
      if (d.y < -2) { s.drops.splice(k, 1); continue }
    }
    if (t - d.t < DROP_ARM) continue;
    for (let p of P) {
      if (p.respawn > 0 || p.held >= 0 || (p.i === d.by && t - d.t < 30)) continue;
      let dx = p.x - d.x, dz = p.z - d.z, dy = p.y - d.y;
      if (dx * dx + dz * dz < STAR_PICK * STAR_PICK && dy > -1.25 && dy < 1.1) { p.stars++; p.got++; p.pickT = t; p.pickV = 1; s.drops.splice(k, 1); break }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// CPU: scelgono la stella più conveniente, salgono scale e casse, evitano il mare e spintonano chi ha stelle.
// ---------------------------------------------------------------------------------------------
function targetPos(s, p) {
  if (p.tk === 1) { let st = s.stars[p.tg]; if (st?.on) return SPOTS[st.spot] }
  if (p.tk === 2) { let d = s.drops.find(x => x.id === p.tg); if (d && s.tick - d.t >= DROP_ARM - 4) return { x: d.x, z: d.z, y: d.y, path: [] } }
  return null;
}
function cost(p, sp, val, noise) {
  let dx = sp.x - p.x, dz = sp.z - p.z, d = Math.sqrt(dx * dx + dz * dz), up = sp.y - p.y;
  return d + (up > 1 ? up * 2.2 + (sp.path?.length ? 5 : 0) : 0) - val * 4 + noise;
}
function chooseTarget(s, p) {
  let blk = Math.floor(s.tick / 40), best = null, bc = 1e9;
  let banned = (k, id) => p.banT > s.tick && p.ban === k * 100000 + id;
  for (let st of s.stars) {
    if (!st.on || banned(1, st.k)) continue;
    let sp = SPOTS[st.spot], c = cost(p, sp, st.val, roll(p.seed, blk, st.k) * (1.15 - p.skill) * 14);
    // Se un avversario è molto più vicino lascia perdere.
    for (let q of s.players) { if (q === p || q.respawn > 0) continue; let dx = sp.x - q.x, dz = sp.z - q.z; if (dx * dx + dz * dz < 4 && c > 6) { c += 6; break } }
    if (c < bc) { bc = c; best = [1, st.k] }
  }
  for (let d of s.drops) {
    if (s.tick - d.t < DROP_ARM - 4 || (d.by === p.i && s.tick - d.t < 30) || banned(2, d.id)) continue;
    let c = cost(p, d, 1.5, 0) - 2; if (c < bc) { bc = c; best = [2, d.id] }
  }
  let cur = targetPos(s, p);
  if (cur && best && (best[0] !== p.tk || best[1] !== p.tg)) { let cc = cost(p, cur, p.tk === 1 ? s.stars[p.tg].val : 1.5, 0) - 3; if (cc <= bc) return }
  if (best) { if (best[0] !== p.tk || best[1] !== p.tg) { p.wp = 0; p.tgAt = s.tick; p.fails = 0 } p.tk = best[0]; p.tg = best[1] } else { p.tk = 0; p.tg = -1 }
}
function cpuMask(r, s, p) {
  if (p.stun > 0 || p.held >= 0 || p.grab >= 0 || p.respawn > 0) return 0;
  let t = s.tick;
  if (t % 8 === p.i % 8 || !targetPos(s, p)) chooseTarget(s, p);
  let tg = targetPos(s, p), gx = 0, gz = 0, gy = 0, jump = false, shove = false;
  if (tg) {
    gx = tg.x; gz = tg.z; gy = tg.y;
    // Tappe per salire su tetti e grotta (solo se non siamo già lassù).
    if (needPath(tg, p)) {
      // Caduti giù dalla scala: si ricomincia dalla prima tappa.
      if (p.wp > 0 && p.ground) { let w = tg.path[p.wp - 1], dx = w.x - p.x, dz = w.z - p.z; if (p.y < w.y + .3 && dx * dx + dz * dz > 6.25) p.wp = 0 }
      while (p.wp < tg.path.length) {
        let w = tg.path[p.wp], dx = w.x - p.x, dz = w.z - p.z;
        if (dx * dx + dz * dz < 1.2 && p.y > w.y - .6) p.wp++; else { gx = w.x; gz = w.z; gy = w.y; break }
      }
    }
  } else { gx = 0; gz = 0 }
  let dx = gx - p.x, dz = gz - p.z, dl = Math.sqrt(dx * dx + dz * dz) || 1, dvx = dx / dl * RUN, dvz = dz / dl * RUN;
  if (dl < .3) { dvx = 0; dvz = 0 }
  // Bloccati contro un ostacolo: prima un salto, poi un giro di lato.
  if (p.ground && dl > .6) { if (p.mv < RUN * DT / 1000 * .25) p.stk++; else p.stk = 0 }
  if (p.stk === 3) jump = true;
  if (p.tgAt === t || p.chkT > t) { p.chkT = t; p.chkD = dl }
  else if (t - p.chkT >= 24) {
    if (p.chkD - dl < 1.2 && dl > 1.2 && p.sideT <= 0) {
      p.sideT = 18; p.side = roll(p.seed, t, 4) < .5 ? 1 : -1; jump = p.ground; p.stk = 0;
      // Dopo tre tentativi a vuoto lascia perdere quella stella per un po'.
      if (++p.fails >= 3) { p.ban = p.tk * 100000 + p.tg; p.banT = t + 200; p.fails = 0; p.tk = 0; p.tg = -1 }
    }
    p.chkT = t; p.chkD = dl;
  }
  if (p.sideT > 0) { p.sideT--; let sx = -dvz * p.side, sz = dvx * p.side; dvx = dvx * .3 + sx; dvz = dvz * .3 + sz }
  // Stella più in alto a portata: salto.
  if (p.ground && gy > p.y + .4 && dl < 2.1) jump = true;
  // Niente tuffi: se davanti c'è il mare si torna verso il centro (il molo e la terra vanno bene).
  let ahead = floorAt(p.x + dvx * .2, p.z + dvz * .2, p.y);
  if (ahead === null || ahead < p.y - 2.5) {
    let gIsWater = groundAt(gx, gz) === null && floorAt(gx, gz, gy + .1) === null;
    if (!gIsWater) { let cl = Math.sqrt(p.x * p.x + p.z * p.z) || 1; dvx = -p.x / cl * RUN; dvz = -p.z / cl * RUN; jump = false }
  }
  // Distrazioni in base all'abilità.
  if (roll(p.seed, Math.floor(t / 14), 3) < (1 - p.skill) * .3) { dvx *= .55; dvz *= .55 }
  // Spintona chi ha stelle ed è a portata.
  if (p.cd <= 0 && roll(p.seed, Math.floor(t / 10), 77) < .05 + p.aggr * .2) {
    for (let q of s.players) { if (q === p || q.held >= 0 || q.respawn > 0 || q.grabImm > 0 || q.stars < 2) continue; let ex = q.x - p.x, ez = q.z - p.z, ey = q.y - p.y; if (ex * ex + ez * ez < 1.5 * 1.5 && ey < 1.2 && -ey < 1.2) { shove = true; break } }
  }
  return maskFor(dvx, dvz, jump, shove && !(p.prev & 128));
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function starhuntSim(r, now, extraId = '', extra = []) {
  let m = r.mini, tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.starhuntInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].map(([tick, mask]) => ({ tick, mask })) }
  let key = m.starhuntKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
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
export function starhuntStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'starhuntPlay'; m.parallelInputs = r.code !== 'LOCALE';
  m.starhuntKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.starhuntIds = r.order.slice();
  m.introAt = now; m.startsAt = now + STARHUNT_INTRO + (r.code === 'LOCALE' ? 0 : INTRO_ONLINE); m.deadline = m.startsAt + STARHUNT_MS;
  m.starhuntInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function starhuntInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'starhunt' && m.stage === 'starhuntPlay' && !r.players[actor]?.cpu && a.key === m.starhuntKey && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.max(1, Math.floor((now - m.startsAt) / DT) + 8)), map = new Map((m.starhuntInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && starhuntValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.starhuntInputs[actor] = [...map].map(([tick, mask]) => ({ tick, mask })).sort((x, y) => x.tick - y.tick);
}
export function starhuntRows(r, now) {
  let s = starhuntSim(r, Math.min(now, r.mini.deadline));
  return s.players.map(p => ({ id: p.id, i: p.i, score: p.stars, got: p.got, thrown: p.thrown, lost: p.lost, falls: p.falls, gold: p.gold }))
    .sort((a, b) => b.score - a.score || b.got - a.got || a.i - b.i)
    .map((v, i) => ({ id: v.id, score: v.score, got: v.got, thrown: v.thrown, lost: v.lost, falls: v.falls, gold: v.gold, place: i + 1 }));
}
export function starhuntComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.stage !== 'starhuntPlay') return false;
  return now >= m.deadline + 1500;
}
export function starhuntEnd(r, now) {
  let m = r.mini;
  check(starhuntComplete(r, now), 'Caccia ancora in corso.');
  m.revealRows = starhuntRows(r, now); m.stage = 'starhuntRecap'; m.revealAt = now; r.nextAt = now + RECAP;
}
export function starhuntRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'starhuntRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}

// ---------------------------------------------------------------------------------------------
// Vista 3D
// ---------------------------------------------------------------------------------------------
let view = null;
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
function fmt(ms) { let n = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FOUNTAIN_TOP = 2.1;
// Quando ogni stellina dell'introduzione atterra al suo posto (ms dall'inizio dell'introduzione).
const landAt = k => I_SPREAD + 300 + k * 140 + 1250;

const css = `
.sh-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.sh-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:2px 0 12px}
.sh-head h1{font-size:clamp(2rem,4.2vw,3.6rem);margin:2px 0;line-height:1;background:linear-gradient(180deg,#fff7c9,#ffd24a 55%,#ff9a2e);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(80,40,0,.45))}
.sh-head h1 em{font-style:normal;background:linear-gradient(180deg,#bff6ff,#3cc9e8);-webkit-background-clip:text;background-clip:text}
.sh-head p{margin:4px 0 0;color:#d4ecf3;font-size:.9rem}
.sh-clock{padding:9px 16px;border-radius:16px;text-align:center;min-width:120px;background:linear-gradient(180deg,rgba(20,70,90,.9),rgba(10,30,44,.92));border:1px solid rgba(190,245,255,.45);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.sh-clock b{display:block;font-size:1.55rem;color:#fff1b8;font-variant-numeric:tabular-nums}
.sh-clock small{font-size:.62rem;letter-spacing:.12em;opacity:.85}
.sh-clock.rain b{color:#ffd54a;text-shadow:0 0 12px #ffb02e}
.sh-layout{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:12px}
.sh-world{position:relative;height:clamp(440px,68vh,760px);overflow:hidden;border-radius:24px;border:2px solid rgba(190,245,255,.55);background:linear-gradient(#8fd3ff,#bfeaf5 55%,#2a9ec0);box-shadow:0 14px 40px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.15);isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none}
.sh-world canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.sh-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.sh-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.sh-label{padding:2px 9px 3px;border-radius:999px;font-size:.7rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(14,20,34,.72);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000}
.sh-label.me{background:var(--ink,#fff);color:#10131f;text-shadow:none}
.sh-label i{font-style:normal;margin-left:5px;color:#ffe066}.sh-label.me i{color:#5a3a00}
.sh-pic{position:relative;width:42px;height:42px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.3rem}
.sh-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.sh-tag.me .sh-pic{width:50px;height:50px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
@media(max-width:560px),(max-height:520px){.sh-pic{width:34px;height:34px;border-width:2px;font-size:1rem}.sh-tag.me .sh-pic{width:40px;height:40px}}
.sh-top{position:absolute;z-index:4;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:flex-start;pointer-events:none;flex-wrap:wrap}
.sh-chip{display:grid;place-items:center;min-width:64px;padding:6px 11px;border-radius:14px;background:rgba(8,24,34,.66);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.25);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.sh-chip b{font-size:1.25rem;line-height:1;color:#fff3c0;font-variant-numeric:tabular-nums}
.sh-chip small{font-size:.55rem;letter-spacing:.14em;opacity:.8;margin-top:2px}
.sh-mystars{flex-direction:row;display:flex;gap:7px;align-items:center;background:linear-gradient(180deg,rgba(90,60,0,.78),rgba(40,24,0,.8));border-color:rgba(255,220,100,.7)}
.sh-mystars span{font-size:1.6rem;filter:drop-shadow(0 0 6px #ffcf3a)}
.sh-mystars b{font-size:1.7rem;color:#ffe680}
.sh-mystars.pop{animation:sh-pop .45s cubic-bezier(.2,1.6,.4,1)}
@keyframes sh-pop{0%{transform:scale(1.35)}100%{transform:scale(1)}}
.sh-zone{flex:1;min-width:150px;display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:14px;background:rgba(8,24,34,.66);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.25)}
.sh-zone span{font-size:1.3rem}.sh-zone b{font-size:.85rem}.sh-zone small{display:block;font-size:.6rem;opacity:.8;letter-spacing:.06em}
.sh-banner{position:absolute;z-index:6;top:30%;left:50%;transform:translate(-50%,-50%);padding:10px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(255,250,230,.95),rgba(255,226,150,.95));color:#4a2a06;font-size:clamp(1rem,3vw,1.9rem);font-weight:1000;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:none;display:none;max-width:92%;animation:sh-in .35s cubic-bezier(.2,1.5,.4,1)}
.sh-banner.bad{background:linear-gradient(180deg,#ffe0d6,#ff9b7a);color:#5a1406}
.sh-banner.good{background:linear-gradient(180deg,#e9ffe0,#8ff0a4);color:#0c3d1a}
.sh-banner.gold{background:linear-gradient(180deg,#fff6c4,#ffc93a);color:#5a3200;box-shadow:0 0 30px rgba(255,200,60,.7),0 10px 30px rgba(0,0,0,.35)}
.sh-banner.story{background:linear-gradient(180deg,rgba(225,246,255,.96),rgba(150,215,255,.95));color:#0b3550}
@keyframes sh-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.sh-count{position:absolute;inset:0;z-index:5;display:none;place-items:center;pointer-events:none}
.sh-count span{font-size:clamp(4rem,14vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #4a2a06;text-shadow:0 8px 0 #4a2a06,0 0 40px rgba(255,200,80,.8);animation:sh-beat 1s infinite}
@keyframes sh-beat{0%{transform:scale(1.35);opacity:.2}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
.sh-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:radial-gradient(circle at 50% 55%,#fff,rgba(255,240,170,.85) 40%,rgba(255,200,80,0) 80%);opacity:0}
.sh-letterbox:before,.sh-letterbox:after{content:'';position:absolute;left:0;right:0;height:0;background:#050a12;z-index:4;transition:height .6s;pointer-events:none}
.sh-letterbox:before{top:0}.sh-letterbox:after{bottom:0}
.sh-world.cine .sh-letterbox:before,.sh-world.cine .sh-letterbox:after{height:7%}
.sh-world.cine .sh-top,.sh-world.cine .sh-pad,.sh-world.cine .sh-btns,.sh-world.cine .sh-help,.sh-world.cine .sh-near{opacity:0}
.sh-letterbox{position:absolute;inset:0;pointer-events:none;z-index:4}
.sh-skip{position:absolute;z-index:6;right:12px;bottom:12px;padding:4px 10px;border-radius:10px;background:rgba(5,10,18,.55);font-size:.68rem;letter-spacing:.12em;opacity:.8;pointer-events:none;display:none}
.sh-world.cine .sh-skip{display:block}
.sh-near{position:absolute;z-index:4;left:50%;transform:translateX(-50%);top:62px;padding:5px 12px;border-radius:12px;background:rgba(8,24,34,.62);font-weight:800;font-size:.78rem;white-space:nowrap;pointer-events:none;transition:opacity .3s}
.sh-rain{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;transition:opacity 1s;box-shadow:inset 0 0 90px rgba(255,200,60,.55)}
.sh-rain.on{opacity:1}
.sh-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:132px;height:132px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.18) 0 30%,rgba(20,40,50,.55) 70%);border:2px solid rgba(255,255,255,.45);box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none}
.sh-stick{position:absolute;left:50%;top:50%;width:54px;height:54px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#c6f0ff 45%,#3e9bbb);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:none}
.sh-btns{position:absolute;z-index:7;right:16px;bottom:16px;display:flex;flex-direction:column;align-items:center;gap:10px}
.sh-btns button{position:relative;border-radius:50%!important;padding:0;display:grid;place-items:center;font-weight:1000;line-height:1.05;touch-action:none;color:#fff;cursor:pointer;text-shadow:0 2px 2px rgba(0,0,0,.45)}
.sh-btns button small{display:block;font-size:.55rem;opacity:.85;letter-spacing:.08em}
button.sh-jump{width:92px;height:92px;font-size:1rem;background:radial-gradient(circle at 35% 30%,#9dffb0,#22b45a 60%,#0e7a39);border:3px solid #e4ffe9;box-shadow:0 6px 0 #0b5a2a,0 10px 22px rgba(0,0,0,.45)}
button.sh-shove{width:74px;height:74px;font-size:.72rem;background:radial-gradient(circle at 35% 30%,#ffc9a8,#ff6d3a 60%,#c23d12);border:3px solid #ffe6d8;box-shadow:0 5px 0 #8f2a0a,0 10px 22px rgba(0,0,0,.45)}
button.sh-shove b{position:relative;z-index:1;font-size:.62rem}
.sh-btns button:active,.sh-btns button.held{transform:translateY(3px) scale(.96);filter:brightness(1.12)}
button.sh-shove:disabled{filter:grayscale(.85) brightness(.75);cursor:default}
.sh-cd{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(rgba(10,14,22,.72) var(--cd,0%),transparent 0);pointer-events:none}
.sh-help{position:absolute;z-index:4;left:50%;bottom:12px;transform:translateX(-50%);margin:0;padding:5px 12px;border-radius:10px;background:rgba(8,24,34,.62);font-size:.72rem;white-space:nowrap;pointer-events:none}
.sh-hint{position:absolute;z-index:6;left:50%;bottom:52px;transform:translateX(-50%);padding:6px 14px;border-radius:12px;background:rgba(255,109,58,.9);font-weight:900;font-size:.8rem;pointer-events:none;display:none;white-space:nowrap}
.sh-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:rgba(10,14,22,.85)}
.sh-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none}
.sh-world.spectating .sh-spec{display:block}
.sh-world.spectating .sh-pad,.sh-world.spectating .sh-btns,.sh-world.spectating .sh-help,.sh-world.spectating .sh-hint{display:none!important}
.sh-spec button{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(20,50,80,.92),rgba(8,20,40,.94));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap}
.sh-spec small{display:block;font-size:.58rem;letter-spacing:.16em;color:#b8e8ff;text-align:left}
.sh-spec b{display:block;font-size:.95rem;color:var(--ink,#fff)}
.sh-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,rgba(16,52,70,.95),rgba(8,20,30,.95));border:1px solid rgba(190,245,255,.3)}
.sh-side h2{margin:0 0 4px;color:#fff1b8;font-size:1.2rem}.sh-side>p{font-size:.74rem;opacity:.8;margin:0 0 10px}
.sh-rank{display:flex;align-items:center;gap:7px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:.82rem}
.sh-rank b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sh-rank em{font-style:normal;font-weight:900;color:#ffe680;font-variant-numeric:tabular-nums;white-space:nowrap}
.sh-rank.me b{color:#ffe7a1}
.sh-dot{width:11px;height:11px;border-radius:50%;background:var(--ink,#fff);box-shadow:0 0 0 2px rgba(255,255,255,.3);flex:none}
.sh-keys{margin-top:12px;font-size:.72rem;opacity:.85;display:grid;gap:4px}.sh-keys kbd{display:inline-block;min-width:20px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);font:inherit;font-weight:800;text-align:center}
@media(max-width:900px){.sh-layout{grid-template-columns:1fr}.sh-world{height:62vh;min-height:360px}.sh-side{order:2}#sh-ranks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}}
@media(max-width:560px),(max-height:520px){.sh-head{flex-direction:row;align-items:center}.sh-head p{display:none}.sh-head h1{font-size:1.6rem}.sh-clock{padding:5px 10px;min-width:96px}.sh-clock b{font-size:1.1rem}.sh-pad{width:112px;height:112px;left:10px;bottom:10px}.sh-stick{width:46px;height:46px}button.sh-jump{width:80px;height:80px}button.sh-shove{width:64px;height:64px}.sh-btns{right:10px;bottom:10px}.sh-chip{min-width:52px;padding:4px 8px}.sh-chip b{font-size:1rem}.sh-mystars b{font-size:1.3rem}.sh-mystars span{font-size:1.2rem}.sh-zone{min-width:0;padding:5px 9px}.sh-zone b{font-size:.72rem}.sh-help{display:none}.sh-near{top:54px;font-size:.7rem}}
@media(max-height:520px) and (orientation:landscape){.sh-layout{grid-template-columns:minmax(0,1fr) 190px}.sh-world{height:calc(100vh - 64px);height:calc(100dvh - 64px);min-height:260px}.sh-side{order:0;padding:10px;max-height:calc(100dvh - 64px);overflow:auto}#sh-ranks{display:block}.sh-side>p,.sh-keys{display:none}}
@media(pointer:coarse){.sh-help{display:none}.sh-btns button small{display:none}}
@media(pointer:fine){.sh-pad{opacity:.55}}
`;

export function starhuntDispose() {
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

export function starhuntView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.starhuntKey || !view.world.isConnected) {
    starhuntDispose();
    if (!document.getElementById('sh-style')) { let st = document.createElement('style'); st.id = 'sh-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="sh-wrap"><header class="sh-head"><div><small class="eyebrow">STAR PARTY · ISOLETTA 3D</small><h1>Caccia alle <em>stelle</em></h1><p>Una stella cadente si è frantumata sull'isola: raccogli più stelline di tutti!</p></div><div class="sh-clock" id="sh-clockbox"><small>TEMPO</small><b id="sh-clock">1:00</b><small id="sh-note">PREPARATI</small></div></header>
<div class="sh-layout"><div class="sh-world" id="sh-world">
<div class="sh-labels" id="sh-labels"></div>
<div class="sh-letterbox"></div>
<div class="sh-rain" id="sh-rain"></div>
<div class="sh-top"><div class="sh-chip sh-mystars" id="sh-mystars"><span>⭐</span><b id="sh-my">0</b></div><div class="sh-chip"><b id="sh-pos">1°</b><small>POSIZIONE</small></div><div class="sh-zone"><span id="sh-zicon">⛲</span><div><small>ISOLETTA DELLE STELLE</small><b id="sh-zname">Piazza della fontana</b></div></div></div>
<div class="sh-near" id="sh-near">🧭 Segui la freccia gialla</div>
<div class="sh-banner" id="sh-banner"></div>
<div class="sh-count" id="sh-count"><span>3</span></div>
<div class="sh-flash" id="sh-flash"></div>
<div class="sh-skip">🎬 ARRIVA UNA STELLA CADENTE…</div>
<div class="sh-hint" id="sh-hint">Premi E per spintonare!</div>
<div class="sh-pad" id="sh-pad" role="application" aria-label="Joystick"><div class="sh-stick" id="sh-stick"></div></div>
<div class="sh-btns"><button class="sh-shove" id="sh-shove" aria-label="Spintona"><span class="sh-cd" id="sh-cd"></span><b>SPINTONA<small>E</small></b></button><button class="sh-jump" id="sh-jump" aria-label="Salta"><b>SALTA<small>SPAZIO</small></b></button></div>
<div class="sh-spec" id="sh-spec"><button id="sh-spec-bar" aria-label="Cambia concorrente da guardare"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="sh-spec-name">—</b></span></button></div>
<p class="sh-help">WASD / frecce per correre · SPAZIO salta · E spintona e fa cadere le stelle all'avversario</p>
<div class="sh-fallback" id="sh-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div><aside class="sh-side"><h2>Classifica stelle</h2><p>60 secondi sull'isoletta. Negli ultimi 15 arriva la pioggia di stelle!</p><div id="sh-ranks"></div>
<div class="sh-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o frecce · corri</span><span><kbd>SPAZIO</kbd> salta (su panchine, casse, tetti)</span><span><kbd>E</kbd> spintona: chi viene lanciato perde delle stelle</span><span>⭐ 1 punto · 🌟 stella d'oro 3 punti · 🌊 in mare perdi una stella</span></div></aside></div></section>`;
    let world = ctx.app.querySelector('#sh-world');
    let v = view = { bot: /shbot/.test(location.hash), key: m.starhuntKey, r, ctx, world, keys: new Set(), listeners: [], raf: 0, lastFrame: 0, pending: [], lastTick: 0, lastMask: 0, sending: false, lastSend: 0, shoveUntil: 0, jumpHeld: false, padX: 0, padY: 0, runners: new Map(), seen: new Map(), once: new Set(), camInit: false, hudAt: 0, watch: null, botMem: {} };
    let mine = (m.starhuntInputs?.[ctx.uid] || []).at(-1); if (mine) { v.lastTick = mine.tick; v.lastMask = mine.mask }
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: world.querySelector('#sh-pad'), stick: world.querySelector('#sh-stick'), on, tuning: { curve: 1.25 }, set: (x, y) => { v.padX = x; v.padY = y }, onDown: () => unlockAudio(v) });
    const jb = world.querySelector('#sh-jump'), sb = world.querySelector('#sh-shove');
    on(jb, 'pointerdown', e => { e.preventDefault(); jb.setPointerCapture?.(e.pointerId); jb.classList.add('held'); v.jumpHeld = true; unlockAudio(v) }, { passive: false });
    const jUp = () => { jb.classList.remove('held'); v.jumpHeld = false };
    on(jb, 'pointerup', jUp); on(jb, 'pointercancel', jUp); on(jb, 'lostpointercapture', jUp);
    on(sb, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressShove(v) }, { passive: false });
    on(world.querySelector('#sh-spec-bar'), 'click', e => { e.preventDefault(); let s = v.sim; if (!s) return; let others = s.players.filter(p => p.id !== v.ctx.uid); if (!others.length) return; let i = others.findIndex(p => p.id === v.watch); v.watch = others[(i + 1) % others.length].id });
    on(world, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (!view || view !== v) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if (e.code === 'KeyE' && !e.repeat) pressShove(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => { v.keys.clear(); v.jumpHeld = false });
    ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Caccia alle stelle 3D non disponibile', e); world.querySelector('#sh-fallback').style.display = 'grid' });
    let loop = ts => {
      if (view !== v || !world.isConnected) { if (view === v) starhuntDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
    let iv = setInterval(() => { if (view !== v) { clearInterval(iv); return } try { if (v.bot) v.sim = starhuntSim(v.r, Math.min(v.ctx.now(), v.r.mini.deadline), v.ctx.uid, v.pending); sampleInput(v); flush(v) } catch { } }, 25);
    v.listeners.push([{ removeEventListener: () => clearInterval(iv) }, 'x', null]);
  } else { view.r = r; view.ctx = ctx }
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function playing(v) { let r = v.r, m = r.mini, now = v.ctx.now(); return m.stage === 'starhuntPlay' && now >= m.startsAt && now < m.deadline && (m.starhuntIds || []).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu }
function nearest(s, me) {
  for (let q of s.players) { if (q === me || q.held >= 0 || q.respawn > 0 || q.grabImm > 0) continue; let dx = q.x - me.x, dz = q.z - me.z, dy = q.y - me.y; if (dx * dx + dz * dz < SHOVE_RANGE * SHOVE_RANGE && Math.abs(dy) < 1.3) return q }
  return null;
}
function pressShove(v) {
  if (!playing(v)) return;
  let m = v.r.mini, tick = Math.floor((v.ctx.now() - m.startsAt) / DT) + 1, me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && me.cd > 0) { showBanner(v, '⏳ Spintona in ricarica · ' + Math.ceil(me.cd * DT / 1000) + ' s', 900, 'bad'); return }
  if (me && !nearest(v.sim, me)) { showBanner(v, '🤚 Nessuno abbastanza vicino!', 900, 'bad'); return }
  v.shoveUntil = tick + 3;
}
function sampleInput(v) {
  if (v.ctx.watch) return;
  let m = v.r.mini, now = v.ctx.now(), cur = Math.floor((now - m.startsAt) / DT);
  if (!playing(v)) return;
  let k = v.keys, ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), iz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  let vx, vz;
  if (ix || iz) { let l = Math.hypot(ix, iz); vx = ix / l * RUN; vz = iz / l * RUN } else { vx = v.padX * RUN; vz = v.padY * RUN }
  let mask = maskFor(vx, vz, v.jumpHeld || k.has('Space'), cur + 1 <= v.shoveUntil);
  // Pilota automatico solo per i test (#shbot nell'indirizzo).
  if (v.bot && v.sim) { let me = v.sim.players.find(p => p.id === v.ctx.uid); if (me) { let q = { ...me, ...v.botMem, mul: 1 }; mask = cpuMask(v.r, v.sim, q) & ~128; for (let key of ['tk', 'tg', 'wp', 'stk', 'side', 'sideT', 'tgAt', 'chkT', 'chkD', 'fails', 'ban', 'banT']) v.botMem[key] = q[key] } }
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
  if (m.stage !== 'starhuntPlay' || v.sending || now - v.lastSend < 90 || now > m.deadline + GRACE) return;
  let ack = new Set((m.starhuntInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'starhuntInput', key: m.starhuntKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Caccia alle stelle: invio comandi', e) } }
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
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume(); if (!vol) return; if (window.spSample?.('starhunt', kind, 1)) return;
  let c = a.ctx, t = c.currentTime, g = c.createGain(); g.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), gg = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); gg.gain.setValueAtTime(0, t + delay); gg.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); o.connect(gg).connect(g); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f, dur, gain, delay = 0) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; let gg = c.createGain(); gg.gain.setValueAtTime(gain * vol, t + delay); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); s.connect(fl).connect(gg).connect(g); s.start(t + delay); s.stop(t + delay + dur + .05) };
  if (kind === 'jump') tone('square', 300, 620, .14, .08);
  if (kind === 'land') noise('lowpass', 400, .12, .25);
  if (kind === 'star') { tone('triangle', 988, 988, .09, .12); tone('triangle', 1319, 1319, .16, .12, .07) }
  if (kind === 'gold') [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, .22, .13, i * .07));
  if (kind === 'lose') { tone('sawtooth', 700, 160, .5, .1); [1319, 1047, 880].forEach((f, i) => tone('triangle', f, f * .9, .12, .07, .1 + i * .08)) }
  if (kind === 'splash') { noise('bandpass', 1200, .6, .6); noise('lowpass', 300, .5, .5, .05) }
  if (kind === 'grab') tone('triangle', 200, 520, .5, .14);
  if (kind === 'throw') { noise('bandpass', 900, .35, .4); tone('sine', 700, 180, .35, .12) }
  if (kind === 'count') tone('square', 660, 660, .16, .1);
  if (kind === 'go') tone('square', 990, 990, .35, .12);
  if (kind === 'whoosh') { noise('bandpass', 700, 2.2, .35); tone('sine', 1800, 300, 2.2, .05) }
  if (kind === 'boom') { noise('lowpass', 220, 1.4, 1); tone('sine', 120, 35, 1.1, .3); noise('highpass', 2500, .5, .3) }
  if (kind === 'twinkle') tone('sine', 1600 + Math.random() * 900, 2600, .18, .05);
  if (kind === 'rain') [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .3, .1, i * .09));
  if (kind === 'fall') { tone('sine', 1400, 500, .5, .05); noise('highpass', 4000, .3, .1) }
  if (kind === 'end') [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .3, .14, i * .11));
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = (() => { let s = 7654321; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })();
function speckle(g, w, h, base, cols, n, size) { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; let s = size * (.4 + rnd()); g.globalAlpha = .25 + rnd() * .5; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, s, s * (.4 + rnd() * .6), rnd() * 3, 0, 7); g.fill() } g.globalAlpha = 1 }
function makeTextures(T) {
  const tx = {};
  tx.noise = canvasTex(T, 256, 256, (g, w, h) => speckle(g, w, h, '#ffffff', ['#e8e8e8', '#f6f6f6', '#d8d8d8', '#ffffff'], 1800, 3));
  tx.stone = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#9a958c'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++)for (let x = 0; x < 4; x++) { let ox = (y % 2) * 32, c = 170 + rnd() * 50 | 0; g.fillStyle = `rgb(${c},${c - 6},${c - 16})`; g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 28); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 4) } });
  tx.cobble = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#b8a991'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { let c = 190 + rnd() * 50 | 0; g.fillStyle = `rgb(${c},${c - 10},${c - 28})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 9 + rnd() * 9, 7 + rnd() * 7, rnd() * 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(90,70,40,.35)'; g.lineWidth = 2; g.stroke() } });
  tx.rock = canvasTex(T, 256, 256, (g, w, h) => { speckle(g, w, h, '#a7a39b', ['#8f8b84', '#bdb9b0', '#9a958c', '#c9c4ba', '#7e7a74'], 1500, 7); for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(60,55,50,.35)'; g.lineWidth = 1 + rnd() * 2; g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - .5) * 40; y += (rnd() - .5) * 40; g.lineTo(x, y) } g.stroke() } });
  tx.planks = canvasTex(T, 256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { let y = i * 32; g.fillStyle = ['#b27b45', '#a66f3c', '#bd874f', '#9e6a3a'][i % 4]; g.fillRect(0, y, w, 32); for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(70,40,15,.35)'; g.lineWidth = 1; g.beginPath(); let yy = y + 3 + rnd() * 26; g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + rnd() * 4 - 2, w * .6, yy + rnd() * 4 - 2, w, yy); g.stroke() } g.fillStyle = '#5b3517'; g.fillRect(0, y, w, 2) } });
  tx.crate = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#c08a4e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a4d22'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke(); for (let i = 0; i < 20; i++) { g.strokeStyle = 'rgba(90,50,20,.3)'; g.lineWidth = 1; let y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rnd() * 6 - 3); g.stroke() } });
  tx.stripes = canvasTex(T, 64, 256, (g, w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f7f3ea' : '#e2403a'; g.fillRect(0, i * h / 6, w, h / 6) } });
  tx.wall = canvasTex(T, 256, 256, (g, w, h) => speckle(g, w, h, '#f7f1e6', ['#ece4d4', '#fffaf0', '#e4dac6'], 900, 4));
  tx.leaf = canvasTex(T, 128, 32, (g, w, h) => { g.fillStyle = '#3f9b3a'; g.beginPath(); g.moveTo(0, h / 2); g.quadraticCurveTo(w * .5, -h * .2, w, h / 2); g.quadraticCurveTo(w * .5, h * 1.2, 0, h / 2); g.fill(); g.strokeStyle = '#2b6e27'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); for (let x = 8; x < w; x += 8) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 6, 4); g.moveTo(x, h / 2); g.lineTo(x + 6, h - 4); g.stroke() } });
  tx.halo = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(.25, 'rgba(255,220,100,.75)'); gr.addColorStop(1, 'rgba(255,180,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.halo.wrapS = tx.halo.wrapT = T.ClampToEdgeWrapping;
  return tx;
}
function starShape(T, r1, r0) { let s = new T.Shape(); for (let i = 0; i <= 10; i++) { let a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r0 : r1, x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y) } return s }
function starGeo(T, r) { let g = new T.ExtrudeGeometry(starShape(T, r, r * .45), { depth: r * .32, bevelEnabled: true, bevelThickness: r * .12, bevelSize: r * .1, bevelSegments: 2 }); g.center(); return g }

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#sh-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  v.world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#a8dcf5'); scene.fog = new T.Fog('#cbe9f2', 90, 300);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .4;
  let camera = v.camera = new T.PerspectiveCamera(60, 1, .1, 900);
  const tx = v.tx = makeTextures(T);
  const mats = new Map(), M = (key, opts) => { if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ roughness: .85, ...opts })); return mats.get(key) };
  const texR = (t, rx, ry) => { let c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c };
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  // Luci: pomeriggio tropicale.
  scene.add(new T.HemisphereLight('#dff1ff', '#7a6a48', 1.2));
  let sun = v.sun = new T.DirectionalLight('#fff2d6', 2.7); sun.position.set(-25, 50, 30); sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 150; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  let sunDir = new T.Vector3(-25, 50, 30).normalize();
  v.sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}
void main(){float y=vP.y;vec3 top=vec3(.16,.46,.92),mid=vec3(.48,.78,.98),hor=vec3(.95,.93,.82);vec3 c=mix(hor,mid,smoothstep(-.02,.2,y));c=mix(c,top,smoothstep(.18,.75,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.85,.6)*pow(sd,6.)*.25+vec3(1.,.96,.85)*pow(sd,500.)*3.;
if(y>0.){vec2 uv=vP.xz/(y+.1)*1.2+vec2(time*.008,0.);float cl=smoothstep(.5,.84,fbm(uv));float sh=smoothstep(.5,.95,fbm(uv+vec2(.05,.03)));vec3 cc=mix(vec3(1.,.98,.95),vec3(.78,.83,.93),sh*.7);c=mix(c,cc,cl*.85*smoothstep(0.,.12,y));}
if(y<0.)c=mix(hor,vec3(.2,.55,.7),clamp(-y*5.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // ---------------- Mare (più chiaro vicino alla riva) ----------------
  let seaGeo = new T.PlaneGeometry(560, 560, 140, 140), sp = seaGeo.attributes.position, shore = new Float32Array(sp.count);
  for (let i = 0; i < sp.count; i++) { let x = sp.getX(i), z = -sp.getY(i) - 3; shore[i] = clamp(1 + landDist(x, z) / 9, 0, 1) }
  seaGeo.setAttribute('shore', new T.BufferAttribute(shore, 1));
  v.sea = new T.Mesh(seaGeo, new T.ShaderMaterial({
    uniforms: { time: { value: 0 } }, fog: false,
    vertexShader: 'uniform float time;attribute float shore;varying vec2 vU;varying float vS;varying float vH;void main(){vU=position.xy;vS=shore;vec3 p=position;float h=sin(p.x*.25+time*1.4)*.12+sin(p.y*.31-time*1.1)*.1+sin((p.x+p.y)*.7+time*2.)*.04;p.z+=h*(1.-shore*.6);vH=h;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform float time;varying vec2 vU;varying float vS;varying float vH;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 uv=vU*.18+vec2(time*.04,time*.03);float a=n(uv)*.6+n(uv*2.3-vec2(time*.06,0.))*.4;vec3 deep=vec3(.06,.36,.62),mid=vec3(.08,.58,.78),sh=vec3(.4,.92,.86);vec3 c=mix(deep,mid,smoothstep(0.,.55,vS));c=mix(c,sh,smoothstep(.55,.95,vS));c+=vec3(.08,.12,.12)*(a-.5)+vH*.35;
float foam=smoothstep(.9,.97,vS)*smoothstep(.45,.7,n(vU*1.4+vec2(time*.5,-time*.3))+.25*sin(vS*40.-time*3.));c=mix(c,vec3(.97,1.,1.),foam*.8);float sp=step(.992,n(vU*3.+time*.7))*(1.-vS)*.35*(1.-smoothstep(60.,140.,length(vU)));c+=sp;float d=length(vU)/280.;c=mix(c,vec3(.62,.82,.9),smoothstep(.25,1.,d)*.7);gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sea.rotation.x = -Math.PI / 2; v.sea.position.set(0, -.55, -3); scene.add(v.sea);

  // ---------------- Terreno dell'isola (stessa forma della fisica) ----------------
  const TW = 70, TN = MOBILE ? 105 : 140, TZ = -3;
  let tg = new T.PlaneGeometry(TW, TW, TN, TN), tp = tg.attributes.position, cols = new Float32Array(tp.count * 3), cc = new T.Color();
  const sand = new T.Color('#ecd59c'), wet = new T.Color('#c9ad74'), grass = new T.Color('#69b84a'), grass2 = new T.Color('#8bcf5a'), hillc = new T.Color('#5aa542');
  for (let i = 0; i < tp.count; i++) {
    let x = tp.getX(i), z = -tp.getY(i) + TZ, ld = landDist(x, z), y;
    if (ld > 0) y = groundAt(x, z); else y = -.25 - Math.min(3.2, -ld * .85);
    tp.setZ(i, y);
    let n = Math.sin(x * .7) * Math.sin(z * .6) * .5 + .5, hh = hillH(x, z);
    if (ld < 2.4) cc.copy(ld < .4 ? wet : sand); else { cc.copy(grass).lerp(grass2, n * .6); if (ld < 3.6) cc.lerp(sand, (3.6 - ld) / 1.2) }
    if (hh > .2) cc.lerp(hillc, clamp(hh / 3, 0, .6));
    // Spiaggia larga a sud.
    if (z > 9 && ld > 0 && !(x < -14)) cc.lerp(sand, clamp((z - 9) / 3, 0, 1));
    cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b;
  }
  tg.setAttribute('color', new T.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  let terrain = add(tg, new T.MeshStandardMaterial({ vertexColors: true, map: texR(tx.noise, 14, 14), roughness: .95 }), 0, 0, TZ, scene, false);
  terrain.rotation.x = -Math.PI / 2;

  // ---------------- Piazza, sentieri, panchine e fontana ----------------
  add(new T.CylinderGeometry(6.8, 6.8, .1, 56), M('plaza', { map: texR(tx.cobble, 5, 5), color: '#efe4cf' }), 0, .03, 0, scene, false);
  let rim = add(new T.TorusGeometry(6.8, .14, 8, 64), M('rim', { color: '#d9cdb5' }), 0, .06, 0, scene, false); rim.rotation.x = Math.PI / 2;
  const path = (x0, z0, x1, z1, w) => { let dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), o = add(new T.PlaneGeometry(w, len), M('path', { map: texR(tx.cobble, 1, 3), color: '#e8d7b5', polygonOffset: true, polygonOffsetFactor: -1 }), (x0 + x1) / 2, .035, (z0 + z1) / 2, scene, false); o.rotation.set(-Math.PI / 2, 0, -Math.atan2(dx, dz) + Math.PI); return o };
  path(-6.5, .5, -14.5, 3.5, 2.2); path(5, 5, 8, 15, 2.2); path(6.5, -2, 11.2, -4, 2.2); path(0, -6.6, 0, -9.8, 2.2); path(-4.8, 5, -9, 9.2, 1.8);
  for (let b of BOXES.filter(b => b.k === 'bench')) {
    let cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    add(new T.BoxGeometry(b.x1 - b.x0, .14, b.z1 - b.z0), M('benchwood', { map: texR(tx.planks, 1, 1), color: '#d9a06a' }), cx, b.t - .07, cz);
    for (let s of [-1, 1]) add(new T.BoxGeometry(b.x1 - b.x0 - .2, b.t - .14, .16), M('benchleg', { color: '#4b5160', metalness: .5, roughness: .4 }), cx, (b.t - .14) / 2, cz + s * ((b.z1 - b.z0) / 2 - .25));
  }
  const stoneM = M('fstone', { map: texR(tx.stone, 3, 1), color: '#f1ebdf' });
  add(new T.CylinderGeometry(1.75, 1.95, .75, 40), stoneM, 0, .375, 0);
  v.fwater = add(new T.CylinderGeometry(1.5, 1.5, .06, 40), new T.MeshStandardMaterial({ color: '#59d6f0', emissive: '#1a7fa8', emissiveIntensity: .35, roughness: .1, metalness: .1, transparent: true, opacity: .85 }), 0, .68, 0, scene, false);
  add(new T.CylinderGeometry(.42, .52, 1.6, 20), stoneM, 0, .8, 0);
  add(new T.CylinderGeometry(.75, .45, .22, 24), stoneM, 0, 1.6, 0);
  v.jets = new T.InstancedMesh(new T.SphereGeometry(.07, 6, 5), new T.MeshBasicMaterial({ color: '#d9f8ff', transparent: true, opacity: .85 }), 60); v.jets.frustumCulled = false; scene.add(v.jets);
  // Aiuole e lampioni attorno alla piazza.
  for (let i = 0; i < 6; i++) {
    let a = (i + .5) / 6 * Math.PI * 2, x = Math.cos(a) * 7.6, z = Math.sin(a) * 7.6; if (Math.abs(z) < 2 && x < 0 || (x > 4 && z > 3) || (x > 5 && Math.abs(z + 3) < 2)) continue;
    add(new T.CylinderGeometry(.06, .08, 3, 8), M('lamp', { color: '#3a4152', metalness: .6, roughness: .4 }), x, 1.5, z);
    add(new T.SphereGeometry(.24, 12, 10), M('bulb', { color: '#fff3c4', emissive: '#ffcf6a', emissiveIntensity: 1.2 }), x, 3.05, z, scene, false);
  }

  // ---------------- Collina del faro ----------------
  let hy = hillH(0, -19), light = new T.Group(); light.position.set(0, hy, -19); scene.add(light); v.lightG = light;
  let towerMat = new T.MeshStandardMaterial({ map: tx.stripes, roughness: .55 });
  add(new T.CylinderGeometry(1.25, 1.65, 8.4, 28), towerMat, 0, 4.2, 0, light);
  add(new T.CylinderGeometry(1.75, 1.75, .25, 28), M('gallery', { color: '#2f3b4f', metalness: .4, roughness: .4 }), 0, 8.5, 0, light);
  let rail = add(new T.TorusGeometry(1.7, .05, 6, 32), M('rail', { color: '#2f3b4f' }), 0, 9.1, 0, light); rail.rotation.x = Math.PI / 2;
  v.lamp = add(new T.CylinderGeometry(.85, .85, 1.2, 20), new T.MeshStandardMaterial({ color: '#fff6c8', emissive: '#ffd34a', emissiveIntensity: 1.4, transparent: true, opacity: .9 }), 0, 9.2, 0, light, false);
  add(new T.ConeGeometry(1.25, 1.3, 20), M('lroof', { color: '#d83a33', roughness: .5 }), 0, 10.45, 0, light);
  add(new T.SphereGeometry(.18, 10, 8), M('lball', { color: '#ffd45a', metalness: .6, roughness: .3 }), 0, 11.15, 0, light);
  add(new T.BoxGeometry(.9, 1.6, .2), M('door', { color: '#2a5d9a' }), 0, .8, 1.52, light);
  for (let k = 0; k < 3; k++) add(new T.BoxGeometry(.5, .6, .15), M('win', { color: '#1d3557', emissive: '#203a66', emissiveIntensity: .3 }), 0, 3 + k * 2, 1.3 - k * .06, light, false).rotation.x = -.05;
  v.beam = new T.Mesh(new T.ConeGeometry(2.4, 16, 24, 1, true), new T.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: .16, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false }));
  v.beam.geometry.translate(0, -8, 0); v.beam.rotation.z = Math.PI / 2; let beamPiv = new T.Group(); beamPiv.position.y = 9.2; beamPiv.add(v.beam); light.add(beamPiv); v.beamPiv = beamPiv;
  // Steccato e fiori sulla collina.
  for (let i = 0; i < 18; i++) { let a = i / 18 * Math.PI * 2, x = Math.cos(a) * 3.2, z = -19 + Math.sin(a) * 3.2; if (z > -17 && Math.abs(x) < 1.4) continue; add(new T.BoxGeometry(.12, .7, .12), M('fence', { color: '#f3efe5' }), x, hillH(x, z) + .35, z) }

  // ---------------- Grotta dei cristalli ----------------
  const rockM = M('cave', { map: texR(tx.rock, 3, 1), color: '#d8d2c6', roughness: .95 });
  v.fade = [];
  const fadeGroup = (box, list) => { let mats = new Set(); list.forEach(o => o.traverse(x => { if (x.material) { x.material = x.material.clone(); x.material.transparent = true; mats.add(x.material) } })); v.fade.push({ box, mats: [...mats], op: 1 }) };
  let caveParts = [];
  for (let b of BOXES.filter(b => b.k === 'cave' || b.k === 'roof')) {
    let y0 = b.k === 'roof' ? b.b : -.5, h = b.t - y0, o = add(new T.BoxGeometry(b.x1 - b.x0, h, b.z1 - b.z0), rockM, (b.x0 + b.x1) / 2, y0 + h / 2, (b.z0 + b.z1) / 2);
    if (b.k === 'roof' || b.z0 > -3) caveParts.push(o);
  }
  // Massi irregolari sopra e attorno alla grotta.
  let boulderGeo = new T.DodecahedronGeometry(1, 1), bpos = boulderGeo.attributes.position;
  for (let i = 0; i < bpos.count; i++) { let x = bpos.getX(i), y = bpos.getY(i), z = bpos.getZ(i), k = 1 + Math.sin(x * 3.1) * Math.sin(y * 2.7) * Math.sin(z * 3.3) * .18; bpos.setXYZ(i, x * k, y * k, z * k) } boulderGeo.computeVertexNormals();
  const bigRock = M('bigrock', { map: texR(tx.rock, 1, 1), color: '#cfc8bb', roughness: .95, flatShading: true });
  for (let [x, z, s, y, south] of [[12.6, -7.2, 1.3, 1.6], [21.4, -7.2, 1.2, 1.7], [12.6, -.8, 1.2, 1.5, 1], [21.3, -.8, 1.1, 1.4, 1], [16.8, -7.6, 1.5, 2.2], [14.5, -.5, .9, .8, 1], [19, -.3, .8, .6, 1]]) { let o = add(boulderGeo, bigRock, x, y, z); o.scale.set(s, s * .9, s); o.rotation.set(x, z, 0); if (south) caveParts.push(o) }
  fadeGroup([12.2, 21.8, -.5, 3.4, -7.6, -.4], caveParts);
  v.caveRoofZ = [-6, -2];
  add(new T.PlaneGeometry(9, 4), M('cavefloor', { color: '#4b4458', roughness: 1 }), 17, .04, -4, scene, false).rotation.x = -Math.PI / 2;
  v.crystals = [];
  for (let [x, z, s, c] of [[13.4, -5.6, .6, '#9b7bff'], [15.6, -5.7, .45, '#5ee6ff'], [18.2, -5.6, .7, '#ff7ad9'], [20.6, -5.5, .5, '#9b7bff'], [14.4, -2.4, .4, '#5ee6ff'], [17.6, -2.4, .55, '#9b7bff'], [20.4, -2.5, .45, '#ff7ad9']]) {
    let o = add(new T.ConeGeometry(.28 * s * 2, 1.6 * s * 2, 6), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .9, roughness: .2, metalness: .2 }), x, .8 * s * 2, z, scene, false); o.rotation.z = (x % 2 - 1) * .25; v.crystals.push(o);
  }
  let cl = new T.PointLight('#b28cff', 14, 9, 1.6); cl.position.set(17, 1.4, -4); scene.add(cl);
  // Scalinata di roccia verso il tetto della grotta.
  for (let k = 0; k < 6; k++) { let x0 = 26 - k * .75, h = (k + 1) * .5; add(new T.BoxGeometry(.75, h, 4), M('steps', { map: texR(tx.stone, 1, 1), color: '#d5cbbb' }), x0 - .375, h / 2, -4) }

  // ---------------- Casette bianche ----------------
  const house = (b, roofCol, doorSide) => {
    let w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, g = new T.Group(); g.position.set(cx, 0, cz); scene.add(g);
    add(new T.BoxGeometry(w, b.t, d), M('hwall', { map: texR(tx.wall, 2, 1) }), 0, b.t / 2, 0, g);
    add(new T.BoxGeometry(w + .25, .14, d + .25), M('hroof' + roofCol, { color: roofCol }), 0, b.t - .02, 0, g);
    for (let [px, pz, pw, pd] of [[0, -d / 2 - .05, w + .25, .1], [0, d / 2 + .05, w + .25, .1], [-w / 2 - .05, 0, .1, d + .25], [w / 2 + .05, 0, .1, d + .25]]) add(new T.BoxGeometry(pw, .22, pd), M('hpar' + roofCol, { color: roofCol }), px, b.t + .1, pz, g, false);
    add(new T.BoxGeometry(.95, 1.7, .08), M('hdoor', { color: '#2a6fb5' }), doorSide * .9, .85, d / 2 + .04, g, false);
    for (let s of [-1, 1]) { add(new T.BoxGeometry(.8, .7, .06), M('hwin', { color: '#1f4f86', emissive: '#16305a', emissiveIntensity: .25 }), s * w * .28 - doorSide * .5, 1.55, d / 2 + .04, g, false); add(new T.BoxGeometry(.95, .1, .2), M('hsill', { color: '#2a6fb5' }), s * w * .28 - doorSide * .5, 1.15, d / 2 + .08, g, false) }
    add(new T.BoxGeometry(.8, .7, .06), M('hwin'), 0, 1.55, -d / 2 - .04, g, false);
    let pot = add(new T.CylinderGeometry(.28, .22, .4, 12), M('pot', { color: '#c8643b' }), w / 2 - .4, .2, d / 2 + .45, g); for (let k = 0; k < 5; k++) add(new T.SphereGeometry(.12, 8, 6), M('bloom' + k % 3, { color: ['#ff5a8a', '#ffd04a', '#ff8a3a'][k % 3] }), w / 2 - .4 + (k - 2) * .09, .5 + (k % 2) * .08, d / 2 + .45 + (k % 3 - 1) * .08, g, false);
    return g;
  };
  let hA = BOXES.find(b => b.k === 'houseA'), hB = BOXES.find(b => b.k === 'houseB');
  let gA = house(hA, '#3a8fd8', 1), gB = house(hB, '#ff9a6a', -1);
  fadeGroup([hA.x0 - .2, hA.x1 + .2, 0, hA.t + .3, hA.z0 - .2, hA.z1 + .2], [gA]);
  fadeGroup([hB.x0 - .2, hB.x1 + .2, 0, hB.t + .3, hB.z0 - .2, hB.z1 + .2], [gB]);
  // Scala di legno della casetta grande.
  let ramp = RAMPS[1];
  for (let k = 0; k < 8; k++) { let z = ramp.c0 - (k + .5) * (ramp.c0 - ramp.c1) / 8, h = rampH(ramp, (ramp.x0 + ramp.x1) / 2, z); add(new T.BoxGeometry(2, .14, (ramp.c0 - ramp.c1) / 8 + .02), M('stair', { map: texR(tx.planks, 1, .3), color: '#d9a06a' }), (ramp.x0 + ramp.x1) / 2, h - .07, z); add(new T.BoxGeometry(.12, h, .12), M('stairleg', { color: '#8a5a32' }), ramp.x0 + .1, h / 2, z) }
  let rr = add(new T.BoxGeometry(.08, .08, 5.2), M('stairleg'), ramp.x0 + .05, 2.2, 1.95); rr.rotation.x = Math.atan2(2.8, 4.9);
  for (let b of BOXES.filter(b => b.k === 'crate')) { let w = b.x1 - b.x0; add(new T.BoxGeometry(w, b.t, b.z1 - b.z0), M('crate', { map: tx.crate }), (b.x0 + b.x1) / 2, b.t / 2, (b.z0 + b.z1) / 2) }
  add(new T.BoxGeometry(.9, .9, .9), M('crate'), -8.4, .45, 12.8).rotation.y = .4;
  // Fili con le bandierine tra le casette.
  for (let i = 0; i < 9; i++) { let k = i / 8, x = lerp(-15.6, -9.6, k), z = lerp(-1, 9, k), y = 3.6 - Math.sin(k * Math.PI) * .7; let f = add(new T.ConeGeometry(.16, .34, 3), M('flag' + i % 4, { color: ['#ff5a5a', '#ffd04a', '#4ad0ff', '#7dff8a'][i % 4] }), x, y, z, scene, false); f.rotation.x = Math.PI }
  add(new T.CylinderGeometry(.06, .06, 3.8, 6), M('pole', { color: '#eeeeee' }), -15.6, 1.9, -1); add(new T.CylinderGeometry(.06, .06, 3.8, 6), M('pole'), -9.6, 1.9, 9);

  // ---------------- Spiaggia, palme e molo ----------------
  const trunkM = M('palmtrunk', { color: '#a9814f', roughness: .9 }), leafM = new T.MeshStandardMaterial({ map: tx.leaf, side: T.DoubleSide, transparent: true, alphaTest: .4, roughness: .8 });
  v.palms = [];
  for (let c of CYLS.filter(c => c.k === 'palm')) {
    let g = new T.Group(); g.position.set(c.x, 0, c.z); scene.add(g); let lean = (c.x % 3) * .05 + .08, top = new T.Vector3();
    for (let k = 0; k < 7; k++) { let o = add(new T.CylinderGeometry(.24 - k * .012, .3 - k * .012, 1, 8), trunkM, k * lean * .8, .5 + k * .95, 0, g); o.rotation.z = -lean * .8; top.set(k * lean * .8, 1 + k * .95, 0) }
    let crown = new T.Group(); crown.position.copy(top); g.add(crown);
    for (let k = 0; k < 8; k++) { let l = add(new T.PlaneGeometry(3.4, .85), leafM, 0, 0, 0, crown); l.geometry.translate(1.7, 0, 0); l.rotation.set(-Math.PI / 2, k / 8 * Math.PI * 2, -.38 - (k % 2) * .15, 'YZX') }
    for (let k = 0; k < 3; k++) add(new T.SphereGeometry(.16, 8, 6), M('coco', { color: '#5a3a1e' }), Math.cos(k * 2.1) * .3, -.25, Math.sin(k * 2.1) * .3, crown);
    g.rotation.y = c.x * 1.3; v.palms.push(crown);
    g.updateMatrixWorld(true); let cw = crown.getWorldPosition(new T.Vector3());
    fadeGroup([cw.x - 3.3, cw.x + 3.3, cw.y - 1.6, cw.y + .9, cw.z - 3.3, cw.z + 3.3], [crown]);
  }
  for (let [x, z, col] of [[-1.5, 16.5, '#ff5a7a'], [10.5, 20.8, '#4ad0ff'], [16.6, 16.6, '#ffd04a']]) {
    add(new T.CylinderGeometry(.05, .05, 2.4, 6), M('upole', { color: '#f4f4f4' }), x, 1.2, z);
    let u = add(new T.ConeGeometry(1.5, .6, 10), M('umb' + col, { color: col, roughness: .6 }), x, 2.5, z); u.castShadow = true;
    let tw = add(new T.PlaneGeometry(1, 1.9), M('towel' + col, { color: col, roughness: .9, side: T.DoubleSide }), x + 1.1, .05, z + .4, scene, false); tw.rotation.set(-Math.PI / 2, 0, .3);
  }
  // Castello di sabbia e stelle marine.
  let castle = new T.Group(); castle.position.set(-5.5, 0, 20.8); scene.add(castle);
  for (let [x, z, r, h] of [[0, 0, .45, .7], [-.6, .3, .25, .9], [.6, .3, .25, .9], [0, -.5, .25, 1]]) add(new T.CylinderGeometry(r, r * 1.15, h, 10), M('sandc', { color: '#e3c482' }), x, h / 2, z, castle);
  let seaStar = new T.ExtrudeGeometry(starShape(T, .28, .12), { depth: .05, bevelEnabled: false }); seaStar.rotateX(-Math.PI / 2);
  for (let [x, z, c] of [[1.5, 22.5, '#ff7a5a'], [-8.3, 20.2, '#ff9ad0'], [13.5, 22.8, '#ffb43a'], [-1.2, 23.4, '#ff6a6a']]) add(seaStar, M('ss' + c, { color: c }), x, .04, z, scene, false).rotation.y = x;
  let dock = BOXES.find(b => b.k === 'dock'), dl = dock.z1 - dock.z0;
  add(new T.BoxGeometry(dock.x1 - dock.x0, .25, dl), M('dock', { map: texR(tx.planks, 1, 6), color: '#d6a873' }), (dock.x0 + dock.x1) / 2, dock.t - .125, (dock.z0 + dock.z1) / 2);
  for (let z = dock.z0 + 1.5; z < dock.z1; z += 2.6) for (let x of [dock.x0 + .1, dock.x1 - .1]) add(new T.CylinderGeometry(.13, .15, 2.6, 8), M('post', { color: '#7a5232' }), x, -.75, z);
  add(new T.CylinderGeometry(.18, .22, .5, 10), M('bollard', { color: '#3a3f4a', metalness: .5 }), dock.x1 - .3, .6, dock.z1 - .6);
  v.boat = new T.Group(); v.boat.position.set(10.2, -.35, 30); scene.add(v.boat);
  let hull = add(new T.CylinderGeometry(1, .7, 4.2, 12, 1, false, 0, Math.PI), M('hull', { color: '#e8573f', side: T.DoubleSide }), 0, .4, 0, v.boat); hull.rotation.set(Math.PI / 2, 0, Math.PI);
  add(new T.BoxGeometry(1.8, .1, 3.8), M('deck2', { map: texR(tx.planks, 1, 2) }), 0, .38, 0, v.boat);
  add(new T.CylinderGeometry(.06, .06, 3.4, 6), M('mast', { color: '#f2f2f2' }), 0, 2.1, .3, v.boat);
  let sail = add(new T.PlaneGeometry(1.6, 2.4), M('sail', { color: '#fff8e8', side: T.DoubleSide }), .1, 2.3, -.5, v.boat, false); sail.rotation.y = Math.PI / 2;

  // ---------------- Rocce, alberi, cespugli e fiori ----------------
  for (let c of CYLS.filter(c => c.k === 'rock')) { let o = add(boulderGeo, bigRock, c.x, c.t * .45, c.z); o.scale.set(c.r * 1.05, c.t * .6, c.r * 1.05); o.rotation.y = c.x }
  const pine = (x, z, k) => { let y = groundAt(x, z) ?? 0; add(new T.CylinderGeometry(.25 * k, .35 * k, 2 * k, 7), M('trunk', { color: '#6b4428' }), x, y + k, z); let cones = []; for (let j = 0; j < 3; j++) cones.push(add(new T.ConeGeometry((1.9 - j * .45) * k, 2.2 * k, 9), M('pine' + j, { color: ['#3f8f3a', '#4ea444', '#5cb850'][j] }), x, y + (2.4 + j * 1.1) * k, z)); return { cones, y } };
  for (let c of CYLS.filter(c => c.k === 'tree')) { let t = pine(c.x, c.z, 1.15), r = 1.9 * 1.15; fadeGroup([c.x - r, c.x + r, t.y + 1.3 * 1.15, t.y + 5.7 * 1.15, c.z - r, c.z + r], t.cones) }
  // Alberelli e cespugli decorativi lontano da sentieri e stelle.
  let freeSpot = (x, z, r) => { if (landDist(x, z) < 1.6) return false; if (x * x + z * z < 70) return false; for (let s2 of SPOTS) { let dx = s2.x - x, dz = s2.z - z; if (dx * dx + dz * dz < r * r) return false } for (let p of s2paths) { if (Math.abs(x - p[0]) < 2 && Math.abs(z - p[1]) < 2) return false } columns(x, z, COL); return COL.length === 0 && !blocked(x + 1, z, 0) && !blocked(x - 1, z, 0) && !blocked(x, z + 1, 0) && !blocked(x, z - 1, 0) };
  let s2paths = SPOTS.flatMap(sp => sp.path.map(w => [w.x, w.z]));
  let bushN = 0, bush = new T.InstancedMesh(new T.IcosahedronGeometry(.7, 1), M('bush', { color: '#ffffff', roughness: .9, flatShading: true }), 60), dm = new T.Object3D(), col = new T.Color();
  for (let i = 0; i < 400 && bushN < 60; i++) { let x = (rnd() - .5) * 60, z = (rnd() - .5) * 62 - 3; if (z > 9 && x > -14) continue; if (!freeSpot(x, z, 3)) continue; let s = .7 + rnd() * .7; dm.position.set(x, (groundAt(x, z) ?? 0) + .2, z); dm.scale.set(s, s * .75, s); dm.rotation.y = rnd() * 6; dm.updateMatrix(); bush.setMatrixAt(bushN, dm.matrix); bush.setColorAt(bushN, col.setHSL(.28 + rnd() * .07, .5, .3 + rnd() * .1)); bushN++ }
  bush.count = bushN; bush.castShadow = true; scene.add(bush);
  let flN = 0, fl = new T.InstancedMesh(new T.IcosahedronGeometry(.13, 0), M('flower', { color: '#ffffff', roughness: .6 }), 260);
  for (let i = 0; i < 900 && flN < 260; i++) { let x = (rnd() - .5) * 60, z = (rnd() - .5) * 62 - 3, ld = landDist(x, z); if (ld < 3 || (z > 8 && x > -14) || x * x + z * z < 50) continue; dm.position.set(x, (groundAt(x, z) ?? 0) + .08, z); dm.scale.setScalar(.7 + rnd() * .8); dm.rotation.set(0, 0, 0); dm.updateMatrix(); fl.setMatrixAt(flN, dm.matrix); fl.setColorAt(flN, col.set(['#ffd84a', '#ff7ab6', '#ffffff', '#9b8cff', '#ff8a4a'][flN % 5])); flN++ }
  fl.count = flN; scene.add(fl);
  // Isolotti lontani e gabbiani.
  for (let i = 0; i < 7; i++) { let a = i / 7 * Math.PI * 2 + .3, d = 110 + rnd() * 70, x = Math.cos(a) * d, z = Math.sin(a) * d - 3, r0 = 6 + rnd() * 9; let isl = add(new T.SphereGeometry(r0, 14, 8), M('far', { color: '#7fb86a', roughness: 1 }), x, -r0 * .6, z, scene, false); isl.scale.y = .55; add(new T.SphereGeometry(r0 * 1.15, 14, 6), M('farsand', { color: '#e8d6a0' }), x, -r0 * .82, z, scene, false).scale.y = .3; if (i % 2) pine(x + 1, z, 2.2) }
  v.gulls = Array.from({ length: 5 }, (_, i) => { let g = new T.Group(); for (let s of [-1, 1]) { let w = add(new T.PlaneGeometry(.9, .22), M('gull', { color: '#ffffff', side: T.DoubleSide }), s * .42, 0, 0, g, false); w.rotation.z = s * .25 } scene.add(g); return { g, r: 18 + i * 7, h: 12 + i * 2.2, sp: .18 + i * .04, ph: i * 1.3 } });
  // Il guardiano del faro (personaggio dell'introduzione).
  v.keeper = makeKeeper(v, T); let kx = 2.4, kz = -16.2; v.keeper.g.position.set(kx, hillH(kx, kz), kz); v.keeper.g.rotation.y = Math.PI * .1; scene.add(v.keeper.g);

  // ---------------- Stelle ----------------
  let sg = starGeo(T, .42), gg = starGeo(T, .62), small = starGeo(T, .3);
  let starMat = new T.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb21a', emissiveIntensity: .9, metalness: .35, roughness: .25 });
  let goldMat = new T.MeshStandardMaterial({ color: '#ff9a2a', emissive: '#ff5a1a', emissiveIntensity: 1.1, metalness: .5, roughness: .2 });
  let haloMat = new T.SpriteMaterial({ map: tx.halo, color: '#ffe48a', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  let beamMat = new T.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: .16, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide });
  let beamGeo = new T.CylinderGeometry(.1, .32, 14, 12, 1, true); beamGeo.translate(0, 7, 0);
  v.starObjs = Array.from({ length: 14 }, () => {
    let g = new T.Group(), m1 = new T.Mesh(sg, starMat), m3 = new T.Mesh(gg, goldMat); m1.castShadow = m3.castShadow = true; g.add(m1, m3);
    let halo = new T.Sprite(haloMat); halo.scale.setScalar(2.2); g.add(halo);
    let beam = new T.Mesh(beamGeo, beamMat); beam.position.y = -1; g.add(beam);
    let trail = new T.Mesh(new T.ConeGeometry(.35, 6, 12, 1, true), new T.MeshBasicMaterial({ color: '#fff0a0', transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); trail.geometry.translate(0, 3, 0); trail.visible = false; g.add(trail);
    let shadow = new T.Mesh(new T.CircleGeometry(.45, 20), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .25, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
    g.visible = false; scene.add(g); return { g, m1, m3, halo, beam, trail, shadow, pop: 1, was: false };
  });
  v.dropObjs = Array.from({ length: DROP_MAX }, () => { let o = new T.Mesh(small, starMat); o.castShadow = true; o.visible = false; scene.add(o); return o });
  // Stella cadente dell'introduzione.
  v.comet = new T.Group(); let cm = new T.Mesh(starGeo(T, 1.1), new T.MeshBasicMaterial({ color: '#fff8d0', toneMapped: false })); v.comet.add(cm); v.cometStar = cm;
  let ch = new T.Sprite(new T.SpriteMaterial({ map: tx.halo, color: '#fff0a0', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); ch.scale.setScalar(9); v.comet.add(ch);
  v.cometTail = new T.Mesh(new T.ConeGeometry(1.4, 30, 16, 1, true), new T.MeshBasicMaterial({ color: '#ffe48a', transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide })); v.cometTail.geometry.translate(0, 15, 0); v.comet.add(v.cometTail);
  v.comet.visible = false; scene.add(v.comet);
  // Freccia gialla che indica la stella più vicina.
  v.arrow = new T.Group(); let am = new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false }), ao = new T.MeshBasicMaterial({ color: '#7a4a00', side: T.BackSide });
  let head = new T.Mesh(new T.ConeGeometry(.3, .6, 16), am); head.rotation.x = -Math.PI / 2; head.position.z = -.35; let shaft = new T.Mesh(new T.CylinderGeometry(.09, .09, .55, 10), am); shaft.rotation.x = Math.PI / 2; shaft.position.z = .2;
  let headO = new T.Mesh(new T.ConeGeometry(.36, .7, 16), ao); headO.rotation.x = -Math.PI / 2; headO.position.z = -.35;
  let inner = new T.Group(); inner.add(head, shaft, headO); inner.position.z = -1.35; v.arrow.add(inner); v.arrow.visible = false; scene.add(v.arrow);

  // ---------------- Particelle ----------------
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.12, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 320), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh);
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 240), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  v.dm = dm; v.col = col;

  let resize = () => { let w = v.world.clientWidth, h = v.world.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < .9 ? 72 : 60; camera.updateProjectionMatrix() };
  v.ro = new ResizeObserver(resize); v.ro.observe(v.world); resize();
  v.ready = true;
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
  let dizzy = new T.Group(); dizzy.position.y = 2.2; rig.add(dizzy);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.11, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .42, 0, Math.sin(i * 2.1) * .42); dizzy.add(st) }
  dizzy.visible = false;
  // Stelline che orbitano attorno a chi ne ha tante (si vede a colpo d'occhio chi conviene spintonare).
  let orbit = new T.Group(); orbit.position.y = 1.1; g.add(orbit);
  let mini = new T.ExtrudeGeometry(starShape(T, .12, .055), { depth: .04, bevelEnabled: false }); mini.center();
  let orbitStars = Array.from({ length: 6 }, (_, i) => { let o = new T.Mesh(mini, new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); o.visible = false; orbit.add(o); return o });
  let ring = new T.Mesh(new T.RingGeometry(.55, .7, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .75, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .04; g.add(ring);
  v.scene.add(g);
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'sh-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'sh-pic'; pic.textContent = ch?.icon || '🏃';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'sh-label' + (mine ? ' me' : '');
  let nm = document.createElement('span'); nm.textContent = v.r.players[id]?.name || 'Concorrente'; let cnt = document.createElement('i'); cnt.textContent = '⭐0'; label.append(nm, cnt);
  tagEl.append(pic, label); v.world.querySelector('#sh-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, dizzy, orbit, orbitStars, ring, label, cnt, tagEl, yaw: 0, phase: 0, x: 0, y: 0, z: 0, init: false, pop: 1, shown: -1 };
}
// Nonno Faro: impermeabile blu, barba bianca, berretto da marinaio e cannocchiale.
function makeKeeper(v, T) {
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  let coat = new T.MeshStandardMaterial({ color: '#2a4f8f', roughness: .6 }), skin = new T.MeshStandardMaterial({ color: '#f2c9a4', roughness: .55 }), beard = new T.MeshStandardMaterial({ color: '#f4f4f0', roughness: .9 }), black = new T.MeshStandardMaterial({ color: '#141824' }), brass = new T.MeshStandardMaterial({ color: '#d9a93a', metalness: .7, roughness: .3 });
  part(new T.CapsuleGeometry(.4, .6, 6, 14), coat, 0, 1.05, 0);
  for (let k = 0; k < 3; k++) part(new T.SphereGeometry(.045, 8, 6), brass, 0, 1.25 - k * .2, -.4);
  let head = new T.Group(); head.position.set(0, 1.82, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 18, 14), skin, 0, 0, 0, head);
  let b = part(new T.SphereGeometry(.3, 16, 12), beard, 0, -.2, -.14, head); b.scale.set(1.1, 1, .8);
  let ms = part(new T.SphereGeometry(.1, 10, 8), beard, -.08, -.07, -.3, head); ms.scale.set(1.2, .6, .6); let ms2 = part(new T.SphereGeometry(.1, 10, 8), beard, .08, -.07, -.3, head); ms2.scale.set(1.2, .6, .6);
  part(new T.SphereGeometry(.07, 10, 8), new T.MeshStandardMaterial({ color: '#f0a08a' }), 0, .02, -.34, head);
  for (let s of [-1, 1]) part(new T.SphereGeometry(.045, 8, 6), black, s * .12, .1, -.29, head);
  part(new T.CylinderGeometry(.34, .36, .22, 18), new T.MeshStandardMaterial({ color: '#1d2b44' }), 0, .25, 0, head);
  part(new T.CylinderGeometry(.38, .38, .04, 18), new T.MeshStandardMaterial({ color: '#111a2a' }), 0, .15, -.04, head);
  const limb = (x, y, len, mat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.11, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(new T.SphereGeometry(.12, 10, 8), skin, 0, -len - .14, 0, piv); return piv };
  let armL = limb(-.5, 1.45, .38, coat), armR = limb(.5, 1.45, .38, coat);
  let legL = limb(-.18, .7, .3, new T.MeshStandardMaterial({ color: '#2b2b33' })), legR = limb(.18, .7, .3, new T.MeshStandardMaterial({ color: '#2b2b33' }));
  let scope = new T.Group(); scope.position.set(0, -.58, 0); armR.add(scope);
  let tube = part(new T.CylinderGeometry(.07, .1, .8, 12), brass, 0, 0, -.3, scope); tube.rotation.x = Math.PI / 2;
  return { g, rig, head, armL, armR, legL, legR, scope };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1) {
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 310; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color }) }
}
function confetti(v, x, y, z, n) {
  let L = v.confetti.list; for (let i = 0; i < n && L.length < 235; i++)L.push({ x: x + (Math.random() - .5) * 14, y: y + Math.random() * 2, z: z + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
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
function once(v, k, fn) { if (!v.once.has(k)) { v.once.add(k); fn() } }
const cometFrom = [-70, 75, -120], IMPACT = [0, FOUNTAIN_TOP, 0];
function cometPos(intro) { let k = clamp((intro - I_COMET) / (I_IMPACT - I_COMET), 0, 1), e = k * k; return [lerp(cometFrom[0], IMPACT[0], e), lerp(cometFrom[1], IMPACT[1], e), lerp(cometFrom[2], IMPACT[2], e)] }
// Traiettoria di una stellina dell'introduzione: dalla fontana al suo posto.
function spreadPos(sp, k, intro) {
  let t0 = I_SPREAD + 300 + k * 140, u = clamp((intro - t0) / 1250, 0, 1), dx = sp.x - IMPACT[0], dz = sp.z - IMPACT[2], d = Math.sqrt(dx * dx + dz * dz), hgt = 5 + d * .35;
  return { u, x: IMPACT[0] + dx * u, z: IMPACT[2] + dz * u, y: lerp(IMPACT[1], sp.y + 1, u) + Math.sin(u * Math.PI) * hgt };
}
function nearestTarget(s, p) {
  let best = null, bd = 1e9;
  for (let st of s.stars) { if (!st.on) continue; let sp = SPOTS[st.spot], dx = sp.x - p.x, dz = sp.z - p.z, dy = sp.y - p.y, d = dx * dx + dz * dz + dy * dy * .5; if (d < bd) { bd = d; best = { x: sp.x, y: sp.y, z: sp.z, gold: st.val > 1 } } }
  for (let d of s.drops) { if (s.tick - d.t < DROP_ARM) continue; let dx = d.x - p.x, dz = d.z - p.z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = { x: d.x, y: d.y, z: d.z } } }
  if (best) best.d = Math.sqrt(bd);
  return best;
}
function segHitsBox(a, b, box) {
  let [x0, x1, y0, y1, z0, z1] = box, t0 = 0, t1 = 1;
  for (let [o, d, lo, hi] of [[a.x, b.x - a.x, x0, x1], [a.y, b.y - a.y, y0, y1], [a.z, b.z - a.z, z0, z1]]) {
    if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue }
    let u = (lo - o) / d, w = (hi - o) / d; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) return false;
  }
  return t1 > 0 && t0 < .97;
}
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now();
  sampleInput(v); flush(v);
  let recap = m.stage === 'starhuntRecap';
  if (recap && !v.concluded) { v.concluded = true; showConclusion(v, m.revealRows || []) }
  let simNow = recap ? Math.min(m.revealAt || now, m.deadline) : Math.min(now, m.deadline);
  let s = v.sim = starhuntSim(r, simNow, ctx.uid, v.pending);
  let intro = now - (m.introAt || m.startsAt - STARHUNT_INTRO), pre = now < m.startsAt;
  hud(v, s, now, intro);
  if (!v.ready) return;
  let T = v.T, alpha = clamp((simNow - m.startsAt) / DT - s.tick, 0, 1), wt = performance.now() / 1000;
  v.world.classList.toggle('cine', pre && intro < I_FOLLOW);
  // ---- Introduzione: la stella cadente ----
  if (pre) {
    if (intro < 1800) once(v, 'hello', () => showBanner(v, '🏝️ Benvenuti sull\'Isoletta delle Stelle!', 2800, 'story'));
    if (intro >= I_KEEPER && intro < I_IMPACT) once(v, 'keeper', () => showBanner(v, '🔭 Nonno Faro: «Guardate lassù! Una stella cadente!»', 2600, 'story'));
    if (intro >= I_COMET && intro < I_IMPACT) once(v, 'whoosh', () => sfx(v, 'whoosh'));
    if (intro >= I_IMPACT && intro < I_IMPACT + 2500) once(v, 'boom', () => { sfx(v, 'boom'); v.shake = 1.1; v.flash = 1; burst(v, 0, FOUNTAIN_TOP, 0, 90, '#ffe680', 9, 7, 1.2, 2); burst(v, 0, 1, 0, 40, '#ffffff', 6, 4, .9, 1.4); showBanner(v, '💥 Si è frantumata in tante stelline!', 2400, 'gold') });
    if (intro >= I_SPREAD_END && intro < I_SPREAD_END + 3000) once(v, 'rules', () => showBanner(v, '⭐ Raccoglile tutte! 💪 Spintona gli altri per fargliele cadere', 2800, 'good'));
  }
  let cometOn = pre && intro >= I_COMET && intro < I_IMPACT;
  v.comet.visible = cometOn;
  if (cometOn) {
    let [cx, cy, cz] = cometPos(intro), [nx, ny, nz] = cometPos(intro + 60), dir = new T.Vector3(cx - nx, cy - ny, cz - nz).normalize();
    v.comet.position.set(cx, cy, cz); v.cometTail.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); v.cometStar.rotation.set(wt * 3, wt * 5, 0);
    if (Math.random() < .8) burst(v, cx, cy, cz, 2, Math.random() < .5 ? '#fff3a0' : '#ffb84a', 1.5, .5, .7, 1.6);
  }
  if (v.flash > 0) { v.flash = Math.max(0, v.flash - dt * 1.6); } let fe = v.world.querySelector('#sh-flash'); if (fe) fe.style.opacity = String(v.flash || 0);
  // ---- Stelle ----
  let nStar = s.stars.length;
  for (let k = 0; k < v.starObjs.length; k++) {
    let o = v.starObjs[k], st = k < nStar ? s.stars[k] : null, show = !!st?.on, x = 0, y = 0, z = 0, falling = false, gold = st?.val > 1;
    if (st) { let sp = SPOTS[st.spot]; x = sp.x; y = sp.y + 1; z = sp.z }
    if (show && pre) {
      // Durante l'introduzione le stelle iniziali volano via dalla fontana.
      if (intro < I_SPREAD + 300 + k * 140) show = false;
      else if (intro < landAt(k)) { let q = spreadPos(SPOTS[st.spot], k, intro); x = q.x; y = q.y; z = q.z; falling = true }
      else once(v, 'land' + k, () => { sfx(v, 'twinkle'); burst(v, x, y - .4, z, 10, '#ffe680', 2.5, 2, .5) });
    } else if (show && st.born > 0 && s.tick - st.born < 18) {
      // Le nuove stelle cadono dal cielo.
      let u = clamp((s.tick - st.born + alpha) / 18, 0, 1); y = y + (1 - u) * (1 - u) * 26; falling = u < 1;
      if (u >= 1 || s.tick - st.born >= 17) once(v, 'born' + k + ':' + st.born, () => { burst(v, x, y - .6, z, 12, gold ? '#ffb43a' : '#ffe680', 2.5, 2.5, .55) });
    }
    if (show && !o.was) o.pop = 0; o.was = show;
    o.g.visible = show; o.shadow.visible = show && !falling;
    if (!show) continue;
    o.pop = Math.min(1, o.pop + dt * 2.5); let sc = o.pop < 1 ? (1 - Math.pow(1 - o.pop, 3)) * (1 + Math.sin(o.pop * 10) * .15 * (1 - o.pop)) : 1;
    o.m1.visible = !gold; o.m3.visible = gold;
    o.g.position.set(x, y + (falling ? 0 : Math.sin(wt * 2.4 + k) * .15), z); o.g.scale.setScalar(sc);
    (gold ? o.m3 : o.m1).rotation.set(0, wt * 2 + k, 0);
    o.halo.scale.setScalar((gold ? 3 : 2.2) * (1 + Math.sin(wt * 5 + k) * .08)); o.halo.material.color.set(gold ? '#ffb84a' : '#ffe48a');
    o.beam.visible = !falling; o.trail.visible = falling;
    if (falling && Math.random() < .5) burst(v, x, y, z, 1, '#fff3a0', .8, .3, .45, .9);
    o.shadow.position.set(x, (topAt(x, z) ?? -.5) + .03, z);
  }
  v.dropObjs.forEach((o, i) => { let d = s.drops[i]; o.visible = !!d; if (!d) return; let age = s.tick - d.t, blink = age > DROP_LIFE - 45 && Math.floor(wt * 10) % 2; o.visible = !blink; o.position.set(d.x, d.y + .35 + (d.ground ? Math.sin(wt * 4 + d.id) * .06 : 0), d.z); o.rotation.set(d.ground ? 0 : wt * 9, wt * 3 + d.id, 0) });
  // ---- Concorrenti ----
  let me = s.players.find(p => p.id === ctx.uid), spect = spectating(v, s), focus = spect ? spectTarget(v, s) : me || [...s.players].sort((a, b) => b.stars - a.stars)[0];
  let W = v.world.clientWidth, Hh = v.world.clientHeight, cam = v.camera, vec = v.tmp || (v.tmp = new T.Vector3());
  let impactAge = intro - I_IMPACT;
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) { k = makeRunner(v, p.id); v.runners.set(p.id, k) }
    let tx = lerp(p.px, p.x, alpha), ty = lerp(p.py, p.y, alpha), tz = lerp(p.pz, p.z, alpha);
    if (!k.init || p.id === ctx.uid && !ctx.watch || Math.abs(tx - k.x) + Math.abs(tz - k.z) > 6) { k.x = tx; k.y = ty; k.z = tz; k.init = true }
    else { let q = 1 - Math.exp(-dt * 16); k.x += (tx - k.x) * q; k.y += (ty - k.y) * q; k.z += (tz - k.z) * q }
    let hidden = p.respawn > 0 && s.tick - p.fallT > 4;
    k.g.visible = !hidden; k.g.position.set(k.x, k.y, k.z);
    let seen = v.seen.get(p.id) || {}, near = focus ? Math.abs(p.z - focus.z) + Math.abs(p.x - focus.x) < 40 : true, mine = p.id === ctx.uid, pname = r.players[p.id]?.name || 'Qualcuno';
    if (seen.landT !== undefined && p.landT !== seen.landT && near) { burst(v, k.x, k.y + .05, k.z, 6, '#f4e6cf', 2, 1.2, .45); if (mine) sfx(v, 'land') }
    if (seen.pickT !== undefined && p.pickT !== seen.pickT) {
      let gold = p.pickV > 1; if (near) burst(v, k.x, k.y + 1.4, k.z, gold ? 30 : 16, gold ? '#ffb43a' : '#ffe680', 3.5, 3, .6, gold ? 1.4 : 1);
      if (mine) { sfx(v, gold ? 'gold' : 'star'); if (gold) showBanner(v, '🌟 Stella d\'oro! +3', 1300, 'gold'); let el = v.world.querySelector('#sh-mystars'); el?.classList.remove('pop'); void el?.offsetWidth; el?.classList.add('pop') }
    }
    if (seen.grabAt !== undefined && p.grabAt !== seen.grabAt) { let q = s.players[p.grab]; if (near) sfx(v, 'grab'); if (mine && q) showBanner(v, '💪 Hai afferrato ' + (r.players[q.id]?.name || 'un avversario') + '!', 1000, 'good'); if (q?.id === ctx.uid) showBanner(v, '😱 ' + pname + ' ti ha afferrato!', 1200, 'bad') }
    if (seen.throwT !== undefined && p.throwT !== seen.throwT) { if (near) { sfx(v, 'throw'); burst(v, k.x, k.y + 1, k.z, 10, '#ffffff', 3, 2, .5) } }
    if (seen.dropT !== undefined && p.dropT !== seen.dropT) { if (near) { sfx(v, 'lose'); burst(v, k.x, k.y + 1.3, k.z, 14, '#ffe680', 4, 3, .6) } if (mine) { v.shake = .5; showBanner(v, '💫 Ti sono cadute ' + p.dropN + (p.dropN > 1 ? ' stelle' : ' stella') + '! Riprendile!', 1500, 'bad') } else if (p.shovedBy >= 0 && s.players[p.shovedBy]?.id === ctx.uid) showBanner(v, '⭐ ' + pname + ' ha perso ' + p.dropN + (p.dropN > 1 ? ' stelle' : ' stella') + '! Prendile!', 1400, 'good') }
    if (seen.fallT !== undefined && p.fallT !== seen.fallT) { if (near) burst(v, k.x, -.4, k.z, 26, '#bff3ff', 3, 6, .8, 1.3); if (mine) { sfx(v, 'splash'); showBanner(v, p.dropN ? '🌊 Splash! Hai perso una stella' : '🌊 Splash! Si riparte dalla piazza', 1600, 'bad') } else if (near) sfx(v, 'splash') }
    if (seen.respawn > 0 && p.respawn === 0) { k.pop = 0; if (near) burst(v, k.x, k.y + .8, k.z, 12, '#ffffff', 2.5, 2, .5) }
    v.seen.set(p.id, { landT: p.landT, pickT: p.pickT, grabAt: p.grabAt, throwT: p.throwT, dropT: p.dropT, fallT: p.fallT, respawn: p.respawn });
    // Animazione
    let hv = Math.sqrt(p.vx * p.vx + p.vz * p.vz), moving = hv > .6;
    if (p.grab >= 0) { let q = s.players[p.grab]; if (q) k.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)) }
    else if (moving && p.stun <= 0) k.yaw += angDiff(Math.atan2(-p.vx, -p.vz), k.yaw) * (1 - Math.exp(-dt * 12));
    else if (pre) k.yaw += angDiff(intro > I_IMPACT - 200 && intro < I_IMPACT + 3000 ? Math.atan2(k.x, k.z) : 0, k.yaw) * (1 - Math.exp(-dt * 4));
    k.rig.rotation.set(0, 0, 0); k.g.rotation.y = k.yaw;
    k.phase += dt * (3 + hv * 1.6); let sw = Math.sin(k.phase) * Math.min(1, hv / 5) * .95;
    let aL = -sw * .8, aR = sw * .8, lL = sw, lR = -sw;
    if (!p.ground && p.held < 0) { lL = -.9; lR = .4; aL = aR = -2.4 + Math.sin(wt * 18) * .15 }
    let dizzy = p.stun > 0 && p.held < 0;
    if (pre) {
      // Introduzione: saluti, testa all'insù e spavento allo schianto.
      if (intro < I_KEEPER) { aR = -2.6 + Math.sin(wt * 9 + p.i) * .4; aL = -.2; k.rig.position.y = Math.abs(Math.sin(wt * 4 + p.i)) * .15 }
      else if (intro < I_IMPACT) { k.head.rotation.x = .5; aL = aR = -.4 }
      else if (impactAge < 1500) { dizzy = true; k.rig.rotation.x = -.25; aL = aR = -2.8; k.rig.position.y = impactAge < 300 ? impactAge / 300 * .6 : Math.max(0, .6 - (impactAge - 300) / 400 * .6) }
      else { k.head.rotation.x = 0; if (intro > I_SPREAD_END) { aL = aR = -2.7 + Math.sin(wt * 10 + p.i) * .25; k.rig.position.y = Math.abs(Math.sin(wt * 6 + p.i)) * .3 } }
      if (intro >= I_IMPACT + 1500 || intro < I_KEEPER) k.head.rotation.x = 0;
    } else { k.head.rotation.x = 0; k.rig.position.y = 0 }
    if (dizzy) { k.rig.rotation.y = wt * 14; k.rig.rotation.z = Math.sin(wt * 9) * .25; if (!pre) { aL = -1.2; aR = -1.2 } }
    if (p.grab >= 0) { aL = aR = -2.6; k.rig.rotation.x = -.15; lL = .3; lR = -.2 }
    if (p.held >= 0) { aL = -2.8 + Math.sin(wt * 25) * .6; aR = -2.8 - Math.sin(wt * 25) * .6; lL = Math.sin(wt * 22) * .8; lR = -lL; k.rig.rotation.z = Math.sin(wt * 12) * .3 }
    if (p.throwT > 0 && s.tick - p.throwT < 16 && !p.ground) { k.rig.rotation.x = (s.tick - p.throwT + alpha) * .45 }
    if (m.stage === 'starhuntRecap' && p.ground) { k.rig.position.y = Math.abs(Math.sin(wt * 5 + p.i)) * .4; aL = aR = -2.9 + Math.sin(wt * 10 + p.i) * .2 }
    k.armL.rotation.x = aL; k.armR.rotation.x = aR; k.legL.rotation.x = lL; k.legR.rotation.x = lR;
    k.armL.rotation.z = p.grab >= 0 ? .25 : -.12; k.armR.rotation.z = p.grab >= 0 ? -.25 : .12;
    k.dizzy.visible = dizzy; k.dizzy.rotation.y = wt * 6;
    // Stelline in orbita: una ogni 2 stelle raccolte, fino a 6.
    let ns = Math.min(6, Math.ceil(p.stars / 2)); k.orbit.rotation.y = wt * 2.2;
    k.orbitStars.forEach((o, i) => { o.visible = i < ns; if (i < ns) { let a = i / ns * Math.PI * 2; o.position.set(Math.cos(a) * .75, Math.sin(wt * 3 + i) * .12, Math.sin(a) * .75); o.rotation.y = -a + wt * 4 } });
    k.pop = Math.min(1, k.pop + dt * 3); let sc = k.pop < 1 ? .4 + .6 * (1 - Math.pow(1 - k.pop, 3)) + Math.sin(k.pop * 9) * .08 * (1 - k.pop) : 1; k.g.scale.setScalar(sc);
    let fy = p.ground ? 0 : Math.max(-6, (floorAt(k.x, k.z, k.y) ?? -99) - k.y); k.ring.position.y = fy > -6 ? fy + .04 : -999;
    k.ring.material.opacity = p.immune > 0 && Math.floor(wt * 10) % 2 ? .2 : .75;
    vec.set(k.x, k.y + 2.55, k.z).project(cam);
    let visible = k.g.visible && vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1 && cam.position.distanceTo(k.g.position) < 60 && !(pre && intro < I_FOLLOW - 400);
    k.tagEl.style.display = visible ? 'flex' : 'none';
    if (visible) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(cam.position.distanceTo(k.g.position) * 10)); let tag = '⭐' + p.stars + (p.stun > 0 ? ' 💫' : p.grab >= 0 ? ' 💪' : ''); if (k.shown !== tag) { k.shown = tag; k.cnt.textContent = tag } }
  }
  // ---- Freccia verso la stella più vicina ----
  let fk = focus ? v.runners.get(focus.id) : null, tgt = focus && !pre ? nearestTarget(s, focus) : null;
  v.arrow.visible = !!(fk && tgt && tgt.d > 1.8 && focus.respawn <= 0 && m.stage === 'starhuntPlay');
  if (v.arrow.visible) { let yaw = Math.atan2(-(tgt.x - fk.x), -(tgt.z - fk.z)); v.arrowYaw = v.arrowYaw === undefined ? yaw : v.arrowYaw + angDiff(yaw, v.arrowYaw) * (1 - Math.exp(-dt * 10)); v.arrow.position.set(fk.x, fk.y + .35, fk.z); v.arrow.rotation.y = v.arrowYaw; v.arrow.children[0].position.z = -1.3 - Math.sin(wt * 6) * .12; v.arrow.children[0].children.forEach(c => c.material.color && c.material.side !== T.BackSide && c.material.color.set(tgt.gold ? '#ffa62a' : '#ffe14a')) }
  v.nearInfo = tgt;
  // ---- Animazioni dell'ambiente ----
  v.sea.material.uniforms.time.value = wt; v.sky.material.uniforms.time.value = wt;
  v.beamPiv.rotation.y = wt * .8; v.lamp.material.emissiveIntensity = 1.2 + Math.sin(wt * 3) * .3;
  v.crystals.forEach((c, i) => c.material.emissiveIntensity = .7 + Math.sin(wt * 2 + i) * .35);
  v.palms.forEach((c, i) => { c.rotation.z = Math.sin(wt * .9 + i) * .05; c.rotation.x = Math.cos(wt * .7 + i) * .04 });
  v.boat.rotation.z = Math.sin(wt * .9) * .05; v.boat.rotation.x = Math.sin(wt * .7) * .03; v.boat.position.y = -.35 + Math.sin(wt * 1.1) * .08;
  v.gulls.forEach(gl => { let a = wt * gl.sp + gl.ph; gl.g.position.set(Math.cos(a) * gl.r, gl.h + Math.sin(wt * 1.3 + gl.ph), Math.sin(a) * gl.r - 3); gl.g.rotation.y = -a; gl.g.children.forEach((w, j) => w.rotation.z = (j ? 1 : -1) * (.25 + Math.sin(wt * 7 + gl.ph) * .35)) });
  v.fwater.scale.setScalar(1 + Math.sin(wt * 3) * .01);
  // Getti della fontana.
  let jn = 0; for (let i = 0; i < 60; i++) { let u = (wt * .9 + i / 60) % 1, a = i / 60 * Math.PI * 2 * 6, rr = u * 1.1, y = 1.75 + u * 2.2 - u * u * 2.6; v.dm.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); v.dm.scale.setScalar(1 - u * .5); v.dm.rotation.set(0, 0, 0); v.dm.updateMatrix(); v.jets.setMatrixAt(jn++, v.dm.matrix) } v.jets.instanceMatrix.needsUpdate = true;
  // Nonno Faro: saluta, poi guarda col cannocchiale.
  let K = v.keeper, look = pre && intro >= I_KEEPER + 1100 && intro < I_IMPACT + 800;
  K.armR.rotation.x = look ? -2.5 : -2.6 + Math.sin(wt * 6) * .5 * (pre && intro < I_KEEPER ? 1 : .3); K.armR.rotation.z = look ? .45 : .15; K.scope.visible = look; K.head.rotation.x = look ? .55 : 0; K.armL.rotation.x = look ? -1.6 : -.15;
  K.g.rotation.y += angDiff(look ? .6 : pre && intro < I_IMPACT + 800 ? Math.atan2(-1.9, -3.2) : Math.PI * .1, K.g.rotation.y) * (1 - Math.exp(-dt * 5));
  K.rig.position.y = !look ? Math.abs(Math.sin(wt * 3)) * .05 : 0; if (pre && impactAge > 0 && impactAge < 900) { K.rig.position.y = Math.sin(impactAge / 900 * Math.PI) * .5 }
  updateParticles(v, dt);
  // ---- Telecamera ----
  if (focus && v.lastFocus !== focus.id) { if (v.lastFocus !== undefined && !pre) v.camInit = false; v.lastFocus = focus.id }
  let f = fk, tx = f ? f.x : 0, ty = f ? f.y : 0, tz = f ? f.z : 0, portrait = v.camera.aspect < .9;
  let want = new T.Vector3(tx, ty + (portrait ? 10.5 : 8.6), tz + (portrait ? 10.5 : 9.2)), lk = new T.Vector3(tx, ty + .8, tz - 2.6), smooth = 6;
  if (pre && intro < I_FOLLOW + 1400) {
    smooth = 2.6;
    if (intro < I_KEEPER) { let a = 2.0 + intro / 1000 * .32, rad = portrait ? 58 : 46; want.set(Math.sin(a) * rad, 21, Math.cos(a) * rad - 3); lk.set(0, 1.5, -3); if (!v.introCam) { v.introCam = 1; v.camInit = false } }
    else if (intro < I_COMET + 500) { let kp = v.keeper.g.position, up = clamp((intro - I_KEEPER - 1100) / 900, 0, 1); want.set(kp.x + 1.9 + up * .6, kp.y + 1.5 + up * .3, kp.z + 3.2 + up * 1.2); lk.set(kp.x - .2 - up * 1.4, kp.y + 1.7 + up * 3.5, kp.z - up * 3); smooth = 4; if (v.introCam !== 2) { v.introCam = 2; v.camInit = false } }
    else if (intro < I_IMPACT + 400) { let [cx, cy, cz] = cometPos(Math.min(intro, I_IMPACT - 1)); want.set(13, 10, portrait ? 30 : 24); lk.set(lerp(cx, 0, .45), lerp(cy, 1, .45), lerp(cz, 0, .45)); if (v.introCam !== 3) { v.introCam = 3; v.camInit = false } }
    else if (intro < I_SPREAD_END) { want.set(0, portrait ? 44 : 34, portrait ? 34 : 28); lk.set(0, 0, -3); smooth = 1.8 }
    else if (intro < I_FOLLOW) { want.set(0, portrait ? 40 : 30, portrait ? 32 : 26); lk.set(0, 0, -3); smooth = 1.6 }
  }
  if (!v.camInit) { cam.position.copy(want); v.look = lk.clone(); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, q); v.look.lerp(lk, q * 1.3) }
  if (cam.position.y < .8) cam.position.y = .8;
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .6; cam.position.y += (Math.random() - .5) * v.shake * .5 }
  cam.lookAt(v.look);
  v.sky.position.copy(cam.position);
  v.sun.position.set(tx - 25, ty + 50, tz + 30); v.sun.target.position.set(tx, ty, tz - 4);
  // Edifici trasparenti se coprono il personaggio seguito.
  let head = new T.Vector3(tx, ty + 1, tz);
  for (let o of v.fade) { let hit = f && !(pre && intro < I_FOLLOW) && segHitsBox(cam.position, head, o.box), want2 = hit ? .28 : 1; o.op += (want2 - o.op) * (1 - Math.exp(-dt * 10)); for (let mm of o.mats) { mm.opacity = o.op; mm.depthWrite = o.op > .95 } }
  v.renderer.render(v.scene, cam);
}

function spectating(v, s) { let m = v.r.mini, me = s.players.find(p => p.id === v.ctx.uid); return m.stage === 'starhuntPlay' && v.ctx.now() >= m.startsAt && (!me || !!v.r.players[v.ctx.uid]?.cpu) }
function spectTarget(v, s) {
  let others = s.players.filter(p => p.id !== v.ctx.uid), w = others.find(p => p.id === v.watch);
  if (!w) { w = [...others].sort((a, b) => b.stars - a.stars)[0]; if (w) v.watch = w.id }
  return w || s.players[0];
}
function showBanner(v, text, ms, kind) {
  let b = v.world.querySelector('#sh-banner'); if (!b) return;
  b.textContent = text; b.className = 'sh-banner' + (kind ? ' ' + kind : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + RECAP, medal = ['🥇', '🥈', '🥉'];
  v.world.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">CACCIA TERMINATA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid && !ctx.watch ? ' (tu)' : ''}</b><em>⭐ ${x.score} ${x.score === 1 ? 'stella' : 'stelle'}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.world.append(el); sfx(v, 'end'); if (v.confetti) confetti(v, v.camera ? v.camera.position.x : 0, 6, v.camera ? v.camera.position.z - 9 : 0, 120);
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
function hud(v, s, now, intro) {
  let r = v.r, ctx = v.ctx, m = r.mini, q = sel => v.world.closest('.sh-wrap')?.querySelector(sel) || v.world.querySelector(sel);
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let me = s.players.find(p => p.id === ctx.uid), started = now >= m.startsAt, spect = started && spectating(v, s);
  v.world.classList.toggle('spectating', spect);
  let who = spect ? spectTarget(v, s) : me, left = m.deadline - now, rain = started && s.tick >= RAIN_AT && m.stage === 'starhuntPlay';
  set('#sh-clock', fmt(started ? Math.max(0, Math.min(STARHUNT_MS, left)) : STARHUNT_MS));
  set('#sh-note', m.stage === 'starhuntRecap' ? 'CACCIA FINITA' : rain ? 'PIOGGIA DI STELLE!' : started ? 'A CACCIA!' : 'VIA TRA ' + Math.max(0, Math.ceil((m.startsAt - now) / 1000)) + ' s');
  q('#sh-clockbox')?.classList.toggle('rain', rain); q('#sh-rain')?.classList.toggle('on', rain);
  if (rain) once(v, 'rain', () => { sfx(v, 'rain'); showBanner(v, '🌠 PIOGGIA DI STELLE! Più stelle e più stelle d\'oro', 2600, 'gold') });
  if (started && left <= 10000 && left > 0) once(v, 'ten', () => showBanner(v, '⏰ Ultimi 10 secondi!', 1200));
  let cnt = q('#sh-count'), ls = (m.startsAt - now) / 1000;
  if (cnt) { let show = ls > -.8 && ls <= 3.2; cnt.style.display = show ? 'grid' : 'none'; let txt = ls > 0 ? String(Math.ceil(ls)) : 'VIA!'; let sp = cnt.querySelector('span'); if (sp.textContent !== txt) { sp.textContent = txt; if (show) sfx(v, ls > 0 ? 'count' : 'go') } }
  let rows = [...s.players].sort((a, b) => b.stars - a.stars || b.got - a.got || a.i - b.i);
  if (who) {
    set('#sh-my', who.stars); set('#sh-pos', (rows.indexOf(who) + 1) + '°');
    let ar = AREAS[areaAt(who.x, who.z)]; set('#sh-zicon', ar.icon); set('#sh-zname', who === me ? ar.name : (r.players[who.id]?.name || '') + ' · ' + ar.name);
  }
  let near = v.nearInfo, ne = q('#sh-near');
  if (ne) { ne.style.opacity = started && near && m.stage === 'starhuntPlay' ? '1' : '0'; if (near) set('#sh-near', (near.gold ? '🌟 Stella d\'oro più vicina · ' : '🧭 Stella più vicina · ') + Math.max(1, Math.round(near.d)) + ' m') }
  if (me && !spect) {
    let sb = q('#sh-shove'), cdEl = q('#sh-cd');
    if (sb) { cdEl.style.setProperty('--cd', (me.cd > 0 ? me.cd / SHOVE_CD * 100 : 0) + '%'); sb.disabled = !playing(v) }
    let hint = q('#sh-hint'), victim = playing(v) && me.cd <= 0 && me.grab < 0 && me.held < 0 ? nearest(s, me) : null;
    if (hint) { hint.style.display = victim && victim.stars > 0 ? 'block' : 'none'; if (victim) hint.textContent = (MOBILE ? '💪 SPINTONA! ' : '💪 Premi E! ') + (r.players[victim.id]?.name || '') + ' ha ⭐' + victim.stars }
  }
  if (spect && who) { let nm = q('#sh-spec-name'), t = (r.players[who.id]?.name || 'Concorrente') + ' · ⭐' + who.stars; if (nm && nm.textContent !== t) nm.textContent = t; q('#sh-spec-bar')?.style.setProperty('--ink', ctx.color(who.id)) }
  if (now - v.hudAt > 160) {
    v.hudAt = now;
    let root = q('#sh-ranks');
    if (root) {
      let html = rows.map((p, i) => `<div class="sh-rank ${p.id === ctx.uid ? 'me' : ''}"><span class="sh-dot" style="--ink:${ctx.color(p.id)}"></span><b>${i + 1}° · ${esc(r.players[p.id]?.name || 'Concorrente')}${p.id === ctx.uid && !ctx.watch ? ' (tu)' : ''}</b><em>⭐ ${p.stars}</em></div>`).join('');
      if (root._h !== html) { root._h = html; root.innerHTML = html }
    }
  }
}

// Solo per i test automatici (simulazione senza grafica).
export const __starhuntTest = { SPOTS, floorAt, topAt, blocked, groundAt, cpuMask, TICKS };
