// Star Party · Duelli fortunati — grafica, animazioni e interfaccia.
// Le regole del torneo (sorteggio con le palline, coppie, gironi, 10 cuori, sfere magiche e spada di luce)
// restano in index.html (startDuel, duelPick, duelStep, duelSim, duelFinish...). Qui c'è solo come si vede e
// come si comanda: la simulazione condivisa e il formato dei comandi inviati sono invariati.
import { bindPad } from './touch-pad.js?v=2';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
// In verticale sul telefono l'arena viene ruotata di 90°: stessa partita, solo vista e comandi girati.
const toScreen = (v, x, y) => { let c = Math.cos(v.rot), s = Math.sin(v.rot); return [c * x - s * y, s * x + c * y] };
const toLogical = (v, x, y) => { let c = Math.cos(v.rot), s = Math.sin(v.rot); return [c * x + s * y, -s * x + c * y] };
const TALL = '(orientation:portrait) and (max-width:700px)';
const ORB_COOL = 13, BLADE_COOL = 15, BLADE_TRAIL = 8, BLADE_REACH = 76, BLADE_ARC = 1.15;

// ---------------------------------------------------------------------------------------------
// Stile
// ---------------------------------------------------------------------------------------------
const css = `
.df-wrap{--df-night:#081a24;--df-deep:#0d2a36;--df-felt:#17614c;--df-gold:#ffd36b;--df-gold2:#f2a93b;--df-ivory:#fff6e0;--df-coral:#ff6f61;--df-mint:#7ff0c8;max-width:1180px;margin:auto;color:var(--df-ivory);font-family:inherit}
.df-wrap *{box-sizing:border-box}
.df-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin:2px 4px 12px;flex-wrap:wrap}
.df-head small{display:block;font-size:.68rem;letter-spacing:.2em;font-weight:900;color:var(--df-mint)}
.df-head h1{margin:2px 0 0;font-size:clamp(1.9rem,4.4vw,3.4rem);line-height:1;letter-spacing:-.01em;background:linear-gradient(180deg,#fff7d6,var(--df-gold) 55%,var(--df-gold2));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 rgba(70,35,0,.55))}
.df-head h1 em{font-style:normal;background:linear-gradient(180deg,#d9fff0,var(--df-mint) 60%,#2fc19b);-webkit-background-clip:text;background-clip:text}
.df-head p{margin:5px 0 0;color:#bfe4d8;font-size:.92rem}
.df-chipset{display:flex;gap:6px;flex-wrap:wrap}
.df-chipset span{padding:6px 11px;border-radius:999px;font-size:.74rem;font-weight:800;background:rgba(255,211,107,.12);border:1px solid rgba(255,211,107,.4);color:#ffe9b0}
.df-table{position:relative;overflow:hidden;isolation:isolate;border-radius:28px;padding:clamp(16px,3vw,30px);background:radial-gradient(ellipse at 50% 0%,rgba(127,240,200,.22),transparent 60%),radial-gradient(ellipse at 50% 120%,rgba(255,111,97,.18),transparent 60%),linear-gradient(160deg,#103a3a,#0b2530 55%,#08161f);border:2px solid rgba(255,211,107,.5);box-shadow:0 22px 60px rgba(0,0,0,.5),inset 0 0 0 6px rgba(8,26,36,.65),inset 0 0 0 8px rgba(255,211,107,.18)}
.df-table::before{content:'';position:absolute;inset:0;z-index:-1;opacity:.5;background-image:radial-gradient(circle,rgba(255,211,107,.18) 1.2px,transparent 1.6px);background-size:26px 26px;mask-image:radial-gradient(ellipse at center,#000 30%,transparent 80%)}
.df-bulbs{position:absolute;left:14px;right:14px;height:10px;display:flex;justify-content:space-between;pointer-events:none}
.df-bulbs.top{top:8px}.df-bulbs.bottom{bottom:8px}
.df-bulbs i{width:7px;height:7px;border-radius:50%;background:#ffe9a8;box-shadow:0 0 8px #ffcf5c;animation:dfBulb 1.2s steps(2) infinite;animation-delay:calc(var(--i)*-.15s)}
@keyframes dfBulb{50%{opacity:.25;box-shadow:none}}
.df-label{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;font-size:.7rem;font-weight:900;letter-spacing:.18em;color:#08161f;background:linear-gradient(180deg,#fff0bf,var(--df-gold));box-shadow:0 3px 0 #8a5a12}
.df-table h2{margin:12px 0 4px;font-size:clamp(1.4rem,3vw,2.2rem);color:#fff6e0;text-shadow:0 3px 0 rgba(0,0,0,.35)}
.df-center{text-align:center;display:flex;flex-direction:column;align-items:center}
.df-hint{margin:0;color:#bfe4d8;font-size:.9rem}
.df-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 6px 0;color:#9fc7ba;font-size:.78rem}
.df-history{display:flex;gap:6px;flex-wrap:wrap}
.df-history span{padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)}
.df-history b{color:var(--df-gold)}

/* Ritratti */
.df-pic{position:relative;display:grid;place-items:center;width:var(--s,54px);height:var(--s,54px);border-radius:50%;flex:none;background:radial-gradient(circle at 35% 28%,#fff,var(--ink,#fff) 80%);border:3px solid var(--ink,#fff);box-shadow:0 4px 0 rgba(0,0,0,.35),0 0 0 3px rgba(8,22,31,.7);overflow:hidden}
.df-pic .avatar{width:100%!important;height:100%!important;min-width:0!important;border:0!important;box-shadow:none!important;background:transparent!important;margin:0!important}
.df-pic .avatar img{object-fit:contain}

/* Intro */
.df-intro{position:relative;min-height:clamp(430px,62vh,640px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center}
.df-intro *{animation-delay:calc(var(--t0) + var(--d,0ms))!important}
.df-spot{position:absolute;top:-20%;width:46%;height:150%;z-index:-1;background:linear-gradient(180deg,rgba(255,236,170,.35),transparent 75%);clip-path:polygon(42% 0,58% 0,100% 100%,0 100%);filter:blur(6px);animation:dfSpot 6.5s ease-in-out both}
.df-spot.l{left:-4%;transform-origin:50% 0;--r0:-24deg;--r1:14deg}.df-spot.r{right:-4%;transform-origin:50% 0;--r0:24deg;--r1:-14deg}
@keyframes dfSpot{0%{opacity:0;transform:rotate(var(--r0))}20%{opacity:1}60%{transform:rotate(var(--r1))}100%{opacity:.75;transform:rotate(0)}}
.df-dice{display:flex;gap:18px;font-size:clamp(2rem,6vw,3.4rem);filter:drop-shadow(0 6px 10px rgba(0,0,0,.5))}
.df-dice span{display:inline-block;animation:dfDice 1.3s cubic-bezier(.2,.9,.3,1.3) both}
.df-dice span:nth-child(2){--d:150ms}.df-dice span:nth-child(3){--d:300ms}
@keyframes dfDice{from{opacity:0;transform:translateY(-120px) rotate(-260deg) scale(.5)}to{opacity:1;transform:none}}
.df-intro h1{margin:0;font-size:clamp(2.6rem,8vw,5.6rem);line-height:.95;background:linear-gradient(180deg,#fffbe6,var(--df-gold) 50%,var(--df-gold2));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 5px 0 rgba(70,35,0,.6));animation:dfTitle 1s cubic-bezier(.2,1.4,.4,1) both;--d:500ms}
.df-intro h1 em{font-style:normal;background:linear-gradient(180deg,#e2fff4,var(--df-mint) 60%,#28b892);-webkit-background-clip:text;background-clip:text}
@keyframes dfTitle{from{opacity:0;transform:scale(.4) rotate(-6deg)}to{opacity:1;transform:none}}
.df-intro small{letter-spacing:.24em;font-weight:900;font-size:.72rem;color:var(--df-mint);animation:dfFade .8s both;--d:300ms}
.df-intro p{margin:0;min-height:1.4em;color:#dff5ec;font-size:1.02rem;animation:dfFade .8s both;--d:900ms}
@keyframes dfFade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.df-cards{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;max-width:900px;perspective:800px}
.df-card{position:relative;width:clamp(78px,11vw,104px);padding:10px 6px 8px;border-radius:14px;background:linear-gradient(180deg,#fff8e6,#f3dfb4);color:#2a1a08;box-shadow:0 6px 0 #8a5a12,0 12px 22px rgba(0,0,0,.4);display:flex;flex-direction:column;align-items:center;gap:6px;animation:dfDeal .8s cubic-bezier(.2,1.2,.4,1) both;--d:calc(1300ms + var(--k)*120ms)}
.df-card::before,.df-card::after{content:'🍀';position:absolute;font-size:.7rem;opacity:.7}
.df-card::before{top:4px;left:6px}.df-card::after{bottom:4px;right:6px;transform:rotate(180deg)}
.df-card strong{font-size:.74rem;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.df-card .df-pic{--s:56px}
@keyframes dfDeal{0%{opacity:0;transform:translateY(-160px) rotateY(180deg) rotate(-20deg)}60%{opacity:1}100%{opacity:1;transform:none}}
.df-facts{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;animation:dfFade .8s both;--d:2600ms}
.df-facts span{padding:7px 13px;border-radius:999px;background:rgba(8,22,31,.6);border:1px solid rgba(127,240,200,.4);font-size:.8rem;font-weight:800}
.df-track{width:min(420px,80%);height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
.df-track i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--df-mint),var(--df-gold));border-radius:inherit}

/* Urna */
.df-turn{display:flex;align-items:center;gap:10px;margin:12px 0 4px;padding:7px 16px 7px 7px;border-radius:999px;background:rgba(8,22,31,.65);border:2px solid var(--ink);font-weight:900}
.df-turn.me{background:var(--ink);color:#08161f;animation:dfPulse 1.1s ease-in-out infinite}
.df-turn .df-pic{--s:40px}
@keyframes dfPulse{50%{transform:scale(1.05);box-shadow:0 0 26px var(--ink)}}
.df-timer{color:#ffe9b0;font-weight:900;font-size:.82rem;min-height:1.2em;letter-spacing:.06em}
.df-bye{margin:6px 0;padding:6px 12px;border-radius:12px;background:rgba(127,240,200,.12);border:1px dashed rgba(127,240,200,.55);font-size:.85rem}
.df-urn{position:relative;margin:14px auto 6px;width:min(560px,100%);padding:26px 20px 30px;border-radius:50% 50% 34px 34px/58% 58% 34px 34px;background:radial-gradient(ellipse at 35% 25%,rgba(255,255,255,.28),transparent 40%),radial-gradient(ellipse at 50% 60%,rgba(127,240,200,.16),rgba(8,22,31,.55));border:3px solid rgba(255,246,224,.55);box-shadow:inset 0 -18px 40px rgba(0,0,0,.35),0 14px 0 -4px #8a5a12,0 14px 0 0 var(--df-gold2),0 26px 40px rgba(0,0,0,.45)}
.df-balls{display:flex;flex-wrap:wrap;justify-content:center;gap:clamp(8px,2vw,16px)}
.df-wrap button.df-ball{position:relative;width:clamp(54px,12vw,74px);height:clamp(54px,12vw,74px);padding:0;border-radius:50%!important;border:0!important;font-size:clamp(1.3rem,3.6vw,1.9rem);font-weight:1000;color:#2a1a08;background:radial-gradient(circle at 34% 28%,#fff 0 12%,#fff6dc 30%,#f6d58d 70%,#c98b2a)!important;box-shadow:0 6px 0 #7a4c10,0 10px 18px rgba(0,0,0,.45)!important;animation:dfBob 2.4s ease-in-out infinite;animation-delay:calc(var(--i)*-.37s);transition:transform .15s;cursor:pointer}
.df-wrap button.df-ball::after{content:'';position:absolute;inset:18% 18%;border-radius:50%;background:rgba(255,255,255,.75);z-index:-1}
.df-wrap button.df-ball span{position:relative}
.df-wrap button.df-ball:disabled{cursor:default;opacity:.8!important;filter:saturate(.75) brightness(.9)}
.df-wrap button.df-ball.picked{opacity:1!important}.df-wrap button.df-ball.picked::after{display:none}
.df-wrap button.df-ball.mine{animation:dfBob 2.4s ease-in-out infinite,dfGlow 1s ease-in-out infinite alternate}
.df-wrap button.df-ball.mine:hover{transform:translateY(-6px) scale(1.08)}
.df-wrap button.df-ball.picked{background:radial-gradient(circle at 34% 28%,#fff 0 10%,var(--ink) 55%,#0b1d26 120%)!important;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.45);animation:dfPop .5s cubic-bezier(.2,1.6,.4,1) both;filter:none}
.df-wrap button.df-ball.picked .df-pic{position:absolute;right:-10px;bottom:-8px;--s:28px;border-width:2px}
@keyframes dfBob{50%{transform:translateY(-7px)}}
@keyframes dfGlow{to{box-shadow:0 6px 0 #7a4c10,0 0 0 4px #fff3c4,0 0 28px #ffd36b!important}}
@keyframes dfPop{from{transform:scale(.4) rotate(-90deg)}to{transform:none}}
.df-roster{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:14px}
.df-roster div{display:flex;align-items:center;gap:8px;padding:5px 12px 5px 5px;border-radius:999px;background:rgba(8,22,31,.55);border:1px solid rgba(255,255,255,.14);font-size:.82rem}
.df-roster div.now{border-color:var(--ink);box-shadow:0 0 14px var(--ink)}
.df-roster .df-pic{--s:32px;border-width:2px}
.df-roster b{display:grid;place-items:center;min-width:26px;height:26px;border-radius:50%;background:var(--ink);color:#08161f;font-size:.8rem}
.df-roster b.wait{background:rgba(255,255,255,.12);color:#cfe}

/* Abbinamenti */
.df-matches{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;width:100%;margin-top:14px}
.df-match{position:relative;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:14px 12px;border-radius:22px;background:linear-gradient(90deg,color-mix(in srgb,var(--a) 30%,#0b2530),#0b2530 45%,#0b2530 55%,color-mix(in srgb,var(--b) 30%,#0b2530));border:2px solid rgba(255,211,107,.35);box-shadow:0 10px 26px rgba(0,0,0,.35);animation:dfMatch .6s cubic-bezier(.2,1.3,.4,1) both;animation-delay:calc(var(--k)*140ms)}
.df-match.now{border-color:var(--df-gold);box-shadow:0 0 0 3px rgba(255,211,107,.25),0 10px 26px rgba(0,0,0,.35)}
@keyframes dfMatch{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}
.df-side{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
.df-side strong{font-size:.9rem;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.df-side .df-pic{--s:clamp(56px,9vw,76px)}
.df-side:first-child .df-pic{animation:dfLeft .7s cubic-bezier(.2,1.3,.4,1) both}
.df-side:last-child .df-pic{animation:dfRight .7s cubic-bezier(.2,1.3,.4,1) both}
@keyframes dfLeft{from{transform:translateX(-50px)}}@keyframes dfRight{from{transform:translateX(50px)}}
.df-vs{position:relative;display:grid;place-items:center;width:62px;height:62px}
.df-vs b{font-size:1.7rem;font-weight:1000;font-style:italic;color:var(--df-gold);text-shadow:0 3px 0 #7a4c10,0 0 18px rgba(255,211,107,.7)}
.df-vs small{position:absolute;bottom:-14px;white-space:nowrap;font-size:.62rem;font-weight:900;letter-spacing:.1em;color:#bfe4d8}
.df-howto{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px;width:100%;margin:16px 0 6px;text-align:left}
.df-howto div{padding:12px;border-radius:16px;background:rgba(8,22,31,.55);border:1px solid rgba(255,255,255,.12)}
.df-howto b{display:block;font-size:.95rem;margin-bottom:3px}
.df-howto span{font-size:.8rem;color:#cfe7df;line-height:1.35}
.df-howto i{font-style:normal;font-size:1.5rem;float:left;margin:0 8px 0 0}
.df-keys{font-size:.8rem;color:#bfe4d8;margin:6px 0}
.df-ready{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;margin-top:10px}
.df-ready .tag{padding:6px 12px;border-radius:999px;font-size:.8rem;font-weight:800;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2)}
.df-ready .tag.ok{background:rgba(127,240,200,.18);border-color:var(--df-mint);color:#dfffee}

/* Risultato */
.df-win{position:relative;padding:10px 0}
.df-win .df-crown{font-size:.74rem;font-weight:900;letter-spacing:.22em;color:#08161f;background:linear-gradient(180deg,#fff0bf,var(--df-gold));padding:5px 14px;border-radius:999px;box-shadow:0 3px 0 #8a5a12}
.df-win .df-hero{margin:14px 0 4px;display:grid;place-items:center;width:clamp(120px,22vw,170px);height:clamp(120px,22vw,170px);border-radius:50%;background:radial-gradient(circle,rgba(255,211,107,.55),transparent 70%);animation:dfHero 1s cubic-bezier(.2,1.4,.4,1) both}
.df-win .df-hero .avatar{width:78%!important;height:78%!important}
@keyframes dfHero{from{transform:scale(.3) rotate(-30deg);opacity:0}}
.df-win .df-rays{position:absolute;left:50%;top:44%;width:520px;height:520px;margin:-260px 0 0 -260px;z-index:-1;background:repeating-conic-gradient(rgba(255,211,107,.16) 0 10deg,transparent 10deg 20deg);border-radius:50%;mask-image:radial-gradient(circle,#000 20%,transparent 68%);animation:dfSpin 14s linear infinite}
@keyframes dfSpin{to{transform:rotate(360deg)}}
.df-score{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;margin:10px 0}
.df-score div{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border-radius:999px;background:rgba(8,22,31,.6);border:1px solid var(--ink)}
.df-score .df-pic{--s:34px;border-width:2px}
.df-confetti{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2}
.df-confetti i{position:absolute;top:-20px;left:var(--x);width:9px;height:14px;border-radius:2px;background:var(--c);animation:dfFall var(--t) linear infinite;animation-delay:var(--d)}
@keyframes dfFall{to{transform:translateY(720px) rotate(720deg)}}

/* Partita */
.df-play{display:flex;flex-direction:column;gap:8px;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.df-hud{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center}
.df-fighter{display:flex;align-items:center;gap:9px;min-width:0;padding:6px 12px 6px 6px;border-radius:18px;background:linear-gradient(90deg,color-mix(in srgb,var(--ink) 35%,#0b2530),#0b2530);border:2px solid var(--ink);box-shadow:0 6px 16px rgba(0,0,0,.35)}
.df-fighter.r{flex-direction:row-reverse;padding:6px 6px 6px 12px;background:linear-gradient(270deg,color-mix(in srgb,var(--ink) 35%,#0b2530),#0b2530);text-align:right}
.df-fighter .df-pic{--s:46px}
.df-fighter.me{box-shadow:0 0 0 2px rgba(255,246,224,.85),0 6px 16px rgba(0,0,0,.35)}
.df-fighter>div{min-width:0;flex:1}
.df-fighter strong{display:block;font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.df-fighter strong em{font-style:normal;font-size:.62rem;padding:1px 6px;border-radius:99px;background:var(--ink);color:#08161f;margin:0 4px;vertical-align:2px}
.df-hp{display:flex;gap:3px;margin-top:4px;align-items:center}
.df-fighter.r .df-hp{flex-direction:row-reverse}
.df-hp i{flex:1;max-width:16px;height:12px;border-radius:4px;background:rgba(255,255,255,.12);transition:background .2s,transform .2s}
.df-hp i.on{background:linear-gradient(180deg,#ffb3a8,var(--df-coral));box-shadow:0 0 6px rgba(255,111,97,.6)}
.df-hp i.lost{animation:dfLost .5s ease-out}
@keyframes dfLost{0%{transform:scale(1.6);background:#fff}100%{transform:none}}
.df-hp b{font-size:.74rem;min-width:30px;text-align:center;color:#ffd1ca}
.df-fighter.hit{animation:dfShake .35s}
@keyframes dfShake{25%{transform:translateX(-5px)}50%{transform:translateX(5px)}75%{transform:translateX(-3px)}}
.df-clock{display:grid;place-items:center;min-width:92px;padding:5px 12px;border-radius:16px;background:linear-gradient(180deg,#123c44,#08161f);border:2px solid rgba(255,211,107,.6);box-shadow:0 6px 16px rgba(0,0,0,.35)}
.df-clock small{font-size:.56rem;font-weight:900;letter-spacing:.14em;color:var(--df-mint);white-space:nowrap}
.df-clock b{font-size:1.6rem;line-height:1.05;color:#fff0c0;font-variant-numeric:tabular-nums}
.df-clock.hurry b{color:#ff8a7d;animation:dfPulse .6s ease-in-out infinite;--ink:#ff6f61}
.df-body{display:grid;grid-template-columns:1fr;justify-items:center;gap:8px}
.df-arena{position:relative;width:min(100%,calc((100vh - 250px)*5/3));width:min(100%,calc((100dvh - 250px)*5/3));min-width:min(100%,480px);aspect-ratio:5/3;border-radius:22px;overflow:hidden;background:#081a24;box-shadow:0 18px 44px rgba(0,0,0,.5),0 0 0 2px rgba(255,211,107,.45);touch-action:none}
.df-arena.tall{aspect-ratio:3/5;width:min(100%,calc((100vh - 270px)*3/5));width:min(100%,calc((100dvh - 270px)*3/5));min-width:0}
.df-arena canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:crosshair}
.df-count{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:3}
.df-count span{font-size:clamp(3.5rem,14vw,8rem);font-weight:1000;color:#fff3c4;text-shadow:0 6px 0 #7a4c10,0 0 40px rgba(255,211,107,.8);animation:dfCount 1s ease-out both}
.df-count span.go{color:var(--df-mint);text-shadow:0 6px 0 #0d5b45,0 0 40px rgba(127,240,200,.8)}
.df-count span.ko{color:#ff8a7d;text-shadow:0 6px 0 #7a1f16,0 0 40px rgba(255,111,97,.8);font-size:clamp(3rem,11vw,6.5rem)}
@keyframes dfCount{from{transform:scale(2.2);opacity:0}25%{transform:scale(1);opacity:1}}
.df-notice{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:3;padding:5px 14px;border-radius:999px;font-weight:900;font-size:.82rem;background:rgba(8,22,31,.75);border:1px solid #ffe08a;color:#fff0b8;pointer-events:none;white-space:nowrap}
.df-notice:empty{display:none}
.df-spect{position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:3;padding:4px 12px;border-radius:999px;font-size:.72rem;font-weight:800;background:rgba(8,22,31,.7);border:1px solid rgba(255,255,255,.25);pointer-events:none}
.df-help{margin:0;text-align:center;font-size:.78rem;color:#a9cfc2}
.df-help kbd{display:inline-block;padding:1px 6px;border-radius:5px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.25);font:inherit;font-weight:800;font-size:.72rem}
.df-modechip{font-size:.64rem;font-weight:900;color:#08161f;background:var(--df-gold);padding:2px 8px;border-radius:99px;margin-top:2px;white-space:nowrap}
html.df-lock,html.df-lock body{overflow:hidden!important;overscroll-behavior:none}
.df-full{position:fixed;inset:0;z-index:90;max-width:none;margin:0;padding:max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));background:radial-gradient(ellipse at 50% 0,#14404a,#081a24 70%);overflow:hidden;gap:6px;overscroll-behavior:none}
.df-full .df-help{display:none!important}
.df-full .df-body{flex:1;min-height:0;align-content:center}
.df-full .df-arena{aspect-ratio:auto!important;min-width:0!important;max-width:none!important;border-radius:16px}
.df-full.land .df-body{grid-template-columns:1fr auto 1fr!important;grid-template-areas:"move arena aim"!important;align-items:center;justify-items:center;gap:8px}
.df-full.port .df-body{grid-template-columns:1fr 1fr!important;grid-template-areas:"arena arena" "move aim"!important;align-items:center;justify-items:center;row-gap:12px}
.df-full .df-arena{grid-area:arena}
.df-full .df-pad{width:var(--pad)!important;height:var(--pad)!important}
.df-full .df-hud{gap:6px}.df-full .df-fighter{padding:3px 8px 3px 3px;border-radius:14px;gap:6px}.df-full .df-fighter.r{padding:3px 3px 3px 8px}.df-full .df-fighter .df-pic{--s:34px;border-width:2px}.df-full .df-fighter strong{font-size:.74rem}.df-full .df-hp{margin-top:2px;gap:2px}.df-full .df-hp i{height:8px}
.df-full .df-clock{padding:2px 10px;min-width:70px}.df-full .df-clock b{font-size:1.15rem}.df-full .df-clock small{font-size:.5rem}
.df-full .df-notice{white-space:normal;max-width:90%;text-align:center;font-size:.72rem}
.df-full.land .df-wrap,.df-full.land button.df-swap{font-size:.72rem}
.df-full button.df-swap{min-width:0!important;padding:7px 10px!important}
.df-pad,.df-swap{display:none}
.df-padbox{display:none;flex-direction:column;align-items:center;gap:6px}
.df-padbox>span{font-size:.6rem;font-weight:900;letter-spacing:.14em;color:#bfe4d8}
.df-pad{position:relative;width:var(--pad,132px);height:var(--pad,132px);border-radius:50%;touch-action:none;background:radial-gradient(circle,rgba(127,240,200,.12),rgba(8,22,31,.6) 70%);border:2px solid rgba(127,240,200,.5);box-shadow:inset 0 0 22px rgba(0,0,0,.45),0 0 0 6px rgba(127,240,200,.08)}
.df-pad.aim{border-color:rgba(255,211,107,.6);background:radial-gradient(circle,rgba(255,211,107,.12),rgba(8,22,31,.6) 70%);box-shadow:inset 0 0 22px rgba(0,0,0,.45),0 0 0 6px rgba(255,211,107,.08)}
.df-pad.aim.on{box-shadow:inset 0 0 22px rgba(0,0,0,.45),0 0 0 6px rgba(255,211,107,.3),0 0 26px rgba(255,211,107,.6)}
.df-pad .df-stick{position:absolute;left:50%;top:50%;width:42%;height:42%;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;background:radial-gradient(circle at 35% 30%,#fff,#bff5e2 40%,#2fb894);box-shadow:0 4px 10px rgba(0,0,0,.45)}
.df-pad.aim .df-stick{background:radial-gradient(circle at 35% 30%,#fff,#ffe7a6 40%,#e3962b)}
.df-wrap button.df-swap{align-items:center;justify-content:center;gap:6px;min-width:120px;padding:8px 12px;border-radius:16px!important;border:2px solid #fff3c4!important;font-weight:900;font-size:.82rem;color:#08161f!important;background:linear-gradient(180deg,#fff0bf,var(--df-gold) 60%,var(--df-gold2))!important;box-shadow:0 5px 0 #7a4c10,0 10px 18px rgba(0,0,0,.4)!important;touch-action:manipulation}
.df-wrap button.df-swap.blade{background:linear-gradient(180deg,#e2fff4,var(--df-mint) 60%,#28b892)!important;box-shadow:0 5px 0 #0d5b45,0 10px 18px rgba(0,0,0,.4)!important}
.df-wrap button.df-swap:active{transform:translateY(3px)}
.df-touch .df-padbox,.df-touch .df-swap{display:flex}
.df-touch .df-pad{display:block}
.df-touch .df-help.pc{display:none}
.df-help.touch{display:none}.df-touch .df-help.touch{display:block}
.df-touch .df-body{grid-template-columns:1fr 1fr;grid-template-areas:"arena arena" "move aim";align-items:center}
.df-touch .df-arena{grid-area:arena;width:100%;min-width:0}
.df-touch .df-arena.tall{width:min(100%,calc((100vh - 290px)*3/5));width:min(100%,calc((100dvh - 290px)*3/5))}
.df-touch .df-padbox.move{grid-area:move}.df-touch .df-padbox.aimbox{grid-area:aim}
@media(orientation:landscape) and (max-height:560px){
 .df-wrap .df-head{display:none}
 .df-play{gap:5px}
 .df-hud{gap:6px}.df-fighter{padding:3px 8px 3px 3px;border-radius:14px}.df-fighter.r{padding:3px 3px 3px 8px}.df-fighter .df-pic{--s:32px;border-width:2px}.df-fighter strong{font-size:.76rem}.df-hp{margin-top:2px}.df-hp i{height:8px}
 .df-clock{padding:2px 10px;min-width:74px}.df-clock b{font-size:1.15rem}.df-clock small{font-size:.5rem}
 .df-arena{width:min(100%,calc((100vh - 62px)*5/3));width:min(100%,calc((100dvh - 62px)*5/3));min-width:0;border-radius:16px}
 .df-help{display:none!important}
 .df-touch .df-body{grid-template-columns:minmax(96px,1fr) auto minmax(96px,1fr);grid-template-areas:"move arena aim";gap:6px}
 .df-touch .df-arena{width:min(calc(100vw - 230px),calc((100vh - 62px)*5/3));width:min(calc(100vw - 230px),calc((100dvh - 62px)*5/3))}
 .df-pad{--pad:clamp(92px,28vh,128px)}
 .df-wrap button.df-swap{min-width:0;font-size:.72rem;padding:6px 8px}
}
@media(orientation:portrait) and (max-width:620px){
 .df-wrap .df-head{margin-bottom:6px}.df-wrap .df-head h1{font-size:1.7rem}.df-wrap .df-head p{display:none}
 .df-table{border-radius:20px;padding:14px 10px}
 .df-fighter{padding:4px 8px 4px 4px;gap:6px}.df-fighter.r{padding:4px 4px 4px 8px}.df-fighter strong em{display:none}.df-fighter strong{font-size:.7rem!important}.df-fighter .df-pic{--s:36px;border-width:2px}.df-fighter strong{font-size:.76rem}.df-hp{gap:2px}.df-hp i{height:9px}.df-hp b{display:none}
 .df-clock{min-width:66px;padding:3px 8px}.df-clock b{font-size:1.25rem}
 .df-arena{min-width:0;border-radius:16px}
 .df-pad{--pad:clamp(118px,36vw,150px)}
 .df-touch .df-body{row-gap:14px}
}
`;

function ensureStyle() {
  if (document.getElementById('df-style')) return;
  let st = document.createElement('style'); st.id = 'df-style'; st.textContent = css; document.head.append(st);
}

// ---------------------------------------------------------------------------------------------
// Schermate fisse (intro, urna, abbinamenti, risultato)
// ---------------------------------------------------------------------------------------------
function pic(ctx, p, size) { return '<span class="df-pic" style="--ink:' + ctx.color(p.id) + (size ? ';--s:' + size + 'px' : '') + '">' + ctx.avatar(p) + '</span>' }
function bulbs(n = 24) { let s = Array.from({ length: n }, (_, i) => '<i style="--i:' + i + '"></i>').join(''); return '<div class="df-bulbs top">' + s + '</div><div class="df-bulbs bottom">' + s + '</div>' }

function head(r, ctx) {
  let m = r.mini;
  if (m.boardDuel) return '<header class="df-head"><div><small>STAR PARTY · CASELLA DUELLO</small><h1>Duello <em>stellare</em></h1><p>Sfida di abilità · ' + (m.practice ? 'PROVA · nessun premio' : esc(ctx.stakeLabel(m)) + ' per concorrente') + '</p></div></header>';
  let d = m.duel, g = d.groups[d.groupIndex] || d.groups.at(-1), last = g.base + g.ids.length - 1;
  return '<header class="df-head"><div><small>STAR PARTY · TORNEO DELLA FORTUNA</small><h1>Duelli <em>fortunati</em></h1><p>Ogni pallina pescata decide un avversario. Chi vince sale, chi perde gioca per i posti più bassi.</p></div><div class="df-chipset"><span>🎱 Sorteggio ' + d.wave + '</span><span>' + (g.base === 1 ? '🏆 Girone del titolo' : '🎖️ Girone dei piazzamenti') + '</span><span>Posti ' + g.base + '–' + last + '</span></div></header>';
}

function foot(r) {
  let d = r.mini.duel, finished = Object.keys(d.places).length;
  let hist = d.history.slice(-4).map(h => '<span>🏆 <b>' + esc(r.players[h.winner]?.name || '') + '</b> batte ' + esc(r.players[h.loser]?.name || '') + '</span>').join('');
  return '<footer class="df-foot"><span>' + d.history.length + (d.history.length === 1 ? ' duello concluso' : ' duelli conclusi') + ' · ' + finished + (finished === 1 ? ' piazzamento definitivo' : ' piazzamenti definitivi') + '</span><div class="df-history">' + hist + '</div></footer>';
}

function howTo() {
  return '<div class="df-howto"><div><i>🔮</i><b>Sfere magiche</b><span>Colpiscono a distanza: 2 cuori a sfera.</span></div><div><i>⚔️</i><b>Spada di luce</b><span>Da vicino, 2 cuori. Se manchi resti stordito per 2 secondi.</span></div><div><i>❤️</i><b>10 cuori · 45 s</b><span>Vince chi azzera l’avversario o chi ha più cuori allo scadere.</span></div></div>';
}

function matchCard(r, ctx, pair, k, now) {
  let [a, b] = pair.ids.map(id => r.players[id]);
  return '<article class="df-match' + (now ? ' now' : '') + '" style="--a:' + ctx.color(a.id) + ';--b:' + ctx.color(b.id) + ';--k:' + k + '"><div class="df-side">' + pic(ctx, a) + '<strong>' + esc(a.name) + '</strong></div><div class="df-vs"><b>VS</b><small>🎱 ' + pair.num + '</small></div><div class="df-side">' + pic(ctx, b) + '<strong>' + esc(b.name) + '</strong></div></article>';
}

function introView(r, ctx) {
  let d = r.mini.duel, key = 'intro:' + r.code + ':' + r.round + ':' + d.introAt;
  if (ctx.app.querySelector('#duelIntro')?.dataset.key === key) return;
  let elapsed = clamp(ctx.now() - d.introAt, 0, 6500);
  ctx.app.innerHTML = '<section class="df-wrap"><div class="df-table df-intro" id="duelIntro" data-key="' + esc(key) + '" style="--t0:-' + elapsed + 'ms">' + bulbs() +
    '<div class="df-spot l"></div><div class="df-spot r"></div><div class="df-dice"><span>🎲</span><span>🍀</span><span>🎲</span></div>' +
    '<div><small>STAR PARTY · TORNEO DELLA FORTUNA</small><h1>Duelli <em>fortunati</em></h1></div><p id="duelIntroCaption">Le luci si accendono sull’arena…</p>' +
    '<div class="df-cards">' + r.order.map((id, i) => '<div class="df-card" style="--k:' + i + '">' + pic(ctx, r.players[id]) + '<strong>' + esc(r.players[id].name) + '</strong></div>').join('') + '</div>' +
    '<div class="df-facts"><span>👥 ' + r.order.length + ' concorrenti</span><span>🎱 Coppie pescate dall’urna</span><span>🏆 Tutti i piazzamenti in palio</span></div>' +
    '<div class="df-track"><i id="duelIntroProgress"></i></div></div></section>';
}

function drawView(r, ctx) {
  let m = r.mini, d = m.duel, a = d.draw, id = a.ids[a.turn], myTurn = id === ctx.uid && !ctx.isCpu();
  let pickedBy = new Map(Object.entries(a.picks).map(([pid, p]) => [p.index, pid]));
  let who = r.players[id];
  let markup = '<div class="df-center"><span class="df-label">🎱 L’URNA DELLA FORTUNA</span><h2>' + (myTurn ? 'Tocca a te: pesca una pallina!' : 'Si pescano le palline') + '</h2><p class="df-hint">Due palline con lo stesso numero formano una coppia.</p>' +
    (who ? '<div class="df-turn' + (myTurn ? ' me' : '') + '" style="--ink:' + ctx.color(id) + '">' + pic(ctx, who) + '<span>' + (myTurn ? 'Scegli una pallina' : esc(who.name) + ' sta pescando…') + '</span></div>' : '') +
    '<div class="df-timer" id="duelDrawTimer"></div>' + (a.bye ? '<div class="df-bye">✨ ' + esc(r.players[a.bye].name) + ' passa direttamente al turno successivo</div>' : '') +
    '<div class="df-urn"><div class="df-balls">' + a.balls.map((num, i) => {
      let owner = pickedBy.get(i);
      if (owner) return '<button class="df-ball picked" disabled style="--i:' + i + ';--ink:' + ctx.color(owner) + '"><span>' + num + '</span>' + pic(ctx, r.players[owner]) + '</button>';
      return '<button class="df-ball' + (myTurn ? ' mine' : '') + '" style="--i:' + i + '" data-action="duelPick" data-index="' + i + '" ' + (myTurn ? '' : 'disabled') + ' aria-label="Pallina ' + (i + 1) + '"><span>?</span></button>';
    }).join('') + '</div></div>' +
    '<div class="df-roster">' + a.ids.map(pid => '<div class="' + (pid === id ? 'now' : '') + '" style="--ink:' + ctx.color(pid) + '">' + pic(ctx, r.players[pid]) + '<span>' + esc(r.players[pid].name) + '</span>' + (a.picks[pid] ? '<b>' + a.picks[pid].num + '</b>' : '<b class="wait">' + (pid === id ? '…' : '–') + '</b>') + '</div>').join('') + '</div></div>';
  return markup;
}

function pairView(r, ctx) {
  let m = r.mini, d = m.duel;
  if (!m.boardDuel) return '<div class="df-center"><span class="df-label">⚔️ GLI ABBINAMENTI</span><h2>Le coppie sono pronte!</h2><p class="df-hint">Ogni sfida si gioca a turno, in ordine di pallina.</p><div class="df-matches">' + d.matches.map((p, k) => matchCard(r, ctx, p, k, false)).join('') + '</div>' + howTo() + '</div>';
  let pair = d.matches[d.matchIndex], mine = pair.ids.includes(ctx.uid) && !ctx.isCpu(), ready = m.boardDuel.ready || {};
  return '<div class="df-center"><span class="df-label">⚔️ SFIDA VS · COME SI GIOCA</span><h2>Duello stellare</h2><div class="df-matches">' + d.matches.map((p, k) => matchCard(r, ctx, p, k, false)).join('') + '</div>' + howTo() +
    '<p class="df-keys"><b>PC:</b> WASD o frecce per muoverti, mouse per mirare, clic o SPAZIO per lanciare, Q per cambiare arma.<br><b>Telefono e tablet:</b> pad sinistro per muoverti; sposta il pad destro per mirare e lanciare, rilascialo per smettere. Il pulsante giallo cambia arma.</p>' +
    '<p class="df-hint">Si parte quando siete pronti entrambi, oppure dopo 25 secondi, con il conto alla rovescia.</p>' +
    '<div class="df-ready">' + pair.ids.map(id => { let ok = r.players[id].cpu || ready[id]; return '<span class="tag' + (ok ? ' ok' : '') + '">' + esc(r.players[id].name) + ' · ' + (ok ? '✓ Pronto' : 'In attesa') + '</span>' }).join('') +
    (mine ? '<button class="primary" data-action="boardDuelReady" ' + (ready[ctx.uid] ? 'disabled' : '') + '>' + (ready[ctx.uid] ? '✓ Sei pronto!' : '✓ Sono pronto!') + '</button>' : '<span class="df-hint">Guarda la sfida tra i due concorrenti.</span>') +
    ctx.practiceButton() + '</div><small class="practice-note">Allenamento senza premi · Host: ' + esc(ctx.hostName) + '</small></div>';
}

function confetti() {
  let cols = ['#ffd36b', '#7ff0c8', '#ff6f61', '#9ad0ff', '#fff6e0'];
  return '<div class="df-confetti">' + Array.from({ length: 28 }, (_, i) => '<i style="--x:' + ((i * 37 + 5) % 100) + '%;--c:' + cols[i % 5] + ';--t:' + (2.4 + (i % 5) * .5) + 's;--d:-' + ((i * .31) % 3).toFixed(2) + 's"></i>').join('') + '</div>';
}

function recapView(r, ctx) {
  let m = r.mini, d = m.duel, l = d.last;
  if (m.boardDuel && m.practice) return '<div class="df-center df-win"><span class="df-crown">PROVA TERMINATA</span><h2>Bel riscaldamento!</h2><p class="df-hint">Nessun premio assegnato. Si torna alla schermata Pronto.</p></div>';
  let score = l ? '<div class="df-score">' + l.hp.map(p => '<div style="--ink:' + ctx.color(p.id) + '">' + pic(ctx, r.players[p.id]) + '<span>' + esc(r.players[p.id].name) + ' · ❤️ ' + p.hp + '/10</span></div>').join('') + '</div>' : '';
  if (m.boardDuel && d.tie) return '<div class="df-center df-win"><span class="df-crown">PAREGGIO</span><h2>Nessun vincitore!</h2>' + score + '<p class="df-hint">' + (ctx.stakeAsset(m) === 'stars' ? 'Stelle restituite a entrambi.' : 'Monete restituite a entrambi.') + ' Ritorno al tabellone…</p></div>';
  let w = r.players[l.winner];
  return '<div class="df-center df-win">' + confetti() + '<div class="df-rays"></div><span class="df-crown">✦ VINCE IL DUELLO ✦</span><div class="df-hero">' + ctx.livingAvatar(w) + '</div><h2>' + esc(w.name) + '</h2>' + score +
    '<p class="df-hint">' + (m.boardDuel ? 'Premio: ' + esc(ctx.stakeLabel(m, true)) + '. Ritorno al tabellone…' : 'Il torneo continua…') + '</p></div>';
}

function screenView(r, ctx) {
  let m = r.mini, d = m.duel, stage = m.stage, a = d.draw;
  let key = r.code + ':' + m.seed + ':' + d.wave + ':' + d.groupIndex + ':' + stage + ':' + (stage === 'duelDraw' ? a.turn : stage === 'duelRecap' ? d.matchIndex + ':' + d.history.length : 0) + (m.boardDuel && stage === 'duelPair' ? ':' + JSON.stringify(m.boardDuel.ready || {}) + ':' + !!m.practice : '');
  if (ctx.app.querySelector('#duelScreen')?.dataset.key === key) return;
  let body = stage === 'duelDraw' ? drawView(r, ctx) : stage === 'duelPair' ? pairView(r, ctx) : recapView(r, ctx);
  ctx.app.innerHTML = '<section class="df-wrap" id="duelScreen" data-key="' + esc(key) + '">' + head(r, ctx) + '<div class="df-table">' + bulbs() + body + '</div>' + (m.boardDuel ? '' : foot(r)) + '</section>';
}

// ---------------------------------------------------------------------------------------------
// Partita: arena su canvas
// ---------------------------------------------------------------------------------------------
let play = null;

export function duelDispose() {
  if (!play) return;
  let v = play; play = null;
  cancelAnimationFrame(v.raf); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  document.documentElement.classList.remove('df-lock');
}

export function duelView(r, ctx) {
  ensureStyle();
  let m = r.mini, stage = m.stage;
  if (stage === 'duelIntro') return introView(r, ctx);
  if (stage !== 'duelPlay') { duelDispose(); return screenView(r, ctx) }
  if (play && play.key === m.duelKey && play.root.isConnected) { play.r = r; play.ctx = ctx; return }
  duelDispose();
  buildPlay(r, ctx);
}

function fighterCard(r, ctx, id, side) {
  let p = r.players[id], me = id === ctx.uid;
  return '<div class="df-fighter ' + side + (me ? ' me' : '') + '" style="--ink:' + ctx.color(id) + '" data-df-fighter="' + esc(id) + '">' + pic(ctx, p) + '<div><strong>' + (me ? '<em>TU</em>' : '') + esc(p.name) + '</strong><div class="df-hp" data-df-hp="' + esc(id) + '">' + Array.from({ length: 10 }, () => '<i class="on"></i>').join('') + '<b>10</b></div></div></div>';
}

function buildPlay(r, ctx) {
  let m = r.mini, d = m.duel, pair = d.matches[d.matchIndex], active = pair.ids.includes(ctx.uid) && !ctx.isCpu();
  let touch = COARSE || ('ontouchstart' in window && navigator.maxTouchPoints > 0 && !matchMedia('(hover:hover)').matches);
  let label = m.boardDuel ? (m.practice ? 'PROVA' : 'DUELLO VS') : 'DUELLO ' + (d.matchIndex + 1) + '/' + d.matches.length + ' · 🎱 ' + pair.num;
  ctx.app.innerHTML = '<section class="df-wrap df-play' + (touch ? ' df-full' : '') + (active && touch ? ' df-touch' : '') + '" id="dfPlay">' +
    '<div class="df-hud">' + fighterCard(r, ctx, pair.ids[0], 'l') + '<div class="df-clock" id="dfClock"><small>' + esc(label) + '</small><b id="dfTime">45</b>' + (active ? '<span class="df-modechip" id="dfModeChip">🔮 Sfere magiche</span>' : '') + '</div>' + fighterCard(r, ctx, pair.ids[1], 'r') + '</div>' +
    '<div class="df-body">' +
    (active ? '<div class="df-padbox move"><div class="df-pad" id="dfMove" aria-label="Pad di movimento"><div class="df-stick"></div></div><span>MUOVITI</span></div>' : '') +
    '<div class="df-arena" id="dfArena"><canvas id="dfCanvas" aria-label="Arena della fortuna"></canvas><div class="df-count" id="dfCount"></div><div class="df-notice" id="dfNotice"></div>' + (active ? '' : '<div class="df-spect">👁 Stai guardando · il tuo turno arriverà</div>') + '</div>' +
    (active ? '<div class="df-padbox aimbox"><button class="df-swap" id="dfSwap">🔮 Sfere</button><div class="df-pad aim" id="dfAim" aria-label="Pad di mira e lancio"><div class="df-stick"></div></div><span>MIRA E LANCIA</span></div>' : '') +
    '</div>' +
    (active ? '<p class="df-help pc"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o frecce per muoverti · mira col mouse · <kbd>clic</kbd> o <kbd>SPAZIO</kbd> per lanciare · <kbd>Q</kbd> cambia arma</p><p class="df-help touch">Pad sinistro: muoviti · pad destro: mira e lancia · pulsante giallo: cambia arma</p>' : '') +
    '</section>';
  let root = ctx.app.querySelector('#dfPlay'), canvas = root.querySelector('#dfCanvas');
  let mine = (m.duelInputs?.[ctx.uid] || []).at(-1);
  let v = play = {
    key: m.duelKey, r, ctx, root, canvas, g: canvas.getContext('2d'), active, ids: pair.ids.slice(), listeners: [], raf: 0, iv: 0,
    keys: new Set(), move: { x: 0, y: 0 }, aim: ctx.uid === pair.ids[1] ? Math.PI : 0, aimAt: 0, fire: false, aimFire: false, swapUntil: 0,
    pending: [], lastMask: -1, lastTick: mine?.tick || 0, sending: false, lastSend: 0, images: new Map(), fx: [], pops: [], prev: new Map(), lastTs: 0, scale: 1,
    hud: { hp: new Map(), time: '', mode: -1, count: '', notice: '' }, anim: new Map(), bot: /duelbot/.test(location.hash)
  };
  for (let id of pair.ids) {
    let c = ctx.roster[r.players[id].char] || ctx.roster[0], img = new Image(); img.decoding = 'async';
    img.onerror = () => { if (c.marbleImg && img.src !== c.marbleImg) img.src = c.marbleImg };
    img.src = c.img || c.marbleImg; v.images.set(id, { img, icon: c.icon });
  }
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  v.full = touch;
  if (touch) document.documentElement.classList.add('df-lock');
  let resize = () => {
    if (v.full) layout(v); else { v.rot = matchMedia(TALL).matches ? -Math.PI / 2 : 0; root.querySelector('#dfArena').classList.toggle('tall', !!v.rot) }
    let b = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(b.width * dpr)), h = Math.max(1, Math.round(b.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    v.scale = (v.rot ? h : w) / ctx.W;
  };
  resize();
  if (typeof ResizeObserver === 'function') { v.ro = new ResizeObserver(() => { let b = canvas.getBoundingClientRect(); if (Math.round(b.width * 2) !== Math.round(v.lastW * 2)) { v.lastW = b.width; resize() } }); v.ro.observe(canvas) }
  on(window, 'resize', resize); on(window, 'orientationchange', () => setTimeout(resize, 120));
  if (window.visualViewport) on(window.visualViewport, 'resize', resize);
  if (active) {
    let aimAt = e => {
      let b = canvas.getBoundingClientRect(), p = v.sim?.players.find(p => p.id === ctx.uid);
      if (p) { let sx = (e.clientX - b.left) / b.width, sy = (e.clientY - b.top) / b.height, lx = v.rot ? ctx.W * (1 - sy) : sx * ctx.W, ly = v.rot ? sx * ctx.H : sy * ctx.H; v.aim = Math.atan2(ly - p.y, lx - p.x); v.aimAt = ctx.now() }
    };
    on(canvas, 'pointermove', e => { if (e.pointerType === 'mouse') aimAt(e) });
    on(canvas, 'pointerdown', e => { if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); aimAt(e); v.fire = true }, { passive: false });
    for (let t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(canvas, t, () => v.fire = false);
    let mp = root.querySelector('#dfMove'), ap = root.querySelector('#dfAim'), sw = root.querySelector('#dfSwap');
    if (mp) bindPad({ pad: mp, stick: mp.firstElementChild, on, set: (x, y) => { v.move = { x, y } } });
    if (ap) bindPad({ arrows: false,
      pad: ap, stick: ap.firstElementChild, on, tuning: { dead: .12, curve: 1 }, set: (x, y) => {
        v.aimFire = Math.hypot(x, y) > 0; if (v.aimFire) { let [lx, ly] = toLogical(v, x, y); v.aim = Math.atan2(ly, lx); v.aimAt = ctx.now() }
        ap.classList.toggle('on', v.aimFire); capture(v);
      }
    });
    if (sw) on(sw, 'pointerdown', e => { e.preventDefault(); v.swapUntil = ctx.now() + 150 }, { passive: false });
    const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'Space'];
    on(document, 'keydown', e => { if (!KEYS.includes(e.code) || e.target.closest?.('input,textarea,select')) return; e.preventDefault(); v.keys.add(e.code) });
    on(document, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => { v.keys.clear(); v.fire = false; v.aimFire = false; v.move = { x: 0, y: 0 }; v.swapUntil = 0; root.querySelector('#dfAim')?.classList.remove('on') });
  }
  let loop = ts => {
    if (play !== v || !root.isConnected) { if (play === v) duelDispose(); return }
    v.raf = requestAnimationFrame(loop);
    let dt = Math.min(.1, (ts - (v.lastTs || ts)) / 1000); v.lastTs = ts;
    try { frame(v, ts, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
  };
  v.raf = requestAnimationFrame(loop);
  // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
  v.iv = setInterval(() => { if (play !== v) return; try { if (v.bot) autopilot(v); capture(v); flush(v) } catch { } }, 25);
}

// Telefono e tablet: la partita occupa tutto lo schermo e l'arena viene misurata per entrare intera
// insieme ai pad (ai lati in orizzontale, sotto in verticale, con l'arena ruotata in altezza).
function layout(v) {
  let root = v.root, arena = root.querySelector('#dfArena'), hud = root.querySelector('.df-hud');
  let vw = window.visualViewport?.width || innerWidth, vh = window.visualViewport?.height || innerHeight, land = vw > vh;
  root.classList.toggle('land', land); root.classList.toggle('port', !land);
  let pad = v.active ? Math.round(land ? clamp(vh * .34, 84, 140) : clamp(vw * .32, 100, 150)) : 0;
  root.style.setProperty('--pad', pad + 'px');
  let hudH = hud.getBoundingClientRect().height, w, h;
  if (land) {
    let aw = vw - 20 - (pad ? 2 * (pad + 16) : 0), ah = vh - hudH - 22;
    w = Math.min(aw, ah * 5 / 3); h = w * 3 / 5; v.rot = 0;
  } else {
    let aw = vw - 16, ah = vh - hudH - (pad ? pad + 100 : 0) - 26;
    w = Math.min(aw, ah * 3 / 5); h = w * 5 / 3; v.rot = -Math.PI / 2;
  }
  w = Math.max(120, Math.floor(w)); h = Math.max(120, Math.floor(h));
  arena.style.width = w + 'px'; arena.style.height = h + 'px'; arena.classList.toggle('tall', !!v.rot);
}

// Stessa logica dei comandi di prima: maschera movimento/lancio/cambio/mira, inviata a lotti ogni 200 ms.
function capture(v) {
  let m = v.r.mini, ctx = v.ctx, now = ctx.now();
  if (!v.active || m?.stage !== 'duelPlay' || now < m.startsAt || now >= m.deadline) return;
  let k = v.keys;
  let [dx, dy] = toLogical(v, v.move.x + Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft')), v.move.y + Number(k.has('KeyS') || k.has('ArrowDown')) - Number(k.has('KeyW') || k.has('ArrowUp')));
  let moving = Math.hypot(dx, dy) > .18, manual = now - v.aimAt < 2400;
  if (moving && !manual && !v.fire && !v.aimFire && !k.has('Space')) v.aim = Math.atan2(dy, dx);
  let mask = ctx.mask(dx, dy, v.fire || v.aimFire || k.has('Space'), k.has('KeyQ') || now < v.swapUntil, v.aim), tick = Math.floor((now - m.startsAt) / ctx.DT) + 1;
  if (mask === v.lastMask && tick - v.lastTick < 12) return;
  if (tick <= v.lastTick) return;
  v.lastTick = tick; v.lastMask = mask; v.pending.push({ tick, mask });
}

async function flush(v) {
  let m = v.r.mini, ctx = v.ctx;
  if (!v.active || m?.stage !== 'duelPlay' || v.sending || ctx.now() - v.lastSend < 200 || ctx.now() > m.deadline + ctx.GRACE) return;
  let ack = new Set((m.duelInputs?.[ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = ctx.now();
  try { await ctx.act({ type: 'duelInput', key: v.key, inputs: batch }); v.sendFails = 0; v.sendError = '' } catch (e) { v.sendFails = (v.sendFails || 0) + 1; if (v.sendFails >= 3) { v.sendError = String(e?.message || e || 'errore'); if (!v.warned) { v.warned = 1; console.warn('Duelli fortunati: movimenti non inviati', e) } } } finally { v.sending = false }
}

// Pilota automatico per i test (#duelbot): gira attorno all'avversario e lancia.
function autopilot(v) {
  let s = v.sim; if (!s) return;
  let p = s.players.find(x => x.id === v.ctx.uid), q = s.players.find(x => x !== p); if (!p || !q) return;
  let a = Math.atan2(q.y - p.y, q.x - p.x), dist = Math.hypot(q.x - p.x, q.y - p.y), t = v.ctx.now() / 1000;
  let blade = /blade/.test(location.hash), rad = blade ? (dist > 55 ? 1 : 0) : dist > 260 ? 1 : dist < 150 ? -1 : 0;
  let [mx, my] = toScreen(v, Math.cos(a) * rad - Math.sin(a) * Math.sign(Math.sin(t * .7)), Math.sin(a) * rad + Math.cos(a) * Math.sign(Math.sin(t * .7)));
  v.move = { x: mx, y: my };
  v.aim = a; v.aimAt = v.ctx.now(); v.aimFire = Math.sin(t * 3) > -.2;
  if (p.mode !== (blade ? 1 : 0) && !p.swap) v.swapUntil = v.ctx.now() + 100;
  if (blade) v.aimFire = dist < 70 && Math.sin(t * 2) > 0;
}

// --- Arte statica dell'arena (disegnata una volta) ---
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath() }

function clover(c, x, y, s, col) {
  c.save(); c.translate(x, y); c.fillStyle = col;
  for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2 + Math.PI / 4); c.beginPath(); c.arc(0, -s * .55, s * .5, 0, TAU); c.fill(); c.restore() }
  c.lineWidth = s * .16; c.strokeStyle = col; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * .3, s * .9, s * .1, s * 1.3); c.stroke(); c.restore();
}
function star(c, x, y, R, r, n = 5) { c.beginPath(); for (let i = 0; i < n * 2; i++) { let a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? r : R; i ? c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) } c.closePath() }
function die(c, x, y, s, rot, col) {
  c.save(); c.translate(x, y); c.rotate(rot); roundRect(c, -s / 2, -s / 2, s, s, s * .22); c.fillStyle = col; c.fill(); c.fillStyle = 'rgba(8,26,36,.55)';
  for (let [px, py] of [[-.25, -.25], [.25, .25], [0, 0], [.25, -.25], [-.25, .25]]) { c.beginPath(); c.arc(px * s, py * s, s * .08, 0, TAU); c.fill() }
  c.restore();
}
function horseshoe(c, x, y, s, col) { c.save(); c.translate(x, y); c.strokeStyle = col; c.lineWidth = s * .28; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, s * .6, Math.PI * .85, Math.PI * 2.15, false); c.stroke(); c.restore() }

function stageArt(W, H) {
  let art = document.createElement('canvas'), K = 2; art.width = W * K; art.height = H * K;
  let c = art.getContext('2d'); c.scale(K, K);
  let bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#07151e'); bg.addColorStop(1, '#0d2b36'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  // Pedana: panno verde da tavolo da gioco con bordo dorato.
  c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 24; c.shadowOffsetY = 8; roundRect(c, 8, 8, W - 16, H - 16, 40); c.fillStyle = '#5a3612'; c.fill(); c.restore();
  let rim = c.createLinearGradient(0, 0, W, H); rim.addColorStop(0, '#ffe7a0'); rim.addColorStop(.35, '#d69a35'); rim.addColorStop(.6, '#ffd36b'); rim.addColorStop(1, '#a8681c');
  roundRect(c, 10, 10, W - 20, H - 20, 38); c.fillStyle = rim; c.fill();
  roundRect(c, 20, 20, W - 40, H - 40, 30); c.fillStyle = '#3b230c'; c.fill();
  let felt = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * .62); felt.addColorStop(0, '#2a8a69'); felt.addColorStop(.55, '#1a6650'); felt.addColorStop(1, '#0d3d31');
  roundRect(c, 24, 24, W - 48, H - 48, 27); c.fillStyle = felt; c.fill();
  c.save(); roundRect(c, 24, 24, W - 48, H - 48, 27); c.clip();
  // Trama a rombi del panno.
  c.strokeStyle = 'rgba(255,255,255,.035)'; c.lineWidth = 1;
  for (let x = -H; x < W + H; x += 36) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + H, H); c.stroke(); c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.stroke() }
  // Cerchi di gioco e linea di metà campo.
  c.strokeStyle = 'rgba(255,236,170,.22)'; c.lineWidth = 2; c.setLineDash([10, 10]); c.beginPath(); c.moveTo(W / 2, 30); c.lineTo(W / 2, H - 30); c.stroke(); c.setLineDash([]);
  for (let x of [W * .23, W * .77]) { c.beginPath(); c.arc(x, H / 2, 46, 0, TAU); c.strokeStyle = 'rgba(255,236,170,.25)'; c.lineWidth = 3; c.stroke(); c.beginPath(); c.arc(x, H / 2, 34, 0, TAU); c.strokeStyle = 'rgba(255,236,170,.12)'; c.lineWidth = 1; c.stroke() }
  // Simboli portafortuna negli angoli.
  clover(c, 92, 92, 26, 'rgba(127,240,200,.18)'); horseshoe(c, W - 92, 92, 34, 'rgba(255,211,107,.2)');
  die(c, 92, H - 92, 46, .3, 'rgba(255,246,224,.16)'); star(c, W - 92, H - 92, 30, 13); c.fillStyle = 'rgba(255,211,107,.2)'; c.fill();
  // Vignettatura.
  let vg = c.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  c.restore();
  roundRect(c, 24, 24, W - 48, H - 48, 27); c.strokeStyle = 'rgba(255,236,170,.45)'; c.lineWidth = 1.5; c.stroke();
  return art;
}

// Ruota della fortuna al centro: gira lentamente.
function wheelArt() {
  let R = 150, K = 2, art = document.createElement('canvas'); art.width = art.height = (R * 2 + 8) * K;
  let c = art.getContext('2d'); c.scale(K, K); c.translate(R + 4, R + 4);
  let cols = ['rgba(255,111,97,.17)', 'rgba(255,211,107,.15)', 'rgba(127,240,200,.12)', 'rgba(255,246,224,.09)'];
  for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, i * TAU / 16, (i + 1) * TAU / 16); c.closePath(); c.fillStyle = cols[i % 4]; c.fill() }
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.strokeStyle = 'rgba(255,211,107,.4)'; c.lineWidth = 4; c.stroke();
  for (let i = 0; i < 16; i++) { let a = i * TAU / 16; c.beginPath(); c.arc(Math.cos(a) * (R - 10), Math.sin(a) * (R - 10), 3, 0, TAU); c.fillStyle = 'rgba(255,246,224,.6)'; c.fill() }
  c.beginPath(); c.arc(0, 0, 44, 0, TAU); c.fillStyle = 'rgba(8,26,36,.45)'; c.fill(); c.strokeStyle = 'rgba(255,211,107,.5)'; c.lineWidth = 2; c.stroke();
  clover(c, 0, -6, 20, 'rgba(127,240,200,.55)');
  return art;
}

// Lampadine lungo il bordo dorato.
function bulbPath(W, H) {
  let pts = [], x0 = 15, y0 = 15, w = W - 30, h = H - 30, step = 28;
  for (let x = x0 + 40; x <= x0 + w - 40; x += step) pts.push([x, y0]);
  for (let y = y0 + 40; y <= y0 + h - 40; y += step) pts.push([x0 + w, y]);
  for (let x = x0 + w - 40; x >= x0 + 40; x -= step) pts.push([x, y0 + h]);
  for (let y = y0 + h - 40; y >= y0 + 40; y -= step) pts.push([x0, y]);
  return pts;
}

// --- Effetti ---
function burst(v, x, y, col, n, speed, life, size = 3) {
  for (let i = 0; i < n; i++) { let a = Math.random() * TAU, s = speed * (.4 + Math.random() * .8); v.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, col, size: size * (.6 + Math.random() * .8) }) }
}

function hexA(col, a) {
  let m = /^#([0-9a-f]{6})$/i.exec(col || ''); if (!m) return col;
  let n = parseInt(m[1], 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
}

function frame(v, ts, dt) {
  let ctx = v.ctx, r = v.r, m = r.mini, c = v.canvas, g = v.g, W = ctx.W, H = ctx.H;
  if (!g || m?.stage !== 'duelPlay' || m.duelKey !== v.key) return;
  let now = ctx.now(), sim = v.sim = ctx.sim(r, Math.min(now, m.deadline), v.active ? ctx.uid : '', v.active ? v.pending : []);
  if (!v.art) { v.art = stageArt(W, H); v.wheel = wheelArt(); v.bulbs = bulbPath(W, H) }
  if (v.rot) g.setTransform(0, -v.scale, v.scale, 0, 0, W * v.scale); else g.setTransform(v.scale, 0, 0, v.scale, 0, 0);
  let shake = v.shake > 0 ? v.shake : 0; v.shake = Math.max(0, (v.shake || 0) - dt * 30);
  if (shake) g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  g.drawImage(v.art, 0, 0, W, H);
  // Ruota centrale.
  g.save(); g.translate(W / 2, H / 2); g.rotate(ts / 9000); g.drawImage(v.wheel, -154, -154, 308, 308); g.restore();
  // Lampadine a inseguimento.
  let chase = Math.floor(ts / 140);
  for (let i = 0; i < v.bulbs.length; i++) {
    let [x, y] = v.bulbs[i], lit = (i + chase) % 4 === 0;
    g.beginPath(); g.arc(x, y, lit ? 4 : 3, 0, TAU); g.fillStyle = lit ? '#fff4c2' : 'rgba(255,224,150,.4)'; g.fill();
    if (lit) { g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fillStyle = 'rgba(255,211,107,.25)'; g.fill() }
  }

  let started = now >= m.startsAt;
  // Suoni come prima.
  if (started) {
    let p = sim.players.find(x => x.id === ctx.uid) || sim.players[0];
    if (p) ctx.sfxWatch('duel', v.key, { hp: p.hp, cool: p.cool, mode: p.mode, stun: p.stun, orbs: sim.orbs.length }, (a, b) => { if (b.hp < a.hp) ctx.sfxPlay('spark'); else if (b.stun > a.stun + 3) ctx.sfxPlay('stun'); else if (b.mode !== a.mode) ctx.sfxPlay('select'); else if (b.cool > a.cool + 2 || b.orbs > a.orbs) ctx.sfxPlay('magic', 120) });
  }

  let shown = ctx.smooth(v, sim.players, ts, sim.tick, ['x', 'y']);
  // Eventi: colpi, lanci, stordimenti.
  for (let p of sim.players) {
    let old = v.prev.get(p.id), sp = shown.find(x => x.id === p.id), ink = ctx.color(p.id);
    if (old && sim.tick >= old.tick) {
      if (p.hp < old.hp) { burst(v, sp.x, sp.y, '#ff8a7d', 18, 220, .6, 4); burst(v, sp.x, sp.y, '#fff6e0', 8, 160, .4, 3); v.pops.push({ x: sp.x, y: sp.y, t: 0, text: '-' + (old.hp - p.hp) + ' ♥' }); v.shake = Math.max(v.shake || 0, p.id === ctx.uid ? 9 : 5); hitCard(v, p.id) }
      if (p.trail > old.trail) { let a = p.aim; burst(v, sp.x + Math.cos(a) * 50, sp.y + Math.sin(a) * 50, '#fff2bd', 10, 140, .35, 3) }
      if (p.stun > old.stun + 3) burst(v, sp.x, sp.y - 30, '#fff0a0', 10, 90, .6, 3);
    }
    let own = sim.orbs.filter(o => o.owner === p.id).length;
    if (old && own > old.orbs && sim.tick >= old.tick) burst(v, sp.x + Math.cos(p.aim) * 36, sp.y + Math.sin(p.aim) * 36, ink, 8, 120, .35, 3);
    // Animazione di camminata: velocità visiva.
    let an = v.anim.get(p.id) || { x: sp.x, y: sp.y, walk: 0, speed: 0, face: p.aim };
    let vel = dt > 0 ? Math.hypot(sp.x - an.x, sp.y - an.y) / dt : 0;
    an.speed = lerp(an.speed, Math.min(1, vel / 200), .25); an.walk += dt * 14 * an.speed; an.lean = lerp(an.lean || 0, clamp(toScreen(v, sp.x - an.x, sp.y - an.y)[0] / Math.max(dt, .001) / 235, -1, 1) * .12, .2);
    if (an.speed > .4 && Math.random() < dt * 14) { let [ox, oy] = toLogical(v, (Math.random() - .5) * 20, 24); v.fx.push({ x: sp.x + ox, y: sp.y + oy, vx: (Math.random() - .5) * 20, vy: (Math.random() - .5) * 20, life: .45, max: .45, col: 'rgba(220,255,240,.5)', size: 4, dust: 1 }) }
    an.x = sp.x; an.y = sp.y; v.anim.set(p.id, an);
    v.prev.set(p.id, { hp: p.hp, trail: p.trail, stun: p.stun, orbs: own, tick: sim.tick });
  }

  // Guida di mira del giocatore locale.
  let me = shown.find(p => p.id === ctx.uid);
  if (v.active && me && me.hp > 0 && started && !sim.done) {
    g.save(); g.translate(me.x, me.y); g.rotate(v.aim);
    if (me.mode === 0) { g.setLineDash([4, 10]); g.lineDashOffset = -ts / 30; g.strokeStyle = 'rgba(200,255,240,.45)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(44, 0); g.lineTo(150, 0); g.stroke() }
    else { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, BLADE_REACH, -BLADE_ARC, BLADE_ARC); g.closePath(); g.fillStyle = 'rgba(255,236,170,.1)'; g.fill(); g.strokeStyle = 'rgba(255,236,170,.35)'; g.setLineDash([5, 7]); g.lineWidth = 2; g.stroke() }
    g.restore();
  }

  // Sfere magiche.
  for (let o of sim.orbs) {
    let ink = ctx.color(o.owner), tx = o.x - Math.cos(o.angle) * 46, ty = o.y - Math.sin(o.angle) * 46;
    let tail = g.createLinearGradient(tx, ty, o.x, o.y); tail.addColorStop(0, hexA(ink, 0)); tail.addColorStop(1, hexA(ink, .85));
    g.strokeStyle = tail; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(o.x, o.y); g.stroke();
    let glow = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, 18); glow.addColorStop(0, 'rgba(255,255,255,.95)'); glow.addColorStop(.35, hexA(ink, .9)); glow.addColorStop(1, hexA(ink, 0));
    g.fillStyle = glow; g.beginPath(); g.arc(o.x, o.y, 18, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(o.x, o.y, 5, 0, TAU); g.fill();
    if (Math.random() < .6) v.fx.push({ x: o.x, y: o.y, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, life: .3, max: .3, col: ink, size: 2.5 });
  }

  // Concorrenti, dal più lontano al più vicino.
  for (let p of shown.slice().sort((a, b) => a.y - b.y)) drawFighter(v, g, p, ts, now, started);

  // Particelle.
  for (let f of v.fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= .92; f.vy *= .92; if (f.life <= 0) continue; g.globalAlpha = clamp(f.life / f.max, 0, 1); g.fillStyle = f.col; g.beginPath(); g.arc(f.x, f.y, f.size * (f.dust ? 1 + (1 - f.life / f.max) : 1), 0, TAU); g.fill() }
  g.globalAlpha = 1; v.fx = v.fx.filter(f => f.life > 0); if (v.fx.length > 400) v.fx.splice(0, v.fx.length - 400);
  for (let p of v.pops) { p.t += dt; let k = p.t / .9; g.save(); g.translate(p.x, p.y); g.rotate(-v.rot); g.globalAlpha = clamp(1.4 - k * 1.4, 0, 1); g.font = '900 22px Outfit,system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#3a0d08'; g.strokeText(p.text, 0, -34 - k * 36); g.fillStyle = '#ffb3a8'; g.fillText(p.text, 0, -34 - k * 36); g.restore() }
  g.globalAlpha = 1; v.pops = v.pops.filter(p => p.t < .9);

  hud(v, sim, now, started);
}

function drawFighter(v, g, p, ts, now, started) {
  let ctx = v.ctx, ink = ctx.color(p.id), an = v.anim.get(p.id) || { walk: 0, speed: 0, lean: 0 }, art = v.images.get(p.id), down = p.hp <= 0;
  let bob = down ? 0 : Math.abs(Math.sin(an.walk)) * 5 * an.speed + Math.sin(ts / 420 + (p.id === v.ids[0] ? 0 : 1.7)) * 1.2;
  let squash = 1 + Math.sin(an.walk * 2) * .05 * an.speed;
  let aim = (p.id === ctx.uid && v.active ? v.aim : p.aim) + v.rot;
  g.save(); g.translate(p.x, p.y); g.rotate(-v.rot);
  // Ombra.
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 25, 26 - bob * .8, 9, 0, 0, TAU); g.fill();
  // Anello di ricarica sul pavimento.
  let max = p.mode ? BLADE_COOL : ORB_COOL;
  g.beginPath(); g.ellipse(0, 25, 32, 12, 0, 0, TAU); g.strokeStyle = hexA(ink, .5); g.lineWidth = 3; g.stroke();
  if (p.cool > 0) { g.beginPath(); g.ellipse(0, 25, 32, 12, 0, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.cool / max)); g.strokeStyle = '#fff6e0'; g.lineWidth = 3; g.stroke() }
  g.translate(0, -bob); g.rotate(an.lean || 0); g.scale(1 / squash, squash);
  if (down) { g.globalAlpha = .55; g.rotate(.5) }
  // Arma dietro o davanti a seconda della direzione.
  let behind = Math.sin(aim) < -.2;
  if (behind && !down) weapon(g, p, aim, ts);
  // Gettone del personaggio.
  let hit = p.flash > 0;
  g.save(); g.shadowColor = hit ? '#ff6f61' : hexA(ink, .8); g.shadowBlur = hit ? 24 : 12;
  g.beginPath(); g.arc(0, 0, 27, 0, TAU); let disc = g.createRadialGradient(-8, -10, 4, 0, 0, 28); disc.addColorStop(0, '#ffffff'); disc.addColorStop(.6, hexA(ink, .95)); disc.addColorStop(1, hexA(ink, .7)); g.fillStyle = disc; g.fill(); g.restore();
  g.save(); g.beginPath(); g.arc(0, 0, 23.5, 0, TAU); g.clip(); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(-24, -24, 48, 48);
  let img = art?.img;
  if (img?.complete && img.naturalWidth) { let k = Math.min(48 / img.naturalWidth, 50 / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; g.drawImage(img, -w / 2, -24, w, h) }
  else { g.font = '28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(art?.icon || '⭐', 0, 1) }
  if (hit) { g.fillStyle = 'rgba(255,80,60,' + (.25 + .25 * Math.sin(p.flash * 2)) + ')'; g.fillRect(-24, -24, 48, 48) }
  if (p.stun > 0) { g.fillStyle = 'rgba(40,50,80,.35)'; g.fillRect(-24, -24, 48, 48) }
  g.restore();
  g.beginPath(); g.arc(0, 0, 25.5, 0, TAU); g.strokeStyle = ink; g.lineWidth = 4; g.stroke();
  g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.strokeStyle = 'rgba(8,22,31,.75)'; g.lineWidth = 2; g.stroke();
  if (!behind && !down) weapon(g, p, aim, ts);
  g.restore();
  g.save(); g.translate(p.x, p.y); g.rotate(-v.rot);
  // Stordimento: stelline che girano.
  if (p.stun > 0) {
    for (let i = 0; i < 3; i++) { let a = ts / 260 + i * TAU / 3; star(g, Math.cos(a) * 22, -40 - bob + Math.sin(a) * 6, 7, 3); g.fillStyle = '#ffe58a'; g.fill(); g.strokeStyle = '#7a4c10'; g.lineWidth = 1.5; g.stroke() }
  }
  // Nome.
  let name = (v.r.players[p.id]?.name || '').slice(0, 14);
  g.font = '800 13px Outfit,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  let w = g.measureText(name).width + 14; roundRect(g, -w / 2, 34, w, 18, 9); g.fillStyle = p.id === ctx.uid ? ink : 'rgba(8,22,31,.75)'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = p.id === ctx.uid ? '#08161f' : '#fff6e0'; g.fillText(name, 0, 47); g.restore();
}

function weapon(g, p, aim, ts) {
  g.save();
  if (p.trail > 0) {
    // Fendente: la lama spazza l'arco davanti al concorrente.
    let k = 1 - p.trail / BLADE_TRAIL, a0 = aim - .95, a1 = a0 + 1.9 * Math.min(1, k * 1.6);
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 66, a0, a1); g.closePath();
    let sw = g.createRadialGradient(0, 0, 20, 0, 0, 68); sw.addColorStop(0, 'rgba(255,242,189,0)'); sw.addColorStop(1, 'rgba(255,242,189,' + (.55 * (1 - k * .6)) + ')'); g.fillStyle = sw; g.fill();
    aim = a1;
  }
  g.rotate(aim);
  if (p.mode === 1) {
    g.fillStyle = '#7a4c10'; roundRect(g, 18, -4, 10, 8, 3); g.fill();
    g.fillStyle = '#ffd36b'; roundRect(g, 26, -9, 4, 18, 2); g.fill();
    g.shadowColor = '#fff2bd'; g.shadowBlur = 16;
    let bl = g.createLinearGradient(30, 0, 58, 0); bl.addColorStop(0, '#fffbe6'); bl.addColorStop(1, '#ffe08a');
    g.fillStyle = bl; g.beginPath(); g.moveTo(30, -4); g.lineTo(54, -3); g.lineTo(60, 0); g.lineTo(54, 3); g.lineTo(30, 4); g.closePath(); g.fill();
  } else {
    g.strokeStyle = '#6b3f12'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(18, 0); g.lineTo(38, 0); g.stroke();
    g.strokeStyle = '#ffd36b'; g.lineWidth = 2; g.beginPath(); g.moveTo(30, 0); g.lineTo(36, 0); g.stroke();
    let pulse = 6 + Math.sin(ts / 140) * 1.5, ready = p.cool === 0;
    g.shadowColor = '#9ffff0'; g.shadowBlur = ready ? 18 : 6;
    g.fillStyle = ready ? '#c9fff3' : 'rgba(201,255,243,.5)'; g.beginPath(); g.arc(42, 0, pulse, 0, TAU); g.fill();
  }
  g.restore();
}

function hitCard(v, id) {
  let el = v.root.querySelector('[data-df-fighter="' + CSS.escape(id) + '"]'); if (!el) return;
  el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
}

function hud(v, sim, now, started) {
  let m = v.r.mini, ctx = v.ctx, root = v.root;
  for (let p of sim.players) {
    if (v.hud.hp.get(p.id) === p.hp) continue;
    let before = v.hud.hp.get(p.id) ?? 10; v.hud.hp.set(p.id, p.hp);
    let el = root.querySelector('[data-df-hp="' + CSS.escape(p.id) + '"]'); if (!el) continue;
    el.innerHTML = Array.from({ length: 10 }, (_, i) => '<i class="' + (i < p.hp ? 'on' : i < before ? 'lost' : '') + '"></i>').join('') + '<b>' + p.hp + '</b>';
  }
  let left = Math.max(0, Math.ceil((m.deadline - Math.max(now, m.startsAt)) / 1000)), t = String(left);
  if (v.hud.time !== t) { v.hud.time = t; root.querySelector('#dfTime').textContent = t; root.querySelector('#dfClock').classList.toggle('hurry', started && left <= 10 && !sim.done) }
  let own = sim.players.find(p => p.id === ctx.uid);
  if (own && v.active && v.hud.mode !== own.mode) {
    v.hud.mode = own.mode; let chip = root.querySelector('#dfModeChip'), sw = root.querySelector('#dfSwap');
    if (chip) chip.textContent = own.mode ? '⚔️ Spada di luce' : '🔮 Sfere magiche';
    if (sw) { sw.textContent = own.mode ? '⚔️ Spada · cambia' : '🔮 Sfere · cambia'; sw.classList.toggle('blade', !!own.mode) }
  }
  // Conto alla rovescia, VIA!, KO o tempo scaduto.
  let count = '', cls = '';
  if (!started) count = String(Math.max(1, Math.ceil((m.startsAt - now) / 1000)));
  else if (now - m.startsAt < 700) { count = 'VIA!'; cls = 'go' }
  else if (sim.done) { count = sim.players.some(p => p.hp <= 0) ? 'KO!' : 'TEMPO!'; cls = 'ko' }
  if (v.hud.count !== count) { v.hud.count = count; root.querySelector('#dfCount').innerHTML = count ? '<span class="' + cls + '">' + count + '</span>' : '' }
  let notice = own?.stun > 0 && !sim.done ? '💫 STORDITO · ' + (own.stun * ctx.DT / 1000).toFixed(1) + ' s' : '';
  if (!notice && v.sendError && !sim.done) notice = '⚠️ I tuoi movimenti non arrivano agli altri: ' + v.sendError.slice(0, 70);
  else if (!notice && started && !sim.done && now - m.startsAt > 4000) {
    // Un avversario umano da cui non arriva nessun comando da più di 4 secondi.
    let tick = Math.floor((now - m.startsAt) / ctx.DT), late = v.ids.find(id => id !== ctx.uid && !v.r.players[id]?.cpu && tick - ((m.duelInputs?.[id] || []).at(-1)?.tick || 0) > 80);
    if (late) notice = '📡 In attesa dei movimenti di ' + (v.r.players[late]?.name || 'avversario') + '…';
  }
  if (v.hud.notice !== notice) { v.hud.notice = notice; root.querySelector('#dfNotice').textContent = notice }
}
