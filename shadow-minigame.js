// Star Party · L'Ultimo nell'Ombra
// Labirinto notturno visto dall'alto. Tutti i concorrenti sono Fuggitivi; i Guardiani sono NPC con la torcia che
// pattugliano il labirinto, controllano gli angoli e inseguono chi entra nel fascio di luce. Se un Guardiano
// raggiunge un Fuggitivo lo cattura e lo elimina. La partita dura 90 secondi: un Guardiano a 0:00, poi uno nuovo
// a 0:10, 0:20, 0:30 e 0:40 (quelli già arrivati restano). Chi avvista un Fuggitivo chiama via radio i colleghi
// vicini; da 0:50 c'è la Caccia finale (Guardiani più veloci). Vince chi resta nascosto fino allo scadere.
// I Guardiani non conoscono la posizione dei Fuggitivi: li vedono solo nel fascio della torcia (o a contatto) e
// perdono le tracce di chi sparisce dalla loro vista.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random né trigonometria). I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione
// crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
// VERSIONE PLUS (Partita libera Plus, r.plus): niente Guardiani. Un concorrente estratto a sorte è il Gufo (esce
// dalla botola dopo 5 s). Chi viene toccato da un gufo è trovato: resta fermo 5 s, poi si trasforma in gufo e caccia
// anche lui. Il Gufo vince se trova tutti entro 1:30; gli altri in classifica secondo quando sono stati trovati.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=5';

export const SHADOW_MS = 90000;
export const SHADOW_DT = 50;
const DT = SHADOW_DT, TICKS = SHADOW_MS / DT, H = DT / 1000;
const TOUR = 9000, GRACE = 4000, END_SHOW = 3000;
const check = (v, msg) => { if (!v) throw Error(msg) };

// ---------------------------------------------------------------------------------------------
// Labirinto (originale): 25 x 19 celle, corridoi larghi una cella, anelli, vicoli e nicchie.
// La botola dei Guardiani è al centro (12, 9).
// ---------------------------------------------------------------------------------------------
export const MAZE = [
  '#########################',
  '#.....#.....#.....#.....#',
  '#.###.#.####.####.#.###.#',
  '#.#.....#.......#...#.#.#',
  '#.#.###.#.##.##.#.###.#.#',
  '#...#.....#...#.....#...#',
  '###.#.###.#.#.#.###.#.###',
  '#...#...#.......#...#...#',
  '#.#####.#.#####.#.#####.#',
  '#.......#.......#.......#',
  '#.#####.#.#####.#.#####.#',
  '#...#...#.......#...#...#',
  '###.#.###.#.#.#.###.#.###',
  '#...#.....#...#.....#...#',
  '#.#.###.#.##.##.#.###.#.#',
  '#.#.#...#.......#.....#.#',
  '#.###.#.####.####.#.###.#',
  '#.....#...........#.....#',
  '#########################'
];
export const COLS = 25, ROWS = 19;
const OPEN = new Uint8Array(COLS * ROWS);
for (let r = 0; r < ROWS; r++)for (let c = 0; c < COLS; c++)OPEN[r * COLS + c] = MAZE[r][c] === '.' ? 1 : 0;
const open = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && OPEN[r * COLS + c] === 1;
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EXITS = new Uint8Array(COLS * ROWS), CELLS = [];
for (let r = 0; r < ROWS; r++)for (let c = 0; c < COLS; c++)if (open(c, r)) { CELLS.push(r * COLS + c); EXITS[r * COLS + c] = NB.filter(([a, b]) => open(c + a, r + b)).length }
// Punti interessanti da controllare: incroci, curve, vicoli ciechi.
const INTEREST = CELLS.filter(i => { let c = i % COLS, r = (i - c) / COLS, e = EXITS[i]; if (e !== 2) return true; return !((open(c - 1, r) && open(c + 1, r)) || (open(c, r - 1) && open(c, r + 1))) });
export const HATCH = [12, 9];
export const SPAWNS = [[1, 1], [23, 17], [23, 1], [1, 17], [1, 9], [23, 9], [9, 1], [15, 17]];

// Guardiani (personaggi originali: gufi-lanterna in divisa).
// Arrivano tutti nei primi 40 secondi; da 0:50 scatta la Caccia finale (più veloci, chiamate via radio più lontane).
const AT = [0, 200, 400, 600, 800];
export const FURY = 1000;
export const GUARDS = [
  { key: 'lumo', name: 'Gufo Lumo', at: AT[0], ink: '#ffd23f', body: '#5b6ad0', cap: '#ffd23f', beam: [1, .9, .45], chase: 3.25 },
  { key: 'brilla', name: 'Gufa Brilla', at: AT[1], ink: '#ff8a3a', body: '#d0577a', cap: '#ff8a3a', beam: [1, .72, .4], chase: 3.35 },
  { key: 'faro', name: 'Gufo Faro', at: AT[2], ink: '#4fe0a0', body: '#3a9a7a', cap: '#4fe0a0', beam: [.62, 1, .7], chase: 3.45 },
  { key: 'stella', name: 'Gufa Stellina', at: AT[3], ink: '#62c8ff', body: '#4a7ad8', cap: '#62c8ff', beam: [.55, .85, 1], chase: 3.55 },
  { key: 'lampo', name: 'Gufo Lampo', at: AT[4], ink: '#d58aff', body: '#8a4ad0', cap: '#d58aff', beam: [.88, .62, 1], chase: 3.65 }
];

// ---------------------------------------------------------------------------------------------
// Matematica deterministica
// ---------------------------------------------------------------------------------------------
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
// 16 direzioni (x = destra, z = giù), costanti scritte a mano per avere gli stessi bit ovunque.
const DIRS = [[1, 0], [.9238795325, .3826834324], [.7071067812, .7071067812], [.3826834324, .9238795325], [0, 1], [-.3826834324, .9238795325], [-.7071067812, .7071067812], [-.9238795325, .3826834324], [-1, 0], [-.9238795325, -.3826834324], [-.7071067812, -.7071067812], [-.3826834324, -.9238795325], [0, -1], [.3826834324, -.9238795325], [.7071067812, -.7071067812], [.9238795325, -.3826834324]];
const SW_C = .9945218954, SW_S = .1045284633;   // rotazione di 6° per la torcia che spazza
const PR = .29, SPEED = 3.3, SLOW = .5;
const PATROL = 2.8, HUNT = 3.3, FURY_PATROL = 3.25, FURY_CHASE = .45, RADIO = 12, FURY_RADIO = 20, R_SEE = 5.8, COS_SEE = .8660254038, R_CHASE = 6.4, COS_CHASE = .5, R_TOUCH = .95, R_CATCH = .58;
const LOOK_T = 26, SEARCH_T = 40, CATCH_T = 30, ENTER_T = 34;
// Plus: velocità dei gufi giocatori, risveglio del primo Gufo, tempo di trasformazione, raggio di cattura.
const OWL_SPEED = 3.75, OWL_WAKE = 100, OWL_MORPH = 100, OWL_CATCH = .62;
export const SHADOW_PLUS = { OWL_WAKE, OWL_MORPH, OWL_SPEED, SPEED };
const isPlus = r => !!r?.plus;
// Il Gufo iniziale: sempre lo stesso su ogni dispositivo (dipende solo dalla chiave della partita).
export function shadowFirstOwl(r) { let list = ids(r); return list[Math.floor(roll(hash(r.mini.crownKey || 'x'), 91) * list.length) % list.length] }
// Cacciatori attivi: i Guardiani nella versione normale, i gufi svegli nella Plus.
function hunters(s) { return s.plus ? s.players.filter(p => p.owl && s.tick >= p.owlAt) : s.guards.filter(G => G.st !== 'off') }

// Comando: bit 0-3 direzione (16), bit 4 = in movimento, bit 5 = piano (pad poco inclinato).
export const shadowValidMask = m => Number.isInteger(m) && m >= 0 && m <= 63;
export function shadowMaskFor(x, z) {
  let l = Math.sqrt(x * x + z * z); if (l < .18) return 0;
  let best = 0, bd = -9; for (let i = 0; i < 16; i++) { let d = DIRS[i][0] * x + DIRS[i][1] * z; if (d > bd) { bd = d; best = i } }
  return best | 16 | (l < .6 ? 32 : 0);
}

function wallAt(x, z) { return !open(Math.floor(x), Math.floor(z)) }
// Linea di vista: campiona il segmento ogni 0,2 celle.
function los(x0, z0, x1, z1) {
  let dx = x1 - x0, dz = z1 - z0, d = Math.sqrt(dx * dx + dz * dz), n = Math.floor(d / .2) + 1;
  for (let k = 1; k < n; k++) { let f = k / n; if (wallAt(x0 + dx * f, z0 + dz * f)) return false }
  return true;
}
// BFS sulla griglia: distanze (in celle) da una cella, -1 per le irraggiungibili. `block` esclude celle.
function bfs(from, block) {
  let d = new Int16Array(COLS * ROWS).fill(-1), q = new Int16Array(COLS * ROWS), h = 0, t = 0;
  d[from] = 0; q[t++] = from;
  while (h < t) {
    let i = q[h++], c = i % COLS, r = (i - c) / COLS;
    for (let [a, b] of NB) { let nc = c + a, nr = r + b; if (!open(nc, nr)) continue; let j = nr * COLS + nc; if (d[j] >= 0 || (block && block[j])) continue; d[j] = d[i] + 1; q[t++] = j }
  }
  return d;
}
// Percorso dalla cella `from` alla cella `to` (lista di celle, esclusa la partenza).
function pathTo(from, to, block) {
  if (from === to) return [];
  let d = bfs(to, block); if (d[from] < 0) return null;
  let out = [], cur = from, guard = 0;
  while (cur !== to && guard++ < 600) {
    let c = cur % COLS, r = (cur - c) / COLS, nx = -1;
    for (let [a, b] of NB) { let nc = c + a, nr = r + b; if (!open(nc, nr)) continue; let j = nr * COLS + nc; if (d[j] >= 0 && d[j] === d[cur] - 1) { nx = j; break } }
    if (nx < 0) return null; out.push(nx); cur = nx;
  }
  return out;
}
const cellOf = (x, z) => Math.floor(z) * COLS + Math.floor(x);
const cx = i => i % COLS + .5, cz = i => Math.floor(i / COLS) + .5;

function ids(r) { return r.mini.shadowIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }

function initial(r) {
  let list = ids(r), seed = hash(r.mini.crownKey || 'x'), n = list.length;
  let rot = Math.floor(roll(seed, 1) * SPAWNS.length);
  let plus = isPlus(r), first = plus ? shadowFirstOwl(r) : '';
  let s = { tick: 0, seed, end: 0, plus, alive: plus ? n - 1 : n, outs: [], spots: [], arrivals: [], morphs: [], visit: new Int16Array(COLS * ROWS).fill(-3000) };
  let k = 0;
  s.players = list.map((id, i) => {
    let owl = id === first, sp = owl ? HATCH : SPAWNS[(k++ + rot) % SPAWNS.length];
    return { id, i, x: sp[0] + .5, z: sp[1] + .5, fx: 0, fz: 1, vx: 0, vz: 0, out: 0, by: -1, mask: 0, last: 0, lit: 0, shadow: 0, spotted: 0, skill: skillOf(r, id), goal: -1, path: [], plan: 0,
      ...(plus ? { k: 10 + i, owl: owl ? 1 : 0, first: owl ? 1 : 0, owlAt: owl ? OWL_WAKE : 0, caught: 0, st: 'patrol', t: 0, tg: '', lx: 0, lz: 0, lt: 0 } : {}) };
  });
  s.guards = plus ? [] : GUARDS.map((D, k) => ({ k, st: 'off', x: HATCH[0] + .5, z: HATCH[1] + .5, fx: 0, fz: 1, t: 0, path: [], goal: -1, tg: '', lx: 0, lz: 0, lt: 0, sw: 0, plan: 0, caught: 0, moving: 0 }));
  return s;
}

function turnTo(G, ux, uz, k) {
  let nx = G.fx + (ux - G.fx) * k, nz = G.fz + (uz - G.fz) * k, l = Math.sqrt(nx * nx + nz * nz);
  if (l < 1e-3) { nx = -G.fz; nz = G.fx; l = 1 }
  G.fx = nx / l; G.fz = nz / l;
}
function rotate(G, sgn) { let x = G.fx * SW_C - G.fz * SW_S * sgn, z = G.fz * SW_C + G.fx * SW_S * sgn; G.fx = x; G.fz = z }
// Muove verso (tx, tz) di al massimo `step`; ritorna true quando arriva.
function stepTo(G, tx, tz, step) {
  let dx = tx - G.x, dz = tz - G.z, d = Math.sqrt(dx * dx + dz * dz);
  if (d <= step) { G.x = tx; G.z = tz; return true }
  G.x += dx / d * step; G.z += dz / d * step; turnTo(G, dx / d, dz / d, .35); return false;
}
function sees(G, p, chasing) {
  let dx = p.x - G.x, dz = p.z - G.z, d2 = dx * dx + dz * dz;
  if (d2 < R_TOUCH * R_TOUCH) return true;
  let R = chasing ? R_CHASE : R_SEE; if (d2 > R * R) return false;
  let d = Math.sqrt(d2), dot = (dx * G.fx + dz * G.fz) / d;
  if (dot < (chasing ? COS_CHASE : COS_SEE)) return false;
  return los(G.x, G.z, p.x, p.z);
}
function lights(G, p) {
  let dx = p.x - G.x, dz = p.z - G.z, d2 = dx * dx + dz * dz; if (d2 > R_SEE * R_SEE || d2 < 1e-6) return d2 < 1e-6;
  let d = Math.sqrt(d2); if ((dx * G.fx + dz * G.fz) / d < COS_SEE) return false;
  return los(G.x, G.z, p.x, p.z);
}
// Il Guardiano "controlla" le celle che illumina: non ci torna subito.
function markVisit(s, G, t) {
  let c = Math.floor(G.x), r = Math.floor(G.z); s.visit[r * COLS + c] = t;
  let sx = G.fx >= .5 ? 1 : G.fx <= -.5 ? -1 : 0, sz = G.fz >= .5 ? 1 : G.fz <= -.5 ? -1 : 0;
  for (let k = 1; k <= 5; k++) { let nc = c + sx * k, nr = r + sz * k; if (!open(nc, nr)) break; s.visit[nr * COLS + nc] = t }
}
// Sceglie il prossimo punto da controllare: angoli e incroci visti da più tempo, non troppo lontani,
// lontani dagli obiettivi degli altri Guardiani. `near`: dopo aver perso un Fuggitivo cerca nei dintorni.
function pickGoal(s, G, t, near) {
  let from = cellOf(G.x, G.z), d = bfs(from), best = -1, bs = -1e9;
  for (let j = 0; j < INTEREST.length; j++) {
    let i = INTEREST[j]; if (d[i] < 2) continue;
    let age = clampN(t - s.visit[i], 0, 700) / 700, sc = age * 6 - d[i] * .16 + roll(s.seed, t, G.k * 977 + j) * 2.2;
    if (EXITS[i] === 1) sc += 1.2;   // i vicoli ciechi sono nascondigli: vanno controllati
    if (near) { let dx = cx(i) - near[0], dz = cz(i) - near[1], dd = Math.sqrt(dx * dx + dz * dz); sc += dd < 6 ? 5 - dd * .6 : -2 }
    for (let o of (s.plus ? s.players.filter(q => q.owl) : s.guards)) if (o !== G && o.st !== 'off' && o.goal >= 0) { let dx = cx(o.goal) - cx(i), dz = cz(o.goal) - cz(i); if (dx * dx + dz * dz < 25) sc -= 3 }
    if (sc > bs) { bs = sc; best = i }
  }
  G.goal = best; G.path = best >= 0 ? pathTo(from, best) || [] : []; G.st = 'patrol'; G.t = t;
}
function startChase(s, G, p, t) {
  if (G.st !== 'chase') { s.spots.push({ t, g: s.plus ? G.i : G.k, id: p.id }); p.spotted++; radio(s, G, p, t) }
  G.st = 'chase'; G.tg = p.id; G.lx = p.x; G.lz = p.z; G.lt = t; G.plan = 0; G.goal = -1;
}

// Chiamata via radio: chi avvista un Fuggitivo avvisa i Guardiani liberi abbastanza vicini (nel percorso),
// che corrono sul punto e poi perlustrano la zona.
function radio(s, G, p, t) {
  let pc = cellOf(p.x, p.z), d = bfs(pc), R = s.plus ? FURY_RADIO : t >= FURY ? FURY_RADIO : RADIO;
  for (let o of (s.plus ? hunters(s).filter(q => q.cpuOwl) : s.guards)) {
    if (o === G || o.st === 'off' || o.st === 'enter' || o.st === 'catch' || o.st === 'chase') continue;
    let oc = cellOf(o.x, o.z); if (d[oc] < 0 || d[oc] > R) continue;
    o.st = 'hunt'; o.t = t; o.lx = p.x; o.lz = p.z; o.goal = pc; o.path = pathTo(oc, pc) || [];
  }
}

function guardStep(s, G, t) {
  let D = GUARDS[G.k], live = s.players.filter(p => !p.out);
  G.moving = 0;
  if (G.st === 'off') { if (t < Math.max(1, D.at)) return; G.st = 'enter'; G.t = t; G.x = HATCH[0] + .5; G.z = HATCH[1] + .5; let a = (G.k * 5 + 2) % 16; G.fx = DIRS[a][0]; G.fz = DIRS[a][1]; s.arrivals.push({ t, k: G.k }); return }
  if (G.st === 'enter') { rotate(G, 1); if (t - G.t >= ENTER_T) pickGoal(s, G, t); return }
  if (G.st === 'catch') { if (t - G.t >= CATCH_T) pickGoal(s, G, t); return }
  markVisit(s, G, t);
  // Cattura: chi è a contatto con un Guardiano viene preso.
  for (let p of live) { let dx = p.x - G.x, dz = p.z - G.z; if (dx * dx + dz * dz < R_CATCH * R_CATCH) { p.out = t; p.by = G.k; s.alive--; s.outs.push({ t, id: p.id, by: G.k, x: p.x, z: p.z }); G.st = 'catch'; G.t = t; G.caught++; G.tg = ''; return } }
  if (G.st === 'chase') {
    let p = live.find(q => q.id === G.tg);
    if (!p) { pickGoal(s, G, t); return }
    let vis = sees(G, p, true);
    if (vis) { G.lx = p.x; G.lz = p.z; G.lt = t }
    let sp = (D.chase + (t >= FURY ? FURY_CHASE : 0)) * H;
    if (vis && los(G.x, G.z, p.x, p.z) && absN(p.x - G.x) + absN(p.z - G.z) < 1.6) { stepTo(G, p.x, p.z, sp); G.moving = 2; return }
    let tc = cellOf(G.lx, G.lz), gc = cellOf(G.x, G.z);
    if (t >= G.plan || !G.path.length) { G.path = pathTo(gc, tc) || []; G.plan = t + 4 }
    if (G.path.length) { if (stepTo(G, cx(G.path[0]), cz(G.path[0]), sp)) G.path.shift(); G.moving = 2; return }
    // arrivato all'ultima posizione nota
    if (stepTo(G, G.lx, G.lz, sp)) { if (!vis) { G.st = 'search'; G.t = t; G.sw = 0 } }
    G.moving = 2; return;
  }
  // pattuglia, controllo di un angolo, ricerca dopo aver perso le tracce: guarda se vede qualcuno
  let seen = null, bd = 1e9;
  for (let p of live) if (sees(G, p, false)) { let d = (p.x - G.x) * (p.x - G.x) + (p.z - G.z) * (p.z - G.z); if (d < bd) { bd = d; seen = p } }
  if (seen) { startChase(s, G, seen, t); return }
  if (G.st === 'look' || G.st === 'search') {
    let T = (G.st === 'look' ? LOOK_T : SEARCH_T) * (t >= FURY ? .7 : 1), k = t - G.t, q = T / 4;
    rotate(G, k < q || k >= 3 * q ? 1 : -1);
    if (k >= T) { if (G.st === 'search') pickGoal(s, G, t, [G.lx, G.lz]); else pickGoal(s, G, t) }
    return;
  }
  // patrol / hunt (chiamata via radio)
  let hunt = G.st === 'hunt';
  if (!G.path.length) { if (hunt) { G.st = 'search'; G.t = t; G.sw = 0 } else { G.st = 'look'; G.t = t } return }
  G.moving = hunt ? 2 : 1;
  if (stepTo(G, cx(G.path[0]), cz(G.path[0]), (hunt ? HUNT : t >= FURY ? FURY_PATROL : PATROL) * H)) {
    G.path.shift();
    if (hunt) return;
    // a un incrocio o a una curva dà un'occhiata veloce
    if (G.path.length && EXITS[cellOf(G.x, G.z)] >= 3 && roll(s.seed, t, G.k + 51) < .3) { G.st = 'look'; G.t = t + LOOK_T / 2 }
  }
}

// Fuggitivi CPU: conoscono le posizioni dei Guardiani (si vedono le torce) e cercano un nascondiglio lontano,
// evitando i corridoi illuminati. La bravura decide la prontezza e quanto spesso valutano male.
const cpuCache = { s: null, t: -1, maps: [] };
function guardMaps(s, t) {
  if (cpuCache.s === s && cpuCache.t === t) return cpuCache.maps;
  cpuCache.s = s; cpuCache.t = t;
  cpuCache.maps = hunters(s).map(G => ({ G, d: bfs(cellOf(G.x, G.z)) }));
  return cpuCache.maps;
}
function cpuCmd(r, s, p, t) {
  let every = 1 + Math.floor((1 - p.skill) * 5);
  if ((t + p.i) % every && t > 1 && p.cmd !== undefined) return p.cmd;
  let maps = guardMaps(s, t), mc = cellOf(p.x, p.z);
  // un Fuggitivo CPU tiene d'occhio solo i Guardiani abbastanza vicini (di più se è bravo)
  let aware = 3 + Math.floor(p.skill * 6);
  maps = maps.filter(q => q.d[mc] >= 0 && (q.d[mc] <= aware || (q.G.st === 'chase' && q.G.tg === p.id)));
  let danger = i => { let m = 99; for (let q of maps) { let d = q.d[i]; if (d >= 0 && d < m) m = d } return m };
  let hs = hunters(s), here = danger(mc), chased = hs.some(G => G.st === 'chase' && G.tg === p.id), lit = hs.some(G => G.st !== 'off' && G.st !== 'enter' && lights(G, p));
  let alert = 2 + Math.floor(p.skill * 3), threat = chased || lit || here <= alert;
  if (threat || p.goal < 0 || t >= p.plan) {
    let block = new Uint8Array(COLS * ROWS);
    for (let q of maps) {
      let gc = cellOf(q.G.x, q.G.z); block[gc] = 1;
      // il fascio della torcia blocca i corridoi davanti al Guardiano
      let c = gc % COLS, rr = (gc - c) / COLS, sx = q.G.fx >= .5 ? 1 : q.G.fx <= -.5 ? -1 : 0, sz = q.G.fz >= .5 ? 1 : q.G.fz <= -.5 ? -1 : 0;
      for (let k = 1; k <= 4; k++) { let nc = c + sx * k, nr = rr + sz * k; if (!open(nc, nr)) break; block[nr * COLS + nc] = 1 }
      for (let [a, b] of NB) if (open(c + a, rr + b)) block[(rr + b) * COLS + c + a] = 1;
    }
    block[mc] = 0;
    let mine = bfs(mc, block), best = -1, bs = -1e9, wrong = roll(s.seed ^ Math.imul(p.i + 1, 977), t, 7) < (1 - p.skill) * .35;
    for (let j = 0; j < CELLS.length; j++) {
      let i = CELLS[j]; if (mine[i] < 0) continue;
      let dg = danger(i), sc = Math.min(dg, 11) * (wrong ? .4 : 1) - mine[i] * .12 + (EXITS[i] >= 3 ? .7 : EXITS[i] === 1 ? -1.4 : 0) + roll(s.seed, t, p.i * 131 + j) * (.6 + (1 - p.skill) * 1.8);
      if (sc > bs) { bs = sc; best = i }
    }
    if (best < 0) best = mc;
    p.goal = best; p.path = pathTo(mc, best, block) || pathTo(mc, best) || []; p.plan = t + (threat ? 6 : 40 + Math.floor(roll(s.seed, t, p.i + 3) * 40));
  }
  while (p.path.length && p.path[0] === mc) p.path.shift();
  let tx, tz;
  if (p.path.length) { tx = cx(p.path[0]); tz = cz(p.path[0]) } else { tx = cx(mc); tz = cz(mc) }
  let dx = tx - p.x, dz = tz - p.z, l = Math.sqrt(dx * dx + dz * dz);
  if (l < .08) { p.cmd = 0; return 0 }
  // se il prossimo passo è lungo un asse, prima ci si centra sul corridoio
  let m = shadowMaskFor(dx / l, dz / l); if (!threat && !p.path.length) m |= 32;
  p.cmd = m; return m;
}

function moveAxis(p, dx, dz) {
  if (dx) {
    p.x += dx;
    let r0 = Math.floor(p.z - PR + 1e-4), r1 = Math.floor(p.z + PR - 1e-4);
    if (dx > 0) { let c = Math.floor(p.x + PR); for (let r = r0; r <= r1; r++) if (!open(c, r)) { p.x = c - PR - 1e-4; break } }
    else { let c = Math.floor(p.x - PR); for (let r = r0; r <= r1; r++) if (!open(c, r)) { p.x = c + 1 + PR + 1e-4; break } }
  }
  if (dz) {
    p.z += dz;
    let c0 = Math.floor(p.x - PR + 1e-4), c1 = Math.floor(p.x + PR - 1e-4);
    if (dz > 0) { let r = Math.floor(p.z + PR); for (let c = c0; c <= c1; c++) if (!open(c, r)) { p.z = r - PR - 1e-4; break } }
    else { let r = Math.floor(p.z - PR); for (let c = c0; c <= c1; c++) if (!open(c, r)) { p.z = r + 1 + PR + 1e-4; break } }
  }
}
function playerMove(p, mask, speed = SPEED) {
  if (!(mask & 16)) { p.vx = 0; p.vz = 0; return }
  let D = DIRS[mask & 15], sp = speed * (mask & 32 ? SLOW : 1) * H, wx = D[0] * sp, wz = D[1] * sp;
  let x0 = p.x, z0 = p.z;
  moveAxis(p, wx, 0); moveAxis(p, 0, wz);
  // Aiuto agli angoli: se si spinge contro un muro scivola verso il centro del corridoio.
  let ax = absN(wx), az = absN(wz);
  if (ax >= az && absN(p.x - x0) < ax * .5) { let c = Math.floor(p.x) + (wx > 0 ? 1 : -1), r = Math.floor(p.z), off = r + .5 - p.z; if (open(c, r) && absN(off) > .01) moveAxis(p, 0, clampN(off, -sp * .8, sp * .8)); else if (!open(c, r)) { for (let rr of [r - 1, r + 1]) if (open(c, rr) && open(Math.floor(p.x), rr) && absN(rr + .5 - p.z) < .75) { moveAxis(p, 0, clampN(rr + .5 - p.z, -sp * .8, sp * .8)); break } } }
  else if (az > ax && absN(p.z - z0) < az * .5) { let r = Math.floor(p.z) + (wz > 0 ? 1 : -1), c = Math.floor(p.x), off = c + .5 - p.x; if (open(c, r) && absN(off) > .01) moveAxis(p, clampN(off, -sp * .8, sp * .8), 0); else if (!open(c, r)) { for (let cc of [c - 1, c + 1]) if (open(cc, r) && open(cc, Math.floor(p.z)) && absN(cc + .5 - p.x) < .75) { moveAxis(p, clampN(cc + .5 - p.x, -sp * .8, sp * .8), 0); break } } }
  p.vx = (p.x - x0) / H; p.vz = (p.z - z0) / H;
  if (absN(p.vx) + absN(p.vz) > .3) { let l = Math.sqrt(p.vx * p.vx + p.vz * p.vz); p.fx = p.vx / l; p.fz = p.vz / l }
}

// Gufo CPU (Plus): stessa testa dei Guardiani (pattuglia, sbircia, insegue, perlustra) ma si muove come un
// giocatore, col joystick. Vede i Fuggitivi solo nel fascio della lanterna e chiama via radio gli altri gufi CPU.
function owlBrain(s, o, t) {
  o.cpuOwl = 1; o.moving = 0;
  let live = s.players.filter(q => !q.out && !q.owl), toward = (x, z) => { let dx = x - o.x, dz = z - o.z, l = Math.sqrt(dx * dx + dz * dz); if (l < .06) return 0; o.moving = 2; return shadowMaskFor(dx / l, dz / l) };
  const follow = () => { let c = cellOf(o.x, o.z); while (o.path.length && o.path[0] === c && absN(o.x - cx(c)) + absN(o.z - cz(c)) < .3) o.path.shift(); return o.path.length ? toward(cx(o.path[0]), cz(o.path[0])) : 0 };
  if (o.st === 'enter' || !o.st) pickGoal(s, o, t);
  markVisit(s, o, t);
  if (o.st === 'chase') {
    let p = live.find(q => q.id === o.tg);
    if (!p) { pickGoal(s, o, t); return follow() }
    let vis = sees(o, p, true);
    if (vis) { o.lx = p.x; o.lz = p.z; o.lt = t }
    if (vis && absN(p.x - o.x) + absN(p.z - o.z) < 1.6) return toward(p.x, p.z);
    let tc = cellOf(o.lx, o.lz), gc = cellOf(o.x, o.z);
    if (t >= o.plan || !o.path.length) { o.path = pathTo(gc, tc) || []; o.plan = t + 4 }
    if (o.path.length) return follow();
    if (absN(o.lx - o.x) + absN(o.lz - o.z) > .15) return toward(o.lx, o.lz);
    if (!vis) { o.st = 'search'; o.t = t }
    return 0;
  }
  let seen = null, bd = 1e9;
  for (let p of live) if (sees(o, p, false)) { let d = (p.x - o.x) * (p.x - o.x) + (p.z - o.z) * (p.z - o.z); if (d < bd) { bd = d; seen = p } }
  if (seen) { startChase(s, o, seen, t); return toward(seen.x, seen.z) }
  if (o.st === 'look' || o.st === 'search') {
    let T = (o.st === 'look' ? LOOK_T : SEARCH_T) * .6, k = t - o.t, q = T / 4;
    rotate(o, k < q || k >= 3 * q ? 1 : -1); rotate(o, k < q || k >= 3 * q ? 1 : -1);
    if (k >= T) { if (o.st === 'search') pickGoal(s, o, t, [o.lx, o.lz]); else pickGoal(s, o, t) }
    return 0;
  }
  if (!o.path.length) { if (o.st === 'hunt') { o.st = 'search'; o.t = t } else { o.st = 'look'; o.t = t } return 0 }
  let m = follow();
  if (o.st === 'patrol' && o.path.length && EXITS[cellOf(o.x, o.z)] >= 3 && roll(s.seed, t, o.i + 51) < .04) { o.st = 'look'; o.t = t }
  return m;
}
function stepPlus(r, s, maps) {
  let t = ++s.tick, n = s.players.length;
  for (let p of s.players) {
    if (p.out && !p.owl && t >= p.owlAt) { p.owl = 1; p.st = 'enter'; p.path = []; p.goal = -1; s.morphs.push({ t, id: p.id }) }
    let human = !cpuAt(r, p.id, t), mask = 0;
    if (human) { let cmd = maps.get(p.id)?.get(t); if (cmd !== undefined) { p.mask = cmd; p.last = t } if (t - p.last > 60) p.mask = 0; mask = p.mask }
    if (p.out && !p.owl) { p.vx = p.vz = 0; continue }           // trovato: fermo mentre si trasforma
    if (p.owl && t < p.owlAt) { p.vx = p.vz = 0; continue }      // il primo Gufo aspetta nella botola
    if (!human) mask = p.owl ? owlBrain(s, p, t) : cpuCmd(r, s, p, t);
    playerMove(p, mask, p.owl ? OWL_SPEED : SPEED);
  }
  // Cattura: un gufo sveglio che tocca un Fuggitivo lo trova.
  let hs = hunters(s);
  for (let o of hs) for (let p of s.players) {
    if (p.out || p.owl) continue;
    let dx = p.x - o.x, dz = p.z - o.z;
    if (dx * dx + dz * dz < OWL_CATCH * OWL_CATCH) { p.out = t; p.by = o.i; p.owlAt = t + OWL_MORPH; s.alive--; o.caught++; s.outs.push({ t, id: p.id, by: o.i, x: p.x, z: p.z }); if (o.st === 'chase' && o.tg === p.id) { o.st = 'look'; o.t = t } }
  }
  for (let p of s.players) { if (p.out || p.owl) continue; p.lit = hs.some(o => lights(o, p)) ? 1 : 0; if (!p.lit) p.shadow++ }
  if (s.outs.length > 40) s.outs = s.outs.slice(-40);
  if (s.spots.length > 40) s.spots = s.spots.slice(-40);
  if (s.morphs.length > 40) s.morphs = s.morphs.slice(-40);
  if (s.alive <= 0 && n > 0) s.end = t;
  if (!s.end && t >= TICKS) s.end = t;
}
function step(r, s, maps) {
  if (s.end) return;
  if (s.plus) return stepPlus(r, s, maps);
  let t = ++s.tick, n = s.players.length;
  for (let p of s.players) {
    if (p.out) continue;
    let mask;
    if (cpuAt(r, p.id, t)) mask = cpuCmd(r, s, p, t);
    else { let cmd = maps.get(p.id)?.get(t); if (cmd !== undefined) { p.mask = cmd; p.last = t } if (t - p.last > 60) p.mask = 0; mask = p.mask }
    playerMove(p, mask);
  }
  for (let G of s.guards) guardStep(s, G, t);
  for (let p of s.players) { if (p.out) continue; p.lit = s.guards.some(G => G.st !== 'off' && G.st !== 'enter' && lights(G, p)) ? 1 : 0; if (!p.lit) p.shadow++ }
  if (s.outs.length > 40) s.outs = s.outs.slice(-40);
  if (s.spots.length > 40) s.spots = s.spots.slice(-40);
  if (s.alive <= 0 && n > 0) s.end = t;
  if (!s.end && t >= TICKS) s.end = t;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => { let c = typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s)); if (!(c.visit instanceof Int16Array)) c.visit = Int16Array.from(Object.values(c.visit)); return c };
export function shadowSim(r, now, extraId = '', extra = []) {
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
export function shadowClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e TNT Tag)
// ---------------------------------------------------------------------------------------------
export function shadowStart(r, now) {
  check(r.order.length >= 1, 'Servono concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.shadowIds = r.order.slice();
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + SHADOW_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function shadowInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'shadow' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && shadowValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
// Classifica: prima i sopravvissuti (più secondi nell'ombra, poi meno avvistamenti), poi i catturati
// dall'ultimo al primo.
function rowsOf(s) {
  let end = s.end || s.tick;
  if (s.plus) {
    // Plus: se il Gufo ha trovato tutti è primo; altrimenti prima i sopravvissuti, poi il Gufo. Poi i trovati,
    // dall'ultimo al primo.
    let all = !s.players.some(p => !p.out && !p.owl), grp = p => p.first ? (all ? 0 : 1) : p.out ? 2 : 0;
    return [...s.players].sort((a, b) => grp(a) - grp(b) || (b.out || 0) - (a.out || 0) || b.shadow - a.shadow || a.spotted - b.spotted || a.i - b.i)
      .map((p, i) => ({ id: p.id, place: i + 1, arrived: p.first ? all : !p.out, time: (p.first ? end : p.out || end) * DT, score: Math.floor(p.shadow * DT / 1000), shadowT: p.shadow, spotted: p.spotted, by: p.by, owl: p.first ? 1 : 0, found: p.caught || 0, allFound: all }));
  }
  return [...s.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (b.out || 0) - (a.out || 0) || b.shadow - a.shadow || a.spotted - b.spotted || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !p.out, time: (p.out || end) * DT, score: Math.floor(p.shadow * DT / 1000), shadowT: p.shadow, spotted: p.spotted, by: p.by }));
}
export function shadowRows(r, now) { let m = r.mini; return rowsOf(shadowSim(r, Math.min(now, m.deadline))) }
export function shadowComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'shadow' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = shadowSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __shadowTest = { FURY, initial, step, owlBrain, hunters, cpuCmd, rowsOf, los, bfs, pathTo, sees, lights, TICKS, DT, AT, INTEREST, CELLS, open, playerMove };

// =============================================================================================
// Vista 3D: labirinto notturno dall'alto, fasci delle torce calcolati sui muri (illuminano solo dove
// arrivano davvero), Guardiani gufi-lanterna, ritratti dei personaggi sopra ai Fuggitivi.
// =============================================================================================
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const S = 2, WH = 1.7;                                   // unità di mondo per cella, altezza dei muri
const WX = c => (c - COLS / 2) * S, WZ = r => (r - ROWS / 2) * S;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const INKS = ['#ff4b5c', '#3b8bff', '#3fd46a', '#ffd23f', '#b46bff', '#ff8a2a', '#ff6fc8', '#38d9ff'];
const ORD = ['1°', '2°', '3°', '4°', '5°'];
const fmtT = ms => { let s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
let view = null;

const css = `
.uo-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.uo-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.uo-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;font-style:italic;background:linear-gradient(180deg,#fff,#ffe46a 45%,#ff9a3a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #22104a)}
.uo-head p{margin:4px 0 0;opacity:.9;font-size:.9rem}.uo-head p b{color:#ffe46a}
.uo-clock{text-align:right;background:linear-gradient(180deg,#2a1c5ae6,#100a2ae6);border:1px solid #9a8aff88;border-radius:16px;padding:6px 14px}
.uo-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.uo-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffe46a}
.uo-stage{position:relative;height:clamp(430px,calc(100svh - 140px),900px);border-radius:24px;overflow:hidden;background:#120c2c;border:3px solid #ffe46a;box-shadow:0 0 0 5px #2a1458,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.uo-stage>canvas:not(.uo-mini){position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.uo-layer{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.uo-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;will-change:transform;transition:opacity .25s,filter .25s}
.uo-pic{position:relative;width:40px;height:40px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px #0008;font-size:1.2rem}
.uo-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top}
.uo-tag.me .uo-pic{width:48px;height:48px;box-shadow:0 0 0 2px #fff,0 4px 14px #000a}
.uo-tag.me:after{content:'TU';margin-top:1px;padding:0 6px;border-radius:8px;background:#fff;color:#22104a;font:1000 .6rem system-ui;letter-spacing:.08em}
.uo-tag.dark{filter:brightness(.55) saturate(.7)}
.uo-plus{display:inline-block;vertical-align:middle;padding:3px 9px;border-radius:10px;background:linear-gradient(180deg,#ff8ae0,#c43fd6);border:2px solid #fff;color:#fff;font-size:.42em;font-style:normal;letter-spacing:.14em;transform:rotate(-6deg)}
.uo-tag.owl .uo-pic{border-color:#ffe46a;box-shadow:0 0 0 2px #ffe46a,0 0 16px #ffe46a99}
.uo-tag.owl:before{content:'🦉';position:absolute;top:-14px;right:-12px;font-size:1.2rem;filter:drop-shadow(0 2px 2px #000)}
.uo-tag.morph .uo-pic{animation:uo-morph .25s infinite alternate}
@keyframes uo-morph{from{transform:rotate(-14deg) scale(.95)}to{transform:rotate(14deg) scale(1.08)}}
.uo-tag.hid{opacity:0}
.uo-morphing .uo-pad{display:none}
.uo-owlpic{position:relative;display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#ffe46a 75%);border:3px solid #ffe46a;font-size:1.6rem;overflow:visible}
.uo-owlpic img{width:100%!important;height:100%!important;border-radius:50%;object-fit:contain;object-position:center top}
.uo-owlpic i{position:absolute;right:-12px;bottom:-6px;font-style:normal;font-size:1.6rem}
.uo-cast-plus div{width:130px}
.uo-score{padding:6px 12px!important;opacity:1!important;font-size:.78rem!important;border-color:#ffe46a!important}
.uo-tag.lit .uo-pic{box-shadow:0 0 0 3px #fff6b0,0 0 22px 6px #ffe46acc}
.uo-tag.caught{animation:uo-caught 1.6s ease-in forwards}
@keyframes uo-caught{0%{transform:var(--tr) scale(1)}15%{transform:var(--tr) scale(1.35) rotate(-12deg)}30%{transform:var(--tr) scale(1.2) rotate(12deg);filter:brightness(1.8)}100%{transform:var(--tr) translateY(-90px) scale(.2) rotate(540deg);opacity:0}}
.uo-mark{position:absolute;left:0;top:0;font:1000 1.9rem system-ui;color:#fff;-webkit-text-stroke:2px var(--ink,#000);text-shadow:0 3px 0 #0008;will-change:transform;display:none}
.uo-mark.on{display:block;animation:uo-bounce .45s cubic-bezier(.2,1.8,.4,1)}
@keyframes uo-bounce{from{scale:.2}to{scale:1}}
.uo-top{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none;z-index:4}
.uo-chip{display:flex;align-items:center;gap:4px;padding:2px 9px 2px 2px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 0 #0005,0 4px 12px #0006;color:#fff;font-weight:1000;text-shadow:0 1px 2px #0009;font-size:.88rem;transition:filter .3s,opacity .3s}
.uo-chip.me{outline:3px solid #fff;outline-offset:2px}
.uo-chip.out{filter:grayscale(1) brightness(.6);opacity:.75}
.uo-chip i{font-style:normal}
.uo-av{flex:none;width:26px;height:26px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem;position:relative}
.uo-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top}
.uo-timer{position:absolute;left:10px;top:46px;z-index:4;pointer-events:none;padding:3px 14px 4px;border-radius:14px;background:#120a2ad8;border:2px solid #ffe46a;box-shadow:0 4px 14px #0008;text-align:center}
.uo-timer b{display:block;font:1000 1.6rem ui-monospace,Menlo,monospace;color:#ffe46a;line-height:1.05}
.uo-timer small{display:block;font-size:.52rem;letter-spacing:.16em;opacity:.8;font-weight:900}
.uo-timer.hot{background:#c8203ad8;border-color:#fff;animation:uo-pulse .5s infinite alternate}.uo-timer.hot b{color:#fff}
@keyframes uo-pulse{to{transform:scale(1.07)}}
.uo-guards{position:absolute;right:10px;top:46px;z-index:4;display:flex;flex-direction:column;gap:4px;pointer-events:none;align-items:flex-end}
.uo-guards span{display:flex;align-items:center;gap:5px;padding:2px 9px 2px 3px;border-radius:999px;background:#120a2ac8;border:1px solid #ffffff38;font-size:.7rem;font-weight:900;opacity:.5}
.uo-guards span img{width:22px;height:22px}
.uo-guards span.on{opacity:1;border-color:var(--ink);box-shadow:0 0 10px var(--ink)}
.uo-guards span.next{opacity:.9;border-color:#fff;animation:uo-pulse .6s infinite alternate}
.uo-guards span b{color:var(--ink)}
.uo-danger{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,var(--ink,#ffb43a) 130%);transition:opacity .2s}
.uo-flash{position:absolute;inset:0;z-index:5;pointer-events:none;background:#fff;opacity:0}
.uo-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.uo-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #22104a;text-shadow:0 8px 0 #22104a,0 0 40px #ffe46a;animation:uo-beat .9s ease both}
.uo-count span.go{color:#ffe46a}
@keyframes uo-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.uo-banner{position:absolute;left:50%;top:clamp(120px,28%,230px);transform:translate(-50%,-50%);z-index:7;display:none;align-items:center;gap:10px;pointer-events:none;padding:8px 20px 8px 10px;border-radius:18px;font-weight:1000;font-size:clamp(1rem,2.6vw,1.55rem);max-width:92%;background:linear-gradient(180deg,#fff,#fff0b0);color:#22104a;box-shadow:0 10px 30px #0008;animation:uo-pop .35s cubic-bezier(.2,1.5,.4,1)}
.uo-banner img{width:58px;height:58px;flex:none}
.uo-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.uo-banner.bad{background:linear-gradient(180deg,#ffe6ea,#ff8a9a);color:#4a0a1a}
.uo-banner.guard{background:linear-gradient(180deg,#fffdf0,var(--ink,#ffe46a));color:#1a0c3a}
.uo-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
@keyframes uo-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.uo-intro{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:8;width:min(640px,95%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2a1c5af2,#0e0826f2);border:3px solid #ffe46a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:uo-rise .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes uo-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.uo-intro small{letter-spacing:.2em;font-weight:900;color:#ffe46a;font-size:.62rem}
.uo-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;font-style:italic;color:#fff;text-shadow:0 3px 0 #22104a}
.uo-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.uo-intro p b{color:#ffe46a}
.uo-cast{display:flex;justify-content:center;gap:6px;margin:8px 0 2px}
.uo-cast div{display:flex;flex-direction:column;align-items:center;width:96px;padding:4px 2px 6px;border-radius:14px;background:#ffffff12;border:2px solid var(--ink);opacity:0;animation:uo-rise2 .45s cubic-bezier(.2,1.4,.4,1) var(--d) both}
@keyframes uo-rise2{from{transform:translateY(20px);opacity:0}to{transform:none;opacity:1}}
.uo-cast img{width:58px;height:58px}
.uo-cast b{font-size:.7rem;line-height:1.1}.uo-cast em{font-style:normal;font-size:.68rem;color:var(--ink);font-weight:1000}
.uo-title{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:6;pointer-events:none;text-align:center;display:none}
.uo-title h2{margin:0;font-size:clamp(2.2rem,8vw,5rem);font-weight:1000;font-style:italic;line-height:.95;color:#fff;-webkit-text-stroke:3px #22104a;text-shadow:0 6px 0 #22104a,0 0 50px #8a7aff;animation:uo-beat 1.2s ease both}
.uo-title h2 em{font-style:inherit;color:#ffe46a}
.uo-title p{margin:8px 0 0;font-weight:900;letter-spacing:.14em;font-size:.8rem;color:#c9c0ff}
.uo-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff22 0 28%,#1a0c3a99 70%);border:2px solid #ffffff70;box-shadow:0 6px 18px #0007;touch-action:none}
.uo-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#ffe46a) 55%,#22104a);box-shadow:0 4px 12px #0008;pointer-events:none}
.uo-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#0e0826b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.uo-spect .uo-pad,.uo-spect .uo-help{display:none}
.uo-spectbar{position:absolute;z-index:6;left:12px;bottom:12px;display:none;align-items:center;gap:8px;padding:6px 8px 6px 14px;border-radius:999px;background:#0e0826d8;border:2px solid #ffffff50;font-weight:900;font-size:.8rem;white-space:nowrap}
.uo-spect .uo-spectbar{display:flex}
.uo-spectbar button{border:0;border-radius:999px;padding:5px 12px;font-weight:1000;background:#ffe46a;color:#22104a;cursor:pointer}
.uo-mini{position:absolute;z-index:5;right:10px;bottom:10px;width:clamp(120px,17vw,210px);aspect-ratio:25/19;border-radius:10px;border:2px solid #ffe46a;box-shadow:0 4px 16px #000a;background:#1a1238;opacity:.92;pointer-events:none;image-rendering:pixelated}
.uo-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:#120c2c}
.uo-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.uo-pad{opacity:.45}}
@media(pointer:coarse){.uo-help{display:none}}
@media(max-width:980px){.uo-head{display:none}.uo-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.uo-chip{font-size:.76rem;padding:2px 7px 2px 2px}.uo-chip .uo-av{width:22px;height:22px}.uo-pad{width:136px;height:136px;left:10px;bottom:14px}.uo-stick{width:54px;height:54px}.uo-cast div{width:62px}.uo-cast img{width:42px;height:42px}.uo-cast b{font-size:.6rem}.uo-guards span{font-size:.62rem}.uo-guards span i{display:none}.uo-pic{width:32px;height:32px}.uo-tag.me .uo-pic{width:40px;height:40px}}
@media(max-height:520px) and (orientation:landscape){.uo-head{display:none}.uo-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.uo-pad{width:124px;height:124px;left:12px;bottom:12px}.uo-intro{transform:translateX(-50%) scale(.76);transform-origin:50% 100%;bottom:2%}.uo-chip{font-size:.72rem}.uo-chip .uo-av{width:20px;height:20px}.uo-timer{top:38px}.uo-timer b{font-size:1.25rem}.uo-guards{top:38px}.uo-pic{width:30px;height:30px}.uo-tag.me .uo-pic{width:36px;height:36px}}
`;

// ---------------------------------------------------------------------------------------------
// Ritratto 2D dei Guardiani (per l'intro, gli annunci e l'HUD): gufo tondo con berretto e lanterna.
// ---------------------------------------------------------------------------------------------
const portraits = {};
export function guardPortrait(k, size = 128) {
  let key = k + ':' + size; if (portraits[key]) return portraits[key];
  let D = GUARDS[k], c = document.createElement('canvas'); c.width = c.height = size; let g = c.getContext('2d'), u = size / 100;
  g.scale(u, u);
  // alone della lanterna
  let halo = g.createRadialGradient(78, 70, 2, 78, 70, 30); halo.addColorStop(0, 'rgba(255,250,200,.9)'); halo.addColorStop(1, 'rgba(255,230,120,0)'); g.fillStyle = halo; g.fillRect(40, 30, 60, 70);
  // ciuffi
  g.fillStyle = D.body; for (let s of [-1, 1]) { g.beginPath(); g.moveTo(50 + s * 18, 28); g.lineTo(50 + s * 30, 10); g.lineTo(50 + s * 31, 32); g.fill() }
  // corpo
  let gr = g.createRadialGradient(42, 40, 6, 50, 56, 40); gr.addColorStop(0, '#ffffff55'); gr.addColorStop(.3, D.body); gr.addColorStop(1, '#1a0c3a'); g.fillStyle = gr;
  g.beginPath(); g.ellipse(50, 58, 33, 36, 0, 0, 7); g.fill();
  g.fillStyle = '#ffffffcc'; g.beginPath(); g.ellipse(50, 70, 20, 21, 0, 0, 7); g.fill();
  g.strokeStyle = D.body; g.lineWidth = 1.6; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(50, 62 + i * 8, 8, .3, Math.PI - .3); g.stroke() }
  // occhi
  for (let s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(50 + s * 13, 44, 12, 0, 7); g.fill(); g.strokeStyle = D.cap; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#1a0c3a'; g.beginPath(); g.arc(50 + s * 13 + 2, 45, 5.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(50 + s * 13 + 4, 43, 2, 0, 7); g.fill() }
  // becco
  g.fillStyle = '#ffb03a'; g.beginPath(); g.moveTo(45, 52); g.lineTo(55, 52); g.lineTo(50, 60); g.fill();
  // berretto da guardiano
  g.fillStyle = D.cap; g.beginPath(); g.moveTo(26, 30); g.quadraticCurveTo(50, 4, 74, 30); g.closePath(); g.fill();
  g.fillStyle = '#1a0c3a'; g.fillRect(24, 28, 52, 6); g.fillStyle = '#fff6c0'; g.beginPath(); g.arc(50, 20, 4, 0, 7); g.fill();
  // lanterna
  g.fillStyle = '#5a4a7a'; g.fillRect(72, 66, 14, 20); g.fillStyle = '#fff6c0'; g.fillRect(74, 69, 10, 13); g.fillStyle = D.cap; g.fillRect(70, 63, 18, 4); g.fillRect(70, 85, 18, 3);
  // ali
  g.fillStyle = D.body; g.beginPath(); g.ellipse(20, 64, 7, 15, .3, 0, 7); g.fill(); g.beginPath(); g.ellipse(80, 62, 7, 13, -.9, 0, 7); g.fill();
  return portraits[key] = c.toDataURL();
}

export function shadowDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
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
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? shadowSim(v.r, now, v.ctx.uid, v.pending) : shadowSim(v.r, now) }
function active(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && (!me.out || !!me.owl) && !v.sim?.end }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && active(v) }
function inkOf(v, id) { let i = ids(v.r).indexOf(id); return INKS[(i < 0 ? 0 : i) % INKS.length] }

function plusIntro(r, ctx) {
  let owl = shadowFirstOwl(r), ch = ctx.roster?.[r.players[owl]?.char], me = owl === ctx.uid, nm = esc(r.players[owl]?.name || 'Concorrente');
  return `<small>VERSIONE PLUS · 🌙 LABIRINTO DELLA LUNA</small><h2>🦉 L’ULTIMO NELL’OMBRA PLUS!</h2>
<div class="uo-cast uo-cast-plus"><div style="--ink:#ffe46a;--d:200ms"><span class="uo-owlpic">${ch?.img ? `<img src="${esc(ch.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}<i>🦉</i></span><b>${me ? 'TU' : nm}</b><em>IL GUFO</em></div></div>
<p>${me ? '<b>Sei tu il Gufo!</b> Esci dalla botola tra 5 secondi e tocca i Fuggitivi per trovarli.' : '<b>' + nm + '</b> è il Gufo: tra 5 secondi esce dalla botola. <b>Nasconditi!</b>'} Chi viene trovato <b>diventa gufo dopo 5 secondi</b> e aiuta a cercare. Il Gufo vince se trova tutti in 1:30.</p>`;
}
export function shadowView(r, ctx) {
  let m = r.mini;
  if (view && view.key === m.crownKey && view.stage.isConnected) { view.r = r; view.ctx = ctx; return }
  shadowDispose();
  if (!document.getElementById('uo-style')) { let st = document.createElement('style'); st.id = 'uo-style'; st.textContent = css; document.head.append(st) }
  let list = ids(r);
  ctx.app.innerHTML = `<section class="uo-wrap"><header class="uo-head"><div><small class="eyebrow">STAR PARTY · LABIRINTO DELLA LUNA</small><h1>L’Ultimo nell’Ombra${r.plus ? ' <span class="uo-plus">PLUS</span>' : ''}</h1><p>${r.plus ? 'Un concorrente è il <b>Gufo</b>: chi viene trovato diventa gufo dopo 5 secondi' : 'Nasconditi dai Guardiani con la torcia · <b>vince chi resta nascosto fino alla fine</b>'}</p></div><div class="uo-clock"><small>TEMPO</small><b id="uo-clock">00:00</b></div></header>
<div class="uo-stage" id="uo-stage">
<div class="uo-layer" id="uo-layer"></div><div class="uo-danger" id="uo-danger"></div><div class="uo-flash" id="uo-flash"></div>
<div class="uo-top" id="uo-top"></div><div class="uo-timer" id="uo-timer"><b>1:30</b><small>RESISTI</small></div><div class="uo-guards" id="uo-guards"></div>
<div class="uo-title" id="uo-title"><h2>L’Ultimo<br><em>nell’Ombra</em></h2><p>LABIRINTO DELLA LUNA</p></div>
<div class="uo-intro" id="uo-intro">${r.plus ? plusIntro(r, ctx) : `<small>STAR PARTY · MINIGIOCO · 🌙 LABIRINTO DELLA LUNA</small><h2>🔦 L’ULTIMO NELL’OMBRA!</h2>
<div class="uo-cast">${GUARDS.map((D, k) => `<div style="--ink:${D.ink};--d:${200 + k * 260}ms"><img src="${guardPortrait(k)}" alt=""><b>${esc(D.name)}</b><em>${fmtT(D.at * DT).replace(/^0:00$/, 'subito')}</em></div>`).join('')}</div>
<p>Siete tutti <b>Fuggitivi</b>. I Guardiani pattugliano il labirinto con la torcia: se ti illuminano ti inseguono, se ti raggiungono <b>sei preso</b>. Sfrutta angoli bui e passaggi alternativi: <b>resisti 1:30</b>!</p>`}</div>
<div class="uo-count" id="uo-count"></div><div class="uo-banner" id="uo-banner"></div>
<div class="uo-pad" id="uo-pad" role="application" aria-label="Movimento"><div class="uo-stick" id="uo-stick"></div></div>
<p class="uo-help">WASD o frecce per muoverti · resta fuori dai fasci di luce!</p>
<canvas class="uo-mini" id="uo-mini" aria-label="Mini-mappa"></canvas><div class="uo-spectbar"><span id="uo-spect-l">👀 Stai guardando</span><button type="button" id="uo-spect-b">Cambia ▶</button></div>
<div class="uo-fallback" id="uo-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div></section>`;
  let stage = ctx.app.querySelector('#uo-stage');
  let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, raf: 0, lastFrame: 0, time: 0, hudAt: 0, count: -1, outSeen: 0, spotSeen: 0, arrSeen: 0, endShown: false, recapShown: false, bot: /uobot/.test(location.hash), tags: new Map(), pawns: new Map(), gviews: [], watch: '', shake: 0, heartAt: 0, imgs: {} };
  if (v.bot || /uodbg/.test(location.hash)) window.__uoView = v;
  let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
  list.forEach(id => { let ch = ctx.roster?.[r.players[id]?.char]; v.imgs[id] = { src: ch?.img || '', alt: ch?.marbleImg || '', icon: ch?.icon || '★' } });
  stage.querySelector('#uo-pad').style.setProperty('--ink', inkOf(v, ctx.uid));
  if (!playing(v)) stage.classList.add('uo-spect');
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  bindPad({ pad: stage.querySelector('#uo-pad'), stick: stage.querySelector('#uo-stick'), on, tuning: { curve: 1.2 }, set: (x, y) => { v.padX = x; v.padY = y; sampleInput(v) }, onDown: () => unlockAudio(v) });
  on(window, 'keydown', e => {
    if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    if (KEYS[e.code]) { e.preventDefault(); v.keys.add(e.code); unlockAudio(v); sampleInput(v) }
  });
  on(window, 'keyup', e => { if (KEYS[e.code]) { v.keys.delete(e.code); sampleInput(v) } });
  on(window, 'blur', () => { v.keys.clear(); sampleInput(v) });
  on(stage, 'pointerdown', () => unlockAudio(v));
  on(stage, 'contextmenu', e => e.preventDefault());
  on(stage.querySelector('#uo-spect-b'), 'click', () => { let live = v.sim?.players.filter(p => !p.out || p.owl) || []; if (!live.length) return; let i = live.findIndex(p => p.id === v.watch); v.watch = live[(i + 1) % live.length].id });
  if (MOBILE) {
    const fit = () => requestAnimationFrame(() => { if (view !== v) return; let b = stage.getBoundingClientRect(); if (Math.abs(b.top) > 4) window.scrollTo({ top: Math.max(0, scrollY + b.top - 5), behavior: 'instant' }) });
    fit(); on(window, 'orientationchange', () => setTimeout(fit, 350));
  }
  ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('L’Ultimo nell’Ombra 3D non disponibile', e); stage.querySelector('#uo-fallback').style.display = 'grid' });
  let loop = ts => {
    if (view !== v) return;
    if (!stage.isConnected) { shadowDispose(); return }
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
  let mask = shadowMaskFor(x, z);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#uobot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && me.owl) { let c = { ...me, path: [...(v.botPath || [])], goal: v.botGoal ?? -1, plan: v.botPlan || 0, st: v.botSt || 'enter', t: v.botT || 0, tg: v.botTg || '', lx: v.botLx || 0, lz: v.botLz || 0 }; mask = owlBrain(v.sim, c, v.sim.tick + 1); v.botPath = c.path; v.botGoal = c.goal; v.botPlan = c.plan; v.botSt = c.st; v.botT = c.t; v.botTg = c.tg; v.botLx = c.lx; v.botLz = c.lz }
    else if (me && !me.out) { let c = { ...me, skill: 1, path: [...(v.botPath || [])], goal: v.botGoal ?? -1, plan: v.botPlan || 0, cmd: undefined }; mask = cpuCmd(v.r, v.sim, c, v.sim.tick + 1); v.botPath = c.path; v.botGoal = c.goal; v.botPlan = c.plan }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('L’Ultimo nell’Ombra: invio comandi', e) } }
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
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('shadow', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'arrive') { [0, .32].forEach(d => { tone('square', 660, 880, .14, .08, d); tone('square', 880, 660, .14, .08, d + .15) }); [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .16, .14, .7 + i * .08)); noise('bandpass', 300, 1200, .5, .12, 0, 1.4) }
  else if (kind === 'spot') { tone('square', 520, 1040, .09, .12); tone('square', 780, 1560, .12, .1, .08); tone('triangle', 1560, 1560, .2, .08, .18) }
  else if (kind === 'lost') { tone('sine', 700, 520, .16, .12); tone('sine', 560, 380, .22, .12, .16) }
  else if (kind === 'catch') { noise('highpass', 6000, 3000, .06, .5); tone('sine', 1800, 1800, .05, .2, .01); tone('square', 300, 120, .35, .16, .08); tone('triangle', 900, 200, .5, .14, .1) }
  else if (kind === 'heart') { tone('sine', 70, 45, .14, .5); tone('sine', 70, 45, .12, .35, .2) }
  else if (kind === 'step') { noise('bandpass', 900, 600, .05, .05, 0, 2) }
  else if (kind === 'win') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .22, .26, i * .09)) }
  else if (kind === 'whoosh') { noise('bandpass', 300, 2400, .6, .2, 0, 1.1) }
}

// ---------------------------------------------------------------------------------------------
// Scena 3D
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rndV = (() => { let s = 4242; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })();
const CAPS = ['#e0405a', '#3a7ae8', '#38b86a', '#f0a830', '#9a5ae0', '#e0405a', '#3a7ae8', '#38b86a'];
function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.stage.querySelector('#uo-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 1.75)); renderer.outputColorSpace = T.SRGBColorSpace;
  v.stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#0c0820'); scene.fog = new T.Fog('#0c0820', 20, 34); v.fog = scene.fog;
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .5;
  v.camera = new T.PerspectiveCamera(42, 1, .5, 400);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o };

  // Luce di luna: buio ma leggibile (atmosfera misteriosa, non horror).
  scene.add(new T.HemisphereLight('#9a96ff', '#2a1846', .6));
  let moon = new T.DirectionalLight('#aeb8ff', .32); moon.position.set(-20, 40, -14); scene.add(moon, moon.target);

  // Prato notturno intorno al labirinto.
  let gw = COLS * S + 70, gd = ROWS * S + 70;
  let grass = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#1f3a4a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = ['#244a58', '#1a3242', '#2a5262', '#1c4050'][i % 4]; g.fillRect(rndV() * w, rndV() * h, 2, 4 + rndV() * 5) } });
  grass.wrapS = grass.wrapT = T.RepeatWrapping; grass.repeat.set(gw / 8, gd / 8);
  add(new T.PlaneGeometry(gw, gd), new T.MeshStandardMaterial({ map: grass, roughness: 1 }), 0, -.02, 0).rotation.x = -Math.PI / 2;

  // Pavimento del labirinto: piastrelle a scacchi viola/indaco con stelline.
  let floorTex = canvasTex(T, COLS * 32, ROWS * 32, (g) => {
    g.fillStyle = '#1a1238'; g.fillRect(0, 0, COLS * 32, ROWS * 32);
    for (let r = 0; r < ROWS; r++)for (let c = 0; c < COLS; c++) {
      if (!open(c, r)) continue;
      let x = c * 32, y = r * 32, alt = (c + r) % 2;
      g.fillStyle = alt ? '#2c2462' : '#251e54'; g.fillRect(x, y, 32, 32);
      g.fillStyle = alt ? '#352b72' : '#2c2462'; g.fillRect(x + 3, y + 3, 26, 26);
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 3, y + 3, 26, 3);
      if (rndV() < .18) { g.fillStyle = 'rgba(255,240,170,.5)'; let sx = x + 8 + rndV() * 16, sy = y + 8 + rndV() * 16; g.beginPath(); for (let i = 0; i < 10; i++) { let a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 1.4 : 3.4; g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr) } g.fill() }
    }
    // botola dei Guardiani
    let hx = (HATCH[0] + .5) * 32, hy = (HATCH[1] + .5) * 32; g.fillStyle = '#2a1c50'; g.beginPath(); g.arc(hx, hy, 14, 0, 7); g.fill(); g.strokeStyle = '#ffe46a'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = '#ffe46a88'; g.lineWidth = 1.5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(i * Math.PI / 2 + .78) * 12, hy + Math.sin(i * Math.PI / 2 + .78) * 12); g.stroke() }
  });
  floorTex.anisotropy = 8;
  let floor = add(new T.PlaneGeometry(COLS * S, ROWS * S), new T.MeshStandardMaterial({ map: floorTex, roughness: .85 }), 0, 0, 0); floor.rotation.x = -Math.PI / 2;

  // Muri: blocchi di pietra blu con il "coperchio" colorato (zucchero) che si vede bene dall'alto.
  let walls = [];
  for (let r = 0; r < ROWS; r++)for (let c = 0; c < COLS; c++)if (!open(c, r)) walls.push([c, r]);
  // Cubi giganti: ogni cella di muro è un cubo colorato con lo spigolo chiaro (effetto smussato) e una stellina incisa.
  let wallTex = canvasTex(T, 128, 128, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
    let gr = g.createLinearGradient(0, 0, 128, 128); gr.addColorStop(0, '#f2f2f2'); gr.addColorStop(1, '#c8c8c8'); g.fillStyle = gr; g.fillRect(8, 8, 112, 112);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 118);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 125, 125);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); for (let i = 0; i < 10; i++) { let a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 9 : 22; g.lineTo(64 + Math.cos(a) * rr, 66 + Math.sin(a) * rr) } g.fill();
  });
  let wm = new T.InstancedMesh(new T.BoxGeometry(S * .98, WH, S * .98), new T.MeshStandardMaterial({ map: wallTex, roughness: .55, color: '#ffffff', emissive: '#ffffff', emissiveMap: wallTex, emissiveIntensity: .05 }), walls.length);
  let cm = new T.InstancedMesh(new T.BoxGeometry(S * .98, .02, S * .98), new T.MeshStandardMaterial({ color: '#ffffff' }), walls.length); cm.visible = false;
  let dm = new T.Object3D(), col = new T.Color();
  walls.forEach(([c, r], i) => {
    dm.position.set(WX(c + .5), WH / 2, WZ(r + .5)); dm.updateMatrix(); wm.setMatrixAt(i, dm.matrix);
    let q = (Math.imul(c + 7, 73856093) ^ Math.imul(r + 3, 19349663)) >>> 0;
    wm.setColorAt(i, col.set(CAPS[q % CAPS.length]));
  });
  scene.add(wm, cm);
  // Lanterne spente sugli angoli esterni e funghi luminosi nei vicoli ciechi (decorazione, luce tenue).
  let mushMat = new T.MeshStandardMaterial({ color: '#ff7ad0', emissive: '#ff4ab0', emissiveIntensity: 1.1 }), stemMat = new T.MeshStandardMaterial({ color: '#f4e6ff' });
  CELLS.filter(i => EXITS[i] === 1).forEach((i, n) => {
    let c = i % COLS, r = (i - c) / COLS, x = WX(c + .5) + (n % 2 ? .55 : -.55), z = WZ(r + .5) + .55;
    add(new T.CylinderGeometry(.07, .09, .3, 8), stemMat, x, .15, z); let cap = add(new T.SphereGeometry(.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mushMat, x, .28, z); cap.scale.y = .8;
    add(new T.CylinderGeometry(.05, .06, .2, 8), stemMat, x + .25, .1, z - .1); add(new T.SphereGeometry(.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mushMat, x + .25, .19, z - .1);
  });
  // Botola centrale: anello luminoso.
  v.hatch = add(new T.TorusGeometry(.95, .07, 8, 40), new T.MeshBasicMaterial({ color: '#ffe46a', toneMapped: false }), WX(HATCH[0] + .5), .05, WZ(HATCH[1] + .5)); v.hatch.rotation.x = Math.PI / 2;
  // Lucciole.
  let fl = MOBILE ? 50 : 90, fp = new Float32Array(fl * 3); v.flyBase = [];
  for (let i = 0; i < fl; i++) { let x = (rndV() - .5) * (COLS * S + 10), z = (rndV() - .5) * (ROWS * S + 10), y = 2 + rndV() * 3; fp.set([x, y, z], i * 3); v.flyBase.push([x, y, z, rndV() * 6]) }
  let fgeo = new T.BufferGeometry(); fgeo.setAttribute('position', new T.BufferAttribute(fp, 3));
  let flyTex = canvasTex(T, 32, 32, (g) => { let gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(.3, 'rgba(220,255,140,.8)'); gr.addColorStop(1, 'rgba(160,255,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32) });
  v.flies = new T.Points(fgeo, new T.PointsMaterial({ size: .55, map: flyTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
  v.flies.userData.spFxSkip = true; v.flies.frustumCulled = false; scene.add(v.flies);

  // Fasci delle torce: ventaglio calcolato sui muri (pavimento) + velo più tenue a mezz'altezza.
  let N = MOBILE ? 34 : 48;
  v.beamN = N;
  let defs = v.r.plus ? ids(v.r).map(id => owlDef(v, id)) : GUARDS;
  for (let k = 0; k < defs.length; k++) {
    let mk = (y, alpha) => {
      let geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array((N + 2) * 3), 3)); geo.setAttribute('color', new T.BufferAttribute(new Float32Array((N + 2) * 3), 3));
      let idx = []; for (let i = 0; i < N; i++) idx.push(0, i + 1, i + 2); geo.setIndex(idx);
      let mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: alpha, side: T.DoubleSide, fog: false }));
      mesh.position.y = y; mesh.frustumCulled = false; mesh.userData.spFxSkip = true; mesh.visible = false; mesh.renderOrder = 3; scene.add(mesh); return mesh;
    };
    let gview = { beam: mk(.06, 1), haze: mk(1.1, .22), model: makeGuard(v, T, defs[k]), D: defs[k], x: 0, z: 0, fx: 0, fz: 1, y: -3, hop: 0, phase: 0, light: null };
    let sp = new T.SpotLight(new T.Color(...defs[k].beam), 0, R_SEE * S * 1.15, .62, .55, 1); sp.position.set(0, 1.2, 0); scene.add(sp, sp.target); gview.light = sp;
    v.gviews.push(gview);
    let mark = document.createElement('div'); mark.className = 'uo-mark'; mark.style.setProperty('--ink', defs[k].ink); v.stage.querySelector('#uo-layer').append(mark); gview.mark = mark;
  }
  // Fuggitivi: pedina incappucciata del colore del giocatore + ritratto del personaggio sopra.
  for (let id of ids(v.r)) makePawn(v, T, id);
  // Particelle (stelline della cattura).
  v.pfx = { mesh: new T.InstancedMesh(new T.OctahedronGeometry(.16, 0), new T.MeshBasicMaterial({ toneMapped: false }), 240), list: [] };
  v.pfx.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); v.pfx.mesh.count = 0; v.pfx.mesh.frustumCulled = false; v.pfx.mesh.userData.spFxSkip = true; scene.add(v.pfx.mesh);
  v.dm = dm; v.col = col; v.tmp = new T.Vector3(); v.camPos = null; v.look = new T.Vector3(); v.size = { w: 0, h: 0 };
  v.ready = true;
  import('./three-assets.js?v=3').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, 'night', 0.25) } }).catch(e => console.warn('Ultimo nell\'Ombra: rilievo non caricato', e));
}

// Plus: il gufo di un concorrente ha i colori del concorrente.
function owlDef(v, id) {
  let ink = inkOf(v, id), c = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16) / 255), dk = c.map(x => Math.round(x * 150).toString(16).padStart(2, '0')).join('');
  return { key: id, name: v.r.players[id]?.name || 'Gufo', ink, body: '#' + dk, cap: ink, beam: c.map(x => .55 + x * .45), chase: OWL_SPEED };
}
function makeGuard(v, T, D) {
  let g = new T.Group(), rig = new T.Group(); g.add(rig); g.scale.setScalar(1.3);
  let body = new T.MeshStandardMaterial({ color: D.body, roughness: .55 }), belly = new T.MeshStandardMaterial({ color: '#f4ecff', roughness: .7 }), cap = new T.MeshStandardMaterial({ color: D.cap, roughness: .45, emissive: D.cap, emissiveIntensity: .25 }), dark = new T.MeshStandardMaterial({ color: '#1a0c3a', roughness: .6 }), white = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .45, roughness: .3 }), beak = new T.MeshStandardMaterial({ color: '#ffb03a', roughness: .5 });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o };
  let b = part(new T.SphereGeometry(.72, 22, 16), body, 0, .85, 0); b.scale.set(1, 1.08, .92);
  let bl = part(new T.SphereGeometry(.5, 18, 12), belly, 0, .72, .32); bl.scale.set(1, 1.1, .6);
  for (let s of [-1, 1]) {
    let e = part(new T.SphereGeometry(.24, 16, 12), white, s * .27, 1.18, .5); e.scale.z = .6;
    let p = part(new T.SphereGeometry(.11, 12, 8), dark, s * .27, 1.17, .63); p.scale.z = .5;
    let t = part(new T.ConeGeometry(.16, .42, 8), body, s * .42, 1.72, 0); t.rotation.z = -s * .45;
    let w = part(new T.SphereGeometry(.3, 12, 10), body, s * .72, .82, -.02); w.scale.set(.4, 1, .75); w.rotation.z = s * .3;
    part(new T.SphereGeometry(.12, 10, 8), beak, s * .22, .1, .16).scale.set(1.2, .5, 1.5);
  }
  let bk = part(new T.ConeGeometry(.1, .24, 8), beak, 0, 1.02, .62); bk.rotation.x = Math.PI / 2 + .4;
  // berretto da guardiano con visiera e stemma
  part(new T.CylinderGeometry(.5, .56, .28, 22), cap, 0, 1.62, 0);
  let vis = part(new T.CylinderGeometry(.5, .5, .05, 22, 1, false, -Math.PI / 2, Math.PI), dark, 0, 1.5, .1); vis.scale.z = 1.3;
  part(new T.SphereGeometry(.09, 10, 8), new T.MeshStandardMaterial({ color: '#fff6c0', emissive: '#ffe46a', emissiveIntensity: .8 }), 0, 1.64, .5);
  // torcia/lanterna tenuta davanti
  let lamp = new T.Group(); lamp.position.set(.42, .95, .62); rig.add(lamp);
  let tube = part(new T.CylinderGeometry(.13, .1, .46, 14), new T.MeshStandardMaterial({ color: '#5a4a7a', metalness: .4, roughness: .4 }), 0, 0, 0, lamp); tube.rotation.x = Math.PI / 2;
  let lens = part(new T.CircleGeometry(.13, 18), new T.MeshBasicMaterial({ color: new T.Color(...D.beam).multiplyScalar(1.8), toneMapped: false }), 0, 0, .24, lamp);
  let glow = part(new T.SphereGeometry(.2, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(...D.beam), transparent: true, opacity: .45, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 0, .3, lamp); glow.userData.spFxSkip = true;
  g.visible = false; v.scene.add(g);
  return { g, rig, lamp, lens };
}

function makePawn(v, T, id) {
  let color = new T.Color(inkOf(v, id)), g = new T.Group(), rig = new T.Group(); g.add(rig);
  let cloak = new T.MeshStandardMaterial({ color, roughness: .55 }), skin = new T.MeshStandardMaterial({ color: '#ffe0c4', roughness: .6 });
  let body = new T.Mesh(new T.ConeGeometry(.5, 1.05, 18), cloak); body.position.y = .55; rig.add(body);
  let head = new T.Mesh(new T.SphereGeometry(.3, 16, 12), skin); head.position.y = 1.18; rig.add(head);
  let hood = new T.Mesh(new T.SphereGeometry(.34, 16, 10, 0, Math.PI * 2, 0, Math.PI * .55), cloak); hood.position.y = 1.2; hood.rotation.x = -.35; rig.add(hood);
  let ring = new T.Mesh(new T.RingGeometry(.5, .68, 28), new T.MeshBasicMaterial({ color, transparent: true, opacity: .85, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
  // piccolo alone: ognuno vede un po' attorno a sé, il proprio un po' di più
  let mine = id === v.ctx.uid;
  let halo = new T.Mesh(new T.CircleGeometry(mine ? 2.6 : 1.3, 32), new T.MeshBasicMaterial({ map: haloTex(T), color: mine ? '#9a90ff' : color, transparent: true, opacity: mine ? .55 : .3, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = .04; halo.userData.spFxSkip = true; g.add(halo);
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { r: .3, hide: [hood] });
  v.scene.add(g);
  let tag = document.createElement('div'); tag.className = 'uo-tag' + (mine ? ' me' : ''); tag.style.setProperty('--ink', inkOf(v, id));
  let pic = document.createElement('div'); pic.className = 'uo-pic'; pic.textContent = v.imgs[id]?.icon || '★';
  let a = v.imgs[id]; if (a?.src) { let im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (a.alt && im.src !== a.alt) im.src = a.alt; else im.remove() }; im.src = a.src; pic.append(im) }
  tag.append(pic); v.stage.querySelector('#uo-layer').append(tag);
  v.pawns.set(id, { g, rig, ring, halo, tag, x: 0, z: 0, init: false, walk: 0, yaw: 0, gone: false });
}
let haloT = null;
function haloTex(T) { if (haloT) return haloT; haloT = canvasTex(T, 64, 64, g => { let gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64) }); return haloT }

// Raggio della torcia sulla griglia (DDA): distanza fino al primo muro, al massimo `max`.
function castRay(x, z, dx, dz, max) {
  let c = Math.floor(x), r = Math.floor(z), sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  let tdx = dx ? Math.abs(1 / dx) : 1e9, tdz = dz ? Math.abs(1 / dz) : 1e9;
  let tx = dx ? ((dx > 0 ? c + 1 - x : x - c) * tdx) : 1e9, tz = dz ? ((dz > 0 ? r + 1 - z : z - r) * tdz) : 1e9, t = 0;
  for (let i = 0; i < 60; i++) {
    if (tx < tz) { t = tx; tx += tdx; c += sx } else { t = tz; tz += tdz; r += sz }
    if (t >= max) return max;
    if (!open(c, r)) return t;
  }
  return max;
}
function updateBeam(v, gv, k, on, k2) {
  let D = gv.D || GUARDS[k];
  for (let [mesh, mul] of [[gv.beam, 1], [gv.haze, 1]]) {
    mesh.visible = on; if (!on) continue;
    let pos = mesh.geometry.attributes.position, colA = mesh.geometry.attributes.color, N = v.beamN, half = Math.acos(COS_SEE) * 1.04, base = Math.atan2(gv.fz, gv.fx);
    let ox = gv.x + gv.fx * .25, oz = gv.z + gv.fz * .25, R = R_SEE * (mesh === gv.haze ? .8 : 1);
    pos.setXYZ(0, WX(ox), 0, WZ(oz)); let c0 = k2 * (mesh === gv.haze ? .5 : 1.3); colA.setXYZ(0, D.beam[0] * c0, D.beam[1] * c0, D.beam[2] * c0);
    for (let i = 0; i <= N; i++) {
      let a = base - half + 2 * half * i / N, dx = Math.cos(a), dz = Math.sin(a), d = castRay(ox, oz, dx, dz, R);
      let edge = 1 - Math.pow(Math.abs(i / N * 2 - 1), 3), fall = (1 - d / R * .7) * edge * k2 * (mesh === gv.haze ? .5 : 1.1);
      pos.setXYZ(i + 1, WX(ox + dx * d), 0, WZ(oz + dz * d)); colA.setXYZ(i + 1, D.beam[0] * fall, D.beam[1] * fall, D.beam[2] * fall);
    }
    pos.needsUpdate = true; colA.needsUpdate = true; mesh.geometry.computeBoundingSphere();
  }
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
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
  // Fuggitivi
  let plus = s.plus, eyeP0 = plus ? viewTarget(v, s) : null, eyeOwl = !!(eyeP0 && (eyeP0.owl || eyeP0.out));
  for (let p of s.players) {
    let pv = v.pawns.get(p.id); if (!pv) continue;
    if (plus) { plusPawn(v, s, p, pv, alpha, dt, eyeP0, eyeOwl, now); continue }
    let tx = p.out ? p.x : p.x + p.vx * alpha * H, tz = p.out ? p.z : p.z + p.vz * alpha * H;
    if (!pv.init || Math.abs(tx - pv.x) + Math.abs(tz - pv.z) > 2.5) { pv.x = tx; pv.z = tz; pv.init = true }
    let kk = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .08)); pv.x += (tx - pv.x) * kk; pv.z += (tz - pv.z) * kk;
    let moving = !p.out && Math.abs(p.vx) + Math.abs(p.vz) > .3; pv.walk = moving ? pv.walk + dt * 14 : pv.walk * .9;
    if (moving) { let yaw = Math.atan2(p.fx, p.fz), d = ((yaw - pv.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; pv.yaw += d * Math.min(1, dt * 12) }
    let outT = p.out ? (s.tick - p.out) * DT / 1000 : -1;
    pv.g.visible = !(p.out && outT > 1.4);
    pv.g.position.set(WX(pv.x), 0, WZ(pv.z)); pv.rig.rotation.y = pv.yaw; pv.rig.position.y = Math.abs(Math.sin(pv.walk)) * .12; pv.rig.rotation.z = Math.sin(pv.walk) * .08;
    if (p.out) { let k3 = clamp(outT / 1.4, 0, 1); pv.rig.position.y = k3 * 3; pv.rig.rotation.y += outT * 12; pv.g.scale.setScalar(1 - k3 * .8) }
    pv.halo.visible = !p.out;
  }
  // Guardiani (visti dagli occhi di chi segue la telecamera)
  let nearest = 99, nearInk = '#ffb43a', eyeP = viewTarget(v, s), eye = eyeP && now >= m.startsAt ? { x: v.pawns.get(eyeP.id)?.x ?? eyeP.x, z: v.pawns.get(eyeP.id)?.z ?? eyeP.z } : null;
  let GL = plus ? s.players.map(p => { let st0 = p.owlAt - ENTER_T, pv = v.pawns.get(p.id); if (!(p.owl || p.out) || s.tick < st0) return { st: 'off' }; return { x: pv?.x ?? p.x, z: pv?.z ?? p.z, fx: p.fx, fz: p.fz, st: s.tick < p.owlAt ? 'enter' : p.cpuOwl && ['chase', 'search', 'hunt'].includes(p.st) ? p.st : 'patrol', t: st0, moving: Math.abs(p.vx) + Math.abs(p.vz) > .3 ? 2 : 0, pid: p.id } }) : s.guards;
  GL.forEach((G, k) => {
    let gv = v.gviews[k]; if (!gv) return;
    let off = G.st === 'off', model = gv.model;
    model.g.visible = !off; gv.light.intensity = 0;
    if (off) { updateBeam(v, gv, k, false); gv.mark.classList.remove('on'); return }
    let kk = 1 - Math.exp(-dt / .06);
    if (!gv.init || Math.abs(G.x - gv.x) + Math.abs(G.z - gv.z) > 3) { gv.x = G.x; gv.z = G.z; gv.fx = G.fx; gv.fz = G.fz; gv.init = true }
    gv.x += (G.x - gv.x) * kk; gv.z += (G.z - gv.z) * kk;
    let fk = 1 - Math.exp(-dt / .05); gv.fx += (G.fx - gv.fx) * fk; gv.fz += (G.fz - gv.fz) * fk; let fl = Math.hypot(gv.fx, gv.fz) || 1; gv.fx /= fl; gv.fz /= fl;
    let entering = G.st === 'enter', et = entering ? (s.tick - G.t + alpha) / ENTER_T : 1;
    let y = entering ? lerp(-2.2, 0, clamp(et * 1.6, 0, 1)) + Math.sin(clamp(et, 0, 1) * Math.PI) * .9 : 0;
    if (G.st === 'catch') y = Math.abs(Math.sin((s.tick - G.t) * DT / 1000 * 9)) * .7;
    gv.phase += dt * (G.moving === 2 ? 15 : G.moving ? 10 : 2);
    model.g.position.set(WX(gv.x), y + (G.moving ? Math.abs(Math.sin(gv.phase)) * .1 : 0), WZ(gv.z));
    model.g.rotation.y = Math.atan2(gv.fx, gv.fz) + (G.st === 'catch' ? (s.tick - G.t) * .3 : 0);
    model.rig.rotation.z = G.moving ? Math.sin(gv.phase) * .1 : Math.sin(v.time * 2 + k) * .04;
    let lightOn = !entering || et > .5, k2 = entering ? clamp((et - .5) * 2, 0, 1) : G.st === 'catch' ? .6 + .4 * Math.sin(v.time * 30) : 1;
    // Dentro il labirinto non si sa dove sono i Guardiani: il gufo si vede solo da vicino (o in vista diretta),
    // la luce della torcia si intravede quando si avvicina.
    let ed = eye ? Math.hypot(gv.x - eye.x, gv.z - eye.z) : 0, seen = !eye || eyeOwl || ed < 2.6 || (ed < 7.5 && los(eye.x, eye.z, gv.x, gv.z));
    gv.vis = lerp(gv.vis ?? 0, seen ? 1 : 0, 1 - Math.exp(-dt / .12));
    model.g.visible = gv.vis > .05; model.g.scale.setScalar(1.25 * (.6 + .4 * gv.vis));
    let fade = eye && !(eyeOwl && G.pid === eyeP0?.id) ? clamp(1 - (ed - 7) / 6, 0, 1) : 1;
    updateBeam(v, gv, k, lightOn && fade > .01, k2 * fade * (G.st === 'chase' ? 1.25 : 1));
    gv.light.position.set(WX(gv.x + gv.fx * .3), 1.2, WZ(gv.z + gv.fz * .3)); gv.light.target.position.set(WX(gv.x + gv.fx * 3), 0, WZ(gv.z + gv.fz * 3)); gv.light.intensity = lightOn ? 90 * k2 * fade : 0;
    // "!" quando insegue, "?" quando cerca chi ha perso (solo se il gufo si vede)
    let mk = gv.vis > .5 ? G.st === 'chase' ? '!' : G.st === 'search' || G.st === 'hunt' ? '?' : '' : '';
    if (gv.mark.textContent !== mk) { gv.mark.textContent = mk; gv.mark.classList.toggle('on', !!mk); if (mk) { gv.mark.classList.remove('on'); void gv.mark.offsetWidth; gv.mark.classList.add('on') } }
    if (mk) { v.tmp.set(WX(gv.x), 3.4, WZ(gv.z)).project(v.camera); gv.mark.style.transform = `translate(${(v.tmp.x * .5 + .5) * w - 10}px,${(-v.tmp.y * .5 + .5) * h - 34}px)` }
    if (me && !me.out && !me.owl && !entering && gv.vis > .5) { let d = Math.hypot(G.x - me.x, G.z - me.z); if (d < nearest) { nearest = d; nearInk = gv.D.ink } }
  });
  v.hatch.material.color.setHSL(.13, 1, .55 + .15 * Math.sin(v.time * 4));
  // Lucciole
  let fp = v.flies.geometry.attributes.position; v.flyBase.forEach(([x, y, z, ph], i) => fp.setXYZ(i, x + Math.sin(v.time * .5 + ph) * 1.4, y + Math.sin(v.time * 1.3 + ph * 2) * .4, z + Math.cos(v.time * .4 + ph) * 1.4)); fp.needsUpdate = true;
  // Effetto di vicinanza: bordo che pulsa del colore del Guardiano e battito del cuore.
  let dz = v.stage.querySelector('#uo-danger'), dk = now >= m.startsAt && !s.end && nearest < 4 ? clamp((4 - nearest) / 3, 0, 1) : 0;
  if (dk > 0) { dz.style.setProperty('--ink', nearInk); dz.style.opacity = (dk * (.55 + .45 * Math.sin(v.time * (6 + dk * 8)))).toFixed(2); if (v.time - v.heartAt > 1.1 - dk * .6) { v.heartAt = v.time; sfx(v, 'heart', .4 + dk * .6) } } else if (dz.style.opacity !== '0') dz.style.opacity = '0';
  updateParticles(v, dt);
  camera(v, s, me, now, dt, w, h);
  if (now - (v.miniAt || 0) > 90) { v.miniAt = now; miniMap(v, s) }
  // ritratti sopra i Fuggitivi
  for (let p of s.players) {
    let pv = v.pawns.get(p.id); if (!pv) continue;
    if (plus) { let owlish = p.owl || (p.out && s.tick >= p.owlAt - ENTER_T), gv = v.gviews[p.i], hide = owlish ? (gv?.vis ?? 1) < .4 : (pv.vis ?? 1) < .4; v.tmp.set(WX(owlish && gv ? gv.x : pv.x), owlish ? 3.1 : 2.4, WZ(owlish && gv ? gv.z : pv.z)).project(v.camera); pv.tag.style.transform = `translate(${(v.tmp.x * .5 + .5) * w}px,${(-v.tmp.y * .5 + .5) * h}px) translate(-50%,-100%)`; pv.tag.classList.toggle('owl', !!owlish); pv.tag.classList.toggle('morph', !!(p.out && !p.owl)); pv.tag.classList.toggle('hid', hide); pv.tag.classList.toggle('lit', !!p.lit && !owlish && !p.out); pv.tag.classList.toggle('dark', !owlish && !p.out && !p.lit && p.id !== v.ctx.uid); continue }
    let tag = pv.tag, outT = p.out ? (s.tick - p.out) * DT / 1000 : -1;
    if (p.out && outT > 1.7) { if (tag.style.display !== 'none') tag.style.display = 'none'; continue }
    v.tmp.set(WX(pv.x), 2.4, WZ(pv.z)).project(v.camera);
    let tr = `translate(${(v.tmp.x * .5 + .5) * w}px,${(-v.tmp.y * .5 + .5) * h}px) translate(-50%,-100%)`;
    if (p.out) { tag.style.setProperty('--tr', tr); if (!tag.classList.contains('caught')) tag.classList.add('caught') } else tag.style.transform = tr;
    tag.classList.toggle('lit', !!p.lit && !p.out); tag.classList.toggle('dark', !p.lit && !p.out && p.id !== v.ctx.uid);
  }
  v.renderer.render(v.scene, v.camera);
}

function viewTarget(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && (!me.out || s.plus)) return me;
  let live = s.players.filter(p => !p.out || (s.plus && p.owl)); if (!live.find(p => p.id === v.watch)) v.watch = live[0]?.id || '';
  return live.find(p => p.id === v.watch) || null;
}
// Telecamera dentro il labirinto: bassa e vicina, alle spalle (da sud) del personaggio seguito.
function camera(v, s, me, now, dt, w, h) {
  let m = v.r.mini, cam = v.camera, asp = w / Math.max(1, h), tf = Math.tan(cam.fov * Math.PI / 360);
  let mw = COLS * S + 3, md = ROWS * S + 3;
  let dAll = Math.max((md + 4) / 2 / tf, mw / 2 / (tf * asp)) * 1.05;
  let target = viewTarget(v, s);
  if (target && !(me && (!me.out || v.sim?.plus))) { let lb = v.stage.querySelector('#uo-spect-l'); if (lb) { let t = '👀 Guardi ' + (v.r.players[target.id]?.name || 'Concorrente'); if (lb.textContent !== t) lb.textContent = t } }
  let intro = now < m.startsAt, tau = (now - (m.tourAt || now)) / 1000;
  if (intro && m.startsAt - now > 2600 || !target) {
    // giro d'ingresso (e fine partita senza superstiti): il labirinto dall'alto
    let k = clamp(tau / 6.5, 0, 1), e = 1 - Math.pow(1 - k, 3), ang = target ? -1.9 + e * 1.9 : 0, d = target ? lerp(dAll * 1.35, dAll, e) : dAll, tl = target ? lerp(.9, .34, e) : .34;
    let px = Math.sin(ang) * d * Math.sin(tl), pz = Math.cos(ang) * d * Math.sin(tl), py = d * Math.cos(tl);
    cam.position.set(px, py, pz); cam.lookAt(0, 0, 0); v.camPos = null; v.fog.near = 400; v.fog.far = 500; return;
  }
  let pv = v.pawns.get(target.id), tx = WX(pv?.x ?? target.x), tz = WZ(pv?.z ?? target.z);
  let dist = clamp(Math.max(4 * S / (tf * asp), 3 * S / tf), 10, 22), tilt = .62;
  let py = dist * Math.cos(tilt), pz = tz + dist * Math.sin(tilt), px = tx;
  let look = v.look;
  if (!v.camPos) { v.camPos = new v.T.Vector3(px, py, pz); look.set(tx, 0, tz) }
  let kk = 1 - Math.exp(-dt / (intro ? .5 : .12)); v.camPos.x += (px - v.camPos.x) * kk; v.camPos.y += (py - v.camPos.y) * kk; v.camPos.z += (pz - v.camPos.z) * kk;
  look.x += (tx - look.x) * kk; look.z += (tz - look.z) * kk;
  // il buio: oltre qualche cubo tutto sfuma nella notte
  let fn = dist * .8, ff = dist + 9; v.fog.near += (fn - v.fog.near) * kk; v.fog.far += (ff - v.fog.far) * kk;
  v.shake = Math.max(0, v.shake - dt * 2);
  cam.position.set(v.camPos.x + (Math.random() - .5) * v.shake, v.camPos.y, v.camPos.z + (Math.random() - .5) * v.shake); cam.lookAt(look.x, 0, look.z);
}

// Mini-mappa dall'alto: muri, botola, tu e gli altri Fuggitivi. I Guardiani non ci sono.
function miniMap(v, s) {
  let c = v.stage.querySelector('#uo-mini'); if (!c) return;
  let k = 6, W = COLS * k, H = ROWS * k, g = c.getContext('2d');
  if (c.width !== W * 2) { c.width = W * 2; c.height = H * 2 }
  if (!v.miniBg) {
    let b = document.createElement('canvas'); b.width = W * 2; b.height = H * 2; let q = b.getContext('2d'); q.scale(2, 2);
    q.fillStyle = '#1a1238'; q.fillRect(0, 0, W, H);
    for (let r = 0; r < ROWS; r++)for (let cc = 0; cc < COLS; cc++) { let hsh = (Math.imul(cc + 7, 73856093) ^ Math.imul(r + 3, 19349663)) >>> 0; q.fillStyle = open(cc, r) ? '#2a2258' : CAPS[hsh % CAPS.length]; q.fillRect(cc * k + (open(cc, r) ? 0 : .5), r * k + (open(cc, r) ? 0 : .5), open(cc, r) ? k : k - 1, open(cc, r) ? k : k - 1) }
    q.strokeStyle = '#ffe46a'; q.lineWidth = 1; q.beginPath(); q.arc((HATCH[0] + .5) * k, (HATCH[1] + .5) * k, k * .4, 0, 7); q.stroke();
    v.miniBg = b;
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(v.miniBg, 0, 0); g.setTransform(2, 0, 0, 2, 0, 0);
  let eye = s.plus ? viewTarget(v, s) : null, eyeOwl = !!(eye && (eye.owl || eye.out));
  for (let p of s.players) {
    // Plus: chi è gufo vede solo i gufi, i Fuggitivi vedono solo i Fuggitivi.
    if (s.plus) { let owlish = !!(p.owl || p.out); if (p.id !== eye?.id && (owlish !== eyeOwl || (p.out && !p.owl))) continue } else if (p.out) continue;
    let pv = v.pawns.get(p.id), x = (pv?.x ?? p.x) * k, z = (pv?.z ?? p.z) * k, mine = p.id === v.ctx.uid;
    if (mine) { g.fillStyle = 'rgba(255,255,255,' + (.25 + .2 * Math.sin(v.time * 6)) + ')'; g.beginPath(); g.arc(x, z, k * 1.3, 0, 7); g.fill() }
    g.fillStyle = inkOf(v, p.id); g.strokeStyle = '#fff'; g.lineWidth = mine ? 1.6 : 1; g.beginPath(); g.arc(x, z, mine ? k * .62 : k * .48, 0, 7); g.fill(); g.stroke();
  }
}

function burst(v, x, y, z, n, color, speed, up, life) {
  let L = v.pfx?.list; if (!L) return; for (let i = 0; i < n && L.length < 230; i++) { let a = Math.random() * 6.283, sp = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * sp, vy: up * (.5 + Math.random()), vz: Math.sin(a) * sp, life, max: life, size: .6 + Math.random() * .8, color }) }
}
function updateParticles(v, dt) {
  let { mesh, list } = v.pfx, dm = v.dm, col = v.col, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, Math.max(.1, p.y), p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(p.life * 5, p.life * 3, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function events(v, s, me, now) {
  if (s.plus) return eventsPlus(v, s, me, now);
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', m = v.r.mini;
  if (now < m.startsAt) { v.arrSeen = 0; return }
  // arrivo dei Guardiani
  for (let a of s.arrivals.slice(v.arrSeen)) {
    if (s.tick - a.t < 40) {
      let D = GUARDS[a.k], left = Math.ceil((TICKS - a.t) * DT / 1000);
      sfx(v, 'arrive');
      banner(v, '🔦 Arriva il ' + ORD[a.k] + ' Guardiano: ' + D.name + '!', a.k === 0 ? 'Nasconditi subito!' : 'Ora sono ' + (a.k + 1) + ' · mancano ' + fmtT(left * 1000), 2300, 'guard', guardPortrait(a.k), D.ink);
      let gv = v.gviews[a.k]; if (gv && v.ready) burst(v, WX(HATCH[0] + .5), .5, WZ(HATCH[1] + .5), 26, D.ink, 5, 6, 1.1);
      flash(v, .18);
    }
  }
  v.arrSeen = s.arrivals.length;
  // Caccia finale
  if (s.tick >= FURY && !v.furySeen) { v.furySeen = 1; if (s.tick - FURY < 40) { sfx(v, 'arrive'); banner(v, '🚨 Caccia finale!', 'I Guardiani accelerano e si chiamano via radio da lontano · mancano ' + fmtT((TICKS - FURY) * DT), 2600, 'guard', guardPortrait(4), GUARDS[4].ink); flash(v, .25) } }
  if (s.tick < FURY) v.furySeen = 0;
  // avvistamenti
  for (let q of s.spots.slice(v.spotSeen)) if (s.tick - q.t < 12) { if (q.id === ctx.uid) { sfx(v, 'spot', 1); banner(v, '❗ ' + GUARDS[q.g].name + ' ti ha visto!', 'Scappa e sparisci dalla sua vista!', 1500, 'bad', guardPortrait(q.g), GUARDS[q.g].ink) } else sfx(v, 'spot', .35) }
  v.spotSeen = s.spots.length;
  // catture
  if (s.outs.length > v.outSeen) {
    for (let q of s.outs.slice(v.outSeen)) if (s.tick - q.t < 40) {
      sfx(v, 'catch', q.id === ctx.uid ? 1 : .6); flash(v, q.id === ctx.uid ? .9 : .45);
      burst(v, WX(q.x), 1.2, WZ(q.z), 34, '#fff6b0', 6, 7, 1.2); burst(v, WX(q.x), 1.2, WZ(q.z), 18, GUARDS[q.by].ink, 4, 9, 1.4);
      let live = s.players.filter(p => !p.out).length;
      if (q.id === ctx.uid) { v.shake = 1.2; banner(v, '📸 Sei stato catturato!', 'Ti ha preso ' + GUARDS[q.by].name + ' · ora guardi la partita', 2600, 'bad', guardPortrait(q.by), GUARDS[q.by].ink) }
      else if (!s.end) banner(v, '📸 ' + name(q.id) + ' è stato catturato!', GUARDS[q.by].name + ' · restano ' + live, 1500, '', guardPortrait(q.by), GUARDS[q.by].ink);
    }
    v.outSeen = s.outs.length;
  }
  if (s.end && !v.endShown) {
    v.endShown = true; let live = s.players.filter(p => !p.out);
    if (live.length) { let mine = live.some(p => p.id === ctx.uid); banner(v, mine ? '🌙 Sei rimasto nell’ombra!' : '⏰ Tempo scaduto!', 'Sopravvissuti: ' + live.map(p => name(p.id)).join(', '), 3000, 'good'); sfx(v, 'win') }
    else banner(v, '🔦 Tutti catturati!', 'I Guardiani hanno vinto questa notte', 2800, 'bad');
  }
}
// Plus: gufo estratto, risveglio, avvistamenti, trovati, trasformazioni e finale.
function eventsPlus(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', m = v.r.mini, first = s.players.find(p => p.first), owlPic = id => v.imgs[id]?.src || '', ink = id => inkOf(v, id);
  if (now < m.startsAt) return;
  if (!v.once) v.once = new Set();
  if (s.tick < OWL_WAKE && !v.once.has('who')) { v.once.add('who'); if (first?.id === ctx.uid) banner(v, '🦉 Sei tu il Gufo!', 'Tra 5 secondi esci dalla botola: trova tutti!', 2600, 'guard', owlPic(first.id), ink(first.id)); else if (first) banner(v, '🦉 ' + name(first.id) + ' è il Gufo!', 'Esce dalla botola tra 5 secondi: nasconditi!', 2600, 'guard', owlPic(first.id), ink(first.id)) }
  if (s.tick >= OWL_WAKE && !v.once.has('wake')) { v.once.add('wake'); if (s.tick - OWL_WAKE < 40) { sfx(v, 'arrive'); flash(v, .2); banner(v, first?.id === ctx.uid ? '🦉 Vai! A caccia di Fuggitivi' : '🦉 Il Gufo è uscito dalla botola!', first?.id === ctx.uid ? 'Toccali per trovarli' : 'Resta nell’ombra', 2000, 'guard', owlPic(first?.id), ink(first?.id)); if (v.ready) burst(v, WX(HATCH[0] + .5), .5, WZ(HATCH[1] + .5), 26, '#ffe46a', 5, 6, 1.1) } }
  for (let q of s.spots.slice(v.spotSeen)) if (s.tick - q.t < 12) { let o = s.players[q.g]; if (q.id === ctx.uid) { sfx(v, 'spot', 1); banner(v, '❗ ' + name(o?.id) + ' ti ha visto!', 'Scappa e sparisci dalla sua vista!', 1500, 'bad', owlPic(o?.id), ink(o?.id)) } else sfx(v, 'spot', .35) }
  v.spotSeen = s.spots.length;
  if (s.outs.length > v.outSeen) {
    for (let q of s.outs.slice(v.outSeen)) if (s.tick - q.t < 40) {
      let o = s.players[q.by], left = s.players.filter(p => !p.out && !p.owl).length;
      sfx(v, 'catch', q.id === ctx.uid || o?.id === ctx.uid ? 1 : .6); flash(v, q.id === ctx.uid ? .9 : .35);
      burst(v, WX(q.x), 1.2, WZ(q.z), 34, '#fff6b0', 6, 7, 1.2); burst(v, WX(q.x), 1.2, WZ(q.z), 18, ink(o?.id), 4, 9, 1.4);
      if (q.id === ctx.uid) { v.shake = 1.2; banner(v, '🦉 ' + name(o?.id) + ' ti ha trovato!', 'Tra 5 secondi diventi un gufo: poi aiuta a cercare gli altri', 2800, 'bad', owlPic(o?.id), ink(o?.id)) }
      else if (o?.id === ctx.uid) banner(v, '🦉 Hai trovato ' + name(q.id) + '!', left ? 'Ne restano ' + left + ' da trovare' : 'Erano gli ultimi!', 1800, 'good', owlPic(q.id), ink(q.id));
      else if (!s.end) banner(v, '🦉 ' + name(o?.id) + ' ha trovato ' + name(q.id) + '!', 'Tra 5 s diventa un gufo · restano ' + left, 1600, '', owlPic(q.id), ink(q.id));
    }
    v.outSeen = s.outs.length;
  }
  for (let q of s.morphs.slice(v.morphSeen || 0)) if (s.tick - q.t < 40) {
    let p = s.players.find(x => x.id === q.id); if (v.ready && p) { burst(v, WX(p.x), 1, WZ(p.z), 30, ink(p.id), 4, 6, 1); burst(v, WX(p.x), 1, WZ(p.z), 16, '#ffffff', 3, 5, .9) }
    if (q.id === ctx.uid) { sfx(v, 'arrive'); banner(v, '🦉 Ora sei un gufo!', 'Tocca i Fuggitivi per trovarli', 2200, 'guard', owlPic(q.id), ink(q.id)) }
    else if (!s.end) { sfx(v, 'whoosh', .5); banner(v, '🦉 ' + name(q.id) + ' è diventato un gufo!', 'Ora caccia anche lui', 1400, 'guard', owlPic(q.id), ink(q.id)) }
  }
  v.morphSeen = s.morphs.length;
  if (s.end && !v.endShown) {
    v.endShown = true; let live = s.players.filter(p => !p.out && !p.owl);
    if (live.length) { let mine = live.some(p => p.id === ctx.uid); banner(v, mine ? '🌙 Il Gufo non ti ha trovato!' : '⏰ Tempo scaduto!', 'Mai trovati: ' + live.map(p => name(p.id)).join(', '), 3000, 'good'); sfx(v, 'win') }
    else { banner(v, '🦉 Tutti trovati!', first?.id === ctx.uid ? 'Hai vinto tu, Gufo!' : 'Vince il Gufo ' + name(first?.id), 3000, 'guard', owlPic(first?.id), ink(first?.id)); sfx(v, 'win') }
  }
}
// Plus: pedina del concorrente. Sparisce quando diventa gufo (al suo posto il modello del gufo), trema mentre
// si trasforma; se chi guarda è un gufo, i Fuggitivi si vedono solo da vicino o in vista diretta.
function plusPawn(v, s, p, pv, alpha, dt, eye, eyeOwl, now) {
  let frozen = p.out || (p.owl && s.tick < p.owlAt), tx = frozen ? p.x : p.x + p.vx * alpha * H, tz = frozen ? p.z : p.z + p.vz * alpha * H;
  if (!pv.init || Math.abs(tx - pv.x) + Math.abs(tz - pv.z) > 2.5) { pv.x = tx; pv.z = tz; pv.init = true }
  let kk = 1 - Math.exp(-dt / (p.id === v.ctx.uid ? .03 : .08)); pv.x += (tx - pv.x) * kk; pv.z += (tz - pv.z) * kk;
  let owlish = p.owl || (p.out && s.tick >= p.owlAt - ENTER_T), morph = p.out && !p.owl;
  let moving = !frozen && Math.abs(p.vx) + Math.abs(p.vz) > .3; pv.walk = moving ? pv.walk + dt * 14 : pv.walk * .9;
  if (moving) { let yaw = Math.atan2(p.fx, p.fz), d = ((yaw - pv.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; pv.yaw += d * Math.min(1, dt * 12) }
  let seen = true;
  if (eyeOwl && !owlish && eye && p.id !== eye.id) { let ex = v.pawns.get(eye.id)?.x ?? eye.x, ez = v.pawns.get(eye.id)?.z ?? eye.z, d = Math.hypot(pv.x - ex, pv.z - ez); seen = (d < 7.5 || (!!p.lit && d < 14)) && los(ex, ez, pv.x, pv.z) }   // il gufo umano non vede attraverso i muri
  pv.vis = lerp(pv.vis ?? 1, seen ? 1 : 0, 1 - Math.exp(-dt / .12));
  pv.g.visible = !owlish && pv.vis > .05; pv.g.scale.setScalar(.6 + .4 * pv.vis);
  pv.g.position.set(WX(pv.x), 0, WZ(pv.z)); pv.rig.rotation.y = pv.yaw; pv.rig.position.y = Math.abs(Math.sin(pv.walk)) * .12; pv.rig.rotation.z = Math.sin(pv.walk) * .08;
  if (morph) { let k = clamp((s.tick - p.out) / OWL_MORPH, 0, 1); pv.rig.rotation.z = Math.sin(v.time * 30) * (.1 + k * .2); pv.rig.position.y = Math.abs(Math.sin(v.time * 12)) * .2 * k; pv.g.scale.setScalar(1 + Math.sin(v.time * 20) * .05 * k) }
  pv.halo.visible = !owlish;
}
function flash(v, k) { let f = v.stage.querySelector('#uo-flash'); f.animate?.([{ opacity: k }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }) }

// ---------------------------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------------------------
function avatar(v, id) { let a = v.imgs[id]; return `<span class="uo-av" style="--ink:${inkOf(v, id)}">${esc(a?.icon || '★')}${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>` }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.uo-wrap')?.querySelector(sel);
  let el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), left = s.end ? Math.max(0, SHADOW_MS - s.end * DT) : now < m.startsAt ? SHADOW_MS : Math.max(0, m.deadline - now);
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  let cl = q('#uo-clock'); if (cl && cl.textContent !== mm) cl.textContent = mm;
  let tm = q('#uo-timer'), tb = tm.querySelector('b'), ts = fmtT(left); if (tb.textContent !== ts) tb.textContent = ts; tm.classList.toggle('hot', !s.end && left < 10000 && now >= m.startsAt);
  let html = s.players.map(p => `<div class="uo-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.out && !s.plus ? 'out' : ''}" style="--ink:${inkOf(v, p.id)}">${avatar(v, p.id)}<i>${s.plus ? (p.owl ? '🦉' : p.out ? '⏳' : p.lit ? '🔦' : '🌙') : p.out ? '📸' : p.lit ? '🔦' : '🌙'}</i></div>`).join(''), top = q('#uo-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let started = now >= m.startsAt, nextK = GUARDS.findIndex(D => s.tick < D.at || !started);
  let gh = s.plus ? `<span class="on uo-score" style="--ink:#ffe46a">🦉 <b>${s.players.filter(p => p.owl || p.out).length}</b> gufi · 🌙 <b>${s.players.filter(p => !p.out && !p.owl).length}</b> nascosti</span>` : GUARDS.map((D, k) => { let on = started && s.tick >= D.at, nx = k === nextK && started; return `<span class="${on ? 'on' : nx ? 'next' : ''}" style="--ink:${D.ink}"><img src="${guardPortrait(k, 64)}" alt=""><b>${nx ? 'tra ' + fmtT((D.at - s.tick) * DT) : fmtT(D.at * DT)}</b><i>${esc(D.name)}</i></span>` }).join(''), go = q('#uo-guards');
  if (go.dataset.h !== gh) { go.dataset.h = gh; go.innerHTML = gh }
  if (s.plus) { st.classList.toggle('uo-spect', !playing(v)); st.classList.toggle('uo-morphing', !!(me && me.out && !me.owl)); let hp = q('.uo-help'), ht = me?.owl ? 'WASD o frecce · sei un gufo: tocca i Fuggitivi per trovarli!' : me?.out ? 'Ti stai trasformando in gufo…' : 'WASD o frecce · resta lontano dai gufi e dalle lanterne!'; if (hp && hp.textContent !== ht) hp.textContent = ht; let tm2 = q('#uo-timer small'), tt = me?.owl ? 'TROVALI' : 'RESISTI'; if (tm2 && tm2.textContent !== tt) tm2.textContent = tt }
  else if (me?.out && !st.classList.contains('uo-spect')) st.classList.add('uo-spect');
  let tau = now - (m.tourAt || now), l2 = m.startsAt - now;
  let showTitle = l2 > 3300 && tau < 3600, showIntro = l2 > 3300 && tau >= 3600;
  let ti = q('#uo-title'); if (ti.style.display !== (showTitle ? 'block' : 'none')) ti.style.display = showTitle ? 'block' : 'none';
  let intro = q('#uo-intro'); if (intro.style.display !== (showIntro ? 'block' : 'none')) { intro.style.display = showIntro ? 'block' : 'none'; if (showIntro) sfx(v, 'whoosh', .6) }
  let cEl = q('#uo-count'), n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '', img = '', ink = '') {
  let b = v.stage.querySelector('#uo-banner'); b.className = 'uo-banner ' + kind; if (ink) b.style.setProperty('--ink', ink); else b.style.removeProperty('--ink');
  b.innerHTML = (img ? `<img src="${img}" alt="">` : '') + '<div>' + esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'; b.style.display = 'flex'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · L’ULTIMO NELL’OMBRA${r.plus ? ' PLUS' : ''}</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(v, x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${r.plus ? (x.owl ? (x.allFound ? '🦉 il Gufo · ha trovato tutti!' : '🦉 il Gufo · trovati ' + (x.found || 0)) : x.arrived ? '🌙 mai trovato · ' + x.score + ' s nell’ombra' : '🦉 trovato a ' + fmtT(x.time)) : x.arrived ? '🌙 sopravvissuto · ' + x.score + ' s nell’ombra' : '📸 preso a ' + fmtT(x.time) + (GUARDS[x.by] ? ' da ' + esc(GUARDS[x.by].name) : '')}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
