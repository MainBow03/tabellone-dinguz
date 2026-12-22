// Star Party · Tempesta in porto — regata di barche a vela in 3D.
// Ogni giocatore guida la propria barca nella baia al tramonto: passa tra le boe nell'ordine giusto
// sfruttando il vento. A metà gara arriva il temporale: cielo nero, pioggia, fulmini e onde alte.
import { bindPad } from './touch-pad.js?v=3';
export const SAIL_MS = 150000;
const check = (v, m) => { if (!v) throw Error(m) };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 };

// Percorso condiviso: partenza + 10 porte (l'ultima è l'arrivo).
const SCALE = .85;
const START = [0, 18 * SCALE];
const GATES = [[0, -70], [52, -128], [128, -152], [182, -100], [170, -24], [108, 30], [44, 84], [-30, 70], [-92, 16], [-86, -62]].map(([x, z]) => [x * SCALE, z * SCALE]);
const GATE_HALF = 9;
const BAY_CENTER = [45 * SCALE, -35 * SCALE], BAY_RADIUS = 255;
// Scogli decorativi: spostati automaticamente lontano dalle rotte tra una boa e l'altra.
const ROCKS = [[95, -95, 5], [150, -60, 4], [75, 55, 4.5], [-60, 45, 5.5], [-50, -40, 3.5], [30, -160, 4], [215, -150, 6], [-120, -20, 4]].map(([x, z, s]) => {
  x *= SCALE; z *= SCALE;
  const legs = [START, ...GATES];
  for (let pass = 0; pass < 4; pass++) for (let i = 0; i < legs.length - 1; i++) {
    let [ax, az] = legs[i], [bx, bz] = legs[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    let t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), cx = ax + dx * t, cz = az + dz * t, ex = x - cx, ez = z - cz, d = Math.hypot(ex, ez) || 1, need = s + 13;
    if (d < need) { x = cx + ex / d * need; z = cz + ez / d * need }
  }
  return [x, z, s];
});
// CPU: tempi tra 50 e 72 secondi. Un buon timoniere che usa bene le raffiche chiude intorno ai 45-55 s,
// quindi la CPU più forte è un avversario vero ma battibile.
const cpuPace = (id, key) => 1 / (50000 + (hash(id + key) % 100) / 100 * 22000);
const SAIL_RECAP = 6500;

// ---------------------------------------------------------------------------------------------
// Logica condivisa (eseguita dall'host / dal server della stanza)
// ---------------------------------------------------------------------------------------------
export function sailStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'sailRacePlay'; m.parallelInputs = true;
  m.sailKey = r.code + ':' + r.round + ':' + m.seed + ':' + now;
  m.startsAt = now + 7500; m.deadline = m.startsAt + SAIL_MS;
  m.sail = { ids: r.order.slice(), progress: Object.fromEntries(r.order.map(id => [id, 0])), finish: {} };
}
function advanceCpu(r, m, d, now) {
  for (let id of d.ids) {
    if (!r.players[id]?.cpu || d.finish[id]) continue;
    let pace = cpuPace(id, m.sailKey), p = Math.min(1, Math.max(0, (now - m.startsAt) * pace));
    d.progress[id] = Math.max(d.progress[id] || 0, p);
    if (p >= 1) d.finish[id] = Math.round(1 / pace);
  }
}
export function sailProgress(r, actor, a, now) {
  let m = r.mini, d = m?.sail;
  check(r.phase === 'mini' && m.stage === 'sailRacePlay' && a.key === m.sailKey && d.ids.includes(actor) && !r.players[actor]?.cpu && now >= m.startsAt && now <= m.deadline + 2500 && Number.isFinite(a.progress) && a.progress >= 0 && a.progress <= 1, 'Aggiornamento regata non valido.');
  if (!d.finish[actor]) d.progress[actor] = Math.max(d.progress[actor] || 0, Math.min(.999, a.progress));
  advanceCpu(r, m, d, now);
}
export function sailFinish(r, actor, a, now) {
  let m = r.mini, d = m?.sail;
  check(r.phase === 'mini' && m.stage === 'sailRacePlay' && a.key === m.sailKey && d.ids.includes(actor) && !r.players[actor]?.cpu && now >= m.startsAt && now <= m.deadline + 5000, 'Arrivo non valido.');
  if (!d.finish[actor]) {
    let complete = a.complete !== false;
    d.progress[actor] = complete ? 1 : Math.max(d.progress[actor] || 0, Math.min(.999, Number(a.progress) || 0));
    d.finish[actor] = complete ? Math.max(1, Math.min(SAIL_MS, Number(a.elapsed) || now - m.startsAt)) : SAIL_MS + 1;
  }
  advanceCpu(r, m, d, now);
}
// Tempo d'arrivo di ogni barca (ms dalla partenza) oppure null.
function arrivals(r, now) {
  let m = r.mini, d = m.sail, out = {};
  for (let id of d.ids) {
    let f = d.finish[id];
    if (!f && r.players[id]?.cpu) { let t = Math.round(1 / cpuPace(id, m.sailKey)); if (m.startsAt + t <= now) f = t }
    out[id] = f && f <= SAIL_MS && m.startsAt + f <= now + 50 ? f : null;
  }
  return out;
}
// La regata termina quando è arrivato anche il penultimo (o allo scadere del tempo).
export function sailComplete(r, now) {
  let m = r.mini, d = m?.sail;
  if (r.phase !== 'mini' || m?.stage !== 'sailRacePlay' || !d || now < m.startsAt) return false;
  if (now >= m.deadline + 2500) return true;
  let a = arrivals(r, now), times = d.ids.map(id => a[id]).filter(t => t !== null).sort((x, y) => x - y);
  let need = Math.max(1, d.ids.length - 1);
  if (times.length >= d.ids.length) return now >= m.startsAt + times.at(-1) + 1200;
  return times.length >= need && now >= m.startsAt + times[need - 1] + 1800;
}
function sailRows(r, now) {
  let m = r.mini, d = m.sail, a = arrivals(r, now);
  return d.ids.map(id => {
    let time = a[id], p = time !== null ? 1 : r.players[id]?.cpu ? Math.min(.999, Math.max(0, now - m.startsAt) * cpuPace(id, m.sailKey)) : Math.min(.999, d.progress[id] || 0);
    return { id, score: time !== null ? SAIL_MS - time + 1000 : Math.round(p * 999), time, progress: p, arrived: time !== null };
  }).sort((x, y) => x.time !== null && y.time !== null ? x.time - y.time : x.time !== null ? -1 : y.time !== null ? 1 : y.progress - x.progress).map((v, i) => ({ ...v, place: i + 1 }));
}
export function sailEnd(r, now) {
  let m = r.mini;
  check(sailComplete(r, now), 'Regata ancora in corso.');
  advanceCpu(r, m, m.sail, Math.min(now, m.deadline));
  m.revealRows = sailRows(r, Math.min(now, m.deadline + 2500));
  m.stage = 'sailRecap'; m.revealAt = now; r.nextAt = now + SAIL_RECAP;
}
export function sailRecapDone(r, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.stage === 'sailRecap' && now >= r.nextAt, 'Premiazione in corso.');
  m.results = m.revealRows.map(v => ({ ...v }));
  r.phase = 'results'; r.nextAt = now + 6000;
}

// ---------------------------------------------------------------------------------------------
// Onde di Gerstner (stesse formule nello shader e in JavaScript, così le barche galleggiano davvero)
// ---------------------------------------------------------------------------------------------
const WAVES = [ // direzione (rad), lunghezza d'onda, ripidità, ampiezza
  [0.35, 38, .55, .62], [1.15, 23, .5, .34], [-0.55, 15, .45, .21], [2.25, 9.5, .4, .12], [0.85, 6.4, .35, .07], [-1.45, 4.4, .3, .045]
].map(([a, L, s, A]) => { let k = 2 * Math.PI / L; return { dx: Math.cos(a), dz: Math.sin(a), k, A, c: Math.sqrt(9.8 / k), q: s / (k * A * 6) } });
function gerstner(x, z, t, amp, out) {
  let ox = 0, oy = 0, oz = 0, nx = 0, ny = 1, nz = 0, qs = 1 / Math.max(amp, 1);
  for (let w of WAVES) {
    let A = w.A * amp, f = w.k * (w.dx * x + w.dz * z - w.c * t), co = Math.cos(f), si = Math.sin(f), Q = w.q * qs;
    ox += Q * A * w.dx * co; oz += Q * A * w.dz * co; oy += A * si;
    nx -= w.dx * w.k * A * co; nz -= w.dz * w.k * A * co; ny -= Q * w.k * A * si;
  }
  out[0] = ox; out[1] = oy; out[2] = oz; out[3] = nx; out[4] = ny; out[5] = nz; return out;
}
const _g = new Float64Array(6);
function waterHeight(x, z, t, amp) {
  let px = x, pz = z;
  for (let i = 0; i < 3; i++) { gerstner(px, pz, t, amp, _g); px = x - _g[0]; pz = z - _g[2]; }
  return gerstner(px, pz, t, amp, _g)[1];
}

const GLSL_NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p,int oct){float a=.5,s=0.;for(int i=0;i<6;i++){if(i>=oct)break;s+=a*vnoise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
`;
const GLSL_SKY = `
uniform vec3 uSunDir;uniform float uStorm;uniform float uTime;uniform float uFlash;
vec3 skyColor(vec3 d,int oct){
 float h=d.y,hh=max(h,0.);
 vec3 zen=mix(vec3(.035,.06,.2),vec3(.03,.035,.045),uStorm);
 vec3 mid=mix(vec3(.3,.17,.38),vec3(.11,.12,.15),uStorm);
 vec3 hor=mix(vec3(1.2,.5,.24),vec3(.24,.26,.3),uStorm);
 vec3 low=mix(vec3(.5,.26,.2),vec3(.1,.12,.13),uStorm);
 vec3 c=mix(hor,mid,smoothstep(0.,.2,hh));
 c=mix(c,zen,smoothstep(.16,.75,hh));
 if(h<0.)c=mix(hor,low,smoothstep(0.,-.2,h));
 float s=max(dot(d,uSunDir),0.);
 c+=vec3(1.7,.8,.38)*(pow(s,6.)*.42+pow(s,48.)*1.1)*(1.-uStorm*.95);
 c+=vec3(40.,26.,12.)*smoothstep(.99935,.9997,s)*(1.-uStorm);
 if(h>0.){
  vec2 uv=d.xz/(h+.07)*.5+vec2(uTime*.006,uTime*.003)*(1.+uStorm*3.);
  float n=fbm(uv*1.7,oct);
  float cov=mix(.5,.16,uStorm);
  float cl=smoothstep(cov,cov+.3,n)*smoothstep(0.,.06,h);
  vec3 lit=mix(vec3(1.35,.6,.36),vec3(.62,.42,.58),smoothstep(0.,.45,hh));
  lit+=vec3(1.4,.75,.4)*pow(s,3.)*.9;
  vec3 cc=mix(lit*(.45+.6*n),vec3(.09,.1,.12)*(.6+.6*n),uStorm);
  c=mix(c,cc,cl*mix(.9,.98,uStorm));
  c+=vec3(.7,.72,1.)*uFlash*cl*3.;
 }
 c+=vec3(.45,.5,.75)*uFlash*.5;
 return c;
}`;

// ---------------------------------------------------------------------------------------------
// Vista del giocatore
// ---------------------------------------------------------------------------------------------
let view = null;
const css = `
.sr-wrap{max-width:1500px;margin:auto;color:#f5f7ff}
.sr-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:4px 0 14px}
.sr-head h1{font-size:clamp(2rem,4vw,3.8rem);margin:4px 0;line-height:1}
.sr-head p{color:#d7cbe8;margin:6px 0 0}
.sr-clock{padding:10px 18px;text-align:center;border-radius:18px;min-width:150px}
.sr-clock b{display:block;font-size:2rem}
.sr-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px}
.sr-world{position:relative;height:clamp(380px,66vh,760px);overflow:hidden;background:#1a1030;touch-action:none;user-select:none;-webkit-user-select:none}
.sr-world canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.sr-top{position:absolute;left:14px;right:14px;top:14px;display:flex;gap:8px;align-items:flex-start;z-index:3;pointer-events:none}
.sr-chip{padding:7px 14px;text-align:center;min-width:76px}
.sr-chip b{display:block;font-size:1.7rem;line-height:1.05}
.sr-chip small{font-size:.62rem}
.sr-wind{margin-left:auto;display:flex;align-items:center;gap:10px;padding:8px 14px 8px 8px}
.sr-compass{width:58px;height:58px;border-radius:50%;position:relative;background:radial-gradient(circle,rgba(255,255,255,.18),rgba(20,12,60,.5) 70%);border:2px solid rgba(255,255,255,.35)}
.sr-compass i{position:absolute;left:50%;top:50%;width:6px;height:44px;margin:-22px 0 0 -3px;transform-origin:50% 50%;transition:transform .15s linear}
.sr-compass i::before{content:'';position:absolute;left:-7px;top:-2px;border:10px solid transparent;border-bottom:16px solid #7ff3ff;border-top:0;filter:drop-shadow(0 0 6px #7ff3ff)}
.sr-compass i::after{content:'';position:absolute;left:1px;top:12px;width:4px;height:30px;border-radius:3px;background:linear-gradient(#7ff3ff,rgba(127,243,255,.1))}
.sr-compass em{position:absolute;left:50%;top:50%;width:12px;height:20px;margin:-10px 0 0 -6px;background:#fff;clip-path:polygon(50% 0,100% 100%,50% 78%,0 100%);opacity:.9}
.sr-wind-txt{display:grid;gap:4px;min-width:118px}
.sr-wind-txt strong{font-size:.86rem;letter-spacing:.06em}
.sr-eff{height:8px;border-radius:99px;background:rgba(0,0,0,.4);overflow:hidden}
.sr-eff i{display:block;height:100%;width:50%;border-radius:99px;background:linear-gradient(90deg,#ff5f7a,#ffd24a 45%,#6dffcf);transition:width .2s}
.sr-banner{position:absolute;left:50%;top:92px;transform:translateX(-50%);z-index:4;padding:10px 22px;font-size:1.05rem;white-space:nowrap;display:none;pointer-events:none}
.sr-banner.storm{background:linear-gradient(180deg,rgba(40,46,70,.95),rgba(14,16,30,.95))!important;border-color:rgba(170,190,255,.7)!important;box-shadow:0 0 34px rgba(140,160,255,.55)!important}
.sr-start{position:absolute;inset:0;display:grid;place-items:center;z-index:5;pointer-events:none}
.sr-start span{font-size:clamp(5rem,16vw,10rem);font-weight:900}
.sr-labels{position:absolute;inset:0;pointer-events:none;z-index:2}
.sr-tag{position:absolute;display:flex;flex-direction:column;align-items:center;gap:3px;transform:translate(-50%,-100%)}
.sr-tag .sr-label{position:static;transform:none}
.sr-pic{position:relative;width:46px;height:46px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-size:1.4rem;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 0 14px color-mix(in srgb,var(--ink,#fff) 55%,transparent),0 3px 10px rgba(0,0,0,.45)}
.sr-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.sr-tag.me .sr-pic{width:54px;height:54px;box-shadow:0 0 0 2px #fff,0 0 16px color-mix(in srgb,var(--ink,#fff) 60%,transparent)}
@media(max-width:560px),(max-height:520px){.sr-pic{width:36px;height:36px;border-width:2px;font-size:1.05rem}.sr-tag.me .sr-pic{width:42px;height:42px}}
.sr-label{position:absolute;transform:translate(-50%,-100%);padding:3px 10px;border-radius:999px;font-size:.72rem;font-weight:800;white-space:nowrap;color:#fff;background:linear-gradient(180deg,rgba(60,40,140,.85),rgba(24,14,64,.9));border:1px solid color-mix(in srgb,var(--ink,#fff) 70%,transparent);box-shadow:0 0 12px color-mix(in srgb,var(--ink,#fff) 40%,transparent)}
.sr-arrow{position:absolute;left:50%;top:150px;width:46px;height:46px;margin-left:-23px;z-index:3;pointer-events:none;filter:drop-shadow(0 0 10px #ffd24a)}
.sr-arrow::before{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#fff3b0,#ffb12e);clip-path:polygon(50% 0,100% 60%,68% 60%,68% 100%,32% 100%,32% 60%,0 60%)}
.sr-pad{position:absolute;left:18px;bottom:18px;width:clamp(110px,20vmin,150px);height:clamp(110px,20vmin,150px);border-radius:50%;z-index:4;touch-action:none}
.sr-stick{position:absolute;left:50%;top:50%;width:42%;height:42%;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none}
.sr-boost{position:absolute;right:20px;bottom:20px;z-index:4;display:grid;justify-items:center;gap:8px}
.sr-boost button{width:clamp(92px,16vmin,118px);height:clamp(92px,16vmin,118px);border-radius:50%!important;font-size:1rem;line-height:1.1;padding:0;touch-action:none}
.sr-boost button small{display:block;font-size:.62rem;opacity:.85;letter-spacing:.08em}
.sr-charges{display:flex;gap:6px}
.sr-charges i{width:14px;height:14px;border-radius:50%;background:rgba(0,0,0,.45);border:2px solid rgba(255,255,255,.4)}
.sr-charges i.on{background:radial-gradient(circle at 35% 30%,#fff,#7ff3ff 55%,#1aa7d6);box-shadow:0 0 10px #7ff3ff}
.sr-help{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:3;margin:0;padding:5px 12px;border-radius:999px;background:rgba(10,6,30,.55);font-size:.72rem;color:#e9e2ff;pointer-events:none;white-space:nowrap}
.sr-finish{position:absolute;inset:0;z-index:6;display:grid;place-items:center;background:radial-gradient(circle,rgba(20,10,50,.35),rgba(10,5,30,.75));animation:sp-enter .5s both}
.sr-finish>div{text-align:center;padding:26px 36px;border-radius:26px;background:linear-gradient(180deg,rgba(70,46,160,.92),rgba(24,14,64,.95));border:1px solid rgba(220,205,255,.5);box-shadow:0 0 50px rgba(139,107,255,.5)}
.sr-finish h2{font-size:2.4rem;margin:6px 0;color:#ffe39a}
.sr-finish strong{font-size:2.6rem;font-variant-numeric:tabular-nums}
.sr-side{padding:18px;display:flex;flex-direction:column;gap:10px}
.sr-side h2{margin:0}
.sr-side>p{margin:0;font-size:.82rem;color:#d8ccff}
.sr-rank{padding:8px 10px}
.sr-rank-top{display:flex;align-items:center;gap:8px}
.sr-rank-top b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.9rem}
.sr-rank-top small{font-size:.75rem;color:#d8ccff;white-space:nowrap}
.sr-dot{width:12px;height:12px;border-radius:50%;background:var(--ink);box-shadow:0 0 8px var(--ink);flex:none}
.sr-bar{height:7px;margin-top:6px}
.sr-bar i{display:block;height:100%}
.sr-map{width:100%;aspect-ratio:1;border-radius:18px;background:radial-gradient(circle at 50% 45%,#1d5f78,#0b2236 75%);border:1px solid rgba(160,230,255,.35);box-shadow:inset 0 0 30px rgba(0,0,0,.5)}
.sr-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:7;background:#1a1030}
@media(max-width:950px){.sr-layout{grid-template-columns:1fr}.sr-side{display:grid;grid-template-columns:1fr 1fr;align-items:start}.sr-side h2,.sr-side>p{grid-column:1/-1}.sr-map{grid-row:span 6}}
@media(max-height:520px) and (orientation:landscape){.sr-head{display:none}.sr-world{height:calc(100vh - 70px);height:calc(100dvh - 70px)}.sr-layout{grid-template-columns:minmax(0,1fr) 220px}.sr-side{display:flex;padding:10px;max-height:calc(100dvh - 70px);overflow:auto}.sr-map{display:none}.sr-chip b{font-size:1.25rem}.sr-wind-txt{display:none}.sr-help{display:none}}
@media(pointer:coarse){.sr-boost button small,.sr-help{display:none}}
@media(max-width:650px){.sr-top{gap:5px;left:8px;right:8px;top:8px}.sr-chip{min-width:58px;padding:5px 8px}.sr-chip b{font-size:1.2rem}.sr-wind-txt{display:none}.sr-compass{width:46px;height:46px}.sr-help{display:none}.sr-arrow{top:110px}}
`;
const fmt = ms => { let n = Math.max(0, Math.floor(ms)), m = Math.floor(n / 60000), s = Math.floor(n / 1000) % 60, c = Math.floor(n % 1000 / 10); return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0') };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d };
const MOBILE = typeof matchMedia !== 'undefined' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);

// Polare semplificata: rendimento della vela in funzione dell'angolo dal vento (gradi).
function polar(deg) {
  if (deg < 28) return .42;
  if (deg < 52) return lerp(.42, .82, (deg - 28) / 24);
  if (deg < 105) return lerp(.82, 1, (deg - 52) / 53);
  return lerp(1, .8, (deg - 105) / 75);
}

// Lunghezze del percorso per posizionare le barche avversarie in base alla percentuale.
const PATH = [START, ...GATES];
const SEG = PATH.slice(1).map((p, i) => Math.hypot(p[0] - PATH[i][0], p[1] - PATH[i][1]));
const PATH_LEN = SEG.reduce((a, b) => a + b, 0);
function pathPoint(p) {
  let s = clamp(p, 0, 1) * PATH_LEN;
  for (let i = 0; i < SEG.length; i++) {
    if (s <= SEG[i] || i === SEG.length - 1) {
      let t = clamp(s / SEG[i], 0, 1), a = PATH[i], b = PATH[i + 1];
      return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), dir: Math.atan2(b[0] - a[0], -(b[1] - a[1])) };
    }
    s -= SEG[i];
  }
}

export function sailDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf);
  for (let [el, type, fn] of v.listeners || []) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
  if (v.scene) {
    let g = new Set(), m = new Set();
    v.scene.traverse(o => { if (o.geometry) g.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)) });
    g.forEach(x => x.dispose()); m.forEach(x => { x.map?.dispose(); x.dispose() });
    v.envs?.forEach(e => e.dispose());
  }
  v.renderer?.dispose(); v.renderer?.forceContextLoss?.();
}

export function sailView(r, ctx) {
  if (!view || view.key !== r.mini.sailKey || !view.world.isConnected) {
    sailDispose();
    if (!document.getElementById('sr-style')) { let st = document.createElement('style'); st.id = 'sr-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = `<section class="sr-wrap"><header class="sr-head"><div><small class="eyebrow">STAR PARTY · REGATA 3D</small><h1>Tempesta <em>in porto</em></h1><p>Passa tra le boe nell'ordine giusto sfruttando il vento. Occhio al temporale!</p></div><div class="sr-clock"><small>TEMPO DI GARA</small><b id="sr-clock">00:00.00</b><small id="sr-clock-note">Preparati…</small></div></header>
<div class="sr-layout"><div class="sr-world" id="sr-world">
<div class="sr-labels" id="sr-labels"></div>
<div class="sr-top"><div class="sr-chip"><b id="sr-pos">1°</b><small>POSIZIONE</small></div><div class="sr-chip"><b id="sr-gates">0/${GATES.length}</b><small>BOE</small></div><div class="sr-chip"><b id="sr-speed">0</b><small>NODI</small></div>
<div class="sr-wind"><div class="sr-compass"><i id="sr-wind-arrow"></i><em></em></div><div class="sr-wind-txt"><small>VENTO</small><strong id="sr-eff-txt">—</strong><div class="sr-eff"><i id="sr-eff"></i></div></div></div></div>
<div class="sr-arrow" id="sr-arrow"></div>
<div class="sr-banner" id="sr-banner">PREPARATI!</div>
<div class="sr-start" id="sr-start"><span>3</span></div>
<div class="sr-pad" id="sr-pad" role="application" aria-label="Timone virtuale"><div class="sr-stick" id="sr-stick"></div></div>
<div class="sr-boost"><div class="sr-charges" id="sr-charges"><i></i><i></i></div><button class="sr-boost-btn" id="sr-boost" aria-label="Raffica di vento">RAFFICA<small>SPAZIO</small></button></div>
<p class="sr-help">← → o A/D per il timone · SPAZIO per la raffica</p>
<div class="sr-fallback" id="sr-fallback"><div><h2>Grafica 3D non disponibile</h2><p>Il tuo dispositivo non supporta WebGL 2.</p></div></div>
</div>
<aside class="sr-side"><h2>Classifica live</h2><p>Ogni barca naviga nella propria baia: le altre sono "fantasmi" che mostrano il loro avanzamento.</p><div id="sr-ranks"></div><canvas class="sr-map" id="sr-map" width="440" height="440"></canvas></aside></div></section>`;
    let world = ctx.app.querySelector('#sr-world');
    let v = view = {
      key: r.mini.sailKey, r, ctx, world, keys: new Set(), listeners: [], raf: 0, lastFrame: 0, lastSend: 0, sending: false, done: false,
      x: START[0], z: START[1], heading: 0, speed: 0, steer: 0, padX: 0, next: 0, prevX: START[0], prevZ: START[1],
      charges: 1, nextCharge: r.mini.startsAt + 13000, boostUntil: 0, storm: 0, stormOn: false, progress: 0, t0: performance.now(), shake: 0,
      flash: 0, nextStrike: 0, ghosts: new Map(), hitCooldown: 0
    };
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    // Timone virtuale
    bindPad({ pad: world.querySelector('#sr-pad'), stick: world.querySelector('#sr-stick'), on, axis: 'x', set: x => { v.padX = x }, onDown: () => unlockAudio(v) });
    const boostBtn = world.querySelector('#sr-boost');
    on(boostBtn, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); useBoost(v) }, { passive: false });
    on(window, 'keydown', e => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      v.keys.add(e.code); unlockAudio(v);
      if ((e.code === 'Space' || e.code === 'KeyE' || e.code === 'ShiftLeft') && !e.repeat) useBoost(v);
    });
    on(window, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => v.keys.clear());
    ctx.loadThree().then(T => { if (view === v) build(v, T) }).catch(e => {
      console.warn('Tempesta in porto 3D non disponibile', e);
      let f = world.querySelector('#sr-fallback'); if (f) f.style.display = 'grid';
    });
    let tick = ts => {
      if (view !== v || !world.isConnected) { if (view === v) sailDispose(); return }
      v.raf = requestAnimationFrame(tick);
      let dt = Math.min(.1, (ts - v.lastFrame || 16) / 1000); v.lastFrame = ts;
      frame(v, dt);
    };
    v.raf = requestAnimationFrame(tick);
  } else { view.r = r; view.ctx = ctx }
  hud(view, true);
}

function useBoost(v) {
  let r = v.r, now = v.ctx.now();
  if (v.done || now < r.mini.startsAt || v.charges < 1 || now < v.boostUntil) return;
  v.charges--; v.boostUntil = now + 2800; v.speed += 3.5; v.burst = 1;
  if (v.audio) gust(v.audio);
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
function noise2(x, z) { // rumore di valore deterministico per terreni e scogli
  const h = (i, j) => { let n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n) };
  let i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(h(i, j), h(i + 1, j), fx), lerp(h(i, j + 1), h(i + 1, j + 1), fx), fz);
}
const fbm2 = (x, z, o = 5) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, z); x = x * 2.03 + 17.1; z = z * 2.03 + 9.2; a *= .5 } return s };

function canvasTex(T, w, h, draw, repeat) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]) }
  return t;
}

function build(v, T) {
  let world = v.world, r = v.r;
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) } catch (e) { world.querySelector('#sr-fallback').style.display = 'grid'; return }
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setClearColor('#e08a5e');
  world.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene();
  scene.userData.spFxNoMotes = true; scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .12;
  scene.fog = new T.Fog('#d3876a', 120, 900);
  let camera = v.camera = new T.PerspectiveCamera(58, 1, .1, 3000);

  const sunDir = new T.Vector3(-.5, .13, -.86).normalize();
  const skyUniforms = { uSunDir: { value: sunDir }, uStorm: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 } };
  v.skyU = skyUniforms;

  // Cielo
  const skyMat = new T.ShaderMaterial({
    uniforms: skyUniforms, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD;void main(){vD=normalize((modelMatrix*vec4(position,1.)).xyz-cameraPosition);vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: GLSL_NOISE + GLSL_SKY + 'varying vec3 vD;void main(){gl_FragColor=vec4(skyColor(normalize(vD),' + (MOBILE ? 4 : 5) + '),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
  });
  let sky = v.sky = new T.Mesh(new T.SphereGeometry(2500, 48, 24), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // Mappe d'ambiente (tramonto e temporale) per riflessi realistici su scafi e vele.
  const envScene = new T.Scene();
  const envUniforms = { uSunDir: { value: sunDir }, uStorm: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 } };
  envScene.add(new T.Mesh(new T.SphereGeometry(100, 32, 16), new T.ShaderMaterial({ uniforms: envUniforms, side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: GLSL_NOISE + GLSL_SKY + 'varying vec3 vD;void main(){gl_FragColor=vec4(skyColor(normalize(vD),3),1.);}' })));
  const pm = new T.PMREMGenerator(renderer);
  v.envs = [pm.fromScene(envScene, .02).texture];
  envUniforms.uStorm.value = 1;
  v.envs.push(pm.fromScene(envScene, .02).texture);
  pm.dispose(); envScene.traverse(o => { o.geometry?.dispose(); o.material?.dispose() });
  scene.environment = v.envs[0];
  if ('environmentIntensity' in scene) scene.environmentIntensity = .9;

  // Luci
  let hemi = v.hemi = new T.HemisphereLight('#9fb2ff', '#3b2a2a', .55); scene.add(hemi);
  let sun = v.sun = new T.DirectionalLight('#ffb27a', 3.1);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  let sc = sun.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  v.sunDir = sunDir;

  // Oceano
  const W = new Array(6).fill(0).map((_, i) => new T.Vector4(WAVES[i].dx, WAVES[i].dz, WAVES[i].k, WAVES[i].A));
  const Q = WAVES.map(w => w.q);
  const oceanU = v.oceanU = {
    ...skyUniforms, uW: { value: W }, uQ: { value: Q }, uAmp: { value: 1 }, uWaveTime: { value: 0 }, uFlat: { value: 0 }, uFog: { value: .0014 },
    uSunCol: { value: new T.Color(1.6, .95, .6) }, uRocks: { value: ROCKS.map(([x, z, s]) => new T.Vector4(x, z, s * 1.05, 1)) }
  };
  const oceanVert = `uniform vec4 uW[6];uniform float uQ[6];uniform float uAmp;uniform float uWaveTime;uniform float uFlat;
varying vec3 vW;varying vec3 vN;varying float vCrest;
void main(){vec4 wp=modelMatrix*vec4(position,1.);vec2 p=wp.xz;
float fade=(1.-uFlat)*(1.-smoothstep(150.,245.,distance(p,cameraPosition.xz)));
vec3 off=vec3(0.),n=vec3(0.,1.,0.);float sumA=0.;float qs=1./max(uAmp,1.);
for(int i=0;i<6;i++){vec4 w=uW[i];float k=w.z,A=w.w*uAmp*fade;float c=sqrt(9.8/k);float f=k*(dot(w.xy,p)-c*uWaveTime);float co=cos(f),si=sin(f),Qi=uQ[i]*qs;
off.x+=Qi*A*w.x*co;off.z+=Qi*A*w.y*co;off.y+=A*si;n.x-=w.x*k*A*co;n.z-=w.y*k*A*co;n.y-=Qi*k*A*si;sumA+=w.w*uAmp;}
wp.xyz+=off;vW=wp.xyz;vN=normalize(n);vCrest=off.y/max(sumA,.001);
gl_Position=projectionMatrix*viewMatrix*wp;}`;
  const oceanFrag = GLSL_NOISE + GLSL_SKY + `
uniform vec3 uSunCol;uniform float uFog;uniform float uWaveTime;uniform vec4 uRocks[${ROCKS.length}];
varying vec3 vW;varying vec3 vN;varying float vCrest;
void main(){
 vec3 V=cameraPosition-vW;float dist=length(V);V/=dist;
 float df=1.-smoothstep(30.,260.,dist);
 vec2 p=vW.xz;float t=uWaveTime;
 vec2 g=vec2(0.);
 g+=vec2(.8,.6)*cos(dot(p,vec2(.8,.6))*1.7+t*2.4)*.07;
 g+=vec2(-.5,.86)*cos(dot(p,vec2(-.5,.86))*2.6+t*3.)*.05;
 g+=vec2(.96,-.28)*cos(dot(p,vec2(.96,-.28))*4.1+t*3.8)*.035;
 g+=vec2(-.9,-.43)*cos(dot(p,vec2(-.9,-.43))*6.3+t*4.7)*.025;
 g+=vec2(.2,-.98)*cos(dot(p,vec2(.2,-.98))*9.1+t*5.6)*.017;
 g+=vec2(.6,-.8)*cos(dot(p,vec2(.6,-.8))*13.7+t*7.)*.011;
 float nn=vnoise(p*1.3+t*.35)-.5,nm=vnoise(p*.31-t*.12)-.5;g+=vec2(nn,-nn)*.06+vec2(nm,nm)*.08;
 g*=(.55+uStorm*1.1)*mix(.25,1.,df);
 vec3 N=normalize(vec3(vN.x-g.x,vN.y,vN.z-g.y));
 float NV=max(dot(N,V),0.);
 float F=.02+.98*pow(1.-NV,5.);
 vec3 R=reflect(-V,N);R.y=abs(R.y)+.01;
 vec3 refl=skyColor(normalize(R),2)*mix(1.,.5,uStorm);
 vec3 deep=mix(vec3(.003,.022,.04),vec3(.006,.016,.02),uStorm);
 vec3 scat=mix(vec3(.02,.17,.16),vec3(.02,.06,.06),uStorm);
 float toSun=pow(clamp(dot(-V,uSunDir)*.5+.5,0.,1.),3.);
 float sss=toSun*clamp(vCrest*1.2+.35,0.,1.5)*(1.-uStorm*.75);
 vec3 body=deep+scat*(.22+sss*1.6)+deep*max(dot(N,vec3(0.,1.,0.)),0.)*.5;
 vec3 col=mix(body,refl,F);
 float rs=max(dot(R,uSunDir),0.);
 col+=uSunCol*(pow(rs,900.)*70.+pow(rs,110.)*.8)*(1.-uStorm*.97);
 float fn=fbm(p*.32+vec2(t*.05,t*.02),3);
 float foam=smoothstep(.5,1.,vCrest*.9+fn*.55-.18)*(.28+uStorm*.5);
 float streak=smoothstep(.62,.8,fbm(vec2(p.x*.9+p.y*.2,p.y*.12-p.x*.05)*.7+t*.03,3));foam+=streak*uStorm*.35*smoothstep(.0,.6,vCrest+.4);
 float rf=0.;
 for(int i=0;i<${ROCKS.length};i++){float d=length(p-uRocks[i].xy)-uRocks[i].z;rf=max(rf,1.-smoothstep(-.5,4.5+uStorm*3.,d));}
 foam+=rf*smoothstep(.3,.75,vnoise(p*1.9+vec2(t*.7,-t*.4))+rf*.35)*1.1;
 foam*=smoothstep(.25,.6,vnoise(p*2.7+t*.2)+.35);
 vec3 foamCol=mix(vec3(1.0,.84,.76),vec3(.34,.37,.4),uStorm)*(.7+.3*max(N.y,0.));
 col=mix(col,foamCol,clamp(foam,0.,1.)*df*.95+clamp(foam,0.,1.)*(1.-df)*.4);
 col+=vec3(.5,.55,.8)*uFlash*(F*1.5+.12);
 float fog=1.-exp(-dist*uFog);
 vec3 hz=skyColor(normalize(vec3(-V.x,.02,-V.z)),1);
 col=mix(col,hz,clamp(fog,0.,1.));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
  const oceanMat = new T.ShaderMaterial({ uniforms: oceanU, vertexShader: oceanVert, fragmentShader: oceanFrag, fog: false });
  const seg = MOBILE ? 150 : 230;
  let near = v.oceanNear = new T.Mesh(new T.PlaneGeometry(500, 500, seg, seg).rotateX(-Math.PI / 2), oceanMat);
  near.frustumCulled = false; scene.add(near);
  let farMat = oceanMat.clone(); farMat.uniforms = { ...oceanU, uFlat: { value: 1 } };
  let far = v.oceanFar = new T.Mesh(new T.RingGeometry(245, 2600, 96, 8).rotateX(-Math.PI / 2), farMat);
  far.frustumCulled = false; scene.add(far);

  // Isole all'orizzonte, faro e scogli
  let rand = rng(hash('baia-delle-tempeste'));
  const islandDefs = [[-380, -420, 260, 60], [120, -560, 330, 78], [520, -300, 260, 55], [560, 160, 300, 70], [150, 470, 300, 52], [-420, 330, 280, 64], [-560, -60, 220, 48], [-200, -520, 180, 42]];
  for (let [ix, iz, size, hgt] of islandDefs) {
    let res = MOBILE ? 60 : 90, g = new T.PlaneGeometry(size, size, res, res).rotateX(-Math.PI / 2), pos = g.attributes.position, cols = [];
    let ox = rand() * 100, oz = rand() * 100;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z) / (size * .5);
      let fall = clamp(1 - d * d, 0, 1), n = fbm2(x * .012 + ox, z * .012 + oz, 6);
      let y = (Math.pow(n, 1.6) * 1.9 * fall - .18 + fall * .25) * hgt;
      y += (fbm2(x * .06 + oz, z * .06 + ox, 3) - .5) * 4 * fall;
      pos.setY(i, y);
    }
    g.computeVertexNormals();
    let nrm = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i), slope = 1 - nrm.getY(i), c;
      if (y < 2.2) c = [.78, .66, .48];
      else if (slope > .35 || y > hgt * .75) { let k = .3 + noise2(i * .1, y * .2) * .14; c = [k, k * .93, k * .87] }
      else c = [.16 + rand() * .04, .26 + rand() * .05, .13];
      if (y < .3) c = [.25, .22, .18];
      cols.push(...c);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    let island = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, envMapIntensity: .35 }));
    island.position.set(ix, 0, iz); island.receiveShadow = true; scene.add(island);
  }
  // Faro su uno scoglio all'imbocco della baia
  let lh = new T.Group(); lh.position.set(255, 0, -215); scene.add(lh);
  let cliff = new T.Mesh(new T.IcosahedronGeometry(16, 3), new T.MeshStandardMaterial({ color: '#4a4440', roughness: .95, flatShading: true }));
  displaceRock(cliff.geometry, 7, .7); cliff.scale.set(1.4, .75, 1.2); cliff.position.y = -3; lh.add(cliff);
  const white = new T.MeshStandardMaterial({ color: '#f2efe9', roughness: .5 }), red = new T.MeshStandardMaterial({ color: '#b3242c', roughness: .45 });
  for (let i = 0; i < 5; i++) { let m = new T.Mesh(new T.CylinderGeometry(2.6 - i * .32, 2.9 - i * .32, 4, 28), i % 2 ? red : white); m.position.y = 10 + i * 4; m.castShadow = true; lh.add(m) }
  let gallery = new T.Mesh(new T.CylinderGeometry(2.4, 2.4, .5, 28), new T.MeshStandardMaterial({ color: '#222', metalness: .8, roughness: .35 })); gallery.position.y = 28.2; lh.add(gallery);
  let lamp = new T.Mesh(new T.SphereGeometry(1.25, 20, 14), new T.MeshBasicMaterial({ color: new T.Color(14, 11, 6) })); lamp.position.y = 29.7; lh.add(lamp);
  let roof = new T.Mesh(new T.ConeGeometry(2.3, 2.4, 28), red); roof.position.y = 32.1; lh.add(roof);
  let beamMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uI: { value: .55 } },
    vertexShader: 'varying float vY;void main(){vY=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uI;varying float vY;void main(){gl_FragColor=vec4(vec3(2.4,2.,1.3)*pow(vY,2.2)*uI,1.);}'
  });
  let beams = v.beams = new T.Group(); beams.position.y = 29.7; lh.add(beams);
  for (let s of [1, -1]) { let c = new T.Mesh(new T.ConeGeometry(9, 140, 24, 1, true), beamMat); c.rotation.z = s * Math.PI / 2; c.position.x = s * 70; beams.add(c) }
  v.beamMat = beamMat;
  // Scogli lungo il percorso
  const rockMat = new T.MeshStandardMaterial({ color: '#3d3935', roughness: .9, flatShading: true, envMapIntensity: .6 });
  for (let [x, z, s] of ROCKS) {
    let g = new T.IcosahedronGeometry(s, 3); displaceRock(g, x * .3 + z, .45);
    let m = new T.Mesh(g, rockMat); m.position.set(x, -s * .35, z); m.scale.y = .8; m.rotation.y = x; m.castShadow = m.receiveShadow = true; scene.add(m);
  }

  // Boe del percorso
  v.buoys = [];
  const buoyMats = { orange: new T.MeshPhysicalMaterial({ color: '#ff6a1f', roughness: .32, clearcoat: .8 }), white: new T.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: .35, clearcoat: .8 }), dark: new T.MeshStandardMaterial({ color: '#2a2c33', roughness: .5, metalness: .4 }) };
  const pillarMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uT: { value: 0 }, uC: { value: new T.Color(2.2, 1.6, .5) } },
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uT;uniform vec3 uC;varying vec2 vU;void main(){float a=pow(1.-vU.y,1.6)*(.55+.45*sin(vU.y*30.-uT*6.));gl_FragColor=vec4(uC*a,1.);}'
  });
  v.pillarMat = pillarMat;
  GATES.forEach((c, gi) => {
    let prev = gi === 0 ? START : GATES[gi - 1], nxt = GATES[gi + 1] || [c[0] * 2 - prev[0], c[1] * 2 - prev[1]];
    let fx = nxt[0] - prev[0], fz = nxt[1] - prev[1], fl = Math.hypot(fx, fz); fx /= fl; fz /= fl;
    let px = -fz, pz = fx, finish = gi === GATES.length - 1;
    let gate = { c, fx, fz, px, pz, meshes: [], finish };
    for (let s of [-1, 1]) {
      let b = new T.Group(); b.userData.base = [c[0] + px * GATE_HALF * s, c[1] + pz * GATE_HALF * s];
      let body = new T.Mesh(new T.CylinderGeometry(.7, .85, 1.5, 24), buoyMats.orange); body.position.y = .5; body.castShadow = true; b.add(body);
      let band = new T.Mesh(new T.CylinderGeometry(.72, .72, .35, 24), buoyMats.white); band.position.y = .75; b.add(band);
      let top = new T.Mesh(new T.ConeGeometry(.72, .9, 24), buoyMats.orange); top.position.y = 1.7; top.castShadow = true; b.add(top);
      let mast = new T.Mesh(new T.CylinderGeometry(.05, .05, 1.6, 8), buoyMats.dark); mast.position.y = 2.6; b.add(mast);
      let light = new T.Mesh(new T.SphereGeometry(.2, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(8, 3, .6) })); light.position.y = 3.45; b.add(light);
      b.userData.light = light;
      let pillar = new T.Mesh(new T.CylinderGeometry(.9, .9, 60, 16, 1, true), pillarMat); pillar.position.y = 30; pillar.visible = false; b.add(pillar);
      b.userData.pillar = pillar;
      if (finish) {
        let pole = new T.Mesh(new T.CylinderGeometry(.12, .12, 9, 10), buoyMats.dark); pole.position.y = 5.5; b.add(pole);
      }
      scene.add(b); gate.meshes.push(b); v.buoys.push(b);
    }
    if (finish) {
      let tex = canvasTex(T, 1024, 128, (x, w, h) => {
        for (let i = 0; i < 32; i++)for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 32, j * 32, 32, 32) }
        x.fillStyle = '#ffcf3a'; x.fillRect(0, 64, w, 64); x.fillStyle = '#2b1060'; x.font = '900 52px Outfit, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★  ARRIVO · STAR PARTY  ★', w / 2, 98);
      });
      let banner = new T.Mesh(new T.PlaneGeometry(GATE_HALF * 2, 2.2, 24, 1), new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide, roughness: .7 }));
      banner.position.set(c[0], 8.6, c[1]); banner.rotation.y = Math.atan2(px, pz) + Math.PI / 2; banner.castShadow = true; scene.add(banner);
      gate.banner = banner;
    }
    // Freccia luminosa sopra la porta
    let arrow = new T.Mesh(new T.ConeGeometry(1.1, 2.4, 4), new T.MeshBasicMaterial({ color: new T.Color(5, 3.4, .8) }));
    arrow.rotation.x = Math.PI; arrow.position.set(c[0], 7, c[1]); arrow.visible = false; scene.add(arrow);
    gate.arrow = arrow;
    v.gates = v.gates || []; v.gates.push(gate);
  });

  // Barche: la nostra e i "fantasmi" degli avversari
  let me = r.players[v.ctx.uid];
  v.boat = makeBoat(T, v.ctx.color(v.ctx.uid), v.ctx.roster[me?.char]?.icon || '⛵', me?.name || 'Tu');
  scene.add(v.boat.root);
  // Ritratto del personaggio scelto sopra ogni barca.
  const tagFor = (id, text, mine) => {
    let p = r.players[id], ch = v.ctx.roster?.[p?.char], el = document.createElement('div');
    el.className = 'sr-tag' + (mine ? ' me' : ''); el.style.setProperty('--ink', v.ctx.color(id));
    let pic = document.createElement('div'); pic.className = 'sr-pic'; pic.textContent = ch?.icon || '⛵';
    if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
    let label = document.createElement('div'); label.className = 'sr-label'; label.textContent = text;
    el.append(pic, label); world.querySelector('#sr-labels').append(el); return el;
  };
  v.meTag = tagFor(v.ctx.uid, 'Tu', true);
  v.wake = makeWake(T, scene); v.spray = makeSpray(T, scene);
  let lane = 0;
  for (let id of r.mini.sail.ids) {
    if (id === v.ctx.uid && !v.ctx.watch) continue;
    let p = r.players[id], b = makeBoat(T, v.ctx.color(id), v.ctx.roster[p?.char]?.icon || '⛵', p?.name || 'Concorrente');
    scene.add(b.root);
    let label = tagFor(id, (p?.cpu && !/^CPU/.test(p?.name || '') ? 'CPU ' : '') + (p?.name || 'Equipaggio'), false);
    v.ghosts.set(id, { boat: b, p: 0, shown: 0, lane: [-9, 9, -18, 18, -27, 27, -36][lane++ % 7], label, wake: makeWake(T, scene, .7) });
  }
  // Spettatore del torneo: la barca seguita è una delle altre, la nostra non c'è.
  if (v.ctx.watch) { v.boat.root.visible = false; v.meTag.style.display = 'none'; v.world.classList.add('watch'); if (!document.getElementById('sr-watch-style')) { let st = document.createElement('style'); st.id = 'sr-watch-style'; st.textContent = '.sr-world.watch .sr-top,.sr-world.watch .sr-pad,.sr-world.watch .sr-boost-btn,.sr-world.watch .sr-charges,.sr-world.watch .sr-arrow{display:none!important}'; document.head.append(st) } }

  // Pioggia
  const RAIN = MOBILE ? 1400 : 3200;
  let rp = new Float32Array(RAIN * 6), rs = new Float32Array(RAIN * 2);
  for (let i = 0; i < RAIN; i++) { let x = Math.random() * 120 - 60, y = Math.random() * 60, z = Math.random() * 120 - 60; rp.set([x, y, z, x, y, z], i * 6); rs[i * 2] = 0; rs[i * 2 + 1] = 1 }
  let rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('tail', new T.BufferAttribute(rs, 1));
  v.rainU = { uT: { value: 0 }, uI: { value: 0 }, uCam: { value: new T.Vector3() }, uWind: { value: new T.Vector2() } };
  let rain = new T.LineSegments(rg, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: v.rainU,
    vertexShader: `uniform float uT;uniform vec3 uCam;uniform vec2 uWind;attribute float tail;varying float vA;
void main(){vec3 p=position;p.y=mod(p.y-uT*38.,60.);p.xz+=uWind*(60.-p.y)*.25;vec3 w=p+vec3(uCam.x,uCam.y-18.,uCam.z);w.xz=uCam.xz+mod(w.xz-uCam.xz+60.,120.)-60.;
w+=vec3(uWind.x*.04,1.1,uWind.y*.04)*tail;vA=.55-tail*.4;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: 'uniform float uI;varying float vA;void main(){gl_FragColor=vec4(vec3(.55,.6,.72)*vA*uI,1.);}'
  }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain); v.rain = rain;

  // Contenitore per fulmini e fuochi d'artificio
  v.fx = new T.Group(); scene.add(v.fx);

  let resize = () => { let w = world.clientWidth, h = world.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() };
  v.ro = new ResizeObserver(resize); v.ro.observe(world); resize();
  v.ready3d = true;
  import('./three-assets.js?v=2').then(X => { if (view === v && v.scene) { X.dressScene(T, v.renderer, v.scene, null, 0) } }).catch(e => console.warn('Tempesta in porto: rilievo non caricato', e));
}

function displaceRock(g, seed, amt) {
  let p = g.attributes.position, tmp = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z), k = 1 + (fbm2(x * .35 + seed, z * .35 + y * .3, 4) - .5) * amt * 2;
    if (y < 0) k *= .9;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
}

// Barca a vela procedurale: scafo laccato, ponte in teak, albero, boma, randa e fiocco animati.
function makeBoat(T, color, icon, name) {
  const root = new T.Group(), hullGroup = new T.Group(); root.add(hullGroup);
  const ST = 22, SEC = 16, L0 = -2.5, L1 = 2.2, verts = [], cols = [], idx = [];
  const ink = new T.Color(color), paint = new T.Color('#f6f3ee'), bottom = new T.Color('#1d2a44'), stripe = ink.clone();
  const beamAt = t => t < .62 ? 1.02 * Math.pow(Math.sin(t / .62 * Math.PI / 2), .62) : lerp(1.02, .78, (t - .62) / .38);
  const deckAt = t => .62 + .22 * Math.pow(1 - t, 2.2);
  const keelAt = t => -.12 - .42 * Math.pow(Math.sin(Math.PI * clamp(t * 1.05, 0, 1)), .7);
  for (let i = 0; i < ST; i++) {
    let t = i / (ST - 1), z = lerp(L0, L1, t), b = Math.max(.02, beamAt(t)), dy = deckAt(t), ky = keelAt(t);
    for (let j = 0; j < SEC; j++) {
      let a = j / (SEC - 1) * Math.PI, x = -b * Math.cos(a), s = Math.pow(Math.sin(a), .75), y = lerp(dy, ky, s);
      x *= lerp(1, .55, s * s);
      verts.push(x, y, z);
      let c = y < .02 ? bottom : (y > dy - .2 && y < dy - .1) ? stripe : paint;
      cols.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < ST - 1; i++)for (let j = 0; j < SEC - 1; j++) { let a = i * SEC + j, b = a + SEC; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  // specchio di poppa
  let center = verts.length / 3, tz = L1;
  verts.push(0, (deckAt(1) + keelAt(1)) / 2, tz); cols.push(paint.r, paint.g, paint.b);
  for (let j = 0; j < SEC - 1; j++) { let a = (ST - 1) * SEC + j; idx.push(center, a, a + 1) }
  let hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); hg.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); hg.setIndex(idx); hg.computeVertexNormals();
  let hull = new T.Mesh(hg, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .28, clearcoat: 1, clearcoatRoughness: .08, side: T.DoubleSide }));
  hull.castShadow = true; hull.receiveShadow = true; hullGroup.add(hull);
  // Ponte in teak
  let teak = canvasTex(T, 256, 256, (x, w, h) => {
    x.fillStyle = '#9a6a3f'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { x.fillStyle = `hsl(${26 + Math.random() * 8},${40 + Math.random() * 15}%,${33 + Math.random() * 9}%)`; x.fillRect(i * 16 + 1, 0, 14, h); x.fillStyle = '#2b1d12'; x.fillRect(i * 16, 0, 1.5, h) }
    for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(40,25,10,.25)'; x.fillRect(Math.random() * w, Math.random() * h, 1, 6 + Math.random() * 20) }
  }, [1, 3]);
  let dv = [], du = [], di = [];
  for (let i = 0; i < ST; i++) {
    let t = i / (ST - 1), z = lerp(L0, L1, t), b = Math.max(.02, beamAt(t)) * .96, y = deckAt(t) - .015;
    dv.push(-b, y, z, b, y, z); du.push(0, t, 1, t);
    if (i < ST - 1) { let a = i * 2; di.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  }
  let dg = new T.BufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute(dv, 3)); dg.setAttribute('uv', new T.Float32BufferAttribute(du, 2)); dg.setIndex(di); dg.computeVertexNormals();
  let deck = new T.Mesh(dg, new T.MeshStandardMaterial({ map: teak, roughness: .72 })); deck.receiveShadow = true; hullGroup.add(deck);
  // Tuga e pozzetto
  const whiteMat = new T.MeshPhysicalMaterial({ color: '#f4f1ec', roughness: .3, clearcoat: .7 });
  let cabin = new T.Mesh(new T.BoxGeometry(1.15, .38, 1.3), whiteMat); cabin.position.set(0, .82, -.35); cabin.castShadow = true; hullGroup.add(cabin);
  let glass = new T.Mesh(new T.BoxGeometry(1.17, .12, .9), new T.MeshPhysicalMaterial({ color: '#0d1a24', roughness: .05, metalness: .2, clearcoat: 1 })); glass.position.set(0, .86, -.35); hullGroup.add(glass);
  // Albero e boma
  const metal = new T.MeshStandardMaterial({ color: '#c9ccd2', metalness: .9, roughness: .28 });
  const MAST_Z = -.85, DECK_Y = .78, TOP = 6.6;
  let mast = new T.Mesh(new T.CylinderGeometry(.045, .07, TOP, 10), metal); mast.position.set(0, DECK_Y + TOP / 2, MAST_Z); mast.castShadow = true; hullGroup.add(mast);
  let stayMat = new T.LineBasicMaterial({ color: '#2b2e35' });
  let stays = new T.BufferGeometry().setFromPoints([new T.Vector3(0, DECK_Y + TOP, MAST_Z), new T.Vector3(0, .82, L0 + .05), new T.Vector3(0, DECK_Y + TOP, MAST_Z), new T.Vector3(.9, .7, MAST_Z + .2), new T.Vector3(0, DECK_Y + TOP, MAST_Z), new T.Vector3(-.9, .7, MAST_Z + .2), new T.Vector3(0, DECK_Y + TOP, MAST_Z), new T.Vector3(0, .72, L1 - .05)]);
  hullGroup.add(new T.LineSegments(stays, stayMat));
  let boomPivot = new T.Group(); boomPivot.position.set(0, DECK_Y + .55, MAST_Z); hullGroup.add(boomPivot);
  let boom = new T.Mesh(new T.CylinderGeometry(.045, .05, 2.75, 8), metal); boom.rotation.x = Math.PI / 2; boom.position.z = 1.37; boom.castShadow = true; boomPivot.add(boom);
  // Vele con tessuto, numero e icona del personaggio
  let sailTex = canvasTex(T, 512, 512, (x, w, h) => {
    let g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fbfaf6'); g.addColorStop(1, '#ece6da'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(120,110,95,.25)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(0, i * 58 + 20); x.lineTo(w, i * 58 + 10); x.stroke() }
    x.fillStyle = color; x.fillRect(0, h * .86, w, h * .06);
    x.globalAlpha = .9; x.font = '150px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(icon, w * .36, h * .5);
    x.globalAlpha = 1; x.fillStyle = color; x.font = '900 46px Outfit, system-ui, sans-serif'; x.fillText(String(name).slice(0, 12).toUpperCase(), w * .36, h * .72);
  });
  const sailMat = new T.MeshPhysicalMaterial({ map: sailTex, side: T.DoubleSide, roughness: .75, sheen: .6, sheenColor: new T.Color('#fff4e0'), transmission: 0 });
  const makeSail = (cols, rows, fn) => {
    let g = new T.PlaneGeometry(1, 1, cols, rows), p = g.attributes.position, uv = g.attributes.uv, base = [];
    for (let i = 0; i < p.count; i++) { let u = uv.getX(i), s = uv.getY(i); base.push(fn(u, s)) }
    let m = new T.Mesh(g, sailMat); m.castShadow = true; m.userData = { base, uv }; return m;
  };
  let main = makeSail(10, 14, (u, s) => { let y = lerp(.25, TOP - .75, s), zLuff = 0, zLeech = lerp(2.6, .08, Math.pow(s, .95)); return [0, y, lerp(zLuff, zLeech, u)] });
  main.frustumCulled = false; boomPivot.add(main);
  let jibPivot = new T.Group(); jibPivot.position.set(0, .82, L0 + .25); hullGroup.add(jibPivot);
  let jib = makeSail(8, 10, (u, s) => { let topY = TOP * .8, luY = lerp(.15, topY, s), luZ = lerp(0, 1.12, s), leY = lerp(.32, topY, s), leZ = lerp(1.75, 1.12, s); return [0, lerp(luY, leY, u), lerp(luZ, leZ, u)] });
  jib.frustumCulled = false; jibPivot.add(jib);
  // Bandierina in testa d'albero
  let flag = new T.Mesh(new T.PlaneGeometry(.7, .22), new T.MeshStandardMaterial({ color, side: T.DoubleSide, emissive: color, emissiveIntensity: .3 }));
  flag.geometry.translate(.35, 0, 0); let flagPivot = new T.Group(); flagPivot.position.set(0, DECK_Y + TOP + .1, MAST_Z); flagPivot.add(flag); flag.rotation.y = Math.PI / 2; hullGroup.add(flagPivot);
  root.traverse(o => { if (o.isMesh) o.castShadow = true });
  return { root, hullGroup, boomPivot, jibPivot, main, jib, flagPivot, flag, heel: 0, pitch: 0, roll: 0, y: 0, boomAngle: 0 };
}

function updateSail(sail, camber, side, flutter, time) {
  let p = sail.geometry.attributes.position, base = sail.userData.base, uv = sail.userData.uv;
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = base[i], u = uv.getX(i), s = uv.getY(i);
    let belly = Math.sin(Math.PI * u) * (1 - s * .55) * camber * side;
    belly += Math.sin(time * 22 + u * 9 + s * 7) * flutter * Math.sin(Math.PI * u) * .12;
    p.setXYZ(i, x + belly, y, z);
  }
  p.needsUpdate = true; sail.geometry.computeVertexNormals();
}

// Scia di schiuma dietro alla poppa
function makeWake(T, scene, strength = 1) {
  const N = 46, g = new T.BufferGeometry(), pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2), idx = [];
  for (let i = 0; i < N; i++) { uv.set([0, i / (N - 1), 1, i / (N - 1)], i * 4); if (i < N - 1) { let a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) } }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uS: { value: 0 }, uLight: { value: new T.Color(1, .85, .75) } },
    vertexShader: 'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: GLSL_NOISE + `uniform float uT;uniform float uS;uniform vec3 uLight;varying vec2 vU;varying vec3 vW;
void main(){float age=vU.y;float edge=1.-abs(vU.x*2.-1.);float n=fbm(vW.xz*1.6+vec2(uT*.3,0.),3);
float lace=smoothstep(.45,.75,fbm(vW.xz*3.1-vec2(0.,uT*.2),3));
float a=smoothstep(.0,.6,edge)*lace*pow(1.-age,1.6)*uS*.75*${strength.toFixed(2)};
float core=smoothstep(.75,1.,edge)*pow(1.-age,3.)*.4*uS;gl_FragColor=vec4(uLight*(.8+n*.3),clamp(a+core,0.,.85));
#include <colorspace_fragment>
}`
  });
  const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
  return { mesh, mat, pts: [], N };
}
function updateWake(w, x, z, heading, speed, t, amp) {
  let pts = w.pts, last = pts[0];
  let sx = x - Math.sin(heading) * 2.1, sz = z + Math.cos(heading) * 2.1;
  if (!last || Math.hypot(last.x - sx, last.z - sz) > .9) pts.unshift({ x: sx, z: sz, h: heading, born: t, s: speed });
  if (pts.length > w.N) pts.length = w.N;
  let pos = w.mesh.geometry.attributes.position;
  for (let i = 0; i < w.N; i++) {
    let p = pts[Math.min(i, pts.length - 1)] || { x: sx, z: sz, h: heading, born: t, s: 0 };
    if (i === 0) p = { x: sx, z: sz, h: heading, born: t, s: speed };
    let age = Math.min(1, (t - p.born) / 5), width = .55 + age * 2.2 * Math.min(1, p.s / 8), cx = Math.cos(p.h), cz = Math.sin(p.h);
    let y = waterHeight(p.x, p.z, t, amp) + .07;
    pos.setXYZ(i * 2, p.x - cx * width, y, p.z - cz * width); pos.setXYZ(i * 2 + 1, p.x + cx * width, y, p.z + cz * width);
  }
  pos.needsUpdate = true;
  w.mat.uniforms.uT.value = t; w.mat.uniforms.uS.value = clamp(speed / 7, .15, 1);
}

// Spruzzi a prua
function makeSpray(T, scene) {
  const N = MOBILE ? 160 : 320, g = new T.BufferGeometry(), pos = new Float32Array(N * 3), life = new Float32Array(N);
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('life', new T.BufferAttribute(life, 1));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uC: { value: new T.Color(1, .9, .82) } },
    vertexShader: 'attribute float life;varying float vL;void main(){vL=life;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=(life>0.?(1.-life)*7.+2.:0.)*(18./max(-mv.z,1.));}',
    fragmentShader: 'uniform vec3 uC;varying float vL;void main(){if(vL<=0.)discard;float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.15,d)*(1.-vL)*.6;gl_FragColor=vec4(uC,a);\n#include <colorspace_fragment>\n}'
  });
  const pts = new T.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  return { pts, mat, vel: new Float32Array(N * 3), N, i: 0 };
}
function emitSpray(sp, x, y, z, vx, vy, vz, n) {
  let pos = sp.pts.geometry.attributes.position, life = sp.pts.geometry.attributes.life;
  for (let k = 0; k < n; k++) {
    let i = sp.i = (sp.i + 1) % sp.N;
    pos.setXYZ(i, x + (Math.random() - .5) * .6, y, z + (Math.random() - .5) * .6);
    sp.vel.set([vx + (Math.random() - .5) * 2.4, vy + Math.random() * 2.2, vz + (Math.random() - .5) * 2.4], i * 3);
    life.setX(i, .001);
  }
}
function updateSpray(sp, dt) {
  let pos = sp.pts.geometry.attributes.position, life = sp.pts.geometry.attributes.life;
  for (let i = 0; i < sp.N; i++) {
    let l = life.getX(i); if (l <= 0) continue;
    l += dt * 1.25; if (l >= 1) { life.setX(i, 0); continue }
    sp.vel[i * 3 + 1] -= 9.8 * dt;
    pos.setXYZ(i, pos.getX(i) + sp.vel[i * 3] * dt, pos.getY(i) + sp.vel[i * 3 + 1] * dt, pos.getZ(i) + sp.vel[i * 3 + 2] * dt);
    life.setX(i, l);
  }
  pos.needsUpdate = true; life.needsUpdate = true;
}

function strike(v, T) {
  let ang = Math.random() * Math.PI * 2, d = 140 + Math.random() * 260;
  let bx = v.x + Math.sin(ang) * d, bz = v.z + Math.cos(ang) * d, y = 170, pts = [new T.Vector3(bx, y, bz)];
  let x = bx, z = bz;
  while (y > 0) { y -= 8 + Math.random() * 14; x += (Math.random() - .5) * 18; z += (Math.random() - .5) * 18; pts.push(new T.Vector3(x, Math.max(0, y), z)) }
  const mat = new T.MeshBasicMaterial({ color: new T.Color(9, 9, 16), transparent: true, fog: false });
  const add = (list, r) => { let path = new T.CurvePath(); for (let i = 0; i < list.length - 1; i++)path.add(new T.LineCurve3(list[i], list[i + 1])); let m = new T.Mesh(new T.TubeGeometry(path, list.length * 2, r, 5, false), mat); v.fx.add(m); return m };
  let parts = [add(pts, .7)];
  for (let b = 0; b < 3; b++) {
    let s = pts[2 + Math.floor(Math.random() * (pts.length - 4))].clone(), br = [s];
    for (let k = 0; k < 4; k++) { let p = br[br.length - 1].clone(); p.y -= 10 + Math.random() * 10; p.x += (Math.random() - .5) * 26; p.z += (Math.random() - .5) * 26; br.push(p) }
    parts.push(add(br, .32));
  }
  v.bolt = { parts, mat, born: performance.now() };
  v.flash = 1;
  if (v.audio) setTimeout(() => thunder(v.audio, d), 300 + d * 4);
}

function firework(v, T, x, z) {
  const N = 220, g = new T.BufferGeometry(), pos = new Float32Array(N * 3), vel = [];
  let cy = 22 + Math.random() * 10, hue = Math.random();
  for (let i = 0; i < N; i++) { pos.set([x, cy, z], i * 3); let th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), s = 9 + Math.random() * 5; vel.push(Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s, Math.sin(ph) * Math.sin(th) * s) }
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  let col = new T.Color().setHSL(hue, 1, .6).multiplyScalar(6);
  const mat = new T.PointsMaterial({ color: col, size: .55, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
  let p = new T.Points(g, mat); p.userData = { vel, born: performance.now() }; p.frustumCulled = false; v.fx.add(p);
  (v.works = v.works || []).push(p);
}

// ---------------------------------------------------------------------------------------------
// Audio realistico: mare, vento, pioggia, tuoni (rispetta il volume degli effetti del gioco)
// ---------------------------------------------------------------------------------------------
function sfxVolume() {
  let el = document.getElementById('spSfxVolume');
  let v = el ? Number(el.value) / 100 : .55;
  let btn = document.getElementById('spSfxToggle');
  if (btn && /off|muted|disattiv/i.test(btn.className + ' ' + (btn.getAttribute('aria-pressed') || ''))) return 0;
  return Number.isFinite(v) ? v : .55;
}
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let ctx = new AudioContext(), len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), last = 0;
    for (let i = 0; i < len; i++) { let w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5 }
    let white = ctx.createBuffer(1, len, ctx.sampleRate), wd = white.getChannelData(0); for (let i = 0; i < len; i++)wd[i] = Math.random() * 2 - 1;
    let master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const loop = (b, filterType, freq, q) => { let s = ctx.createBufferSource(); s.buffer = b; s.loop = true; let f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q || .7; let g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return { f, g } };
    v.audio = { ctx, master, white, sea: loop(buf, 'lowpass', 520), wind: loop(white, 'bandpass', 700, .5), rain: loop(white, 'highpass', 2600) };
  } catch { }
}
function gust(a) {
  let c = a.ctx, s = c.createBufferSource(); s.buffer = a.white; let f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; let g = c.createGain();
  f.frequency.setValueAtTime(400, c.currentTime); f.frequency.exponentialRampToValueAtTime(1800, c.currentTime + .6);
  g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(.5, c.currentTime + .15); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + 1.6);
  s.connect(f).connect(g).connect(a.master); s.start(); s.stop(c.currentTime + 1.7);
}
function thunder(a, dist) {
  let c = a.ctx; if (c.state !== 'running') return;
  let s = c.createBufferSource(); s.buffer = a.white; let f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 - Math.min(700, dist * 1.6); let g = c.createGain(), t = c.currentTime, vol = 1.3 - Math.min(.8, dist / 500);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.setValueAtTime(vol * .6, t + .3); g.gain.linearRampToValueAtTime(vol * .9, t + .5); g.gain.exponentialRampToValueAtTime(.001, t + 3.8);
  f.frequency.exponentialRampToValueAtTime(120, t + 3.5);
  s.connect(f).connect(g).connect(a.master); s.start(t); s.stop(t + 4);
}

// ---------------------------------------------------------------------------------------------
// Ciclo di gioco
// ---------------------------------------------------------------------------------------------
function frame(v, dt) {
  let r = v.r, ctx = v.ctx, m = r.mini, now = ctx.now(), started = now >= m.startsAt;
  if (m.stage === 'sailRecap' && !v.concluded) {
    v.concluded = true;
    if (!v.done) { v.done = true; v.finishAt = Math.min(now, m.deadline) }
    v.world.querySelector('.sr-finish')?.remove();
    showConclusion(v.world, m.revealRows || [], r, ctx, SAIL_MS, m.revealAt + SAIL_RECAP);
  }
  let active = started && !v.done && !ctx.watch, watched = ctx.watch ? v.ghosts.get(ctx.uid) : null;
  if (!v.ready3d) { hud(v); return }
  const T = v.T, t = (performance.now() - v.t0) / 1000, elapsed = Math.max(0, now - m.startsAt);
  // Temporale: arriva a metà gara (o dopo 65 secondi).
  if (!v.stormOn && started && ((watched ? watched.shown : v.progress) >= .42 || elapsed > 65000)) {
    v.stormOn = true; v.stormAt = now;
    showBanner(v, '⛈️ ARRIVA IL TEMPORALE! TIENI LA ROTTA', 3600, true);
  }
  v.storm = clamp(v.stormOn ? (now - v.stormAt) / 9000 : 0, 0, 1);
  let S = v.storm * v.storm * (3 - 2 * v.storm), amp = lerp(1, 2.5, S);
  // Vento che ruota lentamente; durante il temporale è più forte e instabile.
  let windFrom = Math.PI / 2 + .28 * Math.sin(t * .045) + S * .5 * Math.sin(t * .13 + 1.3);
  let gustK = 1 + S * (.12 * Math.sin(t * 1.7) + .08 * Math.sin(t * 3.1));
  v.windFrom = windFrom;

  // Ricarica raffiche
  if (started && now >= v.nextCharge) { if (v.charges < 2) v.charges++; v.nextCharge = now + 13000 }

  // Timone
  let steerIn = (v.keys.has('KeyD') || v.keys.has('ArrowRight') ? 1 : 0) - (v.keys.has('KeyA') || v.keys.has('ArrowLeft') ? 1 : 0) + v.padX;
  steerIn = clamp(steerIn, -1, 1);
  v.steer = lerp(v.steer, steerIn, 1 - Math.exp(-dt * 8));

  // Fisica della barca
  let rel = Math.abs(angDiff(v.heading, windFrom)) * 180 / Math.PI;
  let eff = polar(rel), boosting = now < v.boostUntil;
  v.eff = eff; v.rel = rel;
  if (active) {
    let turn = (1.05 + Math.min(1, v.speed / 8) * .5) * v.steer;
    v.heading += turn * dt;
    let target = 14.6 * eff * gustK * (boosting ? 1.5 : 1);
    v.speed = lerp(v.speed, target, 1 - Math.exp(-dt * (target > v.speed ? .75 : 1.1)));
    v.prevX = v.x; v.prevZ = v.z;
    v.x += Math.sin(v.heading) * v.speed * dt; v.z -= Math.cos(v.heading) * v.speed * dt;
    // spinta delle onde nel temporale
    v.x += Math.cos(t * .7) * S * .35 * dt; v.z += Math.sin(t * .6) * S * .35 * dt;
    // limiti della baia
    let bx = v.x - BAY_CENTER[0], bz = v.z - BAY_CENTER[1], bd = Math.hypot(bx, bz);
    if (bd > BAY_RADIUS) { v.x -= bx / bd * (bd - BAY_RADIUS); v.z -= bz / bd * (bd - BAY_RADIUS); v.speed *= .97; if (!v.edgeWarned) { v.edgeWarned = true; showBanner(v, 'Fuori dalla baia! Torna verso le boe', 1800) } } else v.edgeWarned = false;
    // scogli e boe
    if (now > v.hitCooldown) {
      for (let [x, z, s] of ROCKS) {
        let dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
        if (d < s + 1.4) { v.x = x + dx / d * (s + 1.5); v.z = z + dz / d * (s + 1.5); v.speed *= .25; v.shake = .8; v.hitCooldown = now + 900; showBanner(v, '💥 SCOGLIO! Rallentato', 1300); emitSpray(v.spray, v.x, v.boat.y + .5, v.z, 0, 4, 0, 40) }
      }
      for (let b of v.buoys) {
        let [x, z] = b.userData.base, dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
        if (d < 1.7) { v.x = x + dx / d * 1.8; v.z = z + dz / d * 1.8; v.speed *= .55; v.shake = .4; v.hitCooldown = now + 600; showBanner(v, 'Hai urtato una boa!', 1100) }
      }
    }
    // passaggio delle porte
    let gate = v.gates[v.next];
    if (gate) {
      let c = gate.c, sPrev = (v.prevX - c[0]) * gate.fx + (v.prevZ - c[1]) * gate.fz, sNow = (v.x - c[0]) * gate.fx + (v.z - c[1]) * gate.fz, lat = Math.abs((v.x - c[0]) * gate.px + (v.z - c[1]) * gate.pz);
      if (sPrev < 0 && sNow >= 0 && lat < GATE_HALF + .6) {
        v.next++;
        if (v.charges < 2) v.charges++;
        if (gate.finish) finishRace(v, now, true);
        else showBanner(v, v.next === GATES.length - 1 ? '🏁 ULTIMA BOA: VAI ALL’ARRIVO!' : `✔ BOA ${v.next}/${GATES.length} · +1 RAFFICA`, 1400);
      }
    }
    // avanzamento
    let from = v.next === 0 ? START : GATES[v.next - 1], to = GATES[Math.min(v.next, GATES.length - 1)];
    let legLen = Math.hypot(to[0] - from[0], to[1] - from[1]), dTo = Math.hypot(to[0] - v.x, to[1] - v.z);
    v.progress = v.done ? 1 : clamp((v.next + clamp(1 - dTo / legLen, 0, .98)) / GATES.length, 0, .999);
    if (now - v.lastSend > 850 && !v.sending && !v.done) {
      v.lastSend = now; v.sending = true;
      ctx.send({ type: 'sailProgress', key: m.sailKey, progress: v.progress }).catch(() => { }).finally(() => { v.sending = false });
    }
    if (now >= m.deadline) finishRace(v, now, false);
  } else if (!started) { v.speed = 0 }
  else v.speed = lerp(v.speed, 1.2, 1 - Math.exp(-dt * .6));

  // Barca sulle onde
  placeBoat(v.boat, v.x, v.z, v.heading, v.speed, t, amp, dt, windFrom, eff, rel, S, boosting);
  let bow = [v.x + Math.sin(v.heading) * 2.4, v.z - Math.cos(v.heading) * 2.4];
  if (v.speed > 5.5 && Math.random() < dt * (v.speed - 4) * 3) emitSpray(v.spray, bow[0], v.boat.y + .3, bow[1], Math.cos(v.heading) * (Math.random() < .5 ? -2 : 2), 2.4 + S * 2, 0, 3 + Math.round(S * 4));
  if (v.burst) { emitSpray(v.spray, bow[0], v.boat.y + .3, bow[1], 0, 4, 0, 50); v.burst = 0 }
  updateSpray(v.spray, dt);
  if (!ctx.watch) updateWake(v.wake, v.x, v.z, v.heading, v.speed, t, amp);

  // Avversari fantasma
  let i = 0;
  for (let [id, g] of v.ghosts) {
    let p = r.players[id];
    let target = m.sail.finish[id] ? 1 : p?.cpu ? Math.min(1, Math.max(0, now - m.startsAt) * cpuPace(id, m.sailKey)) : (m.sail.progress[id] || 0);
    if (!p?.cpu && !m.sail.finish[id]) target = Math.max(target, g.shown + .00001);
    g.shown = lerp(g.shown, target, 1 - Math.exp(-dt * 1.4));
    let pp = pathPoint(g.shown), lx = Math.cos(pp.dir) * g.lane, lz = Math.sin(pp.dir) * g.lane;
    g.h = g.h === undefined ? pp.dir : g.h + angDiff(pp.dir + Math.sin(t * .4 + i) * .15, g.h) * (1 - Math.exp(-dt * 2));
    let gx = pp.x + lx, gz = pp.z + lz, gs = started && g.shown < 1 ? 9 : 0;
    let grel = Math.abs(angDiff(g.h, windFrom)) * 180 / Math.PI;
    placeBoat(g.boat, gx, gz, g.h, gs, t, amp, dt, windFrom, polar(grel), grel, S, false);
    updateWake(g.wake, gx, gz, g.h, gs, t, amp);
    g.pos = [gx, g.boat.y + 8.4, gz]; i++;
  }

  // Boe e porta successiva
  for (let b of v.buoys) {
    let [x, z] = b.userData.base, y = waterHeight(x, z, t, amp);
    b.position.set(x, y - .15, z); b.rotation.set(Math.sin(t * 1.3 + x) * .12 * amp, 0, Math.cos(t * 1.1 + z) * .12 * amp);
    b.userData.light.material.color.setRGB(...(Math.sin(t * 4 + x) > .2 ? [8, 3, .6] : [.6, .25, .05]));
  }
  v.gates.forEach((gate, gi) => {
    let isNext = gi === v.next && !v.done;
    gate.meshes.forEach(b => b.userData.pillar.visible = isNext);
    gate.arrow.visible = isNext;
    if (isNext) { gate.arrow.position.y = 7.5 + Math.sin(t * 3) * .6; gate.arrow.rotation.y = t * 1.5 }
    if (gate.banner) gate.banner.position.y = 8.6 + waterHeight(gate.c[0], gate.c[1], t, amp) * .3;
  });
  v.pillarMat.uniforms.uT.value = t;
  v.beams.rotation.y = t * .55;
  v.beamMat.uniforms.uI.value = lerp(.2, .75, S);

  // Fulmini
  if (S > .45 && performance.now() > v.nextStrike) { if (v.nextStrike) strike(v, T); v.nextStrike = performance.now() + 3500 + Math.random() * 6000 }
  if (v.bolt) {
    let age = (performance.now() - v.bolt.born) / 1000;
    let vis = age < .08 || (age > .14 && age < .24) || (age > .3 && age < .36);
    v.bolt.parts.forEach(p => p.visible = vis);
    if (age > .5) { v.bolt.parts.forEach(p => { p.geometry.dispose(); v.fx.remove(p) }); v.bolt.mat.dispose(); v.bolt = null }
  }
  v.flash = Math.max(0, v.flash - dt * 2.6);
  let flash = v.flash * (.6 + .4 * Math.sin(performance.now() * .09));

  // Fuochi d'artificio all'arrivo
  if (v.works) {
    for (let p of v.works.slice()) {
      let age = (performance.now() - p.userData.born) / 1000, pos = p.geometry.attributes.position, vel = p.userData.vel;
      for (let k = 0; k < pos.count; k++) { vel[k * 3 + 1] -= 6 * dt; pos.setXYZ(k, pos.getX(k) + vel[k * 3] * dt, pos.getY(k) + vel[k * 3 + 1] * dt, pos.getZ(k) + vel[k * 3 + 2] * dt); vel[k * 3] *= .985; vel[k * 3 + 2] *= .985 }
      pos.needsUpdate = true; p.material.opacity = Math.max(0, 1 - age / 1.8);
      if (age > 1.8) { p.geometry.dispose(); p.material.dispose(); v.fx.remove(p); v.works.splice(v.works.indexOf(p), 1) }
    }
    if (v.done && v.fireworksLeft > 0 && performance.now() > v.nextWork) { v.fireworksLeft--; v.nextWork = performance.now() + 450; let c = GATES[GATES.length - 1]; firework(v, T, c[0] + (Math.random() - .5) * 30, c[1] + (Math.random() - .5) * 30) }
  }

  // Atmosfera: luci, nebbia, ambiente
  for (let u of [v.skyU, v.oceanU, v.oceanFar.material.uniforms]) { u.uStorm.value = S; u.uTime.value = t; u.uFlash.value = flash }
  v.oceanU.uWaveTime.value = t; v.oceanFar.material.uniforms.uWaveTime.value = t;
  v.oceanU.uAmp.value = amp; v.oceanFar.material.uniforms.uAmp.value = amp;
  v.oceanU.uFog.value = v.oceanFar.material.uniforms.uFog.value = lerp(.0014, .0055, S);
  v.sun.intensity = lerp(3.1, .25, S) + flash * 2.5; v.sun.color.setRGB(lerp(1, .7, S), lerp(.7, .75, S), lerp(.48, .85, S));
  v.hemi.intensity = lerp(.55, .4, S) + flash * 3;
  v.hemi.color.setRGB(lerp(.62, .45, S), lerp(.7, .5, S), lerp(1, .6, S));
  v.scene.fog.color.setRGB(lerp(.83, .16, S), lerp(.53, .18, S), lerp(.42, .21, S));
  v.scene.fog.far = lerp(900, 330, S); v.scene.fog.near = lerp(120, 40, S);
  v.renderer.setClearColor(v.scene.fog.color);
  if (S > .5 && v.scene.environment !== v.envs[1]) v.scene.environment = v.envs[1];
  if ('environmentIntensity' in v.scene) v.scene.environmentIntensity = lerp(.9, .5, S) + flash;
  v.rain.visible = S > .02; v.rainU.uI.value = S * (MOBILE ? 1.3 : 1); v.rainU.uT.value = t;
  v.rainU.uWind.value.set(Math.sin(windFrom + Math.PI) * 10, -Math.cos(windFrom + Math.PI) * 10);

  // Telecamera: giro cinematografico prima del via, poi inseguimento alle spalle.
  let cam = v.camera, bh = v.heading, bx = v.x, bz = v.z, by = v.boat.y;
  if (watched?.pos) { bh = watched.h; bx = watched.pos[0]; bz = watched.pos[2]; by = watched.boat.y }
  let shake = v.shake > 0 ? (v.shake -= dt) : 0;
  let desired, look;
  if (!started) {
    let a = t * .32 + .6, rad = 15;
    desired = [bx + Math.sin(a) * rad, by + 4.2 + Math.sin(t * .5) * .8, bz + Math.cos(a) * rad];
    look = [bx, by + 2.5, bz];
  } else {
    let back = 11.5 + Math.min(3, v.speed * .15), up = 4.6 + S * .8;
    desired = [bx - Math.sin(bh) * back, by * .6 + up, bz + Math.cos(bh) * back];
    look = [bx + Math.sin(bh) * 7, by * .5 + 2.2, bz - Math.cos(bh) * 7];
  }
  let k = 1 - Math.exp(-dt * (started ? 3.2 : 1.6));
  v.camPos = v.camPos || desired.slice(); v.camLook = v.camLook || look.slice();
  for (let j = 0; j < 3; j++) { v.camPos[j] = lerp(v.camPos[j], desired[j], k); v.camLook[j] = lerp(v.camLook[j], look[j], k * 1.4) }
  let wy = waterHeight(v.camPos[0], v.camPos[2], t, amp);
  cam.position.set(v.camPos[0] + (Math.random() - .5) * shake * .6, Math.max(v.camPos[1], wy + 1.4) + (Math.random() - .5) * shake * .6, v.camPos[2]);
  cam.lookAt(v.camLook[0], v.camLook[1], v.camLook[2]);
  cam.rotateZ(-v.boat.roll * .25);
  let fov = 58 + (boosting ? 8 : 0) + Math.min(4, v.speed * .25);
  if (Math.abs(cam.fov - fov) > .05) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix() }
  // Il cielo e l'oceano seguono la telecamera; le onde restano ferme nel mondo.
  v.sky.position.copy(cam.position);
  v.oceanNear.position.set(Math.round(cam.position.x / 4) * 4, 0, Math.round(cam.position.z / 4) * 4);
  v.oceanFar.position.set(cam.position.x, 0, cam.position.z);
  // Ombre attorno alla nostra barca
  v.sun.target.position.set(bx, 0, bz); v.sun.position.set(bx + v.sunDir.x * 80, v.sunDir.y * 80 + 10, bz + v.sunDir.z * 80);
  v.sun.target.updateMatrixWorld();

  v.renderer.render(v.scene, cam);

  // Etichette dei fantasmi
  let w = v.world.clientWidth, h = v.world.clientHeight, vec = new T.Vector3();
  for (let [, g] of v.ghosts) {
    if (!g.pos) continue;
    vec.set(...g.pos).project(cam);
    let dd = Math.hypot(g.pos[0] - cam.position.x, g.pos[2] - cam.position.z);
    let visible = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1 && dd < 220;
    g.label.style.display = visible ? 'flex' : 'none';
    if (visible) { g.label.style.left = (vec.x * .5 + .5) * w + 'px'; g.label.style.top = (-vec.y * .5 + .5) * h + 'px'; g.label.style.opacity = clamp(1.4 - dd / 160, .3, 1); g.label.style.zIndex = String(1000 - Math.round(dd)) }
  }
  if (v.meTag && !v.ctx.watch) { vec.set(v.x, by + 3.2, v.z).project(cam); let ok = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1; v.meTag.style.display = ok ? 'flex' : 'none'; if (ok) { v.meTag.style.left = (vec.x * .5 + .5) * w + Math.min(90, w * .13) + 'px'; v.meTag.style.top = (-vec.y * .5 + .5) * h + 'px'; v.meTag.style.zIndex = '1001' } }
  // Freccia verso la prossima boa
  let arrow = v.world.querySelector('#sr-arrow'), gate = v.gates[v.next];
  if (arrow) {
    arrow.style.display = gate && started && !v.done ? 'block' : 'none';
    if (gate) { let a = angDiff(Math.atan2(gate.c[0] - v.x, -(gate.c[1] - v.z)), v.heading); arrow.style.transform = `rotate(${a}rad)` }
  }
  // Audio
  if (v.audio) {
    let a = v.audio, vol = sfxVolume() * (document.hidden ? 0 : 1), ct = a.ctx.currentTime;
    a.master.gain.setTargetAtTime(vol * .9, ct, .3);
    a.sea.g.gain.setTargetAtTime(.35 + S * .45 + Math.sin(t * .6) * .08, ct, .4); a.sea.f.frequency.setTargetAtTime(420 + S * 500, ct, .5);
    a.wind.g.gain.setTargetAtTime(.05 + v.speed * .012 + S * .3 + (boosting ? .15 : 0), ct, .3); a.wind.f.frequency.setTargetAtTime(500 + v.speed * 40 + S * 400 + Math.sin(t * 1.3) * 120, ct, .3);
    a.rain.g.gain.setTargetAtTime(S * .28, ct, .5);
  }
  hud(v);
}

function placeBoat(b, x, z, heading, speed, t, amp, dt, windFrom, eff, rel, S, boosting) {
  let fx = Math.sin(heading), fz = -Math.cos(heading), sx = Math.cos(heading), sz = Math.sin(heading);
  let hB = waterHeight(x + fx * 2, z + fz * 2, t, amp), hS = waterHeight(x - fx * 2, z - fz * 2, t, amp), hP = waterHeight(x - sx * .9, z - sz * .9, t, amp), hR = waterHeight(x + sx * .9, z + sz * .9, t, amp);
  let y = (hB + hS + hP + hR) / 4, pitch = Math.atan2(hB - hS, 4), roll = Math.atan2(hP - hR, 1.8);
  let windSide = Math.sign(angDiff(windFrom, heading)) || 1;
  let heel = -windSide * clamp(eff * (rel > 30 ? 1 : .3) * (.16 + S * .14) * Math.min(1, speed / 6), 0, .42);
  let k = 1 - Math.exp(-dt * 6);
  b.y = lerp(b.y || y, y, k); b.pitch = lerp(b.pitch, pitch, k); b.roll = lerp(b.roll, roll * .8 + heel, 1 - Math.exp(-dt * 3));
  b.root.position.set(x, b.y - .28, z);
  b.root.rotation.order = 'YXZ'; b.root.rotation.set(-b.pitch, -heading, b.roll);
  // la randa si apre sottovento
  let open = lerp(.12, 1.25, clamp((rel - 25) / 140, 0, 1)), target = windSide * open;
  b.boomAngle = lerp(b.boomAngle, target, 1 - Math.exp(-dt * 2.5));
  b.boomPivot.rotation.y = b.boomAngle; b.jibPivot.rotation.y = b.boomAngle * .55;
  let luffing = rel < 30 ? 1 : 0, camber = (rel < 30 ? .12 : .42) * (boosting ? 1.3 : 1);
  updateSail(b.main, camber, -windSide, luffing, t); updateSail(b.jib, camber * .8, -windSide, luffing, t + 1);
  b.flagPivot.rotation.y = angDiff(windFrom + Math.PI, heading) * -1 + Math.PI;
}

function finishRace(v, now, complete) {
  if (v.done) return;
  let m = v.r.mini; v.done = true; v.finishAt = now;
  let elapsed = complete ? Math.round(now - m.startsAt) : SAIL_MS;
  v.ctx.send({ type: 'sailFinish', key: m.sailKey, complete, progress: complete ? 1 : v.progress, elapsed }).catch(() => { });
  if (complete) { v.progress = 1; v.fireworksLeft = 9; v.nextWork = 0; v.works = v.works || [] }
  let el = document.createElement('div'); el.className = 'sr-finish';
  el.innerHTML = `<div><small class="eyebrow">${complete ? 'TRAGUARDO RAGGIUNTO' : 'TEMPO SCADUTO'}</small><h2>${complete ? 'CHE REGATA!' : 'REGATA CONCLUSA'}</h2><strong>${fmt(elapsed)}</strong><p>Tempo registrato · attendi gli altri equipaggi</p></div>`;
  setTimeout(() => { if (view === v && !v.concluded) v.world.append(el) }, complete ? 1800 : 0);
}

// Schermata "CONCLUSIONE" condivisa: appare quando arriva il penultimo, poi si passa alla classifica.
function showConclusion(world, rows, r, ctx, limit, until) {
  world.querySelector('.sp-conclude')?.remove();
  let el = document.createElement('div'); el.className = 'sp-conclude';
  let medal = ['🥇', '🥈', '🥉'];
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">REGATA TERMINATA</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(r.players[x.id]?.name || 'Equipaggio')}${x.id === ctx.uid && !ctx.watch ? ' (tu)' : ''}</b><em>${x.time !== null && x.time <= limit ? fmt(x.time) : 'Non arrivato · ' + Math.round((x.progress || 0) * 100) + '%'}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until="${until}">…</b></p></div>`;
  world.append(el);
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}

function showBanner(v, text, ms, storm) {
  let b = v.world.querySelector('#sr-banner'); if (!b) return;
  b.textContent = text; b.style.display = 'block'; b.classList.toggle('storm', !!storm);
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view === v) b.style.display = 'none' }, ms);
}

function hud(v, force) {
  if (!v?.r?.mini?.sail) return;
  let r = v.r, ctx = v.ctx, m = r.mini, d = m.sail, now = ctx.now(), started = now >= m.startsAt, app = ctx.app;
  let q = s => app.querySelector(s);
  let c = q('#sr-clock'); if (c) c.textContent = v.done ? fmt(Math.min(SAIL_MS, v.finishAt - m.startsAt)) : fmt(started ? now - m.startsAt : 0);
  let note = q('#sr-clock-note'); if (note) note.textContent = v.done ? 'ARRIVATO' : started ? (v.stormOn ? 'TEMPORALE IN CORSO' : 'IN GARA') : 'PARTENZA TRA ' + Math.max(0, Math.ceil((m.startsAt - now) / 1000)) + 's';
  let st = q('#sr-start');
  if (st) {
    let left = (m.startsAt - now) / 1000;
    st.style.display = left > -1 && left < 4 ? 'grid' : 'none';
    let s = st.querySelector('span'); if (s) s.textContent = left > 0 ? Math.ceil(left) : 'VIA!';
  }
  if (!started && !v.introShown) { v.introShown = true; showBanner(v, '⛵ Tramonto sulla baia · preparati alla partenza', 4500) }
  // classifica
  let rows = d.ids.map(id => {
    let p = id === ctx.uid && !ctx.watch ? (v.done ? 1 : v.progress) : (d.finish[id] ? 1 : r.players[id]?.cpu ? Math.min(1, Math.max(0, now - m.startsAt) * cpuPace(id, m.sailKey)) : d.progress[id] || 0);
    let fin = d.finish[id] || (id === ctx.uid && !ctx.watch && v.done ? (v.finishAt - m.startsAt) : null) || (r.players[id]?.cpu && p >= 1 ? Math.round(1 / cpuPace(id, m.sailKey)) : null);
    return { id, p, fin, me: id === ctx.uid };
  }).sort((a, b) => a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.p - a.p);
  let myPos = rows.findIndex(x => x.me) + 1;
  let set = (sel, val) => { let el = q(sel); if (el && el.textContent !== String(val)) el.textContent = val };
  set('#sr-pos', myPos + '°'); set('#sr-gates', Math.min(v.next, GATES.length) + '/' + GATES.length); set('#sr-speed', Math.round(v.speed * 1.6));
  let root = q('#sr-ranks');
  if (root && (force || !v.rankAt || performance.now() - v.rankAt > 400)) {
    v.rankAt = performance.now();
    let key = rows.map(x => x.id + ':' + Math.round(x.p * 200) + ':' + x.fin).join('|');
    if (v.rankKey !== key) {
      v.rankKey = key;
      root.innerHTML = rows.map((x, i) => `<div class="sr-rank ${x.me ? 'me' : ''}"><div class="sr-rank-top"><span class="sr-dot" style="--ink:${ctx.color(x.id)}"></span><b>${i + 1}° · ${esc(r.players[x.id]?.name || 'Equipaggio')}${x.me && !ctx.watch ? ' (tu)' : ''}</b><small>${x.fin && x.fin <= SAIL_MS ? '🏁 ' + fmt(x.fin) : x.fin ? 'Tempo scaduto' : Math.round(x.p * 100) + '%'}</small></div><div class="sr-bar"><i style="width:${x.p * 100}%"></i></div></div>`).join('');
    }
  }
  // vento
  if (v.windFrom !== undefined) {
    let a = q('#sr-wind-arrow'); if (a) a.style.transform = `rotate(${angDiff(v.windFrom + Math.PI, v.heading)}rad)`;
    let e = q('#sr-eff'); if (e) e.style.width = Math.round((v.eff || 0) * 100) + '%';
    let txt = v.rel < 30 ? 'CONTROVENTO!' : v.eff > .95 ? 'VELA PIENA!' : v.eff > .75 ? 'BUONA ANDATURA' : 'STRINGI MENO';
    set('#sr-eff-txt', txt);
  }
  let ch = q('#sr-charges'); if (ch) [...ch.children].forEach((el, i) => el.classList.toggle('on', i < v.charges));
  let bb = q('#sr-boost'); if (bb) bb.disabled = !started || v.done || v.charges < 1;
  // minimappa
  let mc = q('#sr-map');
  if (mc && (!v.mapAt || performance.now() - v.mapAt > 120)) { v.mapAt = performance.now(); drawMap(v, mc, rows) }
}

function drawMap(v, cv, rows) {
  let x = cv.getContext('2d'), W = cv.width, H = cv.height, cx = BAY_CENTER[0], cz = BAY_CENTER[1], sc = W / (BAY_RADIUS * 2.2);
  const P = (px, pz) => [W / 2 + (px - cx) * sc, H / 2 + (pz - cz) * sc];
  x.clearRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; x.beginPath(); x.arc(W / 2, H / 2, BAY_RADIUS * sc, 0, 7); x.stroke();
  x.setLineDash([8, 10]); x.strokeStyle = 'rgba(255,255,255,.35)'; x.beginPath(); PATH.forEach((p, i) => { let [a, b] = P(...p); i ? x.lineTo(a, b) : x.moveTo(a, b) }); x.stroke(); x.setLineDash([]);
  for (let [rx, rz, s] of ROCKS) { let [a, b] = P(rx, rz); x.fillStyle = '#5d5651'; x.beginPath(); x.arc(a, b, Math.max(3, s * sc), 0, 7); x.fill() }
  GATES.forEach((g, i) => {
    let [a, b] = P(...g), next = i === v.next && !v.done, passed = i < v.next;
    x.fillStyle = next ? '#ffd24a' : passed ? '#6dffcf' : 'rgba(255,140,60,.85)';
    x.beginPath(); x.arc(a, b, next ? 9 : 6, 0, 7); x.fill();
    if (next) { x.strokeStyle = 'rgba(255,210,74,.6)'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, 15 + Math.sin(performance.now() / 200) * 3, 0, 7); x.stroke() }
    x.fillStyle = '#1a1030'; x.font = '900 11px Outfit, system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i === GATES.length - 1 ? '🏁' : i + 1, a, b + .5);
  });
  for (let [id, g] of v.ghosts) { if (!g.pos) continue; let [a, b] = P(g.pos[0], g.pos[2]); x.fillStyle = v.ctx.color(id); x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill() }
  let [a, b] = P(v.x, v.z); x.save(); x.translate(a, b); x.rotate(v.heading); x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 10; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fill(); x.restore();
  if (v.windFrom !== undefined) { x.save(); x.translate(W - 34, 34); x.rotate(v.windFrom + Math.PI); x.strokeStyle = '#7ff3ff'; x.fillStyle = '#7ff3ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 16); x.lineTo(0, -10); x.stroke(); x.beginPath(); x.moveTo(0, -16); x.lineTo(6, -6); x.lineTo(-6, -6); x.fill(); x.restore(); x.fillStyle = '#bff6ff'; x.font = '800 11px Outfit, system-ui'; x.textAlign = 'center'; x.fillText('VENTO', W - 34, 64) }
}
