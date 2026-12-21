// Star Party · Star Card
// Gioco di carte a turni con quattro colori (Cometa, Sole, Pianeta, Luna). Ognuno riceve 9 carte:
// si gioca una carta dello stesso colore o dello stesso valore della carta in cima agli scarti,
// oppure una Supernova (cambia colore) o un Buco nero (+4). Chi resta senza carte conquista la
// prossima posizione; la partita continua finché resta un solo giocatore con le carte in mano,
// che arriva ultimo. Con 2 carte in mano bisogna premere STAR! prima di giocare, altrimenti +2.
// Grafica 2D su canvas (tavolo rotondo in un salotto stellato), carte disegnate a mano.
export const CARDS_MS = 900000;
export const CARDS_HAND = 9;
const INTRO_MS = 8200, TURN_MS = 20000, DRAWN_MS = 9000, CPU_MS = 1050, RECAP_MS = 8000, MAX_TURNS = 900, FLY_MS = 420;
export const CARDS_GIRI = 5;
const WHEEL_MS = 4200, SPY_MS = 5000;
const SIT_MS = 2600, SHUF0 = 2700, SHUF1 = 3400, DEAL0 = 3400, DEAL_SPAN = 3400, FLIP0 = 7150, FLIP_MS = 500;
export const SC_COLORS = [
  { name: 'Cometa', hex: '#ff5470', lt: '#ff9aa9', dk: '#b8183e', ink: '#7a0d26' },
  { name: 'Sole', hex: '#ffb526', lt: '#ffe08a', dk: '#d97a06', ink: '#7a3d00' },
  { name: 'Pianeta', hex: '#1fc79a', lt: '#8ff0d2', dk: '#0b8a69', ink: '#044434' },
  { name: 'Luna', hex: '#8a62ff', lt: '#c6b2ff', dk: '#5530c9', ink: '#2a1278' }
];
const V_SKIP = 10, V_REV = 11, V_TWO = 12, V_WILD = 13, V_FOUR = 14;
const NAMES = { 10: 'Eclissi', 11: 'Orbita inversa', 12: 'Pioggia di meteore', 13: 'Supernova', 14: 'Buco nero' };
const check = (x, m) => { if (!x) throw Error(m) };
// Star Card Plus: ogni giocatore gira la ruota e ottiene un vantaggio.
export const SC_PERKS = {
  soft: { icon: '🛡️', name: 'Non esageriamo', desc: 'Quando ti tocca un +2 peschi 1 carta, con un +4 ne peschi 3.' },
  dup: { icon: '♻️', name: 'Più butto e meglio è', desc: 'Quando giochi un numero puoi buttare insieme anche i doppioni con lo stesso numero (non le carte speciali).' },
  spy: { icon: '👁️', name: 'Io spio con il mio piccolo occhio…', desc: 'Puoi guardare le carte di un avversario a tua scelta, 3 volte per partita.' },
  chaos: { icon: '🌀', name: 'Re del caos', desc: 'Inizi con metà mano di carte speciali.' },
  pick: { icon: '🔁', name: 'Ci ripenso', desc: 'Quando peschi vedi due carte e ne tieni una sola: l’altra torna sotto il mazzo.' },
  sprint: { icon: '🏃', name: 'Partenza sprint', desc: 'Parti con 6 carte invece di 9.' }
};
export const SPRINT_HAND = 6;
const handSize = (d, id) => d.perks?.[id] === 'sprint' ? SPRINT_HAND : CARDS_HAND;
const PERK_IDS = Object.keys(SC_PERKS);
// Valore delle carte a fine partita: 0 vale 0,5, i numeri il loro valore, le speciali 10, il +4 11.
export const cardPoints = id => { let v = cardOf(id).v; return v === 0 ? .5 : v <= 9 ? v : v === V_FOUR ? 11 : 10 };
export const handPoints = h => h.reduce((a, c) => a + cardPoints(c), 0);
const perkOf = (d, id) => d.perks?.[id] || '';

// 108 carte: per colore uno 0, due di ogni numero 1–9, due Eclissi (salta), due Orbita inversa, due +2;
// poi 4 Supernova e 4 Buco nero +4.
export function cardOf(id) {
  if (id >= 104) return { c: -1, v: V_FOUR };
  if (id >= 100) return { c: -1, v: V_WILD };
  let c = Math.floor(id / 25), k = id % 25;
  return { c, v: k === 0 ? 0 : k <= 18 ? Math.ceil(k / 2) : 10 + Math.floor((k - 19) / 2) };
}
const isWild = id => id >= 100;
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { let j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const left = d => d.ids.filter(id => d.hands[id].length > 0 && !d.out.includes(id));
const topCard = d => d.pile[d.pile.length - 1];
export function cardsPlayable(d, id) {
  if (isWild(id)) return true;
  let c = cardOf(id), t = cardOf(topCard(d));
  return c.c === d.color || c.v === t.v;
}
function nextFrom(d, id, steps = 1) {
  let n = d.ids.length, i = d.ids.indexOf(id), alive = left(d);
  if (!alive.length) return null;
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < n; k++) { i = (i + d.dir + n) % n; if (alive.includes(d.ids[i])) break }
  }
  return d.ids[i];
}
function event(d, now, e, delay = 0) { d.evn = (d.evn || 0) + 1; d.ev.push({ ...e, k: d.evn, at: now + delay }); if (d.ev.length > 10) d.ev.splice(0, d.ev.length - 10) }
function takeCards(d, n, rnd) {
  let got = [];
  for (let i = 0; i < n; i++) {
    if (!d.deck.length) {
      let keep = d.pile.pop(); d.deck = shuffle(d.pile.slice(), rnd); d.pile = [keep];
      if (!d.deck.length) break;
    }
    got.push(d.deck.pop());
  }
  return got;
}
function drawCards(d, id, n, rnd) { let got = takeCards(d, n, rnd); d.hands[id].push(...got); return got }
// Ci ripenso: tra due carte pescate si tiene la giocabile, altrimenti quella che vale meno punti.
function bestKeep(d, cs) { return cs.slice().sort((a, b) => (cardsPlayable(d, b) - cardsPlayable(d, a)) || cardPoints(a) - cardPoints(b))[0] }
// Dopo aver pescato: se la carta è giocabile si può giocare (fase 'drawn'), altrimenti tocca al prossimo.
function afterDraw(r, d, id, card, now) {
  if (card != null && cardsPlayable(d, card)) { d.phase = 'drawn'; d.drawn = card; d.choice = []; d.at = now; d.until = now + DRAWN_MS; d.serial++ }
  else startTurn(r, d, nextFrom(d, id), now, 650);
}
function keepCard(d, id, card) { let other = d.choice.filter(c => c !== card); d.hands[id].push(card); d.deck.unshift(...other); d.choice = [] }

export function cardsStart(r, now) {
  let n = r.order.length;
  check(n >= 2 && n <= 8, 'Star Card richiede 2–8 giocatori.');
  let m = r.mini, rnd = rng((m.seed ^ 0x5bd1e995) >>> 0);
  m.stage = 'cardsPlay'; m.startsAt = now; m.deadline = now + CARDS_MS; m.parallelInputs = false;
  m.cardsKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  let ids = shuffle(r.order.slice(), rnd), deck = shuffle(Array.from({ length: 108 }, (_, i) => i), rnd), hands = Object.fromEntries(ids.map(id => [id, []]));
  let plus = !!r.plus, perks = plus ? Object.fromEntries(ids.map(id => [id, PERK_IDS[Math.floor(rnd() * PERK_IDS.length)]])) : null;
  if (plus) for (let id of ids) if (perks[id] === 'chaos') {
    for (let k = 0; k < Math.ceil(CARDS_HAND / 2); k++) { let sp = deck.map((c, i) => [c, i]).filter(([c]) => cardOf(c).v > 9); if (!sp.length) break; let [c, i] = sp[Math.floor(rnd() * sp.length)]; deck.splice(i, 1); hands[id].push(c) }
  }
  for (let k = 0; k < CARDS_HAND; k++) for (let id of ids) if (hands[id].length < (plus && perks[id] === 'sprint' ? SPRINT_HAND : CARDS_HAND)) hands[id].push(deck.pop());
  for (let id of ids) shuffle(hands[id], rnd);
  // La prima carta scoperta è sempre un numero.
  let first = deck.pop(), guard = 0;
  while (cardOf(first).v > 9 && guard++ < 40) { deck.unshift(first); first = deck.pop() }
  m.cards = { ids, hands, deck, pile: [first], color: cardOf(first).c, dir: 1, turn: ids[0], phase: 'intro', at: now, until: now + INTRO_MS + (plus ? WHEEL_MS : 0), serial: 1, out: [], ev: [], evn: 0, turns: 0, drawn: -1, choice: [], rows: null, fin: null, plus, perks, spies: plus ? Object.fromEntries(ids.filter(id => perks[id] === 'spy').map(id => [id, 3])) : null };
}

// Ultimi giri: dopo che il primo ha finito le carte ognuno gioca ancora CARDS_GIRI turni.
function giro(d, id) { if (d.fin) d.fin.turns[id] = (d.fin.turns[id] || 0) + 1 }
function startTurn(r, d, id, now, delay = 0) {
  if (d.fin && left(d).every(x => (d.fin.turns[x] || 0) >= CARDS_GIRI)) { finish(r, d, now, delay + 400); return }
  giro(d, id);
  d.turn = id; d.phase = 'turn'; d.drawn = -1; d.choice = []; d.at = now + delay; d.until = d.at + (r.players[id]?.cpu ? CPU_MS : TURN_MS); d.serial++; d.turns++;
}
export function cardsRows(r, d) {
  let rest = left(d).sort((a, b) => handPoints(d.hands[a]) - handPoints(d.hands[b]) || d.hands[a].length - d.hands[b].length || d.ids.indexOf(a) - d.ids.indexOf(b));
  return [...d.out, ...rest].map((id, i) => ({ id, place: i + 1, arrived: d.out.includes(id), cards: d.hands[id].length, pts: handPoints(d.hands[id]), hand: d.out.includes(id) ? [] : sortHand(d.hands[id]).slice(0, 20), score: d.ids.length - i }));
}
function finish(r, d, now, delay = 0) {
  if (d.choice?.length) { d.deck.unshift(...d.choice); d.choice = [] }
  d.rows = cardsRows(r, d); d.phase = 'recap'; d.at = now + delay; d.until = d.at + RECAP_MS; d.serial++;
}
function playCard(r, d, id, card, color, star, now, rnd, delay = 0, extra = []) {
  let hand = d.hands[id], info = cardOf(card);
  for (let c of extra) { hand.splice(hand.indexOf(c), 1); d.pile.push(c); event(d, now, { t: 'play', by: id, card: c, color: cardOf(c).c }, delay); delay += 260 }
  hand.splice(hand.indexOf(card), 1); d.pile.push(card);
  if (d.pile.length > 60) d.pile.splice(0, d.pile.length - 60).forEach(c => d.deck.unshift(c));
  d.color = isWild(card) ? color : info.c;
  event(d, now, { t: 'play', by: id, card, color: d.color }, delay);
  let wait = delay + 550;
  if (hand.length === 1) {
    if (star) event(d, now, { t: 'star', by: id }, delay + 250);
    else { let got = drawCards(d, id, 2, rnd); event(d, now, { t: 'forgot', by: id, n: got.length }, delay + 450); wait += 900 }
  }
  if (!hand.length) {
    d.out.push(id); event(d, now, { t: 'out', by: id, place: d.out.length }, delay + 350); wait += 900;
    if (!d.fin && left(d).length > 1) { d.fin = { by: id, turns: {} }; event(d, now, { t: 'final', by: id }, delay + 1300); wait += 1500 }
  }
  let alive = left(d);
  if (alive.length <= 1) { finish(r, d, now, wait + 600); return }
  if (info.v === V_REV) { d.dir = -d.dir; event(d, now, { t: 'rev', by: id, dir: d.dir }, delay + 300) }
  let next = nextFrom(d, id);
  if (info.v === V_REV && alive.length === 2) { event(d, now, { t: 'skip', by: next }, delay + 350); giro(d, next); next = nextFrom(d, next) }
  else if (info.v === V_SKIP) { event(d, now, { t: 'skip', by: next }, delay + 350); giro(d, next); next = nextFrom(d, next); wait += 300 }
  else if (info.v === V_TWO || info.v === V_FOUR) {
    let soft = perkOf(d, next) === 'soft', got = drawCards(d, next, (info.v === V_TWO ? 2 : 4) - (soft ? 1 : 0), rnd);
    event(d, now, { t: 'pen', by: next, n: got.length, soft }, delay + 400); giro(d, next); next = nextFrom(d, next); wait += 300 + got.length * 140;
  }
  startTurn(r, d, next, now, wait);
}

// CPU: gioca carte d'azione quando il prossimo ha poche carte, tiene i jolly per dopo,
// preferisce il colore che ha di più. Ogni tanto sbaglia apposta (12%).
function bestColor(hand, rnd) {
  let cnt = [0, 0, 0, 0];
  for (let c of hand) { let x = cardOf(c); if (x.c >= 0) cnt[x.c] += 1 + (x.v > 9 ? .3 : 0) }
  let max = Math.max(...cnt), best = cnt.map((v, i) => v === max ? i : -1).filter(i => i >= 0);
  return best[Math.floor(rnd() * best.length)];
}
function cpuChoose(d, id, rnd) {
  let hand = d.hands[id], ok = hand.filter(c => cardsPlayable(d, c));
  if (!ok.length) return null;
  if (rnd() < .12) return ok[Math.floor(rnd() * ok.length)];
  let next = nextFrom(d, id), danger = next ? d.hands[next].length : 9, cnt = [0, 0, 0, 0];
  for (let c of hand) { let x = cardOf(c); if (x.c >= 0) cnt[x.c]++ }
  let best = null, bestW = -1e9;
  for (let c of ok) {
    let x = cardOf(c), w = rnd() * .6;
    if (x.c >= 0) w += cnt[x.c] * .8 + x.v * .05;
    if (x.v === V_WILD) w -= hand.length > 2 ? 4 : 0;
    if (x.v === V_FOUR) w -= hand.length > 2 ? 3 : 0;
    if (x.v >= 10 && x.v <= 12) w += danger <= 2 ? 4 : .4;
    if (x.v === V_FOUR && danger <= 2) w += 7;
    if (w > bestW) { bestW = w; best = c }
  }
  return best;
}
function autoMove(r, d, id, now, rnd) {
  let cpu = !!r.players[id]?.cpu, star = cpu ? rnd() < .88 : true;
  if (cpu && d.spies?.[id] > 0 && d.phase === 'turn' && rnd() < .12) { let t = left(d).filter(x => x !== id); if (t.length) { d.spies[id]--; event(d, now, { t: 'spy', by: id, target: t[Math.floor(rnd() * t.length)] }) } }
  const dups = c => perkOf(d, id) === 'dup' && cardOf(c).v <= 9 ? d.hands[id].filter(x => x !== c && cardOf(x).v === cardOf(c).v) : [];
  if (d.phase === 'choose') { let c = bestKeep(d, d.choice); keepCard(d, id, c); if (cardsPlayable(d, c)) playCard(r, d, id, c, bestColor(d.hands[id].filter(x => x !== c), rnd), star, now, rnd, 300); else startTurn(r, d, nextFrom(d, id), now, 650); return }
  if (d.phase === 'drawn') { let ex = cpu ? dups(d.drawn) : []; playCard(r, d, id, d.drawn, bestColor(d.hands[id].filter(c => c !== d.drawn && !ex.includes(c)), rnd), star, now, rnd, 0, ex); return }
  let pick = cpuChoose(d, id, rnd);
  if (pick != null) { let ex = cpu ? dups(pick) : []; playCard(r, d, id, pick, bestColor(d.hands[id].filter(c => c !== pick && !ex.includes(c)), rnd), star, now, rnd, 0, ex); return }
  let got = perkOf(d, id) === 'pick' ? takeCards(d, 2, rnd) : drawCards(d, id, 1, rnd);
  if (perkOf(d, id) === 'pick' && got.length) { d.choice = got; let c = bestKeep(d, got); keepCard(d, id, c); got = [c]; event(d, now, { t: 'draw', by: id, n: 1, pick: 1 }) }
  else event(d, now, { t: 'draw', by: id, n: got.length });
  if (got.length && cardsPlayable(d, got[0])) { playCard(r, d, id, got[0], bestColor(d.hands[id].filter(c => c !== got[0]), rnd), star, now, rnd, 700); return }
  startTurn(r, d, nextFrom(d, id), now, 650);
}
export function cardsDue(r, now) {
  let m = r.mini, d = m?.cards;
  if (!d) return false;
  if (d.phase !== 'recap' && now >= m.deadline) return true;
  return now >= d.until;
}
// Azioni: cardsPlay, cardsDraw, cardsPass (giocatore di turno) e cardsAdvance (host: intro, CPU, tempo scaduto, fine).
export function cardsAct(r, actor, action, now, seed) {
  let m = r.mini, d = m?.cards, rnd = rng((seed ^ (d?.serial || 0) * 0x9e3779b1) >>> 0);
  if (action.type === 'cardsSpy') {
    check(r.phase === 'mini' && m?.type === 'cards' && m.stage === 'cardsPlay' && d && action.key === m.cardsKey && ['turn', 'drawn', 'choose'].includes(d.phase), 'Non ora.');
    check(perkOf(d, actor) === 'spy' && (d.spies?.[actor] || 0) > 0 && left(d).includes(actor) && left(d).includes(action.target) && action.target !== actor, 'Niente spia.');
    d.spies[actor]--; event(d, now, { t: 'spy', by: actor, target: action.target }); return;
  }
  check(r.phase === 'mini' && m?.type === 'cards' && m.stage === 'cardsPlay' && d && action.key === m.cardsKey && action.serial === d.serial, 'Il turno è cambiato.');
  if (action.type === 'cardsAdvance') {
    check(cardsDue(r, now), 'Attendi il tuo turno.');
    if (d.phase === 'recap') { m.results = (d.rows || cardsRows(r, d)).map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000; return }
    if (now >= m.deadline || d.turns >= MAX_TURNS) { finish(r, d, now); return }
    if (d.phase === 'intro') { startTurn(r, d, d.turn, now); return }
    autoMove(r, d, d.turn, now, rnd); return;
  }
  check(actor === d.turn && !r.players[actor]?.cpu && ['turn', 'drawn', 'choose'].includes(d.phase) && now >= d.at - 600 && now <= d.until + 1200, 'Non è il tuo turno.');
  if (action.type === 'cardsDraw') {
    check(d.phase === 'turn', 'Hai già pescato.');
    if (perkOf(d, actor) === 'pick') {
      let got = takeCards(d, 2, rnd);
      if (got.length === 2) { d.choice = got; d.phase = 'choose'; d.at = now; d.until = now + DRAWN_MS; d.serial++; event(d, now, { t: 'draw', by: actor, n: 1, pick: 1 }); return }
      d.hands[actor].push(...got); event(d, now, { t: 'draw', by: actor, n: got.length }); afterDraw(r, d, actor, got[0], now); return;
    }
    let got = drawCards(d, actor, 1, rnd);
    event(d, now, { t: 'draw', by: actor, n: got.length });
    afterDraw(r, d, actor, got[0], now);
    return;
  }
  if (action.type === 'cardsKeep') {
    check(d.phase === 'choose' && Number.isInteger(action.card) && d.choice.includes(action.card), 'Scegli una delle due carte.');
    keepCard(d, actor, action.card); afterDraw(r, d, actor, action.card, now); return;
  }
  if (action.type === 'cardsPass') { check(d.phase === 'drawn', 'Non puoi passare.'); startTurn(r, d, nextFrom(d, actor), now, 300); return }
  if (action.type === 'cardsPlay') {
    let card = action.card;
    check(d.phase !== 'choose' && Number.isInteger(card) && d.hands[actor].includes(card) && cardsPlayable(d, card) && (d.phase === 'turn' || card === d.drawn), 'Carta non giocabile.');
    check(!isWild(card) || [0, 1, 2, 3].includes(action.color), 'Scegli un colore.');
    let extra = Array.isArray(action.extra) ? action.extra : [];
    check(!extra.length || perkOf(d, actor) === 'dup' && cardOf(card).v <= 9 && new Set(extra).size === extra.length && extra.length < d.hands[actor].length && extra.every(c => Number.isInteger(c) && c !== card && d.hands[actor].includes(c) && cardOf(c).v === cardOf(card).v), 'Doppioni non validi.');
    playCard(r, d, actor, card, action.color, action.star === true, now, rnd, 0, extra);
    return;
  }
  throw Error('Azione non valida.');
}
const fmtPts = p => String(p).replace('.', ',');
export function cardsDetail(v) {
  return v.arrived ? (v.place === 1 ? '🏆 Prima a finire le carte' : '🃏 Carte finite · ' + v.place + '°') : '✋ ' + v.cards + (v.cards === 1 ? ' carta' : ' carte') + (v.pts != null ? ' · ' + fmtPts(v.pts) + ' punti' : ' in mano');
}

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
let view = null;
export function cardsDispose() {
  if (!view) return;
  let v = view; view = null; cancelAnimationFrame(v.raf); v.ro?.disconnect(); removeEventListener('keydown', v.onKey);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;
function hexA(hex, a) { let h = String(hex || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); let n = parseInt(h.slice(0, 6), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }

// ---------- Disegno delle carte ----------
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
function starPath(g, x, y, R, r, p = 5, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < p * 2; i++) { let a = rot + i * Math.PI / p, q = i % 2 ? r : R; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q) } g.closePath() }
function suit(g, s, x, y, r, col, bg) {
  g.save(); g.fillStyle = col; g.strokeStyle = col;
  if (s === 0) { // Cometa
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { g.lineWidth = r * (.34 - k * .09); g.globalAlpha = 1 - k * .25; g.beginPath(); g.moveTo(x + r * .2, y - r * .2); g.lineTo(x - r * (.9 - k * .1) + k * r * .25, y + r * (.55 + k * .2) - k * r * .5); g.stroke() }
    g.globalAlpha = 1; g.beginPath(); g.arc(x + r * .32, y - r * .32, r * .42, 0, 7); g.fill();
  } else if (s === 1) { // Sole
    for (let k = 0; k < 8; k++) { let a = k * Math.PI / 4; g.beginPath(); g.moveTo(x + Math.cos(a - .22) * r * .5, y + Math.sin(a - .22) * r * .5); g.lineTo(x + Math.cos(a) * r * .98, y + Math.sin(a) * r * .98); g.lineTo(x + Math.cos(a + .22) * r * .5, y + Math.sin(a + .22) * r * .5); g.fill() }
    g.beginPath(); g.arc(x, y, r * .5, 0, 7); g.fill();
  } else if (s === 2) { // Pianeta
    g.beginPath(); g.arc(x, y, r * .5, 0, 7); g.fill();
    g.lineWidth = r * .16; g.beginPath(); g.ellipse(x, y, r * .95, r * .32, -.42, Math.PI * .05, Math.PI * .95, true); g.stroke();
  } else if (s === 3) { // Luna
    g.beginPath(); g.arc(x, y, r * .72, 0, 7); g.fill();
    g.fillStyle = bg; g.beginPath(); g.arc(x + r * .38, y - r * .26, r * .6, 0, 7); g.fill();
  } else { // Jolly: quattro puntini colorati
    SC_COLORS.forEach((c, i) => { g.fillStyle = c.hex; g.beginPath(); g.arc(x + (i % 2 ? .38 : -.38) * r, y + (i < 2 ? -.38 : .38) * r, r * .34, 0, 7); g.fill() });
  }
  g.restore();
}
const label = v => v <= 9 ? String(v) : v === V_SKIP ? '⊘' : v === V_REV ? '⇄' : v === V_TWO ? '+2' : v === V_FOUR ? '+4' : '✦';
let noiseCv = null;
function noise() {
  if (noiseCv) return noiseCv;
  noiseCv = document.createElement('canvas'); noiseCv.width = noiseCv.height = 128;
  let g = noiseCv.getContext('2d'), im = g.createImageData(128, 128), a = 12345;
  for (let i = 0; i < im.data.length; i += 4) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; let v = a >>> 24; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255 }
  g.putImageData(im, 0, 0); return noiseCv;
}
function grainOver(g, x, y, w, h, alpha, mode = 'overlay') {
  g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode; g.fillStyle = g.createPattern(noise(), 'repeat'); g.fillRect(x, y, w, h); g.restore();
}
function paintFace(g, id, w, h) {
  let { c, v } = cardOf(id), col = SC_COLORS[c] || null, r = w * .09, b = w * .07;
  // Cartoncino bianco
  let paper = g.createLinearGradient(0, 0, 0, h); paper.addColorStop(0, '#fdfcf8'); paper.addColorStop(1, '#e9e6dd');
  rr(g, 0, 0, w, h, r); g.fillStyle = paper; g.fill();
  g.lineWidth = Math.max(.6, w * .008); g.strokeStyle = 'rgba(60,50,40,.35)'; g.stroke();
  // Pannello colorato
  g.save(); rr(g, b, b, w - b * 2, h - b * 2, r * .6); g.clip();
  if (col) {
    let gr = g.createLinearGradient(0, b, 0, h - b); gr.addColorStop(0, col.hex); gr.addColorStop(1, col.dk); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    let rad = g.createRadialGradient(w * .5, h * .42, 0, w * .5, h * .5, w * .75); rad.addColorStop(0, 'rgba(255,255,255,.22)'); rad.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = rad; g.fillRect(0, 0, w, h);
  } else {
    g.fillStyle = '#121019'; g.fillRect(0, 0, w, h);
    let cx = w / 2, cy = h / 2;
    SC_COLORS.forEach((k, i) => { let a0 = -Math.PI / 2 + i * Math.PI / 2 + .45; g.fillStyle = k.dk; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, h, a0, a0 + Math.PI / 2); g.closePath(); g.fill() });
    let gl = g.createRadialGradient(cx, cy, 0, cx, cy, w * .7); gl.addColorStop(0, v === V_FOUR ? 'rgba(0,0,0,.85)' : 'rgba(255,255,255,.35)'); gl.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gl; g.fillRect(0, 0, w, h);
  }
  // Sottile motivo inciso
  g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = Math.max(.5, w * .006);
  for (let k = 1; k < 7; k++) { g.beginPath(); g.ellipse(w / 2, h / 2, w * .09 * k, h * .07 * k, 0, 0, 7); g.stroke() }
  g.restore();
  // Stella centrale
  let cx = w / 2, cy = h * .5, R = w * .36;
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = w * .05; g.shadowOffsetY = w * .015;
  starPath(g, cx, cy, R, R * .55); let sg = g.createLinearGradient(0, cy - R, 0, cy + R); sg.addColorStop(0, v === V_FOUR ? '#1b1a22' : '#ffffff'); sg.addColorStop(1, v === V_FOUR ? '#050409' : '#e8e4da'); g.fillStyle = sg; g.fill(); g.restore();
  let txt = label(v), ink = col ? col.dk : v === V_FOUR ? '#f3d27a' : '#2b2340';
  if (v === V_WILD) suit(g, -1, cx, cy + h * .01, R * .5, '', '');
  else { g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + (txt.length > 1 ? w * .25 : w * .32) + 'px Georgia,"Times New Roman",serif'; g.fillText(txt, cx, cy + h * .02) }
  // Angoli
  let cs = w * .15;
  for (let k = 0; k < 2; k++) {
    g.save(); if (k) { g.translate(w, h); g.rotate(Math.PI) }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + cs * (txt.length > 1 ? .85 : 1.1) + 'px Georgia,serif';
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = w * .02; g.fillText(txt, b + cs * .8, b + cs * .85); g.shadowBlur = 0;
    suit(g, col ? c : -1, b + cs * .8, b + cs * 1.95, cs * .55, '#fff', col ? col.dk : '#121019');
    g.restore();
  }
  if (v >= 10 && w >= 46) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 ' + w * .075 + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(NAMES[v].toUpperCase(), cx, h * .86) }
  // Lucentezza e grana della carta
  g.save(); rr(g, 0, 0, w, h, r); g.clip();
  let gloss = g.createLinearGradient(0, 0, w * .8, h * .6); gloss.addColorStop(0, 'rgba(255,255,255,.28)'); gloss.addColorStop(.45, 'rgba(255,255,255,.05)'); gloss.addColorStop(.46, 'rgba(255,255,255,0)'); g.fillStyle = gloss; g.fillRect(0, 0, w, h);
  g.restore(); g.save(); rr(g, 0, 0, w, h, r); g.clip(); grainOver(g, 0, 0, w, h, .06); g.restore();
}
function paintBack(g, w, h) {
  let r = w * .09, b = w * .07;
  rr(g, 0, 0, w, h, r); g.fillStyle = '#f6f3ea'; g.fill(); g.lineWidth = Math.max(.6, w * .008); g.strokeStyle = 'rgba(60,50,40,.35)'; g.stroke();
  g.save(); rr(g, b, b, w - b * 2, h - b * 2, r * .6); g.clip();
  let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d2a5c'); gr.addColorStop(1, '#0e1533'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(214,180,98,.28)'; g.lineWidth = Math.max(.5, w * .007);
  for (let k = -8; k < 16; k++) { g.beginPath(); g.moveTo(k * w * .12, 0); g.lineTo(k * w * .12 + h * .7, h); g.stroke(); g.beginPath(); g.moveTo(k * w * .12 + h * .7, 0); g.lineTo(k * w * .12, h); g.stroke() }
  g.strokeStyle = 'rgba(214,180,98,.6)'; g.lineWidth = Math.max(.6, w * .012); rr(g, b * 1.8, b * 1.8, w - b * 3.6, h - b * 3.6, r * .4); g.stroke();
  g.restore();
  let cx = w / 2, cy = h * .46;
  g.fillStyle = '#0e1533'; g.beginPath(); g.ellipse(cx, cy, w * .3, w * .3, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(214,180,98,.7)'; g.lineWidth = Math.max(.6, w * .012); g.stroke();
  starPath(g, cx, cy, w * .22, w * .1); let sg = g.createLinearGradient(cx - w * .2, cy - w * .2, cx + w * .2, cy + w * .2); sg.addColorStop(0, '#fff1c2'); sg.addColorStop(.5, '#d6a74a'); sg.addColorStop(1, '#8c6421'); g.fillStyle = sg; g.fill();
  if (w >= 30) { g.fillStyle = '#d6b462'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + w * .1 + 'px Georgia,serif'; g.fillText('STAR CARD', cx, h * .82) }
  g.save(); rr(g, 0, 0, w, h, r); g.clip();
  let gloss = g.createLinearGradient(0, 0, w * .8, h * .6); gloss.addColorStop(0, 'rgba(255,255,255,.2)'); gloss.addColorStop(.45, 'rgba(255,255,255,.03)'); gloss.addColorStop(.46, 'rgba(255,255,255,0)'); g.fillStyle = gloss; g.fillRect(0, 0, w, h);
  grainOver(g, 0, 0, w, h, .06); g.restore();
}
const cache = new Map();
function cardImage(id, w, h, dpr) {
  w = Math.round(w); h = Math.round(h); let k = id + '|' + w + '|' + h + '|' + dpr, cv = cache.get(k);
  if (cv) return cv;
  if (cache.size > 400) cache.clear();
  cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  let g = cv.getContext('2d'); g.scale(dpr, dpr);
  if (id < 0) paintBack(g, w, h); else paintFace(g, id, w, h);
  cache.set(k, cv); return cv;
}
function blitCard(g, id, x, y, w, h, rot, dpr, alpha = 1, flipX = 1) {
  let img = cardImage(id, w, h, dpr);
  g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(flipX, 1); g.globalAlpha = alpha;
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = w * .14; g.shadowOffsetY = w * .05;
  g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
}

const css = `
.sc{max-width:1500px;margin:auto;color:#fff7ea}
.sc-head{display:none}
.sc-head h1{margin:2px 0 0;font-size:clamp(1.6rem,3.6vw,3.1rem);line-height:1;background:linear-gradient(180deg,#fff6d8,#ffd36a 50%,#ff7aa0);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(40,15,80,.6))}
.sc-head p{margin:5px 0 0;font-size:.86rem;color:#e6dcff;opacity:.9}
.sc-stage{position:relative;height:clamp(440px,calc(100dvh - 125px),940px);border-radius:26px;overflow:hidden;isolation:isolate;background:#160f38;border:2px solid rgba(255,214,120,.5);box-shadow:0 18px 50px rgba(0,0,0,.5);user-select:none;-webkit-user-select:none;touch-action:manipulation}
.sc-stage>canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.sc-top{position:absolute;z-index:3;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none}
.sc-chip{flex:none;display:grid;place-items:center;align-content:center;min-width:60px;padding:5px 10px;border-radius:15px;background:rgba(20,12,50,.62);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);border:1px solid rgba(255,220,160,.35)}
.sc-chip small{font-size:.55rem;letter-spacing:.14em;opacity:.8;font-weight:800}
.sc-chip b{font-size:1.25rem;line-height:1.05;color:#ffe7a6}
.sc-color b{display:flex;align-items:center;gap:5px;font-size:.9rem}.sc-color i{width:14px;height:14px;border-radius:50%;background:var(--c);box-shadow:0 0 10px var(--c)}
.sc-timer{position:relative;width:52px;height:52px;min-width:0;padding:0;border-radius:50%;background:conic-gradient(var(--tc,#ffd77a) var(--t,100%),rgba(255,255,255,.12) 0)}
.sc-timer:before{content:'';position:absolute;inset:5px;border-radius:50%;background:rgba(22,12,52,.92)}
.sc-timer b{position:relative;font-size:1.1rem}.sc-timer.low{--tc:#ff6b6b}
.sc-msg{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:7px 14px;border-radius:15px;background:rgba(20,12,50,.62);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);border:1px solid rgba(255,220,160,.35);font-weight:800;font-size:.9rem;line-height:1.2}
.sc-msg span{overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.sc-msg i{font-style:normal;font-size:1.25rem}
.sc-dock{position:absolute;z-index:4;left:8px;right:8px;bottom:8px;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.sc-btns{display:flex;gap:8px;pointer-events:auto}
.sc-btns button{font:inherit;font-weight:900;border:0;border-radius:14px;padding:8px 16px;min-height:40px;cursor:pointer;color:#2b1400;background:linear-gradient(180deg,#fff3c4,#ffc24a);box-shadow:0 4px 0 #a8650f,0 8px 16px rgba(0,0,0,.35)}
.sc-btns button:disabled{filter:grayscale(.8) brightness(.6);cursor:default}
.sc-btns button.pass{background:linear-gradient(180deg,#e9e4ff,#a99bff);color:#1d1250;box-shadow:0 4px 0 #5340b8,0 8px 16px rgba(0,0,0,.35)}
.sc-btns button.star{background:linear-gradient(180deg,#fff,#ffe36b 40%,#ff9f1c);animation:sc-pulse 1s infinite}
.sc-btns button.star.on{background:linear-gradient(180deg,#e9fff1,#5fe39a);color:#063d1c;box-shadow:0 4px 0 #18803f,0 0 22px rgba(120,255,170,.8);animation:none}
.sc-btns:empty{display:none}
.sc-hand{display:flex;justify-content:center;align-items:flex-end;max-width:100%;padding:12px 6px 2px;pointer-events:auto;overflow:visible}
.sc-hand button{position:relative;flex:none;padding:0;border:0;background:none;cursor:pointer;border-radius:10px;transition:transform .16s,filter .2s;margin-left:var(--ov,0px)}
.sc-hand button:first-child{margin-left:0}
.sc-hand button canvas{display:block;width:var(--cw);height:var(--ch);border-radius:calc(var(--cw)*.13);box-shadow:0 6px 14px rgba(0,0,0,.45)}
.sc-hand.mine button.sc-ok{transform:translateY(-12px)}
.sc-hand.mine button.sc-ok canvas{box-shadow:0 0 0 3px #fff6c9,0 0 20px rgba(255,230,140,.9),0 8px 16px rgba(0,0,0,.45)}
.sc-hand.mine button.sc-ok:hover{transform:translateY(-20px) scale(1.04);z-index:5}
.sc-hand.mine button.sc-no{filter:brightness(.62) saturate(.75)}
.sc-hand button.new{animation:sc-new .5s ease-out}
.sc-hand button:disabled{cursor:default;opacity:1;background:none}
.sc-tag{pointer-events:none;padding:4px 12px;border-radius:12px;background:rgba(20,12,50,.7);font-weight:800;font-size:.8rem;border:1px solid rgba(255,220,160,.3)}
.sc-tag:empty{display:none}
.sc-banner{position:absolute;z-index:6;left:50%;top:40%;transform:translate(-50%,-50%);padding:12px 26px;border-radius:20px;background:linear-gradient(180deg,rgba(255,250,232,.97),rgba(255,214,128,.97));color:#3a1406;font-size:clamp(1.05rem,3.2vw,2rem);font-weight:1000;text-align:center;box-shadow:0 12px 36px rgba(0,0,0,.45);pointer-events:none;display:none;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.sc-banner.show{display:block;animation:sc-pop .35s cubic-bezier(.2,1.6,.4,1)}
.sc-banner.bad{background:linear-gradient(180deg,#ffe6e0,#ff9a86);color:#5a1406}.sc-banner.good{background:linear-gradient(180deg,#efffe6,#8ff0a8);color:#0c3d1a}.sc-banner.star{background:linear-gradient(180deg,#fffbe0,#ffd84a);color:#5a3300}
.sc-pick{position:absolute;inset:0;z-index:7;display:none;place-items:center;align-content:center;gap:12px;background:rgba(10,6,28,.62);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
.sc-pick.show{display:grid}.sc-pick h3{margin:0;font-size:1.3rem;text-align:center}
.sc-pick div{display:grid;grid-template-columns:repeat(2,minmax(110px,150px));gap:10px}
.sc-pick button{font:inherit;font-weight:900;font-size:1rem;color:#fff;border:3px solid #fff;border-radius:18px;min-height:74px;cursor:pointer;background:linear-gradient(160deg,var(--lt),var(--c) 50%,var(--dk));box-shadow:0 6px 0 var(--dk),0 10px 20px rgba(0,0,0,.4);text-shadow:0 2px 0 rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
.sc-pick button canvas{width:30px;height:30px}
.sc-pick .x{grid-column:1/-1;min-height:40px;background:rgba(255,255,255,.12);box-shadow:none;border-width:1px;font-size:.85rem}
.sc-btns button.spy{background:linear-gradient(180deg,#e6fbff,#7fd6f2);color:#06303d;box-shadow:0 4px 0 #2a7f99,0 8px 16px rgba(0,0,0,.35)}
.sc-left.fin{background:rgba(120,30,40,.75);border-color:#ffb3a0}
.sc-over{position:absolute;inset:0;z-index:7;display:none;place-items:center;align-content:center;gap:12px;padding:14px;background:rgba(10,6,20,.66);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
.sc-over.show{display:grid}.sc-over h3{margin:0;text-align:center;font-size:1.2rem}
.sc-over>div{display:flex;flex-wrap:wrap;justify-content:center;gap:9px;max-width:620px}
.sc-over button{font:inherit;font-weight:800;color:#2b1400;border:0;border-radius:14px;padding:10px 16px;min-height:44px;cursor:pointer;background:linear-gradient(180deg,#fff3c4,#ffc24a);box-shadow:0 4px 0 #a8650f;display:flex;flex-direction:column;align-items:center}
.sc-over button small{font-weight:600;font-size:.72rem;opacity:.75}
.sc-over button.go{background:linear-gradient(180deg,#e9fff1,#5fe39a);color:#063d1c;box-shadow:0 4px 0 #18803f}
.sc-over button.card{background:rgba(255,255,255,.1);box-shadow:none;border:2px solid rgba(255,255,255,.25);color:#fff;gap:6px;padding:10px}.sc-over button.card.ok{border-color:#7dffb0;box-shadow:0 0 18px rgba(125,255,176,.45)}.sc-over button.card canvas{width:70px;height:102px}
.sc-over button.x{background:rgba(255,255,255,.14);color:#fff;box-shadow:none;border:1px solid rgba(255,255,255,.3)}
.sc-peek{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;max-width:560px}.sc-peek canvas{width:46px;height:67px}
.sc-recap li{flex-wrap:wrap}.sc-flip{flex-basis:100%;display:flex;flex-wrap:wrap;gap:3px;padding-left:44px}.sc-flip canvas{width:22px;height:32px}
.sc-recap{position:absolute;inset:0;z-index:8;display:none;place-items:center;align-content:center;gap:12px;padding:18px;background:radial-gradient(circle at 50% 35%,rgba(60,30,110,.75),rgba(10,6,28,.92))}
.sc-recap.show{display:grid}
.sc-recap h2{margin:0;font-size:clamp(2.2rem,8vw,4.8rem);letter-spacing:.08em;line-height:1;background:linear-gradient(180deg,#fff8dc,#ffcf5c 50%,#ff7aa0);-webkit-background-clip:text;background-clip:text;color:transparent;animation:sc-zoom .7s cubic-bezier(.2,1.5,.4,1) both}
.sc-recap ol{list-style:none;margin:0;padding:0;display:grid;gap:7px;width:min(460px,100%)}
.sc-recap li{display:flex;align-items:center;gap:10px;padding:6px 12px 6px 6px;border-radius:16px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-left:5px solid var(--ink);opacity:0;animation:sc-in .45s ease-out forwards;animation-delay:var(--d)}
.sc-recap li.me{background:rgba(255,215,122,.2)}
.sc-recap li>span{width:34px;text-align:center;font-size:1.4rem;font-weight:1000}
.sc-recap li .av{width:40px;height:40px;border-radius:50%;overflow:hidden;flex:none;background:radial-gradient(circle at 40% 35%,#fff,var(--ink));display:grid;place-items:center}
.sc-recap li .av img{width:100%;height:100%;object-fit:cover;object-position:50% 12%}
.sc-recap li b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sc-recap li em{font-style:normal;font-size:.78rem;opacity:.88;white-space:nowrap}
@keyframes sc-pop{from{transform:translate(-50%,-50%) scale(.55);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes sc-zoom{from{transform:scale(2.2);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes sc-in{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}
@keyframes sc-new{from{transform:translateY(-60px) scale(.7);opacity:0}}
@keyframes sc-pulse{50%{transform:scale(1.08)}}
@media(max-width:760px){
 .sc-head{display:none}
 .sc-stage{height:clamp(440px,calc(100dvh - 96px),900px);border-radius:20px}
 .sc-msg{font-size:.76rem;padding:6px 10px}.sc-chip{min-width:48px;padding:4px 8px}.sc-chip b{font-size:1.05rem}.sc-timer{width:46px;height:46px}
 .sc-btns button{padding:6px 12px;min-height:36px;font-size:.85rem}
 .sc-left{display:none}.sc-color{min-width:0}.sc-color small{display:none}
}
@media(max-height:540px) and (orientation:landscape){
 .sc-head{display:none}
 .sc-stage{height:calc(100dvh - 16px);min-height:300px;border-radius:16px}
 .sc-top{top:6px;left:6px;right:6px}.sc-chip{min-width:44px;padding:2px 7px}.sc-chip b{font-size:.95rem}.sc-timer{width:40px;height:40px}.sc-msg{font-size:.72rem;padding:4px 10px}
 .sc-dock{bottom:4px;gap:3px}.sc-hand{padding-top:10px}.sc-btns button{min-height:32px;padding:4px 12px;font-size:.8rem}
 .sc-banner{font-size:1rem;top:45%}
 .sc-dock{flex-direction:row;justify-content:center;align-items:flex-end;gap:10px}.sc-tag{position:absolute;bottom:100%;left:50%;transform:translateX(-50%)}.sc-btns{flex-direction:column;padding-bottom:4px}
}
`;

function seatInfo(v) {
  let d = v.r.mini.cards, n = d.ids.length, me = d.ids.indexOf(v.ctx.uid), base = me < 0 ? 0 : me;
  return id => (d.ids.indexOf(id) - base + n) % n;
}
export function cardsView(r, ctx) {
  let d = r.mini.cards;
  if (!view || view.key !== r.mini.cardsKey || !view.stage.isConnected) {
    cardsDispose();
    if (!document.getElementById('sc-style')) { let st = document.createElement('style'); st.id = 'sc-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = '<section class="sc"><header class="sc-head"><div><small class="eyebrow">STAR PARTY · SALOTTO DELLE STELLE</small><h1>Star Card</h1><p>Stesso colore o stesso valore. Resta senza carte prima degli altri: l’ultimo con le carte in mano arriva ultimo!</p></div></header>'
      + '<div class="sc-stage"><canvas></canvas><div class="sc-top"><div class="sc-chip sc-color"><small>COLORE</small><b><i></i><span></span></b></div><div class="sc-chip sc-timer"><b>20</b></div><div class="sc-msg"><i>🃏</i><span></span></div><div class="sc-chip sc-left"><small>IN GIOCO</small><b>0</b></div></div>'
      + '<div class="sc-banner"></div><div class="sc-dock"><div class="sc-tag"></div><div class="sc-btns"></div><div class="sc-hand"></div></div><div class="sc-pick"><h3>Scegli il nuovo colore</h3><div></div></div><div class="sc-over"></div><div class="sc-recap"></div></div></section>';
    let stage = ctx.app.querySelector('.sc-stage'), canvas = stage.querySelector('canvas');
    let maxK = d.ev.reduce((a, e) => Math.max(a, e.k), 0);
    let v = view = { r, ctx, key: r.mini.cardsKey, stage, canvas, g: canvas.getContext('2d'), imgs: {}, sent: false, lastFrame: 0, w: 0, h: 0, dpr: 1, bg: null, fly: [], seenK: maxK, pile: [], star: false, bannerUntil: 0, handKey: '', btnKey: '', seenHand: null, pickCard: -1 };
    let pr = rng(7);
    v.pile = d.pile.slice(-5).map(id => ({ id, rot: (pr() - .5) * .5, dx: (pr() - .5) * 10, dy: (pr() - .5) * 8, at: 0 }));
    for (let id of d.ids) {
      let char = ctx.roster[r.players[id]?.char], img = null;
      if (char?.img) {
        img = new Image(); img.decoding = 'async';
        img.onerror = () => { if (char.marbleImg && img.src !== char.marbleImg) img.src = char.marbleImg; else img.failed = true };
        img.src = char.img;
      }
      v.imgs[id] = { img, icon: char?.icon || '★', src: char?.img || '' };
    }
    v.onKey = e => {
      if (view !== v || e.repeat || /input|textarea/i.test(e.target?.tagName || '')) return;
      if (e.code === 'Space' || e.key === 'd' || e.key === 'D') { let b = v.stage.querySelector('.sc-btns .draw,.sc-btns .pass'); if (b && !b.disabled) { e.preventDefault(); b.click() } }
      if (e.key === 's' || e.key === 'S') v.stage.querySelector('.sc-btns .star')?.click();
    };
    addEventListener('keydown', v.onKey);
    canvas.addEventListener('pointerdown', e => {
      let G = v.geo; if (!G) return; let q = canvas.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top;
      if (Math.abs(x - G.deckX) < G.cw * .7 && Math.abs(y - G.cy) < G.ch * .7) v.stage.querySelector('.sc-btns .draw')?.click();
    });
    let pick = stage.querySelector('.sc-pick div');
    SC_COLORS.forEach((c, i) => {
      let b = document.createElement('button'); b.style.cssText = `--c:${c.hex};--lt:${c.lt};--dk:${c.dk}`;
      let ic = document.createElement('canvas'); ic.width = ic.height = 60; let g = ic.getContext('2d'); suit(g, i, 30, 30, 26, '#fff', c.hex);
      b.append(ic, document.createTextNode(c.name)); b.onclick = () => choose(v, i); pick.append(b);
    });
    let x = document.createElement('button'); x.className = 'x'; x.textContent = 'Annulla'; x.onclick = () => { v.pickCard = -1; stage.querySelector('.sc-pick').classList.remove('show') }; pick.append(x);
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
    if (innerHeight < 560) requestAnimationFrame(() => stage.scrollIntoView({ block: 'end' }));
    let tick = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) cardsDispose(); return }
      v.raf = requestAnimationFrame(tick);
      if (ts - v.lastFrame < 30) return;
      v.lastFrame = ts; frame(v);
    };
    v.raf = requestAnimationFrame(tick);
  }
  view.r = r; view.ctx = ctx; hud(view);
}

async function send(v, a) {
  let d = v.r.mini.cards; if (v.sent) return; v.sent = true; v.handKey = ''; v.btnKey = '';
  try { await v.ctx.send({ ...a, key: v.r.mini.cardsKey, serial: d.serial }) }
  finally { v.sent = false; v.handKey = ''; v.btnKey = ''; if (view === v) hud(v) }
}
function choose(v, color) {
  let card = v.pickCard; v.pickCard = -1; v.stage.querySelector('.sc-pick').classList.remove('show');
  if (card < 0) return; let star = v.star; v.star = false;
  send(v, { type: 'cardsPlay', card, color, star });
}
function tapCard(v, card) {
  let d = v.r.mini.cards, me = v.ctx.uid;
  if (!myTurn(v) || !cardsPlayable(d, card) || d.phase === 'drawn' && card !== d.drawn) return;
  if (isWild(card)) { v.pickCard = card; v.stage.querySelector('.sc-pick').classList.add('show'); return }
  let dups = perkOf(d, me) === 'dup' && cardOf(card).v <= 9 ? d.hands[me].filter(c => c !== card && cardOf(c).v === cardOf(card).v) : [];
  if (dups.length) { openDup(v, card, dups); return }
  let star = v.star; v.star = false; send(v, { type: 'cardsPlay', card, color: -1, star });
}
// STAR! serve quando una giocata possibile lascia una sola carta (con i doppioni anche da 3 o più).
function starNeeded(v, any = false) {
  let d = v.r.mini.cards, me = v.ctx.uid, hand = d.hands[me] || [];
  if (!d.ids.includes(me) || hand.length < 2) return false;
  let ok = hand.filter(c => cardsPlayable(d, c) && (d.phase !== 'drawn' || c === d.drawn));
  if (!ok.length && !any) return false;
  if (hand.length === 2) return true;
  return perkOf(d, me) === 'dup' && (any ? hand : ok).some(c => cardOf(c).v <= 9 && hand.filter(x => cardOf(x).v === cardOf(c).v).length === hand.length - 1);
}
function overlay(v, cls, title, items) {
  let o = v.stage.querySelector('.sc-over'); o.className = 'sc-over show ' + cls; o.replaceChildren();
  let h = document.createElement('h3'); h.textContent = title; o.append(h);
  let box = document.createElement('div'); o.append(box);
  for (let [label, fn, extra] of items) { let b = document.createElement('button'); if (extra) b.className = extra; b.innerHTML = label; b.onclick = () => { closeOver(v); fn?.() }; box.append(b) }
  return o;
}
function closeOver(v) { let o = v.stage.querySelector('.sc-over'); o.className = 'sc-over'; o.replaceChildren(); v.peekUntil = 0 }
function openDup(v, card, dups) {
  let d = v.r.mini.cards, n = dups.length, name = cardName(card);
  overlay(v, 'dup', '♻️ Più butto e meglio è', [
    ['Solo ' + esc(name), () => { let star = v.star; v.star = false; send(v, { type: 'cardsPlay', card, color: -1, star }) }],
    ['Butta anche ' + (n === 1 ? 'il doppione' : 'i ' + n + ' doppioni') + '<small>' + esc(name) + ' resta in cima</small>', () => { let star = v.star; v.star = false; send(v, { type: 'cardsPlay', card, color: -1, star, extra: dups }) }, 'go'],
    ['Annulla', null, 'x']
  ]);
}
function openSpy(v) {
  let { r, ctx } = v, d = r.mini.cards, me = ctx.uid;
  overlay(v, 'spy', '👁️ Di chi vuoi vedere le carte?', [...left(d).filter(id => id !== me).map(id => [esc(r.players[id]?.name || 'Concorrente') + '<small>' + d.hands[id].length + ' carte</small>', async () => {
    if (v.sent) return; v.sent = true;
    try { let ok = await ctx.send({ type: 'cardsSpy', target: id, key: r.mini.cardsKey }); if (ok !== null) peek(v, id) } finally { v.sent = false; v.btnKey = ''; if (view === v) hud(v) }
  }]), ['Annulla', null, 'x']]);
}
function peek(v, id) {
  let { r, ctx } = v, d = r.mini.cards, o = overlay(v, 'peek', '👁️ Le carte di ' + esc(r.players[id]?.name || 'Concorrente'), [['Chiudi', null, 'x']]), row = document.createElement('div'); row.className = 'sc-peek';
  for (let c of sortHand(d.hands[id] || [])) { let cv = cardImage(c, 46, 67, 2), cp = document.createElement('canvas'); cp.width = cv.width; cp.height = cv.height; cp.getContext('2d').drawImage(cv, 0, 0); row.append(cp) }
  o.insertBefore(row, o.lastChild); v.peekUntil = ctx.now() + SPY_MS;
}
// Ci ripenso: due carte pescate, se ne tiene una.
function openKeep(v) {
  let { r, ctx } = v, d = r.mini.cards, o = overlay(v, 'keep', '🔁 Ci ripenso: quale carta tieni?', []), box = o.lastChild;
  for (let c of d.choice) {
    let b = document.createElement('button'), cv = cardImage(c, 70, 102, 2), cp = document.createElement('canvas'); b.className = 'card' + (cardsPlayable(d, c) ? ' ok' : '');
    cp.width = cv.width; cp.height = cv.height; cp.getContext('2d').drawImage(cv, 0, 0); b.append(cp);
    let sm = document.createElement('small'); sm.textContent = cardsPlayable(d, c) ? 'Si può giocare' : cardPoints(c).toString().replace('.', ',') + ' punti'; b.append(sm);
    b.onclick = () => { closeOver(v); send(v, { type: 'cardsKeep', card: c }) }; box.append(b);
  }
}
function myTurn(v) {
  let { r, ctx } = v, d = r.mini.cards, now = ctx.now();
  return ['turn', 'drawn'].includes(d.phase) && d.turn === ctx.uid && !r.players[ctx.uid]?.cpu && now >= d.at - 100 && now < d.until && !v.sent;
}
// In Plus la ruota dei vantaggi si gira dopo l'arrivo al tavolo: il resto dell'intro slitta di WHEEL_MS.
function itime(d, raw) { return !d.plus || raw < SIT_MS ? raw : raw < SIT_MS + WHEEL_MS ? SIT_MS : raw - WHEEL_MS }
function wheelT(d, raw) { return d.plus && d.phase === 'intro' && raw >= SIT_MS && raw < SIT_MS + WHEEL_MS ? (raw - SIT_MS) / WHEEL_MS : -1 }
function introDealt(d, idx, t) {
  let n = d.ids.length, step = DEAL_SPAN / (CARDS_HAND * n), c = 0;
  for (let j = 0; j < handSize(d, d.ids[idx]); j++) if (t >= DEAL0 + (j * n + idx) * step + FLY_MS * .8) c++;
  return c;
}
function sortHand(h) { return h.slice().sort((a, b) => { let x = cardOf(a), y = cardOf(b); return ((x.c < 0 ? 9 : x.c) - (y.c < 0 ? 9 : y.c)) || x.v - y.v || a - b }) }

// ---------- HUD ----------
function hud(v) {
  let { r, ctx } = v, d = r.mini.cards, now = ctx.now(), st = v.stage, me = ctx.uid, inGame = d.ids.includes(me);
  let intro = d.phase === 'intro', raw = now - r.mini.startsAt, t = itime(d, raw), wt = wheelT(d, raw), mine = myTurn(v), hand = inGame ? d.hands[me] : [], perk = SC_PERKS[perkOf(d, me)];
  let col = SC_COLORS[d.color] || SC_COLORS[0];
  let cc = st.querySelector('.sc-color'); cc.style.visibility = intro && t < FLIP0 ? 'hidden' : ''; cc.querySelector('i').style.setProperty('--c', col.hex); cc.querySelector('span').textContent = col.name;
  let lc = st.querySelector('.sc-left'), lt = d.fin ? 'ULTIMI GIRI' : 'IN GIOCO', lv = d.fin ? Math.min(CARDS_GIRI, (d.fin.turns[left(d).includes(me) ? me : left(d)[0]] || 0)) + '/' + CARDS_GIRI : String(left(d).length);
  if (lc.dataset.k !== lt + lv) { lc.dataset.k = lt + lv; lc.querySelector('small').textContent = lt; lc.querySelector('b').textContent = lv; lc.classList.toggle('fin', !!d.fin) }
  let timer = st.querySelector('.sc-timer'), human = !r.players[d.turn]?.cpu && ['turn', 'drawn', 'choose'].includes(d.phase), rem = Math.max(0, d.until - Math.max(now, d.at));
  if (human && now >= d.at) { timer.style.visibility = ''; timer.querySelector('b').textContent = Math.ceil(rem / 1000); timer.style.setProperty('--t', clamp(rem / (d.phase !== 'turn' ? DRAWN_MS : TURN_MS), 0, 1) * 100 + '%'); timer.classList.toggle('low', rem < 5000) }
  else timer.style.visibility = 'hidden';
  let name = id => r.players[id]?.name || 'Concorrente', icon, msg, place = d.out.indexOf(me);
  if (wt >= 0) { let land = wt > .72; icon = land ? perk?.icon || '🎡' : '🎡'; msg = land ? (perk ? 'Il tuo vantaggio: ' + perk.name + ' — ' + perk.desc : 'Ognuno riceve un vantaggio!') : 'Gira la ruota dei vantaggi…' }
  else if (intro) { icon = t < SIT_MS ? '🪑' : t < DEAL0 ? '🔀' : t < FLIP0 ? '🃏' : '✨'; msg = t < SIT_MS ? 'Tutti al tavolo delle stelle!' : t < DEAL0 ? 'Il mazzo si mescola…' : t < FLIP0 ? (d.plus && Object.values(d.perks || {}).includes('sprint') ? 'Si distribuiscono le Star Card…' : 'Si distribuiscono 9 Star Card a testa…') : 'Prima carta scoperta: si parte!' }
  else if (d.phase === 'recap') { icon = '🏁'; msg = 'Partita conclusa!' }
  else if (place >= 0) { icon = '🏆'; msg = 'Hai finito le carte: ' + (place + 1) + '° posto! Guarda gli altri.' }
  else if (d.phase === 'choose' && d.turn === me) { icon = '🔁'; msg = 'Ci ripenso: scegli quale delle due carte tenere.' }
  else if (d.phase === 'choose') { icon = '🔁'; msg = name(d.turn) + ' sceglie quale carta tenere…' }
  else if (mine) { icon = '👉'; msg = d.phase === 'drawn' ? 'Hai pescato una carta giocabile: giocala o passa.' : starNeeded(v) && !v.star ? 'Tocca a te! Hai 2 carte: premi STAR! prima di giocare.' : 'Tocca a te! Stesso colore o stesso valore.' }
  else if (d.turn === me && now < d.at) { icon = '⏳'; msg = 'Sta per toccare a te…' }
  else { icon = '🤔'; msg = name(d.turn) + ' sta giocando…' }
  let mk = icon + msg;
  if (v.msgKey !== mk) { v.msgKey = mk; st.querySelector('.sc-msg i').textContent = icon; st.querySelector('.sc-msg span').textContent = msg }
  // Pulsanti
  let btns = st.querySelector('.sc-btns'), canStar = mine && starNeeded(v), spies = d.spies?.[me] || 0, canSpy = spies > 0 && left(d).includes(me) && ['turn', 'drawn'].includes(d.phase), bk = [d.serial, d.phase, mine, canStar, v.star, inGame && place < 0, spies, canSpy, v.sent].join(':');
  if (v.btnKey !== bk) {
    v.btnKey = bk; btns.replaceChildren();
    if (inGame && place < 0 && !intro && d.phase !== 'recap') {
      if (d.phase === 'drawn' && mine) { let b = document.createElement('button'); b.className = 'pass'; b.textContent = '⏭ Passa'; b.onclick = () => send(v, { type: 'cardsPass' }); btns.append(b) }
      else { let b = document.createElement('button'); b.className = 'draw'; b.textContent = 'Pesca'; b.disabled = !mine || d.phase !== 'turn'; b.onclick = () => { if (myTurn(v) && d.phase === 'turn') send(v, { type: 'cardsDraw' }) }; btns.append(b) }
      if (canStar) { let b = document.createElement('button'); b.className = 'star' + (v.star ? ' on' : ''); b.textContent = v.star ? '⭐ STAR! detto' : '⭐ STAR!'; b.onclick = () => { v.star = true; v.btnKey = ''; v.msgKey = ''; hud(v) }; btns.append(b) }
      if (canSpy) { let b = document.createElement('button'); b.className = 'spy'; b.textContent = '👁️ Spia (' + spies + ')'; b.onclick = () => openSpy(v); btns.append(b) }
    }
  }
  if (!canStar && !starNeeded(v, true)) v.star = false;
  let tag = st.querySelector('.sc-tag'), tg = !inGame ? '👀 Spettatore' : place >= 0 ? '🏆 ' + (place + 1) + '° posto' : intro ? '' : (perk && wt < 0 ? perk.icon + ' ' + perk.name + ' · ' : '') + 'Le tue carte valgono ' + fmtPts(handPoints(hand)) + ' punti';
  if (tag.textContent !== tg) { tag.textContent = tg; tag.title = perk ? perk.desc : '' }
  // Mano
  let shown = intro ? hand.slice(0, introDealt(d, d.ids.indexOf(me), t)) : hand, sorted = sortHand(shown);
  let hk = [sorted.join(','), mine, d.phase, d.drawn, d.color, d.pile[d.pile.length - 1], v.w, v.h].join(':');
  if (v.handKey !== hk) {
    v.handKey = hk;
    let box = st.querySelector('.sc-hand'), small = v.h < 560 || v.w < 520, cw = clamp(Math.min(v.w * .14, v.h * .12), small ? 46 : 58, 92), ch = cw * 1.45;
    if (v.h < 420) { cw = clamp(v.h * .15, 38, 60); ch = cw * 1.45 }
    let avail = v.w - 24, ov = sorted.length > 1 ? Math.min(6, (avail - cw) / (sorted.length - 1) - cw) : 0;
    box.style.setProperty('--cw', cw + 'px'); box.style.setProperty('--ch', ch + 'px'); box.classList.toggle('mine', mine);
    let prev = v.seenHand || new Set(); box.replaceChildren();
    for (let c of sorted) {
      let b = document.createElement('button'), ok = mine && cardsPlayable(d, c) && (d.phase !== 'drawn' || c === d.drawn);
      b.className = ok ? 'sc-ok' : mine ? 'sc-no' : ''; if (v.seenHand && !prev.has(c)) b.classList.add('new');
      b.style.setProperty('--ov', Math.min(0, ov) + 'px'); b.disabled = !ok; b.setAttribute('aria-label', cardName(c));
      let cv = cardImage(c, cw, ch, Math.min(devicePixelRatio || 1, 2)), copy = document.createElement('canvas'); copy.width = cv.width; copy.height = cv.height; copy.getContext('2d').drawImage(cv, 0, 0);
      b.append(copy); b.onclick = () => tapCard(v, c); box.append(b);
    }
    v.seenHand = new Set(sorted); v.geo = null;
  }
  // Conclusione
  let recap = st.querySelector('.sc-recap');
  if (d.phase === 'recap' && now >= d.at && !recap.classList.contains('show')) {
    let medal = ['🥇', '🥈', '🥉'], rows = d.rows || cardsRows(r, d);
    recap.innerHTML = '<h2>CONCLUSIONE</h2><ol>' + rows.map((x, i) => '<li class="' + (x.id === me ? 'me' : '') + '" style="--ink:' + ctx.color(x.id) + ';--d:' + (600 + i * 170) + 'ms"><span>' + (medal[i] || (i + 1) + '°') + '</span>' + avatarHTML(v, x.id) + '<b>' + esc(name(x.id)) + (x.id === me ? ' (tu)' : '') + '</b><em>' + esc(cardsDetail(x)) + '</em>' + (x.arrived ? '' : '<i class="sc-flip" data-id="' + esc(x.id) + '"></i>') + '</li>').join('') + '</ol>';
    for (let el of recap.querySelectorAll('.sc-flip')) { let x = rows.find(q => q.id === el.dataset.id); for (let c of (x?.hand || []).slice(0, 14)) { let cv = cardImage(c, 22, 32, 2), cp = document.createElement('canvas'); cp.width = cv.width; cp.height = cv.height; cp.getContext('2d').drawImage(cv, 0, 0); el.append(cp) } }
    recap.classList.add('show'); ctx.sfx?.('win');
  } else if (d.phase !== 'recap') recap.classList.remove('show');
  if (!mine && v.pickCard >= 0) { v.pickCard = -1; st.querySelector('.sc-pick').classList.remove('show') }
  let ov = st.querySelector('.sc-over');
  if (d.phase === 'choose' && d.turn === me && !ov.classList.contains('keep')) openKeep(v);
  if (ov.classList.contains('keep') && (d.phase !== 'choose' || d.turn !== me)) closeOver(v);
  if (ov.classList.contains('peek') && v.peekUntil && now > v.peekUntil) closeOver(v);
  if (ov.classList.contains('dup') && !mine) closeOver(v);
  if (ov.classList.contains('spy') && (d.phase === 'recap' || !(d.spies?.[me] > 0))) closeOver(v);
}
function cardName(c) { let x = cardOf(c); return x.c < 0 ? NAMES[x.v] : SC_COLORS[x.c].name + ' ' + (x.v <= 9 ? x.v : NAMES[x.v]) }
function avatarHTML(v, id) { let a = v.imgs[id]; return '<span class="av">' + (a?.src ? '<img src="' + esc(a.src) + '" alt="">' : esc(a?.icon || '★')) + '</span>' }

// ---------- Geometria ----------
function resize(v) {
  let w = v.stage.clientWidth, h = v.stage.clientHeight;
  if (!w || !h) return;
  v.dpr = Math.min(devicePixelRatio || 1, 2); v.w = w; v.h = h;
  v.canvas.width = Math.round(w * v.dpr); v.canvas.height = Math.round(h * v.dpr);
  v.geo = null; v.bg = null; v.handKey = '';
}
function geometry(v) {
  let s = v.stage.getBoundingClientRect(), top = v.stage.querySelector('.sc-top').getBoundingClientRect(), hand = v.stage.querySelector('.sc-dock').getBoundingClientRect(), hh = v.stage.querySelector('.sc-hand').getBoundingClientRect();
  let t = top.bottom - s.top + 6, b = (hh.height ? hand.top - s.top : v.h - 120) - 4, W = v.w, H = Math.max(120, b - t), n = v.r.mini.cards.ids.length;
  let portrait = W < H * 1.05, size = clamp(Math.min(W, H) * (n > 5 ? .1 : .12), 30, 78);
  let rx = Math.min(W * (portrait ? .33 : .3), H * (portrait ? .7 : .9)), ry = Math.min(H * (portrait ? .3 : .27), rx * (portrait ? .95 : .5));
  let cx = W / 2, cy = t + H * .5 + size * .05;
  let sx = Math.min(rx + size * 1.05, W / 2 - size * .62), sy = Math.min(ry + size * .95, H / 2 - size * .2);
  let cw = clamp(rx * .26, 34, 92), ch = cw * 1.45;
  return { t, b, W, H, cx, cy, rx, ry, sx, sy, size, cw, ch, deckX: cx - cw * .85, pileX: cx + cw * .75, portrait };
}
function seatPos(v, G, rel, n) {
  let a = Math.PI / 2 + rel * Math.PI * 2 / n, x = G.cx + Math.cos(a) * G.sx, y = G.cy + Math.sin(a) * G.sy;
  let depth = (Math.sin(a) + 1) / 2, s = G.size * (.82 + depth * .22);
  return { x, y, s, a, depth };
}
function paintBackground(v) {
  let G = v.geo, cv = document.createElement('canvas'); cv.width = v.canvas.width; cv.height = v.canvas.height;
  let g = cv.getContext('2d'), W = v.w, H = v.h, rnd = rng(42);
  g.scale(v.dpr, v.dpr);
  let hz = clamp(G.cy - G.sy - G.size * 1.1, H * .08, H * .45);
  // Parete: carta da parati a righe e boiserie in legno
  let wall = g.createLinearGradient(0, 0, 0, hz); wall.addColorStop(0, '#1d2b2a'); wall.addColorStop(1, '#2e403a'); g.fillStyle = wall; g.fillRect(0, 0, W, hz);
  for (let x = 0; x < W; x += 18) { g.fillStyle = 'rgba(255,240,200,.035)'; g.fillRect(x, 0, 8, hz) }
  let pan = Math.min(hz * .45, 60), wood = g.createLinearGradient(0, hz - pan, 0, hz); wood.addColorStop(0, '#5a3a22'); wood.addColorStop(1, '#3a2414');
  g.fillStyle = wood; g.fillRect(0, hz - pan, W, pan); g.fillStyle = 'rgba(255,220,170,.25)'; g.fillRect(0, hz - pan, W, 2);
  for (let x = 20; x < W; x += 110) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.5; g.strokeRect(x, hz - pan + 8, 90, pan - 16) }
  // Quadri alle pareti (cornici dorate con cielo stellato)
  for (let k of [-1, 1]) {
    let fw = Math.min(W * .14, 150), fh = Math.min(fw * .7, hz - pan - 18), fx = W / 2 + k * W * .32 - fw / 2, fy = Math.max(6, (hz - pan - fh) / 2);
    if (fh > 24) { g.fillStyle = '#b08433'; g.fillRect(fx - 5, fy - 5, fw + 10, fh + 10); let sky = g.createLinearGradient(0, fy, 0, fy + fh); sky.addColorStop(0, '#0d1638'); sky.addColorStop(1, '#3d2a5e'); g.fillStyle = sky; g.fillRect(fx, fy, fw, fh); for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(255,245,220,' + (.3 + rnd() * .7) + ')'; g.fillRect(fx + rnd() * fw, fy + rnd() * fh, 1.2, 1.2) } }
  }
  grainOver(g, 0, 0, W, hz, .05);
  // Pavimento a listoni in prospettiva
  let fl = g.createLinearGradient(0, hz, 0, H); fl.addColorStop(0, '#4a2e1a'); fl.addColorStop(1, '#7a4c2a'); g.fillStyle = fl; g.fillRect(0, hz, W, H - hz);
  let vx = W / 2, vy = hz - H * 1.2;
  for (let i = -40; i <= 40; i++) { let xb = W / 2 + i * 46; g.strokeStyle = 'rgba(20,10,4,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(vx + (xb - vx) * ((hz - vy) / (H - vy)), hz); g.lineTo(xb, H); g.stroke() }
  for (let y = hz + 6, s = 6; y < H; s *= 1.18, y += s) { g.strokeStyle = 'rgba(20,10,4,.18)'; g.beginPath(); for (let x = (rnd() * 46) % 46; x < W; x += 92) { g.moveTo(x, y); g.lineTo(x + 40, y) } g.stroke() }
  grainOver(g, 0, hz, W, H - hz, .07);
  // Tappeto
  let rx = G.sx * 1.32, ry = G.sy * 1.42, ty = G.cy + G.ry * .2;
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(G.cx, ty + 4, rx, ry, 0, 0, 7); g.fill();
  let rug = g.createRadialGradient(G.cx, ty, 0, G.cx, ty, rx); rug.addColorStop(0, '#7a1f2b'); rug.addColorStop(1, '#4f1219'); g.fillStyle = rug; g.beginPath(); g.ellipse(G.cx, ty, rx, ry, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(214,170,90,.55)'; g.lineWidth = 3; g.beginPath(); g.ellipse(G.cx, ty, rx * .94, ry * .92, 0, 0, 7); g.stroke();
  g.lineWidth = 1; g.beginPath(); g.ellipse(G.cx, ty, rx * .9, ry * .87, 0, 0, 7); g.stroke();
  g.save(); g.beginPath(); g.ellipse(G.cx, ty, rx, ry, 0, 0, 7); g.clip(); grainOver(g, 0, 0, W, H, .18); g.restore();
  // Tavolo
  paintTable(v, g, G);
  // Lampada a sospensione e luce calda
  let ly = G.cy - G.sy - G.size * 1.25;
  if (ly > G.t + 24) {
    g.strokeStyle = '#1a1410'; g.lineWidth = 2; g.beginPath(); g.moveTo(G.cx, 0); g.lineTo(G.cx, ly - 14); g.stroke();
    let sh = g.createLinearGradient(G.cx - 50, 0, G.cx + 50, 0); sh.addColorStop(0, '#2a3b30'); sh.addColorStop(.5, '#4f6b58'); sh.addColorStop(1, '#22322a');
    g.fillStyle = sh; g.beginPath(); g.moveTo(G.cx - 16, ly - 16); g.lineTo(G.cx + 16, ly - 16); g.lineTo(G.cx + 46, ly + 6); g.lineTo(G.cx - 46, ly + 6); g.closePath(); g.fill();
    g.fillStyle = '#fff1c6'; g.beginPath(); g.ellipse(G.cx, ly + 6, 44, 5, 0, 0, 7); g.fill();
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  let pool = g.createRadialGradient(G.cx, G.cy - G.ry * .15, 0, G.cx, G.cy, G.rx * 1.25); pool.addColorStop(0, 'rgba(255,200,120,.22)'); pool.addColorStop(.6, 'rgba(255,170,90,.07)'); pool.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = pool; g.fillRect(0, 0, W, H); g.restore();
  // Vignettatura
  let vg = g.createRadialGradient(W / 2, G.cy, Math.min(W, H) * .3, W / 2, G.cy, Math.max(W, H) * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  v.bg = cv;
}
function paintTable(v, g, G) {
  let { cx, cy, rx, ry } = G, depth = Math.max(8, ry * .16), R = 1.08;
  // Ombra morbida sul tappeto
  g.save(); g.filter = 'blur(14px)'; g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(cx, cy + depth + ry * .18, rx * 1.05, ry * .95, 0, 0, 7); g.fill(); g.restore();
  // Fianco del bordo
  let side = g.createLinearGradient(cx - rx, 0, cx + rx, 0); side.addColorStop(0, '#2a160a'); side.addColorStop(.45, '#6b3d1d'); side.addColorStop(1, '#2a160a');
  g.fillStyle = side; g.beginPath(); g.ellipse(cx, cy + depth, rx * R, ry * R, 0, 0, Math.PI); g.lineTo(cx - rx * R, cy); g.ellipse(cx, cy, rx * R, ry * R, 0, Math.PI, 0, true); g.closePath(); g.fill();
  // Bordo superiore in legno venato
  g.save(); g.beginPath(); g.ellipse(cx, cy, rx * R, ry * R, 0, 0, 7); g.ellipse(cx, cy, rx * .995, ry * .995, 0, 0, 7, true); g.clip('evenodd');
  let wd = g.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry); wd.addColorStop(0, '#9a5d2c'); wd.addColorStop(.5, '#7a4520'); wd.addColorStop(1, '#5a3016'); g.fillStyle = wd; g.fillRect(cx - rx * 1.2, cy - ry * 1.3, rx * 2.4, ry * 2.6);
  let rr2 = rng(9); for (let k = 0; k < 26; k++) { let f = 1 + rr2() * (R - 1); g.strokeStyle = 'rgba(40,18,6,' + (.15 + rr2() * .25) + ')'; g.lineWidth = .6 + rr2(); g.beginPath(); g.ellipse(cx, cy, rx * f, ry * f, 0, rr2() * 6, rr2() * 6 + 2.5); g.stroke() }
  grainOver(g, cx - rx * 1.2, cy - ry * 1.3, rx * 2.4, ry * 2.6, .12);
  let spec = g.createLinearGradient(0, cy - ry, 0, cy); spec.addColorStop(0, 'rgba(255,230,190,.35)'); spec.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = spec; g.fillRect(cx - rx * 1.2, cy - ry * 1.3, rx * 2.4, ry * 1.3);
  g.restore();
  g.strokeStyle = 'rgba(255,225,180,.35)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(cx, cy, rx * R, ry * R, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  // Panno verde
  let felt = g.createRadialGradient(cx, cy - ry * .15, 0, cx, cy, rx); felt.addColorStop(0, '#2b7a55'); felt.addColorStop(.75, '#1c5a3e'); felt.addColorStop(1, '#123d2a');
  g.save(); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.clip();
  g.fillStyle = felt; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  grainOver(g, cx - rx, cy - ry, rx * 2, ry * 2, .22, 'soft-light');
  let inner = g.createRadialGradient(cx, cy, Math.min(rx, ry) * .7, cx, cy, rx * 1.02); inner.addColorStop(0, 'rgba(0,0,0,0)'); inner.addColorStop(1, 'rgba(0,0,0,.45)');
  g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy); g.fillStyle = inner; g.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); g.restore();
  g.setLineDash([5, 4]); g.strokeStyle = 'rgba(230,205,140,.3)'; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, rx * .93, ry * .9, 0, 0, 7); g.stroke(); g.setLineDash([]);
  g.globalAlpha = .08; g.fillStyle = '#000'; starPath(g, cx, cy, ry * .6, ry * .28); g.fill(); g.globalAlpha = 1;
  g.restore();
}
function drawAvatar(v, g, id, x, y, s, alpha = 1) {
  let a = v.imgs[id], col = v.ctx.color(id);
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y + s * .55, s * .5, s * .14, 0, 0, 7); g.fill();
  let bgr = g.createRadialGradient(x - s * .15, y - s * .15, 0, x, y, s * .55); bgr.addColorStop(0, '#fff'); bgr.addColorStop(1, col);
  g.fillStyle = bgr; g.beginPath(); g.arc(x, y, s * .5, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(x, y, s * .46, 0, 7); g.clip();
  let img = a?.img;
  if (img && img.complete && img.naturalWidth && !img.failed) { let iw = img.naturalWidth, ih = img.naturalHeight, side = Math.min(iw, ih * .62), sx = (iw - side) / 2, sy = ih * .02; g.drawImage(img, sx, sy, side, side, x - s * .5, y - s * .5, s, s) }
  else { g.fillStyle = '#fff'; g.font = s * .5 + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a?.icon || '★', x, y + s * .03) }
  g.restore();
  g.lineWidth = Math.max(2, s * .07); g.strokeStyle = col; g.beginPath(); g.arc(x, y, s * .5, 0, 7); g.stroke();
  g.restore();
}
function drawChair(g, x, y, s, col, alpha) {
  g.save(); g.globalAlpha = alpha;
  let wd = g.createLinearGradient(x - s * .6, 0, x + s * .6, 0); wd.addColorStop(0, '#3c2212'); wd.addColorStop(.5, '#8a5428'); wd.addColorStop(1, '#3c2212');
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + s * .62, s * .62, s * .16, 0, 0, 7); g.fill();
  g.fillStyle = wd;
  rr(g, x - s * .58, y - s * .62, s * .13, s * 1.2, s * .05); g.fill(); rr(g, x + s * .45, y - s * .62, s * .13, s * 1.2, s * .05); g.fill();
  rr(g, x - s * .64, y - s * .78, s * 1.28, s * .24, s * .1); g.fill();
  g.fillStyle = hexA(col, .9); rr(g, x - s * .5, y + s * .25, s, s * .2, s * .07); g.fill();
  g.strokeStyle = 'rgba(255,220,170,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - s * .6, y - s * .76); g.lineTo(x + s * .6, y - s * .76); g.stroke();
  g.restore();
}
function seatXY(v, G, key) {
  let d = v.r.mini.cards, n = d.ids.length;
  if (key === 'deck') return { x: G.deckX, y: G.cy, rot: 0, w: G.cw };
  if (key === 'pile') return { x: G.pileX, y: G.cy, rot: 0, w: G.cw };
  let p = seatPos(v, G, seatInfo(v)(key), n);
  if (key === v.ctx.uid) return { x: G.cx, y: G.b + G.ch * .3, rot: 0, w: G.cw * 1.1 };
  return { x: lerp(p.x, G.cx, .34), y: lerp(p.y, G.cy, .34), rot: p.a - Math.PI / 2, w: G.cw * .55 };
}

// ---------- Fotogramma ----------
// Ruota dei vantaggi (Star Card Plus): gira e si ferma sul mio vantaggio, poi lo descrive.
const WHEEL_COLS = { soft: '#3d8bff', dup: '#2fbf71', spy: '#9b5cff', chaos: '#ff5a5a', pick: '#ff9f2e', sprint: '#22c3d6' };
function drawWheel(v, g, G, wt, d, me) {
  let mine = perkOf(d, me), target = mine || perkOf(d, d.ids[0]) || 'soft', ti = PERK_IDS.indexOf(target), N = PERK_IDS.length, slice = Math.PI * 2 / N;
  let fade = clamp(wt / .06, 0, 1) * clamp((1 - wt) / .08, 0, 1), spin = ease(wt / .72), side = v.h < 560 && v.w > v.h * 1.4, R = side ? clamp((v.h - 110) * .42, 60, 190) : clamp(Math.min(v.w, v.h) * .23, 70, 190), cx = side ? v.w * .34 : G.cx, cy = side ? clamp(v.h * .5 + 30, R + 40, v.h - R - 12) : clamp(G.cy - R * .15, R + 70, v.h - R - 20);
  // In orizzontale basso la scritta sta a destra della ruota, così non copre la barra in alto né il giocatore
  let tx = side ? cx + R * 1.3 : cx, tw = side ? v.w - tx - 16 : Math.min(v.w - 30, 520);
  let rot = -Math.PI / 2 - (ti + .5) * slice - spin * Math.PI * 2 * 5 + Math.PI * 2 * 5;
  g.save(); g.globalAlpha = fade;
  g.fillStyle = 'rgba(10,5,24,.55)'; g.fillRect(0, 0, v.w, v.h);
  g.shadowColor = '#ffd75e'; g.shadowBlur = 30; g.fillStyle = '#3a2410'; g.beginPath(); g.arc(cx, cy, R * 1.08, 0, 7); g.fill(); g.shadowBlur = 0;
  for (let i = 0; i < N; i++) {
    let a0 = rot + i * slice, a1 = a0 + slice, id = PERK_IDS[i], gr = g.createRadialGradient(cx, cy, R * .1, cx, cy, R);
    gr.addColorStop(0, hexA(WHEEL_COLS[id], .75)); gr.addColorStop(1, WHEEL_COLS[id]);
    g.fillStyle = gr; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a0, a1); g.closePath(); g.fill();
    g.strokeStyle = '#ffeec0'; g.lineWidth = 3; g.stroke();
    let am = a0 + slice / 2; g.save(); g.translate(cx + Math.cos(am) * R * .62, cy + Math.sin(am) * R * .62); g.rotate(am + Math.PI / 2);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = R * .26 + 'px system-ui'; g.fillText(SC_PERKS[id].icon, 0, 0); g.restore();
  }
  // Pioli dorati sul bordo
  for (let i = 0; i < N * 3; i++) { let a = rot + i * slice / 3; g.fillStyle = '#ffd75e'; g.beginPath(); g.arc(cx + Math.cos(a) * R * 1.03, cy + Math.sin(a) * R * 1.03, R * .03, 0, 7); g.fill() }
  g.fillStyle = '#ffd75e'; starPath(g, cx, cy, R * .16, R * .08); g.fill(); g.strokeStyle = '#5a2c00'; g.lineWidth = 2; g.stroke();
  // Lancetta in alto
  let py = cy - R * 1.1; g.fillStyle = '#fff'; g.strokeStyle = '#2a1608'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - R * .1, py - R * .12); g.lineTo(cx + R * .1, py - R * .12); g.lineTo(cx, py + R * .14); g.closePath(); g.fill(); g.stroke();
  g.textAlign = side ? 'left' : 'center'; g.textBaseline = 'middle';
  let s = side ? clamp(v.h * .055, 15, 26) : clamp(v.w * .04, 16, 30), hy = side ? cy - (wt >= .72 && mine ? R * .45 : 0) : py - R * .12 - s * .9; g.font = '800 ' + s + 'px system-ui,sans-serif'; g.lineWidth = 4; g.strokeStyle = '#1a0d30';
  let head = wt < .72 ? 'Ruota dei vantaggi!' : mine ? SC_PERKS[mine].icon + ' ' + SC_PERKS[mine].name : 'Ognuno ha il suo vantaggio';
  g.strokeText(head, tx, hy, side ? tw : undefined); g.fillStyle = wt < .72 ? '#fff3cf' : '#ffd75e'; g.fillText(head, tx, hy, side ? tw : undefined);
  if (wt >= .72 && mine) {
    let fs = side ? clamp(v.h * .042, 12, 17) : clamp(v.w * .028, 12, 18), maxW = tw, words = SC_PERKS[mine].desc.split(' '), lines = [''];
    g.font = '600 ' + fs + 'px system-ui,sans-serif';
    for (let w of words) { let tln = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (g.measureText(tln).width > maxW - 24 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = tln }
    let bh = lines.length * fs * 1.3 + 16, by = side ? hy + s * .8 : Math.min(cy + R * 1.14, v.h - bh - 8), bx = side ? tx : cx - maxW / 2;
    g.textAlign = 'center'; g.fillStyle = 'rgba(18,10,44,.9)'; rr(g, bx, by, maxW, bh, 12); g.fill(); g.strokeStyle = WHEEL_COLS[mine]; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff'; lines.forEach((l, i) => g.fillText(l, bx + maxW / 2, by + 8 + fs * .65 + i * fs * 1.3));
  }
  g.restore();
  if (wt >= .72 && !v.wheelSfx) { v.wheelSfx = true; v.ctx.sfx?.('cardSlap', 30) }
  let tick = Math.floor((spin * 5 * N + ti + .5) % 1e6); if (wt < .72 && tick !== v.wheelTick) { v.wheelTick = tick; v.ctx.sfx?.('cardSlide', 40) }
}

function frame(v) {
  let { r, ctx } = v, d = r.mini.cards, now = ctx.now(), g = v.g, me = ctx.uid;
  if (!v.w) return;
  hud(v); events(v, now);
  if (!v.geo) { v.geo = geometry(v); v.bg = null }
  if (!v.bg) paintBackground(v);
  let G = v.geo, n = d.ids.length, rel = seatInfo(v), raw = now - r.mini.startsAt, t = itime(d, raw), wt = wheelT(d, raw), intro = d.phase === 'intro', ranks = intro ? null : cardsRows(r, d);
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.clearRect(0, 0, v.w, v.h); g.drawImage(v.bg, 0, 0, v.w, v.h);
  let seats = d.ids.map(id => ({ id, ...seatPos(v, G, rel(id), n) }));
  let back = seats.filter(p => p.y < G.cy), front = seats.filter(p => p.y >= G.cy);
  const drawSeat = p => {
    let k = d.ids.indexOf(p.id), arrive = intro ? ease((t - k * 170) / 900) : 1;
    if (arrive <= 0) return;
    let ox = Math.cos(p.a) * G.sx * 1.4, oy = Math.sin(p.a) * G.sy * 1.6, x = lerp(p.x + ox, p.x, arrive), y = lerp(p.y + oy, p.y, arrive) - (arrive < 1 ? Math.abs(Math.sin(arrive * Math.PI * 3)) * p.s * .18 : 0);
    let sat = intro ? clamp((t - k * 170 - 900) / 260, 0, 1) : 1, squash = intro && sat < 1 ? 1 - Math.sin(sat * Math.PI) * .12 : 1;
    if (p.id === me) { y = Math.min(y, G.b - p.s * .75) }
    drawChair(g, p.x, p.id === me ? Math.min(p.y, G.b - p.s * .75) : p.y, p.s, ctx.color(p.id), sat);
    let turn = !intro && d.turn === p.id && ['turn', 'drawn'].includes(d.phase) && now >= d.at - 200;
    if (turn) { let pulse = .5 + .5 * Math.sin(now / 160); g.save(); g.shadowColor = '#ffe28a'; g.shadowBlur = 20 + pulse * 18; g.strokeStyle = 'rgba(255,230,140,' + (.6 + pulse * .4) + ')'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, p.s * .62, 0, 7); g.stroke(); g.restore() }
    g.save(); g.translate(x, y); g.scale(1 / squash, squash); drawAvatar(v, g, p.id, 0, 0, p.s, Math.min(1, arrive * 1.5)); g.restore();
    let name = r.players[p.id]?.name || '?', place = d.out.indexOf(p.id);
    g.font = '800 ' + clamp(p.s * .22, 10, 14) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let label = (p.id === me ? 'Tu' : name).slice(0, 14), tw = g.measureText(label).width + 14, ly = y + p.s * .62, lx = clamp(x, tw / 2 + 4, v.w - tw / 2 - 4);
    g.fillStyle = 'rgba(18,10,44,.82)'; rr(g, lx - tw / 2, ly - 9, tw, 18, 9); g.fill(); g.strokeStyle = ctx.color(p.id); g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff'; g.fillText(label, lx, ly + .5);
    let pk = SC_PERKS[perkOf(d, p.id)];
    if (pk && (!intro || wt > .72 || t > SIT_MS)) { g.font = clamp(p.s * .26, 11, 18) + 'px system-ui'; g.fillText(pk.icon, lx - tw / 2 - 10, ly + 1) }
    if (ranks) { let i = ranks.findIndex(q => q.id === p.id), rs = clamp(p.s * .3, 13, 22), ry2 = y - p.s * .78; g.fillStyle = i === 0 ? '#ffd45c' : i === 1 ? '#dfe6ee' : i === 2 ? '#e0a166' : 'rgba(18,10,44,.85)'; g.beginPath(); g.arc(x, ry2, rs * .72, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = i < 3 ? '#2a1608' : '#fff'; g.font = '900 ' + rs * .62 + 'px system-ui'; g.fillText((i + 1) + '°', x, ry2 + 1) }
    if (place >= 0) { g.font = '900 ' + p.s * .34 + 'px system-ui'; g.fillText(['🥇', '🥈', '🥉'][place] || '🏅', x + p.s * .42, y - p.s * .38) }
    else if (!intro || t > DEAL0) {
      let cnt = intro ? introDealt(d, k, t) : d.hands[p.id].length, bx = x + p.s * .46, by = y - p.s * .4;
      g.fillStyle = cnt === 1 ? '#ffcf3a' : '#fff'; g.beginPath(); g.arc(bx, by, p.s * .2, 0, 7); g.fill(); g.strokeStyle = '#2a1760'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#2a1760'; g.font = '900 ' + p.s * .22 + 'px system-ui'; g.fillText(cnt, bx, by + 1);
    }
  };
  // Ventagli di carte coperte davanti agli avversari
  for (let p of seats) {
    if (p.id === me) continue;
    let k = d.ids.indexOf(p.id), cnt = intro ? introDealt(d, k, t) : d.hands[p.id].length;
    if (!cnt) continue;
    let pos = seatXY(v, G, p.id), cw = pos.w, ch = cw * 1.45, shown = Math.min(cnt, 9), spread = Math.min(.9, .14 * shown);
    for (let i = 0; i < shown; i++) { let f = shown > 1 ? i / (shown - 1) - .5 : 0, a = pos.rot + f * spread; blitCard(g, -1, pos.x + Math.cos(pos.rot) * f * cw * 1.1, pos.y + Math.sin(pos.rot) * f * cw * 1.1, cw, ch, a, v.dpr) }
  }
  back.sort((a, b) => a.y - b.y).forEach(drawSeat);
  // Freccia del giro (orbita)
  if (!intro || t > FLIP0) {
    let col = SC_COLORS[d.color]?.hex || '#fff';
    g.save(); g.strokeStyle = hexA(col, .28); g.lineWidth = 2; g.setLineDash([3, 12]); g.lineDashOffset = -d.dir * now / 30; g.beginPath(); g.ellipse(G.cx, G.cy, G.rx * .72, G.ry * .72, 0, 0, 7); g.stroke(); g.setLineDash([]);
    for (let k = 0; k < 3; k++) { let a = d.dir * now / 900 + k * Math.PI * 2 / 3, x = G.cx + Math.cos(a) * G.rx * .72, y = G.cy + Math.sin(a) * G.ry * .72; g.fillStyle = hexA(col, .75); g.shadowColor = col; g.shadowBlur = 8; starPath(g, x, y, 5, 2.2); g.fill() }
    g.restore();
  }
  // Mazzo
  let deckShow = !intro || t > SIT_MS - 300;
  if (deckShow) {
    let dealtAll = intro ? d.ids.reduce((s, id, k) => s + introDealt(d, k, t), 0) : 0, stack = intro ? Math.max(3, 14 - Math.floor(dealtAll / 6)) : clamp(Math.ceil(d.deck.length / 8), 1, 12);
    let shuf = intro && t >= SHUF0 && t < SHUF1 ? Math.sin((t - SHUF0) / (SHUF1 - SHUF0) * Math.PI * 3) : 0;
    for (let i = 0; i < stack; i++) blitCard(g, -1, G.deckX + (i % 2 ? 1 : -1) * shuf * G.cw * .5 - i * .4, G.cy - i * 1.4, G.cw, G.ch, (i % 2 ? .06 : -.06) * shuf - .04, v.dpr);
  }
  // Pila degli scarti
  let col = SC_COLORS[d.color]?.hex || '#fff';
  if (!intro || t >= FLIP0 + FLIP_MS) {
    g.save(); let gl = g.createRadialGradient(G.pileX, G.cy, 0, G.pileX, G.cy, G.cw * 1.3); gl.addColorStop(0, hexA(col, .35)); gl.addColorStop(1, hexA(col, 0)); g.fillStyle = gl; g.fillRect(G.pileX - G.cw * 1.4, G.cy - G.ch, G.cw * 2.8, G.ch * 2); g.restore();
    for (let p of v.pile) if (now >= p.at) blitCard(g, p.id, G.pileX + p.dx, G.cy + p.dy, G.cw, G.ch, p.rot, v.dpr);
  } else if (intro && t >= FLIP0) {
    let f = (t - FLIP0) / FLIP_MS, sc = Math.cos(f * Math.PI), id = sc > 0 ? -1 : d.pile[0];
    blitCard(g, id, lerp(G.deckX, G.pileX, ease(f)), G.cy - Math.sin(f * Math.PI) * G.ch * .5, G.cw, G.ch, 0, v.dpr, 1, Math.max(.05, Math.abs(sc)));
  }
  if (intro && t >= SHUF0 && t < SHUF0 + 400 && !v.shufSfx) { v.shufSfx = true; ctx.sfx?.('cardShuffle') }
  if (intro && t >= FLIP0 && t < FLIP0 + 400 && !v.flipSfx) { v.flipSfx = true; ctx.sfx?.('cardSlap', 30) }
  // Carte distribuite (intro)
  if (intro && t >= DEAL0 && t < DEAL0 + DEAL_SPAN + FLY_MS) {
    let step = DEAL_SPAN / (CARDS_HAND * n), dealt = Math.floor((t - DEAL0) / step);
    if (dealt !== v.dealSfx && dealt < CARDS_HAND * n) { v.dealSfx = dealt; ctx.sfx?.('cardDeal', 70) }
    for (let k = 0; k < CARDS_HAND * n; k++) {
      if (Math.floor(k / n) >= handSize(d, d.ids[k % n])) continue;
      let st = DEAL0 + k * step, f = (t - st) / FLY_MS; if (f < 0 || f >= 1) continue;
      let to = seatXY(v, G, d.ids[k % n]), e = ease(f);
      blitCard(g, -1, lerp(G.deckX, to.x, e), lerp(G.cy, to.y, e) - Math.sin(f * Math.PI) * G.ch * .35, lerp(G.cw, to.w, e), lerp(G.ch, to.w * 1.45, e), f * Math.PI * 2 * (k % 2 ? 1 : -1), v.dpr);
    }
  }
  // Carte in volo
  v.fly = v.fly.filter(f => now < f.t0 + f.dur);
  for (let f of v.fly) {
    let p = (now - f.t0) / f.dur; if (p < 0) continue;
    let a = seatXY(v, G, f.from), b = seatXY(v, G, f.to), e = ease(p), w = lerp(a.w, b.w, e);
    blitCard(g, f.card, lerp(a.x, b.x, e), lerp(a.y, b.y, e) - Math.sin(p * Math.PI) * G.ch * .4, w, w * 1.45, lerp(f.rot0, f.rot1, e), v.dpr);
  }
  // Mazziere: stella sorridente che vola al centro durante la distribuzione
  if (intro && t > SIT_MS - 400 && t < FLIP0 + 600) {
    let a = clamp((t - SIT_MS + 400) / 500, 0, 1) * clamp((FLIP0 + 600 - t) / 400, 0, 1), y = G.cy - G.ry * .85 - Math.sin(t / 220) * 5;
    g.save(); g.globalAlpha = a; g.shadowColor = '#ffd75e'; g.shadowBlur = 24; starPath(g, G.cx, y, G.size * .42, G.size * .2); let sg = g.createLinearGradient(0, y - 30, 0, y + 30); sg.addColorStop(0, '#fff5bf'); sg.addColorStop(1, '#ffb52e'); g.fillStyle = sg; g.fill();
    g.shadowBlur = 0; g.fillStyle = '#5a2c00'; g.beginPath(); g.arc(G.cx - G.size * .07, y - G.size * .02, G.size * .025, 0, 7); g.arc(G.cx + G.size * .07, y - G.size * .02, G.size * .025, 0, 7); g.fill();
    g.strokeStyle = '#5a2c00'; g.lineWidth = 2; g.beginPath(); g.arc(G.cx, y + G.size * .02, G.size * .06, .2, Math.PI - .2); g.stroke(); g.restore();
  }
  front.sort((a, b) => a.y - b.y).forEach(drawSeat);
  // Titolo durante l'arrivo
  if (wt >= 0) drawWheel(v, g, G, wt, d, me);
  if (intro && raw < SIT_MS + 300) {
    let a = clamp(raw / 400, 0, 1) * clamp((SIT_MS + 300 - raw) / 400, 0, 1), s = clamp(v.w * .09, 34, 92);
    g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 ' + s + 'px Georgia,"Times New Roman",serif';
    let tg = g.createLinearGradient(0, G.cy - s / 2, 0, G.cy + s / 2); tg.addColorStop(0, '#fff3cf'); tg.addColorStop(1, '#c9953a');
    g.lineWidth = s * .06; g.strokeStyle = '#2a1608'; g.strokeText('STAR CARD', G.cx, G.cy); g.fillStyle = tg; g.fillText('STAR CARD', G.cx, G.cy); g.restore();
  }
  // Banner
  let bn = v.stage.querySelector('.sc-banner'); if (v.bannerUntil && now > v.bannerUntil) { bn.classList.remove('show'); v.bannerUntil = 0 }
}
function banner(v, text, cls, now, ms = 1500) {
  let bn = v.stage.querySelector('.sc-banner'); bn.textContent = text; bn.className = 'sc-banner ' + (cls || ''); void bn.offsetWidth; bn.classList.add('show'); v.bannerUntil = now + ms;
}
function events(v, now) {
  let { r, ctx } = v, d = r.mini.cards, me = ctx.uid, name = id => id === me ? 'Tu' : (r.players[id]?.name || 'Concorrente'), pr = rng(d.evn * 977 + 13);
  for (let e of d.ev) {
    if (e.k <= v.seenK) continue;
    if (now < e.at) break;
    v.seenK = e.k;
    if (now - e.at > 3000) { if (e.t === 'play') v.pile.push({ id: e.card, rot: (pr() - .5) * .5, dx: (pr() - .5) * 10, dy: (pr() - .5) * 8, at: 0 }); continue }
    if (e.t === 'play') {
      v.fly.push({ from: e.by, to: 'pile', card: e.card, t0: now, dur: FLY_MS, rot0: (pr() - .5) * 2, rot1: (pr() - .5) * .5 });
      v.pile.push({ id: e.card, rot: (pr() - .5) * .5, dx: (pr() - .5) * 10, dy: (pr() - .5) * 8, at: now + FLY_MS }); if (v.pile.length > 6) v.pile.shift();
      let x = cardOf(e.card); ctx.sfx?.('cardSlide', 30); setTimeout(() => { if (view === v) { ctx.sfx?.('cardSlap', 30); if (x.c < 0) ctx.sfx?.('magic') } }, FLY_MS - 40);
      if (x.c < 0) banner(v, (x.v === V_FOUR ? '🕳️ Buco nero! ' : '💥 Supernova! ') + 'Ora: ' + SC_COLORS[e.color].name, 'star', now + 200);
    } else if (e.t === 'draw' || e.t === 'pen' || e.t === 'forgot') {
      for (let i = 0; i < (e.n || 0); i++) { v.fly.push({ from: 'deck', to: e.by, card: -1, t0: now + i * 140, dur: FLY_MS, rot0: 0, rot1: (pr() - .5) }); setTimeout(() => { if (view === v) ctx.sfx?.('cardDraw', 30) }, i * 140) }
      if (e.t === 'pen') { banner(v, (e.by === me ? 'Peschi ' : name(e.by) + ' pesca ') + e.n + (e.n === 1 ? ' carta' : ' carte') + (e.soft ? ' (Non esageriamo!)' : '!'), 'bad', now); ctx.sfx?.('wrong') }
      else if (e.t === 'forgot') { banner(v, (e.by === me ? 'Non hai detto' : name(e.by) + ' non ha detto') + ' STAR! +2', 'bad', now, 1800); ctx.sfx?.('wrong') }
    } else if (e.t === 'skip') { banner(v, '🌑 Eclissi: ' + (e.by === me ? 'salti il turno!' : name(e.by) + ' salta il turno!'), '', now); ctx.sfx?.('stun') }
    else if (e.t === 'rev') { banner(v, '🔄 Orbita inversa!', '', now); ctx.sfx?.('swap') }
    else if (e.t === 'star') { banner(v, '⭐ STAR! ' + (e.by === me ? 'Ti resta una carta!' : name(e.by) + ' ha una carta sola!'), 'star', now); ctx.sfx?.('perfect') }
    else if (e.t === 'final') { banner(v, '🔔 Ultimi ' + CARDS_GIRI + ' giri, poi si contano le carte!', 'star', now, 2400); ctx.sfx?.('warning') }
    else if (e.t === 'spy') { if (e.by !== me) banner(v, '👁️ ' + name(e.by) + ' spia le carte ' + (e.target === me ? 'tue!' : 'di ' + name(e.target)), '', now, 1600) }
    else if (e.t === 'out') { banner(v, '🏆 ' + (e.by === me ? 'Hai finito le carte' : name(e.by) + ' finisce le carte') + ': ' + e.place + '° posto!', 'good', now, 2000); ctx.sfx?.('win') }
  }
}
