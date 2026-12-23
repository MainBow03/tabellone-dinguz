// Star Party · Fuga dalla Magione
// Una villa infestata vista di fronte, tagliata come una casa delle bambole: 4 piani a balconata con 6 porte
// ciascuno e, al piano terra, l'atrio con il portone d'uscita. Su ogni piano 1 porta porta giù al piano
// inferiore e le altre 5 teletrasportano davanti a un'altra porta dello stesso piano. Le porte giuste e i
// collegamenti li sceglie l'host all'inizio della partita (manorDoors nella stanza Firebase): sono gli stessi
// per tutti, cambiano a ogni partita e ogni giocatore esplora per conto suo (nessuno blocca le porte agli altri).
// Vince chi esce per primo dal portone; dopo il primo arrivo restano al massimo 30 secondi.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor).
// I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione crownInput, stream
// Realtime 'crown'), quindi le regole Firebase non cambiano.
import { bindPad } from './touch-pad.js?v=3';

export const MANOR_MS = 120000;
export const MANOR_DT = 50;
const DT = MANOR_DT, TICKS = MANOR_MS / DT, H = DT / 1000;
const TOUR = 9500, GRACE = 4000, END_SHOW = 3500, LAST_T = 600; // 30 s dopo il primo arrivo
const check = (v, msg) => { if (!v) throw Error(msg) };

// ---------------------------------------------------------------------------------------------
// Struttura della villa (unità di mondo). Livello 0 = ultimo piano (Piano 4), 3 = Piano 1, 4 = atrio.
// ---------------------------------------------------------------------------------------------
export const FLOORS = 4, ATRIUM = 4, NDOORS = 6;
export const DOOR_X = [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5];
export const FLOOR_NAMES = ['Piano 4', 'Piano 3', 'Piano 2', 'Piano 1', 'Atrio'];
export const DOOR_SIGNS = ['🌙', '⭐', '🔑', '🕯️', '🦉', '👑'];
const XMIN = -14, XMAX = 14, ZMIN = .55, ZMAX = 2.75, ZDOOR = 1.05;
const NEAR_X = 1.6, NEAR_Z = 2.3;    // raggio largo: basta essere davanti alla porta, anche non perfettamente centrati
const AUTO_X = 1.0;              // camminando contro il muro dentro questo raggio dalla porta si entra da soli
const STAIR_X = 13.6;            // porte delle scale ai lati dell'atrio
const SPEED = 4.4;
const IN_T = 10, WARP_T = 8, DOWN_T = 14, OUT_T = 8, EXIT_T = 16;

// ---------------------------------------------------------------------------------------------
// Matematica deterministica
// ---------------------------------------------------------------------------------------------
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
const DIRS = [[1, 0], [.9238795325, .3826834324], [.7071067812, .7071067812], [.3826834324, .9238795325], [0, 1], [-.3826834324, .9238795325], [-.7071067812, .7071067812], [-.9238795325, .3826834324], [-1, 0], [-.9238795325, -.3826834324], [-.7071067812, -.7071067812], [-.3826834324, -.9238795325], [0, -1], [.3826834324, -.9238795325], [.7071067812, -.7071067812], [.9238795325, -.3826834324]];

// Comando: bit 0-3 direzione (16), bit 4 = in movimento, bit 5 = INTERAGISCI (tasto E) premuto.
export const manorValidMask = m => Number.isInteger(m) && m >= 0 && m <= 63;
export function manorMaskFor(x, z, act) {
  let l = Math.sqrt(x * x + z * z), a = act ? 32 : 0; if (l < .2) return a;
  let best = 0, bd = -9; for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * x + DIRS[i][1] * z; if (d > bd) { bd = d; best = i } }
  return best | 16 | a;
}

// Porte della partita: per ogni piano la porta giusta e, per le 5 sbagliate, la porta davanti a cui si
// riappare (sempre un'altra porta dello stesso piano). Generate una volta dall'host e salvate nella stanza.
// `to` è piatto (piano*6 + porta, -1 = porta giusta) perché Firestore non accetta array dentro array.
export function manorDoorsFor(seedStr) {
  let seed = hash(String(seedStr)), ok = [], to = [];
  for (let f = 0; f < FLOORS; f++) {
    let k = Math.floor(roll(seed, f, 1) * NDOORS) % NDOORS;
    // niente porta giusta nella stessa colonna del piano sopra: si deve cercare davvero
    if (f && k === ok[f - 1]) k = (k + 1 + Math.floor(roll(seed, f, 2) * (NDOORS - 1))) % NDOORS;
    ok.push(k);
    let row = [];
    for (let d = 0; d < NDOORS; d++) {
      if (d === k) { row.push(-1); continue }
      let j = (d + 1 + Math.floor(roll(seed, f, 10 + d) * (NDOORS - 1))) % NDOORS; // sempre != d
      row.push(j);
    }
    to.push(...row);
  }
  return { ok, to };
}
export function manorValidDoors(D) {
  if (!D || !Array.isArray(D.ok) || !Array.isArray(D.to) || D.ok.length !== FLOORS || D.to.length !== FLOORS * NDOORS) return false;
  for (let f = 0; f < FLOORS; f++) {
    let k = D.ok[f], row = D.to.slice(f * NDOORS, f * NDOORS + NDOORS);
    if (!Number.isInteger(k) || k < 0 || k >= NDOORS) return false;
    for (let d = 0; d < NDOORS; d++) { let j = row[d]; if (d === k ? j !== -1 : !(Number.isInteger(j) && j >= 0 && j < NDOORS && j !== d)) return false }
  }
  return true;
}

function ids(r) { return r.mini.manorIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }
export const startX = (i, n) => n <= 1 ? 0 : -2.6 + 5.2 * i / (n - 1);

function initial(r) {
  let list = ids(r), seed = hash(r.mini.crownKey || 'x'), n = list.length;
  let D = manorValidDoors(r.mini.manorDoors) ? r.mini.manorDoors : manorDoorsFor(r.mini.crownKey || 'x');
  let s = { tick: 0, seed, end: 0, first: 0, fins: 0, ev: [], ok: D.ok.slice(), to: [0, 1, 2, 3].map(f => D.to.slice(f * NDOORS, f * NDOORS + NDOORS)) };
  s.players = list.map((id, i) => ({
    id, i, x: startX(i, n), z: 1.9, vx: 0, vz: 0, fx: 0, fz: 1, f: 0, fAt: 0, st: 0, t: 0, door: -1, od: -1, tx: 0, tz: 0, nf: 0,
    tried: [0, 0, 0, 0], doors: 0, wrong: 0, fin: 0, place: 0, mask: 0, last: 0, pm: 0,
    skill: skillOf(r, id), goal: -1, wait: 0, hint: [-1, -1, -1, -1], cmd: 0, ua: 1
  }));
  return s;
}
const nearDoor = p => { if (p.f >= ATRIUM || p.z > NEAR_Z) return -1; let best = -1, bd = NEAR_X; for (let k = 0; k < NDOORS; k++) { let d = absN(p.x - DOOR_X[k]); if (d < bd) { bd = d; best = k } } return best };
const nearGate = p => p.f === ATRIUM && absN(p.x) < 1.7 && p.z < NEAR_Z;
export const manorNearDoor = nearDoor, manorNearGate = nearGate;

function walk(p, mask) {
  if (!(mask & 16)) { p.vx = 0; p.vz = 0; return }
  let D = DIRS[mask & 15], sp = SPEED * H, x0 = p.x, z0 = p.z;
  p.x = clampN(p.x + D[0] * sp, XMIN, XMAX); p.z = clampN(p.z + D[1] * sp, ZMIN, ZMAX);
  p.vx = (p.x - x0) / H; p.vz = (p.z - z0) / H;
  if (absN(p.vx) + absN(p.vz) > .3) { let l = Math.sqrt(p.vx * p.vx + p.vz * p.vz); p.fx = p.vx / l; p.fz = p.vz / l }
}
// Muove verso (tx, tz) in `left` tick (animazioni d'ingresso/uscita dalle porte).
function glide(p, tx, tz, left) {
  let x0 = p.x, z0 = p.z, k = left <= 1 ? 1 : 1 / left;
  p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.vx = (p.x - x0) / H; p.vz = (p.z - z0) / H;
}

// CPU: cercano la porta non ancora provata più vicina; a volte sbagliano scelta (meno bravi = più spesso),
// esitano un attimo quando riappaiono e, se vedono un altro scendere da una porta, possono seguirlo.
function cpuCmd(r, s, p, t) {
  if (p.st !== 0) { p.goal = -1; return 0 }
  if (t < p.wait) return 0;
  let tx, tz, act = false;
  if (p.f === ATRIUM) { tx = 0; tz = .7; act = nearGate(p) }
  else {
    let tried = p.tried[p.f];
    if (p.goal >= 0 && (tried >> p.goal & 1) && p.goal !== p.hint[p.f]) p.goal = -1;
    if (p.goal < 0) {
      let h = p.hint[p.f];
      if (h >= 0 && !(tried >> h & 1)) p.goal = h;
      else {
        let free = []; for (let k = 0; k < NDOORS; k++) if (!(tried >> k & 1)) free.push(k);
        if (!free.length) free = [0, 1, 2, 3, 4, 5];
        let slip = roll(s.seed ^ Math.imul(p.i + 1, 977), t, 3), best = free[0], bd = 1e9;
        if (slip < (1 - p.skill) * .14) best = Math.floor(roll(s.seed, t, p.i + 40) * NDOORS);        // riprova una porta già vista
        else if (slip < (1 - p.skill) * .5) best = free[Math.floor(roll(s.seed, t, p.i + 70) * free.length)];
        else for (let k of free) { let d = absN(DOOR_X[k] - p.x) + roll(s.seed, t, p.i * 13 + k) * 3; if (d < bd) { bd = d; best = k } }
        p.goal = best;
      }
    }
    tx = DOOR_X[p.goal]; tz = ZDOOR - .1;
    act = nearDoor(p) === p.goal && absN(p.x - tx) < .45;
  }
  if (act) return (p.pm & 32) ? 0 : 32;
  let dx = tx - p.x, dz = tz - p.z, l = Math.sqrt(dx * dx + dz * dz);
  if (l < .12) return 0;
  return manorMaskFor(dx / l, dz / l, false);
}

function step(r, s, maps) {
  if (s.end) return;
  let t = ++s.tick;
  for (let p of s.players) {
    let mask;
    if (p.fin) { p.vx = p.vz = 0; continue }
    if (cpuAt(r, p.id, t)) mask = cpuCmd(r, s, p, t);
    else { let cmd = maps.get(p.id)?.get(t); if (cmd !== undefined) { p.mask = cmd; p.last = t } if (t - p.last > 120) p.mask = 0; mask = p.mask }
    let press = (mask & 32) && !(p.pm & 32); p.pm = mask;
    let e = t - p.t;
    if (p.st === 0) {
      walk(p, mask);
      if (p.f === ATRIUM && (press && nearGate(p) || absN(p.x) < 1.3 && p.z <= ZMIN + .02)) { p.st = 3; p.t = t; s.ev.push({ t, id: p.id, k: 'gate', f: ATRIUM, d: -1 }); continue }
      let k = press ? nearDoor(p) : -1;
      // ingresso facile: chi spinge verso la porta (su, contro il muro) ci entra senza premere INTERAGISCI
      // (dopo essere usciti da una porta bisogna prima lasciare la direzione "su", così non si rientra per sbaglio)
      let push = (mask & 16) && DIRS[mask & 15][1] < -.7; if (!push) p.ua = 1;
      if (k < 0 && push && p.ua && p.z <= ZMIN + .02 && p.f < ATRIUM) { let a = nearDoor(p); if (a >= 0 && absN(p.x - DOOR_X[a]) < AUTO_X) k = a }
      if (k >= 0) p.ua = 0;
      if (k >= 0) { p.st = 1; p.t = t; p.door = k; p.doors++; s.ev.push({ t, id: p.id, k: 'in', f: p.f, d: k }) }
    } else if (p.st === 1) {          // entra nella porta
      glide(p, DOOR_X[p.door], -.35, IN_T - e + 1);
      if (e >= IN_T) {
        let f = p.f, k = p.door;
        if (k === s.ok[f]) {
          p.nf = f + 1; p.st = 2; p.t = t; p.tried[f] |= 1 << k;
          if (p.nf === ATRIUM) { p.od = DOOR_X[k] < 0 ? 6 : 7; p.tx = DOOR_X[k] < 0 ? -STAIR_X : STAIR_X } else { p.od = k; p.tx = DOOR_X[k] }
          s.ev.push({ t, id: p.id, k: 'down', f, d: k });
          // chi è sullo stesso piano lo vede sparire: le CPU attente se lo ricordano
          for (let q of s.players) if (q !== p && !q.fin && q.f === f && q.st === 0 && roll(s.seed ^ Math.imul(q.i + 7, 131), t, 9) < .2 + q.skill * .45) q.hint[f] = k;
        } else {
          p.nf = f; p.st = 2; p.t = t; p.tried[f] |= 1 << k; p.wrong++; p.od = s.to[f][k]; p.tx = DOOR_X[p.od];
          s.ev.push({ t, id: p.id, k: 'wrong', f, d: k, to: p.od });
        }
        p.vx = p.vz = 0;
      }
    } else if (p.st === 2) {          // dentro la porta: teletrasporto
      p.vx = p.vz = 0;
      if (e >= (p.nf !== p.f ? DOWN_T : WARP_T)) {
        if (p.nf !== p.f) { p.f = p.nf; p.fAt = t; p.goal = -1 }
        p.x = p.tx; p.z = -.35; p.st = 4; p.t = t; p.goal = -1;
        s.ev.push({ t, id: p.id, k: 'out', f: p.f, d: p.od });
      }
    } else if (p.st === 4) {          // esce dalla porta di arrivo
      glide(p, p.tx, ZDOOR + .15, OUT_T - e + 1);
      if (e >= OUT_T) { p.st = 0; p.t = t; p.wait = t + 1 + Math.floor((1 - p.skill) * 10 + roll(s.seed, t, p.i + 90) * 6) }
    } else if (p.st === 3) {          // attraversa il portone
      glide(p, 0, -.5, EXIT_T - e + 1);
      if (e >= EXIT_T) { p.fin = t; p.place = ++s.fins; p.vx = p.vz = 0; if (!s.first) s.first = t; s.ev.push({ t, id: p.id, k: 'fin', f: ATRIUM, d: -1, place: p.place }) }
    }
  }
  if (s.ev.length > 80) s.ev = s.ev.slice(-80);
  let n = s.players.length;
  if (n && s.fins >= Math.max(1, n - 1)) s.end = t; // basta l'arrivo del penultimo
  else if (t >= TICKS || (s.first && t >= s.first + LAST_T)) s.end = t;
}
export const manorLimit = s => s.first ? Math.min(TICKS, s.first + LAST_T) : TICKS;

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function manorSim(r, now, extraId = '', extra = []) {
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
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 50) c.cps.splice(0, c.cps.length - 50) }
  }
  return c.sim;
}
export function manorClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e TNT Tag)
// ---------------------------------------------------------------------------------------------
export function manorStart(r, now) {
  check(r.order.length >= 1, 'Servono concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.manorIds = r.order.slice();
  m.manorDoors = manorDoorsFor(m.crownKey + ':porte');
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + MANOR_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function manorInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'manor' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && manorValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
// Classifica: prima chi è uscito (in ordine di arrivo), poi chi è arrivato più in basso, prima.
function rowsOf(s) {
  let end = s.end || s.tick;
  return [...s.players].sort((a, b) => (a.fin ? 0 : 1) - (b.fin ? 0 : 1) || (a.fin || 0) - (b.fin || 0) || b.f - a.f || a.fAt - b.fAt || a.wrong - b.wrong || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !!p.fin, time: (p.fin || end) * DT, floor: p.f, fAt: p.fAt, score: p.fin ? 5 : p.f, doors: p.doors, wrong: p.wrong }));
}
export function manorRows(r, now) { let m = r.mini; return rowsOf(manorSim(r, Math.min(now, m.deadline))) }
export function manorComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'manor' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = manorSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __manorTest = { initial, step, cpuCmd, rowsOf, nearDoor, nearGate, TICKS, DT, LAST_T, IN_T, WARP_T, DOWN_T, OUT_T, EXIT_T };

// =============================================================================================
// Vista 3D: la Magione vista di fronte (facciata tagliata come una casa delle bambole), tutti i piani
// visibili insieme sui PC; sui telefoni la telecamera segue il proprio piano.
// =============================================================================================
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const PAWN_H = 2.35;    // altezza a schermo del personaggio, in unità di mondo (porte alte 2.9)
const FH = 5, HALF = 15.5, DEPTH = 3.4, ROOF = FLOORS * FH + FH;    // il soffitto del Piano 4 è a y=25
const YL = l => (FLOORS - l) * FH;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const ACT_KEYS = new Set(['KeyE', 'Enter']);
const INKS = ['#ff4b5c', '#3b8bff', '#3fd46a', '#ffd23f', '#b46bff', '#ff8a2a', '#ff6fc8', '#38d9ff'];
const SHORT = ['4°', '3°', '2°', '1°', 'T'];
const fmtT = ms => { let s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
// Temi dei piani (grafica originale): carta da parati, porte, finiture.
const THEMES = [
  { name: 'Soffitta delle Ragnatele', wall: '#3b2a4f', pat: '#4d3866', door: '#4a3a6e', band: '#2a1f3c', trim: '#b9a7d8', light: '#c8a2ff' },
  { name: 'Galleria dei Ritratti', wall: '#4a1d2c', pat: '#62283b', door: '#6e2a36', band: '#3a121c', trim: '#e0b860', light: '#ffb070' },
  { name: 'Biblioteca Sussurrante', wall: '#1f3a33', pat: '#2b4d43', door: '#2f5a4e', band: '#15302a', trim: '#d6c27a', light: '#9fffd0' },
  { name: 'Sala dei Lampadari', wall: '#22284f', pat: '#2f3768', door: '#30407c', band: '#1a2048', trim: '#f0c45a', light: '#ffd27a' },
  { name: 'Atrio del Portone', wall: '#3a3848', pat: '#474457', door: '#5a2a3a', band: '#2a1620', trim: '#f0c45a', light: '#ffcc80' }
];
export const MANOR_HOST = 'Maggiordomo Brividino';
let view = null;

const css = `
.mn-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.mn-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.mn-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;font-style:italic;background:linear-gradient(180deg,#fff,#d8c2ff 45%,#9a6bff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #1a0a30)}
.mn-head p{margin:4px 0 0;opacity:.9;font-size:.9rem}.mn-head p b{color:#ffd27a}
.mn-clock{text-align:right;background:linear-gradient(180deg,#2a1c4ae6,#0e0820e6);border:1px solid #b89aff88;border-radius:16px;padding:6px 14px}
.mn-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.mn-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffd27a}
.mn-stage{position:relative;height:clamp(430px,calc(100svh - 140px),900px);border-radius:24px;overflow:hidden;background:#0c0818;border:3px solid #b89aff;box-shadow:0 0 0 5px #2a1450,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.mn-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.mn-layer{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.mn-tag{position:absolute;left:0;top:0;width:100px;height:120px;transform-origin:50% 100%;will-change:transform,opacity;pointer-events:none}
.mn-body{position:absolute;inset:0;transform-origin:50% 100%;display:flex;align-items:flex-end;justify-content:center;font-size:64px;line-height:1}
.mn-body img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 0 3px var(--ink,#fff)) drop-shadow(0 6px 6px #000a)}
.mn-body.ok{font-size:0}
.mn-tag.me .mn-body img{filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 7px #ffd27a) drop-shadow(0 6px 6px #000a)}
.mn-lab{position:absolute;left:50%;bottom:100%;margin-left:-40px;width:80px;display:flex;flex-direction:column;align-items:center;transform-origin:50% 100%}
.mn-lab i{width:0;height:0;border:7px solid transparent;border-top:9px solid var(--ink,#fff);filter:drop-shadow(0 2px 2px #0008)}
.mn-tag.me .mn-lab:before{content:'TU';padding:0 7px;border-radius:8px;background:#fff;color:#22104a;font:1000 .7rem system-ui;letter-spacing:.08em;box-shadow:0 0 0 2px var(--ink,#ffd27a),0 2px 8px #0008}
.mn-tag b{position:absolute;top:-6px;right:-4px;padding:1px 6px;border-radius:9px;background:#ffd23f;color:#3a1a00;font:1000 .72rem system-ui;box-shadow:0 2px 6px #0008;display:none}
.mn-tag.fin b{display:block}
.mn-prompt{position:absolute;left:0;top:0;z-index:90;display:none;align-items:center;gap:6px;padding:4px 10px 4px 5px;border-radius:999px;background:#fff;color:#22104a;font:1000 .85rem system-ui;box-shadow:0 4px 14px #000a,0 0 0 3px #ffd27a;white-space:nowrap;animation:mn-bob .8s ease-in-out infinite alternate}
.mn-prompt kbd{display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:#22104a;color:#ffd27a;font:1000 .9rem system-ui;box-shadow:inset 0 -3px 0 #0006}
@keyframes mn-bob{from{margin-top:0}to{margin-top:-6px}}
.mn-top{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none;z-index:4}
.mn-chip{display:flex;align-items:center;gap:4px;padding:2px 9px 2px 2px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 0 #0005,0 4px 12px #0006;color:#fff;font-weight:1000;text-shadow:0 1px 2px #0009;font-size:.86rem}
.mn-chip.me{outline:3px solid #fff;outline-offset:2px}
.mn-chip.fin{background:linear-gradient(180deg,#ffe46a,#ff9a3a);color:#3a1a00;text-shadow:none}
.mn-av{flex:none;width:26px;height:26px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem;position:relative}
.mn-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top}
.mn-timer{position:absolute;left:10px;top:48px;z-index:4;pointer-events:none;padding:3px 14px 5px;border-radius:14px;background:#120a26d8;border:2px solid #b89aff;box-shadow:0 4px 14px #0008;text-align:center;min-width:92px}
.mn-timer b{display:block;font:1000 1.6rem ui-monospace,Menlo,monospace;color:#ffd27a;line-height:1.05}
.mn-timer small{display:block;font-size:.52rem;letter-spacing:.16em;opacity:.8;font-weight:900}
.mn-timer em{display:block;margin-top:3px;padding:2px 8px;border-radius:9px;background:#ffd27a;color:#2a1450;font:1000 .78rem system-ui;font-style:normal}
.mn-timer.hot{background:#b8203ad8;border-color:#fff;animation:mn-pulse .5s infinite alternate}.mn-timer.hot b{color:#fff}
@keyframes mn-pulse{to{transform:scale(1.06)}}
.mn-map{position:absolute;right:10px;top:48px;z-index:4;pointer-events:none;display:flex;flex-direction:column;gap:3px;padding:6px 6px 6px 4px;border-radius:14px;background:#120a26c8;border:1px solid #ffffff38;box-shadow:0 4px 14px #0008}
.mn-map div{display:flex;align-items:center;gap:3px;min-height:22px;padding-right:2px;border-radius:8px}
.mn-map div.mine{background:#ffd27a33}
.mn-map i{flex:none;width:30px;font:1000 .62rem system-ui;font-style:normal;text-align:center;color:#d8c2ff;letter-spacing:.04em}
.mn-map .mn-av{width:20px;height:20px;border-width:1.5px;font-size:.7rem}
.mn-map div.out i{color:#ffd23f}
.mn-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:#e8f0ff;opacity:0}
.mn-wipe{position:absolute;inset:0;z-index:5;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 50%,transparent 18%,#3a1470cc 55%,#12052af2 85%)}
.mn-wipe:before{content:'';position:absolute;inset:-40%;background:conic-gradient(from 0deg,#b46bff00,#b46bff66,#6b3aff00,#ff6fc866,#b46bff00,#6bd0ff55,#b46bff00);border-radius:50%;animation:mn-spin 1s linear infinite;mask:radial-gradient(circle,transparent 22%,#000 60%);-webkit-mask:radial-gradient(circle,transparent 22%,#000 60%)}
.mn-wipe.gold{background:radial-gradient(circle at 50% 50%,transparent 18%,#a8741acc 55%,#3a2206f2 85%)}
@keyframes mn-spin{to{transform:rotate(360deg)}}
.mn-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.mn-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #22104a;text-shadow:0 8px 0 #22104a,0 0 40px #b89aff;animation:mn-beat .9s ease both}
.mn-count span.go{color:#ffd27a}
@keyframes mn-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.mn-banner{position:absolute;left:50%;top:clamp(110px,26%,220px);transform:translate(-50%,-50%);z-index:7;display:none;align-items:center;gap:10px;pointer-events:none;padding:8px 20px 8px 12px;border-radius:18px;font-weight:1000;font-size:clamp(1rem,2.5vw,1.5rem);max-width:92%;background:linear-gradient(180deg,#fff,#efe4ff);color:#22104a;box-shadow:0 10px 30px #0008;animation:mn-pop .35s cubic-bezier(.2,1.5,.4,1)}
.mn-banner span{font-size:1.7em;line-height:1}
.mn-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.mn-banner.bad{background:linear-gradient(180deg,#f2e6ff,#b88aff);color:#2a0a4a}
.mn-banner.good{background:linear-gradient(180deg,#fffbe6,#ffd76a);color:#3a2000}
.mn-banner.win{background:linear-gradient(180deg,#fffbe6,#ff9a3a);color:#3a1000}
@keyframes mn-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.mn-title{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:6;pointer-events:none;text-align:center;display:none}
.mn-title h2{margin:0;font-size:clamp(2.2rem,8vw,5rem);font-weight:1000;font-style:italic;line-height:.95;color:#fff;-webkit-text-stroke:3px #22104a;text-shadow:0 6px 0 #22104a,0 0 50px #9a6bff;animation:mn-beat 1.2s ease both}
.mn-title h2 em{font-style:inherit;color:#ffd27a}
.mn-title p{margin:8px 0 0;font-weight:900;letter-spacing:.14em;font-size:.8rem;color:#d8c2ff}
.mn-host{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:8;width:min(660px,95%);display:none;align-items:center;gap:14px;padding:12px 16px;border-radius:22px;background:linear-gradient(180deg,#2a1c4af2,#0e0820f2);border:3px solid #b89aff;box-shadow:0 18px 50px #000a;pointer-events:none;animation:mn-rise .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes mn-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.mn-host img{flex:none;width:112px;height:112px;animation:mn-float 2.4s ease-in-out infinite alternate}
@keyframes mn-float{from{transform:translateY(4px) rotate(-3deg)}to{transform:translateY(-6px) rotate(3deg)}}
.mn-host small{letter-spacing:.2em;font-weight:900;color:#ffd27a;font-size:.62rem}
.mn-host p{margin:4px 0 0;font-size:clamp(.95rem,2.4vw,1.2rem);line-height:1.35;font-weight:800;min-height:3.9em}
.mn-host p b{color:#ffd27a}
.mn-host .mn-rules{margin-top:6px;font-size:.74rem;font-weight:700;opacity:.9;line-height:1.35}
.mn-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:168px;height:168px;border-radius:50%;background:radial-gradient(circle,#ffffff22 0 28%,#1a0c3a99 70%);border:2px solid #ffffff70;box-shadow:0 6px 18px #0007;touch-action:none}
.mn-stick{position:absolute;left:50%;top:50%;width:66px;height:66px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#b89aff) 55%,#22104a);box-shadow:0 4px 12px #0008;pointer-events:none}
.mn-act{position:absolute;z-index:7;right:18px;bottom:22px;width:124px;height:124px;border-radius:50%;border:3px solid #fff;background:radial-gradient(circle at 40% 30%,#d8c2ff,#7a3aff 60%,#3a1680);color:#fff;font:1000 .78rem system-ui;letter-spacing:.04em;box-shadow:0 6px 0 #1a0a40,0 10px 24px #000a;touch-action:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:0;-webkit-tap-highlight-color:transparent}
.mn-act span{font-size:1.9rem;line-height:1}
.mn-act.near{background:radial-gradient(circle at 40% 30%,#fff7d0,#ffc43a 60%,#b86a00);color:#3a1a00;animation:mn-pulse .45s infinite alternate}
.mn-act.down{transform:translateY(4px);box-shadow:0 2px 0 #1a0a40,0 6px 14px #000a}
.mn-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#0e0820b0;font-size:.74rem;white-space:nowrap;pointer-events:none}
.mn-help kbd{padding:0 5px;border-radius:5px;background:#fff;color:#22104a;font-weight:1000}
.mn-spect .mn-pad,.mn-spect .mn-act,.mn-spect .mn-help{display:none}
.mn-spectbar{position:absolute;z-index:6;left:50%;bottom:12px;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:6px 8px 6px 14px;border-radius:999px;background:#0e0820d8;border:2px solid #ffffff50;font-weight:900;font-size:.8rem;white-space:nowrap}
.mn-spect .mn-spectbar{display:flex}
.mn-spectbar button{border:0;border-radius:999px;padding:5px 12px;font-weight:1000;background:#ffd27a;color:#22104a;cursor:pointer}
.mn-pan .mn-spectbar{display:none!important}
.mn-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:#0c0818}
.mn-confetti{position:absolute;inset:0;z-index:6;pointer-events:none;overflow:hidden}
.mn-confetti i{position:absolute;top:-20px;width:10px;height:16px;border-radius:2px;animation:mn-fall 2.6s linear forwards}
@keyframes mn-fall{to{transform:translateY(110vh) rotate(720deg)}}
.mn-wrap .sp-conclude{border-radius:22px}
.mn-podium{display:flex;justify-content:center;align-items:flex-end;gap:8px;margin:4px 0 12px}
.mn-podium div{display:flex;flex-direction:column;align-items:center;gap:4px;width:84px;animation:mn-jump .7s cubic-bezier(.3,1.8,.5,1) var(--d) both}
.mn-podium div .mn-av{width:52px;height:52px;border-width:3px;font-size:1.5rem;animation:mn-hop 1.1s ease-in-out calc(var(--d) + .7s) infinite}
.mn-podium div em{display:grid;place-items:center;width:100%;border-radius:10px 10px 4px 4px;background:linear-gradient(180deg,var(--ink),#22104a);font:1000 1.2rem system-ui;font-style:normal;box-shadow:inset 0 2px 0 #fff6}
.mn-podium div b{font-size:.72rem;max-width:84px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@keyframes mn-jump{from{transform:translateY(40px) scale(.4);opacity:0}to{transform:none;opacity:1}}
@keyframes mn-hop{0%,100%{transform:none}40%{transform:translateY(-10px) rotate(-6deg)}60%{transform:translateY(-10px) rotate(6deg)}}
/* frecce scelte nelle Impostazioni: riquadro un po' più grande del joystick */
.mn-pad.tp-host{width:186px;height:186px;left:12px;bottom:12px}
@media(pointer:fine){.mn-pad,.mn-act{display:none}}
@media(pointer:coarse){.mn-help{display:none}}
@media(max-width:980px){.mn-head{display:none}.mn-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.mn-chip{font-size:.72rem;padding:2px 6px 2px 2px}.mn-chip .mn-av{width:22px;height:22px}.mn-pad{width:152px;height:152px;left:10px;bottom:14px}.mn-stick{width:60px;height:60px}.mn-act{width:112px;height:112px;right:12px;bottom:18px}.mn-host{flex-direction:column;gap:4px;text-align:center}.mn-host img{width:84px;height:84px}.mn-map{display:none}.mn-map div{min-height:17px}.mn-map i{width:20px;font-size:.55rem}.mn-map .mn-av{width:15px;height:15px;font-size:.5rem}.mn-timer{top:46px;min-width:80px;padding:2px 8px 4px}.mn-timer b{font-size:1.3rem}}
@media(max-width:560px){.mn-pad.tp-host{width:168px;height:168px;left:8px;bottom:10px}}
@media(max-height:520px) and (orientation:landscape){.mn-pad.tp-host{width:156px;height:156px;left:10px;bottom:8px}.mn-head{display:none}.mn-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.mn-pad{width:140px;height:140px;left:12px;bottom:12px}.mn-act{width:104px;height:104px;right:14px;bottom:14px}.mn-host{transform:translateX(-50%) scale(.78);transform-origin:50% 100%;bottom:2%}.mn-chip{font-size:.7rem}.mn-chip .mn-av{width:20px;height:20px}.mn-timer{top:38px}.mn-timer b{font-size:1.25rem}.mn-map{top:38px}.mn-map div{min-height:18px}.mn-map .mn-av{width:16px;height:16px}}
`;

// ---------------------------------------------------------------------------------------------
// Il presentatore (personaggio originale): un fantasma maggiordomo con monocolo e candelabro.
// ---------------------------------------------------------------------------------------------
let hostPic = '';
export function manorHostPortrait() {
  if (hostPic) return hostPic;
  let c = document.createElement('canvas'); c.width = c.height = 200; let g = c.getContext('2d'); g.scale(2, 2);
  let halo = g.createRadialGradient(50, 50, 6, 50, 50, 50); halo.addColorStop(0, 'rgba(200,170,255,.55)'); halo.addColorStop(1, 'rgba(120,80,220,0)'); g.fillStyle = halo; g.fillRect(0, 0, 100, 100);
  // corpo a goccia con la coda ondulata
  let gr = g.createLinearGradient(0, 12, 0, 92); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#cdbdf5'); g.fillStyle = gr;
  g.beginPath(); g.moveTo(22, 54); g.bezierCurveTo(20, 18, 80, 18, 78, 54); g.lineTo(80, 84);
  for (let i = 0; i < 4; i++) { let x = 80 - i * 14.5; g.quadraticCurveTo(x - 4, 94, x - 7.2, 86); g.quadraticCurveTo(x - 11, 78, x - 14.5, 86) }
  g.closePath(); g.fill(); g.strokeStyle = '#7a62b8'; g.lineWidth = 1.6; g.stroke();
  // giacca da maggiordomo e papillon
  g.fillStyle = '#2a1f46'; g.beginPath(); g.moveTo(31, 62); g.lineTo(50, 72); g.lineTo(69, 62); g.lineTo(72, 80); g.lineTo(28, 80); g.closePath(); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(42, 66); g.lineTo(50, 80); g.lineTo(58, 66); g.closePath(); g.fill();
  g.fillStyle = '#c8203a'; g.beginPath(); g.moveTo(50, 64); g.lineTo(41, 59); g.lineTo(41, 69); g.closePath(); g.fill(); g.beginPath(); g.moveTo(50, 64); g.lineTo(59, 59); g.lineTo(59, 69); g.closePath(); g.fill(); g.beginPath(); g.arc(50, 64, 2.6, 0, 7); g.fill();
  // occhi, monocolo, baffi, sorriso
  g.fillStyle = '#22104a'; g.beginPath(); g.ellipse(41, 43, 4, 5.5, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(59, 43, 4, 5.5, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(42.4, 41, 1.5, 0, 7); g.fill(); g.beginPath(); g.arc(60.4, 41, 1.5, 0, 7); g.fill();
  g.strokeStyle = '#e0b84a'; g.lineWidth = 1.8; g.beginPath(); g.arc(59, 43, 8, 0, 7); g.stroke(); g.beginPath(); g.moveTo(66, 47); g.quadraticCurveTo(70, 58, 64, 66); g.stroke();
  g.fillStyle = '#5a4a8a'; g.beginPath(); g.moveTo(50, 52); g.quadraticCurveTo(40, 49, 34, 55); g.quadraticCurveTo(42, 53, 50, 55); g.quadraticCurveTo(58, 53, 66, 55); g.quadraticCurveTo(60, 49, 50, 52); g.fill();
  g.strokeStyle = '#22104a'; g.lineWidth = 1.6; g.beginPath(); g.arc(50, 55, 5, .3, Math.PI - .3); g.stroke();
  g.fillStyle = '#ff9ab8aa'; g.beginPath(); g.arc(34, 50, 3.4, 0, 7); g.fill(); g.beginPath(); g.arc(66, 50, 3.4, 0, 7); g.fill();
  // candelabro
  g.strokeStyle = '#e0b84a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(88, 86); g.lineTo(88, 58); g.moveTo(80, 64); g.quadraticCurveTo(88, 72, 96, 64); g.stroke();
  g.fillStyle = '#fff6e0'; for (let x of [80, 88, 96]) { g.fillRect(x - 1.8, x === 88 ? 48 : 54, 3.6, 10) }
  g.fillStyle = '#9fe8ff'; for (let x of [80, 88, 96]) { g.beginPath(); g.ellipse(x, x === 88 ? 44 : 50, 2.2, 4, 0, 0, 7); g.fill() }
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(84, 70, 6, 4, -.4, 0, 7); g.fill();
  return hostPic = c.toDataURL();
}

export function manorDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv); clearTimeout(v.typeT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { for (let k of ['map', 'emissiveMap', 'alphaMap']) x[k]?.dispose?.(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
  try { v.audio?.ctx.close() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? manorSim(v.r, now, v.ctx.uid, v.pending) : manorSim(v.r, now) }
function active(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.fin && !v.sim?.end }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && active(v) }
function inkOf(v, id) { let i = ids(v.r).indexOf(id); return INKS[(i < 0 ? 0 : i) % INKS.length] }
const pname = (v, id) => v.r.players[id]?.name || 'Concorrente';

export function manorView(r, ctx) {
  let m = r.mini;
  if (view && view.key === m.crownKey && view.stage.isConnected) { view.r = r; view.ctx = ctx; return }
  manorDispose();
  if (!document.getElementById('mn-style')) { let st = document.createElement('style'); st.id = 'mn-style'; st.textContent = css; document.head.append(st) }
  let list = ids(r);
  ctx.app.innerHTML = `<section class="mn-wrap"><header class="mn-head"><div><small class="eyebrow">STAR PARTY · LA MAGIONE DEI BRIVIDI</small><h1>Fuga dalla Magione</h1><p>Trova la porta giusta su ogni piano · <b>il primo che esce dal portone vince</b></p></div><div class="mn-clock"><small>TEMPO</small><b id="mn-clock">00:00</b></div></header>
<div class="mn-stage" id="mn-stage">
<div class="mn-layer" id="mn-layer"><div class="mn-prompt" id="mn-prompt"><kbd>E</kbd><span>Entra</span></div></div><div class="mn-flash" id="mn-flash"></div><div class="mn-wipe" id="mn-wipe"></div><div class="mn-confetti" id="mn-confetti"></div>
<div class="mn-top" id="mn-top"></div><div class="mn-timer" id="mn-timer"><b>2:00</b><small>TEMPO</small><em id="mn-floor">Piano 4</em></div><div class="mn-map" id="mn-map"></div>
<div class="mn-title" id="mn-title"><h2>Fuga dalla<br><em>Magione</em></h2><p>🏚️ LA MAGIONE DEI BRIVIDI</p></div>
<div class="mn-host" id="mn-host"><img src="${manorHostPortrait()}" alt=""><div><small>IL PRESENTATORE · ${MANOR_HOST.toUpperCase()}</small><p id="mn-say"></p><div class="mn-rules">🚪 Su ogni piano <b>1 porta su 6</b> scende al piano di sotto, le altre ti spediscono davanti a un'altra porta. Ricordati quelle già provate! Per entrare <b>cammina dentro la porta</b> oppure premi <b>E</b> / <b>INTERAGISCI</b></div></div></div>
<div class="mn-count" id="mn-count"></div><div class="mn-banner" id="mn-banner"></div>
<div class="mn-pad" id="mn-pad" role="application" aria-label="Movimento"><div class="mn-stick" id="mn-stick"></div></div>
<button type="button" class="mn-act" id="mn-act" aria-label="Interagisci"><span>🚪</span>INTERAGISCI</button>
<p class="mn-help"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> per muoverti · <kbd>W</kbd> contro una porta o <kbd>E</kbd> per entrarci</p>
<div class="mn-spectbar"><span id="mn-spect-l">👀 Stai guardando</span><button type="button" id="mn-spect-b">Cambia ▶</button></div>
<div class="mn-fallback" id="mn-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div></section>`;
  let stage = ctx.app.querySelector('#mn-stage');
  let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), actKey: false, actUntil: 0, padX: 0, padY: 0, raf: 0, lastFrame: 0, time: 0, hudAt: 0, count: -1, seen: new Set(), endShown: false, recapShown: false, lastCallShown: false, bot: /mnbot/.test(location.hash), tags: new Map(), pawns: new Map(), watch: '', shake: 0, imgs: {}, nextBolt: 4 + Math.random() * 5, bolt: 0, said: false, follow: false };
  if (v.bot) window.__mnView = v;
  let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
  list.forEach(id => { let ch = ctx.roster?.[r.players[id]?.char]; v.imgs[id] = { src: ch?.img || '', alt: ch?.marbleImg || '', icon: ch?.icon || '★' } });
  stage.querySelector('#mn-pad').style.setProperty('--ink', inkOf(v, ctx.uid));
  if (!playing(v)) stage.classList.add('mn-spect');
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  // Su mobile sempre il joystick (richiesta: niente frecce in questo minigioco).
  bindPad({ pad: stage.querySelector('#mn-pad'), stick: stage.querySelector('#mn-stick'), on, tuning: { curve: 1.2 }, set: (x, y) => { v.padX = x; v.padY = y; sampleInput(v) }, onDown: () => unlockAudio(v) });
  let act = stage.querySelector('#mn-act');
  on(act, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); unlockAudio(v); v.actUntil = v.ctx.now() + 170; act.classList.add('down'); sampleInput(v) });
  for (let t of ['pointerup', 'pointercancel', 'pointerleave']) on(act, t, () => act.classList.remove('down'));
  on(act, 'contextmenu', e => e.preventDefault());
  on(window, 'keydown', e => {
    if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    if (KEYS[e.code]) { e.preventDefault(); v.keys.add(e.code); unlockAudio(v); sampleInput(v) }
    else if (ACT_KEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) { v.actKey = true; v.actUntil = v.ctx.now() + 170; unlockAudio(v); sampleInput(v) } }
  });
  on(window, 'keyup', e => { if (KEYS[e.code]) { v.keys.delete(e.code); sampleInput(v) } else if (ACT_KEYS.has(e.code)) { v.actKey = false; sampleInput(v) } });
  on(window, 'blur', () => { v.keys.clear(); v.actKey = false; sampleInput(v) });
  on(stage, 'pointerdown', () => unlockAudio(v));
  on(stage, 'contextmenu', e => e.preventDefault());
  on(stage.querySelector('#mn-spect-b'), 'click', () => { let live = v.sim?.players.filter(p => !p.fin) || []; if (!live.length) return; let i = live.findIndex(p => p.id === v.watch); v.watch = live[(i + 1) % live.length].id });
  if (MOBILE) {
    const fit = () => requestAnimationFrame(() => { if (view !== v) return; let b = stage.getBoundingClientRect(); if (Math.abs(b.top) > 4) window.scrollTo({ top: Math.max(0, scrollY + b.top - 5), behavior: 'instant' }) });
    fit(); on(window, 'orientationchange', () => setTimeout(fit, 350));
  }
  ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Fuga dalla Magione 3D non disponibile', e); stage.querySelector('#mn-fallback').style.display = 'grid' });
  let loop = ts => {
    if (view !== v) return;
    if (!stage.isConnected) { manorDispose(); return }
    v.raf = requestAnimationFrame(loop);
    let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
    try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
  };
  v.raf = requestAnimationFrame(loop);
  v.iv = setInterval(() => { if (view !== v) return; try { v.sim = mySim(v); sampleInput(v); flush(v) } catch { } }, 25);
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), x = 0, z = 0;
  for (let c of v.keys) { let k = KEYS[c]; if (k) { x += k[0]; z += k[1] } }
  if (x || z) { let l = Math.hypot(x, z); x /= l; z /= l } else { x = v.padX; z = v.padY }
  let mask = manorMaskFor(x, z, v.actKey || v.ctx.now() < v.actUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#mnbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && !me.fin) { let c = { ...me, skill: 1, goal: me.st ? -1 : (v.botGoal ?? -1), wait: 0, pm: v.lastMask, hint: [...me.hint] }; mask = cpuCmd(v.r, v.sim, c, v.sim.tick + 1); v.botGoal = c.goal }
  }
  // il comando si ripete ogni 1,5 s anche se non cambia (chi tiene premuto a lungo non si ferma)
  if (mask === v.lastMask && !(mask && cur - v.lastTick >= 30)) return;
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1 && !(last.mask & 32)) { last.mask = mask; v.lastMask = mask; return }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Fuga dalla Magione: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .7; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('manor', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0, vib = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); if (vib) { let l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * .04; l.connect(lg).connect(o.frequency); l.start(t + delay); l.stop(t + delay + dur + .05) } g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .02); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * 1); s.stop(t + delay + dur + .05) };
  if (kind === 'creak') { tone('sawtooth', 180, 260, .32, .05, 0, 23); tone('sawtooth', 240, 150, .28, .04, .22, 31); noise('bandpass', 900, 500, .5, .08, 0, 6) }
  else if (kind === 'wrong') { tone('triangle', 520, 260, .22, .2); tone('triangle', 390, 180, .3, .18, .2); tone('sine', 300, 210, .9, .12, .45, 6); noise('bandpass', 400, 2600, .5, .1, 0, 1.2) }
  else if (kind === 'right') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .2, .2, i * .07)); tone('sine', 2093, 2093, .6, .08, .35); noise('highpass', 3000, 8000, .5, .06, .3) }
  else if (kind === 'down') { noise('bandpass', 2200, 260, .7, .18, 0, 1.4); tone('sine', 900, 200, .6, .1) }
  else if (kind === 'gate') { tone('sawtooth', 90, 70, 1, .08, 0, 9); noise('lowpass', 600, 200, 1, .2); [392, 523, 659, 784].forEach((f, i) => tone('square', f, f, .16, .08, .5 + i * .1)) }
  else if (kind === 'win') { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .24, .24, i * .1)) }
  else if (kind === 'fin') { [659, 784, 988].forEach((f, i) => tone('triangle', f, f, .18, .12, i * .08)) }
  else if (kind === 'whoosh') { noise('bandpass', 300, 2400, .6, .2, 0, 1.1) }
  else if (kind === 'thunder') { noise('lowpass', 900, 70, 2.6, .55, 0, .5); noise('lowpass', 300, 60, 2, .4, .25, .5) }
  else if (kind === 'boo') { tone('sine', 330, 240, 1.4, .07, 0, 5); tone('sine', 495, 360, 1.4, .04, .05, 5) }
  else if (kind === 'bell') { [0, .5, 1].forEach(d => { tone('sine', 880, 878, 1.2, .16, d); tone('sine', 1760, 1758, .6, .05, d) }) }
}

// ---------------------------------------------------------------------------------------------
// Scena 3D
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, rep) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]) } return t;
}
const rndV = (() => { let s = 7331; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })();
function archShape(T, w, h, x0 = -w / 2) { let s = new T.Shape(), r = w / 2; s.moveTo(x0, 0); s.lineTo(x0 + w, 0); s.lineTo(x0 + w, h - r); s.absarc(x0 + r, h - r, r, 0, Math.PI, false); s.lineTo(x0, 0); return s }
function uvRemap(geo, x0, w, h) { let p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++)uv.setXY(i, (p.getX(i) - x0) / w, p.getY(i) / h); uv.needsUpdate = true; return geo }
function glowTex(T) { return canvasTex(T, 64, 64, g => { let gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64) }) }

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.stage.querySelector('#mn-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.75)); renderer.outputColorSpace = T.SRGBColorSpace;
  v.stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#140c28');
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .45;
  scene.fog = new T.Fog('#1a1030', 70, 190);
  v.camera = new T.PerspectiveCamera(40, 1, .5, 500);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o };
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .8, ...o });
  let glow = v.glow = glowTex(T);

  // Luci: notte di temporale, ma tutto leggibile.
  scene.add(new T.HemisphereLight('#a89ae8', '#3a2a40', 1.6));
  scene.add(new T.AmbientLight('#4a3e6a', .8));
  let moon = new T.DirectionalLight('#b8c4ff', .9); moon.position.set(-25, 40, 40); scene.add(moon, moon.target);
  v.bolt = new T.DirectionalLight('#e8f0ff', 0); v.bolt.position.set(20, 50, 30); scene.add(v.bolt, v.bolt.target);
  v.lamps = [];
  // Telefono: solo 3 luci puntiformi che seguono i piani inquadrati (ogni luce in più pesa su tutta la scena).
  if (MOBILE) for (let i = 0; i < 3; i++) { let pl = new T.PointLight(THEMES[i].light, 48, 26, 1.4); pl.position.set(0, YL(i) + 3.6, 2.4); scene.add(pl); v.lamps.push({ pl, base: 48, ph: rndV() * 9, l: i }) }
  else for (let l = 0; l <= ATRIUM; l++) for (let x of [-8, 8]) { let pl = new T.PointLight(THEMES[l].light, 28, 24, 1.4); pl.position.set(x, YL(l) + 3.6, 2.4); scene.add(pl); v.lamps.push({ pl, base: pl.intensity, ph: rndV() * 9, l }) }

  // Cielo con la luna, nuvole e colline; alberi secchi e lapidi ai lati.
  let sky = canvasTex(T, 1024, 512, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a0618'); gr.addColorStop(.6, '#2a1a4a'); gr.addColorStop(1, '#4a2a5a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${.2 + rndV() * .6})`; g.fillRect(rndV() * w, rndV() * h * .6, 1.4, 1.4) }
    let mx = w * .78, my = h * .22, mg = g.createRadialGradient(mx, my, 10, mx, my, 110); mg.addColorStop(0, 'rgba(255,250,220,.55)'); mg.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = mg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(mx, my, 38, 0, 7); g.fill(); g.fillStyle = '#e8dcb8'; for (let [a, b, rr] of [[-10, -8, 7], [12, 6, 9], [-4, 16, 5]]) { g.beginPath(); g.arc(mx + a, my + b, rr, 0, 7); g.fill() }
    for (let i = 0; i < 26; i++) { let x = rndV() * w, y = h * (.1 + rndV() * .45), s = 40 + rndV() * 90; g.fillStyle = `rgba(40,26,70,${.35 + rndV() * .4})`; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + k * s * .3, y + Math.sin(k) * 8, s * .35, s * .16, 0, 0, 7); g.fill() } }
    g.fillStyle = '#1a1230'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * .8 - Math.sin(x * .008) * 30 - Math.sin(x * .021) * 12); g.lineTo(w, h); g.fill();
  });
  v.skyMat = new T.MeshBasicMaterial({ map: sky, fog: false, color: '#ffffff' });
  add(new T.PlaneGeometry(300, 150), v.skyMat, 0, 40, -80);
  let groundTex = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#20302c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = ['#283a34', '#1a2824', '#2e4038', '#22322c'][i % 4]; g.fillRect(rndV() * w, rndV() * h, 2, 3 + rndV() * 4) } }, [30, 18]);
  add(new T.PlaneGeometry(260, 160), std('#ffffff', { map: groundTex }), 0, -.62, -20).rotation.x = -Math.PI / 2;
  let treeTex = canvasTex(T, 256, 384, (g, w, h) => {
    g.strokeStyle = '#120a1c'; g.lineCap = 'round';
    const br = (x, y, a, len, wd, d) => { if (d > 7 || len < 4) return; let x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); br(x2, y2, a - .35 - rndV() * .3, len * .72, wd * .68, d + 1); br(x2, y2, a + .3 + rndV() * .35, len * .7, wd * .66, d + 1) };
    br(w / 2, h, -Math.PI / 2, 110, 22, 0);
  });
  for (let [x, z, s, f] of [[-27, -6, 1.3, 1], [-36, -14, 1.7, -1], [26, -5, 1.2, -1], [35, -16, 1.8, 1], [-22, 6, .9, -1], [23, 7, .95, 1]]) { let t = add(new T.PlaneGeometry(12 * s, 18 * s), new T.MeshBasicMaterial({ map: treeTex, transparent: true, alphaTest: .4, color: '#2a1e3a', side: T.DoubleSide }), x, -.6 + 9 * s, z); t.scale.x = f }
  let stoneM = std('#5a5868'), mossM = std('#4a5a48');
  for (let i = 0; i < 16; i++) { let sd = i % 2 ? 1 : -1, x = sd * (19 + rndV() * 12), z = -4 + rndV() * 14, g = new T.Group(); g.position.set(x, -.6, z); g.rotation.set((rndV() - .5) * .25, (rndV() - .5) * .6, (rndV() - .5) * .25); add(new T.BoxGeometry(.9, 1.2, .22), i % 3 ? stoneM : mossM, 0, .6, 0, g); add(new T.CylinderGeometry(.45, .45, .22, 14, 1, false, 0, Math.PI), i % 3 ? stoneM : mossM, 0, 1.2, 0, g).rotation.set(Math.PI / 2, 0, Math.PI / 2); scene.add(g) }

  // Texture comuni.
  let wood = canvasTex(T, 256, 128, (g, w, h) => { for (let y = 0; y < h; y += 16) { g.fillStyle = ['#5a3a24', '#4e3220', '#634028', '#553622'][(y / 16) % 4]; g.fillRect(0, y, w, 16); g.fillStyle = '#2a180c'; g.fillRect(0, y + 15, w, 1); let off = (y * 37) % 128; g.fillRect(off, y, 1, 16); g.fillRect((off + 128) % 256, y, 1, 16); g.strokeStyle = 'rgba(30,16,6,.25)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(0, y + 3 + k * 4); g.bezierCurveTo(w * .3, y + 2 + k * 4 + rndV() * 3, w * .7, y + 5 + k * 4, w, y + 3 + k * 4); g.stroke() } } }, [8, 1]);
  let carpet = canvasTex(T, 256, 64, (g, w, h) => { g.fillStyle = '#8a1424'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8a84a'; g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3); g.fillStyle = '#6a0c1a'; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x + 16, 16); g.lineTo(x + 28, 32); g.lineTo(x + 16, 48); g.lineTo(x + 4, 32); g.fill(); g.fillStyle = '#b8862e'; g.beginPath(); g.arc(x + 16, 32, 3, 0, 7); g.fill(); g.fillStyle = '#6a0c1a' } }, [8, 1]);
  let marble = canvasTex(T, 128, 128, (g, w, h) => { for (let y = 0; y < 2; y++)for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#d8d2e4' : '#2a2438'; g.fillRect(x * 64, y * 64, 64, 64) } g.strokeStyle = 'rgba(120,110,140,.35)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(rndV() * w, 0); g.bezierCurveTo(rndV() * w, h * .3, rndV() * w, h * .6, rndV() * w, h); g.stroke() } }, [16, 2]);
  let bricks = canvasTex(T, 256, 128, (g, w, h) => { g.fillStyle = '#2a2836'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = ((y / 16) % 2) * -16; x < w; x += 32) { let s = 58 + rndV() * 22; g.fillStyle = `rgb(${s},${s - 4},${s + 14})`; g.fillRect(x + 1, y + 1, 30, 14); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 1, y + 1, 30, 2) } }, [10, 2]);
  let stone = std('#6a6478', { map: bricks }), stoneDark = std('#4a4458'), gold = std('#e0b84a', { metalness: .6, roughness: .35, emissive: '#5a3a00', emissiveIntensity: .3 }), iron = std('#1a1424', { metalness: .5, roughness: .45 });

  // Struttura esterna: pilastri, cornicioni, tetto con torrette e rosone.
  for (let s of [-1, 1]) { add(new T.BoxGeometry(1.4, ROOF + 1.2, 4.2), stone, s * (HALF + .7), ROOF / 2 - .6, 1.5); add(new T.BoxGeometry(1.8, .5, 4.6), stoneDark, s * (HALF + .7), ROOF + .25, 1.5) }
  for (let l = 0; l <= ATRIUM; l++) { add(new T.BoxGeometry(2 * HALF + 2.8, .55, .5), stoneDark, 0, YL(l) - .28, DEPTH + .3); add(new T.BoxGeometry(2 * HALF, .5, DEPTH), stoneDark, 0, YL(l) - .25, DEPTH / 2) }
  add(new T.BoxGeometry(2 * HALF + 2.8, .7, DEPTH + .8), stoneDark, 0, ROOF + .2, DEPTH / 2);
  let roofTex = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#2a1e3e'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = ((y / 16) % 2) * 8; x < w; x += 16) { g.fillStyle = '#3a2c54'; g.beginPath(); g.arc(x + 8, y + 10, 8, 0, Math.PI); g.fill() } }, [12, 2]);
  let rs = new T.Shape(); rs.moveTo(-HALF - 1.6, 0); rs.lineTo(HALF + 1.6, 0); rs.lineTo(0, 4.2); rs.closePath();
  let roof = add(new T.ExtrudeGeometry(rs, { depth: DEPTH + .4, bevelEnabled: false }), std('#ffffff', { map: roofTex }), 0, ROOF + .55, -.2);
  let rose = add(new T.CircleGeometry(1.1, 28), new T.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb040', emissiveIntensity: 1.2 }), 0, ROOF + 2.1, DEPTH + .22); v.rose = rose;
  add(new T.TorusGeometry(1.15, .14, 8, 28), gold, 0, ROOF + 2.1, DEPTH + .24);
  for (let s of [-1, 1]) { add(new T.CylinderGeometry(1.1, 1.2, 4, 12), stone, s * 13, ROOF + 2.5, 1.4); add(new T.ConeGeometry(1.5, 3.4, 12), std('#3a2c54'), s * 13, ROOF + 6.2, 1.4); let w = add(new T.PlaneGeometry(.6, 1.1), new T.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ff9a3a', emissiveIntensity: 1 }), s * 13, ROOF + 2.8, 2.52) }
  // Pipistrelli e fantasmini (dettagli ambientali).
  let batTex = canvasTex(T, 64, 32, g => { g.fillStyle = '#0a0612'; g.beginPath(); g.moveTo(32, 12); g.quadraticCurveTo(18, 0, 2, 8); g.quadraticCurveTo(10, 12, 8, 20); g.quadraticCurveTo(16, 14, 22, 22); g.quadraticCurveTo(26, 16, 32, 22); g.quadraticCurveTo(38, 16, 42, 22); g.quadraticCurveTo(48, 14, 56, 20); g.quadraticCurveTo(54, 12, 62, 8); g.quadraticCurveTo(46, 0, 32, 12); g.fill(); g.fillStyle = '#ff4a6a'; g.fillRect(29, 12, 2, 2); g.fillRect(33, 12, 2, 2) });
  v.bats = []; for (let i = 0; i < 6; i++) { let b = add(new T.PlaneGeometry(1.4, .7), new T.MeshBasicMaterial({ map: batTex, transparent: true, depthWrite: false, fog: false }), 0, 0, 0); b.userData.spFxSkip = true; v.bats.push({ m: b, ph: rndV() * 20, sp: .08 + rndV() * .08, r: 18 + rndV() * 14, y: ROOF + 2 + rndV() * 8 }) }
  let ghostTex = canvasTex(T, 128, 128, g => { let gr = g.createRadialGradient(64, 50, 6, 64, 60, 60); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(200,190,255,.0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(30, 64); g.bezierCurveTo(28, 14, 100, 14, 98, 64); g.lineTo(98, 108); for (let i = 0; i < 4; i++) { let x = 98 - i * 17; g.quadraticCurveTo(x - 4, 120, x - 8.5, 108); g.quadraticCurveTo(x - 13, 96, x - 17, 108) } g.closePath(); g.fill(); g.fillStyle = '#22104a'; g.beginPath(); g.ellipse(52, 52, 5, 8, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(76, 52, 5, 8, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(64, 74, 6, 8, 0, 0, 7); g.fill() });
  v.ghosts = []; for (let i = 0; i < 4; i++) { let gm = add(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: ghostTex, transparent: true, opacity: 0, depthWrite: false }), 0, 0, 2.9); gm.userData.spFxSkip = true; v.ghosts.push({ m: gm, l: i % ATRIUM, ph: rndV() * 30, sp: .6 + rndV() * .6, dir: i % 2 ? 1 : -1 }) }

  // Piani con le porte.
  v.doors = []; v.eyes = []; v.windows = []; v.flames = [];
  let winTex = canvasTex(T, 128, 192, (g, w, h) => { let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a3a7a'); gr.addColorStop(1, '#4a3a8a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(20,16,50,${.4 + rndV() * .4})`; g.beginPath(); g.ellipse(rndV() * w, rndV() * h * .5, 30 + rndV() * 30, 12, 0, 0, 7); g.fill() } g.strokeStyle = 'rgba(190,210,255,.35)'; g.lineWidth = 1; for (let i = 0; i < 40; i++) { let x = rndV() * w, y = rndV() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y + 14); g.stroke() } g.fillStyle = '#1a1230'; g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h * .55, w, 6) });
  let webTex = canvasTex(T, 128, 128, g => { g.strokeStyle = 'rgba(230,230,255,.75)'; g.lineWidth = 1.4; for (let i = 0; i <= 6; i++) { let a = i / 6 * Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 128, Math.sin(a) * 128); g.stroke() } for (let r = 18; r < 128; r += 18) { g.beginPath(); for (let i = 0; i <= 6; i++) { let a = i / 6 * Math.PI / 2, rr = r + (i % 2 ? -4 : 0); i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) } g.stroke() } });
  let paintTex = [0, 1, 2, 3].map(q => canvasTex(T, 128, 160, (g, w, h) => {
    let bg = ['#3a2a1a', '#1a2a2a', '#2a1a2a', '#22202e'][q]; g.fillStyle = bg; g.fillRect(0, 0, w, h);
    let sk = ['#d8c0a0', '#a8c8a8', '#c8b0d8', '#d0d0e0'][q], cl = ['#6a1a2a', '#1a3a5a', '#3a5a1a', '#4a2a6a'][q];
    g.fillStyle = cl; g.beginPath(); g.ellipse(64, 150, 50, 40, 0, Math.PI, 0); g.fill();
    g.fillStyle = sk; g.beginPath(); g.ellipse(64, 74, 30, 38, 0, 0, 7); g.fill();
    if (q === 0) { g.fillStyle = '#e8e8f0'; g.beginPath(); g.ellipse(64, 40, 34, 18, 0, Math.PI, 0); g.fill() }
    if (q === 1) { g.fillStyle = '#2a1a10'; g.fillRect(34, 26, 60, 14); g.fillRect(44, 4, 40, 26) }
    if (q === 2) { g.fillStyle = '#5a1a3a'; g.beginPath(); g.ellipse(64, 46, 36, 24, 0, Math.PI, 0); g.fill(); g.fillStyle = '#ffd27a'; g.fillRect(56, 18, 16, 8) }
    if (q === 3) { g.fillStyle = '#8a8a9a'; g.fillRect(40, 92, 48, 6) }
    g.fillStyle = '#f4f0ea'; g.beginPath(); g.ellipse(52, 70, 8, 6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(76, 70, 8, 6, 0, 0, 7); g.fill();
    g.strokeStyle = '#3a1a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(54, 96); g.quadraticCurveTo(64, 92, 74, 96); g.stroke();
    let vg = g.createRadialGradient(64, 80, 30, 64, 80, 100); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
  }));
  let flameMat = new T.SpriteMaterial({ map: glow, color: '#9fe8ff', transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  let candleMat = std('#f4ecd8', { emissive: '#3a3020', emissiveIntensity: .3 }), voidMat = new T.MeshBasicMaterial({ color: '#0a0414' });
  let swirlTex = canvasTex(T, 128, 128, g => { g.translate(64, 64); for (let i = 0; i < 160; i++) { let a = i * .25, r = i * .4; g.fillStyle = `hsla(${270 + i * .5},90%,${55 + (i % 3) * 10}%,${.9 - i / 200})`; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 3 + i * .04, 0, 7); g.fill() } });
  const sconce = (x, y, z, flameColor) => { add(new T.BoxGeometry(.12, .5, .12), gold, x, y - .1, z + .1); add(new T.CylinderGeometry(.16, .08, .12, 10), gold, x, y + .12, z + .18); add(new T.CylinderGeometry(.06, .06, .3, 8), candleMat, x, y + .32, z + .18); let f = new T.Sprite(flameMat.clone()); f.material.color.set(flameColor); f.position.set(x, y + .58, z + .2); f.scale.setScalar(.5); f.userData.spFxSkip = true; scene.add(f); v.flames.push({ s: f, ph: rndV() * 9 }) };
  const DW = 1.7, DH = 2.9;
  for (let l = 0; l < FLOORS; l++) {
    let th = THEMES[l], y = YL(l);
    let paper = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = th.wall; g.fillRect(0, 0, w, h); g.fillStyle = th.pat; for (let yy = 0; yy < 2; yy++)for (let xx = 0; xx < 2; xx++) { let cx = 32 + xx * 64 + (yy ? 32 : 0), cy = 32 + yy * 64; g.beginPath(); g.moveTo(cx, cy - 22); g.bezierCurveTo(cx + 16, cy - 10, cx + 16, cy + 10, cx, cy + 22); g.bezierCurveTo(cx - 16, cy + 10, cx - 16, cy - 10, cx, cy - 22); g.fill(); g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fillStyle = th.wall; g.fill(); g.fillStyle = th.pat } g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, 3, h) }, [16, 2.5]);
    let wallMat = std('#ffffff', { map: paper, roughness: .9 });
    add(new T.PlaneGeometry(2 * HALF, FH), wallMat, 0, y + FH / 2, 0);
    for (let s of [-1, 1]) { let sw = add(new T.PlaneGeometry(DEPTH, FH), wallMat, s * HALF, y + FH / 2, DEPTH / 2); sw.rotation.y = -s * Math.PI / 2 }
    add(new T.BoxGeometry(2 * HALF, .35, .12), std(th.band), 0, y + .17, .06);
    add(new T.BoxGeometry(2 * HALF, .14, .16), gold, 0, y + FH - .62, .08);
    add(new T.PlaneGeometry(2 * HALF, DEPTH), std('#ffffff', { map: wood, roughness: .7 }), 0, y + .005, DEPTH / 2).rotation.x = -Math.PI / 2;
    add(new T.PlaneGeometry(2 * HALF - 1.4, 1.35), std('#ffffff', { map: carpet, roughness: 1 }), 0, y + .015, 1.75).rotation.x = -Math.PI / 2;
    // ringhiera in ferro battuto
    add(new T.BoxGeometry(2 * HALF, .08, .1), iron, 0, y + 1.05, DEPTH - .1); add(new T.BoxGeometry(2 * HALF, .05, .06), iron, 0, y + .2, DEPTH - .1);
    let bal = new T.InstancedMesh(new T.CylinderGeometry(.025, .025, .9, 5), iron, 60), dm = new T.Object3D();
    for (let i = 0; i < 60; i++) { dm.position.set(-HALF + .26 + i * (2 * HALF - .52) / 59, y + .6, DEPTH - .1); dm.updateMatrix(); bal.setMatrixAt(i, dm.matrix) } scene.add(bal);
    let rings = new T.InstancedMesh(new T.TorusGeometry(.18, .022, 5, 14), iron, 30);
    for (let i = 0; i < 30; i++) { dm.position.set(-HALF + .52 + i * (2 * HALF - 1.04) / 29, y + .62, DEPTH - .1); dm.updateMatrix(); rings.setMatrixAt(i, dm.matrix) } scene.add(rings);
    // ragnatele negli angoli
    for (let s of [-1, 1]) { let wb = add(new T.PlaneGeometry(1.8, 1.8), new T.MeshBasicMaterial({ map: webTex, transparent: true, depthWrite: false, opacity: .75 }), s * (HALF - .9), y + FH - 1.4, .04); wb.scale.x = -s; wb.rotation.z = Math.PI }
    // statue ai lati del corridoio
    for (let s of [-1, 1]) { let sx = s * (HALF - .55), sm = std('#9a96a8', { roughness: .6 }); add(new T.BoxGeometry(.7, 1.1, .7), stoneDark, sx, y + .55, .7); add(new T.ConeGeometry(.4, .55, 12), sm, sx, y + 1.38, .7); add(new T.SphereGeometry(.24, 14, 10), sm, sx, y + 1.8, .7) }
    // finestre col temporale e quadri inquietanti tra le porte; applique con la candela
    [-10, -5, 0, 5, 10].forEach((gx, gi) => {
      if ((l + gi) % 2 === 0) {
        let wm = new T.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: '#ffffff', emissiveIntensity: .55, roughness: .3 });
        add(uvRemap(new T.ShapeGeometry(archShape(T, 1.3, 2.3), 10), -.65, 1.3, 2.3), wm, gx, y + .8, .03); v.windows.push(wm);
        let fr = new T.ExtrudeGeometry((() => { let s = archShape(T, 1.6, 2.5); s.holes.push(archShape(T, 1.3, 2.3)); return s })(), { depth: .12, bevelEnabled: false }); add(fr, stoneDark, gx, y + .7, 0);
      } else {
        let q = (l * 2 + gi) % 4;
        add(new T.BoxGeometry(1.5, 1.85, .08), gold, gx, y + 2.05, .04); add(new T.PlaneGeometry(1.25, 1.6), std('#ffffff', { map: paintTex[q], roughness: .9 }), gx, y + 2.05, .09);
        for (let s of [-1, 1]) { let e = add(new T.SphereGeometry(.045, 8, 6), new T.MeshBasicMaterial({ color: '#1a0a0a' }), gx + s * .14, y + 2.05 + .23 * .78, .1); v.eyes.push({ m: e, bx: gx + s * .14, by: e.position.y, l }) }
      }
      sconce(gx, y + 3.35, .02, l % 2 ? '#9fe8ff' : '#c8a2ff');
    });
    // lampadario centrale
    let ch = new T.Group(); ch.position.set(0, y + FH - .55, 2); scene.add(ch);
    add(new T.CylinderGeometry(.02, .02, .4, 4), iron, 0, -.2, 0, ch); add(new T.TorusGeometry(.6, .05, 6, 20), gold, 0, -.45, 0, ch).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) { let a = i / 6 * Math.PI * 2, cx = Math.cos(a) * .6, cz = Math.sin(a) * .6; add(new T.CylinderGeometry(.04, .04, .16, 6), candleMat, cx, -.36, cz, ch); let f = new T.Sprite(flameMat.clone()); f.material.color.set('#ffcc70'); f.position.set(cx, -.18, cz); f.scale.setScalar(.32); f.userData.spFxSkip = true; ch.add(f); v.flames.push({ s: f, ph: rndV() * 9 }) }
    v.chand = v.chand || []; v.chand.push(ch);
    // porte
    let row = [];
    for (let k = 0; k < NDOORS; k++) row.push(makeDoor(v, T, l, k, DOOR_X[k], y, DW, DH, th, { gold, stoneDark, voidMat, swirlTex }));
    v.doors.push(row);
  }
  // Atrio: pavimento a scacchi, portone, finestre alte, porte delle scale ai lati, candelabri e statue.
  {
    let th = THEMES[ATRIUM], y = 0;
    add(new T.PlaneGeometry(2 * HALF, FH), stone, 0, FH / 2, 0);
    for (let s of [-1, 1]) { let sw = add(new T.PlaneGeometry(DEPTH, FH), stone, s * HALF, FH / 2, DEPTH / 2); sw.rotation.y = -s * Math.PI / 2 }
    add(new T.PlaneGeometry(2 * HALF, DEPTH), std('#ffffff', { map: marble, roughness: .35 }), 0, .005, DEPTH / 2).rotation.x = -Math.PI / 2;
    add(new T.PlaneGeometry(1.8, DEPTH + 1.6), std('#ffffff', { map: carpet, roughness: 1 }), 0, .02, DEPTH / 2 + .6).rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    for (let gx of [-9.5, -5, 5, 9.5]) { let wm = new T.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: '#ffffff', emissiveIntensity: .55, roughness: .3 }); add(uvRemap(new T.ShapeGeometry(archShape(T, 1.5, 3.3), 10), -.75, 1.5, 3.3), wm, gx, .5, .03); v.windows.push(wm); let fr = new T.ExtrudeGeometry((() => { let s = archShape(T, 1.9, 3.55); s.holes.push(archShape(T, 1.5, 3.3)); return s })(), { depth: .14, bevelEnabled: false }); add(fr, stoneDark, gx, .4, 0); sconce(gx + (gx < 0 ? 2.25 : -2.25), 3.1, .02, '#9fe8ff') }
    // portone
    let gw = 3.4, gh = 4.1, frame = new T.ExtrudeGeometry((() => { let s = archShape(T, gw + .9, gh + .45); s.holes.push(archShape(T, gw, gh)); return s })(), { depth: .35, bevelEnabled: false });
    let gateFrame = std('#8a8498'); add(frame, gateFrame, 0, 0, 0);
    add(new T.ShapeGeometry(archShape(T, gw, gh), 12), voidMat, 0, 0, .02);
    let light = add(new T.ShapeGeometry(archShape(T, gw, gh), 12), new T.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0, toneMapped: false }), 0, 0, .03);
    let gtex = canvasTex(T, 128, 256, (g, w, h) => { g.fillStyle = th.door; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 21) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 2, h) } g.fillStyle = '#c9a24a'; for (let yy of [.22, .55, .85]) g.fillRect(0, h * yy, w, 7); g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(w * .82, h * .5, 9, 0, 7); g.lineWidth = 4; g.strokeStyle = '#ffd27a'; g.stroke() });
    let leaves = [-1, 1].map(s => { let piv = new T.Group(); piv.position.set(s * gw / 2, 0, .06); scene.add(piv); let sh = new T.Shape(), r = gw / 2; if (s < 0) { sh.moveTo(0, 0); sh.lineTo(gw / 2, 0); sh.lineTo(gw / 2, gh); sh.absarc(gw / 2, gh - r, r, Math.PI / 2, Math.PI, false); sh.lineTo(0, 0) } else { sh.moveTo(0, 0); sh.lineTo(-gw / 2, 0); sh.lineTo(-gw / 2, gh); sh.absarc(-gw / 2, gh - r, r, Math.PI / 2, 0, true); sh.lineTo(0, 0) } let geo = uvRemap(new T.ShapeGeometry(sh, 10), s < 0 ? 0 : -gw / 2, gw / 2, gh); add(geo, std('#ffffff', { map: gtex, roughness: .6, side: T.DoubleSide }), 0, 0, 0, piv); return piv });
    let sign = canvasTex(T, 256, 64, (g, w, h) => { g.fillStyle = '#2a1430'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd27a'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = '#ffd27a'; g.font = '900 34px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★ USCITA ★', w / 2, h / 2 + 2) });
    add(new T.PlaneGeometry(2.4, .6), new T.MeshStandardMaterial({ map: sign, emissive: '#ffd27a', emissiveMap: sign, emissiveIntensity: .7 }), 0, gh + .8, .4);
    v.gate = { leaves, light, open: 0 };
    for (let s of [-1, 1]) { add(new T.CylinderGeometry(.08, .12, 2.4, 8), gold, s * 2.6, 1.2, .5); for (let i = -1; i <= 1; i++) { add(new T.CylinderGeometry(.06, .06, .3, 8), candleMat, s * 2.6 + i * .3, 2.55 - absN(i) * .12, .5); let f = new T.Sprite(flameMat.clone()); f.material.color.set('#9fe8ff'); f.position.set(s * 2.6 + i * .3, 2.82 - absN(i) * .12, .5); f.scale.setScalar(.45); f.userData.spFxSkip = true; scene.add(f); v.flames.push({ s: f, ph: rndV() * 9 }) } add(new T.BoxGeometry(.9, .1, .1), gold, s * 2.6, 2.4, .5) }
    // porte delle scale (da qui si arriva dal Piano 1)
    let row = [];
    for (let s of [-1, 1]) row.push(makeDoor(v, T, ATRIUM, s < 0 ? 6 : 7, s * STAIR_X, 0, 1.4, 2.6, th, { gold, stoneDark, voidMat, swirlTex, stairs: true }));
    v.doors.push(row);
    for (let s of [-1, 1]) { let sx = s * (HALF - .55), sm = std('#b0a8c0', { roughness: .5 }); add(new T.BoxGeometry(.8, 1.2, .8), stoneDark, sx, .6, 2.6); add(new T.CylinderGeometry(.28, .36, 1.2, 10), sm, sx, 1.8, 2.6); add(new T.SphereGeometry(.32, 14, 10), sm, sx, 2.65, 2.6); for (let w of [-1, 1]) add(new T.BoxGeometry(.6, .9, .08), sm, sx + w * .32, 2.1, 2.45).rotation.z = w * .6 }
    // ringhiera con l'apertura per i gradini e scalinata verso il giardino
    for (let s of [-1, 1]) { add(new T.BoxGeometry(HALF - 2.2, .08, .1), iron, s * (HALF / 2 + 1.1), 1.05, DEPTH - .1); let bal = new T.InstancedMesh(new T.CylinderGeometry(.025, .025, .9, 5), iron, 26), dm = new T.Object3D(); for (let i = 0; i < 26; i++) { dm.position.set(s * (2.3 + i * (HALF - 2.5) / 25), .6, DEPTH - .1); dm.updateMatrix(); bal.setMatrixAt(i, dm.matrix) } scene.add(bal) }
    for (let i = 0; i < 3; i++) add(new T.BoxGeometry(5 + i * 1.4, .2, .6), stoneDark, 0, -.1 - i * .17, DEPTH + .3 + i * .6);
    // giardino davanti: lampioni e statue d'angelo
    for (let s of [-1, 1]) { add(new T.CylinderGeometry(.08, .1, 3, 8), iron, s * 4.5, .9, 6.2); let lp = add(new T.SphereGeometry(.28, 12, 10), new T.MeshStandardMaterial({ color: '#d8f0ff', emissive: '#9fe8ff', emissiveIntensity: 1.4 }), s * 4.5, 2.5, 6.2); }
  }

  // Concorrenti: pedina del colore del giocatore + ritratto sopra.
  mergeStatic(v, T);
  for (let id of ids(v.r)) makePawn(v, T, id);
  // Particelle.
  v.pfx = { mesh: new T.InstancedMesh(new T.OctahedronGeometry(.12, 0), new T.MeshBasicMaterial({ toneMapped: false }), 260), list: [] };
  v.pfx.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); v.pfx.mesh.count = 0; v.pfx.mesh.frustumCulled = false; v.pfx.mesh.userData.spFxSkip = true; scene.add(v.pfx.mesh);
  v.dm = new T.Object3D(); v.col = new T.Color(); v.tmp = new T.Vector3(); v.camPos = null; v.look = new T.Vector3(); v.size = { w: 0, h: 0 };
  v.ready = true;
  import('./three-assets.js?v=3').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, 'night', 0.25) } }).catch(e => console.warn('Magione: rilievo non caricato', e));
}

// Unisce le parti ferme della villa (muri, cornici, statue, applique...) in una mesh per materiale:
// da ~500 disegni per fotogramma a qualche decina. È la causa principale del lag da telefono.
function mergeStatic(v, T) {
  let scene = v.scene, keep = new Set([v.rose, v.gate.light, ...v.eyes.map(e => e.m), ...v.ghosts.map(g => g.m), ...v.bats.map(b => b.m)]), groups = new Map();
  scene.updateMatrixWorld(true);
  let dyn = new Set([...v.doors.flat().map(d => d.piv), ...(v.chand || []), ...v.gate.leaves]), cand = [];
  const walkTree = o => { if (dyn.has(o)) return; if (o.isMesh) cand.push(o); for (let c of o.children) walkTree(c) };
  for (let c of scene.children) walkTree(c);
  for (let o of cand) {
    if (!o.isMesh || o.isInstancedMesh || keep.has(o) || o.userData.spFxSkip || Array.isArray(o.material) || o.material.transparent || o.matrixWorld.determinant() <= 0) continue;
    let g = o.geometry, a = g.attributes; if (!a.position || !a.normal || !a.uv || Object.keys(a).length !== 3 || g.morphAttributes?.position) continue;
    let key = o.material.uuid; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o);
  }
  for (let list of groups.values()) {
    if (list.length < 2) continue;
    let parts = list.map(o => { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); return g }), n = parts.reduce((t, g) => t + g.attributes.position.count, 0);
    let pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), off = 0;
    for (let g of parts) { let c = g.attributes.position.count; pos.set(g.attributes.position.array, off * 3); nor.set(g.attributes.normal.array, off * 3); uv.set(g.attributes.uv.array, off * 2); off += c; g.dispose() }
    let geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.computeBoundingSphere();
    let mesh = new T.Mesh(geo, list[0].material); mesh.matrixAutoUpdate = false;
    if (MOBILE) mesh.userData.spFxShadow = true; else mesh.castShadow = mesh.receiveShadow = true;
    for (let o of list) { o.parent.remove(o); o.geometry.dispose() }
    scene.add(mesh);
  }
  if (MOBILE) scene.traverse(o => { if (o.isMesh) o.userData.spFxShadow = true });   // niente ombre su telefono
}

function makeDoor(v, T, l, k, x, y, w, h, th, M) {
  let g = new T.Group(); g.position.set(x, y, 0); v.scene.add(g);
  const add = (geo, mat, px = 0, py = 0, pz = 0, parent = g) => { let o = new T.Mesh(geo, mat); o.position.set(px, py, pz); parent.add(o); return o };
  let frameMat = new T.MeshStandardMaterial({ color: '#7a7488', roughness: .7, emissive: '#ffd27a', emissiveIntensity: 0 });
  add(new T.ExtrudeGeometry((() => { let s = archShape(T, w + .5, h + .25); s.holes.push(archShape(T, w, h)); return s })(), { depth: .22, bevelEnabled: false }), frameMat);
  add(new T.ShapeGeometry(archShape(T, w, h), 10), M.voidMat, 0, 0, .02);
  let swirl = add(new T.CircleGeometry(w * .42, 24), new T.MeshBasicMaterial({ map: M.swirlTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, h * .45, .04); swirl.userData.spFxSkip = true;
  let tex = canvasTex(T, 128, 224, (g2, W, H) => {
    g2.fillStyle = th.door; g2.fillRect(0, 0, W, H);
    for (let xx = 0; xx < W; xx += 25) { g2.fillStyle = 'rgba(0,0,0,.28)'; g2.fillRect(xx, 0, 2, H); g2.fillStyle = 'rgba(255,255,255,.06)'; g2.fillRect(xx + 2, 0, 2, H) }
    g2.fillStyle = th.band; for (let yy of [.3, .78]) g2.fillRect(0, H * yy, W, 10);
    g2.fillStyle = '#c9a24a'; for (let yy of [.3, .78]) for (let xx of [10, W - 14]) { g2.beginPath(); g2.arc(xx, H * yy + 5, 3, 0, 7); g2.fill() }
    g2.strokeStyle = '#ffd27a'; g2.lineWidth = 4; g2.beginPath(); g2.arc(W * .78, H * .55, 8, 0, 7); g2.stroke();
    if (!M.stairs) { g2.font = '42px system-ui'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(DOOR_SIGNS[k], W / 2, H * .55) }
    else { g2.fillStyle = '#ffd27a'; g2.font = '900 26px system-ui'; g2.textAlign = 'center'; g2.fillText('SCALE', W / 2, H * .55) }
  });
  let piv = new T.Group(); piv.position.set(-w / 2, 0, .06); g.add(piv);
  add(uvRemap(new T.ShapeGeometry(archShape(T, w, h, 0), 10), 0, w, h), new T.MeshStandardMaterial({ map: tex, roughness: .65, side: T.DoubleSide }), 0, 0, 0, piv);
  // segno di gesso: le porte che hai già provato (lo vedi solo tu)
  let xm = null;
  if (!M.stairs) {
    let xt = canvasTex(T, 64, 64, g2 => { g2.strokeStyle = 'rgba(255,255,255,.85)'; g2.lineWidth = 9; g2.lineCap = 'round'; g2.beginPath(); g2.moveTo(12, 12); g2.lineTo(52, 52); g2.moveTo(52, 12); g2.lineTo(12, 52); g2.stroke() });
    xm = add(new T.PlaneGeometry(.7, .7), new T.MeshBasicMaterial({ map: xt, transparent: true, depthWrite: false }), w / 2, h * .82, .02, piv); xm.visible = false;
    // targa con numero e simbolo sopra la porta
    let plate = canvasTex(T, 128, 48, (g2, W, H) => { g2.fillStyle = '#1a0c24'; g2.beginPath(); g2.roundRect(2, 2, W - 4, H - 4, 10); g2.fill(); g2.strokeStyle = '#ffd27a'; g2.lineWidth = 3; g2.stroke(); g2.fillStyle = '#ffd27a'; g2.font = '900 30px system-ui'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(String(k + 1) + ' ' + DOOR_SIGNS[k], W / 2, H / 2 + 1) });
    add(new T.PlaneGeometry(1, .38), new T.MeshStandardMaterial({ map: plate, emissive: '#ffffff', emissiveMap: plate, emissiveIntensity: .45 }), 0, h + .5, .2);
  }
  return { g, piv, frameMat, swirl, xm, open: 0, l, k, x, y };
}

function makePawn(v, T, id) {
  let color = new T.Color(inkOf(v, id)), g = new T.Group(), rig = new T.Group(); g.add(rig); rig.scale.setScalar(1.55);
  let cloak = new T.MeshStandardMaterial({ color, roughness: .5, transparent: true }), skin = new T.MeshStandardMaterial({ color: '#ffe0c4', roughness: .6, transparent: true });
  let body = new T.Mesh(new T.ConeGeometry(.42, .95, 18), cloak); body.position.y = .5; rig.add(body);
  let head = new T.Mesh(new T.SphereGeometry(.27, 16, 12), skin); head.position.y = 1.08; rig.add(head);
  let hat = new T.Mesh(new T.ConeGeometry(.26, .4, 14), cloak); hat.position.y = 1.38; hat.rotation.z = .25; rig.add(hat);
  let ring = new T.Mesh(new T.RingGeometry(.42, .56, 28), new T.MeshBasicMaterial({ color, transparent: true, opacity: .85, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
  v.scene.add(g);
  let mine = id === v.ctx.uid;
  let tag = document.createElement('div'); tag.className = 'mn-tag' + (mine ? ' me' : ''); tag.style.setProperty('--ink', inkOf(v, id));
  // Il personaggio è il PNG del roster, disegnato sopra la scena e ancorato ai piedi; la pedina 3D resta solo se l'immagine non c'è.
  let el = document.createElement('div'); el.className = 'mn-body'; el.textContent = v.imgs[id]?.icon || '★';
  let lab = document.createElement('div'); lab.className = 'mn-lab'; lab.innerHTML = '<i></i>';
  let badge = document.createElement('b'); lab.append(badge); tag.append(el, lab); v.stage.querySelector('#mn-layer').append(tag);
  let pv = { g, rig, ring, tag, body: el, lab, badge, mats: [cloak, skin], x: 0, y: 0, z: 0, init: false, walk: 0, yaw: 0, flip: false, css: '', zi: -1, op: '' };
  let a = v.imgs[id];
  if (a?.src) {
    rig.visible = false;
    let im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.draggable = false;
    im.onload = () => el.classList.add('ok');
    im.onerror = () => { if (a.alt && im.src !== a.alt) im.src = a.alt; else { im.remove(); el.style.display = 'none'; rig.visible = true } };
    im.src = a.src; el.append(im); pv.img = im;
  } else el.style.display = 'none';
  v.pawns.set(id, pv);
}

// Posizione da disegnare per un concorrente (con l'ingresso in scena durante l'intro e il giardino a fine corsa).
function pawnTarget(v, s, p, now, alpha) {
  let m = v.r.mini, n = s.players.length;
  if (now < m.startsAt) { let k = clamp((now - (m.startsAt - 4300)) / 3200, 0, 1), sx = startX(p.i, n); return { x: lerp(-HALF - 1.5 - p.i * .9, sx, k), y: YL(0), z: 1.9, vis: k > 0 || true, walking: k > 0 && k < 1 } }
  if (p.fin) { let pl = p.place - 1, gx = [0, -1.3, 1.3, -2.6, 2.6, -3.9, 3.9, 0][pl] ?? 0; let gz = pl === 7 ? 5.9 : 5.0; return { x: gx, y: -.6, z: gz, vis: s.tick - p.fin > 4, walking: false, garden: true } }
  let x = p.x + p.vx * alpha * H, z = p.z + p.vz * alpha * H;
  return { x, y: YL(p.f), z, vis: p.st !== 2, walking: Math.abs(p.vx) + Math.abs(p.vz) > .3 };
}

function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  v.time += dt;
  let s = v.sim = mySim(v), me = s.players.find(p => p.id === ctx.uid);
  events(v, s, me, now);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, w = v.stage.clientWidth, h = v.stage.clientHeight;
  if (w !== v.size.w || h !== v.size.h) { v.size = { w, h }; v.renderer.setSize(w, h, false); v.camera.aspect = w / Math.max(1, h); v.camera.updateProjectionMatrix() }
  let alpha = now >= m.startsAt && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  // Porte: si aprono quando qualcuno ci entra o ne esce.
  let want = new Map();
  for (let p of s.players) {
    if (p.fin) continue;
    if (p.st === 1) want.set(p.f + ':' + p.door, Math.min(1, (s.tick - p.t + alpha) / 4));
    if (p.st === 2 && s.tick - p.t < 4) want.set(p.f + ':' + p.door, 1);
    if (p.st === 4) want.set(p.f + ':' + p.od, 1);
    if (p.st === 2 && (p.nf !== p.f ? DOWN_T : WARP_T) - (s.tick - p.t) < 3) want.set(p.nf + ':' + p.od, 1);
  }
  let near = me && !me.fin && me.st === 0 && now >= m.startsAt && !s.end ? nearDoor(me) : -1;
  v.doors.forEach((row, l) => row.forEach(d => {
    let key = l + ':' + d.k, tgt = want.get(key) || 0;
    d.open += (tgt - d.open) * (1 - Math.exp(-dt / (tgt > d.open ? .07 : .2)));
    d.piv.rotation.y = -d.open * 1.75;
    d.swirl.material.opacity = d.open * .95; d.swirl.rotation.z -= dt * 6;
    let hi = me && l === me.f && d.k === near;
    d.frameMat.emissiveIntensity += ((hi ? .7 + .3 * Math.sin(v.time * 8) : 0) - d.frameMat.emissiveIntensity) * .3;
    if (d.xm) d.xm.visible = !!me && !!(me.tried[l] >> d.k & 1) && d.k !== s.ok[l] && playing(v);
  }));
  let gateOpen = s.players.some(p => p.st === 3 && (!p.fin || s.tick - p.fin < 6)) ? 1 : 0;
  v.gate.open += (gateOpen - v.gate.open) * (1 - Math.exp(-dt / .15));
  v.gate.leaves[0].rotation.y = -v.gate.open * 1.5; v.gate.leaves[1].rotation.y = v.gate.open * 1.5; v.gate.light.material.opacity = v.gate.open * .95;
  // Concorrenti
  for (let p of s.players) {
    let pv = v.pawns.get(p.id); if (!pv) continue;
    let t = pawnTarget(v, s, p, now, alpha);
    pv.g.visible = t.vis;
    if (!pv.init || Math.abs(t.x - pv.x) + Math.abs(t.z - pv.z) + Math.abs(t.y - pv.y) > 2.5) { pv.x = t.x; pv.z = t.z; pv.y = t.y; pv.init = true }
    let kk = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .07)); pv.x += (t.x - pv.x) * kk; pv.z += (t.z - pv.z) * kk; pv.y = t.y;
    pv.walk = t.walking ? pv.walk + dt * 14 : pv.walk * .9;
    let fx = now < m.startsAt ? 1 : p.fx, fz = now < m.startsAt ? .2 : p.fz;
    if (p.st === 1 || p.st === 3) { fx = 0; fz = -1 } else if (p.st === 4) { fx = 0; fz = 1 } else if (t.garden) { fx = 0; fz = 1 }
    if (t.walking || p.st || t.garden) { let yaw = Math.atan2(fx, fz), d = ((yaw - pv.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; pv.yaw += d * Math.min(1, dt * 12) }
    let bob = t.garden ? Math.abs(Math.sin(v.time * 5 + p.i)) * .5 : Math.abs(Math.sin(pv.walk)) * .1;
    pv.g.position.set(pv.x, pv.y, pv.z); pv.rig.rotation.y = pv.yaw; pv.rig.position.y = bob; pv.rig.rotation.z = Math.sin(pv.walk) * .08;
    // dissolvenza dentro la porta
    let fade = 1; if (p.st === 1) fade = clamp(1 - (s.tick - p.t + alpha - IN_T * .45) / (IN_T * .55), 0, 1); else if (p.st === 4) fade = clamp((s.tick - p.t + alpha) / (OUT_T * .6), 0, 1); else if (p.st === 3 && !p.fin) fade = clamp(1 - (s.tick - p.t + alpha - EXIT_T * .5) / (EXIT_T * .5), 0, 1);
    pv.mats.forEach(x => { x.opacity = fade; x.depthWrite = fade > .98 }); pv.ring.material.opacity = .85 * fade; pv.g.scale.setScalar(.85 + .15 * fade);
    pv.fade = t.vis ? fade : 0; pv.fx = fx; pv.st = p.st;
  }
  // Ambiente: candele, lampadari, luci, quadri che ti seguono con lo sguardo, fantasmi, pipistrelli, lampi.
  for (let f of v.flames) { let k = .85 + .15 * Math.sin(v.time * 13 + f.ph) * Math.sin(v.time * 7.3 + f.ph * 2); f.s.scale.setScalar((f.s.userData.base ||= f.s.scale.x) * k) }
  v.chand?.forEach((c, i) => c.rotation.z = Math.sin(v.time * .9 + i) * .03);
  if (MOBILE && v.look) {
    let a = clamp(Math.round(FLOORS - (v.look.y - 1) / FH), 1, ATRIUM - 1);
    [a - 1, a, a + 1].forEach((l, i) => { let L = v.lamps[i]; if (L && L.l !== l) { L.l = l; L.pl.position.y = YL(l) + 3.6; L.pl.color.set(THEMES[l].light) } });
  }
  for (let L of v.lamps) L.pl.intensity = L.base * (.9 + .1 * Math.sin(v.time * 9 + L.ph) * Math.sin(v.time * 5.1 + L.ph));
  let focus = me && !me.fin ? me : null;
  for (let e of v.eyes) { let tx = focus && focus.f === e.l ? clamp((focus.x - e.bx) * .02, -.035, .035) : Math.sin(v.time * .7 + e.bx) * .025; e.m.position.x += (e.bx + tx - e.m.position.x) * .1 }
  for (let gq of v.ghosts) { let t = v.time * gq.sp + gq.ph, cyc = t % 14, k = cyc / 14; gq.m.position.set(gq.dir * lerp(-HALF + 1, HALF - 1, k), YL(gq.l) + 2.3 + Math.sin(t * 2) * .3, 2.9); gq.m.material.opacity = Math.sin(k * Math.PI) * .32; gq.m.scale.x = gq.dir }
  for (let b of v.bats) { let t = v.time * b.sp + b.ph; b.m.position.set(Math.sin(t) * b.r, b.y + Math.sin(t * 3) * 1.5, Math.cos(t) * 6 - 2); b.m.scale.y = .5 + .5 * Math.abs(Math.sin(v.time * 18 + b.ph)); b.m.lookAt(v.camera.position) }
  v.rose.material.emissiveIntensity = 1 + .3 * Math.sin(v.time * 2);
  v.nextBolt -= dt;
  if (v.nextBolt <= 0) { v.nextBolt = 7 + Math.random() * 9; v.boltT = 0; v.thunderAt = v.time + .4 + Math.random() * .9; flash(v, .22) }
  if (v.thunderAt && v.time >= v.thunderAt) { v.thunderAt = 0; sfx(v, 'thunder', .55) }
  if (v.boltT !== undefined) { v.boltT += dt; let b = v.boltT < .5 ? (v.boltT < .08 || (v.boltT > .18 && v.boltT < .26) ? 1 : .25) : Math.max(0, 1 - (v.boltT - .5) * 3); v.bolt.intensity = b * 2.4; for (let wm of v.windows) wm.emissiveIntensity = .55 + b * 3; v.skyMat.color.setScalar(1 + b * 1.4); if (v.boltT > 1) v.boltT = undefined }
  updateParticles(v, dt);
  camera(v, s, me, now, dt, w, h);
  wipe(v, s, me, dt);
  // personaggi (PNG) ancorati ai piedi e invito "E" sulla porta vicina
  for (let p of s.players) {
    let pv = v.pawns.get(p.id); if (!pv) continue;
    let tag = pv.tag, op = pv.fade > .02 ? pv.fade.toFixed(2) : '0';
    if (op !== pv.op) { pv.op = op; tag.style.opacity = op; tag.style.visibility = op === '0' ? 'hidden' : '' }
    if (op === '0') continue;
    v.tmp.set(pv.x, pv.y, pv.z).project(v.camera); let fx = (v.tmp.x * .5 + .5) * w, fy = (-v.tmp.y * .5 + .5) * h;
    v.tmp.set(pv.x, pv.y + PAWN_H, pv.z).project(v.camera); let hy = (-v.tmp.y * .5 + .5) * h;
    let k = Math.max(.15, (fy - hy) / 120) * pv.g.scale.x;
    tag.style.transform = `translate3d(${(fx - 50).toFixed(1)}px,${(fy - 120).toFixed(1)}px,0) scale(${k.toFixed(3)})`;
    if (pv.fx < -.25) pv.flip = true; else if (pv.fx > .25) pv.flip = false;
    let walking = Math.abs(p.vx) + Math.abs(p.vz) > .3 && !p.fin, bob = p.fin ? Math.abs(Math.sin(v.time * 5 + p.i)) * 30 : Math.abs(Math.sin(pv.walk)) * 9;
    let rot = walking ? Math.sin(pv.walk) * 6 : 0, sq = walking ? 1 + Math.abs(Math.cos(pv.walk)) * .04 : 1;
    let css = `translateY(${(-bob).toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${pv.flip ? -1 : 1},${sq.toFixed(3)})`;
    if (css !== pv.css) { pv.css = css; pv.body.style.transform = css }
    pv.lab.style.transform = `translateY(${(-bob).toFixed(1)}px) scale(${Math.min(2.4, 1 / k).toFixed(3)})`;
    let zi = 10 + Math.round(pv.z * 10) + (p.id === ctx.uid ? 5 : 0); if (zi !== pv.zi) { pv.zi = zi; tag.style.zIndex = zi }
    let fin = !!p.fin; tag.classList.toggle('fin', fin); if (fin && pv.badge.textContent !== p.place + '°') pv.badge.textContent = p.place + '°';
  }
  let pr = v.stage.querySelector('#mn-prompt'), act = v.stage.querySelector('#mn-act'), gateNear = me && me.st === 0 && !me.fin && nearGate(me);
  if ((near >= 0 || gateNear) && racing(v)) {
    let px = near >= 0 ? DOOR_X[near] : 0, py = YL(me.f) + (near >= 0 ? 3.95 : 4.9);
    v.tmp.set(px, py, .4).project(v.camera);
    pr.style.display = 'flex'; pr.style.transform = `translate(${(v.tmp.x * .5 + .5) * w}px,${(-v.tmp.y * .5 + .5) * h}px) translate(-50%,-100%)`;
    let lab = near >= 0 ? 'Entra · porta ' + (near + 1) : 'Esci dal portone!'; if (pr.dataset.l !== lab) { pr.dataset.l = lab; pr.querySelector('span').textContent = lab; pr.querySelector('kbd').textContent = MOBILE ? '🚪' : 'E' }
    act.classList.add('near');
  } else { if (pr.style.display !== 'none') pr.style.display = 'none'; act.classList.remove('near') }
  v.renderer.render(v.scene, v.camera);
}

function camera(v, s, me, now, dt, w, h) {
  let m = v.r.mini, cam = v.camera, asp = w / Math.max(1, h), tf = Math.tan(cam.fov * Math.PI / 360);
  let x0 = -HALF - 2.4, x1 = HALF + 2.4, y0 = MOBILE ? -5.4 : -3, y1 = ROOF + 3.2;
  let hw = (x1 - x0) / 2, hh = (y1 - y0) / 2, cy = (y0 + y1) / 2;
  let dAll = Math.max(hh / tf, hw / (tf * asp)) * 1.02, ppu = h / (2 * dAll * tf), follow = ppu < 17;
  if (follow !== v.follow) { v.follow = follow; v.stage.classList.toggle('mn-pan', !follow) }
  let dF = Math.min(dAll, Math.max(FH * 1.3 / tf, (asp < 1 ? 6.2 : 8.5) / (tf * asp)));
  let target = null;
  if (me && !me.fin && playing(v)) target = me;
  else { let live = s.players.filter(p => !p.fin); if (!live.find(p => p.id === v.watch)) v.watch = live[0]?.id || ''; target = live.find(p => p.id === v.watch) || null; let lb = v.stage.querySelector('#mn-spect-l'); if (lb) { let t = follow && target ? '👀 Guardi ' + pname(v, target.id) : '👀 Guardi la Magione'; if (lb.textContent !== t) lb.textContent = t } }
  let tau = (now - (m.tourAt || now)) / 1000, intro = now < m.startsAt && m.startsAt - now > 3200;
  let px, py, pz, lx, ly;
  if (intro && tau < 6.5) {
    // panoramica d'ingresso: dalla luna scende sulla facciata
    let k = clamp(tau / 6.2, 0, 1), e = 1 - Math.pow(1 - k, 3);
    px = lerp(26, 0, e); py = lerp(ROOF + 22, cy + 1.5, e); pz = lerp(dAll * 1.6, dAll, e) + 4; lx = lerp(6, 0, e); ly = lerp(ROOF + 8, cy, e);
    cam.position.set(px, py, pz); cam.lookAt(lx, ly, 0); v.camPos = null; return;
  }
  let dist = dAll, tx = 0, ty = cy;
  let end = s.end && now >= v.r.mini.startsAt + s.end * DT + 600;
  if (follow && !end) {
    dist = dF;
    let vh = dF * tf, vw = vh * asp;
    if (target && !(intro)) { let pv = v.pawns.get(target.id), tgy = target.fin ? 0 : YL(target.f); tx = pv?.x ?? target.x; ty = tgy + 1.4 - (MOBILE ? vh * (asp < 1 ? .12 : .2) : 0) }
    else if (now < m.startsAt) { tx = -6; ty = YL(0) + 1.6 - (MOBILE ? vh * .22 : 0) }
    tx = clamp(tx, x0 + vw, x1 - vw); ty = clamp(ty, y0 + vh, y1 - vh);
  } else if (follow && end) { dist = dF * 1.25; let vh = dist * tf; tx = 0; ty = clamp(1.4, y0 + vh, y1 - vh) }
  px = tx; py = ty + dist * .12; pz = dist + 3.4;
  let look = v.look;
  if (!v.camPos) { v.camPos = new v.T.Vector3(px, py, pz); look.set(tx, ty, 0) }
  let kk = 1 - Math.exp(-dt / .22); v.camPos.x += (px - v.camPos.x) * kk; v.camPos.y += (py - v.camPos.y) * kk; v.camPos.z += (pz - v.camPos.z) * kk;
  look.x += (tx - look.x) * kk; look.y += (ty - look.y) * kk;
  v.shake = Math.max(0, v.shake - dt * 2);
  cam.position.set(v.camPos.x + (Math.random() - .5) * v.shake, v.camPos.y + (Math.random() - .5) * v.shake, v.camPos.z); cam.lookAt(look.x, look.y, 0);
}

function burst(v, x, y, z, n, color, speed, up, life) {
  let L = v.pfx?.list; if (!L) return; for (let i = 0; i < n && L.length < 250; i++) { let a = Math.random() * 6.283, sp = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * sp, vy: up * (.5 + Math.random()), vz: Math.sin(a) * sp * .5, life, max: life, size: .6 + Math.random() * .8, color }) }
}
function updateParticles(v, dt) {
  let { mesh, list } = v.pfx, dm = v.dm, col = v.col, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .96; p.vz *= .96 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(p.life * 5, p.life * 3, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
function flash(v, k) { let f = v.stage.querySelector('#mn-flash'); f.animate?.([{ opacity: k }, { opacity: 0 }], { duration: 500, easing: 'ease-out' }) }
// Vortice sullo schermo mentre il proprio personaggio è dentro una porta (guidato dallo stato, non dagli eventi).
function wipe(v, s, me, dt) {
  let el = v.stage.querySelector('#mn-wipe'), on = !!me && playing(v) && !me.fin && (me.st === 2 || (me.st === 1 && s.tick - me.t >= IN_T * .5));
  if (on) el.classList.toggle('gold', me.nf !== me.f);
  let tgt = on ? (v.follow ? .92 : .45) : 0; v.wipeK = (v.wipeK || 0) + (tgt - (v.wipeK || 0)) * (1 - Math.exp(-dt / .12));
  let o = v.wipeK < .01 ? '0' : v.wipeK.toFixed(2); if (el.style.opacity !== o) el.style.opacity = o;
}
function confetti(v, n = 60) { let box = v.stage.querySelector('#mn-confetti'); for (let i = 0; i < n; i++) { let c = document.createElement('i'); c.style.left = Math.random() * 100 + '%'; c.style.background = INKS[i % INKS.length]; c.style.animationDelay = Math.random() * .8 + 's'; c.style.animationDuration = 2 + Math.random() * 1.6 + 's'; box.append(c); setTimeout(() => c.remove(), 4600) } }

function events(v, s, me, now) {
  let ctx = v.ctx, m = v.r.mini;
  if (now < m.startsAt) return;
  for (let e of s.ev) {
    let key = e.t + ':' + e.id + ':' + e.k; if (v.seen.has(key)) continue; v.seen.add(key);
    if (s.tick - e.t > 20) continue;
    let mine = e.id === ctx.uid, ink = inkOf(v, e.id);
    if (e.k === 'in') { sfx(v, 'creak', mine ? .9 : .25); if (v.ready) burst(v, DOOR_X[e.d], YL(e.f) + 1.4, .4, mine ? 18 : 8, '#c89aff', 2.5, 2.5, .8); }
    else if (e.k === 'wrong') { if (mine) { sfx(v, 'wrong'); sfx(v, 'boo', .8); banner(v, '🌀', 'Porta sbagliata!', 'Ti ritrovi davanti alla porta ' + (e.to + 1) + ' ' + DOOR_SIGNS[e.to] + ' · ' + FLOOR_NAMES[e.f], 1700, 'bad') } }
    else if (e.k === 'down') { if (mine) { sfx(v, 'right'); sfx(v, 'down', .7); flash(v, .3); let nf = e.f + 1; banner(v, '✨', 'Porta giusta!', nf === ATRIUM ? 'Giù nell’atrio: corri al portone!' : 'Scendi al ' + FLOOR_NAMES[nf], 1800, 'good'); if (v.ready) burst(v, DOOR_X[e.d], YL(e.f) + 1.5, .5, 30, '#ffd27a', 3, 4, 1) } }
    else if (e.k === 'out') { if (mine) sfx(v, 'whoosh', .4); if (v.ready) burst(v, e.d >= 6 ? (e.d === 6 ? -STAIR_X : STAIR_X) : DOOR_X[e.d], YL(e.f) + 1.3, .5, mine ? 14 : 6, mine ? '#ffd27a' : '#b89aff', 2, 2, .7) }
    else if (e.k === 'gate') { sfx(v, 'gate', mine ? 1 : .35) }
    else if (e.k === 'fin') {
      if (v.ready) { burst(v, 0, 2, .6, 50, '#ffd27a', 5, 6, 1.4); burst(v, 0, 2, .6, 30, ink, 4, 7, 1.4) }
      if (mine) { sfx(v, 'win'); confetti(v, 90); v.shake = .5; banner(v, '🏁', e.place === 1 ? 'Sei uscito per primo!' : 'Sei uscito! ' + e.place + '° posto', e.place === 1 ? 'Hai vinto la fuga dalla Magione!' : 'Ottima fuga!', 2600, 'win') }
      else { sfx(v, 'fin', .7); banner(v, e.place === 1 ? '🏆' : '🚪', pname(v, e.id) + (e.place === 1 ? ' esce per primo!' : ' è uscito · ' + e.place + '°'), e.place === 1 ? 'Ha vinto la sfida! Gli altri hanno ancora 30 secondi' : '', 1900, e.place === 1 ? 'win' : '') }
    }
  }
  if (v.seen.size > 400) v.seen = new Set([...v.seen].slice(-200));
  if (s.first && !v.lastCallShown && !s.end && s.tick - s.first > 50 && s.players.some(p => !p.fin)) { v.lastCallShown = true; sfx(v, 'bell', .6); banner(v, '⏳', 'Ultimi 30 secondi!', 'Trova l’uscita prima che la Magione si richiuda', 1800, '') }
  if (s.end && !v.endShown) {
    v.endShown = true; let done = s.players.filter(p => p.fin).length;
    if (done === s.players.length) { banner(v, '🎉', 'Tutti fuori dalla Magione!', '', 2400, 'good'); sfx(v, 'win', .6) }
    else { banner(v, '🔒', 'La Magione si richiude!', done ? 'Usciti: ' + done + ' su ' + s.players.length : 'Nessuno è riuscito a uscire!', 2600, 'bad'); sfx(v, 'bell', .8) }
  }
}

// ---------------------------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------------------------
function avatar(v, id) { let a = v.imgs[id]; return `<span class="mn-av" style="--ink:${inkOf(v, id)}">${esc(a?.icon || '★')}${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>` }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.mn-wrap')?.querySelector(sel);
  let lim = manorLimit(s), el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), left = s.end ? 0 : now < m.startsAt ? MANOR_MS : Math.max(0, Math.min(m.deadline - now, (lim - s.tick) * DT));
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  let cl = q('#mn-clock'); if (cl && cl.textContent !== mm) cl.textContent = mm;
  let tm = q('#mn-timer'), tb = tm.querySelector('b'), ts = fmtT(left); if (tb.textContent !== ts) tb.textContent = ts; tm.classList.toggle('hot', !s.end && left < 10000 && now >= m.startsAt);
  let fl = q('#mn-floor'), ft = !me ? '👀 Spettatore' : me.fin ? '🏁 Uscito · ' + me.place + '°' : '📍 ' + FLOOR_NAMES[me.f]; if (fl.textContent !== ft) fl.textContent = ft;
  let lab = p => p.fin ? '🏁' + p.place + '°' : p.f === ATRIUM ? 'Atrio' : 'P' + (FLOORS - p.f);
  let html = s.players.map(p => `<div class="mn-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.fin ? 'fin' : ''}" style="--ink:${inkOf(v, p.id)}">${avatar(v, p.id)}<span>${lab(p)}</span></div>`).join(''), top = q('#mn-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let rows = [['🏁', p => p.fin], ...FLOOR_NAMES.map((n, l) => [SHORT[l], p => !p.fin && p.f === l])];
  let mh = rows.map(([t, f], i) => `<div class="${i === 0 ? 'out' : ''} ${me && f(me) ? 'mine' : ''}"><i>${t}</i>${s.players.filter(f).map(p => avatar(v, p.id)).join('')}</div>`).join(''), mp = q('#mn-map');
  if (mp.dataset.h !== mh) { mp.dataset.h = mh; mp.innerHTML = mh }
  if (me?.fin && !st.classList.contains('mn-spect')) st.classList.add('mn-spect');
  let tau = now - (m.tourAt || now), l2 = m.startsAt - now;
  let showTitle = l2 > 3300 && tau < 3200, showHost = l2 > 3300 && tau >= 3200;
  let ti = q('#mn-title'); if (ti.style.display !== (showTitle ? 'block' : 'none')) ti.style.display = showTitle ? 'block' : 'none';
  let ho = q('#mn-host'); if (ho.style.display !== (showHost ? 'flex' : 'none')) { ho.style.display = showHost ? 'flex' : 'none'; if (showHost) { sfx(v, 'boo', .5); typeLine(v) } }
  let cEl = q('#mn-count'), n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
const HOST_LINE = 'Benvenuti nella Magione! Trovate le porte giuste, scendete tutti i piani e raggiungete l’uscita prima degli avversari!';
function typeLine(v) {
  if (v.said) return; v.said = true;
  let el = v.stage.querySelector('#mn-say'), i = 0;
  const tick = () => { if (view !== v) return; i += 2; el.innerHTML = esc(HOST_LINE.slice(0, i)).replace('Benvenuti nella Magione!', '<b>Benvenuti nella Magione!</b>'); if (i < HOST_LINE.length) v.typeT = setTimeout(tick, 38) };
  tick();
}
function banner(v, icon, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#mn-banner'); b.className = 'mn-banner ' + kind;
  b.innerHTML = '<span>' + esc(icon) + '</span><div>' + esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'; b.style.display = 'flex'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let pod = rows.filter(x => x.arrived).slice(0, 3), order = [1, 0, 2].filter(i => pod[i]);
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · FUGA DALLA MAGIONE</small><h2>CLASSIFICA</h2>${pod.length ? `<div class="mn-podium">${order.map(i => `<div style="--ink:${inkOf(v, pod[i].id)};--d:${300 + i * 200}ms">${avatar(v, pod[i].id)}<b>${esc(pname(v, pod[i].id))}</b><em style="height:${[64, 46, 34][i]}px">${i + 1}</em></div>`).join('')}</div>` : ''}<ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(v, x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(pname(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '🏁 uscito in ' + (x.time / 1000).toFixed(1) + ' s' : '🚪 fermo al ' + FLOOR_NAMES[x.floor]} · ${x.doors} porte</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { } confetti(v, 50);
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
