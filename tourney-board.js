// Tabellone 3D del Torneo a eliminazione: un'arena in prospettiva (CSS 3D) con
// le pedine dei personaggi sui piedistalli. Chi passa salta al posto del turno
// successivo, chi perde resta lì trasformato in statua di pietra.
// Solo DOM/CSS: nessun WebGL, quindi leggero anche sui telefoni.

const PRE='tb';
const memory=new Map(); // code -> {pos:{id:{x,y,stone}}, zoom}
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function boardCss(){return `
.tb-wrap{position:relative;margin:4px 0 14px;border-radius:22px;overflow:hidden;background:radial-gradient(ellipse at 50% 0,#ffcf6a33,transparent 60%),linear-gradient(180deg,#120d33,#1d1450 55%,#0c0a26);box-shadow:inset 0 0 0 1px #ffd77a33,inset 0 -40px 80px #0008}
.tb-wrap::before{content:"";position:absolute;inset:0;background:radial-gradient(1px 1px at 12% 18%,#fff8,transparent),radial-gradient(1px 1px at 72% 9%,#fff8,transparent),radial-gradient(1.5px 1.5px at 40% 6%,#ffe9a8,transparent),radial-gradient(1px 1px at 88% 22%,#fff6,transparent),radial-gradient(1px 1px at 25% 30%,#fff5,transparent);pointer-events:none}
.tb-beam{position:absolute;top:-10%;width:34%;height:120%;background:linear-gradient(180deg,#fff3c455,transparent 70%);clip-path:polygon(42% 0,58% 0,100% 100%,0 100%);opacity:.35;pointer-events:none;animation:tbBeam 7s ease-in-out infinite alternate}
.tb-beam.l{left:4%;transform-origin:50% 0;rotate:-14deg}.tb-beam.r{right:4%;rotate:14deg;animation-delay:-3s}
@keyframes tbBeam{to{opacity:.12;translate:0 0}}
.tb-wrap::before{display:none}
.tb-sky{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0}
.tb-sun{position:absolute;right:9%;top:7%;width:90px;height:90px;border-radius:50%;background:radial-gradient(circle,#fffbe0 0,#fff2a8 45%,#ffe27a00 70%);box-shadow:0 0 80px 30px #fff6c288}
.tb-land{position:absolute;left:-60%;right:-60%;top:40%;height:120%;transform-origin:50% 0;transform:perspective(520px) rotateX(70deg);background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='900' height='2400'%3E %3Crect width='900' height='2400' fill='%237fcf6a'/%3E %3Cg fill='%235bb653'%3E%3Cellipse cx='150' cy='120' rx='190' ry='70'/%3E%3Cellipse cx='720' cy='260' rx='160' ry='60'/%3E%3C/g%3E %3Cg fill='%232f8a45'%3E %3Ccircle cx='90' cy='330' r='34'/%3E%3Ccircle cx='130' cy='360' r='30'/%3E%3Ccircle cx='70' cy='390' r='32'/%3E%3Ccircle cx='160' cy='410' r='36'/%3E%3Ccircle cx='110' cy='440' r='30'/%3E%3Ccircle cx='200' cy='450' r='28'/%3E%3Ccircle cx='60' cy='470' r='26'/%3E %3Ccircle cx='640' cy='520' r='36'/%3E%3Ccircle cx='690' cy='550' r='32'/%3E%3Ccircle cx='740' cy='520' r='30'/%3E%3Ccircle cx='700' cy='600' r='34'/%3E%3Ccircle cx='780' cy='580' r='30'/%3E%3Ccircle cx='650' cy='610' r='28'/%3E %3C/g%3E %3Cg fill='%23e8c86a' opacity='.9'%3E%3Crect x='330' y='300' width='190' height='150' rx='10'/%3E%3Crect x='540' y='120' width='150' height='120' rx='10'/%3E%3C/g%3E %3Cg stroke='%23d4b155' stroke-width='6' opacity='.7'%3E%3Cpath d='M340 320H510M340 345H510M340 370H510M340 395H510M340 420H510'/%3E%3C/g%3E %3Cpath d='M0 760 C200 720 380 820 560 780 S820 740 900 770 V1060 H0Z' fill='%23f2dc9a'/%3E %3Cpath d='M0 820 C200 780 380 880 560 840 S820 800 900 830 V1060 H0Z' fill='%233fb6e0'/%3E %3Cpath d='M0 860 C220 830 400 920 600 880 S820 850 900 880 V1060 H0Z' fill='%232a93cf'/%3E %3Cg fill='none' stroke='%23ffffff' stroke-width='5' opacity='.55'%3E%3Cpath d='M60 900 q30 -12 60 0 t60 0'/%3E%3Cpath d='M420 950 q30 -12 60 0 t60 0'/%3E%3Cpath d='M700 1000 q30 -12 60 0 t60 0'/%3E%3C/g%3E %3Cpath d='M0 1060 C200 1100 380 1020 560 1060 S820 1100 900 1070 V1110 H0Z' fill='%23f2dc9a'/%3E %3Cg fill='%232f8a45'%3E %3Ccircle cx='250' cy='1300' r='38'/%3E%3Ccircle cx='300' cy='1330' r='34'/%3E%3Ccircle cx='220' cy='1360' r='36'/%3E%3Ccircle cx='330' cy='1380' r='30'/%3E%3Ccircle cx='270' cy='1410' r='36'/%3E%3Ccircle cx='380' cy='1350' r='30'/%3E%3Ccircle cx='190' cy='1420' r='30'/%3E%3Ccircle cx='350' cy='1440' r='32'/%3E %3C/g%3E %3Cellipse cx='660' cy='1380' rx='130' ry='70' fill='%233fb6e0'/%3E%3Cellipse cx='660' cy='1380' rx='100' ry='48' fill='%2358c8ee'/%3E %3Cg%3E%3Crect x='560' y='1660' width='40' height='34' fill='%23f6efe3'/%3E%3Cpath d='M554 1664 L580 1640 L606 1664Z' fill='%23e0644f'/%3E%3Crect x='630' y='1690' width='40' height='34' fill='%23f6efe3'/%3E%3Cpath d='M624 1694 L650 1670 L676 1694Z' fill='%233f7bd8'/%3E%3Crect x='600' y='1740' width='40' height='34' fill='%23f6efe3'/%3E%3Cpath d='M594 1744 L620 1720 L646 1744Z' fill='%23e0a84f'/%3E%3C/g%3E %3Cpath d='M0 1700 Q450 1640 900 1720' stroke='%23c9a46a' stroke-width='14' fill='none'/%3E %3Cg fill='%23e8c86a' opacity='.9'%3E%3Crect x='60' y='1840' width='220' height='170' rx='10'/%3E%3Crect x='300' y='1900' width='160' height='120' rx='10' fill='%23b6d65a'/%3E%3C/g%3E %3Cg fill='%232f8a45'%3E%3Ccircle cx='700' cy='2050' r='34'/%3E%3Ccircle cx='750' cy='2080' r='30'/%3E%3Ccircle cx='660' cy='2100' r='32'/%3E%3Ccircle cx='800' cy='2120' r='28'/%3E%3Ccircle cx='720' cy='2140' r='34'/%3E%3C/g%3E %3Cg fill='%239a9a9a'%3E%3Cpath d='M80 2200 L160 2080 L240 2200Z'/%3E%3Cpath d='M180 2230 L280 2090 L380 2230Z'/%3E%3C/g%3E%3Cg fill='%23ffffff'%3E%3Cpath d='M138 2113 L160 2080 L182 2113 L170 2108 L160 2118 L150 2108Z'/%3E%3Cpath d='M255 2125 L280 2090 L305 2125 L292 2120 L280 2130 L268 2120Z'/%3E%3C/g%3E %3C/svg%3E");background-size:900px 2400px;animation:tbLand 60s linear infinite;filter:saturate(1.05)}
.tb-land::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#d9f1ff 0,#d9f1ffcc 6%,#d9f1ff00 30%)}
.tb-mtn{position:absolute;left:0;right:0;top:calc(40% - 60px);height:64px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='140'%3E%3Cpath d='M0 140 L0 96 L70 60 L130 84 L210 30 L290 78 L350 52 L420 90 L500 40 L560 66 L640 20 L720 74 L790 50 L860 88 L940 36 L1010 70 L1080 46 L1150 82 L1200 70 L1200 140Z' fill='%238fb6d6'/%3E%3Cpath d='M0 140 L0 112 L90 86 L170 106 L250 74 L330 104 L420 80 L520 110 L610 84 L700 108 L800 78 L900 104 L1000 86 L1100 106 L1200 92 L1200 140Z' fill='%2379a873'/%3E%3Cpath d='M210 30 L232 44 L222 46 L210 40 L198 48 L190 42Z M640 20 L664 36 L652 38 L640 30 L628 40 L618 34Z M940 36 L962 50 L950 52 L940 46 L930 54 L920 48Z' fill='%23fff'/%3E%3C/svg%3E");background-size:auto 64px;background-repeat:repeat-x;opacity:.9;animation:tbMtn 120s linear infinite}
.tb-haze{position:absolute;left:0;right:0;top:calc(40% - 30px);height:60px;background:linear-gradient(180deg,#d9f1ff00,#d9f1ffaa 50%,#d9f1ff00)}
.tb-cloud{position:absolute;left:-30%;width:var(--w);height:calc(var(--w)*.34);top:var(--y);border-radius:999px;background:#fff;opacity:var(--o,.9);filter:blur(1px);box-shadow:0 8px 0 -2px #e6f2ff inset;animation:tbCloud var(--d) linear infinite;animation-delay:var(--dl)}
.tb-cloud::before,.tb-cloud::after{content:"";position:absolute;border-radius:50%;background:inherit}
.tb-cloud::before{width:52%;height:150%;left:14%;bottom:20%}.tb-cloud::after{width:40%;height:120%;left:48%;bottom:25%}
.tb-cloud.front{z-index:5;filter:blur(3px);opacity:.45}
.tb-stage{z-index:1}.tb-legend,.tb-tools{z-index:6}
.tb-stage{animation:tbFloat 7s ease-in-out infinite}
.tb-col{text-shadow:0 2px 0 #3a2600,0 0 12px #000a!important}
@keyframes tbFloat{50%{transform:translateY(-9px)}}
@keyframes tbCloud{to{transform:translateX(190vw)}}
@keyframes tbLand{to{background-position:0 2400px}}
@keyframes tbMtn{to{background-position:-1200px 0}}
@media (prefers-reduced-motion:reduce){.tb-land,.tb-mtn,.tb-cloud,.tb-stage{animation:none}}

.tb-stage{position:relative;perspective:1500px;perspective-origin:50% 0%;overflow:hidden}
.tb-plane{position:absolute;left:50%;top:50%;transform-style:preserve-3d;transition:transform 1.4s cubic-bezier(.3,.8,.25,1);border-radius:46px;background:radial-gradient(ellipse at 50% 50%,#6a4ad8 0,#4a33a8 38%,#2e2378 70%,#221a5c 100%);box-shadow:0 0 0 14px #2b1f66,0 0 0 18px #ffd25e66,0 0 0 30px #1a1244,0 40px 120px #000c}
.tb-plane::before{content:"";position:absolute;inset:0;border-radius:inherit;background:repeating-linear-gradient(0deg,#ffffff07 0 2px,transparent 2px 60px),repeating-linear-gradient(90deg,#ffffff07 0 2px,transparent 2px 60px)}
.tb-plane svg{position:absolute;inset:0;overflow:visible}
.tb-pad{position:absolute;border-radius:24px;background:linear-gradient(160deg,#ffffff1c,#ffffff08);border:2px solid #ffffff22;box-shadow:inset 0 2px 0 #ffffff22,0 6px 0 #1a1350}
.tb-pad.live{border-color:#5fe3ff;background:linear-gradient(160deg,#5fe3ff33,#5fe3ff0c);box-shadow:0 0 30px #5fe3ff88,inset 0 2px 0 #ffffff33,0 6px 0 #1a1350;animation:tbLive 1.6s ease-in-out infinite}
.tb-pad.mine{border-color:#ffd25ebb}.tb-pad.done{background:linear-gradient(160deg,#ffffff10,#ffffff04)}.tb-pad.tbd{background:#ffffff06;border-style:dashed;box-shadow:none}
@keyframes tbLive{50%{box-shadow:0 0 50px #5fe3ffcc,inset 0 2px 0 #ffffff33,0 6px 0 #1a1350}}
.tb-label{position:absolute;transform:translate(-50%,-100%);font:900 15px/1 system-ui;letter-spacing:.08em;color:#e8dcff;white-space:nowrap;text-shadow:0 2px 0 #0008;padding:5px 10px;border-radius:99px;background:#1a1350cc}
.tb-label.pod{transform-origin:50% 100%;transform:translate(-50%,-100%) translateZ(calc(var(--z)*1px)) rotateX(calc(var(--tilt)*-1deg));border:1px solid #ffffff40;box-shadow:0 4px 10px #0007}
.tb-label.live{background:#5fe3ff;color:#062f3b}
.tb-col{position:absolute;transform:translate(-50%,0);font:900 18px/1 system-ui;letter-spacing:.14em;color:#ffd25e;text-transform:uppercase;white-space:nowrap;text-shadow:0 3px 0 #0009;opacity:.85}
.tb-slot{position:absolute;width:calc(var(--s)*1px);height:calc(var(--s)*.42px);transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(ellipse at 50% 40%,#ffffff33,#ffffff0a 70%);border:2px dashed #ffffff26}
.tb-pawn{position:absolute;transform-style:preserve-3d;transition:left 1.3s cubic-bezier(.45,0,.3,1),top 1.3s cubic-bezier(.45,0,.3,1);width:0;height:0;z-index:2}
.tb-base{position:absolute;left:calc(var(--s)*-.5px);top:calc(var(--s)*-.21px);width:calc(var(--s)*1px);height:calc(var(--s)*.42px);border-radius:50%;background:radial-gradient(ellipse at 50% 35%,color-mix(in srgb,var(--c) 70%,#fff),var(--c) 55%,color-mix(in srgb,var(--c) 50%,#000));box-shadow:0 calc(var(--s)*.08px) 0 color-mix(in srgb,var(--c) 45%,#000),0 calc(var(--s)*.12px) calc(var(--s)*.2px) #0009}
.tb-up{position:absolute;left:calc(var(--s)*-.5px);bottom:calc(var(--s)*.02px);width:calc(var(--s)*1px);height:calc(var(--s)*1.18px);transform-origin:50% 100%;transform:rotateX(calc(var(--tilt)*-1deg));display:flex;align-items:flex-end;justify-content:center}
.tb-fig{position:relative;width:100%;height:100%;transform-origin:50% 100%}
.tb-fig img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;filter:drop-shadow(0 3px 0 #0006) drop-shadow(0 0 1px #000a)}
.tb-fig .tb-ico{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);font-size:calc(var(--s)*.62px);line-height:1;display:none}
.tb-fig.noimg .tb-ico{display:block}.tb-fig.noimg img{display:none}
.tb-name{position:absolute;left:50%;bottom:calc(100% + 2px);transform:translateX(-50%);font:800 calc(max(11px,var(--s)*.16px))/1.1 system-ui;color:#fff;background:#120d33d9;border:1px solid #ffffff30;padding:2px 6px;border-radius:99px;white-space:nowrap;max-width:calc(var(--s)*1.6px);overflow:hidden;text-overflow:ellipsis;opacity:0;transition:opacity .3s}
.tb-pawn.me .tb-name,.tb-pawn.show .tb-name,.tb-big .tb-name{opacity:1}.tb-pawn.me .tb-name{background:#ffd25e;color:#3a2600;border-color:#fff3c4}
.tb-pawn.me .tb-base{box-shadow:0 0 0 calc(var(--s)*.05px) #ffd25e,0 0 calc(var(--s)*.35px) #ffd25e,0 calc(var(--s)*.08px) 0 #0006}
.tb-pawn.moving .tb-fig{animation:tbHop .43s ease-in-out 3}
@keyframes tbHop{0%,100%{transform:translateY(0) scaleY(1)}15%{transform:translateY(0) scaleY(.86)}50%{transform:translateY(-38%) scaleY(1.06)}85%{transform:translateY(0) scaleY(.9)}}
.tb-pawn.win .tb-fig{animation:tbJoy .6s ease-in-out 2}
@keyframes tbJoy{50%{transform:translateY(-22%) rotate(-6deg)}}
.tb-up{transform-style:preserve-3d}.tb-pawn .tb-name{transform:translateX(-50%) translateZ(22px)}
.tb-score{transform:translateZ(26px);position:absolute;right:calc(var(--s)*-.3px);top:calc(var(--s)*.1px);min-width:calc(max(28px,var(--s)*.5px));height:calc(max(28px,var(--s)*.5px));padding:0 4px;box-sizing:border-box;border-radius:99px;display:flex;align-items:center;justify-content:center;gap:1px;font:900 calc(max(14px,var(--s)*.27px))/1 system-ui;color:#2b1d00;background:radial-gradient(circle at 35% 30%,#fff,#d9d6e6 55%,#9d98b2);border:2px solid #fff;box-shadow:0 3px 0 #0007,0 0 0 2px #0004;z-index:3;animation:tbCoin .5s cubic-bezier(.2,1.5,.4,1) both}
.tb-score small{font-size:.58em;opacity:.75}.tb-score.top{background:radial-gradient(circle at 35% 30%,#fff7c9,#ffd25e 50%,#c8871e);box-shadow:0 3px 0 #8a5a10,0 0 14px #ffd25ecc}
@keyframes tbCoin{from{transform:translateZ(26px) scale(0) rotate(-30deg)}}
.tb-ribbon{position:absolute;left:50%;bottom:calc(100% + var(--s)*.3px);transform:translateX(-50%);font:900 calc(max(12px,var(--s)*.2px))/1 system-ui;letter-spacing:.06em;padding:5px 9px;border-radius:9px;background:linear-gradient(180deg,#ffe089,#ffb948);color:#3a2600;box-shadow:0 3px 0 #a46a14,0 0 20px #ffd25e;white-space:nowrap;animation:tbRibbon 3.4s ease-out forwards}
.tb-ribbon.bad{background:linear-gradient(180deg,#c7c3cf,#7d7787);color:#211d2a;box-shadow:0 3px 0 #48434f}
@keyframes tbRibbon{0%{opacity:0;transform:translate(-50%,20px) scale(.5)}12%{opacity:1;transform:translate(-50%,0) scale(1.1)}20%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
/* pietra */
.tb-pawn.stone .tb-base{background:radial-gradient(ellipse at 50% 35%,#aaa6b2,#77727f 55%,#4b4753);box-shadow:0 calc(var(--s)*.08px) 0 #35323b,0 calc(var(--s)*.12px) calc(var(--s)*.2px) #0009}
.tb-pawn.stone .tb-fig img{filter:grayscale(1) sepia(.18) brightness(.92) contrast(1.45) drop-shadow(0 3px 0 #0007)}
.tb-pawn.stone .tb-fig::after{content:"";position:absolute;inset:0;-webkit-mask:var(--src) 50% 100%/contain no-repeat;mask:var(--src) 50% 100%/contain no-repeat;background:radial-gradient(circle at 20% 30%,#0000 0 3px,#3d394430 4px,#0000 6px) 0 0/17px 19px,radial-gradient(circle at 70% 60%,#fff2 0 2px,#0000 3px) 0 0/13px 11px,linear-gradient(115deg,#0000 46%,#2a2630aa 47% 48%,#0000 49%) 0 0/100% 100%,linear-gradient(70deg,#0000 60%,#2a2630aa 61% 62%,#0000 63%) 0 0/100% 100%,linear-gradient(160deg,#c8c4cf66,#56515f66);mix-blend-mode:multiply}
.tb-pawn.stone .tb-fig.noimg .tb-ico{filter:grayscale(1) brightness(.8) contrast(1.4)}
.tb-pawn.stone .tb-name{opacity:0}
.tb-pawn.petrify .tb-fig img{animation:tbPetrify 1.6s ease-in both}
.tb-pawn.petrify .tb-fig::after{animation:tbFade 1.6s ease-in both}
.tb-pawn.petrify .tb-fig{animation:tbShake .5s 1.3s}
@keyframes tbPetrify{0%{filter:none}60%{filter:grayscale(.7) brightness(1.4)}100%{filter:grayscale(1) sepia(.18) brightness(.92) contrast(1.45)}}
@keyframes tbFade{from{opacity:0}to{opacity:1}}
@keyframes tbShake{20%{transform:translateX(-4%)}40%{transform:translateX(4%)}60%{transform:translateX(-2%)}80%{transform:translateX(2%)}}
.tb-dust{position:absolute;left:50%;bottom:0;width:0;height:0}
.tb-dust i{position:absolute;width:calc(var(--s)*.12px);height:calc(var(--s)*.12px);border-radius:50%;background:#bdb7c7;opacity:0;animation:tbDust 1s 1.4s ease-out forwards}
@keyframes tbDust{0%{opacity:.9;transform:translate(0,0) scale(.6)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1.6)}}
/* trofeo */
.tb-throne{position:absolute;transform-style:preserve-3d;width:0;height:0;z-index:1}
.tb-throne .tb-disc{position:absolute;left:-80px;top:-34px;width:160px;height:68px;border-radius:50%;background:radial-gradient(ellipse at 50% 35%,#fff6c9,#ffd25e 45%,#b97a1c);box-shadow:0 12px 0 #8a5510,0 0 60px #ffd25e99}
.tb-throne .tb-up{--s:160}
.tb-trophy{font-size:96px;line-height:1;filter:drop-shadow(0 6px 0 #0007) drop-shadow(0 0 22px #ffd25e);animation:tbFloat 3s ease-in-out infinite}
@keyframes tbFloat{50%{transform:translateY(-10px)}}
.tb-big{z-index:3}.tb-big .tb-fig{animation:tbJoy 1.2s ease-in-out infinite}
.tb-crown{position:absolute;left:50%;top:-8%;transform:translateX(-50%) rotate(-8deg);font-size:calc(var(--s)*.42px);filter:drop-shadow(0 4px 0 #0008);animation:tbFloat 2s ease-in-out infinite}
.tb-tools{position:absolute;right:10px;top:10px;display:flex;gap:6px;z-index:5}
.tb-tools button{padding:6px 10px;border-radius:10px;font-weight:800;font-size:.75rem;background:#120d33cc;border:1px solid #ffffff33;color:#f1ecff}
.tb-wrap[data-portrait="1"] .tb-legend{display:none}.tb-legend{position:absolute;left:12px;top:10px;display:flex;gap:10px;font-size:.7rem;color:#d8d0ff;z-index:5;flex-wrap:wrap}
.tb-legend span{background:#120d33bb;padding:4px 8px;border-radius:99px}

/* ===== v5: arena nel cielo ===== */
.tb-wrap{margin:2px -4px 14px;border-radius:28px;background:linear-gradient(180deg,#2f86e6 0%,#5aa9f2 22%,#8fcaf8 38%,#cdeaff 47%,#e9f6ff 52%,#bfe3c8 60%,#8fcd84 100%);box-shadow:inset 0 0 0 2px #ffffff66,inset 0 -30px 60px #2a6b3a33,0 16px 40px #0a1a4a55}
.tb-sky::before{content:"";position:absolute;left:50%;top:-40%;width:160%;aspect-ratio:1;translate:-50% 0;background:repeating-conic-gradient(from 0deg,#ffffff1c 0 6deg,#ffffff00 6deg 18deg);mask:radial-gradient(circle,#000 0,#0000 62%);-webkit-mask:radial-gradient(circle,#000 0,#0000 62%);animation:tbRays 90s linear infinite}
@keyframes tbRays{to{rotate:360deg}}
.tb-sun{right:auto;left:50%;top:3%;translate:-50% 0;width:120px;height:120px;background:radial-gradient(circle,#fffef2 0,#fff6c4 38%,#ffe38a00 70%);box-shadow:0 0 120px 50px #fff4c288}
.tb-land{top:44%;opacity:.95}
.tb-land::after{background:linear-gradient(180deg,#e9f6ff 0,#e9f6ffcc 8%,#e9f6ff00 34%)}
.tb-mtn{top:calc(44% - 62px)}.tb-haze{top:calc(44% - 34px);background:linear-gradient(180deg,#e9f6ff00,#e9f6ffcc 50%,#e9f6ff00)}
.tb-isle{position:absolute;top:var(--y);left:var(--x);width:var(--w);height:calc(var(--w)*.55);animation:tbIsle var(--d,9s) ease-in-out infinite;animation-delay:var(--dl,0s);opacity:var(--o,1)}
.tb-isle::before{content:"";position:absolute;left:0;right:0;top:0;height:30%;border-radius:50% 50% 40% 40%/80% 80% 30% 30%;background:linear-gradient(180deg,#8fe07a,#4fb35a)}
.tb-isle::after{content:"";position:absolute;left:8%;right:8%;top:24%;bottom:0;background:linear-gradient(180deg,#b9875a,#7c5536 60%,#7c553600);clip-path:polygon(0 0,100% 0,80% 45%,66% 100%,50% 60%,36% 90%,20% 40%)}
.tb-isle i{position:absolute;bottom:72%;width:22%;height:46%;border-radius:50% 50% 45% 45%;background:radial-gradient(circle at 40% 35%,#7fdc78,#2f8f48);left:var(--t,20%)}
@keyframes tbIsle{50%{transform:translateY(-10px)}}
.tb-bird{position:absolute;top:var(--y);left:-10%;width:18px;height:8px;animation:tbBird var(--d) linear infinite;animation-delay:var(--dl)}
.tb-bird::before,.tb-bird::after{content:"";position:absolute;top:0;width:10px;height:6px;border-top:2.5px solid #33507a;border-radius:50% 50% 0 0;animation:tbFlap .5s ease-in-out infinite alternate}
.tb-bird::before{left:0;transform-origin:100% 100%}.tb-bird::after{left:8px;transform-origin:0 100%}
@keyframes tbBird{to{transform:translateX(120vw) translateY(-30px)}}
@keyframes tbFlap{to{transform:rotate(18deg)}}
.tb-bird::after{animation-direction:alternate-reverse}
/* superficie: prato di stadio con bordo di marmo e oro */
.tb-plane{border-radius:30px;background:radial-gradient(ellipse at 50% 50%,#ffffff40 0,#ffffff00 55%),repeating-linear-gradient(90deg,#5cc85a 0 70px,#51bb50 70px 140px);box-shadow:0 0 0 8px #fff3d6,0 0 0 13px #e9b94e,0 0 0 15px #b9842c,0 0 0 26px #fbe9c0,0 0 0 30px #d6a243,0 60px 80px #0b3a2a55}
.tb-plane::before{inset:22px;border-radius:20px;background:none;border:4px solid #ffffffb0;box-shadow:inset 0 0 0 3px #ffffff22}
.tb-plane::after{content:"";position:absolute;left:50%;top:50%;width:300px;height:300px;translate:-50% -50%;border-radius:50%;border:4px solid #ffffffa8;box-shadow:0 0 0 30px #ffffff10}
.tb-edge{position:absolute;left:30px;right:30px;top:calc(100% + 30px);height:90px;transform-origin:50% 0;transform:rotateX(-90deg);background:linear-gradient(180deg,#d6a243 0 10px,#9a6b3c 10px,#7a5130 45%,#5a3a22);border-radius:0 0 40% 40%/0 0 60% 60%;box-shadow:inset 0 10px 18px #0004}
.tb-edge::after{content:"";position:absolute;left:12%;right:12%;top:85%;height:140px;background:linear-gradient(180deg,#5a3a22,#4a2f1c 50%,#4a2f1c00);clip-path:polygon(0 0,100% 0,88% 30%,78% 70%,64% 40%,52% 100%,40% 50%,28% 80%,16% 35%)}
/* zone degli scontri: piattaforme di pietra chiara */
.tb-pad{border-radius:22px;background:linear-gradient(160deg,#fff7e4,#f1dfb6);border:3px solid #fffaf0;box-shadow:0 7px 0 #c89c5a,0 12px 18px #1d4a2466,inset 0 -6px 0 #e7cf9c}
.tb-pad.done{background:linear-gradient(160deg,#f3ecdc,#e2d6bb);box-shadow:0 7px 0 #b39461,0 12px 18px #1d4a2444,inset 0 -6px 0 #d8c8a4}
.tb-pad.tbd{background:#ffffff1e;border:3px dashed #ffffffb5;box-shadow:none}
.tb-pad.mine{border-color:#ffd25e;box-shadow:0 0 0 4px #ffd25e88,0 7px 0 #c89c5a,0 12px 18px #1d4a2466,inset 0 -6px 0 #e7cf9c}
.tb-pad.live{border-color:#fff;background:linear-gradient(160deg,#e6fbff,#b9eefc);box-shadow:0 0 0 6px #37d3ff,0 0 40px #37d3ffcc,0 7px 0 #2a9ec4,inset 0 -6px 0 #9fe1f2}
@keyframes tbLive{50%{box-shadow:0 0 0 9px #37d3ffaa,0 0 70px #37d3ffee,0 7px 0 #2a9ec4,inset 0 -6px 0 #9fe1f2}}
.tb-label{font:900 15px/1 system-ui;color:#5a3c12;background:linear-gradient(180deg,#fff6da,#ffd977);border:2px solid #fff;box-shadow:0 3px 0 #b07a22,0 6px 10px #0003;text-shadow:none;padding:5px 11px}
.tb-label.live{background:linear-gradient(180deg,#e6fbff,#5fe3ff);color:#043445;box-shadow:0 3px 0 #1a8fb5,0 0 16px #5fe3ff}
.tb-col{top:34px!important;color:#ffffff;opacity:1;font-weight:900;padding:6px 14px;border-radius:12px;background:linear-gradient(180deg,#3d7f3dcc,#2e6a33cc);border:2px solid #ffffff99;text-shadow:0 2px 0 #1d4a24!important;box-shadow:0 4px 0 #1d4a2488;transform:translate(-50%,-50%)}
/* strade del tabellone */
.tb-roads .sh{stroke:#1d4a24;stroke-opacity:.3;stroke-width:28;transform:translate(0,5px)}
.tb-roads .bd{stroke:#c99a55;stroke-width:22}
.tb-roads .in{stroke:#fff4d2;stroke-width:14}
.tb-roads .x .sh{stroke-opacity:.12}.tb-roads .x .bd{stroke:#7d7884;stroke-opacity:.55;stroke-width:18}.tb-roads .x .in{stroke:#b9b4bf;stroke-opacity:.7;stroke-width:10;stroke-dasharray:4 14}
.tb-roads .g .sh{stroke:#ffb800;stroke-opacity:.45;stroke-width:40;transform:none;filter:blur(6px)}.tb-roads .g .bd{stroke:#c06f0c;stroke-width:26}.tb-roads .g .in{stroke:#ffd23f;stroke-width:17}
.tb-roads .g .fl{stroke:#fffbe8;stroke-width:6;stroke-dasharray:8 36;animation:tbFlow 1.4s linear infinite;opacity:.95}
@keyframes tbFlow{to{stroke-dashoffset:-40}}
.tb-roads .p .in{stroke:#fff9e6}
.tb-roads circle.j{fill:#fff4d2;stroke:#c99a55;stroke-width:6}.tb-roads .g circle.j{fill:#ffd25e;stroke:#b7701a}
/* piedistalli vuoti */
.tb-slot{border:none;background:radial-gradient(ellipse at 50% 38%,#fffdf6,#eadcb8 55%,#cdb582);box-shadow:0 calc(var(--s)*.07px) 0 #a98a52,0 calc(var(--s)*.1px) calc(var(--s)*.14px) #0005;display:grid;place-items:center}
.tb-slot::after{content:"?";font:900 calc(var(--s)*.24px)/1 system-ui;color:#b89a5f;transform:scaleY(.6)}
/* pedine */
.tb-base{background:radial-gradient(ellipse at 50% 30%,color-mix(in srgb,var(--c) 45%,#fff),var(--c) 48%,color-mix(in srgb,var(--c) 70%,#000));box-shadow:0 0 0 calc(var(--s)*.025px) #fff,0 calc(var(--s)*.09px) 0 color-mix(in srgb,var(--c) 50%,#000),0 calc(var(--s)*.09px) 0 calc(var(--s)*.025px) #fff8,0 calc(var(--s)*.15px) calc(var(--s)*.2px) #0007}
.tb-pawn:not(.stone):not(.moving):not(.win) .tb-fig{animation:tbIdle 2.6s ease-in-out infinite;animation-delay:calc(var(--k,0)*-0.37s)}
@keyframes tbIdle{50%{transform:translateY(-3%) scaleY(1.02)}}
.tb-fig img{filter:drop-shadow(0 0 0 #fff) drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(0 4px 2px #0006)}
.tb-name{background:#1b2559e6;border:2px solid color-mix(in srgb,var(--c) 70%,#fff);font-weight:900}
.tb-pawn.stone .tb-fig img{filter:grayscale(1) sepia(.18) brightness(.92) contrast(1.45) drop-shadow(0 3px 0 #0007)}
/* trofeo */
.tb-throne .tb-disc{left:-96px;top:-42px;width:192px;height:84px;background:radial-gradient(ellipse at 50% 32%,#fffbe6,#ffd25e 42%,#c4831f 80%);box-shadow:0 0 0 5px #fff6d6,0 14px 0 #8a5510,0 14px 0 5px #fff3,0 24px 30px #0006,0 0 80px #ffd25ecc}
.tb-throne .tb-disc::before{content:"";position:absolute;inset:-34px -50px;border-radius:50%;background:radial-gradient(ellipse,#fff4b866,#fff4b800 70%)}
.tb-glory{position:absolute;left:-150px;bottom:20px;width:300px;height:300px;transform-origin:50% 100%;transform:rotateX(calc(var(--tilt)*-1deg));pointer-events:none}
.tb-glory i{position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(#fff3b866 0 8deg,#fff3b800 8deg 22deg);mask:radial-gradient(circle,#000 10%,#0000 68%);-webkit-mask:radial-gradient(circle,#000 10%,#0000 68%);animation:tbRays 20s linear infinite}
.tb-trophy{font-size:112px}
/* legenda e strumenti */
.tb-legend span,.tb-tools button{background:#1b2559d9;border:1px solid #ffffff55;color:#fff;backdrop-filter:blur(4px)}
@media (prefers-reduced-motion:reduce){.tb-pawn,.tb-plane{transition:none}.tb-pawn.moving .tb-fig,.tb-trophy,.tb-big .tb-fig,.tb-pawn .tb-fig,.tb-roads .fl,.tb-glory i,.tb-sky::before,.tb-isle,.tb-bird{animation:none!important}}
`}

// --- geometria --------------------------------------------------------------
function geom(t,portrait){let plan=t.plan,R=plan.length,pod=plan.map(p=>p.n>16),wt=pod.map(x=>x?1.9:1),cum=[],sum=wt.reduce((a,w,i)=>(cum[i]=a,a+w),0),W=pod[0]?1500:1400,H=820,margin=80,unit=(W/2-margin-40)/Math.max(1,sum),colW=unit;
 let colX=(ri,side)=>{let x=margin+40+unit*(cum[ri]+(wt[ri]-1)/2);return side?W-x:x};
 // con più di 16 sfidanti nel turno ogni scontro è un gruppetto (2x2 nei gironi, coppia affiancata nei duelli) invece di una fila unica
 let slots=plan.map((p,ri)=>{let half=p.n/2,list=[],cw=unit*wt[ri];if(pod[ri]){let P=per(p),gps=half/P,step=(H-100)/gps,dx=cw*.25,dy=P===4?step*.23:0,s=Math.round(Math.max(30,Math.min(110,step*(P===4?.4:.72),cw*.4)));for(let i=0;i<p.n;i++){let side=i<half?0:1,k=side?i-half:i,g=Math.floor(k/P),j=k%P,cx=colX(ri,side),cy=40+(g+.5)*step;list.push({x:cx+(j&1?dx:-dx),y:cy+(j>>1?dy:-dy),side,s,pod:1})}return list}
  for(let i=0;i<p.n;i++){let side=i<half?0:1,k=side?i-half:i,step=H/half;list.push({x:colX(ri,side),y:(k+.5)*step,side,s:Math.round(Math.max(30,Math.min(118,step*.78,cw*.62)))})}return list});
 let champ={x:W/2,y:H/2,s:150};
 let map=p=>portrait?{...p,x:p.y,y:p.x}:p;
 return {W:portrait?H:W,H:portrait?W:H,colW,cw:wt.map(w=>w*unit),pod,slots:slots.map(l=>l.map(map)),champ:map(champ),colX:(ri,side)=>colX(ri,side),portrait,R}}
function nextSlot(t,ri,mi,k){let p=t.plan[ri];if(ri===t.plan.length-1)return 'champ';if(p.kind==='group'){if(p.matches===1)return k;let j=mi>>1,even=mi%2===0;return 4*j+(even?(k?3:0):(k?1:2))}return mi}
function per(p){return p.kind==='group'?4:2}

// Dove sta ogni giocatore adesso: {id:{ri,idx}|'champ', stone}
function places(t,entry=false){let out={};for(let [ri,round] of t.rounds.entries()){if(!round)continue;round.matches.forEach((m,mi)=>{m.ids.forEach((id,j)=>{out[id]={ri,idx:mi*per(t.plan[ri])+j,stone:false}});if(m.adv&&!entry&&!(m.sim&&m.shown===false)){m.ids.forEach(id=>{if(!m.adv.includes(id))out[id].stone=true});m.adv.forEach((id,k)=>{let n=nextSlot(t,ri,mi,k);if(n==='champ')out[id]={champ:true};else if(!t.rounds[ri+1])out[id]={ri:ri+1,idx:n,stone:false,pending:true}})}})}return out}

function pawnHTML(id,q,ch,slot,cls,extra=''){let src=ch?.img||'';return '<div class="tb-pawn '+cls+'" data-id="'+h(id)+'" style="left:'+slot.x+'px;top:'+slot.y+'px;--k:'+(slot.k||0)+';--s:'+slot.s+';--c:'+h(ch?.color||'#8a7bd8')+'"><div class="tb-base"></div><div class="tb-up"><div class="tb-fig" style="--src:url(&quot;'+h(src)+'&quot;)"><img src="'+h(src)+'" alt="" draggable="false" onerror="this.parentElement.classList.add(\'noimg\')"><span class="tb-ico">'+h(ch?.icon||'★')+'</span>'+extra+'</div><span class="tb-name">'+h(q?.name||'')+'</span></div></div>'}

// opt: {focus: {ri,mi}|null, fresh:{ids advanced}, lost:[ids], stage}
export function boardHTML(r,ctx,opt={}){let t=r.tourney,portrait=(ctx.app.clientWidth||innerWidth)<(innerHeight*0.9)&&(ctx.app.clientWidth||innerWidth)<760,G=geom(t,portrait),pl=places(t),parts=[],lines=[],labels=[],pads=[];
 let UV=(u,v)=>portrait?[v,u]:[u,v],Uo=q=>portrait?q.y:q.x,Vo=q=>portrait?q.x:q.y,road=(pts,cls)=>{let d=pts.map((q,i)=>{let [x,y]=UV(q[0],q[1]);return (i?'L':'M')+Math.round(x)+' '+Math.round(y)}).join('');return '<g class="'+cls+'"><path class="sh" d="'+d+'"/><path class="bd" d="'+d+'"/><path class="in" d="'+d+'"/>'+(cls==='g'?'<path class="fl" d="'+d+'"/>':'')+'</g>'};
 let live=t.live&&!t.rounds[t.live.r]?.matches[t.live.m]?.adv?t.live:null;
 t.plan.forEach((p,ri)=>{let P=per(p),round=t.rounds[ri],slots=G.slots[ri];
  // etichetta di colonna (solo orizzontale)
  let colFont=Math.round(Math.max(11,Math.min(18,...t.plan.map((pp,k)=>G.cw[k]/(colName(pp).length*.8)))));
  if(false){parts.push('<div class="tb-col" style="left:'+G.colX(ri,0)+'px;top:-74px;font-size:'+colFont+'px">'+h(colName(p))+'</div>');if(p.n>1)parts.push('<div class="tb-col" style="left:'+G.colX(ri,1)+'px;top:-74px;font-size:'+colFont+'px">'+h(colName(p))+'</div>')}
  for(let mi=0;mi<p.matches;mi++){let m=round?.matches[mi],idxs=Array.from({length:P},(_,j)=>mi*P+j),segs=[0,1].map(side=>idxs.filter(i=>slots[i].side===side)).filter(a=>a.length);
   let isLive=live&&live.r===ri&&live.m===mi,mine=m?.ids.includes(ctx.uid),cls=!m?'tbd':isLive?'live':m.adv?'done':'';
   for(let seg of segs){let xs=seg.map(i=>slots[i].x),ys=seg.map(i=>slots[i].y),s=slots[seg[0]].s,pad=s*.62;let x1=Math.min(...xs)-pad,x2=Math.max(...xs)+pad,y1=Math.min(...ys)-pad*.9,y2=Math.max(...ys)+pad*.6;pads.push('<div class="tb-pad '+cls+(mine?' mine':'')+'" style="left:'+x1+'px;top:'+y1+'px;width:'+(x2-x1)+'px;height:'+(y2-y1)+'px"></div>');
    if(seg===segs[0]&&p.matches>1&&(portrait?true:true))labels.push('<div class="tb-label '+(isLive?'live':'')+(G.pod[ri]?' pod':'')+'" style="left:'+((x1+x2)/2)+'px;top:'+(G.pod[ri]?y1-pad*.2:y1-4)+'px;--z:'+Math.round(s*1.55)+';font-size:'+Math.max(11,Math.min(16,s*.22))+'px">'+(isLive?'● ':'')+h(shortName(t,ri,mi))+'</div>');
    // strade: da ogni piedistallo all'uscita della zona, poi verso il posto del turno dopo
    let dir=slots[seg[0]].side?-1:1,jU=dir>0?(portrait?y2:x2):(portrait?y1:x1),jV=seg.reduce((a,i)=>a+Vo(slots[i]),0)/seg.length,inU=jU-dir*Math.min(18,s*.25);
    let targets=(p.kind==='group'?[0,1]:[0]).map(k=>({k,n:nextSlot(t,ri,mi,k)})).map(o=>({...o,pos:o.n==='champ'?G.champ:G.slots[ri+1][o.n]})).filter(o=>o.n==='champ'||o.pos.side===slots[seg[0]].side);
    let hid=m&&m.sim&&m.shown===false,decided=m?.adv&&!hid;
    if(targets.length){for(let i of seg){let id=m?.ids[i-mi*P],st=!decided?'p':m.adv.includes(id)?'g':'x';lines.push({z:st==='g'?2:st==='x'?0:1,h:road([[Uo(slots[i]),Vo(slots[i])],[inU,Vo(slots[i])],[inU,jV],[jU,jV]],st)})}
     for(let o of targets){let st=decided&&m.adv[o.k]?'g':'p',tU=Uo(o.pos),tV=Vo(o.pos),mU=(jU+tU)/2;lines.push({z:st==='g'?3:1,h:road([[jU,jV],[mU,jV],[mU,tV],[tU,tV]],st)})}
     let [jx,jy]=UV(jU,jV);lines.push({z:4,h:'<g class="'+(decided?'g':'p')+'"><circle class="j" cx="'+Math.round(jx)+'" cy="'+Math.round(jy)+'" r="'+Math.round(Math.max(8,s*.13))+'"/></g>'})}}
  }
  // piedistalli vuoti dei turni non ancora iniziati
  slots.forEach((sl,i)=>{let occupied=Object.values(pl).some(v=>v.ri===ri&&v.idx===i);if(!occupied)parts.push('<div class="tb-slot" style="left:'+sl.x+'px;top:'+sl.y+'px;--s:'+sl.s+'"></div>')})});
 // trono centrale
 let champId=t.champion&&pl[t.champion]?.champ?t.champion:null;
 parts.push('<div class="tb-throne" style="left:'+G.champ.x+'px;top:'+G.champ.y+'px"><div class="tb-disc"></div>'+'<div class="tb-glory"><i></i></div>'+(champId?'':'<div class="tb-up" style="--s:160"><div class="tb-trophy">🏆</div></div>')+'</div>');
 // pedine
 let mem=memory.get(r.code),prev=mem?.pos;if(!prev){prev={};let e=places(t,true);for(let [id,v] of Object.entries(e)){let sl=G.slots[v.ri]?.[v.idx];if(sl)prev[id]={x:sl.x,y:sl.y,stone:false,key:keyOf(v),portrait}}mem={pos:prev}}let now={},moves=[];
 for(let id of t.all){let v=pl[id];if(!v)continue;let slot=v.champ?{...G.champ,s:G.champ.s*0.95}:G.slots[v.ri]?.[v.idx];if(!slot)continue;let q=ctx.person(id),ch0=ctx.char(q),ch=ch0&&{...ch0,color:ctx.color?.(id)||ch0.color},cls=[id===ctx.uid?'me':'',v.stone?'stone':'',v.champ?'tb-big':''];let was=prev[id];let extra='';
  if(v.champ)extra+='<span class="tb-crown">👑</span>';
  if(was&&!was.stone&&v.stone){cls.push('petrify');extra+='<span class="tb-dust">'+Array.from({length:7},(_,k)=>'<i style="--dx:'+Math.round(Math.cos(k)*slot.s*.6)+'px;--dy:'+Math.round(-Math.abs(Math.sin(k))*slot.s*.5)+'px"></i>').join('')+'</span>'}
  let start=slot;if(was&&(was.key!==keyOf(v))&&was.x!==undefined){start=was.portrait===portrait?was:slot;if(start!==slot)moves.push({id,from:start,to:slot})}
  let sc='',mm=!v.champ&&t.rounds[v.ri]?.matches[Math.floor(v.idx/per(t.plan[v.ri]))];if(mm&&mm.ids.includes(id)&&mm.games.length&&!mm.adv&&!(mm.sim&&mm.shown===false)){let grp=t.plan[v.ri].kind==='group',val=grp?(mm.pts[id]||0):(mm.wins[id]||0),best=Math.max(...mm.ids.map(x=>grp?(mm.pts[x]||0):(mm.wins[x]||0)));sc='<span class="tb-score'+(val===best&&val>0?' top':'')+'">'+val+'<small>'+(grp?'pt':'V')+'</small></span>';cls.push('show')}else if(live&&live.r===v.ri&&Math.floor(v.idx/per(t.plan[v.ri]))===live.m)cls.push('show');
  let ribbon='';if(was&&!was.stone&&v.stone&&opt.ribbons!==false)ribbon='<span class="tb-ribbon bad">FUORI</span>';else if(was&&was.key!==keyOf(v)&&!v.stone)ribbon='<span class="tb-ribbon">'+(v.champ?'CAMPIONE!':'PASSA!')+'</span>';
  parts.push(pawnHTML(id,q,ch,{...start,s:slot.s,k:t.all.indexOf(id)%9},cls.join(' '),'').replace('<span class="tb-name">',ribbon+sc+'<span class="tb-name">').replace('<span class="tb-ico">',extra+'<span class="tb-ico">'));
  now[id]={x:slot.x,y:slot.y,stone:v.stone,key:keyOf(v),portrait}}
 memory.set(r.code,{pos:now,zoom:mem.zoom,camPrev:mem.cam||null});
 let focus=opt.focus?focusBox(t,G,opt.focus.ri,opt.focus.mi):null;
 let html='<div class="tb-wrap" data-portrait="'+(portrait?1:0)+'"><div class="tb-sky"><i class="tb-sun"></i><div class="tb-land"></div><div class="tb-mtn"></div><div class="tb-haze"></div><i class="tb-isle" style="--x:4%;--y:20%;--w:110px;--d:8s"><i style="--t:18%"></i><i style="--t:52%"></i></i><i class="tb-isle" style="--x:84%;--y:14%;--w:80px;--d:10s;--dl:-4s;--o:.85"><i style="--t:40%"></i></i><i class="tb-isle" style="--x:70%;--y:30%;--w:54px;--d:7s;--dl:-2s;--o:.7"></i><i class="tb-bird" style="--y:12%;--d:38s;--dl:-6s"></i><i class="tb-bird" style="--y:15%;--d:38s;--dl:-7.2s"></i><i class="tb-bird" style="--y:22%;--d:52s;--dl:-30s"></i><i class="tb-cloud" style="--w:160px;--y:6%;--d:70s;--dl:-10s;--o:0.95"></i><i class="tb-cloud" style="--w:120px;--y:16%;--d:95s;--dl:-50s;--o:0.85"></i><i class="tb-cloud" style="--w:220px;--y:26%;--d:120s;--dl:-80s;--o:0.8"></i><i class="tb-cloud" style="--w:90px;--y:10%;--d:60s;--dl:-30s;--o:0.9"></i><i class="tb-cloud" style="--w:140px;--y:40%;--d:85s;--dl:-5s;--o:0.7"></i><i class="tb-cloud front" style="--w:260px;--y:70%;--d:55s;--dl:-20s;--o:0.5"></i><i class="tb-cloud front" style="--w:180px;--y:85%;--d:75s;--dl:-60s;--o:0.45"></i></div><div class="tb-tools">'+(focus?'<button type="button" data-tb-zoom>🔍 '+(mem.zoom===false?'Avvicina':'Panoramica')+'</button>':'')+'</div><div class="tb-stage"><div class="tb-plane" style="width:'+G.W+'px;height:'+G.H+'px"><div class="tb-edge"></div>'+pads.join('')+'<svg class="tb-roads" viewBox="0 0 '+G.W+' '+G.H+'" width="'+G.W+'" height="'+G.H+'"><defs><linearGradient id="tbGold" x1="0" x2="1"><stop stop-color="#ffe9a4"/><stop offset="1" stop-color="#ffb948"/></linearGradient></defs><g fill="none" stroke-linecap="round" stroke-linejoin="round">'+lines.sort((a,b)=>a.z-b.z).map(l=>l.h).join('')+'</g></svg>'+parts.join('')+labels.join('')+'</div></div><div class="tb-legend"><span>🧍 in gara</span><span>🗿 eliminato</span><span>✨ chi passa avanza</span><span>🪙 punti / vittorie nello scontro</span></div></div>';
 return {html,after:el=>mount(el,r,G,focus,moves,ctx)}}
function keyOf(v){return v.champ?'champ':v.ri+':'+v.idx}
function colName(p){if(p.kind==='group')return 'Gironi · '+p.n;return ({1:'Finale',2:'Semifinali',4:'Quarti',8:'Ottavi',16:'Sedicesimi'})[p.matches]||'Turno'}
function shortName(t,ri,mi){let p=t.plan[ri];if(p.kind==='group')return p.matches===1?'Girone finale':'Girone '+'ABCDEFGHIJKLMNOP'[mi];return p.matches===1?'Finale':p.matches===2?'Semi '+(mi+1):(p.matches===4?'Quarto ':'Sfida ')+(mi+1)}
function focusBox(t,G,ri,mi){let p=t.plan[ri];if(!p)return null;let P=per(p),sl=Array.from({length:P},(_,j)=>G.slots[ri][mi*P+j]);for(let k=0;k<(G.pod?.[ri]?0:p.kind==='group'?2:1);k++){let n=nextSlot(t,ri,mi,k);sl.push(n==='champ'?G.champ:G.slots[ri+1][n])}let xs=sl.map(s=>s.x),ys=sl.map(s=>s.y),pad=sl[0].s*1.2;return {pod:!!G.pod?.[ri],x1:Math.min(...xs)-pad,x2:Math.max(...xs)+pad,y1:Math.min(...ys)-pad*1.6,y2:Math.max(...ys)+pad}}

function mount(el,r,G,focus,moves,ctx){let wrap=el.querySelector('.tb-wrap'),stage=el.querySelector('.tb-stage'),plane=el.querySelector('.tb-plane');if(!wrap||!plane)return;let tilt=G.portrait?34:50;wrap.style.setProperty('--tilt',tilt);
 let apply=(instant)=>{let w=wrap.clientWidth,cos=Math.cos(tilt*Math.PI/180);let mem=memory.get(r.code)||{};let zoomOn=focus&&mem.zoom!==false;let fit=Math.min(w/(G.W*(G.portrait?1.2:1.16)),(G.portrait?600:520)/(G.H*cos+90))*(G.portrait&&!zoomOn?.9:1)*(G.pod[0]&&!G.portrait&&!zoomOn?.93:1);let away=zoomOn?1:.84;let z=1,cx=G.W/2,cy=G.H/2;if(zoomOn){let bw=focus.x2-focus.x1,bh=focus.y2-focus.y1;z=Math.max(1,Math.min(2,Math.min(G.W/bw,G.H/bh)*.8));cx=(focus.x1+focus.x2)/2;cy=(focus.y1+focus.y2)/2;let hx=G.W/(2*z),hy=G.H/(2*z);let lim=focus.pod?.3:.62,lx=Math.min(hx-40,hx*lim),ly=Math.min(hy-60,hy*(G.portrait?Math.max(lim,.75):lim));cx=Math.max(lx,Math.min(G.W-lx,cx));cy=Math.max(ly,Math.min(G.H-ly,cy))}let sh=Math.round((G.H*cos+90)*fit*(G.portrait?1.2:1.1)+(G.portrait?40:60));fit*=away;stage.style.perspective=(G.portrait?2400:1500)+'px';stage.style.height=sh+'px';let T='translate(-50%,-50%) translateY('+Math.round(sh*(zoomOn?0.02:G.portrait?-0.01:-0.01))+'px) scale('+fit.toFixed(4)+') rotateX('+tilt+'deg) scale('+z.toFixed(3)+') translate('+Math.round(G.W/2-cx)+'px,'+Math.round(G.H/2-cy)+'px)';if(instant)plane.style.transition='none';plane.style.transform=T;let mm=memory.get(r.code);if(mm)mm.cam=T;if(instant){plane.offsetWidth;plane.style.transition=''}};
 let prevCam=memory.get(r.code)?.camPrev;if(prevCam){plane.style.transition='none';plane.style.transform=prevCam;plane.offsetWidth;plane.style.transition='';requestAnimationFrame(()=>requestAnimationFrame(()=>apply(false)))}else apply(true);
 let btn=wrap.querySelector('[data-tb-zoom]');if(btn)btn.onclick=()=>{let mem=memory.get(r.code)||{};mem.zoom=mem.zoom===false?true:false;memory.set(r.code,mem);btn.textContent='🔍 '+(mem.zoom===false?'Avvicina':'Panoramica');apply(false)};
 if(!mount.bound){mount.bound=true;addEventListener('resize',()=>{let f=mount.last;if(f&&f.plane.isConnected)f.apply(true)})}mount.last={plane,apply};
 // movimenti: partono dopo un attimo, sfalsati
 if(moves.length)setTimeout(()=>ctx?.sound?.('advance'),700);if(plane.querySelector('.tb-pawn.petrify'))setTimeout(()=>ctx?.sound?.('petrify'),1350);moves.forEach((mv,i)=>{let n=plane.querySelector('.tb-pawn[data-id="'+CSS.escape(mv.id)+'"]');if(!n)return;setTimeout(()=>{if(!n.isConnected)return;n.classList.add('moving');let a=mv.from,b=mv.to,P=G.portrait,pts=P?[[a.x,a.y],[a.x,(a.y+b.y)/2],[b.x,(a.y+b.y)/2],[b.x,b.y]]:[[a.x,a.y],[(a.x+b.x)/2,a.y],[(a.x+b.x)/2,b.y],[b.x,b.y]];let L=[0],tot=0;for(let k=1;k<4;k++){tot+=Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]);L.push(tot)}n.style.transition='none';n.style.left=b.x+'px';n.style.top=b.y+'px';if(n.animate&&tot>0)n.animate(pts.map((q,k)=>({left:q[0]+'px',top:q[1]+'px',offset:L[k]/tot})),{duration:1300,easing:'ease-in-out'});setTimeout(()=>{n.classList.remove('moving');n.classList.add('win')},1350)},700+Math.min(i,24)*140)})}
