// Star Party · Ladri di galline
// Una fattoria 3D: ogni concorrente ha il suo recinto, del suo colore, lungo lo steccato. In mezzo all'aia c'è il
// pollaio da cui escono galline libere (e verso la fine due galline d'oro, che valgono 3). Prendi le galline al volo
// (scappano!), ruba quelle che stanno nei recinti degli altri e portale nel TUO recinto: puoi portarne fino a 3
// in testa, ma più ne porti più sei lento. Con la SPINTA travolgi chi ti passa davanti: se porta delle galline
// gli cadono tutte e scappano via. Dopo 1:30 vince chi ha più galline nel recinto.
// Personaggi e visuale come in Tronchi Rotanti e Caccia alle stelle.
// VERSIONE PLUS (Partita libera Plus, r.plus): al posto del pollaio c'è la collina di Re Polly, il re del pollaio.
// Ogni 20 secondi Re Polly teletrasporta tutti sulla sua collina (spaventati, fermi), conta le galline di ognuno
// (nel recinto + in testa) e chi ne ha meno viene mangiato ed è eliminato. Nessuna classifica: le galline degli
// altri sono ???. Vince l'ultimo rimasto; gli altri in ordine inverso di eliminazione.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria di sistema). I comandi viaggiano come quelli di Ruba Corona (crownKey /
// crownInputs, azione crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=6';

export const HENS_MS = 90000;
export const HENS_DT = 50;
const DT = HENS_DT, TICKS = HENS_MS / DT, SUB = 2, SDT = DT / 1000 / SUB;
const TOUR = 7600, GRACE = 4000, END_SHOW = 2500;
const RUN = 7.2, R = .45, ACC = 60;
const CARRY_MAX = 3, CARRY_SLOW = .09, PICK_R = 1.05, PICK_CD = 4;
const DASH_T = 6, DASH_V = 15, DASH_CD = 50, HIT_R = 1.2, STUN_T = 18, TACKLE_IMM = 30;
const HEN_R = .3, HEN_WALK = 1.4, HEN_FLEE = 4.6, FLEE_R = 3.2, PEN_FLEE = 2.4, PEN_FLEE_R = 2.2;
const HATCH_EVERY = 120, GOLD_AT = [1200, 1500], HEN_MAX = 64;
export const HENS_GOLD_AT = GOLD_AT;
const PW = 2.7, PD = 2.4, GATE = 1.35;
// Plus: un ciclo = 20 s di gioco + POLLY_T tick sulla collina (teletrasporto, conta a P_COUNT, pasto a P_EAT).
// Evento (11 s): 0 chiamata e paura · P_COUNT inizia la conta, un concorrente alla volta (P_REV tick in tutto)
// · P_JUDGE verdetto (meno galline / pareggio con estrazione a sorte) · P_EAT pasto · P_AFTER tick per l'animazione.
const POLLY_PLAY = 400, POLLY_T = 270, CYCLE = POLLY_PLAY + POLLY_T, P_COUNT = 34, P_REV = 96, P_JUDGE = P_COUNT + P_REV + 12, P_EAT = P_JUDGE + 70, P_AFTER = 34, HILL_R = 3.3;
export const HENS_POLLY = { PLAY: POLLY_PLAY, T: POLLY_T, CYCLE, COUNT: P_COUNT, REV: P_REV, JUDGE: P_JUDGE, EAT: P_EAT, AFTER: P_AFTER };
// Tick (dall'inizio dell'evento) in cui Re Polly rivela il conto del j-esimo di n concorrenti.
export const pollyRevealAt = (j, n) => P_COUNT + 8 + Math.floor(j * (P_REV - 8) / Math.max(1, n));
const isPlus = r => !!r?.plus;
// Ultimo tick della versione Plus con n concorrenti: n-1 pasti, l'ultimo chiude la sfida.
export const hensPlusTicks = n => Math.max(1, n - 1) * CYCLE - POLLY_T + P_EAT + P_AFTER;
// Evento di Re Polly in corso al tick t (k = numero del pasto da 1, a = tick dall'inizio) oppure null.
export function hensPolly(t, n) { let k = Math.floor(t / CYCLE) + 1, a = t - (k * CYCLE - POLLY_T); return a >= 0 && k <= n - 1 ? { k, a } : null }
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
// Maschera: bit 0-3 direzione, bit 4-5 intensità, bit 7 SPINTA (bit 6 libero).
export const hensValidMask = m => Number.isInteger(m) && m >= 0 && m <= 255;
export function hensMaskFor(vx, vz, dash) {
  let len = Math.sqrt(vx * vx + vz * vz), lvl = len >= RUN * .85 ? 3 : len >= RUN * .55 ? 2 : len >= RUN * .18 ? 1 : 0, best = 0, bd = -9;
  if (lvl) for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * vx + DIRS[i][1] * vz; if (d > bd) { bd = d; best = i } }
  return (lvl ? best | lvl << 4 : 0) | (dash ? 128 : 0);
}

// ---------------------------------------------------------------------------------------------
// L'aia: recinti lungo il bordo, pollaio al centro, covoni di fieno tra un recinto e l'altro
// ---------------------------------------------------------------------------------------------
const layouts = new Map();
export function hensLayout(n) {
  if (layouts.has(n)) return layouts.get(n);
  let A = 15 + n * 1.25, RP = A - PD - .5, pens = [], segs = [], hsegs = [], circles = [];
  for (let i = 0; i < n; i++) {
    let a = HPI + i / n * TAU, cs = dcos(a), sn = dsin(a);
    let P = { i, a, cx: cs * RP, cz: sn * RP, nx: -cs, nz: -sn, tx: -sn, tz: cs };
    P.fx = P.cx + P.nx * (PD + 1.4); P.fz = P.cz + P.nz * (PD + 1.4);
    pens.push(P);
    const W = (u, w) => [P.cx + u * P.tx + w * P.nx, P.cz + u * P.tz + w * P.nz];
    const seg = (u0, w0, u1, w1, list) => { let [ax, az] = W(u0, w0), [bx, bz] = W(u1, w1); list.push({ ax, az, bx, bz, pen: i }) };
    for (let L of [segs, hsegs]) { seg(-PW, -PD, PW, -PD, L); seg(-PW, -PD, -PW, PD, L); seg(PW, -PD, PW, PD, L); seg(-PW, PD, -GATE, PD, L); seg(GATE, PD, PW, PD, L) }
    seg(-GATE, PD, GATE, PD, hsegs); // per le galline libere il cancello è chiuso
  }
  circles.push({ x: 0, z: 0, r: 1.9, k: 'house' });
  for (let i = 0; i < n; i++) { let a = HPI + (i + .5) / n * TAU, rr = A * .56; circles.push({ x: dcos(a) * rr, z: dsin(a) * rr, r: .95, k: 'hay' }) }
  let L = { n, A, RP, pens, segs, hsegs, circles };
  layouts.set(n, L); return L;
}
function local(P, x, z) { let dx = x - P.cx, dz = z - P.cz; return [dx * P.tx + dz * P.tz, dx * P.nx + dz * P.nz] }
export function hensInPen(P, x, z, m = 0) { let [u, w] = local(P, x, z); return u > -PW + m && u < PW - m && w > -PD + m && w < PD - m }
function penAt(L, x, z, m = 0) { for (let P of L.pens) if (hensInPen(P, x, z, m)) return P.i; return -1 }
function collide(o, rad, L, segs, bounce = 0) {
  for (let c of L.circles) {
    let dx = o.x - c.x, dz = o.z - c.z, d2 = dx * dx + dz * dz, mn = c.r + rad;
    if (d2 >= mn * mn) continue;
    let d = Math.sqrt(d2); if (d < 1e-6) { dx = 1; dz = 0; d = 1 }
    let nx = dx / d, nz = dz / d; o.x = c.x + nx * mn; o.z = c.z + nz * mn;
    let vn = o.vx * nx + o.vz * nz; if (vn < 0) { o.vx -= nx * vn * (1 + bounce); o.vz -= nz * vn * (1 + bounce) }
  }
  for (let s of segs) {
    let ex = s.bx - s.ax, ez = s.bz - s.az, l2 = ex * ex + ez * ez, k = ((o.x - s.ax) * ex + (o.z - s.az) * ez) / l2;
    k = clampN(k, 0, 1); let px = s.ax + ex * k, pz = s.az + ez * k, dx = o.x - px, dz = o.z - pz, d2 = dx * dx + dz * dz;
    if (d2 >= rad * rad) continue;
    let d = Math.sqrt(d2), nx, nz;
    if (d < 1e-6) { let l = Math.sqrt(l2); nx = -ez / l; nz = ex / l; d = 0 } else { nx = dx / d; nz = dz / d }
    o.x = px + nx * rad; o.z = pz + nz * rad;
    let vn = o.vx * nx + o.vz * nz; if (vn < 0) { o.vx -= nx * vn * (1 + bounce); o.vz -= nz * vn * (1 + bounce) }
  }
  let d2 = o.x * o.x + o.z * o.z, lim = L.A - rad;
  if (d2 > lim * lim) { let d = Math.sqrt(d2), nx = o.x / d, nz = o.z / d; o.x = nx * lim; o.z = nz * lim; let vn = o.vx * nx + o.vz * nz; if (vn > 0) { o.vx -= nx * vn * (1 + bounce); o.vz -= nz * vn * (1 + bounce) } }
}

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.hensIds || r.order }
function layoutOf(r) { return hensLayout(ids(r).length) }
function ticksOf(r) { return isPlus(r) ? hensPlusTicks(ids(r).length) : TICKS }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash((r.mini.crownKey || 'x') + '|' + id);
  let skill = clampN(r.players[id]?.cpuSkill ?? (.45 + .4 * unit(base) + .2 * (unit(seed) - .5)), .3, .97);
  return { seed, skill, aggr: unit(base ^ 0x51c4af), mul: .86 + .1 * skill };
}
function newHen(s, x, z, st, own, val) {
  let h = { id: s.hens.length, x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0, st, own, by: -1, val, arm: 0, wd: 0, ws: 0, wt: 0, flee: 0, born: s.tick };
  s.hens.push(h); return h;
}
function initial(r) {
  let list = ids(r), n = list.length, L = layoutOf(r), seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, hens: [], hatched: 0, plus: isPlus(r), T: ticksOf(r), alive: n, polly: null };
  s.players = list.map((id, i) => {
    let P = L.pens[i], a = profile(r, id), x = P.fx, z = P.fz;
    return { id, i, x, z, px: x, pz: z, vx: 0, vz: 0, fx: P.nx, fz: P.nz, mv: 0, mask: 0, prev: 0, cpu: false, stun: 0, imm: 0, cd: 0, dash: 0, ddx: 0, ddz: 0, pickCd: 0, carry: [], score: 0, out: 0, owned: 0, steals: 0, lost: 0, tackles: 0, caught: 0, dropped: 0, grabs: 0,
      skill: a.skill, aggr: a.aggr, mul: a.mul, seed: a.seed, tg: -1, tgT: 0, want: 1, fails: 0, ban: -1, banT: 0, stk: 0, side: 0, sideT: 0, chkT: 0, chkD: 0, foe: -1 };
  });
  // Due galline per recinto e un bel gruppo libero attorno al pollaio.
  for (let P of L.pens) for (let k = 0; k < 2; k++) { let u = k ? 1.1 : -1.1, w = -.9; newHen(s, P.cx + u * P.tx + w * P.nx, P.cz + u * P.tz + w * P.nz, 1, P.i, 1) }
  let nf = n + 3;
  for (let k = 0; k < nf; k++) { let a = (k + .5) / nf * TAU, rr = 3.4 + (k % 2) * 1.6; newHen(s, dcos(a) * rr, dsin(a) * rr, 0, -1, 1) }
  for (let h of s.hens) { h.wd = Math.floor(roll(seed, h.id, 1) * 16) & 15; h.wt = 5 + Math.floor(roll(seed, h.id, 2) * 30) }
  return s;
}
function ev(s, k, p, x, z, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', x: x ?? p?.x ?? 0, z: z ?? p?.z ?? 0, ...extra }); if (s.ev.length > 60) s.ev.splice(0, s.ev.length - 60) }
function dropAll(s, p, t) {
  let n = p.carry.length; if (!n) return 0;
  p.carry.forEach((hid, k) => {
    let h = s.hens[hid], d = DIRS[(k * 5 + t + p.i * 3) % 16];
    h.st = 0; h.by = -1; h.own = -1; h.arm = 14; h.x = p.x; h.z = p.z; h.px = p.x; h.pz = p.z; h.vx = h.vz = 0; h.kx = d[0] * 6; h.kz = d[1] * 6; h.flee = 0;
  });
  p.carry = []; p.dropped += n; return n;
}
function move(s, p, L) {
  let lvl = p.mask >> 4 & 3, dir = DIRS[p.mask & 15], tx = 0, tz = 0, acc = ACC;
  if (p.stun > 0) { tx = 0; tz = 0; acc = 9 }
  else if (p.dash > 0) { tx = p.ddx * DASH_V; tz = p.ddz * DASH_V; acc = 400 }
  else if (lvl) { let sp = RUN * SPEEDS[lvl] * (1 - CARRY_SLOW * p.carry.length) * (p.cpu ? p.mul : 1); tx = dir[0] * sp; tz = dir[1] * sp }
  let lim = acc * SDT, ax = tx - p.vx, az = tz - p.vz, al = Math.sqrt(ax * ax + az * az);
  if (al > lim) { ax = ax / al * lim; az = az / al * lim } p.vx += ax; p.vz += az;
  p.x += p.vx * SDT; p.z += p.vz * SDT;
  collide(p, R, L, L.segs);
}
function step(r, s, L, maps) {
  let t = ++s.tick, all = s.players, P = s.plus ? all.filter(p => !p.out) : all, H = s.hens;
  // Re Polly (solo Plus): teletrasporto sulla collina, tutti fermi e spaventati, conta e pasto.
  let ph = s.plus ? hensPolly(t, all.length) : null; s.polly = ph;
  if (ph && ph.a === 0) {
    P.forEach((p, j) => { let a = HPI + (j + .5) / P.length * TAU; p.x = p.px = dcos(a) * HILL_R; p.z = p.pz = dsin(a) * HILL_R; p.vx = p.vz = 0; p.fx = -dcos(a); p.fz = -dsin(a); p.dash = 0; p.stun = 0; p.mask = 0 });
    ev(s, 'pcall', null, 0, 0, { round: ph.k });
  }
  if (ph) {
    for (let p of P) { p.mv = 0; p.px = p.x; p.pz = p.z; p.vx = p.vz = 0; p.mask = 0; p.prev = 0; p.cpu = cpuAt(r, p.id, t); if (p.cd > 0) p.cd--; if (p.pickCd > 0) p.pickCd--; if (p.imm > 0) p.imm-- }
    if (ph.a === P_COUNT) {
      // La conta: tutti fermi, quindi i numeri non cambiano più. Ordine di rivelazione casuale, vittima già decisa
      // (tra i pari merito, a sorte), ma svelata solo al verdetto.
      let cnt = p => { let n = p.score; for (let hid of p.carry) n += H[hid].val; return n }, low = Infinity;
      for (let p of P) { p.owned = cnt(p); if (p.owned < low) low = p.owned }
      let order = P.map(p => p.id), tied = P.filter(p => p.owned === low).map(p => p.id);
      for (let i = order.length - 1; i > 0; i--) { let j = Math.floor(roll(s.seed, ph.k * 31 + i, 555) * (i + 1)) % (i + 1);[order[i], order[j]] = [order[j], order[i]] }
      let vic = tied[Math.floor(roll(s.seed, ph.k, 777) * tied.length) % tied.length];
      s.pc = { k: ph.k, order, n: Object.fromEntries(P.map(p => [p.id, p.owned])), low, tied, vic };
      ev(s, 'pcount', null, 0, 0, { round: ph.k });
    }
    if (s.pc && s.pc.k === ph.k) {
      let pc = s.pc;
      pc.order.forEach((id, j) => { if (ph.a === pollyRevealAt(j, pc.order.length)) ev(s, 'preveal', all.find(p => p.id === id), 0, 0, { round: ph.k, cnt: pc.n[id], j }) });
      if (ph.a === P_JUDGE) ev(s, pc.tied.length > 1 ? 'ptie' : 'plow', null, 0, 0, { round: ph.k, cnt: pc.low, tied: pc.tied.length });
      if (ph.a === P_EAT) {
        let vic = all.find(p => p.id === pc.vic);
        dropAll(s, vic, t); vic.out = t; s.alive--;
        ev(s, 'peat', vic, vic.x, vic.z, { round: ph.k, tie: pc.tied.length > 1, cnt: pc.low });
      }
      if (ph.a >= P_EAT + P_AFTER && s.alive <= 1 && !s.end) s.end = t;
    }
    hensMove(s, L, t, H, all);
    if (ph.a === POLLY_T - 1) { ev(s, 'pgo', null, 0, 0, { round: ph.k }); hatch(s, t, 3) }
    return;
  }
  for (let p of P) {
    let dx = p.x - p.px, dz = p.z - p.pz; p.mv = Math.sqrt(dx * dx + dz * dz);
    p.px = p.x; p.pz = p.z; p.cpu = cpuAt(r, p.id, t); p.prev = p.mask;
    if (p.cpu) p.mask = cpuMask(s, L, p, P);
    else { let m = maps.get(p.id)?.get(t); if (m !== undefined) p.mask = m }
    if (p.stun > 0) p.stun--; if (p.imm > 0) p.imm--; if (p.cd > 0) p.cd--; if (p.pickCd > 0) p.pickCd--;
    let lvl = p.mask >> 4 & 3; if (lvl && p.stun <= 0) { let d = DIRS[p.mask & 15]; p.fx = d[0]; p.fz = d[1] }
    if ((p.mask & 128) && !(p.prev & 128) && p.cd <= 0 && p.stun <= 0) { p.dash = DASH_T; p.cd = DASH_CD; p.ddx = p.fx; p.ddz = p.fz; ev(s, 'dash', p) }
  }
  for (let k = 0; k < SUB; k++) {
    for (let p of P) move(s, p, L);
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      let p = P[a], q = P[b], dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz, mn = 2 * R;
      if (d2 >= mn * mn) continue;
      let d = Math.sqrt(d2); if (d < 1e-5) { dx = (b - a) * .01; dz = .01; d = Math.sqrt(dx * dx + dz * dz) }
      let o = (mn - d) / 2 / d; p.x -= dx * o; p.z -= dz * o; q.x += dx * o; q.z += dz * o;
      collide(p, R, L, L.segs); collide(q, R, L, L.segs);
    }
  }
  // SPINTA: chi viene travolto resta stordito e perde tutte le galline che porta.
  for (let p of P) {
    if (p.dash <= 0) continue;
    for (let q of P) {
      if (q === p || q.imm > 0) continue;
      let dx = q.x - p.x, dz = q.z - p.z; if (dx * dx + dz * dz > HIT_R * HIT_R) continue;
      q.stun = STUN_T; q.imm = TACKLE_IMM; q.vx = p.ddx * 9; q.vz = p.ddz * 9;
      let n = dropAll(s, q, t); p.tackles++; p.dash = 0; p.vx *= .2; p.vz *= .2;
      ev(s, 'hit', q, q.x, q.z, { by: p.id, n });
      break;
    }
    if (p.dash > 0) p.dash--;
  }
  // Prendere e consegnare le galline.
  for (let p of P) {
    if (p.stun <= 0 && p.pickCd <= 0 && p.carry.length < CARRY_MAX) {
      let best = null, bd = PICK_R * PICK_R;
      for (let h of H) {
        if (h.st === 2 || (h.st === 0 && h.arm > 0) || (h.st === 1 && h.own === p.i)) continue;
        let dx = h.x - p.x, dz = h.z - p.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = h }
      }
      if (best) {
        let from = best.st === 1 ? best.own : -1;
        best.st = 2; best.by = p.i; best.own = -1; best.kx = best.kz = 0; p.carry.push(best.id); p.pickCd = PICK_CD; p.grabs++; p.fails = 0;
        if (from >= 0) { p.steals++; all[from].lost++; ev(s, 'steal', p, best.x, best.z, { from: all[from].id, gold: best.val > 1 }) }
        else ev(s, 'grab', p, best.x, best.z, { gold: best.val > 1 });
      }
    }
    if (p.carry.length && hensInPen(L.pens[p.i], p.x, p.z, .15)) {
      let n = p.carry.length, pts = 0, Pn = L.pens[p.i];
      p.carry.forEach((hid, k) => { let h = H[hid]; h.st = 1; h.own = p.i; h.by = -1; let u = (k - (n - 1) / 2) * .7; h.x = p.x + Pn.tx * u - Pn.nx * .4; h.z = p.z + Pn.tz * u - Pn.nz * .4; h.px = h.x; h.pz = h.z; h.vx = h.vz = 0; pts += h.val });
      p.carry = []; p.caught += n; p.tg = -1; p.want = 1 + Math.floor(roll(p.seed, p.caught, 9) * (1.4 + p.skill * 1.7));
      ev(s, 'dep', p, p.x, p.z, { n, pts });
    }
  }
  hensMove(s, L, t, H, all);
  // Dal pollaio escono nuove galline; verso la fine arrivano le galline d'oro.
  if (t % HATCH_EVERY === 0 && t < s.T - 40) { let free = 0; for (let h of H) if (h.st === 0) free++; if (free < P.length + 3) hatch(s, t, 1) }
  if (!s.plus && GOLD_AT.includes(t)) hatch(s, t, 3);
  if (!s.end && t >= s.T) s.end = t;
}
function hatch(s, t, val) {
  let H = s.hens; if (H.length >= HEN_MAX) return null;
  let a = roll(s.seed, t, 501) * TAU, cs = dcos(a), sn = dsin(a), rr = s.plus ? 2.4 : 2.4, h = newHen(s, cs * rr, sn * rr, 0, -1, val);
  h.kx = cs * 5; h.kz = sn * 5; h.arm = 6; h.wd = Math.floor(roll(s.seed, t, 502) * 16) & 15; h.wt = 10; s.hatched++;
  ev(s, val > 1 ? 'gold' : 'hatch', null, h.x, h.z, { hen: h.id }); return h;
}
// Galline: girano a caso e scappano da chi si avvicina. Poi si ricalcolano le galline nei recinti.
function hensMove(s, L, t, H, all) {
  let P = s.plus ? all.filter(p => !p.out) : all;
  for (let h of H) {
    h.px = h.x; h.pz = h.z;
    if (h.st === 2) { let p = all[h.by]; h.x = p.x; h.z = p.z; h.vx = p.vx; h.vz = p.vz; continue }
    if (h.arm > 0) h.arm--;
    let pen = h.st === 1 ? L.pens[h.own] : null, rr = pen ? PEN_FLEE_R : FLEE_R, best = null, bd = rr * rr;
    for (let q of P) {
      if (q.stun > 0 || (pen && q.i === h.own)) continue;
      let dx = h.x - q.x, dz = h.z - q.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = q }
    }
    let tx = 0, tz = 0;
    if (best) {
      let dx = h.x - best.x, dz = h.z - best.z, d = Math.sqrt(bd) || 1, sp = pen ? PEN_FLEE : HEN_FLEE * (h.val > 1 ? 1.12 : 1);
      // Una gallina spaventata scarta un po' di lato: è più difficile da acchiappare.
      let side = roll(s.seed, h.id, Math.floor(t / 12)) < .5 ? -.45 : .45;
      tx = (dx / d - dz / d * side) * sp; tz = (dz / d + dx / d * side) * sp; h.flee = 6;
    } else {
      if (h.flee > 0) h.flee--;
      if (--h.wt <= 0) { h.wd = Math.floor(roll(s.seed, t, h.id * 7 + 1) * 16) & 15; h.ws = roll(s.seed, t, h.id * 7 + 2) < .35 ? 0 : HEN_WALK * (pen ? .55 : 1); h.wt = 16 + Math.floor(roll(s.seed, t, h.id * 7 + 3) * 40) }
      tx = DIRS[h.wd][0] * h.ws; tz = DIRS[h.wd][1] * h.ws;
    }
    h.vx += (tx - h.vx) * .35; h.vz += (tz - h.vz) * .35;
    let o = { x: h.x + (h.vx + h.kx) * DT / 1000, z: h.z + (h.vz + h.kz) * DT / 1000, vx: h.vx, vz: h.vz };
    h.kx *= .82; h.kz *= .82; if (h.kx * h.kx + h.kz * h.kz < .01) h.kx = h.kz = 0;
    if (pen) {
      let [u, w] = local(pen, o.x, o.z), m = .35, cu = clampN(u, -PW + m, PW - m), cw = clampN(w, -PD + m, PD - m);
      if (cu !== u || cw !== w) { if (cu !== u) h.wd = (h.wd + 8) & 15; o.x = pen.cx + cu * pen.tx + cw * pen.nx; o.z = pen.cz + cu * pen.tz + cw * pen.nz }
    } else {
      collide(o, HEN_R, L, L.hsegs, .3);
      if (o.vx !== h.vx || o.vz !== h.vz) { h.wt = Math.min(h.wt, 3) }
    }
    h.x = o.x; h.z = o.z; h.vx = o.vx; h.vz = o.vz;
    // Una gallina libera che resta dentro un recinto (caduta a un ladro travolto lì dentro) diventa di quel recinto.
    if (h.st === 0) { let k = penAt(L, h.x, h.z, .2); if (k >= 0) { h.st = 1; h.own = k; h.arm = 0; h.kx = h.kz = 0; ev(s, 'back', all[k], h.x, h.z) } }
  }
  // Le galline non si sovrappongono troppo.
  for (let a = 0; a < H.length; a++) {
    let h = H[a]; if (h.st === 2) continue;
    for (let b = a + 1; b < H.length; b++) {
      let g = H[b]; if (g.st === 2 || g.st !== h.st || g.own !== h.own) continue;
      let dx = g.x - h.x, dz = g.z - h.z, d2 = dx * dx + dz * dz; if (d2 >= .36 || d2 < 1e-8) continue;
      let d = Math.sqrt(d2), o = (.6 - d) / 2 / d * .5; h.x -= dx * o; h.z -= dz * o; g.x += dx * o; g.z += dz * o;
    }
    if (h.st === 1) { let pen = L.pens[h.own], [u, w] = local(pen, h.x, h.z), m = .35, cu = clampN(u, -PW + m, PW - m), cw = clampN(w, -PD + m, PD - m); h.x = pen.cx + cu * pen.tx + cw * pen.nx; h.z = pen.cz + cu * pen.tz + cw * pen.nz }
  }
  for (let p of all) p.score = 0;
  for (let h of H) if (h.st === 1) all[h.own].score += h.val;
}

// ---------------------------------------------------------------------------------------------
// CPU
// ---------------------------------------------------------------------------------------------
// Percorso verso un punto dentro al recinto k (o fuori da tutti i recinti se k < 0): si passa sempre dal cancello.
function route(L, p, k, gx, gz) {
  let m = penAt(L, p.x, p.z, -.1);
  if (m >= 0 && m !== k) { let Q = L.pens[m], [u, w] = local(Q, p.x, p.z); return w > PD - .6 && Math.abs(u) < GATE - .3 ? detour(L, p, Q.fx, Q.fz, m) : [Q.cx + Q.nx * (PD - .3), Q.cz + Q.nz * (PD - .3)] }
  if (k < 0 || m === k) return m === k ? [gx, gz] : detour(L, p, gx, gz, -1);
  let Q = L.pens[k], [u, w] = local(Q, p.x, p.z);
  if (w > PD - .6 && w < PD + 2.4 && Math.abs(u) < GATE - .35) return [gx, gz];
  return detour(L, p, Q.fx, Q.fz, -1);
}
// Se un recinto sta in mezzo, si passa dal suo angolo davanti (verso il centro dell'aia).
function segHitsPen(Q, ax, az, bx, bz, e) {
  let [u0, w0] = local(Q, ax, az), [u1, w1] = local(Q, bx, bz), t0 = 0, t1 = 1, du = u1 - u0, dw = w1 - w0;
  for (let [pp, qq] of [[-du, u0 + PW + e], [du, PW + e - u0], [-dw, w0 + PD + e], [dw, PD + e - w0]]) {
    if (pp === 0) { if (qq < 0) return false; continue }
    let r = qq / pp; if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r } else { if (r < t0) return false; if (r < t1) t1 = r }
  }
  return t0 < t1;
}
function detour(L, p, gx, gz, skip) {
  let best = null, bd = 1e9;
  for (let Q of L.pens) {
    if (Q.i === skip || !segHitsPen(Q, p.x, p.z, gx, gz, R * .7)) continue;
    let dx = Q.cx - p.x, dz = Q.cz - p.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = Q }
  }
  if (!best) return [gx, gz];
  let [u] = local(best, p.x, p.z), sg = u < 0 ? -1 : 1, cx = best.cx + best.tx * sg * (PW + 1.1) + best.nx * (PD + 1.1), cz = best.cz + best.tz * sg * (PW + 1.1) + best.nz * (PD + 1.1);
  return [cx, cz];
}
function cpuMask(s, L, p, live) {
  if (p.stun > 0) return 0;
  let t = s.tick, P = live || s.players, all = s.players, H = s.hens, own = L.pens[p.i], gx = p.x, gz = p.z, dash = false, ddir = null;
  // 1) Difesa e agguati: chi porta galline (o sta rubando nel mio recinto) ed è vicino viene travolto.
  let foe = null, fd = 1e9;
  if (p.cd <= 0) for (let q of P) {
    if (q === p || q.imm > 0 || q.stun > 0) continue;
    let thief = hensInPen(own, q.x, q.z, -.4), worth = q.carry.length + (thief ? 2 : 0);
    if (!worth) continue;
    let dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz), reach = 4 + p.aggr * 4 + (thief ? 4 : 0);
    if (d < reach && d - worth < fd) { fd = d - worth; foe = q }
  }
  if (foe && roll(p.seed, Math.floor(t / 25), 11) < .3 + p.aggr * .5 && (p.carry.length === 0 || fd < 2.5)) {
    let dx = foe.x + foe.vx * .25 - p.x, dz = foe.z + foe.vz * .25 - p.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
    let fp = penAt(L, foe.x, foe.z, -.2); [gx, gz] = fp >= 0 ? route(L, p, fp, foe.x, foe.z) : route(L, p, -1, foe.x, foe.z);
    if (d < 2.4 && roll(p.seed, t, 12) < .25 + p.skill * .4) { dash = true; ddir = [dx / d, dz / d] }
  } else if (p.carry.length && (p.carry.length >= p.want || t > (s.T || TICKS) - 140 || !H.some(h => h.st === 0 && h.arm <= 0 && (h.x - p.x) * (h.x - p.x) + (h.z - p.z) * (h.z - p.z) < 16))) {
    // 2) Si torna a casa a consegnare.
    let [u, w] = [0, -.5];
    [gx, gz] = route(L, p, p.i, own.cx + own.tx * u + own.nx * w, own.cz + own.tz * u + own.nz * w);
  } else {
    // 3) Si sceglie una gallina: libera, oppure da rubare (meglio dal primo in classifica e da recinti incustoditi).
    let cur = p.tg >= 0 ? H[p.tg] : null;
    if (!cur || cur.st === 2 || (cur.st === 1 && cur.own === p.i) || (t + p.i) % 7 === 0) {
      let best = -1, bc = 1e9, lead = 0; for (let q of P) if (q.score > lead) lead = q.score;
      for (let h of H) {
        if (h.st === 2 || (h.st === 0 && h.arm > 4) || (h.st === 1 && h.own === p.i) || (h.id === p.ban && t < p.banT)) continue;
        let dx = h.x - p.x, dz = h.z - p.z, c = Math.sqrt(dx * dx + dz * dz);
        if (h.st === 1) { let o = all[h.own]; c += 3.5 - (lead > 0 ? o.score / lead * 3 : 0); if (hensInPen(L.pens[h.own], o.x, o.z, -.6)) c += 5 + p.skill * 3 }
        c -= (h.val - 1) * 5; c += roll(p.seed, h.id, Math.floor(t / 60)) * (1.3 - p.skill) * 7;
        if (h.id === p.tg) c -= 1.5;
        if (c < bc) { bc = c; best = h.id }
      }
      p.tg = best;
    }
    let h = p.tg >= 0 ? H[p.tg] : null;
    if (h) { let ax = h.x + h.vx * .3, az = h.z + h.vz * .3; [gx, gz] = route(L, p, h.st === 1 ? h.own : -1, ax, az) }
  }
  let dx = gx - p.x, dz = gz - p.z, dl = Math.sqrt(dx * dx + dz * dz), vx = 0, vz = 0;
  if (dl > .25) { vx = dx / dl * RUN; vz = dz / dl * RUN }
  // Bloccati contro uno steccato o un covone: giro di lato.
  if (dl > .8 && p.mv < RUN * DT / 1000 * .3 && p.dash <= 0) p.stk++; else p.stk = Math.max(0, p.stk - 1);
  if (p.stk > 6 && p.sideT <= 0) { p.sideT = 12; p.side = roll(p.seed, t, 4) < .5 ? 1 : -1; p.stk = 0; if (++p.fails >= 2 && p.tg >= 0) { p.ban = p.tg; p.banT = t + 120; p.tg = -1; p.fails = 0 } }
  if (p.sideT > 0) { p.sideT--; let sx = -vz * p.side, sz = vx * p.side; vx = vx * .35 + sx; vz = vz * .35 + sz }
  if (roll(p.seed, Math.floor(t / 14), 3) < (1 - p.skill) * .3) { vx *= .55; vz *= .55 }
  if (dash && ddir) { vx = ddir[0] * RUN; vz = ddir[1] * RUN }
  return hensMaskFor(vx, vz, dash && !(p.prev & 128));
}

// ---------------------------------------------------------------------------------------------
// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
// ---------------------------------------------------------------------------------------------
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function hensSim(r, now, extraId = '', extra = []) {
  let m = r.mini, L = layoutOf(r), tick = Math.max(0, Math.min(ticksOf(r), Math.floor((now - m.startsAt) / DT)));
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
    step(r, c.sim, L, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}
export function hensClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e Slittino a valanga)
// ---------------------------------------------------------------------------------------------
export function hensStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.hensIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + ticksOf(r) * DT;
  m.crownInputs = Object.fromEntries(m.hensIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function hensInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'hens' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(ticksOf(r), Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && hensValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  // Plus: prima chi non è stato mangiato, poi gli altri dall'ultimo pasto al primo.
  let sort = s.plus ? (a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.out - a.out || b.score - a.score || b.steals - a.steals || a.i - b.i : (a, b) => b.score - a.score || b.steals - a.steals || a.lost - b.lost || a.i - b.i;
  return [...s.players].sort(sort)
    .map((p, i) => ({ id: p.id, place: i + 1, score: p.score, steals: p.steals, lost: p.lost, tackles: p.tackles, caught: p.caught, dropped: p.dropped, ...(s.plus ? { eatenAt: p.out ? p.out * DT : 0, owned: p.owned } : {}) }));
}
export function hensRows(r, now) { let m = r.mini; return rowsOf(hensSim(r, Math.min(now, m.deadline))) }
export function hensComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'hens' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  return now >= m.deadline + END_SHOW;
}
export const __hensTest = { initial, step, cpuMask, rowsOf, hensLayout, hensInPen, route, TICKS, DT, RUN, PW, PD, GATE, ticksOf };


// =============================================================================================
// Vista 3D (three.js): l'aia vista dall'alto alle spalle del tuo personaggio, come Caccia alle stelle.
// Personaggi = omini 3D col berretto del tuo colore e la foto del personaggio sopra la testa.
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = ms => { let n = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') };
const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };

const css = `
.hg-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.hg-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.hg-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff8d8,#ffd34a 55%,#ff8a2a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #5a2a06)}
.hg-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#ffb0a0 50%,#e8432f);-webkit-background-clip:text;background-clip:text}
.hg-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.hg-head p b{color:#ffe08a}
.hg-clock{text-align:right;background:linear-gradient(180deg,#5a3216e6,#2a1608e6);border:1px solid #ffd98a88;border-radius:16px;padding:6px 14px}
.hg-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.hg-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffe08a}
.hg-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:linear-gradient(#9fd8ff,#c8ecff 55%,#7cc25a);border:3px solid #fff;box-shadow:0 0 0 5px #8a4a1a,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.hg-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.hg-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.hg-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.hg-pic{position:relative;width:42px;height:42px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.3rem}
.hg-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.hg-tag.me .hg-pic{width:50px;height:50px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.hg-name{padding:2px 9px 3px;border-radius:999px;font-size:.7rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(40,22,8,.78);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000}
.hg-tag.me .hg-name{background:var(--ink,#fff);color:#1a1006;text-shadow:none}
.hg-name i{font-style:normal;margin-left:4px}
.hg-tag.stun .hg-pic{animation:hg-wob .3s infinite alternate}
@keyframes hg-wob{from{transform:rotate(-12deg)}to{transform:rotate(12deg)}}
.hg-pen{position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;padding:2px 10px 2px 2px;border-radius:999px;background:var(--ink,#fff);border:2px solid #fff;box-shadow:0 3px 0 #0004,0 4px 12px #0005;color:#fff;font-weight:1000;font-size:.92rem;text-shadow:0 1px 2px #0009;white-space:nowrap;will-change:transform}
.hg-pen.me{outline:3px solid #fff;outline-offset:2px;animation:hg-glow 1.2s infinite alternate}
@keyframes hg-glow{to{box-shadow:0 3px 0 #0004,0 0 22px var(--ink,#fff)}}
.hg-pen.bump{animation:hg-bump .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes hg-bump{from{scale:1.45}to{scale:1}}
.hg-av{flex:none;width:26px;height:26px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem}
.hg-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.hg-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none;flex-wrap:wrap;max-width:calc(100% - 200px)}
.hg-chip{display:grid;place-items:center;min-width:64px;padding:5px 11px;border-radius:14px;background:rgba(40,22,8,.7);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.3);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.hg-chip b{font-size:1.3rem;line-height:1;color:#ffe9b0;font-variant-numeric:tabular-nums}
.hg-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.hg-mine{display:flex;gap:7px;align-items:center;background:linear-gradient(180deg,var(--ink,#ffb84a),rgba(40,22,8,.85));border:2px solid #fff}
.hg-mine span{font-size:1.6rem}.hg-mine b{font-size:1.8rem;color:#fff;text-shadow:0 2px 0 #0006}
.hg-mine small{display:block;max-width:64px;line-height:1.1}
.hg-mine.pop{animation:hg-bump .5s cubic-bezier(.2,1.6,.4,1)}
.hg-carry{display:flex;align-items:center;gap:2px;padding:4px 10px;border-radius:14px;background:rgba(40,22,8,.7);border:1px solid rgba(255,255,255,.3);font-size:1.25rem}
.hg-carry small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-right:4px;line-height:1.1;max-width:46px}
.hg-carry i{font-style:normal;opacity:.25;filter:grayscale(1)}.hg-carry i.on{opacity:1;filter:none}
.hg-carry.full{background:rgba(160,80,10,.85);animation:hg-pulse .5s infinite alternate}
@keyframes hg-pulse{to{transform:scale(1.06)}}
.hg-timer{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:4;pointer-events:none;padding:2px 14px;border-radius:14px;background:#2a1608d0;border:2px solid #ffe08a;font:1000 1.35rem ui-monospace,Menlo,monospace;color:#ffe08a;box-shadow:0 4px 14px #0006}
.hg-timer.hot{background:#b8261ae8;color:#fff;border-color:#fff;animation:hg-pulse .4s infinite alternate}
.hg-board{position:absolute;z-index:4;top:10px;right:10px;display:grid;gap:4px;pointer-events:none;min-width:150px}
.hg-row{display:flex;align-items:center;gap:6px;padding:2px 10px 2px 2px;border-radius:999px;background:rgba(40,22,8,.72);border:2px solid var(--ink,#fff);font-weight:900;font-size:.8rem;transition:transform .25s}
.hg-row.me{background:var(--ink,#fff);color:#1a1006}
.hg-row b{margin-left:auto;font-variant-numeric:tabular-nums}
.hg-row .hg-av{width:22px;height:22px}
.hg-row .hg-rn{max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hg-banner{position:absolute;left:50%;top:clamp(130px,32%,280px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fffdf0,#ffe6a8);color:#4a2a06;box-shadow:0 10px 30px #0006;animation:hg-in .35s cubic-bezier(.2,1.5,.4,1)}
.hg-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.hg-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff8a6a);color:#4a0a0a}
.hg-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.hg-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px rgba(255,200,60,.7),0 10px 30px #0006}
@keyframes hg-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.hg-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.hg-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #5a2a06;text-shadow:0 8px 0 #5a2a06,0 0 40px #ffb84a;animation:hg-beat .9s ease both}
.hg-count span.go{color:#ffe08a}
@keyframes hg-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.hg-intro{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:6;width:min(600px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#6a3a16f2,#2a1608f2);border:3px solid #ffe08a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:hg-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes hg-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.hg-intro small{letter-spacing:.2em;font-weight:900;color:#ffe08a;font-size:.62rem}
.hg-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;color:#fff;text-shadow:0 3px 0 #5a2a06}
.hg-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.hg-intro p b{color:#ffe08a}
.hg-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.hg-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.74rem;font-weight:900}
.hg-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff44 0 28%,#5a2a0688 70%);border:2px solid #ffffffa0;box-shadow:0 6px 18px #0005;touch-action:none}
.hg-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#ffe08a) 55%,#5a2a06);box-shadow:0 4px 12px #0008;pointer-events:none}
.hg-dash{position:absolute;z-index:7;right:18px;bottom:26px;width:108px;height:108px;border-radius:50%!important;border:3px solid #ffe6d8;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:radial-gradient(circle at 35% 30%,#ffc9a8,#ff6d3a 60%,#c23d12);box-shadow:0 6px 0 #8f2a0a,0 10px 22px #0007}
.hg-dash b{position:relative;z-index:1;line-height:1.05}.hg-dash small{display:block;font-size:.55rem;opacity:.85}
.hg-dash span{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(rgba(10,14,22,.72) var(--cd,0%),transparent 0);pointer-events:none}
.hg-dash:active{transform:translateY(3px)}.hg-dash.wait{filter:grayscale(.6) brightness(.85)}
.hg-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#2a1608b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.hg-hint{position:absolute;z-index:6;left:50%;bottom:44px;transform:translateX(-50%);padding:6px 14px;border-radius:12px;background:rgba(255,109,58,.92);font-weight:900;font-size:.82rem;pointer-events:none;display:none;white-space:nowrap;box-shadow:0 4px 14px #0005}
.hg-hint.home{background:rgba(40,150,70,.92)}
.hg-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none}
.hg-spect .hg-spec{display:block}
.hg-spect .hg-pad,.hg-spect .hg-dash,.hg-spect .hg-help,.hg-spect .hg-hint,.hg-spect .hg-mine,.hg-spect .hg-carry{display:none!important}
.hg-spec button{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(90,50,20,.92),rgba(40,22,8,.94));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap}
.hg-spec small{display:block;font-size:.58rem;letter-spacing:.16em;color:#ffe08a;text-align:left}
.hg-spec b{display:block;font-size:.95rem;color:var(--ink,#fff)}
.hg-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#2a1608e0;font-weight:900}
.hg-cine .hg-pad,.hg-cine .hg-dash,.hg-cine .hg-help,.hg-cine .hg-top,.hg-cine .hg-board,.hg-cine .hg-labels{opacity:0;transition:opacity .4s}
.hg-wrap .sp-conclude{border-radius:22px}
.hg-plus{display:inline-block;vertical-align:middle;margin-left:8px;padding:4px 10px;border-radius:10px;background:linear-gradient(180deg,#ff8ae0,#c43fd6);border:2px solid #fff;color:#fff;-webkit-text-fill-color:#fff;font-size:.34em;letter-spacing:.14em;transform:rotate(-6deg);filter:none}
.hg-row.out{opacity:.45;filter:grayscale(.8)}.hg-row.out b{text-decoration:line-through}
.hg-row .hg-q{color:#ffb0f0;letter-spacing:.08em}
.hg-board-h{font-size:.56rem;letter-spacing:.16em;font-weight:900;text-align:right;padding:0 6px;color:#ffe08a;text-shadow:0 1px 2px #000}
.hg-timer.polly{background:linear-gradient(180deg,#8a2bd0e8,#4a1280e8);border-color:#ffd34a;color:#fff}
.hg-timer.polly.hot{background:#b8261ae8}
.hg-tag.scared .hg-pic{animation:hg-wob .12s infinite alternate}
.hg-tag.gone{display:none!important}
.hg-polly{position:absolute;inset:0;z-index:5;pointer-events:none;display:none;background:radial-gradient(circle at 50% 40%,#0000 30%,#2a0a40aa 90%);animation:hg-fade .4s ease both}
.hg-polly.on{display:block}
.hg-tally{position:absolute;z-index:6;left:50%;bottom:44px;transform:translateX(-50%);display:none;max-width:94%;padding:8px 12px 10px;border-radius:18px;background:linear-gradient(180deg,#3a1050ee,#1d0830ee);border:2px solid #c96bff;box-shadow:0 0 26px #c43fd688,0 10px 28px #0008;text-align:center;pointer-events:none}
.hg-tally.on{display:block;animation:hg-fade .3s ease both}
.hg-tally h4{margin:0 0 6px;font-size:.62rem;letter-spacing:.2em;color:#ffd6fa}
.hg-tally .hg-tv{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.hg-tc{position:relative;display:flex;align-items:center;gap:6px;padding:3px 9px 3px 3px;border-radius:999px;background:#ffffff14;border:2px solid #ffffff30;color:#fff;font-weight:900;font-size:.8rem;transition:transform .15s,background .15s,border-color .15s,opacity .3s}
.hg-tc .hg-av{width:26px;height:26px}
.hg-tc i{font-style:normal;min-width:30px;padding:1px 7px;border-radius:10px;background:#00000055;color:#ffb0f0;font-size:.95rem}
.hg-tc.now{transform:scale(1.12);border-color:#ffe08a;background:#ffe08a33}
.hg-tc.shown i{color:#fff;background:#ffffff26;animation:hg-pop .4s cubic-bezier(.2,1.8,.4,1)}
.hg-tc.safe{opacity:.55}
.hg-tc.low{border-color:#ff5a5a;background:#ff3a3a40;animation:hg-shake .5s ease-in-out infinite}
.hg-tc.low i{background:#ff3a3a;color:#fff}
.hg-tc.pick{transform:scale(1.18);border-color:#fff;background:#ff3a3a;box-shadow:0 0 18px #ff5a5a}
.hg-tc.eaten{opacity:1;border-color:#ff5a5a;background:#5a0a0a}
.hg-tc.eaten i{background:#000;color:#fff}
.hg-tally .hg-tie{display:none;margin:7px auto 0;padding:3px 12px;border-radius:10px;width:max-content;max-width:100%;background:linear-gradient(180deg,#ffe08a,#ffb23a);color:#4a1a00;font-weight:1000;font-size:.8rem;letter-spacing:.04em}
.hg-tally.tie .hg-tie,.hg-tally.one .hg-tie{display:block}
.hg-tally.one .hg-tie{background:linear-gradient(180deg,#ffb0a0,#ff5a5a);color:#fff}
.hg-spect .hg-tally{bottom:76px}
.hg-polly-on .hg-board,.hg-polly-on .hg-help,.hg-polly-on .hg-pad,.hg-polly-on .hg-dash,.hg-polly-on .hg-hint{opacity:0;transition:opacity .3s}
.hg-gnam{position:absolute;z-index:8;left:50%;top:38%;transform:translate(-50%,-50%);display:none;pointer-events:none;font-weight:1000;font-size:clamp(3rem,11vw,7rem);letter-spacing:.04em;color:#fff3b0;-webkit-text-stroke:4px #7a0a3a;text-shadow:0 8px 0 #7a0a3a,0 0 40px #ff3aa0;white-space:nowrap}
.hg-gnam small{display:block;font-size:.22em;-webkit-text-stroke:0;text-shadow:0 2px 4px #000;color:#fff;letter-spacing:.06em;text-align:center}
.hg-gnam.on{display:block;animation:hg-gnam 1.6s cubic-bezier(.2,1.6,.4,1) both}
@keyframes hg-gnam{0%{transform:translate(-50%,-50%) scale(.2) rotate(-14deg);opacity:0}18%{transform:translate(-50%,-50%) scale(1.15) rotate(4deg);opacity:1}30%{transform:translate(-50%,-50%) scale(1) rotate(-2deg)}80%{opacity:1}100%{transform:translate(-50%,-62%) scale(1.05);opacity:0}}
@keyframes hg-pop{0%{transform:scale(.3)}100%{transform:scale(1)}}
@keyframes hg-shake{0%,100%{translate:0 0}25%{translate:-2px 0}75%{translate:2px 0}}
@media(max-width:620px){.hg-tally{bottom:14px;padding:6px 8px 8px}.hg-tc{font-size:.68rem;padding:2px 7px 2px 2px;gap:4px}.hg-tc .hg-av{width:20px;height:20px}.hg-tc i{min-width:24px;font-size:.8rem}.hg-tc .hg-tn{max-width:58px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}
@keyframes hg-fade{from{opacity:0}to{opacity:1}}
.hg-banner.polly{background:linear-gradient(180deg,#fff2c0,#ffcf4a);color:#4a1a00;border:3px solid #8a2bd0;box-shadow:0 0 30px #c43fd6aa,0 10px 30px #0006}
@media(pointer:fine){.hg-pad{opacity:.45}.hg-dash{width:96px;height:96px;opacity:.9}}
@media(pointer:coarse){.hg-help{display:none}.hg-dash small{display:none}}
@media(max-width:980px){.hg-head{display:none}.hg-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:620px){.hg-top{max-width:calc(100% - 20px);top:52px}.hg-timer{top:8px;font-size:1.1rem}.hg-board{top:auto;bottom:178px;right:8px;min-width:0;gap:3px}.hg-row{font-size:.7rem;padding:1px 8px 1px 1px}.hg-row .hg-rn{display:none}.hg-row .hg-av{width:20px;height:20px}.hg-hint{bottom:172px;white-space:normal;text-align:center;width:max-content;max-width:86%}.hg-chip{min-width:52px;padding:4px 8px}.hg-mine b{font-size:1.4rem}.hg-mine span{font-size:1.2rem}.hg-carry{font-size:1rem}.hg-pad{width:136px;height:136px;left:10px;bottom:14px}.hg-stick{width:54px;height:54px}.hg-dash{width:100px;height:100px;right:10px;bottom:20px}.hg-pic{width:34px;height:34px;border-width:2px;font-size:1rem}.hg-tag.me .hg-pic{width:40px;height:40px}.hg-name{font-size:.62rem}.hg-pen{font-size:.78rem}.hg-pen .hg-av{width:20px;height:20px}.hg-intro{bottom:auto;top:16%}.hg-intro p{font-size:.78rem}.hg-legend span{font-size:.66rem}}
@media(max-height:520px) and (orientation:landscape){.hg-head{display:none}.hg-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.hg-pad{width:124px;height:124px;left:12px;bottom:12px}.hg-dash{width:92px;height:92px;bottom:16px}.hg-top{top:50px;gap:6px}.hg-chip{min-width:48px;padding:3px 8px}.hg-chip b{font-size:1rem}.hg-mine b{font-size:1.3rem}.hg-mine span{font-size:1.1rem}.hg-mine small{font-size:.48rem}.hg-carry{font-size:.95rem;padding:2px 8px}.hg-timer{font-size:1.05rem;top:8px}.hg-board{top:50px;min-width:0;gap:3px}.hg-row{font-size:.72rem;padding:1px 8px 1px 1px}.hg-row .hg-rn{display:none}.hg-row .hg-av{width:20px;height:20px}.hg-intro{transform:translateX(-50%) scale(.74);transform-origin:50% 100%;bottom:2%}.hg-pic{width:32px;height:32px;border-width:2px}.hg-tag.me .hg-pic{width:38px;height:38px}.hg-name{font-size:.6rem}.hg-pen{font-size:.74rem}}
`;

export function hensDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
const plusOn = v => !!v.r.plus;
function meOut(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me?.out }
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? hensSim(v.r, now, v.ctx.uid, v.pending) : hensSim(v.r, now) }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && !meOut(v) && !v.sim?.polly }
const name = (v, id) => v.r.players[id]?.name || 'Concorrente';

export function hensView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    hensDispose();
    if (!document.getElementById('hg-style')) { let st = document.createElement('style'); st.id = 'hg-style'; st.textContent = css; document.head.append(st) }
    let list = ids(r), L = layoutOf(r);
    ctx.app.innerHTML = `<section class="hg-wrap"><header class="hg-head"><div><small class="eyebrow">STAR PARTY · FATTORIA 3D</small><h1>Ladri di <em>galline</em>${r.plus ? '<span class="hg-plus">PLUS</span>' : ''}</h1><p>${r.plus ? 'Ogni 20 secondi <b>Re Polly</b> mangia chi ha meno galline. Quante ne hanno gli altri? <b>???</b>' : 'Ruba le galline dai recinti degli altri e <b>portale nel tuo</b>!'}</p></div><div class="hg-clock"><small>${r.plus ? 'RE POLLY TRA' : 'TEMPO'}</small><b id="hg-clock">${r.plus ? '0:20' : '1:30'}</b></div></header>
<div class="hg-stage hg-cine" id="hg-stage"><div class="hg-labels" id="hg-labels"></div>
<div class="hg-top"><div class="hg-chip hg-mine" id="hg-mine"><span>🐔</span><b id="hg-my">0</b><small>NEL TUO RECINTO</small></div><div class="hg-chip"><b id="hg-pos">${r.plus ? list.length : '1°'}</b><small>${r.plus ? 'IN GARA' : 'POSIZIONE'}</small></div><div class="hg-carry" id="hg-carry"><small>IN TESTA</small><i>🐔</i><i>🐔</i><i>🐔</i></div></div>
<div class="hg-timer${r.plus ? ' polly' : ''}" id="hg-timer">${r.plus ? '👑 0:20' : '1:30'}</div><div class="hg-board" id="hg-board"></div><div class="hg-polly" id="hg-polly"></div>
<div class="hg-intro" id="hg-intro">${r.plus ? `<small>VERSIONE PLUS · LA COLLINA DI RE POLLY</small><h2>👑 LADRI DI GALLINE PLUS!</h2>
<p>Ruba galline e portale nel <b>tuo recinto</b>. Ogni <b>20 secondi Re Polly</b>, il re del pollaio, vi teletrasporta sulla sua collina, conta le galline di ognuno (recinto + in testa) e <b>chi ne ha meno viene mangiato!</b></p>
<div class="hg-legend"><span>👑 Un pasto ogni 20 s</span><span>❓ Le galline degli altri sono ???</span><span>💥 SPINTA: chi la prende perde le galline</span><span>🏆 Vince l’ultimo rimasto</span></div>` : `<small>STAR PARTY · MINIGIOCO · FATTORIA DELLE STELLE</small><h2>🐔 LADRI DI GALLINE!</h2>
<p>Ognuno ha il suo <b>recinto del suo colore</b>. Acchiappa le galline (scappano!), <b>ruba quelle dei recinti degli altri</b> e portale nel TUO recinto. Dopo 1:30 vince chi ne ha di più.</p>
<div class="hg-legend"><span>🐔 Fino a 3 in testa (più lento)</span><span>💥 SPINTA: chi la prende perde le galline</span><span>🏠 Dal pollaio escono galline nuove</span><span>🌟 Gallina d’oro = 3</span></div>`}
<p>WASD o frecce per correre · SPAZIO o E per la SPINTA (su telefono pad e pulsante SPINTA).</p></div>
<div class="hg-count" id="hg-count"><span>3</span></div><div class="hg-banner" id="hg-banner"></div><div class="hg-tally" id="hg-tally"></div><div class="hg-gnam" id="hg-gnam"></div><div class="hg-hint" id="hg-hint"></div>
<div class="hg-spec"><button id="hg-spec" aria-label="Cambia concorrente da guardare"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="hg-spec-name">—</b></span></button></div>
<div class="hg-fallback" id="hg-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
<div class="hg-pad" id="hg-pad" role="application" aria-label="Joystick"><div class="hg-stick" id="hg-stick"></div></div>
<button class="hg-dash" id="hg-dash" aria-label="Spinta"><span id="hg-cd"></span><b>SPINTA<small>SPAZIO</small></b></button>
<p class="hg-help">WASD / frecce per correre · SPAZIO o E per la SPINTA · porta le galline nel recinto del tuo colore</p>
</div></section>`;
    let stage = ctx.app.querySelector('#hg-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, L, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, dashUntil: 0, raf: 0, lastFrame: 0, runners: new Map(), pens: [], evSeen: -1, count: -1, shake: 0, hudAt: 0, bot: /hgbot/.test(location.hash), recapShown: false, watch: '', henYaw: [], henPh: [], once: new Set(), w: 0, h: 0 };
    if (v.bot) window.__hgView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    stage.querySelector('#hg-pad').style.setProperty('--ink', ctx.color(ctx.uid) || '#ffe08a');
    stage.querySelector('#hg-mine').style.setProperty('--ink', ctx.color(ctx.uid) || '#ffb84a');
    if (!playing(v)) stage.classList.add('hg-spect');
    // Cartelli dei recinti (avatar + galline nel recinto).
    let labels = stage.querySelector('#hg-labels');
    list.forEach((id, i) => {
      let el = document.createElement('div'); el.className = 'hg-pen' + (id === ctx.uid ? ' me' : ''); el.style.setProperty('--ink', ctx.color(id));
      el.innerHTML = avatar(v, id) + `<span>${id === ctx.uid ? 'TU' : esc(name(v, id).slice(0, 10))}</span><b>🐔 ${r.plus && id !== ctx.uid ? '???' : 0}</b>`;
      labels.append(el); v.pens[i] = { el, b: el.querySelector('b'), shown: -1 };
    });
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad({ pad: stage.querySelector('#hg-pad'), stick: stage.querySelector('#hg-stick'), on, tuning: { curve: 1.25 }, set: (x, y) => { v.padX = x; v.padY = y }, onDown: () => unlockAudio(v) });
    on(stage.querySelector('#hg-dash'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressDash(v) }, { passive: false });
    on(stage.querySelector('#hg-spec'), 'click', e => { e.preventDefault(); let s = v.sim; if (!s) return; let others = s.players.filter(p => p.id !== v.ctx.uid && !p.out); if (!others.length) return; let i = others.findIndex(p => p.id === v.watch); v.watch = others[(i + 1) % others.length].id; v.watchSet = true });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'KeyE' || e.code === 'KeyJ' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) pressDash(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#hg-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Ladri di galline 3D non disponibile', e); stage.querySelector('#hg-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) hensDispose(); return }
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
  return `<span class="hg-av" style="--ink:${v.ctx.color(id)}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}</span>`;
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function pressDash(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && (me.cd > 1 || me.stun > 0)) { v.stage.querySelector('#hg-dash')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
  v.dashUntil = curTick(v) + 2;
}
function sampleInput(v) {
  if (v.ctx.watch) return;
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, has = a => a.some(c => k.has(c));
  let ix = (has(KEYS.right) ? 1 : 0) - (has(KEYS.left) ? 1 : 0), iz = (has(KEYS.down) ? 1 : 0) - (has(KEYS.up) ? 1 : 0), vx, vz;
  if (ix || iz) { let l = Math.hypot(ix, iz); vx = ix / l * RUN; vz = iz / l * RUN } else { vx = v.padX * RUN; vz = v.padY * RUN }
  let mask = hensMaskFor(vx, vz, cur + 1 <= v.dashUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#hgbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me) { let b = v.botMem ||= {}, q = { ...me, ...b, carry: me.carry.slice(), skill: .95, aggr: .6, prev: v.lastMask }; mask = cpuMask(v.sim, v.L, q); for (let key of ['tg', 'stk', 'side', 'sideT', 'want']) b[key] = q[key] }
  }
  if (mask === v.lastMask) return;
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > (v.sim?.T || TICKS)) return;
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Ladri di galline: invio comandi', e) } }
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
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('hens', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  // "Coccodè": tre colpetti di gola che salgono e un verso lungo.
  const cluck = (base, d = 0) => { tone('square', base, base * 1.25, .05, .1, d); tone('square', base * 1.1, base * 1.3, .05, .1, d + .07); tone('sawtooth', base * 1.5, base * 1.05, .2, .09, d + .15) };
  if (kind === 'grab') { cluck(520 + Math.random() * 120); noise('highpass', 3000, 6000, .15, .08) }
  else if (kind === 'steal') { cluck(600); [660, 880].forEach((f, i) => tone('triangle', f, f, .1, .12, .25 + i * .08)) }
  else if (kind === 'dep') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .16, .16, i * .07)); cluck(480, .1) }
  else if (kind === 'lost') { tone('sawtooth', 600, 200, .45, .1); cluck(700) }
  else if (kind === 'dash') { noise('bandpass', 500, 2400, .3, .4, 0, 1.2) }
  else if (kind === 'hit') { noise('lowpass', 1800, 120, .35, .9); tone('square', 260, 70, .25, .14); [0, .1, .2].forEach(d => cluck(700 + d * 900, .12 + d)) }
  else if (kind === 'hatch') { tone('sine', 900, 1500, .08, .08); tone('sine', 1100, 1700, .08, .08, .1) }
  else if (kind === 'gold') { [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, .22, .14, i * .07)); cluck(560, .3) }
  else if (kind === 'polly') { tone('sawtooth', 300, 600, .18, .16); tone('sawtooth', 450, 900, .2, .14, .18); tone('sawtooth', 700, 500, .5, .16, .38); [392, 523, 659].forEach((f, i) => tone('triangle', f, f, .18, .12, .9 + i * .1)) }
  else if (kind === 'drum') { for (let i = 0; i < 12; i++) noise('lowpass', 400, 120, .08, .5 * (.4 + i / 12), i * .1) }
  else if (kind === 'eat') { noise('lowpass', 900, 100, .3, .9); tone('square', 200, 60, .3, .2); [0, .18].forEach(d => tone('sawtooth', 160, 90, .14, .12, .35 + d)) }
  else if (kind === 'reveal') { tone('triangle', 660, 990, .12, .14); noise('highpass', 2000, 5000, .06, .1) }
  else if (kind === 'tick') { tone('square', 1200, 1100, .04, .09) }
  else if (kind === 'sting') { [523, 494, 466, 311].forEach((f, i) => tone('sawtooth', f, f * .98, i === 3 ? .6 : .16, .12, i * .17)) }
  else if (kind === 'whoosh') { noise('bandpass', 300, 3000, .9, .35, 0, 1.4); tone('sine', 300, 900, .9, .08) }
  else if (kind === 'burp') { tone('sawtooth', 110, 70, .35, .2); noise('lowpass', 500, 150, .3, .3) }
  else if (kind === 'warn') { [880, 880].forEach((f, i) => tone('square', f, f, .08, .08, i * .16)) }
  else if (kind === 'end') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .3, .2, i * .11)) }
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
  let R = prng(11), tx = {};
  // Terra battuta: macchie grandi, granelli, sassolini in rilievo e fili di paglia; l'altezza diventa una normal map.
  let dh = document.createElement('canvas'); dh.width = dh.height = 512; let hg = dh.getContext('2d'); hg.fillStyle = '#808080'; hg.fillRect(0, 0, 512, 512);
  const wrap = (g, w, x, y, r, fn) => { for (let ox of [-w, 0, w]) for (let oy of [-w, 0, w]) if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < w + r) fn(x + ox, y + oy) };
  tx.dirt = canvasTex(T, 512, 512, (g, w) => {
    g.fillStyle = '#b98b5a'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 220; i++) { let x = R() * w, y = R() * w, r = 18 + R() * 60, dark = R() < .5, c = dark ? '120,82,48' : '214,176,126', al = .1 + R() * .16; wrap(g, w, x, y, r, (X, Y) => { let gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, `rgba(${c},${al})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(X - r, Y - r, r * 2, r * 2) }); if (dark) wrap(hg, w, x, y, r, (X, Y) => { let gr = hg.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, `rgba(60,60,60,${al})`); gr.addColorStop(1, 'rgba(60,60,60,0)'); hg.fillStyle = gr; hg.fillRect(X - r, Y - r, r * 2, r * 2) }) }
    for (let i = 0; i < 9000; i++) { let x = R() * w, y = R() * w, k = R(); g.fillStyle = k < .5 ? `rgba(95,62,34,${.25 + R() * .3})` : `rgba(232,200,150,${.2 + R() * .3})`; g.fillRect(x, y, 1 + R() * 1.5, 1 + R() * 1.5); hg.fillStyle = k < .5 ? 'rgba(40,40,40,.35)' : 'rgba(200,200,200,.35)'; hg.fillRect(x, y, 1.5, 1.5) }
    for (let i = 0; i < 260; i++) { let x = R() * w, y = R() * w, r = 1.6 + R() * R() * 6, a = R() * 3, sq = .55 + R() * .4, sh = 105 + R() * 55 | 0;
      wrap(g, w, x, y, r + 2, (X, Y) => { g.fillStyle = 'rgba(70,45,25,.45)'; g.beginPath(); g.ellipse(X + r * .35, Y + r * .4, r, r * sq, a, 0, 7); g.fill(); g.fillStyle = `rgb(${sh + 20},${sh + 4},${sh - 18})`; g.beginPath(); g.ellipse(X, Y, r, r * sq, a, 0, 7); g.fill(); g.fillStyle = 'rgba(255,245,225,.22)'; g.beginPath(); g.ellipse(X - r * .3, Y - r * .3, r * .45, r * .3 * sq, a, 0, 7); g.fill() });
      wrap(hg, w, x, y, r + 2, (X, Y) => { let gr = hg.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(128,128,128,0)'); hg.fillStyle = gr; hg.beginPath(); hg.ellipse(X, Y, r, r * sq, a, 0, 7); hg.fill() }) }
    for (let i = 0; i < 70; i++) { let x = R() * w, y = R() * w, a = R() * 6.28, l = 5 + R() * 12; g.strokeStyle = ['#e8c35a', '#d4a83e', '#f4d77a'][i % 3]; g.globalAlpha = .55 + R() * .4; g.lineWidth = 1 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
    g.globalAlpha = 1;
  });
  tx.dirtN = normalMap(T, dh, 2.2);
  // Prato: base oliva e verde, chiazze, fili d'erba, trifoglio e qualche fiorellino.
  tx.grass = canvasTex(T, 512, 512, (g, w) => {
    g.fillStyle = '#6a9f45'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 160; i++) { let x = R() * w, y = R() * w, r = 20 + R() * 70, c = ['84,128,52', '120,160,70', '96,140,58', '138,150,74'][i % 4], al = .15 + R() * .2; wrap(g, w, x, y, r, (X, Y) => { let gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, `rgba(${c},${al})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(X - r, Y - r, r * 2, r * 2) }) }
    for (let i = 0; i < 9000; i++) { let x = R() * w, y = R() * w; g.strokeStyle = ['#5a8f3a', '#86b85a', '#4d7d32', '#9cc56a', '#78a84e', '#a8b860'][i % 6]; g.globalAlpha = .35 + R() * .5; g.lineWidth = .8 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 4, y - 3 - R() * 6); g.stroke() }
    for (let i = 0; i < 90; i++) { let x = R() * w, y = R() * w; g.globalAlpha = .9; g.fillStyle = ['#ffffff', '#ffe46a', '#f6f0ff'][i % 3]; g.beginPath(); g.arc(x, y, 1.2 + R(), 0, 7); g.fill() }
    g.globalAlpha = 1;
  });
  tx.straw = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#e8c35a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.strokeStyle = ['#f4d77a', '#d4a83e', '#c8962e', '#fbe59a'][i % 4]; g.lineWidth = 1 + R() * 1.5; g.globalAlpha = .6 + R() * .4; let x = R() * w, y = R() * h, a = R() * 6.28, l = 6 + R() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() } g.globalAlpha = 1 });
  tx.planks = canvasTex(T, 256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { let y = i * 32; g.fillStyle = ['#c8432f', '#bb3c29', '#d24a34', '#b33826'][i % 4]; g.fillRect(0, y, w, 32); for (let k = 0; k < 10; k++) { g.strokeStyle = 'rgba(70,15,8,.3)'; g.lineWidth = 1; g.beginPath(); let yy = y + 3 + R() * 26; g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + R() * 4 - 2, w * .6, yy + R() * 4 - 2, w, yy); g.stroke() } g.fillStyle = '#6a1a10'; g.fillRect(0, y, w, 2) } });
  tx.wood = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#b4834f'; g.fillRect(0, 0, w, h); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(${90 + R() * 30 | 0},55,25,.35)`; g.lineWidth = 1 + R() * 2; let x = R() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + R() * 6 - 3, h * .3, x + R() * 6 - 3, h * .6, x + R() * 4 - 2, h); g.stroke() } });
  tx.roof = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#5a3a2a'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++)for (let x = 0; x < 8; x++) { g.fillStyle = ['#6b4430', '#5e3b29', '#734a35'][(x + y * 3) % 3]; g.fillRect(x * 16 + (y % 2) * 8, y * 16, 15, 14) } });
  tx.field = canvasTex(T, 128, 128, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#c9b24a' : '#d9c45c'; g.fillRect(0, i * 8, w, 8) } for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(120,90,20,.25)'; g.fillRect(R() * w, R() * h, 1, 2) } });
  tx.halo = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(.3, 'rgba(255,215,90,.7)'); gr.addColorStop(1, 'rgba(255,180,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.halo.wrapS = tx.halo.wrapT = T.ClampToEdgeWrapping;
  return tx;
}
// Normal map da una mappa di altezza in scala di grigi (canvas), per dare rilievo a terra e sassi.
function normalMap(T, src, k) {
  let w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
  let g = c.getContext('2d'), out = g.createImageData(w, h), o = out.data, H = (x, y) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; o[i] = (-dx / l * .5 + .5) * 255; o[i + 1] = (dy / l * .5 + .5) * 255; o[i + 2] = (1 / l * .5 + .5) * 255; o[i + 3] = 255 }
  g.putImageData(out, 0, 0); let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}
// Disco/anello di terreno con variazioni di colore grandi (vertex color), così la texture ripetuta non si nota.
function groundRing(T, r0, r1, segs, rings, seed, colorAt) {
  let geo = new T.RingGeometry(r0, r1, segs, rings), p = geo.attributes.position, col = [], c = new T.Color(), N = vnoise(seed);
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i); colorAt(c, x, -y, N); col.push(c.r, c.g, c.b) }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return geo;
}
function vnoise(seed) {
  let R = prng(seed), g = Array.from({ length: 256 }, () => R()), H = (x, y) => g[((x * 73856093) ^ (y * 19349663)) & 255];
  let n = (x, y) => { let X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); let a = H(X, Y), b = H(X + 1, Y), c = H(X, Y + 1), d = H(X + 1, Y + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy };
  return (x, y) => n(x, y) * .55 + n(x * 2.1 + 7, y * 2.1 + 3) * .3 + n(x * 4.3 + 1, y * 4.3 + 9) * .15;
}
// Chioma morbida: sfera bitorzoluta con ombra interna (più scura sotto, più chiara in cima).
function foliage(T, r) {
  let geo = new T.IcosahedronGeometry(r, 2), p = geo.attributes.position, N = vnoise(41), v = new T.Vector3(), col = [], c = new T.Color(), lo = new T.Color('#24561c'), hi = new T.Color('#70ad4a');
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let n = v.clone().normalize(), b = N(n.x * 2.2 + 5, n.y * 2.2 + n.z * 1.7) - .5; v.addScaledVector(n, b * r * .45); if (v.y < 0) v.y *= .75; p.setXYZ(i, v.x, v.y, v.z); c.copy(lo).lerp(hi, Math.min(1, Math.max(0, (v.y / r) * .5 + .45 + b * .6))); col.push(c.r, c.g, c.b) }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  // Normali morbide: media delle facce che condividono lo stesso vertice.
  let acc = new Map(), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); let f = b.cross(d); for (let k = 0; k < 3; k++) { let q = key(i + k), m = acc.get(q); if (!m) acc.set(q, m = new T.Vector3()); m.add(f) } }
  let nr = []; for (let i = 0; i < p.count; i++) { let m = acc.get(key(i)).clone().normalize(); nr.push(m.x, m.y, m.z) }
  geo.setAttribute('normal', new T.Float32BufferAttribute(nr, 3)); return geo;
}
function build(v, T) {
  let stage = v.stage, L = v.L, A = L.A;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.fog = new T.Fog('#cfe8f0', 80, 260);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .35;
  v.camera = new T.PerspectiveCamera(60, 1, .1, 900);
  const tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .85, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  const texR = (t, rx, ry) => { let c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c };
  // Luci: pomeriggio in campagna.
  scene.add(v.hemi = new T.HemisphereLight('#e6f4ff', '#7a6a40', 1.15));
  let sunDir = new T.Vector3(-.45, .8, .4).normalize(), sun = v.sun = new T.DirectionalLight('#fff0d0', 2.8);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera, ext = A + 4; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 160; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  sun.position.copy(sunDir).multiplyScalar(70); scene.add(sun, sun.target);
  v.sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}
void main(){float y=vP.y;vec3 top=vec3(.2,.5,.92),mid=vec3(.5,.78,.98),hor=vec3(.96,.92,.8);vec3 c=mix(hor,mid,smoothstep(-.02,.2,y));c=mix(c,top,smoothstep(.18,.75,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.85,.6)*pow(sd,6.)*.25+vec3(1.,.96,.85)*pow(sd,500.)*3.;
if(y>0.){vec2 uv=vP.xz/(y+.1)*1.2+vec2(time*.008,0.);float cl=smoothstep(.5,.84,fbm(uv));float sh=smoothstep(.5,.95,fbm(uv+vec2(.05,.03)));vec3 cc=mix(vec3(1.,.98,.95),vec3(.78,.83,.93),sh*.7);c=mix(c,cc,cl*.85*smoothstep(0.,.12,y));}
if(y<0.)c=mix(hor,vec3(.45,.62,.35),clamp(-y*5.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // ---- Terreno: prato, campi coltivati e l'aia di terra battuta ----
  let grassGeo = groundRing(T, A + 1.4, 320, 128, 46, 5, (c, x, z, N) => { let r = Math.hypot(x, z), n = N(x * .045, z * .045), e = Math.max(0, 1 - (r - A - 1.4) / 2.2); c.setRGB(.9 + n * .25 - e * .12, .92 + n * .2 - e * .08, .82 + n * .2 - e * .1) });
  let grass = add(grassGeo, M({ map: texR(tx.grass, 70, 70), vertexColors: true, roughness: .95 }), 0, -.02, 0, scene, false); grass.rotation.x = -Math.PI / 2;
  // L'aia: più scura e battuta lungo il percorso dei recinti e ai bordi, più chiara al centro.
  let dirtGeo = groundRing(T, .01, A + 1.6, 120, 40, 8, (c, x, z, N) => { let r = Math.hypot(x, z), n = N(x * .16, z * .16), track = Math.exp(-((r - L.RP) ** 2) / 5), edge = Math.max(0, (r - A + .8) / 2.4); let k = .9 + n * .2 - track * .1 - Math.min(1, edge) * .14; c.setRGB(k + .02, k, k - .03) });
  let dirt = add(dirtGeo, M({ map: texR(tx.dirt, (A + 2) / 4, (A + 2) / 4), normalMap: texR(tx.dirtN, (A + 2) / 4, (A + 2) / 4), normalScale: new T.Vector2(.9, .9), vertexColors: true, roughness: .97 }), 0, .01, 0, scene, false); dirt.rotation.x = -Math.PI / 2;
  // UV del disco in metri, così la texture ha la stessa grandezza ovunque.
  for (let geo of [grassGeo, dirtGeo]) { let p = geo.attributes.position, uv = geo.attributes.uv, R0 = geo === grassGeo ? 320 : A + 1.6; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R0) + .5, p.getY(i) / (2 * R0) + .5) }
  let rim = add(new T.RingGeometry(A + 1.5, A + 3.2, 72), M({ map: texR(tx.dirt, 8, 1), color: '#a8c880', transparent: true, opacity: .4 }), 0, .015, 0, scene, false); rim.rotation.x = -Math.PI / 2;
  let fieldMat = M({ map: texR(tx.field, 6, 6) }), fieldMat2 = M({ map: texR(tx.field, 6, 6), color: '#9ccf6a' });
  for (let k = 0; k < 7; k++) { let a = k / 7 * Math.PI * 2 + .3, d = A + 34 + (k % 3) * 9, f = add(new T.PlaneGeometry(26, 18), k % 2 ? fieldMat : fieldMat2, Math.cos(a) * d, .005, Math.sin(a) * d, scene, false); f.rotation.x = -Math.PI / 2; f.rotation.z = a }
  // ---- Steccato esterno ----
  let np = Math.ceil(Math.PI * 2 * (A + .35) / 2.1), postMat = M({ map: tx.wood, color: '#d8b080' }), postGeo = new T.CylinderGeometry(.09, .11, 1.2, 6);
  let posts = new T.InstancedMesh(postGeo, postMat, np), dm = new T.Object3D();
  for (let i = 0; i < np; i++) { let a = i / np * Math.PI * 2; dm.position.set(Math.cos(a) * (A + .35), .6, Math.sin(a) * (A + .35)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); posts.setMatrixAt(i, dm.matrix) }
  posts.castShadow = true; posts.receiveShadow = true; scene.add(posts);
  for (let hgt of [.55, .98]) { let ring = add(new T.TorusGeometry(A + .35, .05, 5, 160), M({ map: tx.wood, color: '#e8c89a' }), 0, hgt, 0); ring.rotation.x = Math.PI / 2 }
  // ---- Recinti dei concorrenti ----
  let list = ids(v.r), strawMat = M({ map: texR(tx.straw, 2, 2) }), railGeo = new T.BoxGeometry(1, .09, .07), pGeo = new T.BoxGeometry(.16, 1.15, .16);
  v.penGroups = [];
  L.pens.forEach((P, i) => {
    let col = new T.Color(v.ctx.color(list[i]) || '#ffffff'), g = new T.Group(); g.position.set(P.cx, 0, P.cz); g.rotation.y = Math.atan2(-P.tz, P.tx); scene.add(g);
    let paint = M({ color: col, roughness: .55 }), white = M({ color: '#fbf6ea', roughness: .7 });
    let floor = add(new T.BoxGeometry(PW * 2, .06, PD * 2), strawMat, 0, .03, 0, g, false);
    let glow = add(new T.PlaneGeometry(PW * 2 + .5, PD * 2 + .5), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .28, depthWrite: false, toneMapped: false }), 0, .07, 0, g, false); glow.rotation.x = -Math.PI / 2;
    const post = (u, w, h = 1.15, mat = white) => { let o = add(pGeo, mat, u, h / 2, w, g); o.scale.y = h / 1.15; return o };
    const rail = (u0, w0, u1, w1) => { let du = u1 - u0, dw = w1 - w0, l = Math.hypot(du, dw); for (let y of [.45, .85]) { let o = add(railGeo, y > .6 ? paint : white, (u0 + u1) / 2, y, (w0 + w1) / 2, g); o.scale.x = l; o.rotation.y = -Math.atan2(dw, du) } };
    rail(-PW, -PD, PW, -PD); rail(-PW, -PD, -PW, PD); rail(PW, -PD, PW, PD); rail(-PW, PD, -GATE, PD); rail(GATE, PD, PW, PD);
    for (let [u, w] of [[-PW, -PD], [PW, -PD], [-PW, PD], [PW, PD], [0, -PD], [-PW, 0], [PW, 0]]) post(u, w);
    // Cancello: due pali alti con l'insegna del colore del padrone.
    let gp = paint.clone(), gw = white.clone(); gp.transparent = gw.transparent = true;
    let gate = new T.Group(); g.add(gate);
    for (let u of [-GATE, GATE]) { let o = add(pGeo, gp, u, 1.15, PD, gate); o.scale.y = 2.3 / 1.15 }
    let sign = add(new T.BoxGeometry(GATE * 2 + .5, .5, .12), gp, 0, 2.25, PD, gate); add(new T.BoxGeometry(GATE * 2 + .2, .32, .13), gw, 0, 2.25, PD + .01, gate);
    // Casetta-nido in fondo e mangiatoia.
    let nest = new T.Group(); nest.position.set(0, 0, -PD + .55); g.add(nest);
    add(new T.BoxGeometry(1.5, .8, .8), M({ map: tx.wood }), 0, .4, 0, nest); let rf = add(new T.BoxGeometry(1.7, .1, 1.05), paint, 0, .88, .05, nest); rf.rotation.x = -.25;
    for (let k = -1; k <= 1; k += 2) add(new T.SphereGeometry(.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), strawMat, k * .4, .8, .1, nest);
    add(new T.BoxGeometry(.4, .22, 1.2), M({ map: tx.wood, color: '#a07040' }), PW - .4, .11, .6, g);
    g.updateMatrixWorld(true); v.penGroups.push({ g, glow, sign, gateMats: [gp, gw], box: new T.Box3().setFromObject(gate).expandByScalar(.15), op: 1 });
  });
  // ---- Pollaio al centro ----
  let house = v.house = new T.Group(); scene.add(house);
  let wall = M({ map: tx.planks }), trim = M({ color: '#fbf6ea', roughness: .6 }), roofM = M({ map: texR(tx.roof, 2, 2) });
  add(new T.BoxGeometry(2.7, 1.9, 2.7), wall, 0, .95, 0, house);
  for (let [x, z] of [[-1.36, -1.36], [1.36, -1.36], [-1.36, 1.36], [1.36, 1.36]]) add(new T.BoxGeometry(.18, 1.95, .18), trim, x, .97, z, house);
  for (let s of [-1, 1]) { let rp = add(new T.BoxGeometry(3.2, .12, 1.95), roofM, 0, 2.35, s * .82, house); rp.rotation.x = s * .62 }
  let gable = new T.Shape(); gable.moveTo(-1.35, 0); gable.lineTo(1.35, 0); gable.lineTo(0, 1.05); gable.closePath();
  for (let s of [-1, 1]) { let gm = add(new T.ShapeGeometry(gable), wall, 0, 1.9, s * 1.351, house); if (s < 0) gm.rotation.y = Math.PI }
  add(new T.BoxGeometry(.9, 1.1, .06), M({ color: '#3a1c10' }), 0, .55, 1.37, house);
  add(new T.BoxGeometry(1.06, .1, .08), trim, 0, 1.12, 1.38, house);
  let ramp = add(new T.BoxGeometry(.8, .06, 1.2), M({ map: tx.wood }), 0, .22, 1.9, house); ramp.rotation.x = .35;
  let win = add(new T.CircleGeometry(.28, 18), M({ color: '#ffe9a0', emissive: '#a07a20', emissiveIntensity: .4 }), 0, 2.35, 1.42, house, false);
  add(new T.TorusGeometry(.3, .05, 6, 18), trim, 0, 2.35, 1.43, house);
  // Banderuola a forma di gallo.
  let vane = v.vane = new T.Group(); vane.position.set(0, 3.05, 0); house.add(vane);
  add(new T.CylinderGeometry(.03, .03, .9, 6), M({ color: '#3a3a40', metalness: .6, roughness: .4 }), 0, .1, 0, vane);
  let rooster = new T.Shape(); rooster.moveTo(-.35, 0); rooster.lineTo(.2, 0); rooster.quadraticCurveTo(.4, .15, .32, .35); rooster.lineTo(.38, .5); rooster.lineTo(.25, .45); rooster.quadraticCurveTo(.1, .3, 0, .25); rooster.quadraticCurveTo(-.3, .45, -.45, .2); rooster.closePath();
  add(new T.ExtrudeGeometry(rooster, { depth: .03, bevelEnabled: false }), M({ color: '#2a2a30', metalness: .7, roughness: .35 }), 0, .45, 0, vane);
  if (v.r.plus) buildPolly(v, T, add, M, tx, wall, trim);
  // ---- Covoni di fieno ----
  // Rotoballe: profilo arrotondato; la texture a fasce fa le spire sopra e i fili avvolti sul fianco.
  let baleTex = canvasTex(T, 256, 512, (g, w, h) => {
    g.fillStyle = '#d9b45a'; g.fillRect(0, 0, w, h); let Rb = prng(31);
    for (let y = 0; y < h; y += 3 + Rb() * 5) { g.fillStyle = `rgba(${150 + Rb() * 40 | 0},${110 + Rb() * 30 | 0},40,${.12 + Rb() * .2})`; g.fillRect(0, y, w, 1 + Rb() * 2) }
    for (let i = 0; i < 2600; i++) { let x = Rb() * w, y = Rb() * h, l = 8 + Rb() * 26; g.strokeStyle = ['#f2d77e', '#c99a3c', '#e4c062', '#fbe9a6', '#b88a34'][i % 5]; g.globalAlpha = .45 + Rb() * .5; g.lineWidth = .8 + Rb() * 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * .5, y + (Rb() - .5) * 3, x + l, y + (Rb() - .5) * 4); g.stroke() }
    g.globalAlpha = 1;
  });
  let prof = [[0, 0], [.55, 0], [.86, .02], [.96, .1], [1, .26], [1.01, .53], [1, .8], [.96, .96], [.86, 1.04], [.55, 1.07], [0, 1.07]].map(([x, y]) => new T.Vector2(x * .97, y));
  let baleGeo = new T.LatheGeometry(prof, 28), baleMat = M({ map: baleTex, roughness: .95 });
  for (let c of L.circles) if (c.k === 'hay') { let b = add(baleGeo, baleMat, c.x, 0, c.z); b.rotation.y = c.x * 3.1 }
  // ---- Fuori dall'aia: fienile, mulino, alberi, colline ----
  let barn = new T.Group(); barn.position.set(-(A + 13), 0, -(A + 4)); barn.rotation.y = .7; scene.add(barn);
  add(new T.BoxGeometry(10, 6, 8), wall, 0, 3, 0, barn);
  for (let s of [-1, 1]) { let rp = add(new T.BoxGeometry(11, .25, 5.4), roofM, 0, 7.4, s * 2.15, barn); rp.rotation.x = s * .72 }
  let bg = new T.Shape(); bg.moveTo(-5, 0); bg.lineTo(5, 0); bg.lineTo(0, 3); bg.closePath();
  for (let s of [-1, 1]) { let gm = add(new T.ShapeGeometry(bg), wall, 0, 6, s * 4.01, barn); if (s < 0) gm.rotation.y = Math.PI }
  add(new T.BoxGeometry(4, 4.4, .1), trim, 0, 2.2, 4.03, barn); add(new T.BoxGeometry(3.6, 4, .12), M({ color: '#9a2a1c' }), 0, 2.1, 4.05, barn);
  for (let s of [-1, 1]) { let x = add(new T.BoxGeometry(.18, 5.2, .14), trim, 0, 2.1, 4.12, barn); x.rotation.z = s * .72 }
  let mill = v.mill = new T.Group(); mill.position.set(A + 16, 0, -(A + 10)); scene.add(mill);
  add(new T.CylinderGeometry(1.4, 2.4, 9, 10), trim, 0, 4.5, 0, mill); let mc = add(new T.ConeGeometry(1.8, 2.2, 10), roofM, 0, 10.1, 0, mill);
  let blades = v.blades = new T.Group(); blades.position.set(0, 8.4, 1.9); mill.add(blades); mill.rotation.y = -.7;
  for (let k = 0; k < 4; k++) { let b = new T.Group(); b.rotation.z = k * Math.PI / 2; blades.add(b); add(new T.BoxGeometry(.25, 5, .08), M({ map: tx.wood }), 0, 2.6, 0, b); add(new T.BoxGeometry(1.1, 3.6, .04), M({ color: '#f4efe2' }), .6, 3, .04, b) }
  add(new T.SphereGeometry(.35, 10, 8), M({ color: '#5a3a2a' }), 0, 0, .1, blades);
  let trunkGeo = new T.CylinderGeometry(.22, .32, 2, 6), leafGeo = foliage(T, 1.5), nT = 46;
  let trunks = new T.InstancedMesh(trunkGeo, M({ color: '#7a5232' }), nT), leaves = new T.InstancedMesh(leafGeo, M({ vertexColors: true, roughness: .9 }), nT * 2), Rt = prng(77), col = new T.Color();
  for (let i = 0; i < nT; i++) {
    let a = i / nT * Math.PI * 2 + Rt() * .1, d = A + 9 + Rt() * 30, x = Math.cos(a) * d, z = Math.sin(a) * d, s = .8 + Rt() * .7;
    if (Math.hypot(x - barn.position.x, z - barn.position.z) < 10 || Math.hypot(x - mill.position.x, z - mill.position.z) < 6) { x += 14 * Math.cos(a); z += 14 * Math.sin(a) }
    dm.position.set(x, s, z); dm.rotation.set(0, Rt() * 3, 0); dm.scale.setScalar(s); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix);
    for (let k = 0; k < 2; k++) { dm.position.set(x + (k ? .5 : -.3) * s, s * (2.4 + k * 1.1), z + (k ? -.3 : .2) * s); dm.scale.setScalar(s * (k ? .8 : 1.1)); dm.updateMatrix(); leaves.setMatrixAt(i * 2 + k, dm.matrix); leaves.setColorAt(i * 2 + k, col.set(['#ffffff', '#e8f4d8', '#f4ffe0', '#dcecc8'][(i + k) % 4])) }
  }
  trunks.castShadow = leaves.castShadow = true; scene.add(trunks, leaves);
  let hillMat = M({ color: '#7aa65a', roughness: 1 });
  for (let k = 0; k < 9; k++) { let a = k / 9 * Math.PI * 2 + .2, d = 150 + (k % 3) * 25, hl = add(new T.SphereGeometry(40 + (k % 4) * 12, 28, 14), hillMat, Math.cos(a) * d, -14, Math.sin(a) * d, scene, false); hl.scale.y = .45 }
  // Modelli 3D veri, luce HDR ed erba al vento: arrivano dopo, il gioco parte comunque con la scena base.
  import('./three-assets.js?v=3').then(X => { if (view === v) decorate(v, T, X, barn, mill, trunks, leaves) }).catch(e => console.warn('Fattoria: dettagli 3D non caricati', e));
  // ---- Galline (istanze: 9 chiamate di disegno per tutte) ----
  let HN = HEN_MAX;
  const IM = (geo, mat, n = HN) => { let o = new T.InstancedMesh(geo, mat, n); o.castShadow = true; o.count = 0; o.frustumCulled = false; scene.add(o); return o };
  let featherMat = M({ color: '#ffffff', roughness: .9 }), redM = M({ color: '#e5322d', roughness: .6 }), orangeM = M({ color: '#ffa024', roughness: .6 }), blackM = new T.MeshBasicMaterial({ color: '#141414' });
  let bodyG = new T.SphereGeometry(.32, 14, 10); bodyG.scale(.85, .8, 1.12);
  let tailG = new T.ConeGeometry(.17, .36, 8); tailG.rotateX(-.9);
  let wingG = new T.SphereGeometry(.2, 10, 8); wingG.scale(.32, .62, 1.05); wingG.translate(0, -.04, 0);
  let beakG = new T.ConeGeometry(.055, .15, 6); beakG.rotateX(-Math.PI / 2);
  let combG = new T.SphereGeometry(.07, 8, 6); combG.scale(.7, 1.3, 1.9);
  let legG = new T.CylinderGeometry(.025, .025, .24, 5); legG.translate(0, -.12, 0);
  v.hen = { body: IM(bodyG, featherMat), tail: IM(tailG, featherMat), head: IM(new T.SphereGeometry(.17, 12, 10), featherMat), comb: IM(combG, redM), wattle: IM(new T.SphereGeometry(.05, 6, 5), redM), beak: IM(beakG, orangeM), eye: IM(new T.SphereGeometry(.03, 6, 5), blackM, HN * 2), wing: IM(wingG, featherMat, HN * 2), leg: IM(legG, orangeM, HN * 2) };
  v.henTmp = { m: new T.Matrix4(), p: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler(), s: new T.Vector3(), pos: new T.Vector3(), col: new T.Color(), white: new T.Color('#fffdf6'), gold: new T.Color('#ffc21a') };
  v.halos = Array.from({ length: 4 }, () => { let s = new T.Sprite(new T.SpriteMaterial({ map: tx.halo, color: '#ffd35a', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); s.scale.setScalar(2.4); s.visible = false; scene.add(s); return s });
  // ---- Freccia verso il tuo recinto quando porti galline ----
  v.arrow = new T.Group(); let am = new T.MeshBasicMaterial({ color: '#7dff8a', toneMapped: false }), ao = new T.MeshBasicMaterial({ color: '#0e4a1a', side: T.BackSide });
  let head = new T.Mesh(new T.ConeGeometry(.32, .62, 16), am); head.rotation.x = -Math.PI / 2; head.position.z = -.35; let shaft = new T.Mesh(new T.CylinderGeometry(.1, .1, .55, 10), am); shaft.rotation.x = Math.PI / 2; shaft.position.z = .2;
  let headO = new T.Mesh(new T.ConeGeometry(.38, .72, 16), ao); headO.rotation.x = -Math.PI / 2; headO.position.z = -.35;
  let inner = new T.Group(); inner.add(head, shaft, headO); inner.position.z = -1.45; v.arrow.add(inner); v.arrow.visible = false; scene.add(v.arrow);
  // ---- Particelle (piume, polvere, scintille) ----
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.1, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 320), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh);
  v.fea = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.16, .32), new T.MeshStandardMaterial({ color: '#ffffff', side: T.DoubleSide, roughness: 1 }), 200), list: [] };
  v.fea.mesh.frustumCulled = false; v.fea.mesh.count = 0; scene.add(v.fea.mesh);
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 240), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  v.dm = dm; v.col = new T.Color();
  resize(v); v.ready = true;
}
// Plus: la collina di Re Polly al posto del pollaio, con il re sul trono.
// ---- Dettagli della fattoria: modelli KayKit (CC0), luce HDR vera, erba al vento ----
function decorate(v, T, X, barn, mill, trunks, leaves) {
  let scene = v.scene, L = v.L, A = L.A, R = prng(2024), TAU2 = Math.PI * 2;
  let env = X.loadEnvironment(T, v.renderer, './models/env-park.hdr').then(e => {
    if (view !== v) return;
    scene.environment = e; scene.environmentIntensity = .5; v.hemi.intensity = .8;
  }).catch(() => { });
  // Zone dove non piantare erba né alberi.
  let busy = [{ x: barn.position.x, z: barn.position.z, r: 8.5 }, { x: mill.position.x, z: mill.position.z, r: 5.5 }, { x: Math.cos(-1.72) * (A + 8.5), z: Math.sin(-1.72) * (A + 8.5), r: 2.2 }];
  for (let k = 0; k < 7; k++) { let a = k / 7 * TAU2 + .3, d = A + 34 + (k % 3) * 9; busy.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 12 }) }
  const free = (x, z, m = 0) => busy.every(b => Math.hypot(x - b.x, z - b.z) > b.r + m);
  const polar = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
  let grassFar = X.makeGrass(T, { count: MOBILE ? 1200 : 5000, rMin: A + 12, rMax: A + 42, ok: (x, z) => free(x, z), seed: 5, height: .42, blades: MOBILE ? 3 : 5 });
  let grassNear = X.makeGrass(T, { count: MOBILE ? 2600 : 11000, rMin: A + 1.75, rMax: A + 12, ok: (x, z) => free(x, z), seed: 9, height: .36, blades: MOBILE ? 3 : 5 });
  let grassEdge = X.makeGrass(T, { count: MOBILE ? 160 : 420, rMin: A - .5, rMax: A + .6, ok: (x, z) => L.pens.every(P => !hensInPen(P, x, z, -.6)), seed: 13, height: .3, base: '#7a9a48', tip: '#d8e48a' });
  v.grass = [grassNear, grassFar, grassEdge]; scene.add(...v.grass);
  return X.loadKit('./models/farm-kit.glb').then(kit => {
    if (view !== v) return;
    let lists = {};
    const put = (name, x, z, s, ry = R() * TAU2, y = 0, sy = 1) => (lists[name] ||= []).push({ x, y, z, s, ry, sy });
    const near = (o, lx, lz) => { let p = o.localToWorld(new T.Vector3(lx, 0, lz)); return [p.x, p.z] };
    // Mulino vero al posto di quello fatto a forme semplici (le pale girano).
    let wm = X.cloneModel(kit.get('building_windmill_yellow'));
    if (wm) {
      let fan = wm.getObjectByName('building_windmill_top_fan_yellow');
      if (fan) {
        mill.children.forEach(c => c.visible = false); mill.rotation.y = -.25;
        wm.scale.setScalar(8.2); wm.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true } }); mill.add(wm); v.blades = fan;
      }
    }
    // Davanti al fienile: legna, botti, sacchi; dietro la torre dell'acqua.
    barn.updateMatrixWorld(true);
    let by = barn.rotation.y;
    [[-3.2, 5.6], [-2.4, 6.3]].forEach(([x, z]) => put('barrel', ...near(barn, x, z), 4.8));
    put('crate_open', ...near(barn, 3.6, 5.4), 4.5, by + .4);
    put('resource_lumber', ...near(barn, 6.2, 2.2), 4.5, by + 1.57);
    [[2.4, 6.4], [2.9, 7.1], [1.8, 7.2]].forEach(([x, z]) => put('sack', ...near(barn, x, z), 5, by + R() - .5));
    put('watertower', ...near(barn, -7.5, -4.5), 10.5, by);
    put('building_well_blue', ...polar(-1.72, A + 8.5), 3.1, 2.2);
    // Dietro ogni recinto, appena fuori dallo steccato, qualche attrezzo diverso.
    L.pens.forEach((P, i) => {
      let a = Math.atan2(P.cz, P.cx), d = A + 2.1, k = i % 4;
      const at = (da, dd = 0) => polar(a + da / (A + 2), d + dd);
      if (k === 0) { put('barrel', ...at(-1.6), 4.8); put('barrel', ...at(-.9, .5), 4.6); put('bucket_water', ...at(1.5), 4.5) }
      else if (k === 1) { put('crate_A_small', ...at(-1.4), 5.3, a); put('crate_A_small', ...at(-1.4), 5.3, a + .3, .75); put('sack', ...at(1.2), 5, a + 1.2) }
      else if (k === 2) { put('resource_lumber', ...at(0, .6), 4.5, a + 1.57); put('bucket_water', ...at(1.9), 4.5) }
      else { put('sack', ...at(-1.3), 5, a + .3); put('sack', ...at(-.7, .3), 5, a - .6); put('barrel', ...at(1.5), 4.8) }
      // Cassette di verdura tra un recinto e l'altro.
      let b = a + Math.PI / L.n, veg = ['crate_carrots', 'crate_potatoes', 'crate_lettuce'];
      put(veg[i % 3], ...polar(b - .03, A + 2.6), .42, b + 1.57); put(veg[(i + 1) % 3], ...polar(b + .03, A + 2.9), .42, b + 1.4);
    });
    // Orto di zucche.
    for (let [ang, dist] of [[2.55, A + 9], [.55, A + 10]]) {
      let [cx, cz] = polar(ang, dist);
      for (let k = 0; k < 9; k++) { let x = cx + (R() - .5) * 5, z = cz + (R() - .5) * 4; put(k % 3 ? 'pumpkin_orange' : 'pumpkin_yellow_small', x, z, .7 + R() * .35) }
    }
    // Sassi e abeti tutt'intorno.
    for (let k = 0; k < 16; k++) { let [x, z] = polar(R() * TAU2, A + 4 + R() * 30); if (free(x, z, 1)) put('rock_single_B', x, z, 6 + R() * 8, R() * TAU2, 0, .7 + R() * .5) }
    let trees = ['tree_single_A', 'tree_single_B', 'trees_B_medium'];
    for (let k = 0; k < 34; k++) { let [x, z] = polar(R() * TAU2, A + 17 + R() * 34); if (free(x, z, 3)) put(trees[k % 3], x, z, (k % 3 === 2 ? 4 : 5) + R() * 2.5) }
    for (let [name, places] of Object.entries(lists)) {
      let g = X.scatterModel(T, kit.get(name), places, { shadow: !MOBILE || /building|watertower|tree/.test(name) });
      scene.add(g);
    }
    return env;
  }).catch(e => console.warn('Fattoria: modelli non caricati', e));
}
function buildPolly(v, T, add, M, tx, wall, trim) {
  v.house.visible = false;
  let hill = new T.Group(); v.scene.add(hill);
  let grassM = M({ color: '#6fbf4a', flatShading: true }), dirtM = M({ map: tx.dirt, color: '#b89060' });
  let mound = add(new T.SphereGeometry(2.25, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), grassM, 0, 0, 0, hill); mound.scale.y = .62;
  let path = add(new T.CylinderGeometry(1.2, 1.4, .1, 20), dirtM, 0, 1.36, 0, hill);
  for (let k = 0; k < 9; k++) { let a = k / 9 * Math.PI * 2, f = add(new T.SphereGeometry(.12, 8, 6), M({ color: ['#ffd34a', '#ff7ad9', '#ffffff'][k % 3], emissive: '#402000', emissiveIntensity: .2 }), Math.cos(a) * 1.75, .55, Math.sin(a) * 1.75, hill, false); f.scale.y = .7 }
  // trono
  let throne = new T.Group(); throne.position.set(0, 1.4, 0); hill.add(throne);
  let gold = M({ color: '#ffc21a', metalness: .6, roughness: .3 }), velvet = M({ color: '#a0207a', roughness: .8 });
  add(new T.BoxGeometry(1.3, .35, 1.1), gold, 0, .18, 0, throne); add(new T.BoxGeometry(1.15, .12, .95), velvet, 0, .41, 0, throne);
  add(new T.BoxGeometry(1.3, 1.4, .18), gold, 0, .95, .5, throne); add(new T.BoxGeometry(1.1, 1.15, .06), velvet, 0, .95, .41, throne);
  for (let sx of [-1, 1]) add(new T.SphereGeometry(.13, 10, 8), gold, sx * .62, 1.7, .5, throne);
  // Re Polly: un gallo enorme con corona e mantello
  let polly = new T.Group(), rig = new T.Group(); polly.add(rig); polly.position.set(0, 1.85, -.05); hill.add(polly);
  let feat = M({ color: '#fff8ec', roughness: .85 }), red = M({ color: '#e5322d', roughness: .55 }), orange = M({ color: '#ffa024', roughness: .5 }), black = new T.MeshBasicMaterial({ color: '#141414' }), cape = M({ color: '#b0208a', roughness: .7, side: T.DoubleSide });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  let body = part(new T.SphereGeometry(.75, 22, 16), feat, 0, .55, 0); body.scale.set(.95, .9, 1.1);
  let capeM = part(new T.SphereGeometry(.82, 20, 14, 0, Math.PI * 2, 0, Math.PI * .6), cape, 0, .62, .12); capeM.rotation.x = .5; capeM.scale.set(1, 1.05, 1);
  let tail = new T.Group(); tail.position.set(0, .8, .65); rig.add(tail);
  ['#2a7a3a', '#1f5f8a', '#7a2a8a', '#2a7a3a', '#1f5f8a'].forEach((c, i) => { let f = part(new T.ConeGeometry(.16, 1.1, 8), M({ color: c, roughness: .4, metalness: .2 }), (i - 2) * .16, .35, 0, tail); f.rotation.x = -.5; f.rotation.z = (i - 2) * .28 });
  let head = new T.Group(); head.position.set(0, 1.35, -.45); rig.add(head);
  part(new T.SphereGeometry(.42, 18, 14), feat, 0, 0, 0, head);
  let beakU = part(new T.ConeGeometry(.14, .42, 10), orange, 0, -.02, -.5, head); beakU.rotation.x = -Math.PI / 2;
  let jaw = new T.Group(); jaw.position.set(0, -.1, -.3); head.add(jaw);
  let beakL = part(new T.ConeGeometry(.1, .3, 10), orange, 0, 0, -.16, jaw); beakL.rotation.x = -Math.PI / 2;
  for (let sx of [-1, 1]) { part(new T.SphereGeometry(.09, 10, 8), new T.MeshBasicMaterial({ color: '#ffffff' }), sx * .2, .1, -.32, head); part(new T.SphereGeometry(.05, 8, 6), black, sx * .21, .1, -.39, head) }
  for (let k = 0; k < 3; k++) { let c = part(new T.SphereGeometry(.13 - k * .015, 10, 8), red, 0, .38 + (k === 1 ? .08 : 0), -.18 + k * .18, head); c.scale.set(.7, 1.3, 1) }
  let wat = part(new T.SphereGeometry(.12, 8, 6), red, 0, -.3, -.38, head); wat.scale.set(.8, 1.5, .8);
  // corona
  let crown = new T.Group(); crown.position.set(0, .42, .08); head.add(crown);
  part(new T.CylinderGeometry(.3, .3, .2, 16, 1, true), gold, 0, .12, 0, crown);
  for (let k = 0; k < 5; k++) { let a = k / 5 * Math.PI * 2, sp = part(new T.ConeGeometry(.07, .22, 6), gold, Math.cos(a) * .28, .32, Math.sin(a) * .28, crown); part(new T.SphereGeometry(.045, 8, 6), M({ color: ['#ff2a5a', '#2ad1ff', '#7dff8a'][k % 3], emissive: '#ff2a5a', emissiveIntensity: .3 }), Math.cos(a) * .28, .45, Math.sin(a) * .28, crown) }
  let wings = [-1, 1].map(sx => { let w = new T.Group(); w.position.set(sx * .72, .7, 0); rig.add(w); let m = part(new T.SphereGeometry(.42, 14, 10), feat, sx * .08, -.12, 0, w); m.scale.set(.35, .9, 1.15); return w });
  for (let sx of [-1, 1]) { let l = part(new T.CylinderGeometry(.05, .05, .42, 6), orange, sx * .28, -.12, -.05); part(new T.BoxGeometry(.24, .05, .3), orange, sx * .28, -.33, -.15) }
  let halo = new T.Sprite(new T.SpriteMaterial({ map: tx.halo, color: '#ff9ae6', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); halo.scale.setScalar(6); halo.position.set(0, 1.2, 0); halo.visible = false; polly.add(halo);
  v.polly = { g: polly, rig, head, jaw, wings, tail, crown, halo, throne, yaw: 0, scale: 1 };
  // Raggio di luce che Re Polly punta su chi sta contando (o su chi sta per mangiare).
  let bg = new T.Group(); bg.visible = false; v.scene.add(bg);
  let cone = new T.Mesh(new T.CylinderGeometry(.75, 1.25, 9, 24, 1, true), new T.MeshBasicMaterial({ color: '#fff1b0', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false })); cone.position.y = 4.5; bg.add(cone);
  let ring = new T.Mesh(new T.RingGeometry(.95, 1.3, 32), new T.MeshBasicMaterial({ color: '#fff1b0', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; bg.add(ring);
  v.beam = { g: bg, cone, ring, op: 0, x: 0, z: 0, init: false, col: '#fff1b0' };
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 70 : 58; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Personaggi (come in Caccia alle stelle)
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
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.11, 10, 8), skin), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.11, 10, 8), skin);
  let legL = limb(-.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm);
  let dizzy = new T.Group(); dizzy.position.y = 2.25; rig.add(dizzy);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.11, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .42, 0, Math.sin(i * 2.1) * .42); dizzy.add(st) }
  dizzy.visible = false;
  let ring = new T.Mesh(new T.RingGeometry(.55, .7, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
  let trail = new T.Mesh(new T.ConeGeometry(.5, 2.2, 12, 1, true), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35, depthWrite: false, toneMapped: false, side: T.DoubleSide })); trail.rotation.x = -Math.PI / 2; trail.position.set(0, 1, 1.3); trail.visible = false; g.add(trail);
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { hide: [cap, brim] });
  v.scene.add(g);
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'hg-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'hg-pic'; pic.textContent = ch?.icon || '🏃';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'hg-name';
  let nm = document.createElement('span'); nm.textContent = mine ? 'TU' : name(v, id).slice(0, 12); let cnt = document.createElement('i'); label.append(nm, cnt);
  tagEl.append(pic, label); v.stage.querySelector('#hg-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, dizzy, ring, trail, tagEl, cnt, yaw: 0, phase: 0, x: 0, z: 0, init: false, shown: '' };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1) {
  if (!v.pfx) return;
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 310; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color }) }
}
function feathers(v, x, y, z, n, gold) {
  if (!v.fea) return;
  let L = v.fea.list; for (let i = 0; i < n && L.length < 195; i++) { let a = Math.random() * 6.283, s = 1 + Math.random() * 3; L.push({ x, y: y + Math.random() * .4, z, vx: Math.cos(a) * s, vy: 2 + Math.random() * 3, vz: Math.sin(a) * s, rx: Math.random() * 6, ry: Math.random() * 6, life: 1.6 + Math.random(), color: gold && i % 2 ? '#ffd24a' : i % 5 ? '#ffffff' : '#ffe8d0' }) }
}
function confetti(v, x, y, z, n) {
  if (!v.confetti) return;
  let L = v.confetti.list; for (let i = 0; i < n && L.length < 235; i++)L.push({ x: x + (Math.random() - .5) * 14, y: y + Math.random() * 2, z: z + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
}
function updateParticles(v, dt) {
  let dm = v.dm, col = v.col, n = 0, { mesh, list } = v.pfx;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .96; p.vz *= .96; if (p.y < .05) { p.y = .05; p.vy *= -.3 } }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  for (let C of [v.fea, v.confetti]) {
    n = 0; let fea = C === v.fea;
    for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(fea ? -.9 : -1.6, p.vy - (fea ? 7 : 6) * dt); p.x += (p.vx + Math.sin(p.life * 4) * .8) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; p.rx += dt * 5; p.ry += dt * 3; if (p.y < .04) { p.y = .04; p.vx = p.vz = 0 } }
    for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(Math.min(1, p.life * 2)); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
    C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && playing(v) && !me.out) return me;
  let w = s.players.find(p => p.id === v.watch && !p.out);
  if (!w || !v.watchSet) { let live = s.players.filter(p => !p.out); w = s.plus ? live[0] : [...live].sort((a, b) => b.score - a.score || a.i - b.i)[0]; v.watch = w?.id || '' }
  return w || s.players[0];
}
// Plus: chi sta guardando Re Polly durante la conta. af = tick dell'evento con frazione.
// Conta: l'ultimo rivelato · verdetto: chi ha meno galline, o la roulette tra i pari merito · pasto: la vittima.
const ROUL0 = 12, ROULD = 50;
function pollyTarget(s, ph, af) {
  let pc = s.pc; if (!ph || !pc || pc.k !== ph.k || ph.a < P_COUNT) return null;
  if (ph.a < P_JUDGE) { let j = -1; pc.order.forEach((id, i) => { if (ph.a >= pollyRevealAt(i, pc.order.length)) j = i }); return j < 0 ? null : { id: pc.order[j], mode: 'count', j } }
  if (ph.a >= P_EAT) return { id: pc.vic, mode: 'eat' };
  if (pc.tied.length < 2) return { id: pc.vic, mode: 'low' };
  let n = pc.tied.length, vi = pc.tied.indexOf(pc.vic), H = 3 * n + vi, u = clamp((af - P_JUDGE - ROUL0) / ROULD, 0, 1), h = Math.min(H, Math.floor(H * (1 - (1 - u) * (1 - u))));
  return { id: pc.tied[h % n], mode: u >= 1 ? 'low' : 'roul', h };
}
function tallyFrame(v, s, ph, tg) {
  let el = v.stage.querySelector('#hg-tally'); if (!el) return;
  let pc = s.pc, on = !!(ph && pc && pc.k === ph.k && ph.a >= P_COUNT);
  v.stage.classList.toggle('hg-polly-on', !!ph);
  if (!on) { if (el.classList.contains('on')) { el.classList.remove('on'); v.tallyKey = '' } return }
  let ctx = v.ctx, judge = ph.a >= P_JUDGE, eaten = ph.a >= P_EAT, tie = pc.tied.length > 1;
  if (v.tallyK !== pc.k) {
    v.tallyK = pc.k;
    el.innerHTML = `<h4>📜 IL CONTO DI RE POLLY</h4><div class="hg-tv">${pc.order.map(id => `<span class="hg-tc" data-id="${esc(id)}" style="--ink:${ctx.color(id)}">${avatar(v, id)}<span class="hg-tn">${esc(id === ctx.uid ? 'Tu' : name(v, id))}</span><i>?</i></span>`).join('')}</div><div class="hg-tie"></div>`;
  }
  let key = [ph.k, tg?.id, tg?.mode, judge, eaten, ...pc.order.map((id, j) => ph.a >= pollyRevealAt(j, pc.order.length) ? 1 : 0)].join('|');
  el.classList.add('on'); if (key === v.tallyKey) return; v.tallyKey = key;
  el.classList.toggle('tie', judge && tie); el.classList.toggle('one', judge && !tie);
  let lowN = pc.low, gw = n => n + (n === 1 ? ' gallina' : ' galline'), tn = el.querySelector('.hg-tie'), vn = pc.vic === ctx.uid ? 'te' : name(v, pc.vic);
  if (tn) tn.textContent = !judge ? '' : tie ? (eaten ? '⚖️ Pareggio a ' + gw(lowN) + ': la sorte ha scelto ' + vn : '⚖️ PAREGGIO a ' + gw(lowN) + '! Re Polly tira a sorte…') : '👇 Il meno: ' + (pc.vic === ctx.uid ? 'tu' : name(v, pc.vic)) + ' con ' + gw(lowN);
  pc.order.forEach((id, j) => {
    let c = el.querySelector(`.hg-tc[data-id="${CSS.escape(id)}"]`); if (!c) return;
    let shown = ph.a >= pollyRevealAt(j, pc.order.length), low = judge && pc.tied.includes(id), i = c.querySelector('i');
    if (shown && !c.classList.contains('shown')) { c.classList.add('shown'); i.textContent = '🐔 ' + pc.n[id] }
    c.classList.toggle('now', !judge && tg?.id === id);
    c.classList.toggle('safe', judge && !low);
    c.classList.toggle('low', low && !eaten && !(tg?.mode === 'roul' && tg.id === id));
    c.classList.toggle('pick', judge && !eaten && tg?.id === id && (tg.mode === 'roul' || tg.mode === 'low'));
    c.classList.toggle('eaten', eaten && id === pc.vic); if (eaten && id === pc.vic) i.textContent = '🍗';
  });
}
function beamFrame(v, s, tg, ph, dt, wt) {
  let B = v.beam; if (!B) return;
  let k = tg ? v.runners.get(tg.id) : null, on = !!k && !(tg.mode === 'eat' && ph.a > P_EAT + 26);
  B.op += ((on ? 1 : 0) - B.op) * (1 - Math.exp(-dt * 10)); B.g.visible = B.op > .02; if (!B.g.visible) return;
  if (k) { let x = tg.mode === 'eat' ? (k.ex ?? k.x) : k.x, z = tg.mode === 'eat' ? (k.ez ?? k.z) : k.z, q = tg.mode === 'roul' || !B.init ? 1 : 1 - Math.exp(-dt * 14); B.x = B.init ? B.x + (x - B.x) * q : x; B.z = B.init ? B.z + (z - B.z) * q : z; B.init = true }
  let col = !tg ? B.col : tg.mode === 'count' ? '#fff1b0' : tg.mode === 'roul' ? '#ffb23a' : '#ff3a4a'; B.col = col;
  B.cone.material.color.set(col); B.ring.material.color.set(col);
  B.g.position.set(B.x, 0, B.z);
  B.cone.material.opacity = B.op * (.26 + Math.sin(wt * 9) * .05); B.ring.material.opacity = B.op * .8;
  B.ring.scale.setScalar(1 + Math.sin(wt * 6) * .08); B.ring.rotation.z = wt * 2;
}
// Plus: animazione di Re Polly (si alza e cresce quando chiama, guarda tutti mentre conta, poi becca la vittima).
function pollyFrame(v, s, ph, wt, dt) {
  let P = v.polly, want = ph ? 1.55 : 1, vic = null;
  if (ph && ph.a >= P_EAT) vic = s.players.find(p => p.out && s.tick - p.out < 60) || s.players.filter(p => p.out).sort((a, b) => b.out - a.out)[0];
  let tg = v.ptg, tk = tg && tg.mode !== 'eat' ? v.runners.get(tg.id) : null;
  P.scale += (want - P.scale) * (1 - Math.exp(-dt * 6)); P.g.scale.setScalar(P.scale);
  let yawT = 0;
  if (ph && ph.a < P_COUNT) yawT = Math.sin(wt * 3) * .6;
  else if (tk) yawT = Math.atan2(-tk.x, -tk.z) + (tg.mode === 'roul' ? 0 : Math.sin(wt * 5) * .08);
  else if (ph && ph.a < P_EAT) yawT = (wt * 1.6) % (Math.PI * 2);
  else if (vic) { let k = v.runners.get(vic.id); yawT = Math.atan2(-(k?.ex ?? vic.x), -(k?.ez ?? vic.z)) }
  else { let c = v.camera.position; yawT = Math.atan2(-c.x, -c.z) + Math.sin(wt * .5) * .35 }
  let d = angDiff(yawT, P.yaw); P.yaw += d * (1 - Math.exp(-dt * (tg && tg.mode === 'roul' ? 22 : ph && ph.a >= P_COUNT && ph.a < P_EAT ? 9 : 5))); P.g.rotation.y = P.yaw; P.throne.rotation.y = P.yaw;
  let flap = ph && ph.a < 14 ? Math.sin(wt * 28) * .9 : Math.sin(wt * 3) * .08;
  P.wings.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * (.15 + Math.max(0, flap)));
  P.g.position.y = 1.85 + (ph && ph.a < 14 ? Math.abs(Math.sin(wt * 10)) * .4 : Math.abs(Math.sin(wt * 2)) * .04);
  // Pasto: testa all'indietro e becco spalancato mentre la vittima vola, poi tre morsi, un gonfiore e un ruttino.
  let et = vic && ph && ph.a >= P_EAT ? (v.paf - P_EAT) * DT / 1000 : -1, bump = 0;
  if (et >= 0 && et < EAT_GULP) { let o = clamp(et / .4, 0, 1); P.head.rotation.x = -.55 * o; P.jaw.rotation.x = .2 + .75 * o + Math.sin(wt * 20) * .05 }
  else if (et >= EAT_GULP && et < EAT_GULP + .55) { let c = (et - EAT_GULP) / .55; P.head.rotation.x = .5 * Math.sin(c * Math.PI); P.jaw.rotation.x = Math.abs(Math.sin(c * Math.PI * 3)) * .7; bump = Math.sin(c * Math.PI) * .35 }
  else if (et >= EAT_GULP + .55) { let c = et - EAT_GULP - .55; P.head.rotation.x = -.15 + Math.sin(wt * 3) * .05; P.jaw.rotation.x = c < .5 ? .35 * Math.sin(c / .5 * Math.PI) : 0; bump = Math.max(0, .12 - c * .1) }
  else { P.head.rotation.x = ph && ph.a >= P_COUNT && ph.a < P_EAT ? Math.sin(wt * 9) * .12 : 0; P.jaw.rotation.x = ph && ph.a < 14 ? .45 : tg?.mode === 'count' ? Math.abs(Math.sin(wt * 7)) * .25 : 0 }
  P.g.scale.set(P.scale * (1 + bump * .8), P.scale * (1 + bump * .4), P.scale * (1 + bump * .8));
  P.halo.visible = !!ph; P.halo.material.opacity = .5 + Math.sin(wt * 6) * .2;
  P.crown.rotation.y = wt * .6;
}
// Plus: chi viene mangiato si solleva nel raggio, si dimena e vola dritto nel becco di Re Polly.
const EAT_LIFT = .6, EAT_GULP = 1.2;
function pollyEaten(v, s, p, k, now, m) {
  let ph = s.polly, af = ph && ph.a >= P_EAT && s.tick - p.out < 60 ? v.paf - P_EAT : (s.tick - p.out) + 60, et = af * DT / 1000, wt = performance.now() / 1000;
  if (k.ex === undefined) { k.ex = k.x; k.ez = k.z }
  k.trail.visible = false; k.dizzy.visible = false; k.ring.visible = false;
  if (et >= EAT_GULP) { k.g.visible = false; return }
  k.g.visible = true;
  let sc = v.polly?.scale || 1, by = 1.85 + 1.35 * sc, bx = 0, bz = 0;
  if (v.polly) { let yw = v.polly.yaw; bx = -Math.sin(yw) * .9 * sc; bz = -Math.cos(yw) * .9 * sc }
  if (et < EAT_LIFT) {
    let u = et / EAT_LIFT, e2 = u * u * (3 - 2 * u);
    k.g.position.set(k.ex, e2 * 1.6, k.ez); k.g.scale.setScalar(1); k.rig.rotation.set(Math.sin(wt * 22) * .25, wt * 4, Math.sin(wt * 17) * .3);
  } else {
    let u = (et - EAT_LIFT) / (EAT_GULP - EAT_LIFT), e2 = u * u;
    k.g.position.set(lerp(k.ex, bx, e2), lerp(1.6, by, e2) + Math.sin(u * Math.PI) * 1.8, lerp(k.ez, bz, e2));
    k.g.scale.setScalar(1 - e2 * .8); k.rig.rotation.set(u * 9, u * 7, 0);
  }
  k.armL.rotation.x = -2.6 + Math.sin(wt * 30) * .8; k.armR.rotation.x = -2.6 - Math.sin(wt * 30) * .8;
  k.legL.rotation.x = Math.sin(wt * 26) * .9; k.legR.rotation.x = -Math.sin(wt * 26) * .9;
}
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), L = v.L;
  let s = v.sim = mySim(v), started = now >= m.startsAt, recap = m.stage === 'crownRecap';
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 1;
  let me = s.players.find(p => p.id === ctx.uid);
  events(v, s, me);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, wt = performance.now() / 1000, f = focusOf(v, s);
  v.stage.classList.toggle('hg-cine', now < m.startsAt - 3300);
  // ---- Concorrenti ----
  let ph = s.polly, scared = !!ph;
  v.paf = ph ? ph.a + alpha : 0; let tg = v.ptg = s.plus ? pollyTarget(s, ph, v.paf) : null;
  if (tg && tg.mode === 'roul' && v.lastHop !== tg.h) { v.lastHop = tg.h; sfx(v, 'tick') }
  if (s.plus) tallyFrame(v, s, ph, tg);
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) { k = makeRunner(v, p.id); v.runners.set(p.id, k) }
    if (p.out) { pollyEaten(v, s, p, k, now, m); continue }
    let tx = lerp(p.px, p.x, alpha), tz = lerp(p.pz, p.z, alpha);
    if (!k.init || p.id === ctx.uid && !ctx.watch || Math.abs(tx - k.x) + Math.abs(tz - k.z) > 5) { k.x = tx; k.z = tz; k.init = true }
    else { let q = 1 - Math.exp(-dt * 16); k.x += (tx - k.x) * q; k.z += (tz - k.z) * q }
    k.g.position.set(k.x, 0, k.z);
    let hv = Math.sqrt(p.vx * p.vx + p.vz * p.vz), carry = p.carry.length;
    if (p.stun <= 0 && hv > .6) k.yaw += angDiff(Math.atan2(-p.vx, -p.vz), k.yaw) * (1 - Math.exp(-dt * 12));
    else if (!started) { let P = L.pens[p.i]; k.yaw += angDiff(Math.atan2(-P.nx, -P.nz), k.yaw) * (1 - Math.exp(-dt * 6)) }
    k.g.rotation.y = k.yaw; k.rig.rotation.set(0, 0, 0); k.rig.position.y = 0; k.head.rotation.x = 0;
    k.phase += dt * (3 + hv * 1.6); let sw = Math.sin(k.phase) * Math.min(1, hv / 5) * .95, aL = -sw * .8, aR = sw * .8, lL = sw, lR = -sw;
    if (carry) { aL = aR = -2.75 + Math.sin(wt * 6 + p.i) * .08 }
    if (p.dash > 0) { k.rig.rotation.x = -.45; aL = aR = -1.4; lL = .9; lR = -.6 }
    let dizzy = p.stun > 0;
    if (dizzy) { k.rig.rotation.y = wt * 14; k.rig.rotation.z = Math.sin(wt * 9) * .25; aL = aR = -1.2 }
    if (!started) { aR = -2.6 + Math.sin(wt * 9 + p.i) * .4; k.rig.position.y = Math.abs(Math.sin(wt * 4 + p.i)) * .12 }
    if (scared) { k.yaw += angDiff(Math.atan2(k.x, k.z), k.yaw) * (1 - Math.exp(-dt * 10)); k.g.rotation.y = k.yaw; aL = aR = -2.9 + Math.sin(wt * 30 + p.i) * .15; lL = lR = 0; k.rig.rotation.z = Math.sin(wt * 40 + p.i) * .07; k.rig.position.y = Math.abs(Math.sin(wt * 18 + p.i)) * .08; k.head.rotation.x = .25;
      // nel raggio: chi è sotto accusa trema di più; chi si è salvato tira un sospiro (salta di gioia)
      let pc = s.pc, judged = pc && ph.a >= P_JUDGE && pc.k === ph.k;
      if (tg && tg.id === p.id && tg.mode !== 'count') { k.rig.rotation.z = Math.sin(wt * 60) * .14; k.rig.position.y = Math.abs(Math.sin(wt * 30)) * .14 }
      else if (judged && !pc.tied.includes(p.id) && ph.a >= P_JUDGE + 6) { k.rig.rotation.z = 0; k.rig.position.y = Math.abs(Math.sin(wt * 7 + p.i)) * .35; aL = aR = -2.9; k.head.rotation.x = -.15 }
    }
    if (recap || s.end) { let top = s.plus ? s.players.find(q => !q.out) : [...s.players].sort((a, b) => b.score - a.score)[0]; if (top === p) { k.rig.position.y = Math.abs(Math.sin(wt * 6)) * .45; aL = aR = -2.9 } }
    k.armL.rotation.x = aL; k.armR.rotation.x = aR; k.legL.rotation.x = lL; k.legR.rotation.x = lR;
    k.armL.rotation.z = carry ? .35 : -.12; k.armR.rotation.z = carry ? -.35 : .12;
    k.dizzy.visible = dizzy; k.dizzy.rotation.y = wt * 6;
    k.trail.visible = p.dash > 0; k.ring.material.opacity = p.imm > 0 && Math.floor(wt * 10) % 2 ? .25 : .8;
    k.carry = carry;
  }
  // ---- Galline ----
  drawHens(v, s, alpha, dt, wt);
  // ---- Freccia verso casa ----
  let fk = f ? v.runners.get(f.id) : null, home = f ? L.pens[f.i] : null;
  v.arrow.visible = !!(fk && f.carry.length && m.stage === 'crownPlay' && started && !scared && !f.out && !hensInPen(home, f.x, f.z));
  if (v.arrow.visible) {
    let [gx, gz] = route(L, f, f.i, home.cx, home.cz), yaw = Math.atan2(-(gx - fk.x), -(gz - fk.z));
    v.arrowYaw = v.arrowYaw === undefined ? yaw : v.arrowYaw + angDiff(yaw, v.arrowYaw) * (1 - Math.exp(-dt * 10));
    v.arrow.position.set(fk.x, .3, fk.z); v.arrow.rotation.y = v.arrowYaw; v.arrow.children[0].position.z = -1.45 - Math.sin(wt * 6) * .12;
  }
  // ---- Recinti e ambiente ----
  v.penGroups.forEach((pg, i) => { let mine = ids(r)[i] === ctx.uid; pg.glow.material.opacity = mine ? .3 + (me?.carry.length ? .25 + Math.sin(wt * 6) * .2 : Math.sin(wt * 2) * .08) : .2 });
  if (v.polly) { pollyFrame(v, s, ph, wt, dt); beamFrame(v, s, tg, ph, dt, wt) }
  v.vane.rotation.y = Math.sin(wt * .4) * 1.2 + wt * .1; v.blades.rotation.z = wt * .7; v.sky.material.uniforms.time.value = wt;
  if (v.grass) for (let g of v.grass) g.userData.time.value = wt;
  updateParticles(v, dt);
  // ---- Telecamera ----
  let fx = fk ? fk.x : 0, fz = fk ? fk.z : 0, P = v.portrait;
  let want = new T.Vector3(fx, P ? 15.5 : 11.5, fz + (P ? 12 : 10.5)), lk = new T.Vector3(fx, .6, fz - (P ? .8 : 1.6)), smooth = 6;
  let tour = now - (m.tourAt || m.startsAt - TOUR), toFollow = m.startsAt - 3300 - now;
  if (!started && toFollow > -2000) {
    let a = .9 + tour / 1000 * .24, rad = L.A + (P ? 18 : 11), orb = new T.Vector3(Math.sin(a) * rad, P ? 24 : 15, Math.cos(a) * rad), ol = new T.Vector3(0, 0, 0);
    let k = toFollow > 0 ? 0 : ease(clamp(-toFollow / 2000, 0, 1));
    want = orb.lerp(want, k); lk = ol.lerp(lk, k); smooth = 30;
  }
  if (scared && started) {
    let tk = tg ? v.runners.get(tg.id) : null, eating = tg?.mode === 'eat';
    let a = (fk && !fk.g.visible === false ? Math.atan2(fk.x, fk.z) : 0) + Math.sin(wt * .3) * .15, rad = eating ? (P ? 11.5 : 9) : P ? 15 : 12.5;
    if (eating && tk) a = Math.atan2(tk.ex ?? tk.x, tk.ez ?? tk.z) + .5;
    want = new T.Vector3(Math.sin(a) * rad, eating ? (P ? 9 : 6.5) : P ? 13 : 9.5, Math.cos(a) * rad); lk = new T.Vector3(0, eating ? 2.6 : 1.6, 0);
    if (tk && !eating && tg.mode !== 'roul') lk.lerp(new T.Vector3(tk.x, 1, tk.z), .3);
    smooth = eating ? 3 : 4;
  }
  if (!v.camInit) { cam.position.copy(want); v.look = lk.clone(); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, q); v.look.lerp(lk, q * 1.3) }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .6; cam.position.y += (Math.random() - .5) * v.shake * .5 }
  cam.lookAt(v.look); v.sky.position.copy(cam.position);
  // Il cancello del recinto diventa trasparente se copre il personaggio seguito.
  if (fk) {
    let ray = v.ray || (v.ray = new T.Ray()), headP = v.tmpH || (v.tmpH = new T.Vector3()), hit = v.tmpHit || (v.tmpHit = new T.Vector3());
    headP.set(fk.x, 1.2, fk.z); ray.origin.copy(cam.position); ray.direction.copy(headP).sub(cam.position); let dist = ray.direction.length(); ray.direction.normalize();
    for (let pg of v.penGroups) { let hidden = !!ray.intersectBox(pg.box, hit) && hit.distanceTo(cam.position) < dist; pg.op += ((hidden ? .22 : 1) - pg.op) * (1 - Math.exp(-dt * 10)); for (let mm of pg.gateMats) { mm.opacity = pg.op; mm.depthWrite = pg.op > .95 } }
  }
  v.sun.position.set(fx - 30, 55, fz + 28); v.sun.target.position.set(fx, 0, fz);
  // ---- Etichette (dopo aver mosso la telecamera) ----
  let W = v.w, Hh = v.h, vec = v.tmpV || (v.tmpV = new T.Vector3());
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (p.out) { k.tagEl.classList.add('gone'); continue } vec.set(k.x, 2.55 + k.carry * .48, k.z).project(cam);
    let vis = vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15 && cam.position.distanceTo(k.g.position) < 70;
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(cam.position.distanceTo(k.g.position) * 10)); let tag = p.carry.length ? '🐔' + p.carry.length : ''; if (k.shown !== tag) { k.shown = tag; k.cnt.textContent = tag } k.tagEl.classList.toggle('stun', p.stun > 0); k.tagEl.classList.toggle('scared', scared) }
  }
  L.pens.forEach((Pn, i) => {
    let b = v.pens[i]; vec.set(Pn.cx + Pn.nx * PD, 2.95, Pn.cz + Pn.nz * PD).project(cam);
    let vis = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1;
    b.el.style.display = vis ? 'flex' : 'none';
    if (vis) { b.el.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; b.el.style.zIndex = '1' }
  });
  v.renderer.render(v.scene, cam);
}
function drawHens(v, s, alpha, dt, wt) {
  let T = v.T, H = v.hen, tm = v.henTmp, P = s.players, n = 0, gi = 0, hens = s.hens;
  const B = tm.m, X = tm.p, lm = new T.Matrix4();
  const put = (mesh, idx, lx, ly, lz, rx = 0, ry = 0, rz = 0, sc = 1) => { tm.e.set(rx, ry, rz); tm.q.setFromEuler(tm.e); tm.pos.set(lx, ly, lz); tm.s.setScalar(sc); lm.compose(tm.pos, tm.q, tm.s); X.multiplyMatrices(B, lm); mesh.setMatrixAt(idx, X) };
  let yawQ = new T.Quaternion(), up = new T.Vector3(0, 1, 0), base = new T.Vector3(), one = new T.Vector3();
  for (let h of hens) {
    let yaw, x, y = 0, z, flap = 0, legs = 0, peck = 0, sc = 1, gold = h.val > 1;
    v.henYaw[h.id] ??= 0; v.henPh[h.id] ??= Math.random() * 6;
    if (h.st === 2) {
      let p = P[h.by], k = v.runners.get(p?.id); if (!k) continue;
      let idx = p.carry.indexOf(h.id); x = k.x; z = k.z; y = 2.02 + idx * .46 + Math.sin(wt * 9 + idx) * .03; yaw = k.yaw + (idx % 2 ? .3 : -.3);
      flap = .6 + Math.sin(wt * 26 + idx * 2) * .6; legs = Math.sin(wt * 20 + idx) * .6; sc = .85;
    } else {
      x = lerp(h.px, h.x, alpha); z = lerp(h.pz, h.z, alpha);
      let sp = Math.sqrt(h.vx * h.vx + h.vz * h.vz) + Math.sqrt(h.kx * h.kx + h.kz * h.kz);
      if (sp > .3) v.henYaw[h.id] += angDiff(Math.atan2(-(h.vx + h.kx), -(h.vz + h.kz)), v.henYaw[h.id]) * (1 - Math.exp(-dt * 10));
      yaw = v.henYaw[h.id];
      let ph = v.henPh[h.id] += dt * (4 + sp * 3.2);
      legs = Math.sin(ph * 2.2) * Math.min(.9, sp * .3);
      if (h.flee > 0 || sp > 2.5) { y = Math.abs(Math.sin(ph * 1.6)) * .16; flap = .5 + Math.sin(wt * 24 + h.id) * .5 }
      else if (sp < .3) { let c = (wt * .7 + h.id * .37) % 3; peck = c < .5 ? Math.sin(c / .5 * Math.PI) : 0 }
      if (h.arm > 0 && h.kx * h.kx + h.kz * h.kz > .5) { y = .5 * Math.min(1, (h.kx * h.kx + h.kz * h.kz) / 20); flap = .9 }
      let age = s.tick - h.born; if (age < 10 && h.born > 0) sc = .3 + .7 * ease(age / 10);
    }
    yawQ.setFromAxisAngle(up, yaw); base.set(x, y, z); one.setScalar(sc * (gold ? 1.15 : 1)); B.compose(base, yawQ, one);
    put(H.body, n, 0, .42, 0); put(H.tail, n, 0, .64, .33);
    let hy = .8 - peck * .32, hz = -.3 - peck * .14, hr = peck * .9;
    put(H.head, n, 0, hy, hz); put(H.comb, n, 0, hy + .17, hz + .02, hr); put(H.wattle, n, 0, hy - .13, hz - .1); put(H.beak, n, 0, hy - .02, hz - .17, hr * .5);
    put(H.eye, n * 2, -.1, hy + .04, hz - .11); put(H.eye, n * 2 + 1, .1, hy + .04, hz - .11);
    put(H.wing, n * 2, -.27, .5, .02, 0, 0, flap); put(H.wing, n * 2 + 1, .27, .5, .02, 0, 0, -flap);
    put(H.leg, n * 2, -.09, .26, 0, legs); put(H.leg, n * 2 + 1, .09, .26, 0, -legs);
    let c = gold ? tm.gold : tm.white;
    for (let mesh of [H.body, H.tail, H.head]) mesh.setColorAt(n, c);
    H.wing.setColorAt(n * 2, c); H.wing.setColorAt(n * 2 + 1, c);
    if (gold && gi < v.halos.length) { let hl = v.halos[gi++]; hl.visible = true; hl.position.set(x, y + .6, z); hl.scale.setScalar(2.2 + Math.sin(wt * 5 + h.id) * .2) }
    n++;
  }
  for (let i = gi; i < v.halos.length; i++) v.halos[i].visible = false;
  for (let k in H) { let mesh = H[k], dbl = mesh === H.eye || mesh === H.wing || mesh === H.leg; mesh.count = dbl ? n * 2 : n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true }
}

// ---------------------------------------------------------------------------------------------
// Eventi, interfaccia e conclusione
// ---------------------------------------------------------------------------------------------
function events(v, s, me) {
  let uid = v.ctx.uid, nm = id => name(v, id), last = s.ev.at(-1)?.n ?? 0;
  if (v.evSeen < 0) { v.evSeen = last; return }
  let gone = !!me?.out && plusOn(v);
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    if (gone && e.k !== 'peat' && (e.id === uid || e.from === uid || e.by === uid)) continue;   // mangiato: niente avvisi personali
    let mine = e.id === uid, k = v.runners.get(e.id), near = me ? Math.hypot(e.x - me.x, e.z - me.z) < 14 : true;
    if (e.k === 'grab') { feathers(v, e.x, .5, e.z, e.gold ? 10 : 5, e.gold); if (mine || near) sfx(v, 'grab', mine ? 1 : .4); if (mine && e.gold) banner(v, '🌟 Hai preso la gallina d’oro!', 'Portala nel tuo recinto: vale 3', 1800, 'gold') }
    else if (e.k === 'steal') {
      feathers(v, e.x, .5, e.z, 10, e.gold); if (mine || near) sfx(v, 'steal', mine ? 1 : .4);
      if (mine) banner(v, '🦊 Rubata a ' + nm(e.from) + '!', 'Ora scappa verso il tuo recinto', 1300, 'good');
      else if (e.from === uid) { banner(v, '😱 ' + nm(e.id) + ' ti ruba una gallina!', 'Corri a riprendertela con la SPINTA', 1600, 'bad'); sfx(v, 'lost') }
    }
    else if (e.k === 'dep') {
      burst(v, e.x, 1, e.z, 24, '#ffe680', 3.5, 4, .7, 1.2);
      if (mine) { sfx(v, 'dep'); banner(v, '🏠 +' + e.pts + (e.pts === 1 ? ' gallina' : ' galline') + ' nel recinto!', '', 1200, 'good'); let el = v.stage.querySelector('#hg-mine'); el?.classList.remove('pop'); void el?.offsetWidth; el?.classList.add('pop') }
      let i = ids(v.r).indexOf(e.id), pb = v.pens[i]; if (pb) { pb.el.classList.remove('bump'); void pb.el.offsetWidth; pb.el.classList.add('bump') }
    }
    else if (e.k === 'dash') { burst(v, e.x, .2, e.z, 10, '#d8b88a', 2.5, 1.2, .45, 1.3); if (mine) sfx(v, 'dash') }
    else if (e.k === 'hit') {
      feathers(v, e.x, 1.6, e.z, 6 + e.n * 6, false); burst(v, e.x, .4, e.z, 16, '#e8d0a8', 4, 2.5, .5, 1.3); if (mine || e.by === uid || near) sfx(v, 'hit', mine || e.by === uid ? 1 : .5);
      if (mine) { v.shake = .6; banner(v, '💥 ' + nm(e.by) + ' ti ha travolto!', e.n ? 'Ti sono scappate ' + e.n + (e.n > 1 ? ' galline' : ' gallina') : 'Per fortuna non avevi galline', 1600, 'bad') }
      else if (e.by === uid) banner(v, '💥 Hai travolto ' + nm(e.id) + '!', e.n ? (e.n > 1 ? e.n + ' galline a terra: prendile!' : '1 gallina a terra: prendila!') : '', 1300, 'good');
    }
    else if (e.k === 'hatch') { burst(v, e.x, .6, e.z, 10, '#ffffff', 2, 2, .5); if (near) sfx(v, 'hatch', .5) }
    else if (e.k === 'gold') { burst(v, e.x, .8, e.z, 30, '#ffd24a', 4, 4, .8, 1.4); sfx(v, 'gold'); if (!plusOn(v)) banner(v, '🌟 Dal pollaio esce una GALLINA D’ORO!', 'Vale 3 galline', 2200, 'gold') }
    else if (e.k === 'pcall') { sfx(v, 'polly'); v.shake = .5; banner(v, '👑 RE POLLY vi chiama sulla collina!', 'Fermi tutti… è ora di contare le galline', 1700, 'polly'); if (v.ready) for (let p of s.players) if (!p.out) { let k = v.runners.get(p.id); burst(v, p.x, 1, p.z, 18, '#ff9ae6', 3, 3, .6, 1.2); if (k) k.init = false } }
    else if (e.k === 'pcount') { sfx(v, 'drum'); banner(v, '🔍 Re Polly conta le galline…', 'Uno alla volta: recinto + galline in testa', 1800, 'polly') }
    else if (e.k === 'preveal') { sfx(v, 'reveal', e.id === uid ? 1 : .7); let k = v.runners.get(e.id); if (k && v.ready) burst(v, k.x, 2.4, k.z, 12, '#fff1b0', 2, 2, .5, 1) }
    else if (e.k === 'plow') { sfx(v, 'sting'); let pc = s.pc, who = pc?.vic; banner(v, who === uid ? '😱 Hai meno galline di tutti!' : '👇 ' + nm(who) + ' ha meno galline di tutti', 'Solo ' + e.cnt + (e.cnt === 1 ? ' gallina' : ' galline') + ' · nessun pareggio', 2400, who === uid ? 'bad' : 'polly') }
    else if (e.k === 'ptie') { sfx(v, 'sting'); let pc = s.pc, inTie = pc?.tied.includes(uid); banner(v, '⚖️ PAREGGIO! ' + e.tied + ' ladri con ' + e.cnt + (e.cnt === 1 ? ' gallina' : ' galline'), inTie ? 'Ci sei anche tu… Re Polly tira a sorte!' : 'Re Polly tira a sorte chi mangiare…', 2400, inTie ? 'bad' : 'polly') }
    else if (e.k === 'peat') {
      let left = s.players.filter(p => !p.out).length, late = Math.max(0, (s.tick - e.t) * DT), wait = Math.max(0, EAT_GULP * 1000 - late);
      sfx(v, 'whoosh'); let k = v.runners.get(e.id); if (k && v.ready) burst(v, k.x, 1, k.z, 26, '#ff9ae6', 3, 5, .7, 1.3);
      setTimeout(() => {
        if (view !== v) return;
        sfx(v, 'eat'); v.shake = .9; let sc = v.polly?.scale || 1.5; feathers(v, 0, 1.85 + 1.35 * sc, 0, 40, false); burst(v, 0, 3.2, 0, 30, '#ffd24a', 5, 4, .8, 1.4);
        let g = v.stage.querySelector('#hg-gnam'); if (g) { g.innerHTML = 'GNAM!<small>' + esc(mine ? 'Re Polly ti ha mangiato' : nm(e.id) + ' è stato mangiato') + '</small>'; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on') }
        setTimeout(() => { if (view !== v) return; sfx(v, 'burp');
          if (mine) banner(v, '🍗 Re Polly ti ha mangiato!', e.tie ? 'Pareggio con il meno… e la sorte ha scelto te' : 'Avevi meno galline di tutti · ora guardi la sfida', 2600, 'bad');
          else banner(v, '🍗 Re Polly ha mangiato ' + nm(e.id) + '!', (e.tie ? 'Pareggio: scelto a sorte' : 'Aveva meno galline') + (left > 1 ? ' · restate in ' + left : ''), 2400, 'polly');
        }, 350);
      }, wait);
    }
    else if (e.k === 'pgo') { if (s.players.find(p => p.id === uid && !p.out)) banner(v, '🐔 Via! Re Polly torna tra 20 secondi', 'Dalla collina esce una gallina d’oro (vale 3)', 1800, 'gold') }
  }
  v.evSeen = Math.max(v.evSeen, last);
  let left = (TICKS - s.tick) * DT;
  if (plusOn(v)) { let nx = pollyNext(s), k = 'p5-' + nx.k; if (!s.polly && s.tick > 0 && nx.ms <= 5000 && nx.ms > 4000 && !v.once.has(k)) { v.once.add(k); sfx(v, 'warn'); banner(v, '⏰ Re Polly arriva tra 5 secondi!', 'Porta le galline al sicuro (contano anche quelle in testa)', 1500, 'bad') } }
  else if (s.tick > 0 && left <= 10000 && left > 9000 && !v.once.has('ten')) { v.once.add('ten'); banner(v, '⏰ Ultimi 10 secondi!', 'Svelti, al recinto!', 1300, 'bad') }
  if (s.end && plusOn(v) && !v.once.has('end')) {
    v.once.add('end'); let w = s.players.find(p => !p.out);
    setTimeout(() => { if (view !== v) return; sfx(v, 'end'); banner(v, '👑 ' + (w?.id === uid ? 'Sei l’ultimo ladro rimasto!' : (w ? nm(w.id) : '') + ' è l’ultimo ladro rimasto!'), 'Re Polly è sazio: la fattoria è sua', 2600, 'gold'); if (v.camera) confetti(v, v.camera.position.x, 6, v.camera.position.z - 9, 120) }, 1400);
  }
  if (s.end && !v.once.has('end')) {
    v.once.add('end'); let top = [...s.players].sort((a, b) => b.score - a.score || b.steals - a.steals || a.i - b.i)[0];
    sfx(v, 'end'); banner(v, '⏰ Tempo scaduto!', top ? 'Il recinto più pieno è ' + (top.id === uid ? 'il tuo!' : 'di ' + nm(top.id)) : '', 2400, 'gold');
    if (v.camera) confetti(v, v.camera.position.x, 6, v.camera.position.z - 9, 120);
  }
}
// Plus: quanto manca alla prossima chiamata di Re Polly.
function pollyNext(s) { let k = Math.floor(s.tick / CYCLE) + 1; return { k, ms: Math.max(0, (k * CYCLE - POLLY_T - s.tick) * DT) } }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.hg-wrap')?.querySelector(sel), ctx = v.ctx, started = now >= m.startsAt;
  const set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let plus = plusOn(v), left = s.end ? 0 : started ? Math.max(0, m.deadline - now) : HENS_MS, tl = fmt(left);
  if (plus) { let nx = pollyNext(s); left = s.end ? 0 : s.polly ? 0 : started ? nx.ms - (now - m.startsAt - s.tick * DT) : POLLY_PLAY * DT; tl = s.end ? '👑' : s.polly ? '👑 ORA!' : fmt(left); set('#hg-timer', '👑 ' + tl.replace('👑 ', '').replace('👑', '')); set('#hg-clock', tl.replace('👑 ', '')); q('#hg-timer')?.classList.toggle('hot', started && !s.end && (!!s.polly || left <= 5000)); let po = q('#hg-polly'); po?.classList.toggle('on', !!s.polly) }
  else { set('#hg-timer', tl); set('#hg-clock', tl); q('#hg-timer')?.classList.toggle('hot', started && left <= 10000 && left > 0) }
  let rows = [...s.players].sort((a, b) => b.score - a.score || b.steals - a.steals || a.i - b.i), spect = !playing(v) || !!me?.out;
  if (plus) set('#hg-pos', s.players.filter(p => !p.out).length);
  st.classList.toggle('hg-spect', spect);
  if (me && !spect) {
    set('#hg-my', me.score); if (!plus) set('#hg-pos', (rows.indexOf(me) + 1) + '°');
    let c = q('#hg-carry'), ch = '<small>IN TESTA</small>' + [0, 1, 2].map(i => { let h = s.hens[me.carry[i]]; return `<i class="${h ? 'on' : ''}">${h?.val > 1 ? '🌟' : '🐔'}</i>` }).join('');
    if (c && c.dataset.h !== ch) { c.dataset.h = ch; c.innerHTML = ch } c?.classList.toggle('full', me.carry.length >= CARRY_MAX);
    let db = q('#hg-dash'); if (db) { db.style.setProperty('--cd', (me.cd > 0 ? me.cd / DASH_CD * 100 : 0) + '%'); db.classList.toggle('wait', me.cd > 0) }
    let hint = q('#hg-hint'), txt = '', home = false;
    if (racing(v) && me.stun <= 0) {
      let own = v.L.pens[me.i];
      if (me.carry.length && !hensInPen(own, me.x, me.z)) { home = true; txt = me.carry.length >= CARRY_MAX ? '🐔 Sei pieno! Porta le galline nel tuo recinto' : '🏠 Segui la freccia verde fino al tuo recinto' }
      else if (me.cd <= 0) {
        let foe = null; for (let o of s.players) { if (o === me || o.imm > 0 || o.stun > 0 || !o.carry.length) continue; if (Math.hypot(o.x - me.x, o.z - me.z) < 3.2) { foe = o; break } }
        if (foe) txt = (MOBILE ? '💥 SPINTA! ' : '💥 Premi SPAZIO! ') + name(v, foe.id) + ' porta ' + foe.carry.length + (foe.carry.length > 1 ? ' galline' : ' gallina');
      }
    }
    if (hint) { hint.style.display = txt ? 'block' : 'none'; hint.classList.toggle('home', home); if (hint.textContent !== txt) hint.textContent = txt }
  }
  if (spect) { let w = s.players.find(p => p.id === v.watch), t = w ? name(v, w.id) + (plus ? '' : ' · 🐔' + w.score) : '—'; set('#hg-spec-name', t); q('#hg-spec')?.style.setProperty('--ink', w ? ctx.color(w.id) : '#fff') }
  // Plus: niente classifica. In ordine fisso, le galline degli altri sono ???; chi è stato mangiato è barrato.
  let bh = plus ? '<div class="hg-board-h">LADRI IN GARA</div>' + s.players.map(p => `<div class="hg-row ${p.id === ctx.uid ? 'me' : ''} ${p.out ? 'out' : ''}" style="--ink:${ctx.color(p.id)}">${avatar(v, p.id)}<span class="hg-rn">${esc(p.id === ctx.uid ? 'Tu' : name(v, p.id))}</span><b class="${p.id === ctx.uid || p.out ? '' : 'hg-q'}">${p.out ? '🍗' : p.id === ctx.uid ? '🐔 ' + p.score : '🐔 ???'}</b></div>`).join('')
    : rows.map(p => `<div class="hg-row ${p.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(p.id)}">${avatar(v, p.id)}<span class="hg-rn">${esc(p.id === ctx.uid ? 'Tu' : name(v, p.id))}</span><b>🐔 ${p.score}</b></div>`).join(''), board = q('#hg-board');
  if (board && board.dataset.h !== bh) { board.dataset.h = bh; board.innerHTML = bh }
  s.players.forEach(p => { let b = v.pens[p.i], val = plus && p.id !== ctx.uid ? (p.out ? '🍗' : '???') : p.score; if (b && b.shown !== val) { b.shown = val; b.b.textContent = (p.out && plus ? '' : '🐔 ') + val; b.el.style.opacity = p.out ? .55 : '' } });
  let intro = q('#hg-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 1200; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#hg-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#hg-banner'); if (!b) return;
  b.className = 'hg-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · LADRI DI GALLINE${r.plus ? ' PLUS' : ''}</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(name(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${r.plus ? (x.eatenAt ? '🍗 ' + fmt(x.eatenAt) + ' · 🐔 ' + (x.owned ?? x.score) : '👑 ultimo rimasto · 🐔 ' + x.score) : '🐔 ' + x.score + ' · 🦊 ' + (x.steals || 0) + ' rubate · 💥 ' + (x.tackles || 0)}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
