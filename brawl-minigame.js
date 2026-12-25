// Star Party · Arena delle Gemme — rissa 3D tutti contro tutti con 12 personaggi.
// Ogni dispositivo riceve i comandi di tutti (tick + maschera) e simula la stessa identica partita
// in modo deterministico: movimenti, proiettili, gemme, casse distrutte e CPU sono uguali per tutti.
// Chi arriva per primo a 10 gemme conquista il suo posto e diventa spettatore; si continua finché
// restano in due (con due soli giocatori basta il primo). Gli altri si classificano per gemme.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=8';
export const BRAWL_MS = 180000;
export const BRAWL_DT = 50;
const DT = BRAWL_DT, TICKS = BRAWL_MS / DT, GRACE = 4000, RECAP = 7500, PICK_MS = 30000;
const GOAL = 10, R = .42, RESPAWN = 60, SPAWN_IMM = 30, REGEN_DELAY = 60, PICK_R = .9;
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
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
function rng(s) { s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0; return s.rng / 4294967296 }
// Direzioni: 24 per il movimento, 128 per la mira (x, z). Angolo 0 = +X, senso antiorario visto da sopra.
const MOVE = Array.from({ length: 24 }, (_, i) => [dcos(i * TAU / 24), dsin(i * TAU / 24)]);
const AIM = Array.from({ length: 128 }, (_, i) => [dcos(i * TAU / 128), dsin(i * TAU / 128)]);
// Maschera (14 bit, ≤ 16383):
//  · movimento (< 8192): bit 0-4 direzione (0 = fermo, 1..24)
//  · evento (≥ 8192): bit 12 super, bit 5-11 mira (0..127), bit 0-4 distanza ((d+1)/32 della gittata)
export const brawlValidMask = m => Number.isInteger(m) && m >= 0 && m <= 16383 && (m >= 8192 || (m < 32 && (m & 31) <= 24));
function nearestDir(table, x, z) { let best = 0, bd = -9; for (let i = 0; i < table.length; i++) { let d = table[i][0] * x + table[i][1] * z; if (d > bd) { bd = d; best = i } } return best }
export function moveMask(x, z) { return (x * x + z * z) < .0001 ? 0 : nearestDir(MOVE, x, z) + 1 }
export function eventMask(sup, ax, az, frac) { let d = Math.max(0, Math.min(31, Math.round(frac * 32) - 1)); return 8192 | (sup ? 4096 : 0) | nearestDir(AIM, ax, az) << 5 | d }

// ---------------------------------------------------------------------------------------------
// I 12 personaggi (originali). Statistiche bilanciate: chi ha tanta vita è lento o corto di gittata.
// ---------------------------------------------------------------------------------------------
// role: tank, ranged, mage, dragon, thrower, balanced. range in metri, speed m/s, reload ms per carica,
// sup = danno da infliggere per caricare la super.
export const HEROES = [
  { key: 'roccia', name: 'Roccia', role: 'tank', roleName: 'Tank', icon: '🪨', color: '#a48b74', accent: '#ff9b3d', hp: 6200, speed: 3.05, reload: 1300, range: 2.8, sup: 3700, supRange: 7,
    atk: 'Pugno di pietra', atkTxt: 'Pugno a cono a corto raggio che colpisce tutti davanti a sé.', supName: 'Frana', supTxt: 'Salta nel punto scelto: danno ad area e stordimento di 1 s.', pas: 'Cuore di granito', pasTxt: 'Sotto metà vita subisce il 20% di danni in meno.', dmgShow: 900 },
  { key: 'bastione', name: 'Bastione', role: 'tank', roleName: 'Tank', icon: '🛡️', color: '#5b7bd6', accent: '#ffd54a', hp: 5600, speed: 3.25, reload: 1200, range: 6, sup: 3500, supRange: 7.5,
    atk: 'Scudo boomerang', atkTxt: 'Lancia lo scudo: attraversa i nemici e torna indietro colpendo ancora.', supName: 'Carica reale', supTxt: 'Scatta in avanti travolgendo e spingendo chi incontra.', pas: 'Guardia', pasTxt: 'Ogni 6 s lo scudo para completamente un colpo.', dmgShow: 700 },
  { key: 'zanna', name: 'Zanna', role: 'tank', roleName: 'Tank', icon: '🦣', color: '#8a5a3c', accent: '#e9f6ff', hp: 6600, speed: 3.0, reload: 1500, range: 4.2, sup: 3800, supRange: 8,
    atk: 'Grandinata', atkTxt: 'Cinque palle di ghiaccio a ventaglio: devastanti da vicino.', supName: 'Valanga', supTxt: 'Un’onda di neve che attraversa i nemici e li rallenta.', pas: 'Pelliccia spessa', pasTxt: 'Si cura dopo 1,5 s invece di 3 s.', dmgShow: 1600 },
  { key: 'vela', name: 'Vela', role: 'ranged', roleName: 'Da distanza', icon: '🎯', color: '#2fb8a6', accent: '#fff0a8', hp: 3100, speed: 3.5, reload: 1800, range: 11, sup: 3200, supRange: 13,
    atk: 'Colpo lungo', atkTxt: 'Tiro di precisione: più viaggia, più fa male.', supName: 'Raggio perforante', supTxt: 'Un raggio istantaneo che attraversa tutti i nemici in linea.', pas: 'Occhio di falco', pasTxt: 'Vede i nemici nascosti nei cespugli vicini.', dmgShow: 1500 },
  { key: 'saetta', name: 'Saetta', role: 'ranged', roleName: 'Da distanza', icon: '🤠', color: '#d9873a', accent: '#ffe9b0', hp: 3800, speed: 3.6, reload: 1100, range: 8.5, sup: 3300, supRange: 6,
    atk: 'Raffica', atkTxt: 'Tre colpi rapidi in fila.', supName: 'Tempesta di piombo', supTxt: 'Due anelli di proiettili in tutte le direzioni.', pas: 'Mano lesta', pasTxt: 'Quando colpisce corre più veloce per un attimo.', dmgShow: 1440 },
  { key: 'freccia', name: 'Freccia', role: 'ranged', roleName: 'Da distanza', icon: '🏹', color: '#4f9d3a', accent: '#f6e27a', hp: 3000, speed: 3.5, reload: 1600, range: 10, sup: 3300, supRange: 9,
    atk: 'Freccia rimbalzante', atkTxt: 'Una freccia che rimbalza una volta sui muri.', supName: 'Pioggia di frecce', supTxt: 'Cinque frecce a ventaglio che rallentano.', pas: 'Tiro di sponda', pasTxt: 'Dopo il rimbalzo la freccia fa il 30% in più.', dmgShow: 900 },
  { key: 'lumina', name: 'Lumina', role: 'mage', roleName: 'Maga', icon: '✨', color: '#f1d27a', accent: '#ffffff', hp: 3200, speed: 3.4, reload: 1400, range: 8, sup: 3300, supRange: 7,
    atk: 'Seme di luce', atkTxt: 'Un seme luminoso che danneggia e la cura quando colpisce.', supName: 'Albero sacro', supTxt: 'Pianta un albero: per 5 s la cura e brucia i nemici vicini.', pas: 'Aura', pasTxt: 'Si cura sempre un pochino, anche mentre combatte.', dmgShow: 900 },
  { key: 'brina', name: 'Brina', role: 'mage', roleName: 'Maga', icon: '❄️', color: '#6fc7f0', accent: '#e8fbff', hp: 3000, speed: 3.4, reload: 1500, range: 8, sup: 3400, supRange: 8,
    atk: 'Globo di gelo', atkTxt: 'Esplode all’impatto o a fine corsa e rallenta.', supName: 'Bufera', supTxt: 'Una tormenta nel punto scelto: danni continui e gelo.', pas: 'Morso del freddo', pasTxt: '+15% di danni ai nemici rallentati.', dmgShow: 820 },
  { key: 'brace', name: 'Brace', role: 'dragon', roleName: 'Drago', icon: '🐉', color: '#e2453c', accent: '#ffcf4a', hp: 5000, speed: 3.6, reload: 900, range: 4.5, sup: 3600, supRange: 7,
    atk: 'Soffio di fuoco', atkTxt: 'Una fiammata a cono che incendia.', supName: 'Volo del drago', supTxt: 'Vola sopra muri e acqua, invulnerabile, e atterra esplodendo.', pas: 'Fiamme eterne', pasTxt: 'Chi viene colpito brucia per 1,5 s.', dmgShow: 860 },
  { key: 'miccia', name: 'Miccia', role: 'thrower', roleName: 'Lanciatore', icon: '💣', color: '#6a5bd6', accent: '#ffb02e', hp: 2800, speed: 3.4, reload: 1600, range: 7.5, sup: 3400, supRange: 8.5,
    atk: 'Bomba a parabola', atkTxt: 'Vola sopra i muri ed esplode ad area (l’ombra mostra dove cade).', supName: 'Megabomba', supTxt: 'Esplosione enorme che distrugge muri e casse.', pas: 'Terra bruciata', pasTxt: 'Le bombe lasciano il suolo in fiamme per 1 s.', dmgShow: 1000 },
  { key: 'ampolla', name: 'Ampolla', role: 'thrower', roleName: 'Lanciatore', icon: '⚗️', color: '#9a4fc4', accent: '#7dff6a', hp: 3300, speed: 3.45, reload: 1250, range: 7.5, sup: 3000, supRange: 8.5,
    atk: 'Pozione velenosa', atkTxt: 'Una boccetta a parabola che lascia una pozza di veleno.', supName: 'Calderone', supTxt: 'Una pozza gigante che avvelena e rallenta per 4,5 s.', pas: 'Melma appiccicosa', pasTxt: 'Le pozze rallentano molto chi ci cammina.', dmgShow: 1460 },
  { key: 'nova', name: 'Nova', role: 'balanced', roleName: 'Bilanciato', icon: '🚀', color: '#ef5fa7', accent: '#7ef3ff', hp: 3900, speed: 3.6, reload: 1200, range: 7.5, sup: 3300, supRange: 6.5,
    atk: 'Doppio laser', atkTxt: 'Due raggi di energia paralleli.', supName: 'Scatto cometa', supTxt: 'Uno scatto che attraversa i nemici; se elimina qualcuno ricarica metà super.', pas: 'Ombra rapida', pasTxt: '+20% di velocità nei cespugli.', dmgShow: 1000 }
];
export const ROLE_ORDER = ['tank', 'ranged', 'mage', 'dragon', 'thrower', 'balanced'];
const H = HEROES, HK = Object.fromEntries(HEROES.map((h, i) => [h.key, i]));

// ---------------------------------------------------------------------------------------------
// Le mappe sono simmetriche rispetto al centro. Fino a 4 giocatori: 36 × 28 con due miniere;
// da 5 giocatori in su: 46 × 34 con quattro miniere, più spazio e più ripari.
// . pavimento  # muro  x cassa  b cespuglio  w acqua  M miniera
// ---------------------------------------------------------------------------------------------
const LAYOUTS = {
  small: { w: 36, h: 28, top: [
  '....bbbb......#.....ww..........bbb.',
  '..............#.....ww..............',
  '..xx....###...........ww......##....',
  '..xbb...#..........x.........bb#....',
  '...bb......bbbb....x....###..bb.....',
  '...........bbbb...........#.........',
  '####.....x.........bbb.....#...xx...',
  '...#.....x.....##..bbb..........x...',
  '...#..bbb.....................bbb...',
  '.....bbbb...M.......xx.......bbbb...',
  '....www.................##..........',
  '....www....##..bbb......#.....###...',
  '.x..........#..bbb.x.........bb#....',
  '.x.......bbb#.......x.....ww..bb....'
],
    spawns: [[1.5, 1.5], [34.5, 26.5], [34.5, 1.5], [1.5, 26.5], [17.5, 1.5], [18.5, 26.5], [1.5, 11.5], [34.5, 16.5]] },
  large: { w: 46, h: 34, top: [
  '....bbbb........#......ww............bbb......',
  '................#......ww.....................',
  '..xx.....###.............ww......ww...........',
  '...bb....#...........x........................',
  '...bb........bbbb....x.....###bbb.............',
  '.............bbbb............#bbb.........#...',
  '####.......x.................#....xx......#...',
  '...#.......x.....##................x......#...',
  '...#..bbbb............xx......................',
  '......bbbb...M.........................bbb....',
  '...............................x.......bbb....',
  '.x...www..........bbb...###....x..............',
  '.x...www....###...bbb...#..........###........',
  '..............#..................M...#.....xx.',
  '..bb..........#............bbb.......#........',
  '..bb......bbb......x.......bbww.........ww....',
  '..........bbb........##......ww...bbb...ww....'
  ],
    spawns: [[1.5, 1.5], [44.5, 32.5], [44.5, 1.5], [1.5, 32.5], [22.5, 1.5], [23.5, 32.5], [1.5, 16.5], [44.5, 17.5]] }
};
// Codici: 0 pavimento, 1 muro, 2 cassa, 3 cespuglio, 4 acqua, 5 miniera
const CODE = { '.': 0, '#': 1, 'x': 2, 'b': 3, 'w': 4, 'M': 5 };
export let MAP_W = 36, MAP_H = 28, MAP_KEY = '', BASE_TILES = [], MINES = [], SPAWNS = [];
export const brawlMapKey = n => n >= 5 ? 'large' : 'small';
export function useMap(key) {
  if (!LAYOUTS[key]) key = 'small'; if (key === MAP_KEY) return; let L = LAYOUTS[key];
  let rows = [...L.top, ...L.top.map(r => r.split('').reverse().join('')).reverse()];
  MAP_KEY = key; MAP_W = L.w; MAP_H = L.h; SPAWNS = L.spawns;
  BASE_TILES = rows.flatMap(r => r.split('').map(c => CODE[c]));
  MINES = []; BASE_TILES.forEach((c, i) => { if (c === 5) MINES.push({ x: i % MAP_W + .5, z: Math.floor(i / MAP_W) + .5 }) });
}
useMap('small');
const mapFor = r => brawlMapKey((r.mini?.brawlIds || r.order || []).length);
const CRATE_HP = 2200;
const tileAt = (s, x, z) => { if (x < 0 || z < 0 || x >= MAP_W || z >= MAP_H) return 1; return s.tiles[Math.floor(z) * MAP_W + Math.floor(x)] };
// Blocca chi cammina: muri, casse, acqua e bordo mappa.
const blockWalk = c => c === 1 || c === 2 || c === 4;
// Blocca i proiettili: muri e casse (l'acqua no).
const blockShot = c => c === 1 || c === 2;
export const inBush = (s, p) => tileAt(s, p.x, p.z) === 3;

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let m = r.mini, base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash(m.brawlKey + '|' + id);
  let skill = Math.max(.3, Math.min(.96, .42 + .42 * unit(base) + .22 * (unit(seed) - .5)));
  return { seed, skill, aggr: unit(base ^ 0x51c4af) };
}
export function heroOf(r, id) { let h = r.mini?.brawlHeroes?.[id]; return Number.isInteger(h) && h >= 0 && h < H.length ? h : 0 }
export function brawlNeed(n) { return Math.max(1, n - 2) }
function mineEvery(n) { return Math.floor(Math.max(46, 170 - 15 * n) * MINES.length / 2) }
function initial(r) {
  let ids = r.mini.brawlIds || r.order; useMap(mapFor(r));
  let s = {
    tick: 0, end: 0, nfin: 0, need: brawlNeed(ids.length), rng: hash(r.mini.brawlKey || 'x') || 1, seq: 0, evn: 0, ev: [], feed: [],
    tiles: BASE_TILES.slice(), chp: {}, tver: 0, shots: [], lobs: [], zones: [], gems: [], mineT: MINES.map((_, k) => 40 + k * Math.floor(mineEvery(ids.length) / 2)),
    players: []
  };
  ids.forEach((id, i) => {
    let h = heroOf(r, id), hero = H[h], a = profile(r, id), sp = SPAWNS[i % SPAWNS.length];
    s.players.push({
      id, i, h, x: sp[0], z: sp[1], px: sp[0], pz: sp[1], fx: sp[0] < MAP_W / 2 ? 1 : -1, fz: 0, move: 0, cpu: false,
      hp: hero.hp, max: hero.hp, ammo: 3, rel: 0, sup: 0, alive: true, respawnAt: 0, imm: SPAWN_IMM, gems: 0, done: 0, place: 0,
      kills: 0, deaths: 0, dealt: 0, taken: 0, gemTotal: 0, lastHurt: -99, lastAtk: -99, lastBy: -1, revealT: -99,
      stun: 0, slowF: 1, slowT: 0, burnT: 0, burnD: 0, burnBy: -1, haste: 0, guard: 0, atkCd: 0,
      leap: null, dash: null, fly: null, shotT: -99, shotK: 0, supT: -99, hurtT: -99, dieT: -99, spawnT: 0, blockT: -99, pickT: -99, aimX: 0, aimZ: 0,
      skill: a.skill, aggr: a.aggr, seed: a.seed, b: { st: 'gems', think: 0, wp: null, path: [], gx: sp[0], gz: sp[1], tgt: -1, strafe: 1, strafeT: 0, fireCd: 0, dodge: 0 }
    });
  });
  // Qualche gemma già pronta nelle miniere.
  for (let k = 0; k < MINES.length; k++) spawnGem(s, MINES[k].x, MINES[k].z, 1.2, 2.4, -6);
  return s;
}
function ev(s, k, x, z, a = 0, b = 0, c = 0) { s.ev.push({ n: ++s.evn, t: s.tick, k, x, z, a, b, c }); if (s.ev.length > 120) s.ev.splice(0, s.ev.length - 120) }
function walkable(s, x, z) { return !blockWalk(tileAt(s, x, z)) }
// Collisione cerchio-griglia con scivolamento: spinge fuori dai blocchi senza incastrarsi negli angoli.
function collide(s, p) {
  for (let it = 0; it < 2; it++) {
    let c0 = Math.floor(p.x - R), c1 = Math.floor(p.x + R), r0 = Math.floor(p.z - R), r1 = Math.floor(p.z + R);
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
      let code = (cc < 0 || rr < 0 || cc >= MAP_W || rr >= MAP_H) ? 1 : s.tiles[rr * MAP_W + cc];
      if (!blockWalk(code)) continue;
      let qx = p.x < cc ? cc : p.x > cc + 1 ? cc + 1 : p.x, qz = p.z < rr ? rr : p.z > rr + 1 ? rr + 1 : p.z;
      let dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-9) { let d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k }
      else {
        // Centro dentro il blocco: esce dal lato più vicino.
        let l = p.x - cc, rgt = cc + 1 - p.x, u = p.z - rr, dn = rr + 1 - p.z, mn = Math.min(l, rgt, u, dn);
        if (mn === l) p.x = cc - R; else if (mn === rgt) p.x = cc + 1 + R; else if (mn === u) p.z = rr - R; else p.z = rr + 1 + R;
      }
    }
  }
  if (p.x < R) p.x = R; if (p.z < R) p.z = R; if (p.x > MAP_W - R) p.x = MAP_W - R; if (p.z > MAP_H - R) p.z = MAP_H - R;
}
// Linea di vista: muri e casse la bloccano (acqua e cespugli no).
function los(s, ax, az, bx, bz) {
  let dx = bx - ax, dz = bz - az, d = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(d / .25);
  for (let k = 1; k < n; k++) { let f = k / n; if (blockShot(tileAt(s, ax + dx * f, az + dz * f))) return false }
  return true;
}
// Percorso camminabile (per le CPU): niente acqua né muri sul segmento, con un po' di margine.
function clearPath(s, ax, az, bx, bz) {
  let dx = bx - ax, dz = bz - az, d = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(d / .3);
  if (!n) return true;
  let nx = -dz / (d || 1) * .36, nz = dx / (d || 1) * .36;
  for (let k = 1; k <= n; k++) { let f = k / n, x = ax + dx * f, z = az + dz * f; if (blockWalk(tileAt(s, x, z)) || blockWalk(tileAt(s, x + nx, z + nz)) || blockWalk(tileAt(s, x - nx, z - nz))) return false }
  return true;
}
// Casella camminabile più vicina a (x, z) (spirale).
function nearestWalk(s, x, z) {
  if (walkable(s, x, z)) return [x, z];
  let cx = Math.floor(x), cz = Math.floor(z);
  for (let rad = 1; rad < 8; rad++) for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
    if (Math.abs(dx) !== rad && Math.abs(dz) !== rad) continue;
    let c = cx + dx, rr = cz + dz; if (c >= 0 && rr >= 0 && c < MAP_W && rr < MAP_H && !blockWalk(s.tiles[rr * MAP_W + c])) return [c + .5, rr + .5];
  }
  return [x, z];
}
const targetable = q => q.alive && !q.done && !q.fly && !(q.leap) && !(q.dash && q.h === 11);
export function brawlVisible(s, viewer, q) {
  if (!q.alive || q.done) return false;
  if (!viewer || viewer === q) return true;
  if (tileAt(s, q.x, q.z) !== 3) return true;
  let dx = q.x - viewer.x, dz = q.z - viewer.z, d2 = dx * dx + dz * dz;
  if (d2 < 2.3 * 2.3) return true;
  if (s.tick - q.revealT < 18) return true;
  if (viewer.h === 3 && viewer.alive && d2 < 5.5 * 5.5) return true;
  return false;
}

// Danni: scudo di Bastione, Cuore di granito di Roccia, Morso del freddo di Brina, super che si carica.
function damage(s, src, q, amount, kind = 0) {
  if (!q.alive || q.done || q.imm > 0 || q.fly || q.leap || (q.dash && q.h === 11)) return 0;
  if (src && src === q) return 0;
  if (q.h === 1 && s.tick >= q.guard) { q.guard = s.tick + 120; q.blockT = s.tick; ev(s, 'block', q.x, q.z, 0, q.i); return 0 }
  if (src && src.h === 7 && q.slowT > 0) amount *= 1.15;
  if (q.h === 0 && q.hp < q.max * .5) amount *= .8;
  amount = Math.round(amount);
  q.hp -= amount; q.lastHurt = s.tick; q.hurtT = s.tick; q.taken += amount;
  if (src) { q.lastBy = src.i; src.dealt += amount; src.lastAtk = s.tick; if (!src.fly && !src.dash) src.sup = Math.min(1, src.sup + amount / H[src.h].sup); if (src.h === 4) src.haste = 30 }
  ev(s, 'hit', q.x, q.z, amount, q.i, kind);
  if (q.hp <= 0) kill(s, q, src);
  return amount;
}
function kill(s, q, src) {
  q.hp = 0; q.alive = false; q.deaths++; q.dieT = s.tick; q.respawnAt = s.tick + RESPAWN; q.leap = q.dash = q.fly = null; q.burnT = 0; q.slowT = 0; q.stun = 0;
  let killer = src || (q.lastBy >= 0 && s.tick - q.lastHurt < 80 ? s.players[q.lastBy] : null);
  if (killer && killer !== q) { killer.kills++; if (killer.h === 11 && killer.dash) killer.sup = Math.max(killer.sup, .5) }
  s.feed.push({ t: s.tick, k: killer && killer !== q ? killer.i : -1, v: q.i, g: q.gems }); if (s.feed.length > 8) s.feed.shift();
  ev(s, 'die', q.x, q.z, q.gems, q.i, killer ? killer.i : -1);
  // Le gemme si spargono intorno e si possono raccogliere.
  for (let k = 0; k < q.gems; k++) spawnGem(s, q.x, q.z, .5, 1.9, 0);
  q.gems = 0;
}
function spawnGem(s, x, z, r0, r1, age) {
  if (s.gems.length >= 60) return;
  let gx = x, gz = z;
  for (let a = 0; a < 6; a++) {
    let ang = rng(s) * TAU, d = r0 + rng(s) * (r1 - r0), tx = x + dcos(ang) * d, tz = z + dsin(ang) * d;
    if (tx > .5 && tz > .5 && tx < MAP_W - .5 && tz < MAP_H - .5 && walkable(s, tx, tz) && tileAt(s, tx, tz) !== 5) { gx = tx; gz = tz; break }
  }
  s.gems.push({ id: ++s.seq, x: gx, z: gz, ox: x, oz: z, t: s.tick + age });
}
function hitTile(s, x, z, amount) {
  if (x < 0 || z < 0 || x >= MAP_W || z >= MAP_H) return;
  let idx = Math.floor(z) * MAP_W + Math.floor(x);
  if (s.tiles[idx] !== 2) return;
  let hp = (s.chp[idx] ?? CRATE_HP) - amount;
  if (hp <= 0) { s.tiles[idx] = 0; delete s.chp[idx]; s.tver++; ev(s, 'crate', Math.floor(x) + .5, Math.floor(z) + .5) }
  else s.chp[idx] = hp;
}
function blastTiles(s, x, z, rad, amount, walls) {
  let c0 = Math.floor(x - rad), c1 = Math.floor(x + rad), r0 = Math.floor(z - rad), r1 = Math.floor(z + rad);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    if (cc < 0 || rr < 0 || cc >= MAP_W || rr >= MAP_H) continue;
    let dx = cc + .5 - x, dz = rr + .5 - z; if (dx * dx + dz * dz > rad * rad) continue;
    let idx = rr * MAP_W + cc;
    if (s.tiles[idx] === 2) hitTile(s, cc + .5, rr + .5, amount);
    else if (walls && s.tiles[idx] === 1) { s.tiles[idx] = 0; s.tver++; ev(s, 'wall', cc + .5, rr + .5) }
  }
}
function explode(s, src, x, z, rad, amount, extra) {
  for (let q of s.players) {
    if (q === src || !q.alive || q.done) continue;
    let dx = q.x - x, dz = q.z - z; if (dx * dx + dz * dz > (rad + R * .6) * (rad + R * .6)) continue;
    let d = damage(s, src, q, amount, 1);
    if (d && extra) extra(q);
  }
}
function slow(q, f, t) { if (q.slowT <= 0 || f <= q.slowF) { q.slowF = f; } q.slowT = Math.max(q.slowT, t) }
function burn(q, src, per10, t) { q.burnD = per10; q.burnT = Math.max(q.burnT, t); q.burnBy = src.i }
function shot(s, p, o) {
  let sh = { id: ++s.seq, o: p.i, k: o.k, x: p.x + o.dx * .5 + (o.ox || 0), z: p.z + o.dz * .5 + (o.oz || 0), sx: 0, sz: 0, dx: o.dx, dz: o.dz, v: o.v * DT / 1000, range: o.range, trav: 0, r: o.r || .25, dmg: o.dmg, pierce: !!o.pierce, hits: [], bounce: o.bounce || 0, bounced: 0, delay: o.delay || 0, back: 0, boom: o.boom || 0, slowF: o.slowF || 0, slowT: o.slowT || 0, grow: o.grow || 0, heal: o.heal || 0 };
  sh.sx = sh.x; sh.sz = sh.z;
  s.shots.push(sh); return sh;
}
function cone(s, p, dx, dz, range, cosHalf, dmg, after) {
  let n = 0;
  for (let q of s.players) {
    if (q === p || !targetable(q)) continue;
    let ox = q.x - p.x, oz = q.z - p.z, d = Math.sqrt(ox * ox + oz * oz);
    if (d > range + R) continue;
    if (d > .5 && (ox * dx + oz * dz) / d < cosHalf) continue;
    if (!los(s, p.x, p.z, q.x, q.z)) continue;
    if (damage(s, p, q, dmg, 2) && after) after(q); n++;
  }
  // Le casse nel cono si danneggiano.
  for (let k = 1; k <= 3; k++) { let f = range * k / 3; if (blockShot(tileAt(s, p.x + dx * f, p.z + dz * f))) { hitTile(s, p.x + dx * f, p.z + dz * f, dmg); break } }
  return n;
}
const sq = v => v * v;
const rot = (dx, dz, a) => { let c = dcos(a), sn = dsin(a); return [dx * c - dz * sn, dx * sn + dz * c] };
// Punto di arrivo per salti e lanci (resta dentro la mappa).
function aimPoint(p, dx, dz, frac, range, min = 1.2) {
  let d = Math.max(min, Math.min(range, frac * range)), x = p.x + dx * d, z = p.z + dz * d;
  return [Math.max(.6, Math.min(MAP_W - .6, x)), Math.max(.6, Math.min(MAP_H - .6, z))];
}
// Attacco base di ciascun personaggio.
function attack(s, p, dx, dz, frac) {
  let h = p.h, t = s.tick;
  p.fx = dx; p.fz = dz; p.shotT = t; p.shotK = 0; p.lastAtk = t; p.revealT = t; p.imm = 0;
  ev(s, 'atk', p.x, p.z, h, p.i, 0);
  switch (h) {
    case 0: cone(s, p, dx, dz, 2.8, .82, 900); break;
    case 1: shot(s, p, { k: 'shield', dx, dz, v: 13, range: 6, r: .5, dmg: 700, pierce: 1 }); break;
    case 2: for (let k = -2; k <= 2; k++) { let [x, z] = rot(dx, dz, k * .17); shot(s, p, { k: 'hail', dx: x, dz: z, v: 16, range: 4.2, r: .3, dmg: 320 }) } break;
    case 3: shot(s, p, { k: 'snipe', dx, dz, v: 24, range: 11, r: .27, dmg: 720, grow: 780 }); break;
    case 4: for (let k = 0; k < 3; k++) shot(s, p, { k: 'bullet', dx, dz, v: 19, range: 8.5, r: .26, dmg: 480, delay: k * 2 }); break;
    case 5: shot(s, p, { k: 'arrow', dx, dz, v: 17, range: 10, r: .26, dmg: 900, bounce: 1 }); break;
    case 6: shot(s, p, { k: 'seed', dx, dz, v: 14, range: 8, r: .38, dmg: 900, heal: 400 }); break;
    case 7: shot(s, p, { k: 'frost', dx, dz, v: 13, range: 8, r: .38, dmg: 820, boom: 1.5, slowF: .65, slowT: 22 }); break;
    case 8: cone(s, p, dx, dz, 4.5, .9, 560, q => burn(q, p, 100, 30)); break;
    case 9: { let [x, z] = aimPoint(p, dx, dz, frac, 7.5, 2); s.lobs.push({ id: ++s.seq, o: p.i, k: 'bomb', x0: p.x, z0: p.z, x1: x, z1: z, t0: t, dur: 14, r: 1.7, dmg: 1000 }); break }
    case 10: { let [x, z] = aimPoint(p, dx, dz, frac, 7.5, 2); s.lobs.push({ id: ++s.seq, o: p.i, k: 'potion', x0: p.x, z0: p.z, x1: x, z1: z, t0: t, dur: 10, r: 1.75, dmg: 620 }); break }
    case 11: { let nx = -dz * .28, nz = dx * .28; for (let k = -1; k <= 1; k += 2) shot(s, p, { k: 'laser', dx, dz, v: 17, range: 7.5, r: .25, dmg: 500, ox: nx * k, oz: nz * k }); break }
  }
}
// Super di ciascun personaggio.
function superMove(s, p, dx, dz, frac) {
  let h = p.h, t = s.tick, hero = H[h];
  p.fx = dx; p.fz = dz; p.sup = 0; p.supT = t; p.lastAtk = t; p.revealT = t; p.imm = 0;
  ev(s, 'super', p.x, p.z, h, p.i, 0);
  switch (h) {
    case 0: { let [x, z] = aimPoint(p, dx, dz, frac, hero.supRange, 1.5);[x, z] = nearestWalk(s, x, z); p.leap = { x0: p.x, z0: p.z, x1: x, z1: z, t0: t, dur: 13 }; break }
    case 1: p.dash = { dx, dz, left: 11, v: .72, dmg: 1100, hits: [], push: 1 }; break;
    case 2: shot(s, p, { k: 'wave', dx, dz, v: 12, range: 8, r: 1.3, dmg: 1000, pierce: 1, slowF: .5, slowT: 40 }); break;
    case 3: {
      let len = 0; while (len < hero.supRange && !blockShot(tileAt(s, p.x + dx * (len + .25), p.z + dz * (len + .25)))) len += .25;
      for (let q of s.players) { if (q === p || !targetable(q)) continue; let ox = q.x - p.x, oz = q.z - p.z, along = ox * dx + oz * dz; if (along < 0 || along > len + .3) continue; let px = ox - dx * along, pz = oz - dz * along; if (px * px + pz * pz < .75 * .75) damage(s, p, q, 1700, 3) }
      hitTile(s, p.x + dx * (len + .3), p.z + dz * (len + .3), 1700);
      ev(s, 'beam', p.x, p.z, len, p.i, 0); break;
    }
    case 4: for (let w = 0; w < 2; w++) for (let k = 0; k < 12; k++) { let a = (k + w * .5) * TAU / 12; shot(s, p, { k: 'bullet', dx: dcos(a), dz: dsin(a), v: 15, range: 6, r: .24, dmg: 420, delay: w * 5 }) } break;
    case 5: for (let k = -2; k <= 2; k++) { let [x, z] = rot(dx, dz, k * .2); shot(s, p, { k: 'arrow', dx: x, dz: z, v: 17, range: 9, r: .28, dmg: 800, bounce: 1, slowF: .5, slowT: 40 }) } break;
    case 6: { let [x, z] = aimPoint(p, dx, dz, frac, hero.supRange, 0); s.zones.push({ id: ++s.seq, o: p.i, k: 'tree', x, z, r: 2.7, t0: t, end: t + 100, per: 10, dmg: 300, heal: 300, slowF: 0, burn: 0 }); break }
    case 7: { let [x, z] = aimPoint(p, dx, dz, frac, hero.supRange, 0); s.zones.push({ id: ++s.seq, o: p.i, k: 'blizzard', x, z, r: 3, t0: t, end: t + 80, per: 10, dmg: 260, heal: 0, slowF: .55, burn: 0 }); break }
    case 8: p.fly = { t0: t, end: t + 50 }; break;
    case 9: { let [x, z] = aimPoint(p, dx, dz, frac, hero.supRange, 2); s.lobs.push({ id: ++s.seq, o: p.i, k: 'mega', x0: p.x, z0: p.z, x1: x, z1: z, t0: t, dur: 19, r: 3.2, dmg: 1800 }); break }
    case 10: { let [x, z] = aimPoint(p, dx, dz, frac, hero.supRange, 2); s.lobs.push({ id: ++s.seq, o: p.i, k: 'cauldron', x0: p.x, z0: p.z, x1: x, z1: z, t0: t, dur: 14, r: 3.2, dmg: 300 }); break }
    case 11: p.dash = { dx, dz, left: 9, v: .74, dmg: 1250, hits: [], push: 0 }; break;
  }
}
function landLob(s, l) {
  let p = s.players[l.o], t = s.tick;
  if (l.k === 'bomb') { explode(s, p, l.x1, l.z1, l.r, l.dmg); blastTiles(s, l.x1, l.z1, l.r * .8, l.dmg, false); s.zones.push({ id: ++s.seq, o: l.o, k: 'fire', x: l.x1, z: l.z1, r: 1.35, t0: t, end: t + 20, per: 5, dmg: 110, heal: 0, slowF: 0, burn: 0 }); ev(s, 'boom', l.x1, l.z1, l.r, l.o, 1) }
  else if (l.k === 'mega') { explode(s, p, l.x1, l.z1, l.r, l.dmg); blastTiles(s, l.x1, l.z1, l.r, 99999, true); s.zones.push({ id: ++s.seq, o: l.o, k: 'fire', x: l.x1, z: l.z1, r: 2.4, t0: t, end: t + 20, per: 5, dmg: 140, heal: 0, slowF: 0, burn: 0 }); ev(s, 'boom', l.x1, l.z1, l.r, l.o, 2) }
  else if (l.k === 'potion') { explode(s, p, l.x1, l.z1, l.r, l.dmg); s.zones.push({ id: ++s.seq, o: l.o, k: 'poison', x: l.x1, z: l.z1, r: 1.75, t0: t, end: t + 48, per: 8, dmg: 250, heal: 0, slowF: .6, burn: 0 }); ev(s, 'splash', l.x1, l.z1, l.r, l.o, 0) }
  else if (l.k === 'cauldron') { s.zones.push({ id: ++s.seq, o: l.o, k: 'acid', x: l.x1, z: l.z1, r: 3.2, t0: t, end: t + 90, per: 10, dmg: 340, heal: 0, slowF: .5, burn: 0 }); explode(s, p, l.x1, l.z1, l.r, 900); ev(s, 'splash', l.x1, l.z1, l.r, l.o, 1) }
}
function stepShots(s) {
  let P = s.players;
  for (let i = s.shots.length - 1; i >= 0; i--) {
    let sh = s.shots[i], o = P[sh.o], dead = false;
    if (sh.delay > 0) { sh.delay--; if (!o.alive || o.done) { s.shots.splice(i, 1); continue } sh.x = o.x + sh.dx * .5; sh.z = o.z + sh.dz * .5; sh.sx = sh.x; sh.sz = sh.z; continue }
    let n = Math.max(1, Math.ceil(sh.v / .22)), st = sh.v / n;
    for (let k = 0; k < n && !dead; k++) {
      // Lo scudo di Bastione torna dal proprietario.
      if (sh.back) {
        if (!o.alive || o.done) { dead = true; break }
        let ox = o.x - sh.x, oz = o.z - sh.z, d = Math.sqrt(ox * ox + oz * oz);
        if (d < .6) { dead = true; break }
        sh.dx = ox / d; sh.dz = oz / d;
      }
      let nx = sh.x + sh.dx * st, nz = sh.z + sh.dz * st;
      if (!sh.back && blockShot(tileAt(s, nx, nz))) {
        hitTile(s, nx, nz, sh.dmg);
        if (sh.bounce > sh.bounced) {
          sh.bounced++; ev(s, 'bounce', sh.x, sh.z, 0, sh.o);
          if (blockShot(tileAt(s, nx, sh.z))) sh.dx = -sh.dx; if (blockShot(tileAt(s, sh.x, nz))) sh.dz = -sh.dz;
          if (blockShot(tileAt(s, sh.x + sh.dx * st, sh.z + sh.dz * st))) { sh.dx = -sh.dx; sh.dz = -sh.dz }
          sh.hits = []; continue;
        }
        if (sh.k === 'shield') { sh.back = 1; sh.hits = []; continue }
        if (sh.boom) { explode(s, o, sh.x, sh.z, sh.boom, sh.dmg, q => slow(q, sh.slowF, sh.slowT)); ev(s, 'boom', sh.x, sh.z, sh.boom, sh.o, 3) }
        else ev(s, 'spark', nx, nz, 0, sh.o, sh.k === 'hail' ? 1 : 0);
        dead = true; break;
      }
      sh.x = nx; sh.z = nz; sh.trav += st;
      for (let q of P) {
        if (q.i === sh.o || !targetable(q) || sh.hits.includes(q.i)) continue;
        let ox = q.x - sh.x, oz = q.z - sh.z, rr = sh.r + R;
        if (ox * ox + oz * oz > rr * rr) continue;
        if (sh.boom) { explode(s, o, sh.x, sh.z, sh.boom, sh.dmg, q2 => slow(q2, sh.slowF, sh.slowT)); ev(s, 'boom', sh.x, sh.z, sh.boom, sh.o, 3); dead = true; break }
        let dmg = sh.dmg + (sh.grow ? sh.grow * Math.min(1, sh.trav / sh.range) : 0);
        if (sh.k === 'arrow' && sh.bounced) dmg *= 1.3;
        let d = damage(s, o, q, dmg, 0);
        if (d) { if (sh.slowF) slow(q, sh.slowF, sh.slowT); if (sh.heal && o.alive) { o.hp = Math.min(o.max, o.hp + sh.heal); ev(s, 'heal', o.x, o.z, sh.heal, o.i) } }
        sh.hits.push(q.i);
        if (!sh.pierce) { dead = true; break }
      }
      if (dead) break;
      if (!sh.back && sh.trav >= sh.range) {
        if (sh.k === 'shield') { sh.back = 1; sh.hits = [] }
        else { if (sh.boom) { explode(s, o, sh.x, sh.z, sh.boom, sh.dmg, q => slow(q, sh.slowF, sh.slowT)); ev(s, 'boom', sh.x, sh.z, sh.boom, sh.o, 3) } dead = true }
      }
      if (sh.back && sh.trav > sh.range * 3) dead = true;
    }
    if (dead) s.shots.splice(i, 1);
  }
}
function stepZones(s) {
  let t = s.tick;
  for (let i = s.zones.length - 1; i >= 0; i--) {
    let z = s.zones[i], o = s.players[z.o];
    if (t >= z.end) { s.zones.splice(i, 1); continue }
    if ((t - z.t0) % z.per) continue;
    for (let q of s.players) {
      if (!q.alive || q.done) continue;
      let dx = q.x - z.x, dz = q.z - z.z; if (dx * dx + dz * dz > (z.r + R * .5) * (z.r + R * .5)) continue;
      if (q === o) { if (z.heal && q.hp < q.max) { q.hp = Math.min(q.max, q.hp + z.heal); ev(s, 'heal', q.x, q.z, z.heal, q.i) } continue }
      if (q.fly || q.leap) continue;
      let d = damage(s, o, q, z.dmg, 4); if (d && z.slowF) slow(q, z.slowF, 14);
    }
  }
}
function stepLobs(s) {
  for (let i = s.lobs.length - 1; i >= 0; i--) { let l = s.lobs[i]; if (s.tick - l.t0 >= l.dur) { landLob(s, l); s.lobs.splice(i, 1) } }
}
function respawn(s, p) {
  let best = 0, bd = -1;
  for (let k = 0; k < SPAWNS.length; k++) {
    let [x, z] = SPAWNS[k], md = 1e9;
    for (let q of s.players) if (q !== p && q.alive && !q.done) { let dx = q.x - x, dz = q.z - z; md = Math.min(md, dx * dx + dz * dz) }
    md += roll(p.seed, s.tick, k) * 4;
    if (md > bd) { bd = md; best = k }
  }
  let [x, z] = nearestWalk(s, SPAWNS[best][0], SPAWNS[best][1]);
  p.x = p.px = x; p.z = p.pz = z; p.alive = true; p.hp = p.max; p.ammo = 3; p.rel = 0; p.imm = SPAWN_IMM; p.spawnT = s.tick;
  p.lastHurt = -99; p.burnT = 0; p.slowT = 0; p.stun = 0; p.b.path = []; p.b.wp = null; p.b.think = 0;
  ev(s, 'spawn', x, z, 0, p.i);
}
function step(r, s, maps) {
  let t = ++s.tick, P = s.players;
  for (let p of P) {
    p.px = p.x; p.pz = p.z;
    if (p.done) continue;
    p.cpu = cpuAt(r, p.id, t);
    if (!p.alive) { if (t >= p.respawnAt) respawn(s, p); else continue }
    let hero = H[p.h], evt = 0;
    if (p.cpu) { let d = bot(s, p); p.move = d.move; evt = d.evt }
    else { let m = maps.get(p.id)?.get(t); if (m !== undefined) { if (m >= 8192) evt = m; else p.move = m } }
    if (p.imm > 0) p.imm--; if (p.stun > 0) p.stun--; if (p.slowT > 0) { if (--p.slowT === 0) p.slowF = 1 } if (p.haste > 0) p.haste--; if (p.atkCd > 0) p.atkCd--;
    // Bruciatura
    if (p.burnT > 0) { p.burnT--; if (p.burnT % 10 === 0) damage(s, P[p.burnBy] || null, p, p.burnD, 5); if (!p.alive) continue }
    // Munizioni e cura
    if (p.ammo < 3) { p.rel += DT; let need = hero.reload; if (p.rel >= need) { p.rel -= need; p.ammo++ } } else p.rel = 0;
    let quiet = t - Math.max(p.lastHurt, p.lastAtk), delay = p.h === 2 ? 30 : REGEN_DELAY;
    if (p.hp < p.max && quiet > delay) p.hp = Math.min(p.max, p.hp + p.max * .0065);
    if (p.h === 6 && p.hp < p.max) p.hp = Math.min(p.max, p.hp + p.max * .0008);
    // Super speciali in corso
    if (p.leap) {
      let k = (t - p.leap.t0) / p.leap.dur;
      if (k >= 1) { p.x = p.leap.x1; p.z = p.leap.z1; p.leap = null; collide(s, p); explode(s, p, p.x, p.z, 2.4, 1300, q => { q.stun = Math.max(q.stun, 20) }); blastTiles(s, p.x, p.z, 1.6, 1300, false); ev(s, 'slam', p.x, p.z, 2.4, p.i) }
      else { p.x = p.leap.x0 + (p.leap.x1 - p.leap.x0) * k; p.z = p.leap.z0 + (p.leap.z1 - p.leap.z0) * k }
      continue;
    }
    if (p.dash) {
      let d = p.dash, nx = p.x + d.dx * d.v, nz = p.z + d.dz * d.v;
      if (blockWalk(tileAt(s, nx, nz))) { if (p.h === 1) blastTiles(s, nx, nz, .4, 1100, false); p.dash = null; continue }
      p.x = nx; p.z = nz; collide(s, p);
      for (let q of P) {
        if (q === p || !targetable(q) || d.hits.includes(q.i)) continue;
        let ox = q.x - p.x, oz = q.z - p.z; if (ox * ox + oz * oz > 1.05 * 1.05) continue;
        d.hits.push(q.i); damage(s, p, q, d.dmg, 3);
        if (d.push && q.alive) { q.x += d.dx * 1.5; q.z += d.dz * 1.5; collide(s, q); q.stun = Math.max(q.stun, 8) }
      }
      if (--d.left <= 0) p.dash = null;
      continue;
    }
    if (p.fly) {
      if (t >= p.fly.end) {
        p.fly = null;[p.x, p.z] = nearestWalk(s, p.x, p.z); collide(s, p);
        explode(s, p, p.x, p.z, 2.6, 1400, q => burn(q, p, 100, 30)); blastTiles(s, p.x, p.z, 1.8, 1400, false); ev(s, 'slam', p.x, p.z, 2.6, p.i, 1);
      }
    }
    // Eventi: attacco o super
    if (evt && p.stun <= 0) {
      let a = AIM[evt >> 5 & 127], frac = ((evt & 31) + 1) / 32;
      if (evt & 4096) { if (p.sup >= 1 && !p.fly) superMove(s, p, a[0], a[1], frac) }
      else if (p.ammo >= 1 && p.atkCd <= 0 && !p.fly) { p.ammo--; p.atkCd = 6; attack(s, p, a[0], a[1], frac) }
    }
    if (p.leap || p.dash) continue;
    // Movimento
    if (p.stun <= 0 && p.move > 0) {
      let dir = MOVE[p.move - 1], sp = hero.speed * (p.slowT > 0 ? p.slowF : 1) * (p.haste > 0 ? 1.15 : 1) * (p.h === 11 && inBush(s, p) ? 1.2 : 1) * (p.fly ? 1.55 : 1) * DT / 1000;
      p.x += dir[0] * sp; p.z += dir[1] * sp;
      if (!p.shotT || t - p.shotT > 6) { p.fx = dir[0]; p.fz = dir[1] }
    }
    if (p.fly) { if (p.x < .5) p.x = .5; if (p.z < .5) p.z = .5; if (p.x > MAP_W - .5) p.x = MAP_W - .5; if (p.z > MAP_H - .5) p.z = MAP_H - .5 }
    else collide(s, p);
  }
  stepShots(s); stepLobs(s); stepZones(s);
  // Miniere: una gemma a turno da ciascuna.
  let alive = P.filter(p => !p.done).length;
  for (let k = 0; k < MINES.length; k++) if (t >= s.mineT[k]) { s.mineT[k] = t + mineEvery(alive); spawnGem(s, MINES[k].x, MINES[k].z, 1, 2.3, 8); ev(s, 'mine', MINES[k].x, MINES[k].z, k) }
  // Raccolta delle gemme
  for (let i = s.gems.length - 1; i >= 0; i--) {
    let g = s.gems[i]; if (t < g.t + 8) continue;
    let best = null, bd = PICK_R * PICK_R;
    for (let p of P) { if (!p.alive || p.done || p.leap || p.fly) continue; let dx = p.x - g.x, dz = p.z - g.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = p } }
    if (best) { best.gems++; best.gemTotal++; best.pickT = t; s.gems.splice(i, 1); ev(s, 'gem', g.x, g.z, best.gems, best.i) }
  }
  // Traguardo: 10 gemme
  for (let p of P) if (!p.done && p.alive && p.gems >= GOAL && !s.end) {
    p.done = t; p.place = ++s.nfin; p.alive = false; ev(s, 'finish', p.x, p.z, p.place, p.i);
    if (s.nfin >= s.need) s.end = t;
  }
  if (!s.end && t >= TICKS) s.end = t;
}

// ---------------------------------------------------------------------------------------------
// CPU: macchina a stati per ruolo (raccogliere, combattere, ritirarsi, difendere le gemme, cacciare).
// ---------------------------------------------------------------------------------------------
const PREF = { tank: .25, ranged: .78, mage: .7, dragon: .55, thrower: .82, balanced: .6 };
function bfs(s, sx, sz, gx, gz) {
  let W = MAP_W, start = Math.floor(sz) * W + Math.floor(sx), goal = Math.floor(gz) * W + Math.floor(gx);
  if (start === goal || goal < 0 || goal >= s.tiles.length) return [];
  let prev = new Int16Array(s.tiles.length).fill(-1), q = [start], head = 0; prev[start] = start;
  while (head < q.length) {
    let c = q[head++]; if (c === goal) break;
    let cx = c % W, cz = (c - cx) / W;
    for (let k = 0; k < 8; k++) {
      let dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k], nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= MAP_H) continue;
      let n = nz * W + nx; if (prev[n] !== -1 || blockWalk(s.tiles[n])) continue;
      if (dx && dz && (blockWalk(s.tiles[cz * W + nx]) || blockWalk(s.tiles[nz * W + cx]))) continue;
      prev[n] = c; q.push(n);
    }
  }
  if (prev[goal] === -1) return [];
  let path = [], c = goal; while (c !== start && path.length < 200) { path.push(c); c = prev[c] } path.reverse();
  return path.map(c => [c % W + .5, Math.floor(c / W) + .5]);
}
function nearestEnemy(s, p, vis) {
  let best = null, bd = 1e9;
  for (let q of s.players) { if (q === p || !targetable(q) || (vis && !brawlVisible(s, p, q))) continue; let dx = q.x - p.x, dz = q.z - p.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = q } }
  return best ? [best, Math.sqrt(bd)] : [null, 1e9];
}
function bot(s, p) {
  let b = p.b, t = s.tick, hero = H[p.h], role = hero.role, out = { move: 0, evt: 0 };
  if (b.fireCd > 0) b.fireCd--;
  let react = Math.round(11 - 7 * p.skill);
  if (--b.think <= 0) { b.think = react + (roll(p.seed, t, 1) * 3 | 0); decide(s, p) }
  // Movimento verso il prossimo punto del percorso
  let mx = 0, mz = 0;
  if (b.wp) {
    let dx = b.wp[0] - p.x, dz = b.wp[1] - p.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < .35) { b.wp = b.path.length ? b.path.shift() : null; }
    else { mx = dx / d; mz = dz / d }
  }
  if (b.hold) { mx = b.hold[0]; mz = b.hold[1] }
  // Schivata laterale dei proiettili in arrivo
  if (b.dodge > 0) { b.dodge--; mx += b.dx * 1.4; mz += b.dz * 1.4 }
  else if (roll(p.seed, t, 2) < .15 + .6 * p.skill) {
    for (let sh of s.shots) {
      if (sh.o === p.i || sh.delay > 0) continue;
      let ox = p.x - sh.x, oz = p.z - sh.z, d2 = ox * ox + oz * oz; if (d2 > 16) continue;
      let along = ox * sh.dx + oz * sh.dz; if (along <= 0) continue;
      let px = ox - sh.dx * along, pz = oz - sh.dz * along; if (px * px + pz * pz > 1.1) continue;
      let side = px * -sh.dz + pz * sh.dx >= 0 ? 1 : -1; b.dx = -sh.dz * side; b.dz = sh.dx * side; b.dodge = 5 + (p.skill * 5 | 0); break;
    }
  }
  let ml = Math.sqrt(mx * mx + mz * mz);
  if (ml > .1) out.move = nearestDir(MOVE, mx / ml, mz / ml) + 1;
  // Attacco
  let tgt = b.tgt >= 0 ? s.players[b.tgt] : null;
  if (tgt && targetable(tgt) && brawlVisible(s, p, tgt) && p.stun <= 0) {
    let dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.sqrt(dx * dx + dz * dz), thrower = role === 'thrower';
    // Anticipo del bersaglio (solo le CPU brave)
    let lead = p.skill > .55 ? Math.min(.6, d / 18) * (p.skill - .4) * 2 : 0, tm = MOVE[(tgt.move || 1) - 1];
    if (tgt.move > 0) { dx += tm[0] * H[tgt.h].speed * lead; dz += tm[1] * H[tgt.h].speed * lead; d = Math.sqrt(dx * dx + dz * dz) }
    let err = (roll(p.seed, t, 7) - .5) * (1 - p.skill) * .7, [ax, az] = rot(dx / (d || 1), dz / (d || 1), err);
    let sup = p.sup >= 1 && wantSuper(s, p, tgt, d);
    if (sup && b.fireCd <= 0) { out.evt = eventMask(true, ax, az, Math.min(1, d / hero.supRange)); b.fireCd = 10 }
    else if (p.ammo >= 1 && b.fireCd <= 0 && d < hero.range * (role === 'tank' ? 1.05 : .98) && (thrower || los(s, p.x, p.z, tgt.x, tgt.z))) {
      let keep = p.ammo >= 2 || p.aggr > .5 || d < hero.range * .6;
      if (keep && roll(p.seed, t, 8) < .35 + .45 * p.skill) { out.evt = eventMask(false, ax, az, Math.min(1, d / hero.range)); b.fireCd = Math.round(14 - 8 * p.skill) }
    }
  } else if (p.sup >= 1 && p.h === 8 && p.hp < p.max * .35) { out.evt = eventMask(true, p.fx || 1, p.fz, 1); }
  // L'evento sostituisce il movimento di questo tick solo per gli umani; le CPU fanno entrambe le cose.
  return out;
}
function wantSuper(s, p, q, d) {
  switch (p.h) {
    case 0: return d < 6.5 && d > 1.2;
    case 1: return d < 5;
    case 2: return d < 6;
    case 3: return d < 12 && los(s, p.x, p.z, q.x, q.z);
    case 4: return d < 3.8;
    case 5: return d < 8 && los(s, p.x, p.z, q.x, q.z);
    case 6: return d < 4.5 || p.hp < p.max * .5;
    case 7: return d < 7.5;
    case 8: return d < 5 || p.hp < p.max * .35;
    case 9: return d < 8;
    case 10: return d < 7.5;
    case 11: return d < 5.5 && clearPath(s, p.x, p.z, q.x, q.z) && (q.hp < 1500 || p.aggr > .4);
  }
  return false;
}
function goTo(s, p, x, z) {
  let b = p.b;[x, z] = nearestWalk(s, x, z); b.gx = x; b.gz = z; b.hold = null;
  if (clearPath(s, p.x, p.z, x, z)) { b.path = []; b.wp = [x, z]; return }
  let path = bfs(s, p.x, p.z, x, z);
  if (!path.length) { b.path = []; b.wp = null; return }
  // Accorcia il percorso: punta al punto più lontano raggiungibile in linea retta.
  let k = 0; for (let j = Math.min(path.length - 1, 7); j > 0; j--) if (clearPath(s, p.x, p.z, path[j][0], path[j][1])) { k = j; break }
  b.wp = path[k]; b.path = path.slice(k + 1, k + 6);
}
function decide(s, p) {
  let b = p.b, hero = H[p.h], role = hero.role, hpf = p.hp / p.max;
  let [near, nd] = nearestEnemy(s, p, true);
  // Bersaglio: vicino, ferito, e soprattutto chi porta tante gemme.
  let tgt = null, ts = -1e9;
  for (let q of s.players) {
    if (q === p || !targetable(q) || !brawlVisible(s, p, q)) continue;
    let dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz);
    let sc = -d * (1.2 - p.aggr * .4) + q.gems * (.9 + p.aggr) + (1 - q.hp / q.max) * 4 + (q.i === b.tgt ? 2 : 0);
    if (d > hero.range + 7 + p.aggr * 4) sc -= 30;
    if (sc > ts) { ts = sc; tgt = q }
  }
  b.tgt = tgt ? tgt.i : -1;
  // Gemma più conveniente (vicina e lontana dai nemici)
  let gem = null, gs = -1e9;
  for (let g of s.gems) {
    if (s.tick < g.t) continue;
    let dx = g.x - p.x, dz = g.z - p.z, d = Math.sqrt(dx * dx + dz * dz), danger = 0;
    for (let q of s.players) { if (q === p || !targetable(q)) continue; let ex = g.x - q.x, ez = g.z - q.z, e = Math.sqrt(ex * ex + ez * ez); if (e < 4) danger += 4 - e }
    let sc = -d - danger * (1.5 - p.aggr);
    if (sc > gs) { gs = sc; gem = g }
  }
  let defend = p.gems >= 6, st;
  if (hpf < .33 && near && nd < 8) st = 'retreat';
  else if (defend && near && nd < 5.5) st = hpf < .6 ? 'retreat' : 'fight';
  else if (tgt && (Math.sqrt(sq(tgt.x - p.x) + sq(tgt.z - p.z)) < hero.range + 3 + p.aggr * 3 || tgt.gems >= 5) && !(defend && gem)) st = 'fight';
  else if (gem) st = 'gems';
  else if (tgt) st = 'fight';
  else st = 'hunt';
  b.st = st;
  if (st === 'retreat') {
    // Scappa dal nemico più vicino, preferendo cespugli e muri tra sé e lui.
    let bx = p.x, bz = p.z, best = -1e9;
    for (let k = 0; k < 12; k++) {
      let a = k * TAU / 12, x = p.x + dcos(a) * 5, z = p.z + dsin(a) * 5; if (!walkable(s, x, z) || x < 1 || z < 1 || x > MAP_W - 1 || z > MAP_H - 1) continue;
      let ex = x - near.x, ez = z - near.z, sc = Math.sqrt(ex * ex + ez * ez) + (tileAt(s, x, z) === 3 ? 3 : 0) + (los(s, x, z, near.x, near.z) ? 0 : 2.5);
      if (sc > best) { best = sc; bx = x; bz = z }
    }
    goTo(s, p, bx, bz); return;
  }
  if (st === 'gems') { goTo(s, p, gem.x, gem.z); return }
  if (st === 'hunt') {
    // Verso la miniera più vicina, oppure verso chi ha più gemme.
    let rich = null; for (let q of s.players) if (q !== p && targetable(q) && q.gems >= 3 && (!rich || q.gems > rich.gems)) rich = q;
    if (rich && p.aggr > .35) { goTo(s, p, rich.x, rich.z); return }
    let mine = MINES[0], md = 1e9; for (let mn of MINES) { let d = sq(mn.x - p.x) + sq(mn.z - p.z) + roll(p.seed, Math.floor(s.tick / 200), mn.x | 0) * 60; if (d < md) { md = d; mine = mn } }
    goTo(s, p, mine.x + (roll(p.seed, s.tick, 3) - .5) * 4, mine.z + (roll(p.seed, s.tick, 4) - .5) * 4); return;
  }
  // Combattimento: distanza preferita per ruolo, con un po' di movimento laterale.
  let dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.sqrt(dx * dx + dz * dz) || 1, ux = dx / d, uz = dz / d;
  let want = hero.range * PREF[role] * (1 - p.aggr * .2);
  if (role === 'tank' || role === 'dragon') want = Math.min(want, hero.range * .55);
  if (gem && Math.sqrt(sq(gem.x - p.x) + sq(gem.z - p.z)) < 3 && p.aggr < .7) { goTo(s, p, gem.x, gem.z); return }
  if (!los(s, p.x, p.z, tgt.x, tgt.z) && role !== 'thrower') { goTo(s, p, tgt.x, tgt.z); return }
  if (--b.strafeT <= 0) { b.strafe = roll(p.seed, s.tick, 5) < .5 ? -1 : 1; b.strafeT = 3 + (roll(p.seed, s.tick, 6) * 4 | 0) }
  let radial = d > want + .8 ? 1 : d < want - .8 ? -1 : 0, side = .55 + p.skill * .35;
  let mx = ux * radial - uz * b.strafe * side, mz = uz * radial + ux * b.strafe * side;
  // Nova cerca i cespugli per avvicinarsi di nascosto.
  if (p.h === 11 && d > 4) for (let k = 0; k < 8; k++) { let a = k * TAU / 8, x = p.x + dcos(a) * 2, z = p.z + dsin(a) * 2; if (tileAt(s, x, z) === 3 && sq(x - tgt.x) + sq(z - tgt.z) < d * d) { mx += dcos(a) * .8; mz += dsin(a) * .8; break } }
  let l = Math.sqrt(mx * mx + mz * mz);
  if (l < .1) { b.wp = null; b.path = []; b.hold = null; return }
  let nx = p.x + mx / l * 1.6, nz = p.z + mz / l * 1.6;
  if (!clearPath(s, p.x, p.z, nx, nz)) { b.strafe = -b.strafe; nx = p.x + ux * radial * 1.6; nz = p.z + uz * radial * 1.6; if (!clearPath(s, p.x, p.z, nx, nz)) { goTo(s, p, tgt.x, tgt.z); return } }
  b.hold = null; b.path = []; b.wp = [nx, nz];
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function brawlSim(r, now, extraId = '', extra = []) {
  useMap(mapFor(r));
  let m = r.mini, tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.brawlInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].map(([tick, mask]) => ({ tick, mask })).sort((a, b) => a.tick - b.tick) }
  let key = m.brawlKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}) + '|' + JSON.stringify(m.brawlHeroes || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
  let c = caches.get(key);
  if (!c || c.sig !== sig || c.sim.tick > tick) {
    let maps = new Map(Object.entries(all).map(([id, a]) => [id, new Map(a.map(v => [v.tick, v.mask]))]));
    let from = Infinity;
    if (c) {
      if (c.sim.tick > tick) from = tick + 1;
      for (let [id, bm] of maps) { let a = c.maps.get(id) || new Map(); if (a.size === bm.size) continue; for (let [t, v] of bm) if (t <= c.sim.tick && a.get(t) !== v) from = Math.min(from, t) }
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
export function brawlClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza
// ---------------------------------------------------------------------------------------------
// Scelta del personaggio (30 s), poi la partita.
export function brawlStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'brawlPick'; m.parallelInputs = false;
  m.brawlPickKey = r.code + ':pick:' + r.round + ':' + m.seed + ':' + now; m.brawlIds = r.order.slice();
  m.pickAt = now; m.pickUntil = now + PICK_MS; m.brawlHeroes = {}; m.brawlPicked = {};
  // Le CPU scelgono subito, cercando di non ripetersi.
  let used = new Set();
  for (let id of r.order) if (r.players[id].cpu) {
    let start = Math.floor(unit(hash(m.brawlPickKey + '|' + id)) * H.length), h = start;
    for (let k = 0; k < H.length; k++) { let c = (start + k * 5) % H.length; if (!used.has(c)) { h = c; break } }
    used.add(h); m.brawlHeroes[id] = h; m.brawlPicked[id] = true;
  }
  for (let id of r.order) if (!r.players[id].cpu) m.brawlHeroes[id] = Math.floor(unit(hash(m.brawlPickKey + '|h|' + id)) * H.length);
}
export function brawlPick(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'brawl' && m.stage === 'brawlPick' && m.brawlIds.includes(actor) && a.key === m.brawlPickKey && Number.isInteger(a.hero) && a.hero >= 0 && a.hero < H.length, 'Scelta non valida.');
  m.brawlHeroes[actor] = a.hero; if (a.lock) m.brawlPicked[actor] = true;
}
export function brawlPickDue(r, now) {
  let m = r.mini;
  return r.phase === 'mini' && m?.stage === 'brawlPick' && (now >= m.pickUntil || (now >= m.pickAt + 2500 && m.brawlIds.every(id => m.brawlPicked[id] || r.players[id]?.cpu)));
}
export function brawlBegin(r, now) {
  let m = r.mini;
  check(brawlPickDue(r, now), 'Scelta in corso.');
  m.stage = 'brawlPlay'; m.parallelInputs = r.code !== 'LOCALE';
  m.brawlKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  m.startsAt = now + (r.code === 'LOCALE' ? 4500 : 6500); m.deadline = m.startsAt + BRAWL_MS;
  m.brawlInputs = Object.fromEntries(m.brawlIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function brawlInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'brawl' && m.stage === 'brawlPlay' && !r.players[actor]?.cpu && a.key === m.brawlKey && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.max(1, Math.floor((now - m.startsAt) / DT) + 8)), map = new Map((m.brawlInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && brawlValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.brawlInputs[actor] = [...map].map(([tick, mask]) => ({ tick, mask })).sort((x, y) => x.tick - y.tick);
}
// Classifica: chi ha raggiunto 10 gemme in ordine di arrivo, poi gli altri per gemme in mano
// (a parità di gemme decide lo spareggio con i dadi di Star Party: score uguale).
export function brawlRows(r, s) {
  return s.players.map(p => ({ id: p.id, hero: p.h, finished: !!p.done, place: p.place, gems: p.done ? GOAL : p.gems, kills: p.kills, deaths: p.deaths, damage: p.dealt, gemTotal: p.gemTotal, time: p.done ? p.done * DT : 0, score: p.done ? 1000 - p.place : p.gems }))
    .sort((a, b) => b.score - a.score || 0)
    .map((v, i) => ({ ...v, arrived: v.finished }));
}
export function brawlComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.stage !== 'brawlPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = brawlSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + 2600;
}
export function brawlEnd(r, now) {
  let m = r.mini;
  check(brawlComplete(r, now), 'Partita ancora in corso.');
  let s = brawlSim(r, Math.min(now, m.deadline));
  m.revealRows = brawlRows(r, s); m.stage = 'brawlRecap'; m.revealAt = now; r.nextAt = now + RECAP;
}
export function brawlRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'brawlRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}
// Pilota automatico per i test (#brawlbot): usa la stessa IA delle CPU sul giocatore locale.
export function brawlAutoPlay(s, id, mem) {
  let p = s.players.find(q => q.id === id); if (!p || !p.alive || p.done) return null;
  let q = { ...p, b: mem.b || clone(p.b) }, i = s.players.indexOf(p); s.players[i] = q; let out; try { out = bot(s, q) } finally { s.players[i] = p } mem.b = q.b; return out;
}

// =============================================================================================
// Vista: scelta del personaggio, arena 3D, comandi, audio e interfaccia
// =============================================================================================
let view = null, pick = null;
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtClock = ms => { let n = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d };
const ROLE_ICON = { tank: '🛡️', ranged: '🎯', mage: '🔮', dragon: '🐉', thrower: '💣', balanced: '⚖️' };
const STAT = h => ({ hp: h.hp / 6600, dmg: h.dmgShow / 1600, range: h.range / 11, reload: clamp(1 - (h.reload - 900) / 1300, .12, 1), speed: clamp((h.speed - 2.8) / .9, .12, 1) });
const isPoint = h => [9, 10].includes(h), isPointSuper = h => [0, 6, 7, 9, 10].includes(h), isCone = h => [0, 8].includes(h);
// Forma di attacco e super sul terreno (usata dal mirino in partita e dall'anteprima nella scelta).
function shapeOf(h, sup) {
  let hero = H[h], range = sup ? hero.supRange : hero.range;
  if (sup ? isPointSuper(h) : isPoint(h)) return { k: 'spot', range, rad: sup ? { 0: 2.4, 6: 2.7, 7: 3, 9: 3.2, 10: 3.2 }[h] : h === 9 ? 1.7 : h === 10 ? 1.75 : 1.5 };
  if (!sup && isCone(h)) return { k: 'cone', range, half: h === 0 ? .6 : .45 };
  if (sup && h === 4) return { k: 'ring', range };
  return { k: 'line', range, w: sup && h === 2 ? 2.6 : sup && h === 3 ? .5 : h === 2 || (sup && h === 5) ? 1.6 : h === 11 && !sup ? .8 : sup && (h === 1 || h === 11) ? 1 : .4 };
}

const css = `
.bw-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.bw-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:2px 0 10px}
.bw-head h1{font-size:clamp(1.8rem,4vw,3.3rem);margin:2px 0;line-height:1;background:linear-gradient(180deg,#fff,#e6b8ff 45%,#9b5cff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(40,10,80,.55))}
.bw-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff8c8,#ffcf3a);-webkit-background-clip:text;background-clip:text}
.bw-head p{margin:4px 0 0;color:#d8d0f4;font-size:.88rem}
.bw-clock{padding:8px 16px;border-radius:16px;text-align:center;min-width:120px;background:linear-gradient(180deg,rgba(60,36,110,.92),rgba(24,14,50,.94));border:1px solid rgba(230,200,255,.45);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.bw-clock b{display:block;font-size:1.55rem;color:#fff1b8;font-variant-numeric:tabular-nums}.bw-clock small{font-size:.62rem;letter-spacing:.12em;opacity:.85}
.bw-world{position:relative;height:clamp(440px,74vh,820px);overflow:hidden;border-radius:24px;border:2px solid rgba(230,200,255,.55);background:#2c5a3a;box-shadow:0 14px 40px rgba(0,0,0,.45);isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:crosshair}
.bw-world canvas.bw-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.bw-labels,.bw-nums{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.bw-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;transform:translate(-50%,-100%);will-change:transform}
.bw-pic{position:relative;width:34px;height:34px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1rem}
.bw-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.bw-tag.me .bw-pic{width:40px;height:40px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.bw-name{padding:1px 7px 2px;border-radius:999px;font-size:.64rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(14,10,34,.78);border:2px solid var(--ink,#fff);text-shadow:0 1px 2px #000;max-width:120px;overflow:hidden;text-overflow:ellipsis}
.bw-name i{font-style:normal}
.bw-tag.me .bw-name{background:var(--ink,#fff);color:#10131f;text-shadow:none}
.bw-hp{position:relative;width:64px;height:9px;border-radius:5px;background:rgba(10,6,24,.8);border:1.5px solid rgba(255,255,255,.85);overflow:hidden;box-shadow:0 2px 5px rgba(0,0,0,.4)}
.bw-hp i{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(180deg,#ff8b8b,#e8263c);transform-origin:left;transition:transform .12s}
.bw-tag.me .bw-hp i{background:linear-gradient(180deg,#a6ff9b,#2fcf4b)}
.bw-hp b{position:absolute;inset:0;font-size:.5rem;line-height:7px;text-align:center;color:#fff;text-shadow:0 0 2px #000,0 0 2px #000;font-weight:900}
.bw-ammo{display:flex;gap:2px;width:64px}.bw-ammo i{flex:1;height:5px;border-radius:2px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.5);overflow:hidden;position:relative}.bw-ammo i:after{content:'';position:absolute;inset:0;background:#ffb02e;transform:scaleX(var(--f,0));transform-origin:left}
.bw-carry{display:none;padding:1px 7px;border-radius:9px;background:linear-gradient(180deg,#f7d7ff,#b45cff);color:#2c0b4d;font-weight:1000;font-size:.72rem;border:2px solid #fff;box-shadow:0 0 12px #c97dff;white-space:nowrap}
.bw-tag.top .bw-carry{display:block;animation:bw-bob 1s ease-in-out infinite}
.bw-gemc{font-size:.62rem;font-weight:900;color:#f3dcff;text-shadow:0 1px 2px #000}
@keyframes bw-bob{50%{transform:translateY(-3px)}}
.bw-num{position:absolute;left:0;top:0;font-weight:1000;font-size:1.05rem;color:#fff;-webkit-text-stroke:1.2px #4a0012;text-shadow:0 2px 0 #4a0012;pointer-events:none;white-space:nowrap;will-change:transform,opacity}
.bw-num.me{color:#ff5468;-webkit-text-stroke-color:#fff}.bw-num.heal{color:#7dff8a;-webkit-text-stroke-color:#06380d}.bw-num.gem{color:#f0b8ff;-webkit-text-stroke-color:#3a0d5a}.bw-num.big{font-size:1.35rem}
.bw-top{position:absolute;z-index:4;top:8px;left:8px;right:8px;display:flex;gap:6px;align-items:flex-start;pointer-events:none;justify-content:center}
.bw-board{display:flex;gap:4px;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 210px)}
.bw-chip{display:flex;align-items:center;gap:4px;padding:3px 8px 3px 3px;border-radius:999px;background:rgba(14,10,34,.7);border:2px solid var(--ink,#fff);font-weight:1000;font-size:.8rem;box-shadow:0 3px 10px rgba(0,0,0,.3);transition:transform .2s}
.bw-chip span{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--ink,#fff);font-size:.72rem}
.bw-chip.me{background:rgba(60,30,110,.85);box-shadow:0 0 0 2px #fff,0 3px 10px rgba(0,0,0,.3)}
.bw-chip.done{background:linear-gradient(180deg,rgba(255,220,120,.9),rgba(200,140,20,.9));color:#3a2400}
.bw-chip.lead{transform:scale(1.08)}
.bw-timer{position:absolute;z-index:4;top:8px;left:8px;padding:5px 12px;border-radius:14px;background:rgba(14,10,34,.72);border:1px solid rgba(255,255,255,.3);text-align:center;pointer-events:none}
.bw-timer b{display:block;font-size:1.3rem;color:#fff1b8;font-variant-numeric:tabular-nums;line-height:1}.bw-timer small{font-size:.5rem;letter-spacing:.14em;opacity:.8}
.bw-timer.hurry b{color:#ff7b7b;animation:bw-bob .5s infinite}
.bw-mine{position:absolute;z-index:4;top:54px;left:8px;padding:5px 11px;border-radius:14px;background:linear-gradient(180deg,rgba(120,50,190,.88),rgba(50,16,100,.9));border:2px solid #f0c8ff;font-weight:1000;pointer-events:none;text-align:center}
.bw-mine b{font-size:1.25rem}.bw-mine small{display:block;font-size:.5rem;letter-spacing:.14em;opacity:.85}
.bw-feed{position:absolute;z-index:4;right:8px;top:8px;display:grid;gap:4px;justify-items:end;pointer-events:none;max-width:44%}
.bw-feed div{padding:3px 9px;border-radius:10px;background:rgba(14,10,34,.75);font-size:.7rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;border-left:4px solid var(--ink,#fff);animation:bw-in .25s}
@keyframes bw-in{from{transform:translateX(20px);opacity:0}}
.bw-map{position:absolute;z-index:4;right:8px;bottom:8px;width:144px;height:112px;border-radius:10px;border:2px solid rgba(255,255,255,.55);background:rgba(10,20,14,.6);box-shadow:0 4px 12px rgba(0,0,0,.4);pointer-events:none}
.bw-banner{position:absolute;z-index:6;top:26%;left:50%;transform:translate(-50%,-50%);padding:9px 22px;border-radius:18px;background:linear-gradient(180deg,rgba(255,250,235,.96),rgba(240,200,255,.96));color:#3a0f5c;font-size:clamp(1rem,3vw,1.8rem);font-weight:1000;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:none;display:none;white-space:nowrap;animation:bw-pop .35s cubic-bezier(.2,1.5,.4,1)}
.bw-banner.bad{background:linear-gradient(180deg,#ffe0d6,#ff9b7a);color:#5a1406}.bw-banner.good{background:linear-gradient(180deg,#f3e8ff,#c58bff);color:#2c0650}.bw-banner.gold{background:linear-gradient(180deg,#fff7d0,#ffcf3a);color:#4a2a00}
@keyframes bw-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.bw-count{position:absolute;inset:0;z-index:7;display:none;place-items:center;pointer-events:none}
.bw-count span{font-size:clamp(4rem,14vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #3a0f5c;text-shadow:0 8px 0 #3a0f5c,0 0 40px rgba(200,120,255,.85);animation:bw-beat 1s infinite}
@keyframes bw-beat{0%{transform:scale(1.35);opacity:.2}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
.bw-intro{position:absolute;inset:0;z-index:7;display:none;place-items:center;pointer-events:none;background:radial-gradient(circle,rgba(40,10,80,.55),rgba(6,4,20,.85))}
.bw-intro-card{text-align:center;width:min(760px,94%)}
.bw-intro h2{margin:0 0 4px;font-size:clamp(1.6rem,5vw,3rem);color:#fff;-webkit-text-stroke:2px #3a0f5c;text-shadow:0 5px 0 #3a0f5c}
.bw-intro p{margin:0 0 12px;color:#f0dcff;font-weight:800;font-size:.9rem}
.bw-vs{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.bw-vs div{width:clamp(78px,16vw,108px);padding:8px 4px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.04));border:2px solid var(--ink,#fff);animation:bw-drop .5s backwards;animation-delay:var(--d,0s)}
.bw-vs div b{display:block;font-size:1.9rem}.bw-vs div span{display:block;font-size:.72rem;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bw-vs div small{font-size:.6rem;opacity:.85}
@keyframes bw-drop{from{transform:translateY(-30px) scale(.7);opacity:0}}
.bw-dead{position:absolute;inset:0;z-index:5;display:none;place-items:center;pointer-events:none;background:radial-gradient(circle,transparent 30%,rgba(60,0,10,.55));}
.bw-dead div{padding:12px 22px;border-radius:18px;background:rgba(20,6,12,.82);text-align:center;font-weight:1000;font-size:1.2rem;border:2px solid #ff7b8b}.bw-dead small{display:block;font-size:.75rem;opacity:.8;font-weight:700}
.bw-flash{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(circle,transparent 45%,rgba(255,30,50,.55));transition:opacity .25s}
.bw-pad{position:absolute;z-index:8;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.16) 0 30%,rgba(20,14,40,.5) 70%);border:2px solid rgba(255,255,255,.45);box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none}
.bw-move{left:14px;bottom:14px;width:128px;height:128px}
.bw-atk{right:18px;bottom:18px;width:112px;height:112px;background:radial-gradient(circle,rgba(255,170,60,.3) 0 30%,rgba(60,20,10,.5) 70%);border-color:rgba(255,210,150,.7)}
.bw-sup{right:142px;bottom:24px;width:84px;height:84px;background:radial-gradient(circle,rgba(255,230,90,.25) 0 30%,rgba(40,30,10,.55) 70%);border-color:rgba(255,240,170,.6)}
.bw-auto{position:absolute;z-index:8;right:32px;bottom:152px;width:64px;height:64px;border-radius:50%!important;padding:0!important;min-height:0!important;display:grid;place-items:center;align-content:center;gap:0;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.35),rgba(255,90,90,.45) 45%,rgba(90,10,30,.75))!important;border:2px solid rgba(255,190,190,.8)!important;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.bw-auto .bw-key{display:none;position:absolute;top:-6px;right:-6px;font-style:normal;font-size:.6rem;font-weight:1000;background:#fff;color:#1a0f33;border-radius:6px;padding:1px 5px}@media(pointer:fine){.bw-auto .bw-key{display:block}}
.bw-auto b{font-size:1.4rem;line-height:1}.bw-auto small{font-size:.55rem;font-weight:1000;letter-spacing:.08em}.bw-auto.on{transform:scale(.92);background:radial-gradient(circle,#ffd0d0,#ff5a5a 60%,#8a1030)!important}.bw-auto.none{animation:bw-shake .3s}
@keyframes bw-shake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.bw-sup.ready{animation:bw-glow 1s ease-in-out infinite;border-color:#fff3a0}
@keyframes bw-glow{0%,100%{box-shadow:0 0 0 0 rgba(255,220,80,.75),0 6px 18px rgba(0,0,0,.4)}50%{box-shadow:0 0 0 12px rgba(255,220,80,0),0 6px 18px rgba(0,0,0,.4)}}
.bw-ring{position:absolute;inset:-6px;border-radius:50%;background:conic-gradient(#ffd23a var(--p,0%),rgba(255,255,255,.12) 0);-webkit-mask:radial-gradient(circle,transparent 63%,#000 64%);mask:radial-gradient(circle,transparent 63%,#000 64%);pointer-events:none}
.bw-stick{position:absolute;left:50%;top:50%;width:50px;height:50px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#d8c6ff 45%,#7a52c8);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:none;display:grid;place-items:center;font-size:1.3rem}
.bw-atk .bw-stick{background:radial-gradient(circle at 35% 30%,#fff,#ffd09a 45%,#e0702a);width:54px;height:54px}
.bw-sup .bw-stick{background:radial-gradient(circle at 35% 30%,#fff,#ffeaa0 45%,#d9a514);width:42px;height:42px;font-size:1.1rem}
.bw-sup:not(.ready) .bw-stick{filter:grayscale(.8) brightness(.7)}
.bw-pad small{position:absolute;left:50%;bottom:-17px;transform:translateX(-50%);font-size:.55rem;font-weight:900;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 2px #000;pointer-events:none}
.bw-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:5px 12px;border-radius:10px;background:rgba(14,10,34,.66);font-size:.7rem;white-space:nowrap;pointer-events:none}
.bw-btn{position:absolute;z-index:9;top:8px;width:36px;height:36px;border-radius:12px!important;padding:0!important;display:grid;place-items:center;background:rgba(14,10,34,.72)!important;border:1px solid rgba(255,255,255,.35)!important;color:#fff;font-size:1.05rem;cursor:pointer;min-height:0!important}
.bw-mute{right:8px}.bw-menu{right:50px}
.bw-world .bw-feed{top:50px}
.bw-pause{position:absolute;inset:0;z-index:20;display:none;place-items:center;background:rgba(6,4,20,.7)}
.bw-pause.on{display:grid}
.bw-pause div{width:min(340px,90%);padding:18px;border-radius:20px;background:linear-gradient(180deg,#3a2470,#1b1240);border:2px solid #d9b8ff;text-align:center}
.bw-pause h3{margin:0 0 10px}.bw-pause label{display:grid;gap:4px;margin:10px 0;font-size:.8rem;font-weight:800;text-align:left}.bw-pause p{font-size:.72rem;opacity:.8}
.bw-pause button{margin-top:8px}
.bw-fallback{position:absolute;inset:0;z-index:30;display:none;place-items:center;text-align:center;background:rgba(10,14,22,.85)}
.bw-spec{position:absolute;z-index:9;left:50%;bottom:14px;transform:translateX(-50%);display:none;flex-direction:column;align-items:center;gap:8px;max-width:calc(100% - 20px)}
.bw-world.spectating .bw-spec{display:flex}
.bw-world.spectating .bw-pad,.bw-world.spectating .bw-help{display:none!important}
.bw-spec-bar{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(60,30,110,.92),rgba(20,10,46,.94));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap;max-width:100%}
.bw-spec-bar small{display:block;font-size:.58rem;letter-spacing:.16em;color:#dcc8ff;text-align:left}.bw-spec-bar b{display:block;font-size:.95rem;overflow:hidden;text-overflow:ellipsis;color:var(--ink,#fff)}
.bw-spec-list{display:none;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;width:min(520px,calc(100vw - 40px));max-height:min(46vh,300px);overflow:auto;padding:10px;border-radius:18px;background:rgba(14,10,34,.95);border:1px solid rgba(255,255,255,.3)}
.bw-spec.open .bw-spec-list{display:grid}
.bw-spec-list button{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;border:2px solid transparent;background:rgba(255,255,255,.08);color:#fff;font:inherit;font-weight:800;font-size:.8rem;cursor:pointer;text-align:left}
.bw-spec-list button.on{border-color:var(--ink,#fff)}.bw-spec-list button span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bw-stats{width:100%;border-collapse:collapse;margin:8px 0;font-size:.74rem}.bw-stats th{font-size:.58rem;letter-spacing:.1em;opacity:.75;font-weight:800;padding:2px 4px}.bw-stats td{padding:4px;border-top:1px solid rgba(255,255,255,.1);text-align:center;font-variant-numeric:tabular-nums}
.bw-stats td:first-child{text-align:left;font-weight:900;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis}.bw-stats tr.me td{color:#ffe7a1}.bw-stats tr.mvp td:first-child:after{content:' ⭐ MVP';color:#ffd23a}
.bw-mvp{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:linear-gradient(180deg,#fff3b0,#ffb52e);color:#3d2300;font-weight:1000;margin:2px 0 4px}
@media(pointer:fine){.bw-pad{display:none}.bw-auto{right:auto;left:14px;bottom:14px;width:58px;height:58px}}
.bw-world.spectating .bw-auto{display:none!important}
@media(pointer:coarse){.bw-help{display:none}.bw-map{width:92px;height:72px;bottom:auto;top:96px;right:6px;opacity:.9}.bw-world{cursor:default}}
@media(max-width:700px){.bw-top{top:6px;left:74px;right:92px}.bw-board{max-width:100%}.bw-timer{top:6px;left:6px;padding:4px 8px}.bw-timer b{font-size:1.05rem}.bw-mine{top:50px;left:6px;padding:4px 8px}.bw-mine b{font-size:1rem}.bw-mine small{font-size:.42rem}.bw-btn{top:6px;width:32px;height:32px}.bw-mute{right:6px}.bw-menu{right:44px}.bw-head p{display:none}.bw-head h1{font-size:1.5rem}.bw-clock{display:none}.bw-chip{font-size:.64rem;padding:1px 5px 1px 1px;gap:2px}.bw-board{gap:3px}.bw-chip span{width:16px;height:16px;font-size:.6rem}.bw-feed{display:none}.bw-world{height:calc(100dvh - 92px);min-height:420px;border-radius:16px}}
@media(max-height:520px) and (orientation:landscape){.bw-head{display:none}.bw-world{height:calc(100dvh - 16px);min-height:260px;border-radius:14px}.bw-move{width:112px;height:112px;left:12px;bottom:12px}.bw-atk{width:100px;height:100px;right:14px;bottom:14px}.bw-sup{width:74px;height:74px;right:124px;bottom:16px}.bw-auto{width:54px;height:54px;right:26px;bottom:126px}.bw-auto b{font-size:1.15rem}.bw-map{top:8px;right:96px;width:96px;height:75px}.bw-feed{display:none}.bw-board{max-width:calc(100% - 330px)}}
/* Scelta del personaggio */
.bw-pickwrap .bw-pick{display:grid;grid-template-columns:minmax(260px,380px) minmax(0,1fr);gap:12px}
.bw-preview{position:relative;padding:12px;border-radius:22px;background:linear-gradient(170deg,rgba(70,40,130,.95),rgba(20,12,44,.95));border:2px solid var(--ink,#d9b8ff);box-shadow:0 10px 30px rgba(0,0,0,.4)}
.bw-demo-txt{display:none;position:absolute;left:20px;right:20px;top:18px;text-align:center;font-size:.78rem;padding:4px 8px;border-radius:12px;background:rgba(10,6,28,.72);pointer-events:none}.bw-demo-txt b{color:#ffe27a}
.bw-hold{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px;-webkit-user-select:none;user-select:none}.bw-hold button{flex:1;min-width:0;padding:7px 8px;border-radius:12px;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font-weight:900;font-size:.85rem;cursor:pointer;touch-action:none;-webkit-touch-callout:none}.bw-hold button:active{background:var(--ink,#fff);color:#1a0f33}.bw-hold small{width:100%;text-align:center;opacity:.65;font-size:.68rem}
.bw-card{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.bw-preview canvas{width:100%;height:210px;display:block;border-radius:16px;background:radial-gradient(circle at 50% 70%,rgba(255,255,255,.18),transparent 60%)}
.bw-preview h2{margin:4px 0 0;font-size:1.6rem;display:flex;align-items:center;gap:8px}.bw-preview h2 small{font-size:.7rem;padding:2px 8px;border-radius:999px;background:var(--ink,#fff);color:#1a0f33}
.bw-bars{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;margin:8px 0;font-size:.68rem;font-weight:800;align-items:center}
.bw-bars i{display:block;height:8px;border-radius:5px;background:rgba(0,0,0,.4);overflow:hidden}.bw-bars i b{display:block;height:100%;background:linear-gradient(90deg,#ffd23a,#ff7b3a);border-radius:5px}
.bw-skill{margin:6px 0;padding:6px 9px;border-radius:12px;background:rgba(255,255,255,.07);font-size:.74rem;line-height:1.3}.bw-skill b{color:#ffe7a1}.bw-skill.sup b{color:#ffd23a}.bw-skill.pas b{color:#9ef0ff}
.bw-confirm{width:100%;margin-top:8px;min-height:48px;font-size:1.05rem;font-weight:1000;background:linear-gradient(180deg,#ffe066,#ff9d2e)!important;color:#3a1c00!important;border:none!important}
.bw-confirm:disabled{filter:grayscale(.6);opacity:.8}
.bw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px;align-content:start}
.bw-card{position:relative;display:grid;justify-items:center;gap:2px;padding:10px 4px 8px;border-radius:16px;background:linear-gradient(180deg,color-mix(in srgb,var(--ink) 40%,#24163f),#1a1030);border:2px solid rgba(255,255,255,.2);color:#fff;cursor:pointer;font:inherit;min-height:0}
.bw-card b{font-size:2rem;line-height:1.1}.bw-card span{font-weight:1000;font-size:.88rem}.bw-card small{font-size:.6rem;opacity:.85;letter-spacing:.06em}
.bw-card.on{border-color:#fff;box-shadow:0 0 0 3px var(--ink),0 0 18px var(--ink);transform:translateY(-2px)}
.bw-card em{position:absolute;top:4px;right:4px;display:flex;gap:1px;font-style:normal}
.bw-card em i{width:14px;height:14px;border-radius:50%;background:var(--pc);border:1.5px solid #fff;display:block}
.bw-choices{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.bw-choice{display:flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border-radius:999px;background:rgba(14,10,34,.75);border:2px solid var(--ink,#fff);font-size:.78rem;font-weight:800}
.bw-choice i{font-style:normal;font-size:1.1rem}.bw-choice.ok{background:rgba(40,110,60,.85)}
@media(max-width:760px){.bw-pickwrap .bw-pick{grid-template-columns:1fr}.bw-preview canvas{height:150px}.bw-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.bw-card{padding:6px 2px}.bw-card b{font-size:1.5rem}.bw-card span{font-size:.7rem}.bw-card small{display:none}.bw-preview{order:2}}
@media(max-height:520px) and (orientation:landscape){.bw-pickwrap .bw-pick{grid-template-columns:300px 1fr}.bw-preview canvas{height:120px}.bw-grid{grid-template-columns:repeat(6,minmax(0,1fr))}.bw-card small{display:none}.bw-pickwrap .bw-head p{display:none}}
`;
function ensureCss() { if (!document.getElementById('bw-style')) { let st = document.createElement('style'); st.id = 'bw-style'; st.textContent = css; document.head.append(st) } }

// ---------------------------------------------------------------------------------------------
// Modelli chibi dei 12 personaggi (solo primitive, toon shading)
// ---------------------------------------------------------------------------------------------
const geoCache = new Map();
function G(T, key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key) }
function toonRamp(T) {
  if (toonRamp.tex && toonRamp.T === T) return toonRamp.tex;
  let d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 220, 220, 220, 255, 255, 255, 255, 255]), t = new T.DataTexture(d, 4, 1, T.RGBAFormat);
  t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; toonRamp.tex = t; toonRamp.T = T; return t;
}
export function buildHero(T, h, opts = {}) {
  let hero = H[h], mats = [], ramp = toonRamp(T);
  const M = (color, o = {}) => { let m = new T.MeshToonMaterial({ color, gradientMap: ramp, ...o }); mats.push(m); return m };
  const S = r => G(T, 's' + r, () => new T.SphereGeometry(r, 18, 14)), Cy = (a, b, hh, n = 14) => G(T, 'c' + a + '|' + b + '|' + hh + '|' + n, () => new T.CylinderGeometry(a, b, hh, n)), Co = (r, hh, n = 14) => G(T, 'k' + r + '|' + hh + '|' + n, () => new T.ConeGeometry(r, hh, n)), Bx = (a, b, c) => G(T, 'b' + a + '|' + b + '|' + c, () => new T.BoxGeometry(a, b, c)), Ca = (r, l) => G(T, 'p' + r + '|' + l, () => new T.CapsuleGeometry(r, l, 4, 10)), To = (r, tt, arc = TAU) => G(T, 't' + r + '|' + tt + '|' + arc, () => new T.TorusGeometry(r, tt, 8, 24, arc)), Dd = r => G(T, 'd' + r, () => new T.DodecahedronGeometry(r, 0)), Oc = r => G(T, 'o' + r, () => new T.OctahedronGeometry(r, 0)), Ic = r => G(T, 'i' + r, () => new T.IcosahedronGeometry(r, 0));
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.castShadow = !opts.noShadow; parent.add(o); return o };
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let col = M(hero.color), acc = M(hero.accent), skin = M('#ffd2ad'), dark = M('#2a2238'), white = new T.MeshBasicMaterial({ color: '#ffffff' }), black = M('#141020');
  let head = new T.Group(); head.position.set(0, 1.42, 0); rig.add(head);
  const pivot = (x, y) => { let p = new T.Group(); p.position.set(x, y, 0); rig.add(p); return p };
  let legL = pivot(.17, .52), legR = pivot(-.17, .52), armL = pivot(.38, 1.0), armR = pivot(-.38, 1.0);
  const legs = (m, foot) => { for (let L of [legL, legR]) { add(L, Ca(.12, .2), m, 0, -.2, 0); add(L, Bx(.22, .14, .3), foot, 0, -.44, .05) } };
  const arms = (m, hand) => { for (let A of [armL, armR]) { add(A, Ca(.095, .24), m, 0, -.18, 0); add(A, S(.11), hand, 0, -.38, 0) } };
  // Occhi grandi in stile cartone: bianco, iride colorata, pupilla, doppio riflesso, sopracciglia e bocca.
  const FIERCE = ['zanna', 'brace', 'roccia', 'saetta'].includes(hero.key), IRIS = { zanna: '#4a2a14', vela: '#1f8a7a', saetta: '#7a3a10', freccia: '#2f6a1f', lumina: '#c08a1a', brina: '#2a78c8', brace: '#ffb11a', miccia: '#5a3ab0', ampolla: '#3aa82a', nova: '#e0408a' };
  const eyes = (z = .37, y = .02, sp = .14, r = .07, mat = null) => {
    let iris = mat && mat !== black ? mat : M(IRIS[hero.key] || '#3a2a6a'), pup = new T.MeshBasicMaterial({ color: '#0d0818' });
    for (let k of [-1, 1]) {
      add(head, S(r * 1.25), white, k * sp, y, z - .02, 0, 0, 0, 1, 1.22, .55);
      add(head, S(r * .86), iris, k * sp, y - .008, z + .012, 0, 0, 0, 1, 1.15, .5);
      add(head, S(r * .46), pup, k * sp, y - .008, z + .03, 0, 0, 0, 1, 1.1, .5);
      add(head, S(r * .26), white, k * sp + r * .32, y + r * .38, z + .05);
      add(head, S(r * .13), white, k * sp - r * .28, y - r * .32, z + .05);
      add(head, Bx(r * 1.7, r * .34, .035), dark, k * sp, y + r * 2.05, z - .03, 0, 0, FIERCE ? k * .38 : -k * .12);
    }
    add(head, To(r * .62, .014, PI), dark, 0, y - r * 2.15, z - .015, 0, 0, FIERCE ? 0 : PI);
  };
  const cheeks = () => { let m = new T.MeshBasicMaterial({ color: '#ff8fa0', transparent: true, opacity: .55 }); for (let k of [-1, 1]) add(head, S(.06), m, k * .25, -.1, .32, 0, 0, 0, 1, .6, .4) };
  let weapon = new T.Group(); armR.add(weapon); weapon.position.set(0, -.4, .05);
  switch (hero.key) {
    case 'roccia': {
      let stone = col, moss = M('#5f9a3c'), glow = new T.MeshBasicMaterial({ color: '#ffb347' });
      add(rig, Dd(.5), stone, 0, .88, 0, .3, .2, 0, 1.15, 1, 1); add(rig, S(.16), moss, .2, 1.2, .25, 0, 0, 0, 1.2, .5, 1); add(rig, Oc(.14), acc, .42, 1.22, -.1, .4, 0, .3); add(rig, Oc(.11), acc, -.4, 1.25, -.12, .2, .3, 0);
      add(head, Dd(.4), stone, 0, 0, 0, .5, .3, 0); add(head, S(.13), moss, -.1, .3, .05, 0, 0, 0, 1.4, .5, 1.2);
      for (let k of [-1, 1]) add(head, Bx(.13, .07, .05), glow, k * .14, .02, .36);
      for (let A of [armL, armR]) { add(A, Ca(.13, .2), stone, 0, -.15, 0); add(A, Dd(.22), stone, 0, -.42, .02, .3, .4, 0) }
      for (let L of [legL, legR]) { add(L, Ca(.14, .14), stone, 0, -.2, 0); add(L, Dd(.17), stone, 0, -.4, .05) }
      armL.position.x = .55; armR.position.x = -.55; break;
    }
    case 'bastione': {
      let steel = M('#cfd6e4'), gold = acc, plume = M('#e2453c');
      legs(M('#3a4f9a'), steel); add(rig, Cy(.34, .4, .55), col, 0, .82, 0); add(rig, S(.3), steel, 0, 1.0, .1, 0, 0, 0, 1.1, .8, .7); add(rig, To(.36, .05), gold, 0, .62, 0, HPI);
      arms(steel, steel);
      add(head, S(.42), steel); add(head, Bx(.5, .08, .1), dark, 0, .02, .37); add(head, Bx(.06, .3, .08), dark, 0, -.05, .4);
      add(head, Co(.1, .5), plume, 0, .5, -.05, -.3); add(head, S(.1), gold, 0, .4, 0);
      let sh = add(armL, Cy(.4, .4, .08, 20), gold, .12, -.3, .1, 0, 0, HPI); add(sh, Cy(.28, .28, .1, 20), col, 0, 0, 0); add(sh, Oc(.12), steel, 0, .06, 0);
      armL.userData.shield = sh; break;
    }
    case 'zanna': {
      let fur = col, tusk = M('#fff7e6'), light = M('#b07a52');
      add(rig, S(.55), fur, 0, .9, -.05, 0, 0, 0, 1.05, .95, 1.1); add(rig, S(.3), light, 0, .85, .28, 0, 0, 0, 1, 1, .6);
      for (let L of [legL, legR]) { add(L, Cy(.15, .17, .4), fur, 0, -.2, 0); add(L, Cy(.18, .18, .08), light, 0, -.42, 0) }
      for (let A of [armL, armR]) { add(A, Cy(.12, .14, .38), fur, 0, -.2, 0); add(A, S(.15), light, 0, -.42, 0) }
      armL.position.x = .5; armR.position.x = -.5;
      add(head, S(.44), fur); eyes(.38, .1, .18, .06);
      let trunk = new T.Group(); trunk.position.set(0, -.1, .38); head.add(trunk);
      add(trunk, Cy(.1, .12, .25), fur, 0, -.1, .05, .4); add(trunk, Cy(.08, .1, .22), fur, 0, -.3, .1, .2); add(trunk, Cy(.07, .08, .2), fur, 0, -.48, .18, -.4);
      for (let k of [-1, 1]) { add(head, Co(.07, .45), tusk, k * .2, -.25, .3, 2.3, 0, -k * .3); add(head, Cy(.22, .22, .04, 16), light, k * .44, .05, 0, 0, 0, HPI, 1, 1, 1.2) }
      add(head, S(.18), fur, 0, .38, -.05, 0, 0, 0, 1.4, .6, 1.2); break;
    }
    case 'vela': {
      let cloth = col, gun = M('#3b3547'), metal = M('#9aa6b8');
      legs(M('#2a3b52'), dark); add(rig, Co(.42, .7, 16), cloth, 0, .86, 0); add(rig, To(.22, .06), acc, 0, 1.15, 0, HPI); arms(cloth, skin);
      add(head, S(.4), skin); eyes(); cheeks(); add(head, S(.43, 1), cloth, 0, .08, -.04, 0, 0, 0, 1, .9, 1); add(head, S(.3), skin, 0, -.02, .16, 0, 0, 0, 1, 1, .6);
      add(head, Co(.12, .4), cloth, 0, .2, -.4, -1.9);
      add(weapon, Cy(.05, .05, 1.1, 8), gun, 0, 0, .4, HPI); add(weapon, Cy(.06, .06, .25, 8), metal, 0, .1, .2, HPI); add(weapon, Bx(.1, .16, .3), gun, 0, -.05, -.05);
      break;
    }
    case 'saetta': {
      let poncho = col, hat = M('#7a4a26'), gun = M('#4a4a55'), band = M('#d23b3b');
      legs(M('#3e5a8a'), M('#5a3a20')); add(rig, Cy(.3, .32, .5), M('#f3e2c0'), 0, .8, 0); add(rig, Co(.5, .4, 16), poncho, 0, 1.0, 0); arms(poncho, skin);
      add(head, S(.4), skin); eyes(); cheeks(); add(head, To(.3, .06), band, 0, -.24, .05, HPI);
      add(head, Cy(.62, .62, .05, 24), hat, 0, .28, 0); add(head, Cy(.26, .32, .3, 18), hat, 0, .45, 0); add(head, To(.29, .035), acc, 0, .35, 0, HPI);
      add(weapon, Bx(.1, .12, .36), gun, 0, 0, .14); add(armL, Bx(.1, .12, .36), gun, 0, -.4, .19);
      break;
    }
    case 'freccia': {
      let hood = col, wood = M('#8a5a2b'), str = new T.MeshBasicMaterial({ color: '#f5f0e0' });
      legs(M('#3b4a2a'), M('#5a3a20')); add(rig, Cy(.28, .36, .55), M('#7a5a32'), 0, .82, 0); add(rig, Co(.4, .55, 16), hood, 0, .95, -.05); arms(hood, skin);
      add(head, S(.4), skin); eyes(); cheeks(); add(head, S(.43), hood, 0, .06, -.05, 0, 0, 0, 1, .92, 1); add(head, S(.31), skin, 0, -.02, .16, 0, 0, 0, 1, 1, .6);
      add(head, Co(.18, .5), hood, 0, .35, -.3, -1.1); add(head, Co(.05, .45), acc, .25, .35, -.1, .3, 0, -.6);
      let bow = new T.Group(); armL.add(bow); bow.position.set(0, -.4, .1);
      add(bow, To(.42, .035, PI), wood, 0, 0, 0, 0, HPI, HPI); add(bow, Cy(.008, .008, .84, 4), str, 0, 0, -.02, 0, 0, 0);
      add(rig, Cy(.1, .1, .5, 10), wood, .12, 1.0, -.3, .4); for (let k = 0; k < 3; k++) add(rig, Co(.05, .12, 6), acc, .08 + k * .05, 1.28, -.42, .4);
      break;
    }
    case 'lumina': {
      let robe = M('#fff8ec'), gold = col, glow = new T.MeshBasicMaterial({ color: '#fff4b8' });
      add(rig, Co(.5, .95, 18), robe, 0, .62, 0); add(rig, To(.3, .05), gold, 0, .95, 0, HPI); add(rig, Cy(.24, .3, .2), gold, 0, 1.12, 0);
      for (let L of [legL, legR]) add(L, S(.1), skin, 0, -.44, .1); arms(robe, skin);
      add(head, S(.4), skin); eyes(.37, .02, .14, .07, M('#5a3a8a')); cheeks(); add(head, S(.44), M('#ffe7a8'), 0, .1, -.08, 0, 0, 0, 1.05, .85, 1);
      let halo = add(head, To(.3, .04), glow, 0, .62, 0, HPI); halo.userData.spin = 1;
      add(weapon, Cy(.035, .035, 1.2, 6), gold, 0, .3, .05); let orb = add(weapon, S(.15), glow, 0, .95, .05); orb.userData.pulse = 1;
      break;
    }
    case 'brina': {
      let robe = col, hat = M('#2c4d9a'), ice = new T.MeshBasicMaterial({ color: '#c8f6ff' }), hair = M('#e6fbff');
      add(rig, Co(.48, .9, 18), robe, 0, .64, 0); add(rig, To(.28, .05), hair, 0, 1.0, 0, HPI);
      for (let L of [legL, legR]) add(L, S(.1), M('#2c4d9a'), 0, -.44, .1); arms(robe, skin);
      add(head, S(.4), skin); eyes(.37, .02, .14, .07, M('#1f5a9a')); cheeks();
      for (let k = 0; k < 6; k++) { let a = PI * .2 + k * .55; add(head, S(.16), hair, dcos(a) * .34, .05 - k * .02, -dsin(a) * .2 - .15) }
      add(head, Cy(.56, .56, .04, 24), hat, 0, .3, 0); add(head, Co(.3, .7, 18), hat, 0, .66, -.05, -.25); add(head, Oc(.07), ice, 0, 1.0, -.2);
      add(weapon, Cy(.035, .035, 1.15, 6), M('#8fd8ff'), 0, .3, .05); let c = add(weapon, Oc(.19), ice, 0, .95, .05, 0, 0, 0, .8, 1.3, .8); c.userData.spin = 1;
      break;
    }
    case 'brace': {
      let scale = col, belly = M('#ffd26a'), horn = M('#fff4dc'), wingM = M('#9a2a2a', { side: T.DoubleSide });
      add(rig, S(.42), scale, 0, .82, 0, 0, 0, 0, 1, 1.05, 1); add(rig, S(.3), belly, 0, .78, .2, 0, 0, 0, 1, 1.1, .6);
      for (let L of [legL, legR]) { add(L, Ca(.13, .15), scale, 0, -.2, 0); add(L, Bx(.24, .12, .3), scale, 0, -.42, .08); for (let k of [-1, 0, 1]) add(L, Co(.035, .1, 5), horn, k * .07, -.42, .26, HPI) }
      for (let A of [armL, armR]) { add(A, Ca(.09, .18), scale, 0, -.15, 0); add(A, S(.1), scale, 0, -.32, 0) }
      add(head, S(.4), scale, 0, 0, 0, 0, 0, 0, 1, .95, 1.05); add(head, S(.24), scale, 0, -.08, .34, 0, 0, 0, 1.1, .75, 1); add(head, S(.18), belly, 0, -.15, .38, 0, 0, 0, 1.1, .5, .9);
      for (let k of [-1, 1]) { add(head, S(.025), black, k * .08, -.02, .58); add(head, Co(.07, .32), horn, k * .2, .38, -.1, -.5, 0, -k * .35) }
      eyes(.3, .12, .17, .075, M('#1a0a00'));
      let wings = [];
      for (let k of [-1, 1]) { let w = new T.Group(); w.position.set(k * .22, 1.15, -.32); rig.add(w); let shp = new T.Shape(); shp.moveTo(0, 0); shp.lineTo(k * .9, .5); shp.lineTo(k * .8, -.1); shp.lineTo(k * .55, .05); shp.lineTo(k * .4, -.25); shp.lineTo(0, -.1); let m = new T.Mesh(new T.ShapeGeometry(shp), wingM); m.castShadow = !opts.noShadow; m.rotation.y = -k * 1.1; w.add(m); wings.push(w) }
      let tail = new T.Group(); tail.position.set(0, .7, -.35); rig.add(tail); add(tail, Co(.15, .7, 10), scale, 0, -.05, -.3, -1.9); add(tail, Co(.1, .18, 4), acc, 0, .05, -.7, -1.9);
      rig.userData.wings = wings; rig.userData.tail = tail; break;
    }
    case 'miccia': {
      let suit = col, bomb = M('#2a2a34'), fuse = M('#c8a06a'), spark = new T.MeshBasicMaterial({ color: '#ffcf4a' }), lens = new T.MeshBasicMaterial({ color: '#9ff0ff' });
      legs(M('#3a3070'), dark); add(rig, Cy(.32, .36, .55), suit, 0, .82, 0); add(rig, Cy(.37, .37, .08), acc, 0, .7, 0); arms(suit, M('#ffb02e'));
      add(head, S(.4), skin); eyes(); cheeks(); add(head, S(.43), M('#ff8a3a'), 0, .12, -.05, 0, 0, 0, 1, .7, 1);
      for (let k of [-1, 1]) { add(head, To(.1, .03), dark, k * .13, .24, .32); add(head, Cy(.08, .08, .03, 12), lens, k * .13, .24, .33, HPI) } add(head, To(.4, .03, PI), dark, 0, .24, 0, 0, 0, 0);
      add(rig, S(.36), bomb, 0, 1.05, -.42); add(rig, Cy(.04, .04, .25, 6), fuse, 0, 1.45, -.45, .3); let sp = add(rig, S(.07), spark, 0, 1.58, -.5); sp.userData.pulse = 1;
      add(weapon, S(.16), bomb, 0, 0, .1); add(weapon, Cy(.02, .02, .12, 5), fuse, 0, .16, .1);
      break;
    }
    case 'ampolla': {
      let robe = col, glass = new T.MeshBasicMaterial({ color: '#b6ff9a', transparent: true, opacity: .8 }), goo = new T.MeshBasicMaterial({ color: '#6dff4a' }), cork = M('#a87a4a');
      legs(M('#3a2350'), dark); add(rig, Co(.45, .75, 16), robe, 0, .82, 0); add(rig, To(.33, .05), cork, 0, .72, 0, HPI); arms(robe, skin);
      for (let k = 0; k < 3; k++) { let a = -.9 + k * .9; add(rig, S(.07), goo, dcos(a + HPI) * .34, .7, dsin(a + HPI) * .34) }
      add(head, S(.4), skin); eyes(.37, .02, .15, .06); cheeks(); for (let k of [-1, 1]) add(head, To(.11, .025), dark, k * .15, .02, .38); add(head, Cy(.02, .02, .08, 4), dark, 0, .02, .39, 0, 0, HPI);
      add(head, S(.44), M('#5a2a1a'), 0, .14, -.08, 0, 0, 0, 1.05, .8, 1); add(head, Cy(.34, .38, .35, 18), robe, 0, .5, -.05, -.15); add(head, Cy(.5, .5, .04, 24), robe, 0, .35, 0);
      add(weapon, S(.14), glass, 0, 0, .1); add(weapon, Cy(.05, .05, .14, 8), glass, 0, .16, .1); add(weapon, Cy(.06, .06, .05, 8), cork, 0, .25, .1); let gg = add(weapon, S(.1), goo, 0, -.02, .1); gg.userData.pulse = 1;
      break;
    }
    case 'nova': {
      let suit = M('#f4f2ff'), pink = col, visor = new T.MeshToonMaterial({ color: '#aef6ff', gradientMap: ramp, transparent: true, opacity: .35 }), glow = new T.MeshBasicMaterial({ color: '#7ef3ff' });
      mats.push(visor);
      legs(suit, pink); add(rig, Cy(.3, .34, .55), suit, 0, .82, 0); add(rig, Bx(.3, .2, .05), pink, 0, .95, .3); add(rig, Oc(.06), glow, 0, .95, .34); arms(suit, pink);
      for (let A of [armL, armR]) add(A, S(.08), glow, 0, -.38, .08);
      for (let k of [-1, 1]) { add(rig, Cy(.11, .11, .45, 12), M('#9aa6c8'), k * .16, 1.0, -.36); let f = add(rig, Co(.1, .2, 10), glow, k * .16, .7, -.36, PI); f.userData.pulse = 1 }
      add(head, S(.38), skin); eyes(.34, .02, .13, .065); cheeks(); add(head, S(.47), visor); add(head, Cy(.015, .015, .3, 4), M('#9aa6c8'), .2, .5, 0, 0, 0, -.3); add(head, S(.06), glow, .26, .64, 0);
      add(head, S(.3), M('#ff7ec0'), 0, .16, -.14, 0, 0, 0, 1.2, .7, 1);
      break;
    }
  }
  heroExtras(T, hero, { rig, head, armL, armR, legL, legR, weapon, add, M, S, Cy, Co, Bx, Ca, To, Oc, Ic, col, acc, dark, white, opts });
  head.scale.setScalar(1.12);
  addOutlines(T, g);
  g.scale.setScalar(opts.scale || 1);
  return { g, rig, head, armL, armR, legL, legR, weapon, mats };
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico: effetti per arma, impatti, esplosioni, gemme, super, eliminazioni e musica in loop
// ---------------------------------------------------------------------------------------------
const AUDIO = { ctx: null, master: null, sfx: null, music: null, noise: null, seq: null, mute: false, musicVol: .45 };
try { AUDIO.mute = localStorage.getItem('bw-mute') === '1'; let mv = Number(localStorage.getItem('bw-music')); if (Number.isFinite(mv) && localStorage.getItem('bw-music') !== null) AUDIO.musicVol = mv } catch { }
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume?.(); return }
  let A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try {
    let c = new A(), len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.connect(c.destination);
    let sfx = c.createGain(), music = c.createGain(); sfx.connect(master); music.connect(master);
    Object.assign(AUDIO, { ctx: c, master, sfx, music, noise: buf }); applyVolumes();
  } catch { }
}
function applyVolumes() { if (!AUDIO.ctx) return; AUDIO.master.gain.value = AUDIO.mute ? 0 : 1; AUDIO.sfx.gain.value = .7; AUDIO.music.gain.value = AUDIO.musicVol * .5 }
function sfx(kind, vol = 1) {
  let a = AUDIO; if (!a.ctx || a.ctx.state !== 'running' || a.mute) return;
  let sv = sfxVolume() * vol; if (!sv) return; if (window.spSample?.('brawl', kind, vol)) return;
  let c = a.ctx, t = c.currentTime, out = a.sfx;
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), gg = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur); gg.gain.setValueAtTime(0, t + delay); gg.gain.linearRampToValueAtTime(gain * sv, t + delay + .008); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); o.connect(gg).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f, dur, gain, delay = 0, q = 1) => { let s = c.createBufferSource(); s.buffer = a.noise; s.playbackRate.value = .5 + Math.random(); let fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; let gg = c.createGain(); gg.gain.setValueAtTime(gain * sv, t + delay); gg.gain.exponentialRampToValueAtTime(.001, t + delay + dur); s.connect(fl).connect(gg).connect(out); s.start(t + delay); s.stop(t + delay + dur + .05) };
  switch (kind) {
    case 'punch': noise('lowpass', 500, .18, .8); tone('sine', 140, 50, .2, .3); break;
    case 'shield': noise('bandpass', 1400, .3, .35, 0, 3); tone('triangle', 520, 880, .25, .08); break;
    case 'hail': noise('highpass', 2500, .15, .4); tone('square', 900, 500, .08, .05); break;
    case 'snipe': tone('sawtooth', 1800, 200, .25, .12); noise('highpass', 3000, .2, .4); tone('sine', 90, 50, .25, .25); break;
    case 'bullet': tone('square', 1300, 300, .07, .07); noise('highpass', 4000, .06, .25); tone('square', 1300, 300, .07, .06, .1); tone('square', 1300, 300, .07, .06, .2); break;
    case 'arrow': noise('bandpass', 2200, .2, .4, 0, 4); tone('triangle', 700, 1400, .12, .06); break;
    case 'seed': [880, 1175, 1568].forEach((f, i) => tone('sine', f, f * 1.2, .12, .07, i * .04)); break;
    case 'frost': tone('sine', 1600, 600, .3, .07); noise('highpass', 6000, .3, .25); break;
    case 'fire': noise('lowpass', 1100, .45, .55); noise('bandpass', 300, .4, .4); break;
    case 'lob': tone('sine', 300, 700, .35, .1); noise('bandpass', 900, .2, .2); break;
    case 'laser': tone('sawtooth', 1200, 400, .15, .07); tone('square', 1500, 500, .15, .05); break;
    case 'hit': noise('bandpass', 1800, .09, .4, 0, 2); tone('square', 420, 200, .07, .05); break;
    case 'hurt': tone('sawtooth', 220, 90, .22, .14); noise('lowpass', 700, .15, .5); break;
    case 'block': tone('triangle', 1800, 1700, .2, .12); tone('sine', 2600, 2500, .3, .06); break;
    case 'boom': noise('lowpass', 700, .7, 1.1); tone('sine', 120, 35, .6, .5); break;
    case 'mega': noise('lowpass', 500, 1.3, 1.4); tone('sine', 90, 25, 1.1, .7); noise('highpass', 2000, .5, .3, .05); break;
    case 'splash': noise('bandpass', 900, .5, .6, 0, 1.5); tone('sine', 400, 120, .3, .1); break;
    case 'gem': [1318, 1760, 2093].forEach((f, i) => tone('triangle', f, f, .13, .09, i * .05)); break;
    case 'gemOther': tone('triangle', 1318, 1318, .08, .04); break;
    case 'drop': [1568, 1175, 880, 659].forEach((f, i) => tone('triangle', f, f, .12, .06, i * .05)); break;
    case 'ready': [523, 784, 1047, 1568].forEach((f, i) => tone('square', f, f, .14, .06, i * .07)); break;
    case 'super': tone('sawtooth', 200, 1200, .45, .12); noise('bandpass', 1600, .5, .4, 0, 2); break;
    case 'beam': tone('sawtooth', 2400, 300, .6, .12); noise('highpass', 3500, .5, .4); break;
    case 'slam': noise('lowpass', 400, .8, 1.2); tone('sine', 90, 30, .7, .6); break;
    case 'die': tone('triangle', 600, 100, .6, .14); noise('lowpass', 900, .4, .5); break;
    case 'kill': [784, 988, 1319].forEach((f, i) => tone('square', f, f, .12, .07, i * .06)); break;
    case 'crate': noise('lowpass', 1500, .35, .8); tone('square', 180, 70, .2, .1); break;
    case 'heal': [659, 988].forEach((f, i) => tone('sine', f, f * 1.5, .25, .06, i * .08)); break;
    case 'count': tone('square', 660, 660, .15, .1); break;
    case 'go': tone('square', 990, 990, .4, .12); tone('square', 1320, 1320, .4, .08); break;
    case 'finish': [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .3, .12, i * .09)); break;
    case 'victory': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, .25, .08, i * .13)); break;
    case 'defeat': [523, 466, 392, 311].forEach((f, i) => tone('triangle', f, f * .97, .35, .1, i * .22)); break;
    case 'empty': tone('square', 180, 150, .08, .06); break;
    case 'mine': tone('sine', 2093, 2637, .2, .03); break;
  }
}
// Musica: giro di accordi energico (124 bpm) con basso, arpeggio, cassa e charleston.
function startMusic() {
  let a = AUDIO; if (!a.ctx || a.seq) return;
  let c = a.ctx, beat = 60 / 124, next = c.currentTime + .1, step = 0;
  const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const note = (type, f, at, dur, gain, filt) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + .01); g.gain.exponentialRampToValueAtTime(.001, at + dur); if (filt) { let fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filt; o.connect(fl).connect(g) } else o.connect(g); g.connect(a.music); o.start(at); o.stop(at + dur + .02) };
  const kick = at => { let o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(40, at + .15); g.gain.setValueAtTime(.7, at); g.gain.exponentialRampToValueAtTime(.001, at + .2); o.connect(g).connect(a.music); o.start(at); o.stop(at + .22) };
  const hat = (at, gn) => { let s = c.createBufferSource(); s.buffer = a.noise; let f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; let g = c.createGain(); g.gain.setValueAtTime(gn, at); g.gain.exponentialRampToValueAtTime(.001, at + .05); s.connect(f).connect(g).connect(a.music); s.start(at); s.stop(at + .06) };
  a.seq = setInterval(() => {
    if (!a.ctx || a.ctx.state !== 'running') return;
    while (next < c.currentTime + .3) {
      let bar = Math.floor(step / 8) % 4, chord = prog[bar], k = step % 8, at = next;
      if (k % 2 === 0) kick(at);
      hat(at + beat / 4, .12); if (k % 2) hat(at, .06);
      note('sawtooth', hz(chord[0] - 24), at, beat * .45, .16, 600);
      note('triangle', hz(chord[k % 3] + (k >= 4 ? 12 : 0)), at, beat * .4, .07);
      if (k === 0) chord.forEach(n => note('square', hz(n), at, beat * 3.5, .025, 1800));
      next += beat / 2; step++;
    }
  }, 90);
}
function stopMusic() { clearInterval(AUDIO.seq); AUDIO.seq = null }

// ---------------------------------------------------------------------------------------------
// Schermata di scelta del personaggio (modello 3D che gira, ruolo, statistiche, abilità)
// ---------------------------------------------------------------------------------------------
function disposePick() {
  if (!pick) return; let p = pick; pick = null;
  cancelAnimationFrame(p.raf); clearInterval(p.iv);
  for (let [el, type, fn] of p.listeners) el.removeEventListener(type, fn);
  p.model && p.scene?.remove(p.model.g); p.renderer?.dispose(); p.renderer?.forceContextLoss?.();
}
function heroInfoHtml(h) {
  let x = H[h], st = STAT(x), bar = (n, v) => `<span>${n}</span><i><b style="width:${Math.round(v * 100)}%"></b></i>`;
  return `<h2>${x.icon} ${esc(x.name)} <small>${ROLE_ICON[x.role]} ${esc(x.roleName)}</small></h2>
<div class="bw-bars">${bar('Vita', st.hp)}${bar('Danno', st.dmg)}${bar('Portata', st.range)}${bar('Ricarica', st.reload)}${bar('Velocità', st.speed)}</div>
<div class="bw-skill"><b>⚔️ ${esc(x.atk)}</b> · ${esc(x.atkTxt)}</div><div class="bw-skill sup"><b>⭐ Super · ${esc(x.supName)}</b> · ${esc(x.supTxt)}</div><div class="bw-skill pas"><b>🔷 Passiva · ${esc(x.pas)}</b> · ${esc(x.pasTxt)}</div>`;
}
function pickView(r, ctx) {
  let m = r.mini;
  if (!pick || pick.key !== m.brawlPickKey || !pick.root.isConnected) {
    disposePick(); ensureCss();
    let mine = m.brawlIds.includes(ctx.uid) && !r.players[ctx.uid]?.cpu;
    let groups = ROLE_ORDER.map(role => H.map((x, i) => [x, i]).filter(([x]) => x.role === role)).flat();
    ctx.app.innerHTML = `<section class="bw-wrap bw-pickwrap"><header class="bw-head"><div><small class="eyebrow">STAR PARTY · RISSA 3D TUTTI CONTRO TUTTI</small><h1>Arena delle <em>Gemme</em></h1><p>${mine ? 'Scegli il tuo campione: il primo a raccogliere 10 gemme 💎 vince!' : 'I concorrenti stanno scegliendo il campione.'}</p></div><div class="bw-clock"><small>SCELTA</small><b id="bw-ptime">0:30</b><small>SECONDI</small></div></header>
<div class="bw-pick"><div class="bw-preview" id="bw-prev"><canvas id="bw-pcan"></canvas><div class="bw-demo-txt" id="bw-dtxt"></div><div class="bw-hold"><button id="bw-hatk">⚔️ Attacco</button><button id="bw-hsup">⭐ Super</button><small>tieni premuto per l'anteprima</small></div><div id="bw-pinfo"></div>${mine ? '<button class="bw-confirm" id="bw-ok">✅ CONFERMA</button>' : ''}</div>
<div><div class="bw-grid" id="bw-grid">${groups.map(([x, i]) => `<button class="bw-card" data-h="${i}" style="--ink:${x.color}"><em></em><b>${x.icon}</b><span>${esc(x.name)}</span><small>${ROLE_ICON[x.role]} ${esc(x.roleName.toUpperCase())}</small></button>`).join('')}</div>
<div class="bw-choices" id="bw-choices"></div></div></div></section>`;
    let root = ctx.app.querySelector('.bw-pickwrap');
    let p = pick = { key: m.brawlPickKey, r, ctx, root, mine, sel: heroOf(r, ctx.uid), listeners: [], shown: -1, locked: !!m.brawlPicked?.[ctx.uid] };
    const on = (el, type, fn, o) => { el.addEventListener(type, fn, o); p.listeners.push([el, type, fn]) };
    on(root.querySelector('#bw-grid'), 'click', e => {
      let b = e.target.closest('[data-h]'); if (!b || !p.mine || p.locked) return; unlockAudio();
      p.sel = Number(b.dataset.h); sfx('count', .6); pickRefresh(p);
      p.ctx.send({ type: 'brawlPick', key: p.key, hero: p.sel, lock: false }).catch(() => { });
    });
    // Anteprima tenendo premuto: sui pulsanti Attacco/Super o a lungo su una carta.
    const demoStart = (sup, h) => { unlockAudio(); p.peek = h; p.demo = { sup, t0: performance.now(), n: -1 }; pickRefresh(p); pickDemoText(p) };
    const demoStop = () => { clearTimeout(p.holdT); if (!p.demo && p.peek == null) return; p.demo = null; p.peek = null; pickRefresh(p); pickDemoText(p) };
    for (let [id, sup] of [['#bw-hatk', false], ['#bw-hsup', true]]) {
      let b = root.querySelector(id);
      on(b, 'pointerdown', e => { e.preventDefault(); try { b.setPointerCapture?.(e.pointerId) } catch { } demoStart(sup, null) });
      for (let t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, t, demoStop);
      on(b, 'keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) demoStart(sup, null) }); on(b, 'keyup', demoStop); on(b, 'blur', demoStop);
    }
    let grid = root.querySelector('#bw-grid');
    on(grid, 'pointerdown', e => { let b = e.target.closest('[data-h]'); if (!b) return; clearTimeout(p.holdT); let h = Number(b.dataset.h); p.holdT = setTimeout(() => demoStart(false, h), 320) });
    for (let t of ['pointerup', 'pointercancel', 'pointerleave']) on(grid, t, demoStop);
    on(root, 'contextmenu', e => { if (e.target.closest('.bw-card,.bw-hold')) e.preventDefault() });
    let ok = root.querySelector('#bw-ok');
    if (ok) on(ok, 'click', () => { if (p.locked) return; unlockAudio(); p.locked = true; sfx('ready'); pickRefresh(p); p.ctx.send({ type: 'brawlPick', key: p.key, hero: p.sel, lock: true }).catch(() => { p.locked = false; pickRefresh(p) }) });
    p.iv = setInterval(() => { if (pick !== p || !root.isConnected) { if (pick === p) disposePick(); return } let left = p.r.mini.pickUntil - p.ctx.now(); let el = root.querySelector('#bw-ptime'); if (el) el.textContent = fmtClock(left) }, 250);
    ctx.loadThree().then(T => { if (pick === p) pickBuild(p, T) }).catch(() => { });
  } else { pick.r = r; pick.ctx = ctx }
  let p = pick;
  if (m.brawlPicked?.[ctx.uid]) p.locked = true;
  if (!p.mine) p.sel = -1;
  pickRefresh(p);
}
function pickRefresh(p) {
  let r = p.r, m = r.mini, ctx = p.ctx, root = p.root;
  let sel = p.peek != null ? p.peek : p.sel >= 0 ? p.sel : heroOf(r, m.brawlIds.find(id => !r.players[id]?.cpu) || m.brawlIds[0]);
  root.querySelector('#bw-prev').style.setProperty('--ink', H[sel].color);
  if (p.shown !== sel) { p.shown = sel; root.querySelector('#bw-pinfo').innerHTML = heroInfoHtml(sel); if (p.T) pickModel(p) }
  let who = {}; for (let id of m.brawlIds) { let h = heroOf(r, id); (who[h] = who[h] || []).push(id) }
  for (let b of root.querySelectorAll('.bw-card[data-h]')) { let h = Number(b.dataset.h); b.classList.toggle('on', h === p.sel); let em = b.querySelector('em'), ids = who[h] || [], key = ids.join('|'); if (em.dataset.k !== key) { em.dataset.k = key; em.innerHTML = ids.map(id => `<i style="--pc:${ctx.color(id)}" title="${esc(r.players[id]?.name || '')}"></i>`).join('') } }
  let ok = root.querySelector('#bw-ok'); if (ok) { ok.disabled = p.locked; ok.textContent = p.locked ? '✅ PRONTO! In attesa degli altri…' : '✅ CONFERMA ' + H[p.sel].name.toUpperCase() }
  let html = m.brawlIds.map(id => { let h = heroOf(r, id), done = m.brawlPicked?.[id] || r.players[id]?.cpu; return `<span class="bw-choice ${done ? 'ok' : ''}" style="--ink:${ctx.color(id)}"><i>${done ? H[h].icon : '❔'}</i>${esc(r.players[id]?.name || 'Giocatore')}${id === ctx.uid ? ' (tu)' : ''}${done ? ' · ' + esc(H[h].name) : ' · sceglie…'}</span>` }).join('');
  let ch = root.querySelector('#bw-choices'); if (ch.dataset.k !== html) { ch.dataset.k = html; ch.innerHTML = html }
}
function pickBuild(p, T) {
  let can = p.root.querySelector('#bw-pcan'); if (!can) return;
  let renderer; try { renderer = new T.WebGLRenderer({ canvas: can, antialias: true, alpha: true }) } catch { return }
  p.T = T; p.renderer = renderer; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputColorSpace = T.SRGBColorSpace;
  let scene = p.scene = new T.Scene(), cam = p.cam = new T.PerspectiveCamera(32, 1, .1, 50); cam.position.set(0, 1.45, 5.6); cam.lookAt(0, 1.05, 0);
  scene.add(new T.HemisphereLight('#ffffff', '#6a4aa0', 1.6)); let d = new T.DirectionalLight('#fff3dc', 2.2); d.position.set(3, 5, 4); scene.add(d);
  let base = new T.Mesh(new T.CylinderGeometry(1.1, 1.2, .14, 40), new T.MeshToonMaterial({ color: '#4b2f86', gradientMap: toonRamp(T) })); base.position.y = -.07; scene.add(base);
  p.base = base; pickModel(p); pickDemoBuild(p, T);
  let blend = 0, last = 0;
  let loop = ts => {
    if (pick !== p) return; p.raf = requestAnimationFrame(loop);
    let w = can.clientWidth, h = can.clientHeight; if (w && h && (can.width !== Math.round(w * renderer.getPixelRatio()) || can.height !== Math.round(h * renderer.getPixelRatio()))) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
    let dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts;
    blend = clamp(blend + (p.demo ? dt : -dt) * 4, 0, 1); let e = blend * blend * (3 - 2 * blend);
    // In anteprima la telecamera sale e il personaggio guarda a destra: la portata si legge da sinistra a destra.
    cam.position.set(0, lerp(1.45, 7.4, e), lerp(5.6, 4.3, e)); cam.lookAt(0, lerp(1.05, 0, e), lerp(0, -.1, e)); base.scale.setScalar(lerp(1, .45, e));
    if (p.model) {
      let k = ts / 1000, g = p.model.g;
      if (p.demo) g.rotation.y += angDiff(HPI, g.rotation.y) * Math.min(1, dt * 10); else g.rotation.y += dt * .9;
      g.scale.setScalar(1.05 * lerp(1, .62, e));
      p.model.rig.position.y = Math.abs(Math.sin(k * 3)) * .05; p.model.armR.rotation.x = Math.sin(k * 2) * .3 - .2; p.model.armL.rotation.x = -Math.sin(k * 2) * .3; animAccessories(p.model, k);
    }
    pickDemoFrame(p, ts, e);
    renderer.render(scene, cam);
  };
  p.raf = requestAnimationFrame(loop);
}
function pickModel(p) {
  if (p.model) p.scene.remove(p.model.g);
  p.model = buildHero(p.T, p.shown, { scale: 1.05, noShadow: true }); p.scene.add(p.model.g);
}
// Anteprima di attacco e super: forma sul terreno, portata e colpi animati, in scala ridotta.
const DEMO_K = 3 / 13;
function pickDemoText(p) {
  let el = p.root.querySelector('#bw-dtxt'); if (!el) return;
  if (!p.demo) { el.style.display = 'none'; return }
  let x = H[p.shown], sup = p.demo.sup, sh = shapeOf(p.shown, sup), m = n => String(n).replace('.', ',') + ' m';
  el.style.display = 'block';
  el.innerHTML = sup ? `<b>⭐ ${esc(x.supName)}</b> · portata ${m(sh.range)}${sh.k === 'spot' ? ' · area ' + m(sh.rad) : ''}` : `<b>⚔️ ${esc(x.atk)}</b> · portata ${m(sh.range)} · danno ${x.dmgShow}${sh.k === 'spot' ? ' · area ' + m(sh.rad) : ''}`;
}
function pickDemoBuild(p, T) {
  const mat = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide });
  let g = new T.Group(), dir = new T.Group(); dir.rotation.y = -HPI; g.add(dir); p.scene.add(g); g.visible = false;
  let flat = (geo, m, parent = dir) => { let o = new T.Mesh(geo, m); o.rotation.x = -HPI; o.renderOrder = 2; parent.add(o); return o };
  let d = p.dm = { g, dir, T };
  d.floor = flat(new T.CircleGeometry(1, 48), mat('#1a1040', .55), g); d.floor.position.y = -.005;
  d.ring = flat(new T.RingGeometry(.965, 1, 72), mat('#ffffff', .9), g); d.ring.position.y = .01;
  d.line = flat(new T.PlaneGeometry(1, 1).translate(0, .5, 0), mat('#ffffff', .35)); d.line.position.y = .02;
  d.cone = flat(new T.CircleGeometry(1, 30, HPI - .5, 1), mat('#ffffff', .35)); d.cone.position.y = .02;
  d.spot = flat(new T.CircleGeometry(1, 40), mat('#ffffff', .3)); d.spot.position.y = .025;
  d.spotEdge = flat(new T.RingGeometry(.92, 1, 48), mat('#ffffff', .9)); d.spotEdge.position.y = .03;
  d.balls = Array.from({ length: 12 }, () => { let b = new T.Mesh(new T.SphereGeometry(.07, 12, 8), new T.MeshBasicMaterial({ color: '#ffffff' })); dir.add(b); b.visible = false; return b });
}
function pickDemoFrame(p, ts, e) {
  let d = p.dm; if (!d) return;
  d.g.visible = e > .02; if (!d.g.visible) return;
  let demo = p.demo || p.lastDemo; if (p.demo) p.lastDemo = p.demo; if (!demo) return;
  let h = p.shown, x = H[h], sup = demo.sup, sh = shapeOf(h, sup), K = DEMO_K, R = sh.range * K;
  let col = sup ? '#ffd23a' : x.accent, ink = new d.T.Color(col);
  for (let o of [d.line, d.cone, d.spot, d.spotEdge, d.ring]) o.material.color.copy(ink);
  d.ring.material.color.set(sup ? '#ffd23a' : '#ffffff');
  d.floor.scale.setScalar((R + (sh.k === 'spot' ? sh.rad * K : 0) + .3) * e);
  d.ring.scale.setScalar(R * e);
  d.line.visible = d.cone.visible = d.spot.visible = d.spotEdge.visible = false; d.balls.forEach(b => b.visible = false);
  let period = sup ? 1.6 : 1.1, t = ((ts - demo.t0) / 1000) % period, n = Math.floor((ts - demo.t0) / 1000 / period), f = t / period;
  if (n !== demo.n) { demo.n = n; if (p.demo) sfx(sup ? 'super' : HERO_SFX[h], .35); if (p.model) p.model.armR.rotation.x = -1.6 }
  if (p.model && f < .25) { p.model.armR.rotation.x = -1.6 + f * 4; p.model.rig.position.z = Math.sin(f * 4 * PI) * .08 }
  const ball = (i, bx, bz, by = .3, s = 1) => { let b = d.balls[i]; b.visible = true; b.position.set(bx, by, bz); b.scale.setScalar(s * 1.4); b.material.color.copy(ink) };
  // Coordinate locali di "dir": -z = avanti (verso destra sullo schermo).
  if (sh.k === 'spot') {
    let dist = Math.min(sh.range, Math.max(1.5, sh.range * .85)) * K, rad = sh.rad * K;
    d.spot.visible = d.spotEdge.visible = true; d.spot.position.z = d.spotEdge.position.z = -dist; d.spot.scale.setScalar(rad); d.spotEdge.scale.setScalar(rad);
    d.line.visible = true; d.line.scale.set(.03, dist, 1); d.line.material.opacity = .5;
    let fl = Math.min(1, f / .55); if (f < .55) ball(0, 0, -dist * fl, .35 + Math.sin(fl * PI) * .9, 1.3);
    d.spot.material.opacity = f >= .55 ? .65 - (f - .55) * 1.1 : .22;
  } else if (sh.k === 'cone') {
    d.cone.visible = true; d.cone.geometry.dispose(); d.cone.geometry = new d.T.CircleGeometry(1, 30, HPI - sh.half, sh.half * 2); d.cone.scale.setScalar(R);
    d.cone.material.opacity = .2 + Math.max(0, .5 - f) * .9;
    for (let i = 0; i < 5; i++) { let a = (i - 2) / 2 * sh.half, r = R * Math.min(1, f * 2.2); if (f < .5) ball(i, -dsin(a) * r, -dcos(a) * r, .25, 1.2) }
  } else if (sh.k === 'ring') {
    d.spot.visible = true; d.spot.position.z = 0; d.spot.scale.setScalar(R); d.spot.material.opacity = .12;
    for (let i = 0; i < 12; i++) { let a = i * TAU / 12, r = R * Math.min(1, f * 1.6); if (f < .65) ball(i, dcos(a) * r, dsin(a) * r) }
  } else {
    let w = sh.w * K; d.line.visible = true; d.line.scale.set(Math.max(.1, w), R, 1); d.line.material.opacity = .5;
    let shots = !sup && h === 4 ? 3 : !sup && h === 2 ? 5 : !sup && h === 11 ? 2 : sup && h === 5 ? 5 : 1;
    for (let i = 0; i < shots; i++) {
      let delay = !sup && h === 4 ? i * .08 : 0, ff = Math.min(1, Math.max(0, (f - delay) / .5)), ox = 0, ang = 0;
      if (!sup && h === 11) ox = (i ? 1 : -1) * .07; if ((!sup && h === 2) || (sup && h === 5)) ang = (i - (shots - 1) / 2) * (h === 2 ? .17 : .2);
      if (ff > 0 && ff < 1) ball(i, ox - Math.sin(ang) * R * ff, -Math.cos(ang) * R * ff, .3, sup && (h === 2 || h === 1 || h === 11) ? 2.2 : 1);
    }
  }
}
// Contorno cartoon (scafo invertito nero) sulle parti grandi: si legge bene anche senza post-processing.
const OUTLINE_MAT = new WeakMap();
function addOutlines(T, root) {
  let m = OUTLINE_MAT.get(T); if (!m) { m = new T.MeshBasicMaterial({ color: '#160f26', side: T.BackSide }); OUTLINE_MAT.set(T, m) }
  let list = []; root.traverse(o => { if (o.isMesh && o.material?.isMeshToonMaterial && !o.userData.noOutline) list.push(o) });
  for (let o of list) {
    let gm = o.geometry; if (!gm.boundingSphere) gm.computeBoundingSphere();
    let sc = Math.max(o.scale.x, o.scale.y, o.scale.z), r = gm.boundingSphere.radius * sc; if (r < .085) continue;
    let h = new T.Mesh(gm, m); h.scale.setScalar(1 + .028 / Math.max(.06, r) / 1); h.userData.outline = true; h.castShadow = false; o.add(h);
  }
}
// Dettagli che rendono ogni campione riconoscibile: mantelli, cristalli, ali di luce, schegge che orbitano...
function heroExtras(T, hero, k) {
  let { rig, head, armL, armR, weapon, add, M, S, Cy, Co, Bx, To, Oc, Ic, col, acc, dark, white, opts } = k;
  const glow = (c, o = 1) => new T.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
  const add2 = (...a) => { let o = add(...a); o.castShadow = false; return o };
  const orbit = (o, speed, r, y, ph) => { o.userData.orbit = speed; o.userData.r = r; o.userData.y = y; o.userData.ph = ph; return o };
  const float = (o, ph = 0) => { o.userData.float = ph + 1; o.userData.y0 = o.position.y; return o };
  const cape = (mat, w, h, x, y, z, rx = .12) => { let geo = new T.PlaneGeometry(w, h, 1, 4); geo.translate(0, -h / 2, 0); let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.x = rx; o.userData.wave = 1; o.userData.rx0 = rx; o.castShadow = !opts.noShadow; o.userData.noOutline = true; rig.add(o); return o };
  switch (hero.key) {
    case 'roccia': {
      let lava = glow('#ffb347'), lava2 = glow('#ff6a1a');
      for (let [x, y, rz, l] of [[.12, .95, .4, .38], [-.16, .8, -.5, .3], [.02, .65, .1, .22]]) add2(rig, Bx(.045, l, .03), x > 0 ? lava : lava2, x, y, .5, 0, 0, rz);
      let crown = new T.Group(); crown.position.set(0, .42, 0); head.add(crown);
      for (let i = 0; i < 5; i++) { let a = i * TAU / 5; add2(crown, Oc(.09), acc, Math.cos(a) * .2, .05 + (i % 2) * .06, Math.sin(a) * .2, .3, a, 0, .8, 1.8, .8) }
      crown.userData.spinY = .6;
      for (let A of [armL, armR]) { add2(A, Bx(.05, .05, .2), lava, 0, -.42, .2); }
      float(add2(rig, Oc(.07), glow('#ffcf8a'), .5, 1.7, -.2)); float(add2(rig, Oc(.05), glow('#ffcf8a'), -.45, 1.85, -.1), 2);
      break;
    }
    case 'bastione': {
      cape(M(hero.accent === '#ffd54a' ? '#c8333a' : hero.accent, { side: T.DoubleSide }), .72, .95, 0, 1.18, -.34);
      for (let x of [.36, -.36]) { add(rig, S(.2), acc, x, 1.18, 0, 0, 0, 0, 1.1, .7, 1.05); add2(rig, Co(.05, .16, 6), M('#ffffff'), x * 1.15, 1.3, 0, 0, 0, x > 0 ? -.6 : .6) }
      add2(head, Bx(.42, .035, .03), glow('#9ff0ff'), 0, .02, .43);
      add2(rig, Oc(.08), glow('#ffe36a'), 0, .9, .43, 0, 0, 0, 1, 1.3, .5);
      break;
    }
    case 'zanna': {
      let ice = M('#bfeeff', { emissive: '#4ab8ff', emissiveIntensity: .25 }), scarf = M('#d83a4a');
      for (let [x, y, z, s] of [[0, 1.35, -.45, 1.2], [.25, 1.22, -.42, .9], [-.25, 1.22, -.42, .9], [0, 1.1, -.55, .8]]) add(rig, Oc(.13 * s), ice, x, y, z, .2, .3, 0, .7, 1.6, .7);
      add(rig, To(.36, .07), scarf, 0, 1.2, .05, HPI, 0, 0, 1, 1, .8); let tail = add(rig, Bx(.14, .32, .05), scarf, .22, 1.02, .36, .2, 0, .25); tail.userData.wave = 1; tail.userData.rx0 = .2;
      add2(head, S(.12), M('#ffffff'), -.12, .4, .1, 0, 0, 0, 1.4, .5, 1.1); add2(head, S(.09), M('#ffffff'), .14, .42, .05, 0, 0, 0, 1.3, .5, 1);
      break;
    }
    case 'vela': {
      let scarf = M(hero.accent);
      for (let k2 of [-1, 1]) { let t = add(rig, Bx(.12, .5, .04), scarf, k2 * .08, 1.05, -.32, .5, 0, k2 * .12); t.userData.wave = 1; t.userData.rx0 = .5; t.userData.noOutline = true }
      add(rig, To(.27, .06), scarf, 0, 1.2, 0, HPI);
      let gog = new T.Group(); gog.position.set(0, .3, .2); gog.rotation.x = -.5; head.add(gog);
      for (let x of [-.12, .12]) { add(gog, To(.08, .025), dark, x, 0, .18); add2(gog, Cy(.07, .07, .02, 14), glow('#7ef3ff', .85), x, 0, .18, HPI) }
      add2(weapon, S(.05), glow('#7ef3ff'), 0, .1, .95).userData.pulse = 1;
      break;
    }
    case 'saetta': {
      let gold = M('#ffd23a', { emissive: '#ffb000', emissiveIntensity: .3 });
      add(rig, Oc(.11), gold, -.12, 1.05, .33, 0, 0, 0, 1, 1, .35);
      add(rig, To(.36, .045), M('#5a3a20'), 0, .95, 0, HPI, .5, 0, 1, 1, 1);
      for (let i = 0; i < 6; i++) { let a = i * .45 - 1.1; add2(rig, Cy(.025, .025, .09, 6), gold, Math.sin(a) * .36, .95 + Math.cos(a) * .05, Math.cos(a) * .36) }
      add(head, To(.27, .07, PI), M('#d23b3b'), 0, -.12, .05, 0, 0, PI, 1, 1, 1.25);
      add2(head, Co(.05, .3, 6), M('#ffffff'), .3, .55, -.1, 0, 0, -.6);
      break;
    }
    case 'freccia': {
      let leaf = M('#3f8a2a'), leaf2 = M('#6dbb3a');
      for (let x of [.3, -.3]) for (let i = 0; i < 3; i++) add(rig, Co(.09, .3, 5), i % 2 ? leaf2 : leaf, x * (1 + i * .12), 1.15 - i * .12, -.05 - i * .05, PI * .9, 0, x > 0 ? -.8 : .8, 1, 1, .4);
      add(head, Co(.06, .45, 6), M('#e2453c'), -.18, .5, -.2, -.5, 0, .5, 1, 1, .4);
      let cp = cape(M('#2f6a1f', { side: T.DoubleSide }), .55, .7, 0, 1.15, -.3);
      break;
    }
    case 'lumina': {
      let wingM = new T.MeshBasicMaterial({ color: '#fff3b8', transparent: true, opacity: .7, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
      for (let s of [-1, 1]) {
        let shp = new T.Shape(); shp.moveTo(0, 0); shp.bezierCurveTo(s * .3, .5, s * .9, .6, s * .85, .15); shp.bezierCurveTo(s * .8, -.15, s * .4, -.2, 0, -.05);
        let w = new T.Mesh(new T.ShapeGeometry(shp), wingM); w.position.set(s * .08, 1.15, -.28); w.rotation.y = -s * .5; w.userData.flap = s; w.userData.ry0 = -s * .5; w.userData.noOutline = true; rig.add(w);
      }
      for (let i = 0; i < 3; i++) orbit(add2(rig, S(.06), glow('#fff4b8'), 0, 0, 0), 1.6, .62, 1.0 + i * .25, i * 2.1);
      break;
    }
    case 'brina': {
      let ice = new T.MeshBasicMaterial({ color: '#c8f6ff', transparent: true, opacity: .9 });
      for (let i = 0; i < 4; i++) orbit(add2(rig, Oc(.09), ice, 0, 0, 0, 0, 0, 0, .6, 1.6, .6), -1.3, .68, .7 + (i % 2) * .5, i * 1.57);
      let flake = new T.Group(); flake.position.set(0, .92, -.25); head.add(flake);
      for (let i = 0; i < 3; i++) add2(flake, Bx(.26, .035, .035), glow('#e8fbff'), 0, 0, 0, 0, 0, i * PI / 3);
      flake.userData.pulse = 1;
      cape(M('#2c4d9a', { side: T.DoubleSide }), .6, .8, 0, 1.12, -.3);
      break;
    }
    case 'brace': {
      for (let i = 0; i < 4; i++) add(rig, Co(.08 - i * .01, .2, 5), acc, 0, 1.2 - i * .17, -.36 - i * .03, -.6);
      add2(head, Co(.06, .2, 5), acc, 0, .4, -.15, -.6);
      let tl = rig.userData.tail; if (tl) { let fl = add2(tl, Co(.12, .35, 8), glow('#ffb11a', .9), 0, .2, -.85, -1.5); fl.userData.flicker = 1; let fl2 = add2(tl, Co(.07, .22, 8), glow('#fff0a0'), 0, .18, -.82, -1.5); fl2.userData.flicker = 2 }
      for (let k2 of [-1, 1]) add2(head, S(.035), glow('#ff6a1a', .9), k2 * .1, -.08, .58);
      break;
    }
    case 'miccia': {
      let bomb = M('#2a2a34'), spark = glow('#ffcf4a');
      for (let x of [-.26, .26]) { add(rig, S(.17), bomb, x, .95, -.42); let f = add2(rig, S(.04), spark, x, 1.15, -.45); f.userData.flicker = 1 }
      for (let i = 0; i < 6; i++) { let a = -1.2 + i * .48; add(head, Co(.07, .22, 5), M('#ff8a3a'), Math.sin(a) * .3, .32 + Math.cos(a) * .08, -.1 - Math.abs(Math.cos(a)) * .05, -.4, 0, -a * .5) }
      add(rig, Bx(.5, .08, .1), M('#5a3a20'), 0, .68, .3);
      break;
    }
    case 'ampolla': {
      let glass = new T.MeshBasicMaterial({ color: '#d6ffd0', transparent: true, opacity: .45, depthWrite: false }), goo = glow('#6dff4a');
      add2(rig, Cy(.18, .22, .5, 14), glass, 0, 1.05, -.42); add2(rig, Cy(.16, .2, .3, 14), goo, 0, .92, -.42); add(rig, Cy(.07, .07, .14, 10), M('#a87a4a'), 0, 1.36, -.42);
      for (let i = 0; i < 4; i++) float(add2(rig, S(.04 + (i % 2) * .02), goo, (i - 1.5) * .12, 1.55 + i * .12, -.42), i);
      for (let k2 of [-1, 1]) add2(head, S(.05), glow('#b6ff9a', .8), k2 * .15, .02, .4);
      break;
    }
    case 'nova': {
      add(rig, Oc(.1), M(hero.accent, { emissive: hero.accent, emissiveIntensity: .5 }), 0, .95, .33, 0, 0, 0, 1, 1, .4);
      for (let x of [.36, -.36]) add(rig, S(.16), col, x, 1.18, 0, 0, 0, 0, 1.2, .7, 1.1);
      let hov = add2(rig, To(.32, .03), glow('#7ef3ff', .7), 0, .06, 0, HPI); hov.userData.pulse = 1;
      for (let i = 0; i < 2; i++) orbit(add2(rig, Oc(.05), glow('#7ef3ff'), 0, 0, 0), 2.2, .55, 1.5 + i * .1, i * PI);
      break;
    }
  }
}
function animAccessories(k, t) {
  k.g.traverse(o => {
    let u = o.userData; if (u.outline) return;
    if (u.spin) o.rotation.z = t * 2; if (u.pulse) o.scale.setScalar(1 + Math.sin(t * 8) * .15);
    if (u.spinY) o.rotation.y = t * u.spinY;
    if (u.orbit) { o.position.set(Math.cos(t * u.orbit + u.ph) * u.r, u.y + Math.sin(t * 2 + u.ph) * .06, Math.sin(t * u.orbit + u.ph) * u.r); o.rotation.y = t * 3 }
    if (u.float) o.position.y = u.y0 + Math.sin(t * 3 + u.float) * .06;
    if (u.wave) o.rotation.x = (u.rx0 || 0) + Math.sin(t * 5 + o.position.x * 3) * .14;
    if (u.flap) o.rotation.y = u.ry0 + Math.sin(t * 4) * .3 * u.flap;
    if (u.flicker) o.scale.setScalar(1 + Math.sin(t * 25 * u.flicker) * .15 + Math.sin(t * 13) * .1);
  });
  let w = k.rig.userData.wings; if (w) { w[0].rotation.z = Math.sin(t * 6) * .25; w[1].rotation.z = -Math.sin(t * 6) * .25 }
  let tl = k.rig.userData.tail; if (tl) tl.rotation.y = Math.sin(t * 3) * .4;
}

// ---------------------------------------------------------------------------------------------
// Arena: DOM, comandi e invio
// ---------------------------------------------------------------------------------------------
function disposeArena() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  if (v.scene) {
    let g = new Set(), mm = new Set();
    v.scene.traverse(o => { if (o.geometry && !o.userData.shared) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => mm.add(x)) });
    g.forEach(x => { if (![...geoCache.values()].includes(x)) x.dispose() }); mm.forEach(x => { for (let k of ['map', 'gradientMap']) if (k === 'map') x[k]?.dispose?.(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
  stopMusic();
}
export function brawlDispose() { disposePick(); disposeArena() }
export function brawlView(r, ctx) {
  useMap(mapFor(r));
  let m = r.mini;
  if (m.stage === 'brawlPick') { disposeArena(); pickView(r, ctx); return }
  disposePick(); arenaView(r, ctx);
}
function arenaView(r, ctx) {
  let m = r.mini;
  if (view && view.key === m.brawlKey && view.world.isConnected) { view.r = r; view.ctx = ctx; return }
  disposeArena(); ensureCss();
  ctx.app.innerHTML = `<section class="bw-wrap"><header class="bw-head"><div><small class="eyebrow">STAR PARTY · RISSA 3D TUTTI CONTRO TUTTI</small><h1>Arena delle <em>Gemme</em></h1><p>Raccogli 10 gemme 💎 dalle ${MINES.length === 2 ? "due" : "quattro"} miniere prima degli altri. Se vieni eliminato perdi tutte le gemme che porti!</p></div><div class="bw-clock"><small>TEMPO</small><b id="bw-clock">3:00</b><small id="bw-note">PREPARATI</small></div></header>
<div class="bw-world" id="bw-world">
<div class="bw-labels" id="bw-labels"></div><div class="bw-nums" id="bw-nums"></div><div class="bw-flash" id="bw-flash"></div>
<div class="bw-timer" id="bw-timer"><b id="bw-time">3:00</b><small>TEMPO</small></div>
<div class="bw-mine" id="bw-mygems"><b>💎 0</b><small>LE TUE GEMME / 10</small></div>
<div class="bw-top"><div class="bw-board" id="bw-board"></div></div>
<button class="bw-btn bw-mute" id="bw-mute" aria-label="Audio">🔊</button><button class="bw-btn bw-menu" id="bw-menu" aria-label="Menu">⏸</button>
<div class="bw-feed" id="bw-feed"></div>
<canvas class="bw-map" id="bw-map" width="288" height="224"></canvas>
<div class="bw-banner" id="bw-banner"></div>
<div class="bw-count" id="bw-count"><span>3</span></div>
<div class="bw-intro" id="bw-intro"><div class="bw-intro-card"><h2>💎 TUTTI CONTRO TUTTI 💎</h2><p>Il primo a 10 gemme conquista il podio · eliminato = perdi le gemme</p><div class="bw-vs" id="bw-vs"></div></div></div>
<div class="bw-dead" id="bw-dead"><div><span id="bw-dead-t">💥 Eliminato!</span><small id="bw-dead-s">Rinasci tra 3 s</small></div></div>
<div class="bw-pad bw-move" id="bw-pmove"><div class="bw-stick" id="bw-smove"></div><small>MUOVI</small></div>
<div class="bw-pad bw-sup" id="bw-psup"><span class="bw-ring" id="bw-supring"></span><div class="bw-stick" id="bw-ssup">⭐</div><small>SUPER</small></div>
<button class="bw-auto" id="bw-auto" aria-label="Attacco automatico"><b>🎯</b><small>AUTO</small><i class="bw-key">Q</i></button>
<div class="bw-pad bw-atk" id="bw-patk"><div class="bw-stick" id="bw-satk">⚔️</div><small>ATTACCA</small></div>
<div class="bw-spec" id="bw-spec"><div class="bw-spec-list" id="bw-spec-list"></div><button class="bw-spec-bar" id="bw-spec-bar"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="bw-spec-name">—</b></span><span>▲</span></button></div>
<p class="bw-help">WASD muovi · mouse mira · clic = attacco (tieni premuto per mirare) · tasto destro / SPAZIO = super · Q o 🎯 = colpo automatico · ESC menu</p>
<div class="bw-pause" id="bw-pause"><div><h3>⏸ Menu</h3><label>🎵 Musica<input type="range" id="bw-mvol" min="0" max="100"></label><label>🔊 Effetti<input type="range" id="bw-svol" min="0" max="100"></label><button class="ghost" id="bw-mute2">🔇 Silenzia tutto</button><p>La partita non si ferma: è online con gli altri giocatori. Le CPU hanno livelli diversi (facile, normale, difficile) in base al loro talento.</p><button id="bw-close">Torna a giocare</button></div></div>
<div class="bw-fallback" id="bw-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div></section>`;
  let world = ctx.app.querySelector('#bw-world');
  setTimeout(() => { if (world.isConnected) world.scrollIntoView({ block: MOBILE ? 'center' : 'nearest', behavior: 'smooth' }) }, 200);
  let v = view = {
    key: m.brawlKey, r, ctx, world, bot: /brawlbot/.test(location.hash), botMem: {}, keys: new Set(), listeners: [], raf: 0, lastFrame: 0,
    pending: [], lastTick: 0, lastMove: 0, sending: false, lastSend: 0, padX: 0, padY: 0, aim: null, mouse: { x: 0, y: 0, inside: false }, mouseW: null,
    chars: new Map(), evSeen: 0, nums: [], shake: 0, slow: 0, hudAt: 0, mapAt: 0, camInit: false, supWas: false, watch: null, watchAuto: true
  };
  let mine = (m.brawlInputs?.[ctx.uid] || []).at(-1); if (mine) v.lastTick = mine.tick;
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  v.on = on;
  bindPad({ pad: world.querySelector('#bw-pmove'), stick: world.querySelector('#bw-smove'), on, tuning: { dead: .12, curve: 1 }, set: (x, y) => { v.padX = x; v.padY = y; sampleInput(v) }, onDown: () => { unlockAudio(); startMusic() } });
  // Tasto AUTOMATICO: spara al nemico visibile più vicino solo se è a portata (tenendo premuto continua).
  let autoBtn = world.querySelector('#bw-auto'), autoPid = null;
  const autoDown = e => { e.preventDefault(); e.stopPropagation(); unlockAudio(); startMusic(); autoPid = e.pointerId; try { autoBtn.setPointerCapture?.(e.pointerId) } catch { } autoBtn.classList.add('on'); v.autoHold = true; v.autoNext = 0; autoFire(v, true) };
  const autoUp = e => { if (e.pointerId !== autoPid) return; autoPid = null; v.autoHold = false; autoBtn.classList.remove('on') };
  on(autoBtn, 'pointerdown', autoDown, { passive: false }); for (let t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(autoBtn, t, autoUp);
  on(autoBtn, 'contextmenu', e => e.preventDefault());
  bindAimPad(v, world.querySelector('#bw-patk'), world.querySelector('#bw-satk'), false);
  bindAimPad(v, world.querySelector('#bw-psup'), world.querySelector('#bw-ssup'), true);
  // Mouse: clic sinistro attacco, destro super. Tenere premuto = mira manuale.
  on(world, 'contextmenu', e => e.preventDefault());
  on(world, 'pointermove', e => { if (e.pointerType !== 'mouse') return; let b = world.getBoundingClientRect(); v.mouse.x = e.clientX - b.left; v.mouse.y = e.clientY - b.top; v.mouse.inside = true });
  on(world, 'pointerleave', e => { if (e.pointerType === 'mouse') v.mouse.inside = false });
  on(world, 'pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.target.closest('button,.bw-pause,.bw-spec')) return;
    unlockAudio(); startMusic();
    let b = world.getBoundingClientRect(); v.mouse.x = e.clientX - b.left; v.mouse.y = e.clientY - b.top; v.mouse.inside = true;
    if (e.button === 0 || e.button === 2) startAim(v, e.button === 2, 'mouse');
  });
  on(window, 'pointerup', e => { if (e.pointerType === 'mouse' && v.aim?.src === 'mouse' && ((e.button === 2) === v.aim.sup)) releaseAim(v) });
  on(window, 'keydown', e => {
    if (!view || view !== v) return;
    let typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (typing) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    v.keys.add(e.code); unlockAudio(); startMusic();
    if (e.code === 'Space' && !e.repeat && !v.aim) startAim(v, true, 'key');
    if (e.code === 'KeyQ' && !e.repeat) { v.autoHold = true; v.autoNext = 0; autoFire(v, true); autoBtn.classList.add('on') }
    if (MOVE_KEYS.has(e.code)) sampleInput(v);
    if (e.code === 'Escape' && !e.repeat) togglePause(v);
  });
  on(window, 'keyup', e => { v.keys.delete(e.code); if (e.code === 'Space' && v.aim?.src === 'key') releaseAim(v); if (e.code === 'KeyQ') { v.autoHold = false; autoBtn.classList.remove('on') } if (MOVE_KEYS.has(e.code)) sampleInput(v) });
  on(window, 'blur', () => { v.keys.clear(); v.aim = null; v.autoHold = false; autoBtn.classList.remove('on') });
  // Audio, menu e spettatore
  const muteBtn = world.querySelector('#bw-mute'), syncMute = () => { muteBtn.textContent = AUDIO.mute ? '🔇' : '🔊'; world.querySelector('#bw-mute2').textContent = AUDIO.mute ? '🔊 Riattiva audio' : '🔇 Silenzia tutto' };
  const toggleMute = () => { unlockAudio(); AUDIO.mute = !AUDIO.mute; try { localStorage.setItem('bw-mute', AUDIO.mute ? '1' : '0') } catch { } applyVolumes(); syncMute() };
  on(muteBtn, 'click', toggleMute); on(world.querySelector('#bw-mute2'), 'click', toggleMute); syncMute();
  on(world.querySelector('#bw-menu'), 'click', () => togglePause(v)); on(world.querySelector('#bw-close'), 'click', () => togglePause(v));
  let mv = world.querySelector('#bw-mvol'), sv = world.querySelector('#bw-svol'); mv.value = Math.round(AUDIO.musicVol * 100); sv.value = Math.round(sfxVolume() * 100);
  on(mv, 'input', () => { AUDIO.musicVol = mv.value / 100; try { localStorage.setItem('bw-music', String(AUDIO.musicVol)) } catch { } applyVolumes() });
  on(sv, 'input', () => { let g = document.getElementById('spSfxVolume'); if (g) { g.value = sv.value; g.dispatchEvent(new Event('input', { bubbles: true })) } });
  const spec = world.querySelector('#bw-spec');
  on(world.querySelector('#bw-spec-bar'), 'click', e => { e.preventDefault(); spec.classList.toggle('open'); v.specKey = '' });
  on(world.querySelector('#bw-spec-list'), 'click', e => { let b = e.target.closest('button[data-id]'); if (!b) return; v.watch = b.dataset.id; v.watchAuto = false; spec.classList.remove('open'); v.specKey = '' });
  ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Arena delle Gemme 3D non disponibile', e); world.querySelector('#bw-fallback').style.display = 'grid' });
  let loop = ts => {
    if (view !== v || !world.isConnected) { if (view === v) disposeArena(); return }
    v.raf = requestAnimationFrame(loop);
    let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
    try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
  };
  if (v.bot) window.__brawlView = () => view;
  v.raf = requestAnimationFrame(loop);
  // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
  v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) v.sim = brawlSim(v.r, Math.min(v.ctx.now(), v.r.mini.deadline), v.ctx.uid, v.pending); sampleInput(v); if (v.autoHold && performance.now() >= (v.autoNext || 0)) autoFire(v, false); flush(v) } catch (e) { if (!v.err2) { v.err2 = 1; console.error(e) } } }, 25);
}
function togglePause(v) { let p = v.world.querySelector('#bw-pause'); p.classList.toggle('on'); let sv = v.world.querySelector('#bw-svol'); if (sv) sv.value = Math.round(sfxVolume() * 100) }
function playing(v) { let r = v.r, m = r.mini, now = v.ctx.now(); return m.stage === 'brawlPlay' && now >= m.startsAt && now < m.deadline && (m.brawlIds || []).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu }
function meOf(v) { return v.sim?.players.find(p => p.id === v.ctx.uid) || null }
// Pad di mira touch: tocco veloce = mira automatica, trascinare = mira manuale (si spara al rilascio).
function bindAimPad(v, pad, stick, sup) {
  let pid = null;
  const move = e => {
    if (pid !== e.pointerId || !v.aim) return; e.preventDefault();
    let b = pad.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2), len = Math.hypot(dx, dy), max = b.width * .5;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max }
    stick.style.left = 50 + dx / b.width * 100 * .8 + '%'; stick.style.top = 50 + dy / b.height * 100 * .8 + '%';
    if (len > b.width * .16) { v.aim.moved = true; v.aim.dx = dx / len; v.aim.dz = dy / len; v.aim.frac = clamp((len - b.width * .12) / (max - b.width * .12), .05, 1) }
    else if (!v.aim.moved) { v.aim.dx = 0; v.aim.dz = 0 }
  };
  const up = e => { if (pid !== e.pointerId) return; pid = null; stick.style.left = '50%'; stick.style.top = '50%'; if (v.aim?.src === 'touch' && v.aim.sup === sup) releaseAim(v) };
  v.on(pad, 'pointerdown', e => { e.preventDefault(); unlockAudio(); startMusic(); pid = e.pointerId; pad.setPointerCapture?.(e.pointerId); startAim(v, sup, 'touch'); move(e) }, { passive: false });
  v.on(pad, 'pointermove', move, { passive: false }); v.on(pad, 'pointerup', up); v.on(pad, 'pointercancel', e => { if (pid === e.pointerId) { pid = null; v.aim = null; stick.style.left = '50%'; stick.style.top = '50%' } }); v.on(pad, 'lostpointercapture', up);
}
function startAim(v, sup, src) {
  if (!playing(v)) return;
  let me = meOf(v); if (!me || !me.alive) return;
  if (sup && me.sup < 1) { showBanner(v, '⭐ Super non ancora carica: colpisci gli avversari!', 900, 'bad'); return }
  v.aim = { sup, src, t0: performance.now(), moved: false, dx: 0, dz: 0, frac: 1 };
}
// Direzione e distanza verso il mouse (sul terreno).
function mouseAim(v, me, range) { let w = v.mouseW; if (!w) return null; let dx = w.x - me.x, dz = w.z - me.z, d = Math.hypot(dx, dz); if (d < .2) return null; return [dx / d, dz / d, clamp(d / range, .05, 1)] }
function autoAim(v, me, range) {
  let best = null, bd = (range * 1.12) ** 2;
  for (let q of v.sim.players) { if (q === me || !brawlVisible(v.sim, me, q) || q.fly) continue; let dx = q.x - me.x, dz = q.z - me.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = q } }
  if (best) { let d = Math.sqrt(bd); return [(best.x - me.x) / d, (best.z - me.z) / d, clamp(d / range, .05, 1)] }
  let l = Math.hypot(me.fx, me.fz) || 1; return [me.fx / l, me.fz / l, .8];
}
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
// Bersaglio del tasto automatico: il nemico visibile più vicino entro la portata dell'attacco.
function autoTarget(v, me) {
  let range = H[me.h].range + .35, best = null, bd = range * range;
  for (let q of v.sim.players) { if (q === me || !q.alive || q.done || q.fly || !brawlVisible(v.sim, me, q)) continue; let dx = q.x - me.x, dz = q.z - me.z, d = dx * dx + dz * dz; if (d <= bd) { bd = d; best = q } }
  if (!best) return null; let d = Math.sqrt(bd) || 1; return [(best.x - me.x) / d, (best.z - me.z) / d, clamp(d / H[me.h].range, .05, 1)];
}
function autoFire(v, first) {
  if (!playing(v) || !v.sim) return; let me = meOf(v); if (!me || !me.alive) return;
  let dir = autoTarget(v, me);
  if (!dir) { if (first) { let b = v.world.querySelector('#bw-auto'); b.classList.remove('none'); void b.offsetWidth; b.classList.add('none'); showBanner(v, '🎯 Nessun nemico a portata', 700, 'bad') } return }
  if (me.ammo < 1) { if (first) sfx('empty'); return }
  if (me.atkCd > 0 && !first) return;
  queueEvent(v, eventMask(false, dir[0], dir[1], dir[2])); v.autoNext = performance.now() + 260;
}
function releaseAim(v) {
  let a = v.aim; v.aim = null; if (!a || !playing(v)) return;
  let me = meOf(v); if (!me || !me.alive) return;
  let hero = H[me.h], range = a.sup ? hero.supRange : hero.range, quick = performance.now() - a.t0 < 190;
  let dir = null;
  if (a.src === 'touch') dir = a.moved ? [a.dx, a.dz, a.frac] : null;
  else dir = quick ? null : mouseAim(v, me, range);
  if (!dir) dir = (a.src !== 'touch' && !quick) ? mouseAim(v, me, range) : null;
  if (!dir) dir = autoAim(v, me, range);
  if (a.sup) { if (me.sup < 1) return; queueEvent(v, eventMask(true, dir[0], dir[1], dir[2])) }
  else { if (me.ammo < 1) { sfx('empty'); showBanner(v, '🔋 Munizioni finite: aspetta la ricarica', 700, 'bad'); return } queueEvent(v, eventMask(false, dir[0], dir[1], dir[2])) }
}
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function queueEvent(v, mask) {
  let cur = curTick(v), tick = Math.max(cur + 1, v.lastTick + 1); if (tick > TICKS || tick > cur + 6) return;
  v.pending.push({ tick, mask, ev: true }); v.lastTick = tick;
}
function sampleInput(v) {
  if (!playing(v)) return;
  let cur = curTick(v), k = v.keys, ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), iz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  let mx = ix || iz ? ix : v.padX, mz = ix || iz ? iz : v.padY, mask = Math.hypot(mx, mz) > .12 ? moveMask(mx, mz) : 0;
  if (v.bot && v.sim) { let out = brawlAutoPlay(v.sim, v.ctx.uid, v.botMem); if (out) { mask = out.move; if (out.evt && cur - (v.botEvAt || -99) > 3) { v.botEvAt = cur; queueEvent(v, out.evt) } } }
  if (mask === v.lastMove) return;
  let last = v.pending.at(-1);
  if (last && !last.ev && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMove = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > cur + 3 || tick > TICKS) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMove = mask;
}
async function flush(v) {
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'brawlPlay' || v.sending || now - v.lastSend < 90 || now > m.deadline + GRACE) return;
  let ack = new Set((m.brawlInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'brawlInput', key: m.brawlKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Arena delle Gemme: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Arena: costruzione della scena
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw) { let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t }
const prand = (() => { let s = 98765; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })();
function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#bw-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer; renderer.domElement.className = 'bw-gl';
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.6)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = MOBILE ? T.PCFShadowMap : T.PCFSoftShadowMap;
  v.world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#7fc6e8'); scene.fog = new T.Fog('#9fd4ea', 40, 95);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .9; scene.userData.spFxNoMotes = true;
  v.camera = new T.PerspectiveCamera(40, 1, .5, 200);
  let ramp = toonRamp(T), TM = (color, o = {}) => new T.MeshToonMaterial({ color, gradientMap: ramp, ...o });
  scene.add(new T.HemisphereLight('#e6f4ff', '#5b4a3a', 1.35));
  let sun = v.sun = new T.DirectionalLight('#fff1d6', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 90; sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  // Prato esterno e decorazioni
  let outer = new T.Mesh(new T.PlaneGeometry(220, 220), TM('#4f9a46')); outer.rotation.x = -HPI; outer.position.set(MAP_W / 2, -.05, MAP_H / 2); outer.receiveShadow = true; scene.add(outer);
  // Pavimento a piastrelle colorate (texture disegnata dalla mappa)
  let floorTex = canvasTex(T, MAP_W * 32, MAP_H * 32, (g) => {
    for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
      let c = BASE_TILES[z * MAP_W + x], chk = (x + z) % 2, mid = Math.abs(x + .5 - MAP_W / 2) < 5 && Math.abs(z + .5 - MAP_H / 2) < 4;
      g.fillStyle = c === 4 ? '#2a78b8' : mid ? (chk ? '#f1d9a8' : '#e7c88f') : (chk ? '#8fd16a' : '#7fc35e');
      g.fillRect(x * 32, z * 32, 32, 32);
      if (c !== 4) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x * 32 + 2, z * 32 + 2, 28, 3); g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(x * 32, z * 32 + 30, 32, 2) }
    }
    // Sentieri di sabbia verso le miniere
    for (let mn of MINES) { let gr = g.createRadialGradient(mn.x * 32, mn.z * 32, 10, mn.x * 32, mn.z * 32, 110); gr.addColorStop(0, 'rgba(210,150,255,.55)'); gr.addColorStop(1, 'rgba(210,150,255,0)'); g.fillStyle = gr; g.fillRect(mn.x * 32 - 120, mn.z * 32 - 120, 240, 240) }
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.setLineDash([14, 10]); g.beginPath(); g.arc(MAP_W * 16, MAP_H * 16, 70, 0, TAU); g.stroke();
  });
  let floor = new T.Mesh(new T.PlaneGeometry(MAP_W, MAP_H), TM('#ffffff', { map: floorTex })); floor.rotation.x = -HPI; floor.position.set(MAP_W / 2, 0, MAP_H / 2); floor.receiveShadow = true; scene.add(floor);
  // Bordo: staccionata
  let fenceMat = TM('#b07a45'), posts = [];
  for (let x = -.5; x <= MAP_W + .5; x += 1) posts.push([x, -.35], [x, MAP_H + .35]);
  for (let z = .5; z < MAP_H; z += 1) posts.push([-.35, z], [MAP_W + .35, z]);
  let postMesh = new T.InstancedMesh(new T.BoxGeometry(.22, .9, .22), fenceMat, posts.length), dm = new T.Object3D();
  posts.forEach(([x, z], i) => { dm.position.set(x, .45, z); dm.rotation.set(0, 0, 0); dm.updateMatrix(); postMesh.setMatrixAt(i, dm.matrix) }); postMesh.castShadow = true; scene.add(postMesh);
  for (let [x, z, w, d] of [[MAP_W / 2, -.35, MAP_W + 1, .1], [MAP_W / 2, MAP_H + .35, MAP_W + 1, .1], [-.35, MAP_H / 2, .1, MAP_H + 1], [MAP_W + .35, MAP_H / 2, .1, MAP_H + 1]]) for (let y of [.35, .7]) { let rail = new T.Mesh(new T.BoxGeometry(w, .1, d), fenceMat); rail.position.set(x, y, z); rail.castShadow = true; scene.add(rail) }
  // Alberi e rocce fuori dall'arena
  let trunkG = new T.CylinderGeometry(.18, .26, 1.2, 8), crownG = new T.IcosahedronGeometry(1.1, 0), rockG = new T.DodecahedronGeometry(.7, 0), trees = [];
  for (let i = 0; i < 90; i++) { let a = prand() * TAU, d = 2.5 + prand() * 16, x = MAP_W / 2 + dcos(a) * (MAP_W / 2 + d), z = MAP_H / 2 + dsin(a) * (MAP_H / 2 + d); if (z > MAP_H && z < MAP_H + 12 && x > -6 && x < MAP_W + 6 && prand() < .85) continue; trees.push([x, z, .55 + prand() * .45, prand() < .3]) }
  let trunks = new T.InstancedMesh(trunkG, TM('#7a4a2a'), trees.length), crowns = new T.InstancedMesh(crownG, TM('#3f8f3c'), trees.length), rocks = new T.InstancedMesh(rockG, TM('#9a96a4'), trees.length);
  let crownCol = new T.Color();
  trees.forEach(([x, z, s, rock], i) => {
    if (rock) { dm.position.set(x, .25 * s, z); dm.scale.setScalar(s); dm.rotation.set(prand(), prand() * 3, 0); dm.updateMatrix(); rocks.setMatrixAt(i, dm.matrix); dm.scale.setScalar(0); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix); crowns.setMatrixAt(i, dm.matrix); return }
    dm.rotation.set(0, prand() * 3, 0); dm.scale.setScalar(s); dm.position.set(x, .6 * s, z); dm.updateMatrix(); trunks.setMatrixAt(i, dm.matrix);
    dm.position.set(x, 1.7 * s, z); dm.scale.set(s, s * 1.15, s); dm.updateMatrix(); crowns.setMatrixAt(i, dm.matrix); crowns.setColorAt(i, crownCol.setHSL(.28 + prand() * .08, .5, .32 + prand() * .12));
    dm.scale.setScalar(0); dm.updateMatrix(); rocks.setMatrixAt(i, dm.matrix);
  });
  for (let o of [trunks, crowns, rocks]) { o.castShadow = true; scene.add(o) }
  // Muri, casse, cespugli e acqua (istanze; muri e casse si ricostruiscono quando vengono distrutti)
  let brick = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#8a3f24'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++)for (let x = 0; x < 3; x++) { let ox = (y % 2) * 21, c = 190 + prand() * 45 | 0; g.fillStyle = `rgb(${c},${c - 85},${c - 140})`; g.fillRect(x * 43 + ox + 2, y * 32 + 2, 39, 28) } });
  let wood = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#c98b4a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5528'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke(); g.strokeStyle = 'rgba(90,50,20,.35)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(10, 14 + i * 12); g.lineTo(w - 10, 14 + i * 12); g.stroke() } });
  v.wallMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1.3, 1), TM('#ffd0a8', { map: brick }), MAP_W * MAP_H); v.wallMesh.castShadow = v.wallMesh.receiveShadow = true;
  v.capMesh = new T.InstancedMesh(new T.BoxGeometry(1.06, .16, 1.06), TM('#f29a4a'), MAP_W * MAP_H); v.capMesh.castShadow = true;
  v.crateMesh = new T.InstancedMesh(new T.BoxGeometry(.9, .9, .9), TM('#ffffff', { map: wood }), MAP_W * MAP_H); v.crateMesh.castShadow = v.crateMesh.receiveShadow = true;
  scene.add(v.wallMesh, v.capMesh, v.crateMesh);
  let bushes = []; BASE_TILES.forEach((c, i) => { if (c === 3) bushes.push([i % MAP_W + .5, Math.floor(i / MAP_W) + .5]) });
  v.bushMat = TM('#3aa64a', { transparent: true, opacity: 1 });
  v.bushMesh = new T.InstancedMesh(new T.IcosahedronGeometry(.48, 1), v.bushMat, bushes.length * 3); v.bushMesh.castShadow = true;
  let bc = new T.Color(); bushes.forEach(([x, z], i) => { for (let k = 0; k < 3; k++) { dm.position.set(x + (prand() - .5) * .45, .45 + prand() * .25, z + (prand() - .5) * .45); dm.rotation.set(prand(), prand(), prand()); dm.scale.set(1, .9 + prand() * .4, 1); dm.updateMatrix(); v.bushMesh.setMatrixAt(i * 3 + k, dm.matrix); v.bushMesh.setColorAt(i * 3 + k, bc.setHSL(.3 + prand() * .06, .55, .36 + prand() * .1)) } });
  scene.add(v.bushMesh);
  let waters = []; BASE_TILES.forEach((c, i) => { if (c === 4) waters.push([i % MAP_W + .5, Math.floor(i / MAP_W) + .5]) });
  v.waterMat = new T.ShaderMaterial({
    transparent: true, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'varying vec3 vW;uniform float time;void main(){float a=sin(vW.x*3.1+time*1.7)*.5+sin(vW.z*2.7-time*1.3)*.5+sin((vW.x+vW.z)*5.+time*2.6)*.3;vec3 c=mix(vec3(.12,.45,.78),vec3(.35,.78,.98),smoothstep(-.3,1.,a));c+=vec3(1.)*smoothstep(.95,1.2,a)*.6;gl_FragColor=vec4(pow(c,vec3(2.2)),.88);}'
  });
  let water = new T.InstancedMesh(new T.PlaneGeometry(1, 1), v.waterMat, waters.length); water.userData.spFxSkip = true;
  waters.forEach(([x, z], i) => { dm.position.set(x, .04, z); dm.rotation.set(-HPI, 0, 0); dm.scale.setScalar(1); dm.updateMatrix(); water.setMatrixAt(i, dm.matrix) }); scene.add(water);
  // Miniere di cristalli (brillano a ritmo)
  v.mines = MINES.map(mn => {
    let g = new T.Group(); g.position.set(mn.x, 0, mn.z); scene.add(g);
    let base = new T.Mesh(new T.CylinderGeometry(.95, 1.15, .35, 8), TM('#6b5a7a')); base.position.y = .17; base.castShadow = base.receiveShadow = true; g.add(base);
    let cm = new T.MeshToonMaterial({ color: '#d27bff', gradientMap: ramp, emissive: '#9b2cff', emissiveIntensity: .8 }), list = [];
    for (let k = 0; k < 6; k++) { let a = k * TAU / 6, c = new T.Mesh(new T.OctahedronGeometry(k ? .28 : .5, 0), cm); c.position.set(k ? dcos(a) * .5 : 0, k ? .55 : .9, k ? dsin(a) * .5 : 0); c.scale.set(1, k ? 1.8 : 2, 1); c.rotation.set(k ? .3 * dcos(a) : 0, a, k ? .3 * dsin(a) : 0); c.castShadow = true; g.add(c); list.push(c) }
    let ring = new T.Mesh(new T.RingGeometry(1.35, 1.6, 40), new T.MeshBasicMaterial({ color: '#e6a8ff', transparent: true, opacity: .6, depthWrite: false })); ring.rotation.x = -HPI; ring.position.y = .03; g.add(ring);
    return { g, cm, list, ring };
  });
  // Gemme a terra (pool)
  v.gemMat = new T.MeshToonMaterial({ color: '#e59bff', gradientMap: ramp, emissive: '#a530ff', emissiveIntensity: .7 });
  let gemG = new T.OctahedronGeometry(.22, 0), shadowG = new T.CircleGeometry(.24, 16), shadowM = new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .25, depthWrite: false });
  v.gemPool = Array.from({ length: 60 }, () => { let g = new T.Group(), m = new T.Mesh(gemG, v.gemMat); m.scale.set(1, 1.5, 1); m.castShadow = true; g.add(m); let sh = new T.Mesh(shadowG, shadowM); sh.rotation.x = -HPI; sh.position.y = .02; g.add(sh); g.visible = false; scene.add(g); return { g, m, sh } });
  // Proiettili (pool con scia)
  let coreG = new T.SphereGeometry(1, 12, 10), trailG = new T.CylinderGeometry(1, 0, 1, 10, 1, true); trailG.rotateX(HPI); trailG.translate(0, 0, -.5);
  // Forme dei colpi: freccia vera, schegge di ghiaccio, scudo a disco, dardi allungati; alone luminoso pulsante.
  let arrowG = new T.ConeGeometry(.5, 2.4, 6); arrowG.rotateX(HPI); let boltG = new T.CapsuleGeometry(.5, 2.2, 4, 8); boltG.rotateX(HPI);
  v.shotGeo = { sphere: coreG, ice: new T.OctahedronGeometry(1, 0), shard: new T.IcosahedronGeometry(1, 0), disc: new T.CylinderGeometry(1, 1, .25, 20), arrow: arrowG, bolt: boltG };
  let haloG = new T.SphereGeometry(1, 14, 10);
  v.shotPool = Array.from({ length: 110 }, () => { let g = new T.Group(), core = new T.Mesh(coreG, new T.MeshBasicMaterial({ color: '#fff' })), trail = new T.Mesh(trailG, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .6, depthWrite: false, blending: T.AdditiveBlending })), halo = new T.Mesh(haloG, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .32, depthWrite: false, blending: T.AdditiveBlending })); g.add(core, trail, halo); g.visible = false; scene.add(g); return { g, core, trail, halo, k: '' } });
  // Lampi alla bocca dell'arma e stelle d'impatto
  v.flashPool = Array.from({ length: 16 }, () => { let m = new T.Mesh(haloG, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthWrite: false, blending: T.AdditiveBlending })); m.visible = false; scene.add(m); return { m, t: 0, life: 0, s: 1 } });
  let starShape = new T.Shape(); for (let i = 0; i < 8; i++) { let a = i * TAU / 8, r = i % 2 ? .35 : 1; i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(r, 0) }
  let starG = new T.ShapeGeometry(starShape);
  v.starPool = Array.from({ length: 14 }, () => { let m = new T.Mesh(starG, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 1, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); m.visible = false; scene.add(m); return { m, t: 0, life: 0, s: 1 } });
  // Colonne di luce delle super
  v.pillarPool = Array.from({ length: 4 }, () => { let m = new T.Mesh(new T.CylinderGeometry(.9, 1.2, 6, 20, 1, true), new T.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: .5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); m.visible = false; scene.add(m); return { m, t: 0, life: 0 } });
  // Bombe a parabola + ombra del punto d'impatto
  let bombG = new T.SphereGeometry(.22, 14, 10), ringG = new T.RingGeometry(.85, 1, 40);
  v.lobPool = Array.from({ length: 20 }, () => { let b = new T.Mesh(bombG, TM('#2a2a34')); b.castShadow = true; let t = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: '#ff5040', transparent: true, opacity: .6, depthWrite: false })); t.rotation.x = -HPI; let f = new T.Mesh(shadowG, shadowM); f.rotation.x = -HPI; scene.add(b, t, f); b.visible = t.visible = f.visible = false; return { b, t, f } });
  // Zone (fuoco, veleno, bufera, albero sacro)
  let discG = new T.CircleGeometry(1, 40);
  v.zonePool = Array.from({ length: 20 }, () => { let d = new T.Mesh(discG, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .4, depthWrite: false })), e = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .8, depthWrite: false })); d.rotation.x = e.rotation.x = -HPI; d.position.y = .035; e.position.y = .04; let tree = new T.Group(); let tr = new T.Mesh(new T.CylinderGeometry(.14, .22, 1.3, 8), TM('#a77a4a')); tr.position.y = .65; let cr = new T.Mesh(new T.IcosahedronGeometry(.75, 1), new T.MeshToonMaterial({ color: '#b8ffb0', gradientMap: ramp, emissive: '#5dff6a', emissiveIntensity: .5 })); cr.position.y = 1.55; tree.add(tr, cr); scene.add(d, e, tree); d.visible = e.visible = tree.visible = false; return { d, e, tree } });
  // Onde d'urto, coni d'attacco e raggi
  v.ringPool = Array.from({ length: 24 }, () => { let m = new T.Mesh(new T.RingGeometry(.8, 1, 48), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .8, depthWrite: false, side: T.DoubleSide })); m.rotation.x = -HPI; m.visible = false; scene.add(m); return { m, t: 0, life: 0, r: 1 } });
  v.conePool = Array.from({ length: 8 }, () => { let m = new T.Mesh(new T.CircleGeometry(1, 24, -.6, 1.2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .6, depthWrite: false, side: T.DoubleSide })); m.visible = false; scene.add(m); return { m, t: 0, life: 0 } });
  v.beamPool = Array.from({ length: 4 }, () => { let m = new T.Mesh(new T.CylinderGeometry(.22, .22, 1, 12, 1, true), new T.MeshBasicMaterial({ color: '#b6fff4', transparent: true, opacity: .9, depthWrite: false, blending: T.AdditiveBlending })); m.visible = false; scene.add(m); return { m, t: 0, life: 0 } });
  // Particelle (pool istanziato) e coriandoli
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.09, 0), new T.MeshBasicMaterial({ color: '#fff' }), 700), list: [] };
  v.pfx.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); v.pfx.mesh.count = 0; v.pfx.mesh.frustumCulled = false; v.pfx.mesh.setColorAt(0, new T.Color('#fff')); scene.add(v.pfx.mesh);
  // Scintille luminose (additive): fuoco, magia, colpi
  v.gfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.11, 0), new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, blending: T.AdditiveBlending }), 600), list: [] };
  v.gfx.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); v.gfx.mesh.count = 0; v.gfx.mesh.frustumCulled = false; v.gfx.mesh.setColorAt(0, new T.Color('#fff')); scene.add(v.gfx.mesh);
  v.dm = new T.Object3D(); v.col = new T.Color();
  // Indicatore di mira sul terreno
  let aim = v.aimG = new T.Group(); aim.visible = false; scene.add(aim);
  let aimM = new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .35, depthWrite: false });
  v.aimLine = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0, .5, 0), aimM); v.aimLine.rotation.x = -HPI;
  v.aimCone = new T.Mesh(new T.CircleGeometry(1, 30, 0, 1), aimM); v.aimCone.rotation.x = -HPI;
  v.aimSpot = new T.Mesh(new T.RingGeometry(.86, 1, 40), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .7, depthWrite: false })); v.aimSpot.rotation.x = -HPI;
  v.aimFill = new T.Mesh(discG, aimM); v.aimFill.rotation.x = -HPI;
  v.aimRange = new T.Mesh(new T.RingGeometry(.97, 1, 64), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .25, depthWrite: false })); v.aimRange.rotation.x = -HPI;
  aim.add(v.aimLine, v.aimCone, v.aimSpot, v.aimFill, v.aimRange); aim.position.y = .06;
  v.aimMat = aimM;
  v.ray = new T.Raycaster(); v.plane = new T.Plane(new T.Vector3(0, 1, 0), 0); v.v2 = new T.Vector2(); v.v3 = new T.Vector3(); v.tmp = new T.Vector3();
  v.tver = -1; v.ready = true;
  import('./three-assets.js?v=3').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, 'park', 0.3) } }).catch(e => console.warn('Arena delle Gemme: rilievo non caricato', e));
}
// Muri e casse: ricostruiti quando la mappa cambia (casse rotte, muri abbattuti dalla megabomba).
function rebuildTiles(v, s) {
  let dm = v.dm, nw = 0, nc = 0;
  for (let i = 0; i < s.tiles.length; i++) {
    let c = s.tiles[i], x = i % MAP_W + .5, z = Math.floor(i / MAP_W) + .5;
    if (c === 1) { dm.position.set(x, .65, z); dm.rotation.set(0, 0, 0); dm.scale.setScalar(1); dm.updateMatrix(); v.wallMesh.setMatrixAt(nw, dm.matrix); dm.position.y = 1.36; dm.updateMatrix(); v.capMesh.setMatrixAt(nw, dm.matrix); nw++ }
    else if (c === 2) { dm.position.set(x, .45, z); dm.rotation.set(0, (i * 1.7) % .3 - .15, 0); dm.scale.setScalar(1); dm.updateMatrix(); v.crateMesh.setMatrixAt(nc, dm.matrix); nc++ }
  }
  v.wallMesh.count = v.capMesh.count = nw; v.crateMesh.count = nc;
  v.wallMesh.instanceMatrix.needsUpdate = v.capMesh.instanceMatrix.needsUpdate = v.crateMesh.instanceMatrix.needsUpdate = true;
  v.tver = s.tver; v.tilesKey = s.tiles; v.tilesCopy = s.tiles.slice();
}
function sameTiles(a, b) { if (!a || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true }

// ---------------------------------------------------------------------------------------------
// Arena: personaggi, effetti, telecamera
// ---------------------------------------------------------------------------------------------
function makeChar(v, p) {
  let T = v.T, k = buildHero(T, p.h), id = p.id, ink = v.ctx.color(id) || '#ffffff';
  let ring = new T.Mesh(new T.RingGeometry(.5, .64, 32), new T.MeshBasicMaterial({ color: ink, transparent: true, opacity: .85, depthWrite: false })); ring.rotation.x = -HPI; ring.position.y = .05; k.g.add(ring);
  let glow = new T.Mesh(new T.RingGeometry(.66, .9, 32), new T.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: .0, depthWrite: false, blending: T.AdditiveBlending })); glow.rotation.x = -HPI; glow.position.y = .06; k.g.add(glow);
  let bubble = new T.Mesh(new T.SphereGeometry(1.05, 20, 14), new T.MeshBasicMaterial({ color: '#9ff0ff', transparent: true, opacity: .22, depthWrite: false, blending: T.AdditiveBlending })); bubble.position.y = .95; bubble.visible = false; k.g.add(bubble);
  let stars = new T.Group(); stars.position.y = 2.05; for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.1, 0), new T.MeshBasicMaterial({ color: '#ffe14a' })); st.position.set(dcos(i * 2.1) * .4, 0, dsin(i * 2.1) * .4); stars.add(st) } stars.visible = false; k.g.add(stars);
  let shadow = new T.Mesh(new T.CircleGeometry(.45, 20), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .3, depthWrite: false })); shadow.rotation.x = -HPI; shadow.position.y = .03; v.scene.add(shadow);
  for (let m of k.mats) { m.emissive = new T.Color('#000000') }
  let anim = []; k.g.traverse(o => { let u = o.userData; if (u.spin || u.pulse || u.spinY || u.orbit || u.float || u.wave || u.flap || u.flicker) anim.push(o) });
  wearOutfit(T, k, outfitOf(v.r, id), { r: .38, yaw: Math.PI, noBody: true, hide: outfitOf(v.r, id)?.hat ? k.head.children.filter(o => o.position.y > .16 && !o.userData.outline) : [] });
  v.scene.add(k.g);
  // Etichetta: ritratto Star Party, nome, vita, munizioni (solo le mie) e gemme.
  let mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  let tag = document.createElement('div'); tag.className = 'bw-tag' + (mine ? ' me' : ''); tag.style.setProperty('--ink', ink);
  let carry = document.createElement('div'); carry.className = 'bw-carry';
  let pic = document.createElement('div'); pic.className = 'bw-pic'; pic.textContent = ch?.icon || H[p.h].icon;
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let name = document.createElement('div'); name.className = 'bw-name'; name.innerHTML = `<i>${H[p.h].icon}</i> ${esc(v.r.players[id]?.name || 'Giocatore')} <i class="bw-gemc"></i>`;
  let hp = document.createElement('div'); hp.className = 'bw-hp'; hp.innerHTML = '<i></i><b></b>';
  let ammo = document.createElement('div'); ammo.className = 'bw-ammo'; ammo.innerHTML = '<i></i><i></i><i></i>'; if (!mine) ammo.style.display = 'none';
  tag.append(carry, pic, name, hp, ammo); v.world.querySelector('#bw-labels').append(tag);
  let outlines = []; k.g.traverse(o => { if (o.userData.outline) outlines.push(o) });
  return { ...k, outlines, ring, glow, bubble, stars, shadow, anim, tag, carry, gemc: name.querySelector('.bw-gemc'), hpBar: hp.querySelector('i'), hpTxt: hp.querySelector('b'), ammoEls: [...ammo.children], x: p.x, z: p.z, y: 0, yaw: 0, phase: 0, flash: 0, shot: 0, pop: 1, seen: {}, transp: false, init: false };
}
function burst(v, x, y, z, n, color, speed, up, life, size = 1, grav = 9) {
  // I colori chiari diventano scintille luminose, quelli scuri (fumo, legno, pietra) restano opachi.
  let c = v.col.set(color), lum = c.r * .3 + c.g * .55 + c.b * .15, L = lum > .5 && v.gfx ? v.gfx.list : v.pfx.list, cap = L === v.pfx.list ? 680 : 590;
  for (let i = 0; i < n && L.length < cap; i++) { let a = Math.random() * TAU, s = speed * (.35 + Math.random() * .65); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.4 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color, grav }) }
}
function flash(v, x, y, z, color, size = .5, life = .12) { let o = v.flashPool.find(q => q.life <= 0) || v.flashPool[0]; o.t = 0; o.life = life; o.s = size; o.m.position.set(x, y, z); o.m.material.color.set(color); o.m.visible = true }
function star(v, x, y, z, color, size = .6, life = .22) { let o = v.starPool.find(q => q.life <= 0) || v.starPool[0]; o.t = 0; o.life = life; o.s = size; o.m.position.set(x, y, z); o.m.material.color.set(color); o.m.rotation.z = Math.random() * TAU; o.m.visible = true }
function pillar(v, x, z, color) { let o = v.pillarPool.find(q => q.life <= 0) || v.pillarPool[0]; o.t = 0; o.life = .7; o.m.position.set(x, 3, z); o.m.material.color.set(color); o.m.visible = true }
function ring(v, x, z, r, color, life = .45, y = .08) { let o = v.ringPool.find(q => q.life <= 0) || v.ringPool[0]; o.t = 0; o.life = life; o.r = r; o.m.position.set(x, y, z); o.m.material.color.set(color); o.m.visible = true }
function swoosh(v, x, z, dx, dz, range, half, color) { let o = v.conePool.find(q => q.life <= 0) || v.conePool[0]; o.t = 0; o.life = .22; o.m.geometry.dispose(); o.m.geometry = new v.T.CircleGeometry(1, 24, -half, half * 2); o.m.scale.setScalar(range); o.m.position.set(x, .25, z); o.m.rotation.set(-HPI, 0, Math.atan2(-dz, dx)); o.m.material.color.set(color); o.m.visible = true }
function num(v, x, z, text, cls, y = 2.1) {
  let box = v.world.querySelector('#bw-nums'); let el = v.nums.find(n => n.life <= 0);
  if (!el) { if (v.nums.length >= 40) el = v.nums[0]; else { let d = document.createElement('div'); d.className = 'bw-num'; box.append(d); el = { el: d, life: 0 }; v.nums.push(el) } }
  el.el.className = 'bw-num ' + (cls || ''); el.el.textContent = text; el.x = x + (Math.random() - .5) * .5; el.z = z; el.y = y; el.life = 1; el.el.style.display = 'block';
}
const SHOT_LOOK = { shield: ['#ffd54a', .32, .3], hail: ['#dff6ff', .13, .25], snipe: ['#fff7b0', .12, 1.3], bullet: ['#ffcf7a', .1, .8], arrow: ['#f6e27a', .1, .9], seed: ['#fff6a8', .2, .6], frost: ['#a8ecff', .22, .7], laser: ['#ff7ad0', .11, 1], wave: ['#e9f6ff', .7, .8] };
const HERO_SFX = ['punch', 'shield', 'hail', 'snipe', 'bullet', 'arrow', 'seed', 'frost', 'fire', 'lob', 'lob', 'laser'];
function focusOf(v, s) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  if (me && !me.done && !v.r.players[v.ctx.uid]?.cpu) return me;
  let others = s.players.filter(p => p !== me && !p.done), w = others.find(p => p.id === v.watch);
  if (!w || (v.watchAuto && !w.alive && s.tick - w.dieT > 30)) { w = others.slice().sort((a, b) => b.gems - a.gems || a.i - b.i)[0] || s.players[0]; if (w) { v.watch = w.id; v.watchAuto = true } }
  return w || me;
}
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now();
  let recap = m.stage === 'brawlRecap';
  if (recap && !v.concluded) { v.concluded = true; showConclusion(v, m.revealRows || []) }
  let simNow = recap ? Math.min(m.revealAt || now, m.deadline) : Math.min(now, m.deadline);
  let s = v.sim = brawlSim(r, simNow, ctx.uid, v.pending);
  if (v.slow > 0) v.slow = Math.max(0, v.slow - dt);
  let edt = v.slow > 0 ? dt * .3 : dt;
  hud(v, s, now);
  if (!v.ready) return;
  let T = v.T, alpha = s.end ? 1 : clamp((simNow - m.startsAt) / DT - s.tick, 0, 1), wt = performance.now() / 1000;
  if (v.tver !== s.tver || (v.tilesKey !== s.tiles && !sameTiles(v.tilesCopy, s.tiles))) rebuildTiles(v, s); else v.tilesKey = s.tiles;
  let me = s.players.find(p => p.id === ctx.uid), focus = focusOf(v, s), viewer = me && !me.done ? me : focus;
  // Eventi della simulazione: suoni, particelle, numeri
  if (s.evn < v.evSeen) v.evSeen = s.evn;
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue; v.evSeen = e.n;
    if (s.tick - e.t > 20) continue;
    let near = focus ? Math.hypot(e.x - focus.x, e.z - focus.z) < 16 : true, vol = focus ? clamp(1.2 - Math.hypot(e.x - focus.x, e.z - focus.z) / 16, .15, 1) : 1, P = s.players;
    let mineEv = e.b === me?.i;
    switch (e.k) {
      case 'atk': { let p = P[e.b], c = v.chars.get(p.id); if (c) c.shot = 1; if (near) { flash(v, p.x + p.fx * .75, 1, p.z + p.fz * .75, H[e.a].accent, e.a === 8 ? .7 : .45); burst(v, p.x + p.fx * .8, 1, p.z + p.fz * .8, 4, H[e.a].accent, 2, 1, .2, .8, 0) } if (near) sfx(HERO_SFX[e.a], vol * (mineEv ? 1 : .6)); if (e.a === 0) swoosh(v, p.x, p.z, p.fx, p.fz, 2.8, .6, '#ffcf8a'); if (e.a === 8) { swoosh(v, p.x, p.z, p.fx, p.fz, 4.3, .45, '#ff7a2a'); for (let k = 0; k < 26; k++) { let d = .4 + Math.random() * 3.8, sp = (Math.random() - .5) * .8 * d / 4; let x = p.x + p.fx * d - p.fz * sp, z = p.z + p.fz * d + p.fx * sp; burst(v, x, .7 + Math.random() * .4, z, 1, ['#ff4a1a', '#ffb02e', '#ffe36a'][k % 3], 1.2, 1.5, .35 + Math.random() * .2, 1.6, -2) } } break }
      case 'super': { let p = P[e.b]; if (near) sfx(e.a === 3 ? 'beam' : 'super', vol); pillar(v, p.x, p.z, H[e.a].accent); ring(v, p.x, p.z, 2.6, H[e.a].accent, .65); flash(v, p.x, 1, p.z, '#fff6c0', 1.2, .25); ring(v, p.x, p.z, 1.8, '#ffd23a', .5); burst(v, p.x, 1, p.z, 18, '#ffe36a', 3, 3, .6); if (mineEv) showBanner(v, '⭐ ' + H[e.a].supName + '!', 900, 'gold'); break }
      case 'hit': { let q = P[e.b], c = q && v.chars.get(q.id); if (c) c.flash = 1; if (near || e.b === me?.i) { star(v, e.x, 1.1, e.z, e.b === me?.i ? '#ff7a7a' : '#fff3a0', e.a > 999 ? .95 : .6); flash(v, e.x, 1, e.z, '#ffffff', .35, .1) } let mineHit = e.b === me?.i, byMe = false; if (near || mineHit) num(v, e.x, e.z, String(e.a), mineHit ? 'me' + (e.a > 999 ? ' big' : '') : e.a > 999 ? 'big' : ''); burst(v, e.x, 1, e.z, 6, ['#ffffff', '#ffe36a', '#ff7a7a'][e.n % 3], 2.5, 2, .3); if (mineHit) { sfx('hurt'); v.shake = Math.min(.5, v.shake + e.a / 4000); let f = v.world.querySelector('#bw-flash'); f.style.transition = 'none'; f.style.opacity = '1'; void f.offsetWidth; f.style.transition = 'opacity .35s'; f.style.opacity = '0' } else if (near) sfx('hit', vol * .7); break }
      case 'heal': if (near && e.b === me?.i || near) { num(v, e.x, e.z, '+' + e.a, 'heal'); if (e.b === me?.i) sfx('heal', .6) } break;
      case 'block': { let q = P[e.b], c = q && v.chars.get(q.id); if (near) { sfx('block', vol); num(v, e.x, e.z, 'PARATO!', 'heal'); ring(v, e.x, e.z, 1.1, '#ffd54a', .3, 1) } break }
      case 'boom': { if (near) sfx(e.c === 2 ? 'mega' : 'boom', vol); star(v, e.x, .8, e.z, '#ffd27a', e.a * .9, .3); flash(v, e.x, .6, e.z, '#ffb02e', e.a * .7, .22); ring(v, e.x, e.z, e.a, e.c === 3 ? '#bdf4ff' : '#ffb02e', .5); ring(v, e.x, e.z, e.a * .6, '#ffffff', .3); burst(v, e.x, .6, e.z, e.c === 2 ? 70 : 34, e.c === 3 ? '#cdf6ff' : ['#ff5a1a', '#ffb02e', '#3a3a3a'][e.n % 3], e.a * 3, 5, .7, 1.6); burst(v, e.x, .6, e.z, 16, '#ffe36a', e.a * 2, 4, .5, 1.2); if (focus) v.shake = Math.max(v.shake, clamp((e.c === 2 ? 1 : .5) - Math.hypot(e.x - focus.x, e.z - focus.z) / 20, 0, 1)); break }
      case 'slam': { if (near) sfx('slam', vol); ring(v, e.x, e.z, e.a, e.c ? '#ff5a1a' : '#d8c3a5', .55); burst(v, e.x, .3, e.z, 40, e.c ? '#ff7a2a' : '#b9a58a', 6, 5, .7, 1.5); if (focus) v.shake = Math.max(v.shake, clamp(.8 - Math.hypot(e.x - focus.x, e.z - focus.z) / 18, 0, 1)); break }
      case 'splash': { if (near) sfx('splash', vol); flash(v, e.x, .4, e.z, '#7dff6a', e.a * .6, .25); ring(v, e.x, e.z, e.a, '#7dff6a', .5); burst(v, e.x, .4, e.z, 30, ['#6dff4a', '#b6ff9a', '#3aa82a'][e.n % 3], e.a * 2.5, 4, .6, 1.3); break }
      case 'beam': { let p = P[e.b], o = v.beamPool.find(q => q.life <= 0) || v.beamPool[0]; o.t = 0; o.life = .45; o.m.scale.set(1, e.a, 1); o.m.position.set(p.x + p.fx * e.a / 2, 1, p.z + p.fz * e.a / 2); o.m.rotation.set(HPI, 0, -Math.atan2(p.fx, p.fz) + PI); o.m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(p.fx, 0, p.fz)); o.m.visible = true; for (let k = 0; k < 20; k++) { let d = Math.random() * e.a; burst(v, p.x + p.fx * d, 1, p.z + p.fz * d, 1, '#b6fff4', 1, 1, .4, 1.2, 0) } break }
      case 'spark': burst(v, e.x, .8, e.z, 5, e.c ? '#e9f6ff' : '#ffe9b0', 2, 1.5, .25); break;
      case 'bounce': burst(v, e.x, .8, e.z, 6, '#f6e27a', 2.5, 1.5, .3); break;
      case 'crate': if (near) sfx('crate', vol); burst(v, e.x, .5, e.z, 22, ['#c98b4a', '#8a5528', '#e0b07a'][e.n % 3], 4, 4, .7, 1.6); break;
      case 'wall': burst(v, e.x, .6, e.z, 16, ['#c7a37a', '#f0d6a8', '#8a7058'][e.n % 3], 4, 5, .8, 1.8); break;
      case 'die': { let q = P[e.b], killer = e.c >= 0 ? P[e.c] : null; if (near) sfx('die', vol); burst(v, e.x, .8, e.z, 30, '#ffffff', 4, 4, .6, 1.6); if (e.a) { num(v, e.x, e.z, '-' + e.a + ' 💎', 'gem big'); sfx('drop', vol) } if (killer && killer.i === me?.i) { sfx('kill'); showBanner(v, '💥 Hai eliminato ' + (r.players[q.id]?.name || 'un avversario') + '!', 1200, 'good') } if (e.b === me?.i) { v.killedBy = killer ? r.players[killer.id]?.name || 'un avversario' : null; showBanner(v, '💀 Eliminato!' + (e.a ? ' Hai perso ' + e.a + ' gemme' : ''), 1500, 'bad') } break }
      case 'gem': { if (e.b === me?.i) { sfx('gem'); num(v, e.x, e.z, '+1 💎', 'gem', 1.6); if (e.a === GOAL - 2) showBanner(v, '💎 Ancora 2 gemme!', 1000, 'good') } else if (near) sfx('gemOther', vol * .5); burst(v, e.x, .5, e.z, 10, '#e59bff', 2, 3, .4); break }
      case 'mine': { let mn = v.mines[e.a]; if (mn) mn.pulse = 1; if (near) sfx('mine', vol * .6); break }
      case 'spawn': burst(v, e.x, .6, e.z, 16, '#9ff0ff', 2.5, 3, .5); { let c = v.chars.get(P[e.b].id); if (c) c.pop = 0 } break;
      case 'finish': { let q = P[e.b], who = r.players[q.id]?.name || 'Qualcuno'; burst(v, e.x, 1, e.z, 90, '#ffd23a', 6, 8, 1.4, 1.4); burst(v, e.x, 1, e.z, 50, '#e59bff', 5, 7, 1.4, 1.2); ring(v, e.x, e.z, 3, '#ffd23a', .8); sfx('finish'); if (e.b === me?.i) { showBanner(v, '🏆 10 GEMME! Hai conquistato il ' + e.a + '° posto!', 3200, 'gold'); sfx('victory') } else showBanner(v, '🏆 ' + who + ' conquista il ' + e.a + '° posto!', 2200, 'gold'); if (s.end && s.end === e.t) { v.slow = 1.6; v.slowAt = { x: e.x, z: e.z } } break }
    }
  }
  // Personaggi
  let W = v.world.clientWidth, Hh = v.world.clientHeight, cam = v.camera, vec = v.tmp;
  let top = null; for (let p of s.players) if (p.alive && !p.done && p.gems > 0 && (!top || p.gems > top.gems)) top = p;
  if (top && s.players.some(p => p !== top && p.alive && !p.done && p.gems === top.gems)) top = null;
  let meInBush = viewer && viewer.alive && inBush(s, viewer);
  for (let p of s.players) {
    let c = v.chars.get(p.id); if (!c) { c = makeChar(v, p); v.chars.set(p.id, c) }
    let tx = lerp(p.px, p.x, alpha), tz = lerp(p.pz, p.z, alpha), mineP = p.id === ctx.uid;
    if (!c.init || Math.abs(tx - c.x) + Math.abs(tz - c.z) > 3) { c.x = tx; c.z = tz; c.init = true }
    else { let q = 1 - Math.exp(-dt * (mineP ? 40 : 18)); c.x += (tx - c.x) * q; c.z += (tz - c.z) * q }
    let dying = !p.alive && !p.done && s.tick - p.dieT < 14, gone = p.done || (!p.alive && !dying);
    let seen = viewer ? brawlVisible(s, viewer, p) : true;
    let show = !gone && (seen || dying);
    c.g.visible = show; c.shadow.visible = show;
    // Trasparente quando è nascosto in un cespuglio (visto da sé stesso o da chi lo può vedere).
    let tr = show && p.alive && inBush(s, p);
    if (tr !== c.transp) { c.transp = tr; for (let ol of c.outlines) ol.visible = !tr; for (let mt of c.mats) { mt.transparent = tr || mt.userData.wasT; mt.opacity = tr ? .5 : (mt.userData.op ?? 1); mt.needsUpdate = true } }
    let yy = 0;
    if (p.leap) { let k = clamp((s.tick + alpha - p.leap.t0) / p.leap.dur, 0, 1); yy = Math.sin(k * PI) * 3.2 }
    if (p.fly) yy = 1.7 + Math.sin(wt * 4) * .15;
    c.y += (yy - c.y) * (1 - Math.exp(-dt * 14));
    c.g.position.set(c.x, c.y, c.z); c.shadow.position.set(c.x, .03, c.z); c.shadow.scale.setScalar(1 - Math.min(.6, c.y / 5));
    let want = Math.atan2(p.fx, p.fz); c.yaw += angDiff(want, c.yaw) * (1 - Math.exp(-dt * 16)); c.g.rotation.y = c.yaw;
    let sp = Math.hypot(p.x - p.px, p.z - p.pz) / (DT / 1000), moving = sp > .5 && p.alive;
    c.phase += edt * (moving ? 11 : 2.5);
    let sw = moving ? Math.sin(c.phase) : 0, bob = moving ? Math.abs(Math.sin(c.phase)) * .1 : Math.sin(c.phase) * .025;
    c.rig.position.y = bob; c.rig.rotation.set(0, 0, moving ? Math.sin(c.phase) * .07 : 0);
    c.legL.rotation.x = sw * .7; c.legR.rotation.x = -sw * .7; c.armL.rotation.x = -sw * .5; c.armR.rotation.x = sw * .5;
    c.shot = Math.max(0, c.shot - edt * 4); if (c.shot > 0) { c.armR.rotation.x = -HPI * (.6 + .4 * c.shot); c.rig.rotation.x = -c.shot * .18; if (p.h === 0 || p.h === 1) c.armL.rotation.x = -HPI * c.shot * .8 }
    if (p.fly) { c.legL.rotation.x = c.legR.rotation.x = .6; let wg = c.rig.userData.wings; if (wg) { wg[0].rotation.z = Math.sin(wt * 16) * .6; wg[1].rotation.z = -Math.sin(wt * 16) * .6 } }
    if (p.leap) { c.armL.rotation.x = c.armR.rotation.x = -2.6; c.legL.rotation.x = -.6; c.legR.rotation.x = .4 }
    if (p.dash && moving) { c.rig.rotation.x = .35; if (Math.random() < .8) burst(v, c.x, .6, c.z, 1, H[p.h].accent, .5, .5, .3, 1.3, 0) }
    if (p.stun > 0) { c.rig.rotation.z = Math.sin(wt * 10) * .2 }
    if (dying) { let k = (s.tick - p.dieT + alpha) / 14; c.rig.rotation.x = -k * 1.4; c.g.scale.setScalar(1.15 * (1 - k * .8)) }
    else { c.pop = Math.min(1, c.pop + dt * 3); let scl = c.pop < 1 ? .4 + .6 * (1 - Math.pow(1 - c.pop, 3)) + Math.sin(c.pop * 9) * .08 * (1 - c.pop) : 1; c.g.scale.setScalar(1.15 * scl) }
    animAccessories({ g: { traverse: f => c.anim.forEach(f) }, rig: c.rig }, wt);
    // Lampo bianco quando viene colpito
    c.flash = Math.max(0, c.flash - dt * 7); let fl = c.flash > 0 ? c.flash : 0, burnG = p.burnT > 0 ? .25 + Math.sin(wt * 20) * .1 : 0, slowB = p.slowT > 0 ? .25 : 0;
    if (c.flashWas !== fl + burnG + slowB) { c.flashWas = fl + burnG + slowB; for (let mt of c.mats) mt.emissive?.setRGB(fl + burnG, fl + burnG * .3, fl + slowB) }
    c.bubble.visible = p.imm > 0 && p.alive; if (c.bubble.visible) c.bubble.scale.setScalar(1 + Math.sin(wt * 8) * .05);
    c.stars.visible = p.stun > 0; c.stars.rotation.y = wt * 6;
    let ready = p.sup >= 1 && p.alive; c.glow.material.opacity = ready ? .45 + Math.sin(wt * 6) * .3 : 0;
    c.ring.visible = p.alive;
    if (p.burnT > 0 && show && Math.random() < .5) burst(v, c.x + (Math.random() - .5) * .5, .8 + Math.random() * .8, c.z + (Math.random() - .5) * .5, 1, Math.random() < .5 ? '#ff6a1a' : '#ffd23a', .3, 1.5, .4, 1.2, -1);
    if (p.slowT > 0 && show && Math.random() < .25) burst(v, c.x + (Math.random() - .5) * .7, .3 + Math.random() * 1.2, c.z + (Math.random() - .5) * .7, 1, '#cdf6ff', .2, .5, .5, .9, 1);
    if (p.fly && show && Math.random() < .6) burst(v, c.x, c.y + .6, c.z, 1, Math.random() < .5 ? '#ff6a1a' : '#ffd23a', .6, -1, .4, 1.1, 0);
    // Etichetta
    let tagShow = show && !dying;
    if (tagShow) { vec.set(c.x, c.y + 2.35, c.z).project(cam); tagShow = vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15 }
    c.tag.style.display = tagShow ? 'flex' : 'none';
    if (tagShow) {
      c.tag.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`;
      let hpf = clamp(p.hp / p.max, 0, 1); if (c.hpf !== hpf) { c.hpf = hpf; c.hpBar.style.transform = `scaleX(${hpf})`; c.hpTxt.textContent = Math.ceil(p.hp) }
      let gt = p.gems ? '💎' + p.gems : ''; if (c.gemc.textContent !== gt) c.gemc.textContent = gt;
      let isTop = top === p; c.tag.classList.toggle('top', isTop); if (isTop) { let t = '👑 💎 ' + p.gems; if (c.carry.textContent !== t) c.carry.textContent = t }
      if (mineP) for (let i = 0; i < 3; i++) { let f = clamp(p.ammo - i + (i === p.ammo ? p.rel / H[p.h].reload : 0), 0, 1); c.ammoEls[i].style.setProperty('--f', i < p.ammo ? 1 : f) }
    }
  }
  // Cespugli trasparenti quando ci sei dentro
  let bo = meInBush ? .55 : 1; if (v.bushMat.opacity !== bo) { v.bushMat.opacity = bo; v.bushMat.depthWrite = bo === 1 }
  // Gemme
  for (let i = 0; i < v.gemPool.length; i++) {
    let o = v.gemPool[i], g = s.gems[i]; o.g.visible = !!g; if (!g) continue;
    let k = clamp((s.tick + alpha - (g.t - 8)) / 8, 0, 1), ready = s.tick >= g.t;
    let x = lerp(g.ox, g.x, k), z = lerp(g.oz, g.z, k), y = ready ? .45 + Math.sin(wt * 3 + g.id) * .08 : .4 + Math.sin(k * PI) * 1.6;
    o.g.position.set(x, 0, z); o.m.position.y = y; o.m.rotation.y = wt * 2 + g.id; o.sh.scale.setScalar(ready ? 1 : .5 + k * .5);
  }
  // Proiettili
  let used = 0;
  for (let sh of s.shots) {
    if (sh.delay > 0 || used >= v.shotPool.length) continue;
    let o = v.shotPool[used++], look = SHOT_LOOK[sh.k] || ['#fff', .12, .6];
    if (o.k !== sh.k) { o.k = sh.k; o.core.material.color.set(look[0]); o.trail.material.color.set(look[0]); o.halo.material.color.set(look[0]); o.core.geometry = v.shotGeo[{ arrow: 'arrow', frost: 'ice', hail: 'shard', shield: 'disc', laser: 'bolt', snipe: 'bolt', bullet: 'bolt' }[sh.k] || 'sphere'] }
    let x = sh.x + sh.dx * sh.v * alpha, z = sh.z + sh.dz * sh.v * alpha;
    o.g.visible = true; o.g.position.set(x, sh.k === 'wave' ? .5 : .95, z); o.g.rotation.set(0, Math.atan2(sh.dx, sh.dz), 0);
    o.core.scale.setScalar(look[1]); o.core.rotation.set(0, 0, 0);
    if (sh.k === 'shield') { o.core.scale.set(.4, .4, .4); o.g.rotation.y = wt * 20 } else if (sh.k === 'arrow') o.core.scale.set(.09, .09, .2); else if (sh.k === 'wave') o.core.scale.set(1.3, .5, .35);
    else if (sh.k === 'laser' || sh.k === 'snipe' || sh.k === 'bullet') o.core.scale.set(look[1], look[1], look[1] * 1.2);
    else if (sh.k === 'frost' || sh.k === 'hail') o.core.rotation.set(wt * 9, wt * 7, 0);
    o.halo.scale.setScalar(look[1] * (sh.k === 'wave' ? 1.6 : sh.k === 'shield' ? 1.5 : 2.6) * (1 + Math.sin(wt * 30 + sh.id) * .12)); o.halo.material.opacity = sh.k === 'wave' ? .18 : .32;
    let tl = Math.min(look[2], sh.trav + .2); o.trail.scale.set(look[1] * .9, look[1] * .9, tl); o.trail.visible = sh.k !== 'shield';
    if (sh.k === 'frost' || sh.k === 'seed' || sh.k === 'wave' || sh.k === 'laser' || sh.k === 'snipe') { if (Math.random() < .6) burst(v, x, sh.k === 'wave' ? .5 : .95, z, 1, look[0], .35, .3, .3, .9, 0) }
  }
  for (let i = used; i < v.shotPool.length; i++) v.shotPool[i].g.visible = false;
  // Bombe e pozioni a parabola
  for (let i = 0; i < v.lobPool.length; i++) {
    let o = v.lobPool[i], l = s.lobs[i], on = !!l; o.b.visible = o.t.visible = o.f.visible = on; if (!on) continue;
    let k = clamp((s.tick + alpha - l.t0) / l.dur, 0, 1), x = lerp(l.x0, l.x1, k), z = lerp(l.z0, l.z1, k), hgt = (l.k === 'mega' ? 5 : 3.2) * 4 * k * (1 - k);
    o.b.position.set(x, .6 + hgt, z); o.b.scale.setScalar(l.k === 'mega' ? 2.2 : l.k === 'cauldron' ? 2 : 1); o.b.rotation.x += dt * 8;
    let col = l.k === 'potion' || l.k === 'cauldron' ? '#6dff4a' : '#2a2a34'; if (o.col !== col) { o.col = col; o.b.material.color.set(col) }
    o.t.position.set(l.x1, .05, l.z1); o.t.scale.setScalar(l.r * (1.1 - k * .1)); o.t.material.opacity = .35 + k * .5; o.t.material.color.set(l.k === 'potion' || l.k === 'cauldron' ? '#7dff6a' : '#ff5040');
    o.f.position.set(x, .04, z); o.f.scale.setScalar(.8 + hgt * .1);
    if (Math.random() < .5) burst(v, x, .8 + hgt, z, 1, l.k === 'potion' || l.k === 'cauldron' ? '#b6ff9a' : '#ffcf4a', .3, .2, .3, 1, 0);
  }
  // Zone a terra
  for (let i = 0; i < v.zonePool.length; i++) {
    let o = v.zonePool[i], z = s.zones[i], on = !!z; o.d.visible = o.e.visible = on; o.tree.visible = on && z.k === 'tree'; if (!on) continue;
    let col = { fire: '#ff6a1a', poison: '#6dff4a', acid: '#9dff3a', blizzard: '#bdf4ff', tree: '#fff0a0' }[z.k] || '#fff', left = (z.end - s.tick) / (z.end - z.t0);
    o.d.material.color.set(col); o.e.material.color.set(col); o.d.position.set(z.x, .035, z.z); o.e.position.set(z.x, .04, z.z);
    o.d.scale.setScalar(z.r); o.e.scale.setScalar(z.r * (1 + Math.sin(wt * 6) * .03)); o.d.material.opacity = (.25 + Math.sin(wt * 5) * .08) * Math.min(1, left * 4);
    if (z.k === 'tree') { o.tree.position.set(z.x, 0, z.z); let gr = Math.min(1, (s.tick - z.t0) / 8); o.tree.scale.setScalar(gr); if (Math.random() < .4) burst(v, z.x + (Math.random() - .5) * z.r * 1.6, .2, z.z + (Math.random() - .5) * z.r * 1.6, 1, '#b8ffb0', .2, 2, .7, 1, -1) }
    if (z.k === 'blizzard' && Math.random() < .9) burst(v, z.x + (Math.random() - .5) * z.r * 2, 3, z.z + (Math.random() - .5) * z.r * 2, 2, '#ffffff', .8, -1, .8, 1, 3);
    if (z.k === 'fire' && Math.random() < .6) burst(v, z.x + (Math.random() - .5) * z.r * 1.4, .2, z.z + (Math.random() - .5) * z.r * 1.4, 1, Math.random() < .5 ? '#ff6a1a' : '#ffd23a', .2, 2, .4, 1.2, -1);
    if ((z.k === 'poison' || z.k === 'acid') && Math.random() < .4) burst(v, z.x + (Math.random() - .5) * z.r * 1.4, .1, z.z + (Math.random() - .5) * z.r * 1.4, 1, '#b6ff9a', .1, 1.4, .6, 1, -.5);
  }
  // Miniere
  for (let mn of v.mines) { mn.pulse = Math.max(0, (mn.pulse || 0) - dt * 2); mn.cm.emissiveIntensity = .7 + Math.sin(wt * 3) * .25 + mn.pulse; mn.list.forEach((c, k) => { c.rotation.y += dt * (k ? .6 : -.4) }); mn.ring.material.opacity = .4 + Math.sin(wt * 3) * .2; mn.ring.scale.setScalar(1 + mn.pulse * .3) }
  v.waterMat.uniforms.time.value = wt;
  // Effetti a tempo
  for (let o of v.ringPool) if (o.life > 0) { o.t += edt; let k = o.t / o.life; if (k >= 1) { o.life = 0; o.m.visible = false; continue } o.m.scale.setScalar(o.r * (.3 + k * .9)); o.m.material.opacity = (1 - k) * .85 }
  for (let o of v.conePool) if (o.life > 0) { o.t += edt; let k = o.t / o.life; if (k >= 1) { o.life = 0; o.m.visible = false; continue } o.m.material.opacity = (1 - k) * .6 }
  for (let o of v.beamPool) if (o.life > 0) { o.t += edt; let k = o.t / o.life; if (k >= 1) { o.life = 0; o.m.visible = false; continue } o.m.material.opacity = (1 - k) * .9; let w = 1 + k * 1.5; o.m.scale.x = o.m.scale.z = w }
  updateParticles(v, edt);
  updateNums(v, dt, W, Hh);
  // Indicatore di mira
  aimIndicator(v, s, me);
  // Telecamera a 3/4 (55°) che segue con un leggero anticipo verso la mira
  let portrait = Hh > W * 1.1, aspect = W / Math.max(1, Hh);
  let dist = portrait ? 25 : aspect > 1.9 ? 18.5 : 20, f = focus ? v.chars.get(focus.id) : null;
  if (v.aim?.sup) dist *= 1.12;
  let fx = f ? f.x : MAP_W / 2, fz = f ? f.z : MAP_H / 2;
  if (v.slow > 0 && v.slowAt) { fx = v.slowAt.x; fz = v.slowAt.z; dist *= .7 }
  let lead = 0, ldx = 0, ldz = 0;
  if (focus && focus === me && v.aim) { let a = currentAimDir(v, me); if (a) { ldx = a[0]; ldz = a[1]; lead = 1.6 } } else if (focus) { ldx = focus.fx; ldz = focus.fz; lead = .8 }
  let pre = now < m.startsAt;
  if (pre) { let k = clamp((m.startsAt - now - 1500) / 2500, 0, 1); dist *= 1 + k * .9; fx = lerp(fx, MAP_W / 2, k); fz = lerp(fz, MAP_H / 2, k) }
  // Anticipo ammorbidito: girarsi di colpo non fa più scattare la telecamera.
  let kl = 1 - Math.exp(-dt * 3); v.leadX = (v.leadX || 0) + (ldx * lead - (v.leadX || 0)) * kl; v.leadZ = (v.leadZ || 0) + (ldz * lead - (v.leadZ || 0)) * kl;
  let lx = fx + v.leadX, lz = fz + v.leadZ, want = v.camWant || (v.camWant = new T.Vector3()), look = v.camLook || (v.camLook = new T.Vector3());
  want.set(lx, dist * .819, lz + dist * .574);
  if (!v.camInit) { cam.position.copy(want); look.set(lx, 0, lz); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * 7); cam.position.lerp(want, q); look.x += (lx - look.x) * q; look.z += (lz - look.z) * q }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt * 1.6); cam.position.x += (Math.random() - .5) * v.shake * .6; cam.position.y += (Math.random() - .5) * v.shake * .4 }
  cam.lookAt(look.x, 0, look.z);
  v.sun.position.set(look.x - 14, 30, look.z + 10); v.sun.target.position.set(look.x, 0, look.z);
  if (W && Hh) { let pr = v.renderer.getPixelRatio(), cv = v.renderer.domElement; if (cv.width !== Math.round(W * pr) || cv.height !== Math.round(Hh * pr)) { v.renderer.setSize(W, Hh, false); cam.aspect = W / Hh; cam.fov = portrait ? 50 : 40; cam.updateProjectionMatrix() } }
  // Punto del mouse sul terreno
  if (v.mouse.inside && W) { v.v2.set(v.mouse.x / W * 2 - 1, -(v.mouse.y / Hh) * 2 + 1); v.ray.setFromCamera(v.v2, cam); let hit = v.ray.ray.intersectPlane(v.plane, v.v3); v.mouseW = hit ? { x: hit.x, z: hit.z } : null } else v.mouseW = null;
  adaptQuality(v, dt);
  v.renderer.render(v.scene, cam);
}
// Qualità adattiva: se i fotogrammi sono lenti abbassa la risoluzione, poi toglie bloom/contorni e ombre;
// se il dispositivo torna veloce risale di un gradino. Così il movimento resta fluido anche sui telefoni.
const QUALITY = [{ pr: 1.6, fx: true, sh: true }, { pr: 1.3, fx: true, sh: true }, { pr: 1.1, fx: true, sh: true }, { pr: 1, fx: false, sh: true }, { pr: .85, fx: false, sh: false }, { pr: .7, fx: false, sh: false }];
function adaptQuality(v, dt) {
  if (!(dt > 0) || dt > .25) return;
  let q = v.quality ?? (v.quality = MOBILE ? 1 : 0), ms = dt * 1000;
  v.ftAvg = v.ftAvg ? v.ftAvg * .93 + ms * .07 : ms; v.qT = (v.qT || 0) + dt;
  if (v.qT < 1.2) return;
  if (v.ftAvg > 24 && q < QUALITY.length - 1) setQuality(v, q + 1);
  else if (v.ftAvg < 13 && q > (MOBILE ? 1 : 0) && v.qT > 6) setQuality(v, q - 1);
}
function setQuality(v, q) {
  let Q = QUALITY[q]; v.quality = q; v.qT = 0; v.ftAvg = 0;
  v.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pr)); v.scene.userData.spFxOff = !Q.fx;
  if (v.renderer.shadowMap.enabled !== Q.sh) { v.renderer.shadowMap.enabled = Q.sh; v.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true) }) }
  if (!Q.fx) v.renderer.toneMapping = v.T.NeutralToneMapping;
}
function updateParticles(v, dt) {
  updateParticlePool(v, v.pfx, dt); if (v.gfx) updateParticlePool(v, v.gfx, dt, 1.25);
  let cam = v.camera;
  for (let o of v.flashPool) if (o.life > 0) { o.t += dt; let k = o.t / o.life; if (k >= 1) { o.life = 0; o.m.visible = false; continue } o.m.scale.setScalar(o.s * (.6 + k * .9)); o.m.material.opacity = (1 - k) * .95 }
  for (let o of v.starPool) if (o.life > 0) { o.t += dt; let k = o.t / o.life; if (k >= 1) { o.life = 0; o.m.visible = false; continue } o.m.quaternion.copy(cam.quaternion); o.m.rotateZ(o.t * 4); o.m.scale.setScalar(o.s * (.5 + k * 1.1)); o.m.material.opacity = 1 - k * k }
  for (let o of v.pillarPool) if (o.life > 0) { o.t += dt; let k = o.t / o.life; if (k >= 1) { o.life = 0; o.m.visible = false; continue } o.m.scale.set(1 - k * .6, .4 + k * 1.2, 1 - k * .6); o.m.material.opacity = (1 - k) * .55 }
}
function updateParticlePool(v, pool, dt, grow = 1) {
  let { mesh, list } = pool, dm = v.dm, col = v.col, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list[i] = list[list.length - 1]; list.pop(); continue } p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05) { p.y = .05; p.vy *= -.3; p.vx *= .7; p.vz *= .7 } p.vx *= .96; p.vz *= .96 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * grow * (.25 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
function updateNums(v, dt, W, Hh) {
  let vec = v.tmp;
  for (let n of v.nums) {
    if (n.life <= 0) continue; n.life -= dt * .9; n.y += dt * 1.4;
    if (n.life <= 0) { n.el.style.display = 'none'; continue }
    vec.set(n.x, n.y, n.z).project(v.camera);
    n.el.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-50%) scale(${.8 + Math.min(.4, (1 - n.life) * 3)})`; n.el.style.opacity = String(Math.min(1, n.life * 2.5));
  }
}
function currentAimDir(v, me) {
  let a = v.aim; if (!a) return null; let hero = H[me.h], range = a.sup ? hero.supRange : hero.range;
  if (a.src === 'touch') return a.moved ? [a.dx, a.dz, a.frac] : autoAim(v, me, range);
  return mouseAim(v, me, range) || autoAim(v, me, range);
}
// Forma esatta dell'attacco sul terreno: linea, cono o area d'impatto.
function aimIndicator(v, s, me) {
  let a = v.aim, g = v.aimG;
  if (!a || !me || !me.alive || !playing(v)) { g.visible = false; return }
  let dir = currentAimDir(v, me); if (!dir) { g.visible = false; return }
  let hero = H[me.h], sup = a.sup, range = sup ? hero.supRange : hero.range, c = v.chars.get(me.id), x = c ? c.x : me.x, z = c ? c.z : me.z;
  g.visible = true; g.position.set(x, .06, z);
  let color = sup ? '#ffd23a' : '#ffffff'; v.aimMat.color.set(color); v.aimSpot.material.color.set(color); v.aimRange.material.color.set(color);
  let ang = Math.atan2(dir[0], dir[1]);
  v.aimLine.visible = v.aimCone.visible = v.aimSpot.visible = v.aimFill.visible = false;
  v.aimRange.visible = true; v.aimRange.scale.setScalar(range);
  let sh = shapeOf(me.h, sup);
  if (sh.k === 'spot') {
    let d = clamp(dir[2] * range, sup && me.h === 0 ? 1.5 : 1.2, range), rad = sh.rad;
    v.aimSpot.visible = v.aimFill.visible = true; v.aimSpot.position.set(dir[0] * d, 0, dir[1] * d); v.aimFill.position.copy(v.aimSpot.position); v.aimSpot.scale.setScalar(rad); v.aimFill.scale.setScalar(rad);
    v.aimLine.visible = true; v.aimLine.scale.set(.08, d, 1); v.aimLine.rotation.set(-HPI, 0, PI + ang); v.aimLine.position.set(0, 0, 0);
  } else if (sh.k === 'cone') {
    let half = sh.half; v.aimCone.visible = true; if (v.aimConeHalf !== half) { v.aimConeHalf = half; v.aimCone.geometry.dispose(); v.aimCone.geometry = new v.T.CircleGeometry(1, 30, HPI - half, half * 2) } v.aimCone.scale.setScalar(range); v.aimCone.rotation.set(-HPI, 0, ang + PI);
  } else {
    let w = sh.w;
    if (sh.k === 'ring') { v.aimSpot.visible = true; v.aimSpot.position.set(0, 0, 0); v.aimSpot.scale.setScalar(range) }
    else { v.aimLine.visible = true; v.aimLine.scale.set(w, range, 1); v.aimLine.rotation.set(-HPI, 0, PI + ang); v.aimLine.position.set(0, 0, 0) }
  }
}

// ---------------------------------------------------------------------------------------------
// Interfaccia: tempo, gemme, classifica, uccisioni, minimappa, super, intro e conclusione
// ---------------------------------------------------------------------------------------------
function showBanner(v, text, ms, kind) {
  let b = v.world.querySelector('#bw-banner'); if (!b) return;
  b.textContent = text; b.className = 'bw-banner' + (kind ? ' ' + kind : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function hud(v, s, now) {
  let r = v.r, ctx = v.ctx, m = r.mini, w = v.world, q = sel => w.querySelector(sel) || w.closest('.bw-wrap')?.querySelector(sel);
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let me = s.players.find(p => p.id === ctx.uid), started = now >= m.startsAt, left = m.deadline - Math.max(now, m.startsAt);
  let spect = started && (!me || me.done || !!r.players[ctx.uid]?.cpu) && m.stage === 'brawlPlay' && !s.end;
  // Intro e conto alla rovescia
  let pre = (m.startsAt - now) / 1000, intro = q('#bw-intro'), cnt = q('#bw-count');
  if (intro) { let showI = pre > 3.2; if (showI && !v.vsBuilt) { v.vsBuilt = true; q('#bw-vs').innerHTML = s.players.map((p, i) => `<div style="--ink:${ctx.color(p.id)};--d:${i * .12}s"><b>${H[p.h].icon}</b><span>${esc(r.players[p.id]?.name || 'Giocatore')}</span><small>${esc(H[p.h].name)} · ${esc(H[p.h].roleName)}</small></div>`).join('') } intro.style.display = showI ? 'grid' : 'none' }
  if (cnt) { let show = pre > -.8 && pre <= 3.2; cnt.style.display = show ? 'grid' : 'none'; let txt = pre > 0 ? String(Math.ceil(pre)) : 'VIA!'; let sp = cnt.querySelector('span'); if (sp.textContent !== txt) { sp.textContent = txt; if (show) sfx(pre > 0 ? 'count' : 'go') } }
  if (now - v.hudAt < 90) return; v.hudAt = now;
  let tl = s.end ? 0 : started ? left : BRAWL_MS;
  set('#bw-time', fmtClock(tl)); set('#bw-clock', fmtClock(tl)); q('#bw-timer')?.classList.toggle('hurry', started && tl < 20000 && !s.end);
  set('#bw-note', m.stage === 'brawlRecap' || s.end ? 'PARTITA FINITA' : me?.done ? 'PODIO CONQUISTATO' : started ? 'IN GIOCO' : 'INIZIO TRA ' + Math.max(0, Math.ceil(pre)) + ' s');
  let who = spect ? focusOf(v, s) : me;
  let mg = q('#bw-mygems'); if (mg) { let g = who ? (who.done ? GOAL : who.gems) : 0, t = `<b>💎 ${g}</b><small>${spect ? esc((r.players[who?.id]?.name || '').toUpperCase().slice(0, 14)) : 'LE TUE GEMME'} / ${GOAL}</small>`; if (mg.dataset.h !== t) { mg.dataset.h = t; mg.innerHTML = t } }
  // Classifica in alto: chi è già sul podio prima, poi per gemme.
  let rows = s.players.slice().sort((a, b) => (b.done ? 1000 - b.place : b.gems) - (a.done ? 1000 - a.place : a.gems) || a.i - b.i), lead = rows.find(p => !p.done);
  let html = rows.map(p => `<div class="bw-chip ${p.id === ctx.uid ? 'me' : ''} ${p.done ? 'done' : ''} ${p === lead && p.gems > 0 ? 'lead' : ''}" style="--ink:${ctx.color(p.id)}"><span>${H[p.h].icon}</span>${p.done ? ['🥇', '🥈', '🥉'][p.place - 1] || p.place + '°' : '💎' + p.gems}</div>`).join('');
  let bd = q('#bw-board'); if (bd && bd.dataset.h !== html) { bd.dataset.h = html; bd.innerHTML = html }
  // Eliminazioni recenti
  let feed = s.feed.filter(f => s.tick - f.t < 110).slice(-4), fk = feed.map(f => f.t + ':' + f.v).join('|'), fe = q('#bw-feed');
  if (fe && fe.dataset.k !== fk) { fe.dataset.k = fk; fe.innerHTML = feed.map(f => { let k = f.k >= 0 ? s.players[f.k] : null, vv = s.players[f.v]; return `<div style="--ink:${ctx.color(k ? k.id : vv.id)}">${k ? H[k.h].icon + ' ' + esc(r.players[k.id]?.name || '') + ' 💥 ' : '💀 '}${H[vv.h].icon} ${esc(r.players[vv.id]?.name || '')}${f.g ? ' · −' + f.g + '💎' : ''}</div>` }).join('') }
  // Super e munizioni
  let supPad = q('#bw-psup'), ring = q('#bw-supring');
  if (me && supPad) { let ready = me.sup >= 1 && me.alive; supPad.classList.toggle('ready', ready); ring?.style.setProperty('--p', Math.round(me.sup * 100) + '%'); if (ready && !v.supWas && playing(v)) { sfx('ready'); showBanner(v, '⭐ SUPER PRONTA! ' + (MOBILE ? 'Tocca ⭐' : 'Tasto destro o SPAZIO'), 1300, 'gold') } v.supWas = ready }
  // Morte e rinascita
  let dead = q('#bw-dead'); if (dead) { let on = me && !me.alive && !me.done && started && !s.end; dead.style.display = on ? 'grid' : 'none'; if (on) { set('#bw-dead-t', '💥 Eliminato' + (v.killedBy ? ' da ' + v.killedBy : '') + '!'); set('#bw-dead-s', 'Rinasci tra ' + Math.max(1, Math.ceil((me.respawnAt - s.tick) * DT / 1000)) + ' s') } }
  // Spettatore
  w.classList.toggle('spectating', spect);
  if (spect) specHud(v, s); else w.querySelector('#bw-spec')?.classList.remove('open');
  if (now - v.mapAt > 160) { v.mapAt = now; minimap(v, s, me) }
}
function specHud(v, s) {
  let r = v.r, w = focusOf(v, s), nm = v.world.querySelector('#bw-spec-name');
  if (w && nm) { let t = (r.players[w.id]?.name || 'Giocatore') + ' · ' + H[w.h].icon + ' 💎' + w.gems; if (nm.textContent !== t) nm.textContent = t; v.world.querySelector('#bw-spec-bar').style.setProperty('--ink', v.ctx.color(w.id)) }
  let spec = v.world.querySelector('#bw-spec'), list = v.world.querySelector('#bw-spec-list');
  if (!spec.classList.contains('open')) return;
  let rows = s.players.filter(p => p.id !== v.ctx.uid && !p.done).sort((a, b) => b.gems - a.gems), key = rows.map(p => p.id + p.gems).join('|') + v.watch;
  if (v.specKey !== key) { v.specKey = key; list.innerHTML = rows.map(p => `<button data-id="${esc(p.id)}" class="${p.id === v.watch ? 'on' : ''}" style="--ink:${v.ctx.color(p.id)}"><b>${H[p.h].icon}</b><span>${esc(r.players[p.id]?.name || 'Giocatore')}</span><em>💎${p.gems}</em></button>`).join('') }
}
function minimap(v, s, me) {
  let c = v.world.querySelector('#bw-map'); if (!c) return; let g = c.getContext('2d'), k = c.width / MAP_W;
  g.clearRect(0, 0, c.width, c.height); g.fillStyle = 'rgba(70,140,70,.75)'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < s.tiles.length; i++) { let t = s.tiles[i]; if (!t) continue; g.fillStyle = t === 1 ? '#e7cfa2' : t === 2 ? '#b07a45' : t === 3 ? '#2b7a35' : t === 4 ? '#3a8ad0' : '#c87bff'; g.fillRect((i % MAP_W) * k, Math.floor(i / MAP_W) * k, k, k) }
  g.fillStyle = '#f3b6ff'; for (let gm of s.gems) { g.beginPath(); g.arc(gm.x * k, gm.z * k, 2.5, 0, TAU); g.fill() }
  let viewer = me && !me.done ? me : focusOf(v, s);
  for (let p of s.players) {
    if (!p.alive || p.done || !brawlVisible(s, viewer, p)) continue;
    g.fillStyle = v.ctx.color(p.id); g.strokeStyle = p.id === v.ctx.uid ? '#fff' : '#000'; g.lineWidth = p.id === v.ctx.uid ? 3 : 1.5;
    g.beginPath(); g.arc(p.x * k, p.z * k, p.id === v.ctx.uid ? 6 : 5, 0, TAU); g.fill(); g.stroke();
  }
  // Rettangolo visibile intorno alla telecamera
  if (v.camLook) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; g.strokeRect((v.camLook.x - 9) * k, (v.camLook.z - 7) * k, 18 * k, 13 * k) }
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + RECAP, medal = ['🥇', '🥈', '🥉'];
  v.world.querySelector('.sp-conclude')?.remove();
  // MVP: chi ha fatto più eliminazioni e danni (a parità, più gemme raccolte).
  let mvp = rows.slice().sort((a, b) => (b.kills * 1500 + b.damage + b.gemTotal * 300) - (a.kills * 1500 + a.damage + a.gemTotal * 300))[0];
  let el = document.createElement('div'); el.className = 'sp-conclude';
  let meRow = rows.findIndex(x => x.id === ctx.uid);
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">PARTITA TERMINATA</small><h2>CONCLUSIONE</h2>${mvp ? `<div class="bw-mvp">⭐ MVP · ${H[mvp.hero].icon} ${esc(r.players[mvp.id]?.name || '')} · ${mvp.kills} elim.</div>` : ''}
<ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${H[x.hero].icon} ${esc(r.players[x.id]?.name || 'Giocatore')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.finished ? '🏆 10 gemme' : '💎 ' + x.gems + ' gemme'}</em></li>`).join('')}</ol>
<table class="bw-stats"><tr><th>GIOCATORE</th><th>💥 ELIM.</th><th>💀</th><th>⚔️ DANNI</th><th>💎 RACCOLTE</th></tr>${rows.map(x => `<tr class="${x.id === ctx.uid ? 'me' : ''} ${x === mvp ? 'mvp' : ''}"><td>${H[x.hero].icon} ${esc(r.players[x.id]?.name || '')}</td><td>${x.kills}</td><td>${x.deaths}</td><td>${x.damage}</td><td>${x.gemTotal}</td></tr>`).join('')}</table>
<p class="sp-conclude-next">Classifica finale tra <b data-until>…</b>${rows.some((x, i) => i && !x.finished && rows.some((y, j) => j !== i && !y.finished && y.gems === x.gems)) ? ' · parità di gemme: spareggio con i dadi 🎲' : ''}</p></div>`;
  v.world.append(el); sfx(meRow === 0 ? 'victory' : meRow >= 0 && meRow < rows.length - 1 ? 'finish' : 'defeat');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
