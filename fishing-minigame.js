// Star Party · Pesca della fortuna — minigioco 3D al porto.
// Tutti i giocatori corrono al porto, il vecchio pescatore Baffo pesca un forziere e regala 5 diamanti a testa.
// Poi 60 secondi per raccogliere più perle: pesca mirando alle ombre nell'acqua, gabbiani con le perle nel becco,
// bolle d'ostrica, bottiglie con messaggio, il polpo ladro, la marea d'oro e la bancarella dei diamanti.
export const FISH_MS = 60000;
const INTRO_MS = 13500, RUN_END = 4500, FISHER_END = 10500, RECAP_MS = 7000, MAX_SCORE = 600;
const SARDINE = [17000, 25000], OCTO_AT = 31500, OCTO_MS = 4500, OCTO_TAPS = 6, OCTO_STEAL = 5, GOLD_AT = 45000, GULL_MS = 6800;
const START_GEMS = 5;
// Ritmo: lancio, attesa dopo la cattura e velocità di nuoto dei pesci (un po' più calmi).
const CAST_MS = 650, SHOW_MS = 800, SWIM = .78;
const check = (v, m) => { if (!v) throw Error(m) };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Cosa si può pescare. v = perle, mash = colpi per tirarlo su.
const KINDS = {
  fish: { icon: '🐟', name: 'Pesciolino', v: 1, mash: 0, size: .85 },
  crab: { icon: '🦀', name: 'Granchio', v: 2, mash: 2, size: .8 },
  puffer: { icon: '🐡', name: 'Pesce palla', v: 2, mash: 3, size: 1 },
  oyster: { icon: '🦪', name: 'Ostrica perlata', v: 3, mash: 4, size: .95, glow: '#dff2ff' },
  golden: { icon: '🐠', name: 'Pesce dorato', v: 5, mash: 6, size: 1.2, glow: '#ffd24a' },
  chest: { icon: '🧰', name: 'Forziere', v: 8, mash: 9, size: 1.55, glow: '#ffb02e' },
  jelly: { icon: '🪼', name: 'Medusa', v: 0, mash: 0, size: 1.05, glow: '#ff7ad9' },
  boot: { icon: '👢', name: 'Scarpa vecchia', v: 0, mash: 0 },
  bottle: { icon: '🍾', name: 'Messaggio in bottiglia', v: 0, mash: 2 }
};

// Eventi condivisi (uguali per tutti): gabbiani, bottiglie.
const schedCache = new Map();
function schedule(key) {
  if (schedCache.has(key)) return schedCache.get(key);
  let R = rng(hash(key + ':porto'));
  let gulls = [6000, 12500, 20000, 27000, 36500, 42500, 49500, 55000].map((t, i) => ({ id: i, t: t + Math.round((R() - .5) * 1400), dir: i % 2 ? -1 : 1, gold: i === 3 || i === 6, h: 4.4 + R() * 1.6, z: -(6.5 + R() * 5) }));
  let s = { gulls, bottles: [{ t: 8500, x: R() * 2 - 1 }, { t: 33500, x: R() * 2 - 1 }] };
  schedCache.set(key, s); return s;
}

// CPU: un "diario di pesca" deterministico. Totale tra ~30 e ~60 perle: un buon giocatore le batte.
const planCache = new Map();
function cpuPlan(id, key) {
  let ck = id + '|' + key; if (planCache.has(ck)) return planCache.get(ck);
  let R = rng(hash(ck)), skill = .25 + (hash(key + '#' + id) % 1000) / 1000 * .75, ev = [], t = 800 + R() * 1500;
  for (; ;) {
    let sard = t >= SARDINE[0] && t < SARDINE[1];
    t += lerp(6000, 4300, skill) * (.8 + R() * .45) * (sard ? .7 : 1);
    if (t >= FISH_MS - 400) break;
    let x = R(), k = x < .03 + .04 * skill ? 'chest' : x < .12 + .08 * skill ? 'golden' : x < .32 + .1 * skill ? 'oyster' : x < .5 ? 'puffer' : x < .62 ? 'crab' : x < .9 + .08 * skill ? 'fish' : 'boot';
    if (sard && k !== 'chest' && k !== 'golden') k = R() < .6 ? 'fish' : 'puffer';
    ev.push({ t: Math.round(t), k, n: KINDS[k].v * (t >= GOLD_AT ? 2 : 1) });
  }
  for (let g of schedule(key).gulls) if (R() < .25 + .5 * skill) { let tt = Math.round(g.t + GULL_MS * (.3 + R() * .4)); ev.push({ t: tt, k: 'gull', n: (g.gold ? 5 : 2) * (tt >= GOLD_AT ? 2 : 1) }) }
  for (let b = 4000; b < FISH_MS - 1000; b += 5000) if (R() < .2 + .4 * skill) ev.push({ t: Math.round(b + 1500 + R() * 2000), k: 'bubble', n: b >= GOLD_AT ? 2 : 1 });
  let stolen = R() > .3 + .55 * skill;
  ev.sort((a, b) => a.t - b.t);
  let pos = ev.reduce((s, e) => s + e.n, 0), target = 30 + skill * 30 + (R() - .5) * 6, f = target / Math.max(1, pos);
  for (let e of ev) if (e.n > 0) e.n = Math.max(1, Math.round(e.n * f));
  ev.push({ t: OCTO_AT + OCTO_MS, k: stolen ? 'octo' : 'octoWin', n: stolen ? -OCTO_STEAL : 2 });
  ev.push({ t: FISH_MS, k: 'gem', n: Math.floor(R() * 3) });
  ev.sort((a, b) => a.t - b.t);
  let cum = 0; for (let e of ev) { let before = cum; cum = Math.max(0, cum + e.n); e.n = cum - before; e.cum = cum }
  let plan = { ev, skill }; planCache.set(ck, plan); return plan;
}
function cpuScoreAt(id, key, ms) { let s = 0; for (let e of cpuPlan(id, key).ev) { if (e.t > ms) break; s = e.cum } return s }

// ---------------------------------------------------------------------------------------------
// Logica condivisa (eseguita dall'host / dal motore della stanza)
// ---------------------------------------------------------------------------------------------
export function fishStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'fishPlay'; m.parallelInputs = true;
  m.fishKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  m.introAt = now; m.startsAt = now + INTRO_MS; m.deadline = m.startsAt + FISH_MS;
  m.fish = { ids: r.order.slice(), score: Object.fromEntries(r.order.map(id => [id, 0])), last: {}, done: {} };
}
function validScore(a) { return Number.isFinite(a.score) && a.score >= 0 && a.score <= MAX_SCORE }
export function fishProgress(r, actor, a, now) {
  let m = r.mini, d = m?.fish;
  check(r.phase === 'mini' && m.stage === 'fishPlay' && a.key === m.fishKey && d.ids.includes(actor) && !r.players[actor]?.cpu && now >= m.startsAt - 1000 && now <= m.deadline + 4000 && validScore(a), 'Aggiornamento pesca non valido.');
  if (d.done[actor]) return;
  d.score[actor] = Math.round(a.score);
  if (a.kind) d.last[actor] = { k: String(a.kind).slice(0, 12), n: Math.round(Number(a.n) || 0), at: now };
}
export function fishFinish(r, actor, a, now) {
  let m = r.mini, d = m?.fish;
  check(r.phase === 'mini' && m.stage === 'fishPlay' && a.key === m.fishKey && d.ids.includes(actor) && !r.players[actor]?.cpu && now >= m.startsAt && now <= m.deadline + 6000 && validScore(a), 'Fine pesca non valida.');
  if (d.done[actor]) return;
  d.score[actor] = Math.round(a.score); d.done[actor] = true;
}
// Finisce allo scadere dei 60 secondi (con un piccolo margine per gli ultimi punteggi).
export function fishComplete(r, now) {
  let m = r.mini, d = m?.fish;
  if (r.phase !== 'mini' || m?.stage !== 'fishPlay' || !d || now < m.deadline) return false;
  if (now >= m.deadline + 4000) return true;
  return now >= m.deadline + 1000 && d.ids.every(id => r.players[id]?.cpu || d.done[id]);
}
function fishRows(r) {
  let m = r.mini, d = m.fish;
  return d.ids.map((id, i) => ({ id, i, score: r.players[id]?.cpu ? cpuScoreAt(id, m.fishKey, FISH_MS) : Math.round(d.score[id] || 0) }))
    .sort((a, b) => b.score - a.score || a.i - b.i).map((v, i) => ({ id: v.id, score: v.score, place: i + 1 }));
}
export function fishEnd(r, now) {
  let m = r.mini;
  check(fishComplete(r, now), 'Pesca ancora in corso.');
  m.revealRows = fishRows(r); m.stage = 'fishRecap'; m.revealAt = now; r.nextAt = now + RECAP_MS;
}
export function fishRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'fishRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v }));
  r.phase = 'results'; r.nextAt = now + 6000;
}

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
let view = null;
const BAD_IMG = new Set();
const MOBILE = typeof matchMedia !== 'undefined' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const SLOT = 3.4, DECK_Y = 1.35, STAND_Z = .9;
const slotX = (i, n) => (i - (n - 1) / 2) * SLOT;
const waveH = (x, z, t) => .12 * Math.sin(.35 * x + 1.1 * t) + .09 * Math.sin(.5 * z - .9 * t + x * .2) + .05 * Math.sin(1.3 * x + .8 * z + 2 * t);

const css = `
.pf-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.pf-wrap .pf-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:4px 0 14px}
.pf-wrap .pf-head h1{font-size:clamp(2rem,4vw,3.6rem);margin:4px 0;line-height:1}
.pf-wrap .pf-head p{color:#d7cbe8;margin:6px 0 0}
.pf-wrap .pf-clock{padding:10px 18px;text-align:center;min-width:150px}
.pf-wrap .pf-clock b{display:block;font-size:2rem}
.pf-wrap .pf-layout{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:16px}
.pf-wrap .pf-world{position:relative;height:clamp(400px,68vh,760px);overflow:hidden;background:#7cc6ee;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:crosshair}
.pf-wrap .pf-world canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.pf-chars,.pf-fx{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.pf-fx{z-index:4}
.pf-char{position:absolute;left:0;top:0;display:grid;justify-items:center;align-content:end;will-change:transform}
.pf-char img{width:100%;height:100%;object-fit:contain;object-position:50% 100%;filter:drop-shadow(0 3px 0 rgba(0,0,0,.25)) drop-shadow(0 0 2px #fff)}
.pf-char .pf-fb{position:absolute;bottom:8%;font-size:var(--fs,40px);line-height:1;display:none}
.pf-char.noimg img{display:none}.pf-char.noimg .pf-fb{display:block}
.pf-char b{position:absolute;bottom:-10px;padding:2px 9px;border-radius:999px;font-size:.68rem;font-weight:900;white-space:nowrap;color:#fff;background:linear-gradient(180deg,rgba(60,40,140,.9),rgba(24,14,64,.92));border:1.5px solid var(--ink,#fff);box-shadow:0 0 10px color-mix(in srgb,var(--ink,#fff) 50%,transparent)}
.pf-char.me b{background:linear-gradient(180deg,#ffe27a,#ffad2e);color:#3a1a00}
.pf-char.run{animation:pf-run .32s ease-in-out infinite alternate}
@keyframes pf-run{from{margin-top:0}to{margin-top:-9px}}
.pf-char .pf-score{position:absolute;top:-24px;padding:1px 8px;border-radius:999px;background:rgba(10,30,60,.72);font-weight:900;font-size:.74rem;white-space:nowrap;color:#fff}
.pf-pop{position:absolute;transform:translate(-50%,-50%);font-weight:1000;font-size:1.15rem;white-space:nowrap;text-shadow:0 2px 0 #2a1060,0 0 10px rgba(0,0,0,.4);animation:pf-pop 1.3s ease-out forwards;color:#fff}
.pf-pop.big{font-size:1.7rem}.pf-pop.bad{color:#ff9aa8}.pf-pop.gold{color:#ffe27a}
.pf-pop i{font-style:normal;font-size:1.6em;display:block;text-align:center;line-height:1}
@keyframes pf-pop{0%{opacity:0;margin-top:20px;scale:.5}15%{opacity:1;scale:1.15}30%{scale:1}100%{opacity:0;margin-top:-80px}}
.pf-pearl{position:absolute;left:0;top:0;width:18px;height:18px;margin:-9px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#f3ecff 35%,#c9c1e6 70%,#9c93c6);box-shadow:0 0 10px rgba(255,255,255,.9);transition:transform .7s cubic-bezier(.5,-0.4,.6,1),opacity .2s .65s;z-index:5}
.pf-gem{position:absolute;left:0;top:0;font-size:26px;margin:-13px;transition:transform .9s cubic-bezier(.45,-0.5,.5,1),opacity .2s .85s;z-index:5;filter:drop-shadow(0 0 8px #7ff3ff)}
.pf-top{position:absolute;left:12px;right:12px;top:12px;display:flex;gap:8px;align-items:flex-start;z-index:5;pointer-events:none}
.pf-chip{padding:7px 14px;text-align:center;min-width:76px}
.pf-chip b{display:block;font-size:1.7rem;line-height:1.05}
.pf-chip small{font-size:.62rem}
.pf-chip.pearls b::before{content:'';display:inline-block;width:.62em;height:.62em;border-radius:50%;margin-right:.18em;vertical-align:.05em;background:radial-gradient(circle at 35% 30%,#fff,#ece6ff 40%,#a89fd0);box-shadow:0 0 8px #fff}
.pf-chip.time{margin-left:auto}
.pf-chip.time.hurry b{animation:pf-hurry .5s infinite alternate}
@keyframes pf-hurry{to{filter:drop-shadow(0 0 10px #ff5f7a)}}
.pf-banner{position:absolute;left:50%;top:84px;translate:-50% 0;z-index:6;padding:10px 20px;border-radius:999px;font-weight:900;font-size:1.02rem;white-space:nowrap;display:none;pointer-events:none;color:#fff;background:linear-gradient(180deg,rgba(70,46,160,.92),rgba(32,18,86,.94));border:1px solid rgba(220,205,255,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 0 30px rgba(139,107,255,.45);animation:pf-ban .5s cubic-bezier(.2,1.4,.4,1) both;max-width:92%;text-overflow:ellipsis;overflow:hidden}
.pf-banner.gold{background:linear-gradient(180deg,#ffe27a,#ff9f2e);color:#3a1a00;border-color:#fff3c0;box-shadow:0 0 34px rgba(255,190,60,.75)}
.pf-banner.bad{background:linear-gradient(180deg,#8f3bd6,#4a1478);border-color:#f0b8ff}
@keyframes pf-ban{from{opacity:0;scale:.8}to{opacity:1;scale:1}}
.pf-call{position:absolute;left:50%;top:44%;translate:-50% -50%;z-index:6;font-size:clamp(2.2rem,8vw,4.6rem);font-weight:1000;white-space:nowrap;pointer-events:none;display:none;background:linear-gradient(180deg,#fff 0%,#fff3b0 40%,#ffb12e 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 #6a2fc0) drop-shadow(0 12px 22px rgba(0,0,0,.5))}
.pf-call.on{display:block;animation:pf-callp .45s cubic-bezier(.2,1.6,.4,1) infinite alternate}
@keyframes pf-callp{from{scale:1}to{scale:1.12}}
.pf-start{position:absolute;inset:0;display:none;place-items:center;z-index:7;pointer-events:none}
.pf-start span{font-size:clamp(5rem,16vw,10rem);font-weight:1000;background:linear-gradient(180deg,#fff 0%,#fff3b0 40%,#ffb12e 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 5px 0 #6a2fc0) drop-shadow(0 14px 26px rgba(0,0,0,.55));animation:pf-callp .5s cubic-bezier(.2,1.5,.4,1) infinite alternate}
.pf-hint{position:absolute;left:50%;bottom:14px;translate:-50% 0;z-index:5;margin:0;padding:6px 14px;border-radius:999px;background:rgba(10,20,50,.62);font-size:.8rem;font-weight:800;color:#fff;pointer-events:none;white-space:nowrap;max-width:calc(100% - 250px);overflow:hidden;text-overflow:ellipsis}
.pf-reel{position:absolute;left:50%;top:24%;translate:-50% 0;width:min(300px,64%);z-index:6;display:none;pointer-events:none;text-align:center}
.pf-reel.on{display:block}
.pf-reel b{display:block;font-size:1.05rem;color:#fff;text-shadow:0 2px 0 #2a1060;margin-bottom:6px}
.pf-reel div{height:16px;border-radius:99px;background:rgba(0,0,0,.45);border:2px solid rgba(255,255,255,.6);overflow:hidden}
.pf-reel i{display:block;height:100%;width:0;background:linear-gradient(90deg,#6dffcf,#ffd24a);transition:width .1s}
.pf-reel em{display:block;height:4px;margin-top:4px;border-radius:9px;background:#ff5f7a;transform-origin:left}
.pf-shop{position:absolute;right:12px;bottom:12px;z-index:6;display:grid;gap:7px;justify-items:end}
.pf-gems{padding:5px 12px;border-radius:999px;font-weight:1000;font-size:1rem;color:#fff;background:linear-gradient(180deg,rgba(30,120,170,.9),rgba(10,50,100,.92));border:1px solid #9ff3ff;box-shadow:0 0 16px rgba(127,243,255,.45)}
.pf-gems small{font-weight:700;opacity:.8;font-size:.62rem;display:block;letter-spacing:.04em}
.pf-shop button{display:flex;align-items:center;gap:7px;padding:8px 12px;border-radius:16px!important;border:0!important;font-weight:900;font-size:.82rem;color:#fff!important;background:radial-gradient(circle at 35% 25%,#d9fbff 0%,#5fdcff 30%,#1593d6 100%)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.6),0 4px 0 #0b5a8a,0 0 18px rgba(95,220,255,.5)!important;touch-action:none;cursor:pointer;min-height:44px}
.pf-shop button:active:not(:disabled){transform:translateY(3px)}
.pf-shop button:disabled{filter:grayscale(.75) brightness(.7)}
.pf-shop button span{font-size:1.25rem}
.pf-shop button em{font-style:normal;padding:1px 7px;border-radius:99px;background:rgba(0,0,0,.3);font-size:.74rem}
.pf-shop button.on{background:radial-gradient(circle at 35% 25%,#fff6cf,#ffc94a 40%,#ff8f3a)!important;box-shadow:0 4px 0 #9a4a00,0 0 22px rgba(255,200,80,.8)!important}
.pf-finish{position:absolute;inset:0;z-index:8;display:grid;place-items:center;background:radial-gradient(circle,rgba(20,10,50,.3),rgba(10,5,30,.72))}
.pf-finish>div{text-align:center;padding:24px 34px;border-radius:26px;background:linear-gradient(180deg,rgba(70,46,160,.94),rgba(24,14,64,.96));border:1px solid rgba(220,205,255,.5);box-shadow:0 0 50px rgba(139,107,255,.5);animation:pf-ban .5s both}
.pf-finish h2{font-size:2.2rem;margin:6px 0;color:#ffe39a}
.pf-finish strong{font-size:2.6rem;display:block}
.pf-finish p{margin:6px 0 0;color:#d8ccff}
.pf-side{padding:18px;display:flex;flex-direction:column;gap:9px}
.pf-side h2{margin:0}
.pf-side>p{margin:0;font-size:.82rem;color:#d8ccff}
.pf-rank{display:flex;align-items:center;gap:9px;padding:6px 10px}
.pf-rank .av{width:38px;height:38px;flex:none;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--ink) 35%,rgba(0,0,0,.3));border:2px solid var(--ink);overflow:hidden;font-size:1.3rem}
.pf-rank .av img{width:100%;height:100%;object-fit:contain}
.pf-rank b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.9rem}
.pf-rank strong{font-size:1.1rem;font-variant-numeric:tabular-nums;color:#ffe39a}
.pf-tips{margin:4px 0 0;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.06);font-size:.78rem;line-height:1.45;color:#e6dcff}
.pf-tips b{color:#ffe39a}
.pf-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#1a1030}
@media(max-width:950px){.pf-wrap .pf-layout{grid-template-columns:1fr}.pf-side{display:grid;grid-template-columns:1fr 1fr;align-items:start}.pf-side h2,.pf-side>p,.pf-tips{grid-column:1/-1}}
@media(max-height:520px) and (orientation:landscape){.pf-wrap .pf-head{display:none}.pf-wrap .pf-world{height:calc(100vh - 70px);height:calc(100dvh - 70px)}.pf-wrap .pf-layout{grid-template-columns:minmax(0,1fr) 200px}.pf-side{display:flex;padding:10px;max-height:calc(100dvh - 70px);overflow:auto}.pf-tips,.pf-side>p{display:none}.pf-chip b{font-size:1.25rem}.pf-hint{display:none}.pf-banner{top:62px;font-size:.88rem}.pf-shop{right:8px;bottom:8px;display:flex;align-items:center;gap:6px}.pf-gems{padding:4px 9px;font-size:.9rem}.pf-gems small{display:none}.pf-shop button{padding:5px 9px;font-size:.74rem;min-height:40px}.pf-shop button b{display:none}.pf-reel{top:30%}.pf-rank{gap:6px;padding:4px 6px}.pf-rank .av{width:28px;height:28px;border-radius:9px}.pf-rank b{font-size:.74rem}.pf-rank strong{font-size:.9rem}.pf-side h2{font-size:1rem}}
@media(max-width:650px){.pf-wrap .pf-head h1{font-size:1.9rem}.pf-wrap .pf-head p{display:none}.pf-wrap .pf-clock{display:none}.pf-top{gap:5px;left:8px;right:8px;top:8px}.pf-chip{min-width:56px;padding:5px 9px}.pf-chip b{font-size:1.25rem}.pf-hint{bottom:auto;top:64px;max-width:94%;font-size:.72rem}.pf-banner{top:96px;font-size:.84rem;white-space:normal;text-align:center;width:max-content;max-width:90%}.pf-shop{right:8px;bottom:8px;display:flex;align-items:center;gap:6px}.pf-gems{padding:4px 9px;font-size:.9rem}.pf-gems small{display:none}.pf-shop button{padding:6px 10px;font-size:.74rem}.pf-shop button b{display:none}.pf-reel{top:40%}.pf-side{grid-template-columns:1fr}}
`;

// Solo per i test automatici.
export const fishDebugView = () => view;

export function fishDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf);
  for (let [el, type, fn] of v.listeners || []) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  for (let t of v.timers || []) clearTimeout(t);
  try { v.audio?.ctx.close() } catch { }
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { x.map?.dispose(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
}

export function fishView(r, ctx) {
  if (!view || view.key !== r.mini.fishKey || !view.world.isConnected) {
    fishDispose();
    if (!document.getElementById('pf-style')) { let st = document.createElement('style'); st.id = 'pf-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="pf-wrap sr-wrap"><header class="pf-head sr-head"><div><small class="eyebrow">STAR PARTY · PORTO 3D</small><h1>Pesca <em>della fortuna</em></h1><p>Raccogli più perle di tutti in 60 secondi: pesca, acchiappa i gabbiani, scoppia le bolle e spendi bene i diamanti!</p></div><div class="pf-clock sr-clock"><small>TEMPO</small><b id="pf-clock">1:00</b><small id="pf-clock-note">Tutti al porto!</small></div></header>
<div class="pf-layout"><div class="pf-world sr-world" id="pf-world">
<div class="pf-chars" id="pf-chars"></div><div class="pf-fx" id="pf-fx"></div>
<div class="pf-top"><div class="pf-chip sr-chip pearls" id="pf-pchip"><b id="pf-score">0</b><small>PERLE</small></div><div class="pf-chip sr-chip"><b id="pf-pos">1°</b><small>POSIZIONE</small></div><div class="pf-chip sr-chip time" id="pf-tchip"><b id="pf-time">60</b><small>SECONDI</small></div></div>
<div class="pf-banner" id="pf-banner"></div>
<div class="pf-call" id="pf-call">ABBOCCA!</div>
<div class="pf-reel" id="pf-reel"><b>TIRA! TOCCA SVELTO!</b><div><i id="pf-reel-bar"></i></div><em id="pf-reel-time"></em></div>
<div class="pf-start" id="pf-start"><span>3</span></div>
<p class="pf-hint" id="pf-hint">Tutti al porto!</p>
<div class="pf-shop"><div class="pf-gems" id="pf-gems">💎 0<small>ogni 💎 rimasto = 1 perla</small></div>
<button type="button" id="pf-buy-hook" aria-label="Amo d'oro, costa 1 diamante"><span>🪝</span><b>Amo d'oro</b><em>1💎</em></button>
<button type="button" id="pf-buy-lamp" aria-label="Lampara, costa 2 diamanti"><span>🏮</span><b>Lampara</b><em>2💎</em></button></div>
<div class="pf-fallback" id="pf-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il tuo dispositivo non supporta WebGL.</p></div></div>
</div>
<aside class="pf-side sr-side"><h2>Classifica perle</h2><p>Tutti pescano dallo stesso porto: vince chi ha più perle allo scadere dei 60 secondi.</p><div id="pf-ranks"></div>
<div class="pf-tips"><b>Pesca:</b> tocca il mare vicino a un'ombra (le luccicanti valgono di più), quando abbocca tocca subito e poi tocca svelto per tirare.<br><b>Evita</b> le meduse rosa! · Tocca i <b>gabbiani</b> e le <b>bolle</b> · Scaccia il <b>polpo</b> · Negli ultimi 15 s c'è la <b>marea d'oro</b> (perle doppie).<br><b>💎 Diamanti:</b> 🪝 amo d'oro = prossima cattura doppia · 🏮 lampara = 8 s di pesci rari. Quelli non spesi valgono 1 perla.</div></aside></div></section>`;
    let world = ctx.app.querySelector('#pf-world');
    let v = view = {
      key: r.mini.fishKey, r, ctx, world, listeners: [], timers: [], raf: 0, lastFrame: 0, t0: performance.now(),
      score: 0, gems: START_GEMS, gemsShown: 0, hooks: 0, lampUntil: 0, state: 'idle', stateAt: 0, shadows: [], bubbles: [], bottles: [], gullsGot: new Set(), gullsDrop: [],
      octoTaps: 0, octoDone: false, dirty: false, lastSend: 0, sending: false, finished: false, nextBubble: 0, nextShadow: 0, pops: [], seen: {}, cpuSeen: {}, msgs: new Set(), madeBottles: new Set(), aim: null
    };
    let me = r.mini.fish.ids.indexOf(ctx.uid); v.myIdx = me < 0 ? 0 : me; v.x0 = slotX(v.myIdx, r.mini.fish.ids.length);
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    on(world, 'pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); unlockAudio(v); tap(v, e.clientX, e.clientY) }, { passive: false });
    on(world, 'pointermove', e => { v.aim = [e.clientX, e.clientY] });
    on(world, 'contextmenu', e => e.preventDefault());
    const buy = (which, e) => { e.preventDefault(); e.stopPropagation(); unlockAudio(v); shop(v, which) };
    on(world.querySelector('#pf-buy-hook'), 'pointerdown', e => buy('hook', e), { passive: false });
    on(world.querySelector('#pf-buy-lamp'), 'pointerdown', e => buy('lamp', e), { passive: false });
    on(window, 'keydown', e => {
      if (!world.isConnected) return;
      if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; unlockAudio(v); let b = world.getBoundingClientRect(); let a = v.aim || [b.left + b.width / 2, b.top + b.height * .45]; tap(v, a[0], a[1], true) }
      if (e.code === 'Digit1' || e.code === 'KeyQ') shop(v, 'hook');
      if (e.code === 'Digit2' || e.code === 'KeyE') shop(v, 'lamp');
    });
    ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => {
      console.warn('Pesca della fortuna 3D non disponibile', e);
      let f = world.querySelector('#pf-fallback'); if (f) f.style.display = 'grid';
    });
    let tick = ts => {
      if (view !== v || !world.isConnected) { if (view === v) fishDispose(); return }
      v.raf = requestAnimationFrame(tick);
      let dt = Math.min(.1, (ts - v.lastFrame || 16) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (err) { console.error(err) }
    };
    v.raf = requestAnimationFrame(tick);
  } else { view.r = r; view.ctx = ctx }
  hud(view, true);
}

// ---------------------------------------------------------------------------------------------
// Texture e modelli
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, repeat) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]) }
  return t;
}
function woodTex(T, rep) {
  return canvasTex(T, 256, 256, (x, w, h) => {
    x.fillStyle = '#8a5a35'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = `hsl(${24 + Math.random() * 8},${38 + Math.random() * 14}%,${30 + Math.random() * 12}%)`; x.fillRect(0, i * 32 + 1, w, 30);
      x.fillStyle = 'rgba(30,15,5,.85)'; x.fillRect(0, i * 32, w, 2);
      let off = Math.random() * w; x.fillRect(off, i * 32, 2, 32);
      for (let k = 0; k < 14; k++) { x.fillStyle = 'rgba(40,20,8,.18)'; x.fillRect(Math.random() * w, i * 32 + 3 + Math.random() * 26, 20 + Math.random() * 60, 1.2) }
      x.fillStyle = '#3a2a20'; x.beginPath(); x.arc(off + 6, i * 32 + 8, 1.6, 0, 7); x.arc(off + 6, i * 32 + 24, 1.6, 0, 7); x.fill();
    }
  }, rep);
}
function stoneTex(T, rep) {
  return canvasTex(T, 256, 256, (x, w, h) => {
    x.fillStyle = '#9b8f80'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++)for (let i = 0; i < 6; i++) {
      let ox = (j % 2) * 21, l = 52 + Math.random() * 18;
      x.fillStyle = `hsl(${30 + Math.random() * 15},${10 + Math.random() * 10}%,${52 + Math.random() * 14}%)`;
      x.beginPath(); x.roundRect ? x.roundRect(i * 43 + ox - 20 + 2, j * 32 + 2, 39, 28, 7) : x.rect(i * 43 + ox - 20 + 2, j * 32 + 2, 39, 28); x.fill();
    }
  }, rep);
}
function blobTex(T, draw) { return canvasTex(T, 128, 128, draw) }

// Pescatore Baffo: impermeabile giallo, barba bianca, cappello da marinaio.
function makeFisher(T) {
  const g = new T.Group(), M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .6, ...o });
  const add = (geo, mat, x, y, z, parent = g) => { let m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m };
  const yellow = M('#ffc21a', { roughness: .35 }), navy = M('#253a6b'), skin = M('#f2c49b'), white = M('#f7f5f0', { roughness: .9 }), boot = M('#2b2b2b');
  add(new T.CylinderGeometry(.16, .18, .8, 12), navy, -.18, .4, 0); add(new T.CylinderGeometry(.16, .18, .8, 12), navy, .18, .4, 0);
  add(new T.BoxGeometry(.3, .2, .45), boot, -.18, .1, -.06); add(new T.BoxGeometry(.3, .2, .45), boot, .18, .1, -.06);
  add(new T.CylinderGeometry(.42, .55, 1.15, 18), yellow, 0, 1.35, 0);
  add(new T.SphereGeometry(.47, 18, 12), yellow, 0, 1.9, 0).scale.set(1, .5, 1);
  let head = add(new T.SphereGeometry(.38, 22, 16), skin, 0, 2.35, 0);
  add(new T.SphereGeometry(.1, 12, 8), M('#e79a7c'), 0, 2.33, -.38);
  let beard = add(new T.SphereGeometry(.36, 18, 12), white, 0, 2.12, -.12); beard.scale.set(1.05, .9, .85);
  for (let s of [-1, 1]) {
    let mo = add(new T.CapsuleGeometry(.07, .34, 4, 8), white, s * .2, 2.27, -.33); mo.rotation.z = s * 1.2;
    add(new T.SphereGeometry(.055, 10, 8), M('#1b1b1b'), s * .14, 2.47, -.33);
    add(new T.BoxGeometry(.16, .04, .04), white, s * .15, 2.57, -.34);
  }
  add(new T.CylinderGeometry(.62, .62, .05, 24), yellow, 0, 2.62, .05).rotation.x = -.15;
  add(new T.SphereGeometry(.4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), yellow, 0, 2.62, 0);
  let pipe = add(new T.CylinderGeometry(.04, .04, .3, 8), M('#5a3a22'), .12, 2.2, -.45); pipe.rotation.x = Math.PI / 2;
  add(new T.CylinderGeometry(.08, .07, .14, 10), M('#5a3a22'), .12, 2.28, -.6);
  let arm = new T.Group(); arm.position.set(.42, 1.7, 0); g.add(arm);
  add(new T.CylinderGeometry(.13, .12, .75, 10), yellow, 0, -.15, -.3, arm).rotation.x = 1.1;
  add(new T.SphereGeometry(.13, 10, 8), skin, 0, -.32, -.62, arm);
  let arm2 = add(new T.CylinderGeometry(.13, .12, .75, 10), yellow, -.42, 1.5, -.22); arm2.rotation.x = .9;
  let rodPivot = new T.Group(); rodPivot.position.set(0, -.32, -.62); arm.add(rodPivot);
  let rod = add(new T.CylinderGeometry(.025, .045, 3.6, 8), M('#4a2c15'), 0, 1.8, 0, rodPivot);
  add(new T.TorusGeometry(.1, .03, 6, 12), M('#999', { metalness: .8, roughness: .3 }), .06, .4, 0, rodPivot);
  return { root: g, arm, rodPivot, rod, head };
}
function makeChest(T) {
  const g = new T.Group(), wood = new T.MeshStandardMaterial({ color: '#7a4422', roughness: .7 }), gold = new T.MeshStandardMaterial({ color: '#ffc845', metalness: .9, roughness: .25, emissive: '#5a3a00', emissiveIntensity: .3 });
  let base = new T.Mesh(new T.BoxGeometry(1.1, .62, .75), wood); base.position.y = .31; g.add(base);
  for (let x of [-.4, .4]) { let b = new T.Mesh(new T.BoxGeometry(.09, .64, .77), gold); b.position.set(x, .31, 0); g.add(b) }
  let lid = new T.Group(); lid.position.set(0, .62, .375); g.add(lid);
  let top = new T.Mesh(new T.CylinderGeometry(.375, .375, 1.1, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood); top.position.z = -.375; lid.add(top);
  let lock = new T.Mesh(new T.BoxGeometry(.18, .22, .06), gold); lock.position.set(0, .02, -.78); lid.add(lock);
  let glow = new T.Mesh(new T.PlaneGeometry(1, .65), new T.MeshBasicMaterial({ color: new T.Color(4, 3, 1), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = .63; g.add(glow);
  g.traverse(o => { if (o.isMesh) o.castShadow = true });
  return { root: g, lid, glow };
}
function makeGull(T) {
  const g = new T.Group(), white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .7 }), grey = new T.MeshStandardMaterial({ color: '#9aa6b2', roughness: .7 }), orange = new T.MeshStandardMaterial({ color: '#ffa31a' });
  let body = new T.Mesh(new T.SphereGeometry(.32, 14, 10), white); body.scale.set(1, .8, 1.9); g.add(body);
  let head = new T.Mesh(new T.SphereGeometry(.2, 12, 10), white); head.position.set(0, .16, -.55); g.add(head);
  let beak = new T.Mesh(new T.ConeGeometry(.06, .25, 8), orange); beak.rotation.x = -Math.PI / 2; beak.position.set(0, .12, -.8); g.add(beak);
  for (let s of [-1, 1]) { let e = new T.Mesh(new T.SphereGeometry(.035, 6, 6), new T.MeshBasicMaterial({ color: '#111' })); e.position.set(s * .12, .22, -.65); g.add(e) }
  let tail = new T.Mesh(new T.ConeGeometry(.2, .5, 4), grey); tail.rotation.x = Math.PI / 2; tail.position.z = .7; tail.scale.y = .3; g.add(tail);
  let wings = [];
  for (let s of [-1, 1]) {
    let piv = new T.Group(); piv.position.set(s * .2, .1, 0); g.add(piv);
    let w = new T.Mesh(new T.BoxGeometry(1.2, .04, .45), grey); w.position.x = s * .6; piv.add(w);
    let tip = new T.Mesh(new T.BoxGeometry(.4, .045, .3), new T.MeshStandardMaterial({ color: '#2a2a2a' })); tip.position.x = s * 1.25; piv.add(tip);
    wings.push(piv);
  }
  let pearl = new T.Mesh(new T.SphereGeometry(.16, 16, 12), new T.MeshStandardMaterial({ color: '#fffaf0', roughness: .12, metalness: .2, emissive: '#fff4dd', emissiveIntensity: .5 }));
  pearl.position.set(0, .02, -.95); g.add(pearl);
  return { root: g, wings, pearl };
}
function makeBobber(T, mats) {
  let g = new T.Group();
  let top = new T.Mesh(mats.bobTopGeo, mats.red), bot = new T.Mesh(mats.bobBotGeo, mats.white), stick = new T.Mesh(mats.stickGeo, mats.white);
  stick.position.y = .2; g.add(top, bot, stick); return g;
}
function makeHouse(T, w, h, d, color, winTex) {
  let g = new T.Group();
  let wall = new T.MeshStandardMaterial({ color, roughness: .85 }), front = new T.MeshStandardMaterial({ color, map: winTex, roughness: .8 });
  let body = new T.Mesh(new T.BoxGeometry(w, h, d), [wall, wall, wall, wall, wall, front]); body.position.y = h / 2; body.castShadow = body.receiveShadow = true; g.add(body);
  let roof = new T.Mesh(new T.ConeGeometry(Math.hypot(w, d) / 2 * 1.06, h * .35 + 1, 4), new T.MeshStandardMaterial({ color: '#b5502e', roughness: .7 }));
  roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w); roof.position.y = h + (h * .35 + 1) / 2; roof.castShadow = true; g.add(roof);
  return g;
}
function makeBoat(T, color, rand) {
  let g = new T.Group();
  let hull = new T.Mesh(new T.CylinderGeometry(1.1, 1.1, 5.5, 16, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new T.MeshStandardMaterial({ color, roughness: .45, side: T.DoubleSide }));
  hull.scale.set(1, .65, 1); g.add(hull);
  let deck = new T.Mesh(new T.BoxGeometry(5.4, .1, 2.1), new T.MeshStandardMaterial({ color: '#b98a55' })); deck.position.y = -.05; g.add(deck);
  let cab = new T.Mesh(new T.BoxGeometry(1.4, 1.1, 1.4), new T.MeshStandardMaterial({ color: '#f4f1ea' })); cab.position.set(.6, .55, 0); g.add(cab);
  let roof = new T.Mesh(new T.BoxGeometry(1.6, .12, 1.6), new T.MeshStandardMaterial({ color })); roof.position.set(.6, 1.15, 0); g.add(roof);
  let mast = new T.Mesh(new T.CylinderGeometry(.05, .06, 3.2, 8), new T.MeshStandardMaterial({ color: '#ddd' })); mast.position.set(-.9, 1.6, 0); g.add(mast);
  let flag = new T.Mesh(new T.PlaneGeometry(.6, .35), new T.MeshStandardMaterial({ color: ['#ff5f7a', '#ffd24a', '#6dffcf'][Math.floor(rand() * 3)], side: T.DoubleSide })); flag.position.set(-.6, 3, 0); g.add(flag);
  g.traverse(o => { if (o.isMesh) o.castShadow = true });
  return g;
}

const SKY_FRAG = `uniform vec3 uSun;uniform float uGold;varying vec3 vD;
void main(){vec3 d=normalize(vD);float h=clamp(d.y,0.,1.);
vec3 zen=mix(vec3(.16,.42,.86),vec3(.35,.25,.62),uGold),hor=mix(vec3(.82,.9,.98),vec3(1.,.72,.42),uGold);
vec3 c=mix(hor,zen,pow(h,.55));
float s=max(dot(d,uSun),0.);c+=vec3(1.,.85,.6)*(pow(s,700.)*14.+pow(s,18.)*.35*(1.+uGold));
if(d.y<0.)c=mix(hor,vec3(.1,.3,.4),clamp(-d.y*4.,0.,1.));
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const WATER_VERT = `uniform float uT;varying vec3 vW;varying vec3 vN;
float hh(vec2 p){return .12*sin(.35*p.x+1.1*uT)+.09*sin(.5*p.y-.9*uT+p.x*.2)+.05*sin(1.3*p.x+.8*p.y+2.*uT);}
void main(){vec4 w=modelMatrix*vec4(position,1.);vec2 p=w.xz;float e=.15;
float h=hh(p);w.y+=h;vec3 n=normalize(vec3(-(hh(p+vec2(e,0.))-h)/e,1.,-(hh(p+vec2(0.,e))-h)/e));
vW=w.xyz;vN=n;gl_Position=projectionMatrix*viewMatrix*w;}`;
const WATER_FRAG = `uniform float uT;uniform float uGold;uniform vec3 uSun;varying vec3 vW;varying vec3 vN;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 V=normalize(cameraPosition-vW);vec2 p=vW.xz;float t=uT;
vec2 g=vec2(vn(p*1.4+t*.5)-.5,vn(p*1.4-t*.45+7.)-.5)*.35+vec2(vn(p*4.+t)-.5,vn(p*4.-t+3.)-.5)*.18;
vec3 N=normalize(vN+vec3(g.x,0.,g.y));
float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);
vec3 R=reflect(-V,N);R.y=abs(R.y);
vec3 sky=mix(mix(vec3(.82,.9,.98),vec3(1.,.75,.45),uGold),mix(vec3(.2,.45,.85),vec3(.45,.3,.6),uGold),pow(R.y,.6));
float dist=length(vW.xz-cameraPosition.xz);
vec3 shallow=vec3(.05,.55,.58),deep=vec3(.01,.2,.34);
vec3 body=mix(shallow,deep,smoothstep(2.,40.,-vW.z));
vec3 col=mix(body,sky,clamp(F*.85+.06,0.,1.));
float sp=pow(max(dot(R,uSun),0.),220.);col+=vec3(1.,.9,.7)*sp*3.;
float foam=smoothstep(-1.6,-.2,vW.z)*smoothstep(.45,.75,vn(p*3.+vec2(t*.6,0.))+vn(p*7.-t)*.35);
col=mix(col,vec3(.95,.98,1.),foam*.65);
float gl=step(.93,vn(p*6.+vec2(t*.8,-t*.3)))*step(.5,vn(p*1.3-t*.2));
col+=mix(vec3(.6,.75,.85)*.35,vec3(2.2,1.6,.4),uGold)*gl*(.5+uGold);
col=mix(col,col*vec3(1.25,1.05,.6)+vec3(.08,.05,0.),uGold*.55);
col=mix(col,mix(vec3(.78,.88,.96),vec3(1.,.75,.5),uGold),smoothstep(70.,190.,dist));
gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

function build(v, T) {
  let world = v.world, r = v.r, ids = r.mini.fish.ids, n = ids.length;
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { world.querySelector('#pf-fallback').style.display = 'grid'; return }
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 1.75));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setClearColor('#bfe3f7');
  world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene();
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .14;
  scene.fog = new T.Fog('#cfe6f3', 90, 260);
  let camera = v.camera = new T.PerspectiveCamera(55, 1, .1, 1200);
  const sunDir = new T.Vector3(.45, .42, -.79).normalize(); v.sunDir = sunDir;

  // Cielo
  v.skyU = { uSun: { value: sunDir }, uGold: { value: 0 } };
  let sky = v.sky = new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.ShaderMaterial({ uniforms: v.skyU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_FRAG }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  // Nuvole
  let cloudTex = blobTex(T, (x, w, h) => { for (let i = 0; i < 7; i++) { let cx = 20 + Math.random() * 88, cy = 50 + Math.random() * 30, rr = 18 + Math.random() * 22, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) } });
  v.clouds = [];
  for (let i = 0; i < 9; i++) { let s = new T.Sprite(new T.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: .9 })); s.position.set(-200 + i * 50 + Math.random() * 20, 40 + Math.random() * 30, -200 - Math.random() * 60); s.scale.set(70 + Math.random() * 40, 35 + Math.random() * 15, 1); scene.add(s); v.clouds.push(s) }

  // Luci
  scene.add(v.hemi = new T.HemisphereLight('#cfe8ff', '#6b5a48', 1.1));
  let sun = v.sun = new T.DirectionalLight('#fff1d6', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 150; sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);

  // Mare
  v.waterU = { uT: { value: 0 }, uGold: { value: 0 }, uSun: { value: sunDir } };
  let seg = MOBILE ? 110 : 170;
  let water = new T.Mesh(new T.PlaneGeometry(320, 240, seg, seg).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: v.waterU, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG }));
  water.position.set(0, 0, -100); scene.add(water);

  // Banchina in pietra con passerella di legno
  let span = Math.max(n * SLOT + 12, 34), J = (n - 1) / 2 * SLOT + 5.2; v.jettyX = J;
  let stone = new T.MeshStandardMaterial({ map: stoneTex(T, [span / 6, 2]), roughness: .9 });
  let quay = new T.Mesh(new T.BoxGeometry(span + 60, 5, 16), [stone, stone, new T.MeshStandardMaterial({ map: stoneTex(T, [(span + 60) / 5, 3]), roughness: .9 }), stone, stone, stone]);
  quay.position.set(0, DECK_Y - 2.5 - .05, 8); quay.receiveShadow = true; scene.add(quay);
  let deck = new T.Mesh(new T.BoxGeometry(span + 60, .14, 3.1), new T.MeshStandardMaterial({ map: woodTex(T, [(span + 60) / 3, 1]), roughness: .75 }));
  deck.position.set(0, DECK_Y + .02, 1.45); deck.receiveShadow = true; scene.add(deck);
  let edge = new T.Mesh(new T.BoxGeometry(span + 60, .3, .3), new T.MeshStandardMaterial({ color: '#5b3a22', roughness: .8 })); edge.position.set(0, DECK_Y - .05, .05); scene.add(edge);
  // Bitte, barili, casse, lampioni
  const iron = new T.MeshStandardMaterial({ color: '#2c3138', metalness: .6, roughness: .45 });
  let rand = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647 })(hash(r.mini.fishKey) % 1e6 + 7);
  for (let x = -span / 2 - 20; x <= span / 2 + 20; x += 6.8) {
    if (Math.abs(x - J) < 2) continue;
    let b = new T.Mesh(new T.CylinderGeometry(.2, .26, .55, 12), iron); b.position.set(x + SLOT / 2, DECK_Y + .3, .35); b.castShadow = true; scene.add(b);
    let cap = new T.Mesh(new T.SphereGeometry(.24, 12, 8), iron); cap.position.set(x + SLOT / 2, DECK_Y + .58, .35); scene.add(cap);
  }
  const barrelMat = new T.MeshStandardMaterial({ color: '#8b5a2b', roughness: .7 }), crateMat = new T.MeshStandardMaterial({ map: woodTex(T, [1, 1]), roughness: .8 });
  for (let i = 0; i < 12; i++) {
    let x = (rand() - .5) * (span + 30), z = 4.6 + rand() * 3;
    if (rand() < .5) { let b = new T.Mesh(new T.CylinderGeometry(.45, .45, 1.1, 14), barrelMat); b.position.set(x, DECK_Y + .55, z); b.castShadow = true; scene.add(b) }
    else { let s = .7 + rand() * .5, c = new T.Mesh(new T.BoxGeometry(s, s, s), crateMat); c.position.set(x, DECK_Y + s / 2, z); c.rotation.y = rand(); c.castShadow = true; scene.add(c) }
  }
  const lampGlow = new T.MeshBasicMaterial({ color: new T.Color(3, 2.4, 1.4) });
  for (let x = -span / 2 - 6; x <= span / 2 + 6; x += 10) {
    let p = new T.Mesh(new T.CylinderGeometry(.07, .1, 3.6, 8), iron); p.position.set(x, DECK_Y + 1.8, 12.2); p.castShadow = true; scene.add(p);
    let l = new T.Mesh(new T.SphereGeometry(.22, 12, 8), lampGlow); l.position.set(x, DECK_Y + 3.7, 12.2); scene.add(l);
  }
  // Paese colorato
  let winTex = canvasTex(T, 256, 256, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 3; j++)for (let i = 0; i < 3; i++) { let px = 30 + i * 75, py = 28 + j * 80; x.fillStyle = '#3c5a78'; x.fillRect(px, py, 44, 54); x.fillStyle = '#c8e4f5'; x.fillRect(px + 4, py + 4, 16, 22); x.fillRect(px + 24, py + 4, 16, 22); x.fillStyle = ['#2e7d5b', '#3769a8', '#a8452e'][(i + j) % 3]; x.fillRect(px - 10, py, 9, 54); x.fillRect(px + 45, py, 9, 54) }
  });
  const pal = ['#f2c14e', '#e07a5f', '#81b29a', '#f4f1de', '#7fb3e8', '#f28482', '#f6bd60', '#b8a1e0'];
  for (let x = -span / 2 - 34; x < span / 2 + 34;) {
    let w = 5 + rand() * 3, h = 5 + rand() * 5, house = makeHouse(T, w, h, 6, pal[Math.floor(rand() * pal.length)], winTex);
    house.position.set(x + w / 2, DECK_Y, 15.5 + rand() * 1.5); scene.add(house); x += w + .3;
  }
  // Colline dietro il paese
  let hillMat = new T.MeshStandardMaterial({ color: '#6e9b54', roughness: 1, flatShading: true });
  for (let i = 0; i < 7; i++) { let hgt = 14 + rand() * 12, h = new T.Mesh(new T.ConeGeometry(18 + rand() * 10, hgt, 7), hillMat); h.position.set(-70 + i * 24, hgt / 2 - 2, 34 + rand() * 10); scene.add(h) }
  // Faro sul molo frangiflutti e isolotti lontani
  let rockMat = new T.MeshStandardMaterial({ color: '#7d7468', roughness: .95, flatShading: true });
  for (let i = 0; i < 22; i++) { let rk = new T.Mesh(new T.DodecahedronGeometry(1.4 + rand() * 1.2), rockMat); rk.position.set(-span / 2 - 30 + i * 2.1, .1, -34 - i * .6); rk.rotation.set(rand() * 3, rand() * 3, 0); scene.add(rk) }
  let lh = new T.Group(); lh.position.set(-span / 2 - 32, 0, -34); scene.add(lh);
  const lw = new T.MeshStandardMaterial({ color: '#f5f2ea', roughness: .5 }), lr = new T.MeshStandardMaterial({ color: '#c9303a', roughness: .45 });
  for (let i = 0; i < 4; i++) { let m = new T.Mesh(new T.CylinderGeometry(1.6 - i * .2, 1.8 - i * .2, 3, 20), i % 2 ? lr : lw); m.position.y = 2 + i * 3; m.castShadow = true; lh.add(m) }
  let lamp = new T.Mesh(new T.SphereGeometry(.8, 14, 10), new T.MeshBasicMaterial({ color: new T.Color(6, 5, 3) })); lamp.position.y = 13.4; lh.add(lamp);
  let lroof = new T.Mesh(new T.ConeGeometry(1.3, 1.6, 20), lr); lroof.position.y = 14.8; lh.add(lroof);
  let isl = new T.MeshStandardMaterial({ color: '#7fa37a', roughness: 1, flatShading: true });
  for (let [x, z, s] of [[-90, -150, 26], [60, -170, 34], [140, -140, 20], [-20, -190, 18]]) { let m = new T.Mesh(new T.SphereGeometry(s, 10, 8), isl); m.scale.y = .35; m.position.set(x, -2, z); scene.add(m) }
  // Barche ormeggiate
  v.boats = [];
  for (let [x, z, c] of [[-span / 2 - 6, -3.2, '#e94f4f'], [-span / 2 - 14, -3.6, '#3a86d9'], [J + 9, -3.4, '#2fb37a'], [J + 17, -3.3, '#f2a93b']]) { let b = makeBoat(T, c, rand); b.position.set(x, .2, z); scene.add(b); v.boats.push(b) }
  // Pontile del pescatore
  let jw = new T.MeshStandardMaterial({ map: woodTex(T, [1, 3]), roughness: .8 });
  let jetty = new T.Mesh(new T.BoxGeometry(2.6, .16, 8), jw); jetty.position.set(J, DECK_Y, -3.6); jetty.castShadow = jetty.receiveShadow = true; scene.add(jetty);
  const postMat = new T.MeshStandardMaterial({ color: '#4d3320', roughness: .9 });
  for (let z of [-1, -4, -7.2]) for (let s of [-1, 1]) { let p = new T.Mesh(new T.CylinderGeometry(.16, .18, 3.4, 8), postMat); p.position.set(J + s * 1.2, DECK_Y - 1.2, z); scene.add(p) }
  for (let x = -span / 2 - 20; x < span / 2 + 20; x += 4.2) { let p = new T.Mesh(new T.CylinderGeometry(.18, .2, 2.6, 8), postMat); p.position.set(x, -.2, -.05); scene.add(p) }
  let fisher = v.fisher = makeFisher(T); fisher.root.position.set(J, DECK_Y + .08, -6.4); scene.add(fisher.root);
  let chest = v.chest = makeChest(T); chest.root.visible = false; scene.add(chest.root);

  // Materiali condivisi
  const mats = v.mats = {
    red: new T.MeshStandardMaterial({ color: '#ff3b3b', roughness: .35 }), white: new T.MeshStandardMaterial({ color: '#ffffff', roughness: .35 }),
    bobTopGeo: new T.SphereGeometry(.17, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), bobBotGeo: new T.SphereGeometry(.17, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), stickGeo: new T.CylinderGeometry(.02, .02, .25, 6),
    rod: new T.MeshStandardMaterial({ color: '#3b2414', roughness: .5 }), line: new T.LineBasicMaterial({ color: '#f4f4f4', transparent: true, opacity: .85 })
  };
  // Fiocchi d'acqua (spruzzi)
  v.splashTex = blobTex(T, (x, w, h) => { let g = x.createRadialGradient(64, 64, 0, 64, 64, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) });
  v.ringTex = blobTex(T, (x, w, h) => { x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke() });
  v.fishTex = blobTex(T, (x, w, h) => { x.shadowColor = 'rgba(0,10,30,1)'; x.shadowBlur = 12; x.fillStyle = 'rgba(0,10,30,.9)'; x.beginPath(); x.ellipse(64, 54, 17, 34, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(64, 82); x.lineTo(46, 112); x.lineTo(82, 112); x.closePath(); x.fill() });
  v.roundTex = blobTex(T, (x, w, h) => { x.shadowColor = 'rgba(0,10,30,1)'; x.shadowBlur = 14; x.fillStyle = 'rgba(0,10,30,.85)'; x.beginPath(); x.arc(64, 64, 34, 0, 7); x.fill() });
  v.boxTex = blobTex(T, (x, w, h) => { x.shadowColor = 'rgba(0,10,30,1)'; x.shadowBlur = 12; x.fillStyle = 'rgba(0,10,30,.85)'; x.fillRect(30, 40, 68, 48) });
  v.glowTex = blobTex(T, (x, w, h) => { let g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) });
  v.fx3 = new T.Group(); scene.add(v.fx3); v.splashes = [];

  // Giocatori: canne, lenze, galleggianti e cerchio colorato ai piedi (il personaggio è il PNG sopra)
  v.players = new Map();
  let chars = world.querySelector('#pf-chars');
  ids.forEach((id, i) => {
    let p = r.players[id], c = v.ctx.roster[p?.char] || {}, x = slotX(i, n), me = id === v.ctx.uid;
    let ring = new T.Mesh(new T.RingGeometry(.55, .75, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(v.ctx.color(id)).multiplyScalar(me ? 2.2 : 1.2), transparent: true, opacity: .9, depthWrite: false }));
    ring.position.set(x, DECK_Y + .1, STAND_Z); scene.add(ring);
    let shadow = new T.Mesh(new T.CircleGeometry(.6, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .3, depthWrite: false })); shadow.position.set(x, DECK_Y + .095, STAND_Z); scene.add(shadow);
    let pivot = new T.Group(); pivot.position.set(x + .55, DECK_Y + 1.05, STAND_Z - .2); scene.add(pivot);
    let rod = new T.Mesh(new T.CylinderGeometry(.025, .05, 3.2, 8), mats.rod); rod.position.y = 1.6; rod.castShadow = true; pivot.add(rod);
    let reel = new T.Mesh(new T.CylinderGeometry(.09, .09, .1, 12), iron); reel.rotation.z = Math.PI / 2; reel.position.set(.08, .45, 0); pivot.add(reel);
    let bob = makeBobber(T, mats); scene.add(bob);
    let lineGeo = new T.BufferGeometry().setFromPoints(new Array(14).fill(0).map(() => new T.Vector3()));
    let line = new T.Line(lineGeo, mats.line); line.frustumCulled = false; scene.add(line);
    let el = document.createElement('div'); el.className = 'pf-char' + (me ? ' me' : '');
    el.style.setProperty('--ink', v.ctx.color(id));
    el.innerHTML = `<span class="pf-score">0</span><span class="pf-fb">${esc(c.icon || '🎣')}</span><b>${me ? 'TU' : esc((p?.name || 'Pescatore').slice(0, 14))}</b>`;
    if (c.img) { let img = new Image(); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.decoding = 'async'; img.onerror = () => { BAD_IMG.add(c.img); el.classList.add('noimg') }; img.src = c.img; el.prepend(img) } else el.classList.add('noimg');
    chars.append(el);
    let seed = hash(id + r.mini.fishKey);
    v.players.set(id, { id, i, x, me, cpu: !!p?.cpu, pivot, rod, bob, line, el, scoreEl: el.querySelector('.pf-score'), seed, tilt: .9, spot: [x + ((seed % 100) / 100 - .5) * 3, -6 - (seed % 7)], jerk: 0, runFrom: [x * .45 + ((seed >> 8) % 100 / 100 - .5) * 6, 12.5] });
  });

  // Gabbiani (programma condiviso)
  v.gulls = schedule(r.mini.fishKey).gulls.map(g => { let m = makeGull(T); m.root.visible = false; scene.add(m.root); if (g.gold) { m.pearl.material = m.pearl.material.clone(); m.pearl.material.color.set('#ffd24a'); m.pearl.material.emissive.set('#ffb000'); m.pearl.scale.setScalar(1.25) } return { ...g, m } });
  // Polpo ladro
  let octo = v.octo = new T.Group(); octo.visible = false; scene.add(octo);
  const purple = new T.MeshStandardMaterial({ color: '#9b4dd6', roughness: .4, emissive: '#2a0a40', emissiveIntensity: .4 });
  let ohead = new T.Mesh(new T.SphereGeometry(1, 22, 16), purple); ohead.scale.set(1, 1.15, .95); ohead.position.y = .9; octo.add(ohead); octo.userData.head = ohead;
  for (let s of [-1, 1]) {
    let e = new T.Mesh(new T.SphereGeometry(.26, 14, 10), new T.MeshStandardMaterial({ color: '#fff' })); e.position.set(s * .38, 1.05, .82); octo.add(e);
    let p = new T.Mesh(new T.SphereGeometry(.13, 10, 8), new T.MeshBasicMaterial({ color: '#111' })); p.position.set(s * .38, 1.03, 1.05); octo.add(p);
  }
  let tg = new T.SphereGeometry(.22, 10, 8); v.tentacles = [];
  for (let k = 0; k < 5; k++) { let arr = []; for (let j = 0; j < 9; j++) { let b = new T.Mesh(tg, purple); b.scale.setScalar(1 - j * .085); octo.add(b); arr.push(b) } v.tentacles.push(arr) }
  octo.traverse(o => { if (o.isMesh) o.castShadow = true });
  // Bolle e bottiglie
  v.bubbleGeo = new T.SphereGeometry(.42, 18, 12); v.bubbleMat = new T.MeshStandardMaterial({ color: '#bdf2ff', transparent: true, opacity: .35, roughness: .05, metalness: .1, depthWrite: false });
  v.pearlGeo = new T.SphereGeometry(.14, 14, 10); v.pearlMat = new T.MeshStandardMaterial({ color: '#fffaf0', roughness: .12, metalness: .2, emissive: '#fff1d0', emissiveIntensity: .45 });
  v.bottleMat = new T.MeshStandardMaterial({ color: '#3fa36a', roughness: .1, metalness: .1, transparent: true, opacity: .85 });
  // Diamanti dell'introduzione
  v.gemMat = new T.MeshStandardMaterial({ color: '#7ff3ff', emissive: '#2fd2ff', emissiveIntensity: 1.1, metalness: .3, roughness: .08 });
  v.introGems = [];
  for (let k = 0; k < 5; k++) { let gm = new T.Mesh(new T.OctahedronGeometry(.2), v.gemMat); gm.scale.y = 1.4; gm.visible = false; scene.add(gm); v.introGems.push(gm) }
  v.fisherBob = makeBobber(T, mats); scene.add(v.fisherBob); v.fisherBob.visible = false;
  v.fisherLine = new T.Line(new T.BufferGeometry().setFromPoints(new Array(14).fill(0).map(() => new T.Vector3())), mats.line); v.fisherLine.frustumCulled = false; scene.add(v.fisherLine);

  v.ray = new T.Raycaster(); v.plane = new T.Plane(new T.Vector3(0, 1, 0), 0); v.tmp = new T.Vector3(); v.tmp2 = new T.Vector3();
  let resize = () => { let w = world.clientWidth, h = world.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); v.W = w; v.H = h };
  v.ro = new ResizeObserver(resize); v.ro.observe(world); resize();
  v.ready3d = true;
  import('./three-assets.js?v=3').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, 'sky', 0.3) } }).catch(e => console.warn('Pesca: rilievo non caricato', e));
}

// ---------------------------------------------------------------------------------------------
// Audio sintetizzato leggero (rispetta il volume effetti del gioco)
// ---------------------------------------------------------------------------------------------
function sfxVolume() {
  let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55, btn = document.getElementById('spSfxToggle');
  if (btn && /off|muted|disattiv/i.test(btn.className + ' ' + (btn.getAttribute('aria-pressed') || ''))) return 0;
  return Number.isFinite(x) ? x : .55;
}
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let ctx = new AudioContext(), len = ctx.sampleRate, noise = ctx.createBuffer(1, len, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = ctx.createGain(); master.gain.value = sfxVolume() * .8; master.connect(ctx.destination);
    let sea = ctx.createBufferSource(); sea.buffer = noise; sea.loop = true; let f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; let g = ctx.createGain(); g.gain.value = .12; sea.connect(f).connect(g).connect(master); sea.start();
    v.audio = { ctx, master, noise, seaGain: g };
  } catch { }
}
function tone(v, freq, dur, type = 'sine', vol = .25, slide = 0, delay = 0) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let c = a.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(a.master); o.start(t); o.stop(t + dur + .05);
}
function splashSnd(v, vol = .4) {
  if (window.spSample?.('fish', 'splash', vol * 2.2)) return;
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let c = a.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
  s.buffer = a.noise; f.type = 'bandpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(300, t + .35);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .4); s.connect(f).connect(g).connect(a.master); s.start(t); s.stop(t + .45);
}
const sndPearl = (v, k = 0) => { if (window.spSample?.('fish', 'pearl')) return; tone(v, 1046 + k * 90, .18, 'triangle', .18); tone(v, 1568 + k * 90, .25, 'sine', .12, 0, .07) };
const sndBite = v => { if (window.spSample?.('fish', 'bite')) return; tone(v, 660, .12, 'square', .1); tone(v, 880, .14, 'square', .1, 0, .1) };
const sndBad = v => { if (!window.spSample?.('fish', 'wrong')) tone(v, 300, .45, 'sawtooth', .12, -180) };
const sndFanfare = v => window.spSample?.('fish', 'win') || [523, 659, 784, 1046].forEach((f, i) => tone(v, f, .25, 'triangle', .16, 0, i * .09));

// ---------------------------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------------------------
function screenOf(v, x, y, z) {
  let p = v.tmp.set(x, y, z).project(v.camera);
  return { x: (p.x * .5 + .5) * v.W, y: (-p.y * .5 + .5) * v.H, ok: p.z < 1 };
}
function tap(v, cx, cy, viaKey) {
  if (!v.ready3d) return;
  let m = v.r.mini, now = v.ctx.now(), el = now - m.startsAt;
  if (el < 0 || el >= FISH_MS || v.finished || m.stage !== 'fishPlay') return;
  let b = v.world.getBoundingClientRect(), sx = cx - b.left, sy = cy - b.top;
  // 1) polpo
  if (el >= OCTO_AT && el < OCTO_AT + OCTO_MS && !v.octoDone && v.octo.visible) {
    let hp = v.octo.userData.head.getWorldPosition(v.tmp2), s = screenOf(v, hp.x, hp.y, hp.z);
    if (viaKey || Math.hypot(s.x - sx, s.y - sy) < Math.max(110, v.W * .14)) { hitOcto(v, s); return }
  }
  // 2) gabbiani
  for (let g of v.gulls) {
    if (v.gullsGot.has(g.id) || !g.m.root.visible) continue;
    let p = g.m.root.position, s = screenOf(v, p.x, p.y, p.z);
    if (s.ok && Math.hypot(s.x - sx, s.y - sy) < Math.max(52, v.W * .06)) { grabGull(v, g, s, now); return }
  }
  // 3) bolle
  for (let bb of v.bubbles) {
    if (bb.popped) continue;
    let p = bb.mesh.position, s = screenOf(v, p.x, p.y, p.z);
    if (s.ok && Math.hypot(s.x - sx, s.y - sy) < Math.max(46, v.W * .05)) { popBubble(v, bb, s); return }
  }
  // 4) pesca
  if (v.state === 'bite') { hook(v, now); return }
  if (v.state === 'reel') { reelTap(v, now); return }
  if (now < v.stunUntil || v.state === 'show' || v.state === 'flight') return;
  // lancio verso il punto toccato
  let ndc = { x: sx / v.W * 2 - 1, y: -(sy / v.H) * 2 + 1 };
  v.ray.setFromCamera(ndc, v.camera);
  let hit = v.ray.ray.intersectPlane(v.plane, v.tmp2);
  let tx, tz;
  if (hit && hit.z < -1) { tx = hit.x; tz = hit.z } else if (viaKey) { tx = v.x0; tz = -11 } else return;
  tx = clamp(tx, v.x0 - 9, v.x0 + 9); tz = clamp(tz, -30, -2.6);
  cast(v, tx, tz, now);
}

function cast(v, tx, tz, now) {
  v.state = 'flight'; v.stateAt = now; v.target = [tx, tz]; v.bite = null;
  for (let s of v.shadows) if (s.hooking) s.hooking = false;
  let me = v.players.get(v.ctx.uid); me.castFrom = rodTip(v, me);
  tone(v, 500, .25, 'sine', .08, 500);
}
function landCast(v, now) {
  let [tx, tz] = v.target, el = now - v.r.mini.startsAt;
  v.state = 'wait'; v.stateAt = now; splash(v, tx, tz, .8); splashSnd(v, .25);
  // bottiglia?
  for (let bt of v.bottles) if (!bt.taken && Math.hypot(bt.x - tx, bt.z - tz) < 2.4) { v.bite = { kind: 'bottle', at: now + 450, bottle: bt }; return }
  let best = null, bd = 1e9;
  for (let s of v.shadows) {
    if (s.dead || s.fading) continue;
    let d = Math.hypot(s.x - tx, s.z - tz), reach = 2.6 + KINDS[s.kind].size * .7;
    if (d < reach && d < bd) { bd = d; best = s }
  }
  if (best) { best.hooking = true; v.bite = { kind: best.kind, shadow: best, at: 0 } }
  else {
    let lamp = now < v.lampUntil, sard = el >= SARDINE[0] && el < SARDINE[1], x = Math.random();
    let kind = lamp ? (x < .5 ? 'golden' : 'oyster') : sard ? (x < .7 ? 'fish' : 'puffer') : (x < .4 ? 'boot' : x < .8 ? 'fish' : 'crab');
    v.bite = { kind, at: now + (lamp || sard ? 500 + Math.random() * 500 : 1500 + Math.random() * 1700) };
  }
}
function startBite(v, now) {
  v.state = 'bite'; v.stateAt = now; v.bite.window = now + 1250;
  splash(v, v.target[0], v.target[1], .6); sndBite(v);
  if (navigator.vibrate) try { navigator.vibrate(40) } catch { }
}
function hook(v, now) {
  let k = v.bite.kind, info = KINDS[k];
  if (k === 'jelly') {
    v.stunUntil = now + 1600; endCast(v, now, false);
    pop(v, v.target[0], .6, v.target[1], '<i>🪼</i>ZAP! Stordito', 'bad'); sndBad(v); showBanner(v, '🪼 Una medusa! Sei stordito per un attimo', 1500, 'bad');
    if (v.bite.shadow) v.bite.shadow.fading = true;
    return;
  }
  if (info.mash > 0) { v.state = 'reel'; v.stateAt = now; v.reel = { need: info.mash, got: 0, until: now + 1500 + info.mash * 400, total: 1500 + info.mash * 400 }; tone(v, 700, .08, 'square', .1) }
  else catchIt(v, now);
}
function reelTap(v, now) {
  v.reel.got++; tone(v, 500 + v.reel.got * 70, .07, 'square', .08); v.jerk = .25;
  if (v.reel.got >= v.reel.need) catchIt(v, now);
}
function catchIt(v, now) {
  let k = v.bite.kind, info = KINDS[k], el = now - v.r.mini.startsAt, tx = v.target[0], tz = v.target[1];
  if (v.bite.shadow) { v.bite.shadow.dead = true; removeShadow(v, v.bite.shadow) }
  endCast(v, now, true);
  splash(v, tx, tz, 1.1); splashSnd(v, .35);
  if (k === 'bottle') {
    v.bite.bottle.taken = true; v.bite.bottle.mesh.visible = false;
    let x = Math.random();
    if (x < .5) { addPearls(v, 6, 'bottle', tx, tz, '📜 Mappa del tesoro!') ; showBanner(v, '🍾 Messaggio in bottiglia: mappa del tesoro, +6 perle!', 2200, 'gold') }
    else { let g = x < .8 ? 1 : 2; v.gems += g; pop(v, tx, .8, tz, `<i>🍾</i>+${g} 💎`, 'gold'); showBanner(v, `🍾 Messaggio in bottiglia: +${g} 💎!`, 2200, 'gold'); sndFanfare(v); v.dirty = true }
    return;
  }
  let nPearls = info.v;
  let label = info.name;
  if (nPearls > 0 && v.hooks > 0) { v.hooks--; nPearls *= 2; label += ' ×2 🪝' }
  if (nPearls > 0 && el >= GOLD_AT) nPearls *= 2;
  if (nPearls === 0) { pop(v, tx, .8, tz, `<i>${info.icon}</i>${label}… 0 perle`, 'bad'); sndBad(v); v.lastKind = k; v.lastN = 0; v.dirty = true; return }
  addPearls(v, nPearls, k, tx, tz, `${label}`);
  if (k === 'chest') { showBanner(v, `🧰 UN FORZIERE! +${nPearls} perle`, 2000, 'gold'); sndFanfare(v) }
}
function endCast(v, now, ok) { v.state = 'show'; v.stateAt = now; v.reel = null; v.showOk = ok }
function addPearls(v, n, kind, x, z, label, y = .8) {
  v.score = clamp(v.score + n, 0, MAX_SCORE); v.dirty = true; v.lastKind = kind; v.lastN = n;
  let info = KINDS[kind];
  let s = pop(v, x, y, z, `<i>${info?.icon || (kind === 'gull' ? '🐦' : kind === 'bubble' ? '🫧' : kind === 'octo' ? '🐙' : '✨')}</i>+${n} ${label ? '· ' + esc(label) : ''}`, n >= 5 ? 'gold big' : '');
  flyPearls(v, s, Math.min(n, 8)); sndPearl(v, Math.min(6, n));
}
function grabGull(v, g, s, now) {
  v.gullsGot.add(g.id);
  let el = now - v.r.mini.startsAt, n = (g.gold ? 5 : 2) * (el >= GOLD_AT ? 2 : 1), p = g.m.root.position;
  g.m.pearl.visible = false; tone(v, 1200, .2, 'sawtooth', .07, -500);
  v.gullsDrop.push({ x: p.x, y: p.y, z: p.z, t: 0, gold: g.gold });
  addPearls(v, n, 'gull', p.x, p.z, g.gold ? 'Gabbiano dorato!' : 'Gabbiano', p.y);
}
function popBubble(v, bb, s) {
  bb.popped = true; bb.mesh.visible = false;
  let el = v.ctx.now() - v.r.mini.startsAt, n = el >= GOLD_AT ? 2 : 1, p = bb.mesh.position;
  tone(v, 1500, .08, 'sine', .15, 600);
  addPearls(v, n, 'bubble', p.x, p.z, 'Bolla', p.y);
}
function hitOcto(v, s) {
  v.octoTaps++; tone(v, 220 + v.octoTaps * 40, .1, 'square', .12); v.octoHit = .3;
  pop(v, null, null, null, `💥 ${v.octoTaps}/${OCTO_TAPS}`, '', s);
  if (v.octoTaps >= OCTO_TAPS) {
    v.octoDone = true; v.octoWon = true; v.octoSinkAt = v.ctx.now();
    showBanner(v, '🐙 Polpo scacciato! +2 perle', 1800, 'gold');
    let hp = v.octo.userData.head.getWorldPosition(v.tmp2); addPearls(v, 2, 'octo', hp.x, hp.z, 'Polpo scacciato', hp.y + 1);
  }
}

function shop(v, which) {
  let m = v.r.mini, now = v.ctx.now(), el = now - m.startsAt;
  if (el < 0 || el >= FISH_MS || v.finished) return;
  if (which === 'hook' && v.gems >= 1) { v.gems -= 1; v.hooks++; showBanner(v, '🪝 Amo d\'oro: la prossima cattura vale doppio!', 1600); sndPearl(v, 3); v.dirty = true }
  else if (which === 'lamp' && v.gems >= 2) {
    v.gems -= 2; v.lampUntil = Math.max(now, v.lampUntil) + 8000; showBanner(v, '🏮 Lampara accesa: 8 secondi di pesci rari!', 1800, 'gold'); sndFanfare(v); v.dirty = true;
    for (let i = 0; i < 3; i++) spawnShadow(v, now, true);
  } else { tone(v, 200, .15, 'square', .08) }
}

// ---------------------------------------------------------------------------------------------
// Effetti DOM
// ---------------------------------------------------------------------------------------------
function pop(v, x, y, z, html, cls = '', at) {
  let s = at || (v.ready3d ? screenOf(v, x, y, z) : { x: v.W / 2, y: v.H / 2 });
  let fx = v.world.querySelector('#pf-fx'); if (!fx) return s;
  let el = document.createElement('div'); el.className = 'pf-pop ' + cls; el.innerHTML = html;
  el.style.left = clamp(s.x, 70, (v.W || 300) - 70) + 'px'; el.style.top = clamp(s.y, 40, (v.H || 300) - 30) + 'px'; fx.append(el);
  v.timers.push(setTimeout(() => el.remove(), 1350));
  return s;
}
function flyPearls(v, s, k) {
  let fx = v.world.querySelector('#pf-fx'), chip = v.world.querySelector('#pf-pchip'); if (!fx || !chip) return;
  let wb = v.world.getBoundingClientRect(), cb = chip.getBoundingClientRect(), tx = cb.left - wb.left + 24, ty = cb.top - wb.top + 22;
  for (let i = 0; i < k; i++) {
    let p = document.createElement('i'); p.className = 'pf-pearl';
    let sx = s.x + (Math.random() - .5) * 40, sy = s.y + (Math.random() - .5) * 30;
    p.style.transform = `translate(${sx}px,${sy}px)`; fx.append(p);
    v.timers.push(setTimeout(() => { p.style.transform = `translate(${tx}px,${ty}px) scale(.6)`; p.style.opacity = '0' }, 30 + i * 60));
    v.timers.push(setTimeout(() => p.remove(), 1000 + i * 60));
  }
  let chipB = chip.querySelector('b'); v.timers.push(setTimeout(() => { chip.animate?.([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 300 }) }, 700));
}
function flyGems(v, s) {
  let fx = v.world.querySelector('#pf-fx'), chip = v.world.querySelector('#pf-gems'); if (!fx || !chip) return;
  let wb = v.world.getBoundingClientRect(), cb = chip.getBoundingClientRect(), tx = cb.left - wb.left + 20, ty = cb.top - wb.top + 14;
  for (let i = 0; i < START_GEMS; i++) {
    let p = document.createElement('i'); p.className = 'pf-gem'; p.textContent = '💎';
    let sx = s.x + (i - 2) * 34, sy = s.y - 20 - Math.abs(i - 2) * -8;
    p.style.transform = `translate(${sx}px,${sy}px)`; fx.append(p);
    v.timers.push(setTimeout(() => { p.style.transform = `translate(${tx}px,${ty}px) scale(.7)`; p.style.opacity = '0' }, 120 + i * 140));
    v.timers.push(setTimeout(() => { p.remove(); v.gemsShown = Math.min(START_GEMS, v.gemsShown + 1); tone(v, 1300 + i * 120, .15, 'triangle', .14) }, 1000 + i * 140));
  }
}
function showBanner(v, text, ms, cls) {
  let b = v.world.querySelector('#pf-banner'); if (!b) return;
  b.textContent = text; b.className = 'pf-banner' + (cls ? ' ' + cls : ''); b.style.display = 'block';
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}
function once(v, id, fn) { if (v.msgs.has(id)) return; v.msgs.add(id); fn() }

// ---------------------------------------------------------------------------------------------
// Ombre dei pesci
// ---------------------------------------------------------------------------------------------
function pickKind(z, lamp, sard) {
  let d = -z, x = Math.random();
  if (lamp) return x < .45 ? 'golden' : x < .8 ? 'oyster' : 'chest';
  if (sard) return x < .75 ? 'fish' : 'puffer';
  if (d < 10) return x < .55 ? 'fish' : x < .8 ? 'crab' : x < .95 ? 'puffer' : 'jelly';
  if (d < 19) return x < .25 ? 'fish' : x < .5 ? 'puffer' : x < .75 ? 'oyster' : x < .88 ? 'jelly' : 'golden';
  return x < .15 ? 'puffer' : x < .45 ? 'oyster' : x < .7 ? 'golden' : x < .82 ? 'chest' : 'jelly';
}
function spawnShadow(v, now, rare) {
  let T = v.T, el = now - v.r.mini.startsAt, sard = el >= SARDINE[0] && el < SARDINE[1];
  let z = rare ? -(5 + Math.random() * 14) : -(3.5 + Math.random() * 25), x = v.x0 + (Math.random() - .5) * 16;
  let kind = pickKind(z, rare || now < v.lampUntil, sard && !rare), info = KINDS[kind];
  let tex = kind === 'chest' ? v.boxTex : kind === 'oyster' || kind === 'jelly' || kind === 'crab' ? v.roundTex : v.fishTex;
  let mat = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, color: kind === 'jelly' ? '#7a2a6a' : '#ffffff' });
  let size = info.size * (kind === 'fish' && sard ? .8 : 1) * 1.9;
  let mesh = new T.Mesh(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat); mesh.renderOrder = 2; v.fx3.add(mesh);
  let glow = null;
  if (info.glow) { glow = new T.Mesh(new T.PlaneGeometry(size * 2.2, size * 2.2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: v.glowTex, color: new T.Color(info.glow).multiplyScalar(kind === 'jelly' ? 1.6 : 2.2), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); glow.renderOrder = 3; v.fx3.add(glow) }
  let a = Math.random() * Math.PI * 2;
  v.shadows.push({ kind, x, z, a, speed: kind === 'oyster' || kind === 'chest' ? .15 : kind === 'jelly' ? .5 : kind === 'golden' ? 1.6 : 1.0, mesh, glow, born: now, life: 9000 + Math.random() * 7000, fade: 0, phase: Math.random() * 6 });
}
function removeShadow(v, s) {
  v.fx3.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose();
  if (s.glow) { v.fx3.remove(s.glow); s.glow.geometry.dispose(); s.glow.material.dispose() }
  v.shadows = v.shadows.filter(x => x !== s);
}
function splash(v, x, z, size = 1) {
  let T = v.T;
  let ring = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: v.ringTex, transparent: true, depthWrite: false, opacity: .9 }));
  ring.position.set(x, waveH(x, z, v.time || 0) + .05, z); v.fx3.add(ring);
  let drops = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: v.splashTex, transparent: true, depthWrite: false, opacity: .9 }));
  drops.position.set(x, .4, z); v.fx3.add(drops);
  v.splashes.push({ ring, drops, t: 0, size });
}

// ---------------------------------------------------------------------------------------------
// Ciclo
// ---------------------------------------------------------------------------------------------
function rodTip(v, p) { let a = p.tilt, L = 3.2; return [p.pivot.position.x, p.pivot.position.y + Math.cos(a) * L, p.pivot.position.z - Math.sin(a) * L] }
function setLine(line, a, b, sag) {
  let pos = line.geometry.attributes.position, N = pos.count;
  for (let i = 0; i < N; i++) { let t = i / (N - 1); pos.setXYZ(i, lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)) }
  pos.needsUpdate = true;
}

function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now(), el = now - m.startsAt, intro = now - (m.startsAt - INTRO_MS);
  if (m.stage === 'fishRecap' && !v.concluded) {
    v.concluded = true; v.world.querySelector('.pf-finish')?.remove();
    showConclusion(v.world, m.revealRows || [], r, ctx, m.revealAt + RECAP_MS);
  }
  if (!v.ready3d) { hud(v); return }
  const T = v.T, t = (performance.now() - v.t0) / 1000; v.time = t;
  let playing = el >= 0 && el < FISH_MS && !v.finished;
  let gold = clamp((el - GOLD_AT) / 1500, 0, 1) * (el < FISH_MS + 3000 ? 1 : 0);
  v.goldK = lerp(v.goldK || 0, gold, 1 - Math.exp(-dt * 2));

  // ---- Eventi e annunci ----
  if (intro >= 0 && intro < 1500) once(v, 'run', () => showBanner(v, '🏃 Tutti al porto della fortuna!', 3500));
  if (intro >= RUN_END && intro < FISHER_END) once(v, 'fisher', () => showBanner(v, '🎣 Il vecchio Baffo getta la lenza…', 2200));
  if (intro >= 6700 && intro < FISHER_END) once(v, 'chest', () => { showBanner(v, '🧰 Ha pescato un forziere!', 1800, 'gold'); sndFanfare(v) });
  if (intro >= 8600 && intro < FISHER_END + 2000) once(v, 'gems', () => { showBanner(v, '💎 Regala 5 diamanti a ogni giocatore!', 2600, 'gold'); let c = v.chest.root.position; flyGems(v, screenOf(v, c.x, c.y + 1.2, c.z)) });
  if (intro >= FISHER_END + 2000) v.gemsShown = START_GEMS;
  if (el >= 0 && el < 1200) once(v, 'go', () => { showBanner(v, '🎣 Tocca il mare vicino alle ombre per lanciare!', 2600); sndFanfare(v) });
  if (el >= SARDINE[0] && el < SARDINE[0] + 2000) once(v, 'sard', () => showBanner(v, '🐟 Banco di sardine! Abboccano subito', 2400));
  if (el >= OCTO_AT - 800 && el < OCTO_AT + 1000) once(v, 'octo', () => { showBanner(v, `🐙 Il polpo ladro! Toccalo ${OCTO_TAPS} volte!`, 2600, 'bad'); sndBad(v) });
  if (el >= GOLD_AT && el < GOLD_AT + 2000) once(v, 'gold', () => { showBanner(v, '🌅 MAREA D\'ORO! Perle doppie fino alla fine', 2800, 'gold'); sndFanfare(v) });
  if (el >= FISH_MS - 10000 && el < FISH_MS - 9000) once(v, 'ten', () => showBanner(v, '⏱️ Ultimi 10 secondi!', 1500));
  if (el >= FISH_MS && !v.finished && m.stage === 'fishPlay') finish(v, now);

  // ---- Logica di pesca del giocatore ----
  if (playing) {
    if (now >= v.nextShadow) { v.nextShadow = now + (el >= SARDINE[0] && el < SARDINE[1] ? 380 : 1100); let alive = v.shadows.filter(s => !s.fading && !s.dead).length, cap = el >= SARDINE[0] && el < SARDINE[1] ? 15 : 8; if (alive < cap) spawnShadow(v, now, now < v.lampUntil && Math.random() < .6) }
    if (now >= v.nextBubble) { v.nextBubble = now + 3800 + Math.random() * 2600; if (el > 2000) { let mesh = new T.Mesh(v.bubbleGeo, v.bubbleMat), pearl = new T.Mesh(v.pearlGeo, v.pearlMat); mesh.add(pearl); let bx = v.x0 + (Math.random() - .5) * 9, bz = -(3 + Math.random() * 6); mesh.position.set(bx, .1, bz); v.fx3.add(mesh); v.bubbles.push({ mesh, born: now, x: bx, z: bz }) } }
    if (v.state === 'flight' && now - v.stateAt >= CAST_MS) landCast(v, now);
    if (v.state === 'wait' && v.bite) {
      if (v.bite.shadow) {
        let s = v.bite.shadow; if (s.dead || s.fading) { v.bite = { kind: 'fish', at: now + 1500 }; }
        else { let dx = v.target[0] - s.x, dz = v.target[1] - s.z, d = Math.hypot(dx, dz); if (d < .35) { v.bite.at = now; startBite(v, now) } else { let sp = Math.min(d, (1.8 + (s.kind === 'golden' ? .9 : 0)) * dt); s.x += dx / d * sp; s.z += dz / d * sp; s.a = Math.atan2(dx, dz) } }
      } else if (now >= v.bite.at) startBite(v, now);
    }
    if (v.state === 'bite' && now > v.bite.window) {
      endCast(v, now, false);
      if (v.bite.kind === 'jelly') { pop(v, v.target[0], .6, v.target[1], '👍 Medusa evitata!', ''); tone(v, 700, .15, 'sine', .1) }
      else { pop(v, v.target[0], .6, v.target[1], '💨 Scappato!', 'bad'); tone(v, 400, .25, 'sine', .1, -200) }
      if (v.bite.shadow) { v.bite.shadow.hooking = false; v.bite.shadow.a += Math.PI; v.bite.shadow.flee = now + 1500 }
    }
    if (v.state === 'reel' && now > v.reel.until) {
      endCast(v, now, false); pop(v, v.target[0], .6, v.target[1], '💨 Si è liberato!', 'bad'); sndBad(v);
      if (v.bite.shadow) { v.bite.shadow.hooking = false; v.bite.shadow.flee = now + 1500 }
    }
    if (v.state === 'show' && now - v.stateAt > SHOW_MS) v.state = 'idle';
    // polpo: fine finestra
    if (el >= OCTO_AT + OCTO_MS && !v.octoDone) {
      v.octoDone = true; v.octoSinkAt = now; let steal = Math.min(OCTO_STEAL, v.score);
      if (steal > 0) { v.score -= steal; v.dirty = true; v.lastKind = 'octo'; v.lastN = -steal; let hp = v.octo.userData.head.getWorldPosition(v.tmp2); pop(v, hp.x, hp.y + 1, hp.z, `<i>🐙</i>-${steal} perle rubate!`, 'bad big') }
      showBanner(v, steal ? `🐙 Il polpo ti ha rubato ${steal} perle!` : '🐙 Il polpo se ne va a mani vuote', 2000, 'bad'); sndBad(v);
    }
  }
  // invio punteggio
  if (v.dirty && !v.sending && now - v.lastSend > 650 && m.stage === 'fishPlay' && !v.finished && el >= 0) {
    v.dirty = false; v.lastSend = now; v.sending = true;
    ctx.send({ type: 'fishProgress', key: m.fishKey, score: v.score, kind: v.lastKind || '', n: v.lastN || 0 }, true).then(res => { if (!res) v.dirty = true }).catch(() => { v.dirty = true }).finally(() => { v.sending = false });
  }

  // ---- Ombre ----
  for (let s of v.shadows.slice()) {
    let age = now - s.born;
    if (!s.hooking && !s.fading && age > s.life) s.fading = true;
    if (!playing && !s.fading) s.fading = true;
    s.fade = s.fading ? Math.max(0, s.fade - dt * 1.5) : Math.min(1, s.fade + dt * 1.2);
    if (s.fading && s.fade <= 0) { removeShadow(v, s); continue }
    if (!s.hooking) {
      s.phase += dt; s.a += Math.sin(s.phase * .7) * dt * .8;
      let sp = s.speed * SWIM * (s.flee > now ? 3 : 1);
      s.x += Math.sin(s.a) * sp * dt; s.z += Math.cos(s.a) * sp * dt;
      if (s.x < v.x0 - 9 || s.x > v.x0 + 9) { s.a = -s.a; s.x = clamp(s.x, v.x0 - 9, v.x0 + 9) }
      if (s.z > -3 || s.z < -30) { s.a = Math.PI - s.a; s.z = clamp(s.z, -30, -3) }
    }
    let y = waveH(s.x, s.z, t) + .03, op = s.fade * (s.kind === 'jelly' ? .8 : .72);
    s.mesh.position.set(s.x, y, s.z); s.mesh.rotation.y = s.a + Math.PI; s.mesh.material.opacity = op;
    if (s.glow) { s.glow.position.set(s.x, y + .01, s.z); s.glow.material.opacity = s.fade * (.55 + .3 * Math.sin(t * 4 + s.phase)) * (s.kind === 'chest' ? 1.3 : 1) }
  }
  // ---- Bolle ----
  for (let b of v.bubbles.slice()) {
    let a = (now - b.born) / 5500;
    if (a >= 1 || b.popped || !playing) { v.fx3.remove(b.mesh); v.bubbles = v.bubbles.filter(x => x !== b); continue }
    b.mesh.position.set(b.x + Math.sin(a * 9) * .2, .1 + a * 3.2, b.z); b.mesh.scale.setScalar(.7 + Math.min(1, a * 4) * .5);
  }
  // ---- Bottiglie ----
  for (let sb of schedule(m.fishKey).bottles) {
    if (el < sb.t || v.madeBottles.has(sb.t)) continue; v.madeBottles.add(sb.t);
    let g = new T.Group(), body = new T.Mesh(new T.CylinderGeometry(.18, .18, .6, 12), v.bottleMat); body.rotation.z = Math.PI / 2; g.add(body);
    let neck = new T.Mesh(new T.CylinderGeometry(.07, .1, .25, 8), v.bottleMat); neck.rotation.z = Math.PI / 2; neck.position.x = .42; g.add(neck);
    let paper = new T.Mesh(new T.CylinderGeometry(.1, .1, .35, 8), new T.MeshStandardMaterial({ color: '#f3e2b5' })); paper.rotation.z = Math.PI / 2; g.add(paper);
    let gl = new T.Mesh(new T.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: v.glowTex, color: new T.Color(.6, 2, 1), transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending })); g.add(gl);
    v.fx3.add(g); v.bottles.push({ mesh: g, x: v.x0 + sb.x * 6, z: -14, born: el, dir: sb.x > 0 ? -1 : 1 });
    once(v, 'bottle' + sb.t, () => showBanner(v, '🍾 Una bottiglia galleggia! Lancia lì vicino per ripescarla', 2400));
  }
  for (let b of v.bottles) {
    if (b.taken) continue;
    b.x += b.dir * .28 * dt; b.z += Math.sin(t * .3) * .1 * dt;
    if (Math.abs(b.x - v.x0) > 9) b.dir *= -1;
    b.mesh.position.set(b.x, waveH(b.x, b.z, t) + .1, b.z); b.mesh.rotation.set(Math.sin(t * 2) * .2, t * .3, Math.cos(t * 1.7) * .15);
    if (el > b.born + 15000) { b.taken = true; b.mesh.visible = false }
  }
  // ---- Gabbiani ----
  for (let g of v.gulls) {
    let a = (el - g.t) / GULL_MS, vis = a >= 0 && a <= 1 && el < FISH_MS; g.m.root.scale.setScalar(1.6);
    g.m.root.visible = vis; if (!vis) continue;
    let x = v.x0 + g.dir * lerp(-15, 15, a), y = g.h + Math.sin(a * 7) * .5, z = g.z;
    g.m.root.position.set(x, y, z); g.m.root.rotation.set(0, g.dir > 0 ? -Math.PI / 2 : Math.PI / 2, Math.sin(a * 7) * .2);
    let f = Math.sin(t * 11 + g.id) * .7; g.m.wings[0].rotation.z = f; g.m.wings[1].rotation.z = -f;
    if (!v.gullsGot.has(g.id)) g.m.pearl.visible = true;
  }
  for (let d of v.gullsDrop.slice()) {
    d.t += dt; if (!d.mesh) { d.mesh = new T.Mesh(v.pearlGeo, v.pearlMat); d.mesh.scale.setScalar(d.gold ? 1.6 : 1.2); v.fx3.add(d.mesh) }
    d.mesh.position.set(d.x, d.y - d.t * d.t * 9, d.z);
    if (d.mesh.position.y < 0) { splash(v, d.x, d.z, .5); v.fx3.remove(d.mesh); v.gullsDrop = v.gullsDrop.filter(x => x !== d) }
  }
  // ---- Polpo ----
  {
    let rise = el >= OCTO_AT - 400 && (!v.octoDone || now - v.octoSinkAt < 1200) && el < OCTO_AT + OCTO_MS + 1400;
    v.octo.visible = rise;
    if (rise) {
      let up = clamp((el - OCTO_AT + 400) / 700, 0, 1), down = v.octoDone ? clamp((now - v.octoSinkAt) / 1000, 0, 1) : 0, h = ease(up) * (1 - ease(down));
      v.octoHit = Math.max(0, (v.octoHit || 0) - dt);
      v.octo.position.set(v.x0 + .6, lerp(-2.8, -.5, h), -6.5); v.octo.scale.setScalar(1.3 + v.octoHit * .6);
      v.tentacles.forEach((arr, k) => {
        let base = (k - 2) * .55;
        arr.forEach((b, j) => { let q = j / 8; b.position.set(base * (1 + q * 1.6) + Math.sin(t * 3 + k + q * 4) * .35 * q, .3 + q * 2.4 * h + Math.sin(t * 4 + k * 2 + q * 6) * .25, .6 + q * (1.1 + Math.cos(k) * .5)) });
      });
    }
  }
  // ---- Spruzzi ----
  for (let s of v.splashes.slice()) {
    s.t += dt; let a = s.t / .7;
    s.ring.scale.setScalar((.4 + a * 2.4) * s.size); s.ring.material.opacity = Math.max(0, .9 - a);
    s.drops.scale.setScalar((.5 + a * 1.4) * s.size); s.drops.position.y = .3 + Math.sin(Math.min(1, a) * Math.PI) * .8 * s.size; s.drops.material.opacity = Math.max(0, .8 - a * 1.2); s.drops.quaternion.copy(v.camera.quaternion);
    if (a >= 1) { for (let o of [s.ring, s.drops]) { v.fx3.remove(o); o.geometry.dispose(); o.material.dispose() } v.splashes = v.splashes.filter(x => x !== s) }
  }

  // ---- Giocatori: corsa iniziale, canne, galleggianti ----
  let d = m.fish;
  for (let [id, p] of v.players) {
    // posizione corpo (corsa al porto)
    let runT = clamp((intro - 300 - p.i * 260) / 3300, 0, 1), running = intro < RUN_END && runT < 1;
    p.bodyX = lerp(p.runFrom[0], p.x, ease(runT)); p.bodyZ = lerp(p.runFrom[1], STAND_Z, ease(runT));
    p.el.classList.toggle('run', running);
    p.pivot.visible = runT >= 1; p.line.visible = p.bob.visible = false;
    if (runT < 1) continue;
    // punteggio visibile
    let sc = p.me ? v.score : p.cpu ? cpuScoreAt(id, m.fishKey, clamp(el, 0, FISH_MS)) : (d.score[id] || 0);
    if (p.shownScore !== sc) { p.shownScore = sc; p.scoreEl.textContent = sc + ' ⚪' }
    if (p.me) {
      // canna del giocatore
      let tilt = .95, bobPos = null, sag = .25;
      let tip = rodTip(v, p);
      if (v.state === 'flight') { let a = clamp((now - v.stateAt) / CAST_MS, 0, 1); tilt = lerp(-.2, .9, ease(Math.min(1, a * 2))); let f = p.castFrom || tip; bobPos = [lerp(f[0], v.target[0], a), lerp(f[1], 0, a) + Math.sin(a * Math.PI) * 2.6, lerp(f[2], v.target[1], a)]; sag = .05 }
      else if (v.state === 'wait' || v.state === 'bite' || v.state === 'reel') {
        let wy = waveH(v.target[0], v.target[1], t), dip = v.state === 'bite' ? -.18 + Math.sin(now / 50) * .08 : v.state === 'reel' ? -.12 : 0;
        if (v.state === 'reel') { let pr = v.reel.got / v.reel.need; v.target[1] = lerp(v.target[1], -2.4, pr * dt * 1.2); tilt = .45 + Math.sin(now / 60) * .06 - (v.jerk || 0) }
        if (v.state === 'bite') tilt = .8 + Math.sin(now / 45) * .05;
        bobPos = [v.target[0], wy + .05 + dip, v.target[1]]; sag = v.state === 'reel' ? .02 : .45;
      } else if (v.state === 'show') { let a = clamp((now - v.stateAt) / SHOW_MS, 0, 1); tilt = lerp(.3, .95, a); let tp = rodTip(v, p); bobPos = [lerp(v.target[0], tp[0], a), lerp(0, tp[1] - .9, a) + Math.sin(a * Math.PI) * 1.5, lerp(v.target[1], tp[2], a)]; sag = .05 }
      v.jerk = Math.max(0, (v.jerk || 0) - dt * 2);
      p.tilt = lerp(p.tilt, tilt, 1 - Math.exp(-dt * 14));
      if (!bobPos) { let tp = rodTip(v, p); bobPos = [tp[0], tp[1] - .9, tp[2]]; sag = 0 }
      placeRod(v, p, bobPos, sag, t);
    } else {
      // avversari: lancio cosmetico e strattone quando segnano
      let evt = null;
      if (p.cpu) { for (let e of cpuPlan(id, m.fishKey).ev) { if (e.t > el) break; if (e.t > (p.lastEvt ?? -1)) evt = e } if (evt) p.lastEvt = evt.t }
      else { let l = d.last[id]; if (l && l.at !== p.lastAt) { if (p.lastAt !== undefined) evt = l; p.lastAt = l.at } }
      if (evt && el >= 0 && evt.n !== 0 && evt.k !== 'gem') {
        p.jerk = 1; let k = KINDS[evt.k];
        pop(v, p.x, DECK_Y + 3.2, STAND_Z, `${k?.icon || (evt.k === 'gull' ? '🐦' : evt.k === 'bubble' ? '🫧' : '🐙')} ${evt.n > 0 ? '+' : ''}${evt.n}`, evt.n < 0 ? 'bad' : evt.n >= 5 ? 'gold' : '');
      }
      p.jerk = Math.max(0, p.jerk - dt * 1.2);
      if (p.jerk > .3 && !p.reeling) { p.reeling = true }
      if (p.jerk <= 0 && p.reeling) { p.reeling = false; let s2 = hash(id + Math.round(el / 1000)); p.spot = [p.x + ((s2 % 100) / 100 - .5) * 3, -5 - (s2 % 8)] }
      let wy = waveH(p.spot[0], p.spot[1], t), bob = [p.spot[0], wy + .05 - (p.jerk > .5 ? .2 : 0), p.spot[1]];
      if (p.jerk > 0) { let a = 1 - p.jerk, tp = rodTip(v, p); bob = [lerp(p.spot[0], tp[0], a), lerp(wy, tp[1] - .9, a) + Math.sin(a * Math.PI) * 1.2, lerp(p.spot[1], tp[2], a)] }
      p.tilt = lerp(p.tilt, p.jerk > 0 ? .35 : .95 + Math.sin(t * 1.3 + p.i) * .03, 1 - Math.exp(-dt * 8));
      placeRod(v, p, el < 0 ? (() => { let tp = rodTip(v, p); return [tp[0], tp[1] - .9, tp[2]] })() : bob, p.jerk > 0 ? .05 : .4, t);
    }
  }

  // ---- Introduzione: il pescatore e il forziere ----
  let F = v.fisher, J = v.jettyX, fishT = (intro - RUN_END) / 1000;
  {
    let tilt = .9, bob = null;
    F.root.rotation.y = Math.sin(t * .8) * .05;
    if (intro >= RUN_END && intro < FISHER_END + 1500) {
      if (fishT < .5) tilt = lerp(.9, -.4, fishT / .5);
      else if (fishT < 1.1) { tilt = lerp(-.4, 1, (fishT - .5) / .6); let a = (fishT - .5) / .6, tp = fisherTip(v); bob = [lerp(tp[0], J, a), lerp(tp[1], 0, a) + Math.sin(a * Math.PI) * 2, lerp(tp[2], -14, a)] }
      else if (fishT < 2.1) { tilt = 1; bob = [J, waveH(J, -14, t) + (fishT > 1.5 ? -.25 + Math.sin(t * 30) * .1 : 0), -14]; if (fishT > 1.5) once(v, 'fsplash', () => { splash(v, J, -14, 1.2); splashSnd(v, .4) }) }
      else if (fishT < 2.9) { tilt = lerp(1, .1, (fishT - 2.1) / .8) }
      else tilt = .4 + Math.sin(t * 2) * .05;
      v.chest.root.visible = fishT >= 2.1;
      if (fishT >= 2.1) {
        let a = clamp((fishT - 2.1) / .8, 0, 1), from = [J, -.4, -14], to = [J, DECK_Y + .08, -7.5];
        v.chest.root.position.set(lerp(from[0], to[0], a), lerp(from[1], to[1], a) + Math.sin(a * Math.PI) * 3.2, lerp(from[2], to[2], a));
        v.chest.root.rotation.set(0, (1 - a) * 3, 0);
        if (a < 1) bob = [v.chest.root.position.x, v.chest.root.position.y + .9, v.chest.root.position.z];
        if (fishT >= 2.15) once(v, 'csplash', () => splash(v, J, -14, 1.6));
        let open = clamp((fishT - 3.3) / .5, 0, 1); v.chest.lid.rotation.x = open * 1.9; v.chest.glow.material.opacity = open;
        v.introGems.forEach((g, k) => {
          let ga = clamp((fishT - 3.6 - k * .08) / 1.2, 0, 1); g.visible = ga > 0 && ga < 1;
          let ang = (k - 2) * .5, c = v.chest.root.position;
          g.position.set(c.x + Math.sin(ang) * ga * 2.4, c.y + .7 + Math.sin(ga * Math.PI) * 2.4 + ga * .6, c.z - Math.cos(ang) * ga * 1.2 - ga * 1.5); g.rotation.y = t * 4;
        });
      }
      if (intro > FISHER_END + 1200) v.chest.root.visible = false;
    } else { v.chest.root.visible = false; v.introGems.forEach(g => g.visible = false) }
    F.arm.rotation.x = 0; F.rodPivot.rotation.x = lerp(F.rodPivot.rotation.x, -(tilt) + .2, 1 - Math.exp(-dt * 10));
    let tp = fisherTip(v);
    v.fisherBob.visible = !!bob; v.fisherLine.visible = !!bob;
    if (bob) { v.fisherBob.position.set(...bob); setLine(v.fisherLine, tp, bob, .1) }
  }

  // ---- Ambiente ----
  v.waterU.uT.value = t; v.waterU.uGold.value = v.goldK; v.skyU.uGold.value = v.goldK;
  v.sun.color.setRGB(1, lerp(.95, .78, v.goldK), lerp(.85, .5, v.goldK));
  v.scene.fog.color.setRGB(lerp(.81, .98, v.goldK), lerp(.9, .78, v.goldK), lerp(.95, .6, v.goldK));
  v.renderer.setClearColor(v.scene.fog.color);
  v.boats.forEach((b, i) => { b.position.y = .25 + waveH(b.position.x, b.position.z, t) * .8; b.rotation.z = Math.sin(t * .9 + i) * .05; b.rotation.x = Math.cos(t * .7 + i) * .03 });
  v.clouds.forEach((c, i) => { c.position.x += dt * (.6 + i * .05); if (c.position.x > 260) c.position.x = -260 });

  // ---- Telecamera ----
  let cam = v.camera, asp = cam.aspect, portrait = asp < .9, desired, look, fov = portrait ? 66 : 55;
  let gp = portrait ? [v.x0 + .6, 9.6, 8.2] : [v.x0 + 1.5, 8.2, 10.2], gl = portrait ? [v.x0, 0, -13.5] : [v.x0 - .2, 0, -12];
  if (intro < RUN_END) { let a = clamp(intro / RUN_END, 0, 1), back = portrait ? 28 : 20; desired = [Math.sin(a * .6 - .3) * 4, 6.5 - a, -back + a * 4]; look = [0, 2.2, 5] }
  else if (intro < FISHER_END) { desired = portrait ? [J - 3.5, 4.4, -17.5] : [J - 4.6, 3.8, -14]; look = [J - .2, 2, -6.8] }
  else if (intro < INTRO_MS) { let a = ease(clamp((intro - FISHER_END) / 1800, 0, 1)); desired = [lerp(J - 4.6, gp[0], a), lerp(3.8, gp[1], a), lerp(-14, gp[2], a)]; look = [lerp(J - .2, gl[0], a), lerp(2, gl[1], a), lerp(-6.8, gl[2], a)] }
  else { desired = gp; look = gl; if (v.state === 'bite' || v.state === 'reel') { desired = [gp[0], gp[1] - .4, gp[2] - .8] } }
  let k = 1 - Math.exp(-dt * (intro < INTRO_MS ? 3 : 4));
  if (!v.camPos) { v.camPos = desired.slice(); v.camLook = look.slice() }
  for (let j = 0; j < 3; j++) { v.camPos[j] = lerp(v.camPos[j], desired[j], k); v.camLook[j] = lerp(v.camLook[j], look[j], k) }
  cam.position.set(...v.camPos); cam.lookAt(...v.camLook);
  if (Math.abs(cam.fov - fov) > .1) { cam.fov = fov; cam.updateProjectionMatrix() }
  v.sky.position.copy(cam.position);
  v.sun.target.position.set(v.camLook[0], 0, v.camLook[2] + 4); v.sun.position.set(v.camLook[0] + v.sunDir.x * 60, v.sunDir.y * 60, v.camLook[2] + 4 + v.sunDir.z * 60); v.sun.target.updateMatrixWorld();
  v.renderer.render(v.scene, cam);
  cam.updateMatrixWorld();

  // ---- PNG dei personaggi proiettati sulla scena ----
  let order = [];
  for (let [, p] of v.players) {
    let fx = p.bodyX ?? p.x, fz = p.bodyZ ?? STAND_Z, a = screenOf(v, fx, DECK_Y, fz), b = screenOf(v, fx, DECK_Y + 2.1, fz), h = Math.max(10, a.y - b.y);
    let vis = a.ok && a.x > -h && a.x < v.W + h;
    p.el.style.display = vis ? 'grid' : 'none'; if (!vis) continue;
    let w = h * .9;
    p.el.style.width = w + 'px'; p.el.style.height = h + 'px'; p.el.style.setProperty('--fs', Math.round(h * .55) + 'px');
    p.el.style.transform = `translate(${a.x - w / 2}px,${a.y - h}px)`;
    order.push([p, a.y]);
  }
  order.sort((x, y) => x[1] - y[1]).forEach(([p], i) => p.el.style.zIndex = 10 + i);
  hud(v);
}
function fisherTip(v) { let F = v.fisher, p = F.rod.getWorldPosition(v.tmp2), q = new v.T.Vector3(0, 1.8, 0).applyQuaternion(F.rod.getWorldQuaternion(new v.T.Quaternion())); return [p.x + q.x, p.y + q.y, p.z + q.z] }
function placeRod(v, p, bob, sag, t) {
  p.pivot.rotation.x = -p.tilt;
  let tip = rodTip(v, p);
  p.bob.visible = p.line.visible = true;
  p.bob.position.set(bob[0], bob[1], bob[2]); p.bob.rotation.z = Math.sin(t * 2 + p.i) * .15;
  setLine(p.line, tip, bob, sag);
}

function finish(v, now) {
  if (v.finished) return;
  v.finished = true; v.state = 'idle';
  let m = v.r.mini, base = v.score, bonus = v.gems, total = clamp(base + bonus, 0, MAX_SCORE);
  v.score = total; v.gems = 0;
  // send() restituisce null se Firebase rifiuta: si riprova in silenzio, l'ultimo tentativo mostra l'errore.
  let send = tries => Promise.resolve(v.ctx.send({ type: 'fishFinish', key: m.fishKey, score: total }, tries > 0)).catch(() => null).then(res => { if (!res && tries > 0 && view === v) v.timers.push(setTimeout(() => send(tries - 1), 800)) });
  send(3);
  sndFanfare(v);
  let el = document.createElement('div'); el.className = 'pf-finish';
  el.innerHTML = `<div><small class="eyebrow">TEMPO SCADUTO</small><h2>FINE DELLA PESCA!</h2><strong>${total} perle</strong><p>${bonus ? `${base} pescate + ${bonus} dai 💎 non spesi` : 'Tutti i diamanti spesi!'}</p><p>Attendi gli altri pescatori…</p></div>`;
  v.world.append(el);
}

function showConclusion(world, rows, r, ctx, until) {
  world.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  let medal = ['🥇', '🥈', '🥉'];
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">PESCA TERMINATA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Pescatore')}${x.id === ctx.uid ? ' (tu)' : ''}</b><em>${x.score} perle</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until="${until}">…</b></p></div>`;
  world.append(el);
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

function hud(v, force) {
  if (!v?.r?.mini?.fish) return;
  let r = v.r, ctx = v.ctx, m = r.mini, d = m.fish, now = ctx.now(), el = now - m.startsAt, intro = now - (m.startsAt - INTRO_MS), q = s => v.world.querySelector(s);
  let set = (sel, val) => { let e = q(sel); if (e && e.textContent !== String(val)) e.textContent = val };
  let left = clamp(Math.ceil((FISH_MS - Math.max(0, el)) / 1000), 0, 60);
  set('#pf-time', left); set('#pf-score', v.score);
  let tc = q('#pf-tchip'); if (tc) tc.classList.toggle('hurry', el >= 0 && left <= 10 && left > 0);
  let ck = ctx.app.querySelector('#pf-clock'); if (ck) { let s = el < 0 ? 60 : left; ck.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
  let note = ctx.app.querySelector('#pf-clock-note'); if (note) note.textContent = el < 0 ? (intro < RUN_END ? 'Tutti al porto!' : intro < FISHER_END ? 'Il regalo del pescatore' : 'Pronti…') : el < FISH_MS ? (el >= GOLD_AT ? 'MAREA D\'ORO' : 'IN PESCA') : 'FINITO';
  let gems = el < 0 ? v.gemsShown : v.gems;
  let ge = q('#pf-gems'); if (ge) { let txt = '💎 ' + gems; if (ge.firstChild?.textContent !== txt) ge.firstChild.textContent = txt }
  let playing = el >= 0 && el < FISH_MS && !v.finished;
  let hb = q('#pf-buy-hook'), lb = q('#pf-buy-lamp');
  if (hb) { hb.disabled = !playing || v.gems < 1; hb.classList.toggle('on', v.hooks > 0); let e = hb.querySelector('b'); if (e) e.textContent = v.hooks > 0 ? `Amo d'oro ×${v.hooks}` : "Amo d'oro" }
  if (lb) { lb.disabled = !playing || v.gems < 2; lb.classList.toggle('on', now < v.lampUntil) }
  // countdown
  let st = q('#pf-start');
  if (st) { let l = (m.startsAt - now) / 1000; st.style.display = l > -.8 && l < 3 ? 'grid' : 'none'; let s = st.querySelector('span'); let txt = l > 0 ? String(Math.ceil(l)) : 'VIA!'; if (s && s.textContent !== txt) { s.textContent = txt; if (view === v) tone(v, l > 0 ? 660 : 990, .2, 'triangle', .15) } }
  // richiami
  let call = q('#pf-call'), reel = q('#pf-reel'), hint = q('#pf-hint');
  if (call) { let on = playing && v.state === 'bite'; call.classList.toggle('on', on); call.style.display = on ? 'block' : 'none'; if (on) { let txt = v.bite?.kind === 'jelly' ? 'MEDUSA?! 🪼' : 'ABBOCCA! TOCCA!'; if (call.textContent !== txt) call.textContent = txt } }
  if (reel) { let on = playing && v.state === 'reel'; reel.classList.toggle('on', on); if (on) { q('#pf-reel-bar').style.width = (v.reel.got / v.reel.need * 100) + '%'; q('#pf-reel-time').style.transform = `scaleX(${clamp((v.reel.until - now) / v.reel.total, 0, 1)})` } }
  if (hint) {
    let txt = el < 0 ? (intro < RUN_END ? 'Tutti al porto!' : intro < FISHER_END ? 'Guarda cosa pesca il vecchio Baffo…' : 'Preparati a pescare!') : !playing ? 'Pesca finita' : now < v.stunUntil ? 'Stordito dalla medusa…' :
      v.state === 'wait' ? (v.bite?.kind === 'jelly' ? 'Una medusa si avvicina… non toccare quando abbocca!' : 'Aspetta che abbocchi…') : v.state === 'reel' ? 'Tocca svelto per tirare su!' : v.state === 'bite' ? 'TOCCA ORA!' :
        (MOBILE ? 'Tocca il mare vicino a un\'ombra per lanciare' : 'Clicca sul mare vicino a un\'ombra · SPAZIO per abboccare e tirare');
    if (hint.textContent !== txt) hint.textContent = txt;
  }
  // classifica
  let rows = d.ids.map(id => ({ id, me: id === ctx.uid, s: id === ctx.uid ? v.score : r.players[id]?.cpu ? cpuScoreAt(id, m.fishKey, clamp(el, 0, FISH_MS)) : (d.score[id] || 0) })).sort((a, b) => b.s - a.s);
  set('#pf-pos', (rows.findIndex(x => x.me) + 1 || 1) + '°');
  let root = ctx.app.querySelector('#pf-ranks');
  if (root && (force || !v.rankAt || performance.now() - v.rankAt > 400)) {
    v.rankAt = performance.now();
    let key = rows.map(x => x.id + ':' + x.s).join('|');
    if (v.rankKey !== key) {
      v.rankKey = key;
      root.innerHTML = rows.map((x, i) => { let p = r.players[x.id], c = ctx.roster[p?.char] || {}, ok = c.img && !BAD_IMG.has(c.img); return `<div class="pf-rank sr-rank ${x.me ? 'me' : ''}" style="--ink:${ctx.color(x.id)}"><span class="av" data-icon="${esc(c.icon || '🎣')}">${ok ? `<img src="${esc(c.img)}" alt="" referrerpolicy="no-referrer">` : esc(c.icon || '🎣')}</span><b>${i + 1}° · ${esc(p?.name || 'Pescatore')}${x.me ? ' (tu)' : ''}</b><strong>${x.s}</strong></div>` }).join('');
      root.querySelectorAll('.av img').forEach(img => img.addEventListener('error', () => { BAD_IMG.add(img.getAttribute('src')); let av = img.parentNode; if (av) av.textContent = av.dataset.icon }));
    }
  }
}
