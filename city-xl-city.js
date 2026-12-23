// Star Party — Star City XL: palazzi, parchi, monumenti e dettagli della città 3D.
import {worldVaryings,NOISE} from './city-xl-3d.js?v=4';

const sstep=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

// ---------- materiali delle facciate (finestre disegnate nello shader, niente texture) ----------
function facadeShader(T,kind,occlude){
 let m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.8,metalness:0});
 m.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vLoc;varying vec3 vScl;varying vec3 vNl;varying float vSeed;').replace('#include <begin_vertex>',`#include <begin_vertex>
  vLoc=position;vNl=normal;vScl=vec3(1.);vSeed=0.;
  #ifdef USE_INSTANCING
  vScl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vSeed=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.311);
  #endif`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLoc;varying vec3 vScl;varying vec3 vNl;varying float vSeed;'+NOISE).replace('#include <color_fragment>',`#include <color_fragment>
  float cWin=0.;
  {vec3 c=diffuseColor.rgb;
   if(vNl.y>.5){vec3 rc=vSeed<.45?vec3(.36,.37,.38):vSeed<.7?vec3(.46,.42,.37):vSeed<.85?vec3(.55,.33,.27):vec3(.33,.45,.3);c=rc*(.8+.3*cNoise(vLoc.xz*vScl.xz*1.3));float gr=step(.92,fract(vLoc.x*vScl.x*.5))+step(.92,fract(vLoc.z*vScl.z*.5));c*=1.-gr*.12;}
   else if(vNl.y<-.5){c*=.5;}
   else{
    bool sx=abs(vNl.x)>.5;float w=sx?vScl.z:vScl.x;float u=(sx?vLoc.z:vLoc.x)*w;float y=vLoc.y*vScl.y,H=vScl.y;
    ${kind==='glass'?`
    float n=max(1.,floor(w/1.5));float cu=(u/w+.5)*n,fu=fract(cu);float fy=y/3.1,fv=fract(fy);
    float mull=max(smoothstep(.06,.0,fu)+smoothstep(.94,1.,fu),smoothstep(.05,.0,fv)+smoothstep(.92,.97,fv));
    float tint=cHash(vec2(floor(cu),floor(fy))+vSeed*31.);
    vec3 sky=mix(vec3(.35,.5,.62),vec3(.78,.88,.97),clamp(y/H*.8+.15,0.,1.));
    vec3 glass=mix(c*.55,sky,.45+.2*tint)*(.9+.2*cNoise(vec2(u*.2,y*.05)+vSeed*9.));
    cWin=1.-mull;
    c=mix(glass,vec3(.82,.84,.86),clamp(mull,0.,1.));
    c=mix(c,vec3(.9,.9,.88),step(H-.6,y));
    `:`
    float base=min(2.7,H*.38);
    float n=max(1.,floor(w/1.8));float cu=(u/w+.5)*n,fu=fract(cu);float fy=(y-base)/2.35,fl=floor(fy),fv=fract(fy);
    float upper=step(0.,fy)*step(y,H-.75);
    float win=step(.24,fu)*step(fu,.76)*step(.26,fv)*step(fv,.84)*upper;
    float sill=step(.2,fu)*step(fu,.8)*step(.18,fv)*step(fv,.26)*upper;
    float shut=(step(.1,fu)*step(fu,.24)+step(.76,fu)*step(fu,.9))*step(.26,fv)*step(fv,.84)*upper*step(.55,vSeed);
    float h=cHash(vec2(floor(cu),fl)+vSeed*17.);
    vec3 glass=mix(vec3(.13,.19,.26),vec3(.52,.66,.78),fv*.55+h*.35);
    if(h>.86)glass=mix(glass,vec3(.95,.86,.62),.35);
    vec3 wall=c*(.92+.12*cNoise(vec2(u,y)*.6+vSeed*5.));
    wall*=1.-.08*step(.9,fract(fy))*upper;
    c=mix(wall,glass,win);c=mix(c,vec3(.95,.93,.88),sill);c=mix(c,c*vec3(.55,.7,.6),shut);
    cWin=win;
    if(y<base){float pane=step(.06,fract(u/2.2))*step(fract(u/2.2),.94)*step(.18,y)*step(y,base-.45);
     vec3 shop=mix(vec3(.12,.16,.2),vec3(.46,.58,.66),y/base);c=mix(c*.78,shop,pane);cWin=max(cWin,pane);
     c=mix(c,c*.6,step(base-.45,y)*step(y,base-.38));}
    c=mix(c,c*1.12+.04,step(H-.42,y));
    `}
    float edge=smoothstep(w*.5-.32,w*.5-.28,abs(u));c*=1.-edge*.1;
    c*=.72+.28*smoothstep(0.,1.4,y);
   }
   diffuseColor.rgb=c;}`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,'+(kind==='glass'?'.12':'.18')+',cWin);');
 };
 m.customProgramCacheKey=()=>'cxl-facade-'+kind;occlude(m);return m;
}

function roofTiles(T,occlude){
 let m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.75});
 m.onBeforeCompile=sh=>{worldVaryings(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 {float r=fract(vCW.y*3.2);float cols=fract((vCW.x+vCW.z)*2.2+floor(vCW.y*3.2)*.5);float t=smoothstep(.0,.15,r)*(.85+.15*smoothstep(0.,.1,cols)*smoothstep(1.,.9,cols));diffuseColor.rgb*=mix(.62,1.,t)*(.9+.15*cHash(floor(vec2(vCW.x+vCW.z,vCW.y)*vec2(2.2,3.2))));}`)};
 m.customProgramCacheKey=()=>'cxl-rooftile';occlude(m);return m;
}

// ---------- città ----------
export function buildCity(o,map){
 const {T,scene,field:F,L,batch:B,rand:R,mobile}=o;
 const BUILD_MAX=mobile?190:300;
 // griglia di occupazione (1 unità)
 const gx0=-40,gz0=-46,GW=260,GH=174,occ=new Uint8Array(GW*GH);
 const cell=(x,z)=>{let i=Math.floor(x-gx0),j=Math.floor(z-gz0);return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i};
 const mark=(x,z,r)=>{for(let j=Math.floor(z-r);j<=z+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++)if(Math.hypot(i+.5-x,j+.5-z)<=r){let k=cell(i+.5,j+.5);if(k>=0)occ[k]=1}};
 const isFree=(x,z)=>{let k=cell(x,z);return k>=0&&!occ[k]};
 const wallBand=(x,z,m=1.8)=>Math.abs(z-L.b1(x))<m||Math.abs(z-L.b2(x))<m;
 const river=(x,z,m=2.4)=>z>-34&&z<L.b0(x)+1&&Math.abs(x-L.riverX(z))<L.RIVER_W+m;
 const H=(x,z)=>F.heightAt(x,z);
 // zone riservate
 for(let z=gz0;z<gz0+GH;z++)for(let x=gx0;x<gx0+GW;x++){let cx=x+.5,cz=z+.5,k=cell(cx,cz);if(F.distAt(cx,cz)<5||river(cx,cz)||cz>L.b0(cx)-1.6||wallBand(cx,cz,1.2))occ[k]=1}
 const P=L.PARK;for(let z=P.z-P.rz-2;z<=P.z+P.rz+2;z++)for(let x=P.x-P.rx-2;x<=P.x+P.rx+2;x++)if(Math.hypot((x-P.x)/(P.rx+1.5),(z-P.z)/(P.rz+1.5))<1)mark(x,z,.8);
 for(const p of L.PLAZAS)mark(p.x,p.z,p.r+2.5);mark(L.START_ZONE.x,L.START_ZONE.z,L.START_ZONE.r+2.5);mark(L.WHEEL.x,L.WHEEL.z,6);mark(L.OBSERVATORY.x,L.OBSERVATORY.z,7);
 const TOWER={x:38,z:-9};mark(TOWER.x,TOWER.z,4.5);
 // negozi accanto alle caselle negozio
 map.tiles.forEach((t,i)=>{if(t!=='shop')return;let [x,z]=L.TILE_POS[i],best=null;for(let a=0;a<16;a++){let an=a/16*Math.PI*2,px=x+Math.cos(an)*7.4,pz=z+Math.sin(an)*7.4;let s=F.distAt(px,pz);if(s>5.4&&!river(px,pz)&&!wallBand(px,pz)&&(!best||s>best.s))best={x:px,z:pz,s,an}}if(best){kiosk(o,best.x,best.z,Math.atan2(x-best.x,z-best.z));mark(best.x,best.z,3.2)}});

 // ---- piazze e monumenti ----
 park(o,mark);wheel(o);fountainPlaza(o,L.PLAZAS[0]);statuePlaza(o,L.PLAZAS[1]);observatory(o);tvTower(o,TOWER);harbor(o);bridges(o);balloons(o);

 // ---- palazzi ----
 const glassM=facadeShader(T,'glass',o.occlude),flatM=facadeShader(T,'flat',o.occlude),tileM=roofTiles(T,o.occlude);
 const pal={up:['#d9dde3','#c9d6e2','#e8e1d4','#b9c7d6','#d4cfc6'],glass:['#3f7fa6','#4f9aa8','#5c7fb3','#6aa5b8','#45708f','#7d97ad'],mid:['#f0b48f','#f2d28c','#a9d5c2','#e9a8b4','#f4e6c8','#c3d9ef','#f6c6a0','#dcc2e8','#f2e0a6'],low:['#f7d9a8','#f4b9a6','#bfe0e8','#f6e8cf','#e8c49e','#cfe5c2','#f3c4cf']};
 const pick=a=>a[Math.floor(R()*a.length)];
 let cand=[];for(let z=-40;z<L.b0(90)+2;z+=2.6)for(let x=-36;x<216;x+=2.6)cand.push([x+R()*2,z+R()*2]);
 // prima i lotti vicini al tabellone, poi la periferia
 cand.sort((a,b)=>score(a)-score(b));function score([x,z]){let dx=Math.max(0,-x,x-180),dz=Math.max(0,-z,z-90);return Math.hypot(dx,dz)+R()*6}
 let n=0;
 for(const [x,z] of cand){if(n>=BUILD_MAX)break;if(!isFree(x,z))continue;
  let off=x<-2||x>182||z<-2,lvl=z<L.b2(x)?2:z<L.b1(x)?1:0,hill=z<-8;
  // orientamento: facciata verso la strada più vicina
  let e=1,gx=F.distAt(x+e,z)-F.distAt(x-e,z),gz=F.distAt(x,z+e)-F.distAt(x,z-e),ry=Math.atan2(gx,gz);if(F.distAt(x,z)>14)ry=Math.round(ry/(Math.PI/2))*(Math.PI/2);
  let kind,w,d,h;
  if(hill){kind='villa';w=4+R()*2.5;d=4+R()*2;h=3.2+R()*2.4}
  else if(lvl===2){kind=R()<.55?'glass':'tall';w=6+R()*5;d=6+R()*4;h=kind==='glass'?16+R()*(off?30:22):11+R()*9}
  else if(lvl===1){kind=R()<.12?'glass':'mid';w=5+R()*4.5;d=5+R()*3.5;h=kind==='glass'?12+R()*10:6+R()*8}
  else{kind=R()<.55?'house':'shop';w=4.4+R()*3;d=4.4+R()*2.6;h=kind==='house'?4+R()*2.4:3.6+R()*3.2}
  if(off&&!hill)h*=1.15;
  // controllo del lotto: libero e piano
  let cs=Math.cos(ry),sn=Math.sin(ry),ok=true,hmin=1e9,hmax=-1e9;
  for(let a=-w/2-.6;a<=w/2+.6&&ok;a+=1)for(let b=-d/2-.6;b<=d/2+.6;b+=1){let px=x+a*cs+b*sn,pz=z-a*sn+b*cs;if(!isFree(px,pz)){ok=false;break}let hh=H(px,pz);hmin=Math.min(hmin,hh);hmax=Math.max(hmax,hh)}
  if(!ok||hmax-hmin>(hill?2.2:.7))continue;
  for(let a=-w/2-1.2;a<=w/2+1.2;a+=.8)for(let b=-d/2-1.2;b<=d/2+1.2;b+=.8){let k=cell(x+a*cs+b*sn,z-a*sn+b*cs);if(k>=0)occ[k]=1}
  building(o,{kind,x,z,y:hmin-.3,w,d,h:h+(hmax-hmin),ry,pal,pick,glassM,flatM,tileM});n++;
 }
 o.buildingCount=n;

 // ---- alberi, lampioni, panchine ----
 streetLife(o,isFree,mark,river,wallBand);
 hillForest(o,isFree);
 promenade(o);
}

function building(o,b){
 const {T,batch:B,rand:R}=o,{kind,x,z,y,w,d,h,ry,pal,pick}=b,cs=Math.cos(ry),sn=Math.sin(ry);
 const loc=(a,yy,c)=>[x+a*cs+c*sn,yy,z-a*sn+c*cs];
 if(kind==='glass'){
  let col=pick(pal.glass),h1=h*(.55+R()*.2);
  B.add('boxB',col,[x,y,z],[w,h1,d],ry,{mat:b.glassM});
  let w2=w*(.62+R()*.2),d2=d*(.62+R()*.2);B.add('boxB',col,[x,y+h1,z],[w2,h-h1,d2],ry,{mat:b.glassM});
  B.add('boxB','#e9ecef',[x,y+h1-.05,z],[w+.25,.35,d+.25],ry,{rough:.5});
  B.add('boxB','#dfe3e6',[x,y+h-.05,z],[w2+.2,.5,d2+.2],ry,{rough:.5});
  if(R()<.5){B.add('cyl','#d6dadf',loc(0,y+h+.7,0),[w2*.3,.9,w2*.3],0,{});B.add('cyl','#c6ccd2',loc(0,y+h+3.2,0),[.08,4,.08],0,{metal:.6});B.add('ball','#ff5a4a',loc(0,y+h+5.3,0),[.18,.18,.18],0,{em:'#ff3a2a',ei:2.5})}
  else{B.add('cyl','#59616b',loc(0,y+h+.5,0),[Math.min(w2,d2)*.36,.12,Math.min(w2,d2)*.36],0,{});B.add('torus','#f2f2f2',loc(0,y+h+.6,0),[Math.min(w2,d2)*.26,Math.min(w2,d2)*.26,.5],0,{rx:Math.PI/2})}
  return;
 }
 if(kind==='tall'||kind==='mid'){
  let col=pick(kind==='tall'?pal.up:pal.mid);
  B.add('boxB',col,[x,y,z],[w,h,d],ry,{mat:b.flatM});
  B.add('boxB','#d8d0c3',[x,y+h-.02,z],[w+.3,.45,d+.3],ry,{rough:.7});
  // balconi su un lato
  if(R()<.45&&h>7){let floors=Math.floor((h-3)/2.35);for(let f=1;f<floors;f+=1){let yy=y+Math.min(2.7,h*.38)+f*2.35-.08;B.add('box','#f1ece4',loc(0,yy,d/2+.35),[w*.7,.12,.7],ry,{rough:.7});B.add('box','#dfe6ea',loc(0,yy+.45,d/2+.68),[w*.7,.8,.05],ry,{rough:.4})}}
  // tetto: macchine, serbatoi, giardini pensili
  let k=1+Math.floor(R()*3);for(let i=0;i<k;i++){let a=(R()-.5)*(w-1.6),c=(R()-.5)*(d-1.6);B.add('boxB','#b9bec4',loc(a,y+h+.2,c),[.9+R()*.8,.6+R()*.4,.9+R()*.6],ry,{})}
  if(R()<.35){let a=(R()-.5)*(w-2.5),c=(R()-.5)*(d-2.5);B.add('cyl','#8a6a4e',loc(a,y+h+1.6,c),[.75,1.4,.75],0,{});B.add('cone','#6b5038',loc(a,y+h+2.65,c),[.85,.6,.85],0,{});for(let q=0;q<4;q++)B.add('cyl','#5a4a3e',loc(a+(q%2-.5)*.9,y+h+.5,c+((q>>1)-.5)*.9),[.06,1,.06],0,{})}
  else if(R()<.4){B.add('boxB','#6aa84f',loc(0,y+h+.2,0),[w*.6,.3,d*.6],ry,{});for(let q=0;q<3;q++)B.add('ico','#5c9a46',loc((R()-.5)*w*.5,y+h+.9,(R()-.5)*d*.5),[.7,.6,.7],0,{flat:true})}
  return;
 }
 if(kind==='house'||kind==='villa'){
  let col=pick(kind==='villa'?pal.low:pal.low),hr=Math.min(w,d)*.42;
  B.add('boxB',col,[x,y,z],[w,h,d],ry,{mat:b.flatM});
  B.add('prism',R()<.7?'#c9653f':'#8a5a48',[x,y+h,z],[w+.5,hr,d+.5],ry,{mat:b.tileM});
  B.add('boxB','#9b8a7c',loc(w*.25,y+h,d*.15),[.55,hr*.9+.4,.55],ry,{});
  return;
 }
 // negozio basso con tenda a righe verso la strada
 let col=pick(pal.low);B.add('boxB',col,[x,y,z],[w,h,d],ry,{mat:b.flatM});B.add('boxB','#f3eee6',[x,y+h-.02,z],[w+.25,.4,d+.25],ry,{rough:.7});
 let ac=['#e2585c','#3c8fdd','#4fbf8c','#f2b84b','#9b7cf0'][Math.floor(R()*5)];
 for(let s=0;s<5;s++){let a=-w/2+.2+(s+.5)*(w-.4)/5;B.add('box',s%2?'#fff8ee':ac,loc(a,y+Math.min(2.7,h*.38)+.05,d/2+.55),[(w-.4)/5,.08,1.2],ry,{rx:.38,rough:.7})}
 if(R()<.6){B.add('box','#f8f1e2',loc(-w*.2,y+.45,d/2+1.6),[.7,.05,.7],ry,{});B.add('cyl','#ffffff',loc(-w*.2,y+.8,d/2+1.6),[.08,1.2,.08],0,{});B.add('cone',ac,loc(-w*.2,y+1.55,d/2+1.6),[.9,.4,.9],0,{})}
}

function kiosk(o,x,z,ry){
 const {batch:B,field:F}=o,y=F.heightAt(x,z),cs=Math.cos(ry),sn=Math.sin(ry),loc=(a,yy,c)=>[x+a*cs+c*sn,yy,z-a*sn+c*cs];
 B.add('boxB','#fff3df',[x,y,z],[3.6,2.6,2.6],ry,{rough:.6});
 for(let s=0;s<6;s++)B.add('box',s%2?'#ffffff':'#ff8a3d',loc(-1.5+s*.6,y+2.75,1.55),[.6,.1,1.4],ry,{rx:.35,rough:.7});
 B.add('boxB','#ff8a3d',[x,y+2.6,z],[3.9,.35,2.9],ry,{rough:.6});
 B.add('box','#3b2a5a',loc(0,y+3.4,0),[2.6,.8,.12],ry,{em:'#ffcf5a',ei:.25});
 B.add('ball','#ffd76a',loc(0,y+4.2,0),[.4,.4,.4],0,{em:'#ffb300',ei:1.4});
}

function tree(o,x,z,s=1,kind){
 const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z)-.05,k=kind||(R()<.25?'pine':'broad');
 if(k==='palm'){let h=4.5*s;B.add('cyl','#9a7650',[x,y+h/2,z],[.16*s,h,.16*s],0,{rz:.12});for(let q=0;q<7;q++){let a=q/7*Math.PI*2+R();B.add('box',q%2?'#4fae4f':'#6cc05a',[x+Math.cos(a)*1.1*s+.5*s,y+h+.05,z+Math.sin(a)*1.1*s],[2.4*s,.07,.6*s],-a,{rz:-.35,foliage:.12})}return}
 if(k==='pine'){B.add('cyl','#6e5038',[x,y+.8*s,z],[.16*s,1.6*s,.16*s],0,{});B.add('cone','#2f6e46',[x,y+2.2*s,z],[1.5*s,2.6*s,1.5*s],R()*6,{foliage:.05,flat:true});B.add('cone','#3f8a52',[x,y+3.5*s,z],[1.05*s,2*s,1.05*s],R()*6,{foliage:.07,flat:true});return}
 let g=['#4f9a45','#5fae4c','#6fbb57','#3f8a42'];B.add('cyl','#7a5a3e',[x,y+.9*s,z],[.17*s,1.8*s,.17*s],0,{});
 B.add('ico',g[Math.floor(R()*4)],[x,y+2.5*s,z],[1.35*s,1.15*s,1.35*s],R()*6,{foliage:.06,flat:true});B.add('ico',g[Math.floor(R()*4)],[x+.6*s,y+2.1*s,z+.3*s],[.9*s,.8*s,.9*s],R()*6,{foliage:.06,flat:true});B.add('ico',g[Math.floor(R()*4)],[x-.5*s,y+2.95*s,z-.2*s],[.8*s,.7*s,.8*s],R()*6,{foliage:.06,flat:true});
}

function lamp(o,x,z,ry){const {batch:B,field:F}=o,y=F.heightAt(x,z);B.add('cyl','#2d4a3e',[x,y+.18,z],[.2,.36,.2],0,{metal:.4,rough:.5});B.add('cyl','#2d4a3e',[x,y+1.75,z],[.075,3.2,.075],0,{metal:.4,rough:.5});B.add('cyl6','#fff1cf',[x,y+3.62,z],[.26,.55,.26],0,{em:'#ffd98a',ei:1.1,noShadow:true});B.add('cone','#2d4a3e',[x,y+4.06,z],[.36,.34,.36],0,{metal:.4,rough:.5});B.add('cyl','#2d4a3e',[x,y+3.33,z],[.3,.06,.3],0,{metal:.4})}
function bench(o,x,z,ry){const {batch:B,field:F}=o,y=F.heightAt(x,z),cs=Math.cos(ry),sn=Math.sin(ry);B.add('box','#9a6b45',[x,y+.48,z],[1.6,.08,.5],ry,{});B.add('box','#9a6b45',[x-sn*.24,y+.78,z-cs*.24],[1.6,.4,.06],ry,{});for(let s of [-.65,.65])B.add('box','#3a3f45',[x+cs*s,y+.25,z-sn*s],[.08,.5,.5],ry,{metal:.4})}

function streetLife(o,isFree,mark,river,wallBand){
 const {field:F,rand:R,L,batch:B}=o;
 // lampioni e alberi lungo le strade
 F.roads.forEach((r,ri)=>{let pts=r.pts;for(let i=0;i<pts.length-2;i+=ri?16:14){let [x,z]=pts[i],[x2,z2]=pts[i+2],tx=x2-x,tz=z2-z,l=Math.hypot(tx,tz)||1,nx=-tz/l,nz=tx/l,side=(i/14|0)%2?1:-1;
  let lx=x+nx*side*4.1,lz=z+nz*side*4.1;if(!river(lx,lz,1)&&!wallBand(lx,lz,.9)&&F.distAt(lx,lz)>3.9)lamp(o,lx,lz,Math.atan2(-nx*side,-nz*side));
  let tx2=x+nx*-side*5.9,tz2=z+nz*-side*5.9;if(isFree(tx2,tz2)&&F.distAt(tx2,tz2)>5.4&&!river(tx2,tz2,1.5)&&!wallBand(tx2,tz2,1.6)){tree(o,tx2,tz2,.8+R()*.25);mark(tx2,tz2,1.4)}
  if(i%42===0){let bx=x+nx*side*5.2,bz=z+nz*side*5.2;if(isFree(bx,bz)&&F.distAt(bx,bz)>4.9){bench(o,bx,bz,Math.atan2(nx*side,nz*side));mark(bx,bz,1)}}}});
 // cespugli e aiuole sparse nei lotti liberi
 for(let k=0;k<(o.mobile?260:480);k++){let x=-30+R()*240,z=-30+R()*(L.b0(90)+28);if(!isFree(x,z)||river(x,z,1.5)||wallBand(x,z,1.6)||F.distAt(x,z)<5.4)continue;let y=F.heightAt(x,z);
  if(R()<.55){tree(o,x,z,.75+R()*.45);mark(x,z,1.6)}else{let c=['#e85d75','#ffd24a','#ff9a3d','#b07ae8','#ffffff'][Math.floor(R()*5)];B.add('ico','#4f9a45',[x,y+.3,z],[.9,.5,.9],R()*6,{flat:true});for(let q=0;q<4;q++)B.add('ball',c,[x+(R()-.5)*1.2,y+.62,z+(R()-.5)*1.2],[.16,.16,.16],0,{noShadow:true});mark(x,z,1)}}
}

function hillForest(o,isFree){const {field:F,rand:R}=o;for(let k=0;k<(o.mobile?140:260);k++){let x=-36+R()*250,z=-44+R()*34;if(!isFree(x,z))continue;tree(o,x,z,.9+R()*.7,R()<.6?'pine':'broad')}}

function promenade(o){
 const {field:F,L,batch:B,rand:R}=o;
 // lungomare: palme e lampioni lungo la banchina
 for(let x=-30;x<212;x+=7){let z=L.b0(x)-2.4;if(Math.abs(x-L.riverX(z))<L.RIVER_W+3||F.distAt(x,z)<4.8||Math.hypot(x-L.START_ZONE.x,z-L.START_ZONE.z)<L.START_ZONE.r+3)continue;if((x/7|0)%2)tree(o,x,z,.95+R()*.2,'palm');else lamp(o,x,z,0)}
 // muro della banchina
 for(let x=-40;x<220;x+=1){let z=L.b0(x),z2=L.b0(x+1);if(Math.abs(x-L.riverX(z))<L.RIVER_W+.6)continue;B.add('box','#cbbd9f',[x+.5,L.SEA_LEVEL+.4,(z+z2)/2+.3],[1.05,2.6,1],-Math.atan2(z2-z,1),{rough:.9});B.add('box','#e9dfc8',[x+.5,L.LEVELS[0]+.18,(z+z2)/2+.25],[1.05,.2,1.3],-Math.atan2(z2-z,1),{rough:.7})}
}

// ---------- parco centrale ----------
function park(o,mark){
 const {T,scene,field:F,L,batch:B,rand:R}=o,P=L.PARK,y0=F.heightAt(P.x,P.z);
 // laghetto con bordo in pietra
 let px=P.x+5,pz=P.z+1.5,y=F.heightAt(px,pz);
 let pond=new T.Mesh(new T.CircleGeometry(1,48),o.waterMat||(o.waterMat=new T.MeshStandardMaterial({color:'#4cb6cf',roughness:.08,metalness:.1})));pond.rotation.x=-Math.PI/2;pond.scale.set(5.2,3.4,1);pond.position.set(px,y+.12,pz);pond.receiveShadow=true;scene.add(pond);
 let rim=new T.Mesh(new T.TorusGeometry(1,.06,6,48),o.mat('#d8ccb4',{rough:.8}));rim.rotation.x=-Math.PI/2;rim.scale.set(5.3,3.5,3);rim.position.set(px,y+.12,pz);rim.castShadow=true;scene.add(rim);
 for(let k=0;k<5;k++)B.add('ico','#6aa84f',[px+(R()-.5)*7,y+.15,pz+(R()-.5)*4],[.5,.08,.5],R()*6,{noShadow:true});
 // vialetto ad anello
 {let pts=[],hs=[];for(let k=0;k<=64;k++){let a=k/64*Math.PI*2,x=P.x+Math.cos(a)*(P.rx-3),z=P.z+Math.sin(a)*(P.rz-2.2);pts.push([x,z]);hs.push(F.heightAt(x,z)+.03)}let pos=[],idx=[];for(let i=0;i<pts.length;i++){let a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz)||1,nx=-tz/l*.8,nz=tx/l*.8;pos.push(pts[i][0]+nx,hs[i],pts[i][1]+nz,pts[i][0]-nx,hs[i],pts[i][1]-nz)}for(let i=0;i<pts.length-1;i++){let a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();let m=new T.Mesh(g,o.mat('#e6d6b2',{rough:.95,side:1}));m.receiveShadow=true;scene.add(m)}
 // gazebo della musica
 {let gx=P.x-8,gz=P.z+3,gy=F.heightAt(gx,gz);B.add('cyl','#efe6d6',[gx,gy+.2,gz],[2.4,.4,2.4],0,{});for(let k=0;k<8;k++){let a=k/8*Math.PI*2;B.add('cyl','#ffffff',[gx+Math.cos(a)*2.1,gy+1.6,gz+Math.sin(a)*2.1],[.09,2.6,.09],0,{})}B.add('cone','#5a8fc9',[gx,gy+3.5,gz],[2.8,1.6,2.8],Math.PI/8,{flat:true});B.add('ball','#ffd76a',[gx,gy+4.4,gz],[.25,.25,.25],0,{em:'#ffb300',ei:1})}
 // alberi e aiuole
 for(let k=0;k<(o.mobile?26:42);k++){let a=R()*Math.PI*2,r=Math.sqrt(R()),x=P.x+Math.cos(a)*r*(P.rx-1),z=P.z+Math.sin(a)*r*(P.rz-1);if(Math.hypot((x-px)/6.4,(z-pz)/4.4)<1||Math.hypot(x-(P.x-8),z-(P.z+3))<3.5||Math.abs(Math.hypot((x-P.x)/(P.rx-3),(z-P.z)/(P.rz-2.2))-1)<.12||Math.abs(x-L.riverX(z))<L.RIVER_W+2||Math.hypot(x-L.WHEEL.x,z-L.WHEEL.z)<6)continue;tree(o,x,z,.8+R()*.5)}
 for(let k=0;k<6;k++){let a=k/6*Math.PI*2+.3,x=P.x+Math.cos(a)*(P.rx-1.6),z=P.z+Math.sin(a)*(P.rz-1);if(Math.abs(x-L.riverX(z))<L.RIVER_W+2)continue;bench(o,x,z,Math.atan2(P.x-x,P.z-z))}
 // ponticello pedonale sul fiume dentro il parco
 {let zc=P.z+2,xc=L.riverX(zc),yy=F.heightAt(xc+L.RIVER_W+2,zc);for(let s of [-1,1])B.add('box','#f4efe6',[xc,yy+.9,zc+s*.9],[L.RIVER_W*2+2.4,.12,.1],0,{});B.add('box','#b98b5e',[xc,yy+.25,zc],[L.RIVER_W*2+2.6,.18,1.9],0,{});let arc=new T.Mesh(new T.TorusGeometry(L.RIVER_W+.6,.22,8,24,Math.PI),o.mat('#efe6d6',{rough:.7}));arc.position.set(xc,yy-.9,zc);arc.scale.y=.45;scene.add(arc)}
}

// ---------- ruota panoramica ----------
function wheel(o){
 const {T,scene,field:F,L,anim}=o,W=L.WHEEL,y=F.heightAt(W.x,W.z),R=9.5,hub=R+2.2;
 const g=new T.Group();g.position.set(W.x,y,W.z);g.rotation.y=.35;scene.add(g);
 const M=(c,op)=>o.mat(c,op||{});
 // basamento e cavalletti
 let base=new T.Mesh(new T.CylinderGeometry(4.2,4.6,.5,32),M('#e8dfcf'));base.position.y=.25;base.receiveShadow=true;g.add(base);
 for(let s of [-1,1])for(let f of [-1,1]){let leg=new T.Mesh(new T.CylinderGeometry(.22,.3,hub*1.08,10),M('#f2f2f2',{metal:.4,rough:.35}));leg.position.set(f*2.6,hub/2,s*1.2);leg.rotation.z=-f*.26;leg.castShadow=true;g.add(leg)}
 let axle=new T.Mesh(new T.CylinderGeometry(.35,.35,3.2,16),M('#c9ced4',{metal:.6,rough:.3}));axle.rotation.x=Math.PI/2;axle.position.y=hub;g.add(axle);
 const rot=new T.Group();rot.position.y=hub;g.add(rot);
 for(let s of [-1,1]){let rim=new T.Mesh(new T.TorusGeometry(R,.16,8,96),M('#ffffff',{metal:.4,rough:.3}));rim.position.z=s*.9;rim.castShadow=true;rot.add(rim);let rim2=new T.Mesh(new T.TorusGeometry(R*.62,.1,6,64),M('#ff6f91',{rough:.4}));rim2.position.z=s*.9;rot.add(rim2)}
 const N=16,cols=['#ff6f91','#ffb13d','#ffd94a','#5fd08a','#4fb6f0','#9b7cf0'];
 let spokeG=new T.CylinderGeometry(.06,.06,R,6);spokeG.translate(0,R/2,0);
 let bulbs=new T.InstancedMesh(new T.SphereGeometry(.16,8,6),new T.MeshStandardMaterial({color:'#fff3c4',emissive:'#ffcf6a',emissiveIntensity:2.2}),N*4);let dm=new T.Object3D(),bi=0;
 const gond=[];
 for(let k=0;k<N;k++){let a=k/N*Math.PI*2;for(let s of [-1,1]){let sp=new T.Mesh(spokeG,M('#f4f4f4',{metal:.3}));sp.rotation.z=a;sp.position.z=s*.9;rot.add(sp)}
  for(let q=0;q<4;q++){let aa=a+q/4*Math.PI*2/N;dm.position.set(Math.cos(aa)*R,Math.sin(aa)*R,(q%2?.9:-.9));dm.updateMatrix();bulbs.setMatrixAt(bi++,dm.matrix)}
  let gp=new T.Group();gp.position.set(Math.cos(a)*R,Math.sin(a)*R,0);rot.add(gp);
  let cab=new T.Mesh(new T.CylinderGeometry(.85,.75,1.3,12),M(cols[k%6],{rough:.4}));cab.position.y=-1.1;cab.castShadow=true;gp.add(cab);
  let roof=new T.Mesh(new T.ConeGeometry(.95,.5,12),M('#ffffff',{rough:.4}));roof.position.y=-.2;gp.add(roof);
  let win=new T.Mesh(new T.CylinderGeometry(.87,.87,.45,12,1,true),M('#2c4a63',{rough:.15}));win.position.y=-.95;gp.add(win);
  gond.push(gp)}
 rot.add(bulbs);
 let star=new T.Mesh(new T.OctahedronGeometry(.9,0),new T.MeshStandardMaterial({color:'#ffd23f',emissive:'#ffb300',emissiveIntensity:1.6,metalness:.4,roughness:.3}));star.position.z=1.3;rot.add(star);
 anim.push(t=>{rot.rotation.z=t*.06;for(const gp of gond)gp.rotation.z=-rot.rotation.z;star.rotation.y=t});
}

function fountainPlaza(o,p){
 const {T,scene,field:F,batch:B,anim,rand:R}=o,y=F.heightAt(p.x,p.z);
 let cv=document.createElement('canvas');cv.width=cv.height=512;let x=cv.getContext('2d');x.translate(256,256);x.fillStyle='#e9dcc0';x.beginPath();x.arc(0,0,256,0,7);x.fill();for(let r=240;r>40;r-=36){x.strokeStyle=r%72?'#cdb88f':'#f4ead6';x.lineWidth=16;x.beginPath();x.arc(0,0,r,0,7);x.stroke()}for(let k=0;k<16;k++){x.strokeStyle='#bba57c';x.lineWidth=4;x.beginPath();x.moveTo(0,0);x.lineTo(Math.cos(k/16*Math.PI*2)*250,Math.sin(k/16*Math.PI*2)*250);x.stroke()}
 let tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;let g=new T.CircleGeometry(p.r+1.5,48);g.rotateX(-Math.PI/2);let m=new T.Mesh(g,new T.MeshStandardMaterial({map:tx,roughness:.8}));m.position.set(p.x,y+.04,p.z);m.receiveShadow=true;scene.add(m);
 B.add('cyl','#e8dfcf',[p.x,y+.35,p.z],[2.8,.7,2.8],0,{});let water=new T.Mesh(new T.CircleGeometry(2.6,32),new T.MeshStandardMaterial({color:'#5cc6dc',roughness:.05}));water.rotation.x=-Math.PI/2;water.position.set(p.x,y+.66,p.z);scene.add(water);
 B.add('cyl','#efe7d8',[p.x,y+1.3,p.z],[.35,1.5,.35],0,{});B.add('cyl','#e8dfcf',[p.x,y+2.05,p.z],[1.3,.25,1.3],0,{});B.add('cyl','#efe7d8',[p.x,y+2.6,p.z],[.2,1,.2],0,{});B.add('ball','#ffd23f',[p.x,y+3.3,p.z],[.35,.35,.35],0,{em:'#ffb300',ei:.8,metal:.5});
 let jm=new T.MeshStandardMaterial({color:'#e6f8ff',transparent:true,opacity:.55,roughness:.1,depthWrite:false});let jets=[];for(let k=0;k<6;k++){let a=k/6*Math.PI*2,j=new T.Mesh(new T.CylinderGeometry(.04,.12,1.6,6,1,true),jm);j.position.set(p.x+Math.cos(a)*1.9,y+1.4,p.z+Math.sin(a)*1.9);j.rotation.set(Math.sin(a)*.5,0,-Math.cos(a)*.5);scene.add(j);jets.push(j)}
 anim.push(t=>jets.forEach((j,i)=>{j.scale.y=.85+.2*Math.sin(t*6+i)}));
 for(let k=0;k<6;k++){let a=k/6*Math.PI*2+.26;bench(o,p.x+Math.cos(a)*(p.r+.4),p.z+Math.sin(a)*(p.r+.4),Math.atan2(-Math.cos(a),-Math.sin(a))+Math.PI)}
 for(let k=0;k<8;k++){let a=k/8*Math.PI*2;tree(o,p.x+Math.cos(a)*(p.r+2.4),p.z+Math.sin(a)*(p.r+2.4),.75,'broad')}
}

function statuePlaza(o,p){
 const {T,scene,field:F,batch:B}=o,y=F.heightAt(p.x,p.z);
 B.add('cyl','#ded2bb',[p.x,y+.08,p.z],[p.r+1.2,.16,p.r+1.2],0,{});B.add('boxB','#efe6d6',[p.x,y,p.z],[2.2,1.6,2.2],0,{});B.add('boxB','#d9ccb2',[p.x,y+1.6,p.z],[1.6,.3,1.6],0,{});
 let sh=new T.Shape();for(let k=0;k<10;k++){let a=Math.PI/2+k*Math.PI/5,r=k%2?.55:1.3;k?sh.lineTo(Math.cos(a)*r,Math.sin(a)*r):sh.moveTo(Math.cos(a)*r,Math.sin(a)*r)}let g=new T.ExtrudeGeometry(sh,{depth:.35,bevelEnabled:true,bevelSize:.1,bevelThickness:.1,bevelSegments:1});g.center();let st=new T.Mesh(g,new T.MeshStandardMaterial({color:'#e6b640',metalness:.7,roughness:.3}));st.position.set(p.x,y+3.2,p.z);st.castShadow=true;scene.add(st);o.anim.push(t=>{st.rotation.y=t*.4});
 for(let k=0;k<4;k++){let a=k/4*Math.PI*2+.78;B.add('ico','#4f9a45',[p.x+Math.cos(a)*(p.r-.4),y+.35,p.z+Math.sin(a)*(p.r-.4)],[1,.45,1],0,{flat:true});for(let q=0;q<5;q++)B.add('ball',['#e85d75','#ffd24a','#b07ae8'][q%3],[p.x+Math.cos(a)*(p.r-.4)+Math.cos(q*1.3)*.6,y+.7,p.z+Math.sin(a)*(p.r-.4)+Math.sin(q*1.3)*.6],[.15,.15,.15],0,{noShadow:true})}
}

function observatory(o){
 const {T,scene,field:F,L,batch:B}=o,p=L.OBSERVATORY,y=F.heightAt(p.x,p.z)-.3;
 B.add('cyl','#e8e2d6',[p.x,y+2,p.z],[5,4,5],0,{});B.add('cyl','#d2c9b8',[p.x,y+4.1,p.z],[5.3,.3,5.3],0,{});
 let dome=new T.Mesh(new T.SphereGeometry(4.8,32,16,0,Math.PI*2,0,Math.PI/2),o.mat('#f4f6f8',{rough:.3,metal:.3}));dome.position.set(p.x,y+4.2,p.z);dome.castShadow=true;scene.add(dome);
 let slit=new T.Mesh(new T.BoxGeometry(1.3,5.2,9.8),o.mat('#26313d',{rough:.5}));slit.position.set(p.x,y+6.2,p.z);slit.rotation.z=.0;slit.scale.set(1,.7,1);scene.add(slit);
 let tel=new T.Mesh(new T.CylinderGeometry(.5,.7,6,16),o.mat('#c7ccd3',{metal:.6,rough:.3}));tel.position.set(p.x,y+8.4,p.z+1.5);tel.rotation.x=-.75;tel.castShadow=true;scene.add(tel);
 o.anim.push(t=>{let a=Math.sin(t*.05)*.6;slit.rotation.y=a;tel.position.set(p.x+Math.sin(a)*1.5,y+8.4,p.z+Math.cos(a)*1.5);tel.rotation.set(-.75,a,0,'YXZ')});
}

function tvTower(o,p){
 const {T,scene,field:F,batch:B,anim}=o,y=F.heightAt(p.x,p.z)-.3,H=46;
 let shaft=new T.Mesh(new T.CylinderGeometry(.9,2.2,H,20),o.mat('#ece7de',{rough:.6}));shaft.position.set(p.x,y+H/2,p.z);shaft.castShadow=true;scene.add(shaft);
 B.add('cyl','#d9d2c4',[p.x,y+.6,p.z],[4,1.2,4],0,{});
 let pod=new T.Mesh(new T.SphereGeometry(3.4,24,16),o.mat('#f2f4f6',{rough:.25,metal:.3}));pod.scale.y=.55;pod.position.set(p.x,y+H*.78,p.z);pod.castShadow=true;scene.add(pod);
 let band=new T.Mesh(new T.CylinderGeometry(3.42,3.42,.8,32,1,true),o.mat('#2c4f6e',{rough:.15}));band.position.set(p.x,y+H*.78,p.z);scene.add(band);
 let ring=new T.Mesh(new T.TorusGeometry(2.4,.18,8,32),o.mat('#ff6f91',{rough:.4}));ring.rotation.x=Math.PI/2;ring.position.set(p.x,y+H*.62,p.z);scene.add(ring);
 let ant=new T.Mesh(new T.CylinderGeometry(.12,.3,12,8),o.mat('#c8ccd2',{metal:.6}));ant.position.set(p.x,y+H+6,p.z);scene.add(ant);
 let sh=new T.Shape();for(let k=0;k<10;k++){let a=Math.PI/2+k*Math.PI/5,r=k%2?.7:1.7;k?sh.lineTo(Math.cos(a)*r,Math.sin(a)*r):sh.moveTo(Math.cos(a)*r,Math.sin(a)*r)}let g=new T.ExtrudeGeometry(sh,{depth:.4,bevelEnabled:true,bevelSize:.12,bevelThickness:.12,bevelSegments:1});g.center();
 let st=new T.Mesh(g,new T.MeshStandardMaterial({color:'#ffd23f',emissive:'#ffb300',emissiveIntensity:1.5,metalness:.4,roughness:.3}));st.position.set(p.x,y+H+13,p.z);scene.add(st);anim.push(t=>{st.rotation.y=t*.8});
}

function harbor(o){
 const {T,scene,L,batch:B,anim,rand:R}=o,S=L.SEA_LEVEL;
 // faro su uno scoglio
 let p=L.LIGHTHOUSE;B.add('ico','#8f8a80',[p.x,S-.5,p.z],[5,2.6,4.4],0,{flat:true});B.add('ico','#a39d92',[p.x+2.5,S-.3,p.z+1],[2.6,1.6,2.4],1,{flat:true});
 for(let k=0;k<6;k++)B.add('cyl',k%2?'#e2453f':'#f6f3ee',[p.x,S+1.5+k*1.8,p.z],[1.55-k*.12,1.8,1.55-k*.12],0,{rough:.6});
 B.add('cyl','#2f3b45',[p.x,S+12.4,p.z],[1.25,.25,1.25],0,{});let lamp=new T.Mesh(new T.CylinderGeometry(.85,.85,1.4,16),new T.MeshStandardMaterial({color:'#fff4c8',emissive:'#ffd76a',emissiveIntensity:2.4}));lamp.position.set(p.x,S+13.3,p.z);scene.add(lamp);B.add('cone','#e2453f',[p.x,S+14.5,p.z],[1.2,1.2,1.2],0,{});
 let beam=new T.Mesh(new T.ConeGeometry(2.5,26,16,1,true),new T.MeshBasicMaterial({color:'#fff2b0',transparent:true,opacity:.13,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false}));beam.geometry.translate(0,-13,0);beam.rotation.z=Math.PI/2;let bg=new T.Group();bg.position.set(p.x,S+13.3,p.z);bg.add(beam);scene.add(bg);anim.push(t=>{bg.rotation.y=t*.7});
 // pontile e barche
 let jx=128,jz0=L.b0(jx);for(let k=0;k<12;k++){B.add('box','#a9825a',[jx,L.LEVELS[0]+.05,jz0+1+k*1.2],[2.4,.18,1.15],0,{});if(k%3===0)for(let s of [-1,1])B.add('cyl','#6e5238',[jx+s*1.15,S+.6,jz0+1+k*1.2],[.13,3.4,.13],0,{})}
 const boats=[];const boat=(x,z,col,sail,ry)=>{let g=new T.Group();g.position.set(x,S,z);g.rotation.y=ry;scene.add(g);let hull=new T.Mesh(new T.CylinderGeometry(.9,.55,4.4,10,1),o.mat(col,{rough:.5}));hull.rotation.x=Math.PI/2;hull.scale.set(1,1,.45);hull.position.y=.15;hull.castShadow=true;g.add(hull);let deck=new T.Mesh(new T.BoxGeometry(1.3,.1,3.6),o.mat('#c99a66'));deck.position.y=.42;g.add(deck);
  if(sail){let mast=new T.Mesh(new T.CylinderGeometry(.06,.07,6,6),o.mat('#efe8dc'));mast.position.y=3.4;g.add(mast);let sh=new T.Shape();sh.moveTo(0,0);sh.lineTo(0,5.2);sh.lineTo(2.2,.2);sh.closePath();let s=new T.Mesh(new T.ShapeGeometry(sh),o.mat('#fbf8f2',{side:1,rough:.7}));s.rotation.y=Math.PI/2;s.position.set(0,.8,-.1);g.add(s)}else{let cab=new T.Mesh(new T.BoxGeometry(1.1,.9,1.4),o.mat('#ffffff'));cab.position.set(0,.9,-.3);g.add(cab)}
  boats.push({g,x,z,ph:R()*6})};
 boat(jx+3,jz0+5,'#3c6fb4',1,.1);boat(jx-3.2,jz0+8,'#ffffff',0,-.05);boat(jx+3.4,jz0+11.5,'#e2585c',1,.2);
 for(let k=0;k<7;k++)boat(-10+k*30+R()*12,L.b0(90)+18+R()*30,['#ffffff','#3c6fb4','#f2b84b','#e2585c'][k%4],R()<.7,R()*6);
 anim.push(t=>boats.forEach(b=>{b.g.position.y=S+Math.sin(t*1.3+b.ph)*.12;b.g.rotation.z=Math.sin(t*1.1+b.ph)*.05;b.g.rotation.x=Math.sin(t*.9+b.ph*2)*.03}));
}

/** Ponti dove le strade attraversano il fiume. */
function bridges(o){
 const {T,scene,field:F,L,batch:B}=o;
 for(const r of F.roads){let run=[];const flush=()=>{if(run.length<3){run=[];return}let a=run[0],b=run[run.length-1],mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,my=(a[2]+b[2])/2,len=Math.hypot(b[0]-a[0],b[1]-a[1])+1.4,ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
   B.add('box','#d6cab2',[mx,my-.45,mz],[len,.8,7.6],-ang,{});
   for(let s of [-1,1]){let ox=-Math.sin(ang)*s*3.65,oz=Math.cos(ang)*s*3.65;B.add('box','#efe6d6',[mx+ox,my+.62,mz+oz],[len,.18,.34],-ang,{rough:.6});B.add('box','#e4d9c4',[mx+ox,my+.12,mz+oz],[len,.9,.24],-ang,{});for(let q of [-1,1])B.add('boxB','#e8dfcf',[mx+ox+Math.cos(ang)*q*len/2,my-.05,mz+oz+Math.sin(ang)*q*len/2],[.6,1.15,.6],-ang,{});for(let q of [-1,1]){let lx=mx+ox*1.02+Math.cos(ang)*q*len/2,lz=mz+oz*1.02+Math.sin(ang)*q*len/2;B.add('cyl','#2f3b45',[lx,my+1.6,lz],[.07,2.2,.07],0,{metal:.5});B.add('ball','#fff4d6',[lx,my+2.8,lz],[.22,.22,.22],0,{em:'#ffe2a0',ei:.9})}}
   let wl=L.waterLevel(mz),arc=new T.Mesh(new T.TorusGeometry(L.RIVER_W+.4,.5,8,24,Math.PI),o.mat('#d6cab2'));arc.position.set(mx,wl-.6,mz);arc.rotation.y=-ang+Math.PI/2;arc.rotation.order='YXZ';arc.scale.set(1,Math.max(.4,(my-.8-wl)/(L.RIVER_W+.4)+.25),1);arc.castShadow=true;scene.add(arc);
   let arc2=new T.Mesh(new T.PlaneGeometry(len,Math.max(.1,my-wl)),o.mat('#c9bc9f',{side:1}));for(let s of [-1,1]){let p2=arc2.clone();p2.position.set(mx-Math.sin(ang)*s*3.8,(my+wl)/2-.4,mz+Math.cos(ang)*s*3.8);p2.rotation.y=-ang;scene.add(p2)}
   run=[]};
  r.pts.forEach((p,i)=>{if(Math.abs(p[0]-L.riverX(p[1]))<L.RIVER_W+1.4&&p[1]<L.b0(p[0]))run.push([p[0],p[1],r.h[i]+.07]);else flush()});flush()}
}

function balloons(o){
 const {T,scene,anim,rand:R}=o;const cols=[['#ff6f91','#ffd94a'],['#4fb6f0','#ffffff'],['#5fd08a','#ffb13d']];
 cols.forEach(([a,b],k)=>{let g=new T.Group();scene.add(g);let env=new T.Mesh(new T.SphereGeometry(2.6,16,12),new T.MeshStandardMaterial({color:a,roughness:.6}));env.scale.y=1.2;g.add(env);
  let stripe=new T.Mesh(new T.SphereGeometry(2.62,16,12,0,Math.PI*2,Math.PI*.42,Math.PI*.16),new T.MeshStandardMaterial({color:b,roughness:.6}));stripe.scale.y=1.2;g.add(stripe);
  let bask=new T.Mesh(new T.BoxGeometry(1,.8,1),new T.MeshStandardMaterial({color:'#8a6238'}));bask.position.y=-4.2;g.add(bask);
  for(let q=0;q<4;q++){let rope=new T.Mesh(new T.CylinderGeometry(.03,.03,1.8,4),new T.MeshStandardMaterial({color:'#5a4a3e'}));rope.position.set((q%2-.5)*.9,-3.2,((q>>1)-.5)*.9);g.add(rope)}
  let cx=40+k*55,cz=20+k*18,ph=R()*6;anim.push(t=>{g.position.set(cx+Math.sin(t*.03+ph)*25,34+k*6+Math.sin(t*.4+ph)*1.2,cz+Math.cos(t*.025+ph)*12)})});
}
