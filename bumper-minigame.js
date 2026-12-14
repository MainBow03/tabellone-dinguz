// Star Party · Palloncini-scontro
// Piccole auto da autoscontro in un garage compatto visto dall'alto. Ogni concorrente ha un colore e lo stesso
// numero di palloncini di quel colore sparsi per l'arena: vince chi li scoppia tutti per primo. I palloncini
// degli altri si possono spingere via (anche per ostacolare), e un urto forte manda l'avversario in testacoda.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo: ciascuno simula la stessa partita
// dai comandi di tutti (solo + - * / sqrt floor, niente Math.random). I comandi viaggiano come quelli di Ruba Corona
// (campi crownKey / crownInputs, azione crownInput, stream Realtime 'crown'), quindi le regole Firebase non cambiano.
export const BUMPER_MS = 90000;
export const BUMPER_DT = 50;
const DT = BUMPER_DT, TICKS = BUMPER_MS / DT, H = DT / 1000;
const TOUR = 6500, GRACE = 4000, END_SHOW = 2800;
const R = .56, BR = .46, SPEED = 5.4, ACCEL = 15, GRIP = .78, DRAG = .975, TURN = .2;
const BOOST_T = 12, BOOST_CD = 60, BOOST_K = 1.65, SPIN_T = 15, SPIN_V = 4.2;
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
const TC = dcos(TURN), TS = dsin(TURN), SC = dcos(.55), SS = dsin(.55);

// Comando: bit 0-4 direzione (0 = nessuna, 1..24), 32 = TURBO, 64 = pad poco inclinato (va piano).
const DIRS = Array.from({ length: 24 }, (_, i) => [dcos(i * TAU / 24), dsin(i * TAU / 24)]);
export const bumperValidMask = m => Number.isInteger(m) && m >= 0 && m <= 127 && (m & 31) <= 24;
export function bumperMaskFor(x, y, boost) {
  let l = Math.sqrt(x * x + y * y), m = 0;
  if (l > .18) { let a = Math.atan2(y, x); m = ((Math.round(a / TAU * 24) % 24) + 24) % 24 + 1; if (l < .55) m |= 64 }
  return m | (boost ? 32 : 0);
}

// Colori vivaci e ben distinguibili: uno per concorrente, uguale per kart e palloncini.
export const BUMPER_COLORS = [
  { ink: '#ff3048', name: 'ROSSO' }, { ink: '#2f86ff', name: 'BLU' }, { ink: '#22cf62', name: 'VERDE' }, { ink: '#ffcc1a', name: 'GIALLO' },
  { ink: '#a456ff', name: 'VIOLA' }, { ink: '#ff8a14', name: 'ARANCIONE' }, { ink: '#ff4fc3', name: 'ROSA' }, { ink: '#16dcdc', name: 'AZZURRO' }
];

// ---------------------------------------------------------------------------------------------
// Arene: garage compatti, tre disposizioni di ostacoli, due ambientazioni.
// ---------------------------------------------------------------------------------------------
export const ARENAS = [
  { id: 'neon', name: 'Garage Neon', icon: '🌃', sub: 'pista notturna tra luci al neon' },
  { id: 'sole', name: 'Officina del Sole', icon: '🔧', sub: 'officina assolata tra pneumatici e attrezzi' }
];
const LAYOUTS = ['Pila centrale', 'Due pilastri', 'Quattro pile'];
const arenas = new Map();
function free(A, x, y, rad) {
  if (x < rad || y < rad || x > A.w - rad || y > A.h - rad) return false;
  for (let o of A.obs) { let dx = x - o.x, dy = y - o.y, rr = o.r + rad; if (dx * dx + dy * dy < rr * rr) return false }
  return true;
}
function ballCount(n) { return n <= 4 ? 12 : n <= 6 ? 10 : 9 }
const ACTIVE = 1, SPAWN_T = 10;
export function bumperSpot(A, j, o) { let q = A.seq[j], b = q.a + o * TAU / A.n; return { x: A.cx + dcos(b) * (A.cx - 1.3) * q.rr, y: A.cy + dsin(b) * (A.cy - 1.3) * q.rr, ph: q.ph + o } }
export function bumperArena(key, n, kind, layout) {
  let id = key + '|' + n + '|' + kind + '|' + layout; if (arenas.has(id)) return arenas.get(id);
  let seed = hash(id), w = 16 + Math.floor(n * 1.6), h = 11 + Math.floor(n * 1.1), cx = w / 2, cy = h / 2;
  let A = { id, kind, layout, theme: ARENAS[kind].id, w, h, cx, cy, n, obs: [], spawns: [], seq: [], K: ballCount(n) };
  if (layout === 0) A.obs.push({ x: cx, y: cy, r: 1.15, hgt: 1.1, kind: 'tires' });
  else if (layout === 1) for (let s of [-1, 1]) A.obs.push({ x: cx + s * w * .2, y: cy, r: .72, hgt: 1.9, kind: 'pillar' });
  else for (let sx of [-1, 1]) for (let sy of [-1, 1]) A.obs.push({ x: cx + sx * w * .21, y: cy + sy * h * .2, r: .6, hgt: .9, kind: 'tires' });
  A.obs.forEach((o, i) => o.i = i);
  let off = roll(seed, 3) * TAU;
  for (let i = 0; i < n; i++) { let a = off + i * TAU / n; A.spawns.push({ x: cx + dcos(a) * (cx - 1.7), y: cy + dsin(a) * (cy - 1.6), a }) }
  // Palloncini: ne sono in campo due per colore alla volta; quando ne scoppi uno, il prossimo spunta dall'altra parte
  // dell'arena. La sequenza di posizioni è la stessa per tutti (ruotata attorno al centro), così nessuno è avvantaggiato.
  let K = A.K, ang = roll(seed, 5) * TAU, tries = 0;
  while (A.seq.length < K + ACTIVE && tries++ < 2000) {
    let a = A.seq.length < ACTIVE ? off + (A.seq.length ? PI * .9 : PI * .35) + (roll(seed, tries, 1) - .5) * .6 : ang + PI + (roll(seed, tries, 1) - .5) * 1.6 + (tries > 600 ? roll(seed, tries, 4) * TAU : 0);
    let rr = .3 + roll(seed, tries, 2) * .62, ok = true;
    for (let i = 0; i < n && ok; i++) {
      let b = a + i * TAU / n, x = cx + dcos(b) * (cx - 1.3) * rr, y = cy + dsin(b) * (cy - 1.3) * rr;
      if (!free(A, x, y, BR + .5)) ok = false;
      for (let sp of A.spawns) if (A.seq.length < ACTIVE && len2(sp.x - x, sp.y - y) < 2.4) ok = false;
    }
    if (!ok) continue;
    let prev = A.seq.at(-1), last2 = A.seq.at(-2);
    if (prev && A.seq.length >= ACTIVE && rr * prev.rr > .2 && dcos(a - prev.a) > .2 && tries < 1500) continue; // lontano dal precedente
    if (last2 && A.seq.length >= ACTIVE && dcos(a - last2.a) > .85 && absN(rr - last2.rr) < .2 && tries < 1500) continue;
    A.seq.push({ a, rr, ph: roll(seed, tries, 7) * TAU }); ang = a;
  }
  while (A.seq.length < K + ACTIVE) A.seq.push({ ...A.seq[A.seq.length % Math.max(1, A.seq.length)] });
  // Rete per le CPU (celle da 1) per aggirare gli ostacoli.
  A.gw = w; A.gh = h; A.walk = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) A.walk[y * w + x] = free(A, x + .5, y + .5, R + .05) ? 1 : 0;
  A.fields = new Map();
  if (arenas.size > 12) arenas.clear(); arenas.set(id, A); return A;
}
function cellOf(A, x, y) { let cx = clampN(Math.floor(x), 0, A.gw - 1), cy = clampN(Math.floor(y), 0, A.gh - 1), i = cy * A.gw + cx; if (A.walk[i]) return i; let best = -1, bd = 1e9; for (let j = 0; j < A.walk.length; j++) if (A.walk[j]) { let dx = j % A.gw + .5 - x, dy = Math.floor(j / A.gw) + .5 - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j } } return best }
function field(A, target) {
  if (A.fields.has(target)) return A.fields.get(target);
  let d = new Int16Array(A.gw * A.gh).fill(-1), q = new Int32Array(d.length), head = 0, tail = 0;
  if (target >= 0) { d[target] = 0; q[tail++] = target }
  while (head < tail) { let a = q[head++], x = a % A.gw; for (let b of [x > 0 ? a - 1 : -1, x < A.gw - 1 ? a + 1 : -1, a - A.gw, a + A.gw]) if (b >= 0 && b < d.length && A.walk[b] && d[b] < 0) { d[b] = d[a] + 1; q[tail++] = b } }
  if (A.fields.size > 400) A.fields.clear(); A.fields.set(target, d); return d;
}
function sight(A, x0, y0, x1, y1) { let d = len2(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / .4)); for (let i = 1; i < n; i++) { let k = i / n; if (!free(A, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, R * .9)) return false } return true }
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
function ids(r) { return r.mini.bumperIds || r.order }
function arenaOf(r) { let m = r.mini; return bumperArena(m.crownKey || 'x', ids(r).length, m.bumperArena || 0, m.bumperLayout || 0) }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.4 + roll(hash(String(id)), 5) * .5), 0, 1) }
function initial(r) {
  let A = arenaOf(r), list = ids(r), seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, seed, end: 0, done: 0, pops: [], spins: [] };
  s.players = list.map((id, i) => { let sp = A.spawns[i], hx = A.cx - sp.x, hy = A.cy - sp.y, l = len2(hx, hy) || 1; return { id, i, x: sp.x, y: sp.y, vx: 0, vy: 0, hx: hx / l, hy: hy / l, popped: 0, finAt: 0, place: 0, lastPop: 0, spinUntil: 0, spinDir: 1, boostUntil: 0, cd: 0, mask: 0, prev: 0, last: 0, hits: 0, spun: 0, bump: 0, goal: -1, goalAt: 0, skill: skillOf(r, id) } });
  s.balloons = []; s.bseq = 0;
  for (let j = 0; j < ACTIVE; j++) for (let p of s.players) addBalloon(A, s, p, j, 0);
  for (let p of s.players) p.nextJ = ACTIVE;
  return s;
}
function addBalloon(A, s, p, j, t) { let q = bumperSpot(A, j, p.i); s.balloons.push({ i: s.bseq++, o: p.i, j, ax: q.x, ay: q.y, ph: q.ph, x: q.x, y: q.y, vx: 0, vy: 0, at: t, popAt: 0 }) }
function anchorAt(b, t) { return [b.ax + dcos(t * .045 + b.ph) * .32, b.ay + dsin(t * .06 + b.ph * 1.3) * .24] }
function cpuCmd(r, s, A, p, t) {
  let sk = p.skill, out = { dx: 0, dy: 0, boost: false, k: 1 };
  if (roll(s.seed ^ hash(p.id), Math.floor(t / 30), 3) < .04 + (1 - sk) * .16) out.k = .6;
  // Palloncino proprio più vicino (lungo il percorso), con un po' di indecisione per le CPU meno brave.
  let gb = p.goal >= 0 ? s.balloons.find(b => b.i === p.goal) : null;
  if (t >= p.goalAt || !gb || gb.popAt) {
    let F = field(A, cellOf(A, p.x, p.y)), best = -1, bs = 1e9;
    for (let b of s.balloons) {
      if (b.o !== p.i || b.popAt || b.at > t + 6) continue;
      let d = F[cellOf(A, b.x, b.y)]; d = d < 0 ? 99 : d; d += roll(s.seed ^ hash(p.id), b.i, Math.floor(t / 60)) * (1 - sk) * 4;
      if (d < bs) { bs = d; best = b.i }
    }
    p.goal = best; p.goalAt = t + 16 + Math.floor((1 - sk) * 16);
  }
  let b = s.balloons.find(q => q.i === p.goal);
  if (!b || b.popAt) return out;
  let [dx, dy] = steer(A, p, b.x, b.y); out.dx = dx; out.dy = dy;
  let d = len2(b.x - p.x, b.y - p.y), dot = p.hx * dx + p.hy * dy;
  // Avversario proprio davanti? Una botta col turbo lo manda in testacoda.
  if (t >= p.cd) {
    for (let q of s.players) {
      if (q === p || q.finAt || t < q.spinUntil) continue;
      let ex = q.x - p.x, ey = q.y - p.y, e = len2(ex, ey); if (e > 2.6 || e < .5) continue;
      if ((p.hx * ex + p.hy * ey) / e > .82 && roll(s.seed ^ hash(p.id), t, 9) < .05 + sk * .25) { out.boost = true; break }
    }
    if (!out.boost && d > 6 && dot > .9 && roll(s.seed ^ hash(p.id), t, 11) < .02 + sk * .06) out.boost = true;
  }
  if (d < 1.6 && dot < .3) out.k = .55; // curva stretta vicino al palloncino: rallenta
  return out;
}
function bounceWalls(A, p, rad, e) {
  if (p.x < rad) { p.x = rad; if (p.vx < 0) { p.vx = -p.vx * e; p.wall = 1 } }
  if (p.x > A.w - rad) { p.x = A.w - rad; if (p.vx > 0) { p.vx = -p.vx * e; p.wall = 1 } }
  if (p.y < rad) { p.y = rad; if (p.vy < 0) { p.vy = -p.vy * e; p.wall = 1 } }
  if (p.y > A.h - rad) { p.y = A.h - rad; if (p.vy > 0) { p.vy = -p.vy * e; p.wall = 1 } }
  for (let o of A.obs) {
    let dx = p.x - o.x, dy = p.y - o.y, d2 = dx * dx + dy * dy, rr = o.r + rad; if (d2 >= rr * rr) continue;
    let d = Math.sqrt(d2), nx = 1, ny = 0; if (d > 1e-6) { nx = dx / d; ny = dy / d }
    p.x = o.x + nx * rr; p.y = o.y + ny * rr;
    let vn = p.vx * nx + p.vy * ny; if (vn < 0) { p.vx -= (1 + e) * vn * nx; p.vy -= (1 + e) * vn * ny; p.wall = 1 }
  }
}
function finish(s, p, t, n) {
  p.finAt = t; s.done++; p.place = s.done; p.vx = p.vy = 0;
  if (s.done >= Math.max(1, n - 1)) s.end = t;
}
function step(r, s, A, maps) {
  if (s.end) return;
  let t = ++s.tick, live = s.players.filter(p => !p.finAt), n = s.players.length;
  for (let p of live) {
    p.bump = p.wall = 0;
    let cmd = maps.get(p.id)?.get(t);
    if (cmd !== undefined) { p.mask = cmd; p.last = t }
    let dx = 0, dy = 0, boost = false, k = 1, cpu = cpuAt(r, p.id, t);
    if (cpu) { let c = cpuCmd(r, s, A, p, t); dx = c.dx; dy = c.dy; boost = c.boost; k = c.k }
    else {
      if (t - p.last > 40) p.mask = 0;
      let dir = p.mask & 31; if (dir) { dx = DIRS[dir - 1][0]; dy = DIRS[dir - 1][1]; if (p.mask & 64) k = .55 }
      boost = !!(p.mask & 32) && !(p.prev & 32);
    }
    p.prev = cpu ? 0 : p.mask;
    if (t < p.spinUntil) { // testacoda: il kart gira su sé stesso e scivola
      let c = SC, sn = SS * p.spinDir, hx = p.hx * c - p.hy * sn, hy = p.hx * sn + p.hy * c, l = len2(hx, hy) || 1; p.hx = hx / l; p.hy = hy / l;
      p.vx *= .93; p.vy *= .93; continue;
    }
    if (boost && t >= p.cd) { p.boostUntil = t + BOOST_T; p.cd = t + BOOST_CD; p.boostAt = t }
    let boosting = t < p.boostUntil, thrust = 0;
    if (dx || dy) {
      // sterzo: il muso ruota verso la direzione del pad
      let dot = p.hx * dx + p.hy * dy, cr = p.hx * dy - p.hy * dx;
      if (dot >= TC) { p.hx = dx; p.hy = dy }
      else { let sn = cr >= 0 ? TS : -TS, hx = p.hx * TC - p.hy * sn, hy = p.hx * sn + p.hy * TC, l = len2(hx, hy) || 1; p.hx = hx / l; p.hy = hy / l }
      let d2 = p.hx * dx + p.hy * dy; thrust = k * (d2 > .2 ? d2 : .2);
    }
    if (boosting) thrust = BOOST_K;
    let max = SPEED * (boosting ? BOOST_K : 1);
    p.vx += p.hx * ACCEL * thrust * H; p.vy += p.hy * ACCEL * thrust * H;
    // aderenza: la componente laterale si smorza (un po' di derapata), quella in avanti ha attrito
    let fw = p.vx * p.hx + p.vy * p.hy, sd = -p.vx * p.hy + p.vy * p.hx;
    fw *= thrust ? DRAG : .92; sd *= GRIP;
    p.vx = p.hx * fw - p.hy * sd; p.vy = p.hy * fw + p.hx * sd;
    let sp = len2(p.vx, p.vy), cap = Math.max(max, sp * .97); if (sp > cap) { p.vx *= cap / sp; p.vy *= cap / sp }
    if (sp > max && !boosting) { let kk = max / sp + (1 - max / sp) * .9; p.vx *= kk; p.vy *= kk }
  }
  // Movimento in due sotto-passi con urti tra kart (paraurti molto elastici)
  for (let sub = 0; sub < 2; sub++) {
    for (let p of live) { let vx = clampN(p.vx, -14, 14), vy = clampN(p.vy, -14, 14); p.x += vx * H / 2; p.y += vy * H / 2; bounceWalls(A, p, R, .75) }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      let a = live[i], b = live[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rr = 2 * R;
      if (d2 >= rr * rr) continue;
      let d = Math.sqrt(d2), nx = 1, ny = 0; if (d > 1e-6) { nx = dx / d; ny = dy / d }
      let pen = rr - d; a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
      let va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny, rel = va - vb;
      if (rel <= 0) continue;
      let imp = 1.9 * rel / 2; a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
      a.bump = b.bump = rel;
      if (rel > SPIN_V) {
        // chi spingeva di più lungo la linea d'urto è l'attaccante: l'altro va in testacoda
        let atk = va > -vb ? a : b, vic = atk === a ? b : a;
        if (t >= vic.spinUntil && t >= (vic.spinSafe || 0)) {
          vic.spinUntil = t + SPIN_T + Math.floor(clampN(rel - SPIN_V, 0, 6)); vic.spinSafe = vic.spinUntil + 20; vic.spinDir = (vic.hx * ny - vic.hy * nx) >= 0 ? 1 : -1;
          vic.boostUntil = t; vic.spun++; atk.hits++; s.spins.push({ t, a: atk.id, v: vic.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); if (s.spins.length > 30) s.spins.shift();
        }
      }
    }
    for (let p of live) bounceWalls(A, p, R, .75);
  }
  // Palloncini: tornano piano verso il loro punto (che ondeggia), si spingono tra loro e contro i kart
  let alive = s.balloons.filter(b => !b.popAt && t >= b.at);
  for (let b of alive) {
    let [ax, ay] = anchorAt(b, t);
    b.vx += ((ax - b.x) * 3.2 - b.vx * 1.6) * H; b.vy += ((ay - b.y) * 3.2 - b.vy * 1.6) * H;
    b.x += b.vx * H; b.y += b.vy * H; bounceWalls(A, b, BR, .6);
  }
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    let a = alive[i], b = alive[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rr = 2 * BR;
    if (d2 >= rr * rr) continue; let d = Math.sqrt(d2), nx = 1, ny = 0; if (d > 1e-6) { nx = dx / d; ny = dy / d }
    let pen = (rr - d) / 2; a.x -= nx * pen; a.y -= ny * pen; b.x += nx * pen; b.y += ny * pen;
  }
  for (let p of live) {
    for (let b of alive) {
      if (b.popAt) continue;
      let dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy, rr = R + BR; if (d2 >= rr * rr) continue;
      if (b.o === p.i) { // il tuo colore: POP!
        b.popAt = t; p.popped++; p.lastPop = t; s.pops.push({ t, i: b.i, id: p.id, x: b.x, y: b.y }); if (s.pops.length > 40) s.pops.shift();
        if (p.popped >= A.K) { finish(s, p, t, n); break }
        if (p.goal === b.i) p.goal = -1;
        if (p.nextJ < A.K) addBalloon(A, s, p, p.nextJ++, t + SPAWN_T);
        continue;
      }
      // palloncino altrui: rimbalza via leggero, il kart quasi non rallenta
      let d = Math.sqrt(d2), nx = 1, ny = 0; if (d > 1e-6) { nx = dx / d; ny = dy / d }
      b.x = p.x + nx * rr; b.y = p.y + ny * rr;
      let vn = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny; if (vn > 0) { b.vx += nx * vn * 1.5; b.vy += ny * vn * 1.5; p.vx -= nx * vn * .06; p.vy -= ny * vn * .06 }
      bounceWalls(A, b, BR, .6);
    }
    if (s.end) break;
  }
  if (s.balloons.length > 3 * n * ACTIVE) s.balloons = s.balloons.filter(b => !b.popAt || t - b.popAt < 40);
  if (!s.end && t >= TICKS) s.end = t;
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function bumperSim(r, now, extraId = '', extra = []) {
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
export function bumperClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e TNT Tag)
// ---------------------------------------------------------------------------------------------
export function bumperStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.bumperIds = r.order.slice();
  let h = (hash(m.crownKey) ^ m.seed) >>> 0;
  m.bumperArena = h % ARENAS.length; m.bumperLayout = Math.floor(h / 7) % LAYOUTS.length;
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + BUMPER_MS;
  m.crownInputs = Object.fromEntries(r.order.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function bumperInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'bumper' && m.stage === 'crownPlay' && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && bumperValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s, K) {
  return [...s.players].sort((a, b) => (a.finAt ? 0 : 1) - (b.finAt ? 0 : 1) || (a.finAt && b.finAt ? a.finAt - b.finAt : 0) || b.popped - a.popped || (a.lastPop || 1e9) - (b.lastPop || 1e9) || a.i - b.i)
    .map((p, i) => ({ id: p.id, score: p.popped, of: K, arrived: !!p.finAt, time: (p.finAt || p.lastPop) * DT, spins: p.hits, spun: p.spun, place: i + 1 }));
}
export function bumperRows(r, now) { let m = r.mini; return rowsOf(bumperSim(r, Math.min(now, m.deadline)), arenaOf(r).K) }
export function bumperComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'bumper' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = bumperSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __bumperTest = { initial, step, arenaOf, bumperArena, cpuCmd, rowsOf, TICKS, DT, R, BR, ACTIVE };

// =============================================================================================
// Vista (canvas 2D): garage visto dall'alto con un filo di prospettiva, kart colorati con i PNG dei
// personaggi al volante e palloncini lucidi del colore di ciascun concorrente.
// =============================================================================================
const TILT = .8, HK = .8, M = 3.2, PPU = 32, CHAR_H = 1.35;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtS = ms => (Math.max(0, ms) / 1000).toFixed(1) + ' s';
const rnd = (() => { let z = 11; return () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296 } })();
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const THEME = {
  neon: { bg: '#0d0b22', ink: '#7ff3ff', rail: ['#ff3fa4', '#2ad8ff'], label: 'GARAGE NEON' },
  sole: { bg: '#3a2414', ink: '#ffd36a', rail: ['#ff4a32', '#fff4e6'], label: 'OFFICINA DEL SOLE' }
};
let view = null;

const css = `
.bb-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.bb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.bb-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.2rem);line-height:1;font-weight:1000;font-style:italic;background:linear-gradient(180deg,#fff,#ffe14a 40%,#ff4fa3);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #3a0c4a)}
.bb-head p{margin:4px 0 0;opacity:.9;font-size:.9rem}.bb-head p b{color:#ffe14a}
.bb-clock{text-align:right;background:linear-gradient(180deg,#2a1450e6,#140a2ae6);border:1px solid #c58bff88;border-radius:16px;padding:6px 14px}
.bb-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.bb-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffe14a}
.bb-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:#0d0b22;border:3px solid #ffe14a;box-shadow:0 0 0 5px #3a1450,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.bb-stage canvas.bb-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.bb-top{position:absolute;left:8px;right:8px;top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none;z-index:4}
.bb-chip{display:flex;align-items:center;gap:5px;padding:3px 10px 3px 3px;border-radius:999px;background:var(--ink);border:2px solid #fff;box-shadow:0 3px 0 #0005,0 4px 12px #0006;color:#fff;font-weight:1000;text-shadow:0 1px 2px #0009;font-size:.95rem;font-variant-numeric:tabular-nums;transition:transform .2s}
.bb-chip.me{outline:3px solid #fff;outline-offset:2px;transform:scale(1.08)}
.bb-chip.done{filter:saturate(.8);background:linear-gradient(180deg,#fff7c2,var(--ink))}
.bb-chip .bb-av{width:28px;height:28px}
.bb-chip i{font-style:normal;font-size:1.05rem}
.bb-av{flex:none;width:34px;height:34px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:1rem}
.bb-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.bb-timer{position:absolute;right:10px;bottom:10px;z-index:4;pointer-events:none;padding:4px 11px;border-radius:12px;background:#0d0b22c8;border:1px solid #ffffff40;font:900 1rem ui-monospace,Menlo,monospace;color:#ffe14a}
.bb-timer.hot{color:#fff;background:#d8203ad0;animation:bb-pulse .5s infinite alternate}
@keyframes bb-pulse{to{transform:scale(1.08)}}
.bb-count{position:absolute;inset:0;z-index:6;display:none;place-items:center;pointer-events:none}
.bb-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;font-style:italic;color:#fff;-webkit-text-stroke:4px #3a0c4a;text-shadow:0 8px 0 #3a0c4a,0 0 40px #ff4fa3;animation:bb-beat .9s ease both}
.bb-count span.go{color:#ffe14a}
@keyframes bb-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.bb-banner{position:absolute;left:50%;top:clamp(120px,22%,200px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fff,#ffe9a8);color:#3a0c4a;box-shadow:0 10px 30px #0008;animation:bb-pop .35s cubic-bezier(.2,1.5,.4,1)}
.bb-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.bb-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.bb-banner.spin{background:linear-gradient(180deg,#ffe6f2,#ff8fc4);color:#4a0a2a}
@keyframes bb-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.bb-intro{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:6;width:min(470px,90%);padding:16px 18px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2a1450f2,#0d0b22f2);border:3px solid var(--ink,#ffe14a);box-shadow:0 18px 50px #000a;pointer-events:none;display:none}
.bb-intro small{letter-spacing:.2em;font-weight:900;color:#ffe14a;font-size:.65rem}
.bb-intro h2{margin:4px 0 2px;font-size:clamp(1.7rem,6vw,2.6rem);font-weight:1000;font-style:italic;color:#fff;text-shadow:0 3px 0 #3a0c4a}
.bb-intro p{margin:6px 0 0;font-size:.88rem;line-height:1.35}.bb-intro p b{color:#ffe14a}
.bb-intro .bb-mine{display:inline-flex;align-items:center;gap:8px;margin:8px 0 2px;padding:6px 16px;border-radius:999px;background:var(--ink);border:2px solid #fff;font-weight:1000;font-size:1.1rem;text-shadow:0 1px 2px #0009}
.bb-intro .bb-arena{display:inline-block;margin-top:4px;padding:3px 12px;border-radius:999px;background:#ffffff18;font-weight:900;font-size:.82rem}
.bb-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:148px;height:148px;border-radius:50%;background:radial-gradient(circle,#ffffff22 0 28%,#14083099 70%);border:2px solid #ffffff70;box-shadow:0 6px 18px #0007;touch-action:none}
.bb-stick{position:absolute;left:50%;top:50%;width:60px;height:60px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#ffd0f0) 55%,#3a0c4a);box-shadow:0 4px 12px #0008;pointer-events:none}
.bb-boost{position:absolute;z-index:7;right:16px;bottom:52px;width:112px;height:112px;border-radius:50%!important;border:0;padding:0;display:grid;place-items:center;color:#fff;font-weight:1000;font-size:.95rem;text-shadow:0 2px 2px #0008;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;background:conic-gradient(#ffe14a calc(var(--p,1)*1turn),#ffffff40 0);box-shadow:0 6px 0 #3a0c4a,0 10px 24px #0008}
.bb-boost:before{content:'';position:absolute;inset:8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffd0f0,#ff4fa3 60%,#a01a6a);border:2px solid #ffe6f4}
.bb-boost b{position:relative;z-index:1;line-height:1.05}.bb-boost small{display:block;font-size:.55rem;opacity:.85}
.bb-boost.wait:before{filter:grayscale(.7) brightness(.75)}
.bb-boost:active{transform:translateY(3px)}
.bb-help{position:absolute;z-index:4;left:50%;bottom:12px;transform:translateX(-50%);margin:0;padding:4px 12px;border-radius:10px;background:#0d0b22b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.bb-spect .bb-pad,.bb-spect .bb-boost,.bb-spect .bb-help{display:none}
.bb-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.bb-pad{opacity:.45}.bb-boost{width:96px;height:96px;opacity:.85}}
@media(pointer:coarse){.bb-help{display:none}.bb-timer{left:50%;right:auto;transform:translateX(-50%)}}
@media(max-width:980px){.bb-head{display:none}.bb-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:560px){.bb-chip{font-size:.8rem;padding:2px 8px 2px 2px}.bb-chip .bb-av{width:22px;height:22px}.bb-pad{width:132px;height:132px;left:10px;bottom:12px}.bb-stick{width:54px;height:54px}.bb-boost{width:100px;height:100px;right:10px;bottom:46px}}
@media(max-height:520px) and (orientation:landscape){.bb-head{display:none}.bb-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}.bb-pad{width:120px;height:120px;left:12px;bottom:10px}.bb-boost{width:92px;height:92px;bottom:40px}.bb-intro{transform:translate(-50%,-50%) scale(.8)}.bb-chip{font-size:.78rem}.bb-chip .bb-av{width:22px;height:22px}}
`;

export function bumperDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? bumperSim(v.r, now, v.ctx.uid, v.pending) : bumperSim(v.r, now) }
function active(v) { let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.finAt && !v.sim?.end }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && active(v) }
function inkOf(i) { return BUMPER_COLORS[i % BUMPER_COLORS.length].ink }

export function bumperView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    bumperDispose();
    if (!document.getElementById('bb-style')) { let st = document.createElement('style'); st.id = 'bb-style'; st.textContent = css; document.head.append(st) }
    let A = arenaOf(r), AR = ARENAS[A.kind], list = ids(r), myI = list.indexOf(ctx.uid), mine = myI >= 0 ? BUMPER_COLORS[myI % 8] : null;
    ctx.app.innerHTML = `<section class="bb-wrap"><header class="bb-head"><div><small class="eyebrow">STAR PARTY · ${esc(AR.name.toUpperCase())}</small><h1>Palloncini-scontro!</h1><p>Scoppia tutti i palloncini <b>del tuo colore</b> prima degli altri · ${AR.icon} ${esc(AR.name)}</p></div><div class="bb-clock"><small>TEMPO</small><b id="bb-clock">00:00</b></div></header>
<div class="bb-stage" id="bb-stage"><canvas class="bb-cv" id="bb-cv"></canvas>
<div class="bb-top" id="bb-top"></div><div class="bb-timer" id="bb-timer">1:30</div>
<div class="bb-intro" id="bb-intro" style="--ink:${mine?.ink || '#ffe14a'}"><small>STAR PARTY · MINIGIOCO</small><h2>🎈 PALLONCINI-SCONTRO!</h2>${mine ? `<span class="bb-mine">🎈 Il tuo colore: ${mine.name}</span>` : ''}<p>Guida il tuo kart da autoscontro e <b>scoppia tutti i palloncini del tuo colore</b> (${A.K} a testa). Quelli degli altri rimbalzano via.</p><p>Vince chi finisce per primo! <b>TURBO</b> con SPAZIO: chi urti forte va in testacoda.</p><span class="bb-arena">${AR.icon} ${esc(AR.name)} · ${LAYOUTS[A.layout]}</span></div>
<div class="bb-count" id="bb-count"><span>3</span></div><div class="bb-banner" id="bb-banner"></div>
<div class="bb-pad" id="bb-pad" role="application" aria-label="Sterzo" style="--ink:${mine?.ink || '#ffd0f0'}"><div class="bb-stick" id="bb-stick"></div></div>
<button class="bb-boost" id="bb-boost" aria-label="Turbo"><b>TURBO<small>SPAZIO</small></b></button>
<p class="bb-help">WASD / frecce per guidare · SPAZIO turbo · scoppia i palloncini del tuo colore</p>
</div></section>`;
    let stage = ctx.app.querySelector('#bb-stage'), canvas = stage.querySelector('#bb-cv');
    let v = view = { key: m.crownKey, r, ctx, stage, canvas, g: canvas.getContext('2d'), A, theme: THEME[A.theme], imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, keys: new Set(), padX: 0, padY: 0, boostUntil: 0, raf: 0, lastFrame: 0, cam: null, disp: new Map(), bdisp: new Map(), fx: [], parts: [], popsSeen: 0, spinsSeen: 0, doneSeen: 0, count: -1, shake: 0, hudAt: 0, w: 0, h: 0, dpr: 1, bot: /bbbot/.test(location.hash), time: 0, recapShown: false, myI };
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask }
    list.forEach((id, i) => {
      let ch = ctx.roster?.[r.players[id]?.char], img = null;
      if (ch?.img) { img = new Image(); img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { if (ch.marbleImg && img.src !== ch.marbleImg) img.src = ch.marbleImg; else img.failed = true }; img.src = ch.img }
      v.imgs[id] = { img, icon: ch?.icon || '★', src: ch?.img || '', color: inkOf(i) };
    });
    buildFloor(v); buildSprites(v);
    if (!playing(v)) stage.classList.add('bb-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    bindPad(v, on);
    on(stage.querySelector('#bb-boost'), 'pointerdown', e => { e.preventDefault(); unlockAudio(v); pressBoost(v) }, { passive: false });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (KEYS[e.code] || e.code === 'Space') e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'KeyJ') && !e.repeat) pressBoost(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    on(stage, 'pointerdown', () => unlockAudio(v));
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) bumperDispose(); return }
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
function bindPad(v, on) {
  let pad = v.stage.querySelector('#bb-pad'), stick = v.stage.querySelector('#bb-stick'), pid = null;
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
function pressBoost(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && me.cd > curTick(v) + 1) { v.stage.querySelector('#bb-boost')?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); return }
  v.boostUntil = curTick(v) + 2; sfx(v, 'boost');
}
function sampleInput(v) {
  if (!racing(v)) return;
  let cur = curTick(v), k = v.keys, x = 0, y = 0;
  for (let c in KEYS) if (k.has(c)) { x += KEYS[c][0]; y += KEYS[c][1] }
  if (!x && !y) { x = v.padX; y = v.padY } else { let l = Math.hypot(x, y); if (l) { x /= l; y /= l } }
  if (v.rot) [x, y] = [-y, x]; // schermo ruotato: su = verso destra dell'arena
  let mask = bumperMaskFor(x, y, cur + 1 <= v.boostUntil);
  if (v.bot && v.sim) { // pilota automatico solo per i test (#bbbot)
    let me = v.sim.players.find(p => p.id === v.ctx.uid);
    if (me && !me.finAt) { let c = cpuCmd(v.r, v.sim, v.A, { ...me, skill: 1 }, v.sim.tick + 1); mask = bumperMaskFor(c.dx * c.k, c.dy * c.k, c.boost) }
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Palloncini-scontro: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico: scoppio, urto, turbo, traguardo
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
  let vol = sfxVolume() * k; if (!vol) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'pop') { noise('highpass', 2400, 900, .09, 1.1); noise('bandpass', 1400, 500, .16, .5, .01, 1.5); tone('triangle', 900, 1500, .12, .25, .05) }
  else if (kind === 'popOther') { noise('highpass', 2000, 900, .07, .45) }
  else if (kind === 'bump') { tone('sine', 170, 70, .18, .55); noise('lowpass', 900, 200, .12, .35) }
  else if (kind === 'boing') { tone('sine', 300, 120, .15, .18); tone('sine', 120, 260, .12, .12, .05) }
  else if (kind === 'spin') { tone('sawtooth', 700, 180, .5, .12); noise('bandpass', 3000, 600, .45, .2, 0, 2) }
  else if (kind === 'boost') { noise('bandpass', 500, 2600, .35, .35, 0, 1.4); tone('square', 220, 440, .25, .08) }
  else if (kind === 'finish') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .22, .3, i * .1)) }
}

// ---------------------------------------------------------------------------------------------
// Pavimento pre-disegnato e sprite
// ---------------------------------------------------------------------------------------------
function mkCanvas(w, h) { let c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
function radial(size, stops) { let c = mkCanvas(size, size), g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([k, col]) => gr.addColorStop(k, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size); return c }
function buildSprites(v) {
  v.spr = {
    glow: radial(64, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,240,220,.8)'], [1, 'rgba(255,220,200,0)']]),
    shadow: radial(64, [[0, 'rgba(0,0,0,.5)'], [.6, 'rgba(0,0,0,.28)'], [1, 'rgba(0,0,0,0)']]),
    spark: radial(64, [[0, 'rgba(255,255,255,1)'], [.3, 'rgba(255,230,120,.9)'], [1, 'rgba(255,120,40,0)']])
  };
}
function starPath(g, x, y, r1, r2, n = 5, rot = -HPI) { g.beginPath(); for (let i = 0; i < n * 2; i++) { let a = rot + i * PI / n, rr = i % 2 ? r2 : r1; i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) } g.closePath() }
function buildFloor(v) {
  let A = v.A, W = (A.w + 2 * M) * PPU, Hh = (A.h + 2 * M) * PPU, c = v.floorW = mkCanvas(W, Hh), g = c.getContext('2d'), neon = A.theme === 'neon';
  let seed = hash(A.id), R0 = (i, k = 0) => roll(seed, i, k);
  const X = x => (x + M) * PPU, Y = y => (y + M) * PPU, ax = X(0), ay = Y(0), aw = A.w * PPU, ah = A.h * PPU;
  // fuori dall'arena: pareti del garage / officina
  g.fillStyle = neon ? '#15112e' : '#5a3a22'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 90; i++) { g.fillStyle = neon ? ['#1c1740', '#100c26'][i % 2] : ['#6a4628', '#4a301c'][i % 2]; g.globalAlpha = .6; g.beginPath(); g.ellipse(R0(i, 1) * W, R0(i, 2) * Hh, 20 + R0(i, 3) * 60, 10 + R0(i, 4) * 30, R0(i, 5) * 3, 0, TAU); g.fill() }
  g.globalAlpha = 1;
  // strisce di sicurezza attorno alla pista
  let pad = PPU * .7; g.save(); g.beginPath(); g.rect(ax - pad * 1.6, ay - pad * 1.6, aw + pad * 3.2, ah + pad * 3.2); g.rect(ax, ay, aw, ah); g.clip('evenodd');
  g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, W, Hh); g.fillStyle = neon ? '#ffd23a' : '#ffcc22'; g.lineWidth = 1;
  for (let i = -Hh; i < W + Hh; i += 28) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 14, 0); g.lineTo(i + 14 + Hh, Hh); g.lineTo(i + Hh, Hh); g.fill() }
  g.restore();
  // pista: piastrelle a scacchi lucide
  let T = PPU * 2;
  for (let y = 0; y < A.h; y += 2) for (let x = 0; x < A.w; x += 2) {
    let px = X(x), py = Y(y), odd = ((x + y) / 2) % 2, k = R0(x * 31 + y, 9) * .06;
    g.fillStyle = neon ? (odd ? `rgb(${38 + k * 200},${30 + k * 200},${86 + k * 200})` : `rgb(${26 + k * 150},${22 + k * 150},${60 + k * 150})`) : (odd ? `rgb(${214 + k * 200},${196 + k * 150},${170 + k * 100})` : `rgb(${190 + k * 200},${168 + k * 150},${140 + k * 100})`);
    g.fillRect(px, py, Math.min(T, ax + aw - px), Math.min(T, ay + ah - py));
  }
  g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
  // riflessi lucidi diagonali
  g.globalAlpha = neon ? .07 : .1; g.fillStyle = '#fff';
  for (let i = 0; i < 6; i++) { let x0 = ax + R0(i, 20) * aw; g.beginPath(); g.moveTo(x0, ay); g.lineTo(x0 + PPU * 2, ay); g.lineTo(x0 - PPU * 3, ay + ah); g.lineTo(x0 - PPU * 5, ay + ah); g.fill() }
  g.globalAlpha = 1;
  // macchie d'olio / segni di gomme
  for (let i = 0; i < 14; i++) { g.fillStyle = neon ? 'rgba(0,0,0,.28)' : 'rgba(60,40,20,.2)'; g.beginPath(); g.ellipse(ax + R0(i, 30) * aw, ay + R0(i, 31) * ah, 10 + R0(i, 32) * 26, 6 + R0(i, 33) * 14, R0(i, 34) * 3, 0, TAU); g.fill() }
  g.strokeStyle = neon ? 'rgba(0,0,0,.35)' : 'rgba(40,30,20,.25)'; g.lineWidth = 5;
  for (let i = 0; i < 9; i++) { let x = ax + R0(i, 40) * aw, y = ay + R0(i, 41) * ah, a = R0(i, 42) * TAU, l = PPU * (2 + R0(i, 43) * 3); g.beginPath(); g.arc(x, y, l, a, a + 1.4); g.stroke(); g.beginPath(); g.arc(x, y, l + 9, a, a + 1.4); g.stroke() }
  // grande stella al centro e cerchio di gara
  let cx = X(A.cx), cy = Y(A.cy), sr = Math.min(aw, ah) * .3;
  g.globalAlpha = neon ? .55 : .35; g.strokeStyle = neon ? '#ff4fa3' : '#ff4a32'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, sr * 1.25, 0, TAU); g.stroke();
  g.strokeStyle = neon ? '#2ad8ff' : '#2a7fff'; g.lineWidth = 3; g.setLineDash([16, 12]); g.beginPath(); g.arc(cx, cy, sr * 1.42, 0, TAU); g.stroke(); g.setLineDash([]);
  g.globalAlpha = neon ? .22 : .18; g.fillStyle = neon ? '#ffe14a' : '#ff8a14'; starPath(g, cx, cy, sr, sr * .45); g.fill();
  g.globalAlpha = neon ? .3 : .25; g.fillStyle = '#fff'; g.font = `1000 ${PPU * .9}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STAR PARTY', cx, cy + sr * 1.05); g.globalAlpha = 1;
  // posti di partenza
  A.spawns.forEach((s, i) => { g.save(); g.translate(X(s.x), Y(s.y)); g.rotate(Math.atan2(A.cy - s.y, A.cx - s.x)); g.strokeStyle = inkOf(i); g.globalAlpha = .7; g.lineWidth = 4; g.strokeRect(-PPU * .85, -PPU * .7, PPU * 1.7, PPU * 1.4); g.fillStyle = inkOf(i); g.globalAlpha = .25; g.fillRect(-PPU * .85, -PPU * .7, PPU * 1.7, PPU * 1.4); g.restore() });
  g.restore();
  // ombre di contatto degli ostacoli
  for (let o of A.obs) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(X(o.x) + 4, Y(o.y) + 5, o.r * PPU * 1.15, o.r * PPU * 1.1, 0, 0, TAU); g.fill() }
}

// ---------------------------------------------------------------------------------------------
// Proiezione: x a destra, y in profondità (un po' schiacciata), altezza verso l'alto
// ---------------------------------------------------------------------------------------------
function resize(v) {
  let b = v.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.dpr = dpr;
  v.canvas.width = Math.round(v.w * dpr); v.canvas.height = Math.round(v.h * dpr);
  setOrientation(v, v.h > v.w * 1.15);
  let vg = v.vignette = mkCanvas(v.w, v.h), g = vg.getContext('2d'), gr = g.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * .4, v.w / 2, v.h / 2, Math.max(v.w, v.h) * .78);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = gr; g.fillRect(0, 0, v.w, v.h);
}
// In verticale (telefono in piedi) l'arena viene ruotata di 90° per riempire lo schermo: coordinate "di vista".
function wv(v, x, y) { return v.rot ? [y, v.A.w - x] : [x, y] }
function setOrientation(v, rot) {
  if (v.floor && v.rot === rot) return;
  let A = v.A; v.rot = rot; v.VA = rot ? { w: A.h, h: A.w, cx: A.cy, cy: A.w - A.cx } : { w: A.w, h: A.h, cx: A.cx, cy: A.cy };
  if (!rot) v.floor = v.floorW;
  else { let f = v.floorW, c = mkCanvas(f.height, f.width), g = c.getContext('2d'); g.translate(0, f.width); g.rotate(-HPI); g.drawImage(f, 0, 0); v.floor = c }
  v.disp.clear(); v.bdisp.clear(); v.fx = []; v.parts = [];
}
function sx(v, x) { return v.w / 2 + (x - v.cam.x) * v.cam.z + v.shx }
function sy(v, y, h = 0) { return v.h / 2 + (y - v.cam.y) * v.cam.z * TILT - h * v.cam.z * HK + v.shy }
// Telecamera fissa dall'alto: tutta l'arena sempre in vista.
function camera(v) {
  let A = v.VA, top = v.w < 560 ? (v.rot ? 92 : 64) : 54, bottom = v.rot ? 150 : 18;
  let z = Math.min(v.w / (A.w + 1.6), (v.h - top - bottom) / (A.h * TILT + 2.4 * HK + .9));
  v.cam = { x: A.cx, y: A.cy - ((top - bottom) / 2) / (z * TILT) - (1.2 * HK) / TILT / 2, z };
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), g = v.g;
  v.time += dt;
  let s = v.sim = mySim(v), A = v.A, started = now >= m.startsAt;
  let alpha = started && !s.end ? clamp((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 0;
  for (let p of s.players) {
    let d = v.disp.get(p.id), [tx, ty] = wv(v, p.x + p.vx * alpha * H, p.y + p.vy * alpha * H), ang = v.rot ? Math.atan2(-p.hx, p.hy) : Math.atan2(p.hy, p.hx);
    if (!d) { d = { x: tx, y: ty, ang, sp: 0, trail: [], tilt: 0 }; v.disp.set(p.id, d) }
    let k = 1 - Math.exp(-dt / (p.id === ctx.uid ? .03 : .07));
    if (Math.hypot(tx - d.x, ty - d.y) > 2.5) { d.x = tx; d.y = ty } else { d.x += (tx - d.x) * k; d.y += (ty - d.y) * k }
    let da = ang - d.ang; da -= Math.round(da / TAU) * TAU; d.ang += da * Math.min(1, dt * 18);
    d.sp = Math.hypot(p.vx, p.vy);
    d.tilt += (clamp(da * 3, -.25, .25) - d.tilt) * Math.min(1, dt * 8);
    if (s.tick < p.boostUntil) { d.trail.unshift({ x: d.x, y: d.y, a: d.ang, t: v.time }); if (d.trail.length > 6) d.trail.pop() } else if (d.trail.length && v.time - d.trail[0].t > .1) d.trail.pop();
  }
  for (let b of s.balloons) { let d = v.bdisp.get(b.i), [bx, by] = wv(v, b.x, b.y); if (!d) { d = { x: bx, y: by }; v.bdisp.set(b.i, d) } let k = 1 - Math.exp(-dt / .05); if (Math.hypot(bx - d.x, by - d.y) > 2) { d.x = bx; d.y = by } else { d.x += (bx - d.x) * k; d.y += (by - d.y) * k } }
  let me = s.players.find(p => p.id === ctx.uid);
  events(v, s, me, now);
  v.shake = Math.max(0, v.shake - dt * 2); v.shx = (Math.random() - .5) * v.shake * 14; v.shy = (Math.random() - .5) * v.shake * 10;
  camera(v);
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.fillStyle = v.theme.bg; g.fillRect(0, 0, v.w, v.h);
  let z = v.cam.z;
  g.drawImage(v.floor, sx(v, -M), sy(v, -M), (v.VA.w + 2 * M) * z, (v.VA.h + 2 * M) * z * TILT);
  // anelli a terra sotto i miei palloncini (lampeggiano forte durante l'intro)
  let intro = now < m.startsAt, mineI = v.myI;
  if (mineI >= 0) for (let b of s.balloons) if (b.o === mineI && !b.popAt) {
    let d = v.bdisp.get(b.i), pulse = .5 + .5 * Math.sin(v.time * (intro ? 8 : 4) + b.i);
    g.save(); g.strokeStyle = inkOf(mineI); g.lineWidth = Math.max(2, z * (intro ? .1 : .06)); g.globalAlpha = intro ? .5 + pulse * .5 : .35 + pulse * .3; g.setLineDash([z * .18, z * .12]); g.lineDashOffset = -v.time * z;
    let rr = z * (.62 + (intro ? pulse * .2 : 0)); g.beginPath(); g.ellipse(sx(v, d.x), sy(v, d.y), rr, rr * TILT, 0, 0, TAU); g.stroke(); g.restore();
  }
  rails(v, g, 'back');
  let list = [];
  for (let o of A.obs) { let [ox, oy] = wv(v, o.x, o.y), q = { ...o, x: ox, y: oy }; list.push({ y: oy + o.r * .3, f: () => obstacle(v, g, q) }) }
  for (let b of s.balloons) if (!b.popAt) { let d = v.bdisp.get(b.i); list.push({ y: d.y, f: () => balloon(v, g, b, d, s) }) }
  for (let p of s.players) if (!p.finAt) list.push({ y: v.disp.get(p.id).y, f: () => kart(v, g, p, s) });
  list.sort((a, b) => a.y - b.y); for (let e of list) e.f();
  rails(v, g, 'front');
  drawFx(v, g, dt);
  g.drawImage(v.vignette, 0, 0, v.w, v.h);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (m.stage === 'crownRecap' && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
}
function events(v, s, me, now) {
  let ctx = v.ctx, name = id => v.r.players[id]?.name || 'Concorrente';
  if (now < v.r.mini.startsAt) return;
  let pops = s.pops.filter(q => q.t > (v.popT || 0));
  for (let q of pops) {
    if (s.tick - q.t < 20) { popFx(v, q); sfx(v, q.id === ctx.uid ? 'pop' : 'popOther', q.id === ctx.uid ? 1 : .6) }
  }
  if (s.pops.length) v.popT = Math.max(v.popT || 0, s.pops.at(-1).t);
  let spins = s.spins.filter(q => q.t > (v.spinT || 0));
  for (let q of spins) {
    if (s.tick - q.t < 20) {
      spinFx(v, q); v.shake = Math.max(v.shake, q.v === ctx.uid || q.a === ctx.uid ? .6 : .25); sfx(v, 'spin', q.v === ctx.uid ? 1 : .45);
      if (q.v === ctx.uid) banner(v, '💫 Testacoda!', name(q.a) + ' ti ha urtato forte', 1100, 'spin');
      else if (q.a === ctx.uid) banner(v, '💥 BAM!', name(q.v) + ' va in testacoda!', 1000, 'good');
    }
  }
  if (s.spins.length) v.spinT = Math.max(v.spinT || 0, s.spins.at(-1).t);
  if (s.done > v.doneSeen) {
    for (let p of s.players) if (p.finAt && p.place > v.doneSeen && s.tick - p.finAt < 30) {
      finishFx(v, p); sfx(v, 'finish', p.id === ctx.uid ? 1 : .5);
      if (p.id === ctx.uid) banner(v, '🏁 ' + p.place + '° posto!', 'Tutti i tuoi palloncini sono scoppiati!', 2200, 'good');
      else banner(v, '🏁 ' + name(p.id) + ' ha finito!', p.place + '° posto', 1500);
    }
    v.doneSeen = s.done;
  }
  if (me && !me.finAt && me.bump > 1.5 && v.time - (v.bumpAt || 0) > .22) { v.bumpAt = v.time; sfx(v, 'bump', clamp(me.bump / 6, .3, 1)) }
}

// ---------------------------------------------------------------------------------------------
// Bordi imbottiti, ostacoli, kart e palloncini
// ---------------------------------------------------------------------------------------------
function shade(hex, k) { let n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, gg = n >> 8 & 255, b = n & 255, f = c => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255); return `rgb(${f(r)},${f(gg)},${f(b)})` }
function railBox(v, g, x, y, w, h, hgt, cols, seg) {
  let x0 = sx(v, x), x1 = sx(v, x + w), ty0 = sy(v, y, hgt), ty1 = sy(v, y + h, hgt), fy1 = sy(v, y + h, 0), z = v.cam.z;
  let n = Math.max(1, Math.round((seg ? w : h) / .9));
  for (let i = 0; i < n; i++) {
    let c = cols[i % 2];
    if (seg) { let a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; g.fillStyle = shade(c, -.25); g.fillRect(a, ty1, b - a + .5, fy1 - ty1); g.fillStyle = c; g.fillRect(a, ty0, b - a + .5, ty1 - ty0) }
    else { let a = ty0 + (fy1 - ty0) * i / n, b = ty0 + (fy1 - ty0) * (i + 1) / n; g.fillStyle = c; g.fillRect(x0, a, x1 - x0, b - a + .5) }
  }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0, ty0, x1 - x0, Math.max(1.5, z * .06));
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1, z * .035); g.strokeRect(x0, ty0, x1 - x0, fy1 - ty0);
}
function rails(v, g, side) {
  let A = v.VA, T = .42, RH = .55, cols = v.theme.rail;
  if (side === 'back') { railBox(v, g, -T, -T, A.w + 2 * T, T, RH, cols, 1); railBox(v, g, -T, 0, T, A.h, RH, cols, 0); railBox(v, g, A.w, 0, T, A.h, RH, cols, 0) }
  else {
    railBox(v, g, -T, A.h, A.w + 2 * T, T, RH, cols, 1);
    if (v.A.theme === 'neon') { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .35 + .15 * Math.sin(v.time * 3); g.strokeStyle = cols[1]; g.lineWidth = Math.max(2, v.cam.z * .08); g.strokeRect(sx(v, 0), sy(v, 0), A.w * v.cam.z, A.h * v.cam.z * TILT); g.restore() }
  }
}
function cyl(v, g, x, y, r, hgt, body, topCol, deco, base = 0) {
  let z = v.cam.z, cx = sx(v, x), rx = r * z, ry = r * z * TILT, yb = sy(v, y, base), yt = sy(v, y, base + hgt);
  let gr = g.createLinearGradient(cx - rx, 0, cx + rx, 0); gr.addColorStop(0, shade(body, -.45)); gr.addColorStop(.35, shade(body, .18)); gr.addColorStop(.6, body); gr.addColorStop(1, shade(body, -.55));
  g.fillStyle = gr; g.beginPath(); g.moveTo(cx - rx, yt); g.lineTo(cx - rx, yb); g.ellipse(cx, yb, rx, ry, 0, PI, 0, true); g.lineTo(cx + rx, yt); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = Math.max(1, z * .035); g.stroke();
  deco?.({ cx, rx, ry, yb, yt, z, body: true });
  g.fillStyle = topCol; g.beginPath(); g.ellipse(cx, yt, rx, ry, 0, 0, TAU); g.fill(); g.stroke();
  deco?.({ cx, rx, ry, yb, yt, z, top: true });
}
function obstacle(v, g, o) {
  if (o.kind === 'tires') {
    let n = Math.max(2, Math.round(o.hgt / .3)), hh = o.hgt / n, cols = v.A.theme === 'neon' ? ['#ff4fa3', '#2ad8ff', '#ffe14a'] : ['#ff4a32', '#ffffff', '#2a7fff'];
    for (let i = 0; i < n; i++) cyl(v, g, o.x, o.y, o.r * (i % 2 ? .97 : 1), hh * .96, '#26262c', '#18181c', ({ cx, rx, ry, yb, yt, body, top }) => {
      if (body) { g.fillStyle = cols[(i + o.i) % 3]; g.fillRect(cx - rx, yt + (yb - yt) * .4, rx * 2, Math.max(2, (yb - yt) * .2)) }
      if (top && i === n - 1) { g.fillStyle = '#0a0a0c'; g.beginPath(); g.ellipse(cx, yt, rx * .5, ry * .5, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, yt, rx * .8, ry * .8, 0, PI * 1.1, PI * 1.6); g.stroke() }
    }, i * hh);
  } else {
    cyl(v, g, o.x, o.y, o.r, o.hgt, v.A.theme === 'neon' ? '#5a5f86' : '#c9c2b4', v.A.theme === 'neon' ? '#7a80aa' : '#e4ddd0', ({ cx, rx, yb, yt, z, body, top }) => {
      if (body) {
        let by = yt + (yb - yt) * .62, bh = (yb - yt) * .26; g.save(); g.beginPath(); g.rect(cx - rx, by, rx * 2, bh); g.clip(); g.fillStyle = '#ffcc22'; g.fillRect(cx - rx, by, rx * 2, bh); g.fillStyle = '#1c1c1c'; for (let x = cx - rx - bh; x < cx + rx; x += bh) { g.beginPath(); g.moveTo(x, by + bh); g.lineTo(x + bh * .5, by + bh); g.lineTo(x + bh, by); g.lineTo(x + bh * .5, by); g.fill() } g.restore();
        g.fillStyle = v.A.theme === 'neon' ? '#ff4fa3' : '#ff4a32'; g.fillRect(cx - rx, yt + (yb - yt) * .12, rx * 2, Math.max(2, z * .12));
      }
      if (top) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .4 + .2 * Math.sin(v.time * 2 + o.i); let s2 = z * 1.6; g.drawImage(v.spr.glow, cx - s2 / 2, yt - s2 / 2, s2, s2); g.restore() }
    });
  }
}
function imgOk(img) { return img && !img.failed && img.complete && img.naturalWidth > 0 }
// Il kart: paraurti di gomma, carrozzeria del colore del concorrente, asta con bandierina e il personaggio al volante.
function kart(v, g, p, s) {
  let d = v.disp.get(p.id), z = v.cam.z, X = sx(v, d.x), Yg = sy(v, d.y), t = s.tick, mine = p.id === v.ctx.uid, ink = v.imgs[p.id].color, spin = t < p.spinUntil, boost = t < p.boostUntil;
  let ang = d.ang, ca = Math.cos(ang), sa = Math.sin(ang), BH = .34;
  g.drawImage(v.spr.shadow, X - z * .8, Yg - z * .5 * TILT, z * 1.6, z * TILT);
  // scia del turbo
  d.trail.forEach((q, i) => { if (!i) return; g.save(); g.globalAlpha = .22 * (1 - i / 6); g.translate(sx(v, q.x), sy(v, q.y, BH * .5)); g.scale(1, TILT); g.rotate(q.a); g.fillStyle = ink; g.beginPath(); g.ellipse(0, 0, z * .62, z * .48, 0, 0, TAU); g.fill(); g.restore() });
  if (mine) { g.save(); g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, z * .06); g.setLineDash([z * .2, z * .14]); g.lineDashOffset = -v.time * z; g.beginPath(); g.ellipse(X, Yg, z * .85, z * .85 * TILT, 0, 0, TAU); g.stroke(); g.restore() }
  const shape = (h, rxk, ryk, fill, stroke) => { g.save(); g.translate(X, sy(v, d.y, h)); g.scale(1, TILT); g.rotate(ang); g.beginPath(); g.roundRect ? g.roundRect(-z * rxk, -z * ryk, z * rxk * 2, z * ryk * 2, z * ryk * .9) : g.ellipse(0, 0, z * rxk, z * ryk, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill() } if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(1, z * .04); g.stroke() } g.restore() };
  // paraurti in gomma (spessore) e carrozzeria
  shape(0, .66, .52, '#141418'); shape(.12, .66, .52, '#2a2a32', 'rgba(0,0,0,.6)');
  shape(.16, .56, .43, shade(ink, -.3)); shape(BH, .56, .43, ink, 'rgba(0,0,0,.35)');
  // cofano lucido con stella e numero
  g.save(); g.translate(X, sy(v, d.y, BH)); g.scale(1, TILT); g.rotate(ang);
  let gl = g.createLinearGradient(0, -z * .4, 0, z * .4); gl.addColorStop(0, 'rgba(255,255,255,.55)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.ellipse(z * .1, -z * .12, z * .38, z * .16, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff'; starPath(g, z * .38, 0, z * .13, z * .06, 5, 0); g.fill();
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(-z * .12, 0, z * .26, z * .26, 0, 0, TAU); g.fill(); // abitacolo
  g.fillStyle = '#ddd'; g.fillRect(z * .14, -z * .2, z * .05, z * .4); // volante
  g.restore();
  // personaggio al volante (la parte bassa resta nascosta dentro l'abitacolo)
  let a = v.imgs[p.id], img = imgOk(a.img) ? a.img : null, ox = -ca * z * .12, oy = -sa * z * .12 * TILT, cX = X + ox, cY = sy(v, d.y, BH) + oy, hgt = CHAR_H * z;
  let wob = spin ? Math.sin(v.time * 25) * .2 : d.tilt;
  g.save(); g.beginPath(); g.rect(cX - z * 2, cY - hgt * 2, z * 4, hgt * 2 + z * .06); g.clip();
  g.translate(cX, cY + hgt * .3); g.rotate(wob);
  if (img) { let asp = img.naturalWidth / img.naturalHeight, w2 = hgt * asp; if (w2 > 1.5 * z) { w2 = 1.5 * z } let h2 = w2 / asp; g.drawImage(img, -w2 / 2, -h2, w2, h2) }
  else { g.fillStyle = ink; g.beginPath(); g.arc(0, -hgt * .55, z * .42, 0, TAU); g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); g.font = `${z * .5}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.icon, 0, -hgt * .55) }
  g.restore();
  // asta con bandierina del colore (tipica degli autoscontri)
  let px = X - ca * z * .5, py = sy(v, d.y, BH) - sa * z * .5 * TILT, top = py - z * 1.55;
  g.strokeStyle = '#d8dde6'; g.lineWidth = Math.max(1.5, z * .05); g.beginPath(); g.moveTo(px, py); g.lineTo(px, top); g.stroke();
  let fl = Math.sin(v.time * 9 + p.i) * z * .06; g.fillStyle = ink; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px, top); g.lineTo(px + z * .5, top + z * .12 + fl); g.lineTo(px, top + z * .3); g.closePath(); g.fill(); g.stroke();
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5 + .5 * Math.sin(v.time * 14 + p.i); g.drawImage(v.spr.spark, px - z * .2, top - z * .2, z * .4, z * .4); g.restore();
  if (boost) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { let bx = X - ca * z * (.75 + i * .22) + (Math.random() - .5) * z * .1, by = sy(v, d.y, .2) - sa * z * (.75 + i * .22) * TILT; let s2 = z * (.55 - i * .12); g.globalAlpha = .8 - i * .2; g.drawImage(v.spr.spark, bx - s2 / 2, by - s2 / 2, s2, s2) } g.restore() }
  if (spin) { g.save(); g.font = `${z * .34}px system-ui`; g.textAlign = 'center'; for (let i = 0; i < 3; i++) { let aa = v.time * 7 + i * TAU / 3; g.fillText('💫', X + Math.cos(aa) * z * .55, cY - hgt * .9 + Math.sin(aa) * z * .16) } g.restore() }
  // etichetta
  let name = v.r.players[p.id]?.name || 'Concorrente', fs = Math.max(9, Math.min(13, z * .3)), ly = cY - hgt * .95 - fs;
  g.save(); g.font = `900 ${fs}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let label = mine ? 'TU' : name.length > 11 ? name.slice(0, 10) + '…' : name, tw = g.measureText(label).width + fs * 1.1;
  g.fillStyle = ink; g.strokeStyle = '#fff'; g.lineWidth = mine ? 2.5 : 1.5; g.beginPath(); g.roundRect ? g.roundRect(X - tw / 2, ly - fs * .78, tw, fs * 1.56, fs * .78) : g.rect(X - tw / 2, ly - fs * .78, tw, fs * 1.56); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 2; g.fillText(label, X, ly + 1);
  if (mine) { g.font = `1000 ${fs}px system-ui`; g.fillText('▼', X, ly - fs * 1.35 + Math.sin(v.time * 5) * 2) }
  g.restore();
}
function balloon(v, g, b, d, s) {
  let z = v.cam.z, ink = inkOf(b.o), mine = b.o === v.myI, bob = Math.sin(v.time * 2.2 + b.i * 1.7) * .08, h = 1.4 + bob, grow = clamp(1 - (b.at - v.sim.tick) / SPAWN_T, 0, 1), sc = grow < 1 ? .2 + .6 * grow : 1;
  let X = sx(v, d.x), Yg = sy(v, d.y), Y = sy(v, d.y, h), rx = z * .58 * sc, ry = z * .7 * sc;
  if (grow < 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .7; let s2 = z * (1.4 - grow * .6); g.drawImage(v.spr.spark, X - s2 / 2, Y - s2 / 2, s2, s2); g.restore() }
  g.drawImage(v.spr.shadow, X - z * .42, Yg - z * .14, z * .84, z * .28);
  // peso e filo
  g.fillStyle = '#2a2a32'; g.beginPath(); g.ellipse(X, Yg, z * .12, z * .07, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, z * .025); g.beginPath(); g.moveTo(X, Yg); g.bezierCurveTo(X + z * .12 * Math.sin(v.time * 2 + b.i), Yg - (Yg - Y) * .4, X - z * .1, Y + ry * 1.3, X, Y + ry * 1.02); g.stroke();
  // palloncino lucido
  g.save(); g.translate(X, Y); g.rotate(Math.sin(v.time * 1.6 + b.i) * .08);
  let gr = g.createRadialGradient(-rx * .35, -ry * .4, rx * .08, 0, 0, ry * 1.05); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.22, shade(ink, .35)); gr.addColorStop(.7, ink); gr.addColorStop(1, shade(ink, -.45));
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, ry); g.bezierCurveTo(rx * 1.25, ry * .6, rx * 1.15, -ry, 0, -ry); g.bezierCurveTo(-rx * 1.15, -ry, -rx * 1.25, ry * .6, 0, ry); g.fill();
  g.strokeStyle = mine ? '#ffffff' : 'rgba(0,0,0,.35)'; g.lineWidth = mine ? Math.max(2, z * .07) : Math.max(1, z * .03); g.stroke();
  g.fillStyle = shade(ink, -.3); g.beginPath(); g.moveTo(-z * .07, ry + z * .1); g.lineTo(z * .07, ry + z * .1); g.lineTo(0, ry - z * .02); g.fill(); // nodo
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-rx * .42, -ry * .45, rx * .14, ry * .24, -.5, 0, TAU); g.fill();
  // stellina bianca: si riconosce il colore anche da lontano
  g.fillStyle = 'rgba(255,255,255,.9)'; starPath(g, 0, z * .04 * sc, z * .19 * sc, z * .085 * sc); g.fill();
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Effetti
// ---------------------------------------------------------------------------------------------
function popFx(v, q) {
  let [qx, qy] = wv(v, q.x, q.y); q = { ...q, x: qx, y: qy };
  let ink = inkOf(v.sim.players.find(p => p.id === q.id)?.i ?? 0);
  v.fx.push({ k: 'pop', x: q.x, y: q.y, t0: v.time, dur: .5, ink, mine: q.id === v.ctx.uid });
  for (let i = 0; i < 18; i++) { let a = rnd() * TAU, sp = 2 + rnd() * 5; v.parts.push({ x: q.x, y: q.y, h: 1.25, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 1 + rnd() * 4, life: .7 + rnd() * .5, max: 1.2, col: i % 3 ? ink : '#ffffff', k: 'shred', rot: rnd() * 6, vr: (rnd() - .5) * 20, s: .1 + rnd() * .1 }) }
  if (q.id === v.ctx.uid) v.shake = Math.max(v.shake, .2);
}
function spinFx(v, q) {
  let [qx, qy] = wv(v, q.x, q.y); q = { ...q, x: qx, y: qy };
  v.fx.push({ k: 'bam', x: q.x, y: q.y, t0: v.time, dur: .5 });
  for (let i = 0; i < 14; i++) { let a = rnd() * TAU, sp = 3 + rnd() * 4; v.parts.push({ x: q.x, y: q.y, h: .4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vh: 2 + rnd() * 3, life: .35 + rnd() * .25, max: .6, col: rnd() < .5 ? '#ffffff' : '#ffe14a', k: 'spark' }) }
}
function finishFx(v, p) {
  let d = v.disp.get(p.id) || { x: p.x, y: p.y };
  v.fx.push({ k: 'fly', id: p.id, x: d.x, y: d.y, a: d.ang || 0, t0: v.time, dur: 2.2 });
  for (let i = 0; i < 40; i++) { let a = rnd() * TAU, sp = 2 + rnd() * 5; v.parts.push({ x: d.x, y: d.y, h: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8, vh: 4 + rnd() * 6, life: 1.2 + rnd() * .8, max: 2, col: BUMPER_COLORS[i % 8].ink, k: 'shred', rot: rnd() * 6, vr: (rnd() - .5) * 18, s: .08 + rnd() * .08 }) }
}
function drawFx(v, g, dt) {
  let t = v.time, z = v.cam.z;
  v.fx = v.fx.filter(f => t - f.t0 < f.dur);
  const at = f => clamp((t - f.t0) / f.dur, 0, 1);
  for (let f of v.fx) {
    let k = at(f), X = sx(v, f.x);
    if (f.k === 'pop') {
      let Y = sy(v, f.y, 1.25), rr = z * (.4 + k * 1.1);
      g.save(); g.globalAlpha = 1 - k; g.strokeStyle = f.ink; g.lineWidth = Math.max(2, z * .14 * (1 - k)); g.beginPath(); g.arc(X, Y, rr, 0, TAU); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { let a = i / 8 * TAU; g.beginPath(); g.moveTo(X + Math.cos(a) * rr * .6, Y + Math.sin(a) * rr * .6); g.lineTo(X + Math.cos(a) * rr * 1.1, Y + Math.sin(a) * rr * 1.1); g.stroke() }
      g.globalAlpha = k < .7 ? 1 : (1 - k) / .3; g.font = `1000 ${z * (f.mine ? .55 : .4) * (1 + (1 - k) * .3)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = '#3a0c4a'; g.strokeText('POP!', X, Y - z * .5 - k * z * .6); g.fillStyle = f.mine ? '#ffe14a' : '#fff'; g.fillText('POP!', X, Y - z * .5 - k * z * .6);
      g.restore();
    } else if (f.k === 'bam') {
      let Y = sy(v, f.y, .6), s2 = z * (.5 + k * .8); g.save(); g.translate(X, Y); g.rotate(k * .6); g.globalAlpha = 1 - k; g.fillStyle = '#fff7b0'; g.strokeStyle = '#ff4fa3'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 16; i++) { let a = i / 16 * TAU, rr = i % 2 ? s2 * .45 : s2; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#c8186a'; g.font = `1000 ${z * .34}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BAM!', 0, 1); g.restore();
    } else if (f.k === 'fly') {
      // il kart di chi ha finito vola via appeso a un grappolo di palloncini
      let e = t - f.t0, h = e * e * 1.6 + e * .6, Y = sy(v, f.y, h), ink = v.imgs[f.id].color;
      g.save(); g.globalAlpha = k > .8 ? (1 - k) / .2 : 1;
      for (let i = 0; i < 5; i++) { let bx = X + (i - 2) * z * .32, by = Y - z * 1.9 - Math.abs(i - 2) * z * .05; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X, Y - z * .4); g.lineTo(bx, by + z * .3); g.stroke(); g.fillStyle = BUMPER_COLORS[(i + 2) % 8].ink; g.beginPath(); g.ellipse(bx, by, z * .22, z * .28, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(bx - z * .07, by - z * .09, z * .05, z * .08, -.5, 0, TAU); g.fill() }
      g.translate(X, Y); g.scale(1, TILT); g.rotate(f.a + e * .8); g.fillStyle = '#141418'; g.beginPath(); g.ellipse(0, 0, z * .66, z * .52, 0, 0, TAU); g.fill(); g.fillStyle = ink; g.beginPath(); g.ellipse(0, 0, z * .55, z * .42, 0, 0, TAU); g.fill();
      g.restore();
      let a = v.imgs[f.id]; if (imgOk(a.img)) { let hh = CHAR_H * z, w2 = Math.min(1.5 * z, hh * a.img.naturalWidth / a.img.naturalHeight); g.save(); g.globalAlpha = k > .8 ? (1 - k) / .2 : 1; g.drawImage(a.img, X - w2 / 2, Y - w2 * a.img.naturalHeight / a.img.naturalWidth + z * .1, w2, w2 * a.img.naturalHeight / a.img.naturalWidth); g.restore() }
    }
  }
  let keep = [];
  for (let p of v.parts) {
    p.life -= dt; if (p.life <= 0) continue; keep.push(p);
    let ox = sx(v, p.x), oy = sy(v, p.y, p.h);
    p.vh -= (p.k === 'shred' ? 7 : 14) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vx *= .985; p.vy *= .985; if (p.h < 0) { p.h = 0; p.vh *= -.3; p.vx *= .5; p.vy *= .5 }
    let X = sx(v, p.x), Y = sy(v, p.y, p.h); g.globalAlpha = clamp(p.life / p.max * 2, 0, 1);
    if (p.k === 'shred') { p.rot += p.vr * dt; g.save(); g.translate(X, Y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-p.s * z / 2, -p.s * z / 4, p.s * z, p.s * z / 2); g.restore() }
    else { g.strokeStyle = p.col; g.lineWidth = Math.max(1.5, z * .05); g.beginPath(); g.moveTo(ox, oy); g.lineTo(X, Y); g.stroke() }
  }
  v.parts = keep.length > 500 ? keep.slice(-500) : keep;
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// HUD essenziale: un gettone colorato per concorrente con i palloncini che gli restano
// ---------------------------------------------------------------------------------------------
function avatar(v, id) { let a = v.imgs[id]; return `<span class="bb-av" style="--ink:${a?.color || '#fff'}">${a?.src ? `<img src="${esc(a.src)}" alt="" referrerpolicy="no-referrer">` : esc(a?.icon || '★')}</span>` }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.bb-wrap')?.querySelector(sel), K = v.A.K;
  let el = Math.max(0, Math.min(now, m.deadline) - m.startsAt), left = s.end ? Math.max(0, BUMPER_MS - s.end * DT) : now < m.startsAt ? BUMPER_MS : Math.max(0, m.deadline - now);
  let mm = String(Math.floor(el / 60000)).padStart(2, '0') + ':' + String(Math.floor(el / 1000) % 60).padStart(2, '0');
  let cl = q('#bb-clock'); if (cl && cl.textContent !== mm) cl.textContent = mm;
  let tm = q('#bb-timer'), ts = Math.floor(Math.ceil(left / 1000) / 60) + ':' + String(Math.ceil(left / 1000) % 60).padStart(2, '0'); if (tm.textContent !== ts) tm.textContent = ts; tm.classList.toggle('hot', !s.end && left < 10000 && now >= m.startsAt);
  let html = s.players.map(p => `<div class="bb-chip ${p.id === v.ctx.uid ? 'me' : ''} ${p.finAt ? 'done' : ''}" style="--ink:${v.imgs[p.id].color}">${avatar(v, p.id)}${p.finAt ? `<i>🏁</i>${p.place}°` : `<i>🎈</i>${K - p.popped}`}</div>`).join(''), top = q('#bb-top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html }
  let bb = q('#bb-boost'); if (bb && me) { let cd = clamp((me.cd - s.tick) / BOOST_CD, 0, 1); bb.style.setProperty('--p', (1 - cd).toFixed(2)); bb.classList.toggle('wait', cd > 0) }
  if (me?.finAt && !st.classList.contains('bb-spect')) st.classList.add('bb-spect');
  let intro = q('#bb-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 300; intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#bb-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { v.ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#bb-banner'); b.className = 'bb-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'], list = ids(r);
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · PALLONCINI-SCONTRO</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${inkOf(list.indexOf(x.id))};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? '🏁 ' + fmtS(x.time) : '🎈 ' + x.score + '/' + x.of} · 💥 ${x.spins}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
