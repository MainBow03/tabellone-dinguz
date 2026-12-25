// Star Party — Cameretta Gigante: siamo minuscoli sul pavimento di una cameretta per bambini.
// Parquet e tappeto arcobaleno, il letto con la strada che passa sotto (polvere, calzino perso e il mostriciattolo),
// il Castello di Cubi, la pista arancione con il giro della morte, il trenino di legno, l'orsacchiotto gigante,
// la finestra con i raggi di sole e la polvere che luccica, e giocattoli sparsi ovunque.
import {ribbonGeo,worldVaryings} from './city-xl-3d.js?v=7';

const sstep=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const TOY=['#ff4f6d','#ffb02e','#ffd84a','#3fcf8e','#3ea8f5','#9b6cf0','#ff7ab8','#ffffff'];

export const KIDS_LOOK={hemi:['#fff3e2','#9c7656',1.2],sun:['#fff0d4',3.2],sunDir:[-.25,.8,-.55],fill:['#ffd9b4',.6,[150,70,170]],fog:'#f2dcc4',clear:'#f2dcc4',exposure:1.02,
 post:{strength:.32,vignette:.24,sat:1.1,warm:.05},sky:'room',noFar:true,wall:'#e9dccb',road:'mat',roadColor:'#5b606c',curb:'#f3efe6',far:['#c99a6b','#c99a6b','#f2dcc4'],tileGlow:.12,
 fogK:[3,90,10,800],overviewTop:13,zone:{stone:'#f7c3d3',floor:'#fff6dc',sign:['#ff6f91','#c2416b']}};

export function kidsGround(o,x,z,h,d,tmp){
 const L=o.L,B=L.BED;let k=1;
 // ombra morbida sotto il letto e negli angoli della stanza
 let under=sstep(B.x0-6,B.x0+4,x)*(1-sstep(B.x1-4,B.x1+6,x))*(1-sstep(B.z1-4,B.z1+7,z));k*=1-.5*under;
 let wall=Math.min(x-L.ROOM.x0,L.ROOM.x1-x,z-L.ROOM.z0);k*=.78+.22*sstep(0,14,wall);
 tmp.setRGB(k,k,k*.98);
}

/** Pavimento: parquet a listoni e tappeto rotondo arcobaleno con la frangia (tutto nello shader). */
function floorMaterial(o,vc){
 const {T,L}=o,R=L.RUG;let m=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:vc,roughness:.6});
 m.onBeforeCompile=sh=>{worldVaryings(sh);sh.uniforms.uRug={value:new T.Vector4(R.x,R.z,R.rx,R.rz)};
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec4 uRug;').replace('#include <color_fragment>',`#include <color_fragment>
  float kRug=length((vCW.xz-uRug.xy)/uRug.zw);
  {vec2 p=vCW.xz;float pw=5.5;float row=floor(p.y/pw);float off=cHash(vec2(row,3.))*37.;float pl=34.;vec2 id=vec2(floor((p.x+off)/pl),row);vec2 f=vec2(fract((p.x+off)/pl),fract(p.y/pw));
   float seam=smoothstep(0.,.035,f.y)*smoothstep(1.,.965,f.y)*smoothstep(0.,.005,f.x)*smoothstep(1.,.995,f.x);
   float tone=.84+.28*cHash(id);
   float gr=cNoise(vec2(p.x*.07+id.y*7.,p.y*1.9))*.6+cNoise(vec2(p.x*.45,p.y*6.))*.4;
   float ring=.5+.5*sin((p.y-row*pw)*2.2+gr*8.+cHash(id+2.)*6.+p.x*.05);
   vec3 wood=mix(vec3(.6,.37,.2),vec3(.88,.62,.38),.35*tone+.35*ring+.3*gr)*tone;
   wood=mix(wood*.42,wood,seam);vec3 c=wood;
   if(kRug<1.03){float k=clamp(kRug,0.,.9999)*6.;int i=int(floor(k));vec3 cols[6];
    cols[0]=vec3(.66,.55,.96);cols[1]=vec3(.36,.7,.96);cols[2]=vec3(.48,.82,.47);cols[3]=vec3(1.,.83,.38);cols[4]=vec3(1.,.63,.3);cols[5]=vec3(1.,.44,.58);
    vec3 rc=cols[i];float fr=fract(k);float stitch=smoothstep(0.,.05,fr)*smoothstep(1.,.95,fr);
    float a=atan(p.y-uRug.y,p.x-uRug.x);
    float fib=.84+.16*cNoise(p*5.)+.07*cHash(floor(p*12.));float yarn=.9+.1*sin(kRug*260.+a*3.);
    rc*=fib*yarn;rc=mix(rc*.7,rc,stitch);
    float fringe=smoothstep(.982,1.,kRug);rc=mix(rc,vec3(.98,.95,.88)*(.82+.18*cHash(vec2(floor(a*190.),1.))),fringe);
    c=mix(c,rc,1.-smoothstep(1.008,1.025,kRug));}
   diffuseColor.rgb*=c;}`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=kRug<1.01?.97:.48;')};
 m.customProgramCacheKey=()=>'kr-floor'+(vc?1:0);return m;
}

/** Unisce le parti ferme di un gruppo per materiale (meno chiamate di disegno). Le parti con userData.keep restano separate. */
function flatten(T,root){
 root.updateMatrixWorld(true);const inv=new T.Matrix4().copy(root.matrixWorld).invert(),by=new Map(),rm=[],mm=new T.Matrix4();
 root.traverse(m=>{if(!m.isMesh||m===root||m.material.map)return;for(let p=m;p&&p!==root;p=p.parent)if(p.userData.keep)return;
  let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(mm.multiplyMatrices(inv,m.matrixWorld));
  let e=by.get(m.material.uuid);if(!e)by.set(m.material.uuid,e={mat:m.material,gs:[],cast:false});e.gs.push(g);e.cast=e.cast||m.castShadow;rm.push(m)});
 rm.forEach(m=>m.parent.remove(m));
 for(const {mat,gs,cast} of by.values()){let keys=['position','normal'].concat(mat.vertexColors?['color']:[]),n=gs.reduce((a,g)=>a+g.attributes.position.count,0),out=new T.BufferGeometry();
  for(const k of keys){let arr=new Float32Array(n*3),o=0;for(const g of gs){let a=g.attributes[k],c=g.attributes.position.count;for(let i=0;i<c;i++){arr[o++]=a?a.getX(i):k==='color'?1:0;arr[o++]=a?a.getY(i):1;arr[o++]=a?a.getZ(i):k==='color'?1:0}}out.setAttribute(k,new T.BufferAttribute(arr,3))}
  out.computeBoundingSphere();let me=new T.Mesh(out,mat);me.castShadow=cast;me.receiveShadow=true;root.add(me)}
 return root;
}

function canvasTex(T,w,h,draw,repeat){let cv=document.createElement('canvas');cv.width=w;cv.height=h;draw(cv.getContext('2d'),w,h);let t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;if(repeat){t.wrapS=t.wrapT=T.RepeatWrapping}return t}
const star5=(g,x,y,r,r2=r*.45)=>{g.beginPath();for(let k=0;k<10;k++){let a=-Math.PI/2+k*Math.PI/5,q=k%2?r2:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath()};

export function buildKidsroom(o,map){
 const {T,scene,field:F,L,batch:B,rand:R,mobile}=o;
 const gx0=-40,gz0=-52,GW=260,GH=196,occ=new Uint8Array(GW*GH);
 const cell=(x,z)=>{let i=Math.floor(x-gx0),j=Math.floor(z-gz0);return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i};
 const mark=(x,z,r)=>{for(let j=Math.floor(z-r);j<=z+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++)if(Math.hypot(i+.5-x,j+.5-z)<=r){let k=cell(i+.5,j+.5);if(k>=0)occ[k]=1}};
 const markRect=(x0,z0,x1,z1)=>{for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){let k=cell(x,z);if(k>=0)occ[k]=1}};
 const free=(x,z)=>{let k=cell(x,z);return k>=0&&!occ[k]&&x>L.ROOM.x0+3&&x<L.ROOM.x1-3&&z>L.ROOM.z0+3&&z<L.ROOM.z1-3};
 for(let z=gz0;z<gz0+GH;z++)for(let x=gx0;x<gx0+GW;x++){let cx=x+.5,cz=z+.5;if(F.distAt(cx,cz)<4.8)occ[cell(cx,cz)]=1}
 mark(L.START_ZONE.x,L.START_ZONE.z,L.START_ZONE.r+3);
 const kr=o.kr={mark,free,markRect};o.decor=new T.Group();scene.add(o.decor);
 // pavimento: parquet + tappeto; un piano grande copre i bordi del terreno
 if(o.terrain){o.terrain.material.dispose();o.terrain.material=floorMaterial(o,true)}
 {let g=new T.PlaneGeometry(900,900);g.rotateX(-Math.PI/2);let m=new T.Mesh(g,floorMaterial(o,false));m.position.set(90,-.05,45);m.receiveShadow=true;scene.add(m)}

 room(o);
 windowAndSun(o);
 bed(o);
 castle(o);
 raceTrack(o);
 woodTrain(o);
 bigTeddy(o,L.TEDDY.x,L.TEDDY.z,Math.PI/2+.25,1.55);markRect(L.TEDDY.x-14,L.TEDDY.z-14,L.TEDDY.x+14,L.TEDDY.z+14);
 bookshelf(o);
 toyChest(o);
 drawingCorner(o);
 // accanto alle caselle: negozi di cartone, salvadanai, macchinine a carica, orsetti e mattoncini
 const near=(i,rad,need,fn)=>{let [x,z]=L.TILE_POS[i],best=null;for(let a=0;a<16;a++){let an=a/16*Math.PI*2+i,px=x+Math.cos(an)*rad,pz=z+Math.sin(an)*rad,s=F.distAt(px,pz);if(s>need&&free(px,pz)&&(!best||s>best.s))best={x:px,z:pz,s}}if(best){fn(best.x,best.z,Math.atan2(x-best.x,z-best.z));return best}};
 map.tiles.forEach((t,i)=>{
  if(t==='shop')near(i,8,5.6,(x,z,r)=>{cardboardShop(o,x,z,r);mark(x,z,4.6)});
  else if(t==='bank')near(i,6.6,5,(x,z,r)=>{piggyBank(o,x,z,r,1);mark(x,z,3.4)});
  else if(t==='toyCar')near(i,6,4.8,(x,z,r)=>{toyCar(o,x,z,r+Math.PI/2,.9,TOY[i%6],true);mark(x,z,2.6)});
  else if(t==='teddy')near(i,6,4.8,(x,z,r)=>{bigTeddy(o,x,z,r,.3);mark(x,z,2.8)});
  else if(t==='brick')near(i,5.8,4.6,(x,z,r)=>{for(let k=0;k<4;k++)brick(o,x+Math.cos(k*2.1)*1.4,z+Math.sin(k*2.1)*1.4,k===3?1.3:0,r+k,TOY[(i+k)%6],k%2?'4':'8');mark(x,z,2.8)});
 });
 scatterToys(o);
 dustMotes(o);
 flatten(T,o.decor);
}

// ---------- pareti con carta da parati, boiserie, porta, finestra ----------
function room(o){
 const {T,scene,L,batch:B}=o,Rm=L.ROOM,W=Rm.x1-Rm.x0,D=Rm.z1-Rm.z0,H=Rm.h;
 const paper=canvasTex(T,512,512,(g,w,h)=>{g.fillStyle='#bfe2f6';g.fillRect(0,0,w,h);
  for(let k=0;k<6;k++){let x=(k*173)%512,y=(k*97+40)%512;g.fillStyle='rgba(255,255,255,.85)';for(const [dx,dy,r] of [[0,0,34],[30,-12,28],[58,4,26],[-28,6,24]]){for(const ox of [-512,0,512])for(const oy of [-512,0,512]){g.beginPath();g.arc(x+dx+ox,y+dy+oy,r,0,Math.PI*2);g.fill()}}}
  for(let k=0;k<18;k++){let x=(k*211+60)%512,y=(k*137+200)%512;g.fillStyle=k%3?'#ffe27a':'#ffb3c8';star5(g,x,y,k%2?11:16);g.fill()}
  for(let k=0;k<40;k++){g.fillStyle='rgba(255,255,255,.6)';g.beginPath();g.arc((k*89)%512,(k*233)%512,3,0,Math.PI*2);g.fill()}},true);
 const panel=canvasTex(T,256,256,(g,w,h)=>{g.fillStyle='#fbf6ee';g.fillRect(0,0,w,h);g.strokeStyle='#e3d8c8';g.lineWidth=10;g.strokeRect(28,26,200,204);g.strokeStyle='#ffffff';g.lineWidth=4;g.strokeRect(36,34,184,188)},true);
 const wm=new T.MeshStandardMaterial({map:paper,roughness:.92}),pm=new T.MeshStandardMaterial({map:panel,roughness:.7});o.occlude(wm);o.occlude(pm);
 const wainH=34;
 const wall=(len,cx,cz,ry,south)=>{
  let g=new T.PlaneGeometry(len,H-wainH);let uv=g.attributes.uv;for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*len/46,uv.getY(k)*(H-wainH)/46);
  let m=new T.Mesh(g,wm);m.position.set(cx,wainH+(H-wainH)/2,cz);m.rotation.y=ry;m.receiveShadow=true;scene.add(m);
  let g2=new T.PlaneGeometry(len,wainH);uv=g2.attributes.uv;for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*len/24,uv.getY(k));
  let m2=new T.Mesh(g2,pm);m2.position.set(cx,wainH/2,cz);m2.rotation.y=ry;m2.receiveShadow=true;scene.add(m2);
  if(south)return;
  // battiscopa e cornice della boiserie
  let nx=Math.sin(ry),nz=Math.cos(ry);
  B.add('box','#ffffff',[cx+nx*.6,2,cz+nz*.6],[ry%Math.PI?1.2:len,4,ry%Math.PI?len:1.2],0,{rough:.5,noShadow:true});
  B.add('box','#fffaf2',[cx+nx*.5,wainH,cz+nz*.5],[ry%Math.PI?1:len,1.4,ry%Math.PI?len:1],0,{rough:.5,noShadow:true});
 };
 wall(W,(Rm.x0+Rm.x1)/2,Rm.z0,0);
 wall(D,Rm.x0,(Rm.z0+Rm.z1)/2,Math.PI/2);
 wall(D,Rm.x1,(Rm.z0+Rm.z1)/2,-Math.PI/2);
 wall(W,(Rm.x0+Rm.x1)/2,Rm.z1,Math.PI,true);
 // porta sulla parete ovest
 {let x=Rm.x0+.4,z0=62,z1=104,h=108;
  let door=canvasTex(T,256,512,(g,w,h2)=>{g.fillStyle='#fffaf3';g.fillRect(0,0,w,h2);g.strokeStyle='#e6dccd';g.lineWidth=10;for(const [y,hh] of [[40,190],[270,200]])g.strokeRect(36,y,184,hh);
   g.fillStyle='#ff8fb1';g.beginPath();g.roundRect(70,110,116,50,20);g.fill();g.fillStyle='#fff';g.font='900 30px system-ui';g.textAlign='center';g.fillText('LEO',128,145)});
  let m=new T.Mesh(new T.PlaneGeometry(z1-z0,h),new T.MeshStandardMaterial({map:door,roughness:.6}));m.position.set(x+.25,h/2,(z0+z1)/2);m.rotation.y=Math.PI/2;scene.add(m);
  B.add('box','#ffffff',[x+.5,h+1.5,(z0+z1)/2],[1.4,3,z1-z0+6],0,{rough:.5,noShadow:true});for(const z of [z0-1.5,z1+1.5])B.add('box','#ffffff',[x+.5,h/2,z],[1.4,h,3],0,{rough:.5,noShadow:true});
  B.add('cyl','#e7c25a',[x+1.6,52,z1-5],[.9,2.2,.9],0,{metal:.8,rough:.3,rz:Math.PI/2});B.add('box','#e7c25a',[x+2.6,52,z1-7],[.8,.8,5],0,{metal:.8,rough:.3});
  // interruttore e metro dell'altezza con la giraffa
  B.add('box','#fbfbf8',[x+.4,62,z0-9],[.6,5,3.4],0,{rough:.4,noShadow:true});B.add('box','#ecebe6',[x+.8,62,z0-9],[.5,2.2,1.4],0,{rough:.4,noShadow:true});
  let ruler=canvasTex(T,128,512,(g,w,h2)=>{g.fillStyle='#ffd34d';g.fillRect(0,0,w,h2);g.fillStyle='#e39a2c';for(let k=0;k<14;k++){g.beginPath();g.ellipse(30+(k*37)%70,30+k*36,12,9,0,0,Math.PI*2);g.fill()}g.fillStyle='#5a3b12';for(let k=0;k<26;k++){g.fillRect(0,h2-k*19.6,k%5?24:46,3)}g.font='900 20px system-ui';for(let k=1;k<6;k++)g.fillText(String(k*20),52,h2-k*98+7)});
  let rm=new T.Mesh(new T.PlaneGeometry(9,72),new T.MeshStandardMaterial({map:ruler,roughness:.7}));rm.position.set(x+.3,40,z0-22);rm.rotation.y=Math.PI/2;scene.add(rm)}
 // disegni attaccati alla parete ovest con il nastro
 [[-12,64,'sun'],[10,74,'house'],[28,60,'cat']].forEach(([z,y,kind],k)=>{let t=kidDrawing(T,kind,256,200);let m=new T.Mesh(new T.PlaneGeometry(20,15.6),new T.MeshStandardMaterial({map:t,roughness:.9}));m.position.set(Rm.x0+.35,y,z);m.rotation.set(0,Math.PI/2,(k-1)*.06);scene.add(m);
  for(const s of [-1,1])B.add('box','#fff4c9',[Rm.x0+.45,y+7.4,z+s*8],[.1,1.6,4],0,{noShadow:true,rx:s*.5})});
 // poster dei pianeti e presa elettrica sulla parete est
 {let t=canvasTex(T,512,384,(g,w,h)=>{let gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#1b2350');gr.addColorStop(1,'#2e1d4f');g.fillStyle=gr;g.fillRect(0,0,w,h);for(let k=0;k<90;k++){g.fillStyle='rgba(255,255,255,'+(.3+(k%5)*.14)+')';g.fillRect((k*137)%w,(k*71)%h,2,2)}
   g.fillStyle='#ffcf4a';g.beginPath();g.arc(-30,h/2,110,0,Math.PI*2);g.fill();[[120,14,'#b9b2a6'],[170,20,'#f0b46c'],[230,22,'#4f9de8'],[290,17,'#e2593d'],[370,40,'#e8b27a'],[455,32,'#f1d39a']].forEach(([x,r,c],i)=>{g.fillStyle=c;g.beginPath();g.arc(x,h/2+(i%2?-20:20),r,0,Math.PI*2);g.fill();if(i===5){g.strokeStyle='#d9c29a';g.lineWidth=6;g.beginPath();g.ellipse(x,h/2-20,r*1.7,r*.45,-.3,0,Math.PI*2);g.stroke()}});
   g.fillStyle='#fff';g.font='900 40px system-ui';g.textAlign='center';g.fillText('I PIANETI',w/2,52)});
  let m=new T.Mesh(new T.PlaneGeometry(52,39),new T.MeshStandardMaterial({map:t,roughness:.5}));m.position.set(Rm.x1-.35,74,40);m.rotation.y=-Math.PI/2;scene.add(m);
  B.add('box','#ffffff',[Rm.x1-.5,74,40],[.4,41,54],0,{rough:.4,noShadow:true});
  B.add('box','#fbfbf8',[Rm.x1-.5,13,118],[.6,7,4.4],0,{rough:.35,noShadow:true});for(const dy of [-1.4,1.4])for(const dz of [-.6,.6])B.add('box','#2b2b2b',[Rm.x1-.85,13+dy,118+dz],[.2,.9,.32],0,{noShadow:true})}
 // festone di bandierine sopra il letto
 {let bg=o.decor;let pts=[];for(let k=0;k<=26;k++){let t=k/26,x=L.BED.x0+6+t*(L.BED.x1-L.BED.x0-12),y=56-9*Math.sin(t*Math.PI);pts.push([x,y]);if(k<26){let c=TOY[k%6],sh=new T.Shape();sh.moveTo(-1.8,0);sh.lineTo(1.8,0);sh.lineTo(0,-3.6);sh.closePath();let m=new T.Mesh(new T.ShapeGeometry(sh),o.mat(c,{side:1,rough:.8}));m.position.set(x+(L.BED.x1-L.BED.x0-12)/52,y-.4,Rm.z0+1.2);bg.add(m)}}
  let curve=new T.CatmullRomCurve3(pts.map(([x,y])=>new T.Vector3(x,y,Rm.z0+1.25)));bg.add(new T.Mesh(new T.TubeGeometry(curve,60,.12,4),o.mat('#ffffff')))}
}

function kidDrawing(T,kind,w,h){return canvasTex(T,w,h,(g)=>{g.fillStyle='#fffdf6';g.fillRect(0,0,w,h);g.lineCap='round';g.lineJoin='round';g.lineWidth=7;
 const sc=(c,f)=>{g.strokeStyle=c;g.beginPath();f();g.stroke()};
 if(kind==='sun'){g.fillStyle='#ffd23a';g.beginPath();g.arc(w/2,h/2,40,0,Math.PI*2);g.fill();for(let k=0;k<12;k++){let a=k/12*Math.PI*2;sc('#ffb000',()=>{g.moveTo(w/2+Math.cos(a)*52,h/2+Math.sin(a)*52);g.lineTo(w/2+Math.cos(a)*78,h/2+Math.sin(a)*78)})}sc('#3a2a12',()=>{g.arc(w/2,h/2+6,20,.2,Math.PI-.2)});g.fillStyle='#3a2a12';g.fillRect(w/2-16,h/2-14,7,9);g.fillRect(w/2+9,h/2-14,7,9)}
 else if(kind==='house'){g.fillStyle='#6fd06a';g.fillRect(0,h-36,w,36);g.fillStyle='#ff7a6a';g.fillRect(70,90,110,80);g.fillStyle='#a8572f';g.beginPath();g.moveTo(58,92);g.lineTo(125,36);g.lineTo(192,92);g.fill();g.fillStyle='#5ab8f0';g.fillRect(88,110,28,26);g.fillStyle='#7a4a24';g.fillRect(134,124,26,46);g.fillStyle='#ffd23a';g.beginPath();g.arc(220,40,22,0,Math.PI*2);g.fill()}
 else{sc('#ff8a2a',()=>{g.ellipse(w/2,h/2+24,56,40,0,0,Math.PI*2)});sc('#ff8a2a',()=>{g.arc(w/2,h/2-36,36,0,Math.PI*2)});sc('#ff8a2a',()=>{g.moveTo(w/2-30,h/2-58);g.lineTo(w/2-26,h/2-86);g.lineTo(w/2-8,h/2-68);g.moveTo(w/2+30,h/2-58);g.lineTo(w/2+26,h/2-86);g.lineTo(w/2+8,h/2-68)});g.fillStyle='#2a2a2a';g.beginPath();g.arc(w/2-13,h/2-40,5,0,7);g.arc(w/2+13,h/2-40,5,0,7);g.fill();sc('#2a2a2a',()=>{g.moveTo(w/2-48,h/2-28);g.lineTo(w/2-20,h/2-30);g.moveTo(w/2+48,h/2-28);g.lineTo(w/2+20,h/2-30)});sc('#ff8a2a',()=>{g.moveTo(w/2+56,h/2+30);g.quadraticCurveTo(w/2+100,h/2+10,w/2+86,h/2-30)})}
 g.fillStyle='#3a6fd0';g.font='700 22px "Comic Sans MS",system-ui';g.fillText(kind==='house'?'casa mia':kind==='sun'?'ciao sole':'micio',12,h-10)})}

// ---------- finestra, tende e raggi di sole ----------
function windowAndSun(o){
 const {T,scene,L,batch:B,anim}=o,z=L.ROOM.z0,x0=42,x1=98,y0=62,y1=116,cx=(x0+x1)/2,cy=(y0+y1)/2;
 const sky=canvasTex(T,256,256,(g,w,h)=>{let gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#5fb6f2');gr.addColorStop(1,'#d9f1ff');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='rgba(255,255,255,.95)';for(const [x,y,r] of [[60,80,26],[90,70,32],[124,84,24],[190,150,22],[214,140,28],[238,152,20]]){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}g.fillStyle='#7fcf6a';g.beginPath();g.ellipse(70,h+30,120,70,0,0,Math.PI*2);g.fill();g.fillStyle='#5fb85a';g.beginPath();g.ellipse(210,h+40,110,80,0,0,Math.PI*2);g.fill()});
 let glass=new T.Mesh(new T.PlaneGeometry(x1-x0,y1-y0),new T.MeshBasicMaterial({map:sky,toneMapped:false,color:'#ffffff'}));glass.material.color.setScalar(1.25);glass.position.set(cx,cy,z+.2);scene.add(glass);
 const fr=(x,y,w,h)=>B.add('box','#ffffff',[x,y,z+.9],[w,h,1.6],0,{rough:.4,noShadow:true});
 fr(cx,y0-1.2,x1-x0+5,2.4);fr(cx,y1+1.2,x1-x0+5,2.4);fr(x0-1.2,cy,2.4,y1-y0+4);fr(x1+1.2,cy,2.4,y1-y0+4);fr(cx,cy,1.4,y1-y0);fr(cx,cy,x1-x0,1.4);
 B.add('box','#ffffff',[cx,y0-3,z+2.4],[x1-x0+10,1.6,4.6],0,{rough:.4});
 // tende a pois
 const dots=canvasTex(T,256,256,(g,w,h)=>{g.fillStyle='#ff9fbd';g.fillRect(0,0,w,h);g.fillStyle='#fff3f7';for(let y=0;y<4;y++)for(let x=0;x<4;x++){g.beginPath();g.arc(x*64+(y%2)*32+16,y*64+32,10,0,Math.PI*2);g.fill()}},true);
 const cm=new T.MeshStandardMaterial({map:dots,roughness:.95,side:T.DoubleSide});o.occlude(cm);
 for(const s of [-1,1]){let w=16,h=80,g=new T.PlaneGeometry(w,h,24,8),p=g.attributes.position,uv=g.attributes.uv;for(let k=0;k<p.count;k++){let x=p.getX(k),y=p.getY(k),t=(y+h/2)/h,pinch=.55+.45*Math.min(1,Math.abs(t-.38)*2.2);p.setX(k,x*pinch+s*(1-pinch)*w*.3);p.setZ(k,Math.sin((x+w/2)*.9)*1.1*(.6+.4*t));uv.setXY(k,uv.getX(k)*2,uv.getY(k)*5)}g.computeVertexNormals();
  let m=new T.Mesh(g,cm);m.position.set(s<0?x0-6:x1+6,y1+6-h/2,z+3);m.castShadow=true;scene.add(m);B.add('torus','#ff6f91',[s<0?x0-5:x1+5,y1-30,z+3.4],[3.2,3.2,5],0,{rx:Math.PI/2})}
 B.add('cyl','#e7c25a',[cx,y1+7,z+3],[.7,x1-x0+34,.7],0,{metal:.7,rough:.3,rz:Math.PI/2});for(const s of [-1,1])B.add('ball','#e7c25a',[cx+s*(x1-x0+34)/2,y1+7,z+3],[1.3,1.3,1.3],0,{metal:.7,rough:.3});
 // raggi di sole: prisma aperto dalla finestra lungo la luce
 const d=new T.Vector3(...o.look.sunDir).normalize().negate(),len=70,corners=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],pos=[],tt=[],idx=[];
 corners.forEach(([x,y])=>{pos.push(x,y,z+.4,x+d.x*len,y+d.y*len,z+.4+d.z*len);tt.push(0,1,0,1)});
 for(let k=0;k<4;k++){let a=k*2,b=((k+1)%4)*2;idx.push(a,b,a+1,a+1,b,b+1)}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('aT',new T.Float32BufferAttribute(tt,1));g.setIndex(idx);
 let sm=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{uT:o.time},
  vertexShader:'attribute float aT;varying float vT;varying vec3 vW;void main(){vT=aT;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
  fragmentShader:'uniform float uT;varying float vT;varying vec3 vW;void main(){float s=.6+.4*sin(vW.x*.35+vW.y*.2+uT*.4);float a=.085*pow(1.-vT,1.4)*smoothstep(0.,.08,vT)*s;gl_FragColor=vec4(vec3(1.,.9,.68)*a,1.);}'});
 let shaft=new T.Mesh(g,sm);shaft.renderOrder=9;shaft.frustumCulled=false;scene.add(shaft);
 for(let k=1;k<5;k++){let s2=shaft.clone();s2.scale.setScalar(1);s2.position.set((k-2.5)*0,0,0);s2.geometry=g.clone();let p2=s2.geometry.attributes.position;for(let v=0;v<p2.count;v++){let px=p2.getX(v),py=p2.getY(v);p2.setX(v,cx+(px-cx)*(1-k*.16));p2.setY(v,cy+(py-cy)*(1-k*.16))}scene.add(s2)}
 o.shaft={x0,x1,y0,y1,z,d,len};
}
function dustMotes(o){
 const {T,scene,anim,mobile}=o,S=o.shaft,n=mobile?160:320,pos=new Float32Array(n*3),seed=[];
 for(let k=0;k<n;k++){let u=Math.random(),v=Math.random(),t=Math.random()*.85;seed.push([u,v,t,Math.random()*6.28]);}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));
 let m=new T.PointsMaterial({size:mobile?.7:.55,map:o.puff,color:'#fff1c8',transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.9,sizeAttenuation:true});
 let pts=new T.Points(g,m);pts.frustumCulled=false;scene.add(pts);
 anim.push((t)=>{for(let k=0;k<n;k++){let [u,v,s,ph]=seed[k],l=((s+t*.004)%.9)*S.len,x=S.x0+(S.x1-S.x0)*u,y=S.y0+(S.y1-S.y0)*v;pos[k*3]=x+S.d.x*l+Math.sin(t*.3+ph)*1.2;pos[k*3+1]=y+S.d.y*l+Math.sin(t*.23+ph*2)*1.4;pos[k*3+2]=S.z+1+S.d.z*l+Math.cos(t*.27+ph)*1.2}g.attributes.position.needsUpdate=true});
}

// ---------- il letto e il mondo là sotto ----------
function bed(o){
 const {T,scene,L,batch:Bt,anim}=o,B=L.BED,{x0,x1,z0,z1,clear}=B,cx=(x0+x1)/2,cz=(z0+z1)/2,lx=x1-x0,lz=z1-z0;
 const frame='#f7efe2',accent='#8cc6ef';
 for(const [x,z] of [[x0+2.5,z0+2.5],[x1-2.5,z0+2.5],[x0+2.5,z1-2.5],[x1-2.5,z1-2.5],[cx,z1-2.5],[cx,z0+2.5]])Bt.add('boxB',frame,[x,0,z],[4.4,clear+.5,4.4],0,{rough:.55});
 // sponde, doghe e materasso
 Bt.add('box',frame,[cx,clear+2.2,z1-.8],[lx,4.4,1.6],0,{rough:.55});Bt.add('box',frame,[cx,clear+2.2,z0+.8],[lx,4.4,1.6],0,{rough:.55});
 for(let x=x0+5;x<x1-3;x+=7)Bt.add('box','#e2c79c',[x,clear+.6,cz],[4,1.1,lz-3],0,{rough:.8});
 Bt.add('box','#f2ead9',[cx,clear+2.2,cz],[lx-2,.4,lz-2],0,{rough:.9,noShadow:true});
 let mt=clear+10;Bt.add('box','#fbfaf6',[cx+1,clear+6.6,cz],[lx-4,6.8,lz-2.6],0,{rough:.95});
 // piumone con razzi e stelline, con il bordo che scende sul davanti
 const duv=canvasTex(T,512,512,(g,w,h)=>{g.fillStyle='#9fd2f7';g.fillRect(0,0,w,h);g.fillStyle='rgba(255,255,255,.35)';for(let y=0;y<h;y+=64)g.fillRect(0,y,w,22);
  for(let k=0;k<14;k++){let x=(k*151+30)%w,y=(k*89+50)%h;if(k%3===0){g.save();g.translate(x,y);g.rotate(-.6);g.fillStyle='#ffffff';g.beginPath();g.ellipse(0,0,10,26,0,0,Math.PI*2);g.fill();g.fillStyle='#ff5f6d';g.beginPath();g.moveTo(-10,-14);g.lineTo(0,-34);g.lineTo(10,-14);g.fill();g.fillRect(-16,12,8,16);g.fillRect(8,12,8,16);g.fillStyle='#ffb02e';g.beginPath();g.moveTo(-6,26);g.lineTo(0,42);g.lineTo(6,26);g.fill();g.fillStyle='#5ab8f0';g.beginPath();g.arc(0,-4,5,0,7);g.fill();g.restore()}else{g.fillStyle=k%2?'#ffe27a':'#ffffff';star5(g,x,y,k%2?14:9);g.fill()}}
  g.fillStyle='#fff3b0';g.beginPath();g.arc(400,90,26,0,Math.PI*2);g.fill();g.fillStyle='#9fd2f7';g.beginPath();g.arc(412,82,22,0,Math.PI*2);g.fill()},true);
 duv.repeat.set(2.2,1.2);
 const dm=new T.MeshStandardMaterial({map:duv,roughness:.95,side:T.DoubleSide});o.occlude(dm);
 {let dx0=x0+20,dx1=x1+.8,w=dx1-dx0,top=mt+2.6,g=new T.PlaneGeometry(w,lz+1.6,40,18),p=g.attributes.position;
  for(let k=0;k<p.count;k++){let x=p.getX(k),y=p.getY(k);p.setXYZ(k,x,top+Math.sin(x*.32+y*.12)*.35+Math.sin(y*.5)*.25+(x<-w/2+3?-(x+w/2-3)*.5:0),-y)}g.computeVertexNormals();
  let m=new T.Mesh(g,dm);m.position.set((dx0+dx1)/2,0,cz-.2);m.castShadow=m.receiveShadow=true;scene.add(m);
  let g2=new T.PlaneGeometry(w,top-clear+1.5,60,6),p2=g2.attributes.position,uv=g2.attributes.uv;
  for(let k=0;k<p2.count;k++){let x=p2.getX(k),y=p2.getY(k),t=(y+(top-clear+1.5)/2)/(top-clear+1.5);p2.setXYZ(k,x,clear+.2+y+(top-clear+1.5)/2+(1-t)*Math.sin(x*1.1)*.5,Math.sin(x*.55)*.9*(1-t)+(1-t)*.6);uv.setXY(k,uv.getX(k),uv.getY(k)*.3)}g2.computeVertexNormals();
  let m2=new T.Mesh(g2,dm);m2.position.set((dx0+dx1)/2,0,z1+.8);m2.castShadow=true;scene.add(m2)}
 // cuscino, testiera e pediera
 Bt.add('ball','#ffffff',[x0+11,mt+2.6,cz],[8,2.8,lz*.38],0,{rough:.95});
 Bt.add('box',accent,[x0+1.4,25,cz],[2.8,50,lz+1],0,{rough:.5});Bt.add('box',accent,[x1-1.2,18,cz],[2.6,36,lz+1],0,{rough:.5});
 for(const z of [z0+1.4,z1-1.4]){Bt.add('cyl',frame,[x0+1.4,27,z],[2.2,54,2.2],0,{rough:.5});Bt.add('ball','#ffd84a',[x0+1.4,55.5,z],[2.8,2.8,2.8],0,{rough:.4});Bt.add('cyl',frame,[x1-1.2,19.5,z],[2,39,2],0,{rough:.5});Bt.add('ball','#ffd84a',[x1-1.2,40,z],[2.5,2.5,2.5],0,{rough:.4})}
 for(let k=0;k<5;k++){let z=z0+6+k*(lz-12)/4;star3d(o,x0+3,40,z,k%2?3.2:4.2,Math.PI/2,k%2?'#ffd84a':'#ffffff')}
 // coniglietto di peluche sul letto
 plushBunny(o,x1-18,mt+2.6,z0+16,-.4,1.3);
 // stelline fosforescenti sotto le doghe
 {let sh=new T.Shape();for(let k=0;k<10;k++){let a=-Math.PI/2+k*Math.PI/5,q=k%2?.45:1;k?sh.lineTo(Math.cos(a)*q,Math.sin(a)*q):sh.moveTo(Math.cos(a)*q,Math.sin(a)*q)}sh.closePath();let g=new T.ShapeGeometry(sh);g.rotateX(Math.PI/2);
  let m=new T.MeshBasicMaterial({color:'#d8ff9a',toneMapped:false});let im=new T.InstancedMesh(g,m,26),mm=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),s=new T.Vector3();
  for(let k=0;k<26;k++){let x=x0+6+((k*37)%100)/100*(lx-12),z=z0+4+((k*53)%100)/100*(lz-8),r=.9+((k*7)%5)*.3;e.set(0,k,0);q.setFromEuler(e);mm.compose(new T.Vector3(x,clear+.02,z),q,s.set(r,1,r));im.setMatrixAt(k,mm)}scene.add(im);
  anim.push(t=>{m.color.setRGB(.75+.15*Math.sin(t*1.3),.95+.05*Math.sin(t*1.3),.55)})}
 // batuffoli di polvere con gli occhietti, calzino perso, torcia accesa e il mostriciattolo in fondo
 const dust=[];[[26,-6,1.6],[48,-10,2.1],[74,-4,1.3],[96,-12,1.8],[112,-2,1.4],[60,-30,2.6],[86,-36,2],[30,-34,1.7]].forEach(([x,z,s])=>{if(!o.kr.free(x,z))return;Bt.add('ico','#c9c4bc',[x,s*.7,z],[s*1.3,s,s*1.2],x,{rough:1});for(let k=0;k<6;k++)Bt.add('ico','#d8d4cd',[x+Math.cos(k+x)*s*.9,s*.5,z+Math.sin(k+x)*s*.9],[s*.55,s*.45,s*.55],k,{rough:1});
  for(const e of [-1,1]){Bt.add('ball','#ffffff',[x+e*s*.38,s*1.15,z+s*1.05],[s*.24,s*.28,s*.12],0,{});Bt.add('ball','#1e1e22',[x+e*s*.38,s*1.12,z+s*1.14],[s*.11,s*.13,s*.06],0,{})}o.kr.mark(x,z,s*1.6);dust.push([x,z,s])});
 {let pts=[[52,1,-22],[60,1,-21],[66,1.1,-18],[68,1.3,-12],[67,1.2,-8]].map(p=>new T.Vector3(...p));let sock=canvasTex(T,128,64,(g,w,h)=>{for(let k=0;k<8;k++){g.fillStyle=k%2?'#ffffff':'#ff6f91';g.fillRect(k*16,0,16,h)}},true);
  let m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),30,1.4,10),new T.MeshStandardMaterial({map:sock,roughness:1}));m.scale.y=.7;m.castShadow=true;o.occlude(m.material);scene.add(m);o.kr.mark(60,-16,7)}
 {let x=102,z=-26,a=.4,g=new T.Group();g.position.set(x,1.6,z);g.rotation.y=a;scene.add(g);let body=new T.Mesh(new T.CylinderGeometry(1.5,1.5,9,16),o.mat('#3e7be0',{rough:.4}));body.rotation.x=Math.PI/2;body.castShadow=true;g.add(body);
  let head=new T.Mesh(new T.CylinderGeometry(2.2,1.5,2.6,16),o.mat('#2f2f36',{rough:.4,metal:.3}));head.rotation.x=Math.PI/2;head.position.z=5.6;g.add(head);
  let lens=new T.Mesh(new T.CircleGeometry(1.9,16),new T.MeshBasicMaterial({color:'#fff6c8',toneMapped:false}));lens.position.z=6.95;g.add(lens);
  let cone=new T.Mesh(new T.ConeGeometry(9,34,24,1,true),new T.MeshBasicMaterial({color:'#fff3c0',transparent:true,opacity:.1,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));cone.rotation.x=-Math.PI/2;cone.position.z=7+17;cone.position.y=.4;g.add(cone);scene.remove(g);o.decor.add(g);o.kr.mark(x,z,6)}
 const eyes=[];[[36,-42,1.1],[78,-44,1.4],[108,-40,.9]].forEach(([x,z,s],k)=>{let g=new T.Group();g.position.set(x,5.5*s,z);scene.add(g);for(const e of [-1,1]){let m=new T.Mesh(new T.SphereGeometry(1,14,10),new T.MeshBasicMaterial({color:k===1?'#ffe14d':'#9dff7a',toneMapped:false}));m.scale.set(1.1*s,1.5*s,.5);m.position.x=e*1.9*s;g.add(m);let p=new T.Mesh(new T.SphereGeometry(.45*s,10,8),new T.MeshBasicMaterial({color:'#111'}));p.position.set(e*1.9*s,-.2*s,.45);g.add(p)}flatten(T,g);eyes.push(g)});
 anim.push(t=>{eyes.forEach((g,k)=>{let c=(t*.31+k*.37)%1;g.scale.y=c<.04?.15:1;g.position.x+=Math.sin(t*.4+k)*.004})});
}

/** Stellina in rilievo (piatta, verticale) */
function star3d(o,x,y,z,r,ry,col){let {T,scene}=o,sh=new T.Shape();for(let k=0;k<10;k++){let a=-Math.PI/2+k*Math.PI/5,q=k%2?r*.45:r;k?sh.lineTo(Math.cos(a)*q,-Math.sin(a)*q):sh.moveTo(Math.cos(a)*q,-Math.sin(a)*q)}sh.closePath();let g=new T.ExtrudeGeometry(sh,{depth:.6,bevelEnabled:false});let m=new T.Mesh(g,o.mat(col,{rough:.4}));m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=true;o.decor.add(m);return m}

// ---------- Castello di Cubi (il viale attraversa le porte) ----------
let ATLAS=null;
function blockAtlas(T){if(ATLAS)return ATLAS;const cols=8,rows=4,S=128,cs=['#ff4f6d','#ffb02e','#ffd84a','#3fcf8e','#3ea8f5','#9b6cf0'];const glyph='ABCDEFGHIJKLMNOPQRSTUVWXYZ★♥123';
 let tex=canvasTex(T,cols*S,rows*S,(g)=>{for(let i=0;i<32;i++){let x=(i%cols)*S,y=Math.floor(i/cols)*S,c=cs[i%6];g.fillStyle=c;g.fillRect(x,y,S,S);g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.roundRect(x+12,y+12,S-24,S-24,14);g.fill();g.fillStyle=c;g.beginPath();g.roundRect(x+18,y+18,S-36,S-36,10);g.fill();
  g.fillStyle='#ffffff';g.font='900 76px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(glyph[i],x+S/2,y+S/2+4);g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=3;g.strokeText(glyph[i],x+S/2,y+S/2+4)}});
 return ATLAS={tex,cols,rows}}
/** Tanti cubi con le lettere in una sola chiamata di disegno. list: [x,y,z,size,ry,cell,rx,rz] (y = base). */
function letterBlocks(o,list){
 const {T,scene}=o,A=blockAtlas(T),pos=[],nor=[],uvs=[],idx=[],m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
 list.forEach(([x,y,z,s,ry,c,rx=0,rz=0])=>{let g=new T.BoxGeometry(s,s,s);let off=pos.length/3,u0=(c%A.cols)/A.cols,v0=1-(Math.floor(c/A.cols)+1)/A.rows;
  e.set(rx,ry,rz,'YXZ');q.setFromEuler(e);m4.compose(new T.Vector3(x,y+s/2,z),q,new T.Vector3(1,1,1));nm.getNormalMatrix(m4);
  let p=g.attributes.position,nn=g.attributes.normal,uv=g.attributes.uv;for(let k=0;k<p.count;k++){v.fromBufferAttribute(p,k).applyMatrix4(m4);pos.push(v.x,v.y,v.z);n.fromBufferAttribute(nn,k).applyMatrix3(nm).normalize();nor.push(n.x,n.y,n.z);uvs.push(u0+uv.getX(k)/A.cols*.98+.001,v0+uv.getY(k)/A.rows*.98+.001)}
  for(let k=0;k<g.index.count;k++)idx.push(g.index.getX(k)+off);g.dispose()});
 if(!list.length)return;let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(idx);g.computeBoundingSphere();
 let m=new T.Mesh(g,o.occlude(new T.MeshStandardMaterial({map:A.tex,roughness:.55})));m.castShadow=m.receiveShadow=true;scene.add(m);return m}

function castle(o){
 const {T,scene,field:F,L,batch:B,kr}=o,TP=L.TILE_POS,blocks=[];
 const ok=(x,z,r=4.9)=>F.distAt(x,z)>r;
 const gate=(ia,ib,big)=>{let a=TP[ia],b=TP[ib],px=(a[0]+b[0])/2,pz=(a[1]+b[1])/2,tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz);tx/=l;tz/=l;let nx=-tz,nz=tx,ry=Math.atan2(tx,tz),s=3.4,w=4.9;
  for(const sd of [-1,1]){let x=px+nx*sd*w,z=pz+nz*sd*w;for(let k=0;k<(big?3:2);k++)blocks.push([x,k*s,z,s,ry+(k%2)*.08,(ia*3+k*5+(sd>0?2:0))%32]);kr.mark(x,z,3)}
  let top=(big?3:2)*s;
  if(big){B.add('box','#ffd84a',[px,top+1.2,pz],[w*2+s+1,2.4,s],ry,{rough:.5});B.add('prism','#ff4f6d',[px,top+2.4,pz],[w*2+s-1,4.2,s*.9],ry,{rough:.5});
   blocks.push([px,top+2.4+4.2,pz,2.6,ry,26])}
  else{let arch=new T.Mesh(new T.TorusGeometry(w,1.3,10,24,Math.PI),o.mat('#3ea8f5',{rough:.45}));arch.position.set(px,top,pz);arch.rotation.y=ry;arch.castShadow=true;scene.add(arch)}
  return {px,pz,nx,nz,tx,tz,ry}};
 const g1=gate(49,50,true),g2=gate(52,53,false),g0=gate(46,47,false);
 // torri ai lati delle porte, collegate da mura di mattoncini
 const towers=[];
 for(const g of [g1]){for(const sd of [-1,1])for(const fw of [-1,1]){let x=g.px+g.nx*sd*13+g.tx*fw*7,z=g.pz+g.nz*sd*13+g.tz*fw*7;if(ok(x,z,7))towers.push([x,z,fw>0?1:0])}}
 [[72,40],[112,58],[70,56],[118,44]].forEach(([x,z])=>{if(ok(x,z,7))towers.push([x,z,2])});
 const roofC=['#ff4f6d','#3ea8f5','#9b6cf0','#3fcf8e'];
 towers.forEach(([x,z,k],i)=>{let h=12+(i%3)*4,r=3.3;B.add('cyl',['#ffd84a','#ffb02e','#3fcf8e','#ffffff'][i%4],[x,h/2,z],[r,h,r],0,{rough:.5});
  for(let a=0;a<8;a++){let an=a/8*Math.PI*2;B.add('box',i%2?'#ffffff':'#ff4f6d',[x+Math.cos(an)*r*.85,h+.8,z+Math.sin(an)*r*.85],[1.4,1.6,1.4],an,{rough:.5})}
  B.add('cone',roofC[i%4],[x,h+4.6,z],[r*1.25,6,r*1.25],0,{rough:.45});B.add('cyl','#ffffff',[x,h+9.2,z],[.12,3.4,.12],0,{});
  let fl=new T.Mesh(new T.PlaneGeometry(2.6,1.5),o.mat(TOY[(i+2)%6],{side:1}));fl.geometry.translate(1.3,0,0);fl.position.set(x,h+10.2,z);scene.add(fl);o.anim.push(t=>{fl.rotation.y=Math.sin(t*2+i)*.5+1;fl.scale.x=.85+.15*Math.sin(t*3+i)});
  kr.mark(x,z,r+1.5)});
 // muretti di cubi tra le torri (solo dove non c'è il viale)
 for(let a=0;a<towers.length;a++)for(let b=a+1;b<towers.length;b++){let [x1,z1]=towers[a],[x2,z2]=towers[b],d=Math.hypot(x2-x1,z2-z1);if(d>26||d<9)continue;let n=Math.floor(d/2.6),ry=Math.atan2(x2-x1,z2-z1);
  for(let k=1;k<n;k++){let t=k/n,x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;if(!ok(x,z,5.2))continue;B.add('box',TOY[(k+a)%6],[x,1.3,z],[2.5,2.6,2.5],ry,{rough:.5});if(k%2)B.add('box',TOY[(k+a+3)%6],[x,3.9,z],[2.5,2.6,2.5],ry,{rough:.5});kr.mark(x,z,2)}}
 // cubi con le lettere sparsi intorno al castello e una piramide di cubi
 for(let k=0;k<26;k++){let a=k*2.39,r=10+((k*7)%13),x=L.CASTLE.x+Math.cos(a)*r*1.5,z=L.CASTLE.z+Math.sin(a)*r;if(!ok(x,z,5.4)||!kr.free(x,z))continue;let s=2.4+(k%3)*.6;blocks.push([x,0,z,s,k*.7,k%32]);if(k%4===0)blocks.push([x+.2,s,z-.1,s*.85,k*.3,(k+9)%32]);kr.mark(x,z,s)}
 {let x=106,z=56;if(ok(x,z,9)){for(let r=0;r<3;r++)for(let c=0;c<3-r;c++)blocks.push([x+(c-(2-r)/2)*3.3,r*3.2,z,3.2,0,(r*3+c+4)%32]);kr.mark(x,z,7)}}
 letterBlocks(o,blocks);
 // il dinosauro di guardia
 dino(o,76,36,.9,1.1);kr.mark(76,36,6);
}

// ---------- pista arancione con il giro della morte ----------
function raceTrack(o){
 const {T,scene,L,anim,kr}=o,X=L.TRACK.x+2,pts=[],y0=.25,Rl=7.5;
 const add=(x,y,z)=>pts.push(new T.Vector3(x,y,z));
 for(let z=80;z>54;z-=1)add(X,y0,z);
 for(let k=0;k<=72;k++){let th=k/72*Math.PI*2;add(X+3.2*(th/(Math.PI*2)),y0+Rl*(1-Math.cos(th)),54-Rl*Math.sin(th))}
 for(let z=53;z>22;z-=1)add(X+3.2,y0,z);
 for(let k=1;k<24;k++){let a=Math.PI+k/24*Math.PI;add(X+3.2+6.9+6.9*Math.cos(a),y0,22+7*Math.sin(a))}
 for(let z=22;z<80;z+=1)add(X+17,y0,z);
 for(let k=1;k<24;k++){let a=k/24*Math.PI;add(X+8.5+8.5*Math.cos(a),y0,80+8*Math.sin(a))}
 // telaio: tangente, lato (trasporto parallelo) e "su"
 const n=pts.length,TN=[],SD=[],UP=[],len=[0];
 for(let i=0;i<n;i++){let a=pts[(i-1+n)%n],b=pts[(i+1)%n];TN.push(b.clone().sub(a).normalize());if(i)len.push(len[i-1]+pts[i].distanceTo(pts[i-1]))}
 let side=new T.Vector3().crossVectors(TN[0],new T.Vector3(0,1,0)).normalize();
 for(let i=0;i<n;i++){let t=TN[i];side.sub(t.clone().multiplyScalar(side.dot(t))).normalize();SD.push(side.clone());UP.push(new T.Vector3().crossVectors(side,t).normalize())}
 if(UP[0].y<0){for(const u of UP)u.negate()}
 const total=len[n-1]+pts[n-1].distanceTo(pts[0]),W=3.4,Hw=.75,pos=[],nor=[],idx=[];
 for(let i=0;i<=n;i++){let k=i%n,c=pts[k],s=SD[k],u=UP[k];const P=(a,b)=>c.clone().addScaledVector(s,a).addScaledVector(u,b);
  for(const [p,nn] of [[P(W/2,0),u],[P(-W/2,0),u],[P(W/2,0),s.clone().negate()],[P(W/2,Hw),s.clone().negate()],[P(-W/2,0),s],[P(-W/2,Hw),s]]){pos.push(p.x,p.y,p.z);nor.push(nn.x,nn.y,nn.z)}}
 for(let i=0;i<n;i++){let a=i*6,b=a+6;for(const q of [0,2,4])idx.push(a+q,b+q,a+q+1,a+q+1,b+q,b+q+1)}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);
 let m=new T.MeshStandardMaterial({color:'#ff8a1f',roughness:.35,side:T.DoubleSide});o.occlude(m);let mesh=new T.Mesh(g,m);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
 // morsetti del giro della morte e partenza con il lanciatore
 o.batch.add('box','#3b3f4a',[X+1.6,.4,54],[8,.8,3],0,{rough:.5});o.batch.add('box','#3b3f4a',[X+1.6,y0+Rl*2+.9,54],[6.5,.8,2],0,{rough:.5});
 {let lx=X,lz=74;o.batch.add('box','#2c6be0',[lx,1.6,lz],[5.4,3.2,7],0,{rough:.4});o.batch.add('box','#ffd84a',[lx,3.6,lz],[4.4,.8,5],0,{rough:.4});
  let sign=canvasTex(T,256,96,(q,w,h)=>{q.fillStyle='#2c6be0';q.fillRect(0,0,w,h);q.fillStyle='#ffd84a';q.font='italic 900 58px system-ui';q.textAlign='center';q.fillText('TURBO',w/2,68)});let sm=new T.Mesh(new T.PlaneGeometry(5,1.9),new T.MeshStandardMaterial({map:sign,roughness:.5}));sm.position.set(lx-2.75,1.8,lz);sm.rotation.y=-Math.PI/2;scene.add(sm)}
 for(const p of pts)kr.mark(p.x,p.z,2.8);
 // macchinine che sfrecciano sulla pista
 const cars=[0,.5].map((u,k)=>({g:toyCar(o,0,0,0,1.05,k?'#3ea8f5':'#ff4f6d',false,true),u}));
 const mt=new T.Matrix4(),tmp=new T.Vector3();
 const at=(d)=>{d=((d%total)+total)%total;let lo=0,hi=n-1;while(lo<hi){let mid=(lo+hi+1)>>1;if(len[mid]<=d)lo=mid;else hi=mid-1}let i=lo,j=(i+1)%n,seg=(j?len[j]:total)-len[i],t=seg>0?(d-len[i])/seg:0;return {i,j,t}};
 anim.push((t,dt)=>{cars.forEach((c,k)=>{c.u+=dt*(26+6*k);let {i,j,t:f}=at(c.u+k*total*.5);let p=tmp.copy(pts[i]).lerp(pts[j],f);let tn=TN[i].clone().lerp(TN[j],f).normalize(),up=UP[i].clone().lerp(UP[j],f).normalize(),sd=new T.Vector3().crossVectors(up,tn).normalize();
  mt.makeBasis(sd,up,tn);c.g.quaternion.setFromRotationMatrix(mt);c.g.position.copy(p).addScaledVector(up,.05)})});
}

/** Macchinina giocattolo (davanti verso +z locale). */
function toyCar(o,x,z,ry,s,col,key,detached){
 const {T,scene,field:F}=o,g=new T.Group();
 let body=new T.Mesh(new T.BoxGeometry(2.4,1,4.4),o.mat(col,{rough:.3,metal:.15}));body.position.y=1.05;body.castShadow=true;g.add(body);
 let cab=new T.Mesh(new T.BoxGeometry(2,1,2),o.mat('#bfe8ff',{rough:.15,metal:.3}));cab.position.set(0,1.95,-.3);cab.castShadow=true;g.add(cab);
 let stripe=new T.Mesh(new T.BoxGeometry(.5,1.02,4.42),o.mat('#ffffff',{rough:.3}));stripe.position.y=1.05;g.add(stripe);
 let wg=new T.CylinderGeometry(.7,.7,.5,14);wg.rotateZ(Math.PI/2);let wm=o.mat('#222428',{rough:.6});
 for(const sx of [-1.25,1.25])for(const sz of [-1.4,1.4]){let w=new T.Mesh(wg,wm);w.position.set(sx,.7,sz);g.add(w)}
 for(const sx of [-.7,.7]){let l=new T.Mesh(new T.SphereGeometry(.28,8,6),o.mat('#fff6b0',{em:'#ffe680',ei:1}));l.position.set(sx,1.15,2.2);g.add(l)}
 if(key){let k=new T.Mesh(new T.TorusGeometry(.6,.16,6,14),o.mat('#e7c25a',{metal:.8,rough:.3}));k.userData.keep=true;k.position.set(0,2.9,-1.4);g.add(k);let st=new T.Mesh(new T.CylinderGeometry(.12,.12,.9,6),o.mat('#e7c25a',{metal:.8,rough:.3}));st.position.set(0,2.3,-1.4);g.add(st);o.anim.push(t=>{k.rotation.y=t*2})}
 g.scale.setScalar(s);if(!detached){g.position.set(x,F.heightAt(x,z),z);g.rotation.y=ry;o.decor.add(g)}else{o.decor.add(g)}return g}

// ---------- trenino di legno ----------
function woodTrain(o){
 const {T,scene,field:F,L,anim,kr,batch:B}=o,C=L.TRAIN,N=140,pts=[],hs=[];
 for(let k=0;k<=N;k++){let a=k/N*Math.PI*2;let x=C.x+Math.cos(a)*C.rx,z=C.z+Math.sin(a)*C.rz;pts.push([x,z]);hs.push(F.heightAt(x,z));kr.mark(x,z,3.4)}
 let wood=o.mat('#e2b77e',{rough:.7});scene.add(new T.Mesh(ribbonGeo(T,pts,hs,3.6,.18),wood));
 for(const off of [-.85,.85]){let p2=pts.map(([x,z],i)=>{let [xa,za]=pts[Math.max(0,i-1)],[xb,zb]=pts[Math.min(N,i+1)],tx=xb-xa,tz=zb-za,l=Math.hypot(tx,tz)||1;return [x-tz/l*off,z+tx/l*off]});scene.add(new T.Mesh(ribbonGeo(T,p2,hs,.42,.2),o.mat('#9c6b3a',{rough:.8})))}
 {let side=new T.Mesh(ribbonGeo(T,pts,hs.map(h=>h-.4),3.6,.17),o.mat('#c99a5e'));scene.add(side)}
 // galleria verde
 {let a0=-.5,a1=.35,g=new T.CylinderGeometry(3.4,3.4,1,20,1,true,0,Math.PI);let m=o.mat('#3fbf6a',{rough:.6,side:1});for(let k=0;k<6;k++){let a=a0+(a1-a0)*k/5,x=C.x+Math.cos(a)*C.rx,z=C.z+Math.sin(a)*C.rz,tx=-Math.sin(a)*C.rx,tz=Math.cos(a)*C.rz;let mm=new T.Mesh(g,m);mm.rotation.set(Math.PI/2,0,0,'YXZ');mm.rotation.order='YXZ';mm.rotation.y=Math.atan2(tx,tz)+Math.PI/2;mm.rotation.x=0;mm.rotation.z=Math.PI/2;mm.scale.y=(a1-a0)/5*Math.hypot(tx,tz)+.3;mm.position.set(x,.2,z);mm.castShadow=true;scene.add(mm)}}
 // locomotiva e vagoni
 const cars=[];const mk=(k)=>{let g=new T.Group();scene.add(g);let col=k?['#3ea8f5','#ffd84a','#3fcf8e'][(k-1)%3]:'#ff4f6d';
  let base=new T.Mesh(new T.BoxGeometry(3,1,5),o.mat(col,{rough:.45}));base.position.y=1.4;base.castShadow=true;g.add(base);
  let wg=new T.CylinderGeometry(.85,.85,.6,14);wg.rotateZ(Math.PI/2);for(const sx of [-1.55,1.55])for(const sz of [-1.5,1.5]){let w=new T.Mesh(wg,o.mat('#f3e3c4',{rough:.6}));w.position.set(sx,.9,sz);g.add(w)}
  if(!k){let boiler=new T.Mesh(new T.CylinderGeometry(1.2,1.2,3.2,16),o.mat('#2c6be0',{rough:.4}));boiler.rotation.x=Math.PI/2;boiler.position.set(0,2.9,.8);boiler.castShadow=true;g.add(boiler);
   let ch=new T.Mesh(new T.CylinderGeometry(.5,.38,1.8,10),o.mat('#2b2b2b',{rough:.5}));ch.position.set(0,4.6,1.6);g.add(ch);
   let cab=new T.Mesh(new T.BoxGeometry(2.8,2.8,1.8),o.mat('#ffd84a',{rough:.45}));cab.position.set(0,3.3,-1.5);cab.castShadow=true;g.add(cab);let roof=new T.Mesh(new T.BoxGeometry(3.3,.4,2.4),o.mat('#ff4f6d',{rough:.45}));roof.position.set(0,4.9,-1.5);g.add(roof);
   let face=new T.Mesh(new T.CircleGeometry(1,16),o.mat('#ffe9c9',{rough:.6}));face.position.set(0,2.9,2.42);g.add(face);for(const e of [-.35,.35]){let ey=new T.Mesh(new T.SphereGeometry(.14,6,5),o.mat('#222'));ey.position.set(e,3.15,2.45);g.add(ey)}let sm=new T.Mesh(new T.TorusGeometry(.35,.07,4,10,Math.PI),o.mat('#c2416b'));sm.position.set(0,2.75,2.45);sm.rotation.z=Math.PI;g.add(sm)}
  else{for(let q=0;q<2;q++){let b=new T.Mesh(new T.BoxGeometry(1.3,1.3,1.3),o.mat(TOY[(k*2+q)%6],{rough:.5}));b.position.set(q?.6:-.6,2.55,q?.9:-.9);b.rotation.y=q*.4;b.castShadow=true;g.add(b)}}
  flatten(T,g);return g};
 for(let k=0;k<4;k++)cars.push(mk(k));
 let smoke=[];for(let k=0;k<6;k++){let s=new T.Sprite(new T.SpriteMaterial({map:o.puff,color:'#ffffff',transparent:true,depthWrite:false,opacity:.6}));scene.add(s);smoke.push(s)}
 anim.push((t)=>{let base=t*.16;cars.forEach((g,k)=>{let a=base-k*.27,x=C.x+Math.cos(a)*C.rx,z=C.z+Math.sin(a)*C.rz,tx=-Math.sin(a)*C.rx,tz=Math.cos(a)*C.rz;g.position.set(x,F.heightAt(x,z)+.15,z);g.rotation.y=Math.atan2(tx,tz)});
  let L0=cars[0];smoke.forEach((s,k)=>{let f=((t*.7+k/6)%1);let p=L0.localToWorld(new T.Vector3(0,5.4,1.6));s.position.set(p.x-f*2,p.y+f*5,p.z);s.scale.setScalar(1+f*2.4);s.material.opacity=.55*(1-f)})});
 // stazione: due cubi e un tetto
 B.add('box','#ff9fbd',[C.x,2.2,C.z],[10,4.4,5],0,{rough:.5});B.add('prism','#3ea8f5',[C.x,4.4,C.z],[11,3,6],Math.PI/2,{rough:.5});kr.mark(C.x,C.z,6);
}

// ---------- orsacchiotti e coniglietto ----------
function furMat(o,color){const {T}=o;let m=new T.MeshStandardMaterial({color,roughness:1});m.onBeforeCompile=sh=>{worldVaryings(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{float f=cNoise(vCW.xz*9.+vCW.y*7.)*.5+cNoise(vCW.xy*13.+vCW.z*5.)*.5;diffuseColor.rgb*=.8+.32*f;}')};m.customProgramCacheKey=()=>'kr-fur';return o.occlude(m)}
function bigTeddy(o,x,z,ry,s,y){
 const {T,scene,field:F}=o,g=new T.Group(),fur=furMat(o,'#b97f4e'),light=furMat(o,'#ecd0a6'),dark=o.mat('#1c1412',{rough:.25}),bow=o.mat('#e8424f',{rough:.5});
 const S=(geo,mat,p,sc,rot)=>{let m=new T.Mesh(geo,mat);m.position.set(...p);if(sc)m.scale.set(...sc);if(rot)m.rotation.set(...rot);m.castShadow=true;m.receiveShadow=true;g.add(m);return m};
 const sp=new T.SphereGeometry(1,22,16);
 S(sp,fur,[0,8.5,0],[7,8.4,6.4]);S(sp,light,[0,8,3.6],[4.6,5.6,3.4]);
 S(sp,fur,[0,19.4,.6],[5.8,5.4,5.4]);
 for(const e of [-1,1]){S(sp,fur,[e*4.4,23.6,0],[2.1,2.1,1.3]);S(sp,light,[e*4.4,23.5,.7],[1.2,1.2,.8]);
  S(sp,dark,[e*1.9,20.6,5.25],[.62,.72,.5]);S(sp,o.mat('#ffffff',{em:'#ffffff',ei:.4}),[e*1.75,20.85,5.6],[.17,.17,.12]);
  S(sp,fur,[e*7.2,10.5,1.6],[2.3,4.6,2.3],[.5,0,e*.5]);
  S(sp,fur,[e*3.6,3.1,4.6],[2.9,2.9,4.6]);S(sp,light,[e*3.6,3.1,8.9],[2.1,2.3,.7]);}
 S(sp,light,[0,18.4,4.9],[2.6,2,1.8]);S(sp,dark,[0,19.2,6.55],[.9,.62,.5]);
 {let m=new T.Mesh(new T.TorusGeometry(.7,.14,6,12,Math.PI),dark);m.position.set(0,17.8,6.45);m.rotation.z=Math.PI;g.add(m)}
 S(sp,bow,[-1.5,14.2,5],[1.6,1.1,.7],[0,0,.3]);S(sp,bow,[1.5,14.2,5],[1.6,1.1,.7],[0,0,-.3]);S(sp,bow,[0,14.2,5.3],[.6,.6,.5]);
 // toppa cucita sulla pancia
 S(new T.BoxGeometry(1,1,1),o.mat('#7fc7ef',{rough:.9}),[2.2,7.2,6.3],[2.4,2.4,.3],[0,.3,.2]);
 g.position.set(x,y??F.heightAt(x,z),z);g.rotation.y=ry;g.scale.setScalar(s);o.decor.add(g);return g}
function plushBunny(o,x,y,z,ry,s){
 const {T,scene}=o,g=new T.Group(),fur=furMat(o,'#f6eef2'),pink=o.mat('#ffaac4',{rough:.9}),dark=o.mat('#222',{rough:.3}),sp=new T.SphereGeometry(1,18,12);
 const S=(mat,p,sc,rot)=>{let m=new T.Mesh(sp,mat);m.position.set(...p);m.scale.set(...sc);if(rot)m.rotation.set(...rot);m.castShadow=true;g.add(m)};
 S(fur,[0,3,0],[3,3.4,2.8]);S(fur,[0,7.6,.3],[2.6,2.4,2.4]);for(const e of [-1,1]){S(fur,[e*1.1,11.4,0],[.8,3,.6],[0,0,e*.2]);S(pink,[e*1.1,11.4,.35],[.45,2.3,.3],[0,0,e*.2]);S(dark,[e*.9,8,2.4],[.3,.36,.2]);S(fur,[e*2.6,3.6,1],[.9,1.8,.9]);S(fur,[e*1.6,.9,2.2],[1.2,1,1.8])}S(pink,[0,7.2,2.6],[.4,.3,.25]);
 g.position.set(x,y,z);g.rotation.y=ry;g.scale.setScalar(s);o.decor.add(g)}

function dino(o,x,z,ry,s){
 const {T,scene,field:F}=o,g=new T.Group(),m=o.mat('#4fcf6a',{rough:.5}),belly=o.mat('#d7f59a',{rough:.6}),spike=o.mat('#ffb02e',{rough:.5}),sp=new T.SphereGeometry(1,18,12);
 const S=(mat,p,sc,rot,geo=sp)=>{let q=new T.Mesh(geo,mat);q.position.set(...p);q.scale.set(...sc);if(rot)q.rotation.set(...rot);q.castShadow=true;g.add(q)};
 S(m,[0,5,0],[3.2,3.4,5]);S(belly,[0,4.4,2.2],[2.4,2.6,3]);S(m,[0,8.6,3.6],[1.6,2.6,1.6],[.5,0,0]);S(m,[0,11,5.2],[2,1.8,2.8]);S(m,[0,10.2,7.2],[1.6,1.1,1.6]);
 for(const e of [-1,1]){S(o.mat('#ffffff'),[e*1.1,11.8,6.4],[.5,.5,.4]);S(o.mat('#111'),[e*1.15,11.8,6.75],[.25,.28,.15]);S(m,[e*2.2,2.2,.6],[1.3,2.4,1.6]);S(m,[e*2.6,6.2,3.4],[.5,1.3,.5],[.6,0,0])}
 let tail=new T.ConeGeometry(1.8,9,12);tail.rotateX(-Math.PI/2);S(m,[0,4.2,-7],[1,1,1],[.15,0,0],tail);
 let cg=new T.ConeGeometry(.8,1.8,6);for(let k=0;k<6;k++)S(spike,[0,8.4-k*.9+(k<2?3:0),2.8-k*2.2],[1,1,1],[-.4,0,0],cg);
 g.position.set(x,F.heightAt(x,z),z);g.rotation.y=ry;g.scale.setScalar(s);o.decor.add(g)}

// ---------- libreria, baule dei giochi, angolo dei disegni ----------
function bookshelf(o){
 const {T,scene,L,batch:B,kr,rand:R}=o,x0=136,x1=200,z0=L.ROOM.z0,z1=z0+15,h=72,wood='#f4ece0';
 for(const x of [x0+1,x1-1])B.add('boxB',wood,[x,0,(z0+z1)/2],[2,h,z1-z0],0,{rough:.6});
 for(const y of [0,24,48,h-1])B.add('box',wood,[(x0+x1)/2,y+.8,(z0+z1)/2],[x1-x0,1.6,z1-z0],0,{rough:.6});
 B.add('box','#ffe6ee',[(x0+x1)/2,h/2,z0+.6],[x1-x0-2,h,.6],0,{rough:.9,noShadow:true});
 for(const y of [1.6,25.6,49.6]){let x=x0+3;while(x<x1-4){let w=1.4+R()*1.6,hh=13+R()*7,lean=R()<.08;if(R()<.12){x+=3;continue}B.add('boxB',['#ff4f6d','#3ea8f5','#ffd84a','#3fcf8e','#9b6cf0','#ff9fbd','#ffffff','#ffb02e'][Math.floor(R()*8)],[x+w/2,y,z0+7],[w,hh,10+R()*2],0,{rough:.7,rz:lean?.22:0});B.add('box','#ffffff',[x+w/2,y+hh*.7,z0+12.6],[w*.7,.6,.1],0,{noShadow:true});x+=w+.15}}
 // sopra la libreria: mappamondo e orsetto
 {let gx=x0+12,gy=h+1;B.add('cyl','#e7c25a',[gx,gy+.6,z0+8],[2.6,1.2,2.6],0,{metal:.6,rough:.3});B.add('cyl','#e7c25a',[gx,gy+3,z0+8],[.3,4,.3],0,{metal:.6});let gl=new T.Mesh(new T.SphereGeometry(5,24,16),new T.MeshStandardMaterial({map:canvasTex(T,256,128,(g,w,h2)=>{g.fillStyle='#3ea8f5';g.fillRect(0,0,w,h2);g.fillStyle='#6fd06a';for(const [x,y,rx,ry] of [[50,40,26,18],[60,80,14,24],[130,46,30,20],[140,86,16,20],[200,50,34,18],[220,96,14,10]]){g.beginPath();g.ellipse(x,y,rx,ry,.3,0,Math.PI*2);g.fill()}g.fillStyle='#fff';g.fillRect(0,0,w,8);g.fillRect(0,h2-8,w,8)}),roughness:.4}));gl.position.set(gx,gy+9,z0+8);gl.rotation.z=.4;gl.castShadow=true;scene.add(gl);o.anim.push(t=>{gl.rotation.y=t*.15})}
 bigTeddy(o,x1-14,z0+8,0,.42,h+.8);
 kr.markRect(x0-2,z0,x1+2,z1+3);
 // pila di libri giganti per terra
 {let x=150,z=-14,y=0;[[30,4.2,22,'#3ea8f5',.1],[27,3.6,20,'#ff4f6d',-.12],[24,5,18,'#3fcf8e',.25],[20,3.2,15,'#ffd84a',.05]].forEach(([w,hh,d,c,r])=>{B.add('boxB',c,[x,y,z],[w,hh,d],r,{rough:.6});B.add('boxB','#fbf6ea',[x+Math.sin(r)*.5,y+.3,z+Math.cos(r)*.5],[w-1.4,hh-.6,d+.2],r,{rough:.9});y+=hh});kr.mark(x,z,17)}
}
function toyChest(o){
 const {T,scene,L,batch:B,kr}=o,x=-14,z=-30,w=30,d=18,h=20,ry=.2;
 let g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);
 let box=new T.Mesh(new T.BoxGeometry(w,h,d),o.mat('#ff6b5a',{rough:.55}));box.position.y=h/2;box.castShadow=box.receiveShadow=true;g.add(box);
 for(const yy of [4,h-3]){let b=new T.Mesh(new T.BoxGeometry(w+.4,1.6,d+.4),o.mat('#ffd84a',{rough:.5}));b.position.y=yy;g.add(b)}
 let lid=new T.Mesh(new T.BoxGeometry(w+1,1.6,d+1),o.mat('#ff6b5a',{rough:.55}));lid.geometry.translate(0,0,(d+1)/2);lid.position.set(0,h+.8,-(d+1)/2);lid.rotation.x=-1.05;lid.castShadow=true;g.add(lid);
 let lbl=new T.Mesh(new T.PlaneGeometry(14,5),new T.MeshStandardMaterial({map:canvasTex(T,256,96,(q,W,H)=>{q.fillStyle='#fff6dc';q.beginPath();q.roundRect(4,4,W-8,H-8,30);q.fill();q.fillStyle='#c2416b';q.font='900 52px system-ui';q.textAlign='center';q.fillText('GIOCHI',W/2,66)}),roughness:.6}));lbl.position.set(0,11,d/2+.05);g.add(lbl);
 // giocattoli che spuntano: palla, razzo, bambola-robot
 let ball=new T.Mesh(new T.SphereGeometry(5,24,16),new T.MeshStandardMaterial({map:canvasTex(T,256,128,(q,W,H)=>{for(let k=0;k<6;k++){q.fillStyle=['#ff4f6d','#ffffff','#3ea8f5','#ffffff','#ffd84a','#ffffff'][k];q.fillRect(k*W/6,0,W/6+1,H)}}),roughness:.35}));ball.position.set(-7,h+1.2,-1);ball.castShadow=true;g.add(ball);
 rocketToy(o,g,8,h-6,0,.9);scene.remove(g);o.decor.add(g);
 kr.mark(x,z,20);
}
function rocketToy(o,parent,x,y,z,s){const {T}=o,g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(s);parent.add(g);
 let b=new T.Mesh(new T.CylinderGeometry(2.2,2.4,12,18),o.mat('#ffffff',{rough:.35}));b.position.y=6;b.castShadow=true;g.add(b);let n=new T.Mesh(new T.ConeGeometry(2.2,5,18),o.mat('#ff4f6d',{rough:.35}));n.position.y=14.5;n.castShadow=true;g.add(n);
 let w=new T.Mesh(new T.CircleGeometry(1.1,16),o.mat('#3ea8f5',{rough:.1,metal:.4}));w.position.set(0,9,2.33);g.add(w);
 for(let k=0;k<3;k++){let f=new T.Mesh(new T.BoxGeometry(.5,4,3),o.mat('#ffb02e',{rough:.4}));let a=k/3*Math.PI*2;f.position.set(Math.sin(a)*2.6,1.8,Math.cos(a)*2.6);f.rotation.y=a;g.add(f)}return g}
function drawingCorner(o){
 const {T,scene,batch:B,kr,field:F}=o,x=186,z=114,ry=.35;
 let t=canvasTex(T,512,384,(g,w,h)=>{g.fillStyle='#fffdf7';g.fillRect(0,0,w,h);g.lineCap='round';g.lineJoin='round';
  g.fillStyle='#8fd6ff';g.fillRect(0,0,w,h*.62);g.fillStyle='#7ed26a';g.fillRect(0,h*.62,w,h*.38);
  g.fillStyle='#ffd23a';g.beginPath();g.arc(80,70,40,0,Math.PI*2);g.fill();g.strokeStyle='#ffb000';g.lineWidth=8;for(let k=0;k<10;k++){let a=k/10*Math.PI*2;g.beginPath();g.moveTo(80+Math.cos(a)*52,70+Math.sin(a)*52);g.lineTo(80+Math.cos(a)*74,70+Math.sin(a)*74);g.stroke()}
  g.fillStyle='#ffffff';for(const [cx,cy] of [[300,60],[400,90]]){g.beginPath();g.arc(cx,cy,24,0,7);g.arc(cx+26,cy-8,28,0,7);g.arc(cx+54,cy,22,0,7);g.fill()}
  // il castello e noi minuscoli
  g.fillStyle='#ff7a6a';g.fillRect(250,150,120,100);g.fillStyle='#ffd84a';g.fillRect(230,120,36,130);g.fillRect(354,120,36,130);g.fillStyle='#9b6cf0';for(const cx of [248,372]){g.beginPath();g.moveTo(cx-24,122);g.lineTo(cx,80);g.lineTo(cx+24,122);g.fill()}
  g.fillStyle='#7a4a24';g.beginPath();g.arc(310,250,26,Math.PI,0);g.fill();
  g.strokeStyle='#2a2a2a';g.lineWidth=5;[[110,300,'#ff4f6d'],[160,310,'#3ea8f5'],[440,300,'#3fcf8e']].forEach(([cx,cy,c])=>{g.fillStyle=c;g.beginPath();g.arc(cx,cy-46,16,0,7);g.fill();g.beginPath();g.moveTo(cx,cy-30);g.lineTo(cx,cy);g.moveTo(cx,cy-20);g.lineTo(cx-16,cy-10);g.moveTo(cx,cy-20);g.lineTo(cx+16,cy-10);g.moveTo(cx,cy);g.lineTo(cx-12,cy+22);g.moveTo(cx,cy);g.lineTo(cx+12,cy+22);g.stroke()});
  g.fillStyle='#c2416b';g.font='700 34px "Comic Sans MS",system-ui';g.fillText('STAR PARTY!!',150,372)});
 let sheet=new T.Mesh(new T.PlaneGeometry(36,27),new T.MeshStandardMaterial({map:t,roughness:.9}));sheet.rotation.set(-Math.PI/2,0,ry);sheet.position.set(x,F.heightAt(x,z)+.08,z);sheet.receiveShadow=true;scene.add(sheet);
 kr.mark(x,z,20);
 // scatola dei pastelli aperta
 {let bx=x-24,bz=z-8;B.add('boxB','#ffd84a',[bx,0,bz],[12,3,7],.5,{rough:.5});B.add('box','#3ea8f5',[bx,1.8,bz],[12.2,1.2,7.2],.5,{rough:.5});
  for(let k=0;k<8;k++){let c=TOY[k%7];let px=bx+Math.cos(.5)*(-4.5+k*1.3),pz=bz-Math.sin(.5)*(-4.5+k*1.3);B.add('cyl',c,[px,3.4,pz],[.5,4,.5],0,{rough:.5});B.add('cone',c,[px,5.9,pz],[.5,1.1,.5],0,{rough:.5})}kr.mark(bx,bz,8)}
}

// ---------- negozi e caselle a tema ----------
function cardboardShop(o,x,z,ry){
 const {T,scene,field:F,batch:B}=o,y=F.heightAt(x,z),c=Math.cos(ry),s=Math.sin(ry);
 const at=(lx,lz)=>[x+lx*c+lz*s,z-lx*s+lz*c];
 let [bx,bz]=at(0,-.6);B.add('boxB','#c99a5e',[bx,y,bz],[7,4.2,4.4],ry,{rough:.9});B.add('box','#b5854c',[bx,y+4.25,bz],[7.2,.3,4.6],ry,{rough:.9});
 for(const sx of [-3.2,3.2]){let [px,pz]=at(sx,-2.4);B.add('cyl','#ffffff',[px,y+3.6,pz],[.18,7.2,.18],ry,{})}
 for(let k=0;k<6;k++){let [px,pz]=at(-3.1+k*1.24,.4);B.add('box',k%2?'#ffffff':'#ff4f6d',[px,y+7.4,pz],[1.24,.3,3.8],ry,{rough:.6,rx:-.35})}
 for(let k=0;k<3;k++){let [px,pz]=at(-2+k*2,.6);B.add('ball',TOY[k+1],[px,y+5,pz],[.8,.8,.8],0,{rough:.4})}
}
function piggyBank(o,x,z,ry,s){
 const {T,scene,field:F}=o,g=new T.Group(),pink=o.mat('#ff9fc0',{rough:.3,metal:.05}),dk=o.mat('#d9668f',{rough:.4}),sp=new T.SphereGeometry(1,20,14);
 const S=(mat,p,sc,rot,geo=sp)=>{let m=new T.Mesh(geo,mat);m.position.set(...p);m.scale.set(...sc);if(rot)m.rotation.set(...rot);m.castShadow=true;g.add(m)};
 S(pink,[0,3,0],[2.8,2.6,3.4]);let sn=new T.CylinderGeometry(1,1,1,16);sn.rotateX(Math.PI/2);S(pink,[0,3.1,3.4],[1.1,.9,.8],null,sn);S(dk,[-.35,3.1,3.82],[.18,.25,.05]);S(dk,[.35,3.1,3.82],[.18,.25,.05]);
 for(const e of [-1,1]){S(o.mat('#222'),[e*1,4,2.85],[.25,.3,.2]);let ear=new T.ConeGeometry(.8,1.3,8);S(pink,[e*1.3,5.3,1.6],[1,1,.5],[.3,0,e*-.4],ear);for(const f of [-1.6,1.6])S(pink,[e*1.4,.6,f],[.7,1,.7],null,sn)}
 S(o.mat('#4a2440'),[0,5.55,0],[.25,.1,1.4],null,new T.BoxGeometry(1,1,1));
 let coin=new T.Mesh(new T.CylinderGeometry(1,1,.25,20),o.mat('#ffcf3d',{metal:.8,rough:.25,em:'#ffb000',ei:.25}));coin.rotation.set(Math.PI/2,0,Math.PI/2);coin.position.y=6.4;coin.userData.keep=true;g.add(coin);o.anim.push(t=>{coin.position.y=6.1+Math.abs(Math.sin(t*1.6))*1.2;coin.rotation.y=t*2});
 g.position.set(x,F.heightAt(x,z),z);g.rotation.y=ry;g.scale.setScalar(s);o.decor.add(g)}
function brick(o,x,z,y0,ry,col,kind){
 const {field:F,batch:B}=o,y=F.heightAt(x,z)+y0,c=Math.cos(ry),s=Math.sin(ry),L=kind==='8'?4.8:2.4,Wd=2.4;
 B.add('boxB',col,[x,y,z],[L,1.45,Wd],ry,{rough:.25});
 for(let i=0;i<(kind==='8'?4:2);i++)for(let j=0;j<2;j++){let lx=-L/2+.6+i*1.2,lz=-Wd/2+.6+j*1.2;B.add('cyl',col,[x+lx*c+lz*s,y+1.6,z-lx*s+lz*c],[.37,.36,.37],0,{rough:.25})}}

// ---------- giocattoli sparsi ----------
function scatterToys(o){
 const {T,scene,field:F,batch:B,rand:R,mobile,kr}=o;
 const spot=(r,minRoad=5.4,tries=60)=>{for(let k=0;k<tries;k++){let x=L0.x0+6+R()*(L0.x1-L0.x0-12),z=L0.z0+6+R()*(L0.z1-L0.z0-12);if(kr.free(x,z)&&F.distAt(x,z)>minRoad){kr.mark(x,z,r);return [x,z]}}return null};
 const L0=o.L.ROOM;
 // pastelli
 for(let k=0;k<(mobile?34:64);k++){let p=spot(1.4);if(!p)continue;let [x,z]=p,c=TOY[k%7],ry=R()*Math.PI*2,y=F.heightAt(x,z)+.55,dx=Math.sin(ry),dz=Math.cos(ry);
  B.add('cyl6',c,[x,y,z],[.55,7,.55],ry,{rough:.55,rx:Math.PI/2});B.add('cyl6','#fff3dc',[x+dx*3.2,y,z+dz*3.2],[.57,1.6,.57],ry,{rough:.7,rx:Math.PI/2});B.add('cone',c,[x+dx*4.1,y,z+dz*4.1],[.42,1.2,.42],ry,{rough:.5,rx:Math.PI/2})}
 // mattoncini
 for(let k=0;k<(mobile?28:52);k++){let p=spot(1.8);if(!p)continue;brick(o,p[0],p[1],0,R()*6,TOY[k%6],k%3?'4':'8');if(k%5===0)brick(o,p[0]+.3,p[1]-.2,1.45,R()*6,TOY[(k+2)%6],'4')}
 // biglie di vetro
 {let gm=new T.MeshStandardMaterial({color:'#ffffff',roughness:.05,metalness:.1,transparent:true,opacity:.82});let gl=[];for(let k=0;k<(mobile?22:42);k++){let p=spot(1);if(p)gl.push(p)}
  let im=new T.InstancedMesh(new T.SphereGeometry(1,16,12),gm,gl.length),mm=new T.Matrix4(),col=new T.Color();gl.forEach(([x,z],k)=>{let r=.7+(k%3)*.2;mm.makeScale(r,r,r).setPosition(x,F.heightAt(x,z)+r,z);im.setMatrixAt(k,mm);im.setColorAt(k,col.set(['#7fd4ff','#ff8fb1','#a8ff9a','#ffe27a','#c9a6ff'][k%5]))});im.castShadow=true;scene.add(im)}
 // cubi con le lettere
 {let list=[];for(let k=0;k<(mobile?24:44);k++){let s=2.4+R()*1.4,p=spot(s);if(!p)continue;list.push([p[0],F.heightAt(p[0],p[1]),p[1],s,R()*6,Math.floor(R()*32)]);if(R()<.25)list.push([p[0]+.3,F.heightAt(p[0],p[1])+s,p[1],s*.8,R()*6,Math.floor(R()*32)])}letterBlocks(o,list)}
 // tessere di puzzle
 {let sh=new T.Shape();sh.moveTo(-1.5,-1.5);sh.lineTo(-.4,-1.5);sh.absarc(0,-1.5,.45,Math.PI,0,true);sh.lineTo(1.5,-1.5);sh.lineTo(1.5,-.4);sh.absarc(1.5,0,.45,-Math.PI/2,Math.PI/2,false);sh.lineTo(1.5,1.5);sh.lineTo(.4,1.5);sh.absarc(0,1.5,.45,0,Math.PI,false);sh.lineTo(-1.5,1.5);sh.lineTo(-1.5,-1.5);
  let g=new T.ExtrudeGeometry(sh,{depth:.35,bevelEnabled:false});g.rotateX(-Math.PI/2);for(let k=0;k<(mobile?12:22);k++){let p=spot(2.6);if(!p)continue;let s=1.3+R()*.5;B.add(g,TOY[k%6],[p[0],F.heightAt(p[0],p[1])+.02,p[1]],[s,s,s],R()*6,{rough:.6})}}
 // macchinine, paperelle, palle, trottole, aeroplanini di carta
 for(let k=0;k<(mobile?4:8);k++){let p=spot(3.2);if(p)toyCar(o,p[0],p[1],R()*6,.9+R()*.3,TOY[k%6],false)}
 for(let k=0;k<(mobile?3:5);k++){let p=spot(3);if(!p)continue;let [x,z]=p,y=F.heightAt(x,z),ry=R()*6,dx=Math.sin(ry),dz=Math.cos(ry),s=1+R()*.4;B.add('ball','#ffd84a',[x,y+1.6*s,z],[2*s,1.6*s,2.4*s],ry,{rough:.25});B.add('ball','#ffd84a',[x+dx*1.4*s,y+3.6*s,z+dz*1.4*s],[1.3*s,1.3*s,1.3*s],0,{rough:.25});B.add('cone','#ff8a1f',[x+dx*2.8*s,y+3.4*s,z+dz*2.8*s],[.5*s,1.2*s,.5*s],ry,{rough:.3,rx:Math.PI/2});for(const e of [-1,1])B.add('ball','#111',[x+dx*2.3*s+dz*e*.6*s,y+3.9*s,z+dz*2.3*s-dx*e*.6*s],[.2*s,.2*s,.2*s],0,{})}
 for(let k=0;k<(mobile?2:3);k++){let p=spot(5);if(!p)continue;let r=2.6+R()*1.6,m=new T.Mesh(new T.SphereGeometry(r,24,16),new T.MeshStandardMaterial({map:canvasTex(T,256,128,(q,W,H)=>{let c=[['#ff4f6d','#ffd84a'],['#3ea8f5','#ffffff'],['#3fcf8e','#9b6cf0']][k%3];for(let i=0;i<8;i++){q.fillStyle=c[i%2];q.fillRect(i*W/8,0,W/8+1,H)}q.fillStyle='#fff';q.beginPath();q.arc(W/2,H/2,14,0,7);q.fill()}),roughness:.35}));m.position.set(p[0],F.heightAt(p[0],p[1])+r,p[1]);m.rotation.set(R(),R(),R());m.castShadow=true;o.occlude(m.material);scene.add(m)}
 const tops=[];for(let k=0;k<(mobile?2:4);k++){let p=spot(2.6);if(!p)continue;let g=new T.Group();g.position.set(p[0],F.heightAt(p[0],p[1]),p[1]);scene.add(g);let c1=new T.Mesh(new T.ConeGeometry(2,2.4,16),o.mat(TOY[k%6],{rough:.4}));c1.rotation.x=Math.PI;c1.position.y=1.2;g.add(c1);let c2=new T.Mesh(new T.CylinderGeometry(2,1.8,1.2,16),o.mat(TOY[(k+3)%6],{rough:.4}));c2.position.y=3;g.add(c2);let st=new T.Mesh(new T.CylinderGeometry(.3,.3,2.2,8),o.mat('#ffffff'));st.position.y=4.6;g.add(st);c1.castShadow=c2.castShadow=true;flatten(T,g);tops.push(g)}
 o.anim.push(t=>{tops.forEach((g,k)=>{g.rotation.y=t*(6+k);g.rotation.z=Math.sin(t*1.3+k)*.12})});
 {let pg=new T.BufferGeometry();pg.setAttribute('position',new T.Float32BufferAttribute([0,.9,4, -3.2,.6,-2, 0,.2,-1.6, 0,.9,4, 0,.2,-1.6, 3.2,.6,-2, 0,.9,4, 0,-.6,-1.8, 0,.2,-1.6],3));pg.computeVertexNormals();
  for(let k=0;k<(mobile?2:4);k++){let p=spot(4);if(!p)continue;let m=new T.Mesh(pg,o.mat('#ffffff',{side:1,rough:.9}));m.position.set(p[0],F.heightAt(p[0],p[1])+.7,p[1]);m.rotation.y=R()*6;m.scale.setScalar(1.3);m.castShadow=true;scene.add(m)}}
}
