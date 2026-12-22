// Star Party · Ippodromo delle Stelle
// Minigioco di fortuna: scommesse sui cavalli. Tutti partono con 100 gettoni e ci sono 5 corse.
// Prima di ogni corsa hai 15 secondi per scegliere in segreto il cavallo (6 in gara, ognuno con la sua
// quota), il tipo di puntata (VINCENTE = deve arrivare 1°, paga la quota piena; PIAZZATO = basta arrivare
// 1° o 2°, paga una quota più bassa) e quanti gettoni puntare. Poi le puntate vengono svelate e parte
// la corsa in 3D. L'ordine d'arrivo è estratto a sorte con le probabilità delle quote (il favorito vince
// più spesso, ma non sempre). L'ultima corsa è il GRAN PREMIO con le vincite maggiorate del 50%.
// Chi resta a 0 gettoni riceve il Gettone della fortuna (10 gettoni) prima della corsa dopo.
// Vince chi ha più gettoni alla fine. Turni come Il Quiz delle Sedie: azioni Firestore horsesBet
// (chiunque, in segreto) e horsesAdvance (intro, chiusura puntate, corsa, pagamenti, fine).
// Nessuna regola Firebase nuova.

export const HORSES_MS = 600000;
export const HORSES_RACES = 5;
export const HORSES_START = 100;
export const HORSES_MIN = 10;
export const HORSES_FIELD = 6;
export const HORSES_FINAL = 1.5;
const INTRO_MS = 8000, BET_MS = 15000, CPU_GRACE = 1100, GATE_MS = 3200, RUN_MS = 16500, TAIL_MS = 2600, PAY_MS = 6500, RECAP_MS = 7500, LUCKY = 10;
const check = (x, m) => { if (!x) throw Error(m) };

// La scuderia: 10 cavalli, 6 scendono in pista a ogni corsa.
// Ogni cavallo ha la sua razza: mantello (pat: 0 tinta unita, 1 pomellato, 2 pezzato, 3 appaloosa, 4 falbo con riga
// sul dorso, 5 roano), calzini bianchi (sock = altezza), lista bianca sul muso e proporzioni (lunghezza, altezza, larghezza).
export const STABLE = [
  { n: 'Fulmine', breed: 'Purosangue inglese', coat: '#6a3a1c', dark: '#16100c', light: '#8a5430', mane: '#120c08', pat: 0, sock: 0, blaze: 0, sc: [1.04, 1.04, .94], silk: '#ffd23a', silk2: '#22223a', trait: 'Scatta come un lampo' },
  { n: 'Cometa', breed: 'Andaluso grigio pomellato', coat: '#a4a29e', dark: '#4a4a4e', light: '#d8d6d2', mane: '#e8e6e0', c2: '#e6e4e0', pat: 1, sock: 0, blaze: 0, sc: [.98, 1, 1.04], silk: '#4fb8ff', silk2: '#ffffff', trait: 'Elegante e costante' },
  { n: 'Biscotto', breed: 'Quarter Horse palomino', coat: '#c99a4a', dark: '#8a6430', light: '#e8c47a', mane: '#f6ecd0', pat: 0, sock: .13, blaze: 1, sc: [.97, .96, 1.08], silk: '#ff7a2e', silk2: '#fff0b8', trait: 'Goloso di carote' },
  { n: 'Tempesta', breed: 'Frisone', coat: '#141416', dark: '#0a0a0c', light: '#2a2a30', mane: '#060608', pat: 0, sock: 0, blaze: 0, sc: [1.02, 1.06, 1.12], silk: '#8a4dff', silk2: '#ffd23a', trait: 'Imprevedibile' },
  { n: 'Zenzero', breed: 'Arabo sauro', coat: '#a4501f', dark: '#6a3012', light: '#c8703a', mane: '#d88a4a', pat: 0, sock: .16, blaze: 1, sc: [.94, .95, .92], silk: '#ff4d6d', silk2: '#ffffff', trait: 'Rimonta nel finale' },
  { n: 'Saetta', breed: 'Mustang falbo', coat: '#b08a5a', dark: '#2a1c12', light: '#d0b080', mane: '#1e140c', c2: '#2a1c12', pat: 4, sock: 0, blaze: 0, sc: [.96, .97, 1], silk: '#2fcf74', silk2: '#0d3a22', trait: 'Ama le curve' },
  { n: 'Mirtillo', breed: 'Pony roano blu', coat: '#50525c', dark: '#1e1e24', light: '#7a7e8a', mane: '#141418', c2: '#b4b8c4', pat: 5, sock: 0, blaze: 0, sc: [.86, .84, 1.06], silk: '#3a5bff', silk2: '#ff9ad5', trait: 'Piccolo ma tenace' },
  { n: 'Polvere di Stelle', breed: 'Appaloosa', coat: '#7a5232', dark: '#3a2618', light: '#a07850', mane: '#2a1c12', c2: '#f4f0e8', pat: 3, sock: .1, blaze: 0, sc: [1, 1, 1], silk: '#ff9ad5', silk2: '#7a2bff', trait: 'Porta fortuna' },
  { n: 'Brontolo', breed: 'Clydesdale', coat: '#7a4422', dark: '#2a180c', light: '#9a6038', mane: '#1a100a', pat: 0, sock: .2, blaze: 1, sc: [1.08, 1.12, 1.2], silk: '#b07a40', silk2: '#ffd23a', trait: 'Lento a partire' },
  { n: 'Nuvola', breed: 'Paint pezzato', coat: '#6a4024', dark: '#3a2414', light: '#8a5a38', mane: '#f0ece4', c2: '#f6f3ee', pat: 2, sock: .12, blaze: 1, sc: [.99, 1, 1.02], silk: '#f4f4f8', silk2: '#ff4d6d', trait: 'Sogna ad occhi aperti' }
];
const NICE = [1.5, 1.8, 2, 2.2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10, 12, 15, 20];
const nice = q => NICE.reduce((b, x) => Math.abs(x - q) < Math.abs(b - q) ? x : b, NICE[0]);
export const horsesPlaceQuote = q => Math.max(1.2, Math.round((1 + (q - 1) * .4) * 10) / 10);

function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
export const horsesRng = rng;
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { let j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

// Partenti della corsa: forza casuale -> probabilità -> quota "tonda" mostrata sul tabellone.
function makeField(rnd) {
  let pick = shuffle(STABLE.map((_, i) => i), rnd).slice(0, HORSES_FIELD);
  let s = pick.map(() => .35 + Math.pow(rnd(), 1.6) * 2.6), sum = s.reduce((a, b) => a + b, 0);
  return pick.map((h, i) => { let p = s[i] / sum, q = nice(Math.min(20, Math.max(1.5, 1.02 / p))); return { h, p: Math.round(p * 1e4) / 1e4, q, qp: horsesPlaceQuote(q) } });
}
export const horsesMult = d => d.race >= HORSES_RACES ? HORSES_FINAL : 1;
export function horsesQuote(d, i, kind) { let f = d.field[i]; return f ? (kind === 'place' ? f.qp : f.q) * horsesMult(d) : 0 }
export const horsesActive = d => d.ids;
const minBet = c => Math.min(c, HORSES_MIN);

export function horsesStart(r, now) {
  let n = r.order.length;
  check(n >= 2 && n <= 8, 'Ippodromo delle Stelle richiede 2–8 giocatori.');
  let m = r.mini, rnd = rng((m.seed ^ 0x51ed270b) >>> 0);
  m.stage = 'horsesPlay'; m.startsAt = now; m.deadline = now + HORSES_MS; m.parallelInputs = false;
  m.horsesKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  let ids = r.order.slice();
  m.horses = {
    ids, chips: Object.fromEntries(ids.map(id => [id, HORSES_START])), prev: null, wins: Object.fromEntries(ids.map(id => [id, 0])), best: Object.fromEntries(ids.map(id => [id, 0])),
    race: 1, field: makeField(rnd), bets: {}, order: null, fin: null, rs: 0, gain: null, lucky: [],
    phase: 'intro', at: now, until: now + INTRO_MS, serial: 1, rows: null, history: []
  };
}

export function horsesRows(r, d) {
  return d.ids.map((id, i) => ({ id, i, score: d.chips[id], wins: d.wins[id] || 0, best: d.best[id] || 0 }))
    .sort((a, b) => b.score - a.score || b.wins - a.wins || b.best - a.best || a.i - b.i)
    .map((v, i) => ({ id: v.id, place: i + 1, score: v.score, wins: v.wins, best: v.best }));
}
function finish(r, d, now) { d.rows = horsesRows(r, d); d.phase = 'recap'; d.at = now; d.until = now + RECAP_MS; d.serial++ }

// CPU: puntano soprattutto sui favoriti, a volte sul colpo grosso; all'ultima corsa chi è indietro rischia tutto.
export function horsesCpuBet(d, id, rnd = Math.random) {
  let c = d.chips[id]; if (c <= 0) return null;
  let lead = Math.max(...d.ids.map(x => d.chips[x])), last = d.race >= HORSES_RACES, behind = lead - c;
  let w = d.field.map(f => rnd() < .25 ? 1 / f.q + .08 : f.p * f.p * 6 + .02), t = rnd() * w.reduce((a, b) => a + b, 0), horse = 0;
  for (; horse < w.length - 1; horse++) { t -= w[horse]; if (t <= 0) break }
  let kind = rnd() < (d.field[horse].q >= 6 ? .45 : .25) ? 'place' : 'win';
  let share = last && behind > 0 ? .6 + rnd() * .4 : .12 + rnd() * .33;
  if (last && behind > 0 && rnd() < .5) kind = 'win';
  let amt = Math.max(minBet(c), Math.min(c, Math.round(c * share / 5) * 5));
  return { horse, kind, amt, cpu: true };
}
// Chi non punta in tempo: puntata minima sul favorito.
function autoBet(d, id) { let fav = d.field.reduce((b, f, i) => f.q < d.field[b].q ? i : b, 0); return { horse: fav, kind: 'win', amt: minBet(d.chips[id]), auto: true } }

export function horsesDue(r, now) {
  let m = r.mini, d = m?.horses;
  if (!d) return false;
  if (d.phase !== 'recap' && now >= m.deadline) return true;
  if (d.phase === 'bet' && now >= d.at + CPU_GRACE && d.ids.every(id => r.players[id]?.cpu || d.chips[id] <= 0 || d.bets[id])) return true;
  return now >= d.until;
}

// Estrazione dell'ordine d'arrivo con le probabilità vere, poi tempi d'arrivo (con eventuale fotofinish).
function runRace(r, d, now, rnd) {
  for (let id of d.ids) {
    if (d.chips[id] <= 0) { delete d.bets[id]; continue }
    if (!d.bets[id]) d.bets[id] = r.players[id]?.cpu ? horsesCpuBet(d, id, rnd) : autoBet(d, id);
    let b = d.bets[id]; b.amt = Math.max(minBet(d.chips[id]), Math.min(d.chips[id], b.amt | 0));
  }
  let left = d.field.map((f, i) => i), order = [];
  while (left.length) { let sum = left.reduce((a, i) => a + d.field[i].p, 0), t = rnd() * sum, k = 0; for (; k < left.length - 1; k++) { t -= d.field[left[k]].p; if (t <= 0) break } order.push(left.splice(k, 1)[0]) }
  let fin = Array(d.field.length).fill(0), t = RUN_MS + Math.round((rnd() - .5) * 1200);
  order.forEach((h, k) => { if (k) t += k === 1 && rnd() < .35 ? 40 + Math.round(rnd() * 110) : 160 + Math.round(rnd() * 620); fin[h] = t });
  d.prev = { ...d.chips }; d.gain = {};
  for (let [id, b] of Object.entries(d.bets)) {
    let pos = order.indexOf(b.horse), ok = b.kind === 'place' ? pos <= 1 : pos === 0, ret = ok ? Math.round(b.amt * horsesQuote(d, b.horse, b.kind)) : 0;
    b.ok = ok; b.ret = ret; d.gain[id] = ret - b.amt; d.chips[id] = d.chips[id] - b.amt + ret;
    if (ok) { d.wins[id] = (d.wins[id] || 0) + 1; d.best[id] = Math.max(d.best[id] || 0, ret - b.amt) }
  }
  d.order = order; d.fin = fin; d.rs = Math.floor(rnd() * 2 ** 31);
  d.history.push({ race: d.race, h: d.field[order[0]].h, q: d.field[order[0]].q });
  d.phase = 'race'; d.at = now; d.until = now + GATE_MS + Math.max(...fin) + TAIL_MS; d.serial++;
}
function nextRace(r, d, now, rnd) {
  d.race++; d.field = makeField(rnd); d.bets = {}; d.order = null; d.fin = null; d.gain = null; d.prev = null;
  d.lucky = d.ids.filter(id => d.chips[id] <= 0); d.lucky.forEach(id => d.chips[id] += LUCKY);
  d.phase = 'bet'; d.at = now; d.until = now + BET_MS; d.serial++;
}

export function horsesAct(r, actor, action, now, seed) {
  let m = r.mini, d = m?.horses, rnd = rng((seed ^ (d?.serial || 0) * 0x9e3779b1) >>> 0);
  check(r.phase === 'mini' && m?.type === 'horses' && m.stage === 'horsesPlay' && d && action.key === m.horsesKey && action.serial === d.serial, 'La corsa è cambiata.');
  if (action.type === 'horsesAdvance') {
    check(horsesDue(r, now), 'Attendi.');
    if (d.phase === 'recap') { m.results = (d.rows || horsesRows(r, d)).map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000; return }
    if (now >= m.deadline) { finish(r, d, now); return }
    if (d.phase === 'intro') { d.phase = 'bet'; d.at = now; d.until = now + BET_MS; d.serial++; return }
    if (d.phase === 'bet') { runRace(r, d, now, rnd); return }
    if (d.phase === 'race') { d.phase = 'pay'; d.at = now; d.until = now + PAY_MS; d.serial++; return }
    if (d.phase === 'pay') { d.race >= HORSES_RACES ? finish(r, d, now) : nextRace(r, d, now, rnd); return }
    throw Error('Fase non valida.');
  }
  if (action.type === 'horsesBet') {
    check(d.phase === 'bet' && now <= d.until + 800, 'Le puntate sono chiuse.');
    check(d.ids.includes(actor) && !r.players[actor]?.cpu && d.chips[actor] > 0, 'Non puoi puntare.');
    let h = action.horse, kind = action.kind, amt = action.amt, c = d.chips[actor];
    check(Number.isInteger(h) && h >= 0 && h < d.field.length && (kind === 'win' || kind === 'place'), 'Puntata non valida.');
    check(Number.isInteger(amt) && amt >= minBet(c) && amt <= c, 'Importo non valido.');
    d.bets[actor] = { horse: h, kind, amt }; return;
  }
  throw Error('Azione non valida.');
}
export function horsesDetail(v) {
  return '🪙 ' + v.score + ' gettoni · ' + (v.wins === 1 ? '1 puntata vinta' : (v.wins || 0) + ' puntate vinte');
}
export const __horsesTest = { makeField, runRace, nextRace, horsesRows };

// ---------------------------------------------------------------------------------------------
// Pista: rettilineo di fronte (con la tribuna e il traguardo), due curve e rettilineo opposto (con le
// gabbie di partenza). La corsa parte dalle gabbie, fa la prima curva e finisce sul rettilineo di fronte.
// ---------------------------------------------------------------------------------------------
const S2 = 35, RC = 26, HW = 7, X0 = 20, XF = 25;
const LA = X0 + S2, LT = Math.PI * RC, LH = S2 + XF, RACE_LEN = LA + LT + LH, LOOP = 4 * S2 + 2 * LT;
export const HORSES_TRACK = { S2, RC, HW, X0, XF, RACE_LEN };
const laneOff = i => -5 + i * 2;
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
// Andatura di ogni cavallo: uguale su tutti i dispositivi (dal seme della corsa) e con l'arrivo già deciso.
// Alcuni partono forte e calano, altri rimontano nel finale: i sorpassi sono veri fino al traguardo.
const CURVE_N = 160, TAU_MS = 1700;
function raceCurves(d) {
  return d.field.map((f, i) => {
    let R = rng((d.rs ^ Math.imul(i + 1, 0x2f6b3a1d)) >>> 0), style = (R() - .5) * .5, a1 = (R() - .5) * .22, p1 = R() * 6.28, a2 = (R() - .5) * .12, p2 = R() * 6.28;
    let w = u => (.22 + .78 * Math.min(1, u / .09) ** .8) * (1 + style * Math.cos(Math.PI * u) + a1 * Math.sin(2 * Math.PI * u + p1) + a2 * Math.sin(4 * Math.PI * u + p2));
    let cum = new Float32Array(CURVE_N + 1), acc = 0, prev = w(0);
    for (let k = 1; k <= CURVE_N; k++) { let cur = w(k / CURVE_N); acc += (prev + cur) / 2; cum[k] = acc; prev = cur }
    for (let k = 1; k <= CURVE_N; k++) cum[k] /= acc;
    let T = d.fin[i], vEnd = RACE_LEN * w(1) / (acc / CURVE_N) / T;
    return { T, cum, vEnd };
  });
}
function distAt(c, t) {
  if (t <= 0) return 0;
  if (t >= c.T) return RACE_LEN + c.vEnd * TAU_MS * (1 - Math.exp(-(t - c.T) / TAU_MS));
  let x = t / c.T * CURVE_N, k = Math.floor(x), f = x - k;
  return RACE_LEN * (c.cum[k] + (c.cum[Math.min(CURVE_N, k + 1)] - c.cum[k]) * f);
}

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtQ = q => (Math.round(q * 10) / 10).toString().replace('.', ',');
const sgn = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x);
const KIND = { win: { icon: '🥇', name: 'Vincente', hint: 'deve arrivare 1°' }, place: { icon: '🥈', name: 'Piazzato', hint: 'basta 1° o 2°' } };

const css = `
.hr{max-width:1560px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.hr-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.hr-head h1{margin:2px 0 0;font-size:clamp(1.6rem,3.8vw,2.9rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffe9a6 45%,#e8a73a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #1c3a1e)}
.hr-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.hr-head p b{color:#ffe07a}
.hr-main{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(310px,1fr);gap:12px;align-items:stretch}
.hr-stage{position:relative;height:clamp(400px,calc(100svh - 150px),860px);border-radius:24px;overflow:hidden;background:linear-gradient(#8fd0ff,#d9f0ff 55%,#5e9a3e 56%);border:3px solid #f2d48a;box-shadow:0 0 0 5px #1d3a22,0 18px 60px #0009;user-select:none;-webkit-user-select:none;isolation:isolate}
.hr-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.hr-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.hr-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform;transition:opacity .25s}
.hr-tag .hr-n{display:grid;place-items:center;min-width:26px;height:26px;padding:0 6px;border-radius:9px;font-weight:1000;font-size:.9rem;color:var(--ink2,#000);background:var(--ink,#fff);border:2px solid #fff;box-shadow:0 3px 8px #0007}
.hr-tag .hr-ppl{display:flex;gap:1px}
.hr-tag.mine .hr-n{box-shadow:0 0 0 3px #ffe07a,0 0 18px #ffe07a}
.hr-pic{position:relative;width:26px;height:26px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:2px solid var(--ink,#fff);box-shadow:0 2px 6px #0007;display:inline-grid;place-items:center;font-size:.85rem;flex:none}
.hr-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:#ffffffd9}
.hr-top{position:absolute;z-index:4;top:10px;left:10px;right:10px;display:flex;gap:8px;pointer-events:none;justify-content:space-between;align-items:flex-start}
.hr-chips{display:flex;gap:8px}
.hr-chip{display:grid;place-items:center;min-width:64px;padding:5px 11px;border-radius:14px;background:#10241ab8;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid #ffffff4d}
.hr-chip b{font-size:1.25rem;line-height:1;color:#ffe07a;font-variant-numeric:tabular-nums}
.hr-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.hr-chip.gp{background:linear-gradient(180deg,#ffd76acc,#c8861ecc);color:#3a2200}.hr-chip.gp b{color:#fff}
.hr-banner{position:absolute;left:50%;top:clamp(80px,20%,170px);transform:translate(-50%,-50%);z-index:7;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.7rem);max-width:92%;background:linear-gradient(180deg,#fffef0,#ffe98a);color:#3a2a06;box-shadow:0 10px 30px #0008;animation:hr-in .35s cubic-bezier(.2,1.5,.4,1)}
.hr-banner small{display:block;font-size:.56em;font-weight:800;opacity:.85;margin-top:2px}
.hr-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}.hr-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff8a6a);color:#4a0a0a}
.hr-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px #ffc83cb3,0 10px 30px #0008}
.hr-banner.big{font-size:clamp(2.2rem,7vw,4.6rem);padding:6px 30px}
@keyframes hr-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.hr-intro{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);z-index:6;width:min(660px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#173a22f2,#0b1f12f2);border:3px solid #f2d48a;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:hr-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes hr-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.hr-intro small{letter-spacing:.2em;font-weight:900;color:#ffe07a;font-size:.62rem}
.hr-intro h2{margin:2px 0;font-size:clamp(1.3rem,4.6vw,2.2rem);font-weight:1000;text-shadow:0 3px 0 #0b1f12}
.hr-intro p{margin:6px 0;font-size:.86rem;line-height:1.35}.hr-intro b{color:#ffe07a}
.hr-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:3;font-weight:800;background:#1d3a22}
.hr-live{position:absolute;z-index:4;left:10px;bottom:10px;display:none;flex-direction:column;gap:3px;pointer-events:none}
.hr-live.show{display:flex}
.hr-live div{display:flex;align-items:center;gap:6px;padding:2px 9px 2px 3px;border-radius:999px;background:#0b1f12c8;backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);font-weight:900;font-size:.72rem;border:1px solid #ffffff30;transition:transform .3s}
.hr-live div.mine{border-color:#ffe07a;box-shadow:0 0 10px #ffe07a88}
.hr-live i{font-style:normal;min-width:20px;text-align:center;opacity:.8}
.hr-live u{text-decoration:none;display:grid;place-items:center;width:20px;height:20px;border-radius:6px;background:var(--ink);color:var(--ink2);font-size:.7rem}
.hr-panel{display:flex;flex-direction:column;gap:9px;min-width:0;padding:12px;border-radius:24px;background:linear-gradient(180deg,#173a22,#0b1f12);border:3px solid #f2d48a;box-shadow:0 0 0 5px #1d3a22,inset 0 0 40px #f2d48a22,0 18px 60px #0009}
.hr-ph{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:16px;background:#06120ab3;border:2px solid #ffffff2a}
.hr-ph div{flex:1;min-width:0}.hr-ph b{display:block;font-size:1rem;line-height:1.15}.hr-ph small{display:block;font-size:.76rem;opacity:.85;margin-top:2px}
.hr-ph.hot{border-color:#ffe07a;background:linear-gradient(90deg,#5a3a00cc,#06120ab3)}
.hr-time{flex:none;font:900 1.35rem ui-monospace,Menlo,monospace;color:#ffe07a;min-width:34px;text-align:right}
.hr-bar{height:5px;border-radius:9px;background:#ffffff1f;overflow:hidden;margin-top:-4px}.hr-bar i{display:block;height:100%;width:var(--k,0%);background:linear-gradient(90deg,#ff6a5a,#ffe07a,#7dff9a)}
.hr-body{display:flex;flex-direction:column;gap:8px;min-height:0}
.hr-kind{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.hr-kind button,.hr-amt button{font:inherit;color:#fff;border-radius:14px;border:2px solid #ffffff40;background:#ffffff12;font-weight:1000;cursor:pointer;padding:6px 8px;line-height:1.1;box-shadow:none;min-height:0}
.hr-kind button small{display:block;font-size:.62rem;font-weight:800;opacity:.8}
.hr-kind button.on{background:linear-gradient(180deg,#fff3b0,#ffc83a);color:#3a2400;border-color:#fff}
.hr-field{display:grid;grid-template-columns:1fr 1fr;gap:6px}
button.hr-h{position:relative;display:grid;grid-template-columns:auto 1fr auto;grid-template-rows:auto auto;column-gap:7px;align-items:center;text-align:left;padding:6px 8px 6px 6px;border-radius:14px;border:2px solid #ffffff30;background:linear-gradient(135deg,#ffffff18,#ffffff06);color:#fff;font:inherit;cursor:pointer;min-height:0;box-shadow:none}
button.hr-h:hover:not(:disabled){transform:translateY(-2px);border-color:#ffffff80}
button.hr-h .hr-silk{grid-row:1/3;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font-weight:1000;font-size:1.05rem;color:var(--ink2);background:linear-gradient(135deg,var(--ink) 0 55%,var(--ink2) 55% 62%,var(--ink) 62%);border:2px solid #fff;box-shadow:0 2px 6px #0006}
button.hr-h b{font-size:.84rem;line-height:1.05;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button.hr-h small{grid-column:2;font-size:.62rem;opacity:.78;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button.hr-h em{grid-row:1/3;grid-column:3;font-style:normal;font-weight:1000;font-size:1.05rem;color:#ffe07a;text-align:right;line-height:1}
button.hr-h em small{display:block;font-size:.56rem;color:#fff;opacity:.7;font-weight:800;letter-spacing:.05em}
button.hr-h.on{border-color:#ffe07a;background:linear-gradient(135deg,#ffe07a40,#ffffff10);box-shadow:0 0 0 2px #ffe07a,0 0 18px #ffe07a66}
button.hr-h.fav:before{content:'FAVORITO';position:absolute;top:-7px;right:8px;padding:1px 6px;border-radius:999px;background:#7dff9a;color:#0c3d1a;font-size:.5rem;font-weight:1000;letter-spacing:.08em}
button.hr-h.long:before{content:'SORPRESA';position:absolute;top:-7px;right:8px;padding:1px 6px;border-radius:999px;background:#ff9ad5;color:#4a0a3a;font-size:.5rem;font-weight:1000;letter-spacing:.08em}
.hr-amt{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}
.hr-amt button{padding:8px 2px;font-size:.84rem}.hr-amt button.on{background:linear-gradient(180deg,#fff3b0,#ffc83a);color:#3a2400;border-color:#fff}
.hr-amt button:disabled{opacity:.35;cursor:default}
button.hr-go{font:inherit;font-weight:1000;font-size:1.05rem;padding:11px 10px;border-radius:16px;border:2px solid #fff;cursor:pointer;color:#0c3d1a;background:linear-gradient(180deg,#d8ffd8,#5fe07f);box-shadow:0 4px 0 #1f7a3a,0 8px 18px #0006;min-height:0}
button.hr-go small{display:block;font-size:.7rem;font-weight:800;opacity:.85}
button.hr-go:disabled{filter:grayscale(.8) brightness(.7);cursor:default}
button.hr-go.done{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 4px 0 #9a6a10,0 8px 18px #0006}
.hr-note{margin:0;font-size:.74rem;opacity:.85;text-align:center;line-height:1.3}
.hr-note b{color:#ffe07a}
.hr-list{display:grid;gap:4px}
.hr-row{display:flex;align-items:center;gap:7px;padding:3px 9px 3px 3px;border-radius:999px;background:#ffffff10;border:2px solid var(--ink,#ffffff30);font-weight:900;font-size:.78rem}
.hr-row .hr-rn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hr-row .hr-bet{font-size:.66rem;opacity:.85;white-space:nowrap}
.hr-row b{min-width:44px;text-align:right;color:#ffe07a;font-variant-numeric:tabular-nums}
.hr-row .hr-d{min-width:46px;text-align:right;font-variant-numeric:tabular-nums}.hr-row .hr-d.up{color:#7dff9a}.hr-row .hr-d.dn{color:#ff8a7a}
.hr-row.me{background:#ffffff2a}
.hr-sub{margin:2px 0 0;font-size:.62rem;letter-spacing:.16em;font-weight:900;opacity:.7}
.hr-silk.sm{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-weight:1000;font-size:.8rem;color:var(--ink2);background:var(--ink);border:2px solid #fff;flex:none}
.hr-podium{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.hr-podium div{display:grid;justify-items:center;gap:2px;padding:6px 4px;border-radius:14px;background:#ffffff12;font-size:.7rem;font-weight:900;text-align:center}
.hr-podium div:first-child{background:linear-gradient(180deg,#ffe07a55,#ffffff12)}
.hr-podium .hr-silk{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;font-weight:1000;color:var(--ink2);background:var(--ink);border:2px solid #fff}
@media (max-width:900px){.hr-main{grid-template-columns:1fr}.hr-stage{height:clamp(250px,min(70vw,46svh),520px)}.hr-head p{display:none}.hr-panel{padding:9px}}
@media (max-width:900px) and (orientation:landscape) and (max-height:520px){.hr-main{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}.hr-stage{height:calc(100svh - 24px)}.hr-head{display:none}.hr-panel{max-height:calc(100svh - 24px);overflow:auto}.hr-live{display:none!important}}
@media (max-width:520px){.hr-field{gap:5px}button.hr-h{padding:5px 6px 5px 5px}button.hr-h .hr-silk{width:30px;height:30px}button.hr-h b{font-size:.76rem}.hr-live{display:none!important}button.hr-h small{display:none}button.hr-h{min-height:44px}.hr-chip{min-width:54px;padding:4px 8px}.hr-chip b{font-size:1.05rem}}
`;

export function horsesDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearTimeout(v.botT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
const pname = (v, id) => v.r.players[id]?.name || 'Concorrente';
function pic(v, id, cls = 'hr-pic') {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="${cls}" style="--ink:${v.ctx.color(id)}">${esc(ch?.icon || '★')}${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
const silkVars = h => `--ink:${STABLE[h].silk};--ink2:${STABLE[h].silk2}`;
const silk = (d, i, cls = 'hr-silk') => `<span class="${cls}" style="${silkVars(d.field[i].h)}">${i + 1}</span>`;
const hname = (d, i) => STABLE[d.field[i].h].n;

export function horsesView(r, ctx) {
  let m = r.mini, d = m.horses;
  if (!view || view.key !== m.horsesKey || !view.stage.isConnected) {
    horsesDispose();
    if (!document.getElementById('hr-style')) { let st = document.createElement('style'); st.id = 'hr-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="hr"><header class="hr-head"><div><small class="eyebrow">STAR PARTY · SCOMMESSE IN PISTA</small><h1>Ippodromo delle Stelle</h1><p>Punta sul cavallo giusto e fai crescere i tuoi <b>gettoni</b>: ${HORSES_RACES} corse, vince chi ne ha di più!</p></div></header>
<div class="hr-main"><div class="hr-stage" id="hr-stage"><div class="hr-labels" id="hr-labels"></div>
<div class="hr-top"><div class="hr-chips"><div class="hr-chip" id="hr-racechip"><b id="hr-race">1/${HORSES_RACES}</b><small>CORSA</small></div><div class="hr-chip"><b id="hr-mine">${HORSES_START}</b><small>🪙 GETTONI</small></div></div></div>
<div class="hr-banner" id="hr-banner"></div><div class="hr-live" id="hr-live"></div>
<div class="hr-intro" id="hr-intro"><small>STAR PARTY · ${d.ids.length} SCOMMETTITORI · ${HORSES_RACES} CORSE</small><h2>🏇 IPPODROMO DELLE STELLE</h2>
<p>Hai <b>${HORSES_START} gettoni</b>. Prima di ogni corsa scegli in segreto un cavallo e quanto puntare. <b>🥇 Vincente</b>: deve arrivare 1°, paga la quota piena. <b>🥈 Piazzato</b>: basta 1° o 2°, paga meno.</p>
<p>Il favorito vince più spesso, ma le sorprese pagano tanto! L'ultima corsa è il <b>GRAN PREMIO</b>: vincite ×${fmtQ(HORSES_FINAL)}. Vince chi ha più gettoni alla fine.</p></div>
<div class="hr-fallback" id="hr-fallback">La pista 3D non si è caricata su questo dispositivo: le scommesse funzionano lo stesso.</div></div>
<aside class="hr-panel" id="hr-panel"><div class="hr-ph" id="hr-ph"></div><div class="hr-bar"><i id="hr-bar"></i></div><div class="hr-body" id="hr-body"></div><div><p class="hr-sub">CLASSIFICA GETTONI</p><div class="hr-list" id="hr-board"></div></div></aside></div></section>`;
    let stage = ctx.app.querySelector('#hr-stage');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: innerWidth > innerHeight && innerWidth < 900 ? 'start' : 'nearest' }) });
    let v = view = { key: m.horsesKey, r, ctx, stage, panel: ctx.app.querySelector('#hr-panel'), body: ctx.app.querySelector('#hr-body'), listeners: [], sent: false, raf: 0, lastFrame: 0, tags: [], horses: [], w: 0, h: 0, bot: /hrbot/.test(location.hash), sel: { horse: -1, kind: 'win', amt: 25 }, bodyKey: '', boardKey: '', liveKey: '', fieldKey: '', bannerKey: '', said: {}, recapShown: false, cam: null, tmp: {}, order: [] };
    if (v.bot || /hrtest/.test(location.hash)) { window.__hrView = v; v.hud = () => hud(v) }
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    on(v.body, 'click', e => {
      let b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.kind) { v.sel.kind = b.dataset.kind; v.bodyKey = ''; sfx(v, 'select') }
      else if (b.dataset.h != null) { v.sel.horse = +b.dataset.h; v.bodyKey = ''; sfx(v, 'select') }
      else if (b.dataset.amt) { v.sel.amt = +b.dataset.amt; v.bodyKey = ''; sfx(v, 'select') }
      else if (b.classList.contains('hr-go')) placeBet(v);
      hud(v);
    });
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=3');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#hr-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Ippodromo 3D non disponibile', e); stage.querySelector('#hr-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) horsesDispose(); return }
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
const canBet = v => { let d = v.r.mini.horses, me = v.ctx.uid; return d.phase === 'bet' && !v.ctx.watch && d.ids.includes(me) && !v.r.players[me]?.cpu && d.chips[me] > 0 && v.ctx.now() < d.until };
function amounts(c) {
  // Importi fissi più "metà" e "tutto"; quelli che non hanno senso con pochi gettoni spariscono.
  let out = [10, 25, 50].filter(a => a < c).map(a => ({ k: String(a), a })), half = Math.floor(c / 2);
  if (half >= HORSES_MIN && !out.some(x => x.a === half)) out.push({ k: 'METÀ', a: half });
  out.push({ k: 'TUTTO', a: c });
  return out;
}
async function placeBet(v) {
  let d = v.r.mini.horses, me = v.ctx.uid, c = d.chips[me];
  if (!canBet(v) || v.sel.horse < 0 || v.sent) return;
  let amt = clamp(Math.round(v.sel.amt), Math.min(c, HORSES_MIN), c);
  v.sent = true; v.bodyKey = '';
  try { await v.ctx.send({ type: 'horsesBet', key: v.r.mini.horsesKey, serial: d.serial, horse: v.sel.horse, kind: v.sel.kind, amt }); sfx(v, 'cardSlide') }
  catch (e) { console.warn(e); banner(v, 'Puntata non accettata', String(e?.message || ''), 'bad', 1800) }
  finally { v.sent = false; v.bodyKey = ''; if (view === v) hud(v) }
}
function bot(v) {
  if (!v.bot || v.botT) return;
  let d = v.r.mini.horses, me = v.ctx.uid;
  if (canBet(v) && !d.bets[me] && !v.sent) v.botT = setTimeout(() => { v.botT = 0; let c = d.chips[me]; v.sel = { horse: Math.floor(Math.random() * d.field.length), kind: Math.random() < .3 ? 'place' : 'win', amt: Math.max(Math.min(c, HORSES_MIN), Math.round(c * (.2 + Math.random() * .4))) }; placeBet(v) }, 900);
}

// ---------------------------------------------------------------------------------------------
// Pannello
// ---------------------------------------------------------------------------------------------
function phaseInfo(v) {
  let d = v.r.mini.horses, me = v.ctx.uid, gp = d.race >= HORSES_RACES ? 'GRAN PREMIO · ' : '';
  if (d.phase === 'intro') return { t: '🏇 Benvenuti all\'ippodromo!', s: 'Tra poco si aprono le scommesse della prima corsa.' };
  if (d.phase === 'bet') return canBet(v) ? { t: (d.bets[me] ? '✅ ' : '🎟️ ') + gp + 'Corsa ' + d.race + ': fai la tua puntata!', s: d.bets[me] ? 'Puntata registrata: puoi ancora cambiarla.' : 'Scegli tipo, cavallo e gettoni, poi PUNTA.', hot: !d.bets[me] } : { t: '🎟️ ' + gp + 'Corsa ' + d.race + ': puntate aperte', s: 'Gli scommettitori scelgono in segreto…' };
  if (d.phase === 'race') return { t: '🏁 ' + gp + 'Corsa ' + d.race + ' in pista!', s: 'Le puntate sono chiuse. Forza!' };
  if (d.phase === 'pay') return { t: '💰 Pagamenti della corsa ' + d.race, s: d.race >= HORSES_RACES ? 'Era l\'ultima corsa!' : 'Tra poco la corsa ' + (d.race + 1) + '.' };
  return { t: '🏆 Fine delle corse', s: 'Classifica finale per gettoni.' };
}
function hud(v) {
  let { r, ctx } = v, d = r.mini.horses, me = ctx.uid, now = ctx.now();
  bot(v);
  let fk = d.race + ':' + d.field.map(f => f.h).join(',');
  if (fk !== v.fieldKey) { v.fieldKey = fk; v.sel.horse = -1; if (v.ready) dressField(v) }
  let st = v.stage;
  // Telefono in verticale: durante le puntate porta in vista lo sportello, poi torna sulla pista.
  if (v.scrollKey !== d.serial && innerWidth < 900 && innerHeight > innerWidth) {
    v.scrollKey = d.serial;
    if (d.phase === 'bet' && canBet(v)) requestAnimationFrame(() => v.panel.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    else if (d.phase === 'race') requestAnimationFrame(() => st.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }
  st.querySelector('#hr-race').textContent = d.race + '/' + HORSES_RACES;
  st.querySelector('#hr-racechip').classList.toggle('gp', d.race >= HORSES_RACES);
  st.querySelector('#hr-racechip small').textContent = d.race >= HORSES_RACES ? 'GRAN PREMIO' : 'CORSA';
  let shownChips = id => (d.phase === 'race' && d.prev ? d.prev[id] : d.chips[id]);
  st.querySelector('#hr-mine').textContent = d.ids.includes(me) ? shownChips(me) : '—';
  st.querySelector('#hr-intro').style.display = d.phase === 'intro' ? 'block' : 'none';
  let pi = phaseInfo(v), ph = v.panel.querySelector('#hr-ph'), phk = pi.t + pi.s;
  if (ph.dataset.k !== phk) { ph.dataset.k = phk; ph.className = 'hr-ph' + (pi.hot ? ' hot' : ''); ph.innerHTML = `<div><b>${esc(pi.t)}</b><small>${esc(pi.s)}</small></div><span class="hr-time" id="hr-time"></span>` }
  // Corpo del pannello.
  let mineBet = d.bets[me], key = [d.phase, d.serial, d.race, canBet(v), v.sel.horse, v.sel.kind, v.sel.amt, mineBet ? mineBet.horse + mineBet.kind + mineBet.amt : '', v.sent, d.chips[me]].join('|');
  if (key !== v.bodyKey) { v.bodyKey = key; v.body.innerHTML = bodyHtml(v) }
  // Classifica dei gettoni.
  let rows = d.ids.map((id, i) => ({ id, i, c: shownChips(id) })).sort((a, b) => b.c - a.c || a.i - b.i);
  let showBets = d.phase === 'race' || d.phase === 'pay', bk = rows.map(x => x.id + ':' + x.c).join(',') + '|' + showBets + '|' + d.serial;
  if (bk !== v.boardKey) {
    v.boardKey = bk;
    v.panel.querySelector('#hr-board').innerHTML = rows.map(x => {
      let b = d.bets[x.id], g = d.phase === 'pay' && d.gain ? d.gain[x.id] : null;
      let bet = showBets && b ? `<span class="hr-bet">${KIND[b.kind].icon} ${b.amt} su #${b.horse + 1}</span>` : d.phase === 'bet' && b && x.id !== me ? '<span class="hr-bet">✅ ha puntato</span>' : d.phase === 'bet' && b ? `<span class="hr-bet">${KIND[b.kind].icon} ${b.amt} su #${b.horse + 1}</span>` : '';
      return `<div class="hr-row${x.id === me ? ' me' : ''}" style="--ink:${ctx.color(x.id)}">${pic(v, x.id)}<span class="hr-rn">${esc(x.id === me ? 'Tu' : pname(v, x.id))}</span>${bet}${g != null ? `<span class="hr-d ${g > 0 ? 'up' : g < 0 ? 'dn' : ''}">${sgn(g)}</span>` : ''}<b>🪙${x.c}</b></div>`;
    }).join('');
  }
}
function bodyHtml(v) {
  let { r, ctx } = v, d = r.mini.horses, me = ctx.uid, mult = horsesMult(d);
  if (d.phase === 'bet' || d.phase === 'intro') {
    let c = d.chips[me] ?? 0, can = canBet(v) && d.phase === 'bet', mine = d.bets[me];
    if (mine && v.sel.horse < 0) v.sel = { horse: mine.horse, kind: mine.kind, amt: mine.amt };
    let fav = d.field.reduce((b, f, i) => f.q < d.field[b].q ? i : b, 0), long = d.field.reduce((b, f, i) => f.q > d.field[b].q ? i : b, 0);
    let kinds = `<div class="hr-kind">${['win', 'place'].map(k => `<button type="button" data-kind="${k}" class="${v.sel.kind === k ? 'on' : ''}" ${can ? '' : 'disabled'}>${KIND[k].icon} ${KIND[k].name.toUpperCase()}<small>${KIND[k].hint}</small></button>`).join('')}</div>`;
    let field = `<div class="hr-field">${d.field.map((f, i) => { let q = horsesQuote(d, i, v.sel.kind); return `<button type="button" class="hr-h${v.sel.horse === i ? ' on' : ''}${i === fav ? ' fav' : i === long ? ' long' : ''}" data-h="${i}" ${can ? '' : 'disabled'}>${silk(d, i)}<b>${esc(hname(d, i))}</b><small>${esc(STABLE[f.h].breed)}</small><em>×${fmtQ(q)}<small>${v.sel.kind === 'place' ? 'PIAZZ.' : 'VINC.'}</small></em></button>` }).join('')}</div>`;
    if (!can) return kinds + field + `<p class="hr-note">${d.phase === 'intro' ? 'Queste sono le quote della prima corsa: preparati!' : ctx.watch || !d.ids.includes(me) ? 'Stai guardando la corsa.' : mine ? `La tua puntata: <b>${mine.amt} 🪙 su #${mine.horse + 1} ${esc(hname(d, mine.horse))}</b> (${KIND[mine.kind].name}).` : 'Tempo scaduto: puntata automatica sul favorito.'}</p>`;
    let am = amounts(c);
    if (!am.some(x => x.a === v.sel.amt)) v.sel.amt = (am.find(x => x.a === 25) || am[0]).a;
    let amtH = `<div class="hr-amt" style="grid-template-columns:repeat(${am.length},1fr)">${am.map(x => `<button type="button" data-amt="${x.a}" class="${v.sel.amt === x.a ? 'on' : ''}" ${x.a > c ? 'disabled' : ''}>${x.k}${/\d/.test(x.k) ? '' : `<br><small>${x.a}</small>`}</button>`).join('')}</div>`;
    let h = v.sel.horse, win = h >= 0 ? Math.round(v.sel.amt * horsesQuote(d, h, v.sel.kind)) : 0;
    let same = mine && mine.horse === h && mine.kind === v.sel.kind && mine.amt === v.sel.amt;
    let go = `<button type="button" class="hr-go${same ? ' done' : ''}" ${h < 0 || v.sent ? 'disabled' : ''}>${h < 0 ? 'Scegli un cavallo' : same ? '✅ PUNTATA FATTA' : (mine ? 'CAMBIA: ' : 'PUNTA ') + v.sel.amt + ' 🪙 su #' + (h + 1)}<small>${h < 0 ? 'tocca uno dei 6 cavalli qui sopra' : 'se ' + (v.sel.kind === 'place' ? 'arriva 1° o 2°' : 'vince') + ' ricevi ' + win + ' 🪙' + (mult > 1 ? ' (Gran Premio ×' + fmtQ(mult) + ')' : '')}</small></button>`;
    return kinds + field + amtH + go + `<p class="hr-note">Hai <b>${c} 🪙</b>${d.lucky?.includes(me) ? ' (🍀 Gettone della fortuna!)' : ''}. La puntata è segreta finché non si chiudono le scommesse.</p>`;
  }
  if (d.phase === 'race') {
    let mine = d.bets[me];
    return `<p class="hr-sub">LE PUNTATE</p><div class="hr-list">${d.field.map((f, i) => { let who = Object.entries(d.bets).filter(([, b]) => b.horse === i); return `<div class="hr-row" style="--ink:${STABLE[f.h].silk}">${silk(d, i, 'hr-silk sm')}<span class="hr-rn">${esc(hname(d, i))} <small>×${fmtQ(f.q * mult)}</small></span><span class="hr-bet">${who.map(([id]) => pic(v, id)).join('')}</span></div>` }).join('')}</div>`
      + `<p class="hr-note">${mine ? `Tu: <b>${mine.amt} 🪙 su #${mine.horse + 1} ${esc(hname(d, mine.horse))}</b> · ${KIND[mine.kind].name} · vincita possibile <b>${Math.round(mine.amt * horsesQuote(d, mine.horse, mine.kind))} 🪙</b>` : 'Nessuna puntata per te in questa corsa.'}</p>`;
  }
  if (d.phase === 'pay' || d.phase === 'recap') {
    if (!d.order) return '';
    let mine = d.bets[me], g = d.gain?.[me];
    return `<p class="hr-sub">ORDINE D'ARRIVO · CORSA ${d.race}</p><div class="hr-podium">${d.order.slice(0, 3).map((i, k) => `<div>${['🥇', '🥈', '🥉'][k]}${silk(d, i)}<span>${esc(hname(d, i))}</span><small>×${fmtQ(d.field[i].q * mult)}</small></div>`).join('')}</div>`
      + `<p class="hr-note">${mine ? (mine.ok ? `🎉 Hai vinto <b>${mine.ret} 🪙</b> (${sgn(g)})!` : `😢 Puntata persa: ${sgn(g)} 🪙.`) : 'Nessuna puntata per te.'}</p>`;
  }
  return '';
}
function liveOrder(v) {
  let d = v.r.mini.horses, el = v.stage.querySelector('#hr-live');
  let show = d.phase === 'race' && v.order.length && v.ctx.now() >= d.at + GATE_MS - 200;
  el.classList.toggle('show', !!show);
  if (!show) return;
  let me = v.ctx.uid, mine = d.bets[me], k = v.order.join(',');
  if (k === v.liveKey) return; v.liveKey = k;
  el.innerHTML = v.order.map((i, p) => `<div class="${mine && mine.horse === i ? 'mine' : ''}"><i>${p + 1}°</i><u style="${silkVars(d.field[i].h)}">${i + 1}</u>${esc(hname(d, i))}</div>`).join('');
}
function banner(v, text, sub = '', kind = '', ms = 1700) {
  let el = v.stage.querySelector('#hr-banner'); clearTimeout(v.bannerT);
  el.className = 'hr-banner ' + kind; el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  v.bannerT = setTimeout(() => { el.style.display = 'none' }, ms);
}
function say(v, key, fn) { if (v.said[key]) return; v.said[key] = 1; fn() }
const sfx = (v, n) => { try { v.ctx.sfx?.(n) } catch { } };
function showConclusion(v) {
  let { r, ctx } = v, d = r.mini.horses, rows = d.rows || horsesRows(r, d), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">FINE DELLE CORSE · IPPODROMO DELLE STELLE</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(pname(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${esc(horsesDetail(x))}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); sfx(v, 'win');
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((d.until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

// ---------------------------------------------------------------------------------------------
// Scena 3D
// ---------------------------------------------------------------------------------------------
function prng(s) { return rng(s) }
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
function drawTote(v) {
  let t = v.tote; if (!t) return;
  let d = v.r.mini.horses, g = t.userData.canvas.getContext('2d'), w = t.userData.canvas.width, h = t.userData.canvas.height, mult = horsesMult(d);
  g.fillStyle = '#081a10'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2d48a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '900 46px system-ui,Arial'; g.fillStyle = '#ffe07a';
  g.fillText((d.race >= HORSES_RACES ? '★ GRAN PREMIO ★ VINCITE ×' + fmtQ(mult) : 'CORSA ' + d.race + ' DI ' + HORSES_RACES) + '   ·   QUOTE', w / 2, 44);
  let done = (d.phase === 'pay' || d.phase === 'recap') && d.order;
  d.field.forEach((f, i) => {
    let y = 100 + i * 54, s = STABLE[f.h], col = i < 3 ? 0 : 1, x = 40 + col * w / 2, row = i % 3;
    y = 110 + row * 70;
    g.fillStyle = s.silk; g.fillRect(x, y - 26, 52, 52); g.fillStyle = s.silk2; g.fillRect(x, y + 14, 52, 12);
    g.font = '900 40px system-ui,Arial'; g.fillStyle = s.silk2 === '#ffffff' || s.silk2 === '#fff0b8' ? '#222' : '#fff'; g.textAlign = 'center'; g.fillText(i + 1, x + 26, y - 2);
    g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = '800 34px system-ui,Arial'; g.fillText(s.n.toUpperCase().slice(0, 15), x + 68, y);
    g.textAlign = 'right'; g.fillStyle = '#7dff9a'; g.font = '900 38px ui-monospace,Menlo,monospace'; g.fillText('×' + fmtQ(f.q * mult), x + w / 2 - 80, y);
    if (done) { let p = d.order.indexOf(i); if (p < 3) { g.fillStyle = ['#ffd23a', '#e8e8f0', '#e0a060'][p]; g.font = '900 34px system-ui,Arial'; g.fillText(p + 1 + '°', x + w / 2 - 230, y) } }
  });
  t.needsUpdate = true;
}

function build(v, T) {
  let stage = v.stage;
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
  // Gabbie di partenza sul rettilineo opposto.
  let gate = v.gate = new T.Group(); gate.position.set(X0, 0, -RC); scene.add(gate);
  let gMat = M({ color: '#2f8f4e', roughness: .45, metalness: .3 }), gWhite = M({ color: '#f6f6f6', roughness: .4 }), gBar = M({ color: '#d9d9d9', metalness: .6, roughness: .3 });
  for (let k = 0; k <= HORSES_FIELD; k++) { let z = -(laneOff(0) - 1 + k * 2); add(new T.BoxGeometry(3, 1.1, .1), gWhite, 0, 1.15, z, gate); for (let x of [-1.45, 1.45]) add(new T.BoxGeometry(.14, 3, .14), gMat, x, 1.5, z, gate); add(new T.BoxGeometry(3.1, .16, .16), gMat, 0, 3.05, z, gate) }
  for (let x of [-1.45, 1.45]) add(new T.BoxGeometry(.22, .22, HORSES_FIELD * 2 + .8), gMat, x, 3.05, -(laneOff(0) - 1 + HORSES_FIELD), gate);
  for (let s of [-1, 1]) add(new T.BoxGeometry(.6, 3.8, .6), gMat, 0, 1.9, -(laneOff(0) - 1 + (s < 0 ? -.5 : HORSES_FIELD * 2 + .5)), gate);
  v.doors = [];
  for (let k = 0; k < HORSES_FIELD; k++) {
    let zc = -laneOff(k);
    for (let s of [-1, 1]) { let piv = new T.Group(); piv.position.set(-1.5, 0, zc + s * .95); gate.add(piv); for (let y of [.75, 1.25, 1.75]) add(new T.BoxGeometry(.07, .09, .92), gBar, 0, y, -s * .46, piv); add(new T.BoxGeometry(.08, 1.3, .07), gBar, 0, 1.25, -s * .9, piv); v.doors.push({ piv, s }) }
    for (let y of [.9, 1.5]) add(new T.BoxGeometry(.07, .09, 1.8), gBar, 1.5, y, zc, gate);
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
  // Cavalli (6 modelli ricolorati a ogni corsa).
  for (let i = 0; i < HORSES_FIELD; i++) v.horses.push(makeHorse(v, T, i));
  // Etichette sopra i cavalli.
  let labels = stage.querySelector('#hr-labels');
  v.tags = v.horses.map((h, i) => { let el = document.createElement('div'); el.className = 'hr-tag'; el.innerHTML = '<span class="hr-n"></span><span class="hr-ppl"></span>'; labels.append(el); return { el, n: el.querySelector('.hr-n'), ppl: el.querySelector('.hr-ppl'), key: '' } });
  // Polvere sollevata dagli zoccoli.
  v.dust = { list: [], mesh: new T.InstancedMesh(new T.SphereGeometry(.22, 6, 5), new T.MeshBasicMaterial({ color: '#c9a27a', transparent: true, opacity: .28, depthWrite: false }), 220) };
  v.dust.mesh.count = 0; v.dust.mesh.frustumCulled = false; scene.add(v.dust.mesh);
  v.dm = dm; v.col = col; v.o = {};
  dressField(v); drawTote(v);
  resize(v); v.ready = true;
  loadRealHorses(v, T).catch(e => console.warn('Ippodromo: cavalli 3D veri non caricati, restano quelli semplici', e));
  import('./three-assets.js?v=2').then(X => { if (view === v) decorate(v, T, X) }).catch(e => console.warn('Ippodromo: dettagli 3D non caricati', e));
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
  return { root, body, anat, neck, head, tail, legs, jock, torso, arms, reins, mats: { coat, dark, mane, silkA, silkB, cloth, shirt }, ph: i * 1.3, s: 0, speed: 0, lane: laneOff(i), x: 0, z: 0, yaw: 0, idle: Math.random() * 6 };
}
// Colori e numeri dei 6 partenti della corsa attuale.
function dressField(v) {
  let T = v.T, d = v.r.mini.horses; if (!T) return;
  v.horses.forEach((h, i) => {
    let f = d.field[i]; if (!f) { h.root.visible = false; return }
    let s = STABLE[f.h]; h.root.visible = true;
    h.mats.coat.color.set(s.coat); h.mats.dark.color.set(s.coat).multiplyScalar(.45); h.mats.mane.color.set(s.mane); h.mats.silkA.color.set(s.silk); h.mats.silkB.color.set(s.silk2);
    h.mats.cloth.map?.dispose(); h.mats.cloth.map = clothTex(T, i + 1, s.silk, s.silk2); h.mats.cloth.needsUpdate = true;
    h.mats.shirt.map?.dispose(); h.mats.shirt.map = silkTex(T, i, s.silk, s.silk2); h.mats.shirt.needsUpdate = true;
    if (h.real) dressReal(v, h, s);
  });
  drawTote(v);
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height);
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, d = r.mini.horses, ctx = v.ctx, now = ctx.now(), me = ctx.uid;
  // Timer del pannello.
  let left = Math.max(0, d.until - now), tEl = v.panel.querySelector('#hr-time'), bar = v.panel.querySelector('#hr-bar');
  if (tEl) tEl.textContent = d.phase === 'bet' ? Math.ceil(left / 1000) : '';
  if (bar) bar.style.setProperty('--k', (d.phase === 'bet' ? clamp(left / BET_MS, 0, 1) * 100 : 0) + '%');
  if (d.phase === 'bet' && canBet(v) !== v.lastCan) { v.lastCan = canBet(v); v.bodyKey = ''; hud(v) }
  if (d.phase === 'bet' && left < 3500 && left > 0 && canBet(v) && !d.bets[me]) say(v, 'hurry' + d.serial, () => { banner(v, '⏳ Ultimi secondi per puntare!', '', 'bad', 1600); sfx(v, 'warning') });
  // Ordine in corsa.
  let tRace = d.phase === 'race' ? now - d.at - GATE_MS : d.phase === 'pay' || d.phase === 'recap' ? 1e9 : -1;
  if (d.fin && (!v.curves || v.curvesKey !== d.serial + ':' + d.rs)) { v.curvesKey = d.serial + ':' + d.rs; v.curves = raceCurves(d) }
  if (!d.fin) v.curves = null;
  let dist = d.field.map((_, i) => v.curves && d.phase !== 'bet' && d.phase !== 'intro' ? (d.phase === 'race' ? distAt(v.curves[i], tRace) : distAt(v.curves[i], (d.phase === 'pay' ? now - d.at : 0) + Math.max(...d.fin) + TAIL_MS)) : 0);
  if (d.phase === 'race' || d.phase === 'pay' || d.phase === 'recap') {
    let ord = d.field.map((_, i) => i).sort((a, b) => { let fa = tRace >= d.fin[a], fb = tRace >= d.fin[b]; return fa && fb ? d.fin[a] - d.fin[b] : fa ? -1 : fb ? 1 : dist[b] - dist[a] });
    v.order = ord;
  } else v.order = [];
  liveOrder(v);
  commentary(v, d, now, tRace, dist);
  if (d.phase === 'recap' && now >= d.at && !v.recapShown) { v.recapShown = true; showConclusion(v) }
  if (!v.ready) return;
  if (v.toteKey !== d.phase + d.serial) { v.toteKey = d.phase + d.serial; drawTote(v) }
  // Cavalli.
  let o = v.o, t = performance.now() / 1000;
  v.horses.forEach((h, i) => {
    if (!d.field[i]) return;
    let s = dist[i], prevS = h.s; h.s = s;
    let sp = d.phase === 'race' && tRace > 0 ? clamp((s - prevS) / Math.max(dt, 1e-3), 0, 25) : d.phase === 'pay' ? clamp((s - prevS) / Math.max(dt, 1e-3), 0, 25) : 0;
    if (Math.abs(s - prevS) > 30) sp = 0;
    h.speed = lerp(h.speed, sp, Math.min(1, dt * 6));
    centerAt(s, o);
    // In corsa i cavalli si stringono un po' verso lo steccato interno.
    let k = clamp(s / 40, 0, 1), off = lerp(h.lane, h.lane * .78 - .8, k);
    h.root.position.set(o.x + o.ox * off, 0, o.z + o.oz * off);
    h.root.rotation.y = Math.atan2(-o.dz, o.dx);
    animateHorse(h, dt, t);
    if (h.real) animateReal(v, h, dt);
    if (h.speed > 6 && v.dust && Math.random() < dt * 22) dust(v, h.root.position.x, h.root.position.z, o);
  });
  // Porte delle gabbie.
  let open = d.phase === 'race' ? clamp((now - d.at - GATE_MS) / 250, 0, 1) : d.phase === 'pay' || d.phase === 'recap' ? 1 : 0;
  v.doors.forEach(q => { q.piv.rotation.y = q.s * open * 1.75 });
  // Polvere, pubblico, bandiere.
  if (v.dust) {
    let L = v.dust.list, mesh = v.dust.mesh, dm = v.dm, n = 0;
    for (let i = L.length - 1; i >= 0; i--) { let p = L[i]; p.life -= dt; if (p.life <= 0) { L.splice(i, 1); continue } p.y += dt * .25; p.s += dt * 1.4 }
    for (let p of L) { dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.s * clamp(p.life, 0, 1)); dm.rotation.set(0, 0, 0); dm.updateMatrix(); mesh.setMatrixAt(n++, dm.matrix) }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  }
  let cheer = d.phase === 'race' && dist.some(x => x > LA + LT * .6) ? 1 : d.phase === 'pay' ? .7 : .15;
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
  camera(v, d, now, tRace, dist, dt);
  tags(v, d);
  v.renderer.render(v.scene, v.camera);
}
function dust(v, x, z, o) {
  let L = v.dust.list; if (L.length >= 220) return;
  L.push({ x: x - o.dx * 1.2 + (Math.random() - .5), y: .12, z: z - o.dz * 1.2 + (Math.random() - .5), s: .4 + Math.random() * .4, life: .5 + Math.random() * .4 });
}
function animateHorse(h, dt, t) {
  let run = clamp(h.speed / 13, 0, 1.3);
  if (run > .05) {
    h.ph += dt * (4 + h.speed * .42) * 1.15;
    let p = h.ph, A = .55 * Math.min(1, run);
    // Galoppo: posteriori sfasati poco, anteriori dopo.
    let off = [2.5, 3.1, 0, .55];
    h.legs.forEach((L, k) => { let a = p + off[k]; L.hip.rotation.z = Math.sin(a) * A * (L.front ? 1 : .9); L.knee.rotation.z = L.front ? -Math.max(0, Math.sin(a + 1.3)) * 1.3 * A : Math.max(0, Math.sin(a - 1.2)) * 1.1 * A });
    h.body.position.y = Math.abs(Math.sin(p)) * .16 * A;
    h.body.rotation.z = Math.sin(p + .6) * .07 * A;
    h.neck.rotation.z = Math.sin(p + 1.2) * .12 * A - .05;
    h.tail.rotation.z = -.6 + Math.sin(p * .5) * .15; h.tail.rotation.x = Math.sin(p) * .1;
    h.jock.position.y = .26 - Math.abs(Math.sin(p)) * .06 * A; h.torso.rotation.z = 0;
    h.arms.forEach((a, k) => { a.position.x = Math.sin(p + k) * .05 * A });
  } else {
    // Fermo: scalpita piano, coda e testa si muovono.
    h.idle += dt;
    h.legs.forEach((L, k) => { L.hip.rotation.z = lerp(L.hip.rotation.z, k === 0 ? Math.max(0, Math.sin(h.idle * 1.3)) * .35 : 0, dt * 5); L.knee.rotation.z = lerp(L.knee.rotation.z, k === 0 ? -Math.max(0, Math.sin(h.idle * 1.3)) * .6 : 0, dt * 5) });
    h.body.position.y = lerp(h.body.position.y, Math.sin(h.idle * 2) * .02, dt * 5); h.body.rotation.z = lerp(h.body.rotation.z, 0, dt * 5);
    h.neck.rotation.z = Math.sin(h.idle * .9) * .12 + .05;
    h.tail.rotation.z = -.25; h.tail.rotation.x = Math.sin(h.idle * 2.4) * .35;
    h.jock.position.y = .26; h.torso.position.y = lerp(h.torso.position.y, .06, dt * 4);
    h.arms.forEach(a => { a.position.x = lerp(a.position.x, 0, dt * 4) });
  }
}
// Telecamera: panoramica (intro), gabbie (puntate), carrellata accanto al gruppo (corsa), vincitore (pagamenti).
function camera(v, d, now, tRace, dist, dt) {
  let cam = v.camera, o = v.o, want = v.camWant ||= { p: new v.T.Vector3(), l: new v.T.Vector3() }, snap = false;
  let t = now / 1000;
  if (d.phase === 'intro') {
    let a = .6 + (now - d.at) / 1000 * .09;
    want.p.set(Math.cos(a) * 88, 34, Math.sin(a) * 62 + 10); want.l.set(0, 0, 4);
    if (v.camPhase !== 'intro') snap = true;
  } else if (d.phase === 'bet' || d.phase === 'race' && tRace < 0) {
    let sway = Math.sin(t * .3) * 1.5, wide = v.w / v.h < 1 ? 1.35 : 1;
    want.p.set(X0 - 12.5 * wide + sway, 4.4 * wide, -RC + 11 * wide); want.l.set(X0 - .3, 1.6, -RC - .6);
    if (v.camPhase !== 'gate') snap = true;
    v.camPhase = 'gate';
  } else if (d.phase === 'race') {
    // Media dei primi tre: la telecamera corre accanto, dal lato del prato interno.
    let top = [...dist].sort((a, b) => b - a), sMid = Math.min((top[0] + top[1] + top[2]) / 3, RACE_LEN + 6);
    let wide = v.w / v.h < 1 ? 1.15 : 1, sCam = sMid + 1.5;
    centerAt(sCam, o); let px = o.x, pz = o.z, ox = o.ox, oz = o.oz;
    want.p.set(px - ox * 19 * wide - o.dx * 5, 7.2 * wide, pz - oz * 19 * wide - o.dz * 5);
    centerAt(sMid + 2.5, o); want.l.set(o.x + o.ox * 1.5, 1.4, o.z + o.oz * 1.5);
    if (v.camPhase !== 'race') { v.camPhase = 'race' }
  } else if (d.phase === 'pay' || d.phase === 'recap') {
    let w = d.order ? v.horses[d.order[0]] : v.horses[0], p = w.root.position, a = t * .25;
    centerAt(w.s, o);
    want.p.set(p.x - o.ox * 12 - o.dx * 3 + Math.cos(a) * 2, 4.8, p.z - o.oz * 12 - o.dz * 3 + Math.sin(a) * 2); want.l.set(p.x + o.dx * 1.5, 1.5, p.z + o.dz * 1.5);
    if (v.camPhase !== 'pay') { v.camPhase = 'pay'; snap = false }
  }
  if (d.phase === 'intro') v.camPhase = 'intro';
  if (v.dbgCam) { let q = v.dbgCam(v); want.p.copy(q.p); want.l.copy(q.l); snap = true }
  if (!v.camInit || snap) { v.camInit = true; v.camP = want.p.clone(); v.camL = want.l.clone() }
  let k = Math.min(1, dt * (d.phase === 'race' ? 3.2 : 1.8));
  v.camP.lerp(want.p, k); v.camL.lerp(want.l, k);
  cam.position.copy(v.camP); cam.lookAt(v.camL);
  // L'ombra segue la scena inquadrata.
  v.sun.position.set(v.camL.x + 30, 50, v.camL.z + 25); v.sun.target.position.copy(v.camL); v.sun.target.updateMatrixWorld();
}
function tags(v, d) {
  let vec = v.tmpV ||= new v.T.Vector3(), me = v.ctx.uid, open = d.phase !== 'bet' && d.phase !== 'intro';
  v.horses.forEach((h, i) => {
    let tg = v.tags[i], f = d.field[i];
    if (!f || !h.root.visible) { tg.el.style.opacity = 0; return }
    vec.copy(h.root.position); vec.y += 3.15; vec.project(v.camera);
    let vis = vec.z < 1 && Math.abs(vec.x) < 1.15 && Math.abs(vec.y) < 1.15;
    tg.el.style.opacity = vis ? 1 : 0;
    if (vis) tg.el.style.transform = `translate(${(vec.x * .5 + .5) * v.w}px,${(-vec.y * .5 + .5) * v.h}px) translate(-50%,-100%)`;
    let who = open ? Object.entries(d.bets).filter(([, b]) => b.horse === i).map(([id]) => id) : d.bets[me]?.horse === i ? [me] : [];
    let key = f.h + '|' + who.join(',') + '|' + (d.bets[me]?.horse === i);
    if (key !== tg.key) {
      tg.key = key; let s = STABLE[f.h];
      tg.el.style.setProperty('--ink', s.silk); tg.el.style.setProperty('--ink2', s.silk2);
      tg.n.textContent = i + 1; tg.el.classList.toggle('mine', d.bets[me]?.horse === i);
      tg.ppl.innerHTML = who.slice(0, 6).map(id => pic(v, id)).join('');
    }
  });
}
// Telecronaca: partenza, curva, dirittura, arrivo e pagamenti.
function commentary(v, d, now, tRace, dist) {
  let me = v.ctx.uid, key = d.serial + ':';
  if (d.phase === 'bet') say(v, key + 'open', () => { banner(v, d.race >= HORSES_RACES ? '🏆 GRAN PREMIO!' : '🎟️ Corsa ' + d.race + ' di ' + HORSES_RACES, d.race >= HORSES_RACES ? 'Ultima corsa: vincite ×' + fmtQ(HORSES_FINAL) + '!' : 'Scommesse aperte: 15 secondi!', 'gold', 2200); sfx(v, 'intro') });
  if (d.phase === 'bet' && d.lucky?.includes(me)) say(v, key + 'lucky', () => setTimeout(() => banner(v, '🍀 Gettone della fortuna!', 'Eri a zero: ricevi 10 gettoni', 'good', 2200), 2300));
  if (d.phase === 'race') {
    let since = now - d.at;
    say(v, key + 'close', () => { banner(v, '🔒 Puntate chiuse!', 'Cavalli nelle gabbie…', '', 1300); sfx(v, 'cardSlide') });
    for (let k = 3; k >= 1; k--) if (since >= GATE_MS - k * 650 - 100 && since < GATE_MS) say(v, key + 'c' + k, () => { banner(v, String(k), '', 'big', 600); sfx(v, 'count') });
    if (tRace >= 0) say(v, key + 'go', () => { banner(v, '🏇 E PARTITI!', '', 'gold', 1200); sfx(v, 'go') });
    let lead = v.order[0];
    if (lead != null && dist[lead] > LA - 6) say(v, key + 'turn', () => banner(v, 'In curva comanda #' + (lead + 1) + ' ' + hname(d, lead) + '!', '', '', 1700));
    if (lead != null && dist[lead] > LA + LT - 4) say(v, key + 'straight', () => { banner(v, '📣 Dirittura d\'arrivo!', 'In testa #' + (lead + 1) + ' ' + hname(d, lead), '', 1700); sfx(v, 'pointsClap') });
    let w = d.order[0], photo = d.fin[d.order[1]] - d.fin[w] < 170;
    if (tRace >= d.fin[w]) say(v, key + 'win', () => { banner(v, (photo ? '📸 FOTOFINISH! ' : '🏁 ') + 'Vince #' + (w + 1) + ' ' + hname(d, w) + '!', 'Quota ×' + fmtQ(d.field[w].q * horsesMult(d)), 'gold', 2600); sfx(v, 'pointsOvation') });
  }
  if (d.phase === 'pay') say(v, key + 'pay', () => {
    let b = d.bets[me]; v.bodyKey = ''; v.boardKey = ''; hud(v);
    if (!b) return;
    if (b.ok) { banner(v, '🎉 Hai vinto ' + b.ret + ' 🪙!', sgn(d.gain[me]) + ' gettoni su #' + (b.horse + 1) + ' ' + hname(d, b.horse), 'good', 2600); sfx(v, 'win') }
    else { banner(v, '😢 Puntata persa', sgn(d.gain[me]) + ' gettoni', 'bad', 2200); sfx(v, 'lose') }
  });
}

// ---------------------------------------------------------------------------------------------
// Cavalli veri: modello animato "Horse" di Quaternius (Ultimate Animated Animal Pack, CC0) con lo
// scheletro e le animazioni di galoppo, ricolorato per razza con un mantello disegnato nello shader
// (pomellato, pezzato, appaloosa, falbo, roano, calzini e lista bianca) e proporzioni diverse.
// ---------------------------------------------------------------------------------------------
const COAT_GLSL = `
uniform vec3 uC2;uniform float uPat;uniform float uSock;uniform float uBlaze;uniform float uSeed;varying vec3 vRest;
float hrH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float hrN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hrH(i),hrH(i+vec3(1,0,0)),f.x),mix(hrH(i+vec3(0,1,0)),hrH(i+vec3(1,1,0)),f.x),f.y),mix(mix(hrH(i+vec3(0,0,1)),hrH(i+vec3(1,0,1)),f.x),mix(hrH(i+vec3(0,1,1)),hrH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float hrF(vec3 p){return hrN(p)*.5+hrN(p*2.03)*.25+hrN(p*4.1)*.125;}
`;
const COAT_FRAG = `
 {vec3 p=vRest/.048;vec3 c=diffuseColor.rgb;
  c*=.9+.2*hrN(p*vec3(14.,90.,90.)+uSeed);
  c*=mix(.82,1.08,smoothstep(.15,.75,p.z));
  if(uPat>.5&&uPat<1.5){float d=hrN(p*34.+uSeed);c=mix(c,uC2,smoothstep(.45,.7,d)*.5*smoothstep(.3,.55,p.z));}
  else if(uPat>1.5&&uPat<2.5){float n=hrF(p*4.2+uSeed);c=mix(c,uC2,smoothstep(.47,.52,n));}
  else if(uPat>2.5&&uPat<3.5){float bl=smoothstep(-.05,.15,p.y+.15*hrN(p*6.))*smoothstep(.42,.58,p.z);float sp=smoothstep(.7,.76,hrN(p*26.+uSeed));c=mix(c,uC2,bl);c=mix(c,vec3(.16,.1,.06),sp*bl);}
  else if(uPat>3.5&&uPat<4.5){c=mix(c,uC2,(1.-smoothstep(.02,.04,abs(p.x)))*smoothstep(.86,.92,p.z)*step(-.35,p.y));}
  else if(uPat>4.5){c=mix(c,uC2,step(.55,hrH(floor(p*230.)+uSeed))*.32*smoothstep(.25,.5,p.z));}
  if(uSock>0.)c=mix(c,vec3(.93,.92,.9),1.-smoothstep(uSock-.015,uSock+.015,p.z));
  if(uBlaze>0.)c=mix(c,vec3(.95,.94,.92),(1.-smoothstep(.02,.035,abs(p.x)))*step(p.y,-.52)*step(.7,p.z));
  diffuseColor.rgb=c;}
`;
function coatMaterial(T, base) {
  let m = new T.MeshStandardMaterial({ color: base.color.clone(), roughness: .52, metalness: 0 });
  m.userData.u = { uC2: { value: new T.Color('#ffffff') }, uPat: { value: 0 }, uSock: { value: 0 }, uBlaze: { value: 0 }, uSeed: { value: 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position;');
    sh.fragmentShader = COAT_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + COAT_FRAG);
  };
  m.customProgramCacheKey = () => 'hr-coat';
  return m;
}
async function loadRealHorses(v, T) {
  let [{ GLTFLoader }, SU, BGU] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
  let g = await new GLTFLoader().loadAsync('./models/horse.glb');
  if (view !== v) return;
  // Normali morbide: il modello è low-poly a facce piatte, smussato sembra molto più vero.
  g.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    try { let geo = o.geometry.clone(); BGU.deinterleaveGeometry(geo); geo.deleteAttribute('normal'); geo = BGU.mergeVertices(geo, 1e-5); geo.computeVertexNormals(); o.geometry = geo } catch (e) { console.warn('Ippodromo: normali non smussate', e) }
  });
  let clips = Object.fromEntries(g.animations.map(a => [a.name, a]));
  v.horses.forEach((h, i) => {
    let model = SU.clone(g.scene), wrap = new T.Group(), mats = {};
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      let name = o.material.name;
      if (!mats[name]) mats[name] = /^Main/.test(name) ? coatMaterial(T, o.material) : new T.MeshStandardMaterial({ color: o.material.color.clone(), roughness: name === 'Hooves' ? .5 : name === 'Hair' ? .85 : name.startsWith('Eye') ? .15 : .6 });
      o.material = mats[name];
    });
    wrap.add(model); h.root.add(wrap);
    let mixer = new T.AnimationMixer(model), act = n => { let a = mixer.clipAction(clips[n]); a.play(); a.setEffectiveWeight(0); return a };
    let real = h.real = { wrap, model, mats, mixer, gallop: act('Gallop'), idle: act(i % 2 ? 'Idle_2' : 'Idle'), walk: act('Walk'), torso: model.getObjectByName('Torso2'), head: model.getObjectByName('Head'), tail: model.getObjectByName('Tail1'), w: 0 };
    real.idle.setEffectiveWeight(1); real.idle.time = i * .7;
    // Orientamento e misura: la testa deve guardare verso +x e il garrese stare a circa 1,65 m.
    mixer.update(0); model.updateMatrixWorld(true);
    let hp = real.head.getWorldPosition(new T.Vector3()), tp = real.tail.getWorldPosition(new T.Vector3()), rp = h.root.getWorldPosition(new T.Vector3());
    model.rotation.y = -Math.atan2(-(hp.z - tp.z), hp.x - tp.x) + (h.root.rotation.y || 0);
    model.updateMatrixWorld(true);
    let box = new T.Box3().setFromObject(model, true), size = box.getSize(new T.Vector3());
    real.base = 2.45 / Math.max(.001, size.y);
    model.scale.multiplyScalar(real.base); model.updateMatrixWorld(true);
    box.setFromObject(model, true); model.position.y -= box.min.y - h.root.position.y;
    let c = box.getCenter(new T.Vector3()); model.position.x -= (c.x - rp.x) * 0; 
    real.rest = h.root.worldToLocal(real.torso.getWorldPosition(new T.Vector3()));
    h.anat.forEach(o => o.visible = false);
    let f = v.r.mini.horses.field[i]; if (f) dressReal(v, h, STABLE[f.h]);
  });
  v.backDy ??= -.33; v.realReady = true;
}
function dressReal(v, h, s) {
  let r = h.real, M = r.mats, set = (n, col) => M[n]?.color.set(col);
  set('Main', s.coat); set('Main_Light', s.light); set('Main_Dark', s.dark);
  // I colori dei materiali glTF sono lineari: un po' più chiari, altrimenti al sole sembrano tutti neri.
  for (let n of ['Main', 'Main_Light', 'Main_Dark', 'Hair']) M[n]?.color.multiplyScalar(n === 'Hair' ? 1.1 : 1.3); set('Hair', s.mane); set('Muzzle', s.pat === 1 || s.pat === 5 ? '#2a2a2e' : '#1c1410'); set('Hooves', s.sock ? '#9a9080' : '#2a221c');
  let seed = STABLE.indexOf(s) * 3.7;
  for (let n of ['Main', 'Main_Light', 'Main_Dark']) { let u = M[n]?.userData.u; if (!u) continue; u.uC2.value.set(s.c2 || s.light); u.uPat.value = s.pat; u.uSock.value = n === 'Main_Light' ? 0 : s.sock; u.uBlaze.value = s.blaze; u.uSeed.value = seed }
  r.wrap.scale.set(s.sc[0], s.sc[1], s.sc[2]);
}
function animateReal(v, h, dt) {
  let r = h.real, run = clamp(h.speed / 12, 0, 1.4), gw = clamp((h.speed - 2) / 4, 0, 1), ww = h.speed > .4 ? 1 - gw : 0;
  r.gallop.setEffectiveWeight(gw); r.walk.setEffectiveWeight(ww * (1 - gw)); r.idle.setEffectiveWeight(Math.max(0, 1 - gw - ww));
  r.gallop.timeScale = .75 + run * .55; r.walk.timeScale = .8 + h.speed * .2;
  r.mixer.update(dt);
  // Il fantino e la sella seguono la schiena del cavallo.
  let p = h.root.worldToLocal(r.torso.getWorldPosition(v.tmpB ||= new v.T.Vector3()));
  h.body.position.set((p.x - r.rest.x) * .8, (p.y - r.rest.y) * r.wrap.scale.y + (r.wrap.scale.y - 1) * 1.6 + (v.backDy ?? -.33), 0);
  // Redini: mani del fantino -> bocca del cavallo.
  let mouth = h.root.worldToLocal(r.head.getWorldPosition(v.tmpC ||= new v.T.Vector3())), pos = h.reins.geometry.attributes.position, by = h.body.position.y + h.jock.position.y, bx = h.body.position.x + h.arms[0].position.x;
  mouth.x += .12 * r.wrap.scale.x; mouth.y -= .12;
  pos.setXYZ(0, .86 + bx, 2.05 + by, .09); pos.setXYZ(1, mouth.x, mouth.y, 0); pos.setXYZ(2, .86 + bx, 2.05 + by, -.09); pos.needsUpdate = true; h.reins.visible = true;
  h.body.rotation.z = 0;
}
