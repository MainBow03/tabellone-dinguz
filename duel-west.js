// Star Party · Duelli fortunati — Duello western al tramonto (regole condivise).
// Simulazione deterministica a tick da 50 ms: ogni dispositivo la ricalcola dagli stessi comandi.
// Niente Math.random e niente funzioni trigonometriche nella simulazione: seni e coseni arrivano da una
// tabella arrotondata, gli angoli dei bot da un'approssimazione con sole + − × ÷ (uguale su tutti i browser).
//
// Partita al meglio dei 3 round. Ogni round: slot machine (3 s, arma e potere a sorpresa per ciascuno),
// duello (max 30 s) e pausa (2,5 s). Vince il round chi azzera l'avversario o, allo scadere, chi ha più cuori.

export const DW = { W: 900, H: 540, DT: 50, SLOT: 100, FIGHT: 600, END: 50, ROUNDS: 3, WIN: 2, HP: 4, R: 15, SPEED: 150, YAW: 256 };
DW.ROUND = DW.SLOT + DW.FIGHT + DW.END;
DW.TICKS = DW.ROUND * DW.ROUNDS;
DW.MS = DW.TICKS * DW.DT;
// 14 bit come gli altri giochi in tempo reale (le regole del Realtime Database accettano fino a 16383).
DW.MASK_MAX = 16383;

const YAW = DW.YAW, HALF = YAW / 2;
export const COS = new Float64Array(YAW), SIN = new Float64Array(YAW);
for (let i = 0; i < YAW; i++) { let a = i * Math.PI * 2 / YAW; COS[i] = Math.round(Math.cos(a) * 1e9) / 1e9; SIN[i] = Math.round(Math.sin(a) * 1e9) / 1e9 }

// Armi (tick da 50 ms). spread = passi di mira tra i pallini della doppietta.
export const GUNS = {
  rev: { name: 'Revolver', icon: '🔫', desc: '6 colpi, 1 cuore a colpo', mag: 6, cool: 8, reload: 30, dmg: 1, range: 720, pellets: 1, assist: .035 },
  dual: { name: 'Due pistole', icon: '🔫', desc: '12 colpi rapidissimi', mag: 12, cool: 4, reload: 44, dmg: 1, range: 620, pellets: 1, assist: .03 },
  shot: { name: 'Doppietta', icon: '💥', desc: 'Da vicino fa malissimo', mag: 2, cool: 12, reload: 34, dmg: 1, range: 300, pellets: 5, spread: 2, assist: .012, maxDmg: 3 },
  rifle: { name: 'Winchester', icon: '🎯', desc: '2 cuori a colpo, da lontano', mag: 5, cool: 16, reload: 40, dmg: 2, range: 1300, pellets: 1, assist: .02 }
};
export const POWERS = {
  tnt: { name: 'Dinamite', icon: '🧨', desc: '2 candelotti da lanciare', uses: 2 },
  armor: { name: 'Corazza', icon: '🛡️', desc: '+2 cuori per questo round', uses: 0 },
  spurs: { name: 'Speroni d’oro', icon: '👢', desc: 'Corri molto più veloce', uses: 0 },
  shoe: { name: 'Ferro di cavallo', icon: '🍀', desc: 'Il primo colpo ti manca', uses: 0 },
  soda: { name: 'Sarsaparilla', icon: '🥤', desc: 'Bevila: +2 cuori', uses: 1 }
};
export const GUN_LIST = Object.keys(GUNS), POWER_LIST = Object.keys(POWERS);

// Strada principale della città: ostacoli simmetrici (stessa copertura per tutti e due).
// t:'b' = scatola allineata agli assi (x,y = centro), t:'c' = cerchio.
export const OBST = [
  { k: 'hay', t: 'b', x: 450, y: 270, w: 120, h: 36 },
  { k: 'wagon', t: 'b', x: 450, y: 92, w: 180, h: 62 },
  { k: 'tank', t: 'c', x: 450, y: 450, r: 34 },
  { k: 'barrels', t: 'c', x: 300, y: 178, r: 18 }, { k: 'barrels', t: 'c', x: 600, y: 362, r: 18 },
  { k: 'barrels', t: 'c', x: 300, y: 362, r: 18 }, { k: 'barrels', t: 'c', x: 600, y: 178, r: 18 },
  { k: 'crates', t: 'b', x: 210, y: 116, w: 46, h: 46 }, { k: 'crates', t: 'b', x: 690, y: 424, w: 46, h: 46 },
  { k: 'crates', t: 'b', x: 210, y: 424, w: 46, h: 46 }, { k: 'crates', t: 'b', x: 690, y: 116, w: 46, h: 46 },
  { k: 'pole', t: 'c', x: 150, y: 185, r: 8 }, { k: 'pole', t: 'c', x: 750, y: 355, r: 8 }
];
export const BOUND = { x0: 20, x1: DW.W - 20, y0: 26, y1: DW.H - 26 };
export const SPAWN = [{ x: 70, y: 270, yaw: 0 }, { x: DW.W - 70, y: 270, yaw: HALF }];

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; return (h >>> 0) / 4294967296 }

// Esito della slot machine: arma e potere di ogni duellante, per round.
export function dwLoadout(key, round, idx) {
  let g = GUN_LIST[Math.floor(hash(key + '|g|' + round + '|' + idx) * GUN_LIST.length)];
  let p = POWER_LIST[Math.floor(hash(key + '|p|' + round + '|' + idx) * POWER_LIST.length)];
  return { gun: g, power: p };
}

// Maschera: bit 0-3 movimento (0 = fermo, 1-8 = direzioni, 9 = ricarica), bit 4 spara, bit 5 potere, bit 6-13 sguardo (256 passi).
export function dwMask(fwd, side, fire, item, reload, yaw) {
  let y = ((Math.round(yaw) % YAW) + YAW) % YAW, f = fwd > .3 ? 1 : fwd < -.3 ? -1 : 0, sd = side > .3 ? 1 : side < -.3 ? -1 : 0;
  let mv = reload ? 9 : ((f + 1) * 3 + (sd + 1) + 5) % 9;
  return mv | (fire ? 16 : 0) | (item ? 32 : 0) | (y << 6);
}
export function dwDecode(mask) {
  let mv = mask & 15, code = (mv + 4) % 9, move = mv <= 8;
  return { fwd: move ? Math.floor(code / 3) - 1 : 0, side: move ? code % 3 - 1 : 0, fire: !!(mask & 16), item: !!(mask & 32), reload: mv === 9, yaw: (mask >>> 6) & 255 };
}

// Angolo (in passi da 0 a 1023) con sole operazioni elementari.
export function dwYawOf(dx, dy) {
  if (dx === 0 && dy === 0) return 0;
  let ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy, z = ax > ay ? ay / ax : ax / ay, z2 = z * z;
  let a = z * (0.9998660 + z2 * (-0.3302995 + z2 * (0.1801410 + z2 * (-0.0851330 + z2 * 0.0208351))));
  if (ay > ax) a = 1.5707963267948966 - a;
  if (dx < 0) a = 3.141592653589793 - a;
  if (dy < 0) a = -a;
  let i = Math.round(a / 6.283185307179586 * YAW);
  return ((i % YAW) + YAW) % YAW;
}
const wrap = d => { d = ((d % YAW) + YAW) % YAW; return d >= HALF ? d - YAW : d };

// --- Geometria ---
function rayBox(ox, oy, dx, dy, b) {
  let x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2, tmin = 0, tmax = Infinity;
  if (dx === 0) { if (ox < x0 || ox > x1) return Infinity } else { let a = (x0 - ox) / dx, c = (x1 - ox) / dx; if (a > c) [a, c] = [c, a]; tmin = Math.max(tmin, a); tmax = Math.min(tmax, c) }
  if (dy === 0) { if (oy < y0 || oy > y1) return Infinity } else { let a = (y0 - oy) / dy, c = (y1 - oy) / dy; if (a > c) [a, c] = [c, a]; tmin = Math.max(tmin, a); tmax = Math.min(tmax, c) }
  return tmax >= tmin && tmax > 0 ? tmin : Infinity;
}
function rayCircle(ox, oy, dx, dy, cx, cy, r) {
  let fx = ox - cx, fy = oy - cy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  let disc = b * b - c; if (disc < 0) return Infinity;
  let t = -b - Math.sqrt(disc); return t > 0 ? t : Infinity;
}
// Distanza lungo il raggio fino al primo ostacolo o al bordo della strada.
export function dwRay(ox, oy, dx, dy) {
  let best = Infinity;
  for (let o of OBST) { let t = o.t === 'b' ? rayBox(ox, oy, dx, dy, o) : rayCircle(ox, oy, dx, dy, o.x, o.y, o.r); if (t < best) best = t }
  if (dx > 0) best = Math.min(best, (DW.W - ox) / dx); else if (dx < 0) best = Math.min(best, -ox / dx);
  if (dy > 0) best = Math.min(best, (DW.H - oy) / dy); else if (dy < 0) best = Math.min(best, -oy / dy);
  return best;
}
export function dwSees(a, b) {
  let dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 1) return true;
  return dwRay(a.x, a.y, dx / d, dy / d) >= d - DW.R;
}
function collide(p) {
  let R = DW.R;
  for (let o of OBST) {
    if (o.t === 'c') {
      let dx = p.x - o.x, dy = p.y - o.y, d2 = dx * dx + dy * dy, m = o.r + R;
      if (d2 < m * m) { let d = Math.sqrt(d2) || 1; p.x = o.x + dx / d * m; p.y = o.y + dy / d * m }
    } else {
      let hx = o.w / 2, hy = o.h / 2, cx = Math.max(o.x - hx, Math.min(o.x + hx, p.x)), cy = Math.max(o.y - hy, Math.min(o.y + hy, p.y)), dx = p.x - cx, dy = p.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < R * R) {
        if (d2 > 0) { let d = Math.sqrt(d2); p.x = cx + dx / d * R; p.y = cy + dy / d * R }
        else { let l = p.x - (o.x - hx), rr = o.x + hx - p.x, u = p.y - (o.y - hy), dd = o.y + hy - p.y, mn = Math.min(l, rr, u, dd); if (mn === l) p.x = o.x - hx - R; else if (mn === rr) p.x = o.x + hx + R; else if (mn === u) p.y = o.y - hy - R; else p.y = o.y + hy + R }
      }
    }
  }
  p.x = Math.max(BOUND.x0, Math.min(BOUND.x1, p.x)); p.y = Math.max(BOUND.y0, Math.min(BOUND.y1, p.y));
}

// --- Stato ---
function arm(s, p, i) {
  let sp = SPAWN[i], lo = dwLoadout(s.key, s.round, i), g = GUNS[lo.gun], pw = POWERS[lo.power];
  Object.assign(p, { x: sp.x, y: sp.y, yaw: sp.yaw, gun: lo.gun, power: lo.power, maxHp: DW.HP + (lo.power === 'armor' ? 2 : 0), ammo: g.mag, cool: 0, reload: 0, uses: pw.uses, shoe: lo.power === 'shoe' ? 1 : 0, flash: 0, drink: 0, icool: 0, lastItem: false, bside: i ? -1 : 1, bx: sp.x, by: sp.y });
  p.hp = p.maxHp;
}
export function dwInitial(ids, key) {
  let s = { key, tick: 0, round: 1, phase: 'slot', pt: 0, done: false, ev: [], evn: 0, tnt: [], rounds: [], players: ids.map(id => ({ id, wins: 0, landed: 0, taken: 0, hpSum: 0, mask: 0 })) };
  s.players.forEach((p, i) => arm(s, p, i));
  return s;
}
function ev(s, k, o) { s.ev.push({ n: ++s.evn, t: s.tick, k, ...o }); if (s.ev.length > 40) s.ev.splice(0, s.ev.length - 40) }

function hurt(s, q, dmg, by) {
  if (q.hp <= 0) return;
  if (q.shoe > 0) { q.shoe = 0; ev(s, 'lucky', { id: q.id, x: q.x, y: q.y }); return }
  let d = Math.min(q.hp, dmg); q.hp -= d; q.taken += d; q.flash = 6;
  if (by && by !== q) by.landed += d;
  ev(s, 'hit', { id: q.id, by: by?.id || '', dmg: d, x: q.x, y: q.y });
}

function fire(s, p, q) {
  let g = GUNS[p.gun], ox = p.x + COS[p.yaw] * 10, oy = p.y + SIN[p.yaw] * 10, total = 0, shots = [];
  for (let k = 0; k < g.pellets; k++) {
    let off = g.pellets > 1 ? (k - (g.pellets - 1) / 2) * g.spread : 0, y = ((p.yaw + off) % YAW + YAW) % YAW, dx = COS[y], dy = SIN[y];
    let wall = Math.min(dwRay(ox, oy, dx, dy), g.range), end = wall, hit = false;
    if (q.hp > 0) {
      let rx = q.x - ox, ry = q.y - oy, u = rx * dx + ry * dy;
      if (u > 0 && u < wall) { let perp2 = rx * rx + ry * ry - u * u, rad = DW.R + 3 + u * g.assist; if (perp2 < rad * rad) { hit = true; end = u } }
    }
    if (hit && total < (g.maxDmg || 99)) total += g.dmg;
    shots.push([Math.round(ox + dx * end), Math.round(oy + dy * end), hit ? 1 : 0]);
  }
  ev(s, 'shot', { id: p.id, gun: p.gun, x: Math.round(ox), y: Math.round(oy), to: shots });
  if (total) hurt(s, q, total, p);
}

function bot(s, p, q, t, h) {
  let a = h.prof(p.id), skill = a.skill, dx = q.x - p.x, dy = q.y - p.y, dist = Math.sqrt(dx * dx + dy * dy) || 1;
  let want = dwYawOf(dx, dy), err = Math.round((h.roll(a, Math.floor(t / 12), 31) - .5) * (18 - 15 * skill));
  let diff = wrap(want + err - p.yaw), rate = Math.round(2 + 6.5 * skill), yaw = (p.yaw + Math.max(-rate, Math.min(rate, diff)) + YAW) % YAW;
  if (s.phase !== 'fight') return dwMask(0, 0, false, false, false, yaw);
  let g = GUNS[p.gun], los = dwSees(p, q), pref = p.gun === 'shot' ? 110 : p.gun === 'rifle' ? 420 : p.gun === 'dual' ? 230 : 290;
  if (t % 10 === 0) { if (Math.abs(p.x - p.bx) + Math.abs(p.y - p.by) < 5) p.bside = -p.bside; p.bx = p.x; p.by = p.y }
  let block = Math.floor(t / (22 + Math.round(24 * a.tempo)));
  if (h.roll(a, block, 32) < .12) p.bside = -p.bside;
  let fwd = !los ? 1 : dist > pref + 70 ? 1 : dist < pref - 70 ? -1 : 0, side = h.roll(a, block, 35) < .2 + .5 * a.aggression || !los ? p.bside : 0;
  p.seen = los ? (p.seen || 0) + 1 : 0;
  let aim = Math.abs(wrap(want - p.yaw)), shoot = los && p.seen > 4 + Math.round(10 * (1 - skill)) && dist < g.range && aim < 3 + 6 * (1 - skill) && p.reload === 0 && !h.attn(a, t) && h.roll(a, t, 33) < .18 + .37 * skill;
  let item = (p.power === 'tnt' && p.uses > 0 && dist > 110 && dist < 240 && aim < 10 && h.roll(a, Math.floor(t / 15), 34) < .3) || (p.power === 'soda' && p.uses > 0 && p.hp <= 2 && p.hp < p.maxHp);
  let reload = !los && p.ammo < GUNS[p.gun].mag;
  return dwMask(fwd, side, shoot, item && !p.lastItem, reload, yaw);
}

function endRound(s, winner) {
  for (let p of s.players) p.hpSum += Math.max(0, p.hp);
  let w = s.players.find(p => p.id === winner); if (w) w.wins++;
  s.rounds.push({ round: s.round, winner: winner || '', hp: s.players.map(p => p.hp) });
  s.phase = 'end'; s.pt = 0; s.tnt = [];
  ev(s, 'round', { id: winner || '', round: s.round });
}

// h = { cpu(id,t), prof(id), roll(profile,event,salt), attn(profile,t) }
export function dwStep(s, maps, h) {
  if (s.done) return s;
  let t = ++s.tick, P = s.players;
  for (let p of P) { let m = h.cpu(p.id, t) ? null : maps.get(p.id)?.get(t); if (m !== undefined && m !== null) p.mask = m }
  if (s.phase === 'slot') {
    for (let p of P) { if (!h.cpu(p.id, t)) p.yaw = dwDecode(p.mask).yaw }
    if (++s.pt >= DW.SLOT) { s.phase = 'fight'; s.pt = 0; ev(s, 'draw', { round: s.round }) }
  } else if (s.phase === 'fight') {
    s.pt++;
    let dt = DW.DT / 1000;
    // L'ordine si alterna a ogni tick: nessuno dei due spara sempre per primo.
    for (let k = 0; k < P.length; k++) {
      let i = t % 2 ? 1 - k : k, p = P[i], q = P[1 - i];
      if (p.hp <= 0) continue;
      let mask = h.cpu(p.id, t) ? bot(s, p, q, t, h) : p.mask, a = dwDecode(mask), g = GUNS[p.gun];
      p.yaw = a.yaw;
      if (p.cool > 0) p.cool--; if (p.flash > 0) p.flash--; if (p.drink > 0) p.drink--; if (p.icool > 0) p.icool--;
      if (p.reload > 0 && --p.reload === 0) p.ammo = g.mag;
      // Movimento relativo allo sguardo: avanti/indietro e passo laterale.
      let c = COS[p.yaw], sn = SIN[p.yaw], mx = c * a.fwd - sn * a.side, my = sn * a.fwd + c * a.side, l = Math.sqrt(mx * mx + my * my);
      if (l > 0) { let sp = DW.SPEED * (p.power === 'spurs' ? 1.32 : 1) * (a.fwd < 0 ? .85 : 1) * (p.drink > 0 ? .6 : 1) * dt; p.x += mx / l * sp; p.y += my / l * sp; collide(p) }
      if (a.reload && p.reload === 0 && p.ammo < g.mag) { p.reload = g.reload; ev(s, 'reload', { id: p.id }) }
      if (a.fire && p.cool === 0 && p.reload === 0 && p.drink === 0 && p.ammo > 0) {
        p.ammo--; p.cool = g.cool; fire(s, p, q);
        if (p.ammo === 0) { p.reload = g.reload; ev(s, 'reload', { id: p.id }) }
      }
      if (a.item && !p.lastItem && p.uses > 0 && p.drink === 0 && p.icool === 0) {
        p.icool = 16;
        if (p.power === 'tnt') {
          let far = Math.max(30, Math.min(230, dwRay(p.x, p.y, c, sn) - 12));
          p.uses--; s.tnt.push({ id: p.id, fx: Math.round(p.x), fy: Math.round(p.y), x: Math.round(p.x + c * far), y: Math.round(p.y + sn * far), t0: t, at: t + 24 });
          ev(s, 'throw', { id: p.id });
        } else if (p.power === 'soda') { p.uses--; p.drink = 12; p.hp = Math.min(p.maxHp, p.hp + 2); ev(s, 'drink', { id: p.id }) }
      }
      p.lastItem = a.item;
    }
    for (let b of s.tnt) if (b.at === t) {
      ev(s, 'boom', { id: b.id, x: b.x, y: b.y });
      let owner = P.find(p => p.id === b.id);
      for (let p of P) { let dx = p.x - b.x, dy = p.y - b.y; if (dx * dx + dy * dy < 85 * 85) hurt(s, p, 2, owner) }
    }
    s.tnt = s.tnt.filter(b => b.at > t);
    let dead = P.filter(p => p.hp <= 0);
    if (dead.length) endRound(s, dead.length === 1 ? P.find(p => p.hp > 0).id : '');
    else if (s.pt >= DW.FIGHT) { let [a, b] = P; endRound(s, a.hp > b.hp ? a.id : b.hp > a.hp ? b.id : '') }
  } else if (s.phase === 'end') {
    if (++s.pt >= DW.END) {
      if (P.some(p => p.wins >= DW.WIN) || s.round >= DW.ROUNDS) s.done = true;
      else { s.round++; s.phase = 'slot'; s.pt = 0; P.forEach((p, i) => arm(s, p, i)); ev(s, 'slot', { round: s.round }) }
    }
  }
  if (t >= DW.TICKS) s.done = true;
  return s;
}

// Classifica del duello: round vinti, poi cuori rimasti in tutti i round, poi danni inflitti.
export function dwRank(s, tieBreak) {
  let rows = s.players.slice().sort((a, b) => b.wins - a.wins || b.hpSum - a.hpSum || b.landed - a.landed || tieBreak(a.id) - tieBreak(b.id));
  let [a, b] = rows, tie = a.wins === b.wins && a.hpSum === b.hpSum && a.landed === b.landed;
  return { rows, tie };
}
