
/* Surrounding archipelago: original terrain meshes, varied silhouettes and atmospheric depth. */
export const offshoreIslands=[
 {name:'I Denti del Drago',a:.12,r:270,w:61,d:43,h:106,kind:'ridge',rot:.7},
 {name:'Baia delle Lune',a:.79,r:260,w:49,d:38,h:21,kind:'lagoon',rot:-.5},
 {name:'Monti di Smeraldo',a:1.55,r:300,w:66,d:53,h:86,kind:'green',rot:1.2},
 {name:'Scogli del Faro',a:2.26,r:223,w:27,d:19,h:24,kind:'cliff',rot:.8},
 {name:'Arcipelago delle Cascate',a:2.92,r:320,w:66,d:38,h:77,kind:'falls',rot:-.4},
 {name:'Vette di Ametista',a:3.58,r:370,w:58,d:45,h:115,kind:'crystal',rot:.5},
 {name:'Isole del Vento',a:4.15,r:346,w:39,d:28,h:47,kind:'cliff',rot:.8},
 {name:'Caldera lontana',a:4.91,r:300,w:54,d:44,h:78,kind:'volcanic',rot:.2},
 {name:'La Corona Bianca',a:5.63,r:302,w:69,d:47,h:124,kind:'snow',rot:-.9},
 {name:'Atollo delle Conchiglie',a:1.13,r:208,w:25,d:20,h:6,kind:'lagoon',rot:1.1},
 {name:'Scogli di Giada',a:3.32,r:220,w:25,d:18,h:30,kind:'green',rot:.3},
 {name:'Isola dell’Arco',a:5.22,r:213,w:24,d:18,h:15,kind:'arch',rot:.4},
 ...Array.from({length:7},(_,i)=>({name:'Catena lontana '+i,a:i*Math.PI*2/7+.24,r:510+i%3*42+(i===3?38:0),w:92+i%2*14,d:55+i%3*9,h:88+i%4*22,kind:i%2?'snow':'ridge',rot:i*.61}))
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export function buildOffshoreArchipelago(T,scene,opts={}){
 const root=new T.Group();scene.add(root);const mobile=opts.mobile;
 let seed=87359;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const mats=new Map(),mat=(c,e=0)=>{let k=c+'|'+e;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:.89}));return mats.get(k)};
 const mesh=(g,m,x,y,z,p)=>{let o=new T.Mesh(g,typeof m==='string'?mat(m):m);o.position.set(x,y,z);p.add(o);return o};
 const box=(w,h,d,c,x,y,z,p)=>mesh(new T.BoxGeometry(w,h,d),c,x,y,z,p);
 const cyl=(a,b,h,c,x,y,z,p,n=12)=>mesh(new T.CylinderGeometry(a,b,h,n),c,x,y,z,p);
 const rock=(x,y,z,sx,sy,sz,c,p)=>{let o=mesh(new T.IcosahedronGeometry(1,1),c,x,y,z,p);o.scale.set(sx,sy,sz);o.rotation.set(.3*rand(),rand()*6.28,.25*rand());return o};
 const foam=[],falls=[],beacons=[],distantSmoke=[];
 const palette={ridge:['#507780','#718b87','#9da8a1'],green:['#327b62','#6ca674','#a6b89a'],cliff:['#687d88','#9a9e8d','#b3b6a8'],lagoon:['#73b97a','#8fc98e','#c5ce8b'],falls:['#42877d','#79ac88','#b4c9bc'],crystal:['#6c729a','#9395bd','#b3d4e4'],volcanic:['#514957','#79626a','#9a7a78'],snow:['#6c8790','#a4b7bc','#eff4ed'],arch:['#687d81','#93ab92','#c6d0b5']};
 for(let [index,s] of offshoreIslands.entries()){
  seed=(87359+index*7919)>>>0;
  let g=new T.Group(),cx=Math.cos(s.a)*s.r,cz=Math.sin(s.a)*s.r;g.position.set(cx,0,cz);g.rotation.y=s.rot;root.add(g);let far=s.r>400;
  let peaks= s.kind==='volcanic'?[[0,0,1,.48,.48]]:s.kind==='lagoon'?[[.42,-.22,.65,.25,.3],[-.44,.36,.9,.28,.26]]:Array.from({length:s.kind==='ridge'||s.kind==='snow'?5:4},(_,j)=>[(j-1.6)*.22,Math.sin(j*2.1+index)*.30,.63+rand()*.45,.19+rand()*.18,.22+rand()*.24]);
  function boundary(a){return 1+.115*Math.sin(a*3+index)+.065*Math.cos(a*5-index*.7)+.035*Math.sin(a*9)}
  function height(x,z,r,a){let edge=smooth((1-r)/.19),v=0;for(let [px,pz,h,sx,sz] of peaks){let dx=x-px,dz=z-pz;v=Math.max(v,h*Math.exp(-(dx*dx/(sx*sx)+dz*dz/(sz*sz))))}let rough=.8+.14*Math.sin(x*19+z*13+index)+.09*Math.cos(z*26-x*15);let h=1.3+edge*(s.h*v*rough+2.2);if(s.kind==='cliff'||s.kind==='arch')h+=smooth((1-r)/.1)*s.h*.26;if(s.kind==='lagoon')h=1+edge*(s.h*v*.6+2)-12*Math.exp(-(x*x+z*z)/.095);if(s.kind==='volcanic')h-=s.h*.48*Math.exp(-(x*x+z*z)/.045);return h;}
  let radial=far?(mobile?10:17):(mobile?18:28),angular=far?(mobile?44:64):(mobile?64:96),verts=[],cols=[],idx=[],p=palette[s.kind].map(c=>new T.Color(c)),sand=new T.Color(s.kind==='volcanic'?'#66525a':'#d7cba4'),cliff=new T.Color(s.kind==='crystal'?'#686680':'#647778');
  // Ring mesh with irregular coastline, multiple ridges and continuous vertex colours.
  for(let j=0;j<=radial;j++)for(let k=0;k<=angular;k++){let a=k/angular*Math.PI*2,r=j/radial,br=boundary(a),x=Math.cos(a)*r*br,z=Math.sin(a)*r*br,y=j===radial?-1.4:height(x,z,r,a),t=clamp(y/s.h,0,1),c=p[0].clone().lerp(p[1],smooth(t/.55));c.lerp(p[2],smooth((t-.55)/.30));if(s.kind==='snow'||s.kind==='ridge')c.lerp(new T.Color('#edf4ef'),smooth((t-.64)/.16));if(s.kind==='cliff')c.lerp(cliff,(.35+.15*Math.sin(y*.7))*smooth((1-r)/.14));if(r>.85)c.lerp(sand,smooth((r-.85)/.12));if(s.kind==='volcanic')c.lerp(new T.Color('#a1715c'),Math.max(0,Math.sin(x*20+z*17))*.16);c.multiplyScalar(.94+.06*Math.cos(a*8+r*20));verts.push(x*s.w,y,z*s.d);cols.push(c.r,c.g,c.b);if(j&&k){let n=j*(angular+1)+k;idx.push(n-angular-2,n-1,n,n-angular-2,n,n-angular-1)}}
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}),0,0,0,g);
  // Individual shore foam, following the irregular coastline instead of a circular ring.
  if(!far){let pts=[];for(let k=0;k<=96;k++){let a=k/96*6.283185,r=boundary(a)*1.025;pts.push(new T.Vector3(Math.cos(a)*r*s.w,-.38,Math.sin(a)*r*s.d))}let m=new T.MeshBasicMaterial({color:'#d2f6e8',transparent:true,opacity:.65,depthWrite:false}),o=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),120,.23,5,false),m,0,0,0,g);foam.push(m);}
  // Vegetation batches give green islands their own forest silhouettes.
  if(!far&&['green','falls','lagoon','arch','cliff'].includes(s.kind)){let trees=[];for(let j=0;j<(mobile?18:38);j++){let a=rand()*6.283,r=.25+rand()*.59,x=Math.cos(a)*r,z=Math.sin(a)*r,y=height(x,z,r,a);if(y<1.6||y>s.h*.65)continue;trees.push({x:x*s.w,y,z:z*s.d,h:2.5+rand()*3.6,a})}if(trees.length){let trunks=new T.InstancedMesh(new T.CylinderGeometry(.13,.25,1,7),mat('#886b50'),trees.length),tops=new T.InstancedMesh(new T.ConeGeometry(1,1,8),mat(s.kind==='lagoon'?'#549e65':'#3e795c'),trees.length),dummy=new T.Object3D();trees.forEach((v,i)=>{dummy.position.set(v.x,v.y+v.h*.3,v.z);dummy.scale.set(1,v.h*.6,1);dummy.rotation.set(0,v.a,0);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);dummy.position.y=v.y+v.h*.75;dummy.scale.set(v.h*.34,v.h*.85,v.h*.34);dummy.updateMatrix();tops.setMatrixAt(i,dummy.matrix)});trunks.instanceMatrix.needsUpdate=true;tops.instanceMatrix.needsUpdate=true;trunks.computeBoundingSphere();tops.computeBoundingSphere();g.add(trunks,tops)}}
  if(s.kind==='falls'&&!far){for(let j=0;j<3;j++){let a=Math.atan2(cx,cz)+s.rot+(j-1)*.38,x=Math.sin(a)*s.w*.48,z=Math.cos(a)*s.d*.48,h=s.h*.43;let pts=[new T.Vector3(x*.65,h,z*.65),new T.Vector3(x,h*.75,z),new T.Vector3(x*1.35,h*.25,z*1.35),new T.Vector3(x*1.8,.2,z*1.8)];let o=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),22,1.35,7,false),new T.MeshBasicMaterial({color:'#b9f4f4',transparent:true,opacity:.8}),0,0,0,g);falls.push(o.material)}}
  if(s.kind==='crystal'){for(let j=0;j<7;j++){let a=j*2.4,r=.25+j%3*.15,x=Math.cos(a)*r,z=Math.sin(a)*r,y=height(x,z,r,a),o=mesh(new T.OctahedronGeometry(2.4+j%3),mat(j%2?'#a7c7f0':'#b0a5ed',.18),x*s.w,y+3,z*s.d,g);o.scale.y=2.3;o.rotation.z=(j%3-1)*.22}}
  if(s.kind==='volcanic'){let y=height(0,0,0,0);cyl(4.5,4.5,.20,'#f87838',0,Math.max(1,y+.2),0,g,24);let smokeMat=new T.MeshBasicMaterial({color:'#b9a2a3',transparent:true,opacity:.25,depthWrite:false});for(let j=0;j<7;j++){let o=mesh(new T.SphereGeometry(1,10,7),smokeMat,0,0,0,g);distantSmoke.push({o,y:Math.max(s.h*.55,y+4),j})}}
  if(index===3){let y=height(0,0,0,0);cyl(1.7,2.4,11,'#f1e7ce',0,y+5.3,0,g,16);for(let h of [2.4,7])cyl(1.95,2.15,1.65,'#bf685a',0,y+h,0,g,16);cyl(2.4,2.4,.4,'#586974',0,y+10.9,0,g);let light=mesh(new T.SphereGeometry(1.45,12,8),mat('#ffe5a0',1.8),0,y+12.2,0,g);cyl(0,2.6,2.4,'#a7524d',0,y+14,0,g);beacons.push(light)}
  if(s.kind==='arch'){let ag=new T.Group();g.add(ag);ag.position.set(-s.w*.54,1.1,-s.d*.42);ag.rotation.y=.4;for(let side of [-1,1])rock(side*5.7,4.2,0,3.8,7.1,3.1,'#718881',ag);let o=mesh(new T.TorusGeometry(5.5,1.65,7,24,Math.PI),mat('#899c90'),0,7.6,0,ag);o.rotation.z=.03}
 }
 return {root,update(ts){let t=ts*.001;foam.forEach((m,i)=>m.opacity=.48+.13*Math.sin(t*1.1+i));falls.forEach((m,i)=>m.opacity=.68+.12*Math.sin(t*3+i));beacons.forEach(o=>o.material.emissiveIntensity=1.2+.65*Math.sin(t*1.5));distantSmoke.forEach(({o,y,j})=>{let f=(t*.11+j/7)%1;o.position.set(f*8,y+f*22,Math.sin(j+t*.2)*f*3);o.scale.setScalar(1.5+f*5)})}};
}
