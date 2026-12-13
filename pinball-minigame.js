// Star Party · Flipper fortunato — corsa di biglie su un flipper verticale (vista di lato).
// Ogni biglia contiene il PNG del suo personaggio e rotola davvero: la fisica a corpo rigido
// (gravità, rimbalzi, attrito, rotolamento di una sfera piena, urti tra biglie con trasferimento
// di rotazione) gira a passo fisso ed è identica su ogni dispositivo: ciascuno simula la stessa
// gara dai comandi di tutti. Il percorso è fatto di sezioni estratte a caso (ordine e specchio).
// Unico comando: la SCOSSA a sinistra o a destra (ricarica 2 s), utile per liberarsi o rischiare.
export const PIN_MS = 150000;
export const PIN_DT = 50;
const DT = PIN_DT, TICKS = PIN_MS / DT, SUB = 10, H = DT / 1000 / SUB;
const W = 800, WALL = 24, R = 26, G = 980, VMAX = 1300;
const PICK_MS = 12000, COUNT_MS = 3500, RECAP = 6500, GRACE = 4000, SLOTS = 8;
const NUDGE_CD = 40, NUDGE_VX = 330, NUDGE_VY = 210, STUCK_SPEED = 22, STUCK_TICKS = 24;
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
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const absN = v => v < 0 ? -v : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// ---------------------------------------------------------------------------------------------
// Sezioni del percorso (coordinate locali, x 0..800, y verso il basso).
//   seg: binario/parete (capsula) · peg: chiodo · bump: bumper attivo · sling: fionda
//   flip: flipper automatico · spin: ruota a pale · boost: corsia turbo · cup: buca fortunata
// ---------------------------------------------------------------------------------------------
const seg = (x1, y1, x2, y2, r = 7, extra) => ({ t: 'seg', x1, y1, x2, y2, r, ...extra });
const SECTIONS = {
  chiodi: {
    name: 'PIOGGIA DI CHIODI', icon: '📍', h: 880, theme: ['#2a1b5e', '#5a2d8c', '#ff8bd8', '#ffd36e'],
    build() {
      let a = [];
      for (let j = 0; j < 8; j++) {
        let y = 70 + j * 92, odd = j % 2, xs = odd ? [150, 250, 350, 450, 550, 650] : [100, 200, 300, 400, 500, 600, 700];
        for (let x of xs) { if ((j === 3 || j === 4) && (absN(x - 250) < 60 || absN(x - 550) < 60)) continue; a.push({ t: 'peg', x, y, r: 8 }) }
      }
      a.push({ t: 'bump', x: 250, y: 386, r: 30, kick: 430 }, { t: 'bump', x: 550, y: 386, r: 30, kick: 430 });
      return a;
    }
  },
  zigzag: {
    name: 'SCIVOLI A ZIG-ZAG', icon: '🎢', h: 1120, theme: ['#123a58', '#1f6f8b', '#7ef3ff', '#fff2a8'],
    build() {
      let a = [];
      for (let i = 0; i < 4; i++) {
        let y = 90 + i * 250;
        if (i % 2 === 0) { a.push(seg(WALL, y, 640, y + 150, 8)); a.push({ t: 'peg', x: 710, y: y + 40, r: 9 }); a.push({ t: 'peg', x: 470, y: y + 150 * (470 - WALL) / 616 - 9, r: 7, hump: 1 }) }
        else { a.push(seg(W - WALL, y, 160, y + 150, 8)); a.push({ t: 'peg', x: 90, y: y + 40, r: 9 }); a.push({ t: 'peg', x: 330, y: y + 150 * (W - WALL - 330) / 616 - 9, r: 7, hump: 1 }) }
      }
      return a;
    }
  },
  circo: {
    name: 'CIRCO DEI BUMPER', icon: '🎪', h: 960, theme: ['#4a1530', '#8c2c3f', '#ffb347', '#fff1b8'],
    build() {
      let a = [];
      for (let [x, y] of [[400, 140], [250, 290], [550, 290], [400, 440], [150, 520], [650, 520]]) a.push({ t: 'bump', x, y, r: 34, kick: 470 });
      // Imbuto finale: la parte alta delle pareti è una fionda che rilancia le biglie.
      a.push({ t: 'sling', ...seg(WALL, 620, 190, 718, 8), kick: 360 }, { t: 'sling', ...seg(W - WALL, 620, 610, 718, 8), kick: 360 });
      a.push(seg(190, 718, 330, 800, 8), seg(610, 718, 470, 800, 8));
      return a;
    }
  },
  flipper: {
    name: 'FABBRICA DEI FLIPPER', icon: '🕹️', h: 1180, theme: ['#1d2457', '#3b3f9e', '#b9a2ff', '#ffe27a'],
    build() {
      let a = [];
      for (let k = 0; k < 2; k++) {
        let y = 90 + k * 520, p = k ? 34 : 30;
        a.push(seg(WALL, y, 226, y + 172, 8), seg(W - WALL, y, 574, y + 172, 8));
        a.push({ t: 'flip', x: 236, y: y + 180, len: 118, side: 1, rest: .52, up: -.42, period: p, phase: k * 11 });
        a.push({ t: 'flip', x: 564, y: y + 180, len: 118, side: -1, rest: .52, up: -.42, period: p, phase: k * 11 + Math.floor(p / 2) });
        a.push({ t: 'bump', x: 400, y: y + 20, r: 26, kick: 380 });
        a.push({ t: 'peg', x: 130, y: y + 330, r: 9 }, { t: 'peg', x: 670, y: y + 330, r: 9 }, { t: 'peg', x: 400, y: y + 380, r: 9 });
      }
      return a;
    }
  },
  ruote: {
    name: 'RUOTE ROTANTI', icon: '🎡', h: 980, theme: ['#0f3b2e', '#1d7a52', '#8dffb8', '#fff3a0'],
    build() {
      return [
        { t: 'spin', x: 250, y: 210, len: 112, blades: 4, w: 2.3 },
        { t: 'spin', x: 550, y: 440, len: 112, blades: 3, w: -2.7 },
        { t: 'spin', x: 260, y: 690, len: 104, blades: 2, w: 3.1 },
        { t: 'peg', x: 560, y: 150, r: 9 }, { t: 'peg', x: 680, y: 250, r: 9 }, { t: 'peg', x: 110, y: 440, r: 9 }, { t: 'peg', x: 300, y: 470, r: 9 },
        { t: 'peg', x: 560, y: 700, r: 9 }, { t: 'peg', x: 680, y: 780, r: 9 }, { t: 'bump', x: 690, y: 600, r: 26, kick: 360 }
      ];
    }
  },
  turbo: {
    name: 'SCIVOLO TURBO', icon: '⚡', h: 1080, theme: ['#3d2a07', '#8a5a12', '#ffd23f', '#fffbe0'],
    build() {
      let a = [];
      a.push(seg(WALL, 90, 600, 250, 8), seg(W - WALL, 400, 200, 560, 8), seg(WALL, 710, 600, 870, 8));
      a.push({ t: 'boost', x1: 80, y1: 80, x2: 600, y2: 260, ax: 520, ay: 0 });
      a.push({ t: 'boost', x1: 200, y1: 390, x2: 720, y2: 570, ax: -520, ay: 0 });
      a.push({ t: 'boost', x1: 80, y1: 700, x2: 600, y2: 880, ax: 520, ay: 0 });
      a.push({ t: 'sling', ...seg(640, 332, 760, 300, 6), kick: 330 }, { t: 'sling', ...seg(40, 610, 160, 640, 6), kick: 330 });
      a.push({ t: 'peg', x: 700, y: 120, r: 9 }, { t: 'peg', x: 100, y: 430, r: 9 }, { t: 'peg', x: 700, y: 740, r: 9 });
      return a;
    }
  },
  buche: {
    name: 'BUCHE FORTUNATE', icon: '🍀', h: 900, theme: ['#0d3a4a', '#16707a', '#6ff7d6', '#ffe9a6'],
    build() {
      let a = [];
      for (let [x, y] of [[200, 230], [600, 230], [400, 520]]) {
        a.push({ t: 'cup', x, y }); a.push(seg(x - 58, y - 32, x - 34, y + 14, 6), seg(x + 58, y - 32, x + 34, y + 14, 6));
      }
      for (let [x, y] of [[400, 120], [100, 360], [700, 360], [300, 380], [500, 380], [150, 650], [650, 650], [400, 730], [260, 800], [540, 800]]) a.push({ t: 'peg', x, y, r: 9 });
      return a;
    }
  }
};
const SECTION_IDS = Object.keys(SECTIONS);
const START_H = 300, FINALE_H = 760;

// Il percorso di una partita: ordine casuale delle sezioni e specchio sinistra/destra.
const courses = new Map();
function course(key) {
  if (courses.has(key)) return courses.get(key);
  let seed = hash(String(key)), ids = SECTION_IDS.slice();
  for (let i = ids.length - 1; i > 0; i--) { let j = Math.floor(roll(seed, i, 3) * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]] }
  let els = [], zones = [], y = 0;
  // Partenza: otto corsie con i divisori.
  zones.push({ id: 'start', name: 'PARTENZA', icon: '🚦', y0: 0, y1: START_H, theme: ['#24164f', '#3a2780', '#ffd36e', '#ffffff'] });
  for (let k = 1; k < SLOTS; k++) els.push(seg(WALL + k * 94, 70, WALL + k * 94, 230, 4, { divider: 1 }));
  y = START_H;
  for (let n = 0; n < ids.length; n++) {
    let def = SECTIONS[ids[n]], mirror = roll(seed, n, 9) < .5;
    zones.push({ id: ids[n], name: def.name, icon: def.icon, y0: y, y1: y + def.h, theme: def.theme, mirror });
    for (let e of def.build()) els.push(place(e, y, mirror));
    y += def.h;
  }
  // Gran finale: ultimo campo di chiodi e bumper, poi il traguardo.
  zones.push({ id: 'finale', name: 'GRAN FINALE', icon: '🏁', y0: y, y1: y + FINALE_H, theme: ['#3a0f3d', '#7a1d6e', '#ffd36e', '#ffffff'] });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { let x = 140 + i * 104 + (j % 2) * 52; if (x < 730) els.push({ t: 'peg', x, y: y + 80 + j * 95, r: 8 }) }
  els.push({ t: 'bump', x: 220, y: y + 500, r: 28, kick: 400 }, { t: 'bump', x: 580, y: y + 500, r: 28, kick: 400 });
  let finish = y + 620, total = y + FINALE_H;
  els.push(seg(WALL, total - 40, W - WALL, total - 40, 10, { floor: 1 }));
  els.push(seg(10, -400, 10, total + 200, 14, { wall: 1 }), seg(W - 10, -400, W - 10, total + 200, 14, { wall: 1 }));
  els.forEach((e, i) => { e.i = i; bounds(e) });
  let buckets = new Map(), BK = 160;
  for (let e of els) for (let b = Math.floor((e.ylo - R - 40) / BK); b <= Math.floor((e.yhi + R + 40) / BK); b++) { if (!buckets.has(b)) buckets.set(b, []); buckets.get(b).push(e) }
  let c = { key, ids, els, zones, finish, total, buckets, BK, cups: els.filter(e => e.t === 'cup') };
  if (courses.size > 4) courses.clear(); courses.set(key, c);
  return c;
}
function place(e, oy, mirror) {
  let o = { ...e }, fx = x => mirror ? W - x : x;
  if ('x' in o) o.x = fx(o.x);
  if ('x1' in o) { o.x1 = fx(o.x1); o.x2 = fx(o.x2) }
  if (o.t === 'boost') { if (mirror) { let a = o.x1; o.x1 = o.x2; o.x2 = a; o.ax = -o.ax } }
  for (let k of ['y', 'y1', 'y2']) if (k in o) o[k] += oy;
  if (mirror && o.t === 'spin') o.w = -o.w;
  if (mirror && o.t === 'flip') o.side = -o.side;
  return o;
}
function bounds(e) {
  let lo = 0, hi = 0;
  if (e.t === 'seg' || e.t === 'sling') { lo = Math.min(e.y1, e.y2) - e.r; hi = Math.max(e.y1, e.y2) + e.r }
  else if (e.t === 'peg' || e.t === 'bump') { lo = e.y - e.r; hi = e.y + e.r }
  else if (e.t === 'flip') { lo = e.y - e.len - 20; hi = e.y + e.len + 20 }
  else if (e.t === 'spin') { lo = e.y - e.len - 12; hi = e.y + e.len + 12 }
  else if (e.t === 'boost') { lo = Math.min(e.y1, e.y2); hi = Math.max(e.y1, e.y2) }
  else if (e.t === 'cup') { lo = e.y - 30; hi = e.y + 30 }
  e.ylo = lo; e.yhi = hi;
}
// ---------------------------------------------------------------------------------------------
// Parti mobili: angolo dei flipper e delle ruote al tempo t (in tick, anche frazionari).
// ---------------------------------------------------------------------------------------------
const FL_UP = 2.4, FL_HOLD = 5, FL_DOWN = 6;
export function flipAngle(e, t) {
  let p = (t + e.phase) - Math.floor((t + e.phase) / e.period) * e.period, a = e.rest, w = 0;
  if (p < FL_UP) { let k = p / FL_UP; a = e.rest + (e.up - e.rest) * k; w = (e.up - e.rest) / FL_UP }
  else if (p < FL_UP + FL_HOLD) a = e.up;
  else if (p < FL_UP + FL_HOLD + FL_DOWN) { let k = (p - FL_UP - FL_HOLD) / FL_DOWN; a = e.up + (e.rest - e.up) * k; w = (e.rest - e.up) / FL_DOWN }
  return { a, w: w * e.side / (DT / 1000) };
}
export function spinAngle(e, t) { return e.w * t * DT / 1000 }

// ---------------------------------------------------------------------------------------------
// Contatti: risolve la compenetrazione e applica impulso normale + attrito con rotazione.
// Sfera piena: I = 2/5 m R² → l'attrito porta la biglia a rotolare (v = ωR) come nella realtà.
// ---------------------------------------------------------------------------------------------
function contact(b, cx, cy, rr, svx, svy, e, mu, kick, el, s) {
  let dx = b.x - cx, dy = b.y - cy, lim = R + rr, d2 = dx * dx + dy * dy;
  if (d2 >= lim * lim) return false;
  let d = Math.sqrt(d2), nx = 0, ny = -1;
  if (d > 1e-6) { nx = dx / d; ny = dy / d }
  b.x += nx * (lim - d); b.y += ny * (lim - d);
  let rvx = b.vx + b.w * R * ny - svx, rvy = b.vy - b.w * R * nx - svy, vn = rvx * nx + rvy * ny;
  if (vn >= 0) return true;
  let ee = vn > -70 ? 0 : e, jn = -(1 + ee) * vn;
  if (kick && vn < -25) jn = Math.max(jn, kick - vn);
  b.vx += jn * nx; b.vy += jn * ny;
  let tx = -ny, ty = nx, vt = rvx * tx + rvy * ty, jt = -vt / 3.5, mf = mu * jn;
  jt = clampN(jt, -mf, mf);
  b.vx += jt * tx; b.vy += jt * ty; b.w -= 2.5 * jt / R;
  if (vn < -110 || kick) { b.ht = s.tick; b.hk = kick ? (el.t === 'bump' ? 'bump' : 'sling') : el.t === 'flip' ? 'flip' : el.t === 'spin' ? 'spin' : 'hit'; b.hv = Math.min(999, Math.floor(-vn)); if (kick || el.t === 'flip' || el.t === 'spin') s.flash[el.i] = s.tick }
  return true;
}
function capsule(b, x1, y1, x2, y2, r1, r2, sv, e, mu, kick, el, s) {
  let dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy, u = l2 > 0 ? clampN(((b.x - x1) * dx + (b.y - y1) * dy) / l2, 0, 1) : 0;
  let cx = x1 + dx * u, cy = y1 + dy * u, svx = 0, svy = 0;
  if (sv) { svx = -sv.w * (cy - sv.y); svy = sv.w * (cx - sv.x) }
  return contact(b, cx, cy, r1 + (r2 - r1) * u, svx, svy, e, mu, kick, el, s);
}
function collideEl(b, e, s, t) {
  if (e.t === 'seg') return capsule(b, e.x1, e.y1, e.x2, e.y2, e.r, e.r, null, e.bump ? .55 : .42, .32, 0, e, s);
  if (e.t === 'sling') return capsule(b, e.x1, e.y1, e.x2, e.y2, e.r, e.r, null, .6, .25, e.kick, e, s);
  if (e.t === 'peg') return contact(b, e.x, e.y, e.r, 0, 0, .55, .3, 0, e, s);
  if (e.t === 'bump') return contact(b, e.x, e.y, e.r, 0, 0, .9, .2, e.kick, e, s);
  if (e.t === 'flip') {
    let f = flipAngle(e, t), c = dcos(f.a), sn = dsin(f.a), tx = e.x + e.side * c * e.len, ty = e.y + sn * e.len;
    return capsule(b, e.x, e.y, tx, ty, 15, 9, { x: e.x, y: e.y, w: f.w }, .3, .35, 0, e, s);
  }
  if (e.t === 'spin') {
    let a0 = spinAngle(e, t), w = e.w, hit = contact(b, e.x, e.y, 13, 0, 0, .5, .3, 0, e, s);
    for (let k = 0; k < e.blades; k++) { let a = a0 + k * TAU / e.blades; hit = capsule(b, e.x, e.y, e.x + dcos(a) * e.len, e.y + dsin(a) * e.len, 8, 7, { x: e.x, y: e.y, w }, .5, .3, 0, e, s) || hit }
    return hit;
  }
  if (e.t === 'boost') { if (b.x > Math.min(e.x1, e.x2) && b.x < Math.max(e.x1, e.x2) && b.y > e.y1 && b.y < e.y2) { b.vx += e.ax * H; b.vy += e.ay * H; b.boost = s.tick } return false }
  return false;
}
function ballPair(a, b, s) {
  let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, lim = 2 * R;
  if (d2 >= lim * lim) return;
  let d = Math.sqrt(d2), nx = 1, ny = 0;
  if (d > 1e-6) { nx = dx / d; ny = dy / d }
  let p = (lim - d) / 2; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
  let rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;
  let ee = vn > -60 ? .1 : .86, j = -(1 + ee) * vn / 2;
  a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
  let tx = -ny, ty = nx, vt = rvx * tx + rvy * ty - (a.w + b.w) * R, jt = clampN(-vt / 7, -.12 * j, .12 * j);
  b.vx += jt * tx; b.vy += jt * ty; a.vx -= jt * tx; a.vy -= jt * ty; a.w -= 2.5 * jt / R; b.w -= 2.5 * jt / R;
  if (vn < -90) { a.ht = b.ht = s.tick; a.hk = b.hk = 'ball'; a.hv = b.hv = Math.min(999, Math.floor(-vn)); a.by = b.id; b.by = a.id; s.clacks++ }
}

// ---------------------------------------------------------------------------------------------
// Stato iniziale e passo di simulazione (un tick = 50 ms = 10 sotto-passi).
// ---------------------------------------------------------------------------------------------
function racerIds(r) { return r.mini.pinIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function skillOf(r, id) { let p = r.players[id]; return clampN(p?.cpuSkill ?? (.35 + roll(hash(id), 5) * .5), 0, 1) }
function initial(r) {
  let m = r.mini, seed = hash(m.pinKey || 'x');
  return {
    tick: 0, clacks: 0, flash: {}, cups: {},
    balls: racerIds(r).map((id, i) => {
      let slot = Number.isInteger(m.pinPicks?.[id]) ? m.pinPicks[id] : i % SLOTS;
      return { id, slot, x: WALL + 47 + slot * 94 + (roll(seed, i, 1) - .5) * 6, y: 150, vx: (roll(seed, i, 2) - .5) * 30, vy: 0, w: 0, a: roll(seed, i, 4) * TAU, px: 0, py: 0, pa: 0, fin: 0, cd: 0, slow: 0, held: 0, cup: -1, nudges: 0, ht: -99, hk: '', hv: 0, by: '', boost: -99, nt: -99, nd: 0, best: 150, seed: hash(id) ^ seed, prev: 0 };
    })
  };
}
// Scossa: spinta laterale; se la biglia è quasi ferma la fa anche saltellare per liberarla.
function nudge(b, dir, t) { let sp2 = b.vx * b.vx + b.vy * b.vy; b.vx = clampN(b.vx * .5 + dir * NUDGE_VX, -VMAX, VMAX); if (sp2 < 160 * 160) b.vy = Math.min(b.vy, 0) - NUDGE_VY; b.w += dir * 6; b.cd = NUDGE_CD; b.nt = t; b.nd = dir; b.nudges++; b.slow = 0 }
function cpuMask(r, s, b, t) {
  if (b.cd > 0 || b.fin || b.held) return 0;
  // Le CPU usano la scossa solo quando la biglia è quasi ferma (più svelte se più brave).
  let k = skillOf(r, b.id);
  if (b.slow > 3 + Math.floor((1 - k) * 12)) return roll(b.seed, t, 32) < .8 ? (b.x < W / 2 ? 2 : 1) : (b.x < W / 2 ? 1 : 2);
  return 0;
}
function step(r, s, C, maps) {
  let t = ++s.tick;
  for (let b of s.balls) {
    b.px = b.x; b.py = b.y; b.pa = b.a;
    if (b.fin) continue;
    if (b.cd > 0) b.cd--;
    let mask = 0;
    if (cpuAt(r, b.id, t)) mask = cpuMask(r, s, b, t);
    else { let mp = maps.get(b.id), v = mp?.get(t); if (v !== undefined) mask = v }
    if (mask && b.cd <= 0 && !b.held) nudge(b, mask & 1 ? -1 : 1, t);
    // Buca fortunata: la biglia resta ferma un attimo poi viene sparata in una direzione a caso.
    if (b.held) {
      b.held--; b.vx = 0; b.vy = 0; b.w *= .9;
      if (!b.held) { let cup = C.els[b.cup], u = roll(b.seed, t, 41), ang = -HPI + (u - .5) * 2.2, sp = 520 + roll(b.seed, t, 42) * 420; b.vx = dcos(ang) * sp; b.vy = dsin(ang) * sp; b.y = cup.y - 12; s.cups[b.cup] = t + 14; b.ht = t; b.hk = 'cupOut'; s.flash[b.cup] = t; b.cup = -1 }
    }
  }
  let live = s.balls.filter(b => !b.fin && !b.held);
  for (let k = 0; k < SUB; k++) {
    let tt = t - 1 + (k + 1) / SUB;
    for (let b of live) {
      if (b.fin) continue;
      b.vy += G * H; b.vx *= 1 - .08 * H; b.vy *= 1 - .08 * H; b.w *= 1 - .25 * H;
      let sp2 = b.vx * b.vx + b.vy * b.vy; if (sp2 > VMAX * VMAX) { let f = VMAX / Math.sqrt(sp2); b.vx *= f; b.vy *= f }
      b.x += b.vx * H; b.y += b.vy * H; b.a += b.w * H;
      let list = C.buckets.get(Math.floor(b.y / C.BK));
      if (list) for (let e of list) {
        if (e.t === 'cup') {
          let dx = b.x - e.x, dy = b.y - e.y;
          if (dx * dx + dy * dy < 22 * 22 && !(s.cups[e.i] > t)) { b.held = 22; b.cup = e.i; b.x = e.x; b.y = e.y; b.vx = b.vy = 0; s.cups[e.i] = 1e9; b.ht = t; b.hk = 'cupIn'; s.flash[e.i] = t; break }
          if (s.cups[e.i] > t) contact(b, e.x, e.y, 18, 0, 0, .5, .3, 0, e, s);
          continue;
        }
        collideEl(b, e, s, tt);
      }
      if (b.held) continue;
      if (b.y >= C.finish && !b.fin) { b.fin = t - 1 + (k + 1) / SUB; b.y = C.finish }
    }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) if (!live[i].fin && !live[j].fin && !live[i].held && !live[j].held) ballPair(live[i], live[j], s);
  }
  for (let b of s.balls) {
    if (b.fin || b.held) continue;
    b.a = b.a - Math.floor(b.a / TAU) * TAU;
    if (b.y > b.best) b.best = b.y;
    let sp2 = b.vx * b.vx + b.vy * b.vy;
    b.slow = sp2 < STUCK_SPEED * STUCK_SPEED ? b.slow + 1 : 0;
    // Mai bloccati per sempre: dopo 1,2 s quasi fermi arriva una scossa automatica.
    if (b.slow >= STUCK_TICKS) nudge(b, roll(b.seed, t, 51) < .5 ? -1 : 1, t);
  }
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
function courseOf(r) { return course(r.mini.pinKey || 'x') }
export function pinSim(r, now, extraId = '', extra = []) {
  let m = r.mini, C = courseOf(r), tick = Math.max(0, Math.min(TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.pinInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].map(([tick, mask]) => ({ tick, mask })) }
  let key = m.pinKey + '|' + JSON.stringify(m.pinPicks || {}) + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0)).join('|');
  let c = caches.get(key);
  if (!c || c.sig !== sig || c.sim.tick > tick) {
    let maps = new Map(Object.entries(all).map(([id, a]) => [id, new Map(a.map(v => [v.tick, v.mask]))]));
    let from = Infinity;
    if (c) {
      if (c.sim.tick > tick) from = tick + 1;
      for (let [id, b] of maps) { let a = c.maps.get(id) || new Map(); for (let [t, v] of b) if (t <= c.sim.tick && a.get(t) !== v) from = Math.min(from, t) }
    }
    let sim, cps = c?.cps || [];
    if (!c) sim = initial(r);
    else if (from === Infinity) sim = c.sim;
    else { cps = cps.filter(v => v.tick < from && v.tick <= tick); sim = cps.length ? clone(cps.at(-1).state) : initial(r) }
    c = { sig, maps, sim, cps };
    if (caches.size > 6) caches.clear(); caches.set(key, c);
  }
  while (c.sim.tick < tick && !done(c.sim)) {
    step(r, c.sim, C, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 60) c.cps.splice(0, c.cps.length - 60) }
  }
  return c.sim;
}
function done(s) { return s.balls.every(b => b.fin) }
export function pinClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza
// ---------------------------------------------------------------------------------------------
export function pinStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'pinPick'; m.parallelInputs = false;
  m.pinKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.pinIds = r.order.slice();
  m.pickAt = now; m.pickUntil = now + PICK_MS; m.pinPicks = {}; m.pinInputs = {};
  let free = SLOTS_LIST().sort((a, b) => roll(hash(m.pinKey), a, 7) - roll(hash(m.pinKey), b, 7));
  for (let id of m.pinIds) if (r.players[id].cpu) m.pinPicks[id] = free.pop();
  maybeBegin(r, now);
}
const SLOTS_LIST = () => Array.from({ length: SLOTS }, (_, i) => i);
function maybeBegin(r, now) {
  let m = r.mini;
  if (m.stage !== 'pinPick' || !m.pinIds.every(id => Number.isInteger(m.pinPicks[id]))) return false;
  m.stage = 'pinRace'; m.startsAt = now + COUNT_MS + (r.code === 'LOCALE' ? 0 : 1500); m.deadline = m.startsAt + PIN_MS;
  m.pinInputs = Object.fromEntries(m.pinIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
  return true;
}
export function pinPick(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'pinball' && m.stage === 'pinPick' && m.pinIds.includes(actor) && !r.players[actor].cpu && a.key === m.pinKey, 'Scelta non disponibile.');
  check(Number.isInteger(a.slot) && a.slot >= 0 && a.slot < SLOTS && !Object.entries(m.pinPicks).some(([id, v]) => id !== actor && v === a.slot), 'Corsia già occupata.');
  m.pinPicks[actor] = a.slot;
  maybeBegin(r, now);
}
export function pinPickDue(r, now) { let m = r.mini; return r.phase === 'mini' && m?.type === 'pinball' && m.stage === 'pinPick' && now >= m.pickUntil }
export function pinPickGo(r, now) {
  let m = r.mini;
  check(pinPickDue(r, now) || m.stage === 'pinPick' && m.pinIds.every(id => Number.isInteger(m.pinPicks[id])), 'Scelta ancora in corso.');
  let used = new Set(Object.values(m.pinPicks)), free = SLOTS_LIST().filter(i => !used.has(i));
  for (let id of m.pinIds) if (!Number.isInteger(m.pinPicks[id])) m.pinPicks[id] = free.shift();
  maybeBegin(r, now);
}
export const pinValidMask = v => v === 1 || v === 2;
export function pinInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'pinball' && m.stage === 'pinRace' && m.pinIds.includes(actor) && !r.players[actor]?.cpu && a.key === m.pinKey && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 24, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.max(1, Math.floor((now - m.startsAt) / DT) + 8)), map = new Map((m.pinInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && pinValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.pinInputs = { ...m.pinInputs, [actor]: [...map].map(([tick, mask]) => ({ tick, mask })).sort((x, y) => x.tick - y.tick).slice(-120) };
}
function order(s) { return [...s.balls].sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.y - a.y) || a.slot - b.slot) }
export function pinRows(r, now) {
  let m = r.mini, C = courseOf(r), s = pinSim(r, Math.min(now, m.deadline));
  return order(s).map((b, i) => ({ id: b.id, arrived: !!b.fin, time: b.fin ? Math.round(b.fin * DT) : null, distance: Math.round(clampN(b.y / C.finish, 0, 1) * 1000), progress: b.fin ? 1 : clampN(b.y / C.finish, 0, .999), nudges: b.nudges, place: i + 1 }))
    .map(v => ({ ...v, score: v.arrived ? PIN_MS - v.time + 1000 : v.distance, attempts: 0 }));
}
// La corsa finisce quando arriva anche il penultimo (o allo scadere del tempo massimo).
export function pinComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'pinball' || m.stage !== 'pinRace' || now < m.startsAt) return false;
  if (now >= m.deadline + GRACE) return true;
  let s = pinSim(r, Math.min(now, m.deadline)), times = s.balls.filter(b => b.fin).map(b => b.fin * DT).sort((a, b) => a - b), n = s.balls.length;
  if (times.length >= n) return now >= m.startsAt + times.at(-1) + 1200;
  return times.length >= Math.max(1, n - 1) && now >= m.startsAt + times[n - 2] + 1800;
}
export function pinFinish(r, now) {
  let m = r.mini;
  check(pinComplete(r, now), 'Corsa ancora in corso.');
  m.revealRows = pinRows(r, now); m.stage = 'pinRecap'; m.revealAt = now; r.nextAt = now + RECAP;
}
export function pinRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'pinball' && m.stage === 'pinRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}

// Solo per i test automatici
export const __pinTest = { course, initial, step, cpuMask, order, SECTIONS, R, W, TICKS, DT };

// =============================================================================================
// Vista: canvas 2D (cabinato del flipper) + HUD in HTML
// =============================================================================================
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = ms => { ms = Math.max(0, ms); let m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0') };
const ord = n => n + '°';
const lerp = (a, b, t) => a + (b - a) * t;
let view = null;

const css = `
.pb-wrap{max-width:1400px;margin:0 auto;padding:6px 8px 14px;color:#fff}
.pb-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.pb-head h1{margin:2px 0 0;font-size:clamp(1.6rem,3.6vw,2.9rem);line-height:1;color:#fff3d4;text-shadow:0 3px #4b2a86,0 0 18px #ff8bd866}
.pb-head h1 em{color:#ffc7ec;font-style:normal}
.pb-head p{margin:4px 0 0;opacity:.85;font-size:.92rem}
.pb-clock{text-align:right;background:#1b1240cc;border:1px solid #ffd36e66;border-radius:16px;padding:6px 14px}
.pb-clock small{display:block;font-size:.62rem;letter-spacing:.18em;opacity:.75}
.pb-clock b{font:900 1.5rem ui-monospace,Menlo,monospace;color:#ffe27a}
.pb-layout{display:grid;grid-template-columns:1fr 270px;gap:12px}
.pb-stage{position:relative;height:clamp(420px,calc(100svh - 150px),900px);border-radius:24px;overflow:hidden;background:#120b2c;border:3px solid #c8abff;box-shadow:0 0 0 5px #2a1b5e,0 18px 60px #0009,inset 0 0 40px #000a;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.pb-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.pb-side{background:linear-gradient(160deg,#3d2a7a,#1d2350);border:2px solid #c8abff88;border-radius:20px;padding:12px;align-self:start}
.pb-side h2{margin:0 0 8px;font-size:1.05rem;color:#ffe9a8}
.pb-side p{font-size:.82rem;opacity:.85;margin:8px 0 0;line-height:1.35}
.pb-rank{display:grid;grid-template-columns:30px 26px 1fr auto;align-items:center;gap:6px;padding:5px 7px;border-radius:12px;margin-bottom:4px;background:#ffffff0d;border-left:4px solid var(--ink);font-size:.86rem}
.pb-rank.me{background:#7ff3ff22;outline:1px solid #7ff3ff88}
.pb-rank b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pb-rank em{font-style:normal;opacity:.8;font-size:.78rem}
.pb-av{width:26px;height:26px;border-radius:50%;background:var(--ink);display:grid;place-items:center;overflow:hidden;box-shadow:inset 0 -3px 0 #0004}
.pb-av img{width:100%;height:100%;object-fit:contain}
.pb-top{position:absolute;left:10px;right:10px;top:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;pointer-events:none;z-index:4}
.pb-pos{background:#140c33d9;border:2px solid #ffd36e;border-radius:16px;padding:2px 12px;font-weight:1000;color:#ffe27a;line-height:1}
.pb-pos b{font-size:2.1rem}.pb-pos small{font-size:1rem;opacity:.8}
.pb-zone{background:#140c33c4;border:1px solid #ffffff44;border-radius:99px;padding:6px 12px;font-weight:900;font-size:.8rem;letter-spacing:.06em;max-width:58%;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:520px){.pb-zone{font-size:.66rem;padding:5px 9px}.pb-pos b{font-size:1.7rem}}
.pb-zone small{display:block;font-size:.6rem;opacity:.7;letter-spacing:.14em}
.pb-mclock{display:none;background:#140c33d9;border-radius:12px;padding:4px 8px;font:900 1rem ui-monospace,Menlo,monospace;color:#ffe27a}
.pb-count{position:absolute;inset:0;display:none;place-items:center;pointer-events:none;z-index:6}
.pb-count span{font-size:clamp(4rem,16vw,9rem);font-weight:1000;color:#fff3b0;text-shadow:0 6px 0 #8a3fb0,0 0 40px #ffcf5c;animation:pb-pop .9s ease both}
@keyframes pb-pop{0%{transform:scale(2.2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.85);opacity:.9}}
.pb-banner{position:absolute;left:50%;top:22%;transform:translateX(-50%);display:none;z-index:7;pointer-events:none;padding:10px 20px;border-radius:18px;background:linear-gradient(180deg,#5b3bb8ee,#2a1a66ee);border:2px solid #ffd36e;font-weight:1000;font-size:clamp(1rem,3.4vw,1.6rem);text-align:center;white-space:nowrap;box-shadow:0 10px 30px #0008;animation:pb-ban .35s cubic-bezier(.2,1.5,.4,1) both}
.pb-banner.good{border-color:#7dffa8;background:linear-gradient(180deg,#1f8a5aee,#0f4a3aee)}
.pb-banner.zone{border-color:#7ff3ff;background:linear-gradient(180deg,#1d4f8aee,#122a5aee)}
@keyframes pb-ban{from{transform:translateX(-50%) scale(.6);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}
.pb-btns{position:absolute;left:0;right:0;bottom:12px;display:flex;justify-content:space-between;padding:0 12px;z-index:5;pointer-events:none}
.pb-btn{pointer-events:auto;position:relative;width:min(150px,30vw);height:74px;border-radius:22px;border:3px solid #fff8;background:linear-gradient(180deg,#ff7bc6,#b43c8f);color:#fff;font-weight:1000;font-size:1rem;letter-spacing:.06em;box-shadow:0 6px 0 #5f1b52,0 10px 24px #0008;touch-action:none;overflow:hidden;cursor:pointer}
.pb-btn.r{background:linear-gradient(180deg,#6fd8ff,#2f7fc9);box-shadow:0 6px 0 #173f73,0 10px 24px #0008}
.pb-btn b{display:block;font-size:1.7rem;line-height:1}
.pb-btn small{display:block;font-size:.62rem;opacity:.85}
.pb-btn i{position:absolute;left:0;bottom:0;height:100%;width:var(--cd,0%);background:#0007;pointer-events:none;transition:width .1s linear}
.pb-btn:active,.pb-btn.on{transform:translateY(4px);box-shadow:0 2px 0 #5f1b52,0 6px 14px #0008}
.pb-btn.wait{filter:saturate(.4) brightness(.8)}
.pb-help{display:none!important;position:absolute;left:50%;bottom:16px;transform:translateX(-50%);margin:0;font-size:.74rem;opacity:.75;pointer-events:none;text-align:center;z-index:4;max-width:40%}
.pb-pick{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);width:min(720px,96%);z-index:8;background:linear-gradient(180deg,#3b2588f2,#1a1248f2);border:2px solid #ffd36e;border-radius:22px;padding:12px 14px;box-shadow:0 14px 50px #000a;text-align:center}
.pb-pick h2{margin:0;font-size:clamp(1.05rem,3vw,1.5rem);color:#ffe9a8}
.pb-pick p{margin:4px 0 8px;font-size:.84rem;opacity:.9}
.pb-slots{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}
.pb-slot{position:relative;aspect-ratio:1/1.15;border-radius:14px;border:2px solid #ffffff55;background:radial-gradient(circle at 50% 35%,#ffffff22,#0003);color:#fff;font-weight:1000;font-size:1.1rem;display:grid;place-items:center;cursor:pointer;padding:0}
.pb-slot:hover:not(:disabled){border-color:#ffd36e;transform:translateY(-2px)}
.pb-slot.mine{border-color:#7ff3ff;box-shadow:0 0 0 3px #7ff3ff66}
.pb-slot:disabled{cursor:default}
.pb-slot .pb-av{width:72%;height:auto;aspect-ratio:1;border:2px solid #fff9}
.pb-slot small{position:absolute;top:3px;left:6px;font-size:.7rem;opacity:.85}
.pb-timer{height:6px;border-radius:9px;background:#ffffff22;margin-top:10px;overflow:hidden}
.pb-timer i{display:block;height:100%;background:linear-gradient(90deg,#7dffa8,#ffd36e,#ff7b7b);width:var(--t,100%)}
.pb-spect .pb-btns,.pb-spect .pb-help,.pb-picking .pb-btns{display:none}
@media(max-width:560px){.pb-slots{grid-template-columns:repeat(4,1fr)}.pb-slot{aspect-ratio:1.45/1}.pb-slot .pb-av{width:auto;height:78%}.pb-pick p{font-size:.76rem}}
.pb-wrap .sp-conclude{border-radius:22px}
@media(max-width:980px){.pb-layout{grid-template-columns:1fr}.pb-side{display:none}.pb-head{display:none}.pb-mclock{display:block}.pb-stage{height:calc(100svh - 120px);min-height:380px;border-radius:18px}.pb-help{display:none}}
@media(max-height:520px) and (orientation:landscape){.pb-head{display:none}.pb-side{display:none}.pb-layout{grid-template-columns:1fr}.pb-stage{height:calc(100svh - 16px);min-height:300px}.pb-mclock{display:block}.pb-btn{height:64px;width:120px}.pb-help{display:none}.pb-pick{padding:8px 10px}.pb-pick p{display:none}.pb-slot{aspect-ratio:1/1}}
@media(pointer:fine){.pb-btn{height:62px}}
`;

export function pinDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
}
function playing(v) { let r = v.r, m = r.mini; return racerIds(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !(Number.isInteger(m.cpuSwitch?.[v.ctx.uid])) }
function racing(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'pinRace' && now >= m.startsAt && now < m.deadline && playing(v) }
function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DT) }

export function pinView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.pinKey || !view.stage.isConnected) {
    pinDispose();
    if (!document.getElementById('pb-style')) { let st = document.createElement('style'); st.id = 'pb-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="pb-wrap"><header class="pb-head"><div><small class="eyebrow">STAR PARTY · CORSA DI BIGLIE</small><h1>Flipper <em>fortunato</em></h1><p>Le biglie scendono da sole tra chiodi, bumper, flipper e ruote: vince chi taglia per primo il traguardo.</p></div><div class="pb-clock"><small>TEMPO DI GARA</small><b id="pb-clock">00:00.00</b></div></header>
<div class="pb-layout"><div class="pb-stage" id="pb-stage"><canvas id="pb-canvas"></canvas>
<div class="pb-top"><div class="pb-pos" id="pb-posbox"><b id="pb-pos">1</b><small id="pb-of">/8</small></div><div class="pb-zone" id="pb-zone"><small>ZONA</small><span>PARTENZA</span></div><div class="pb-mclock" id="pb-mclock">00:00</div></div>
<div class="pb-count" id="pb-count"><span>3</span></div>
<div class="pb-banner" id="pb-banner"></div>
<div class="pb-btns"><button class="pb-btn" id="pb-left" aria-label="Scossa a sinistra"><i></i><b>◀</b>SCOSSA<small>A · ←</small></button><button class="pb-btn r" id="pb-right" aria-label="Scossa a destra"><i></i><b>▶</b>SCOSSA<small>D · →</small></button></div>
<p class="pb-help">SCOSSA: <b>A/←</b> spinge la biglia a sinistra, <b>D/→</b> a destra (ricarica 2 s)</p>
<div class="pb-pick" id="pb-pick" style="display:none"></div>
</div><aside class="pb-side"><h2>Classifica live</h2><div id="pb-ranks"></div>
<p>🎱 Ogni biglia contiene il suo personaggio e rotola davvero: rimbalzi, urti e rotazione seguono la fisica.</p>
<p>💥 <b>SCOSSA</b>: spingi la tua biglia a sinistra o a destra (ricarica 2 s). Usala per liberarti o per tentare la fortuna!</p>
<p>🧭 Il percorso cambia ogni partita: le zone escono in ordine casuale.</p></aside></div></section>`;
    let stage = ctx.app.querySelector('#pb-stage'), canvas = stage.querySelector('canvas');
    let v = view = { key: m.pinKey, r, ctx, stage, canvas, g: canvas.getContext('2d'), C: courseOf(r), imgs: {}, listeners: [], pending: [], sending: false, lastSend: 0, lastFrame: 0, camY: 0, camInit: false, disp: new Map(), fx: [], seen: new Map(), zoneSeen: '', count: -1, bot: /pinbot/.test(location.hash), shake: 0, hudAt: 0, picksSig: '', w: 0, h: 0, dpr: 1, recapShown: false, lastHit: new Map() };
    for (let id of racerIds(r)) {
      let ch = ctx.roster?.[r.players[id]?.char], img = null;
      if (ch?.img) { img = new Image(); img.decoding = 'async'; img.onerror = () => { if (ch.marbleImg && img.src !== ch.marbleImg) img.src = ch.marbleImg; else img.failed = true }; img.src = ch.img }
      v.imgs[id] = { img, icon: ch?.icon || '★', src: ch?.img || '' };
    }
    if (!playing(v)) stage.classList.add('pb-spect');
    // Il tavolo entra tutto nello schermo (anche i pulsanti in basso).
    requestAnimationFrame(() => { let r0 = stage.getBoundingClientRect(); if (r0.bottom > innerHeight || r0.top < 0) stage.scrollIntoView({ block: r0.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    for (let [id, dir] of [['#pb-left', 1], ['#pb-right', 2]]) {
      let b = stage.querySelector(id);
      on(b, 'pointerdown', e => { e.preventDefault(); b.classList.add('on'); press(v, dir); setTimeout(() => b.classList.remove('on'), 140) }, { passive: false });
    }
    on(stage, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => {
      if (view !== v || e.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      if (['KeyA', 'ArrowLeft'].includes(e.code)) { e.preventDefault(); press(v, 1) }
      if (['KeyD', 'ArrowRight'].includes(e.code)) { e.preventDefault(); press(v, 2) }
      let n = Number(e.key); if (v.r.mini.stage === 'pinPick' && n >= 1 && n <= SLOTS) pick(v, n - 1);
    });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) pinDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt, ts) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) botInput(v); flush(v) } catch { } }, 40);
  } else { view.r = r; view.ctx = ctx }
  pickPanel(view);
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function mySim(v) { let m = v.r.mini; return pinSim(v.r, Math.min(v.ctx.now(), m.deadline), v.ctx.uid, v.pending) }
function press(v, mask) {
  if (!racing(v)) return;
  let s = mySim(v), me = s.balls.find(b => b.id === v.ctx.uid);
  if (!me || me.fin || me.held) return;
  let cur = curTick(v), last = v.pending.at(-1)?.tick || 0;
  // La ricarica si conta sul tick in cui la scossa verrà applicata.
  if (me.cd > 1 || cur + 1 - last < NUDGE_CD) { flashBtn(v, mask); return }
  let tick = Math.max(cur + 1, ((v.r.mini.pinInputs?.[v.ctx.uid] || []).at(-1)?.tick || 0) + 1);
  if (tick > TICKS) return;
  v.pending.push({ tick, mask });
  flush(v);
}
function flashBtn(v, mask) { let b = v.stage.querySelector(mask === 1 ? '#pb-left' : '#pb-right'); b?.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }) }
function botInput(v) {
  if (!racing(v)) return;
  let s = mySim(v), me = s.balls.find(b => b.id === v.ctx.uid);
  if (me && !me.fin && me.cd <= 0 && me.slow > 4) press(v, me.x < W / 2 ? 2 : 1);
}
async function flush(v) {
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'pinRace' || v.sending || now - v.lastSend < 80 || now > m.deadline + GRACE) return;
  let ack = new Set((m.pinInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 24); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'pinInput', key: m.pinKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Flipper fortunato: invio comandi', e) } }
  finally { v.sending = false }
}
function pick(v, slot) {
  let m = v.r.mini;
  if (m.stage !== 'pinPick' || !playing(v) || Object.entries(m.pinPicks || {}).some(([id, s]) => id !== v.ctx.uid && s === slot)) return;
  v.myPick = slot; pickPanel(v);
  v.ctx.sfx?.('select');
  Promise.resolve(v.ctx.send({ type: 'pinPick', key: m.pinKey, slot })).catch(() => { v.myPick = null; pickPanel(v) });
}
function avatar(v, id, cls = 'pb-av') { let a = v.imgs[id]; return `<span class="${cls}" style="--ink:${v.ctx.color(id)}">${a?.src ? `<img src="${esc(a.src)}" alt="">` : esc(a?.icon || '★')}</span>` }
function pickPanel(v) {
  let m = v.r.mini, el = v.stage.querySelector('#pb-pick');
  v.stage.classList.toggle('pb-picking', m.stage === 'pinPick');
  if (m.stage !== 'pinPick') { el.style.display = 'none'; return }
  el.style.display = '';
  let picks = m.pinPicks || {}, mine = Number.isInteger(picks[v.ctx.uid]) ? picks[v.ctx.uid] : v.myPick, sig = JSON.stringify(picks) + '|' + mine;
  if (sig === v.picksSig) return; v.picksSig = sig;
  let owner = {}; for (let [id, s] of Object.entries(picks)) owner[s] = id;
  if (Number.isInteger(mine) && !owner[mine]) owner[mine] = v.ctx.uid;
  let me = playing(v);
  el.innerHTML = `<h2>${me ? (Number.isInteger(mine) ? '✅ Corsia ' + (mine + 1) + ' scelta! Attendi gli altri…' : '🎱 Scegli la corsia di partenza') : '👀 I concorrenti scelgono la corsia'}</h2><p>Otto corsie, una biglia ciascuno. Tocca una corsia libera (tasti 1–8 su PC). Allo scadere si assegna da sola.</p><div class="pb-slots">${SLOTS_LIST().map(i => { let id = owner[i]; return `<button class="pb-slot ${id === v.ctx.uid ? 'mine' : ''}" data-slot="${i}" ${id || !me ? 'disabled' : ''}><small>${i + 1}</small>${id ? avatar(v, id) : '<span style="opacity:.6">' + (i + 1) + '</span>'}</button>` }).join('')}</div><div class="pb-timer"><i id="pb-ptimer"></i></div>`;
  el.querySelectorAll('[data-slot]').forEach(b => b.addEventListener('click', () => pick(v, Number(b.dataset.slot))));
}

// ---------------------------------------------------------------------------------------------
// Disegno
// ---------------------------------------------------------------------------------------------
function resize(v) {
  let r = v.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  v.w = Math.max(200, r.width); v.h = Math.max(200, r.height); v.dpr = dpr;
  v.canvas.width = Math.round(v.w * dpr); v.canvas.height = Math.round(v.h * dpr);
}
// In verticale il tavolo è un po' più largo dello schermo (la telecamera segue la biglia anche di lato).
function scaleOf(v) { return v.w < v.h * .9 ? Math.min(v.w / 640, v.h / 900) : Math.min(v.w / (W + 40), v.h / (v.h < 520 ? 620 : 780)) }
function zoneAt(C, y) { return C.zones.find(z => y >= z.y0 && y < z.y1) || (y < 0 ? C.zones[0] : C.zones.at(-1)) }
function frame(v, dt, ts) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now(), C = v.C, g = v.g;
  let race = m.stage === 'pinRace' || m.stage === 'pinRecap', started = race && now >= m.startsAt;
  let s = race ? (playing(v) ? mySim(v) : pinSim(r, Math.min(now, m.deadline))) : initial(r);
  let alpha = started && !done(s) ? clampN((Math.min(now, m.deadline) - m.startsAt) / DT - s.tick, 0, 1) : 1;
  let tt = s.tick - 1 + alpha;
  // Posizioni interpolate e ammorbidite (le correzioni dei comandi remoti non fanno scatti).
  let pos = new Map();
  for (let b of s.balls) {
    let x = b.fin || !started ? b.x : lerp(b.px || b.x, b.x, alpha), y = b.fin || !started ? b.y : lerp(b.py || b.y, b.y, alpha), da = b.a - (b.pa || b.a);
    if (da > PI) da -= TAU; if (da < -PI) da += TAU;
    let a = started && !b.fin ? (b.pa || b.a) + da * alpha : b.a, d = v.disp.get(b.id);
    if (!d || absN(d.x - x) + absN(d.y - y) > 160) d = { x, y };
    else { let k = Math.min(1, dt * 22); d = { x: d.x + (x - d.x) * k, y: d.y + (y - d.y) * k } }
    v.disp.set(b.id, d); pos.set(b.id, { x: d.x, y: d.y, a, b });
  }
  // Arrivati: si allineano nella vaschetta sotto il traguardo, in ordine d'arrivo.
  let fins = s.balls.filter(b => b.fin).sort((a, b) => a.fin - b.fin);
  fins.forEach((b, i) => { let p = pos.get(b.id), tx = W / 2 + (i - (s.balls.length - 1) / 2) * 52, ty = C.total - 40 - 10 - R; let d = v.disp.get(b.id); d.x += (tx - d.x) * Math.min(1, dt * 4); d.y += (ty - d.y) * Math.min(1, dt * 4); p.x = d.x; p.y = d.y });
  // Telecamera
  let sc = scaleOf(v), viewH = v.h / sc, me = s.balls.find(b => b.id === ctx.uid), ranks = order(s);
  let focus = me && playing(v) && !me.fin ? me : ranks.find(b => !b.fin) || ranks[0];
  let target;
  if (m.stage === 'pinPick') { let k = clampN((now - m.pickAt) / 6500, 0, 1), e = k * k * (3 - 2 * k); target = lerp(C.total - viewH * .5, viewH * .42, e) }
  else if (!started) target = viewH * .42;
  else target = (pos.get(focus.id)?.y || 0) + viewH * .12;
  target = clampN(target, viewH * .5 - 60, C.total + 110 / sc - viewH * .5);
  let viewW = v.w / sc, tx = W / 2;
  if (viewW < W + 40) { let fx = started && focus && !focus.fin ? pos.get(focus.id)?.x ?? W / 2 : W / 2; tx = clampN(fx, viewW / 2 - 20, W - viewW / 2 + 20) }
  if (!v.camInit) { v.camY = target; v.camX = tx; v.camInit = true } else { v.camY += (target - v.camY) * Math.min(1, dt * (m.stage === 'pinPick' ? 8 : 4.5)); v.camX += (tx - v.camX) * Math.min(1, dt * 3) }
  v.shake = Math.max(0, v.shake - dt * 30);
  let dpr = v.dpr, ox = v.w / 2 - v.camX * sc + (v.shake ? (Math.random() - .5) * v.shake : 0), oy = v.h / 2 - v.camY * sc + (v.shake ? (Math.random() - .5) * v.shake : 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Sfondo fuori dal tavolo
  let bg = g.createLinearGradient(0, 0, 0, v.h); bg.addColorStop(0, '#0d0826'); bg.addColorStop(1, '#1d0f3d'); g.fillStyle = bg; g.fillRect(0, 0, v.w, v.h);
  sides(v, g, ts / 1000);
  g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
  let top = v.camY - viewH / 2 - 60, bot = v.camY + viewH / 2 + 60, time = ts / 1000;
  drawTable(v, g, C, s, top, bot, time, tt, sc);
  // Biglie (prima le ombre, poi le biglie, la mia per ultima)
  let list = [...pos.values()].filter(p => p.y > top - 60 && p.y < bot + 60 && (race || Number.isInteger(m.pinPicks?.[p.b.id])));
  list.sort((a, b) => (a.b.id === ctx.uid) - (b.b.id === ctx.uid));
  for (let p of list) { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(p.x + 7, p.y + 9, R * .95, R * .8, 0, 0, TAU); g.fill() }
  for (let p of list) trail(v, g, p);
  for (let p of list) marble(v, g, p.x, p.y, R, p.a, p.b.id, p.b.held > 0);
  for (let p of list) if (started || p.b.id === ctx.uid) tag(v, g, p, sc);
  effects(v, g, s, pos, dt, started);
  drawFx(v, g, dt);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Barra di avanzamento a destra
  rail(v, g, s, C);
  if (now - v.hudAt > 120) { v.hudAt = now; hud(v, s, now) }
  if (m.stage === 'pinRecap' && !v.recapShown) { v.recapShown = true; showConclusion(v, m.revealRows || pinRows(r, now)) }
}

// Fianchi del cabinato (si vedono su PC): luci che scorrono e stelline in parallasse.
function sides(v, g, time) {
  let sc = scaleOf(v), left = v.w / 2 - v.camX * sc, right = left + W * sc;
  if (left < 30 && right > v.w - 30) return;
  g.save();
  for (let i = 0; i < 60; i++) { let x = (i * 97.3) % v.w, y = ((i * 211.7 - v.camY * sc * (.15 + (i % 3) * .08)) % v.h + v.h) % v.h; if (x > left - 10 && x < right + 10) continue; g.fillStyle = i % 4 ? 'rgba(255,255,255,.35)' : 'rgba(255,211,110,.6)'; g.fillRect(x, y, 2, 2) }
  for (let [x, d] of [[left - 14, 1], [right + 14, -1]]) {
    if (x < -10 || x > v.w + 10) continue;
    let step = 26, off = (v.camY * sc) % step;
    for (let y = -off; y < v.h + step; y += step) { let k = Math.floor((y + v.camY * sc) / step), on = (k + Math.floor(time * 8) * d) % 4 === 0; g.fillStyle = on ? '#ffe27a' : 'rgba(255,139,216,.35)'; g.beginPath(); g.arc(x, y, on ? 4.5 : 3, 0, TAU); g.fill() }
  }
  g.restore();
}
// Tavolo: fondo a zone, pareti cromate, elementi di gioco.
function drawTable(v, g, C, s, top, bot, time, tt, sc) {
  for (let z of C.zones) {
    if (z.y1 < top || z.y0 > bot) continue;
    let [c0, c1, c2] = z.theme, a = Math.max(z.y0, top), b = Math.min(z.y1, bot);
    let gr = g.createLinearGradient(0, z.y0, 0, z.y1); gr.addColorStop(0, c0); gr.addColorStop(.5, c1); gr.addColorStop(1, c0);
    g.fillStyle = gr; g.fillRect(0, a, W, b - a);
    // Motivo a rombi luminosi
    g.fillStyle = c2 + '14';
    for (let y = Math.floor(a / 80) * 80; y < b; y += 80) for (let x = (y / 80) % 2 ? 40 : 0; x < W; x += 80) { g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.fill() }
    // Insegna della zona
    if (z.y0 > top - 120 && z.y0 < bot && z.id !== 'start') {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(WALL, z.y0, W - 2 * WALL, 34);
      g.fillStyle = c2; g.fillRect(WALL, z.y0, W - 2 * WALL, 3);
      g.font = '900 20px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(z.icon + '  ' + z.name + '  ' + z.icon, W / 2, z.y0 + 18);
    }
  }
  // Partenza: numeri delle corsie
  if (top < START_H) {
    g.font = '900 22px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < SLOTS; i++) { let x = WALL + 47 + i * 94; g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.roundRect?.(x - 40, 40, 80, 200, 14) ?? g.rect(x - 40, 40, 80, 200); g.fill(); g.fillStyle = '#ffe27a'; g.fillText(String(i + 1), x, 60) }
  }
  // Traguardo a scacchi
  if (C.finish > top && C.finish - 30 < bot) {
    for (let x = WALL, i = 0; x < W - WALL; x += 24, i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#1b1b2b' : '#fff7d6'; g.fillRect(x, C.finish - 12 + j * 12, 24, 12) }
    g.font = '1000 30px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.lineWidth = 6; g.strokeStyle = '#4b1a5a'; g.strokeText('🏁 TRAGUARDO 🏁', W / 2, C.finish - 24); g.fillStyle = '#ffe27a'; g.fillText('🏁 TRAGUARDO 🏁', W / 2, C.finish - 24);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(WALL, C.finish + 12, W - 2 * WALL, C.total - C.finish);
  }
  let list = [];
  for (let b = Math.floor(top / C.BK); b <= Math.floor(bot / C.BK); b++) for (let e of C.buckets.get(b) || []) list.push(e);
  let seen = new Set(), els = list.filter(e => !seen.has(e.i) && seen.add(e.i));
  // Corsie turbo sotto tutto
  for (let e of els) if (e.t === 'boost') boost(g, e, time);
  for (let e of els) if (e.t === 'cup') cup(g, e, s, tt);
  for (let e of els) if (e.t === 'seg' || e.t === 'sling') rod(g, e, s, tt, zoneAt(C, (e.y1 + e.y2) / 2));
  for (let e of els) if (e.t === 'peg') stud(g, e);
  for (let e of els) if (e.t === 'bump') bumper(g, e, s, tt, time);
  for (let e of els) if (e.t === 'spin') spinner(g, e, tt, zoneAt(C, e.y));
  for (let e of els) if (e.t === 'flip') flipper(g, e, s, tt);
}
const lit = (s, e, tt, n = 4) => { let f = s.flash[e.i]; return f !== undefined && tt - f < n && tt - f > -2 ? 1 - Math.max(0, tt - f) / n : 0 };
function rod(g, e, s, tt, z) {
  if (e.wall) {
    let x = e.x1, a = e.x1 < W / 2 ? 0 : W - WALL;
    let gr = g.createLinearGradient(a, 0, a + WALL, 0); gr.addColorStop(0, '#2a2140'); gr.addColorStop(.5, '#d9d4ee'); gr.addColorStop(1, '#4a3f6a');
    g.fillStyle = gr; g.fillRect(a, Math.max(e.y1, -400), WALL, e.y2 - e.y1); return;
  }
  let k = e.t === 'sling' ? lit(s, e, tt) : 0, base = e.t === 'sling' ? '#ff4f7b' : e.floor ? '#ffd36e' : e.divider ? '#bfb6ff' : z.theme[2];
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = e.r * 2 + 6; line(g, e.x1 + 3, e.y1 + 5, e.x2 + 3, e.y2 + 5);
  g.strokeStyle = e.t === 'sling' ? (k ? '#fff6a8' : '#fff') : '#2b2148'; g.lineWidth = e.r * 2 + 4; line(g, e.x1, e.y1, e.x2, e.y2);
  g.strokeStyle = k ? '#ffffff' : base; g.lineWidth = e.r * 2; line(g, e.x1, e.y1, e.x2, e.y2);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1.5, e.r * .5); line(g, e.x1, e.y1 - e.r * .45, e.x2, e.y2 - e.r * .45);
}
function line(g, a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke() }
function stud(g, e) {
  if (e.hump) { g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(e.x, e.y, e.r, 0, TAU); g.fill(); return }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(e.x + 3, e.y + 4, e.r + 1, 0, TAU); g.fill();
  let gr = g.createRadialGradient(e.x - e.r * .4, e.y - e.r * .4, 1, e.x, e.y, e.r + 1); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.45, '#c9c3e0'); gr.addColorStop(1, '#4b4466');
  g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, e.r, 0, TAU); g.fill();
}
function bumper(g, e, s, tt, time) {
  let k = lit(s, e, tt, 5), rr = e.r * (1 + k * .14);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(e.x + 4, e.y + 6, e.r + 4, 0, TAU); g.fill();
  if (k) { g.fillStyle = `rgba(255,240,150,${.35 * k})`; g.beginPath(); g.arc(e.x, e.y, rr + 22 * k, 0, TAU); g.fill() }
  g.fillStyle = '#2b1748'; g.beginPath(); g.arc(e.x, e.y, rr + 5, 0, TAU); g.fill();
  let gr = g.createRadialGradient(e.x - rr * .35, e.y - rr * .4, 2, e.x, e.y, rr); gr.addColorStop(0, k ? '#ffffff' : '#ffd1ea'); gr.addColorStop(.55, k ? '#ffe27a' : '#ff5fa8'); gr.addColorStop(1, '#8a1f5c');
  g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, rr, 0, TAU); g.fill();
  g.strokeStyle = k ? '#fff' : '#ffe27a'; g.lineWidth = 4; g.beginPath(); g.arc(e.x, e.y, rr * .62, 0, TAU); g.stroke();
  // lucine che girano
  for (let i = 0; i < 8; i++) { let a = i * TAU / 8 + time * 1.6; g.fillStyle = (i + Math.floor(time * 4)) % 2 ? '#fff6b0' : '#ff9bd2'; g.beginPath(); g.arc(e.x + Math.cos(a) * (rr + 1), e.y + Math.sin(a) * (rr + 1), 3, 0, TAU); g.fill() }
  g.fillStyle = '#fff'; g.font = `900 ${Math.round(rr * .7)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', e.x, e.y + 1);
}
function spinner(g, e, tt, z) {
  let a0 = spinAngle(e, tt);
  for (let k = 0; k < e.blades; k++) {
    let a = a0 + k * TAU / e.blades, x = e.x + Math.cos(a) * e.len, y = e.y + Math.sin(a) * e.len;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 20; line(g, e.x + 4, e.y + 6, x + 4, y + 6);
    g.strokeStyle = '#2b1748'; g.lineWidth = 19; line(g, e.x, e.y, x, y);
    g.strokeStyle = k % 2 ? z.theme[2] : '#ffffff'; g.lineWidth = 14; line(g, e.x, e.y, x, y);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 4; line(g, e.x + Math.cos(a + HPI) * 3, e.y + Math.sin(a + HPI) * 3, x + Math.cos(a + HPI) * 3, y + Math.sin(a + HPI) * 3);
  }
  let gr = g.createRadialGradient(e.x - 5, e.y - 5, 1, e.x, e.y, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#8b7fb8');
  g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, 15, 0, TAU); g.fill();
}
function flipper(g, e, s, tt) {
  let f = flipAngle(e, tt), c = Math.cos(f.a), sn = Math.sin(f.a), tx = e.x + e.side * c * e.len, ty = e.y + sn * e.len, nx = -sn * e.side, ny = c;
  let up = f.a < e.rest - .05;
  const shape = (dx, dy, grow) => {
    let r1 = 15 + grow, r2 = 9 + grow;
    g.beginPath(); g.arc(e.x + dx, e.y + dy, r1, 0, TAU); g.fill();
    g.beginPath(); g.arc(tx + dx, ty + dy, r2, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(e.x + dx + nx * r1, e.y + dy + ny * r1); g.lineTo(tx + dx + nx * r2, ty + dy + ny * r2); g.lineTo(tx + dx - nx * r2, ty + dy - ny * r2); g.lineTo(e.x + dx - nx * r1, e.y + dy - ny * r1); g.closePath(); g.fill();
  };
  g.fillStyle = 'rgba(0,0,0,.4)'; shape(4, 7, 0);
  g.fillStyle = '#2b1748'; shape(0, 0, 3);
  g.fillStyle = up ? '#fff3a0' : '#ff3d6e'; shape(0, 0, 0);
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.lineCap = 'round'; line(g, e.x - nx * 6, e.y - ny * 6, tx - nx * 3, ty - ny * 3);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(e.x, e.y, 6, 0, TAU); g.fill();
}
function boost(g, e, time) {
  let x0 = Math.min(e.x1, e.x2), x1 = Math.max(e.x1, e.x2), dir = e.ax > 0 ? 1 : -1, y = (e.y1 + e.y2) / 2;
  g.save(); g.globalAlpha = .55;
  for (let i = 0; i < 9; i++) {
    let f = ((i / 9 + time * .9 * 1) % 1), x = dir > 0 ? x0 + f * (x1 - x0) : x1 - f * (x1 - x0), yy = e.y1 + (e.y2 - e.y1) * ((x - Math.min(e.x1, e.x2)) / (x1 - x0)) * (dir > 0 ? 1 : 1);
    let slopeY = lerp(e.y1, e.y2, (x - x0) / (x1 - x0));
    if (dir < 0) slopeY = lerp(e.y1, e.y2, (x1 - x) / (x1 - x0));
    g.fillStyle = i % 2 ? '#ffd23f' : '#ff7b2f';
    g.beginPath(); g.moveTo(x + dir * 16, slopeY - 6 - 30); g.lineTo(x - dir * 4, slopeY - 22 - 30); g.lineTo(x - dir * 4, slopeY + 10 - 30); g.closePath(); g.fill();
  }
  g.restore();
}
function cup(g, e, s, tt) {
  let k = lit(s, e, tt, 10), busy = s.cups[e.i] > s.tick;
  g.fillStyle = '#0b0820'; g.beginPath(); g.arc(e.x, e.y, 26, 0, TAU); g.fill();
  g.strokeStyle = busy ? '#ffd36e' : k ? '#fff' : '#6ff7d6'; g.lineWidth = 5; g.beginPath(); g.arc(e.x, e.y, 28 + k * 6, 0, TAU); g.stroke();
  if (!busy) { g.font = '20px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🍀', e.x, e.y + 1) }
}
function marble(v, g, x, y, rad, a, id, held) {
  let col = v.ctx.color(id) || '#ffffff', im = v.imgs[id]?.img;
  g.save(); g.translate(x, y);
  g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.save(); g.clip();
  let gr = g.createRadialGradient(-rad * .3, -rad * .35, 1, 0, 0, rad); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, col); gr.addColorStop(1, shade(col, -.55));
  g.fillStyle = gr; g.fillRect(-rad, -rad, rad * 2, rad * 2);
  g.rotate(a);
  // Spirale di vetro colorato che gira con la biglia
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = rad * .18; g.beginPath(); g.arc(0, 0, rad * .78, .3, 2.2); g.stroke(); g.beginPath(); g.arc(0, 0, rad * .78, 3.4, 5.3); g.stroke();
  if (im && im.complete && im.naturalWidth && !im.failed) {
    let iw = im.naturalWidth, ih = im.naturalHeight, f = rad * 1.62 / Math.max(iw, ih);
    g.drawImage(im, -iw * f / 2, -ih * f / 2, iw * f, ih * f);
  } else { g.font = `${Math.round(rad * 1.05)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(v.imgs[id]?.icon || '★', 0, 1) }
  g.rotate(-a);
  // Vetro: bordo scuro, riflesso fisso (la luce non gira con la biglia)
  let rim = g.createRadialGradient(0, 0, rad * .55, 0, 0, rad); rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(10,0,30,.55)');
  g.fillStyle = rim; g.fillRect(-rad, -rad, rad * 2, rad * 2);
  let hi = g.createRadialGradient(-rad * .38, -rad * .45, 0, -rad * .38, -rad * .45, rad * .7); hi.addColorStop(0, 'rgba(255,255,255,.75)'); hi.addColorStop(.35, 'rgba(255,255,255,.22)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hi; g.fillRect(-rad, -rad, rad * 2, rad * 2);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(-rad * .42, -rad * .5, rad * .2, rad * .12, -.6, 0, TAU); g.fill();
  g.strokeStyle = col; g.lineWidth = 3.2; g.beginPath(); g.arc(0, 0, rad - 1, 0, TAU); g.stroke();
  if (held) { g.strokeStyle = '#ffd36e'; g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); g.arc(0, 0, rad + 7, 0, TAU); g.stroke(); g.setLineDash([]) }
  g.restore();
}
function shade(hex, k) {
  let m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#222';
  let n = parseInt(m[1], 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(x => Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k));
  return 'rgb(' + c.join(',') + ')';
}
function trail(v, g, p) {
  let b = p.b; if (b.fin || b.held) return;
  let sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (sp < 520) return;
  let col = v.ctx.color(b.id) || '#fff', n = 4;
  for (let i = 1; i <= n; i++) { let k = i / n; g.fillStyle = col; g.globalAlpha = .16 * (1 - k); g.beginPath(); g.arc(p.x - b.vx * .018 * i, p.y - b.vy * .018 * i, R * (1 - k * .3), 0, TAU); g.fill() }
  g.globalAlpha = 1;
}
function tag(v, g, p, sc) {
  let id = p.b.id, mine = id === v.ctx.uid, name = mine ? 'TU' : (v.r.players[id]?.name || '').replace(/^CPU /, '').slice(0, 9), fs = Math.round((mine ? 14 : 11) / Math.max(.4, sc));
  g.font = `900 ${fs}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom';
  let w = g.measureText(name).width + 12, y = p.y - R - 8;
  g.fillStyle = mine ? '#7ff3ff' : 'rgba(20,12,50,.78)'; g.beginPath(); g.roundRect ? g.roundRect(p.x - w / 2, y - fs - 4, w, fs + 6, 8) : g.rect(p.x - w / 2, y - fs - 4, w, fs + 6); g.fill();
  g.fillStyle = mine ? '#10183a' : (v.ctx.color(id) || '#fff'); g.fillText(name, p.x, y + 1);
  if (mine) { g.fillStyle = '#7ff3ff'; g.beginPath(); g.moveTo(p.x - 7, y + 1); g.lineTo(p.x + 7, y + 1); g.lineTo(p.x, y + 8); g.fill() }
}
// Effetti: scintille sugli urti, coriandoli all'arrivo, suoni.
function effects(v, g, s, pos, dt, started) {
  if (!started) return;
  for (let b of s.balls) {
    let last = v.lastHit.get(b.id) || { ht: b.ht, nt: b.nt, fin: b.fin, boost: b.boost };
    let p = pos.get(b.id), mine = b.id === v.ctx.uid;
    if (b.ht !== last.ht && b.ht > s.tick - 3) {
      let col = b.hk === 'bump' ? '#ffe27a' : b.hk === 'flip' ? '#ff7bc6' : b.hk === 'ball' ? '#ffffff' : b.hk === 'cupIn' || b.hk === 'cupOut' ? '#6ff7d6' : '#cfe8ff', n = b.hk === 'bump' || b.hk === 'sling' ? 14 : b.hk === 'ball' ? 8 : 6;
      for (let i = 0; i < n; i++) { let a = Math.random() * TAU, sp = 120 + Math.random() * 260; v.fx.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .45, max: .45, col, r: 3 + Math.random() * 3 }) }
      if (mine || Math.random() < .35) sfx(v, b.hk === 'bump' ? 'bump' : b.hk === 'sling' ? 'bounce' : b.hk === 'flip' ? 'bounce' : b.hk === 'cupIn' ? 'trap' : b.hk === 'cupOut' ? 'escape' : b.hk === 'ball' ? 'swap' : 'flip');
      if (mine && (b.hk === 'bump' || b.hk === 'flip')) v.shake = Math.max(v.shake, 6);
    }
    if (b.nt !== last.nt && b.nt > s.tick - 3) { for (let i = 0; i < 10; i++) v.fx.push({ x: p.x - b.nd * 18, y: p.y + 8, vx: -b.nd * (80 + Math.random() * 160), vy: Math.random() * 120 - 30, life: .4, max: .4, col: '#ffffffcc', r: 4 }); if (mine) sfx(v, 'dash') }
    if (b.boost !== last.boost && b.boost > s.tick - 2 && Math.random() < .5) v.fx.push({ x: p.x, y: p.y, vx: -b.vx * .3, vy: -b.vy * .3, life: .3, max: .3, col: '#ffd23f', r: 5 });
    if (b.fin && !last.fin) {
      for (let i = 0; i < 40; i++) { let a = Math.random() * TAU, sp = 150 + Math.random() * 380; v.fx.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, life: 1.1, max: 1.1, col: ['#ffe27a', '#ff7bc6', '#7ff3ff', '#7dffa8'][i % 4], r: 4, conf: 1 }) }
      let place = s.balls.filter(x => x.fin && x.fin <= b.fin).length;
      if (mine) { banner(v, '🏁 Sei arrivato ' + ord(place) + '!', 2200, 'good'); sfx(v, 'finish') } else banner(v, '🏁 ' + (v.r.players[b.id]?.name || 'Concorrente') + ' arriva ' + ord(place), 1300);
    }
    v.lastHit.set(b.id, { ht: b.ht, nt: b.nt, fin: b.fin, boost: b.boost });
  }
}
function drawFx(v, g, dt) {
  v.fx = v.fx.filter(f => (f.life -= dt) > 0);
  if (v.fx.length > 400) v.fx.splice(0, v.fx.length - 400);
  for (let f of v.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.conf ? 500 : 300) * dt; g.globalAlpha = Math.max(0, f.life / f.max); g.fillStyle = f.col; if (f.conf) g.fillRect(f.x - f.r, f.y - f.r / 2, f.r * 2, f.r); else { g.beginPath(); g.arc(f.x, f.y, f.r, 0, TAU); g.fill() } }
  g.globalAlpha = 1;
}
// Barra verticale con la posizione di tutti lungo il percorso.
function rail(v, g, s, C) {
  let x = v.w - 16, y0 = 70, y1 = v.h - (playing(v) ? 110 : 30); if (y1 - y0 < 120) return;
  g.fillStyle = 'rgba(10,6,30,.6)'; g.beginPath(); g.roundRect ? g.roundRect(x - 7, y0 - 8, 14, y1 - y0 + 16, 7) : g.rect(x - 7, y0 - 8, 14, y1 - y0 + 16); g.fill();
  for (let z of C.zones) { let a = y0 + (z.y0 / C.finish) * (y1 - y0), b = y0 + Math.min(1, z.y1 / C.finish) * (y1 - y0); g.fillStyle = z.theme[2]; g.globalAlpha = .55; g.fillRect(x - 3, a, 6, Math.max(1, b - a - 1)) }
  g.globalAlpha = 1;
  let list = [...s.balls].sort((a, b) => (a.id === v.ctx.uid) - (b.id === v.ctx.uid));
  for (let b of list) {
    let d = v.disp.get(b.id), y = y0 + clampN((b.fin ? C.finish : d?.y ?? b.y) / C.finish, 0, 1) * (y1 - y0), mine = b.id === v.ctx.uid;
    g.fillStyle = v.ctx.color(b.id) || '#fff'; g.strokeStyle = mine ? '#7ff3ff' : '#120b2c'; g.lineWidth = mine ? 3 : 2;
    g.beginPath(); g.arc(x, y, mine ? 8 : 6, 0, TAU); g.fill(); g.stroke();
  }
}
function hud(v, s, now) {
  let r = v.r, ctx = v.ctx, m = r.mini, st = v.stage, q = sel => st.querySelector(sel);
  let set = (sel, val) => { let el = q(sel) || st.closest('.pb-wrap')?.querySelector(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let ranks = order(s), me = s.balls.find(b => b.id === ctx.uid), started = m.stage !== 'pinPick' && now >= m.startsAt;
  let tms = me?.fin ? me.fin * DT : started ? Math.min(PIN_MS, now - m.startsAt) : 0;
  set('#pb-clock', fmt(tms)); set('#pb-mclock', fmt(tms).slice(0, 5));
  if (me) { set('#pb-pos', ranks.indexOf(me) + 1); set('#pb-of', '/' + ranks.length) } else { q('#pb-posbox').style.display = 'none' }
  let focus = me && playing(v) && !me.fin ? me : ranks.find(b => !b.fin) || ranks[0], z = zoneAt(v.C, v.disp.get(focus?.id)?.y ?? focus?.y ?? 0);
  let zEl = q('#pb-zone span'); if (zEl && zEl.textContent !== z.icon + ' ' + z.name) zEl.textContent = z.icon + ' ' + z.name;
  if (started && me && playing(v) && z.id !== v.zoneSeen) { if (v.zoneSeen && z.id !== 'start' && z.id !== 'finale' || z.id === 'finale' && v.zoneSeen) banner(v, z.icon + ' ' + z.name, 1300, 'zone'); v.zoneSeen = z.id }
  // Conto alla rovescia
  let cEl = q('#pb-count');
  if (m.stage === 'pinRace') {
    let left = m.startsAt - now, n = left > 0 ? Math.ceil(left / 1000) : now < m.startsAt + 700 ? 0 : -1;
    if (n !== v.count) { v.count = n; if (n > 3 || n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = '<span>' + (n ? n : 'VIA!') + '</span>'; sfx(v, n ? 'count' : 'go') } }
  } else cEl.style.display = 'none';
  // Pulsanti con ricarica
  if (me && playing(v)) {
    let cd = me.fin ? 1 : clampN(me.cd / NUDGE_CD, 0, 1), last = v.pending.at(-1)?.tick; if (last && curTick(v) < last) cd = 1;
    for (let id of ['#pb-left', '#pb-right']) { let b = q(id); b.style.setProperty('--cd', Math.round(cd * 100) + '%'); b.classList.toggle('wait', cd > 0 || !racing(v)) }
  }
  if (m.stage === 'pinPick') { let t = q('#pb-ptimer'); if (t) t.style.setProperty('--t', clampN((m.pickUntil - now) / PICK_MS, 0, 1) * 100 + '%'); pickPanel(v) }
  else if (q('#pb-pick').style.display !== 'none') pickPanel(v);
  let box = st.closest('.pb-wrap')?.querySelector('#pb-ranks');
  if (box) {
    let html = ranks.map((b, i) => `<div class="pb-rank ${b.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(b.id)}"><span>${i + 1}°</span>${avatar(v, b.id)}<b>${esc(r.players[b.id]?.name || 'Concorrente')}${b.id === ctx.uid ? ' (tu)' : ''}</b><em>${b.fin ? fmt(b.fin * DT).slice(0, 5) : Math.round(clampN(b.y / v.C.finish, 0, 1) * 100) + '%'}</em></div>`).join('');
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html }
  }
}
function banner(v, text, ms = 1200, kind = '') {
  let b = v.stage.querySelector('#pb-banner'); b.className = 'pb-banner ' + kind; b.textContent = text; b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function sfx(v, name) { try { v.ctx.sfx?.(name) } catch { } }
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + RECAP, medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">CORSA TERMINATA · FLIPPER FORTUNATO</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Concorrente')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.arrived ? fmt(x.time) : Math.round((x.progress || 0) * 100) + '% percorso'}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); sfx(v, 'win');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
