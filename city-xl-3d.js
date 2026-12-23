// Star Party — Star City XL in 3D (solo grafica del tabellone Party).
// Mondo a terrazze costruito da zero: tre livelli di città, fiume con cascate, lungomare e collina.
// Le regole, le pedine e i pannelli restano in index.html: qui si legge lo stato dal DOM
// (#tile-i, #pawns, #starMarker, dataset di #cityWorld) e lo si mostra nel mondo 3D.
import {detailTerrain,foliage,islandWind,puffTexture} from './island-terrain.js';
import {createIslandPost} from './island-post.js';
import * as CityL from './city-xl-layout.js?v=4';
import {buildCity} from './city-xl-city.js?v=5';
import * as SleepyL from './sleepy-layout.js?v=2';
import {buildSleepy,SLEEPY_LOOK,sleepyGround} from './sleepy-world.js?v=3';
import * as AquaL from './aquarium-layout.js?v=1';
import {buildAquarium,AQUA_LOOK,aquaGround} from './aquarium-world.js?v=2';
import * as KidsL from './kidsroom-layout.js?v=1';
import {buildKidsroom,KIDS_LOOK,kidsGround} from './kidsroom-world.js?v=1';

const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
export const MAP_W=1800,MAP_H=900,UNIT=10;
const TILE_COLORS={start:'#f7e7a0',blue:'#3c8fdd',red:'#e2585c',bonus:'#4fbf8c',event:'#f2b84b',bank:'#4fbfa8',portal:'#9a85dd',fork:'#2b9a96',fountain:'#4fb8e0',gift:'#ef8aa5',toll:'#dd8b7b',tornado:'#9384d6',swap:'#5fb0dc',shop:'#f6a957',taxi:'#efc94c',balloon:'#d58ad0',limo:'#8f80d4',unlucky:'#8d3f72',lucky:'#56be7a',boardDuel:'#ea7e55',clone:'#3fd6b5',stellarGift:'#ffd36a',stellarGate:'#c58bff',tide:'#2fb7d6',shell:'#e58ac0',crab:'#e0663f',toyCar:'#ff7a3d',teddy:'#c98b5a',brick:'#e04848'};
const SPECIAL=new Set(['start','shop','fork','lucky','unlucky','boardDuel','clone','stellarGift','stellarGate','balloon','limo','taxi','tornado','portal','fountain','swap','tide','shell','toyCar','teddy']);
const TYPES=new Set(Object.keys(TILE_COLORS));
const mobileView=()=>matchMedia('(pointer:coarse)').matches||innerWidth<820;
const sstep=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

let threeP=null,view=null,cache=null,warmUp=null;
const CITY_LOOK={hemi:['#d6ecff','#6d7a58',1.05],sun:['#fff1d8',3.9],sunDir:[-.55,.72,.42],fill:['#b8d4ff',.55,[80,40,-90]],fog:'#cfe6f3',clear:'#bfe3f5',exposure:1,post:{strength:.34,vignette:.2,sat:1.07,warm:.02},sky:'day',wall:'#c8b89c',road:'brick',far:['#6f9d5a','#3f86b5','#a9c3cf'],zone:{stone:'#cdbf9f',floor:'#efe2c4',sign:['#2d4f8f','#1b2f63']}};
const WORLDS={city:{L:CityL,build:buildCity,look:CITY_LOOK,ground:cityGround},sleepy:{L:SleepyL,build:buildSleepy,look:SLEEPY_LOOK,ground:sleepyGround},aquarium:{L:AquaL,build:buildAquarium,look:AQUA_LOOK,ground:aquaGround},kidsroom:{L:KidsL,build:buildKidsroom,look:KIDS_LOOK,ground:kidsGround}};
const worldOf=map=>WORLDS[map?.id]||WORLDS.city;

export function board3dMount(viewport,map){
 if(!viewport||!map||!window.WebGLRenderingContext)return;
 if(view&&view.viewport===viewport)return;
 if(view)detach();
 let token={};board3dMount.token=token;
 threeP=threeP||Promise.all([import(THREE_URL),import('./shader-warmup.js?v=1').catch(()=>null)]).then(([T,W])=>{warmUp=W?.warmRenderer||null;return T}).catch(e=>{threeP=null;throw e});
 threeP.then(T=>{if(board3dMount.token!==token||!viewport.isConnected)return;try{attach(T,viewport,map)}catch(e){console.warn('Star City XL 3D:',e);viewport.classList.remove('board3d');detach()}}).catch(e=>console.warn('Star City XL 3D non disponibile:',e));
}
export function board3dDispose(){detach();if(cache){disposeScene(cache.scene);cache=null}}

function detach(){if(!view)return;let v=view;view=null;v.unbind?.();cancelAnimationFrame(v.raf);v.resize?.disconnect();v.post?.dispose();v.renderer?.dispose();v.renderer?.forceContextLoss?.();v.canvas?.remove();v.viewport.classList.remove('board3d','board3d-cityxl','board3d-'+v.c.mapId);v.viewport.closest('.play-grid')?.classList.remove('b3d-layout')}
function disposeScene(scene){let set=new Set();scene.traverse(o=>{if(o.geometry)set.add(o.geometry);for(let m of [].concat(o.material||[])){set.add(m);for(let k of ['map','emissiveMap','alphaMap'])if(m[k])set.add(m[k]);if(m.uniforms)for(let u of Object.values(m.uniforms))if(u?.value?.isTexture)set.add(u.value)}});set.forEach(x=>x.dispose?.())}

function attach(T,viewport,map){
 let world=viewport.querySelector('#cityWorld');if(!world)return;
 let mobile=mobileView();injectCSS();
 if(!cache||cache.mobile!==mobile||cache.mapId!==map.id){if(cache)disposeScene(cache.scene);cache=buildScene(T,map,mobile)}
 let c=cache;
 let canvas=document.createElement('canvas');canvas.className='board3d-canvas';canvas.setAttribute('aria-hidden','true');
 let renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});warmUp?.(renderer);
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1.5:1.75));renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(c.look.clear);
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=c.look.exposure;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 let post=createIslandPost(T,renderer,{mobile});post.set(c.look.post);
 viewport.prepend(canvas);viewport.classList.add('board3d','board3d-cityxl','board3d-'+c.mapId);viewport.closest('.play-grid')?.classList.add('b3d-layout');
 for(let el of [viewport.parentElement.querySelector('.board-controls>div:first-child'),viewport.parentElement.querySelector('.camera-controls'),viewport.parentElement.querySelector('#cityPositions')])if(el&&el.parentElement!==viewport){el.classList.add('b3d-hud');if(!el.matches('.camera-controls,#cityPositions'))el.classList.add('b3d-title');viewport.append(el)}
 let tiles=c.tiles.map(t=>({...t,el:world.querySelector('#tile-'+t.i),key:'',cls:''}));
 let v=view=window.__b3dv={T,viewport,world,canvas,renderer,post,c,tiles,raf:0,last:0,w:0,h:0,mobile,userYaw:0,userZoom:1,dragAt:0,chaseK:0};
 bindControls(v);
 let size=()=>{let w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h||(w===v.w&&h===v.h))return;v.w=w;v.h=h;renderer.setSize(w,h,false);post.setSize(w,h)};
 size();v.resize=new ResizeObserver(size);v.resize.observe(viewport);
 for(let t of tiles)syncTile(v,t,true);
 const loop=now=>{if(view!==v)return;if(!viewport.isConnected){detach();return}v.raf=requestAnimationFrame(loop);
  if(document.hidden)return;let budget=v.mobile?31:15;if(now-v.last<budget)return;let dt=Math.min(.1,(now-(v.last||now))/1000);v.last=now;
  try{frame(v,now/1000,dt)}catch(e){console.warn('Star City XL 3D:',e);detach()}};
 v.raf=requestAnimationFrame(loop);
}

// ---------- telecamera ----------
// index.html calcola ancora l'inquadratura 2D (Segui / Panoramica / Stella) e la scrive in #cityWorld:
// centro inquadrato = punto guardato, zoom = distanza. In «Segui» la telecamera sta alle spalle della pedina.
function cameraTarget(v){
 let m=(v.world.style.transform||'').match(/translate\(\s*([-\d.e]+)px\s*,\s*([-\d.e]+)px\s*\)\s*scale\(\s*([-\d.e]+)\s*\)/);
 let s=m?+m[3]:.4,tx=m?+m[1]:(v.w-MAP_W*.4)/2,ty=m?+m[2]:(v.h-MAP_H*.4)/2;
 let f=(v.world.dataset.focus||'').split(','),fx=parseFloat(f[0]),fy=parseFloat(f[1]);
 if(f[2]!=='overview'&&Number.isFinite(fx)&&Number.isFinite(fy))return {x:fx*MAP_W/100,y:fy*MAP_H/100,s};
 return {x:(v.w/2-tx)/s,y:(v.h/2-ty)/s,s};
}
function lerpAngle(a,b,k){let d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;return a+d*k}
function updateCamera(v,dt,time){
 let c=v.c,cam=c.camera,t=cameraTarget(v),aspect=v.w/v.h,T=v.T,F=c.field;
 let f=(v.world.dataset.focus||'').split(','),mode=f[2]||'overview',intro=!!v.world.dataset.intro,dice=v.world.dataset.intro==='dice';
 let chase=mode==='follow'&&!dice;if(performance.now()-v.dragAt>3500||v.lastMode!==mode)v.userYaw*=Math.exp(-dt*(v.lastMode!==mode?8:1.2));v.lastMode=mode;
 let P=v.pTmp||(v.pTmp=new T.Vector3()),Lk=v.lTmp||(v.lTmp=new T.Vector3()),portrait=aspect<.9;
 if(dice){
  let z=c.zone,sway=z.dir+Math.PI+Math.sin(time*.16)*.2+v.userYaw,dist=z.camDist*v.userZoom*(portrait?1.55:1),pitch=(portrait?30:22)*Math.PI/180;v.tgInit=false;
  Lk.set(z.center[0]+Math.sin(z.dir)*(portrait?3.4:1.2),z.top+(portrait?.4:1.4),z.center[2]+Math.cos(z.dir)*(portrait?3.4:1.2));P.set(Lk.x+Math.sin(sway)*dist*Math.cos(pitch),Lk.y+dist*Math.sin(pitch),Lk.z+Math.cos(sway)*dist*Math.cos(pitch));
 }else if(chase){
  {let pe=v.world.querySelector('#pawns>.active-pawn'),isl=v.world.querySelector('#island');if(pe&&isl){let x=0,y=0,e=pe;while(e&&e!==isl){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}if(e===isl&&Math.hypot(x-t.x,y-t.y)<400){t={...t,x,y}}}}
  let gx=t.x/UNIT,gz=t.y/UNIT,g0=[gx,F.heightAt(gx,gz)+.2,gz],a=(v.world.dataset.ahead||'').split(',').map(Number),hd=v.yaw;
  let tg=v.tg||(v.tg=new T.Vector3(...g0));if(!v.wasChase&&!v.tgInit){tg.set(...g0);v.tgInit=true}tg.lerp(Lk.set(...g0),1-Math.exp(-dt*6));
  if(Number.isFinite(a[0])&&Number.isFinite(a[1])){let qx=a[0]*MAP_W/100/UNIT,qz=a[1]*MAP_H/100/UNIT;if(Math.hypot(qx-gx,qz-gz)>.8)hd=Math.atan2(qx-gx,qz-gz)}
  if(!Number.isFinite(hd))hd=Math.PI;
  v.yaw=Number.isFinite(v.yaw)?lerpAngle(v.yaw,hd,1-Math.exp(-dt*(v.wasChase?2.2:40))):hd;
  let yaw=v.yaw+v.userYaw,dist=27*v.userZoom*(portrait?1.3:1),pitch=(portrait?27:23)*Math.PI/180,dx=Math.sin(yaw),dz=Math.cos(yaw);
  Lk.set(tg.x+dx*dist*.14,tg.y+1.9,tg.z+dz*dist*.14);P.set(tg.x-dx*dist*Math.cos(pitch),tg.y+dist*Math.sin(pitch),tg.z-dz*dist*Math.cos(pitch));
 }else{
  let tanV=Math.tan(cam.fov*Math.PI/360),W=v.w/t.s/UNIT,Hh=v.h/t.s/UNIT,D=Math.min(W/2/(tanV*aspect),Hh/2/tanV)*(v.mobile?1:.92);D=Math.max(26,Math.min(300,D));
  if(mode==='overview'){t={x:900,y:470,s:t.s};D=Math.max(96/(tanV*aspect),62/tanV)*.98}
  let e=(mode==='overview'?58:52)*Math.PI/180,gx=t.x/UNIT,gz=t.y/UNIT,yaw=0;if(mode==='overview'){gz+=4}
  if(mode==='overview'&&intro){v.introYaw=(v.introYaw||0)+dt*.07;yaw=Math.sin(v.introYaw)*.42;D*=.86;e*=.84}else v.introYaw=0;
  yaw+=v.userYaw;let gy=mode==='overview'?2.5:F.heightAt(gx,gz);
  Lk.set(gx,gy,gz);P.set(gx+Math.sin(yaw)*D*Math.cos(e),gy+D*Math.sin(e),gz+Math.cos(yaw)*D*Math.cos(e));
 }
 if(chase!==v.wasChase)v.modeAt=performance.now();v.wasChase=chase;let blend=Math.min(1,(performance.now()-(v.modeAt||0))/1400);
 let k=v.camInit?1-Math.exp(-dt*(chase?2.6+blend*9:dice?4.5:2.6)):1;v.camInit=true;
 let cp=v.cp||(v.cp=P.clone()),cl=v.cl||(v.cl=Lk.clone());cp.lerp(P,k);cl.lerp(Lk,k);
 {let gh=F.heightAt(cp.x,cp.z)+2.2;if(cp.y<gh)cp.y=gh}
 v.chaseK+=((chase?1:0)-v.chaseK)*(1-Math.exp(-dt*3));
 cam.position.copy(cp);cam.lookAt(cl);cam.aspect=aspect;let dd=cp.distanceTo(cl);cam.near=Math.max(.35,dd*.025);cam.far=Math.max(dd*8+500,1600);cam.fov=portrait&&!chase?52:44;cam.updateProjectionMatrix();
 {let fk=c.look.fogK||[1.6,30,7,380];c.scene.fog.near=dd*fk[0]+fk[1];c.scene.fog.far=dd*fk[2]+fk[3]}
 c.sky.position.copy(cp);
 // ombre nitide: la mappa delle ombre copre solo la zona inquadrata
 {let near=chase||dice,span=near?(v.mobile?48:58):Math.min(140,dd*.95+20),cx=cl.x,cz=cl.z,sh=v.shadowAt||(v.shadowAt={x:1e9,z:1e9,span:0,t:0}),now=performance.now();
  if((Math.hypot(cx-sh.x,cz-sh.z)>span*.16||Math.abs(span-sh.span)>span*.2)&&now-sh.t>300){sh.x=cx;sh.z=cz;sh.span=span;sh.t=now;let sc=c.sun.shadow.camera;sc.left=-span;sc.right=span;sc.top=span;sc.bottom=-span;sc.updateProjectionMatrix();c.sun.position.set(cx+c.sunDir.x*160,c.sunDir.y*160,cz+c.sunDir.z*160);c.sun.target.position.set(cx,0,cz);c.sun.target.updateMatrixWorld();c.sun.updateMatrixWorld();v.renderer.shadowMap.needsUpdate=true}}
 c.occ.uCam.value.copy(cp);c.occ.uTgt.value.copy(cl);c.occ.uOccR.value=chase||dice||v.chaseK>.3?6.5:0;c.occ.uTop.value=c.look.overviewTop&&!chase&&!dice&&dd>70?c.look.overviewTop:0;
 c.camDist=dd;
}

// ---------- pedine ed elementi HTML ----------
const ANCHORS='#starMarker,.stellar-extra-star,#bananaMarkers>*,#forkMarkers>*,#taxiLayer>*,#pawns>*,#boardFx>*';
/** Sposta pedine, etichette e veicoli HTML nel punto dello schermo dove cade la loro casella 3D. */
function syncAnchors(v){
 let c=v.c,F=c.field,island=v.world.querySelector('#island'),vec=v.vec||(v.vec=new v.T.Vector3()),cam=c.camera,shadows=0;if(!island)return;
 const zone=c.zone,zd=zoneData(v),zs=v.zoneScreen||(v.zoneScreen=new v.T.Vector3());
 const proj=(x,z,h)=>{vec.set(x,h,z).project(cam);return [(vec.x+1)/2*v.w,(1-vec.y)/2*v.h,vec.z]};
 for(let el of v.world.querySelectorAll(ANCHORS)){
  let x=0,y=0,e=el;while(e&&e!==island){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}if(e!==island)continue;
  let wx=x/UNIT,wz=y/UNIT,h=F.heightAt(wx,wz)+.14;
  let [sx,sy,z]=proj(wx,wz,h),[ex,ey]=proj(wx+6,wz,h),raw=Math.hypot(ex-sx,ey-sy)/60,kk=.5+(.72-.5)*v.chaseK,r=Math.max(.16,Math.min(1.25,raw*kk));
  if(zone&&el.parentElement?.id==='pawns'){let slot=zd?zd.index.get(el.dataset.id):undefined,want=slot!=null?1:0;el._zk=(el._zk||0)+(want-(el._zk||0))*(1-Math.exp(-(v.dtNow||.03)*5));if(el._zk<.002)el._zk=0;if(el._zk>0){let w=zone.slot(slot??el._zslot??0,zd?.n||el._zn||1);if(slot!=null){el._zslot=slot;el._zn=zd.n}zs.set(w[0],w[1],w[2]).project(cam);let zx=(zs.x+1)/2*v.w,zy=(1-zs.y)/2*v.h;zs.set(w[0]+1,w[1],w[2]).project(cam);let zr=Math.hypot((zs.x+1)/2*v.w-zx,(1-zs.y)/2*v.h-zy)/UNIT*(v.mobile?.42:.36),e2=el._zk*el._zk*(3-2*el._zk);sx+=(zx-sx)*e2;sy+=(zy-sy)*e2;z+=(zs.z-z)*e2;r+=(Math.max(.2,Math.min(1.5,zr))-r)*e2}}
  el.style.translate=`${(sx-x).toFixed(1)}px ${(sy-y).toFixed(1)}px`;el.style.scale=r.toFixed(3);el.style.visibility=z>1||z<-1?'hidden':'';
  if(el.parentElement?.id==='pawns'){el.style.setProperty('--b3d-inv',Math.max(.5,Math.min(4,(v.mobile?.72:.9)/r)).toFixed(3));el.style.zIndex=String(6+Math.round(sy/v.h*40));let sh=c.shadows[shadows++];if(sh){sh.visible=true;if(el._zk>.5&&zone){let w=zone.slot(el._zslot||0,el._zn||1);sh.position.set(w[0],w[1]+.06,w[2])}else sh.position.set(wx,h+.02,wz)}}
 }
 for(let i=shadows;i<c.shadows.length;i++)c.shadows[i].visible=false;
}

function frame(v,t,dt){
 let c=v.c;v.dtNow=dt;updateCamera(v,dt,t);c.zone.update(v,zoneData(v),t,dt);islandWind.value=t;c.time.value=t;
 for(let f of c.anim)f(t,dt,v);
 for(let tile of v.tiles)syncTile(v,tile,false,t);
 syncStars(v,t,dt);syncAnchors(v);
 v.post.render(c.scene,c.camera);
}

/** Trascinando in orizzontale si ruota la visuale; rotellina = zoom; doppio clic = visuale normale. */
function bindControls(v){
 let vp=v.viewport,drag=null;vp.classList.add('b3d-orbit');if(!vp.querySelector('.b3d-hint')){let h=document.createElement('div');h.className='b3d-hint';h.textContent=matchMedia('(pointer:coarse)').matches?'↔ Scorri per ruotare la visuale':'↔ Trascina per ruotare · rotellina per lo zoom';vp.append(h)}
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
 let ring=tile.ringBase+k*1.4+glow,halo=Math.min(.9,special*.34+k*.7+glow*.6)*(.85+.15*Math.sin(t*3+tile.i)),hs=1+k*.22+special*.05*Math.sin(t*2.4+tile.i);
 let key=(k*100|0)+'|'+(ring*50|0)+'|'+(halo*40|0)+'|'+(hs*60|0);if(!force&&key===tile.key)return;tile.key=key;
 const m=I.m,q=tile.q,sc=I.sc,col=I.col,p=tile.pos,r=tile.r,y=p[1]-k*.06;
 m.compose(I.v.set(p[0],y,p[2]),q,sc.set(r,1,r));I.cap.setMatrixAt(tile.i,m);I.ring.setMatrixAt(tile.i,m);
 m.compose(I.v.set(p[0],y-.02,p[2]),q,sc.set(r*hs,1,r*hs));I.halo.setMatrixAt(tile.i,m);
 I.ring.setColorAt(tile.i,col.copy(tile.ringCol).multiplyScalar(.55+ring));I.halo.setColorAt(tile.i,col.copy(tile.col).multiplyScalar(halo));
 for(let x of [I.cap,I.ring,I.halo])x.instanceMatrix.needsUpdate=true;I.ring.instanceColor.needsUpdate=I.halo.instanceColor.needsUpdate=true;
}
function shade(hex,k){let c=parseInt(hex.slice(1),16),r=c>>16,g=c>>8&255,b=c&255;const f=x=>Math.round(k>=0?x+(255-x)*k:x*(1+k));return '#'+((1<<24)|(f(r)<<16)|(f(g)<<8)|f(b)).toString(16).slice(1)}
function drawTile(c,tile,type,icon){
 let ctx=c.atlas.ctx,S=c.atlas.cell,col=tile.i%c.atlas.cols,row=Math.floor(tile.i/c.atlas.cols),x0=col*S,y0=row*S,cx=x0+S/2,cy=y0+S/2,color=TILE_COLORS[type]||'#4f8fc0';
 ctx.clearRect(x0,y0,S,S);
 // smalto lucido con bordo in ottone, come una piastrella incastonata nel selciato
 let g=ctx.createRadialGradient(cx-S*.16,cy-S*.2,S*.03,cx,cy,S*.5);g.addColorStop(0,shade(color,.45));g.addColorStop(.45,shade(color,.08));g.addColorStop(.85,color);g.addColorStop(1,shade(color,-.3));
 ctx.fillStyle=g;ctx.fillRect(x0,y0,S,S);
 ctx.lineWidth=S*.035;ctx.strokeStyle='rgba(255,255,255,.55)';ctx.setLineDash([S*.05,S*.04]);ctx.beginPath();ctx.arc(cx,cy,S*.4,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 let emoji=/\p{Extended_Pictographic}/u.test(icon);
 ctx.font=`900 ${S*(emoji?.46:.54)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`;
 ctx.shadowColor='rgba(0,0,0,.4)';ctx.shadowOffsetY=S*.02;ctx.shadowBlur=S*.03;ctx.fillStyle='#fff';ctx.fillText(icon||'•',cx,cy-S*.04);ctx.restore();
 ctx.save();ctx.font=`900 ${S*.19}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';let n=String(tile.i+1),bx=cx,by=cy+S*.33;
 ctx.fillStyle='rgba(16,22,40,.78)';ctx.beginPath();ctx.roundRect(bx-S*.17,by-S*.1,S*.34,S*.2,S*.1);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(n,bx,by+S*.008);ctx.restore();
 c.atlas.tex.needsUpdate=true;
 let sp=SPECIAL.has(type);tile.ringBase=sp?.5:.1;tile.special=sp&&type!=='start';tile.col.set(color);tile.ringCol.set(sp?'#ffe3a0':'#f2e6cf');tile.key='';
}

function zoneData(v){let raw=v.world.dataset.d12||'';if(raw===v.zdRaw)return v.zd;v.zdRaw=raw;if(!raw)return v.zd=null;let list=raw.split(';').map(s=>{let [id,st,val,rank,me,col]=s.split('|');return {id,st,val:+val,rank:+rank,me:me==='1',col:col||'#ffffff'}});return v.zd={list,n:list.length,index:new Map(list.map((e,i)=>[e.id,i]))}}

// ---------- stelle ----------
function syncStars(v,t,dt){
 let c=v.c,F=c.field,list=[],m=v.world.querySelector('#starMarker');
 const read=el=>{let x=parseFloat(el.style.getPropertyValue('--x')),y=parseFloat(el.style.getPropertyValue('--y'));return Number.isFinite(x)&&Number.isFinite(y)?[x*MAP_W/100/UNIT,y*MAP_H/100/UNIT]:null};
 if(m&&getComputedStyle(m).display!=='none'){let p=read(m);if(p)list.push(p)}
 for(let el of v.world.querySelectorAll('.stellar-extra-star')){let p=read(el);if(p)list.push(p)}
 c.stars.forEach((s,i)=>{let p=list[i];s.group.visible=!!p;if(!p)return;let target=[p[0],F.heightAt(p[0],p[1]),p[1]];
  if(!s.placed){s.group.position.set(...target);s.placed=true}else{let k=1-Math.exp(-dt*9);s.group.position.x+=(target[0]-s.group.position.x)*k;s.group.position.y+=(target[1]-s.group.position.y)*k;s.group.position.z+=(target[2]-s.group.position.z)*k}
  s.star.rotation.y=t*1.5+i;s.star.position.y=6.4+Math.sin(t*2.1+i)*.4;s.beam.material.opacity=.13+.04*Math.sin(t*1.5+i);s.ring.rotation.z=-t*.8;s.ring2.rotation.z=t*.5;s.glow.material.opacity=.55+.2*Math.sin(t*3+i)});
}

// ---------- costruzione della scena ----------
function buildScene(T,map,mobile){
 const scene=new T.Scene(),mats=new Map(),time={value:0};
 const occ={uCam:{value:new T.Vector3()},uTgt:{value:new T.Vector3()},uOccR:{value:0},uTop:{value:0}};
 const mat=(color,o={})=>{let key=(o.noOcc?'n':'')+color+'|'+(o.em||'')+'|'+(o.ei||0)+'|'+(o.rough??.82)+'|'+(o.flat?1:0)+'|'+(o.metal||0)+'|'+(o.side||0);if(!mats.has(key)){let m=new T.MeshStandardMaterial({color,roughness:o.rough??.82,metalness:o.metal||0,flatShading:!!o.flat,emissive:o.em||'#000000',emissiveIntensity:o.ei||0,side:o.side?T.DoubleSide:T.FrontSide});if(!o.noOcc)occlude(m,occ);mats.set(key,m)}return mats.get(key)};
 const W=worldOf(map),L=W.L,look=W.look;
 const field=L.buildField(mobile?.7:.5);
 const c={T,scene,mat,anim:[],stars:[],tiles:[],mobile,occ,field,time,mapId:map.id,look,L};
 // luci: sole caldo del primo pomeriggio
 const sunDir=new T.Vector3(...look.sunDir).normalize();c.sunDir=sunDir;
 scene.add(new T.HemisphereLight(...look.hemi));
 let sun=new T.DirectionalLight(...look.sun);sun.position.copy(sunDir).multiplyScalar(160);scene.add(sun,sun.target);c.sun=sun;
 sun.castShadow=true;let sc=sun.shadow.camera;sc.near=1;sc.far=420;sun.shadow.mapSize.set(mobile?1536:2048,mobile?1536:2048);sun.shadow.bias=-.00018;sun.shadow.normalBias=.18;
 let fill=new T.DirectionalLight(look.fill[0],look.fill[1]);fill.position.set(...look.fill[2]);scene.add(fill);
 let camera=new T.PerspectiveCamera(44,1.6,.5,1600);camera.position.set(90,120,170);camera.lookAt(90,0,45);c.camera=camera;
 scene.fog=new T.Fog(look.fog,200,700);
 c.shadows=[];{let cv=document.createElement('canvas');cv.width=cv.height=64;let g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'rgba(0,0,0,.5)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);let tx=new T.CanvasTexture(cv),geo=new T.PlaneGeometry(1.8,1.3);geo.rotateX(-Math.PI/2);let m=new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false});for(let i=0;i<8;i++){let sh=new T.Mesh(geo,m);sh.visible=false;sh.renderOrder=3;scene.add(sh);c.shadows.push(sh)}}
 const o={T,scene,c,mat,field,mobile,occ,occlude:m=>occlude(m,occ),time,anim:c.anim,L,W,look,rand:rng(1987),batch:makeBatch(T,scene,occ),puff:puffTexture(T),sunDir,foliage,shade};
 buildSky(o);
 buildTerrain(o);
 buildWalls(o);
 if(L.riverX)buildWater(o);
 buildRoads(o);
 buildTiles(o,map);
 buildStartZone(o,map);
 W.build(o,map);
 for(let i=0;i<4;i++)c.stars.push(buildStar(o));
 o.batch.flush();
 return c;
}

/** Oggetti tra la telecamera e la pedina diventano trasparenti a puntini (così i palazzi non coprono il gioco). */
export function occlude(m,occ){
 if(!occ||m.userData.occ)return m;m.userData.occ=true;let prev=m.onBeforeCompile,key=m.customProgramCacheKey;
 m.onBeforeCompile=function(sh,r){if(prev)prev.call(this,sh,r);Object.assign(sh.uniforms,occ);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vOccW;').replace('#include <project_vertex>',`#include <project_vertex>
  {vec4 ow=vec4(transformed,1.);
  #ifdef USE_INSTANCING
  ow=instanceMatrix*ow;
  #endif
  vOccW=(modelMatrix*ow).xyz;}`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vOccW;uniform vec3 uCam,uTgt;uniform float uOccR,uTop;').replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  if(uOccR>0.){vec3 ab=uTgt-uCam;float t=clamp(dot(vOccW-uCam,ab)/max(dot(ab,ab),1e-4),0.,1.);float d=length(vOccW-uCam-ab*t);float k=(1.-smoothstep(uOccR*.85,uOccR,d))*(1.-smoothstep(.8,.9,t))*step(uTgt.y-.6,vOccW.y);float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(k>dither*.98+.01)discard;}
  {float cd=length(vOccW-uCam);float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(uOccR>0.&&smoothstep(2.5,7.,cd)<dz)discard;
  if(uTop>0.&&dz<.72*smoothstep(uTop,uTop+4.,vOccW.y))discard;}`)};
 let base=key?key.call(m):'';m.customProgramCacheKey=()=>base+'|occ';m.needsUpdate=true;return m;
}

function rng(seed){let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}

const NOISE=`
float cHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(cHash(i),cHash(i+vec2(1,0)),f.x),mix(cHash(i+vec2(0,1)),cHash(i+vec2(1,1)),f.x),f.y);}
float cFbm(vec2 p){float v=0.,a=.5;for(int k=0;k<4;k++){v+=a*cNoise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
`;
export {NOISE};
/** Aggiunge la posizione nel mondo agli shader standard (vCW, vCN). */
export function worldVaryings(sh){
 sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCW;varying vec3 vCN;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n{vec4 iw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\niw=instanceMatrix*iw;\n#endif\niw=modelMatrix*iw;vCW=iw.xyz;vCN=normalize(mat3(modelMatrix)*objectNormal);}');
 sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCW;varying vec3 vCN;'+NOISE);
}

// ---------- cielo ----------
function buildSky(o){
 const {T,scene,c,sunDir,look}=o,night=look.sky==='night',ocean=look.sky==='ocean',room=look.sky==='room';
 let m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{sunDir:{value:sunDir},time:o.time,moonDir:{value:new T.Vector3(...(look.moonDir||[-.3,.42,-.85])).normalize()}},
  vertexShader:'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;gl_Position.z*=.99999;}',
  fragmentShader:`uniform vec3 sunDir,moonDir;uniform float time;varying vec3 vDir;${NOISE}
void main(){vec3 d=normalize(vDir);float h=d.y;
 ${room?`
 vec3 c=mix(vec3(.95,.86,.75),vec3(.99,.95,.9),smoothstep(-.1,.6,h));if(h<0.)c=mix(vec3(.95,.86,.75),vec3(.72,.5,.32),smoothstep(0.,.3,-h));
 `:ocean?`
 vec3 hor=vec3(.012,.15,.25),top=vec3(.2,.62,.78),c=mix(hor,top,pow(smoothstep(-.02,1.,h),1.3));
 if(h<0.)c=mix(hor,vec3(.004,.04,.07),smoothstep(0.,.35,-h));
 if(h>0.){vec2 uv=d.xz/(h+.06)*1.6+vec2(time*.035,time*.02);float r=cFbm(uv*1.4+vec2(0.,time*.08));float r2=cFbm(uv*3.1-vec2(time*.06,0.));
  float win=smoothstep(.45,.95,h);c+=vec3(.55,.92,1.)*win*(.25+1.1*pow(r*r2*2.,2.));
  float a=atan(d.z,d.x);float sh=pow(cNoise(vec2(a*16.,time*.12)),4.)*smoothstep(.02,.5,h)*(1.-smoothstep(.7,.98,h));c+=vec3(.25,.6,.7)*sh*.5;}
 `:night?`
 vec3 top=vec3(.025,.035,.11),hor=vec3(.16,.2,.42),c=mix(hor,top,pow(smoothstep(-.02,.75,h),.6));
 if(h<0.)c=mix(hor,vec3(.06,.08,.16),smoothstep(0.,.25,-h));
 float md=max(dot(d,moonDir),0.);float disc=smoothstep(.9985,.9992,md);
 vec3 mc=vec3(1.,.97,.86)*(1.-.25*cFbm(d.xy*140.));c=mix(c,mc*2.2,disc);c+=vec3(.55,.62,1.)*(pow(md,60.)*.5+pow(md,8.)*.12);
 if(h>0.){vec2 uv=vec2(atan(d.z,d.x)*60.,h*80.);vec2 id=floor(uv);float r=cHash(id);vec2 f=fract(uv)-.5-vec2(cHash(id+3.)-.5,cHash(id+7.)-.5)*.6;float st=step(.9,r)*smoothstep(.1,0.,length(f))*(.55+.45*sin(time*(1.+r*3.)+r*40.));c+=vec3(1.,.95,.85)*st*1.6*smoothstep(.02,.25,h)*(1.-disc);
  vec2 cu=d.xz/(h+.15)*1.2+vec2(time*.003,0.);float cl=smoothstep(.55,.9,cFbm(cu*1.2));c=mix(c,vec3(.22,.26,.45),cl*.5*smoothstep(0.,.2,h));
  float mw=smoothstep(.35,.0,abs(d.x*.7+d.z*.4-.1))*smoothstep(.0,.5,h)*cFbm(d.xz*6.);c+=vec3(.18,.16,.32)*mw*.5;}
 `:`
 vec3 top=vec3(.18,.45,.86),hor=vec3(.80,.90,.97),c=mix(hor,top,pow(smoothstep(-.02,.7,h),.55));
 if(h<0.)c=mix(hor,vec3(.55,.72,.82),smoothstep(0.,.2,-h));
 float sd=max(dot(d,sunDir),0.);c+=vec3(1.,.9,.7)*(pow(sd,600.)*6.+pow(sd,24.)*.28+pow(sd,4.)*.08);
 if(h>0.){vec2 uv=d.xz/(h+.12)*1.4+vec2(time*.004,0.);float cl=smoothstep(.5,.85,cFbm(uv*1.3)+.25*cFbm(uv*3.7));cl*=smoothstep(0.,.18,h);c=mix(c,mix(vec3(1.),vec3(.8,.85,.92),cFbm(uv*2.)*.6),cl*.75);}
 `}
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`});
 let sky=new T.Mesh(new T.SphereGeometry(900,32,16),m);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);c.sky=sky;
}

// ---------- terreno ----------
function buildTerrain(o){
 const {T,scene,field:F,L}=o,{nx,nz,res,x0,z0,H,dist}=F;
 let step=o.mobile?1:1,cols=Math.floor((nx-1)/step)+1,rows=Math.floor((nz-1)/step)+1;
 let g=new T.PlaneGeometry(1,1,cols-1,rows-1),pos=g.attributes.position,col=new Float32Array(pos.count*3);
 const tmp=new T.Color(),C=(h)=>new T.Color(h);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){let gx=Math.min(nx-1,i*step),gz=Math.min(nz-1,j*step),k=gz*nx+gx,v=j*cols+i,x=x0+gx*res,z=z0+gz*res,h=H[k];
  pos.setXYZ(v,x,h,z);
  o.W.ground(o,x,z,h,dist[k],tmp);
  col[v*3]=tmp.r;col[v*3+1]=tmp.g;col[v*3+2]=tmp.b}
 // indici ricostruiti per vertici in griglia (PlaneGeometry li ha già nell'ordine giusto per x/z)
 g.setAttribute('color',new T.BufferAttribute(col,3));
 g.computeVertexNormals();
 let m=detailTerrain(new T.MeshStandardMaterial({vertexColors:true,roughness:.95}));
 let mesh=new T.Mesh(g,m);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);o.terrain=mesh;
 // anello lontano: colline e mare fino all'orizzonte
 if(!o.look.noFar){let gg=new T.RingGeometry(150,900,64,6);gg.rotateX(-Math.PI/2);let p2=gg.attributes.position,cc=new Float32Array(p2.count*3);
  for(let k=0;k<p2.count;k++){let x=p2.getX(k)+90,z=p2.getZ(k)+40,r=Math.hypot(x-90,z-40),north=z<60?1:0,hh=north||!o.L.b0?(10+Math.max(0,60-z)*.12)*(.7+.3*Math.sin(x*.02))*sstep(150,260,r)+Math.sin(x*.013+z*.02)*8:-6;p2.setXYZ(k,x,hh,z);tmp.set(north||!o.L.b0?o.look.far[0]:o.look.far[1]).lerp(C(o.look.far[2]),sstep(250,700,r)*.6);cc[k*3]=tmp.r;cc[k*3+1]=tmp.g;cc[k*3+2]=tmp.b}
  gg.setAttribute('color',new T.BufferAttribute(cc,3));gg.computeVertexNormals();let fm=new T.Mesh(gg,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));scene.add(fm)}
}

// ---------- muri delle terrazze ----------
function buildWalls(o){
 const {T,scene,field:F,L,batch}=o;
 let stone=new T.MeshStandardMaterial({color:o.look.wall,roughness:.92});
 stone.onBeforeCompile=sh=>{worldVaryings(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 {float u=vCW.x+vCW.z*.35,v=vCW.y;float row=floor(v/.62);float off=mod(row,2.)*.55;vec2 cell=vec2(floor((u+off)/1.1),row);vec2 f=vec2(fract((u+off)/1.1),fract(v/.62));
  float mortar=smoothstep(.0,.06,f.x)*smoothstep(1.,.94,f.x)*smoothstep(0.,.08,f.y)*smoothstep(1.,.92,f.y);
  float tone=.82+.3*cHash(cell)+.08*cNoise(vCW.xz*3.+v);vec3 c=diffuseColor.rgb*tone;
  c=mix(c*.55,c,mortar);
  if(abs(vCN.y)<.5){float ivy=smoothstep(.58,.75,cFbm(vec2(u*.35,v*.5)+3.)+(1.-smoothstep(0.,2.6,fract(v/3.6)*3.6))*.0);float hang=smoothstep(.55,.7,cFbm(vec2(u*.6,1.))+(.0));c=mix(c,vec3(.24,.45,.2)*(.8+.4*cNoise(vCW.xz*4.+v*4.)),max(ivy*.85,0.));}
  diffuseColor.rgb=c;}`)};
 stone.customProgramCacheKey=()=>'cxl-wall';o.occlude(stone);
 let cap=o.mat('#e8dcc4',{rough:.7});
 const runs=[];
 for(const [fn,lo,hi,xa=-40,xb=220] of L.WALLS){let cur=null;
  for(let x=xa;x<=xb;x+=.5){let z=fn(x),ok=F.distAt(x,z)>5.6&&F.distAt(x,z-1.2)>5.6&&(!L.riverX||Math.abs(x-L.riverX(z))>L.RIVER_W+.3);
   if(ok){if(!cur){cur={pts:[],lo,hi};runs.push(cur)}cur.pts.push([x,z])}else cur=null}}
 for(const r of runs){if(r.pts.length<2)continue;let n=r.pts.length,pos=[],idx=[],capPos=[];
  for(let i=0;i<n;i++){let [x,z]=r.pts[i],[xa,za]=r.pts[Math.max(0,i-1)],[xb,zb]=r.pts[Math.min(n-1,i+1)],tx=xb-xa,tz=zb-za,l=Math.hypot(tx,tz)||1,nxv=-tz/l,nzv=tx/l; // normale verso sud (fuori)
   if(nzv<0){nxv=-nxv;nzv=-nzv}
   let top=r.hi+.32,bot=r.lo-1.2,ix=x-nxv*1.4,iz=z-nzv*1.4;
   pos.push(x,bot,z, x,top,z, ix,top,iz);}
  for(let i=0;i<n-1;i++){let a=i*3,b=(i+1)*3;idx.push(a,b,a+1, b,b+1,a+1, a+1,b+1,a+2, b+1,b+2,a+2)}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  let mesh=new T.Mesh(g,stone);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  // cimasa e ringhiera in cima al muro
  for(let i=0;i<n-1;i+=2){let [x,z]=r.pts[i],[x2,z2]=r.pts[Math.min(n-1,i+2)],ang=Math.atan2(z2-z,x2-x),len=Math.hypot(x2-x,z2-z);
   batch.add('box','#efe4cc',[(x+x2)/2,r.hi+.42,(z+z2)/2],[len+.05,.22,.7],-ang,{rough:.7});
   if(i%4===0)batch.add('box','#4a5a66',[x,r.hi+1.05,z-.15],[.09,1.1,.09],-ang,{metal:.5,rough:.4});}
  {let rp=[];for(let i=0;i<n;i+=2){let [x,z]=r.pts[i];rp.push(new T.Vector3(x,r.hi+1.55,z-.15))}if(rp.length>1){let tube=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(rp),rp.length*2,.06,5,false),o.mat('#4a5a66',{metal:.5,rough:.4}));tube.castShadow=true;scene.add(tube)}}
 }
}

// ---------- acqua: mare, fiume e cascate ----------
function waterMaterial(o,{deep='#1d6f9e',shallow='#4cc3d6',flow=0}={}){
 const {T}=o;let m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.08,metalness:.0,transparent:true,opacity:.92});
 m.onBeforeCompile=sh=>{worldVaryings(sh);sh.uniforms.uT=o.time;sh.uniforms.uDeep={value:new T.Color(deep)};sh.uniforms.uSh={value:new T.Color(shallow)};
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uT;uniform vec3 uDeep,uSh;').replace('#include <color_fragment>',`#include <color_fragment>
  {vec2 p=vCW.xz;${flow?'p.y-=uT*1.6;':'p+=vec2(uT*.3,uT*.12);'}float w=cFbm(p*.35)*.6+cFbm(p*1.3+vec2(uT*.4,0.))*.4;
   vec3 c=mix(uDeep,uSh,smoothstep(.3,.75,w));float sp=smoothstep(.72,.9,cFbm(p*2.2-uT*.5));c+=vec3(.9,.97,1.)*sp*.35;diffuseColor.rgb=c;}`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {vec2 p=vCW.xz*1.1+vec2(uT*.35,uT*.2);float e=.12;float h0=cFbm(p),hx=cFbm(p+vec2(e,0.)),hz=cFbm(p+vec2(0.,e));normal=normalize(normal+(mat3(viewMatrix)*vec3(-(hx-h0)/e*.35,0.,-(hz-h0)/e*.35)));}`)};
 m.customProgramCacheKey=()=>'cxl-water'+flow;return m;
}
function buildWater(o){
 const {T,scene,field:F,L}=o;
 // mare
 let seaG=new T.PlaneGeometry(1800,900,1,1);seaG.rotateX(-Math.PI/2);let sea=new T.Mesh(seaG,waterMaterial(o,{deep:'#17608f',shallow:'#3db4cf'}));sea.position.set(90,L.SEA_LEVEL,500);sea.receiveShadow=true;scene.add(sea);
 // fiume: nastri per ogni livello
 const seg=(z0,z1,y)=>{let pos=[],idx=[],n=Math.ceil((z1-z0)/.8);for(let i=0;i<=n;i++){let z=z0+(z1-z0)*i/n,x=L.riverX(z),w=L.RIVER_W+.5;pos.push(x-w,y,z,x+w,y,z)}for(let i=0;i<n;i++){let a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();let m=new T.Mesh(g,waterMaterial(o,{deep:'#1f7aa0',shallow:'#5fd0de',flow:1}));m.receiveShadow=true;scene.add(m);return m};
 const zb2=zFind(z=>z-L.b2(L.riverX(z))),zb1=zFind(z=>z-L.b1(L.riverX(z))),zb0=zFind(z=>z-L.b0(L.riverX(z)));
 seg(-30,zb2+.1,L.LEVELS[2]-1.1);seg(zb2-.1,zb1+.1,L.LEVELS[1]-1.1);seg(zb1-.1,zb0+2,L.SEA_LEVEL+.35);
 // cascate
 let fallM=new T.MeshStandardMaterial({color:'#ffffff',roughness:.2,transparent:true,opacity:.9,side:T.DoubleSide});
 fallM.onBeforeCompile=sh=>{worldVaryings(sh);sh.uniforms.uT=o.time;sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uT;').replace('#include <color_fragment>',`#include <color_fragment>
  {float s=cFbm(vec2(vCW.x*1.7,vCW.y*.5+uT*2.6));vec3 c=mix(vec3(.36,.72,.86),vec3(.95,.99,1.),smoothstep(.35,.75,s));diffuseColor.rgb=c;diffuseColor.a=.78+.2*s;}`)};fallM.customProgramCacheKey=()=>'cxl-fall';
 o.falls=[];
 for(const [zb,top,bot] of [[zb2,L.LEVELS[2]-1.05,L.LEVELS[1]-1.1],[zb1,L.LEVELS[1]-1.05,L.SEA_LEVEL+.35]]){let x=L.riverX(zb),w=L.RIVER_W+.5,g=new T.PlaneGeometry(w*2,top-bot,8,6);let p=g.attributes.position;for(let k=0;k<p.count;k++){let yy=p.getY(k),t=(yy+(top-bot)/2)/(top-bot);p.setZ(k,(1-t)*(1-t)*.9)}g.computeVertexNormals();let m=new T.Mesh(g,fallM);m.position.set(x,(top+bot)/2,zb+.15);scene.add(m);
  // schiuma alla base
  let fm=new T.Mesh(new T.CircleGeometry(1,20),new T.MeshBasicMaterial({map:o.puff,transparent:true,depthWrite:false,opacity:.85,color:'#ffffff'}));fm.rotation.x=-Math.PI/2;fm.scale.set(w*1.2,w*.7,1);fm.position.set(x,bot+.08,zb+1.4);scene.add(fm);
  o.anim.push(t=>{fm.scale.x=w*(1.15+.08*Math.sin(t*5));fm.material.opacity=.75+.15*Math.sin(t*7)})}
}
function zFind(f){let a=-40,b=130;for(let k=0;k<50;k++){let m=(a+b)/2;if(f(m)<0)a=m;else b=m}return (a+b)/2}

// ---------- strade ----------
function ribbonGeo(T,pts,hs,w,lift){let pos=[],uv=[],idx=[],n=pts.length,s=0;
 for(let i=0;i<n;i++){let a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz)||1,nx=-tz/l*w/2,nz=tx/l*w/2;if(i)s+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);let y=hs[i]+lift;
  pos.push(pts[i][0]+nx,y,pts[i][1]+nz,pts[i][0]-nx,y,pts[i][1]-nz);uv.push(0,s,1,s)}
 for(let i=0;i<n-1;i++){let a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
function buildRoads(o){
 const {T,scene,field:F}=o;
 const paver=new T.MeshStandardMaterial({color:'#e9d6b0',roughness:.86,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 paver.onBeforeCompile=sh=>{worldVaryings(sh);sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vRU;').replace('#include <uv_vertex>','#include <uv_vertex>\nvRU=uv;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vRU;').replace('#include <color_fragment>',`#include <color_fragment>
  {float u=vRU.x,s=vRU.y;vec3 c=diffuseColor.rgb;
   // mattoncini a spina di pesce al centro, cordoli in pietra ai lati
   vec2 q=vec2(u*6.,s*1.6);float row=floor(q.y);float off=mod(row,2.)*.5;vec2 f=vec2(fract(q.x+off),fract(q.y));vec2 id=vec2(floor(q.x+off),row);
   float m=smoothstep(0.,.07,f.x)*smoothstep(1.,.93,f.x)*smoothstep(0.,.1,f.y)*smoothstep(1.,.9,f.y);
   float tone=.86+.22*cHash(id)+.06*cNoise(vCW.xz*.7);vec3 brick=c*tone*mix(vec3(1.),vec3(1.05,.93,.84),step(.72,cHash(id+5.)));
   c=mix(brick*.62,brick,m);
   #ifdef CXL_MAT
   {float n1=cNoise(vCW.xz*2.3)*.5+cNoise(vCW.xz*9.)*.5;c=diffuseColor.rgb*(.88+.2*n1);
    float dash=step(.5,fract(s*.16))*smoothstep(.035,.02,abs(u-.5));float side=smoothstep(.03,.015,abs(u-.19))+smoothstep(.03,.015,abs(u-.81));c=mix(c,vec3(.97,.96,.92),max(dash,side)*.95);}
   #endif
   #ifdef CXL_STONE
   {vec2 p=vCW.xz*.75;vec2 i2=floor(p),f2=fract(p);float d1=8.,d2=8.;vec2 cid=vec2(0);
    for(int yy=-1;yy<=1;yy++)for(int xx=-1;xx<=1;xx++){vec2 g=vec2(xx,yy),oo=vec2(cHash(i2+g),cHash(i2+g+19.3))*.8+.1;float dd=length(g+oo-f2);if(dd<d1){d2=d1;d1=dd;cid=i2+g;}else if(dd<d2)d2=dd;}
    float ed=smoothstep(.03,.18,d2-d1);vec3 st=diffuseColor.rgb*(.8+.3*cHash(cid));vec3 moss=vec3(.2,.34,.2)*(.8+.4*cNoise(vCW.xz*2.));
    c=mix(mix(moss,st*.45,.3),st,ed);c=mix(c,moss,smoothstep(.6,.8,cFbm(vCW.xz*.4))*(1.-ed)*.8);}
   #endif
   float edge=smoothstep(.13,.1,u)+smoothstep(.87,.9,u);
   #ifdef CXL_MAT
   c=mix(c,mix(vec3(.96,.3,.32),vec3(.97,.96,.93),step(.5,fract(s*.25))),edge);
   #else
   c=mix(c,vec3(.78,.76,.72)*(.9+.15*cNoise(vec2(s*3.,u*9.))),edge);
   #endif
   float gut=smoothstep(.1,.115,u)*smoothstep(.13,.115,u)+smoothstep(.87,.885,u)*smoothstep(.9,.885,u);c*=1.-gut*.45;
   c*=.92+.1*cFbm(vCW.xz*.25);
   diffuseColor.rgb=c;}`)};paver.customProgramCacheKey=()=>'cxl-road'+o.look.road;if(o.look.road==='stone'){paver.defines={CXL_STONE:''};paver.color.set(o.look.roadColor||'#b9ab94')}if(o.look.road==='mat'){paver.defines={CXL_MAT:''};paver.color.set(o.look.roadColor||'#5b606c')}
 const curb=new T.MeshStandardMaterial({color:o.look.curb||'#a9a39a',roughness:.9,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 F.roads.forEach((r,k)=>{let pts=r.pts,hs=r.h;let g=ribbonGeo(T,pts,hs,5.2,.07),m=new T.Mesh(g,paver);m.receiveShadow=true;m.renderOrder=1;scene.add(m);
  let g2=ribbonGeo(T,pts,hs,6.2,.035),m2=new T.Mesh(g2,curb);m2.receiveShadow=true;scene.add(m2)});
 o.roadsBuilt=true;
}

// ---------- caselle ----------
function buildTiles(o,map){
 const {T,scene,c,field:F,L}=o,S=128,cols=16,n=map.tiles.length,rows=Math.ceil(n/cols);
 let cv=document.createElement('canvas');cv.width=S*cols;cv.height=S*rows;let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 c.atlas={ctx:cv.getContext('2d'),cell:S,cols,rows,tex};
 let r0=1.85;
 let capGeo=new T.CylinderGeometry(r0,r0,.12,40,1,false),ringGeo=new T.TorusGeometry(r0+.12,.14,8,48),haloGeo=new T.RingGeometry(r0+.25,r0+1.1,40),baseGeo=new T.CylinderGeometry(r0+.36,r0+.42,.16,40);
 ringGeo.rotateX(-Math.PI/2);haloGeo.rotateX(-Math.PI/2);capGeo.translate(0,.06,0);ringGeo.translate(0,.08,0);baseGeo.translate(0,.02,0);
 {let uv=capGeo.attributes.uv,pp=capGeo.attributes.position,nn=capGeo.attributes.normal;for(let k=0;k<uv.count;k++){if(nn.getY(k)<.5){uv.setXY(k,.5/cols,1-.5/rows);continue}let x=pp.getX(k)/r0,z=pp.getZ(k)/r0;uv.setXY(k,(.5+x*.5)/cols,1-(.5+z*.5)/rows)}}
 let off=new Float32Array(n*2);for(let i=0;i<n;i++){off[i*2]=(i%cols)/cols;off[i*2+1]=-Math.floor(i/cols)/rows}capGeo.setAttribute('aOff',new T.InstancedBufferAttribute(off,2));
 let capMat=new T.MeshStandardMaterial({map:tex,roughness:.3,metalness:.05,emissive:'#ffffff',emissiveMap:o.look.tileGlow?tex:null,emissiveIntensity:o.look.tileGlow||0,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-8});capMat.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aOff;').replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv+=aOff;\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv+=aOff;\n#endif')};capMat.customProgramCacheKey=()=>'cxl-cap';
 const I=c.inst={m:new T.Matrix4(),sc:new T.Vector3(),v:new T.Vector3(),col:new T.Color(),
  base:new T.InstancedMesh(baseGeo,new T.MeshStandardMaterial({color:'#8d877c',roughness:.8,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-6}),n),
  cap:new T.InstancedMesh(capGeo,capMat,n),
  ring:new T.InstancedMesh(ringGeo,new T.MeshStandardMaterial({color:'#ffffff',metalness:.8,roughness:.28,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-8}),n),
  halo:new T.InstancedMesh(haloGeo,new T.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),n)};
 I.base.receiveShadow=I.cap.receiveShadow=I.ring.castShadow=true;
 for(let k of ['base','cap','ring','halo']){I[k].frustumCulled=false;scene.add(I[k]);if(k==='ring'||k==='halo')I[k].setColorAt(0,I.col.set('#ffffff'))}
 const up=new T.Vector3(0,1,0);
 L.TILE_POS.forEach(([x,z],i)=>{let type=map.tiles[i],r=type==='start'?1.15:1;
  // la casella segue la pendenza della strada (rampe tra le terrazze)
  let e=1.6,hx=(F.roadH(x+e,z)-F.roadH(x-e,z))/(2*e),hz=(F.roadH(x,z+e)-F.roadH(x,z-e))/(2*e),nrm=new T.Vector3(-hx,1,-hz).normalize(),q=new T.Quaternion().setFromUnitVectors(up,nrm);
  let y=F.roadH(x,z)+.09,pos=[x,y,z];I.m.compose(I.v.set(x,y,z),q,I.sc.set(r,1,r));I.base.setMatrixAt(i,I.m);
  c.tiles.push({i,type,pos,r,q,col:new T.Color(),ringCol:new T.Color(),ringBase:.1})});
}

// ---------- piazza-molo della partenza con il D12 ----------
function buildStartZone(o,map){
 const {T,scene,c,field:F,L}=o,Z=L.START_ZONE,R=Z.r,cx=Z.x,cz=Z.z,top=(L.ZONE_TOP??L.LEVELS[0])+.35,S0=L.TILE_POS[map.start||0];
 const g=new T.Group();g.position.set(cx,0,cz);scene.add(g);
 const M=(col,op)=>o.mat(col,Object.assign({noOcc:true},op||{}));
 let low=L.SEA_LEVEL??0;for(let k=0;k<16;k++)low=Math.min(low,F.heightAt(cx+Math.cos(k/16*Math.PI*2)*(R+.9),cz+Math.sin(k/16*Math.PI*2)*(R+.9)));let bh=top-low+4;let base=new T.Mesh(new T.CylinderGeometry(R+.5,R+.9,bh,56),M(o.look.zone.stone,{rough:.9}));base.position.y=top-bh/2-.08;base.castShadow=base.receiveShadow=true;g.add(base);
 let band=new T.Mesh(new T.CylinderGeometry(R+.56,R+.56,.5,56,1,true),M('#7b6d55'));band.position.y=low+.25;band.visible=L.SEA_LEVEL!=null;g.add(band);
 // pavimento a mosaico: rosa dei venti con la stella
 let cv=document.createElement('canvas');cv.width=cv.height=1024;let x2=cv.getContext('2d');x2.translate(512,512);
 x2.fillStyle=o.look.zone.floor;x2.beginPath();x2.arc(0,0,512,0,Math.PI*2);x2.fill();
 for(let k=0;k<48;k++){x2.fillStyle=k%2?'#e4d2ad':'#f4ead3';x2.beginPath();x2.moveTo(0,0);x2.arc(0,0,500,k/48*Math.PI*2,(k+1)/48*Math.PI*2);x2.closePath();x2.fill()}
 const cols=['#ff6f91','#ffb13d','#ffd94a','#5fd08a','#4fb6f0','#9b7cf0'];
 x2.lineWidth=26;for(let k=0;k<6;k++){x2.strokeStyle=cols[k];x2.beginPath();x2.arc(0,0,452,k/6*Math.PI*2+.03,(k+1)/6*Math.PI*2-.03);x2.stroke()}
 x2.lineWidth=6;x2.strokeStyle='#b8955a';x2.beginPath();x2.arc(0,0,430,0,Math.PI*2);x2.stroke();x2.beginPath();x2.arc(0,0,478,0,Math.PI*2);x2.stroke();
 for(let k=0;k<8;k++){let a=k*Math.PI/4-Math.PI/2,l=k%2?250:380;x2.fillStyle=k%2?'#c9a86a':'#2d5f8f';x2.beginPath();x2.moveTo(Math.cos(a)*l,Math.sin(a)*l);x2.lineTo(Math.cos(a+.35)*80,Math.sin(a+.35)*80);x2.lineTo(0,0);x2.lineTo(Math.cos(a-.35)*80,Math.sin(a-.35)*80);x2.closePath();x2.fill()}
 x2.fillStyle='#fff6dc';x2.beginPath();x2.arc(0,0,150,0,Math.PI*2);x2.fill();x2.lineWidth=12;x2.strokeStyle='#e5b54a';x2.stroke();
 x2.fillStyle='#ffc93a';x2.beginPath();for(let k=0;k<10;k++){let a=-Math.PI/2+k*Math.PI/5,r2=k%2?50:118;x2.lineTo(Math.cos(a)*r2,Math.sin(a)*r2)}x2.closePath();x2.fill();x2.lineWidth=8;x2.strokeStyle='#b67a10';x2.stroke();
 x2.fillStyle='#7a4a12';x2.font='900 54px system-ui,sans-serif';x2.textAlign='center';x2.textBaseline='middle';x2.fillText('D12',0,200);
 let ft=new T.CanvasTexture(cv);ft.colorSpace=T.SRGBColorSpace;ft.anisotropy=8;let fg=new T.CircleGeometry(R+.3,72);fg.rotateX(-Math.PI/2);let floor=new T.Mesh(fg,new T.MeshStandardMaterial({map:ft,roughness:.6}));floor.position.y=top;floor.receiveShadow=true;g.add(floor);
 // balaustra in pietra con colonnine (aperta verso il lungomare)
 let toLand=Math.atan2(S0[0]-cx,S0[1]-cz);
 for(let k=0;k<44;k++){let a=k/44*Math.PI*2,d=Math.abs(((a-toLand+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI);if(d<.42)continue;let px=Math.sin(a)*(R+.15),pz=Math.cos(a)*(R+.15);
  o.batch.add('cyl','#f3ead6',[cx+px,top+.42,cz+pz],[.13,.84,.13],0,{noOcc:true,rough:.6});
  if(k%4===0){o.batch.add('box','#efe4cc',[cx+px,top+.55,cz+pz],[.42,1.1,.42],a,{noOcc:true,rough:.6});o.batch.add('ball','#fff1b8',[cx+px,top+1.32,cz+pz],[.22,.22,.22],0,{noOcc:true,em:'#ffd36a',ei:1.6})}}
 {let rail=new T.Mesh(new T.TorusGeometry(R+.15,.12,6,90,Math.PI*2-.84),M('#efe4cc',{rough:.6}));rail.rotation.x=-Math.PI/2;rail.rotation.z=toLand-Math.PI/2+.42+Math.PI;rail.position.y=top+.88;rail.castShadow=true;g.add(rail)}
 // passerella verso la casella del via
 {let pts=[],hs=[],ex=cx+Math.sin(toLand)*(R-.4),ez=cz+Math.cos(toLand)*(R-.4);for(let k=0;k<=14;k++){let t=k/14;let x=ex+(S0[0]-ex)*t,z=ez+(S0[1]-ez)*t;pts.push([x,z]);hs.push(Math.max(top-.05,F.heightAt(x,z)))}
  let m=new T.Mesh(ribbonGeo(T,pts,hs,3.2,.04),M('#d9c7a2',{rough:.85}));m.receiveShadow=true;scene.add(m);let m2=new T.Mesh(ribbonGeo(T,pts,hs.map(h=>h-.02),3.8,.02),M('#8f846f'));scene.add(m2)}
 // arco PARTENZA sul lato del mare
 {let ag=new T.Group();ag.position.set(Math.sin(toLand)*(R-.3),top,Math.cos(toLand)*(R-.3));ag.rotation.y=toLand+Math.PI;g.add(ag);let hw=R*.82;
  for(let sx of [-1,1]){let p=new T.Mesh(new T.CylinderGeometry(.3,.38,6.4,14),M('#f6f0e2',{rough:.4}));p.position.set(sx*hw,3.2,0);p.castShadow=true;ag.add(p);let cap2=new T.Mesh(new T.BoxGeometry(.9,.5,.9),M('#e5b54a',{rough:.35,metal:.4}));cap2.position.set(sx*hw,6.5,0);ag.add(cap2);let b=new T.Mesh(new T.SphereGeometry(.5,16,12),M('#ffe27a',{em:'#ffb300',ei:1.3,rough:.3}));b.position.set(sx*hw,7.1,0);ag.add(b)}
  let arc=new T.Mesh(new T.TorusGeometry(hw,.24,10,48,Math.PI),M('#ff5f8f',{rough:.45}));arc.position.y=6.4;arc.scale.y=.3;arc.castShadow=true;ag.add(arc);
  let sv=document.createElement('canvas');sv.width=512;sv.height=128;let sx=sv.getContext('2d');let sg=sx.createLinearGradient(0,0,0,128);sg.addColorStop(0,o.look.zone.sign[0]);sg.addColorStop(1,o.look.zone.sign[1]);sx.fillStyle=sg;sx.beginPath();sx.roundRect(6,6,500,116,40);sx.fill();sx.lineWidth=8;sx.strokeStyle='#ffd97a';sx.stroke();sx.fillStyle='#fff3c2';sx.font='900 60px system-ui,sans-serif';sx.textAlign='center';sx.textBaseline='middle';sx.fillText('★ PARTENZA ★',256,68);
  let st=new T.CanvasTexture(sv);st.colorSpace=T.SRGBColorSpace;let sign=new T.Mesh(new T.PlaneGeometry(hw*1.5,hw*1.5/4),new T.MeshStandardMaterial({map:st,emissive:'#ffffff',emissiveMap:st,emissiveIntensity:.3,transparent:true}));sign.position.set(0,6.75,.1);ag.add(sign);let back=sign.clone();back.rotation.y=Math.PI;back.position.z=-.1;ag.add(back)}
 // bandierine
 let flags=[];for(let k=0;k<8;k++){let a=toLand+(k<4?-1:1)*(.75+(k%4)*.32),px=Math.sin(a)*(R+.15),pz=Math.cos(a)*(R+.15);let pole=new T.Mesh(new T.CylinderGeometry(.06,.08,3.4,6),M('#f6f1e4'));pole.position.set(px,top+1.7,pz);g.add(pole);let fl=new T.Mesh(new T.PlaneGeometry(1.1,.68),new T.MeshStandardMaterial({color:cols[k%cols.length],side:T.DoubleSide,roughness:.7}));fl.geometry.translate(.55,0,0);fl.position.set(px,top+3.05,pz);g.add(fl);flags.push(fl)}
 o.anim.push(t=>{flags.forEach((f,i)=>{f.rotation.y=Math.sin(t*2.4+i)*.5+.8;f.scale.x=.85+.15*Math.sin(t*3.1+i*2)})});
 // dadi a 12 facce sopra le pedine
 const numTex=new Map(),numTx=(val,rank,me)=>{let key=val+'|'+rank+'|'+(me?1:0);if(numTex.has(key))return numTex.get(key);let cv2=document.createElement('canvas');cv2.width=256;cv2.height=160;let q=cv2.getContext('2d');q.translate(128,80);
  q.fillStyle=rank===1?'#ffcf3d':'#ffffff';q.strokeStyle=rank===1?'#9a5b00':'#2b3f75';q.lineWidth=9;q.beginPath();for(let k=0;k<5;k++){let a=-Math.PI/2+k*Math.PI*2/5;q.lineTo(Math.cos(a)*62,Math.sin(a)*62+6)}q.closePath();q.fill();q.stroke();
  q.fillStyle=rank===1?'#5a3300':'#1d2b63';q.font='1000 64px system-ui,sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText(String(val),0,14);
  if(rank){q.fillStyle=rank===1?'#ff5f8f':'#3f6fd0';q.beginPath();q.roundRect(40,-74,82,52,22);q.fill();q.fillStyle='#fff';q.font='900 36px system-ui,sans-serif';q.fillText(rank+'°',81,-46)}
  let tx=new T.CanvasTexture(cv2);tx.colorSpace=T.SRGBColorSpace;numTex.set(key,tx);return tx};
 const dGeo=new T.DodecahedronGeometry(.9,0),dice=[];
 for(let i=0;i<8;i++){let d=new T.Group();d.visible=false;scene.add(d);let m=new T.Mesh(dGeo,new T.MeshStandardMaterial({color:'#ffffff',roughness:.28,metalness:.05,emissive:'#000000',flatShading:true}));m.castShadow=true;d.add(m);
  let edges=new T.LineSegments(new T.EdgesGeometry(dGeo),new T.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.9,toneMapped:false}));m.add(edges);
  let sp=new T.Sprite(new T.SpriteMaterial({transparent:true,depthTest:false,toneMapped:false}));sp.scale.set(2.6,1.62,1);sp.position.y=1.9;sp.visible=false;sp.renderOrder=5;d.add(sp);
  let ring=new T.Mesh(new T.RingGeometry(1.3,1.7,40),new T.MeshBasicMaterial({color:'#ffe27a',transparent:true,opacity:0,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));ring.rotation.x=-Math.PI/2;scene.add(ring);
  dice.push({g:d,m,sp,ring,k:0,spin:new T.Vector3(1.7+i*.3,2.3,1.1+i*.2),land:0,key:''})}
 // posti delle pedine: file parallele all'arco, rivolte verso la telecamera (lato terra)
 const fx=Math.cos(toLand),fz=-Math.sin(toLand),bx=Math.sin(toLand),bz=Math.cos(toLand);
 const slot=(i,n)=>{let per=n<=4?n:Math.ceil(n/2),row=Math.floor(i/per),inRow=row?n-per:per,col=i-row*per,gap=Math.min(2.5,(R*1.6)/Math.max(1,inRow-1||1)),a=(col-(inRow-1)/2)*gap,b=n<=4?.4:row?1.6:-.9;if(inRow===1)a=0;return [cx+fx*a+bx*b,top,cz+fz*a+bz*b]};
 const col=new T.Color();
 c.zone={center:[cx,top,cz],top,R,camDist:Math.max(22,R*4.4),slot,dir:toLand,
  update(v,zd,t,dt){let n=zd?.n||0;dice.forEach((d,i)=>{let e=zd?.list[i];d.g.visible=!!e;d.ring.visible=!!e;if(!e)return;let w=slot(i,n),hh=v.mobile?4.2:3.9;d.g.position.set(w[0],w[1]+hh+(e.st==='w'?Math.sin(t*2.2+i)*.25:e.st==='s'?Math.abs(Math.sin(t*9))*.9+.4:0),w[2]);
   d.m.material.color.set(e.col).lerp(col.set('#ffffff'),e.st==='w'?.55:.3);col.set(e.me&&e.st==='w'?'#ffb52e':'#000000');d.m.material.emissive.copy(col);d.m.material.emissiveIntensity=e.me&&e.st==='w'?.35+.3*Math.sin(t*6):0;
   if(e.st==='w'){d.m.rotation.x+=dt*.6;d.m.rotation.y+=dt*.9;d.g.scale.setScalar(e.me?1+.08*Math.sin(t*6):1)}else if(e.st==='s'){d.m.rotation.x+=dt*d.spin.x*5;d.m.rotation.y+=dt*d.spin.y*5;d.m.rotation.z+=dt*d.spin.z*4;d.g.scale.setScalar(1.1)}else d.g.scale.setScalar(1);
   let key=e.st==='v'?e.val+'|'+e.rank:'';if(key!==d.key){d.key=key;d.land=t;if(key){d.sp.material.map=numTx(e.val,e.rank,e.me);d.sp.material.needsUpdate=true}d.sp.visible=!!key}
   if(d.sp.visible){let a=Math.min(1,(t-d.land)*4),s=a<1?.4+.75*Math.sin(a*Math.PI*.5)+.25*Math.sin(a*Math.PI):1;d.sp.scale.set(2.6*s,1.62*s,1)}
   d.ring.position.set(w[0],w[1]+.04,w[2]);d.ring.material.color.set(e.rank===1?'#ffd34d':e.me?'#ffb52e':'#ffffff');d.ring.material.opacity=e.rank===1?.75+.2*Math.sin(t*5):e.me&&e.st==='w'?.45+.35*Math.sin(t*6):e.st==='v'?.25:.12;d.ring.scale.setScalar(e.rank===1?1.15+.08*Math.sin(t*5):1)})}};
}

// ---------- stella ----------
function buildStar(o){
 const {T,scene}=o;let g=new T.Group();g.visible=false;scene.add(g);
 let sh=new T.Shape();for(let k=0;k<10;k++){let a=Math.PI/2+k*Math.PI/5,r=k%2?.62:1.45;k?sh.lineTo(Math.cos(a)*r,Math.sin(a)*r):sh.moveTo(Math.cos(a)*r,Math.sin(a)*r)}sh.closePath();
 let geo=new T.ExtrudeGeometry(sh,{depth:.38,bevelEnabled:true,bevelThickness:.22,bevelSize:.16,bevelSegments:2});geo.center();
 let star=new T.Mesh(geo,new T.MeshStandardMaterial({color:'#ffd23f',emissive:'#ffb300',emissiveIntensity:.9,metalness:.55,roughness:.22}));star.castShadow=true;g.add(star);
 let glow=new T.Sprite(new T.SpriteMaterial({map:o.puff,color:'#ffe38a',transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));glow.scale.set(5.5,5.5,1);glow.position.y=6.4;g.add(glow);
 let beam=new T.Mesh(new T.CylinderGeometry(.9,1.6,60,24,1,true),new T.MeshBasicMaterial({color:'#ffe9a0',transparent:true,opacity:.14,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false}));beam.position.y=30;g.add(beam);
 let ped=new T.Mesh(new T.CylinderGeometry(1.05,1.35,.5,24),o.mat('#f4ecd8',{noOcc:true,rough:.5}));ped.position.y=.25;ped.castShadow=true;g.add(ped);
 let ring=new T.Mesh(new T.TorusGeometry(2.5,.07,6,64),new T.MeshBasicMaterial({color:'#ffe27a',toneMapped:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.2;g.add(ring);
 let ring2=new T.Mesh(new T.RingGeometry(2.7,3.3,48,1,0,Math.PI*1.4),new T.MeshBasicMaterial({color:'#fff2b0',transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide}));ring2.rotation.x=-Math.PI/2;ring2.position.y=.18;g.add(ring2);
 return {group:g,star,glow,beam,ring,ring2,placed:false};
}

// ---------- batch di oggetti instanziati ----------
function makeBatch(T,scene,occ){
 const geos={box:new T.BoxGeometry(1,1,1),boxB:(()=>{let g=new T.BoxGeometry(1,1,1);g.translate(0,.5,0);return g})(),ball:new T.SphereGeometry(1,12,9),ico:new T.IcosahedronGeometry(1,1),cone:new T.ConeGeometry(1,1,8),cone4:new T.ConeGeometry(1,1,4),cyl:new T.CylinderGeometry(1,1,1,12),cyl6:new T.CylinderGeometry(1,1,1,6),torus:new T.TorusGeometry(1,.2,6,20),
  prism:(()=>{let sh=new T.Shape();sh.moveTo(-.5,0);sh.lineTo(.5,0);sh.lineTo(0,1);sh.closePath();let g=new T.ExtrudeGeometry(sh,{depth:1,bevelEnabled:false});g.translate(0,0,-.5);return g})()};
 const groups=new Map(),dummy=new T.Object3D(),col=new T.Color();
 return {geos,
  add(geo,color,p,s=[1,1,1],ry=0,o={}){let key=geo+'|'+(o.em?o.em+o.ei:'')+'|'+(o.foliage||'')+'|'+(o.flat?1:0)+'|'+(o.noShadow?1:0)+'|'+(o.metal||0)+'|'+(o.noOcc?1:0)+'|'+(o.rough??'')+'|'+(o.mat?o.mat.uuid:'');let gr=groups.get(key);if(!gr){gr={geo,o,items:[]};groups.set(key,gr)}gr.items.push([p,s,ry,color,o.rx||0,o.rz||0])},
  flush(){for(let gr of groups.values()){let o=gr.o,m=o.mat?o.mat:o.em?new T.MeshStandardMaterial({color:'#ffffff',emissive:o.em,emissiveIntensity:o.ei??1,roughness:.5}):new T.MeshStandardMaterial({color:'#ffffff',roughness:o.rough??(o.metal?.35:.82),metalness:o.metal||0,flatShading:!!o.flat});
   if(o.foliage&&!o.mat)foliage(m,{sway:o.foliage,fade:false});if(!o.noOcc&&!o.mat)occlude(m,occ);
   let im=new T.InstancedMesh(geos[gr.geo]||gr.geo,m,gr.items.length);gr.items.forEach(([p,s,ry,c,rx,rz],k)=>{dummy.position.set(p[0],p[1],p[2]);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(s[0],s[1],s[2]);dummy.updateMatrix();im.setMatrixAt(k,dummy.matrix);im.setColorAt(k,col.set(c))});
   im.castShadow=!o.noShadow;im.receiveShadow=true;scene.add(im)}groups.clear()}};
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

function cityGround(o,x,z,h,d,tmp){
 const L=o.L,G=cityGround.c||(cityGround.c={grassA:new o.T.Color('#78b55a'),grassB:new o.T.Color('#8cc565'),grassC:new o.T.Color('#5f9e4f'),soil:new o.T.Color('#a58a63'),sand:new o.T.Color('#e2d2a4'),stone:new o.T.Color('#b9b2a2'),park:new o.T.Color('#5fae4c'),dry:new o.T.Color('#9fbd6a')});
 let n=Math.sin(x*.21+z*.13)*.5+Math.sin(x*.057-z*.09)*.5;
 tmp.copy(G.grassA).lerp(G.grassB,.5+.5*n);if(z<L.b2(x)-1)tmp.lerp(G.grassC,.25);
 if(Math.hypot((x-L.PARK.x)/L.PARK.rx,(z-L.PARK.z)/L.PARK.rz)<1.1)tmp.lerp(G.park,.6);
 if(z<-8)tmp.lerp(G.dry,Math.min(.5,(-8-z)*.02));
 if(d<4.6)tmp.lerp(G.stone,1-sstep(3.6,4.6,d));
 let sea=z-L.b0(x);if(sea>-3)tmp.lerp(G.sand,sstep(-3,-.5,sea));if(h<L.SEA_LEVEL-.3)tmp.lerp(G.sand,.7);
 let rd=Math.abs(x-L.riverX(z));if(rd<L.RIVER_W+1.8&&z>-30&&z<L.b0(x))tmp.lerp(G.soil,sstep(L.RIVER_W+1.8,L.RIVER_W,rd)*.8);
}
export {waterMaterial,ribbonGeo};
