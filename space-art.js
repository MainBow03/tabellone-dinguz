// Star Party — L'Isola dei Dadi, mappa "Stazione Spaziale": percorso, moduli e scenario 3D.
// Solo grafica: le regole stanno in space-rules.js. Stesso stile delle altre mappe (forme morbide, shader di dettaglio).
// Si parte dall'hangar di lancio, si attraversano la serra e il laboratorio, si esce sulla passerella nello spazio
// e si sale a spirale intorno al pilone centrale fino alla sala comandi, dove aspetta la navicella di fuga.
import {foliage,islandWind} from "./island-terrain.js";
import {SPACE_GATES,PORTAL,JETPACK,CELL,AIRLOCK,METEOR,ALIEN,HOLE,BOOST,GRAVITY,SDUEL} from "./space-rules.js";

export const SPACE_FOG='#0a0d24';
export const SPACE_SKY={top:'#02030b',mid:'#0b1033',horizon:'#2d2160',sun:'#ffe2b0'};
const TAU=Math.PI*2,D=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};

/* ——— Il percorso ———
   Tutto è centrato sul pilone (0,0). Moduli a settore di corona circolare:
   hangar 52°–162° (r 100–176, pavimento a quota 0), serra 162°–250° (r 84–174, quota 4),
   laboratorio 250°–362° (r 76–146, quota 10). Poi la passerella esterna sale verso il pilone
   e la rampa a spirale (r 22) porta alla piattaforma della sala comandi (quota 88). */
export const SPINE_R=12,TOP_Y=88,HANGAR={a0:52,a1:162,r0:100,r1:176,y:0},GREEN={a0:162,a1:250,r0:84,r1:174,y:4},LAB={a0:250,a1:362,r0:76,r1:146,y:10};
const pol=(deg,r)=>[Math.cos(deg*D)*r,Math.sin(deg*D)*r];
const SEGS=[
 {a:0,b:24,k:[[62,140],[72,122],[86,120],[98,138],[108,156],[122,156],[132,138],[140,122],[152,124],[162,134]]},
 {a:24,b:48,k:[[162,134],[170,150],[182,160],[196,164],[210,160],[220,148],[222,132],[212,120],[198,116],[188,106],[196,94],[212,92],[228,98],[242,104],[250,104]]},
 {a:48,b:72,k:[[250,104],[258,118],[268,130],[282,132],[294,120],[300,104],[310,92],[324,90],[334,102],[340,118],[350,126],[358,114],[362,98]]},
 {a:72,b:96,k:[[362,98],[368,90],[380,94],[394,90],[404,78],[414,68],[426,66],[438,64],[448,56],[456,46],[462,36],[466,27]]}
].map(s=>({...s,k:s.k.map(q=>pol(...q))}));
for(let s of SEGS){let k=s.k,n=k.length-1;s.spline=t=>{let m=Math.min(n-1,Math.floor(t*n)),u=t*n-m,a=k[Math.max(0,m-1)],b=k[m],c=k[m+1],d=k[Math.min(n,m+2)];return [0,1].map(j=>.5*((2*b[j])+(-a[j]+c[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u*u+(-a[j]+3*b[j]-3*c[j]+d[j])*u*u*u))};
 s.samples=[];let len=0;for(let i=0;i<=900;i++){let p=s.spline(i/900);if(i)len+=Math.hypot(p[0]-s.samples[i-1].x,p[1]-s.samples[i-1].z);s.samples.push({x:p[0],z:p[1],d:len})}s.len=len}
function segPoint(s,i){let d=s.len*(i-s.a)/(s.b-s.a),lo=0,hi=s.samples.length-1;while(hi-lo>1){let m=(hi+lo)>>1;if(s.samples[m].d<d)lo=m;else hi=m}let a=s.samples[lo],b=s.samples[hi],f=(d-a.d)/(b.d-a.d||1);return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f}}
function lerpTable(t,i){let j=1;while(j<t.length-1&&i>t[j][0])j++;let [a,h]=t[j-1],[b,k]=t[j];return h+(k-h)*clamp((i-a)/(b-a),0,1)}
const HY=[[0,.35],[23,.35],[24,1.6],[25,4.35],[47,4.35],[48,7],[49,10.35],[71,10.35],[72,10.6],[74,13.5],[96,46.6]];
const SPIRAL_A0=108*D,SPIRAL_STEP=.48;
const SY=[[97,48.6],[117,82.4],[118,85.6],[119,TOP_Y+.35],[120,TOP_Y+.35]],SR=[[97,22],[117,22],[118,18.5],[119,8.5],[120,0]];
export function spiralAt(i){let a=SPIRAL_A0+(i-97)*SPIRAL_STEP,r=lerpTable(SR,i);return {x:Math.cos(a)*r,z:Math.sin(a)*r,y:lerpTable(SY,i),a,r}}
export function spacePoint(i){
 i=clamp(i,0,120);
 if(i>=97){let s=spiralAt(i);return {x:s.x,y:s.y,z:s.z}}
 if(i>96){let a=spacePoint(96),b=spiralAt(97),t=i-96;return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)}}
 let s=SEGS.find(q=>i>=q.a&&i<=q.b),p=segPoint(s,i);return {x:p.x,y:lerpTable(HY,i),z:p.z};
}
export const SPACE_CENTER={x:0,y:28,z:0};
export const SPACE_INTRO_STOPS=[0,24,48,72,96,120];
const route=Array.from({length:481},(_,i)=>spacePoint(i/4));
function nearest(x,z,list=route){let best=Infinity,index=0;for(let i=0;i<list.length;i++){let p=list[i],d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;index=i}}return {d:Math.sqrt(best),i:index/4,p:list[index]}}
const angOf=(x,z)=>{let a=Math.atan2(z,x)/D;return (a%360+360)%360};
function inSector(m,x,z,pad=0){let r=Math.hypot(x,z),a=angOf(x,z);if(a<m.a0-pad)a+=360;return r>=m.r0-pad&&r<=m.r1+pad&&a>=m.a0-pad&&a<=m.a1+pad}
// Pavimenti dei moduli (per la camera e per gli oggetti); il vuoto dello spazio è molto più in basso.
function floorAt(x,z){let r=Math.hypot(x,z);if(r<15.6)return TOP_Y;if(r<SPINE_R+.4)return 86;for(let m of [HANGAR,GREEN,LAB])if(inSector(m,x,z))return m.y;let n=nearest(x,z,walkway());if(n.i>=72&&n.d<4.2)return n.p.y-.35;return -40}
// Solo passerella: i giri della spirale si sovrappongono in pianta, e il giro di sopra alzava la camera fino alla sala comandi.
let walk=null;function walkway(){return walk??=route.slice(0,97*4)}
export function spaceGround(x,z){return floorAt(x,z)}
// Per camera e occlusione contano anche le pareti basse dei moduli.
function solid(x,z){let h=floorAt(x,z);for(let m of [HANGAR,GREEN,LAB]){let r=Math.hypot(x,z);if(inSector(m,x,z,1.2)&&(r>m.r1-1.2))h=Math.max(h,m.y+3.4)}return h}

/* ——— Lamiere: pannelli con giunture e rivetti (anche nelle istanze) ——— */
function hull(mat,{scale=1,key='h'}={}){
 mat.customProgramCacheKey=()=>'space-hull-'+key+scale;
 mat.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSW;varying vec3 vSN;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n{vec4 sw=vec4(transformed,1.);vec3 sn=objectNormal;\n#ifdef USE_INSTANCING\nsw=instanceMatrix*sw;sn=mat3(instanceMatrix)*sn;\n#endif\nsw=modelMatrix*sw;vSW=sw.xyz;vSN=normalize(mat3(modelMatrix)*sn);}');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSW;varying vec3 vSN;float sH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}').replace('#include <color_fragment>',`#include <color_fragment>
  {vec3 n=normalize(vSN);vec2 uv;float flo=step(.6,abs(n.y));
   if(flo>.5)uv=vSW.xz*.22;else{vec2 t=normalize(vec2(-n.z,n.x)+1e-5);uv=vec2(dot(vSW.xz,t)*.22,vSW.y*.3);}
   uv*=${scale.toFixed(2)};vec2 id=floor(uv),f=fract(uv);
   float m=min(min(f.x,1.-f.x),min(f.y,1.-f.y));float seam=smoothstep(.0,.025,m);
   float tone=.84+.22*sH(id);vec2 c=min(f,1.-f);float rivet=1.-.3*(1.-smoothstep(.018,.035,length(c-vec2(.05))));
   float stripe=step(.93,sH(id+7.))*flo;
   vec3 col=diffuseColor.rgb*mix(.5,tone,seam)*rivet;col=mix(col,vec3(.95,.72,.18)*(.6+.4*step(.5,fract((f.x+f.y)*4.))),stripe*.55);diffuseColor.rgb=col;}`);
 };
 mat.needsUpdate=true;return mat;
}
function canvasTex(T,w,h,draw,repeat){let c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;if(repeat){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat)}return t}

/* ——— Scenario ——— */
export function spaceScenery(T,scene,point,opts={}){
 const mobile=opts.mobile;let seed=90417;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const mats=new Map(),mat=(c,e=0,rough=.6,metal=.25)=>{let k=c+'|'+e+'|'+rough+'|'+metal;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:rough,metalness:metal}));return mats.get(k)};
 const hullMats=new Map(),hmat=(c,s=1)=>{let k=c+'|'+s;if(!hullMats.has(k))hullMats.set(k,hull(new T.MeshStandardMaterial({color:c,roughness:.55,metalness:.35}),{scale:s,key:c.slice(1)}));return hullMats.get(k)};
 const glowMat=(c,k=2.4)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),toneMapped:true});
 const glass=new T.MeshStandardMaterial({color:'#9fd8ff',roughness:.05,metalness:.2,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide});
 const mesh=(g,m,x=0,y=0,z=0,p=scene)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const G={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,20),cyl8:new T.CylinderGeometry(1,1,1,8),cone:new T.ConeGeometry(1,1,16),ball:new T.SphereGeometry(1,16,12),half:new T.SphereGeometry(1,20,10,0,TAU,0,Math.PI/2),rock:new T.DodecahedronGeometry(1,0),leaf:new T.IcosahedronGeometry(1,0),torus:new T.TorusGeometry(1,.12,8,32)};
 const box=(w,h,d,c,x,y,z,p=scene,m)=>{let o=mesh(G.box,m||mat(c),x,y,z,p);o.scale.set(w,h,d);return o};
 const hbox=(w,h,d,c,x,y,z,p=scene,s=1)=>box(w,h,d,c,x,y,z,p,hmat(c,s));
 const cyl=(r,h,c,x,y,z,p=scene,g=G.cyl,m)=>{let o=mesh(g,m||mat(c),x,y,z,p);o.scale.set(r,h,r);return o};
 const ball=(x,y,z,sx,sy,sz,c,p=scene,e=0)=>{let o=mesh(G.ball,mat(c,e),x,y,z,p);o.scale.set(sx,sy,sz);return o};
 const tube=(pts,r,c,p=scene,e=0,seg=24,m)=>{let curve=new T.CatmullRomCurve3(pts.map(q=>q.isVector3?q:new T.Vector3(...q)));return mesh(new T.TubeGeometry(curve,seg,r,8,false),m||mat(c,e),0,0,0,p)};
 const dyn=new Set(),lights=[];
 let occupied=[];function open(x,z,r){let n=nearest(x,z);return n.d>r+5.4&&!occupied.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r+.8)}
 function reserve(x,z,r){occupied.push({x,z,r})}
 function sideAt(i,d,side=1){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;return {x:p.x-dz/l*d*side,z:p.z+dx/l*d*side,y:p.y,angle:Math.atan2(dx,dz)}}
 function spot(m,tries=40,r=3){for(let k=0;k<tries;k++){let a=(m.a0+4+rand()*(m.a1-m.a0-8))*D,rr=m.r0+4+rand()*(m.r1-m.r0-9),x=Math.cos(a)*rr,z=Math.sin(a)*rr;if(open(x,z,r))return [x,z]}return null}
 function blink(o,ph,speed=2){o.userData.blink={ph,speed};dyn.add(o);lights.push(o);return o}

 // ——— Il cielo: stelle, nebulose, il pianeta gigante, la luna e il buco nero ———
 const sky=new T.Group();scene.add(sky);dyn.add(sky);
 {let N=mobile?1400:2600,pos=new Float32Array(N*3),col=new Float32Array(N*3);for(let i=0;i<N;i++){let u=rand()*2-1,a=rand()*TAU,s=Math.sqrt(1-u*u),R=1050;pos.set([Math.cos(a)*s*R,u*R,Math.sin(a)*s*R],i*3);let c=new T.Color().setHSL(.55+rand()*.15,.4,.75+rand()*.25);if(rand()<.1)c.setHSL(.08,.7,.8);col.set([c.r,c.g,c.b],i*3)}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));
  let stars=new T.Points(g,new T.PointsMaterial({size:mobile?1.6:2.1,sizeAttenuation:false,vertexColors:true,fog:false,transparent:true,depthWrite:false}));stars.renderOrder=-900;sky.add(stars)}
 const nebTex=canvasTex(T,128,128,(c,w)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.4,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,w)});
 for(let k=0;k<(mobile?5:9);k++){let sp=new T.Sprite(new T.SpriteMaterial({map:nebTex,color:['#7a3cff','#1fb5c9','#ff4fa8','#3d5bff'][k%4],transparent:true,opacity:.22,depthWrite:false,fog:false,blending:T.AdditiveBlending}));let a=k*1.9+.4,y=-120+((k*97)%260);sp.position.set(Math.cos(a)*950,y,Math.sin(a)*950);let s=380+(k*71)%260;sp.scale.set(s,s*.6,1);sp.renderOrder=-890;sky.add(sp)}
 // Pianeta a bande con anelli e atmosfera.
 const planetTex=canvasTex(T,512,256,(c,w,h)=>{let cols=['#e9c48a','#d79a5d','#f3e0b8','#b8744a','#e8b77c','#7fb2c9','#f0d4a0','#c98552','#efe2c2'];for(let y=0;y<h;y++){let b=Math.floor((y/h)*cols.length*2.3+Math.sin(y*.09)*1.4)%cols.length;c.fillStyle=cols[(b+cols.length)%cols.length];c.fillRect(0,y,w,1)}c.globalAlpha=.25;for(let k=0;k<140;k++){c.fillStyle=k%2?'#fff3da':'#8a5132';c.beginPath();c.ellipse(Math.random()*w,Math.random()*h,8+Math.random()*40,1+Math.random()*3,0,0,TAU);c.fill()}c.globalAlpha=.7;c.fillStyle='#c4573a';c.beginPath();c.ellipse(330,150,26,12,0,0,TAU);c.fill()});
 const planet=new T.Group();planet.position.set(-430,-260,-780);scene.add(planet);dyn.add(planet);
 {let body=mesh(new T.SphereGeometry(330,64,40),new T.MeshStandardMaterial({map:planetTex,roughness:.9,metalness:0,fog:false,emissive:'#3a2414',emissiveIntensity:.25}),0,0,0,planet);body.rotation.z=.18;planet.userData.body=body;
  let atm=mesh(new T.SphereGeometry(346,48,32),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,fog:false,vertexShader:'varying vec3 vN;varying vec3 vV;void main(){vec4 w=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-w.xyz);gl_Position=projectionMatrix*w;}',fragmentShader:'varying vec3 vN;varying vec3 vV;void main(){float d=clamp(dot(vN,vV),0.,1.);float a=smoothstep(0.,.55,d)*(1.-smoothstep(.55,1.,d));gl_FragColor=vec4(vec3(.45,.75,1.)*1.4,a*.85);}'}),0,0,0,planet);
  let ringTex=canvasTex(T,512,8,(c,w,h)=>{for(let x=0;x<w;x++){let a=(.35+.65*Math.abs(Math.sin(x*.07)*Math.cos(x*.021)))*(x<30||x>w-20?.2:1);c.fillStyle='rgba(240,214,170,'+a.toFixed(3)+')';c.fillRect(x,0,1,h)}});
  let rg=new T.RingGeometry(420,640,128,1),uv=rg.attributes.uv,ps=rg.attributes.position;for(let i=0;i<uv.count;i++){let r=Math.hypot(ps.getX(i),ps.getY(i));uv.setXY(i,(r-420)/220,.5)}
  let ring=mesh(rg,new T.MeshBasicMaterial({map:ringTex,transparent:true,side:T.DoubleSide,depthWrite:false,fog:false,opacity:.85}),0,0,0,planet);ring.rotation.set(-Math.PI/2+.32,0,.18)}
 const moon=mesh(new T.SphereGeometry(42,32,20),new T.MeshStandardMaterial({color:'#c9c6d6',roughness:1,fog:false,emissive:'#2a2838',emissiveIntensity:.4}),360,220,-820);dyn.add(moon);
 // Buco nero lontano: disco di accrescimento che gira e anello di luce.
 const hole=new T.Group();hole.position.set(560,140,-640);hole.lookAt(0,40,0);scene.add(hole);dyn.add(hole);
 const diskMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,fog:false,uniforms:{time:{value:0},power:{value:1}},
  vertexShader:'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform float time,power;varying vec2 vP;void main(){float r=length(vP)/150.;float a=atan(vP.y,vP.x);float sw=.5+.5*sin(a*3.+r*26.-time*2.2)*sin(a*5.-r*14.+time*1.3);float inner=smoothstep(.27,.33,r),outer=1.-smoothstep(.62,1.,r);vec3 c=mix(vec3(1.,.95,.8),vec3(1.,.45,.12),smoothstep(.3,.8,r));gl_FragColor=vec4(c*(1.2+sw*1.3)*power,inner*outer*(.45+.55*sw));}'});
 mesh(new T.RingGeometry(40,150,96,4),diskMat,0,0,0,hole).rotation.x=1.15;
 mesh(new T.SphereGeometry(44,32,20),new T.MeshBasicMaterial({color:'#000',fog:false}),0,0,0,hole);
 {let lens=mesh(new T.TorusGeometry(47,2.4,10,80),new T.MeshBasicMaterial({color:'#ffe3b0',transparent:true,opacity:.85,blending:T.AdditiveBlending,fog:false,depthWrite:false}),0,0,0,hole);lens.userData.lens=true}

 // ——— Il pilone centrale e la ruota abitativa ———
 const spine=new T.Group();scene.add(spine);
 cyl(SPINE_R,170,'',0,1,0,spine,new T.CylinderGeometry(1,1,1,40),hmat('#b8c1cc',1.1));
 for(let y=-70;y<=80;y+=12){let ring=mesh(G.torus,mat('#59606b',0,.4,.7),0,y,0,spine);ring.scale.set(SPINE_R+.4,SPINE_R+.4,6);ring.rotation.x=Math.PI/2;for(let k=0;k<8;k++){let a=k*TAU/8+y*.1;blink(box(.5,.5,.3,'#7fe8ff',Math.cos(a)*(SPINE_R+.2),y+2,Math.sin(a)*(SPINE_R+.2),spine,glowMat('#7fe8ff',1.6)),k+y,1.5)}}
 for(let k=0;k<14;k++){let a=k*TAU/14;box(.7,6,.3,'#9fdcff',Math.cos(a)*(SPINE_R+.08),60+(k%3)*6,Math.sin(a)*(SPINE_R+.08),spine,glowMat('#8fd0ff',1.1)).rotation.y=-a+Math.PI/2}
 cyl(SPINE_R+3,6,'',0,-74,0,spine,G.cyl,hmat('#8a93a0'));mesh(G.cone,mat('#59606b',0,.4,.7),0,-82,0,spine).scale.set(SPINE_R+2,10,SPINE_R+2);
 // Ruota abitativa che gira lentamente sotto i moduli.
 const wheel=new T.Group();wheel.position.y=-34;scene.add(wheel);dyn.add(wheel);
 {let t=mesh(new T.TorusGeometry(205,7,16,160),hmat('#c7cfd9',2),0,0,0,wheel);t.rotation.x=Math.PI/2;for(let k=0;k<36;k++){let a=k*TAU/36;let w=box(3,2.2,.4,'#ffe6a6',Math.cos(a)*212.2,0,Math.sin(a)*212.2,wheel,glowMat('#ffd98a',1.2));w.rotation.y=-a+Math.PI/2}
  for(let k=0;k<6;k++){let a=k*TAU/6,s=cyl(1.6,192,'',Math.cos(a)*108,0,Math.sin(a)*108,wheel,G.cyl8,hmat('#9aa3ae'));s.rotation.z=Math.PI/2;s.rotation.y=-a}
  let hub=cyl(18,8,'',0,0,0,wheel,G.cyl,hmat('#8a93a0'))}

 // ——— Moduli a settore: pavimento, bordi, pareti basse con vetrate ———
 function sectorShape(m,r0=m.r0,r1=m.r1){let s=new T.Shape(),n=48;for(let k=0;k<=n;k++){let a=(m.a0+(m.a1-m.a0)*k/n)*D;let x=Math.cos(a)*r1,y=-Math.sin(a)*r1;k?s.lineTo(x,y):s.moveTo(x,y)}for(let k=n;k>=0;k--){let a=(m.a0+(m.a1-m.a0)*k/n)*D;s.lineTo(Math.cos(a)*r0,-Math.sin(a)*r0)}return s}
 function floor(m,c,s=1,depth=3){let g=new T.ExtrudeGeometry(sectorShape(m),{depth,bevelEnabled:false,curveSegments:4});g.rotateX(-Math.PI/2);let o=mesh(g,hmat(c,s),0,m.y-depth,0);o.userData.floor=true;
  // Sotto: travi e piastre scure.
  let under=new T.ExtrudeGeometry(sectorShape(m,m.r0+3,m.r1-3),{depth:5,bevelEnabled:false,curveSegments:4});under.rotateX(-Math.PI/2);mesh(under,hmat('#3d434d',1.4),0,m.y-depth-5,0);return o}
 function edgeLights(m,c){for(let r of [m.r0+.6,m.r1-.8]){let pts=[];for(let k=0;k<=60;k++){let a=(m.a0+(m.a1-m.a0)*k/60)*D;pts.push(new T.Vector3(Math.cos(a)*r,m.y+.06,Math.sin(a)*r))}tube(pts,.16,'',scene,0,90,glowMat(c,1.3))}}
 function outerWall(m,gaps=[],h=3.2){let segs=Math.round((m.a1-m.a0)/3);for(let k=0;k<segs;k++){let a0=m.a0+k*(m.a1-m.a0)/segs,a1=m.a0+(k+1)*(m.a1-m.a0)/segs,am=(a0+a1)/2;if(gaps.some(([x,y])=>am>x&&am<y))continue;let r=m.r1+.6,len=2*r*Math.sin((a1-a0)*D/2)+.1,[x,z]=pol(am,r),g=new T.Group();g.position.set(x,m.y,z);g.rotation.y=-am*D+Math.PI/2;scene.add(g);
   hbox(len,h,1.2,'#aab3bf',0,h/2,0,g);box(len,7,.25,'',0,h+3.5,0,g,glass);box(len,.6,1.4,'#59606b',0,h+7.2,0,g);if(k%2===0)box(.45,7,.5,'#59606b',len/2,h+3.5,0,g);if(k%3===1)blink(box(len*.6,.22,.2,'#7fe8ff',0,h-.4,.65,g,glowMat('#7fe8ff',1.4)),k,.7)}}
 function radialWall(m,ang,gap,h=3.2){let r0=m.r0,r1=m.r1+1;for(let [a,b] of [[r0,gap[0]],[gap[1],r1]]){if(b-a<1)continue;let rm=(a+b)/2,[x,z]=pol(ang,rm),g=new T.Group();g.position.set(x,m.y,z);g.rotation.y=-ang*D;scene.add(g);hbox(b-a,h,1.2,'#aab3bf',0,h/2,0,g);box(b-a,7,.25,'',0,h+3.5,0,g,glass);box(b-a,.6,1.4,'#59606b',0,h+7.2,0,g)}}
 floor(HANGAR,'#7d8796',.9);floor(GREEN,'#b7c2bf',1);floor(LAB,'#c9d1db',1.1);
 edgeLights(HANGAR,'#ffc94a');edgeLights(GREEN,'#7dffb0');edgeLights(LAB,'#7fe8ff');
 outerWall(HANGAR,[[94,122]]);outerWall(GREEN);outerWall(LAB);
 radialWall(HANGAR,HANGAR.a0,[0,0]);radialWall(GREEN,162,[127,141]);radialWall(LAB,250,[97,111]);radialWall(LAB,362,[91,105]);
 // Travi che collegano i moduli al pilone.
 for(let m of [HANGAR,GREEN,LAB])for(let f of [.25,.75]){let a=(m.a0+(m.a1-m.a0)*f)*D,len=m.r0-SPINE_R+2,s=cyl(1.3,len,'',Math.cos(a)*(SPINE_R+len/2-1),m.y-4,Math.sin(a)*(SPINE_R+len/2-1),scene,G.cyl8,hmat('#9aa3ae'));s.rotation.z=Math.PI/2;s.rotation.y=-a}

 // ——— Hangar di lancio ———
 const fields=[];
 {// Scudo di forza davanti al grande portellone aperto sullo spazio.
  let fm=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{time:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time;varying vec2 vUv;void main(){float hex=abs(sin(vUv.x*80.)*sin(vUv.y*14.+time));float edge=smoothstep(.0,.12,vUv.y)*smoothstep(1.,.85,vUv.y);gl_FragColor=vec4(vec3(.35,.8,1.)*(.6+hex*.8),(.1+.12*hex)*edge);}'});
  // CylinderGeometry misura l'angolo da +z verso +x: theta = 90° − angolo polare.
  let field=mesh(new T.CylinderGeometry(HANGAR.r1+.6,HANGAR.r1+.6,12,40,1,true,(90-122)*D,28*D),fm,0,6,0);fields.push(fm);dyn.add(field);
  for(let a of [94,122]){let [x,z]=pol(a,HANGAR.r1+.6);hbox(3,14,3,'#59606b',x,7,z);blink(ball(x,14.6,z,.6,.6,.6,'#ff5a4a',scene,2.5),a,3)}}
 function shuttle(x,y,z,rot,s=1,col='#e9eef5'){let g=new T.Group();g.position.set(x,y,z);g.rotation.y=rot;g.scale.setScalar(s);scene.add(g);
  let body=cyl(1.6,9,'',0,2.6,0,g,G.cyl,hmat(col,2.4));body.rotation.x=Math.PI/2;let nose=mesh(G.cone,mat(col,0,.35,.3),0,2.6,6.4,g);nose.scale.set(1.6,3.8,1.6);nose.rotation.x=Math.PI/2;
  box(2.2,.9,2.6,'#2b3a55',0,3.7,3.6,g,mat('#3a5a8a',.25,.1,.6));let wing=box(9,.35,4.2,col,0,2.1,-1.2,g,hmat(col,2));let fin=box(.35,3,3,col,0,4.4,-3.4,g,hmat(col,2));fin.rotation.x=-.3;
  for(let s2 of [-1,1]){cyl(.7,1.6,'#59606b',s2*.9,2.4,-5,g,G.cyl).rotation.x=Math.PI/2;box(.2,.2,3.4,'#ff6a3a',s2*4.3,2.3,-1.2,g,glowMat('#ff6a3a',1.2))}
  box(1.2,.3,.3,'#2f8bff',0,3.1,-3.4,g,glowMat('#2f8bff',1.4));for(let k of [-1,1])cyl(.15,2,'#59606b',k*2.4,1,1,g,G.cyl8);cyl(.15,2,'#59606b',0,1,4.4,g,G.cyl8);
  let flames=[-1,1].map(s2=>{let f=mesh(G.cone,glowMat('#7fd8ff',2.6),s2*.9,2.4,-6.2,g);f.scale.set(.55,1.8,.55);f.rotation.x=-Math.PI/2;f.visible=false;return f});return {g,flames}}
 {let pads=[[104,150],[126,128]];for(let [a,r] of pads){let [x,z]=pol(a,r);if(!open(x,z,7)){continue}let pad=mesh(new T.RingGeometry(6.4,7,48),glowMat('#ffc94a',1.2),x,.07,z);pad.rotation.x=-Math.PI/2;shuttle(x,0,z,-a*D+Math.PI/2+.4,1.15);reserve(x,z,8)}}
 for(let i=0;i<(mobile?12:22);i++){let q=spot(HANGAR,30,2);if(!q)continue;let [x,z]=q,k=i%4;
  if(k===0){for(let s=0;s<3;s++)hbox(2.2,1.8,2.2,s%2?'#e3a33a':'#5b8fb3',x+(s===2?.4:s*2.3-1),.9+(s===2?1.8:0),z,scene,3).rotation.y=rand()*.3;reserve(x,z,3.6)}
  else if(k===1){cyl(1.2,4.6,'',x,2.3,z,scene,G.cyl,hmat('#dfe5ec',3));for(let y of [1,3.6])cyl(1.24,.4,'#e05a3a',x,y,z);reserve(x,z,1.8)}
  else if(k===2){let g=new T.Group();g.position.set(x,0,z);g.rotation.y=rand()*TAU;scene.add(g);hbox(2.8,1.2,1.8,'#f2c230',0,.9,0,g,3);box(.2,3.2,.2,'#59606b',1.2,2,.6,g);box(.2,3.2,.2,'#59606b',1.2,2,-.6,g);box(.2,.2,1.6,'#59606b',1.6,.6,0,g);for(let s of [-1,1])cyl(.4,.3,'#22262d',-.9,.4,s*.95,g).rotation.x=Math.PI/2;reserve(x,z,2.2)}
  else{cyl(.15,7,'#59606b',x,3.5,z,scene,G.cyl8);blink(ball(x,7.2,z,.45,.45,.45,'#fff3c4',scene,2.2),i,.3);reserve(x,z,1)}}

 // ——— Serra idroponica ———
 const leafMat=foliage(new T.MeshStandardMaterial({color:'#4cae5c',roughness:.8}),{sway:.08});const leafMat2=foliage(new T.MeshStandardMaterial({color:'#7bd36a',roughness:.8}),{sway:.1});
 const growLights=[];
 for(let i=0;i<(mobile?10:16);i++){let q=spot(GREEN,40,4);if(!q)continue;let [x,z]=q,a=Math.atan2(z,x),g=new T.Group();g.position.set(x,GREEN.y,z);g.rotation.y=-a;scene.add(g);
  hbox(7,1.2,2.4,'#f1f4f6',0,.6,0,g,3);box(6.6,.2,2,'#5a3e2b',0,1.25,0,g);
  for(let k=0;k<5;k++){let px=-2.6+k*1.3;if(i%3===0){let o=mesh(G.leaf,k%2?leafMat:leafMat2,px,1.9,0,g);o.scale.set(.6,.8,.6);ball(px+.25,1.8,.3,.16,.16,.16,'#ff4a3a',g,.2)}else if(i%3===1){cyl(.06,1.6,'#3d7a3a',px,2,0,g,G.cyl8);ball(px,2.9,0,.45,.12,.45,'#ffcf3a',g,.15);ball(px,2.92,0,.2,.08,.2,'#5a3e2b',g)}else{let o=mesh(G.cone,leafMat,px,2.2,0,g);o.scale.set(.5,1.8,.5)}}
  for(let s of [-1,1])box(.12,3.4,.12,'#9aa3ae',s*3.2,2.6,0,g);let lamp=box(6.8,.25,.6,'#ff6ad5',0,4.3,0,g,glowMat('#ff7ae0',1.5));growLights.push(lamp);reserve(x,z,4.2)}
 for(let i=0;i<(mobile?8:14);i++){let q=spot(GREEN,40,2.6);if(!q)continue;let [x,z]=q,y=GREEN.y,h=4+rand()*3;cyl(1.4,1.2,'',x,y+.6,z,scene,G.cyl8,hmat('#e8edf1',3));cyl(.25,h,'#6b4a32',x,y+h/2+1,z,scene,G.cyl8);for(let k=0;k<3;k++){let o=mesh(G.leaf,k%2?leafMat:leafMat2,x+Math.cos(k*2.1)*.9,y+h+.6+k*.4,z+Math.sin(k*2.1)*.9);o.scale.setScalar(1.6+rand()*.6)}reserve(x,z,2.8)}
 // Archi della serra con vetrate tra un arco e l'altro.
 for(let a of [172,194,216,238]){let rm=(GREEN.r0+GREEN.r1)/2,R=(GREEN.r1-GREEN.r0)/2,[x,z]=pol(a,rm),rib=mesh(new T.TorusGeometry(R,.45,8,40,Math.PI),mat('#f4f7fa',0,.4,.4),x,GREEN.y,z);rib.rotation.y=-a*D;rib.scale.y=.55}
 {let q=spot(GREEN,60,5);if(q){let [x,z]=q;cyl(3.2,7,'',x,GREEN.y+3.5,z,scene,G.cyl,glass);cyl(3,5.5,'#2fa7ff',x,GREEN.y+2.8,z,scene,G.cyl,mat('#3fb6ff',.4,.15,.1));cyl(3.4,.5,'#9aa3ae',x,GREEN.y+7,z);reserve(x,z,4)}}

 // ——— Laboratorio ———
 const tanks=[],arms=[];
 const reactor=(()=>{let q=spot(LAB,80,7);if(!q)return null;let [x,z]=q,g=new T.Group();g.position.set(x,LAB.y,z);scene.add(g);dyn.add(g);cyl(5,1.2,'',0,.6,0,g,G.cyl,hmat('#59606b',2));let core=ball(0,5.2,0,1.8,1.8,1.8,'#7fe8ff',g,2.6);let rings=[0,1,2].map(k=>{let r=mesh(G.torus,mat('#cfd8e3',.0,.3,.8),0,5.2,0,g);r.scale.set(3.4+k*.9,3.4+k*.9,4);return r});for(let s of [-1,1])box(.5,8,.5,'#59606b',s*4.4,4,0,g);box(9.4,.5,.6,'#59606b',0,8.2,0,g);reserve(x,z,7);return {g,core,rings}})();
 for(let i=0;i<(mobile?5:8);i++){let q=spot(LAB,40,2.2);if(!q)continue;let [x,z]=q,y=LAB.y;cyl(1.6,.8,'',x,y+.4,z,scene,G.cyl,hmat('#59606b',3));cyl(1.4,4.6,'',x,y+3.1,z,scene,G.cyl,glass);let liquid=cyl(1.32,4,'#4dff9e',x,y+2.9,z,scene,G.cyl,new T.MeshStandardMaterial({color:'#2ee08a',emissive:'#1ec878',emissiveIntensity:.8,transparent:true,opacity:.55,depthWrite:false}));let spec=ball(x,y+3,z,.55,.7,.55,i%2?'#ff7ae0':'#c8ff4a',scene,.6);cyl(1.6,.5,'#9aa3ae',x,y+5.6,z);tanks.push({spec,y:y+3,ph:rand()*TAU});dyn.add(spec);reserve(x,z,2.6)}
 for(let i=0;i<(mobile?6:10);i++){let q=spot(LAB,40,2);if(!q)continue;let [x,z]=q,a=Math.atan2(z,x),g=new T.Group();g.position.set(x,LAB.y,z);g.rotation.y=-a+Math.PI/2*(i%2?1:-1);scene.add(g);
  if(i%3===2){cyl(.9,.6,'',0,.3,0,g,G.cyl,hmat('#59606b',3));let j=new T.Group();j.position.y=.6;g.add(j);box(.6,3,.6,'#f2c230',0,1.5,0,j,hmat('#f2c230',3));let j2=new T.Group();j2.position.y=3;j.add(j2);box(.5,2.4,.5,'#f2c230',0,1.2,0,j2,hmat('#f2c230',3));ball(0,2.5,0,.45,.45,.45,'#59606b',j2);arms.push({j,j2,ph:rand()*TAU});dyn.add(g)}
  else{hbox(3.4,1.6,1.6,'#e8edf1',0,.8,0,g,3);let scr=box(2.8,1.6,.12,'#7fe8ff',0,2.4,-.3,g,glowMat(i%2?'#7fe8ff':'#ffd36b',1));scr.rotation.x=-.35;blink(scr,i,.6);box(.3,.6,.3,'#59606b',0,1.9,-.3,g)}reserve(x,z,2.4)}
 const labLight=new T.PointLight('#7fe8ff',3,90,1.6);{let [x,z]=pol(306,112);labLight.position.set(x,LAB.y+14,z)}scene.add(labLight);
 const hangarLight=new T.PointLight('#ffd98a',3,110,1.6);{let [x,z]=pol(108,138);hangarLight.position.set(x,16,z)}scene.add(hangarLight);

 // ——— Passerella nello spazio: pedana, ringhiere, traliccio e pannelli solari ———
 {let pts=[];for(let i=72;i<=96.01;i+=.25)pts.push(point(i));
  for(let k=0;k<pts.length-1;k++){let a=pts[k],b=pts[k+1],dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,len=Math.hypot(dx,dz),o=mesh(G.box,hmat('#9aa3ae',2.2),(a.x+b.x)/2,(a.y+b.y)/2-.62,(a.z+b.z)/2);o.scale.set(6.6,.5,Math.hypot(len,dy)+.08);o.rotation.order='YXZ';o.rotation.y=Math.atan2(dx,dz);o.rotation.x=-Math.atan2(dy,len)}
  for(let s of [-1,1]){let rail=[],beam=[];for(let k=0;k<pts.length;k+=2){let i=72+k*.25,q=sideAt(i,3.2,s),p=pts[k];rail.push(new T.Vector3(q.x,p.y+1.1,q.z));beam.push(new T.Vector3(q.x,p.y-2.4,q.z))}tube(rail,.11,'#cfd8e3',scene,0,120);tube(beam,.32,'',scene,0,120,hmat('#7d8796',3))}
  for(let i=72.5;i<96;i+=1){let p=point(i);for(let s of [-1,1]){let q=sideAt(i,3.2,s);cyl(.08,1.1,'#cfd8e3',q.x,p.y+.55,q.z,scene,G.cyl8);let br=cyl(.14,3.4,'#7d8796',q.x,p.y-1.4,q.z,scene,G.cyl8);br.rotation.x=.6*s}if(Math.round(i)%3===0){let q=sideAt(i,3.3,1);blink(ball(q.x,p.y+1.35,q.z,.2,.2,.2,'#7fe8ff',scene,2.4),i,1.2)}}}
 const solarTex=canvasTex(T,128,64,(c,w,h)=>{c.fillStyle='#0c1f4a';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){c.fillStyle=(x+y)%16?'#1e4fa8':'#1a469a';c.fillRect(x+.5,y+.5,7,7)}c.strokeStyle='#c9d6ff';c.lineWidth=1;c.strokeRect(.5,.5,w-1,h-1)},[1,1]);
 const solarMat=new T.MeshStandardMaterial({map:solarTex,roughness:.25,metalness:.6,emissive:'#0a1a44',emissiveIntensity:.3});
 for(let [i,dir] of [[77,1],[85,1],[91,1]]){let p=point(i),q=sideAt(i,1,dir),ox=q.x-p.x,oz=q.z-p.z,l=Math.hypot(ox,oz)||1;ox/=l;oz/=l;let len=38,arm=cyl(.6,len,'',p.x+ox*(len/2+3),p.y-1.6,p.z+oz*(len/2+3),scene,G.cyl8,hmat('#9aa3ae'));arm.rotation.z=Math.PI/2;arm.rotation.y=-Math.atan2(oz,ox);
  for(let s of [-1,1]){let w=mesh(G.box,solarMat,p.x+ox*(len/2+5),p.y-1.6,p.z+oz*(len/2+5));w.scale.set(30,.25,11);w.rotation.y=-Math.atan2(oz,ox);w.translateZ(s*6.4);w.rotation.x=.25*s}}
 {let p=point(81),q=sideAt(81,12,-1),g=new T.Group();g.position.set(q.x,p.y-1,q.z);scene.add(g);dyn.add(g);cyl(.3,6,'#9aa3ae',0,3,0,g,G.cyl8);let dish=mesh(G.half,mat('#e8edf1',0,.4,.4),0,7,0,g);dish.scale.set(4,-1.3,4);dish.rotation.x=.6;cyl(.08,3,'#59606b',0,8,.9,g,G.cyl8).rotation.x=.6;blink(ball(0,9.2,1.6,.3,.3,.3,'#ff5a4a',g,2.6),3,2.5);g.userData.dish=dish}
 // Astronauta legato a un cavo che fluttua vicino alla passerella.
 const astro=(()=>{let p=point(88),q=sideAt(88,10,1),g=new T.Group();g.position.set(q.x,p.y+3,q.z);scene.add(g);dyn.add(g);ball(0,0,0,.9,1.1,.8,'#f4f6f8',g);ball(0,1.3,0,.7,.7,.7,'#f4f6f8',g);ball(0,1.35,.42,.48,.42,.3,'#ffcf6a',g,.5);box(1.2,1.2,.6,'#cfd8e3',0,.2,-.8,g);for(let s of [-1,1]){let a=cyl(.28,1.4,'#f4f6f8',s*1.1,.3,0,g,G.cyl8);a.rotation.z=s*.9;let l=cyl(.3,1.4,'#f4f6f8',s*.4,-1.3,0,g,G.cyl8);l.rotation.z=s*.2}tube([[0,.2,-1],[-2,-1,-3],[q.x>p.x?-6:6,-3,-1]].map(v=>new T.Vector3(...v)),.06,'#f2c230',g,0,16);return {g,base:g.position.clone()}})();
 // Sciame di detriti attorno alla prova 96.
 const debris=[];{let p=point(96);for(let k=0;k<(mobile?14:24);k++){let a=rand()*TAU,r=8+rand()*14,o=mesh(G.rock,mat(k%3?'#6d6470':'#8a7a6a',0,.95,0),p.x+Math.cos(a)*r,p.y+rand()*10-3,p.z+Math.sin(a)*r);o.scale.setScalar(.4+rand()*1.3);debris.push({o,a,r,y:o.position.y,sp:.05+rand()*.1,c:p});dyn.add(o)}}

 // ——— La sala comandi: rampa a spirale, piattaforma, navicella ———
 const tower=new T.Group();scene.add(tower);dyn.add(tower);
 {let pts=[];for(let i=96.6;i<=118.4;i+=.25)pts.push(spiralAt(Math.max(97,i)));
  for(let k=0;k<pts.length;k++){let s=pts[k],w=7.4,st=mesh(G.box,hmat('#aab3bf',2.4),Math.cos(s.a)*(s.r),s.y-.62,Math.sin(s.a)*(s.r),tower);st.scale.set(w,.5,2.4);st.rotation.y=-s.a;if(k%4===0){let br=mesh(G.box,hmat('#7d8796',2),Math.cos(s.a)*(SPINE_R+(s.r-SPINE_R)/2),s.y-1.6,Math.sin(s.a)*(SPINE_R+(s.r-SPINE_R)/2),tower);br.scale.set(s.r-SPINE_R,.6,.8);br.rotation.y=-s.a}}
  let rail=[],glow=[];for(let s of pts){rail.push(new T.Vector3(Math.cos(s.a)*(s.r+3.5),s.y+1.15,Math.sin(s.a)*(s.r+3.5)));glow.push(new T.Vector3(Math.cos(s.a)*(s.r+3.6),s.y-.36,Math.sin(s.a)*(s.r+3.6)))}tube(rail,.12,'#cfd8e3',tower,0,300);tube(glow,.12,'',tower,0,300,glowMat('#ff7ae0',1.4));
  for(let k=0;k<pts.length;k+=3){let s=pts[k];cyl(.1,1.15,'#cfd8e3',Math.cos(s.a)*(s.r+3.5),s.y+.55,Math.sin(s.a)*(s.r+3.5),tower,G.cyl8)}}
 cyl(15.6,2,'',0,TOP_Y-1,0,tower,G.cyl,hmat('#c9d1db',1.6));cyl(16,.4,'#59606b',0,TOP_Y-2.1,0,tower);
 {let entry=spiralAt(118.4).a;for(let k=0;k<40;k++){let a=k*TAU/40;if(Math.abs(Math.atan2(Math.sin(a-entry),Math.cos(a-entry)))<.42)continue;let o=mesh(G.box,mat('#7d8796',0,.4,.6),Math.cos(a)*15.2,TOP_Y+.7,Math.sin(a)*15.2,tower);o.scale.set(2.5,1.4,.4);o.rotation.y=-a+Math.PI/2;if(k%5===0){let c=new T.Group();c.position.set(Math.cos(a)*12.6,TOP_Y,Math.sin(a)*12.6);c.rotation.y=-a-Math.PI/2;tower.add(c);box(2.6,1.1,1.2,'#e8edf1',0,.55,0,c,hmat('#e8edf1',3));let scr=box(2.2,1.2,.1,'',0,1.6,.4,c,glowMat(k%10?'#7fe8ff':'#ffd36b',1.1));scr.rotation.x=.4;blink(scr,k,.5)}}}
 const holo=new T.Group();holo.position.set(0,TOP_Y+9,0);tower.add(holo);
 {let hm=new T.MeshBasicMaterial({color:'#6fe8ff',wireframe:true,transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false});mesh(new T.SphereGeometry(3,16,10),hm,0,0,0,holo);let ring=mesh(new T.TorusGeometry(4.4,.06,6,60),new T.MeshBasicMaterial({color:'#ffd36b',transparent:true,opacity:.7,blending:T.AdditiveBlending,depthWrite:false}),0,0,0,holo);ring.rotation.x=1.2;mesh(new T.CylinderGeometry(.4,3,8,24,1,true),new T.MeshBasicMaterial({color:'#6fe8ff',transparent:true,opacity:.12,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}),0,-5,0,holo)}
 // La navicella di fuga attraccata a un braccio, pronta a partire.
 const exitA=spiralAt(118.4).a+Math.PI*.95,ship=shuttle(Math.cos(exitA)*25,TOP_Y-1,Math.sin(exitA)*25,-exitA+Math.PI/2,1.5,'#fff3e0');tower.remove(ship.g);scene.add(ship.g);dyn.add(ship.g);
 {let arm=cyl(.9,10,'',Math.cos(exitA)*18,TOP_Y-1.2,Math.sin(exitA)*18,tower,G.cyl8,hmat('#9aa3ae'));arm.rotation.z=Math.PI/2;arm.rotation.y=-exitA}
 const shipHome=ship.g.position.clone();
 // Prove: portellone (24), scanner (48), camera stagna (72), codice di lancio (112).
 const gates={};
 {let p=point(24),a=Math.atan2(p.z,p.x),g=new T.Group();g.position.set(Math.cos(162*D)*134,0,Math.sin(162*D)*134);g.rotation.y=-162*D;scene.add(g);dyn.add(g);
  hbox(16,3,1.6,'#aab3bf',0,10.5,0,g);for(let s of [-1,1])hbox(1.6,12,2,'#59606b',s*7.6,6,0,g);let doors=[-1,1].map(s=>{let d=box(7,9,.6,'#f2c230',s*3.5,4.5,0,g,hmat('#f2c230',3));return {d,s}});blink(ball(0,12.4,1,.5,.5,.5,'#ff5a4a',g,2.4),1,3);gates[24]={g,doors}}
 {let g=new T.Group();g.position.set(Math.cos(250*D)*104,GREEN.y,Math.sin(250*D)*104);g.rotation.y=-250*D;scene.add(g);dyn.add(g);
  for(let s of [-1,1])hbox(1.4,12,1.6,'#e8edf1',s*7,6,0,g,3);hbox(15.4,1.6,1.8,'#e8edf1',0,12.4,0,g,3);let laser=box(13,.12,.12,'',0,1,0,g,glowMat('#ff3a6a',2.2));let beam=box(13,9,.05,'',0,6,0,g,new T.MeshBasicMaterial({color:'#ff3a6a',transparent:true,opacity:.08,blending:T.AdditiveBlending,depthWrite:false}));gates[48]={g,laser,beam}}
 {let g=new T.Group();g.position.set(Math.cos(362*D)*98,LAB.y,Math.sin(362*D)*98);g.rotation.y=-362*D;scene.add(g);dyn.add(g);
  for(let s of [-1,1])hbox(3.4,13,1.8,'#aab3bf',s*6.3,6.5,0,g,2);hbox(16,3.4,1.8,'#aab3bf',0,11.3,0,g,2);let frame=mesh(G.torus,mat('#59606b',0,.4,.7),0,4.6,0,g);frame.scale.set(4.7,4.7,6);let door=cyl(4.4,.5,'',0,4.6,0,g,G.cyl,hmat('#f2c230',3));door.rotation.x=Math.PI/2;blink(ball(0,13.4,1,.5,.5,.5,'#ffd36b',g,2.4),2,2);gates[72]={g,door}}
 {let s=spiralAt(112),g=new T.Group();g.position.set(Math.cos(s.a)*s.r,s.y-.4,Math.sin(s.a)*s.r);g.rotation.y=-s.a;tower.add(g);
  for(let k of [-1,1])box(.6,5.6,.6,'#59606b',k*3.9,2.8,0,g);box(8.4,.6,.6,'#59606b',0,5.6,0,g);let field=box(7.2,5,.06,'',0,2.6,0,g,new T.MeshBasicMaterial({color:'#ff3a6a',transparent:true,opacity:.22,blending:T.AdditiveBlending,depthWrite:false}));let pad=box(1,1.3,.4,'#e8edf1',4.6,1.4,0,g,hmat('#e8edf1',3));blink(box(.7,.5,.1,'',4.6,1.7,.22,g,glowMat('#7fe8ff',1.4)),5,2);gates[112]={g,field}}

 // Istanze delle forme statiche ripetute.
 const keep=new Set([...dyn]),groups=new Map();
 function collect(o){if(!o.isMesh||o.isInstancedMesh||o.material.isShaderMaterial||o.material.transparent||o.geometry.type==='BufferGeometry'||o.geometry.type==='TubeGeometry'||o.geometry.type==='ExtrudeGeometry'||o.userData.blink)return;let k=o.material.uuid+'|'+o.geometry.uuid,a=groups.get(k)||[];a.push(o);groups.set(k,a)}
 function inDyn(o){for(let p=o;p;p=p.parent)if(dyn.has(p))return true;return false}
 for(let o of [...scene.children]){if(keep.has(o)||inDyn(o))continue;if(o.isMesh)collect(o);else if(o.isGroup){o.updateMatrixWorld(true);o.traverse(collect)}}
 for(let a of groups.values()){if(a.length<3)continue;let first=a[0],inst=new T.InstancedMesh(first.geometry,first.material,a.length);a.forEach((o,i)=>{o.updateWorldMatrix(true,false);inst.setMatrixAt(i,o.matrixWorld);o.removeFromParent()});inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst)}
 // Luce viola della gravità invertita.
 const flip=new T.HemisphereLight('#c77dff','#1a1040',0);scene.add(flip);
 let flipPower=0,camPos=new T.Vector3(),launch=0;
 return {groundHeight:solid,center:SPACE_CENTER,gates,setCamera(c){camPos.copy(c.position)},
  update(ts,hot,celebrate,last=null,age=99999,pending=null,stage='move'){let t=ts*.001;islandWind.value=t;
   sky.position.copy(camPos);diskMat.uniforms.time.value=t;diskMat.uniforms.power.value=(last?.fx==='hole'||last?.fx==='holeSafe')&&age<4000?1.8:1;for(let f of fields)f.uniforms.time.value=t;
   planet.userData.body.rotation.y=t*.01;wheel.rotation.y=t*.025;moon.rotation.y=t*.02;
   for(let o of lights){let b=o.userData.blink,k=.55+.45*Math.sin(t*b.speed*2+b.ph);o.visible=b.speed>2.2?Math.sin(t*b.speed+b.ph)>-.2:true;if(o.material.color&&o.userData.base===undefined)o.userData.base=o.material.color.clone();if(o.userData.base)o.material.color.copy(o.userData.base).multiplyScalar(.6+.4*k)}
   for(let g of growLights)g.material.color.setRGB(2.4,.9+.3*Math.sin(t*1.3),2.1);
   tanks.forEach((k,i)=>{k.spec.position.y=k.y+Math.sin(t*.9+k.ph)*.5;k.spec.rotation.y=t*.4+i});
   arms.forEach(a=>{a.j.rotation.z=Math.sin(t*.7+a.ph)*.5;a.j2.rotation.z=-.9+Math.sin(t*1.1+a.ph)*.6;a.j.parent.rotation.y+=.002});
   if(reactor){reactor.rings.forEach((r,k)=>{r.rotation.x=t*(.6+k*.3)+k;r.rotation.y=t*(.4-k*.25)});reactor.core.material.emissiveIntensity=2.2+.6*Math.sin(t*4)}
   astro.g.position.y=astro.base.y+Math.sin(t*.6)*1.2;astro.g.rotation.z=Math.sin(t*.4)*.4;astro.g.rotation.y=t*.15;
   debris.forEach((d,i)=>{let a=d.a+t*d.sp;d.o.position.set(d.c.x+Math.cos(a)*d.r,d.y+Math.sin(t*.5+i)*.8,d.c.z+Math.sin(a)*d.r);d.o.rotation.set(t*.3+i,t*.2,0)});
   holo.rotation.y=t*.5;
   // Prove: le porte si aprono quando qualcuno le supera.
   let passed=at=>(last?.trial&&last.from===at&&last.success||last?.fx==='cellsPaid'&&last.from===at)&&age<6000;
   {let o=passed(24)?Math.min(1,age/700):0;gates[24].doors.forEach(d=>d.d.position.x=d.s*(3.5+o*6.4))}
   {let on=passed(48);gates[48].laser.position.y=1+((t*2)%1)*9;gates[48].laser.material.color.set(on?'#3aff8a':'#ff3a6a').multiplyScalar(2.2);gates[48].beam.material.color.set(on?'#3aff8a':'#ff3a6a')}
   {let o=passed(72)?Math.min(1,age/900):0;gates[72].door.position.y=4.6+o*7.6;gates[72].door.rotation.y=o*3}
   {let on=passed(112);gates[112].field.material.color.set(on?'#3aff8a':'#ff3a6a');gates[112].field.material.opacity=on?Math.max(0,.22-age/8000):.18+.06*Math.sin(t*5)}
   // Gravità invertita: luce viola.
   flipPower+=((hot?1:0)-flipPower)*.04;flip.intensity=flipPower*1.4;
   // Finale: la navicella accende i motori e parte.
   launch+=((celebrate?1:0)-launch)*.01;ship.flames.forEach(f=>{f.visible=celebrate||stage==='move'&&pending?.type==='summit';f.scale.set(.55,1.8+launch*5+Math.sin(t*30)*.3,.55)});
   ship.g.position.set(shipHome.x*(1+launch*.6),shipHome.y+launch*launch*60,shipHome.z*(1+launch*.6));ship.g.rotation.x=-launch*.6;
  }};
}

/* ——— Oggetti accanto alle caselle evento e loro animazioni ——— */
export function spaceProps(T,scene,point,ground){
 const mats=new Map(),mat=(c,e=0,ro=.5,me=.3)=>{let k=c+'|'+e+'|'+ro+'|'+me;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:ro,metalness:me}));return mats.get(k)};
 const G={ball:new T.SphereGeometry(1,14,10),cyl:new T.CylinderGeometry(1,1,1,16),cone:new T.ConeGeometry(1,1,14),box:new T.BoxGeometry(1,1,1),torus:new T.TorusGeometry(1,.14,8,32),rock:new T.DodecahedronGeometry(1,0)};
 const put=(geo,c,x,y,z,sx,sy,sz,p,e=0,m)=>{let o=new T.Mesh(geo,m||mat(c,e));o.position.set(x,y,z);o.scale.set(sx,sy??sx,sz??sx);p.add(o);return o};
 const add=new T.MeshBasicMaterial({color:'#fff',transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 // Fuori dal sentiero: verso il pilone sulla rampa a spirale (la camera sta fuori), sul lato sinistro altrove.
 function side(i,d){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;if(i>=97){let r=Math.hypot(p.x,p.z)||1;return {x:p.x-p.x/r*3.4,z:p.z-p.z/r*3.4,y:p.y,a:Math.atan2(p.x,p.z)+Math.PI}}let s=i>=48&&i<72?-1:1,x=p.x-dz/l*d*s,z=p.z+dx/l*d*s;return {x,z,y:p.y,a:Math.atan2(-dz*s,dx*s)}}
 const root=new T.Group();scene.add(root);const items={};
 function holder(i,d=4.6){let q=side(i,d),g=new T.Group(),gy=ground(q.x,q.z),air=gy<q.y-2;g.position.set(q.x,air?q.y-.35:Math.max(gy,q.y-.35),q.z);g.rotation.y=q.a;root.add(g);put(G.cyl,'#59606b',0,-.12,0,1.5,.25,1.5,g);put(G.torus,'#7fe8ff',0,0,0,1.5,1.5,1,g,1.4).rotation.x=Math.PI/2;return g}
 const portalMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0},boost:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time,boost;varying vec2 vUv;void main(){vec2 c=vUv-.5;float r=length(c)*2.;float a=atan(c.y,c.x);float sw=.5+.5*sin(a*4.+r*12.-time*4.*boost);vec3 col=mix(vec3(.55,.25,1.),vec3(.3,.95,1.),sw);gl_FragColor=vec4(col*(1.3+boost*.4),(1.-smoothstep(.85,1.,r))*(.55+.4*sw));}'});
 for(let i of CELL){let g=holder(i);put(G.cyl,'#59606b',0,.5,0,.5,1,.5,g);let c=new T.Group();c.position.y=2.1;g.add(c);put(G.cyl,'#c8ff4a',0,0,0,.42,1.3,.42,c,1.4);for(let y of [-.7,.7])put(G.cyl,'#cfd8e3',0,y,0,.48,.2,.48,c);put(G.cyl,'#cfd8e3',0,.92,0,.18,.2,.18,c);items[i]={kind:'cell',g,c}}
 for(let i of Object.keys(PORTAL).map(Number)){let g=holder(i,5);let ring=put(G.torus,'#cfd8e3',0,2.4,0,1.9,1.9,1.6,g,0,mat('#cfd8e3',.1,.3,.8));let disc=put(new T.CircleGeometry(1,40),'',0,2.4,0,1.85,1.85,1,g,0,portalMat);for(let s of [-1,1])put(G.box,'#59606b',s*2,1,0,.4,2,.6,g);items[i]={kind:'portal',g,ring,disc}}
 for(let i of JETPACK){let g=holder(i);put(G.box,'#59606b',0,1.3,-.4,1.8,2.6,.3,g);let pack=new T.Group();pack.position.set(0,1.8,0);g.add(pack);put(G.box,'#e8edf1',0,0,0,1.1,1.2,.5,pack);for(let s of [-1,1]){put(G.cyl,'#d0d6de',s*.38,0,.35,.22,1.2,.22,pack);let f=put(G.cone,'',s*.38,-.95,.35,.18,.6,.18,pack,0,add.clone());f.material.color.set('#7fd8ff');f.rotation.x=Math.PI;f.userData.flame=true}items[i]={kind:'jetpack',g,pack,home:pack.position.clone()}}
 for(let i of AIRLOCK){let g=holder(i,5);put(G.box,'#aab3bf',0,1.9,0,3.2,3.8,.6,g);put(G.torus,'#59606b',0,1.9,.32,1.25,1.25,1.6,g);let door=put(G.cyl,'#f2c230',0,1.9,.34,1.15,.18,1.15,g);door.rotation.x=Math.PI/2;let lamp=put(G.ball,'#ff5a4a',0,4.1,.2,.22,.22,.22,g,2.2);items[i]={kind:'airlock',g,door,lamp}}
 for(let i of METEOR){let g=holder(i);put(G.cyl,'#59606b',0,.8,0,.25,1.6,.25,g);put(G.cyl,'#2b2f36',0,1.7,0,.5,.3,.5,g);let beacon=put(G.ball,'#ff9f3a',0,2.1,0,.42,.42,.42,g,1.8);let rock=new T.Group();root.add(rock);put(G.rock,'#7a5a4a',0,0,0,1,1,1,rock,0,mat('#6d5040',.25,.95,0));let trail=put(G.cone,'',0,0,0,.8,5,.8,rock,0,add.clone());trail.material.color.set('#ff8a3a');trail.position.y=3;rock.visible=false;items[i]={kind:'meteor',g,beacon,rock}}
 const alienModel=p=>{let a=new T.Group();p.add(a);put(G.ball,'#6dff8a',0,0,0,.6,.7,.6,a,.35);for(let s of [-1,1]){put(G.ball,'#111',s*.22,.2,.48,.14,.18,.08,a);put(G.cyl,'#6dff8a',s*.25,.75,0,.04,.5,.04,a);put(G.ball,'#ffef6a',s*.25,1.02,0,.1,.1,.1,a,1.5)}return a};
 for(let i of ALIEN){let g=holder(i,4.8);put(G.box,'#8a6a4a',0,.7,0,1.6,1.4,1.6,g,0,mat('#8a6a4a',0,.8,0));put(G.box,'#5a3e2b',0,1.45,0,1.7,.12,1.7,g);let al=alienModel(g);al.position.set(0,1.6,0);items[i]={kind:'alien',g,al,home:al.position.clone()}}
 const holeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{time:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time;varying vec2 vUv;void main(){vec2 c=vUv-.5;float r=length(c)*2.;float a=atan(c.y,c.x);float sw=.5+.5*sin(a*3.+r*14.-time*5.);float band=smoothstep(.35,.45,r)*(1.-smoothstep(.8,1.,r));gl_FragColor=vec4(mix(vec3(1.,.55,.2),vec3(.6,.4,1.),r)*(1.+sw),band*(.4+.6*sw));}'});
 for(let i of HOLE){let g=holder(i,5);let core=new T.Group();core.position.y=2.6;g.add(core);put(G.ball,'',0,0,0,.8,.8,.8,core,0,new T.MeshBasicMaterial({color:'#000'}));let disk=put(new T.CircleGeometry(1,48),'',0,0,0,2.4,2.4,1,core,0,holeMat);disk.rotation.x=-1.2;for(let s of [-1,1])put(G.box,'#59606b',s*1.6,1.2,0,.3,2.4,.3,g);items[i]={kind:'hole',g,core,disk}}
 for(let i of BOOST){let g=holder(i);let rk=new T.Group();rk.position.y=1.1;g.add(rk);put(G.cyl,'#e8edf1',0,1,0,.42,2,.42,rk);put(G.cone,'#ff4a3a',0,2.4,0,.42,.8,.42,rk);for(let k=0;k<3;k++){let a=k*TAU/3,f=put(G.box,'#ff4a3a',Math.cos(a)*.5,.2,Math.sin(a)*.5,.08,.6,.4,rk);f.rotation.y=-a}let fl=put(G.cone,'',0,-.3,0,.3,.8,.3,rk,0,add.clone());fl.material.color.set('#ffb347');fl.rotation.x=Math.PI;items[i]={kind:'boost',g,rk,fl}}
 for(let i of GRAVITY){let g=holder(i,5);put(G.cyl,'#59606b',0,.5,0,.8,1,.8,g);let core=new T.Group();core.position.y=2.8;g.add(core);put(G.ball,'#ff7ae0',0,0,0,.6,.6,.6,core,1.6);let rings=[0,1].map(k=>{let r=put(G.torus,'#cfd8e3',0,0,0,1.3+k*.4,1.3+k*.4,1,core,0,mat('#cfd8e3',.1,.3,.8));return r});items[i]={kind:'gravity',g,core,rings}}
 for(let i of SDUEL){let g=holder(i,5);put(G.cyl,'#59606b',0,.4,0,.6,.8,.6,g);for(let s of [-1,1]){let sw=put(G.cyl,'',0,2.2,0,.09,2.8,.09,g,0,new T.MeshBasicMaterial({color:new T.Color(s<0?'#ff4a6a':'#4ab0ff').multiplyScalar(2.2)}));sw.rotation.z=s*.6}items[i]={kind:'duel',g}}
 const tmp=new T.Vector3(),tmp2=new T.Vector3();
 function tick(ts,last,age,pawns,timing){let t=ts*.001,k=last?.fx,at=last?.tile;portalMat.uniforms.time.value=t;holeMat.uniforms.time.value=t;
  let total=timing?.total||3000;portalMat.uniforms.boost.value=k==='portal'&&age<total?2.5:1;
  for(let [i,it] of Object.entries(items)){i=+i;let live=at===i&&age>=0&&age<total;
   if(it.kind==='cell'){it.c.rotation.y=t*1.4;it.c.position.y=2.1+(live&&k==='cell'?Math.min(1,age/400)*2.4:0)+Math.sin(t*2+i)*.12}
   else if(it.kind==='portal'){it.ring.rotation.z=t*(live&&k==='portal'?4:.6);it.disc.scale.setScalar(1.85*(live&&k==='portal'?1+.15*Math.sin(age*.02):1))}
   else if(it.kind==='jetpack'){if(live&&k==='jetpack'&&pawns?.[last.id]&&age<total){let pw=pawns[last.id].position;it.g.worldToLocal(tmp.set(pw.x,pw.y+1.6,pw.z));it.pack.position.lerpVectors(it.home,tmp,Math.min(1,age/500))}else it.pack.position.copy(it.home);it.pack.children.forEach(o=>{if(o.userData.flame){o.visible=live&&k==='jetpack';o.scale.y=.6+Math.sin(t*40)*.2}})}
   else if(it.kind==='airlock'){let o=live&&(k==='airlock'||k==='airlockSteal')?Math.min(1,age/600):0;it.door.position.y=1.9+o*1.6;it.lamp.material.color.set(o?'#3aff8a':'#ff5a4a')}
   else if(it.kind==='meteor'){it.beacon.material.emissiveIntensity=live&&(k==='meteor'||k==='meteorBlocked')?2.5+Math.sin(age*.03)*1.5:1+.6*Math.sin(t*4+i);let tgt=live&&(k==='meteor'||k==='meteorBlocked')&&pawns?.[last.target];if(tgt&&age<1600){let f=Math.min(1,age/1300),to=tgt.position;tmp.set(to.x+30,to.y+60,to.z-20);it.rock.position.lerpVectors(tmp,tmp2.set(to.x,to.y+(k==='meteorBlocked'?3:.5),to.z),f*f);it.rock.visible=true;it.rock.lookAt(tmp);it.rock.rotateX(Math.PI/2);it.rock.scale.setScalar(1.2)}else it.rock.visible=false}
   else if(it.kind==='alien'){let tgt=live&&k==='alien'&&pawns?.[last.target];if(tgt){let f=Math.min(1,age/1200),to=tgt.position;it.g.worldToLocal(tmp.set(to.x,to.y+2.4,to.z));it.al.position.lerpVectors(it.home,tmp,f);it.al.position.y+=Math.sin(f*Math.PI)*4}else{it.al.position.set(it.home.x,it.home.y+Math.max(0,Math.sin(t*2.2+i))*.5,it.home.z)}it.al.rotation.y=Math.sin(t+i)*.6}
   else if(it.kind==='hole'){let on=live&&(k==='hole'||k==='holeSafe');it.core.scale.setScalar(on?1+Math.min(1,age/600)*.9:1);it.disk.rotation.z=t*(on?3:1)}
   else if(it.kind==='boost'){it.fl.scale.set(.3,(live&&k==='boost'?2.2:.8)+Math.sin(t*30)*.15,.3);it.rk.position.y=1.1+(live&&k==='boost'?Math.min(1,age/500)*1.5:0)}
   else if(it.kind==='gravity'){let on=live&&k==='gravity';it.rings.forEach((r,n)=>{r.rotation.x=t*(on?4:1)*(n?1:-1);r.rotation.y=t*(on?3:.6)});it.core.rotation.z=on?Math.min(1,age/900)*Math.PI:0}
  }
 }
 return {tick,root};
}

/* ——— Stile dell'interfaccia per la stazione (pannelli blu notte e ciano) ——— */
export const SPACE_CSS=`
.di-space .di-world{background:radial-gradient(ellipse at 50% 35%,#1b2a5a,#05060f);border-color:#6fd8ff}
.di-space .di-top h1{color:#dff6ff;text-shadow:0 4px 18px #0a3a6a}
.di-space .di-panel{background:linear-gradient(145deg,#132a4a,#0a1226);border-color:#3f8fbf}
.di-space .di-panel h2{color:#9fe8ff}
.di-space .di-zone{background:#0d1d3ae6}
.di-space .di-hot{background:#3a1a5c;border-color:#ff9cf0;animation:none;box-shadow:0 0 18px #c77dff88}
.di-space .di-cinema-kicker{color:#9fe8ff}
.di-space .di-cinema-progress i{background:linear-gradient(90deg,#6fd8ff,#ff7ae0)}
.di-space .di-event-toast{background:#0d1d3aee;border-color:#9fe8ff}
.di-cells{background:#c8ff4a22!important;border-color:#c8ff4a66!important;letter-spacing:.02em}
.di-space .di-world.di-rain::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,transparent 35%,#6a1fa8b0);pointer-events:none;z-index:1}
/* Gravità invertita: i personaggi camminano a testa in giù (rotate si somma all'animazione delle pedine). */
.di-space .di-world .di-pawn img,.di-space .di-world .di-pawn-fallback{transition:rotate .6s cubic-bezier(.3,1.4,.5,1)}
.di-space .di-world.di-rain .di-pawn img,.di-space .di-world.di-rain .di-pawn-fallback{rotate:180deg}
`;
