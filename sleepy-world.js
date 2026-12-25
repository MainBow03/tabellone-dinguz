// Star Party — Alberi Zzzz: bosco notturno 3D (alberi giganti addormentati, funghi luminosi, lucciole).
import {waterMaterial} from './city-xl-3d.js?v=7';

const sstep=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

export const SLEEPY_LOOK={hemi:['#8094e0','#1d2b26',.85],sun:['#c9d6ff',2.3],sunDir:[-.28,.62,-.73],moonDir:[-.28,.5,-.82],fill:['#ff9fd6',.32,[60,30,140]],fog:'#1c2446',clear:'#141c38',exposure:1.18,
 post:{strength:.62,vignette:.3,sat:1.12,warm:-.02},sky:'night',wall:'#8d8aa0',road:'stone',roadColor:'#a99c86',curb:'#4b5446',far:['#1b3a35','#1b3a35','#26305a'],tileGlow:.32,overviewTop:20,
 zone:{stone:'#a9a3c6',floor:'#ebe6ff',sign:['#4b2d8f','#2a1d63']}};

export function sleepyGround(o,x,z,h,d,tmp){
 const L=o.L,G=sleepyGround.c||(sleepyGround.c={a:new o.T.Color('#2f6a4e'),b:new o.T.Color('#3d7a58'),moss:new o.T.Color('#4f8a52'),dirt:new o.T.Color('#5d4c3c'),rock:new o.T.Color('#6f7486'),shore:new o.T.Color('#7d7460'),deep:new o.T.Color('#24404a')});
 let n=Math.sin(x*.17+z*.11)*.5+Math.sin(x*.05-z*.08)*.5;
 tmp.copy(G.a).lerp(G.b,.5+.5*n);
 if(z<L.moonEdge(x)-1)tmp.lerp(G.moss,.35);
 if(d<4.8)tmp.lerp(G.dirt,1-sstep(3.4,4.8,d));
 if(h<L.LAKE_LEVEL+.6)tmp.lerp(G.shore,sstep(L.LAKE_LEVEL+.6,L.LAKE_LEVEL,h));if(h<L.LAKE_LEVEL-.4)tmp.lerp(G.deep,.6);
}

export function buildSleepy(o,map){
 const {T,scene,field:F,L,batch:B,rand:R,mobile,anim}=o;
 const gx0=-40,gz0=-46,GW=260,GH=174,occ=new Uint8Array(GW*GH);
 const cell=(x,z)=>{let i=Math.floor(x-gx0),j=Math.floor(z-gz0);return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i};
 const mark=(x,z,r)=>{for(let j=Math.floor(z-r);j<=z+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++)if(Math.hypot(i+.5-x,j+.5-z)<=r){let k=cell(i+.5,j+.5);if(k>=0)occ[k]=1}};
 const free=(x,z)=>{let k=cell(x,z);return k>=0&&!occ[k]};
 const wet=(x,z)=>F.heightAt(x,z)<L.LAKE_LEVEL+.35;
 for(let z=gz0;z<gz0+GH;z++)for(let x=gx0;x<gx0+GW;x++){let cx=x+.5,cz=z+.5;if(F.distAt(cx,cz)<4.6||wet(cx,cz))occ[cell(cx,cz)]=1}
 mark(L.START_ZONE.x,L.START_ZONE.z,L.START_ZONE.r+2.5);
 // acqua del lago e dello stagno: un piano solo, si vede dove il terreno scende sotto il livello
 {let g=new T.PlaneGeometry(320,220,1,1);g.rotateX(-Math.PI/2);let w=new T.Mesh(g,waterMaterial(o,{deep:'#14284f',shallow:'#2f5f8f'}));w.position.set(90,L.LAKE_LEVEL,45);w.receiveShadow=true;scene.add(w);
  // riflesso della luna sul lago
  let rf=new T.Mesh(new T.PlaneGeometry(3,26),new T.MeshBasicMaterial({map:o.puff,color:'#cfd8ff',transparent:true,opacity:.35,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));rf.rotation.x=-Math.PI/2;rf.position.set(L.LAKE.x-4,L.LAKE_LEVEL+.05,L.LAKE.z-2);scene.add(rf);
  anim.push(t=>{rf.material.opacity=.28+.08*Math.sin(t*1.7);rf.scale.x=1+.15*Math.sin(t*2.3)});
  // ninfee
  for(let k=0;k<24;k++){let a=R()*Math.PI*2,r=Math.sqrt(R()),x=L.LAKE.x+Math.cos(a)*r*L.LAKE.rx*.85,z=L.LAKE.z+Math.sin(a)*r*L.LAKE.rz*.8;if(!wet(x,z))continue;B.add('cyl','#3f7f4a',[x,L.LAKE_LEVEL+.04,z],[.7+R()*.4,.05,.7+R()*.4],R()*6,{noShadow:true});if(R()<.35)B.add('ball',R()<.5?'#ffd1ee':'#ffffff',[x,L.LAKE_LEVEL+.22,z],[.22,.16,.22],0,{em:'#ff9ad8',ei:.6,noShadow:true})}}
 // ---- alberi giganti ----
 for(const g of L.GIANTS){giant(o,g);mark(g.x,g.z,g.r*2.2)}
 moonShrine(o,L.MOON_SHRINE);mark(L.MOON_SHRINE.x,L.MOON_SHRINE.z,7);
 owlVillage(o,L.OWL_VILLAGE,mark);
 for(const i of L.VINES){let [x,z]=L.TILE_POS[i];vinePost(o,x,z,mark)}
 // negozi: botteghe nei funghi giganti
 map.tiles.forEach((t,i)=>{if(t!=='shop')return;let [x,z]=L.TILE_POS[i],best=null;for(let a=0;a<16;a++){let an=a/16*Math.PI*2,px=x+Math.cos(an)*6.8,pz=z+Math.sin(an)*6.8,s=F.distAt(px,pz);if(s>5&&!wet(px,pz)&&(!best||s>best.s))best={x:px,z:pz,s}}if(best){mushroomHouse(o,best.x,best.z,'#e2585c',1.1);mark(best.x,best.z,3.4)}});
 // ---- lanterne lungo i sentieri ----
 F.roads.forEach((r,ri)=>{for(let i=0;i<r.pts.length-2;i+=ri?15:13){let [x,z]=r.pts[i],[x2,z2]=r.pts[i+2],tx=x2-x,tz=z2-z,l=Math.hypot(tx,tz)||1,nx=-tz/l,nz=tx/l,side=(i/13|0)%2?1:-1,lx=x+nx*side*3.9,lz=z+nz*side*3.9;if(F.distAt(lx,lz)>3.6&&!wet(lx,lz))lantern(o,lx,lz)}});
 // ---- funghi luminosi ai bordi dei sentieri ----
 const mcol=['#7fe8ff','#ff8ad8','#b58cff','#9dffb0'];
 for(let k=0;k<(mobile?160:300);k++){let r=F.roads[Math.floor(R()*F.roads.length)],p=r.pts[Math.floor(R()*r.pts.length)],a=R()*Math.PI*2,dd=4.4+R()*2.2,x=p[0]+Math.cos(a)*dd,z=p[1]+Math.sin(a)*dd;if(F.distAt(x,z)<4.2||wet(x,z))continue;mushroom(o,x,z,.45+R()*.6,mcol[Math.floor(R()*4)])}
 // ---- bosco ----
 let cnt=0,max=mobile?420:760;
 for(let k=0;k<6000&&cnt<max;k++){let x=-36+R()*252,z=-42+R()*150;if(!free(x,z))continue;let dd=F.distAt(x,z);if(dd<6.2)continue;
  let inBoard=x>0&&x<180&&z>0&&z<90;if(inBoard&&R()<.35)continue;
  let s=.9+R()*.8+(inBoard?0:.5);tree(o,x,z,s,R()<.45?'pine':'round');mark(x,z,1.5*s);cnt++}
 for(let k=0;k<(mobile?120:240);k++){let x=-30+R()*240,z=-30+R()*130;if(!free(x,z)||F.distAt(x,z)<5)continue;let y=F.heightAt(x,z);if(R()<.5)B.add('ico',['#2f6a4e','#3d7a58','#2a5c48'][k%3],[x,y+.3,z],[.9+R()*.6,.55,.9+R()*.6],R()*6,{flat:true});else B.add('ico','#6f7486',[x,y+.1,z],[.6+R()*.8,.4+R()*.4,.6+R()*.6],R()*6,{flat:true})}
 fireflies(o);
 zzz(o);
}

function tree(o,x,z,s,kind){
 const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z)-.05;
 if(kind==='pine'){B.add('cyl','#4a3a30',[x,y+.9*s,z],[.18*s,1.8*s,.18*s],0,{});B.add('cone','#1f4f48',[x,y+2.6*s,z],[1.7*s,3*s,1.7*s],R()*6,{foliage:.05,flat:true});B.add('cone','#28625a',[x,y+4.1*s,z],[1.25*s,2.4*s,1.25*s],R()*6,{foliage:.06,flat:true});B.add('cone','#327068',[x,y+5.3*s,z],[.8*s,1.7*s,.8*s],R()*6,{foliage:.07,flat:true});return}
 let g=['#2b5e4f','#33705a','#3f7d63','#24524a'];B.add('cyl','#4e3d33',[x,y+1.1*s,z],[.2*s,2.2*s,.2*s],0,{});
 B.add('ico',g[Math.floor(R()*4)],[x,y+3*s,z],[1.6*s,1.35*s,1.6*s],R()*6,{foliage:.05,flat:true});B.add('ico',g[Math.floor(R()*4)],[x+.7*s,y+2.5*s,z+.3*s],[1*s,.9*s,1*s],R()*6,{foliage:.05,flat:true});B.add('ico',g[Math.floor(R()*4)],[x-.5*s,y+3.6*s,z-.2*s],[.9*s,.8*s,.9*s],R()*6,{foliage:.05,flat:true});
}

function mushroom(o,x,z,s,col){const {batch:B,field:F}=o,y=F.heightAt(x,z);B.add('cyl','#efe6d8',[x,y+.35*s,z],[.13*s,.7*s,.13*s],0,{noShadow:true});B.add('ball',col,[x,y+.72*s,z],[.42*s,.24*s,.42*s],0,{em:col,ei:1.6,noShadow:true})}
function lantern(o,x,z){const {batch:B,field:F}=o,y=F.heightAt(x,z);B.add('cyl','#4a3a30',[x,y+1.25,z],[.1,2.5,.1],0,{});B.add('box','#4a3a30',[x+.35,y+2.45,z],[.8,.09,.09],0,{});B.add('cyl','#3a2e28',[x+.7,y+2.32,z],[.02,.25,.02],0,{noShadow:true});B.add('cyl6','#ffe3a0',[x+.7,y+1.95,z],[.24,.48,.24],0,{em:'#ffc25a',ei:2.4,noShadow:true});B.add('cone','#3a2e28',[x+.7,y+2.27,z],[.32,.22,.32],0,{noShadow:true})}

/** Albero gigante addormentato: tronco nodoso, radici, faccia che russa, casetta con le finestre accese. */
function giant(o,g){
 const {T,scene,field:F,batch:B,rand:R,anim,L}=o,y=F.heightAt(g.x,g.z)-.4,H=g.h,r=g.r;
 // tronco con corteccia deformata
 let geo=new T.CylinderGeometry(r*.62,r*1.05,H*.62,28,18,false);let p=geo.attributes.position;
 for(let k=0;k<p.count;k++){let px=p.getX(k),py=p.getY(k),pz=p.getZ(k),a=Math.atan2(pz,px),t=(py+H*.31)/(H*.62),bump=1+.07*Math.sin(a*7+py*.3)+.05*Math.sin(a*13-py*.5)+.12*sstep(.15,0,t);p.setX(k,px*bump+Math.sin(t*3+g.x)*r*.18);p.setZ(k,pz*bump)}
 geo.computeVertexNormals();
 let bark=new T.MeshStandardMaterial({color:'#6e5444',roughness:.95});bark.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>','#include <begin_vertex>\nvB=position;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vB;').replace('#include <color_fragment>','#include <color_fragment>\n{float a=atan(vB.z,vB.x);float s=sin(a*24.+sin(vB.y*.35)*2.)*.5+.5;diffuseColor.rgb*=.72+.38*smoothstep(.2,.8,s);}')};bark.customProgramCacheKey=()=>'zz-bark';o.occlude(bark);
 let trunk=new T.Mesh(geo,bark);trunk.position.set(g.x,y+H*.31,g.z);trunk.castShadow=trunk.receiveShadow=true;scene.add(trunk);
 for(let k=0;k<7;k++){let a=k/7*Math.PI*2+R()*.4;B.add('cone','#5e4638',[g.x+Math.cos(a)*r*1.05,y+.9,g.z+Math.sin(a)*r*1.05],[r*.42,r*.9,r*.42],0,{rx:Math.sin(a)*.9,rz:-Math.cos(a)*.9,flat:true})}
 // rami e chioma
 const top=y+H*.6;
 for(let k=0;k<5;k++){let a=k/5*Math.PI*2+g.x,len=r*2.2;B.add('cyl','#5e4638',[g.x+Math.cos(a)*len*.45,top+1.5,g.z+Math.sin(a)*len*.45],[r*.2,len,r*.2],0,{rx:Math.sin(a)*1.05,rz:-Math.cos(a)*1.05})}
 let blobs=[[0,H*.72,0,r*2.6],[r*1.8,H*.66,r*.6,r*1.9],[-r*1.7,H*.68,-r*.5,r*2],[r*.4,H*.66,-r*1.9,r*1.8],[-r*.4,H*.64,r*1.9,r*1.8],[0,H*.86,0,r*1.7]];
 for(const [bx,by,bz,bs] of blobs)B.add('ico',['#24524a','#2b5e4f','#1f4a44'][Math.floor(R()*3)],[g.x+bx,y+by,g.z+bz],[bs,bs*.75,bs],R()*6,{foliage:.03,flat:true});
 for(let k=0;k<12;k++){let a=R()*Math.PI*2,rr=r*(1+R()*1.6);B.add('ball',['#ffe27a','#ff9ad8','#7fe8ff'][k%3],[g.x+Math.cos(a)*rr,y+H*.6+R()*H*.18,g.z+Math.sin(a)*rr],[.32,.32,.32],0,{em:['#ffc93a','#ff6fc8','#4fd8ff'][k%3],ei:2.2,noShadow:true})}
 // faccia addormentata verso il centro del tabellone
 if(g.face){let ang=Math.atan2(90-g.x,45-g.z),fy=y+H*.22,fr=r*.92,fx=g.x+Math.sin(ang)*fr,fz=g.z+Math.cos(ang)*fr,M=o.mat('#2a1c16',{rough:.9});
  const at=(dx,dy,dd=0)=>[fx+Math.cos(ang)*dx+Math.sin(ang)*dd,fy+dy,fz-Math.sin(ang)*dx+Math.cos(ang)*dd];
  for(let s of [-1,1]){let e=new T.Mesh(new T.TorusGeometry(r*.2,r*.035,6,16,Math.PI),M);e.position.set(...at(s*r*.32,r*.35,.05));e.rotation.set(0,ang,Math.PI);scene.add(e);let ch=new T.Mesh(new T.CircleGeometry(r*.13,16),o.mat('#c86a6a',{rough:.8}));ch.position.set(...at(s*r*.5,r*.05,.06));ch.rotation.y=ang;scene.add(ch)}
  let nose=new T.Mesh(new T.SphereGeometry(r*.16,12,8),o.mat('#7a5c4a'));nose.position.set(...at(0,r*.12,.12));scene.add(nose);
  let mouth=new T.Mesh(new T.TorusGeometry(r*.11,r*.035,6,16),M);mouth.position.set(...at(0,-r*.22,.06));mouth.rotation.y=ang;scene.add(mouth);
  anim.push(t=>{let s=1+.25*Math.sin(t*1.3+g.x);mouth.scale.set(s,s,1)});
  (o.zz||(o.zz=[])).push({x:fx+Math.sin(ang)*.8,y:fy+r*.6,z:fz+Math.cos(ang)*.8,ph:R()*6})}
 // casetta sull'albero con le finestre accese
 {let ang=g.x*.7,hy=y+H*.42,hx=g.x+Math.cos(ang)*(r*.9+1.6),hz=g.z+Math.sin(ang)*(r*.9+1.6);
  B.add('cyl','#7a5a44',[g.x,hy-.2,g.z],[r*.95+2.4,.35,r*.95+2.4],0,{});
  for(let k=0;k<16;k++){let a=k/16*Math.PI*2;B.add('cyl','#5e4638',[g.x+Math.cos(a)*(r*.95+2.3),hy+.35,g.z+Math.sin(a)*(r*.95+2.3)],[.07,.9,.07],0,{noShadow:true})}
  B.add('boxB','#a77d5a',[hx,hy,hz],[3,2.6,3],-ang,{});B.add('cone4','#5a4a8a',[hx,hy+3.4,hz],[2.7,1.8,2.7],-ang+Math.PI/4,{flat:true});
  for(let s of [-1,1])B.add('box','#ffd27a',[hx+Math.cos(ang)*1.52,hy+1.4,hz+Math.sin(ang)*1.52+s*.0],[.08,.8,.7],-ang,{em:'#ffb84a',ei:2.2,noShadow:true});
  B.add('box','#ffd27a',[hx-Math.sin(ang)*1.52,hy+1.4,hz+Math.cos(ang)*1.52],[.7,.8,.08],-ang,{em:'#ffb84a',ei:2.2,noShadow:true})}
}

function moonShrine(o,p){
 const {T,scene,field:F,batch:B,anim}=o,y=F.heightAt(p.x,p.z);
 B.add('cyl','#c9c4dc',[p.x,y+.2,p.z],[5.2,.4,5.2],0,{});B.add('cyl','#e6e1f5',[p.x,y+.5,p.z],[4.2,.3,4.2],0,{});
 for(let k=0;k<8;k++){let a=k/8*Math.PI*2;B.add('boxB','#b9b4cf',[p.x+Math.cos(a)*4.6,y+.3,p.z+Math.sin(a)*4.6],[.7,2.6+(k%2)*1.2,.7],a,{});B.add('ball','#cfe0ff',[p.x+Math.cos(a)*4.6,y+3.4+(k%2)*1.2,p.z+Math.sin(a)*4.6],[.28,.28,.28],0,{em:'#9fc4ff',ei:2.4,noShadow:true})}
 let moon=new T.Mesh(new T.TorusGeometry(2.4,.75,16,40,Math.PI*1.25),new T.MeshStandardMaterial({color:'#fff4cf',emissive:'#ffe7a0',emissiveIntensity:1.4,roughness:.4}));moon.position.set(p.x,y+5.4,p.z);moon.rotation.z=.9;moon.castShadow=true;scene.add(moon);
 anim.push(t=>{moon.position.y=y+5.4+Math.sin(t*.9)*.35;moon.rotation.y=Math.sin(t*.3)*.6});
}

function owlVillage(o,p,mark){
 const {T,scene,field:F,batch:B,rand:R,anim}=o;
 const huts=[[0,0],[-6,-3],[6,-2.5],[-3.5,4.5],[4.5,4.2]];
 for(const [dx,dz] of huts){let x=p.x+dx,z=p.z+dz;if(F.distAt(x,z)<6.5)continue;let y=F.heightAt(x,z);mark(x,z,3);
  for(let q=0;q<4;q++)B.add('cyl','#5e4638',[x+(q%2-.5)*1.8,y+.9,z+((q>>1)-.5)*1.8],[.13,1.8,.13],0,{});
  B.add('cyl','#b0855c',[x,y+2.9,z],[1.6,2.2,1.6],0,{});B.add('cone','#6a4ea0',[x,y+4.9,z],[2.2,1.9,2.2],R()*6,{flat:true});
  let ang=Math.atan2(90-x,45-z);B.add('cyl','#ffd27a',[x+Math.sin(ang)*1.55,y+3.1,z+Math.cos(ang)*1.55],[.45,.08,.45],ang,{em:'#ffb84a',ei:2.4,noShadow:true,rx:Math.PI/2});
  B.add('box','#7a5a44',[x+Math.sin(ang)*2.2,y+1.8,z+Math.cos(ang)*2.2],[1.3,.1,1.2],ang,{});
  // gufo sul tetto
  let oy=y+6;B.add('ball','#8a6a50',[x,oy,z],[.55,.65,.5],0,{});for(let s of [-1,1]){B.add('ball','#fff1c8',[x+Math.cos(ang)*s*.22+Math.sin(ang)*.42,oy+.2,z-Math.sin(ang)*s*.22+Math.cos(ang)*.42],[.18,.18,.1],ang,{em:'#ffe08a',ei:1.4,noShadow:true});B.add('cone','#8a6a50',[x+Math.cos(ang)*s*.3,oy+.65,z-Math.sin(ang)*s*.3],[.12,.3,.12],0,{})}}
 // ponticelli di corda tra le capanne
 const rope=(a,b)=>{let A=new T.Vector3(p.x+a[0],F.heightAt(p.x+a[0],p.z+a[1])+1.9,p.z+a[1]),Bv=new T.Vector3(p.x+b[0],F.heightAt(p.x+b[0],p.z+b[1])+1.9,p.z+b[1]),M=A.clone().lerp(Bv,.5);M.y-=.8;let cur=new T.QuadraticBezierCurve3(A,M,Bv);for(let s of [-.5,.5]){let tb=new T.Mesh(new T.TubeGeometry(cur,12,.05,4),o.mat('#c9a77a'));tb.position.z=s;scene.add(tb)}for(let k=1;k<10;k++){let q=cur.getPoint(k/10);B.add('box','#8a6a50',[q.x,q.y-.05,q.z],[.35,.08,1.1],Math.atan2(Bv.x-A.x,Bv.z-A.z)+Math.PI/2,{noShadow:true})}};
 rope(huts[0],huts[1]);rope(huts[0],huts[2]);
}

function mushroomHouse(o,x,z,col,s){
 const {batch:B,field:F}=o,y=F.heightAt(x,z);
 B.add('cyl','#f3ead8',[x,y+1.4*s,z],[1.3*s,2.8*s,1.3*s],0,{});B.add('ball',col,[x,y+3.2*s,z],[2.6*s,1.5*s,2.6*s],0,{});
 for(let k=0;k<6;k++){let a=k/6*Math.PI*2;B.add('ball','#ffffff',[x+Math.cos(a)*1.6*s,y+3.9*s,z+Math.sin(a)*1.6*s],[.35*s,.15*s,.35*s],0,{noShadow:true})}
 let ang=Math.atan2(90-x,45-z);B.add('box','#5e4638',[x+Math.sin(ang)*1.28*s,y+.75*s,z+Math.cos(ang)*1.28*s],[.9*s,1.5*s,.1],ang,{});B.add('cyl','#ffd27a',[x+Math.sin(ang+.9)*1.3*s,y+1.9*s,z+Math.cos(ang+.9)*1.3*s],[.3*s,.06,.3*s],ang+.9,{em:'#ffb84a',ei:2.4,noShadow:true,rx:Math.PI/2});
 B.add('box','#3b2a5a',[x+Math.sin(ang)*2.2*s,y+4.7*s,z+Math.cos(ang)*2.2*s],[2.2*s,.7*s,.1],ang,{em:'#ffcf5a',ei:.3});
}

/** Liana appesa a un ramo accanto alle caselle delle liane (5 e 21). */
function vinePost(o,x,z,mark){
 const {T,scene,field:F,batch:B}=o;let best=null;for(let a=0;a<12;a++){let an=a/12*Math.PI*2,px=x+Math.cos(an)*6,pz=z+Math.sin(an)*6,s=F.distAt(px,pz);if(!best||s>best.s)best={x:px,z:pz,s}}
 let y=F.heightAt(best.x,best.z),ty=F.heightAt(x,z);mark(best.x,best.z,2);
 B.add('cyl','#5e4638',[best.x,y+4.5,best.z],[.45,9,.45],0,{});B.add('ico','#2b5e4f',[best.x,y+9.6,best.z],[2.6,1.8,2.6],0,{foliage:.04,flat:true});
 let dx=x-best.x,dz=z-best.z;B.add('cyl','#5e4638',[best.x+dx*.5,y+8.4,best.z+dz*.5],[.22,Math.hypot(dx,dz),.22],0,{rx:Math.cos(Math.atan2(dx,dz))*Math.PI/2*0+Math.PI/2*Math.cos(Math.atan2(dx,dz)),rz:-Math.PI/2*Math.sin(Math.atan2(dx,dz))});
 let A=new T.Vector3(x,y+8.4,z),Bv=new T.Vector3(x+.3,ty+2.4,z+.2);let cur=new T.QuadraticBezierCurve3(A,new T.Vector3(x+1,(A.y+Bv.y)/2,z+.6),Bv);let vine=new T.Mesh(new T.TubeGeometry(cur,16,.09,5),o.mat('#3f8a4a'));vine.castShadow=true;scene.add(vine);
 for(let k=1;k<9;k++){let q=cur.getPoint(k/9);B.add('ico',k%2?'#5fb05a':'#4a9a4e',[q.x+.15,q.y,q.z],[.32,.16,.22],k,{noShadow:true})}
 o.anim.push(t=>{vine.rotation.z=Math.sin(t*1.2+x)*.02});
}

/** Lucciole: punti luminosi che fluttuano sopra il bosco (animati nello shader). */
function fireflies(o){
 const {T,scene,rand:R,field:F}=o,N=o.mobile?260:520,pos=new Float32Array(N*3),ph=new Float32Array(N);
 for(let k=0;k<N;k++){let x=-10+R()*200,z=-10+R()*110;pos[k*3]=x;pos[k*3+1]=F.heightAt(x,z)+.8+R()*4.5;pos[k*3+2]=z;ph[k]=R()*100}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('aPh',new T.BufferAttribute(ph,1));
 let m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{uT:o.time,uS:{value:o.mobile?24:30}},
  vertexShader:'uniform float uT,uS;attribute float aPh;varying float vA;void main(){vec3 p=position;p.x+=sin(uT*.4+aPh)*1.2;p.y+=sin(uT*.7+aPh*1.3)*.6;p.z+=cos(uT*.35+aPh*.7)*1.2;vA=.35+.65*smoothstep(-.2,1.,sin(uT*2.2+aPh*3.));vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=uS*vA/max(1.,-mv.z*.08);gl_Position=projectionMatrix*mv;}',
  fragmentShader:'varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(vec3(1.,.95,.45)*2.4*a*vA,a*vA);}'});
 let pts=new T.Points(g,m);pts.frustumCulled=false;scene.add(pts);
}

/** «Zzz» che salgono dagli alberi addormentati. */
function zzz(o){
 const {T,scene,anim}=o;if(!o.zz)return;let cv=document.createElement('canvas');cv.width=cv.height=128;let c=cv.getContext('2d');c.font='900 92px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=10;c.strokeStyle='#2a1d63';c.strokeText('Z',64,68);c.fillStyle='#e9e4ff';c.fillText('Z',64,68);
 let tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;const list=[];
 for(const z of o.zz)for(let k=0;k<3;k++){let sp=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));scene.add(sp);list.push({sp,z,k})}
 anim.push(t=>list.forEach(({sp,z,k})=>{let p=((t*.25+k/3+z.ph)%1);sp.position.set(z.x+p*2.4+Math.sin(t+k)*.3,z.y+p*6,z.z);let s=(.9+p*1.8);sp.scale.set(s,s,1);sp.material.opacity=Math.sin(p*Math.PI)}));
}
