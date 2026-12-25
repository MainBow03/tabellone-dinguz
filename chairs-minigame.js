// Star Party · Il Quiz delle Sedie
// Gameshow a turni. Tutti i concorrenti partono seduti su una sedia idraulica al livello 0; la sedia può salire
// fino al livello 12. Sul maxi-schermo c'è un tabellone di caselle coperte (30 fino a 4 giocatori, 4 in più per
// ogni giocatore oltre il quarto). A ogni turno il riflettore sceglie a caso un concorrente ancora in gara, che
// scopre una casella: +1, +2, +3, −1, −1 a un avversario, +2 a te e a un amico, +2 a tutti, scambi di sedia e
// altre sorprese. La sedia sale o scende di conseguenza (mai sotto lo 0). Chi arriva al livello 12 conquista la
// prossima posizione; si continua finché resta un solo concorrente sotto la cima oppure finiscono le caselle.
// Turni come Star Card: azioni Firestore chairsPick / chairsTarget (concorrente di turno) e chairsAdvance
// (host: intro, riflettore, CPU, tempo scaduto, fine). Nessuna regola Firebase nuova.
// Grafica 3D (studio televisivo con le sedie su pistoni) e tabellone interattivo in HTML.
import { wearOutfit, outfitOf } from './outfit-3d.js?v=7';

export const CHAIRS_MS = 900000;
export const CHAIRS_TOP = 12;
const INTRO_MS = 7600, SPIN_MS = 1900, PICK_MS = 15000, TARGET_MS = 12000, CPU_PICK = 1200, CPU_TARGET = 1100, REVEAL_MS = 1200, SHOW_MS = 2300, ARRIVE_MS = 1800, RECAP_MS = 7500, MAX_TURNS = 400;
const check = (x, m) => { if (!x) throw Error(m) };

// Effetti delle caselle. self = al concorrente di turno, tgt = a un concorrente a scelta, all = a tutti,
// others = a tutti gli altri, last = agli ultimi in classifica, swap = scambio di livello con chi si sceglie.
export const CHAIR_FX = [
  { k: 'p1', icon: '⬆️', big: '+1', name: 'Sali di 1', self: 1, w: 5 },
  { k: 'p2', icon: '⏫', big: '+2', name: 'Sali di 2', self: 2, w: 4.6 },
  { k: 'p3', icon: '🚀', big: '+3', name: 'Sali di 3', self: 3, w: 3 },
  { k: 'p5', icon: '🌟', big: '+5', name: 'Super salto: sali di 5', self: 5, w: 0 },
  { k: 'm1', icon: '⬇️', big: '−1', name: 'Scendi di 1', self: -1, w: 2 },
  { k: 'm2', icon: '⏬', big: '−2', name: 'Scendi di 2', self: -2, w: .7 },
  { k: 't1', icon: '👇', big: '−1', name: '−1 a chi vuoi tu', tgt: -1, w: 2 },
  { k: 't2', icon: '💥', big: '−2', name: '−2 a chi vuoi tu', tgt: -2, w: .7 },
  { k: 'pp', icon: '🤝', big: '+2 +2', name: '+2 a te e a chi vuoi tu', self: 2, tgt: 2, w: 1.8 },
  { k: 'all2', icon: '🎉', big: '+2', name: '+2 a tutti', all: 2, w: 1.5 },
  { k: 'all1', icon: '🎊', big: '+1', name: '+1 a tutti', all: 1, w: 1.3 },
  { k: 'p3t', icon: '😈', big: '+3 −1', name: '+3 a te, −1 a chi vuoi tu', self: 3, tgt: -1, w: 1.4 },
  { k: 'steal', icon: '🦹', big: '+1 −1', name: 'Furto: +1 a te, −1 a chi vuoi tu', self: 1, tgt: -1, w: 1.8 },
  { k: 'swap', icon: '🔄', big: '⇄', name: 'Scambio di sedia con chi vuoi tu (oppure rifiuti e sali di 1)', swap: true, w: .8 },
  { k: 'oth', icon: '🌧️', big: '−1', name: '−1 a tutti gli altri', others: -1, w: .8 },
  { k: 'bomb', icon: '💣', big: '−1', name: 'Bomba: −1 a tutti, te compreso', all: -1, w: .5 },
  { k: 'help', icon: '🙌', big: '+2', name: 'Aiuto del pubblico: +2 agli ultimi', last: 2, w: 1 },
  { k: 'none', icon: '🙈', big: '0', name: 'Peccato! Casella vuota', w: .9 }
];
const FX = Object.fromEntries(CHAIR_FX.map((e, i) => [e.k, i]));
// Le caselle chieste da simo ci sono sempre almeno una volta.
// Il +5 ha peso 0: c'è sempre, ma una sola volta in tutto il tabellone.
const MUST = ['p1', 'p2', 'p3', 'm1', 't1', 'pp', 'all2', 'p3t', 'p5'];
export const CHAIRS_REFUSE = '-';
export const chairsTileCount = n => 30 + 4 * Math.max(0, n - 4);
export const chairsNeedsTarget = e => !!(e.tgt || e.swap);

function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { let j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const active = d => d.ids.filter(id => !d.rank[id]);
const closed = d => d.open.map((o, i) => o ? -1 : i).filter(i => i >= 0);
export const chairsActive = active;
export const chairsClosed = closed;
export function chairsTargets(d, id) { return active(d).filter(x => x !== id) }
function event(d, now, e, delay = 0) { d.evn = (d.evn || 0) + 1; d.ev.push({ ...e, k: d.evn, at: now + delay }); if (d.ev.length > 12) d.ev.splice(0, d.ev.length - 12) }

function makeTiles(n, rnd) {
  let total = chairsTileCount(n), tiles = MUST.map(k => FX[k]), sum = CHAIR_FX.reduce((a, e) => a + e.w, 0);
  while (tiles.length < total) { let x = rnd() * sum, i = 0; for (; i < CHAIR_FX.length - 1; i++) { x -= CHAIR_FX[i].w; if (x < 0) break } tiles.push(i) }
  return shuffle(tiles, rnd);
}

export function chairsStart(r, now) {
  let n = r.order.length;
  check(n >= 2 && n <= 8, 'Il Quiz delle Sedie richiede 2–8 giocatori.');
  let m = r.mini, rnd = rng((m.seed ^ 0x2c1b3c6d) >>> 0);
  m.stage = 'chairsPlay'; m.startsAt = now; m.deadline = now + CHAIRS_MS; m.parallelInputs = false;
  m.chairsKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  let ids = shuffle(r.order.slice(), rnd), tiles = makeTiles(n, rnd);
  m.chairs = { ids, lv: Object.fromEntries(ids.map(id => [id, 0])), rank: {}, arrivals: 0, tiles, open: tiles.map(() => null), bag: [], turn: '', phase: 'intro', at: now, until: now + INTRO_MS, serial: 1, ev: [], evn: 0, turns: 0, cur: -1, last: null, rows: null };
}

export function chairsRows(r, d) {
  let done = d.ids.filter(id => d.rank[id]).sort((a, b) => d.rank[a] - d.rank[b] || d.ids.indexOf(a) - d.ids.indexOf(b));
  let rest = active(d).sort((a, b) => d.lv[b] - d.lv[a] || d.ids.indexOf(a) - d.ids.indexOf(b));
  return [...done, ...rest].map((id, i) => ({ id, place: i + 1, done: d.rank[id] ? 1 : 0, rank: d.rank[id] || 0, level: d.lv[id], arrived: !!d.rank[id], score: d.rank[id] ? 100 - d.rank[id] : d.lv[id] }));
}
function finish(r, d, now, delay = 0) { d.rows = chairsRows(r, d); d.phase = 'recap'; d.turn = ''; d.at = now + delay; d.until = d.at + RECAP_MS; d.serial++ }

function nextTurn(r, d, now, delay = 0) {
  let alive = active(d);
  if (alive.length <= 1 || !closed(d).length || d.turns >= MAX_TURNS) { finish(r, d, now, delay); return }
  // Riflettore casuale: ognuno gioca una volta per giro, in ordine estratto a sorte.
  d.bag = d.bag.filter(id => alive.includes(id));
  if (!d.bag.length) { let rnd = rng((d.serial * 0x9e3779b1 ^ d.turns * 7919 ^ d.tiles.length) >>> 0); d.bag = shuffle(alive.slice(), rnd); if (d.bag.length > 1 && d.bag[0] === d.turn) d.bag.push(d.bag.shift()) }
  d.turn = d.bag.shift(); d.phase = 'spin'; d.cur = -1; d.at = now + delay; d.until = d.at + SPIN_MS; d.serial++; d.turns++;
}
function pickTile(r, d, id, tile, now) {
  let e = CHAIR_FX[d.tiles[tile]];
  d.cur = tile; d.open[tile] = { by: id, tgt: '' };
  event(d, now, { t: 'reveal', by: id, tile, fx: e.k });
  if (chairsNeedsTarget(e) && chairsTargets(d, id).length) { d.phase = 'target'; d.at = now; d.until = now + REVEAL_MS + (r.players[id]?.cpu ? CPU_TARGET : TARGET_MS); d.serial++; return }
  apply(r, d, id, '', now, REVEAL_MS);
}
function apply(r, d, id, tgt, now, delay = 0) {
  let e = CHAIR_FX[d.tiles[d.cur]], alive = active(d), delta = {}, add = (x, k) => { if (alive.includes(x)) delta[x] = (delta[x] || 0) + k };
  if (e.self) add(id, e.self);
  if (e.tgt && tgt) add(tgt, e.tgt);
  if (e.all) alive.forEach(x => add(x, e.all));
  if (e.others) alive.forEach(x => x !== id && add(x, e.others));
  if (e.last) { let lo = Math.min(...alive.map(x => d.lv[x])); alive.forEach(x => d.lv[x] === lo && add(x, e.last)) }
  let before = { ...d.lv };
  if (e.swap && tgt === CHAIRS_REFUSE) add(id, 1);
  else if (e.swap && tgt) { let a = d.lv[id]; d.lv[id] = d.lv[tgt]; d.lv[tgt] = a }
  for (let x in delta) d.lv[x] = Math.max(0, Math.min(CHAIRS_TOP, d.lv[x] + delta[x]));
  let moved = Object.fromEntries(d.ids.filter(x => d.lv[x] !== before[x]).map(x => [x, d.lv[x] - before[x]]));
  // Arrivi: prima il concorrente di turno, poi gli altri arrivati insieme (a pari merito, poi spareggio con i dadi).
  let up = alive.filter(x => d.lv[x] >= CHAIRS_TOP), arrived = [];
  if (up.includes(id)) { d.rank[id] = ++d.arrivals; arrived.push(id) }
  let rest = up.filter(x => x !== id);
  if (rest.length) { let rk = ++d.arrivals; rest.forEach(x => { d.rank[x] = rk; arrived.push(x) }); d.arrivals += rest.length - 1 }
  if (d.open[d.cur]) d.open[d.cur].tgt = tgt || '';
  d.last = { tile: d.cur, fx: e.k, by: id, tgt: tgt || '', moved, arrived };
  event(d, now, { t: 'apply', by: id, tgt: tgt || '', fx: e.k, moved, arrived }, delay);
  d.phase = 'show'; d.at = now + delay; d.until = d.at + SHOW_MS + (arrived.length ? ARRIVE_MS : 0); d.serial++;
}

// Scelta automatica (CPU o tempo scaduto): colpisce chi è più in alto, aiuta chi è più in basso.
export function chairsAutoTarget(d, id, rnd = Math.random) {
  let e = CHAIR_FX[d.tiles[d.cur]], list = chairsTargets(d, id);
  if (!list.length) return '';
  // Scambio: lo accetta solo se qualcuno sta più in alto, altrimenti rifiuta e prende +1.
  if (e.swap) { let hi = list.reduce((b, x) => d.lv[x] > d.lv[b] ? x : b, list[0]); return d.lv[hi] > d.lv[id] + 1 ? hi : CHAIRS_REFUSE }
  let jitter = () => rnd() * .5;
  let score = x => e.swap ? d.lv[x] + jitter() : e.tgt > 0 ? -d.lv[x] + jitter() : d.lv[x] + (d.lv[x] >= CHAIRS_TOP - 2 ? 3 : 0) + jitter();
  return list.reduce((b, x) => score(x) > score(b) ? x : b, list[0]);
}

export function chairsDue(r, now) {
  let m = r.mini, d = m?.chairs;
  if (!d) return false;
  if (d.phase !== 'recap' && now >= m.deadline) return true;
  return now >= d.until;
}
export function chairsAct(r, actor, action, now, seed) {
  let m = r.mini, d = m?.chairs, rnd = rng((seed ^ (d?.serial || 0) * 0x9e3779b1) >>> 0);
  check(r.phase === 'mini' && m?.type === 'chairs' && m.stage === 'chairsPlay' && d && action.key === m.chairsKey && action.serial === d.serial, 'Il turno è cambiato.');
  if (action.type === 'chairsAdvance') {
    check(chairsDue(r, now), 'Attendi il tuo turno.');
    if (d.phase === 'recap') { m.results = (d.rows || chairsRows(r, d)).map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000; return }
    if (now >= m.deadline) { finish(r, d, now); return }
    if (d.phase === 'intro' || d.phase === 'show') { nextTurn(r, d, now); return }
    if (d.phase === 'spin') { d.phase = 'pick'; d.at = now; d.until = now + (r.players[d.turn]?.cpu ? CPU_PICK : PICK_MS); d.serial++; return }
    if (d.phase === 'pick') { let c = closed(d); pickTile(r, d, d.turn, c[Math.floor(rnd() * c.length)], now); return }
    if (d.phase === 'target') { apply(r, d, d.turn, chairsAutoTarget(d, d.turn, rnd), now); return }
    throw Error('Fase non valida.');
  }
  check(actor === d.turn && !r.players[actor]?.cpu && now <= d.until + 1200, 'Non è il tuo turno.');
  if (action.type === 'chairsPick') {
    check(d.phase === 'pick', 'Non puoi scegliere ora.');
    check(Number.isInteger(action.tile) && action.tile >= 0 && action.tile < d.tiles.length && !d.open[action.tile], 'Casella già scoperta.');
    pickTile(r, d, actor, action.tile, now); return;
  }
  if (action.type === 'chairsTarget') {
    check(d.phase === 'target', 'Non puoi scegliere ora.');
    check(chairsTargets(d, actor).includes(action.target) || action.target === CHAIRS_REFUSE && CHAIR_FX[d.tiles[d.cur]].swap, 'Concorrente non valido.');
    apply(r, d, actor, action.target, now); return;
  }
  throw Error('Azione non valida.');
}
export function chairsDetail(v) {
  return v.done ? (v.place === 1 ? '🏆 Primo in cima alla sedia' : '🪑 In cima · ' + v.place + '°') : '🪑 Livello ' + v.level + '/' + CHAIRS_TOP;
}
export const __chairsTest = { makeTiles, active, closed, CHAIR_FX, FX };

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const U = .6, BASE = .95;
const sign = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x);

const css = `
.chq{max-width:1560px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.chq-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.chq-head h1{margin:2px 0 0;font-size:clamp(1.7rem,4vw,3rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffe07a 50%,#ff9a3d);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #2a1440)}
.chq-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#ffb3f0 50%,#d64dff);-webkit-background-clip:text;background-clip:text}
.chq-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.chq-head p b{color:#ffe07a}
.chq-main{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(300px,1fr);gap:12px;align-items:stretch}
.chq-stage{position:relative;height:clamp(400px,calc(100svh - 150px),860px);border-radius:24px;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#3a1d5c,#120a22 70%);border:3px solid #ffe07a;box-shadow:0 0 0 5px #2a1440,0 18px 60px #0009;user-select:none;-webkit-user-select:none;isolation:isolate}
.chq-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.chq-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.chq-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform;transition:opacity .3s}
.chq-pic{position:relative;width:40px;height:40px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px #0008;display:grid;place-items:center;font-size:1.3rem}
.chq-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:#ffffffd9}
.chq-name{display:flex;align-items:center;gap:5px;padding:2px 4px 2px 9px;border-radius:999px;font-size:.7rem;font-weight:900;white-space:nowrap;color:#fff;background:#140c22d9;border:2px solid var(--ink,#fff);box-shadow:0 2px 8px #0006}
.chq-name i{font-style:normal;min-width:22px;padding:1px 5px;border-radius:999px;background:var(--ink,#fff);color:#140c22;text-align:center;font-variant-numeric:tabular-nums}
.chq-tag.me .chq-pic{width:48px;height:48px;box-shadow:0 0 0 2px #fff,0 4px 14px #0008}
.chq-tag.me .chq-name{background:var(--ink,#fff);color:#140c22}.chq-tag.me .chq-name i{background:#140c22;color:#fff}
.chq-tag.turn .chq-pic{box-shadow:0 0 0 3px #fff,0 0 22px #ffe07a,0 0 40px #ffe07a}
.chq-tag.top .chq-name{background:linear-gradient(180deg,#fff3b0,#ffc83a);color:#3a2400;border-color:#fff}
.chq-tag.top .chq-name i{background:#3a2400;color:#ffe07a}
.chq-tag .chq-d{position:absolute;top:-26px;font-weight:1000;font-size:1.35rem;-webkit-text-stroke:1.5px #140c22;opacity:0;pointer-events:none}
.chq-tag .chq-d.go{animation:chq-up 1.9s ease-out}.chq-tag .chq-d.up{color:#7dff9a}.chq-tag .chq-d.dn{color:#ff6a6a}
@keyframes chq-up{0%{opacity:0;transform:translateY(12px) scale(.6)}15%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-22px)}}
.chq-top{position:absolute;z-index:4;top:10px;left:10px;right:10px;display:flex;gap:8px;pointer-events:none;justify-content:space-between}
.chq-chip{display:grid;place-items:center;min-width:64px;padding:5px 11px;border-radius:14px;background:#140c22b8;backdrop-filter:blur(6px);border:1px solid #ffffff4d}
.chq-chip b{font-size:1.25rem;line-height:1;color:#ffe07a;font-variant-numeric:tabular-nums}
.chq-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.chq-banner{position:absolute;left:50%;top:clamp(70px,16%,150px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.5vw,1.55rem);max-width:92%;background:linear-gradient(180deg,#fffef0,#ffe98a);color:#3a2a06;box-shadow:0 10px 30px #0008;animation:chq-in .35s cubic-bezier(.2,1.5,.4,1)}
.chq-banner small{display:block;font-size:.58em;font-weight:800;opacity:.85;margin-top:2px}
.chq-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff8a6a);color:#4a0a0a}
.chq-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.chq-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px #ffc83cb3,0 10px 30px #0008}
.chq-banner.pink{background:linear-gradient(180deg,#fff0fb,#ffb0ee);color:#4a0a3a}
@keyframes chq-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.chq-intro{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);z-index:6;width:min(640px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#2c1a48f2,#120a22f2);border:3px solid #ffe07a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:chq-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes chq-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.chq-intro small{letter-spacing:.2em;font-weight:900;color:#ffe07a;font-size:.62rem}
.chq-intro h2{margin:2px 0;font-size:clamp(1.3rem,4.6vw,2.2rem);font-weight:1000;text-shadow:0 3px 0 #2a1440}
.chq-intro p{margin:6px 0;font-size:.86rem;line-height:1.35}.chq-intro b{color:#ffe07a}
.chq-legend{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;margin-top:6px}.chq-legend span{padding:3px 9px;border-radius:999px;background:#ffffff1a;font-size:.72rem;font-weight:800}
.chq-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:3;font-weight:800}
.chq-board{display:flex;flex-direction:column;gap:9px;min-width:0;padding:12px;border-radius:24px;background:linear-gradient(180deg,#24124a,#140a2a);border:3px solid #b06bff;box-shadow:0 0 0 5px #2a1440,inset 0 0 40px #b06bff33,0 18px 60px #0009}
.chq-turn{display:flex;align-items:center;gap:10px;min-height:58px;padding:8px 10px;border-radius:16px;background:#0c0618b3;border:2px solid #ffffff2a}
.chq-turn .chq-pic{flex:none;width:44px;height:44px}
.chq-turn div{flex:1;min-width:0}.chq-turn b{display:block;font-size:1rem;line-height:1.15}.chq-turn small{display:block;font-size:.76rem;opacity:.85;margin-top:2px}
.chq-turn.mine{border-color:#ffe07a;background:linear-gradient(90deg,#5a3a00cc,#0c0618b3);animation:chq-glow 1s infinite alternate}
@keyframes chq-glow{to{box-shadow:0 0 18px #ffe07a88}}
.chq-time{flex:none;font:900 1.3rem ui-monospace,Menlo,monospace;color:#ffe07a;min-width:34px;text-align:right}
.chq-bar{height:5px;border-radius:9px;background:#ffffff1f;overflow:hidden;margin-top:-4px}.chq-bar i{display:block;height:100%;width:var(--k,0%);background:linear-gradient(90deg,#7dff9a,#ffe07a,#ff6a5a)}
.chq-gridwrap{position:relative;flex:1;min-height:0}
.chq-grid{display:grid;grid-template-columns:repeat(var(--cols,6),minmax(0,1fr));gap:6px;perspective:700px}
.chq-tile{position:relative;aspect-ratio:1/.74;padding:0;border:0;background:none;cursor:default;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.3,1.4,.5,1);font:inherit;color:inherit;min-height:0;box-shadow:none}
.chq-tile>span{position:absolute;inset:0;display:grid;place-items:center;border-radius:12px;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden}
.chq-f{background:linear-gradient(160deg,#4a7bff,#2a3fc0 55%,#1a237a);border:2px solid #9fc0ff;box-shadow:inset 0 2px 0 #ffffff66,inset 0 -4px 0 #0003,0 3px 0 #0a0f3a}
.chq-f b{font-size:clamp(1rem,2.1vw,1.5rem);font-weight:1000;color:#ffe07a;text-shadow:0 2px 0 #0a0f3a,0 0 10px #ffe07a88}
.chq-b{transform:rotateY(180deg);background:linear-gradient(160deg,#fff6d8,#ffd877);border:2px solid #fff;color:#3a2400;align-content:center;gap:0;padding:2px}
.chq-b.bad{background:linear-gradient(160deg,#ffe0e0,#ff8f7a);color:#4a0a0a}.chq-b.mix{background:linear-gradient(160deg,#fbe6ff,#d99bff);color:#3a0a4a}.chq-b.zero{background:linear-gradient(160deg,#e6e6ee,#a8a8bc);color:#22223a}
.chq-b strong.long{font-size:clamp(.6rem,1.05vw,.82rem);letter-spacing:-.02em;white-space:nowrap}.chq-b em{font-style:normal;font-size:clamp(.8rem,1.6vw,1.1rem);line-height:1}.chq-b strong{font-size:clamp(.72rem,1.4vw,1rem);font-weight:1000;line-height:1.05}
.chq-b .chq-who{position:absolute;right:3px;bottom:3px;width:14px;height:14px;border-radius:50%;background:var(--ink,#fff);border:2px solid #fff;box-shadow:0 1px 3px #0006}
.chq-tile.open{transform:rotateY(180deg)}.chq-tile.open .chq-b{filter:saturate(.75) brightness(.93)}
.chq-tile.cur .chq-b{filter:none;box-shadow:0 0 0 3px #fff,0 0 22px #ffe07a}
.chq-tile.cur{z-index:2;transform:rotateY(180deg) scale(1.12)}
.chq-board.can .chq-tile:not(.open){cursor:pointer}
.chq-board.can .chq-tile:not(.open):hover{transform:translateY(-3px) scale(1.06)}
.chq-board.can .chq-tile:not(.open) .chq-f{animation:chq-pulse 1.2s infinite alternate}
@keyframes chq-pulse{to{border-color:#ffe07a;box-shadow:inset 0 2px 0 #ffffff66,0 0 12px #ffe07a99,0 3px 0 #0a0f3a}}
.chq-pick{position:absolute;inset:-4px;z-index:3;display:none;flex-direction:column;gap:8px;justify-content:center;padding:12px;border-radius:16px;background:#140a2af0;backdrop-filter:blur(4px);border:2px solid #ffe07a;animation:chq-rise2 .3s ease}
@keyframes chq-rise2{from{opacity:0;transform:scale(.95)}}
.chq-pick.show{display:flex}
.chq-pick h3{margin:0;text-align:center;font-size:1.05rem}.chq-pick h3 em{display:block;font-style:normal;color:#ffe07a;font-size:1.25rem;margin-top:2px}
.chq-pick>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:7px}
.chq-pick button{display:flex;align-items:center;gap:8px;padding:6px 10px 6px 6px;border-radius:14px;border:2px solid var(--ink,#fff);background:#ffffff14;color:#fff;font-weight:900;text-align:left;min-height:52px}
.chq-pick button:hover{background:#ffffff2e;transform:translateY(-2px)}
.chq-pick button .chq-pic{width:38px;height:38px;flex:none}.chq-pick button span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}.chq-pick button i{font-style:normal;padding:2px 7px;border-radius:999px;background:var(--ink,#fff);color:#140c22}
.chq-pick button.chq-refuse{grid-column:1/-1;border-style:dashed;background:#ffe07a1f}.chq-rank{display:grid;gap:4px}
.chq-row{display:flex;align-items:center;gap:7px;padding:2px 9px 2px 2px;border-radius:999px;background:#ffffff10;border:2px solid var(--ink,#fff);font-weight:900;font-size:.78rem}
.chq-row .chq-pic{width:24px;height:24px;border-width:2px;font-size:.8rem}
.chq-row .chq-rn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chq-row .chq-lv{display:flex;gap:2px}.chq-row .chq-lv u{width:5px;height:11px;border-radius:2px;background:#ffffff22}.chq-row .chq-lv u.on{background:var(--ink,#fff)}
.chq-row.me{background:#ffffff2a}.chq-row.top{background:linear-gradient(90deg,#ffd36a55,#ffffff10)}
.chq-row b{min-width:28px;text-align:right}
.chq-stage.compact .chq-tag:not(.me):not(.turn) .chq-name span{display:none}.chq-stage.compact .chq-tag:not(.me) .chq-pic{width:34px;height:34px}.chq-help{margin:0;font-size:.72rem;opacity:.75;text-align:center}
@media (max-width:900px){.chq-main{grid-template-columns:1fr}.chq-stage{height:clamp(260px,min(88vw,56svh),560px)}.chq-head p{display:none}.chq-board{padding:9px}.chq-grid{gap:5px}}
@media (max-width:900px) and (orientation:landscape) and (max-height:520px){.chq-main{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}.chq-stage{height:calc(100svh - 24px)}.chq-head{display:none}.chq-rank,.chq-stage.compact .chq-tag:not(.me):not(.turn) .chq-name span{display:none}.chq-stage.compact .chq-tag:not(.me) .chq-pic{width:34px;height:34px}.chq-help{display:none}.chq-tile{aspect-ratio:1/.7}.chq-turn{min-height:44px;padding:5px 8px}.chq-turn .chq-pic{width:34px;height:34px}}
@media (max-width:520px){.chq-pic{width:32px;height:32px;font-size:1rem}.chq-tag.me .chq-pic{width:38px;height:38px}.chq-name{font-size:.6rem}.chq-tile>span{border-radius:9px}.chq-rank{display:none}}
`;

export function chairsDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearTimeout(v.botT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.emissiveMap?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
const pname = (v, id) => v.r.players[id]?.name || 'Concorrente';
function pic(v, id, cls = 'chq-pic') {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="${cls}" style="--ink:${v.ctx.color(id)}">${esc(ch?.icon || '★')}${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
function fxClass(e) { let neg = (e.self || 0) < 0 || (e.all || 0) < 0; return e.k === 'none' ? 'zero' : e.tgt < 0 || e.others < 0 || e.swap ? (e.self > 0 ? 'mix' : 'mix') : neg ? 'bad' : '' }

export function chairsView(r, ctx) {
  let m = r.mini, d = m.chairs;
  if (!view || view.key !== m.chairsKey || !view.stage.isConnected) {
    chairsDispose();
    if (!document.getElementById('chq-style')) { let st = document.createElement('style'); st.id = 'chq-style'; st.textContent = css; document.head.append(st) }
    let n = d.ids.length, N = d.tiles.length;
    ctx.app.innerHTML = `<section class="chq"><header class="chq-head"><div><small class="eyebrow">STAR PARTY · GAMESHOW IN DIRETTA</small><h1>Il Quiz delle <em>Sedie</em></h1><p>Scopri le caselle del tabellone e fai salire la tua sedia fino al <b>livello 12</b>!</p></div></header>
<div class="chq-main"><div class="chq-stage" id="chq-stage"><div class="chq-labels" id="chq-labels"></div>
<div class="chq-top"><div class="chq-chip"><b id="chq-left">${N}</b><small>CASELLE</small></div><div class="chq-chip"><b id="chq-alive">${n}</b><small>IN GARA</small></div></div>
<div class="chq-banner" id="chq-banner"></div>
<div class="chq-intro" id="chq-intro"><small>STAR PARTY · GAMESHOW · ${n} CONCORRENTI</small><h2>🪑 IL QUIZ DELLE SEDIE!</h2>
<p>Tutti partono dal <b>livello 0</b>. Il riflettore sceglie <b>a caso</b> chi gioca: scopri una delle <b>${N} caselle</b> e la tua sedia sale o scende. Il primo ad arrivare al <b>livello 12</b> vince, poi si continua finché resta un solo concorrente sotto o finiscono le caselle.</p>
<div class="chq-legend"><span>⬆️ +1 +2 +3</span><span>🌟 un solo +5</span><span>⬇️ −1 a te</span><span>👇 −1 a chi vuoi</span><span>🤝 +2 a te e a un amico</span><span>🎉 +2 a tutti</span><span>😈 +3 a te, −1 a chi vuoi</span><span>🔄 Scambio (o rifiuti: +1)</span><span>…e altre sorprese</span></div></div>
<div class="chq-fallback" id="chq-fallback">Lo studio 3D non si è caricato su questo dispositivo: il tabellone funziona lo stesso.</div></div>
<aside class="chq-board" id="chq-board"><div class="chq-turn" id="chq-turn"></div><div class="chq-bar"><i id="chq-bar"></i></div>
<div class="chq-gridwrap"><div class="chq-grid" id="chq-grid" style="--cols:${N > 38 ? 7 : 6}"></div><div class="chq-pick" id="chq-pick"><h3 id="chq-pick-h"></h3><div id="chq-pick-list"></div></div></div>
<div class="chq-rank" id="chq-rank"></div><p class="chq-help">Quando tocca a te: tocca una casella blu. Se la casella dice "a chi vuoi tu", scegli il concorrente.</p></aside></div></section>`;
    let stage = ctx.app.querySelector('#chq-stage'); if (n >= 6) stage.classList.add('compact');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : innerWidth > innerHeight && innerWidth < 900 ? 'start' : 'center' }) });
    let v = view = { key: m.chairsKey, r, ctx, stage, board: ctx.app.querySelector('#chq-board'), listeners: [], sent: false, raf: 0, lastFrame: 0, seenK: d.ev.reduce((a, e) => Math.max(a, e.k), 0), shown: {}, tags: new Map(), chairs: new Map(), w: 0, h: 0, bot: /chbot/.test(location.hash), hudKey: '', pickKey: '', bannerKey: '', recapShown: false, spot: { x: 0, k: 0 }, camX: 0, camZoom: 1 };
    if (v.bot || /chtest/.test(location.hash)) window.__chqView = v;
    for (let id of d.ids) v.shown[id] = d.lv[id];
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    let grid = ctx.app.querySelector('#chq-grid');
    v.tiles = d.tiles.map((_, i) => { let b = document.createElement('button'); b.className = 'chq-tile'; b.type = 'button'; b.innerHTML = `<span class="chq-f"><b>${i + 1}</b></span><span class="chq-b"></span>`; b.setAttribute('aria-label', 'Casella ' + (i + 1)); grid.append(b); return b });
    on(grid, 'click', e => { let b = e.target.closest('.chq-tile'); if (!b) return; unlockAudio(v); pick(v, v.tiles.indexOf(b)) });
    on(ctx.app.querySelector('#chq-pick-list'), 'click', e => { let b = e.target.closest('button[data-id]'); if (b) { unlockAudio(v); target(v, b.dataset.id) } });
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(v.board, 'pointerdown', () => unlockAudio(v));
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#chq-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Quiz delle Sedie 3D non disponibile', e); stage.querySelector('#chq-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) chairsDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
  } else { view.r = r; view.ctx = ctx }
  hud(view);
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function myTurn(v, phase) { let d = v.r.mini.chairs, now = v.ctx.now(); return d.phase === phase && d.turn === v.ctx.uid && !v.r.players[v.ctx.uid]?.cpu && now >= d.at - 100 && now < d.until && !v.sent }
async function send(v, a) {
  let d = v.r.mini.chairs; if (v.sent) return; v.sent = true; v.hudKey = '';
  try { await v.ctx.send({ ...a, key: v.r.mini.chairsKey, serial: d.serial }) }
  catch (e) { console.warn(e) }
  finally { v.sent = false; v.hudKey = ''; if (view === v) hud(v) }
}
function pick(v, tile) {
  let d = v.r.mini.chairs;
  if (tile < 0 || d.open[tile] || !myTurn(v, 'pick')) return;
  v.tiles[tile].classList.add('open'); sfx(v, 'flip');
  send(v, { type: 'chairsPick', tile });
}
function target(v, id) {
  let d = v.r.mini.chairs; if (!myTurn(v, 'target') || v.ctx.now() < d.at + REVEAL_MS - 200 || !(chairsTargets(d, v.ctx.uid).includes(id) || id === CHAIRS_REFUSE && CHAIR_FX[d.tiles[d.cur]].swap)) return;
  v.board.querySelector('#chq-pick').classList.remove('show');
  send(v, { type: 'chairsTarget', target: id });
}
function botPlay(v) {
  if (!v.bot || v.botT) return;
  let d = v.r.mini.chairs;
  if (myTurn(v, 'pick')) v.botT = setTimeout(() => { v.botT = 0; let c = closed(v.r.mini.chairs); pick(v, c[Math.floor(Math.random() * c.length)]) }, 700);
  else if (myTurn(v, 'target') && v.ctx.now() > d.at + REVEAL_MS) v.botT = setTimeout(() => { v.botT = 0; target(v, chairsAutoTarget(v.r.mini.chairs, v.ctx.uid)) }, 600);
}

// ---------------------------------------------------------------------------------------------
// Interfaccia HTML
// ---------------------------------------------------------------------------------------------
function shownLevel(v, id, now) {
  let d = v.r.mini.chairs;
  if (d.phase === 'show' && now < d.at && d.last?.moved?.[id] != null) return d.lv[id] - d.last.moved[id];
  return d.lv[id];
}
function fxText(v, d) {
  let L = d.last; if (!L) return '';
  let e = CHAIR_FX[FX[L.fx]], parts = Object.entries(L.moved).map(([id, k]) => (id === v.ctx.uid ? 'Tu' : pname(v, id)) + ' ' + sign(k));
  if (e.swap && L.tgt === CHAIRS_REFUSE) return 'Scambio rifiutato · ' + (L.by === v.ctx.uid ? 'Tu' : pname(v, L.by)) + ' +1';
  if (e.swap && L.tgt) return (L.by === v.ctx.uid ? 'Tu' : pname(v, L.by)) + ' ⇄ ' + (L.tgt === v.ctx.uid ? 'te' : pname(v, L.tgt));
  return parts.length ? parts.join(' · ') : 'Nessuno si muove';
}
function hud(v) {
  let { r, ctx } = v, d = r.mini.chairs, now = ctx.now(), me = ctx.uid, turn = d.turn;
  let mineP = myTurn(v, 'pick'), mineT = myTurn(v, 'target');
  // Tabellone.
  d.tiles.forEach((fi, i) => {
    let b = v.tiles[i], o = d.open[i], open = !!o;
    if (open && !b.dataset.fx) {
      let e = CHAIR_FX[fi]; b.dataset.fx = e.k;
      let back = b.querySelector('.chq-b'); back.className = 'chq-b ' + fxClass(e);
      back.innerHTML = `<em>${e.icon}</em><strong class="${e.big.length > 3 ? 'long' : ''}">${esc(e.big)}</strong><i class="chq-who" style="--ink:${ctx.color(o.by)}"></i>`;
      b.title = e.name; b.setAttribute('aria-label', 'Casella ' + (i + 1) + ': ' + e.name);
    }
    b.classList.toggle('open', open || b.classList.contains('open') && v.sent);
    b.classList.toggle('cur', open && i === d.cur && ['target', 'show'].includes(d.phase));
  });
  v.board.classList.toggle('can', mineP);
  let left = closed(d).length, alive = active(d).length;
  let lEl = v.stage.querySelector('#chq-left'), aEl = v.stage.querySelector('#chq-alive');
  if (lEl.textContent !== String(left)) lEl.textContent = left;
  if (aEl.textContent !== String(alive)) aEl.textContent = alive;
  // Riquadro del turno.
  let tEl = v.board.querySelector('#chq-turn'), e = d.cur >= 0 ? CHAIR_FX[d.tiles[d.cur]] : null, who = turn === me ? 'Tu' : pname(v, turn);
  let title = '', sub = '', mine = false, face = turn ? pic(v, turn) : '<span class="chq-pic" style="--ink:#ffe07a">🎤</span>';
  if (d.phase === 'intro') { title = 'Benvenuti al Quiz delle Sedie!'; sub = 'Le sedie si stanno scaldando…'; face = '<span class="chq-pic" style="--ink:#ffe07a">🎤</span>' }
  else if (d.phase === 'spin') { title = '🎯 Il riflettore sta scegliendo…'; sub = 'Chi giocherà adesso?'; face = '<span class="chq-pic" style="--ink:#ffe07a">🔦</span>' }
  else if (d.phase === 'pick') { mine = mineP || (turn === me && !v.sent); title = turn === me ? 'Tocca a te!' : 'Tocca a ' + pname(v, turn); sub = turn === me ? 'Scegli una casella blu del tabellone.' : 'Sta scegliendo una casella…' }
  else if (d.phase === 'target') { mine = turn === me; title = who + (turn === me ? ' hai trovato: ' : ' ha trovato: ') + e.icon + ' ' + e.big; sub = turn === me ? e.name + ' · scegli il concorrente!' : e.name + ' · sta scegliendo a chi…' }
  else if (d.phase === 'show') { title = (d.last ? CHAIR_FX[FX[d.last.fx]].icon + ' ' + CHAIR_FX[FX[d.last.fx]].name : ''); sub = now >= d.at ? fxText(v, d) : 'Scoperta da ' + who + '…' }
  else if (d.phase === 'recap') { title = '🏁 Fine del gameshow!'; sub = 'Classifica finale in arrivo…'; face = '<span class="chq-pic" style="--ink:#ffe07a">🏆</span>' }
  let secs = (d.phase === 'pick' || d.phase === 'target') && !r.players[turn]?.cpu ? Math.max(0, Math.ceil((d.until - now) / 1000)) : '';
  let key = [d.serial, d.phase, title, sub, mine, secs, now >= d.at].join('|');
  if (key !== v.hudKey) {
    v.hudKey = key;
    tEl.className = 'chq-turn' + (mine ? ' mine' : '');
    tEl.innerHTML = face + `<div><b>${esc(title)}</b><small>${esc(sub)}</small></div><span class="chq-time">${secs === '' ? '' : secs}</span>`;
  }
  let span = Math.max(1, d.until - d.at), k = ['pick', 'target'].includes(d.phase) ? clamp((d.until - now) / span, 0, 1) : d.phase === 'spin' ? clamp((now - d.at) / span, 0, 1) : 0;
  v.board.querySelector('#chq-bar').style.setProperty('--k', (k * 100).toFixed(1) + '%');
  // Scelta del concorrente.
  let pk = v.board.querySelector('#chq-pick'), showPick = mineT && now >= d.at + REVEAL_MS - 200;
  let pkKey = showPick ? d.serial + ':' + active(d).map(id => id + d.lv[id]).join(',') : '';
  if (pkKey !== v.pickKey) {
    v.pickKey = pkKey; pk.classList.toggle('show', !!pkKey);
    if (pkKey) {
      v.board.querySelector('#chq-pick-h').innerHTML = esc(e.swap ? 'Con chi scambi la sedia?' : e.tgt > 0 ? 'A chi regali il +' + e.tgt + '?' : 'A chi dai il ' + sign(e.tgt) + '?') + `<em>${e.icon} ${esc(e.name)}</em>`;
      v.board.querySelector('#chq-pick-list').innerHTML = chairsTargets(d, me).sort((a, b) => d.lv[b] - d.lv[a]).map(id => `<button type="button" data-id="${esc(id)}" style="--ink:${ctx.color(id)}">${pic(v, id)}<span>${esc(pname(v, id))}</span><i>${d.lv[id]}</i></button>`).join('') + (e.swap ? `<button type="button" data-id="${CHAIRS_REFUSE}" class="chq-refuse" style="--ink:#ffe07a"><span class="chq-pic" style="--ink:#ffe07a">🙅</span><span>Rifiuto lo scambio e salgo di 1</span><i>+1</i></button>` : '');
    }
  }
  // Classifica laterale.
  let rows = chairsRows(r, d), rk = rows.map(x => x.id + ':' + shownLevel(v, x.id, now) + ':' + x.done).join(',');
  if (rk !== v.rankKey) {
    v.rankKey = rk;
    v.board.querySelector('#chq-rank').innerHTML = rows.map(x => { let lv = shownLevel(v, x.id, now), top = x.done && now >= d.at; return `<div class="chq-row${x.id === me ? ' me' : ''}${top ? ' top' : ''}" style="--ink:${ctx.color(x.id)}">${pic(v, x.id)}<span class="chq-rn">${esc(pname(v, x.id))}${x.id === me ? ' (tu)' : ''}</span><span class="chq-lv">${Array.from({ length: CHAIRS_TOP }, (_, j) => `<u class="${j < lv ? 'on' : ''}"></u>`).join('')}</span><b>${top ? '🏆' + d.rank[x.id] + '°' : lv}</b></div>` }).join('');
  }
  botPlay(v);
}
function banner(v, text, sub = '', kind = '', ms = 1700) {
  let b = v.stage.querySelector('#chq-banner'); b.className = 'chq-banner ' + kind; b.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { b.style.display = 'none' }, ms);
}
function events(v, now) {
  let d = v.r.mini.chairs;
  for (let e of d.ev) {
    if (e.k <= v.seenK || now < e.at) continue;
    v.seenK = e.k;
    let who = e.by === v.ctx.uid ? 'Tu' : pname(v, e.by), fx = CHAIR_FX[FX[e.fx]];
    if (e.t === 'reveal') { sfx(v, fx.k === 'none' ? 'buzz' : 'flip'); banner(v, fx.icon + ' ' + fx.big, fx.name, fxClass(fx) === 'bad' ? 'bad' : fxClass(fx) === 'mix' ? 'pink' : fxClass(fx) === 'zero' ? '' : 'good', 1500) }
    if (e.t === 'apply') {
      let ups = 0, downs = 0;
      for (let [id, k] of Object.entries(e.moved || {})) { k > 0 ? ups++ : downs++; let t = v.tags.get(id); if (t) { t.d.textContent = sign(k); t.d.className = 'chq-d go ' + (k > 0 ? 'up' : 'dn'); void t.d.offsetWidth } let c = v.chairs.get(id); if (c) c.mood = { k, t: 0 } }
      if (e.arrived?.length) {
        sfx(v, 'win');
        let names = e.arrived.map(id => id === v.ctx.uid ? 'Tu' : pname(v, id)).join(' e ');
        banner(v, '🏆 ' + names + ' in cima!', d.rank[e.arrived[0]] === 1 ? 'Primo posto conquistato!' : d.rank[e.arrived[0]] + '° posto', 'gold', 2600);
        for (let id of e.arrived) { let c = v.chairs.get(id); if (c) confetti(v, c.x, BASE + CHAIRS_TOP * U + 2, c.z, 70) }
      } else if (ups && !downs) sfx(v, 'up'); else if (downs && !ups) sfx(v, 'down'); else if (ups || downs) { sfx(v, 'up'); sfx(v, 'down', .7) }
    }
  }
}
function showConclusion(v) {
  let { r, ctx } = v, d = r.mini.chairs, rows = d.rows || chairsRows(r, d), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">FINE DELLA PUNTATA · IL QUIZ DELLE SEDIE</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(pname(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${esc(chairsDetail(x))}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); sfx(v, 'win');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((d.until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

// ---------------------------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), dd = buf.getChannelData(0);
    for (let i = 0; i < len; i++)dd[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .6; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('chairs', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .005); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .5); s.stop(t + delay + dur + .05) };
  if (kind === 'tick') tone('square', 1400, 1400, .04, .07);
  else if (kind === 'ding') { tone('triangle', 1320, 1320, .3, .16); tone('sine', 1980, 1980, .4, .08, .02) }
  else if (kind === 'flip') { noise('bandpass', 1800, 3600, .12, .3, 0, 1.5); tone('triangle', 660, 990, .14, .12, .05) }
  else if (kind === 'up') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .16, .15, i * .07)); noise('highpass', 3000, 7000, .25, .06) }
  else if (kind === 'down') { tone('sawtooth', 420, 180, .55, .09); tone('triangle', 300, 120, .6, .1, .05) }
  else if (kind === 'buzz') { tone('square', 150, 140, .45, .1); tone('sawtooth', 152, 145, .45, .06) }
  else if (kind === 'win') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .34, .18, i * .1)); noise('highpass', 2000, 6000, 1.2, .12, .4) }
  else if (kind === 'hiss') noise('highpass', 1200, 5000, .45, .18);
}

// ---------------------------------------------------------------------------------------------
// Studio 3D
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const prng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 };
function seatPos(i, n) { let sp = n <= 3 ? 3.6 : n <= 5 ? 3.2 : 2.75, x = (i - (n - 1) / 2) * sp; return { x, z: -.05 * x * x } }
function textures(T) {
  let R = prng(41), tx = {};
  // Maxi-schermo con il logo del gameshow.
  tx.logo = canvasTex(T, 1024, 512, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0f5a'); gr.addColorStop(1, '#5a1070'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * .55); for (let k = 0; k < 24; k++) { g.rotate(Math.PI / 12); g.fillStyle = k % 2 ? '#ffffff10' : '#ffd23a14'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-90, -700); g.lineTo(90, -700); g.fill() } g.restore();
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${.2 + R() * .6})`; g.beginPath(); g.arc(R() * w, R() * h, .8 + R() * 2.2, 0, 7); g.fill() }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = '900 64px system-ui,Segoe UI,Arial'; g.lineWidth = 14; g.strokeStyle = '#1a0630'; g.strokeText('IL QUIZ DELLE', w / 2, h * .33); g.fillStyle = '#ffffff'; g.fillText('IL QUIZ DELLE', w / 2, h * .33);
    g.font = '900 150px system-ui,Segoe UI,Arial'; g.lineWidth = 22; g.strokeText('SEDIE', w / 2, h * .62);
    let tg = g.createLinearGradient(0, h * .5, 0, h * .75); tg.addColorStop(0, '#fff6b0'); tg.addColorStop(.5, '#ffc83a'); tg.addColorStop(1, '#ff8a2a'); g.fillStyle = tg; g.fillText('SEDIE', w / 2, h * .62);
    g.font = '800 30px system-ui,Segoe UI,Arial'; g.fillStyle = '#ffb3f0'; g.fillText('★ STAR PARTY · IN DIRETTA ★', w / 2, h * .86);
    for (let i = 0; i < 26; i++) { let x = 30 + i * (w - 60) / 25; for (let y of [16, h - 16]) { g.fillStyle = i % 2 ? '#ffe07a' : '#ffffff'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill() } }
  });
  // Pavimento lucido dello studio con anelli e raggi.
  tx.floor = canvasTex(T, 1024, 1024, (g, w, h) => {
    let c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, '#2c1a52'); gr.addColorStop(.7, '#160c2c'); gr.addColorStop(1, '#0a0614'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(c, c); for (let k = 0; k < 32; k++) { g.rotate(Math.PI / 16); g.fillStyle = k % 2 ? '#ffffff08' : '#b06bff12'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-40, -c); g.lineTo(40, -c); g.fill() } g.restore();
    for (let [r, col, lw] of [[c * .96, '#ffd23a', 8], [c * .9, '#b06bff', 4], [c * .62, '#ff5ad1', 5], [c * .3, '#5ad1ff', 4]]) { g.strokeStyle = col; g.lineWidth = lw; g.shadowColor = col; g.shadowBlur = 18; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke() }
    g.shadowBlur = 0;
  });
  tx.glow = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.cone = canvasTex(T, 64, 256, (g, w, h) => { let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.25, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,.55)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  // Pannelli LED delle pareti.
  tx.led = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#0c0618'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++)for (let x = 0; x < 16; x++) { let k = R(); g.fillStyle = k > .82 ? '#ff5ad1' : k > .64 ? '#6a3aff' : k > .5 ? '#5ad1ff' : '#24124a'; g.beginPath(); g.arc(x * 16 + 8, y * 16 + 8, 5, 0, 7); g.fill() } });
  tx.led.wrapS = tx.led.wrapT = T.RepeatWrapping;
  return tx;
}
function build(v, T) {
  let stage = v.stage, d = v.r.mini.chairs, n = d.ids.length;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#0c0618'); scene.fog = new T.Fog('#0c0618', 40, 90);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .3;
  v.camera = new T.PerspectiveCamera(42, 1, .1, 300);
  let tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .6, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  // Luci: studio buio con luce chiave calda e controluce colorati.
  scene.add(new T.HemisphereLight('#b9a2ff', '#1a0c2a', .7));
  let key = new T.DirectionalLight('#fff0dd', 1.7); key.position.set(6, 18, 14); key.castShadow = true; key.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = key.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 14; sc.bottom = -6; sc.near = 1; sc.far = 60; key.shadow.bias = -.0005; key.shadow.normalBias = .03; scene.add(key);
  let pinkL = new T.PointLight('#ff4fd8', 60, 40, 2); pinkL.position.set(-14, 9, 2); let cyanL = new T.PointLight('#4fd8ff', 60, 40, 2); cyanL.position.set(14, 9, 2); scene.add(pinkL, cyanL);
  v.spotL = new T.SpotLight('#fff4d0', 260, 40, .32, .5, 1.6); v.spotL.position.set(0, 18, 6); scene.add(v.spotL, v.spotL.target);
  // Pavimento e palco.
  let floor = add(new T.CircleGeometry(30, 72), M({ map: tx.floor, roughness: .25, metalness: .3 }), 0, 0, -1, scene, false); floor.rotation.x = -Math.PI / 2;
  let stageW = Math.max(12, (n - 1) * seatPos(1, n).x * 2 / 2 + 5);
  let plat = add(new T.CylinderGeometry(stageW, stageW + .4, .4, 64, 1, false, Math.PI * .5, Math.PI), M({ color: '#2a1650', roughness: .35, metalness: .2 }), 0, .2, -1.2); plat.scale.z = .55;
  let edge = add(new T.TorusGeometry(stageW + .2, .07, 8, 80, Math.PI), new T.MeshBasicMaterial({ color: '#ffd23a', toneMapped: false }), 0, .38, -1.2, scene, false); edge.rotation.x = Math.PI / 2; edge.rotation.z = Math.PI; edge.scale.y = .55;
  // Parete di fondo: maxi-schermo col logo, colonne LED e lampadine da varietà.
  let wall = add(new T.PlaneGeometry(90, 34), M({ map: (() => { let t = tx.led.clone(); t.needsUpdate = true; t.repeat.set(30, 11); return t })(), emissive: '#ffffff', emissiveMap: (() => { let t = tx.led.clone(); t.needsUpdate = true; t.repeat.set(30, 11); return t })(), emissiveIntensity: .35, roughness: .9 }), 0, 15, -10, scene, false);
  let screen = add(new T.PlaneGeometry(17, 8.5), new T.MeshBasicMaterial({ map: tx.logo, toneMapped: false }), 0, 13.6, -9.8, scene, false);
  let frameMat = M({ color: '#ffd23a', metalness: .7, roughness: .3, emissive: '#5a3a00', emissiveIntensity: .4 });
  add(new T.BoxGeometry(17.8, .35, .3), frameMat, 0, 17.95, -9.75, scene, false); add(new T.BoxGeometry(17.8, .35, .3), frameMat, 0, 9.25, -9.75, scene, false);
  v.bulbs = [];
  let bulbMat = new T.MeshBasicMaterial({ color: '#fff2b0', toneMapped: false }), bulbGeo = new T.SphereGeometry(.13, 10, 8);
  for (let s of [-1, 1]) {
    let col = add(new T.BoxGeometry(1.4, 16, 1), M({ color: '#1c0e36', roughness: .4, metalness: .4 }), s * 10.8, 8, -9.2);
    for (let k = 0; k < 14; k++) { let b = new T.Mesh(bulbGeo, bulbMat.clone()); b.position.set(s * 10.8, 1.2 + k * 1.05, -8.65); scene.add(b); v.bulbs.push(b) }
    let strip = add(new T.BoxGeometry(.18, 15, .2), new T.MeshBasicMaterial({ color: s < 0 ? '#ff5ad1' : '#5ad1ff', toneMapped: false }), s * 10.1, 8, -8.7, scene, false);
  }
  // Pubblico in primo piano (sagome scure che esultano).
  let aud = v.aud = { list: [] }, R = prng(7), headG = new T.SphereGeometry(.34, 12, 10), bodyG = new T.CapsuleGeometry(.42, .5, 4, 10);
  let cnt = MOBILE ? 22 : 34, hm = new T.InstancedMesh(headG, new T.MeshStandardMaterial({ color: '#2a2040', roughness: .7 }), cnt), bm = new T.InstancedMesh(bodyG, new T.MeshStandardMaterial({ color: '#1a1430', roughness: .8 }), cnt);
  for (let i = 0; i < cnt; i++) { let row = i % 2, x = -17 + (i / cnt) * 34 + (R() - .5) * .6 + row * .5, z = 9 + row * 1.6 + R() * .4; aud.list.push({ x, z, y: row * .55, ph: R() * 6.28, amp: .5 + R() * .5 }) }
  hm.castShadow = false; bm.castShadow = false; scene.add(hm, bm); aud.hm = hm; aud.bm = bm;
  // Riflettore visibile (cono).
  v.cone = new T.Mesh(new T.CylinderGeometry(.35, 2.6, 18, 32, 1, true), new T.MeshBasicMaterial({ map: tx.cone, color: '#fff2c0', transparent: true, opacity: .0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
  v.cone.position.y = 9; scene.add(v.cone);
  v.pool = add(new T.CircleGeometry(2.4, 40), new T.MeshBasicMaterial({ map: tx.glow, color: '#fff2c0', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, .43, 0, scene, false); v.pool.rotation.x = -Math.PI / 2;
  // Sedie.
  d.ids.forEach((id, i) => v.chairs.set(id, makeChair(v, id, seatPos(i, n))));
  // Coriandoli.
  let dm = v.dm = new T.Object3D(); v.col = new T.Color();
  v.confetti = { list: [], mesh: new T.InstancedMesh(new T.PlaneGeometry(.16, .26), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 260) };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  resize(v); v.ready = true;
  import('./three-assets.js?v=3').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, 'studio', 0.3) } }).catch(e => console.warn('Quiz delle Sedie: rilievo non caricato', e));
}
function makeChair(v, id, p) {
  let T = v.T, scene = v.scene, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.4), light = color.clone().lerp(new T.Color('#ffffff'), .5);
  let g = new T.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
  let chrome = new T.MeshStandardMaterial({ color: '#d8dce8', metalness: .95, roughness: .18 }), steel = new T.MeshStandardMaterial({ color: '#5a6072', metalness: .8, roughness: .35 });
  const part = (geo, mat, x, y, z, parent) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o };
  // Base con l'anello del colore del concorrente.
  part(new T.CylinderGeometry(1, 1.1, .3, 32), steel, 0, .55, 0, g);
  let ring = part(new T.TorusGeometry(1.02, .06, 8, 40), new T.MeshBasicMaterial({ color, toneMapped: false }), 0, .7, 0, g); ring.rotation.x = Math.PI / 2;
  // Pistone telescopico (tre stadi).
  let pistons = [[.34, steel], [.26, chrome], [.19, chrome]].map(([r, m]) => { let geo = new T.CylinderGeometry(r, r, 1, 20); geo.translate(0, .5, 0); return part(geo, m, 0, .7, 0, g) });
  // Seduta: poltroncina imbottita del colore del concorrente.
  let seat = new T.Group(); g.add(seat);
  let cushion = new T.MeshStandardMaterial({ color, roughness: .45 }), trim = new T.MeshStandardMaterial({ color: '#ffd23a', metalness: .8, roughness: .25 });
  part(new T.CylinderGeometry(.5, .42, .14, 24), chrome, 0, -.04, 0, seat);
  let sbox = part(new T.BoxGeometry(1.15, .26, 1.0), cushion, 0, .16, 0, seat);
  part(new T.BoxGeometry(1.2, .08, 1.05), trim, 0, .02, 0, seat);
  let back = part(new T.BoxGeometry(1.15, 1.25, .22), cushion, 0, .85, -.48, seat); back.rotation.x = .12;
  part(new T.BoxGeometry(1.2, .1, .26), trim, 0, 1.47, -.55, seat).rotation.x = .12;
  for (let s of [-1, 1]) { part(new T.BoxGeometry(.14, .42, .9), cushion, s * .62, .42, .02, seat); part(new T.BoxGeometry(.18, .07, .92), trim, s * .62, .64, .02, seat) }
  // Personaggio seduto (stesso stile degli omini 3D degli altri minigiochi).
  let body = new T.Group(); body.rotation.y = Math.PI; seat.add(body);
  let rig = new T.Group(); body.add(rig); rig.position.set(0, -.42, .08);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42 }), dmm = new T.MeshStandardMaterial({ color: dark, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  let torsoC = part(new T.CapsuleGeometry(.34, .46, 6, 14), cm, 0, 1.02, 0, rig);
  let belly = part(new T.SphereGeometry(.27, 14, 10), lm, 0, .95, -.14, rig); belly.scale.set(1, 1.15, .7);
  let head = new T.Group(); head.position.set(0, 1.66, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .05, .02, head); cap.rotation.x = -.18;
  let brim = part(new T.CylinderGeometry(.3, .3, .05, 16, 1, false, 0, Math.PI), dmm, 0, .07, -.22, head); brim.rotation.y = Math.PI / 2; brim.scale.z = 1.3;
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.06, 10, 8), black, s * .12, -.02, -.3, head); part(new T.SphereGeometry(.022, 6, 6), white, s * .12 + .02, .01, -.355, head) }
  let mouth = part(new T.TorusGeometry(.06, .015, 6, 12, Math.PI), black, 0, -.13, -.31, head); mouth.rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.1, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .14, 0, piv); return piv };
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.13, 12, 10), skin), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.13, 12, 10), skin);
  let legL = limb(-.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dmm, new T.BoxGeometry(.22, .14, .34), lm);
  legL.rotation.x = legR.rotation.x = Math.PI / 2 - .25;
  // Colonna dei livelli dietro la sedia: 12 segmenti che si accendono, stella d'oro in cima.
  let segOn = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.3, roughness: .4 }), segOff = new T.MeshStandardMaterial({ color: '#2a2440', emissive: '#140e24', roughness: .5 }), segGeo = new T.BoxGeometry(.5, U * .78, .14);
  let segs = [];
  for (let k = 1; k <= CHAIRS_TOP; k++) { let s = new T.Mesh(segGeo, segOff); s.position.set(0, BASE + (k - .5) * U + .25, -1.45); g.add(s); segs.push(s) }
  part(new T.BoxGeometry(.7, CHAIRS_TOP * U + .4, .08), new T.MeshStandardMaterial({ color: '#120a22', metalness: .4, roughness: .5 }), 0, BASE + CHAIRS_TOP * U / 2 + .25, -1.55, g);
  let star = new T.Mesh(starGeo(T), new T.MeshStandardMaterial({ color: '#ffd23a', emissive: '#ffb000', emissiveIntensity: .25, metalness: .6, roughness: .3 })); star.position.set(0, BASE + CHAIRS_TOP * U + .75, -1.45); g.add(star);
  let halo = new T.Mesh(new T.PlaneGeometry(3, 3), new T.MeshBasicMaterial({ map: v.tx.glow, color: '#ffd23a', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.position.set(0, BASE + CHAIRS_TOP * U + .75, -1.35); g.add(halo);
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { hide: [cap, brim], torso: torsoC, torsoDeco: [belly] });
  // Etichetta HTML.
  let tag = document.createElement('div'), mine = id === v.ctx.uid; tag.className = 'chq-tag' + (mine ? ' me' : ''); tag.style.setProperty('--ink', v.ctx.color(id));
  tag.innerHTML = pic(v, id) + `<div class="chq-name"><span>${esc(mine ? 'TU' : pname(v, id).slice(0, 12))}</span><i>0</i></div><b class="chq-d"></b>`;
  v.stage.querySelector('#chq-labels').append(tag);
  let t = { el: tag, lv: tag.querySelector('.chq-name i'), d: tag.querySelector('.chq-d'), last: '' }; v.tags.set(id, t);
  return { g, x: p.x, z: p.z, seat, pistons, rig, head, armL, armR, legL, legR, segs, segOn, segOff, star, halo, y: v.shown[id] ?? 0, vy: 0, lit: -1, mood: null };
}
function starGeo(T) {
  let s = new T.Shape(); for (let k = 0; k < 10; k++) { let a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? .22 : .5; k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r) } s.closePath();
  let geo = new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelThickness: .04, bevelSize: .03, bevelSegments: 2 }); geo.center(); return geo;
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height);
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.updateProjectionMatrix();
}
function confetti(v, x, y, z, n) {
  if (!v.confetti) return;
  let L = v.confetti.list; for (let i = 0; i < n && L.length < 260; i++)L.push({ x: x + (Math.random() - .5) * 3, y: y + Math.random() * 1.5, z: z + (Math.random() - .5) * 2, vx: (Math.random() - .5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 4, rx: Math.random() * 6, ry: Math.random() * 6, life: 3.5 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, d = r.mini.chairs, ctx = v.ctx, now = ctx.now();
  events(v, now);
  if (now - (v.hudAt || 0) > 120) { v.hudAt = now; hud(v) }
  let introEl = v.stage.querySelector('#chq-intro'); if (introEl) introEl.style.display = d.phase === 'intro' && now < d.until - 300 ? 'block' : 'none';
  if (d.phase === 'recap' && now >= d.at && !v.recapShown) { v.recapShown = true; showConclusion(v) }
  // Il turno annunciato a fine riflettore.
  let annKey = d.phase === 'pick' ? d.serial : '';
  if (annKey && annKey !== v.annKey) { v.annKey = annKey; sfx(v, 'ding'); banner(v, d.turn === ctx.uid ? '🎯 Tocca a te!' : '🎯 Tocca a ' + pname(v, d.turn) + '!', d.turn === ctx.uid ? 'Scegli una casella del tabellone' : '', d.turn === ctx.uid ? 'gold' : '', 1500); if (d.turn === ctx.uid && innerWidth < 900) { let b = v.board.getBoundingClientRect(); if (b.bottom > innerHeight) v.board.scrollIntoView({ block: 'end', behavior: 'smooth' }) } }
  if (!v.ready) return;
  let T = v.T, wt = performance.now() / 1000, n = d.ids.length, alive = active(d);
  // ---- Sedie ----
  let turnC = v.chairs.get(d.turn);
  for (let id of d.ids) {
    let c = v.chairs.get(id), want = shownLevel(v, id, now), done = !!d.rank[id] && now >= d.at;
    // Molla: la sedia sale o scende con un piccolo rimbalzo.
    let acc = (want - c.y) * 38 - c.vy * 9; c.vy += acc * dt; c.y += c.vy * dt; if (c.y < -.05) { c.y = -.05; c.vy = 0 }
    let sy = BASE + c.y * U;
    c.seat.position.y = sy;
    let h = sy - .7; c.pistons[0].scale.y = Math.max(.05, Math.min(h, h * .4 + .2)); c.pistons[1].scale.y = Math.max(.05, h * .72); c.pistons[2].scale.y = Math.max(.05, h);
    let lit = Math.round(clamp(want, 0, CHAIRS_TOP));
    if (lit !== c.lit) { c.lit = lit; c.segs.forEach((s, k) => s.material = k < lit ? c.segOn : c.segOff) }
    c.segOn.emissiveIntensity = 1.1 + Math.sin(wt * 3 + c.x) * .25;
    c.star.rotation.y = wt * (done ? 2.4 : .6);
    c.star.material.emissiveIntensity = done ? 1.6 + Math.sin(wt * 6) * .4 : .25; c.halo.material.opacity = done ? .75 + Math.sin(wt * 5) * .2 : 0;
    // Animazione del personaggio.
    let m = c.mood; if (m) { m.t += dt; if (m.t > 2.4) c.mood = m = null }
    let cheer = done || (m && m.k > 0), sad = m && m.k < 0, isTurn = id === d.turn && ['pick', 'target'].includes(d.phase);
    let arm = cheer ? Math.PI * .9 + Math.sin(wt * 12 + c.x) * .3 : isTurn ? .6 + Math.sin(wt * 3) * .15 : sad ? .15 : .25 + Math.sin(wt * 1.5 + c.x) * .05;
    c.armL.rotation.z = lerp(c.armL.rotation.z, -arm, 1 - Math.exp(-dt * 10)); c.armR.rotation.z = lerp(c.armR.rotation.z, arm * (isTurn && !cheer ? .3 : 1), 1 - Math.exp(-dt * 10));
    c.armR.rotation.x = lerp(c.armR.rotation.x, isTurn && !cheer ? -1.2 : 0, 1 - Math.exp(-dt * 8));
    c.head.rotation.x = lerp(c.head.rotation.x, sad ? .45 : 0, 1 - Math.exp(-dt * 6)); c.head.rotation.y = sad ? Math.sin(wt * 9) * .35 : Math.sin(wt * .7 + c.x) * .15;
    c.rig.position.y = -.42 + (cheer ? Math.abs(Math.sin(wt * 8 + c.x)) * .12 : Math.sin(wt * 2 + c.x) * .015);
    c.legL.rotation.x = Math.PI / 2 - .25 + (cheer ? Math.sin(wt * 10) * .3 : Math.sin(wt * 2 + c.x) * .06); c.legR.rotation.x = Math.PI / 2 - .25 - (cheer ? Math.sin(wt * 10) * .3 : Math.sin(wt * 2 + c.x) * .06);
    c.g.visible = true;
  }
  // ---- Riflettore: gira durante l'estrazione, poi si ferma su chi gioca ----
  let spotId = '', spotOn = 0;
  if (d.phase === 'spin') {
    // Il riflettore va avanti e indietro da una sedia alla vicina (senza saltarne nessuna in gara) e rallenta
    // fino a fermarsi esattamente su chi gioca: niente scatti finali.
    let k = clamp((now - d.at) / SPIN_MS, 0, 1), cand = alive.length ? alive : d.ids, L = cand.length, fi = Math.max(0, cand.indexOf(d.turn));
    let P = Math.max(1, 2 * (L - 1)), pp = s => { let q = ((s % P) + P) % P; return L < 2 ? 0 : q < L ? q : P - q }, o = (d.serial * 3) % P, S = 12;
    while (pp(o + S) !== fi && S < 12 + P) S++;
    let steps = Math.floor(S * (1 - (1 - Math.min(1, k / .9)) ** 2)), idx = pp(o + steps);
    spotId = cand[idx]; spotOn = 1; if (steps !== v.spinStep) { v.spinStep = steps; sfx(v, 'tick') }
  } else if (['pick', 'target', 'show'].includes(d.phase) && d.turn) { spotId = d.turn; spotOn = 1 }
  let sc = v.chairs.get(spotId);
  if (sc) { v.spot.x = lerp(v.spot.x, sc.x, 1 - Math.exp(-dt * (d.phase === 'spin' ? 30 : 8))); v.spot.z = lerp(v.spot.z ?? 0, sc.z, 1 - Math.exp(-dt * 8)) }
  v.spot.k = lerp(v.spot.k, spotOn, 1 - Math.exp(-dt * 6));
  let spY = sc ? sc.seat.position.y : 2;
  v.cone.position.set(v.spot.x, 9.6, (v.spot.z || 0) + .2); v.cone.material.opacity = .22 * v.spot.k;
  v.pool.position.set(v.spot.x, .43, (v.spot.z || 0)); v.pool.material.opacity = .55 * v.spot.k;
  v.spotL.position.set(v.spot.x, 19, (v.spot.z || 0) + 4); v.spotL.target.position.set(v.spot.x, spY, v.spot.z || 0); v.spotL.intensity = 260 * v.spot.k;
  // ---- Lampadine e pubblico ----
  v.bulbs.forEach((b, i) => { let on = (Math.floor(wt * 6) + i) % 3 !== 0; b.material.color.set(on ? '#fff2b0' : '#5a4a20') });
  let cheerAll = d.phase === 'show' && now >= d.at && now < d.at + 2000, dm = v.dm;
  v.aud.list.forEach((a, i) => {
    let jump = cheerAll ? Math.abs(Math.sin(wt * 9 + a.ph)) * .35 * a.amp : Math.sin(wt * 1.3 + a.ph) * .03;
    dm.position.set(a.x, a.y + .9 + jump, a.z); dm.rotation.set(0, 0, 0); dm.scale.setScalar(1); dm.updateMatrix(); v.aud.bm.setMatrixAt(i, dm.matrix);
    dm.position.set(a.x, a.y + 1.75 + jump, a.z); dm.updateMatrix(); v.aud.hm.setMatrixAt(i, dm.matrix);
  });
  v.aud.bm.instanceMatrix.needsUpdate = true; v.aud.hm.instanceMatrix.needsUpdate = true;
  // ---- Coriandoli ----
  let C = v.confetti, col = v.col, cn = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.6, p.vy - 6 * dt); p.x += (p.vx + Math.sin(p.life * 4) * .8) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; p.rx += dt * 5; p.ry += dt * 3; if (p.y < .45) { p.y = .45; p.vx = p.vz = 0 } }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(Math.min(1, p.life * 2)); dm.updateMatrix(); C.mesh.setMatrixAt(cn, dm.matrix); C.mesh.setColorAt(cn, col.set(p.color)); cn++ }
  C.mesh.count = cn; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
  // ---- Camera: inquadra tutte le sedie, si avvicina un po' a chi gioca ----
  let cam = v.camera, aspect = v.w / v.h, xs = [...v.chairs.values()].map(c => c.x), half = (Math.max(...xs) - Math.min(...xs)) / 2 + 2.2;
  let vf = 42 * Math.PI / 180, distV = 7 / Math.tan(vf / 2), distH = half / (Math.tan(vf / 2) * aspect), dist = Math.max(distV, distH) + 3;
  let intro = d.phase === 'intro' ? clamp((now - d.at) / (INTRO_MS - 1200), 0, 1) : 1;
  let focus = ['pick', 'target', 'show'].includes(d.phase) && sc ? 1 : 0; v.camF = lerp(v.camF || 0, focus, 1 - Math.exp(-dt * 2));
  let cy0 = Math.max(5.6, -.4 + dist * Math.tan(vf / 2) * .9), fx = (sc ? sc.x : 0) * .3 * v.camF, fy = cy0 + (sc ? (spY - 5.6) * .2 : 0) * v.camF;
  v.camX = lerp(v.camX, fx, 1 - Math.exp(-dt * 3)); v.camY = lerp(v.camY ?? cy0, fy, 1 - Math.exp(-dt * 3));
  let zoom = 1 - .1 * v.camF, sway = Math.sin(wt * .25) * .6;
  let ang = lerp(-.55, 0, ease(intro)), R0 = dist * zoom * lerp(.6, 1, ease(intro));
  cam.position.set(v.camX + Math.sin(ang) * R0 + sway, v.camY + 1.4 + lerp(3, 0, ease(intro)), Math.cos(ang) * R0);
  cam.lookAt(v.camX * .9, v.camY, -.8);
  v.renderer.render(v.scene, cam);
  // ---- Etichette ----
  let vec = v._vec || (v._vec = new T.Vector3());
  for (let id of d.ids) {
    let c = v.chairs.get(id), t = v.tags.get(id);
    vec.set(c.x, c.seat.position.y + 2.05, c.z); vec.project(cam);
    let x = (vec.x * .5 + .5) * v.w, y = (-vec.y * .5 + .5) * v.h;
    t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    let lv = String(shownLevel(v, id, now)), done = !!d.rank[id] && now >= d.at, cls = (id === d.turn && ['pick', 'target', 'show'].includes(d.phase) ? ' turn' : '') + (done ? ' top' : '');
    if (t.lv.textContent !== (done ? '🏆' : lv)) t.lv.textContent = done ? '🏆' : lv;
    if (t.last !== cls) { t.last = cls; t.el.classList.toggle('turn', cls.includes('turn')); t.el.classList.toggle('top', done) }
  }
}
