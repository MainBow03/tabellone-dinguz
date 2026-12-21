// Star Party — L'Isola dei Dadi, mappa "Castello Maledetto": percorso, terreno e scenario 3D.
// Solo grafica: le regole stanno in castle-rules.js. Stesso stile delle altre mappe (forme morbide, shader di dettaglio).
// Si parte dal cancello del cimitero, si attraversa il ponte levatoio e il cortile, si entra nei saloni,
// si sale con la fune al secondo piano e con la seconda fune sulla torre della strega, fino alla Corona.
import {detailTerrain,cobblePath,foliage,islandWind} from "./island-terrain.js";
import {CASTLE_GATES,PASSAGE,BAT,KEY,DOOR,TRAP,RAVEN,GHOST,POTION,MIDNIGHT,CDUEL,MIRROR} from "./castle-rules.js";

export const CASTLE_FOG='#8f86ab';
export const CASTLE_SKY={top:'#241c4d',mid:'#5d4f92',horizon:'#f2ae8f',sun:'#ffd2a1'};
const TAU=Math.PI*2,D=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};

/* ——— Il percorso ———
   Tutto è centrato sulla torre (0,0). Raggi: cimitero 110–180, fossato 106–118, mura 100–105,
   cortile 66–100, mastio 0–66 (pianterreno a quota 3, ballatoio del secondo piano tra r 10.5 e 31 a quota 17),
   torre r 10 con la scala esterna a chiocciola (caselle 97–118) e la terrazza della Corona in cima. */
export const KEEP_R=62,CURTAIN_R=100,MOAT_IN=106,MOAT_OUT=118,MEZZ_IN=10.5,MEZZ_OUT=31,MEZZ_Y=17,TOWER_R=10,FLOOR_Y=3;
const pol=(deg,r)=>[Math.cos(deg*D)*r,Math.sin(deg*D)*r];
const SEGS=[
 {a:0,b:24,k:[[86,176],[96,172],[107,169],[118,166],[128,160],[137,149],[143,135],[148,121],[150,111]].map(q=>pol(...q))},
 {a:24,b:48,k:[[150,111],[150,98],[156,88],[172,82],[195,81],[220,81],[244,81],[262,77],[272,70],[276,64]].map(q=>pol(...q))},
 {a:48,b:72,k:[[276,64],[281,55],[293,47],[320,45],[350,45],[380,45],[410,45],[440,45],[461,43],[474,38],[480,34]].map(q=>pol(...q))},
 {a:73,b:96,k:[[120,28.5],[131,25.5],[150,25],[180,25],[210,25],[240,25],[270,25],[300,25],[330,25],[360,25],[390,25],[414,24.5],[430,22.5],[436,21]].map(q=>pol(...q))}
];
for(let s of SEGS){let k=s.k,n=k.length-1;s.spline=t=>{let m=Math.min(n-1,Math.floor(t*n)),u=t*n-m,a=k[Math.max(0,m-1)],b=k[m],c=k[m+1],d=k[Math.min(n,m+2)];return [0,1].map(j=>.5*((2*b[j])+(-a[j]+c[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u*u+(-a[j]+3*b[j]-3*c[j]+d[j])*u*u*u))};
 s.samples=[];let len=0;for(let i=0;i<=900;i++){let p=s.spline(i/900);if(i)len+=Math.hypot(p[0]-s.samples[i-1].x,p[1]-s.samples[i-1].z);s.samples.push({x:p[0],z:p[1],d:len})}s.len=len}
function segPoint(s,i){let d=s.len*(i-s.a)/(s.b-s.a),lo=0,hi=s.samples.length-1;while(hi-lo>1){let m=(hi+lo)>>1;if(s.samples[m].d<d)lo=m;else hi=m}let a=s.samples[lo],b=s.samples[hi],f=(d-a.d)/(b.d-a.d||1);return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f}}
function lerpTable(t,i){let j=1;while(j<t.length-1&&i>t[j][0])j++;let [a,h]=t[j-1],[b,k]=t[j];return h+(k-h)*clamp((i-a)/(b-a),0,1)}
const HY=[[0,1.9],[20,2.2],[23,2.9],[24,3.1],[25,2.7],[47,2.7],[48,FLOOR_Y+.35],[72,FLOOR_Y+.35]];
const SPIRAL_A0=76*D,SPIRAL_STEP=.5;
const SY=[[97,31.5],[118,80.6],[119,81.7],[120,81.9]],SR=[[97,14],[117,14],[118,12.6],[119,6.6],[120,0]];
export function spiralAt(i){let a=SPIRAL_A0+(i-97)*SPIRAL_STEP,r=lerpTable(SR,i);return {x:Math.cos(a)*r,z:Math.sin(a)*r,y:lerpTable(SY,i),a,r}}
// Funi: dalla casella si va alla corda, si sale in verticale, poi si mette piede sul piano di sopra.
function ropeSeg(i,from,to,ropeR,deg){let k=i-from,y0=from===72?FLOOR_Y+.35:MEZZ_Y+.6,y1=from===72?MEZZ_Y+.6:SY[0][1],r0=Math.hypot(to.x0,to.z0),c=Math.cos(deg*D),s=Math.sin(deg*D);
 if(k<.15){let r=mix(r0,ropeR,k/.15);return {x:c*r,z:s*r,y:y0}}
 if(k<.85){return {x:c*ropeR,z:s*ropeR,y:mix(y0,y1+.1,smooth((k-.15)/.7))}}
 let r=mix(ropeR,to.r1,(k-.85)/.15);return {x:c*r,z:s*r,y:y1}}
export const ROPES={72:{deg:120,r:32,top:MEZZ_Y+.6,bottom:FLOOR_Y},96:{deg:76,r:18,top:SY[0][1],bottom:MEZZ_Y}};
export function castlePoint(i){
 i=clamp(i,0,120);
 if(i>=97){let s=spiralAt(i);return {x:s.x,y:s.y,z:s.z}}
 if(i>72&&i<73)return ropeSeg(i,72,{x0:pol(480,34)[0],z0:pol(480,34)[1],r1:28.5},32,120);
 if(i>96&&i<97)return ropeSeg(i,96,{x0:pol(436,21)[0],z0:pol(436,21)[1],r1:14},18,76);
 let s=SEGS.find(q=>i>=q.a&&i<=q.b),p=segPoint(s,i),y=i>=73?MEZZ_Y+.6:lerpTable(HY,i)+(i<23?.3*Math.sin(i*.55):0);return {x:p.x,y,z:p.z};
}
export const CASTLE_CENTER={x:0,y:30,z:0};
export const CASTLE_INTRO_STOPS=[0,24,48,72,96,120];
export const castleZoneOf=i=>Math.min(4,Math.floor(i/24));
const route=Array.from({length:481},(_,i)=>castlePoint(i/4));
const outside=route.slice(0,97);
function nearest(x,z,list=route){let best=Infinity,index=0;for(let i=0;i<list.length;i++){let p=list[i],d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;index=i}}return {d:Math.sqrt(best),i:index/4,p:list[index]}}

/* ——— Terreno ——— */
function relief(x,z){let r=Math.hypot(x,z),a=Math.atan2(z,x);
 let h=1.6+.9*Math.sin(x*.035)*Math.cos(z*.031)+.5*Math.sin(x*.11+z*.07)+.25*Math.cos(x*.23-z*.19);
 h+=smooth((r-205)/50)*(24+10*Math.sin(a*4+.4)+6*Math.cos(a*9))+smooth((r-255)/60)*(26+12*Math.sin(a*3+1.1));
 // Un dosso dietro il cimitero, con le lapidi sul fianco.
 let dc=Math.hypot(x-pol(118,198)[0],z-pol(118,198)[1]);h+=9*Math.exp(-(dc*dc)/1400);
 return h}
function land(x,z){
 let r=Math.hypot(x,z);
 if(r<KEEP_R+4)return FLOOR_Y;
 if(r<MOAT_IN-1)return 2;
 if(r<MOAT_OUT){let t=Math.min(r-(MOAT_IN-1),MOAT_OUT-r);return 2-smooth(t/4)*6.5}
 let h=relief(x,z),n=nearest(x,z,outside),edge=smooth((r-MOAT_OUT)/6);
 h=mix(2.1,h,edge);
 return mix(h,n.p.y-.55,1-smooth((n.d-5)/12))}
export function castleGround(x,z){return land(x,z)}
// Per camera e ombre delle pedine anche muri, ballatoio e torre contano come "terreno".
function solid(x,z){let r=Math.hypot(x,z),h=land(x,z);
 if(r<TOWER_R+.3)return 84;
 if(r>=MEZZ_IN&&r<=MEZZ_OUT-.5)h=Math.max(h,MEZZ_Y);
 if(r>=KEEP_R&&r<=KEEP_R+4.5){let a=((Math.atan2(z,x)/D)%360+360)%360;if(Math.abs(a-276)>6)h=Math.max(h,27)}
 if(r>=CURTAIN_R&&r<=CURTAIN_R+5){let a=((Math.atan2(z,x)/D)%360+360)%360;if(Math.abs(a-150)>7)h=Math.max(h,16)}
 return h}

/* ——— Pietra: mattoni sui muri, lastre sui pavimenti (anche nelle istanze) ——— */
function stone(mat,{scale=1,key='w'}={}){
 mat.customProgramCacheKey=()=>'castle-stone-'+key+scale;
 mat.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCW;varying vec3 vCN;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n{vec4 cw=vec4(transformed,1.);vec3 cn=objectNormal;\n#ifdef USE_INSTANCING\ncw=instanceMatrix*cw;cn=mat3(instanceMatrix)*cn;\n#endif\ncw=modelMatrix*cw;vCW=cw.xyz;vCN=normalize(mat3(modelMatrix)*cn);}');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCW;varying vec3 vCN;float cH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float cN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(cH(i),cH(i+vec2(1,0)),f.x),mix(cH(i+vec2(0,1)),cH(i+vec2(1,1)),f.x),f.y);}').replace('#include <color_fragment>',`#include <color_fragment>
  {vec3 n=normalize(vCN);vec2 uv;float flo=step(.6,abs(n.y));
   if(flo>.5)uv=vCW.xz*.5;else{vec2 t=normalize(vec2(-n.z,n.x)+1e-5);uv=vec2(dot(vCW.xz,t)*.55,vCW.y*1.1);}
   uv*=${scale.toFixed(2)};float row=floor(uv.y);uv.x+=mod(row,2.)*.5;vec2 id=floor(uv),f=fract(uv);
   float m=min(min(f.x,1.-f.x)*(flo>.5?1.:1.),min(f.y,1.-f.y)*(flo>.5?1.:2.));float mortar=smoothstep(.0,.07,m);
   float tone=.74+.34*cH(id);float grit=.86+.2*cN(vCW.xz*1.7+vCW.y*1.3);
   float moss=smoothstep(.55,.85,cN(vCW.xz*.21+vCW.y*.15))*(1.-flo)*.35;
   vec3 c=diffuseColor.rgb*mix(.42,tone*grit,mortar);c=mix(c,c*vec3(.72,.95,.6),moss);diffuseColor.rgb=c;}`);
 };
 mat.needsUpdate=true;return mat;
}

/* ——— Scenario ——— */
export function castleScenery(T,scene,point,opts={}){
 const mobile=opts.mobile;let seed=60617;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const mats=new Map(),mat=(c,e=0,rough=.86)=>{let k=c+'|'+e+'|'+rough;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:rough}));return mats.get(k)};
 const stoneMats=new Map(),smat=(c,s=1)=>{let k=c+'|'+s;if(!stoneMats.has(k))stoneMats.set(k,stone(new T.MeshStandardMaterial({color:c,roughness:.93}),{scale:s,key:c.slice(1)}));return stoneMats.get(k)};
 const mesh=(g,m,x=0,y=0,z=0,p=scene)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const G={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,16),cyl8:new T.CylinderGeometry(1,1,1,8),cyl6:new T.CylinderGeometry(1,1,1,6),cone:new T.ConeGeometry(1,1,16),cone8:new T.ConeGeometry(1,1,8),ball:new T.SphereGeometry(1,12,9),half:new T.SphereGeometry(1,16,8,0,TAU,0,Math.PI/2),leaf:new T.IcosahedronGeometry(1,0),torus:new T.TorusGeometry(1,.1,6,24)};
 const box=(w,h,d,c,x,y,z,p=scene,m)=>{let o=mesh(G.box,m||mat(c),x,y,z,p);o.scale.set(w,h,d);return o};
 const sbox=(w,h,d,c,x,y,z,p=scene,s=1)=>box(w,h,d,c,x,y,z,p,smat(c,s));
 const cyl=(r,h,c,x,y,z,p=scene,geo=G.cyl,m)=>{let o=mesh(geo,m||mat(c),x,y,z,p);o.scale.set(r,h,r);return o};
 const ball=(x,y,z,sx,sy,sz,c,p=scene,e=0)=>{let o=mesh(G.ball,mat(c,e),x,y,z,p);o.scale.set(sx,sy,sz);return o};
 const tube=(pts,r,c,p=scene,e=0,seg,m)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>q.isVector3?q:new T.Vector3(...q))),seg||Math.max(10,pts.length*5),r,6,false),m||mat(c,e),0,0,0,p);
 const glowMat=(c,k=2.4)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),toneMapped:true});
 const dyn=new Set(),flames=[];
 // Fiamma tremolante (torce, bracieri, candele): solo materiali basic, poi animata in update.
 function flame(x,y,z,s=1,p=scene,col='#ffb347'){let o=mesh(G.cone8,glowMat(col,2.6),x,y+s*.55,z,p);o.scale.set(s*.32,s*1.1,s*.32);let core=mesh(G.cone8,glowMat('#fff2b0',3),x,y+s*.4,z,p);core.scale.set(s*.15,s*.6,s*.15);flames.push({o,core,s,ph:rand()*TAU});dyn.add(o);dyn.add(core);return o}
 function torch(x,y,z,p=scene){cyl(.12,1.2,'#4a3322',x,y,z,p,G.cyl6);cyl(.22,.3,'#2f2f35',x,y+.65,z,p,G.cyl6);flame(x,y+.75,z,1,p)}

 // Terreno: erba secca del cimitero, fango del fossato, ciottoli del cortile; colline viola all'orizzonte.
 const N=mobile?150:200,span=640,vertices=[],colors=[],indices=[];
 const grass=new T.Color('#5f6150'),dark=new T.Color('#3f4238'),mud=new T.Color('#4a3f33'),court=new T.Color('#9c9282'),hill=new T.Color('#5b5670'),dirt=new T.Color('#7f6a4d');
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){let x=(i/N-.5)*span,z=(j/N-.5)*span,y=land(x,z),r=Math.hypot(x,z),col;
  if(r<MOAT_IN-1)col=court.clone().multiplyScalar(.92+.1*Math.sin(x*.4)*Math.cos(z*.37));
  else if(r<MOAT_OUT+1)col=mud.clone().lerp(dark,smooth((y+1)/3));
  else{col=grass.clone().lerp(dark,.5+.5*Math.sin(x*.07+z*.05)*Math.cos(z*.09-x*.04));col.lerp(hill,smooth((y-10)/18)*.8);let n=nearest(x,z,outside);col.lerp(dirt,(1-smooth((n.d-4)/8))*.5)}
  col.multiplyScalar(.92+.08*Math.sin(x*.21)*Math.cos(z*.19));vertices.push(x,y,z);colors.push(col.r,col.g,col.b);if(i&&j){let a=j*(N+1)+i;indices.push(a-N-2,a-1,a,a-N-2,a,a-N-1)}}
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
 const terrain=mesh(geo,detailTerrain(new T.MeshStandardMaterial({vertexColors:true,roughness:1})));
 // Acqua torbida del fossato, verde e lenta, con riflessi della luna.
 const water=new T.ShaderMaterial({fog:true,transparent:true,uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{time:{value:0}}]),
  vertexShader:'#include <fog_pars_vertex>\nvarying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
  fragmentShader:'#include <fog_pars_fragment>\nuniform float time;varying vec3 wp;void main(){float w=sin(wp.x*.23+time*.4)*sin(wp.z*.19-time*.35)+.5*sin(wp.x*.57-wp.z*.43+time*.8);vec3 c=mix(vec3(.05,.12,.11),vec3(.13,.24,.2),.5+.25*w);vec3 v=normalize(cameraPosition-wp);float fres=pow(clamp(1.-v.y,0.,1.),3.);c=mix(c,vec3(.55,.5,.72),fres*.45);float spark=pow(max(0.,sin(wp.x*1.2+time*1.6)*sin(wp.z*1.05-time*1.3)),26.);c+=vec3(.6,.55,.8)*spark*.4;gl_FragColor=vec4(pow(c,vec3(2.2)),.92);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}'});
 let moat=mesh(new T.RingGeometry(MOAT_IN-1.5,MOAT_OUT+1.5,96,1),water,0,-.9,0);moat.rotation.x=-Math.PI/2;dyn.add(moat);

 // Nastri del sentiero: terra battuta fuori, ciottoli nel cortile, tappeto rosso nei saloni, assi al secondo piano.
 function ribbon(lo,hi,width,offset,col,kind){let v=[],c=[],al=[],idx=[],s0=Math.round(lo*4),s1=Math.round(hi*4),run=0,cc=new T.Color(col);for(let s=s0;s<=s1;s++){let p=route[s],a=route[Math.max(s0,s-1)],b=route[Math.min(s1,s+1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;if(s>s0)run+=Math.hypot(p.x-route[s-1].x,p.z-route[s-1].z);for(let side of [-1,1]){v.push(p.x+nx*width*side,p.y+offset,p.z+nz*width*side);c.push(cc.r,cc.g,cc.b);al.push(run,side)}if(s>s0){let k=(s-s0)*2;idx.push(k-2,k-1,k,k-1,k+1,k)}}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('uvx',new T.Float32BufferAttribute(al,2));g.setIndex(idx);g.computeVertexNormals();
  let m=new T.MeshStandardMaterial({vertexColors:true,roughness:kind==='carpet'?1:.9,side:T.DoubleSide});
  if(kind==='carpet'||kind==='plank'){m.customProgramCacheKey=()=>'castle-'+kind;m.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 uvx;varying vec2 vUx;').replace('#include <begin_vertex>','#include <begin_vertex>\nvUx=uvx;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vUx;').replace('#include <color_fragment>',kind==='carpet'?'#include <color_fragment>\n{float e=abs(vUx.y);float border=smoothstep(.72,.76,e)*(1.-smoothstep(.86,.9,e));float pat=step(.5,fract(vUx.x*.35+e*.6))*step(e,.5)*.12;diffuseColor.rgb=mix(diffuseColor.rgb*(1.-pat),vec3(.95,.72,.25),border*.85);diffuseColor.rgb*=.85+.15*sin(vUx.x*9.);}':'#include <color_fragment>\n{float p=fract(vUx.x*.85);float seam=smoothstep(.0,.06,p)*smoothstep(1.,.94,p);float id=floor(vUx.x*.85);float tone=.8+.24*fract(sin(id*91.7)*437.5);diffuseColor.rgb*=mix(.45,tone*(.93+.07*sin(vUx.y*9.+id*3.1)),seam);}')};}
  else cobblePath(m);
  return mesh(g,m)}
 ribbon(0,23.4,3.9,-.22,'#9a8467','dirt');ribbon(0,23.4,4.7,-.34,'#5e5040','dirt');
 ribbon(25.2,47.6,4.2,-.2,'#b9ad98','cobble');ribbon(25.2,47.6,5,-.3,'#6f675c','cobble');
 ribbon(48.6,72,3.3,-.16,'#a3202e','carpet');
 ribbon(73,96,3.6,-.12,'#9b6e46','plank');
 function sideAt(i,d,side=1){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;return {x:p.x-dz/l*d*side,z:p.z+dx/l*d*side,y:p.y,angle:Math.atan2(dx,dz)}}
 let occupied=[];function open(x,z,r){let n=nearest(x,z);return n.d>r+5.6&&!occupied.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r+.8)}
 function reserve(x,z,r){occupied.push({x,z,r})}
 const STONE='#8d8794',STONE2='#a29aa6',DARK='#5d5868',ROOF='#4b3f6b',ROOF2='#3c3456',WOOD='#5a3e2b';

 // ——— Il cancello del cimitero (partenza) ———
 {let p=point(0),q=point(.6),a=Math.atan2(q.x-p.x,q.z-p.z),g=new T.Group();g.position.set(p.x,land(p.x,p.z),p.z);g.rotation.y=a;scene.add(g);
  for(let s of [-1,1]){sbox(1.6,6,1.6,STONE2,s*5.2,3,0,g);box(2,.5,2,DARK,s*5.2,6.2,0,g);ball(s*5.2,7,0,.7,.7,.7,'#6f6a7a',g)}
  let bars=new T.Group();g.add(bars);for(let k=-6;k<=6;k++){if(Math.abs(k)<1)continue;let x=k*.72,h=4.4+Math.cos(k/6*Math.PI/2)*1.2;box(.1,h,.1,'#24212b',x,h/2,0,bars);mesh(G.cone8,mat('#24212b'),x,h+.25,0,bars).scale.set(.14,.5,.14)}
  tube([[-4.4,4.5,0],[0,6.4,0],[4.4,4.5,0]],.12,'#24212b',bars);tube([[-4.4,1.3,0],[4.4,1.3,0]],.08,'#24212b',bars);
  let sign=box(4.4,.9,.12,'#3b2c22',0,7.05,0,g);sign.rotation.z=.04;reserve(g.position.x,g.position.z,7)}
 // Recinto di ferro lungo il sentiero del cimitero.
 for(let side of [-1,1]){let pts=[];for(let i=.8;i<=22.6;i+=.5){let q=sideAt(i,6.4,side),y=land(q.x,q.z);pts.push([q.x,y+1.5,q.z]);let o=box(.1,1.9,.1,'#2b2833',q.x,y+.9,q.z);if(Math.round(i*2)%4===0){mesh(G.cone8,mat('#2b2833'),q.x,y+2,q.z).scale.set(.12,.35,.12)}}tube(pts,.05,'#2b2833',scene,0,240);tube(pts.map(p=>[p[0],p[1]-1,p[2]]),.04,'#2b2833',scene,0,240)}
 // Lapidi, croci, angeli di pietra e alberi morti.
 function tomb(x,z,kind){let y=land(x,z),g=new T.Group();g.position.set(x,y,z);g.rotation.y=rand()*TAU*.15+Math.atan2(x,z);g.rotation.z=(rand()-.5)*.18;scene.add(g);let c=['#8c8796','#9e98a3','#7b7784'][kind%3];
  if(kind%4===0){sbox(1.5,2.2,.4,c,0,1.1,0,g,1.6);let top=mesh(new T.CylinderGeometry(.75,.75,.4,16,1,false,0,Math.PI),smat(c,1.6),0,2.2,0,g);top.rotation.set(Math.PI/2,0,Math.PI/2)}
  else if(kind%4===1){sbox(.35,2.8,.35,c,0,1.4,0,g,1.6);sbox(1.6,.35,.35,c,0,2.1,0,g,1.6)}
  else if(kind%4===2){sbox(1.9,.5,1,c,0,.25,0,g,1.6);sbox(1.2,1.6,.35,c,0,1.3,-.2,g,1.6)}
  else{sbox(1.2,.4,2.4,c,0,.2,0,g,1.6);sbox(.9,1.2,.9,c,0,1,0,g,1.6);mesh(G.cone8,smat(c,1.6),0,2.4,0,g).scale.set(.6,1.6,.6)}
  sbox(1.7,.12,2.6,'#5f6b45',0,.03,.9,g)}
 for(let i=0;i<(mobile?70:120);i++){let q=sideAt(rand()*23,8+rand()*26,rand()<.5?-1:1);if(!open(q.x,q.z,1.2))continue;if(Math.hypot(q.x,q.z)<MOAT_OUT+4)continue;tomb(q.x,q.z,i);reserve(q.x,q.z,1.4)}
 const deadMat=new T.MeshStandardMaterial({color:'#3b3036',roughness:.95});
 function deadTree(x,z,h){let y=land(x,z)-.2,g=new T.Group();g.position.set(x,y,z);g.rotation.y=rand()*TAU;scene.add(g);let pts=[[0,0,0],[.3,h*.35,.1],[-.2,h*.7,0],[.2,h,-.1]];tube(pts,h*.05,'',g,0,12,deadMat);
  for(let k=0;k<5;k++){let t=.45+k*.11,a=k*2.3+rand(),l=h*(.35-k*.04),b=[-.1+.3*t,h*t,0],e=[b[0]+Math.cos(a)*l,b[1]+l*.45,b[2]+Math.sin(a)*l];tube([b,[(b[0]+e[0])/2,b[1]+l*.1,(b[2]+e[2])/2],e],h*.022,'',g,0,8,deadMat);if(k%2===0)tube([e,[e[0]+Math.cos(a+.8)*l*.4,e[1]+l*.25,e[2]+Math.sin(a+.8)*l*.4]],h*.012,'',g,0,6,deadMat)}return g}
 for(let i=0;i<(mobile?26:44);i++){let a=rand()*TAU,rr=MOAT_OUT+8+Math.sqrt(rand())*110,x=Math.cos(a)*rr,z=Math.sin(a)*rr;if(!open(x,z,2.5))continue;deadTree(x,z,7+rand()*7);reserve(x,z,3)}
 // Bosco di abeti scuri sulle colline al bordo.
 const pineMat=foliage(new T.MeshStandardMaterial({color:'#2f4a45',roughness:.9}),{sway:.05});const trunkMat=new T.MeshStandardMaterial({color:'#3b2a22',roughness:.95});
 for(let i=0;i<(mobile?220:420);i++){let a=rand()*TAU,rr=190+Math.sqrt(rand())*70,x=Math.cos(a)*rr,z=Math.sin(a)*rr;if(!open(x,z,2))continue;let y=land(x,z),h=9+rand()*9;let t=mesh(G.cyl6,trunkMat,x,y+h*.15,z);t.scale.set(h*.05,h*.3,h*.05);for(let k=0;k<3;k++){let o=mesh(G.cone8,pineMat,x,y+h*(.38+k*.2),z);o.scale.set(h*(.3-k*.07),h*.42,h*(.3-k*.07))}reserve(x,z,2.2)}
 // Zucche intagliate e lanterne lungo il sentiero.
 for(let i=1;i<23;i+=2.2){let q=sideAt(i,4.9,i%4<2?1:-1),y=land(q.x,q.z);let pk=ball(q.x,y+.45,q.z,.6,.45,.6,'#e5781f',scene,.25);cyl(.07,.35,'#3d5a26',q.x,y+.95,q.z,scene,G.cyl6);ball(q.x,y+.5,q.z,.45,.3,.45,'#ffcf5a',scene,2.2).scale.set(.62,.46,.62)}
 for(let i=2;i<23;i+=4){let q=sideAt(i,5.6,i%8<4?-1:1),y=land(q.x,q.z);cyl(.1,3.4,'#25222b',q.x,y+1.7,q.z,scene,G.cyl6);box(.55,.7,.55,'#25222b',q.x,y+3.6,q.z);ball(q.x,y+3.6,q.z,.22,.28,.22,'#ffcf6b',scene,2.2)}
 // Una piccola cappella in rovina sul dosso.
 {let c=pol(122,192),y=land(...c),g=new T.Group();g.position.set(c[0],y-.3,c[1]);g.rotation.y=-.6;scene.add(g);sbox(9,7,12,'#8a8392',0,3.5,0,g,1.2);let roof=mesh(G.cone,mat(ROOF2),0,9.3,0,g);roof.scale.set(7.4,4.6,8.6);roof.rotation.y=Math.PI/4;sbox(2.4,9,2.4,'#8a8392',0,4.5,6.5,g,1.2);mesh(G.cone8,mat(ROOF2),0,11,6.5,g).scale.set(2,4,2);box(1.6,3.2,.2,'#2a2230',0,1.6,7.75,g);box(.2,1.4,.12,'#ffd98a',0,12.6,6.5,g,glowMat('#ffd98a',1.2));reserve(c[0],c[1],10)}

 // ——— Fossato, mura e ponte levatoio ———
 // Mura circolari con merli e camminamento, otto torri con tetti a cono, il corpo di guardia con la saracinesca.
 const WALL_H=15,GATE_A=150;
 {let segs=72;for(let k=0;k<segs;k++){let a0=k*360/segs,a1=(k+1)*360/segs,am=(a0+a1)/2;if(Math.abs(am-GATE_A)<7)continue;let r=CURTAIN_R+2.5,len=2*r*Math.sin((a1-a0)*D/2)+.15,[x,z]=pol(am,r),g=new T.Group();g.position.set(x,0,z);g.rotation.y=-am*D+Math.PI/2;scene.add(g);
   sbox(len,WALL_H,5,STONE,0,WALL_H/2,0,g);box(len,.5,5.6,DARK,0,WALL_H+.25,0,g);for(let s of [-1,1])sbox(len*.45,1.7,.9,STONE2,s*len*.25,WALL_H+1.2,2.35,g);sbox(len*.45,1.3,.9,STONE2,0,WALL_H+1,-2.35,g)}
  for(let k=0;k<8;k++){let a=22.5+k*45;if(Math.abs(a-GATE_A)<16)continue;let [x,z]=pol(a,CURTAIN_R+2.5);cyl(6,WALL_H+7,STONE2,x,(WALL_H+7)/2,z,scene,G.cyl,smat(STONE2));box(.1,.1,.1,STONE,x,0,z);cyl(6.8,1.2,DARK,x,WALL_H+7.6,z,scene,G.cyl);for(let m=0;m<10;m++){let b=m*TAU/10;sbox(1.6,1.6,1.2,STONE2,x+Math.cos(b)*6.2,WALL_H+9,z+Math.sin(b)*6.2)}let roof=mesh(G.cone,mat(ROOF),x,WALL_H+13.5,z);roof.scale.set(7.2,9,7.2);cyl(.12,3,'#222',x,WALL_H+19,z,scene,G.cyl6);let flag=box(2.4,1.3,.06,k%2?'#6b2a7d':'#2c7a6b',x+1.2,WALL_H+20,z);flag.userData.flag=true;dyn.add(flag);reserve(x,z,7)}
  // Corpo di guardia: due torri quadrate, arco e saracinesca sollevata.
  let [gx,gz]=pol(GATE_A,CURTAIN_R+2.5),gg=new T.Group();gg.position.set(gx,0,gz);gg.rotation.y=-GATE_A*D+Math.PI/2;scene.add(gg);
  for(let s of [-1,1]){sbox(8,WALL_H+9,9,STONE2,s*8.5,(WALL_H+9)/2,0,gg);for(let m=-1;m<=1;m++)sbox(1.8,1.8,1.8,STONE2,s*8.5+m*3,WALL_H+9.9,4,gg);let roof=mesh(G.cone8,mat(ROOF),s*8.5,WALL_H+15,0,gg);roof.scale.set(6.2,8,6.2);roof.rotation.y=Math.PI/8;torch(s*5,8,5.2,gg)}
  sbox(9.2,WALL_H-8,6,STONE,0,WALL_H-(WALL_H-8)/2+1,0,gg);let arch=mesh(new T.TorusGeometry(4.6,.8,8,24,Math.PI),smat(STONE2),0,8.2,3.1,gg);
  let port=new T.Group();port.position.set(0,11.5,2.4);gg.add(port);for(let k=-4;k<=4;k++)box(.22,5,.22,'#2b2833',k*1.1,0,0,port);for(let k=0;k<4;k++)box(9.4,.2,.2,'#2b2833',0,-2+k*1.3,0,port);for(let k=-4;k<=4;k++)mesh(G.cone8,mat('#2b2833'),k*1.1,-2.8,0,port).scale.set(.16,.6,.16);
  let shield=cyl(2,.3,'#6b2a7d',0,WALL_H+4,4.6,gg,G.cyl6);shield.rotation.x=Math.PI/2;ball(0,WALL_H+4,4.8,.8,.8,.2,'#ffd45a',gg,.4)}
 // Torce sulle mura interne del cortile.
 for(let k=0;k<(mobile?10:16);k++){let a=GATE_A+18+k*20;if(a>GATE_A+340)break;let [x,z]=pol(a,CURTAIN_R-.4);torch(x,7,z)}
 // Ponte levatoio con catene (prova 24).
 const gates={};
 {let p=point(24),a=Math.atan2(p.z,p.x),g=new T.Group();g.position.set(Math.cos(a)*112,0,Math.sin(a)*112);g.rotation.y=-a+Math.PI/2;scene.add(g);
  let deck=new T.Group();deck.position.set(0,2.6,-7.2);g.add(deck);for(let k=0;k<12;k++)box(7.2,.42,1.15,k%2?'#6b4a32':'#7b5638',0,0,k*1.2+.4,deck);for(let s of [-1,1])box(.5,.6,14.4,'#3f2c1f',s*3.6,.2,7.2,deck);
  let chains=[];for(let s of [-1,1]){let c=tube([[s*3.8,13,-7],[s*3.9,8,0],[s*3.7,3,6.6]],.13,'#2b2833',g);chains.push(c)}
  for(let s of [-1,1]){sbox(1.4,5,1.4,STONE2,s*4.6,1.2,7.6,g);torch(s*4.6,3.9,7.6,g)}
  gates[24]={g,deck};dyn.add(g)}

 // ——— Il cortile dei corvi ———
 // Pozzo, carretti, fieno, bracieri, manichini da addestramento, una fontana stregata e un albero morto pieno di corvi.
 function well(x,z){let y=land(x,z),g=new T.Group();g.position.set(x,y,z);scene.add(g);cyl(2.2,1.6,'',0,.8,0,g,G.cyl,smat(STONE2,1.6));cyl(1.75,.1,'#1d3530',0,1.55,0,g);for(let s of [-1,1])box(.3,3.2,.3,WOOD,s*1.9,2.4,0,g);let roof=mesh(G.cone8,mat(ROOF2),0,4.6,0,g);roof.scale.set(2.8,1.6,2.8);roof.rotation.y=Math.PI/8;cyl(.12,3.8,WOOD,0,3.4,0,g,G.cyl6).rotation.z=Math.PI/2;cyl(.06,1.8,'#c9b58a',0,2.5,0,g,G.cyl6);box(.6,.6,.6,'#6b4a32',0,1.5,0,g);reserve(x,z,3)}
 function cart(x,z){let y=land(x,z),g=new T.Group();g.position.set(x,y,z);g.rotation.y=rand()*TAU;scene.add(g);box(3,.3,1.8,'#7b5638',0,1,0,g);for(let s of [-1,1])box(3,.7,.12,'#6b4a32',0,1.45,s*.9,g);for(let s of [-1,1]){let w=mesh(G.torus,mat('#3f2c1f'),.6,.75,s*1.05,g);w.scale.setScalar(.75);w.scale.z=2.5}cyl(.08,2.6,WOOD,-2.4,1,0,g,G.cyl6).rotation.z=1.3;ball(.3,1.6,0,1.2,.55,.75,'#c9a64a',g);reserve(x,z,2.5)}
 function brazier(x,z){let y=land(x,z);cyl(.15,1.6,'#2b2833',x,y+.8,z,scene,G.cyl6);let b=mesh(G.half,mat('#2b2833'),x,y+1.6,z);b.scale.set(.8,-.5,.8);flame(x,y+1.5,z,1.6);reserve(x,z,1.2)}
 function dummy(x,z){let y=land(x,z);cyl(.12,3,WOOD,x,y+1.5,z,scene,G.cyl6);box(1.8,.12,.12,WOOD,x,y+2.3,z);ball(x,y+2.4,z,.55,.75,.45,'#c9a64a');ball(x,y+3.3,z,.35,.35,.35,'#c9a64a');reserve(x,z,1.2)}
 function hay(x,z){let y=land(x,z),o=cyl(.9,1.1,'#d4b45a',x,y+.55,z,scene,G.cyl8);o.rotation.z=Math.PI/2;o.rotation.y=rand()*3;reserve(x,z,1.3)}
 const ravens=[];
 function crow(parent,x,y,z,s=1){let g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(s);parent.add(g);ball(0,0,0,.32,.3,.55,'#17151d',g);ball(0,.3,.4,.22,.22,.22,'#17151d',g);let bk=mesh(G.cone8,mat('#3a3440'),0,.28,.68,g);bk.scale.set(.07,.22,.07);bk.rotation.x=Math.PI/2;ball(.1,.36,.55,.04,.04,.04,'#ffd84a',g,1.5);let wings=[-1,1].map(s2=>{let w=box(.55,.05,.4,'#1d1a24',s2*.38,.05,0,g);w.userData.side=s2;return w});return {g,wings}}
 {let c=pol(205,82);/* fontana stregata al centro del cortile, lato ovest */}
 for(let [a,r,fn] of [[168,90,well],[186,72,cart],[228,92,cart],[204,71,hay],[207,73,hay],[240,72,dummy],[246,72.5,dummy],[252,72,dummy],[178,93,brazier],[214,93,brazier],[257,92,brazier],[196,92,hay]]){let [x,z]=pol(a,r);if(open(x,z,1.5))fn(x,z)}
 // Botti, casse e ciuffi d'erba sparsi nel cortile.
 for(let i=0;i<(mobile?40:70);i++){let a=(150+rand()*130)*D,rr=68+rand()*30,x=Math.cos(a)*rr,z=Math.sin(a)*rr;if(!open(x,z,1))continue;let y=land(x,z),k=i%4;if(k===0){cyl(.7,1.4,'#6b4a32',x,y+.7,z,scene,G.cyl8);cyl(.74,.12,'#2b2833',x,y+1.1,z,scene,G.cyl8)}else if(k===1){let o=box(1.3,1.1,1.3,'#7b5638',x,y+.55,z);o.rotation.y=rand()*3}else{for(let j=0;j<4;j++){let o=mesh(G.leaf,mat('#5f6a45'),x+Math.sin(j*2.1)*.5,y+.2,z+Math.cos(j*2.1)*.5);o.scale.set(.5,.35,.5)}}reserve(x,z,1.2)}
 // Fontana con l'acqua verde maledetta.
 const fountain=(()=>{let [x,z]=pol(232,70.5),y=land(x,z),g=new T.Group();g.position.set(x,y,z);scene.add(g);cyl(3.4,.9,'',0,.45,0,g,G.cyl,smat(STONE2,1.6));let w=cyl(3,.1,'#3dff9e',0,.86,0,g,G.cyl,new T.MeshStandardMaterial({color:'#2ee08a',emissive:'#1ec878',emissiveIntensity:.9,roughness:.3}));cyl(.5,2.6,'',0,1.6,0,g,G.cyl8,smat(STONE2,2));cyl(1.4,.3,STONE2,0,2.9,0,g,G.cyl8);let spout=ball(0,3.3,0,.4,.6,.4,'#7dffc0',g,1.5);reserve(x,z,4);dyn.add(g);return {spout,w}})();
 // Albero morto coi corvi.
 {let [x,z]=pol(215,72),t=deadTree(x,z,13);for(let k=0;k<5;k++){let c=crow(t,Math.cos(k*1.3)*2.2,7+k*1.1,Math.sin(k*1.3)*2.2,1.1);ravens.push({kind:'perch',...c,ph:rand()*TAU})}dyn.add(t);reserve(x,z,3)}
 // Corvi che girano in cerchio sopra il castello.
 for(let k=0;k<(mobile?6:10);k++){let c=crow(scene,0,0,0,1.6);ravens.push({kind:'fly',...c,ph:k*.63,r:70+(k%4)*14,h:42+(k%3)*9});dyn.add(c.g)}
 // Stalle di legno vicino alle mura.
 for(let a of [198,262]){let [x,z]=pol(a,93),g=new T.Group();g.position.set(x,land(x,z),z);g.rotation.y=-a*D+Math.PI/2;scene.add(g);box(10,4,5,'#6b4a32',0,2,0,g);let roof=box(11,.4,6.4,ROOF2,0,4.6,.6,g);roof.rotation.x=-.25;for(let k=-2;k<=2;k++)box(.25,3.8,.25,'#3f2c1f',k*2.4,1.9,-2.6,g);reserve(x,z,6)}

 // ——— Il mastio (pianterreno e secondo piano) ———
 const KEEP_H=24,DOOR_A=276;
 {let segs=64;for(let k=0;k<segs;k++){let a0=k*360/segs,a1=(k+1)*360/segs,am=(a0+a1)/2;if(Math.abs(am-DOOR_A)<4.5)continue;let r=KEEP_R+2,len=2*r*Math.sin((a1-a0)*D/2)+.12,[x,z]=pol(am,r),g=new T.Group();g.position.set(x,0,z);g.rotation.y=-am*D+Math.PI/2;scene.add(g);
   sbox(len,KEEP_H,4,STONE2,0,KEEP_H/2,0,g);box(len,.6,4.6,DARK,0,KEEP_H+.3,0,g);if(k%2)sbox(len*.9,1.9,.9,STONE2,0,KEEP_H+1.5,1.8,g);else sbox(len*.9,1.2,.9,STONE2,0,KEEP_H+1.1,1.8,g);sbox(len*.6,1.2,.9,STONE2,0,KEEP_H+1.1,-1.8,g);
   // Finestre gotiche: buie fuori, illuminate dentro.
   if(k%4===1){box(1.6,5,.3,'#1b1726',0,9,2.05,g);box(1.6,5,.3,'#ffcf7a',0,15.5,-2.05,g,glowMat('#ffbf6a',.9));box(1.6,4,.3,'#ffcf7a',0,15.5,2.05,g,glowMat('#ffbf6a',.75))}
   // Arazzi viola e oro sulla parete interna del salone.
   if(k%4===3){box(2.6,7,.12,k%8===3?'#5b2a74':'#20556b',0,8.5,-2.08,g);box(2.6,.5,.14,'#d9b45a',0,12.1,-2.1,g);box(.8,.8,.16,'#d9b45a',0,8.8,-2.12,g)}}
  // Torrette agli angoli del mastio.
  for(let k=0;k<4;k++){let a=k*90+45,[x,z]=pol(a,KEEP_R+3.5);cyl(4.6,KEEP_H+10,STONE,x,(KEEP_H+10)/2,z,scene,G.cyl,smat(STONE));let roof=mesh(G.cone,mat(ROOF),x,KEEP_H+15,z);roof.scale.set(5.6,9,5.6);for(let w=0;w<3;w++){let b=(a+180+(w-1)*40)*D;box(.9,2.2,.2,'#ffcf7a',x+Math.cos(b)*4.6,KEEP_H+5,z+Math.sin(b)*4.6,scene,glowMat('#ffbf6a',.9)).rotation.y=-b+Math.PI/2}}
  // Portone ad arco con due battenti (prova 48).
  let [dx,dz]=pol(DOOR_A,KEEP_R+2),dg=new T.Group();dg.position.set(dx,0,dz);dg.rotation.y=-DOOR_A*D+Math.PI/2;scene.add(dg);for(let s of [-1,1])sbox(2.4,KEEP_H+2,5.2,STONE,s*5.2,(KEEP_H+2)/2,0,dg);sbox(8,KEEP_H-11,4.4,STONE2,0,11+(KEEP_H-11)/2,0,dg);mesh(new T.TorusGeometry(4,.7,8,24,Math.PI),smat(STONE),0,7,2.3,dg);
  let leaves=[-1,1].map(s=>{let hinge=new T.Group();hinge.position.set(s*4,FLOOR_Y,1.2);dg.add(hinge);let l=box(4,8,.4,'#4a3020',-s*2,4,0,hinge);for(let k=0;k<3;k++)box(4,.25,.45,'#2b2833',-s*2,1.5+k*2.6,.05,hinge);ball(-s*.8,4,.35,.2,.2,.2,'#d9b45a',hinge,.4);return hinge});
  for(let s of [-1,1])torch(s*6.6,7,3,dg);
  gates[48]={g:dg,leaves};dyn.add(dg)}
 // Pavimento del salone a scacchi di marmo, scalini all'ingresso.
 {let floor=mesh(new T.CylinderGeometry(KEEP_R+.5,KEEP_R+.5,1,72),smat('#a49cae',.9),0,FLOOR_Y-.5,0);let c=document.createElement('canvas');c.width=c.height=8;let x=c.getContext('2d');for(let i=0;i<8;i++)for(let j=0;j<8;j++){x.fillStyle=(i+j)%2?'#6f6878':'#c9c1cf';x.fillRect(i,j,1,1)}let tex=new T.CanvasTexture(c);tex.magFilter=T.NearestFilter;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(22,22);tex.colorSpace=T.SRGBColorSpace;let check=mesh(new T.CircleGeometry(KEEP_R,72),new T.MeshStandardMaterial({map:tex,roughness:.35,metalness:.05}),0,FLOOR_Y+.02,0);check.rotation.x=-Math.PI/2;dyn.add(check)}
 // Colonne che reggono il ballatoio del secondo piano, con archi tra l'una e l'altra.
 for(let k=0;k<18;k++){let a=k*20+10;for(let rr of [MEZZ_OUT-1.2,MEZZ_IN+1.6]){let [x,z]=pol(a,rr);cyl(rr>20?1:.8,MEZZ_Y-FLOOR_Y,STONE2,x,(MEZZ_Y+FLOOR_Y)/2,z,scene,G.cyl8,smat(STONE2,1.4));cyl(rr>20?1.4:1.1,.8,DARK,x,FLOOR_Y+.4,z,scene,G.cyl8);cyl(rr>20?1.4:1.1,.8,DARK,x,MEZZ_Y-1.3,z,scene,G.cyl8)}}
 // Tavolate del banchetto con candele, armature lungo le pareti, il grande camino.
 function table(a,r){let [x,z]=pol(a,r),g=new T.Group();g.position.set(x,FLOOR_Y,z);g.rotation.y=-a*D;scene.add(g);box(1.8,.25,7,'#6b4a32',0,1.6,0,g);box(1.95,.06,7.2,'#e8dcc4',0,1.76,0,g);for(let s of [-1,1])for(let t of [-1,1])box(.2,1.5,.2,'#4a3020',s*.7,.75,t*3,g);for(let s of [-1,1])box(.6,.9,6,'#5a3e2b',s*1.5,.45,0,g);for(let k=-1;k<=1;k++){cyl(.06,.7,'#f1e6c8',0,2.1,k*2.4,g,G.cyl6);flame(0,2.45,k*2.4,.55,g)}for(let k=0;k<4;k++)ball(0,1.95,-3+k*2+.6,.3,.15,.3,['#d9a05a','#b23b3b','#e3c26b','#7a3b8a'][k],g);reserve(x,z,4)}
 for(let a=300;a<=455;a+=26)table(a,55);
 for(let a=290;a<=470;a+=12){let [x,z]=pol(a,59.2),g=new T.Group();g.position.set(x,FLOOR_Y,z);g.rotation.y=-a*D-Math.PI/2;scene.add(g);box(1.2,.4,1.2,DARK,0,.2,0,g);for(let s of [-1,1])cyl(.22,1.6,'#9aa3ad',s*.25,1.2,0,g,G.cyl8,mat('#9aa3ad',0,.35));box(1,1.4,.6,'#aab3bd',0,2.7,0,g,mat('#aab3bd',0,.3));ball(0,3.8,0,.42,.5,.42,'#aab3bd',g);box(.5,.08,.1,'#111',0,3.85,.4,g);for(let s of [-1,1])cyl(.15,1.4,'#9aa3ad',s*.68,2.6,0,g,G.cyl8,mat('#9aa3ad',0,.35));let sp=cyl(.05,4.4,'#5a3e2b',.8,2.6,.2,g,G.cyl6);mesh(G.cone8,mat('#c9d1d9',0,.3),.8,4.9,.2,g).scale.set(.15,.6,.15)}
 {let a=380,[x,z]=pol(a,59.4),g=new T.Group();g.position.set(x,FLOOR_Y,z);g.rotation.y=-a*D-Math.PI/2;scene.add(g);sbox(9,8,2.4,STONE,0,4,0,g);box(6,4.2,1.2,'#140f14',0,2.1,.8,g);box(10,.8,3,DARK,0,8.2,0,g);for(let k=-1;k<=1;k++)flame(k*1.5,.2,.9,2.2,g);box(3,2,.2,'#d9b45a',0,10.5,1,g)}
 // Lampadari di candele appesi alle travi tra le mura e il ballatoio.
 const chandeliers=[];for(let k=0;k<6;k++){let a=k*60+30,[x,z]=pol(a,46),g=new T.Group();g.position.set(x,MEZZ_Y+4,z);scene.add(g);cyl(.05,5,'#2b2833',0,1,0,g,G.cyl6);let ring=mesh(G.torus,mat('#2b2833'),0,-1.6,0,g);ring.scale.setScalar(1.6);ring.rotation.x=Math.PI/2;for(let c=0;c<6;c++){let b=c*TAU/6;cyl(.05,.4,'#f1e6c8',Math.cos(b)*1.6,-1.35,Math.sin(b)*1.6,g,G.cyl6);flame(Math.cos(b)*1.6,-1.15,Math.sin(b)*1.6,.45,g)}chandeliers.push(g);dyn.add(g)}
 // Ballatoio del secondo piano: anello di legno con parapetto e balaustre.
 {let ring=mesh(new T.RingGeometry(MEZZ_IN,MEZZ_OUT,72,1),new T.MeshStandardMaterial({color:'#7b5638',roughness:.85,side:T.DoubleSide}),0,MEZZ_Y,0);ring.rotation.x=-Math.PI/2;let under=mesh(new T.CylinderGeometry(MEZZ_OUT,MEZZ_OUT,1.2,72,1,true),smat(STONE,1),0,MEZZ_Y-.6,0);let under2=mesh(new T.RingGeometry(MEZZ_IN,MEZZ_OUT,72,1),new T.MeshStandardMaterial({color:'#4a3a30',roughness:1,side:T.DoubleSide}),0,MEZZ_Y-1.2,0);under2.rotation.x=-Math.PI/2;
  let rail=[];for(let a=0;a<=360;a+=2)rail.push(new T.Vector3(...[pol(a,MEZZ_OUT-.3)[0],MEZZ_Y+1.3,pol(a,MEZZ_OUT-.3)[1]]));tube(rail,.14,'#5a3e2b',scene,0,240);
  for(let a=0;a<360;a+=4){let [x,z]=pol(a,MEZZ_OUT-.3);cyl(.13,1.3,'#d9cdb4',x,MEZZ_Y+.65,z,scene,G.cyl6)}}
 // Librerie, ritratti e candelabri del secondo piano, appoggiati alla torre.
 const portraits=[];
 for(let k=0;k<14;k++){let a=k*360/14+8,[x,z]=pol(a,TOWER_R+.6),g=new T.Group();g.position.set(x,MEZZ_Y,z);g.rotation.y=-a*D+Math.PI/2;scene.add(g);
  if(k%2){box(4,6.2,1.1,'#4a3020',0,3.1,.4,g);for(let s=0;s<4;s++){box(3.7,.15,1,'#2e1f15',0,.8+s*1.5,.5,g);for(let b=0;b<8;b++)box(.35,1.1+((b*7+s)%3)*.12,.8,['#7a2e3a','#2e5a7a','#3f6b3a','#8a6a2a','#5b2a74'][(b+s+k)%5],-1.6+b*.45,1.4+s*1.5,.55,g)}}
  else{box(3,3.8,.25,'#d9b45a',0,4.2,.2,g);let pic=box(2.5,3.2,.1,'#3a2d4a',0,4.2,.34,g,new T.MeshStandardMaterial({color:'#3a2d4a',emissive:'#1a1030',roughness:.7}));let eyes=[-1,1].map(s=>ball(s*.35,4.6,.42,.12,.08,.04,'#ffe680',g,0));portraits.push({eyes,ph:rand()*TAU});cyl(.08,1.8,'#d9b45a',2.2,.9,.8,g,G.cyl6);for(let c=-1;c<=1;c++)flame(2.2+c*.35,1.9,.8,.4,g)}}

 // ——— La torre della strega ———
 const tower=new T.Group();scene.add(tower);dyn.add(tower);
 cyl(TOWER_R,84,'',0,42,0,tower,new T.CylinderGeometry(1,1.06,1,40),smat(STONE,1));
 for(let k=0;k<10;k++){let a=k*TAU/10+.3,y=24+k*5.6;box(.6,2.4,.3,'#ffcf7a',Math.cos(a)*(TOWER_R+.05),y,Math.sin(a)*(TOWER_R+.05),tower,glowMat('#ffbf6a',.9)).rotation.y=-a+Math.PI/2}
 // Scala esterna a chiocciola: gradini di pietra, mensole sotto e parapetto con torce.
 {let pts=[];for(let i=97;i<=118.2;i+=.25)pts.push(spiralAt(i));
  for(let k=0;k<pts.length;k++){let s=pts[k],next=pts[Math.min(pts.length-1,k+1)];let w=7.6,st=mesh(G.box,smat('#9a93a2',1.4),Math.cos(s.a)*(TOWER_R+w/2-.2),s.y-.5,Math.sin(s.a)*(TOWER_R+w/2-.2),tower);st.scale.set(w,.7,2.1);st.rotation.y=-s.a;if(k%3===0){let br=mesh(G.box,smat(STONE,1.4),Math.cos(s.a)*(TOWER_R+2.6),s.y-2.2,Math.sin(s.a)*(TOWER_R+2.6),tower);br.scale.set(5,.6,.9);br.rotation.y=-s.a;br.rotation.z=.5}}
  let rail=[];for(let s of pts)rail.push(new T.Vector3(Math.cos(s.a)*(s.r+3.5),s.y+1.25,Math.sin(s.a)*(s.r+3.5)));tube(rail,.12,'#3b3640',tower,0,340);
  for(let k=0;k<pts.length;k+=3){let s=pts[k],x=Math.cos(s.a)*(s.r+3.5),z=Math.sin(s.a)*(s.r+3.5);cyl(.12,1.3,'#3b3640',x,s.y+.6,z,tower,G.cyl6);if(k%12===0)torch(x,s.y+1.4,z,tower)}}
 // Terrazza in cima con i merli, la Corona Maledetta che fluttua e una luce viola.
 cyl(13.2,1.4,'',0,80.7,0,tower,G.cyl,smat('#9a93a2',1.2));
 for(let k=0;k<20;k++){let a=k*TAU/20;if(Math.abs(Math.atan2(Math.sin(a-spiralAt(118).a),Math.cos(a-spiralAt(118).a)))<.5)continue;let o=mesh(G.box,smat(STONE2,1.4),Math.cos(a)*12.6,82.6,Math.sin(a)*12.6,tower);o.scale.set(2.2,2.4,1.1);o.rotation.y=-a+Math.PI/2}
 const crown=new T.Group();crown.position.set(0,86,0);tower.add(crown);
 {let gold=mat('#ffcf4a',.35,.3);gold.metalness=.6;let band=mesh(new T.CylinderGeometry(2.2,2,1.4,24,1,true),gold,0,0,0,crown);band.material.side=T.DoubleSide;for(let k=0;k<8;k++){let a=k*TAU/8,o=mesh(G.cone8,gold,Math.cos(a)*2.1,1.3,Math.sin(a)*2.1,crown);o.scale.set(.42,1.4,.42);ball(Math.cos(a)*2.1,2.1,Math.sin(a)*2.1,.24,.24,.24,'#ff5fd2',crown,1.6)}for(let k=0;k<4;k++){let a=k*TAU/4+.4;ball(Math.cos(a)*2.22,0,Math.sin(a)*2.22,.32,.32,.18,k%2?'#7a5cff':'#3dff9e',crown,1.4)}}
 const pedestal=cyl(2,3.2,'',0,83,0,tower,G.cyl8,smat(STONE2,2));
 const aura=mesh(new T.SphereGeometry(5,24,16),new T.MeshBasicMaterial({color:'#b98aff',transparent:true,opacity:.18,depthWrite:false,blending:T.AdditiveBlending}),0,86,0,tower);
 const crownLight=new T.PointLight('#c08aff',6,60,1.6);crownLight.position.set(0,88,0);tower.add(crownLight);
 // Ostacoli delle funi (72 e 96) e il gargoyle (112).
 for(let at of [72,96]){let R=ROPES[at],c=Math.cos(R.deg*D),s=Math.sin(R.deg*D),g=new T.Group();scene.add(g);dyn.add(g);
  let rope=tube([[c*R.r,R.bottom+.2,s*R.r],[c*R.r+.12,(R.bottom+R.top)/2,s*R.r+.1],[c*R.r,R.top+1.6,s*R.r]],.34,'#a8742f',g,0,24);
  for(let y=R.bottom+1.2;y<R.top;y+=1.3){let kn=mesh(G.ball,mat('#7a5224'),c*R.r,y,s*R.r,g);kn.scale.set(.52,.32,.52)}
  let beam=box(.6,.6,6,'#3f2c1f',c*R.r,R.top+1.8,s*R.r,g);beam.rotation.y=-R.deg*D;let hook=mesh(G.torus,mat('#2b2833'),c*R.r,R.top+1.3,s*R.r,g);hook.scale.setScalar(.45);
  // Sacchi e corde arrotolate alla base, una lanterna appesa.
  cyl(.9,.4,'#c9a86a',c*(R.r+1.6),R.bottom+.2,s*(R.r+1.6),g,G.cyl8);ball(c*(R.r-1.4),R.bottom+.6,s*(R.r-1.4)+.8,.6,.6,.6,'#8a7a5a',g);
  gates[at]={g,rope}}
 {let s=spiralAt(112),g=new T.Group();g.position.set(Math.cos(s.a)*(s.r+5.4),s.y+.2,Math.sin(s.a)*(s.r+5.4));g.rotation.y=-s.a+Math.PI/2;tower.add(g);
  box(1.8,1,1.8,STONE,0,.5,0,g,smat(STONE,2));let body=ball(0,2,0,.9,1.1,.8,'#6f6a7a',g);ball(0,3.2,.35,.65,.6,.6,'#6f6a7a',g);for(let s2 of [-1,1]){let w=box(2,.1,1.2,'#5d5868',s2*1.3,2.6,-.4,g);w.rotation.z=s2*.5;mesh(G.cone8,mat('#5d5868'),s2*.35,3.8,.3,g).scale.set(.15,.5,.15);ball(s2*.22,3.3,.86,.12,.1,.08,'#ff3b3b',g,2.5)}gates[112]={g}}

 // ——— Ambiente: luna, pipistrelli, fantasmi vaganti, fuochi fatui ———
 const moon=mesh(new T.SphereGeometry(28,24,16),new T.MeshBasicMaterial({color:'#fff1cf',fog:false}),-420,330,-640);dyn.add(moon);
 const halo=mesh(new T.SphereGeometry(48,24,16),new T.MeshBasicMaterial({color:'#e7d6ff',transparent:true,opacity:.12,fog:false,depthWrite:false}),-420,330,-640);dyn.add(halo);
 const bats=[];for(let k=0;k<(mobile?14:26);k++){let g=new T.Group();scene.add(g);ball(0,0,0,.35,.3,.45,'#1a1520',g);let w=[-1,1].map(s=>{let o=box(1.1,.04,.6,'#241c2c',s*.6,0,0,g);o.userData.side=s;return o});bats.push({g,w,ph:rand()*TAU,r:16+rand()*20,h:30+rand()*55,sp:.5+rand()*.5});dyn.add(g)}
 const ghostMat=new T.MeshStandardMaterial({color:'#dff1ff',emissive:'#9fd8ff',emissiveIntensity:.8,transparent:true,opacity:.55,depthWrite:false});
 const ghosts=[];for(let k=0;k<(mobile?4:7);k++){let g=new T.Group();scene.add(g);let b=mesh(G.ball,ghostMat,0,1.2,0,g);b.scale.set(.9,1,.9);let tail=mesh(G.cone,ghostMat,0,-.1,0,g);tail.scale.set(.9,1.6,.9);tail.rotation.x=Math.PI;for(let s of [-1,1])ball(s*.3,1.35,.78,.13,.2,.06,'#15121c',g);ghosts.push({g,ph:rand()*TAU,a:rand()*TAU,r:[78,88,140,150,45,52,130][k%7],y:[4,5,3,4,6,6,3][k%7]});dyn.add(g)}
 const WN=mobile?120:240,wpos=new Float32Array(WN*3),wseed=new Float32Array(WN);for(let i=0;i<WN;i++){let q=sideAt(rand()*23,rand()*24-12,1);wpos.set([q.x,land(q.x,q.z)+1+rand()*4,q.z],i*3);wseed[i]=rand()}
 const wgeo=new T.BufferGeometry();wgeo.setAttribute('position',new T.BufferAttribute(wpos,3));wgeo.setAttribute('seed',new T.BufferAttribute(wseed,1));
 const wmat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:{value:0},boost:{value:1}},vertexShader:'uniform float time;attribute float seed;varying float vA;void main(){vec3 p=position;p.x+=sin(time*.5+seed*40.)*1.6;p.y+=sin(time*.8+seed*23.)*.8;p.z+=cos(time*.45+seed*31.)*1.6;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vA=.35+.65*pow(.5+.5*sin(time*1.9+seed*60.),3.);gl_PointSize=clamp(260./-mv.z,2.,18.)*(.6+vA*.6);}',fragmentShader:'uniform float boost;varying float vA;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(vec3(.55,1.,.85)*boost*(.6+a),a*vA);}'});
 const wisps=new T.Points(wgeo,wmat);scene.add(wisps);dyn.add(wisps);
 // Luce viola di mezzanotte e lampi.
 const night=new T.HemisphereLight('#6d55c8','#1a1430',0);scene.add(night);const lightning=new T.HemisphereLight('#e6dcff','#334',0);scene.add(lightning);
 // Istanze delle forme statiche ripetute (lapidi, merli, colonne…).
 const keep=new Set([terrain,moat,...dyn]),groups=new Map();
 function collect(o){if(!o.isMesh||o.isInstancedMesh||o.material.isShaderMaterial||o.material.transparent||o.geometry.type==='BufferGeometry'||o.geometry.type==='TubeGeometry'||o.geometry.type==='RingGeometry')return;let k=o.material.uuid+'|'+o.geometry.uuid,a=groups.get(k)||[];a.push(o);groups.set(k,a)}
 function inDyn(o){for(let p=o;p;p=p.parent)if(dyn.has(p))return true;return false}
 for(let o of [...scene.children]){if(keep.has(o)||inDyn(o))continue;if(o.isMesh)collect(o);else if(o.isGroup){o.updateMatrixWorld(true);o.traverse(collect)}}
 for(let a of groups.values()){if(a.length<3)continue;let first=a[0],inst=new T.InstancedMesh(first.geometry,first.material,a.length);a.forEach((o,i)=>{o.updateWorldMatrix(true,false);inst.setMatrixAt(i,o.matrixWorld);o.removeFromParent()});inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst)}
 let nightPower=0,flash=0,camPos=new T.Vector3();
 return {groundHeight:solid,center:CASTLE_CENTER,trunk:{x:0,z:0,r:TOWER_R+1},gates,setCamera(c){camPos.copy(c.position)},
  update(ts,hot,celebrate,last=null,age=99999,pending=null,stage='move'){let t=ts*.001;islandWind.value=t;water.uniforms.time.value=t;wmat.uniforms.time.value=t;
   wmat.uniforms.boost.value=last?.fx==='potion'&&age<4000?2.2:1;
   for(let f of flames){let k=1+.14*Math.sin(t*13+f.ph)+.08*Math.sin(t*21+f.ph*2);f.o.scale.set(f.s*.32*k,f.s*1.1*(2-k),f.s*.32*k);f.core.scale.y=f.s*.6*k}
   ravens.forEach((c,i)=>{if(c.kind==='fly'){let a=t*.18+c.ph;c.g.position.set(Math.cos(a)*c.r,c.h+Math.sin(t*.7+i)*3,Math.sin(a)*c.r);c.g.rotation.y=-a;c.wings.forEach(w=>w.rotation.z=Math.sin(t*7+i)*.7*w.userData.side)}else{c.g.rotation.y=Math.sin(t*.6+c.ph)*.8;c.wings.forEach(w=>w.rotation.z=Math.max(0,Math.sin(t*1.3+c.ph))**12*.9*w.userData.side)}});
   bats.forEach((b,i)=>{let a=t*b.sp+b.ph;b.g.position.set(Math.cos(a)*b.r,b.h+Math.sin(t*1.3+i)*2,Math.sin(a)*b.r);b.g.rotation.y=-a;b.w.forEach(w=>w.rotation.z=Math.sin(t*16+i)*.8*w.userData.side)});
   ghosts.forEach((g,i)=>{let a=g.a+t*.07*(i%2?1:-1);g.g.position.set(Math.cos(a)*g.r,g.y+Math.sin(t*1.1+g.ph)*.6+(g.r<60?FLOOR_Y:land(Math.cos(a)*g.r,Math.sin(a)*g.r)),Math.sin(a)*g.r);g.g.rotation.y=-a+(i%2?0:Math.PI);g.g.children.forEach(o=>{if(o.material===ghostMat)o.material.opacity=.38+.18*Math.sin(t*2+g.ph)})});
   chandeliers.forEach((c,i)=>c.rotation.z=Math.sin(t*.8+i)*.03);
   portraits.forEach((p,i)=>{let on=Math.sin(t*.7+p.ph)>.85||hot;p.eyes.forEach(e=>e.material.emissiveIntensity=on?2.2:0)});
   fountain.spout.position.y=3.3+Math.sin(t*3)*.12;
   crown.rotation.y=t*.5;crown.position.y=86+Math.sin(t*1.4)*.4+(celebrate?1.4:0);aura.scale.setScalar(1+.06*Math.sin(t*2)+(celebrate?.4:0));crownLight.intensity=celebrate?14:6+1.5*Math.sin(t*2);
   gates[48].leaves.forEach((h,s)=>{let opening=last?.fx!=='keysPaid'&&last?.trial&&last.from===48&&last.success&&age<5000||last?.fx==='keysPaid'&&pending==null&&age<5000;h.rotation.y=(s?-1:1)*(opening?Math.min(1,age/900)*1.3:.0)});
   gates[24].deck.rotation.x=Math.sin(t*.9)*.01;
   for(let at of [72,96]){let g=gates[at],live=last&&(last.from===at)&&(last.fx==='climbWin'||last.fx==='climbFail')&&age<6000;g.rope.rotation.z=live?Math.sin(age*.012)*.01:0}
   nightPower+=((hot?1:0)-nightPower)*.04;night.intensity=nightPower*1.2;
   if(hot&&Math.sin(t*.6)>.996)flash=1;flash*=.86;lightning.intensity=flash*2+(stage==='move'&&last?.fx==='midnight'&&age<1200?Math.max(0,1-age/1200)*2.6:0);
   flags(t);
  }};
 function flags(t){for(let o of dyn)if(o.userData?.flag)o.rotation.y=Math.sin(t*2+o.position.x)*.25}
}

/* ——— Oggetti accanto alle caselle evento e loro animazioni ——— */
export function castleProps(T,scene,point,ground){
 const mats=new Map(),mat=(c,e=0,ro=.7)=>{let k=c+'|'+e+'|'+ro;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:ro}));return mats.get(k)};
 const G={ball:new T.SphereGeometry(1,12,9),cyl:new T.CylinderGeometry(1,1,1,12),cone:new T.ConeGeometry(1,1,12),box:new T.BoxGeometry(1,1,1),torus:new T.TorusGeometry(1,.14,6,24),half:new T.SphereGeometry(1,16,8,0,TAU,0,Math.PI/2)};
 const put=(geo,c,x,y,z,sx,sy,sz,p,e=0,m)=>{let o=new T.Mesh(geo,m||mat(c,e));o.position.set(x,y,z);o.scale.set(sx,sy??sx,sz??sx);p.add(o);return o};
 // Fuori dal sentiero: verso l'esterno per il percorso sulla torre, sul lato sinistro altrove.
 function side(i,d){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;if(i>=97){let r=Math.hypot(p.x,p.z)||1;return {x:p.x+p.x/r*d*.55,z:p.z+p.z/r*d*.55,y:p.y,a:Math.atan2(p.x,p.z)}}let s=i>=48&&i<72?1:i>=73&&i<96?-1:1,x=p.x-dz/l*d*s,z=p.z+dx/l*d*s;return {x,z,y:p.y,a:Math.atan2(-dz*s,dx*s)}}
 const root=new T.Group();scene.add(root);const items={};
 function holder(i,d=4.4){let q=side(i,d),g=new T.Group(),gy=ground(q.x,q.z);g.position.set(q.x,i>=73||i>=48&&i<=72?q.y-.35:Math.min(q.y,gy+.2),q.z);g.rotation.y=q.a;root.add(g);return g}
 const gold=mat('#ffcf4a',.25,.3);
 const keyModel=(p,s=1)=>{let g=new T.Group();g.scale.setScalar(s);p.add(g);let ring=put(G.torus,'',0,.75,0,.32,.32,.6,g,0,gold);put(G.cyl,'',0,0,0,.07,1.1,.07,g,0,gold);put(G.box,'',.14,-.38,0,.22,.1,.08,g,0,gold);put(G.box,'',.12,-.18,0,.16,.08,.08,g,0,gold);return g};
 for(let i of KEY){let g=holder(i);put(G.cyl,'#5d5868',0,.4,0,.45,.8,.45,g);let k=keyModel(g,1);k.position.y=1.9;items[i]={kind:'key',g,k}}
 for(let i of DOOR){let g=holder(i,4.8);put(G.box,'#6f6a7a',0,1.8,0,2.6,3.6,.6,g);let hinge=new T.Group();hinge.position.set(-.95,.1,.34);g.add(hinge);put(G.box,'#5a3a26',.95,1.55,0,1.9,3.1,.14,hinge);for(let k=0;k<3;k++)put(G.box,'#2b2833',.95,.6+k*1,.08,1.9,.12,.06,hinge);put(G.box,'#d9b45a',1.6,1.5,.12,.22,.32,.06,hinge,.3);items[i]={kind:'door',g,hinge}}
 for(let i of TRAP){let g=holder(i,4.2);put(G.box,'#2b2235',0,.02,0,2.4,.06,2.4,g);let lid=new T.Group();lid.position.set(-1.2,.12,0);g.add(lid);put(G.box,'#6b4a32',1.2,0,0,2.4,.18,2.4,lid);for(let k=0;k<3;k++)put(G.box,'#2b2833',1.2,.1,-.8+k*.8,2.3,.06,.12,lid);put(G.torus,'#2b2833',2.1,.15,0,.25,.25,.25,lid);items[i]={kind:'trap',g,lid}}
 function crowModel(p){let g=new T.Group();p.add(g);put(G.ball,'#17151d',0,0,0,.42,.4,.7,g);put(G.ball,'#17151d',0,.38,.5,.3,.3,.3,g);let bk=put(G.cone,'#3a3440',0,.36,.9,.09,.3,.09,g);bk.rotation.x=Math.PI/2;put(G.ball,'#ffd84a',.13,.46,.72,.05,.05,.05,g,1.6);let w=[-1,1].map(s=>{let o=put(G.box,'#1d1a24',s*.5,.08,0,.75,.06,.55,g);o.userData.side=s;return o});return {g,w}}
 for(let i of RAVEN){let g=holder(i,4.4);put(G.cyl,'#3f2c1f',0,1.1,0,.1,2.2,.1,g);put(G.cyl,'#3f2c1f',0,2.2,0,.08,1.4,.08,g).rotation.z=Math.PI/2;let c=crowModel(g);c.g.position.y=2.6;let k=keyModel(c.g,.45);k.position.set(0,-.2,1.1);k.rotation.z=Math.PI/2;items[i]={kind:'raven',g,bird:c.g,w:c.w,home:c.g.position.clone()}}
 const ghostMat=new T.MeshStandardMaterial({color:'#e8f6ff',emissive:'#a8dcff',emissiveIntensity:.9,transparent:true,opacity:.7,depthWrite:false});
 for(let i of GHOST){let g=holder(i,4.6);put(G.cyl,'#5d5868',0,.3,0,.8,.6,.8,g);let gh=new T.Group();gh.position.y=2.2;g.add(gh);put(G.ball,'',0,.4,0,.75,.85,.75,gh,0,ghostMat);let tail=put(G.cone,'',0,-.55,0,.75,1.3,.75,gh,0,ghostMat);tail.rotation.x=Math.PI;for(let s of [-1,1])put(G.ball,'#15121c',s*.26,.55,.66,.11,.17,.05,gh);put(G.ball,'#15121c',0,.2,.7,.12,.09,.05,gh);items[i]={kind:'ghost',g,gh,home:gh.position.clone()}}
 for(let i of POTION){let g=holder(i,4.6);put(G.half,'#24212b',0,.9,0,1.1,-.9,1.1,g);put(G.torus,'#24212b',0,.9,0,1.05,1.05,1.05,g).rotation.x=Math.PI/2;for(let k=0;k<3;k++){let a=k*2.1;put(G.cyl,'#24212b',Math.cos(a)*.8,.25,Math.sin(a)*.8,.08,.6,.08,g)}let brew=put(G.cyl,'#7dff5a',0,.86,0,.95,.06,.95,g,1.3);let bub=[];for(let k=0;k<5;k++)bub.push(put(G.ball,'#b8ff6a',0,1,0,.15,.15,.15,g,1.5));put(G.ball,'#ff8a3a',0,.05,0,.6,.2,.6,g,1.6);items[i]={kind:'potion',g,brew,bub}}
 for(let i of MIDNIGHT){let g=holder(i,4.8);put(G.box,'#4a3020',0,2,0,1.4,4,1,g);put(G.cyl,'#f1e6c8',0,3.3,.52,.55,.06,.55,g).rotation.x=Math.PI/2;let hands=[0,1].map(k=>{let h=new T.Group();h.position.set(0,3.3,.58);g.add(h);put(G.box,'#111',0,k?.18:.25,0,.05,k?.36:.5,.03,h);return h});let pend=new T.Group();pend.position.set(0,2.4,.52);g.add(pend);put(G.cyl,'#d9b45a',0,-.6,0,.03,1.2,.03,pend);put(G.cyl,'#d9b45a',0,-1.25,0,.2,.05,.2,pend,.3).rotation.x=Math.PI/2;put(G.cone,'#3f2c1f',0,4.4,0,.85,.7,.7,g);items[i]={kind:'midnight',g,hands,pend}}
 for(let i of CDUEL){let g=holder(i,5);put(G.cyl,'#7a2e3a',0,1.8,0,1.1,.18,1.1,g).rotation.x=Math.PI/2;put(G.cyl,'#d9b45a',0,1.8,.1,.5,.2,.5,g,.2).rotation.x=Math.PI/2;for(let s of [-1,1]){let sw=put(G.box,'#dfe6ee',0,1.8,.3,.12,2.6,.05,g,.2);sw.rotation.z=s*.75}for(let s of [-1,1]){put(G.cyl,'#3f2c1f',s*1.6,1.4,0,.07,2.8,.07,g);put(G.box,s<0?'#6b2a7d':'#2c7a6b',s*1.6+s*.4,2.3,0,.8,1.2,.05,g)}items[i]={kind:'duel',g}}
 for(let i of BAT){let g=holder(i,4.2);put(G.cyl,'#3b3036',0,1.3,0,.12,2.6,.12,g);put(G.cyl,'#3b3036',.6,2.5,0,.08,1.6,.08,g).rotation.z=Math.PI/2;let bats=[];for(let k=0;k<3;k++){let b=new T.Group();b.position.set(-.1+k*.55,2.15,0);g.add(b);put(G.ball,'#1a1520',0,0,0,.18,.28,.18,b);let w=[-1,1].map(s=>{let o=put(G.box,'#241c2c',s*.25,0,0,.45,.35,.03,b);o.userData.side=s;return o});bats.push({b,w,home:b.position.clone()})}items[i]={kind:'bat',g,bats}}
 for(let i of Object.keys(PASSAGE).map(Number)){let g=holder(i,4.6);let shelf=new T.Group();shelf.position.y=0;g.add(shelf);put(G.box,'#4a3020',0,1.8,0,2.4,3.6,.7,shelf);for(let s=0;s<3;s++){put(G.box,'#2e1f15',0,.7+s*1.1,.1,2.2,.1,.6,shelf);for(let b=0;b<6;b++)put(G.box,['#7a2e3a','#2e5a7a','#3f6b3a','#8a6a2a','#5b2a74'][(b+s)%5],-.9+b*.36,1.1+s*1.1,.12,.28,.75,.5,shelf)}put(G.ball,'#3dffb0',0,3.9,0,.2,.2,.2,shelf,1.6);items[i]={kind:'passage',g,shelf}}
 for(let i of MIRROR){let g=holder(i,5);put(G.box,'#5d5868',0,.25,0,2,.5,1,g);let frame=put(G.box,'#d9b45a',0,2.9,0,2.3,4.6,.25,g,.2);frame.material=mat('#d9b45a',.25,.3);frame.material.metalness=.6;let glass=put(G.box,'',0,2.9,0,1.85,4.1,.34,g,0,new T.MeshStandardMaterial({color:'#c9b8ff',emissive:'#7a5cff',emissiveIntensity:.5,roughness:.05,metalness:.9}));put(G.ball,'#ff5fd2',0,5.35,.1,.28,.28,.12,g,1.5);items[i]={kind:'mirror',g,glass}}
 const tmp=new T.Vector3();
 function tick(ts,last,age,pawns,timing){let t=ts*.001,k=last?.fx,at=last?.tile;
  for(let [i,it] of Object.entries(items)){i=+i;let live=at===i&&age>=0&&age<(timing?.total||3000);
   if(it.kind==='key'){it.k.rotation.y=t*1.2;it.k.position.y=1.9+(live&&k==='key'?Math.min(1,age/400)*2.4:0)+Math.sin(t*2+i)*.1}
   else if(it.kind==='door'){let open=live&&(k==='door'||k==='doorSteal')?Math.min(1,age/600)*1.6:live&&k==='doorSlam'&&age<500?Math.sin(age/500*Math.PI)*.8:0;it.hinge.rotation.y=-open}
   else if(it.kind==='trap'){let open=live&&k==='trap'&&age<2600?Math.min(1,age/250)*1.9:live&&k==='trapBlocked'&&age<900?Math.abs(Math.sin(age*.03))*.25:0;it.lid.rotation.z=open}
   else if(it.kind==='raven'){if(live&&pawns?.[last.id]&&age<2800){let pw=pawns[last.id].position,f=Math.min(1,age/700),a=age*.006;it.g.worldToLocal(tmp.set(pw.x+Math.cos(a)*2.2,pw.y+3+Math.sin(age*.01)*.4,pw.z+Math.sin(a)*2.2));it.bird.position.lerpVectors(it.home,tmp,f);it.bird.rotation.y=-a;it.w.forEach(w=>w.rotation.z=Math.sin(age*.03)*.8*w.userData.side)}else{it.bird.position.copy(it.home);it.bird.rotation.y=Math.sin(t*.7+i)*.6;it.w.forEach(w=>w.rotation.z=0)}}
   else if(it.kind==='ghost'){let tgt=live&&k==='ghost'&&last.target&&pawns?.[last.target];if(tgt&&age<(timing?.total||3000)){let f=Math.min(1,age/1300),to=tgt.position;it.g.worldToLocal(tmp.set(to.x,to.y+2.2,to.z));it.gh.position.lerpVectors(it.home,tmp,f);it.gh.position.y+=Math.sin(age*.02)*.4;it.gh.scale.setScalar(1+f*.5)}else{it.gh.position.set(it.home.x,it.home.y+Math.sin(t*1.6+i)*.3,it.home.z);it.gh.rotation.y=Math.sin(t*.5+i)*.8;it.gh.scale.setScalar(1)}}
   else if(it.kind==='potion'){it.brew.material.emissiveIntensity=1.1+.4*Math.sin(t*3+i)+(live?1.6:0);it.bub.forEach((b,n)=>{let f=(t*.6+n/5)%1,a=n*2.4;b.position.set(Math.cos(a)*.45,1+f*(live?2.4:1),Math.sin(a)*.45);b.scale.setScalar(.12+f*.15)})}
   else if(it.kind==='midnight'){it.pend.rotation.z=Math.sin(t*2.4+i)*.35;let mid=live&&k==='midnight';it.hands[0].rotation.z=mid?0:-t*.05;it.hands[1].rotation.z=mid?0:-t*.6}
   else if(it.kind==='bat'){it.bats.forEach((b,n)=>{if(live&&k==='bat'){let a=age*.008+n*2.1;b.b.position.set(b.home.x+Math.cos(a)*1.4,b.home.y+1+Math.sin(age*.01+n)*.6,b.home.z+Math.sin(a)*1.4);b.w.forEach(w=>{w.rotation.y=0;w.rotation.z=Math.sin(age*.05+n)*.9*w.userData.side;w.scale.set(.45,.35,.03)})}else{b.b.position.copy(b.home);b.w.forEach(w=>{w.rotation.z=0})}})}
   else if(it.kind==='passage'){it.shelf.rotation.y=live&&(k==='passage'||k==='haunted')?Math.sin(Math.min(1,age/1200)*Math.PI)*Math.PI:0}
   else if(it.kind==='mirror'){it.glass.material.emissiveIntensity=live&&k==='mirror'?1.6+Math.sin(age*.02)*1.2:.45+.15*Math.sin(t*1.5+i)}}
 }
 return {tick,root};
}

/* ——— Stile dell'interfaccia per il castello (pannelli viola e oro) e barra della fune ——— */
export const CASTLE_CSS=`
.di-castle .di-world{background:radial-gradient(ellipse at 50% 35%,#cfc3ea,#5d4f92);border-color:#b8a6e8}
.di-castle .di-top h1{color:#f3e4ff;text-shadow:0 4px 18px #2a1650}
.di-castle .di-panel{background:linear-gradient(145deg,#3a2c5a,#1a1430);border-color:#8c79c4}
.di-castle .di-panel h2{color:#ffe3a6}
.di-castle .di-zone{background:#2a1f4be6}
.di-castle .di-hot{background:#2a1f5c;border-color:#c9b5ff;animation:none;box-shadow:0 0 18px #9b7dff88}
.di-castle .di-cinema-kicker{color:#d8c4ff}
.di-castle .di-cinema-progress i{background:linear-gradient(90deg,#b88aff,#ffd86b)}
.di-castle .di-event-toast{background:#2a1f4bee;border-color:#d7c4ff}
.di-keys{background:#ffd84a22!important;border-color:#ffd84a66!important;letter-spacing:.02em}
.di-castle .di-world.di-rain::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 50% 30%,#2a1a5a40,#0d0a24b0);mix-blend-mode:multiply;pointer-events:none;z-index:1;animation:diMidnight 6s infinite}
@keyframes diMidnight{0%,90%,100%{opacity:1}92%{opacity:.4}94%{opacity:.9}}
.di-climb{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:0 12px 22px;background:linear-gradient(transparent 30%,#120c26cc 75%,#0c0820ee);touch-action:none;user-select:none;-webkit-user-select:none}
.di-climb[hidden]{display:none!important}
.dice-island.di-climbing .di-side,.dice-island.di-climbing .di-mini-ranks,.dice-island.di-climbing .di-tools{visibility:hidden}
.di-climb-card{width:min(96%,620px);text-align:center;color:#fff;display:grid;gap:10px;justify-items:center}
.di-climb-card h3{margin:0;color:#ffe3a6;font-size:clamp(1.3rem,3vw,2rem);text-shadow:0 3px 14px #000}
.di-climb-card p{margin:0;color:#e5dcff;font-size:.92rem}
.di-climb-rope{position:relative;width:64px;height:110px}
.di-climb-rope::before{content:'';position:absolute;left:50%;top:-30px;bottom:-10px;width:9px;transform:translateX(-50%);border-radius:5px;background:repeating-linear-gradient(160deg,#e2c48a 0 6px,#a8823f 6px 11px);box-shadow:0 0 0 2px #00000033}
.di-climb-rope .avatar,.di-climb-rope img{position:absolute;left:50%;bottom:0;width:60px;height:66px;object-fit:contain;transform:translateX(-50%);transition:bottom .35s cubic-bezier(.2,.8,.3,1.2);filter:drop-shadow(0 3px 4px #0008)}
.di-climb[data-state="hit"] .di-climb-rope .avatar,.di-climb[data-state="hit"] .di-climb-rope img{bottom:58px}
.di-climb[data-state="miss"] .di-climb-rope .avatar,.di-climb[data-state="miss"] .di-climb-rope img{bottom:-30px;transition:bottom .45s cubic-bezier(.6,0,.9,.6)}
.di-climb-bar{position:relative;width:100%;height:38px;border-radius:19px;background:linear-gradient(90deg,#4a1f2f,#5c2433 45%,#4a1f2f);border:3px solid #f3e4ff;box-shadow:0 6px 0 #1b1236,0 0 24px #9b7dff66;overflow:hidden}
.di-climb-bar>b{position:absolute;top:0;bottom:0;left:calc(var(--c)*100% - var(--w)*50%);width:calc(var(--w)*100%);background:linear-gradient(#7dffa8,#2fcf6a);box-shadow:0 0 14px #5dff9a}
.di-climb-bar>i{position:absolute;top:-4px;bottom:-4px;left:0;width:8px;margin-left:-4px;border-radius:4px;background:#fff;box-shadow:0 0 10px #fff,0 0 0 2px #1b1236;will-change:transform}
.di-climb[data-state="hit"] .di-climb-bar{border-color:#7dffa8}.di-climb[data-state="miss"] .di-climb-bar{border-color:#ff7585;animation:diShake .35s}
@keyframes diShake{25%{transform:translateX(-7px)}75%{transform:translateX(7px)}}
.di-climb-go{font-size:1.05rem;padding:12px 26px;border-radius:16px}
.di-climb small{color:#cdbff2}
.di-climb-result{display:grid;gap:6px;margin:8px 0}
.di-climb-result .di-climb-bar{height:20px;border-width:2px}
.di-climb-result .di-climb-bar>i{top:-3px;bottom:-3px;width:6px;margin-left:-3px}
`;
