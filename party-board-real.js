// Star Party — mappe Party "realistiche" con visuale alle spalle del personaggio.
// Per ora: Star City XL (città vera con palazzi, marciapiedi, parchi e lungomare) e Alberi Zzzz (bosco notturno).
// Solo grafica: caselle, sentieri e regole restano quelli della mappa originale.
import {ground,MAP_W,MAP_H,SIN,UNIT} from './party-board-geo.js';
import {THEMES,H,N,mix,sstep,ell,rrect,segD,HILL,G,scatter,free,roundTree,pine,rock,lamp,flowerPatch,mushroom,label,canvasTex,fireflies,palm,smoke} from './party-board-themes.js';

const TAU=Math.PI*2;
const lerp=(a,b,t)=>a+(b-a)*t;

/** Facciate procedurali: finestre, vetrate e vetrine calcolate nello shader (un solo materiale per tutti i palazzi). */
function facadeMaterial(o,{night=0,base=.7}={}){
 const T=o.T;let m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.8,metalness:.04});
 m.customProgramCacheKey=()=>'pb-facade-'+night;
 m.onBeforeCompile=sh=>{sh.uniforms.uNight={value:night};sh.uniforms.uBase={value:base};
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFW;varying vec3 vFN;varying vec2 vFS;').replace('#include <project_vertex>',`#include <project_vertex>
  {vec4 fw=vec4(transformed,1.);vec3 fn=objectNormal;
  #ifdef USE_INSTANCING
  fw=instanceMatrix*fw;fn=mat3(instanceMatrix)*fn;vFS=instanceMatrix[3].xz;
  #else
  vFS=vec2(0.);
  #endif
  vFW=(modelMatrix*fw).xyz;vFN=normalize(mat3(modelMatrix)*fn);}`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vFW;varying vec3 vFN;varying vec2 vFS;uniform float uNight,uBase;float fWin=0.,fLit=0.;
float fH(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`).replace('#include <color_fragment>',`#include <color_fragment>
  if(abs(vFN.y)<.5){vec2 tn=normalize(vec2(-vFN.z,vFN.x));float u=dot(vFW.xz,tn);float y=vFW.y-uBase;float hs=fH(floor(vFS*3.17)+.5);
   float fh=2.7,cw=1.7+fract(hs*7.13)*.8;float shut=step(.55,fract(hs*5.31))*(1.-step(.66,fract(hs*13.7)));float fx=fract(u/cw),fy=fract(y/fh);vec2 cell=floor(vec2(u/cw,y/fh));
   float curtain=step(.66,fract(hs*13.7));
   float w=smoothstep(.15,.19,fx)*smoothstep(.85,.81,fx)*smoothstep(.2,.25,fy)*smoothstep(.88,.83,fy);
   float wc=smoothstep(.03,.05,fx)*smoothstep(.97,.95,fx)*smoothstep(.04,.07,fy)*smoothstep(.985,.955,fy);
   w=mix(w,wc,curtain);
   if(y<fh*1.05){float sx=fract(u/(cw*2.));w=smoothstep(.05,.08,sx)*smoothstep(.95,.92,sx)*smoothstep(.1,.16,y/fh)*smoothstep(.84,.78,y/fh);}
   w*=step(.12,y);
   float lit=step(.7,fH(cell+vFS*.37));fLit=lit*uNight;
   vec3 vd=normalize(vFW-cameraPosition);vec3 rf=reflect(vd,normalize(vFN));float fr=pow(clamp(1.-abs(dot(vd,normalize(vFN))),0.,1.),3.);
   vec3 sky=mix(vec3(.55,.68,.78),vec3(.2,.42,.72),clamp(rf.y*1.6,0.,1.));sky=mix(sky,vec3(.36,.34,.3),step(rf.y,0.)*.7);
   vec3 inside=mix(vec3(.16,.2,.26),vec3(.42,.3,.24),fH(cell*1.7))*(.7+.3*fy);
   vec3 glass=mix(inside,sky,.45+fr*.45)*mix(1.,.85,curtain)+vec3(.04)*fH(cell);
   vec3 g=mix(glass,vec3(1.,.83,.52),fLit);
   // cornici bianche attorno alle finestre e persiane colorate
   float fr2=smoothstep(.11,.15,fx)*smoothstep(.89,.85,fx)*smoothstep(.15,.2,fy)*smoothstep(.93,.88,fy)*(1.-curtain)*step(fh*1.05,y);
   float sh=shut*(1.-curtain)*step(fh*1.05,y)*smoothstep(.2,.25,fy)*smoothstep(.88,.83,fy)*(smoothstep(.02,.05,fx)*smoothstep(.15,.12,fx)+smoothstep(.85,.88,fx)*smoothstep(.98,.95,fx));
   vec3 shc=mix(vec3(.24,.5,.38),vec3(.25,.42,.62),step(.5,fract(hs*9.1)));
   fWin=w;
   float band=(1.-w)*(smoothstep(.07,0.,fy)*.16+smoothstep(.93,1.,fy)*.06);
   float ao=mix(.78,1.,smoothstep(0.,3.5,y))*(.95+.05*fH(floor(vec2(u*2.,y*2.))));
   vec3 wall=diffuseColor.rgb*(1.-band)*ao;wall=mix(wall,vec3(.97,.95,.9),(fr2-w)*.9*step(0.,fr2-w));wall=mix(wall,shc,sh);
   diffuseColor.rgb=mix(wall,g,w*.95);
  }else{diffuseColor.rgb*=.72;}`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.16,fWin);').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.76,.42)*fLit*fWin*1.4;')};
 m.needsUpdate=true;return o.occlude(m);
}

/** Lotti edificabili lungo una strada: rettangoli orientati che non toccano strade, caselle, acqua e parchi. */
function lotPlanner(o,ok){
 const CS=8,taken=new Set(),key=(x,y)=>Math.round(x/CS)+','+Math.round(y/CS);
 const samples=(c,t,n,w,d,step=8)=>{let pts=[];for(let a=-w/2;a<=w/2+.1;a+=Math.min(step,w/2))for(let b=-d/2;b<=d/2+.1;b+=Math.min(step,d/2))pts.push([c[0]+t[0]*a+n[0]*b,c[1]+t[1]*a+n[1]*b]);return pts};
 return {
  reserve(x,y,r){for(let a=-r;a<=r;a+=CS)for(let b=-r;b<=r;b+=CS)if(a*a+b*b<=r*r)taken.add(key(x+a,y+b))},
  fits(c,t,n,w,d){let pts=samples(c,t,n,w,d);for(let p of pts)if(taken.has(key(p[0],p[1]))||!ok(p[0],p[1]))return false;return true},
  take(c,t,n,w,d){for(let p of samples(c,t,n,w+6,d+6,CS*.7))taken.add(key(p[0],p[1]))},
  isTaken:(x,y)=>taken.has(key(x,y))
 };
}
function along(pts){let acc=[0];for(let i=1;i<pts.length;i++)acc.push(acc[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 return {len:acc[acc.length-1],at(s){s=Math.max(0,Math.min(acc[acc.length-1],s));let i=1;while(i<acc.length-1&&acc[i]<s)i++;let a=pts[i-1],b=pts[i],l=(acc[i]-acc[i-1])||1,k=(s-acc[i-1])/l,tx=(b[0]-a[0])/l,ty=(b[1]-a[1])/l;return {p:[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k],t:[tx,ty]}}}}
/** Vettori mondo (unità) di 1 px lungo t e lungo n. */
function worldBox(c,t,n,w,d,h0){let g=ground(c[0],c[1],h0),gt=ground(c[0]+t[0],c[1]+t[1],h0),gn=ground(c[0]+n[0],c[1]+n[1],h0);let tx=gt[0]-g[0],tz=gt[2]-g[2],nx=gn[0]-g[0],nz=gn[2]-g[2];
 return {g,W:w*Math.hypot(tx,tz),D:d*Math.hypot(nx,nz),ry:Math.atan2(-tz,tx),nx:nx/Math.hypot(nx,nz),nz:nz/Math.hypot(nx,nz),tx:tx/Math.hypot(tx,tz),tz:tz/Math.hypot(tx,tz)}}

function roundedLoop(cx,cy,hx,hy,r,n=160){let pts=[];const seg=[[cx+hx-r,cy+hy-r,0],[cx-hx+r,cy+hy-r,Math.PI/2],[cx-hx+r,cy-hy+r,Math.PI],[cx+hx-r,cy-hy+r,Math.PI*1.5]];
 let per=Math.max(4,Math.round(n/4));for(let [x,y,a0] of seg)for(let k=0;k<=per;k++){let a=a0+k/per*Math.PI/2;pts.push([x+Math.cos(a)*r,y+Math.sin(a)*r])}
 let out=[];for(let i=0;i<pts.length;i++){let a=pts[i],b=pts[(i+1)%pts.length];let l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.max(1,Math.ceil(l/14));for(let k=0;k<m;k++)out.push([a[0]+(b[0]-a[0])*k/m,a[1]+(b[1]-a[1])*k/m])}
 out.push(out[0].slice());return out}

// ====================== STAR CITY XL ======================
const city={
 ...THEMES.city,chase:true,chaseDist:30,chasePitch:30,pawnK:.62,occR:5.5,overviewElev:70,
 clear:'#c9def0',fog:'#c9def0',sky:'#e4f2ff',groundLight:'#7d8a80',hemi:1.0,sun:'#ffe9c4',sunI:4.4,rim:'#cfe2ff',rimI:.6,tileH:1.2,tileR:2.5,tileBase:'#3a3f4c',post:{strength:.4,vignette:.22,sat:1.14,warm:.04},zoneStone:'#d9cdb8',
 skyDome:{top:'#3b7fd4',horizon:'#d4e7f5',bottom:'#9db9cc',sun:[-.5,.62,.6],sunColor:'#fff0c8'},
 path:{style:'road',main:'#43474f',alt:'#4a4d58',edge:'#d2ccbf',width:34,border:15,arrow:'#f6f6f2',arrowGlow:.08,arrowGap:66,bridgeRoad:true,bridgeEdge:'#a9a39a',railColor:'#8b929c'},
 water:{level:0,deep:'#13608f',shallow:'#3fb6c8',foam:'#eef9ff'},
 shop:{stripeA:'#e8455f',stripeB:'#ffffff',wall:'#fbf3e6',sign:'#2c3a66',base:'#cfc9bd'},
 river:[[430,-330],[500,-100],[560,120],[600,240],[690,300],[770,390],[880,450],[1000,500],[1090,570],[1150,640],[1210,700],[1280,800],[1350,1000],[1420,1250]],
 avenue:roundedLoop(900,450,1012,578,150),
 landSD(px,py){return rrect(px,py,900,450,1215,772,260)+(N(px,py,160)-.5)*70},
 avD(px,py){return Math.abs(rrect(px,py,900,450,1012,578,150))},
 park(px,py){return rrect(px,py,900,450,505,138,70)<0},
 pond(px,py){return ell(px,py,1075,372,62,30)},
 field(px,py,d){let sd=this.landSD(px,py),n=N(px,py,60);
  if(sd>0)return {h:-.5-Math.min(4,sd/28),c:mix(0xe6d6a8,0x2a86b0,sstep(0,70,sd))};
  if(sd>-58)return {h:.3+sstep(0,-58,sd)*.32,c:mix(0xf2e4bb,0xe6d2a2,n)};
  let rv=segD(px,py,this.river);if(rv<31&&d>17){return rv<22?{h:-1.7,c:0x4f7f90}:{h:.62,c:0xa8a49c}}
  let av=this.avD(px,py);if(av<31)return {h:.7,c:av<21?0x474b53:0xd2ccbf};
  if(this.park(px,py)){let pd=this.pond(px,py);if(pd<0)return {h:-1.3,c:0x4d8a8a};if(pd<7)return {h:.66,c:0xb3ab9c};
   let walk=Math.min(Math.abs(segD(px,py,[[400,330],[700,450],[1100,450],[1400,560]])),Math.abs(segD(px,py,[[560,590],[820,470],[1000,330]])));if(walk<7)return {h:.8,c:0xd8c9a8};
   return {h:.8+n*.14,c:mix(0x62ab55,0x88c867,n)}}
  if(d<34)return {h:.72,c:0xd2ccbf};
  return {h:.72,c:mix(0xb5afa4,0xc6c0b4,H(Math.floor(px/26),Math.floor(py/26))*.7)}},
 build(o){
  const T=o.T,th=this;
  // ---- lotti dei palazzi lungo le strade del tabellone e il viale costiero
  const roadD=(x,y)=>Math.min(o.dist(x,y),th.avD(x,y));
  const okLand=(x,y)=>roadD(x,y)>=33&&o.tileNear(x,y)>=28&&th.landSD(x,y)<-62&&segD(x,y,th.river)>=33&&!th.park(x,y);
  const P=lotPlanner(o,okLand);
  // spazio per i negozi e per le piazze
  o.map.tiles.forEach((t,i)=>{if(t==='shop'){let s=o.shopSpot(...o.coords[i]);P.reserve(s.x,s.y,62)}});
  const pal=['#f3dcbc','#f2c7a6','#e8a88a','#f6e6c6','#d7e6d2','#bfd8ea','#f2cfd6','#ecdca8','#dccbe8','#f8efe0','#cfe0b8','#f4bb93','#c9d6e6','#e9b9a4','#f0d9a0','#b9d3d6'];
  const roofPal=['#6d7078','#7b7f86','#5c6068','#8a8578'];
  const bodies=[],tops=[],parks=[];
  const downtown=(x,y)=>Math.exp(-((x-930)**2/(520**2)+(y-450)**2/(330**2)));
  const heightFor=(c,w)=>{let dt=downtown(c[0],c[1]),coast=sstep(-140,-60,th.landSD(c[0],c[1]));let h=lerp(7,11,o.rand())+dt*lerp(6,26,o.rand()**1.4);h*=1-coast*.35;return Math.max(6,h)};
  // in panoramica (dall'alto, ~70°) un palazzo alto non deve coprire le caselle a nord
  const limit=(c,t,n,w,d,h)=>{const tanE=Math.tan(70*Math.PI/180);for(;h>6.5;h*=.86){let off=h/tanE*UNIT*SIN,bad=false;for(let a=-w/2;a<=w/2&&!bad;a+=10)for(let b=-d/2;b<=d/2&&!bad;b+=10){let x=c[0]+t[0]*a+n[0]*b,y=c[1]+t[1]*a+n[1]*b;for(let k=10;k<=off&&!bad;k+=8)if(o.tileNear(x,y-k)<30)bad=true}if(!bad)break}return h};
  const plan=(pts,sides,setback=40,dMax=92)=>{let A=along(pts);for(let side of sides){let s=6;while(s<A.len-20){let w=lerp(64,118,o.rand()),q=A.at(s+w/2),t=q.t,n=[-t[1]*side,t[0]*side],done=false;
    for(let d of [lerp(62,dMax,o.rand()),58,44]){let c=[q.p[0]+n[0]*(setback+d/2),q.p[1]+n[1]*(setback+d/2)];if(P.fits(c,t,n,w,d)){P.take(c,t,n,w,d);
      if(o.rand()<.09&&w>70)parks.push({c,t,n,w,d});else{let h=limit(c,t,n,w,d,heightFor(c,w));bodies.push({c,t,n,w,d,h,front:[-n[0],-n[1]]})}done=true;break}}
    s+=done?w+lerp(4,12,o.rand()):14}}};
  for(let p of o.paths)plan(p.pts,[1,-1]);
  plan(th.avenue,[1,-1],40,86);
  // ---- palazzi
  const fac=facadeMaterial(o,{night:.22});
  const geo=new T.BoxGeometry(1,1,1);
  const list=[];
  const add=(g,W,h,D,ry,col)=>list.push([g[0],g[1]+h/2,g[2],W,h,D,ry,col]);
  for(let b of bodies){let k=Math.floor(o.rand()*pal.length),col=pal[k],B=worldBox(b.c,b.t,b.n,b.w-4,b.d-4,.7),g=B.g,top=B.g[1]+b.h;
   let fx=-B.nx,fz=-B.nz;
   // il lato verso la strada (front) è opposto a n
   let fn=worldBox(b.c,b.t,b.front,b.w,b.d,.7);fx=fn.nx;fz=fn.nz;
   add(g,B.W,b.h,B.D,B.ry,col);
   // zoccolo in pietra, cornicione e balconi sul lato strada
   o.batch.add('box','#b9ab98',[g[0],g[1]+.45,g[2]],[B.W+.12,.9,B.D+.12],B.ry);
   o.batch.add('box',['#fff8ec','#e9dcc6','#f4efe6'][k%3],[g[0],g[1]+b.h-.25,g[2]],[B.W+.35,.5,B.D+.35],B.ry);
   if(b.h<20&&o.rand()<.7){let rail=['#ffffff','#3c4250','#e9e2d2','#2f6b5a'][Math.floor(o.rand()*4)],fh=2.45+(((Math.floor(B.g[0]*3.17)*12.9898+Math.floor(B.g[2]*3.17)*78.233)%1+1)%1)*0;
    let cols2=Math.max(1,Math.floor(B.W/4.2));for(let f=1;f*2.7+1.2<b.h-1.4;f++){if(f%1)continue;for(let cI=0;cI<cols2;cI++){if(o.rand()<.35)continue;let u=(cI-(cols2-1)/2)*(B.W/cols2),y=g[1]+f*2.7+.1,px=g[0]+B.tx*u+fx*(B.D/2+.55),pz=g[2]+B.tz*u+fz*(B.D/2+.55);
     o.batch.add('box','#efe9de',[px,y,pz],[Math.min(3.2,B.W/cols2-.6),.18,1.1],B.ry);o.batch.add('box',rail,[px+fx*.5,y+.5,pz+fz*.5],[Math.min(3.2,B.W/cols2-.6),.8,.08],B.ry);if(o.rand()<.3)o.batch.add('ball',['#e8556d','#ffcf4a','#7cc463'][Math.floor(o.rand()*3)],[px-fx*.1,y+.4,pz-fz*.1],[.35,.3,.35])}}}
   let tall=b.h>17&&o.rand()<.6;
   if(tall){let h2=b.h*lerp(.18,.42,o.rand());add([g[0]-fx*B.D*.12,top,g[2]-fz*B.D*.12],B.W*.68,h2,B.D*.62,B.ry,pal[(k+3)%pal.length]);top+=h2;
    o.batch.add('box',roofPal[k%4],[g[0]-fx*B.D*.12,top+.2,g[2]-fz*B.D*.12],[B.W*.7,.4,B.D*.64],B.ry)}
   if(b.h<13&&!tall&&o.rand()<.62){// tetto a falde in coppi
    o.batch.add('box',col,[g[0],g[1]+b.h+.12,g[2]],[B.W+.1,.24,B.D+.1],B.ry);o.batch.add('prism',['#b5563a','#c0663f','#a84d36','#9c5a48'][k%4],[g[0],g[1]+b.h+.2,g[2]],[B.W+.6,Math.min(3.4,B.D*.32),B.D+.6],B.ry,{flat:true});
    if(o.rand()<.5)o.batch.add('box','#8d7f74',[g[0]+B.tx*B.W*.28,g[1]+b.h+1.9,g[2]+B.tz*B.W*.28],[.7,1.8,.7],B.ry)}
   else{o.batch.add('box',roofPal[k%4],[g[0],g[1]+b.h+.22,g[2]],[B.W+.25,.44,B.D+.25],B.ry);
    // tetto piano: condizionatori, cisterne, antenne
    let ac=1+Math.floor(o.rand()*3);for(let a=0;a<ac;a++){let u=(o.rand()-.5)*B.W*.6,v=(o.rand()-.5)*B.D*.5;o.batch.add('box','#a9adb5',[g[0]+B.tx*u+fx*v,g[1]+b.h+.75,g[2]+B.tz*u+fz*v],[.9,.6,.7],B.ry)}
    if(!tall&&o.rand()<.2){let u=B.W*.25;o.batch.add('cyl','#8e98a3',[g[0]+B.tx*u,g[1]+b.h+1.6,g[2]+B.tz*u],[.7,1.4,.7]);o.batch.add('cone','#6d7680',[g[0]+B.tx*u,g[1]+b.h+2.6,g[2]+B.tz*u],[.8,.6,.8])}
    if(!tall&&o.rand()<.18){o.batch.add('box','#6fae55',[g[0],g[1]+b.h+.5,g[2]],[B.W*.7,.18,B.D*.6],B.ry)}}
   if(top-g[1]>24){o.batch.add('cyl6','#c8ccd4',[g[0],top+2.6,g[2]],[.12,5,.12]);o.batch.add('ball','#ff4a4a',[g[0],top+5.2,g[2]],[.3,.3,.3],0,{em:'#ff2a2a',ei:2.4,noShadow:true})}
   // piano terra: tende colorate dei negozi e porta d'ingresso
   if(b.h<22&&o.rand()<.62){let awn=['#d9534f','#2f8f6b','#e2a03f','#3a6fb0','#8e5aa8','#e8e2d0'][Math.floor(o.rand()*6)];o.batch.add('box',awn,[g[0]+fx*(B.D/2+.5),g[1]+2.55,g[2]+fz*(B.D/2+.5)],[B.W*.82,.22,1.1],B.ry,{rx:0})}
   o.batch.add('box','#3b3530',[g[0]+fx*(B.D/2+.03),g[1]+1.05,g[2]+fz*(B.D/2+.03)],[1.3,2.1,.12],B.ry)}
  {let im=new T.InstancedMesh(geo,fac,list.length),d=new T.Object3D(),col=new T.Color();list.forEach(([x,y,z,W,h,D,ry,c],i)=>{d.position.set(x,y,z);d.rotation.set(0,ry,0);d.scale.set(W,h,D);d.updateMatrix();im.setMatrixAt(i,d.matrix);im.setColorAt(i,col.set(c))});im.castShadow=im.receiveShadow=true;o.scene.add(im)}
  // ---- giardinetti nei lotti liberi
  for(let p of parks){let B=worldBox(p.c,p.t,p.n,p.w-6,p.d-6,.74);o.batch.add('box','#6fb35a',[B.g[0],B.g[1]+.12,B.g[2]],[B.W,.24,B.D],B.ry);o.batch.add('box','#cfc6b2',[B.g[0],B.g[1]+.16,B.g[2]],[B.W*.16,.25,B.D],B.ry);
   for(let k=0;k<3;k++){let a=(k-1)*p.w*.3;roundTree(o,p.c[0]+p.t[0]*a+p.n[0]*(o.rand()-.5)*p.d*.4,p.c[1]+p.t[1]*a+p.n[1]*(o.rand()-.5)*p.d*.4,.55+o.rand()*.2,['#2f7d48','#46a055','#7cc463'])}
   bench(o,p.c[0]+p.t[0]*p.w*.12,p.c[1]+p.t[1]*p.w*.12,B.ry);flowerPatch(o,p.c[0]-p.t[0]*p.w*.12,p.c[1]-p.t[1]*p.w*.12,['#ff7aa2','#ffd166','#ffffff','#c48bff'])}
  // ---- viale costiero con auto in movimento
  {let pts=th.avenue,mat=new T.MeshStandardMaterial({color:'#474b53',roughness:.9});o.stripes(mat,'road');let r=new T.Mesh(o.ribbon(pts,40,.74,{uvLen:40}),mat);r.receiveShadow=true;o.scene.add(r);
   let side=new T.Mesh(o.ribbon(pts,58,.71),o.mat('#d2ccbf',{noOcc:true}));side.receiveShadow=true;o.scene.add(side);cars(o,pts)}
  // ---- lampioni e alberelli sui marciapiedi
  let k=0;for(let p of o.paths)for(let i=0;i<p.pts.length;i+=5){let a=p.pts[i],b=p.pts[Math.min(p.pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;
   for(let s of [-1,1]){let x=a[0]-dy/l*27*s,y=a[1]+dx/l*27*s;if(o.tileNear(x,y)<29||o.dist(x,y)<24||th.avD(x,y)<26||segD(x,y,th.river)<34)continue;k++;
    if(k%3===0)lamp(o,x,y,.75,'#fff1c4','#3d4250');else if(k%3===1&&!th.park(x,y)&&th.landSD(x,y)<-60)streetTree(o,x,y)}}
  // strisce pedonali vicino agli incroci
  for(let f of [4,14,19,25,30,40,45,51]){let c=o.coords[f];zebra(o,c,o.coords[f+1]||o.coords[0],th.tileH)}
  // ---- Parco Centrale
  scatter(o,{n:o.mobile?46:70,spacing:36,clear:30,tall:20,x0:380,x1:1420,y0:300,y1:600,ok:(x,y)=>th.park(x,y)&&th.pond(x,y)>12&&segD(x,y,th.river)>36},(x,y,i)=>i%4===0?pine(o,x,y,.75+o.rand()*.3):roundTree(o,x,y,.75+o.rand()*.35,[['#2c7a45','#43a052','#79c463'],['#3d8a3c','#5aa84a','#9ad06a'],['#a5602e','#d0853a','#f0b04a']][i%7===0?2:i%2]));
  for(let [x,y,r] of [[560,450,.3],[820,520,1.1],[1180,520,2.2],[960,380,.6],[700,400,3]])bench(o,x,y,r);
  // laghetto con barchette
  {let b=G(o,1075,372,-.2);for(let k=0;k<3;k++){let a=k*2.2+.5;let m=new T.Mesh(new T.BoxGeometry(1.2,.4,.6),o.mat(['#ffffff','#ffd966','#ff8fa3'][k]));m.position.set(b[0]+Math.cos(a)*3,-.95,b[2]+Math.sin(a)*1.8);o.scene.add(m);o.anim.push(t=>{m.position.y=-.95+Math.sin(t*1.3+k)*.06;m.rotation.y=t*.12+k})}}
  // giostrina e chiosco
  {let b=G(o,640,540);o.batch.add('cyl','#f2e6d0',[b[0],b[1]+.2,b[2]],[3.4,.4,3.4]);o.batch.add('cone','#e84a6a',[b[0],b[1]+4.4,b[2]],[3.8,1.6,3.8]);for(let k=0;k<6;k++){let a=k/6*TAU;o.batch.add('cyl6','#ffd24a',[b[0]+Math.cos(a)*2.6,b[1]+2,b[2]+Math.sin(a)*2.6],[.12,3.6,.12])}
   let kb=G(o,1240,560);o.batch.add('box','#f6efe2',[kb[0],kb[1]+1.2,kb[2]],[3.2,2.4,2.4]);o.batch.add('cone4','#3a8f6a',[kb[0],kb[1]+3,kb[2]],[3,1.2,2.6],Math.PI/4)}
  // Piazza della stella: fontana con stella d'oro
  {let b=G(o,1275,435);o.batch.add('cyl','#e8e4f0',[b[0],b[1]+.5,b[2]],[7,1,7]);o.batch.add('cyl','#5fd0e8',[b[0],b[1]+1.05,b[2]],[6.2,.2,6.2],0,{em:'#2ab7d8',ei:.25});o.batch.add('cyl','#d8d2e6',[b[0],b[1]+2.4,b[2]],[.9,3,.9]);
   let s=new T.Shape();for(let k=0;k<10;k++){let a=Math.PI/2+k*Math.PI/5,r=k%2?1.1:2.6;k?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(Math.cos(a)*r,Math.sin(a)*r)}let st=new T.Mesh(new T.ExtrudeGeometry(s,{depth:.7,bevelEnabled:true,bevelThickness:.25,bevelSize:.25,bevelSegments:1}),o.mat('#ffd24a',{em:'#ffae1a',ei:.35,metal:.5,rough:.3}));st.geometry.center();st.position.set(b[0],b[1]+6,b[2]);st.castShadow=true;o.scene.add(st);o.anim.push(t=>{st.rotation.y=t*.6});fountainJets(o,b,6)}
  // ---- lungomare: palme, ombrelloni, barche e skyline lontano
  scatter(o,{n:34,spacing:90,clear:20,tall:10,x0:-400,x1:2200,y0:-400,y1:1300,ok:(x,y)=>{let s=th.landSD(x,y);return s<-20&&s>-60&&th.avD(x,y)>34}},(x,y,i)=>i%2?palm(o,x,y,.85):umbrella(o,x,y,i));
  scatter(o,{n:22,spacing:70,clear:20,tall:10,x0:-400,x1:2200,y0:-400,y1:1300,ok:(x,y)=>{let s=th.landSD(x,y);return s<-62&&s>-100&&th.avD(x,y)>30&&!P.isTaken(x,y)}},(x,y)=>palm(o,x,y,.8));
  for(let [x,y,a] of [[-520,200,.3],[2330,620,2],[900,-560,1.2],[700,1460,4],[2200,-300,.7],[-380,1150,2.6]]){let b=ground(x,y,0);o.batch.add('box','#ffffff',[b[0],b[1]+.4,b[2]],[5.5,1,2.2],a);o.batch.add('box','#2c5b8a',[b[0]-.6,b[1]+1.3,b[2]],[2.2,1,1.8],a);o.batch.add('cyl6','#ffffff',[b[0]+.6,b[1]+3.4,b[2]],[.1,5,.1])}
  skyline(o);
  label(o,'PARCO CENTRALE',900,455,26,'rgba(255,255,255,.75)',1);
 }
};
function bench(o,x,y,ry=0){let b=G(o,x,y);o.batch.add('box','#8a5a3a',[b[0],b[1]+.55,b[2]],[2.2,.16,.7],ry);o.batch.add('box','#8a5a3a',[b[0]-Math.sin(ry)*.32,b[1]+.95,b[2]-Math.cos(ry)*.32],[2.2,.6,.12],ry);for(let s of [-1,1])o.batch.add('box','#2f3238',[b[0]+Math.cos(ry)*s*.9,b[1]+.28,b[2]-Math.sin(ry)*s*.9],[.12,.56,.6],ry)}
function streetTree(o,x,y){let b=G(o,x,y);o.batch.add('box','#7d756a',[b[0],b[1]+.15,b[2]],[1.3,.3,1.3]);roundTree(o,x,y,.5+o.rand()*.12,['#2f7d48','#46a055','#7cc463'])}
function umbrella(o,x,y,i){let b=G(o,x,y);o.batch.add('cyl6','#f4efe6',[b[0],b[1]+1.5,b[2]],[.12,3,.12]);o.batch.add('cone',['#ff6f7d','#ffd25c','#5ccfe0','#a98cff'][i%4],[b[0],b[1]+3.2,b[2]],[2.4,.9,2.4]);o.batch.add('box','#ffffff',[b[0]+1.7,b[1]+.35,b[2]+.5],[1.1,.25,2.4])}
function zebra(o,a,b,h){let dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;let mx=a[0]+dx*44,my=a[1]+dy*44;if(o.tileNear(mx,my)<30)return;
 for(let k=-3;k<=3;k++){let x=mx-dy*k*4.6,y=my+dx*k*4.6,p=o.at(x,y,h-.22);let g1=ground(x,y,0),g2=ground(x+dx,y+dy,0);let ry=Math.atan2(-(g2[2]-g1[2]),g2[0]-g1[0]);o.batch.add('box','#f4f4f0',[p[0],p[1],p[2]],[1,.04,.32],ry+Math.PI/2,{noShadow:true,noOcc:true})}}
function fountainJets(o,b,r){const T=o.T;let n=o.mobile?40:80,pos=new Float32Array(n*3),seed=[];for(let i=0;i<n;i++)seed.push(Math.random());let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));let m=new T.PointsMaterial({color:'#e6fbff',size:.35,transparent:true,opacity:.85,depthWrite:false});let pts=new T.Points(g,m);pts.frustumCulled=false;o.scene.add(pts);
 o.anim.push(t=>{for(let i=0;i<n;i++){let f=(t*.8+seed[i])%1,a=seed[i]*TAU*7,rr=f*r*.55;pos[i*3]=b[0]+Math.cos(a)*rr;pos[i*3+1]=b[1]+3.8+f*4-f*f*7;pos[i*3+2]=b[2]+Math.sin(a)*rr}g.attributes.position.needsUpdate=true})}
/** Auto che girano sul viale costiero (due corsie, sensi opposti). */
function cars(o,pts){const T=o.T,A=along(pts),n=o.mobile?12:22;
 let body=new T.InstancedMesh(new T.BoxGeometry(1,1,1),o.mat('#ffffff',{rough:.35,metal:.3}),n),cab=new T.InstancedMesh(new T.BoxGeometry(1,1,1),o.mat('#2b3644',{rough:.2,metal:.4}),n),wheels=new T.InstancedMesh(new T.BoxGeometry(1,1,1),o.mat('#1c1d20'),n);
 let cols=['#e2403c','#f4f4f4','#2b6cc4','#f2c230','#3a3d44','#5fb4c9','#9b59b6','#e67e22'],col=new T.Color(),d=new T.Object3D();for(let i=0;i<n;i++)body.setColorAt(i,col.set(cols[i%cols.length]));
 for(let m of [body,cab,wheels]){m.castShadow=true;m.frustumCulled=false;o.scene.add(m)}
 let cars=Array.from({length:n},(_,i)=>({s:i/n*A.len+Math.random()*30,lane:i%2?1:-1,v:(26+Math.random()*16)*(i%2?1:-1)}));
 const put=(m,i,p,yaw,sx,sy,sz,y)=>{d.position.set(p[0],y,p[2]);d.rotation.set(0,yaw,0);d.scale.set(sx,sy,sz);d.updateMatrix();m.setMatrixAt(i,d.matrix)};
 o.anim.push((t,dt)=>{cars.forEach((c,i)=>{c.s=((c.s+c.v*(dt||.016))%A.len+A.len)%A.len;let q=A.at(c.s),x=q.p[0]-q.t[1]*c.lane*9,y=q.p[1]+q.t[0]*c.lane*9,g=ground(x,y,.74),g2=ground(x+q.t[0]*c.lane,y+q.t[1]*c.lane,.74),yaw=Math.atan2(-(g2[2]-g[2]),g2[0]-g[0]);
  put(body,i,g,yaw,3.4,.9,1.6,g[1]+.75);put(cab,i,[g[0]-Math.cos(yaw)*.2,0,g[2]+Math.sin(yaw)*.2],yaw,1.9,.75,1.45,g[1]+1.55);put(wheels,i,g,yaw,2.6,.5,1.75,g[1]+.3)});
  body.instanceMatrix.needsUpdate=cab.instanceMatrix.needsUpdate=wheels.instanceMatrix.needsUpdate=true});
}
/** Grattacieli lontani oltre il mare (nella nebbia). */
function skyline(o){const T=o.T;let list=[];
 for(let [cx,cy,n,spread] of [[-1150,200,14,520],[2950,450,16,560],[900,-1350,18,900],[600,2350,12,700],[2700,-900,10,420],[-900,1700,9,400]]){for(let k=0;k<n;k++){let x=cx+(Math.random()-.5)*spread,y=cy+(Math.random()-.5)*spread*.5,h=14+Math.random()**1.6*55,w=4+Math.random()*7;let g=ground(x,y,0);list.push([g[0],h/2-1,g[2],w,h,w*(.7+Math.random()*.6)])}}
 let im=new T.InstancedMesh(new T.BoxGeometry(1,1,1),facadeMaterial(o,{night:.35}),list.length),d=new T.Object3D(),col=new T.Color();list.forEach(([x,y,z,w,h,dd],i)=>{d.position.set(x,y,z);d.rotation.set(0,Math.random(),0);d.scale.set(w,h,dd);d.updateMatrix();im.setMatrixAt(i,d.matrix);im.setColorAt(i,col.set(['#b8c4d4','#a9b6c6','#c9d0da','#9aa7b8'][i%4]))});o.scene.add(im);
}

// ====================== ALBERI ZZZZ ======================
const sleepy={
 ...THEMES.sleepy,chase:true,chaseDist:28,chasePitch:27,pawnK:.62,occR:5.5,overviewElev:66,
 clear:'#121a3c',fog:'#18224a',sky:'#7f93ff',groundLight:'#1a2240',hemi:.95,sun:'#b9c8ff',sunI:2.1,rim:'#ffb0e0',rimI:.5,tileH:2.1,night:true,post:{strength:.9,sat:1.12,vignette:.3},
 skyDome:{top:'#060a20',horizon:'#28326c',bottom:'#11173a',sun:[-.5,.38,.78],sunColor:'#dfe6ff',stars:1.2},
 field(px,py,d){let w=segD(px,py,this.stream)-(34+N(px,py,50)*16),n=N(px,py,90),n2=N(px+700,py-300,35);if(d<40)w=Math.max(w,30);
  if(w<0)return {h:-.9+Math.max(-2.2,w/12),c:0x1a3150};
  let out=Math.max(0,rrect(px,py,900,450,900,450,40));
  let moss=mix(mix(0x1f4a3c,0x356b47,n),0x463a62,N(px+500,py,160)*.55),dirt=mix(0x4d3b2f,0x66503b,n2);
  let c=mix(dirt,moss,sstep(24,70,d));if(w<14)c=mix(0x3c5a5a,c,w/14);
  return {h:.3+n*.9*sstep(40,120,d)+sstep(0,60,w)*HILL(px,py,d,7)+sstep(0,320,out)*(4+N(px*1.3,py,140)*16),c}},
 path:{...THEMES.sleepy.path,lampSize:.26,lampGlow:1.5,main:'#c9a77f',alt:'#b79ad6'},
 build(o){
  const T=o.T,th=this,M=o.mobile;
  // alberi giganti addormentati: tronchi con radici, chiome a strati, casette sugli alberi
  const giants=[];
  const giant=(x,y,s,pal)=>{let b=G(o,x,y),h=12*s,ry=o.rand()*TAU;
   o.batch.add('trunk','#5a3e31',[b[0],b[1]+h/2,b[2]],[1.5*s,h,1.5*s],ry);
   for(let k=0;k<6;k++){let a=ry+k*TAU/6+o.rand()*.4;o.batch.add('cone','#523629',[b[0]+Math.cos(a)*1.4*s,b[1]+.55*s,b[2]+Math.sin(a)*1.4*s],[.55*s,2.2*s,.55*s],-a,{rz:Math.PI/2-.35})}
   [[0,1.02,0,5.6],[2.8,.9,1.2,3.9],[-3,.93,-1.1,4.1],[.6,1.2,-.6,3.6],[-1.4,.82,2.6,3.2],[1.9,.8,-2.6,3.1]].forEach(([dx,dy,dz,r],k)=>o.batch.add('ico',pal[k%pal.length],[b[0]+dx*s,b[1]+h*dy+r*s*.2,b[2]+dz*s],[r*s,r*.72*s,r*s],k+ry,{foliage:.22}));
   // volto addormentato sul tronco (occhi chiusi) rivolto verso il sentiero più vicino
   let best=0,bd=1e9;for(let k=0;k<8;k++){let a=k/8*TAU,dd=o.dist(x+Math.cos(a)*40,y+Math.sin(a)*40);if(dd<bd){bd=dd;best=a}}
   let fx=Math.cos(best),fz=Math.sin(best)/SIN,fl=Math.hypot(fx,fz);fx/=fl;fz/=fl;let fr=1.32*s;
   for(let e of [-1,1])o.batch.add('box','#2a1a14',[b[0]+fx*fr-fz*e*.45*s,b[1]+h*.42,b[2]+fz*fr+fx*e*.45*s],[.5*s,.09*s,.09*s],Math.atan2(-fz,fx)+Math.PI/2,{noShadow:true});
   o.batch.add('ball','#3a2219',[b[0]+fx*fr,b[1]+h*.34,b[2]+fz*fr],[.22*s,.14*s,.12*s],0,{noShadow:true});
   if(o.rand()<.55){let yy=b[1]+h*.55;o.batch.add('cyl','#7a5a3e',[b[0],yy,b[2]],[3.2*s,.3,3.2*s]);
    let hx=b[0]-fz*1.8*s,hz=b[2]+fx*1.8*s,hy=yy+1.25*s;o.batch.add('box','#8d6a4c',[hx,hy,hz],[2.6*s,2.2*s,2.2*s],Math.atan2(-fz,fx));o.batch.add('prism','#4b3f86',[hx,hy+1.1*s,hz],[2.9*s,1.5*s,2.6*s],Math.atan2(-fz,fx)+Math.PI/2);
    o.batch.add('box','#ffd27a',[hx+fx*1.12*s,hy,hz+fz*1.12*s],[.8*s,.8*s,.08],Math.atan2(-fz,fx)+Math.PI/2,{em:'#ffbe4a',ei:2.2,noShadow:true});
    o.batch.add('ball','#ffcf6b',[b[0]+fx*3.3*s,yy-.9,b[2]+fz*3.3*s],[.35,.45,.35],0,{em:'#ffb84a',ei:2.6,noShadow:true});o.batch.add('cyl6','#3a2a20',[b[0]+fx*3.3*s,yy-.3,b[2]+fz*3.3*s],[.04,.8,.04],0,{noShadow:true})}
   giants.push([b[0],b[1]+h*1.1,b[2]])};
  const tall=s=>Math.round(12*s*1.2*3.3);
  let pals=[['#1f5c55','#2e7a68','#4f9a7e','#235f62'],['#3b2f7a','#5543a3','#7a62c9','#33296a'],['#1d4a3a','#2f6b4c','#4c8c5c','#26583f']];
  scatter(o,{n:M?16:22,spacing:140,clear:58,tall:tall(1),x0:-60,x1:MAP_W+60,y0:-40,y1:MAP_H+60},(x,y,k)=>giant(x,y,.85+o.rand()*.35,pals[k%3]));
  // bosco fitto: abeti e latifoglie (anche oltre i bordi, per l'orizzonte)
  scatter(o,{n:M?70:120,spacing:42,clear:46,tall:40,x0:-80,x1:MAP_W+80,y0:-60,y1:MAP_H+60},(x,y,k)=>k%3?pine(o,x,y,.9+o.rand()*.5,['#173f3a','#215546','#2f6d52']):roundTree(o,x,y,.8+o.rand()*.3,[['#2a2466','#41368f','#5a4bb0'],['#183f3c','#245c4e','#3a7d61']][k%2],.22));
  scatter(o,{n:M?90:170,spacing:46,clear:30,tall:10,x0:-420,x1:MAP_W+420,y0:-560,y1:MAP_H+420,ok:(x,y)=>rrect(x,y,900,450,900,450,40)>10},(x,y)=>pine(o,x,y,1.3+o.rand()*1.1,['#101f2e','#16303a','#1e4040']));
  // sottobosco: felci, cespugli, rocce col muschio, tronchi caduti, funghi luminosi
  scatter(o,{n:M?60:110,spacing:24,clear:30,tall:6},(x,y,k)=>{let b=G(o,x,y);if(k%3===0){for(let j=0;j<5;j++){let a=j/5*TAU+o.rand();o.batch.add('octa',['#2f7a52','#3f8f5e'][j%2],[b[0]+Math.cos(a)*.7,b[1]+.35,b[2]+Math.sin(a)*.7],[1.3,.12,.35],-a,{rz:.35,foliage:.15,noShadow:true})}}else if(k%3===1)o.batch.add('ico',['#1f4f3c','#2a5e48','#34405e'][k%3],[b[0],b[1]+.6,b[2]],[1.2,.9,1.2],k,{foliage:.1});else{o.batch.add('dodeca','#6a6f78',[b[0],b[1]+.4,b[2]],[1.1,.8,1],k);o.batch.add('dodeca','#3f7a4a',[b[0],b[1]+.85,b[2]],[.9,.25,.8],k,{noShadow:true})}});
  scatter(o,{n:M?8:14,spacing:110,clear:40,tall:6},(x,y)=>{let b=G(o,x,y);o.batch.add('cyl','#5a4030',[b[0],b[1]+.55,b[2]],[.55,5.5,.55],o.rand()*TAU,{rz:Math.PI/2});o.batch.add('ico','#3f7a4a',[b[0],b[1]+1.05,b[2]],[.8,.25,.6],0,{noShadow:true})});
  scatter(o,{n:M?26:44,spacing:52,clear:28,tall:8},(x,y,k)=>{let c=['#7ae0ff','#ff8ad8','#b4ff7a','#ffd36b'][k%4];for(let j=0;j<3;j++)mushroom(o,x+(j-1)*7,y+(j%2)*6,.35+o.rand()*.4,c,1.8)});
  // lucciole, nebbiolina e «Zzz» che salgono dagli alberi
  fireflies(o,M?60:120,()=>true,'#fff2a8',.32);
  {let mist=[];for(let k=0;k<(M?10:20);k++){let sp=new T.Sprite(new T.SpriteMaterial({map:o.puff,color:'#8fa6ff',transparent:true,depthWrite:false,opacity:.12,fog:true}));let x=o.rand()*MAP_W,y=o.rand()*MAP_H,b=G(o,x,y,1.2);sp.position.set(...b);sp.scale.set(26,9,1);o.scene.add(sp);mist.push([sp,b,o.rand()*TAU])}
   o.anim.push(t=>mist.forEach(([sp,b,ph])=>{sp.position.x=b[0]+Math.sin(t*.05+ph)*8;sp.material.opacity=.09+.05*Math.sin(t*.3+ph)}))}
  {let cv=document.createElement('canvas');cv.width=cv.height=64;let g=cv.getContext('2d');g.font='900 52px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#e9e4ff';g.shadowColor='#9fb0ff';g.shadowBlur=8;g.fillText('Z',32,34);let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
   let zs=[];for(let k=0;k<(M?9:16);k++){let sp=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false}));o.scene.add(sp);zs.push(sp)}
   o.anim.push(t=>zs.forEach((sp,k)=>{let g=giants[k%Math.max(1,giants.length)];if(!g){sp.visible=false;return}let f=(t*.16+k*.37)%1;sp.position.set(g[0]+Math.sin(f*6+k)*1.6+f*2,g[1]+f*7,g[2]);let sc=1.1+f*1.6;sp.scale.set(sc,sc,1);sp.material.opacity=Math.sin(f*Math.PI)*.85}))}
  // luna (sprite che resta nel cielo, nella direzione della luce)
  {let cv=document.createElement('canvas');cv.width=cv.height=128;let g=cv.getContext('2d'),gr=g.createRadialGradient(64,64,10,64,64,64);gr.addColorStop(0,'rgba(255,248,220,1)');gr.addColorStop(.42,'rgba(255,244,210,1)');gr.addColorStop(.48,'rgba(190,200,255,.35)');gr.addColorStop(1,'rgba(150,160,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);g.fillStyle='rgba(200,190,170,.35)';for(let [x,y,r] of [[52,50,7],[74,70,9],[60,78,5]]){g.beginPath();g.arc(x,y,r,0,TAU);g.fill()}
   let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;let moon=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false,toneMapped:false}));moon.renderOrder=-5;o.scene.add(moon);let dir=new T.Vector3(...th.skyDome.sun).normalize();
   o.anim.push(()=>{let cp=o.c.camera.position;moon.position.copy(cp).addScaledVector(dir,420);moon.scale.set(70,70,1)})}
  label(o,'TERRAZZA DELLA LUNA',650,18,18,'rgba(255,240,200,.9)',.5);label(o,'VILLAGGIO DEI SOGNI',1360,40,18,'rgba(255,240,200,.9)',.5);
 }
};

// ====================== SPIAGGIA TROPICALE ======================
const tropical={
 ...THEMES.tropical,chase:true,chaseDist:29,chasePitch:27,pawnK:.62,occR:5.5,overviewElev:66,
 clear:'#bfe6f6',fog:'#c4e8f6',sky:'#eaf8ff',groundLight:'#7a9a7a',hemi:1.1,sun:'#fff0cf',sunI:4.2,rim:'#cdeaff',rimI:.5,post:{strength:.4,vignette:.2,sat:1.16,warm:.03},zoneStone:'#e6d4ad',
 skyDome:{top:'#2f8de0',horizon:'#cdeefa',bottom:'#5fb9d6',sun:[-.5,.55,.67],sunColor:'#fff3cf'},
 water:{level:0,deep:'#0f6fb8',shallow:'#41e0d6',foam:'#f6fffd'},
 field(px,py,d){let s=this.land(px,py,d),n=N(px,py,110),n2=N(px+300,py,40);
  if(s>0)return {h:-.35-Math.min(5,s/18),c:mix(0xf2e2a8,0x1f8fb5,sstep(0,60,s))};
  if(s>-16)return {h:.15+sstep(0,-16,s)*.25,c:mix(0xd9c088,0xe9d39c,n2)};
  if(s>-48)return {h:.4+sstep(-16,-48,s)*.5,c:mix(0xf6e6b4,0xeedaa6,n)};
  let jungle=sstep(-60,-170,s),c=mix(mix(0x7fca5e,0x5fb24e,n),0x3f8f3e,jungle*.7);c=mix(0xd8c08a,c,sstep(20,48,d));
  return {h:.9+n*.6*sstep(30,90,d)+jungle*HILL(px,py,d,9),c}},
 build(o){
  const T=o.T,th=this,M=o.mobile,landAt=(x,y)=>th.land(x,y,o.dist(x,y));
  THEMES.tropical.build.call(this,o);
  // giungla: palme alte, cespugli, banani e fiori di ibisco nell'interno delle isole
  scatter(o,{n:M?50:90,spacing:34,clear:40,tall:30,ok:(x,y)=>landAt(x,y)<-70},(x,y,k)=>k%3===0?palm(o,x,y,1.1+o.rand()*.4):k%3===1?bush(o,x,y):banana(o,x,y));
  scatter(o,{n:M?24:44,spacing:40,clear:30,tall:8,ok:(x,y)=>landAt(x,y)<-50},(x,y)=>flowerPatch(o,x,y,['#ff4f6d','#ff9a3d','#ffd23d','#ff6fb5','#ffffff']));
  // palafitte sull'acqua con pontili
  const hut=(x,y,ry)=>{let b=ground(x,y,0);for(let a of [[-1,-1],[1,-1],[-1,1],[1,1]])o.batch.add('cyl','#7a5534',[b[0]+a[0]*2,1,b[2]+a[1]*1.7],[.22,4,.22]);
   o.batch.add('box','#b98b5a',[b[0],2.9,b[2]],[5.4,.3,4.6],ry);o.batch.add('box','#e9d3a8',[b[0],4.3,b[2]],[4.2,2.6,3.4],ry);o.batch.add('cone4','#c9a25a',[b[0],6.6,b[2]],[4.4,2.4,3.8],ry+Math.PI/4);
   o.batch.add('box','#5a3a22',[b[0]+Math.sin(ry)*1.71,3.9,b[2]+Math.cos(ry)*1.71],[1,1.8,.1],ry,{noShadow:true});o.batch.add('box','#8fd8ff',[b[0]+Math.sin(ry+1.57)*2.11,4.5,b[2]+Math.cos(ry+1.57)*2.11],[.9,.8,.08],ry+1.57,{noShadow:true})};
  let huts=0;for(let k=0;k<200&&huts<(M?7:12);k++){let x=-150+o.rand()*2100,y=-150+o.rand()*1200,s=landAt(x,y);if(s<40||s>130||o.tileNear(x,y)<80||o.dist(x,y)<60)continue;hut(x,y,o.rand()*TAU);huts++;
   // pontile verso la riva
   let best=null;for(let a=0;a<12;a++){let ang=a/12*TAU,l=0;while(l<200&&landAt(x+Math.cos(ang)*l,y+Math.sin(ang)*l)>-6)l+=8;if(l<200&&(!best||l<best.l))best={ang,l}}
   if(best)for(let l=30;l<best.l+6;l+=9){let p=ground(x+Math.cos(best.ang)*l,y+Math.sin(best.ang)*l,0);o.batch.add('box','#b98b5a',[p[0],.55,p[2]],[2.2,.2,1.2],-best.ang+Math.PI/2);if(l%27<9){o.batch.add('cyl','#7a5534',[p[0],.1,p[2]],[.16,1.2,.16])}}}
  // spiaggia: amache, teli, tavole da surf, castello di sabbia, chiringuito
  scatter(o,{n:M?12:22,spacing:70,clear:34,tall:8,ok:(x,y)=>{let s=landAt(x,y);return s<-18&&s>-46}},(x,y,k)=>{let b=G(o,x,y),r=o.rand()*TAU;
   if(k%4===0){o.batch.add('box',['#ff6f7d','#4fc3f7','#ffd54f','#81c784'][k%4],[b[0],b[1]+.06,b[2]],[1.4,.06,3],r,{noShadow:true})}
   else if(k%4===1){for(let j=0;j<3;j++)o.batch.add('box',['#ffffff','#ff7043','#29b6f6'][j],[b[0]+Math.cos(r)*j*.9,b[1]+1.3,b[2]-Math.sin(r)*j*.9],[.7,2.8,.18],r,{rz:.15})}
   else if(k%4===2){o.batch.add('cone4','#e7cf96',[b[0],b[1]+.7,b[2]],[1.2,1.4,1.2],r);for(let j=0;j<4;j++)o.batch.add('cyl6','#e7cf96',[b[0]+Math.cos(j*1.57)*1.2,b[1]+.5,b[2]+Math.sin(j*1.57)*1.2],[.35,1,.35])}
   else{o.batch.add('box','#a8743f',[b[0],b[1]+1.1,b[2]],[3,2.2,1.8],r);o.batch.add('cone4','#d9b45a',[b[0],b[1]+2.9,b[2]],[2.8,1.4,2.2],r+Math.PI/4);o.batch.add('box','#ffe08a',[b[0],b[1]+1.6,b[2]],[2.6,.25,2],r,{em:'#ffcf5a',ei:.3})}});
  // gabbiani in volo
  {let n=M?6:12,gm=new T.InstancedMesh(o.batch.geos.octa,o.mat('#ffffff',{noOcc:true}),n),d=new T.Object3D(),seed=Array.from({length:n},()=>[o.rand()*TAU,30+o.rand()*60,14+o.rand()*10,(o.rand()-.5)*120,(o.rand()-.5)*60]);gm.frustumCulled=false;o.scene.add(gm);
   o.anim.push(t=>{seed.forEach(([ph,r,h,cx,cz],i)=>{let a=t*.18+ph;d.position.set(cx+Math.cos(a)*r,h+Math.sin(t*2+ph),cz+Math.sin(a)*r*.6);d.rotation.set(0,-a,Math.sin(t*6+ph)*.35);d.scale.set(.5,.08,1.6);d.updateMatrix();gm.setMatrixAt(i,d.matrix)});gm.instanceMatrix.needsUpdate=true})}
  // isole lontane con monti e un faro
  for(let [x,y,r,hh] of [[-900,-200,90,30],[2700,250,120,42],[900,-1250,150,55],[2400,-900,80,26],[-700,1300,110,36],[2600,1450,90,28]]){let b=ground(x,y,0);o.batch.add('cone','#4f8f4a',[b[0],hh/2-2,b[2]],[r/10,hh,r/10*.8],o.rand()*TAU);o.batch.add('cyl','#e9d7a6',[b[0],-.6,b[2]],[r/10*1.15,1.2,r/10*.95])}
  {let b=ground(2050,-120,0);o.batch.add('cyl','#ffffff',[b[0],5,b[2]],[1.1,10,1.1]);for(let k=0;k<3;k++)o.batch.add('cyl','#e53935',[b[0],1.5+k*3.2,b[2]],[1.15,1.1,1.15]);o.batch.add('cyl','#fff3b0',[b[0],10.6,b[2]],[.8,1.2,.8],0,{em:'#ffe27a',ei:1.5});o.batch.add('cone','#c62828',[b[0],11.8,b[2]],[1.1,1.2,1.1])}
 }
};
function bush(o,x,y){let b=G(o,x,y),s=.8+o.rand()*.5;o.batch.add('ico',['#3f9a43','#2f7f3a','#56b04c'][Math.floor(o.rand()*3)],[b[0],b[1]+.8*s,b[2]],[1.6*s,1.2*s,1.6*s],o.rand()*6,{foliage:.15})}
function banana(o,x,y){let b=G(o,x,y),s=.9+o.rand()*.4;o.batch.add('cyl','#8aa04a',[b[0],b[1]+1.4*s,b[2]],[.3*s,2.8*s,.3*s]);for(let k=0;k<6;k++){let a=k/6*TAU+o.rand();o.batch.add('octa',k%2?'#5cb84a':'#7fcf5a',[b[0]+Math.cos(a)*1.3*s,b[1]+2.8*s,b[2]+Math.sin(a)*1.3*s],[1.9*s,.12*s,.55*s],-a,{rz:-.45,foliage:.25})}}

export const REAL={city,sleepy,tropical};
