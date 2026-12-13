// Star Party · TNT Tag — rifatto da zero.
// Arena vista dall'alto in prospettiva (2.5D) con i PNG dei personaggi che corrono, saltellano e si urtano davvero.
// Chi ha la TNT deve toccare qualcuno per passarla prima che la miccia finisca: allo scoppio viene eliminato.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo: ciascuno simula la stessa partita
// dai comandi di tutti (solo + - * / sqrt floor, niente Math.random). I comandi viaggiano come quelli di Ruba Corona
// (campi crownKey / crownInputs, azione crownInput), così l'online e le regole Firebase restano invariati.
export const TNT_MS = 170000;
export const TNT_DT = 50;
const DT = TNT_DT, TICKS = TNT_MS / DT, H = DT / 1000;
const TOUR = 6500, GRACE = 4000, END_SHOW = 2600;
const R = .45, TOUCH = 1.04, SPEED = 5.3, HOLDER_K = 1.12, TURBO_K = 1.38, ACC = .32;
const DASH_V = 12.5, DASH_T = 5, DASH_CD = 50, PASS_LOCK = 16, BREAK = 56, BLAST = 4.4;
const ITEM_EVERY = 110, TURBO_T = 60, SHIELD_T = 60, FREEZE_T = 26, MAGNET_T = 70, MAGNET_R = 5.2;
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
const absN = v => v < 0 ? -v : v;
const len2 = (x, y) => Math.sqrt(x * x + y * y);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// Comando: bit 0-4 direzione (0 = fermo, 1..24), 32 = SCATTO, 64 = passo lento (pad poco inclinato).
const DIRS = Array.from({ length: 24 }, (_, i) => [dcos(i * TAU / 24), dsin(i * TAU / 24)]);
export const tntValidMask = m => Number.isInteger(m) && m >= 0 && m <= 127 && (m & 31) <= 24;
export function tntMaskFor(x, y, dash) {
  let l = Math.sqrt(x * x + y * y), m = 0;
  if (l > .18) { let a = Math.atan2(y, x); m = ((Math.round(a / TAU * 24) % 24) + 24) % 24 + 1; if (l < .55) m |= 64 }
  return m | (dash ? 32 : 0);
}

// ---------------------------------------------------------------------------------------------
// Arene: tre ambientazioni, ostacoli disposti a specchio (equi per tutti) a partire dal seme della partita.
// ---------------------------------------------------------------------------------------------
export const ARENAS = [
  { id: 'cava', name: 'Cava di Pietra', icon: '⛏️', sub: 'casse, massi e carrelli da miniera' },
  { id: 'fabbrica', name: 'Fabbrica dei Botti', icon: '🏭', sub: 'barili, nastri trasportatori e gru' },
  { id: 'molo', name: 'Molo al Tramonto', icon: '⚓', sub: 'container, bitte e casse di pesce' }
];
const arenas = new Map();
function obstacleOk(A, o, extra) {
  let pad = 1.75;
  let bx0 = o.t === 'box' ? o.x : o.x - o.r, by0 = o.t === 'box' ? o.y : o.y - o.r, bx1 = o.t === 'box' ? o.x + o.w : o.x + o.r, by1 = o.t === 'box' ? o.y + o.h : o.y + o.r;
  if (bx0 < 1.6 || by0 < 1.6 || bx1 > A.w - 1.6 || by1 > A.h - 1.6) return false;
  for (let q of A.obs.concat(extra)) {
    let qx0 = q.t === 'box' ? q.x : q.x - q.r, qy0 = q.t === 'box' ? q.y : q.y - q.r, qx1 = q.t === 'box' ? q.x + q.w : q.x + q.r, qy1 = q.t === 'box' ? q.y + q.h : q.y + q.r;
    if (bx0 < qx1 + pad && bx1 > qx0 - pad && by0 < qy1 + pad && by1 > qy0 - pad) return false;
  }
  for (let b of A.belts) if (bx0 < b.x + b.w + .4 && bx1 > b.x - .4 && by0 < b.y + b.h + .4 && by1 > b.y - .4) return false;
  for (let p of A.spawns) { let cx = clampN(p.x, bx0, bx1), cy = clampN(p.y, by0, by1); if (len2(p.x - cx, p.y - cy) < 1.5) return false }
  return true;
}
export function tntArena(key, n, kind) {
  let id = key + '|' + n + '|' + kind; if (arenas.has(id)) return arenas.get(id);
  let seed = hash(id), w = 24 + 2 * n, h = 16 + Math.floor(n * 1.5), cx = w / 2, cy = h / 2;
  let A = { id, kind, theme: ARENAS[kind].id, w, h, cx, cy, obs: [], belts: [], spawns: [] };
  for (let i = 0; i < n; i++) { let a = i * TAU / n - HPI + .3; A.spawns.push({ x: cx + dcos(a) * w * .27, y: cy + dsin(a) * h * .29 }) }
  if (A.theme === 'fabbrica') {
    let bw = Math.min(8, w * .26), by = h * .22;
    A.belts.push({ x: cx - bw / 2, y: by - .8, w: bw, h: 1.6, dx: 1, dy: 0 }, { x: cx - bw / 2, y: h - by - .8, w: bw, h: 1.6, dx: -1, dy: 0 });
  }
  const kinds = { cava: ['crate', 'rock', 'cart', 'crate', 'rock'], fabbrica: ['barrel', 'steel', 'barrel', 'pallet', 'barrel'], molo: ['container', 'bollard', 'fish', 'container', 'container', 'fish'] }[A.theme];
  let want = 3 + Math.floor(n / 2), tries = 0, k = 0;
  if (roll(seed, 7) < .55) {
    let c = A.theme === 'molo' ? { t: 'cyl', x: cx, y: cy, r: 1.05, hgt: 2.2, kind: 'lighthouse' } : A.theme === 'fabbrica' ? { t: 'cyl', x: cx, y: cy, r: 1.1, hgt: 1.6, kind: 'tank' } : { t: 'cyl', x: cx, y: cy, r: 1.0, hgt: 1.4, kind: 'boulder' };
    if (obstacleOk(A, c, [])) A.obs.push(c);
  }
  while (k < want && tries++ < 160) {
    let kd = kinds[Math.floor(roll(seed, tries, 1) * kinds.length)], o;
    let x = 2.6 + roll(seed, tries, 2) * (cx - 3.4), y = 2.4 + roll(seed, tries, 3) * (cy - 3.2);
    if (kd === 'rock' || kd === 'barrel' || kd === 'bollard') { let r = kd === 'bollard' ? .5 : kd === 'barrel' ? .6 : .7 + roll(seed, tries, 4) * .35; o = { t: 'cyl', x, y, r, hgt: kd === 'bollard' ? .8 : kd === 'barrel' ? 1.25 : r * 1.3, kind: kd } }
    else {
      let long = roll(seed, tries, 5) < .5, bw = kd === 'container' ? (long ? 3.2 : 1.6) : kd === 'cart' ? (long ? 2.2 : 1.3) : long ? 2.4 : 1.3, bh = kd === 'container' ? (long ? 1.5 : 2.4) : kd === 'cart' ? (long ? 1.2 : 2) : long ? 1.2 : 1.3;
      o = { t: 'box', x: x - bw / 2, y: y - bh / 2, w: bw, h: bh, hgt: kd === 'container' ? 1.9 : kd === 'pallet' ? .9 : kd === 'fish' ? .8 : 1.15, kind: kd };
    }
    // Specchio sui quattro quadranti (due copie se vicino all'asse).
    let set = [o], mx = q => q.t === 'box' ? { ...q, x: w - q.x - q.w } : { ...q, x: w - q.x }, my = q => q.t === 'box' ? { ...q, y: h - q.y - q.h } : { ...q, y: h - q.y };
    set.push(mx(o), my(o), my(mx(o)));
    let uniq = []; for (let q of set) if (!uniq.some(u => absN(u.x - q.x) < .01 && absN(u.y - q.y) < .01)) uniq.push(q);
    let ok = true; for (let i = 0; i < uniq.length && ok; i++) if (!obstacleOk(A, uniq[i], uniq.slice(0, i))) ok = false;
    if (!ok) continue;
    uniq.forEach(q => A.obs.push({ ...q, v: Math.floor(roll(seed, tries, 9) * 4) })); k++;
  }
  A.obs.forEach((o, i) => o.i = i);
  // Griglia di navigazione (celle da 1) per le CPU.
  A.gw = w; A.gh = h; A.walk = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) A.walk[y * w + x] = free(A, x + .5, y + .5, R + .1) ? 1 : 0;
  A.fields = new Map();
  if (arenas.size > 12) arenas.clear(); arenas.set(id, A); return A;
}
function free(A, x, y, rad) {
  if (x < rad || y < rad || x > A.w - rad || y > A.h - rad) return false;
  for (let o of A.obs) {
    if (o.t === 'box') { let qx = clampN(x, o.x, o.x + o.w), qy = clampN(y, o.y, o.y + o.h), dx = x - qx, dy = y - qy; if (dx * dx + dy * dy < rad * rad) return false }
    else { let dx = x - o.x, dy = y - o.y, rr = o.r + rad; if (dx * dx + dy * dy < rr * rr) return false }
  }
  return true;
}
function cellOf(A, x, y) { let cx = clampN(Math.floor(x), 0, A.gw - 1), cy = clampN(Math.floor(y), 0, A.gh - 1), i = cy * A.gw + cx; if (A.walk[i]) return i; let best = -1, bd = 1e9; for (let j = 0; j < A.walk.length; j++) if (A.walk[j]) { let d = (j % A.gw + .5 - x) * (j % A.gw + .5 - x) + (Math.floor(j / A.gw) + .5 - y) * (Math.floor(j / A.gw) + .5 - y); if (d < bd) { bd = d; best = j } } return best }
function field(A, target) {
  if (A.fields.has(target)) return A.fields.get(target);
  let d = new Int16Array(A.gw * A.gh).fill(-1), q = new Int32Array(d.length), head = 0, tail = 0;
  if (target >= 0) { d[target] = 0; q[tail++] = target }
  while (head < tail) { let a = q[head++], x = a % A.gw; for (let b of [x > 0 ? a - 1 : -1, x < A.gw - 1 ? a + 1 : -1, a - A.gw, a + A.gw]) if (b >= 0 && b < d.length && A.walk[b] && d[b] < 0) { d[b] = d[a] + 1; q[tail++] = b } }
  if (A.fields.size > 500) A.fields.clear(); A.fields.set(target, d); return d;
}
function sight(A, x0, y0, x1, y1) { let d = len2(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / .35)); for (let i = 1; i < n; i++) { let k = i / n; if (!free(A, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, R * .92)) return false } return true }
// Direzione verso (tx,ty) aggirando gli ostacoli.
function steer(A, p, tx, ty) {
  let dx = tx - p.x, dy = ty - p.y, d = len2(dx, dy);
  if (d < .05) return [0, 0];
  if (sight(A, p.x, p.y, tx, ty)) return [dx / d, dy / d];
  let F = field(A, cellOf(A, tx, ty)), c = cellOf(A, p.x, p.y), cx = c % A.gw, cy = Math.floor(c / A.gw), best = F[c] < 0 ? 1e9 : F[c], bx = 0, by = 0;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    if (!ox && !oy) continue; let x = cx + ox, y = cy + oy; if (x < 0 || y < 0 || x >= A.gw || y >= A.gh) continue;
    let j = y * A.gw + x; if (!A.walk[j] || F[j] < 0) continue; if (ox && oy && (!A.walk[cy * A.gw + x] || !A.walk[y * A.gw + cx])) continue;
    let v = F[j] + (ox && oy ? .4 : 0); if (v < best) { best = v; bx = x + .5 - p.x; by = y + .5 - p.y }
  }
  let l = len2(bx, by); return l > .01 ? [bx / l, by / l] : [dx / d, dy / d];
}

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.tntIds || r.order }
function arenaOf(r) { let m = r.mini; return tntArena(m.crownKey || 'x', ids(r).length, m.tntArena || 0) }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }
function initial(r) {
  let A = arenaOf(r), list = ids(r), seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, round: 0, owner: null, prev: null, roundStart: 0, roundEnd: 0, pauseUntil: 20, lockUntil: 0, passAt: -99, items: [], nextItem: 0, booms: [], end: 0, seed, itemSeq: 0 };
  s.players = list.map((id, i) => { let sp = A.spawns[i]; return { id, i, x: sp.x, y: sp.y, vx: 0, vy: 0, fx: A.cx - sp.x > 0 ? 1 : -1, fy: 0, alive: true, outAt: 0, passes: 0, held: 0, mask: 0, prev: 0, last: 0, dashUntil: 0, dashX: 0, dashY: 0, cd: 0, turboUntil: 0, shieldUntil: 0, frozenUntil: 0, stunUntil: 0, freeze: false, magnet: false, magnetUntil: 0, goal: -1, goalAt: 0, target: null, got: 0, gotKind: '', hitAt: -99, skill: skillOf(r, id) } });
  return s;
}
function newRound(r, s, t) {
  let live = s.players.filter(p => p.alive); if (live.length < 2) return;
  s.round++;
  let pick = live[Math.floor(roll(s.seed, s.round, 31) * live.length)];
  s.owner = pick.id; s.prev = null; s.passAt = t; s.lockUntil = t + 12;
  // Miccia tra 10 e 19 secondi (un po' più corta quando restano in pochi).
  let base = live.length <= 2 ? 170 : live.length <= 3 ? 190 : 200;
  s.roundStart = t; s.roundEnd = t + base + Math.floor(roll(s.seed, s.round, 37) * 181);
  if (pick.magnet) { pick.magnet = false; pick.magnetUntil = t + MAGNET_T }
}
function itemSpot(A, s, f) {
  let best = null, bs = -1e9;
  for (let k = 0; k < 10; k++) {
    let x = 1.2 + roll(s.seed, f, k * 2) * (A.w - 2.4), y = 1.2 + roll(s.seed, f, k * 2 + 1) * (A.h - 2.4);
    if (!free(A, x, y, .7)) continue;
    let near = 1e9; for (let p of s.players) if (p.alive) near = Math.min(near, len2(p.x - x, p.y - y));
    for (let it of s.items) near = Math.min(near, len2(it.x - x, it.y - y) + 1);
    if (near > bs) { bs = near; best = { x, y } }
  }
  return best;
}
const ITEM_KINDS = ['turbo', 'shield', 'freeze', 'magnet', 'portal'];
export const TNT_ITEMS = {
  turbo: { icon: '⚡', name: 'Turbo', ink: '#ffd84a', text: 'più veloce per 3 s' },
  shield: { icon: '🛡️', name: 'Scudo', ink: '#6ee7ff', text: 'non puoi ricevere la TNT per 3 s' },
  freeze: { icon: '❄️', name: 'Gelo', ink: '#bfe9ff', text: 'chi riceve la tua TNT resta congelato' },
  magnet: { icon: '🧲', name: 'Calamita', ink: '#ff7ad1', text: 'con la TNT attiri chi è vicino' },
  portal: { icon: '🌀', name: 'Portale', ink: '#b58bff', text: 'ti teletrasporta lontano' }
};
// CPU: chi ha la TNT insegue, gli altri scappano verso gli spazi aperti.
function cpuCmd(r, s, A, p, t) {
  let owner = s.players.find(q => q.id === s.owner && q.alive), sk = p.skill;
  let lazy = roll(s.seed ^ hash(p.id), Math.floor(t / 40), 3) < .03 + (1 - sk) * .14;
  let out = { dx: 0, dy: 0, dash: false, k: lazy ? .55 : .9 + .1 * sk };
  if (!owner) { // pausa tra un round e l'altro: si torna verso il centro con calma
    let [dx, dy] = steer(A, p, A.cx + (p.i % 3 - 1) * 2.5, A.cy + (p.i % 2 ? 1.5 : -1.5)); let d = len2(A.cx - p.x, A.cy - p.y);
    if (d > 3) { out.dx = dx; out.dy = dy; out.k = .5 } return out;
  }
  if (owner.id === p.id) {
    let cands = s.players.filter(q => q.alive && q.id !== p.id), best = null, bd = 1e9, Fm = field(A, cellOf(A, p.x, p.y));
    for (let q of cands) { let d = Fm[cellOf(A, q.x, q.y)]; d = d < 0 ? 99 : d; if (t < q.shieldUntil) d += 8; if (q.id === s.prev && t < s.passAt + 40) d += 6; if (q.id === p.target) d -= 2.5; if (d < bd) { bd = d; best = q } }
    if (!best) return out; p.target = best.id;
    let lead = .1 + sk * .3, tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
    [out.dx, out.dy] = steer(A, p, tx, ty);
    let d = len2(best.x - p.x, best.y - p.y);
    out.dash = d < 2.9 && d > 1.1 && t >= p.cd && sight(A, p.x, p.y, best.x, best.y) && roll(s.seed ^ hash(p.id), t, 5) < .15 + sk * .5;
    out.k = 1; return out;
  }
  let dOwner = len2(owner.x - p.x, owner.y - p.y);
  // Oggetto vicino e non verso chi ha la TNT
  let item = null; for (let it of s.items) { let d = len2(it.x - p.x, it.y - p.y), dO = len2(it.x - owner.x, it.y - owner.y); if (d < 5 + sk * 3 && dO > d + 1.5 && (!item || d < item.d)) item = { it, d } }
  if (t >= p.goalAt || p.goal < 0 || len2(p.x - (p.goal % A.gw + .5), p.y - (Math.floor(p.goal / A.gw) + .5)) < .9) {
    let Fo = field(A, cellOf(A, owner.x, owner.y)), best = -1, bs = -1e9;
    for (let k = 0; k < 14; k++) {
      let j = Math.floor(roll(s.seed ^ hash(p.id), t, 40 + k) * A.walk.length); if (!A.walk[j]) continue;
      let x = j % A.gw + .5, y = Math.floor(j / A.gw) + .5, edge = Math.min(x, y, A.w - x, A.h - y);
      let sc = (Fo[j] < 0 ? 0 : Fo[j]) - .35 * len2(x - p.x, y - p.y) - (edge < 1.6 ? 3 : 0) + roll(s.seed, t, 60 + k) * (1 - sk) * 7;
      // non passare accanto a chi ha la TNT per raggiungere la meta
      let mx = (x + p.x) / 2, my = (y + p.y) / 2; if (len2(mx - owner.x, my - owner.y) < 2.5) sc -= 6;
      if (sc > bs) { bs = sc; best = j }
    }
    p.goal = best; p.goalAt = t + 10 + Math.floor((1 - sk) * 14 + roll(s.seed, t, 71) * 8);
  }
  let gx = p.goal % A.gw + .5, gy = Math.floor(p.goal / A.gw) + .5;
  if (item && dOwner > 3.5) { gx = item.it.x; gy = item.it.y }
  let [dx, dy] = steer(A, p, gx, gy);
  if (dOwner < 3.6) {
    let ax = (p.x - owner.x) / (dOwner || 1), ay = (p.y - owner.y) / (dOwner || 1), k = (3.6 - dOwner) * (.5 + sk * .6);
    dx += ax * k; dy += ay * k; let l = len2(dx, dy); if (l > .01) { dx /= l; dy /= l }
    // Se il muro è dietro, scarta di lato
    if (!free(A, p.x + dx * .9, p.y + dy * .9, R)) { let sx = -ay, sy = ax; if (!free(A, p.x + sx, p.y + sy, R)) { sx = ay; sy = -ax } dx = sx; dy = sy }
    let closing = (owner.vx - p.vx) * ax + (owner.vy - p.vy) * ay;
    out.dash = dOwner < 2.1 && closing > 1.5 && t >= p.cd && roll(s.seed ^ hash(p.id), t, 9) < .1 + sk * .45;
  }
  out.dx = dx; out.dy = dy; return out;
}
function collideObstacles(A, p) {
  for (let o of A.obs) {
    let nx, ny, pen;
    if (o.t === 'box') {
      let qx = clampN(p.x, o.x, o.x + o.w), qy = clampN(p.y, o.y, o.y + o.h), dx = p.x - qx, dy = p.y - qy, d2 = dx * dx + dy * dy;
      if (d2 >= R * R) continue;
      if (d2 > 1e-9) { let d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = R - d }
      else { let l = p.x - o.x, rr = o.x + o.w - p.x, t = p.y - o.y, b = o.y + o.h - p.y, m = Math.min(l, rr, t, b); if (m === l) { nx = -1; ny = 0 } else if (m === rr) { nx = 1; ny = 0 } else if (m === t) { nx = 0; ny = -1 } else { nx = 0; ny = 1 } pen = m + R }
    } else {
      let dx = p.x - o.x, dy = p.y - o.y, d2 = dx * dx + dy * dy, rr = o.r + R; if (d2 >= rr * rr) continue;
      let d = Math.sqrt(d2); if (d < 1e-6) { nx = 1; ny = 0; d = 0 } else { nx = dx / d; ny = dy / d } pen = rr - d;
    }
    p.x += nx * pen; p.y += ny * pen;
    let vn = p.vx * nx + p.vy * ny; if (vn < 0) { p.vx -= 1.3 * vn * nx; p.vy -= 1.3 * vn * ny; if (vn < -6) p.bonk = 1 }
  }
  if (p.x < R) { p.x = R; if (p.vx < 0) p.vx *= -.3 } if (p.x > A.w - R) { p.x = A.w - R; if (p.vx > 0) p.vx *= -.3 }
  if (p.y < R) { p.y = R; if (p.vy < 0) p.vy *= -.3 } if (p.y > A.h - R) { p.y = A.h - R; if (p.vy > 0) p.vy *= -.3 }
}
function collidePlayers(live) {
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    let a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rr = 2 * R;
    if (d2 >= rr * rr) continue;
    let d = Math.sqrt(d2), nx = 1, ny = 0; if (d > 1e-6) { nx = dx / d; ny = dy / d }
    let ka = a.fz ? 0 : .5, kb = b.fz ? 0 : .5; if (!ka && !kb) ka = kb = .5; else if (!ka) kb = 1; else if (!kb) ka = 1;
    let pen = rr - d; a.x -= nx * pen * ka; a.y -= ny * pen * ka; b.x += nx * pen * kb; b.y += ny * pen * kb;
    let rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) { let imp = 1.6 * rel / 2; a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny; if (rel > 4) { a.bump = b.bump = 1 } }
  }
}
function explode(r, s, A, t) {
  let p = s.players.find(q => q.id === s.owner); if (!p) return;
  p.alive = false; p.outAt = t; p.vx = p.vy = 0; p.magnetUntil = 0; p.magnet = p.freeze = false;
  s.booms.push({ x: p.x, y: p.y, t, id: p.id, round: s.round });
  s.owner = null; s.prev = null; s.items = []; s.pauseUntil = t + BREAK;
  for (let q of s.players) if (q.alive) {
    let dx = q.x - p.x, dy = q.y - p.y, d = len2(dx, dy);
    if (d < BLAST) { let k = (BLAST - d) / BLAST * 15, nx = d > .01 ? dx / d : 1, ny = d > .01 ? dy / d : 0; q.vx += nx * k; q.vy += ny * k; q.stunUntil = t + 4 + Math.floor((BLAST - d) * 2.5); q.dashUntil = t }
    q.shieldUntil = Math.min(q.shieldUntil, t); q.frozenUntil = Math.min(q.frozenUntil, t); q.magnetUntil = 0; q.goal = -1;
  }
  if (s.players.filter(q => q.alive).length <= 1) s.end = t;
}
function step(r, s, A, maps) {
  if (s.end) return;
  let t = ++s.tick, live = s.players.filter(p => p.alive);
  if (!s.owner && t >= s.pauseUntil) newRound(r, s, t);
  // Comandi
  for (let p of live) {
    p.bonk = p.bump = 0; p.fz = t < p.frozenUntil;
    let cmd = maps.get(p.id)?.get(t);
    if (cmd !== undefined) { p.mask = cmd; p.last = t }
    let dx = 0, dy = 0, dash = false, k = 1;
    if (cpuAt(r, p.id, t)) { let c = cpuCmd(r, s, A, p, t); dx = c.dx; dy = c.dy; dash = c.dash; k = c.k }
    else {
      if (t - p.last > 40) p.mask = 0;
      let dir = p.mask & 31; if (dir) { dx = DIRS[dir - 1][0]; dy = DIRS[dir - 1][1]; if (p.mask & 64) k = .55 }
      dash = !!(p.mask & 32) && !(p.prev & 32);
    }
    p.prev = cpuAt(r, p.id, t) ? (dash ? 32 : 0) : p.mask;
    if (p.fz) { p.vx = p.vy = 0; continue }
    if (t < p.stunUntil) { p.vx *= .9; p.vy *= .9; continue }
    if (dx || dy) { p.fx = dx; p.fy = dy }
    if (dash && t >= p.cd) { let l = len2(p.fx, p.fy) || 1; p.dashX = p.fx / l; p.dashY = p.fy / l; p.dashUntil = t + DASH_T; p.cd = t + DASH_CD; p.dashAt = t }
    if (t < p.dashUntil) { p.vx = p.dashX * DASH_V; p.vy = p.dashY * DASH_V; continue }
    let sp = SPEED * k * (p.id === s.owner ? HOLDER_K : 1) * (t < p.turboUntil ? TURBO_K : 1);
    let tx = dx * sp, ty = dy * sp, a = dx || dy ? ACC : ACC * 1.25;
    p.vx += (tx - p.vx) * a; p.vy += (ty - p.vy) * a;
  }
  // Calamita e nastri trasportatori
  let owner = live.find(p => p.id === s.owner);
  if (owner && t < owner.magnetUntil) for (let p of live) {
    if (p === owner || p.fz) continue; let dx = owner.x - p.x, dy = owner.y - p.y, d = len2(dx, dy);
    if (d > .2 && d < MAGNET_R) { let k = (MAGNET_R - d) / MAGNET_R * 2.4; p.x += dx / d * k * H; p.y += dy / d * k * H }
  }
  for (let b of A.belts) for (let p of live) if (!p.fz && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) { p.x += b.dx * 2.6 * H; p.y += b.dy * 2.6 * H }
  // Movimento in due sotto-passi con urti contro ostacoli e tra concorrenti
  for (let k = 0; k < 2; k++) {
    for (let p of live) { if (p.fz) continue; let vx = clampN(p.vx, -16, 16), vy = clampN(p.vy, -16, 16); p.x += vx * H / 2; p.y += vy * H / 2; collideObstacles(A, p) }
    collidePlayers(live);
    for (let p of live) collideObstacles(A, p);
  }
  // Oggetti
  if (s.owner && t >= s.nextItem && t > s.roundStart + 30) {
    s.nextItem = t + ITEM_EVERY;
    if (s.items.length < 2) { let pos = itemSpot(A, s, t); if (pos) s.items.push({ id: ++s.itemSeq, kind: ITEM_KINDS[Math.floor(roll(s.seed, t, 51) * ITEM_KINDS.length)], x: pos.x, y: pos.y, at: t, until: t + 300 }) }
  }
  s.items = s.items.filter(it => it.until > t);
  for (let it of [...s.items]) {
    let p = live.find(q => len2(q.x - it.x, q.y - it.y) < R + .45); if (!p) continue;
    s.items = s.items.filter(v => v !== it); p.got = t; p.gotKind = it.kind;
    if (it.kind === 'turbo') p.turboUntil = t + TURBO_T;
    else if (it.kind === 'shield') p.shieldUntil = t + SHIELD_T;
    else if (it.kind === 'freeze') p.freeze = true;
    else if (it.kind === 'magnet') { if (p.id === s.owner) p.magnetUntil = t + MAGNET_T; else p.magnet = true }
    else {
      let own = live.find(q => q.id === s.owner), best = null, bs = -1;
      for (let k = 0; k < 12; k++) { let x = 1 + roll(s.seed, t, 80 + k * 2) * (A.w - 2), y = 1 + roll(s.seed, t, 81 + k * 2) * (A.h - 2); if (!free(A, x, y, R + .1)) continue; let d = own && own !== p ? len2(x - own.x, y - own.y) : roll(s.seed, t, 99 + k) * 10; if (live.some(q => q !== p && len2(q.x - x, q.y - y) < 1.2)) continue; if (d > bs) { bs = d; best = { x, y } } }
      if (best) { p.portFrom = { x: p.x, y: p.y }; p.x = best.x; p.y = best.y; p.vx = p.vy = 0; p.portAt = t }
    }
  }
  // Passaggio della TNT al contatto
  owner = live.find(p => p.id === s.owner);
  if (owner) owner.held++;
  if (owner && t >= s.lockUntil && !owner.fz && t >= owner.stunUntil) {
    let tg = null, bd = 1e9;
    for (let q of live) { if (q === owner || t < q.shieldUntil) continue; let d = len2(q.x - owner.x, q.y - owner.y); if (d <= TOUCH && d < bd) { bd = d; tg = q } }
    if (tg) {
      let dx = tg.x - owner.x, dy = tg.y - owner.y, d = len2(dx, dy), nx = d > .01 ? dx / d : owner.fx, ny = d > .01 ? dy / d : owner.fy;
      tg.vx = nx * 9.5; tg.vy = ny * 9.5; tg.stunUntil = t + 4; tg.dashUntil = t;
      owner.vx -= nx * 3; owner.vy -= ny * 3;
      owner.passes++; owner.magnetUntil = 0;
      s.prev = owner.id; s.owner = tg.id; s.passAt = t; s.lockUntil = t + PASS_LOCK;
      if (tg.magnet) { tg.magnet = false; tg.magnetUntil = t + MAGNET_T }
      if (owner.freeze) { owner.freeze = false; tg.frozenUntil = t + 4 + FREEZE_T; s.lockUntil = Math.max(s.lockUntil, tg.frozenUntil + 4) }
    }
  }
  if (s.owner && t >= s.roundEnd) explode(r, s, A, t);
  if (!s.end && t >= TICKS) { if (s.owner) explode(r, s, A, t); s.end = t }
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function tntSim(r, now, extraId = '', extra = []) {
  let m = r.mini, A = arenaOf(r), tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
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
    step(r, c.sim, A, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}
export function tntClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona)
// ---------------------------------------------------------------------------------------------
export function tntStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.tntIds = r.order.slice();
  m.tntArena = ((hash(m.crownKey) ^ m.seed) >>> 0) % ARENAS.length;
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + TNT_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function tntInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'tnt' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && tntValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return [...s.players].sort((a, b) => Number(b.alive) - Number(a.alive) || b.outAt - a.outAt || b.passes - a.passes || a.i - b.i)
    .map((p, i) => ({ id: p.id, score: p.alive ? s.tick : p.outAt, time: (p.alive ? s.tick : p.outAt) * DT, passes: p.passes, steals: p.passes, arrived: p.alive, place: i + 1 }));
}
export function tntRows(r, now) { let m = r.mini; return rowsOf(tntSim(r, Math.min(now, m.deadline))) }
export function tntComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'tnt' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = tntSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __tntTest = { initial, step, arenaOf, tntArena, cpuCmd, rowsOf, TICKS, DT, R };

// =============================================================================================
// Vista 2.5D (canvas): arena in prospettiva, PNG dei personaggi animati, TNT con miccia vera.
// =============================================================================================
const TILT = .74, HK = .9, M = 6, PPU = 30, CHAR_H = 2;
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = ms => (Math.max(0, ms) / 1000).toFixed(1) + ' s';
const rnd = (() => { let z = 7; return () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296 } })();
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const THEME = {
  cava: { bg: '#2a1c14', sky: ['#f7c27a', '#d9824a'], tint: 'rgba(255,170,90,.10)', rim: ['#8c7a68', '#5d4f43'], ink: '#ffcf7a', label: 'CAVA DI PIETRA' },
  fabbrica: { bg: '#15181f', sky: ['#7a8aa8', '#2a3142'], tint: 'rgba(120,160,255,.08)', rim: ['#ffd23a', '#26262a'], ink: '#ffd23a', label: 'FABBRICA DEI BOTTI' },
  molo: { bg: '#123a5c', sky: ['#ffb27a', '#ff6f7a'], tint: 'rgba(255,120,90,.12)', rim: ['#8a5a32', '#5a3a1e'], ink: '#ffb27a', label: 'MOLO AL TRAMONTO' }
};
let view = null;

const css = `
.tt-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.tt-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.tt-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.3rem);line-height:1;font-weight:1000;font-style:italic;letter-spacing:.01em;background:linear-gradient(180deg,#fff7d6,#ffcf4a 45%,#ff5a2a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #5a1406)}
.tt-head h1 em{font-style:italic;background:linear-gradient(180deg,#ffe8e0,#ff7a6a 50%,#c81e2a);-webkit-background-clip:text;background-clip:text}
.tt-head p{margin:4px 0 0;opacity:.88;font-size:.9rem}.tt-head p b{color:#ffd56a}
.tt-clock{text-align:right;background:linear-gradient(180deg,#3a1610e6,#1a0a08e6);border:1px solid #ffb34a88;border-radius:16px;padding:6px 14px}
.tt-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.tt-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffd56a}
.tt-layout{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:12px}
.tt-stage{position:relative;height:clamp(420px,calc(100svh - 150px),860px);border-radius:24px;overflow:hidden;background:#1a120e;border:3px solid #ffb34a;box-shadow:0 0 0 5px #4a1608,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.tt-stage canvas.tt-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.tt-top{position:absolute;left:10px;right:10px;top:10px;display:flex;align-items:flex-start;gap:8px;pointer-events:none;z-index:4}
.tt-chip{display:grid;place-items:center;min-width:58px;padding:4px 10px;border-radius:14px;background:linear-gradient(180deg,#2a0f0ad9,#120605d9);border:1px solid #ffffff38;box-shadow:0 4px 14px #0006}
.tt-chip b{font-size:1.3rem;line-height:1;font-weight:1000;color:#ffe08a;font-variant-numeric:tabular-nums}.tt-chip small{white-space:nowrap;font-size:.52rem;letter-spacing:.12em;opacity:.8;margin-top:2px}
.tt-holder{margin:0 auto;display:flex;align-items:center;gap:8px;padding:5px 12px 5px 6px;border-radius:18px;background:linear-gradient(180deg,#5a0e0ae6,#2a0605e6);border:2px solid #ff5a3a;box-shadow:0 0 18px #ff3a1a66,0 4px 14px #0007;min-width:0;max-width:min(380px,56%)}
.tt-holder.calm{border-color:#ffffff55;background:linear-gradient(180deg,#2a1a12e6,#140c08e6);box-shadow:0 4px 14px #0007}
.tt-holder.me{border-color:#ffe14a;animation:tt-hot .3s infinite alternate}
@keyframes tt-hot{to{box-shadow:0 0 30px #ff3a1a,0 4px 14px #0007}}
.tt-holder>div{min-width:0;flex:1}
.tt-holder small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;font-size:.55rem;letter-spacing:.16em;opacity:.85;font-weight:900;color:#ffb08a}
.tt-holder b{display:block;font-size:.92rem;font-weight:1000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tt-fuse{position:relative;display:block;height:9px;margin-top:3px;border-radius:9px;background:#00000080;overflow:hidden;box-shadow:inset 0 0 0 1px #ffffff30}
.tt-fuse i{position:absolute;left:0;top:0;bottom:0;width:100%;border-radius:9px;background:repeating-linear-gradient(115deg,#d8b07a 0 6px,#a8763e 6px 10px)}
.tt-fuse i:after{content:'';position:absolute;right:-6px;top:50%;width:14px;height:14px;transform:translateY(-50%);border-radius:50%;background:radial-gradient(circle,#fff 0 20%,#ffd84a 35%,#ff6a1a 60%,transparent 70%);animation:tt-spark .12s infinite alternate}
@keyframes tt-spark{to{transform:translateY(-50%) scale(1.35)}}
.tt-fuse.hot i{background:repeating-linear-gradient(115deg,#ff8a5a 0 6px,#c8321e 6px 10px)}
.tt-av{flex:none;width:38px;height:38px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 75%);border:2px solid #fff;font-size:1.1rem}
.tt-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.tt-mclock{display:none;background:#120605d9;border-radius:12px;padding:5px 9px;font:900 .95rem ui-monospace,Menlo,monospace;color:#ffd56a;border:1px solid #ffffff30}
.tt-status{position:absolute;left:50%;top:74px;transform:translateX(-50%);z-index:4;pointer-events:none;padding:6px 16px;border-radius:999px;font-weight:1000;font-size:.95rem;white-space:nowrap;background:linear-gradient(180deg,#fff,#ffe3c8);color:#4a1406;box-shadow:0 6px 18px #0007;display:none}
.tt-status.run{background:linear-gradient(180deg,#e6fff0,#8ff0b4);color:#063a1e}
.tt-status.hot{background:linear-gradient(180deg,#ffe14a,#ff6a2a);color:#3a0802;animation:tt-pulse .35s infinite alternate}
.tt-status.out{background:linear-gradient(180deg,#e8e8f0,#a8a8bc);color:#1a1a2a}
@keyframes tt-pulse{to{transform:translateX(-50%) scale(1.07)}}
.tt-powers{position:absolute;left:10px;top:74px;z-index:4;display:grid;gap:5px;pointer-events:none}
.tt-powers div{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;border-radius:999px;background:#120605cc;border:2px solid var(--ink,#fff);font-size:.72rem;font-weight:900}
.tt-powers span{font-size:1.05rem}
.tt-map{position:absolute;right:10px;top:64px;z-index:3;border-radius:12px;border:1px solid #ffffff44;background:#0008;pointer-events:none;display:none}
.tt-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.tt-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff3c8;-webkit-text-stroke:4px #5a1406;text-shadow:0 8px 0 #5a1406,0 0 40px #ff8a2a;animation:tt-beat .9s ease both}
.tt-count span.go{color:#8dff9a}
@keyframes tt-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.tt-banner{position:absolute;left:50%;top:clamp(150px,24%,210px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(.95rem,2.6vw,1.55rem);max-width:92%;background:linear-gradient(180deg,#fff8e0f2,#ffd78af2);color:#4a1a06;box-shadow:0 10px 30px #0008;animation:tt-pop .35s cubic-bezier(.2,1.5,.4,1)}
.tt-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.tt-banner.boom{background:linear-gradient(180deg,#ffe08a,#ff5a2a);color:#3a0602}
.tt-banner.good{background:linear-gradient(180deg,#e9ffe0,#8ff0a4);color:#0c3d1a}
.tt-banner.blue{background:linear-gradient(180deg,#e6f6ff,#8fd3ff);color:#0b2c50}
@keyframes tt-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.tt-intro{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:6;width:min(460px,90%);padding:16px 18px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#3a0f08f0,#160604f0);border:2px solid #ffb34a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none}
.tt-intro small{letter-spacing:.2em;font-weight:900;color:#ffb34a;font-size:.65rem}
.tt-intro h2{margin:4px 0 2px;font-size:clamp(1.8rem,6vw,2.8rem);font-weight:1000;font-style:italic;color:#fff1c8;text-shadow:0 3px 0 #7a1a08}
.tt-intro p{margin:6px 0 0;font-size:.86rem;line-height:1.35}.tt-intro p b{color:#ffd56a}
.tt-intro .tt-arena{display:inline-block;margin-top:4px;padding:3px 12px;border-radius:999px;background:#ffffff18;font-weight:900;font-size:.85rem}
.tt-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:148px;height:148px;border-radius:50%;background:radial-gradient(circle,#ffffff22 0 28%,#2a0a0499 70%);border:2px solid #ffffff70;box-shadow:0 6px 18px #0007;touch-action:none}
.tt-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#ffd0a8 45%,#d8582a);box-shadow:0 4px 12px #0008;pointer-events:none}
.tt-dash{position:absolute;z-index:7;right:16px;bottom:18px;width:112px;height:112px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;letter-spacing:.04em;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:conic-gradient(#ffd84a calc(var(--p,1)*1turn),#ffffff40 0);box-shadow:0 6px 0 #5a1406,0 10px 24px #0008}
.tt-dash:before{content:'';position:absolute;inset:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffd0a0,#ff6a2a 60%,#b8280e);border:2px solid #ffe6c8}
.tt-dash b{position:relative;z-index:1;line-height:1.05}.tt-dash small{display:block;font-size:.55rem;opacity:.85}
.tt-dash.wait:before{filter:grayscale(.7) brightness(.75)}
.tt-dash:active{transform:translateY(3px)}
.tt-help{position:absolute;z-index:4;left:50%;bottom:12px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#120605b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.tt-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,#4a160cf2,#1a0806f2);border:1px solid #ffb34a55;align-self:start}
.tt-side h2{margin:0 0 6px;color:#ffe08a;font-size:1.15rem}
.tt-rank{display:grid;grid-template-columns:26px 30px 1fr auto;align-items:center;gap:6px;padding:5px 6px;border-radius:12px;margin-bottom:4px;background:#ffffff0d;border-left:4px solid var(--ink,#fff);font-size:.82rem}
.tt-rank .tt-av{width:30px;height:30px;font-size:.9rem;border-width:1px}
.tt-rank>span{font-weight:1000;color:#ffd56a;font-style:italic}
.tt-rank b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tt-rank em{font-style:normal;font-size:.74rem;opacity:.85;white-space:nowrap}
.tt-rank.me{outline:1px solid #7ff3ff99;background:#7ff3ff18}.tt-rank.out{opacity:.55;filter:grayscale(.7)}.tt-rank.hot{background:#ff3a1a30}
.tt-legend{margin-top:10px;display:grid;gap:5px;font-size:.72rem}.tt-legend div{display:flex;gap:7px;align-items:center;padding:4px 7px;border-radius:9px;background:#ffffff0d}.tt-legend span{font-size:1rem}
.tt-how{margin-top:10px;font-size:.74rem;display:grid;gap:5px}.tt-how div{padding:5px 8px;border-radius:9px;background:#ffffff10}.tt-how b{color:#ffd56a}
.tt-how kbd{display:inline-block;min-width:18px;padding:0 4px;border-radius:5px;background:#ffffff22;border:1px solid #ffffff44;font:inherit;font-weight:800;text-align:center}
.tt-spect .tt-pad,.tt-spect .tt-dash,.tt-spect .tt-help{display:none}
.tt-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.tt-pad{opacity:.45}.tt-dash{width:96px;height:96px;opacity:.85}}
@media(pointer:coarse){.tt-help{display:none}}
@media(max-width:980px){.tt-layout{grid-template-columns:1fr}.tt-side{display:none}.tt-head{display:none}.tt-mclock{display:block}.tt-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.tt-chip{min-width:46px;padding:3px 7px}.tt-chip b{font-size:1.05rem}.tt-holder{max-width:58%;padding:4px 9px 4px 4px}.tt-holder b{font-size:.8rem}.tt-av{width:30px;height:30px}.tt-pad{width:132px;height:132px;left:10px;bottom:12px}.tt-stick{width:54px;height:54px}.tt-dash{width:100px;height:100px;right:10px;bottom:14px}.tt-status{top:66px;font-size:.82rem}.tt-powers{top:118px}.tt-map{top:112px}.tt-chip small{letter-spacing:.06em}}
@media(max-height:520px) and (orientation:landscape){.tt-head,.tt-side{display:none}.tt-layout{grid-template-columns:1fr}.tt-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.tt-mclock{display:block}.tt-pad{width:120px;height:120px;left:12px;bottom:10px}.tt-dash{width:92px;height:92px;bottom:12px}.tt-status{top:60px;font-size:.8rem}.tt-intro{transform:translate(-50%,-50%) scale(.82)}}
`;

export function tntDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? tntSim(v.r, now, v.ctx.uid, v.pending) : tntSim(v.r, now) }
function alive(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me?.alive && !v.sim?.end }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && alive(v) }

export function tntView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    tntDispose();
    if (!document.getElementById('tt-style')) { let st = document.createElement('style'); st.id = 'tt-style'; st.textContent = css; document.head.append(st) }
    let A = arenaOf(r), AR = ARENAS[A.kind];
    let legend = ITEM_KINDS.map(k => `<div><span>${TNT_ITEMS[k].icon}</span><b>${TNT_ITEMS[k].name}</b>&nbsp;${TNT_ITEMS[k].text}</div>`).join('');
    ctx.app.innerHTML = `<section class="tt-wrap"><header class="tt-head"><div><small class="eyebrow">STAR PARTY · ${esc(AR.name.toUpperCase())}</small><h1>TNT <em>Tag!</em></h1><p>Passa la TNT toccando un avversario prima che la miccia finisca · <b>${AR.icon} ${esc(AR.name)}</b> · vince l'ultimo superstite</p></div><div class="tt-clock"><small>TEMPO</small><b id="tt-clock">00:00</b></div></header>
<div class="tt-layout"><div class="tt-stage" id="tt-stage"><canvas class="tt-cv" id="tt-cv"></canvas>
<div class="tt-top"><div class="tt-chip"><b id="tt-round">1</b><small>ROUND</small></div><div class="tt-chip"><b id="tt-alive">-</b><small>IN GARA</small></div>
<div class="tt-holder calm" id="tt-holder"><span class="tt-av" id="tt-hav">💣</span><div><small id="tt-hlabel">PREPARATI</small><b id="tt-hname">La TNT sta arrivando…</b><span class="tt-fuse" id="tt-fuse"><i id="tt-fuse-i"></i></span></div></div><div class="tt-mclock" id="tt-mclock">00:00</div></div>
<div class="tt-status" id="tt-status"></div><div class="tt-powers" id="tt-powers"></div>
<canvas class="tt-map" id="tt-map" width="160" height="120"></canvas>
<div class="tt-intro" id="tt-intro"><small>STAR PARTY · MINIGIOCO</small><h2>💣 TNT TAG!</h2><span class="tt-arena">${AR.icon} ${esc(AR.name)}</span><p>Chi ha la <b>TNT</b> deve <b>toccare</b> un avversario per passargliela. Quando la miccia finisce… <b>BOOM!</b> e chi la tiene è fuori.</p><p>Scatta con <b>SPAZIO</b> o il tasto <b>SCATTO</b> · raccogli gli oggetti · vince l'ultimo rimasto!</p></div>
<div class="tt-count" id="tt-count"><span>3</span></div><div class="tt-banner" id="tt-banner"></div>
<div class="tt-pad" id="tt-pad" role="application" aria-label="Movimento"><div class="tt-stick" id="tt-stick"></div></div>
<button class="tt-dash" id="tt-dash" aria-label="Scatto"><b>SCATTO<small>SPAZIO</small></b></button>
<p class="tt-help">WASD / frecce per correre · SPAZIO per scattare · tocca un avversario per passare la TNT</p>
</div><aside class="tt-side"><h2>Superstiti</h2><div id="tt-ranks"></div>
<div class="tt-how"><div>💣 <b>Hai la TNT?</b> Tocca qualcuno per passarla: corri un po' più veloce di tutti.</div><div>🏃 <b>Non ce l'hai?</b> Scappa, usa gli ostacoli e lo <b>scatto</b> (<kbd>SPAZIO</kbd>, ricarica 2,5 s).</div><div>💥 Allo scoppio chi tiene la TNT è eliminato e chi è vicino viene sbalzato via.</div>${A.belts.length ? '<div>🏭 I <b>nastri trasportatori</b> ti spingono!</div>' : ''}</div>
<div class="tt-legend">${legend}</div></aside></div></section>`;
    let stage = ctx.app.querySelector('#tt-stage'), canvas = stage.querySelector('#tt-cv');
    let v = view = { key: m.crownKey, r, ctx, stage, canvas, g: canvas.getContext('2d'), A, theme: THEME[A.theme], imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, dashUntil: 0, raf: 0, lastFrame: 0, cam: null, disp: new Map(), fx: [], parts: [], smoke: [], booms: 0, ownerSeen: null, passSeen: -1, roundSeen: 0, count: -1, flash: 0, shake: 0, hudAt: 0, w: 0, h: 0, dpr: 1, bot: /tntbot/.test(location.hash), time: 0, recapShown: false, introShown: null, gotSeen: 0, beepAt: 0 };
    let mine = (m.crownInputs?.[ctx.uid] || []).at(-1); if (mine) { v.lastTick = mine.tick; v.lastMask = mine.mask }
    for (let id of ids(r)) {
      let ch = ctx.roster?.[r.players[id]?.char], img = null;
      if (ch?.img) { img = new Image(); img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { if (ch.marbleImg && img.src !== ch.marbleImg) img.src = ch.marbleImg; else img.failed = true }; img.src = ch.img }
      v.imgs[id] = { img, icon: ch?.icon || '★', src: ch?.img || '', color: ctx.color(id) || '#fff' };
    }
    buildFloor(v); buildSprites(v);
    if (!playing(v)) stage.classList.add('tt-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPadXY(v, on);
    let db = stage.querySelector('#tt-dash');
    on(db, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressDash(v) }, { passive: false });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (KEYS[e.code] || e.code === 'Space') e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'KeyJ') && !e.repeat) pressDash(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    on(stage, 'pointerdown', () => unlockAudio(v));
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) tntDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
    v.iv = setInterval(() => { if (view !== v) return; try { v.sim = mySim(v); sampleInput(v); flush(v) } catch { } }, 25);
  } else { view.r = r; view.ctx = ctx }
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function bindPadXY(v, on) {
  let pad = v.stage.querySelector('#tt-pad'), stick = v.stage.querySelector('#tt-stick'), pid = null;
  const move = e => {
    if (pid !== e.pointerId) return; e.preventDefault();
    let b = pad.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2), max = b.width * .42, l = Math.hypot(dx, dy);
    if (l > max) { dx = dx / l * max; dy = dy / l * max; l = max }
    stick.style.left = 50 + dx / b.width * 80 + '%'; stick.style.top = 50 + dy / b.height * 80 + '%';
    let k = l < max * .14 ? 0 : 1 / max; v.padX = dx * k; v.padY = dy * k;
  };
  const up = e => { if (pid !== e.pointerId) return; pid = null; v.padX = v.padY = 0; stick.style.left = stick.style.top = '50%' };
  on(pad, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pid = e.pointerId; pad.setPointerCapture?.(e.pointerId); move(e) }, { passive: false });
  on(pad, 'pointermove', move, { passive: false }); on(pad, 'pointerup', up); on(pad, 'pointercancel', up); on(pad, 'lostpointercapture', up);
}
function pressDash(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && me.cd > curTick(v) + 1) { v.stage.querySelector('#tt-dash')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
  v.dashUntil = curTick(v) + 2; sfx(v, 'dash');
}
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, x = 0, y = 0;
  for (let c in KEYS) if (k.has(c)) { x += KEYS[c][0]; y += KEYS[c][1] }
  if (!x && !y) { x = v.padX; y = v.padY } else { let l = Math.hypot(x, y); x /= l; y /= l }
  let mask = tntMaskFor(x, y, cur + 1 <= v.dashUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#tntbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me?.alive) { let c = cpuCmd(v.r, v.sim, v.A, { ...me, skill: 1 }, v.sim.tick + 1); mask = tntMaskFor(c.dx, c.dy, c.dash) }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('TNT Tag: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico: miccia che sfrigola, bip finali, esplosione, passaggio
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .7; master.connect(c.destination);
    let src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    let bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = .9;
    let hiss = c.createGain(); hiss.gain.value = 0; src.connect(bp).connect(hiss).connect(master); src.start();
    v.audio = { ctx: c, master, noise: buf, hiss };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random()); s.stop(t + delay + dur + .05) };
  if (kind === 'boom') { noise('lowpass', 1800, 60, 1.6, 1.1); tone('sine', 120, 28, .9, .9); noise('highpass', 2500, 900, .35, .35, .02); for (let i = 0; i < 6; i++) noise('bandpass', 900 + Math.random() * 2000, 400, .08, .18, .25 + i * .09 + Math.random() * .05, 3) }
  else if (kind === 'pass') { noise('bandpass', 500, 2600, .2, .35, 0, 1.2); tone('triangle', 420, 880, .12, .3, .05) }
  else if (kind === 'dash') noise('bandpass', 1800, 400, .22, .3, 0, 1.4);
  else if (kind === 'beep') tone('square', 1250, 1250, .07, .16);
  else if (kind === 'item') { tone('triangle', 660, 660, .1, .25); tone('triangle', 880, 880, .1, .25, .08); tone('triangle', 1320, 1320, .16, .25, .16) }
  else if (kind === 'bump') tone('sine', 150, 60, .16, .4);
  else if (kind === 'drop') { tone('sine', 1400, 300, .7, .12); noise('lowpass', 700, 120, .25, .3, .68) }
  else if (kind === 'freeze') { tone('sine', 2200, 900, .35, .15); noise('highpass', 6000, 3000, .3, .12) }
  else if (kind === 'portal') tone('sine', 300, 1600, .4, .22);
}
function hissLevel(v, level) { let a = v.audio; if (!a || a.ctx.state !== 'running') return; a.hiss.gain.setTargetAtTime(level * sfxVolume() * (.7 + Math.random() * .6), a.ctx.currentTime, .03) }

// ---------------------------------------------------------------------------------------------
// Pavimento pre-disegnato (una volta sola) e sprite luminosi
// ---------------------------------------------------------------------------------------------
function mkCanvas(w, h) { let c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
function radial(size, stops) { let c = mkCanvas(size, size), g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([k, col]) => gr.addColorStop(k, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size); return c }
function buildSprites(v) {
  v.spr = {
    glow: radial(64, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,240,200,.8)'], [1, 'rgba(255,200,120,0)']]),
    fire: radial(128, [[0, 'rgba(255,255,235,1)'], [.18, 'rgba(255,236,140,.95)'], [.42, 'rgba(255,150,40,.85)'], [.7, 'rgba(210,50,20,.45)'], [1, 'rgba(120,20,10,0)']]),
    smoke: radial(128, [[0, 'rgba(70,64,60,.9)'], [.55, 'rgba(60,56,54,.55)'], [1, 'rgba(50,48,46,0)']]),
    dust: radial(64, [[0, 'rgba(230,210,180,.75)'], [1, 'rgba(230,210,180,0)']]),
    red: radial(128, [[0, 'rgba(255,60,30,.55)'], [1, 'rgba(255,40,20,0)']]),
    shadow: radial(64, [[0, 'rgba(0,0,0,.55)'], [.6, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']])
  };
}
function buildFloor(v) {
  let A = v.A, W = (A.w + 2 * M) * PPU, Hh = (A.h + 2 * M) * PPU, c = v.floor = mkCanvas(W, Hh), g = c.getContext('2d'), th = A.theme;
  let seed = hash(A.id), R0 = (i, k = 0) => roll(seed, i, k);
  const X = x => (x + M) * PPU, Y = y => (y + M) * PPU, ax = X(0), ay = Y(0), aw = A.w * PPU, ah = A.h * PPU;
  const blotch = (x0, y0, w, h, n, cols, rmin, rmax, alpha) => { for (let i = 0; i < n; i++) { g.globalAlpha = alpha * (.4 + R0(i, 3) * .6); g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(x0 + R0(i, 1) * w, y0 + R0(i, 2) * h, rmin + R0(i, 4) * (rmax - rmin), (rmin + R0(i, 5) * (rmax - rmin)) * (.6 + R0(i, 6) * .6), R0(i, 7) * 3, 0, TAU); g.fill() } g.globalAlpha = 1 };
  if (th === 'cava') {
    g.fillStyle = '#4b3727'; g.fillRect(0, 0, W, Hh); blotch(0, 0, W, Hh, 260, ['#3a2a1d', '#5c4532', '#6a523c'], 8, 60, .5);
    for (let i = 0; i < 260; i++) { let x = R0(i, 11) * W, y = R0(i, 12) * Hh; if (x > ax - 6 && x < ax + aw + 6 && y > ay - 6 && y < ay + ah + 6) continue; g.fillStyle = ['#7a6450', '#5a4636', '#8c7660'][i % 3]; g.beginPath(); g.ellipse(x, y, 3 + R0(i, 13) * 9, 2 + R0(i, 14) * 6, R0(i, 15) * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.ellipse(x - 2, y - 2, 2, 1.4, 0, 0, TAU); g.fill() }
    let gr = g.createLinearGradient(0, ay, 0, ay + ah); gr.addColorStop(0, '#d9b47c'); gr.addColorStop(1, '#c49a62'); g.fillStyle = gr; g.fillRect(ax, ay, aw, ah);
    g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
    blotch(ax, ay, aw, ah, 220, ['#b8895a', '#e6c48e', '#a87c4e', '#d2a56c'], 10, 70, .35);
    g.strokeStyle = 'rgba(90,60,30,.35)'; g.lineWidth = 1.4; for (let i = 0; i < 26; i++) { let x = ax + R0(i, 21) * aw, y = ay + R0(i, 22) * ah; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R0(i, 30 + k) - .5) * 40; y += (R0(i, 40 + k) - .5) * 40; g.lineTo(x, y) } g.stroke() }
    // Binari della miniera
    for (let ty of [A.h * .5]) { let y = Y(ty); for (let x = ax - 10; x < ax + aw + 10; x += PPU * .8) { g.fillStyle = '#6a4424'; g.fillRect(x, y - PPU * .55, PPU * .34, PPU * 1.1); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, y + PPU * .4, PPU * .34, PPU * .15) } for (let o of [-.38, .38]) { g.fillStyle = '#8a8f98'; g.fillRect(ax - 10, y + o * PPU - 3, aw + 20, 6); g.fillStyle = '#d8dde6'; g.fillRect(ax - 10, y + o * PPU - 3, aw + 20, 2) } }
    for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(120,90,60,.5)'; g.beginPath(); g.arc(ax + R0(i, 51) * aw, ay + R0(i, 52) * ah, 1.5 + R0(i, 53) * 3, 0, TAU); g.fill() }
    g.restore();
  } else if (th === 'fabbrica') {
    g.fillStyle = '#23272f'; g.fillRect(0, 0, W, Hh); blotch(0, 0, W, Hh, 160, ['#1a1d23', '#2e333d', '#15171c'], 10, 70, .6);
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(R0(i, 61) * W, R0(i, 62) * Hh, 12 + R0(i, 63) * 30, 8 + R0(i, 64) * 18, R0(i, 65) * 3, 0, TAU); g.fill() }
    let T2 = 2 * PPU;
    for (let y = 0; y < A.h; y += 2) for (let x = 0; x < A.w; x += 2) {
      let px = X(x), py = Y(y), gr = g.createLinearGradient(px, py, px + T2, py + T2), k = R0(x * 97 + y, 70) * .12;
      gr.addColorStop(0, `rgb(${150 + k * 200},${158 + k * 200},${170 + k * 200})`); gr.addColorStop(1, `rgb(${112 + k * 150},${120 + k * 150},${134 + k * 150})`);
      g.fillStyle = gr; g.fillRect(px, py, Math.min(T2, ax + aw - px), Math.min(T2, ay + ah - py));
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let cx = px + (i + .5) * T2 / 4, cy = py + (j + .5) * T2 / 4, o = (i + j) % 2 ? 1 : -1; g.beginPath(); g.moveTo(cx - 5, cy - 2 * o); g.lineTo(cx + 5, cy + 2 * o); g.stroke() }
      g.strokeStyle = 'rgba(20,24,32,.7)'; g.lineWidth = 2; g.strokeRect(px + 1, py + 1, T2 - 2, T2 - 2);
      g.fillStyle = '#5a6272'; for (let [a, b] of [[6, 6], [T2 - 6, 6], [6, T2 - 6], [T2 - 6, T2 - 6]]) { g.beginPath(); g.arc(px + a, py + b, 3, 0, TAU); g.fill() }
    }
    g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
    let sw = PPU * .55; g.lineWidth = sw;
    for (let i = -Hh; i < W + Hh; i += 26) { g.strokeStyle = (Math.floor(i / 26) % 2) ? '#1c1c1c' : '#ffcc22'; for (let [x0, y0, x1, y1] of [[ax, ay + sw / 2, ax + aw, ay + sw / 2], [ax, ay + ah - sw / 2, ax + aw, ay + ah - sw / 2]]) { g.save(); g.beginPath(); g.rect(x0, y0 - sw / 2, x1 - x0, sw); g.clip(); g.beginPath(); g.moveTo(i, y0 - sw); g.lineTo(i + sw * 2, y0 + sw); g.stroke(); g.restore() } }
    g.globalAlpha = .18; g.strokeStyle = '#ffcc22'; g.lineWidth = 8; g.beginPath(); g.arc(X(A.cx), Y(A.cy), PPU * 3.2, 0, TAU); g.stroke(); g.globalAlpha = 1;
    blotch(ax, ay, aw, ah, 40, ['rgba(20,15,10,.9)'], 8, 26, .25);
    g.restore();
  } else {
    let gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#2a6f9a'); gr.addColorStop(1, '#174a72'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; for (let i = 0; i < 140; i++) { let x = R0(i, 81) * W, y = R0(i, 82) * Hh, l = 14 + R0(i, 83) * 30; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 5, x + l, y); g.stroke() }
    g.fillStyle = 'rgba(255,190,140,.18)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(R0(i, 84) * W, R0(i, 85) * Hh, 20 + R0(i, 86) * 40, 3, 0, 0, TAU); g.fill() }
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(ax - 10, ay - 10, aw + 20, ah + 20);
    let ph = PPU * .55;
    for (let y = ay, row = 0; y < ay + ah; y += ph, row++) {
      let off = (row % 3) * PPU * 1.3;
      for (let x = ax - off; x < ax + aw; x += PPU * 4) {
        let k = R0(row * 31 + Math.round(x), 90), base = [168 + k * 40, 112 + k * 30, 64 + k * 20];
        let x0 = Math.max(ax, x), x1 = Math.min(ax + aw, x + PPU * 4 - 3); if (x1 <= x0) continue;
        g.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`; g.fillRect(x0, y, x1 - x0, ph - 3);
        g.strokeStyle = 'rgba(90,50,20,.35)'; g.lineWidth = 1; for (let j = 0; j < 3; j++) { let yy = y + 3 + R0(row, 91 + j + Math.round(x)) * (ph - 8); g.beginPath(); g.moveTo(x0 + 3, yy); g.bezierCurveTo(x0 + (x1 - x0) * .3, yy + 2, x0 + (x1 - x0) * .7, yy - 2, x1 - 3, yy); g.stroke() }
        g.fillStyle = 'rgba(255,230,200,.22)'; g.fillRect(x0, y, x1 - x0, 2);
        g.fillStyle = '#3a2a1a'; for (let xx of [x0 + 5, x1 - 5]) for (let yy of [y + 4, y + ph - 8]) { g.beginPath(); g.arc(xx, yy, 1.6, 0, TAU); g.fill() }
      }
      g.fillStyle = 'rgba(40,22,10,.8)'; g.fillRect(ax, y + ph - 3, aw, 3);
    }
    g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
    for (let i = 0; i < 5; i++) { let x = X(1.5 + R0(i, 95) * (A.w - 3)), y = Y(1.5 + R0(i, 96) * (A.h - 3)); g.strokeStyle = '#d9c08a'; g.lineWidth = 4; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x, y, 16 - k * 3.5, 11 - k * 2.4, 0, 0, TAU); g.stroke() } }
    g.globalAlpha = .25; g.fillStyle = '#ffffff'; g.font = `900 ${PPU * 2}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⚓ MOLO 7', X(A.cx), Y(A.cy)); g.globalAlpha = 1;
    g.restore();
  }
  // ombra morbida ai bordi dell'arena
  let sh = g.createLinearGradient(0, ay, 0, ay + PPU * 1.2); sh.addColorStop(0, 'rgba(0,0,0,.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(ax, ay, aw, PPU * 1.2);
  // ombre di contatto degli ostacoli
  for (let o of A.obs) { g.fillStyle = 'rgba(0,0,0,.28)'; if (o.t === 'box') { g.beginPath(); g.roundRect?.(X(o.x) - 4, Y(o.y) + 2, o.w * PPU + 10, o.h * PPU + 8, 8) ?? g.rect(X(o.x) - 4, Y(o.y) + 2, o.w * PPU + 10, o.h * PPU + 8); g.fill() } else { g.beginPath(); g.ellipse(X(o.x) + 3, Y(o.y) + 4, o.r * PPU * 1.15, o.r * PPU * 1.1, 0, 0, TAU); g.fill() } }
}
function scorch(v, x, y) {
  let g = v.floor.getContext('2d'), px = (x + M) * PPU, py = (y + M) * PPU, rr = PPU * 2;
  let gr = g.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, 'rgba(10,6,4,.85)'); gr.addColorStop(.5, 'rgba(20,12,8,.55)'); gr.addColorStop(1, 'rgba(20,12,8,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(15,8,4,.6)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { let a = i / 9 * TAU + Math.random() * .4, l = rr * (.9 + Math.random() * .7); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l * .5 + (Math.random() - .5) * 8, py + Math.sin(a) * l * .5); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke() }
}

// ---------------------------------------------------------------------------------------------
// Proiezione: x a destra, y in profondità (schiacciata), altezza verso l'alto
// ---------------------------------------------------------------------------------------------
function resize(v) {
  let b = v.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.dpr = dpr;
  v.canvas.width = Math.round(v.w * dpr); v.canvas.height = Math.round(v.h * dpr);
  let vg = v.vignette = mkCanvas(v.w, v.h), g = vg.getContext('2d'), gr = g.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * .35, v.w / 2, v.h / 2, Math.max(v.w, v.h) * .75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = gr; g.fillRect(0, 0, v.w, v.h);
}
function sx(v, x) { return v.w / 2 + (x - v.cam.x) * v.cam.z + v.shx }
function sy(v, y, h = 0) { return v.h / 2 + (y - v.cam.y) * v.cam.z * TILT - h * v.cam.z * HK + v.shy }
function camera(v, dt, focus, intro) {
  let A = v.A, top = v.w < 560 ? 112 : 96, zFit = Math.min(v.w / (A.w + 1.2), (v.h - top * .55) / (A.h * TILT + CHAR_H * HK + 1.4));
  let minZ = MOBILE ? Math.max(30, Math.min(v.w, v.h) / 13) : 22, over = zFit >= minZ * .92 || intro;
  let z = over ? zFit : minZ, tx = A.cx, ty = A.cy - .25;
  if (!over && focus) {
    let hw = v.w / 2 / z, hh = (v.h / 2) / (z * TILT);
    tx = A.w + 2 < hw * 2 ? A.cx : clamp(focus.x, hw - 1, A.w + 1 - hw);
    ty = A.h + 2 < hh * 2 ? A.cy : clamp(focus.y - .6, hh - 1.4 - top / (z * TILT) * .5, A.h + 1 - hh);
  }
  if (!v.cam) v.cam = { x: tx, y: ty, z };
  let k = 1 - Math.exp(-dt * (intro ? 1.5 : 5));
  v.cam.x += (tx - v.cam.x) * k; v.cam.y += (ty - v.cam.y) * k; v.cam.z += (z - v.cam.z) * k; v.follow = !over;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), g = v.g;
  v.time += dt;
  let s = v.sim = mySim(v), A = v.A, started = now >= m.startsAt, intro = !started;
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  // Posizioni mostrate: estrapolazione di una frazione di tick + correzioni ammorbidite
  for (let p of s.players) {
    let d = v.disp.get(p.id), tx = p.x + p.vx * alpha * H, ty = p.y + p.vy * alpha * H;
    if (!d) { d = { x: tx, y: ty, ph: rnd() * 6, flip: p.fx < 0 ? -1 : 1, bob: 0, lean: 0, port: p.portAt || 0, trail: [], dust: 0 }; v.disp.set(p.id, d) }
    let k = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .07));
    if (Math.hypot(tx - d.x, ty - d.y) > 2.5 || d.port !== (p.portAt || 0)) { if (d.port !== (p.portAt || 0) && p.portFrom) portalFx(v, p); d.x = tx; d.y = ty; d.port = p.portAt || 0 }
    else { d.x += (tx - d.x) * k; d.y += (ty - d.y) * k }
    let sp = Math.hypot(p.vx, p.vy); d.sp = sp;
    d.ph += dt * sp * 2.4; d.bob = Math.abs(Math.sin(d.ph)) * Math.min(1, sp / 4);
    let wantFlip = Math.abs(p.fx) > .2 ? Math.sign(p.fx) : d.flip >= 0 ? 1 : -1; d.flip += (wantFlip - d.flip) * Math.min(1, dt * 14);
    d.lean += (clamp(p.vx / SPEED, -1.2, 1.2) * .13 - d.lean) * Math.min(1, dt * 10);
    if (s.tick < p.dashUntil || sp > 7.5) { d.trail.unshift({ x: d.x, y: d.y, t: v.time }); if (d.trail.length > 5) d.trail.pop() } else if (d.trail.length && v.time - d.trail[0].t > .12) d.trail.pop();
    if (p.alive && sp > 3.5 && started) { d.dust -= dt; if (d.dust <= 0) { d.dust = .09 + rnd() * .06; dustFx(v, d.x, d.y + .1, sp > 8 ? 1.4 : .8) } }
  }
  let me = s.players.find(p => p.id === ctx.uid), focusP = me?.alive && playing(v) ? me : s.players.find(p => p.id === s.owner) || me || s.players.find(p => p.alive);
  let focus = focusP ? v.disp.get(focusP.id) : null;
  events(v, s, me, now);
  v.shake = Math.max(0, v.shake - dt * 1.6); v.shx = (Math.random() - .5) * v.shake * 22; v.shy = (Math.random() - .5) * v.shake * 16;
  camera(v, dt, focus, intro && now < m.startsAt - 2600);
  // ------ disegno ------
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.fillStyle = v.theme.bg; g.fillRect(0, 0, v.w, v.h);
  let z = v.cam.z;
  g.drawImage(v.floor, sx(v, -M), sy(v, -M), (A.w + 2 * M) * z, (A.h + 2 * M) * z * TILT);
  if (A.theme === 'molo') seaShine(v, g);
  for (let b of A.belts) belt(v, g, b);
  // Anelli a terra: chi ha la TNT (rosso), calamita, il mio indicatore
  let owner = s.players.find(p => p.id === s.owner && p.alive);
  if (owner && started) {
    let d = v.disp.get(owner.id), pulse = .5 + .5 * Math.sin(v.time * 10);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55 + pulse * .3; let rr = 1.6 * z; g.drawImage(v.spr.red, sx(v, d.x) - rr, sy(v, d.y) - rr * TILT, rr * 2, rr * 2 * TILT); g.restore();
    if (s.tick < owner.magnetUntil) { g.save(); g.strokeStyle = '#ff7ad1'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { let k = ((v.time * .9 + i / 3) % 1), rad = MAGNET_R * (1 - k); g.globalAlpha = k * .8; g.beginPath(); g.ellipse(sx(v, d.x), sy(v, d.y), rad * z, rad * z * TILT, 0, 0, TAU); g.stroke() } g.restore() }
  }
  rim(v, g, 'back');
  // Entità ordinate per profondità
  let list = [];
  for (let o of A.obs) list.push({ y: o.t === 'box' ? o.y + o.h : o.y + o.r * .4, f: () => obstacle(v, g, o) });
  for (let it of s.items) list.push({ y: it.y, f: () => item(v, g, it, s) });
  for (let p of s.players) if (p.alive) list.push({ y: v.disp.get(p.id).y, f: () => player(v, g, p, s, now) });
  list.sort((a, b) => a.y - b.y); for (let e of list) e.f();
  rim(v, g, 'front');
  // La TNT (sopra la testa del portatore, in volo durante un passaggio o mentre cade dal cielo)
  if (owner && started) tnt(v, g, s, owner);
  drawFx(v, g, dt);
  // Luce dell'esplosione, tinta dell'ambiente, vignettatura e lampo
  g.save(); g.fillStyle = v.theme.tint; g.fillRect(0, 0, v.w, v.h);
  if (owner && started) { let left = s.roundEnd - s.tick; if (left < 60) { g.fillStyle = `rgba(255,30,10,${(.06 + .1 * (1 - left / 60)) * (.5 + .5 * Math.sin(v.time * (8 + (60 - left) * .4)))})`; g.fillRect(0, 0, v.w, v.h) } }
  g.drawImage(v.vignette, 0, 0, v.w, v.h);
  if (v.flash > 0) { g.globalAlpha = Math.min(1, v.flash); g.fillStyle = '#fff4d8'; g.fillRect(0, 0, v.w, v.h); v.flash -= dt * 2.6 }
  g.restore();
  minimap(v, s, owner);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, owner, now) }
  // Miccia che sfrigola: più forte quando la TNT è vicina (o in mano a te)
  if (owner && started && !s.end) { let d = v.disp.get(owner.id), dist = focus ? Math.hypot(d.x - focus.x, d.y - focus.y) : 6, left = s.roundEnd - s.tick; hissLevel(v, (owner.id === ctx.uid ? .09 : .02 + .05 * clamp(1 - dist / 12, 0, 1)) * (left < 60 ? 1.5 : 1)); if (left < 60 && v.time - v.beepAt > clamp(left / 60 * .5, .09, .5)) { v.beepAt = v.time; sfx(v, 'beep', owner.id === ctx.uid ? 1 : .5) } }
  else hissLevel(v, 0);
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
}
function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', started = now >= v.r.mini.startsAt;
  if (!started) return;
  if (s.round !== v.roundSeen && s.owner) {
    v.roundSeen = s.round; v.dropAt = v.time; sfx(v, 'drop');
    if (s.owner === ctx.uid) banner(v, '💣 Hai la TNT!', 'Tocca qualcuno per passarla!', 1700, 'boom'); else banner(v, 'Round ' + s.round, '💣 La TNT è di ' + name(s.owner) + ' · scappa!', 1500);
  }
  if (s.passAt !== v.passSeen) {
    if (v.passSeen >= 0 && s.prev && s.owner && s.passAt > 0 && s.passAt >= s.tick - 8) {
      sfx(v, 'pass', s.owner === ctx.uid || s.prev === ctx.uid ? 1 : .5); v.flyFrom = s.prev; v.flyAt = v.time;
      let a = v.disp.get(s.prev), b = v.disp.get(s.owner); if (a && b) { impactFx(v, (a.x + b.x) / 2, (a.y + b.y) / 2); v.shake = Math.max(v.shake, .25) }
      if (s.owner === ctx.uid) banner(v, '💣 Ce l\'hai tu!', 'Passala in fretta!', 1200, 'boom');
      else if (s.prev === ctx.uid) banner(v, '✅ Passata!', 'Ora ce l\'ha ' + name(s.owner), 1100, 'good');
      let tg = s.players.find(p => p.id === s.owner); if (tg && s.tick < tg.frozenUntil) { sfx(v, 'freeze'); if (tg.id === ctx.uid) banner(v, '❄️ Congelato!', 'Non puoi muoverti per un attimo', 1100, 'blue') }
    }
    v.passSeen = s.passAt;
  }
  if (s.booms.length > v.booms) {
    for (let b of s.booms.slice(v.booms)) if (s.tick - b.t < 30) boomFx(v, b);
    let last = s.booms.at(-1), winner = s.end ? s.players.find(p => p.alive) : null;
    if (s.tick - last.t < 30) {
      if (last.id === ctx.uid) banner(v, '💥 BOOM!', 'Sei saltato in aria! Ora guardi la sfida', 2200, 'boom');
      else banner(v, '💥 BOOM!', name(last.id) + ' è fuori!' + (winner ? ' 🏆 Vince ' + name(winner.id) + '!' : ''), 2200, 'boom');
    }
    v.booms = s.booms.length;
  }
  if (me && me.got && me.got !== v.gotSeen) { if (s.tick - me.got < 10) { let it = TNT_ITEMS[me.gotKind]; banner(v, it.icon + ' ' + it.name + '!', it.text, 1200, 'blue'); sfx(v, me.gotKind === 'portal' ? 'portal' : 'item') } v.gotSeen = me.got }
  if (me?.alive && (me.bump || me.bonk) && v.time - (v.bumpAt || 0) > .25) { v.bumpAt = v.time; sfx(v, 'bump', .6) }
}

// ---------------------------------------------------------------------------------------------
// Ostacoli e bordi in finto 3D
// ---------------------------------------------------------------------------------------------
function shade(hex, k) { let n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, gg = n >> 8 & 255, b = n & 255, f = c => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255); return `rgb(${f(r)},${f(gg)},${f(b)})` }
function box(v, g, x, y, w, h, hgt, top, front, deco) {
  let z = v.cam.z, x0 = sx(v, x), x1 = sx(v, x + w), ty0 = sy(v, y, hgt), ty1 = sy(v, y + h, hgt), fy1 = sy(v, y + h, 0);
  g.fillStyle = front; g.fillRect(x0, ty1, x1 - x0, fy1 - ty1);
  let gr = g.createLinearGradient(0, ty1, 0, fy1); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(x0, ty1, x1 - x0, fy1 - ty1);
  g.fillStyle = top; g.fillRect(x0, ty0, x1 - x0, ty1 - ty0);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x0, ty0, x1 - x0, Math.max(1, z * .05));
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1, z * .04); g.strokeRect(x0, ty0, x1 - x0, fy1 - ty0); g.beginPath(); g.moveTo(x0, ty1); g.lineTo(x1, ty1); g.stroke();
  deco?.({ x0, x1, ty0, ty1, fy1, z });
}
function cyl(v, g, x, y, r, hgt, body, topCol, deco) {
  let z = v.cam.z, cx = sx(v, x), rx = r * z, ry = r * z * TILT, yb = sy(v, y, 0), yt = sy(v, y, hgt);
  let gr = g.createLinearGradient(cx - rx, 0, cx + rx, 0); gr.addColorStop(0, shade(body, -.45)); gr.addColorStop(.35, shade(body, .15)); gr.addColorStop(.6, body); gr.addColorStop(1, shade(body, -.55));
  g.fillStyle = gr; g.beginPath(); g.moveTo(cx - rx, yt); g.lineTo(cx - rx, yb); g.ellipse(cx, yb, rx, ry, 0, PI, 0, true); g.lineTo(cx + rx, yt); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = Math.max(1, z * .035); g.stroke();
  deco?.({ cx, rx, ry, yb, yt, z, body: true });
  g.fillStyle = topCol; g.beginPath(); g.ellipse(cx, yt, rx, ry, 0, 0, TAU); g.fill(); g.stroke();
  deco?.({ cx, rx, ry, yb, yt, z, top: true });
}
function rim(v, g, side) {
  let A = v.A, th = v.theme, T = .38, RH = .5, col = th.rim;
  const stripe = A.theme === 'fabbrica', wood = A.theme === 'molo';
  const deco = ({ x0, x1, ty1, fy1, z }) => {
    if (stripe) { g.save(); g.beginPath(); g.rect(x0, ty1, x1 - x0, fy1 - ty1); g.clip(); g.fillStyle = '#1c1c1c'; for (let x = x0 - 40; x < x1; x += z * .9) { g.beginPath(); g.moveTo(x, fy1); g.lineTo(x + z * .45, fy1); g.lineTo(x + z * .45 + (fy1 - ty1), ty1); g.lineTo(x + (fy1 - ty1), ty1); g.fill() } g.restore() }
    else if (wood) { g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = x0; x < x1; x += z * 1.6) g.fillRect(x, ty1, Math.max(1, z * .06), fy1 - ty1) }
    else { g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1; for (let x = x0, i = 0; x < x1; x += z * .9, i++) { g.beginPath(); g.moveTo(x + (i % 2) * z * .45, ty1); g.lineTo(x + (i % 2) * z * .45, fy1); g.stroke() } g.beginPath(); g.moveTo(x0, (ty1 + fy1) / 2); g.lineTo(x1, (ty1 + fy1) / 2); g.stroke() }
  };
  if (side === 'back') {
    box(v, g, -T, -T, A.w + 2 * T, T, RH, col[0], col[1], deco);
    box(v, g, -T, 0, T, A.h, RH, col[0], col[1]); box(v, g, A.w, 0, T, A.h, RH, col[0], col[1]);
    if (wood) for (let x = 0; x <= A.w; x += A.w / 6) postBollard(v, g, x, -T / 2);
  } else {
    box(v, g, -T, A.h, A.w + 2 * T, T, RH, col[0], col[1], deco);
    if (wood) for (let x = 0; x <= A.w; x += A.w / 6) postBollard(v, g, x, A.h + T / 2);
  }
}
function postBollard(v, g, x, y) { cyl(v, g, x, y, .22, .75, '#3a2a1e', '#5a4632') }
function obstacle(v, g, o) {
  let k = o.kind, z = v.cam.z, line = (a, b, c, d, col, w = 1) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke() };
  if (o.t === 'box') {
    if (k === 'crate' || k === 'fish') {
      box(v, g, o.x, o.y, o.w, o.h, o.hgt, k === 'fish' ? '#cfefff' : '#d49a56', '#a86c34', ({ x0, x1, ty0, ty1, fy1, z }) => {
        let fw = Math.max(2, z * .12);
        g.strokeStyle = '#7a4a22'; g.lineWidth = fw; g.strokeRect(x0 + fw / 2, ty1 + fw / 2, x1 - x0 - fw, fy1 - ty1 - fw);
        if (k === 'crate') { line(x0 + fw, ty1 + fw, x1 - fw, fy1 - fw, '#7a4a22', fw); for (let i = 1; i < 4; i++) line(x0, ty0 + (ty1 - ty0) * i / 4, x1, ty0 + (ty1 - ty0) * i / 4, 'rgba(90,50,20,.45)', 1); g.font = `900 ${z * .34}px system-ui`; g.textAlign = 'center'; g.fillStyle = 'rgba(60,30,10,.55)'; g.fillText('TNT', (x0 + x1) / 2, (ty0 + ty1) / 2 + z * .12) }
        else { g.fillStyle = '#b8c4cc'; for (let i = 0; i < 4; i++) { let fx = x0 + (x1 - x0) * (.2 + i * .2), fy = ty0 + (ty1 - ty0) * (.35 + (i % 2) * .3); g.beginPath(); g.ellipse(fx, fy, z * .28, z * .1, .3, 0, TAU); g.fill(); g.beginPath(); g.moveTo(fx + z * .26, fy); g.lineTo(fx + z * .4, fy - z * .08); g.lineTo(fx + z * .4, fy + z * .08); g.fill() } g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 6; i++) g.fillRect(x0 + (x1 - x0) * roll(o.i, i, 1), ty0 + (ty1 - ty0) * roll(o.i, i, 2), z * .1, z * .06) }
      });
    } else if (k === 'cart') {
      box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#3a302a', '#6b717c', ({ x0, x1, ty0, ty1, fy1, z }) => {
        g.fillStyle = '#8a9099'; g.fillRect(x0, ty1, x1 - x0, z * .12);
        for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? '#4a3e36' : '#5a4c40'; g.beginPath(); g.arc(x0 + (x1 - x0) * roll(o.i, i, 3), ty0 + (ty1 - ty0) * roll(o.i, i, 4), z * (.14 + roll(o.i, i, 5) * .12), 0, TAU); g.fill() }
        g.fillStyle = '#ffd84a'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x0 + (x1 - x0) * roll(o.i, i, 6), ty0 + (ty1 - ty0) * roll(o.i, i, 7), z * .06, 0, TAU); g.fill() }
        g.fillStyle = '#c8ccd4'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x0 + (x1 - x0) * (.1 + i * .2), ty1 + z * .25, z * .04, 0, TAU); g.fill() }
        g.fillStyle = '#26282c'; for (let wx of [x0 + z * .35, x1 - z * .35]) { g.beginPath(); g.arc(wx, fy1 - z * .05, z * .22, 0, TAU); g.fill(); g.fillStyle = '#8a9099'; g.beginPath(); g.arc(wx, fy1 - z * .05, z * .08, 0, TAU); g.fill(); g.fillStyle = '#26282c' }
      });
    } else if (k === 'steel') {
      box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#9aaabe', '#5c6b80', ({ x0, x1, ty0, ty1, fy1, z }) => {
        line(x0, ty0, x1, ty1, 'rgba(255,255,255,.25)', 2); line(x1, ty0, x0, ty1, 'rgba(255,255,255,.25)', 2);
        let bw = (x1 - x0) * .6, bx = (x0 + x1) / 2 - bw / 2, by = ty1 + (fy1 - ty1) * .3, bh = (fy1 - ty1) * .3; g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); g.fillStyle = '#ffcc22'; g.fillRect(bx, by, bw, bh); g.fillStyle = '#1c1c1c'; for (let x = bx - bh; x < bx + bw; x += bh) { g.beginPath(); g.moveTo(x, by + bh); g.lineTo(x + bh * .5, by + bh); g.lineTo(x + bh, by); g.lineTo(x + bh * .5, by); g.fill() } g.restore();
        g.fillStyle = '#cfd8e4'; for (let [a, b] of [[x0, ty0], [x1, ty0], [x0, ty1], [x1, ty1]]) { g.beginPath(); g.arc(a + (a === x0 ? 1 : -1) * z * .14, b + (b === ty0 ? 1 : -1) * z * .1, z * .05, 0, TAU); g.fill() }
      });
    } else if (k === 'pallet') {
      box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#d8aa6c', '#b4864a', ({ x0, x1, ty0, ty1, fy1, z }) => {
        g.fillStyle = 'rgba(200,170,120,.8)'; g.fillRect((x0 + x1) / 2 - z * .1, ty0, z * .2, ty1 - ty0);
        g.fillStyle = '#8a6a3a'; g.fillRect(x0, fy1 - z * .16, x1 - x0, z * .16); g.fillStyle = '#5a4424'; for (let i = 0; i < 3; i++) g.fillRect(x0 + (x1 - x0) * (.1 + i * .35), fy1 - z * .14, z * .2, z * .1);
        g.fillStyle = '#c8281e'; g.font = `900 ${z * .26}px system-ui`; g.textAlign = 'center'; g.fillText('BOTTI', (x0 + x1) / 2, (ty1 + fy1) / 2);
      });
    } else if (k === 'container') {
      let c = ['#c8382e', '#2e6fc8', '#2e9a5a', '#e08a2a'][o.v % 4];
      box(v, g, o.x, o.y, o.w, o.h, o.hgt, shade(c, .12), shade(c, -.2), ({ x0, x1, ty0, ty1, fy1, z }) => {
        for (let x = x0 + z * .25; x < x1 - z * .1; x += z * .32) line(x, ty1 + z * .08, x, fy1 - z * .08, 'rgba(0,0,0,.25)', Math.max(1, z * .06));
        for (let y = ty0 + z * .3; y < ty1; y += z * .4) line(x0 + z * .1, y, x1 - z * .1, y, 'rgba(0,0,0,.18)', Math.max(1, z * .05));
        g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `900 ${z * .3}px system-ui`; g.textAlign = 'center'; g.fillText(['STAR·LINE', 'PARTY CO', 'MARE', 'BOTTI SPA'][o.v % 4], (x0 + x1) / 2, ty1 + (fy1 - ty1) * .45);
      });
    } else box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#999', '#666');
    return;
  }
  if (k === 'barrel') {
    cyl(v, g, o.x, o.y, o.r, o.hgt, '#c8281e', '#a81e16', ({ cx, rx, ry, yb, yt, z, body, top }) => {
      if (body) { g.strokeStyle = '#5a0c08'; g.lineWidth = Math.max(1.5, z * .07); for (let k2 of [.22, .78]) { let y = yt + (yb - yt) * k2; g.beginPath(); g.ellipse(cx, y, rx, ry, 0, 0, PI); g.stroke() } g.fillStyle = '#ffd84a'; g.font = `900 ${z * .42}px system-ui`; g.textAlign = 'center'; g.fillText('⚠', cx, (yt + yb) / 2 + z * .15) }
      if (top) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cx, yt, rx * .78, ry * .78, 0, 0, TAU); g.stroke(); g.fillStyle = '#3a0805'; g.beginPath(); g.ellipse(cx + rx * .4, yt, rx * .14, ry * .14, 0, 0, TAU); g.fill() }
    });
  } else if (k === 'rock' || k === 'boulder') {
    let cx = sx(v, o.x), rx = o.r * z, yb = sy(v, o.y, 0), yt = sy(v, o.y, o.hgt * .85), n = 14, pts = [];
    for (let i = 0; i < n; i++) { let a = i / n * TAU, j = .86 + roll(o.i, i, 11) * .26, up = Math.sin(a) < 0; let cyy = up ? yt : yb, rr = up ? .82 : 1; pts.push([cx + Math.cos(a) * rx * j * rr, cyy + Math.sin(a) * rx * TILT * j * rr]) }
    let gr = g.createLinearGradient(0, yt - rx * TILT, 0, yb + rx * TILT); gr.addColorStop(0, '#b8aa98'); gr.addColorStop(.5, '#867866'); gr.addColorStop(1, '#4e4438');
    g.fillStyle = gr; g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,24,18,.6)'; g.lineWidth = Math.max(1, z * .04); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(cx - rx * .25, yt - rx * TILT * .25, rx * .38, rx * TILT * .22, -.3, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(40,30,20,.45)'; g.beginPath(); g.moveTo(cx + rx * .1, yt - rx * .1); g.lineTo(cx + rx * .25, yt + rx * .25); g.lineTo(cx + rx * .1, yb - rx * .1); g.stroke();
  } else if (k === 'bollard') {
    cyl(v, g, o.x, o.y, o.r * .75, o.hgt, '#2a2e36', '#3a404a', ({ cx, rx, yb, yt, z, body }) => { if (body) { g.fillStyle = '#d9c08a'; g.fillRect(cx - rx, yt + (yb - yt) * .45, rx * 2, z * .14); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(cx - rx, yt + (yb - yt) * .45 + z * .1, rx * 2, z * .04) } });
  } else if (k === 'tank') {
    cyl(v, g, o.x, o.y, o.r, o.hgt, '#c8ccd4', '#e6e9ee', ({ cx, rx, ry, yb, yt, z, body, top }) => {
      if (body) { g.fillStyle = '#c8281e'; g.fillRect(cx - rx, yt + (yb - yt) * .25, rx * 2, z * .18); g.fillStyle = '#1c1c1c'; g.font = `900 ${z * .3}px system-ui`; g.textAlign = 'center'; g.fillText('⚠ GAS', cx, yt + (yb - yt) * .7) }
      if (top) { g.fillStyle = '#6a6f78'; g.beginPath(); g.ellipse(cx, yt - z * .08, rx * .25, ry * .25, 0, 0, TAU); g.fill(); g.fillStyle = '#c8281e'; g.fillRect(cx - z * .2, yt - z * .3, z * .4, z * .1) }
    });
  } else if (k === 'lighthouse') {
    cyl(v, g, o.x, o.y, o.r, o.hgt, '#f2efe8', '#c8281e', ({ cx, rx, yb, yt, z, body, top }) => {
      if (body) { g.fillStyle = '#c8281e'; for (let i = 0; i < 3; i++) { let y = yt + (yb - yt) * (.12 + i * .3); g.fillRect(cx - rx, y, rx * 2, (yb - yt) * .14) } }
      if (top) { let ly = yt - z * .45, pulse = .6 + .4 * Math.sin(v.time * 3); g.fillStyle = '#2a2e36'; g.fillRect(cx - rx * .55, ly, rx * 1.1, z * .45); g.fillStyle = `rgba(255,230,120,${pulse})`; g.fillRect(cx - rx * .42, ly + z * .07, rx * .84, z * .3); g.fillStyle = '#c8281e'; g.beginPath(); g.moveTo(cx - rx * .7, ly); g.lineTo(cx, ly - z * .45); g.lineTo(cx + rx * .7, ly); g.fill(); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .35 * pulse; let s2 = z * 2.4; g.drawImage(v.spr.glow, cx - s2 / 2, ly + z * .2 - s2 / 2, s2, s2); g.restore() }
    });
  }
}
function belt(v, g, b) {
  let z = v.cam.z, x0 = sx(v, b.x), x1 = sx(v, b.x + b.w), y0 = sy(v, b.y, .08), y1 = sy(v, b.y + b.h, .08);
  g.fillStyle = '#2a2c30'; g.fillRect(x0 - z * .12, y0 - z * .05, x1 - x0 + z * .24, y1 - y0 + z * .2);
  g.fillStyle = '#3c3f46'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  let off = (v.time * 2.6 * b.dx * z) % (z * 1.2); g.strokeStyle = '#ffcc22'; g.lineWidth = Math.max(2, z * .12); g.globalAlpha = .8;
  for (let x = x0 - z * 2.4 + off; x < x1 + z * 2.4; x += z * 1.2) { let m2 = (y0 + y1) / 2, d = b.dx * z * .35; g.beginPath(); g.moveTo(x - d, y0 + (y1 - y0) * .2); g.lineTo(x, m2); g.lineTo(x - d, y1 - (y1 - y0) * .2); g.stroke() }
  g.globalAlpha = .25; g.fillStyle = '#000'; for (let x = x0 + off % (z * .4); x < x1; x += z * .4) g.fillRect(x, y0, 1, y1 - y0);
  g.restore();
  g.fillStyle = '#8a9099'; for (let xx of [x0, x1]) { g.beginPath(); g.ellipse(xx, (y0 + y1) / 2, z * .14, (y1 - y0) / 2 + 2, 0, 0, TAU); g.fill() }
}
function seaShine(v, g) {
  let A = v.A, z = v.cam.z; g.save(); g.globalAlpha = .35; g.strokeStyle = '#ffd6b0'; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    let side = i % 4, k = roll(7, i, 1), t = v.time * .6 + k * 10, x, y;
    if (side === 0) { x = -M + 1 + k * (A.w + 2 * M - 2); y = -M + 1 + roll(7, i, 2) * (M - 2) } else if (side === 1) { x = -M + 1 + k * (A.w + 2 * M - 2); y = A.h + 1 + roll(7, i, 2) * (M - 2) } else if (side === 2) { x = -M + 1 + roll(7, i, 2) * (M - 2); y = k * A.h } else { x = A.w + 1 + roll(7, i, 2) * (M - 2); y = k * A.h }
    let a = .5 + .5 * Math.sin(t * 2 + i); g.globalAlpha = .1 + .35 * a; g.beginPath(); g.moveTo(sx(v, x), sy(v, y)); g.quadraticCurveTo(sx(v, x + .5), sy(v, y) - 3, sx(v, x + 1 + a * .4), sy(v, y)); g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Personaggi (PNG animati), oggetti e TNT
// ---------------------------------------------------------------------------------------------
function imgOk(img) { return img && !img.failed && img.complete && img.naturalWidth > 0 }
function sooty(v, id) {
  let a = v.imgs[id]; if (a.soot !== undefined) return a.soot;
  a.soot = null; if (!imgOk(a.img)) return null;
  try { let w = Math.min(256, a.img.naturalWidth), h = Math.round(w * a.img.naturalHeight / a.img.naturalWidth), c = mkCanvas(w, h), g = c.getContext('2d'); g.drawImage(a.img, 0, 0, w, h); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(40,24,14,.62)'; g.fillRect(0, 0, w, h); a.soot = c } catch { }
  return a.soot;
}
function sprite(v, g, id, X, Y, z, opts = {}) {
  let a = v.imgs[id], img = opts.img || (imgOk(a.img) ? a.img : null), hgt = CHAR_H * z, wid;
  if (img) { let asp = (img.naturalWidth || img.width) / (img.naturalHeight || img.height); wid = hgt * asp; if (wid > 1.9 * z) { wid = 1.9 * z; hgt = wid / asp } }
  g.save(); g.translate(X, Y); if (opts.rot) g.rotate(opts.rot); g.scale(opts.sx ?? 1, opts.sy ?? 1); if (opts.alpha !== undefined) g.globalAlpha = opts.alpha;
  if (opts.glow) { g.shadowColor = opts.glow; g.shadowBlur = opts.blur || 16 }
  if (img) g.drawImage(img, -wid / 2, -hgt, wid, hgt);
  else { g.fillStyle = a.color; g.beginPath(); g.arc(0, -hgt * .45, z * .62, 0, TAU); g.fill(); g.shadowBlur = 0; g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); g.font = `${z * .7}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.icon, 0, -hgt * .45) }
  g.restore();
  return { hgt, wid };
}
function player(v, g, p, s, now) {
  let d = v.disp.get(p.id), z = v.cam.z, X = sx(v, d.x), Yg = sy(v, d.y), t = s.tick, mine = p.id === v.ctx.uid, hold = p.id === s.owner, ink = v.imgs[p.id].color;
  let frozen = t < p.frozenUntil, stun = t < p.stunUntil && !frozen, lift = d.bob * .2 * z;
  // ombra e anello del colore del giocatore
  let sw = z * (1.15 - d.bob * .15); g.drawImage(v.spr.shadow, X - sw / 2, Yg - sw * TILT * .32, sw, sw * TILT * .64);
  g.save(); g.lineWidth = Math.max(2, z * .07); g.strokeStyle = ink; g.globalAlpha = .9; g.beginPath(); g.ellipse(X, Yg, z * .52, z * .52 * TILT, 0, 0, TAU); g.stroke();
  if (mine) { g.strokeStyle = '#7ff3ff'; g.setLineDash([z * .2, z * .14]); g.lineDashOffset = -v.time * z; g.beginPath(); g.ellipse(X, Yg, z * .66, z * .66 * TILT, 0, 0, TAU); g.stroke() }
  g.restore();
  // scia dello scatto
  d.trail.forEach((q, i) => { if (i === 0) return; sprite(v, g, p.id, sx(v, q.x), sy(v, q.y), z, { sx: d.flip, alpha: .28 * (1 - i / 5) }) });
  let wob = stun ? Math.sin(v.time * 22) * .14 : 0, shake = hold && s.roundEnd - t < 60 ? (Math.random() - .5) * z * .06 : 0;
  let sq = 1 + Math.sin(d.ph * 2) * .05 * Math.min(1, d.sp / 4), dashing = t < p.dashUntil;
  let info = sprite(v, g, p.id, X + shake, Yg - lift, z, { rot: d.lean + wob, sx: d.flip * (dashing ? 1.12 : 1) / Math.sqrt(sq), sy: sq * (dashing ? .92 : 1), glow: hold ? 'rgba(255,70,20,.95)' : mine ? 'rgba(127,243,255,.7)' : null, blur: hold ? 18 + 8 * Math.sin(v.time * 12) : 10 });
  let top = Yg - lift - info.hgt;
  if (frozen) { g.save(); let w2 = Math.max(info.wid, z * 1.1) + z * .2; let gr = g.createLinearGradient(X - w2 / 2, top, X + w2 / 2, Yg); gr.addColorStop(0, 'rgba(220,250,255,.75)'); gr.addColorStop(1, 'rgba(120,200,255,.5)'); g.fillStyle = gr; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(X - w2 / 2, top - z * .1, w2, Yg - top + z * .1, z * .18) : g.rect(X - w2 / 2, top - z * .1, w2, Yg - top + z * .1); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(X - w2 / 2 + z * .15, top + z * .1, z * .1, (Yg - top) * .6); g.restore() }
  if (t < p.shieldUntil) { g.save(); let k = .5 + .5 * Math.sin(v.time * 8), rr = Math.max(info.wid, info.hgt) * .62; let gr = g.createRadialGradient(X, Yg - info.hgt / 2, rr * .5, X, Yg - info.hgt / 2, rr); gr.addColorStop(0, 'rgba(110,231,255,0)'); gr.addColorStop(.85, `rgba(110,231,255,${.25 + k * .2})`); gr.addColorStop(1, 'rgba(255,255,255,.8)'); g.fillStyle = gr; g.beginPath(); g.ellipse(X, Yg - info.hgt / 2, rr * .85, rr, 0, 0, TAU); g.fill(); g.restore() }
  if (t < p.turboUntil && d.sp > 1) { g.save(); g.strokeStyle = 'rgba(255,216,74,.8)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { let yy = Yg - info.hgt * (.2 + i * .2), len = z * (.5 + Math.random() * .5), dir = -Math.sign(p.vx || 1); g.beginPath(); g.moveTo(X + dir * info.wid * .45, yy); g.lineTo(X + dir * (info.wid * .45 + len), yy); g.stroke() } g.restore() }
  if (stun) { g.save(); g.font = `${z * .32}px system-ui`; g.textAlign = 'center'; for (let i = 0; i < 3; i++) { let a = v.time * 6 + i * TAU / 3; g.fillText('⭐', X + Math.cos(a) * z * .45, top - z * .1 + Math.sin(a) * z * .14) } g.restore() }
  if (p.magnet || p.freeze) { g.save(); g.font = `${z * .34}px system-ui`; g.textAlign = 'center'; g.fillText((p.freeze ? '❄️' : '') + (p.magnet ? '🧲' : ''), X + info.wid * .5, top + z * .3); g.restore() }
  // etichetta col nome
  let ly = top - (hold ? z * 1.05 : z * .22), name = v.r.players[p.id]?.name || 'Concorrente', fs = Math.max(10, Math.min(15, z * .36));
  g.save(); g.font = `900 ${fs}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let tw = Math.min(g.measureText(name).width, fs * 8) + fs * 1.1;
  g.fillStyle = mine ? ink : 'rgba(16,8,6,.78)'; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(X - tw / 2, ly - fs * .8, tw, fs * 1.6, fs * .8) : g.rect(X - tw / 2, ly - fs * .8, tw, fs * 1.6); g.fill(); g.stroke();
  g.fillStyle = mine ? '#120806' : '#fff'; g.fillText(name.length > 14 ? name.slice(0, 13) + '…' : name, X, ly + 1);
  if (mine) { g.fillStyle = '#7ff3ff'; g.font = `1000 ${fs * .9}px system-ui`; g.fillText('▼ TU', X, ly - fs * 1.5 + Math.sin(v.time * 5) * 2) }
  g.restore();
  d.head = { x: d.x, y: d.y, h: (Yg - top) / (z * HK) - .05 };
}
function item(v, g, it, s) {
  let z = v.cam.z, info = TNT_ITEMS[it.kind], age = s.tick - it.at, left = it.until - s.tick;
  if (left < 40 && Math.floor(v.time * 8) % 2) return;
  let pop = clamp(age / 8, 0, 1), sc = pop < 1 ? pop * 1.25 : 1, h = .55 + Math.sin(v.time * 3 + it.id) * .12, X = sx(v, it.x), Yg = sy(v, it.y), Y = sy(v, it.y, h), r = z * .36 * sc;
  g.drawImage(v.spr.shadow, X - z * .4, Yg - z * .14, z * .8, z * .28);
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(v.spr.glow, X - r * 2.4, Y - r * 2.4, r * 4.8, r * 4.8); g.restore();
  let gr = g.createRadialGradient(X - r * .3, Y - r * .35, r * .1, X, Y, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.5, info.ink); gr.addColorStop(1, shade(info.ink, -.45));
  g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.stroke();
  g.font = `${r * 1.15}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(info.icon, X, Y + 1);
}
// La miccia: curva fissa, se ne disegna solo la parte non ancora bruciata.
const FUSE = Array.from({ length: 24 }, (_, i) => { let t = i / 23; return [Math.sin(t * 3.1) * .2 + t * .1, -.68 - t * .5 + Math.sin(t * 6) * .02] });
function tnt(v, g, s, owner) {
  let z = v.cam.z, d = v.disp.get(owner.id), hx = d.x, hy = d.y, hh = (d.head?.h ?? CHAR_H) + .02, rot = 0;
  if (v.flyFrom && v.time - v.flyAt < .3) { let a = v.disp.get(v.flyFrom), k = (v.time - v.flyAt) / .3; if (a) { let ah = a.head?.h ?? CHAR_H; hx = lerp(a.x, hx, k); hy = lerp(a.y, hy, k); hh = lerp(ah, hh, k) + Math.sin(k * PI) * 1.3; rot = k * TAU } }
  else if (v.dropAt && v.time - v.dropAt < .55 && s.tick - s.roundStart < 14) { let k = (v.time - v.dropAt) / .55; hh += (1 - k) * (1 - k) * 8; rot = (1 - k) * 3 }
  let span = Math.max(1, s.roundEnd - s.roundStart), left = s.roundEnd - s.tick, frac = clamp(left / span, 0, 1), danger = left < 60;
  let X = sx(v, hx), Y = sy(v, hy, hh);
  if (danger) { X += (Math.random() - .5) * z * .05; Y += (Math.random() - .5) * z * .05 }
  drawTNT(v, g, X, Y, z * 1.05, frac, danger, rot, left);
}
function drawTNT(v, g, X, Y, u, frac, danger, rot, left = 99) {
  g.save(); g.translate(X, Y); g.rotate(rot);
  if (danger) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5 + .4 * Math.sin(v.time * (10 + (60 - left) * .5)); g.drawImage(v.spr.red, -u * 1.1, -u * 1.4, u * 2.2, u * 2.2); g.restore() }
  const stick = (cx, by, w, h) => {
    let gr = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); gr.addColorStop(0, '#6e0a0e'); gr.addColorStop(.3, '#e8333a'); gr.addColorStop(.55, '#c81e26'); gr.addColorStop(1, '#5a070b');
    g.fillStyle = gr; g.fillRect(cx - w / 2, by - h, w, h);
    g.fillStyle = '#4a0508'; g.beginPath(); g.ellipse(cx, by, w / 2, w * .22, 0, 0, PI); g.fill();
    g.fillStyle = '#e86a60'; g.beginPath(); g.ellipse(cx, by - h, w / 2, w * .22, 0, 0, TAU); g.fill();
    g.fillStyle = '#f2dcb4'; g.beginPath(); g.ellipse(cx, by - h, w * .28, w * .12, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(cx - w * .28, by - h + w * .2, w * .12, h - w * .3);
  };
  let w = .22 * u, h = .64 * u;
  stick(-.21 * u, -.02 * u, w, h * .96); stick(.21 * u, -.02 * u, w, h * .96); stick(0, .03 * u, w, h);
  // nastro nero con fibbia
  g.fillStyle = '#16120f'; g.fillRect(-.34 * u, -.3 * u, .68 * u, .12 * u); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-.34 * u, -.3 * u, .68 * u, .025 * u);
  g.fillStyle = '#d8b24a'; g.fillRect(-.05 * u, -.31 * u, .1 * u, .14 * u);
  g.save(); g.translate(0, -.42 * u); g.rotate(-HPI); g.fillStyle = '#fff1d8'; g.font = `1000 ${.11 * u}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TNT', -.04 * u, 0); g.restore();
  if (danger && Math.sin(v.time * (12 + (60 - left) * .6)) > .3) { g.fillStyle = 'rgba(255,240,220,.55)'; g.fillRect(-.33 * u, -.66 * u, .66 * u, .66 * u) }
  // miccia
  let n = Math.max(1, Math.round(frac * (FUSE.length - 1)));
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#2a1a0e'; g.lineWidth = .06 * u; g.beginPath(); for (let i = 0; i <= n; i++) { let [a, b] = FUSE[i]; i ? g.lineTo(a * u, b * u) : g.moveTo(a * u, b * u) } g.stroke();
  g.strokeStyle = '#c8a070'; g.lineWidth = .03 * u; g.setLineDash([.04 * u, .05 * u]); g.stroke(); g.setLineDash([]);
  let [tx, ty] = FUSE[n], fl = .75 + Math.random() * .5;
  g.globalCompositeOperation = 'lighter';
  g.drawImage(v.spr.glow, tx * u - .45 * u * fl, ty * u - .45 * u * fl, .9 * u * fl, .9 * u * fl);
  g.strokeStyle = '#ffe08a'; g.lineWidth = Math.max(1, .02 * u);
  for (let i = 0; i < 6; i++) { let a = Math.random() * TAU, l = (.08 + Math.random() * .16) * u; g.beginPath(); g.moveTo(tx * u, ty * u); g.lineTo(tx * u + Math.cos(a) * l, ty * u + Math.sin(a) * l); g.stroke() }
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(tx * u, ty * u, .045 * u, 0, TAU); g.fill();
  g.restore();
  // scintille e fumo dalla punta della miccia (in coordinate dello schermo)
  let c = Math.cos(rot), sn = Math.sin(rot), px = X + (tx * c - ty * sn) * u, py = Y + (tx * sn + ty * c) * u;
  v.sparkAcc = (v.sparkAcc || 0) + 1;
  for (let i = 0; i < (danger ? 3 : 2); i++) { let a = -HPI + (Math.random() - .5) * 2.6, sp = (40 + Math.random() * 90) * u / 40; v.parts.push({ scr: 1, x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .25 + Math.random() * .3, max: .5, col: Math.random() < .5 ? '#ffd84a' : '#ff8a2a', k: 'spark', g: 260 * u / 40 }) }
  if (v.sparkAcc % 4 === 0) v.parts.push({ scr: 1, x: px, y: py, vx: (Math.random() - .5) * 10, vy: -20 - Math.random() * 15, life: 1, max: 1, k: 'puff', s: u * .14 });
}

// ---------------------------------------------------------------------------------------------
// Effetti: polvere, urti, portali ed esplosione (fiammata, onda d'urto, fumo, detriti, volo)
// ---------------------------------------------------------------------------------------------
function dustFx(v, x, y, s) { if (v.fx.length < 260) v.fx.push({ k: 'dust', x: x + (rnd() - .5) * .3, y, h: .05, t0: v.time, dur: .55, r: .32 * s, vh: .5 + rnd() * .4 }) }
function impactFx(v, x, y) {
  v.fx.push({ k: 'impact', x, y, t0: v.time, dur: .45 });
  for (let i = 0; i < 14; i++) { let a = rnd() * TAU, sp = 3 + rnd() * 4; v.parts.push({ x, y, h: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vh: 2 + rnd() * 3, life: .35 + rnd() * .25, max: .6, col: rnd() < .5 ? '#ffffff' : '#ffe08a', k: 'spark' }) }
}
function portalFx(v, p) { v.fx.push({ k: 'portal', x: p.portFrom.x, y: p.portFrom.y, t0: v.time, dur: .7 }, { k: 'portal', x: p.x, y: p.y, t0: v.time, dur: .7, inv: 1 }) }
function boomFx(v, b) {
  sfx(v, 'boom'); scorch(v, b.x, b.y);
  v.flash = .6; v.shake = 1.1;
  v.fx.push({ k: 'light', x: b.x, y: b.y, t0: v.time, dur: .9 }, { k: 'ring', x: b.x, y: b.y, t0: v.time, dur: .55 }, { k: 'ring', x: b.x, y: b.y, t0: v.time + .08, dur: .7, thin: 1 });
  for (let i = 0; i < 20; i++) { let a = rnd() * TAU, d = rnd() * .9; v.fx.push({ k: 'smoke', x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d * .7, h: .4 + rnd() * 1.4, vx: Math.cos(a) * (.4 + rnd() * .8), vy: Math.sin(a) * .4, vh: .7 + rnd() * 1.1, r0: .6, r1: 1.8 + rnd() * 1.2, t0: v.time + .05 + rnd() * .2, dur: 1.8 + rnd() * 1.4 }) }
  for (let i = 0; i < 16; i++) { let a = rnd() * TAU, d = rnd() * 1.1; v.fx.push({ k: 'fire', x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d * .7, h: .3 + rnd() * 1.6, vx: Math.cos(a) * 1.8, vy: Math.sin(a) * 1.2, vh: 1.2 + rnd() * 1.5, r0: .4, r1: 1.6 + rnd() * 1.4, t0: v.time + rnd() * .12, dur: .4 + rnd() * .35 }) }
  for (let i = 0; i < 70; i++) { let a = rnd() * TAU, sp = 4 + rnd() * 9; v.parts.push({ x: b.x, y: b.y, h: .8 + rnd(), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 3 + rnd() * 8, life: .5 + rnd() * .8, max: 1.3, col: ['#fff6c8', '#ffd84a', '#ff8a2a', '#ff5a1a'][i % 4], k: 'spark' }) }
  for (let i = 0; i < 18; i++) { let a = rnd() * TAU, sp = 2 + rnd() * 5; v.parts.push({ x: b.x, y: b.y, h: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 4 + rnd() * 6, life: 1.4 + rnd() * .6, max: 2, col: ['#c81e26', '#2a1a12', '#f2dcb4', '#5a3a22'][i % 4], k: 'chunk', rot: rnd() * 6, vr: (rnd() - .5) * 18, s: .08 + rnd() * .1 }) }
  let dx = b.x - v.A.cx || .5; v.fx.push({ k: 'fly', id: b.id, x: b.x, y: b.y, dx: Math.sign(dx) * (2 + rnd() * 1.5), t0: v.time, dur: 2.1 });
}
function drawFx(v, g, dt) {
  let t = v.time, z = v.cam.z;
  v.fx = v.fx.filter(f => t - f.t0 < f.dur);
  const at = f => clamp((t - f.t0) / f.dur, 0, 1);
  // fumo e polvere (normale)
  for (let f of v.fx) {
    if (t < f.t0) continue; let k = at(f), e = t - f.t0;
    if (f.k === 'smoke') { let r = lerp(f.r0, f.r1, Math.sqrt(k)) * z; g.globalAlpha = (1 - k) * .85; g.drawImage(v.spr.smoke, sx(v, f.x + f.vx * e) - r, sy(v, f.y + f.vy * e, f.h + f.vh * e) - r, r * 2, r * 2) }
    else if (f.k === 'dust') { let r = f.r * z * (1 + k * 1.5); g.globalAlpha = (1 - k) * .6; g.drawImage(v.spr.dust, sx(v, f.x) - r, sy(v, f.y, f.h + f.vh * e) - r * .8, r * 2, r * 1.6) }
  }
  g.globalAlpha = 1;
  // anelli, luci, impatti, portali
  for (let f of v.fx) {
    if (t < f.t0) continue; let k = at(f), X = sx(v, f.x), Y = sy(v, f.y);
    if (f.k === 'ring') { let rr = BLAST * 1.15 * (1 - Math.pow(1 - k, 3)) * z; g.save(); g.strokeStyle = f.thin ? `rgba(255,255,255,${1 - k})` : `rgba(255,200,120,${(1 - k) * .9})`; g.lineWidth = (f.thin ? 2 : 10) * (1 - k) + 1; g.beginPath(); g.ellipse(X, Y, rr, rr * TILT, 0, 0, TAU); g.stroke(); g.restore() }
    else if (f.k === 'light') { let rr = z * (5 + k * 3); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - k) * .9; g.drawImage(v.spr.fire, X - rr, Y - rr * .8 - z, rr * 2, rr * 1.6); g.restore() }
    else if (f.k === 'impact') { let s2 = z * (.6 + k * .9); g.save(); g.translate(X, sy(v, f.y, 1)); g.rotate(k * .6); g.globalAlpha = 1 - k; g.fillStyle = '#fff4b0'; g.strokeStyle = '#ff6a2a'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 16; i++) { let a = i / 16 * TAU, rr = i % 2 ? s2 * .45 : s2; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#c8281e'; g.font = `1000 ${z * .38}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PAF!', 0, 1); g.restore() }
    else if (f.k === 'portal') { g.save(); g.strokeStyle = '#b58bff'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { let kk = f.inv ? 1 - k : k, rr = z * (.3 + kk * 1.2 + i * .2); g.globalAlpha = (1 - k) * .9; g.beginPath(); g.ellipse(X, Y - z * .8, rr, rr * .5, t * 6 + i, 0, TAU); g.stroke() } g.restore() }
  }
  // fiammate (additive)
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let f of v.fx) { if (f.k !== 'fire' || t < f.t0) continue; let k = at(f), e = t - f.t0, r = lerp(f.r0, f.r1, Math.sqrt(k)) * z; g.globalAlpha = k < .2 ? 1 : (1 - k) / .8; g.drawImage(v.spr.fire, sx(v, f.x + f.vx * e) - r, sy(v, f.y + f.vy * e, f.h + f.vh * e) - r, r * 2, r * 2) }
  g.restore();
  // particelle
  let keep = [];
  for (let p of v.parts) {
    p.life -= dt; if (p.life <= 0) continue; keep.push(p);
    if (p.scr) {
      if (p.k === 'puff') { p.x += p.vx * dt; p.y += p.vy * dt; let k = 1 - p.life / p.max, r = p.s * (1 + k * 2.5); g.globalAlpha = (1 - k) * .45; g.drawImage(v.spr.smoke, p.x - r, p.y - r, r * 2, r * 2); continue }
      let ox = p.x, oy = p.y; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = clamp(p.life / p.max * 2, 0, 1); g.strokeStyle = p.col; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ox, oy); g.lineTo(p.x, p.y); g.stroke(); continue;
    }
    let ox = sx(v, p.x), oy = sy(v, p.y, p.h);
    p.vh -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; if (p.h < 0) { p.h = 0; p.vh *= -.35; p.vx *= .6; p.vy *= .6 }
    let X = sx(v, p.x), Y = sy(v, p.y, p.h); g.globalAlpha = clamp(p.life / p.max * 2, 0, 1);
    if (p.k === 'chunk') { p.rot += p.vr * dt; g.save(); g.translate(X, Y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-p.s * z / 2, -p.s * z / 4, p.s * z, p.s * z / 2); g.restore() }
    else { g.strokeStyle = p.col; g.lineWidth = Math.max(1.5, z * .05); g.beginPath(); g.moveTo(ox, oy); g.lineTo(X, Y); g.stroke() }
  }
  v.parts = keep.length > 600 ? keep.slice(-600) : keep;
  g.globalAlpha = 1;
  // chi salta in aria vola via fuori dallo schermo, annerito, girando su sé stesso
  for (let f of v.fx) {
    if (f.k !== 'fly') continue; let e = t - f.t0, k = at(f), h = 13 * e - 5 * e * e, x = f.x + f.dx * e, y = f.y + e * 1.2;
    let X = sx(v, x), Y = sy(v, y, Math.max(0, h)), soot = sooty(v, f.id), sc = 1 + e * .5;
    g.save(); g.globalAlpha = k > .8 ? (1 - k) / .2 : 1; g.translate(X, Y); g.rotate(e * 8 * Math.sign(f.dx)); g.scale(sc, sc); g.translate(0, z * CHAR_H / 2);
    sprite(v, g, f.id, 0, 0, z, soot ? { img: soot } : {}); g.restore();
    if (k > .75) { g.save(); g.globalCompositeOperation = 'lighter'; let s2 = z * 1.6 * (1 - (k - .75) * 4); g.drawImage(v.spr.glow, X - s2 / 2, Y - s2 / 2, s2, s2); g.restore() }
  }
}

// ---------------------------------------------------------------------------------------------
// Minimappa, HUD, scritte e conclusione
// ---------------------------------------------------------------------------------------------
function minimap(v, s, owner) {
  let c = v.stage.querySelector('#tt-map'); if (!c) return;
  if (!v.follow) { if (c.style.display !== 'none') c.style.display = 'none'; return }
  c.style.display = "block"; let A = v.A, W = v.w < 560 ? 100 : 132, Hm = Math.round(W * A.h / A.w), dpr = v.dpr;
  if (c.width !== W * dpr) { c.width = W * dpr; c.height = Hm * dpr; c.style.width = W + 'px'; c.style.height = Hm + 'px' }
  let g = c.getContext('2d'), k = W / A.w; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hm);
  g.fillStyle = 'rgba(255,220,170,.18)'; g.fillRect(0, 0, W, Hm); g.fillStyle = 'rgba(255,255,255,.35)';
  for (let o of A.obs) { if (o.t === 'box') g.fillRect(o.x * k, o.y * k, o.w * k, o.h * k); else { g.beginPath(); g.arc(o.x * k, o.y * k, o.r * k, 0, TAU); g.fill() } }
  for (let p of s.players) { if (!p.alive) continue; let d = v.disp.get(p.id), own = owner && p.id === owner.id; g.fillStyle = own ? '#ff3a1a' : v.imgs[p.id].color; g.beginPath(); g.arc(d.x * k, d.y * k, own ? 4.5 + Math.sin(v.time * 10) : 3.2, 0, TAU); g.fill(); if (p.id === v.ctx.uid) { g.strokeStyle = '#7ff3ff'; g.lineWidth = 2; g.stroke() } }
}
function avatar(v, id) { let a = v.imgs[id]; return `<span class="tt-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
function hud(v, s, me, owner, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.tt-wrap')?.querySelector(sel);
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let name = id => r.players[id]?.name || 'Concorrente', started = now >= m.startsAt, liveN = s.players.filter(p => p.alive).length;
  let el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  if (s.end) { let e2 = s.end * DT; mm = String(Math.floor(e2 / 60000)).padStart(2, '0') + ':' + String(Math.floor(e2 / 1000) % 60).padStart(2, '0') }
  set('#tt-clock', mm); set('#tt-mclock', mm); set('#tt-round', Math.max(1, s.round)); set('#tt-alive', liveN + '/' + s.players.length);
  // Chi ha la TNT e miccia
  let hc = q('#tt-holder'), fuse = q('#tt-fuse'), fi = q('#tt-fuse-i'), winner = s.end ? s.players.find(p => p.alive) : null, key;
  if (winner) key = 'w' + winner.id; else if (owner && started) key = 'o' + owner.id; else key = 'p';
  if (hc.dataset.k !== key) {
    hc.dataset.k = key;
    hc.className = 'tt-holder' + (owner && !winner ? (owner.id === v.ctx.uid ? ' me' : '') : ' calm');
    q('#tt-hav').outerHTML = winner ? avatar(v, winner.id).replace('class="tt-av"', 'class="tt-av" id="tt-hav"') : owner && started ? avatar(v, owner.id).replace('class="tt-av"', 'class="tt-av" id="tt-hav"') : '<span class="tt-av" id="tt-hav">💣</span>';
    set('#tt-hlabel', winner ? '🏆 ULTIMO SUPERSTITE' : owner && started ? (owner.id === v.ctx.uid ? '💣 CE L\'HAI TU!' : '💣 HA LA TNT') : started ? 'PROSSIMO ROUND' : 'PREPARATI');
    set('#tt-hname', winner ? name(winner.id) : owner && started ? name(owner.id) : 'La TNT sta arrivando…');
  }
  let frac = owner && started && !winner ? clamp((s.roundEnd - s.tick) / Math.max(1, s.roundEnd - s.roundStart), 0, 1) : 1;
  fi.style.width = (frac * 100).toFixed(1) + '%'; fuse.classList.toggle('hot', !!owner && s.roundEnd - s.tick < 60); fuse.style.visibility = winner ? 'hidden' : '';
  // Stato
  let stt = q('#tt-status'), txt = '', cls = '';
  if (started && !s.end) {
    if (!playing(v)) { txt = '👀 Guardi la sfida'; cls = 'out' }
    else if (!me?.alive) { txt = '💥 Sei fuori · guardi la sfida'; cls = 'out' }
    else if (owner?.id === v.ctx.uid) { txt = '💣 PASSALA! Tocca qualcuno'; cls = 'hot' }
    else if (owner) { txt = '🏃 Scappa da ' + name(owner.id) + '!'; cls = 'run' }
    else { txt = '⏳ Preparati al prossimo round'; cls = 'run' }
  }
  if (stt.textContent !== txt) stt.textContent = txt; stt.className = 'tt-status ' + cls; stt.style.display = txt ? 'block' : 'none';
  // Effetti attivi
  let pw = [];
  if (me?.alive && started) {
    let t = s.tick;
    if (t < me.turboUntil) pw.push(['⚡', 'Turbo ' + ((me.turboUntil - t) * .05).toFixed(1) + ' s', TNT_ITEMS.turbo.ink]);
    if (t < me.shieldUntil) pw.push(['🛡️', 'Scudo ' + ((me.shieldUntil - t) * .05).toFixed(1) + ' s', TNT_ITEMS.shield.ink]);
    if (me.freeze) pw.push(['❄️', 'Gelo pronto', TNT_ITEMS.freeze.ink]);
    if (me.magnet) pw.push(['🧲', 'Calamita pronta', TNT_ITEMS.magnet.ink]);
    if (t < me.magnetUntil) pw.push(['🧲', 'Calamita ' + ((me.magnetUntil - t) * .05).toFixed(1) + ' s', TNT_ITEMS.magnet.ink]);
  }
  let ph = pw.map(([i, tx, ink]) => `<div style="--ink:${ink}"><span>${i}</span>${tx}</div>`).join(''), pe = q('#tt-powers'); if (pe.dataset.h !== ph) { pe.dataset.h = ph; pe.innerHTML = ph }
  let db = q('#tt-dash'); if (db && me) { let cd = clamp((me.cd - s.tick) / DASH_CD, 0, 1); db.style.setProperty('--p', (1 - cd).toFixed(2)); db.classList.toggle('wait', cd > 0) }
  // Intro e conto alla rovescia
  let intro = q('#tt-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 300; intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#tt-count'), left = m.startsAt - now, n = left > 0 && left <= 3300 ? Math.ceil(left / 1100) : left <= 0 && left > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
  // Classifica laterale
  let box = q('#tt-ranks');
  if (box) {
    let rows = rowsOf(s), html = rows.map((x, i) => { let p = s.players.find(pp => pp.id === x.id), hot = owner && x.id === owner.id; return `<div class="tt-rank ${x.id === v.ctx.uid ? 'me' : ''} ${p.alive ? '' : 'out'} ${hot ? 'hot' : ''}" style="--ink:${v.imgs[x.id].color}"><span>${p.alive ? (hot ? '💣' : '🏃') : i + 1 + '°'}</span>${avatar(v, x.id)}<b>${esc(name(x.id))}${x.id === v.ctx.uid ? ' (tu)' : ''}</b><em>${p.alive ? x.passes + ' pass.' : '💥 ' + fmtS(p.outAt * DT)}</em></div>` }).join('');
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html }
  }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#tt-banner'); b.className = 'tt-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · TNT TAG</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '🏆 Ultimo superstite' : '💥 ' + fmtS(x.time)} · ${x.passes} pass.</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
