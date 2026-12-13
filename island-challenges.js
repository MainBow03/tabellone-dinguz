
/* Shared environmental set pieces, used by the live board and the standalone atlas. */
export function buildIslandChallenges(T,scene,point,ground,opts={}){
 const root=new T.Group();scene.add(root);const mobile=opts.mobile;
 const mats=new Map(),mat=(c,e=0)=>{let k=c+'|'+e;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:.83}));return mats.get(k)};
 const mesh=(g,m,x=0,y=0,z=0,p=root)=>{let o=new T.Mesh(g,typeof m==='string'?mat(m):m);o.position.set(x,y,z);p.add(o);return o};
 const box=(w,h,d,c,x,y,z,p=root)=>mesh(new T.BoxGeometry(w,h,d),c,x,y,z,p);
 const cyl=(a,b,h,c,x,y,z,p=root,n=12)=>mesh(new T.CylinderGeometry(a,b,h,n),c,x,y,z,p);
 const rock=(x,y,z,sx,sy,sz,c,p=root)=>{let o=mesh(new T.DodecahedronGeometry(1),c,x,y,z,p);o.scale.set(sx,sy,sz);o.rotation.set(.24*Math.sin(x),.7*Math.cos(z),.18);return o};
 const ring=(r,c,x,y,z,p=root,e=.7)=>{let o=mesh(new T.TorusGeometry(r,.12,8,48),mat(c,e),x,y,z,p);o.rotation.x=-Math.PI/2;return o};
 const frame=i=>{let p=point(i),a=point(i-.1),b=point(i+.1),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;return {...p,dx:dx/l,dz:dz/l,angle:Math.atan2(dx,dz)}};
 const offset=(i,s)=>{let p=frame(i);return {x:p.x+p.dz*s,y:p.y,z:p.z-p.dx*s}};
 const groupAt=i=>{let p=frame(i),g=new T.Group();g.position.set(p.x,p.y,p.z);g.rotation.y=p.angle;root.add(g);return g};
 const tube=(points,r,c,p=root)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q=>new T.Vector3(q.x,q.y,q.z))),Math.max(8,points.length*3),r,6,false),c,0,0,0,p);
 const sign=(txt,g,x,y,z,w=5)=>{let cv=document.createElement('canvas');cv.width=512;cv.height=128;let c=cv.getContext('2d');c.fillStyle='#283943';c.fillRect(0,0,512,128);c.strokeStyle='#e2c38a';c.lineWidth=8;c.strokeRect(5,5,502,118);c.fillStyle='#fff0c8';c.font='bold 34px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(txt,256,64,478);let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;let board=new T.Group();board.position.set(x,y,z);g.add(board);box(w,w/4,.10,'#283943',0,0,0,board);let faceMaterial=new T.MeshBasicMaterial({map:tex,side:T.FrontSide});for(let side of [-1,1]){let face=mesh(new T.PlaneGeometry(w,w/4),faceMaterial,0,0,side*.057,board);if(side===-1)face.rotation.y=Math.PI}return board};
 const planks=[],waterSurfaces=[],gateParts={},shortcuts={},flames=[],runes=[];
 const flameMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{time:{value:0}},
  vertexShader:'uniform float time;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float k=uv.y;p.x+=sin(time*9.+p.y*3.)*.18*k;p.z+=cos(time*7.+p.y*2.)*.18*k;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
  fragmentShader:'uniform float time;varying vec2 vUv;void main(){float y=vUv.y;float fl=.6+.4*sin(vUv.x*25.+time*14.-y*9.);vec3 c=mix(vec3(5.,2.8,.9),vec3(3.2,.55,.05),smoothstep(.05,.7,y));float a=(1.-smoothstep(.25,1.,y))*(.55+.45*fl);gl_FragColor=vec4(c,a*.85);}'});
 const emberMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});emberMat.color.setRGB(5,1.6,.25);const embers=[];
 function surface(lo,hi,half,height,lava=false){
  let verts=[],uv=[],idx=[],count=Math.ceil((hi-lo)*12);
  for(let k=0;k<=count;k++){let i=lo+(hi-lo)*k/count;for(let s of [-1,1]){let p=offset(i,s*half);verts.push(p.x,height,p.z);uv.push(s===-1?0:1,k/count)}if(k){let j=k*2;idx.push(j-2,j-1,j,j-1,j+1,j)}}
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  let m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{time:{value:0},lava:{value:lava?1:0}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time;uniform float lava;varying vec2 v;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}void main(){vec3 outc;if(lava<.5){float a=sin(v.x*38.+v.y*9.-time*2.)+sin(v.y*42.-v.x*12.+time*1.2);float b=sin(v.x*65.+sin(v.y*30.+time)*2.-time*3.);vec3 c=mix(vec3(.045,.35,.47),vec3(.18,.79,.78),.5+a*.21);c+=pow(max(0.,b),14.)*.24;outc=pow(max(c,0.),vec3(2.2));}else{vec2 p=vec2(v.x*7.,v.y*9.);vec2 q=vec2(fbm(p+vec2(time*.12,0.)),fbm(p+vec2(5.2,1.3)-vec2(0.,time*.1)));float f=fbm(p*1.2+q*2.4+vec2(time*.28,0.));float r=abs(fbm(p*2.1+q*1.7+vec2(time*.4,0.))-.5);float crack=smoothstep(.07,0.,r),pool=smoothstep(.5,.72,f);float heat=clamp(max(crack,pool)*(.75+.25*sin(time*2.2+f*14.)),0.,1.);vec3 hot=mix(vec3(4.2,.7,.06),vec3(5.,2.6,.7),clamp(pool*.8+crack*pool,0.,1.));vec3 crust=vec3(.035,.016,.014)*(.6+.8*n(p*5.))+vec3(.18,.025,0.)*smoothstep(.2,.0,r);float edge=smoothstep(.0,.12,v.x)*smoothstep(1.,.88,v.x);outc=mix(crust,hot,heat*(.35+.65*edge));}gl_FragColor=vec4(outc,1.);\n#include <colorspace_fragment>\n}'});mesh(geo,m,0,0,0);waterSurfaces.push(m)
 }
 function bridge(lo,hi,wood){
  for(let i=lo+.06;i<hi;i+=wood?.155:.24){let p=frame(i),w=wood?9.5:9.3,d=wood?1.13:1.88,o=box(w,.32,d,wood?['#99633f','#c08a57','#a9764e','#d1a26d'][Math.floor(i*23)%4]:['#554858','#786877','#857984'][Math.floor(i*17)%3],p.x,p.y-.17,p.z);o.rotation.y=p.angle;if(wood)planks.push({o,y:o.position.y,angle:o.rotation.z,i});}
  for(let s of [-1,1]){
   let pts=[],lower=[];for(let i=lo;i<=hi+.01;i+=.25){let p=offset(i,s*4.75);let sag=.20*Math.sin(i*Math.PI*2);pts.push({...p,y:p.y+1.50+sag});lower.push({...p,y:p.y+.70+sag});if(Math.round((i-lo)*4)%2===0){cyl(.14,.25,1.9,wood?'#765239':'#433646',p.x,p.y+.83,p.z);if(wood)cyl(.23,.23,.15,'#e1bd81',p.x,p.y+1.75,p.z)}}
   tube(pts,.10,wood?'#e1bd81':'#b2a1a0');if(wood)tube(lower,.07,'#b69560');
  }
  for(let i of [lo,hi]){let g=groupAt(i);for(let s of [-1,1]){box(.85,2.4,.85,wood?'#8a6347':'#50404d',s*4.7,1.05,0,g);box(1.05,.24,1.05,wood?'#c29763':'#b4a1a6',s*4.7,2.31,0,g)}}
 }
 // 22–26: actual wooden suspension bridge over a wide, carved turquoise ravine.
 surface(21.45,26.55,20,point(22).y-4.1);bridge(21.75,26.25,true);
 // Tall timber trestles make the crossing read as a real bridge rather than floating tiles.
 for(let i of [22.1,24.0,25.9]){let p=point(i);for(let side of [-1,1]){let q=offset(i,side*3.9),base=ground(q.x,q.z),h=Math.max(1,p.y-base-.22);cyl(.32,.44,h,'#77513c',q.x,p.y-.22-h/2,q.z,root,10);let cap=box(.85,.34,.85,'#a6754d',q.x,p.y-.40,q.z);}}
 for(let i of [21.72,26.28]){let g=groupAt(i);box(9.8,.60,1.4,'#9b7955',0,-.39,0,g);for(let side of [-1,1]){box(.55,3.8,.60,'#71503a',side*4.85,1.6,0,g);box(.78,.28,.83,'#d7ad77',side*4.85,3.45,0,g)}}
 for(let i of [21.4,26.6]){let g=groupAt(i);sign('PONTE INSTABILE',g,-5.7,2.6,0,5.6);for(let s of [-1,1]){let q=offset(i,s*8);rock(q.x,ground(q.x,q.z)+1,q.z,3,2,2.8,'#827e68')}}
 // 48: giant engraved two-leaf stone wall with two sliding leaves.
 {let g=groupAt(48.40),doors=[];for(let s of [-1,1]){let leaf=new T.Group();g.add(leaf);leaf.position.x=s*2.35;box(4.65,7.5,1.15,'#8e9280',0,3.55,0,leaf);for(let row=0;row<5;row++){for(let j=0;j<2;j++)box(2.12,1.29,.19,row%2?'#b0ab93':'#a19f8b',(j-.5)*2.22, .59+row*1.43,-.65,leaf)}let sig=mesh(new T.OctahedronGeometry(.66),mat('#e7c96f',.75),0,4.4,-.79,leaf);sig.scale.y=1.6;doors.push({leaf,s});box(1.45,8.35,2.2,'#777e73',s*5.7,3.85,0,g);box(2.05,.5,2.7,'#c7bd98',s*5.7,8,0,g)}box(13.2,.9,2.2,'#aaa68d',0,8.25,0,g);sign('MURO DEGLI ANTICHI',g,0,8.3,-1.16,7);gateParts[48]={g,doors}}
 // 72: a real animated curtain of water over the trail, crystal cliffs and pools.
 {let g=groupAt(72.35),water=new T.Group();g.add(water);let drops=[];for(let s of [-1,1]){for(let j=0;j<4;j++)rock(s*(5.6+j*.4),2.6+j*1.3,1.5,2.1,3.5,2.7,'#6e9aab',g);for(let j=0;j<3;j++){let q=mesh(new T.OctahedronGeometry(.75+j*.22),mat(s>0?'#99eff5':'#88c3f5',.7),s*(5.8+j*.8),.9+j*.35,-2.1,g);q.scale.y=2.3}}rock(0,9.3,1.9,7.2,1.5,3.3,'#718f9e',g);
 let wm=new T.MeshBasicMaterial({color:'#86e9f4',transparent:true,opacity:.58,depthWrite:false,side:T.DoubleSide});for(let j=0;j<12;j++){let o=box(.64,8.8,.18,'#8ce9f2',(j-5.5)*.72,4.3,.5,water);o.material=wm;drops.push(o)}for(let j=0;j<(mobile?8:16);j++){let q=mesh(new T.SphereGeometry(.21,8,6),mat('#dbffff',.4),(j%8-3.5)*1.0,0,-.6,g);drops.push(q)}gateParts[72]={g,water,drops,wm};sign('CASCATA DI CRISTALLO',g,0,9.8,-1.5,8)}
 // 94: ancient stone trap, animated opposing stone blocks and a decorative rolling orb.
 {let g=groupAt(94.35),blocks=[];for(let s of [-1,1]){let b=new T.Group();g.add(b);b.position.x=s*5.6;box(2.8,5.3,3.5,'#62586c',0,2.45,0,b);box(3.1,.48,3.8,'#8d7b86',0,5.1,0,b);for(let x of [-.65,.65])box(.45,.44,.12,'#ffc079',x,3.5,-1.81,b);box(1.5,.3,.2,'#3b3448',0,2.5,-1.83,b);blocks.push({b,s})}let orb=rock(0,7,2.2,1.65,1.65,1.65,'#887583',g);box(12,.65,2.6,'#a3948d',0,7.65,2.2,g);sign('TRAPPOLA DI PIETRA',g,0,7.75,.8,7.5);gateParts[94]={g,blocks,orb}}
 // 111: elevated basalt stepping bridge above an actual glowing lava channel.
 surface(109.35,112.65,17,point(110).y-5.2,true);bridge(109.35,112.65,false);
 {let g=groupAt(111);for(let i of [110,111,112])for(let s of [-1,1]){let q=offset(i,s*6.6);rock(q.x,q.y-.7,q.z,1.8,1.4,1.9,'#51424e');let flame=mesh(new T.ConeGeometry(.95,3.8,16,6,true),flameMat,q.x,q.y+1.3,q.z);let core=mesh(new T.ConeGeometry(.5,2.3,12,4,true),flameMat,0,-.55,0,flame);flames.push({flame,core,y:flame.position.y,i});for(let e=0;e<(mobile?2:4);e++){let o=mesh(new T.OctahedronGeometry(.12),emberMat,q.x,q.y,q.z);embers.push({o,x:q.x,y:q.y,z:q.z,k:e+flames.length*4})}}sign('PASSAGGIO DELLA LAVA',g,0,4.8,2,8);for(let s of [-1,1])cyl(.34,.55,4.8,'#54404e',s*5.1,2.25,2,g);gateParts[111]={g}}
 // Each shortcut has a distinctive landmark, set away from the centre of its tile.
 for(let [i,c] of [[22,'#54e8d4'],[65,'#9cc4ff'],[99,'#ffe091']]){let g=groupAt(i),q=new T.Group();g.add(q);q.position.x=i===22?6.7:-7;let o;if(i===22){for(let j=0;j<3;j++)cyl(1.9-j*.35,2.1-j*.35,.27,'#a98356',0,.1+j*.27,0,q);o=mesh(new T.TorusGeometry(1.85,.13,8,40),mat(c,1),0,2.2,0,q)}else if(i===65){for(let s of [-1,1])rock(s*1.6,1.9,0,1.5,3,1.9,'#718b9c',q);rock(0,4,0,3.0,1.1,2,'#718b9c',q);o=mesh(new T.TorusGeometry(1.7,.14,8,40),mat(c,1),0,1.9,-.7,q)}else{cyl(2.5,2.65,.4,'#bca16f',0,.25,0,q,24);for(let s of [-1,1])cyl(.28,.5,4.8,'#d7bb79',s*2.15,2.6,0,q);o=mesh(new T.TorusGeometry(1.8,.15,8,40),mat(c,1),0,2.5,0,q)}shortcuts[i]={g,o}}
 // Wizard's magic circle, and a distinct rune crown at the finishing tile.
 for(let i of [27,120]){let p=point(i),g=groupAt(i),c=i===27?'#dca1ff':'#ffe38b';for(let r of [3.25,3.8])runes.push({i,o:ring(r,c,0,-.06,0,g)});for(let k=0;k<8;k++){let a=k*Math.PI/4,o=mesh(new T.OctahedronGeometry(.26),mat(c,.75),Math.cos(a)*3.55,.22,Math.sin(a)*3.55,g);runes.push({i,o})}}
 // Local sparks and splash droplets, animated only while the matching trial is being shown.
 let burst=new T.Group();root.add(burst);burst.visible=false;let bm=new T.MeshBasicMaterial({color:'#a6eafa',transparent:true,opacity:1,depthWrite:false});let particles=Array.from({length:mobile?14:28},()=>mesh(new T.IcosahedronGeometry(.22,0),bm,0,0,0,burst));
 const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
 function update(ts,last,age,pending,stage='move'){
  let t=ts*.001,trial=stage==='move'&&last?.trial&&!last.exile&&[24,48,72,94,111].includes(last.from)&&age>=0&&age<8500,lastGate=trial?last.from:0,waiting=stage==='move'&&pending?.type==='gate'?pending.at:0;
  let active=lastGate||waiting,progress=trial?ease(age/1050):0,win=trial&&last.success;const passing=i=>stage==='move'&&last&&!last.exile&&last.from===i&&!last.trial&&last.path?.some(n=>n>i)&&age<8500;
  waterSurfaces.forEach(m=>m.uniforms.time.value=t);
  for(let d of planks){let f=active===24?(trial&&!win?1:.40):.07;let impact=lastGate===24&&!win?Math.sin(progress*Math.PI):0;d.o.position.y=d.y+Math.sin(t*7+d.i*2.2)*.12*f-impact*.16*Math.exp(-Math.pow((d.i-24)/1.1,2));d.o.rotation.z=d.angle+Math.sin(t*6+d.i)*.09*f}
  for(let {leaf,s} of gateParts[48].doors)leaf.position.x=s*(2.35+(lastGate===48&&win?progress*4.9:passing(48)?4.9:0));
  let falls=gateParts[72];falls.water.scale.x=lastGate===72&&win?1-progress*.98:passing(72)?.02:1;falls.wm.opacity=lastGate===72&&win?.12+.25*(1-progress):passing(72)?.12:.58;falls.drops.slice(12).forEach((o,j)=>{o.position.y=(t*4+j*.83)%8;o.position.x=Math.sin(j*2.4)*3.6});
  let trap=gateParts[94];trap.blocks.forEach(({b,s})=>b.position.x=s*(5.6+(lastGate===94?(win?progress*1.4:-Math.sin(progress*Math.PI)*2.0):0)));trap.orb.position.y=lastGate===94&&!win?7-Math.sin(progress*Math.PI)*5:7;trap.orb.rotation.x=t;
  flameMat.uniforms.time.value=t;flames.forEach(({flame,core,y,i},k)=>{let f=active===111?(trial&&win?.25:1.55):.62;flame.scale.set(1+.08*Math.sin(t*11+k),.4+f*(.65+.22*Math.sin(t*8+k)),1+.08*Math.cos(t*10+k));flame.position.y=y+.15*Math.sin(t*5+k);core.scale.y=1+.2*Math.sin(t*13+k)});embers.forEach(e=>{let f=(t*.45+e.k*.137)%1;e.o.position.set(e.x+Math.sin(e.k*2.1+t)*1.2*f,e.y+1+f*7,e.z+Math.cos(e.k*1.3+t)*1.2*f);e.o.scale.setScalar(1.3*(1-f)+.2)});
  for(let [i,o] of Object.entries(shortcuts)){o.o.rotation.z=t*.4;o.o.scale.setScalar(last?.from===+i&&last?.effect&&age<2200?1+.23*Math.sin(t*9):1)}
  for(let {i,o} of runes){o.rotation.z=t*.4;o.scale.setScalar(last?.from===i&&age<2500?1+.15*Math.sin(t*6):1)}
  burst.visible=!!trial&&age<2800;if(burst.visible){let p=point(lastGate),u=Math.max(0,age/2800);burst.position.set(p.x,p.y+.35,p.z);bm.color.set(lastGate===24||lastGate===72?'#b9efff':lastGate===111?'#ff9b43':win?'#e9d8a1':'#c4a8ba');bm.opacity=1-u;particles.forEach((o,i)=>{let a=i*2.399963,r=u*(3+i%5);o.position.set(Math.cos(a)*r,Math.sin(u*Math.PI)*(1.2+i%4),Math.sin(a)*r);o.rotation.set(t+i,t*.8,0)})}
 }
 return {root,update};
}
