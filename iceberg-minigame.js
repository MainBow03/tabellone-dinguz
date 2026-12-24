// Star Party · L'ultimo iceberg — arena 3D sui pilastri di ghiaccio, in un bioma sempre innevato.
// Le regole restano in index.html (startIce, iceStep, iceSim, iceRows, iceWind, iceRadius): qui c'è solo la vista,
// con i comandi (tastiera e pad touch condiviso) e la grafica nello stile di Tronchi Rotanti.
// Niente oggetti: si scivola, si spingono gli avversari giù dai pilastri e si resiste al vento.
import { bindPad } from './touch-pad.js?v=3';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=4';

const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const BREAK = 200, WARN = 60;              // tick tra un crollo e l'altro, tick di preavviso (crepe)
const PH = 11, WATER_Y = -10.5, CS = MOBILE ? 1.08 : .9;   // altezza dei pilastri, quota del mare, scala dei personaggi
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { ArrowUp: 1, KeyW: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 4, KeyA: 4, ArrowRight: 8, KeyD: 8, Space: 16 };
const SHOVE_CD = 42;                         // ricarica della spinta in tick (come in iceStep)

const css = `
.ib-wrap{max-width:1500px;margin:auto;color:#f3f9ff}
.ib-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:2px 0 12px}
.ib-head h1{font-size:clamp(2rem,4.2vw,3.6rem);margin:2px 0;line-height:1;background:linear-gradient(180deg,#ffffff,#bfeaff 55%,#5fc3ff);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(10,40,80,.45))}
.ib-head h1 em{font-style:normal;color:transparent;-webkit-text-fill-color:transparent;background:linear-gradient(180deg,#e6fbff,#7fe0ff 60%,#3a9bff);-webkit-background-clip:text;background-clip:text}
.ib-head p{margin:4px 0 0;color:#d4e8f6;font-size:.9rem}
.ib-plus{display:inline-block;vertical-align:middle;padding:4px 10px;border-radius:10px;background:linear-gradient(180deg,#ff8ae0,#c43fd6);border:2px solid #fff;color:#fff;-webkit-text-fill-color:#fff;font-size:.32em;letter-spacing:.14em;transform:rotate(-6deg);filter:none}
.ib-clock{padding:9px 16px;border-radius:16px;text-align:center;min-width:130px;background:linear-gradient(180deg,rgba(30,70,110,.92),rgba(12,30,56,.94));border:1px solid rgba(200,240,255,.5);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.ib-clock b{display:block;font-size:1.55rem;color:#e9fbff;font-variant-numeric:tabular-nums}
.ib-clock small{font-size:.62rem;letter-spacing:.12em;opacity:.85}
.ib-layout{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:12px}
.ib-world{position:relative;height:clamp(440px,70vh,780px);overflow:hidden;border-radius:24px;border:2px solid rgba(215,245,255,.65);background:linear-gradient(#9fd6f7,#e9f6ff 60%,#7fb7d6);box-shadow:0 14px 40px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.15);isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.ib-world canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.ib-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.ib-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.ib-label{padding:2px 9px 3px;border-radius:999px;font-size:.7rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(14,26,46,.74);border:2px solid var(--ink,#fff);box-shadow:0 2px 8px rgba(0,0,0,.35);text-shadow:0 1px 2px #000;max-width:9em;overflow:hidden;text-overflow:ellipsis}
.ib-tag.me .ib-label{background:var(--ink,#fff);color:#10131f;text-shadow:none}
.ib-pic{position:relative;width:42px;height:42px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.45);display:grid;place-items:center;font-size:1.3rem}
.ib-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.ib-tag.me .ib-pic{width:50px;height:50px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.ib-tag.out{opacity:.55;filter:grayscale(.8)}
.ib-top{position:absolute;z-index:4;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:flex-start;pointer-events:none}
.ib-chip{display:grid;place-items:center;min-width:70px;padding:6px 11px;border-radius:14px;background:rgba(12,30,52,.68);backdrop-filter:blur(6px);border:1px solid rgba(220,245,255,.35);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.ib-chip b{font-size:1.25rem;line-height:1;color:#e9fbff;font-variant-numeric:tabular-nums}
.ib-chip small{font-size:.55rem;letter-spacing:.14em;opacity:.85;margin-top:2px}
.ib-chip.layer{flex:1;min-width:0;max-width:340px;display:flex;align-items:center;gap:9px;place-items:initial}
.ib-chip.layer span{font-size:1.35rem}.ib-chip.layer div{flex:1;min-width:0}.ib-chip.layer b{display:block;font-size:.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-meter{height:6px;margin-top:4px;border-radius:6px;background:rgba(0,0,0,.35);overflow:hidden}.ib-meter i{display:block;height:100%;width:100%;border-radius:6px;background:linear-gradient(90deg,#8fe7ff,#ffffff)}
.ib-chip.layer.warn{border-color:#ffd28a;background:rgba(90,50,20,.75)}.ib-chip.layer.warn .ib-meter i{background:linear-gradient(90deg,#ff8a4a,#ffd36b)}
.ib-chip.time{margin-left:auto}.ib-chip.time.hurry b{color:#ffb38a;animation:ib-hurry .45s infinite alternate}
@keyframes ib-hurry{to{text-shadow:0 0 14px #ff7a3a}}
.ib-info{position:absolute;z-index:5;left:50%;top:70px;transform:translateX(-50%);padding:8px 18px;border-radius:999px;font-weight:900;font-size:.95rem;white-space:nowrap;pointer-events:none;color:#0c2a44;background:linear-gradient(180deg,#ffffff,#cdefff);border:2px solid #fff;box-shadow:0 6px 20px rgba(10,40,80,.35);max-width:calc(100% - 24px);overflow:hidden;text-overflow:ellipsis;display:none}
.ib-info.warn{background:linear-gradient(180deg,#ffe6a8,#ffb057);color:#4a2100;animation:ib-warn .3s infinite alternate}
.ib-info.wind{background:linear-gradient(180deg,#e7f6ff,#9fd8ff);color:#08304f}
.ib-info.bad{background:linear-gradient(180deg,#ffd9de,#ff8fa0);color:#4a0716}
@keyframes ib-warn{to{transform:translateX(-50%) scale(1.05)}}
.ib-banner{position:absolute;z-index:6;top:34%;left:50%;transform:translate(-50%,-50%);padding:10px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(200,236,255,.96));color:#0b2c4a;font-size:clamp(1.05rem,3.2vw,2rem);font-weight:1000;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:none;display:none;white-space:nowrap;animation:ib-pop .35s cubic-bezier(.2,1.5,.4,1)}
.ib-banner.bad{background:linear-gradient(180deg,#ffe0e4,#ff9fae);color:#4f0a19}
.ib-banner.good{background:linear-gradient(180deg,#fffbe0,#ffe17a);color:#4a3000}
@keyframes ib-pop{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.ib-count{position:absolute;inset:0;z-index:5;display:none;place-items:center;pointer-events:none}
.ib-count span{font-size:clamp(4rem,14vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #0d3a63;text-shadow:0 8px 0 #0d3a63,0 0 40px rgba(140,220,255,.9);animation:ib-beat 1s infinite}
@keyframes ib-beat{0%{transform:scale(1.35);opacity:.2}25%{transform:scale(1);opacity:1}100%{transform:scale(.92);opacity:.9}}
.ib-overlay{position:absolute;z-index:8;left:50%;top:50%;transform:translate(-50%,-50%);display:none;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:18px 26px;border-radius:22px;background:linear-gradient(180deg,rgba(14,40,70,.9),rgba(8,22,44,.94));border:2px solid rgba(210,242,255,.6);box-shadow:0 14px 40px rgba(0,0,0,.45);max-width:calc(100% - 24px);width:max-content}
.ib-overlay small{font-size:.7rem;letter-spacing:.16em;color:#a9dcff;font-weight:900}
.ib-overlay strong{font-size:clamp(1.4rem,4vw,2.3rem);line-height:1.1;color:#fff}
.ib-overlay span{font-size:.85rem;color:#cfe6f7}
.ib-overlay .mini-ready-actions{margin:6px 0 0}
.ib-tour{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:5;padding:9px 18px;border-radius:14px;background:rgba(10,30,52,.78);font-weight:900;font-size:.9rem;pointer-events:none;display:none;white-space:normal;text-align:center;max-width:calc(100% - 30px);border:1px solid rgba(210,242,255,.35)}
.ib-pad{position:absolute;z-index:7;left:16px;bottom:16px;width:132px;height:132px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.22) 0 30%,rgba(16,40,64,.55) 70%);border:2px solid rgba(235,250,255,.6);box-shadow:0 6px 18px rgba(0,0,0,.4);touch-action:none}
.ib-stick{position:absolute;left:50%;top:50%;width:54px;height:54px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#cdeeff 45%,#4f93c4);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:none}
.ib-help{position:absolute;z-index:4;left:12px;bottom:12px;margin:0;padding:5px 12px;border-radius:10px;background:rgba(10,30,52,.66);font-size:.72rem;white-space:nowrap;pointer-events:none}
.ib-world.watching .ib-pad,.ib-world.watching .ib-shove{display:none}
button.ib-shove{position:absolute;z-index:7;right:16px;bottom:22px;width:96px;height:96px;border-radius:50%!important;padding:0;display:grid;place-items:center;font-weight:1000;line-height:1.05;touch-action:none;color:#fff;cursor:pointer;text-shadow:0 2px 2px rgba(0,0,0,.45);font-size:.82rem;background:radial-gradient(circle at 35% 30%,#ffd2b0,#ff7a3d 58%,#c63d12);border:3px solid #ffeadb;box-shadow:0 6px 0 #8f2a0a,0 10px 22px rgba(0,0,0,.45)}
button.ib-shove small{display:block;font-size:.55rem;opacity:.85;letter-spacing:.08em}
button.ib-shove b{position:relative;z-index:1}
button.ib-shove.held,button.ib-shove:active{transform:translateY(3px) scale(.96);filter:brightness(1.12)}
button.ib-shove.cool{filter:saturate(.45) brightness(.85)}
button.ib-shove.ready{animation:ib-glow 1.1s ease-in-out infinite}
@keyframes ib-glow{0%,100%{box-shadow:0 6px 0 #8f2a0a,0 0 0 0 rgba(255,150,80,.7),0 10px 22px rgba(0,0,0,.45)}50%{box-shadow:0 6px 0 #8f2a0a,0 0 0 12px rgba(255,150,80,0),0 10px 22px rgba(0,0,0,.45)}}
.ib-cd{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(rgba(10,14,30,.72) var(--cd,0%),transparent 0);pointer-events:none}
.ib-pow{position:absolute;z-index:6;transform:translate(-50%,-50%);font-weight:1000;font-size:1.5rem;white-space:nowrap;pointer-events:none;color:#fff2a8;-webkit-text-stroke:2px #8a2a00;text-shadow:0 3px 0 #8a2a00,0 0 16px #ff8a3d;animation:ib-powa .9s ease-out forwards}
@keyframes ib-powa{0%{opacity:0;scale:.4;rotate:-12deg}15%{opacity:1;scale:1.35}35%{scale:1;rotate:4deg}100%{opacity:0;margin-top:-60px}}
.ib-flash{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,rgba(255,170,90,0) 45%,rgba(255,120,60,.55));transition:opacity .25s}
.ib-flash.on{opacity:1;transition:none}
@media(pointer:fine){button.ib-shove{width:84px;height:84px}}
@media(pointer:coarse){button.ib-shove small{display:none}}
.ib-fallback{position:absolute;inset:0;z-index:9;display:none;place-items:center;text-align:center;background:rgba(10,20,34,.88)}
.ib-side{padding:14px;border-radius:20px;background:linear-gradient(160deg,rgba(24,52,84,.96),rgba(10,24,44,.96));border:1px solid rgba(210,242,255,.32)}
.ib-side h2{margin:0 0 4px;color:#e2f7ff;font-size:1.2rem}.ib-side>p{font-size:.74rem;opacity:.82;margin:0 0 10px;line-height:1.4}
.ib-rank{display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid rgba(255,255,255,.08)}
.ib-rank .ib-av{width:34px;height:34px;border-radius:50%;flex:none;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 80%);border:2px solid var(--ink,#fff);font-size:1rem}
.ib-rank .ib-av img{width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.ib-rank div{flex:1;min-width:0}.ib-rank b{display:block;font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ib-rank small{font-size:.68rem;opacity:.8}
.ib-rank strong{font-size:1rem}.ib-rank.me b{color:#ffe7a1}.ib-rank.out{opacity:.5}
.ib-keys{margin-top:12px;font-size:.72rem;opacity:.85;display:grid;gap:4px}.ib-keys kbd{display:inline-block;min-width:20px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);font:inherit;font-weight:800;text-align:center}
@media(pointer:fine){.ib-pad{display:none}}
@media(pointer:coarse){.ib-help{display:none}}
@media(max-width:900px){.ib-layout{grid-template-columns:1fr}.ib-side{order:2}#ib-ranks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}}
@media(max-width:700px){button.ib-shove{width:92px;height:92px;right:14px;bottom:24px}.ib-head{display:none}.ib-world{height:calc(100vh - 12px);height:calc(100svh - 12px);min-height:420px;border-radius:18px}
.ib-top{top:8px;left:8px;right:8px;gap:5px}.ib-chip{min-width:54px;padding:5px 8px;border-radius:12px}.ib-chip b{font-size:1.05rem}.ib-chip small{font-size:.5rem}.ib-chip.layer span{font-size:1.1rem}.ib-chip.layer b{font-size:.74rem}
.ib-info{top:62px;font-size:.8rem;padding:6px 13px}.ib-pad{width:120px;height:120px;left:12px;bottom:14px}.ib-stick{width:50px;height:50px}
.ib-pic{width:32px;height:32px;border-width:2px;font-size:1rem}.ib-tag.me .ib-pic{width:38px;height:38px}.ib-label{font-size:.6rem;padding:1px 7px 2px;max-width:7em}}
@media(max-height:560px) and (orientation:landscape){.ib-head{display:none}.ib-layout{grid-template-columns:1fr;gap:8px}.ib-side{order:2}.ib-world{height:calc(100vh - 10px);height:calc(100svh - 10px);min-height:260px;border-radius:16px}
.ib-top{top:8px;left:8px;right:8px;gap:5px}.ib-chip{min-width:52px;padding:4px 8px;border-radius:12px}.ib-chip b{font-size:1rem}.ib-chip small{font-size:.5rem}.ib-chip.layer{max-width:260px}.ib-chip.layer b{font-size:.72rem}
.ib-info{top:54px;font-size:.74rem;padding:5px 12px}.ib-info.warn{animation:none}
.ib-pad{width:112px;height:112px;left:10px;bottom:10px}.ib-stick{width:46px;height:46px}button.ib-shove{width:84px;height:84px;right:12px;bottom:14px}.ib-overlay{padding:12px 18px;gap:5px}.ib-tour{bottom:12px}
.ib-pic{width:30px;height:30px;border-width:2px;font-size:.95rem}.ib-tag.me .ib-pic{width:36px;height:36px}.ib-label{font-size:.58rem;padding:1px 7px 2px;max-width:7em}}
@media(prefers-reduced-motion:reduce){.ib-info.warn,.ib-count span{animation:none}}
`;

let view = null;

export function iceDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearInterval(v.iv); clearTimeout(v.bannerT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { for (let k of ['map', 'emissiveMap', 'alphaMap']) x[k]?.dispose?.(); x.dispose() });
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
}

export function iceView(r, ctx) {
  let m = r.mini, key = r.code + ':' + r.round + ':' + m.seed + ':' + (m.iceTourAt || m.revealAt);
  if (view && view.key === key && view.world.isConnected) { view.r = r; view.ctx = ctx; return }
  iceDispose();
  if (!document.getElementById('ib-style')) { let st = document.createElement('style'); st.id = 'ib-style'; st.textContent = css; document.head.append(st) }
  ctx.app.innerHTML = `<section class="ib-wrap"><header class="ib-head"><div><small class="eyebrow">STAR PARTY · PICCHI INNEVATI</small><h1>L’ultimo <em>iceberg</em>${ctx.plus ? ' <span class="ib-plus">PLUS</span>' : ''}</h1><p>${ctx.plus ? 'Niente timer: ogni 5 secondi crolla un pilastro a caso. Resta l’ultimo in piedi!' : 'Resta sui pilastri di ghiaccio più a lungo di tutti: ogni 10 secondi crolla l’anello esterno!'}</p></div><div class="ib-clock"><small>PROSSIMO CROLLO</small><b id="ib-clock">10</b></div></header>
<div class="ib-layout"><div class="ib-world" id="ib-world">
<div class="ib-labels" id="ib-labels"></div>
<div class="ib-top"><div class="ib-chip"><b id="ib-alive">0/0</b><small>IN PIEDI</small></div><div class="ib-chip layer" id="ib-layer"><span>🧊</span><div><b id="ib-layer-t">Strato 1 di 7</b><div class="ib-meter"><i id="ib-meter"></i></div></div></div><div class="ib-chip time" id="ib-time-chip"><b id="ib-time">10</b><small id="ib-time-l">CROLLO</small></div></div>
<div class="ib-info" id="ib-info"></div>
<div class="ib-banner" id="ib-banner"></div>
<div class="ib-count" id="ib-count"></div>
<div class="ib-flash" id="ib-flash"></div>
<div class="ib-overlay" id="ib-overlay"></div>
<div class="ib-tour" id="ib-tour"></div>
<div class="ib-pad" id="ib-pad" role="application" aria-label="Joystick"><div class="ib-stick" id="ib-stick"></div></div>
<button class="ib-shove" id="ib-shove" type="button" aria-label="Spinta"><span class="ib-cd" id="ib-cd"></span><b>💥 SPINTA<small>SPAZIO</small></b></button>
<p class="ib-help">WASD / frecce per scivolare · SPAZIO per spingere</p>
<div class="ib-fallback" id="ib-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il dispositivo non supporta WebGL.</p></div></div>
</div><aside class="ib-side"><h2>Concorrenti</h2><p>Tutti sugli stessi pilastri: spingi gli avversari giù e resta in piedi per ultimo.</p><div id="ib-ranks"></div>
<div class="ib-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o frecce · scivola (su mobile il joystick)</span><span><kbd>SPAZIO</kbd> spinta: uno slancio che fa volare via chi colpisci (ricarica 2 s)</span><span>🧊 ${ctx.plus ? 'Ogni 5 s un pilastro a caso trema e crolla: niente timer' : 'Ogni 10 s l’anello esterno di pilastri trema, si crepa e precipita'}</span><span>💨 Raffiche laterali: muoviti controvento</span></div></aside></div></section>`;
  let world = ctx.app.querySelector('#ib-world');
  let v = view = { key, r, ctx, world, listeners: [], raf: 0, iv: 0, keys: new Set(), padX: 0, padY: 0, pending: [], lastTick: 0, lastMask: 0, gameKey: null, sending: false, lastSend: 0, runners: new Map(), seen: new Map(), lastFrame: 0, hudAt: 0, rankAt: 0, shake: 0, prev: null, prevTick: -1, bot: /icebot/.test(location.hash) };
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  bindPad({ pad: world.querySelector('#ib-pad'), stick: world.querySelector('#ib-stick'), on, tuning: { curve: 1.25 }, set: (x, y) => { v.padX = x; v.padY = y; capture(v) }, onDown: () => ctx.unlock?.() });
  on(window, 'keydown', e => {
    if (view !== v || !KEYS[e.code] || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    e.preventDefault(); if (e.code === 'Space') { if (!e.repeat) pressShove(v); return } v.keys.add(e.code); capture(v);
  });
  on(window, 'keyup', e => { if (KEYS[e.code]) { v.keys.delete(e.code); capture(v) } });
  on(window, 'blur', () => { v.keys.clear(); capture(v) });
  let sb = world.querySelector('#ib-shove');
  on(sb, 'pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); e.stopPropagation(); ctx.unlock?.(); sb.classList.add('held'); pressShove(v) }, { passive: false });
  const sUp = () => sb.classList.remove('held'); on(sb, 'pointerup', sUp); on(sb, 'pointercancel', sUp); on(sb, 'pointerleave', sUp);
  if (MOBILE) {
    const fit = () => requestAnimationFrame(() => { if (view !== v) return; let b = world.getBoundingClientRect(); if (Math.abs(b.top) > 4) window.scrollTo({ top: Math.max(0, scrollY + b.top - 5), behavior: 'instant' }) });
    fit(); on(window, 'orientationchange', () => setTimeout(fit, 350));
  }
  ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => { console.warn('L’ultimo iceberg 3D non disponibile', e); world.querySelector('#ib-fallback').style.display = 'grid' });
  let loop = ts => {
    if (view !== v) return;
    if (!world.isConnected) { iceDispose(); return }
    v.raf = requestAnimationFrame(loop);
    let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
    try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
  };
  v.raf = requestAnimationFrame(loop);
  // I comandi partono anche se la grafica va a pochi fotogrammi al secondo.
  v.iv = setInterval(() => { if (view !== v) return; try { capture(v); flush(v) } catch { } }, 60);
}

// ---------------------------------------------------------------------------------------------
// Comandi
// ---------------------------------------------------------------------------------------------
function racing(v) {
  let r = v.r, m = r.mini, now = v.ctx.now();
  return m.stage === 'icePlay' && now >= m.startsAt && now < m.deadline && r.order.includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu;
}
function maskNow(v) {
  if (v.bot && v.sim) { let me = v.sim.players.find(p => p.id === v.ctx.uid); if (me?.alive) { let ring = v.ctx.radius(v.sim.tick + 70), lim = Math.max(.2, ring * v.ctx.C.SIZE * 1.2), d = Math.hypot(me.x, me.y), w = v.ctx.wind(v.r.mini, v.sim.tick); let gx = -w.dir * (w.active ? 1.2 : .5), gy = 0; let riv = v.sim.players.find(q => q.alive && q !== me && Math.hypot(q.x - me.x, q.y - me.y) < 1.5); if (riv && !me.cooldown && !w.dir) return v.ctx.stickMask(riv.x - me.x, riv.y - me.y, true); if (d > lim * .5 || w.dir) return v.ctx.stickMask(gx - me.x, gy - me.y, false); return 0 } }
  let mask = 0; for (let k of v.keys) mask |= KEYS[k] || 0;
  let dash = v.ctx.now() < (v.shoveUntil || 0), Y = v.baseYaw || 0;
  let sx = mask ? (mask & 8 ? 1 : 0) - (mask & 4 ? 1 : 0) : v.padX, sy = mask ? (mask & 2 ? 1 : 0) - (mask & 1 ? 1 : 0) : v.padY;
  if (mask && !Y) return mask | (dash ? 16 : 0);
  if (mask) { let l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l }
  // Con la visuale ruotata (telefono in verticale) il joystick segue lo schermo, non la mappa.
  let wx = sx * Math.cos(Y) + sy * Math.sin(Y), wz = -sx * Math.sin(Y) + sy * Math.cos(Y);
  return v.ctx.stickMask(wx, wz, dash);
}
// La spinta tiene premuto il bit per qualche tick, così parte anche con un tocco brevissimo.
function pressShove(v) {
  if (!racing(v)) return;
  let me = v.sim?.players.find(p => p.id === v.ctx.uid);
  if (me && !me.alive) return;
  if (me && me.cooldown > 0) { showBanner(v, '⏳ Spinta in ricarica · ' + (me.cooldown * v.ctx.C.DT / 1000).toFixed(1).replace('.', ',') + ' s', 800, 'bad'); return }
  v.shoveUntil = v.ctx.now() + 170; capture(v);
}
function capture(v) {
  let m = v.r.mini, C = v.ctx.C, now = v.ctx.now();
  if (!racing(v)) return;
  if (v.gameKey !== m.iceKey) { v.gameKey = m.iceKey; let last = (m.iceInputs?.[v.ctx.uid] || []).at(-1); v.lastTick = last?.tick || 0; v.lastMask = last ? last.mask : 0; v.pending = [] }
  let mask = maskNow(v); if (mask === v.lastMask) return;
  let cur = Math.floor((now - m.startsAt) / C.DT);
  // Se il comando precedente non è ancora partito lo si aggiorna, così non si accumula ritardo.
  let last = v.pending.at(-1);
  if (last && !last.sent && !v.sending && last.tick >= cur + 1) { last.mask = mask; v.lastMask = mask; return }
  let tick = Math.max(cur + 1, v.lastTick + 1);
  if (tick > C.MS / C.DT || tick > cur + 8) return;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
}
async function flush(v) {
  let m = v.r.mini, C = v.ctx.C, now = v.ctx.now();
  if (m.stage !== 'icePlay' || v.sending || now - v.lastSend < 100 || now > m.deadline + C.GRACE) return;
  let ack = new Set((m.iceInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.act({ type: 'iceInput', key: m.iceKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('L’ultimo iceberg: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Scena 3D
// ---------------------------------------------------------------------------------------------
const rnd = (() => { let s = 98765; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 })();
function canvasTex(T, w, h, draw) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function iceTexture(T) {
  // Fianco del pilastro: azzurro chiaro in alto, blu profondo in basso, venature verticali e bollicine.
  return canvasTex(T, 128, 512, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9fbff'); gr.addColorStop(.12, '#a9e6fa'); gr.addColorStop(.55, '#4fb2dc'); gr.addColorStop(1, '#1d5f92'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { let x = rnd() * w; g.strokeStyle = rnd() < .5 ? 'rgba(255,255,255,.35)' : 'rgba(20,80,140,.22)'; g.lineWidth = 1 + rnd() * 3; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y * .02 + i) * 5, y); g.stroke() }
    for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,255,255,' + (.2 + rnd() * .4) + ')'; g.beginPath(); g.arc(rnd() * w, rnd() * h, .8 + rnd() * 2.2, 0, 7); g.fill() }
    g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 0, w, 10);
  });
}
function snowTexture(T) {
  return canvasTex(T, 256, 256, (g, w, h) => {
    g.fillStyle = '#f7fcff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = ['#e3f1fb', '#ffffff', '#d6e9f7', '#eef8ff'][i % 4]; g.globalAlpha = .4 + rnd() * .5; g.beginPath(); g.arc(rnd() * w, rnd() * h, .6 + rnd() * 2.4, 0, 7); g.fill() }
    g.globalAlpha = 1; for (let i = 0; i < 40; i++) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1, 0, 7); g.fill() }
  });
}
function crackTexture(T) {
  return canvasTex(T, 256, 256, (g, w) => {
    let c = w / 2; g.lineCap = 'round'; g.lineJoin = 'round';
    const branch = (x, y, a, len, wd) => { if (len < 8 || wd < .6) return; let nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo((x + nx) / 2 + (rnd() - .5) * 14, (y + ny) / 2 + (rnd() - .5) * 14); g.lineTo(nx, ny); g.stroke(); branch(nx, ny, a + (rnd() - .5) * 1.1, len * .7, wd * .7); if (rnd() < .55) branch(nx, ny, a + (rnd() < .5 ? -1 : 1) * (.5 + rnd() * .6), len * .55, wd * .6) };
    g.strokeStyle = 'rgba(120,40,10,.95)'; for (let i = 0; i < 6; i++) branch(c, c, i / 6 * Math.PI * 2 + rnd() * .5, 34 + rnd() * 20, 7);
    g.strokeStyle = 'rgba(255,170,90,.9)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) branch(c, c, i / 6 * Math.PI * 2 + rnd() * .5, 30 + rnd() * 16, 3);
  });
}
function flakeTexture(T) {
  return canvasTex(T, 64, 64, (g, w) => { let gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w) });
}

// Dettagli veri: abeti innevati Quaternius (CC0) sugli isolotti, neve e ghiaccio con rilievo, luce HDR del cielo.
function decorate(v, T) {
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    let scene = v.scene;
    X.useEnvironment(T, v.renderer, scene, 'sky', .3);
    for (let m of v.snowMats) X.retexture(T, scene, m.map, 'snow', { bump: 2.2, normalScale: .7 });
    return X.loadKit('./models/kit-snow.glb').then(kit => {
      if (view !== v) return;
      let specs = {}, nm = ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4', 'CommonTree_Snow_1'], props = ['Rock_Snow_1', 'Bush_Snow_1', 'Rock_Snow_3', 'TreeStump_Snow'];
      v.oldPines.pines.forEach(([x, y, z, s], i) => {
        (specs[nm[i % 4]] ||= []).push({ x, y: y - .35, z, s: s * 1.35, ry: i * 2.3 });
        (specs[props[i % 4]] ||= []).push({ x: x + Math.sin(i * 7) * 1.6, y: y - .3, z: z + Math.cos(i * 5) * 1.2, s: 1.3 + (i % 3) * .3, ry: i });
      });
      for (let m of v.oldPines.meshes) m.visible = false;
      let g = X.placeKit(T, kit, specs, { shadow: false }); scene.add(g);
    });
  }).catch(e => console.warn('Iceberg: dettagli 3D non caricati', e));
}

function build(v, T) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { v.world.querySelector('#ib-fallback').style.display = 'grid'; return }
  let ctx = v.ctx, C = ctx.C;
  v.T = T; v.renderer = renderer;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 1.75)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  v.world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#bfe2f7'); scene.fog = new T.Fog('#d9ecf7', 55, 240);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .4;
  v.camera = new T.PerspectiveCamera(40, 1, .1, 900);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };

  // Luci: sole invernale basso e cielo che rimbalza sulla neve.
  scene.add(new T.HemisphereLight('#eaf6ff', '#7f93b5', 1.35));
  let sun = v.sun = new T.DirectionalLight('#fff3dc', 2.5); sun.position.set(-18, 34, 22); sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = sun.shadow.camera; sc.left = -13; sc.right = 13; sc.top = 13; sc.bottom = -13; sc.near = 5; sc.far = 90; sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);

  // Cielo d'inverno con nuvole procedurali e sole basso.
  let sunDir = new T.Vector3(-18, 34, -60).normalize();
  v.sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
void main(){float y=vP.y;vec3 top=vec3(.22,.48,.86),mid=vec3(.6,.8,.96),hor=vec3(.93,.96,1.);vec3 c=mix(hor,mid,smoothstep(-.02,.2,y));c=mix(c,top,smoothstep(.18,.8,y));float sd=max(dot(vP,sun),0.);c+=vec3(1.,.86,.65)*pow(sd,8.)*.25+vec3(1.,.97,.9)*pow(sd,600.)*3.;
if(y>0.){vec2 uv=vP.xz/(y+.12)*1.1+vec2(time*.006,0.);float cl=smoothstep(.45,.8,fbm(uv));float sh=smoothstep(.5,.95,fbm(uv+vec2(.05,.03)));vec3 cc=mix(vec3(1.,.99,.97),vec3(.78,.84,.94),sh*.7);c=mix(c,cc,cl*.8*smoothstep(0.,.12,y));}
if(y<0.)c=mix(hor,vec3(.78,.88,.95),clamp(-y*5.,0.,1.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.sky.frustumCulled = false; v.sky.renderOrder = -10; scene.add(v.sky);

  // Mare gelido con lastre di ghiaccio alla deriva.
  v.water = new T.Mesh(new T.PlaneGeometry(900, 900, 1, 1), new T.ShaderMaterial({
    fog: false, uniforms: { time: { value: 0 }, fogC: { value: new T.Color('#d9ecf7') } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vW;uniform float time;uniform vec3 fogC;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
void main(){vec2 p=vW.xz;float w=fbm(p*.09+vec2(time*.03,time*.02));vec3 deep=vec3(.05,.27,.42),light=vec3(.22,.58,.7);vec3 c=mix(deep,light,w);
float rip=pow(max(0.,sin(p.x*.9+time*1.3+w*6.)*sin(p.y*.8-time*1.1)),14.);c+=vec3(.75,.92,1.)*rip*.35;
float fl=smoothstep(.6,.64,fbm(p*.045+vec2(time*.004,0.)+7.));c=mix(c,vec3(.9,.96,1.),fl*.92);float edge=smoothstep(.55,.6,fbm(p*.045+vec2(time*.004,0.)+7.))-fl;c=mix(c,vec3(.6,.85,.95),max(edge,0.)*.8);
float d=length(vW.xz-cameraPosition.xz);c=mix(c,pow(fogC,vec3(1.)),smoothstep(60.,260.,d));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`
  }));
  v.water.rotation.x = -Math.PI / 2; v.water.position.y = WATER_Y; scene.add(v.water);

  // Montagne innevate tutto intorno (low poly, cima bianca).
  let mtnGeo = [];
  for (let i = 0; i < 18; i++) {
    let a = i / 18 * Math.PI * 2 + rnd() * .2, d = 120 + rnd() * 80, hgt = 30 + rnd() * 45, rad = 26 + rnd() * 22;
    let g = new T.ConeGeometry(rad, hgt, 9, 5), pos = g.attributes.position, col = [];
    for (let k = 0; k < pos.count; k++) {
      let y = pos.getY(k), t = (y + hgt / 2) / hgt;
      if (t < .98) { pos.setX(k, pos.getX(k) * (1 + (rnd() - .5) * .22)); pos.setZ(k, pos.getZ(k) * (1 + (rnd() - .5) * .22)); pos.setY(k, y + (t > .02 ? (rnd() - .5) * hgt * .06 : 0)) }
      let snow = t > .5 - rnd() * .12, c = new T.Color(snow ? '#f4f9ff' : t > .25 ? '#8193ad' : '#62728d'); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g = g.toNonIndexed(); g.computeVertexNormals();
    g.translate(Math.cos(a) * d, WATER_Y + hgt / 2 - 3, Math.sin(a) * d); mtnGeo.push(g);
  }
  let mtnMat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95 });
  for (let g of mtnGeo) add(g, mtnMat, 0, 0, 0, scene, false).receiveShadow = false;

  // Isolotti innevati con abeti.
  let pineN = 0, pines = [];
  let islandMat = new T.MeshStandardMaterial({ color: '#f2f8ff', roughness: .9, map: snowTexture(T) });
  for (let i = 0; i < 9; i++) {
    let a = i / 9 * Math.PI * 2 + .3 + rnd() * .3, d = 38 + rnd() * 30, x = Math.cos(a) * d, z = Math.sin(a) * d - 6, s = 5 + rnd() * 6;
    let isl = add(new T.SphereGeometry(1, 20, 10), islandMat, x, WATER_Y, z, scene, false); isl.scale.set(s, 1.4 + rnd() * 1.2, s * (.7 + rnd() * .5));
    let n = 3 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) { let px = x + (rnd() - .5) * s * 1.1, pz = z + (rnd() - .5) * s * .7, ps = 1.2 + rnd() * 1.3; pines.push([px, WATER_Y + .8, pz, ps]); pineN++ }
  }
  let green = new T.InstancedMesh(new T.ConeGeometry(1, 1.7, 8), new T.MeshStandardMaterial({ color: '#2f6b55', roughness: .85, flatShading: true }), pineN * 3);
  let snowy = new T.InstancedMesh(new T.ConeGeometry(.62, .75, 8), new T.MeshStandardMaterial({ color: '#ffffff', roughness: .9, flatShading: true }), pineN * 3);
  let trunk = new T.InstancedMesh(new T.CylinderGeometry(.18, .22, 1, 6), new T.MeshStandardMaterial({ color: '#6b4a32', roughness: .9 }), pineN);
  let dm = new T.Object3D(), gi = 0;
  pines.forEach(([x, y, z, s], i) => {
    dm.position.set(x, y + .5 * s, z); dm.scale.setScalar(s); dm.rotation.set(0, 0, 0); dm.updateMatrix(); trunk.setMatrixAt(i, dm.matrix);
    for (let t = 0; t < 3; t++) { let k = 1 - t * .24, yy = y + (1.3 + t * 1.05) * s; dm.position.set(x, yy, z); dm.scale.setScalar(s * k); dm.updateMatrix(); green.setMatrixAt(gi, dm.matrix); dm.position.set(x, yy + .55 * s * k, z); dm.updateMatrix(); snowy.setMatrixAt(gi, dm.matrix); gi++ }
  });
  for (let o of [green, snowy, trunk]) { o.castShadow = false; scene.add(o) }
  v.oldPines = { pines, meshes: [green, snowy, trunk] };

  // Guglie di ghiaccio decorative intorno all'arena (mai davanti alla telecamera).
  let spireMat = new T.MeshStandardMaterial({ color: '#9fe2f6', roughness: .15, metalness: .05, emissive: '#2b86b4', emissiveIntensity: .35, transparent: true, opacity: .92 });
  let capMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .9 });
  for (let [x, z, top, w] of [[-26, -14, 5, 2], [-31, -2, 2, 1.6], [-18, -27, 8, 2.2], [-6, -33, 3, 1.6], [8, -31, 7, 2], [21, -25, 3.5, 1.7], [30, -10, 6, 2.1], [34, 3, 1, 1.4], [-35, 8, 0, 1.4], [39, -23, 10, 2.6], [-41, -21, 9, 2.4], [0, -45, 12, 3]]) {
    let h = top - WATER_Y + 1, s = add(new T.CylinderGeometry(w * .75, w, h, 6), spireMat, x, WATER_Y - 1 + h / 2, z, scene, false); s.rotation.y = rnd() * 3;
    let cap = add(new T.CylinderGeometry(w * .8, w * .78, .5, 6), capMat, x, top + .2, z, scene, false); cap.rotation.y = s.rotation.y;
    let tip = add(new T.ConeGeometry(w * .55, w * 1.8, 6), spireMat, x + w * .1, top + w * .9 + .3, z, scene, false); tip.rotation.y = s.rotation.y;
  }

  // Lastre di ghiaccio che galleggiano.
  v.floes = [];
  v.snowMats = [islandMat];
  let floeMat = new T.MeshStandardMaterial({ color: '#eef8ff', roughness: .6, map: snowTexture(T) });
  for (let i = 0; i < 26; i++) { let a = rnd() * Math.PI * 2, d = 12 + rnd() * 40, s = .8 + rnd() * 2.4; let f = add(new T.CylinderGeometry(s, s * 1.1, .5, 5 + Math.floor(rnd() * 3)), floeMat, Math.cos(a) * d, WATER_Y + .1, Math.sin(a) * d, scene, false); f.rotation.y = rnd() * 6; v.floes.push({ o: f, ph: rnd() * 6, sp: .2 + rnd() * .3 }) }

  // ---------------- Pilastri di ghiaccio (uno per casella) ----------------
  let tiles = ctx.tiles, N = tiles.length;
  let colGeo = new T.CylinderGeometry(.6, .5, PH, 6, 4); colGeo.translate(0, -PH / 2 - .14, 0);
  // Fianchi leggermente irregolari.
  { let pos = colGeo.attributes.position; for (let k = 0; k < pos.count; k++) { let y = pos.getY(k); if (y < -1 && y > -PH) { pos.setX(k, pos.getX(k) * (1 + Math.sin(y * 3.1 + k) * .05)); pos.setZ(k, pos.getZ(k) * (1 + Math.cos(y * 2.7 + k) * .05)) } } colGeo.computeVertexNormals() }
  let capGeo = new T.CylinderGeometry(.58, .63, .2, 6); capGeo.translate(0, -.1, 0);
  let crackGeo = new T.PlaneGeometry(1.15, 1.15); crackGeo.rotateX(-Math.PI / 2); crackGeo.translate(0, .006, 0);
  let colMat = new T.MeshStandardMaterial({ map: iceTexture(T), roughness: .22, metalness: .05, emissive: '#2a83b8', emissiveIntensity: .22 });
  let capMat2 = new T.MeshStandardMaterial({ map: snowTexture(T), roughness: .85 }); v.snowMats.push(floeMat, capMat2);
  let crackMat = new T.MeshBasicMaterial({ map: crackTexture(T), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
  v.cols = new T.InstancedMesh(colGeo, colMat, N); v.caps = new T.InstancedMesh(capGeo, capMat2, N); v.cracks = new T.InstancedMesh(crackGeo, crackMat, N);
  for (let o of [v.cols, v.caps]) { o.castShadow = true; o.receiveShadow = true; o.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(o) }
  v.cracks.instanceMatrix.setUsage(T.DynamicDrawUsage); v.cracks.renderOrder = 2; scene.add(v.cracks);
  v.tileInfo = tiles.map((t, i) => ({ t, rot: Math.floor(rnd() * 6) * Math.PI / 3, tint: .94 + rnd() * .06, sx: (rnd() - .5) * 2, sz: (rnd() - .5) * 2, puff: false }));
  let col = new T.Color();
  v.tileInfo.forEach((ti, i) => { v.caps.setColorAt(i, col.setScalar(ti.tint)); v.cols.setColorAt(i, col.setScalar(1)) });
  v.cracks.setColorAt?.(0, col.setScalar(1));
  // Plus: i buchi lasciati dai pilastri crollati si vedono bene (acqua scura dentro il buco).
  if (ctx.plus) { let hg = new T.CylinderGeometry(.6, .6, .05, 6); v.holes = new T.InstancedMesh(hg, new T.MeshBasicMaterial({ color: '#0b3a5c', toneMapped: false }), N); v.holes.instanceMatrix.setUsage(T.DynamicDrawUsage); let z0 = new T.Object3D(); z0.scale.setScalar(0); z0.updateMatrix(); for (let i = 0; i < N; i++) v.holes.setMatrixAt(i, z0.matrix); scene.add(v.holes) }

  // Particelle (schegge, neve, schizzi) e coriandoli per il vincitore.
  v.pfx = { mesh: new T.InstancedMesh(new T.OctahedronGeometry(.1, 0), new T.MeshBasicMaterial({ toneMapped: false }), 320), list: [] };
  v.pfx.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); v.pfx.mesh.count = 0; v.pfx.mesh.frustumCulled = false; scene.add(v.pfx.mesh);
  v.dm = dm; v.col = col;

  // Neve che cade sempre.
  let flakes = MOBILE ? 700 : 1400, fp = new Float32Array(flakes * 3);
  for (let i = 0; i < flakes; i++) { fp[i * 3] = (rnd() - .5) * 60; fp[i * 3 + 1] = WATER_Y + rnd() * 34; fp[i * 3 + 2] = (rnd() - .5) * 50 }
  let fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fp, 3));
  v.snow = new T.Points(fg, new T.PointsMaterial({ size: .26, map: flakeTexture(T), transparent: true, depthWrite: false, opacity: .95, color: '#ffffff' }));
  v.snow.frustumCulled = false; scene.add(v.snow);
  v.flakeSpeed = Float32Array.from({ length: flakes }, () => .9 + rnd() * 1.4);

  // Linee del vento (si vedono durante le raffiche).
  v.windN = 60; v.windLines = new T.InstancedMesh(new T.PlaneGeometry(3.2, .05), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide }), v.windN);
  v.windLines.frustumCulled = false; scene.add(v.windLines);
  v.windPos = Array.from({ length: v.windN }, () => [(rnd() - .5) * 46, rnd() * 7 - 1, (rnd() - .5) * 26, .6 + rnd() * .8]);

  v.tmp = new T.Vector3(); v.tmp2 = new T.Vector3(); v.shift = new T.Matrix4(); v.look = new T.Vector3(0, .5, 0);
  v.size = { w: 0, h: 0 }; v.camR = null;
  for (let id of v.r.order) v.runners.set(id, makeRunner(v, id));
  v.ready = true;
  decorate(v, T);
}

// Personaggio in stile Tronchi Rotanti (con berretto e sciarpa) + ritratto PNG sopra la testa.
function makeRunner(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(), rig = new T.Group(); g.add(rig); g.scale.setScalar(CS);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42, metalness: .05 }), dmat = new T.MeshStandardMaterial({ color: dark, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' }), wool = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .95 });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  part(new T.CapsuleGeometry(.34, .46, 6, 14), cm, 0, 1.02, 0);
  let belly = part(new T.SphereGeometry(.27, 14, 10), lm, 0, .95, -.14); belly.scale.set(1, 1.15, .7);
  part(new T.CylinderGeometry(.36, .36, .1, 16), dmat, 0, .76, 0);
  let scarf = part(new T.TorusGeometry(.27, .09, 8, 20), lm, 0, 1.38, 0); scarf.rotation.x = Math.PI / 2;
  let tail = part(new T.BoxGeometry(.14, .34, .06), lm, .14, 1.2, -.27); tail.rotation.z = .2;
  let head = new T.Group(); head.position.set(0, 1.66, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .04, 0, head);
  let band = part(new T.CylinderGeometry(.37, .37, .1, 20), wool, 0, .06, 0, head);
  let pom = part(new T.SphereGeometry(.12, 12, 10), wool, 0, .42, 0, head);
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.06, 10, 8), black, s * .12, -.04, -.3, head); part(new T.SphereGeometry(.022, 6, 6), white, s * .12 + .02, -.01, -.355, head); let ch = part(new T.SphereGeometry(.05, 8, 6), new T.MeshBasicMaterial({ color: '#ff9b9b', transparent: true, opacity: .7 }), s * .21, -.13, -.25, head); ch.scale.z = .4 }
  let mouth = part(new T.TorusGeometry(.06, .015, 6, 12, Math.PI), black, 0, -.15, -.31, head); mouth.rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.1, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .14, end.parameters?.depth ? -.06 : 0, piv); return piv };
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.12, 10, 8), dmat), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.12, 10, 8), dmat);
  let legL = limb(-.17, .72, .32, dmat, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dmat, new T.BoxGeometry(.22, .14, .34), lm);
  let stars = new T.Group(); stars.position.y = 2.25; rig.add(stars);
  for (let i = 0; i < 3; i++) { let st = new T.Mesh(new T.OctahedronGeometry(.12, 0), new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false })); st.position.set(Math.cos(i * 2.1) * .45, 0, Math.sin(i * 2.1) * .45); stars.add(st) }
  stars.visible = false;
  let gust = new T.Mesh(new T.ConeGeometry(.55, 1.8, 16, 1, true), new T.MeshBasicMaterial({ color: '#ffd9a8', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
  gust.rotation.x = -Math.PI / 2; gust.position.set(0, 1, .95); g.add(gust);
  let ring = new T.Mesh(new T.RingGeometry(.5, .64, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
  wearOutfit(T, { g, head }, outfitOf(v.r, id), { hide: [cap, band, pom] });
  v.scene.add(g);
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'ib-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', v.ctx.color(id));
  let pic = document.createElement('div'); pic.className = 'ib-pic'; pic.textContent = ch?.icon || '⛄';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'ib-label'; label.textContent = v.r.players[id]?.name || 'Concorrente';
  tagEl.append(pic, label); v.world.querySelector('#ib-labels').append(tagEl);
  return { g, rig, head, armL, armR, legL, legR, ring, stars, gust, tagEl, yaw: 0, phase: Math.random() * 6, x: 0, y: 0, z: 0, init: false, pop: 0, cls: '' };
}

function burst(v, x, y, z, n, color, speed, up, life = .9, size = 1) {
  let L = v.pfx?.list; if (!L) return;
  for (let i = 0; i < n && L.length < 320; i++) { let a = Math.random() * 6.283, s = speed * (.35 + Math.random() * .65); L.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (.4 + Math.random()), vz: Math.sin(a) * s, life: life * (.7 + Math.random() * .5), max: life * 1.2, color, size: size * (.6 + Math.random() * .8) }) }
}
function updateParticles(v, dt) {
  let { mesh, list } = v.pfx, dm = v.dm, n = 0;
  for (let i = list.length - 1; i >= 0; i--) { let p = list[i]; p.life -= dt; if (p.life <= 0) { list.splice(i, 1); continue } p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97 }
  for (let p of list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.rotation.set(p.life * 5, p.life * 3, 0); dm.updateMatrix(); mesh.setMatrixAt(n, dm.matrix); mesh.setColorAt(n, v.col.set(p.color)); n++ }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Telecamera: guarda l'isola sempre dallo stesso lato (così i comandi restano intuitivi)
// e si avvicina man mano che i pilastri crollano, lasciando libero lo spazio del joystick.
// ---------------------------------------------------------------------------------------------
function fitCamera(v, w, h, R) {
  let T = v.T, cam = v.camera, aspect = w / h, portrait = aspect < .85, landscapePhone = h < 560 && aspect > 1.2, S = v.ctx.C.SIZE;
  cam.aspect = aspect; cam.fov = portrait ? 46 : 38;
  let elev = v.camElev = portrait ? 1.08 : landscapePhone ? .8 : .98;
  let wb = v.world.getBoundingClientRect(), top = v.world.querySelector('.ib-top').getBoundingClientRect(), pad = v.world.querySelector('#ib-pad'), pb = pad.offsetParent ? pad.getBoundingClientRect() : null;
  let sbEl = v.world.querySelector('#ib-shove'), sbb = sbEl.offsetParent ? sbEl.getBoundingClientRect() : null;
  let topPx = top.bottom - wb.top + (landscapePhone ? 8 : portrait ? 30 : 40), botPx = 12, leftPx = portrait ? 4 : 12, rightPx = portrait ? 4 : 12;
  if (pb) { if (landscapePhone) { leftPx = pb.right - wb.left + 6; rightPx = sbb ? wb.right - sbb.left + 6 : leftPx } else botPx = Math.max(wb.bottom - pb.top, sbb ? wb.bottom - sbb.top : 0) + 6 }
  // In verticale l'isola si guarda ruotata di 30°: così l'esagono è più stretto e appare più grande.
  v.baseYaw = portrait ? Math.PI / 6 : 0;
  let region = { x0: -1 + 2 * leftPx / w, x1: 1 - 2 * rightPx / w, y0: -1 + 2 * botPx / h, y1: 1 - 2 * topPx / h };
  let rad = Math.sqrt(3) * S * R + S * 1.35, pts = [];
  for (let k = 0; k < 6; k++) { let a = k * Math.PI / 3 + v.baseYaw; pts.push([Math.cos(a) * rad, 0, Math.sin(a) * rad], [Math.cos(a) * rad * .92, 2.4, Math.sin(a) * rad * .92]) }
  let dir = v.tmp2.set(0, Math.sin(elev), Math.cos(elev)), look = v.look.set(0, .4, 0), p = v.tmp;
  const box = d => { cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); let b = [9, 9, -9, -9]; for (let q of pts) { p.set(q[0], q[1], q[2]).project(cam); b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.y); b[2] = Math.max(b[2], p.x); b[3] = Math.max(b[3], p.y) } return b };
  let lo = 4, hi = 260;
  for (let k = 0; k < 26; k++) { let mid = (lo + hi) / 2, b = box(mid); if (b[2] - b[0] <= region.x1 - region.x0 && b[3] - b[1] <= region.y1 - region.y0) hi = mid; else lo = mid }
  let b = box(hi), dx = (region.x0 + region.x1) / 2 - (b[0] + b[2]) / 2, dy = (region.y0 + region.y1) / 2 - (b[1] + b[3]) / 2;
  v.camDist = hi; v.camShift = [dx, dy];
}
function placeCamera(v, yaw, extra, lift) {
  let cam = v.camera, d = v.camDist * extra, elev = v.camElev + lift;
  cam.position.set(Math.sin(yaw) * Math.cos(elev) * d, .4 + Math.sin(elev) * d, Math.cos(yaw) * Math.cos(elev) * d);
  if (v.shake > 0) cam.position.add(v.tmp.set((Math.random() - .5) * v.shake, (Math.random() - .5) * v.shake * .6, 0));
  cam.lookAt(v.look); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  cam.projectionMatrix.premultiply(v.shift.makeTranslation(v.camShift[0], v.camShift[1], 0)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, C = ctx.C, now = ctx.now();
  let ready = m.stage === 'ready', playing = m.stage === 'icePlay', recap = m.stage === 'iceRecap';
  if (!ready && !playing && !recap) return;
  let isRacer = r.order.includes(ctx.uid) && !r.players[ctx.uid]?.cpu;
  let s = ready ? (v.preview || (v.preview = ctx.initial(r))) : ctx.sim(r, Math.min(now, m.deadline), playing && isRacer ? ctx.uid : '', playing && isRacer ? v.pending : []);
  v.sim = s;
  let tfLive = ready ? 0 : clamp((Math.min(now, m.deadline) - m.startsAt) / C.DT, 0, C.MS / C.DT), tf = s.end ? Math.max(s.end, tfLive) : Math.min(tfLive, s.tick + 1);
  let alpha = s.end ? 1 : clamp(tfLive - s.tick, 0, 1);
  // Posizioni del tick precedente per interpolare in modo fluido tra un passo e l'altro.
  if (s.tick !== v.prevTick) { v.prev = v.cur || null; v.cur = new Map(s.players.map(p => [p.id, [p.x, p.y]])); v.prevTick = s.tick }
  else v.cur = new Map(s.players.map(p => [p.id, [p.x, p.y]]));
  let me = s.players.find(p => p.id === ctx.uid), ring = ctx.radius(s.tick), wind = playing && !s.end && now >= m.startsAt ? ctx.wind(m, s.tick) : { dir: 0 };
  // Versione Plus: un pilastro a caso ogni PL.every tick (PL.gone[i] = tick del crollo del pilastro i).
  let PL = ctx.plus, nextGone = PL ? (Math.floor(s.tick / PL.every) + 1) * PL.every : 0;
  let until = PL ? nextGone - s.tick : BREAK - s.tick % BREAK, warning = PL ? playing && !s.end && s.tick > 0 && until <= PL.warn : playing && !s.end && ring > 0 && s.tick > 0 && until <= WARN;
  let ringKey = PL ? -Math.floor(s.tick / PL.every) : ring; if (PL) st_plus(v, s, PL, nextGone, until, warning, me);
  // Suoni.
  if (playing && me && now >= m.startsAt) {
    ctx.sfxWatch?.('ice', v.key, { ring: ctx.plus ? -Math.floor(s.tick / ctx.plus.every) : ring, alive: me.alive }, (a, b) => { if (a.alive && !b.alive) ctx.sfx?.('splash'); else if (b.ring !== a.ring) ctx.sfx?.('ice') });
    ctx.sfxWatch?.('ice-wind', v.key, { warning: !!wind.warning, active: !!wind.active, crack: warning }, (a, b) => { if (!a.warning && b.warning) ctx.sfx?.('warning', 300); else if (!a.active && b.active) ctx.sfx?.('dash', 300); else if (!a.crack && b.crack) ctx.sfx?.('warning', 300) });
  }
  hud(v, s, now, { ready, playing, recap, ring, until, warning, wind, me, isRacer, plusMine: v.plusMine });
  if (!v.ready) return;
  let T = v.T, wt = performance.now() / 1000, w = v.world.clientWidth, h = v.world.clientHeight;

  // Pilastri: tremano quando compaiono le crepe, poi precipitano nel mare.
  let dm = v.dm, col = v.col, RING = C.RING;
  for (let i = 0; i < v.tileInfo.length; i++) {
    let ti = v.tileInfo[i], t = ti.t, x = t.x, z = t.y, y = 0, rx = 0, rz = 0, visible = true, crack = 0;
    let breakTick = PL ? PL.gone[i] : (RING - t.ring + 1) * BREAK, age = ready ? -1 : tf - breakTick;
    if (age >= 0) {
      let ta = age * C.DT / 1000; if (ta > 3.2) visible = false;
      let out = Math.hypot(x, z) || 1, ox = x / out, oz = z / out;
      y = -(1.2 * ta + 9 * ta * ta); x += ox * ta * ta * .8; z += oz * ta * ta * .8;
      let tilt = Math.min(1.1, ta * ta * .9 + ta * .2); rx = oz * tilt + ti.sz * ta * .1; rz = -ox * tilt + ti.sx * ta * .1;
    } else {
      if (warning && (PL ? breakTick === nextGone : t.ring === ring)) { let k = 1 - until / (PL ? PL.warn : WARN); crack = Math.min(1, k * 1.6 + .25); let a = .012 + k * .05; x += Math.sin(wt * 37 + i) * a; z += Math.cos(wt * 31 + i * 2) * a; y = Math.sin(wt * 23 + i) * a * .6 }
    }
    if (v.holes) { let on = age >= 0 && age * C.DT > 450; dm.position.set(t.x, -.75, t.y); dm.rotation.set(0, ti.rot, 0); dm.scale.setScalar(on ? 1 : 0); dm.updateMatrix(); v.holes.setMatrixAt(i, dm.matrix) }
    dm.position.set(x, y, z); dm.rotation.set(rx, ti.rot, rz); dm.scale.setScalar(visible ? 1 : 0); dm.updateMatrix();
    v.cols.setMatrixAt(i, dm.matrix); v.caps.setMatrixAt(i, dm.matrix);
    if (crack > 0 && visible) { dm.scale.set(crack, 1, crack) } else dm.scale.setScalar(0);
    dm.updateMatrix(); v.cracks.setMatrixAt(i, dm.matrix);
    let flash = crack > 0 && until < 24 && Math.floor(wt * 8) % 2 === 0;
    v.caps.setColorAt(i, crack > 0 ? col.setRGB(1, lerp(.97, .86, crack) - (flash ? .06 : 0), lerp(.95, .78, crack) - (flash ? .08 : 0)) : col.setScalar(ti.tint));
  }
  v.cols.instanceMatrix.needsUpdate = v.caps.instanceMatrix.needsUpdate = v.cracks.instanceMatrix.needsUpdate = true; if (v.holes) v.holes.instanceMatrix.needsUpdate = true; if (v.caps.instanceColor) v.caps.instanceColor.needsUpdate = true;
  // Esplosione di neve e scossa quando crolla un anello.
  if (v.lastRing !== undefined && ringKey < v.lastRing && !ready) { v.shake = PL ? .18 : .35; v.tileInfo.forEach((ti, i) => { if (PL ? PL.gone[i] === -ringKey * PL.every : ti.t.ring === v.lastRing) burst(v, ti.t.x, .3, ti.t.y, PL ? 14 : 2, '#dff6ff', 2.8, 2.4, .8, 1.3) }) }
  v.lastRing = ringKey;

  // Spinte: scia allo scatto, impatto con stelline, scritta e scossa quando qualcuno viene colpito.
  if (!ready) for (let p of s.players) {
    let sn = v.seen.get(p.id), k = v.runners.get(p.id); if (!sn || !k) continue;
    if (p.alive && p.dash > (sn.dash || 0) + 2) { burst(v, k.x, .4, k.z, 8, '#eafcff', 2.2, 1.6, .5); if (p.id === ctx.uid) ctx.sfx?.('dash', 120) }
    if (p.pushes > (sn.pushes || 0)) {
      let victim = s.players.filter(q => q !== p && q.stun > (v.seen.get(q.id)?.stun || 0)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], kv = victim && v.runners.get(victim.id);
      let ix = kv ? (k.x + kv.x) / 2 : k.x, iz = kv ? (k.z + kv.z) / 2 : k.z;
      burst(v, ix, 1.1, iz, 16, '#fff3a0', 4.5, 3.2, .7, 1.2); burst(v, ix, 1.1, iz, 10, '#ff9a4a', 3.5, 2.6, .6, 1); burst(v, ix, .3, iz, 8, '#ffffff', 3, 1.5, .5);
      let pv = v.tmp.set(ix, 1.6, iz).project(v.camera), el = document.createElement('div'); el.className = 'ib-pow'; el.textContent = ['💥 PAF!', '💥 BAM!', '💥 SBAM!', '💥 PUF!'][(p.pushes + p.i) % 4];
      el.style.left = (pv.x * .5 + .5) * w + 'px'; el.style.top = (-pv.y * .5 + .5) * h + 'px'; v.world.append(el); setTimeout(() => el.remove(), 950);
      let an = r.players[p.id]?.name || 'Qualcuno', vn = victim ? r.players[victim.id]?.name || 'qualcuno' : 'qualcuno';
      if (p.id === ctx.uid) { v.shake = Math.max(v.shake, .25); showBanner(v, '💥 Hai spinto ' + vn + '!', 1100, 'good'); ctx.sfx?.('bump', 100) }
      else if (victim?.id === ctx.uid) { v.shake = .6; showBanner(v, '😵 ' + an + ' ti ha spinto!', 1300, 'bad'); ctx.sfx?.('bump', 100); let fl = v.world.querySelector('#ib-flash'); fl.classList.add('on'); setTimeout(() => fl.classList.remove('on'), 120) }
      else ctx.sfx?.('bump', 160);
    }
  }

  // Concorrenti.
  let S = C.SIZE;
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) continue;
    let prev = v.prev?.get(p.id), tx = prev && p.alive ? lerp(prev[0], p.x, alpha) : p.x, tz = prev && p.alive ? lerp(prev[1], p.y, alpha) : p.y, ty = 0;
    let fallAge = !p.alive ? Math.max(0, (tf - p.outAt) * C.DT / 1000) : 0, gone = false;
    if (!p.alive) { ty = -(2 * fallAge + 8 * fallAge * fallAge); tx = p.x + p.vx * fallAge * .45; tz = p.y + p.vy * fallAge * .45; if (ty < WATER_Y) gone = true }
    if (!k.init || Math.abs(tx - k.x) + Math.abs(tz - k.z) > 3 || !p.alive) { k.x = tx; k.y = ty; k.z = tz; k.init = true }
    else { let q = 1 - Math.exp(-dt * (p.id === ctx.uid ? 30 : 16)); k.x += (tx - k.x) * q; k.z += (tz - k.z) * q; k.y = ty }
    k.g.visible = !gone; k.g.position.set(k.x, k.y, k.z);
    let seen = v.seen.get(p.id);
    if (seen && seen.alive && !p.alive && !ready) { burst(v, k.x, .3, k.z, 10, '#ffffff', 2.4, 2.5, .6); if (p.id === ctx.uid) { v.shake = .5; showBanner(v, '💦 Sei caduto in mare!', 2200, 'bad') } else showBanner(v, '💦 ' + (r.players[p.id]?.name || 'Qualcuno') + ' è caduto!', 1300, '') }
    if (gone && seen && !seen.splashed) burst(v, k.x, WATER_Y + .2, k.z, 26, '#e9fbff', 4, 6, 1, 1.3);
    v.seen.set(p.id, { alive: p.alive, splashed: !p.alive && (gone || !!seen?.splashed), pushes: p.pushes, dash: p.dash, stun: p.stun });
    // Animazione: scivolata sul ghiaccio, braccia in equilibrio, controvento.
    let hv = Math.hypot(p.vx, p.vy), input = p.alive && (p.mask || p.cpu) && hv > .3;
    if (hv > .25) k.yaw += angDiff(Math.atan2(-p.faceX, -p.faceY), k.yaw) * (1 - Math.exp(-dt * 10));
    k.g.rotation.y = k.yaw; k.rig.rotation.set(0, 0, 0); k.rig.position.y = 0;
    k.phase += dt * (2 + hv * 1.8);
    let sw = Math.sin(k.phase) * Math.min(1, hv / 4) * .75, aL = -sw * .7, aR = sw * .7, lL = sw, lR = -sw, azL = -.15, azR = .15;
    if (hv > 1.2) { azL = -.9 - Math.sin(wt * 7 + p.i) * .15; azR = .9 + Math.sin(wt * 7 + p.i) * .15; k.rig.rotation.x = -Math.min(.28, hv * .05) }
    if (!input && hv > .8) { lL = -.15; lR = .15; aL = aR = -.4; azL = -1.2; azR = 1.2 }
    if (wind.active && p.alive) { k.rig.rotation.z = -wind.dir * .18 * (wind.strength || 1); azL -= .3; azR += .3 }
    let dashing = p.alive && p.dash > 0, dazed = p.alive && p.stun > 0;
    if (dashing) { k.rig.rotation.x = -.5; aL = aR = -1.7; azL = -.25; azR = .25; lL = .7; lR = -.5; if (Math.random() < .8) burst(v, k.x + (Math.random() - .5) * .5, .25 + Math.random() * .8, k.z + (Math.random() - .5) * .5, 1, Math.random() < .5 ? '#ffffff' : '#ffd2a0', .6, .6, .35, .9) }
    k.gust.material.opacity += ((dashing ? .5 : 0) - k.gust.material.opacity) * Math.min(1, dt * 14); k.gust.visible = k.gust.material.opacity > .02;
    if (dazed) { k.rig.rotation.z = Math.sin(wt * 14) * .3; k.rig.rotation.y = Math.sin(wt * 9) * .5; aL = -1; aR = -1.4 }
    k.stars.visible = dazed; k.stars.rotation.y = wt * 7;
    if (!p.alive) { aL = -2.6 + Math.sin(wt * 20) * .5; aR = -2.6 - Math.sin(wt * 20) * .5; lL = Math.sin(wt * 18) * .8; lR = -lL; k.rig.rotation.set(fallAge * 2.2, fallAge * 3, Math.sin(wt * 9) * .3) }
    if (recap && p.alive && s.winner === p.id) { k.rig.position.y = Math.abs(Math.sin(wt * 5)) * .5; aL = aR = -2.9 + Math.sin(wt * 10) * .2; azL = -.3; azR = .3; if (Math.random() < .15) burst(v, k.x, 2.6, k.z, 2, ['#ffd34a', '#ff6fa8', '#6fe3ff', '#9dff7a'][Math.floor(Math.random() * 4)], 2.5, 4, 1.2) }
    k.armL.rotation.set(aL, 0, azL); k.armR.rotation.set(aR, 0, azR); k.legL.rotation.x = lL; k.legR.rotation.x = lR;
    k.pop = Math.min(1, k.pop + dt * 2.5); let sc = k.pop < 1 ? .4 + .6 * (1 - Math.pow(1 - k.pop, 3)) + Math.sin(k.pop * 9) * .08 * (1 - k.pop) : 1; k.g.scale.setScalar(CS * sc);
    k.ring.visible = p.alive; k.ring.material.opacity = p.id === ctx.uid ? .95 : .7;
  }

  // Neve, vento, mare, lastre.
  let pos = v.snow.geometry.attributes.position, arr = pos.array, wx = wind.dir ? wind.dir * (wind.active ? 11 * (wind.strength || 1) : 2.5) : 0;
  for (let i = 0; i < v.flakeSpeed.length; i++) { let j = i * 3; arr[j + 1] -= v.flakeSpeed[i] * dt * 1.6; arr[j] += (wx + Math.sin(wt * .7 + i) * .35) * dt; arr[j + 2] += Math.cos(wt * .5 + i * .3) * .2 * dt; if (arr[j + 1] < WATER_Y) arr[j + 1] += 34; if (arr[j] > 30) arr[j] -= 60; if (arr[j] < -30) arr[j] += 60 }
  pos.needsUpdate = true;
  let wop = wind.active ? .5 * (wind.strength || 1) : 0; v.windLines.material.opacity += (wop - v.windLines.material.opacity) * Math.min(1, dt * 5);
  if (v.windLines.material.opacity > .01) { let d = wind.dir || v.lastWindDir || 1; v.lastWindDir = d; v.windPos.forEach((q, i) => { q[0] += d * 26 * q[3] * dt; if (q[0] > 24) q[0] -= 48; if (q[0] < -24) q[0] += 48; dm.position.set(q[0], q[1] + Math.sin(wt * 3 + i) * .15, q[2]); dm.rotation.set(0, 0, 0); dm.scale.set(q[3], 1, 1); dm.updateMatrix(); v.windLines.setMatrixAt(i, dm.matrix) }); v.windLines.instanceMatrix.needsUpdate = true }
  v.windLines.visible = v.windLines.material.opacity > .01;
  v.water.material.uniforms.time.value = wt; v.sky.material.uniforms.time.value = wt;
  for (let f of v.floes) { f.o.position.y = WATER_Y + .1 + Math.sin(wt * f.sp + f.ph) * .12; f.o.rotation.z = Math.sin(wt * f.sp * 1.3 + f.ph) * .04 }
  updateParticles(v, dt);

  // Telecamera.
  let targetR = ready ? C.RING : Math.max(ring, 0);
  v.camR = v.camR === null ? targetR : v.camR + (targetR - v.camR) * Math.min(1, dt * 1.6);
  if (w !== v.size.w || h !== v.size.h) { v.size = { w, h }; v.renderer.setSize(w, h, false) }
  fitCamera(v, w, h, Math.max(1.2, v.camR));
  let yaw = 0, extra = 1, lift = 0;
  if (ready) { let el = now - (m.iceTourAt || 0), k = clamp((el - 600) / (C.TOUR - 2400), 0, 1), e = k * k * (3 - 2 * k); yaw = (1 - e) * Math.PI * 1.25; extra = 1 + (1 - e) * .5; lift = (1 - e) * .2 }
  v.shake = Math.max(0, v.shake - dt);
  placeCamera(v, yaw + v.baseYaw, extra, lift);
  v.sun.target.position.set(0, 0, 0);

  // Etichette con ritratto e nome.
  let cam = v.camera, vec = v.tmp;
  for (let p of s.players) {
    let k = v.runners.get(p.id); if (!k) continue;
    vec.set(k.x, k.y + 2.25 * CS * (k.g.scale.x / CS), k.z).project(cam);
    let vis = k.g.visible && vec.z < 1 && Math.abs(vec.x) < 1.2 && Math.abs(vec.y) < 1.2 && (p.alive || k.y > -4);
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) { k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * w}px,${(-vec.y * .5 + .5) * h}px) translate(-50%,-100%)`; k.tagEl.style.zIndex = String(500 + Math.round(k.z * 10)); let cls = p.alive ? '' : 'out'; if (k.cls !== cls) { k.cls = cls; k.tagEl.classList.toggle('out', !p.alive) } }
  }
  v.renderer.render(v.scene, cam);
}

// Versione Plus: ricorda se il pilastro sotto di te è quello che sta per crollare.
function st_plus(v, s, PL, nextGone, until, warning, me) {
  v.plusMine = !!(warning && me?.alive && PL.gone[PL.tileAt(me.x, me.y)] === nextGone);
}
function showBanner(v, text, ms, kind) {
  let el = v.world.querySelector('#ib-banner'); if (!el) return;
  el.textContent = text; el.className = 'ib-banner ' + (kind || ''); el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (el.isConnected) el.style.display = 'none' }, ms);
}
function avatarHTML(v, id) {
  let c = v.ctx.roster[v.r.players[id]?.char] || {};
  return `<span class="ib-av" style="--ink:${v.ctx.color(id)}">${c.img ? `<img src="${esc(c.img)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('${esc(c.icon || '⛄')}'))">` : esc(c.icon || '⛄')}</span>`;
}

function hud(v, s, now, st) {
  let r = v.r, ctx = v.ctx, m = r.mini, C = ctx.C, q = sel => v.world.querySelector(sel);
  if (now - v.hudAt > 90) {
    v.hudAt = now;
    let { ready, playing, recap, ring, until, warning, wind, me, isRacer } = st;
    let PL = ctx.plus, alive = s.players.filter(p => p.alive).length, remaining = PL ? (ready ? 5 : Math.ceil(until / 20)) : ready ? 10 : ring ? Math.ceil(until / 20) : Math.max(0, Math.ceil((C.MS / C.DT - s.tick) / 20));
    if (s.end) remaining = 0;
    q('#ib-alive').textContent = alive + '/' + s.players.length;
    q('#ib-time').textContent = remaining; q('#ib-time-l').textContent = PL || ring || ready ? 'CROLLO' : 'FINE';
    q('#ib-time-chip').classList.toggle('hurry', warning || (!PL && !ring && !ready && !s.end));
    let clock = v.world.closest('.ib-wrap')?.querySelector('#ib-clock'); if (clock) clock.textContent = remaining;
    let layer = C.RING + 1 - ring;
    q('#ib-layer-t').textContent = ready ? 'Isola di ' + ctx.tiles.length + ' pilastri' : s.end ? 'Sfida conclusa' : PL ? 'Pilastri rimasti ' + PL.gone.filter(g => g > s.tick).length + ' di ' + ctx.tiles.length : ring ? 'Strato ' + layer + ' di ' + (C.RING + 1) + ' · ' + ctx.tiles.filter(t => t.ring <= ring).length + ' pilastri' : 'Ultimo pilastro · spareggio';
    q('#ib-meter').style.width = (ready ? 100 : s.end ? 0 : PL ? until / PL.every * 100 : ring ? until / BREAK * 100 : (1 - (s.tick % BREAK) / BREAK) * 100) + '%';
    q('#ib-layer').classList.toggle('warn', warning);
    let sb = q('#ib-shove'), cd = me?.alive ? clamp(me.cooldown / SHOVE_CD, 0, 1) : 0;
    sb.style.setProperty('--cd', cd * 100 + '%'); sb.classList.toggle('cool', cd > 0); sb.classList.toggle('ready', cd <= 0 && playing && now >= m.startsAt && !s.end);
    v.world.classList.toggle('watching', !isRacer || !me?.alive || !playing);
    // Messaggio informativo sotto i contatori.
    let info = q('#ib-info'), text = '', kind = '';
    if (playing && now >= m.startsAt && !s.end) {
      if (wind.dir) { text = (wind.warning ? '⚠ Raffica in arrivo ' : '💨 Raffica di vento ') + (wind.dir < 0 ? '← · vai verso destra →' : '→ · vai verso sinistra ←'); kind = 'wind' }
      else if (warning && PL) { let mine = me?.alive && st.plusMine; text = mine ? '⚠ Il tuo pilastro trema! Spostati subito' : '⚠ Un pilastro trema: sta per crollare!'; kind = mine ? 'bad' : 'warn' }
      else if (warning) { text = '⚠ Crepe sul bordo! Spostati verso il centro'; kind = 'warn' }
      else if (isRacer && me && !me.alive) { text = 'Sei caduto: tifa per gli altri!'; kind = 'bad' }
      else if (!ring && !PL) { text = '🏁 Spareggio: resta al centro del pilastro!'; kind = 'warn' }
    } else if (s.end && !recap && playing) { text = 'Fine della sfida · verdetto in arrivo…' }
    if (info.dataset.t !== text + kind) { info.dataset.t = text + kind; info.textContent = text; info.className = 'ib-info ' + kind; info.style.display = text ? 'block' : 'none' }
    // Conto alla rovescia.
    let cnt = q('#ib-count'), left = Math.ceil((m.startsAt - now) / 1000), ct = playing && now < m.startsAt ? String(left) : playing && now - m.startsAt < 700 ? 'VIA!' : '';
    if (cnt.dataset.v !== ct) { cnt.dataset.v = ct; cnt.style.display = ct ? 'grid' : 'none'; cnt.innerHTML = ct ? `<span>${ct}</span>` : '' }
    // Pannello: benvenuto, giro dell'isola, pronti, verdetto.
    let el = now - (m.iceTourAt || 0), stage = ready ? (el < 1800 ? 'welcome' : el < 4500 ? 'tour' : el < C.TOUR ? 'cast' : 'ready') : recap ? 'recap' : '';
    let sig = stage + (stage === 'ready' ? JSON.stringify(m.ready || {}) : ''), ov = q('#ib-overlay'), tour = q('#ib-tour');
    if (v.ovSig !== sig) {
      v.ovSig = sig;
      let html = '';
      if (stage === 'welcome') html = '<small>' + (PL ? 'VERSIONE PLUS · REGOLE NUOVE' : 'SFIDA SUI GHIACCI') + '</small><strong>🧊 L’ULTIMO ICEBERG' + (PL ? ' PLUS' : '') + '!</strong><span>Un’isola di pilastri di ghiaccio in mezzo al mare gelido</span>';
      else if (stage === 'ready') { let humans = r.order.filter(id => !r.players[id].cpu), n = humans.filter(id => m.ready?.[id]).length, done = !!m.ready?.[ctx.uid]; html = '<small>PREPARATI A SCIVOLARE</small><strong>Resta l’ultimo in piedi!</strong><div class="mini-ready-actions"><button class="primary ready-button" data-action="miniReady" ' + (done || !r.order.includes(ctx.uid) ? 'disabled' : '') + '>' + (done ? '✓ Sei pronto!' : '✓ Sono pronto!') + '</button>' + (ctx.practiceButton?.() || '') + '</div><small class="practice-note">Allenamento senza premi</small><span>' + n + '/' + humans.length + ' giocatori pronti</span>' }
      else if (stage === 'recap') { let win = m.revealRows?.[0]; html = '<small>👑 ULTIMO RIMASTO</small><strong>' + esc(r.players[win?.id]?.name || '') + '</strong><span>Ha conquistato l’ultimo iceberg!</span>' }
      ov.innerHTML = html; ov.style.display = html ? 'flex' : 'none';
      let tt = stage === 'tour' ? (PL ? '🧊 PLUS · Ogni 5 secondi un pilastro a caso trema e crolla nel mare. Niente timer!' : '🧊 Ogni 10 secondi l’anello esterno di pilastri trema, si crepa e crolla!') : stage === 'cast' ? '💥 Spingi gli avversari giù dai pilastri con SPAZIO o SPINTA, e attento alle raffiche!' : '';
      tour.textContent = tt; tour.style.display = tt ? 'block' : 'none';
    }
  }
  if (now - v.rankAt > 250) {
    v.rankAt = now;
    let rows = st.ready ? r.order.map(id => ({ id, arrived: true, time: 0 })) : ctx.rows(r, s);
    let html = rows.map((x, i) => `<div class="ib-rank ${x.id === ctx.uid ? 'me' : ''} ${!x.arrived ? 'out' : ''}">${avatarHTML(v, x.id)}<div><b>${esc(r.players[x.id]?.name || '')}</b><small>${x.arrived ? (s.end ? '👑 Ultimo in piedi' : 'Sui pilastri') : 'Caduto dopo ' + (x.time / 1000).toFixed(1).replace('.', ',') + ' s'} · ${x.pushes || 0} spinte</small></div><strong>${x.arrived ? '❄️' : '💦'}</strong></div>`).join('');
    let el = v.world.closest('.ib-wrap')?.querySelector('#ib-ranks'); if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html }
  }
}
