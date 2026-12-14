// Star Party — Tabellone 3D della modalità Party (solo grafica).
// Un canvas WebGL disegna mappa, sentieri, caselle, negozi e stelle dietro al tabellone HTML.
// Le regole, le pedine e i pannelli restano quelli di index.html: la camera ortografica inclinata
// segue esattamente la trasformazione CSS di #cityWorld, così ogni elemento HTML resta allineato.
import {detailTerrain,cobblePath,foliage,lavaRock,islandWind,puffTexture} from './island-terrain.js';
import {createIslandPost} from './island-post.js';
import {THEMES} from './party-board-themes.js';
import {REAL} from './party-board-real.js';

const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {MAP_W,MAP_H,UNIT,ELEV,SIN,COS,at,ground} from './party-board-geo.js';
export {MAP_W,MAP_H,UNIT,ELEV,SIN,COS,at,ground};
const TILE_COLORS={geyser:'#2da9c0',crystalMine:'#37c6a1',obsidianCurse:'#7a49b3',magma:'#d9542a',schiappa:'#a23b52',marikaPortal:'#b07ae8',start:'#f7e7a0',blue:'#3c9cdd',red:'#e2585c',bonus:'#4fbf8c',event:'#f2b84b',bank:'#62c7b0',portal:'#9a85dd',fork:'#2b9a96',fountain:'#5ec4e0',gift:'#ef8aa5',toll:'#dd8b7b',tornado:'#9384d6',swap:'#6fb9dc',shop:'#f6a957',taxi:'#efc94c',balloon:'#d58ad0',limo:'#8f80d4',unlucky:'#8d3f72',lucky:'#56be7a',tide:'#4fc3db',shell:'#ffb98f',crab:'#e47a68',fairyMushroom:'#d48db6',mist:'#a79bd0',root:'#8eae62',forestPortal:'#8a66d0',vine:'#56c07f',businessWheel:'#d6aa4c',jackpot:'#b04bb8',boardDuel:'#ea7e55',clone:'#3fd6b5',stellarGift:'#ffd36a',stellarGate:'#c58bff'};
const SPECIAL=new Set(['start','shop','fork','geyser','crystalMine','obsidianCurse','magma','schiappa','marikaPortal','tide','shell','crab','fairyMushroom','mist','root','forestPortal','vine','businessWheel','jackpot','lucky','unlucky','boardDuel','clone','stellarGift','stellarGate','balloon','limo','taxi','tornado','portal','fountain']);
const TYPES=new Set(Object.keys(TILE_COLORS));
const mobileView=()=>matchMedia('(pointer:coarse)').matches||innerWidth<820;

let threeP=null,view=null,cache=null;


export function board3dMount(viewport,map){
 if(!viewport||!map||!window.WebGLRenderingContext)return;
 if(view&&view.viewport===viewport)return;
 if(view)detach();
 let token={};board3dMount.token=token;
 threeP=threeP||import(THREE_URL).catch(e=>{threeP=null;throw e});
 threeP.then(T=>{if(board3dMount.token!==token||!viewport.isConnected)return;try{attach(T,viewport,map)}catch(e){console.warn('Tabellone 3D:',e);viewport.classList.remove('board3d');detach()}}).catch(e=>console.warn('Tabellone 3D non disponibile:',e));
}
export function board3dDispose(){detach();if(cache){disposeScene(cache.scene);cache=null}}

function detach(){if(!view)return;let v=view;view=null;v.unbind?.();cancelAnimationFrame(v.raf);v.resize?.disconnect();v.post?.dispose();v.renderer?.dispose();v.renderer?.forceContextLoss?.();v.canvas?.remove();v.viewport.classList.remove('board3d','board3d-'+v.mapId);v.viewport.closest('.play-grid')?.classList.remove('b3d-layout')}
function disposeScene(scene){let set=new Set();scene.traverse(o=>{if(o.geometry)set.add(o.geometry);for(let m of [].concat(o.material||[])){set.add(m);for(let k of ['map','emissiveMap','alphaMap'])if(m[k])set.add(m[k]);if(m.uniforms)for(let u of Object.values(m.uniforms))if(u?.value?.isTexture)set.add(u.value)}});set.forEach(x=>x.dispose?.())}

function attach(T,viewport,map){
 let world=viewport.querySelector('#cityWorld');if(!world)return;
 let mobile=mobileView();injectCSS();
 if(!cache||cache.mapId!==map.id){if(cache)disposeScene(cache.scene);cache=buildScene(T,map,mobile)}
 let c=cache;
 let canvas=document.createElement('canvas');canvas.className='board3d-canvas';canvas.setAttribute('aria-hidden','true');
 let renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1.5:1.75));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(c.theme.clear);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 let post=createIslandPost(T,renderer,{mobile});post.set(Object.assign({strength:.38,vignette:.18,sat:1.06,warm:0},c.theme.post||{}));
 viewport.prepend(canvas);viewport.classList.add('board3d','board3d-'+map.id);viewport.closest('.play-grid')?.classList.add('b3d-layout');for(let el of [viewport.parentElement.querySelector('.board-controls>div:first-child'),viewport.parentElement.querySelector('.camera-controls'),viewport.parentElement.querySelector('#cityPositions')])if(el&&el.parentElement!==viewport){el.classList.add('b3d-hud');if(!el.matches('.camera-controls,#cityPositions'))el.classList.add('b3d-title');viewport.append(el)}
 let tiles=c.tiles.map((t,i)=>({...t,el:world.querySelector('#tile-'+i)}));
 let v=view=window.__b3dv={T,viewport,world,canvas,renderer,post,mapId:map.id,c,tiles,raf:0,last:0,w:0,h:0,mobile,starKey:'',userYaw:0,userZoom:1,dragAt:0,chaseK:0,heightAt:p=>c.heightAt?c.heightAt(p):0};
 bindControls(v);
 let size=()=>{let w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h||(w===v.w&&h===v.h))return;v.w=w;v.h=h;renderer.setSize(w,h,false);post.setSize(w,h)};
 size();v.resize=new ResizeObserver(size);v.resize.observe(viewport);
 for(let t of tiles)syncTile(v,t,true);
 const loop=now=>{if(view!==v)return;if(!viewport.isConnected){detach();return}v.raf=requestAnimationFrame(loop);
  if(document.hidden)return;let budget=v.mobile?31:15;if(now-v.last<budget)return;let dt=Math.min(.1,(now-(v.last||now))/1000);v.last=now;
  try{frame(v,now/1000,dt)}catch(e){console.warn('Tabellone 3D:',e);detach()}};
 v.raf=requestAnimationFrame(loop);
}

// Il gioco calcola ancora la sua inquadratura 2D (Segui / Panoramica / Stella) e la scrive in #cityWorld.
// Qui la si traduce in una telecamera in prospettiva: centro inquadrato = punto guardato, zoom = distanza.
function cameraTarget(v){
 let m=(v.world.style.transform||'').match(/translate\(\s*([-\d.e]+)px\s*,\s*([-\d.e]+)px\s*\)\s*scale\(\s*([-\d.e]+)\s*\)/);
 let s=m?+m[3]:.4,tx=m?+m[1]:(v.w-MAP_W*.4)/2,ty=m?+m[2]:(v.h-MAP_H*.4)/2;
 let f=(v.world.dataset.focus||'').split(','),fx=parseFloat(f[0]),fy=parseFloat(f[1]);
 if(f[2]!=='overview'&&Number.isFinite(fx)&&Number.isFinite(fy))return {x:fx*MAP_W/100,y:fy*MAP_H/100,s};
 return {x:(v.w/2-tx)/s,y:(v.h/2-ty)/s,s};
}
function lerpAngle(a,b,k){let d=((b-a+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;return a+d*k}
function updateCamera(v,dt,time){
 let c=v.c,th=c.theme,cam=c.camera,t=cameraTarget(v),aspect=v.w/v.h,tanV=Math.tan(cam.fov*Math.PI/360),T=v.T;
 let f=(v.world.dataset.focus||'').split(','),mode=f[2]||'overview',intro=!!v.world.dataset.intro,dice=v.world.dataset.intro==='dice'&&!!c.zone;
 let W=v.w/t.s/UNIT,Hh=v.h/t.s/UNIT,D=Math.min(W/2/(tanV*aspect),Hh/2/tanV)*(v.mobile?.95:.9);D=Math.max(24,Math.min(320,D));
 let chase=!!th.chase&&mode==='follow'&&!dice;if(performance.now()-v.dragAt>3500||v.lastMode!==mode)v.userYaw*=Math.exp(-dt*(v.lastMode!==mode?8:1.2));v.lastMode=mode;
 let P=v.pTmp||(v.pTmp=new T.Vector3()),L=v.lTmp||(v.lTmp=new T.Vector3());
 if(dice){
  let z=c.zone,sway=Math.sin(time*.16)*.22+v.userYaw,dist=z.camDist*v.userZoom*(aspect<.9?1.5:1),pitch=(aspect<.9?30:24)*Math.PI/180;v.tgInit=false;
  L.set(z.center[0],z.top+(aspect<.9?.2:1.2),z.center[2]+(aspect<.9?4.6:1.8));P.set(L.x+Math.sin(sway)*dist*Math.cos(pitch),L.y+dist*Math.sin(pitch),L.z+Math.cos(sway)*dist*Math.cos(pitch));
 }else if(chase){
  {let pe=v.world.querySelector('#pawns>.active-pawn'),isl=v.world.querySelector('#island');if(pe&&isl){let x=0,y=0,e=pe;while(e&&e!==isl){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}if(e===isl&&Math.hypot(x-t.x,y-t.y)<400){t={...t,x,y}}}}
  let g0=ground(t.x,t.y,th.tileH),a=(v.world.dataset.ahead||'').split(',').map(Number),hd=v.yaw;let tg=v.tg||(v.tg=new T.Vector3(...g0));if(!v.wasChase&&!v.tgInit){tg.set(...g0);v.tgInit=true}tg.lerp(L.set(...g0),1-Math.exp(-dt*6));let g=[tg.x,tg.y,tg.z];
  if(Number.isFinite(a[0])&&Number.isFinite(a[1])){let q=ground(a[0]*MAP_W/100,a[1]*MAP_H/100,th.tileH);if(Math.hypot(q[0]-g0[0],q[2]-g0[2])>.8)hd=Math.atan2(q[0]-g0[0],q[2]-g0[2])}
  if(!Number.isFinite(hd))hd=Math.PI;
  v.yaw=Number.isFinite(v.yaw)?lerpAngle(v.yaw,hd,1-Math.exp(-dt*(v.wasChase?2.2:40))):hd;
  let yaw=v.yaw+v.userYaw,dist=(th.chaseDist||30)*v.userZoom*(aspect<.9?1.3:1),pitch=(th.chasePitch||25)*Math.PI/180,dx=Math.sin(yaw),dz=Math.cos(yaw);
  L.set(g[0]+dx*dist*.13,g[1]+1.8,g[2]+dz*dist*.13);P.set(g[0]-dx*dist*Math.cos(pitch),g[1]+dist*Math.sin(pitch),g[2]-dz*dist*Math.cos(pitch));
 }else{
  let e=(33+30*sstep(40,190,D))*Math.PI/180,g=at(t.x,t.y,th.tileH),yaw=0;if(th.chase)e=Math.max(e,(mode==='overview'?(th.overviewElev||68):56)*Math.PI/180);
  if(th.chase&&mode==='overview'&&intro){v.introYaw=(v.introYaw||0)+dt*.07;yaw=Math.sin(v.introYaw)*.5;D*=.82;e*=.85}else v.introYaw=0;
  yaw+=v.userYaw;
  L.set(g[0],g[1],g[2]);P.set(g[0]+Math.sin(yaw)*D*Math.cos(e),g[1]+D*Math.sin(e),g[2]+Math.cos(yaw)*D*Math.cos(e));
 }
 if(chase!==v.wasChase)v.modeAt=performance.now();v.wasChase=chase;let blend=Math.min(1,(performance.now()-(v.modeAt||0))/1400);
 let k=v.camInit?1-Math.exp(-dt*(chase?2.6+blend*9:dice?4.5:2.6)):1;v.camInit=true;
 let cp=v.cp||(v.cp=P.clone()),cl=v.cl||(v.cl=L.clone());cp.lerp(P,k);cl.lerp(L,k);
 if(th.chase){let gh=(v.heightAt?.(cp)??0)+2.2;if(cp.y<gh)cp.y=gh}
 v.chaseK+=((chase?1:0)-v.chaseK)*(1-Math.exp(-dt*3));
 cam.position.copy(cp);cam.lookAt(cl);cam.aspect=aspect;let dd=cp.distanceTo(cl);cam.near=Math.max(.4,dd*.03);cam.far=Math.max(dd*6+400,1400);cam.updateProjectionMatrix();
 if(c.scene.fog){c.scene.fog.near=dd*(th.chase?2.2:1.5);c.scene.fog.far=dd*(th.chase?9:4.2)+(th.chase?160:120)}
 if(c.sky)c.sky.position.copy(cp);
 // ombre nitide: con la visuale ravvicinata la mappa delle ombre copre solo la zona intorno alla pedina
 if(th.chase&&c.sun){let near=chase||dice,span=near?(v.mobile?52:62):125,cx=near?cl.x:0,cz=near?cl.z:0,sh=v.shadowAt||(v.shadowAt={x:1e9,z:1e9,span:0,t:0}),now=performance.now();
  if((Math.hypot(cx-sh.x,cz-sh.z)>span*.18||span!==sh.span)&&now-sh.t>350){sh.x=cx;sh.z=cz;sh.span=span;sh.t=now;let sc=c.sun.shadow.camera;sc.left=-span;sc.right=span;sc.top=span*.8;sc.bottom=-span*.8;sc.updateProjectionMatrix();c.sun.position.set(cx-70,120,cz+60);c.sun.target.position.set(cx,0,cz);c.sun.target.updateMatrixWorld();c.sun.updateMatrixWorld();v.renderer.shadowMap.needsUpdate=true}}
 if(c.occ){c.occ.uCam.value.copy(cp);c.occ.uTgt.value.copy(cl);c.occ.uOccR.value=chase||dice||v.chaseK>.3?(th.occR||7):0}
}
function sstep(a,b,x){let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const ANCHORS='#starMarker,.stellar-extra-star,#bananaMarkers>*,#forkMarkers>*,#taxiLayer>*,#pawns>*,#boardFx>*';
/** Sposta pedine, etichette e veicoli HTML nel punto dello schermo dove cade la loro casella 3D. */
function syncAnchors(v){
 let c=v.c,island=v.world.querySelector('#island'),vec=v.vec||(v.vec=new v.T.Vector3()),h=c.theme.tileH-.05,cam=c.camera,shadows=0;if(!island)return;
 const zone=c.zone,zd=zoneData(v),zs=v.zoneScreen||(v.zoneScreen=new v.T.Vector3());
 const proj=(x,y,hh)=>{vec.set(...at(x,y,hh)).project(cam);return [(vec.x+1)/2*v.w,(1-vec.y)/2*v.h,vec.z]};
 for(let el of v.world.querySelectorAll(ANCHORS)){
  let x=0,y=0,e=el;while(e&&e!==island){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}if(e!==island)continue;
  let [sx,sy,z]=proj(x,y,h),[ex,ey]=proj(x+60,y,h),raw=Math.hypot(ex-sx,ey-sy)/60,kk=c.theme.chase?1+((c.theme.pawnK||.36)-1)*v.chaseK:1,r=Math.max(.16,Math.min(c.theme.chase?1.25:2.2,raw*kk));
  if(zone&&el.parentElement?.id==='pawns'){let slot=zd?zd.index.get(el.dataset.id):undefined,want=slot!=null?1:0;el._zk=(el._zk||0)+(want-(el._zk||0))*(1-Math.exp(-(v.dtNow||.03)*5));if(el._zk<.002)el._zk=0;if(el._zk>0){let w=zone.slot(slot??el._zslot??0,zd?.n||el._zn||1);if(slot!=null){el._zslot=slot;el._zn=zd.n}zs.set(w[0],w[1],w[2]).project(cam);let zx=(zs.x+1)/2*v.w,zy=(1-zs.y)/2*v.h;zs.set(w[0]+1,w[1],w[2]).project(cam);let zr=Math.hypot((zs.x+1)/2*v.w-zx,(1-zs.y)/2*v.h-zy)/UNIT*(v.mobile?.42:.36),e2=el._zk*el._zk*(3-2*el._zk);sx+=(zx-sx)*e2;sy+=(zy-sy)*e2;z+=(zs.z-z)*e2;r+=(Math.max(.2,Math.min(1.5,zr))-r)*e2}}
  el.style.translate=`${(sx-x).toFixed(1)}px ${(sy-y).toFixed(1)}px`;el.style.scale=r.toFixed(3);el.style.visibility=z>1||z<-1?'hidden':'';
  if(el.parentElement?.id==='pawns'){el.style.setProperty('--b3d-inv',Math.max(.5,Math.min(4,(v.mobile?.72:.9)/r)).toFixed(3));el.style.zIndex=String(6+Math.round(sy/v.h*40));let sh=c.shadows[shadows++];if(sh){sh.visible=true;if(el._zk>.5&&zone){let w=zone.slot(el._zslot||0,el._zn||1);sh.position.set(w[0],w[1]+.06,w[2])}else sh.position.set(...at(x,y,h+.06));}}
 }
 for(let i=shadows;i<c.shadows.length;i++)c.shadows[i].visible=false;
}

function frame(v,t,dt){
 let c=v.c;v.dtNow=dt;updateCamera(v,dt,t);if(c.zone)c.zone.update(v,zoneData(v),t,dt);islandWind.value=t;if(c.skyMat)c.skyMat.uniforms.time.value=t;
 for(let f of c.anim)f(t,dt);
 for(let tile of v.tiles)syncTile(v,tile,false,t);
 syncStars(v,t,dt);syncAnchors(v);
 v.post.render(c.scene,c.camera);
}

/** Trascinando in orizzontale si ruota la visuale (come «Ruota» all'Isola); rotellina = zoom. */
function bindControls(v){
 if(!v.c.theme.chase)return;let vp=v.viewport,drag=null;vp.classList.add('b3d-orbit');if(!vp.querySelector('.b3d-hint')){let h=document.createElement('div');h.className='b3d-hint';h.textContent=matchMedia('(pointer:coarse)').matches?'↔ Scorri per ruotare la visuale':'↔ Trascina per ruotare · rotellina per lo zoom';vp.append(h)}
 const ok=e=>e.target===vp||e.target===v.canvas||e.target.id==='cityWorld';
 const down=e=>{if(!ok(e)||e.button>0)return;drag={x:e.clientX,y:e.clientY,id:e.pointerId,yaw:v.userYaw}};
 const move=e=>{if(!drag||e.pointerId!==drag.id)return;let dx=e.clientX-drag.x;if(Math.abs(dx)>4){v.userYaw=drag.yaw-dx*.0065;v.dragAt=performance.now()}};
 const up=e=>{if(drag&&e.pointerId===drag.id)drag=null};
 const wheel=e=>{if(!ok(e))return;e.preventDefault();v.userZoom=Math.max(.55,Math.min(1.9,v.userZoom*Math.exp(e.deltaY*.0012)))};
 const dbl=e=>{if(ok(e)){v.userYaw=0;v.userZoom=1}};
 vp.addEventListener('pointerdown',down);addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up);vp.addEventListener('wheel',wheel,{passive:false});vp.addEventListener('dblclick',dbl);
 v.unbind=()=>{vp.classList.remove('b3d-orbit');vp.removeEventListener('pointerdown',down);removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);vp.removeEventListener('wheel',wheel);vp.removeEventListener('dblclick',dbl)};
}

// ---------- caselle ----------
function tileTypeOf(el,fallback){if(!el)return fallback;for(let k of el.classList)if(TYPES.has(k)&&k!=='shop')return k;return el.classList.contains('shop')?'shop':fallback}
function syncTile(v,tile,force,t=0){
 let el=tile.el,c=v.c,I=c.inst;if(!el)return;let cls=el.className;
 if(force||cls!==tile.cls){tile.cls=cls;let type=tileTypeOf(el,tile.type),icon=el.querySelector('i')?.textContent||'';
  if(force||type!==tile.shown||icon!==tile.icon){tile.shown=type;tile.icon=icon;drawTile(c,tile,type,icon)}
  tile.landed=el.classList.contains('landed');tile.lit=el.classList.contains('fx-tile-lit')||el.classList.contains('fork-destination')}
 let k=tile.pulse=(tile.pulse||0)+((tile.landed?1:0)-(tile.pulse||0))*.18;if(k<.002)k=tile.pulse=0;
 let glow=tile.lit?.55+.35*Math.sin(t*6):0,special=tile.special?1:0;
 let ring=tile.ringBase+k*1.6+glow,halo=Math.min(.95,special*.42+k*.7+glow*.6)*(.85+.15*Math.sin(t*3+tile.i)),hs=1+k*.25+special*.05*Math.sin(t*2.4+tile.i);
 let key=(k*100|0)+'|'+(ring*50|0)+'|'+(halo*40|0)+'|'+(hs*60|0);if(!force&&key===tile.key)return;tile.key=key;
 const T=v.T,m=I.m,q=I.q,sc=I.sc,col=I.col;
 let p=tile.pos,r=tile.r,y=p[1]+.05-k*.1;
 m.compose(I.v.set(p[0],y-.4,p[2]),q,sc.set(r,1,r));I.side.setMatrixAt(tile.i,m);
 m.compose(I.v.set(p[0],y,p[2]),q,sc.set(r,1,r));I.cap.setMatrixAt(tile.i,m);m.compose(I.v.set(p[0],y+.02,p[2]),q,sc.set(r,.35,r));I.ring.setMatrixAt(tile.i,m);
 m.compose(I.v.set(p[0],p[1]+.03,p[2]),q,sc.set(r*hs,1,r*hs));I.halo.setMatrixAt(tile.i,m);
 I.ring.setColorAt(tile.i,col.copy(tile.ringCol).multiplyScalar(.6+ring));I.halo.setColorAt(tile.i,col.copy(tile.col).multiplyScalar(halo));
 for(let x of [I.side,I.cap,I.ring,I.halo])x.instanceMatrix.needsUpdate=true;I.ring.instanceColor.needsUpdate=I.halo.instanceColor.needsUpdate=true;
}
function drawTile(c,tile,type,icon){
 let ctx=c.atlas.ctx,S=c.atlas.cell,col=tile.i%c.atlas.cols,row=Math.floor(tile.i/c.atlas.cols),x0=col*S,y0=row*S,cx=x0+S/2,cy=y0+S/2,color=TILE_COLORS[type]||'#5e9fbe';
 ctx.clearRect(x0,y0,S,S);
 let g=ctx.createRadialGradient(cx-S*.18,cy-S*.22,S*.04,cx,cy,S*.5);g.addColorStop(0,'#ffffff');g.addColorStop(.28,shade(color,.12));g.addColorStop(.8,color);g.addColorStop(1,shade(color,-.22));
 ctx.fillStyle=g;ctx.fillRect(x0,y0,S,S);
 ctx.lineWidth=S*.05;ctx.strokeStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.arc(cx,cy,S*.41,0,Math.PI*2);ctx.stroke();
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 let emoji=/\p{Extended_Pictographic}/u.test(icon);
 ctx.font=`900 ${S*(emoji?.5:.58)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`;
 ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowOffsetY=S*.02;ctx.shadowBlur=S*.03;ctx.fillStyle='#fff';ctx.fillText(icon||'•',cx,cy-S*.03);ctx.restore();
 ctx.save();ctx.font=`900 ${S*.2}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';let n=String(tile.i+1),bx=cx+S*.27,by=cy+S*.29;
 ctx.fillStyle='rgba(20,24,48,.82)';ctx.beginPath();ctx.arc(bx,by,S*.16,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(n,bx,by+S*.005);ctx.restore();
 c.atlas.tex.needsUpdate=true;
 let sp=SPECIAL.has(type);tile.ringBase=sp?.55:.12;tile.special=sp&&type!=='start';tile.col.set(color);tile.ringCol.set(shade(color,.3));
 c.inst.side.setColorAt(tile.i,c.inst.col.set(shade(color,-.2)));c.inst.side.instanceColor.needsUpdate=true;tile.key='';
}
function shade(hex,k){let n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,f=x=>Math.round(k>0?x+(255-x)*k:x*(1+k));return '#'+[f(r),f(g),f(b)].map(x=>Math.max(0,Math.min(255,x)).toString(16).padStart(2,'0')).join('')}

// ---------- zona di partenza (lancio del D12 per l'ordine di turno) ----------
function zoneData(v){let raw=v.world.dataset.d12||'';if(raw===v.zdRaw)return v.zd;v.zdRaw=raw;if(!raw)return v.zd=null;let list=raw.split(';').map(s=>{let [id,st,val,rank,me,col]=s.split('|');return {id,st,val:+val,rank:+rank,me:me==='1',col:col||'#ffffff'}});return v.zd={list,n:list.length,index:new Map(list.map((e,i)=>[e.id,i]))}}
function buildStartZone(o,map){
 const {T,scene,c,theme,coords}=o;let si=Number.isInteger(map.start)?map.start:Math.max(0,map.tiles.indexOf('start')),S=coords[si];if(!S)return;
 const R=52,wet=(x,y)=>theme.water&&!theme.water.lava&&o.heightAt(x,y)<theme.water.level+.4;
 let best=null;for(let d0 of [80,100,125,150])for(let k=0;k<32;k++){let a=k/32*Math.PI*2,x=S[0]+Math.cos(a)*d0,y=S[1]+Math.sin(a)*d0*.85;if(x<R+20||x>MAP_W-R-20||y<R+20||y>MAP_H-R-10)continue;
  let tn=o.tileNear(x,y),pd=o.dist(x,y),bad=0;for(let j=0;j<10;j++){let b=j/10*Math.PI*2,qx=x+Math.cos(b)*R,qy=y+Math.sin(b)*R;if(wet(qx,qy))bad++;if(o.dist(qx,qy)<14)bad+=2;if(o.tileNear(qx,qy)<30)bad+=3}
  let score=Math.min(tn,R+60)+Math.min(pd,R+30)*.7-d0*.35-bad*40-(wet(x,y)?300:0);if(!best||score>best.s)best={s:score,x,y}}
 if(!best)return;let {x:cx,y:cy}=best,hs=[];for(let j=0;j<16;j++){let b=j/16*Math.PI*2;for(let rr of [0,.5,1])hs.push(o.heightAt(cx+Math.cos(b)*R*rr,cy+Math.sin(b)*R*rr*SIN))}
 let top=Math.max(theme.tileH-.05,Math.max(...hs)+.25),low=Math.min(...hs),Rw=R/UNIT,ctr=ground(cx,cy,top);
 for(let j=0;j<12;j++){let b=j/12*Math.PI*2;o.tileNearPts.push([cx+Math.cos(b)*R*.75,cy+Math.sin(b)*R*.75*SIN])}o.tileNearPts.push([cx,cy]);
 const g=new T.Group();g.position.set(ctr[0],0,ctr[2]);scene.add(g);
 const M=(col,op)=>o.mat(col,Object.assign({noOcc:true},op||{}));
 // basamento in pietra che entra nel terreno
 let base=new T.Mesh(new T.CylinderGeometry(Rw+.55,Rw+.9,top-low+3,48),M(theme.zoneStone||'#c9bda7',{rough:.9}));base.position.y=top-(top-low+3)/2-.12;base.castShadow=base.receiveShadow=true;g.add(base);
 let rim=new T.Mesh(new T.TorusGeometry(Rw+.42,.3,8,64),M(theme.zoneRim||'#f3e3b8',{rough:.6}));rim.rotation.x=-Math.PI/2;rim.position.y=top-.02;rim.receiveShadow=true;g.add(rim);
 // pavimento a raggi con la stella al centro
 let cv=document.createElement('canvas');cv.width=cv.height=512;let x2=cv.getContext('2d'),cols=theme.zoneRays||['#ffd36a','#ff8fc4','#7fd4ff','#a7e88a','#c7a0ff','#ffb067'];
 for(let k=0;k<24;k++){x2.fillStyle=cols[k%cols.length];x2.beginPath();x2.moveTo(256,256);x2.arc(256,256,256,k/24*Math.PI*2,(k+1)/24*Math.PI*2);x2.closePath();x2.fill()}
 let gr=x2.createRadialGradient(256,256,40,256,256,256);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(.6,'rgba(255,255,255,.08)');gr.addColorStop(.92,'rgba(0,0,0,.0)');gr.addColorStop(1,'rgba(0,0,0,.25)');x2.fillStyle=gr;x2.fillRect(0,0,512,512);
 x2.fillStyle='#fff8e2';x2.beginPath();x2.arc(256,256,92,0,Math.PI*2);x2.fill();x2.lineWidth=10;x2.strokeStyle='#e9b949';x2.stroke();
 x2.fillStyle='#ffc93a';x2.beginPath();for(let k=0;k<10;k++){let a=-Math.PI/2+k*Math.PI/5,r2=k%2?30:72;x2.lineTo(256+Math.cos(a)*r2,256+Math.sin(a)*r2)}x2.closePath();x2.fill();x2.lineWidth=6;x2.strokeStyle='#c88a12';x2.stroke();
 x2.lineWidth=7;x2.strokeStyle='rgba(255,255,255,.9)';x2.setLineDash([14,12]);x2.beginPath();x2.arc(256,256,200,0,Math.PI*2);x2.stroke();
 let ft=new T.CanvasTexture(cv);ft.colorSpace=T.SRGBColorSpace;ft.anisotropy=4;let fg=new T.CircleGeometry(Rw+.2,64);fg.rotateX(-Math.PI/2);let floor=new T.Mesh(fg,new T.MeshStandardMaterial({map:ft,roughness:.55}));floor.position.y=top;floor.receiveShadow=true;g.add(floor);
 // vialetto verso la casella del via
 {let pts=[];for(let k=0;k<=12;k++){let t=k/12;pts.push([cx+(S[0]-cx)*t,cy+(S[1]-cy)*t])}let h=Math.min(top,theme.tileH-.2);let rb=new T.Mesh(o.ribbon(pts,22,h-.02),M(theme.path?.edge||'#9b8a6c'));rb.receiveShadow=true;scene.add(rb);let rt=new T.Mesh(o.ribbon(pts,16,h),M(theme.path?.main||'#e9dcc0'));rt.receiveShadow=true;scene.add(rt)}
 // arco «PARTENZA» sul lato lontano
 {let ag=new T.Group();ag.position.set(0,top,-Rw+.2);g.add(ag);let pc=theme.zoneArch||'#ffffff',hw=Rw*.92;
  for(let sx of [-1,1]){let p=new T.Mesh(new T.CylinderGeometry(.32,.4,6.2,12),M(pc,{rough:.4}));p.position.set(sx*hw,3.1,0);p.castShadow=true;ag.add(p);let b=new T.Mesh(new T.SphereGeometry(.55,14,10),M('#ffd34d',{em:'#ffb300',ei:.6,rough:.3}));b.position.set(sx*hw,6.45,0);ag.add(b)}
  let arc=new T.Mesh(new T.TorusGeometry(hw,.28,10,40,Math.PI),M('#ff5f8f',{rough:.45}));arc.position.y=6.2;arc.scale.y=.32;arc.castShadow=true;ag.add(arc);
  let sv=document.createElement('canvas');sv.width=512;sv.height=128;let sx=sv.getContext('2d');let sg=sx.createLinearGradient(0,0,0,128);sg.addColorStop(0,'#4b2d8f');sg.addColorStop(1,'#2a1d63');sx.fillStyle=sg;sx.beginPath();sx.roundRect(6,6,500,116,40);sx.fill();sx.lineWidth=8;sx.strokeStyle='#ffd97a';sx.stroke();sx.fillStyle='#fff3c2';sx.font='900 62px system-ui,sans-serif';sx.textAlign='center';sx.textBaseline='middle';sx.fillText('★ PARTENZA ★',256,68);
  let st=new T.CanvasTexture(sv);st.colorSpace=T.SRGBColorSpace;let sign=new T.Mesh(new T.PlaneGeometry(hw*1.5,hw*1.5/4),new T.MeshStandardMaterial({map:st,emissive:'#ffffff',emissiveMap:st,emissiveIntensity:.35,transparent:true,side:T.DoubleSide}));sign.position.set(0,6.6,.1);ag.add(sign);c.zoneSign=sign}
 // bandierine e lucine sul bordo
 let flags=[];for(let k=0;k<14;k++){let a=k/14*Math.PI*2;if(Math.sin(a)<-.55)continue;let px=Math.cos(a)*(Rw+.45),pz=Math.sin(a)*(Rw+.45);o.batch.add('ball','#fff4c4',[ctr[0]+px,top+.25,ctr[2]+pz],[.2,.2,.2],0,{em:'#ffd77a',ei:2,noOcc:true})
  if(k%2===0){let pole=new T.Mesh(new T.CylinderGeometry(.07,.09,3.2,6),M('#f6f1e4'));pole.position.set(px,top+1.6,pz);g.add(pole);let fl=new T.Mesh(new T.PlaneGeometry(1.1,.7),new T.MeshStandardMaterial({color:cols[k/2%cols.length],side:T.DoubleSide,roughness:.7}));fl.geometry.translate(.55,0,0);fl.position.set(px,top+2.85,pz);g.add(fl);flags.push(fl)}}
 o.anim.push(t=>{flags.forEach((f,i)=>{f.rotation.y=Math.sin(t*2.4+i)*.5;f.scale.x=.85+.15*Math.sin(t*3.1+i*2)})});
 // dadi a 12 facce sopra le pedine
 const numTex=new Map(),numTx=(val,rank,me)=>{let key=val+'|'+rank+'|'+(me?1:0);if(numTex.has(key))return numTex.get(key);let cv2=document.createElement('canvas');cv2.width=256;cv2.height=160;let q=cv2.getContext('2d');q.translate(128,80);
  q.fillStyle=rank===1?'#ffcf3d':'#ffffff';q.strokeStyle=rank===1?'#9a5b00':'#3b2b75';q.lineWidth=9;q.beginPath();for(let k=0;k<5;k++){let a=-Math.PI/2+k*Math.PI*2/5;q.lineTo(Math.cos(a)*62,Math.sin(a)*62+6)}q.closePath();q.fill();q.stroke();
  q.fillStyle=rank===1?'#5a3300':'#2a1d63';q.font='1000 64px system-ui,sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText(String(val),0,14);
  if(rank){q.fillStyle=rank===1?'#ff5f8f':'#5b49c9';q.beginPath();q.roundRect(40,-74,82,52,22);q.fill();q.fillStyle='#fff';q.font='900 36px system-ui,sans-serif';q.fillText(rank+'°',81,-46)}
  let tx=new T.CanvasTexture(cv2);tx.colorSpace=T.SRGBColorSpace;numTex.set(key,tx);return tx};
 const dGeo=new T.DodecahedronGeometry(.95,0),dice=[];
 for(let i=0;i<8;i++){let d=new T.Group();d.visible=false;scene.add(d);let m=new T.Mesh(dGeo,new T.MeshStandardMaterial({color:'#ffffff',roughness:.3,metalness:.05,emissive:'#000000',flatShading:true}));m.castShadow=true;d.add(m);
  let edges=new T.LineSegments(new T.EdgesGeometry(dGeo),new T.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.9,toneMapped:false}));m.add(edges);
  let sp=new T.Sprite(new T.SpriteMaterial({transparent:true,depthTest:false,toneMapped:false}));sp.scale.set(2.6,1.62,1);sp.position.y=1.9;sp.visible=false;sp.renderOrder=5;d.add(sp);
  let ring=new T.Mesh(new T.RingGeometry(1.35,1.75,40),new T.MeshBasicMaterial({color:'#ffe27a',transparent:true,opacity:0,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));ring.rotation.x=-Math.PI/2;scene.add(ring);
  dice.push({g:d,m,sp,ring,st:'',k:0,spin:new T.Vector3(1.7+i*.3,2.3,1.1+i*.2),land:0,key:''})}
 const slot=(i,n)=>{let per=n<=4?n:Math.ceil(n/2),row=Math.floor(i/per),inRow=row?n-per:per,col=i-row*per,gap=Math.min(2.6,(Rw*1.7)/Math.max(1,inRow-1||1)),x=(col-(inRow-1)/2)*gap,z=n<=4?.6:row?1.9:-.6;if(inRow===1)x=0;return [ctr[0]+x,top,ctr[2]+z]};
 const col=new T.Color();
 c.zone={center:ctr,top,R:Rw,camDist:Math.max(24,Rw*4.8),slot,
  update(v,zd,t,dt){let n=zd?.n||0;dice.forEach((d,i)=>{let e=zd?.list[i];d.g.visible=!!e;d.ring.visible=!!e;if(!e)return;let w=slot(i,n),hh=v.mobile?4.4:4.1;d.g.position.set(w[0],w[1]+hh+(e.st==='w'?Math.sin(t*2.2+i)*.25:e.st==='s'?Math.abs(Math.sin(t*9))*.9+.4:0),w[2]);
   d.m.material.color.set(e.col).lerp(col.set('#ffffff'),e.st==='w'?.55:.3);col.set(e.me&&e.st==='w'?'#ffb52e':'#000000');d.m.material.emissive.copy(col);d.m.material.emissiveIntensity=e.me&&e.st==='w'?.35+.3*Math.sin(t*6):0;
   if(e.st==='w'){d.m.rotation.x+=dt*.6;d.m.rotation.y+=dt*.9;d.g.scale.setScalar(e.me?1+.08*Math.sin(t*6):1)}else if(e.st==='s'){d.m.rotation.x+=dt*d.spin.x*5;d.m.rotation.y+=dt*d.spin.y*5;d.m.rotation.z+=dt*d.spin.z*4;d.g.scale.setScalar(1.1)}else{d.m.rotation.x+=(0.55-d.m.rotation.x%(Math.PI*2))*Math.min(1,dt*8)*.0;d.g.scale.setScalar(1)}
   let key=e.st==='v'?e.val+'|'+e.rank:'';if(key!==d.key){d.key=key;d.land=t;if(key){d.sp.material.map=numTx(e.val,e.rank,e.me);d.sp.material.needsUpdate=true}d.sp.visible=!!key}
   if(d.sp.visible){let a=Math.min(1,(t-d.land)*4),s=a<1?.4+.75*Math.sin(a*Math.PI*.5)+.25*Math.sin(a*Math.PI):1;d.sp.scale.set(2.6*s,1.62*s,1);d.m.visible=true}
   d.ring.position.set(w[0],w[1]+.04,w[2]);d.ring.material.color.set(e.rank===1?'#ffd34d':e.me?'#ffb52e':'#ffffff');d.ring.material.opacity=e.rank===1?.75+.2*Math.sin(t*5):e.me&&e.st==='w'?.45+.35*Math.sin(t*6):e.st==='v'?.25:.12;let rs=e.rank===1?1.15+.08*Math.sin(t*5):1;d.ring.scale.setScalar(rs)})}};
}

// ---------- stelle ----------
function syncStars(v,t,dt){
 let c=v.c,list=[],m=v.world.querySelector('#starMarker');
 const read=el=>{let x=parseFloat(el.style.getPropertyValue('--x')),y=parseFloat(el.style.getPropertyValue('--y'));return Number.isFinite(x)&&Number.isFinite(y)?[x*MAP_W/100,y*MAP_H/100]:null};
 if(m&&getComputedStyle(m).display!=='none'){let p=read(m);if(p)list.push(p)}
 for(let el of v.world.querySelectorAll('.stellar-extra-star')){let p=read(el);if(p)list.push(p)}
 c.stars.forEach((s,i)=>{let p=list[i];s.group.visible=!!p;if(!p)return;let target=at(p[0],p[1],c.theme.tileH-.1);
  if(!s.placed){s.group.position.set(...target);s.placed=true}else{let k=1-Math.exp(-dt*9);s.group.position.x+=(target[0]-s.group.position.x)*k;s.group.position.y+=(target[1]-s.group.position.y)*k;s.group.position.z+=(target[2]-s.group.position.z)*k}
  s.jewel.rotation.y=t*1.6+i;s.jewel.position.y=8.6+Math.sin(t*2.2+i)*.55;s.beam.material.opacity=.16+.04*Math.sin(t*1.5+i);s.ring.rotation.z=-t*.8;s.sparkle.rotation.y=-t*.5;s.sparkle.material.opacity=.75+.25*Math.sin(t*4+i)});
}

// ---------- costruzione della scena ----------
function buildScene(T,map,mobile){
 const theme=REAL[map.id]||THEMES[map.id]||THEMES.city,scene=new T.Scene();
 const mats=new Map();
 const occ=theme.chase?{uCam:{value:new T.Vector3()},uTgt:{value:new T.Vector3()},uOccR:{value:0}}:null;
 const mat=(color,o={})=>{let key=(o.key||'')+(o.noOcc?'n':'')+color+'|'+(o.em||'')+'|'+(o.ei||0)+'|'+(o.rough??.82)+'|'+(o.flat?1:0)+'|'+(o.metal||0)+'|'+(o.opacity??1);if(!mats.has(key)){let m=new T.MeshStandardMaterial({color,roughness:o.rough??.82,metalness:o.metal||0,flatShading:!!o.flat,emissive:o.em||'#000000',emissiveIntensity:o.ei||0});if(o.opacity!=null&&o.opacity<1){m.transparent=true;m.opacity=o.opacity;m.depthWrite=false}if(occ&&!o.noOcc)occlude(m,occ);mats.set(key,m)}return mats.get(key)};
 const c={T,scene,theme,mat,anim:[],stars:[],tiles:[],mapId:map.id,mobile,occ};
  // luci
 let hemi=new T.HemisphereLight(theme.sky||'#e7f6ff',theme.groundLight||'#5b6f62',theme.hemi??1.15);scene.add(hemi);
 let sun=new T.DirectionalLight(theme.sun||'#fff0d2',theme.sunI??3.6);sun.position.set(-70,120,60);sun.target.position.set(0,0,0);scene.add(sun,sun.target);
 c.sun=sun;sun.castShadow=true;let sc=sun.shadow.camera;sc.left=-125;sc.right=125;sc.top=95;sc.bottom=-95;sc.near=1;sc.far=420;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.6;
 let rim=new T.DirectionalLight(theme.rim||'#b9d6ff',theme.rimI??.6);rim.position.set(60,40,-90);scene.add(rim);
 // camera ortografica inclinata: x = orizzontale, y schermo = h*cos − z*sin
 let camera=new T.PerspectiveCamera(40,1.6,.5,1500);camera.position.set(0,120,90);camera.lookAt(0,0,0);c.camera=camera;
 let fogCol=theme.fog||theme.clear;scene.fog=new T.Fog(fogCol,200,600);
 {let cv=document.createElement('canvas');cv.width=4;cv.height=256;let g=cv.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,theme.skyTop||shade(fogCol,-.25));gr.addColorStop(.55,fogCol);gr.addColorStop(1,fogCol);g.fillStyle=gr;g.fillRect(0,0,4,256);let bg=new T.CanvasTexture(cv);bg.colorSpace=T.SRGBColorSpace;scene.background=bg}
 c.shadows=[];{let cv=document.createElement('canvas');cv.width=cv.height=64;let g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'rgba(0,0,0,.55)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);let tx=new T.CanvasTexture(cv),geo=new T.PlaneGeometry(4.6,3.2);geo.rotateX(-Math.PI/2);let m=new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false});for(let i=0;i<8;i++){let sh=new T.Mesh(geo,m);sh.visible=false;sh.renderOrder=3;scene.add(sh);c.shadows.push(sh)}}
 // sentieri
 const coords=map.coords.map(([x,y])=>[x*MAP_W/100,y*MAP_H/100]);
 const paths=(map.paths||[]).map((p,k)=>({main:k===0,pts:smoothPath(p.map(i=>coords[i]))}));
 c.paths=paths;
 const dist=distanceField(paths);c.dist=dist;
 const ctx={T,scene,c,theme,map,coords,mat,dist,paths,mobile,at,ground,occ,occlude:m=>occlude(m,occ),ribbon:(pts,w,h,op)=>ribbon(T,pts,w,h,op),stripes:applyStripes,shopSpot:(px,py)=>shopSpot(ctx,px,py),rand:rng(map.id.length*7919+13),batch:makeBatch(T,scene,mat,occ),anim:c.anim,puff:puffTexture(T),detailTerrain,cobblePath,foliage,lavaRock,shade};
 // terreno
 buildTerrain(ctx);c.heightAt=p=>ctx.heightAt(p.x*UNIT+MAP_W/2,p.z*SIN*UNIT+MAP_H/2);
 buildSky(ctx);
 // acqua o lava
 if(theme.water)buildWater(ctx);
 // caselle e sentieri 3D
 buildTiles(ctx,map);
 buildStartZone(ctx,map);
 buildPaths(ctx);
 // decorazioni del tema
 theme.build?.(ctx);
 // negozi
 map.tiles.forEach((t,i)=>{if(t==='shop')buildShop(ctx,coords[i],i)});
 // stelle (una principale + fino a 3 extra)
 for(let i=0;i<4;i++)c.stars.push(buildStar(ctx));
 ctx.batch.flush();
 return c;
}

/** Oggetti tra la telecamera e la pedina diventano trasparenti a puntini (come gli alberi dell'Isola). */
export function occlude(m,occ){
 if(!occ||m.userData.occ)return m;m.userData.occ=true;let prev=m.onBeforeCompile,key=m.customProgramCacheKey;
 m.onBeforeCompile=function(sh,r){if(prev&&prev!==occludeNoop)prev.call(this,sh,r);Object.assign(sh.uniforms,occ);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vOccW;').replace('#include <project_vertex>',`#include <project_vertex>
  {vec4 ow=vec4(transformed,1.);
  #ifdef USE_INSTANCING
  ow=instanceMatrix*ow;
  #endif
  vOccW=(modelMatrix*ow).xyz;}`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vOccW;uniform vec3 uCam,uTgt;uniform float uOccR;').replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  if(uOccR>0.){vec3 ab=uTgt-uCam;float t=clamp(dot(vOccW-uCam,ab)/max(dot(ab,ab),1e-4),0.,1.);float d=length(vOccW-uCam-ab*t);float k=(1.-smoothstep(uOccR*.9,uOccR,d))*(1.-smoothstep(.8,.9,t))*step(uTgt.y-1.,vOccW.y);float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(k>dither*.98+.01)discard;}`)};
 let base=key?key.call(m):'';m.customProgramCacheKey=()=>base+'|occ';m.needsUpdate=true;return m;
}
function occludeNoop(){}
/** Cupola del cielo: sfumatura orizzonte→zenit, sole e, di notte, stelle. */
function buildSky(o){
 const {T,scene,theme,c}=o,S=theme.skyDome;if(!S)return;
 let mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{top:{value:new T.Color(S.top)},hor:{value:new T.Color(S.horizon)},bot:{value:new T.Color(S.bottom||S.horizon)},sunDir:{value:new T.Vector3(...(S.sun||[-.45,.5,.75])).normalize()},sunCol:{value:new T.Color(S.sunColor||'#fff2c8')},stars:{value:S.stars||0},time:{value:0}},
  vertexShader:'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;gl_Position.z*=.99999;}',
  fragmentShader:`uniform vec3 top,hor,bot,sunDir,sunCol;uniform float stars,time;varying vec3 vDir;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec3 d=normalize(vDir);float h=d.y;vec3 c=h>0.?mix(hor,top,pow(smoothstep(0.,.75,h),.65)):mix(hor,bot,smoothstep(0.,.25,-h));
 float sd=max(dot(d,sunDir),0.);c+=sunCol*(pow(sd,300.)*4.+pow(sd,12.)*.35);
 if(stars>0.&&h>.02){vec2 uv=vec2(atan(d.z,d.x)*40.,h*60.);vec2 id=floor(uv);float r=hs(id);vec2 f=fract(uv)-.5-vec2(hs(id+3.)-.5,hs(id+7.)-.5)*.6;float s=step(.93,r)*smoothstep(.12,0.,length(f))*(.6+.4*sin(time*2.+r*40.));c+=vec3(1.,.96,.85)*s*stars*smoothstep(.02,.2,h);}
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`});
 let sky=new T.Mesh(new T.SphereGeometry(500,32,16),mat);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);c.sky=sky;c.skyMat=mat;scene.background=new T.Color(S.horizon);
}

function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}

/** Catmull-Rom centripeta attraverso i centri delle caselle (le curve dei sentieri restano morbide). */
function smoothPath(pts){
 let out=[];if(pts.length<2)return pts.slice();
 for(let i=0;i<pts.length-1;i++){let p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];
  let len=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]),n=Math.max(2,Math.ceil(len/9));
  for(let k=0;k<n;k++){let t=k/n,t2=t*t,t3=t2*t;out.push([0,1].map(j=>.5*((2*p1[j])+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}}
 out.push(pts[pts.length-1].slice());return out;
}
/** Distanza (px) dal sentiero più vicino, su una griglia di 10 px; oltre 220 px vale 220. */
function distanceField(paths){
 const X0=-500,Y0=-700,CS=10,NX=Math.ceil((MAP_W+1000)/CS)+1,NY=Math.ceil((MAP_H+1400)/CS)+1,R=220,d=new Float32Array(NX*NY).fill(R);
 for(let p of paths)for(let i=0;i<p.pts.length-1;i++){let a=p.pts[i],b=p.pts[i+1];
  let minx=Math.max(0,Math.floor((Math.min(a[0],b[0])-R-X0)/CS)),maxx=Math.min(NX-1,Math.ceil((Math.max(a[0],b[0])+R-X0)/CS)),miny=Math.max(0,Math.floor((Math.min(a[1],b[1])-R-Y0)/CS)),maxy=Math.min(NY-1,Math.ceil((Math.max(a[1],b[1])+R-Y0)/CS));
  let dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1;
  for(let y=miny;y<=maxy;y++)for(let x=minx;x<=maxx;x++){let px=X0+x*CS,py=Y0+y*CS,t=Math.max(0,Math.min(1,((px-a[0])*dx+(py-a[1])*dy)/L)),e=Math.hypot(px-a[0]-dx*t,py-a[1]-dy*t),k=y*NX+x;if(e<d[k])d[k]=e}}
 return (px,py)=>{let fx=(px-X0)/CS,fy=(py-Y0)/CS;if(fx<0||fy<0||fx>=NX-1||fy>=NY-1)return R;let x=Math.floor(fx),y=Math.floor(fy),u=fx-x,w=fy-y,k=y*NX+x;return (d[k]*(1-u)+d[k+1]*u)*(1-w)+(d[k+NX]*(1-u)+d[k+NX+1]*u)*w};
}

function buildTerrain(o){
 const {T,scene,theme,dist}=o,X0=-420,X1=MAP_W+420,Y0=-640,Y1=MAP_H+640,step=o.mobile?16:12;
 const nx=Math.round((X1-X0)/step),ny=Math.round((Y1-Y0)/step);
 let geo=new T.PlaneGeometry(1,1,nx,ny);geo.rotateX(-Math.PI/2);
 let pos=geo.attributes.position,col=new Float32Array(pos.count*3),tmp=new T.Color(),hgt=new Float32Array((nx+1)*(ny+1));
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){let k=j*(nx+1)+i,px=X0+i*step,py=Y0+j*step,f=theme.field(px,py,dist(px,py),o);let g=ground(px,py,f.h);pos.setXYZ(k,g[0],g[1],g[2]);hgt[k]=f.h;tmp.set(f.c);col[k*3]=tmp.r;col[k*3+1]=tmp.g;col[k*3+2]=tmp.b}
 geo.setAttribute('color',new T.BufferAttribute(col,3));geo.computeVertexNormals();
 let m=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,metalness:0});if(theme.terrainDetail!==false)detailTerrain(m);
 let mesh=new T.Mesh(geo,m);mesh.receiveShadow=true;scene.add(mesh);
 o.heightAt=(px,py)=>theme.field(px,py,dist(px,py),o).h;
 o.terrain={hgt,nx,ny,X0,Y0,step};
}

function buildWater(o){
 const {T,scene,theme}=o,w=theme.water;
 if(w.lava){let m=lavaRock(new T.MeshStandardMaterial({color:'#2a0d08',emissive:w.emissive||'#ff4a12',emissiveIntensity:w.ei??1,roughness:.6}));let g=new T.PlaneGeometry(420,420/SIN,1,1);g.rotateX(-Math.PI/2);let mesh=new T.Mesh(g,m);mesh.position.y=w.level;mesh.receiveShadow=true;scene.add(mesh);o.anim.push(t=>{m.emissiveIntensity=(w.ei??1)*(1+Math.sin(t*1.7)*.1)});return}
 const tr=o.terrain,bytes=new Uint8Array(tr.hgt.length*4);tr.hgt.forEach((h,k)=>{bytes[k*4]=Math.max(0,Math.min(255,Math.round((h+8)/16*255)));bytes[k*4+3]=255});const tex=new T.DataTexture(bytes,tr.nx+1,tr.ny+1,T.RGBAFormat,T.UnsignedByteType);tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
 const X0=(tr.X0-MAP_W/2)/UNIT,Z0=(tr.Y0-MAP_H/2)/UNIT/SIN,SX=tr.nx*tr.step/UNIT,SZ=tr.ny*tr.step/UNIT/SIN;
 let mat=new T.ShaderMaterial({fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),time:{value:0},hmap:{value:tex},org:{value:new T.Vector2(X0,Z0)},size:{value:new T.Vector2(SX,SZ)},level:{value:w.level},deep:{value:new T.Color(w.deep)},shallow:{value:new T.Color(w.shallow)},foam:{value:new T.Color(w.foam||'#e9fbff')}},
  vertexShader:'#include <fog_pars_vertex>\nvarying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
  fragmentShader:`#include <fog_pars_fragment>
uniform float time,level;uniform sampler2D hmap;uniform vec2 org,size;uniform vec3 deep,shallow,foam;varying vec3 wp;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec2 uv=(wp.xz-org)/size;float g=texture2D(hmap,uv).r*16.-8.;float depth=clamp((level-g)/3.2,0.,1.);
 float w1=sin(wp.x*.55+wp.z*.42+time*1.1)+sin(wp.z*.71-wp.x*.33-time*.8);float w2=sin(wp.x*1.7-wp.z*1.3+time*2.)*sin(wp.z*1.4+wp.x*.9-time*1.6);
 vec3 c=mix(shallow,deep,smoothstep(.0,.9,depth));c+=w1*.018+w2*.022;
 float edge=1.-smoothstep(.0,.22,depth);float band=pow(max(0.,sin(depth*26.-time*2.2+w1*.6)),8.)*(1.-smoothstep(.1,.45,depth));
 c=mix(c,foam,clamp(edge*.85+band*.5,0.,1.));
 float glint=step(.986,h2(floor(wp.xz*1.3+vec2(time*.6,time*.35))))*max(w2,0.)*smoothstep(.2,.6,depth);c+=glint*.55;
 gl_FragColor=vec4(max(c,0.),1.);
 #include <colorspace_fragment>
 #include <fog_fragment>
}`});
 let g=new T.PlaneGeometry(420,420/SIN,1,1);g.rotateX(-Math.PI/2);let mesh=new T.Mesh(g,mat);mesh.position.y=w.level;scene.add(mesh);
 o.anim.push(t=>{mat.uniforms.time.value=t});
}

function ribbon(T,pts,width,h,opts={}){
 // pts: [[px,py],...]; costruisce una striscia larga width px all'altezza h, allineata allo schermo
 let n=pts.length,pos=new Float32Array(n*2*3),uv=new Float32Array(n*2*2),idx=[],len=0;
 for(let i=0;i<n;i++){let a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l;if(i)len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
  let hh=typeof h==='function'?h(pts[i],i):h;
  let L=at(pts[i][0]+nx*width/2,pts[i][1]+ny*width/2,hh),R=at(pts[i][0]-nx*width/2,pts[i][1]-ny*width/2,hh);pos.set(L,i*6);pos.set(R,i*6+3);uv.set([0,len/(opts.uvLen||40),1,len/(opts.uvLen||40)],i*4);
  if(i<n-1)idx.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3)}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 // le normali puntano sempre verso l'alto
 let nr=g.attributes.normal;for(let i=0;i<nr.count;i++)nr.setXYZ(i,0,1,0);return g;
}

function buildPaths(o){
 const {T,scene,theme,paths}=o,P=theme.path;
 let edgeMat=o.mat(P.edge,{rough:.85,noOcc:true}),makeTop=(color)=>{let m=new T.MeshStandardMaterial({color,roughness:.9});if(P.style!=='plain'&&P.style!=='road'&&P.style!=='carpet')o.cobblePath(m);if(P.style==='planks'||P.style==='carpet'||P.style==='road')applyStripes(m,P.style);return m};
 let mainMat=makeTop(P.main),altMat=makeTop(P.alt||P.main),bridgeMat=P.bridgeRoad?mainMat:applyStripes(new T.MeshStandardMaterial({color:P.bridge||'#b98a5a',roughness:.88}),'planks');
 paths.forEach((p,k)=>{
  let dh=k*.012,h=theme.tileH-.25+dh;
  // tratti su acqua → ponti di legno
  let runs=[],cur=null;for(let q of p.pts){let wet=!!(theme.water&&!theme.water.lava&&o.heightAt(q[0],q[1])<theme.water.level+.2);if(!cur||cur.wet!==wet){if(cur)cur.pts.push(q);cur={wet,pts:cur?[cur.pts[cur.pts.length-1]]:[]};runs.push(cur)}cur.pts.push(q)}
  for(let r of runs){if(r.pts.length<2)continue;
   let edge=new T.Mesh(ribbon(T,r.pts,P.width+P.border*2,h-.18),r.wet?o.mat(P.bridgeEdge||'#6e4a2c',{noOcc:true}):edgeMat);edge.receiveShadow=true;scene.add(edge);
   let top=new T.Mesh(ribbon(T,r.pts,P.width,h,{uvLen:P.uvLen||40}),r.wet?bridgeMat:(p.main?mainMat:altMat));top.receiveShadow=true;scene.add(top);
   if(r.wet||P.posts){for(let i=0;i<r.pts.length;i+=4){let q=r.pts[i],a=r.pts[Math.max(0,i-1)],b=r.pts[Math.min(r.pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;for(let s of [-1,1]){let x=q[0]-dy/l*s*(P.width/2+P.border),y=q[1]+dx/l*s*(P.width/2+P.border),top=at(x,y,h+.9),gy=Math.min(o.heightAt(x,y),r.wet?theme.water.level-1:o.heightAt(x,y));let g0=ground(x,y,gy);
     o.batch.add('post',r.wet?(P.railColor||'#7a5232'):P.postColor||'#7a5232',[top[0],(top[1]+gy)/2,top[2]],[.32,(top[1]-gy)/2,.32]);
     if(i%8===0&&(P.lamps||r.wet&&o.theme.night))o.batch.add('ball',P.lampColor||'#ffd77a',[top[0],top[1]+.4,top[2]],[P.lampSize||.4,P.lampSize||.4,P.lampSize||.4],0,{em:P.lampColor||'#ffd77a',ei:P.lampGlow||2.2})}}
    if(r.wet){for(let s of [-1,1]){let side=r.pts.map((q,i)=>{let a=r.pts[Math.max(0,i-1)],b=r.pts[Math.min(r.pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return [q[0]-dy/l*s*(P.width/2+P.border),q[1]+dx/l*s*(P.width/2+P.border)]});let rail=new T.Mesh(ribbon(T,side,4,h+.95),o.mat(P.railColor||'#8a5d38'));scene.add(rail)}}}
  }
  // frecce del senso di marcia
  let acc=0;for(let i=1;i<p.pts.length;i++){let a=p.pts[i-1],b=p.pts[i];acc+=Math.hypot(b[0]-a[0],b[1]-a[1]);if(acc>=(P.arrowGap||46)){acc=0;let near=o.tileNear(b[0],b[1]);if(near<34)continue;let ang=Math.atan2((b[1]-a[1])/SIN,b[0]-a[0]);let q=at(b[0],b[1],h+.06);o.batch.add('arrow',P.arrow||'#fff3c9',q,[1.5,1,1.5],-ang,{flatTop:true,em:P.arrow||'#fff3c9',ei:P.arrowGlow??.15})}}
 });
}
function applyStripes(m,style){
 m.customProgramCacheKey=()=>'pb-'+style;
 m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vPU;').replace('#include <uv_vertex>','#include <uv_vertex>\nvPU=uv;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vPU;float pbH(float x){return fract(sin(x*91.7)*43758.5);}').replace('#include <color_fragment>',`#include <color_fragment>
  {vec2 q=vPU;${style==='planks'?'float row=floor(q.y*4.);float f=fract(q.y*4.);float gap=smoothstep(.0,.08,f)*smoothstep(1.,.92,f);float tone=.82+.3*pbH(row);float grain=.93+.07*sin(q.x*40.+pbH(row)*20.);diffuseColor.rgb*=mix(.45,tone*grain,gap);':style==='road'?'float dash=step(.5,fract(q.y*1.5))*smoothstep(.06,.03,abs(q.x-.5));float curb=smoothstep(.1,.04,min(q.x,1.-q.x));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.95,.72),dash*.9);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.93,.98),curb);':'float edge=smoothstep(.16,.10,min(q.x,1.-q.x));float trim=smoothstep(.1,.06,abs(min(q.x,1.-q.x)-.1));float pat=step(.5,fract(q.y*2.+step(.5,fract(q.x*6.))*.5))*.05;diffuseColor.rgb*=1.-pat;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.78,.38),max(edge*.0,trim*.9));'}}`)};
 m.needsUpdate=true;return m;
}

function buildTiles(o,map){
 const {T,scene,c,theme}=o,S=128,cols=16,rows=Math.ceil(map.tiles.length/cols),n=map.tiles.length;
 let cv=document.createElement('canvas');cv.width=S*cols;cv.height=S*rows;let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 c.atlas={ctx:cv.getContext('2d'),cell:S,cols,rows,tex};
 let r0=theme.tileR||2.5;
 let baseGeo=new T.CylinderGeometry(r0*1.17,r0*1.2,1.1,36),sideGeo=new T.CylinderGeometry(r0,r0*1.03,.7,40,1,true),haloGeo=new T.RingGeometry(r0*1.25,r0*1.75,40),ringGeo=new T.TorusGeometry(r0*1.02,.16,8,44),capGeo=new T.CircleGeometry(r0,40);
 haloGeo.rotateX(-Math.PI/2);ringGeo.rotateX(-Math.PI/2);capGeo.rotateX(-Math.PI/2);
 {let uv=capGeo.attributes.uv,pp=capGeo.attributes.position;for(let k=0;k<uv.count;k++){let x=pp.getX(k)/r0,z=pp.getZ(k)/r0;uv.setXY(k,(.5+x*.5)/cols,1-(.5+z*.5)/rows)}}
 let off=new Float32Array(n*2);for(let i=0;i<n;i++){off[i*2]=(i%cols)/cols;off[i*2+1]=-Math.floor(i/cols)/rows}capGeo.setAttribute('aOff',new T.InstancedBufferAttribute(off,2));
 let capMat=new T.MeshStandardMaterial({map:tex,roughness:.45,metalness:.04});capMat.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aOff;').replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv+=aOff;')};capMat.customProgramCacheKey=()=>'pb-cap';
 const I=c.inst={m:new T.Matrix4(),q:new T.Quaternion(),sc:new T.Vector3(),v:new T.Vector3(),col:new T.Color(),
  base:new T.InstancedMesh(baseGeo,o.mat(theme.tileBase||'#3c4a6e',{rough:.7}),n),
  side:new T.InstancedMesh(sideGeo,new T.MeshStandardMaterial({color:'#ffffff',roughness:.5}),n),
  cap:new T.InstancedMesh(capGeo,capMat,n),
  ring:new T.InstancedMesh(ringGeo,new T.MeshBasicMaterial({color:'#ffffff',toneMapped:false}),n),
  halo:new T.InstancedMesh(haloGeo,new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),n)};
 I.base.castShadow=I.base.receiveShadow=I.side.castShadow=I.cap.receiveShadow=true;
 for(let k of ['base','side','cap','ring','halo']){I[k].frustumCulled=false;scene.add(I[k]);if(k!=='base'&&k!=='cap')I[k].setColorAt(0,I.col.set('#ffffff'))}
 const near=[];
 map.tiles.forEach((type,i)=>{let [px,py]=o.coords[i],r=type==='start'?1.18:1,pos=at(px,py,theme.tileH);near.push([px,py]);
  let top=theme.tileH-.13;pos=at(px,py,top);I.m.compose(I.v.set(pos[0],pos[1]-1.4,pos[2]),I.q,I.sc.set(r,2.5,r));I.base.setMatrixAt(i,I.m);
  c.tiles.push({i,type,pos,r,col:new T.Color(),ringCol:new T.Color(),ringBase:.1})});
 o.tileNearPts=near;
 o.tileNear=(x,y)=>{let m=1e9;for(let q of near){let d=Math.hypot(q[0]-x,q[1]-y);if(d<m)m=d}return m};
}

function shopSpot(o,px,py){let best=null,d0=o.theme.shopDist||62;for(let k=0;k<12;k++){let a=k/12*Math.PI*2,x=px+Math.cos(a)*d0,y=py+Math.sin(a)*d0*.9,score=o.dist(x,y)+(Math.sin(a)<0?18:0)-(o.tileNear(x,y)<40?200:0);if(!best||score>best.s)best={s:score,x,y,a}}return best}
function buildShop(o,[px,py],i){
 const {T,scene,theme,dist}=o,S=theme.shop||{};
 // sceglie il lato più libero intorno alla casella
 let best=shopSpot(o,px,py);
 let g=new T.Group(),h=o.heightAt(best.x,best.y),p=ground(best.x,best.y,Math.max(h,theme.tileH-.6));g.position.set(...p);g.rotation.y=Math.atan2(px-best.x,(py-best.y)/SIN)+Math.PI;scene.add(g);g.scale.setScalar(S.scale||1);
 const M=(c,o2)=>o.mat(c,o2),box=(w,hh,d,c,x,y,z,o2)=>{let m=new T.Mesh(new T.BoxGeometry(w,hh,d),M(c,o2));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);return m};
 box(7.4,.6,5.6,S.base||'#d9c3a0',0,.3,0);
 box(6.6,3.6,4.2,S.wall||'#fff4e2',0,2.4,-.4);
 box(6.8,1.1,1.2,S.counter||'#c9864f',0,1.15,2.1);
 // tettoia a strisce
 let cv=document.createElement('canvas');cv.width=128;cv.height=16;let cx=cv.getContext('2d');for(let k=0;k<8;k++){cx.fillStyle=k%2?(S.stripeB||'#ffffff'):(S.stripeA||'#e8546a');cx.fillRect(k*16,0,16,16)}let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
 let aw=new T.Mesh(new T.CylinderGeometry(4.1,4.1,7.6,16,1,true,-Math.PI/2,Math.PI),new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.7}));aw.rotation.z=Math.PI/2;aw.scale.set(1,1,.42);aw.position.set(0,4.2,.4);aw.castShadow=true;g.add(aw);
 let fr=new T.Mesh(new T.BoxGeometry(7.6,.5,.25),M(S.stripeA||'#e8546a'));fr.position.set(0,4.15,2.15);g.add(fr);
 for(let x of [-3.3,3.3]){box(.35,3.9,.35,S.pole||'#7d5636',x,2.2,2.1)}
 // merce
 ['#ffd35c','#69c8ff','#ff8fb3','#8ee08a','#c59cff'].forEach((col,k)=>{let m=new T.Mesh(k%2?new T.SphereGeometry(.5,10,8):new T.BoxGeometry(.8,.8,.8),M(col,{rough:.4,em:col,ei:.12}));m.position.set(-2.6+k*1.3,2.1,2.05);m.castShadow=true;g.add(m)});
 // insegna
 let sv=document.createElement('canvas');sv.width=256;sv.height=96;let sx=sv.getContext('2d');sx.fillStyle=S.sign||'#3b2a55';sx.beginPath();sx.roundRect(4,4,248,88,26);sx.fill();sx.lineWidth=7;sx.strokeStyle='#ffd77a';sx.stroke();sx.fillStyle='#fff6d6';sx.font='900 50px system-ui,sans-serif';sx.textAlign='center';sx.textBaseline='middle';sx.fillText('🛍 SHOP',128,50);
 let st=new T.CanvasTexture(sv);st.colorSpace=T.SRGBColorSpace;let sign=new T.Mesh(new T.PlaneGeometry(5.4,2),new T.MeshStandardMaterial({map:st,emissive:'#ffffff',emissiveMap:st,emissiveIntensity:.45,transparent:true}));sign.position.set(0,6.1,.6);sign.rotation.x=-.25;g.add(sign);
 let bulbs=[];for(let k=0;k<7;k++){let b=new T.Mesh(new T.SphereGeometry(.22,8,6),M('#fff2b0',{em:'#ffd77a',ei:2.4,key:'bulb'}));b.position.set(-3.2+k*1.07,3.4+Math.sin(k/6*Math.PI)*-.3,2.35);g.add(b);bulbs.push(b)}
 o.anim.push(t=>{sign.position.y=6.1+Math.sin(t*2+i)*.12});
}

function buildStar(o){
 const {T,scene}=o;let g=new T.Group();g.visible=false;scene.add(g);
 let shape=new T.Shape();for(let k=0;k<10;k++){let a=Math.PI/2+k*Math.PI/5,r=k%2?1.25:2.9;let x=Math.cos(a)*r,y=Math.sin(a)*r;k?shape.lineTo(x,y):shape.moveTo(x,y)}shape.closePath();
 let geo=new T.ExtrudeGeometry(shape,{depth:.9,bevelEnabled:true,bevelThickness:.45,bevelSize:.38,bevelSegments:2,steps:1});geo.center();
 let jewel=new T.Mesh(geo,new T.MeshStandardMaterial({color:'#ffd84a',emissive:'#ffb21a',emissiveIntensity:.55,metalness:.55,roughness:.28}));jewel.position.y=8.6;g.add(jewel);
 let ped=new T.Mesh(new T.CylinderGeometry(1.6,2.3,2.2,20),new T.MeshStandardMaterial({color:'#f2d27a',metalness:.6,roughness:.3,emissive:'#7a5410',emissiveIntensity:.25}));ped.position.y=1.2;g.add(ped);
 let cap=new T.Mesh(new T.CylinderGeometry(1.9,1.6,.5,20),new T.MeshStandardMaterial({color:'#fff1b8',metalness:.5,roughness:.25}));cap.position.y=2.5;g.add(cap);
 let ring=new T.Mesh(new T.TorusGeometry(3.3,.18,8,48),new T.MeshBasicMaterial({color:'#ffe58a',transparent:true,opacity:.8,toneMapped:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.3;ring.scale.set(1,1,1);g.add(ring);
 let beam=new T.Mesh(new T.CylinderGeometry(1.4,3.2,26,24,1,true),new T.MeshBasicMaterial({color:'#fff0a0',transparent:true,opacity:.3,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false}));beam.position.y=13;g.add(beam);
 let sp=[];for(let k=0;k<14;k++){let a=k/14*Math.PI*2;sp.push(Math.cos(a)*(3.2+(k%3)*.6),3+(k%5)*1.6,Math.sin(a)*(3.2+(k%3)*.6))}let sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(sp,3));
 let sparkle=new T.Points(sg,new T.PointsMaterial({color:'#fff6c4',size:.55,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));g.add(sparkle);
 return {group:g,jewel,beam,ring,sparkle,placed:false};
}

/** Raccoglie parti ripetute e le disegna come InstancedMesh (poche chiamate di disegno anche su telefono). */
function makeBatch(T,scene,mat,occ){
 const geos={post:new T.BoxGeometry(1,1,1),box:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(1,10,8),ico:new T.IcosahedronGeometry(1,0),cone:new T.ConeGeometry(1,1,7),cone4:new T.ConeGeometry(1,1,4),cyl:new T.CylinderGeometry(1,1,1,10),cyl6:new T.CylinderGeometry(1,1,1,6),dodeca:new T.DodecahedronGeometry(1,0),octa:new T.OctahedronGeometry(1,0),torus:new T.TorusGeometry(1,.25,6,18),trunk:new T.CylinderGeometry(.62,1,1,9),prism:(()=>{let sh=new T.Shape();sh.moveTo(-.5,0);sh.lineTo(.5,0);sh.lineTo(0,1);sh.closePath();let g=new T.ExtrudeGeometry(sh,{depth:1,bevelEnabled:false});g.translate(0,0,-.5);g.rotateY(Math.PI/2);return g})(),arrow:(()=>{let s=new T.Shape();s.moveTo(-.55,-.7);s.lineTo(.75,0);s.lineTo(-.55,.7);s.lineTo(-.2,0);s.closePath();let g=new T.ShapeGeometry(s);g.rotateX(-Math.PI/2);return g})()};
 const groups=new Map(),dummy=new T.Object3D(),col=new T.Color();
 return {geos,
  add(geo,color,p,s=[1,1,1],ry=0,o={}){let key=geo+'|'+(o.em?o.em+o.ei:'')+'|'+(o.foliage||'')+'|'+(o.flat===false?0:1)+'|'+(o.noShadow?1:0)+'|'+(o.metal||0)+'|'+(o.noOcc?1:0)+'|'+(o.rough??'');let gr=groups.get(key);if(!gr){gr={geo,o,items:[]};groups.set(key,gr)}gr.items.push([p,s,ry,color,o.rx||0,o.rz||0])},
  flush(){for(let gr of groups.values()){let o=gr.o,m=o.em?new T.MeshStandardMaterial({color:'#ffffff',emissive:o.em,emissiveIntensity:o.ei??1,roughness:.5,flatShading:o.flat!==false}):new T.MeshStandardMaterial({color:'#ffffff',roughness:o.rough??(o.metal?.35:.82),metalness:o.metal||0,flatShading:o.flat!==false});
   if(o.foliage)foliage(m,{sway:o.foliage,fade:false});if(occ&&!o.noOcc)occlude(m,occ);
   let im=new T.InstancedMesh(geos[gr.geo],m,gr.items.length);gr.items.forEach(([p,s,ry,c,rx,rz],k)=>{dummy.position.set(p[0],p[1],p[2]);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(s[0],s[1],s[2]);dummy.updateMatrix();im.setMatrixAt(k,dummy.matrix);im.setColorAt(k,col.set(c))});
   im.castShadow=!o.noShadow&&gr.geo!=='arrow';im.receiveShadow=true;scene.add(im)}groups.clear()}};
}

function injectCSS(){if(document.getElementById('board3dCSS'))return;let st=document.createElement('style');st.id='board3dCSS';st.textContent=`
.board3d .board3d-canvas{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block}
.board3d>#cityWorld{z-index:1}
.board3d .city-art{visibility:hidden!important}
.board3d .flat-map,.board3d .flat-scene{background:transparent!important}
.board3d #cityWorld{transform:none!important;transition:none!important;pointer-events:none}
.b3d-layout{position:relative;display:block!important}
.b3d-layout>.board-panel{padding:0!important;background:none!important;border:0!important;box-shadow:none!important;overflow:visible!important}
.b3d-layout .board-controls{display:contents}
.b3d-layout .b3d-title{position:absolute;z-index:31;top:14px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;padding:9px 22px;border-radius:20px;background:linear-gradient(180deg,rgba(18,40,58,.9),rgba(10,26,40,.88));border:1px solid rgba(170,235,255,.3);box-shadow:0 10px 28px #0008;backdrop-filter:blur(10px);white-space:nowrap;pointer-events:none}
.b3d-layout .b3d-title strong{font-size:1.15rem;letter-spacing:.04em;color:#fff3c4;text-shadow:0 2px 0 #0006}
.b3d-layout .b3d-title small{font-size:.62rem;letter-spacing:.14em;color:#9fe9ff}
.b3d-layout .camera-controls{position:absolute;z-index:31;left:50%;transform:translateX(-50%);bottom:16px;display:flex;flex-wrap:nowrap;gap:4px;padding:6px;border-radius:18px;background:rgba(10,26,40,.86);border:1px solid rgba(170,235,255,.28);box-shadow:0 10px 28px #0008;backdrop-filter:blur(10px)}
.b3d-layout .camera-btn{background:transparent;border:0;box-shadow:none;color:#e9fbff;border-radius:12px;padding:8px 13px;font-weight:800}
.b3d-layout .camera-btn.selected{background:linear-gradient(180deg,#ffe6a3,#f6b94f);color:#3a2306;box-shadow:0 3px 0 #b77b1c}
.b3d-orbit{touch-action:pan-y;cursor:grab}.b3d-hint{position:absolute;z-index:29;left:50%;bottom:70px;transform:translateX(-50%);padding:6px 12px;border-radius:999px;background:rgba(10,20,36,.72);color:#e8f4ff;font-size:.72rem;font-weight:700;pointer-events:none;white-space:nowrap;animation:b3dHint 9s ease forwards}@keyframes b3dHint{0%,70%{opacity:1}100%{opacity:0;visibility:hidden}}.b3d-orbit:active{cursor:grabbing}
.b3d-layout .camera-viewport{height:calc(100vh - 200px);height:calc(100svh - 200px);min-height:520px;border-radius:26px;border:2px solid rgba(160,235,255,.45);box-shadow:0 18px 50px #0009,inset 0 0 0 1px #fff2}
.b3d-layout .camera-hud{bottom:auto;top:84px;background:rgba(10,26,40,.8);border-color:rgba(170,235,255,.35);color:#ffe7a0}
.b3d-layout .city-position-strip{position:absolute;z-index:30;left:14px;bottom:16px;flex-direction:column;align-items:flex-start;max-width:230px;margin:0}
.b3d-layout .city-position-strip .position-chip{background:rgba(10,26,40,.85);border-color:rgba(170,235,255,.3);backdrop-filter:blur(8px)}
.b3d-layout .city-legend{margin-top:12px}
.b3d-layout>aside{display:contents}
.b3d-layout #scores,.b3d-layout #turnPanel{position:absolute;z-index:30;right:16px;width:300px;margin:0;overflow:auto;background:linear-gradient(180deg,rgba(18,40,58,.92),rgba(10,24,38,.9))!important;border:1px solid rgba(170,235,255,.3)!important;border-radius:20px!important;box-shadow:0 14px 34px #0009!important;backdrop-filter:blur(10px)}
.b3d-layout #scores{top:16px;max-height:calc((100svh - 200px)*.42)}
.b3d-layout #turnPanel{top:calc(100svh - 216px);transform:translateY(-100%);max-height:calc((100svh - 200px)*.54)}
@media (max-width:980px){
 .b3d-layout .camera-viewport{height:68vh;height:68svh;min-height:360px;border-radius:20px}
 .b3d-layout #scores,.b3d-layout #turnPanel{position:static;width:auto;max-height:none;margin-top:12px;transform:none}
 .b3d-layout .b3d-title{display:none}
 .b3d-layout .b3d-title strong{font-size:.9rem}
 .b3d-layout .camera-hud{top:auto;bottom:58px}
 .b3d-layout .camera-controls{bottom:10px}
 .b3d-layout .camera-btn{padding:7px 9px;font-size:.7rem}
 .b3d-layout .city-position-strip{display:none}
}
@media (max-height:520px) and (orientation:landscape){
 .b3d-layout .camera-viewport{height:calc(100svh - 24px);min-height:300px}
 .b3d-layout .b3d-title{display:none}
 .b3d-layout .camera-hud{top:10px;bottom:auto;height:auto}
}
.board3d #starMarker,.board3d .stellar-extra-star,.board3d #bananaMarkers>*,.board3d #forkMarkers>*,.board3d #taxiLayer>*,.board3d #pawns>*,.board3d #boardFx>*{transform-origin:0 0}
.board3d .flat-map .tile{background:transparent!important;border-color:transparent!important;box-shadow:none!important;outline:none!important;animation:none!important}
.board3d .flat-map .tile>*,.board3d .flat-map .tile::before,.board3d .flat-map .tile::after{opacity:0!important;animation:none!important}
.board3d .star-marker .star-jewel,.board3d .star-marker .star-beacon,.board3d .star-marker .star-pedestal,.board3d .star-marker .star-anchor{opacity:0!important}
.board3d .star-marker{filter:none!important}
.board3d .star-marker .star-price{transform:translateY(-34px);background:rgba(16,22,44,.82)!important;color:#f3ecd6!important;border:1px solid rgba(255,214,120,.55)!important;box-shadow:0 4px 12px #0006!important;font-weight:800!important;letter-spacing:.06em!important;text-shadow:none!important;animation:none!important;filter:none!important;border-radius:999px!important;padding:3px 10px!important;font-size:12px!important}
.board3d .star-marker,.board3d .star-marker *{animation:none!important}
.board3d .stellar-extra-star{color:transparent!important;text-shadow:none!important;background:none!important;box-shadow:none!important;border-color:transparent!important}
.board3d .stellar-extra-star small{color:#f3ecd6;background:rgba(16,22,44,.82);border:1px solid rgba(255,214,120,.55);border-radius:999px;padding:1px 8px;transform:translateY(-40px);display:inline-block;font-weight:800}

/* ---- pannello del turno (dado) ---- */
.b3d-layout #turnPanel .section-kicker{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(120,220,255,.12);border:1px solid rgba(140,225,255,.35);color:#a8ecff;font-size:.62rem;letter-spacing:.16em}
.b3d-layout #turnPanel .turn-player{gap:12px;margin:10px 0 6px;padding:8px;border-radius:16px;background:linear-gradient(135deg,rgba(255,255,255,.07),rgba(255,255,255,.02))}
.b3d-layout #turnPanel .turn-player .avatar{width:54px;height:54px;border-radius:16px;box-shadow:0 0 0 2px var(--character,#ffe08a),0 6px 14px #0006}
.b3d-layout #turnPanel .turn-player h2{font-size:1.35rem;color:#fff6d6;text-shadow:0 2px 0 #0005}
.b3d-layout #turnPanel .dice-face{width:94px;height:94px;margin:12px auto 10px;display:grid;place-items:center;border-radius:24px;font-size:62px;line-height:1;color:#3d2c86;text-shadow:none;background:radial-gradient(circle at 30% 22%,#ffffff,#f1ecff 45%,#d6cbff);box-shadow:0 7px 0 #9d8ae6,0 16px 30px #0008,inset 0 -5px 10px #7a62d433,0 0 0 4px rgba(255,255,255,.16),0 0 34px rgba(170,150,255,.45);transform:rotate(-7deg)}
.b3d-layout #turnPanel .dice-face.rolling{animation:b3dDice .55s cubic-bezier(.2,1.4,.4,1)}
@keyframes b3dDice{0%{transform:rotate(-200deg) scale(.4)}100%{transform:rotate(-7deg) scale(1)}}
.b3d-layout #turnPanel .step-counter{font-size:.95rem;color:#c9dcff}
.b3d-layout #turnPanel .step-counter strong{font-size:2.3rem;color:#fff;text-shadow:0 0 18px #9fd9ff88}
.b3d-layout #turnPanel .step-dots i{width:16px;height:7px;border-radius:99px;border:0;background:rgba(255,255,255,.16)}
.b3d-layout #turnPanel .step-dots i.done{background:linear-gradient(90deg,#ffe27a,#ffb54a);box-shadow:0 0 10px #ffcf5a}
.b3d-layout #turnPanel button.primary.wide{min-height:52px;border-radius:16px;font-size:1.05rem;background:linear-gradient(180deg,#ffe58f,#ffb73d);color:#3b2406;border:0;box-shadow:0 5px 0 #c27b16,0 12px 24px #0007;position:relative;overflow:hidden}
.b3d-layout #turnPanel button.primary.wide:not(:disabled){animation:b3dRollPulse 1.6s ease-in-out infinite}
.b3d-layout #turnPanel button.primary.wide:not(:disabled)::after{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.55) 45%,transparent 60%);transform:translateX(-100%);animation:b3dShine 2.4s ease-in-out infinite}
.b3d-layout #turnPanel button.primary.wide:disabled{background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,.05));color:#dfe8ff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);opacity:1}
@keyframes b3dRollPulse{50%{transform:translateY(-2px);box-shadow:0 7px 0 #c27b16,0 0 26px #ffcf5a99}}
@keyframes b3dShine{60%,100%{transform:translateX(100%)}}
.b3d-layout #turnPanel .star-announce{font-size:52px;color:#ffe27a;text-shadow:0 0 22px #ffd25a88}
.b3d-layout #turnPanel>p.muted.small{margin-top:10px;padding:7px 10px;border-radius:12px;background:rgba(0,0,0,.18);color:#cfe0f5}
/* ---- classifica ---- */
.b3d-layout #scores{padding:14px 12px!important}
.b3d-layout #scores h3{display:flex;align-items:center;gap:8px;margin:0 4px 8px;font-size:.78rem;letter-spacing:.18em;text-transform:uppercase;color:#a8ecff}
.b3d-layout #scores h3::before{content:'🏆';font-size:1rem;letter-spacing:0}
.b3d-layout #scores .score-row{position:relative;gap:9px;margin:6px 0;padding:8px 10px!important;border:0;border-radius:15px;background:linear-gradient(90deg,color-mix(in srgb,var(--player) 22%,transparent),rgba(255,255,255,.04) 70%);box-shadow:inset 3px 0 0 var(--player);font-size:.86rem}
.b3d-layout #scores .score-row .rank{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;font-size:.8rem}
.b3d-layout #scores .score-row:nth-of-type(1) .rank{background:linear-gradient(145deg,#fff2a8,#f2b631);color:#5a3a00;box-shadow:0 0 12px #ffd25a99}
.b3d-layout #scores .score-row:nth-of-type(2) .rank{background:linear-gradient(145deg,#ffffff,#b9c4d6);color:#33405a}
.b3d-layout #scores .score-row:nth-of-type(3) .rank{background:linear-gradient(145deg,#ffd2a8,#c9783d);color:#4a2405}
.b3d-layout #scores .score-row:nth-of-type(1){background:linear-gradient(90deg,rgba(255,214,90,.28),rgba(255,255,255,.04) 75%)}
.b3d-layout #scores .score-row .avatar{width:36px;height:36px;border-radius:12px;box-shadow:0 0 0 2px var(--player)}
.b3d-layout #scores .score-row strong{color:#f6f8ff}
.b3d-layout #scores .score-row .star-text,.b3d-layout #scores .score-row .coin-text{padding:3px 8px;border-radius:999px;font-weight:900;font-size:.78rem;white-space:nowrap}
.b3d-layout #scores .score-row .star-text{background:rgba(255,214,90,.18);color:#ffe27a}
.b3d-layout #scores .score-row .coin-text{background:rgba(255,170,90,.14);color:#ffcf9a}
/* ---- reazioni ---- */
.board3d .party-emote-toggle{border:1px solid rgba(255,255,255,.4)!important;border-radius:999px!important;background:linear-gradient(120deg,rgba(124,77,255,.92),rgba(236,64,160,.92) 60%,rgba(255,170,70,.92))!important;box-shadow:0 8px 22px #0007,inset 0 1px 0 rgba(255,255,255,.5)!important;padding:8px 16px!important;min-height:40px;backdrop-filter:blur(8px);letter-spacing:.02em}
.board3d .party-emote-toggle:hover:not(:disabled){transform:translateY(-2px) scale(1.03)}
.board3d .party-emote-menu{background:linear-gradient(160deg,rgba(26,30,64,.94),rgba(52,26,72,.94))!important;border:1px solid rgba(255,200,255,.35)!important;border-radius:22px!important;box-shadow:0 18px 40px #000a!important;backdrop-filter:blur(12px);padding:12px!important;animation:b3dMenu .22s ease-out}
@keyframes b3dMenu{from{opacity:0;transform:translateY(-6px) scale(.97)}}
.board3d .party-emote-title{color:#ffe7a6!important;letter-spacing:.14em!important}
.board3d .party-emote-grid button{border-radius:16px!important;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.18),rgba(255,255,255,.04))!important;border:1px solid rgba(255,255,255,.18)!important;transition:transform .15s,box-shadow .15s,background .15s}
.board3d .party-emote-grid button:hover:not(:disabled){transform:translateY(-3px) scale(1.06);box-shadow:0 8px 18px #0007,0 0 0 2px #ffd77a;background:radial-gradient(circle at 50% 35%,rgba(255,240,180,.35),rgba(255,255,255,.06))!important}
.board3d .party-emote-bubble{scale:var(--b3d-inv,1);transform-origin:0 100%;width:112px!important;height:112px!important;padding:6px!important;background:radial-gradient(circle at 35% 25%,#ffffff,#fff6e6)!important;border:4px solid var(--player)!important;border-radius:50%!important;box-shadow:0 10px 26px #0008,0 0 0 6px color-mix(in srgb,var(--player) 30%,transparent),0 0 30px color-mix(in srgb,var(--player) 60%,transparent);filter:none!important;animation:b3dBubble 2.8s both!important}
.board3d .party-emote-bubble::after{left:50%!important;bottom:-11px!important;margin-left:-7px}
.board3d .party-emote-bubble::before{content:'';position:absolute;inset:-14px;border-radius:50%;border:3px solid var(--player);opacity:0;animation:b3dRing 1s ease-out .05s}
@keyframes b3dBubble{0%{opacity:0;transform:translateY(16px) scale(.3) rotate(-14deg)}10%{opacity:1;transform:translateY(-6px) scale(1.15) rotate(5deg)}18%{transform:translateY(0) scale(1) rotate(0)}50%{transform:translateY(-6px)}80%{opacity:1;transform:translateY(-4px)}100%{opacity:0;transform:translateY(-26px) scale(.8)}}
@keyframes b3dRing{0%{opacity:.9;transform:scale(.6)}100%{opacity:0;transform:scale(1.4)}}
`;document.head.append(st)}
