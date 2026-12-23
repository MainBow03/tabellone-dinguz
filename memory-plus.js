// Memory Plus (Partita libera Plus, tipo 'memory' con r.plus): un solo tavolo per tutti, si gioca a turni.
// Le coppie crescono con i giocatori (6 + 3 per giocatore, massimo 30). Ogni carta trovata vale 1 punto
// (una coppia = 2 punti) e chi trova una coppia gioca ancora. Finite le carte vince chi ha più punti.
// Stato in r.mini.mplus, avanzato dall'host con 'mplusAdvance' (CPU e tempi scaduti) come il Quiz delle Sedie.

export const MPLUS_MS = 1800000;
const INTRO_MS = 5200, PICK_MS = 15000, CPU_PICK = 850, SHOW_MISS = 1500, SHOW_HIT = 1100, RECAP_MS = 7000;
const SYMBOLS = ['🌙', '🍉', '💎', '🌈', '🍒', '🪐', '⚡', '🦋', '🎈', '🍀', '🧁', '🚀', '🐙', '🍄', '🎸', '🦄', '🍩', '🐝', '🌵', '🎁', '🐳', '🍓', '🔮', '🦊', '🌻', '🍕', '🐢', '🎲', '⛄', '🦜'];
export const mplusPairs = n => Math.min(30, 6 + 3 * Math.max(2, n));
const check = (x, m) => { if (!x) throw Error(m) };
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { let j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
function event(d, now, e) { d.evn = (d.evn || 0) + 1; d.ev.push({ ...e, n: d.evn, at: now }); if (d.ev.length > 12) d.ev.splice(0, d.ev.length - 12) }
const left = d => d.deck.length - Object.keys(d.gone).length;

export function mplusStart(r, now) {
  let n = r.order.length;
  check(n >= 2 && n <= 8, 'Memory Plus richiede 2–8 giocatori.');
  let m = r.mini, rnd = rng((m.seed ^ 0x6a09e667) >>> 0), pairs = mplusPairs(n);
  m.stage = 'mplusPlay'; m.startsAt = now; m.deadline = now + MPLUS_MS; m.parallelInputs = false; m.memoryParallel = false;
  m.mplusKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  let syms = shuffle(SYMBOLS.slice(), rnd).slice(0, pairs), deck = shuffle(syms.flatMap(x => [x, x]), rnd);
  let ids = shuffle(r.order.slice(), rnd);
  m.mplus = { ids, deck, gone: {}, pts: Object.fromEntries(ids.map(id => [id, 0])), pairs: Object.fromEntries(ids.map(id => [id, 0])), seen: {}, cursor: 0, turn: ids[0], a: -1, b: -1, phase: 'intro', at: now, until: now + INTRO_MS, serial: 1, ev: [], evn: 0, streak: 0, turns: 0, rows: null };
}
export function mplusRows(r, d) {
  let ids = d.ids.slice().sort((a, b) => d.pts[b] - d.pts[a] || d.ids.indexOf(a) - d.ids.indexOf(b)), place = 0, last = null;
  return ids.map((id, i) => { if (d.pts[id] !== last) { place = i + 1; last = d.pts[id] } return { id, place, score: d.pts[id], pairs: d.pairs[id], mplus: 1 } });
}
function finish(r, d, now) { d.rows = mplusRows(r, d); d.phase = 'recap'; d.turn = ''; d.at = now; d.until = now + RECAP_MS; d.serial++; event(d, now, { t: 'end' }) }
function setTurn(r, d, id, now, again) {
  d.turn = id; d.a = d.b = -1; d.phase = 'pick'; d.at = now; d.until = now + (r.players[id]?.cpu ? CPU_PICK * 1.4 : PICK_MS); d.serial++; d.turns++;
  if (!again) d.streak = 0;
  event(d, now, { t: 'turn', id, again: !!again });
}
function flip(r, d, i, now) {
  if (d.a < 0) { d.a = i; d.seen[i] = d.turns; d.at = now; d.until = now + (r.players[d.turn]?.cpu ? CPU_PICK : PICK_MS); d.serial++; event(d, now, { t: 'flip', i, id: d.turn }); return }
  d.b = i; d.seen[i] = d.turns; let hit = d.deck[d.a] === d.deck[d.b];
  d.phase = 'show'; d.hit = hit; d.at = now; d.until = now + (hit ? SHOW_HIT : SHOW_MISS); d.serial++;
  if (hit) { d.gone[d.a] = d.turn; d.gone[d.b] = d.turn; d.pts[d.turn] += 2; d.pairs[d.turn]++; d.streak++; delete d.seen[d.a]; delete d.seen[d.b] }
  event(d, now, { t: hit ? 'match' : 'miss', id: d.turn, i: d.a, j: d.b, streak: d.streak });
}
// Le CPU ricordano le carte viste con probabilità che dipende dalla loro bravura e da quanto tempo fa le hanno viste.
function cpuSkill(r, id) { return .42 + .5 * ((hash(String(id) + '|' + (r.players[id]?.char ?? '') + '|' + r.mini.seed) % 1000) / 1000) }
function remembers(d, i, sk, rnd) { let age = d.turns - (d.seen[i] ?? -99); return d.seen[i] !== undefined && rnd() < sk * Math.max(.25, 1 - age * .035) }
function cpuPick(r, d, rnd) {
  let sk = cpuSkill(r, d.turn), open = d.deck.map((_, i) => i).filter(i => !d.gone[i] && i !== d.a);
  let known = open.filter(i => remembers(d, i, sk, rnd)), unknown = open.filter(i => d.seen[i] === undefined);
  if (d.a < 0) {
    for (let i of known) for (let j of known) if (i < j && d.deck[i] === d.deck[j]) return i;
    let pool = unknown.length ? unknown : open; return pool[Math.floor(rnd() * pool.length)];
  }
  let mate = known.find(i => d.deck[i] === d.deck[d.a]); if (mate !== undefined) return mate;
  let pool = unknown.length ? unknown : open; return pool[Math.floor(rnd() * pool.length)];
}
function randomPick(d, rnd) { let open = d.deck.map((_, i) => i).filter(i => !d.gone[i] && i !== d.a); return open[Math.floor(rnd() * open.length)] }
function next(r, d, now) {
  if (!left(d)) { finish(r, d, now); return }
  if (d.hit) { setTurn(r, d, d.turn, now, true); return }
  d.cursor = (d.cursor + 1) % d.ids.length; setTurn(r, d, d.ids[d.cursor], now, false);
}
export function mplusDue(r, now) {
  let m = r.mini, d = m?.mplus;
  if (!d) return false;
  if (d.phase !== 'recap' && now >= m.deadline) return true;
  return now >= d.until;
}
export function mplusAct(r, actor, action, now, seed) {
  let m = r.mini, d = m?.mplus, rnd = rng((seed ^ (d?.serial || 0) * 0x9e3779b1) >>> 0);
  check(r.phase === 'mini' && m?.type === 'memory' && m.stage === 'mplusPlay' && d && action.key === m.mplusKey && action.serial === d.serial, 'Il turno è cambiato.');
  if (action.type === 'mplusAdvance') {
    check(mplusDue(r, now), 'Attendi il tuo turno.');
    if (d.phase === 'recap') { m.results = (d.rows || mplusRows(r, d)).map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000; return }
    if (now >= m.deadline) { finish(r, d, now); return }
    if (d.phase === 'intro') { setTurn(r, d, d.ids[0], now, false); return }
    if (d.phase === 'show') { next(r, d, now); return }
    if (d.phase === 'pick') { flip(r, d, r.players[d.turn]?.cpu ? cpuPick(r, d, rnd) : randomPick(d, rnd), now); return }
    throw Error('Fase non valida.');
  }
  check(action.type === 'mplusPick', 'Azione non valida.');
  check(actor === d.turn && !r.players[actor]?.cpu && d.phase === 'pick' && now <= d.until + 1200, 'Non è il tuo turno.');
  check(Number.isInteger(action.card) && action.card >= 0 && action.card < d.deck.length && !d.gone[action.card] && action.card !== d.a, 'Carta non disponibile.');
  flip(r, d, action.card, now);
}
export function mplusDetail(v) { return '🃏 ' + v.score + (v.score === 1 ? ' punto' : ' punti') + ' · ' + v.pairs + (v.pairs === 1 ? ' coppia' : ' coppie') }
export const __mplusTest = { mplusStart, mplusAct, mplusDue, mplusRows, cpuPick };

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const css = `
.mpx{--gap:8px;display:flex;flex-direction:column;gap:10px;color:#fff}
.mpx-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.mpx-head h1{margin:2px 0 0;font-size:clamp(1.6rem,4vw,2.6rem);line-height:1}.mpx-head h1 em{font-style:normal;color:#ffd36b}
.mpx-head p{margin:4px 0 0;opacity:.85;font-size:.9rem}
.mpx-plus{display:inline-block;vertical-align:middle;margin-left:10px;padding:4px 10px;border-radius:10px;background:linear-gradient(180deg,#ff8ae0,#c43fd6);border:2px solid #fff;color:#fff;font-size:.34em;letter-spacing:.14em;transform:rotate(-6deg)}
.mpx-left{padding:8px 14px;border-radius:14px;background:#ffffff14;border:1px solid #ffffff2a;text-align:center;font-weight:900}.mpx-left small{display:block;font-size:.6rem;letter-spacing:.16em;opacity:.75}.mpx-left b{font-size:1.4rem}
.mpx-players{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.mpx-p{position:relative;display:flex;align-items:center;gap:8px;padding:5px 12px 5px 5px;border-radius:999px;background:#ffffff12;border:2px solid #ffffff22;font-weight:900;transition:transform .25s,background .25s,border-color .25s,box-shadow .25s}
.mpx-p.turn{transform:scale(1.08);background:color-mix(in srgb,var(--ink) 35%,#1b1440);border-color:var(--ink);box-shadow:0 0 22px color-mix(in srgb,var(--ink) 70%,transparent)}
.mpx-p.turn::after{content:'▼';position:absolute;top:-17px;left:50%;transform:translateX(-50%);color:var(--ink);font-size:.8rem;animation:mpx-bob .6s ease-in-out infinite alternate}
.mpx-p b{font-size:.85rem;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mpx-p i{font-style:normal;min-width:34px;text-align:center;padding:2px 8px;border-radius:10px;background:#00000055;color:#ffe08a;font-size:1rem}
.mpx-p i.bump{animation:mpx-bump .6s cubic-bezier(.2,1.8,.4,1)}
.mpx-pic{position:relative;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;overflow:hidden;background:var(--ink);border:2px solid #fff;font-size:1rem}
.mpx-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mpx-table{position:relative;padding:clamp(10px,2vw,20px);border-radius:26px;background:radial-gradient(ellipse at 50% 30%,#2f7a4f,#1a4a30 70%,#123824);border:6px solid #6b3f1d;box-shadow:inset 0 0 40px #0008,0 16px 40px #0007;min-height:200px}
.mpx-table::before{content:'';position:absolute;inset:6px;border-radius:20px;border:2px dashed #ffffff22;pointer-events:none}
.mpx-grid{position:relative;display:grid;gap:var(--gap);grid-template-columns:repeat(var(--cols,6),minmax(0,1fr));margin:0 auto;max-width:calc(var(--cols,6) * 112px)}
.mpx-card{position:relative;aspect-ratio:3/4;border:0;padding:0;background:none;cursor:default;perspective:600px;-webkit-tap-highlight-color:transparent}
.mpx-card.can{cursor:pointer}.mpx-card.can:hover .mpx-in{transform:translateY(-4px) rotateX(8deg)}
.mpx-in{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .45s cubic-bezier(.3,1.4,.5,1)}
.mpx-card.up .mpx-in{transform:rotateY(180deg)}
.mpx-f,.mpx-b{position:absolute;inset:0;border-radius:10px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:grid;place-items:center}
.mpx-b{background:linear-gradient(135deg,#6a3ff0,#3a1a9a);border:2px solid #c9b6ff;box-shadow:0 4px 0 #22105a,0 6px 12px #0006;color:#ffe08a;font-size:clamp(.9rem,2.4vw,1.4rem)}
.mpx-b::after{content:'';position:absolute;inset:5px;border-radius:7px;border:1.5px solid #ffffff40;background:repeating-linear-gradient(45deg,#ffffff0d 0 6px,transparent 6px 12px)}
.mpx-f{transform:rotateY(180deg);background:linear-gradient(180deg,#fffdf4,#ffe9b8);border:2px solid #fff;box-shadow:0 4px 0 #b88a3a,0 6px 12px #0006;font-size:clamp(1.2rem,4.2vw,2.4rem)}
.mpx-card.hit .mpx-f{border-color:var(--ink);box-shadow:0 0 0 3px var(--ink),0 0 24px var(--ink)}
.mpx-card.miss .mpx-f{animation:mpx-no .5s ease-in-out}
.mpx-card.gone{pointer-events:none}.mpx-card.gone .mpx-in{animation:mpx-take .7s ease-in forwards}
.mpx-card.gone{animation:mpx-hide 0s .75s forwards}.mpx-card.gone.old{animation:none;visibility:hidden}
@keyframes mpx-hide{to{visibility:hidden}}
.mpx-card.cpu-aim .mpx-b{box-shadow:0 0 0 3px #ffe08a,0 4px 0 #22105a}
.mpx-banner{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:5;display:none;pointer-events:none;padding:12px 24px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1.1rem,3vw,1.8rem);max-width:92%;background:linear-gradient(180deg,#fffdf0,#ffe6a8);color:#4a2a06;box-shadow:0 10px 30px #0008;animation:mpx-in .35s cubic-bezier(.2,1.5,.4,1)}
.mpx-banner small{display:block;font-size:.5em;font-weight:800;opacity:.85;margin-top:2px}
.mpx-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}.mpx-banner.me{background:linear-gradient(180deg,#fff4d0,#ffc94a);color:#4a2a00;box-shadow:0 0 30px #ffc94a,0 10px 30px #0008}
.mpx-status{text-align:center;font-weight:900;min-height:1.4em}
.mpx-status .t{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:#ffffff14}
.mpx-status .me{background:linear-gradient(180deg,#ffe08a,#ffb23a);color:#4a2a00}
.mpx-bar{height:6px;border-radius:6px;background:#ffffff22;overflow:hidden;max-width:300px;margin:6px auto 0}.mpx-bar span{display:block;height:100%;background:#ffe08a;width:100%}
.mpx-recap{position:absolute;inset:0;z-index:6;display:grid;place-items:center;background:#120a2acc;border-radius:20px;animation:mpx-fade .4s both}
.mpx-recap div{padding:18px 24px;border-radius:20px;background:linear-gradient(180deg,#3a1a7a,#1f0e48);border:2px solid #c9b6ff;min-width:min(380px,90%);text-align:center}
.mpx-recap h2{margin:0 0 10px;font-size:1.6rem;color:#ffd36b}.mpx-recap ol{list-style:none;margin:0;padding:0;display:grid;gap:6px;text-align:left}
.mpx-recap li{display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:12px;background:#ffffff12;border-left:4px solid var(--ink);font-weight:900}.mpx-recap li b{flex:1}.mpx-recap li.me{background:#ffe08a33}
@keyframes mpx-bob{to{transform:translate(-50%,4px)}}
@keyframes mpx-bump{0%{transform:scale(1)}40%{transform:scale(1.6);background:#ffe08a;color:#4a2a00}100%{transform:scale(1)}}
@keyframes mpx-no{0%,100%{translate:0 0}25%{translate:-5px 0}75%{translate:5px 0}}
@keyframes mpx-take{0%{transform:rotateY(180deg) scale(1)}35%{transform:rotateY(180deg) scale(1.15)}100%{transform:rotateY(180deg) scale(.2) translateY(-40px);opacity:0}}
@keyframes mpx-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes mpx-fade{from{opacity:0}to{opacity:1}}
@media(max-width:640px){.mpx{--gap:5px}.mpx-head p{display:none}.mpx-p{padding:3px 8px 3px 3px;gap:5px}.mpx-p b{max-width:64px;font-size:.72rem}.mpx-pic{width:26px;height:26px}.mpx-p i{min-width:26px;font-size:.85rem;padding:1px 6px}.mpx-table{padding:8px;border-width:4px;border-radius:18px}.mpx-f,.mpx-b{border-radius:7px}}
`;
let view = null;
export function mplusDispose() {
  if (!view) return; let v = view; view = null;
  clearTimeout(v.bannerT); cancelAnimationFrame(v.raf); v.ro?.disconnect();
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  try { v.audio?.close() } catch { }
}
const pname = (v, id) => v.r.players[id]?.name || 'Concorrente';
function pic(v, id) {
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="mpx-pic" style="--ink:${v.ctx.color(id)}">${esc(ch?.icon || '★')}${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
function sfx(v, kind) {
  try {
    let vol = Number(document.getElementById('spSfxVolume')?.value ?? 55) / 100; if (!vol) return; if (window.spSample?.('memory', kind, 1)) return;
    let c = v.audio || (v.audio = new (window.AudioContext || window.webkitAudioContext)()); if (c.state !== 'running') c.resume?.();
    let t = c.currentTime, tone = (type, f0, f1, d, g, dl = 0) => { let o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + dl); o.frequency.exponentialRampToValueAtTime(f1, t + dl + d); a.gain.setValueAtTime(.0001, t + dl); a.gain.linearRampToValueAtTime(g * vol, t + dl + .01); a.gain.exponentialRampToValueAtTime(.0001, t + dl + d); o.connect(a); a.connect(c.destination); o.start(t + dl); o.stop(t + dl + d + .02) };
    if (kind === 'flip') { tone('triangle', 500, 900, .08, .12); tone('sine', 1200, 700, .06, .05, .03) }
    else if (kind === 'match') [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .18, .14, i * .07));
    else if (kind === 'miss') { tone('sawtooth', 300, 180, .25, .08); tone('sawtooth', 240, 140, .3, .07, .15) }
    else if (kind === 'turn') { tone('sine', 660, 660, .12, .12); tone('sine', 880, 880, .16, .12, .12) }
    else if (kind === 'end') [392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .3, .14, i * .12));
  } catch { }
}
function banner(v, text, sub, cls = '', ms = 1300) {
  let b = v.root.querySelector('#mpx-banner'); if (!b) return;
  b.className = 'mpx-banner ' + cls; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function layout(v) {
  let g = v.root.querySelector('#mpx-grid'), tb = v.root.querySelector('.mpx-table'); if (!g || !tb) return;
  let N = v.r.mini.mplus.deck.length, W = tb.clientWidth - 20, H = Math.max(240, innerHeight - (innerWidth < 640 ? 230 : 260)), best = 4, bs = 0;
  for (let c = 3; c <= 12; c++) { let rows = Math.ceil(N / c), w = Math.min(112, (W - (c - 1) * 8) / c, (H - (rows - 1) * 8) / rows * .75); if (w > bs) { bs = w; best = c } }
  let gap = innerWidth < 640 ? 5 : 8; g.style.setProperty('--cols', best); g.style.maxWidth = Math.floor(best * bs + (best - 1) * gap) + 'px';
}
export function mplusView(r, ctx) {
  let m = r.mini, d = m.mplus;
  if (!view || view.key !== m.mplusKey || !view.root.isConnected) {
    mplusDispose();
    if (!document.getElementById('mpx-style')) { let st = document.createElement('style'); st.id = 'mpx-style'; st.textContent = css; document.head.append(st) }
    let N = d.deck.length;
    ctx.app.innerHTML = `<section class="mpx"><header class="mpx-head"><div><small class="eyebrow">VERSIONE PLUS · UN TAVOLO PER TUTTI</small><h1>Memory <em>cosmico</em><span class="mpx-plus">PLUS</span></h1><p>${N / 2} coppie · a turni · ogni carta vale 1 punto · trovi una coppia? Tocca ancora a te!</p></div><div class="mpx-left"><small>COPPIE RIMASTE</small><b id="mpx-left">${N / 2}</b></div></header>
<div class="mpx-players" id="mpx-players"></div>
<div class="mpx-status" id="mpx-status"></div>
<div class="mpx-table"><div class="mpx-grid" id="mpx-grid">${d.deck.map((s, i) => `<button class="mpx-card" data-mp="${i}" aria-label="Carta ${i + 1}"><span class="mpx-in"><span class="mpx-b">✦</span><span class="mpx-f">${s}</span></span></button>`).join('')}</div><div class="mpx-banner" id="mpx-banner"></div></div></section>`;
    view = { key: m.mplusKey, root: ctx.app.querySelector('.mpx'), listeners: [], evSeen: d.evn, r, ctx, goneSeen: new Set(Object.keys(d.gone).map(Number)) };
    let v = view, grid = v.root.querySelector('#mpx-grid');
    v.root.querySelectorAll('.mpx-card').forEach((c, i) => { if (d.gone[i]) c.classList.add('gone', 'old') });
    let onClick = ev => {
      let b = ev.target.closest('[data-mp]'); if (!b || !b.classList.contains('can')) return;
      let dd = v.r.mini.mplus; v.pend = +b.dataset.mp; b.classList.remove('can'); b.classList.add('up'); sfx(v, 'flip');
      Promise.resolve(v.ctx.send({ type: 'mplusPick', key: v.r.mini.mplusKey, serial: dd.serial, card: +b.dataset.mp })).catch(() => { v.pend = -1; paint(v) });
    };
    grid.addEventListener('click', onClick); v.listeners.push([grid, 'click', onClick]);
    v.ro = new ResizeObserver(() => layout(v)); v.ro.observe(v.root); layout(v);
    let tick = () => { if (view !== v) return; let dd = v.r.mini.mplus, bar = v.root.querySelector('#mpx-bar span'); if (bar && dd.phase === 'pick') bar.style.width = Math.max(0, Math.min(100, (dd.until - v.ctx.now()) / (dd.until - dd.at) * 100)) + '%'; v.raf = requestAnimationFrame(tick) }; v.raf = requestAnimationFrame(tick);
  }
  let v = view; v.r = r; v.ctx = ctx;
  if (v.pendSerial !== d.serial) { v.pend = -1; v.pendSerial = d.serial }
  events(v, d); paint(v);
}
function events(v, d) {
  let uid = v.ctx.uid;
  for (let e of d.ev) {
    if (e.n <= v.evSeen) continue; v.evSeen = e.n;
    if (e.t === 'turn') { sfx(v, 'turn'); if (e.id === uid) banner(v, e.again ? '🔁 Tocca ancora a te!' : '🫵 Tocca a te!', e.again ? 'Hai trovato una coppia: gira altre due carte' : 'Gira due carte', 'me', 1400); else if (e.again) banner(v, '🔁 ' + pname(v, e.id) + ' gioca ancora!', 'Ha trovato una coppia', 'good', 1200) }
    else if (e.t === 'flip') { if (e.id !== uid) sfx(v, 'flip') }
    else if (e.t === 'match') { sfx(v, 'match'); banner(v, (e.id === uid ? 'Coppia! ' : pname(v, e.id) + ': coppia! ') + '+2', e.streak > 1 ? '🔥 ' + e.streak + ' coppie di fila' : 'Ogni carta vale 1 punto', 'good', 1100); let el = v.root.querySelector(`.mpx-p[data-id="${CSS.escape(e.id)}"] i`); el?.classList.remove('bump'); void el?.offsetWidth; el?.classList.add('bump') }
    else if (e.t === 'miss') sfx(v, 'miss');
    else if (e.t === 'end') sfx(v, 'end');
  }
}
function paint(v) {
  let r = v.r, d = r.mini.mplus, uid = v.ctx.uid, now = v.ctx.now(), mine = d.turn === uid && d.phase === 'pick' && !r.players[uid]?.cpu && !v.ctx.watch;
  // Giocatori
  let ph = v.root.querySelector('#mpx-players'), key = d.ids.map(id => id + d.pts[id]).join() + d.turn;
  if (ph._k !== key) {
    ph._k = key;
    ph.innerHTML = d.ids.map(id => `<span class="mpx-p ${id === d.turn ? 'turn' : ''}" data-id="${esc(id)}" style="--ink:${v.ctx.color(id)}">${pic(v, id)}<b>${esc(id === uid ? 'Tu' : pname(v, id))}</b><i>${d.pts[id]}</i></span>`).join('');
  }
  v.root.querySelector('#mpx-left').textContent = (d.deck.length - Object.keys(d.gone).length) / 2;
  // Stato
  let st = v.root.querySelector('#mpx-status'), sk = d.phase + d.turn + mine + (d.a < 0);
  if (st._k !== sk) {
    st._k = sk;
    st.innerHTML = d.phase === 'intro' ? '<span class="t">🃏 Si gioca a turni sullo stesso tavolo: ' + d.deck.length / 2 + ' coppie in palio</span>'
      : d.phase === 'recap' ? '<span class="t">🏁 Carte finite!</span>'
        : mine ? '<span class="t me">🫵 Tocca a te: gira ' + (d.a < 0 ? 'due carte' : 'la seconda carta') + '</span><div class="mpx-bar" id="mpx-bar"><span></span></div>'
          : '<span class="t">' + pic(v, d.turn) + ' Tocca a ' + esc(pname(v, d.turn)) + (r.players[d.turn]?.cpu ? ' (CPU)' : '') + '</span>';
  }
  // Carte
  let cards = v.root.querySelectorAll('.mpx-card');
  cards.forEach((c, i) => {
    let gone = d.gone[i] !== undefined, shown = i === d.a || i === d.b || i === v.pend, show = d.phase === 'show' && (i === d.a || i === d.b);
    if (gone && !(show && d.hit)) { if (!c.classList.contains('gone')) { c.classList.add('gone', 'up'); c.style.setProperty('--ink', v.ctx.color(d.gone[i])) } c.classList.remove('can', 'hit', 'miss'); return }
    c.classList.toggle('up', shown || gone);
    c.classList.toggle('hit', show && d.hit); if (show && d.hit) c.style.setProperty('--ink', v.ctx.color(d.turn));
    c.classList.toggle('miss', show && !d.hit);
    c.classList.toggle('can', mine && !shown && !gone);
  });
  // Fine partita
  if (d.phase === 'recap' && !v.root.querySelector('.mpx-recap')) {
    let rows = d.rows || mplusRows(r, d), medal = ['🥇', '🥈', '🥉'], el = document.createElement('div'); el.className = 'mpx-recap';
    el.innerHTML = `<div><h2>🃏 Carte finite!</h2><ol>${rows.map(x => `<li class="${x.id === uid ? 'me' : ''}" style="--ink:${v.ctx.color(x.id)}"><span>${medal[x.place - 1] || x.place + '°'}</span>${pic(v, x.id)}<b>${esc(pname(v, x.id))}${x.id === uid ? ' (tu)' : ''}</b><span>${x.score} pt</span></li>`).join('')}</ol></div>`;
    v.root.querySelector('.mpx-table').append(el);
  }
}
