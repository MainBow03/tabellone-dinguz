// Star Party · Lancia-bombe a tradimento
// Tutti i concorrenti stanno in basso, nel cortile del castello. Sopra, sul camminamento, il Re Bomba (Re Miccione)
// cammina a destra e a sinistra, prende di mira un concorrente e gli lancia una bomba che rimbalza tra i pioli del
// muro come in un flipper. Quando la bomba tocca terra (o un concorrente) esplode: chi è troppo vicino salta via ed
// è eliminato. Vince l'ultimo rimasto. Dura 1:30; a 0:45 dalla fine arriva la Regina Bomba (Regina Scintilla), a
// 0:25 il Figlio Bomba (Principino Botto): tre bombe in campo insieme.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random). I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione crownInput, stream
// Realtime 'crown'), quindi le regole Firebase non cambiano.
// VERSIONE PLUS (Partita libera Plus, r.plus): un concorrente estratto a sorte È il Re Miccione. Sale sul
// camminamento, si muove a destra e a sinistra e lancia lui le bombe (una alla volta; un lancio premuto mentre la
// bomba è ancora in campo parte appena è pronta). Regina e Principino arrivano come sempre. Classifica come in
// L'Ultimo nell'Ombra Plus: se il Re fa saltare tutti è primo; altrimenti prima chi è rimasto in piedi, poi il Re,
// poi gli eliminati dall'ultimo al primo.
import { bindPad as sharedPad } from './touch-pad.js?v=3';

export const BOMBS_MS = 90000;
export const BOMBS_DT = 50;
const DT = BOMBS_DT, TICKS = BOMBS_MS / DT, H = DT / 1000;
const TOUR = 7500, GRACE = 4000, END_SHOW = 2800;
// Mondo (unità): muro largo BW, camminamento dei reali a CAT, pavimento a FL.
export const BW = 20, FL = 12, CAT = 1.7;
const ROWS = [3.7, 5.2, 6.7, 8.2, 9.7], LAST_ROW = 9.7;
const PR = .27, BR = .36, G = 17, SUB = 3, VMAX = 12;
const SPEED = 6.2, DASH_V = 13.5, DASH_T = 5, DASH_CD = 50, PW = .42, KILLR = 1.2, NEAR = 2.3, MAXB = 170;
const QUEEN_AT = (BOMBS_MS - 45000) / DT, PRINCE_AT = (BOMBS_MS - 25000) / DT;
export const ROYALS = [
  { key: 'king', name: 'Re Miccione', short: 'Re Bomba', at: 0, speed: 4.6, aim: [24, 14], ink: '#ffd23f', cool: 8, icon: '👑' },
  { key: 'queen', name: 'Regina Scintilla', short: 'Regina Bomba', at: QUEEN_AT, speed: 5.4, aim: [20, 13], ink: '#ff5fa8', cool: 8, icon: '👸' },
  { key: 'prince', name: 'Principino Botto', short: 'Figlio Bomba', at: PRINCE_AT, speed: 6.6, aim: [15, 11], ink: '#3fe0d0', cool: 6, icon: '🤴' }
];
export const BOMBS_THEMES = [
  { name: 'Bastione al tramonto', icon: '🌇' },
  { name: 'Cortile di mezzanotte', icon: '🌙' }
];
const check = (v, msg) => { if (!v) throw Error(msg) };

// ---------------------------------------------------------------------------------------------
// Matematica deterministica
// ---------------------------------------------------------------------------------------------
const TAU = 6.283185307179586, PI = 3.141592653589793, HPI = 1.5707963267948966;
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// Comando: 1 = sinistra, 2 = destra, 4 = SCATTO, 8 = pad poco inclinato (va piano).
export const bombsValidMask = m => Number.isInteger(m) && m >= 0 && m <= 15;
export function bombsMaskFor(x, dash) {
  let m = 0;
  if (x < -.15) m = 1; else if (x > .15) m = 2;
  if (m && Math.abs(x) < .55) m |= 8;
  return m | (dash ? 4 : 0);
}

// Muro: pioli a quinconce (5 file) e 6 pioli a molla scelti dal seme della partita.
const walls = new Map();
export function bombsWall(key) {
  let W = walls.get(key); if (W) return W;
  let h = hash(String(key)), pegs = [];
  ROWS.forEach((y, r) => { let odd = r % 2, n = odd ? 7 : 8, x0 = odd ? 2.8 : 1.6; for (let k = 0; k < n; k++)pegs.push({ x: x0 + k * 2.4, y, r, spring: 0 }) });
  let springs = 0;
  for (let j = 0; j < 60 && springs < 6; j++) { let i = Math.floor(roll(h, j, 3) * pegs.length); if (!pegs[i].spring && pegs[i].r > 0) { pegs[i].spring = 1; springs++ } }
  W = { key, pegs, theme: (h >>> 3) % BOMBS_THEMES.length };
  if (walls.size > 12) walls.clear(); walls.set(key, W);
  return W;
}

function ids(r) { return r.mini.bombsIds || r.order }
const isPlus = r => !!r?.plus;
const KING_SPEED = 6.4, KING_WIND = 4;
// Plus: il concorrente che fa il Re Miccione (deterministico dal crownKey, come il primo Gufo dell'Ombra Plus).
export function bombsKing(r) { let list = ids(r); return list[Math.floor(roll(hash(r.mini.crownKey || 'x'), 91) * list.length) % list.length] }
function wallOf(r) { return bombsWall(r.mini.crownKey || 'x') }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }

function initial(r) {
  let list = ids(r), seed = hash(r.mini.crownKey || 'x'), plus = isPlus(r), kingId = plus ? bombsKing(r) : '';
  let yard = list.map((id, i) => ({ id, i })).filter(q => q.id !== kingId), n = yard.length;
  let s = { tick: 0, seed, end: 0, plus, kingId, alive: n, bombs: [], bseq: 0, booms: [], outs: [], throws: [], pegT: [] };
  if (plus) s.king = { mask: 0, prev: 0, last: 0, dir: 0, queued: 0, hits: 0, skill: skillOf(r, kingId) };
  s.players = yard.map(({ id, i }, j) => {
    let x = 1.6 + (BW - 3.2) * (j + .5) / n;
    return { id, i, x, vx: 0, face: x < BW / 2 ? 1 : -1, out: 0, by: -1, fly: 1, dashUntil: 0, cd: 0, mask: 0, prev: 0, last: 0, dodges: 0, skill: skillOf(r, id), goal: x, cmd: 0 };
  });
  s.royals = ROYALS.map((D, k) => ({ k, x: k === 0 ? BW / 2 : k === 1 ? -2 : BW + 2, st: 'off', t: 0, on: 0, tg: '', aimX: BW / 2, off: 0, face: k === 1 ? 1 : -1, bomb: -1, thrown: 0 }));
  return s;
}

function landT(b) { let d = FL - BR - b.y; if (d <= 0) return 0; return (-b.vy + Math.sqrt(b.vy * b.vy + 2 * G * d)) / G }

function royalStep(r, s, R, t, maps) {
  let D = ROYALS[R.k], live = s.players.filter(p => !p.out);
  if (R.st === 'off') { if (t < Math.max(1, D.at)) return; R.st = 'enter'; R.t = t; R.on = t }
  let walk = (tx, sp) => {
    let d = tx - R.x, mx = sp * H; if (absN(d) > .02) R.face = d > 0 ? 1 : -1; R.x += clampN(d, -mx, mx);
    // i reali non si sovrappongono sul camminamento: chi arriva si fa da parte
    for (let o of s.royals) { if (o === R || o.st === 'off' || o.st === 'enter') continue; let e = R.x - o.x; if (absN(e) < 1.9) R.x = o.x + (e > 0 || (e === 0 && R.k > o.k) ? 1.9 : -1.9) }
    R.x = clampN(R.x, -2, BW + 2); if (R.st !== 'enter') R.x = clampN(R.x, .9, BW - .9);
  };
  if (R.st === 'enter') {
    let tx = R.k === 0 ? BW / 2 : R.k === 1 ? 4 : BW - 4; walk(tx, D.speed * 1.3);
    if (absN(R.x - tx) < .05 && t - R.t >= 16) { R.st = 'cool'; R.t = t - D.cool + 4 }
    return;
  }
  if (!live.length) return;
  if (s.plus && R.k === 0 && !cpuAt(r, s.kingId, t)) return kingHuman(s, R, t, maps, walk);
  if (R.st === 'cool') {
    if (R.bomb >= 0) { walk(R.x + (R.face * .4), 1); if (R.x < 1.2 || R.x > BW - 1.2) R.face = -R.face; return }
    if (t - R.t < D.cool) return;
    let pick = live[Math.floor(roll(s.seed, t, R.k + 31) * live.length)];
    // Se un altro reale mira già allo stesso concorrente, a volte cambia bersaglio.
    if (live.length > 1 && s.royals.some(o => o !== R && o.tg === pick.id && o.st === 'aim') && roll(s.seed, t, R.k + 77) < .6) pick = live[(live.indexOf(pick) + 1) % live.length];
    R.tg = pick.id; R.off = (roll(s.seed, t, R.k + 5) - .5) * 2.2; R.st = 'aim'; R.t = t;
    return;
  }
  let tg = s.players.find(p => p.id === R.tg && !p.out);
  if (R.st === 'aim') {
    if (!tg) { R.st = 'cool'; R.t = t - D.cool; R.tg = ''; return }
    R.aimX = clampN(tg.x + R.off * (1 - (t - R.t) / 40), 1, BW - 1);
    walk(R.aimX, D.speed);
    let k = t / TICKS, dur = Math.round(D.aim[0] + (D.aim[1] - D.aim[0]) * k);
    if (t - R.t >= dur) { R.st = 'wind'; R.t = t }
    return;
  }
  if (R.st === 'wind') {
    if (t - R.t < 7) return;
    let tx = tg ? tg.x : R.aimX, j = roll(s.seed, t, R.k + 13) - .5;
    let b = { i: s.bseq++, by: R.k, x: R.x + R.face * .15, y: CAT - 1.5, vx: clampN((tx - R.x) * .32 + j * 1.6, -2.6, 2.6), vy: -1.6, t0: t, tg: R.tg };
    s.bombs.push(b); R.bomb = b.i; R.thrown++; R.st = 'cool'; R.t = t;
    s.throws.push({ t, k: R.k, tg: R.tg });
  }
}

// Plus: il Re Miccione guidato da un concorrente. Comando come i concorrenti: 1 sinistra, 2 destra, 4 LANCIA,
// 8 piano. Il lancio parte dopo una breve carica (KING_WIND) da dove si trova il Re, con un po' di spinta nella
// direzione in cui sta camminando.
function kingHuman(s, R, t, maps, walk) {
  let K = s.king, D = ROYALS[0], cmd = maps.get(s.kingId)?.get(t);
  if (cmd !== undefined) { K.mask = cmd; K.last = t }
  if (t - K.last > 40) K.mask = 0;
  let mask = K.mask, dir = (mask & 2 ? 1 : 0) - (mask & 1 ? 1 : 0), k = mask & 8 ? .55 : 1;
  if (mask & 4 && !(K.prev & 4)) K.queued = 1;
  K.prev = mask;
  if (R.st === 'wind') {
    if (t - R.t < KING_WIND) return;
    let j = roll(s.seed, t, 13) - .5;
    let b = { i: s.bseq++, by: 0, x: R.x + R.face * .15, y: CAT - 1.5, vx: clampN(K.dir * 1.5 * k + j * .8, -2.6, 2.6), vy: -1.6, t0: t, tg: '' };
    s.bombs.push(b); R.bomb = b.i; R.thrown++; R.st = 'cool'; R.t = t; K.queued = 0;
    s.throws.push({ t, k: 0, tg: '' });
    return;
  }
  R.st = 'cool'; R.tg = '';
  if (dir) { K.dir = dir; walk(clampN(R.x + dir * 3, .9, BW - .9), KING_SPEED * k) } else K.dir = 0;
  if (K.queued && R.bomb < 0 && t - R.t >= D.cool) { R.st = 'wind'; R.t = t }
}

function boom(s, b, t, x, y) {
  s.booms.push({ t, x, y, by: b.by, i: b.i });
  for (let p of s.players) {
    if (p.out) continue;
    let dx = p.x - x, dy = (FL - .6) - y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < KILLR) { if (s.plus && b.by === 0) s.king.hits++; p.out = t; p.by = b.by; p.fly = dx >= 0 ? 1 : -1; p.vx = 0; s.alive--; s.outs.push({ t, id: p.id, by: b.by, x: p.x }) }
    else if (d < NEAR && y > LAST_ROW) p.dodges++;
  }
  for (let R of s.royals) if (R.bomb === b.i) { R.bomb = -1; R.t = t }
}

function bombStep(s, W, b, t) {
  let h = H / SUB;
  for (let k = 0; k < SUB; k++) {
    b.vy += G * h; b.vx *= .998;
    let sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (sp > VMAX) { b.vx *= VMAX / sp; b.vy *= VMAX / sp }
    b.x += b.vx * h; b.y += b.vy * h;
    if (b.x < BR + .12) { b.x = BR + .12; b.vx = absN(b.vx) * .6 }
    if (b.x > BW - BR - .12) { b.x = BW - BR - .12; b.vx = -absN(b.vx) * .6 }
    if (b.y > ROWS[0] - 1 && b.y < LAST_ROW + 1) {
      for (let pi = 0; pi < W.pegs.length; pi++) {
        let q = W.pegs[pi], dy = b.y - q.y; if (dy > .7 || dy < -.7) continue;
        let dx = b.x - q.x; if (dx > .7 || dx < -.7) continue;
        let d2 = dx * dx + dy * dy, rr = BR + PR; if (d2 >= rr * rr) continue;
        let d = Math.sqrt(d2) || 1e-4, nx = dx / d, ny = dy / d;
        b.x = q.x + nx * rr; b.y = q.y + ny * rr;
        let vn = b.vx * nx + b.vy * ny; if (vn >= 0) continue;
        let tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
        vn = -vn * (q.spring ? .9 : .32); if (q.spring) vn = vn < 5.5 ? 5.5 : vn;
        vt *= .9;
        // In cima a un piolo la bomba non resta in equilibrio: scivola da un lato.
        if (absN(nx) < .22) vt += (((b.i + pi) & 1) ? 1.5 : -1.5);
        b.vx = nx * vn + tx * vt; b.vy = ny * vn + ty * vt;
        if (s.pegT[pi] !== t) { s.pegT[pi] = t; b.hits = (b.hits || 0) + 1 }
      }
    }
    if (b.y >= FL - BR) { b.y = FL - BR; return boom(s, b, t, b.x, FL - .2), true }
    if (b.y > FL - 1.55) for (let p of s.players) if (!p.out && absN(p.x - b.x) < BR + PW) return boom(s, b, t, b.x, b.y), true;
  }
  if (t - b.t0 > MAXB) return boom(s, b, t, b.x, b.y), true;
  return false;
}

// CPU: stima dove cadranno le bombe (più precisa quando hanno superato l'ultima fila di pioli) e si sposta
// nel punto più sicuro vicino. La bravura decide i tempi di reazione e quanto spesso sbaglia la stima.
function threat(s, p, b) {
  let tl = landT(b), L, S;
  if (b.y > LAST_ROW + .35) { L = b.x + b.vx * tl; S = .2 }
  else { L = b.x + b.vx * (tl < .45 ? tl : .45); S = .75 + (LAST_ROW + .35 - b.y) / 1.5 * .5 }
  if (roll(s.seed ^ Math.imul(p.i + 1, 977), b.i, 7) < .06 + (1 - p.skill) * .6) L += (roll(s.seed, b.i, p.i + 11) - .5) * 3.6;
  return { L: clampN(L, BR, BW - BR), S, tl };
}
function cpuCmd(r, s, p, t) {
  let every = 1 + Math.floor((1 - p.skill) * 4);
  if ((t + p.i) % every && t > 1) return p.cmd;
  let react = 3 + Math.floor((1 - p.skill) * 10), seen = s.bombs.filter(b => t - b.t0 >= react);
  let qs = seen.map(b => threat(s, p, b)), others = s.players.filter(o => o !== p && !o.out);
  let cost = x => {
    let c = absN(x - p.x) * .05 + (x < 1.4 || x > BW - 1.4 ? .35 : 0);
    for (let q of qs) {
      let w = 1 / (q.tl + .35), d = absN(x - q.L), reach = KILLR + .35 + q.S;
      if (d < reach) { c += w * (1 - d / reach) * 4; if (absN(x - p.x) / SPEED > q.tl + .05) c += 1.5 }
    }
    for (let R of s.royals) if (R.tg === p.id && (R.st === 'aim' || R.st === 'wind')) { let d = absN(x - R.x); if (d < 2.6) c += .5 * (1 - d / 2.6) }
    for (let o of others) if (absN(x - o.x) < .9) c += .2;
    return c;
  };
  let best = p.x, bc = cost(p.x), here = bc;
  for (let k = -9; k <= 9; k++) { if (!k) continue; let x = p.x + k * .5; if (x < .7 || x > BW - .7) continue; let c = cost(x); if (c < bc - .04) { bc = c; best = x } }
  let gc = cost(p.goal); if (gc <= bc + .05 && absN(p.goal - p.x) > .1) best = p.goal; else p.goal = best;
  let d = best - p.x, dir = d > .15 ? 1 : d < -.15 ? -1 : 0;
  let dash = dir && t >= p.cd && here - bc > 2.2 && absN(d) > 1.4 && roll(s.seed, t, p.i + 101) < .35 + p.skill * .6;
  p.cmd = { dir, k: absN(d) < .6 ? .5 : 1, dash };
  return p.cmd;
}

function step(r, s, W, maps) {
  if (s.end) return;
  let t = ++s.tick, n = s.players.length;
  for (let R of s.royals) royalStep(r, s, R, t, maps);
  // concorrenti
  for (let p of s.players) {
    if (p.out) continue;
    let cmd = maps.get(p.id)?.get(t);
    if (cmd !== undefined) { p.mask = cmd; p.last = t }
    let dir = 0, k = 1, dash = false;
    if (cpuAt(r, p.id, t)) { let c = cpuCmd(r, s, p, t); dir = c.dir; k = c.k; dash = c.dash }
    else {
      if (t - p.last > 40) p.mask = 0;
      dir = (p.mask & 2 ? 1 : 0) - (p.mask & 1 ? 1 : 0); if (p.mask & 8) k = .55;
      dash = !!(p.mask & 4) && !(p.prev & 4);
      p.prev = p.mask;
    }
    if (dir) p.face = dir;
    if (dash && t >= p.cd) { p.dashUntil = t + DASH_T; p.cd = t + DASH_CD }
    let target = t < p.dashUntil ? p.face * DASH_V : dir * SPEED * k;
    p.vx += (target - p.vx) * .5;
    p.x += p.vx * H;
    if (p.x < .7) { p.x = .7; p.vx = 0 } else if (p.x > BW - .7) { p.x = BW - .7; p.vx = 0 }
  }
  // i concorrenti non si attraversano
  let live = s.players.filter(p => !p.out);
  for (let a = 0; a < live.length; a++)for (let b = a + 1; b < live.length; b++) {
    let A = live[a], B = live[b], d = B.x - A.x, ad = absN(d); if (ad >= .8) continue;
    let push = (.8 - ad) / 2, sg = d > 0 ? 1 : d < 0 ? -1 : (A.i < B.i ? 1 : -1);
    A.x = clampN(A.x - sg * push, .7, BW - .7); B.x = clampN(B.x + sg * push, .7, BW - .7);
  }
  // bombe
  let keep = [];
  for (let b of s.bombs) if (!bombStep(s, W, b, t)) keep.push(b);
  s.bombs = keep;
  if (s.booms.length > 40) s.booms = s.booms.slice(-40);
  if (s.throws.length > 40) s.throws = s.throws.slice(-40);
  if (s.plus ? s.alive <= 0 : n > 1 && s.alive <= 1) s.end = t;
  if (!s.end && t >= TICKS) s.end = t;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function bombsSim(r, now, extraId = '', extra = []) {
  let m = r.mini, W = wallOf(r), tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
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
    step(r, c.sim, W, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}
export function bombsClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e TNT Tag)
// ---------------------------------------------------------------------------------------------
export function bombsStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.bombsIds = r.order.slice();
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + BOMBS_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function bombsInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'bombs' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && bombsValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  let end = s.end || s.tick;
  if (s.plus) {
    // Plus (regola dell'Ombra Plus): se il Re ha fatto saltare tutti è primo; altrimenti prima chi è in piedi,
    // poi il Re, poi gli eliminati dall'ultimo al primo.
    let all = !s.players.some(p => !p.out), K = { id: s.kingId, i: -1, king: 1, out: 0, dodges: -1 };
    let grp = p => p.king ? (all ? 0 : 1) : p.out ? 2 : 0;
    return [...s.players, K].sort((a, b) => grp(a) - grp(b) || (b.out || 0) - (a.out || 0) || b.dodges - a.dodges || a.i - b.i)
      .map((p, i) => p.king ? { id: p.id, place: i + 1, arrived: all, time: end * DT, dodges: -1, score: s.king.hits, king: 1, hits: s.king.hits, allOut: all }
        : { id: p.id, place: i + 1, arrived: !p.out, time: (p.out || end) * DT, dodges: p.dodges, score: p.dodges });
  }
  return [...s.players].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (b.out || 0) - (a.out || 0) || b.dodges - a.dodges || a.i - b.i)
    .map((p, i) => ({ id: p.id, place: i + 1, arrived: !p.out, time: (p.out || end) * DT, dodges: p.dodges, score: p.dodges }));
}
export function bombsRows(r, now) { let m = r.mini; return rowsOf(bombsSim(r, Math.min(now, m.deadline))) }
export function bombsComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'bombs' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = bombsSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __bombsTest = { initial, step, kingHuman, bombsWall, cpuCmd, rowsOf, landT, TICKS, DT, QUEEN_AT, PRINCE_AT, KILLR };

// =============================================================================================
// Vista (canvas 2D, di lato): muro del castello con i pioli, camminamento dei reali in alto,
// cortile in basso con i PNG dei personaggi.
// =============================================================================================
const VX0 = -1.1, VX1 = BW + 1.1, VY0 = -1.3, VY1 = 13.3;
const CHAR_H = 1.6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = ms => (Math.max(0, ms) / 1000).toFixed(1) + ' s';
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const INKS = ['#ff4b5c', '#3b8bff', '#3fd46a', '#ffd23f', '#b46bff', '#ff8a2a', '#ff6fc8', '#38d9ff'];
const THEME = [
  { sky: ['#1b0f3f', '#5a2a6e', '#e0605a', '#ffb45e'], far: '#3a1d4a', stone: [112, 92, 104], mortar: '#3b2a3a', floor: ['#7a5c4c', '#4a3430'], label: 'BASTIONE AL TRAMONTO', torch: 1 },
  { sky: ['#03061a', '#0c1640', '#1e2f72', '#3b4e9c'], far: '#0a1030', stone: [78, 88, 120], mortar: '#1c2140', floor: ['#4a5068', '#262a3c'], label: 'CORTILE DI MEZZANOTTE', torch: 1, stars: 1 }
];
let view = null;

const css = `
.lb-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.lb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.lb-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;font-style:italic;background:linear-gradient(180deg,#fff,#ffd23f 45%,#ff6a3a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #3a0c2a)}
.lb-head p{margin:4px 0 0;opacity:.9;font-size:.9rem}.lb-head p b{color:#ffd23f}
.lb-clock{text-align:right;background:linear-gradient(180deg,#3a1440e6,#160a22e6);border:1px solid #ff9a6a88;border-radius:16px;padding:6px 14px}
.lb-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.lb-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffd23f}
.lb-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:#120a22;border:3px solid #ffd23f;box-shadow:0 0 0 5px #4a1530,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.lb-stage canvas.lb-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.lb-top{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none;z-index:4}
.lb-chip{display:flex;align-items:center;gap:4px;padding:2px 9px 2px 2px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 0 #0005,0 4px 12px #0006;color:#fff;font-weight:1000;text-shadow:0 1px 2px #0009;font-size:.9rem;transition:transform .2s,filter .3s,opacity .3s}
.lb-chip.me{outline:3px solid #fff;outline-offset:2px;transform:scale(1.08)}
.lb-chip.out{filter:grayscale(1) brightness(.6);opacity:.75}
.lb-chip i{font-style:normal}
.lb-av{flex:none;width:26px;height:26px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.9rem}
.lb-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.lb-timer{position:absolute;left:10px;top:44px;z-index:4;pointer-events:none;padding:2px 14px;border-radius:14px;background:#160a22d0;border:2px solid #ffd23f;font:1000 1.35rem ui-monospace,Menlo,monospace;color:#ffd23f;box-shadow:0 4px 14px #0008}
.lb-timer.hot{color:#fff;background:#d8203ad8;border-color:#fff;animation:lb-pulse .5s infinite alternate}
@keyframes lb-pulse{to{transform:scale(1.08)}}
.lb-royals{position:absolute;right:10px;top:44px;z-index:4;display:flex;flex-direction:column;gap:4px;pointer-events:none}
.lb-royals span{display:flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;background:#160a22c8;border:1px solid #ffffff38;font-size:.72rem;font-weight:900;opacity:.55}
.lb-royals span.on{opacity:1;border-color:var(--ink);box-shadow:0 0 10px var(--ink)}
.lb-royals span b{color:var(--ink)}
.lb-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.lb-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #4a1530;text-shadow:0 8px 0 #4a1530,0 0 40px #ff6a3a;animation:lb-beat .9s ease both}
.lb-count span.go{color:#ffd23f}
@keyframes lb-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.lb-banner{position:absolute;left:50%;top:clamp(130px,30%,240px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fff,#ffe9a8);color:#4a1530;box-shadow:0 10px 30px #0008;animation:lb-pop .35s cubic-bezier(.2,1.5,.4,1)}
.lb-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.lb-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a6a);color:#4a0a0a}
.lb-banner.royal{background:linear-gradient(180deg,#fff4fb,var(--ink,#ff8fc4));color:#3a0a2a}
.lb-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
@keyframes lb-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.lb-intro{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);z-index:6;width:min(560px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#3a1440f2,#120a22f2);border:3px solid #ffd23f;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:lb-rise .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes lb-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.lb-intro small{letter-spacing:.2em;font-weight:900;color:#ffd23f;font-size:.62rem}
.lb-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;font-style:italic;color:#fff;text-shadow:0 3px 0 #4a1530}
.lb-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.lb-intro p b{color:#ffd23f}
.lb-cast{display:flex;justify-content:center;gap:10px;margin:8px 0 2px}
.lb-cast div{display:flex;flex-direction:column;align-items:center;width:110px;padding:4px 2px 6px;border-radius:14px;background:#ffffff12;border:2px solid var(--ink);opacity:0;animation:lb-rise .45s cubic-bezier(.2,1.4,.4,1) var(--d) both}
.lb-cast canvas{width:64px;height:64px}
.lb-cast b{font-size:.74rem;line-height:1.1}.lb-cast em{font-style:normal;font-size:.68rem;color:var(--ink);font-weight:1000}
.lb-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#ffffff22 0 28%,#22082a99 70%);border:2px solid #ffffff70;box-shadow:0 6px 18px #0007;touch-action:none}
.lb-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#ffd0f0) 55%,#4a1530);box-shadow:0 4px 12px #0008;pointer-events:none}
.lb-dash{position:absolute;z-index:7;right:16px;bottom:30px;width:112px;height:112px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:conic-gradient(#ffd23f calc(var(--p,1)*1turn),#ffffff40 0);box-shadow:0 6px 0 #4a1530,0 10px 24px #0008}
.lb-dash:before{content:'';position:absolute;inset:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe0b0,#ff7a3a 60%,#a0301a);border:2px solid #ffe6d4}
.lb-dash b{position:relative;z-index:1;line-height:1.05}.lb-dash small{display:block;font-size:.55rem;opacity:.85}
.lb-dash.wait:before{filter:grayscale(.7) brightness(.75)}
.lb-dash:active{transform:translateY(3px)}
.lb-help{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#120a22b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.lb-spect .lb-pad,.lb-spect .lb-dash,.lb-spect .lb-help{display:none}
.lb-wrap .sp-conclude{border-radius:22px}
.lb-plus{display:inline-block;vertical-align:middle;padding:3px 9px;border-radius:10px;background:linear-gradient(180deg,#ff8ae0,#c43fd6);border:2px solid #fff;color:#fff;font-size:.42em;font-style:normal;letter-spacing:.14em;transform:rotate(-6deg);-webkit-text-fill-color:#fff}
.lb-cast-plus div{width:150px}
.lb-kingpic{position:relative;width:72px;height:72px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff7c0,#ffd23f 70%,#a06a10);border:3px solid #fff;font-size:2rem;margin-top:12px}
.lb-kingpic img{width:100%;height:100%;object-fit:contain;object-position:center top;border-radius:50%}
.lb-kingpic i{position:absolute;top:-24px;left:50%;transform:translateX(-50%) rotate(-8deg);font-style:normal;font-size:1.7rem;filter:drop-shadow(0 2px 2px #0008)}
.lb-chip.king{background:linear-gradient(180deg,#ffe46a,#d89a10);color:#3a1a00;text-shadow:none}
.lb-king .lb-pad{opacity:.75}
.lb-king .lb-dash:before{background:radial-gradient(circle at 35% 30%,#fff3b0,#ffc21a 55%,#a0600a)}
@media(pointer:fine){.lb-pad{opacity:.45}.lb-dash{width:96px;height:96px;opacity:.85}}
@media(pointer:coarse){.lb-help{display:none}}
@media(max-width:980px){.lb-head{display:none}.lb-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.lb-chip{font-size:.78rem;padding:2px 7px 2px 2px}.lb-chip .lb-av{width:22px;height:22px}.lb-pad{width:136px;height:136px;left:10px;bottom:14px}.lb-stick{width:54px;height:54px}.lb-dash{width:104px;height:104px;right:10px;bottom:24px}.lb-royals{top:auto;bottom:170px;right:8px}.lb-cast div{width:88px}.lb-cast canvas{width:52px;height:52px}}
@media(max-height:520px) and (orientation:landscape){.lb-head{display:none}.lb-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.lb-pad{width:124px;height:124px;left:12px;bottom:12px}.lb-dash{width:94px;height:94px;bottom:20px}.lb-intro{transform:translateX(-50%) scale(.78);transform-origin:50% 100%;bottom:2%}.lb-chip{font-size:.74rem}.lb-chip .lb-av{width:20px;height:20px}.lb-timer{top:38px;font-size:1.1rem}.lb-royals{top:38px}}
`;

export function bombsDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? bombsSim(v.r, now, v.ctx.uid, v.pending) : bombsSim(v.r, now) }
function amKing(v) { return !!v.kingId && v.kingId === v.ctx.uid }
function active(v) { if (amKing(v)) return !!v.sim && !v.sim.end; let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.out && !v.sim?.end }
const nameOf = (v, id) => v.r.players[id]?.name || 'Concorrente';
// Plus: nome di chi lancia (il Re Miccione è il concorrente estratto).
const royalName = (v, k) => k === 0 && v.kingId ? nameOf(v, v.kingId) + ' (Re Miccione)' : ROYALS[k].name;
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && active(v) }
function inkOf(i) { return INKS[i % INKS.length] }

// Plus: scheda del concorrente estratto come Re Miccione.
function plusIntro(r, ctx) {
  let id = bombsKing(r), ch = ctx.roster?.[r.players[id]?.char], me = id === ctx.uid, nm = esc(r.players[id]?.name || 'Concorrente');
  return `<div class="lb-cast lb-cast-plus"><div style="--ink:#ffd23f;--d:200ms"><span class="lb-kingpic">${ch?.img ? `<img src="${esc(ch.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}<i>👑</i></span><b>${me ? 'TU' : nm}</b><em>IL RE MICCIONE</em></div></div>
<p>${me ? '<b>Sei tu il Re Miccione!</b> Muoviti sul camminamento con A/D o le frecce e <b>lancia le bombe</b> con SPAZIO. Fai saltare tutti per vincere!' : `<b>${nm}</b> è il Re Miccione e lancia le bombe dall’alto. <b>Scappa a destra e sinistra</b>, SCATTO con SPAZIO.`} Regina Scintilla arriva a 0:45, Principino Botto a 0:25. Se il Re fa saltare tutti vince lui; se resti in piedi fino alla fine stai davanti al Re.</p>`;
}

export function bombsView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    bombsDispose();
    if (!document.getElementById('lb-style')) { let st = document.createElement('style'); st.id = 'lb-style'; st.textContent = css; document.head.append(st) }
    let W = wallOf(r), TH = BOMBS_THEMES[W.theme], list = ids(r);
    ctx.app.innerHTML = `<section class="lb-wrap"><header class="lb-head"><div><small class="eyebrow">STAR PARTY · ${esc(TH.name.toUpperCase())}</small><h1>Lancia-bombe a tradimento!${r.plus ? ' <span class="lb-plus">PLUS</span>' : ''}</h1><p>${r.plus ? 'Un concorrente è il <b>Re Miccione</b> e lancia le bombe · <b>resisti fino alla fine</b>' : 'Schiva le bombe che rimbalzano tra i pioli · <b>vince l’ultimo rimasto</b>'}</p></div><div class="lb-clock"><small>TEMPO</small><b id="lb-clock">00:00</b></div></header>
<div class="lb-stage" id="lb-stage"><canvas class="lb-cv" id="lb-cv"></canvas>
<div class="lb-top" id="lb-top"></div><div class="lb-timer" id="lb-timer">1:30</div><div class="lb-royals" id="lb-royals"></div>
<div class="lb-intro" id="lb-intro"><small>STAR PARTY · MINIGIOCO · ${TH.icon} ${esc(TH.name.toUpperCase())}</small><h2>💣 LANCIA-BOMBE A TRADIMENTO!${r.plus ? ' <span class="lb-plus">PLUS</span>' : ''}</h2>
${r.plus ? plusIntro(r, ctx) : `<div class="lb-cast">${ROYALS.map((D, k) => `<div style="--ink:${D.ink};--d:${300 + k * 450}ms"><canvas data-royal="${k}" width="128" height="128"></canvas><b>${esc(D.name)}</b><em>${k === 0 ? 'subito' : k === 1 ? 'a 0:45' : 'a 0:25'}</em></div>`).join('')}</div>
<p>Le bombe rimbalzano tra i pioli come in un flipper: <b>scappa a destra e sinistra</b>. Se ti esplode addosso sei fuori! <b>SCATTO</b> con SPAZIO. Vince l’ultimo rimasto.</p>`}</div>
<div class="lb-count" id="lb-count"><span>3</span></div><div class="lb-banner" id="lb-banner"></div>
<div class="lb-pad" id="lb-pad" role="application" aria-label="Movimento"><div class="lb-stick" id="lb-stick"></div></div>
<button class="lb-dash" id="lb-dash" aria-label="Scatto"><b>SCATTO<small>SPAZIO</small></b></button>
<p class="lb-help">A/D o frecce ← → per correre · SPAZIO scatto · schiva le bombe!</p>
</div></section>`;
    let stage = ctx.app.querySelector('#lb-stage'), canvas = stage.querySelector('#lb-cv');
    let v = view = { key: m.crownKey, r, ctx, kingId: r.plus ? bombsKing(r) : '', stage, canvas, g: canvas.getContext('2d'), W, th: THEME[W.theme], imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, dashUntil: 0, raf: 0, lastFrame: 0, disp: new Map(), rdisp: [], bdisp: new Map(), fx: [], parts: [], scorch: [], boomSeen: -1, outSeen: 0, throwSeen: -1, count: -1, shake: 0, hudAt: 0, w: 0, h: 0, dpr: 1, bot: /lbbot/.test(location.hash), time: 0, recapShown: false, endShown: false, pegFlash: [], royalSeen: 1 };
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    list.forEach((id, i) => {
      let ch = ctx.roster?.[r.players[id]?.char], img = null;
      if (ch?.img) { img = new Image(); img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { if (ch.marbleImg && img.src !== ch.marbleImg) img.src = ch.marbleImg; else img.failed = true }; img.src = ch.img }
      v.imgs[id] = { img, icon: ch?.icon || '★', src: ch?.img || '', color: inkOf(i) };
    });
    stage.querySelector('#lb-pad').style.setProperty('--ink', v.imgs[ctx.uid]?.color || '#ffd0f0');
    stage.querySelectorAll('canvas[data-royal]').forEach(c => { let g = c.getContext('2d'), k = +c.dataset.royal; g.translate(64, 118); g.scale(44, 44); drawRoyal(g, k, { t: k * .7, look: 0, mood: 1, walk: 0 }) });
    buildSprites(v);
    if (amKing(v)) { stage.classList.add('lb-king'); let db = stage.querySelector('#lb-dash'); db.setAttribute('aria-label', 'Lancia'); db.innerHTML = '<b>LANCIA<small>SPAZIO</small></b>'; stage.querySelector('.lb-help').textContent = 'A/D o frecce ← → per muovere il Re · SPAZIO lancia la bomba!' }
    if (!playing(v)) stage.classList.add('lb-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    sharedPad({ pad: stage.querySelector('#lb-pad'), stick: stage.querySelector('#lb-stick'), on, axis: 'x', tuning: { travel: .42, look: .336, dead: .12, curve: 1 }, set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    on(stage.querySelector('#lb-dash'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressDash(v) }, { passive: false });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (KEYS[e.code] !== undefined || e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'KeyJ' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) pressDash(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    on(stage, 'pointerdown', () => unlockAudio(v));
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) bombsDispose(); return }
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
function pressDash(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && me.cd > curTick(v) + 1) { v.stage.querySelector('#lb-dash')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
  v.dashUntil = curTick(v) + 2; if (!amKing(v)) sfx(v, 'dash');
}
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), x = 0;
  for (let c in KEYS) if (v.keys.has(c)) x += KEYS[c];
  if (!x) x = v.padX;
  let mask = bombsMaskFor(x, cur + 1 <= v.dashUntil);
  if (v.bot && v.sim && amKing(v)) { // pilota automatico del Re (Plus): va verso un concorrente e lancia
    let R = v.sim.royals[0], tg = v.sim.players.filter(p => !p.out).sort((a, b) => Math.abs(a.x - R.x) - Math.abs(b.x - R.x))[0], d = tg ? tg.x - R.x : 0;
    mask = bombsMaskFor(Math.abs(d) < .3 ? 0 : Math.sign(d), cur % 4 < 2);
  } else if (v.bot && v.sim) { // pilota automatico solo per i test (#lbbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && !me.out) { let c = cpuCmd(v.r, v.sim, { ...me, skill: 1, cmd: me.cmd || { dir: 0, k: 1, dash: false } }, v.sim.tick + 1); mask = bombsMaskFor(c.dir * c.k, c.dash) }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Lancia-bombe: invio comandi', e) } }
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
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('bombs', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'boom') { noise('lowpass', 1600, 60, .9, 1.4); tone('sine', 120, 38, .7, .9); noise('bandpass', 3000, 400, .25, .4, 0, 1) }
  else if (kind === 'tink') { tone('triangle', 1700 + Math.random() * 600, 1300, .08, .12) }
  else if (kind === 'spring') { tone('sine', 260, 720, .18, .3); tone('square', 520, 1040, .1, .05, .02) }
  else if (kind === 'throw') { noise('bandpass', 400, 1800, .3, .35, 0, 1.2); noise('highpass', 5000, 3000, .5, .08, .1) }
  else if (kind === 'dash') { noise('bandpass', 600, 2400, .25, .3, 0, 1.4); tone('square', 240, 480, .15, .06) }
  else if (kind === 'out') { tone('sine', 900, 180, .7, .25, .1); tone('triangle', 700, 140, .6, .12, .12) }
  else if (kind === 'royal') { [392, 523, 659, 784].forEach((f, i) => tone('square', f, f, .18, .09, i * .11)); tone('triangle', 196, 196, .6, .18, .44) }
  else if (kind === 'laugh') { [0, .14, .28].forEach(d => tone('square', 260, 200, .1, .07, d)) }
  else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .22, .3, i * .1)) }
}

// ---------------------------------------------------------------------------------------------
// Sprite e sfondo pre-disegnato
// ---------------------------------------------------------------------------------------------
function mkCanvas(w, h) { let c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
function radial(size, stops) { let c = mkCanvas(size, size), g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([k, col]) => gr.addColorStop(k, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size); return c }
function buildSprites(v) {
  v.spr = {
    glow: radial(64, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,240,200,.8)'], [1, 'rgba(255,200,120,0)']]),
    fire: radial(64, [[0, 'rgba(255,255,230,1)'], [.25, 'rgba(255,220,90,.95)'], [.55, 'rgba(255,110,30,.75)'], [1, 'rgba(200,40,10,0)']]),
    smoke: radial(64, [[0, 'rgba(70,60,70,.75)'], [.6, 'rgba(50,40,55,.4)'], [1, 'rgba(40,30,45,0)']]),
    shadow: radial(64, [[0, 'rgba(0,0,0,.55)'], [.6, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']]),
    danger: radial(64, [[0, 'rgba(255,60,40,.55)'], [.7, 'rgba(255,40,30,.25)'], [1, 'rgba(255,30,20,0)']]),
    spark: radial(32, [[0, 'rgba(255,255,255,1)'], [.3, 'rgba(255,230,120,.9)'], [1, 'rgba(255,120,40,0)']])
  };
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.dpr = dpr;
  v.canvas.width = Math.round(v.w * dpr); v.canvas.height = Math.round(v.h * dpr);
  let portrait = v.h > v.w * 1.1, top = v.w < 560 ? 76 : 70, bottom = portrait ? 180 : 6;
  // in verticale si tagliano le torri ai lati e personaggi e bombe si disegnano un po' più grandi
  let x0 = portrait ? -.3 : VX0, x1 = portrait ? BW + .3 : VX1;
  let z = Math.min(v.w / (x1 - x0), (v.h - top - bottom) / (VY1 - VY0));
  let ox = (v.w - (x1 - x0) * z) / 2 - x0 * z, oy = top + ((v.h - top - bottom) - (VY1 - VY0) * z) * (portrait ? .45 : .5) - VY0 * z;
  v.z = z; v.ox = ox; v.oy = oy; v.portrait = portrait; v.cs = portrait ? 1.3 : 1;
  buildBg(v);
}
const X = (v, x) => v.ox + x * v.z + v.shx, Y = (v, y) => v.oy + y * v.z + v.shy;

function buildBg(v) {
  let w = v.w, h = v.h, dpr = v.dpr, c = mkCanvas(w * dpr, h * dpr), g = c.getContext('2d'), th = v.th, z = v.z;
  g.scale(dpr, dpr);
  const x = q => v.ox + q * z, y = q => v.oy + q * z;
  let rnd = (() => { let s = 7 + v.W.theme * 101; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 } })();
  // cielo
  let gr = g.createLinearGradient(0, 0, 0, y(FL)); th.sky.forEach((col, i) => gr.addColorStop(i / (th.sky.length - 1), col)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  if (th.stars) { for (let i = 0; i < 140; i++) { g.globalAlpha = .3 + rnd() * .7; g.fillStyle = '#fff'; let s = rnd() * 1.6 + .4; g.fillRect(rnd() * w, rnd() * y(3), s, s) } g.globalAlpha = 1; let mx = w * .82, my = Math.max(30, y(-.2)); let mg = g.createRadialGradient(mx, my, 0, mx, my, z * 2.2); mg.addColorStop(0, 'rgba(255,250,220,.95)'); mg.addColorStop(.25, 'rgba(255,245,200,.85)'); mg.addColorStop(.3, 'rgba(200,210,255,.25)'); mg.addColorStop(1, 'rgba(120,140,255,0)'); g.fillStyle = mg; g.beginPath(); g.arc(mx, my, z * 2.2, 0, TAU); g.fill() }
  else { let sx = w * .78, sy = y(.6); let sg = g.createRadialGradient(sx, sy, 0, sx, sy, z * 5); sg.addColorStop(0, 'rgba(255,240,180,.95)'); sg.addColorStop(.15, 'rgba(255,200,120,.7)'); sg.addColorStop(1, 'rgba(255,120,80,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, y(FL)) }
  // castello lontano (sagome)
  g.fillStyle = th.far;
  for (let i = -2; i < 14; i++) { let bx = x(i * 2.1 - 1), bw = z * (1 + rnd() * .9), bh = z * (1.2 + rnd() * 2.2), base = y(CAT + .6); g.fillRect(bx, base - bh, bw, bh + 4); if (rnd() < .5) { g.beginPath(); g.moveTo(bx - z * .15, base - bh); g.lineTo(bx + bw / 2, base - bh - z * (1 + rnd())); g.lineTo(bx + bw + z * .15, base - bh); g.fill() } else for (let k = 0; k < 3; k++) g.fillRect(bx + k * bw / 3, base - bh - z * .3, bw / 5, z * .3) }
  // muro di pietra
  let wl = x(0), wr = x(BW), wt = y(CAT + .5), wb = y(FL);
  let [sr, sg2, sb] = th.stone, bh2 = z * .62, bw2 = z * 1.25;
  g.fillStyle = th.mortar; g.fillRect(wl, wt, wr - wl, wb - wt);
  for (let row = 0, yy = wt; yy < wb; row++, yy += bh2) {
    for (let xx = wl - (row % 2) * bw2 / 2; xx < wr; xx += bw2) {
      let k = .82 + rnd() * .3, l = Math.max(wl, xx + 1.5), rr = Math.min(wr, xx + bw2 - 1.5);
      g.fillStyle = `rgb(${sr * k | 0},${sg2 * k | 0},${sb * k | 0})`; g.fillRect(l, yy + 1.5, rr - l, bh2 - 3);
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(l, yy + 1.5, rr - l, Math.max(1, bh2 * .18));
    }
  }
  // decorazione incisa: rombi tenui tra le file dei pioli
  g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(1, z * .06);
  for (let r = 0; r < ROWS.length - 1; r++) { let odd = r % 2; for (let k = 0; k < 8; k++) { let x0 = (odd ? 2.8 : 1.6) + k * 2.4; if (x0 > BW - 1) continue; let x1 = x0 + (odd ? -1.2 : 1.2); g.beginPath(); g.moveTo(x(x0), y(ROWS[r] + .45)); g.lineTo(x(x1), y(ROWS[r + 1] - .45)); g.stroke(); g.beginPath(); g.moveTo(x(x0), y(ROWS[r] + .45)); g.lineTo(x(x0 + (x0 - x1)), y(ROWS[r + 1] - .45)); g.stroke() } }
  // stendardi reali appesi sotto il camminamento
  for (let k = 0; k < 4; k++) { let bx = x(2.3 + k * 5.13), bt = y(CAT + .55), bwid = z * .9, bht = z * 1.25; g.fillStyle = k % 2 ? '#7a1a4a' : '#3a2a7e'; g.beginPath(); g.moveTo(bx - bwid / 2, bt); g.lineTo(bx + bwid / 2, bt); g.lineTo(bx + bwid / 2, bt + bht); g.lineTo(bx, bt + bht * .78); g.lineTo(bx - bwid / 2, bt + bht); g.fill(); g.fillStyle = '#ffd23f'; g.font = `${z * .5}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💣', bx, bt + bht * .42) }
  // ombra in basso sul muro
  let sh = g.createLinearGradient(0, y(FL - 1.4), 0, wb); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = sh; g.fillRect(wl, y(FL - 1.4), wr - wl, wb - y(FL - 1.4));
  // incavi dei pioli
  for (let q of v.W.pegs) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x(q.x), y(q.y) + z * .05, z * (PR + .14), 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = Math.max(1, z * .04); g.stroke() }
  // torri ai lati
  for (let side of [0, 1]) {
    let tx0 = side ? x(BW) : x(VX0 - 1), tx1 = side ? x(VX1 + 1) : x(0), tg = g.createLinearGradient(tx0, 0, tx1, 0);
    tg.addColorStop(0, side ? 'rgba(40,24,40,1)' : 'rgba(30,18,30,1)'); tg.addColorStop(1, side ? 'rgba(20,12,22,1)' : 'rgba(54,34,52,1)');
    g.fillStyle = tg; g.fillRect(tx0, y(CAT - .9), tx1 - tx0, y(FL) - y(CAT - .9));
    for (let k = 0; k < 3; k++) g.fillRect(side ? tx0 + k * z * .45 : tx1 - z * .3 - k * z * .45, y(CAT - 1.3), z * .3, z * .45);
    g.fillStyle = 'rgba(255,255,255,.06)'; for (let yy = y(CAT); yy < y(FL); yy += z * .62) g.fillRect(tx0, yy, tx1 - tx0, 1.2);
  }
  // camminamento
  let ct = y(CAT), cb = y(CAT + .55), cg = g.createLinearGradient(0, ct, 0, cb); cg.addColorStop(0, '#9a6a3a'); cg.addColorStop(.25, '#6e4424'); cg.addColorStop(1, '#3a2010');
  g.fillStyle = cg; g.fillRect(x(-.2), ct, x(BW + .2) - x(-.2), cb - ct);
  g.fillStyle = '#ffd23f'; g.fillRect(x(-.2), ct, x(BW + .2) - x(-.2), Math.max(2, z * .07));
  for (let k = 0; k < 40; k++) { let px = x(-.2 + k * .55); if (px > x(BW + .2)) break; g.fillStyle = k % 2 ? '#ffd23f' : '#7a1a4a'; g.fillRect(px, cb - z * .16, z * .55, z * .16) }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x(-.2), cb, x(BW + .2) - x(-.2), z * .12);
  // cortile
  let fg = g.createLinearGradient(0, y(FL), 0, h); fg.addColorStop(0, th.floor[0]); fg.addColorStop(1, th.floor[1]); g.fillStyle = fg; g.fillRect(0, y(FL), w, h - y(FL));
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, y(FL), w, Math.max(2, z * .06));
  for (let row = 0; row < 6; row++) { let yy = y(FL + .2 + row * .5); if (yy > h) break; for (let xx = -((row % 2) * z * .45); xx < w; xx += z * .9) { g.fillStyle = `rgba(0,0,0,${.12 + rnd() * .1})`; g.beginPath(); g.ellipse(xx + z * .45, yy + z * .22, z * .4, z * .18, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.ellipse(xx + z * .42, yy + z * .17, z * .3, z * .1, 0, 0, TAU); g.fill() } }
  v.bg = c;
}

// ---------------------------------------------------------------------------------------------
// Reali bomba (disegno originale). Coordinate locali: piedi a (0,0), 1 unità ≈ un'unità di mondo.
// ---------------------------------------------------------------------------------------------
const ROYAL_LOOK = [
  { body: ['#5b4bb0', '#231654', '#0c0624'], s: 1, foot: '#8a1a2a' },
  { body: ['#c0478e', '#6a1648', '#2a0618'], s: .92, foot: '#ff6fb0' },
  { body: ['#3fb0b0', '#17606a', '#06242a'], s: .72, foot: '#ffffff' }
];
function bombBody(g, cx, cy, r, cols) {
  let gr = g.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r); gr.addColorStop(0, cols[0]); gr.addColorStop(.55, cols[1]); gr.addColorStop(1, cols[2]);
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cx - r * .38, cy - r * .45, r * .22, r * .13, -.6, 0, TAU); g.fill();
}
function fuse(g, x0, y0, t, col) {
  g.strokeStyle = '#d9c7a0'; g.lineWidth = .07; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + .18, y0 - .2, x0 + .1 + Math.sin(t * 6) * .03, y0 - .38); g.stroke();
  let sx = x0 + .1 + Math.sin(t * 6) * .03, sy = y0 - .4, f = .5 + .5 * Math.sin(t * 40);
  g.fillStyle = col; g.globalAlpha = .55; g.beginPath(); g.arc(sx, sy, .14 + f * .06, 0, TAU); g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#fff8d0'; g.beginPath(); g.arc(sx, sy, .06, 0, TAU); g.fill();
  g.strokeStyle = '#ffd23f'; g.lineWidth = .025; for (let i = 0; i < 4; i++) { let a = t * 9 + i * 1.6; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a) * .2, sy + Math.sin(a) * .2); g.stroke() }
}
function crown(g, cx, top, w, h, gold, gem, tilt = 0) {
  g.save(); g.translate(cx, top + h); g.rotate(tilt);
  let gr = g.createLinearGradient(0, -h, 0, 0); gr.addColorStop(0, '#fff2a0'); gr.addColorStop(.5, gold); gr.addColorStop(1, '#a06a10'); g.fillStyle = gr;
  g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -h * .55);
  let pts = 5; for (let i = 0; i < pts; i++) { let x0 = -w / 2 + w * i / (pts - 1); g.lineTo(x0, -h); if (i < pts - 1) g.lineTo(x0 + w / (pts - 1) / 2, -h * .5) }
  g.lineTo(w / 2, 0); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(90,50,0,.6)'; g.lineWidth = .03; g.stroke();
  for (let i = 0; i < pts; i++) { let x0 = -w / 2 + w * i / (pts - 1); g.fillStyle = '#fff6c0'; g.beginPath(); g.arc(x0, -h, .045, 0, TAU); g.fill() }
  g.fillStyle = gem; for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(i * w * .28, -h * .25, .055, 0, TAU); g.fill() }
  g.restore();
}
// st: { t: tempo, look: -1..1, mood: 0 calmo / 1 ghigno / 2 mira, walk: fase, hold: 0..1 (bomba sopra la testa), wind: 0..1 }
export function drawRoyal(g, k, st) {
  let L = ROYAL_LOOK[k], s = L.s, t = st.t || 0, R = .78 * s, cy = -.28 - R, bob = st.walk ? Math.abs(Math.sin(st.walk)) * .06 : Math.sin(t * 3) * .025;
  g.save(); g.translate(0, -bob);
  // mantello (re) / strascico (regina) / sciarpa al vento (principe)
  if (k === 0) { g.fillStyle = '#8a1030'; g.beginPath(); g.moveTo(-R * .8, cy - R * .5); g.quadraticCurveTo(-R * 1.25, cy + R * .6, -R * 1.05 + Math.sin(t * 3) * .05, -.05); g.lineTo(R * 1.05 + Math.sin(t * 3 + 1) * .05, -.05); g.quadraticCurveTo(R * 1.25, cy + R * .6, R * .8, cy - R * .5); g.fill(); g.fillStyle = '#ffd23f'; g.fillRect(-R * 1.08, -.12, R * 2.16, .07) }
  if (k === 1) { g.fillStyle = '#ff8fc4'; g.beginPath(); g.moveTo(-R * .6, cy + R * .3); g.quadraticCurveTo(-R * 1.3, -.05, -R * 1.2, 0); g.lineTo(R * 1.2, 0); g.quadraticCurveTo(R * 1.3, -.05, R * .6, cy + R * .3); g.fill() }
  // piedi
  let ph = st.walk || 0, f1 = st.walk ? Math.max(0, Math.sin(ph)) * .12 : 0, f2 = st.walk ? Math.max(0, -Math.sin(ph)) * .12 : 0;
  g.fillStyle = L.foot; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = .03;
  g.beginPath(); g.ellipse(-R * .42, -.1 - f1, R * .3, .13, 0, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(R * .42, -.1 - f2, R * .3, .13, 0, 0, TAU); g.fill(); g.stroke();
  // corpo
  bombBody(g, 0, cy, R, L.body);
  // cintura / collana / sciarpa
  if (k === 0) { g.fillStyle = '#e0a82a'; g.save(); g.beginPath(); g.arc(0, cy, R, 0, TAU); g.clip(); g.fillRect(-R, cy + R * .45, R * 2, R * .2); g.restore(); g.fillStyle = '#fff2a0'; g.fillRect(-R * .13, cy + R * .42, R * .26, R * .26); g.fillStyle = '#e0a82a'; g.fillRect(-R * .07, cy + R * .48, R * .14, R * .14) }
  if (k === 1) { g.fillStyle = '#fff6f0'; for (let i = -4; i <= 4; i++) { let a = i * .26; g.beginPath(); g.arc(Math.sin(a) * R * .8, cy + R * .74 - (1 - Math.cos(a)) * R * .55, R * .06, 0, TAU); g.fill() } }
  if (k === 2) { g.fillStyle = '#ff8a2a'; g.beginPath(); g.ellipse(0, cy + R * .7, R * .75, R * .2, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; for (let i = -2; i <= 2; i++) g.fillRect(i * R * .3 - R * .06, cy + R * .55, R * .1, R * .3); g.fillStyle = '#ff8a2a'; g.save(); g.translate(R * .55, cy + R * .7); g.rotate(.5 + Math.sin(t * 7) * .25); g.fillRect(0, -.05, R * .8, R * .18); g.restore() }
  // viso
  let lx = clamp(st.look || 0, -1, 1) * R * .12, ey = cy - R * .12, ex = R * .3, mood = st.mood || 0;
  g.fillStyle = '#fff'; for (let sgn of [-1, 1]) { g.beginPath(); g.ellipse(sgn * ex + lx * .5, ey, R * .17, R * .23, 0, 0, TAU); g.fill() }
  g.fillStyle = k === 1 ? '#5a0a3a' : '#0a0a18'; for (let sgn of [-1, 1]) { g.beginPath(); g.ellipse(sgn * ex + lx, ey + R * .04, R * .08, R * .12, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(sgn * ex + lx - R * .03, ey - R * .02, R * .03, 0, TAU); g.fill(); g.fillStyle = k === 1 ? '#5a0a3a' : '#0a0a18' }
  // sopracciglia: arrabbiate quando mira
  g.strokeStyle = k === 1 ? '#2a0418' : '#000'; g.lineWidth = R * .07; g.lineCap = 'round';
  let ang = mood === 2 ? .45 : mood === 1 ? .2 : -.08;
  for (let sgn of [-1, 1]) { g.beginPath(); g.moveTo(sgn * (ex + R * .18), ey - R * .3 - ang * R * .2); g.lineTo(sgn * (ex - R * .14), ey - R * .3 + ang * R * .2); g.stroke() }
  if (k === 1) { g.lineWidth = R * .035; for (let sgn of [-1, 1]) for (let j = 0; j < 3; j++) { g.beginPath(); g.moveTo(sgn * (ex + R * .1 + j * R * .04), ey - R * .17); g.lineTo(sgn * (ex + R * .2 + j * R * .06), ey - R * .27); g.stroke() } }
  // bocca
  let my = cy + R * .3;
  if (k === 0) {
    g.fillStyle = '#3a0a0a'; g.beginPath(); g.ellipse(0, my + R * .05, R * .2, R * (mood ? .14 : .07), 0, 0, PI); g.fill();
    // baffoni bianchi arricciati
    g.fillStyle = '#f4f0e8'; for (let sgn of [-1, 1]) { g.beginPath(); g.moveTo(0, my - R * .08); g.quadraticCurveTo(sgn * R * .35, my - R * .25, sgn * R * .55, my - R * .02); g.quadraticCurveTo(sgn * R * .68, my - R * .14, sgn * R * .6, my - R * .24); g.quadraticCurveTo(sgn * R * .78, my - R * .02, sgn * R * .5, my + R * .06); g.quadraticCurveTo(sgn * R * .25, my + R * .02, 0, my + R * .01); g.fill() }
  } else if (k === 1) {
    g.fillStyle = '#ff3a7a'; g.beginPath(); g.ellipse(0, my, R * .16, R * (mood ? .09 : .05), 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,120,170,.45)'; for (let sgn of [-1, 1]) { g.beginPath(); g.ellipse(sgn * R * .55, my - R * .12, R * .13, R * .08, 0, 0, TAU); g.fill() }
  } else {
    g.fillStyle = '#2a0a0a'; g.beginPath(); g.arc(0, my - R * .04, R * .2, .1, PI - .1); g.fill(); g.fillStyle = '#fff'; g.fillRect(-R * .08, my - R * .02, R * .16, R * .07);
    g.fillStyle = 'rgba(120,60,30,.55)'; for (let sgn of [-1, 1]) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(sgn * (R * .48 + (j % 2) * R * .08), my - R * .18 + j * R * .06, R * .03, 0, TAU); g.fill() }
  }
  // corona / tiara / coroncina storta + miccia
  let top = cy - R;
  if (k === 0) { crown(g, 0, top - R * .38, R * 1.05, R * .5, '#ffc21a', '#e0203a'); fuse(g, 0, top - R * .4, t, '#ffb040') }
  else if (k === 1) { crown(g, 0, top - R * .2, R * .75, R * .3, '#ffd8f0', '#ff2a7a'); g.fillStyle = '#ff2a7a'; g.beginPath(); let hx = 0, hy = top - R * .36, hs = R * .12; g.moveTo(hx, hy + hs); g.bezierCurveTo(hx - hs * 2, hy - hs * .5, hx - hs * .6, hy - hs * 1.8, hx, hy - hs * .6); g.bezierCurveTo(hx + hs * .6, hy - hs * 1.8, hx + hs * 2, hy - hs * .5, hx, hy + hs); g.fill(); fuse(g, R * .45, top + R * .12, t, '#ff7ab8') }
  else { crown(g, R * .2, top - R * .28, R * .7, R * .38, '#ffd23f', '#3fe0d0', .35); fuse(g, -R * .35, top + R * .1, t, '#7ff3e8') }
  // mani (guanti) ed eventuale bomba sopra la testa
  let hold = st.hold || 0, wind = st.wind || 0;
  g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = .03;
  if (hold > 0) {
    let by = top - R * .55 - .45 * hold + wind * .15, bx = -wind * .35 * (st.face || 1);
    drawBomb(g, bx, by, .36, k, t, 0);
    for (let sgn of [-1, 1]) { g.beginPath(); g.arc(bx + sgn * .34, by + .12, .13, 0, TAU); g.fill(); g.stroke() }
  } else for (let sgn of [-1, 1]) { g.beginPath(); g.arc(sgn * (R + .08), cy + R * .25 + Math.sin(t * 4 + sgn) * .04, .13, 0, TAU); g.fill(); g.stroke() }
  g.restore();
}
const BOMB_BAND = ['#ffc21a', '#ff5fa8', '#3fe0d0'];
function drawBomb(g, x, y, r, k, t, spin) {
  g.save(); g.translate(x, y); g.rotate(spin);
  bombBody(g, 0, 0, r, ['#5a5468', '#1c1828', '#050408']);
  g.strokeStyle = BOMB_BAND[k]; g.lineWidth = r * .22; g.beginPath(); g.arc(0, 0, r * .78, -2.4, -.75); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-r * .28, r * .05, r * .13, r * .17, 0, 0, TAU); g.ellipse(r * .28, r * .05, r * .13, r * .17, 0, 0, TAU); g.fill();
  g.fillStyle = '#000'; g.beginPath(); g.arc(-r * .26, r * .1, r * .07, 0, TAU); g.arc(r * .3, r * .1, r * .07, 0, TAU); g.fill();
  g.strokeStyle = '#000'; g.lineWidth = r * .08; g.beginPath(); g.moveTo(-r * .45, -r * .16); g.lineTo(-r * .12, -r * .05); g.moveTo(r * .45, -r * .16); g.lineTo(r * .12, -r * .05); g.stroke();
  g.fillStyle = '#8a8a9a'; g.fillRect(-r * .2, -r * 1.12, r * .4, r * .22);
  g.restore();
  fuse(g, x + Math.sin(spin) * r, y - Math.cos(spin) * r * 1.05, t, BOMB_BAND[k]);
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), g = v.g, z = v.z;
  v.time += dt;
  let s = v.sim = mySim(v), started = now >= m.startsAt, intro = !started;
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  let me = s.players.find(p => p.id === ctx.uid);
  events(v, s, me, now);
  v.shake = Math.max(0, v.shake - dt * 2.2); v.shx = (Math.random() - .5) * v.shake * 16; v.shy = (Math.random() - .5) * v.shake * 12;
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(v.bg, v.shx, v.shy, v.w, v.h);
  if (v.shx || v.shy) { g.fillStyle = v.th.sky[0]; if (v.shy > 0) g.fillRect(0, 0, v.w, v.shy); }
  // torce sulle torri
  for (let side of [0, 1]) { let tx = X(v, side ? BW + .55 : -.55), ty = Y(v, 4.2), f = .8 + Math.sin(v.time * 13 + side) * .12 + Math.sin(v.time * 7.3) * .08; g.globalCompositeOperation = 'lighter'; g.drawImage(v.spr.fire, tx - z * .55 * f, ty - z * .9 * f, z * 1.1 * f, z * 1.4 * f); g.globalAlpha = .25; g.drawImage(v.spr.glow, tx - z * 2.5, ty - z * 2.5, z * 5, z * 5); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#3a2410'; g.fillRect(tx - z * .1, ty, z * .2, z * .6) }
  // bruciature a terra
  for (let q of v.scorch) { g.globalAlpha = .55 * clamp(1 - (v.time - q.t) / 30, 0, 1); g.drawImage(v.spr.shadow, X(v, q.x) - z * 1.1, Y(v, FL + .05) - z * .25, z * 2.2, z * .5) } g.globalAlpha = 1;
  // pioli
  for (let i = 0; i < v.W.pegs.length; i++) {
    let q = v.W.pegs[i], px = X(v, q.x), py = Y(v, q.y), hit = s.pegT[i] && s.tick - s.pegT[i] < 6 ? 1 - (s.tick - s.pegT[i]) / 6 : 0;
    if (s.pegT[i] && s.pegT[i] !== v.pegFlash[i]) { v.pegFlash[i] = s.pegT[i]; if (s.tick - s.pegT[i] < 3 && started) sfx(v, q.spring ? 'spring' : 'tink', q.spring ? .6 : .25) }
    if (q.spring) {
      let pulse = 1 + Math.sin(v.time * 5 + i) * .05 + hit * .35, rr = z * PR * 1.25 * pulse;
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = .35 + hit * .5; g.drawImage(v.spr.glow, px - rr * 2.4, py - rr * 2.4, rr * 4.8, rr * 4.8); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#ff3a9a'; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, z * .07); g.stroke();
      g.fillStyle = '#ffe0f0'; g.beginPath(); for (let j = 0; j < 10; j++) { let a = -HPI + j * PI / 5 + v.time, rad = j % 2 ? rr * .3 : rr * .7; g[j ? 'lineTo' : 'moveTo'](px + Math.cos(a) * rad, py + Math.sin(a) * rad) } g.closePath(); g.fill();
    } else {
      let rr = z * PR * (1 + hit * .2), gr = g.createRadialGradient(px - rr * .35, py - rr * .4, rr * .1, px, py, rr);
      gr.addColorStop(0, hit ? '#fffbe0' : '#fff2c0'); gr.addColorStop(.45, v.W.theme ? '#9ab0ff' : '#e8b440'); gr.addColorStop(1, v.W.theme ? '#2a3a7a' : '#7a4a10');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill();
      if (hit) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = hit * .7; g.drawImage(v.spr.glow, px - rr * 2.5, py - rr * 2.5, rr * 5, rr * 5); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
    }
  }
  // reali
  drawRoyals(v, g, s, now, dt);
  // ombre e zona di pericolo delle bombe
  for (let b of s.bombs) {
    let bx = b.x + b.vx * alpha * H, k = clamp((b.y - CAT) / (FL - CAT), 0, 1), low = b.y > LAST_ROW + .2;
    g.globalAlpha = .25 + k * .6; g.drawImage(low ? v.spr.danger : v.spr.shadow, X(v, bx) - z * (low ? KILLR : .5 + k * .4), Y(v, FL + .1) - z * .3, z * (low ? KILLR * 2 : 1 + k * .8), z * .6); g.globalAlpha = 1;
  }
  // concorrenti
  drawPlayers(v, g, s, me, dt, alpha);
  // bombe
  for (let b of s.bombs) {
    let d = v.bdisp.get(b.i), bx = b.x + b.vx * alpha * H, by = b.y + b.vy * alpha * H;
    if (!d) { d = { x: bx, y: by, spin: 0 }; v.bdisp.set(b.i, d) }
    let kk = 1 - Math.exp(-dt / .035); if (Math.hypot(bx - d.x, by - d.y) > 1.5) { d.x = bx; d.y = by } else { d.x += (bx - d.x) * kk; d.y += (by - d.y) * kk }
    d.spin += b.vx * dt * 1.8;
    g.save(); g.translate(X(v, d.x), Y(v, d.y)); g.scale(z * (v.cs > 1 ? 1.15 : 1), z * (v.cs > 1 ? 1.15 : 1)); drawBomb(g, 0, 0, BR * 1.05, b.by, v.time + b.i, d.spin); g.restore();
    if (Math.random() < dt * 30) v.parts.push({ x: d.x + Math.sin(d.spin) * BR * 1.2, y: d.y - BR * 1.4, vx: (Math.random() - .5) * 2, vy: -1 - Math.random(), life: .35, t: 0, kind: 'spark' });
  }
  if (v.bdisp.size > 12) for (let k of [...v.bdisp.keys()]) if (!s.bombs.some(b => b.i === k)) v.bdisp.delete(k);
  drawFx(v, g, dt);
  if (intro) introScene(v, g, now);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
}

function drawRoyals(v, g, s, now, dt) {
  let z = v.z, m = v.r.mini, intro = now < m.startsAt;
  s.royals.forEach((R, k) => {
    let d = v.rdisp[k] || (v.rdisp[k] = { x: R.x, walk: 0, look: 0 });
    if (intro && k === 0) {
      let tau = (now - (m.tourAt || now)) / 1000, drop = clamp(tau / 1.1, 0, 1), y = CAT - (1 - drop * drop) * 9;
      let squash = tau > 1.1 && tau < 1.5 ? Math.sin((tau - 1.1) / .4 * PI) * .18 : 0;
      if (tau > 1.08 && !v.landed) { v.landed = 1; v.shake = .5; sfx(v, 'boom', .5); for (let i = 0; i < 14; i++)v.parts.push({ x: R.x + (Math.random() - .5) * 2, y: CAT, vx: (Math.random() - .5) * 4, vy: -Math.random() * 2, life: .8, t: 0, kind: 'smoke', s: .5 + Math.random() * .5 }) }
      if (tau > 1.6 && !v.laughed) { v.laughed = 1; sfx(v, 'laugh', .8) }
      let juggle = tau > 2 ? 1 : 0;
      g.save(); g.translate(X(v, R.x), Y(v, y)); g.scale(z * v.cs * (1 + squash), z * v.cs * (1 - squash)); drawRoyal(g, 0, { t: v.time, look: Math.sin(v.time * 1.5), mood: tau > 1.4 ? 1 : 0, walk: 0, hold: juggle ? .6 + Math.abs(Math.sin(v.time * 5)) * .6 : 0, face: 1 }); g.restore();
      if (tau > 1.5 && tau < 3.4) speech(v, g, X(v, R.x) + z * 1.2, Y(v, CAT - 2.3), v.kingId ? (amKing(v) ? 'Il Re Miccione sei tu!' : nameOf(v, v.kingId) + ' è il Re Miccione!') : 'Ah ah ah! Chi salta per primo?');
      if (v.kingId) kingTag(v, g, R.x, y);
      // la regina e il principino sbirciano da dietro le torri
      for (let j of [1, 2]) {
        let t0 = j === 1 ? 2.6 : 3.4, pk = clamp((tau - t0) / .4, 0, 1) * clamp((t0 + 2.6 - tau) / .4, 0, 1); if (pk <= 0) continue;
        let px = j === 1 ? -.9 + pk * 1.7 : BW + .9 - pk * 1.7;
        g.save(); g.translate(X(v, px), Y(v, CAT)); g.scale(z * v.cs, z * v.cs); drawRoyal(g, j, { t: v.time + j, look: j === 1 ? 1 : -1, mood: 1, walk: 0 }); g.restore();
        let tag = j === 1 ? 'Regina Scintilla · a 0:45' : 'Principino Botto · a 0:25';
        speech(v, g, X(v, px) + (j === 1 ? z * .6 : -z * .6), Y(v, CAT - (v.portrait && j === 2 ? 3.3 : 2)), tag, j === 1 ? 'l' : 'r', ROYALS[j].ink);
      }
      return;
    }
    if (R.st === 'off') return;
    let dx = R.x - d.x; d.x += dx * (1 - Math.exp(-dt / .05)); if (Math.abs(dx) > 3) d.x = R.x;
    let moving = Math.abs(dx) > .01; d.walk = moving ? d.walk + dt * 12 : 0;
    let tg = R.tg && s.players.find(p => p.id === R.tg), look = tg ? clamp((tg.x - R.x) / 4, -1, 1) : R.face * .5; d.look += (look - d.look) * Math.min(1, dt * 8);
    let human = s.plus && k === 0 && !R.tg, ready = R.bomb < 0 && s.tick - R.t >= ROYALS[k].cool;
    let hold = R.st === 'aim' ? 1 : R.st === 'wind' ? 1 : human ? (ready ? 1 : 0) : R.st === 'cool' && R.bomb < 0 && s.tick - R.t > ROYALS[k].cool - 6 ? .5 : 0;
    let wind = R.st === 'wind' ? clamp((s.tick - R.t) / (human ? KING_WIND : 7), 0, 1) : 0;
    // Plus, vista del Re: linea tratteggiata da dove cadrà la bomba
    if (human && amKing(v) && !s.end) { g.save(); g.setLineDash([z * .2, z * .25]); g.strokeStyle = ready ? 'rgba(255,210,63,.7)' : 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1.5, z * .06); g.beginPath(); g.moveTo(X(v, d.x), Y(v, CAT + .7)); g.lineTo(X(v, d.x), Y(v, ROWS[0] - .2)); g.stroke(); g.restore() }
    g.save(); g.translate(X(v, d.x), Y(v, CAT)); g.scale(z * v.cs, z * v.cs); drawRoyal(g, k, { t: v.time + k, look: d.look, mood: R.st === 'aim' || R.st === 'wind' ? 2 : 1, walk: d.walk, hold, wind, face: R.face }); g.restore();
    if (k === 0 && v.kingId) kingTag(v, g, d.x, CAT);
    // mirino sopra al bersaglio
    if (tg && !tg.out && (R.st === 'aim' || R.st === 'wind')) {
      let pd = v.disp.get(tg.id), px = X(v, pd ? pd.x : tg.x), py = Y(v, FL - CHAR_H * v.cs - .55), rr = z * (.42 + (R.st === 'wind' ? .1 * Math.sin(v.time * 30) : 0));
      g.save(); g.translate(px, py); g.rotate(v.time * 2.5 * (k % 2 ? -1 : 1)); g.strokeStyle = ROYALS[k].ink; g.lineWidth = Math.max(2, z * .07); g.globalAlpha = .9;
      g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.stroke(); for (let j = 0; j < 4; j++) { g.rotate(HPI); g.beginPath(); g.moveTo(rr * .55, 0); g.lineTo(rr * 1.3, 0); g.stroke() } g.restore();
      g.font = `${Math.round(z * .4)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ROYALS[k].icon, px, py);
    }
  });
}
// Plus: ritratto e nome del concorrente sopra al Re Miccione.
function kingTag(v, g, x, y) {
  let z = v.z, a = v.imgs[v.kingId], px = X(v, x), py = Y(v, y - 2.75 * v.cs), rr = z * .42, img = a?.img;
  g.save(); g.fillStyle = '#ffd23f'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill(); g.stroke(); g.clip();
  if (imgOk(img)) { let w = rr * 2, h = w * img.naturalHeight / img.naturalWidth; g.drawImage(img, px - w / 2, py - rr, w, h) }
  else { g.fillStyle = '#3a1a00'; g.font = `${Math.round(rr)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a?.icon || '★', px, py) }
  g.restore();
  let t = amKing(v) ? 'TU' : nameOf(v, v.kingId), fs = Math.max(10, Math.round(z * .3)); g.font = `1000 ${fs}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText('👑 ' + t, px, py - rr - 2); g.fillStyle = '#ffe46a'; g.fillText('👑 ' + t, px, py - rr - 2);
}
function speech(v, g, x, y, text, side = 'l', ink = '#ffd23f') {
  let fs = Math.max(11, Math.round(v.z * .36)); g.font = `900 ${fs}px system-ui,sans-serif`;
  let w = g.measureText(text).width + fs * 1.2, h = fs * 1.8, bx = side === 'l' ? x : x - w; bx = clamp(bx, 4, v.w - w - 4);
  g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.roundRect ? g.roundRect(bx, y - h / 2, w, h, h / 2) : g.rect(bx, y - h / 2, w, h); g.fill(); g.stroke();
  g.fillStyle = '#3a0c2a'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, bx + fs * .6, y + 1);
}
function introScene(v, g, now) {
  let m = v.r.mini, l2 = m.startsAt - now;
  if (l2 < 3400) return;
  // velo leggero per far risaltare la scheda delle regole
  let tau = (now - (m.tourAt || now)) / 1000; if (tau < 3.8) return;
  g.fillStyle = `rgba(10,4,20,${clamp((tau - 3.8) * .5, 0, .35)})`; g.fillRect(0, 0, v.w, v.h);
}

function imgOk(img) { return img && !img.failed && img.complete && img.naturalWidth > 0 }
function drawPlayers(v, g, s, me, dt, alpha) {
  let z = v.z, list = [];
  for (let p of s.players) {
    let d = v.disp.get(p.id), tx = p.out ? p.x : p.x + p.vx * alpha * H;
    if (!d) { d = { x: tx, vx: 0, face: p.face, lean: 0, trail: [], run: 0 }; v.disp.set(p.id, d) }
    let k = 1 - Math.exp(-dt / (p.id === v.ctx.uid ? .03 : .07)); if (Math.abs(tx - d.x) > 3) d.x = tx; else d.x += (tx - d.x) * k;
    d.face = p.face; d.lean += (clamp(p.vx / 14, -.25, .25) - d.lean) * Math.min(1, dt * 10); d.run += Math.abs(p.vx) * dt * 2.2;
    if (s.tick < p.dashUntil && !p.out) { d.trail.unshift({ x: d.x, t: v.time }); if (d.trail.length > 5) d.trail.pop() } else if (d.trail.length && v.time - d.trail[0].t > .08) d.trail.pop();
    list.push([p, d]);
  }
  list.sort((a, b) => (a[0].id === v.ctx.uid) - (b[0].id === v.ctx.uid));
  for (let [p, d] of list) {
    let a = v.imgs[p.id], ink = a.color, h = CHAR_H * z * v.cs, img = a.img, ok = imgOk(img), w = ok ? h * img.naturalWidth / img.naturalHeight : h * .8;
    if (w > h * 1.3) { w = h * 1.3 }
    let fx = X(v, d.x), fy = Y(v, FL + .1);
    if (p.out) {
      let tt = (s.tick - p.out) * DT / 1000 + alpha * H; if (tt > 1.6) continue;
      let ox = p.fly * tt * 5 * z, oy = (-9 * tt + 9 * tt * tt) * z;
      g.save(); g.globalAlpha = clamp(1.6 - tt, 0, 1); g.translate(fx + ox, fy - h / 2 + oy); g.rotate(p.fly * tt * 9); g.filter = 'brightness(.55) sepia(.4)';
      if (ok) g.drawImage(img, -w / 2, -h / 2, w, h); else { g.fillStyle = ink; g.beginPath(); g.arc(0, 0, h * .35, 0, TAU); g.fill() }
      g.restore(); continue;
    }
    // anello colorato
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(fx, fy, z * .55, z * .16, 0, 0, TAU); g.fill();
    g.strokeStyle = ink; g.lineWidth = Math.max(2, z * .08); g.beginPath(); g.ellipse(fx, fy, z * .5, z * .14, 0, 0, TAU); g.stroke();
    for (let q of d.trail) { g.globalAlpha = .25 * clamp(1 - (v.time - q.t) / .15, 0, 1); if (ok) g.drawImage(img, X(v, q.x) - w / 2, fy - h, w, h); } g.globalAlpha = 1;
    let bob = Math.abs(p.vx) > .6 ? Math.abs(Math.sin(d.run * 3)) * z * .08 : 0;
    g.save(); g.translate(fx, fy - bob); g.rotate(d.lean); if (d.face < 0) g.scale(-1, 1);
    if (ok) g.drawImage(img, -w / 2, -h, w, h);
    else { g.fillStyle = ink; g.beginPath(); g.arc(0, -h * .45, h * .35, 0, TAU); g.fill(); g.scale(d.face < 0 ? -1 : 1, 1); g.fillStyle = '#fff'; g.font = `${Math.round(h * .4)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.icon, 0, -h * .45) }
    g.restore();
    if (p.id === v.ctx.uid) { let ty = fy - h - z * .3 - Math.sin(v.time * 5) * z * .08; g.fillStyle = ink; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(fx, ty + z * .25); g.lineTo(fx - z * .2, ty); g.lineTo(fx + z * .2, ty); g.closePath(); g.fill(); g.stroke(); g.font = `1000 ${Math.max(10, Math.round(z * .3))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText('TU', fx, ty - 2); g.fillStyle = '#fff'; g.fillText('TU', fx, ty - 2) }
  }
}

function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', m = v.r.mini;
  if (now < m.startsAt) return;
  for (let q of s.booms) {
    if (q.t <= v.boomSeen) continue;
    if (s.tick - q.t < 20) {
      let near = me && !me.out ? Math.abs(me.x - q.x) : 99;
      boomFx(v, q); v.shake = Math.max(v.shake, near < 3 ? .8 : .4); sfx(v, 'boom', near < 4 ? 1 : .6);
      if (me && !me.out && near < NEAR && near >= KILLR && q.y > LAST_ROW) banner(v, '😅 Per un pelo!', 'Schivata al limite', 900, 'good');
    }
  }
  if (s.booms.length) v.boomSeen = Math.max(v.boomSeen, s.booms.at(-1).t);
  for (let q of s.throws) { if (q.t <= v.throwSeen) continue; if (s.tick - q.t < 10) sfx(v, 'throw', q.tg === ctx.uid ? .9 : .4) }
  if (s.throws.length) v.throwSeen = Math.max(v.throwSeen, s.throws.at(-1).t);
  if (s.outs.length > v.outSeen) {
    for (let q of s.outs.slice(v.outSeen)) if (s.tick - q.t < 30) {
      sfx(v, 'out', q.id === ctx.uid ? 1 : .5);
      if (q.id === ctx.uid) banner(v, '💥 Sei saltato in aria!', 'Ti ha colpito ' + royalName(v, q.by) + ' · ora fai il tifo', 2200, 'bad');
      else if (amKing(v) && q.by === 0 && !s.end) banner(v, '🎯 Hai colpito ' + name(q.id) + '!', 'Restano ' + s.players.filter(p => !p.out).length, 1300, 'good');
      else if (!s.end) banner(v, '💥 ' + name(q.id) + ' è saltato in aria!', 'Restano ' + s.players.filter(p => !p.out).length, 1300);
    }
    v.outSeen = s.outs.length;
  }
  for (let k = v.royalSeen; k < 3; k++) {
    if (s.tick >= ROYALS[k].at && s.tick - ROYALS[k].at < 30) { v.royalSeen = k + 1; sfx(v, 'royal'); let b = banner(v, ROYALS[k].icon + ' Arriva ' + (k === 1 ? 'la ' : 'il ') + ROYALS[k].name + '!', k === 1 ? 'Ora le bombe sono 2!' : 'Tre bombe insieme: occhi aperti!', 2200, 'royal'); b?.style.setProperty('--ink', ROYALS[k].ink) }
    else if (s.tick >= ROYALS[k].at) v.royalSeen = k + 1;
  }
  if (s.end && !v.endShown) {
    v.endShown = true; let live = s.players.filter(p => !p.out);
    if (s.plus) {
      if (!live.length) { banner(v, '👑 ' + (amKing(v) ? 'Hai fatto saltare tutti!' : name(s.kingId) + ' ha fatto saltare tutti!'), 'Il Re Miccione vince la sfida', 2600, amKing(v) ? 'good' : 'royal'); sfx(v, amKing(v) ? 'win' : 'laugh') }
      else { banner(v, '⏱️ Tempo scaduto!', 'In piedi: ' + live.map(p => name(p.id)).join(', '), 2600, 'good'); sfx(v, 'win') }
    }
    else if (live.length === 1) { banner(v, '🏆 ' + (live[0].id === ctx.uid ? 'Sei l’ultimo rimasto!' : name(live[0].id) + ' è l’ultimo rimasto!'), 'Ha resistito a tutte le bombe', 2600, 'good'); sfx(v, 'win') }
    else if (live.length > 1) { banner(v, '⏱️ Tempo scaduto!', 'Sopravvissuti: ' + live.map(p => name(p.id)).join(', '), 2600, 'good'); sfx(v, 'win') }
    else banner(v, '💥 Nessuno è rimasto in piedi!', 'Esplosione finale', 2400, 'bad');
  }
}

function boomFx(v, q) {
  v.fx.push({ kind: 'flash', x: q.x, y: q.y, t: 0, life: .35 });
  v.fx.push({ kind: 'ring', x: q.x, y: q.y, t: 0, life: .5 });
  v.fx.push({ kind: 'fire', x: q.x, y: q.y, t: 0, life: .55 });
  for (let i = 0; i < 22; i++) { let a = -Math.random() * PI, sp = 3 + Math.random() * 7; v.parts.push({ x: q.x, y: q.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .5 + Math.random() * .5, t: 0, kind: 'spark', g: 1 }) }
  for (let i = 0; i < 10; i++) v.parts.push({ x: q.x + (Math.random() - .5), y: q.y - Math.random() * .6, vx: (Math.random() - .5) * 2, vy: -1 - Math.random() * 1.5, life: 1.2 + Math.random() * .8, t: 0, kind: 'smoke', s: .6 + Math.random() * .7 });
  if (q.y > FL - 1) { v.scorch.push({ x: q.x, t: v.time }); if (v.scorch.length > 24) v.scorch.shift() }
}
function drawFx(v, g, dt) {
  let z = v.z;
  v.fx = v.fx.filter(f => (f.t += dt) < f.life);
  for (let f of v.fx) {
    let k = f.t / f.life, x = X(v, f.x), y = Y(v, f.y);
    if (f.kind === 'flash') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k; let rr = z * KILLR * (1 + k * 1.2) * 1.4; g.drawImage(v.spr.glow, x - rr, y - rr, rr * 2, rr * 2); g.globalCompositeOperation = 'source-over' }
    else if (f.kind === 'fire') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k * k; let rr = z * KILLR * (.6 + k * .9); g.drawImage(v.spr.fire, x - rr, y - rr * 1.2, rr * 2, rr * 2); g.globalCompositeOperation = 'source-over' }
    else if (f.kind === 'ring') { g.globalAlpha = 1 - k; g.strokeStyle = '#fff2c0'; g.lineWidth = z * .12 * (1 - k) + 1; g.beginPath(); g.ellipse(x, y, z * KILLR * (.4 + k * 1.4), z * KILLR * (.4 + k * 1.4) * .55, 0, 0, TAU); g.stroke() }
  }
  g.globalAlpha = 1;
  v.parts = v.parts.filter(p => (p.t += dt) < p.life);
  if (v.parts.length > 400) v.parts.splice(0, v.parts.length - 400);
  for (let p of v.parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 12 * dt; if (p.kind === 'smoke') { p.vx *= .97; p.vy *= .98 }
    let k = p.t / p.life;
    if (p.kind === 'spark') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k; let rr = z * .16; g.drawImage(v.spr.spark, X(v, p.x) - rr, Y(v, p.y) - rr, rr * 2, rr * 2); g.globalCompositeOperation = 'source-over' }
    else { g.globalAlpha = (1 - k) * .8; let rr = z * p.s * (1 + k * 1.5); g.drawImage(v.spr.smoke, X(v, p.x) - rr, Y(v, p.y) - rr, rr * 2, rr * 2) }
  }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------------------------
function avatar(v, id) { let a = v.imgs[id]; return `<span class="lb-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.lb-wrap')?.querySelector(sel);
  let el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), left = s.end ? Math.max(0, BOMBS_MS - s.end * DT) : now < m.startsAt ? BOMBS_MS : Math.max(0, m.deadline - now);
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  let cl = q('#lb-clock'); if (cl && cl.textContent !== mm) cl.textContent = mm;
  let tm = q('#lb-timer'), sec = Math.ceil(left / 1000), ts = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); if (tm.textContent !== ts) tm.textContent = ts; tm.classList.toggle('hot', !s.end && left < 10000 && now >= m.startsAt);
  let html = (s.plus ? `<div class="lb-chip king ${s.kingId === v.ctx.uid ? 'me' : ''}">${avatar(v, s.kingId)}<i>👑</i></div>` : '') + s.players.map(p => `<div class="lb-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.out ? 'out' : ''}" style="--ink:${v.imgs[p.id].color}">${avatar(v, p.id)}<i>${p.out ? '💥' : '❤️'}</i></div>`).join(''), top = q('#lb-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let rh = ROYALS.map((D, k) => `<span class="${s.tick >= D.at && now >= m.startsAt ? 'on' : ''}" style="--ink:${D.ink}">${D.icon} <b>${k ? (k === 1 ? '0:45' : '0:25') : '1:30'}</b> ${esc(k === 0 && v.kingId ? nameOf(v, v.kingId) : D.short)}</span>`).join(''), ro = q('#lb-royals');
  if (ro.dataset.h !== rh) { ro.dataset.h = rh; ro.innerHTML = rh }
  let db = q('#lb-dash'); if (db && amKing(v)) { let R = s.royals[0], ok = R.bomb < 0 ? clamp((s.tick - R.t) / ROYALS[0].cool, 0, 1) : 0; if (R.st === 'wind') ok = 1; db.style.setProperty('--p', ok.toFixed(2)); db.classList.toggle('wait', ok < 1) }
  else if (db && me) { let cd = clamp((me.cd - s.tick) / DASH_CD, 0, 1); db.style.setProperty('--p', (1 - cd).toFixed(2)); db.classList.toggle('wait', cd > 0) }
  if (me?.out && !st.classList.contains('lb-spect')) st.classList.add('lb-spect');
  let intro = q('#lb-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 3800; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#lb-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#lb-banner'); b.className = 'lb-banner ' + kind; b.style.removeProperty('--ink'); b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
  return b;
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'], list = ids(r);
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · LANCIA-BOMBE A TRADIMENTO${r.plus ? ' PLUS' : ''}</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(list.indexOf(x.id))};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.king ? (x.allOut ? '👑 Re · tutti saltati!' : '👑 Re · ' + (x.hits || 0) + ' colpiti') : (x.arrived ? '🏆 in piedi' : '💥 ' + fmtS(x.time)) + ' · 😅 ' + x.dodges}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
