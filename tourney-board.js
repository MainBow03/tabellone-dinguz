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
@media (prefers-reduced-motion:reduce){.tb-pawn,.tb-plane{transition:none}.tb-pawn.moving .tb-fig,.tb-trophy,.tb-big .tb-fig{animation:none}}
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

function pawnHTML(id,q,ch,slot,cls,extra=''){let src=ch?.img||'';return '<div class="tb-pawn '+cls+'" data-id="'+h(id)+'" style="left:'+slot.x+'px;top:'+slot.y+'px;--s:'+slot.s+';--c:'+h(ch?.color||'#8a7bd8')+'"><div class="tb-base"></div><div class="tb-up"><div class="tb-fig" style="--src:url(&quot;'+h(src)+'&quot;)"><img src="'+h(src)+'" alt="" draggable="false" onerror="this.parentElement.classList.add(\'noimg\')"><span class="tb-ico">'+h(ch?.icon||'★')+'</span>'+extra+'</div><span class="tb-name">'+h(q?.name||'')+'</span></div></div>'}

// opt: {focus: {ri,mi}|null, fresh:{ids advanced}, lost:[ids], stage}
export function boardHTML(r,ctx,opt={}){let t=r.tourney,portrait=(ctx.app.clientWidth||innerWidth)<(innerHeight*0.9)&&(ctx.app.clientWidth||innerWidth)<760,G=geom(t,portrait),pl=places(t),parts=[],lines=[],labels=[];
 let live=t.live&&!t.rounds[t.live.r]?.matches[t.live.m]?.adv?t.live:null;
 t.plan.forEach((p,ri)=>{let P=per(p),round=t.rounds[ri],slots=G.slots[ri];
  // etichetta di colonna (solo orizzontale)
  let colFont=Math.round(Math.max(11,Math.min(18,...t.plan.map((pp,k)=>G.cw[k]/(colName(pp).length*.8)))));
  if(!portrait){parts.push('<div class="tb-col" style="left:'+G.colX(ri,0)+'px;top:-74px;font-size:'+colFont+'px">'+h(colName(p))+'</div>');if(p.n>1)parts.push('<div class="tb-col" style="left:'+G.colX(ri,1)+'px;top:-74px;font-size:'+colFont+'px">'+h(colName(p))+'</div>')}
  for(let mi=0;mi<p.matches;mi++){let m=round?.matches[mi],idxs=Array.from({length:P},(_,j)=>mi*P+j),segs=[0,1].map(side=>idxs.filter(i=>slots[i].side===side)).filter(a=>a.length);
   let isLive=live&&live.r===ri&&live.m===mi,mine=m?.ids.includes(ctx.uid),cls=!m?'tbd':isLive?'live':m.adv?'done':'';
   for(let seg of segs){let xs=seg.map(i=>slots[i].x),ys=seg.map(i=>slots[i].y),s=slots[seg[0]].s,pad=s*.62;let x1=Math.min(...xs)-pad,x2=Math.max(...xs)+pad,y1=Math.min(...ys)-pad*.9,y2=Math.max(...ys)+pad*.6;parts.push('<div class="tb-pad '+cls+(mine?' mine':'')+'" style="left:'+x1+'px;top:'+y1+'px;width:'+(x2-x1)+'px;height:'+(y2-y1)+'px"></div>');
    if(seg===segs[0]&&p.matches>1&&(portrait?true:true))labels.push('<div class="tb-label '+(isLive?'live':'')+(G.pod[ri]?' pod':'')+'" style="left:'+((x1+x2)/2)+'px;top:'+(G.pod[ri]?y1-pad*.2:y1-4)+'px;--z:'+Math.round(s*1.55)+';font-size:'+Math.max(11,Math.min(16,s*.22))+'px">'+(isLive?'● ':'')+h(shortName(t,ri,mi))+'</div>');
    // linee verso il turno dopo
    let targets=(p.kind==='group'?[0,1]:[0]).map(k=>({k,n:nextSlot(t,ri,mi,k)}));let pts=targets.map(o=>({...o,pos:o.n==='champ'?G.champ:G.slots[ri+1][o.n]}));let same=pts.filter(o=>o.n==='champ'||o.pos.side===slots[seg[0]].side);if(!same.length)continue;
    for(let o of same){let adv=m?.adv?.[o.k],gold=!!adv;let cx=(x1+x2)/2,cy=(y1+y2)/2;let path;if(!portrait){let sx=slots[seg[0]].side?x1:x2,mx=(sx+o.pos.x)/2;path='M'+sx+' '+cy+' H'+mx+' V'+o.pos.y+' H'+o.pos.x}else{let sy=slots[seg[0]].side?y1:y2,my=(sy+o.pos.y)/2;path='M'+cx+' '+sy+' V'+my+' H'+o.pos.x+' V'+o.pos.y}lines.push('<path d="'+path+'" class="'+(gold?'g':'')+'"/>')}}
  }
  // piedistalli vuoti dei turni non ancora iniziati
  slots.forEach((sl,i)=>{let occupied=Object.values(pl).some(v=>v.ri===ri&&v.idx===i);if(!occupied)parts.push('<div class="tb-slot" style="left:'+sl.x+'px;top:'+sl.y+'px;--s:'+sl.s+'"></div>')})});
 // trono centrale
 let champId=t.champion&&pl[t.champion]?.champ?t.champion:null;
 parts.push('<div class="tb-throne" style="left:'+G.champ.x+'px;top:'+G.champ.y+'px"><div class="tb-disc"></div>'+(champId?'':'<div class="tb-up" style="--s:160"><div class="tb-trophy">🏆</div></div>')+'</div>');
 // pedine
 let mem=memory.get(r.code),prev=mem?.pos;if(!prev){prev={};let e=places(t,true);for(let [id,v] of Object.entries(e)){let sl=G.slots[v.ri]?.[v.idx];if(sl)prev[id]={x:sl.x,y:sl.y,stone:false,key:keyOf(v),portrait}}mem={pos:prev}}let now={},moves=[];
 for(let id of t.all){let v=pl[id];if(!v)continue;let slot=v.champ?{...G.champ,s:G.champ.s*0.95}:G.slots[v.ri]?.[v.idx];if(!slot)continue;let q=ctx.person(id),ch=ctx.char(q),cls=[id===ctx.uid?'me':'',v.stone?'stone':'',v.champ?'tb-big':''];let was=prev[id];let extra='';
  if(v.champ)extra+='<span class="tb-crown">👑</span>';
  if(was&&!was.stone&&v.stone){cls.push('petrify');extra+='<span class="tb-dust">'+Array.from({length:7},(_,k)=>'<i style="--dx:'+Math.round(Math.cos(k)*slot.s*.6)+'px;--dy:'+Math.round(-Math.abs(Math.sin(k))*slot.s*.5)+'px"></i>').join('')+'</span>'}
  let start=slot;if(was&&(was.key!==keyOf(v))&&was.x!==undefined){start=was.portrait===portrait?was:slot;if(start!==slot)moves.push({id,to:slot})}
  let sc='',mm=!v.champ&&t.rounds[v.ri]?.matches[Math.floor(v.idx/per(t.plan[v.ri]))];if(mm&&mm.ids.includes(id)&&mm.games.length&&!mm.adv&&!(mm.sim&&mm.shown===false)){let grp=t.plan[v.ri].kind==='group',val=grp?(mm.pts[id]||0):(mm.wins[id]||0),best=Math.max(...mm.ids.map(x=>grp?(mm.pts[x]||0):(mm.wins[x]||0)));sc='<span class="tb-score'+(val===best&&val>0?' top':'')+'">'+val+'<small>'+(grp?'pt':'V')+'</small></span>';cls.push('show')}else if(live&&live.r===v.ri&&Math.floor(v.idx/per(t.plan[v.ri]))===live.m)cls.push('show');
  let ribbon='';if(was&&!was.stone&&v.stone&&opt.ribbons!==false)ribbon='<span class="tb-ribbon bad">FUORI</span>';else if(was&&was.key!==keyOf(v)&&!v.stone)ribbon='<span class="tb-ribbon">'+(v.champ?'CAMPIONE!':'PASSA!')+'</span>';
  parts.push(pawnHTML(id,q,ch,{...start,s:slot.s},cls.join(' '),'').replace('<span class="tb-name">',ribbon+sc+'<span class="tb-name">').replace('<span class="tb-ico">',extra+'<span class="tb-ico">'));
  now[id]={x:slot.x,y:slot.y,stone:v.stone,key:keyOf(v),portrait}}
 memory.set(r.code,{pos:now,zoom:mem.zoom,camPrev:mem.cam||null});
 let focus=opt.focus?focusBox(t,G,opt.focus.ri,opt.focus.mi):null;
 let html='<div class="tb-wrap" data-portrait="'+(portrait?1:0)+'"><span class="tb-beam l"></span><span class="tb-beam r"></span><div class="tb-tools">'+(focus?'<button type="button" data-tb-zoom>🔍 '+(mem.zoom===false?'Avvicina':'Panoramica')+'</button>':'')+'</div><div class="tb-stage"><div class="tb-plane" style="width:'+G.W+'px;height:'+G.H+'px"><svg viewBox="0 0 '+G.W+' '+G.H+'" width="'+G.W+'" height="'+G.H+'"><defs><linearGradient id="tbGold" x1="0" x2="1"><stop stop-color="#ffe9a4"/><stop offset="1" stop-color="#ffb948"/></linearGradient></defs><g fill="none" stroke-linecap="round" stroke-linejoin="round">'+lines.join('').replace(/class="g"/g,'stroke="url(#tbGold)" stroke-width="9" filter="drop-shadow(0 0 6px #ffd25e)"').replace(/class=""/g,'stroke="#ffffff2a" stroke-width="6" stroke-dasharray="2 12"')+'</g></svg>'+parts.join('')+labels.join('')+'</div></div><div class="tb-legend"><span>🧍 in gara</span><span>🗿 eliminato</span><span>✨ chi passa avanza</span><span>🪙 punti / vittorie nello scontro</span></div></div>';
 return {html,after:el=>mount(el,r,G,focus,moves,ctx)}}
function keyOf(v){return v.champ?'champ':v.ri+':'+v.idx}
function colName(p){if(p.kind==='group')return 'Gironi · '+p.n;return ({1:'Finale',2:'Semifinali',4:'Quarti',8:'Ottavi',16:'Sedicesimi'})[p.matches]||'Turno'}
function shortName(t,ri,mi){let p=t.plan[ri];if(p.kind==='group')return p.matches===1?'Girone finale':'Girone '+'ABCDEFGHIJKLMNOP'[mi];return p.matches===1?'Finale':p.matches===2?'Semi '+(mi+1):(p.matches===4?'Quarto ':'Sfida ')+(mi+1)}
function focusBox(t,G,ri,mi){let p=t.plan[ri];if(!p)return null;let P=per(p),sl=Array.from({length:P},(_,j)=>G.slots[ri][mi*P+j]);for(let k=0;k<(G.pod?.[ri]?0:p.kind==='group'?2:1);k++){let n=nextSlot(t,ri,mi,k);sl.push(n==='champ'?G.champ:G.slots[ri+1][n])}let xs=sl.map(s=>s.x),ys=sl.map(s=>s.y),pad=sl[0].s*1.2;return {pod:!!G.pod?.[ri],x1:Math.min(...xs)-pad,x2:Math.max(...xs)+pad,y1:Math.min(...ys)-pad*1.6,y2:Math.max(...ys)+pad}}

function mount(el,r,G,focus,moves,ctx){let wrap=el.querySelector('.tb-wrap'),stage=el.querySelector('.tb-stage'),plane=el.querySelector('.tb-plane');if(!wrap||!plane)return;let tilt=G.portrait?34:50;wrap.style.setProperty('--tilt',tilt);
 let apply=(instant)=>{let w=wrap.clientWidth,cos=Math.cos(tilt*Math.PI/180);let mem=memory.get(r.code)||{};let zoomOn=focus&&mem.zoom!==false;let fit=Math.min(w/(G.W*(G.portrait?1.2:1.16)),(G.portrait?600:520)/(G.H*cos+90))*(G.portrait&&!zoomOn?.9:1)*(G.pod[0]&&!G.portrait&&!zoomOn?.93:1);let z=1,cx=G.W/2,cy=G.H/2;if(zoomOn){let bw=focus.x2-focus.x1,bh=focus.y2-focus.y1;z=Math.max(1,Math.min(2,Math.min(G.W/bw,G.H/bh)*.8));cx=(focus.x1+focus.x2)/2;cy=(focus.y1+focus.y2)/2;let hx=G.W/(2*z),hy=G.H/(2*z);let lim=focus.pod?.3:.62,lx=Math.min(hx-40,hx*lim),ly=Math.min(hy-60,hy*(G.portrait?Math.max(lim,.75):lim));cx=Math.max(lx,Math.min(G.W-lx,cx));cy=Math.max(ly,Math.min(G.H-ly,cy))}let sh=Math.round((G.H*cos+90)*fit*(G.portrait?1.2:1.1)+(G.portrait?40:60));stage.style.perspective=(G.portrait?2400:1500)+'px';stage.style.height=sh+'px';let T='translate(-50%,-50%) translateY('+Math.round(sh*(G.portrait&&!zoomOn?0.01:0.02))+'px) scale('+fit.toFixed(4)+') rotateX('+tilt+'deg) scale('+z.toFixed(3)+') translate('+Math.round(G.W/2-cx)+'px,'+Math.round(G.H/2-cy)+'px)';if(instant)plane.style.transition='none';plane.style.transform=T;let mm=memory.get(r.code);if(mm)mm.cam=T;if(instant){plane.offsetWidth;plane.style.transition=''}};
 let prevCam=memory.get(r.code)?.camPrev;if(prevCam){plane.style.transition='none';plane.style.transform=prevCam;plane.offsetWidth;plane.style.transition='';requestAnimationFrame(()=>requestAnimationFrame(()=>apply(false)))}else apply(true);
 let btn=wrap.querySelector('[data-tb-zoom]');if(btn)btn.onclick=()=>{let mem=memory.get(r.code)||{};mem.zoom=mem.zoom===false?true:false;memory.set(r.code,mem);btn.textContent='🔍 '+(mem.zoom===false?'Avvicina':'Panoramica');apply(false)};
 if(!mount.bound){mount.bound=true;addEventListener('resize',()=>{let f=mount.last;if(f&&f.plane.isConnected)f.apply(true)})}mount.last={plane,apply};
 // movimenti: partono dopo un attimo, sfalsati
 if(moves.length)setTimeout(()=>ctx?.sound?.('advance'),700);if(plane.querySelector('.tb-pawn.petrify'))setTimeout(()=>ctx?.sound?.('petrify'),1350);moves.forEach((mv,i)=>{let n=plane.querySelector('.tb-pawn[data-id="'+CSS.escape(mv.id)+'"]');if(!n)return;setTimeout(()=>{if(!n.isConnected)return;n.classList.add('moving');n.style.left=mv.to.x+'px';n.style.top=mv.to.y+'px';setTimeout(()=>{n.classList.remove('moving');n.classList.add('win')},1350)},700+Math.min(i,24)*140)})}
