// Star Party — L'Isola dei Dadi, mappa "Foresta delle Liane": sentiero, terreno e scenario 3D.
// Solo grafica: le regole stanno in forest-rules.js. Stesso stile dell'isola (forme morbide, colori saturi, shader del terreno).
import {detailTerrain,cobblePath,foliage,buildTree,initTreeGeometry,islandWind,puffTexture} from "./island-terrain.js";
import {FOREST_GATES,VINE,MUSHROOM,BANANA,TRIBE,PLANT,TOUCAN,HIVE,FIREFLY,STORM,FDUEL} from "./forest-rules.js";

export const FOREST_FOG='#cfe6c6';
export const FOREST_SKY={top:'#2f7fc4',mid:'#8fcfe4',horizon:'#e4f2cf',sun:'#fff0b5'};
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};

/* ——— Il percorso ———
   Anello esterno (sottobosco, ponti tra le chiome, villaggio), anello interno nella palude
   e infine la scala a chiocciola intorno al tronco dell'Albero Madre (caselle 96–120). */
const A0=Math.PI*.5,SPIRAL_START=96,SPIRAL_STEP=.6;
const knots=[];
{for(let a=0;a<=5.35;a+=.27){let th=A0+a,r=136+6*Math.sin(3*th)+4*Math.cos(5*th+1);knots.push([Math.cos(th)*r,Math.sin(th)*r])}
 for(let k=1;k<=3;k++){let a=5.35+k*.22,th=A0+a,r=mix(136,76,k/3);knots.push([Math.cos(th)*r,Math.sin(th)*r])}
 for(let a=6.25;a<=9.25;a+=.3){let th=A0+a,r=76+5*Math.sin(4*th);knots.push([Math.cos(th)*r,Math.sin(th)*r])}
 for(let k=1;k<=3;k++){let a=9.25+k*.3,th=A0+a,r=mix(76,19,smooth(k/3));knots.push([Math.cos(th)*r,Math.sin(th)*r])}}
const SPIRAL_A0=A0+9.25+.9;
function spline(t){let n=knots.length-1,k=Math.min(n-1,Math.floor(t*n)),u=t*n-k,a=knots[Math.max(0,k-1)],b=knots[k],c=knots[k+1],d=knots[Math.min(n,k+2)];return [0,1].map(j=>.5*((2*b[j])+(-a[j]+c[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u*u+(-a[j]+3*b[j]-3*c[j]+d[j])*u*u*u))}
const samples=[];let length=0;for(let i=0;i<=2400;i++){let p=spline(i/2400);if(i)length+=Math.hypot(p[0]-samples[i-1].x,p[1]-samples[i-1].z);samples.push({x:p[0],z:p[1],d:length})}
// Quota del sentiero: sottobosco basso, salita sulle chiome, villaggio sulla collina, palude, poi il tronco.
const HK=[[0,2.6],[17,3.4],[19.5,5],[22.5,12.5],[25,17],[31,19],[37,20.5],[44,19.4],[47,20.5],[50,22.6],[57,24.6],[64,24],[67.5,22.5],[70,14],[72.5,4.4],[78,3.1],[90,3.2],[96,4.6]];
function routeHeight(i){if(i>=SPIRAL_START)return spiralY(i);let j=1;while(j<HK.length-1&&i>HK[j][0])j++;let [a,h]=HK[j-1],[b,k]=HK[j],t=clamp((i-a)/(b-a),0,1);return h+(k-h)*(t*t*(3-2*t))+.35*Math.sin(i*.37)*smooth(Math.min(i,96-i)/6)}
const SY=[[96,4.6],[116,79.6],[117,83.6],[118,87.7],[120,88.1]],SR=[[96,19],[117,19],[118,17],[119,9.5],[120,0]];
function lerpTable(t,i){let j=1;while(j<t.length-1&&i>t[j][0])j++;let [a,h]=t[j-1],[b,k]=t[j];return h+(k-h)*clamp((i-a)/(b-a),0,1)}
function spiralY(i){return lerpTable(SY,i)}
function spiralAt(i){let a=SPIRAL_A0+(i-SPIRAL_START)*SPIRAL_STEP,r=lerpTable(SR,i);return {x:Math.cos(a)*r,z:Math.sin(a)*r,y:spiralY(i),a,r}}
export function forestPoint(i){
 i=clamp(i,0,120);if(i>=SPIRAL_START){let s=spiralAt(i);return {x:s.x,y:s.y,z:s.z}}
 let d=length*i/SPIRAL_START,lo=0,hi=samples.length-1;while(hi-lo>1){let m=(hi+lo)>>1;if(samples[m].d<d)lo=m;else hi=m}
 let a=samples[lo],b=samples[hi],f=(d-a.d)/(b.d-a.d||1);return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:routeHeight(i)};
}
export const FOREST_CENTER={x:0,y:34,z:0};
export const FOREST_INTRO_STOPS=[0,30,58,84,108,120];
const route=Array.from({length:481},(_,i)=>forestPoint(i/4));
const ground96=route.slice(0,386);
function nearest(x,z,list=route){let best=Infinity,index=0;for(let i=0;i<list.length;i++){let p=list[i],d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;index=i}}return {d:Math.sqrt(best),i:index/4,p:list[index]}}
export const zoneOf=i=>Math.min(4,Math.floor(i/24));
const elevated=i=>i>21&&i<49;
const swampy=i=>i>72.5&&i<95.5;
const VILLAGE=forestPoint(58),VILLAGE_R=58;

/* ——— Terreno ——— */
function relief(x,z){let r=Math.hypot(x,z),a=Math.atan2(z,x);
 let h=1.9+1.1*Math.sin(x*.031)*Math.cos(z*.036)+.7*Math.sin(x*.093+z*.071)+.35*Math.cos(x*.21-z*.17);
 h+=smooth((r-158)/46)*(26+9*Math.sin(a*5+.7)+6*Math.cos(a*9))+smooth((r-215)/70)*(30+14*Math.sin(a*3+1.3));
 let dv=Math.hypot(x-VILLAGE.x,z-VILLAGE.z);h+=23*Math.exp(-(dv*dv)/(2*VILLAGE_R*VILLAGE_R*.55));
 // Palude: un anello basso intorno all'Albero Madre, con pozze.
 let ring=Math.exp(-Math.pow((r-72)/26,2)),sa=((a-(A0+6.1))%TAU+TAU)%TAU,arc=smooth(sa/.5)*smooth((3.25-sa)/.5);
 h-=ring*arc*(2.6+.9*Math.sin(x*.19)*Math.cos(z*.23));
 if(r<44)h+=(1-r/44)*3.2+Math.max(0,Math.sin(a*7+r*.3))*1.4*(1-r/44);
 return h}
function land(x,z,n=nearest(x,z,ground96)){
 let h=relief(x,z),i=n.i;
 if(elevated(i)){let lim=n.p.y-6.5;if(h>lim)h=mix(h,lim,1-smooth((n.d-6)/14));return h}
 let trail=swampy(i)?-.4:n.p.y-.72,blend=1-smooth((n.d-5.2)/13);
 return mix(h,trail,blend)}
export function forestGround(x,z){return land(x,z)}

/* ——— Scenario ——— */
export function forestScenery(T,scene,point,opts={}){
 const mobile=opts.mobile;let seed=48151;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const mats=new Map(),mat=(c,e=0,rough=.82)=>{let k=c+'|'+e+'|'+rough;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:rough}));return mats.get(k)};
 const mesh=(g,m,x=0,y=0,z=0,p=scene)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const G={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,12),cyl6:new T.CylinderGeometry(1,1,1,6),cone:new T.ConeGeometry(1,1,10),ball:new T.SphereGeometry(1,12,9),half:new T.SphereGeometry(1,16,8,0,TAU,0,Math.PI/2),ico:new T.IcosahedronGeometry(1,1),leaf:new T.IcosahedronGeometry(1,0),torus:new T.TorusGeometry(1,.12,6,24)};
 const box=(w,h,d,c,x,y,z,p=scene)=>{let o=mesh(G.box,mat(c),x,y,z,p);o.scale.set(w,h,d);return o};
 const cyl=(r1,h,c,x,y,z,p=scene,geo=G.cyl)=>{let o=mesh(geo,mat(c),x,y,z,p);o.scale.set(r1,h,r1);return o};
 const ball=(x,y,z,sx,sy,sz,c,p=scene,e=0)=>{let o=mesh(G.ball,mat(c,e),x,y,z,p);o.scale.set(sx,sy,sz);return o};
 const vineMat=foliage(new T.MeshStandardMaterial({color:'#3f8a3a',roughness:.8}),{sway:0});
 const tube=(pts,r,c,p=scene,e=0,seg)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>q.isVector3?q:new T.Vector3(...q))),seg||Math.max(10,pts.length*5),r,6,false),mat(c,e),0,0,0,p);
 const leafMats=new Map(),leafMat=(c,k=1)=>{let key=c+'|'+k;if(!leafMats.has(key))leafMats.set(key,foliage(new T.MeshStandardMaterial({color:c,roughness:k?.74:.9}),{sway:[0,.07,.12][k]}));return leafMats.get(key)};
 initTreeGeometry(T);const dyn=new Set();
 // Terreno a colori per zona: muschio, chiome, collina rossastra, fango e radici.
 const N=mobile?150:200,span=640,vertices=[],colors=[],indices=[];
 const zc=['#79b85a','#4f9a4b','#a9a061','#4f6b3a','#5f8a45'].map(c=>new T.Color(c)),mud=new T.Color('#5b4a33'),moss=new T.Color('#3f7d3a'),dirt=new T.Color('#9b7a4f'),rim=new T.Color('#3c6e45');
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){let x=(i/N-.5)*span,z=(j/N-.5)*span,n=nearest(x,z),y=land(x,z),zone=clamp(n.i/24,0,4),k=Math.floor(zone),col=zc[k].clone().lerp(zc[Math.min(4,k+1)],smooth((zone-k-.8)/.2));
  let det=.5+.5*Math.sin(x*.13+z*.05)*Math.cos(z*.15-x*.07);col.lerp(moss,det*.25);
  if(y<.75)col.lerp(mud,smooth((.75-y)/1.4)*.85);if(k===2)col.lerp(dirt,smooth((y-14)/8)*.35);
  let r=Math.hypot(x,z);col.lerp(rim,smooth((r-160)/30)*.6);if(y>22&&r>165)col.lerp(new T.Color('#6f8f64'),smooth((y-22)/14)*.5);
  col.multiplyScalar(.92+.08*Math.sin(x*.21)*Math.cos(z*.19));vertices.push(x,y,z);colors.push(col.r,col.g,col.b);if(i&&j){let a=j*(N+1)+i;indices.push(a-N-2,a-1,a,a-N-2,a,a-N-1)}}
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
 const terrain=mesh(geo,detailTerrain(new T.MeshStandardMaterial({vertexColors:true,roughness:1})));
 // Acqua torbida della palude, con riflessi e foglie che girano.
 const water=new T.ShaderMaterial({fog:true,transparent:true,uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{time:{value:0}}]),
  vertexShader:'#include <fog_pars_vertex>\nvarying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
  fragmentShader:'#include <fog_pars_fragment>\nuniform float time;varying vec3 wp;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){float w=sin(wp.x*.21+time*.5)*sin(wp.z*.17-time*.4)+.5*sin(wp.x*.53-wp.z*.41+time*.9);vec3 c=mix(vec3(.05,.15,.13),vec3(.11,.25,.20),.5+.25*w);vec3 v=normalize(cameraPosition-wp);float fres=pow(clamp(1.-v.y,0.,1.),3.);c=mix(c,vec3(.50,.68,.62),fres*.4);vec2 cell=floor(wp.xz*.35);float pad=step(.93,h(cell));vec2 f=fract(wp.xz*.35)-.5;c=mix(c,vec3(.28,.55,.22),pad*smoothstep(.32,.26,length(f)));float spark=pow(max(0.,sin(wp.x*1.3+time*2.)*sin(wp.z*1.1-time*1.7)),24.);c+=vec3(.5,.6,.35)*spark*.35;gl_FragColor=vec4(pow(c,vec3(2.2)),.9);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}'});
 let pond=mesh(new T.CircleGeometry(200,72),water,0,.45,0);pond.rotation.x=-Math.PI/2;dyn.add(pond);

 // Nastri del sentiero: terra battuta, assi di legno sui ponti e sulla scala del tronco.
 const plankMat=m=>{m.customProgramCacheKey=()=>'forest-plank';m.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float along;varying float vAlong;varying float vAcross;attribute float across;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAlong=along;vAcross=across;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vAlong;varying float vAcross;').replace('#include <color_fragment>','#include <color_fragment>\n{float p=fract(vAlong*.85);float seam=smoothstep(.0,.06,p)*smoothstep(1.,.94,p);float id=floor(vAlong*.85);float tone=.82+.22*fract(sin(id*91.7)*437.5);float grain=.93+.07*sin(vAcross*9.+id*3.1+sin(vAcross*31.)*.4);diffuseColor.rgb*=mix(.45,tone*grain,seam);float nail=step(.9,abs(vAcross))*step(abs(p-.5),.08);diffuseColor.rgb*=1.-nail*.4;}')};m.needsUpdate=true;return m};
 function ribbon(lo,hi,width,offset,cols,kind){let v=[],c=[],al=[],ac=[],idx=[],s0=Math.round(lo*4),s1=Math.round(hi*4),run=0;for(let s=s0;s<=s1;s++){let p=route[s],a=route[Math.max(0,s-1)],b=route[Math.min(480,s+1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,col=new T.Color(cols[zoneOf(s/4)]);if(s>s0)run+=Math.hypot(p.x-route[s-1].x,p.z-route[s-1].z,p.y-route[s-1].y);for(let side of [-1,1]){v.push(p.x+nx*width*side,p.y+offset,p.z+nz*width*side);c.push(col.r,col.g,col.b);al.push(run);ac.push(side)}if(s>s0){let k=(s-s0)*2;if(!(kind==='plank'&&gapAt(s/4-.125)))idx.push(k-2,k-1,k,k-1,k+1,k)}}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('along',new T.Float32BufferAttribute(al,1));g.setAttribute('across',new T.Float32BufferAttribute(ac,1));g.setIndex(idx);g.computeVertexNormals();let m=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide});if(kind==='plank')plankMat(m);else cobblePath(m);return mesh(g,m)}
 const gapAt=i=>(i>23.55&&i<24.45)||(i>47.5&&i<48.5);
 const pathCols=['#c9a774','#b98b58','#d0b07e','#8d6a45','#a77a4c'],baseCols=['#8a6a44','#6c4b2e','#8c6a45','#5b4128','#6a4a2c'];
 ribbon(0,21.5,4.3,-.2,pathCols,'dirt');ribbon(0,21.5,5,-.3,baseCols,'dirt');
 ribbon(21.5,49.2,4.2,-.14,pathCols,'plank');ribbon(21.5,49.2,4.6,-.42,baseCols,'plank');
 ribbon(49.2,73,4.3,-.2,pathCols,'dirt');ribbon(49.2,73,5,-.3,baseCols,'dirt');
 ribbon(73,96.2,4.1,-.14,pathCols,'plank');ribbon(73,96.2,4.5,-.4,baseCols,'plank');
 ribbon(96.2,118.4,4.4,-.14,pathCols,'plank');
 function sideAt(i,d,side=1){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;return {x:p.x-dz/l*d*side,z:p.z+dx/l*d*side,y:p.y,angle:Math.atan2(dx,dz)}}
 // Corrimano di corda sui ponti e sulla scala, pali a intervalli regolari.
 function rails(lo,hi,d,postH,ground=true){for(let side of [-1,1]){let pts=[];for(let i=lo;i<=hi;i+=.25){if(gapAt(i))continue;let q=sideAt(i,d,side);pts.push(new T.Vector3(q.x,q.y+postH*.82,q.z))}
  if(pts.length>2)tube(pts,.09,'#d9c08a');for(let i=Math.ceil(lo*2)/2;i<=hi;i+=.5){if(gapAt(i))continue;let q=sideAt(i,d,side);cyl(.16,postH,'#6b4a2d',q.x,q.y+postH/2-.2,q.z,scene,G.cyl6);if(ground){let gy=land(q.x,q.z);if(q.y-gy>1.2)cyl(.34,q.y-gy,'#5a3d25',q.x,gy+(q.y-gy)/2-.3,q.z,scene,G.cyl6)}}}}
 rails(21.6,49,4.45,1.5);rails(73.2,95.8,4.25,1.1);
 // Alberi-piattaforma lungo i ponti tra le chiome.
 const giantTrunk=new T.CylinderGeometry(.8,1,1,14);
 const giantMat=foliage(new T.MeshStandardMaterial({color:'#6b4a32',roughness:.9}),{sway:0});
 function giant(x,z,top,r,leafy=true){let gy=land(x,z)-1;let t=mesh(giantTrunk,giantMat,x,gy+(top+16-gy)/2,z);t.scale.set(r,top+16-gy,r);for(let k=0;k<5;k++){let a=k*1.26+x;tube([[x+Math.cos(a)*r*.6,gy+3,z+Math.sin(a)*r*.6],[x+Math.cos(a)*r*1.4,gy+1.2,z+Math.sin(a)*r*1.4],[x+Math.cos(a)*r*2.3,gy-.2,z+Math.sin(a)*r*2.3]],r*.28,'#5d4029')}
  if(leafy)for(let k=0;k<6;k++){let a=k*1.05+z,rr=r*(1.6+(k%3)*.6),o=mesh(G.leaf,leafMat(k%2?'#3f8f45':'#5fae4e',2),x+Math.cos(a)*rr,top+15+(k%3)*3.5,z+Math.sin(a)*rr);o.scale.setScalar(r*2.2+(k%2)*2);o.rotation.set(k,a,0)}
  return t}
 for(let i=23;i<=47;i+=3){let s=i%2?1:-1,q=sideAt(i,9,s),p=point(i);giant(q.x,q.z,p.y,2.6);let pl=cyl(5.2,.7,'#8a6440',(q.x+p.x)/2,p.y-.55,(q.z+p.z)/2,scene,G.cyl6);pl.scale.x=5.5;cyl(.25,4.5,'#5a3d25',q.x,p.y+2,q.z,scene,G.cyl6)}
 // Liane appese tra un albero e l'altro (forma a catenaria) e liane che pendono dai rami.
 function vine(a,b,sag,c='#3f8a3a',r=.16){let pts=[];for(let k=0;k<=10;k++){let t=k/10;pts.push(new T.Vector3(mix(a.x,b.x,t),mix(a.y,b.y,t)-Math.sin(t*Math.PI)*sag,mix(a.z,b.z,t)))}let o=tube(pts,r,c);o.material=vineMat;for(let k=1;k<10;k+=2){let p=pts[k];ball(p.x,p.y-.15,p.z,.45,.25,.45,'#5fbf4a',scene)}return o}
 for(let i=20;i<=110;i+=4){let a=sideAt(i,9+rand()*5,1),b=sideAt(i+2.5,9+rand()*5,-1),ya=Math.max(a.y,land(a.x,a.z))+14+rand()*6,yb=Math.max(b.y,land(b.x,b.z))+14+rand()*6;if(i>=96){continue}vine({x:a.x,y:ya,z:a.z},{x:b.x,y:yb,z:b.z},5+rand()*3)}
 const hanging=[];for(let i=2;i<96;i+=2.3){let q=sideAt(i,6+rand()*4,i%4<2?1:-1),gy=Math.max(land(q.x,q.z),i>21&&i<48?q.y:0),len=4+rand()*5,top=gy+len+6;let g=new T.Group();g.position.set(q.x,top,q.z);scene.add(g);let pts=[];for(let k=0;k<=5;k++)pts.push(new T.Vector3(Math.sin(k)*.25,-k/5*len,Math.cos(k*1.3)*.25));tube(pts,.1,'#4c9a3f',g).material=vineMat;ball(0,-len,0,.35,.5,.35,'#77c95a',g);hanging.push(g);dyn.add(g)}
 // Vegetazione di zona.
 let occupied=[];function open(x,z,r){let n=nearest(x,z);return n.d>r+6.2&&!occupied.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r+.8)&&Math.hypot(x,z)<235}
 function reserve(x,z,r){occupied.push({x,z,r})}
 function shroom(x,z,h,cap,c,glow=0){let y=land(x,z)-.1,g=new T.Group();g.position.set(x,y,z);scene.add(g);let st=cyl(h*.16,h,'#f4ead2',0,h/2,0,g);st.scale.x=st.scale.z=h*.14;let top=mesh(G.half,mat(c,glow),0,h*.96,0,g);top.scale.set(cap,cap*.62,cap);for(let k=0;k<6;k++){let a=k*1.05+h,d=cap*.62;ball(Math.cos(a)*d,h*.96+cap*.42,Math.sin(a)*d,cap*.16,cap*.08,cap*.16,'#fff6e8',g)}let gill=mesh(new T.CircleGeometry(1,16),mat('#f2d9c0'),0,h*.95,0,g);gill.scale.setScalar(cap*.95);gill.rotation.x=Math.PI/2;return g}
 function fern(x,z,s){let y=land(x,z);for(let k=0;k<6;k++){let a=k*1.05+x,o=mesh(G.leaf,leafMat(k%2?'#3e8b3d':'#5aa84a',2),x+Math.cos(a)*s*.6,y+s*.35,z+Math.sin(a)*s*.6);o.scale.set(s*.9,s*.12,s*.3);o.rotation.set(0,-a,.45)}}
 function tree(x,z,h,kind){let y=land(x,z)-.1;return buildTree(T,scene,leafMat,x,y,z,h,kind)}
 function mangrove(x,z,h){let y=land(x,z);for(let k=0;k<5;k++){let a=k*1.26+x;tube([[x,y+h*.35,z],[x+Math.cos(a)*h*.18,y+h*.2,z+Math.sin(a)*h*.18],[x+Math.cos(a)*h*.32,y-.6,z+Math.sin(a)*h*.32]],.22,'#6a5238')}cyl(.45,h*.6,'#6a5238',x,y+h*.6,z,scene,G.cyl6);for(let k=0;k<4;k++){let a=k*1.57+z,o=mesh(G.leaf,leafMat(k%2?'#4c7f3c':'#6a9a48',1),x+Math.cos(a)*h*.22,y+h*.95+(k%2)*.8,z+Math.sin(a)*h*.22);o.scale.setScalar(h*.28)}}
 function reeds(x,z){let y=land(x,z);for(let k=0;k<7;k++){let a=k*.9+x,o=cyl(.07,2.2+(k%3)*.7,'#7c9a45',x+Math.cos(a)*.6,y+1.1,z+Math.sin(a)*.6,scene,G.cyl6);o.rotation.z=Math.sin(a)*.18;if(k%3===0)ball(x+Math.cos(a)*.6,y+2.5+(k%3)*.7,z+Math.sin(a)*.6,.13,.42,.13,'#6b4a2b')}}
 // Funghi giganti del sottobosco (e qualche fungo luminoso in palude).
 const shroomCols=['#ff6b6b','#ff9f43','#f368e0','#e84b8a','#ffb142'];
 for(let i=0;i<(mobile?26:42);i++){let p=sideAt(rand()*23,9+rand()*22,rand()<.5?-1:1);if(!open(p.x,p.z,2.6))continue;shroom(p.x,p.z,2.5+rand()*4.5,2+rand()*2.8,shroomCols[i%5],.05);reserve(p.x,p.z,3)}
 for(let i=0;i<(mobile?16:26);i++){let p=sideAt(74+rand()*21,8+rand()*16,rand()<.5?-1:1);if(!open(p.x,p.z,1.5))continue;shroom(p.x,p.z,1.2+rand()*1.4,.9+rand()*.7,i%2?'#62f0ff':'#b4ff6a',.9);reserve(p.x,p.z,1.4)}
 // Villaggio delle scimmie: capanne su palafitte, totem e falò.
 const huts=[];function hut(x,z,s,stilt){let y=land(x,z),g=new T.Group();g.position.set(x,y,z);g.rotation.y=rand()*TAU;scene.add(g);for(let a of [0,1,2,3]){let dx=Math.cos(a*Math.PI/2+.78)*s*.8,dz=Math.sin(a*Math.PI/2+.78)*s*.8;cyl(.22,stilt,'#6b4a2d',dx,stilt/2,dz,g,G.cyl6)}cyl(s*1.25,.35,'#9b7448',0,stilt,0,g,G.cyl6);let wall=cyl(s,s*1.1,'#c79a5f',0,stilt+s*.55,0,g,G.cyl6);let roof=mesh(G.cone,mat('#d8b25a'),0,stilt+s*1.45,0,g);roof.scale.set(s*1.5,s*1.1,s*1.5);box(s*.45,s*.7,.1,'#3d2a1a',0,stilt+s*.42,s*.95,g);box(.18,stilt+.4,.18,'#8a6440',s*.3,stilt/2,s*1.3,g).rotation.x=-.5;huts.push(g);return g}
 for(let i=0;i<(mobile?9:14);i++){let p=sideAt(49+rand()*20,10+rand()*14,rand()<.5?-1:1);if(!open(p.x,p.z,4))continue;hut(p.x,p.z,2+rand()*1,2+rand()*3);reserve(p.x,p.z,4.5)}
 function totem(x,z){let y=land(x,z),cols=['#c0392b','#f1c40f','#27ae60','#2980b9'];for(let k=0;k<4;k++){cyl(1.05,1.6,cols[k],x,y+.8+k*1.6,z,scene,G.cyl6);box(.5,.32,.2,'#1d1d1d',x,y+1.1+k*1.6,z+1.0);ball(x-.42,y+1.32+k*1.6,z+.97,.17,.17,.06,'#fff',scene);ball(x+.42,y+1.32+k*1.6,z+.97,.17,.17,.06,'#fff',scene)}box(4,.4,.5,'#d35400',x,y+6.1,z)}
 {let p=sideAt(56,12,1);if(open(p.x,p.z,2)){totem(p.x,p.z);reserve(p.x,p.z,2.5)}p=sideAt(65,12,-1);if(open(p.x,p.z,2)){totem(p.x,p.z);reserve(p.x,p.z,2.5)}}
 const fire=(()=>{let p=sideAt(61,13,1),y=land(p.x,p.z),g=new T.Group();g.position.set(p.x,y,p.z);scene.add(g);for(let k=0;k<6;k++){let a=k*1.05;let o=cyl(.22,2.2,'#5a3a22',Math.cos(a)*.5,.3,Math.sin(a)*.5,g,G.cyl6);o.rotation.set(Math.sin(a)*1.2,0,Math.cos(a)*1.2)}let flame=mesh(G.cone,new T.MeshBasicMaterial({color:new T.Color(3,1.2,.2),transparent:true,opacity:.9}),0,1.2,0,g);flame.scale.set(.8,2.2,.8);for(let k=0;k<8;k++){let a=k*.78;ball(Math.cos(a)*1.4,.2,Math.sin(a)*1.4,.45,.3,.45,'#7d7d7d',g)}reserve(p.x,p.z,3);dyn.add(g);return flame})();
 // Banani nel villaggio.
 function bananaTree(x,z,h){let g=buildTree(T,scene,leafMat,x,land(x,z)-.1,z,h,'palm');for(let k=0;k<5;k++)ball(x+Math.cos(k)*.5,land(x,z)+h*.78-k*.25,z+Math.sin(k)*.5,.2,.45,.2,'#ffd93b',scene,.08);return g}
 for(let i=0;i<(mobile?10:16);i++){let p=sideAt(48+rand()*22,8+rand()*16,rand()<.5?-1:1);if(!open(p.x,p.z,2))continue;bananaTree(p.x,p.z,6+rand()*3);reserve(p.x,p.z,2.2)}
 // Scimmie animate: qualcuna dondola sulle liane, altre saltellano sui tetti.
 const monkeys=[];
 function monkeyModel(parent,s=1){let g=new T.Group();parent.add(g);g.scale.setScalar(s);let fur='#7a4a26',face='#e8c39a';ball(0,1.05,0,.55,.62,.5,fur,g);ball(0,1.85,.05,.46,.44,.44,fur,g);ball(0,1.78,.36,.3,.24,.14,face,g);for(let sx of [-1,1]){ball(sx*.42,1.98,0,.17,.17,.08,face,g);ball(sx*.13,1.9,.45,.06,.07,.04,'#1a1a1a',g)}ball(0,1.08,.32,.34,.4,.2,face,g);let arms=[],legs=[];for(let sx of [-1,1]){let a=new T.Group();a.position.set(sx*.48,1.38,0);g.add(a);let o=mesh(G.cyl,mat(fur),0,-.42,0,a);o.scale.set(.12,.85,.12);arms.push(a);let l=new T.Group();l.position.set(sx*.25,.55,0);g.add(l);let k=mesh(G.cyl,mat(fur),0,-.3,0,l);k.scale.set(.13,.6,.13);legs.push(l)}let tail=tube([[0,.8,-.4],[0,.6,-.9],[0,1.1,-1.3],[0,1.5,-1.1]],.07,fur,g);return {g,arms,legs,tail}}
 for(let i=0;i<(mobile?5:8);i++){let p=sideAt(48+i*2.6,8+rand()*4,i%2?1:-1),y=land(p.x,p.z),pivot=new T.Group();pivot.position.set(p.x,y+13,p.z);scene.add(pivot);let rope=mesh(G.cyl,mat('#3f8a3a'),0,-4.5,0,pivot);rope.scale.set(.1,9,.1);let m=monkeyModel(pivot,.9);m.g.position.y=-11.4;monkeys.push({kind:'swing',pivot,m,phase:rand()*TAU});dyn.add(pivot)}
 for(let g of huts.slice(0,mobile?3:5)){let m=monkeyModel(scene,.75),b=g.position;m.g.position.set(b.x,b.y+5.5,b.z);monkeys.push({kind:'hop',m,base:m.g.position.y,phase:rand()*TAU});dyn.add(m.g)}
 // Alberi del bosco e radure; anello di colline boscose al bordo.
 for(let i=0;i<(mobile?300:500);i++){let a=rand()*TAU,rr=20+Math.sqrt(rand())*212,x=Math.cos(a)*rr,z=Math.sin(a)*rr;if(!open(x,z,2.4))continue;let n=nearest(x,z),y=land(x,z,nearest(x,z,ground96));if(y<.1&&rr<110&&rr>40)continue;let zone=zoneOf(n.i);if(rr>150){tree(x,z,10+rand()*9,rand()<.45?'pine':'leaf');reserve(x,z,3)}else if(zone===3&&rr<110){if(rand()<.55)mangrove(x,z,6+rand()*4);else reeds(x,z);reserve(x,z,2)}else if(zone===0&&rand()<.35){fern(x,z,1.6+rand()*1.4);reserve(x,z,1.5)}else{tree(x,z,6+rand()*6,zone===2&&rand()<.4?'palm':rand()<.2?'pine':'leaf');reserve(x,z,2.4)}}
 for(let i=0;i<(mobile?40:70);i++){let p=sideAt(rand()*95,7+rand()*6,rand()<.5?-1:1);if(!open(p.x,p.z,.8))continue;if(p.y<.5)continue;let col=['#ffd166','#ef476f','#f4f1de','#8ecae6'][i%4],y=land(p.x,p.z);for(let j=0;j<4;j++)ball(p.x+Math.sin(j*2.4)*.6,y+.15,p.z+Math.cos(j*2.4)*.6,.28,.2,.28,col)}
 // Lucciole della palude (e qualcuna nel sottobosco): punti luminosi che pulsano.
 const FN=mobile?160:340,fpos=new Float32Array(FN*3),fseed=new Float32Array(FN);for(let i=0;i<FN;i++){let p=sideAt(i<FN*.75?73+rand()*23:rand()*96,rand()*20-10,1);fpos.set([p.x,Math.max(p.y,land(p.x,p.z))+1+rand()*6,p.z],i*3);fseed[i]=rand()}
 const fgeo=new T.BufferGeometry();fgeo.setAttribute('position',new T.BufferAttribute(fpos,3));fgeo.setAttribute('seed',new T.BufferAttribute(fseed,1));
 const fmat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:{value:0},boost:{value:1}},vertexShader:'uniform float time;attribute float seed;varying float vA;void main(){vec3 p=position;p.x+=sin(time*.6+seed*40.)*1.4;p.y+=sin(time*.9+seed*23.)*.9;p.z+=cos(time*.5+seed*31.)*1.4;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vA=.35+.65*pow(.5+.5*sin(time*2.3+seed*60.),3.);gl_PointSize=clamp(240./-mv.z,2.,16.)*(.6+vA*.6);}',fragmentShader:'uniform float boost;varying float vA;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(vec3(1.2,1.6,.45)*boost*(.6+a),a*vA);}'});
 const flies=new T.Points(fgeo,fmat);scene.add(flies);dyn.add(flies);
 // ——— L'Albero Madre ———
 const tree0=new T.Group();scene.add(tree0);dyn.add(tree0);
 {let tg=new T.CylinderGeometry(11.2,15.5,88,40,22,true),pos=tg.attributes.position,col=[],c=new T.Color();for(let k=0;k<pos.count;k++){let x=pos.getX(k),y=pos.getY(k),z=pos.getZ(k),a=Math.atan2(z,x),groove=Math.sin(a*14+y*.05)*.5+Math.sin(a*31+y*.13)*.25,flare=Math.max(0,(-y-30)/14);let s=1+groove*.035+flare*flare*.18;pos.setXYZ(k,x*s,y,z*s);c.set('#6e4b31').multiplyScalar(.78+groove*.25+.1*Math.sin(y*.3+a*3));col.push(c.r,c.g,c.b)}tg.setAttribute('color',new T.Float32BufferAttribute(col,3));tg.computeVertexNormals();let trunk=new T.Mesh(tg,new T.MeshStandardMaterial({vertexColors:true,roughness:.95}));trunk.position.y=43.5;tree0.add(trunk)}
 for(let k=0;k<9;k++){let a=k*TAU/9+.2,len=26+(k%3)*7;tube([[Math.cos(a)*10,10,Math.sin(a)*10],[Math.cos(a)*18,3,Math.sin(a)*18],[Math.cos(a)*len,.4,Math.sin(a)*len],[Math.cos(a+.15)*(len+8),-1.5,Math.sin(a+.15)*(len+8)]],2.4-(k%3)*.4,'#5f4029',tree0,0,30)}
 // Passerella a chiocciola: assi, staffe sotto e lanterne lungo il corrimano.
 {let pts=[];for(let i=96;i<=118.2;i+=.25)pts.push(spiralAt(i));
  for(let k=0;k<pts.length;k+=2){let s=pts[k];if(k%4===0){let br=mesh(G.box,mat('#5a3d25'),Math.cos(s.a)*14.6,s.y-1.3,Math.sin(s.a)*14.6,tree0);br.scale.set(7,.45,.6);br.rotation.y=-s.a;br.rotation.z=.32}}
  for(let side of [1]){let rail=[];for(let s of pts)rail.push(new T.Vector3(Math.cos(s.a)*(s.r+4.3),s.y+1.25,Math.sin(s.a)*(s.r+4.3)));tube(rail,.11,'#d9c08a',tree0,0,320)}
  for(let k=0;k<pts.length;k+=3){let s=pts[k],x=Math.cos(s.a)*(s.r+4.3),z=Math.sin(s.a)*(s.r+4.3);let post=mesh(G.cyl6,mat('#6b4a2d'),x,s.y+.45,z,tree0);post.scale.set(.15,1.6,.15);if(k%9===0){ball(x,s.y+1.6,z,.38,.48,.38,'#ffcf6b',tree0,1.6)}}}
 // Piattaforma in cima e Fiore della Luna.
 const deck=mesh(new T.CylinderGeometry(17.5,15.5,1.2,40),mat('#8a6440'),0,87.1,0,tree0);const deckRim=mesh(new T.TorusGeometry(17.3,.2,6,64),mat('#d9c08a'),0,88.9,0,tree0);deckRim.rotation.x=Math.PI/2;for(let k=0;k<24;k++){let a=k*TAU/24;if(Math.abs(((a-spiralAt(118).a)%TAU+TAU)%TAU-Math.PI)>Math.PI-.5)continue;let o=mesh(G.cyl6,mat('#6b4a2d'),Math.cos(a)*17.3,88.2,Math.sin(a)*17.3,tree0);o.scale.set(.16,1.4,.16)}
 const flower=new T.Group();flower.position.set(0,87.75,0);tree0.add(flower);const petals=[];
 for(let k=0;k<10;k++){let a=k*TAU/10,o=mesh(G.ball,mat(k%2?'#f6b6ff':'#ffd6fb',.35),Math.cos(a)*7.5,.1,Math.sin(a)*7.5,flower);o.scale.set(5.2,.35,2.4);o.rotation.y=-a;petals.push(o)}
 for(let k=0;k<6;k++){let a=k*TAU/6+.3,o=mesh(G.ball,mat('#fff3ff',.5),Math.cos(a)*4.2,.35,Math.sin(a)*4.2,flower);o.scale.set(3,.3,1.6);o.rotation.y=-a}
 const pistil=ball(0,0,0,0,0,0,'#ffe37a',flower,1.2);
 for(let k=0;k<14;k++){let a=k*TAU/14,r=33+(k%3)*7,o=mesh(G.leaf,leafMat(k%2?'#3e9548':'#62b84f',2),Math.cos(a)*r,90+(k%4)*4,Math.sin(a)*r,tree0);o.scale.setScalar(9+(k%3)*3);o.rotation.set(k,a,0);if(k%2===0)tube([[Math.cos(a)*12,82,Math.sin(a)*12],[Math.cos(a)*22,88,Math.sin(a)*22],[Math.cos(a)*(r-4),90,Math.sin(a)*(r-4)]],1,'#5f4029',tree0,0,12)}
 for(let k=0;k<7;k++){let a=k*TAU/7+.5,y=30+k*8,len=24+(k%3)*6,b=[[Math.cos(a)*11,y,Math.sin(a)*11],[Math.cos(a)*(len*.6),y+5,Math.sin(a)*(len*.6)],[Math.cos(a+.2)*len,y+9,Math.sin(a+.2)*len]];tube(b,1.1,'#5f4029',tree0,0,16);let o=mesh(G.leaf,leafMat('#4fa24b',2),b[2][0],b[2][1]+3,b[2][2],tree0);o.scale.setScalar(6.5)}
 // Uccellini che girano intorno alla chioma.
 const birds=[];for(let i=0;i<6;i++){let g=new T.Group();scene.add(g);ball(0,0,0,.5,.35,.9,['#ff6b6b','#ffd93b','#4dd0e1'][i%3],g);for(let s of [-1,1]){let w=box(1.2,.06,.5,'#ffffff',s*.7,.1,0,g);w.userData.side=s}birds.push(g);dyn.add(g)}
 // Ostacoli delle prove: liana sul burrone, ponte sfilacciato, sabbie mobili, radici, vento.
 const gates={};
 {let p=point(24),g=new T.Group();g.position.set(p.x,p.y,p.z);scene.add(g);let topY=14;tube([[-3,topY,0],[0,topY+1,0],[3,topY,0]],.6,'#5f4029',g);let swing=new T.Group();swing.position.y=topY;g.add(swing);let rope=mesh(G.cyl,mat('#3f8a3a'),0,-topY/2+1,0,swing);rope.scale.set(.14,topY-2,.14);ball(0,1.6-topY+2,0,.6,.35,.6,'#5fbf4a',swing);let mist=mesh(new T.CircleGeometry(4.5,24),new T.MeshBasicMaterial({color:'#e8f6ef',transparent:true,opacity:.55,depthWrite:false}),0,-9,0,g);mist.rotation.x=-Math.PI/2;gates[24]={g,swing};dyn.add(g)}
 {let p=point(48),a=point(47.4),b=point(48.6),g=new T.Group();g.position.set(p.x,p.y,p.z);g.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);scene.add(g);for(let k=-3;k<=3;k++){if(k===1||k===-2)continue;let o=box(4.6,.18,.7,'#a07a4e',0,-.25,k*1.05,g);o.rotation.z=(k%2)*.06}for(let s of [-1,1]){tube([[s*2.6,1.1,-4],[s*2.6,.6,0],[s*2.6,1.1,4]],.1,'#d9c08a',g);tube([[s*2.6,.6,1.2],[s*2.9,-.6,1.5],[s*2.7,-1.5,1.1]],.07,'#d9c08a',g)}gates[48]={g};dyn.add(g)}
 const quick=(()=>{let p=point(72),g=new T.Group();g.position.set(p.x,p.y,p.z);scene.add(g);let pool=mesh(new T.CircleGeometry(5.2,32),new T.MeshStandardMaterial({color:'#8a6a3e',roughness:1,emissive:'#3a2a14',emissiveIntensity:.2}),0,-.12,0,g);pool.rotation.x=-Math.PI/2;let bub=[];for(let k=0;k<7;k++){let o=ball(0,0,0,.35,.35,.35,'#b08a55',g);bub.push(o)}let ring=mesh(G.torus,mat('#6e5434'),0,-.05,0,g);ring.scale.setScalar(5.3);ring.rotation.x=Math.PI/2;gates[72]={g};dyn.add(g);return {bub}})();
 {let p=point(96),g=new T.Group();g.position.set(p.x,p.y,p.z);scene.add(g);for(let k=0;k<4;k++){let s=k%2?1:-1,o=tube([[s*5,-1,-2+k],[s*2.5,4.2,-1+k*.6],[-s*2.6,4.4,k*.5],[-s*5.2,-1,1-k*.4]],.42+(k%2)*.15,'#5f4029',g)}gates[96]={g};dyn.add(g)}
 const wind=(()=>{let p=point(112),g=new T.Group();g.position.set(p.x,p.y,p.z);scene.add(g);let leaves=[];for(let k=0;k<16;k++){let o=mesh(G.leaf,mat(k%2?'#7ccf5a':'#c7e06a'),0,0,0,g);o.scale.set(.32,.06,.2);leaves.push(o)}let rings=[0,1].map(k=>{let o=mesh(G.torus,new T.MeshBasicMaterial({color:'#e9fff1',transparent:true,opacity:.35,depthWrite:false}),0,1.5+k*1.2,0,g);o.scale.setScalar(3.4+k);o.rotation.x=Math.PI/2;return o});gates[112]={g};dyn.add(g);return {leaves,rings}})();
 // Pioggia del temporale (visibile quando le liane sono scivolose).
 const RN=mobile?700:1600,rpos=new Float32Array(RN*6);const rgeo=new T.BufferGeometry();rgeo.setAttribute('position',new T.BufferAttribute(rpos,3));
 const rain=new T.LineSegments(rgeo,new T.LineBasicMaterial({color:'#e2edff',transparent:true,opacity:.75,depthWrite:false}));rain.frustumCulled=false;rain.visible=false;scene.add(rain);dyn.add(rain);const rseed=Array.from({length:RN},()=>[rand()*2-1,rand()*2-1,rand()]);
 const lightning=new T.HemisphereLight('#dfe9ff','#334455',0);scene.add(lightning);
 // Istanze delle forme statiche ripetute (alberi, funghi, capanne…).
 const keep=new Set([terrain,pond,...dyn]),groups=new Map();
 function collect(o){if(!o.isMesh||o.isInstancedMesh||o.material.isShaderMaterial||o.material.transparent||o.geometry.type==='BufferGeometry'||o.geometry.type==='TubeGeometry')return;let k=o.material.uuid+'|'+o.geometry.uuid,a=groups.get(k)||[];a.push(o);groups.set(k,a)}
 function inDyn(o){for(let p=o;p;p=p.parent)if(dyn.has(p))return true;return false}
 for(let o of [...scene.children]){if(keep.has(o)||inDyn(o))continue;if(o.isMesh)collect(o);else if(o.isGroup){o.updateMatrixWorld(true);o.traverse(collect)}}
 for(let a of groups.values()){if(a.length<3)continue;let first=a[0],inst=new T.InstancedMesh(first.geometry,first.material,a.length);a.forEach((o,i)=>{o.updateWorldMatrix(true,false);inst.setMatrixAt(i,o.matrixWorld);o.removeFromParent()});inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst)}
 let rainPower=0,flash=0,camPos=new T.Vector3();
 return {groundHeight:land,center:FOREST_CENTER,trunk:{x:0,z:0,r:16},gates,setCamera(c){camPos.copy(c.position)},
  update(ts,hot,celebrate,last=null,age=99999,pending=null,stage='move'){let t=ts*.001;islandWind.value=t;water.uniforms.time.value=t;fmat.uniforms.time.value=t;
   fmat.uniforms.boost.value=last?.fx==='firefly'&&age<4000?2.2:1;
   hanging.forEach((g,i)=>{g.rotation.z=Math.sin(t*.9+i)*.12;g.rotation.x=Math.cos(t*.7+i*1.3)*.08});
   monkeys.forEach((m,i)=>{let s=t*1.6+m.phase;if(m.kind==='swing'){m.pivot.rotation.z=Math.sin(s)*.55;m.m.arms.forEach(a=>a.rotation.z=Math.PI)}else{let j=Math.max(0,Math.sin(s*1.7));m.m.g.position.y=m.base+j*1.4;m.m.g.rotation.y=s*.3;m.m.arms.forEach((a,k)=>a.rotation.z=(k?-1:1)*(.4+j*1.6))}m.m.tail.rotation.y=Math.sin(s*2)*.4});
   fire.scale.set(.8+.12*Math.sin(t*13),2.2+.4*Math.sin(t*9),.8+.12*Math.cos(t*11));
   birds.forEach((g,i)=>{let a=t*.22+i*1.05,r=34+i*4;g.position.set(Math.cos(a)*r,96+i*2+Math.sin(t+i)*2,Math.sin(a)*r);g.rotation.y=-a;g.children.forEach(o=>{if(o.userData.side)o.rotation.z=Math.sin(t*9+i)*.6*o.userData.side})});
   flower.rotation.y=t*.12;petals.forEach((o,i)=>o.position.y=.1+Math.sin(t*1.5+i)*.12+(celebrate?.5:0));{let k=3.6+.25*Math.sin(t*2)+(celebrate?.8:0);pistil.scale.set(k,.24,k)}pistil.material.emissiveIntensity=celebrate?3:1.2+.4*Math.sin(t*2);
   gates[24].swing.rotation.z=Math.sin(t*1.3)*.35;quick.bub.forEach((o,i)=>{let f=(t*.5+i/7)%1,a=i*2.4;o.position.set(Math.cos(a)*2.6*(1-f*.3),-.1+f*.6,Math.sin(a)*2.6*(1-f*.3));o.scale.setScalar(.15+f*.35)});
   wind.leaves.forEach((o,i)=>{let a=t*2.4+i*.4,r=2+(i%4)*.8;o.position.set(Math.cos(a)*r,1+((t*.8+i*.13)%1)*4,Math.sin(a)*r);o.rotation.set(a,a*1.3,0)});wind.rings.forEach((o,i)=>{o.rotation.z=t*(i?2:-1.6);o.material.opacity=.22+.12*Math.sin(t*3+i)});
   rainPower+=((hot?1:0)-rainPower)*.04;rain.visible=rainPower>.02;rain.material.opacity=.8*rainPower;
   if(rain.visible){let arr=rgeo.attributes.position.array,cx=camPos.x,cz=camPos.z,cy=camPos.y;for(let k=0;k<RN;k++){let s=rseed[k],f=1-((t*1.1+s[2])%1);let x=cx+s[0]*55,z=cz+s[1]*55,y=cy-30+f*60;arr.set([x,y,z,x+.3,y-3.2,z+.15],k*6)}rgeo.attributes.position.needsUpdate=true;rgeo.computeBoundingSphere()}
   if(hot&&Math.sin(t*.7)>.995)flash=1;flash*=.86;lightning.intensity=flash*2.2+(stage==='move'&&last?.fx==='storm'&&age<900?Math.max(0,1-age/900)*3:0);
  }};
}

/* ——— Oggetti accanto alle caselle evento e loro animazioni ——— */
export function forestProps(T,scene,point,ground){
 const mats=new Map(),mat=(c,e=0)=>{let k=c+'|'+e;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:.7}));return mats.get(k)};
 const G={ball:new T.SphereGeometry(1,12,9),cyl:new T.CylinderGeometry(1,1,1,10),cone:new T.ConeGeometry(1,1,10),box:new T.BoxGeometry(1,1,1),torus:new T.TorusGeometry(1,.14,6,24)};
 const put=(geo,c,x,y,z,sx,sy,sz,p,e=0)=>{let o=new T.Mesh(geo,mat(c,e));o.position.set(x,y,z);o.scale.set(sx,sy??sx,sz??sx);p.add(o);return o};
 function side(i,d){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,s=1;if(i>=96){let r=Math.hypot(p.x,p.z)||1;return {x:p.x+p.x/r*d,z:p.z+p.z/r*d,y:p.y,a:Math.atan2(p.x,p.z)}}return {x:p.x-dz/l*d*s,z:p.z+dx/l*d*s,y:p.y,a:Math.atan2(-dz,dx)}}
 const root=new T.Group();scene.add(root);const items={};
 function holder(i,d=4.6){let q=side(i,d),g=new T.Group(),gy=ground(q.x,q.z);g.position.set(q.x,Math.max(q.y-.2,i>21&&i<48||i>72?q.y-.2:gy),q.z);g.rotation.y=q.a;root.add(g);return g}
 const banana=(p,x,y,z,r=0)=>{let o=put(G.cyl,'#ffd93b',x,y,z,.16,.9,.16,p,.12);o.rotation.z=.5+r;put(G.ball,'#5a3d1a',x-.22,y+.38,z,.07,.07,.07,p);return o};
 for(let i of BANANA){let g=holder(i);put(G.cyl,'#7a5636',0,.55,0,.12,1.1,.12,g);let bunch=new T.Group();bunch.position.y=1.35;g.add(bunch);for(let k=0;k<5;k++)banana(bunch,Math.cos(k*1.25)*.3,0,Math.sin(k*1.25)*.3,k*.2);items[i]={kind:'banana',g,bunch}}
 function monkey(p,s){let g=new T.Group();p.add(g);g.scale.setScalar(s);put(G.ball,'#7a4a26',0,1.05,0,.55,.62,.5,g);put(G.ball,'#7a4a26',0,1.85,.05,.46,.44,.44,g);put(G.ball,'#e8c39a',0,1.78,.36,.3,.24,.14,g);for(let sx of [-1,1]){put(G.ball,'#e8c39a',sx*.42,1.98,0,.17,.17,.08,g);put(G.ball,'#111',sx*.13,1.9,.45,.06,.07,.04,g)}put(G.ball,'#e8c39a',0,1.08,.32,.34,.4,.2,g);let arms=[-1,1].map(sx=>{let a=new T.Group();a.position.set(sx*.48,1.38,0);g.add(a);put(G.cyl,'#7a4a26',0,-.42,0,.12,.85,.12,a);return a});return {g,arms}}
 for(let i of TRIBE){let g=holder(i,5);put(G.cyl,'#7a5636',0,.35,0,.9,.7,.9,g);let m=monkey(g,.85);m.g.position.y=.7;let sign=new T.Group();sign.position.set(1.4,0,0);g.add(sign);put(G.cyl,'#6b4a2d',0,.8,0,.08,1.6,.08,sign);put(G.box,'#e6c27a',0,1.6,0,.9,.55,.08,sign);banana(sign,0,1.6,.08,-.6);items[i]={kind:'tribe',g,m}}
 for(let i of PLANT){let g=holder(i,4.8);put(G.cyl,'#3f7f2e',0,.9,0,.18,1.8,.18,g);for(let k=0;k<4;k++){let a=k*1.57,o=put(G.ball,'#4caa3a',Math.cos(a)*.6,.2,Math.sin(a)*.6,.7,.12,.32,g);o.rotation.y=-a}let head=new T.Group();head.position.y=2;g.add(head);let jaws=[1,-1].map(s=>{let j=new T.Group();head.add(j);let o=put(new T.SphereGeometry(1,14,8,0,TAU,0,Math.PI/2),'#c23fd6',0,0,0,.95,.7*s,.95,j);for(let k=0;k<6;k++){let a=k*1.05;put(G.cone,'#fff',Math.cos(a)*.8,.08*s,Math.sin(a)*.8,.08,.3*s,.08,j)}for(let k=0;k<5;k++)put(G.ball,'#ff9bf0',Math.cos(k*1.3)*.5,.45*s,Math.sin(k*1.3)*.5,.1,.1,.1,j);return j});items[i]={kind:'plant',g,head,jaws}}
 for(let i of TOUCAN){let g=holder(i,4.6);put(G.cyl,'#6b4a2d',0,1,0,.1,2,.1,g);put(G.cyl,'#6b4a2d',0,2,0,.08,1.3,.08,g).rotation.z=Math.PI/2;let bird=new T.Group();bird.position.y=2.45;g.add(bird);put(G.ball,'#161616',0,0,0,.42,.5,.6,bird);put(G.ball,'#fff6d6',0,.15,.38,.26,.25,.14,bird);put(G.ball,'#161616',0,.42,.25,.3,.3,.3,bird);let beak=put(G.cone,'#ff9f1a',0,.42,.85,.18,.75,.18,bird,.15);beak.rotation.x=Math.PI/2;put(G.ball,'#3ab0ff',.18,.5,.4,.07,.07,.07,bird);items[i]={kind:'toucan',g,bird,home:bird.position.clone()}}
 for(let i of HIVE){let g=holder(i,5);put(G.cyl,'#6b4a2d',0,1.8,0,.16,3.6,.16,g);put(G.cyl,'#6b4a2d',.8,3.5,0,.1,1.8,.1,g).rotation.z=Math.PI/2;let hive=new T.Group();hive.position.set(1.4,2.7,0);g.add(hive);for(let k=0;k<4;k++)put(G.ball,k%2?'#e8b33a':'#d79a26',0,-k*.32,0,.62-k*.08,.22,.62-k*.08,hive);put(G.ball,'#3a2a12',0,-.6,.5,.15,.15,.08,hive);let bees=[];for(let k=0;k<22;k++){let b=new T.Group();b.scale.setScalar(2.2);root.add(b);put(G.ball,'#ffd21f',0,0,0,.14,.11,.18,b,.2);put(G.ball,'#111',0,0,-.05,.145,.06,.06,b);b.visible=false;bees.push(b)}items[i]={kind:'hive',g,hive,bees}}
 for(let i of FIREFLY){let g=holder(i,4.4);put(G.cyl,'#6b4a2d',0,.7,0,.1,1.4,.1,g);let jar=put(G.ball,'#d8ffb0',0,1.65,0,.42,.55,.42,g,1.4);jar.material=new T.MeshStandardMaterial({color:'#e6ffc0',emissive:'#b8ff6a',emissiveIntensity:1.6,transparent:true,opacity:.75});put(G.cyl,'#8a6440',0,2.25,0,.25,.15,.25,g);items[i]={kind:'firefly',g,jar}}
 for(let i of STORM){let g=holder(i,4.8);put(G.cyl,'#7d8a96',0,.9,0,.5,1.8,.5,g);let cloud=new T.Group();cloud.position.y=3.3;g.add(cloud);for(let k=0;k<5;k++)put(G.ball,'#c8d4e6',(k-2)*.45,Math.sin(k)*.15,0,.55,.42,.5,cloud);let bolt=put(G.box,'#fff36b',0,-.75,.1,.12,.9,.08,cloud,2);bolt.rotation.z=.4;items[i]={kind:'storm',g,cloud,bolt}}
 for(let i of MUSHROOM){let g=holder(i,4.2);put(G.cyl,'#f4ead2',0,.6,0,.32,1.2,.32,g);let cap=put(new T.SphereGeometry(1,16,8,0,TAU,0,Math.PI/2),'#ff7f9e',0,1.15,0,1.3,.9,1.3,g,.1);for(let k=0;k<5;k++)put(G.ball,'#fff',Math.cos(k*1.25)*.8,1.15+.62,Math.sin(k*1.25)*.8,.2,.1,.2,g);items[i]={kind:'mushroom',g,cap}}
 for(let i of FDUEL){let g=holder(i,5);for(let s of [-1,1]){put(G.cyl,'#6b4a2d',s*.9,1.2,0,.09,2.4,.09,g);let f=put(G.box,s<0?'#ff6b6b':'#4dabf7',s*.9+s*.45,2.1,0,.9,.6,.05,g)}let sw=[-1,1].map(s=>{let o=put(G.box,'#dfe6ee',0,1.5,0,.14,1.8,.06,g,.2);o.rotation.z=s*.7;return o});items[i]={kind:'duel',g}}
 // Liane delle caselle liana: un arco dall'albero di partenza alla casella d'arrivo.
 const vines={};for(let [from,to] of Object.entries(VINE)){from=+from;let a=point(from),b=point(to),mid=point((from+to)/2),top=Math.max(a.y,b.y)+16;let pts=[new T.Vector3(a.x,a.y+11,a.z),new T.Vector3(mid.x,top,mid.z),new T.Vector3(b.x,b.y+11,b.z)];let o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),40,.18,6,false),mat('#3f8a3a'));root.add(o);let g=holder(from,4.4);put(G.cyl,'#5f4029',0,4,0,.3,8,.3,g);let loop=put(G.torus,'#4c9a3f',0,4.5,.8,.7,.7,.7,g);let hang=put(G.cyl,'#4c9a3f',0,6,.8,.08,3,.08,g);vines[from]={g,loop,hang,a,b,top}}
 const tmp=new T.Vector3();
 function tick(ts,last,age,pawns,timing){let t=ts*.001,k=last?.fx,at=last?.tile;
  for(let [i,it] of Object.entries(items)){i=+i;let live=at===i&&age>=0&&age<(timing?.total||3000);
   if(it.kind==='banana'){it.bunch.rotation.y=t*.8;it.bunch.position.y=1.35+(live&&k==='banana'?Math.min(1,age/400)*2.4:0)+Math.sin(t*2+i)*.06}
   else if(it.kind==='tribe'){let j=live?Math.abs(Math.sin(age*.012))*1.3:Math.max(0,Math.sin(t*2.1+i))*.25;it.m.g.position.y=.7+j;it.m.arms.forEach((a,s)=>a.rotation.z=(s?-1:1)*(live?2.6:.3+Math.sin(t*3+i)*.2))}
   else if(it.kind==='plant'){let bite=live&&age<1400?Math.abs(Math.sin(age*.009)):.25+.12*Math.sin(t*2+i);it.jaws[0].rotation.x=-bite*.9;it.jaws[1].rotation.x=bite*.9;it.head.rotation.z=Math.sin(t*1.3+i)*.12;it.head.position.y=2+(live&&age<1400?.6:0)}
   else if(it.kind==='toucan'){if(live&&pawns?.[last.id]&&age<2800){let pw=pawns[last.id].position,f=Math.min(1,age/700),a=age*.006;it.g.worldToLocal(tmp.set(pw.x+Math.cos(a)*2.2,pw.y+3+Math.sin(age*.01)*.4,pw.z+Math.sin(a)*2.2));it.bird.position.lerpVectors(it.home,tmp,f);it.bird.rotation.y=-a}else{it.bird.position.copy(it.home);it.bird.rotation.y=Math.sin(t*.7+i)*.6}}
   else if(it.kind==='hive'){it.hive.rotation.z=Math.sin(t*1.4+i)*.08+(live?Math.sin(age*.05)*.2:0);let tgt=live&&last.target&&pawns?.[last.target];it.bees.forEach((b,n)=>{b.visible=!!tgt&&age<(timing?.total||3000);if(!b.visible)return;let f=Math.min(1,age/1500),from=it.hive.getWorldPosition(tmp).clone(),to=tgt.position,a=age*.012+n*2.4,r=.8+(n%4)*.35;b.position.set(mix(from.x,to.x,f)+Math.cos(a)*r,mix(from.y,to.y+1.8,f)+Math.sin(a*1.3)*.6,mix(from.z,to.z,f)+Math.sin(a)*r);b.rotation.y=a})}
   else if(it.kind==='firefly'){it.jar.material.emissiveIntensity=1.4+.6*Math.sin(t*3+i)+(live?2:0)}
   else if(it.kind==='storm'){it.cloud.position.y=3.3+Math.sin(t*1.5+i)*.15;it.bolt.visible=live?Math.sin(age*.03)>0:Math.sin(t*5+i)>.9}
   else if(it.kind==='mushroom'){let s=live&&age<900?1-Math.sin(age/900*Math.PI)*.35:1;it.cap.scale.set(1.3*(2-s),.9*s,1.3*(2-s))}}
  for(let [i,v] of Object.entries(vines)){let live=at===+i&&(k==='vine'||k==='slip')&&age>=0&&age<(timing?.total||3000);v.loop.rotation.z=Math.sin(t*1.4+ +i)*.3+(live?Math.sin(age*.01)*.8:0)}
 }
 return {tick,root};
}

/* ——— Stile dell'interfaccia per la foresta (pannelli verdi e legno) ——— */
export const FOREST_CSS=`
.di-forest .di-world{background:radial-gradient(ellipse at 50% 35%,#e3f4d6,#7fb88a);border-color:#a8d68f}
.di-forest .di-top h1{color:#f4ffd0;text-shadow:0 4px 18px #1d4a26}
.di-forest .di-panel{background:linear-gradient(145deg,#2b4a31,#16281e);border-color:#7fa66d}
.di-forest .di-panel h2{color:#f7ecb0}
.di-forest .di-zone{background:#1f4a2ae6}
.di-forest .di-hot{background:#2f4f8f;border-color:#a9c8ff;animation:none;box-shadow:0 0 18px #7fa8ff88}
.di-forest .di-cinema-kicker{color:#cfff9e}
.di-forest .di-cinema-progress i{background:linear-gradient(90deg,#9dff7a,#ffd86b)}
.di-forest .di-event-toast{background:#1d4a2aee;border-color:#c5ff9a}
.di-bananas{background:#ffd84a22!important;border-color:#ffd84a66!important;letter-spacing:.02em}
.di-bananas s{display:inline-block;width:0}
.di-die.glow{background:linear-gradient(145deg,#f4ffc4,#a8f05a);color:#24420c;box-shadow:4px 5px 0 #5c8f2a,0 0 18px #c8ff6a}
.di-rivals{gap:7px}
#diControl .di-rivals button{padding:7px 9px}
.di-rival{display:flex;align-items:center;gap:9px;width:100%}
.di-rival .avatar{width:38px;height:38px;flex:none}
.di-rival>span{display:flex;flex-direction:column;min-width:0}
.di-rival b{font-size:.95rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.di-rival small{font-size:.72rem;opacity:.85}
`;
export const FOREST_RAIN_CSS=`.di-forest .di-world.di-rain::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#14234acc,#1a2c5240 55%,#14234a30);mix-blend-mode:multiply;pointer-events:none;z-index:1;animation:diRainFlash 7s infinite}@keyframes diRainFlash{0%,93%,100%{opacity:1}94%{opacity:.25}95%{opacity:.9}96%{opacity:.35}}`;
export const FOREST_PANEL_CSS=`.dice-island.di-choosing #diRanks{display:none}.dice-island.di-choosing #diControl{max-height:none}@media(max-width:760px){.dice-island.di-choosing #diControl{max-height:62svh}}`;
