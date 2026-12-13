// Star Party · Ruba Corona — rifatto da zero, sullo stesso motore 2.5D di TNT Tag.
// Arena vista dall'alto in prospettiva con i PNG dei personaggi che corrono, si inclinano e si urtano davvero.
// Chi tiene la corona accumula secondi di regno: gli altri lo toccano (o lo travolgono con lo scatto) per rubarla.
// Dal cielo cadono pericoli (gavettoni, lampadari, palle di cannone): se colpiscono il re la corona cade a terra.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / sqrt floor, niente
// Math.random). I comandi viaggiano come prima (campi crownKey / crownInputs, azione crownInput, stream 'crown'),
// così l'online e le regole Firebase restano invariati.
export const CROWN_MS = 120000;
export const CROWN_DT = 50;
const DT = CROWN_DT, TICKS = CROWN_MS / DT, H = DT / 1000;
const TOUR = 6500, GRACE = 4000, END_SHOW = 2600;
export const CROWN_GOAL = 600;            // 30 s di regno per vincere subito
const GOLD_FROM = TICKS - 400;           // ultimi 20 s: corona d'oro, i secondi valgono doppio
const R = .45, TOUCH = 1.0, SPEED = 5.3, KING_K = .95, TURBO_K = 1.38, ACC = .32;
const DASH_V = 12.5, DASH_T = 5, DASH_CD = 50, IMMUNE = 32, RUSH_T = 14, WAVE_R = 2.2;
const ITEM_EVERY = 120, TURBO_T = 60, SHIELD_T = 60, FREEZE_T = 30, FREEZE_R = 3.4, MAGNET_T = 70, MAGNET_R = 6;
const HZ_FIRST = 160, HZ_EVERY = 150, HZ_WARN = 34, HZ_R = 1.65;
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
export const crownValidMask = m => Number.isInteger(m) && m >= 0 && m <= 127 && (m & 31) <= 24;
export function crownMaskFor(x, y, dash) {
  let l = Math.sqrt(x * x + y * y), m = 0;
  if (l > .18) { let a = Math.atan2(y, x); m = ((Math.round(a / TAU * 24) % 24) + 24) % 24 + 1; if (l < .55) m |= 64 }
  return m | (dash ? 32 : 0);
}

// ---------------------------------------------------------------------------------------------
// Arene: tre ambientazioni reali, ostacoli a specchio (equi per tutti) a partire dal seme della partita.
// ---------------------------------------------------------------------------------------------
export const ARENAS = [
  { id: 'giardino', name: 'Giardino del Re', icon: '🌹', sub: 'siepi, statue e roseti', hazard: 'gavettone', hzName: 'Gavettoni del giullare' },
  { id: 'castello', name: 'Sala del Trono', icon: '🏰', sub: 'colonne, armature e tavole imbandite', hazard: 'lampadario', hzName: 'Lampadari che cadono' },
  { id: 'galeone', name: 'Galeone Reale', icon: '🏴‍☠️', sub: 'alberi maestri, cannoni e forzieri', hazard: 'cannone', hzName: 'Palle di cannone' }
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
  // il centro resta libero: è lì che compare la corona
  { let cx = clampN(A.cx, bx0, bx1), cy = clampN(A.cy, by0, by1); if (len2(A.cx - cx, A.cy - cy) < 2.4) return false }
  for (let p of A.spawns) { let cx = clampN(p.x, bx0, bx1), cy = clampN(p.y, by0, by1); if (len2(p.x - cx, p.y - cy) < 1.5) return false }
  return true;
}
export function crownArena(key, n, kind) {
  let id = key + '|' + n + '|' + kind; if (arenas.has(id)) return arenas.get(id);
  let seed = hash(id), w = 24 + 2 * n, h = 16 + Math.floor(n * 1.5), cx = w / 2, cy = h / 2;
  let A = { id, kind, theme: ARENAS[kind].id, w, h, cx, cy, obs: [], spawns: [] };
  for (let i = 0; i < n; i++) { let a = i * TAU / n - HPI + .3; A.spawns.push({ x: cx + dcos(a) * w * .33, y: cy + dsin(a) * h * .34 }) }
  const kinds = { giardino: ['hedge', 'statue', 'rose', 'hedge', 'bench', 'rose'], castello: ['pillar', 'table', 'armor', 'pillar', 'table'], galeone: ['barrel', 'cannon', 'chest', 'crate', 'barrel', 'cannon'] }[A.theme];
  let want = 3 + Math.floor(n / 2), tries = 0, k = 0;
  while (k < want && tries++ < 180) {
    let kd = kinds[Math.floor(roll(seed, tries, 1) * kinds.length)], o;
    let x = 2.6 + roll(seed, tries, 2) * (cx - 3.4), y = 2.4 + roll(seed, tries, 3) * (cy - 3.2);
    if (kd === 'statue' || kd === 'rose' || kd === 'pillar' || kd === 'armor' || kd === 'barrel') {
      let r = { statue: .62, rose: .7 + roll(seed, tries, 4) * .25, pillar: .58, armor: .45, barrel: .55 }[kd];
      o = { t: 'cyl', x, y, r, hgt: { statue: 2.3, rose: .95, pillar: 3.2, armor: 1.9, barrel: 1.15 }[kd], kind: kd };
    } else {
      let long = roll(seed, tries, 5) < .5, bw, bh, hg;
      if (kd === 'hedge') { bw = long ? 3.4 : 1.2; bh = long ? 1.1 : 3; hg = 1.35 }
      else if (kd === 'bench') { bw = long ? 2 : .9; bh = long ? .9 : 2; hg = .7 }
      else if (kd === 'table') { bw = long ? 3.2 : 1.4; bh = long ? 1.4 : 3; hg = .95 }
      else if (kd === 'cannon') { bw = long ? 2 : 1.1; bh = long ? 1.1 : 2; hg = 1 }
      else if (kd === 'chest') { bw = 1.5; bh = 1.1; hg = 1.05 }
      else { bw = long ? 2.2 : 1.3; bh = long ? 1.2 : 1.3; hg = 1.15 }
      o = { t: 'box', x: x - bw / 2, y: y - bh / 2, w: bw, h: bh, hgt: hg, kind: kd, long };
    }
    let set = [o], mx = q => q.t === 'box' ? { ...q, x: w - q.x - q.w, flip: 1 } : { ...q, x: w - q.x }, my = q => q.t === 'box' ? { ...q, y: h - q.y - q.h } : { ...q, y: h - q.y };
    set.push(mx(o), my(o), my(mx(o)));
    let uniq = []; for (let q of set) if (!uniq.some(u => absN(u.x - q.x) < .01 && absN(u.y - q.y) < .01)) uniq.push(q);
    let ok = true; for (let i = 0; i < uniq.length && ok; i++) if (!obstacleOk(A, uniq[i], uniq.slice(0, i))) ok = false;
    if (!ok) continue;
    uniq.forEach(q => A.obs.push({ ...q, v: Math.floor(roll(seed, tries, 9) * 4) })); k++;
  }
  A.obs.forEach((o, i) => o.i = i);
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
function ids(r) { return r.mini.crownIds || r.order }
function arenaOf(r) { let m = r.mini; return crownArena(m.crownKey || 'x', ids(r).length, m.crownArena || 0) }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }
function initial(r) {
  let A = arenaOf(r), list = ids(r), seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, owner: null, prev: null, immuneUntil: 0, stealAt: -99, pickAt: -99, crown: { x: A.cx, y: A.cy, readyAt: 20, dropAt: -99, fx: A.cx, fy: A.cy, ped: 1 }, items: [], nextItem: 60, itemSeq: 0, hz: [], hzSeq: 0, nextHz: HZ_FIRST, end: 0, seed };
  s.players = list.map((id, i) => { let sp = A.spawns[i]; return { id, i, x: sp.x, y: sp.y, vx: 0, vy: 0, fx: A.cx - sp.x > 0 ? 1 : -1, fy: 0, score: 0, steals: 0, reign: 0, best: 0, mask: 0, prev: 0, last: 0, dashUntil: 0, dashX: 0, dashY: 0, cd: 0, turboUntil: 0, rushUntil: 0, shieldUntil: 0, frozenUntil: 0, stunUntil: 0, magnetUntil: 0, goal: -1, goalAt: 0, got: 0, gotKind: '', hitAt: -99, skill: skillOf(r, id) } });
  return s;
}
function spotNear(A, s, x, y, rad, salt, avoidId) {
  for (let k = 0; k < 16; k++) {
    let a = roll(s.seed, s.tick * 7 + salt, k) * TAU, d = k < 1 ? 0 : rad * (.6 + .5 * roll(s.seed, s.tick * 7 + salt, k + 30));
    let px = clampN(x + dcos(a) * d, 1, A.w - 1), py = clampN(y + dsin(a) * d, 1, A.h - 1);
    if (!free(A, px, py, R + .1)) continue;
    if (s.players.some(q => q.id !== avoidId && len2(q.x - px, q.y - py) < 1)) continue;
    return { x: px, y: py };
  }
  let c = cellOf(A, x, y); return { x: c % A.gw + .5, y: Math.floor(c / A.gw) + .5 };
}
function itemSpot(A, s, f) {
  let best = null, bs = -1e9;
  for (let k = 0; k < 10; k++) {
    let x = 1.2 + roll(s.seed, f, k * 2) * (A.w - 2.4), y = 1.2 + roll(s.seed, f, k * 2 + 1) * (A.h - 2.4);
    if (!free(A, x, y, .7)) continue;
    let near = 1e9; for (let p of s.players) near = Math.min(near, len2(p.x - x, p.y - y));
    for (let it of s.items) near = Math.min(near, len2(it.x - x, it.y - y) + 1);
    near = Math.min(near, len2(s.crown.x - x, s.crown.y - y) + .5);
    if (near > bs) { bs = near; best = { x, y } }
  }
  return best;
}
const ITEM_KINDS = ['turbo', 'shield', 'freeze', 'magnet', 'portal'];
export const CROWN_ITEMS = {
  turbo: { icon: '⚡', name: 'Turbo', ink: '#ffd84a', text: 'più veloce per 3 s' },
  shield: { icon: '🛡️', name: 'Scudo', ink: '#6ee7ff', text: 'nessuno può rubarti la corona (né colpirti) per 3 s' },
  freeze: { icon: '❄️', name: 'Gelo', ink: '#bfe9ff', text: 'congela per 1,5 s chi ti sta vicino' },
  magnet: { icon: '🧲', name: 'Calamita', ink: '#ff7ad1', text: 'attira il re verso di te · se il re sei tu, respinge gli inseguitori' },
  portal: { icon: '🌀', name: 'Portale', ink: '#b58bff', text: 'il re scappa lontano · gli altri compaiono accanto al re' }
};
// CPU: il re scappa verso gli spazi aperti, gli altri lo accerchiano; tutti evitano i pericoli segnalati.
function cpuCmd(r, s, A, p, t) {
  let owner = s.players.find(q => q.id === s.owner), sk = p.skill, me = hash(p.id);
  let lazy = roll(s.seed ^ me, Math.floor(t / 40), 3) < .03 + (1 - sk) * .14;
  let out = { dx: 0, dy: 0, dash: false, k: lazy ? .55 : .9 + .1 * sk };
  let danger = null; for (let z of s.hz) if (t < z.hit) { let d = len2(p.x - z.x, p.y - z.y); if (d < HZ_R + .9 && (!danger || d < danger.d)) danger = { z, d } }
  const dodge = () => { if (!danger || roll(s.seed ^ me, danger.z.id, 4) > .35 + sk * .6) return; let d = danger.d || .01, ax = (p.x - danger.z.x) / d, ay = (p.y - danger.z.y) / d, k = (HZ_R + 1 - d) * 1.6; out.dx += ax * k; out.dy += ay * k; let l = len2(out.dx, out.dy); if (l > .01) { out.dx /= l; out.dy /= l } out.k = 1 };
  if (!owner) {
    let c = s.crown, d = len2(c.x - p.x, c.y - p.y);
    [out.dx, out.dy] = steer(A, p, c.x, c.y);
    if (c.readyAt - t > 14 && d < 2) out.k = .3;
    out.dash = d < 3.2 && d > 1.1 && t >= p.cd && t + 3 >= c.readyAt && sight(A, p.x, p.y, c.x, c.y) && roll(s.seed ^ me, t, 5) < .12 + sk * .4;
    dodge(); return out;
  }
  let item = null; for (let it of s.items) { let d = len2(it.x - p.x, it.y - p.y), dO = len2(it.x - owner.x, it.y - owner.y); if (d < 3 + sk * 3 && (owner.id === p.id ? dO > 0 : d < len2(owner.x - p.x, owner.y - p.y)) && (!item || d < item.d)) item = { it, d } }
  if (owner.id === p.id) {
    let chasers = s.players.filter(q => q.id !== p.id), near = null, nd = 1e9;
    for (let q of chasers) { let d = len2(q.x - p.x, q.y - p.y); if (t < q.frozenUntil) d += 6; if (d < nd) { nd = d; near = q } }
    if (!near) return out;
    if (t >= p.goalAt || p.goal < 0 || len2(p.x - (p.goal % A.gw + .5), p.y - (Math.floor(p.goal / A.gw) + .5)) < .9) {
      let Fo = field(A, cellOf(A, near.x, near.y)), best = -1, bs = -1e9;
      for (let k = 0; k < 16; k++) {
        let j = Math.floor(roll(s.seed ^ me, t, 40 + k) * A.walk.length); if (!A.walk[j]) continue;
        let x = j % A.gw + .5, y = Math.floor(j / A.gw) + .5, edge = Math.min(x, y, A.w - x, A.h - y);
        let sc = (Fo[j] < 0 ? 0 : Fo[j]) - .35 * len2(x - p.x, y - p.y) - (edge < 2.4 ? 3 + (2.4 - edge) * 3 : 0) + roll(s.seed, t, 60 + k) * (1 - sk) * 7;
        let mx = (x + p.x) / 2, my = (y + p.y) / 2; for (let q of chasers) { if (len2(mx - q.x, my - q.y) < 2.5) sc -= 5; if (len2(x - q.x, y - q.y) < 3) sc -= 4 }
        for (let z of s.hz) if (t < z.hit && len2(x - z.x, y - z.y) < HZ_R + .5) sc -= 8;
        if (sc > bs) { bs = sc; best = j }
      }
      p.goal = best; p.goalAt = t + 10 + Math.floor((1 - sk) * 14 + roll(s.seed, t, 71) * 8);
    }
    let gx = p.goal % A.gw + .5, gy = Math.floor(p.goal / A.gw) + .5;
    if (item && nd > 3.5) { gx = item.it.x; gy = item.it.y }
    let [dx, dy] = steer(A, p, gx, gy), close = 0;
    for (let q of chasers) {
      let d = len2(q.x - p.x, q.y - p.y); if (d > 3.8 || t < q.frozenUntil) continue;
      let ax = (p.x - q.x) / (d || 1), ay = (p.y - q.y) / (d || 1), k = (3.8 - d) * (.5 + sk * .6); dx += ax * k; dy += ay * k; close++;
    }
    let l = len2(dx, dy); if (l > .01) { dx /= l; dy /= l }
    if (close && !free(A, p.x + dx * .9, p.y + dy * .9, R)) { let ax = (p.x - near.x) / (nd || 1), ay = (p.y - near.y) / (nd || 1), sx2 = -ay, sy2 = ax; if (!free(A, p.x + sx2, p.y + sy2, R)) { sx2 = ay; sy2 = -ax } dx = sx2; dy = sy2 }
    let ax = (p.x - near.x) / (nd || 1), ay = (p.y - near.y) / (nd || 1), closing = (near.vx - p.vx) * ax + (near.vy - p.vy) * ay;
    out.dash = nd < 2.2 && closing > 1.2 && t >= p.cd && t >= s.immuneUntil - 4 && t >= p.shieldUntil - 4 && roll(s.seed ^ me, t, 9) < .1 + sk * .45;
    out.dx = dx; out.dy = dy; out.k = 1; dodge(); return out;
  }
  // Inseguitore: punta il re prevedendone la corsa; da lontano lo accerchia da un lato diverso per ciascuno.
  let d = len2(owner.x - p.x, owner.y - p.y), lead = .1 + sk * .35, tx = owner.x + owner.vx * lead, ty = owner.y + owner.vy * lead;
  if (d > 4) { let side = (p.i % 3) - 1, ox = -(owner.y - p.y) / d, oy = (owner.x - p.x) / d; tx += ox * side * 2.2; ty += oy * side * 2.2 }
  if (item && item.d < 2.5 + sk) { tx = item.it.x; ty = item.it.y }
  [out.dx, out.dy] = steer(A, p, clampN(tx, .6, A.w - .6), clampN(ty, .6, A.h - .6));
  let safe = t < s.immuneUntil || t < owner.shieldUntil;
  if (safe && d < 1.6) out.k = .45;
  out.dash = !safe && d < 2.9 && d > 1 && t >= p.cd && sight(A, p.x, p.y, owner.x, owner.y) && roll(s.seed ^ me, t, 5) < .14 + sk * .5;
  out.k = safe && d < 1.6 ? .45 : 1; dodge(); return out;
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
function dropCrown(A, s, p, fromX, fromY, t) {
  let dx = p.x - fromX, dy = p.y - fromY, d = len2(dx, dy); if (d < .05) { dx = p.fx || 1; dy = p.fy; d = len2(dx, dy) || 1 }
  let tx = p.x + dx / d * 2.2, ty = p.y + dy / d * 2.2, spot = spotNear(A, s, tx, ty, 1.4, 17, null);
  s.crown = { x: spot.x, y: spot.y, readyAt: t + 10, dropAt: t, fx: p.x, fy: p.y, ped: 0 };
  s.prev = p.id; s.owner = null; p.reign = 0;
}
function takeCrown(s, p, t, from) {
  s.owner = p.id; s.prev = from ? from.id : null; s.immuneUntil = t + (from ? IMMUNE : IMMUNE / 2); p.reign = 0;
  if (from) { s.stealAt = t; p.steals++; p.rushUntil = t + RUSH_T } else s.pickAt = t;
}
function hazards(r, s, A, t, live) {
  if (t >= s.nextHz && !s.end) {
    let n = live.length >= 6 ? 2 : 1, owner = live.find(p => p.id === s.owner);
    for (let k = 0; k < n; k++) {
      let x, y, f = t * 3 + k;
      if (owner && k === 0 && roll(s.seed, f, 1) < .7) { x = owner.x + (roll(s.seed, f, 2) - .5) * 3.2 + owner.vx * .5; y = owner.y + (roll(s.seed, f, 3) - .5) * 3.2 + owner.vy * .5 }
      else if (!owner && k === 0) { x = s.crown.x + (roll(s.seed, f, 2) - .5) * 4; y = s.crown.y + (roll(s.seed, f, 3) - .5) * 4 }
      else { x = 1.5 + roll(s.seed, f, 4) * (A.w - 3); y = 1.5 + roll(s.seed, f, 5) * (A.h - 3) }
      s.hz.push({ id: ++s.hzSeq, x: clampN(x, 1, A.w - 1), y: clampN(y, 1, A.h - 1), at: t, hit: t + HZ_WARN });
    }
    let every = t >= GOLD_FROM ? HZ_EVERY * .65 : HZ_EVERY;
    s.nextHz = t + Math.floor(every - roll(s.seed, t, 7) * 40);
  }
  for (let z of s.hz) {
    if (z.hit !== t) continue;
    for (let p of live) {
      let dx = p.x - z.x, dy = p.y - z.y, d = len2(dx, dy); if (d > HZ_R || t < p.shieldUntil) continue;
      let nx = d > .05 ? dx / d : dcos(z.id), ny = d > .05 ? dy / d : dsin(z.id), k = 5 + (HZ_R - d) / HZ_R * 8;
      p.vx = nx * k; p.vy = ny * k; p.stunUntil = t + 16; p.dashUntil = t; p.frozenUntil = Math.min(p.frozenUntil, t); p.hitAt = t; p.goal = -1;
      if (p.id === s.owner) dropCrown(A, s, p, z.x, z.y, t);
    }
  }
  s.hz = s.hz.filter(z => t < z.hit + 30);
}
function step(r, s, A, maps) {
  if (s.end) return;
  let t = ++s.tick, live = s.players;
  for (let p of live) {
    p.bonk = p.bump = 0; p.fz = t < p.frozenUntil;
    let cmd = maps.get(p.id)?.get(t);
    if (cmd !== undefined) { p.mask = cmd; p.last = t }
    let dx = 0, dy = 0, dash = false, k = 1, cpu = cpuAt(r, p.id, t);
    if (cpu) { let c = cpuCmd(r, s, A, p, t); dx = c.dx; dy = c.dy; dash = c.dash; k = c.k }
    else {
      if (t - p.last > 40) p.mask = 0;
      let dir = p.mask & 31; if (dir) { dx = DIRS[dir - 1][0]; dy = DIRS[dir - 1][1]; if (p.mask & 64) k = .55 }
      dash = !!(p.mask & 32) && !(p.prev & 32);
    }
    p.prev = cpu ? (dash ? 32 : 0) : p.mask;
    if (p.fz) { p.vx = p.vy = 0; continue }
    if (t < p.stunUntil) { p.vx *= .9; p.vy *= .9; continue }
    if (dx || dy) { p.fx = dx; p.fy = dy }
    if (dash && t >= p.cd) { let l = len2(p.fx, p.fy) || 1; p.dashX = p.fx / l; p.dashY = p.fy / l; p.dashUntil = t + DASH_T; p.cd = t + DASH_CD; p.dashAt = t }
    if (t < p.dashUntil) { p.vx = p.dashX * DASH_V; p.vy = p.dashY * DASH_V; continue }
    let sp = SPEED * k * (p.id === s.owner ? KING_K : 1) * (t < p.turboUntil ? TURBO_K : 1) * (t < p.rushUntil ? 1.25 : 1);
    let tx = dx * sp, ty = dy * sp, a = dx || dy ? ACC : ACC * 1.25;
    p.vx += (tx - p.vx) * a; p.vy += (ty - p.vy) * a;
  }
  // Calamita: chi ce l'ha attira il re; il re con la calamita respinge gli inseguitori
  let owner = live.find(p => p.id === s.owner);
  if (owner) for (let p of live) {
    if (t >= p.magnetUntil) continue;
    if (p === owner) { for (let q of live) { if (q === owner || q.fz) continue; let dx = q.x - owner.x, dy = q.y - owner.y, d = len2(dx, dy); if (d > .2 && d < MAGNET_R * .6) { let k = (MAGNET_R * .6 - d) / (MAGNET_R * .6) * 3.2; q.x += dx / d * k * H; q.y += dy / d * k * H } } }
    else if (!owner.fz && t >= owner.shieldUntil) { let dx = p.x - owner.x, dy = p.y - owner.y, d = len2(dx, dy); if (d > .2 && d < MAGNET_R) { let k = (MAGNET_R - d) / MAGNET_R * 2.8; owner.x += dx / d * k * H; owner.y += dy / d * k * H } }
  }
  for (let k = 0; k < 2; k++) {
    for (let p of live) { if (p.fz) continue; let vx = clampN(p.vx, -16, 16), vy = clampN(p.vy, -16, 16); p.x += vx * H / 2; p.y += vy * H / 2; collideObstacles(A, p) }
    collidePlayers(live);
    for (let p of live) collideObstacles(A, p);
  }
  // Oggetti
  if (t >= s.nextItem) {
    s.nextItem = t + ITEM_EVERY;
    if (s.items.length < (live.length >= 6 ? 3 : 2)) { let pos = itemSpot(A, s, t); if (pos) s.items.push({ id: ++s.itemSeq, kind: ITEM_KINDS[Math.floor(roll(s.seed, t, 51) * ITEM_KINDS.length)], x: pos.x, y: pos.y, at: t, until: t + 300 }) }
  }
  s.items = s.items.filter(it => it.until > t);
  for (let it of [...s.items]) {
    let p = live.find(q => !q.fz && len2(q.x - it.x, q.y - it.y) < R + .45); if (!p) continue;
    s.items = s.items.filter(v => v !== it); p.got = t; p.gotKind = it.kind;
    if (it.kind === 'turbo') p.turboUntil = t + TURBO_T;
    else if (it.kind === 'shield') p.shieldUntil = t + SHIELD_T;
    else if (it.kind === 'magnet') p.magnetUntil = t + MAGNET_T;
    else if (it.kind === 'freeze') { p.freezeAt = t; for (let q of live) if (q !== p && t >= q.shieldUntil && len2(q.x - p.x, q.y - p.y) < FREEZE_R) { q.frozenUntil = t + FREEZE_T; q.dashUntil = t; q.vx = q.vy = 0 } }
    else {
      let own = live.find(q => q.id === s.owner), spot;
      if (own === p) { let best = null, bs = -1; for (let k = 0; k < 14; k++) { let x = 1 + roll(s.seed, t, 80 + k * 2) * (A.w - 2), y = 1 + roll(s.seed, t, 81 + k * 2) * (A.h - 2); if (!free(A, x, y, R + .1)) continue; let d = 1e9; for (let q of live) if (q !== p) d = Math.min(d, len2(q.x - x, q.y - y)); if (d > bs) { bs = d; best = { x, y } } } spot = best }
      else if (own) spot = spotNear(A, s, own.x - own.fx * 1.8, own.y - own.fy * 1.8, 1.6, 23, p.id);
      else spot = spotNear(A, s, s.crown.x, s.crown.y, 1.8, 29, p.id);
      if (spot) { p.portFrom = { x: p.x, y: p.y }; p.x = spot.x; p.y = spot.y; p.vx = p.vy = 0; p.portAt = t }
    }
  }
  hazards(r, s, A, t, live);
  // La corona: raccolta da terra, furto al contatto (o con lo scatto, che arriva un po' più lontano)
  owner = live.find(p => p.id === s.owner);
  if (!owner && t >= s.crown.readyAt) {
    let tg = null, bd = 1e9; for (let q of live) { if (q.fz) continue; let d = len2(q.x - s.crown.x, q.y - s.crown.y); if (d < R + .5 && d < bd) { bd = d; tg = q } }
    if (tg) { takeCrown(s, tg, t, null); owner = tg }
  } else if (owner && t >= s.immuneUntil && t >= owner.shieldUntil) {
    let tg = null, bd = 1e9;
    for (let q of live) { if (q === owner || q.fz) continue; let d = len2(q.x - owner.x, q.y - owner.y), reach = TOUCH + (t < q.dashUntil ? .3 : 0); if (d <= reach && d < bd) { bd = d; tg = q } }
    if (tg) {
      let dx = owner.x - tg.x, dy = owner.y - tg.y, d = len2(dx, dy), nx = d > .01 ? dx / d : tg.fx, ny = d > .01 ? dy / d : tg.fy;
      owner.vx = nx * 8.5; owner.vy = ny * 8.5; owner.stunUntil = t + 8; owner.dashUntil = t; owner.reign = 0;
      tg.vx -= nx * 2; tg.vy -= ny * 2; takeCrown(s, tg, t, owner);
      // Onda reale: il nuovo re allontana chi gli sta addosso, così non si forma una mischia infinita
      for (let q of live) { if (q === tg || q === owner || t < q.shieldUntil) continue; let ex = q.x - tg.x, ey = q.y - tg.y, ed = len2(ex, ey); if (ed < WAVE_R) { let k = 5 + (WAVE_R - ed) * 3; q.vx = (ed > .05 ? ex / ed : dcos(q.i)) * k; q.vy = (ed > .05 ? ey / ed : dsin(q.i)) * k; q.stunUntil = Math.max(q.stunUntil, t + 5); q.dashUntil = t } }
      owner = tg;
    }
  }
  if (owner) {
    owner.score = Math.min(CROWN_GOAL, owner.score + (t >= GOLD_FROM ? 2 : 1)); owner.reign++; if (owner.reign > owner.best) owner.best = owner.reign;
    if (owner.score >= CROWN_GOAL) { s.end = t; s.winner = owner.id }
  }
  if (!s.end && t >= TICKS) s.end = t;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function crownSim(r, now, extraId = '', extra = []) {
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
export function crownClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap)
// ---------------------------------------------------------------------------------------------
export function crownStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = r.code !== 'LOCALE';
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.crownIds = r.order.slice();
  m.crownArena = ((hash(m.crownKey) ^ m.seed) >>> 0) % ARENAS.length;
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + CROWN_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function crownInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'crown' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && crownValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return [...s.players].sort((a, b) => b.score - a.score || b.steals - a.steals || b.best - a.best || a.i - b.i)
    .map((p, i) => ({ id: p.id, score: p.score, time: p.score * DT, steals: p.steals, best: p.best * DT, arrived: p.score >= CROWN_GOAL, place: i + 1 }));
}
export function crownRows(r, now) { let m = r.mini; return rowsOf(crownSim(r, Math.min(now, m.deadline))) }
export function crownComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'crown' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = crownSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __crownTest = { initial, step, arenaOf, crownArena, cpuCmd, rowsOf, TICKS, DT, R, GOLD_FROM };

// =============================================================================================
// Vista 2.5D (canvas): arena in prospettiva, PNG dei personaggi animati, corona d’oro che passa di testa in testa.
// =============================================================================================
const TILT = .74, HK = .9, M = 6, PPU = 30, CHAR_H = 2;
const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = ms => (Math.max(0, ms) / 1000).toFixed(1) + ' s';
const rnd = (() => { let z = 7; return () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296 } })();
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const THEME = {
  giardino: { bg: '#1c3a1e', tint: 'rgba(255,220,150,.07)', rim: ['#3f8a3a', '#2a5e28'], ink: '#ffe27a', label: 'GIARDINO DEL RE' },
  castello: { bg: '#1a1424', tint: 'rgba(255,170,80,.09)', rim: ['#8a8496', '#5a5466'], ink: '#ffd24a', label: 'SALA DEL TRONO' },
  galeone: { bg: '#0f3554', tint: 'rgba(255,190,120,.09)', rim: ['#8a5a32', '#5a3a1e'], ink: '#ffcf7a', label: 'GALEONE REALE' }
};
let view = null;

const css = `
.rc-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.rc-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.rc-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.3rem);line-height:1;font-weight:1000;font-style:italic;letter-spacing:.01em;background:linear-gradient(180deg,#fff7d6,#ffcf4a 45%,#ff5a2a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #3a1a6a)}
.rc-head h1 em{font-style:italic;background:linear-gradient(180deg,#ffe8e0,#ff7a6a 50%,#c81e2a);-webkit-background-clip:text;background-clip:text}
.rc-head p{margin:4px 0 0;opacity:.88;font-size:.9rem}.rc-head p b{color:#ffd56a}
.rc-clock{text-align:right;background:linear-gradient(180deg,#2a1650e6,#120a28e6);border:1px solid #ffd24a88;border-radius:16px;padding:6px 14px}
.rc-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.rc-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffd56a}
.rc-layout{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:12px}
.rc-stage{position:relative;height:clamp(420px,calc(100svh - 150px),860px);border-radius:24px;overflow:hidden;background:#140c22;border:3px solid #ffd24a;box-shadow:0 0 0 5px #2a1450,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.rc-stage canvas.rc-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.rc-top{position:absolute;left:10px;right:10px;top:10px;display:flex;align-items:flex-start;gap:8px;pointer-events:none;z-index:4}
.rc-chip{display:grid;place-items:center;min-width:58px;padding:4px 10px;border-radius:14px;background:linear-gradient(180deg,#241048d9,#0e0620d9);border:1px solid #ffffff38;box-shadow:0 4px 14px #0006}
.rc-chip b{font-size:1.3rem;line-height:1;font-weight:1000;color:#ffe08a;font-variant-numeric:tabular-nums}.rc-chip small{white-space:nowrap;font-size:.52rem;letter-spacing:.12em;opacity:.8;margin-top:2px}
.rc-holder{margin:0 auto;display:flex;align-items:center;gap:8px;padding:5px 12px 5px 6px;border-radius:18px;background:linear-gradient(180deg,#4a1a7ae6,#1e0a3ae6);border:2px solid #ffd24a;box-shadow:0 0 18px #ffd24a66,0 4px 14px #0007;min-width:0;max-width:min(380px,56%)}
.rc-holder.calm{border-color:#ffffff55;background:linear-gradient(180deg,#22143ae6,#100a20e6);box-shadow:0 4px 14px #0007}
.rc-holder.me{border-color:#ffe14a;animation:rc-hot .3s infinite alternate}
@keyframes rc-hot{to{box-shadow:0 0 30px #ffd24a,0 4px 14px #0007}}
.rc-holder>div{min-width:0;flex:1}
.rc-holder small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;font-size:.55rem;letter-spacing:.16em;opacity:.85;font-weight:900;color:#ffe7a0}
.rc-holder b{display:block;font-size:.92rem;font-weight:1000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rc-fuse{position:relative;display:block;height:9px;margin-top:3px;border-radius:9px;background:#00000080;overflow:hidden;box-shadow:inset 0 0 0 1px #ffffff30}
.rc-fuse i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:9px;background:linear-gradient(90deg,#c88a1a,#ffe27a 60%,#fff6c8);transition:width .15s linear}
.rc-fuse i:after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,#ffffffa0 45%,transparent 60%);background-size:220% 100%;animation:rc-shine 1.4s linear infinite}
@keyframes rc-shine{from{background-position:120% 0}to{background-position:-120% 0}}
.rc-fuse.hot i{background:linear-gradient(90deg,#ff9a1a,#ffd84a 50%,#fffbe0)}.rc-fuse.hot{box-shadow:inset 0 0 0 1px #ffe27a,0 0 10px #ffd24a}
.rc-av{flex:none;width:38px;height:38px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 75%);border:2px solid #fff;font-size:1.1rem}
.rc-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.rc-mclock{display:none;background:#0e0620d9;border-radius:12px;padding:5px 9px;font:900 .95rem ui-monospace,Menlo,monospace;color:#ffd56a;border:1px solid #ffffff30}
.rc-status{position:absolute;left:50%;top:74px;transform:translateX(-50%);z-index:4;pointer-events:none;padding:6px 16px;border-radius:999px;font-weight:1000;font-size:.95rem;white-space:nowrap;background:linear-gradient(180deg,#fff,#ffe3c8);color:#4a1406;box-shadow:0 6px 18px #0007;display:none}
.rc-status.run{background:linear-gradient(180deg,#e6fff0,#8ff0b4);color:#063a1e}
.rc-status.hot{background:linear-gradient(180deg,#ffe14a,#ff6a2a);color:#3a0802;animation:rc-pulse .35s infinite alternate}
.rc-status.out{background:linear-gradient(180deg,#e8e8f0,#a8a8bc);color:#1a1a2a}
@keyframes rc-pulse{to{transform:translateX(-50%) scale(1.07)}}
.rc-powers{position:absolute;left:10px;top:74px;z-index:4;display:grid;gap:5px;pointer-events:none}
.rc-powers div{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;border-radius:999px;background:#0e0620cc;border:2px solid var(--ink,#fff);font-size:.72rem;font-weight:900}
.rc-powers span{font-size:1.05rem}
.rc-map{position:absolute;right:10px;top:64px;z-index:3;border-radius:12px;border:1px solid #ffffff44;background:#0008;pointer-events:none;display:none}
.rc-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.rc-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff3c8;-webkit-text-stroke:4px #3a1a6a;text-shadow:0 8px 0 #3a1a6a,0 0 40px #ffd24a;animation:rc-beat .9s ease both}
.rc-count span.go{color:#8dff9a}
@keyframes rc-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.rc-banner{position:absolute;left:50%;top:clamp(150px,24%,210px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(.95rem,2.6vw,1.55rem);max-width:92%;background:linear-gradient(180deg,#fff8e0f2,#ffd78af2);color:#4a1a06;box-shadow:0 10px 30px #0008;animation:rc-pop .35s cubic-bezier(.2,1.5,.4,1)}
.rc-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.rc-banner.boom{background:linear-gradient(180deg,#ffe08a,#ff5a2a);color:#3a0602}
.rc-banner.good{background:linear-gradient(180deg,#e9ffe0,#8ff0a4);color:#0c3d1a}
.rc-banner.gold{background:linear-gradient(180deg,#fff6c8,#ffc83a);color:#4a2a02;box-shadow:0 0 30px #ffd24a,0 10px 30px #0008}
.rc-banner.blue{background:linear-gradient(180deg,#e6f6ff,#8fd3ff);color:#0b2c50}
@keyframes rc-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.rc-intro{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:6;width:min(460px,90%);padding:16px 18px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2a1452f0,#0e0624f0);border:2px solid #ffd24a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none}
.rc-intro small{letter-spacing:.2em;font-weight:900;color:#ffd24a;font-size:.65rem}
.rc-intro h2{margin:4px 0 2px;font-size:clamp(1.8rem,6vw,2.8rem);font-weight:1000;font-style:italic;color:#fff1c8;text-shadow:0 3px 0 #4a1a8a}
.rc-intro p{margin:6px 0 0;font-size:.86rem;line-height:1.35}.rc-intro p b{color:#ffd56a}
.rc-intro .rc-arena{display:inline-block;margin-top:4px;padding:3px 12px;border-radius:999px;background:#ffffff18;font-weight:900;font-size:.85rem}
.rc-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:148px;height:148px;border-radius:50%;background:radial-gradient(circle,#ffffff22 0 28%,#1a0a3499 70%);border:2px solid #ffffff70;box-shadow:0 6px 18px #0007;touch-action:none}
.rc-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#ffe7a0 45%,#c89a2a);box-shadow:0 4px 12px #0008;pointer-events:none}
.rc-dash{position:absolute;z-index:7;right:16px;bottom:18px;width:112px;height:112px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;letter-spacing:.04em;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:conic-gradient(#ffd84a calc(var(--p,1)*1turn),#ffffff40 0);box-shadow:0 6px 0 #3a1a6a,0 10px 24px #0008}
.rc-dash:before{content:'';position:absolute;inset:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff0b0,#f0b020 60%,#a8640e);border:2px solid #fff3c8}
.rc-dash b{position:relative;z-index:1;line-height:1.05}.rc-dash small{display:block;font-size:.55rem;opacity:.85}
.rc-dash.wait:before{filter:grayscale(.7) brightness(.75)}
.rc-dash:active{transform:translateY(3px)}
.rc-help{position:absolute;z-index:4;left:50%;bottom:12px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#0e0620b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.rc-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,#34186af2,#140a2cf2);border:1px solid #ffd24a55;align-self:start}
.rc-side h2{margin:0 0 6px;color:#ffe08a;font-size:1.15rem}
.rc-rank{display:grid;grid-template-columns:26px 30px 1fr auto;align-items:center;gap:6px;padding:5px 6px;border-radius:12px;margin-bottom:4px;background:#ffffff0d;border-left:4px solid var(--ink,#fff);font-size:.82rem}
.rc-rank .rc-av{width:30px;height:30px;font-size:.9rem;border-width:1px}
.rc-rank>span{font-weight:1000;color:#ffd56a;font-style:italic}
.rc-rank b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rc-rank em{font-style:normal;font-size:.74rem;opacity:.85;white-space:nowrap}
.rc-rank.me{outline:1px solid #7ff3ff99;background:#7ff3ff18}.rc-rank.out{opacity:.55;filter:grayscale(.7)}.rc-rank.hot{background:#ffd24a30}
.rc-legend{margin-top:10px;display:grid;gap:5px;font-size:.72rem}.rc-legend div{display:flex;gap:7px;align-items:center;padding:4px 7px;border-radius:9px;background:#ffffff0d}.rc-legend span{font-size:1rem}
.rc-how{margin-top:10px;font-size:.74rem;display:grid;gap:5px}.rc-how div{padding:5px 8px;border-radius:9px;background:#ffffff10}.rc-how b{color:#ffd56a}
.rc-how kbd{display:inline-block;min-width:18px;padding:0 4px;border-radius:5px;background:#ffffff22;border:1px solid #ffffff44;font:inherit;font-weight:800;text-align:center}
.rc-spect .rc-pad,.rc-spect .rc-dash,.rc-spect .rc-help{display:none}
.rc-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.rc-pad{opacity:.45}.rc-dash{width:96px;height:96px;opacity:.85}}
@media(pointer:coarse){.rc-help{display:none}}
@media(max-width:980px){.rc-layout{grid-template-columns:1fr}.rc-side{display:none}.rc-head{display:none}.rc-mclock{display:block}.rc-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.rc-chip{min-width:46px;padding:3px 7px}.rc-chip b{font-size:1.05rem}.rc-holder{max-width:58%;padding:4px 9px 4px 4px}.rc-holder b{font-size:.8rem}.rc-av{width:30px;height:30px}.rc-pad{width:132px;height:132px;left:10px;bottom:12px}.rc-stick{width:54px;height:54px}.rc-dash{width:100px;height:100px;right:10px;bottom:14px}.rc-status{top:66px;font-size:.82rem}.rc-powers{top:118px}.rc-map{top:112px}.rc-chip small{letter-spacing:.06em}}
@media(max-height:520px) and (orientation:landscape){.rc-head,.rc-side{display:none}.rc-layout{grid-template-columns:1fr}.rc-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.rc-mclock{display:block}.rc-pad{width:120px;height:120px;left:12px;bottom:10px}.rc-dash{width:92px;height:92px;bottom:12px}.rc-status{top:60px;font-size:.8rem}.rc-intro{transform:translate(-50%,-50%) scale(.82)}}
.rc-rank i{grid-column:3/5;display:block;height:4px;border-radius:4px;background:#ffffff1c;overflow:hidden;margin-top:-2px}.rc-rank i u{display:block;height:100%;background:linear-gradient(90deg,#c88a1a,#ffe27a)}
.rc-gold{position:absolute;inset:0;z-index:2;pointer-events:none;box-shadow:inset 0 0 60px #ffd24a88;border-radius:inherit;display:none;animation:rc-goldp 1s infinite alternate}@keyframes rc-goldp{to{box-shadow:inset 0 0 110px #ffd24acc}}
`;

export function crownDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? crownSim(v.r, now, v.ctx.uid, v.pending) : crownSim(v.r, now) }
function alive(v) { return !v.sim?.end }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && alive(v) }

export function crownView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    crownDispose();
    if (!document.getElementById('rc-style')) { let st = document.createElement('style'); st.id = 'rc-style'; st.textContent = css; document.head.append(st) }
    let A = arenaOf(r), AR = ARENAS[A.kind], goalS = CROWN_GOAL * DT / 1000;
    let legend = ITEM_KINDS.map(k => `<div><span>${CROWN_ITEMS[k].icon}</span><b>${CROWN_ITEMS[k].name}</b>&nbsp;${CROWN_ITEMS[k].text}</div>`).join('');
    ctx.app.innerHTML = `<section class="rc-wrap"><header class="rc-head"><div><small class="eyebrow">STAR PARTY · ${esc(AR.name.toUpperCase())}</small><h1>Ruba <em>Corona!</em></h1><p>Tieni la corona per <b>${goalS} secondi</b> e vinci · <b>${AR.icon} ${esc(AR.name)}</b> · negli ultimi 20 s la corona vale doppio</p></div><div class="rc-clock"><small>TEMPO</small><b id="rc-clock">02:00</b></div></header>
<div class="rc-layout"><div class="rc-stage" id="rc-stage"><canvas class="rc-cv" id="rc-cv"></canvas><div class="rc-gold" id="rc-gold"></div>
<div class="rc-top"><div class="rc-chip"><b id="rc-mine">0,0</b><small>IL TUO REGNO</small></div><div class="rc-chip"><b id="rc-steals">0</b><small>FURTI</small></div>
<div class="rc-holder calm" id="rc-holder"><span class="rc-av" id="rc-hav">👑</span><div><small id="rc-hlabel">PREPARATI</small><b id="rc-hname">La corona è sul piedistallo</b><span class="rc-fuse" id="rc-fuse"><i id="rc-fuse-i"></i></span></div></div><div class="rc-mclock" id="rc-mclock">02:00</div></div>
<div class="rc-status" id="rc-status"></div><div class="rc-powers" id="rc-powers"></div>
<canvas class="rc-map" id="rc-map" width="160" height="120"></canvas>
<div class="rc-intro" id="rc-intro"><small>STAR PARTY · MINIGIOCO</small><h2>👑 RUBA CORONA!</h2><span class="rc-arena">${AR.icon} ${esc(AR.name)}</span><p>Prendi la <b>corona</b> al centro e tienila il più a lungo possibile: chi arriva a <b>${goalS} secondi</b> di regno vince subito. <b>Tocca</b> il re per rubargliela!</p><p>Lo <b>SCATTO</b> arriva più lontano · attento ai <b>${esc(AR.hzName.toLowerCase())}</b>: se colpiscono il re la corona cade a terra · gli ultimi 20 s valgono <b>doppio</b>!</p></div>
<div class="rc-count" id="rc-count"><span>3</span></div><div class="rc-banner" id="rc-banner"></div>
<div class="rc-pad" id="rc-pad" role="application" aria-label="Movimento"><div class="rc-stick" id="rc-stick"></div></div>
<button class="rc-dash" id="rc-dash" aria-label="Scatto"><b>SCATTO<small>SPAZIO</small></b></button>
<p class="rc-help">WASD / frecce per correre · SPAZIO per scattare · tocca il re per rubare la corona</p>
</div><aside class="rc-side"><h2>Classifica del regno</h2><div id="rc-ranks"></div>
<div class="rc-how"><div>👑 <b>Hai la corona?</b> Scappa! Ogni secondo in testa vale un punto, ma sei un po' più lento.</div><div>🏃 <b>Non ce l'hai?</b> Tocca il re o travolgilo con lo <b>scatto</b> (<kbd>SPAZIO</kbd>, ricarica 2,5 s). Dopo un furto il nuovo re è intoccabile per 1,6 s.</div><div>⚠️ <b>${esc(AR.hzName)}</b>: un cerchio rosso avvisa dove cadranno. Se colpiscono il re la corona vola a terra.</div><div>✨ Negli <b>ultimi 20 secondi</b> la corona d'oro vale doppio.</div></div>
<div class="rc-legend">${legend}</div></aside></div></section>`;
    let stage = ctx.app.querySelector('#rc-stage'), canvas = stage.querySelector('#rc-cv');
    let v = view = { key: m.crownKey, r, ctx, stage, canvas, g: canvas.getContext('2d'), A, theme: THEME[A.theme], imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, dashUntil: 0, raf: 0, lastFrame: 0, cam: null, disp: new Map(), fx: [], parts: [], smoke: [], stealSeen: -99, pickSeen: -99, dropSeen: -99, hzSeen: 0, goldSeen: false, freezeSeen: 0, count: -1, flash: 0, shake: 0, hudAt: 0, w: 0, h: 0, dpr: 1, bot: /crownbot/.test(location.hash), time: 0, recapShown: false, introShown: null, gotSeen: 0, beepAt: 0 };
    let mine = (m.crownInputs?.[ctx.uid] || []).at(-1); if (mine) { v.lastTick = mine.tick; v.lastMask = mine.mask }
    for (let id of ids(r)) {
      let ch = ctx.roster?.[r.players[id]?.char], img = null;
      if (ch?.img) { img = new Image(); img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { if (ch.marbleImg && img.src !== ch.marbleImg) img.src = ch.marbleImg; else img.failed = true }; img.src = ch.img }
      v.imgs[id] = { img, icon: ch?.icon || '★', src: ch?.img || '', color: ctx.color(id) || '#fff' };
    }
    buildFloor(v); buildSprites(v);
    if (!playing(v)) stage.classList.add('rc-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPadXY(v, on);
    let db = stage.querySelector('#rc-dash');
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
      if (view !== v || !stage.isConnected) { if (view === v) crownDispose(); return }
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
  let pad = v.stage.querySelector('#rc-pad'), stick = v.stage.querySelector('#rc-stick'), pid = null;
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
  if (me && me.cd > curTick(v) + 1) { v.stage.querySelector('#rc-dash')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
  v.dashUntil = curTick(v) + 2; sfx(v, 'dash');
}
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, x = 0, y = 0;
  for (let c in KEYS) if (k.has(c)) { x += KEYS[c][0]; y += KEYS[c][1] }
  if (!x && !y) { x = v.padX; y = v.padY } else { let l = Math.hypot(x, y); x /= l; y /= l }
  let mask = crownMaskFor(x, y, cur + 1 <= v.dashUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#crownbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me) { let c = cpuCmd(v.r, v.sim, v.A, { ...me, skill: 1 }, v.sim.tick + 1); mask = crownMaskFor(c.dx, c.dy, c.dash) }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Ruba Corona: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico: miccia che sfrigola, bip finali, esplosione, passaggio
// ---------------------------------------------------------------------------------------------
// ---------------------------------------------------------------------------------------------
// Audio sintetico: furti, fanfare, pericoli in arrivo e impatti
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
  if (kind === 'steal') { tone('triangle', 784, 784, .1, .28); tone('triangle', 988, 988, .1, .28, .08); tone('triangle', 1319, 1319, .22, .3, .16); noise('highpass', 5000, 3000, .25, .12, .1) }
  else if (kind === 'lost') { tone('sawtooth', 520, 260, .3, .12); tone('triangle', 392, 196, .35, .2, .05) }
  else if (kind === 'pick') { tone('sine', 660, 1320, .25, .25); tone('triangle', 1320, 1320, .2, .2, .18) }
  else if (kind === 'whistle') tone('sine', 1900, 500, 1.5, .08);
  else if (kind === 'splash') { noise('lowpass', 2600, 300, .7, .7); noise('bandpass', 900, 3000, .3, .25, .05, 2); for (let i = 0; i < 5; i++) tone('sine', 900 + Math.random() * 900, 1800, .08, .08, .1 + i * .06) }
  else if (kind === 'crash') { noise('highpass', 3000, 1200, .8, .6); for (let i = 0; i < 8; i++) tone('triangle', 1800 + Math.random() * 2400, 1500, .12, .12, i * .05 + Math.random() * .05); tone('sine', 140, 50, .4, .5) }
  else if (kind === 'cannon') { noise('lowpass', 1600, 60, 1.2, 1); tone('sine', 110, 30, .7, .8); for (let i = 0; i < 5; i++) noise('bandpass', 600 + Math.random() * 1500, 300, .07, .16, .2 + i * .08, 3) }
  else if (kind === 'gold') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .22, .25, i * .11)); tone('triangle', 1319, 1319, .5, .25, .45) }
  else if (kind === 'dash') noise('bandpass', 1800, 400, .22, .3, 0, 1.4);
  else if (kind === 'beep') tone('square', 1250, 1250, .07, .14);
  else if (kind === 'coin') tone('square', 1568, 2093, .06, .05);
  else if (kind === 'item') { tone('triangle', 660, 660, .1, .25); tone('triangle', 880, 880, .1, .25, .08); tone('triangle', 1320, 1320, .16, .25, .16) }
  else if (kind === 'bump') tone('sine', 150, 60, .16, .4);
  else if (kind === 'freeze') { tone('sine', 2200, 900, .35, .15); noise('highpass', 6000, 3000, .3, .12) }
  else if (kind === 'portal') tone('sine', 300, 1600, .4, .22);
}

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
    gold: radial(128, [[0, 'rgba(255,225,110,.6)'], [1, 'rgba(255,200,60,0)']]),
    shadow: radial(64, [[0, 'rgba(0,0,0,.55)'], [.6, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']])
  };
}
function buildFloor(v) {
  let A = v.A, W = (A.w + 2 * M) * PPU, Hh = (A.h + 2 * M) * PPU, c = v.floor = mkCanvas(W, Hh), g = c.getContext('2d'), th = A.theme;
  let seed = hash(A.id), R0 = (i, k = 0) => roll(seed, i, k);
  const X = x => (x + M) * PPU, Y = y => (y + M) * PPU, ax = X(0), ay = Y(0), aw = A.w * PPU, ah = A.h * PPU;
  const blotch = (x0, y0, w, h, n, cols, rmin, rmax, alpha) => { for (let i = 0; i < n; i++) { g.globalAlpha = alpha * (.4 + R0(i, 3) * .6); g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(x0 + R0(i, 1) * w, y0 + R0(i, 2) * h, rmin + R0(i, 4) * (rmax - rmin), (rmin + R0(i, 5) * (rmax - rmin)) * (.6 + R0(i, 6) * .6), R0(i, 7) * 3, 0, TAU); g.fill() } g.globalAlpha = 1 };
  const flower = (x, y, s, col) => { g.fillStyle = col; for (let k = 0; k < 5; k++) { let a = k / 5 * TAU; g.beginPath(); g.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * .8, 0, TAU); g.fill() } g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x, y, s * .6, 0, TAU); g.fill() };
  if (th === 'giardino') {
    // prato fuori dall'arena con aiuole fiorite
    g.fillStyle = '#2f6a2c'; g.fillRect(0, 0, W, Hh); blotch(0, 0, W, Hh, 220, ['#28602a', '#3d7a34', '#245426'], 10, 50, .5);
    for (let i = 0; i < 320; i++) { let x = R0(i, 11) * W, y = R0(i, 12) * Hh; if (x > ax - 14 && x < ax + aw + 14 && y > ay - 14 && y < ay + ah + 14) continue; flower(x, y, 2 + R0(i, 13) * 2.5, ['#ff6a8a', '#ffffff', '#ffd84a', '#c88aff', '#ff4a5a'][i % 5]) }
    // erba tagliata a strisce
    for (let x = 0; x < A.w; x += 2) { g.fillStyle = (x / 2) % 2 ? '#5aa646' : '#66b450'; g.fillRect(X(x), ay, Math.min(2 * PPU, ax + aw - X(x)), ah) }
    g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
    blotch(ax, ay, aw, ah, 160, ['#4e9a3e', '#78c05a', '#5aaa48'], 8, 40, .3);
    for (let i = 0; i < 900; i++) { let x = ax + R0(i, 21) * aw, y = ay + R0(i, 22) * ah; g.strokeStyle = R0(i, 23) < .5 ? 'rgba(30,80,20,.35)' : 'rgba(200,255,160,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R0(i, 24) - .5) * 4, y - 4 - R0(i, 25) * 4); g.stroke() }
    // vialetti di ghiaia a croce e piazzola centrale
    const gravel = (x0, y0, w, h) => { g.fillStyle = '#d8c49a'; g.fillRect(x0, y0, w, h); for (let i = 0; i < w * h / 60; i++) { g.fillStyle = ['#bfa878', '#efe0b8', '#a89068'][i % 3]; g.fillRect(x0 + R0(i, 31) * w, y0 + R0(i, 32) * h, 2, 2) } g.fillStyle = 'rgba(80,60,30,.25)'; g.fillRect(x0, y0, w, 2); g.fillRect(x0, y0 + h - 2, w, 2) };
    gravel(ax, Y(A.cy - .8), aw, 1.6 * PPU); gravel(X(A.cx - .8), ay, 1.6 * PPU, ah);
    g.fillStyle = '#e6d4aa'; g.beginPath(); g.ellipse(X(A.cx), Y(A.cy), 2.6 * PPU, 2.6 * PPU, 0, 0, TAU); g.fill();
    g.strokeStyle = '#b89c68'; g.lineWidth = 4; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.beginPath(); g.arc(X(A.cx), Y(A.cy), 2.1 * PPU, 0, TAU); g.stroke();
    for (let i = 0; i < 40; i++) { let x = ax + R0(i, 41) * aw, y = ay + R0(i, 42) * ah; flower(x, y, 1.6, ['#ffffff', '#ffd84a', '#ff9ab0'][i % 3]) }
    g.restore();
  } else if (th === 'castello') {
    g.fillStyle = '#2a2430'; g.fillRect(0, 0, W, Hh); blotch(0, 0, W, Hh, 140, ['#221c28', '#342c3c', '#1c1822'], 10, 60, .6);
    // pietre grandi fuori, scacchiera di marmo dentro
    for (let y = 0; y < Hh; y += PPU * 1.2) for (let x = (Math.floor(y / PPU) % 2) * PPU * .6; x < W; x += PPU * 1.2) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(x, y, PPU * 1.2, PPU * 1.2) }
    for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) {
      let light = (x + y) % 2 === 0, k = R0(x * 131 + y, 50) * 14, px = X(x), py = Y(y);
      g.fillStyle = light ? `rgb(${226 - k},${220 - k},${210 - k})` : `rgb(${70 - k / 2},${58 - k / 2},${86 - k / 2})`; g.fillRect(px, py, PPU, PPU);
      g.strokeStyle = light ? 'rgba(150,140,130,.35)' : 'rgba(160,140,200,.18)'; g.lineWidth = 1; g.beginPath(); let vx = px + R0(x, y + 60) * PPU; g.moveTo(vx, py); g.bezierCurveTo(vx + 8, py + PPU * .3, vx - 6, py + PPU * .7, vx + 4, py + PPU); g.stroke();
    }
    g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
    // tappeto rosso reale con bordi dorati verso il trono (centro)
    let cw = 2.4 * PPU; g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(X(A.cx) - cw / 2 + 4, ay, cw, ah);
    let gr = g.createLinearGradient(X(A.cx) - cw / 2, 0, X(A.cx) + cw / 2, 0); gr.addColorStop(0, '#7a0e1a'); gr.addColorStop(.5, '#b81e2e'); gr.addColorStop(1, '#7a0e1a'); g.fillStyle = gr; g.fillRect(X(A.cx) - cw / 2, ay, cw, ah);
    g.fillStyle = '#e8b83a'; g.fillRect(X(A.cx) - cw / 2, ay, 4, ah); g.fillRect(X(A.cx) + cw / 2 - 4, ay, 4, ah);
    g.fillStyle = 'rgba(255,210,90,.35)'; for (let y = ay + 10; y < ay + ah; y += PPU * 1.4) { g.beginPath(); g.moveTo(X(A.cx), y); g.lineTo(X(A.cx) + 10, y + 12); g.lineTo(X(A.cx), y + 24); g.lineTo(X(A.cx) - 10, y + 12); g.fill() }
    g.fillStyle = '#9a1626'; g.beginPath(); g.arc(X(A.cx), Y(A.cy), 2.4 * PPU, 0, TAU); g.fill(); g.strokeStyle = '#e8b83a'; g.lineWidth = 5; g.stroke();
    g.globalAlpha = .35; g.fillStyle = '#ffd24a'; g.font = `900 ${PPU * 2.2}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♛', X(A.cx), Y(A.cy) + 4); g.globalAlpha = 1;
    // pozze di luce dalle finestre
    for (let i = 0; i < 4; i++) { let x = ax + aw * (.15 + i * .23), y = ay + ah * .5; g.save(); g.globalAlpha = .12; g.fillStyle = '#ffe9b0'; g.beginPath(); g.moveTo(x - PPU, ay); g.lineTo(x + PPU, ay); g.lineTo(x + PPU * 2.6, y); g.lineTo(x - PPU * .2, y); g.fill(); g.restore() }
    g.restore();
  } else {
    let gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#2a7aa8'); gr.addColorStop(1, '#155078'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; for (let i = 0; i < 160; i++) { let x = R0(i, 81) * W, y = R0(i, 82) * Hh, l = 14 + R0(i, 83) * 30; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 5, x + l, y); g.stroke() }
    // scafo: fiancata scura attorno al ponte
    g.fillStyle = '#3a2412'; g.beginPath(); g.roundRect ? g.roundRect(ax - 22, ay - 22, aw + 44, ah + 44, 40) : g.rect(ax - 22, ay - 22, aw + 44, ah + 44); g.fill();
    g.fillStyle = '#c89a3a'; g.fillRect(ax - 22, ay + ah + 8, aw + 44, 5);
    let ph = PPU * .62;
    for (let y = ay, row = 0; y < ay + ah; y += ph, row++) {
      let off = (row % 4) * PPU * 1.1;
      for (let x = ax - off; x < ax + aw; x += PPU * 4.4) {
        let k = R0(row * 31 + Math.round(x), 90), base = [150 + k * 40, 98 + k * 30, 54 + k * 20];
        let x0 = Math.max(ax, x), x1 = Math.min(ax + aw, x + PPU * 4.4 - 3); if (x1 <= x0) continue;
        g.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`; g.fillRect(x0, y, x1 - x0, ph - 3);
        g.strokeStyle = 'rgba(90,50,20,.35)'; g.lineWidth = 1; for (let j = 0; j < 3; j++) { let yy = y + 3 + R0(row, 91 + j + Math.round(x)) * (ph - 8); g.beginPath(); g.moveTo(x0 + 3, yy); g.bezierCurveTo(x0 + (x1 - x0) * .3, yy + 2, x0 + (x1 - x0) * .7, yy - 2, x1 - 3, yy); g.stroke() }
        g.fillStyle = 'rgba(255,230,200,.2)'; g.fillRect(x0, y, x1 - x0, 2);
        g.fillStyle = '#3a2a1a'; for (let xx of [x0 + 5, x1 - 5]) for (let yy of [y + 4, y + ph - 8]) { g.beginPath(); g.arc(xx, yy, 1.6, 0, TAU); g.fill() }
      }
      g.fillStyle = 'rgba(40,22,10,.8)'; g.fillRect(ax, y + ph - 3, aw, 3);
    }
    g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
    // rosa dei venti dipinta al centro, cime arrotolate
    g.globalAlpha = .55; g.translate(X(A.cx), Y(A.cy)); g.fillStyle = '#f2e2b8'; for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(PPU * .35, PPU * .35); g.lineTo(0, PPU * (k % 2 ? 1.6 : 2.4)); g.lineTo(-PPU * .35, PPU * .35); g.fill() } g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    g.strokeStyle = '#f2e2b8'; g.lineWidth = 3; g.beginPath(); g.arc(X(A.cx), Y(A.cy), 2.5 * PPU, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) { let x = X(1.6 + R0(i, 95) * (A.w - 3.2)), y = Y(1.4 + R0(i, 96) * (A.h - 2.8)); g.strokeStyle = '#d9c08a'; g.lineWidth = 4; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x, y, 16 - k * 3.5, 11 - k * 2.4, 0, 0, TAU); g.stroke() } }
    blotch(ax, ay, aw, ah, 30, ['rgba(40,20,10,.9)'], 6, 20, .2);
    g.restore();
  }
  let sh = g.createLinearGradient(0, ay, 0, ay + PPU * 1.2); sh.addColorStop(0, 'rgba(0,0,0,.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(ax, ay, aw, PPU * 1.2);
  for (let o of A.obs) { g.fillStyle = 'rgba(0,0,0,.28)'; if (o.t === 'box') { g.beginPath(); g.roundRect?.(X(o.x) - 4, Y(o.y) + 2, o.w * PPU + 10, o.h * PPU + 8, 8) ?? g.rect(X(o.x) - 4, Y(o.y) + 2, o.w * PPU + 10, o.h * PPU + 8); g.fill() } else { g.beginPath(); g.ellipse(X(o.x) + 3, Y(o.y) + 4, o.r * PPU * 1.15, o.r * PPU * 1.1, 0, 0, TAU); g.fill() } }
}
// Segno lasciato a terra da un pericolo: pozza d'acqua, cocci di vetro o bruciatura.
function mark(v, x, y) {
  let g = v.floor.getContext('2d'), px = (x + M) * PPU, py = (y + M) * PPU, rr = PPU * HZ_R, th = v.A.theme;
  if (th === 'giardino') { let gr = g.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, 'rgba(40,90,140,.45)'); gr.addColorStop(.7, 'rgba(40,90,140,.25)'); gr.addColorStop(1, 'rgba(40,90,140,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(px, py, rr, rr * .8, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,90,140,.8)'; for (let i = 0; i < 5; i++) { let a = Math.random() * TAU, d = Math.random() * rr * .7; g.beginPath(); g.ellipse(px + Math.cos(a) * d, py + Math.sin(a) * d, 5, 3, a, 0, TAU); g.fill() } return }
  if (th === 'castello') { g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(px, py, rr * .6, 0, TAU); g.fill(); for (let i = 0; i < 26; i++) { let a = Math.random() * TAU, d = Math.random() * rr; g.fillStyle = i % 3 ? 'rgba(220,240,255,.75)' : 'rgba(232,184,58,.85)'; g.save(); g.translate(px + Math.cos(a) * d, py + Math.sin(a) * d * .8); g.rotate(a); g.fillRect(-3, -1.5, 6, 3); g.restore() } return }
  let gr = g.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, 'rgba(10,6,4,.85)'); gr.addColorStop(.5, 'rgba(20,12,8,.5)'); gr.addColorStop(1, 'rgba(20,12,8,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(15,8,4,.6)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { let a = i / 9 * TAU + Math.random() * .4, l = rr * (.8 + Math.random() * .6); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l * .5 + (Math.random() - .5) * 8, py + Math.sin(a) * l * .5); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke() }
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
    if (sp > 3.5 && started) { d.dust -= dt; if (d.dust <= 0) { d.dust = .09 + rnd() * .06; dustFx(v, d.x, d.y + .1, sp > 8 ? 1.4 : .8) } }
  }
  let me = s.players.find(p => p.id === ctx.uid), owner = s.players.find(p => p.id === s.owner);
  let focusP = me && playing(v) ? me : owner || me || s.players[0];
  let focus = focusP ? v.disp.get(focusP.id) : null;
  events(v, s, me, now);
  v.shake = Math.max(0, v.shake - dt * 1.6); v.shx = (Math.random() - .5) * v.shake * 22; v.shy = (Math.random() - .5) * v.shake * 16;
  camera(v, dt, focus, intro && now < m.startsAt - 2600);
  // ------ disegno ------
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.fillStyle = v.theme.bg; g.fillRect(0, 0, v.w, v.h);
  let z = v.cam.z, ft = s.tick + alpha;
  g.drawImage(v.floor, sx(v, -M), sy(v, -M), (A.w + 2 * M) * z, (A.h + 2 * M) * z * TILT);
  if (A.theme === 'galeone') seaShine(v, g);
  // Bersagli dei pericoli in arrivo (a terra)
  for (let h of s.hz) if (ft < h.hit) hzTarget(v, g, h, ft);
  // Alone dorato sotto al re, calamite, gelo
  if (owner && started) {
    let d = v.disp.get(owner.id), pulse = .5 + .5 * Math.sin(v.time * 6);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .45 + pulse * .25; let rr = 1.5 * z; g.drawImage(v.spr.gold, sx(v, d.x) - rr, sy(v, d.y) - rr * TILT, rr * 2, rr * 2 * TILT); g.restore();
  }
  for (let p of s.players) if (s.tick < p.magnetUntil) { let d = v.disp.get(p.id), rad0 = p === owner ? MAGNET_R * .6 : MAGNET_R; g.save(); g.strokeStyle = '#ff7ad1'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { let k = ((v.time * .9 + i / 3) % 1), rad = rad0 * (p === owner ? k : 1 - k); g.globalAlpha = (p === owner ? 1 - k : k) * .7; g.beginPath(); g.ellipse(sx(v, d.x), sy(v, d.y), rad * z, rad * z * TILT, 0, 0, TAU); g.stroke() } g.restore() }
  rim(v, g, 'back');
  // Entità ordinate per profondità
  let list = [];
  for (let o of A.obs) list.push({ y: o.t === 'box' ? o.y + o.h : o.y + o.r * .4, f: () => obstacle(v, g, o) });
  for (let it of s.items) list.push({ y: it.y, f: () => item(v, g, it, s) });
  for (let p of s.players) list.push({ y: v.disp.get(p.id).y, f: () => player(v, g, p, s, now) });
  if (!owner) list.push({ y: s.crown.y, f: () => groundCrown(v, g, s) });
  list.sort((a, b) => a.y - b.y); for (let e of list) e.f();
  rim(v, g, 'front');
  if (owner && started) headCrown(v, g, s, owner);
  for (let h of s.hz) if (ft < h.hit) hzFalling(v, g, h, ft);
  drawFx(v, g, dt);
  g.save(); g.fillStyle = v.theme.tint; g.fillRect(0, 0, v.w, v.h);
  if (started && s.tick >= GOLD_FROM && !s.end) { g.fillStyle = `rgba(255,200,60,${.05 + .04 * Math.sin(v.time * 4)})`; g.fillRect(0, 0, v.w, v.h) }
  g.drawImage(v.vignette, 0, 0, v.w, v.h);
  if (v.flash > 0) { g.globalAlpha = Math.min(1, v.flash); g.fillStyle = v.flashCol || '#fff4d8'; g.fillRect(0, 0, v.w, v.h); v.flash -= dt * 2.6 }
  g.restore();
  minimap(v, s, owner);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, owner, now) }
  // Ticchettio delle monete per il re e bip negli ultimi 10 secondi
  if (owner && started && !s.end) {
    if (v.time - (v.coinAt || 0) > .3) { v.coinAt = v.time; let d = v.disp.get(owner.id); coinFx(v, d.x, d.y, (d.head?.h ?? CHAR_H) + .5, s.tick >= GOLD_FROM); if (owner.id === ctx.uid) sfx(v, 'coin', .6) }
    let left = TICKS - s.tick; if (left < 200 && v.time - v.beepAt > 1) { v.beepAt = v.time; sfx(v, 'beep', .6) }
  }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
}
function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente', started = now >= v.r.mini.startsAt, uid = ctx.uid;
  if (!started) return;
  if (s.stealAt !== v.stealSeen) {
    if (s.tick - s.stealAt < 8 && s.owner && s.prev) {
      v.flyFrom = s.prev; v.flyAt = v.time;
      let a = v.disp.get(s.prev), b = v.disp.get(s.owner); if (a && b) { impactFx(v, (a.x + b.x) / 2, (a.y + b.y) / 2, 'PRESA!'); v.shake = Math.max(v.shake, .25) }
      if (s.owner === uid) { banner(v, '👑 Corona rubata!', 'Ora scappa: sei intoccabile per un attimo', 1300, 'good'); sfx(v, 'steal') }
      else if (s.prev === uid) { banner(v, '😱 Ti hanno rubato la corona!', name(s.owner) + ' è il nuovo re · riprenditela!', 1300, 'boom'); sfx(v, 'lost') }
      else sfx(v, 'steal', .35);
    }
    v.stealSeen = s.stealAt;
  }
  if (s.pickAt !== v.pickSeen) {
    if (s.tick - s.pickAt < 8 && s.owner) { v.flyFrom = null; v.pickT = v.time; sfx(v, 'pick', s.owner === uid ? 1 : .5); if (s.owner === uid) banner(v, '👑 La corona è tua!', 'Tienila più a lungo che puoi', 1300, 'good'); else banner(v, '👑 ' + name(s.owner) + ' prende la corona!', 'Toccalo per rubargliela', 1300) }
    v.pickSeen = s.pickAt;
  }
  if (s.crown.dropAt !== v.dropSeen) {
    if (s.tick - s.crown.dropAt < 10) { v.dropT = v.time; if (s.prev === uid) banner(v, '💫 Ti è caduta la corona!', 'Corri a riprenderla!', 1300, 'boom'); else banner(v, '💫 La corona cade a terra!', 'Il primo che la tocca diventa re', 1300, 'blue') }
    v.dropSeen = s.crown.dropAt;
  }
  for (let h of s.hz) {
    if (h.id > (v.hzWarn || 0) && s.tick - h.at < 6) { v.hzWarn = h.id; let f = v.disp.get(uid) || v.disp.get(s.owner), d = f ? Math.hypot(f.x - h.x, f.y - h.y) : 9; sfx(v, v.A.theme === 'galeone' ? 'whistle' : 'whistle', d < 3 ? 1 : .4) }
    if (h.id > v.hzSeen && s.tick >= h.hit) { if (s.tick - h.hit < 8) hazardFx(v, h); v.hzSeen = h.id }
  }
  if (s.tick >= GOLD_FROM && !v.goldSeen) { v.goldSeen = true; if (!s.end) { banner(v, '✨ CORONA D\'ORO!', 'Ultimi 20 secondi: ogni secondo vale doppio', 2200, 'gold'); sfx(v, 'gold'); v.flash = .35; v.flashCol = '#ffe9a0' } }
  for (let p of s.players) if (p.freezeAt && p.freezeAt !== (v.frz?.[p.id] || 0)) { (v.frz ||= {})[p.id] = p.freezeAt; if (s.tick - p.freezeAt < 8) { v.fx.push({ k: 'frost', x: p.x, y: p.y, t0: v.time, dur: .7 }); sfx(v, 'freeze', p.id === uid ? 1 : .5); let mine = s.players.find(q => q.id === uid); if (mine && s.tick < mine.frozenUntil && p.id !== uid) banner(v, '❄️ Congelato!', name(p.id) + ' ha usato il gelo', 1100, 'blue') } }
  if (me && me.got && me.got !== v.gotSeen) { if (s.tick - me.got < 10) { let it = CROWN_ITEMS[me.gotKind]; banner(v, it.icon + ' ' + it.name + '!', it.text, 1300, 'blue'); sfx(v, me.gotKind === 'portal' ? 'portal' : 'item') } v.gotSeen = me.got }
  if (me && (me.bump || me.bonk) && v.time - (v.bumpAt || 0) > .25) { v.bumpAt = v.time; sfx(v, 'bump', .6) }
  if (s.end && !v.endSeen) { v.endSeen = true; let w = s.winner ? s.players.find(p => p.id === s.winner) : [...s.players].sort((a, b) => b.score - a.score)[0]; if (w) { banner(v, w.id === uid ? '🏆 Sei il re!' : '🏆 Lunga vita a ' + name(w.id) + '!', s.winner ? (CROWN_GOAL * DT / 1000) + ' secondi di regno' : 'Il regno più lungo allo scadere', 2600, 'gold'); sfx(v, 'gold') } }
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
function leafy(g, x0, x1, y0, y1, z, seedI, cols) { for (let i = 0; i < 18; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.arc(x0 + (x1 - x0) * roll(seedI, i, 1), y0 + (y1 - y0) * roll(seedI, i, 2), z * (.12 + roll(seedI, i, 3) * .12), 0, TAU); g.fill() } }
function rim(v, g, side) {
  let A = v.A, th = A.theme, T = .38, RH = th === 'castello' ? .9 : th === 'giardino' ? .75 : .55, col = v.theme.rim;
  const deco = ({ x0, x1, ty0, ty1, fy1, z }) => {
    if (th === 'giardino') { leafy(g, x0, x1, ty0, ty1, z, 3 + Math.round(x0), ['#4a9a40', '#2f7a2e', '#5aae4a']); g.fillStyle = 'rgba(0,0,0,.18)'; for (let x = x0; x < x1; x += z * .5) g.fillRect(x, ty1, 1, fy1 - ty1) }
    else if (th === 'castello') { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; for (let y = ty1, r = 0; y < fy1; y += z * .3, r++) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); for (let x = x0 + (r % 2) * z * .35; x < x1; x += z * .7) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + z * .3); g.stroke() } } }
    else { g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = x0; x < x1; x += z * 1.6) g.fillRect(x, ty1, Math.max(1, z * .06), fy1 - ty1); g.fillStyle = '#c89a3a'; g.fillRect(x0, ty0, x1 - x0, Math.max(2, z * .07)) }
  };
  if (side === 'back') {
    box(v, g, -T, -T, A.w + 2 * T, T, RH, col[0], col[1], deco);
    box(v, g, -T, 0, T, A.h, RH, col[0], col[1], th === 'giardino' ? deco : null); box(v, g, A.w, 0, T, A.h, RH, col[0], col[1], th === 'giardino' ? deco : null);
    if (th === 'castello') { for (let x = -T; x < A.w + T; x += 1.2) box(v, g, x, -T, .55, T, RH + .35, col[0], col[1]); for (let x = A.w / 5; x < A.w; x += A.w / 5) torch(v, g, x, -T, RH) }
    if (th === 'galeone') for (let x = 0; x <= A.w; x += A.w / 6) postBollard(v, g, x, -T / 2);
  } else {
    box(v, g, -T, A.h, A.w + 2 * T, T, RH * (th === 'castello' ? .6 : 1), col[0], col[1], deco);
    if (th === 'galeone') for (let x = 0; x <= A.w; x += A.w / 6) postBollard(v, g, x, A.h + T / 2);
  }
}
function torch(v, g, x, y, h) {
  let z = v.cam.z, X = sx(v, x), Y = sy(v, y, h + .2), fl = .8 + .25 * Math.sin(v.time * 13 + x) + .1 * Math.sin(v.time * 31 + x * 3);
  g.fillStyle = '#4a3a2a'; g.fillRect(X - z * .06, Y, z * .12, z * .45);
  g.save(); g.globalCompositeOperation = 'lighter'; let s2 = z * 2.6 * fl; g.globalAlpha = .55; g.drawImage(v.spr.fire, X - s2 / 2, Y - s2 / 2, s2, s2); g.globalAlpha = .25; s2 *= 2.4; g.drawImage(v.spr.glow, X - s2 / 2, Y - s2 / 2, s2, s2); g.restore();
}
function postBollard(v, g, x, y) { cyl(v, g, x, y, .2, .8, '#5a3a1e', '#8a5a32', ({ cx, rx, yt, z, top }) => { if (top) { g.strokeStyle = '#d9c08a'; g.lineWidth = Math.max(1, z * .05); g.beginPath(); g.moveTo(cx, yt); g.lineTo(cx + z * 1.4, yt + z * .2); g.stroke() } }) }
function obstacle(v, g, o) {
  let k = o.kind, z = v.cam.z, line = (a, b, c, d, col, w = 1) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke() };
  if (o.t === 'box') {
    if (k === 'hedge') box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#4a9a40', '#2f6e2a', ({ x0, x1, ty0, ty1, fy1, z }) => { leafy(g, x0, x1, ty0, ty1, z, o.i + 5, ['#5aae4a', '#3a8a36', '#6abe58']); leafy(g, x0, x1, ty1, fy1, z, o.i + 9, ['#2a6226', '#357a30']); if (o.v % 2) { g.fillStyle = '#ff5a7a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x0 + (x1 - x0) * roll(o.i, i, 21), ty0 + (ty1 - ty0) * roll(o.i, i, 22), z * .07, 0, TAU); g.fill() } } });
    else if (k === 'bench') box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#b8844a', '#3a3a40', ({ x0, x1, ty0, ty1, fy1, z }) => { for (let i = 1; i < 4; i++) line(o.long ? x0 : x0 + (x1 - x0) * i / 4, o.long ? ty0 + (ty1 - ty0) * i / 4 : ty0, o.long ? x1 : x0 + (x1 - x0) * i / 4, o.long ? ty0 + (ty1 - ty0) * i / 4 : ty1, 'rgba(70,40,15,.6)', 1.5); g.fillStyle = '#1e1e24'; for (let lx of [x0 + z * .12, x1 - z * .2]) g.fillRect(lx, ty1, z * .08, fy1 - ty1) });
    else if (k === 'table') box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#f4eee2', '#6a3a1e', ({ x0, x1, ty0, ty1, fy1, z }) => {
      g.fillStyle = '#e8e0d0'; g.fillRect(x0, ty1, x1 - x0, (fy1 - ty1) * .45); g.fillStyle = '#c81e2e'; g.fillRect(x0, ty1 + (fy1 - ty1) * .38, x1 - x0, z * .06);
      let n = Math.max(2, Math.round((o.long ? o.w : o.h) / .9));
      for (let i = 0; i < n; i++) { let f = (i + .5) / n, px = o.long ? x0 + (x1 - x0) * f : (x0 + x1) / 2, py = o.long ? (ty0 + ty1) / 2 : ty0 + (ty1 - ty0) * f; g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(px, py, z * .2, z * .14, 0, 0, TAU); g.fill(); g.strokeStyle = '#e8b83a'; g.lineWidth = 1; g.stroke(); g.fillStyle = ['#d8642a', '#7ab83a', '#c83a5a', '#e8b83a'][(i + o.v) % 4]; g.beginPath(); g.arc(px, py, z * .08, 0, TAU); g.fill() }
      let cx2 = (x0 + x1) / 2, cy2 = (ty0 + ty1) / 2; g.fillStyle = '#e8b83a'; g.fillRect(cx2 - z * .04, cy2 - z * .45, z * .08, z * .45); g.fillStyle = '#fff6e0'; g.fillRect(cx2 - z * .035, cy2 - z * .62, z * .07, z * .18);
      g.save(); g.globalCompositeOperation = 'lighter'; let s2 = z * (.7 + .1 * Math.sin(v.time * 17 + o.i)); g.drawImage(v.spr.fire, cx2 - s2 / 2, cy2 - z * .7 - s2 / 2, s2, s2); g.restore();
    });
    else if (k === 'cannon') box(v, g, o.x, o.y, o.w, o.h, o.hgt * .5, '#5a3a1e', '#3a2412', ({ x0, x1, ty0, ty1, fy1, z }) => {
      g.fillStyle = '#26282c'; for (let wx of [x0 + z * .25, x1 - z * .25]) { g.beginPath(); g.arc(wx, fy1 - z * .05, z * .2, 0, TAU); g.fill() }
      let cx2 = (x0 + x1) / 2, cy2 = (ty0 + ty1) / 2 - z * .25, len = (o.long ? x1 - x0 : ty1 - ty0) * .62, dir = o.long ? (o.flip ? -1 : 1) : 0;
      g.save(); g.translate(cx2, cy2); if (!o.long) g.rotate(HPI * (o.y > v.A.cy ? 1 : -1) * .6);
      let gr = g.createLinearGradient(0, -z * .25, 0, z * .25); gr.addColorStop(0, '#6a6e78'); gr.addColorStop(.4, '#2a2c32'); gr.addColorStop(1, '#141518'); g.fillStyle = gr;
      let d2 = dir || 1; g.beginPath(); g.moveTo(-len / 2 * d2, -z * .26); g.lineTo(len / 2 * d2, -z * .19); g.lineTo(len / 2 * d2, z * .19); g.lineTo(-len / 2 * d2, z * .26); g.closePath(); g.fill();
      g.fillStyle = '#0a0a0c'; g.beginPath(); g.ellipse(len / 2 * d2, 0, z * .08, z * .19, 0, 0, TAU); g.fill(); g.fillStyle = '#c89a3a'; g.fillRect(-len * .1, -z * .27, z * .08, z * .54); g.restore();
    });
    else if (k === 'chest') box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#8a5a2a', '#6a3a1a', ({ x0, x1, ty0, ty1, fy1, z }) => {
      g.fillStyle = '#c89a3a'; g.fillRect(x0 + (x1 - x0) * .2, ty0, z * .1, fy1 - ty0); g.fillRect(x1 - (x1 - x0) * .2 - z * .1, ty0, z * .1, fy1 - ty0); g.fillRect(x0, ty1 - z * .06, x1 - x0, z * .1);
      g.fillStyle = '#ffd84a'; g.beginPath(); g.ellipse((x0 + x1) / 2, (ty0 + ty1) / 2, (x1 - x0) * .3, (ty1 - ty0) * .3, 0, 0, TAU); g.fill();
      for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? '#ffe27a' : '#e8a82a'; g.beginPath(); g.ellipse(x0 + (x1 - x0) * (.25 + roll(o.i, i, 31) * .5), ty0 + (ty1 - ty0) * (.25 + roll(o.i, i, 32) * .5), z * .09, z * .05, 0, 0, TAU); g.fill() }
      g.fillStyle = ['#ff3a5a', '#3aa8ff', '#5aff7a'][o.v % 3]; g.beginPath(); g.arc((x0 + x1) / 2, (ty0 + ty1) / 2, z * .07, 0, TAU); g.fill();
      g.fillStyle = '#2a1a0a'; g.fillRect((x0 + x1) / 2 - z * .07, ty1 + z * .12, z * .14, z * .16);
      if (Math.sin(v.time * 2 + o.i) > .7) { g.save(); g.globalCompositeOperation = 'lighter'; let s2 = z * .6; g.drawImage(v.spr.glow, (x0 + x1) / 2 - s2 / 2, (ty0 + ty1) / 2 - s2 / 2, s2, s2); g.restore() }
    });
    else box(v, g, o.x, o.y, o.w, o.h, o.hgt, '#d49a56', '#a86c34', ({ x0, x1, ty0, ty1, fy1, z }) => { let fw = Math.max(2, z * .12); g.strokeStyle = '#7a4a22'; g.lineWidth = fw; g.strokeRect(x0 + fw / 2, ty1 + fw / 2, x1 - x0 - fw, fy1 - ty1 - fw); line(x0 + fw, ty1 + fw, x1 - fw, fy1 - fw, '#7a4a22', fw); for (let i = 1; i < 4; i++) line(x0, ty0 + (ty1 - ty0) * i / 4, x1, ty0 + (ty1 - ty0) * i / 4, 'rgba(90,50,20,.45)', 1) });
    return;
  }
  if (k === 'barrel') cyl(v, g, o.x, o.y, o.r, o.hgt, '#9a6436', '#b87a46', ({ cx, rx, ry, yb, yt, z, body, top }) => { if (body) { g.strokeStyle = '#3a3a40'; g.lineWidth = Math.max(1.5, z * .07); for (let k2 of [.2, .8]) { let y = yt + (yb - yt) * k2; g.beginPath(); g.ellipse(cx, y, rx, ry, 0, 0, PI); g.stroke() } g.strokeStyle = 'rgba(60,30,10,.4)'; g.lineWidth = 1; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + rx * i * .35, yt + ry); g.lineTo(cx + rx * i * .35, yb + ry * .8); g.stroke() } } if (top) { g.strokeStyle = 'rgba(60,30,10,.5)'; g.beginPath(); g.ellipse(cx, yt, rx * .78, ry * .78, 0, 0, TAU); g.stroke() } });
  else if (k === 'rose') {
    let cx = sx(v, o.x), rx = o.r * z, yb = sy(v, o.y, 0), ym = sy(v, o.y, o.hgt * .55);
    let gr = g.createRadialGradient(cx - rx * .3, ym - rx * .4, rx * .1, cx, ym, rx * 1.1); gr.addColorStop(0, '#6abe58'); gr.addColorStop(.6, '#3a8a36'); gr.addColorStop(1, '#1e5420');
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, ym, rx, rx * .78, 0, 0, TAU); g.fill(); g.fillRect(cx - rx, ym, rx * 2, yb - ym); g.beginPath(); g.ellipse(cx, yb, rx, rx * TILT, 0, 0, PI); g.fill();
    leafy(g, cx - rx, cx + rx, ym - rx * .7, yb, z, o.i + 40, ['#4a9a40', '#2f7a2e']);
    for (let i = 0; i < 8; i++) { let a = roll(o.i, i, 41) * TAU, d = roll(o.i, i, 42) * .8, px = cx + Math.cos(a) * rx * d, py = ym + Math.sin(a) * rx * .6 * d; g.fillStyle = ['#e8223a', '#ff5a7a', '#ffffff'][o.v % 3]; g.beginPath(); g.arc(px, py, z * .1, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(px + z * .02, py + z * .02, z * .04, 0, TAU); g.fill() }
  } else if (k === 'statue') {
    cyl(v, g, o.x, o.y, o.r, o.hgt * .45, '#bcb6ac', '#d8d2c8', ({ cx, rx, yb, yt, z, body }) => { if (body) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(cx - rx, yt + (yb - yt) * .15, rx * 2, z * .06); g.fillRect(cx - rx, yb - (yb - yt) * .2, rx * 2, z * .06) } });
    let cx = sx(v, o.x), top = sy(v, o.y, o.hgt * .45), hz = z;
    let gr = g.createLinearGradient(cx - hz * .4, 0, cx + hz * .4, 0); gr.addColorStop(0, '#8a8478'); gr.addColorStop(.4, '#e6e0d6'); gr.addColorStop(1, '#7a7468'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(cx - hz * .35, top); g.quadraticCurveTo(cx - hz * .42, top - hz * .55, cx - hz * .14, top - hz * .7); g.lineTo(cx + hz * .14, top - hz * .7); g.quadraticCurveTo(cx + hz * .42, top - hz * .55, cx + hz * .35, top); g.fill();
    g.beginPath(); g.arc(cx, top - hz * .92, hz * .24, 0, TAU); g.fill();
    g.fillStyle = '#e8b83a'; g.beginPath(); g.moveTo(cx - hz * .2, top - hz * 1.08); for (let i = 0; i <= 4; i++) g.lineTo(cx - hz * .2 + i * hz * .1, top - hz * (i % 2 ? 1.18 : 1.32)); g.lineTo(cx + hz * .2, top - hz * 1.08); g.fill();
  } else if (k === 'pillar') cyl(v, g, o.x, o.y, o.r, o.hgt, '#bab4c4', '#d8d2e0', ({ cx, rx, ry, yb, yt, z, body, top }) => { if (body) { g.strokeStyle = 'rgba(60,50,80,.25)'; g.lineWidth = 1.2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + rx * i * .38, yt + ry); g.lineTo(cx + rx * i * .38, yb); g.stroke() } g.fillStyle = '#e8b83a'; g.fillRect(cx - rx * 1.08, yt, rx * 2.16, z * .16); g.fillRect(cx - rx * 1.1, yb - z * .14, rx * 2.2, z * .14); g.fillStyle = '#7a1424'; g.fillRect(cx - rx, yt + (yb - yt) * .3, rx * 2, z * .32); g.fillStyle = '#ffd24a'; g.font = `900 ${z * .26}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♛', cx, yt + (yb - yt) * .3 + z * .17) } });
  else if (k === 'armor') {
    cyl(v, g, o.x, o.y, o.r, .25, '#4a4450', '#5a5462');
    let cx = sx(v, o.x), base = sy(v, o.y, .25), hz = z, gr = g.createLinearGradient(cx - hz * .35, 0, cx + hz * .35, 0); gr.addColorStop(0, '#6a7280'); gr.addColorStop(.45, '#e6ecf4'); gr.addColorStop(1, '#5a6270'); g.fillStyle = gr;
    g.fillRect(cx - hz * .16, base - hz * .55, hz * .1, hz * .55); g.fillRect(cx + hz * .06, base - hz * .55, hz * .1, hz * .55);
    g.beginPath(); g.moveTo(cx - hz * .32, base - hz * .55); g.lineTo(cx - hz * .38, base - hz * 1.15); g.lineTo(cx + hz * .38, base - hz * 1.15); g.lineTo(cx + hz * .32, base - hz * .55); g.fill();
    g.beginPath(); g.arc(cx, base - hz * 1.38, hz * .22, 0, TAU); g.fill(); g.fillStyle = '#1a1c22'; g.fillRect(cx - hz * .14, base - hz * 1.4, hz * .28, hz * .05);
    g.fillStyle = '#c81e2e'; g.beginPath(); g.moveTo(cx, base - hz * 1.6); g.quadraticCurveTo(cx + hz * .3, base - hz * 1.9, cx + hz * .1, base - hz * 1.55); g.fill();
    g.strokeStyle = '#c8ccd4'; g.lineWidth = Math.max(1.5, z * .05); g.beginPath(); g.moveTo(cx + hz * .42, base); g.lineTo(cx + hz * .42, base - hz * 1.9); g.stroke(); g.fillStyle = '#c8ccd4'; g.beginPath(); g.moveTo(cx + hz * .42, base - hz * 2.1); g.lineTo(cx + hz * .34, base - hz * 1.88); g.lineTo(cx + hz * .5, base - hz * 1.88); g.fill();
  }
}
function seaShine(v, g) {
  let A = v.A; g.save(); g.strokeStyle = '#ffe6c0'; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    let side = i % 4, k = roll(7, i, 1), t = v.time * .6 + k * 10, x, y;
    if (side === 0) { x = -M + 1 + k * (A.w + 2 * M - 2); y = -M + 1 + roll(7, i, 2) * (M - 2.5) } else if (side === 1) { x = -M + 1 + k * (A.w + 2 * M - 2); y = A.h + 1.5 + roll(7, i, 2) * (M - 2.5) } else if (side === 2) { x = -M + 1 + roll(7, i, 2) * (M - 2.5); y = k * A.h } else { x = A.w + 1.5 + roll(7, i, 2) * (M - 2.5); y = k * A.h }
    let a = .5 + .5 * Math.sin(t * 2 + i); g.globalAlpha = .1 + .35 * a; g.beginPath(); g.moveTo(sx(v, x), sy(v, y)); g.quadraticCurveTo(sx(v, x + .5), sy(v, y) - 3, sx(v, x + 1 + a * .4), sy(v, y)); g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Personaggi (PNG animati), oggetti, corona e pericoli
// ---------------------------------------------------------------------------------------------
function imgOk(img) { return img && !img.failed && img.complete && img.naturalWidth > 0 }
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
  let d = v.disp.get(p.id), z = v.cam.z, X = sx(v, d.x), Yg = sy(v, d.y), t = s.tick, mine = p.id === v.ctx.uid, hold = p.id === s.owner, immune = hold && s.tick < s.immuneUntil, ink = v.imgs[p.id].color;
  let frozen = t < p.frozenUntil, stun = t < p.stunUntil && !frozen, lift = d.bob * .2 * z;
  // ombra e anello del colore del giocatore
  let sw = z * (1.15 - d.bob * .15); g.drawImage(v.spr.shadow, X - sw / 2, Yg - sw * TILT * .32, sw, sw * TILT * .64);
  g.save(); g.lineWidth = Math.max(2, z * .07); g.strokeStyle = ink; g.globalAlpha = .9; g.beginPath(); g.ellipse(X, Yg, z * .52, z * .52 * TILT, 0, 0, TAU); g.stroke();
  if (mine) { g.strokeStyle = '#7ff3ff'; g.setLineDash([z * .2, z * .14]); g.lineDashOffset = -v.time * z; g.beginPath(); g.ellipse(X, Yg, z * .66, z * .66 * TILT, 0, 0, TAU); g.stroke() }
  g.restore();
  // scia dello scatto
  d.trail.forEach((q, i) => { if (i === 0) return; sprite(v, g, p.id, sx(v, q.x), sy(v, q.y), z, { sx: d.flip, alpha: .28 * (1 - i / 5) }) });
  let wob = stun ? Math.sin(v.time * 22) * .14 : 0, shake = 0;
  let sq = 1 + Math.sin(d.ph * 2) * .05 * Math.min(1, d.sp / 4), dashing = t < p.dashUntil;
  let info = sprite(v, g, p.id, X + shake, Yg - lift, z, { rot: d.lean + wob, sx: d.flip * (dashing ? 1.12 : 1) / Math.sqrt(sq), sy: sq * (dashing ? .92 : 1), alpha: immune && Math.floor(v.time * 12) % 2 ? .55 : 1, glow: hold ? 'rgba(255,210,60,.95)' : mine ? 'rgba(127,243,255,.7)' : null, blur: hold ? 18 + 8 * Math.sin(v.time * 12) : 10 });
  let top = Yg - lift - info.hgt;
  if (frozen) { g.save(); let w2 = Math.max(info.wid, z * 1.1) + z * .2; let gr = g.createLinearGradient(X - w2 / 2, top, X + w2 / 2, Yg); gr.addColorStop(0, 'rgba(220,250,255,.75)'); gr.addColorStop(1, 'rgba(120,200,255,.5)'); g.fillStyle = gr; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(X - w2 / 2, top - z * .1, w2, Yg - top + z * .1, z * .18) : g.rect(X - w2 / 2, top - z * .1, w2, Yg - top + z * .1); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(X - w2 / 2 + z * .15, top + z * .1, z * .1, (Yg - top) * .6); g.restore() }
  if (t < p.shieldUntil) { g.save(); let k = .5 + .5 * Math.sin(v.time * 8), rr = Math.max(info.wid, info.hgt) * .62; let gr = g.createRadialGradient(X, Yg - info.hgt / 2, rr * .5, X, Yg - info.hgt / 2, rr); gr.addColorStop(0, 'rgba(110,231,255,0)'); gr.addColorStop(.85, `rgba(110,231,255,${.25 + k * .2})`); gr.addColorStop(1, 'rgba(255,255,255,.8)'); g.fillStyle = gr; g.beginPath(); g.ellipse(X, Yg - info.hgt / 2, rr * .85, rr, 0, 0, TAU); g.fill(); g.restore() }
  if (t < p.turboUntil && d.sp > 1) { g.save(); g.strokeStyle = 'rgba(255,216,74,.8)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { let yy = Yg - info.hgt * (.2 + i * .2), len = z * (.5 + Math.random() * .5), dir = -Math.sign(p.vx || 1); g.beginPath(); g.moveTo(X + dir * info.wid * .45, yy); g.lineTo(X + dir * (info.wid * .45 + len), yy); g.stroke() } g.restore() }
  if (stun) { g.save(); g.font = `${z * .32}px system-ui`; g.textAlign = 'center'; for (let i = 0; i < 3; i++) { let a = v.time * 6 + i * TAU / 3; g.fillText('⭐', X + Math.cos(a) * z * .45, top - z * .1 + Math.sin(a) * z * .14) } g.restore() }
  if (t < p.magnetUntil) { g.save(); g.font = `${z * .34}px system-ui`; g.textAlign = 'center'; g.fillText('🧲', X + info.wid * .5, top + z * .3); g.restore() }
  // etichetta col nome
  let ly = top - (hold ? z * 1.3 : z * .22), name = v.r.players[p.id]?.name || 'Concorrente', fs = Math.max(10, Math.min(15, z * .36));
  g.save(); g.font = `900 ${fs}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let tw = Math.min(g.measureText(name).width, fs * 8) + fs * 1.1;
  g.fillStyle = mine ? ink : 'rgba(16,8,6,.78)'; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(X - tw / 2, ly - fs * .8, tw, fs * 1.6, fs * .8) : g.rect(X - tw / 2, ly - fs * .8, tw, fs * 1.6); g.fill(); g.stroke();
  g.fillStyle = mine ? '#120806' : '#fff'; g.fillText(name.length > 14 ? name.slice(0, 13) + '…' : name, X, ly + 1);
  if (mine) { g.fillStyle = '#7ff3ff'; g.font = `1000 ${fs * .9}px system-ui`; g.fillText('▼ TU', X, ly - fs * 1.5 + Math.sin(v.time * 5) * 2) }
  g.restore();
  d.head = { x: d.x, y: d.y, h: (Yg - top) / (z * HK) - .05 };
}
function item(v, g, it, s) {
  let z = v.cam.z, info = CROWN_ITEMS[it.kind], age = s.tick - it.at, left = it.until - s.tick;
  if (left < 40 && Math.floor(v.time * 8) % 2) return;
  let pop = clamp(age / 8, 0, 1), sc = pop < 1 ? pop * 1.25 : 1, h = .55 + Math.sin(v.time * 3 + it.id) * .12, X = sx(v, it.x), Yg = sy(v, it.y), Y = sy(v, it.y, h), r = z * .36 * sc;
  g.drawImage(v.spr.shadow, X - z * .4, Yg - z * .14, z * .8, z * .28);
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(v.spr.glow, X - r * 2.4, Y - r * 2.4, r * 4.8, r * 4.8); g.restore();
  let gr = g.createRadialGradient(X - r * .3, Y - r * .35, r * .1, X, Y, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.5, info.ink); gr.addColorStop(1, shade(info.ink, -.45));
  g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.stroke();
  g.font = `${r * 1.15}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(info.icon, X, Y + 1);
}
// La miccia: curva fissa, se ne disegna solo la parte non ancora bruciata.
// La corona: banda d'oro a cinque punte con gemme; gira su sé stessa quando è a terra.
function drawCrown(v, g, X, Y, u, spin = 0, gold = false) {
  let w = .62 * u, h = .36 * u, sq = Math.cos(spin), wx = w * (.35 + .65 * Math.abs(sq));
  g.save(); g.translate(X, Y);
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = gold ? .75 : .45; let s2 = u * (gold ? 1.9 : 1.4); g.drawImage(v.spr.glow, -s2 / 2, -h / 2 - s2 / 2, s2, s2); g.restore();
  let gr = g.createLinearGradient(-wx / 2, 0, wx / 2, 0); gr.addColorStop(0, '#a8640e'); gr.addColorStop(.3, '#ffe27a'); gr.addColorStop(.55, '#f0b020'); gr.addColorStop(1, '#8a4e0a');
  g.fillStyle = gr; g.strokeStyle = '#6a3a06'; g.lineWidth = Math.max(1, u * .03); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-wx / 2, 0);
  for (let i = 0; i <= 4; i++) { let x = -wx / 2 + wx * i / 4; g.lineTo(x, i % 2 ? -h * .62 : -h); if (i < 4) g.lineTo(x + wx / 8, -h * .45) }
  g.lineTo(wx / 2, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#7a1424'; g.fillRect(-wx / 2, -h * .2, wx, h * .2); g.fillStyle = gr; g.fillRect(-wx / 2, -h * .24, wx, h * .08); g.fillRect(-wx / 2, -h * .02, wx, h * .08);
  for (let i = 0; i <= 4; i += 2) { let x = -wx / 2 + wx * i / 4; g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(x, -h - u * .02, u * .045, 0, TAU); g.fill() }
  if (Math.abs(sq) > .25) { let gems = ['#ff2a4a', '#3aa8ff', '#5aff8a']; for (let i = 0; i < 3; i++) { let x = (-1 + i) * wx * .3; g.fillStyle = gems[i]; g.beginPath(); g.ellipse(x, -h * .1, u * .05 * Math.abs(sq), u * .06, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x - u * .015, -h * .13, u * .015, 0, TAU); g.fill() } }
  g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(-wx * .38, -h * .7, u * .03, h * .45);
  g.restore();
  // scintille
  if (Math.random() < (gold ? .7 : .3)) v.parts.push({ scr: 1, x: X + (Math.random() - .5) * w, y: Y - Math.random() * h, vx: (Math.random() - .5) * 20, vy: -20 - Math.random() * 30, life: .5, max: .5, col: Math.random() < .5 ? '#fff6c8' : '#ffd84a', k: 'spark', g: 0 });
}
function headCrown(v, g, s, owner) {
  let z = v.cam.z, d = v.disp.get(owner.id), hx = d.x, hy = d.y, hh = (d.head?.h ?? CHAR_H) - .02, rot = Math.sin(v.time * 3) * .08, gold = s.tick >= GOLD_FROM;
  if (v.flyFrom && v.time - v.flyAt < .32) { let a = v.disp.get(v.flyFrom), k = (v.time - v.flyAt) / .32; if (a) { let ah = a.head?.h ?? CHAR_H; hx = lerp(a.x, hx, k); hy = lerp(a.y, hy, k); hh = lerp(ah, hh, k) + Math.sin(k * PI) * 1.4; rot = k * TAU } }
  else if (v.pickT && v.time - v.pickT < .3) { let k = (v.time - v.pickT) / .3; hx = lerp(s.crown.x, hx, k); hy = lerp(s.crown.y, hy, k); hh = lerp(.3, hh, k) + Math.sin(k * PI) * 1.1 }
  g.save(); g.translate(sx(v, hx), sy(v, hy, hh)); g.rotate(rot); drawCrown(v, g, 0, 0, z * 1.5, 0, gold); g.restore();
}
function groundCrown(v, g, s) {
  let z = v.cam.z, c = s.crown, ready = s.tick >= c.readyAt, hh = .35 + Math.sin(v.time * 3) * .1, x = c.x, y = c.y;
  if (c.ped) { cyl(v, g, c.x, c.y, .55, .5, '#e8d8b0', '#f6ecd2', ({ cx, rx, yb, yt, z, body }) => { if (body) { g.fillStyle = '#c89a3a'; g.fillRect(cx - rx, yt + (yb - yt) * .2, rx * 2, z * .07) } }); hh += .5 }
  if (v.dropT && v.time - v.dropT < .5) { let k = (v.time - v.dropT) / .5; x = lerp(c.fx, c.x, k); y = lerp(c.fy, c.y, k); hh = lerp(2, .35, k) + Math.abs(Math.sin(k * PI * 2)) * 1.6 * (1 - k) }
  let X = sx(v, x), Yg = sy(v, y);
  g.drawImage(v.spr.shadow, X - z * .45, Yg - z * .14, z * .9, z * .28);
  // colonna di luce che chiama i giocatori
  g.save(); g.globalCompositeOperation = 'lighter'; let bh = z * 4, bw = z * .9, gr = g.createLinearGradient(0, Yg - bh, 0, Yg); gr.addColorStop(0, 'rgba(255,220,100,0)'); gr.addColorStop(1, `rgba(255,220,100,${ready ? .32 + .12 * Math.sin(v.time * 5) : .12})`); g.fillStyle = gr; g.fillRect(X - bw / 2, Yg - bh, bw, bh); g.restore();
  drawCrown(v, g, X, sy(v, y, hh), z * 1.45, v.time * 2.4, s.tick >= GOLD_FROM);
}
// Pericoli: bersaglio a terra che si stringe, poi l'oggetto che precipita.
function hzTarget(v, g, h, ft) {
  let z = v.cam.z, k = clamp((ft - h.at) / HZ_WARN, 0, 1), X = sx(v, h.x), Y = sy(v, h.y), rr = HZ_R * z, pulse = .5 + .5 * Math.sin(v.time * (8 + k * 14));
  g.save(); g.fillStyle = `rgba(255,40,40,${.1 + k * .18})`; g.beginPath(); g.ellipse(X, Y, rr, rr * TILT, 0, 0, TAU); g.fill();
  g.strokeStyle = `rgba(255,${80 + pulse * 120},80,${.6 + pulse * .4})`; g.lineWidth = Math.max(2, z * .08); g.setLineDash([z * .3, z * .18]); g.lineDashOffset = v.time * z; g.stroke(); g.setLineDash([]);
  let ir = rr * (1 - k); g.strokeStyle = 'rgba(255,240,200,.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y, ir, ir * TILT, 0, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.moveTo(X - rr * .3, Y); g.lineTo(X + rr * .3, Y); g.moveTo(X, Y - rr * .3 * TILT); g.lineTo(X, Y + rr * .3 * TILT); g.stroke();
  g.fillStyle = '#fff'; g.font = `900 ${z * .5}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = pulse; g.fillText('⚠', X, Y - rr * TILT - z * .2); g.restore();
  let sw = z * (.3 + k * .9); g.save(); g.globalAlpha = .25 + k * .5; g.drawImage(v.spr.shadow, X - sw, Y - sw * TILT * .4, sw * 2, sw * TILT * .8); g.restore();
}
function hzFalling(v, g, h, ft) {
  let left = h.hit - ft; if (left > 14) return;
  let z = v.cam.z, hh = left / 14 * 12, X = sx(v, h.x), Y = sy(v, h.y, hh), th = v.A.theme;
  g.save(); g.translate(X, Y);
  if (th === 'giardino') {
    g.rotate(Math.sin(v.time * 9) * .3); let r = z * .5, gr = g.createRadialGradient(-r * .3, -r * .3, r * .1, 0, 0, r); gr.addColorStop(0, '#d0f0ff'); gr.addColorStop(.5, '#4ab0ff'); gr.addColorStop(1, '#1a5aa8');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * .9, r, 0, 0, TAU); g.fill(); g.fillStyle = '#1a5aa8'; g.beginPath(); g.moveTo(-r * .15, -r); g.lineTo(r * .15, -r); g.lineTo(0, -r * 1.25); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-r * .35, -r * .35, r * .15, r * .25, -.5, 0, TAU); g.fill();
  } else if (th === 'castello') {
    let r = z * 1.1; g.strokeStyle = '#3a3036'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -r * .4); g.lineTo(0, -r * 1.6); g.stroke();
    g.fillStyle = '#e8b83a'; g.beginPath(); g.ellipse(0, 0, r, r * .3, 0, 0, TAU); g.fill(); g.strokeStyle = '#8a5a0a'; g.stroke(); g.fillStyle = '#c8901a'; g.beginPath(); g.ellipse(0, -r * .1, r * .25, r * .32, 0, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) { let a = i / 6 * TAU, px = Math.cos(a) * r * .85, py = Math.sin(a) * r * .25; g.fillStyle = '#fff6e0'; g.fillRect(px - z * .05, py - z * .3, z * .1, z * .3); g.save(); g.globalCompositeOperation = 'lighter'; let s2 = z * .45; g.drawImage(v.spr.fire, px - s2 / 2, py - z * .35 - s2 / 2, s2, s2); g.restore() }
    for (let i = 0; i < 8; i++) { let a = i / 8 * TAU; g.fillStyle = 'rgba(220,240,255,.85)'; g.beginPath(); g.moveTo(Math.cos(a) * r * .7, Math.sin(a) * r * .2); g.lineTo(Math.cos(a) * r * .7 - z * .05, Math.sin(a) * r * .2 + z * .25); g.lineTo(Math.cos(a) * r * .7 + z * .05, Math.sin(a) * r * .2 + z * .25); g.fill() }
  } else {
    let r = z * .42, gr = g.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r); gr.addColorStop(0, '#8a8e98'); gr.addColorStop(.5, '#2a2c32'); gr.addColorStop(1, '#0a0a0c');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6; for (let i = 1; i < 5; i++) { let s2 = r * (1.4 - i * .2); g.drawImage(v.spr.fire, -s2 / 2, -r - i * r * .6 - s2 / 2, s2, s2) } g.restore();
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Effetti: polvere, furti, monete, portali, gelo e impatti dei pericoli
// ---------------------------------------------------------------------------------------------
function dustFx(v, x, y, s) { if (v.fx.length < 260) v.fx.push({ k: 'dust', x: x + (rnd() - .5) * .3, y, h: .05, t0: v.time, dur: .55, r: .32 * s, vh: .5 + rnd() * .4 }) }
function impactFx(v, x, y, text = 'PAF!') {
  v.fx.push({ k: 'impact', x, y, t0: v.time, dur: .5, text });
  for (let i = 0; i < 14; i++) { let a = rnd() * TAU, sp = 3 + rnd() * 4; v.parts.push({ x, y, h: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vh: 2 + rnd() * 3, life: .35 + rnd() * .25, max: .6, col: rnd() < .5 ? '#ffffff' : '#ffd84a', k: 'spark' }) }
}
function portalFx(v, p) { v.fx.push({ k: 'portal', x: p.portFrom.x, y: p.portFrom.y, t0: v.time, dur: .7 }, { k: 'portal', x: p.x, y: p.y, t0: v.time, dur: .7, inv: 1 }) }
function coinFx(v, x, y, h, gold) { v.parts.push({ x: x + (rnd() - .5) * .4, y, h, vx: (rnd() - .5) * 1.2, vy: 0, vh: 3 + rnd() * 1.5, life: .8, max: .8, k: 'coin', col: gold ? '#fff2a0' : '#ffd84a', rot: rnd() * 6, vr: 8 + rnd() * 6, s: gold ? .2 : .15, nob: 1 }) }
function hazardFx(v, h) {
  let th = v.A.theme, x = h.x, y = h.y, f = v.disp.get(v.ctx.uid) || v.cam, near = Math.hypot((f.x ?? x) - x, (f.y ?? y) - y) < 6;
  mark(v, x, y); v.shake = Math.max(v.shake, near ? .7 : .3);
  if (th === 'giardino') {
    sfx(v, 'splash', near ? 1 : .5); v.fx.push({ k: 'ring', x, y, t0: v.time, dur: .5, col: '120,200,255' }, { k: 'ring', x, y, t0: v.time + .06, dur: .6, thin: 1 });
    for (let i = 0; i < 46; i++) { let a = rnd() * TAU, sp = 2 + rnd() * 6; v.parts.push({ x, y, h: .3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 3 + rnd() * 7, life: .5 + rnd() * .5, max: 1, col: ['#bfe8ff', '#4ab0ff', '#ffffff'][i % 3], k: 'spark' }) }
    for (let i = 0; i < 6; i++) v.parts.push({ x, y, h: .4, vx: (rnd() - .5) * 5, vy: (rnd() - .5) * 4, vh: 3 + rnd() * 3, life: 1.2, max: 1.2, col: '#1a5aa8', k: 'chunk', rot: rnd() * 6, vr: (rnd() - .5) * 18, s: .12 });
  } else if (th === 'castello') {
    sfx(v, 'crash', near ? 1 : .5); v.flash = Math.max(v.flash, near ? .25 : 0); v.flashCol = '#fff4d8';
    v.fx.push({ k: 'ring', x, y, t0: v.time, dur: .5, col: '255,220,140' }, { k: 'light', x, y, t0: v.time, dur: .5 });
    for (let i = 0; i < 40; i++) { let a = rnd() * TAU, sp = 3 + rnd() * 7; v.parts.push({ x, y, h: .3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 2 + rnd() * 6, life: .6 + rnd() * .6, max: 1.2, col: ['#e6f6ff', '#ffd84a', '#ffffff', '#ffb84a'][i % 4], k: i % 3 ? 'spark' : 'chunk', rot: rnd() * 6, vr: (rnd() - .5) * 20, s: .07 + rnd() * .06 }) }
    for (let i = 0; i < 8; i++) { let a = rnd() * TAU; v.fx.push({ k: 'smoke', x: x + Math.cos(a) * .5, y: y + Math.sin(a) * .4, h: .2, vx: Math.cos(a) * .6, vy: Math.sin(a) * .3, vh: .5, r0: .4, r1: 1.2, t0: v.time, dur: 1 }) }
  } else {
    sfx(v, 'cannon', near ? 1 : .5); v.flash = Math.max(v.flash, near ? .35 : .1); v.flashCol = '#fff4d8';
    v.fx.push({ k: 'light', x, y, t0: v.time, dur: .7 }, { k: 'ring', x, y, t0: v.time, dur: .5 }, { k: 'ring', x, y, t0: v.time + .08, dur: .6, thin: 1 });
    for (let i = 0; i < 12; i++) { let a = rnd() * TAU, d = rnd() * .7; v.fx.push({ k: 'smoke', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * .7, h: .3 + rnd(), vx: Math.cos(a) * (.4 + rnd() * .6), vy: Math.sin(a) * .3, vh: .6 + rnd() * .8, r0: .5, r1: 1.4 + rnd(), t0: v.time + rnd() * .15, dur: 1.4 + rnd() }) }
    for (let i = 0; i < 10; i++) { let a = rnd() * TAU, d = rnd() * .8; v.fx.push({ k: 'fire', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * .7, h: .2 + rnd(), vx: Math.cos(a) * 1.4, vy: Math.sin(a), vh: 1 + rnd(), r0: .3, r1: 1.1 + rnd(), t0: v.time + rnd() * .1, dur: .35 + rnd() * .3 }) }
    for (let i = 0; i < 18; i++) { let a = rnd() * TAU, sp = 2 + rnd() * 5; v.parts.push({ x, y, h: .5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 4 + rnd() * 5, life: 1.2 + rnd() * .5, max: 1.7, col: ['#8a5a32', '#5a3a1e', '#c89a5a'][i % 3], k: 'chunk', rot: rnd() * 6, vr: (rnd() - .5) * 18, s: .1 + rnd() * .1 }) }
  }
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
    if (f.k === 'ring') { let rr = HZ_R * 1.3 * (1 - Math.pow(1 - k, 3)) * z; g.save(); g.strokeStyle = f.thin ? `rgba(255,255,255,${1 - k})` : `rgba(${f.col || '255,200,120'},${(1 - k) * .9})`; g.lineWidth = (f.thin ? 2 : 10) * (1 - k) + 1; g.beginPath(); g.ellipse(X, Y, rr, rr * TILT, 0, 0, TAU); g.stroke(); g.restore() }
    else if (f.k === 'light') { let rr = z * (5 + k * 3); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - k) * .9; g.drawImage(v.spr.fire, X - rr, Y - rr * .8 - z, rr * 2, rr * 1.6); g.restore() }
    else if (f.k === 'impact') { let s2 = z * (.6 + k * .9); g.save(); g.translate(X, sy(v, f.y, 1)); g.rotate(k * .6); g.globalAlpha = 1 - k; g.fillStyle = '#fff4b0'; g.strokeStyle = '#ff6a2a'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 16; i++) { let a = i / 16 * TAU, rr = i % 2 ? s2 * .45 : s2; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#c8281e'; g.font = `1000 ${z * .38}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.text || 'PAF!', 0, 1); g.restore() }
    else if (f.k === 'portal') { g.save(); g.strokeStyle = '#b58bff'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { let kk = f.inv ? 1 - k : k, rr = z * (.3 + kk * 1.2 + i * .2); g.globalAlpha = (1 - k) * .9; g.beginPath(); g.ellipse(X, Y - z * .8, rr, rr * .5, t * 6 + i, 0, TAU); g.stroke() } g.restore() }
    else if (f.k === 'frost') { let rr = FREEZE_R * (1 - Math.pow(1 - k, 2)) * z; g.save(); g.fillStyle = `rgba(190,235,255,${(1 - k) * .35})`; g.strokeStyle = `rgba(255,255,255,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.ellipse(sx(v, f.x), sy(v, f.y), rr, rr * TILT, 0, 0, TAU); g.fill(); g.stroke(); g.font = `${z * .5}px system-ui`; g.textAlign = 'center'; g.globalAlpha = 1 - k; for (let i = 0; i < 6; i++) { let a = i / 6 * TAU + k; g.fillText('❄', sx(v, f.x) + Math.cos(a) * rr * .8, sy(v, f.y) + Math.sin(a) * rr * TILT * .8) } g.restore() }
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
    p.vh -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; if (p.h < 0 && !p.nob) { p.h = 0; p.vh *= -.35; p.vx *= .6; p.vy *= .6 }
    let X = sx(v, p.x), Y = sy(v, p.y, p.h); g.globalAlpha = clamp(p.life / p.max * 2, 0, 1);
    if (p.k === 'coin') { p.rot += p.vr * dt; let r = p.s * z, c = Math.abs(Math.cos(p.rot)); g.fillStyle = p.col; g.strokeStyle = '#a8640e'; g.lineWidth = 1; g.beginPath(); g.ellipse(X, Y, Math.max(1, r * c), r, 0, 0, TAU); g.fill(); g.stroke(); continue }
    if (p.k === 'chunk') { p.rot += p.vr * dt; g.save(); g.translate(X, Y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-p.s * z / 2, -p.s * z / 4, p.s * z, p.s * z / 2); g.restore() }
    else { g.strokeStyle = p.col; g.lineWidth = Math.max(1.5, z * .05); g.beginPath(); g.moveTo(ox, oy); g.lineTo(X, Y); g.stroke() }
  }
  v.parts = keep.length > 600 ? keep.slice(-600) : keep;
  g.globalAlpha = 1;
}
// ---------------------------------------------------------------------------------------------
// Minimappa, HUD, scritte e conclusione
// ---------------------------------------------------------------------------------------------
function minimap(v, s, owner) {
  let c = v.stage.querySelector('#rc-map'); if (!c) return;
  if (!v.follow) { if (c.style.display !== 'none') c.style.display = 'none'; return }
  c.style.display = 'block'; let A = v.A, W = v.w < 560 ? 100 : 132, Hm = Math.round(W * A.h / A.w), dpr = v.dpr;
  if (c.width !== W * dpr) { c.width = W * dpr; c.height = Hm * dpr; c.style.width = W + 'px'; c.style.height = Hm + 'px' }
  let g = c.getContext('2d'), k = W / A.w; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hm);
  g.fillStyle = 'rgba(255,230,170,.18)'; g.fillRect(0, 0, W, Hm); g.fillStyle = 'rgba(255,255,255,.35)';
  for (let o of A.obs) { if (o.t === 'box') g.fillRect(o.x * k, o.y * k, o.w * k, o.h * k); else { g.beginPath(); g.arc(o.x * k, o.y * k, o.r * k, 0, TAU); g.fill() } }
  for (let h of s.hz) if (s.tick < h.hit) { g.strokeStyle = '#ff4a4a'; g.lineWidth = 1.5; g.beginPath(); g.arc(h.x * k, h.y * k, HZ_R * k, 0, TAU); g.stroke() }
  if (!owner) { g.fillStyle = '#ffd84a'; g.font = '11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('👑', s.crown.x * k, s.crown.y * k) }
  for (let p of s.players) { let d = v.disp.get(p.id), own = owner && p.id === owner.id; g.fillStyle = own ? '#ffd84a' : v.imgs[p.id].color; g.beginPath(); g.arc(d.x * k, d.y * k, own ? 4.5 + Math.sin(v.time * 8) : 3.2, 0, TAU); g.fill(); if (p.id === v.ctx.uid) { g.strokeStyle = '#7ff3ff'; g.lineWidth = 2; g.stroke() } }
}
function avatar(v, id) { let a = v.imgs[id]; return `<span class="rc-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
const secs = ticks => (ticks * DT / 1000).toFixed(1).replace('.', ',');
function hud(v, s, me, owner, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.rc-wrap')?.querySelector(sel);
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let name = id => r.players[id]?.name || 'Concorrente', started = now >= m.startsAt, gold = started && s.tick >= GOLD_FROM && !s.end;
  let el = Math.max(0, m.deadline - Math.max(m.startsAt, Math.min(now, m.deadline))); if (s.end) el = Math.max(0, CROWN_MS - s.end * DT);
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  set('#rc-clock', mm); set('#rc-mclock', mm); set('#rc-mine', secs(me?.score || 0)); set('#rc-steals', me?.steals || 0);
  let goldEl = q('#rc-gold'); if (goldEl) goldEl.style.display = gold ? 'block' : 'none';
  let hc = q('#rc-holder'), fuse = q('#rc-fuse'), fi = q('#rc-fuse-i'), winner = s.end ? (s.winner ? s.players.find(p => p.id === s.winner) : rowsOf(s)[0] && s.players.find(p => p.id === rowsOf(s)[0].id)) : null, key;
  if (winner) key = 'w' + winner.id; else if (owner && started) key = 'o' + owner.id; else key = started ? 'f' : 'p';
  if (hc.dataset.k !== key) {
    hc.dataset.k = key;
    hc.className = 'rc-holder' + (owner && !winner ? (owner.id === v.ctx.uid ? ' me' : '') : ' calm');
    let who = winner || (owner && started ? owner : null);
    q('#rc-hav').outerHTML = who ? avatar(v, who.id).replace('class="rc-av"', 'class="rc-av" id="rc-hav"') : '<span class="rc-av" id="rc-hav">👑</span>';
    set('#rc-hlabel', winner ? '🏆 LUNGA VITA AL RE' : owner && started ? (owner.id === v.ctx.uid ? '👑 IL RE SEI TU!' : '👑 IL RE È') : started ? '💫 CORONA A TERRA' : 'PREPARATI');
    set('#rc-hname', winner ? name(winner.id) : owner && started ? name(owner.id) : started ? 'Corri a prenderla!' : 'La corona è sul piedistallo');
  }
  let who = winner || owner, frac = who && started ? clamp(who.score / CROWN_GOAL, 0, 1) : 0;
  fi.style.width = (frac * 100).toFixed(1) + '%'; fuse.classList.toggle('hot', gold); fuse.title = who ? secs(who.score) + ' / ' + secs(CROWN_GOAL) + ' s' : '';
  let stt = q('#rc-status'), txt = '', cls = '';
  if (started && !s.end) {
    let t = s.tick;
    if (!playing(v)) { txt = '👀 Guardi la sfida'; cls = 'out' }
    else if (me && t < me.frozenUntil) { txt = '❄️ Congelato!'; cls = 'out' }
    else if (owner?.id === v.ctx.uid) { txt = t < s.immuneUntil ? '✨ Intoccabile · ' + secs(s.immuneUntil - t) + ' s' : t < me.shieldUntil ? '🛡️ Scudo attivo · scappa!' : '👑 SCAPPA! Tieni la corona'; cls = t < s.immuneUntil || t < me.shieldUntil ? 'run' : 'hot' }
    else if (owner) { txt = (t < s.immuneUntil || t < owner.shieldUntil ? '⏳ ' : '🏃 ') + 'Ruba la corona a ' + name(owner.id) + '!'; cls = 'run' }
    else { txt = t < s.crown.readyAt ? '💫 La corona sta cadendo…' : '👑 Corri a prendere la corona!'; cls = 'hot' }
  }
  if (stt.textContent !== txt) stt.textContent = txt; stt.className = 'rc-status ' + cls; stt.style.display = txt ? 'block' : 'none';
  let pw = [];
  if (me && started) {
    let t = s.tick;
    if (t < me.turboUntil) pw.push(['⚡', 'Turbo ' + secs(me.turboUntil - t) + ' s', CROWN_ITEMS.turbo.ink]);
    if (t < me.shieldUntil) pw.push(['🛡️', 'Scudo ' + secs(me.shieldUntil - t) + ' s', CROWN_ITEMS.shield.ink]);
    if (t < me.magnetUntil) pw.push(['🧲', 'Calamita ' + secs(me.magnetUntil - t) + ' s', CROWN_ITEMS.magnet.ink]);
    if (t < me.frozenUntil) pw.push(['❄️', 'Congelato ' + secs(me.frozenUntil - t) + ' s', CROWN_ITEMS.freeze.ink]);
    if (gold) pw.push(['✨', 'Corona d\'oro ×2', '#ffd84a']);
  }
  let ph = pw.map(([i, tx, ink]) => `<div style="--ink:${ink}"><span>${i}</span>${tx}</div>`).join(''), pe = q('#rc-powers'); if (pe.dataset.h !== ph) { pe.dataset.h = ph; pe.innerHTML = ph }
  let db = q('#rc-dash'); if (db && me) { let cd = clamp((me.cd - s.tick) / DASH_CD, 0, 1); db.style.setProperty('--p', (1 - cd).toFixed(2)); db.classList.toggle('wait', cd > 0) }
  let intro = q('#rc-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 300; intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#rc-count'), left = m.startsAt - now, n = left > 0 && left <= 3300 ? Math.ceil(left / 1100) : left <= 0 && left > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
  let box = q('#rc-ranks');
  if (box) {
    let rows = rowsOf(s), html = rows.map((x, i) => { let hot = owner && x.id === owner.id; return `<div class="rc-rank ${x.id === v.ctx.uid ? 'me' : ''} ${hot ? 'hot' : ''}" style="--ink:${v.imgs[x.id].color}"><span>${hot ? '👑' : i + 1 + '°'}</span>${avatar(v, x.id)}<b>${esc(name(x.id))}${x.id === v.ctx.uid ? ' (tu)' : ''}</b><em>${secs(x.score)} s · ${x.steals} furti</em><i><u style="width:${(x.score / CROWN_GOAL * 100).toFixed(0)}%"></u></i></div>` }).join('');
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html }
  }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#rc-banner'); b.className = 'rc-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · RUBA CORONA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '👑 ' : ''}${fmtS(x.time)} di regno · ${x.steals} furti</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
