// Star Party · Duelli fortunati — Duello western al tramonto, in prima persona.
// Le regole del torneo (sorteggio, coppie, gironi) restano in index.html; le regole del duello (slot machine,
// armi, poteri, round al meglio dei 3) stanno in duel-west.js. Qui c'è solo come si vede e come si comanda.
import { bindPad } from './touch-pad.js?v=3';
import { DW, GUNS, POWERS, GUN_LIST, POWER_LIST, OBST, SPAWN, dwYawOf, dwSees, dwRay } from './duel-west.js?v=2';
import { wearOutfit, outfitOf } from './outfit-3d.js?v=5';

const TAU = Math.PI * 2, S = 1 / 30, EYE = 1.55;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
const yawRad = i => i / DW.YAW * TAU;
// Come si usano i poteri: testi brevi per telefono (tocca) e PC (tasto E).
const HOW = {
  tnt: { kind: 'TOCCA', touch: 'Tocca POTERE: lanci la dinamite dove guardi. Scoppia dopo 1 secondo e toglie 2 cuori a chi è vicino (anche a te!). Il cerchio a terra ti mostra dove cade.', pc: 'Premi E: lanci la dinamite dove guardi (cerchio a terra). Scoppia dopo 1 s: −2 cuori a chi è vicino, anche a te.' },
  soda: { kind: 'TOCCA', touch: 'Tocca POTERE quando sei ferito: bevi e recuperi 2 cuori. Si usa una volta sola.', pc: 'Premi E quando sei ferito: +2 cuori, una volta sola.' },
  armor: { kind: 'SEMPRE ATTIVO', touch: 'Non devi fare niente: in questo round hai 6 cuori invece di 4 (i 2 gialli).', pc: 'Sempre attivo: 6 cuori invece di 4 in questo round.' },
  spurs: { kind: 'SEMPRE ATTIVO', touch: 'Non devi fare niente: corri molto più veloce. Usali per cambiare riparo e prendere l’avversario di lato.', pc: 'Sempre attivo: corri molto più veloce.' },
  shoe: { kind: 'SEMPRE ATTIVO', touch: 'Non devi fare niente: il primo colpo che ti arriva ti manca per fortuna.', pc: 'Sempre attivo: il primo colpo che ti arriva ti manca.' }
};
const howShort = k => HOW[k].pc.replace(/^(Premi E[^:]*: |Sempre attivo: )/, '');
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ---------------------------------------------------------------------------------------------
// Stile
// ---------------------------------------------------------------------------------------------
const css = `
.df-wrap{--sand:#f3d9a4;--paper:#f6e7c1;--ink:#3b200e;--wood:#6b3d1c;--wood2:#3e220f;--sun:#ff8a3d;--red:#c2412d;--gold:#ffcf5a;max-width:1180px;margin:auto;color:#fff3dc;font-family:inherit}
.df-wrap *{box-sizing:border-box}
.df-west{font-family:Rockwell,'Roboto Slab',Georgia,'Times New Roman',serif;font-weight:900;letter-spacing:.02em}
.df-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin:2px 4px 12px;flex-wrap:wrap}
.df-head small{display:block;font-size:.68rem;letter-spacing:.22em;font-weight:900;color:#ffc27a}
.df-head h1{margin:2px 0 0;font-size:clamp(1.9rem,4.4vw,3.3rem);line-height:1;color:#ffe2a8;text-shadow:0 3px 0 #7a3a12,0 6px 18px #0008}
.df-head h1 em{font-style:normal;color:#ff9a4d}
.df-head p{margin:5px 0 0;color:#f3d2a6;font-size:.92rem}
.df-chipset{display:flex;gap:6px;flex-wrap:wrap}
.df-chipset span{padding:6px 11px;border-radius:999px;font-size:.74rem;font-weight:800;background:rgba(255,190,110,.14);border:1px solid rgba(255,190,110,.45);color:#ffe2b8}
.df-table{position:relative;border-radius:22px;padding:22px 18px 20px;overflow:hidden;background:linear-gradient(180deg,#3b1f3f 0%,#8a3b3a 28%,#e5743c 52%,#f6b45a 64%,#c98a4a 64.4%,#a8683a 100%);border:6px solid #5a3214;box-shadow:inset 0 0 0 2px #a8662c,inset 0 -40px 80px #0006,0 14px 40px #0008;min-height:420px}
.df-table:before{content:'';position:absolute;left:50%;top:42%;width:min(46vw,360px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,#fff1b8 0,#ffc36a 38%,#ff8a3d 60%,transparent 70%);opacity:.55;pointer-events:none}
.df-table:after{content:'';position:absolute;left:0;right:0;top:46%;height:20%;pointer-events:none;opacity:.55;background:
linear-gradient(#2a1208,#2a1208) 4% 100%/9% 70% no-repeat,linear-gradient(#2a1208,#2a1208) 13% 100%/6% 95% no-repeat,linear-gradient(#2a1208,#2a1208) 20% 100%/11% 55% no-repeat,
linear-gradient(#2a1208,#2a1208) 70% 100%/10% 80% no-repeat,linear-gradient(#2a1208,#2a1208) 81% 100%/7% 60% no-repeat,linear-gradient(#2a1208,#2a1208) 89% 100%/9% 100% no-repeat}
.df-table>*{position:relative;z-index:1}
.df-center{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px}
.df-label{display:inline-block;padding:5px 14px;border-radius:6px;background:#3e220f;border:2px solid #c98a4a;color:#ffd79a;font-size:.72rem;letter-spacing:.2em;font-weight:900}
.df-center h2{margin:0;font-size:clamp(1.5rem,3.4vw,2.4rem);color:#fff4d6;text-shadow:0 3px 0 #6a2e10,0 0 20px #0007}
.df-hint{margin:0;color:#ffe9c8;font-size:.88rem;text-shadow:0 1px 3px #000a}
.df-pic{--s:44px;width:var(--s);height:var(--s);display:inline-grid;place-items:center;border-radius:50%;overflow:hidden;background:#2a160b;border:3px solid var(--ink,#ffcf5a);box-shadow:0 3px 10px #0007;flex:none}
.df-pic .avatar{width:100%!important;height:100%!important;border:0!important;box-shadow:none!important}
.df-turn{display:flex;align-items:center;gap:10px;padding:6px 16px 6px 6px;border-radius:999px;background:#2a160bd0;border:2px solid var(--ink);font-weight:900}
.df-turn.me{animation:dfPulse 1s ease-in-out infinite}
@keyframes dfPulse{50%{box-shadow:0 0 0 6px #ffcf5a55}}
.df-timer{font-size:.8rem;color:#ffe2b8;min-height:1.1em;text-shadow:0 1px 3px #000a}
.df-bye{padding:6px 14px;border-radius:10px;background:#fff3;font-size:.85rem}
.df-urn{padding:16px;border-radius:50% 50% 18px 18px/30% 30% 18px 18px;background:radial-gradient(ellipse at 50% 30%,#5a3a24,#2a160b);border:5px solid #1a0c05;box-shadow:inset 0 10px 30px #000a,0 10px 30px #0007;max-width:min(640px,96%)}
.df-urn:before{content:'IL CAPPELLO DELLO SCERIFFO';display:block;font-size:.62rem;letter-spacing:.24em;color:#d9a46b;margin-bottom:10px}
.df-balls{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.df-ball{--c:#c2412d;width:62px;height:62px;border-radius:50%;padding:0;border:0;cursor:pointer;display:grid;place-items:center;position:relative;color:#fff;font:900 1.25rem/1 inherit;background:radial-gradient(circle,var(--c) 0 52%,#fff 53% 56%,var(--c) 57% 100%);box-shadow:0 0 0 4px #fff inset,0 0 0 7px var(--c) inset,0 5px 0 #0007;animation:dfChip .5s calc(var(--i)*60ms) backwards}
.df-ball:nth-child(3n+1){--c:#2b6cb0}.df-ball:nth-child(3n+2){--c:#2f8f4e}
.df-ball:before{content:'';position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(#fff 0 6deg,transparent 6deg 30deg);-webkit-mask:radial-gradient(circle,transparent 0 76%,#000 77%);mask:radial-gradient(circle,transparent 0 76%,#000 77%)}
.df-ball.mine{cursor:pointer;animation:dfChip .5s calc(var(--i)*60ms) backwards,dfBob 1.2s ease-in-out infinite}
.df-ball.mine:hover{transform:translateY(-4px) scale(1.06)}
.df-ball:disabled{cursor:default}
.df-ball.picked{--c:var(--ink)}
.df-ball.picked .df-pic{--s:26px;position:absolute;right:-8px;bottom:-8px;border-width:2px}
@keyframes dfChip{from{opacity:0;transform:translateY(-30px) rotate(-90deg)}}
@keyframes dfBob{50%{transform:translateY(-3px)}}
.df-roster{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.df-roster div{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 3px;border-radius:999px;background:#2a160bc0;border:1px solid #fff2;font-size:.8rem}
.df-roster div.now{border-color:var(--ink);box-shadow:0 0 0 2px var(--ink)}
.df-roster .df-pic{--s:26px;border-width:2px}
.df-roster b{min-width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:#ffcf5a;color:#3b200e;font-size:.75rem}
.df-roster b.wait{background:#fff2;color:#fff}
.df-matches{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}
.df-match{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:6px;color:#3b200e;background:linear-gradient(#f6e7c1,#e9d29b);box-shadow:0 6px 16px #0007,inset 0 0 22px #b48a4a88;transform:rotate(calc((var(--k) - 1) * 1.4deg));animation:dfPoster .5s calc(var(--k)*120ms) backwards;position:relative}
.df-match:before{content:'SFIDA';position:absolute;top:-9px;left:50%;transform:translateX(-50%);padding:1px 10px;background:#c2412d;color:#fff;font-size:.62rem;letter-spacing:.22em;border-radius:3px}
@keyframes dfPoster{from{opacity:0;transform:translateY(20px) rotate(-8deg) scale(.85)}}
.df-side{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:84px}
.df-side strong{font-size:.86rem;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.df-side .df-pic{--ink:#3b200e;border-color:var(--a)}
.df-side:last-child .df-pic{border-color:var(--b)}
.df-vs{display:flex;flex-direction:column;align-items:center}
.df-vs b{font-size:1.6rem;color:#c2412d}
.df-vs small{font-size:.7rem;opacity:.8}
.df-howto{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;width:min(780px,100%)}
.df-howto div{padding:10px 12px;border-radius:10px;background:#2a160bd8;border:1px solid #c98a4a66;display:flex;flex-direction:column;gap:3px;text-align:left}
.df-howto i{font-style:normal;font-size:1.4rem}
.df-howto b{color:#ffcf5a}
.df-howto span{font-size:.8rem;color:#f6dcb6}
.df-powers{width:min(780px,100%);display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;padding:10px;border-radius:12px;background:#2a160bd8;border:1px solid #c98a4a66;text-align:left}
.df-powers>b{grid-column:1/-1;font-size:.7rem;letter-spacing:.2em;color:#ffcf5a}
.df-powers div{display:flex;gap:8px;align-items:flex-start;font-size:.78rem;color:#f6dcb6}
.df-powers i{font-style:normal;font-size:1.3rem}
.df-powers em{font-style:normal;font-size:.66rem;padding:1px 6px;border-radius:999px;background:#ffffff1a;color:#bfe7b0}
.df-powers em.use{background:#ffcf5a33;color:#ffcf5a}
.df-keys{margin:0;font-size:.8rem;color:#ffe9c8;max-width:760px}
.df-ready{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center}
.df-foot{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:10px 4px 0;font-size:.8rem;color:#f3d2a6}
.df-history{display:flex;flex-wrap:wrap;gap:6px}
.df-history span{padding:3px 9px;border-radius:999px;background:#ffffff12}
.df-intro{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;min-height:min(70vh,560px)}
.df-intro h1{margin:0;font-size:clamp(2.4rem,7vw,4.6rem);line-height:1;color:#ffe2a8;text-shadow:0 4px 0 #7a3a12,0 10px 30px #000a;animation:dfDrop .8s cubic-bezier(.2,1.4,.4,1) backwards}
.df-intro h1 em{font-style:normal;color:#ff9a4d}
.df-intro small{letter-spacing:.3em;font-size:.72rem;color:#ffd79a}
.df-intro p{margin:0;font-size:1rem;color:#fff0d8;text-shadow:0 2px 4px #000a}
@keyframes dfDrop{from{opacity:0;transform:translateY(-60px) scale(1.4)}}
.df-cards{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.df-card{display:flex;flex-direction:column;align-items:center;gap:5px;padding:12px 10px 9px;width:104px;border-radius:5px;color:#3b200e;background:linear-gradient(#f6e7c1,#e3c88d);box-shadow:0 6px 14px #0008;animation:dfPoster .6s calc(var(--k)*160ms + 400ms) backwards;transform:rotate(calc((var(--k) - 2) * 2deg))}
.df-card:before{content:'RICERCATO';font-size:.55rem;letter-spacing:.14em;color:#c2412d}
.df-card strong{font-size:.78rem;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.df-card .df-pic{--s:58px;border-radius:4px;border-color:#3b200e}
.df-facts{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.df-facts span{padding:5px 12px;border-radius:999px;background:#2a160bc8;font-size:.8rem}
.df-track{width:min(320px,70%);height:6px;border-radius:9px;background:#0005;overflow:hidden}
.df-track i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffcf5a,#ff8a3d);transition:width .3s linear}
.df-win .df-badge{width:120px;height:120px;display:grid;place-items:center;animation:dfDrop .7s cubic-bezier(.2,1.4,.4,1) backwards}
.df-win .df-badge svg{width:100%;height:100%;filter:drop-shadow(0 6px 10px #0009)}
.df-crown{padding:5px 14px;border-radius:6px;background:#c2412d;color:#fff;letter-spacing:.2em;font-size:.78rem}
.df-hero{width:110px;height:110px}
.df-hero .avatar{width:100%!important;height:100%!important}
.df-score{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.df-score div{display:flex;align-items:center;gap:8px;padding:4px 14px 4px 4px;border-radius:999px;background:#2a160bd0;border:2px solid var(--ink)}
.df-score .df-pic{--s:34px}
.df-confetti i{position:absolute;top:-12px;left:var(--x);width:8px;height:14px;background:var(--c);animation:dfFall var(--t) linear var(--d) infinite;opacity:.85}
@keyframes dfFall{to{transform:translateY(560px) rotate(540deg)}}

/* --- Duello 3D --- */
html.df-lock,html.df-lock body{overflow:hidden!important;overscroll-behavior:none}
.dw-play{max-width:1280px}
.dw-stage{position:relative;height:min(76vh,700px);min-height:380px;border-radius:18px;overflow:hidden;background:#2a160b;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;border:4px solid #4a2810;box-shadow:0 14px 40px #0009}
.dw-full .dw-stage{position:fixed;inset:0;z-index:60;height:100%;min-height:0;border-radius:0;border:0}
.dw-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.dw-stage.locked{cursor:none}
.dw-ui{position:absolute;inset:0;pointer-events:none;z-index:3}
.dw-top{position:absolute;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.dw-card{display:flex;align-items:center;gap:8px;padding:5px 12px 5px 5px;border-radius:12px;background:linear-gradient(#3e220fe6,#2a160be6);border:2px solid var(--ink);color:#fff3dc;min-width:0;max-width:40%}
.dw-card.r{flex-direction:row-reverse;padding:5px 5px 5px 12px;text-align:right}
.dw-card .df-pic{--s:42px}
.dw-card>div{min-width:0}
.dw-card strong{display:block;font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dw-card strong em{font-style:normal;color:#ffcf5a;margin-right:4px}
.dw-hearts{display:flex;flex-wrap:wrap;gap:2px;font-size:1rem;line-height:1;margin-top:2px}
.dw-card.r .dw-hearts{justify-content:flex-end}
.dw-hearts i{font-style:normal;transition:transform .2s,opacity .2s,filter .2s}
.dw-hearts i.off{opacity:.28;filter:grayscale(1);transform:scale(.8)}
.dw-hearts i.lost{animation:dwLost .5s}
@keyframes dwLost{40%{transform:scale(1.6)}}
.dw-kit{font-size:.72rem;color:#ffd79a;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dw-mid{display:flex;flex-direction:column;align-items:center;gap:3px;flex:none}
.dw-round{padding:3px 12px;border-radius:6px;background:#c2412d;color:#fff;font-size:.68rem;letter-spacing:.16em;font-weight:900;white-space:nowrap}
.dw-time{min-width:64px;text-align:center;padding:2px 10px;border-radius:10px;background:#2a160bd8;border:2px solid #c98a4a;font:900 1.5rem/1.1 inherit;color:#ffe2a8}
.dw-time.hurry{color:#ff6b4a;border-color:#ff6b4a;animation:dfPulse .6s infinite}
.dw-wins{display:flex;gap:10px;align-items:center;font-size:1rem}
.dw-wins span{display:flex;gap:2px}
.dw-wins i{font-style:normal;opacity:.3;filter:grayscale(1)}
.dw-wins i.on{opacity:1;filter:none}
.dw-cross{position:absolute;left:50%;top:50%;width:34px;height:34px;transform:translate(-50%,-50%);display:none}
.dw-fp .dw-cross{display:block}
.dw-cross:before,.dw-cross:after{content:'';position:absolute;background:#fff;box-shadow:0 0 3px #000}
.dw-cross:before{left:50%;top:4px;bottom:4px;width:2px;transform:translateX(-50%);-webkit-mask:linear-gradient(#000 0 35%,transparent 35% 65%,#000 65%);mask:linear-gradient(#000 0 35%,transparent 35% 65%,#000 65%)}
.dw-cross:after{top:50%;left:4px;right:4px;height:2px;transform:translateY(-50%);-webkit-mask:linear-gradient(90deg,#000 0 35%,transparent 35% 65%,#000 65%);mask:linear-gradient(90deg,#000 0 35%,transparent 35% 65%,#000 65%)}
.dw-cross.on:before,.dw-cross.on:after{background:#ff5a3c}
.dw-cross b{position:absolute;inset:-6px;opacity:0;background:linear-gradient(45deg,transparent 46%,#fff 46% 54%,transparent 54%),linear-gradient(-45deg,transparent 46%,#fff 46% 54%,transparent 54%)}
.dw-cross b.go{animation:dwMark .3s}
@keyframes dwMark{0%{opacity:1;transform:scale(.7)}100%{opacity:0;transform:scale(1.3)}}
.dw-gun{position:absolute;right:14px;bottom:14px;display:flex;flex-direction:column;align-items:flex-end;gap:4px;padding:8px 12px;border-radius:12px;background:#2a160bd0;border:2px solid #c98a4a;color:#ffe2a8}
.dw-gun b{font-size:.9rem}
.dw-ammo{display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end;max-width:170px}
.dw-ammo i{width:7px;height:18px;border-radius:4px 4px 1px 1px;background:linear-gradient(#ffe08a 0 35%,#c58a2a 35%);box-shadow:0 1px 0 #0008}
.dw-ammo i.off{background:#ffffff22}
.dw-rl{width:120px;height:5px;border-radius:4px;background:#0006;overflow:hidden;display:none}
.dw-rl.on{display:block}
.dw-rl i{display:block;height:100%;background:#ffcf5a;width:0}
.dw-pow{position:absolute;left:14px;bottom:14px;padding:8px 12px;border-radius:12px;background:#2a160bd0;border:2px solid #c98a4a;color:#ffe2a8;font-size:.85rem}
.dw-pow small{display:block;font-size:.66rem;color:#f3c48a}
.dw-slot{position:absolute;left:50%;top:50%;transform:translate(-50%,-46%);display:none;flex-direction:column;align-items:center;gap:8px;padding:14px 18px 12px;border-radius:22px 22px 14px 14px;background:linear-gradient(#b5462b,#7a2412);border:5px solid #ffcf5a;box-shadow:0 0 0 4px #5a1a0a,0 20px 50px #000b,inset 0 2px 0 #ffffff55;color:#fff;text-align:center;min-width:min(380px,86vw)}
.dw-slot.on{display:flex;animation:dfDrop .5s cubic-bezier(.2,1.4,.4,1)}
.dw-slot>small{letter-spacing:.24em;font-size:.68rem;color:#ffe2a8}
.dw-reels{display:flex;gap:10px}
.dw-reel{--cell:72px;width:128px;height:var(--cell);border-radius:10px;overflow:hidden;background:linear-gradient(#ddd,#fff 30%,#fff 70%,#ccc);border:3px solid #3b200e;box-shadow:inset 0 8px 10px #0005,inset 0 -8px 10px #0005;position:relative}
.dw-reel ul{list-style:none;margin:0;padding:0;transform:translateY(calc(var(--k,0) * var(--cell) * -1))}
.dw-reel li{height:var(--cell);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#3b200e;font-size:2rem;line-height:1}
.dw-reel li small{font-size:.66rem;font-weight:900;margin-top:3px;letter-spacing:.02em}
.dw-reel.stop{animation:dwStop .25s}
@keyframes dwStop{40%{transform:translateY(5px)}}
.dw-reel+.dw-reel{margin-left:0}
.dw-tags{display:flex;gap:10px;font-size:.62rem;letter-spacing:.2em;color:#ffe2a8}
.dw-tags span{width:128px}
.dw-res{font-size:.82rem;min-height:1.2em;color:#fff3dc}
.dw-res b{color:#ffcf5a}
.dw-foe{font-size:.76rem;color:#ffd79a;min-height:1.1em}
.dw-banner{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);text-align:center;white-space:nowrap;opacity:0;pointer-events:none}
.dw-banner b{display:block;font-size:clamp(2.6rem,9vw,6rem);line-height:1;color:#ffe2a8;text-shadow:0 5px 0 #7a2412,0 0 30px #000c}
.dw-banner small{display:block;margin-top:6px;font-size:clamp(.9rem,2.4vw,1.2rem);color:#fff;text-shadow:0 2px 6px #000}
.dw-banner.go{animation:dwBan 1.5s ease forwards}
.dw-banner.draw b{color:#fff;text-shadow:0 5px 0 #c2412d,0 0 40px #ff8a3d}
@keyframes dwBan{0%{opacity:0;transform:translate(-50%,-50%) scale(2)}12%{opacity:1;transform:translate(-50%,-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%) scale(1)}}
.dw-count{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font:900 clamp(3rem,12vw,7rem)/1 inherit;color:#ffe2a8;text-shadow:0 6px 0 #7a2412,0 0 30px #000;pointer-events:none}
.dw-hurt{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,#c2101088 100%)}
.dw-hurt.go{animation:dwHurt .55s}
.dw-hurt.luck{background:radial-gradient(ellipse at center,transparent 45%,#3fd16a88 100%)}
@keyframes dwHurt{0%{opacity:1}100%{opacity:0}}
.dw-dead{position:absolute;inset:0;pointer-events:none;opacity:0;background:#3a0b0466;transition:opacity .6s}
.dw-dead.on{opacity:1}
.dw-tag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;align-items:center;gap:5px;padding:2px 8px 2px 2px;border-radius:999px;background:#2a160bd0;border:2px solid var(--ink);font-size:.72rem;white-space:nowrap;color:#fff}
.dw-tag .df-pic{--s:22px;border-width:2px}
.dw-tag.hide{display:none}
.dw-msg{position:absolute;left:50%;bottom:120px;transform:translateX(-50%);padding:5px 14px;border-radius:999px;background:#2a160bd8;color:#ffe2a8;font-size:.8rem;white-space:nowrap;opacity:0;transition:opacity .3s}
.dw-msg.on{opacity:1}
.dw-spect{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:6px 14px;border-radius:999px;background:#2a160bd8;color:#ffe2a8;font-size:.8rem;white-space:nowrap}
.dw-help{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:5px 12px;border-radius:999px;background:#2a160bc8;color:#f6dcb6;font-size:.74rem;white-space:nowrap}
.dw-help kbd{display:inline-block;padding:0 5px;border-radius:4px;background:#fff2;border:1px solid #fff4;font:inherit;font-size:.7rem;margin:0 1px}
.dw-lockhint{position:absolute;left:50%;top:auto;bottom:64px;transform:translateX(-50%);padding:8px 16px;border-radius:12px;background:#2a160be0;border:2px solid #ffcf5a;color:#fff;font-size:.9rem;display:none}
.dw-ask .dw-lockhint{display:block}
.dw-ctrl{position:absolute;inset:0;z-index:4;pointer-events:none;display:none}
.dw-touch .dw-ctrl{display:block}
.dw-touch .dw-help,.dw-touch .dw-pow,.dw-touch .dw-lockhint{display:none!important}
.dw-pad{position:absolute;left:16px;bottom:18px;width:clamp(116px,30vmin,150px);height:clamp(116px,30vmin,150px);border-radius:50%;background:radial-gradient(circle,#ffffff14,#ffffff08 60%,#ffffff22);border:3px solid #ffe2a866;pointer-events:auto;touch-action:none}
.dw-stick{position:absolute;left:50%;top:50%;width:44%;height:44%;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3dc,#c98a4a);box-shadow:0 4px 10px #0008;pointer-events:none}
.dw-btn{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;border:3px solid #fff3dc;display:grid;place-items:center;color:#fff;font:900 .78rem/1.1 inherit;text-align:center;padding:0;box-shadow:0 6px 16px #0009;user-select:none;-webkit-user-select:none}
.dw-btn span{font-size:1.5rem;display:block}
.dw-fire{right:18px;bottom:22px;width:clamp(92px,24vmin,118px);height:clamp(92px,24vmin,118px);background:radial-gradient(circle at 35% 30%,#ff8a5c,#b5301c)}
.dw-fire.on{transform:scale(.93);filter:brightness(1.2)}
.dw-item{right:calc(clamp(92px,24vmin,118px) + 28px);bottom:20px;width:78px;height:78px;background:radial-gradient(circle at 35% 30%,#ffd27a,#b5761c)}
.dw-item.off{filter:grayscale(1);opacity:.45}
.dw-reload{right:28px;bottom:calc(clamp(92px,24vmin,118px) + 34px);width:56px;height:56px;background:radial-gradient(circle at 35% 30%,#8ab4ff,#2b5cb0);font-size:.62rem}
.dw-touch .dw-gun{right:auto;left:16px;align-items:flex-start;bottom:calc(clamp(116px,30vmin,150px) + 30px);padding:5px 10px}
.dw-touch .dw-ammo{justify-content:flex-start}
.dw-touch .dw-gun b{font-size:.75rem}
.dw-touch .dw-ammo{max-width:120px}
.dw-touch .dw-spect{bottom:auto;top:84px}
.dw-touch .dw-msg{bottom:auto;top:96px}
.dw-tip{position:absolute;left:50%;bottom:16px;transform:translate(-50%,20px);display:flex;align-items:center;gap:10px;max-width:min(520px,calc(100% - 24px));padding:9px 14px 9px 10px;border-radius:14px;background:linear-gradient(#5a2a14f2,#2a160bf2);border:2px solid #ffcf5a;box-shadow:0 10px 30px #000a;color:#fff3dc;opacity:0;transition:opacity .35s,transform .35s;pointer-events:none;z-index:5}
.dw-tip.on{opacity:1;transform:translate(-50%,0)}
.dw-tip>i{font-style:normal;font-size:2rem;line-height:1}
.dw-tip b{display:block;font-size:.9rem;color:#ffcf5a}
.dw-tip b em{font-style:normal;font-size:.62rem;margin-left:6px;padding:1px 7px;border-radius:999px;background:#ffffff22;color:#fff;letter-spacing:.08em;vertical-align:middle}
.dw-tip span{font-size:.78rem;line-height:1.3}
.dw-tip>div{flex:1;min-width:0}
.dw-touch .dw-tip{bottom:auto;top:92px;width:min(520px,calc(100% - 24px))}
.dw-slot.found .dw-reels,.dw-slot.found .dw-tags{display:none}
.dw-found{display:none;flex-direction:column;align-items:center;gap:8px}
.dw-slot.found .dw-found{display:flex}
.dw-found>b{font-size:1.15rem;letter-spacing:.14em;color:#ffcf5a;text-shadow:0 2px 0 #5a1a0a}
.dw-found>div{display:flex;gap:10px}
.dw-found>div>div{width:min(170px,40vw);padding:8px 8px 9px;border-radius:12px;background:#fff3dc;color:#3b200e;border:3px solid #3b200e;box-shadow:inset 0 -4px 0 #0002;animation:dwPop .45s cubic-bezier(.2,1.6,.4,1) backwards;display:flex;flex-direction:column;align-items:center;gap:2px}
.dw-found>div>div+div{animation-delay:.18s}
.dw-found small{font-size:.58rem;font-weight:900;letter-spacing:.18em;color:#a0522d}
.dw-found i{font-style:normal;font-size:2.4rem;line-height:1.1}
.dw-found strong{font-size:1rem;line-height:1.1}
.dw-found span{font-size:.7rem;line-height:1.25;color:#5a3418}
.dw-found em{font-style:normal;font-size:.56rem;font-weight:900;margin-top:2px;padding:2px 7px;border-radius:999px;background:#3b200e;color:#ffe2a8;letter-spacing:.06em}
.dw-found em.on{background:#3f7a2a;color:#fff}
@keyframes dwPop{0%{opacity:0;transform:scale(.4) rotate(-6deg)}100%{opacity:1;transform:none}}
.dw-gun>small,.dw-kp small{font-size:.56rem;letter-spacing:.16em;color:#f3c48a;font-weight:900}
.dw-kp{display:none;margin-top:3px;padding-top:4px;border-top:1px solid #c98a4a88;font-size:.75rem;font-weight:800;color:#fff3dc}
.dw-touch .dw-kp{display:block}
.dw-swap{animation:dwSwap .8s}
@keyframes dwSwap{0%,60%{box-shadow:0 0 0 4px #ffcf5a,0 0 24px #ffcf5a;transform:scale(1.08)}}
@media(max-height:460px){.dw-found i{font-size:1.8rem}.dw-found span{display:none}.dw-found>div>div{width:140px}}
.dw-item{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0}
.dw-item #dwItemIcon{font-size:1.7rem}
.dw-item small{font-size:.52rem;letter-spacing:.04em;line-height:1;max-width:64px}
.dw-item b{position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;border-radius:11px;background:#fff3dc;color:#7a2412;font-size:.72rem;display:grid;place-items:center;border:2px solid #7a2412}
.dw-item b:empty{display:none}
.dw-item.passive{background:radial-gradient(circle at 35% 30%,#a8d88a,#3f7a2a)}
.dw-item.ready{animation:dwReady 1s ease-in-out infinite}
@keyframes dwReady{50%{box-shadow:0 0 0 7px #ffcf5a88,0 6px 16px #0009;transform:scale(1.06)}}
.dw-luck{font-style:normal;margin-left:3px;filter:drop-shadow(0 0 4px #7dff9a)}
.dw-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#2a160be0;font-weight:900}
@media(max-width:620px),(max-height:500px){.dw-card{max-width:42%;padding:3px 8px 3px 3px}.dw-card.r{padding:3px 3px 3px 8px}.dw-card .df-pic{--s:30px}.dw-card strong{font-size:.72rem}.dw-hearts{font-size:.68rem;gap:1px}.dw-kit{font-size:.62rem}.dw-time{font-size:1.1rem;min-width:48px}.dw-round{font-size:.58rem;padding:2px 8px}.dw-reel{--cell:58px;width:104px}.dw-reel li{font-size:1.6rem}.dw-tags span{width:104px}.dw-slot{padding:10px 12px}}
@media(max-height:460px){.dw-top{top:6px}.dw-slot{transform:translate(-50%,-50%) scale(.82)}}
@media(max-width:700px){.df-howto{grid-template-columns:1fr}.df-table{padding:16px 10px;min-height:360px}}
`;

function ensureStyle() {
  if (document.getElementById('df-style-west')) return;
  document.getElementById('df-style')?.remove();
  let st = document.createElement('style'); st.id = 'df-style-west'; st.textContent = css; document.head.append(st);
}

// ---------------------------------------------------------------------------------------------
// Schermate fisse (intro, sorteggio, abbinamenti, risultato)
// ---------------------------------------------------------------------------------------------
function pic(ctx, p, size) { return '<span class="df-pic" style="--ink:' + ctx.color(p.id) + (size ? ';--s:' + size + 'px' : '') + '">' + ctx.avatar(p) + '</span>' }
const STAR_SVG = '<svg viewBox="0 0 100 100"><defs><linearGradient id="dwg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="#ffcf5a"/><stop offset="1" stop-color="#c98a2a"/></linearGradient></defs><path d="M50 4l12 30 32 2-25 20 9 32-28-18-28 18 9-32L6 36l32-2z" fill="url(#dwg)" stroke="#7a4a12" stroke-width="3"/>' + [0, 1, 2, 3, 4].map(i => { let a = -Math.PI / 2 + i * TAU / 5; return '<circle cx="' + (50 + Math.cos(a) * 44).toFixed(1) + '" cy="' + (52 + Math.sin(a) * 44).toFixed(1) + '" r="5" fill="#ffcf5a" stroke="#7a4a12" stroke-width="2"/>' }).join('') + '<circle cx="50" cy="52" r="15" fill="none" stroke="#7a4a12" stroke-width="3"/><text x="50" y="57" text-anchor="middle" font-size="13" font-weight="900" fill="#7a4a12">★</text></svg>';

function head(r, ctx) {
  let m = r.mini;
  if (m.boardDuel) return '<header class="df-head"><div><small>STAR PARTY · CASELLA DUELLO</small><h1 class="df-west">Duello <em>al tramonto</em></h1><p>Sfida in prima persona · ' + (m.practice ? 'PROVA · nessun premio' : esc(ctx.stakeLabel(m)) + ' per concorrente') + '</p></div></header>';
  let d = m.duel, g = d.groups[d.groupIndex] || d.groups.at(-1), last = g.base + g.ids.length - 1;
  return '<header class="df-head"><div><small>STAR PARTY · POLVERE ROSSA</small><h1 class="df-west">Duelli <em>fortunati</em></h1><p>Ogni gettone pescato decide un avversario. Chi vince sale, chi perde gioca per i posti più bassi.</p></div><div class="df-chipset"><span>🎩 Sorteggio ' + d.wave + '</span><span>' + (g.base === 1 ? '🏆 Girone del titolo' : '🎖️ Girone dei piazzamenti') + '</span><span>Posti ' + g.base + '–' + last + '</span></div></header>';
}

function foot(r) {
  let d = r.mini.duel, finished = Object.keys(d.places).length;
  let hist = d.history.slice(-4).map(h => '<span>🤠 <b>' + esc(r.players[h.winner]?.name || '') + '</b> batte ' + esc(r.players[h.loser]?.name || '') + '</span>').join('');
  return '<footer class="df-foot"><span>' + d.history.length + (d.history.length === 1 ? ' duello concluso' : ' duelli conclusi') + ' · ' + finished + (finished === 1 ? ' piazzamento definitivo' : ' piazzamenti definitivi') + '</span><div class="df-history">' + hist + '</div></footer>';
}

function howTo() {
  return '<div class="df-howto"><div><i>🎰</i><b>Slot machine</b><span>Prima di ogni round ti dà un’arma (Revolver, Due pistole, Doppietta, Winchester) e un potere a sorpresa.</span></div><div><i>🛢️</i><b>Ripari</b><span>Barili, casse, carro e fieno fermano i proiettili. Esci allo scoperto solo per sparare!</span></div><div><i>⭐</i><b>Al meglio dei 3</b><span>4 cuori a round, 30 secondi. Due round vinti e il duello è tuo.</span></div></div>' +
    '<div class="df-powers"><b>I POTERI DELLA SLOT</b>' + POWER_LIST.map(k => '<div><i>' + POWERS[k].icon + '</i><span><b>' + esc(POWERS[k].name) + '</b> <em class="' + (HOW[k].kind === 'TOCCA' ? 'use' : '') + '">' + (HOW[k].kind === 'TOCCA' ? '👆 pulsante POTERE (E)' : '✓ sempre attivo') + '</em><br>' + esc(howShort(k)) + '</span></div>').join('') + '</div>';
}

function matchCard(r, ctx, pair, k) {
  let [a, b] = pair.ids.map(id => r.players[id]);
  return '<article class="df-match" style="--a:' + ctx.color(a.id) + ';--b:' + ctx.color(b.id) + ';--k:' + k + '"><div class="df-side">' + pic(ctx, a) + '<strong>' + esc(a.name) + '</strong></div><div class="df-vs df-west"><b>VS</b><small>🎩 ' + pair.num + '</small></div><div class="df-side">' + pic(ctx, b) + '<strong>' + esc(b.name) + '</strong></div></article>';
}

function introView(r, ctx) {
  let d = r.mini.duel, key = 'intro:' + r.code + ':' + r.round + ':' + d.introAt;
  if (ctx.app.querySelector('#duelIntro')?.dataset.key === key) return;
  let elapsed = clamp(ctx.now() - d.introAt, 0, 6500);
  ctx.app.innerHTML = '<section class="df-wrap"><div class="df-table df-intro" id="duelIntro" data-key="' + esc(key) + '" style="--t0:-' + elapsed + 'ms">' +
    '<div><small>STAR PARTY · POLVERE ROSSA</small><h1 class="df-west">Duelli <em>fortunati</em></h1></div><p id="duelIntroCaption">Il sole tramonta su Polvere Rossa…</p>' +
    '<div class="df-cards">' + r.order.map((id, i) => '<div class="df-card df-west" style="--k:' + i + '">' + pic(ctx, r.players[id]) + '<strong>' + esc(r.players[id].name) + '</strong></div>').join('') + '</div>' +
    '<div class="df-facts"><span>👥 ' + r.order.length + ' pistoleri</span><span>🎩 Coppie pescate dal cappello</span><span>🎰 Arma a sorpresa a ogni round</span><span>🏆 Tutti i piazzamenti in palio</span></div>' +
    '<div class="df-track"><i id="duelIntroProgress"></i></div></div></section>';
}

function drawView(r, ctx) {
  let m = r.mini, d = m.duel, a = d.draw, id = a.ids[a.turn], myTurn = id === ctx.uid && !ctx.isCpu() && !ctx.watch;
  let pickedBy = new Map(Object.entries(a.picks).map(([pid, p]) => [p.index, pid]));
  let who = r.players[id];
  return '<div class="df-center"><span class="df-label">🎩 IL SORTEGGIO</span><h2 class="df-west">' + (myTurn ? 'Tocca a te: pesca un gettone!' : 'Si pescano i gettoni') + '</h2><p class="df-hint">Due gettoni con lo stesso numero formano una coppia di duellanti.</p>' +
    (who ? '<div class="df-turn' + (myTurn ? ' me' : '') + '" style="--ink:' + ctx.color(id) + '">' + pic(ctx, who) + '<span>' + (myTurn ? 'Scegli un gettone' : esc(who.name) + ' sta pescando…') + '</span></div>' : '') +
    '<div class="df-timer" id="duelDrawTimer"></div>' + (a.bye ? '<div class="df-bye">✨ ' + esc(r.players[a.bye].name) + ' passa direttamente al turno successivo</div>' : '') +
    '<div class="df-urn"><div class="df-balls">' + a.balls.map((num, i) => {
      let owner = pickedBy.get(i);
      if (owner) return '<button class="df-ball picked" disabled style="--i:' + i + ';--ink:' + ctx.color(owner) + '"><span>' + num + '</span>' + pic(ctx, r.players[owner]) + '</button>';
      return '<button class="df-ball' + (myTurn ? ' mine' : '') + '" style="--i:' + i + '" data-action="duelPick" data-index="' + i + '" ' + (myTurn ? '' : 'disabled') + ' aria-label="Gettone ' + (i + 1) + '"><span>?</span></button>';
    }).join('') + '</div></div>' +
    '<div class="df-roster">' + a.ids.map(pid => '<div class="' + (pid === id ? 'now' : '') + '" style="--ink:' + ctx.color(pid) + '">' + pic(ctx, r.players[pid]) + '<span>' + esc(r.players[pid].name) + '</span>' + (a.picks[pid] ? '<b>' + a.picks[pid].num + '</b>' : '<b class="wait">' + (pid === id ? '…' : '–') + '</b>') + '</div>').join('') + '</div></div>';
}

const KEYS_HELP = '<p class="df-keys"><b>PC:</b> WASD per muoverti, mouse per guardare (clic sul gioco per bloccarlo, Esc per liberarlo), clic o SPAZIO per sparare, E per il potere, R per ricaricare. Le frecce ← → girano lo sguardo.<br><b>Telefono e tablet:</b> pad a sinistra per muoverti, trascina il dito sul resto dello schermo per guardare, pulsanti SPARA, POTERE e RICARICA.</p>';

function pairView(r, ctx) {
  let m = r.mini, d = m.duel;
  if (!m.boardDuel) return '<div class="df-center"><span class="df-label">🤠 GLI ABBINAMENTI</span><h2 class="df-west">Le coppie sono pronte!</h2><p class="df-hint">Ogni duello si gioca a turno, in ordine di gettone.</p><div class="df-matches">' + d.matches.map((p, k) => matchCard(r, ctx, p, k)).join('') + '</div>' + howTo() + '</div>';
  let pair = d.matches[d.matchIndex], mine = pair.ids.includes(ctx.uid) && !ctx.isCpu() && !ctx.watch, ready = m.boardDuel.ready || {};
  return '<div class="df-center"><span class="df-label">🤠 SFIDA VS · COME SI GIOCA</span><h2 class="df-west">Duello al tramonto</h2><div class="df-matches">' + d.matches.map((p, k) => matchCard(r, ctx, p, k)).join('') + '</div>' + howTo() + KEYS_HELP +
    '<p class="df-hint">Si parte quando siete pronti entrambi, oppure dopo 25 secondi.</p>' +
    '<div class="df-ready">' + pair.ids.map(id => { let ok = r.players[id].cpu || ready[id]; return '<span class="tag' + (ok ? ' ok' : '') + '">' + esc(r.players[id].name) + ' · ' + (ok ? '✓ Pronto' : 'In attesa') + '</span>' }).join('') +
    (mine ? '<button class="primary" data-action="boardDuelReady" ' + (ready[ctx.uid] ? 'disabled' : '') + '>' + (ready[ctx.uid] ? '✓ Sei pronto!' : '✓ Sono pronto!') + '</button>' : '<span class="df-hint">Guarda la sfida tra i due pistoleri.</span>') +
    ctx.practiceButton() + '</div><small class="practice-note">Allenamento senza premi · Host: ' + esc(ctx.hostName) + '</small></div>';
}

function confetti() {
  let cols = ['#ffcf5a', '#ff8a3d', '#c2412d', '#f6e7c1', '#7ad1ff'];
  return '<div class="df-confetti">' + Array.from({ length: 28 }, (_, i) => '<i style="--x:' + ((i * 37 + 5) % 100) + '%;--c:' + cols[i % 5] + ';--t:' + (2.4 + (i % 5) * .5) + 's;--d:-' + ((i * .31) % 3).toFixed(2) + 's"></i>').join('') + '</div>';
}

function recapView(r, ctx) {
  let m = r.mini, d = m.duel, l = d.last;
  if (m.boardDuel && m.practice) return '<div class="df-center df-win"><span class="df-crown">PROVA TERMINATA</span><h2 class="df-west">Bel riscaldamento!</h2><p class="df-hint">Nessun premio assegnato. Si torna alla schermata Pronto.</p></div>';
  let score = l ? '<div class="df-score">' + l.hp.map(p => '<div style="--ink:' + ctx.color(p.id) + '">' + pic(ctx, r.players[p.id]) + '<span>' + esc(r.players[p.id].name) + ' · ' + '⭐'.repeat(p.wins ?? 0) + ((p.wins ?? 0) ? '' : '—') + ' ' + (p.wins ?? 0) + (p.wins === 1 ? ' round' : ' round') + '</span></div>').join('') + '</div>' : '';
  if (m.boardDuel && d.tie) return '<div class="df-center df-win"><span class="df-crown">PAREGGIO</span><h2 class="df-west">Nessun vincitore!</h2>' + score + '<p class="df-hint">' + (ctx.stakeAsset(m) === 'stars' ? 'Stelle restituite a entrambi.' : 'Monete restituite a entrambi.') + ' Ritorno al tabellone…</p></div>';
  let w = r.players[l.winner];
  return '<div class="df-center df-win">' + confetti() + '<div class="df-badge">' + STAR_SVG + '</div><span class="df-crown df-west">VINCE IL DUELLO</span><div class="df-hero">' + ctx.livingAvatar(w) + '</div><h2 class="df-west">' + esc(w.name) + '</h2>' + score +
    (l.flawless ? '<p class="df-hint">🛡️ Senza un graffio!</p>' : '') +
    '<p class="df-hint">' + (m.boardDuel ? 'Premio: ' + esc(ctx.stakeLabel(m, true)) + '. Ritorno al tabellone…' : 'Il torneo continua…') + '</p></div>';
}

function screenView(r, ctx) {
  let m = r.mini, d = m.duel, stage = m.stage, a = d.draw;
  let key = r.code + ':' + m.seed + ':' + d.wave + ':' + d.groupIndex + ':' + stage + ':' + (stage === 'duelDraw' ? a.turn : stage === 'duelRecap' ? d.matchIndex + ':' + d.history.length : 0) + (m.boardDuel && stage === 'duelPair' ? ':' + JSON.stringify(m.boardDuel.ready || {}) + ':' + !!m.practice : '');
  if (ctx.app.querySelector('#duelScreen')?.dataset.key === key) return;
  let body = stage === 'duelDraw' ? drawView(r, ctx) : stage === 'duelPair' ? pairView(r, ctx) : recapView(r, ctx);
  ctx.app.innerHTML = '<section class="df-wrap" id="duelScreen" data-key="' + esc(key) + '">' + head(r, ctx) + '<div class="df-table">' + body + '</div>' + (m.boardDuel ? '' : foot(r)) + '</section>';
}

// ---------------------------------------------------------------------------------------------
// Duello: scena 3D in prima persona
// ---------------------------------------------------------------------------------------------
let play = null;

export function duelDispose() {
  if (!play) return;
  let v = play; play = null;
  cancelAnimationFrame(v.raf); clearInterval(v.iv); clearTimeout(v.msgT); clearTimeout(v.tipT);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { if (document.pointerLockElement === v.stage) document.exitPointerLock?.() } catch { }
  try { v.audio?.ctx.close() } catch { }
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
  document.documentElement.classList.remove('df-lock');
}

export function duelView(r, ctx) {
  ensureStyle();
  let m = r.mini, stage = m.stage;
  if (stage === 'duelIntro') { duelDispose(); return introView(r, ctx) }
  if (stage !== 'duelPlay') { duelDispose(); return screenView(r, ctx) }
  if (play && play.key === m.duelKey && play.stage.isConnected && play.uid === ctx.uid) { play.r = r; play.ctx = ctx; return }
  duelDispose();
  buildPlay(r, ctx);
}

const name = (v, id) => v.r.players[id]?.name || 'Pistolero';
const hearts = (hp, max, before = hp) => Array.from({ length: max }, (_, i) => '<i class="' + (i < hp ? '' : i < before ? 'off lost' : 'off') + '">' + (i >= DW.HP ? '💛' : '❤️') + '</i>').join('');

function card(r, ctx, id, side, meId) {
  let p = r.players[id], me = id === meId;
  return '<div class="dw-card ' + side + '" style="--ink:' + ctx.color(id) + '">' + pic(ctx, p) + '<div><strong>' + (me ? '<em>TU</em>' : '') + esc(p.name) + '</strong><div class="dw-hearts" data-hp="' + esc(id) + '">' + hearts(DW.HP, DW.HP) + '</div><div class="dw-kit" data-kit="' + esc(id) + '">🎰 …</div></div></div>';
}

function reelList(kind, result, salt) {
  let list = kind === 'gun' ? GUN_LIST : POWER_LIST, info = kind === 'gun' ? GUNS : POWERS, out = [];
  for (let i = 0; i < 17; i++) out.push(list[(i * 3 + salt) % list.length]);
  out.push(result);
  return out.map(k => '<li>' + info[k].icon + '<small>' + esc(info[k].name) + '</small></li>').join('');
}

function buildPlay(r, ctx) {
  let m = r.mini, d = m.duel, pair = d.matches[d.matchIndex];
  let meId = pair.ids.includes(ctx.uid) ? ctx.uid : null, active = !!meId && !ctx.isCpu() && !ctx.watch;
  let touch = COARSE || ('ontouchstart' in window && navigator.maxTouchPoints > 0 && !matchMedia('(hover:hover)').matches);
  let left = meId || pair.ids[0], right = pair.ids.find(id => id !== left);
  let label = m.boardDuel ? (m.practice ? 'PROVA' : 'DUELLO VS') : 'DUELLO ' + (d.matchIndex + 1) + '/' + d.matches.length;
  ctx.app.innerHTML = '<section class="df-wrap dw-play' + (touch ? ' dw-full' : '') + '" id="dfPlay"><div class="dw-stage' + (meId ? ' dw-fp' : '') + (active && touch ? ' dw-touch' : '') + '" id="dwStage">' +
    '<div class="dw-ui"><div class="dw-hurt" id="dwHurt"></div><div class="dw-dead" id="dwDead"></div><div id="dwTags"></div>' +
    '<div class="dw-top">' + card(r, ctx, left, 'l', meId) + '<div class="dw-mid"><span class="dw-round df-west" id="dwRound">' + esc(label) + '</span><b class="dw-time df-west" id="dwTime">—</b><div class="dw-wins" id="dwWins"></div></div>' + card(r, ctx, right, 'r', meId) + '</div>' +
    '<div class="dw-cross" id="dwCross"><b id="dwMark"></b></div>' +
    '<div class="dw-slot" id="dwSlot"><small class="df-west">🎰 SLOT DEL SALOON · ROUND <span id="dwSlotRound">1</span></small><div class="dw-tags df-west"><span>ARMA</span><span>POTERE</span></div><div class="dw-reels"><div class="dw-reel" id="dwReelG"><ul></ul></div><div class="dw-reel" id="dwReelP"><ul></ul></div></div><div class="dw-found" id="dwFound"></div><div class="dw-res" id="dwRes"></div><div class="dw-foe" id="dwFoe"></div></div>' +
    '<div class="dw-tip" id="dwTip"></div><div class="dw-banner" id="dwBanner"></div><div class="dw-count df-west" id="dwCount"></div><div class="dw-msg" id="dwMsg"></div>' +
    (meId ? '<div class="dw-gun" id="dwGun"><small>LA TUA ARMA</small><b id="dwGunName">Revolver</b><div class="dw-ammo" id="dwAmmo"></div><div class="dw-rl" id="dwRl"><i></i></div><div class="dw-kp" id="dwKp"></div></div><div class="dw-pow" id="dwPow"></div>' : '') +
    (active ? '<div class="dw-help">' + (touch ? '' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> muoviti · mouse guarda · <kbd>clic</kbd> spara · <kbd>E</kbd> potere · <kbd>R</kbd> ricarica') + '</div><div class="dw-lockhint">🖱️ Clicca sul gioco per usare il mouse</div>' : '<div class="dw-spect">👁 Stai guardando il duello' + (meId ? '' : ' · il tuo turno arriverà') + '</div>') +
    '</div>' +
    (active ? '<div class="dw-ctrl"><div class="dw-pad" id="dwPad"><div class="dw-stick"></div></div><button class="dw-btn dw-fire" id="dwFire"><span>🔫</span>SPARA</button><button class="dw-btn dw-item" id="dwItem"><span id="dwItemIcon">🎰</span><small id="dwItemTxt">POTERE</small><b id="dwItemN"></b></button><button class="dw-btn dw-reload" id="dwReload">🔄<br>RICARICA</button></div>' : '') +
    '<div class="dw-fallback" id="dwFallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div></div></section>';
  let stage = ctx.app.querySelector('#dwStage');
  let mine = (m.duelInputs?.[ctx.uid] || []).at(-1);
  let v = play = {
    key: m.duelKey, uid: ctx.uid, r, ctx, stage, meId, foeId: meId ? pair.ids.find(id => id !== meId) : null, active, touch, ids: pair.ids.slice(), listeners: [], raf: 0, iv: 0,
    keys: new Set(), pad: { x: 0, y: 0 }, yaw: meId ? yawRad(SPAWN[pair.ids.indexOf(meId)].yaw) : 0, fireHeld: false, mouseFire: false, itemUntil: 0, reloadUntil: 0,
    pending: [], lastMask: -1, lastTick: mine?.tick || 0, sending: false, lastSend: 0, evN: -1, hud: {}, vis: new Map(), prevTick: -1, shake: 0, recoil: 0, fx: [], parts: [],
    bot: /duelbot/.test(location.hash), lookId: null, lastTs: 0, phaseKey: '', roundSeen: 0
  };
  if (v.bot) window.__duelView = v;
  const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
  if (touch) document.documentElement.classList.add('df-lock');
  else requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: 'center' }) });
  on(stage, 'contextmenu', e => e.preventDefault());
  on(stage, 'pointerdown', () => unlockAudio(v));
  if (active) {
    // Mouse: blocco del puntatore per guardare in giro come in un vero sparatutto.
    on(stage, 'mousedown', e => {
      if (touch || e.button !== 0) return;
      if (document.pointerLockElement !== stage) { try { let p = stage.requestPointerLock?.(); p?.catch?.(() => { v.noLock = true }) } catch { v.noLock = true } if (!v.noLock) return }
      v.mouseFire = true;
    });
    on(window, 'mouseup', e => { if (e.button === 0) v.mouseFire = false });
    on(document, 'pointerlockchange', () => { v.locked = document.pointerLockElement === stage; stage.classList.toggle('locked', !!v.locked); if (!v.locked) v.mouseFire = false });
    on(document, 'mousemove', e => {
      if (v.locked) v.yaw += e.movementX * .0024;
      else if (v.noLock && e.buttons & 1 && e.target.closest?.('#dwStage')) v.yaw += e.movementX * .005;
    });
    const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Space'];
    on(document, 'keydown', e => {
      if (!KEYS.includes(e.code) || e.target.closest?.('input,textarea,select')) return;
      e.preventDefault(); v.keys.add(e.code); unlockAudio(v);
      if (e.repeat) return;
      if (['KeyE', 'KeyF', 'KeyQ'].includes(e.code)) v.itemUntil = ctx.now() + 160;
      if (e.code === 'KeyR') v.reloadUntil = ctx.now() + 160;
    });
    on(document, 'keyup', e => v.keys.delete(e.code));
    on(window, 'blur', () => { v.keys.clear(); v.mouseFire = false; v.fireHeld = false; v.pad = { x: 0, y: 0 } });
    // Touch: pad per muoversi, il resto dello schermo per guardare, pulsanti per sparare.
    let pad = stage.querySelector('#dwPad');
    if (pad) bindPad({ pad, stick: pad.firstElementChild, on, set: (x, y) => { v.pad = { x, y } }, onDown: () => unlockAudio(v) });
    let fire = stage.querySelector('#dwFire'), item = stage.querySelector('#dwItem'), rel = stage.querySelector('#dwReload');
    if (fire) {
      on(fire, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); unlockAudio(v); v.fireHeld = true; fire.classList.add('on'); fire.setPointerCapture?.(e.pointerId); v.firePid = e.pointerId; v.fireX = e.clientX }, { passive: false });
      // Si può anche trascinare il dito dal pulsante SPARA per correggere la mira.
      on(fire, 'pointermove', e => { if (e.pointerId !== v.firePid) return; v.lookV = (v.lookV || 0) + (e.clientX - v.fireX) * .006; v.fireX = e.clientX });
      for (let t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(fire, t, () => { v.fireHeld = false; v.firePid = null; fire.classList.remove('on') });
    }
    if (item) on(item, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); unlockAudio(v); let me = v.sim?.players.find(p => p.id === v.meId); if (me && !POWERS[me.power].uses) { tip(v, me.power, 3200); return } if (me && me.uses <= 0) { msg(v, POWERS[me.power].icon + ' Potere già usato in questo round'); return } v.itemUntil = ctx.now() + 160 }, { passive: false });
    if (rel) on(rel, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); v.reloadUntil = ctx.now() + 160 }, { passive: false });
    if (touch) {
      let look = null;
      on(stage, 'pointerdown', e => { if (e.target.closest('.dw-pad,.dw-btn') || look) return; look = { id: e.pointerId, x: e.clientX }; stage.setPointerCapture?.(e.pointerId) });
      on(stage, 'pointermove', e => { if (!look || e.pointerId !== look.id) return; e.preventDefault(); let dx = e.clientX - look.x; v.lookV = (v.lookV || 0) + dx * .0062 * (1 + Math.min(1, Math.abs(dx) / 14) * .7); look.x = e.clientX; v.lookAt = ctx.now() }, { passive: false });
      for (let t of ['pointerup', 'pointercancel']) on(stage, t, e => { if (look && e.pointerId === look.id) look = null });
    }
  }
  if (!active && meId === null) stage.querySelector('.dw-cross')?.remove();
  let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
  load.then(T => { if (play === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#dwFallback').style.display = 'grid' } } }).catch(e => { console.warn('Duelli fortunati 3D non disponibile', e); stage.querySelector('#dwFallback').style.display = 'grid' });
  v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
  let loop = ts => {
    if (play !== v || !stage.isConnected) { if (play === v) duelDispose(); return }
    v.raf = requestAnimationFrame(loop);
    let dt = Math.min(.1, (ts - (v.lastTs || ts)) / 1000); v.lastTs = ts;
    try { frame(v, dt, ts) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
  };
  v.raf = requestAnimationFrame(loop);
  // I comandi vengono letti e inviati anche se la grafica va a pochi fotogrammi al secondo.
  v.iv = setInterval(() => { if (play !== v) return; try { if (v.bot) autopilot(v); capture(v); flush(v) } catch { } }, 25);
}

function curTick(v) { return Math.floor((v.ctx.now() - v.r.mini.startsAt) / DW.DT) }
function yawIdx(v) { return Math.round(((v.yaw % TAU) + TAU) % TAU / TAU * DW.YAW) % DW.YAW }

function capture(v) {
  let m = v.r.mini, ctx = v.ctx, now = ctx.now();
  if (!v.active || m?.stage !== 'duelPlay' || now < m.startsAt || now >= m.deadline) return;
  let k = v.keys, kt = (a, b) => Number(k.has(a) || k.has(b));
  let fwd = kt('KeyW', 'ArrowUp') - kt('KeyS', 'ArrowDown') - v.pad.y, side = Number(k.has('KeyD')) - Number(k.has('KeyA')) + v.pad.x;
  let fire = v.fireHeld || v.mouseFire || k.has('Space') || !!v.botFire;
  let mask = ctx.mask(fwd, side, fire, now < v.itemUntil, now < v.reloadUntil, yawIdx(v)), tick = curTick(v) + 1;
  if (mask === v.lastMask && tick - v.lastTick < 12) return;
  if (tick <= v.lastTick) { let last = v.pending.at(-1); if (last && last.tick === v.lastTick && !last.sent) { last.mask = mask; v.lastMask = mask } return }
  v.lastTick = tick; v.lastMask = mask; v.pending.push({ tick, mask });
}

async function flush(v) {
  let m = v.r.mini, ctx = v.ctx;
  if (!v.active || m?.stage !== 'duelPlay' || v.sending || ctx.now() - v.lastSend < 150 || ctx.now() > m.deadline + ctx.GRACE) return;
  let ack = new Set((m.duelInputs?.[ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = ctx.now();
  try { await ctx.act({ type: 'duelInput', key: v.key, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true; v.sendFails = 0; v.sendError = '' }
  catch (e) { v.sendFails = (v.sendFails || 0) + 1; if (v.sendFails >= 3) { v.sendError = String(e?.message || e || 'errore'); if (!v.warned) { v.warned = 1; console.warn('Duelli fortunati: comandi non inviati', e) } } }
  finally { v.sending = false }
}

// Pilota automatico per i test (#duelbot): cerca l'avversario, lo guarda e spara.
function autopilot(v) {
  let s = v.sim; if (!s) return;
  let p = s.players.find(x => x.id === v.ctx.uid), q = s.players.find(x => x !== p); if (!p || !q) return;
  let want = Math.atan2(q.y - p.y, q.x - p.x), d = angDiff(want, v.yaw), see = dwSees(p, q), dist = Math.hypot(q.x - p.x, q.y - p.y);
  v.yaw += clamp(d, -.22, .22);
  let t = v.ctx.now() / 1000;
  v.pad = { x: Math.sign(Math.sin(t * .8)) * (see ? .8 : 1), y: see ? (dist > 300 ? -1 : dist < 150 ? .8 : 0) : -1 };
  v.botFire = see && Math.abs(d) < .12;
  if (p.power === 'tnt' && see && dist < 230 && dist > 100 && Math.sin(t * 2) > .9) v.itemUntil = v.ctx.now() + 120;
  if (p.power === 'soda' && p.hp <= 2) v.itemUntil = v.ctx.now() + 120;
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico (spari, campana, slot, esplosioni)
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio) { if (v.audio.ctx.state === 'suspended') v.audio.ctx.resume().catch(() => { }); return }
  try {
    let A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    let c = new A(), g = c.createGain(); g.connect(c.destination);
    let len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0); for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    v.audio = { ctx: c, out: g, noise: buf };
  } catch { }
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let c = a.ctx, t = c.currentTime, vol = sfxVolume() * k; if (vol <= 0) return; if (window.spSample?.('duel', kind, k)) return;
  a.out.gain.value = vol;
  const noise = (dur, f0, f1, q, gain, type = 'lowpass', at = t) => { let s = c.createBufferSource(); s.buffer = a.noise; let f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), at + dur); f.Q.value = q; let g = c.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.001, at + dur); s.connect(f); f.connect(g); g.connect(a.out); s.start(at, Math.random() * .5); s.stop(at + dur + .05) };
  const tone = (f0, f1, dur, gain, type = 'sine', at = t) => { let o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur); let g = c.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(.001, at + dur); o.connect(g); g.connect(a.out); o.start(at); o.stop(at + dur + .05) };
  if (kind === 'rev' || kind === 'dual') { noise(.22, 3800, 300, .7, .9); tone(160, 45, .16, .7, 'triangle') }
  else if (kind === 'shot') { noise(.45, 2600, 120, .5, 1.1); tone(110, 35, .3, .9, 'triangle') }
  else if (kind === 'rifle') { noise(.35, 5200, 400, .9, .9); tone(220, 50, .22, .6, 'square'); noise(.6, 900, 200, 1, .25, 'bandpass', t + .08) }
  else if (kind === 'far') { noise(.3, 1400, 200, .6, .35) }
  else if (kind === 'ric') { tone(2400 + Math.random() * 900, 600, .32, .12, 'sine') }
  else if (kind === 'hit') { tone(1300, 1300, .08, .25, 'square'); tone(1900, 1900, .12, .18, 'sine', t + .05) }
  else if (kind === 'ouch') { noise(.18, 700, 120, 1, .7); tone(240, 90, .2, .5, 'sawtooth') }
  else if (kind === 'reload') { for (let i = 0; i < 3; i++) noise(.04, 4000, 2500, 3, .4, 'bandpass', t + i * .12); tone(900, 600, .06, .2, 'square', t + .42) }
  else if (kind === 'bell') { for (let [f, g] of [[660, .5], [1320, .25], [1980, .12]]) tone(f, f * .995, 1.6, g, 'sine') }
  else if (kind === 'tick') { noise(.03, 3000, 2000, 4, .25, 'bandpass') }
  else if (kind === 'clunk') { tone(180, 90, .15, .6, 'square'); noise(.1, 1200, 300, 1, .4) }
  else if (kind === 'boom') { noise(1.2, 1800, 50, .4, 1.3); tone(80, 25, .9, 1, 'sine') }
  else if (kind === 'fuse') { noise(.5, 6000, 4000, 2, .15, 'highpass') }
  else if (kind === 'lucky') { [1047, 1319, 1568].forEach((f, i) => tone(f, f, .25, .25, 'triangle', t + i * .07)) }
  else if (kind === 'drink') { for (let i = 0; i < 4; i++) tone(320 + i * 40, 200, .09, .3, 'sine', t + i * .11) }
  else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .35, .3, 'triangle', t + i * .13)) }
  else if (kind === 'lose') { [392, 349, 311, 262].forEach((f, i) => tone(f, f * .98, .4, .25, 'triangle', t + i * .16)) }
  else if (kind === 'empty') { noise(.03, 2500, 1800, 5, .3, 'bandpass') }
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 }
function textures(T) {
  let R = rng(7);
  const dirt = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#c9925a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { let x = R() * w, y = R() * h, r = R() * 3 + .5; g.fillStyle = `rgba(${R() < .5 ? '90,50,20' : '240,200,150'},${R() * .22})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill() }
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(110,64,28,${.08 + R() * .1})`; g.lineWidth = 1 + R() * 2; g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); g.quadraticCurveTo(x + R() * 60 - 30, y + R() * 60 - 30, x + R() * 120 - 60, y + R() * 120 - 60); g.stroke() }
  }, 10, 10);
  const road = canvasTex(T, 256, 512, (g, w, h) => {
    g.fillStyle = '#b77d48'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() < .5 ? '80,44,18' : '235,190,140'},${R() * .2})`; g.fillRect(R() * w, R() * h, 2 + R() * 3, 2 + R() * 3) }
    for (let x of [.28, .36, .64, .72]) { g.fillStyle = 'rgba(90,50,22,.22)'; g.fillRect(x * w, 0, w * .035, h) }
  }, 1, 6);
  const planks = (base, seed) => { let Q = rng(seed); return canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = `rgba(0,0,0,${.06 + Q() * .12})`; g.fillRect(0, y, w, 32); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y, w, 2); for (let i = 0; i < 8; i++) { g.strokeStyle = `rgba(40,20,8,${Q() * .25})`; g.beginPath(); let yy = y + 4 + Q() * 24; g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + Q() * 6 - 3, w * .6, yy + Q() * 6 - 3, w, yy); g.stroke() } let x = Q() * w; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, 2, 32) } }) };
  const crate = canvasTex(T, 256, 256, (g, w, h) => { g.fillStyle = '#b07a3e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(60,30,10,${R() * .15})`; g.fillRect(R() * w, R() * h, R() * 40, 1.5) } g.strokeStyle = '#5a3414'; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22); g.lineWidth = 18; g.beginPath(); g.moveTo(14, 14); g.lineTo(w - 14, h - 14); g.stroke(); g.fillStyle = '#3a2008'; for (let [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) { g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill() } });
  const hay = canvasTex(T, 256, 128, (g, w, h) => { g.fillStyle = '#d9b45a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${R() < .5 ? '140,100,30' : '255,230,140'},${.3 + R() * .4})`; g.lineWidth = 1; g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); g.lineTo(x + R() * 20 - 10, y + R() * 6 - 3); g.stroke() } g.fillStyle = '#7a4a1a'; g.fillRect(w * .28, 0, 5, h); g.fillRect(w * .7, 0, 5, h) });
  const glow = canvasTex(T, 128, 128, (g, w) => { let gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(.25, 'rgba(255,210,120,.9)'); gr.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w) });
  const puff = canvasTex(T, 128, 128, (g, w) => { let gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,240,220,.9)'); gr.addColorStop(.6, 'rgba(220,190,150,.45)'); gr.addColorStop(1, 'rgba(200,170,130,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w) });
  const star = canvasTex(T, 128, 128, (g, w) => { g.translate(w / 2, w / 2); g.fillStyle = '#ffe35a'; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); for (let i = 0; i < 10; i++) { let a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 22 : 54; g.lineTo(Math.cos(a) * r, Math.sin(a) * r) } g.closePath(); g.stroke(); g.fill() });
  const chip = canvasTex(T, 32, 32, (g, w) => { g.fillStyle = '#fff'; g.fillRect(8, 12, 16, 8) });
  const hole = canvasTex(T, 64, 64, (g, w) => { let gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(20,10,4,1)'); gr.addColorStop(.35, 'rgba(40,20,8,.9)'); gr.addColorStop(.5, 'rgba(90,60,30,.5)'); gr.addColorStop(1, 'rgba(90,60,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w) });
  const cloud = canvasTex(T, 256, 128, (g, w, h) => { for (let i = 0; i < 14; i++) { let x = 40 + Math.random() * 176, y = 50 + Math.random() * 40, r = 20 + Math.random() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,220,200,.75)'); gr.addColorStop(1, 'rgba(255,190,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) } });
  const poster = canvasTex(T, 128, 170, (g, w, h) => { g.fillStyle = '#efdcb0'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,80,30,.25)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 8, 2); g.fillStyle = '#5a2a10'; g.font = '900 24px Georgia,serif'; g.textAlign = 'center'; g.fillText('WANTED', w / 2, 30); g.fillStyle = '#c9a874'; g.fillRect(24, 42, 80, 80); g.fillStyle = '#5a3a1a'; g.beginPath(); g.arc(64, 78, 22, 0, TAU); g.fill(); g.fillRect(34, 56, 60, 8); g.font = '900 18px Georgia,serif'; g.fillStyle = '#7a2412'; g.fillText('$ 500', w / 2, 150) });
  const sky = canvasTex(T, 4, 512, (g, w, h) => { let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2b2454'); gr.addColorStop(.32, '#8a3f5e'); gr.addColorStop(.55, '#ee7440'); gr.addColorStop(.7, '#ffb45a'); gr.addColorStop(.78, '#ffd48a'); gr.addColorStop(1, '#e9a46e'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  sky.wrapS = sky.wrapT = T.ClampToEdgeWrapping; sky.repeat.set(1, 1);
  return { dirt, road, planks, crate, hay, glow, puff, star, sky, chip, hole, cloud, poster };
}
function signTex(T, text, bg, fg) {
  return canvasTex(T, 512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .06})`; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 60, 2) }
    g.font = '900 74px Rockwell, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillText(text, w / 2 + 4, h / 2 + 6); g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 2);
  });
}

function build(v, T) {
  let stage = v.stage;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(), tx = v.tx = textures(T);
  scene.background = tx.sky; scene.fog = new T.Fog('#e9a46e', 34, 120);
  scene.userData.spFxNoSky = true; scene.userData.spFxOutline = .3;
  v.camera = new T.PerspectiveCamera(70, 1, .05, 400); v.camera.rotation.order = 'YXZ'; scene.add(v.camera);
  const M = o => new T.MeshStandardMaterial({ roughness: .85, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  const W = DW.W * S, H = DW.H * S;
  // Luci del tramonto: sole basso a ovest che allunga le ombre sulla strada.
  scene.add(new T.HemisphereLight('#ffd6a8', '#7a4a28', 1.05));
  let sun = new T.DirectionalLight('#ffb070', 2.7); sun.position.set(-26, 16, 6); sun.target.position.set(W / 2, 0, H / 2);
  sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); let sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 90; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  let fill = new T.DirectionalLight('#9ab8ff', .35); fill.position.set(40, 20, -10); scene.add(fill);
  // Sole e montagne all'orizzonte.
  let sunDisc = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: '#ffe0a0', transparent: true, depthWrite: false, fog: false, toneMapped: false })); sunDisc.scale.setScalar(40); sunDisc.position.set(-150, 18, H / 2 + 30); scene.add(sunDisc);
  let mesaMat = M({ color: '#a4583a', roughness: 1, flatShading: true }), mesaDark = M({ color: '#7a3e2c', roughness: 1, flatShading: true }), R = rng(31);
  for (let i = 0; i < 26; i++) {
    let a = i / 26 * TAU + R() * .15, d = 95 + R() * 40, h = 8 + R() * 18, w = 8 + R() * 20;
    let g = new T.CylinderGeometry(w * .7, w, h, 7, 1); let mesh = add(g, R() < .5 ? mesaMat : mesaDark, W / 2 + Math.cos(a) * d, h / 2 - 1, H / 2 + Math.sin(a) * d, scene, false); mesh.rotation.y = R() * TAU; mesh.receiveShadow = false;
  }
  // Terreno e strada.
  let ground = add(new T.PlaneGeometry(400, 400), M({ map: tx.dirt, color: '#e2b07a' }), W / 2, 0, H / 2, scene, false); ground.rotation.x = -Math.PI / 2; tx.dirt.repeat.set(60, 60);
  let road = add(new T.PlaneGeometry(H + 1, W + 40), M({ map: tx.road, color: '#ffffff' }), W / 2, .01, H / 2, scene, false); road.rotation.x = -Math.PI / 2; road.rotation.z = Math.PI / 2; tx.road.repeat.set(1, 5);
  // Facciate della città su due file, con portici, insegne e finestre accese.
  let signs = [['SALOON', '#7a2412', '#ffe2a8'], ['SCERIFFO', '#2a3a5a', '#ffe08a'], ['BANCA', '#2f4a32', '#f6e7c1'], ['EMPORIO', '#6b3d1c', '#ffd79a'], ['HOTEL', '#5a2a4a', '#ffe2c8'], ['BARBIERE', '#1f4a5a', '#fff3dc'], ['POSTA', '#7a5a14', '#fff3dc'], ['MANISCALCO', '#3e220f', '#ffcf5a']];
  let wallCols = ['#a8653a', '#8a5a3a', '#b88a5a', '#7a4a32', '#c99a6a', '#9a6a4a', '#b5704a', '#8f6a48'];
  let winMat = new T.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ff9a3a', emissiveIntensity: .9, roughness: .4 }), darkWin = M({ color: '#2a1a12', roughness: .3 }), trim = M({ color: '#3e220f' }), roof = M({ color: '#5a3418' });
  const building = (x, side, w, h, k) => {
    let g = new T.Group(), z0 = side < 0 ? -2.2 : H + 2.2; g.position.set(x, 0, z0); g.rotation.y = side < 0 ? 0 : Math.PI; scene.add(g);
    let pl = tx.planks(wallCols[k % wallCols.length], 11 + k); pl.repeat.set(w / 3, h / 3);
    let wallM = M({ map: pl });
    add(new T.BoxGeometry(w, h, 7), wallM, 0, h / 2, -3.5, g);
    // Falsa facciata più alta, tipica del Far West.
    let fh = 1.6 + (k % 3) * .5; add(new T.BoxGeometry(w, fh, .3), wallM, 0, h + fh / 2, .02, g);
    let [txt, bg, fg] = signs[k % signs.length], sign = add(new T.PlaneGeometry(Math.min(w * .84, 5.6), 1.15), new T.MeshStandardMaterial({ map: signTex(T, txt, bg, fg), roughness: .7 }), 0, h + fh * .45, .2, g, false);
    sign.userData.spFxSkip = false;
    // Portico.
    add(new T.BoxGeometry(w, .2, 2.2), tx.porch ||= M({ map: tx.planks('#7a4a28', 5) }), 0, .1, 1.1, g);
    add(new T.BoxGeometry(w + .2, .14, 2.6), roof, 0, 3.05, 1.25, g).rotation.x = .12;
    for (let i = 0; i <= 2; i++) add(new T.BoxGeometry(.16, 3, .16), trim, -w / 2 + .2 + i * (w - .4) / 2, 1.55, 2.1, g);
    add(new T.BoxGeometry(w, .08, .08), trim, 0, 1, 2.1, g);
    // Finestre e porta.
    let wins = Math.max(2, Math.round(w / 2.4));
    for (let i = 0; i < wins; i++) {
      let wx = -w / 2 + (i + .5) * w / wins; if (Math.abs(wx) < .9) continue;
      add(new T.BoxGeometry(1.05, 1.25, .1), (i + k) % 3 ? winMat : darkWin, wx, 1.75, .03, g, false);
      add(new T.BoxGeometry(1.25, .12, .16), trim, wx, 2.42, .06, g, false); add(new T.BoxGeometry(.06, 1.25, .12), trim, wx, 1.75, .08, g, false);
      if (h > 5.2) { add(new T.BoxGeometry(.9, 1.05, .1), (i + k + 1) % 3 ? winMat : darkWin, wx, 4.4, .03, g, false); add(new T.BoxGeometry(1.1, .1, .14), trim, wx, 4.98, .06, g, false) }
    }
    if (txt === 'SALOON') { for (let s of [-1, 1]) { let door = add(new T.BoxGeometry(.62, 1.1, .06), M({ color: '#c98a4a' }), s * .33, 1.35, .25, g); door.rotation.y = s * .25 } add(new T.BoxGeometry(1.4, 2.2, .05), darkWin, 0, 1.1, .02, g, false) }
    else add(new T.BoxGeometry(1.1, 2.1, .08), M({ color: '#4a2810' }), 0, 1.05, .04, g, false);
  };
  let xs = [-8.5, -2.5, 3.5, 9.5, 15.5, 21.5, 27.5, 33.5, 39.5];
  xs.forEach((x, i) => { building(x, -1, 5.6, 4.2 + (i * 7 % 4) * .7, i); building(x + 2.5, 1, 5.6, 4.4 + (i * 5 % 4) * .7, i + 3) });
  // Staccionate alle due estremità della strada.
  let fenceM = M({ color: '#6b4426' });
  for (let x of [-.4, W + .4]) { for (let z = -.6; z <= H + .6; z += 2.4) add(new T.BoxGeometry(.18, 1.4, .18), fenceM, x, .7, z); for (let y of [.5, 1.1]) add(new T.BoxGeometry(.1, .14, H + 1.4), fenceM, x, y, H / 2) }
  // Ostacoli (stesse posizioni della simulazione).
  let wood = M({ map: tx.planks('#8a5a2e', 3) }), barrelM = M({ color: '#8a5228', roughness: .7 }), hoop = M({ color: '#3a3a40', metalness: .6, roughness: .4 }), crateM = M({ map: tx.crate }), hayM = M({ map: tx.hay, color: '#ffffff' }), cloth = M({ color: '#f2e6cc', side: T.DoubleSide });
  v.props = [];
  for (let o of OBST) {
    let x = o.x * S, z = o.y * S, g = new T.Group(); g.position.set(x, 0, z); scene.add(g); v.props.push(g);
    if (o.k === 'barrels') {
      let r = o.r * S;
      for (let i = 0; i < 2; i++) { let b = add(new T.CylinderGeometry(r * .92, r * .92, 1.05, 18), barrelM, 0, .53 + i * 1.07, 0, g); b.rotation.y = i; for (let y of [-.36, 0, .36]) add(new T.CylinderGeometry(r * .95, r * .95, .06, 18), hoop, 0, .53 + i * 1.07 + y, 0, g, false) }
      add(new T.BoxGeometry(r * 1.4, .5, r * 1.4), crateM, 0, 2.4, 0, g).rotation.y = .6;
    } else if (o.k === 'crates') {
      let w = o.w * S;
      add(new T.BoxGeometry(w, w * .82, w), crateM, 0, w * .41, 0, g); add(new T.BoxGeometry(w * .92, w * .78, w * .92), crateM, .05, w * .82 + w * .39, -.04, g).rotation.y = .25;
      add(new T.BoxGeometry(w * .6, w * .5, w * .6), crateM, -.1, w * 1.6 + w * .25, .1, g).rotation.y = -.4;
    } else if (o.k === 'hay') {
      let w = o.w * S, d = o.h * S;
      for (let i = 0; i < 3; i++) add(new T.BoxGeometry(w / 3 - .04, .62, d), hayM, -w / 3 + i * w / 3, .31, 0, g);
      for (let i = 0; i < 3; i++) add(new T.BoxGeometry(w / 3 - .06, .62, d * .96), hayM, -w / 3 + i * w / 3 + .05, .93, .02, g).rotation.y = (i - 1) * .04;
      for (let i = 0; i < 2; i++) add(new T.BoxGeometry(w / 3 - .06, .62, d * .92), hayM, -w / 6 + i * w / 3, 1.55, 0, g);
      add(new T.BoxGeometry(w / 3 - .08, .6, d * .9), hayM, 0, 2.15, 0, g);
    } else if (o.k === 'wagon') {
      let w = o.w * S, d = o.h * S;
      add(new T.BoxGeometry(w * .9, .6, d * .9), wood, 0, 1.15, 0, g);
      for (let sx of [-1, 1]) for (let sz of [-1, 1]) { let wh = add(new T.TorusGeometry(.6, .07, 6, 18), trim, sx * w * .32, .66, sz * d * .47, g); for (let k = 0; k < 4; k++) { let sp = add(new T.BoxGeometry(.05, 1.15, .05), trim, sx * w * .32, .66, sz * d * .47, g, false); sp.rotation.z = k * Math.PI / 4 } wh.castShadow = true }
      let arc = add(new T.CylinderGeometry(d * .5, d * .5, w * .82, 16, 1, true, 0, Math.PI), cloth, 0, 1.45, 0, g); arc.rotation.z = Math.PI / 2; arc.rotation.y = Math.PI / 2; arc.rotation.order = 'YZX'; arc.rotation.set(0, 0, Math.PI / 2); arc.rotateX(-Math.PI / 2);
      arc.scale.set(1, 1, 1.35);
      for (let i = 0; i < 4; i++) { let rib = add(new T.TorusGeometry(d * .5, .04, 5, 16, Math.PI), trim, -w * .38 + i * w * .253, 1.45, 0, g, false); rib.rotation.y = Math.PI / 2; rib.scale.set(1, 1.35, 1) }
      add(new T.BoxGeometry(1.6, .08, .08), trim, w * .55, .9, 0, g, false);
    } else if (o.k === 'tank') {
      let r = o.r * S;
      add(new T.CylinderGeometry(r, r * 1.04, 2.2, 22), barrelM, 0, 1.1, 0, g);
      for (let y of [.3, 1.1, 1.9]) add(new T.CylinderGeometry(r * 1.05, r * 1.05, .07, 22), hoop, 0, y, 0, g, false);
      add(new T.ConeGeometry(r * 1.15, .7, 22), roof, 0, 2.55, 0, g);
    } else if (o.k === 'pole') {
      add(new T.CylinderGeometry(.13, .16, 4.6, 8), trim, 0, 2.3, 0, g);
      add(new T.BoxGeometry(1.4, .1, .1), trim, 0, 4.1, 0, g);
      let lamp = add(new T.SphereGeometry(.16, 10, 8), new T.MeshStandardMaterial({ color: '#ffe0a0', emissive: '#ffb050', emissiveIntensity: 2 }), .55, 3.85, 0, g, false); lamp.userData.glow = true;
    }
  }
  dressTown(v, T, M, add, W, H);
  // Personaggi.
  v.figs = new Map(); for (let id of v.ids) v.figs.set(id, makeCowboy(v, id));
  // Pistole in mano (vista in prima persona).
  v.hand = new T.Group(); v.camera.add(v.hand); v.guns = {};
  for (let k of GUN_LIST) { let g = makeGun(T, k); g.visible = false; v.hand.add(g); v.guns[k] = g }
  v.flash = new T.PointLight('#ffb050', 0, 7, 2); v.camera.add(v.flash); v.flash.position.set(.3, -.15, -.8);
  // Effetti.
  v.fxRoot = new T.Group(); scene.add(v.fxRoot);
  v.tntRing = new T.Mesh(new T.RingGeometry(2.2, 2.75, 40), new T.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, opacity: .55, depthWrite: false, toneMapped: false, side: T.DoubleSide })); v.tntRing.rotation.x = -Math.PI / 2; v.tntRing.visible = false; scene.add(v.tntRing);
  let dot = new T.Mesh(new T.CircleGeometry(.25, 20), v.tntRing.material); v.tntRing.add(dot);
  v.tumble = makeTumbleweed(T); scene.add(v.tumble); v.tumble.visible = false; v.tumbleAt = 4;
  resize(v);
  import('./three-assets.js?v=3').then(X => { if (play === v && v.scene) X.dressScene(T, v.renderer, v.scene, 'sunset', .4) }).catch(e => console.warn('Duelli: rilievo non caricato', e));
}

// Dettagli della città: lanterne sotto i portici, manifesti WANTED, abbeveratoi, cactus e mulino oltre le staccionate, nuvole.
function dressTown(v, T, M, add, W, H) {
  let scene = v.scene, R = rng(77), trim = M({ color: '#3e220f' }), metal = M({ color: '#3a3a40', metalness: .6, roughness: .4 });
  v.lamps = [];
  for (let side of [-1, 1]) for (let x = -6; x < W + 8; x += 6) {
    let z = side < 0 ? -.35 : H + .35, lx = x + (side > 0 ? 2.5 : 0);
    let lamp = add(new T.BoxGeometry(.18, .26, .18), new T.MeshStandardMaterial({ color: '#ffe0a0', emissive: '#ffa040', emissiveIntensity: 2.2 }), lx, 2.6, z, scene, false);
    let gl = new T.Sprite(new T.SpriteMaterial({ map: v.tx.glow, color: '#ffb060', transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); gl.scale.setScalar(1.3); gl.position.copy(lamp.position); scene.add(gl); v.lamps.push(gl);
    if (R() < .55) { let pz = side < 0 ? -2.12 : H + 2.12, poster = add(new T.PlaneGeometry(.6, .8), M({ map: v.tx.poster, roughness: .9 }), x + 1.6 + (side > 0 ? 2.5 : 0), 1.75, pz, scene, false); poster.rotation.y = side < 0 ? 0 : Math.PI; poster.rotation.z = (R() - .5) * .12 }
    if (R() < .4) { let rx = x + 3 + (side > 0 ? 2.5 : 0), rz = side < 0 ? .25 : H - .25; for (let k of [-.7, .7]) add(new T.BoxGeometry(.1, .9, .1), trim, rx + k, .45, rz, scene); add(new T.BoxGeometry(1.6, .08, .08), trim, rx, .86, rz, scene) }
  }
  // Oltre le staccionate: cactus, mulino a vento e cisterna sopraelevata.
  let cact = M({ color: '#4f7a3a', roughness: .8 });
  const cactus = (x, z, s) => { let g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g); add(new T.CapsuleGeometry(.32, 2.4, 6, 10), cact, 0, 1.5, 0, g); for (let k of [-1, 1]) { let arm = add(new T.CapsuleGeometry(.2, .8, 4, 8), cact, k * .55, 1.7 + k * .2, 0, g); let el = add(new T.CapsuleGeometry(.2, .4, 4, 8), cact, k * .33, 1.35 + k * .2, 0, g); el.rotation.z = Math.PI / 2 } };
  for (let i = 0; i < 16; i++) { let west = i % 2, x = west ? -4 - R() * 22 : W + 4 + R() * 22, z = -8 + R() * (H + 16); cactus(x, z, .6 + R() * .6) }
  let mill = new T.Group(); mill.position.set(W + 9, 0, H * .3); scene.add(mill);
  for (let k of [[-.9, -.9], [.9, -.9], [-.9, .9], [.9, .9]]) { let leg = add(new T.BoxGeometry(.14, 8, .14), trim, k[0] * .6, 4, k[1] * .6, mill); leg.rotation.set(k[1] * .07, 0, -k[0] * .07) }
  v.blades = new T.Group(); v.blades.position.set(-.6, 8.1, 0); mill.add(v.blades);
  for (let i = 0; i < 12; i++) { let b = add(new T.BoxGeometry(.06, 1.5, .25), M({ color: '#d9d2c4' }), 0, .9, 0, v.blades, false); b.geometry.translate(0, 0, 0); let piv = new T.Group(); piv.rotation.x = i / 12 * TAU; piv.add(b); v.blades.add(piv) }
  add(new T.BoxGeometry(.1, .9, 1.8), M({ color: '#7a2412' }), .9, 8.1, 0, mill);
  let tower = new T.Group(); tower.position.set(-9, 0, H * .72); scene.add(tower);
  for (let k of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new T.BoxGeometry(.2, 5, .2), trim, k[0] * 1.2, 2.5, k[1] * 1.2, tower);
  add(new T.CylinderGeometry(1.9, 1.9, 2.6, 18), M({ map: v.tx.planks('#8a5a2e', 9) }), 0, 6.3, 0, tower); add(new T.ConeGeometry(2.1, 1.1, 18), M({ color: '#5a3418' }), 0, 8.15, 0, tower);
  for (let y of [5.3, 7.3]) add(new T.CylinderGeometry(1.95, 1.95, .08, 18), metal, 0, y, 0, tower, false);
  // Nuvole rosate del tramonto.
  for (let i = 0; i < 9; i++) { let c = new T.Sprite(new T.SpriteMaterial({ map: v.tx.cloud, transparent: true, opacity: .55 + R() * .3, depthWrite: false, fog: false })); let a = R() * TAU, d = 120 + R() * 60; c.position.set(W / 2 + Math.cos(a) * d, 30 + R() * 25, H / 2 + Math.sin(a) * d); c.scale.set(70 + R() * 40, 26 + R() * 12, 1); scene.add(c) }
}

function makeGun(T, k) {
  let g = new T.Group(), metal = new T.MeshStandardMaterial({ color: '#b8bec8', metalness: .55, roughness: .35 }), dark = new T.MeshStandardMaterial({ color: '#6a707c', metalness: .5, roughness: .4 }), grip = new T.MeshStandardMaterial({ color: '#a8642e', roughness: .6 }), brass = new T.MeshStandardMaterial({ color: '#d9a64a', metalness: .9, roughness: .3 }), skin = new T.MeshStandardMaterial({ color: '#f0c49a', roughness: .7 }), glove = new T.MeshStandardMaterial({ color: '#8a5228', roughness: .75 }), sleeve = new T.MeshStandardMaterial({ color: '#7a3a22', roughness: .9 });
  const box = (w, h, d, m, x, y, z, p = g) => { let o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o };
  const cyl = (r, l, m, x, y, z, p = g, rx = Math.PI / 2) => { let o = new T.Mesh(new T.CylinderGeometry(r, r, l, 12), m); o.rotation.x = rx; o.position.set(x, y, z); p.add(o); return o };
  const revolver = (p, s) => {
    let h = new T.Group(); p.add(h); h.position.set(s * .2, -.2, -.42);
    cyl(.018, .3, metal, 0, .05, -.22, h); box(.026, .012, .3, dark, 0, .066, -.22, h); cyl(.024, .05, metal, 0, .05, -.37, h);
    let drum = cyl(.042, .085, dark, 0, .028, -.04, h); for (let i = 0; i < 6; i++) { let a = i / 6 * TAU, f = cyl(.011, .088, metal, Math.cos(a) * .036, .028 + Math.sin(a) * .036, -.04, h) }
    box(.046, .05, .16, metal, 0, .03, .02, h); let ham = box(.014, .04, .03, dark, 0, .07, .1, h); ham.rotation.x = -.5;
    let guard = new T.Mesh(new T.TorusGeometry(.03, .006, 6, 14, Math.PI), dark); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -.005, .02); h.add(guard);
    let gr = box(.042, .15, .055, grip, 0, -.065, .09, h); gr.rotation.x = -.38; box(.012, .028, .02, brass, 0, .082, -.36, h); box(.044, .02, .03, brass, 0, -.13, .12, h).rotation.x = -.38;
    let hand = new T.Mesh(new T.SphereGeometry(.058, 12, 10), glove); hand.scale.set(1.05, 1.2, 1.35); hand.position.set(0, -.07, .1); h.add(hand);
    let thumb = new T.Mesh(new T.CapsuleGeometry(.016, .04, 4, 6), glove); thumb.rotation.x = Math.PI / 2; thumb.position.set(s * -.03, -.02, .06); h.add(thumb);
    let cuff = new T.Mesh(new T.CylinderGeometry(.068, .06, .07, 12), glove); cuff.rotation.x = Math.PI / 2 - .2; cuff.position.set(s * .005, -.09, .16); h.add(cuff);
    let arm = new T.Mesh(new T.CylinderGeometry(.05, .065, .5, 10), sleeve); arm.rotation.x = Math.PI / 2 - .2; arm.position.set(s * .02, -.12, .34); h.add(arm);
    h.userData.muzzle = new T.Vector3(0, .045, -.38); return h;
  };
  if (k === 'rev') g.userData.parts = [revolver(g, 1)];
  else if (k === 'dual') g.userData.parts = [revolver(g, 1), revolver(g, -1)];
  else {
    let h = new T.Group(); g.add(h); h.position.set(.2, -.25, -.46);
    let long = k === 'rifle';
    if (k === 'shot') { cyl(.026, .78, dark, -.028, .04, -.38, h); cyl(.026, .78, dark, .028, .04, -.38, h); box(.1, .06, .14, dark, 0, .02, .04, h) }
    else { cyl(.022, .9, dark, 0, .05, -.42, h); cyl(.018, .7, metal, 0, .01, -.32, h); box(.06, .08, .22, brass, 0, .03, .05, h); let lever = box(.012, .05, .14, metal, 0, -.05, .06, h) }
    let fore = box(.07, .06, long ? .4 : .34, grip, 0, -.005, -.25, h);
    let stock = box(.07, .12, .34, grip, 0, -.06, .3, h); stock.rotation.x = .18;
    let hand = new T.Mesh(new T.SphereGeometry(.06, 10, 8), glove); hand.scale.set(1, 1.1, 1.3); hand.position.set(0, -.07, .12); h.add(hand);
    let hand2 = hand.clone(); hand2.position.set(-.02, -.05, -.3); h.add(hand2);
    let arm = new T.Mesh(new T.CylinderGeometry(.05, .065, .5, 10), sleeve); arm.rotation.x = Math.PI / 2 - .2; arm.position.set(.02, -.13, .38); h.add(arm);
    let arm2 = arm.clone(); arm2.position.set(-.16, -.16, -.12); arm2.rotation.set(Math.PI / 2 - .4, 0, .9); h.add(arm2);
    h.userData.muzzle = new T.Vector3(0, .045, long ? -.88 : -.78);
    g.userData.parts = [h];
  }
  for (let p of g.userData.parts) { p.userData.base = p.position.clone(); p.traverse(o => { if (o.isMesh) { o.castShadow = false; o.userData.spFxSkip = true; o.renderOrder = 5 } }) }
  return g;
}

function makeTumbleweed(T) {
  let g = new T.Group(), m = new T.LineBasicMaterial({ color: '#8a6a3a' });
  for (let i = 0; i < 3; i++) { let geo = new T.WireframeGeometry(new T.IcosahedronGeometry(.45 - i * .08, 1)); let l = new T.LineSegments(geo, m); l.rotation.set(i, i * 2, i * 3); g.add(l) }
  return g;
}

function makeCowboy(v, id) {
  let T = v.T, color = new T.Color(v.ctx.color(id) || '#ffffff'), dark = color.clone().multiplyScalar(.45);
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let shirt = new T.MeshStandardMaterial({ color, roughness: .6 }), vest = new T.MeshStandardMaterial({ color: '#4a2a16', roughness: .8 }), jeans = new T.MeshStandardMaterial({ color: '#3a4a6a', roughness: .85 }), boot = new T.MeshStandardMaterial({ color: '#3a2010', roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#f0c49a', roughness: .6 }), hatM = new T.MeshStandardMaterial({ color: '#6b4022', roughness: .8 }), band = new T.MeshStandardMaterial({ color: dark, roughness: .5 }), black = new T.MeshStandardMaterial({ color: '#141418', roughness: .3 }), scarf = new T.MeshStandardMaterial({ color: color.clone().lerp(new T.Color('#ffffff'), .35), roughness: .7 }), metal = new T.MeshStandardMaterial({ color: '#4a4f5a', metalness: .8, roughness: .3 });
  v.flashMats ||= []; v.flashMats.push(shirt);
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  let torso = part(new T.CapsuleGeometry(.27, .42, 6, 14), shirt, 0, 1.15, 0); torso.scale.z = .8;
  let vestParts = [];
  for (let s of [-1, 1]) { let p = part(new T.BoxGeometry(.2, .5, .06), vest, s * .15, 1.18, .2); p.rotation.z = s * .08; vestParts.push(p) }
  vestParts.push(part(new T.BoxGeometry(.5, .5, .1), vest, 0, 1.18, -.2));
  vestParts.push(part(new T.CylinderGeometry(.29, .29, .08, 16), new T.MeshStandardMaterial({ color: '#2a1608' }), 0, .84, 0));
  vestParts.push(part(new T.BoxGeometry(.12, .08, .04), new T.MeshStandardMaterial({ color: '#ffcf5a', metalness: .8, roughness: .3 }), 0, .84, .26));
  let holster = part(new T.BoxGeometry(.08, .2, .1), vest, .3, .72, .04);
  let head = new T.Group(); head.position.set(0, 1.68, 0); rig.add(head);
  part(new T.SphereGeometry(.22, 20, 16), skin, 0, 0, 0, head);
  let white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .3 });
  for (let s of [-1, 1]) { let eye = part(new T.SphereGeometry(.055, 12, 10), white, s * .085, .03, .17, head); eye.scale.z = .6; part(new T.SphereGeometry(.03, 8, 6), black, s * .085, .03, .205, head); let brow = part(new T.BoxGeometry(.08, .02, .02), new T.MeshStandardMaterial({ color: '#3a2010' }), s * .08, .08, .2, head); brow.rotation.z = -s * .2 }
  let stache = part(new T.TorusGeometry(.07, .022, 6, 12, Math.PI), new T.MeshStandardMaterial({ color: '#3a2010' }), 0, -.06, .2, head); stache.rotation.z = Math.PI;
  part(new T.ConeGeometry(.2, .18, 4, 1), scarf, 0, -.22, .08, head).rotation.x = Math.PI;
  let hat = new T.Group(); hat.position.set(0, .14, 0); head.add(hat);
  let brim = part(new T.CylinderGeometry(.42, .44, .035, 24), hatM, 0, 0, 0, hat); brim.scale.z = .82;
  part(new T.CylinderGeometry(.2, .24, .26, 16), hatM, 0, .14, 0, hat);
  part(new T.CylinderGeometry(.245, .245, .06, 16), band, 0, .05, 0, hat);
  let dent = part(new T.BoxGeometry(.04, .04, .3), hatM, 0, .27, 0, hat);
  for (let s of [-1, 1]) { let curl = part(new T.CylinderGeometry(.14, .14, .035, 12, 1, false, 0, Math.PI), hatM, s * .4, .06, 0, hat); curl.rotation.set(0, s > 0 ? Math.PI / 2 : -Math.PI / 2, s * .6) }
  part(new T.TorusGeometry(.3, .025, 6, 20, Math.PI * 1.2), new T.MeshStandardMaterial({ color: '#c9a04a', metalness: .6, roughness: .4 }), 0, .9, .02).rotation.set(Math.PI / 2, 0, -Math.PI * .1);
  const limb = (x, y, len, r, mat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(r, len, 4, 8), mat, 0, -len / 2 - .04, 0, piv); return piv };
  let armL = limb(-.36, 1.42, .42, .085, shirt), armR = limb(.36, 1.42, .42, .085, shirt);
  part(new T.SphereGeometry(.08, 8, 6), skin, 0, -.56, 0, armL); part(new T.SphereGeometry(.08, 8, 6), skin, 0, -.56, 0, armR);
  let gun = new T.Group(); gun.position.set(0, -.58, .06); armR.add(gun);
  part(new T.BoxGeometry(.05, .06, .3), metal, 0, 0, .12, gun); part(new T.BoxGeometry(.045, .14, .06), new T.MeshStandardMaterial({ color: '#7a4a22' }), 0, -.07, -.01, gun);
  let legL = limb(-.14, .84, .48, .1, jeans), legR = limb(.14, .84, .48, .1, jeans);
  for (let L of [legL, legR]) { let b = part(new T.BoxGeometry(.18, .2, .3), boot, 0, -.62, .05, L) }
  let chapM = new T.MeshStandardMaterial({ color: '#7a4a28', roughness: .8, side: T.DoubleSide });
  for (let L of [legL, legR]) { part(new T.CylinderGeometry(.125, .115, .46, 10, 1, true, -Math.PI * .1, Math.PI * 1.2), chapM, 0, -.28, 0, L); part(new T.BoxGeometry(.19, .05, .1), boot, 0, -.73, -.08, L) }
  let ring = new T.Mesh(new T.RingGeometry(.46, .58, 32), new T.MeshBasicMaterial({ color, transparent: true, opacity: .75, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
  let blob = new T.Mesh(new T.CircleGeometry(.5, 20), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .25, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .02; g.add(blob);
  if (wearOutfit(T, { g, head }, outfitOf(v.r, id), { r: .22, yaw: Math.PI, noHat: !outfitOf(v.r, id)?.hat, torso, torsoDeco: vestParts })?.hat) hat.visible = false;
  v.scene.add(g);
  // Cartellino col nome e la faccia del personaggio.
  let tag = document.createElement('div'); tag.className = 'dw-tag'; tag.style.setProperty('--ink', v.ctx.color(id));
  tag.innerHTML = pic(v.ctx, v.r.players[id]) + '<span>' + esc(name(v, id).slice(0, 14)) + '</span>';
  v.stage.querySelector('#dwTags').append(tag);
  return { g, rig, head, hat, armL, armR, legL, legR, gun, shirt, tag, phase: 0, fall: 0, kick: 0, hatFly: 0, x: 0, z: 0, yaw: 0 };
}

function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 84 : 70; v.camera.updateProjectionMatrix();
  // Le pistole restano in basso a destra anche in verticale.
  if (v.hand) { v.hand.position.set(v.portrait ? -.06 : 0, v.portrait ? -.02 : 0, v.portrait ? .08 : 0) }
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function frame(v, dt, ts) {
  let ctx = v.ctx, r = v.r, m = r.mini;
  if (m?.stage !== 'duelPlay' || m.duelKey !== v.key) return;
  let now = ctx.now(), sim = v.sim = ctx.sim(r, Math.min(now, m.deadline), v.active ? ctx.uid : '', v.active ? v.pending : []);
  if (!sim?.players) return;
  // Effetti degli eventi nuovi.
  if (v.evN < 0) v.evN = sim.ev.length ? sim.ev.at(-1).n : 0;
  for (let e of sim.ev) if (e.n > v.evN) { v.evN = e.n; if (sim.tick - e.t < 30) event(v, sim, e) }
  if (sim.ev.length && sim.ev.at(-1).n < v.evN) v.evN = sim.ev.at(-1).n;
  hud(v, sim, now);
  if (!v.scene) return;
  let T = v.T;
  // Posizioni ammorbidite: interpolazione tra i tick e piccole correzioni morbide.
  let frac = clamp((now - m.startsAt - sim.tick * DW.DT) / DW.DT, 0, 1), roundKey = sim.round + ':' + sim.phase;
  // Ogni giocatore ha la posizione del tick precedente e di quello attuale: in mezzo si interpola, così il
  // movimento scorre a 60 fps anche se la simulazione va a 20 passi al secondo.
  for (let p of sim.players) {
    let o = v.vis.get(p.id), snap = !o || (sim.phase === 'slot' && sim.pt < 3);
    if (snap) { o = { x: p.x, y: p.y, ax: p.x, ay: p.y, bx: p.x, by: p.y, tick: sim.tick, yaw: yawRad(p.yaw), spd: 0, side: 0 }; v.vis.set(p.id, o) }
    if (o.tick !== sim.tick) {
      let jump = Math.hypot(p.x - o.bx, p.y - o.by) > 60 || sim.tick < o.tick || sim.tick - o.tick > 3;
      o.ax = jump ? p.x : o.bx; o.ay = jump ? p.y : o.by; o.bx = p.x; o.by = p.y; o.tick = sim.tick;
    }
    let tx = lerp(o.ax, o.bx, frac), ty = lerp(o.ay, o.by, frac), own = p.id === v.uid && v.active;
    // Le correzioni dalla rete (solo per l'avversario) si assorbono in fretta ma senza scatti.
    let k = own ? 1 : 1 - Math.exp(-dt * 22), px = o.x, py = o.y;
    o.x += (tx - o.x) * k; o.y += (ty - o.y) * k; o.yaw += angDiff(yawRad(p.yaw), o.yaw) * (1 - Math.exp(-dt * 16));
    let vx = (o.x - px) / Math.max(dt, .001), vy = (o.y - py) / Math.max(dt, .001), sp = Math.hypot(vx, vy);
    o.spd += (Math.min(1.4, sp / DW.SPEED) - o.spd) * (1 - Math.exp(-dt * 10));
    let fy = own ? v.yaw : o.yaw, lat = (-Math.sin(fy) * vx + Math.cos(fy) * vy) / DW.SPEED;
    o.side += (clamp(lat, -1, 1) - o.side) * (1 - Math.exp(-dt * 8));
    o.moving = o.spd > .15;
  }
  if (sim.phase === 'slot' && sim.pt < 3 && v.active && v.roundSeen !== sim.round) { v.roundSeen = sim.round; v.yaw = yawRad(SPAWN[v.ids.indexOf(v.meId)].yaw) }
  // Personaggi.
  for (let p of sim.players) {
    let f = v.figs.get(p.id), o = v.vis.get(p.id); if (!f || !o) continue;
    let fp = p.id === v.meId; f.g.visible = !fp;
    f.g.position.set(o.x * S, 0, o.y * S); f.g.rotation.y = Math.PI / 2 - o.yaw;
    let speed = p.hp > 0 && sim.phase === 'fight' ? Math.min(1.2, o.spd) : 0; f.phase += dt * 10 * speed; let sw = Math.sin(f.phase) * .65 * Math.min(1, speed * 1.4);
    f.rig.rotation.z = -o.side * .08;
    f.legL.rotation.x = sw; f.legR.rotation.x = -sw; f.armL.rotation.x = -sw * .6;
    f.kick = Math.max(0, f.kick - dt * 6);
    f.armR.rotation.x = sim.phase === 'fight' && p.hp > 0 ? -1.45 + f.kick * .6 : -.15;
    f.rig.position.y = Math.abs(Math.sin(f.phase)) * .05 * speed;
    let dead = p.hp <= 0; f.fall = clamp(f.fall + (dead ? dt * 2.4 : -dt * 4), 0, 1);
    f.rig.rotation.x = -f.fall * 1.45; f.rig.position.z = -f.fall * .4;
    f.hatFly = dead ? Math.min(1, f.hatFly + dt * 1.3) : 0;
    f.hat.position.set(0, .14 + Math.sin(f.hatFly * Math.PI) * .9 + f.hatFly * -.2, -f.hatFly * .8); f.hat.rotation.x = -f.hatFly * 5;
    f.shirt.emissive?.setRGB(p.flash > 0 ? .9 : 0, p.flash > 0 ? .9 : 0, p.flash > 0 ? .9 : 0);
  }
  // Telecamera: prima persona per chi gioca (o chi lo guarda), altrimenti inquadratura da regista.
  let cam = v.camera, me = v.meId ? sim.players.find(p => p.id === v.meId) : null, foe = me ? sim.players.find(p => p !== me) : null;
  if (me) {
    let o = v.vis.get(me.id), yaw = v.active ? v.yaw : o.yaw, dead = me.hp <= 0;
    // Mira assistita leggera su telefono: il mirino viene attirato dall'avversario quando ci passa sopra.
    if (v.active && v.touch && foe && foe.hp > 0 && sim.phase === 'fight' && dwSees(me, foe)) { let ov = v.vis.get(foe.id), want = Math.atan2(ov.y - o.y, ov.x - o.x), d = angDiff(want, v.yaw); if (Math.abs(d) < .14) v.yaw += d * Math.min(1, dt * 2.6) }
    // Lo sguardo del dito arriva subito ma ammorbidito su 2-3 fotogrammi: niente scatti a 20 Hz del touch.
    if (v.lookV) { let take = v.lookV * (1 - Math.exp(-dt * 38)); v.yaw += take; v.lookV -= take; if (Math.abs(v.lookV) < 1e-4) v.lookV = 0 }
    if (v.active && !v.touch) { let kt = (v.keys.has('ArrowRight') ? 1 : 0) - (v.keys.has('ArrowLeft') ? 1 : 0); v.yaw += kt * dt * 2.4 }
    v.walk = (v.walk || 0) + dt * 10.5 * o.spd; let bob = dead ? 0 : Math.sin(v.walk) * .03 * Math.min(1, o.spd), sway = dead ? 0 : Math.cos(v.walk * .5) * .02 * Math.min(1, o.spd);
    if (sim.phase === 'slot') v.deadT = 0;
    v.deadT = dead ? Math.min(1, (v.deadT || 0) + dt * 1.6) : Math.max(0, (v.deadT || 0) - dt * 3);
    cam.position.set(o.x * S + Math.sin(yaw) * -sway, EYE + bob - v.deadT * 1.15, o.y * S + Math.cos(yaw) * sway);
    cam.rotation.set(-v.deadT * .35 + v.recoil * .08, -yaw - Math.PI / 2, v.deadT * .5 - o.side * .035);
    // Campo visivo un po' più largo quando si corre (sensazione di velocità, soprattutto con gli Speroni).
    let fov0 = v.portrait ? 84 : 70, fov = fov0 + o.spd * (me.power === 'spurs' ? 7 : 3); if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix() }
    if (v.shake > 0) { cam.position.x += (Math.random() - .5) * v.shake * .08; cam.position.y += (Math.random() - .5) * v.shake * .06; v.shake = Math.max(0, v.shake - dt * 4) }
    // Arma in mano.
    for (let k of GUN_LIST) v.guns[k].visible = k === me.gun && !dead;
    let gun = v.guns[me.gun], g = GUNS[me.gun]; v.recoil = Math.max(0, v.recoil - dt * 7);
    let rl = me.reload > 0 ? 1 - me.reload / g.reload : 0, rlA = me.reload > 0 ? Math.sin(rl * Math.PI) : 0, drink = me.drink > 0 ? Math.sin(me.drink / 12 * Math.PI) : 0;
    gun.userData.parts.forEach((h, i) => { let b = h.userData.base, alt = me.gun === 'dual' ? (v.shotCount % 2 === i ? 1 : .3) : 1; h.position.set(b.x, b.y - rlA * .25 - drink * .3 + Math.sin(ts / 210) * .004 + bob * .3, b.z + v.recoil * .09 * alt); h.rotation.set(v.recoil * .45 * alt + rlA * .9, 0, rlA * (i ? -1 : 1) * .6) });
    v.flash.intensity = Math.max(0, v.flash.intensity - dt * 60);
    // Dinamite: cerchio a terra dove cadrebbe il candelotto lanciato adesso.
    let showT = me.power === 'tnt' && me.uses > 0 && me.hp > 0 && sim.phase === 'fight';
    v.tntRing.visible = showT; v.tntGood = false;
    if (showT) {
      let c = Math.cos(yaw), sn = Math.sin(yaw), far = clamp(dwRay(o.x, o.y, c, sn) - 12, 30, 230), lx = o.x + c * far, ly = o.y + sn * far;
      v.tntRing.position.set(lx * S, .05, ly * S); v.tntRing.rotation.z = ts / 900;
      if (foe) { let ov = v.vis.get(foe.id); v.tntGood = foe.hp > 0 && Math.hypot(ov.x - lx, ov.y - ly) < 85 }
      v.tntRing.material.color.set(v.tntGood ? '#ffd23a' : '#ff5a2a'); v.tntRing.material.opacity = v.tntGood ? .85 : .45;
    }
    // Mirino rosso quando l'avversario è sotto tiro.
    let cross = v.stage.querySelector('#dwCross');
    if (cross && foe) { let ov = v.vis.get(foe.id), dx = ov.x - o.x, dy = ov.y - o.y, dist = Math.hypot(dx, dy), d = Math.abs(angDiff(Math.atan2(dy, dx), yaw)), rad = Math.atan((DW.R + 3 + dist * g.assist) / Math.max(1, dist)); let onT = foe.hp > 0 && d < rad && dist < g.range && dwSees(me, foe); if (v.hud.cross !== onT) { v.hud.cross = onT; cross.classList.toggle('on', onT) } }
  } else {
    let [a, b] = sim.players.map(p => v.vis.get(p.id)), mx = (a.x + b.x) / 2 * S, mz = (a.y + b.y) / 2 * S, sep = Math.hypot(a.x - b.x, a.y - b.y) * S;
    let tx = mx, tz = Math.min(DW.H * S - .6, mz + 6 + sep * .3), ty = 5.5 + sep * .28;
    v.camPos ||= new T.Vector3(tx, ty, tz); v.camPos.lerp(new T.Vector3(tx, ty, tz), 1 - Math.exp(-dt * 2));
    cam.position.copy(v.camPos); cam.lookAt(mx, .6, mz - 1);
    if (v.shake > 0) { cam.position.x += (Math.random() - .5) * v.shake * .1; v.shake = Math.max(0, v.shake - dt * 4) }
  }
  // Cartellini dei nomi.
  for (let p of sim.players) {
    let f = v.figs.get(p.id), o = v.vis.get(p.id), el = f.tag; if (p.id === v.meId) { el.classList.add('hide'); continue }
    let pos = new T.Vector3(o.x * S, 2.25, o.y * S).project(cam), hide = pos.z > 1 || Math.abs(pos.x) > 1.1 || Math.abs(pos.y) > 1.1 || (me && !dwSees(me, p));
    el.classList.toggle('hide', hide); if (!hide) el.style.transform = `translate(${((pos.x + 1) / 2 * v.w).toFixed(1)}px,${((1 - pos.y) / 2 * v.h).toFixed(1)}px) translate(-50%,-100%)`;
  }
  updateFx(v, sim, dt, ts);
  v.renderer.render(v.scene, cam);
}

function fxSprite(v, map, color, x, y, z, size, life, opts = {}) {
  let T = v.T, s = new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: opts.add ? T.AdditiveBlending : T.NormalBlending, toneMapped: !opts.add, opacity: opts.opacity ?? 1 }));
  s.position.set(x, y, z); s.scale.setScalar(size); v.fxRoot.add(s);
  v.fx.push({ o: s, life, t: 0, size, grow: opts.grow ?? 0, vy: opts.vy ?? 0, vx: opts.vx ?? 0, vz: opts.vz ?? 0, g: opts.g ?? 0, fade: opts.fade ?? 1 }); return s;
}
function tracer(v, x0, y0, z0, x1, y1, z1, color) {
  let T = v.T, a = new T.Vector3(x0, y0, z0), b = new T.Vector3(x1, y1, z1), len = a.distanceTo(b);
  let m = new T.Mesh(new T.CylinderGeometry(.018, .018, len, 4, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); v.fxRoot.add(m);
  v.fx.push({ o: m, life: .12, t: 0, size: 0, tracer: true });
}
function event(v, sim, e) {
  let T = v.T, mine = e.id === v.meId, s3 = (x, y, h) => [x * S, h, y * S];
  if (e.k === 'shot') {
    let shooter = sim.players.find(p => p.id === e.id);
    if (mine) { v.recoil = 1; v.shotCount = (v.shotCount || 0) + 1; if (v.flash) v.flash.intensity = 6; sfx(v, e.gun); v.shake = Math.max(v.shake, e.gun === 'shot' ? 1.2 : .4) }
    else sfx(v, e.gun, v.meId ? .85 : .6);
    let f = v.figs?.get(e.id); if (f) f.kick = 1;
    if (!v.scene) return;
    // Bocca da fuoco: dalla pistola in mano (prima persona) o dalla mano del cowboy.
    let from;
    if (mine) { let part = v.guns[e.gun].userData.parts[e.gun === 'dual' ? (v.shotCount % 2 ? 0 : 1) % v.guns[e.gun].userData.parts.length : 0]; from = part.localToWorld(part.userData.muzzle.clone()); fxSprite(v, v.tx.glow, '#ffd080', from.x, from.y, from.z, .5, .07, { add: true }) }
    else { from = new T.Vector3(...s3(e.x, e.y, 1.42)); fxSprite(v, v.tx.glow, '#ffd080', from.x, from.y, from.z, .9, .08, { add: true }) }
    fxSprite(v, v.tx.puff, '#d8d0c4', from.x, from.y, from.z, mine ? .12 : .25, .9, { grow: 3, vy: .35, opacity: .35 });
    for (let [x, y, hit] of e.to) {
      let [tx, ty, tz] = s3(x, y, hit ? 1.3 : 1.25 + Math.random() * .3); tracer(v, from.x, from.y, from.z, tx, ty, tz, '#ffe6a0');
      if (hit) { for (let i = 0; i < 5; i++) fxSprite(v, v.tx.star, '#ffe35a', tx, ty, tz, .25, .5, { vx: (Math.random() - .5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - .5) * 3, g: 6 }) }
      else { fxSprite(v, v.tx.puff, '#e8c9a0', tx, ty, tz, .3, .6, { grow: 1.2, vy: .4, opacity: .8 }); for (let i = 0; i < 4; i++) fxSprite(v, v.tx.chip, '#8a5a2e', tx, ty, tz, .08, .6, { vx: (Math.random() - .5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - .5) * 3, g: 9 }); fxSprite(v, v.tx.hole, '#ffffff', tx, ty, tz, .14, 6, { fade: 1 }); if (Math.random() < .3) sfx(v, 'ric', .6) }
    }
  } else if (e.k === 'hit') {
    if (e.id === v.meId) { v.shake = Math.max(v.shake, 1); let h = v.stage.querySelector('#dwHurt'); h.classList.remove('go', 'luck'); void h.offsetWidth; h.classList.add('go'); sfx(v, 'ouch') }
    else if (e.by === v.meId) { let mk = v.stage.querySelector('#dwMark'); mk?.classList.remove('go'); void mk?.offsetWidth; mk?.classList.add('go'); sfx(v, 'hit') }
  } else if (e.k === 'lucky') {
    sfx(v, 'lucky'); msg(v, '🍀 ' + (e.id === v.meId ? 'Fortuna! Il colpo ti ha mancato' : 'Fortuna! ' + name(v, e.id) + ' schiva il colpo'));
    if (e.id === v.meId) { let h = v.stage.querySelector('#dwHurt'); h.classList.remove('go'); h.classList.add('luck'); void h.offsetWidth; h.classList.add('go') }
    if (v.scene) for (let i = 0; i < 6; i++) fxSprite(v, v.tx.star, '#7dff9a', e.x * S, 1.4, e.y * S, .22, .7, { vx: (Math.random() - .5) * 2, vy: 1.5, vz: (Math.random() - .5) * 2, g: 3 });
  } else if (e.k === 'reload') { if (mine) sfx(v, 'reload', .8) }
  else if (e.k === 'throw') { sfx(v, 'fuse'); if (mine) v.recoil = .6 }
  else if (e.k === 'boom') {
    sfx(v, 'boom'); v.shake = Math.max(v.shake, v.meId ? 2.2 : 1.5);
    if (v.scene) { fxSprite(v, v.tx.glow, '#ffb050', e.x * S, 1, e.y * S, 2, .35, { add: true, grow: 6 }); for (let i = 0; i < 14; i++) fxSprite(v, v.tx.puff, '#9a7a5a', e.x * S, .5, e.y * S, .8, 1.4, { grow: 2, vx: (Math.random() - .5) * 5, vy: 1 + Math.random() * 2.5, vz: (Math.random() - .5) * 5, opacity: .8 }) }
  } else if (e.k === 'drink') { if (mine) sfx(v, 'drink'); msg(v, '🥤 ' + (mine ? 'Sarsaparilla! +2 cuori' : name(v, e.id) + ' beve la sarsaparilla')) }
  else if (e.k === 'draw') { sfx(v, 'bell'); banner(v, 'DRAW!', 'Round ' + e.round + ' · spara!', 'draw'); let me = sim.players.find(p => p.id === v.meId); if (me && v.active) setTimeout(() => { if (play === v) tip(v, me.power, 4200) }, 900) }
  else if (e.k === 'round') {
    let w = e.id, mineWin = w && w === v.meId, last = sim.players.some(p => p.wins >= DW.WIN) || sim.round >= DW.ROUNDS;
    let big = !w ? 'PAREGGIO' : v.meId ? (mineWin ? 'ROUND VINTO!' : 'ROUND PERSO') : name(v, w).toUpperCase();
    if (last) { let [a, b] = sim.players.slice().sort((x, y) => y.wins - x.wins || y.hpSum - x.hpSum || y.landed - x.landed); let champ = a.wins > b.wins || a.hpSum > b.hpSum || a.landed > b.landed ? a.id : ''; big = !champ ? 'PAREGGIO' : v.meId ? (champ === v.meId ? 'HAI VINTO!' : 'HAI PERSO') : name(v, champ).toUpperCase() + ' VINCE'; sfx(v, champ && (champ === v.meId || !v.meId) ? 'win' : 'lose') }
    else sfx(v, mineWin || !v.meId ? 'win' : 'lose', .7);
    banner(v, big, last ? 'Fine del duello' : (w ? name(v, w) + ' vince il round ' + e.round : 'Nessuno vince il round ' + e.round));
  } else if (e.k === 'slot') { v.slotTicks = -1 }
}
function banner(v, big, small, cls = '') {
  let el = v.stage.querySelector('#dwBanner'); el.className = 'dw-banner df-west'; el.innerHTML = '<b>' + esc(big) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : ''); void el.offsetWidth; el.classList.add('go'); if (cls) el.classList.add(cls);
}
function tip(v, power, ms = 4000) {
  let P = POWERS[power], H = HOW[power], el = v.stage.querySelector('#dwTip'); if (!el) return;
  el.innerHTML = '<i>' + P.icon + '</i><div><b>' + esc(P.name) + '<em>' + (H.kind === 'TOCCA' ? (v.touch ? '👆 TOCCA POTERE' : '⌨️ TASTO E') : '✓ SEMPRE ATTIVO') + '</em></b><span>' + esc(v.touch ? H.touch : H.pc) + '</span></div>';
  el.classList.add('on'); clearTimeout(v.tipT); v.tipT = setTimeout(() => el.classList.remove('on'), ms);
}
function msg(v, text) { let el = v.stage.querySelector('#dwMsg'); el.textContent = text; el.classList.add('on'); clearTimeout(v.msgT); v.msgT = setTimeout(() => el.classList.remove('on'), 1800) }

function updateFx(v, sim, dt, ts) {
  let T = v.T;
  for (let f of v.fx) {
    f.t += dt; let k = f.t / f.life;
    if (f.tracer) { f.o.material.opacity = .9 * (1 - k); continue }
    f.vy -= f.g * dt; f.o.position.x += f.vx * dt; f.o.position.y += f.vy * dt; f.o.position.z += f.vz * dt;
    f.o.scale.setScalar(f.size * (1 + f.grow * k)); f.o.material.opacity = (f.o.material.userData.o0 ??= f.o.material.opacity) * (1 - k);
  }
  for (let f of v.fx) if (f.t >= f.life) { v.fxRoot.remove(f.o); f.o.geometry?.dispose?.(); f.o.material.dispose() }
  v.fx = v.fx.filter(f => f.t < f.life);
  // Candelotti di dinamite in volo e a terra.
  v.tnt ||= new Map();
  let seen = new Set();
  for (let b of sim.tnt || []) {
    let key = b.id + ':' + b.t0; seen.add(key);
    let o = v.tnt.get(key);
    if (!o) { o = new T.Group(); let st = new T.Mesh(new T.CylinderGeometry(.07, .07, .42, 10), new T.MeshStandardMaterial({ color: '#c2301c', roughness: .6 })); st.rotation.z = Math.PI / 2; o.add(st); let sp = new T.Sprite(new T.SpriteMaterial({ map: v.tx.glow, color: '#ffd060', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); sp.scale.setScalar(.35); sp.position.set(.25, .05, 0); o.add(sp); o.userData.spark = sp; v.scene.add(o); v.tnt.set(key, o) }
    let k = clamp((sim.tick - b.t0) / 10, 0, 1), x = lerp(b.fx, b.x, k) * S, z = lerp(b.fy, b.y, k) * S, y = .12 + Math.sin(k * Math.PI) * 2.2 + (1 - k) * 1.2;
    o.position.set(x, y, z); o.rotation.y = ts / 200 * (k < 1 ? 3 : .2); o.userData.spark.scale.setScalar(.25 + Math.random() * .25);
  }
  for (let [key, o] of v.tnt) if (!seen.has(key)) { v.scene.remove(o); v.tnt.delete(key) }
  if (v.blades) v.blades.rotation.x += dt * .8;
  if (v.lamps) for (let i = 0; i < v.lamps.length; i++) v.lamps[i].material.opacity = .45 + Math.sin(ts / 130 + i * 1.7) * .05 + Math.sin(ts / 53 + i) * .03;
  // Rotolacampo che attraversa la strada ogni tanto.
  v.tumbleAt -= dt;
  if (v.tumbleAt <= 0 && !v.tumble.visible) { v.tumble.visible = true; v.tumbleX = -3; v.tumbleZ = 2 + Math.random() * (DW.H * S - 4); v.tumbleAt = 14 + Math.random() * 10 }
  if (v.tumble.visible) { v.tumbleX += dt * 3.2; v.tumble.position.set(v.tumbleX, .45 + Math.abs(Math.sin(v.tumbleX * 1.7)) * .35, v.tumbleZ + Math.sin(v.tumbleX * .4) * .8); v.tumble.rotation.z -= dt * 7; if (v.tumbleX > DW.W * S + 3) v.tumble.visible = false }
}

// ---------------------------------------------------------------------------------------------
// Interfaccia
// ---------------------------------------------------------------------------------------------
function hud(v, sim, now) {
  let m = v.r.mini, root = v.stage, h = v.hud;
  for (let p of sim.players) {
    let key = p.hp + '/' + p.maxHp;
    if (h['hp' + p.id] !== key) {
      let before = h['hpv' + p.id] ?? p.hp; h['hp' + p.id] = key; h['hpv' + p.id] = p.hp;
      let el = root.querySelector('[data-hp="' + CSS.escape(p.id) + '"]'); if (el) el.innerHTML = hearts(p.hp, p.maxHp, before > p.hp ? before : p.hp);
    }
    let kit = GUNS[p.gun].icon + ' ' + GUNS[p.gun].name + ' · ' + POWERS[p.power].icon + (p.power === 'shoe' && !p.shoe ? '' : '') + ' ' + POWERS[p.power].name;
    let showKit = sim.phase !== 'slot' || sim.pt >= 46 ? kit : '🎰 …';
    if (h['kit' + p.id] !== showKit) { h['kit' + p.id] = showKit; let el = root.querySelector('[data-kit="' + CSS.escape(p.id) + '"]'); if (el) el.textContent = showKit }
  }
  let started = now >= m.startsAt;
  let ordered = v.meId && sim.players[0].id !== v.meId ? sim.players.slice().reverse() : sim.players;
  let wins = ordered.map(p => '<span style="color:' + v.ctx.color(p.id) + '">' + Array.from({ length: DW.WIN }, (_, i) => '<i class="' + (i < p.wins ? 'on' : '') + '">⭐</i>').join('') + '</span>').join('<b>·</b>');
  if (h.wins !== wins) { h.wins = wins; root.querySelector('#dwWins').innerHTML = wins }
  let time = !started ? '—' : sim.phase === 'fight' ? String(Math.max(0, Math.ceil((DW.FIGHT - sim.pt) * DW.DT / 1000))) : sim.phase === 'slot' ? '🎰' : '✋';
  if (h.time !== time) { h.time = time; let el = root.querySelector('#dwTime'); el.textContent = time; el.classList.toggle('hurry', sim.phase === 'fight' && DW.FIGHT - sim.pt < 100) }
  let rl = 'ROUND ' + sim.round + ' / ' + DW.ROUNDS;
  if (h.round !== rl) { h.round = rl; root.querySelector('#dwRound').textContent = rl }
  // Conto alla rovescia prima della prima slot.
  let count = !started ? String(Math.max(1, Math.ceil((m.startsAt - now) / 1000))) : '';
  if (h.count !== count) { h.count = count; root.querySelector('#dwCount').textContent = count }
  // Slot machine.
  slot(v, sim, started);
  // Arma e potere.
  let me = v.meId ? sim.players.find(p => p.id === v.meId) : null;
  let hideKit = sim.phase === 'slot';
  if (h.hideKit !== hideKit) { h.hideKit = hideKit; for (let el of root.querySelectorAll('#dwGun,#dwPow')) el.style.visibility = hideKit ? 'hidden' : '' }
  if (me) {
    let g = GUNS[me.gun], ammo = me.gun + ':' + me.ammo + ':' + (me.reload > 0);
    let kitKey = sim.round + ':' + me.gun + ':' + me.power;
    if (!hideKit && h.kitKey !== kitKey) { let first = !h.kitKey; h.kitKey = kitKey; if (!first || sim.round > 1) for (let el of root.querySelectorAll('#dwGun,#dwPow,#dwItem')) { el.classList.remove('dw-swap'); void el.offsetWidth; el.classList.add('dw-swap') } }
    if (h.ammo !== ammo) { h.ammo = ammo; root.querySelector('#dwGunName').textContent = g.icon + ' ' + g.name + (me.reload > 0 ? ' · ricarica…' : ''); root.querySelector('#dwAmmo').innerHTML = Array.from({ length: g.mag }, (_, i) => '<i class="' + (i < me.ammo ? '' : 'off') + '"></i>').join('') }
    let rlEl = root.querySelector('#dwRl'); rlEl.classList.toggle('on', me.reload > 0); if (me.reload > 0) rlEl.firstChild.style.width = ((1 - me.reload / g.reload) * 100).toFixed(0) + '%';
    let P = POWERS[me.power], usable = P.uses > 0, pow = me.power + ':' + me.uses + ':' + me.shoe;
    if (h.pow !== pow) {
      h.pow = pow;
      let txt = me.power === 'tnt' ? 'Dinamite × ' + me.uses : me.power === 'soda' ? (me.uses ? 'Sarsaparilla' : 'Sarsaparilla bevuta') : me.power === 'shoe' ? (me.shoe ? 'Ferro di cavallo pronto' : 'Ferro di cavallo usato') : P.name;
      root.querySelector('#dwPow').innerHTML = '<small>POTERE · ' + (usable ? (me.uses ? 'PREMI E' : 'USATO') : 'SEMPRE ATTIVO') + '</small>' + P.icon + ' ' + esc(txt) + '<small>' + esc(howShort(me.power)) + '</small>';
      let kp = root.querySelector('#dwKp'); if (kp) kp.innerHTML = '<small>POTERE</small><br>' + P.icon + ' ' + esc(txt) + (usable ? '' : ' ✓');
      let ib = root.querySelector('#dwItem'); if (ib) { ib.querySelector('#dwItemIcon').textContent = P.icon; ib.querySelector('#dwItemTxt').textContent = usable ? (me.uses ? (me.power === 'tnt' ? 'LANCIA' : 'BEVI') : 'USATO') : 'ATTIVO ✓'; ib.querySelector('#dwItemN').textContent = usable && me.uses ? me.uses : ''; ib.classList.toggle('passive', !usable); ib.classList.toggle('off', usable && me.uses <= 0) }
    }
    root.querySelector('#dwDead')?.classList.toggle('on', me.hp <= 0);
    let ready = sim.phase === 'fight' && me.hp > 0 && ((me.power === 'soda' && me.uses > 0 && me.hp <= me.maxHp - 2) || (me.power === 'tnt' && me.uses > 0 && v.tntGood));
    if (h.ready !== ready) { h.ready = ready; root.querySelector('#dwItem')?.classList.toggle('ready', ready) }
  }
  if (v.active && !v.touch) { let ask = !v.locked && !v.noLock && started; if (h.ask !== ask) { h.ask = ask; root.classList.toggle('dw-ask', ask) } }
  // Avvisi di rete come prima.
  let notice = '';
  if (v.sendError) notice = '⚠️ I tuoi comandi non arrivano agli altri: ' + v.sendError.slice(0, 60);
  else if (started && !sim.done && now - m.startsAt > 4000) {
    let tick = Math.floor((now - m.startsAt) / DW.DT), late = v.ids.find(id => id !== v.uid && !v.r.players[id]?.cpu && tick - ((m.duelInputs?.[id] || []).at(-1)?.tick || 0) > 100);
    if (late) notice = '📡 In attesa dei comandi di ' + name(v, late) + '…';
  }
  if (h.notice !== notice) { h.notice = notice; if (notice) msg(v, notice) }
}

function slot(v, sim, started) {
  let el = v.stage.querySelector('#dwSlot'), show = started && sim.phase === 'slot', h = v.hud;
  if (h.slotOn !== show) { h.slotOn = show; el.classList.toggle('on', show) }
  if (!show) return;
  let me = sim.players.find(p => p.id === v.meId) || sim.players[0], foe = sim.players.find(p => p !== me), key = sim.round + ':' + me.id;
  if (h.slotKey !== key) {
    h.slotKey = key; h.reelG = h.reelP = -1;
    el.querySelector('#dwSlotRound').textContent = sim.round;
    el.querySelector('#dwReelG ul').innerHTML = reelList('gun', me.gun, sim.round);
    el.querySelector('#dwReelP ul').innerHTML = reelList('power', me.power, sim.round + 2);
    el.querySelector('#dwRes').innerHTML = v.meId ? '' : esc(name(v, me.id)); el.querySelector('#dwFoe').textContent = '';
    el.classList.remove('found'); el.querySelector('#dwFound').innerHTML = ''; el.querySelector('#dwReelG').classList.remove('stop'); el.querySelector('#dwReelP').classList.remove('stop');
  }
  const spin = (sel, stopAt, hk) => {
    let k = clamp(sim.pt / stopAt, 0, 1), e = 1 - Math.pow(1 - k, 3), idx = e * 17, ul = el.querySelector(sel + ' ul');
    ul.style.setProperty('--k', idx.toFixed(3));
    let cell = Math.floor(idx); if (h[hk] !== cell) { h[hk] = cell; if (k < 1) sfx(v, 'tick', .5) }
    if (k >= 1 && !h[hk + 's']) { h[hk + 's'] = key; el.querySelector(sel).classList.add('stop'); sfx(v, 'clunk', .7) }
    if (k < 1) h[hk + 's'] = '';
  };
  spin('#dwReelG', 28, 'reelG'); spin('#dwReelP', 44, 'reelP');
  if (sim.pt >= 46 && h.slotRes !== key) {
    h.slotRes = key;
    let G = GUNS[me.gun], P = POWERS[me.power], H = HOW[me.power];
    el.querySelector('#dwFound').innerHTML = '<b class="df-west">' + (v.meId ? 'HAI TROVATO!' : esc(name(v, me.id)).toUpperCase() + ' HA TROVATO') + '</b><div>' +
      '<div><small>ARMA</small><i>' + G.icon + '</i><strong>' + esc(G.name) + '</strong><span>' + esc(G.desc) + '</span></div>' +
      '<div><small>POTERE</small><i>' + P.icon + '</i><strong>' + esc(P.name) + '</strong><span>' + esc(P.desc) + '</span><em class="' + (H.kind === 'TOCCA' ? '' : 'on') + '">' + (H.kind === 'TOCCA' ? (v.touch ? '👆 TOCCA POTERE' : '⌨️ TASTO E') : '✓ SEMPRE ATTIVO') + '</em></div></div>';
    el.querySelector('#dwRes').textContent = '';
    el.classList.add('found'); sfx(v, 'clunk', .9);
    el.querySelector('#dwFoe').textContent = (v.meId ? 'Avversario' : name(v, foe.id)) + ': ' + GUNS[foe.gun].icon + ' ' + GUNS[foe.gun].name + ' · ' + POWERS[foe.power].icon + ' ' + POWERS[foe.power].name;
  }
}
