// Star Party · Equilibrio sul filo
// Ogni concorrente cammina sul proprio filo teso tra due montagne, sopra il mare di nuvole. Nel riquadro in basso
// appare una freccia con un cerchio che si stringe: premi la freccia giusta quando il cerchio combacia.
// PERFETTO = passo lungo (5 di fila = corsetta), BUONO = passo corto, sbagliata / in ritardo / a vuoto = barcolli.
// Alla terza barcollata cadi giù tra le nuvole e sei fuori. Più si va avanti più le frecce arrivano veloci; ogni tanto
// arriva una RAFFICA di vento (3 frecce di fila, un po' più ravvicinate). Ogni freccia ha il suo colore, uguale sul pulsante.
// Classifica: prima chi arriva sull'altra montagna (in ordine di arrivo), poi tutti gli altri per metri percorsi.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (solo + - * / floor, niente
// Math.random). I comandi viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione crownInput,
// stream Realtime 'crown'), quindi le regole Firebase non cambiano.
import { wearOutfit, outfitOf } from './outfit-3d.js?v=7';

export const WIRE_MS = 100000;
export const WIRE_DT = 50;
const DT = WIRE_DT, TICKS = WIRE_MS / DT;
const TOUR = 7600, GRACE = 4000, END_SHOW = 3200;
export const WIRE_LEN = 75;
const LEN = WIRE_LEN, PERF = 2, GOOD = 4, LEAD = 30, FIRST = 34, CALM = 14;
const STEP_P = 1.1, STEP_G = .6, RUN_EVERY = 5, RUN_BONUS = 2.2, FALL_AT = 3, HEAL = 5;
const check = (v, msg) => { if (!v) throw Error(msg) };
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// Direzioni: 0 ←, 1 ↑, 2 ↓, 3 →. Il contrario di d è 3-d.
export const WIRE_ARROWS = ['←', '↑', '↓', '→'];
// Maschera: (direzione+1) | parità<<3. La parità cambia a ogni pressione, così due pressioni uguali di fila si distinguono.
export const wireValidMask = m => Number.isInteger(m) && m >= 0 && m <= 15 && (m & 7) <= 4;

// ---------------------------------------------------------------------------------------------
// Le frecce: uguali per tutti, stessi tempi. k: 0 normale, 1 raffica (k 2, il vecchio piccione al contrario, non esce più).
// ---------------------------------------------------------------------------------------------
const promptCache = new Map();
export function wirePrompts(seed) {
  let c = promptCache.get(seed); if (c) return c;
  let out = [], t = FIRST, n = 0, nextSp = 9 + Math.floor(roll(seed, 1) * 4), prev = -1, prev2 = -1;
  const dir = () => { let d; for (let tries = 0; tries < 6; tries++) { d = Math.floor(roll(seed, 100 + n, tries) * 4); if (!(d === prev && d === prev2)) break } prev2 = prev; prev = d; return d };
  while (t < TICKS - 10) {
    let gap = Math.max(13, Math.round(22 - 9 * Math.min(1, t / 1300)));
    if (n >= nextSp) {
      // Raffica: 3 frecce un po' più ravvicinate (mai sotto 0,55 s), con una pausa prima e dopo.
      let sp = Math.max(11, Math.round(gap * .78)); t += 4; for (let j = 0; j < 3; j++) { out.push({ t: t + j * sp, d: dir(), k: 1, g: j }); n++ } t += 2 * sp + gap + 6;
      nextSp = n + 8 + Math.floor(roll(seed, 300 + n) * 5);
    } else { out.push({ t, d: dir(), k: 0 }); n++; t += gap }
  }
  if (promptCache.size > 6) promptCache.clear(); promptCache.set(seed, out);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.wireIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash((r.mini.crownKey || 'x') + '|' + id);
  let skill = clampN(r.players[id]?.cpuSkill ?? (.45 + .45 * unit(base) + .2 * (unit(seed) - .5)), .3, .97);
  return { seed, skill };
}
function initial(r) {
  let list = ids(r), seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, arrived: 0 };
  s.players = list.map((id, i) => {
    let pr = profile(r, id);
    return { id, i, dist: 0, k: 0, wob: 0, okRun: 0, streak: 0, best: 0, perf: 0, good: 0, miss: 0, runs: 0, out: 0, arr: 0, place: 0, prev: 0, lastHit: -99, lastG: -1, lastT: 0, skill: pr.skill, seed: pr.seed };
  });
  return s;
}
function ev(s, k, p, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', ...extra }); if (s.ev.length > 80) s.ev.splice(0, s.ev.length - 80) }
function wobble(s, p, why, q) {
  p.wob++; p.okRun = 0; p.streak = 0; p.miss++; p.lastG = 0; p.lastT = s.tick;
  p.calm = s.tick + CALM;
  ev(s, 'judge', p, { g: 0, why, pk: q ?? -1 });
  if (p.wob >= FALL_AT) { p.out = s.tick; ev(s, 'fall', p, { dist: p.dist }) }
}
function judge(s, p, g, why = '') {
  let q = p.k; p.k++;
  if (!g) { wobble(s, p, why, q); return }
  p.lastHit = s.tick; p.lastG = g; p.lastT = s.tick; p.okRun++;
  if (g === 2) { p.perf++; p.streak++; p.best = Math.max(p.best, p.streak); p.dist += STEP_P } else { p.good++; p.streak = 0; p.dist += STEP_G }
  ev(s, 'judge', p, { g, pk: q });
  if (g === 2 && p.streak % RUN_EVERY === 0) { p.dist += RUN_BONUS; p.runs++; ev(s, 'run', p) }
  if (p.okRun >= HEAL && p.wob > 0) { p.wob--; p.okRun = 0; ev(s, 'heal', p) }
  if (p.dist >= LEN) { p.dist = LEN; p.arr = s.tick; p.place = ++s.arrived; ev(s, 'arrive', p, { place: p.place }) }
}
function pressKey(s, p, dir, P) {
  let q = P[p.k], t = s.tick;
  if (q && t >= q.t - GOOD) {
    let want = q.d;
    if (dir === want) judge(s, p, Math.abs(t - q.t) <= PERF ? 2 : 1);
    else judge(s, p, 0, 'wrong');
  }
}
function cpuJudge(s, p, P) {
  let q = P[p.k], u = roll(p.seed, p.k), sk = p.skill, sp = Math.min(1, q.t / 1300);
  let miss = .012 + (1 - sk) * .075 + sp * .035 * (1.25 - sk) + (q.k ? .04 * (1.1 - sk) : 0) - (p.wob >= 2 ? .01 : 0);
  let perf = .3 + sk * .58 - sp * .12;
  judge(s, p, u < miss ? 0 : u < miss + perf * (1 - miss) ? 2 : 1, u < miss ? (roll(p.seed, p.k, 9) < .5 ? 'late' : 'wrong') : '');
}
function step(r, s, maps) {
  s.tick++;
  let t = s.tick, P = wirePrompts(s.seed);
  for (let p of s.players) {
    if (p.out || p.arr) continue;
    if (cpuAt(r, p.id, t)) {
      while (!p.out && !p.arr && p.k < P.length && P[p.k].t + Math.floor(roll(p.seed, p.k, 3) * 3) - 1 <= t) cpuJudge(s, p, P);
    } else {
      let m = maps.get(p.id)?.get(t);
      if (m !== undefined && m !== p.prev) { p.prev = m; if (m & 7) pressKey(s, p, (m & 7) - 1, P) }
    }
    while (!p.out && !p.arr && p.k < P.length && t > P[p.k].t + GOOD) judge(s, p, 0, 'late');
    // Dopo uno sbaglio la freccia troppo vicina viene saltata (senza penalità), così il cerchio dopo parte sempre largo come al solito.
    while (!p.out && !p.arr && p.calm && p.k < P.length && P[p.k].t < p.calm) p.k++;
  }
  // Fine: nessuno più sul filo, oppure ne resta uno solo che ha già superato tutti i caduti (posizione decisa, anche dopo l'arrivo del penultimo).
  let alive = s.players.filter(p => !p.out && !p.arr);
  if (!alive.length) finish(s);
  else if (alive.length === 1 && s.players.length > 1) {
    let a = alive[0], fallen = s.players.filter(p => p.out);
    if ((!fallen.length || fallen.every(p => a.dist > p.dist))) { a.lastAlive = 1; finish(s) }
  }
  if (!s.end && t >= TICKS) finish(s);
}
function finish(s) { if (s.end) return; s.end = s.tick; let w = rowsOf(s)[0]; ev(s, 'win', null, { win: w?.id || '' }) }
function rank(s) {
  return [...s.players].sort((a, b) => (b.arr ? 1 : 0) - (a.arr ? 1 : 0) || (a.arr && b.arr ? a.arr - b.arr || a.place - b.place : 0) || b.dist - a.dist || (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.out - a.out || b.perf - a.perf || a.i - b.i);
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function wireSim(r, now, extraId = '', extra = []) {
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
export function wireClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e la Pressa)
// ---------------------------------------------------------------------------------------------
export function wireStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.wireIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + WIRE_MS;
  m.crownInputs = Object.fromEntries(m.wireIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function wireInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'wire' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && wireValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return rank(s).map((p, i) => ({ id: p.id, place: i + 1, arrived: !!p.arr, time: p.arr ? p.arr * DT : 0, dist: Math.round(p.dist * 10) / 10, fell: !!p.out, last: !!p.lastAlive, perfect: p.perf, good: p.good, miss: p.miss, best: p.best, runs: p.runs }));
}
export function wireRows(r, now) { let m = r.mini; return rowsOf(wireSim(r, Math.min(now, m.deadline))) }
export function wireComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'wire' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + END_SHOW) return true;
  let s = wireSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export const __wireTest = { initial, step, rowsOf, wirePrompts, TICKS, DT, LEN, PERF, GOOD, LEAD };


// =============================================================================================
// Vista 3D (three.js): fili paralleli tra due montagne innevate, mare di nuvole sotto, telecamera alle spalle.
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYDIR = { ArrowLeft: 0, KeyA: 0, ArrowUp: 1, KeyW: 1, ArrowDown: 2, KeyS: 2, ArrowRight: 3, KeyD: 3 };
const GAP = 4.2, SAG = 2.6;
const wireY = d => -SAG * Math.sin(Math.PI * clamp(d, 0, LEN) / LEN);
const ARROW_SVG = ['M8 50 L46 18 L46 36 L92 36 L92 64 L46 64 L46 82 Z', 'M50 8 L82 46 L64 46 L64 92 L36 92 L36 46 L18 46 Z', 'M50 92 L82 54 L64 54 L64 8 L36 8 L36 54 L18 54 Z', 'M92 50 L54 18 L54 36 L8 36 L8 64 L54 64 L54 82 Z'];
const arrowSvg = d => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${ARROW_SVG[d]}"/></svg>`;
const ARROW_NAMES = ['sinistra', 'su', 'giù', 'destra'];
// Un colore per direzione, uguale nel riquadro e sul pulsante: ← rosa, ↑ verde, ↓ azzurro, → giallo.
const DIR_COLORS = ['#ff6fae', '#5fe08a', '#5ab8ff', '#ffd23a'];

const css = `
.wf-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.wf-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.wf-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#bfe9ff 55%,#5ab0ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #1c2a4a)}
.wf-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#ffe98a 50%,#ffb02a);-webkit-background-clip:text;background-clip:text}
.wf-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.wf-head p b{color:#ffe35a}
.wf-clock{text-align:right;background:linear-gradient(180deg,#1f3150e6,#101828e6);border:1px solid #9fdcff88;border-radius:16px;padding:6px 14px}
.wf-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.wf-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#bfe9ff}
.wf-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:linear-gradient(#5aa8ea,#cfe9ff 60%,#fff);border:3px solid #fff;box-shadow:0 0 0 5px #1c2a4a,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.wf-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.wf-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.wf-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.wf-pic{position:relative;width:38px;height:38px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.4);display:grid;place-items:center;font-size:1.2rem}
.wf-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.wf-tag.me .wf-pic{width:46px;height:46px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.wf-name{padding:2px 9px 3px;border-radius:999px;font-size:.68rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(16,24,40,.8);border:2px solid var(--ink,#fff);text-shadow:0 1px 2px #000}
.wf-tag.me .wf-name{background:var(--ink,#fff);color:#101828;text-shadow:none}
.wf-name i{font-style:normal;margin-left:4px}
.wf-tag.wob .wf-pic{animation:wf-wob .25s infinite alternate}
@keyframes wf-wob{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
.wf-tag.out{opacity:.55;filter:grayscale(.7)}
.wf-av{flex:none;width:24px;height:24px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.85rem}
.wf-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.wf-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none;flex-wrap:wrap;max-width:34%}
.wf-chip{display:grid;place-items:center;min-width:64px;padding:5px 11px;border-radius:14px;background:rgba(16,24,40,.72);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.3);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.wf-chip b{font-size:1.25rem;line-height:1;color:#ffe35a;font-variant-numeric:tabular-nums}
.wf-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.wf-bal{display:flex;gap:4px;margin-top:2px}.wf-bal i{width:12px;height:12px;border-radius:50%;background:#7dff8a;box-shadow:0 0 6px #7dff8a}.wf-bal i.lost{background:#ff5a5a33;box-shadow:none;border:1px solid #ff8a8a}
.wf-chip.danger{border-color:#ff7a5a;animation:wf-pulse .4s infinite alternate}
@keyframes wf-pulse{to{transform:scale(1.06)}}
.wf-track{position:absolute;z-index:4;left:50%;top:10px;transform:translateX(-50%);width:min(560px,42%);padding:6px 34px 8px;border-radius:16px;background:rgba(16,24,40,.74);border:2px solid #bfe9ff;pointer-events:none}
.wf-track>small{display:block;text-align:center;font-weight:1000;font-size:.82rem;color:#bfe9ff;letter-spacing:.06em;white-space:nowrap}
.wf-line{position:relative;height:28px;margin-top:2px}
.wf-line:before{content:'';position:absolute;left:0;right:0;top:50%;height:2px;background:repeating-linear-gradient(90deg,#fff 0 6px,#fff6 6px 10px);transform:translateY(-50%)}
.wf-line .m0,.wf-line .m1{position:absolute;top:50%;transform:translate(-50%,-50%);font-size:1.2rem}.wf-line .m0{left:-18px}.wf-line .m1{left:calc(100% + 18px)}
.wf-dot{position:absolute;top:50%;transform:translate(-50%,-50%);transition:left .25s linear}
.wf-dot .wf-av{width:22px;height:22px;border-color:var(--ink,#fff)}
.wf-dot.me{z-index:3}.wf-dot.me .wf-av{width:28px;height:28px;box-shadow:0 0 0 2px #fff,0 0 10px var(--ink,#fff)}
.wf-dot.out{opacity:.45;filter:grayscale(1)}.wf-dot.arr .wf-av{box-shadow:0 0 0 2px #ffe35a,0 0 10px #ffe35a}
.wf-box{position:absolute;z-index:6;left:50%;bottom:calc(var(--keysH,0px) + 18px);transform:translateX(-50%);display:flex;align-items:center;gap:12px;pointer-events:none}
.wf-frame{position:relative;width:var(--bs,118px);height:var(--bs,118px);border-radius:24px;background:rgba(16,24,40,.78);border:4px solid #fff;box-shadow:0 0 0 3px #1c2a4a,0 10px 30px #0007;display:grid;place-items:center;overflow:visible}
.wf-frame.perfect{border-color:#ffe35a;box-shadow:0 0 0 3px #1c2a4a,0 0 28px #ffe35a}
.wf-frame.good{border-color:#7dff8a}.wf-frame.bad{border-color:#ff5a5a;animation:wf-shake .25s}
@keyframes wf-shake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.wf-arrow{width:68%;height:68%;fill:var(--dc,#fff);filter:drop-shadow(0 3px 0 #0006);opacity:0;transition:opacity .08s}
.wf-arrow svg{width:100%;height:100%;display:block}

.wf-ring{position:absolute;inset:-4px;border-radius:26px;border:5px solid #ffe35a;box-shadow:0 0 12px #ffe35a;opacity:0;pointer-events:none}
.wf-frame.gust .wf-ring{border-color:#5ae0ff;box-shadow:0 0 12px #5ae0ff}.wf-frame.pigeon .wf-ring{border-color:#ff7a7a;box-shadow:0 0 12px #ff7a7a}
.wf-tagk{position:absolute;z-index:3;left:50%;top:-40px;transform:translateX(-50%);white-space:nowrap;padding:3px 10px;border-radius:999px;font-size:.72rem;font-weight:1000;display:none}
.wf-frame.gust .wf-tagk{display:block;background:#5ae0ff;color:#06303a}.wf-frame.pigeon .wf-tagk{display:block;background:#ff7a7a;color:#3a0606}
.wf-next{display:flex;gap:6px;align-items:center;opacity:.9}
.wf-next span{width:40px;height:40px;border-radius:12px;background:rgba(16,24,40,.62);border:2px solid #ffffff88;display:grid;place-items:center;fill:#fff}
.wf-next span svg{width:70%;height:70%}.wf-next span.gust{border-color:#5ae0ff;fill:#9ff0ff}.wf-next span.pigeon{border-color:#ff7a7a;fill:#ff8a8a}
.wf-next{display:none!important}
.wf-judge{position:absolute;left:50%;bottom:calc(100% + 34px);transform:translateX(-50%);font-weight:1000;font-size:clamp(1.2rem,3.4vw,2rem);white-space:nowrap;color:#fff;text-shadow:0 3px 0 #1c2a4a,0 0 14px #000a;opacity:0}
.wf-judge.on{animation:wf-pop .6s ease-out}
.wf-judge.g2{color:#ffe35a}.wf-judge.g1{color:#7dff8a}.wf-judge.g0{color:#ff8a8a}
@keyframes wf-pop{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}15%{opacity:1;transform:translate(-50%,0) scale(1.12)}70%{opacity:1;transform:translate(-50%,-6px) scale(1)}100%{opacity:0;transform:translate(-50%,-14px)}}
.wf-keys{position:absolute;z-index:7;left:10px;right:10px;bottom:10px;display:grid;grid-template-columns:1fr 1fr 14px 1fr 1fr;gap:10px}.wf-keys .wf-key:nth-child(3){grid-column:4}.wf-keys .wf-key:nth-child(4){grid-column:5}
.wf-key{height:88px;border-radius:20px!important;border:3px solid var(--dc,#fff);background:linear-gradient(180deg,color-mix(in srgb,var(--dc,#3a5a8a) 55%,#1c2a4a),#1c2a4a);box-shadow:0 6px 0 #0c1628,0 10px 20px #0006;display:grid;place-items:center;padding:0;fill:#fff;touch-action:none;-webkit-tap-highlight-color:transparent;cursor:pointer}
.wf-key svg{width:46px;height:46px}
.wf-key.on{transform:translateY(4px);box-shadow:0 2px 0 #0c1628;background:var(--dc,#ffe98a);fill:#1c2a4a}
.wf-key small{display:none}
.wf-banner{position:absolute;left:50%;top:clamp(110px,28%,260px);transform:translate(-50%,-50%);z-index:8;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fffef0,#ffe98a);color:#3a2a06;box-shadow:0 10px 30px #0006;animation:wf-in .35s cubic-bezier(.2,1.5,.4,1)}
.wf-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.wf-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a5a);color:#4a0a0a}
.wf-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.wf-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px rgba(255,200,60,.7),0 10px 30px #0006}
.wf-banner.wind{background:linear-gradient(180deg,#e6fbff,#8fe6ff);color:#06303a}
@keyframes wf-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.wf-count{position:absolute;inset:0;z-index:7;display:none;place-items:center;pointer-events:none}
.wf-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #1c2a4a;text-shadow:0 8px 0 #1c2a4a,0 0 40px #5ab0ff;animation:wf-beat .9s ease both}
.wf-count span.go{color:#ffe35a}
@keyframes wf-beat{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.wf-intro{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:8;width:min(620px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#1f3150f2,#101828f2);border:3px solid #bfe9ff;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:wf-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes wf-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.wf-intro small{letter-spacing:.2em;font-weight:900;color:#bfe9ff;font-size:.62rem}
.wf-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;color:#fff;text-shadow:0 3px 0 #1c2a4a}
.wf-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.wf-intro p b{color:#ffe35a}
.wf-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.wf-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.74rem;font-weight:900}
.wf-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none}
.wf-spect .wf-spec{display:block}
.wf-spect .wf-keys,.wf-spect .wf-box,.wf-spect .wf-help{display:none!important}
.wf-spec button{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(31,49,80,.94),rgba(16,24,40,.96));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap}
.wf-spec small{display:block;font-size:.58rem;letter-spacing:.16em;color:#bfe9ff;text-align:left}
.wf-spec b{display:block;font-size:.95rem;color:var(--ink,#fff)}
.wf-help{position:absolute;z-index:4;right:12px;bottom:12px;margin:0;padding:4px 12px;border-radius:10px;background:#101828b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.wf-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#101828e0;font-weight:900}
.wf-cine .wf-keys,.wf-cine .wf-box,.wf-cine .wf-help,.wf-cine .wf-top,.wf-cine .wf-track,.wf-cine .wf-labels{opacity:0;transition:opacity .4s}
.wf-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.wf-keys{left:auto;right:auto;left:50%;transform:translateX(-50%);width:min(420px,60%);bottom:12px;gap:8px;opacity:.85}.wf-key{height:58px;border-radius:14px!important}.wf-key svg{width:30px;height:30px}.wf-box{--keysH:66px}}
@media(pointer:coarse){.wf-help{display:none}.wf-box{--keysH:98px}}
@media(max-width:980px){.wf-head{display:none}.wf-stage{height:calc(100svh - 110px);min-height:380px;border-radius:18px}}
@media(max-width:620px){.wf-top{top:auto;bottom:auto;top:76px;max-width:none;gap:6px}.wf-chip{min-width:52px;padding:4px 8px}.wf-chip b{font-size:1rem}.wf-track{width:calc(100% - 20px);top:8px;padding:5px 30px 6px}.wf-track>small{font-size:.72rem}.wf-pic{width:30px;height:30px;border-width:2px;font-size:1rem}.wf-tag.me .wf-pic{width:36px;height:36px}.wf-name{font-size:.58rem}.wf-intro{bottom:auto;top:12%}.wf-intro p{font-size:.78rem}.wf-legend span{font-size:.66rem}.wf-key{height:76px}.wf-box{--keysH:86px;--bs:104px}.wf-next span{width:34px;height:34px}}
@media(max-height:520px) and (orientation:landscape){.wf-head{display:none}.wf-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}
 .wf-keys{left:8px;right:8px;bottom:8px;grid-template-columns:76px 76px 1fr 76px 76px;gap:8px}.wf-keys .wf-key:nth-child(3){grid-column:4}.wf-keys .wf-key:nth-child(4){grid-column:5}.wf-key{height:70px}
 .wf-box{--keysH:0px;--bs:96px;bottom:12px}.wf-next span{width:32px;height:32px}.wf-top{top:8px;max-width:26%}.wf-chip{min-width:46px;padding:3px 7px}.wf-chip b{font-size:.95rem}.wf-track{top:6px;padding:4px 30px 5px;width:min(460px,44%)}.wf-line{height:24px}.wf-intro{transform:translateX(-50%) scale(.74);transform-origin:50% 100%;bottom:2%}.wf-pic{width:28px;height:28px;border-width:2px}.wf-tag.me .wf-pic{width:34px;height:34px}.wf-name{font-size:.56rem}.wf-banner{top:34%}}
`;

export function wireDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function exactTick(v) { return (v.ctx.now() - v.r.mini.startsAt) / DT }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? wireSim(v.r, now, v.ctx.uid, v.pending) : wireSim(v.r, now) }
function walking(v) { let m = v.r.mini, now = v.ctx.now(); if (m.stage !== 'crownPlay' || now < m.startsAt || now >= m.deadline || !playing(v) || v.ctx.watch) return false; let me = v.sim?.players.find(p => p.id === v.ctx.uid); return !!me && !me.out && !me.arr && !v.sim?.end }
const name = (v, id) => v.r.players[id]?.name || 'Concorrente';

export function wireView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    wireDispose();
    if (!document.getElementById('wf-style')) { let st = document.createElement('style'); st.id = 'wf-style'; st.textContent = css; document.head.append(st) }
    let keys = [1, 2, 0, 3].map(d => `<button class="wf-key" data-d="${d}" style="--dc:${DIR_COLORS[d]}" aria-label="Freccia ${ARROW_NAMES[d]}">${arrowSvg(d)}</button>`).join('');
    ctx.app.innerHTML = `<section class="wf-wrap"><header class="wf-head"><div><small class="eyebrow">STAR PARTY · CIME GEMELLE</small><h1>Equilibrio sul <em>filo</em></h1><p>Premi la <b>freccia giusta</b> quando il cerchio combacia e attraversa fino all’altra montagna!</p></div><div class="wf-clock"><small>TEMPO</small><b id="wf-clock">1:40</b></div></header>
<div class="wf-stage wf-cine" id="wf-stage"><div class="wf-labels" id="wf-labels"></div>
<div class="wf-top"><div class="wf-chip" id="wf-me"><b id="wf-m">0 m</b><small>DI ${LEN} M</small></div><div class="wf-chip" id="wf-balc"><div class="wf-bal" id="wf-bal"><i></i><i></i><i></i></div><small>EQUILIBRIO</small></div><div class="wf-chip"><b id="wf-time">1:40</b><small>TEMPO</small></div></div>
<div class="wf-track"><small id="wf-ph">Preparati…</small><div class="wf-line" id="wf-line"><span class="m0">⛰️</span><span class="m1">🏁</span></div></div>
<div class="wf-intro" id="wf-intro"><small>STAR PARTY · MINIGIOCO · CIME GEMELLE</small><h2>🪢 EQUILIBRIO SUL FILO!</h2>
<p>Ognuno ha il suo filo teso tra due montagne, sopra le nuvole. Nel riquadro appare una <b>freccia</b> con un <b>cerchio che si stringe</b>: premi la freccia giusta quando il cerchio combacia col riquadro!</p>
<div class="wf-legend"><span>⭐ PERFETTO = passo lungo</span><span>🏃 5 perfetti di fila = corsetta</span><span>👍 BUONO = passo corto</span><span>😵 Sbagliata o saltata = barcolli</span><span>☁️ 3 barcollate = cadi e sei fuori (5 giuste di fila ne recuperano una)</span><span>💨 Raffica: 3 frecce di fila</span><span>🎨 Ogni freccia ha il colore del suo pulsante</span><span>🎵 Premi sul “tic”</span><span>🏆 Vince chi arriva primo</span></div>
<p>Frecce o WASD su PC · i 4 pulsanti in basso su telefono.</p></div>
<div class="wf-count" id="wf-count"><span>3</span></div><div class="wf-banner" id="wf-banner"></div>
<div class="wf-box" id="wf-box"><div class="wf-next left" aria-hidden="true"><span></span></div><div class="wf-frame" id="wf-frame"><span class="wf-tagk" id="wf-tagk"></span><div class="wf-arrow" id="wf-arrow"></div><i class="wf-ring" id="wf-ring"></i><b class="wf-judge" id="wf-judge"></b></div><div class="wf-next" id="wf-next"></div></div>
<div class="wf-keys" id="wf-keys">${keys}</div>
<div class="wf-spec"><button id="wf-spec" aria-label="Cambia concorrente da guardare"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="wf-spec-name">—</b></span></button></div>
<p class="wf-help">Frecce o WASD · premi quando il cerchio combacia col riquadro</p>
<div class="wf-fallback" id="wf-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
</div></section>`;
    let stage = ctx.app.querySelector('#wf-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, parity: 0, raf: 0, lastFrame: 0, walkers: new Map(), evSeen: -1, count: -1, shake: 0, hudAt: 0, bot: /wfbot/.test(location.hash), recapShown: false, watch: '', watchSet: false, w: 0, h: 0, gust: 0, botDone: -1, shownK: -2, dots: new Map() };
    if (v.bot || /wfidle/.test(location.hash)) window.__wfView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask; v.parity = last.mask >> 3 & 1 }
    if (!playing(v)) stage.classList.add('wf-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    for (let b of stage.querySelectorAll('.wf-key')) {
      on(b, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); b.classList.add('on'); press(v, +b.dataset.d, lagOf(e)) }, { passive: false });
      for (let t of ['pointerup', 'pointercancel', 'pointerleave']) on(b, t, () => b.classList.remove('on'));
    }
    on(stage.querySelector('#wf-spec'), 'click', e => { e.preventDefault(); let s = v.sim; if (!s) return; let others = s.players.filter(p => p.id !== v.ctx.uid && !p.out); if (!others.length) others = s.players.filter(p => p.id !== v.ctx.uid); if (!others.length) return; let i = others.findIndex(p => p.id === v.watch); v.watch = others[(i + 1) % others.length].id; v.watchSet = true });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      let d = KEYDIR[e.code]; if (d === undefined) return;
      e.preventDefault(); unlockAudio(v); if (e.repeat) return;
      let b = stage.querySelector(`.wf-key[data-d="${d}"]`); b?.classList.add('on'); setTimeout(() => b?.classList.remove('on'), 110);
      press(v, d, lagOf(e));
    });
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#wf-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Equilibrio sul filo 3D non disponibile', e); stage.querySelector('#wf-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) wireDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    // I comandi vengono inviati anche se la grafica va a pochi fotogrammi al secondo.
    v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) botPlay(v); flush(v) } catch { } }, 20);
  } else { view.r = r; view.ctx = ctx }
}
const lagOf = e => { let t = e?.timeStamp; return Number.isFinite(t) && t > 0 && typeof performance !== 'undefined' ? performance.now() - t : 0 };
function avatar(v, id) {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="wf-av" style="--ink:${v.ctx.color(id)}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}</span>`;
}

// ---------------------------------------------------------------------------------------------
// Comandi: ogni pressione diventa un cambio di maschera nel tick più vicino all'istante del tocco.
// ---------------------------------------------------------------------------------------------
// lag: ms trascorsi tra il tocco vero e il momento in cui il gioco lo legge (telefono lento): il tick viene anticipato.
function press(v, d, lag = 0, at = null) {
  if (!walking(v)) return;
  let tick = Math.max(1, at ?? Math.round(exactTick(v) - clamp(lag, 0, 250) / DT), v.lastTick + 1);
  if (tick > TICKS) return;
  v.parity ^= 1; let mask = (d + 1) | v.parity << 3;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
  v.sim = mySim(v);
  flush(v);
}
// Pilota automatico solo per i test (#wfbot): preme la freccia giusta in pieno ritmo (a volte un po' fuori tempo).
function botPlay(v) {
  if (!walking(v)) return;
  let P = wirePrompts(hash(v.r.mini.crownKey || 'x')), et = exactTick(v);
  v.botK ??= 0;
  while (P[v.botK] && et >= P[v.botK].t - .4) { let q = P[v.botK], off = v.botK % 9 === 4 ? 2 : 0; v.botK++; press(v, q.d, 0, q.t + off) }
}
async function flush(v) {
  if (v.ctx.watch) return;
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'crownPlay' || v.sending || now - v.lastSend < 60 || now > m.deadline + GRACE) return;
  let ack = new Set((m.crownInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'crownInput', key: m.crownKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Equilibrio sul filo: invio comandi', e) } }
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
    let master = c.createGain(); master.gain.value = .65; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
// "Tic" programmato nell'istante esatto in cui la freccia va premuta, così si va a ritmo.
function beatAt(v, delay, gust) {
  let a = v.audio; if (!a || a.ctx.state !== 'running' || !(delay >= 0) || delay > 3) return;
  let vol = sfxVolume() * .9; if (!vol) return;
  let c = a.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(gust ? 1320 : 990, t); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.22 * vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .09);
  o.connect(g).connect(a.master); o.start(t); o.stop(t + .12);
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('wire', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + dur * .3); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .3); s.stop(t + delay + dur + .05) };
  if (kind === 'perfect') { tone('triangle', 1046, 1046, .12, .2); tone('sine', 1568, 1568, .2, .14, .06) }
  else if (kind === 'good') { tone('triangle', 784, 784, .12, .16) }
  else if (kind === 'miss') { tone('sawtooth', 220, 140, .25, .1); tone('sine', 300, 180, .3, .14, .05) }
  else if (kind === 'run') { [784, 988, 1175, 1568].forEach((f, i) => tone('square', f, f, .08, .07, i * .05)); noise('highpass', 1500, 4000, .3, .12) }
  else if (kind === 'heal') { tone('sine', 660, 990, .2, .12) }
  else if (kind === 'fall') { tone('sine', 1200, 160, 1.1, .2); noise('lowpass', 1200, 200, .9, .25, .2) }
  else if (kind === 'poof') { noise('lowpass', 900, 150, .5, .3) }
  else if (kind === 'wind') { noise('bandpass', 300, 1400, 1.4, .45, 0, 1.2); noise('bandpass', 900, 300, 1.2, .25, .3, 2) }
  else if (kind === 'coo') { tone('sine', 420, 360, .18, .18); tone('sine', 400, 330, .22, .16, .24) }
  else if (kind === 'arrive') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .25, .2, i * .1)) }
  else if (kind === 'win') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .32, .2, i * .11)) }
}

// ---------------------------------------------------------------------------------------------
// Scena: cielo, mare di nuvole, montagne, fili
// ---------------------------------------------------------------------------------------------
const prng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 };
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function textures(T) {
  let R = prng(41), tx = {};
  tx.cloud = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#e9f3ff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { let x = R() * w, y = R() * h, rr = 20 + R() * 70, sh = .75 + R() * .25; for (let ox of [-w, 0, w]) for (let oy of [-h, 0, h]) { let gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr); gr.addColorStop(0, `rgba(255,255,255,${.5 * sh})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y + oy, rr, 0, 7); g.fill() } }
    for (let i = 0; i < 120; i++) { let x = R() * w, y = R() * h, rr = 30 + R() * 60; let gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(160,190,230,.22)'); gr.addColorStop(1, 'rgba(160,190,230,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill() }
  }, 6, 6);
  tx.puff = canvasTex(T, 128, 128, (g, w, h) => { let gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.55, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.wood = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#9a6a3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${60 + R() * 40},${35 + R() * 20},15,.35)`; g.lineWidth = 1 + R() * 2; let y = R() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + R() * 8 - 4, w * .6, y + R() * 8 - 4, w, y); g.stroke() } for (let x = 0; x < w; x += 32) { g.fillStyle = '#5a3a1a'; g.fillRect(x, 0, 2, h) } });
  tx.check = canvasTex(T, 128, 32, (g, w, h) => { for (let x = 0; x < 16; x++)for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8) } });
  tx.banner = canvasTex(T, 512, 96, (g, w, h) => { let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe98a'); gr.addColorStop(1, '#ffb02a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#4a2a00'; g.font = '900 56px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏁 TRAGUARDO 🏁', w / 2, h / 2 + 3) });
  tx.banner.wrapS = tx.banner.wrapT = T.ClampToEdgeWrapping;
  tx.streak = canvasTex(T, 256, 16, (g, w, h) => { let gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, h * .3, w, h * .4) });
  tx.streak.wrapS = tx.streak.wrapT = T.ClampToEdgeWrapping;
  return tx;
}
// Montagna: cono irregolare con la cima tagliata (piano per la piattaforma), roccia, neve e ciuffi d'erba.
function mountain(T, R, { r0, r1, h, top, snow = .55, flat = true, seg = 40, rock = '#7a6a62', dark = '#4a3f3c' }) {
  let geo = new T.CylinderGeometry(r1, r0, h, seg, 14, false), pos = geo.attributes.position, col = [], c = new T.Color(), cr = new T.Color(rock), cd = new T.Color(dark), cs = new T.Color('#f6faff'), cg = new T.Color('#6aa05a');
  let ph = [R() * 6, R() * 6, R() * 6];
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = (y + h / 2) / h, a = Math.atan2(z, x), rr = Math.hypot(x, z);
    if (rr > .01) {
      let amp = flat ? clamp((1 - k) * 1.6, .08, 1) : 1, n = 1 + amp * (.16 * Math.sin(a * 3 + ph[0] + k * 4) + .09 * Math.sin(a * 7 + ph[1] - k * 9) + .05 * Math.sin(a * 13 + ph[2] + k * 17));
      if (!flat || k < .97) { x *= n; z *= n }
      if (!flat && k > .99) { x *= .2; z *= .2 }
      pos.setXYZ(i, x, y + (k > .02 && k < .97 ? (R() - .5) * h * .02 : 0), z);
    }
    let sn = k > snow + .06 * Math.sin(a * 5 + ph[0]) ? 1 : 0;
    c.copy(cr).lerp(cd, clamp((Math.sin(a * 9 + k * 20 + ph[1]) * .5 + .5) * .6, 0, 1)); if (sn) c.copy(cs); if (flat && k >= .97) c.copy(cs).lerp(cg, .15);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  let mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, flatShading: true }));
  mesh.position.y = top - h / 2; mesh.receiveShadow = true;
  return mesh;
}
// Dettagli veri: abeti innevati, rocce e ceppi Quaternius (CC0) sulle cime, roccia e legno con rilievo, luce HDR del cielo.
function decorate(v, T) {
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    let scene = v.scene;
    X.useEnvironment(T, v.renderer, scene, 'sky', .35);
    X.retexture(T, scene, v.tx.wood, 'planks', { bump: 2.5, normalScale: .8 });
    let rock = X.surface(T, 'rock', [150, 140, 135], { bump: 2.5, seed: 4 });
    for (let m of v.peaks) { let mt = m.material; mt.normalMap = rock.normalMap.clone(); mt.normalMap.wrapS = mt.normalMap.wrapT = T.RepeatWrapping; mt.normalMap.repeat.set(14, 10); mt.normalMap.needsUpdate = true; mt.normalScale = new T.Vector2(.9, .9); mt.needsUpdate = true }
    return X.loadKit('./models/kit-snow.glb').then(kit => {
      if (view !== v) return;
      let specs = {}, nm = ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4', 'CommonTree_Snow_1'], props = ['Rock_Snow_1', 'Bush_Snow_1', 'Rock_Snow_3', 'TreeStump_Snow', 'WoodLog_Snow'];
      v.oldPines.forEach((p, i) => {
        (specs[nm[i % 4]] ||= []).push({ x: p.position.x, y: -.3, z: p.position.z, s: p.scale.x * 1.45, ry: i * 2.3 });
        let a = i * 2.1; (specs[props[i % 5]] ||= []).push({ x: p.position.x + Math.cos(a) * 1.6, y: -.25, z: p.position.z + Math.sin(a) * 1.6, s: 1.1 + (i % 3) * .25, ry: i });
        p.visible = false;
      });
      scene.add(X.placeKit(T, kit, specs, { shadow: !MOBILE }));
    });
  }).catch(e => console.warn('Equilibrio sul filo: dettagli 3D non caricati', e));
}

function build(v, T) {
  let stage = v.stage, n = v.r.mini.wireIds?.length || v.r.order.length;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !MOBILE; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.fog = new T.Fog('#cfe6fb', 120, 520);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .3;
  v.camera = new T.PerspectiveCamera(56, 1, .1, 1400);
  const tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .8, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  scene.add(new T.HemisphereLight('#eaf6ff', '#8a9ab8', 1.35));
  let sunDir = new T.Vector3(-.45, .62, -.65).normalize(), sun = v.sun = new T.DirectionalLight('#fff1d8', 2.5);
  sun.castShadow = !MOBILE; sun.shadow.mapSize.set(1024, 1024);
  let sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 160; sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
  v.sunDir = sunDir; scene.add(sun, sun.target);
  v.sky = new T.Mesh(new T.SphereGeometry(1200, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;
void main(){float y=vP.y;vec3 top=vec3(.16,.42,.86),mid=vec3(.45,.7,.96),hor=vec3(.86,.93,1.);vec3 c=mix(hor,mid,smoothstep(-.05,.18,y));c=mix(c,top,smoothstep(.15,.75,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.9,.7)*pow(sd,12.)*.3+vec3(1.,.97,.9)*pow(sd,600.)*2.;
if(y<0.)c=mix(hor,vec3(.92,.95,1.),clamp(-y*4.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);
  let R = prng(7), W = (n - 1) * GAP / 2;
  v.wx = i => (i - (n - 1) / 2) * GAP;
  // ---- Mare di nuvole: due strati che scorrono lenti, più qualche cumulo ----
  let seaMat = new T.MeshStandardMaterial({ map: tx.cloud, color: '#ffffff', roughness: 1, emissive: '#c9dcf5', emissiveIntensity: .35, transparent: true, opacity: .97, depthWrite: true });
  let sea = add(new T.PlaneGeometry(2400, 2400), seaMat, 0, -26, -LEN / 2, scene, false); sea.rotation.x = -Math.PI / 2;
  let sea2Map = tx.cloud.clone(); sea2Map.repeat.set(9, 9); sea2Map.needsUpdate = true;
  let sea2 = add(new T.PlaneGeometry(2400, 2400), new T.MeshBasicMaterial({ map: sea2Map, color: '#ffffff', transparent: true, opacity: .45, depthWrite: false, fog: true }), 0, -21, -LEN / 2, scene, false); sea2.rotation.x = -Math.PI / 2;
  v.sea = [sea, sea2];
  let puffMat = new T.SpriteMaterial({ map: tx.puff, color: '#ffffff', transparent: true, depthWrite: false, fog: true });
  v.puffs = [];
  for (let i = 0; i < (MOBILE ? 40 : 70); i++) {
    let s = new T.Sprite(puffMat), x = (R() - .5) * 260, z = 60 - R() * (LEN + 200), sz = 14 + R() * 26;
    if (Math.abs(x) < W + 6 && z < 10 && z > -LEN - 10 && R() < .7) x += Math.sign(x || 1) * (W + 14);
    s.position.set(x, -19 - R() * 6, z); s.scale.set(sz * 1.6, sz, 1); scene.add(s); v.puffs.push({ s, x, sp: .4 + R() * .8 });
  }
  // Nuvolette sotto i fili che passano lente (si vedono dall'alto).
  for (let i = 0; i < 14; i++) { let s = new T.Sprite(puffMat.clone()); s.material.opacity = .85; let x = (R() - .5) * (W * 2 + 20), z = -R() * LEN, sz = 6 + R() * 8; s.position.set(x, -9 - R() * 7, z); s.scale.set(sz * 1.7, sz, 1); scene.add(s); v.puffs.push({ s, x, sp: 1 + R() * 1.5, low: true }) }
  // Nuvole alte nel cielo.
  for (let i = 0; i < 18; i++) { let s = new T.Sprite(puffMat), a = R() * Math.PI * 2, d = 260 + R() * 260, sz = 40 + R() * 50; s.position.set(Math.cos(a) * d, 30 + R() * 90, -LEN / 2 + Math.sin(a) * d); s.scale.set(sz * 2, sz, 1); scene.add(s) }
  // ---- Le due montagne ----
  let r1 = W + 9, mA = mountain(T, R, { r0: 70, r1, h: 160, top: -.35, snow: .78 }); mA.position.z = r1 - 1.5; scene.add(mA);
  let mB = mountain(T, R, { r0: 70, r1, h: 160, top: -.35, snow: .74, rock: '#6f6670' }); mB.position.z = -LEN - r1 + 1.5; scene.add(mB);
  // Montagne lontane che spuntano dalle nuvole.
  for (let i = 0; i < 16; i++) {
    let side = i % 2 ? 1 : -1, x = side * (W + 50 + R() * 220), z = 80 - R() * (LEN + 260), h = 50 + R() * 110, r0 = 30 + R() * 45;
    let mm = mountain(T, R, { r0, r1: 0.6, h, top: -26 + h * (.45 + R() * .25), snow: .62 + R() * .12, flat: false, seg: 20, rock: R() < .5 ? '#77707a' : '#6a625a' }); mm.position.x = x; mm.position.z = z; scene.add(mm);
  }
  for (let i = 0; i < 6; i++) { let a = Math.PI * (.2 + R() * .6) * (i % 2 ? 1 : -1), d = 420 + R() * 120, h = 140 + R() * 120; let mm = mountain(T, R, { r0: 70 + R() * 50, r1: .6, h, top: h * .55, snow: .55, flat: false, seg: 16, rock: '#8a92a8', dark: '#6a7490' }); mm.position.set(Math.sin(a) * d, 0, -LEN / 2 - Math.cos(a) * d); scene.add(mm) }
  // ---- Piattaforme di legno, pali e traguardo ----
  let wood = M({ map: tx.wood, roughness: .85 }), dark = M({ color: '#3a2a1a' }), metal = M({ color: '#c8ccd6', metalness: .7, roughness: .3 });
  for (let [z0, z1] of [[0, 7], [-LEN - 7, -LEN]]) {
    let w = W * 2 + 6, d = z1 - z0; add(new T.BoxGeometry(w, .4, d), wood, 0, -.2, (z0 + z1) / 2);
    for (let sx of [-1, 1]) add(new T.BoxGeometry(.3, 1.1, d), dark, sx * w / 2, .45, (z0 + z1) / 2);
  }
  v.wires = [];
  let wireMat = M({ color: '#2a2a30', metalness: .6, roughness: .35 });
  for (let i = 0; i < n; i++) {
    let x = v.wx(i), pts = []; for (let k = 0; k <= 40; k++) { let d = LEN * k / 40; pts.push(new T.Vector3(x, wireY(d), -d)) }
    let tube = add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 120, .045, 6, false), wireMat, 0, 0, 0, scene, false);
    v.wires.push(tube);
    for (let [z, s] of [[0, 1], [-LEN, -1]]) {
      add(new T.CylinderGeometry(.13, .16, 2.6, 10), wood, x, 1.1, z + s * .2);
      add(new T.SphereGeometry(.18, 10, 8), metal, x, 2.45, z + s * .2, scene, false);
      // Tiranti verso la piattaforma.
      let st = add(new T.CylinderGeometry(.02, .02, 2.8, 4), wireMat, x, 1.2, z + s * 1.2, scene, false); st.rotation.x = s * .62;
    }
  }
  // Archi di partenza e traguardo.
  let arch = (z, label) => {
    let g = new T.Group(); g.position.z = z; scene.add(g); let w = W * 2 + 5;
    for (let sx of [-1, 1]) add(new T.CylinderGeometry(.25, .3, 6.5, 12), M({ color: label ? '#e8432f' : '#2a7ad8' }), sx * w / 2, 3, 0, g);
    if (label) { let b = add(new T.BoxGeometry(w + 1, 1.3, .25), [M({ color: '#e8432f' }), M({ color: '#e8432f' }), M({ color: '#e8432f' }), M({ color: '#e8432f' }), new T.MeshBasicMaterial({ map: tx.banner }), new T.MeshBasicMaterial({ map: tx.banner })], 0, 5.9, 0, g); b.rotation.y = 0 }
    else add(new T.BoxGeometry(w + 1, .5, .25), M({ map: tx.check }), 0, 6, 0, g);
    return g;
  };
  arch(3.5, false); v.finishArch = arch(-LEN - 1.5, true);
  // Rocce e abeti innevati sulle piattaforme delle cime.
  v.oldPines = []; v.peaks = [mA, mB];
  let pine = new T.Group(), pm = M({ color: '#2f6a4a', flatShading: true }), sn = M({ color: '#ffffff', flatShading: true });
  for (let k = 0; k < 3; k++) { let c = new T.Mesh(new T.ConeGeometry(1.3 - k * .3, 1.6, 7), pm); c.position.y = 1.2 + k * .9; c.castShadow = true; pine.add(c); let s = new T.Mesh(new T.ConeGeometry(.7 - k * .18, .5, 7), sn); s.position.y = 1.85 + k * .9; pine.add(s) }
  let trunk = new T.Mesh(new T.CylinderGeometry(.18, .22, .8, 6), dark); trunk.position.y = .4; pine.add(trunk);
  for (let [cz, s] of [[r1 - 1.5, 1], [-LEN - r1 + 1.5, -1]]) for (let k = 0; k < 9; k++) {
    let a = (k / 9) * Math.PI * 2 + R(), rr = r1 - 2 - R() * 2.5, x = Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    if (s * (z - cz) < -2 && Math.abs(x) < W + 4) continue;
    let p = pine.clone(); p.position.set(x, -.3, z); p.scale.setScalar(.8 + R() * .6); scene.add(p); v.oldPines.push(p);
  }
  // ---- Vento: strisce bianche che attraversano la scena durante la raffica ----
  let streakMat = new T.MeshBasicMaterial({ map: tx.streak, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide });
  v.streaks = [];
  for (let i = 0; i < 26; i++) { let s = new T.Mesh(new T.PlaneGeometry(10 + R() * 8, .18), streakMat); s.position.set((R() - .5) * 60, -2 + R() * 9, -R() * LEN); scene.add(s); v.streaks.push({ s, sp: 30 + R() * 25, ox: R() * 200 }) }
  v.streakMat = streakMat;
  // ---- Particelle ----
  v.pfx = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.08, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 300), list: [] };
  v.pfx.mesh.frustumCulled = false; v.pfx.mesh.count = 0; scene.add(v.pfx.mesh);
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 220), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  v.dm = new T.Object3D(); v.col = new T.Color();
  resize(v); v.ready = true;
  decorate(v, T);
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 66 : 54; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Equilibristi: omino col berretto del proprio colore e l'asta di bilanciamento; quando cade apre l'ombrellino.
// ---------------------------------------------------------------------------------------------
function makeWalker(v, id, idx) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), darkC = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42 }), dmm = new T.MeshStandardMaterial({ color: darkC, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  part(new T.CapsuleGeometry(.3, .42, 6, 14), cm, 0, .98, 0);
  let belly = part(new T.SphereGeometry(.24, 14, 10), lm, 0, .92, -.13); belly.scale.set(1, 1.15, .7);
  part(new T.CylinderGeometry(.32, .32, .09, 16), dmm, 0, .74, 0);
  let head = new T.Group(); head.position.set(0, 1.58, 0); rig.add(head);
  part(new T.SphereGeometry(.32, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.34, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .05, .02, head); cap.rotation.x = -.18;
  let knob = part(new T.SphereGeometry(.09, 10, 8), lm, 0, .38, .02, head);
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.055, 10, 8), black, s * .11, -.02, -.28, head); part(new T.SphereGeometry(.02, 6, 6), white, s * .11 + .02, .01, -.33, head) }
  let mouth = part(new T.TorusGeometry(.055, .014, 6, 12, Math.PI), black, 0, -.12, -.29, head); mouth.rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.09, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .13, end.parameters?.depth ? -.06 : 0, piv); return piv };
  let armL = limb(-.4, 1.25, .32, cm, new T.SphereGeometry(.11, 10, 8), skin), armR = limb(.4, 1.25, .32, cm, new T.SphereGeometry(.11, 10, 8), skin);
  armL.rotation.z = -1.25; armR.rotation.z = 1.25;
  let legL = limb(-.15, .7, .3, dmm, new T.BoxGeometry(.2, .12, .32), lm), legR = limb(.15, .7, .3, dmm, new T.BoxGeometry(.2, .12, .32), lm);
  // Asta di bilanciamento con le estremità colorate.
  let pole = new T.Group(); pole.position.set(0, 1.08, -.22); rig.add(pole);
  part(new T.CylinderGeometry(.035, .035, 3.6, 8), new T.MeshStandardMaterial({ color: '#c8a070', roughness: .6 }), 0, 0, 0, pole).rotation.z = Math.PI / 2;
  for (let s of [-1, 1]) part(new T.SphereGeometry(.12, 10, 8), cm, s * 1.82, 0, 0, pole);
  // Piccione (appare sull'asta nelle frecce "al contrario").
  let bird = new T.Group(); bird.position.set(1.3, .12, 0); pole.add(bird);
  let bm = new T.MeshStandardMaterial({ color: '#8a90a0', roughness: .6 }), bb = new T.Mesh(new T.SphereGeometry(.16, 10, 8), bm); bb.scale.set(1.3, 1, 1); bird.add(bb);
  let bh = new T.Mesh(new T.SphereGeometry(.1, 10, 8), new T.MeshStandardMaterial({ color: '#5a8a7a', roughness: .5 })); bh.position.set(.16, .13, 0); bird.add(bh);
  let beak = new T.Mesh(new T.ConeGeometry(.035, .1, 6), new T.MeshStandardMaterial({ color: '#ffb03a' })); beak.rotation.z = -Math.PI / 2; beak.position.set(.28, .12, 0); bird.add(beak);
  let wingB = new T.Mesh(new T.SphereGeometry(.12, 8, 6), new T.MeshStandardMaterial({ color: '#6a7080' })); wingB.scale.set(1.2, .5, 1.1); wingB.position.set(-.04, .06, 0); bird.add(wingB);
  bird.visible = false;
  // Ombrellino per la caduta.
  let umb = new T.Group(); umb.position.y = 2.6; umb.visible = false; rig.add(umb);
  let canopy = new T.Mesh(new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * .42), new T.MeshStandardMaterial({ color, roughness: .5, side: T.DoubleSide })); canopy.scale.set(1, .6, 1); umb.add(canopy);
  let stick = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.3, 6), dmm); stick.position.y = -.5; umb.add(stick);
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { r: .32, hide: [cap, knob] });
  v.scene.add(g);
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'wf-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'wf-pic'; pic.textContent = ch?.icon || '🤸';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'wf-name';
  let nm = document.createElement('span'); nm.textContent = mine ? 'TU' : name(v, id).slice(0, 12); let cnt = document.createElement('i'); label.append(nm, cnt);
  tagEl.append(pic, label); v.stage.querySelector('#wf-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, pole, bird, umb, tagEl, cnt, x: v.wx(idx), d: 0, y: 0, phase: 0, sway: 0, swayV: 0, init: false, shown: '', fallT: 0, fy: 0, fz: 0, spin: 0, gone: false };
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life, size = 1) {
  if (!v.pfx) return;
  let L = v.pfx.list; for (let i = 0; i < n && L.length < 290; i++) { let a = Math.random() * 6.283, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size: size * (.6 + Math.random() * .8), color: Array.isArray(color) ? color[i % color.length] : color }) }
}
function confetti(v, x, y, z, n) {
  if (!v.confetti) return;
  let L = v.confetti.list; for (let i = 0; i < n && L.length < 215; i++)L.push({ x: x + (Math.random() - .5) * 12, y: y + Math.random() * 2, z: z + (Math.random() - .5) * 6, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 3, rx: Math.random() * 6, ry: Math.random() * 6, life: 4 + Math.random() * 2, color: ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff'][i % 6] });
}
function updateParticles(v, dt) {
  let dm = v.dm, col = v.col, n = 0, { mesh, list } = v.pfx;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .96; p.vz *= .96 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let C = v.confetti; n = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.6, p.vy - 6 * dt); p.x += (p.vx + Math.sin(p.life * 4) * .8) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 5; p.ry += dt * 3 }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(Math.min(1, p.life * 2)); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function focusOf(v, s, now) {
  let me = s.players.find(p => p.id === v.ctx.uid);
  // Dopo la caduta la telecamera resta su di te per un paio di secondi, poi passa a chi è ancora sul filo.
  if (me && playing(v) && !v.ctx.watch && (!me.out || (s.tick - me.out) * DT < 2600) && !(me.arr && (s.tick - me.arr) * DT > 3000 && s.players.some(p => !p.out && !p.arr))) return me;
  let w = s.players.find(p => p.id === v.watch);
  if (!w || (w.out && (s.tick - w.out) * DT > 2600 && !s.end) || (!v.watchSet && w.arr && s.players.some(p => !p.out && !p.arr))) {
    let live = s.players.filter(p => !p.out && !p.arr).sort((a, b) => b.dist - a.dist);
    w = live[0] || [...s.players].sort((a, b) => b.dist - a.dist)[0]; v.watch = w?.id || ''; v.watchSet = false;
  }
  return w || s.players[0];
}
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  let s = v.sim = mySim(v), started = now >= m.startsAt, recap = m.stage === 'crownRecap', P = wirePrompts(s.seed);
  let me = s.players.find(p => p.id === ctx.uid), et = (Math.min(now, m.deadline) - m.startsAt) / DT;
  events(v, s, me);
  box(v, s, me, et, P);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, me, now) }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, wt = performance.now() / 1000, f = focusOf(v, s, now);
  v.stage.classList.toggle('wf-cine', now < m.startsAt - 3300);
  // Raffica in corso (globale: stesse frecce per tutti).
  let gustOn = 0; for (let k = Math.max(0, (me?.k ?? 0) - 4); k < P.length && P[k].t < et + 30; k++) { let q = P[k]; if (q.k === 1 && et > q.t - LEAD && et < q.t + 14) gustOn = 1 }
  v.gust += (gustOn - v.gust) * (1 - Math.exp(-dt * 3));
  // ---- Nuvole e vento ----
  for (let [i, sea] of v.sea.entries()) { sea.material.map.offset.x = wt * (i ? .006 : .0025) + v.gust * .0; sea.material.map.offset.y = wt * (i ? .004 : .0015) }
  for (let p of v.puffs) { p.s.position.x = p.x + ((wt * p.sp * (1 + v.gust * 6)) % 60) - 30 * (p.low ? 0 : 0) }
  v.streakMat.opacity = v.gust * .55;
  for (let st of v.streaks) { st.s.position.x = ((wt * st.sp + st.ox) % 120) - 60; st.s.lookAt(cam.position.x, st.s.position.y, cam.position.z); st.s.rotation.y += Math.PI / 2 }
  // ---- Equilibristi ----
  for (let p of s.players) {
    let k = v.walkers.get(p.id); if (!k) { k = makeWalker(v, p.id, p.i); v.walkers.set(p.id, k) }
    let target = p.arr ? LEN + 1.8 + (s.tick - p.arr) * DT / 1000 * 1.2 : p.dist; target = Math.min(target, LEN + 4.5);
    if (!k.init) { k.d = target; k.init = true }
    let moving = target - k.d;
    k.d += moving * (1 - Math.exp(-dt * (p.arr ? 3 : 5)));
    let speed = Math.max(0, moving) * 5;
    // Barcollata: spinta all'oscillazione, che poi si smorza (più barcollate = più instabile).
    let lastJudge = p.lastG === 0 && (s.tick - p.lastT) < 3;
    if (lastJudge && k.lastWobT !== p.lastT) { k.lastWobT = p.lastT; k.swayV += (p.i % 2 ? 1 : -1) * (k.sway >= 0 ? -1 : 1) * 5.5 }
    let wobAmp = p.out ? 0 : p.wob * .05;
    k.swayV += (-k.sway * 26 - k.swayV * 3.2) * dt; k.sway += k.swayV * dt;
    let sway = clamp(k.sway, -.9, .9) + Math.sin(wt * (2.2 + p.wob) + p.i) * (wobAmp + .025) - v.gust * .18;
    let x = k.x, y = (p.arr && k.d > LEN) ? -.05 : wireY(k.d) + .02, z = -k.d;
    if (p.out) {
      // Caduta: precipita, fa una capriola, poi apre l'ombrellino e scende lento tra le nuvole.
      let tt = Math.max(0, (s.tick - p.out) * DT / 1000 + 0);
      if (!k.fallT) { k.fallT = 1; k.fy = y; k.fz = clamp(z, -LEN + 1.4, -1.4); k.dir = k.sway >= 0 ? 1 : -1 }
      let fy = tt < 1 ? -4.5 * tt * tt : -4.5 - (tt - 1) * 2.2;
      y = k.fy + fy; z = k.fz; x = k.x + k.dir * Math.min(1.6, tt * 1.4);
      k.rig.rotation.z = tt < 1 ? k.dir * tt * 5 : k.dir * Math.PI * .0 + Math.sin(wt * 2) * .15;
      k.rig.rotation.x = 0; k.umb.visible = tt >= .9; k.umb.scale.setScalar(clamp((tt - .9) * 4, .01, 1));
      k.armL.rotation.z = -2.8; k.armR.rotation.z = 2.8; k.pole.visible = tt < .5;
      k.g.visible = y > -24;
      if (!k.poofed && y < -19) { k.poofed = true; burst(v, x, -20, z, 24, ['#ffffff', '#eaf4ff'], 3, 2, 1, 2.2); if (p.id === f?.id) sfx(v, 'poof', .6) }
    } else {
      k.g.visible = true; k.umb.visible = false; k.pole.visible = true;
      k.rig.rotation.z = sway; k.pole.rotation.z = -sway * .6 + Math.sin(wt * 3 + p.i) * .05;
      k.armL.rotation.z = -1.25 - sway * .3; k.armR.rotation.z = 1.25 - sway * .3;
      // Passi: le gambe si muovono solo quando avanza.
      k.phase += dt * (speed > .15 ? 7 + speed * 1.5 : 0);
      let sw = Math.sin(k.phase) * Math.min(1, speed / 1.5) * .7;
      k.legL.rotation.x = sw; k.legR.rotation.x = -sw;
      k.rig.position.y = Math.abs(Math.sin(k.phase)) * Math.min(1, speed / 2) * .08;
      if (!started) { k.armR.rotation.z = 2.4 + Math.sin(wt * 8 + p.i) * .3; k.rig.rotation.z = 0 }
      if (p.arr) { k.rig.position.y = Math.abs(Math.sin(wt * 6 + p.i)) * .4; k.armL.rotation.z = -2.6; k.armR.rotation.z = 2.6; k.rig.rotation.z = 0 }
      k.head.rotation.x = p.wob >= 2 ? Math.sin(wt * 9) * .1 : 0;
    }
    // Piccione sull'asta durante le frecce "al contrario".
    let pig = false; if (!p.out && !p.arr) { let q = P[p.k]; pig = !!q && q.k === 2 && et > q.t - LEAD }
    k.bird.visible = pig; if (pig) { k.bird.rotation.y = Math.sin(wt * 4) * .3; k.bird.position.y = .12 + Math.abs(Math.sin(wt * 6)) * .05 }
    k.g.position.set(x, y, z); k.g.rotation.y = 0; k.cy = y; k.cz = z; k.cx = x;
  }
  updateParticles(v, dt);
  // ---- Telecamera: alle spalle dell'equilibrista seguito, leggermente di lato per vedere i vicini ----
  let fk = f ? v.walkers.get(f.id) : null, fx = fk ? fk.x : 0, fz = fk ? -fk.d : 0, fy = fk ? Math.max(fk.cy ?? 0, -8) : 0, P2 = v.portrait;
  let side = clamp(-fx * .08, -.8, .8);
  let want = new T.Vector3(fx + side + .4, fy + (P2 ? 5.4 : 4.3), fz + (P2 ? 11.5 : 9.5)), look = new T.Vector3(fx + side * .5, fy + (P2 ? -1.4 : -.3), fz - (P2 ? 8 : 10)), smooth = 4;
  let ff = f && s.players.find(p => p.id === f.id);
  if (ff?.out && fk.fallT) { let tt = (s.tick - ff.out) * DT / 1000; want.set(fk.x + 2.5, fk.fy + 3.5 + Math.min(3, tt * 1.5), fk.fz + 9); look.set(fk.cx, Math.max(fk.cy, fk.fy - 14), fk.cz); smooth = 3 }
  if (ff?.arr) { want.set(fx + 4, .2 + 3.2, -LEN - 9); look.set(fx, 1.2, -LEN - 2); smooth = 2.5 }
  let tour = now - (m.tourAt || m.startsAt - TOUR), toFollow = m.startsAt - 3300 - now;
  if (!started && toFollow > -2000) {
    let k0 = ease(clamp(tour / (TOUR - 2500), 0, 1));
    let orb = new T.Vector3(lerp(70, 16, k0), lerp(26, 10, k0), lerp(-LEN - 30, 22, k0)), ol = new T.Vector3(0, lerp(-6, 0, k0), lerp(-LEN * .6, -LEN * .3, k0));
    let k = toFollow > 0 ? 0 : ease(clamp(-toFollow / 2000, 0, 1));
    want = orb.lerp(want, k); look = ol.lerp(look, k); smooth = 30;
  }
  if (s.end && !ff?.arr && (s.tick - s.end) > 10) { want.set(30, 14, -LEN / 2 + 30); look.set(0, -3, -LEN / 2 - 10); smooth = 1.2 }
  if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, q); v.look.lerp(look, q * 1.3) }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .5; cam.position.y += (Math.random() - .5) * v.shake * .4 }
  if (v.gust > .05) { cam.position.x += Math.sin(wt * 13) * v.gust * .05; cam.position.y += Math.sin(wt * 17) * v.gust * .04 }
  cam.lookAt(v.look); v.sky.position.copy(cam.position);
  v.sun.position.set(fx + v.sunDir.x * 60, fy + v.sunDir.y * 60, fz + v.sunDir.z * 60); v.sun.target.position.set(fx, fy, fz - 6);
  // ---- Etichette ----
  let W = v.w, Hh = v.h, vec = v.tmpV || (v.tmpV = new T.Vector3());
  for (let p of s.players) {
    let k = v.walkers.get(p.id);
    vec.set(k.cx, k.cy + (p.out ? 3.9 : 2.35), k.cz).project(cam);
    let vis = k.g.visible && vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15 && cam.position.distanceTo(k.g.position) < 70;
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(cam.position.distanceTo(k.g.position) * 10)); let tag = p.out ? '☂️' : p.arr ? '🏁' : p.wob ? '😵'.repeat(1) : ''; if (k.shown !== tag) { k.shown = tag; k.cnt.textContent = tag } k.tagEl.classList.toggle('wob', !p.out && !p.arr && p.wob >= 2); k.tagEl.classList.toggle('out', !!p.out) }
  }
  v.renderer.render(v.scene, cam);
}

// Il riquadro delle frecce: freccia attuale con il cerchio che si stringe, più le prossime in fila.
function box(v, s, me, et, P) {
  let st = v.stage, frameEl = v.frameEl || (v.frameEl = st.querySelector('#wf-frame'));
  if (!frameEl) return;
  let arrowEl = v.arrowEl || (v.arrowEl = st.querySelector('#wf-arrow')), ring = v.ringEl || (v.ringEl = st.querySelector('#wf-ring')), next = v.nextEl || (v.nextEl = st.querySelector('#wf-next')), tagk = v.tagkEl || (v.tagkEl = st.querySelector('#wf-tagk'));
  let q = me && !me.out && !me.arr && !s.end ? P[me.k] : null, show = q && et >= q.t - LEAD;
  let k = show ? me.k : -1;
  if (k !== v.shownK) {
    v.shownK = k;
    arrowEl.innerHTML = show ? arrowSvg(q.d) : ''; arrowEl.style.opacity = show ? 1 : 0; if (show) { arrowEl.style.setProperty('--dc', DIR_COLORS[q.d]); beatAt(v, (q.t - et) * DT / 1000, q.k === 1) }
    frameEl.classList.toggle('gust', !!show && q.k === 1); frameEl.classList.toggle('pigeon', !!show && q.k === 2);
    tagk.textContent = show ? (q.k === 1 ? '💨 RAFFICA ' + (q.g + 1) + '/3' : q.k === 2 ? '🐦 AL CONTRARIO!' : '') : '';
    let nx = ''; if (show && 0) for (let j = 1; j <= 2; j++) { let qq = P[me.k + j]; if (qq && et >= qq.t - LEAD - 6) nx += `<span class="${qq.k === 1 ? 'gust' : qq.k === 2 ? 'pigeon' : ''}">${arrowSvg(qq.d)}</span>` }
    v.nextHtml = nx; next.innerHTML = nx;
  } else if (show) {
    let nx = ''; if (0) for (let j = 1; j <= 2; j++) { let qq = P[me.k + j]; if (qq && et >= qq.t - LEAD - 6) nx += `<span class="${qq.k === 1 ? 'gust' : qq.k === 2 ? 'pigeon' : ''}">${arrowSvg(qq.d)}</span>` }
    if (nx !== v.nextHtml) { v.nextHtml = nx; next.innerHTML = nx }
  }
  if (show) { let left = q.t - et, sc = left > 0 ? 1 + left / LEAD * 1.5 : Math.max(.82, 1 + left / GOOD * .18); ring.style.opacity = left > -GOOD ? clamp(1.4 - left / LEAD, .2, 1) : 0; ring.style.transform = `scale(${sc})` }
  else ring.style.opacity = 0;
}
function judgeFx(v, g, why) {
  let st = v.stage, el = st.querySelector('#wf-judge'), fr = st.querySelector('#wf-frame');
  let txt = g === 2 ? 'PERFETTO!' : g === 1 ? 'BUONO' : why === 'early' ? 'TROPPO PRESTO!' : why === 'late' ? 'IN RITARDO!' : why === 'pigeon' ? 'AL CONTRARIO!' : 'SBAGLIATA!';
  if (el) { el.textContent = txt; el.className = 'wf-judge g' + g; void el.offsetWidth; el.classList.add('on') }
  if (fr) { fr.classList.remove('perfect', 'good', 'bad'); void fr.offsetWidth; fr.classList.add(g === 2 ? 'perfect' : g === 1 ? 'good' : 'bad'); clearTimeout(v.frT); v.frT = setTimeout(() => fr.classList.remove('perfect', 'good', 'bad'), 260) }
}

// ---------------------------------------------------------------------------------------------
// Eventi, interfaccia e conclusione
// ---------------------------------------------------------------------------------------------
function events(v, s, me) {
  let uid = v.ctx.uid, nm = id => name(v, id), last = s.ev.at(-1)?.n ?? 0, P = wirePrompts(s.seed);
  if (v.evSeen < 0) { v.evSeen = last; return }
  if (last < v.evSeen) v.evSeen = s.ev[0] ? s.ev[0].n - 1 : last; // riavvolgimento
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    let mine = e.id === uid, k = v.walkers.get(e.id), p = s.players.find(q => q.id === e.id);
    if (e.k === 'judge') {
      if (mine) { judgeFx(v, e.g, e.why); sfx(v, e.g === 2 ? 'perfect' : e.g === 1 ? 'good' : 'miss', e.g ? .8 : 1); if (!e.g) v.shake = .25 }
      if (k && e.g === 2 && v.ready) burst(v, k.x, wireY(p.dist) + .2, -p.dist, 4, ['#ffe35a', '#ffffff'], 1.2, 1.5, .4, .8);
      if (mine && !e.g && p && !p.out) { let left = FALL_AT - p.wob; if (left === 1) banner(v, '😵 Stai per cadere!', 'Ancora uno sbaglio e voli giù: concentrati!', 1300, 'bad') }
    }
    else if (e.k === 'run') { if (mine) { sfx(v, 'run'); banner(v, '🏃 CORSETTA!', '', 800, 'good') } if (k && v.ready) burst(v, k.x, wireY(p.dist) + .3, -p.dist, 10, ['#ffe35a', '#ff9d1a', '#ffffff'], 2, 2, .5, 1) }
    else if (e.k === 'heal') { if (mine) { sfx(v, 'heal'); banner(v, '⚖️ Equilibrio ritrovato!', '', 900, 'good') } }
    else if (e.k === 'fall') {
      sfx(v, 'fall', mine ? 1 : .35);
      if (mine) { v.shake = .8; banner(v, '☁️ Sei caduto!', 'Hai percorso ' + Math.round(e.dist) + ' m · ora guardi la gara', 2600, 'bad') }
      else if (!me || me.out || me.arr) banner(v, '☁️ ' + nm(e.id) + ' è caduto!', 'Ha percorso ' + Math.round(e.dist) + ' m', 1400, '');
    }
    else if (e.k === 'arrive') {
      sfx(v, mine ? 'arrive' : 'good', mine ? 1 : .4); if (v.ready) confetti(v, 0, 6, -LEN - 3, mine ? 120 : 40);
      if (mine) banner(v, '🏁 Arrivato! ' + e.place + '° posto', 'Hai attraversato tutto il filo', 2400, 'gold');
      else banner(v, '🏁 ' + nm(e.id) + ' è arrivato ' + e.place + '°!', '', 1500, 'gold');
    }
    else if (e.k === 'win') { sfx(v, 'win'); if (v.ready) confetti(v, 0, 7, -LEN - 3, 140); let w = e.win; banner(v, w ? '🏆 ' + (w === uid ? 'Hai vinto!' : nm(w) + ' vince!') : '🏆 Fine!', s.players.find(p => p.id === w)?.arr ? 'Primo ad arrivare sull’altra montagna' : 'Chi ha camminato di più', 2800, 'gold') }
  }
  v.evSeen = Math.max(v.evSeen, last);
  // Annunci di raffica e piccione per tutti, una volta sola per freccia.
  let et = (Math.min(v.ctx.now(), v.r.mini.deadline) - v.r.mini.startsAt) / DT;
  v.annK ??= 0;
  while (v.annK < P.length && P[v.annK].t - LEAD <= et) {
    let q = P[v.annK]; v.annK++;
    if (s.end || et - (q.t - LEAD) > 20) continue;
    if (q.k === 1 && q.g === 0) { sfx(v, 'wind', .7) }
    else if (q.k === 2) { sfx(v, 'coo', .8); if (me && !me.out && !me.arr) banner(v, '🐦 Un piccione sull’asta!', 'Premi la freccia AL CONTRARIO', 1000, 'bad') }
  }
}
function fmt(ms) { let sec = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') }
function hud(v, s, me, now) {
  let r = v.r, m = r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.wf-wrap')?.querySelector(sel), ctx = v.ctx, started = now >= m.startsAt;
  const set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let spect = !playing(v) || !!me?.out || !!me?.arr || !!ctx.watch;
  st.classList.toggle('wf-spect', spect);
  let left = started ? (s.end ? 0 : m.deadline - now) : WIRE_MS; set('#wf-time', fmt(left)); set('#wf-clock', fmt(left));
  let alive = s.players.filter(p => !p.out && !p.arr).length, arr = s.players.filter(p => p.arr).length, fell = s.players.filter(p => p.out).length;
  set('#wf-ph', !started ? 'Preparati…' : s.end ? '🏆 Fine!' : `🤸 ${alive} sul filo · 🏁 ${arr} arrivati · ☁️ ${fell} caduti`);
  if (me && playing(v)) {
    set('#wf-m', Math.floor(me.dist) + ' m');
    let bal = q('#wf-bal'); if (bal) { let h = [0, 1, 2].map(i => `<i class="${i < FALL_AT - me.wob ? '' : 'lost'}"></i>`).join(''); if (bal.dataset.h !== h) { bal.dataset.h = h; bal.innerHTML = h } }
    q('#wf-balc')?.classList.toggle('danger', !me.out && !me.arr && me.wob >= FALL_AT - 1);
  } else { let w = s.players.find(p => p.id === v.watch); set('#wf-m', w ? Math.floor(w.dist) + ' m' : '—') }
  if (spect) { let w = s.players.find(p => p.id === v.watch), t = w ? name(v, w.id) + ' · ' + Math.floor(w.dist) + ' m' : '—'; set('#wf-spec-name', (me?.out ? '☁️ Sei caduto · ' : me?.arr ? '🏁 Arrivato · ' : '') + t); q('#wf-spec')?.style.setProperty('--ink', w ? ctx.color(w.id) : '#fff') }
  // Percorso dall'una all'altra montagna, con tutti i concorrenti.
  let line = q('#wf-line');
  if (line) for (let p of s.players) {
    let d = v.dots.get(p.id);
    if (!d) { d = document.createElement('div'); d.className = 'wf-dot' + (p.id === ctx.uid ? ' me' : ''); d.style.setProperty('--ink', ctx.color(p.id)); d.innerHTML = avatar(v, p.id); line.append(d); v.dots.set(p.id, d) }
    let l = (p.dist / LEN * 100).toFixed(1) + '%'; if (d.style.left !== l) d.style.left = l;
    d.classList.toggle('out', !!p.out); d.classList.toggle('arr', !!p.arr);
  }
  let intro = q('#wf-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 1200; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#wf-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">VIA!</span>'; try { ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#wf-banner'); if (!b) return;
  b.className = 'wf-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
export function wireDetail(x) { return x.arrived ? '🏁 ' + (x.time / 1000).toFixed(1) + ' s' : (x.fell ? '☁️ Caduto a ' : x.last ? '🤸 Ultimo sul filo · ' : '⏱️ ') + Math.round(x.dist || 0) + ' m' }
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · EQUILIBRIO SUL FILO</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(name(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${wireDetail(x)} · ⭐ ${x.perfect || 0} perfetti</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
