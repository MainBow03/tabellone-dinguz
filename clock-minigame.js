// Star Party · L'orologio matto — arena 3D della Torre del Tempo.
// Le regole restano in index.html (startClock, clockStep, clockSim, clockRows): qui c'è solo la vista.
// Ogni dispositivo simula la stessa partita dai salti di tutti. Per i giocatori umani remoti colpi,
// vite ed eliminazioni si mostrano con un piccolo ritardo (REMOTE_DELAY): così un salto remoto arrivato
// tardi non fa più vedere un falso colpo (vita persa e poi restituita).

const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const RD = 10, RS = RD * 298 / 385, HAND_LEN = RD * 338 / 385, HAND_BACK = RD * 40 / 385;
const JUMP_H = 2.4, CHAR_H = MOBILE ? 4.3 : 3.8, REMOTE_DELAY = 12;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const HEARTS = n => '<i class="on">♥</i>'.repeat(Math.max(0, n)) + '<i>♥</i>'.repeat(Math.max(0, 3 - n));

const css = `
.cm-wrap{max-width:1500px;margin:auto;color:#f6f1ff}
.cm-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin:2px 0 12px}
.cm-head h1{margin:4px 0;font-size:clamp(2rem,4vw,3.4rem);line-height:1}.cm-head h1 em{color:#ffcf6e;font-style:normal}
.cm-head p{margin:6px 0 0;color:#d9cff0}
.cm-layout{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:14px;align-items:start}
.cm-world{position:relative;height:clamp(440px,74vh,840px);overflow:hidden;border-radius:24px;border:2px solid #e9c37a;background:radial-gradient(ellipse at 50% 30%,#bfe6f8,#5aa7d6);box-shadow:0 18px 50px #07051a99,inset 0 0 0 1px #fff3;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer;isolation:isolate}
.cm-world canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.cm-chars{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.cm-char{position:absolute;left:0;top:0;will-change:transform;display:block;transform-origin:50% 60%}
.cm-char .cm-img{position:absolute;inset:0;display:grid;place-items:end center}
.cm-char img{width:100%;height:100%;object-fit:contain;object-position:50% 100%;filter:drop-shadow(0 4px 3px #0008) drop-shadow(0 0 1.5px #fff)}
.cm-char .cm-fb{display:none;font-size:var(--fs,40px);line-height:1;padding-bottom:6%}
.cm-char.noimg img{display:none}.cm-char.noimg .cm-fb{display:block}
.cm-tag{position:absolute;left:50%;bottom:100%;translate:-50% -4px;display:flex;flex-direction:column;align-items:center;gap:1px;white-space:nowrap;font-weight:900}
.cm-tag b{font-size:var(--ts,.74rem);padding:2px 9px;border-radius:999px;color:#fff;background:linear-gradient(180deg,#0f4a63f0,#0a2e40f2);border:1.5px solid var(--ink);box-shadow:0 0 10px color-mix(in srgb,var(--ink) 55%,transparent);max-width:9em;overflow:hidden;text-overflow:ellipsis}
.cm-char.me .cm-tag b{background:linear-gradient(180deg,#ffe58a,#ffb13b);color:#3a1d00;border-color:#fff4c2}
.cm-tag span{font-size:calc(var(--ts,.74rem)*1.05);letter-spacing:1px;text-shadow:0 1px 2px #000}
.cm-tag span i{font-style:normal;color:#8aa3b5}.cm-tag span i.on{color:#ff5d7d;text-shadow:0 0 6px #ff3b6b}
.cm-char.hit img{filter:drop-shadow(0 0 10px #ff2d55) drop-shadow(0 0 3px #ff2d55) brightness(1.2) saturate(1.4)}
.cm-char.hit{animation:cm-shake .12s linear infinite}
@keyframes cm-shake{0%{margin-left:-3px}50%{margin-left:3px}100%{margin-left:-3px}}
.cm-char.out img{filter:grayscale(1) brightness(.8)}
.cm-pop{position:absolute;z-index:5;transform:translate(-50%,-50%);font-weight:1000;font-size:1.25rem;white-space:nowrap;pointer-events:none;color:#ffe27a;text-shadow:0 2px 0 #0b2e40,0 0 12px #000a;animation:cm-pop 1.1s ease-out forwards}
.cm-pop.bad{color:#ff8da1}
@keyframes cm-pop{0%{opacity:0;margin-top:14px;scale:.5}18%{opacity:1;scale:1.2}35%{scale:1}100%{opacity:0;margin-top:-70px}}
.cm-top{position:absolute;left:12px;right:12px;top:12px;display:flex;gap:8px;align-items:flex-start;z-index:6;pointer-events:none}
.cm-chip{padding:7px 13px;border-radius:16px;text-align:center;background:linear-gradient(180deg,#0f3550ee,#0a2238f2);border:1px solid #e9c37a99;box-shadow:inset 0 1px 0 #fff3,0 6px 18px #0006;min-width:74px}
.cm-chip small{display:block;font-size:.6rem;letter-spacing:.14em;color:#bfe8f5;font-weight:900}
.cm-chip b{display:block;font-size:1.55rem;line-height:1.1;font-variant-numeric:tabular-nums;color:#fff1c2}
.cm-chip.lives b{color:#ff6585;letter-spacing:2px;text-shadow:0 0 8px #ff3b6b}.cm-chip.lives b i{font-style:normal}.cm-chip.lives b i:not(.on){color:#8aa3b5;text-shadow:none}
.cm-chip.time{margin-left:auto}.cm-chip.time.hurry b{color:#ff8a8a;animation:cm-hurry .5s infinite alternate}
@keyframes cm-hurry{to{text-shadow:0 0 14px #ff3b55}}
.cm-banner{position:absolute;left:50%;top:14px;translate:-50% 0;z-index:7;padding:9px 18px;border-radius:999px;font-weight:900;font-size:1rem;white-space:nowrap;pointer-events:none;color:#fff;background:linear-gradient(180deg,#1586a0ee,#0d5a70f2);border:1px solid #d8c6ffaa;box-shadow:0 0 22px #0d5a7066;max-width:calc(100% - 230px);overflow:hidden;text-overflow:ellipsis}
.cm-banner.warn{background:linear-gradient(180deg,#ffd76a,#ff9b2e);color:#3a1a00;border-color:#fff2b8;box-shadow:0 0 30px #ffb53c99;animation:cm-warn .3s infinite alternate}
.cm-banner.bad{background:linear-gradient(180deg,#d8345a,#7d1638);border-color:#ffb3c4}
@keyframes cm-warn{to{scale:1.06}}
.cm-count{position:absolute;inset:0;display:none;place-items:center;z-index:8;pointer-events:none}
.cm-count span{font-size:clamp(5rem,16vw,10rem);font-weight:1000;background:linear-gradient(180deg,#fff 0%,#fff3b0 40%,#ffb12e 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 5px 0 #0d5a70) drop-shadow(0 14px 26px #0009);animation:cm-cnt .5s cubic-bezier(.2,1.5,.4,1) both}
@keyframes cm-cnt{from{scale:.3;opacity:0}to{scale:1;opacity:1}}
.cm-jump{position:absolute;z-index:9;left:50%;bottom:16px;translate:-50% 0;min-width:250px;min-height:64px;padding:0 28px;border-radius:999px;border:2px solid #fff4c2;font-size:1.25rem;font-weight:1000;letter-spacing:.04em;color:#3a1d00;background:linear-gradient(180deg,#ffe58a,#ffb13b);box-shadow:0 6px 0 #a35a12,0 10px 26px #0008,inset 0 2px 0 #fff8;touch-action:none;cursor:pointer;overflow:hidden;isolation:isolate}
.cm-jump::before{content:'';position:absolute;inset:0;z-index:-1;background:#0d5a70;transform-origin:left;transform:scaleX(var(--cd,0));opacity:.55}
.cm-jump small{display:block;font-size:.62rem;letter-spacing:.18em;opacity:.75}
.cm-jump:active,.cm-jump.held{translate:-50% 4px;box-shadow:0 2px 0 #a35a12,0 6px 16px #0008}
.cm-jump:disabled{filter:saturate(.35) brightness(.85);cursor:default}
.cm-jump.out{background:linear-gradient(180deg,#9b92b8,#5d547b);color:#fff;border-color:#c9c1e6;box-shadow:0 4px 0 #3c3458}
.cm-help{position:absolute;right:14px;bottom:18px;z-index:6;font-size:.72rem;color:#e9dcff;background:#0b2236b8;border-radius:10px;padding:5px 9px;pointer-events:none}
.cm-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;z-index:10;background:#0b2236e8}
.cm-side{padding:14px 12px;border-radius:20px;background:linear-gradient(160deg,#123a55,#0b2236);border:1px solid #e9c37a66;box-shadow:0 12px 30px #0006}
.cm-side h2{margin:2px 4px 10px;font-size:1.1rem;color:#ffe7a8}
.cm-rank{display:flex;gap:8px;align-items:center;padding:7px 6px;border-radius:12px;margin-bottom:4px;background:#ffffff08;border:1px solid transparent}
.cm-rank.mine{border-color:#ffd77a88;background:#ffd77a14}.cm-rank.out{opacity:.45}
.cm-rank .cm-av{width:36px;height:36px;border-radius:11px;flex:0 0 auto;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle at 50% 80%,color-mix(in srgb,var(--ink) 60%,#000),#0b2236);border:1.5px solid var(--ink);font-size:20px}
.cm-rank .cm-av img{width:100%;height:100%;object-fit:contain;object-position:50% 100%}
.cm-rank div{flex:1;min-width:0}.cm-rank strong{display:block;font-size:.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cm-rank small{color:#bcd6e6;font-size:.7rem}
.cm-rank .cm-h{font-size:.95rem;letter-spacing:1px}.cm-rank .cm-h i{font-style:normal;color:#8aa3b5}.cm-rank .cm-h i.on{color:#ff5d7d}
.cm-rank .cm-h em{font-style:normal;font-size:.7rem;font-weight:900;color:#ff9ab0}
.cm-side p{color:#c8dcea;font-size:.78rem;line-height:1.4;margin:10px 4px 2px}
.cm-side kbd{background:#fff2;border:1px solid #fff4;border-radius:5px;padding:0 5px;font-size:.72rem}
@media(max-width:950px){.cm-layout{grid-template-columns:1fr}.cm-side{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:4px}.cm-side h2,.cm-side p{grid-column:1/-1}.cm-rank{margin:0}}
@media(max-width:700px){.cm-head{display:none}.cm-world{height:calc(100vh - 84px);height:calc(100svh - 84px);min-height:420px;border-radius:18px}
.cm-top{left:8px;right:8px;top:8px;gap:5px}.cm-chip{min-width:58px;padding:5px 9px;border-radius:13px}.cm-chip b{font-size:1.2rem}.cm-chip small{font-size:.52rem}
.cm-banner{top:62px;font-size:.84rem;max-width:92%;padding:7px 14px}
.cm-jump{min-width:0;width:min(78%,330px);min-height:66px;bottom:14px;font-size:1.2rem}.cm-help{display:none}.cm-tag b{max-width:6.5em}}
@media(max-height:560px) and (orientation:landscape){.cm-head{display:none}.cm-world{height:calc(100vh - 16px);height:calc(100svh - 16px);min-height:260px;border-radius:16px}.cm-layout{grid-template-columns:1fr;gap:8px}
.cm-top{left:8px;right:8px;top:8px;gap:5px}.cm-chip{min-width:54px;padding:4px 8px;border-radius:12px}.cm-chip b{font-size:1.1rem}.cm-chip small{font-size:.5rem}
.cm-banner{top:auto;bottom:12px;left:12px;translate:none;font-size:.78rem;padding:6px 12px;max-width:calc(100% - 160px)}
.cm-jump{left:auto;right:12px;translate:none;bottom:12px;min-width:0;width:122px;height:122px;min-height:0;padding:0;border-radius:50%;font-size:1.05rem}.cm-jump:active,.cm-jump.held{translate:0 4px}.cm-jump::before{transform-origin:bottom;transform:scaleY(var(--cd,0))}.cm-help{display:none}}
.cm-full .cm-head,.cm-full .cm-side{display:none}
.cm-full .cm-world{position:fixed;inset:0;z-index:90;width:auto;height:auto!important;min-height:0!important;border:0;border-radius:0;box-shadow:none}
.cm-full .cm-top{top:max(8px,env(safe-area-inset-top));left:max(8px,env(safe-area-inset-left));right:max(8px,env(safe-area-inset-right))}
.cm-full .cm-jump{bottom:max(12px,env(safe-area-inset-bottom))}
@media(orientation:landscape){.cm-full .cm-jump{right:max(12px,env(safe-area-inset-right))}}
@media(prefers-reduced-motion:reduce){.cm-char.hit,.cm-banner.warn{animation:none}}
`;

let view = null;

export function clockDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { for (let k of ['map', 'emissiveMap', 'alphaMap']) x[k]?.dispose?.(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
}

export function clockView(r, ctx) {
  let m = r.mini;
  if (view && view.key === m.clockKey && view.world.isConnected) { view.r = r; view.ctx = ctx; return }
  clockDispose();
  if (!document.getElementById('cm-style')) { let st = document.createElement('style'); st.id = 'cm-style'; st.textContent = css; document.head.append(st) }
  ctx.app.innerHTML = `<section class="cm-wrap"><header class="cm-head"><div><small class="eyebrow">STAR PARTY · TORRE DEL TEMPO</small><h1>L’orologio <em>matto!</em></h1><p>Ognuno sulla sua postazione: salta quando arriva una lancetta. Tre colpi e sei fuori!</p></div></header>
<div class="cm-layout"><div class="cm-world" id="cm-world">
<div class="cm-chars" id="cm-chars"></div>
<div class="cm-top"><div class="cm-chip lives" id="cm-lives-chip"><small>VITE</small><b id="cm-lives">♥♥♥</b></div><div class="cm-chip"><small>SCHIVATE</small><b id="cm-dodges">0</b></div><div class="cm-chip time" id="cm-time-chip"><small>TEMPO</small><b id="cm-time">60</b></div></div>
<div class="cm-banner" id="cm-banner">Preparati!</div>
<div class="cm-count" id="cm-count"></div>
<button class="cm-jump" id="cm-jump" type="button"><span id="cm-jump-t">SALTA</span><small id="cm-jump-s">SPAZIO · TOCCA</small></button>
<div class="cm-help">Spazio, clic o tocco sull’arena per saltare</div>
<div class="cm-fallback" id="cm-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL: puoi comunque saltare con il pulsante.</p></div></div>
</div><aside class="cm-side"><h2>Concorrenti</h2><div id="cm-ranks"></div><p>Tutti hanno la stessa distanza dal centro. Le due lancette accelerano e a volte <b>invertono la marcia</b> (la lancetta lampeggia prima). Salta con <kbd>SPAZIO</kbd>, clic o tocco. Dopo un salto serve un attimo per ricaricare.</p></aside></div></section>`;
  let world = ctx.app.querySelector('#cm-world');
  if (MOBILE) ctx.app.querySelector('.cm-wrap').classList.add('cm-full');
  let v = view = { key: m.clockKey, r, ctx, world, listeners: [], raf: 0, iv: 0, pending: [], sending: false, lastSend: 0, chars: new Map(), jh: new Map(), seen: new Map(), lastFrame: 0, hudAt: 0, rankAt: 0, shake: 0, fx: [], bot: /clockbot/.test(location.hash), cache: null };
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  let jb = world.querySelector('#cm-jump');
  on(jb, 'pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); e.stopPropagation(); jb.classList.add('held'); ctx.unlock?.(); jump(v) }, { passive: false });
  const up = () => jb.classList.remove('held');
  on(jb, 'pointerup', up); on(jb, 'pointercancel', up); on(jb, 'pointerleave', up);
  on(jb, 'click', e => { if (e.detail === 0) jump(v) });
  on(world, 'pointerdown', e => { if (e.target.closest('button')) return; if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); ctx.unlock?.(); jump(v) }, { passive: false });
  on(document, 'keydown', e => { if (view !== v || e.code !== 'Space' || e.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); jump(v) });
  for (let id of r.order) makeChar(v, id);
  ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('Orologio matto 3D non disponibile', e); world.querySelector('#cm-fallback').style.display = 'grid' });
  let loop = ts => {
    if (view !== v) return;
    if (!world.isConnected) { clockDispose(); return }
    v.raf = requestAnimationFrame(loop);
    let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
    try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
  };
  v.raf = requestAnimationFrame(loop);
  v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) botJump(v); flush(v) } catch { } }, 60);
}

// ---------------------------------------------------------------------------------------------
// Simulazione locale con storico (per mostrare in ritardo gli eventi dei giocatori remoti)
// ---------------------------------------------------------------------------------------------
function simulate(v, now) {
  let r = v.r, m = r.mini, C = v.ctx.C, tick = clamp(Math.floor((now - m.startsAt) / C.DT), 0, C.MS / C.DT) || 0;
  let all = { ...m.clockInputs };
  if (v.pending.length) all[v.ctx.uid] = [...new Set([...(all[v.ctx.uid] || []), ...v.pending])].sort((a, b) => a - b);
  let sig = m.clockKey + '|' + v.ctx.cpuKey() + '|' + JSON.stringify(all), c = v.cache;
  if (!c || c.sig !== sig || c.sim.tick > tick) {
    let sim = v.ctx.initial(r);
    c = v.cache = { sig, sim, maps: new Map(Object.entries(all).map(([id, a]) => [id, new Set(a)])), hist: [snap(sim)] };
  }
  while (c.sim.tick < tick && !c.sim.end) { v.ctx.step(r, c.sim, c.maps); c.hist[c.sim.tick] = snap(c.sim) }
  return c;
}
const snap = s => s.players.map(p => [p.lives, p.hitAt, p.outAt, p.dodges]);
// Stato da mostrare: io e le CPU in tempo reale, gli umani remoti con REMOTE_DELAY tick di ritardo.
function displayPlayers(v, c) {
  let s = c.sim, uid = v.ctx.uid;
  return s.players.map((p, i) => {
    let remote = p.id !== uid && !p.cpu, d = { id: p.id, i: p.i, angle: p.angle, jumpAt: p.jumpAt, remote, lives: p.lives, hitAt: p.hitAt, outAt: p.outAt, dodges: p.dodges };
    if (remote && !s.end) { let h = c.hist[clamp(s.tick - REMOTE_DELAY, 0, s.tick)] || c.hist[0]; [d.lives, d.hitAt, d.outAt, d.dodges] = h[i]; d.shownTick = s.tick - REMOTE_DELAY }
    else d.shownTick = s.tick;
    return d;
  });
}
function rowsOf(list, s) {
  return [...list].sort((a, b) => Number(b.lives > 0) - Number(a.lives > 0) || b.outAt - a.outAt || b.lives - a.lives || b.dodges - a.dodges || a.i - b.i);
}

// ---------------------------------------------------------------------------------------------
// Salti
// ---------------------------------------------------------------------------------------------
function jump(v) {
  let r = v.r, m = r.mini, C = v.ctx.C, now = v.ctx.now();
  if (m.stage !== 'clockPlay' || now < m.startsAt || now >= m.deadline || !r.order.includes(v.ctx.uid)) return;
  let c = simulate(v, now), p = c.sim.players.find(p => p.id === v.ctx.uid), tick = Math.floor((now - m.startsAt) / C.DT) + 1;
  if (!p?.lives || c.sim.end || tick - p.jumpAt < C.COOLDOWN || v.pending.some(t => tick - t < C.COOLDOWN)) return;
  v.pending.push(tick); flush(v);
}
async function flush(v) {
  let m = v.r.mini, C = v.ctx.C, now = v.ctx.now();
  if (m.stage !== 'clockPlay' || v.sending || now > m.deadline + C.GRACE) return;
  let ack = new Set(m.clockInputs?.[v.ctx.uid] || []);
  v.pending = v.pending.filter(t => !ack.has(t));
  if (!v.pending.length || now - v.lastSend < 150) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.act({ type: 'clockJump', key: m.clockKey, ticks: v.pending.slice(0, 64) }) }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Orologio matto: invio salto', e) } }
  finally { v.sending = false }
}
// Pilota automatico solo per i test (#clockbot nell'indirizzo).
function botJump(v) {
  let s = v.cache?.sim; if (!s) return; let me = s.players.find(p => p.id === v.ctx.uid); if (!me?.lives) return;
  if (s.hands.some(h => { let d = Math.atan2(Math.sin(me.angle - h.angle), Math.cos(me.angle - h.angle)); return d * h.speed > 0 && Math.abs(d / h.speed) <= 4 && Math.abs(d / h.speed) >= 2 })) jump(v);
}

// ---------------------------------------------------------------------------------------------
// Personaggi PNG (sovrapposti alla scena 3D, ognuno sulla propria postazione)
// ---------------------------------------------------------------------------------------------
function makeChar(v, id) {
  let ctx = v.ctx, p = v.r.players[id], c = ctx.roster[p?.char] || {}, el = document.createElement('div');
  el.className = 'cm-char' + (id === ctx.uid ? ' me' : ''); el.style.setProperty('--ink', ctx.color(id));
  el.innerHTML = `<div class="cm-img"><span class="cm-fb">${esc(c.icon || '★')}</span></div><div class="cm-tag"><b>${esc(p?.name || 'Giocatore')}</b><span></span></div>`;
  let box = el.querySelector('.cm-img');
  if (c.img) {
    let img = new Image(); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.onerror = () => { if (c.marbleImg && !img.dataset.alt) { img.dataset.alt = '1'; img.src = c.marbleImg; el.classList.add('portrait') } else el.classList.add('noimg') };
    img.src = c.img; box.prepend(img);
  } else el.classList.add('noimg');
  v.world.querySelector('#cm-chars').append(el);
  v.chars.set(id, { el, tag: el.querySelector('.cm-tag'), hearts: el.querySelector('.cm-tag span'), scale: ctx.bodyScale?.(p) || 1, lastHearts: -1, cls: '' });
}
function avatarHTML(v, id) {
  let c = v.ctx.roster[v.r.players[id]?.char] || {};
  return `<span class="cm-av" style="--ink:${v.ctx.color(id)}">${c.img ? `<img src="${esc(c.img)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('${esc(c.icon || '★')}'))">` : esc(c.icon || '★')}</span>`;
}

// ---------------------------------------------------------------------------------------------
// Scena 3D
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function dialTexture(T) {
  let S = MOBILE ? 1024 : 2048;
  return canvasTex(T, S, S, (g, w) => {
    let c = w / 2, k = w / 2 / RD, px = w / 2048; // pixel per unità
    // Avorio caldo con leggera luce al centro.
    let bg = g.createRadialGradient(c * .85, c * .8, 0, c, c, c); bg.addColorStop(0, '#fffaf0'); bg.addColorStop(.6, '#f7ecd6'); bg.addColorStop(1, '#ead8b4'); g.fillStyle = bg; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    // Spicchi alterni come un quadrante da torre.
    for (let i = 0; i < 12; i++) { let a0 = i * Math.PI / 6 - Math.PI / 2, a1 = a0 + Math.PI / 6; g.beginPath(); g.moveTo(c, c); g.arc(c, c, 8.55 * k, a0, a1); g.closePath(); g.fillStyle = i % 2 ? 'rgba(30,140,160,.07)' : 'rgba(255,170,60,.07)'; g.fill() }
    // Raggiera sottile.
    g.strokeStyle = 'rgba(160,120,60,.18)'; g.lineWidth = 2 * px; for (let i = 0; i < 48; i++) { let a = i * Math.PI / 24; g.beginPath(); g.moveTo(c + Math.cos(a) * 2.2 * k, c + Math.sin(a) * 2.2 * k); g.lineTo(c + Math.cos(a) * 8.4 * k, c + Math.sin(a) * 8.4 * k); g.stroke() }
    const ring = (r, col, lw) => { g.strokeStyle = col; g.lineWidth = lw * px; g.beginPath(); g.arc(c, c, r * k, 0, Math.PI * 2); g.stroke() };
    // Pista delle postazioni.
    g.strokeStyle = 'rgba(20,110,130,.22)'; g.lineWidth = 1.9 * k; g.beginPath(); g.arc(c, c, RS * k, 0, Math.PI * 2); g.stroke();
    g.setLineDash([18 * px, 20 * px]); ring(RS, 'rgba(20,110,130,.55)', 5); g.setLineDash([]);
    ring(1.6, '#c9952f', 8); ring(2.1, 'rgba(201,149,47,.6)', 3); ring(5.0, 'rgba(201,149,47,.35)', 3);
    // Fascia delle ore color ottanio.
    let band = g.createRadialGradient(c, c, 8.55 * k, c, c, RD * k); band.addColorStop(0, '#0f6a80'); band.addColorStop(.55, '#138aa0'); band.addColorStop(1, '#0b5466'); g.fillStyle = band; g.beginPath(); g.arc(c, c, RD * k, 0, Math.PI * 2); g.arc(c, c, 8.55 * k, Math.PI * 2, 0, true); g.fill();
    ring(8.55, '#e8b84e', 9); ring(9.93, '#e8b84e', 9);
    for (let i = 0; i < 60; i++) { let a = i * Math.PI / 30 - Math.PI / 2, big = i % 5 === 0, r0 = (big ? 9.05 : 9.35) * k, r1 = 9.7 * k; g.strokeStyle = big ? '#fff6d8' : 'rgba(255,246,216,.65)'; g.lineWidth = (big ? 9 : 3) * px; g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke() }
    const ROM = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${Math.round(.62 * k)}px Georgia, 'Times New Roman', serif`;
    for (let i = 0; i < 12; i++) { let a = i * Math.PI / 6 - Math.PI / 2, x = c + Math.cos(a) * 8.15 * k, y = c + Math.sin(a) * 8.15 * k; g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.fillStyle = '#3b2a12'; g.fillText(ROM[i], 2 * px, 3 * px); g.fillStyle = '#c9952f'; g.fillText(ROM[i], 0, 0); g.restore() }
  });
}
function stoneTexture(T) {
  let t = canvasTex(T, 512, 256, (g, w, h) => {
    g.fillStyle = '#b98a62'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { let ox = (y % 2) * 32, l = 30 + Math.random() * 12; g.fillStyle = `hsl(${22 + Math.random() * 10},${38 + Math.random() * 10}%,${l + 30}%)`; g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 28); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 4) }
    for (let i = 0; i < 18; i++) { let x = Math.random() * w, y = Math.random() * h; g.fillStyle = 'rgba(70,40,20,.25)'; g.fillRect(x, y, 6, 10) }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(8, 6); return t;
}
function gearShape(T, rOut, rIn, teeth, hole) {
  let s = new T.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) { let a = i / n * Math.PI * 2, r = (i % 4 < 2) ? rOut : rIn; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
  let h = new T.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h);
  for (let k = 0; k < 5; k++) { let a = k / 5 * Math.PI * 2, p = new T.Path(), cx = Math.cos(a) * (hole + rIn) / 2, cy = Math.sin(a) * (hole + rIn) / 2; p.absarc(cx, cy, (rIn - hole) * .28, 0, Math.PI * 2, true); s.holes.push(p) }
  return s;
}
function handShape(T, wide) {
  let s = new T.Shape(), w0 = wide ? .34 : .27, w1 = wide ? .7 : .58, tip = HAND_LEN, neck = HAND_LEN - .95;
  s.moveTo(-HAND_BACK, -w0 * .8); s.lineTo(neck, -w0); s.lineTo(neck - .25, -w1); s.lineTo(tip, 0); s.lineTo(neck - .25, w1); s.lineTo(neck, w0); s.lineTo(-HAND_BACK, w0 * .8);
  s.absarc(-HAND_BACK, 0, w0 * .8 + .25, Math.PI / 2, Math.PI * 1.5, false);
  let hole = new T.Path(); hole.absarc(neck - 1.25, 0, w0 * .45, 0, Math.PI * 2, true); s.holes.push(hole);
  return s;
}
function trailGeometry(T, color) {
  let seg = 24, span = .75, r0 = 1.4, r1 = HAND_LEN, pos = [], col = [], idx = [], c = new T.Color(color);
  for (let i = 0; i <= seg; i++) {
    let f = i / seg, a = -f * span, alpha = Math.pow(1 - f, 2.2) * .55;
    for (let r of [r0, r1]) { pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); col.push(c.r, c.g, c.b, alpha * (r === r0 ? .25 : 1)) }
    if (i) { let b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b) }
  }
  let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setIndex(idx); return g;
}

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#cm-fallback').style.display = 'grid'; return }
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 1.75)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  v.world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.fog = new T.Fog('#bfe3f5', 70, 220);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .35;
  let camera = v.camera = new T.PerspectiveCamera(38, 1, .1, 600);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o };
  const gold = new T.MeshStandardMaterial({ color: '#f2c46b', metalness: .85, roughness: .28, emissive: '#3a2200', emissiveIntensity: .35 });
  const darkGold = new T.MeshStandardMaterial({ color: '#a8732f', metalness: .8, roughness: .38 });

  // Luci: luna fredda + bagliore caldo dal basso.
  scene.add(new T.HemisphereLight('#e6f4ff', '#c79a6a', 1.5));
  let moon = new T.DirectionalLight('#fff4dc', 2.8); moon.position.set(-14, 30, -10); moon.castShadow = true;
  moon.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = moon.shadow.camera; sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 5; sc.far = 70; moon.shadow.bias = -.0006; moon.shadow.normalBias = .02;
  scene.add(moon, moon.target);
  let warm = new T.PointLight('#ffd08a', 12, 28, 1.6); warm.position.set(0, 6, 0); scene.add(warm);

  // Cielo del crepuscolo con stelle e luna.
  let moonDir = new T.Vector3(-.45, .5, -1).normalize();
  v.sky = new T.Mesh(new T.SphereGeometry(500, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { moon: { value: moonDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 moon;uniform float time;float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
void main(){float y=vP.y;vec3 top=vec3(.12,.42,.86),mid=vec3(.42,.72,.97),hor=vec3(.98,.93,.82);vec3 c=mix(hor,mid,smoothstep(-.12,.2,y));c=mix(c,top,smoothstep(.15,.7,y));
vec3 q=floor(vP*230.);float st=step(.9975,h(q));float tw=.6+.4*sin(time*2.+h(q+1.)*40.);c+=vec3(0.)*st*tw;
float md=max(dot(vP,moon),0.);c+=vec3(1.,.9,.7)*pow(md,12.)*.3+vec3(1.,.98,.9)*smoothstep(.9985,.999,md)*1.6;
c=mix(c,vec3(.85,.93,1.),smoothstep(.05,-.25,y)*.6);gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // Mare di nuvole sotto la torre.
  v.clouds = new T.Mesh(new T.PlaneGeometry(700, 700), new T.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec2 vU;varying vec3 vW;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
void main(){vec2 p=vW.xz*.035+vec2(time*.012,time*.006);float c=fbm(p),d=length(vW.xz);float a=smoothstep(.32,.75,c)*smoothstep(330.,140.,d);vec3 col=mix(vec3(.36,.68,.93),vec3(1.,1.,1.),smoothstep(.42,.78,c));col=mix(col,vec3(.8,.9,1.),smoothstep(120.,320.,d)*.5);a=smoothstep(340.,200.,d);gl_FragColor=vec4(pow(col,vec3(2.2)),a*.9);}`
  }));
  v.clouds.rotation.x = -Math.PI / 2; v.clouds.position.y = -16; v.clouds.renderOrder = -5; scene.add(v.clouds);

  // Torre: quadrante, lunetta dorata, corpo in pietra.
  add(new T.CylinderGeometry(RD, RD, .5, 96), new T.MeshStandardMaterial({ color: '#0f6a80', roughness: .6 }), 0, -.25, 0).castShadow = false;
  let faceTex = dialTexture(T), face = add(new T.CircleGeometry(RD, 128), new T.MeshStandardMaterial({ map: faceTex, emissiveMap: faceTex, emissive: '#ffffff', emissiveIntensity: .02, roughness: .55, metalness: .05 }), 0, .002, 0);
  face.rotation.x = -Math.PI / 2; face.castShadow = false; // XII in alto, verso -Z
  let bezel = add(new T.TorusGeometry(RD + .12, .34, 20, 128), gold, 0, .02, 0); bezel.rotation.x = Math.PI / 2;
  let bezel2 = add(new T.TorusGeometry(RD + .62, .2, 14, 128), darkGold, 0, -.35, 0); bezel2.rotation.x = Math.PI / 2;
  let stoneTex = stoneTexture(T);
  add(new T.CylinderGeometry(RD + .55, RD + .9, 1.4, 96, 1, true), new T.MeshStandardMaterial({ color: '#0f6a80', roughness: .5, metalness: .3 }), 0, -1.05, 0);
  let tower = add(new T.CylinderGeometry(RD - .4, RD - 2.2, 26, 64, 1, true), new T.MeshStandardMaterial({ map: stoneTex, roughness: .9, color: '#ffffff', emissive: '#000000', emissiveIntensity: 0 }), 0, -14.6, 0); tower.receiveShadow = true;
  for (let y of [-4, -9, -15]) { let rr = RD - .4 - (2 / 26) * (-y - 1.6) * .9; let corn = add(new T.TorusGeometry(rr + .25, .28, 10, 96), darkGold, 0, y, 0); corn.rotation.x = Math.PI / 2 }
  // Finestre illuminate sulla torre.
  let winMat = new T.MeshBasicMaterial({ color: '#ffe2a8' });
  for (let i = 0; i < 16; i++) { let a = i / 16 * Math.PI * 2, y = -6.2 - (i % 3) * 3.4, rr = RD - .55 - (2 / 26) * (-y - 1.6) * .9; let w = add(new T.PlaneGeometry(.7, 1.3), winMat, Math.cos(a) * rr, y, Math.sin(a) * rr); w.lookAt(Math.cos(a) * 40, y, Math.sin(a) * 40); w.castShadow = false }

  // Lanterne alle ore.
  let lampMat = new T.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false }), postMat = darkGold;
  v.lamps = [];
  for (let i = 0; i < 12; i++) {
    let a = i * Math.PI / 6 - Math.PI / 2, x = Math.cos(a) * (RD + .62), z = Math.sin(a) * (RD + .62);
    add(new T.CylinderGeometry(.07, .1, 1.1, 8), postMat, x, .25, z);
    let l = add(new T.SphereGeometry(.2, 16, 10), lampMat.clone(), x, .95, z); l.castShadow = false; v.lamps.push(l);
    add(new T.ConeGeometry(.26, .22, 8), gold, x, 1.22, z);
  }

  // Ingranaggi giganti sullo sfondo.
  v.gears = [];
  const gearMat = new T.MeshStandardMaterial({ color: '#e3b45a', metalness: .6, roughness: .35, emissive: '#7a5214', emissiveIntensity: .35 });
  const gearMat2 = new T.MeshStandardMaterial({ color: '#58b8c9', metalness: .5, roughness: .4, emissive: '#1c6a7a', emissiveIntensity: .35 });
  for (let [x, y, z, rO, teeth, sp, mat] of [[-30, 6, -42, 9, 18, .12, gearMat], [-17.5, -3, -44, 5, 11, -.2, gearMat2], [33, 2, -46, 11, 22, -.09, gearMat], [22, 14, -52, 5.5, 12, .18, gearMat2], [-46, -8, -20, 7, 15, .14, gearMat2], [46, -10, -14, 8, 16, -.12, gearMat]]) {
    let geo = new T.ExtrudeGeometry(gearShape(T, rO, rO * .84, teeth, rO * .2), { depth: .9, bevelEnabled: true, bevelThickness: .15, bevelSize: .12, bevelSegments: 2, curveSegments: 6 });
    let gm = add(geo, mat, x, y, z); gm.castShadow = gm.receiveShadow = false; gm.lookAt(0, y * .3, 0); v.gears.push({ m: gm, sp });
  }
  // Ingranaggio visibile sotto il bordo, che gira lentamente.
  let under = add(new T.ExtrudeGeometry(gearShape(T, RD + .5, RD + .1, 64, RD - 2), { depth: .3, bevelEnabled: false, curveSegments: 4 }), gearMat, 0, -.78, 0); under.rotation.x = -Math.PI / 2; under.castShadow = false; v.gears.push({ m: under, sp: .05, z: true });

  // Mozzo centrale.
  add(new T.CylinderGeometry(1.25, 1.45, .55, 40), gold, 0, .27, 0);
  add(new T.CylinderGeometry(.95, 1.05, .35, 40), darkGold, 0, .7, 0);
  let gem = add(new T.OctahedronGeometry(.55, 0), new T.MeshStandardMaterial({ color: '#7fe9ff', emissive: '#2fd2ff', emissiveIntensity: 1.2, metalness: .2, roughness: .15 }), 0, 1.55, 0); v.gem = gem;

  // Lancette.
  v.hands = [];
  const HAND = [{ color: '#ff4b3e', glow: '#ff3a1f', y: .34, wide: true }, { color: '#2f6bff', glow: '#1f55ff', y: .82, wide: false }];
  for (let i = 0; i < 2; i++) {
    let d = HAND[i], g = new T.Group(); g.position.y = d.y; scene.add(g);
    let mat = new T.MeshStandardMaterial({ color: d.color, metalness: .55, roughness: .3, emissive: d.glow, emissiveIntensity: .45 });
    let geo = new T.ExtrudeGeometry(handShape(T, d.wide), { depth: .2, bevelEnabled: true, bevelThickness: .07, bevelSize: .07, bevelSegments: 3, curveSegments: 12 });
    geo.rotateX(Math.PI / 2); geo.translate(0, .14, 0);
    let mesh = add(geo, mat, 0, 0, 0, g);
    let edge = add(new T.BoxGeometry(HAND_LEN - 1.2, .05, .08), new T.MeshBasicMaterial({ color: '#fff3d0', toneMapped: false }), (HAND_LEN - 1.2) / 2 - .2, .22, 0, g); edge.castShadow = false;
    // Puntale luminoso.
    let tip = add(new T.SphereGeometry(.2, 12, 8), new T.MeshBasicMaterial({ color: d.glow, toneMapped: false }), HAND_LEN - .25, .12, 0, g); tip.castShadow = false;
    let trail = new T.Mesh(trailGeometry(T, d.glow), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false }));
    trail.position.y = .04; trail.renderOrder = 2; scene.add(trail);
    v.hands.push({ g, mat, trail, base: new T.Color(d.glow), warn: new T.Color('#ffe14a'), y: d.y });
  }
  // Perno centrale sopra le lancette.
  add(new T.CylinderGeometry(.42, .42, .5, 24), gold, 0, 1.05, 0);

  // Postazioni dei giocatori.
  v.pads = new Map();
  for (let id of v.r.order) {
    let color = new T.Color(v.ctx.color(id) || '#ffffff');
    let g = new T.Group(); scene.add(g);
    let base = add(new T.CylinderGeometry(.95, 1.05, .12, 40), new T.MeshStandardMaterial({ color: '#f4e6c8', metalness: .3, roughness: .4 }), 0, .06, 0, g);
    let topMat = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .55, metalness: .2, roughness: .35 });
    let top = add(new T.CylinderGeometry(.78, .78, .05, 40), topMat, 0, .14, 0, g);
    let ring = new T.Mesh(new T.RingGeometry(1.05, 1.25, 48), new T.MeshBasicMaterial({ color, transparent: true, opacity: .8, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
    let shadow = new T.Mesh(new T.CircleGeometry(.62, 24), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .45, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .175; g.add(shadow);
    let beam = new T.Mesh(new T.CylinderGeometry(.75, .95, 3.2, 24, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: .0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    beam.position.y = 1.6; g.add(beam);
    v.pads.set(id, { g, topMat, ring, shadow, beam, color });
  }

  // Particelle (scintille) e lucciole.
  let pg = new T.OctahedronGeometry(.09, 0);
  v.pfx = { mesh: new T.InstancedMesh(pg, new T.MeshBasicMaterial({ toneMapped: false }), 260), list: [] };
  v.pfx.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); v.pfx.mesh.count = 0; v.pfx.mesh.frustumCulled = false; scene.add(v.pfx.mesh);
  v.dm = new T.Object3D(); v.col = new T.Color();
  let mp = [], mc = [];
  for (let i = 0; i < 160; i++) { let a = Math.random() * 6.283, rr = 12 + Math.random() * 30; mp.push(Math.cos(a) * rr, -6 + Math.random() * 22, Math.sin(a) * rr); let c = new T.Color().setHSL(.12 + Math.random() * .1, .9, .92); mc.push(c.r, c.g, c.b) }
  let mg = new T.BufferGeometry(); mg.setAttribute('position', new T.Float32BufferAttribute(mp, 3)); mg.setAttribute('color', new T.Float32BufferAttribute(mc, 3));
  v.motes = new T.Points(mg, new T.PointsMaterial({ size: .28, vertexColors: true, transparent: true, opacity: .6, depthWrite: false, toneMapped: false }));
  scene.add(v.motes);

  v.tmp = new T.Vector3(); v.tmp2 = new T.Vector3(); v.shift = new T.Matrix4();
  v.size = { w: 0, h: 0 };
  import('./three-assets.js?v=2').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, 'dawn', 0.3) } }).catch(e => console.warn('Orologio: rilievo non caricato', e));
}

// Inquadratura: tutta l'arena visibile, lasciando libero lo spazio del pulsante.
function fitCamera(v, w, h) {
  let T = v.T, cam = v.camera, aspect = w / h, portrait = aspect < .85, landscapePhone = h < 560 && aspect > 1.2;
  cam.aspect = aspect; cam.fov = portrait ? 44 : 36;
  let elev = portrait ? 1.2 : landscapePhone ? .86 : .9; // angolo sopra l'orizzonte (radianti)
  // Zona dello schermo (NDC) in cui deve stare l'arena.
  let jb = v.world.querySelector('#cm-jump').getBoundingClientRect(), wb = v.world.getBoundingClientRect();
  let topPx = portrait ? 104 : 70, botPx = 16, rightPx = 12;
  if (landscapePhone) { topPx = 62; rightPx = Math.max(12, wb.right - jb.left + 6) } else botPx = Math.max(16, wb.bottom - jb.top + 8);
  let region = { x0: -1 + 2 * (portrait ? 4 : 12) / w, x1: 1 - 2 * rightPx / w, y0: -1 + 2 * botPx / h, y1: 1 - 2 * topPx / h };
  let pts = [];
  for (let i = 0; i < 16; i++) { let a = i / 16 * Math.PI * 2; pts.push([Math.cos(a) * (RD + (portrait ? .7 : .9)), 0, Math.sin(a) * (RD + (portrait ? .7 : .9))]) }
  for (let i = 0; i < 8; i++) { let a = i / 8 * Math.PI * 2; pts.push([Math.cos(a) * RS, CHAR_H + .9, Math.sin(a) * RS]) }
  let dir = new T.Vector3(0, Math.sin(elev), Math.cos(elev)), look = new T.Vector3(0, .6, 0), p = v.tmp;
  const box = d => { cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); let b = [9, 9, -9, -9]; for (let q of pts) { p.set(...q).project(cam); b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.y); b[2] = Math.max(b[2], p.x); b[3] = Math.max(b[3], p.y) } return b };
  let lo = 10, hi = 200;
  for (let k = 0; k < 28; k++) { let mid = (lo + hi) / 2, b = box(mid); if (b[2] - b[0] <= region.x1 - region.x0 && b[3] - b[1] <= region.y1 - region.y0) hi = mid; else lo = mid }
  let b = box(hi), dx = (region.x0 + region.x1) / 2 - (b[0] + b[2]) / 2, dy = (region.y0 + region.y1) / 2 - (b[1] + b[3]) / 2;
  cam.projectionMatrix.premultiply(v.shift.makeTranslation(dx, dy, 0)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  v.camBase = cam.position.clone();
}

function project(v, x, y, z, w, h) { let p = v.tmp.set(x, y, z).project(v.camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h, p.z] }
function pop(v, x, y, text, bad) { let el = document.createElement('div'); el.className = 'cm-pop' + (bad ? ' bad' : ''); el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; v.world.append(el); setTimeout(() => el.remove(), 1150) }
function burst(v, x, y, z, n, color, speed, up) {
  let L = v.pfx?.list; if (!L) return;
  for (let i = 0; i < n && L.length < 260; i++) { let a = Math.random() * 6.283, s = speed * (.35 + Math.random() * .65); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.4 + Math.random()), vz: Math.sin(a) * s, life: .7 + Math.random() * .5, max: 1.2, color }) }
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, C = ctx.C, now = ctx.now();
  if (m.stage !== 'clockPlay') return;
  let c = simulate(v, Math.min(now, m.deadline)), s = c.sim, list = displayPlayers(v, c), me = list.find(p => p.id === ctx.uid);
  let tf = clamp((now - m.startsAt) / C.DT, 0, C.MS / C.DT), frac = s.end ? 0 : clamp(tf - s.tick, 0, 1);
  // Suoni per il proprio personaggio.
  let mine = s.players.find(p => p.id === ctx.uid);
  if (now >= m.startsAt && mine) ctx.sfxWatch?.('clock', v.key, { lives: mine.lives, jump: mine.jumpAt, dodges: mine.dodges }, (a, b) => { if (b.lives < a.lives) ctx.sfx?.('clock'); else if (b.jump > a.jump) ctx.sfx?.('jump'); else if (b.dodges > a.dodges) ctx.sfx?.('perfect', 120) });

  let w = v.world.clientWidth, h = v.world.clientHeight, t = performance.now() / 1000;
  if (v.renderer) {
    if (w !== v.size.w || h !== v.size.h) { v.size = { w, h }; v.renderer.setSize(w, h, false); fitCamera(v, w, h) }
    // Lancette (angolo interpolato tra un tick e l'altro).
    for (let i = 0; i < 2; i++) {
      let hd = s.hands[i], H = v.hands[i], a = hd.angle + (hd.speed || 0) * frac, warn = !s.end && hd.turn - s.tick <= 20 && hd.turn > s.tick;
      H.g.rotation.y = -a; H.trail.rotation.y = -a; H.trail.scale.z = (hd.speed || 0) >= 0 ? 1 : -1;
      H.trail.visible = now >= m.startsAt && !s.end;
      let flash = warn && Math.floor(t * 8) % 2 === 0;
      H.mat.emissive.copy(flash ? H.warn : H.base); H.mat.emissiveIntensity = flash ? 1.4 : .45 + Math.min(.6, Math.abs(hd.speed || 0) * 6);
    }
    v.gem.rotation.y += dt * 1.2; v.gem.position.y = 1.55 + Math.sin(t * 2) * .08;
    for (let g of v.gears) g.z ? g.m.rotation.z += g.sp * dt : g.m.rotateZ(g.sp * dt);
    v.sky.material.uniforms.time.value = t; v.clouds.material.uniforms.time.value = t;
    v.motes.rotation.y = t * .02;
    v.lamps.forEach((l, i) => l.material.color.setHSL(.11, .95, .62 + Math.sin(t * 2.4 + i) * .08));
  }

  let jumpable = me && me.lives > 0 && now >= m.startsAt && !s.end;
  // Personaggi e postazioni.
  let order = [];
  for (let p of list) {
    let ch = v.chars.get(p.id); if (!ch) continue;
    let pad = v.pads?.get(p.id), x = Math.cos(p.angle) * RS, z = Math.sin(p.angle) * RS;
    let age = tf - p.jumpAt, target = age >= 0 && age <= C.JUMP ? Math.sin(Math.PI * age / C.JUMP) * JUMP_H : 0;
    let cur = v.jh.get(p.id) ?? 0, jy = p.id === ctx.uid ? target : cur + (target - cur) * Math.min(1, dt * 22);
    v.jh.set(p.id, jy);
    let dead = p.lives <= 0, deadAge = dead ? (p.shownTick - p.outAt + frac) : 0, hit = !dead && p.shownTick - p.hitAt < 12 && p.hitAt > 0;
    // Effetti al cambio di stato.
    let prev = v.seen.get(p.id);
    if (prev && v.renderer) {
      let [sx, sy] = project(v, x, jy + CHAR_H * .6, z, w, h);
      if (p.lives < prev.lives) { burst(v, x, .6, z, 26, '#ff4466', 4, 5); pop(v, sx, sy, dead ? 'FUORI!' : '−1 ♥', true); if (p.id === ctx.uid) v.shake = .45 }
      if (p.dodges > prev.dodges) { burst(v, x, .5, z, 16, '#ffe27a', 3, 4); pop(v, sx, sy - 20, '+1', false) }
    }
    v.seen.set(p.id, { lives: p.lives, dodges: p.dodges });
    if (pad) {
      pad.g.position.set(x, 0, z);
      let k = 1 - jy / JUMP_H * .55; pad.shadow.scale.setScalar(Math.max(.35, k)); pad.shadow.material.opacity = .45 * k;
      pad.topMat.emissive.set(hit && Math.floor(t * 12) % 2 ? '#ff2040' : pad.color); pad.topMat.emissiveIntensity = dead ? .05 : hit ? 1.6 : .55 + (p.id === ctx.uid ? .3 : 0) + Math.sin(t * 3 + p.i) * .1;
      pad.topMat.color.set(dead ? '#3a3550' : pad.color);
      pad.ring.material.opacity = dead ? .15 : p.id === ctx.uid ? .95 : .7; pad.ring.scale.setScalar(1 + (p.id === ctx.uid ? Math.sin(t * 4) * .05 : 0));
      pad.beam.material.opacity = p.id === ctx.uid && !dead ? .1 + Math.sin(t * 3) * .04 : 0;
    }
    // Posizione sullo schermo del PNG.
    let el = ch.el;
    if (dead && deadAge > 22) { el.style.display = 'none'; continue }
    el.style.display = '';
    let bx = x, bz = z, by = jy, rot = 0, alpha = 1;
    if (dead) { let q = deadAge / 22; bx += Math.cos(p.angle) * 6 * q; bz += Math.sin(p.angle) * 6 * q; by += 3 * q - 9 * q * q; rot = q * 540 * (p.i % 2 ? 1 : -1); alpha = 1 - q }
    if (!v.renderer) { el.style.display = 'none'; continue }
    let [fx, fy, fz] = project(v, bx, by + .18, bz, w, h), [, hy] = project(v, bx, by + .18 + CHAR_H * ch.scale, bz, w, h), hp = Math.max(20, fy - hy), wp = hp * .8;
    el.style.width = wp + 'px'; el.style.height = hp + 'px'; el.style.transform = `translate(${fx - wp / 2}px,${fy - hp}px) rotate(${rot}deg)`; el.style.opacity = alpha;
    el.style.setProperty('--fs', hp * .55 + 'px'); el.style.setProperty('--ts', clamp(hp / 9, 9, 13) + 'px');
    order.push([fz, el]);
    let cls = (hit ? ' hit' : '') + (dead ? ' out' : '');
    if (cls !== ch.cls) { ch.cls = cls; el.classList.toggle('hit', hit); el.classList.toggle('out', dead) }
    if (ch.lastHearts !== p.lives) { ch.lastHearts = p.lives; ch.hearts.innerHTML = dead ? '' : HEARTS(p.lives) }
  }
  order.sort((a, b) => b[0] - a[0]).forEach(([, el], i) => el.style.zIndex = 10 + i);

  // Particelle e tremolio della telecamera.
  if (v.renderer) {
    updateParticles(v, dt);
    v.shake = Math.max(0, v.shake - dt);
    if (v.camBase) { v.camera.position.copy(v.camBase); if (v.shake > 0) v.camera.position.add(v.tmp2.set((Math.random() - .5) * v.shake, (Math.random() - .5) * v.shake, 0)) }
    v.renderer.render(v.scene, v.camera);
  }

  // Interfaccia.
  if (now - v.hudAt > 90) {
    v.hudAt = now;
    let jb = v.world.querySelector('#cm-jump'), cd = mine ? clamp(1 - (s.tick + 1 - mine.jumpAt) / C.COOLDOWN, 0, 1) : 0;
    let ready = jumpable && mine && cd <= 0 && !v.pending.some(x => s.tick + 1 - x < C.COOLDOWN);
    let spectator = !r.order.includes(ctx.uid);
    jb.disabled = !ready; jb.classList.toggle('out', spectator || (me && me.lives <= 0)); jb.style.setProperty('--cd', cd);
    v.world.querySelector('#cm-jump-t').textContent = spectator ? 'SPETTATORE' : me && me.lives <= 0 ? 'SEI FUORI' : now < m.startsAt ? 'PRONTI…' : cd > 0 ? 'RICARICA' : 'SALTA!';
    v.world.querySelector('#cm-jump-s').textContent = spectator || (me && me.lives <= 0) ? 'GUARDA LA SFIDA' : MOBILE ? 'TOCCA' : 'SPAZIO · CLIC';
    let secs = Math.max(0, Math.ceil((m.deadline - Math.max(now, m.startsAt)) / 1000));
    v.world.querySelector('#cm-time').textContent = s.end ? '0' : secs; v.world.querySelector('#cm-time-chip').classList.toggle('hurry', secs <= 10 && !s.end);
    v.world.querySelector('#cm-lives').innerHTML = me ? HEARTS(me.lives) : '—';
    v.world.querySelector('#cm-dodges').textContent = me ? me.dodges : '—';
    let warnHand = !s.end && s.hands.some(hd => hd.turn - s.tick <= 20 && hd.turn > s.tick), banner = v.world.querySelector('#cm-banner'), text, kind = '';
    if (now < m.startsAt) text = 'Ognuno sulla sua postazione!';
    else if (s.end) { let alive = list.filter(p => p.lives > 0); text = alive.length === 1 ? '🏆 Resta solo ' + (r.players[alive[0].id]?.name || '') + '!' : '⏱ Tempo scaduto · verdetto in arrivo'; kind = 'warn' }
    else if (me && me.lives <= 0) { text = 'Sei fuori: tifa per gli altri!'; kind = 'bad' }
    else if (warnHand) { text = '⚠ Una lancetta sta per invertire!'; kind = 'warn' }
    else text = secs <= 10 ? 'Ultimi secondi: resisti!' : 'Salta quando arriva una lancetta!';
    if (banner.textContent !== text) banner.textContent = text; banner.className = 'cm-banner ' + kind;
    let cnt = v.world.querySelector('#cm-count'), left = Math.ceil((m.startsAt - now) / 1000), ct = now < m.startsAt ? String(left) : now - m.startsAt < 700 ? 'VIA!' : '';
    if (cnt.dataset.v !== ct) { cnt.dataset.v = ct; cnt.style.display = ct ? 'grid' : 'none'; cnt.innerHTML = ct ? `<span>${ct}</span>` : '' }
  }
  if (now - v.rankAt > 250) {
    v.rankAt = now;
    let html = rowsOf(list, s).map((p, i) => `<div class="cm-rank ${p.id === ctx.uid ? 'mine' : ''} ${p.lives <= 0 ? 'out' : ''}">${avatarHTML(v, p.id)}<div><strong>${esc(r.players[p.id]?.name || '')}</strong><small>${p.dodges} schivate</small></div><span class="cm-h">${p.lives > 0 ? HEARTS(p.lives) : '<em>FUORI</em>'}</span></div>`).join('');
    let el = v.world.closest('.cm-wrap')?.querySelector('#cm-ranks'); if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html }
  }
}

function updateParticles(v, dt) {
  let { mesh, list } = v.pfx, dm = v.dm, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .96; p.vz *= .96 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, Math.max(.05, p.y), p.z); dm.scale.setScalar(.5 + k * 1.4); dm.rotation.set(p.life * 6, p.life * 4, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, v.col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
