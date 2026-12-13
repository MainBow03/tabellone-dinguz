// Star Party · La Scalinata del Destino
// Ogni round tutti scelgono in segreto un numero: solo chi sceglie un numero che nessun altro
// ha scelto sale di altrettanti gradini. Chi arriva al gradino 11 conquista la vetta e la sua
// posizione; la partita continua finché arriva anche il penultimo, poi CONCLUSIONE e classifica.
// Grafica 2D disegnata su canvas (tempio al tramonto) con i PNG dei personaggi del roster.
export const STAIR_MS = 600000;
export const STAIR_TOP = 11;
export const stairNumbers = n => n === 5 ? [1, 2, 3, 5] : [1, 3, 5];
const CHOOSE_MS = 15000, FLIP_AT = 250, FLIP_GAP = 140, VERDICT_AT = 1500, CLIMB_AT = 1900, STEP_MS = 650, TAIL_MS = 1100, PODIUM_MS = 1400, RECAP_MS = 7500, MAX_ROUNDS = 40;
const check = (x, m) => { if (!x) throw Error(m) };
const finishOf = d => d.finish || {};
const activeIds = d => d.ids.filter(id => !Object.hasOwn(finishOf(d), id));

export function stairStart(r, now) {
  check(r.order.length >= 2 && r.order.length <= 5, 'La Scalinata del Destino richiede 2–5 giocatori.');
  let m = r.mini; m.stage = 'stairsPlay'; m.startsAt = now; m.deadline = now + STAIR_MS; m.parallelInputs = false;
  m.stairKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  m.stairs = { ids: r.order.slice(), round: 1, serial: 1, phase: 'choose', at: now, until: now + CHOOSE_MS + 2000, steps: Object.fromEntries(r.order.map(id => [id, 0])), choices: {}, from: {}, gains: {}, revealed: {}, finish: {}, last: {} };
}
export function stairPick(r, actor, action, now) {
  let m = r.mini, d = m?.stairs, act = d ? activeIds(d) : [];
  check(r.phase === 'mini' && m.stage === 'stairsPlay' && d.phase === 'choose' && act.includes(actor) && !r.players[actor].cpu && action.key === m.stairKey && action.serial === d.serial && now < d.until && !Object.hasOwn(d.choices, actor) && stairNumbers(act.length).includes(action.number), 'Scelta non disponibile.');
  d.choices[actor] = action.number;
}
export function stairDue(r, now) {
  let d = r.mini?.stairs;
  return !!d && (now >= d.until || d.phase === 'choose' && now >= d.at + 1100 && activeIds(d).every(id => r.players[id].cpu || Object.hasOwn(d.choices, id)));
}
// CPU: non conoscono le scelte degli altri; puntano alla vetta quando possono, evitano i numeri
// appena "affollati" e quando sono indietro rischiano il numero alto. Il 20% delle volte scelgono a caso.
function cpuPick(d, id, opts, rnd) {
  if (rnd() < .2) return opts[Math.floor(rnd() * opts.length)];
  let left = STAIR_TOP - d.steps[id], lead = Math.max(...d.ids.map(x => d.steps[x])), last = d.last || {}, crowd = {};
  for (let n of Object.values(last)) crowd[n] = (crowd[n] || 0) + 1;
  let big = Math.max(...opts), w = opts.map(n => {
    let v = 1;
    if (n >= left) v += 1.5 - (n - left) * .2;
    if (crowd[n] > 1) v *= .72;
    if (last[id] === n && crowd[n] > 1) v *= .7;
    if (lead - d.steps[id] >= 4 && n === big) v += .7;
    if (n === 1 && left > 1) v *= .8;
    return Math.max(.15, v);
  });
  let t = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < opts.length; i++) { t -= w[i]; if (t <= 0) return opts[i] }
  return opts.at(-1);
}
export function stairRows(d) {
  let fin = finishOf(d);
  return d.ids.map((id, i) => ({ id, i, steps: d.steps[id], arrived: Object.hasOwn(fin, id), finishRound: fin[id] ?? null }))
    .sort((a, b) => Number(b.arrived) - Number(a.arrived) || (a.arrived ? a.finishRound - b.finishRound : b.steps - a.steps) || a.i - b.i)
    .map((v, i) => ({ id: v.id, steps: v.steps, arrived: v.arrived, finishRound: v.finishRound, score: v.arrived ? 1000 - v.finishRound : v.steps, place: i + 1 }));
}
export function stairAdvance(r, action, now, seed) {
  let m = r.mini, d = m?.stairs;
  check(r.phase === 'mini' && m.stage === 'stairsPlay' && action.key === m.stairKey && action.serial === d.serial && stairDue(r, now), 'Attendi le scelte.');
  if (!d.finish) d.finish = {};
  if (d.phase === 'choose') {
    let act = activeIds(d), opts = stairNumbers(act.length), rand = seed >>> 0;
    const rnd = () => (rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0) / 4294967296;
    d.from = { ...d.steps }; d.revealed = {};
    for (let id of act) d.revealed[id] = Object.hasOwn(d.choices, id) ? d.choices[id] : r.players[id].cpu ? cpuPick(d, id, opts, rnd) : opts[Math.floor(rnd() * opts.length)];
    let counts = {}; for (let n of Object.values(d.revealed)) counts[n] = (counts[n] || 0) + 1;
    d.gains = {}; let top = 0, arrived = false;
    for (let id of act) {
      let n = d.revealed[id], gain = counts[n] === 1 ? Math.min(n, STAIR_TOP - d.steps[id]) : 0;
      d.gains[id] = gain; d.steps[id] += gain; top = Math.max(top, gain);
      if (d.steps[id] >= STAIR_TOP) { d.finish[id] = d.round; arrived = true }
    }
    d.phase = 'reveal'; d.at = now; d.until = now + CLIMB_AT + top * STEP_MS + TAIL_MS + (arrived ? PODIUM_MS : 0); d.serial++;
    return;
  }
  if (d.phase === 'reveal') {
    d.last = { ...d.revealed };
    if (activeIds(d).length <= 1 || d.round >= MAX_ROUNDS || now >= m.deadline) {
      d.phase = 'recap'; d.at = now; d.until = now + RECAP_MS; d.serial++; d.rows = stairRows(d);
      return;
    }
    d.round++; d.serial++; d.phase = 'choose'; d.at = now; d.until = now + CHOOSE_MS; d.choices = {}; d.revealed = {}; d.from = {}; d.gains = {};
    return;
  }
  m.results = (d.rows || stairRows(d)).map(v => ({ ...v })); r.phase = 'results'; r.nextAt = now + 6000;
}

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
let view = null;
export function stairDispose() {
  if (!view) return;
  let v = view; view = null; cancelAnimationFrame(v.raf); v.ro?.disconnect(); removeEventListener('keydown', v.onKey);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function hexA(hex, a) { let h = String(hex || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); let n = parseInt(h.slice(0, 6), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }

const css = `
.sd3{max-width:1500px;margin:auto;color:#fff7ea;--gold:#ffd77a}
.sd3-head{display:flex;align-items:end;justify-content:space-between;gap:10px;margin:0 0 10px}
.sd3-head h1{margin:2px 0 0;font-size:clamp(1.6rem,3.6vw,3.1rem);line-height:1;background:linear-gradient(180deg,#fff6d8,#ffc85e 55%,#ff8a4c);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(70,20,60,.55))}
.sd3-head p{margin:5px 0 0;font-size:.86rem;color:#f3d9ef;opacity:.9}
.sd3-stage{position:relative;height:clamp(460px,calc(100dvh - 190px),880px);border-radius:26px;overflow:hidden;isolation:isolate;background:#2a1748;border:2px solid rgba(255,215,140,.55);box-shadow:0 18px 50px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.12);user-select:none;-webkit-user-select:none;touch-action:manipulation}
.sd3-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.sd3-top{position:absolute;z-index:3;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none}
.sd3-chip{flex:none;display:grid;place-items:center;align-content:center;min-width:64px;padding:5px 10px;border-radius:15px;background:rgba(28,12,44,.62);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);border:1px solid rgba(255,220,160,.35);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.sd3-chip small{font-size:.55rem;letter-spacing:.16em;opacity:.8;font-weight:800}
.sd3-chip b{font-size:1.3rem;line-height:1.05;color:#ffe7a6;font-variant-numeric:tabular-nums}
.sd3-timer{position:relative;width:52px;height:52px;min-width:0;padding:0;border-radius:50%;background:conic-gradient(var(--tc,#ffd77a) var(--t,100%),rgba(255,255,255,.12) 0)}
.sd3-timer:before{content:'';position:absolute;inset:5px;border-radius:50%;background:rgba(32,14,50,.92)}
.sd3-timer b{position:relative;font-size:1.15rem}
.sd3-timer.low{--tc:#ff6b6b;animation:sd3-beat 1s infinite}
.sd3-msg{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:7px 14px;border-radius:15px;background:rgba(28,12,44,.62);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);border:1px solid rgba(255,220,160,.35);font-weight:800;font-size:.9rem;line-height:1.2}
.sd3-msg span{overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.sd3-msg i{font-style:normal;font-size:1.25rem}
.sd3-ranks{position:absolute;z-index:3;top:72px;left:10px;display:flex;flex-direction:column;gap:6px;pointer-events:none;width:178px}
.sd3-rank{display:flex;align-items:center;gap:7px;padding:4px 9px 4px 4px;border-radius:14px;background:rgba(28,12,44,.6);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.16);border-left:4px solid var(--ink);font-size:.74rem;transition:transform .3s}
.sd3-rank.me{background:rgba(70,34,86,.78);border-color:rgba(255,231,166,.6);border-left-color:var(--ink)}
.sd3-rank .av{width:30px;height:30px;flex:none;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,var(--ink));display:grid;place-items:center;overflow:hidden;font-size:1rem}
.sd3-rank .av img{width:100%;height:100%;object-fit:cover;object-position:50% 12%}
.sd3-rank div{min-width:0;flex:1}
.sd3-rank b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.76rem}
.sd3-rank small{display:block;opacity:.85;font-size:.64rem;font-variant-numeric:tabular-nums}
.sd3-rank em{font-style:normal;font-weight:1000;color:#ffe7a6;font-size:.95rem;font-variant-numeric:tabular-nums}
.sd3-pips{display:flex;gap:1px;margin-top:2px}.sd3-pips i{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.16)}.sd3-pips i.on{background:var(--ink)}
.sd3-dock{position:absolute;z-index:4;left:50%;bottom:10px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:22px;background:linear-gradient(180deg,rgba(52,22,70,.86),rgba(24,10,38,.9));backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,215,140,.45);box-shadow:0 10px 30px rgba(0,0,0,.45);max-width:calc(100% - 20px)}
.sd3-dock>p{margin:0;font-weight:900;font-size:.8rem;line-height:1.15;max-width:120px;color:#ffe7c0}
.sd3-dock>p small{display:block;font-weight:700;opacity:.75;font-size:.66rem;margin-top:2px}
.sd3-cards{display:flex;gap:8px}
button.sd3-card{position:relative;width:66px;height:84px;padding:0;border-radius:15px;cursor:pointer;display:grid;place-items:center;align-content:center;gap:2px;color:#3b1d08;background:linear-gradient(160deg,#fff8de,#ffd773 55%,#f2a447);border:2px solid #fff4cf;box-shadow:0 5px 0 #a35b1c,0 10px 18px rgba(0,0,0,.4);transition:transform .15s,filter .2s,box-shadow .15s;font-family:inherit}
button.sd3-card b{font-size:2.3rem;line-height:.95;font-weight:1000;text-shadow:0 2px 0 rgba(255,255,255,.6)}
button.sd3-card small{font-size:.58rem;font-weight:900;letter-spacing:.06em;opacity:.8}
button.sd3-card:hover:not(:disabled){transform:translateY(-4px) rotate(-1.5deg)}
button.sd3-card:active:not(:disabled){transform:translateY(3px);box-shadow:0 2px 0 #a35b1c,0 5px 10px rgba(0,0,0,.4)}
button.sd3-card:disabled{cursor:default;filter:grayscale(.65) brightness(.62)}
button.sd3-card.picked{filter:none;transform:translateY(-6px);background:linear-gradient(160deg,#f4fff0,#8ff0b0 55%,#33c27a);box-shadow:0 5px 0 #17703f,0 0 0 3px #fff,0 0 26px rgba(140,255,180,.85);color:#08311a}
button.sd3-card.picked:after{content:'✓';position:absolute;top:-9px;right:-9px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#fff;color:#17703f;font-size:.9rem;font-weight:1000;box-shadow:0 2px 6px rgba(0,0,0,.35)}
.sd3-dock.wait button.sd3-card:not(.picked){opacity:.45}
.sd3-banner{position:absolute;z-index:5;left:50%;top:38%;transform:translate(-50%,-50%);padding:12px 26px;border-radius:20px;background:linear-gradient(180deg,rgba(255,250,232,.97),rgba(255,214,128,.97));color:#4a1f08;font-size:clamp(1.1rem,3.4vw,2.1rem);font-weight:1000;text-align:center;box-shadow:0 12px 36px rgba(0,0,0,.45);pointer-events:none;display:none;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.sd3-banner.show{display:block;animation:sd3-pop .35s cubic-bezier(.2,1.6,.4,1)}
.sd3-banner.bad{background:linear-gradient(180deg,#ffe6e0,#ff9a86);color:#5a1406}
.sd3-banner.good{background:linear-gradient(180deg,#efffe6,#8ff0a8);color:#0c3d1a}
.sd3-recap{position:absolute;inset:0;z-index:8;display:none;place-items:center;align-content:center;gap:12px;padding:18px;background:radial-gradient(circle at 50% 35%,rgba(70,30,90,.72),rgba(14,6,24,.9));backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
.sd3-recap.show{display:grid}
.sd3-recap h2{margin:0;font-size:clamp(2.2rem,8vw,4.8rem);letter-spacing:.08em;line-height:1;background:linear-gradient(180deg,#fff8dc,#ffcf5c 50%,#ff8a3c);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 rgba(90,30,10,.6));animation:sd3-zoom .7s cubic-bezier(.2,1.5,.4,1) both}
.sd3-recap ol{list-style:none;margin:0;padding:0;display:grid;gap:7px;width:min(460px,100%)}
.sd3-recap li{display:flex;align-items:center;gap:10px;padding:6px 12px 6px 6px;border-radius:16px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-left:5px solid var(--ink);opacity:0;animation:sd3-in .45s ease-out forwards;animation-delay:var(--d)}
.sd3-recap li.me{background:rgba(255,215,122,.2);border-color:rgba(255,231,166,.7);border-left-color:var(--ink)}
.sd3-recap li>span{width:34px;text-align:center;font-size:1.4rem;font-weight:1000}
.sd3-recap li .av{width:40px;height:40px;border-radius:50%;overflow:hidden;flex:none;background:radial-gradient(circle at 40% 35%,#fff,var(--ink));display:grid;place-items:center}
.sd3-recap li .av img{width:100%;height:100%;object-fit:cover;object-position:50% 12%}
.sd3-recap li b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sd3-recap li em{font-style:normal;font-size:.78rem;opacity:.88;white-space:nowrap}
@keyframes sd3-pop{from{transform:translate(-50%,-50%) scale(.55);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes sd3-zoom{from{transform:scale(2.2);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes sd3-in{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}
@keyframes sd3-beat{50%{transform:scale(1.08)}}
@media(max-width:760px){
 .sd3-head p{display:none}.sd3-head{margin-bottom:6px}
 .sd3-stage{height:clamp(470px,calc(100dvh - 120px),860px);border-radius:20px}
 .sd3-ranks{top:68px;right:10px;width:auto;flex-direction:row;gap:5px}
 .sd3-rank{flex:1;min-width:0;flex-direction:column;gap:2px;padding:4px 3px 5px;border-left-width:1px;border-top:3px solid var(--ink);text-align:center}
 .sd3-rank.me{border-top-color:var(--ink)}
 .sd3-rank .av{width:26px;height:26px}.sd3-rank b{font-size:.62rem;max-width:100%}.sd3-rank small{display:none}.sd3-rank div{width:100%}.sd3-rank em{font-size:.8rem}
 .sd3-msg{font-size:.76rem;padding:6px 10px}.sd3-chip{min-width:52px;padding:4px 8px}.sd3-chip b{font-size:1.1rem}.sd3-timer{width:46px;height:46px}
 .sd3-dock{gap:8px;padding:8px}.sd3-dock>p{max-width:72px;font-size:.72rem}.sd3-dock>p small{display:none}
 button.sd3-card{width:58px;height:72px}button.sd3-card b{font-size:1.95rem}
}
@media(max-height:540px) and (orientation:landscape){
 .sd3-head{display:none}
 .sd3-stage{height:calc(100dvh - 16px);min-height:300px;border-radius:16px}
 .sd3-top{top:6px;left:6px;right:6px}.sd3-chip{min-width:46px;padding:2px 7px}.sd3-chip b{font-size:1rem}.sd3-timer{width:42px;height:42px}.sd3-msg{font-size:.74rem;padding:4px 10px}
 .sd3-ranks{top:56px;left:6px;width:132px;gap:4px;flex-direction:column;right:auto}
 .sd3-rank{flex-direction:row;text-align:left;border-top:1px solid rgba(255,255,255,.16);border-left:4px solid var(--ink);padding:3px 7px 3px 3px}
 .sd3-rank .av{width:22px;height:22px}.sd3-rank b{font-size:.64rem}.sd3-rank small{display:none}
 .sd3-dock{left:auto;right:6px;bottom:6px;top:56px;transform:none;flex-direction:column;justify-content:center;padding:8px 7px;gap:6px}
 .sd3-dock>p{max-width:76px;text-align:center;font-size:.66rem}.sd3-dock>p small{display:none}
 .sd3-cards{flex-direction:column;gap:6px}
 button.sd3-card{width:60px;height:44px;border-radius:12px}button.sd3-card b{font-size:1.5rem}button.sd3-card small{display:none}
 .sd3-recap h2{font-size:2.4rem}.sd3-recap li{padding:3px 10px 3px 4px}.sd3-recap li .av{width:28px;height:28px}.sd3-recap ol{gap:4px}
}
`;

export function stairView(r, ctx) {
  let d = r.mini.stairs;
  if (!view || view.key !== r.mini.stairKey || !view.stage.isConnected) {
    stairDispose();
    if (!document.getElementById('sd3-style')) { let st = document.createElement('style'); st.id = 'sd3-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = '<section class="sd3"><header class="sd3-head"><div><small class="eyebrow">STAR PARTY · TEMPIO DEL TRAMONTO</small><h1>La Scalinata del Destino</h1><p>Scegli il numero che nessun altro sceglierà: solo i numeri unici salgono. Undici gradini fino alla vetta!</p></div></header>'
      + '<div class="sd3-stage"><canvas></canvas><div class="sd3-top"><div class="sd3-chip"><small>ROUND</small><b class="sd3-round">1</b></div><div class="sd3-chip sd3-timer"><b>15</b></div><div class="sd3-msg"><i>🎲</i><span></span></div></div>'
      + '<div class="sd3-ranks"></div><div class="sd3-banner"></div><div class="sd3-dock"><p></p><div class="sd3-cards"></div></div><div class="sd3-recap"></div></div></section>';
    let stage = ctx.app.querySelector('.sd3-stage'), canvas = stage.querySelector('canvas');
    let v = view = { r, ctx, key: r.mini.stairKey, stage, canvas, g: canvas.getContext('2d'), imgs: {}, sent: false, lastFrame: 0, w: 0, h: 0, dpr: 1, geo: null, bg: null, fx: [], seenLand: {}, rot: {} };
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
      let d = v.r.mini.stairs, opts = stairNumbers(activeIds(d).length), k = Number(e.key);
      if (opts.includes(k)) { let b = v.stage.querySelector('.sd3-card[data-n="' + k + '"]'); if (b && !b.disabled) b.click() }
    };
    addEventListener('keydown', v.onKey);
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage); resize(v);
    let tick = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) stairDispose(); return }
      v.raf = requestAnimationFrame(tick);
      if (ts - v.lastFrame < 30) return;
      v.lastFrame = ts; frame(v, ts);
    };
    v.raf = requestAnimationFrame(tick);
  }
  view.r = r; view.ctx = ctx; hud(view);
}

// ---------- HUD ----------
function avatarHTML(v, id) { let a = v.imgs[id]; return '<span class="av">' + (a?.src ? '<img src="' + esc(a.src) + '" alt="">' : esc(a?.icon || '★')) + '</span>' }
function hud(v) {
  let { r, ctx } = v, d = r.mini.stairs, now = ctx.now(), st = v.stage, me = ctx.uid, fin = finishOf(d), act = activeIds(d);
  let choosing = d.phase === 'choose', mine = Object.hasOwn(d.choices, me), iPlay = act.includes(me) && !r.players[me]?.cpu;
  let can = choosing && iPlay && !mine && now < d.until && !v.sent;
  st.querySelector('.sd3-round').textContent = d.round;
  let timer = st.querySelector('.sd3-timer'), left = Math.max(0, d.until - now);
  if (choosing) { timer.style.visibility = ''; timer.querySelector('b').textContent = Math.ceil(left / 1000); timer.style.setProperty('--t', clamp(left / CHOOSE_MS, 0, 1) * 100 + '%'); timer.classList.toggle('low', left < 5000) }
  else timer.style.visibility = 'hidden';
  // Messaggio di stato
  let waiting = act.filter(id => !r.players[id].cpu && !Object.hasOwn(d.choices, id)).length, msg, icon;
  if (d.phase === 'recap') { icon = '🏁'; msg = 'Scalata conclusa!' }
  else if (Object.hasOwn(fin, me)) { let place = stairRows(d).findIndex(x => x.id === me) + 1; icon = '🏆'; msg = 'Sei in vetta: ' + place + '° posto! Guarda gli altri salire.' }
  else if (choosing) {
    if (now - d.at < 1800 && d.round === 1) { icon = '⛰️'; msg = 'Undici gradini fino alla vetta. Scegli un numero unico!' }
    else if (mine) { icon = '🤫'; msg = 'Hai scelto ' + d.choices[me] + '. ' + (waiting ? 'Attendi ' + (waiting === 1 ? '1 giocatore' : waiting + ' giocatori') + '…' : 'Svelamento!') }
    else if (iPlay) { icon = '🎲'; msg = 'Scegli in segreto: se un altro sceglie lo stesso numero, restate fermi!' }
    else { icon = '👀'; msg = 'I concorrenti stanno scegliendo…' }
  } else { icon = '✨'; msg = 'Solo chi ha un numero unico sale!' }
  let mk = icon + msg;
  if (v.msgKey !== mk) { v.msgKey = mk; st.querySelector('.sd3-msg i').textContent = icon; st.querySelector('.sd3-msg span').textContent = msg }
  // Dock dei numeri
  let dock = st.querySelector('.sd3-dock'), opts = stairNumbers(act.length), dk = [d.serial, d.phase, mine && d.choices[me], can, iPlay, opts.join()].join(':');
  if (v.dockKey !== dk) {
    v.dockKey = dk;
    let p = dock.querySelector('p'), cards = dock.querySelector('.sd3-cards'), pick = choosing ? d.choices[me] : d.revealed?.[me];
    dock.classList.toggle('wait', !can);
    if (Object.hasOwn(fin, me) && !(d.phase === 'reveal' && d.gains?.[me])) p.innerHTML = '🏆 In vetta!<small>Hai già conquistato la tua posizione</small>';
    else if (!iPlay) p.innerHTML = '👀 Spettatore<small>Segui la scalata</small>';
    else if (choosing) p.innerHTML = mine ? '🤫 Scelto!<small>Nessuno vede il tuo numero</small>' : 'Scegli<small>1 tocco · tasti ' + opts.join(' ') + '</small>';
    else p.innerHTML = 'Svelati!<small>' + (d.gains?.[me] ? '+' + d.gains[me] + ' gradini' : 'Numero doppio: fermo') + '</small>';
    cards.replaceChildren();
    for (let n of opts) {
      let b = document.createElement('button'); b.className = 'sd3-card' + (pick === n && iPlay ? ' picked' : ''); b.dataset.n = n;
      b.innerHTML = '<b>' + n + '</b><small>' + (n === 1 ? 'GRADINO' : 'GRADINI') + '</small>'; b.disabled = !can;
      b.onclick = async () => {
        if (v.sent || !can) return; v.sent = true; b.classList.add('picked'); dock.classList.add('wait'); for (let c of cards.children) c.disabled = true;
        try { await ctx.send({ type: 'stairsPick', number: n, key: r.mini.stairKey, serial: d.serial }) }
        catch (e) { b.classList.remove('picked') }
        finally { v.sent = false; v.dockKey = ''; if (view === v) hud(v) }
      };
      cards.append(b);
    }
  }
  // Classifica laterale
  let shownD = d.phase === 'reveal' ? { ...d, steps: { ...d.steps, ...d.from }, finish: Object.fromEntries(Object.entries(fin).filter(([id]) => !d.gains?.[id])) } : d, rows = stairRows(shownD), rk = rows.map(x => x.id + x.steps + (Object.hasOwn(d.choices, x.id) || r.players[x.id].cpu ? 'y' : 'n')).join() + d.phase + d.serial;
  if (v.rankKey !== rk) {
    v.rankKey = rk;
    st.querySelector('.sd3-ranks').innerHTML = rows.map((x, i) => {
      let arrived = Object.hasOwn(finishOf(shownD), x.id), shownSteps = d.phase === 'reveal' ? (d.from?.[x.id] ?? x.steps) : x.steps;
      let state = arrived ? '🏆 ' + (i + 1) + '°' : choosing ? (Object.hasOwn(d.choices, x.id) || r.players[x.id].cpu ? '✓ pronto' : '… sceglie') : (d.gains?.[x.id] ? '+' + d.gains[x.id] : act.includes(x.id) || d.gains?.[x.id] === 0 ? 'fermo' : '');
      return '<div class="sd3-rank' + (x.id === me ? ' me' : '') + '" style="--ink:' + ctx.color(x.id) + '">' + avatarHTML(v, x.id) + '<div><b>' + esc(r.players[x.id]?.name || '?') + (x.id === me ? ' (tu)' : '') + '</b><small>' + esc(state) + '</small><span class="sd3-pips">' + Array.from({ length: STAIR_TOP }, (_, j) => '<i class="' + (j < shownSteps ? 'on' : '') + '"></i>').join('') + '</span></div><em>' + (arrived ? '★' : shownSteps) + '</em></div>';
    }).join('');
    v.geo = null;
  }
  // Conclusione
  let recap = st.querySelector('.sd3-recap');
  if (d.phase === 'recap' && !recap.classList.contains('show')) {
    let medal = ['🥇', '🥈', '🥉'];
    recap.innerHTML = '<h2>CONCLUSIONE</h2><ol>' + (d.rows || rows).map((x, i) => '<li class="' + (x.id === me ? 'me' : '') + '" style="--ink:' + ctx.color(x.id) + ';--d:' + (700 + i * 180) + 'ms"><span>' + (medal[i] || (i + 1) + '°') + '</span>' + avatarHTML(v, x.id) + '<b>' + esc(r.players[x.id]?.name || 'Concorrente') + (x.id === me ? ' (tu)' : '') + '</b><em>' + (x.arrived ? 'in vetta al round ' + x.finishRound : x.steps + '/11 gradini') + '</em></li>').join('') + '</ol>';
    recap.classList.add('show');
  } else if (d.phase !== 'recap') recap.classList.remove('show');
}

// ---------- Geometria ----------
function resize(v) {
  let w = v.stage.clientWidth, h = v.stage.clientHeight;
  if (!w || !h) return;
  v.dpr = Math.min(devicePixelRatio || 1, 2); v.w = w; v.h = h;
  v.canvas.width = Math.round(w * v.dpr); v.canvas.height = Math.round(h * v.dpr);
  v.geo = null;
}
function free(v) {
  let s = v.stage.getBoundingClientRect(), box = { l: 0, t: 0, r: v.w, b: v.h };
  const rect = sel => { let e = v.stage.querySelector(sel); if (!e || e.offsetParent === null) return null; let q = e.getBoundingClientRect(); return { l: q.left - s.left, t: q.top - s.top, r: q.right - s.left, b: q.bottom - s.top, w: q.width, h: q.height } };
  let top = rect('.sd3-top'), ranks = rect('.sd3-ranks'), dock = rect('.sd3-dock');
  if (top) box.t = top.b + 4;
  if (ranks) { if (ranks.h > ranks.w) box.l = ranks.r + 6; else box.t = Math.max(box.t, ranks.b + 4) }
  if (dock) { if (dock.h > dock.w) box.r = dock.l - 6; else box.b = dock.t - 2 }
  return box;
}
function geometry(v) {
  let f = free(v), n = v.r.mini.stairs.ids.length, fw = f.r - f.l, fh = f.b - f.t;
  // Il tempio è centrato sull'area libera; in orizzontale su telefono resta più compatto.
  let k = .072, s = i => 1 / (1 + k * i), W0 = Math.min(fw * .94, fh * 1.25, 820), lane0 = W0 * .84 / Math.max(n, 3);
  let c0 = Math.min(lane0 * 1.25, fh * .26), sum = 0;
  for (let i = 1; i <= STAIR_TOP; i++) sum += s(i) * (i === STAIR_TOP ? 1 + 2.3 : 2);
  let plaza = c0 * .55, head = c0 * s(STAIR_TOP) * 2.5 + 14;
  let unit = Math.max(4, (fh - plaza - head) / sum), cx = (f.l + f.r) / 2;
  let steps = [], y = f.b - plaza;
  steps.push({ i: 0, front: f.b + 40, back: y, w: W0 * 1.25, wb: W0, s: 1, riser: 0, mid: f.b - plaza * .45 });
  for (let i = 1; i <= STAIR_TOP; i++) {
    let sc = s(i), riser = unit * sc, tread = unit * sc * (i === STAIR_TOP ? 2.3 : 1), front = y - riser, back = front - tread;
    steps.push({ i, bottom: y, front, back, w: W0 * sc, wb: W0 * s(i + (i === STAIR_TOP ? 2.4 : 1)), s: sc, riser, tread, mid: front - tread * (i === STAIR_TOP ? .42 : .5) });
    y = back;
  }
  return { f, n, cx, W0, unit, steps, c0, top: y, laneW: i => steps[i].w * .84 / Math.max(n, 3), laneX: (i, j) => cx + (j - (n - 1) / 2) * (steps[i].w * .84 / Math.max(n, 3)) * (n <= 2 ? 1.25 : 1) };
}

// ---------- Sfondo statico (cielo, montagne, tempio, scalinata) ----------
function paintBackground(v) {
  let G = v.geo, cv = document.createElement('canvas'); cv.width = v.canvas.width; cv.height = v.canvas.height;
  let g = cv.getContext('2d'), W = v.w, H = v.h, rnd = mulberry(1337), cx = G.cx, top = G.steps[STAIR_TOP];
  g.scale(v.dpr, v.dpr);
  // Cielo al tramonto
  let horizon = top.back + (G.f.b - top.back) * .32;
  let sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1c1147'); sky.addColorStop(.28, '#4b2878'); sky.addColorStop(clamp(horizon / H - .06, .35, .8), '#c8578a'); sky.addColorStop(clamp(horizon / H + .04, .4, .9), '#ffaa6e'); sky.addColorStop(1, '#ffd79a');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { let x = rnd() * W, y = rnd() * horizon * .75, r = rnd() * 1.3 + .3; g.fillStyle = `rgba(255,246,225,${.25 + rnd() * .6 * (1 - y / horizon)})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
  // Sole dietro la vetta
  let sunY = top.back - G.c0 * top.s * .6, sunR = Math.min(W, H) * .2;
  let glow = g.createRadialGradient(cx, sunY, 0, cx, sunY, sunR * 3.2);
  glow.addColorStop(0, 'rgba(255,240,190,.95)'); glow.addColorStop(.18, 'rgba(255,200,120,.6)'); glow.addColorStop(.5, 'rgba(255,140,120,.18)'); glow.addColorStop(1, 'rgba(255,120,140,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff1c6'; g.beginPath(); g.arc(cx, sunY, sunR * .42, 0, 7); g.fill();
  // Montagne lontane (due strati)
  const ridge = (base, amp, col, seed, rough) => {
    let rr = mulberry(seed); g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    let y = base, pts = 18;
    for (let i = 0; i <= pts; i++) { let x = i / pts * W, peak = Math.sin(i * 1.7 + seed) * .5 + .5; y = base - amp * (.35 + .65 * peak * (rough + rr() * (1 - rough))); g.lineTo(x, y) }
    g.lineTo(W, H); g.fill();
  };
  ridge(horizon + 10, H * .2, '#7a3f7e', 3, .4);
  ridge(horizon + 30, H * .14, '#5a2c66', 9, .5);
  // Nebbiolina sull'orizzonte
  let mist = g.createLinearGradient(0, horizon - 30, 0, horizon + 80); mist.addColorStop(0, 'rgba(255,190,170,0)'); mist.addColorStop(.6, 'rgba(255,190,170,.35)'); mist.addColorStop(1, 'rgba(255,190,170,0)');
  g.fillStyle = mist; g.fillRect(0, horizon - 30, W, 110);
  // Rupe in cui è scolpita la scalinata
  let base = G.steps[1], rockTop = top.back - G.unit * .4;
  for (let side of [-1, 1]) {
    let rr = mulberry(side > 0 ? 77 : 41), x0 = cx + side * top.wb * .62, x1 = cx + side * base.w * .58;
    let grd = g.createLinearGradient(0, rockTop, 0, H); grd.addColorStop(0, '#6d3a62'); grd.addColorStop(.5, '#4a2549'); grd.addColorStop(1, '#2a1430');
    g.fillStyle = grd; g.beginPath(); g.moveTo(x0, rockTop);
    let edge = side * Math.max(W, 900);
    for (let i = 1; i <= 7; i++) { let t = i / 7, x = x0 + (cx + edge - x0) * t, y = rockTop + (H * .5 - rockTop) * Math.pow(t, .7) + (rr() - .5) * G.unit * 3; g.lineTo(x, y) }
    g.lineTo(cx + edge, H); g.lineTo(x1, H); g.lineTo(x1 + side * G.unit * 1.2, base.front); g.closePath(); g.fill();
    // Venature della roccia
    g.strokeStyle = 'rgba(255,190,200,.13)'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { let t = rr(), x = x0 + (x1 - x0) * t + side * rr() * W * .3, y = rockTop + (H - rockTop) * (.15 + rr() * .8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + side * (20 + rr() * 60), y + 10 + rr() * 30); g.lineTo(x + side * (40 + rr() * 80), y + 5 + rr() * 50); g.stroke() }
    // Cespugli e alberelli sulla rupe
    for (let i = 0; i < 6; i++) { let t = .1 + rr() * .85, x = x0 + side * (20 + rr() * Math.max(80, W * .3)), y = rockTop + (H - rockTop) * t * .9 + 10, r = 8 + rr() * 16; g.fillStyle = i % 2 ? '#3e7a5f' : '#2f6450'; g.beginPath(); g.arc(x, y, r, 0, 7); g.arc(x + r * .8, y + 3, r * .75, 0, 7); g.arc(x - r * .8, y + 4, r * .7, 0, 7); g.fill(); g.fillStyle = 'rgba(255,200,150,.18)'; g.beginPath(); g.arc(x - r * .3, y - r * .4, r * .5, 0, 7); g.fill() }
  }
  // Piazza di partenza
  let p0 = G.steps[0], b1 = G.steps[1];
  let pz = g.createLinearGradient(0, b1.bottom, 0, H); pz.addColorStop(0, '#c9a585'); pz.addColorStop(1, '#8c6450');
  g.fillStyle = pz; g.beginPath(); g.moveTo(cx - b1.w * .62, b1.bottom); g.lineTo(cx + b1.w * .62, b1.bottom); g.lineTo(cx + p0.w * .7, H); g.lineTo(cx - p0.w * .7, H); g.fill();
  g.strokeStyle = 'rgba(90,50,40,.35)'; g.lineWidth = 1;
  for (let i = 1; i < 4; i++) { let y = b1.bottom + (H - b1.bottom) * i / 4; g.beginPath(); g.moveTo(cx - W, y); g.lineTo(cx + W, y); g.stroke() }
  for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(cx + i * b1.w * .1, b1.bottom); g.lineTo(cx + i * p0.w * .13, H); g.stroke() }
  // Mosaico a stella sulla piazza
  g.save(); g.translate(cx, (b1.bottom + Math.min(H, G.f.b + 30)) / 2 + 6); g.scale(1, .32);
  g.fillStyle = 'rgba(255,215,122,.35)'; star(g, 0, 0, G.W0 * .16, G.W0 * .07, 8); g.fill(); g.restore();
  // Scalinata: da dietro verso davanti
  for (let i = STAIR_TOP; i >= 1; i--) drawStep(g, v, G.steps[i]);
  // Portale dorato in vetta
  drawGate(g, G, top);
  v.bg = cv;
}
function star(g, x, y, R, r, n) { g.beginPath(); for (let i = 0; i < n * 2; i++) { let a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) } g.closePath() }
function drawStep(g, v, st) {
  let G = v.geo, cx = G.cx, n = G.n, i = st.i, fog = (i - 1) / (STAIR_TOP - 1) * .38;
  let wf = st.w / 2, wb = st.wb / 2;
  // Pedata (trapezio)
  let tg = g.createLinearGradient(0, st.back, 0, st.front);
  tg.addColorStop(0, i === STAIR_TOP ? '#f3d9a6' : '#e3c7a2'); tg.addColorStop(1, i === STAIR_TOP ? '#ffe9bb' : '#f3dcb8');
  g.fillStyle = tg; g.beginPath(); g.moveTo(cx - wb, st.back); g.lineTo(cx + wb, st.back); g.lineTo(cx + wf, st.front); g.lineTo(cx - wf, st.front); g.fill();
  // Alzata
  let rg = g.createLinearGradient(0, st.front, 0, st.bottom); rg.addColorStop(0, '#b78563'); rg.addColorStop(1, '#8b5a47');
  let wl = (v.geo.steps[i - 1]?.wb ?? st.w) / 2;
  g.fillStyle = rg; g.beginPath(); g.moveTo(cx - wf, st.front); g.lineTo(cx + wf, st.front); g.lineTo(cx + Math.max(wf, wl * .98), st.bottom); g.lineTo(cx - Math.max(wf, wl * .98), st.bottom); g.fill();
  // Tappeti colorati delle corsie
  let ids = v.r.mini.stairs.ids;
  ids.forEach((id, j) => {
    let col = v.ctx.color(id), lw = G.laneW(i) * .78 / 2, xf = G.laneX(i, j), xb = cx + (xf - cx) * st.wb / st.w, lwb = lw * st.wb / st.w;
    g.fillStyle = hexA(col, .34); g.beginPath(); g.moveTo(xb - lwb, st.back); g.lineTo(xb + lwb, st.back); g.lineTo(xf + lw, st.front); g.lineTo(xf - lw, st.front); g.fill();
    g.fillStyle = hexA(col, .55); g.fillRect(xf - lw, st.front, lw * 2, st.riser);
    g.fillStyle = 'rgba(255,233,170,.55)'; g.fillRect(xf - lw, st.front, 2, st.riser); g.fillRect(xf + lw - 2, st.front, 2, st.riser);
  });
  // Spigolo luminoso
  g.fillStyle = 'rgba(255,248,225,.9)'; g.fillRect(cx - wf, st.front - 1, wf * 2, Math.max(1.5, st.riser * .12));
  g.fillStyle = 'rgba(60,20,40,.25)'; g.fillRect(cx - wf, st.bottom - Math.max(1, st.riser * .14), wf * 2, Math.max(1, st.riser * .14));
  // Balaustre laterali con numero del gradino
  for (let side of [-1, 1]) {
    let bw = st.w * .075, x = cx + side * (wf + bw * .35), hTop = st.front - st.riser * 1.1;
    g.fillStyle = '#d9b48d'; g.fillRect(x - bw / 2, hTop, bw, st.bottom - hTop);
    g.fillStyle = '#f6dcb4'; g.fillRect(x - bw / 2, hTop, bw, Math.max(2, st.riser * .22));
    g.fillStyle = 'rgba(90,40,40,.25)'; g.fillRect(x + (side < 0 ? -bw / 2 : bw / 2 - 2), hTop, 2, st.bottom - hTop);
    if (side < 0 && i < STAIR_TOP) {
      let fs = Math.max(8, Math.min(bw * .9, st.riser * .95));
      g.font = '900 ' + fs + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#7a3d1e'; g.fillText(i, x, (hTop + st.bottom) / 2 + 1);
      g.fillStyle = '#ffe9a6'; g.fillText(i, x, (hTop + st.bottom) / 2);
    }
  }
  // Velo atmosferico sui gradini lontani
  if (fog > 0) { g.fillStyle = `rgba(255,180,170,${fog * .35})`; g.beginPath(); g.moveTo(cx - wb - st.w * .12, st.back); g.lineTo(cx + wb + st.w * .12, st.back); g.lineTo(cx + wf + st.w * .12, st.bottom); g.lineTo(cx - wf - st.w * .12, st.bottom); g.fill() }
}
function drawGate(g, G, top) {
  let cx = G.cx, wb = top.wb, ph = G.c0 * top.s * 2.1, pw = wb * .07, y = top.back + 2, xL = cx - wb * .46, xR = cx + wb * .46;
  for (let x of [xL, xR]) {
    let pg = g.createLinearGradient(x - pw, 0, x + pw, 0); pg.addColorStop(0, '#c9873a'); pg.addColorStop(.45, '#ffe39a'); pg.addColorStop(1, '#b06d2c');
    g.fillStyle = pg; g.fillRect(x - pw / 2, y - ph, pw, ph);
    g.fillStyle = '#ffeeb8'; g.fillRect(x - pw * .75, y - ph - pw * .3, pw * 1.5, pw * .45); g.fillRect(x - pw * .75, y - pw * .35, pw * 1.5, pw * .35);
  }
  g.lineWidth = pw * .8; g.strokeStyle = '#f2b857'; g.beginPath(); g.ellipse(cx, y - ph, (xR - xL) / 2, ph * .42, 0, Math.PI, 0); g.stroke();
  g.lineWidth = pw * .25; g.strokeStyle = '#fff0bf'; g.beginPath(); g.ellipse(cx, y - ph, (xR - xL) / 2, ph * .42, 0, Math.PI, 0); g.stroke();
  g.fillStyle = '#ffd776'; star(g, cx, y - ph - ph * .42, pw * 1.3, pw * .55, 5); g.fill();
}

// ---------- Frame ----------
function frame(v, ts) {
  let { r, ctx } = v, d = r.mini.stairs, now = ctx.now(), g = v.g;
  if (!v.w) resize(v);
  if (!v.w) return;
  hud(v);
  if (!v.geo) { v.geo = geometry(v); paintBackground(v) }
  let G = v.geo, t = ts / 1000;
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(v.bg, 0, 0); g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  let top = G.steps[STAIR_TOP];
  // Nuvole che scorrono
  for (let i = 0; i < 5; i++) {
    let speed = 6 + i * 3, x = ((i * 271 + t * speed) % (v.w + 300)) - 150, y = 30 + i * (top.back * .22) % Math.max(40, top.back * .9);
    g.fillStyle = `rgba(255,214,226,${.12 + i % 2 * .07})`; g.beginPath(); g.ellipse(x, y + 60, 70 + i * 12, 14 + i * 2, 0, 0, 7); g.ellipse(x + 40, y + 52, 40, 14, 0, 0, 7); g.fill();
  }
  // Portale: bagliore pulsante
  let gy = top.back - G.c0 * top.s * 1.05, pulse = .75 + Math.sin(t * 2.2) * .25, rad = top.wb * .45;
  let pg = g.createRadialGradient(G.cx, gy, 0, G.cx, gy, rad);
  pg.addColorStop(0, `rgba(255,248,214,${.75 * pulse})`); pg.addColorStop(.4, `rgba(255,214,140,${.35 * pulse})`); pg.addColorStop(1, 'rgba(255,170,120,0)');
  g.fillStyle = pg; g.beginPath(); g.arc(G.cx, gy, rad, 0, 7); g.fill();
  g.save(); g.translate(G.cx, gy); g.rotate(t * .6); g.fillStyle = `rgba(255,236,170,${.5 + .3 * pulse})`; star(g, 0, 0, top.wb * .07, top.wb * .03, 5); g.fill(); g.restore();
  // Lanterne sulle balaustre (tremolano)
  for (let i = 1; i < STAIR_TOP; i += 2) {
    let st = G.steps[i];
    for (let side of [-1, 1]) {
      let x = G.cx + side * (st.w / 2 + st.w * .026), y = st.front - st.riser * 1.1 - st.w * .03, fl = .8 + Math.sin(t * 9 + i * 3 + side) * .1 + Math.sin(t * 13.3 + i) * .08, rr = st.w * .07 * fl;
      let lg = g.createRadialGradient(x, y, 0, x, y, rr * 2.4); lg.addColorStop(0, 'rgba(255,236,170,.95)'); lg.addColorStop(.25, 'rgba(255,180,90,.55)'); lg.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = lg; g.beginPath(); g.arc(x, y, rr * 2.4, 0, 7); g.fill();
      g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(x, y, Math.max(1.5, rr * .28), 0, 7); g.fill();
    }
  }
  // Lucciole
  for (let i = 0; i < 14; i++) {
    let x = (Math.sin(t * .3 + i * 2.1) * .5 + .5) * v.w, y = top.back + (Math.sin(t * .23 + i * 1.3) * .5 + .5) * (v.h - top.back), a = .35 + Math.sin(t * 3 + i) * .35;
    if (a <= 0) continue; g.fillStyle = `rgba(255,240,170,${a})`; g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill();
  }
  drawPlayers(v, d, now, t);
  drawFx(v, now);
  banner(v, d, now);
}

function playerState(v, d, id, j, now) {
  let G = v.geo, el = now - d.at, steps = d.steps[id], from = d.from?.[id] ?? steps, gain = d.gains?.[id] || 0, pos = steps, hop = 0, landing = -1;
  if (d.phase === 'reveal') {
    let k = clamp((el - CLIMB_AT) / STEP_MS, 0, gain);
    pos = from + k;
    let frac = k - Math.floor(k);
    if (k > 0 && k < gain) hop = Math.sin(frac * Math.PI);
    if (k > 0) landing = Math.floor(k);
  }
  let i0 = Math.floor(pos), i1 = Math.min(STAIR_TOP, i0 + 1), f = pos - i0, s0 = G.steps[i0], s1 = G.steps[i1];
  let e = ease(f), x = G.laneX(i0, j) + (G.laneX(i1, j) - G.laneX(i0, j)) * e, y = s0.mid + (s1.mid - s0.mid) * e, sc = s0.s + (s1.s - s0.s) * e;
  return { x, y: y - hop * G.c0 * sc * .45, ground: y, s: sc, pos, hop, landing };
}
function drawPlayers(v, d, now, t) {
  let { r, ctx } = v, G = v.geo, g = v.g, el = now - d.at, fin = finishOf(d), rows = stairRows(d), me = ctx.uid;
  let list = d.ids.map((id, j) => ({ id, j, ...playerState(v, d, id, j, now) })).sort((a, b) => a.ground - b.ground);
  for (let p of list) {
    let { id, j } = p, col = ctx.color(id), c = G.c0 * p.s, revealed = d.phase === 'reveal' && Object.hasOwn(d.revealed || {}, id);
    let verdict = revealed && el >= VERDICT_AT, unique = verdict && d.gains[id] > 0, blocked = verdict && !d.gains[id];
    let shake = blocked && el < VERDICT_AT + 500 ? Math.sin(el * .09) * c * .05 : 0;
    let bob = d.phase === 'choose' ? Math.sin(t * 2.4 + j * 1.3) * c * .015 : 0;
    // Atterraggio: polvere e scintille
    if (p.landing >= 0) { let key = d.serial + ':' + id + ':' + p.landing; if (!v.seenLand[key] && p.hop === 0 || !v.seenLand[key] && p.landing > 0 && p.hop < .15) { v.seenLand[key] = 1; burst(v, p.x, p.ground, col, c, p.pos >= STAIR_TOP ? 28 : 8, now) } }
    // Ombra
    g.fillStyle = `rgba(40,10,30,${.35 - p.hop * .2})`; g.beginPath(); g.ellipse(p.x, p.ground, c * .3 * (1 - p.hop * .3), c * .07, 0, 0, 7); g.fill();
    // Anello del giocatore locale / alone per chi sale
    if (id === me) { g.strokeStyle = hexA(col, .6 + Math.sin(t * 4) * .3); g.lineWidth = Math.max(2, c * .035); g.beginPath(); g.ellipse(p.x, p.ground, c * .38, c * .1, 0, 0, 7); g.stroke() }
    if (unique && d.phase === 'reveal') { let a = g.createRadialGradient(p.x, p.y - c * .5, 0, p.x, p.y - c * .5, c * .7); a.addColorStop(0, 'rgba(150,255,190,.45)'); a.addColorStop(1, 'rgba(150,255,190,0)'); g.fillStyle = a; g.beginPath(); g.arc(p.x, p.y - c * .5, c * .7, 0, 7); g.fill() }
    // Personaggio PNG
    let a = v.imgs[id], img = a?.img, x = p.x + shake, y = p.y + bob;
    if (img && img.complete && img.naturalWidth && !img.failed) {
      let ar = img.naturalWidth / img.naturalHeight, hh = c, ww = hh * ar; if (ww > c * 1.05) { ww = c * 1.05; hh = ww / ar }
      let squash = p.hop > 0 ? 1 + p.hop * .05 : 1;
      g.save(); if (blocked && el < VERDICT_AT + 700) g.filter = 'saturate(.6) brightness(.9)';
      g.drawImage(img, x - ww / 2, y - hh * squash, ww, hh * squash); g.restore();
    } else {
      g.fillStyle = col; g.beginPath(); g.arc(x, y - c * .45, c * .32, 0, 7); g.fill();
      g.font = Math.round(c * .38) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a?.icon || '★', x, y - c * .45);
    }
    // Nome sotto i piedi
    let fs = clamp(c * .13, 9, 13), name = (r.players[id]?.name || '?').slice(0, 12) + (id === me ? ' · TU' : '');
    g.font = '900 ' + fs + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let tw = g.measureText(name).width + 12, ny = p.y + fs * .95;
    g.fillStyle = id === me ? col : 'rgba(30,10,40,.78)'; roundRect(g, x - tw / 2, ny - fs * .75, tw, fs * 1.5, fs * .75); g.fill();
    g.strokeStyle = col; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = id === me ? '#1d0b24' : '#fff'; g.fillText(name, x, ny + .5);
    // Fumetto sopra la testa
    let by = y - c - clamp(c * .2, 12, 22), bs = clamp(c * .34, 20, 36);
    if (Object.hasOwn(fin, id) && !(d.phase === 'reveal' && d.gains[id] && el < CLIMB_AT + d.gains[id] * STEP_MS)) {
      let place = rows.findIndex(x => x.id === id) + 1;
      badge(g, x, by, bs, place === 1 ? '#ffd24a' : place === 2 ? '#dfe7f2' : place === 3 ? '#f0a66a' : '#c9a0ff', place + '°', '#3b1d08', 1 + Math.sin(t * 3 + j) * .04);
    } else if (d.phase === 'choose' && activeIds(d).includes(id)) {
      let ready = Object.hasOwn(d.choices, id) || r.players[id].cpu && el > 900 + j * 450;
      if (ready) card(g, x, by, bs, 1, 'back', col);
      else { let dots = '.'.repeat(1 + Math.floor(t * 3 + j) % 3); bubble(g, x, by, bs, dots) }
    } else if (revealed) {
      let ft = el - FLIP_AT - j * FLIP_GAP, flip = clamp(ft / 300, 0, 1), sx = Math.abs(Math.cos(flip * Math.PI)), face = flip >= .5 ? 'front' : 'back';
      let colr = verdict ? (unique ? '#4fe08a' : '#ff6b6b') : '#fff3d0';
      let pop = verdict && el < VERDICT_AT + 300 ? 1 + Math.sin((el - VERDICT_AT) / 300 * Math.PI) * .25 : 1;
      card(g, x, by, bs * pop, Math.max(.06, sx), face, col, d.revealed[id], colr);
      if (blocked) { let bx = x + bs * .42, byy = by - bs * .5, q = bs * .2; g.fillStyle = '#c81e3a'; g.beginPath(); g.arc(bx, byy, q * 1.25, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, q * .35); g.lineCap = 'round'; g.beginPath(); g.moveTo(bx - q * .5, byy - q * .5); g.lineTo(bx + q * .5, byy + q * .5); g.moveTo(bx + q * .5, byy - q * .5); g.lineTo(bx - q * .5, byy + q * .5); g.stroke() }
      if (unique && el >= VERDICT_AT && el < CLIMB_AT + d.gains[id] * STEP_MS + 600) { g.font = '1000 ' + Math.round(bs * .55) + 'px system-ui,sans-serif'; g.fillStyle = '#b6ffcc'; g.strokeStyle = '#0c3d1a'; g.lineWidth = 3; g.strokeText('+' + d.gains[id], x + bs * .85, by - bs * .45); g.fillText('+' + d.gains[id], x + bs * .85, by - bs * .45) }
    }
  }
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
function bubble(g, x, y, s, text) {
  g.fillStyle = 'rgba(255,250,240,.95)'; roundRect(g, x - s * .55, y - s * .45, s * 1.1, s * .8, s * .3); g.fill();
  g.beginPath(); g.moveTo(x - s * .12, y + s * .33); g.lineTo(x, y + s * .55); g.lineTo(x + s * .12, y + s * .33); g.fill();
  g.font = '1000 ' + Math.round(s * .5) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#5b2a6e'; g.fillText(text, x, y - s * .1);
}
function card(g, x, y, s, sx, face, col, n, fill) {
  let w = s * .78, h = s;
  g.save(); g.translate(x, y); g.scale(sx, 1);
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
  if (face === 'back') {
    let bg = g.createLinearGradient(0, -h / 2, 0, h / 2); bg.addColorStop(0, '#6a3a92'); bg.addColorStop(1, '#3a1a5c');
    g.fillStyle = bg; roundRect(g, -w / 2, -h / 2, w, h, s * .14); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = col; g.lineWidth = Math.max(2, s * .07); g.stroke();
    g.fillStyle = '#ffd77a'; star(g, 0, 0, s * .22, s * .1, 5); g.fill();
  } else {
    g.fillStyle = fill || '#fff3d0'; roundRect(g, -w / 2, -h / 2, w, h, s * .14); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, s * .07); g.stroke();
    g.font = '1000 ' + Math.round(s * .7) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a1230'; g.fillText(n, 0, s * .04);
  }
  g.restore();
}
function badge(g, x, y, s, fill, text, ink, k) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = fill; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; star(g, 0, 0, s * .62, s * .42, 8); g.fill(); g.shadowColor = 'transparent';
  g.font = '1000 ' + Math.round(s * .42) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(text, 0, 1);
  g.restore();
}
function burst(v, x, y, col, c, count, now) {
  let rnd = mulberry((x * 13 + y * 7 + now) | 0);
  for (let i = 0; i < count; i++) { let a = -Math.PI * rnd(), sp = c * (.6 + rnd() * 1.6); v.fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - c * .5, born: now, life: 600 + rnd() * 600, col: rnd() < .5 ? col : '#ffe7a6', r: 1.5 + rnd() * c * .035 }) }
  if (v.fx.length > 260) v.fx.splice(0, v.fx.length - 260);
}
function drawFx(v, now) {
  let g = v.g;
  v.fx = v.fx.filter(p => now - p.born < p.life);
  for (let p of v.fx) {
    let k = (now - p.born) / 1000, a = 1 - (now - p.born) / p.life;
    g.fillStyle = p.col; g.globalAlpha = Math.max(0, a); g.beginPath(); g.arc(p.x + p.vx * k, p.y + p.vy * k + 400 * k * k * (p.r > 3 ? 1 : .6), p.r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
function banner(v, d, now) {
  let el = now - d.at, txt = '', cls = '', fin = finishOf(d), names = ids => ids.map(id => v.r.players[id]?.name || '?');
  if (d.phase === 'choose' && d.round === 1 && el < 1800) txt = '⛰️ Verso la vetta!';
  else if (d.phase === 'choose' && d.round > 1 && el < 1100) txt = 'Round ' + d.round;
  else if (d.phase === 'reveal') {
    let ids = Object.keys(d.revealed || {}), climbers = ids.filter(id => d.gains[id] > 0), top = Math.max(0, ...ids.map(id => d.gains[id] || 0)), climbEnd = CLIMB_AT + top * STEP_MS;
    let arrived = ids.filter(id => Object.hasOwn(fin, id) && d.gains[id] > 0);
    if (el < VERDICT_AT) txt = 'SVELATI!';
    else if (!climbers.length && el < VERDICT_AT + 1800) { txt = 'Tutti bloccati! Nessuno sale'; cls = 'bad' }
    else if (arrived.length && el >= climbEnd + 150) { txt = '🏆 ' + names(arrived).join(' e ') + (arrived.length > 1 ? ' conquistano' : ' conquista') + ' la vetta!'; cls = 'good' }
  }
  let el2 = v.stage.querySelector('.sd3-banner'), key = txt + cls;
  if (v.bannerKey !== key) { v.bannerKey = key; el2.textContent = txt; el2.className = 'sd3-banner' + (txt ? ' show ' + cls : '') }
}
