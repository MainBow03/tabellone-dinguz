// Star Party · Mosse di danza
// Gioco a turni su un palco da concerto con il pubblico. In ogni round DISCO STAR, il ballerino figo e
// abbellito, fa una sequenza di mosse; appena finisce tocca a tutti: ognuno ricompone la sequenza con i
// pulsanti delle mosse (12 mosse possibili). Quando tutti hanno finito la telecamera inquadra la star davanti
// e i concorrenti dietro: la sequenza riparte più lenta (1,5 s a mossa) e ognuno fa le mosse che ha scelto.
// Mossa giusta = +1 stile arcade sopra la testa, sbagliata = +0 e faccia triste. Alla fine del round (4 s)
// balla a ritmo solo chi le ha azzeccate tutte; gli altri sono tristi, piangono, si arrabbiano o sono scocciati.
// 4 round con difficoltà crescente: più mosse, più veloci, meno suggerimenti.
// "Sinistra" e "destra" sono come allo specchio: il lato sinistro dello schermo.
// La simulazione gira a passo fisso (50 ms) ed è identica su ogni dispositivo (niente Math.random). I comandi
// viaggiano come quelli di Ruba Corona (crownKey / crownInputs, azione crownInput, stream Realtime 'crown').

export const DANCE_DT = 50;
const DT = DANCE_DT;
const TOUR = 7600, GRACE = 4000, END_SHOW = 1500;
const check = (v, msg) => { if (!v) throw Error(msg) };
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));

// Le 12 mosse. k = tasto su PC (righe QWERTY / ASDFGH).
export const DANCE_MOVES = [
  { id: 'armL', name: 'Braccio sinistro', short: 'Braccio sx', key: 'Q' },
  { id: 'armR', name: 'Braccio destro', short: 'Braccio dx', key: 'W' },
  { id: 'legL', name: 'Gamba sinistra', short: 'Gamba sx', key: 'E' },
  { id: 'legR', name: 'Gamba destra', short: 'Gamba dx', key: 'R' },
  { id: 'bow', name: 'Inchino', short: 'Inchino', key: 'T' },
  { id: 'kneel', name: 'In ginocchio', short: 'Ginocchio', key: 'Y' },
  { id: 'flex', name: 'Bicipiti', short: 'Bicipiti', key: 'A' },
  { id: 'clap', name: 'Battimani', short: 'Battimani', key: 'S' },
  { id: 'spin', name: 'Giravolta', short: 'Giravolta', key: 'D' },
  { id: 'jump', name: 'Salto', short: 'Salto', key: 'F' },
  { id: 'disco', name: 'Disco', short: 'Disco', key: 'G' },
  { id: 'robot', name: 'Robot', short: 'Robot', key: 'H' }
];
const NM = DANCE_MOVES.length, UNDO = 13;
// Maschera: codice (1..12 mossa, 13 annulla) | parità<<4. La parità cambia a ogni tocco.
export const danceValidMask = m => Number.isInteger(m) && m >= 0 && m <= 31 && (m & 15) <= UNDO;

// Round: n mosse, spd = tick per mossa nell'anteprima, pool = quante mosse possono uscire, hint = aiuti a schermo
// (2 icona e nome mentre balla, 1 icona per un attimo, 0 niente), rep = mosse uguali di fila permesse.
export const DANCE_ROUNDS = [
  { n: 3, spd: 32, pool: 6, hint: 2, rep: 0 },
  { n: 4, spd: 28, pool: 6, hint: 2, rep: 0 },
  { n: 5, spd: 24, pool: 8, hint: 2, rep: 0 },
  { n: 6, spd: 21, pool: 8, hint: 2, rep: 0 }
];
export const DANCE_SLOT = 30;                 // 1,5 s per mossa nel replay
const INTRO = 34, SHOW_TAIL = 10, GO = 20, CAM = 26, PARTY = 80, DONE_WAIT = 15, PT_AT = 12;
const inputMax = n => 70 + 36 * n;
const showLen = R => R.n * R.spd + SHOW_TAIL;
export const danceRoundLen = R => INTRO + showLen(R) + GO + inputMax(R.n) + CAM + R.n * DANCE_SLOT + PARTY;
const TICKS = DANCE_ROUNDS.reduce((a, R) => a + danceRoundLen(R), 0) + 4;
export const DANCE_MS = TICKS * DT;
export const DANCE_TOTAL = DANCE_ROUNDS.reduce((a, R) => a + R.n, 0);
export const DANCE_SADS = ['sad', 'cry', 'angry', 'bored'];

const planCache = new Map();
export function dancePlan(seed) {
  let c = planCache.get(seed); if (c) return c;
  let rounds = DANCE_ROUNDS.map((R, ri) => {
    let moves = [];
    for (let k = 0; k < R.n; k++) {
      let d = 0;
      for (let tries = 0; tries < 8; tries++) {
        d = Math.floor(roll(seed, 40 + ri * 20 + k, tries) * R.pool);
        let prev = moves[k - 1], used = moves.filter(x => x === d).length;
        if (R.rep ? used < 2 : (d !== prev && used < 2)) break;
      }
      moves.push(d);
    }
    return { ...R, moves };
  });
  let out = { rounds };
  if (planCache.size > 6) planCache.clear(); planCache.set(seed, out);
  return out;
}
const PH_ORDER = ['intro', 'show', 'go', 'input', 'cam', 'replay', 'party'];
function phLen(R, ph) { return ph === 'intro' ? INTRO : ph === 'show' ? showLen(R) : ph === 'go' ? GO : ph === 'input' ? inputMax(R.n) : ph === 'cam' ? CAM : ph === 'replay' ? R.n * DANCE_SLOT : PARTY }

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.danceIds || r.order }
function cpuAt(r, id, t) { let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function profile(r, id) {
  let base = hash(String(id) + '|' + (r.players[id]?.char ?? '')), seed = hash((r.mini.crownKey || 'x') + '|' + id);
  let skill = clampN(r.players[id]?.cpuSkill ?? (.45 + .45 * unit(base) + .2 * (unit(seed) - .5)), .3, .97);
  return { seed, skill };
}
function initial(r) {
  let list = ids(r), seed = hash(r.mini.crownKey || 'x');
  let s = { tick: 0, seed, r: 0, ph: 'intro', pt: 0, allAt: 0, end: 0, ev: [], evn: 0 };
  s.players = list.map((id, i) => {
    let pr = profile(r, id);
    return { id, i, score: 0, perfect: 0, time: 0, seq: [], done: 0, prev: 0, cpuNext: 0, hist: [], party: '', skill: pr.skill, seed: pr.seed };
  });
  ev(s, 'round', null, { r: 0 });
  return s;
}
function ev(s, k, p, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', ...extra }); if (s.ev.length > 120) s.ev.splice(0, s.ev.length - 120) }
function cpuMove(s, p, R) {
  let k = p.seq.length, sk = p.skill, want = R.moves[k], u = roll(p.seed, s.r * 16 + k, 5);
  let pc = clampN(.985 - (1 - sk) * .45 - (R.n - 3) * .035 - k * .012 * (1.2 - sk), .38, .985);
  if (u < pc) return want;
  let d = Math.floor(roll(p.seed, s.r * 16 + k, 6) * (R.pool - 1)); return d >= want ? d + 1 : d;
}
function cpuGap(s, p) { return Math.round(9 + (1 - p.skill) * 14 + roll(p.seed, s.r * 16 + p.seq.length, 7) * 9) }
function step(r, s, maps) {
  s.tick++;
  let t = s.tick, P = dancePlan(s.seed), R = P.rounds[s.r];
  if (s.end) return;
  for (let p of s.players) {
    if (cpuAt(r, p.id, t)) {
      if (s.ph === 'input') {
        if (!p.cpuNext || p.cpuNext < s.pt) p.cpuNext = s.pt + 14 + Math.floor(roll(p.seed, s.r, 8) * 12) + Math.round((1 - p.skill) * 10);
        if (p.seq.length < R.n && t >= p.cpuNext) { p.seq.push(cpuMove(s, p, R)); p.cpuNext = t + cpuGap(s, p); if (p.seq.length >= R.n) { p.done = t; ev(s, 'done', p) } }
      }
    } else {
      let m = maps.get(p.id)?.get(t);
      if (m !== undefined && m !== p.prev) {
        p.prev = m; let code = m & 15;
        if (s.ph === 'input' && code) {
          if (code === UNDO) { if (p.seq.length) { p.seq.pop(); p.done = 0 } }
          else if (p.seq.length < R.n && code - 1 < NM) { p.seq.push(code - 1); if (p.seq.length >= R.n) { p.done = t; ev(s, 'done', p) } }
        }
      }
    }
  }
  let rel = t - s.pt;
  if (s.ph === 'input') {
    let all = s.players.every(p => p.seq.length >= R.n);
    if (all && !s.allAt) s.allAt = t; else if (!all) s.allAt = 0;
    if ((s.allAt && t >= s.allAt + DONE_WAIT) || rel >= inputMax(R.n)) {
      for (let p of s.players) { p.time += (p.done ? p.done - s.pt : inputMax(R.n)) * DT; p.hist[s.r] = { seq: p.seq.slice(), ok: [] } }
      s.ph = 'cam'; s.pt = t; ev(s, 'cam');
    }
    return;
  }
  if (s.ph === 'replay') {
    let i = (rel - PT_AT) / DANCE_SLOT;
    if (rel >= PT_AT && Number.isInteger(i) && i < R.n) for (let p of s.players) {
      let h = p.hist[s.r], ok = h.seq[i] === R.moves[i]; h.ok[i] = ok ? 1 : 0; if (ok) p.score++;
      ev(s, 'pt', p, { i, ok: ok ? 1 : 0 });
    }
  }
  if (rel >= phLen(R, s.ph)) {
    let ni = PH_ORDER.indexOf(s.ph) + 1;
    if (ni >= PH_ORDER.length) {
      s.r++;
      for (let p of s.players) { p.seq = []; p.done = 0; p.party = ''; p.cpuNext = 0 }
      if (s.r >= P.rounds.length) { s.r = P.rounds.length - 1; finish(s); return }
      s.ph = 'intro'; s.pt = t; s.allAt = 0; ev(s, 'round', null, { r: s.r });
    } else {
      s.ph = PH_ORDER[ni]; s.pt = t; ev(s, s.ph);
      if (s.ph === 'party') for (let p of s.players) {
        let h = p.hist[s.r], all = h && h.ok.length === R.n && h.ok.every(x => x);
        if (all) { p.perfect++; p.party = 'dance' } else p.party = DANCE_SADS[Math.floor(roll(p.seed, s.r, 11) * DANCE_SADS.length)];
      }
    }
  }
  if (!s.end && t >= TICKS) finish(s);
}
function finish(s) { if (s.end) return; s.end = s.tick; s.ph = 'end'; s.pt = s.tick; let w = rowsOf(s)[0]; ev(s, 'win', null, { win: w?.id || '' }) }
function rank(s) { return [...s.players].sort((a, b) => b.score - a.score || b.perfect - a.perfect || a.time - b.time || a.i - b.i) }

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function danceSim(r, now, extraId = '', extra = []) {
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
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 60) c.cps.splice(0, c.cps.length - 60) }
  }
  return c.sim;
}
export function danceClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona e la Pressa)
// ---------------------------------------------------------------------------------------------
export function danceStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.danceIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000); m.deadline = m.startsAt + DANCE_MS;
  m.crownInputs = Object.fromEntries(m.danceIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function danceInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'dance' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && danceValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return rank(s).map((p, i) => ({ id: p.id, place: i + 1, score: p.score, of: DANCE_TOTAL, perfect: p.perfect, time: p.time }));
}
export function danceRows(r, now) { let m = r.mini; return rowsOf(danceSim(r, Math.min(now, m.deadline))) }
export function danceComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'dance' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + END_SHOW) return true;
  let s = danceSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export function danceDetail(x) { return '🕺 ' + (x.score || 0) + '/' + (x.of || DANCE_TOTAL) + ' mosse' + (x.perfect ? ' · ✨ ' + x.perfect + (x.perfect === 1 ? ' round perfetto' : ' round perfetti') : '') }
export const __danceTest = { initial, step, rowsOf, dancePlan, TICKS, DT, inputMax, phLen, PH_ORDER };


// =============================================================================================
// Vista 3D (three.js): palco da concerto con pista LED, maxischermo, luci, palla da discoteca e pubblico.
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYMOVE = Object.fromEntries(DANCE_MOVES.map((m, i) => ['Key' + m.key, i]));
const STAR_NAME = 'DISCO STAR';
const BPM = 120, BEAT = 60 / BPM;
// Battito delle animazioni: segue la musica registrata (120 bpm) quando suona, altrimenti l'orologio
const danceBeat = wt => window.__spGameAudio?.beatTime?.('dance') ?? wt / BEAT;
const MOVE_COLORS = ['#ff6fae', '#ff6fae', '#5ab8ff', '#5ab8ff', '#ffb347', '#ffb347', '#7dff8a', '#7dff8a', '#c88bff', '#c88bff', '#ffe35a', '#ffe35a'];

// ---- Omini stilizzati dei pulsanti (lato sinistro dello schermo = "sinistro", come allo specchio) ----
const FIG0 = { hd: [30, 11], sh: [30, 20], hp: [30, 40], aL: [[23, 29], [21, 38]], aR: [[37, 29], [39, 38]], lL: [[26, 51], [25, 62]], lR: [[34, 51], [35, 62]] };
const FIGS = [
  { aL: [[22, 13], [19, 3]], hl: ['aL'] },
  { aR: [[38, 13], [41, 3]], hl: ['aR'] },
  { lL: [[19, 47], [9, 51]], aL: [[22, 25], [14, 29]], aR: [[38, 25], [46, 29]], hl: ['lL'] },
  { lR: [[41, 47], [51, 51]], aL: [[22, 25], [14, 29]], aR: [[38, 25], [46, 29]], hl: ['lR'] },
  { hd: [40, 25], sh: [35, 27], hp: [27, 41], aL: [[33, 35], [39, 39]], aR: [[27, 26], [19, 22]], lL: [[25, 52], [24, 62]], lR: [[30, 52], [32, 62]], hl: ['body'], x: '<path d="M44 12 q6 6 0 12" class="fx"/><path d="M41 22 l3 3 l3 -3" class="fx"/>' },
  { hd: [30, 24], sh: [30, 32], hp: [30, 49], aL: [[20, 25], [12, 17]], aR: [[40, 25], [48, 17]], lL: [[25, 62], [21, 63]], lR: [[37, 53], [38, 63]], hl: ['lL', 'lR'] },
  { aL: [[17, 21], [16, 9]], aR: [[43, 21], [44, 9]], hl: ['aL', 'aR'], x: '<circle cx="16" cy="18" r="3.2" class="fxf"/><circle cx="44" cy="18" r="3.2" class="fxf"/>' },
  { aL: [[24, 8], [29, 1]], aR: [[36, 8], [31, 1]], hl: ['aL', 'aR'], x: '<path d="M22 0 l-4 -2 M38 0 l4 -2 M30 -4 v-3" class="fx"/>' },
  { aL: [[20, 21], [10, 20]], aR: [[40, 21], [50, 20]], hl: ['aL', 'aR'], x: '<path d="M12 60 a18 5 0 1 0 36 0" class="fx"/><path d="M45 56 l4 4 l-5 2" class="fx"/>' },
  { hd: [30, 6], sh: [30, 15], hp: [30, 34], aL: [[23, 8], [18, 0]], aR: [[37, 8], [42, 0]], lL: [[23, 42], [27, 50]], lR: [[37, 42], [33, 50]], hl: ['body'], x: '<path d="M20 57 h8 M32 59 h8 M25 62 h10" class="fx"/>' },
  { aR: [[39, 12], [47, 2]], aL: [[22, 30], [27, 38]], lR: [[36, 51], [41, 62]], hl: ['aR'], x: '<path d="M50 0 l3 -3 M52 4 l4 0" class="fx"/>' },
  { aL: [[19, 21], [19, 32]], aR: [[41, 21], [41, 9]], hl: ['aL', 'aR'], robot: 1 }
];
function figSvg(i, ink = '#fff', hi = '#ffe35a') {
  let f = { ...FIG0, ...FIGS[i] }, hl = f.hl || [], L = (a, b, k) => `<path d="M${a[0]} ${a[1]} L${b[0][0]} ${b[0][1]} L${b[1][0]} ${b[1][1]}" stroke="${hl.includes(k) ? hi : ink}" stroke-width="${hl.includes(k) ? 5.2 : 4}"/>`;
  let body = `<path d="M${f.sh[0]} ${f.sh[1]} L${f.hp[0]} ${f.hp[1]}" stroke="${hl.includes('body') ? hi : ink}" stroke-width="${hl.includes('body') ? 5.6 : 4.6}"/>`;
  let head = f.robot ? `<rect x="${f.hd[0] - 6}" y="${f.hd[1] - 6}" width="12" height="12" rx="2" fill="${ink}"/>` : `<circle cx="${f.hd[0]}" cy="${f.hd[1]}" r="6.2" fill="${hl.includes('body') ? hi : ink}"/>`;
  return `<svg viewBox="0 -8 60 74" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round" style="--fx:${hi}">${f.x || ''}${body}${L(f.sh, f.aL, 'aL')}${L(f.sh, f.aR, 'aR')}${L(f.hp, f.lL, 'lL')}${L(f.hp, f.lR, 'lR')}${head}</svg>`;
}

const css = `
.dz-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.dz-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.dz-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffc2f0 50%,#ff4fd2);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #2a0a4a)}
.dz-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#9ff3ff 50%,#3ac8ff);-webkit-background-clip:text;background-clip:text}
.dz-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.dz-head p b{color:#ffe35a}
.dz-clock{text-align:right;background:linear-gradient(180deg,#3a1460e6,#140828e6);border:1px solid #ff9df088;border-radius:16px;padding:6px 14px}
.dz-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.dz-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffc2f0}
.dz-stage{position:relative;height:clamp(420px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:radial-gradient(circle at 50% 30%,#4a1a7a,#12062a 70%);border:3px solid #fff;box-shadow:0 0 0 5px #2a0a4a,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate}
.dz-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.dz-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.dz-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.dz-pic{position:relative;width:36px;height:36px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.1rem}
.dz-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.dz-tag.me .dz-pic{width:44px;height:44px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.dz-name{padding:2px 8px 3px;border-radius:999px;font-size:.66rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(20,8,40,.82);border:2px solid var(--ink,#fff);text-shadow:0 1px 2px #000}
.dz-name i{font-style:normal;margin-left:5px;color:#ffe35a}
.dz-tag.me .dz-name{background:var(--ink,#fff);color:#140828;text-shadow:none}.dz-tag.me .dz-name i{color:#140828}
.dz-tag.star .dz-name{background:linear-gradient(90deg,#ffd84a,#ff7ae0,#7ae8ff);color:#1a0830;border-color:#fff;font-size:.74rem;letter-spacing:.08em;text-shadow:none}
.dz-tag .dz-bub{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);font-size:1.5rem;filter:drop-shadow(0 2px 3px #000a);opacity:0;transition:opacity .2s}
.dz-tag .dz-bub.on{opacity:1}
.dz-pop{position:absolute;left:50%;bottom:calc(100% + 4px);transform:translateX(-50%);font:1000 2rem/1 'Courier New',ui-monospace,monospace;letter-spacing:-.02em;color:#ffe35a;-webkit-text-stroke:2px #3a0a00;text-shadow:3px 3px 0 #ff3a6a,0 0 18px #ffe35a;opacity:0;white-space:nowrap;pointer-events:none}
.dz-pop.zero{color:#c8c8d8;text-shadow:3px 3px 0 #4a4a6a;-webkit-text-stroke:2px #1a1a2a}
.dz-pop.on{animation:dz-pop 1.25s steps(14) both}
@keyframes dz-pop{0%{opacity:0;transform:translate(-50%,10px) scale(.4)}12%{opacity:1;transform:translate(-50%,-4px) scale(1.35)}22%{transform:translate(-50%,-8px) scale(1)}80%{opacity:1;transform:translate(-50%,-30px) scale(1)}100%{opacity:0;transform:translate(-50%,-44px) scale(.9)}}
.dz-top{position:absolute;z-index:4;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none;flex-wrap:wrap;max-width:40%}
.dz-chip{display:grid;place-items:center;min-width:62px;padding:5px 11px;border-radius:14px;background:rgba(20,8,40,.74);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.3);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.dz-chip b{font-size:1.25rem;line-height:1;color:#ffe35a;font-variant-numeric:tabular-nums}
.dz-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.dz-cap{position:absolute;z-index:5;left:50%;top:12px;transform:translateX(-50%);padding:7px 20px 8px;border-radius:999px;background:linear-gradient(90deg,#ff3ac8e6,#7a3aff e6,#2ac8ffe6);background:linear-gradient(90deg,rgba(255,58,200,.9),rgba(122,58,255,.9),rgba(42,200,255,.9));border:2px solid #fff;font-weight:1000;font-size:1.05rem;letter-spacing:.04em;white-space:nowrap;text-shadow:0 2px 0 #2a0a4a;box-shadow:0 6px 24px #0008;pointer-events:none;transition:opacity .25s}
.dz-cap small{display:block;text-align:center;font-size:.62rem;letter-spacing:.14em;opacity:.9;font-weight:800}
.dz-cap.big{animation:dz-capin .5s cubic-bezier(.2,1.6,.4,1) both}
@keyframes dz-capin{from{transform:translateX(-50%) scale(.3);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}
.dz-strip{position:absolute;z-index:5;left:50%;transform:translateX(-50%);bottom:calc(var(--padH,0px) + 16px);display:flex;gap:6px;padding:7px 9px;border-radius:18px;background:rgba(20,8,40,.78);border:2px solid #ffffff55;backdrop-filter:blur(6px);pointer-events:none;transition:bottom .25s,opacity .25s}
.dz-strip:empty{display:none}
.dz-slot{position:relative;width:52px;height:60px;border-radius:12px;display:grid;place-items:center;background:#ffffff12;border:2px dashed #ffffff55;font-weight:1000;font-size:1.3rem;color:#ffffff88}
.dz-slot svg{width:34px;height:40px}
.dz-slot small{position:absolute;bottom:2px;left:0;right:0;text-align:center;font-size:.48rem;line-height:1;letter-spacing:.02em;color:#fff;font-weight:900}
.dz-slot.fill{border-style:solid;border-color:var(--mc,#fff);background:linear-gradient(180deg,#ffffff22,#ffffff08);color:#fff;box-shadow:0 0 12px var(--mc,#fff6) inset}
.dz-slot.cur{border-color:#ffe35a;border-style:solid;box-shadow:0 0 0 2px #ffe35a66,0 0 16px #ffe35a}
.dz-slot.ok{border-color:#7dff8a;border-style:solid;background:#2aff6a33}.dz-slot.no{border-color:#ff5a6a;border-style:solid;background:#ff2a4a33}
.dz-slot b.mk{position:absolute;top:-8px;right:-8px;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:.72rem;background:#7dff8a;color:#063;border:2px solid #fff}
.dz-slot.no b.mk{background:#ff5a6a;color:#fff}
.dz-slot.star{width:44px;height:50px}.dz-slot.star svg{width:28px;height:32px}
.dz-rows{display:flex;flex-direction:column;gap:5px}.dz-row{display:flex;gap:6px;align-items:center}.dz-row>em{font-style:normal;font-size:.56rem;font-weight:900;letter-spacing:.08em;width:36px;text-align:right;opacity:.85}
.dz-bar{position:absolute;z-index:5;left:50%;transform:translateX(-50%);bottom:calc(var(--padH,0px) + 6px);width:min(420px,70%);height:7px;border-radius:9px;background:#ffffff22;overflow:hidden;display:none;pointer-events:none}
.dz-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff3a6a,#ffe35a,#7dff8a);transform-origin:left;border-radius:9px}
.dz-pad{position:absolute;z-index:6;left:50%;bottom:10px;transform:translateX(-50%);display:none;grid-template-columns:repeat(var(--padCols,7),minmax(0,1fr));gap:7px;width:min(calc(var(--padCols,7) * 118px),calc(100% - 20px))}
.dz-stage.dz-input .dz-pad{display:grid}
.dz-btn{position:relative;height:74px;border-radius:16px;border:2px solid #fff;background:linear-gradient(180deg,color-mix(in srgb,var(--mc) 55%,#2a0a4a),color-mix(in srgb,var(--mc) 25%,#140828));color:#fff;font-weight:900;padding:3px 2px 4px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;box-shadow:0 4px 0 #0008,0 0 0 2px #0004;cursor:pointer;touch-action:none;transition:transform .06s}
.dz-btn svg{width:34px;height:40px;flex:1;filter:drop-shadow(0 2px 0 #0006)}
.dz-btn span{font-size:.6rem;line-height:1;white-space:nowrap;text-shadow:0 1px 2px #000}
.dz-btn kbd{position:absolute;top:3px;left:5px;font:900 .58rem ui-monospace,monospace;opacity:.75}
.dz-btn.on,.dz-btn:active{transform:translateY(3px) scale(.96);box-shadow:0 1px 0 #0008;filter:brightness(1.3)}
.dz-btn.hit{animation:dz-hit .28s}
@keyframes dz-hit{0%{box-shadow:0 0 0 0 #fff,0 4px 0 #0008}100%{box-shadow:0 0 0 16px #fff0,0 4px 0 #0008}}
.dz-btn[disabled]{opacity:.4;filter:grayscale(.6)}
.dz-btn.undo{--mc:#888;grid-column:var(--padCols,7);grid-row:1/3;height:auto}
.dz-btn.undo b{font-size:1.6rem;flex:1;display:grid;place-items:center}
.dz-others{position:absolute;z-index:4;right:10px;top:10px;display:flex;flex-direction:column;gap:5px;pointer-events:none;max-width:30%}
.dz-o{display:flex;align-items:center;gap:6px;padding:3px 9px 3px 3px;border-radius:999px;background:rgba(20,8,40,.74);border:2px solid var(--ink,#fff);font-size:.7rem;font-weight:900;white-space:nowrap}
.dz-o.done{background:color-mix(in srgb,var(--ink) 40%,#140828)}
.dz-o.me{box-shadow:0 0 0 2px #fff}
.dz-av{flex:none;width:24px;height:24px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid #fff;font-size:.85rem}
.dz-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.dz-o b{color:#ffe35a;font-variant-numeric:tabular-nums}
.dz-intro{position:absolute;z-index:8;left:50%;bottom:6%;transform:translateX(-50%);width:min(700px,94%);text-align:center;padding:16px 20px 14px;border-radius:22px;background:linear-gradient(180deg,rgba(70,20,120,.92),rgba(20,8,40,.94));border:2px solid #ff9df0;box-shadow:0 20px 60px #000a,0 0 40px #ff4fd244;display:none}
.dz-intro small{letter-spacing:.2em;font-size:.62rem;opacity:.85}
.dz-intro h2{margin:4px 0 6px;font-size:clamp(1.4rem,3.2vw,2.1rem);font-weight:1000;background:linear-gradient(90deg,#ffe35a,#ff7ae0,#7ae8ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.dz-intro p{margin:4px 0;font-size:.86rem;line-height:1.35}.dz-intro p b{color:#ffe35a}
.dz-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;margin:8px 0 4px}
.dz-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff33;font-size:.7rem;font-weight:800}
.dz-count{position:absolute;inset:0;z-index:9;display:none;place-items:center;pointer-events:none}
.dz-count span{font:1000 clamp(5rem,16vw,10rem)/1 system-ui;color:#fff;-webkit-text-stroke:4px #2a0a4a;text-shadow:0 8px 0 #ff3ac8,0 0 40px #ff9df0;animation:dz-cnt .9s ease-out both}
.dz-count span.go{color:#ffe35a;font-size:clamp(3.5rem,11vw,7rem)}
@keyframes dz-cnt{from{transform:scale(2);opacity:0}30%{transform:scale(1);opacity:1}to{transform:scale(.8);opacity:.0}}
.dz-banner{position:absolute;z-index:9;left:50%;top:15%;transform:translateX(-50%);padding:10px 26px 12px;border-radius:20px;background:rgba(20,8,40,.88);border:3px solid #fff;font-weight:1000;font-size:clamp(1.2rem,3.4vw,2rem);text-align:center;white-space:nowrap;display:none;animation:dz-ban .45s cubic-bezier(.2,1.5,.4,1) both;pointer-events:none;box-shadow:0 10px 40px #000a}
.dz-banner small{display:block;font-size:.5em;font-weight:800;opacity:.9;margin-top:3px;white-space:normal}
.dz-banner.gold{background:linear-gradient(180deg,#ffe35a,#ff9d1a);color:#3a1a00;border-color:#fff}
.dz-banner.good{background:linear-gradient(180deg,#7dff8a,#1aa84a);color:#032a10}
.dz-banner.bad{background:linear-gradient(180deg,#6a6a8a,#2a2a4a)}
.dz-banner.disco{background:linear-gradient(90deg,#ff3ac8,#7a3aff,#2ac8ff)}
@keyframes dz-ban{from{transform:translateX(-50%) scale(.4);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}
.dz-spec{position:absolute;z-index:6;left:50%;bottom:10px;transform:translateX(-50%);display:none}
.dz-stage.dz-spect .dz-spec{display:block}
.dz-spec>div{display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:rgba(20,8,40,.8);border:2px solid #ffffff66;font-size:.78rem;font-weight:800}
.dz-help{position:absolute;z-index:4;right:12px;bottom:calc(var(--padH,0px) + 14px);margin:0;font-size:.68rem;opacity:.7;pointer-events:none}
.dz-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:30px;font-weight:800;z-index:20;background:#12062ae6}
.dz-stage.dz-cine .dz-top,.dz-stage.dz-cine .dz-others,.dz-stage.dz-cine .dz-cap{opacity:0}
@media(pointer:coarse){.dz-help{display:none}.dz-btn kbd{display:none}}
@media(max-width:980px){.dz-head{display:none}.dz-stage{height:calc(100svh - 110px);min-height:400px;border-radius:18px}}
@media(max-width:620px){.dz-pad{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;bottom:8px;width:calc(100% - 14px)}.dz-btn{height:58px;border-radius:13px}.dz-btn svg{width:28px;height:32px}.dz-btn span{font-size:.56rem}
 .dz-btn.undo{grid-column:auto;grid-row:auto;height:34px;grid-column:1/5;flex-direction:row;justify-content:center;gap:8px}.dz-btn.undo b{flex:none;font-size:1.1rem}
 .dz-slot{width:38px;height:46px;border-radius:10px}.dz-slot svg{width:26px;height:30px}.dz-slot small{display:none}.dz-slot.star{width:34px;height:40px}.dz-slot.star svg{width:22px;height:26px}.dz-strip{gap:4px;padding:5px 6px;max-width:calc(100% - 12px)}
 .dz-top{top:auto;bottom:auto;top:58px;max-width:none;gap:6px}.dz-chip{min-width:48px;padding:4px 8px}.dz-chip b{font-size:1rem}
 .dz-cap{font-size:.86rem;padding:6px 14px 7px;top:8px;max-width:calc(100% - 16px)}.dz-others{top:104px;left:10px;right:auto;max-width:calc(100% - 20px);flex-direction:row;flex-wrap:wrap;gap:4px}.dz-o{font-size:.62rem;padding:2px 7px 2px 2px;gap:4px}.dz-o .nm{display:none}.dz-av{width:20px;height:20px}
 .dz-btn.undo{order:99}.dz-tag:not(.me):not(.star) .dz-name span{display:none}.dz-tag:not(.me):not(.star) .dz-name i{margin:0}
 .dz-pic{width:28px;height:28px;border-width:2px;font-size:.9rem}.dz-tag.me .dz-pic{width:34px;height:34px}.dz-name{font-size:.56rem;padding:1px 6px 2px}.dz-pop{font-size:1.5rem}
 .dz-intro{bottom:auto;top:12%}.dz-intro p{font-size:.76rem}.dz-legend span{font-size:.64rem}.dz-banner{white-space:normal;width:86%}}
@media(max-height:520px) and (orientation:landscape){.dz-head{display:none}.dz-stage{height:calc(100svh - 12px);min-height:260px;border-radius:14px}
 .dz-pad{gap:5px;bottom:6px;width:min(calc(var(--padCols,7) * 100px),calc(100% - 12px))}.dz-btn{height:50px;border-radius:12px}.dz-btn svg{width:24px;height:28px}.dz-btn span{font-size:.52rem}
 .dz-slot{width:36px;height:42px}.dz-slot svg{width:24px;height:28px}.dz-slot small{display:none}.dz-slot.star{width:32px;height:36px}.dz-strip{padding:4px 6px;gap:4px}
 .dz-cap{font-size:.8rem;top:6px;padding:4px 14px}.dz-top{top:6px;max-width:24%}.dz-chip{min-width:44px;padding:3px 7px}.dz-chip b{font-size:.95rem}.dz-others{top:6px}.dz-o{font-size:.6rem}
 .dz-intro{transform:translateX(-50%) scale(.74);transform-origin:50% 100%;bottom:2%}.dz-pic{width:26px;height:26px;border-width:2px}.dz-tag.me .dz-pic{width:32px;height:32px}.dz-name{font-size:.54rem}.dz-banner{top:30%}}
`;

export function danceDispose() {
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
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? danceSim(v.r, now, v.ctx.uid, v.pending) : danceSim(v.r, now) }
function canInput(v) { let m = v.r.mini, now = v.ctx.now(); if (m.stage !== 'crownPlay' || now < m.startsAt || now >= m.deadline || !playing(v) || v.ctx.watch) return false; return v.sim?.ph === 'input' && !v.sim.end }
const name = (v, id) => v.r.players[id]?.name || 'Concorrente';

export function danceView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    danceDispose();
    if (!document.getElementById('dz-style')) { let st = document.createElement('style'); st.id = 'dz-style'; st.textContent = css; document.head.append(st) }
    let pad = DANCE_MOVES.map((mv, i) => `<button class="dz-btn" data-m="${i}" style="--mc:${MOVE_COLORS[i]}" aria-label="${esc(mv.name)}"><kbd>${mv.key}</kbd>${figSvg(i, '#fff', '#ffe35a')}<span>${esc(mv.short)}</span></button>`);
    pad.splice(6, 0, `<button class="dz-btn undo" data-undo="1" aria-label="Annulla l'ultima mossa"><kbd>⌫</kbd><b>↶</b><span>Annulla</span></button>`);
    ctx.app.innerHTML = `<section class="dz-wrap"><header class="dz-head"><div><small class="eyebrow">STAR PARTY · DISCO STELLARE</small><h1>Mosse di <em>danza</em></h1><p>Guarda <b>Disco Star</b>, poi rifai le sue mosse nello stesso ordine!</p></div><div class="dz-clock"><small>DISCO STELLARE</small><b id="dz-clock">Round 1/4</b></div></header>
<div class="dz-stage dz-cine" id="dz-stage"><div class="dz-labels" id="dz-labels"></div>
<div class="dz-top"><div class="dz-chip"><b id="dz-round">1/4</b><small>ROUND</small></div><div class="dz-chip"><b id="dz-score">0</b><small>PUNTI</small></div><div class="dz-chip"><b id="dz-time">2:00</b><small>TEMPO</small></div></div>
<div class="dz-cap" id="dz-cap">Preparati…</div>
<div class="dz-others" id="dz-others"></div>
<div class="dz-intro" id="dz-intro"><small>STAR PARTY · MINIGIOCO · DISCO STELLARE</small><h2>🕺 MOSSE DI DANZA!</h2>
<p><b>Disco Star</b> fa una sequenza di mosse: <b>memorizzale!</b> Appena finisce tocca a voi: rifate le stesse mosse <b>nello stesso ordine</b> con i pulsanti.</p>
<p>Poi la sequenza riparte <b>al rallentatore</b> e i vostri personaggi ballano quello che avete scelto: ogni mossa giusta vale <b>+1</b>!</p>
<div class="dz-legend"><span>🪞 Sinistra/destra come allo specchio</span><span>✅ Mossa giusta = +1</span><span>😢 Sbagliata = +0</span><span>✨ Tutte giuste = balletto finale</span><span>📈 4 round sempre più difficili</span><span>↶ Puoi annullare l’ultima mossa</span></div>
<p>Tasti Q W E R T Y A S su PC · ⌫ annulla · i pulsanti in basso su telefono.</p></div>
<div class="dz-count" id="dz-count"></div><div class="dz-banner" id="dz-banner"></div>
<div class="dz-strip" id="dz-strip"></div><div class="dz-bar" id="dz-bar"><i></i></div>
<div class="dz-pad" id="dz-pad">${pad.join('')}</div>
<div class="dz-spec"><div><span>👁️</span><span id="dz-spec">Guardi la gara</span></div></div>
<p class="dz-help">Q W E R T Y A S · ⌫ annulla</p>
<div class="dz-fallback" id="dz-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
</div></section>`;
    let stage = ctx.app.querySelector('#dz-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, parity: 0, raf: 0, lastFrame: 0, dancers: new Map(), evSeen: -1, count: -1, hudAt: 0, bot: /dzbot/.test(location.hash), recapShown: false, w: 0, h: 0, myMove: -1, myMoveAt: -9, stripKey: '', capKey: '', othersKey: '', popKeys: new Map() };
    if (v.bot || /dzidle/.test(location.hash)) window.__dzView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.parity = last.mask >> 4 & 1 }
    if (!playing(v)) stage.classList.add('dz-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    for (let b of stage.querySelectorAll('.dz-btn')) {
      on(b, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); if (b.disabled) return; b.classList.add('on'); hitFx(b); press(v, b.dataset.undo ? UNDO : +b.dataset.m + 1) }, { passive: false });
      for (let t of ['pointerup', 'pointercancel', 'pointerleave']) on(b, t, () => b.classList.remove('on'));
    }
    on(stage, 'contextmenu', e => e.preventDefault());
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      let code = e.code === 'Backspace' || e.code === 'Delete' ? UNDO : KEYMOVE[e.code] !== undefined ? KEYMOVE[e.code] + 1 : 0; if (!code) return;
      e.preventDefault(); unlockAudio(v); if (e.repeat) return;
      let b = stage.querySelector(code === UNDO ? '.dz-btn.undo' : `.dz-btn[data-m="${code - 1}"]`); if (b && !b.disabled) { b.classList.add('on'); hitFx(b); setTimeout(() => b.classList.remove('on'), 110) }
      press(v, code);
    });
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=3');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#dz-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Mosse di danza 3D non disponibile', e); stage.querySelector('#dz-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) danceDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) botPlay(v); flush(v) } catch { } }, 20);
  } else { view.r = r; view.ctx = ctx }
}
function hitFx(el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit') }
function avatar(v, id) {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="dz-av" style="--ink:${v.ctx.color(id)}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}</span>`;
}

// ---------------------------------------------------------------------------------------------
// Comandi: ogni tocco diventa un cambio di maschera nel tick successivo.
// ---------------------------------------------------------------------------------------------
function press(v, code) {
  if (!v.sim) v.sim = mySim(v);
  if (!canInput(v)) return;
  let R = dancePlan(v.sim.seed).rounds[v.sim.r], me = v.sim.players.find(p => p.id === v.ctx.uid);
  if (!me) return;
  if (code === UNDO && !me.seq.length) return;
  if (code !== UNDO && me.seq.length >= R.n) return;
  let tick = Math.max(1, Math.round(exactTick(v)), v.lastTick + 1);
  if (tick > TICKS) return;
  v.parity ^= 1; let mask = code | v.parity << 4;
  v.pending.push({ tick, mask }); v.lastTick = tick;
  if (code !== UNDO) { v.myMove = code - 1; v.myMoveAt = performance.now() / 1000 }
  sfx(v, code === UNDO ? 'undo' : 'tap', .8);
  v.sim = mySim(v);
  let me2 = v.sim.players.find(p => p.id === v.ctx.uid);
  if (code !== UNDO && me2 && me2.seq.length >= R.n) { sfx(v, 'ready'); banner(v, '✅ Sequenza pronta!', v.sim.players.every(p => p.seq.length >= R.n) ? 'Si parte col replay!' : 'Aspettiamo gli altri… puoi ancora annullare', 1400, 'good') }
  updateUI(v, true);
  flush(v);
}
// Pilota automatico solo per i test (#dzbot): rifà la sequenza giusta, con qualche errore ogni tanto.
function botPlay(v) {
  if (!canInput(v)) return;
  let s = v.sim, R = dancePlan(s.seed).rounds[s.r], me = s.players.find(p => p.id === v.ctx.uid), now = performance.now();
  if (!me || me.seq.length >= R.n || now - (v.botAt || 0) < 380 || (s.tick - s.pt) < 10) return;
  v.botAt = now; let k = me.seq.length, want = R.moves[k];
  press(v, ((s.r * 7 + k) % 9 === 4 ? (want + 3) % R.pool : want) + 1);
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
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Mosse di danza: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico (gli effetti; la musica di sottofondo è quella dei minigiochi)
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .6; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('dance', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .008); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + dur * .3); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .3); s.stop(t + delay + dur + .05) };
  if (kind === 'tap') { tone('triangle', 660, 880, .07, .16) }
  else if (kind === 'undo') { tone('triangle', 520, 330, .1, .14) }
  else if (kind === 'ready') { tone('triangle', 784, 784, .1, .16); tone('triangle', 1175, 1175, .16, .16, .08) }
  else if (kind === 'move') { tone('sine', 1320, 1320, .05, .08); noise('highpass', 4000, 7000, .06, .06) }
  else if (kind === 'plus') { [988, 1319].forEach((f, i) => tone('square', f, f, .09, .09, i * .07)) }
  else if (kind === 'zero') { tone('square', 196, 150, .26, .08); tone('sawtooth', 147, 110, .3, .05, .02) }
  else if (kind === 'go') { tone('square', 523, 523, .1, .1); tone('square', 784, 784, .1, .1, .1); tone('square', 1047, 1047, .22, .12, .2) }
  else if (kind === 'round') { for (let i = 0; i < 8; i++) noise('bandpass', 900, 700, .06, .2, i * .05, 2); tone('sine', 110, 55, .4, .3, .42) }
  else if (kind === 'cheer') { noise('bandpass', 1400, 1100, 1.6, .32, 0, .5); noise('bandpass', 2500, 2000, 1.2, .16, .1, 1) }
  else if (kind === 'perfect') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .22, .17, i * .08)) }
  else if (kind === 'aww') { tone('sine', 420, 280, .7, .14); noise('bandpass', 700, 400, .8, .14, 0, .8) }
  else if (kind === 'win') { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone('triangle', f, f, .3, .18, i * .1)) }
}

// ---------------------------------------------------------------------------------------------
// Scena: palco, pista LED, maxischermo, luci, pubblico
// ---------------------------------------------------------------------------------------------
const prng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 };
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
const STAGE_W = 18, STAGE_D = 9.4, STAGE_Z0 = -5.4, STAGE_FRONT = STAGE_Z0 + STAGE_D, STAR_Z = 2.3, LINE_Z = -1.5, PIT_Y = -1.25;
function lineX(i, n) {
  // I concorrenti stanno a sinistra e a destra della star, così dal davanti si vedono tutti.
  let half = Math.ceil(n / 2), left = i < half, k = left ? half - 1 - i : i - half, cnt = left ? half : n - half;
  let sp = n > 6 ? 1.42 : 1.62;
  return (left ? -1 : 1) * (1.25 + k * sp) + (cnt === 0 ? 0 : 0);
}
function textures(T) {
  let R = prng(11);
  const curtain = canvasTex(T, 256, 256, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 8; i++) { let x = i / 8; gr.addColorStop(x, i % 2 ? '#5a0612' : '#b0182e') } g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  }, 3, 1);
  const wood = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#1a1020'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { g.fillStyle = `hsl(280,20%,${8 + R() * 6}%)`; g.fillRect(0, y, w, 30); g.fillStyle = '#0006'; g.fillRect(0, y + 30, w, 2) }
  }, 4, 4);
  const crowdFloor = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#1a1424'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${120 + R() * 80},${90 + R() * 60},${140 + R() * 80},${R() * .12})`; g.fillRect(R() * w, R() * h, 2, 2) } }, 8, 8);
  const speaker = canvasTex(T, 128, 256, (g, w, h) => {
    g.fillStyle = '#121216'; g.fillRect(0, 0, w, h);
    for (let [cy, rr] of [[60, 40], [170, 52]]) { let gr = g.createRadialGradient(w / 2, cy, 4, w / 2, cy, rr); gr.addColorStop(0, '#555'); gr.addColorStop(.25, '#222'); gr.addColorStop(.8, '#0a0a0a'); gr.addColorStop(1, '#3a3a40'); g.fillStyle = gr; g.beginPath(); g.arc(w / 2, cy, rr, 0, 7); g.fill() }
    g.strokeStyle = '#333'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
  const glow = canvasTex(T, 64, 64, (g, w, h) => { let gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  const beam = canvasTex(T, 64, 256, (g, w, h) => { let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.6, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); let gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h) });
  return { curtain, wood, crowdFloor, speaker, glow, beam };
}
function drawScreen(v) {
  let sc = v.screen; if (!sc) return;
  let g = sc.g, w = sc.c.width, h = sc.c.height, s = v.sim, wt = performance.now() / 1000, beat = danceBeat(wt);
  let gr = g.createLinearGradient(0, 0, w, h); let hue = (wt * 20) % 360; gr.addColorStop(0, `hsl(${hue},80%,18%)`); gr.addColorStop(1, `hsl(${(hue + 80) % 360},80%,12%)`); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // Equalizzatore.
  let bars = 32, bw = w / bars;
  for (let i = 0; i < bars; i++) { let a = .25 + .75 * Math.abs(Math.sin(i * .7 + wt * 3.1) * Math.cos(i * .23 - wt * 1.7)) * (.6 + .4 * Math.abs(Math.sin(beat * Math.PI))); let bh = a * h * .42; g.fillStyle = `hsl(${(i * 11 + hue) % 360},95%,60%)`; g.fillRect(i * bw + 2, h - bh, bw - 4, bh) }
  // Griglia di punti LED.
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
  let ph = s?.ph || 'tour', R = s ? dancePlan(s.seed).rounds[s.r] : null, big = '', small = '';
  if (!s || v.r.mini.startsAt > v.ctx.now()) { big = 'MOSSE DI DANZA'; small = 'STAR PARTY · DISCO STELLARE' }
  else if (ph === 'intro') { big = 'ROUND ' + (s.r + 1); small = R.n + ' MOSSE · ' + ['FACILE', 'MEDIO', 'DIFFICILE', 'DA CAMPIONI'][s.r] }
  else if (ph === 'show') { big = 'GUARDA!'; small = 'MEMORIZZA LE MOSSE' }
  else if (ph === 'go' || ph === 'input') { big = 'TOCCA A VOI'; small = 'RIFATE LA SEQUENZA' }
  else if (ph === 'cam' || ph === 'replay') { big = 'REPLAY'; small = 'AL RALLENTATORE' }
  else if (ph === 'party') { big = 'BALLATE!'; small = 'ROUND ' + (s.r + 1) + ' COMPLETATO' }
  else { big = 'FINE!'; small = 'GRAZIE A TUTTI' }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = Math.round(h * .2); g.font = `900 ${fs}px system-ui,sans-serif`;
  g.lineWidth = fs * .12; g.strokeStyle = '#1a0630'; g.strokeText(big, w / 2, h * .36);
  let tg = g.createLinearGradient(0, h * .25, 0, h * .48); tg.addColorStop(0, '#fff'); tg.addColorStop(.5, '#ffe35a'); tg.addColorStop(1, '#ff4fd2'); g.fillStyle = tg; g.fillText(big, w / 2, h * .36);
  g.font = `800 ${Math.round(h * .07)}px system-ui,sans-serif`; g.fillStyle = '#9ff3ff'; g.fillText(small, w / 2, h * .55);
  for (let i = 0; i < 6; i++) { let x = (i + .5) / 6 * w, y = h * .12 + Math.sin(wt * 2 + i) * 6; g.fillStyle = '#ffe35a'; g.font = `${Math.round(h * .07)}px system-ui`; g.fillText('★', x, y) }
  sc.tex.needsUpdate = true;
}
function build(v, T) {
  let stage = v.stage, n = v.r.mini.danceIds?.length || v.r.order.length;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = !MOBILE; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#0c0418'); scene.fog = new T.Fog('#12062a', 26, 70);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .3;
  v.camera = new T.PerspectiveCamera(50, 1, .1, 300);
  const tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .7, ...o }), B = o => new T.MeshBasicMaterial({ toneMapped: false, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  // Luci: poche e furbe (niente luci per ogni faro).
  scene.add(new T.HemisphereLight('#b8a0ff', '#2a1030', .9));
  let key = v.keyLight = new T.DirectionalLight('#fff0e0', 1.6); key.position.set(4, 12, 14); key.castShadow = !MOBILE; key.shadow.mapSize.set(1024, 1024);
  let kc = key.shadow.camera; kc.left = -11; kc.right = 11; kc.top = 9; kc.bottom = -6; kc.near = 2; kc.far = 40; key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.target.position.set(0, 0, 0); scene.add(key, key.target);
  v.pinkL = new T.PointLight('#ff3ac8', 30, 22, 1.6); v.pinkL.position.set(-6, 5, 3); v.cyanL = new T.PointLight('#2ac8ff', 30, 22, 1.6); v.cyanL.position.set(6, 5, 3); scene.add(v.pinkL, v.cyanL);
  let spot = v.starSpot = new T.SpotLight('#fff6d8', 60, 20, .32, .5, 1.2); spot.position.set(0, 9, STAR_Z + 3); spot.target.position.set(0, 0, STAR_Z); spot.castShadow = false; scene.add(spot, spot.target);
  // ---- Palco ----
  add(new T.BoxGeometry(STAGE_W, 1.25, STAGE_D), M({ map: tx.wood, roughness: .45, metalness: .1 }), 0, PIT_Y / 2 - .0, STAGE_Z0 + STAGE_D / 2);
  add(new T.BoxGeometry(STAGE_W + .2, .12, .18), B({ color: '#ff4fd2' }), 0, -.02, STAGE_FRONT + .04, scene, false);
  add(new T.BoxGeometry(STAGE_W + .2, .08, .14), B({ color: '#2ac8ff' }), 0, -.62, STAGE_FRONT + .06, scene, false);
  // Pista LED: piastrelle che cambiano colore a ritmo.
  let cols = 16, rows = 8, tile = 1.05, tGeo = new T.BoxGeometry(tile * .94, .04, tile * .94);
  let tMat = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  let tiles = v.tiles = new T.InstancedMesh(tGeo, tMat, cols * rows); tiles.userData.spFxSkip = true; v.tileInfo = [];
  let dm = new T.Object3D(), k = 0;
  for (let zi = 0; zi < rows; zi++) for (let xi = 0; xi < cols; xi++) { let x = (xi - (cols - 1) / 2) * tile, z = STAGE_Z0 + .6 + (zi + .5) * tile; dm.position.set(x, .02, z); dm.updateMatrix(); tiles.setMatrixAt(k, dm.matrix); tiles.setColorAt(k, new T.Color('#222')); v.tileInfo.push({ x, z, xi, zi }); k++ }
  scene.add(tiles);
  // Pedana della star.
  let pod = new T.Group(); pod.position.set(0, 0, STAR_Z); scene.add(pod);
  add(new T.CylinderGeometry(1.25, 1.35, .32, 40), M({ color: '#1a0a2a', metalness: .6, roughness: .3 }), 0, .16, 0, pod);
  v.podRing = add(new T.TorusGeometry(1.3, .045, 8, 60), B({ color: '#ffe35a' }), 0, .3, 0, pod, false); v.podRing.rotation.x = Math.PI / 2;
  add(new T.CylinderGeometry(1.15, 1.15, .02, 40), M({ color: '#ffd84a', metalness: .9, roughness: .2, emissive: '#ffb020', emissiveIntensity: .25 }), 0, .33, 0, pod);
  // Pedana dei concorrenti (rialzo dietro).
  add(new T.BoxGeometry(STAGE_W - 2, .22, 1.6), M({ color: '#24123a', metalness: .3, roughness: .4 }), 0, .11, LINE_Z);
  add(new T.BoxGeometry(STAGE_W - 2, .05, .06), B({ color: '#7a3aff' }), 0, .22, LINE_Z + .8, scene, false);
  // Muro di fondo con maxischermo.
  add(new T.BoxGeometry(STAGE_W + 6, 12, .4), M({ color: '#0e0618', roughness: .9 }), 0, 5, STAGE_Z0 - .4);
  let sw = MOBILE ? 512 : 1024, sh = sw / 2, sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
  let stex = new T.CanvasTexture(sc); stex.colorSpace = T.SRGBColorSpace;
  v.screen = { c: sc, g: sc.getContext('2d'), tex: stex, at: 0 };
  add(new T.BoxGeometry(13.4, 6.9, .3), M({ color: '#222', metalness: .6, roughness: .4 }), 0, 4.6, STAGE_Z0 - .12);
  add(new T.PlaneGeometry(13, 6.5), B({ map: stex, color: '#cfcfcf' }), 0, 4.6, STAGE_Z0 + .05, scene, false);
  drawScreen(v);
  // Sipario rosso ai lati e mantovana in alto.
  let cg = new T.PlaneGeometry(4, 11, 40, 1), pos = cg.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 4.4) * .22); cg.computeVertexNormals();
  let cm = M({ map: tx.curtain, color: '#ffffff', roughness: .75, side: T.DoubleSide });
  for (let sx of [-1, 1]) { let c = add(cg, cm, sx * (STAGE_W / 2 + .6), 4.3, STAGE_Z0 + 1.2, scene, false); c.rotation.y = -sx * .35 }
  let vg = new T.PlaneGeometry(STAGE_W + 4, 1.6, 80, 1), vp = vg.attributes.position; for (let i = 0; i < vp.count; i++) vp.setZ(i, Math.sin(vp.getX(i) * 3) * .12); vg.computeVertexNormals();
  add(vg, cm, 0, 9.4, STAGE_Z0 + 1, scene, false);
  add(new T.BoxGeometry(STAGE_W + 4, .1, .1), M({ color: '#ffd84a', metalness: .9, roughness: .25 }), 0, 8.6, STAGE_Z0 + 1.08, scene, false);
  // Casse.
  let spk = M({ map: tx.speaker, roughness: .6 }), spkDark = M({ color: '#111', roughness: .6 });
  v.speakers = [];
  for (let sx of [-1, 1]) for (let j = 0; j < 3; j++) { let b = add(new T.BoxGeometry(1.5, 2, 1.2), [spkDark, spkDark, spkDark, spkDark, spk, spkDark], sx * (STAGE_W / 2 - 1), 1 + j * 2.02, STAGE_FRONT - 1.4 - (j === 2 ? .2 : 0)); b.rotation.y = -sx * .15; v.speakers.push(b) }
  // Traliccio con le teste mobili e i fasci di luce.
  let truss = M({ color: '#8a8a96', metalness: .85, roughness: .3 });
  for (let z of [-.5, 3.2]) add(new T.BoxGeometry(STAGE_W + 2, .3, .3), truss, 0, 8.3, z);
  for (let sx of [-1, 1]) add(new T.BoxGeometry(.3, 9, .3), truss, sx * (STAGE_W / 2 + 1), 4, 3.2);
  let beamMat = new T.MeshBasicMaterial({ map: tx.beam, color: '#ffffff', transparent: true, opacity: .32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false, fog: false });
  let bGeo = new T.CylinderGeometry(.08, 1.5, 9.5, 20, 1, true); bGeo.translate(0, -4.75, 0);
  v.beams = [];
  let beamCols = ['#ff3ac8', '#2ac8ff', '#ffe35a', '#7dff8a', '#c88bff', '#ff8a3a'];
  for (let i = 0; i < (MOBILE ? 4 : 6); i++) {
    let x = (i - ((MOBILE ? 4 : 6) - 1) / 2) * 3, z = i % 2 ? 3.2 : -.5, head = new T.Group(); head.position.set(x, 8.05, z); scene.add(head);
    add(new T.CylinderGeometry(.22, .3, .5, 12), M({ color: '#222', metalness: .6, roughness: .4 }), 0, 0, 0, head, false);
    let mat = beamMat.clone(); mat.color.set(beamCols[i % beamCols.length]);
    let b = new T.Mesh(bGeo, mat); b.userData.spFxSkip = true; head.add(b);
    let lens = add(new T.CircleGeometry(.2, 16), B({ color: beamCols[i % beamCols.length] }), 0, -.26, 0, head, false); lens.rotation.x = Math.PI / 2;
    v.beams.push({ head, b, mat, i, base: beamCols[i % beamCols.length] });
  }
  // Palla da discoteca.
  let ball = v.ball = new T.Group(); ball.position.set(0, 9.2, .9); scene.add(ball);
  add(new T.IcosahedronGeometry(.75, 2), M({ color: '#e8e8f4', metalness: 1, roughness: .12, flatShading: true, emissive: '#3a3050', emissiveIntensity: .4 }), 0, 0, 0, ball, false);
  add(new T.CylinderGeometry(.015, .015, 1.4, 4), truss, 0, .95, 0, ball, false);
  let spMat = new T.SpriteMaterial({ map: tx.glow, color: '#ffffff', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  v.glints = [];
  for (let i = 0; i < 14; i++) { let s = new T.Sprite(spMat.clone()); s.scale.setScalar(.35); ball.add(s); v.glints.push({ s, a: i * 2.4, b: i * 1.3 }) }
  // Pallini di luce che girano su pareti e pista.
  let dotMat = new T.SpriteMaterial({ map: tx.glow, color: '#ffffff', transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  v.dots = [];
  for (let i = 0; i < (MOBILE ? 30 : 60); i++) { let s = new T.Sprite(dotMat); s.scale.setScalar(.28); scene.add(s); v.dots.push({ s, a: i * .618 * Math.PI * 2, y: .2 + (i % 7) * 1.3, r: 6 + (i % 5) * 2.2 }) }
  // ---- Pubblico (instanced): corpi, teste e braccia alzate, qualche bastoncino luminoso ----
  let floor = add(new T.PlaneGeometry(60, 40), M({ map: tx.crowdFloor, roughness: .9 }), 0, PIT_Y, STAGE_FRONT + 18, scene, false); floor.rotation.x = -Math.PI / 2;
  // Transenna.
  let fence = M({ color: '#9aa0b0', metalness: .8, roughness: .3 });
  add(new T.BoxGeometry(STAGE_W - 1, .9, .1), fence, 0, PIT_Y + .45, STAGE_FRONT + .9);
  let R = prng(23), crowd = [], nC = MOBILE ? 90 : 170;
  for (let i = 0; i < nC; i++) {
    let row = Math.floor(i / (nC / 9)), x = (R() - .5) * (STAGE_W + 4 + row * 1.6), z = STAGE_FRONT + 1.7 + row * 1.15 + R() * .6, h = .85 + R() * .3;
    crowd.push({ x, z, h, ph: R() * 6.28, amp: .05 + R() * .12, arms: R() < .45 ? (R() < .5 ? 2 : 1) : 0, stick: R() < .3, hue: R() });
  }
  v.crowd = crowd;
  let bodyG = new T.CapsuleGeometry(.24, .5, 4, 8), headG = new T.SphereGeometry(.2, 10, 8), armG = new T.CapsuleGeometry(.07, .5, 3, 6), stickG = new T.CylinderGeometry(.03, .03, .45, 5);
  v.cBody = new T.InstancedMesh(bodyG, M({ color: '#ffffff', roughness: .8 }), nC); v.cHead = new T.InstancedMesh(headG, M({ color: '#ffffff', roughness: .7 }), nC);
  v.cArm = new T.InstancedMesh(armG, M({ color: '#ffffff', roughness: .8 }), nC * 2); v.cStick = new T.InstancedMesh(stickG, B({ color: '#ffffff' }), nC);
  let col = new T.Color(), skins = ['#ffd6b3', '#e8b48a', '#c88a5a', '#8a5a3a', '#f4c8a0'];
  crowd.forEach((c, i) => { col.setHSL(c.hue, .55, .45); v.cBody.setColorAt(i, col); v.cArm.setColorAt(i * 2, col); v.cArm.setColorAt(i * 2 + 1, col); v.cHead.setColorAt(i, col.set(skins[i % skins.length])); v.cStick.setColorAt(i, col.setHSL((c.hue * 3) % 1, 1, .6)) });
  for (let im of [v.cBody, v.cHead, v.cArm, v.cStick]) { im.frustumCulled = false; scene.add(im) }
  v.dm = dm; v.col = col;
  // ---- Particelle ----
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.16, .09), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 300), list: [] };
  v.confetti.mesh.frustumCulled = false; v.confetti.mesh.count = 0; scene.add(v.confetti.mesh);
  v.drops = { mesh: new T.InstancedMesh(new T.SphereGeometry(.035, 6, 4), new T.MeshBasicMaterial({ color: '#7ad0ff', toneMapped: false }), 160), list: [] };
  v.drops.mesh.frustumCulled = false; v.drops.mesh.count = 0; scene.add(v.drops.mesh);
  v.sparks = { mesh: new T.InstancedMesh(new T.OctahedronGeometry(.05, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 200), list: [] };
  v.sparks.mesh.frustumCulled = false; v.sparks.mesh.count = 0; scene.add(v.sparks.mesh);
  // Geometrie condivise dei ballerini.
  v.geo = makeGeo(T);
  for (let i = 0; i < n; i++) { let id = v.r.mini.danceIds?.[i] ?? v.r.order[i]; if (id) v.dancers.set(id, makeDancer(v, { id, color: v.ctx.color(id) || '#ffffff', style: i % 4, x: lineX(i, n), z: LINE_Z, y: .22 })) }
  v.star = makeDancer(v, { star: true, color: '#f0f0ff', x: 0, z: STAR_Z, y: .34 });
  resize(v); v.ready = true;
}
function makeGeo(T) {
  return {
    body: new T.CapsuleGeometry(.29, .4, 6, 14), belly: new T.SphereGeometry(.22, 14, 10), belt: new T.CylinderGeometry(.31, .31, .08, 16), head: new T.SphereGeometry(.32, 22, 16),
    cap: new T.SphereGeometry(.335, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), eye: new T.SphereGeometry(.055, 10, 8), shine: new T.SphereGeometry(.02, 6, 6), mouth: new T.TorusGeometry(.06, .016, 6, 14, Math.PI),
    brow: new T.BoxGeometry(.11, .025, .02), tear: new T.CapsuleGeometry(.018, .08, 3, 6), upper: new T.CapsuleGeometry(.085, .2, 4, 8), fore: new T.CapsuleGeometry(.075, .18, 4, 8), hand: new T.SphereGeometry(.1, 10, 8),
    thigh: new T.CapsuleGeometry(.1, .26, 4, 8), shin: new T.CapsuleGeometry(.09, .24, 4, 8), foot: new T.BoxGeometry(.18, .11, .3), blush: new T.CircleGeometry(.06, 12), oMouth: new T.SphereGeometry(.06, 10, 8)
  };
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 64 : 48; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Ballerini: omino snodato (spalle, gomiti, anche, ginocchia) con faccia espressiva.
// "L" = lato sinistro dello schermo (x negativa), il ballerino guarda verso il pubblico (+z).
// ---------------------------------------------------------------------------------------------
function makeDancer(v, o) {
  let T = v.T, G = v.geo, star = !!o.star, color = new T.Color(o.color), darkC = color.clone().multiplyScalar(.42), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(); g.position.set(o.x, o.y, o.z); v.scene.add(g);
  let root = new T.Group(); g.add(root);
  const mat = p => new T.MeshStandardMaterial({ roughness: .5, ...p });
  let suit = star ? mat({ color: '#f4f4ff', metalness: .75, roughness: .22, emissive: '#5a4a8a', emissiveIntensity: .25 }) : mat({ color, roughness: .45 });
  let pants = star ? mat({ color: '#ffd84a', metalness: .9, roughness: .2, emissive: '#7a5010', emissiveIntensity: .3 }) : mat({ color: darkC, roughness: .6 });
  let skin = mat({ color: '#ffd6b3', roughness: .55 }), hairM = star ? mat({ color: '#141018', metalness: .4, roughness: .2 }) : mat({ color: darkC.clone().multiplyScalar(.8), roughness: .5 });
  let black = mat({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' }), shoe = star ? mat({ color: '#ffffff', metalness: .3, roughness: .2 }) : mat({ color: light, roughness: .5 });
  const part = (geo, m, x, y, z, parent, sh = true) => { let me = new T.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = sh; parent.add(me); return me };
  let hips = new T.Group(); hips.position.y = .9; root.add(hips);
  let torso = new T.Group(); hips.add(torso);
  part(G.body, suit, 0, .33, 0, torso);
  let belly = part(G.belly, star ? pants : mat({ color: light, roughness: .5 }), 0, .3, .14, torso); belly.scale.set(.95, 1.2, .55);
  part(G.belt, star ? pants : black, 0, .06, 0, torso);
  let head = new T.Group(); head.position.set(0, .9, 0); torso.add(head);
  let skull = part(G.head, skin, 0, 0, 0, head);
  let style = o.style ?? 0, k_cape = null;
  if (star) {
    // Ciuffo alla Elvis, occhiali da sole a goccia e catena d'oro.
    let cap = part(G.cap, hairM, 0, .04, -.03, head); cap.rotation.x = .25;
    let quiff = part(new T.SphereGeometry(.2, 14, 10), hairM, 0, .3, .16, head); quiff.scale.set(1.3, .8, 1.4);
    for (let sx of [-1, 1]) { let sb = part(new T.BoxGeometry(.05, .2, .1), hairM, sx * .3, -.06, .05, head); sb.rotation.z = sx * .1 }
    for (let sx of [-1, 1]) { let gl = part(new T.SphereGeometry(.09, 12, 8), mat({ color: '#1a0830', metalness: .9, roughness: .05, emissive: '#ff2ac8', emissiveIntensity: .25 }), sx * .12, .02, .28, head, false); gl.scale.set(1.25, .85, .45) }
    part(new T.BoxGeometry(.08, .02, .02), mat({ color: '#ffd84a', metalness: 1, roughness: .2 }), 0, .04, .32, head, false);
    let chain = part(new T.TorusGeometry(.2, .018, 6, 24), mat({ color: '#ffd84a', metalness: 1, roughness: .2 }), 0, .6, .12, torso, false); chain.rotation.x = 1.25;
    let medal = part(new T.OctahedronGeometry(.07, 0), new T.MeshBasicMaterial({ color: '#ffe35a', toneMapped: false }), 0, .48, .3, torso, false); medal.scale.set(1, 1, .3);
    // Colletto a punta e lustrini.
    for (let sx of [-1, 1]) { let cl = part(new T.ConeGeometry(.09, .28, 4), suit, sx * .14, .64, .22, torso, false); cl.rotation.set(1.2, 0, sx * .9) }
    let seq = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    for (let i = 0; i < 26; i++) { let a = i * 2.4, y = .1 + (i % 9) * .06; part(G.shine, seq, Math.cos(a) * .3, y + .05, Math.sin(a) * .3, torso, false) }
    // Mantello viola con il bordo d'oro.
    let cg = new T.PlaneGeometry(.78, 1.05, 8, 8), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { let x = cp.getX(i), y = cp.getY(i); cp.setZ(i, -Math.abs(x) * .35 - (.5 - y) * .12 + Math.sin(x * 9) * .03) } cg.computeVertexNormals();
    let cape = part(cg, mat({ color: '#6a1ab0', roughness: .35, metalness: .3, side: T.DoubleSide, emissive: '#2a0a50', emissiveIntensity: .4 }), 0, .2, -.3, torso, false); cape.rotation.x = .12;
    let trim = part(new T.BoxGeometry(.8, .04, .04), mat({ color: '#ffd84a', metalness: 1, roughness: .2 }), 0, .7, -.3, torso, false);
    k_cape = cape;
  } else {
    let cap = part(G.cap, hairM, 0, .03, -.03, head); cap.rotation.x = .22;
    if (style === 1) for (let sx of [-1, 1]) { let t = part(new T.SphereGeometry(.12, 10, 8), hairM, sx * .27, -.05, -.08, head); t.scale.set(.6, 1.3, 1) }
    if (style === 2) part(new T.SphereGeometry(.14, 12, 10), hairM, 0, .2, -.26, head);
    if (style === 3) for (let kk = 0; kk < 5; kk++) { let c = part(new T.ConeGeometry(.07, .2, 6), hairM, (kk - 2) * .1, .3, .05 - Math.abs(kk - 2) * .04, head); c.rotation.z = (kk - 2) * -.25 }
  }
  let eyes = [], brows = [], tears = [], blush = [];
  let bm = new T.MeshBasicMaterial({ color: '#ff6a9a', transparent: true, opacity: .35, depthWrite: false }), tm = new T.MeshBasicMaterial({ color: '#8ad8ff', transparent: true, opacity: .9, toneMapped: false });
  for (let sx of [-1, 1]) {
    if (!star) { let e = part(G.eye, black, sx * .11, .02, .28, head, false); part(G.shine, white, sx * .11 + .02, .05, .33, head, false); eyes.push(e) }
    let br = part(G.brow, black, sx * .11, star ? .15 : .12, .3, head, false); brows.push(br);
    let te = part(G.tear, tm, sx * .12, -.1, .29, head, false); te.visible = false; tears.push(te);
    let b = part(G.blush, bm, sx * .19, -.08, .26, head, false); b.rotation.y = sx * .55; blush.push(b);
  }
  let mouth = part(G.mouth, black, 0, -.13, .29, head, false); mouth.rotation.z = Math.PI;
  let oMouth = part(G.oMouth, mat({ color: '#5a1020', roughness: .4 }), 0, -.13, .29, head, false); oMouth.scale.set(1, 1.2, .5); oMouth.visible = false;
  // Braccia: spalla → gomito; gambe: anca → ginocchio.
  const arm = sx => { let sh = new T.Group(); sh.position.set(sx * .4, .58, 0); torso.add(sh); part(G.upper, suit, 0, -.16, 0, sh); let el = new T.Group(); el.position.y = -.33; sh.add(el); part(G.fore, star ? suit : skin, 0, -.13, 0, el); part(G.hand, star ? mat({ color: '#ffffff', roughness: .4 }) : skin, 0, -.29, 0, el); return { sh, el } };
  const leg = sx => { let th = new T.Group(); th.position.set(sx * .15, 0, 0); hips.add(th); part(G.thigh, pants, 0, -.2, 0, th); let kn = new T.Group(); kn.position.y = -.42; th.add(kn); part(G.shin, pants, 0, -.18, 0, kn); part(G.foot, shoe, 0, -.42, .06, kn); return { th, kn } };
  let aL = arm(-1), aR = arm(1), lL = leg(-1), lR = leg(1);
  if (star) g.scale.setScalar(1.28);
  let k = { cape: k_cape, g, root, hips, torso, head, skull, aL, aR, lL, lR, eyes, brows, tears, blush, bm, mouth, oMouth, skin, skin0: skin.color.clone(), star, x: o.x, z: o.z, y0: o.y, id: o.id, cur: { ...POSE0 } };
  // Etichetta HTML sopra la testa.
  let tagEl = document.createElement('div'), mine = o.id === v.ctx.uid, ch = star ? null : v.ctx.roster?.[v.r.players[o.id]?.char];
  tagEl.className = 'dz-tag' + (mine ? ' me' : '') + (star ? ' star' : ''); tagEl.style.setProperty('--ink', star ? '#ffe35a' : o.color);
  let bub = document.createElement('span'); bub.className = 'dz-bub';
  let pop = document.createElement('b'); pop.className = 'dz-pop';
  let label = document.createElement('div'); label.className = 'dz-name';
  let nm = document.createElement('span'), cnt = document.createElement('i');
  if (star) { nm.textContent = '★ ' + STAR_NAME + ' ★'; label.append(nm); tagEl.append(label) }
  else {
    let pic = document.createElement('div'); pic.className = 'dz-pic'; pic.textContent = ch?.icon || '🕺';
    if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
    nm.textContent = mine ? 'TU' : name(v, o.id).slice(0, 14); label.append(nm, cnt); tagEl.append(bub, pop, pic, label);
  }
  v.stage.querySelector('#dz-labels').append(tagEl);
  Object.assign(k, { tagEl, bub, pop, cnt, shownCnt: -1, shownBub: '' });
  return k;
}

// ---- Pose: angoli delle articolazioni. Per le braccia z<0 alza il braccio sinistro (verso -x), z>0 il destro. ----
const POSE0 = { aLz: -.12, aLx: 0, aRz: .12, aRx: 0, eLz: 0, eLx: -.25, eRz: 0, eRx: -.25, tLz: 0, tLx: 0, tRz: 0, tRx: 0, kL: 0, kR: 0, tx: 0, tz: 0, hy: 0, hx: 0, hz: 0, hry: 0 };
const POSES = [
  { aLz: -2.95, eLx: 0, aRz: .2, hz: .1 },                                                         // braccio sinistro
  { aRz: 2.95, eRx: 0, aLz: -.2, hz: -.1 },                                                        // braccio destro
  { tLz: -.95, kL: .15, aLz: -.75, aRz: .75, tz: .14 },                                            // gamba sinistra
  { tRz: .95, kR: .15, aLz: -.75, aRz: .75, tz: -.14 },                                            // gamba destra
  { tx: .85, hx: .25, aLz: -.25, aLx: .9, aRx: -1.25, aRz: -.25, eRx: -1.2, tLx: .3, kL: .25 },        // inchino
  { hy: -.43, tLx: 0, kL: 1.57, tRx: -1.57, kR: 1.57, aLz: -2.15, aRz: 2.15, aLx: -.25, aRx: -.25, hx: -.25, tx: -.05 }, // in ginocchio
  { aLz: -1.57, eLz: -1.95, aRz: 1.57, eRz: 1.95, eLx: 0, eRx: 0, tx: -.1, hy: -.04, tLz: -.12, tRz: .12, hx: -.08 }, // bicipiti
  { aLz: -2.95, aRz: 2.95, eLz: -1.05, eRz: 1.05, eLx: 0, eRx: 0, hx: -.2 },                            // battimani
  { aLz: -1.5, aRz: 1.5, eLx: 0, eRx: 0, hx: -.1 },                                                // giravolta
  { aLz: -2.5, aRz: 2.5, eLx: 0, eRx: 0, tLx: -.7, tRx: -.7, kL: 1.3, kR: 1.3, hx: -.2 },           // salto
  { aRz: 2.35, aRx: -.2, eRx: 0, aLz: -.55, eLz: 1.5, eLx: -.3, tz: -.12, tRz: .2, kL: .35, hz: -.15 },  // disco
  { aLz: -1.57, eLz: 1.57, aRz: 1.57, eRz: 1.57, eLx: 0, eRx: 0, hz: .25 }                          // robot
];
// Pose di stato d'animo.
const MOODS = {
  think: { aRz: .3, aRx: -1.9, eRx: -1.9, aLz: -.3, aLx: -.5, eLx: -1.3, hz: .18, hx: -.1 },
  ready: { aLz: -.35, aRz: 2.6, eRx: -.6, hz: -.08 },                                          // pollice in su / mano alzata
  wait: { aLz: -.5, eLz: 1.55, eLx: -.3, aRz: .5, eRz: -1.55, eRx: -.3, tz: .05 },             // mani sui fianchi
  shrug: { aLz: -.55, eLx: -1.5, aRz: .55, eRx: -1.5, hz: .25, hy: -.03 },
  sad: { hx: .5, tx: .2, aLz: -.04, aRz: .04, eLx: -.05, eRx: -.05, hy: -.03 },
  cry: { aLz: -.25, aLx: -2.1, eLx: -1.75, eLz: .25, aRz: .25, aRx: -2.1, eRx: -1.75, eRz: -.25, hx: .2, tx: .18 },
  angry: { aLz: -.75, eLz: -1.9, aRz: .75, eRz: 1.9, tx: .12, hx: .1, hy: -.06, tLz: -.15, tRz: .15 },
  bored: { aLz: -.5, eLz: 1.55, eLx: -.3, aRz: .5, eRz: -1.55, eRx: -.3, hz: .3, hx: -.15, tz: -.08 }
};
const POSE_KEYS = Object.keys(POSE0);
function blendInto(out, P, w) { for (let key of POSE_KEYS) out[key] = lerp(POSE0[key], P[key] ?? POSE0[key], w) }
function addInto(out, P, w) { for (let key in P) out[key] += (P[key] - (POSE0[key] ?? 0)) * w }
// Mossa di danza i al tempo u (0..1) di uno slot lungo D secondi. Restituisce anche spin e salto.
function movePose(out, i, u, D, beat) {
  let inn = ease(clamp(u / Math.min(.3, .32 / D), 0, 1)), outk = 1 - ease(clamp((u - .8) / .2, 0, 1)), w = Math.min(inn, outk);
  blendInto(out, POSES[i], w);
  let extra = { ry: 0, lift: 0 };
  if (i === 8) extra.ry = ease(clamp((u - .05) / .75, 0, 1)) * Math.PI * 2;
  if (i === 9) { let q = clamp((u - .12) / .55, 0, 1); extra.lift = Math.sin(q * Math.PI) * .75 }
  if (i === 7 && w > .8) { let c = Math.abs(Math.sin(u * D * Math.PI * 2.5)); out.eLz += c * .3; out.eRz -= c * .3 }
  if (i === 11) { let q = Math.floor(u * D * 4) % 2; out.hz = q ? .25 : -.25; out.tz = q ? .05 : -.05 }
  if (i === 10) out.hy += Math.abs(Math.sin(beat * Math.PI)) * .03;
  if (i === 6 && w > .8) { let c = Math.sin(u * D * Math.PI * 4) * .12; out.eLz -= c; out.eRz += c }
  return extra;
}
// Balletto a ritmo per chi ha azzeccato tutto (e per la star).
function groovePose(out, beat, seed, fancy) {
  let b = beat + seed, ph = Math.floor(b) % 8, f = b - Math.floor(b), pump = Math.sin(f * Math.PI);
  Object.assign(out, POSE0);
  out.hy = -Math.abs(Math.sin(b * Math.PI)) * .08; out.tz = Math.sin(b * Math.PI) * .1; out.hz = Math.sin(b * Math.PI) * .12;
  out.kL = .2 + Math.max(0, Math.sin(b * Math.PI)) * .3; out.kR = .2 + Math.max(0, -Math.sin(b * Math.PI)) * .3; out.tLx = -out.kL * .5; out.tRx = -out.kR * .5;
  if (ph < 2) { out.aLz = -1.2 - pump * 1.6; out.aRz = .6; out.eRz = -1.4 }
  else if (ph < 4) { out.aRz = 1.2 + pump * 1.6; out.aLz = -.6; out.eLz = 1.4 }
  else if (ph < 6) { out.aLz = -2.6; out.aRz = 2.6; out.eLz = Math.sin(b * Math.PI * 2) * .4; out.eRz = -out.eLz }
  else { out.aLz = -.4; out.aLx = -1.4 + pump * .5; out.aRz = .4; out.aRx = -1.4 + (1 - pump) * .5; out.eLx = -.8; out.eRx = -.8 }
  return { ry: fancy && ph === 7 ? f * Math.PI * 2 : Math.sin(b * Math.PI * .5) * .25, lift: fancy && ph === 3 ? Math.sin(f * Math.PI) * .3 : 0 };
}
function moodPose(out, mood, wt, seed) {
  Object.assign(out, POSE0); blendInto(out, MOODS[mood] || {}, 1);
  if (mood === 'angry') { let s = Math.sin(wt * 18 + seed); out.eLz += s * .25; out.eRz -= s * .25; out.kL = Math.max(0, Math.sin(wt * 6)) * .5; out.tLx = -out.kL * .6 }
  if (mood === 'cry') { out.hz = Math.sin(wt * 7) * .12; out.tz = Math.sin(wt * 3.5) * .04 }
  if (mood === 'sad') { out.hz = Math.sin(wt * 1.2 + seed) * .08 }
  if (mood === 'bored') { out.kR = Math.max(0, Math.sin(wt * 7)) * .3; out.tRx = -out.kR * .5; out.hz += Math.sin(wt * .8) * .05 }
  if (mood === 'think') { out.hz += Math.sin(wt * 1.5 + seed) * .06 }
  if (mood === 'ready') { out.hy = -Math.abs(Math.sin(wt * Math.PI * 2 / BEAT / 2)) * .03; out.aRz += Math.sin(wt * 6 + seed) * .12 }
  return { ry: 0, lift: 0 };
}
function idlePose(out, beat, seed, amp = 1) {
  Object.assign(out, POSE0);
  out.hy = -Math.abs(Math.sin((beat + seed) * Math.PI)) * .04 * amp; out.tz = Math.sin((beat + seed) * Math.PI) * .04 * amp; out.hz = Math.sin((beat + seed) * Math.PI * .5) * .06 * amp;
  out.kL = out.kR = .08 + Math.abs(Math.sin((beat + seed) * Math.PI)) * .1 * amp; out.tLx = out.tRx = -out.kL * .5;
  out.aLz -= .1; out.aRz += .1;
  return { ry: 0, lift: 0 };
}
// Faccia: smile/sad/cry/angry/bored/oops/wow.
function face(k, f, wt) {
  let smile = f === 'smile' || f === 'wow', frown = f === 'sad' || f === 'cry' || f === 'oops' || f === 'angry', o = f === 'wow' || f === 'cry';
  k.mouth.visible = !o; k.oMouth.visible = o; if (o) k.oMouth.scale.set(1, f === 'cry' ? 1 + Math.sin(wt * 9) * .3 : 1.3, .5);
  k.mouth.rotation.z = frown ? 0 : Math.PI; k.mouth.position.y = frown ? -.17 : -.13; k.mouth.scale.set(f === 'bored' ? 1.2 : 1, f === 'bored' ? .25 : 1, 1);
  let bz = f === 'angry' ? .45 : f === 'sad' || f === 'cry' || f === 'oops' ? -.35 : 0;
  k.brows.forEach((b, i) => { let sx = i ? 1 : -1; b.rotation.z = -sx * bz; b.position.y = (k.star ? .15 : .12) + (f === 'wow' ? .05 : f === 'angry' ? -.03 : 0) });
  k.eyes.forEach(e => { e.scale.y = f === 'bored' ? .4 : f === 'cry' ? .3 : (Math.sin(wt * 1.3 + k.x * 3) > .985 ? .15 : 1) });
  k.tears.forEach(t => { t.visible = f === 'cry'; if (t.visible) t.position.y = -.1 - ((wt * .5) % .12) });
  k.bm.opacity = f === 'angry' ? .7 : smile ? .45 : .25;
  k.skin.color.copy(k.skin0); if (f === 'angry') k.skin.color.lerp(k.angryC || (k.angryC = k.skin0.clone().set('#ff5a4a')), .45 + Math.sin(wt * 8) * .1);
}
function applyPose(k, P, extra, dt, snap = false) {
  let q = snap ? 1 : 1 - Math.exp(-dt * 16);
  for (let key of POSE_KEYS) k.cur[key] = lerp(k.cur[key], P[key], q);
  let c = k.cur;
  k.aL.sh.rotation.set(c.aLx, 0, c.aLz); k.aR.sh.rotation.set(c.aRx, 0, c.aRz);
  k.aL.el.rotation.set(c.eLx, 0, c.eLz); k.aR.el.rotation.set(c.eRx, 0, c.eRz);
  k.lL.th.rotation.set(c.tLx, 0, c.tLz); k.lR.th.rotation.set(c.tRx, 0, c.tRz);
  k.lL.kn.rotation.x = c.kL; k.lR.kn.rotation.x = c.kR;
  k.torso.rotation.set(c.tx, 0, c.tz); k.head.rotation.set(c.hx, c.hry, c.hz);
  // Le ginocchia piegate abbassano il bacino (così i piedi restano a terra).
  let drop = .44 * (1 - Math.cos(Math.max(c.tLx * 0 + c.kL * .5, c.kR * .5, 0))) * .55;
  k.hips.position.y = .9 + c.hy - (c.hy < -.2 ? 0 : drop);
  k.root.position.y = extra.lift || 0; k.root.rotation.y = extra.ry || 0;
  if (k.cape) k.cape.rotation.x = .12 + Math.max(0, -c.tx) * .5 + Math.abs(extra.ry ? Math.sin(extra.ry) : 0) * .6 + (extra.lift || 0) * .8;
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
const CONF_COLS = ['#ff3ac8', '#ffe35a', '#2ac8ff', '#7dff8a', '#c88bff', '#ffffff', '#ff8a3a'];
function confetti(v, x, y, z, n, spread = 3) { if (!v.confetti) return; let L = v.confetti.list; for (let i = 0; i < n && L.length < 300; i++)L.push({ x: x + (Math.random() - .5) * spread, y, z: z + (Math.random() - .5) * spread * .6, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 2, r: Math.random() * 6, vr: (Math.random() - .5) * 12, life: 2.6 + Math.random(), c: CONF_COLS[i % CONF_COLS.length] }) }
function drop(v, x, y, z) { if (!v.drops) return; let L = v.drops.list; if (L.length < 160) L.push({ x, y, z, vx: (Math.random() - .5) * .6, vy: .4 + Math.random() * .4, vz: .3, life: .9 }) }
function sparks(v, x, y, z, n, c = '#ffe35a', sp = 2.5) { if (!v.sparks) return; let L = v.sparks.list; for (let i = 0; i < n && L.length < 200; i++) { let a = Math.random() * 6.28, e = Math.random() * 3 - 1; L.push({ x, y, z, vx: Math.cos(a) * sp * Math.random(), vy: e * sp * .6 + 1, vz: Math.sin(a) * sp * Math.random(), life: .5 + Math.random() * .5, c }) } }
function updateParticles(v, dt) {
  let dm = v.dm, col = v.col;
  for (let [sys, g, rot] of [[v.confetti, 4, true], [v.drops, 7, false], [v.sparks, 3, false]]) {
    let L = sys.list, n = 0;
    for (let i = L.length - 1; i >= 0; i--) { let p = L[i]; p.life -= dt; if (p.life <= 0 || p.y < -2) { L.splice(i, 1); continue } p.vy -= g * dt; if (rot) { p.vx *= .985; p.vz *= .985; p.vy = Math.max(p.vy, -1.6) } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (rot) p.r += p.vr * dt }
    for (let p of L) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(rot ? p.r : 0, rot ? p.r * .7 : 0, 0); dm.scale.setScalar(rot ? 1 : Math.min(1, p.life * 2)); dm.updateMatrix(); sys.mesh.setMatrixAt(n, dm.matrix); if (p.c) sys.mesh.setColorAt(n, col.set(p.c)); n++ }
    sys.mesh.count = n; sys.mesh.instanceMatrix.needsUpdate = true; if (sys.mesh.instanceColor) sys.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
const SAD_BUB = { sad: '😢', cry: '😭', angry: '😡', bored: '🙄', dance: '✨' };
const SAD_FACE = { sad: 'sad', cry: 'cry', angry: 'angry', bored: 'bored' };
function phaseOf(v, s, now) { let m = v.r.mini; return now < m.startsAt ? 'tour' : s.end ? 'end' : s.ph }
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  let s = v.sim = mySim(v), started = now >= m.startsAt, recap = m.stage === 'crownRecap';
  let et = started ? (Math.min(now, m.deadline) - m.startsAt) / DT : 0, ph = phaseOf(v, s, now);
  let P = dancePlan(s.seed), R = P.rounds[s.r], rel = ph === 'end' ? et - s.end : et - s.pt;
  v.ph = ph; v.rel = rel; v.R = R;
  events(v, s);
  if (now - v.hudAt > 90) { v.hudAt = now; hud(v, s, now); updateUI(v) }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, wt = performance.now() / 1000, beat = danceBeat(wt), Po = v.portrait;
  v.stage.classList.toggle('dz-cine', now < m.startsAt - 3300);
  let me = s.players.find(p => p.id === ctx.uid), mine = playing(v) && !ctx.watch;
  // ---- Disco Star ----
  let st = v.star, PZ = {}, ex;
  if (ph === 'show') { let i = Math.floor(rel / R.spd); if (i < R.n) { ex = movePose(PZ, R.moves[i], (rel - i * R.spd) / R.spd, R.spd * DT / 1000, beat); if (v.lastStarMove !== s.r * 100 + i) { v.lastStarMove = s.r * 100 + i; sfx(v, 'move', .5); sparks(v, 0, 2.6, STAR_Z, 10, '#ffe35a', 2) } } else ex = idlePose(PZ, beat, 0, 1.6) }
  else if (ph === 'replay') { let i = Math.floor(rel / DANCE_SLOT); ex = i < R.n ? movePose(PZ, R.moves[i], (rel - i * DANCE_SLOT) / DANCE_SLOT, DANCE_SLOT * DT / 1000, beat) : idlePose(PZ, beat, 0, 1.5) }
  else if (ph === 'go' || ph === 'input') ex = moodPose(PZ, 'wait', wt, 0);
  else if (ph === 'cam') ex = idlePose(PZ, beat, 0, 1.6);
  else ex = groovePose(PZ, beat, 0, true);
  applyPose(st, PZ, ex, dt); face(st, 'smile', wt);
  if (Math.random() < dt * 6) sparks(v, (Math.random() - .5) * 1.6, .6 + Math.random() * 2.4, STAR_Z + (Math.random() - .5) * .8, 1, Math.random() < .5 ? '#ffe35a' : '#ffffff', .6);
  // ---- Concorrenti ----
  let anyPerfect = false;
  for (let p of s.players) {
    let k = v.dancers.get(p.id); if (!k) continue;
    let Q = {}, e2, f = 'smile', bub = '', isMe = p.id === ctx.uid && mine, h = p.hist[s.r];
    if (ph === 'input') {
      if (isMe && wt - v.myMoveAt < .85 && v.myMove >= 0) e2 = movePose(Q, v.myMove, (wt - v.myMoveAt) / .85, .85, beat);
      else if (p.seq.length >= R.n) { e2 = moodPose(Q, 'ready', wt, p.i); bub = '✅' }
      else { e2 = moodPose(Q, 'think', wt, p.i); bub = isMe ? '' : '🤔' }
    } else if (ph === 'replay' && h) {
      let i = Math.floor(rel / DANCE_SLOT), u = (rel - i * DANCE_SLOT) / DANCE_SLOT, mv = h.seq[i], shown = rel - i * DANCE_SLOT >= PT_AT;
      if (i >= R.n) e2 = idlePose(Q, beat, p.i * .3);
      else if (mv === undefined) { e2 = moodPose(Q, 'shrug', wt, p.i); f = shown ? 'oops' : 'wow'; bub = '❓' }
      else { e2 = movePose(Q, mv, u, DANCE_SLOT * DT / 1000, beat); if (shown) f = h.ok[i] ? 'smile' : 'oops'; if (shown && !h.ok[i]) { Q.hx += .18; Q.tx += .06 } }
      let pkey = s.r + ':' + Math.min(i, R.n - 1);
      if (i < R.n && shown && k.popKey !== pkey) { k.popKey = pkey; let ok = !!h.ok[i]; k.pop.textContent = ok ? '+1' : '+0'; k.pop.className = 'dz-pop' + (ok ? '' : ' zero'); void k.pop.offsetWidth; k.pop.classList.add('on'); if (ok) sparks(v, k.x, 2.4, k.z, 8, '#ffe35a', 1.8) }
    } else if (ph === 'party' && p.party) {
      if (p.party === 'dance') { e2 = groovePose(Q, beat, p.i * .25, false); f = 'wow'; anyPerfect = true; if (Math.random() < dt * 5) sparks(v, k.x + (Math.random() - .5), 1 + Math.random() * 1.5, k.z, 1, CONF_COLS[p.i % CONF_COLS.length], .8) }
      else { e2 = moodPose(Q, p.party, wt, p.i); f = SAD_FACE[p.party] || 'sad'; if (p.party === 'cry' && Math.random() < dt * 14) drop(v, k.x + (Math.random() < .5 ? -.13 : .13), 2.0, k.z + .35) }
      bub = SAD_BUB[p.party] || '';
    } else if (ph === 'end') {
      let top = rowsOf(s)[0]; if (top && p.score === top.score) { e2 = groovePose(Q, beat, p.i * .25, true); f = 'wow' } else e2 = idlePose(Q, beat, p.i * .3, 1.4);
    } else if (ph === 'show') { e2 = idlePose(Q, beat, p.i * .3, .6); Q.hry = clamp(-k.x * .12, -.5, .5); Q.hx = .08 }
    else e2 = idlePose(Q, beat, p.i * .3, ph === 'cam' ? 1.3 : 1);
    applyPose(k, Q, e2, dt); face(k, f, wt);
    if (k.shownBub !== bub) { k.shownBub = bub; if (bub) k.bub.textContent = bub; k.bub.classList.toggle('on', !!bub) }
    if (k.shownCnt !== p.score) { k.shownCnt = p.score; k.cnt.textContent = '★' + p.score }
  }
  updateParticles(v, dt);
  stageFx(v, s, ph, rel, R, wt, beat, dt, anyPerfect);
  // ---- Telecamera ----
  let want = v.tw || (v.tw = new T.Vector3()), look = v.tl || (v.tl = new T.Vector3()), smooth = 2.6, sway = Math.sin(wt * .35) * .5;
  let myK = me && mine ? v.dancers.get(me.id) : null;
  if (ph === 'tour') {
    let k0 = ease(clamp((now - (m.tourAt || m.startsAt - TOUR)) / (TOUR - 1800), 0, 1));
    want.set(lerp(-7, 0, k0), lerp(9, Po ? 4.4 : 3.6, k0), lerp(26, Po ? 16 : 12.5, k0)); look.set(0, lerp(3.5, 1.8, k0), 0); smooth = 30;
  } else if (ph === 'intro') { want.set(sway, Po ? 4.6 : 3.6, Po ? 16 : 12); look.set(0, 1.9, 0) }
  else if (ph === 'show') { want.set(sway * .8, Po ? 2.4 : 2.2, STAR_Z + (Po ? 6.8 : 4.9)); look.set(0, Po ? 1.75 : 1.85, STAR_Z); smooth = 3.2 }
  else if (ph === 'go' || ph === 'input') { let mx = myK ? myK.x * .35 : 0; want.set(mx + sway * .3, Po ? 5.2 : 3.3, Po ? 16.5 : 12.8); look.set(mx * .8, Po ? -.4 : 1.2, -.6) }
  else if (ph === 'cam' || ph === 'replay') { let k1 = ph === 'replay' ? clamp(rel / (R.n * DANCE_SLOT), 0, 1) : 0; want.set(sway * .6, Po ? 3.3 : 2.6, (Po ? 15.5 : 12) - k1 * 1.6); look.set(0, Po ? 1.4 : 1.6, .4); smooth = ph === 'cam' ? 2 : 2.6 }
  else if (ph === 'party') { let a = Math.sin(rel * DT / 1000 * .55) * .55, rr = Po ? 15 : 11; want.set(Math.sin(a) * rr, Po ? 4.4 : 3.8, Math.cos(a) * rr); look.set(0, 1.6, 0); smooth = 2 }
  else { let a = wt * .12, rr = Po ? 16 : 12.5; want.set(Math.sin(a) * rr * .5, Po ? 5 : 4.4, rr); look.set(0, 1.6, 0); smooth = 1.5 }
  if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = true }
  else { let q = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, q); v.look.lerp(look, q * 1.2) }
  cam.lookAt(v.look);
  // ---- Etichette ----
  let W = v.w, Hh = v.h, vec = v.tmpV || (v.tmpV = new T.Vector3());
  for (let k of [...v.dancers.values(), st]) {
    let hgt = k.star ? 3.25 : 2.45; vec.set(k.x, k.y0 + hgt + k.root.position.y * (k.star ? 1.28 : 1) + (k.hips.position.y - .9), k.z).project(cam);
    let vis = vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15;
    if (k.star) vis = vis && ph !== 'input' && ph !== 'go';
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(1000 - Math.round(cam.position.distanceTo(k.g.position) * 10)) }
  }
  v.renderer.render(v.scene, cam);
}
// Pista LED, fasci di luce, palla, casse e pubblico a ritmo.
function stageFx(v, s, ph, rel, R, wt, beat, dt, party) {
  let col = v.col, b = beat % 1, pulse = Math.pow(1 - b, 3), hue0 = (wt * .05) % 1;
  // Pista.
  let ti = v.tileInfo, tiles = v.tiles;
  for (let i = 0; i < ti.length; i++) {
    let t = ti[i], hgt;
    if (ph === 'show') { let d = Math.hypot(t.x, t.z - STAR_Z); hgt = d < 1.9 ? .9 : .06 + .1 * pulse * (Math.sin(d * 2 - wt * 6) > .6 ? 1 : 0); col.setHSL((hue0 + .12) % 1, .9, hgt * .55) }
    else if (ph === 'input' || ph === 'go') { let on = (t.xi + t.zi + Math.floor(beat)) % 4 === 0; col.setHSL(.75, .8, on ? .22 : .05) }
    else if (ph === 'replay' || ph === 'cam') { let on = Math.abs(t.xi - ((beat * 4) % 20) + 2) < 1.2; col.setHSL((hue0 + t.zi * .05) % 1, .95, on ? .5 : .1 + pulse * .08) }
    else { let w = Math.sin(t.xi * .6 + t.zi * .4 - wt * 4); col.setHSL((hue0 + t.xi * .03 + t.zi * .05) % 1, .95, (party || ph === 'end' || ph === 'tour' ? .18 + .3 * Math.max(0, w) : .1 + .18 * Math.max(0, w)) * (.7 + .3 * pulse)) }
    tiles.setColorAt(i, col);
  }
  tiles.instanceColor.needsUpdate = true;
  // Fasci di luce: in anteprima puntano sulla star, nell'input sui concorrenti, poi spazzano il pubblico.
  for (let B of v.beams) {
    let tx, tz;
    if (ph === 'show') { tx = (B.i % 2 ? .3 : -.3); tz = STAR_Z }
    else if (ph === 'input' || ph === 'go') { tx = (B.i - (v.beams.length - 1) / 2) * 1.6; tz = LINE_Z }
    else { tx = Math.sin(wt * .9 + B.i * 1.3) * 7; tz = 3 + Math.cos(wt * .7 + B.i) * 6 }
    let dx = tx - B.head.position.x, dy = -8.05, dz = tz - B.head.position.z, ax = Math.atan2(dz, -dy), az = -Math.atan2(dx, Math.hypot(dy, dz));
    B.head.rotation.x = lerp(B.head.rotation.x, ax, 1 - Math.exp(-dt * 3)); B.head.rotation.z = lerp(B.head.rotation.z, az, 1 - Math.exp(-dt * 3));
    B.mat.opacity = (ph === 'show' ? .4 : .26) * (.75 + .25 * pulse);
    if (ph === 'party' || ph === 'end') B.mat.color.setHSL((hue0 + B.i / 6) % 1, 1, .6); else B.mat.color.set(B.base);
  }
  v.ball.rotation.y += dt * .8;
  for (let g of v.glints) { g.s.position.set(Math.cos(g.a + wt * .8) * .78, Math.sin(g.b) * .6, Math.sin(g.a + wt * .8) * .78); g.s.material.opacity = Math.max(0, Math.sin(wt * 6 + g.a * 3)) }
  for (let d of v.dots) { let a = d.a + wt * .25; d.s.position.set(Math.cos(a) * d.r, d.y, .9 + Math.sin(a) * d.r * .7) }
  for (let sp of v.speakers) sp.scale.setScalar(1 + pulse * .025);
  v.podRing.material.color.setHSL((hue0 + .14) % 1, 1, .55 + pulse * .2);
  v.starSpot.intensity = lerp(v.starSpot.intensity, ph === 'show' || ph === 'replay' || ph === 'tour' || ph === 'intro' ? 70 : 18, 1 - Math.exp(-dt * 4));
  v.pinkL.intensity = 22 + pulse * 18; v.cyanL.intensity = 22 + (1 - pulse) * 18;
  // Pubblico.
  let cheer = ph === 'party' ? (party ? 1.8 : .9) : ph === 'end' ? 1.6 : ph === 'replay' ? 1.1 : ph === 'show' ? .8 : .6;
  v.crowdCheer = lerp(v.crowdCheer || .6, cheer, 1 - Math.exp(-dt * 2));
  let dm = v.dm, cc = v.crowdCheer;
  v.crowd.forEach((c, i) => {
    let bob = Math.abs(Math.sin(beat * Math.PI + c.ph)) * c.amp * cc * 1.6, y = PIT_Y + bob;
    dm.rotation.set(0, 0, Math.sin(beat * Math.PI * .5 + c.ph) * .08 * cc); dm.scale.set(1, c.h, 1);
    dm.position.set(c.x, y + .52 * c.h, c.z); dm.updateMatrix(); v.cBody.setMatrixAt(i, dm.matrix);
    dm.scale.setScalar(1); dm.position.set(c.x, y + 1.12 * c.h + .14, c.z); dm.updateMatrix(); v.cHead.setMatrixAt(i, dm.matrix);
    for (let a = 0; a < 2; a++) {
      let up = c.arms > a || (cc > 1.3 && (c.ph * 7 + a) % 3 < 1.6), wave = Math.sin(wt * 5 + c.ph + a) * .35;
      if (up) { dm.position.set(c.x + (a ? .2 : -.2), y + 1.05 * c.h + .3, c.z); dm.rotation.set(0, 0, (a ? -1 : 1) * (.25 + wave * .5)); dm.scale.setScalar(1) }
      else dm.scale.setScalar(0);
      dm.updateMatrix(); v.cArm.setMatrixAt(i * 2 + a, dm.matrix);
    }
    if (c.stick && c.arms) { dm.position.set(c.x - .2 - Math.sin(.25 + Math.sin(wt * 5 + c.ph) * .17) * .3, y + 1.05 * c.h + .65, c.z); dm.rotation.set(0, 0, .3 + Math.sin(wt * 5 + c.ph) * .3); dm.scale.setScalar(1) } else dm.scale.setScalar(0);
    dm.rotation.set(0, 0, 0); dm.updateMatrix(); v.cStick.setMatrixAt(i, dm.matrix);
  });
  for (let im of [v.cBody, v.cHead, v.cArm, v.cStick]) im.instanceMatrix.needsUpdate = true;
  // Maxischermo.
  let nowMs = performance.now(); if (nowMs - v.screen.at > (MOBILE ? 220 : 120)) { v.screen.at = nowMs; drawScreen(v) }
}

// ---------------------------------------------------------------------------------------------
// Interfaccia: didascalia, mosse in fila, pulsanti, avversari
// ---------------------------------------------------------------------------------------------
const HINT_TXT = ['Solo 6 mosse diverse', 'Sempre 6 mosse diverse', 'Arrivano bicipiti e battimani', 'Ultimo round, un po’ più veloce'];
const LEVEL_TXT = ['FACILE', 'MEDIO', 'DIFFICILE', 'DA CAMPIONI'];
function slotHtml(i, cls = '', label = true, extra = '') { return i >= 0 ? `<div class="dz-slot fill ${cls}" style="--mc:${MOVE_COLORS[i]}">${figSvg(i, '#fff', MOVE_COLORS[i])}${label ? `<small>${esc(DANCE_MOVES[i].short)}</small>` : ''}${extra}</div>` : `<div class="dz-slot ${cls}">${extra || '?'}</div>` }
function updateUI(v, force = false) {
  let s = v.sim, ph = v.ph, rel = v.rel, R = v.R; if (!s || !R) return;
  let st = v.stage, ctx = v.ctx, me = s.players.find(p => p.id === ctx.uid), mine = playing(v) && !ctx.watch && !!me;
  // Didascalia.
  let cap = '', sub = '', capK = ph + s.r;
  if (ph === 'intro') { cap = `ROUND ${s.r + 1}/4 · ${R.n} MOSSE`; sub = LEVEL_TXT[s.r] + ' · ' + HINT_TXT[s.r] }
  else if (ph === 'show') { let i = Math.min(R.n, Math.floor(rel / R.spd) + 1); cap = '👀 GUARDA E MEMORIZZA'; sub = `MOSSA ${Math.min(i, R.n)} DI ${R.n}` }
  else if (ph === 'go') { cap = mine ? '🕺 TOCCA A TE!' : '🕺 TOCCA AI CONCORRENTI!'; sub = 'RIFAI LE ' + R.n + ' MOSSE NELLO STESSO ORDINE' }
  else if (ph === 'input') { let left = Math.max(0, Math.ceil((inputMax(R.n) - rel) * DT / 1000)); if (mine && me.seq.length >= R.n) { cap = '✅ SEQUENZA PRONTA'; sub = 'ASPETTA GLI ALTRI · ' + left + ' S' } else { cap = mine ? `🕺 RIFAI LE MOSSE · ${me.seq.length}/${R.n}` : '🕺 I CONCORRENTI SCELGONO'; sub = '⏱ ' + left + ' S' } capK += 'in' }
  else if (ph === 'cam') { cap = '🎬 REPLAY AL RALLENTATORE'; sub = 'DISCO STAR DAVANTI, VOI DIETRO' }
  else if (ph === 'replay') { let i = Math.min(R.n - 1, Math.floor(rel / DANCE_SLOT)); cap = `🎬 MOSSA ${i + 1}/${R.n} · ${DANCE_MOVES[R.moves[i]].name.toUpperCase()}`; sub = 'REPLAY AL RALLENTATORE' }
  else if (ph === 'party') { let h = me?.hist[s.r], ok = h ? h.ok.filter(x => x).length : 0, perf = s.players.filter(p => p.party === 'dance').length; if (mine) { cap = me.party === 'dance' ? '✨ TUTTE GIUSTE! BALLA!' : `😢 ${ok}/${R.n} GIUSTE`; sub = perf ? perf + (perf === 1 ? ' BALLERINO PERFETTO' : ' BALLERINI PERFETTI') : 'NESSUNO LE HA AZZECCATE TUTTE' } else { cap = perf ? '✨ ' + perf + ' PERFETTI!' : '😢 NESSUNO PERFETTO'; sub = 'ROUND ' + (s.r + 1) + ' COMPLETATO' } }
  else if (ph === 'end') { cap = '🏆 FINE DEL BALLO!'; sub = 'CLASSIFICA IN ARRIVO' }
  let capEl = v.capEl || (v.capEl = st.querySelector('#dz-cap')), capHtml = esc(cap) + (sub ? '<small>' + esc(sub) + '</small>' : '');
  if (capEl.dataset.h !== capHtml) { capEl.dataset.h = capHtml; capEl.innerHTML = capHtml; capEl.style.display = cap ? '' : 'none' }
  if (v.capKey !== capK) { v.capKey = capK; capEl.classList.remove('big'); void capEl.offsetWidth; capEl.classList.add('big') }
  // Fila delle mosse.
  let strip = v.stripEl || (v.stripEl = st.querySelector('#dz-strip')), html = '';
  if (ph === 'show') {
    let i = Math.floor(rel / R.spd), u = (rel - i * R.spd) / R.spd;
    html = R.moves.map((mv, j) => {
      if (j > i || i >= R.n && R.hint < 1) return slotHtml(-1, j === i ? 'cur' : '', false, R.hint ? '?' : '♪');
      if (R.hint === 2) return slotHtml(mv, j === i ? 'cur' : '');
      if (R.hint === 1) return j === i ? slotHtml(mv, 'cur', false) : slotHtml(-1, '', false, '✓');
      return slotHtml(-1, j === i ? 'cur' : '', false, j === i ? '♪' : '✓');
    }).join('');
  } else if (ph === 'input' || ph === 'go') {
    // Le mosse di Disco Star restano sempre visibili, anche mentre si inseriscono.
    let starRow = R.moves.map((mv, j) => slotHtml(mv, 'star' + (mine && j === me.seq.length ? ' cur' : ''), false)).join('');
    let meRow = mine ? Array.from({ length: R.n }, (_, j) => j < me.seq.length ? slotHtml(me.seq[j], 'star', false) : slotHtml(-1, 'star' + (j === me.seq.length ? ' cur' : ''), false, String(j + 1))).join('') : '';
    html = `<div class="dz-rows"><div class="dz-row"><em>STAR</em>${starRow}</div>${meRow ? `<div class="dz-row"><em>TU</em>${meRow}</div>` : ''}</div>`;
  } else if (ph === 'cam' || ph === 'replay' || ph === 'party') {
    let lim = ph === 'cam' ? -1 : ph === 'party' ? R.n : Math.floor(rel / DANCE_SLOT), h = me?.hist[s.r];
    let starRow = R.moves.map((mv, j) => slotHtml(mv, 'star' + (j === lim && ph === 'replay' ? ' cur' : ''), false)).join('');
    let meRow = mine && h ? R.moves.map((mv, j) => { let shown = j < lim || (j === lim && rel - j * DANCE_SLOT >= PT_AT) || ph === 'party', x = h.seq[j]; return shown ? slotHtml(x ?? -1, 'star ' + (h.ok[j] ? 'ok' : 'no'), false, `<b class="mk">${h.ok[j] ? '✓' : '✗'}</b>`) : slotHtml(x ?? -1, 'star', false) }).join('') : '';
    html = `<div class="dz-rows"><div class="dz-row"><em>STAR</em>${starRow}</div>${meRow ? `<div class="dz-row"><em>TU</em>${meRow}</div>` : ''}</div>`;
  }
  if (strip.dataset.h !== html) { strip.dataset.h = html; strip.innerHTML = html }
  // Pulsanti.
  let inp = mine && ph === 'input' && canInput(v);
  st.classList.toggle('dz-input', inp);
  if (inp) {
    let full = me.seq.length >= R.n, key = full + ':' + me.seq.length;
    if (v.padKey !== key || force) { v.padKey = key; for (let b of st.querySelectorAll('.dz-btn')) b.disabled = b.dataset.undo ? !me.seq.length : full }
    if (v.padPool !== R.pool) { v.padPool = R.pool; for (let b of st.querySelectorAll('.dz-btn[data-m]')) b.style.display = +b.dataset.m < R.pool ? '' : 'none'; st.style.setProperty('--padCols', Math.ceil(R.pool / 2) + 1) }
  }
  let pad = v.padEl || (v.padEl = st.querySelector('#dz-pad')), ph2 = inp ? pad.offsetHeight + 8 : 0;
  if (v.padH !== ph2) { v.padH = ph2; st.style.setProperty('--padH', ph2 + 'px') }
  let bar = v.barEl || (v.barEl = st.querySelector('#dz-bar'));
  bar.style.display = ph === 'input' ? 'block' : 'none'; if (ph === 'input') bar.firstElementChild.style.transform = `scaleX(${clamp(1 - rel / inputMax(R.n), 0, 1)})`;
  // Avversari / punteggi.
  let others = v.othersEl || (v.othersEl = st.querySelector('#dz-others'));
  let oh = s.players.map(p => { let inpPh = ph === 'input', done = p.seq.length >= R.n, val = inpPh ? (done ? '✓' : p.seq.length + '/' + R.n) : '★ ' + p.score; return `<div class="dz-o ${p.id === ctx.uid ? 'me' : ''} ${inpPh && done ? 'done' : ''}" style="--ink:${ctx.color(p.id)}">${avatar(v, p.id)}<span class="nm">${esc(p.id === ctx.uid ? 'Tu' : name(v, p.id).slice(0, 12))}</span><b>${val}</b></div>` }).join('');
  if (v.othersKey !== oh) { v.othersKey = oh; others.innerHTML = oh }
}
function hud(v, s, now) {
  let m = v.r.mini, st = v.stage, q = sel => st.querySelector(sel) || st.closest('.dz-wrap')?.querySelector(sel), ctx = v.ctx;
  const set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  let me = s.players.find(p => p.id === ctx.uid), spect = !playing(v) || !!ctx.watch;
  st.classList.toggle('dz-spect', spect);
  set('#dz-round', (s.r + 1) + '/4'); set('#dz-score', me ? me.score : '—');
  let R = dancePlan(s.seed).rounds[s.r], left = s.ph === 'input' ? Math.max(0, Math.ceil((inputMax(R.n) - (v.rel || 0)) * DT / 1000)) + ' s' : '—';
  set('#dz-time', left); set('#dz-clock', 'Round ' + (s.r + 1) + '/4');
  if (spect) set('#dz-spec', 'Guardi il ballo · ' + s.players.length + ' concorrenti');
  let intro = q('#dz-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 1200; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = q('#dz-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">MUSICA!</span>'; try { ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
}
function events(v, s) {
  let uid = v.ctx.uid, nm = id => name(v, id), last = s.ev.at(-1)?.n ?? 0, mine = playing(v) && !v.ctx.watch;
  if (v.evSeen < 0) { v.evSeen = last; return }
  if (last < v.evSeen) v.evSeen = s.ev[0] ? s.ev[0].n - 1 : last;
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    if (s.tick - e.t > 40) continue;
    if (e.k === 'round') { sfx(v, 'round'); banner(v, '🎵 ROUND ' + (e.r + 1) + ' / 4', DANCE_ROUNDS[e.r].n + ' mosse · ' + HINT_TXT[e.r], 1500, 'disco') }
    else if (e.k === 'go') { sfx(v, 'go') }
    else if (e.k === 'cam') { sfx(v, 'cheer', .5) }
    else if (e.k === 'pt' && e.id === uid && mine) sfx(v, e.ok ? 'plus' : 'zero', .9);
    else if (e.k === 'party') {
      let me = s.players.find(p => p.id === uid), perf = s.players.filter(p => p.party === 'dance');
      if (perf.length) { sfx(v, 'cheer', .9); for (let p of perf) { let k = v.dancers.get(p.id); if (k && v.ready) confetti(v, k.x, 4, k.z, 30, 1.5) } }
      if (me && mine) { if (me.party === 'dance') { sfx(v, 'perfect'); banner(v, '✨ PERFETTO!', 'Tutte le mosse giuste: balla con Disco Star!', 2200, 'gold') } else sfx(v, 'aww', .8) }
      else if (perf.length === 1) banner(v, '✨ ' + nm(perf[0].id) + ' è perfetto!', '', 1600, 'gold');
    }
    else if (e.k === 'win') { sfx(v, 'win'); if (v.ready) confetti(v, 0, 7, 0, 160, 10); let w = e.win; banner(v, w ? '🏆 ' + (w === uid ? 'Hai vinto!' : nm(w) + ' vince!') : '🏆 Fine!', 'Re della pista con ' + (s.players.find(p => p.id === w)?.score ?? 0) + ' mosse giuste', 2800, 'gold') }
  }
  v.evSeen = Math.max(v.evSeen, last);
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#dz-banner'); if (!b) return;
  b.className = 'dz-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SFIDA TERMINATA · MOSSE DI DANZA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(name(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${danceDetail(x)}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

export const __danceArt = { makeGeo, makeDancer, movePose, applyPose, face, moodPose, groovePose, idlePose, POSES, MOODS, POSE0 };
