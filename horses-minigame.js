// Star Party · Ippodromo delle Stelle
// Corsa di cavalli in 3D: ognuno guida il suo cavallo (ogni concorrente ha una razza diversa) per due giri di pista.
// SPRINT: tocca A RITMO (barra spaziatrice, clic o dito sullo schermo; non tenere premuto, lo spam non vale). La barra del fiato
// cala in fretta mentre sprinti e si ricarica piano: se la svuoti il cavallo è SFINITO e rallenta per qualche secondo.
// OSTACOLI: 6 salti annunciati prima (siepi, staccionate, fossi). Quando ci arrivi un grande cerchio si stringe sullo
// schermo: tocca quando combacia con quello fisso. PERFETTO = grande scatto, OTTIMO = scatto niente male,
// BENE = scatto leggero, IN RITARDO = quasi niente, SBAGLIATO (troppo presto o mai) = il cavallo urta e rallenta.
// PAGLIA: a metà del primo giro i cavalli si fermano a mangiare: tocca 50 volte per fargliela finire, poi ripartono
// piano piano. Classifica: ordine d'arrivo, poi chi ha fatto più strada.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (niente Math.random). I comandi
// viaggiano come in Equilibrio sul filo (crownKey / crownInputs, azione crownInput, stream Realtime 'crown'):
// regole Firebase invariate. Maschera = tenuto (bit 0) | contatore delle pressioni mod 8 (bit 1-3).
import { wearOutfit, outfitOf } from './outfit-3d.js?v=6';

export const HORSES_MS = 110000;
export const HORSES_DT = 50;
const DT = HORSES_DT, DTS = DT / 1000, TICKS = HORSES_MS / DT;
const TOUR = 9000, GRACE = 4000, END_SHOW = 3500;
const check = (x, m) => { if (!x) throw Error(m) };
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
export const horsesValidMask = m => Number.isInteger(m) && m >= 0 && m <= 15;

// La scuderia: ogni concorrente riceve un cavallo di razza diversa.
// Mantello (pat: 0 tinta unita, 1 pomellato, 2 pezzato, 3 appaloosa, 4 falbo con riga sul dorso, 5 roano),
// calzini bianchi (sock = altezza), lista bianca sul muso, proporzioni (lunghezza, altezza, larghezza) e, nello
// scheletro (pro), gambe (lunghezza, spessore), testa e collo: il purosangue è slanciato, il Clydesdale massiccio.
export const STABLE = [
  { n: 'Fulmine', breed: 'Purosangue inglese', coat: '#6a3a1c', dark: '#16100c', light: '#8a5430', mane: '#120c08', pat: 0, sock: 0, blaze: 0, sc: [1.04, 1.04, .94], silk: '#ffd23a', silk2: '#22223a', pro: [1.16, .82, .86, 1.12], trait: 'Scatta come un lampo' },
  { n: 'Cometa', breed: 'Andaluso grigio pomellato', coat: '#a4a29e', dark: '#4a4a4e', light: '#d8d6d2', mane: '#e8e6e0', c2: '#e6e4e0', pat: 1, sock: 0, blaze: 0, sc: [.98, 1, 1.04], silk: '#4fb8ff', silk2: '#ffffff', pro: [1.06, .9, .9, 1.08], trait: 'Elegante e costante' },
  { n: 'Biscotto', breed: 'Quarter Horse palomino', coat: '#c99a4a', dark: '#8a6430', light: '#e8c47a', mane: '#f6ecd0', pat: 0, sock: .13, blaze: 1, sc: [.97, .96, 1.08], silk: '#ff7a2e', silk2: '#fff0b8', pro: [1.02, .96, .92, 1], trait: 'Goloso di carote' },
  { n: 'Tempesta', breed: 'Frisone', coat: '#141416', dark: '#0a0a0c', light: '#2a2a30', mane: '#060608', pat: 0, sock: 0, blaze: 0, sc: [1.02, 1.06, 1.12], silk: '#8a4dff', silk2: '#ffd23a', pro: [1.1, .95, .92, 1.14], trait: 'Imprevedibile' },
  { n: 'Zenzero', breed: 'Arabo sauro', coat: '#a4501f', dark: '#6a3012', light: '#c8703a', mane: '#d88a4a', pat: 0, sock: .16, blaze: 1, sc: [.94, .95, .92], silk: '#ff4d6d', silk2: '#ffffff', pro: [1.12, .82, .82, 1.1], trait: 'Rimonta nel finale' },
  { n: 'Saetta', breed: 'Mustang falbo', coat: '#b08a5a', dark: '#2a1c12', light: '#d0b080', mane: '#1e140c', c2: '#2a1c12', pat: 4, sock: 0, blaze: 0, sc: [.96, .97, 1], silk: '#2fcf74', silk2: '#0d3a22', pro: [1.04, .9, .92, 1.04], trait: 'Ama le curve' },
  { n: 'Mirtillo', breed: 'Pony roano blu', coat: '#50525c', dark: '#1e1e24', light: '#7a7e8a', mane: '#141418', c2: '#b4b8c4', pat: 5, sock: 0, blaze: 0, sc: [.86, .84, 1.06], silk: '#3a5bff', silk2: '#ff9ad5', pro: [.9, 1, 1, .95], trait: 'Piccolo ma tenace' },
  { n: 'Polvere di Stelle', breed: 'Appaloosa', coat: '#7a5232', dark: '#3a2618', light: '#a07850', mane: '#2a1c12', c2: '#f4f0e8', pat: 3, sock: .1, blaze: 0, sc: [1, 1, 1], silk: '#ff9ad5', silk2: '#7a2bff', pro: [1.08, .88, .9, 1.06], trait: 'Porta fortuna' },
  { n: 'Brontolo', breed: 'Clydesdale', coat: '#7a4422', dark: '#2a180c', light: '#9a6038', mane: '#1a100a', pat: 0, sock: .2, blaze: 1, sc: [1.08, 1.12, 1.2], silk: '#b07a40', silk2: '#ffd23a', pro: [1.02, 1.22, 1, 1.04], trait: 'Lento a partire' },
  { n: 'Nuvola', breed: 'Paint pezzato', coat: '#6a4024', dark: '#3a2414', light: '#8a5a38', mane: '#f0ece4', c2: '#f6f3ee', pat: 2, sock: .12, blaze: 1, sc: [.99, 1, 1.02], silk: '#f4f4f8', silk2: '#ff4d6d', pro: [1.06, .9, .9, 1.05], trait: 'Sogna ad occhi aperti' }
];

// ---------------------------------------------------------------------------------------------
// Pista: rettilineo di fronte (tribuna e traguardo), due curve e rettilineo opposto (gabbie di partenza).
// Si parte dalle gabbie, si fa un giro intero e si arriva al traguardo al secondo passaggio.
// ---------------------------------------------------------------------------------------------
const S2 = 35, RC = 26, HW = 7, X0 = 20, XF = 25;
const LA = X0 + S2, LT = Math.PI * RC, LH = S2 + XF, LOOP = 4 * S2 + 2 * LT, RACE_LEN = LOOP + LA + LT + LH;
// Ostacoli: 4 punti della pista, saltati a ogni passaggio (6 salti prima del traguardo). La paglia è sul rettilineo
// davanti alla tribuna, solo al primo giro (poi le mangiatoie vengono portate via).
const JUMP_AT = [40, 100, 240, 285], HAY = 175;
export const HORSES_JUMPS = [...JUMP_AT, ...JUMP_AT.map(x => x + LOOP)].filter(x => x < RACE_LEN - 20).sort((a, b) => a - b);
const OB = HORSES_JUMPS;
export const HORSES_TRACK = { S2, RC, HW, X0, XF, LOOP, RACE_LEN, HAY, JUMP_AT };
// Velocità in m/s, fiato da 0 a 1.
const V_RUN = 9.2, V_SPRINT = 13.4, V_TIRED = 2.6, ACC = 5, ACC_SLOW = 1.7, DEC = 7;
const DRAIN = 1 / 64, REFILL = 1 / 290, TIRED = 60, ST0 = .7;
// Sprint a ritmo: ogni tocco tiene lo sprint per TAP_HOLD tick; due tocchi a meno di TAP_MIN tick sono spam (niente sprint e fiato perso).
const TAP_MIN = 6, TAP_HOLD = 13, SPAM_COST = .05;
export const HORSES_RHYTHM = { TAP_MIN, TAP_HOLD, DT };
// Cerchio: si chiude in RING tick. Finestre (in tick dal momento giusto).
// Il salto: stacco 2,6 m prima dell'ostacolo, volo di FLY tick fino a 2,6 m dopo.
const TAKEOFF = 2.6, FLY = 16, RING = 32, W_PERF = 1, W_OTT = 3, W_BENE = 5, W_LATE = 12, RING_DEAF = 4;
export const HORSES_GRADES = [
  { k: 'perf', name: 'PERFETTO!', boost: 6.2, ticks: 56, ink: '#ffd23a' },
  { k: 'ott', name: 'OTTIMO!', boost: 4.3, ticks: 44, ink: '#7dff9a' },
  { k: 'bene', name: 'BENE', boost: 2.4, ticks: 32, ink: '#6fd0ff' },
  { k: 'late', name: 'IN RITARDO', boost: .7, ticks: 20, ink: '#ffb36a' },
  { k: 'miss', name: 'SBAGLIATO!', boost: 0, ticks: 0, ink: '#ff5a5a' }
];
const HAY_N = 50, HAY_MAX = 300, HAY_SLOW = 110;

// Punto sulla linea centrale a distanza s dalla partenza: posizione, direzione di marcia e verso l'esterno.
function centerAt(s, o) {
  s = ((s % LOOP) + LOOP) % LOOP;
  if (s < LA) { o.x = X0 - s; o.z = -RC; o.dx = -1; o.dz = 0; o.ox = 0; o.oz = -1; return o }
  s -= LA;
  if (s < LT) { let a = -Math.PI / 2 - s / RC; o.x = -S2 + RC * Math.cos(a); o.z = RC * Math.sin(a); o.dx = Math.sin(a); o.dz = -Math.cos(a); o.ox = Math.cos(a); o.oz = Math.sin(a); return o }
  s -= LT;
  if (s < 2 * S2) { o.x = -S2 + s; o.z = RC; o.dx = 1; o.dz = 0; o.ox = 0; o.oz = 1; return o }
  s -= 2 * S2;
  if (s < LT) { let a = Math.PI / 2 - s / RC; o.x = S2 + RC * Math.cos(a); o.z = RC * Math.sin(a); o.dx = Math.sin(a); o.dz = -Math.cos(a); o.ox = Math.cos(a); o.oz = Math.sin(a); return o }
  s -= LT; o.x = S2 - s; o.z = -RC; o.dx = -1; o.dz = 0; o.ox = 0; o.oz = -1; return o;
}
const laneOff = (i, n) => { let w = n > 1 ? Math.min(2, 10.6 / (n - 1)) : 0; return (i - (n - 1) / 2) * w };

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.horsesIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash((r.mini.crownKey || 'x') + '|' + id);
  let skill = clampN(r.players[id]?.cpuSkill ?? (.45 + .45 * unit(base) + .2 * (unit(seed) - .5)), .3, .97);
  return { seed, skill };
}
// Razze assegnate: diverse per ognuno, mescolate dal seme della partita.
export function horsesBreeds(key, n) {
  let seed = hash(String(key || 'x') + '|breeds'), a = STABLE.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { let j = Math.floor(roll(seed, i) * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a.slice(0, n);
}
function initial(r) {
  let list = ids(r), seed = hash(r.mini.crownKey || 'x'), br = horsesBreeds(r.mini.crownKey, list.length);
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, arrived: 0 };
  s.players = list.map((id, i) => {
    let pr = profile(r, id);
    return { id, i, horse: br[i], dist: 0, v: 0, st: ST0, held: 0, cnt: 0, sprint: 0, lastTap: -99, sprT: 0, spam: 0, tired: 0, boost: 0, bt: 0, bt0: 1, slow: 0, ring: null, ok: 0, jg: [], fly: 0, hay: 0, hayN: 0, hayT: 0, hayAcc: 0, arr: 0, place: 0, over: 0, g: [0, 0, 0, 0, 0], sprintT: 0, burst: 0, skill: pr.skill, seed: pr.seed };
  });
  return s;
}
function ev(s, k, p, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', ...extra }); if (s.ev.length > 80) s.ev.splice(0, s.ev.length - 80) }
function gradeOf(e) { let a = Math.abs(e); return e < -W_BENE ? 4 : a <= W_PERF ? 0 : a <= W_OTT ? 1 : a <= W_BENE ? 2 : e <= W_LATE ? 3 : 4 }
// Esito della CPU al salto: più è brava, più fa perfetto.
function cpuPressAt(p, ring) {
  let u = roll(p.seed, 500 + p.ok), sk = p.skill, P = [.1 + .45 * sk, .27, .2, .1], g = 4, acc = 0;
  for (let k = 0; k < 4; k++) { acc += P[k] * (1 - (.05 + .12 * (1 - sk))); if (u < acc) { g = k; break } }
  let side = roll(p.seed, 600 + p.ok) < .5 ? -1 : 1, off = [0, 2, 4, 8, -9][g] * (g === 3 || g === 4 ? 1 : side);
  return ring.target + off;
}
function cpuHeld(p) {
  // Sprinta a raffiche: parte quando il fiato è sopra una soglia, smette prima di svuotarsi (le meno brave a volte esagerano).
  let sk = p.skill, hi = .42 + .3 * (1 - sk), greedy = roll(p.seed, 700 + p.burst) > .7 + .28 * sk, lo = greedy ? -1 : .06 + .12 * sk;
  if (p.dist > RACE_LEN - 70 + 40 * (1 - sk)) return p.st > .04 ? 1 : 0;
  if (p.held) { if (p.st <= lo) { p.burst++; return 0 } return 1 }
  return p.st >= hi ? 1 : 0;
}
function startRing(s, p) {
  let left = Math.max(.6, OB[p.ok] - TAKEOFF - p.dist);
  p.ring = { k: p.ok, t0: s.tick, target: s.tick + RING, vl: left / RING, g: -1, pt: 0, cpuT: 0 };
  ev(s, 'ring', p, { k: p.ok });
}
function resolveRing(s, p) {
  let R = p.ring, g = R.g < 0 ? 4 : R.g, G = HORSES_GRADES[g];
  p.g[g]++; p.jg[R.k] = g; p.ring = null; p.ok++;
  if (g === 4) { p.v = Math.min(p.v, 2.6); p.slow = 36; p.boost = 0; p.bt = 0; ev(s, 'hit', p, { g, k: R.k }) }
  else { p.boost = G.boost; p.bt = p.bt0 = G.ticks; p.fly = FLY; ev(s, 'jump', p, { g, k: R.k }) }
}
function stepPlayer(r, s, p, maps) {
  let t = s.tick, presses = 0, cpu = cpuAt(r, p.id, t);
  if (cpu) {
    p.held = p.ring || p.hay === 1 || p.hay === 2 ? 0 : cpuHeld(p);
    if (p.ring && !p.ring.cpuT) p.ring.cpuT = cpuPressAt(p, p.ring);
    if (p.ring && p.ring.g < 0 && t >= p.ring.cpuT) presses = 1;
    if (p.hay === 2) { p.hayAcc += .27 + .2 * p.skill + .06 * roll(p.seed, 900 + t); presses = Math.floor(p.hayAcc); p.hayAcc -= presses }
  } else {
    let m = maps.get(p.id)?.get(t);
    if (m !== undefined) { let c = m >> 1 & 7; presses = (c - p.cnt + 8) & 7; p.cnt = c; p.held = m & 1 }
  }
  // Pressioni: cerchio del salto o paglia.
  if (presses && p.ring && p.ring.g < 0 && t >= p.ring.t0 + RING_DEAF) { p.ring.g = gradeOf(t - p.ring.target); p.ring.pt = t; ev(s, 'grade', p, { g: p.ring.g, k: p.ring.k, e: t - p.ring.target }) }
  if (presses && p.hay === 2) { p.hayN = Math.min(HAY_N, p.hayN + presses); ev(s, 'bite', p, { n: p.hayN }) }
  // Fiato: cala mentre sprinti, si ricarica piano. Lo sprint si tiene toccando a ritmo (non tenendo premuto).
  let canRun = !p.ring && !p.fly && p.hay !== 1 && p.hay !== 2;
  if (cpu) p.sprT = canRun && p.held ? TAP_HOLD : 0;
  else if (presses && canRun) {
    if (t - p.lastTap < TAP_MIN || presses > 1) { p.sprT = 0; p.st = Math.max(0, p.st - SPAM_COST); p.spam++; ev(s, 'spam', p) }
    else p.sprT = TAP_HOLD;
    p.lastTap = t;
  }
  if (!canRun) p.lastTap = -99;
  let spr = canRun && p.sprT > 0 && !p.tired && p.st > 0 && p.v > 3;
  if (p.sprT > 0) p.sprT--;
  if (spr) { p.st -= DRAIN; p.sprintT++; if (p.st <= 0) { p.st = 0; p.tired = TIRED; spr = false; ev(s, 'tired', p) } }
  else p.st = Math.min(1, p.st + REFILL);
  if (p.tired) p.tired--;
  p.sprint = spr ? 1 : 0;
  if (p.fly) {
    // In volo sopra l'ostacolo: velocità fissa, lo scatto parte all'atterraggio.
    p.dist += 2 * TAKEOFF / FLY; p.fly--;
  } else if (p.ring) {
    // In avvicinamento al salto il cavallo tiene il passo: arriva all'ostacolo quando il cerchio si chiude.
    // Se non hai ancora toccato, il cavallo esita davanti all'ostacolo.
    if (t <= p.ring.target) { p.dist += p.ring.vl; p.v = p.ring.vl / DTS } else p.v = Math.max(2, p.v * .9);
    if (t >= p.ring.target && (p.ring.g >= 0 || t > p.ring.target + W_LATE)) resolveRing(s, p);
  } else if (p.hay === 1 || p.hay === 2) {
    if (p.hay === 1) {
      // Frena fino alla mangiatoia.
      let left = HAY - p.dist, vmax = Math.sqrt(Math.max(0, 2 * 4.2 * left));
      p.v = Math.max(.4, Math.min(p.v, vmax)); p.dist = Math.min(HAY, p.dist + p.v * DTS);
      if (p.dist >= HAY - .02) { p.dist = HAY; p.v = 0; p.hay = 2; p.hayT = t; ev(s, 'eat', p) }
    } else if (p.hayN >= HAY_N || t - p.hayT >= HAY_MAX) { p.hay = 3; p.slow = HAY_SLOW; ev(s, 'fed', p, { auto: p.hayN < HAY_N ? 1 : 0, ms: (t - p.hayT) * DT }) }
  } else {
    if (p.hay === 0 && p.dist >= HAY - Math.max(6, p.v * p.v / (2 * 4.2) + 1)) { p.hay = 1; p.boost = 0; p.bt = 0 }
    else if (p.ok < OB.length && p.dist >= OB[p.ok] - TAKEOFF - Math.max(1.2, p.v * RING * DTS)) startRing(s, p);
    else {
      let target = p.tired ? V_TIRED : spr ? V_SPRINT : V_RUN;
      if (p.bt > 0) { target += p.boost * (.35 + .65 * p.bt / p.bt0); p.bt-- }
      let acc = (p.slow > 0 ? ACC_SLOW : ACC) * DTS, dec = DEC * DTS;
      if (p.slow > 0) p.slow--;
      p.v += clampN(target - p.v, -dec, acc);
      p.dist += p.v * DTS;
    }
  }
  if (p.dist >= RACE_LEN) { p.over = (p.dist - RACE_LEN) / Math.max(1, p.v); p.dist = RACE_LEN; p.arr = t; ev(s, 'arrive', p) }
}
function step(r, s, maps) {
  s.tick++;
  let fin = [];
  for (let p of s.players) { if (p.arr) continue; stepPlayer(r, s, p, maps); if (p.arr) fin.push(p) }
  // Arrivi nello stesso tick: prima chi ha superato la riga per primo.
  fin.sort((a, b) => b.over - a.over || a.i - b.i).forEach(p => { p.place = ++s.arrived; ev(s, 'place', p, { place: p.place }) });
  // Finisce quando arriva anche il penultimo: l'ultimo ha già la sua posizione.
  if (s.players.filter(p => p.arr).length >= Math.max(1, s.players.length - 1) || s.tick >= TICKS) finish(s);
}
function finish(s) { if (s.end) return; s.end = s.tick; let w = rowsOf(s)[0]; ev(s, 'win', null, { win: w?.id || '' }) }
function rank(s) { return [...s.players].sort((a, b) => (b.arr ? 1 : 0) - (a.arr ? 1 : 0) || (a.arr && b.arr ? a.place - b.place : 0) || b.dist - a.dist || a.i - b.i) }

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function horsesSim(r, now, extraId = '', extra = []) {
  let m = r.mini, tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.crownInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) mp.set(v.tick, v.mask); all[extraId] = [...mp].sort((a, b) => a[0] - b[0]).map(([tick, mask]) => ({ tick, mask })) }
  let key = m.crownKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
  let c = caches.get(key);
  if (!c || c.sig !== sig || c.sim.tick > tick) {
    let maps = new Map(Object.entries(all).map(([id, a]) => [id, new Map(a.map(v => [v.tick, v.mask]))]));
    let from = Infinity;
    if (c) {
      if (c.sim.tick > tick) from = tick + 1;
      for (let [id, b] of maps) { let a = c.maps.get(id) || new Map(); if (a.size === b.size && [...b].every(([t, v]) => a.get(t) === v)) continue; for (let [t, v] of b) if (t <= c.sim.tick && a.get(t) !== v) from = Math.min(from, t) }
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
export function horsesClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Equilibrio sul filo)
// ---------------------------------------------------------------------------------------------
export function horsesStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.horsesIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 1500 : 4000); m.deadline = m.startsAt + HORSES_MS;
  m.crownInputs = Object.fromEntries(m.horsesIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function horsesInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'horses' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt - 1500 && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && horsesValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return rank(s).map((p, i) => ({ id: p.id, place: i + 1, arrived: !!p.arr, time: p.arr ? Math.round((p.arr - p.over / DTS) * DT) : 0, dist: Math.round(p.dist * 10) / 10, horse: p.horse, perfect: p.g[0], ott: p.g[1], bene: p.g[2], late: p.g[3], miss: p.g[4], sprint: Math.round(p.sprintT * DT / 100) / 10 }));
}
export function horsesRows(r, now) { let m = r.mini; return rowsOf(horsesSim(r, Math.min(now, m.deadline))) }
export function horsesComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'horses' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + END_SHOW) return true;
  let s = horsesSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
const secs = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
export function horsesDetail(v) {
  return (v.arrived ? '🏁 Arrivato in ' + secs(v.time) : '🐎 ' + Math.round(v.dist) + ' m su ' + Math.round(RACE_LEN)) + ' · ⭐ ' + (v.perfect || 0) + (v.perfect === 1 ? ' salto perfetto' : ' salti perfetti');
}
export const __horsesTest = { TAKEOFF, FLY, initial, step, rowsOf, gradeOf, TICKS, DT, RACE_LEN, OB, HAY, RING };

// =============================================================================================
// Vista
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = new Set(['Space', 'ArrowUp', 'KeyW', 'Enter', 'NumpadEnter']);
const JUMP_NAMES = ['SIEPE', 'STACCIONATA', 'FOSSO D\'ACQUA', 'TRONCHI'];
const jumpType = k => JUMP_AT.indexOf(((OB[k] % LOOP) + LOOP) % LOOP);
const css = `
.hr{max-width:1560px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.hr-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.hr-head h1{margin:2px 0 0;font-size:clamp(1.6rem,3.8vw,2.9rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffe9a6 45%,#e8a73a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #1c3a1e)}
.hr-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.hr-head p b{color:#ffe07a}
.hr-main{display:grid;grid-template-columns:minmax(0,2.2fr) minmax(280px,.8fr);gap:12px;align-items:stretch}
.hr-stage{position:relative;height:clamp(420px,calc(100svh - 150px),880px);border-radius:24px;overflow:hidden;background:linear-gradient(#8fd0ff,#d9f0ff 55%,#5e9a3e 56%);border:3px solid #f2d48a;box-shadow:0 0 0 5px #1d3a22,0 18px 60px #0009;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none;isolation:isolate;cursor:pointer}
.hr-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.hr-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.hr-tag{position:absolute;left:0;top:0;display:flex;align-items:center;gap:4px;padding:2px 8px 2px 2px;border-radius:999px;background:#0b1f12b8;border:2px solid var(--ink,#fff);will-change:transform;transition:opacity .25s;font-weight:900;font-size:.72rem;white-space:nowrap}
.hr-tag.mine{background:#3a2a06d0;box-shadow:0 0 12px #ffe07a}
.hr-tag .hr-pic{width:22px;height:22px}
.hr-pic{position:relative;width:26px;height:26px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:2px solid var(--ink,#fff);box-shadow:0 2px 6px #0007;display:inline-grid;place-items:center;font-size:.85rem;flex:none}
.hr-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:#ffffffd9}
.hr-top{position:absolute;z-index:4;top:10px;left:10px;right:10px;display:flex;gap:8px;pointer-events:none;justify-content:space-between;align-items:flex-start}
.hr-chips{display:flex;gap:6px}
.hr-chip{display:grid;place-items:center;min-width:60px;padding:5px 10px;border-radius:14px;background:#10241ab8;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid #ffffff4d}
.hr-chip b{font-size:1.2rem;line-height:1;color:#ffe07a;font-variant-numeric:tabular-nums}
.hr-chip small{font-size:.5rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.hr-next{display:none;padding:7px 12px;border-radius:14px;background:#10241ad0;border:2px solid #ffffff60;font-weight:1000;font-size:.9rem;letter-spacing:.02em}
.hr-next.show{display:block}.hr-next.hot{background:linear-gradient(180deg,#ffd76a,#e88a1e);color:#3a2200;border-color:#fff;animation:hr-pulse .5s infinite alternate}
@keyframes hr-pulse{to{transform:scale(1.07)}}
.hr-strip{position:absolute;z-index:3;left:18px;right:18px;top:66px;height:18px;pointer-events:none}
.hr-strip-line{position:absolute;left:0;right:0;top:8px;height:4px;border-radius:9px;background:linear-gradient(90deg,#ffffffb0,#ffffff60);box-shadow:0 1px 4px #0008}
.hr-mk{position:absolute;top:-1px;transform:translateX(-50%);font-style:normal;font-size:.8rem;filter:drop-shadow(0 1px 2px #000a)}
.hr-strip i[data-id]{position:absolute;top:-4px;width:24px;height:24px;margin-left:-12px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-style:normal;font-size:.75rem;background:radial-gradient(circle at 35% 30%,#fff,var(--ink) 75%);border:2px solid var(--ink);box-shadow:0 1px 5px #000a;transition:left .12s linear}
.hr-strip i[data-id] img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center top;background:#ffffffd9}
.hr-strip i.me{width:30px;height:30px;top:-7px;margin-left:-15px;border:3px solid #ffe07a;box-shadow:0 0 12px #ffe07a;z-index:2}
.hr-banner{position:absolute;left:50%;top:clamp(96px,22%,190px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.7rem);max-width:92%;background:linear-gradient(180deg,#fffef0,#ffe98a);color:#3a2a06;box-shadow:0 10px 30px #0008;animation:hr-in .35s cubic-bezier(.2,1.5,.4,1)}
.hr-banner small{display:block;font-size:.56em;font-weight:800;opacity:.85;margin-top:2px}
.hr-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}.hr-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff8a6a);color:#4a0a0a}
.hr-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px #ffc83cb3,0 10px 30px #0008}
.hr-banner.big{font-size:clamp(2.4rem,8vw,5rem);padding:6px 34px}
@keyframes hr-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.hr-ring{position:absolute;inset:0;z-index:6;pointer-events:none;display:none}
.hr-ring.show{display:block}
.hr-ring:before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 0 calc(var(--rt) + 6px),#0000002e calc(var(--rt) + 60px))}
.hr-ring i{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%)}
.hr-ring-t{width:calc(var(--rt) * 2);height:calc(var(--rt) * 2);border:6px solid #ffffffd0;box-shadow:0 0 0 3px #0006,inset 0 0 0 3px #0006,0 0 24px #fff8;background:radial-gradient(circle,#ffffff14,#ffffff30)}
.hr-ring-m{width:calc(var(--rm) * 2);height:calc(var(--rm) * 2);border:8px solid var(--rc,#fff);box-shadow:0 0 0 3px #0007,0 0 30px var(--rc,#fff),inset 0 0 20px var(--rc,#fff)}
.hr-ring.near .hr-ring-t{border-color:#ffe07a;box-shadow:0 0 0 3px #0006,0 0 40px #ffe07a}
.hr-ring-l{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:clamp(1.3rem,4vw,2.3rem);font-weight:1000;text-shadow:0 3px 0 #000a,0 0 18px #000;white-space:nowrap;color:#fff}
.hr-ring.res .hr-ring-t{opacity:0}.hr-ring.res .hr-ring-m{opacity:.6;border-width:5px}.hr-ring.res .hr-ring-l{color:var(--rc);font-size:clamp(1.8rem,6vw,3.4rem);animation:hr-pop .3s cubic-bezier(.2,1.6,.4,1)}
@keyframes hr-pop{from{transform:translate(-50%,-50%) scale(.5)}to{transform:translate(-50%,-50%) scale(1)}}
.hr-ring-h{position:absolute;left:50%;top:calc(50% + var(--rt) + 18px);transform:translateX(-50%);font-weight:1000;font-size:.8rem;max-width:92%;text-align:center;letter-spacing:.08em;padding:4px 10px;border-radius:999px;background:#000a;white-space:nowrap}
.hr-hay{position:absolute;z-index:6;left:50%;top:60%;transform:translate(-50%,-50%);display:none;flex-direction:column;align-items:center;gap:6px;padding:14px 22px;border-radius:24px;background:linear-gradient(180deg,#5a3a10e8,#2a1a06e8);border:3px solid #ffd76a;box-shadow:0 0 40px #ffd76a80,0 18px 50px #000a;pointer-events:none;text-align:center}
.hr-hay.show{display:flex}
.hr-hay b{font-size:clamp(1.1rem,3.4vw,1.8rem);font-weight:1000}
.hr-hay-n{font:1000 clamp(2.4rem,9vw,4.4rem)/1 system-ui;color:#ffe07a;text-shadow:0 4px 0 #0008;font-variant-numeric:tabular-nums}
.hr-hay-bar{width:min(320px,60vw);height:14px;border-radius:9px;background:#0006;overflow:hidden;border:2px solid #fff6}
.hr-hay-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#e8b020,#ffe07a,#fff6c0);transition:width .08s}
.hr-hay small{font-weight:900;letter-spacing:.08em;font-size:.72rem;opacity:.9}
.hr-ctl{position:absolute;z-index:5;left:12px;right:12px;bottom:12px;display:none;align-items:flex-end;gap:12px;pointer-events:none}
.hr-st{flex:1;max-width:520px;padding:7px 12px 9px;border-radius:16px;background:#0b1f12c8;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:2px solid #ffffff40}
.hr-jl{display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-bottom:5px;font-size:.52rem;font-weight:1000;letter-spacing:.04em}
.hr-jl b{opacity:.75;margin-right:2px;letter-spacing:.1em}.hr-jl i{font-style:normal;padding:1px 5px;border-radius:6px;background:var(--ink,#ffffff22);color:#111}.hr-jl i:not([style]){color:#fff;opacity:.5}
.hr-tag .hr-tg{font-style:normal;padding:1px 6px;border-radius:7px;background:var(--g);color:#111;font-size:.6rem;font-weight:1000}
.hr-rh{display:flex;align-items:center;gap:6px;margin-top:5px;font-size:.52rem;font-weight:1000;letter-spacing:.1em}
.hr-rh em{font-style:normal;min-width:76px;text-align:right;color:#ffe07a}
.hr-rh-bar{position:relative;flex:1;height:8px;border-radius:6px;background:linear-gradient(90deg,#ff5a5a55 0 ${TAP_MIN / TAP_HOLD * 100}%,#9dff7a55 0);overflow:hidden}
.hr-rh-bar s{position:absolute;top:0;bottom:0;width:2px;background:#fff8}
.hr-rh-bar i{position:absolute;top:-1px;bottom:-1px;width:6px;margin-left:-3px;border-radius:3px;box-shadow:0 0 6px #000}
.hr-st-l{display:flex;justify-content:space-between;font-weight:1000;font-size:.72rem;letter-spacing:.1em;margin-bottom:4px}
.hr-st-l em{font-style:normal;color:#ffe07a}
.hr-st-bar{position:relative;height:16px;border-radius:9px;background:#0007;overflow:hidden;border:2px solid #ffffff50}
.hr-st-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:7px;transition:width .06s linear}
.hr-st-bar u{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),#0005 calc(10% - 2px) 10%)}
.hr-ctl.run .hr-st{border-color:#9dff7a;box-shadow:0 0 18px #9dff7a80}
.hr-ctl.tired .hr-st{border-color:#ff5a5a;animation:hr-shake .25s infinite}
.hr-ctl.tired .hr-st-l em{color:#ff8a7a}
@keyframes hr-shake{50%{transform:translateX(3px)}}
button.hr-sprint{pointer-events:auto;flex:none;width:clamp(86px,15vw,120px);height:clamp(86px,15vw,120px);border-radius:50%;border:4px solid #fff;font:inherit;color:#3a2200;background:radial-gradient(circle at 40% 30%,#fff6c0,#ffc83a 60%,#d88a10);box-shadow:0 6px 0 #8a5a08,0 10px 24px #000a;display:grid;place-content:center;gap:2px;cursor:pointer;padding:0;touch-action:none}
button.hr-sprint b{font-size:clamp(1rem,2.4vw,1.3rem);font-weight:1000;letter-spacing:.04em}
button.hr-sprint small{font-size:.58rem;font-weight:900;opacity:.8}
button.hr-sprint.on{transform:translateY(4px);box-shadow:0 2px 0 #8a5a08,0 0 30px #ffe07a}
.hr-ctl.tired button.hr-sprint{filter:grayscale(.8) brightness(.8)}
.hr-intro{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);z-index:6;width:min(680px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#173a22f2,#0b1f12f2);border:3px solid #f2d48a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:hr-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes hr-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.hr-intro small{letter-spacing:.2em;font-weight:900;color:#ffe07a;font-size:.62rem}
.hr-intro h2{margin:2px 0;font-size:clamp(1.3rem,4.6vw,2.2rem);font-weight:1000;text-shadow:0 3px 0 #0b1f12}
.hr-intro p{margin:6px 0;font-size:.84rem;line-height:1.35}.hr-intro b{color:#ffe07a}
.hr-count{font-weight:1000;color:#ffe07a;font-size:1rem;min-height:1.2em}
.hr-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:3;font-weight:800;background:#1d3a22}
.hr-panel{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px;border-radius:24px;background:linear-gradient(180deg,#173a22,#0b1f12);border:3px solid #f2d48a;box-shadow:0 0 0 5px #1d3a22,inset 0 0 40px #f2d48a22,0 18px 60px #0009;overflow:auto}
.hr-me{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:16px;background:#06120ab3;border:2px solid #ffffff2a}
.hr-me>div:not(.hr-gr){flex:1;min-width:0}.hr-me small{display:block;font-size:.58rem;letter-spacing:.14em;opacity:.75;font-weight:900}.hr-me b{display:block;font-size:1.05rem;line-height:1.1}.hr-me em{display:block;font-style:normal;font-size:.72rem;opacity:.85}
.hr-horse{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;font-size:1.6rem;background:linear-gradient(135deg,var(--c),var(--m));border:2px solid #fff;flex:none}
.hr-gr{display:grid;grid-template-columns:repeat(5,auto);gap:3px}
.hr-gr span{min-width:20px;text-align:center;padding:2px 4px;border-radius:7px;font-weight:1000;font-size:.72rem;color:#111;background:var(--ink)}
.hr-sub{margin:2px 0 0;font-size:.62rem;letter-spacing:.16em;font-weight:900;opacity:.7}
.hr-list{display:grid;gap:4px}
.hr-row{display:flex;align-items:center;gap:7px;padding:3px 10px 3px 4px;border-radius:999px;background:#ffffff10;border:2px solid var(--ink,#ffffff30);font-weight:900;font-size:.8rem}
.hr-row>i{font-style:normal;min-width:22px;text-align:center;opacity:.85}
.hr-row .hr-rn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hr-row .hr-rn small{display:block;font-size:.6rem;opacity:.7;font-weight:800;overflow:hidden;text-overflow:ellipsis}
.hr-row b{text-align:right;color:#ffe07a;font-variant-numeric:tabular-nums;font-size:.74rem;white-space:nowrap}
.hr-row.me{background:#ffffff2a}
.hr-legend{display:flex;flex-wrap:wrap;gap:4px}.hr-legend span{padding:2px 7px;border-radius:999px;font-size:.6rem;font-weight:1000;color:#111;background:var(--ink)}
@media (max-width:900px){.hr-main{grid-template-columns:1fr}.hr-stage{height:clamp(330px,64svh,640px)}.hr-head p{display:none}.hr-head{margin-bottom:4px}.hr-panel{padding:9px}}
@media (max-width:900px) and (orientation:landscape) and (max-height:520px){.hr-main{grid-template-columns:minmax(0,1.6fr) minmax(0,.8fr)}.hr-stage{height:calc(100svh - 24px)}.hr-head{display:none}.hr-panel{max-height:calc(100svh - 24px)}.hr-legend,.hr-legend+*{display:none}}
@media (max-width:560px){.hr-chip{min-width:50px;padding:4px 7px}.hr-chip b{font-size:1rem}.hide-s{display:none}.hr-next{font-size:.74rem;padding:5px 9px}.hr-strip{top:58px}.hr-intro p{font-size:.74rem;margin:4px 0}.hr-tag{font-size:.62rem}.hr-st{padding:5px 9px 7px}}
`;
export function horsesDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn, opt] of v.listeners) el.removeEventListener(type, fn, opt);
  v.ro?.disconnect();
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
const pname = (v, id) => v.r.players[id]?.name || 'Concorrente';
function pic(v, id, cls = 'hr-pic') {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="${cls}" style="--ink:${v.ctx.color(id)}">${esc(ch?.icon || '★')}${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) && !v.ctx.watch }
function exactTick(v) { return (v.ctx.now() - v.r.mini.startsAt) / DT }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? horsesSim(v.r, now, v.ctx.uid, v.pending) : horsesSim(v.r, now) }
function riding(v) { let m = v.r.mini, now = v.ctx.now(); if (m.stage !== 'crownPlay' || now < m.startsAt - 400 || now >= m.deadline || !playing(v)) return false; let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.arr && !v.sim?.end }

export function horsesView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    horsesDispose();
    if (!document.getElementById('hr-style')) { let st = document.createElement('style'); st.id = 'hr-style'; st.textContent = css; document.head.append(st) }
    let n = ids(r).length;
    ctx.app.innerHTML = `<section class="hr"><header class="hr-head"><div><small class="eyebrow">STAR PARTY · CORSA AL GALOPPO</small><h1>Ippodromo delle Stelle</h1><p><b>Tocca a ritmo</b> per sprintare senza finire il fiato, <b>tocca</b> quando i cerchi combaciano per saltare e <b>tocca 50 volte</b> per mangiare la paglia!</p></div></header>
<div class="hr-main"><div class="hr-stage" id="hr-stage"><div class="hr-labels" id="hr-labels"></div>
<div class="hr-top"><div class="hr-chips"><div class="hr-chip" id="hr-poschip"><b id="hr-pos">–</b><small>POSIZIONE</small></div><div class="hr-chip"><b id="hr-lap">1/2</b><small>GIRO</small></div><div class="hr-chip hide-s"><b id="hr-kmh">0</b><small>KM/H</small></div></div><div class="hr-next" id="hr-next"></div></div>
<div class="hr-strip" id="hr-strip"><i class="hr-strip-line"></i>${OB.map((x, k) => `<em class="hr-mk" style="left:${x / RACE_LEN * 100}%">${['🌿', '🚧', '💧', '🪵'][jumpType(k)]}</em>`).join('')}<em class="hr-mk hay" style="left:${HAY / RACE_LEN * 100}%">🌾</em><em class="hr-mk fin" style="left:100%">🏁</em><div id="hr-dots"></div></div>
<div class="hr-banner" id="hr-banner"></div>
<div class="hr-ring" id="hr-ring"><i class="hr-ring-t"></i><i class="hr-ring-m"></i><b class="hr-ring-l"></b><small class="hr-ring-h">TOCCA QUANDO I CERCHI COMBACIANO</small></div>
<div class="hr-hay" id="hr-hay"><b>🌾 MANGIA LA PAGLIA!</b><div class="hr-hay-n"><span id="hr-hayn">0</span>/${HAY_N}</div><div class="hr-hay-bar"><i id="hr-haybar"></i></div><small>${TOUCH ? 'TOCCA LO SCHERMO' : 'PREMI SPAZIO O CLICCA'} PIÙ VELOCE CHE PUOI</small></div>
<div class="hr-ctl" id="hr-ctl"><div class="hr-st"><div class="hr-jl" id="hr-jl"></div><div class="hr-st-l"><span>💨 FIATO</span><em id="hr-stx"></em></div><div class="hr-st-bar"><i id="hr-stbar"></i><u></u></div><div class="hr-rh"><span>RITMO</span><div class="hr-rh-bar"><s style="left:${TAP_MIN / TAP_HOLD * 100}%"></s><i id="hr-rhm"></i></div><em id="hr-rhx"></em></div></div><button type="button" class="hr-sprint" id="hr-sprint"><b>SPRINT</b><small>${TOUCH ? 'tocca a ritmo' : 'SPAZIO a ritmo'}</small></button></div>
<div class="hr-intro" id="hr-intro"><small>STAR PARTY · ${n} FANTINI · 2 GIRI</small><h2>🏇 IPPODROMO DELLE STELLE</h2>
<p><b>💨 SPRINT</b>: tocca ${TOUCH ? 'il pulsante (o lo schermo)' : 'SPAZIO o il mouse'} <b>a ritmo</b>, circa due volte al secondo: se fai spam non sprinti e perdi fiato. Il fiato cala in fretta e risale piano: se lo finisci il cavallo è <b>sfinito</b>!</p>
<p><b>🚧 ${OB.length} OSTACOLI</b>: quando il cerchio grande si stringe, tocca quando combacia con quello fisso. <b>PERFETTO</b> = scatto enorme, <b>SBAGLIATO</b> = il cavallo inciampa.</p>
<p><b>🌾 PAGLIA</b>: a metà giro i cavalli si fermano a mangiare: tocca <b>${HAY_N} volte</b> per ripartire prima!</p><div class="hr-count" id="hr-count"></div></div>
<div class="hr-fallback" id="hr-fallback">La pista 3D non si è caricata su questo dispositivo: la corsa funziona lo stesso.</div></div>
<aside class="hr-panel" id="hr-panel"><div class="hr-me" id="hr-me"></div><p class="hr-sub">CLASSIFICA LIVE</p><div class="hr-list" id="hr-board"></div><p class="hr-sub">SALTI</p><div class="hr-legend">${HORSES_GRADES.map(g => `<span style="--ink:${g.ink}">${g.name.replace('!', '')}</span>`).join('')}</div></aside></div></section>`;
    let stage = ctx.app.querySelector('#hr-stage');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: innerWidth > innerHeight && innerWidth < 900 ? 'start' : 'nearest' }) });
    let v = view = { key: m.crownKey, r, ctx, stage, panel: ctx.app.querySelector('#hr-panel'), listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, cnt: 0, held: 0, ptrs: new Set(), raf: 0, lastFrame: 0, tags: [], horses: [], w: 0, h: 0, evSeen: -1, said: {}, keys: {}, recapShown: false, bot: /hrbot/.test(location.hash), o: {}, shake: 0 };
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.cnt = last.mask >> 1 & 7; v.relPending = last.mask & 1 }
    if (v.bot || /hrtest/.test(location.hash)) window.__hrView = v;
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn, opt]) };
    // Comandi: tasto, mouse o dito (anche sul pulsante SPRINT). Ogni pressione conta per il cerchio e per la paglia.
    on(stage, 'pointerdown', e => { if (e.button > 0) return; if (!riding(v)) return; e.preventDefault(); v.ptrs.add(e.pointerId); try { stage.setPointerCapture?.(e.pointerId) } catch { } down(v, lagOf(e)) }, { passive: false });
    const lift = e => { if (!v.ptrs.delete(e.pointerId)) return; if (!v.ptrs.size && !v.keyHeld) up(v) };
    on(stage, 'pointerup', lift); on(stage, 'pointercancel', lift); on(stage, 'lostpointercapture', lift);
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => { if (!KEYS.has(e.code) || !riding(v)) return; e.preventDefault(); if (e.repeat || v.keys[e.code]) return; v.keys[e.code] = 1; v.keyHeld = 1; down(v, lagOf(e)) });
    on(window, 'keyup', e => { if (!KEYS.has(e.code)) return; delete v.keys[e.code]; v.keyHeld = Object.keys(v.keys).length ? 1 : 0; if (!v.keyHeld && !v.ptrs.size) up(v) });
    on(window, 'blur', () => { v.keys = {}; v.keyHeld = 0; v.ptrs.clear(); if (v.held) up(v) });
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#hr-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Ippodromo 3D non disponibile', e); stage.querySelector('#hr-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) botPlay(v); flush(v) } catch { } }, 20);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) horsesDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
  } else { view.r = r; view.ctx = ctx }
}
const lagOf = e => { let t = e?.timeStamp; return Number.isFinite(t) && t > 0 && typeof performance !== 'undefined' ? clamp(performance.now() - t, 0, 250) : 0 };

// ---------------------------------------------------------------------------------------------
// Comandi: maschera = tenuto | contatore<<1, scritta nel tick dell'istante del tocco.
// ---------------------------------------------------------------------------------------------
function put(v, tick) {
  let mask = (v.held ? 1 : 0) | (v.cnt & 7) << 1, lastP = v.pending.at(-1);
  tick = Math.max(1, Math.round(tick));
  if (lastP && !lastP.sent && lastP.tick >= tick) { lastP.mask = mask }
  else { tick = Math.max(tick, v.lastTick + 1); if (tick > TICKS) return; v.pending.push({ tick, mask }); v.lastTick = tick }
  v.sim = mySim(v);
  flush(v);
}
function down(v, lag = 0, at = null) { if (!riding(v)) return; unlock(v); v.tapAt = at ?? exactTick(v); v.cnt = (v.cnt + 1) & 7; v.held = 1; v.stage.querySelector('#hr-sprint')?.classList.add('on'); put(v, at ?? exactTick(v) - lag / DT) }
function up(v, at = null) { if (!v.held) return; v.held = 0; v.stage.querySelector('#hr-sprint')?.classList.remove('on'); if (riding(v)) put(v, at ?? exactTick(v)) }
async function flush(v) {
  if (!playing(v)) return;
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'crownPlay' || v.sending || now - v.lastSend < 60 || now > m.deadline + GRACE) return;
  let ack = new Set((m.crownInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  // L'ultimo comando resta modificabile finché il suo tick non è passato (più tocchi nello stesso tick).
  let tNow = Math.floor(exactTick(v)), batch = v.pending.filter(x => !x.sent && x.tick <= tNow).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now; for (let x of batch) x.sent = true;
  try { await v.ctx.send({ type: 'crownInput', key: m.crownKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }) }
  catch (e) { for (let x of batch) x.sent = false; if (!v.warned) { v.warned = true; console.warn('Ippodromo: invio comandi', e) } }
  finally { v.sending = false }
}
// Pilota automatico solo per i test (#hrbot): sprinta a raffiche, salta perfetto (ogni tanto no) e mangia veloce.
function botPlay(v) {
  if (!riding(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid); if (!me) return;
  let et = exactTick(v);
  if (me.ring && me.ring.g < 0) { if (v.held) up(v); let off = me.ring.k % 3 === 2 ? 3 : 0; if (et >= me.ring.target + off - .3 && v.botRing !== me.ring.t0) { v.botRing = me.ring.t0; down(v, 0, me.ring.target + off); setTimeout(() => up(v), 60) } return }
  if (me.hay === 2) { let el = performance.now() - (v.botBite || 0), k = Math.min(6, Math.floor(el / 110)); if (k > 0) { v.botBite = performance.now(); for (let j = 0; j < k; j++) { down(v); up(v) } } return }
  if (v.held) up(v);
  if (me.st > .55 && !me.tired) v.botRun = 1; if (me.st < .15 || me.tired || me.hay === 1) v.botRun = 0;
  if (v.botRun && et - (v.botTap ?? -99) >= 8) { v.botTap = et; down(v); up(v) }
}

// ---------------------------------------------------------------------------------------------
// Audio: piccoli suoni sintetici (zoccoli, tocchi) e i suoni del gioco.
// ---------------------------------------------------------------------------------------------
const sfx = (v, n) => { try { v.ctx.sfx?.(n) } catch { } };
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlock(v) { if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return } try { let c = new AudioContext(), g = c.createGain(); g.connect(c.destination); v.audio = { ctx: c, out: g } } catch { } }
function beep(v, f, d = .08, type = 'triangle', vol = .25, f2 = 0) {
  let A = v.audio; if (!A) return; let c = A.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol * sfxVolume(), t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + d + .02);
}
function thud(v, vol = .3) {
  let A = v.audio; if (!A) return; let c = A.ctx, t = c.currentTime, n = c.sampleRate * .06 | 0, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (((i * 7919) % 97) / 48 - 1) * (1 - i / n) ** 3;
  let s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; s.buffer = b; g.gain.value = vol * sfxVolume(); s.connect(f); f.connect(g); g.connect(A.out); s.start(t);
}

// ---------------------------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------------------------
function banner(v, text, sub = '', kind = '', ms = 1700) {
  let el = v.stage.querySelector('#hr-banner'); clearTimeout(v.bannerT);
  el.className = 'hr-banner ' + kind; el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  v.bannerT = setTimeout(() => { el.style.display = 'none' }, ms);
}
function say(v, key, fn) { if (v.said[key]) return; v.said[key] = 1; fn() }
const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t };
// Distanza "a schermo" di ogni concorrente (con l'avanzamento tra un tick e l'altro).
function liveDist(v, p, ft) {
  if (p.arr) { let since = Math.max(0, (v.ctx.now() - v.r.mini.startsAt) / 1000 - p.arr * DTS), v0 = Math.max(6, p.v); return RACE_LEN + v0 * 1.6 * (1 - Math.exp(-since / 1.6)) }
  if (p.hay === 2) return HAY;
  let step = p.fly ? 2 * TAKEOFF / FLY : p.ring ? p.ring.vl : p.v * DTS; return Math.min(RACE_LEN, p.dist + step * ft);
}
function hud(v, s, me, now) {
  let m = v.r.mini, st = v.stage, started = now >= m.startsAt, ord = rank(s), mine = me && playing(v);
  // Introduzione con il conto alla rovescia.
  let intro = st.querySelector('#hr-intro'), showIntro = !started && m.stage === 'crownPlay';
  intro.style.display = showIntro ? 'block' : 'none';
  if (showIntro) { let left = (m.startsAt - now) / 1000; setText(st.querySelector('#hr-count'), left <= 3.2 ? '' : 'Si parte tra ' + Math.ceil(left) + ' s') }
  st.querySelector('#hr-ctl').style.display = mine && !me.arr && m.stage === 'crownPlay' ? 'flex' : 'none';
  let P = me || ord[0];
  if (P) {
    setText(st.querySelector('#hr-pos'), (ord.indexOf(P) + 1) + '°/' + ord.length);
    setText(st.querySelector('#hr-lap'), (P.dist >= LOOP ? 2 : 1) + '/2');
    setText(st.querySelector('#hr-kmh'), String(Math.round((P.ring ? P.ring.vl / DTS : P.v) * 4.3)));
  }
  if (mine) {
    let bar = st.querySelector('#hr-stbar'), k = me.st;
    bar.style.width = (k * 100).toFixed(1) + '%';
    bar.style.background = me.tired ? '#ff3b3b' : k > .5 ? 'linear-gradient(90deg,#3ad16b,#9dff7a)' : k > .22 ? 'linear-gradient(90deg,#e8b020,#ffe07a)' : 'linear-gradient(90deg,#ff3b3b,#ff8a5a)';
    st.querySelector('#hr-ctl').classList.toggle('tired', !!me.tired);
    st.querySelector('#hr-ctl').classList.toggle('run', !!me.sprint);
    // Ritmo: tempo dall'ultimo tocco (zona rossa = troppo presto, verde = giusto, poi lo sprint finisce).
    let since = v.tapAt != null ? exactTick(v) - v.tapAt : 99, rm = st.querySelector('#hr-rhm');
    rm.style.left = Math.min(100, since / TAP_HOLD * 100).toFixed(1) + '%';
    rm.style.background = since < TAP_MIN ? '#ff5a5a' : since <= TAP_HOLD ? '#9dff7a' : '#ffffff80';
    setText(st.querySelector('#hr-rhx'), v.spamAt && v.ctx.now() - v.spamAt < 1200 ? 'TROPPO VELOCE!' : since < TAP_MIN ? 'aspetta…' : since <= TAP_HOLD ? 'TOCCA!' : '');
    let jk = me.jg.join(',');
    if (v.jlKey !== jk) { v.jlKey = jk; st.querySelector('#hr-jl').innerHTML = '<b>SALTI</b>' + OB.map((_, k) => { let g = me.jg[k]; return g == null ? '<i>—</i>' : `<i style="--ink:${HORSES_GRADES[g].ink}">${HORSES_GRADES[g].name.replace('!', '')}</i>` }).join('') }
    setText(st.querySelector('#hr-stx'), me.tired ? 'SFINITO!' : me.sprint ? 'SPRINT!' : me.ring ? 'SALTO!' : me.hay === 2 ? 'MANGIA' : '');
  }
  // Prossimo ostacolo.
  let nx = st.querySelector('#hr-next'), txt = '';
  if (mine && started && !me.arr) {
    if (me.hay < 2 && HAY - me.dist < 60 && HAY - me.dist > 0) txt = '🌾 PAGLIA tra ' + Math.ceil(HAY - me.dist) + ' m';
    else if (me.ok < OB.length && !me.ring && OB[me.ok] - me.dist < 60) txt = ['🌿', '🚧', '💧', '🪵'][jumpType(me.ok)] + ' ' + JUMP_NAMES[jumpType(me.ok)] + ' tra ' + Math.ceil(OB[me.ok] - me.dist) + ' m';
    else if (RACE_LEN - me.dist < 80) txt = '🏁 TRAGUARDO tra ' + Math.ceil(RACE_LEN - me.dist) + ' m';
  }
  setText(nx, txt); nx.classList.toggle('show', !!txt); nx.classList.toggle('hot', /tra ([0-9]|[12][0-9]) m/.test(txt));
  // Pallini sulla striscia della corsa.
  let dots = st.querySelector('#hr-dots'), dk = s.players.map(p => p.id).join(',');
  if (v.dotKey !== dk) { v.dotKey = dk; dots.innerHTML = s.players.map(p => { let ch = v.ctx.roster?.[v.r.players[p.id]?.char], src = ch?.marbleImg || ch?.img || ''; return `<i data-id="${esc(p.id)}" class="${p.id === v.ctx.uid ? 'me' : ''}" style="--ink:${v.ctx.color(p.id)}" title="${esc(pname(v, p.id))}">${esc(ch?.icon || '★')}${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</i>` }).join('') }
  for (let el of dots.children) { let p = s.players.find(q => q.id === el.dataset.id); if (p) el.style.left = (Math.min(RACE_LEN, p.dist) / RACE_LEN * 100).toFixed(2) + '%' }
  // Classifica live (aggiornata se cambia).
  let key = ord.map(p => p.id + (p.arr ? 'a' + p.place : '') + (p.hay === 2 ? 'h' : '') + (p.tired ? 't' : '')).join('|');
  if (key !== v.boardKey || now - (v.boardAt || 0) > 500) {
    v.boardKey = key; v.boardAt = now;
    st.ownerDocument && (v.panel.querySelector('#hr-board').innerHTML = ord.map((p, i) => {
      let gap = i ? Math.max(0, Math.round(ord[0].dist - p.dist)) : 0, status = p.arr ? '🏁 ' + secs((p.arr - p.over / DTS) * DT) : p.hay === 2 ? '🌾 ' + p.hayN + '/' + HAY_N : p.tired ? '😮‍💨 sfinito' : i ? '−' + gap + ' m' : 'in testa';
      return `<div class="hr-row${p.id === v.ctx.uid ? ' me' : ''}" style="--ink:${v.ctx.color(p.id)}"><i>${i + 1}°</i>${pic(v, p.id)}<span class="hr-rn">${esc(pname(v, p.id))}<small>${esc(STABLE[p.horse].n)} · ${esc(STABLE[p.horse].breed)}</small></span><b>${status}</b></div>`;
    }).join(''));
    let meEl = v.panel.querySelector('#hr-me'), ref = me || null;
    let mk = ref ? ref.horse + '|' + ref.g.join(',') : 'spect';
    if (meEl.dataset.k !== mk) {
      meEl.dataset.k = mk;
      meEl.innerHTML = ref ? `<span class="hr-horse" style="--c:${STABLE[ref.horse].coat};--m:${STABLE[ref.horse].mane}">🐎</span><div><small>IL TUO CAVALLO</small><b>${esc(STABLE[ref.horse].n)}</b><em>${esc(STABLE[ref.horse].breed)}</em></div><div class="hr-gr">${HORSES_GRADES.map((g, k) => `<span style="--ink:${g.ink}" title="${g.name}">${ref.g[k]}</span>`).join('')}</div>` : `<div><small>SPETTATORE</small><b>Guarda la corsa!</b><em>La telecamera segue chi è in testa</em></div>`;
    }
  }
}
// Cerchio del salto: il cerchio grande si stringe fino a quello fisso nel momento giusto.
function ringHud(v, me, now) {
  let el = v.stage.querySelector('#hr-ring'), R = me?.ring, show = false;
  let res = v.ringRes && now - v.ringRes.at < 1500 ? v.ringRes : null;
  if (R && R.g < 0 && playing(v)) {
    show = true;
    let tt = exactTick(v) - R.target, dim = Math.min(v.w, v.h), rT = dim * .17, r0 = Math.hypot(v.w, v.h) * .52;
    let rad = tt < 0 ? rT + (r0 - rT) * Math.pow(-tt / RING, 1.05) : Math.max(4, rT * (1 - tt / (W_LATE + 3)));
    el.style.setProperty('--rt', rT + 'px'); el.style.setProperty('--rm', rad + 'px');
    let a = Math.abs(tt), col = a <= W_PERF + .5 ? '#ffd23a' : a <= W_OTT + .5 ? '#7dff9a' : tt < 0 ? '#ffffff' : '#ff8a5a';
    el.style.setProperty('--rc', col);
    el.classList.toggle('near', a <= W_OTT + .5);
    setText(el.querySelector('.hr-ring-l'), ['🌿', '🚧', '💧', '🪵'][jumpType(R.k)] + ' SALTA!');
    el.querySelector('.hr-ring-h').style.display = (v.ringsSeen || 0) < 3 ? 'block' : 'none';
    if (v.ringOpen !== R.t0) { v.ringOpen = R.t0; v.ringsSeen = (v.ringsSeen || 0) + 1; beep(v, 520, .12, 'triangle', .2, 880) }
    // Tic sul tempo giusto (aiuta a prendere il ritmo).
    if (tt >= 0 && v.ringTic !== R.t0) { v.ringTic = R.t0; beep(v, 1320, .05, 'square', .12) }
    el.classList.remove('res');
  } else if (res) {
    show = true; el.classList.add('res'); el.style.setProperty('--rc', HORSES_GRADES[res.g].ink);
    setText(el.querySelector('.hr-ring-l'), HORSES_GRADES[res.g].name);
    let hh = el.querySelector('.hr-ring-h'); hh.style.display = 'block'; setText(hh, res.why);
    el.style.setProperty('--rm', (Math.min(v.w, v.h) * .17 * (1 + Math.min(1, (now - res.at) / 900))) + 'px');
  }
  el.classList.toggle('show', show);
  // Paglia.
  let hay = v.stage.querySelector('#hr-hay'), eat = me && me.hay === 2 && playing(v);
  hay.classList.toggle('show', !!eat);
  if (eat) { setText(hay.querySelector('#hr-hayn'), String(me.hayN)); hay.querySelector('#hr-haybar').style.width = (me.hayN / HAY_N * 100) + '%' }
}
// Spiegazione sotto l'esito: quanto presto o tardi hai toccato e cosa ottieni.
function whyOf(g, e = 0) {
  let ms = Math.round(Math.abs(e) * DT), when = e === 0 ? 'al momento giusto' : (e < 0 ? 'presto di ' : 'tardi di ') + (ms / 1000).toFixed(2).replace('.', ',') + ' s';
  return when + ' · ' + ['scatto enorme!', 'bello scatto', 'scatto leggero', 'scatto quasi nullo', 'rallenti'][g];
}
function events(v, s, me) {
  let uid = v.ctx.uid, now = v.ctx.now();
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    v.evSeen = e.n;
    if (now - (v.r.mini.startsAt + e.t * DT) > 2500) continue;
    let mine = e.id === uid && playing(v);
    if (e.k === 'grade') (v.grades ||= {})[e.id] = { g: e.g, at: now };
    if (e.k === 'grade' && mine) { v.ringRes = { g: e.g, at: now, why: whyOf(e.g, e.e) }; sfx(v, e.g <= 1 ? 'pointsClap' : e.g <= 2 ? 'select' : 'warning'); beep(v, [1046, 880, 660, 440, 220][e.g], .14, 'triangle', .22) }
    if (e.k === 'hit') (v.grades ||= {})[e.id] = { g: 4, at: now };
    if (e.k === 'hit') { if (mine) { if (!v.ringRes || now - v.ringRes.at > 1600) v.ringRes = { g: 4, at: now, why: 'Non hai toccato: il cavallo ha urtato!' }; else v.ringRes.why += ' · il cavallo ha urtato!'; sfx(v, 'lose'); v.shake = .6 } v.hits = v.hits || {}; v.hits[e.id] = now }
    if (e.k === 'spam' && mine) { v.spamAt = now; if (now - (v.spamBan || 0) > 2500) { v.spamBan = now; banner(v, '🚫 Troppo veloce!', 'Lo spam non vale: tocca a ritmo, circa 2 volte al secondo', 'bad', 1500); sfx(v, 'warning') } }
    if (e.k === 'tired' && mine) { banner(v, '😮‍💨 SFINITO!', 'Hai finito il fiato: il cavallo va al passo per 3 secondi', 'bad', 1800); sfx(v, 'warning') }
    if (e.k === 'eat' && mine) { banner(v, '🌾 Sosta paglia!', (TOUCH ? 'Tocca' : 'Premi') + ' ' + HAY_N + ' volte per finirla', 'gold', 1500); sfx(v, 'cardSlide') }
    if (e.k === 'bite' && mine) { thud(v, .18); v.bite = now }
    if (e.k === 'fed' && mine) { banner(v, e.auto ? '🐴 Finito di mangiare' : '😋 Sazio!', 'Si riparte piano piano…', 'good', 1600); sfx(v, 'select') }
    if (e.k === 'place') { if (mine) { banner(v, e.place === 1 ? '🏆 PRIMO AL TRAGUARDO!' : '🏁 Arrivato ' + e.place + '°!', '', e.place === 1 ? 'gold' : 'good', 2400); sfx(v, e.place === 1 ? 'win' : 'pointsClap') } else if (e.place === 1) { banner(v, '🏁 Vince ' + pname(v, e.id) + '!', STABLE[s.players.find(p => p.id === e.id)?.horse ?? 0].n, 'gold', 2000); sfx(v, 'pointsOvation') } }
  }
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">CORSA FINITA · IPPODROMO DELLE STELLE</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(pname(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${esc(horsesDetail(x))}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el);
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  let s = v.sim = mySim(v), me = s.players.find(p => p.id === ctx.uid), recap = m.stage === 'crownRecap';
  let ft = clamp(exactTick(v) - s.tick, 0, 1);
  if (s.end || now < m.startsAt) ft = 0;
  // Dopo un ricaricamento il tasto risultava ancora premuto: lo rilascia.
  if (v.relPending && riding(v) && !v.ptrs.size && !v.keyHeld) { v.relPending = 0; v.held = 1; up(v) }
  events(v, s, me);
  hud(v, s, me, now);
  ringHud(v, me, now);
  // Conto alla rovescia e via.
  let toGo = (m.startsAt - now) / 1000;
  if (m.stage === 'crownPlay' && toGo > 0) {
    say(v, 'intro', () => sfx(v, 'intro'));
    for (let k = 3; k >= 1; k--) if (toGo <= k && toGo > k - 1) say(v, 'c' + k, () => { banner(v, String(k), '', 'big', 700); sfx(v, 'count') });
  } else if (m.stage === 'crownPlay' && toGo > -1) say(v, 'go', () => { banner(v, '🏇 PARTITI!', playing(v) ? (TOUCH ? 'Tocca SPRINT a ritmo, ma occhio al fiato!' : 'Tocca SPAZIO a ritmo per sprintare, ma occhio al fiato!') : '', 'gold', 1700); sfx(v, 'go') });
  if (me && playing(v) && !me.arr) {
    if (me.hay < 2 && HAY - me.dist < 55 && HAY - me.dist > 0) say(v, 'hay-warn', () => { banner(v, '🌾 Sosta paglia in arrivo!', 'Preparati a toccare ' + HAY_N + ' volte', '', 1700); sfx(v, 'warning') });
    if (me.ok < OB.length && !me.ring && OB[me.ok] - me.dist < 42 && OB[me.ok] - me.dist > 12) say(v, 'ob-warn' + me.ok, () => { banner(v, '⚠️ ' + JUMP_NAMES[jumpType(me.ok)] + ' in arrivo!', me.ok === 0 ? 'Tocca quando il cerchio grande combacia con quello fisso' : 'Ostacolo ' + (me.ok + 1) + ' di ' + OB.length, '', 1500); beep(v, 660, .1, 'square', .12) });
    if (me.dist >= LOOP) say(v, 'lap2', () => banner(v, '🔔 Ultimo giro!', '', 'gold', 1400));
  }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let t = performance.now() / 1000, o = v.o, n = s.players.length;
  // Cavalli.
  s.players.forEach((p, i) => {
    let h = v.horses[i]; if (!h) return;
    let d = liveDist(v, p, ft), prevS = h.s; h.s = d;
    let sp = p.arr ? clamp((d - prevS) / Math.max(dt, 1e-3), 0, 25) : p.hay === 2 ? 0 : (p.ring ? p.ring.vl / DTS : p.v);
    if (now < m.startsAt) sp = 0;
    h.speed = lerp(h.speed, sp, Math.min(1, dt * 8));
    h.eat = p.hay === 2 ? 1 : 0;
    centerAt(d, o);
    let k = clamp(d / 30, 0, 1), off = lerp(h.lane, h.lane * .85, k);
    // Salto: arco sopra l'ostacolo (se non è sbagliato).
    let jy = 0, pitch = 0, jk = -1;
    if (p.fly && !p.arr) { let u = clamp(1 - (p.fly - ft) / FLY, 0, 1); jk = p.ok - 1; jy = Math.sin(Math.PI * u) * (h.real ? .7 : 1.4); pitch = h.real ? 0 : Math.cos(Math.PI * u) * .3; h.ju = u } else h.ju = -1;
    h.root.position.set(o.x + o.ox * off, jy, o.z + o.oz * off);
    h.root.rotation.y = Math.atan2(-o.dz, o.dx); h.root.rotation.z = lerp(h.root.rotation.z, pitch, Math.min(1, dt * 14));
    // Inciampo dopo un salto sbagliato.
    let hit = v.hits?.[p.id] && now - v.hits[p.id] < 900 ? 1 - (now - v.hits[p.id]) / 900 : 0;
    if (hit) h.root.rotation.z = -Math.sin(hit * Math.PI) * .22;
    animateHorse(h, dt, t);
    if (h.real) animateReal(v, h, dt, p);
    if (h.speed > 6 && v.dust && Math.random() < dt * 20) dust(v, h.root.position.x, h.root.position.z, o);
    if (hit > .85 && v.dust) for (let j = 0; j < 3; j++) dust(v, h.root.position.x, h.root.position.z, o);
  });
  // Mangiatoie: portate via quando il cavallo riparte.
  v.troughs?.forEach((tr, i) => { let p = s.players[i]; if (!p) return; let gone = p.hay === 3 || p.dist > HAY + 1; tr.k = lerp(tr.k, gone ? 1 : 0, Math.min(1, dt * 1.6)); tr.g.position.set(tr.x + tr.ox * tr.k * 14, -tr.k * tr.k * 1.5, tr.z + tr.oz * tr.k * 14); tr.g.visible = tr.k < .98 });
  // Porte delle gabbie e gabbie portate via.
  let open = clamp((now - m.startsAt) / 250, 0, 1);
  v.doors.forEach(q => { q.piv.rotation.y = q.s * open * 1.75 });
  let away = clamp((now - m.startsAt - 4500) / 4000, 0, 1);
  v.gate.position.z = -RC - away * away * 22; v.gate.visible = away < 1;
  // Polvere, pubblico, bandiere.
  if (v.dust) {
    let L = v.dust.list, mesh = v.dust.mesh, dm = v.dm, c = 0;
    for (let i = L.length - 1; i >= 0; i--) { let p = L[i]; p.life -= dt; if (p.life <= 0) { L.splice(i, 1); continue } p.y += dt * .25; p.s += dt * 1.4 }
    for (let p of L) { dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.s * clamp(p.life, 0, 1)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(c++, dm.matrix) }
    mesh.count = c; mesh.instanceMatrix.needsUpdate = true;
  }
  let lead = Math.max(0, ...s.players.map(p => p.dist % LOOP)), cheer = s.players.some(p => p.arr) ? 1 : now > m.startsAt && s.players.some(p => { let q = p.dist % LOOP; return q > 130 && q < 210 }) ? .9 : .2;
  v.cheer = lerp(v.cheer || 0, cheer, Math.min(1, dt * 2));
  let c = v.crowd, dm = v.dm;
  c.list.forEach((p, i) => {
    let j = Math.max(0, Math.sin(t * 7 * p.amp + p.ph)) * .35 * v.cheer;
    dm.position.set(p.x, p.y + .55 + j, p.z); dm.scale.setScalar(1); dm.rotation.set(0, 0, 0); dm.updateMatrix(); c.bodies.setMatrixAt(i, dm.matrix);
    dm.position.y += .62; dm.updateMatrix(); c.heads.setMatrixAt(i, dm.matrix);
  });
  c.bodies.instanceMatrix.needsUpdate = c.heads.instanceMatrix.needsUpdate = true;
  v.flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 2.2 + i) * .35 });
  if (v.grass) v.grass.userData.time.value = t;
  if (now - (v.toteAt || 0) > 700) { v.toteAt = now; drawTote(v, s) }
  camera(v, s, me, now, dt);
  tags(v, s);
  v.renderer.render(v.scene, v.camera);
}
function dust(v, x, z, o) {
  let L = v.dust.list; if (L.length >= 220) return;
  L.push({ x: x - o.dx * 1.2 + (Math.random() - .5), y: .12, z: z - o.dz * 1.2 + (Math.random() - .5), s: .4 + Math.random() * .4, life: .5 + Math.random() * .4 });
}
// Telecamera: panoramica (intro), gabbie (conto alla rovescia), dietro il proprio cavallo (corsa), di lato alla paglia.
function camera(v, s, me, now, dt) {
  let cam = v.camera, o = v.o, m = v.r.mini, want = v.camWant ||= { p: new v.T.Vector3(), l: new v.T.Vector3() }, snap = false, t = now / 1000;
  let wide = v.w / v.h < 1 ? 1.45 : v.w / v.h < 1.3 ? 1.15 : 1, phase;
  let focusId = me && playing(v) ? me.id : (rank(s)[0]?.id), fi = s.players.findIndex(p => p.id === focusId), F = s.players[fi], h = v.horses[fi];
  if (now < m.startsAt - 3300) {
    phase = 'intro'; let a = .6 + (now - m.tourAt) / 1000 * .1;
    want.p.set(Math.cos(a) * 84, 30, Math.sin(a) * 60 + 8); want.l.set(0, 0, 2);
  } else if (now < m.startsAt + 600 || !F || !h) {
    phase = 'gate'; let sway = Math.sin(t * .3) * 1.2;
    want.p.set(X0 + 9 * wide + sway, 3.6 * wide, -RC + 7.5 * wide); want.l.set(X0 - 2, 1.4, -RC);
  } else if (F.hay === 2 || F.hay === 1 && F.v < 3) {
    // Di fronte, un po' dall'alto: si vedono i musi nelle mangiatoie.
    phase = 'hay'; let p = h.root.position; centerAt(h.s, o);
    want.p.set(p.x + o.dx * 7 * wide - o.ox * 2.4, 3.6 + wide * .8, p.z + o.dz * 7 * wide - o.oz * 2.4); want.l.set(p.x + o.dx * 1.6, .9, p.z + o.dz * 1.6);
  } else if (F.arr && now > m.startsAt + F.arr * DT + 1500) {
    phase = 'end'; let p = h.root.position, a = t * .2; centerAt(h.s, o);
    want.p.set(p.x - o.ox * 9 - o.dx * 4 + Math.cos(a) * 2, 3.8, p.z - o.oz * 9 - o.dz * 4 + Math.sin(a) * 2); want.l.set(p.x + o.dx * 1.5, 1.5, p.z + o.dz * 1.5);
  } else {
    // Dietro e un po' di lato al proprio cavallo, guardando avanti lungo la pista.
    phase = 'run'; let d = h.s, ring = F.ring && playing(v) ? 1 : 0, back = (9.5 - ring * 2) * wide, lat = h.lane;
    centerAt(d - back, o); let ox = o.ox, oz = o.oz;
    want.p.set(o.x + ox * (lat * .7 - 2.2), (3.7 - ring * .6) * wide, o.z + oz * (lat * .7 - 2.2));
    centerAt(d + 6, o); want.l.set(o.x + o.ox * lat * .6, 1.2 + (h.root.position.y || 0) * .4, o.z + o.oz * lat * .6);
  }
  if (v.camPhase !== phase) { if (phase === 'gate' && v.camPhase === 'intro' || !v.camPhase) snap = true; v.camPhase = phase }
  if (v.dbgCam) { let q = v.dbgCam(v); want.p.copy(q.p); want.l.copy(q.l); snap = true }
  if (!v.camInit || snap) { v.camInit = true; v.camP = want.p.clone(); v.camL = want.l.clone() }
  let k = Math.min(1, dt * (phase === 'run' ? 5 : 2));
  v.camP.lerp(want.p, k); v.camL.lerp(want.l, Math.min(1, k * 1.4));
  cam.position.copy(v.camP);
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .5; cam.position.y += (Math.random() - .5) * v.shake * .4 }
  cam.lookAt(v.camL);
  let fov = phase === 'run' && F ? 52 + clamp((F.v - V_RUN) * 1.6, -4, 12) : 42;
  if (Math.abs(cam.fov - fov) > .05) { cam.fov = lerp(cam.fov, fov, Math.min(1, dt * 3)); cam.updateProjectionMatrix() }
  // L'ombra segue la scena inquadrata.
  v.sun.position.set(v.camL.x + 30, 50, v.camL.z + 25); v.sun.target.position.copy(v.camL); v.sun.target.updateMatrixWorld();
}
function tags(v, s) {
  let vec = v.tmpV ||= new v.T.Vector3(), me = v.ctx.uid;
  s.players.forEach((p, i) => {
    let h = v.horses[i], tg = v.tags[i]; if (!h || !tg) return;
    vec.copy(h.root.position); vec.y += 3.3; vec.project(v.camera);
    let vis = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1 && !(p.id === me && v.camPhase === 'run');
    tg.el.style.opacity = vis ? 1 : 0;
    if (vis) tg.el.style.transform = `translate(${(vec.x * .5 + .5) * v.w}px,${(-vec.y * .5 + .5) * v.h}px) translate(-50%,-100%)`;
    let gr = v.grades?.[p.id], gs = gr && v.ctx.now() - gr.at < 1800 ? gr.g : -1;
    let key = p.id + '|' + (p.arr ? p.place : '') + (p.hay === 2 ? 'h' : '') + '|' + gs;
    if (key !== tg.key) {
      tg.key = key;
      tg.el.style.setProperty('--ink', v.ctx.color(p.id)); tg.el.classList.toggle('mine', p.id === me);
      tg.el.innerHTML = pic(v, p.id) + `<span class="hr-tn">${p.arr ? ['🥇', '🥈', '🥉'][p.place - 1] || p.place + '°' : ''}${esc(pname(v, p.id))}${p.hay === 2 ? ' 🌾' : ''}</span>${gs >= 0 ? `<em class="hr-tg" style="--g:${HORSES_GRADES[gs].ink}">${HORSES_GRADES[gs].name.replace('!', '')}</em>` : ''}`;
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Scena 3D
// ---------------------------------------------------------------------------------------------
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const contrast = hex => { let c = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0, l = (.299 * (c >> 16 & 255) + .587 * (c >> 8 & 255) + .114 * (c & 255)) / 255; return l > .62 ? '#1a1a2a' : '#ffffff' };
const safeColor = c => /^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? String(c).slice(0, 7) : '#ffd23a';
const prng = rng;
function canvasTex(T, w, h, draw, repeat = null) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; let g = c.getContext('2d'); draw(g, w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]) }
  t.userData.canvas = c; return t;
}
function textures(T) {
  let R = prng(11), tx = {};
  // Sabbia battuta della pista, con le righe lasciate dall'erpice.
  tx.dirt = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#b8875a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { let k = R(); g.fillStyle = k < .5 ? 'rgba(120,80,45,.25)' : k < .85 ? 'rgba(220,180,130,.22)' : 'rgba(90,60,35,.3)'; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3) }
    g.globalAlpha = .08; for (let y = 0; y < h; y += 6) { g.fillStyle = y % 12 ? '#fff' : '#5a3a1a'; g.fillRect(0, y, w, 2) } g.globalAlpha = 1;
  }, [1, 1]);
  tx.grass = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#5f9e3c'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) { g.fillStyle = (x / 64) % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,40,0,.06)'; g.fillRect(x, 0, 64, h) }
    for (let i = 0; i < 7000; i++) { g.fillStyle = R() < .5 ? 'rgba(40,90,20,.3)' : 'rgba(170,220,110,.25)'; g.fillRect(R() * w, R() * h, 1 + R() * 2, 2 + R() * 4) }
  }, [1, 1]);
  tx.check = canvasTex(T, 256, 64, (g, w, h) => { for (let y = 0; y < 4; y++)for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16) } });
  tx.glow = canvasTex(T, 128, 128, (g) => { let gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128) });
  tx.banner = canvasTex(T, 2048, 160, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1f5a2e'); gr.addColorStop(1, '#0d2a16'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2d48a'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    g.font = '900 96px system-ui,Segoe UI,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9a6'; g.fillText('★  IPPODROMO DELLE STELLE  ★', w / 2, h / 2 + 4);
  });
  return tx;
}
// Telo sotto la sella con il numero del cavallo.
function clothTex(T, n, a, b) {
  return canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.font = '900 78px system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = b; g.strokeText(String(n), w / 2, h / 2 + 4); g.fillStyle = '#fff'; g.fillText(String(n), w / 2, h / 2 + 4) });
}
// Casacca del fantino: colori della scuderia con disegni diversi (cerchi, rombi, stella, bretelle, quarti, pois).
function silkTex(T, i, a, b) {
  return canvasTex(T, 128, 128, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b;
    let k = i % 6;
    if (k === 0) for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 14);
    else if (k === 1) for (let x = -64; x < w + 64; x += 40) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 20, h / 2 - 26); g.lineTo(x + 40, h / 2); g.lineTo(x + 20, h / 2 + 26); g.fill() }
    else if (k === 2) { g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2) }
    else if (k === 3) for (let y = 12; y < h; y += 28) for (let x = 12; x < w; x += 28) { g.beginPath(); g.arc(x + (y / 28 % 2) * 14, y, 7, 0, 7); g.fill() }
    else if (k === 4) { g.fillRect(w * .2, 0, w * .12, h); g.fillRect(w * .68, 0, w * .12, h) }
    else { g.translate(w / 2, h / 2); g.beginPath(); for (let j = 0; j < 10; j++) { let r = j % 2 ? 16 : 40, t = j * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(t) * r, Math.sin(t) * r) } g.fill() }
  });
}
// Tabellone delle quote dietro il rettilineo opposto.

// Tabellone: classifica in diretta dietro il rettilineo opposto.
function drawTote(v, s) {
  let t = v.tote; if (!t) return;
  let g = t.userData.canvas.getContext('2d'), w = t.userData.canvas.width, h = t.userData.canvas.height, ord = rank(s).slice(0, 8);
  let key = ord.map(p => p.id + (p.arr ? p.place : '')).join('|') + (s.players.some(p => p.dist >= LOOP) ? 'L2' : '');
  if (key === v.toteKey) return; v.toteKey = key;
  g.fillStyle = '#081a10'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2d48a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '900 44px system-ui,Arial'; g.fillStyle = '#ffe07a';
  g.fillText('★ CLASSIFICA LIVE · ' + (s.players.some(p => p.dist >= LOOP) ? 'ULTIMO GIRO' : 'GIRO 1 DI 2') + ' ★', w / 2, 42);
  ord.forEach((p, i) => {
    let col = i < 4 ? 0 : 1, row = i % 4, x = 34 + col * w / 2, y = 102 + row * 58;
    g.fillStyle = safeColor(v.ctx.color(p.id)); g.fillRect(x, y - 24, 48, 48);
    g.fillStyle = contrast(safeColor(v.ctx.color(p.id))); g.font = '900 34px system-ui,Arial'; g.textAlign = 'center'; g.fillText(i + 1, x + 24, y + 2);
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '800 30px system-ui,Arial'; g.fillText(String(pname(v, p.id)).toUpperCase().slice(0, 13), x + 62, y);
    g.textAlign = 'right'; g.fillStyle = '#7dff9a'; g.font = '800 24px system-ui,Arial'; g.fillText(p.arr ? '🏁' : STABLE[p.horse].n.toUpperCase().slice(0, 10), x + w / 2 - 60, y);
  });
  t.needsUpdate = true;
}
function build(v, T) {
  let stage = v.stage; v.n = ids(v.r).length;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#9fd4ff'); scene.fog = new T.Fog('#cfe8ff', 120, 300);
  scene.userData.spFxOutline = .35;
  v.camera = new T.PerspectiveCamera(40, 1, .3, 600);
  let tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .75, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  // Luce del pomeriggio.
  v.hemi = new T.HemisphereLight('#dff0ff', '#4a6a2a', 1.1); scene.add(v.hemi);
  let sun = v.sun = new T.DirectionalLight('#fff1d8', 2.2); sun.position.set(30, 50, 25); sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 140; sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  // Prato e pista.
  let ground = add(new T.PlaneGeometry(600, 600), M({ map: tx.grass.clone() }), 0, -.02, 0, scene, false); ground.rotation.x = -Math.PI / 2; ground.material.map.needsUpdate = true; ground.material.map.repeat.set(60, 60);
  const stadium = (r, hole = false) => { let s = hole ? new T.Path() : new T.Shape(); s.moveTo(S2, -r); s.lineTo(-S2, -r); s.absarc(-S2, 0, r, -Math.PI / 2, -Math.PI * 1.5, true); s.lineTo(S2, r); s.absarc(S2, 0, r, Math.PI / 2, -Math.PI / 2, true); return s };
  let ring = stadium(RC + HW + .6); ring.holes.push(stadium(RC - HW - .6, true));
  let dirtTex = tx.dirt; dirtTex.repeat.set(.12, .12);
  let track = add(new T.ShapeGeometry(ring, 48), M({ map: dirtTex, roughness: .95 }), 0, .02, 0, scene, false); track.rotation.x = -Math.PI / 2; track.receiveShadow = true;
  // La pista è simmetrica: la forma nel piano XY, girata sul terreno, resta uguale.
  // Steccati bianchi interno ed esterno.
  let railMat = M({ color: '#ffffff', roughness: .4 }), postGeo = new T.CylinderGeometry(.07, .07, 1.1, 6), pts = [], o = {};
  for (let side of [-1, 1]) {
    let off = side * (HW + .4), list = [];
    for (let k = 0; k < 360; k++) { centerAt(k / 360 * LOOP, o); list.push(new T.Vector3(o.x + o.ox * off, 1.1, o.z + o.oz * off)) }
    let tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(list, true), 360, .09, 6, true), railMat); tube.castShadow = true; scene.add(tube);
    for (let k = 0; k < LOOP; k += 2.6) { centerAt(k, o); pts.push([o.x + o.ox * off, o.z + o.oz * off]) }
  }
  let posts = new T.InstancedMesh(postGeo, railMat, pts.length), dm = new T.Object3D();
  pts.forEach(([x, z], i) => { dm.position.set(x, .55, z); dm.updateMatrix(); posts.setMatrixAt(i, dm.matrix) }); posts.castShadow = true; scene.add(posts);
  // Traguardo: riga bianca e arco a scacchi.
  let line = add(new T.PlaneGeometry(.5, HW * 2 + 1), new T.MeshBasicMaterial({ color: '#ffffff' }), XF, .04, RC, scene, false); line.rotation.x = -Math.PI / 2;
  let poleMat = M({ color: '#f4f4f4', roughness: .35, metalness: .2 });
  // Palo del traguardo sul lato della tribuna (dal prato non copre la corsa), col disco rosso e la bandiera a scacchi.
  add(new T.CylinderGeometry(.22, .26, 7.2, 12), poleMat, XF, 3.6, RC + HW + 1);
  let chk = add(new T.BoxGeometry(.12, 2, 3.2), M({ map: tx.check, roughness: .5 }), XF, 6.2, RC + HW + 2.7); chk.material.map.wrapS = T.RepeatWrapping; chk.material.map.repeat.set(1, 1);
  let disk = add(new T.CylinderGeometry(.8, .8, .14, 24), M({ color: '#ff3b3b', roughness: .4 }), XF, 7.6, RC + HW + 1); disk.rotation.z = Math.PI / 2;
  add(new T.CylinderGeometry(.5, .5, .16, 24), M({ color: '#ffffff', roughness: .4 }), XF, 7.6, RC + HW + 1).rotation.z = Math.PI / 2;
  let fpost = add(new T.CylinderGeometry(.12, .12, 1.6, 8), poleMat, XF, .8, RC - HW - .6);
  // Gabbie di partenza sul rettilineo opposto (una per concorrente), portate via dopo il via.
  let N = v.n, lw = N > 1 ? Math.min(2, 10.6 / (N - 1)) : 2, z0 = -laneOff(0, N) + lw / 2, span = N * lw;
  let gate = v.gate = new T.Group(); gate.position.set(X0, 0, -RC); scene.add(gate);
  let gMat = M({ color: '#2f8f4e', roughness: .45, metalness: .3 }), gWhite = M({ color: '#f6f6f6', roughness: .4 }), gBar = M({ color: '#d9d9d9', metalness: .6, roughness: .3 });
  for (let k = 0; k <= N; k++) { let z = z0 - k * lw; add(new T.BoxGeometry(3, 1.1, .08), gWhite, 0, 1.15, z, gate); for (let x of [-1.45, 1.45]) add(new T.BoxGeometry(.14, 3, .14), gMat, x, 1.5, z, gate); add(new T.BoxGeometry(3.1, .16, .16), gMat, 0, 3.05, z, gate) }
  for (let x of [-1.45, 1.45]) add(new T.BoxGeometry(.22, .22, span + .8), gMat, x, 3.05, z0 - span / 2, gate);
  for (let s of [-1, 1]) add(new T.BoxGeometry(.6, 3.8, .6), gMat, 0, 1.9, z0 - span / 2 + s * (span / 2 + .5), gate);
  for (let s of [-1, 1]) for (let x of [-1.2, 1.2]) { let w = add(new T.CylinderGeometry(.35, .35, .25, 14), M({ color: '#1a1a1a', roughness: .8 }), x, .35, z0 - span / 2 + s * (span / 2 + .9), gate); w.rotation.x = Math.PI / 2 }
  v.doors = [];
  for (let k = 0; k < N; k++) {
    let zc = -laneOff(k, N), hw = lw / 2 - .05;
    for (let s of [-1, 1]) { let piv = new T.Group(); piv.position.set(-1.5, 0, zc + s * hw); gate.add(piv); for (let y of [.75, 1.25, 1.75]) add(new T.BoxGeometry(.07, .09, hw), gBar, 0, y, -s * hw / 2, piv); add(new T.BoxGeometry(.08, 1.3, .07), gBar, 0, 1.25, -s * (hw - .04), piv); v.doors.push({ piv, s }) }
    for (let y of [.9, 1.5]) add(new T.BoxGeometry(.07, .09, lw - .1), gBar, 1.5, y, zc, gate);
  }
  // Tribuna lungo il rettilineo d'arrivo, con il pubblico.
  let standZ = RC + HW + 4.5, conc = M({ color: '#e9e2d6', roughness: .85 }), seatMat = M({ color: '#b23a3a', roughness: .6 });
  v.crowd = { list: [] };
  for (let k = 0; k < 7; k++) add(new T.BoxGeometry(84, 1 + k * 1.05, 2.3), k % 2 ? conc : M({ color: '#d8d0c2', roughness: .85 }), 3, (1 + k * 1.05) / 2, standZ + k * 2.3);
  add(new T.BoxGeometry(84, 10, 1), conc, 3, 5, standZ + 7 * 2.3);
  let roof = add(new T.BoxGeometry(88, .5, 19), M({ color: '#ffffff', roughness: .5 }), 3, 13.2, standZ + 7.5); roof.rotation.x = -.06;
  add(new T.PlaneGeometry(88, 2.6), new T.MeshBasicMaterial({ map: tx.banner }), 3, 12, standZ - 1.95, scene, false);
  for (let x = -38; x <= 44; x += 12) add(new T.CylinderGeometry(.25, .25, 13, 10), M({ color: '#f4f4f4' }), x, 6.5, standZ - 1.6);
  v.flags = [];
  for (let x = -36; x <= 42; x += 7) { let f = add(new T.PlaneGeometry(1.8, 1.1), M({ color: ['#ff4d6d', '#ffd23a', '#4fb8ff', '#2fcf74', '#8a4dff', '#ff7a2e'][Math.abs(x) % 6], side: T.DoubleSide, roughness: .7 }), x + .9, 14.9, standZ - 1.5, scene, false); add(new T.CylinderGeometry(.04, .04, 2, 6), poleMat, x, 14.4, standZ - 1.5, scene, false); v.flags.push(f) }
  let R = prng(5), per = MOBILE ? 28 : 52, cnt = per * 7;
  let bodies = new T.InstancedMesh(new T.CapsuleGeometry(.32, .45, 3, 8), M({ color: '#ffffff', roughness: .8 }), cnt), heads = new T.InstancedMesh(new T.SphereGeometry(.24, 10, 8), M({ color: '#ffffff', roughness: .7 }), cnt), col = new T.Color();
  let shirts = ['#ff4d6d', '#ffd23a', '#4fb8ff', '#2fcf74', '#ffffff', '#8a4dff', '#ff7a2e', '#ff9ad5', '#3a5bff', '#f2f2f2'], skins = ['#ffd6b3', '#e8b48a', '#c68a5a', '#8a5a3a', '#f3c9a0'];
  let n = 0;
  for (let k = 0; k < 7; k++) for (let i = 0; i < per; i++) {
    if (R() < .12) continue;
    let x = -38 + (i + R() * .6) * 82 / per, y = 1 + k * 1.05, z = standZ + k * 2.3 - .2;
    v.crowd.list.push({ x, y, z, ph: R() * 6.28, amp: .6 + R() * .6 });
    bodies.setColorAt(n, col.set(shirts[Math.floor(R() * shirts.length)])); heads.setColorAt(n, col.set(skins[Math.floor(R() * skins.length)])); n++;
  }
  bodies.count = heads.count = n; bodies.castShadow = heads.castShadow = false; scene.add(bodies, heads); v.crowd.bodies = bodies; v.crowd.heads = heads;
  // Tabellone delle quote.
  v.tote = canvasTex(T, 1024, 330, () => { });
  let toteZ = -RC - HW - 9;
  add(new T.BoxGeometry(27, 9.6, .6), M({ color: '#123a20', roughness: .5 }), 0, 7.4, toteZ - .35);
  add(new T.PlaneGeometry(26, 8.4), new T.MeshBasicMaterial({ map: v.tote, toneMapped: false }), 0, 7.4, toteZ, scene, false);
  for (let s of [-1, 1]) add(new T.BoxGeometry(.7, 3.2, .7), M({ color: '#123a20' }), s * 10, 1.6, toteZ - .4);
  // Laghetto e aiuole al centro.
  let pond = add(new T.CircleGeometry(7, 40), M({ color: '#3a8fd0', roughness: .1, metalness: .3 }), -12, .03, 0, scene, false); pond.rotation.x = -Math.PI / 2; pond.scale.set(1.6, 1, 1);
  let fl = new T.InstancedMesh(new T.SphereGeometry(.28, 7, 5), M({ color: '#ffffff', roughness: .6 }), 260), fc = ['#ff4d6d', '#ffd23a', '#ffffff', '#ff9ad5', '#8a4dff'];
  for (let i = 0; i < 260; i++) { let a = R() * 6.28, rr = 3 + R() * 2.5, bx = i < 130 ? 12 : 26, bz = i < 130 ? 4 : -6; dm.position.set(bx + Math.cos(a) * rr * 1.6, .2, bz + Math.sin(a) * rr * .7); dm.scale.setScalar(.7 + R() * .6); dm.updateMatrix(); fl.setMatrixAt(i, dm.matrix); fl.setColorAt(i, col.set(fc[i % fc.length])) }
  scene.add(fl);
  // Ostacoli e mangiatoie.
  buildJumps(v, T, M, add); buildHay(v, T, M, add);
  // Cavalli: uno per concorrente, con la razza assegnata.
  for (let i = 0; i < N; i++) v.horses.push(makeHorse(v, T, i));
  // Etichette sopra i cavalli.
  let labels = stage.querySelector('#hr-labels');
  v.tags = v.horses.map(() => { let el = document.createElement('div'); el.className = 'hr-tag'; labels.append(el); return { el, key: '' } });
  // Polvere sollevata dagli zoccoli.
  v.dust = { list: [], mesh: new T.InstancedMesh(new T.SphereGeometry(.22, 6, 5), new T.MeshBasicMaterial({ color: '#c9a27a', transparent: true, opacity: .28, depthWrite: false }), 220) };
  v.dust.mesh.count = 0; v.dust.mesh.frustumCulled = false; scene.add(v.dust.mesh);
  v.dm = dm; v.col = col; v.o = {};
  dressField(v);
  resize(v); v.ready = true;
  loadRealHorses(v, T).catch(e => console.warn('Ippodromo: cavalli 3D veri non caricati, restano quelli semplici', e));
  import('./three-assets.js?v=3').then(X => { if (view === v) decorate(v, T, X) }).catch(e => console.warn('Ippodromo: dettagli 3D non caricati', e));
}
// Alberi veri (KayKit, CC0), luce HDR e erba al vento attorno alla pista.
function decorate(v, T, X) {
  let scene = v.scene, R = prng(77);
  X.loadEnvironment(T, v.renderer, './models/env-park.hdr').then(e => { if (view !== v) return; scene.environment = e; scene.environmentIntensity = .45; v.hemi.intensity = .75 }).catch(() => { });
  const inInfield = (x, z, m = 0) => { let dx = Math.max(0, Math.abs(x) - S2); return Math.hypot(dx, z) < RC - HW - 1.5 - m };
  let grass = X.makeGrass(T, { count: MOBILE ? 1500 : 7000, rMin: 0, rMax: 60, ok: (x, z) => inInfield(x, z) && Math.hypot((x + 12) / 1.6, z) > 7.5 && !(Math.abs(x) < 15 && Math.abs(z) < 3), seed: 4, height: .45, blades: MOBILE ? 3 : 5 });
  scene.add(grass); v.grass = grass;
  X.loadKit('./models/farm-kit.glb').then(kit => {
    if (view !== v) return;
    let lists = {}, put = (name, x, z, s) => (lists[name] ||= []).push({ x, z, s, ry: R() * 6.28 });
    for (let i = 0; i < (MOBILE ? 40 : 80); i++) {
      let a = R() * 6.28, rr = 80 + R() * 60, x = Math.cos(a) * rr * 1.25, z = Math.sin(a) * rr * .8;
      if (z > RC + HW && z < RC + HW + 30 && Math.abs(x) < 55) continue;
      put(['tree_single_A', 'tree_single_B', 'trees_B_medium'][i % 3], x, z, 7 + R() * 4);
    }
    put('watertower', 60, -55, 7); put('barrel', X0 + 4, -RC - HW - 3, 4); put('barrel', X0 + 5.2, -RC - HW - 3.4, 4); put('crate_A_small', X0 + 6.5, -RC - HW - 2.6, 4);
    for (let [name, list] of Object.entries(lists)) { let mdl = kit.get(name); if (mdl) scene.add(X.scatterModel(T, mdl, list)) }
  }).catch(e => console.warn('Ippodromo: alberi non caricati', e));
}


// Ostacoli: siepe, staccionata, fosso d'acqua con siepe bassa, tronchi. Cartelli di avviso 25 m prima.
function buildJumps(v, T, M, add) {
  let scene = v.scene, o = {}, R = rng(31), W = HW * 2 + .6;
  let white = M({ color: '#f6f6f6', roughness: .45 }), red = M({ color: '#e0342c', roughness: .45 }), wood = M({ color: '#7a4e2a', roughness: .8 }), bark = M({ color: '#5a3a1e', roughness: .9 }), ring = M({ color: '#c89a62', roughness: .8 });
  let hedgeTex = canvasTex(T, 256, 128, (g, w, h) => { g.fillStyle = '#2f6a22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { let k = R(); g.fillStyle = k < .4 ? 'rgba(20,60,10,.6)' : k < .8 ? 'rgba(90,150,50,.55)' : 'rgba(150,200,90,.5)'; g.fillRect(R() * w, R() * h, 2 + R() * 4, 2 + R() * 4) } }, [6, 1]);
  let hedge = M({ map: hedgeTex, roughness: .95 }), stripe = canvasTex(T, 256, 16, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? '#e0342c' : '#ffffff'; g.fillRect(x, 0, 32, h) } }, [4, 1]);
  let poleM = M({ map: stripe, roughness: .4 }), water = new T.MeshStandardMaterial({ color: '#3a9ad8', roughness: .08, metalness: .2, transparent: true, opacity: .9 });
  let tuft = new T.IcosahedronGeometry(.2, 1), leafM = M({ color: '#3f7f2a', roughness: .9 });
  v.jumps = [];
  JUMP_AT.forEach((s, k) => {
    centerAt(s, o);
    let g = new T.Group(); g.position.set(o.x, 0, o.z); g.rotation.y = Math.atan2(-o.dz, o.dx); scene.add(g);
    if (k === 0 || k === 2) {
      // Siepe: corpo di rami fitti, ciuffi sopra e asse bianca davanti.
      let hh = k === 0 ? 1.05 : .7;
      add(new T.BoxGeometry(.9, hh, W), hedge, 0, hh / 2, 0, g);
      let tufts = new T.InstancedMesh(tuft, leafM, 180), dm = new T.Object3D(), col = new T.Color();
      for (let i = 0; i < 180; i++) { tufts.setColorAt(i, col.setHSL(.27 + R() * .05, .5, .2 + R() * .12)); dm.position.set((R() - .5) * .75, hh - .02 + R() * .1, (R() - .5) * (W - .2)); dm.rotation.set(R() * 3, R() * 3, R() * 3); dm.scale.set(1 + R() * .5, .6 + R() * .4, 1 + R() * .5); dm.updateMatrix(); tufts.setMatrixAt(i, dm.matrix) }
      tufts.castShadow = true; g.add(tufts);
      add(new T.BoxGeometry(.06, .32, W), white, -.5, .16, 0, g);
      if (k === 2) { let w = add(new T.PlaneGeometry(2.4, W), water, 1.85, .03, 0, g, false); w.rotation.x = -Math.PI / 2; add(new T.BoxGeometry(2.6, .06, W + .2), M({ color: '#5a4a32', roughness: .9 }), 1.85, .0, 0, g, false) }
    } else if (k === 1) {
      // Staccionata: tre barriere a strisce sui ritti.
      for (let y of [.45, .75, 1.05]) { let p = add(new T.CylinderGeometry(.07, .07, W, 10), poleM, 0, y, 0, g); p.rotation.x = Math.PI / 2 }
      let gp = add(new T.CylinderGeometry(.1, .1, W, 10), white, -.55, .1, 0, g); gp.rotation.x = Math.PI / 2;
      for (let z = -W / 2; z <= W / 2 + .01; z += W / 4) add(new T.BoxGeometry(.14, 1.3, .14), white, 0, .65, z, g);
    } else {
      // Tronchi accatastati.
      for (let [y, x] of [[.28, -.25], [.28, .25], [.74, 0]]) { let c = add(new T.CylinderGeometry(.28, .3, W, 14), bark, x, y, 0, g); c.rotation.x = Math.PI / 2; for (let sd of [-1, 1]) { let e = add(new T.CircleGeometry(.27, 14), ring, x, y, sd * W / 2 + sd * .01, g, false); e.rotation.y = sd < 0 ? Math.PI : 0 } }
    }
    // Ali bianche con le bandierine (rossa a destra, bianca a sinistra).
    for (let sd of [-1, 1]) {
      let wing = new T.Group(); wing.position.set(0, 0, sd * (W / 2 + .35)); g.add(wing);
      add(new T.BoxGeometry(.12, 1.7, .12), white, 0, .85, 0, wing); add(new T.BoxGeometry(.12, 1.2, .12), white, 0, .6, sd * 1.3, wing);
      for (let y of [.5, .95]) { let b = add(new T.BoxGeometry(.06, .1, 1.4), white, 0, y + .05, sd * .65, wing); b.rotation.x = sd * .3 }
      let f = add(new T.PlaneGeometry(.5, .32), sd > 0 ? red : white, .26, 1.55, 0, wing, false); f.material = f.material.clone(); f.material.side = T.DoubleSide;
    }
    // Cartello di avviso.
    centerAt(s - 25, o);
    let sign = canvasTex(T, 256, 160, (c, w, h) => { c.fillStyle = '#ffd23a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#111'; c.font = '900 64px system-ui,Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⚠ ' + (k === 1 ? '🚧' : k === 3 ? '🪵' : k === 2 ? '💧' : '🌿'), w / 2, 60); c.font = '900 30px system-ui,Arial'; c.fillText(JUMP_NAMES[k], w / 2, 124) });
    let sg = new T.Group(); sg.position.set(o.x + o.ox * (HW + 1.6), 0, o.z + o.oz * (HW + 1.6)); sg.rotation.y = Math.atan2(-o.dz, o.dx) - Math.PI / 2; scene.add(sg);
    add(new T.BoxGeometry(.12, 2.4, .12), white, 0, 1.2, 0, sg); add(new T.PlaneGeometry(1.6, 1), new T.MeshStandardMaterial({ map: sign, roughness: .6, side: T.DoubleSide }), 0, 2.2, .08, sg, false);
    v.jumps.push(g);
  });
}
// Mangiatoie con la paglia (una per corsia) e grosse balle rotonde ai lati.
function buildHay(v, T, M, add) {
  let scene = v.scene, o = {}, R = rng(57), N = v.n;
  let hayTex = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#d8b04a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1800; i++) { g.strokeStyle = ['#f0d070', '#b88a2a', '#e8c860', '#9a7020'][i % 4]; g.lineWidth = 1 + R() * 1.5; let x = R() * w, y = R() * h, a = R() * 6.28, l = 8 + R() * 20; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() } }, [2, 2]);
  let hayM = M({ map: hayTex, roughness: 1 }), wood = M({ color: '#8a5a32', roughness: .8 }), dark = M({ color: '#5a3a1e', roughness: .85 });
  v.troughs = [];
  for (let i = 0; i < N; i++) {
    let off = laneOff(i, N); centerAt(HAY + 1.9, o);
    let g = new T.Group(), x = o.x + o.ox * off, z = o.z + o.oz * off; g.position.set(x, 0, z); g.rotation.y = Math.atan2(-o.dz, o.dx); scene.add(g);
    let wdt = Math.min(1.5, (N > 1 ? 10.6 / (N - 1) : 2) - .25);
    add(new T.BoxGeometry(.8, .1, wdt), wood, 0, .05, 0, g); for (let sd of [-1, 1]) add(new T.BoxGeometry(.08, .3, wdt), dark, sd * .38, .15, 0, g);
    for (let sd of [-1, 1]) add(new T.BoxGeometry(.8, .3, .08), dark, 0, .15, sd * wdt / 2, g);
    let heap = add(new T.SphereGeometry(.5, 14, 10), hayM, 0, .22, 0, g); heap.scale.set(.72, .42, wdt * .9);
    v.troughs.push({ g, x, z, ox: o.ox, oz: o.oz, k: 0 });
  }
  // Balle rotonde e un cartello "SOSTA PAGLIA".
  let bale = new T.CylinderGeometry(.9, .9, 1.2, 20);
  for (let k = 0; k < 6; k++) { centerAt(HAY - 12 + k * 5, o); let side = k % 2 ? 1 : -1, d = side > 0 ? HW + 2.4 : -(HW + 2.4); let b = add(bale, hayM, o.x + o.ox * d, .9, o.z + o.oz * d); b.rotation.z = Math.PI / 2; b.rotation.y = R() * 3 }
  centerAt(HAY - 30, o);
  let sign = canvasTex(T, 256, 160, (c, w, h) => { c.fillStyle = '#ffe9a6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7a4e2a'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#5a3a1e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 60px system-ui,Arial'; c.fillText('🌾', w / 2, 58); c.font = '900 28px system-ui,Arial'; c.fillText('SOSTA PAGLIA', w / 2, 122) });
  let sg = new T.Group(); sg.position.set(o.x - o.ox * (HW + 1.6), 0, o.z - o.oz * (HW + 1.6)); sg.rotation.y = Math.atan2(-o.dz, o.dx) - Math.PI / 2; scene.add(sg);
  add(new T.BoxGeometry(.12, 2.4, .12), wood, 0, 1.2, 0, sg); add(new T.PlaneGeometry(1.6, 1), new T.MeshStandardMaterial({ map: sign, roughness: .6, side: T.DoubleSide }), 0, 2.2, -.08, sg, false);
}
// Cavallo con fantino, a forme semplici ma con le articolazioni vere per il galoppo.
function makeHorse(v, T, i) {
  let scene = v.scene, root = new T.Group(); scene.add(root);
  let coat = new T.MeshStandardMaterial({ color: '#7a4a2a', roughness: .5 }), dark = new T.MeshStandardMaterial({ color: '#2a1a10', roughness: .6 }), mane = new T.MeshStandardMaterial({ color: '#1a120c', roughness: .8 });
  let silkA = new T.MeshStandardMaterial({ color: '#ffd23a', roughness: .45 }), silkB = new T.MeshStandardMaterial({ color: '#222', roughness: .45 }), hoof = new T.MeshStandardMaterial({ color: '#1c1714', roughness: .5 });
  let cloth = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .7 }), leather = new T.MeshStandardMaterial({ color: '#3a2414', roughness: .45 }), white = new T.MeshStandardMaterial({ color: '#f4f4f4', roughness: .6 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .6 }), black = new T.MeshStandardMaterial({ color: '#111', roughness: .3 });
  const part = (geo, mat, x, y, z, parent, rx = 0, ry = 0, rz = 0) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o };
  let body = new T.Group(); root.add(body);
  // Il cavallo guarda verso +x.
  let trunk = part(new T.CapsuleGeometry(.44, 1.15, 6, 14), coat, 0, 1.38, 0, body, 0, 0, Math.PI / 2); trunk.scale.set(1, 1, .82);
  part(new T.SphereGeometry(.5, 14, 12), coat, .66, 1.42, 0, body).scale.set(1, 1.02, .8);
  part(new T.SphereGeometry(.52, 14, 12), coat, -.68, 1.44, 0, body).scale.set(1, 1, .86);
  let neck = new T.Group(); neck.position.set(.9, 1.6, 0); body.add(neck);
  part(new T.CylinderGeometry(.2, .32, 1.05, 12), coat, .26, .38, 0, neck, 0, 0, -.62).scale.set(1, 1, .8);
  part(new T.BoxGeometry(.7, .14, .1), mane, .18, .62, 0, neck, 0, 0, -.62 + Math.PI / 2 - .1).scale.set(1.25, 1, 1);
  let head = new T.Group(); head.position.set(.56, .82, 0); neck.add(head);
  part(new T.CapsuleGeometry(.17, .42, 4, 10), coat, .2, -.12, 0, head, 0, 0, Math.PI / 2 + .55).scale.set(1, 1, .85);
  part(new T.SphereGeometry(.15, 10, 8), dark, .46, -.33, 0, head).scale.set(1, .8, .95);
  for (let s of [-1, 1]) { part(new T.ConeGeometry(.06, .2, 6), coat, -.02, .17, s * .09, head, 0, 0, -.2); part(new T.SphereGeometry(.045, 8, 6), black, .17, -.02, s * .14, head) }
  part(new T.BoxGeometry(.18, .12, .06), mane, -.02, .12, 0, head);
  part(new T.TorusGeometry(.13, .02, 5, 12), leather, .36, -.24, 0, head, Math.PI / 2, 0, .5);
  let tail = new T.Group(); tail.position.set(-1.12, 1.62, 0); body.add(tail);
  part(new T.ConeGeometry(.15, 1.1, 8), mane, -.12, -.48, 0, tail, 0, 0, -.35);
  // Gambe: anca/spalla -> ginocchio/garretto -> zoccolo.
  const leg = (x, z, front) => {
    let hip = new T.Group(); hip.position.set(x, front ? 1.18 : 1.24, z); body.add(hip);
    part(new T.CapsuleGeometry(front ? .11 : .14, .42, 4, 8), coat, 0, -.28, 0, hip);
    let knee = new T.Group(); knee.position.set(0, -.56, 0); hip.add(knee);
    part(new T.CapsuleGeometry(.07, .42, 4, 8), coat, 0, -.24, 0, knee);
    part(new T.CylinderGeometry(.09, .1, .1, 8), hoof, 0, -.52, 0, knee);
    return { hip, knee, front };
  };
  let legs = [leg(.66, .2, true), leg(.66, -.2, true), leg(-.7, .2, false), leg(-.7, -.2, false)];
  let anat = body.children.slice();
  // Sella da corsa con il telo del numero.
  let clothM = part(new T.BoxGeometry(.74, .02, .7), cloth, -.08, 1.835, 0, body);
  for (let s of [-1, 1]) { let side = part(new T.PlaneGeometry(.72, .36), cloth, -.08, 1.68, s * .33, body, s * .2, s < 0 ? Math.PI : 0, 0); side.castShadow = false }
  part(new T.BoxGeometry(.42, .06, .36), leather, -.02, 1.87, 0, body);
  let shirt = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .38, map: null });
  // Fantino rannicchiato in posizione da corsa: staffe corte, ginocchia alte, schiena quasi orizzontale.
  let jock = new T.Group(); jock.scale.setScalar(.86); jock.position.x = .05; body.add(jock);
  const V = (x, y, z) => new T.Vector3(x, y, z), up = V(0, 1, 0);
  const seg = (A, B, r, mat, parent = jock) => { let d = B.clone().sub(A), len = d.length(), o = new T.Mesh(new T.CapsuleGeometry(r, Math.max(.01, len - r * 2), 4, 8), mat); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(up, d.normalize()); o.castShadow = true; parent.add(o); return o };
  for (let s of [-1, 1]) {
    let foot = V(.12, 1.66, s * .36), knee = V(.42, 2.02, s * .3), hip = V(-.12, 2.2, s * .14);
    seg(hip, knee, .085, white); seg(knee, foot, .07, white); seg(foot.clone().add(V(-.04, .02, 0)), foot.clone().add(V(.14, -.03, 0)), .055, black);
    seg(foot.clone().add(V(0, .05, 0)), knee.clone().add(V(-.02, -.12, 0)), .075, black);
  }
  let torso = new T.Group(); jock.add(torso);
  let chest = seg(V(-.14, 2.24, 0), V(.42, 2.46, 0), .19, shirt, torso); chest.scale.set(1, 1, .92);
  let jh = new T.Group(); jh.position.set(.56, 2.56, 0); torso.add(jh); seg(V(.42, 2.46, 0), V(.53, 2.53, 0), .07, skin, torso);
  part(new T.SphereGeometry(.12, 14, 12), skin, 0, 0, 0, jh);
  let helmet = part(new T.SphereGeometry(.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * .55), silkB, -.01, .02, 0, jh); helmet.rotation.z = -.35;
  part(new T.CylinderGeometry(.11, .11, .025, 12, 1, false, 0, Math.PI), silkA, .1, .02, 0, jh, 0, -Math.PI / 2, -.25).scale.set(1, 1, 1.2);
  part(new T.BoxGeometry(.04, .05, .2), new T.MeshStandardMaterial({ color: '#202830', metalness: .6, roughness: .2 }), .11, -.005, 0, jh);
  let arms = [-1, 1].map(s => { let a = new T.Group(); torso.add(a); seg(V(.36, 2.42, s * .19), V(.6, 2.16, s * .16), .06, shirt, a); seg(V(.6, 2.16, s * .16), V(.84, 2.06, s * .1), .052, shirt, a); part(new T.SphereGeometry(.055, 8, 6), white, .86, 2.05, s * .09, a); return a });
  // Redini: dalle mani alla bocca del cavallo, aggiornate a ogni fotogramma.
  let reinGeo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(9), 3));
  let reins = new T.Line(reinGeo, new T.LineBasicMaterial({ color: '#2a1a10' })); reins.frustumCulled = false; reins.visible = false; root.add(reins);
  root.visible = false;
  { let id = ids(v.r)[i]; wearOutfit(T, { g: root, head: jh }, outfitOf(v.r, id), { r: .13, yaw: -Math.PI / 2, hide: [helmet], auraScale: 1.7, h: 1.6, noBody: true }); }
  return { root, body, anat, neck, head, tail, legs, jock, torso, arms, reins, mats: { coat, dark, mane, silkA, silkB, cloth, shirt }, ph: i * 1.3, s: 0, speed: 0, lane: laneOff(i, v.n), x: 0, z: 0, yaw: 0, idle: Math.random() * 6 };
}

// Colori: mantello della razza, casacca e numero col colore del concorrente.
function dressField(v) {
  let T = v.T; if (!T) return;
  ids(v.r).forEach((id, i) => {
    let h = v.horses[i]; if (!h) return;
    let br = horsesBreeds(v.r.mini.crownKey, ids(v.r).length)[i], s = STABLE[br], c1 = safeColor(v.ctx.color(id)), c2 = contrast(c1);
    h.root.visible = true; h.breed = br;
    h.mats.coat.color.set(s.coat); h.mats.dark.color.set(s.coat).multiplyScalar(.45); h.mats.mane.color.set(s.mane); h.mats.silkA.color.set(c1); h.mats.silkB.color.set(c1).multiplyScalar(.75);
    h.mats.cloth.map?.dispose(); h.mats.cloth.map = clothTex(T, i + 1, c1, c2); h.mats.cloth.needsUpdate = true;
    h.mats.shirt.map?.dispose(); h.mats.shirt.map = silkTex(T, i, c1, c2); h.mats.shirt.needsUpdate = true;
    if (h.real) dressReal(v, h, s, c1);
  });
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height);
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.updateProjectionMatrix();
}
function animateHorse(h, dt, t) {
  let run = clamp(h.speed / 13, 0, 1.3);
  if (run > .05) {
    h.ph += dt * (4 + h.speed * .42) * 1.15;
    let p = h.ph, A = .55 * Math.min(1, run);
    let off = [2.5, 3.1, 0, .55];
    h.legs.forEach((L, k) => { let a = p + off[k]; L.hip.rotation.z = Math.sin(a) * A * (L.front ? 1 : .9); L.knee.rotation.z = L.front ? -Math.max(0, Math.sin(a + 1.3)) * 1.3 * A : Math.max(0, Math.sin(a - 1.2)) * 1.1 * A });
    h.body.position.y = Math.abs(Math.sin(p)) * .16 * A;
    h.body.rotation.z = Math.sin(p + .6) * .07 * A;
    h.neck.rotation.z = Math.sin(p + 1.2) * .12 * A - .05;
    h.tail.rotation.z = -.6 + Math.sin(p * .5) * .15; h.tail.rotation.x = Math.sin(p) * .1;
    h.jock.position.y = .26 - Math.abs(Math.sin(p)) * .06 * A; h.torso.rotation.z = 0;
    h.arms.forEach((a, k) => { a.position.x = Math.sin(p + k) * .05 * A * (1 + (h.push || 0)) });
  } else {
    h.idle += dt;
    h.legs.forEach((L, k) => { L.hip.rotation.z = lerp(L.hip.rotation.z, k === 0 ? Math.max(0, Math.sin(h.idle * 1.3)) * .35 : 0, dt * 5); L.knee.rotation.z = lerp(L.knee.rotation.z, k === 0 ? -Math.max(0, Math.sin(h.idle * 1.3)) * .6 : 0, dt * 5) });
    h.body.position.y = lerp(h.body.position.y, Math.sin(h.idle * 2) * .02, dt * 5); h.body.rotation.z = lerp(h.body.rotation.z, 0, dt * 5);
    h.neck.rotation.z = h.eat ? .9 : Math.sin(h.idle * .9) * .12 + .05;
    h.tail.rotation.z = -.25; h.tail.rotation.x = Math.sin(h.idle * 2.4) * .35;
    h.jock.position.y = .26; h.torso.position.y = lerp(h.torso.position.y, .06, dt * 4);
    h.arms.forEach(a => { a.position.x = lerp(a.position.x, 0, dt * 4) });
  }
}
// ---------------------------------------------------------------------------------------------
// Cavalli veri: modello animato "Horse" di Quaternius (Ultimate Animated Animal Pack, CC0) con lo scheletro
// e le animazioni (galoppo, salto, mangiata). La mesh low-poly viene suddivisa (Loop) per renderla liscia,
// il mantello è disegnato nello shader (pomellato, pezzato, appaloosa, falbo, roano, calzini, lista) con un
// velo di lucentezza (sheen) come il pelo vero, e sulla testa ci sono i finimenti (capezzina bianca e briglia).
// ---------------------------------------------------------------------------------------------
const COAT_GLSL = `
uniform vec3 uC2;uniform float uPat;uniform float uSock;uniform float uBlaze;uniform float uSeed;uniform vec3 uTack;varying vec3 vRest;
float hrH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float hrN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hrH(i),hrH(i+vec3(1,0,0)),f.x),mix(hrH(i+vec3(0,1,0)),hrH(i+vec3(1,1,0)),f.x),f.y),mix(mix(hrH(i+vec3(0,0,1)),hrH(i+vec3(1,0,1)),f.x),mix(hrH(i+vec3(0,1,1)),hrH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float hrF(vec3 p){return hrN(p)*.5+hrN(p*2.03)*.25+hrN(p*4.1)*.125;}
`;
const COAT_FRAG = `
 {vec3 p=vRest/.048;vec3 c=diffuseColor.rgb;
  c*=.92+.16*hrN(p*vec3(14.,90.,90.)+uSeed);
  c*=mix(.8,1.08,smoothstep(.15,.75,p.z));
  if(uPat>.5&&uPat<1.5){float d=hrN(p*34.+uSeed);c=mix(c,uC2,smoothstep(.45,.7,d)*.5*smoothstep(.3,.55,p.z));}
  else if(uPat>1.5&&uPat<2.5){float n=hrF(p*4.2+uSeed);c=mix(c,uC2,smoothstep(.47,.52,n));}
  else if(uPat>2.5&&uPat<3.5){float bl=smoothstep(-.05,.15,p.y+.15*hrN(p*6.))*smoothstep(.42,.58,p.z);float sp=smoothstep(.7,.76,hrN(p*26.+uSeed));c=mix(c,uC2,bl);c=mix(c,vec3(.16,.1,.06),sp*bl);}
  else if(uPat>3.5&&uPat<4.5){c=mix(c,uC2,(1.-smoothstep(.02,.04,abs(p.x)))*smoothstep(.86,.92,p.z)*step(-.35,p.y));}
  else if(uPat>4.5){c=mix(c,uC2,step(.55,hrH(floor(p*230.)+uSeed))*.32*smoothstep(.25,.5,p.z));}
  if(uSock>0.)c=mix(c,vec3(.93,.92,.9),1.-smoothstep(uSock-.015,uSock+.015,p.z));
  if(uBlaze>0.)c=mix(c,vec3(.95,.94,.92),(1.-smoothstep(.02,.035,abs(p.x)))*step(p.y,-.52)*step(.7,p.z));
  float hd=step(p.y,-.47)*step(.62,p.z);
  float u=dot(vec2(p.y+.72,p.z-.735),vec2(.563,.827)),w=dot(vec2(p.y+.72,p.z-.735),vec2(-.827,.563));
  float nose=(smoothstep(.088,.094,u)-smoothstep(.118,.124,u))*hd;
  float crown=(smoothstep(.212,.218,u)-smoothstep(.236,.242,u))*hd;
  float cheek=(smoothstep(.1,.11,u)-smoothstep(.215,.22,u))*(1.-smoothstep(.009,.014,abs(w+.012)))*step(.055,abs(p.x))*hd;
  c=mix(c,vec3(.17,.1,.06),max(crown,cheek));c=mix(c,uTack,nose);
  diffuseColor.rgb=c;}
`;
const HAIR_FRAG = `
 {vec3 p=vRest/.048;float s=hrN(vec3(p.x*260.,p.y*260.,p.z*5.)+uSeed);diffuseColor.rgb*=.72+.5*s;diffuseColor.rgb*=mix(.75,1.05,smoothstep(.3,.9,p.z));}
`;
function coatMaterial(T, base, hair = false) {
  let m = new T.MeshPhysicalMaterial({ color: base.color.clone(), roughness: hair ? .7 : .5, metalness: 0, sheen: hair ? .5 : .7, sheenRoughness: hair ? .6 : .42, sheenColor: new T.Color('#ffffff') });
  m.userData.u = { uC2: { value: new T.Color('#ffffff') }, uPat: { value: 0 }, uSock: { value: 0 }, uBlaze: { value: 0 }, uSeed: { value: 0 }, uTack: { value: new T.Color('#ffffff') } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position;');
    sh.fragmentShader = COAT_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + (hair ? HAIR_FRAG : COAT_FRAG));
  };
  m.customProgramCacheKey = () => hair ? 'hr-hair' : 'hr-coat';
  return m;
}
// Suddivisione di Loop su una mesh con scheletro: i nuovi vertici prendono la media dei pesi delle ossa.
// I bordi (dove si toccano due materiali) seguono la regola dei bordi, così le cuciture restano chiuse.
function loopSubdivide(T, geo) {
  let P = geo.attributes.position, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, I = geo.index.array, nv = P.count;
  let pos = Array.from({ length: nv }, (_, i) => [P.getX(i), P.getY(i), P.getZ(i)]);
  let edges = new Map(), nb = Array.from({ length: nv }, () => new Set()), key = (a, b) => a < b ? a * nv + b : b * nv + a;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    let a = I[t + k], b = I[t + (k + 1) % 3], c = I[t + (k + 2) % 3], K = key(a, b), e = edges.get(K);
    if (!e) edges.set(K, e = { a, b, opp: [], id: -1 }); e.opp.push(c); nb[a].add(b); nb[b].add(a);
  }
  let bnd = Array.from({ length: nv }, () => []);
  for (let e of edges.values()) if (e.opp.length === 1) { bnd[e.a].push(e.b); bnd[e.b].push(e.a) }
  let out = [], wts = [];
  const skin = i => { let m = new Map(); for (let k = 0; k < 4; k++) { let j = SI.getComponent(i, k), w = SW.getComponent(i, k); if (w > 0) m.set(j, (m.get(j) || 0) + w) } return m };
  for (let i = 0; i < nv; i++) {
    let v = pos[i], b = bnd[i], q;
    if (b.length === 2) q = v.map((x, k) => .75 * x + .125 * (pos[b[0]][k] + pos[b[1]][k]));
    else if (b.length) q = v.slice();
    else { let n = nb[i].size, beta = n > 3 ? 3 / (8 * n) : 3 / 16, sum = [0, 0, 0]; for (let j of nb[i]) for (let k = 0; k < 3; k++) sum[k] += pos[j][k]; q = v.map((x, k) => (1 - n * beta) * x + beta * sum[k]) }
    out.push(q); wts.push(skin(i));
  }
  for (let e of edges.values()) {
    let A = pos[e.a], B = pos[e.b], q;
    if (e.opp.length === 2) { let C = pos[e.opp[0]], D = pos[e.opp[1]]; q = A.map((x, k) => .375 * (x + B[k]) + .125 * (C[k] + D[k])) }
    else q = A.map((x, k) => .5 * (x + B[k]));
    let m = skin(e.a); for (let [j, w] of skin(e.b)) m.set(j, (m.get(j) || 0) + w);
    e.id = out.length; out.push(q); wts.push(m);
  }
  let tri = [];
  for (let t = 0; t < I.length; t += 3) {
    let a = I[t], b = I[t + 1], c = I[t + 2], ab = edges.get(key(a, b)).id, bc = edges.get(key(b, c)).id, ca = edges.get(key(c, a)).id;
    tri.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  let n = out.length, pa = new Float32Array(n * 3), ia = new Uint16Array(n * 4), wa = new Float32Array(n * 4);
  out.forEach((q, i) => { pa.set(q, i * 3); let top = [...wts[i]].sort((x, y) => y[1] - x[1]).slice(0, 4), s = top.reduce((a, x) => a + x[1], 0) || 1; top.forEach(([j, w], k) => { ia[i * 4 + k] = j; wa[i * 4 + k] = w / s }) });
  let g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pa, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(ia, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(wa, 4));
  g.setIndex(n > 65535 ? new T.Uint32BufferAttribute(tri, 1) : new T.Uint16BufferAttribute(tri, 1));
  return g;
}
async function loadRealHorses(v, T) {
  let [{ GLTFLoader }, SU, BGU] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
  let g = await new GLTFLoader().loadAsync('./models/horse.glb');
  if (view !== v) return;
  // Mesh liscia: vertici uniti, suddivisione di Loop (due livelli su computer, uno sul telefono) e normali morbide.
  let levels = MOBILE || v.n > 6 ? 1 : 2;
  g.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    try {
      let geo = o.geometry.clone(); BGU.deinterleaveGeometry(geo); geo.deleteAttribute('normal');
      for (let a of Object.keys(geo.attributes)) if (!['position', 'skinIndex', 'skinWeight'].includes(a)) geo.deleteAttribute(a);
      geo = BGU.mergeVertices(geo, 1e-5);
      if (!/^Eye/.test(o.material.name)) for (let k = 0; k < levels; k++) geo = loopSubdivide(T, geo);
      geo.computeVertexNormals(); o.geometry = geo;
    } catch (e) { console.warn('Ippodromo: mesh non suddivisa', e) }
  });
  let clips = Object.fromEntries(g.animations.map(a => [a.name, a]));
  v.horses.forEach((h, i) => {
    let model = SU.clone(g.scene), wrap = new T.Group(), mats = {};
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      let name = o.material.name;
      if (!mats[name]) mats[name] = /^Main/.test(name) ? coatMaterial(T, o.material) : name === 'Hair' ? coatMaterial(T, o.material, true)
        : name.startsWith('Eye') ? new T.MeshPhysicalMaterial({ color: o.material.color.clone(), roughness: .08, clearcoat: 1, clearcoatRoughness: .05 })
        : new T.MeshPhysicalMaterial({ color: o.material.color.clone(), roughness: name === 'Hooves' ? .38 : .5, sheen: name === 'Muzzle' ? .4 : 0, sheenRoughness: .5 });
      o.material = mats[name];
    });
    wrap.add(model); h.root.add(wrap);
    let mixer = new T.AnimationMixer(model), act = n => { let c = clips[n]; if (!c) return null; let a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); return a };
    let real = h.real = { wrap, model, mats, mixer, gallop: act('Gallop'), idle: act(i % 2 ? 'Idle_2' : 'Idle'), walk: act('Walk'), eat: act('Eating'), jump: act('Gallop_Jump'), torso: model.getObjectByName('Torso2'), head: model.getObjectByName('Head'), tail: model.getObjectByName('Tail1'), W: { gallop: 0, idle: 1, walk: 0, eat: 0, jump: 0 } };
    if (real.jump) real.jump.timeScale = 0;
    real.bones = { legs: ['FrontUpperLeg.L', 'FrontUpperLeg.R', 'BackUpperLeg.L', 'BackUpperLeg.R'].map(n => model.getObjectByName(n)).filter(Boolean), neck: model.getObjectByName('Neck1'), head: real.head };
    real.idle.setEffectiveWeight(1); real.idle.time = i * .7;
    // Orientamento e misura: la testa deve guardare verso +x e il cavallo essere alto circa 2,45 (orecchie comprese).
    mixer.update(0); model.updateMatrixWorld(true);
    let hp = real.head.getWorldPosition(new T.Vector3()), tp = real.tail.getWorldPosition(new T.Vector3());
    model.rotation.y = -Math.atan2(-(hp.z - tp.z), hp.x - tp.x) + (h.root.rotation.y || 0);
    model.updateMatrixWorld(true);
    let box = new T.Box3().setFromObject(model, true), size = box.getSize(new T.Vector3());
    real.base = 2.45 / Math.max(.001, size.y);
    model.scale.multiplyScalar(real.base); model.updateMatrixWorld(true);
    box.setFromObject(model, true); model.position.y -= box.min.y - h.root.position.y;
    real.rest = h.root.worldToLocal(real.torso.getWorldPosition(new T.Vector3()));
    h.anat.forEach(o => o.visible = false);
  });
  v.backDy ??= -.33; v.realReady = true;
  dressField(v);
}
function dressReal(v, h, s, c1) {
  let r = h.real, M = r.mats, set = (n, col) => M[n]?.color.set(col);
  set('Main', s.coat); set('Main_Light', s.light); set('Main_Dark', s.dark);
  // I colori dei materiali glTF sono lineari: un po' più chiari, altrimenti al sole sembrano tutti neri.
  for (let n of ['Main', 'Main_Light', 'Main_Dark']) M[n]?.color.multiplyScalar(1.3);
  set('Hair', s.mane); M.Hair?.color.multiplyScalar(1.1);
  set('Muzzle', s.pat === 1 || s.pat === 5 ? '#2a2a2e' : '#1c1410'); set('Hooves', s.sock ? '#9a9080' : '#2a221c');
  let seed = STABLE.indexOf(s) * 3.7, sheen = new v.T.Color(s.light).lerp(new v.T.Color('#ffffff'), .35);
  for (let n of ['Main', 'Main_Light', 'Main_Dark', 'Hair']) {
    let m = M[n], u = m?.userData.u; if (!u) continue;
    u.uC2.value.set(s.c2 || s.light); u.uPat.value = n === 'Hair' ? 0 : s.pat; u.uSock.value = n === 'Main' || n === 'Main_Dark' ? s.sock : 0; u.uBlaze.value = s.blaze; u.uSeed.value = seed;
    u.uTack.value.set('#f4f2ee'); m.sheenColor.copy(sheen);
  }
  r.wrap.scale.set(s.sc[0], s.sc[1], s.sc[2]);
  // Proporzioni della razza nello scheletro (le animazioni non toccano la scala delle ossa).
  let [leg, thick, head, neck] = s.pro || [1.08, .88, .9, 1.06], B = r.bones;
  for (let b of B.legs) b.scale.set(thick, leg, thick);
  B.neck?.scale.set(1, neck, 1); B.head?.scale.set(head, head / neck, head);
  // Zoccoli a terra: rimisura in posa da fermo.
  try {
    let wt = r.W; r.mixer.stopAllAction(); r.mixer.update(0); r.idle.play(); r.idle.setEffectiveWeight(1); r.mixer.update(0);
    h.root.updateMatrixWorld(true); let box = new v.T.Box3().setFromObject(r.model, true);
    r.model.position.y -= (box.min.y - h.root.position.y) / Math.max(.01, r.wrap.scale.y);
    for (let n of ['gallop', 'walk', 'eat', 'jump']) if (r[n]) { r[n].play(); r[n].setEffectiveWeight(0) } r.W = { gallop: 0, idle: 1, walk: 0, eat: 0, jump: 0 }; if (r.jump) r.jump.timeScale = 0;
  } catch (e) { console.warn('Ippodromo: misura zoccoli', e) }
}
function animateReal(v, h, dt, p) {
  let r = h.real, W = r.W, k = Math.min(1, dt * 7), jumping = h.ju >= 0 && r.jump;
  let gw = clamp((h.speed - 4) / 3, 0, 1), ww = h.speed > .4 ? 1 - gw : 0, iw = Math.max(0, 1 - gw - ww);
  let want = jumping ? { gallop: 0, walk: 0, idle: 0, eat: 0, jump: 1 } : h.eat && r.eat ? { gallop: 0, walk: 0, idle: 0, eat: 1, jump: 0 } : { gallop: gw, walk: ww, idle: iw, eat: 0, jump: 0 };
  for (let n of ['gallop', 'walk', 'idle', 'eat', 'jump']) { if (!r[n]) continue; W[n] = jumping && n === 'jump' ? 1 : lerp(W[n], want[n], n === 'jump' ? Math.min(1, dt * 14) : k); r[n].setEffectiveWeight(W[n]) }
  if (jumping) r.jump.time = .3 + clamp(h.ju, 0, 1) * .85;
  let run = clamp(h.speed / 12, 0, 1.5);
  r.gallop.timeScale = .75 + run * .55; r.walk.timeScale = .8 + h.speed * .2;
  r.mixer.update(dt);
  // Il fantino e la sella seguono la schiena del cavallo.
  let q = h.root.worldToLocal(r.torso.getWorldPosition(v.tmpB ||= new v.T.Vector3()));
  h.body.position.set((q.x - r.rest.x) * .8, (q.y - r.rest.y) * r.wrap.scale.y + (r.wrap.scale.y - 1) * 1.6 + (v.backDy ?? -.33), 0);
  h.push = p?.sprint ? 1.6 : 0;
  // Redini: mani del fantino -> bocca del cavallo.
  let mouth = h.root.worldToLocal(r.head.getWorldPosition(v.tmpC ||= new v.T.Vector3())), pos = h.reins.geometry.attributes.position, by = h.body.position.y + h.jock.position.y, bx = h.body.position.x + h.arms[0].position.x;
  mouth.x += .12 * r.wrap.scale.x; mouth.y -= .12;
  pos.setXYZ(0, .86 + bx, 2.05 + by, .09); pos.setXYZ(1, mouth.x, mouth.y, 0); pos.setXYZ(2, .86 + bx, 2.05 + by, -.09); pos.needsUpdate = true; h.reins.visible = true;
  h.body.rotation.z = 0;
}

