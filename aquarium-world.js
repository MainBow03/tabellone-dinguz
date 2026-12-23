// Star Party — Acquario Gigante: fondale marino 3D.
// Tunnel degli Squali di vetro con gli squali che girano sopra le pedine, banchi di pesci,
// barriera corallina, foresta di alghe, relitto del galeone, grotta delle meduse, balena e mante.
import {ribbonGeo} from './city-xl-3d.js?v=4';

const sstep=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

export const AQUA_LOOK={hemi:['#a6ecff','#4b6a62',1.25],sun:['#e4fbff',2.5],sunDir:[-.22,.92,.32],fill:['#4fb2ff',.55,[60,40,140]],fog:'#1a6d8c',clear:'#1a6d8c',exposure:1.1,
 post:{strength:.5,vignette:.34,sat:1.12,warm:-.07},sky:'ocean',wall:'#8a9aa0',road:'stone',roadColor:'#ddd2b6',curb:'#6f8c90',far:['#b9ab84','#b9ab84','#1a6d8c'],tileGlow:.26,
 fogK:[.95,12,3.6,170],zone:{stone:'#9cc0c8',floor:'#e6f7ff',sign:['#0f78a8','#08446a']}};

export function aquaGround(o,x,z,h,d,tmp){
 const G=aquaGround.c||(aquaGround.c={a:new o.T.Color('#d8c697'),b:new o.T.Color('#c9b688'),grass:new o.T.Color('#6f9a4e'),rock:new o.T.Color('#7d8a86'),path:new o.T.Color('#e3d8bd'),deep:new o.T.Color('#5f8f95')});
 let n=Math.sin(x*.17+z*.11)*.5+Math.sin(x*.05-z*.08)*.5;
 tmp.copy(G.a).lerp(G.b,.5+.5*n);
 // prateria di posidonia a sud e chiazze verdi qua e là
 let g=sstep(78,88,z)*sstep(-2,12,x)*(.55+.45*Math.sin(x*.21+z*.07));g=Math.max(g,sstep(.55,.9,Math.sin(x*.09+1.3)*Math.sin(z*.13+.4))*.5);tmp.lerp(G.grass,Math.max(0,g)*.55);
 if(h>1.6)tmp.lerp(G.rock,sstep(1.6,4,h)*.8);
 if(h<-1.2)tmp.lerp(G.deep,sstep(-1.2,-6,h));
 if(d<4.8)tmp.lerp(G.path,(1-sstep(3.4,4.8,d))*.6);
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

const CAUSTIC=`
float aqCaus(vec2 p,float t){p*=.32;float c=0.;vec2 q=p;
 for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.7+t*.55+float(i)),cos(q.x*1.4-t*.45+float(i)*1.7))*.55;c+=.42/(1.+abs(sin(q.x*2.1)+sin(q.y*2.3))*7.);}
 return pow(c,1.6);}`;
/** Riflessi di luce ondeggianti (caustiche) su sabbia e sentieri. */
function addCaustics(mat,varName,time,k){
 if(!mat||mat.userData.aqCaus)return;mat.userData.aqCaus=true;let prev=mat.onBeforeCompile,key=mat.customProgramCacheKey;
 mat.onBeforeCompile=function(sh,r){if(prev)prev.call(this,sh,r);sh.uniforms.uAqT=time;
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uAqT;'+CAUSTIC).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(.75,1.,1.05)*aqCaus(${varName}.xz,uAqT)*${k.toFixed(2)};`)};
 let base=key?key.call(mat):'';mat.customProgramCacheKey=()=>base+'|aqc';mat.needsUpdate=true;
}

export function buildAquarium(o,map){
 const {T,scene,field:F,L,batch:B,rand:R,mobile}=o;
 const gx0=-40,gz0=-46,GW=260,GH=174,occ=new Uint8Array(GW*GH);
 const cell=(x,z)=>{let i=Math.floor(x-gx0),j=Math.floor(z-gz0);return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i};
 const mark=(x,z,r)=>{for(let j=Math.floor(z-r);j<=z+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++)if(Math.hypot(i+.5-x,j+.5-z)<=r){let k=cell(i+.5,j+.5);if(k>=0)occ[k]=1}};
 const free=(x,z)=>{let k=cell(x,z);return k>=0&&!occ[k]};
 for(let z=gz0;z<gz0+GH;z++)for(let x=gx0;x<gx0+GW;x++){let cx=x+.5,cz=z+.5;if(F.distAt(cx,cz)<4.6)occ[cell(cx,cz)]=1}
 mark(L.START_ZONE.x,L.START_ZONE.z,L.START_ZONE.r+2.5);
 o.aq={mark,free,bubbles:[],fishSchools:[]};
 // fondale lontano sotto tutto (copre i bordi del terreno visti dall'alto)
 {let g=new T.CircleGeometry(900,48);g.rotateX(-Math.PI/2);let m=new T.Mesh(g,new T.MeshStandardMaterial({color:'#8fa58f',roughness:1}));m.position.set(90,-18,45);scene.add(m)}
 // caustiche su terreno e sentieri
 addCaustics(o.terrain?.material,'vIW',o.time,.55);
 scene.traverse(m=>{let k=m.material?.customProgramCacheKey?.();if(k&&String(k).startsWith('cxl-road'))addCaustics(m.material,'vCW',o.time,.38)});

 const span=L.tunnelSpan(F.roads[0].pts);
 sharkTunnel(o,span);
 wreck(o,L.WRECK);
 jellyGrotto(o,L.GROTTO);
 // negozi: sottomarini gialli parcheggiati accanto alla casella
 map.tiles.forEach((t,i)=>{if(t!=='shop')return;let [x,z]=L.TILE_POS[i],best=null;for(let a=0;a<16;a++){let an=a/16*Math.PI*2,px=x+Math.cos(an)*7.6,pz=z+Math.sin(an)*7.6,s=F.distAt(px,pz);if(s>5.4&&free(px,pz)&&(!best||s>best.s))best={x:px,z:pz,s}}if(best){submarine(o,best.x,best.z,Math.atan2(x-best.x,z-best.z));mark(best.x,best.z,4.2)}});
 // conchiglie giganti accanto alle caselle conchiglia
 map.tiles.forEach((t,i)=>{if(t!=='shell')return;let [x,z]=L.TILE_POS[i],best=null;for(let a=0;a<12;a++){let an=a/12*Math.PI*2,px=x+Math.cos(an)*5.4,pz=z+Math.sin(an)*5.4,s=F.distAt(px,pz);if(s>4.2&&free(px,pz)&&(!best||s>best.s))best={x:px,z:pz,s}}if(best){giantClam(o,best.x,best.z,Math.atan2(x-best.x,z-best.z));mark(best.x,best.z,2.2)}});
 // correnti: colonne di bolle che salgono dalle caselle corrente
 map.tiles.forEach((t,i)=>{if(t==='tide'){let [x,z]=L.TILE_POS[i];for(let k=0;k<3;k++)o.aq.bubbles.push([x+Math.cos(k*2.1)*2.6,z+Math.sin(k*2.1)*2.6,10])}});
 // ---- boe luminose lungo i sentieri ----
 F.roads.forEach((r,ri)=>{for(let i=0;i<r.pts.length-2;i+=ri?16:14){let [x,z]=r.pts[i],[x2,z2]=r.pts[i+2],tx=x2-x,tz=z2-z,l=Math.hypot(tx,tz)||1,nx=-tz/l,nz=tx/l,side=(i/14|0)%2?1:-1,lx=x+nx*side*3.9,lz=z+nz*side*3.9;if(ri===0&&i>span[0]-6&&i<span[1]+6)continue;if(F.distAt(lx,lz)>3.6&&free(lx,lz))seaLamp(o,lx,lz)}});
 // ---- barriera corallina ----
 const reefAt=(x,z)=>{let k=0;k+=1.4*Math.exp(-((x-L.REEF.x)**2/900+(z-L.REEF.z)**2/120));k+=.9*sstep(76,92,z);k+=.7*Math.exp(-((x-45)**2+(z-38)**2)/260);k+=.7*Math.exp(-((x-128)**2+(z-50)**2)/300);return .12+k};
 let corals=0,maxC=mobile?260:480;
 for(let k=0;k<9000&&corals<maxC;k++){let x=-20+R()*220,z=-12+R()*118;if(!free(x,z)||F.distAt(x,z)<5.4)continue;if(L.KELP.some(q=>Math.hypot(x-q.x,z-q.z)<q.r*.8))continue;if(R()>reefAt(x,z)*.55)continue;
  let s=.7+R()*.8,kind=R();if(kind<.28)coralBranch(o,x,z,s);else if(kind<.45)brainCoral(o,x,z,s);else if(kind<.6)fanCoral(o,x,z,s);else if(kind<.72)tubeSponge(o,x,z,s);else if(kind<.86)anemone(o,x,z,s);else rockPile(o,x,z,s*1.3);mark(x,z,1.6*s);corals++}
 // stelle marine e ricci sulla sabbia
 for(let k=0;k<(mobile?70:140);k++){let x=-10+R()*200,z=-6+R()*104;if(!free(x,z)||F.distAt(x,z)<4.8)continue;let y=F.heightAt(x,z);if(R()<.6)starfish(o,x,y,z,.35+R()*.3,['#ff7a45','#ff5470','#ffb347','#c77dff'][k%4]);else{B.add('ico','#3b2350',[x,y+.25,z],[.4,.32,.4],R()*6,{flat:true});for(let q=0;q<7;q++){let a=q/7*Math.PI*2;B.add('cone','#4b2d63',[x+Math.cos(a)*.38,y+.32,z+Math.sin(a)*.38],[.05,.5,.05],0,{rx:Math.sin(a)*1.1,rz:-Math.cos(a)*1.1,noShadow:true})}}}
 // massi
 for(let k=0;k<(mobile?60:120);k++){let x=-30+R()*240,z=-30+R()*140;if(!free(x,z)||F.distAt(x,z)<6)continue;let y=F.heightAt(x,z),s=.8+R()*1.8;B.add('ico',['#7d8a86','#6c7a7a','#8a9592'][k%3],[x,y+.2*s,z],[s*1.2,s*.7,s],R()*6,{flat:true});mark(x,z,s)}
 kelp(o);
 fishSchools(o,span);
 sharksExtra(o);
 bigCreatures(o);
 godRays(o);
 bubbles(o);
}

// ---------- tunnel degli squali ----------
function sharkTunnel(o,[i0,i1]){
 const {T,scene,field:F,batch:B,anim}=o,road=F.roads[0],P=road.pts.slice(i0,i1+1),H=road.h.slice(i0,i1+1),n=P.length,Rt=4.5;
 const frame=i=>{let a=P[Math.max(0,i-2)],b=P[Math.min(n-1,i+2)],tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz)||1;return {x:P[i][0],z:P[i][1],y:H[i]+.05,tx:tx/l,tz:tz/l,nx:-tz/l,nz:tx/l}};
 // vetro: mezzo cilindro con bordi più luminosi (effetto Fresnel)
 {let seg=26,pos=[],nor=[],uv=[],idx=[];for(let i=0;i<n;i++){let f=frame(i);for(let k=0;k<=seg;k++){let a=k/seg*Math.PI,ca=Math.cos(a),sa=Math.sin(a);pos.push(f.x+f.nx*ca*Rt,f.y-.3+sa*Rt*1.02,f.z+f.nz*ca*Rt);nor.push(f.nx*ca,sa,f.nz*ca);uv.push(k/seg,i/(n-1))}}
  for(let i=0;i<n-1;i++)for(let k=0;k<seg;k++){let a=i*(seg+1)+k,b=a+seg+1;idx.push(a,b,a+1,a+1,b,b+1)}
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  let m=new T.MeshStandardMaterial({color:'#c9f3ff',roughness:.18,metalness:.15,transparent:true,opacity:.12,depthWrite:false,side:T.DoubleSide});
  m.onBeforeCompile=sh=>{sh.uniforms.uT=o.time;sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uT;').replace('#include <opaque_fragment>',`#include <opaque_fragment>
   {float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.2);gl_FragColor.rgb+=vec3(.55,.9,1.)*fr*.35;gl_FragColor.a=.1+.42*fr;
    float sw=smoothstep(.97,1.,sin(vViewPosition.x*.08+vViewPosition.y*.05+uT*.6));gl_FragColor.rgb+=vec3(.6,.9,1.)*sw*.25;gl_FragColor.a+=sw*.08;}`)};
  m.customProgramCacheKey=()=>'aq-glass';
  let glass=new T.Mesh(g,m);glass.renderOrder=8;scene.add(glass)}
 // archi d'acciaio, zoccoli e strisce di luce
 let rib=new T.TorusGeometry(Rt+.08,.16,6,24,Math.PI);
 for(let i=0;i<n;i+=6){let f=frame(i);B.add(rib,'#3e4f5c',[f.x,f.y-.3,f.z],[1,1,1],Math.atan2(f.tx,f.tz),{metal:.6,rough:.35})}
 for(let s of [-1,1]){let pts=[],hs=[];for(let i=0;i<n;i++){let f=frame(i);pts.push([f.x+f.nx*s*(Rt-.1),f.z+f.nz*s*(Rt-.1)]);hs.push(f.y)}
  let base=new T.Mesh(ribbonGeo(T,pts,hs,.9,.18),o.mat('#7a8f98',{rough:.6}));scene.add(base);
  let led=new T.Mesh(ribbonGeo(T,pts.map(([x,z],i)=>{let f=frame(i);return [x-f.nx*s*.5,z-f.nz*s*.5]}),hs,.18,.2),new T.MeshBasicMaterial({color:'#7ff6ff',toneMapped:false}));scene.add(led)}
 // portali d'ingresso con l'insegna
 let cv=document.createElement('canvas');cv.width=1024;cv.height=200;let x2=cv.getContext('2d');let gr=x2.createLinearGradient(0,0,0,200);gr.addColorStop(0,'#0f78a8');gr.addColorStop(1,'#08446a');x2.fillStyle=gr;x2.beginPath();x2.roundRect(8,8,1008,184,70);x2.fill();x2.lineWidth=12;x2.strokeStyle='#8ff3ff';x2.stroke();x2.fillStyle='#ffffff';x2.font='900 92px system-ui,sans-serif';x2.textAlign='center';x2.textBaseline='middle';x2.fillText('🦈 TUNNEL DEGLI SQUALI',512,106);
 let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
 for(const [i,dir] of [[0,1],[n-1,-1]]){let f=frame(i),ry=Math.atan2(f.tx,f.tz);let ring=new T.Mesh(new T.TorusGeometry(Rt+.25,.42,10,32,Math.PI),o.mat('#e6f4f8',{rough:.4,metal:.3}));ring.position.set(f.x,f.y-.3,f.z);ring.rotation.y=ry;ring.castShadow=true;scene.add(ring);
  for(let s of [-1,1])B.add('box','#d3e6ec',[f.x+f.nx*s*(Rt+.3),f.y+.6,f.z+f.nz*s*(Rt+.3)],[1.1,1.8,1.1],ry,{});
  for(let back of [0,1]){let sign=new T.Mesh(new T.PlaneGeometry(8.4,1.64),new T.MeshStandardMaterial({map:tex,emissive:'#ffffff',emissiveMap:tex,emissiveIntensity:.45,transparent:true}));sign.position.set(f.x-f.tx*dir*(back?-.06:.06),f.y+Rt+1.3,f.z-f.tz*dir*(back?-.06:.06));sign.rotation.y=ry+(dir>0?Math.PI:0)+(back?Math.PI:0);scene.add(sign)}
  let post=o.mat('#e6f4f8',{rough:.4,metal:.3});for(let s of [-1,1]){let p=new T.Mesh(new T.CylinderGeometry(.12,.12,1.4,6),post);p.position.set(f.x+f.nx*s*3.2,f.y+Rt+.2,f.z+f.nz*s*3.2);scene.add(p)}}
 o.aq.mark&&P.forEach(([x,z])=>o.aq.mark(x,z,Rt+1.4));
 // squali che girano intorno e sopra il tunnel
 let mid=frame(n>>1),loop=[];
 const side=(s,lat,y,rev)=>{let out=[];for(let i=0;i<n;i+=10){let f=frame(i);out.push(new T.Vector3(f.x+f.nx*s*lat,f.y+y,f.z+f.nz*s*lat))}return rev?out.reverse():out};
 {let a=frame(0),b=frame(n-1);loop=[...side(1,7.2,3.6),new T.Vector3(b.x+b.tx*9,b.y+6,b.z+b.tz*9),...side(-1,4.2,8.8,true),new T.Vector3(a.x-a.tx*9,a.y+7,a.z-a.tz*9)]}
 let curve=new T.CatmullRomCurve3(loop,true,'centripetal');
 let loop2=[...side(-1,8.5,5.2),(()=>{let b=frame(n-1);return new T.Vector3(b.x+b.tx*12,b.y+9,b.z+b.tz*12)})(),...side(1,3,10.5,true),(()=>{let a=frame(0);return new T.Vector3(a.x-a.tx*12,a.y+8,a.z-a.tz*12)})()];
 let curve2=new T.CatmullRomCurve3(loop2,true,'centripetal');
 const sharks=[];
 for(let k=0;k<5;k++)sharks.push({m:makeShark(o,k===2?8.2:5.6+k*.35,k===2?'#53606b':'#6f8796'),cur:curve,u:k/5,sp:.011+k*.0012});
 for(let k=0;k<3;k++)sharks.push({m:makeShark(o,5.2+k*.4,k===1?'#5a6f7c':'#7a8c96',k===1),cur:curve2,u:k/3+.1,sp:-.0105-k*.001});
 let p=new T.Vector3(),tg=new T.Vector3();
 anim.push((t,dt)=>{for(const s of sharks){s.u=((s.u+s.sp*dt*(s.sp>0?1:1))%1+1)%1;s.cur.getPointAt(s.u,p);s.cur.getTangentAt(s.u,tg);if(s.sp<0)tg.negate();s.m.position.copy(p);s.m.lookAt(p.x+tg.x,p.y+tg.y,p.z+tg.z);
  let w=Math.sin(t*3.2+s.u*40);s.m.rotateY(w*.07);s.m.rotateZ(-tg.x*0+Math.sin(t*.7+s.u*9)*.12);s.m.userData.tail.rotation.y=Math.sin(t*3.2+s.u*40+1.2)*.42}});
 o.tunnelMid=mid;
}

/** Squalo: corpo affusolato (tornio) con dorso grigio e ventre bianco, pinne e coda che si muove. */
function makeShark(o,len,back='#6f8796',hammer=false){
 const {T,scene}=o,g=new T.Group();
 const prof=[[0,-.5],[.035,-.47],[.07,-.4],[.115,-.28],[.155,-.12],[.172,.02],[.168,.16],[.14,.28],[.1,.38],[.055,.45],[.018,.495],[0,.5]].map(([r,y])=>new T.Vector2(r,y));
 let geo=new T.LatheGeometry(prof,16);geo.rotateX(Math.PI/2);geo.scale(.9,1,1);geo.computeVertexNormals();
 let nr=geo.attributes.normal,ps=geo.attributes.position,col=new Float32Array(ps.count*3),cb=new T.Color(back),cw=new T.Color('#eef3f4'),c=new T.Color();
 for(let k=0;k<ps.count;k++){let t=sstep(-.35,.25,nr.getY(k));c.copy(cw).lerp(cb,t);col[k*3]=c.r;col[k*3+1]=c.g;col[k*3+2]=c.b}
 geo.setAttribute('color',new T.BufferAttribute(col,3));
 let bm=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.05});o.occlude(bm);
 let body=new T.Mesh(geo,bm);body.castShadow=true;g.add(body);
 let fm=o.mat(back,{rough:.6,side:1});
 const fin=(pts,rot)=>{let sh=new T.Shape();sh.moveTo(pts[0][0],pts[0][1]);for(let k=1;k<pts.length;k++)sh.lineTo(pts[k][0],pts[k][1]);let gg=new T.ShapeGeometry(sh);rot(gg);let m=new T.Mesh(gg,fm);m.castShadow=true;return m};
 // pinna dorsale (piano YZ)
 g.add(fin([[.12,.14],[-.08,.14],[-.15,.36],[-.07,.33]],gg=>gg.rotateY(-Math.PI/2)));
 g.add(fin([[-.3,.07],[-.36,.07],[-.39,.14]],gg=>gg.rotateY(-Math.PI/2)));
 // pinne pettorali (piano XZ, inclinate in giù)
 for(let s of [-1,1]){let m=fin([[0,.17],[0,.04],[s*.32,-.06]],gg=>gg.rotateX(Math.PI/2));m.position.set(s*.12,-.07,0);m.rotation.z=s*-.35;g.add(m)}
 // coda a mezzaluna, in un gruppo che oscilla
 let tail=new T.Group();tail.position.z=-.44;g.add(tail);tail.add(fin([[.04,0],[-.16,.3],[-.09,.02],[-.11,-.15],[.04,0]],gg=>gg.rotateY(-Math.PI/2)));
 // occhi
 let em=o.mat('#0b0f14',{rough:.2});if(hammer){let hh=new T.Mesh(new T.BoxGeometry(.42,.05,.11),bm);hh.position.set(0,.02,.44);g.add(hh);for(let s of [-1,1]){let e=new T.Mesh(new T.SphereGeometry(.022,8,6),em);e.position.set(s*.21,.03,.45);g.add(e)}}
 else for(let s of [-1,1]){let e=new T.Mesh(new T.SphereGeometry(.018,8,6),em);e.position.set(s*.075,.04,.34);g.add(e)}
 // bocca e branchie
 let mouth=new T.Mesh(new T.TorusGeometry(.06,.008,4,12,Math.PI),em);mouth.position.set(0,-.06,.37);mouth.rotation.x=Math.PI/2;g.add(mouth);
 for(let s of [-1,1])for(let q=0;q<3;q++){let gl=new T.Mesh(new T.BoxGeometry(.004,.07,.008),em);gl.position.set(s*.16,0,.2-q*.03);g.add(gl)}
 tail.userData.keep=true;flatten(T,g);g.scale.setScalar(len);g.userData.tail=tail;scene.add(g);return g;
}

function sharksExtra(o){
 // uno squalo martello solitario che pattuglia la barriera
 const {T,anim,L}=o,s=makeShark(o,6.4,'#64767f',true),c=L.REEF;
 anim.push(t=>{let a=t*.11,x=c.x+Math.cos(a)*34,z=c.z+Math.sin(a)*9+2,y=7+Math.sin(t*.4)*1.2;s.position.set(x,y,z);s.lookAt(c.x+Math.cos(a+.05)*34,y,c.z+Math.sin(a+.05)*9+2);s.userData.tail.rotation.y=Math.sin(t*3)*.4});
}

// ---------- relitto del galeone ----------
function wreck(o,w){
 const {T,scene,field:F,batch:B,rand:R}=o,y0=F.heightAt(w.x,w.z),g=new T.Group();g.position.set(w.x,y0-1.3,w.z);g.rotation.set(.05,w.ang,.2);scene.add(g);
 let geo=new T.BoxGeometry(w.len,5,7,24,5,6),p=geo.attributes.position;
 for(let k=0;k<p.count;k++){let x=p.getX(k),y=p.getY(k),z=p.getZ(k),t=x/(w.len/2),yb=(y+2.5)/5,bow=t>0?Math.pow(t,2.2):Math.pow(-t,4)*.55;let wf=(1-bow*.92)*(.3+.7*Math.pow(yb,.55));p.setZ(k,z*wf);p.setY(k,y+bow*1.6*yb+(t>0?0:Math.pow(-t,6)*1.4*yb))}
 geo.computeVertexNormals();
 let wood=new T.MeshStandardMaterial({color:'#6b4c35',roughness:.9});wood.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=position;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <color_fragment>',`#include <color_fragment>
  {float pl=fract(vWp.y*2.2);diffuseColor.rgb*=.72+.3*smoothstep(.0,.12,pl)*smoothstep(1.,.88,pl);float alg=smoothstep(.35,.95,(sin(vWp.x*.4)+sin(vWp.x*.17+vWp.y*.9+1.))*.25+.5)*smoothstep(1.8,-2.4,vWp.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.44,.26),alg*.6);}`)};wood.customProgramCacheKey=()=>'aq-wood';o.occlude(wood);
 let hull=new T.Mesh(geo,wood);hull.castShadow=hull.receiveShadow=true;g.add(hull);
 // ponte, albero spezzato, vela strappata
 let deck=new T.Mesh(new T.BoxGeometry(w.len*.72,.3,5.2),o.mat('#5a4030',{rough:.95}));deck.position.set(-w.len*.06,2.2,0);g.add(deck);
 let cabin=new T.Mesh(new T.BoxGeometry(4.6,2.6,5.6),wood);cabin.position.set(-w.len*.36,3.4,0);cabin.castShadow=true;g.add(cabin);
 for(let q=0;q<3;q++){let win=new T.Mesh(new T.CircleGeometry(.35,12),o.mat('#ffcf6a',{em:'#ffb347',ei:1.6,noOcc:true}));win.position.set(-w.len*.36+1.2-q*1.2,3.6,2.81);g.add(win)}
 let mast=new T.Mesh(new T.CylinderGeometry(.32,.42,13,10),o.mat('#4a3426'));mast.position.set(w.len*.06,8,0);mast.rotation.z=-.28;mast.castShadow=true;g.add(mast);
 let yard=new T.Mesh(new T.CylinderGeometry(.18,.18,9,8),o.mat('#4a3426'));yard.position.set(w.len*.06+1.8,12.6,0);yard.rotation.set(.3,0,Math.PI/2-.28);g.add(yard);
 let sail=new T.Mesh(new T.PlaneGeometry(7,5,8,6),new T.MeshStandardMaterial({color:'#cfc3a2',roughness:1,side:T.DoubleSide,transparent:true,opacity:.85}));{let sp=sail.geometry.attributes.position;for(let k=0;k<sp.count;k++){let x=sp.getX(k),y=sp.getY(k);if(y<-1.2&&Math.sin(x*3.1)>.1)sp.setY(k,y+1.6*Math.abs(Math.sin(x*2.3)));sp.setZ(k,Math.sin(y*.8)*.5)}sp.needsUpdate=true}
 sail.position.set(w.len*.06+.9,9.8,.3);sail.rotation.z=-.28;sail.userData.keep=true;g.add(sail);o.anim.push(t=>{sail.rotation.y=Math.sin(t*.6)*.12});
 let mast2=new T.Mesh(new T.CylinderGeometry(.28,.35,5,10),o.mat('#4a3426'));mast2.position.set(-w.len*.25,5.6,0);g.add(mast2);hull.userData.keep=true;flatten(T,g);
 // cannoni, barili e il forziere del tesoro sulla sabbia
 const wx=(d,s)=>[w.x+Math.cos(w.ang)*d-Math.sin(w.ang)*s,w.z-Math.sin(w.ang)*d-Math.cos(w.ang)*s];
 for(let q=0;q<3;q++){let [x,z]=wx(-6+q*6,(q%2?1:-1)*6.2),y=F.heightAt(x,z);B.add('cyl','#2c3238',[x,y+.35,z],[.35,2.4,.35],w.ang+q,{rx:Math.PI/2,metal:.5});B.add('cyl','#3a2a20',[x,y+.25,z+.2],[.5,.3,.5],0,{rx:Math.PI/2})}
 for(let q=0;q<4;q++){let [x,z]=wx(-9+q*5.5,(q%2?-1:1)*(7.4+R()*1.5)),y=F.heightAt(x,z);B.add('cyl','#7a5a3c',[x,y+.55,z],[.6,1.1,.6],0,{rx:q%2?Math.PI/2:0});B.add('torus','#3a3a3a',[x,y+.55,z],[.62,.62,.62],0,{rx:Math.PI/2})}
 {let [x,z]=wx(w.len*.5+3,-2),y=F.heightAt(x,z);chest(o,x,y,z,w.ang+.5);o.aq.bubbles.push([x,z,6]);o.aq.mark(x,z,3)}
 {let [x,z]=wx(-w.len*.55-2,3),y=F.heightAt(x,z);B.add('cyl','#3b4348',[x,y+1.6,z],[.16,3.2,.16],0,{rz:.5,metal:.4});B.add('torus','#3b4348',[x-.9,y+.3,z],[1.1,1.1,1.1],0,{metal:.4})}
 o.aq.mark(w.x,w.z,w.len*.55);o.aq.bubbles.push([w.x-4,w.z,14],[w.x+5,w.z+1,14]);
}
function chest(o,x,y,z,ry){
 const {T,scene,anim}=o,g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;scene.add(g);
 let wood=o.mat('#7a4a22'),gold=o.mat('#ffd34d',{em:'#ffb300',ei:.7,metal:.6,rough:.3});
 let b=new T.Mesh(new T.BoxGeometry(2.2,1.2,1.4),wood);b.position.y=.6;b.castShadow=true;g.add(b);
 let lid=new T.Mesh(new T.CylinderGeometry(.7,.7,2.2,12,1,false,0,Math.PI),wood);lid.rotation.z=Math.PI/2;let lg=new T.Group();lg.position.set(0,1.2,-.7);lid.position.set(0,0,.7);lg.add(lid);g.add(lg);lg.rotation.x=-1.1;
 for(let k=0;k<14;k++){let c=new T.Mesh(new T.CylinderGeometry(.18,.18,.05,10),gold);c.position.set((k%5-2)*.4,1.22+Math.random()*.15,(Math.floor(k/5)-1)*.35);c.rotation.set(Math.random(),0,Math.random()*.5);g.add(c)}
 for(let k=0;k<6;k++){let c=new T.Mesh(new T.CylinderGeometry(.2,.2,.05,10),gold);c.position.set(1.4+Math.random()*.9,.03,Math.random()*1.4-.7);g.add(c)}
 flatten(T,g);let glow=new T.Sprite(new T.SpriteMaterial({map:o.puff,color:'#ffd36a',transparent:true,opacity:.6,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));glow.scale.set(4.5,3,1);glow.position.y=1.6;g.add(glow);anim.push(t=>{glow.material.opacity=.45+.2*Math.sin(t*2.2)});
}

// ---------- grotta delle meduse ----------
function jellyGrotto(o,p){
 const {T,scene,field:F,batch:B,rand:R,anim}=o;
 // arco di roccia sopra il sentiero
 let geo=new T.TorusGeometry(9.5,2.4,10,36,Math.PI),ps=geo.attributes.position;for(let k=0;k<ps.count;k++){let x=ps.getX(k),y=ps.getY(k),z=ps.getZ(k),n=1+.18*Math.sin(x*1.3+y*.7)+.12*Math.sin(y*2.1+z*3)+.1*Math.sin(x*3.7);ps.setXYZ(k,x*(1+.04*Math.sin(y)),y*n*.92,z*n*1.3)}geo.computeVertexNormals();
 let rock=o.mat('#5d6f78',{flat:true,rough:.95});
 let road=F.roads[3]||F.roads[0],best=null;for(let i=0;i<road.pts.length;i++){let d=Math.hypot(road.pts[i][0]-p.x,road.pts[i][1]-p.z);if(!best||d<best.d)best={d,i}}
 let i=best.i,a=road.pts[Math.max(0,i-2)],b=road.pts[Math.min(road.pts.length-1,i+2)],[ax,az]=road.pts[i],ry=Math.atan2(b[0]-a[0],b[1]-a[1]);
 let arch=new T.Mesh(geo,rock);arch.position.set(ax,road.h[i]-1.2,az);arch.rotation.y=ry;arch.castShadow=arch.receiveShadow=true;scene.add(arch);o.aq.mark(ax,az,3);
 // pareti della grotta (massi) e coralli luminosi
 for(let k=0;k<26;k++){let an=R()*Math.PI*2,r=11+R()*9,x=p.x+Math.cos(an)*r*1.3,z=p.z+Math.sin(an)*r*.8;if(F.distAt(x,z)<5.5||!o.aq.free(x,z))continue;let y=F.heightAt(x,z),s=1.6+R()*2.6;B.add('ico','#5d6f78',[x,y+s*.3,z],[s*1.2,s*.9,s],R()*6,{flat:true});o.aq.mark(x,z,s)}
 for(let k=0;k<40;k++){let an=R()*Math.PI*2,r=5+R()*16,x=p.x+Math.cos(an)*r*1.3,z=p.z+Math.sin(an)*r*.8;if(F.distAt(x,z)<4.8||!o.aq.free(x,z))continue;let y=F.heightAt(x,z),col=['#7ff3ff','#ff8ad8','#b58cff'][k%3];B.add('cyl','#d8e6ef',[x,y+.3,z],[.1,.6,.1],0,{noShadow:true});B.add('ball',col,[x,y+.66,z],[.32,.2,.32],0,{em:col,ei:1.8,noShadow:true})}
 // meduse
 const cols=['#ff8ad8','#b58cff','#7ff3ff','#ffb0e6'],jellies=[];
 let bellG=new T.SphereGeometry(1,18,10,0,Math.PI*2,0,Math.PI*.55),innerG=new T.SphereGeometry(.45,10,8),tentMat=new Map(),tentG;
 {let tg=new T.Group(),tmp=new T.MeshBasicMaterial();for(let q=0;q<7;q++){let a=q/7*Math.PI*2,r0=q?.7:0,pts=[];for(let j=0;j<=8;j++)pts.push(new T.Vector3(Math.cos(a)*r0*(1-j*.04)+Math.sin(j*.9+q)*.12,-j*.55,Math.sin(a)*r0*(1-j*.04)+Math.cos(j*.8+q)*.12));tg.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),12,q?.04:.12,4),tmp))}flatten(T,tg);tentG=tg.children[0].geometry}
 const N=o.mobile?12:18;
 for(let k=0;k<N;k++){let an=R()*Math.PI*2,r=3+R()*20,x=p.x+Math.cos(an)*r*1.2,z=p.z+8+Math.sin(an)*r*.75,y=F.heightAt(x,z)+4+R()*8,s=.7+R()*.8,col=cols[k%4];
  let g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(s);scene.add(g);
  let bm=new T.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.9,transparent:true,opacity:.55,roughness:.2,depthWrite:false,side:T.DoubleSide});
  let bell=new T.Mesh(bellG,bm);g.add(bell);let inner=new T.Mesh(innerG,new T.MeshBasicMaterial({color:col,transparent:true,opacity:.7,toneMapped:false}));inner.position.y=.25;inner.scale.y=.6;g.add(inner);
  let tm=tentMat.get(col)||tentMat.set(col,new T.MeshBasicMaterial({color:col,transparent:true,opacity:.45,depthWrite:false,toneMapped:false})).get(col),tb=new T.Mesh(tentG,tm);g.add(tb);let tents=[tb];
  let glow=new T.Sprite(new T.SpriteMaterial({map:o.puff,color:col,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));glow.scale.set(4,4,1);g.add(glow);
  jellies.push({g,bell,inner,tents,y,ph:R()*6,sp:.8+R()*.5,dx:(R()-.5)*.6})}
 anim.push(t=>{for(const j of jellies){let c=t*j.sp+j.ph,pu=Math.sin(c*2.2);j.bell.scale.set(1+.13*pu,1-.17*pu,1+.13*pu);j.g.position.y=j.y+Math.sin(c*.5)*1.6+Math.max(0,pu)*.1;j.g.rotation.z=Math.sin(c*.4)*.15;j.tents.forEach(tb=>{tb.rotation.x=Math.sin(c*1.6)*.1;tb.rotation.z=Math.cos(c*1.3)*.1;tb.scale.y=1+.06*Math.sin(c*2.2-1)})}});
}

// ---------- sottomarino del negozio ----------
function submarine(o,x,z,face){
 const {T,scene,field:F,anim}=o,y=F.heightAt(x,z),g=new T.Group();g.position.set(x,y+2.1,z);g.rotation.y=face+Math.PI/2;scene.add(g);
 let yel=o.mat('#ffc93a',{rough:.35,metal:.2}),dark=o.mat('#2b3b4a',{rough:.4,metal:.4});
 let body=new T.Mesh(new T.CapsuleGeometry(1.5,4.2,8,18),yel);body.rotation.z=Math.PI/2;body.castShadow=true;g.add(body);
 let tower=new T.Mesh(new T.CylinderGeometry(.85,1,1.6,16),yel);tower.position.set(.4,1.8,0);tower.castShadow=true;g.add(tower);
 let peri=new T.Mesh(new T.CylinderGeometry(.1,.1,1.6,8),dark);peri.position.set(.6,3.2,0);g.add(peri);let peri2=new T.Mesh(new T.CylinderGeometry(.1,.1,.6,8),dark);peri2.rotation.z=Math.PI/2;peri2.position.set(.85,3.95,0);g.add(peri2);
 let glass=o.mat('#bff4ff',{em:'#7fe3ff',ei:1.4,noOcc:true});
 for(let q=0;q<3;q++)for(let s of [-1,1]){let w=new T.Mesh(new T.CylinderGeometry(.36,.36,.12,16),glass);w.rotation.x=Math.PI/2;w.position.set(-1.3+q*1.3,.2,s*1.47);g.add(w);let r=new T.Mesh(new T.TorusGeometry(.38,.08,6,16),dark);r.position.copy(w.position);g.add(r)}
 let prop=new T.Group();prop.position.set(-3.75,0,0);g.add(prop);for(let q=0;q<3;q++){let bl=new T.Mesh(new T.BoxGeometry(.08,1.2,.35),dark);bl.rotation.x=q*Math.PI*2/3;bl.position.set(0,0,0);let h=new T.Group();h.rotation.x=q*Math.PI*2/3;bl.position.y=.55;h.add(bl);prop.add(h)}
 for(let s of [-1,1]){let fin=new T.Mesh(new T.BoxGeometry(1,.08,1.1),yel);fin.position.set(-3.1,0,s*.9);g.add(fin);let fv=new T.Mesh(new T.BoxGeometry(1,1.1,.08),yel);fv.position.set(-3.1,s*.9,0);g.add(fv)}
 // insegna NEGOZIO
 let cv=document.createElement('canvas');cv.width=512;cv.height=128;let q=cv.getContext('2d');q.fillStyle='#08446a';q.beginPath();q.roundRect(4,4,504,120,40);q.fill();q.lineWidth=8;q.strokeStyle='#ffd34d';q.stroke();q.fillStyle='#fff';q.font='900 62px system-ui,sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText('🛍 NEGOZIO',256,68);
 let tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;let sg=new T.Mesh(new T.PlaneGeometry(3.2,.8),new T.MeshStandardMaterial({map:tx,emissive:'#ffffff',emissiveMap:tx,emissiveIntensity:.4,transparent:true,side:T.DoubleSide}));sg.position.set(.4,2.95,0);sg.rotation.y=-Math.PI/2;g.add(sg);
 for(let s of [-1,1]){let leg=new T.Mesh(new T.CylinderGeometry(.12,.18,2.2,6),dark);leg.position.set(s*1.4,-1.5,0);g.add(leg)}
 prop.userData.keep=true;flatten(T,g);
 o.aq.bubbles.push([x-Math.cos(face+Math.PI/2)*3.75,z+Math.sin(face+Math.PI/2)*3.75,8]);
 anim.push(t=>{prop.rotation.x=t*2.6;g.position.y=y+2.1+Math.sin(t*.9+x)*.18});
}

function giantClam(o,x,z,face){
 const {T,scene,field:F,anim}=o,y=F.heightAt(x,z),g=new T.Group();g.position.set(x,y+.1,z);g.rotation.y=face;scene.add(g);
 let shell=o.mat('#7d8fe0',{rough:.45,side:1}),geo=new T.SphereGeometry(1.5,18,8,0,Math.PI*2,0,Math.PI/2);{let p=geo.attributes.position;for(let k=0;k<p.count;k++){let a=Math.atan2(p.getZ(k),p.getX(k));p.setY(k,p.getY(k)*(1+.12*Math.sin(a*9)))}geo.computeVertexNormals()}
 let bot=new T.Mesh(geo,shell);bot.rotation.x=Math.PI;bot.scale.set(1,.55,1);bot.position.y=.75;bot.castShadow=true;g.add(bot);
 let hinge=new T.Group();hinge.position.set(0,.75,-1.4);g.add(hinge);let top=new T.Mesh(geo,shell);top.scale.set(1,.55,1);top.position.z=1.4;hinge.add(top);
 let pearl=new T.Mesh(new T.SphereGeometry(.42,16,12),o.mat('#ffffff',{em:'#e8f6ff',ei:1.2,rough:.15,noOcc:true}));pearl.position.y=.85;g.add(pearl);
 hinge.userData.keep=true;flatten(T,g);let glow=new T.Sprite(new T.SpriteMaterial({map:o.puff,color:'#e8fbff',transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));glow.scale.set(2.4,2.4,1);glow.position.y=.9;g.add(glow);
 anim.push(t=>{hinge.rotation.x=-.55-.3*Math.max(0,Math.sin(t*.5+x))})
}

// ---------- decorazioni ----------
function seaLamp(o,x,z){const {batch:B,field:F}=o,y=F.heightAt(x,z);B.add('cyl','#4c6470',[x,y+1.2,z],[.1,2.4,.1],0,{metal:.4});B.add('cyl6','#4c6470',[x,y+2.25,z],[.22,.14,.22],0,{metal:.4});B.add('ball','#c9fbff',[x,y+2.6,z],[.3,.3,.3],0,{em:'#6ff0ff',ei:2.2,noShadow:true})}
const CORAL=['#ff6f91','#ff9f43','#ffd166','#c77dff','#4dd4ac','#ff5e7e','#ff8fb3','#7cc6ff'];
function coralBranch(o,x,z,s){const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z),col=CORAL[Math.floor(R()*CORAL.length)];
 B.add('cyl',col,[x,y+.4*s,z],[.22*s,.8*s,.22*s],0,{});
 for(let k=0;k<6;k++){let a=k/6*Math.PI*2+R(),t=.5+R()*.5,len=(1+R()*.9)*s,rx=Math.sin(a)*t,rz=-Math.cos(a)*t,ex=x+Math.cos(a)*Math.sin(t)*len*.5,ez=z+Math.sin(a)*Math.sin(t)*len*.5,ey=y+.7*s+Math.cos(t)*len*.5;
  B.add('cyl',col,[ex,ey,ez],[.13*s,len,.13*s],0,{rx,rz});B.add('ico',col,[x+Math.cos(a)*Math.sin(t)*len,y+.7*s+Math.cos(t)*len,z+Math.sin(a)*Math.sin(t)*len],[.17*s,.17*s,.17*s],0,{noShadow:true})}}
function brainCoral(o,x,z,s){const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z);B.add('ico',['#e0a060','#d98a6a','#c9b45a','#e07a8a'][Math.floor(R()*4)],[x,y+.35*s,z],[1.1*s,.8*s,1*s],R()*6,{flat:true})}
function fanCoral(o,x,z,s){const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z),col=['#c77dff','#ff5e7e','#ffb347','#ff6fd8'][Math.floor(R()*4)],ry=R()*Math.PI;
 B.add('cyl',col,[x,y+1.2*s,z],[1.25*s,.07,1.1*s],ry,{rx:Math.PI/2});B.add('cyl','#6b3a5a',[x,y+.25*s,z],[.1*s,.5*s,.1*s],0,{})}
function tubeSponge(o,x,z,s){const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z),col=['#9b5de5','#f15bb5','#00bbf9','#fee440'][Math.floor(R()*4)];
 for(let k=0;k<3+Math.floor(R()*3);k++){let a=R()*6.28,d=R()*.6*s,h=(.9+R()*1.6)*s;B.add('cyl6',col,[x+Math.cos(a)*d,y+h/2,z+Math.sin(a)*d],[.25*s,h,.25*s],R(),{rx:(R()-.5)*.3,rz:(R()-.5)*.3});B.add('cyl6','#2a1838',[x+Math.cos(a)*d,y+h+.01,z+Math.sin(a)*d],[.18*s,.04,.18*s],0,{noShadow:true})}}
function anemone(o,x,z,s){const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z),col=['#ff7eb6','#9dffb0','#ffd166','#c77dff'][Math.floor(R()*4)];
 B.add('cyl','#c45a7a',[x,y+.25*s,z],[.5*s,.5*s,.5*s],0,{});
 for(let k=0;k<14;k++){let a=k/14*Math.PI*2,r=.3*s*(k%2?1:.6);B.add('cone',col,[x+Math.cos(a)*r,y+.8*s,z+Math.sin(a)*r],[.08*s,.8*s,.08*s],0,{rx:Math.sin(a)*.5,rz:-Math.cos(a)*.5,foliage:.08,noShadow:true})}
 o.aq.fishSchools.push({x,z,y:y+1.1*s,n:4,r:[.5,1.6],h:[0,.8],col:['#ff8c1a','#ffffff'],size:.32,speed:1.1})}
function rockPile(o,x,z,s){const {batch:B,field:F,rand:R}=o,y=F.heightAt(x,z);for(let k=0;k<3;k++)B.add('ico',['#7d8a86','#6c7a7a','#8a9592'][k],[x+(R()-.5)*s,y+.3*s,z+(R()-.5)*s],[s*(.7+R()*.5),s*(.5+R()*.4),s*(.7+R()*.5)],R()*6,{flat:true})}
function starfish(o,x,y,z,s,col){const {batch:B,rand:R}=o,r0=R()*6;for(let k=0;k<5;k++){let a=r0+k/5*Math.PI*2;B.add('cone4',col,[x+Math.cos(a)*s*.5,y+.06,z+Math.sin(a)*s*.5],[s*.28,s,s*.1],0,{rx:Math.PI/2,rz:0,noShadow:true,flat:true})}}

// ---------- alghe e posidonia (strisce ondeggianti instanziate) ----------
function swayMat(o,col,amp,key){const {T}=o;let m=new T.MeshStandardMaterial({color:col,roughness:.75,side:T.DoubleSide,emissive:'#1c3a10',emissiveIntensity:.6});
 m.onBeforeCompile=sh=>{sh.uniforms.uT=o.time;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;').replace('#include <begin_vertex>',`#include <begin_vertex>
  {float ph=instanceMatrix[3].x*.37+instanceMatrix[3].z*.61;float h=position.y;transformed.x+=sin(uT*1.1+ph+h*2.6)*h*h*${amp.toFixed(2)};transformed.z+=cos(uT*.8+ph*1.3+h*2.)*h*h*${(amp*.6).toFixed(2)};}`)};
 m.customProgramCacheKey=()=>'aq-sway'+key;return m}
function kelp(o){
 const {T,scene,field:F,L,rand:R,mobile}=o;
 let geo=new T.PlaneGeometry(1,1,1,10);geo.translate(0,.5,0);{let p=geo.attributes.position;for(let k=0;k<p.count;k++){let y=p.getY(k);p.setX(k,p.getX(k)*(.55+.45*Math.sin(y*Math.PI*.9+.3)))}}
 const place=(im,list)=>{let d=new T.Object3D(),c=new T.Color();list.forEach(([x,z,w,h,col],k)=>{d.position.set(x,F.heightAt(x,z)-.1,z);d.rotation.set(0,R()*Math.PI,0);d.scale.set(w,h,w);d.updateMatrix();im.setMatrixAt(k,d.matrix);im.setColorAt(k,c.set(col))});im.frustumCulled=false;scene.add(im)};
 // foreste di kelp
 let big=[];for(const q of L.KELP)for(let k=0;k<(mobile?60:120);k++){let a=R()*Math.PI*2,r=Math.sqrt(R())*q.r,x=q.x+Math.cos(a)*r,z=q.z+Math.sin(a)*r;if(F.distAt(x,z)<5||!o.aq.free(x,z))continue;big.push([x,z,.8+R()*.5,7+R()*9,['#5f8a3a','#6e9440','#4f7a34','#7a8a3a'][k%4]])}
 for(let k=0;k<(mobile?60:120);k++){let x=-30+R()*240,z=-30+R()*140;if(F.distAt(x,z)<6||!o.aq.free(x,z))continue;big.push([x,z,.7+R()*.4,4+R()*6,'#5f8a3a'])}
 place(new T.InstancedMesh(geo,swayMat(o,'#ffffff',1.6,'k'),big.length),big);
 for(const q of L.KELP)o.aq.mark(q.x,q.z,q.r*.6);
 // posidonia: ciuffi bassi
 let grass=[];for(let k=0;k<(mobile?1400:3000);k++){let x=-20+R()*220,z=-10+R()*120;if(F.distAt(x,z)<4.6||!o.aq.free(x,z))continue;let south=sstep(74,90,z)+.25*sstep(.5,.9,Math.sin(x*.09+1.3)*Math.sin(z*.13+.4));if(R()>south*.9+.06)continue;for(let q=0;q<3;q++)grass.push([x+(R()-.5)*.8,z+(R()-.5)*.8,.22+R()*.12,1+R()*1.4,['#5c9a45','#6fae4c','#4e8a3c'][q]])}
 let gg=new T.PlaneGeometry(1,1,1,4);gg.translate(0,.5,0);place(new T.InstancedMesh(gg,swayMat(o,'#ffffff',.35,'g'),grass.length),grass);
}

// ---------- banchi di pesci (animati interamente nello shader) ----------
function fishSchools(o,span){
 const {T,scene,field:F,L,rand:R,mobile}=o;
 // geometria del pesce: corpo ovale + coda
 let body=new T.SphereGeometry(.5,9,6);body.scale(1,.46,.2);let b=body.toNonIndexed(),bp=[...b.attributes.position.array],bn=[...b.attributes.normal.array];
 const tri=(a,c,d)=>{bp.push(...a,...c,...d);bn.push(0,0,1,0,0,1,0,0,1)};tri([-.42,0,0],[-.8,.24,0],[-.8,-.24,0]);tri([.05,.2,0],[-.2,.34,0],[-.25,.18,0]);
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(bp,3));g.setAttribute('normal',new T.Float32BufferAttribute(bn,3));
 const list=[];
 const school=(cx,cz,y0,n,[r0,r1],[h0,h1],cols,size,speed,dir=1)=>{for(let k=0;k<n;k++){let r=r0+R()*(r1-r0),sp=(speed*(.85+R()*.3))/Math.max(.6,r)*dir;list.push([cx,cz,r,y0+h0+R()*(h1-h0),sp,R()*Math.PI*2,.2+R()*.5,size*(.8+R()*.4),cols[Math.floor(R()*cols.length)]])}};
 const sx=L.BAIT;
 // palla di sardine accanto al tunnel
 school(sx.x,sx.z,F.heightAt(sx.x,sx.z),mobile?160:320,[2,9],[3,13],['#d7e2ea','#c3d0da','#e6eef3'],.55,2.6);
 school(L.REEF.x,L.REEF.z,F.heightAt(L.REEF.x,L.REEF.z),mobile?50:90,[3,15],[1.6,5],['#ffd42a','#ffe066','#ffcc00'],.75,1.6,-1);
 school(L.WRECK.x,L.WRECK.z,F.heightAt(L.WRECK.x,L.WRECK.z),mobile?40:80,[6,15],[2,7],['#3a86ff','#4cc9f0','#4361ee'],.6,1.8);
 if(o.tunnelMid){let m=o.tunnelMid;school(m.x-24,m.z+2,m.y,mobile?30:60,[3,8],[1,6],['#ff5d8f','#ffd166','#06d6a0','#4cc9f0'],.6,1.6);school(m.x+24,m.z+3,m.y,mobile?30:60,[3,8],[1,6],['#ff9f1c','#e9ff70','#9b5de5'],.6,1.6,-1)}
 for(let k=0;k<(mobile?14:26);k++){let x=-5+R()*190,z=-5+R()*100;school(x,z,F.heightAt(x,z),5+Math.floor(R()*6),[1,4],[1,5],[['#ff7b00','#ffffff'],['#00b4d8','#90e0ef'],['#ffbe0b','#fb5607'],['#e0aaff','#c77dff'],['#80ffdb','#48bfe3']][k%5],.7,1.4,k%2?1:-1)}
 for(const s of o.aq.fishSchools)school(s.x,s.z,s.y,s.n,s.r,s.h,s.col,s.size,s.speed);
 const n=list.length,A=new Float32Array(n*4),Bv=new Float32Array(n*4);
 let m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.35,metalness:.25,side:T.DoubleSide});
 let im=new T.InstancedMesh(g,m,n),c=new T.Color(),id=new T.Matrix4();
 list.forEach(([cx,cz,r,y,sp,ph,bob,size,col],k)=>{A.set([cx,cz,r,y],k*4);Bv.set([sp,ph,bob,size],k*4);im.setMatrixAt(k,id);im.setColorAt(k,c.set(col))});
 g.setAttribute('aA',new T.InstancedBufferAttribute(A,4));g.setAttribute('aB',new T.InstancedBufferAttribute(Bv,4));
 m.onBeforeCompile=sh=>{sh.uniforms.uT=o.time;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;attribute vec4 aA,aB;').replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
  float fAng=aB.y+uT*aB.x;vec2 fTg=normalize(vec2(-sin(fAng),cos(fAng))*sign(aB.x));float fCh=fTg.x,fSh=fTg.y;
  vec3 fC=vec3(aA.x+cos(fAng)*aA.z,aA.w+sin(uT*.6+aB.y*3.)*aB.z,aA.y+sin(fAng)*aA.z);
  objectNormal=vec3(objectNormal.x*fCh-objectNormal.z*fSh,objectNormal.y,objectNormal.x*fSh+objectNormal.z*fCh);`).replace('#include <begin_vertex>',`#include <begin_vertex>
  {vec3 lp=transformed;lp.z+=sin(uT*11.+aB.y*7.+lp.x*5.)*.14*smoothstep(.2,-.8,lp.x);lp*=aB.w;transformed=fC+vec3(lp.x*fCh-lp.z*fSh,lp.y,lp.x*fSh+lp.z*fCh);}`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.15;')};
 m.customProgramCacheKey=()=>'aq-fish';im.frustumCulled=false;scene.add(im);
}

// ---------- balena, mante e tartarughe ----------
function bigCreatures(o){
 const {T,scene,anim,L,field:F}=o;
 // balena lontana
 {let g=new T.Group();scene.add(g);let prof=[[0,-.5],[.03,-.45],[.06,-.35],[.1,-.2],[.14,0],[.15,.18],[.13,.34],[.1,.44],[.05,.49],[0,.5]].map(([r,y])=>new T.Vector2(r,y));let geo=new T.LatheGeometry(prof,18);geo.rotateX(Math.PI/2);geo.scale(1,.8,1);
  let m=o.mat('#40566a',{rough:.7});let body=new T.Mesh(geo,m);g.add(body);let belly=new T.Mesh(geo,o.mat('#9fb4c0',{rough:.7}));belly.scale.set(.92,.7,.95);belly.position.y=-.03;g.add(belly);
  let fl=new T.Shape();fl.moveTo(0,0);fl.lineTo(.22,-.08);fl.lineTo(.18,-.02);fl.lineTo(0,.04);fl.lineTo(-.18,-.02);fl.lineTo(-.22,-.08);fl.closePath();let fg=new T.ShapeGeometry(fl);fg.rotateX(Math.PI/2);let tail=new T.Group();tail.position.z=-.48;g.add(tail);let fluke=new T.Mesh(fg,o.mat('#40566a',{side:1}));fluke.rotation.x=Math.PI;tail.add(fluke);
  for(let s of [-1,1]){let p=new T.Mesh(new T.BoxGeometry(.28,.015,.08),m);p.position.set(s*.17,-.06,.2);p.rotation.set(0,s*.5,s*-.4);g.add(p)}
  tail.userData.keep=true;flatten(T,g);g.scale.setScalar(30);
  anim.push(t=>{let a=t*.022,r=150,x=90+Math.cos(a)*r,z=40+Math.sin(a)*r*.75,y=42+Math.sin(t*.15)*4;g.position.set(x,y,z);g.lookAt(90+Math.cos(a+.02)*r,y,40+Math.sin(a+.02)*r*.75);tail.rotation.x=Math.sin(t*.8)*.25;g.rotateX(Math.sin(t*.8+1)*.04)})}
 // mante
 for(const [cx,cz,r,yy,sp] of [[60,52,22,8,.09],[130,70,16,6,-.12]]){let g=new T.Group();scene.add(g);let dark=o.mat('#2e3f52',{rough:.6,side:1});
  let bd=new T.Mesh(new T.SphereGeometry(1,14,8),dark);bd.scale.set(.9,.3,1.6);g.add(bd);let wings=[];
  for(let s of [-1,1]){let sh=new T.Shape();sh.moveTo(0,1.1);sh.quadraticCurveTo(s*2.6,.6,s*4.2,-.6);sh.quadraticCurveTo(s*2,-.5,0,-1.2);sh.closePath();let wg=new T.ShapeGeometry(sh);wg.rotateX(Math.PI/2);let w=new T.Mesh(wg,dark);w.castShadow=true;let h=new T.Group();h.add(w);g.add(h);wings.push([h,s])}
  let tl=new T.Mesh(new T.CylinderGeometry(.03,.08,3.2,5),dark);tl.rotation.x=Math.PI/2;tl.position.z=-2.6;g.add(tl);
  for(let s of [-1,1]){let h=new T.Mesh(new T.BoxGeometry(.2,.1,.7),dark);h.position.set(s*.5,0,1.6);h.rotation.y=-s*.3;g.add(h)}
  wings.forEach(([h])=>h.userData.keep=true);flatten(T,g);g.scale.setScalar(1.2);
  anim.push(t=>{let a=t*sp,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*.6,y=F.heightAt(cx,cz)+yy+Math.sin(t*.5)*1;g.position.set(x,y,z);let d=Math.sign(sp);g.lookAt(cx+Math.cos(a+.05*d)*r,y,cz+Math.sin(a+.05*d)*r*.6);wings.forEach(([h,s])=>h.rotation.z=s*Math.sin(t*1.6)*.45)})}
 // tartarughe marine
 for(const [cx,cz,r,yy,sp] of [[40,30,12,4.5,.14],[118,46,10,5,-.16]]){let g=new T.Group();scene.add(g);
  let sg=new T.SphereGeometry(1,12,8,0,Math.PI*2,0,Math.PI/2);let shell=new T.Mesh(sg,o.mat('#6f6a34',{flat:true,rough:.6}));shell.scale.set(1,.45,1.25);g.add(shell);let under=new T.Mesh(new T.CylinderGeometry(1,1,.12,14),o.mat('#d9c99a'));under.scale.set(1,1,1.25);g.add(under);
  for(let q=0;q<10;q++){let a=q/10*Math.PI*2;let sc=new T.Mesh(new T.SphereGeometry(.28,6,4),o.mat('#4f4a24',{flat:true}));sc.position.set(Math.cos(a)*.55,.32,Math.sin(a)*.7);sc.scale.y=.3;g.add(sc)}
  let skin=o.mat('#8f9a6a',{rough:.7});let head=new T.Mesh(new T.SphereGeometry(.32,10,8),skin);head.position.set(0,.05,1.45);head.scale.z=1.3;g.add(head);
  let fl=[];for(const [fx,fz,ln] of [[.9,.6,1.3],[-.9,.6,1.3],[.7,-.9,.6],[-.7,-.9,.6]]){let h=new T.Group();h.position.set(fx,0,fz);let f=new T.Mesh(new T.BoxGeometry(ln,.06,.4),skin);f.position.x=Math.sign(fx)*ln/2;f.rotation.y=Math.sign(fx)*(fz>0?-.4:.4);h.add(f);g.add(h);fl.push([h,Math.sign(fx),fz>0])}
  fl.forEach(([h])=>h.userData.keep=true);flatten(T,g);g.scale.setScalar(1.3);
  anim.push(t=>{let a=t*sp,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*.7,y=F.heightAt(cx,cz)+yy+Math.sin(t*.6+cx)*.6;g.position.set(x,y,z);let d=Math.sign(sp);g.lookAt(cx+Math.cos(a+.06*d)*r,y,cz+Math.sin(a+.06*d)*r*.7);fl.forEach(([h,s,front])=>h.rotation.z=s*Math.sin(t*1.8+(front?0:1.2))*(front?.5:.25))})}
}

// ---------- raggi di luce dalla superficie ----------
function godRays(o){
 const {T,scene,rand:R,anim}=o;let mats=[];
 for(let k=0;k<(o.mobile?7:12);k++){let x=-10+R()*200,z=-10+R()*110,h=70+R()*30,geo=new T.CylinderGeometry(5+R()*5,2+R()*2,h,20,1,true);geo.translate(0,h/2,0);
  let m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false,uniforms:{uT:o.time,uPh:{value:R()*6}},
   vertexShader:'varying vec2 vUv;varying float vF,vD;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);vF=abs(dot(n,normalize(-mv.xyz)));vD=-mv.z;gl_Position=projectionMatrix*mv;}',
   fragmentShader:'uniform float uT,uPh;varying vec2 vUv;varying float vF,vD;void main(){float a=smoothstep(0.,.35,vUv.y)*smoothstep(1.,.55,vUv.y)*pow(vF,3.)*(.65+.35*sin(uT*.45+uPh+vUv.x*12.))*.07*smoothstep(10.,60.,vD);gl_FragColor=vec4(vec3(.65,.95,1.)*a,a);}'});
  let c=new T.Mesh(geo,m);c.position.set(x,-2,z);c.rotation.set((R()-.5)*.25,0,.18+(R()-.5)*.2);c.renderOrder=9;c.frustumCulled=false;scene.add(c);mats.push(c)}
 anim.push(t=>mats.forEach((c,i)=>{c.rotation.y=Math.sin(t*.05+i)*.3}));
}

// ---------- bolle ----------
function bubbles(o){
 const {T,scene,rand:R,field:F}=o,src=o.aq.bubbles.slice();
 const N=o.mobile?420:900,pos=new Float32Array(N*3),dat=new Float32Array(N*4);
 for(let k=0;k<N;k++){let x,z,top;if(k<src.length*22&&src.length){let s=src[k%src.length];x=s[0]+(R()-.5)*.8;z=s[1]+(R()-.5)*.8;top=s[2]}else{x=-10+R()*200;z=-10+R()*110;top=10+R()*20}
  pos.set([x,F.heightAt(x,z),z],k*3);dat.set([.8+R()*1.6,R()*40,top,.5+R()*.8],k*4)}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('aD',new T.BufferAttribute(dat,4));
 let m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uT:o.time,uS:{value:o.mobile?26:32}},
  vertexShader:'uniform float uT,uS;attribute vec4 aD;varying float vA;void main(){vec3 p=position;float k=mod(uT*aD.x+aD.y,aD.z);p.y+=k;p.x+=sin(uT*2.+aD.y)*.25*k*.1;vA=smoothstep(0.,1.,k)*smoothstep(aD.z,aD.z*.75,k);vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=uS*aD.w/max(1.,-mv.z*.06);gl_Position=projectionMatrix*mv;}',
  fragmentShader:'varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float rim=smoothstep(.3,.47,d)*smoothstep(.5,.46,d);float hi=smoothstep(.16,.0,length(gl_PointCoord-vec2(.35,.32)));float a=(rim*.8+hi+.08)*vA;gl_FragColor=vec4(vec3(.85,.98,1.)*(1.+hi),a);}'});
 let pts=new T.Points(g,m);pts.frustumCulled=false;pts.renderOrder=10;scene.add(pts);
}
