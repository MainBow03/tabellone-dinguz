// Star Party — L'Isola dei Dadi. Shared deterministic rules + Three.js presentation.
export const ISLAND_GOAL=120;
export const ISLAND_BONUS=[10,8,6,4,2,0];
const ZONES=['Baia dei Viaggiatori','Giungla delle Statue','Cascate di Cristallo','Caldera del Vulcano','Santuario delle Nuvole'];
const GATES={24:{name:'Ponte instabile',need:3,back:4},48:{name:'Muro degli antichi',need:4,back:5},72:{name:'Cascata di cristallo',need:4,back:6},94:{name:'Trappola di pietra',need:5,back:7},111:{name:'Passaggio della lava',need:5,back:8}};
const BLUE={5:4,11:5,19:6,28:4,35:5,44:6,52:4,58:5,67:6,76:5,83:6,91:4,100:5,108:6,116:4};
const RED={9:-4,16:-5,26:-4,33:-5,41:-6,55:-4,63:-5,70:-6,79:-5,87:-6,97:-6,104:-5,114:-6,118:-6};
const STATUES={14:14,39:-12,46:16,61:-16,81:19,89:-19,102:16,115:-20};
const VOLCANO=[74,85,96,106];
const SHORTCUT={22:10,65:11,99:9};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const die=(rnd,n)=>1+Math.floor(rnd()*n);
function rng(seed){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)}
function check(ok,msg){if(!ok)throw Error(msg)}
export function islandTile(i,hot=false){
 if(i===0)return {type:'start',label:'Partenza',color:'#f9cd70'};
 if(i===ISLAND_GOAL)return {type:'goal',label:'Vetta',color:'#ffe875'};
 if(GATES[i])return {type:'gate',label:'!',color:'#c6a9ff'};
 if(STATUES[i])return {type:'statue',label:STATUES[i]>0?'+'+STATUES[i]:String(STATUES[i]),color:STATUES[i]>0?'#29c8ff':'#fa516b'};
 if(VOLCANO.includes(i))return {type:'volcano',label:'♨',color:'#ff9d42'};
 if(SHORTCUT[i])return {type:'shortcut',label:'↗',color:'#48e3a8'};
 if(BLUE[i])return {type:hot&&i>=74?'red':'blue',label:(hot&&i>=74?'-':'+')+BLUE[i],color:hot&&i>=74?'#fa516b':'#36baff'};
 if(RED[i])return {type:'red',label:String(RED[i]),color:'#fa516b'};
 return {type:'normal',label:String(i),color:'#e4ddbb'};
}
function note(r,msg){r.log=[msg,...(r.log||[])].slice(0,12)}
export function islandStart(r,now,seed,startMini){
 r.round=1;r.turn=0;r.miniUsed=[];r.lastMiniType=null;r.last=null;
 r.island={positions:Object.fromEntries(r.order.map(id=>[id,0])),bonus:{},wins:Object.fromEntries(r.order.map(id=>[id,0])),order:r.order.slice(),hotUntil:0,serial:0,last:null,pending:null,winner:null};
 startMini(r,now,seed);r.mini.transitionEnd=now+12000;
}
export function islandAward(r,rows){rows.forEach((v,i)=>{v.reward=r.mini.practice?0:ISLAND_BONUS[i]??0})}
export function islandBeginMoves(r,now){
 let v=r.island;v.order=r.mini.results.map(x=>x.id);v.bonus=Object.fromEntries(r.mini.results.map((x,i)=>[x.id,ISLAND_BONUS[i]??0]));v.wins[v.order[0]]++;v.last=null;v.pending=null;v.serial++;r.turn=0;r.phase='roll';r.nextAt=now+500;note(r,'🎲 Dadi assegnati: inizia la scalata!');
}
export function islandRanking(r){let v=r.island;return r.order.slice().sort((a,b)=>Number(b===v.winner)-Number(a===v.winner)||v.positions[b]-v.positions[a]||v.wins[b]-v.wins[a]||r.order.indexOf(a)-r.order.indexOf(b))}
function active(r){return r.island.order[r.turn]}
function animate(r,id,from,path,now,msg,extra={}){
 let v=r.island;v.serial++;v.last={id,from,path,at:now,serial:v.serial,msg,...extra};
 r.phase='land';r.nextAt=now+(extra.dice?1250:550)+Math.min(4200,path.length*140)+650;note(r,msg);
}
function pathBetween(a,b){return Array.from({length:Math.abs(b-a)},(_,i)=>a+(i+1)*Math.sign(b-a))}
function travel(r,id,amount,now,extra={}){
 let v=r.island,from=v.positions[id],end=clamp(from+amount,0,ISLAND_GOAL),gate=Object.keys(GATES).map(Number).find(n=>n>from&&n<=end);
 if(gate){end=gate;v.pending={type:'gate',at:gate,remaining:Math.max(0,from+amount-gate)}}
 else if(end===ISLAND_GOAL)v.pending={type:'summit',at:end,remaining:0};
 else v.pending={type:'landing',at:end,remaining:0};
 v.positions[id]=end;animate(r,id,from,pathBetween(from,end),now,extra.msg||'Avanza di '+(end-from)+' caselle.',extra);
}
function settle(r,id,now){
 let v=r.island,p=v.positions[id],delta=BLUE[p]||RED[p]||STATUES[p]||SHORTCUT[p]||0,hot=r.round<=v.hotUntil;
 if(VOLCANO.includes(p)){v.hotUntil=Math.max(v.hotUntil,r.round+2);v.pending=null;animate(r,id,p,[],now,'🌋 ERUZIONE! Le caselle blu della caldera diventano rosse per il resto del round e i prossimi due.');return}
 if(BLUE[p]&&hot&&p>=74)delta=-delta;
 v.pending=null;
 if(delta){let end=clamp(p+delta,0,ISLAND_GOAL),gate=delta>0?Object.keys(GATES).map(Number).find(n=>n>p&&n<=end):null;
 if(gate){v.pending={type:'gate',at:gate,remaining:Math.max(0,end-gate)};end=gate}else if(end===ISLAND_GOAL)v.pending={type:'summit',at:end,remaining:0};
 v.positions[id]=end;animate(r,id,p,pathBetween(p,end),now,(STATUES[p]?'Statua '+(delta>0?'blu':'rossa'):SHORTCUT[p]?'Scorciatoia':delta>0?'Casella blu':'Casella rossa')+' · '+(delta>0?'+':'')+delta+' spazi',{effect:true});
 }else throw Error('Casella evento non valida.');
}
function advanceTurn(r,now,seed,startMini){
 let v=r.island;v.pending=null;v.serial++;v.last=null;
 if(r.turn+1<v.order.length){r.turn++;r.phase='roll';r.nextAt=now+400}
 else {r.round++;r.turn=0;startMini(r,now,seed);r.mini.transitionEnd=now+3500}
}
export function islandAction(r,actor,action,now,seed,startMini){
 let v=r.island,id=active(r),q=r.players[id],rnd=rng(seed);
 check(v&&q&&action.serial===v.serial,'Il turno è già cambiato.');
 let canAct=actor===id&&!q.cpu||actor===r.host&&q.cpu;
 if(action.type==='islandRoll'){
  check(r.phase==='roll'&&now>=r.nextAt&&canAct,'Non è il tuo turno.');
  if(v.positions[id]===ISLAND_GOAL){v.pending={type:'summit',at:ISLAND_GOAL,remaining:0};animate(r,id,ISLAND_GOAL,[],now,'Il santuario attende l’ultimo lancio.');return}
  let a=die(rnd,6),b=v.bonus[id]?die(rnd,v.bonus[id]):0,extras=[],total=a+b;
  if(b&&a===b){let prev=a;for(let i=0;i<4;i++){let x=die(rnd,6);extras.push(x);total+=x;if(x!==prev)break;prev=x}}
  travel(r,id,total,now,{dice:{a,b,faces:v.bonus[id]||0,extras},msg:r.players[id].name+' tira '+total+(extras.length?' · DOPPIO!':'')});return;
 }
 check(r.phase==='land'&&now>=r.nextAt,'Attendi il movimento.');
 if(action.type==='islandTrial'){
  check(canAct&&['gate','summit'].includes(v.pending?.type),'Prova non disponibile.');
  let p=v.positions[id],pending=v.pending,x=die(rnd,6);
  if(pending.type==='summit'){
   if(x>=5){v.winner=id;v.pending=null;animate(r,id,p,[],now,'🏆 '+q.name+' conquista il santuario!',{trial:x,success:true});}
   else{v.pending=null;animate(r,id,p,[],now,'Il santuario resta chiuso! Riprova al prossimo turno.',{trial:x,success:false});}
   return;
  }
  let g=GATES[pending.at];v.pending=null;
  if(x>=g.need){if(pending.remaining>0)travel(r,id,pending.remaining,now,{trial:x,success:true,msg:g.name+' superato!'});else animate(r,id,p,[],now,g.name+' superato!',{trial:x,success:true});}
  else {let end=Math.max(0,p-g.back);v.positions[id]=end;animate(r,id,p,pathBetween(p,end),now,g.name+' fallito! −'+g.back+' caselle.',{trial:x,success:false});}return;
 }
 check(action.type==='islandAdvance'&&!['gate','summit'].includes(v.pending?.type),'Prova ancora in corso.');
 if(v.winner){r.phase='finished';r.finishedAt=now;return}
 if(v.pending?.type==='landing'){
  let p=v.positions[id],t=islandTile(p,r.round<=v.hotUntil);
  if(t.type==='normal'||t.type==='start'){advanceTurn(r,now,seed,startMini);return}
  settle(r,id,now);return;
 }
 advanceTurn(r,now,seed,startMini);
}
export function islandAuto(r,now,host){
 if(!host||!r.island||!['roll','land'].includes(r.phase)||now<r.nextAt)return null;
 let v=r.island,q=r.players[active(r)],serial=v.serial;
 if(r.phase==='roll')return q.cpu?{type:'islandRoll',serial}:null;
 if(['gate','summit'].includes(v.pending?.type))return q.cpu?{type:'islandTrial',serial}:null;
 return {type:'islandAdvance',serial};
}

// Renderer: one local scene, no network writes per frame.
let view=null,threePromise=null;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function point(i){let t=i/ISLAND_GOAL,a=-Math.PI*.48+t*Math.PI*4.4,r=29-22*t;return {x:Math.cos(a)*r,y:2+31*t,z:Math.sin(a)*r}}
const zone=i=>ZONES[Math.min(4,Math.floor(i/25))];
const css=`
.dice-island{--sea:#063c52;--sand:#f5dc9c;color:#fff;max-width:1250px;margin:auto}.di-top{display:flex;justify-content:space-between;align-items:end;gap:12px;margin:0 0 14px}.di-top h1{font-size:clamp(2rem,4vw,3.8rem);color:#fff3bd}.di-top p{color:#c3e9e9}.di-round{padding:10px 15px;border-radius:20px;background:#224d5c;font-weight:800;white-space:nowrap}.di-grid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px}.di-world{position:relative;min-height:450px;height:clamp(450px,62vh,690px);border:1px solid #5997a4;border-radius:24px;overflow:hidden;background:linear-gradient(#75d1e4,#d7f7e9 65%,#217f93);isolation:isolate}.di-world canvas{width:100%;height:100%;display:block}.di-tools{position:absolute;bottom:12px;left:12px;display:flex;gap:6px;flex-wrap:wrap;z-index:3}.di-tools button{padding:8px 11px;background:#143f50dd;color:white;border-color:#a2e3dd55}.di-zone{position:absolute;top:12px;left:12px;background:#124650dd;border:1px solid #b2f3dd66;border-radius:14px;padding:8px 14px;font-weight:800;z-index:2}.di-hot{position:absolute;top:12px;right:12px;background:#a62e22;border:1px solid #ffc173;padding:8px 12px;border-radius:12px;z-index:3;font-weight:900;animation:diPulse 1s infinite alternate}@keyframes diPulse{to{box-shadow:0 0 18px #ff9a4c}}.di-side{display:flex;flex-direction:column;gap:12px}.di-panel{border:1px solid #416b78;border-radius:18px;background:linear-gradient(145deg,#183d4b,#14263e);padding:16px;box-shadow:0 8px 24px #0003}.di-panel h2{color:#f9e3a7;margin:5px 0 10px}.di-panel p{margin:8px 0;color:#cce5eb}.di-panel button{width:100%;margin-top:8px}.di-row{display:flex;align-items:center;gap:8px;margin:9px 0}.di-row>div{flex:1;min-width:0}.di-row strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.di-row small{color:#c0e0e4}.di-meter{height:5px;background:#0a2335;border-radius:6px;margin-top:5px}.di-meter i{display:block;height:100%;background:var(--ink);border-radius:6px}.di-dice{display:flex;gap:9px;justify-content:center;flex-wrap:wrap;margin:15px 0;perspective:500px}.di-die{display:grid;place-items:center;min-width:55px;height:55px;padding:6px;border-radius:12px;background:linear-gradient(135deg,#fff9df,#dfbb6d);box-shadow:4px 5px 0 #976837,0 8px 16px #0006;color:#183744;font-size:1.75rem;font-weight:900;transform:rotate(-5deg);animation:diSpin .8s cubic-bezier(.15,.7,.25,1) both}.di-die.bonus{background:linear-gradient(135deg,#c7faff,#6bbde8);box-shadow:4px 5px 0 #2a719b,0 8px 16px #0006}.di-die small{font-size:.55rem;display:block}@keyframes diSpin{from{transform:rotateX(280deg) rotateY(360deg) scale(.5)}to{transform:rotate(-5deg)}}.di-legend{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}.di-legend span{font-size:.73rem;background:#18384b;padding:6px 9px;border-radius:12px}.di-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}.di-pawn{position:absolute;transform:translate(-50%,-100%);display:flex;align-items:center;flex-direction:column;max-width:90px;filter:drop-shadow(0 3px 4px #0009)}.di-pawn img{width:42px;height:46px;object-fit:contain}.di-pawn b{font-size:10px;background:#102e3de8;border:1px solid var(--ink);padding:3px 6px;border-radius:8px;max-width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.di-recap{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;margin-top:12px}.di-prize{background:#193e4d;border:1px solid #619294;border-radius:16px;text-align:center;padding:12px}.di-prize strong{display:block;color:#ffdc81}.di-prize .avatar{margin:auto}.di-fallback{position:absolute;inset:0;overflow:auto;background:#1a4354;padding:50px 18px 60px}.di-fallback-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}.di-fallback-grid span{min-height:26px;border-radius:5px;text-align:center;color:#152b3a;font-size:10px;padding:3px;font-weight:800}.di-final{font-size:1.2rem;color:#ffe091}.party-mode-island .party-mode-art{background:linear-gradient(135deg,#087e81,#a5d886)}@media(max-width:760px){.di-grid{grid-template-columns:1fr}.di-world{min-height:330px;height:48vh}.di-side{display:grid;grid-template-columns:1fr}.di-top{align-items:center}.di-tools button{font-size:12px}.di-round{font-size:.8rem}.di-pawn img{width:32px;height:36px}}
`;
function styles(){if(document.getElementById('diStyles'))return;let el=document.createElement('style');el.id='diStyles';el.textContent=css;document.head.append(el)}
export function islandDispose(){if(!view)return;let v=view;view=null;cancelAnimationFrame(v.raf);v.resize?.disconnect();if(v.scene){const resources=new Set();v.scene.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material){for(let m of Array.isArray(o.material)?o.material:[o.material]){if(m.map)resources.add(m.map);resources.add(m)}}});resources.forEach(x=>x.dispose?.())}v.renderer?.dispose();v.renderer?.forceContextLoss?.()}
function fallback(v){if(view!==v)return;let el=document.createElement('div');el.className='di-fallback';el.innerHTML='<p>Visuale semplificata · 3D non disponibile</p><div class="di-fallback-grid"></div>';v.world.prepend(el);v.world.querySelector('.di-labels').style.display='none';v.fallback=el;fallbackUpdate(v)}
function fallbackUpdate(v){if(!v.fallback)return;let s=v.r.island;v.fallback.querySelector('div').innerHTML=Array.from({length:121},(_,i)=>{let t=islandTile(i,v.r.round<=s.hotUntil);return '<span style="background:'+t.color+'">'+i+' '+escape(t.label)+s.order.filter(id=>s.positions[id]===i).map(id=>' <b style="color:#111">'+escape(v.r.players[id].name.slice(0,2))+'</b>').join('')+'</span>'}).join('')}
function build(v,T){
 const world=v.world,scene=new T.Scene();scene.background=new T.Color('#a5e1e9');scene.fog=new T.FogExp2('#a5e1e9',.0085);
 let renderer=new T.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,window.innerWidth<760?1:1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor('#b7e9eb');renderer.domElement.setAttribute('aria-label','Isola vulcanica 3D');world.prepend(renderer.domElement);
 v.scene=scene;v.renderer=renderer;v.T=T;let camera=new T.PerspectiveCamera(42,1,.1,450);v.camera=camera;camera.position.set(65,67,86);scene.add(new T.HemisphereLight('#fff8dc','#436a72',2.4));let sun=new T.DirectionalLight('#fff1bd',2.7);sun.position.set(-40,80,40);scene.add(sun);
 const mats=new Map(),mat=(c,em=0)=>{let key=c+'|'+em;if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:c,roughness:.83,emissive:c,emissiveIntensity:em}));return mats.get(key)};
 const mesh=(g,m,x,y,z,parent=scene)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o};
 const box=(w,h,d,c,x,y,z,p=scene)=>mesh(new T.BoxGeometry(w,h,d),mat(c),x,y,z,p);
 const cyl=(a,b,h,c,x,y,z,p=scene,n=12)=>mesh(new T.CylinderGeometry(a,b,h,n),mat(c),x,y,z,p);
 const sphere=(a,b,c,col,x,y,z,p=scene)=>{let o=mesh(new T.SphereGeometry(1,10,7),mat(col),x,y,z,p);o.scale.set(a,b,c);return o};
 const sea=mesh(new T.PlaneGeometry(500,500),new T.MeshStandardMaterial({color:'#259bb3',roughness:.42,metalness:.1}),0,-.8,0);sea.rotation.x=-Math.PI/2;
 cyl(35,38,2,'#d7bd85',0,-.6,0,scene,64);cyl(36,38,.22,'#6ccec1',0,-.18,0,scene,64);
 const bands=['#6cab68','#427d52','#7b9b79','#66565b','#b4c6bf'];
 for(let j=0;j<5;j++){let lo=j/5,hi=(j+1)/5,pts=[new T.Vector2(0,2+31*lo-.65),new T.Vector2(29-22*lo+.3,2+31*lo-.65),new T.Vector2(29-22*hi+.3,2+31*hi-.65),new T.Vector2(0,2+31*hi-.65)];mesh(new T.LatheGeometry(pts,64),mat(bands[j]),0,0,0)}
 let rnd=rng(8812);for(let i=0;i<20;i++){let a=i*2.399963,r=35+rnd()*3;let o=mesh(new T.DodecahedronGeometry(1,0),mat(i%2?'#b4b1a0':'#939b93'),Math.cos(a)*r,-.15,Math.sin(a)*r);o.scale.set(1.3+rnd()*2,.45+rnd()*.8,1+rnd()*1.5)}
 function palm(x,y,z,h=2.2){let trunk=cyl(.13,.25,h,'#856344',x,y+h/2,z);trunk.rotation.z=.13;for(let k=0;k<5;k++){let a=k*Math.PI*2/5;let leaf=sphere(.28,.11,1.0,'#2d8d62',x+Math.cos(a)*.5,y+h,z+Math.sin(a)*.5);leaf.rotation.y=Math.PI/2-a;leaf.rotation.x=.25}}
 function pine(x,y,z,h){cyl(.12,.2,h,'#70513e',x,y+h*.5,z);for(let k=0;k<3;k++)cyl(0,h*(.45-k*.09),h*.65,'#387e57',x,y+h*(.48+k*.23),z,scene,8)}
 for(let i=0;i<75;i++){let t=rnd()*.98,a=rnd()*Math.PI*2,r=29-22*t+(rnd()-.5)*1.5,y=2+31*t-.8,x=Math.cos(a)*r,z=Math.sin(a)*r;let close=Array.from({length:121},(_,n)=>point(n)).some(p=>Math.hypot(p.x-x,p.z-z)<2.1&&Math.abs(p.y-y)<3);if(close)continue;if(t<.2)palm(x,y,z,1.7+rnd()*1.5);else if(t<.59)pine(x,y,z,1.6+rnd()*1.7);else sphere(.8+rnd(),.5+rnd()*.8,.7,'#6d717b',x,y,z)}
 for(let i=0;i<35;i++){let a=rnd()*Math.PI*2,r=31+rnd()*3;palm(Math.cos(a)*r,.5,Math.sin(a)*r,1.8+rnd()*1.3)}for(let i=0;i<55;i++){let t=.14+rnd()*.78,a=rnd()*Math.PI*2,r=29-22*t-.5,y=2+31*t-.8,x=Math.cos(a)*r,z=Math.sin(a)*r;if(Array.from({length:121},(_,j)=>point(j)).some(p=>Math.hypot(p.x-x,p.z-z)<2.1&&Math.abs(p.y-y)<3))continue;let o=mesh(new T.DodecahedronGeometry(1,0),mat(t>.6?'#72676d':'#77977a'),x,y,z);o.scale.set(.8+rnd()*1.4,.7+rnd()*1.7,.7+rnd());o.rotation.set(rnd(),rnd()*6,rnd())}for(let i=0;i<6;i++){let a=i*1.04+.2,r=53+i%2*14,x=Math.cos(a)*r,z=Math.sin(a)*r;cyl(3.2,6.5,1.9,'#d4c998',x,-.15,z,scene,12);cyl(.8,4.6,3.8,'#639a77',x,1.8,z,scene,9);palm(x+1.6,1,z,2.4)}
 v.tiles=[];v.labels=[];v.lava=[];
 for(let i=0;i<=120;i++){let p=point(i),t=islandTile(i),size=i===120?1.35:i===0?1.65:Math.min(1.05,Math.max(.43,Math.hypot(point(Math.min(120,i+1)).x-p.x,point(Math.min(120,i+1)).z-p.z)*.43));let tile=cyl(size,size*1.04,.42,t.color,p.x,p.y,p.z,scene,8);v.tiles.push(tile);
  let texCanvas=document.createElement('canvas');texCanvas.width=128;texCanvas.height=128;let ctx=texCanvas.getContext('2d');ctx.clearRect(0,0,128,128);ctx.font='bold 54px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#132b3a';ctx.fillText(i===0?'GO':i===120?'★':t.label,64,64);let tex=new T.CanvasTexture(texCanvas);tex.colorSpace=T.SRGBColorSpace;let plane=mesh(new T.PlaneGeometry(size*1.55,size*1.55),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),p.x,p.y+.225,p.z);plane.rotation.x=-Math.PI/2;v.labels.push({ctx,tex,label:t.label,i});
  if(i<120){let q=point(i+1),len=Math.hypot(q.x-p.x,q.z-p.z,q.y-p.y);let plank=box(Math.min(.85,size*.95),.20,len,'#c7ab7b',(p.x+q.x)/2,(p.y+q.y)/2-.18,(p.z+q.z)/2);plank.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(q.x-p.x,q.y-p.y,q.z-p.z).normalize())}
  if(STATUES[i]){let a=Math.atan2(p.z,p.x),x=p.x-Math.cos(a)*2.1,z=p.z-Math.sin(a)*2.1,y=p.y;let col=STATUES[i]>0?'#54bddb':'#de6573';cyl(.7,1.0,.6,'#535d68',x,y+.2,z);box(1.0,1.8,.85,col,x,y+1.1,z);sphere(.68,.75,.56,col,x,y+2.25,z);box(.78,.15,.18,'#232d3a',x,y+2.35,z+.48);sphere(.12,.12,.1,'#ffec92',x-.22,y+2.34,z+.60);sphere(.12,.12,.1,'#ffec92',x+.22,y+2.34,z+.60)}
  if(GATES[i]){let g=new T.Group();g.position.set(p.x,p.y,p.z);g.rotation.y=-Math.atan2(point(i+1).z-p.z,point(i+1).x-p.x)+Math.PI/2;scene.add(g);let c=i===24?'#9c704b':i===48?'#989389':i===72?'#83cbd5':i===94?'#89808f':'#a35b4f';for(let side of [-1,1]){box(.38,2.0,.38,c,side*1.1,1,0,g);sphere(.28,.28,.28,'#ffde84',side*1.1,2.1,0,g)}if(i===24){for(let j=-2;j<=2;j++)box(2.15,.12,.32,'#b68b5c',0,.12,j*.35,g);for(let side of [-1,1])box(.09,.08,2.2,'#e4c28d',side*1.05,1,0,g)}else if(i===48||i===94){box(2.65,.4,.55,c,0,2.05,0,g);for(let j=-2;j<=2;j++)box(.42,.19,.62,'#d7c7ad',j*.44,2.33,0,g)}else{let tor=mesh(new T.TorusGeometry(1.07,.15,8,22),mat(c,.2),0,1.15,0,g)}}
 }
 // Volcano crater, glowing lava river and waterfall.
 cyl(4.5,6.8,5.8,'#675557',-3,24,-3,scene,20);cyl(3.1,3.5,.25,'#4a292a',-3,27,-3,scene,20);
 let lavaMat=new T.MeshStandardMaterial({color:'#ff7230',emissive:'#ff3b0d',emissiveIntensity:1.1,roughness:.5});mesh(new T.CircleGeometry(2.8,28),lavaMat,-3,27.15,-3).rotation.x=-Math.PI/2;v.lavaMat=lavaMat;
 function ribbon(col,em,angle,t0,t1,width){let pts=[];for(let i=0;i<=30;i++){let t=t0+(t1-t0)*i/30,r=30-22*t,a=angle+Math.sin(i*.25)*.065;pts.push(new T.Vector3(Math.cos(a)*r,2+31*t+.02,Math.sin(a)*r))}mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),40,width,6,false),mat(col,em),0,0,0)}
 ribbon('#4fd6f3',.24,2.2,.12,.55,.42);ribbon('#ff612a',.9,-1.7,.58,.82,.46);
 let end=point(120);cyl(2.25,2.65,.45,'#d9bc79',end.x,end.y-.05,end.z);for(let k=0;k<6;k++){let a=k*Math.PI/3;cyl(.26,.35,2.9,'#f1e2b9',end.x+Math.cos(a)*1.8,end.y+1.4,end.z+Math.sin(a)*1.8)}cyl(0,2.3,1.7,'#efc75c',end.x,end.y+3.5,end.z);sphere(.5,.8,.5,'#fff0a5',end.x,end.y+4.8,end.z);
 v.clouds=[];for(let i=0;i<9;i++){let a=rnd()*Math.PI*2,r=37+rnd()*18,g=new T.Group();g.position.set(Math.cos(a)*r,15+rnd()*25,Math.sin(a)*r);scene.add(g);for(let k=0;k<4;k++)sphere(2.4,1.1,1.3,'#e4f6ed',k*1.8,Math.sin(k)*.3,0,g);v.clouds.push(g)}
 v.pawns={};for(let id of v.r.order){let g=new T.Group();scene.add(g);let c=v.ctx.color(id);cyl(.52,.65,.25,c,0,.2,0,g);sphere(.34,.48,.34,c,0,.75,0,g);sphere(.31,.30,.31,'#fff1c8',0,1.34,0,g);v.pawns[id]=g}
 // Batch repeated static decorations; tiles and animated characters stay independent.
 const groups=new Map(),skip=new Set(v.tiles);for(let o of [...scene.children]){if(!o.isMesh||skip.has(o)||!['BoxGeometry','CylinderGeometry','SphereGeometry','DodecahedronGeometry'].includes(o.geometry.type)||Array.isArray(o.material))continue;let key=o.material.uuid+'|'+o.geometry.type+'|'+JSON.stringify(o.geometry.parameters);let group=groups.get(key)||[];group.push(o);groups.set(key,group)}for(let group of groups.values()){if(group.length<3)continue;let first=group[0],inst=new T.InstancedMesh(first.geometry,first.material,group.length);group.forEach((o,i)=>{o.updateMatrix();inst.setMatrixAt(i,o.matrix);scene.remove(o);if(o!==first)o.geometry.dispose()});inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst)}
 const resize=()=>{let w=world.clientWidth,h=world.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};v.resize=new ResizeObserver(resize);v.resize.observe(world);resize();
 let lastFrame=0,look=new T.Vector3(0,13,0);function tick(ts){if(view!==v||!world.isConnected){if(view===v)islandDispose();return}v.raf=requestAnimationFrame(tick);if(ts-lastFrame<30)return;lastFrame=ts;let r=v.r,s=r.island,now=v.ctx.now(),last=s.last,hot=r.round<=s.hotUntil;
  if(v.hot!==hot){v.hot=hot;for(let i=0;i<v.tiles.length;i++){let t=islandTile(i,hot);v.tiles[i].material=mat(t.color);let l=v.labels[i];if(t.label!==l.label&&i!==0&&i!==120){l.label=t.label;l.ctx.clearRect(0,0,128,128);l.ctx.fillText(t.label,64,64);l.tex.needsUpdate=true}}}
  for(let [idx,id] of r.order.entries()){let p=s.positions[id],f=p;if(last?.id===id&&last.path.length){let k=clamp((now-last.at-(last.dice?1250:550))/Math.min(4200,last.path.length*140)*last.path.length,0,last.path.length),a=Math.floor(k);let from=a===0?last.from:last.path[a-1],to=last.path[Math.min(a,last.path.length-1)];f=from+(to-from)*(k-a)}let pos=point(f),offset=(idx-(r.order.length-1)/2)*.24;v.pawns[id].position.set(pos.x+offset,pos.y+.25+Math.abs(Math.sin(ts*.006))*((last?.id===id&&f!==p) ? .35 : .05),pos.z-offset)}
  let target=v.cameraMode==='summit'?point(120):point(s.positions[active(r)]||0),pawn=v.pawns[active(r)];if(v.cameraMode==='follow'&&pawn)target=pawn.position;let a=v.angle,desired,focus;
  if(v.cameraMode==='overview'){let dist=76*Math.max(1,.93/camera.aspect);desired=new T.Vector3(Math.cos(a)*dist,64*Math.max(1,.85/camera.aspect),Math.sin(a)*dist);focus=new T.Vector3(0,13,0)}else{let outward=Math.atan2(target.z,target.x)+a*.2;desired=new T.Vector3(target.x+Math.cos(outward)*19,target.y+15,target.z+Math.sin(outward)*19);focus=new T.Vector3(target.x,target.y+1.4,target.z)}
  camera.position.lerp(desired,.075);look.lerp(focus,.09);camera.lookAt(look);v.lavaMat.emissiveIntensity=(hot?2.8:1.0)+Math.sin(ts*.003)*.2;v.clouds.forEach((g,i)=>g.position.x+=Math.sin(i+ts*.0001)*.005);renderer.render(scene,camera);
  for(let id of r.order){let g=v.pawns[id],el=v.pawnLabels[id];if(!el)continue;let p=g.position.clone();p.y+=1.75;p.project(camera);el.style.left=(p.x*.5+.5)*100+'%';el.style.top=(-p.y*.5+.5)*100+'%';el.style.visibility=p.z>1||p.z< -1?'hidden':'visible'}
 }v.raf=requestAnimationFrame(tick);
}
export function islandView(r,stage,ctx){
 styles();let s=r.island,id=active(r),q=r.players[id],hot=r.round<=s.hotUntil,root=ctx.app;
 if(!view||view.r.code!==r.code||view.key!==r.careerId||!view.world.isConnected){islandDispose();root.innerHTML='<section class="dice-island"><div class="di-top"><div><small class="eyebrow">STAR PARTY · SPEDIZIONE LEGGENDARIA</small><h1>L’Isola dei Dadi</h1><p id="diSubtitle"></p></div><div class="di-round" id="diRound"></div></div><div class="di-grid"><div class="di-world" id="diWorld"><div class="di-zone" id="diZone"></div><div class="di-hot hidden" id="diHot">🌋 VULCANO ATTIVO</div><div class="di-labels"></div><div class="di-tools"><button data-di-camera="overview">Vista isola</button><button data-di-camera="follow">Segui turno</button><button data-di-camera="summit">Vetta</button><button data-di-camera="rotate">↻ Ruota</button></div></div><aside class="di-side"><div class="di-panel" id="diControl"></div><div class="di-panel" id="diRanks"></div></aside></div><div class="di-legend"><span>🔵 +4/5/6</span><span>🔴 −4/5/6</span><span>🗿 Statue ±12–20</span><span>🟣 Prove</span><span>🌋 Eruzione</span><span>↗ Scorciatoie</span></div><div id="diRecap"></div></section>';
 let world=root.querySelector('#diWorld');view={r,stage,ctx,world,key:r.careerId,cameraMode:'overview',angle:1.15,pawnLabels:{}};let v=view;
 for(let id of r.order){let q=r.players[id],el=document.createElement('div');el.className='di-pawn';el.style.setProperty('--ink',ctx.color(id));let char=ctx.roster[q.char];if(char?.img){let img=document.createElement('img');img.src=char.img;img.alt='';img.onerror=()=>img.remove();el.append(img)}let b=document.createElement('b');b.textContent=q.name;el.append(b);world.querySelector('.di-labels').append(el);v.pawnLabels[id]=el}
 world.querySelector('.di-tools').addEventListener('click',e=>{let b=e.target.closest('[data-di-camera]');if(!b)return;if(b.dataset.diCamera==='rotate')v.angle+=Math.PI/3;else v.cameraMode=b.dataset.diCamera});
 threePromise=threePromise||import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js').catch(e=>{threePromise=null;throw e});threePromise.then(T=>{if(view===v)try{build(v,T)}catch(e){console.warn('Island 3D:',e);fallback(v)}}).catch(()=>fallback(v));
 }
 let v=view;v.r=r;v.stage=stage;v.ctx=ctx;if(stage==='move'&&v.lastStage!=='move')v.cameraMode='follow';if(stage==='finished')v.cameraMode='summit';v.lastStage=stage;fallbackUpdate(v);
 const get=id=>root.querySelector('#'+id);get('diRound').textContent=stage==='finished'?'🏆 VETTA CONQUISTATA':'ROUND '+r.round;get('diZone').textContent=stage==='finished'?ZONES[4]:zone(s.positions[id]||0);get('diHot').classList.toggle('hidden',!hot);get('diSubtitle').textContent=stage==='intro'?'Una sola vetta. Nessuna partita è mai decisa.':stage==='results'?'La classifica assegna i dadi bonus.':stage==='finished'?'Il santuario ha scelto il campione!':'120 caselle · '+(r.turn+1)+'/'+s.order.length+' turni';
 const mine=id===ctx.uid&&!q.cpu,now=ctx.now(),last=s.last,trial=s.pending?.type,ready=now>=r.nextAt;
 const button=(type,label)=>'<button class="primary" data-action="'+type+'" '+(!mine||!ready?'disabled':'')+'>'+label+'</button>';
 let html='';
 if(stage==='intro')html='<span class="eyebrow">BENVENUTI A BORDO</span><h2>La grande spedizione</h2><p>Vinci i minigiochi per ricevere dadi bonus. Somma i dadi, supera le prove e raggiungi il santuario. Un 5 o 6 apre il traguardo!</p><p>Un doppio concede un dado extra; se esce ancora lo stesso numero, la serie continua.</p>';
 else if(stage==='results')html='<span class="eyebrow">PREMI DEL MINIGIOCO</span><h2>'+escape(ctx.miniName)+'</h2><p>Si parte dal primo classificato. Il dado normale da 6 è garantito a tutti.</p>';
 else if(stage==='finished')html='<span class="eyebrow">CAMPIONE DELL’ISOLA</span><h2>🏆 '+escape(r.players[s.winner].name)+'</h2>'+ctx.avatar(r.players[s.winner])+'<p class="di-final">La vetta è tua!</p><button class="primary" data-action="home">Torna al menu</button>';
 else{html='<span class="eyebrow">'+(mine?'È IL TUO TURNO':'TURNO DI')+'</span><div class="di-row">'+ctx.avatar(q)+'<div><h2>'+escape(q.name)+'</h2><small>Casella '+s.positions[id]+' / 120 · '+(s.bonus[id]?'d6 + d'+s.bonus[id]:'d6')+'</small></div></div>';
 if(r.phase==='roll')html+='<p>Pronto a lanciare i dadi?</p>'+button('islandRoll','🎲 Lancia i dadi');
 else {if(last?.dice){let d=last.dice;html+='<div class="di-dice"><div class="di-die">'+d.a+'<small>D6</small></div>'+(d.b?'<div class="di-die bonus">'+d.b+'<small>D'+d.faces+'</small></div>':'')+d.extras.map(x=>'<div class="di-die">'+x+'<small>EXTRA</small></div>').join('')+'</div>'}
 if(last?.trial)html+='<div class="di-dice"><div class="di-die">'+last.trial+'</div></div>';html+='<p>'+escape(last?.msg||'')+'</p>';
 if(trial==='gate'||trial==='summit'){let g=GATES[s.pending.at];html+='<h3>'+(trial==='summit'?'🔱 Ultimo lancio':escape(g.name))+'</h3><p>Serve '+(trial==='summit'?'5 o 6':g.need+' o più')+' sul d6.</p>'+button('islandTrial','🎲 Affronta la prova')}
 }}
 get('diControl').innerHTML=html;get('diRanks').innerHTML='<span class="eyebrow">CLASSIFICA GENERALE</span>'+islandRanking(r).map((id,i)=>'<div class="di-row" style="--ink:'+ctx.color(id)+'">'+ctx.avatar(r.players[id])+'<div><strong>'+(i+1)+'° '+escape(r.players[id].name)+'</strong><small>'+s.positions[id]+'/120 · '+s.wins[id]+' vittorie</small><div class="di-meter"><i style="width:'+s.positions[id]/1.2+'%"></i></div></div></div>').join('');
 get('diRecap').innerHTML=stage==='finished'?'<div class="di-recap">'+islandRanking(r).map((id,i)=>'<div class="di-prize" style="border-color:'+ctx.color(id)+'">'+ctx.avatar(r.players[id])+'<strong>'+(i===0?'🏆':i===1?'🥈':i===2?'🥉':i+1+'°')+' '+escape(r.players[id].name)+'</strong><p>'+s.positions[id]+'/120 · '+s.wins[id]+' minigiochi vinti</p></div>').join('')+'</div>':stage==='results'?'<div class="di-recap">'+r.mini.results.map((row,i)=>'<div class="di-prize">'+ctx.avatar(r.players[row.id])+'<strong>'+(i+1)+'° '+escape(r.players[row.id].name)+'</strong><p>'+(ISLAND_BONUS[i]?'🎲 D'+ISLAND_BONUS[i]:'Nessun bonus')+'</p></div>').join('')+'</div>':'';
}
export function islandTick(now){if(!view||view.stage!=='move')return;let r=view.r;if(now>=r.nextAt){for(let b of view.world.parentElement.querySelectorAll('[data-action="islandRoll"],[data-action="islandTrial"]'))b.disabled=active(r)!==view.ctx.uid||r.players[active(r)].cpu}}
