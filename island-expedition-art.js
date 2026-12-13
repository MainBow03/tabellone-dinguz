import {buildOffshoreArchipelago} from "./island-archipelago.js";
import {buildIslandChallenges} from "./island-challenges.js";
import {puffTexture,lavaRock,detailTerrain,cobblePath,foliage,buildTree,initTreeGeometry,islandWind} from "./island-terrain.js";

/* Broad, gently rising adventure island. All 121 spaces use equal arc-length spacing. */
const knots=[[-75,105],[-112,76],[-128,28],[-119,-20],[-98,-65],[-58,-103],[-6,-119],[49,-112],[96,-87],[122,-47],[125,0],[111,49],[78,88],[30,99],[-14,86],[-45,61],[-43,16],[-13,-16],[30,-28],[52,-9],[45,25],[8,40]];
function spline(t){let n=knots.length-1,k=Math.min(n-1,Math.floor(t*n)),u=t*n-k,a=knots[Math.max(0,k-1)],b=knots[k],c=knots[k+1],d=knots[Math.min(n,k+2)];return [0,1].map(j=>.5*((2*b[j])+(-a[j]+c[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u*u+(-a[j]+3*b[j]-3*c[j]+d[j])*u*u*u))}
const samples=[];let length=0;for(let i=0;i<=1600;i++){let p=spline(i/1600);if(i)length+=Math.hypot(p[0]-samples[i-1].x,p[1]-samples[i-1].z);samples.push({x:p[0],z:p[1],d:length})}
export function expeditionPoint(i){let t=Math.max(0,Math.min(1,i/120)),d=length*t,lo=0,hi=samples.length-1;while(hi-lo>1){let m=(hi+lo)>>1;if(samples[m].d<d)lo=m;else hi=m}let a=samples[lo],b=samples[hi],f=(d-a.d)/(b.d-a.d||1);return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:routeHeight(t*120)}}
// Heights vary across the journey: coast, woodland hills, ravines, volcano and high sanctuary.
const altitude=[[0,3],[12,4.5],[24,12],[36,21],[48,31],[54,40],[60,41],[72,49],[82,55],[94,62],[102,68],[113,79],[120,83]];
function routeHeight(i){let j=1;while(j<altitude.length-1&&i>altitude[j][0])j++;let [a,h]=altitude[j-1],[b,k]=altitude[j],t=(i-a)/(b-a);return h+(k-h)*t+.50*Math.sin(i*.19)*Math.sin(Math.PI*i/120)}
const route=Array.from({length:481},(_,i)=>expeditionPoint(i/4));
const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
function coast(x,z){let a=Math.atan2(z,x),r=Math.hypot(x,z);return 153+8*Math.sin(a*3+.4)+5*Math.cos(a*5-.8)+3*Math.sin(a*7)-r}
function nearest(x,z){let best=Infinity,index=0;for(let i=0;i<route.length;i++){let p=route[i],d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;index=i}}return {d:Math.sqrt(best),i:index/4,p:route[index]}}
function ravine(i,lo,hi){return smooth((i-lo+.55)/.55)*smooth((hi+.55-i)/.55)}
function crossing(i){return 12*Math.exp(-Math.pow((i-57.5)/2.2,4))+9*Math.exp(-Math.pow((i-92)/1.8,4))+15*ravine(i,21.5,26.5)+13*ravine(i,109.7,112.3)}
function land(x,z,n=nearest(x,z)){let c=coast(x,z),edge=smooth(c/12),i=n.i;
 const peak=(px,pz,sx,sz,h)=>h*Math.exp(-((x-px)**2/sx+(z-pz)**2/sz));
 let relief=5+peak(-85,-60,1300,2200,19)+peak(100,-12,1700,2200,25)+peak(-5,62,2200,1100,31)+peak(12,21,2500,2600,57)+8*Math.sin(x*.037)*Math.cos(z*.041)+3*Math.sin(x*.095+z*.073);
 let trail=n.p.y-.76,shoulder=smooth((n.d-5.7)/15),outer=smooth((n.d-16)/34),rough=(Math.sin(x*.17+z*.12)*1.6+Math.cos(z*.24-x*.11)*1.1)*shoulder;
 let h=mix(trail,mix(trail,relief,.72)+rough,outer*.65+shoulder*.35);
 h-=crossing(i)*(1-smooth((n.d-14)/15));
 return mix(-3.2,h,edge)}

export function expeditionScenery(T,scene,point,opts={}){
 const mobile=opts.mobile;let seed=93847;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const mats=new Map(),mat=(c,e=0)=>{let k=c+'|'+e;if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:.82}));return mats.get(k)};
 const mesh=(g,m,x=0,y=0,z=0,p=scene)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const box=(w,h,d,c,x,y,z,p=scene)=>mesh(new T.BoxGeometry(w,h,d),mat(c),x,y,z,p);
 const cyl=(a,b,h,c,x,y,z,p=scene,n=14,e=0)=>mesh(new T.CylinderGeometry(a,b,h,n),mat(c,e),x,y,z,p);
 const ball=(x,y,z,sx,sy,sz,c,p=scene)=>{let o=mesh(new T.SphereGeometry(1,12,8),mat(c),x,y,z,p);o.scale.set(sx,sy,sz);return o};
 const rock=(x,y,z,sx,sy,sz,c,p=scene)=>{let o=mesh(new T.IcosahedronGeometry(1,1),mat(c),x,y,z,p);o.scale.set(sx,sy,sz);o.rotation.set(rand()*.7,rand()*6.28,rand()*.5);return o};
 const tube=(pts,r,c,e=0,p=scene)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q))),Math.max(14,pts.length*5),r,8,false),mat(c,e),0,0,0,p);
 const ring=(r,t,c,x,y,z,p=scene,e=0)=>{let o=mesh(new T.TorusGeometry(r,t,8,48),mat(c,e),x,y,z,p);o.rotation.x=-Math.PI/2;return o};
 // Rolling terrain with a scalloped coastline; broad clearings are part of the ground, not floating platforms.
 const N=mobile?118:160,span=350,vertices=[],colors=[],indices=[],biomes=['#addb81','#286d47','#659eae','#50404c','#a8d68c'].map(c=>new T.Color(c)),sand=new T.Color('#f5dfac'),shallows=new T.Color('#b6d4bd');
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){let x=(i/N-.5)*span,z=(j/N-.5)*span,n=nearest(x,z),c=coast(x,z),y=land(x,z,n),zone=clamp(n.i/25,0,4),k=Math.floor(zone),col=biomes[k].clone().lerp(biomes[Math.min(4,k+1)],smooth((zone-k-.77)/.23));
 let detail=.5+.5*Math.sin(x*.12+z*.05)*Math.cos(z*.14-x*.08),stone=new T.Color(k===3?'#817078':k===2?'#b0c5c6':k===4?'#aab4aa':'#9b9d73');col.lerp(stone,detail*.22*smooth((n.d-7)/9));if(k===2||k===3)col.multiplyScalar(.88+.14*Math.sin(y*.57)+detail*.12);if(k===0)col.lerp(sand,.48*(1-detail));if(k===1)col.lerp(new T.Color('#1e583e'),detail*.19);if(k===3)col.lerp(new T.Color('#b06448'),Math.pow(detail,4)*.23);if(k===4&&y>74)col.lerp(new T.Color('#f3efe0'),smooth((y-74)/12)*.45);
 col.lerp(sand,1-smooth((c-2)/11));if(c<0)col.lerp(shallows,smooth(-c/7));col.multiplyScalar(.96+.045*Math.sin(x*.21)*Math.cos(z*.19));vertices.push(x,y,z);colors.push(col.r,col.g,col.b);if(i&&j){let a=j*(N+1)+i;indices.push(a-N-2,a-1,a,a-N-2,a,a-N-1)}}
 let ground=new T.BufferGeometry();ground.setAttribute('position',new T.Float32BufferAttribute(vertices,3));ground.setAttribute('color',new T.Float32BufferAttribute(colors,3));ground.setIndex(indices);ground.computeVertexNormals();mesh(ground,detailTerrain(new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide})));
 // Continuous ribbon: smooth rounded shoulders and a broad walkable trail; no rectangular plank seams.
 function ribbon(width,offset,cols){let v=[],c=[],idx=[];for(let i=0;i<route.length;i++){let p=route[i],a=route[Math.max(0,i-1)],b=route[Math.min(route.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,zone=Math.min(4,Math.floor(i/100)),col=new T.Color(cols[zone]);for(let s of [-1,1]){v.push(p.x+nx*width*s,p.y+offset,p.z+nz*width*s);c.push(col.r,col.g,col.b)}if(i){let mid=(i-.5)/4;if(!((mid>=21.75&&mid<=26.25)||(mid>=109.35&&mid<=112.65)||(mid>=54.5&&mid<=60.5)||(mid>=89.5&&mid<=94.5))){let k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k)}}}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();let m=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide});if(offset>-.2)cobblePath(m);mesh(g,m)}
 ribbon(5.1,-.28,['#c2a277','#6a805a','#729aa5','#332d3e','#d0b779']);ribbon(4.35,-.19,['#f2d5a3','#c1ad79','#c4e3e5','#80737d','#fff0c8']);
 // Bright ocean and a curved surf outline following the actual coastline.
 const water=new T.ShaderMaterial({fog:true,uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{time:{value:0}}]),vertexShader:'#include <fog_pars_vertex>\nvarying vec3 p;varying vec3 wp;void main(){p=position;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',fragmentShader:'#include <fog_pars_fragment>\nuniform float time;varying vec3 p;varying vec3 wp;void main(){float a=atan(-p.y,p.x);float r=length(p.xy);float coast=153.+8.*sin(a*3.+.4)+5.*cos(a*5.-.8)+3.*sin(a*7.);float d=r-coast;float s=1.-smoothstep(3.,48.,d);float w=sin(p.x*.11+p.y*.14+time*.6)+sin(p.y*.19-p.x*.12-time*.4);float w2=sin(p.x*.37-p.y*.29+time*1.1)*sin(p.y*.33+p.x*.21-time*.9);vec3 deep=mix(vec3(.02,.24,.47),vec3(.04,.36,.62),.5+.5*sin(r*.012));vec3 c=mix(deep,vec3(.16,.78,.74),s);c=mix(c,vec3(.55,.95,.86),pow(1.-smoothstep(0.,9.,d),2.)*.55);c+=w*.022+w2*.018;float f=pow(max(0.,sin(d*.32-time*.9+w*.2)),10.)*(1.-smoothstep(3.,30.,d))*smoothstep(-2.,2.,d);vec3 v=normalize(cameraPosition-wp);vec3 n=normalize(vec3(w*.025+w2*.03,1.,w2*.025-w*.02));vec3 l=normalize(vec3(-.55,.76,.34));float spec=pow(max(dot(reflect(-l,n),v),0.),90.);float glint=step(.985,fract(sin(dot(floor(wp.xz*.9+vec2(time*.7,time*.45)),vec2(12.9898,78.233)))*43758.5453))*pow(max(w2,0.),2.);float fres=pow(1.-max(v.y,0.),3.);c=mix(c,vec3(.78,.92,.98),fres*.35);gl_FragColor=vec4(pow(max(c+f*.26+spec*.22*smoothstep(10.,60.,d)+glint*.5*smoothstep(40.,4.,d+40.),0.),vec3(2.2)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}'});
 let ocean=mesh(new T.PlaneGeometry(1600,1600),water,0,-.55,0);ocean.rotation.x=-Math.PI/2;
 function sideAt(i,d,side=1){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,x=p.x-dz/l*d*side,z=p.z+dx/l*d*side;return {x,z,y:land(x,z),angle:Math.atan2(dx,dz)}}
 initTreeGeometry(T);const treeMats=new Map(),treeMat=(c,k)=>{let key=c+'|'+k;if(!treeMats.has(key))treeMats.set(key,foliage(new T.MeshStandardMaterial({color:c,roughness:k?.72:.9}),{sway:[0,.07,.11][k]}));return treeMats.get(key)};
 function tree(x,y,z,h,palm=false){return buildTree(T,scene,treeMat,x,y,z,h,palm?'palm':Math.abs(Math.sin(x*3.1+z*1.7))<(y>38?.45:.24)?'pine':'leaf')}
 // Decorative route details never occupy a tile. Bridges cross actual depressions in the terrain.
 function bridge(lo,hi,kind){let material=kind==='wood'?'#ad7950':'#675b6a',trim=kind==='wood'?'#e6bb76':'#c8af97';for(let i=lo;i<hi;i+=.21){let p=point(i),a=point(i-.1),b=point(i+.1),o=box(9.25,.25,1.42,material,p.x,p.y-.10,p.z);o.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);o.rotation.x=-Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z))}for(let side of [-1,1]){let pts=[];for(let i=lo;i<=hi+.01;i+=.5){let p=sideAt(i,4.8,side),h=point(i).y;pts.push([p.x,h+1.25,p.z]);if(Math.round((i-lo)*2)%2===0){cyl(.14,.22,1.9,trim,p.x,h+.85,p.z,scene,9);if(Math.abs(i-(lo+hi)/2)<1.2)cyl(.40,.60,Math.max(1,h-p.y),material,p.x,(p.y+h)/2,p.z,scene,12)}}tube(pts,.10,trim);}}
 bridge(54.5,60.5,'wood');bridge(89.5,94.5,'stone');
 // Water and magma visible deep below the two crossings.
 for(let [center,width,col,em] of [[57.5,2.4,'#47bfd9',.22],[92,2.0,'#ff682b',1.25]]){let p=point(center),left=sideAt(center,19,-1),right=sideAt(center,19,1),base=p.y-crossing(center)+.15;let pts=[[left.x,land(left.x,left.z)+.1,left.z],[(left.x+p.x)/2,base+.4,(left.z+p.z)/2],[p.x,base,p.z],[(right.x+p.x)/2,base+.4,(right.z+p.z)/2],[right.x,land(right.x,right.z)+.1,right.z]];tube(pts,width,col,em);for(let side of [-1,1])for(let n=0;n<3;n++){let q=sideAt(center+(n-1)*.65,8.0+2.6*n,side);let y=land(q.x,q.z);rock(q.x,y-.1,q.z,2.0,1.3,1.7,center<75?'#a2b7bc':'#4c4655')}}

 // Low inlaid mosaics in the sanctuary, rustic trail markers in the jungle, luminous crystal edges.
 for(let i=2;i<120;i+=2){let p=point(i+.5),a=point(i),b=point(i+1),angle=Math.atan2(b.x-a.x,b.z-a.z);if(i>=100){for(let side of [-1,1]){let q=sideAt(i+.5,3.55,side);let o=box(.34,.055,2.1,'#d3a749',q.x,p.y-.115,q.z);o.rotation.y=angle}}else if(i>=50&&i<75){for(let side of [-1,1]){let q=sideAt(i+.5,4.65,side);let o=mesh(new T.OctahedronGeometry(.27),mat('#b4faff',.5),q.x,p.y+.13,q.z);o.scale.y=1.5}}else if(i>=25&&i<50){let q=sideAt(i+.5,4.60,1);cyl(.20,.29,.45,'#9b906e',q.x,p.y+.06,q.z,scene,8)}}
 let occupied=[];function open(x,z,r){let n=nearest(x,z);return coast(x,z)>9&&n.d>r+6.6&&!([24,48,72,94,111,27,65,99].some(i=>Math.abs(n.i-i)<2.7)&&n.d<18)&&!occupied.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r+1)}
 function reserve(x,z,r){occupied.push({x,z,r})}
 // Large scenic landmarks set back from the board; each has a generous clearing.
 let start=point(0),dock=new T.Group();dock.position.set(start.x-5,land(start.x-5,start.z),start.z+15);dock.rotation.y=-.3;scene.add(dock);for(let j=0;j<12;j++){box(5,.28,.8,'#b68c60',0,.2,j*.78,dock);if(j%3===0)for(let s of [-1,1])cyl(.18,.22,1.6,'#886544',s*2.4,.4,j*.78,dock)}reserve(dock.position.x,dock.position.z,7);
 let boat=new T.Group();boat.position.set(-94,-.1,130);boat.rotation.y=.6;scene.add(boat);ball(0,.35,0,2.4,.75,5,'#996247',boat);ball(0,.82,0,2.12,.22,4.55,'#e6c38c',boat);cyl(.13,.2,6,'#a37b52',0,3.3,0,boat);let sail=new T.Shape();sail.moveTo(0,0);sail.lineTo(0,4.6);sail.lineTo(3.2,0);sail.closePath();mesh(new T.ShapeGeometry(sail),new T.MeshStandardMaterial({color:'#fff1d2',side:T.DoubleSide}),.1,1.5,0,boat);
 function landmark(i,d,side,fn,r=8){let p=sideAt(i,d,side);let g=new T.Group();g.position.set(p.x,p.y-.1,p.z);g.rotation.y=p.angle;scene.add(g);reserve(p.x,p.z,r);fn(g);return g}
 landmark(35,16,1,g=>{for(let j=0;j<3;j++)cyl(6-j*.9,6.6-j*.9,.55,'#b8b08a',0,j*.52,0,g,24);for(let side of [-1,1])for(let k=0;k<3;k++){cyl(.42,.52,3.8,'#d7cba7',side*2.7,3.3,(k-1)*2.1,g,12);cyl(.62,.54,.35,'#c4b38c',side*2.7,5.25,(k-1)*2.1,g)}box(6.6,.65,6,'#a8b48a',0,5.7,0,g);cyl(0,4.8,1.6,'#e0c58a',0,6.8,0,g,4);for(let j=0;j<4;j++)rock(Math.cos(j*1.57)*6,.4,Math.sin(j*1.57)*6,1.4,.7,1.3,'#939c76',g)},8);
 let falls=[],foam=[],pools=[];for(let i of [55,66])landmark(i,18,1,g=>{let base=g.position.y;for(let j=0;j<7;j++)rock((j-3)*1.6,2.7+Math.sin(j)*.4,-3,2.5,5+Math.cos(j)*.8,2.7,'#8eaaa5',g);let pool=cyl(6,6,.22,'#67d6d5',0,.1,2.3,g,40,.12);pools.push(pool);ring(5.6,.10,'#bdf9e7',0,.24,2.3,g,.25);for(let j=0;j<3;j++){let x=(j-1)*1.45;falls.push(tube([[x,7.4,-2.8],[x,6.8,-1.7],[x,4.4,-.8],[x,.6,1]],.65,'#82e5ee',.15,g));let f=ball(x,.36,1.3,1.2,.25,.9,'#defdf3',g);foam.push(f)}for(let j=0;j<5;j++){let c=mesh(new T.OctahedronGeometry(.9+rand()*.8),mat('#71d8e6',.4),Math.cos(j*1.3)*5.5,.9,2.3+Math.sin(j*1.3)*5.5,g);c.scale.y=1.6}},9);
 let lavaMat=lavaRock(mat('#ff7331',1.25)),magmaMat=lavaRock(mat('#ff682b',1.25)),smoke=[],volcano=landmark(86,24,1,g=>{for(let j=0;j<12;j++){let a=j*6.283/12;rock(Math.cos(a)*6,2.3,Math.sin(a)*6,4.8,5.6,4.4,'#63545e',g)}cyl(4.2,9.5,10.5,'#64535b',0,5.1,0,g,32);cyl(3.5,3.5,.24,'#ff7331',0,10.6,0,g,36,1.25);ring(4.15,.22,'#ffb75b',0,10.65,0,g,.95);for(let j=0;j<3;j++){let a=j*2.1;tube([[Math.cos(a)*3.1,10.7,Math.sin(a)*3.1],[Math.cos(a)*4.8,8,Math.sin(a)*4.8],[Math.cos(a)*7,4.5,Math.sin(a)*7],[Math.cos(a)*10,.4,Math.sin(a)*10]],.65,'#ff7331',1.25,g)}{let sm=new T.SpriteMaterial({map:puffTexture(T),color:'#8d8387',transparent:true,depthWrite:false,opacity:.8});for(let j=0;j<12;j++){let o=new T.Sprite(sm);o.position.set(0,11,0);g.add(o);smoke.push(o)}}},12);
 const end=point(120),temple=landmark(120,18,-1,g=>{for(let j=0;j<4;j++)cyl(10-j*.8,10.4-j*.8,.58,j%2?'#eee0bc':'#c8ba98',0,j*.52,0,g,32);for(let s of [-1,1])for(let j=0;j<3;j++){let x=s*4,z=(j-1)*3.1;cyl(.65,.78,.45,'#d6b77c',x,2.05,z,g);cyl(.50,.62,5.0,'#fff0ce',x,4.7,z,g,18);cyl(.84,.6,.45,'#e2bf6e',x,7.34,z,g)}box(10.3,.7,10.2,'#dcb66c',0,7.8,0,g);let roof=cyl(0,7.6,3,'#e6bf59',0,9.5,0,g,4,.13);roof.rotation.y=Math.PI/4},12);
 let crown=mesh(new T.OctahedronGeometry(1.05),mat('#ffe27d',.8),0,11.9,0,temple);crown.scale.y=1.5;let halo=ring(2.0,.10,'#fff1a4',0,11.9,0,temple,.9);
 // Bespoke scenery silhouettes: beach huts, jungle canopy, jagged crystal spires and volcanic basalt.
 function localLandmark(i,d,side,r,fn){let q=sideAt(i,d,side);if(!open(q.x,q.z,r))return;reserve(q.x,q.z,r);let g=new T.Group();g.position.set(q.x,q.y,q.z);g.rotation.y=q.angle;scene.add(g);fn(g,q)}
 for(let i of [5,13,19])localLandmark(i,13,-1,5,g=>{for(let side of [-1,1])for(let z of [-2,2])cyl(.18,.22,2.8,'#a47950',side*2,1.2,z,g,10);box(5.1,.38,5.3,'#c59c6a',0,1.1,0,g);box(4.3,2.1,4.4,'#e7c495',0,2.4,0,g);let roof=cyl(0,4.0,2.3,'#ae8051',0,4.35,0,g,4);roof.rotation.y=Math.PI/4;box(1.2,1.7,.1,'#795338',0,2.1,2.23,g);for(let z of [-1.4,1.4])box(.12,.9,1,'#7bbac0',2.2,2.7,z,g)});
 for(let i of [29,41,46])localLandmark(i,14,-1,5,(g,q)=>{let h=8.5+rand()*2;let trunk=cyl(.60,1.15,h,'#73573d',0,h*.48,0,g,12);for(let k=0;k<6;k++){let a=k*2.4;ball(Math.cos(a)*2.1,h+(k%2)*.7,Math.sin(a)*2.1,3.1,1.7,2.7,k%2?'#438b46':'#69ad4c',g);tube([[Math.cos(a)*1.6,h-1,Math.sin(a)*1.6],[Math.cos(a)*2.6,h-3,Math.sin(a)*2.6],[Math.cos(a)*2.8,h-5.5,Math.sin(a)*2.8]],.055,'#48794b',0,g)}});
 for(let i of [51,63,69,74])localLandmark(i,12,-1,4.5,g=>{for(let k=0;k<4;k++){let a=k*2.4,o=mesh(new T.CylinderGeometry(0,.8+k*.24,3.5+k*1.25,5),mat(k%2?'#8be2ed':'#638fae',.19),Math.cos(a)*1.7,(3.5+k*1.25)*.46,Math.sin(a)*1.7,g);o.rotation.z=(k-1.5)*.13}rock(0,.45,0,3.8,1.2,3.0,'#91a6af',g)});
 for(let i of [78,84,96,98])localLandmark(i,14,-1,4.5,g=>{for(let k=0;k<7;k++){let a=k*2.4,h=2.3+(k%4)*1.65;cyl(.80,1.05,h,k%2?'#514859':'#75616a',Math.cos(a)*2.5,h*.47,Math.sin(a)*2.5,g,6)}for(let k=0;k<3;k++){let a=k*2.1;tube([[0,.18,0],[Math.cos(a)*1.8,.22,Math.sin(a)*1.8],[Math.cos(a+.2)*3.9,.26,Math.sin(a+.2)*3.9]],.13,'#ff9344',.9,g)}});
 for(let i of [104,110,116])localLandmark(i,12,1,4,g=>{cyl(2.9,3.3,.50,'#cfc7ae',0,.15,0,g,24);for(let side of [-1,1]){cyl(.38,.60,3.5,'#fff0cf',side*1.65,1.85,0,g,16);cyl(.62,.42,.3,'#e6bc68',side*1.65,3.62,0,g)}let o=mesh(new T.TorusGeometry(1.7,.12,8,32,Math.PI),mat('#e4bf69',.25),0,3.60,0,g);let gem=mesh(new T.OctahedronGeometry(.55),mat('#ffe2a1',.5),0,2.7,0,g)});
 // Wide pale-blue cloud banks near the high plateau, never over the path.
 let summitClouds=[];for(let i=0;i<5;i++){let p=sideAt(104+i*3,27+i%2*4,i%2?1:-1),g=new T.Group();g.position.set(p.x,Math.max(39,p.y-4),p.z);scene.add(g);for(let j=0;j<5;j++)ball((j-2)*2.5,Math.sin(j)*.7,Math.cos(j)*1.5,3.8,1.2,2.6,'#e1f4ef',g);summitClouds.push(g)}

 // Crystal grotto: real open passage, with a reversible camera-facing cutaway.
 const cave=new T.Group(),caveRoof=new T.Group(),caveWalls={[-1]:new T.Group(),[1]:new T.Group()};scene.add(cave);cave.add(caveRoof,caveWalls[-1],caveWalls[1]);
 const caveFrame=i=>{let p=point(i),a=point(i-.25),b=point(i+.25),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;return {p,nx:-dz/l,nz:dx/l}};
 for(let i=61;i<=66;i+=.5){let {p,nx,nz}=caveFrame(i);
  for(let side of [-1,1]){
   let x=p.x+nx*side*10.0,z=p.z+nz*side*10.0,y=land(x,z),wall=caveWalls[side];
   rock(x,Math.max(y,p.y-2)+3.5,z,4.0,6.6,4.6,'#53677e',wall);
   rock(x,p.y+9,z,4.4,4.1,4.5,'#667b8c',wall);
   // Low mineral ledges remain visible even when the near wall is cut away.
   rock(p.x+nx*side*7.7,p.y-.35,p.z+nz*side*7.7,1.9,1.15,2.1,'#7896a8',cave);
   if(i%1===0){let c=mesh(new T.OctahedronGeometry(.85),mat(side===1?'#5cdbef':'#b09cf7',.65),p.x+nx*side*7.2,p.y+1.35,p.z+nz*side*7.2,cave);c.scale.y=1.9;c.rotation.z=side*.18}
  }
  for(let j=-1;j<=1;j++){let x=p.x+nx*j*4.8,z=p.z+nz*j*4.8;rock(x,p.y+15+Math.cos(j)*.8,z,4.9,3.8,4.7,'#53677b',caveRoof);if(i%1===0&&j!==0){let st=mesh(new T.ConeGeometry(.65,3.4,6),mat('#93b9c9'),x,p.y+12.0,z,caveRoof);st.rotation.z=Math.PI}}
  reserve(p.x,p.z,13);
 }
 // Continuous luminous rails frame the interior floor, below the tile surfaces.
 for(let side of [-1,1]){let pts=[];for(let i=60.65;i<=66.35;i+=.20){let {p,nx,nz}=caveFrame(i);pts.push([p.x+nx*side*4.15,p.y+.02,p.z+nz*side*4.15])}tube(pts,.12,side===1?'#90e9f4':'#c4b8ff',.6,cave)}
 const caveMid=caveFrame(63.5);let caveSide=1;
 function updateCaveView(camera,cutaway=false){
  if(!camera)return;
  let d=(camera.position.x-caveMid.p.x)*caveMid.nx+(camera.position.z-caveMid.p.z)*caveMid.nz;
  if(Math.abs(d)>2)caveSide=d>0?1:-1;
  caveRoof.visible=!cutaway;
  caveWalls[-1].visible=!cutaway||caveSide!==-1;
  caveWalls[1].visible=!cutaway||caveSide!==1;
 }
 for(let i of [61.5,64,65.5]){let p=point(i),light=new T.PointLight(i===64?'#b8a5ff':'#76eaff',18,20,1.6);light.position.set(p.x,p.y+5,p.z);if(!mobile||i===64)scene.add(light)}
 const archipelago=buildOffshoreArchipelago(T,scene,opts);
 // Visible small schools of fish at the surface and occasional leaping fish.
 let fish=[];for(let i=0;i<(mobile?12:24);i++){let g=new T.Group();scene.add(g);let c=['#ffd580','#73d8ed','#ff9678','#d3f0cb'][i%4];ball(0,0,0,.76,.27,.25,c,g);let tail=mesh(new T.ConeGeometry(.34,.62,3),mat(c),-.85,0,0,g);tail.rotation.z=Math.PI/2;ball(.45,.09,.21,.055,.055,.055,'#20343b',g);fish.push({g,tail})}
 
 // Chapter landmarks and visual identity, outside the playable lane.
 const chapters=[
 [3,'BAIA DEI VIAGGIATORI','01 · COSTA TROPICALE','#217b88','#ffdc8c'],
 [28,'GIUNGLA DELLE STATUE','02 · ROVINE ANTICHE','#285c40','#b5ed83'],
 [50,'CASCATE DI CRISTALLO','03 · VALLE LUMINOSA','#365b83','#91f5ff'],
 [75,'CALDERA DEL VULCANO','04 · TERRA DI FUOCO','#593642','#ffab65'],
 [100,'SANTUARIO DELLE NUVOLE','05 · VERSO LA VETTA','#786136','#fff2a8']];
 for(let [i,name,sub,ink,accent] of chapters){
  let p=point(i),q=[sideAt(i,10,-1),sideAt(i,10,1)].sort((a,b)=>Math.abs(a.y-p.y)-Math.abs(b.y-p.y))[0];
  if(nearest(q.x,q.z).d<7)continue;let g=new T.Group();g.position.set(q.x,q.y,q.z);g.rotation.y=q.angle;scene.add(g);reserve(q.x,q.z,4);
  cyl(2.4,2.7,.45,ink,0,.15,0,g,12);
  for(let side of [-1,1]){cyl(.23,.36,4.6,ink,side*2.7,2.3,0,g,8);cyl(.36,.36,.25,accent,side*2.7,4.6,0,g,8)}
  box(5.8,1.9,.26,ink,0,3.5,0,g);
  let cv=document.createElement('canvas');cv.width=768;cv.height=256;let c=cv.getContext('2d');c.fillStyle=ink;c.fillRect(0,0,768,256);c.strokeStyle=accent;c.lineWidth=12;c.strokeRect(12,12,744,232);c.textAlign='center';c.textBaseline='middle';c.fillStyle=accent;c.font='bold 30px system-ui';c.fillText(sub,384,70);c.fillStyle='#fff9e6';c.font='900 48px system-ui';c.fillText(name,384,155,700);
  let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;let sm=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide});
  for(let side of [-1,1]){let face=mesh(new T.PlaneGeometry(5.76,1.86),sm,0,3.5,side*.15,g);if(side===-1)face.rotation.y=Math.PI}
  let gem=mesh(new T.OctahedronGeometry(.78),mat(accent,.35),0,5.25,0,g);gem.scale.y=1.5;
 }
 for(let i=7;i<120;i+=4){if([14,22,24,27,39,46,48,61,65,72,74,81,85,89,94,96,99,102,106,111,115,120].some(n=>Math.abs(n-i)<2.1))continue;
  let k=Math.min(4,Math.floor(i/25)),q=sideAt(i,10.5,i%8===3?1:-1);if(!open(q.x,q.z,2.4))continue;reserve(q.x,q.z,2.4);let g=new T.Group();g.position.set(q.x,q.y,q.z);g.rotation.y=q.angle;scene.add(g);
  if(k===0){for(let j=0;j<3;j++)ball((j-1)*.65,.18+j*.09,.3*Math.sin(j),.55,.27,.38,j%2?'#ffbb8b':'#f3e5b7',g)}
  else if(k===1){for(let j=0;j<3;j++){let o=box(.85,1.3+j*.44,.65,j%2?'#a1a48a':'#73876c',(j-1)*1.1,.65+j*.22,0,g);o.rotation.y=j*.2;ball((j-1)*1.1,1.3+j*.44,0,.52,.18,.46,'#527f49',g)}}
  else if(k===2){for(let j=0;j<3;j++){let o=mesh(new T.OctahedronGeometry(.60+j*.12),mat(j%2?'#b8a4ff':'#8de6ed',.42),(j-1)*.95,1+j*.35,0,g);o.scale.y=2;o.rotation.z=(j-1)*.2}}
  else if(k===3){for(let j=0;j<3;j++)cyl(.55,.78,1.35+j*.6,j%2?'#735963':'#433b49',(j-1),.65+j*.3,0,g,6);box(2.5,.07,.45,'#e28e51',0,.12,1,g)}
  else{for(let side of [-1,1]){cyl(.27,.40,2.8,'#fff0cf',side*1.35,1.4,0,g,12);ball(side*1.35,2.9,0,.38,.38,.38,'#e4b95d',g)}ring(1.05,.08,'#ead27d',0,.17,0,g,.3)}
 }
 // Open lawns with pockets of vegetation instead of cluttering the trail.
 for(let i=0;i<(mobile?210:350);i++){let a=rand()*6.283,r=Math.sqrt(rand())*143,x=Math.cos(a)*r,z=Math.sin(a)*r,n=nearest(x,z);if(!open(x,z,2.4))continue;let y=land(x,z,n);if(y<.3)continue;let coastPalm=coast(x,z)<25||n.i<25;if(n.i<50||n.i>=100||coastPalm){tree(x,y-.10,z,3.8+rand()*2.2,coastPalm);reserve(x,z,2.0)}else if(n.i<75){let b=rock(x,y-.35,z,1.8+rand(),1.1+rand(),1.6+rand(),'#9eb8ac');for(let j=0;j<3;j++){let q=mesh(new T.OctahedronGeometry(.65+rand()*.6),mat(j%2?'#88d7e4':'#63c2cf',.16),x+(j-1)*.95,y+.95,z);q.scale.y=1.8;q.rotation.z=(j-1)*.22}reserve(x,z,2)}else{rock(x,y-.3,z,2+rand(),1+rand()*1.5,1.8+rand(),'#807276');reserve(x,z,2.2)}}
 // Colourful flower patches and smooth stones, far enough away to preserve sightlines.
 for(let i=0;i<95;i++){let p=sideAt(1+rand()*118,8.5+rand()*4,rand()<.5?-1:1);if(coast(p.x,p.z)<7||nearest(p.x,p.z).d<7||!open(p.x,p.z,.8))continue;let color=['#f5cb6e','#eaa6b2','#f4ead0','#8fc7e9'][i%4];for(let j=0;j<4;j++)ball(p.x+Math.sin(j*2.4)*.7,p.y+.13,p.z+Math.cos(j*2.4)*.7,.32,.23,.32,color)}
 let clouds=[],birds=[];for(let i=0;i<9;i++){let a=i*2.4,r=170+rand()*30,g=new T.Group();g.position.set(Math.cos(a)*r,24+rand()*35,Math.sin(a)*r);scene.add(g);for(let j=0;j<5;j++)ball((j-2)*4,Math.sin(j)*1.2,Math.cos(j),5,1.8+rand(),3.2,'#f1faf3',g);clouds.push(g)}
 for(let i=0;i<5;i++){let g=new T.Group();scene.add(g);for(let s of [-1,1])box(1.35,.055,.26,'#fff6df',s*.66,0,0,g);birds.push(g)}
 // Instance static objects (including trees) by geometry and material.
 let challenges=buildIslandChallenges(T,scene,point,land,opts);let keep=new Set([archipelago.root,challenges.root,ocean,...clouds,...summitClouds,...birds,...fish.map(f=>f.g),cave,volcano,temple,...falls,...foam,...pools]),groups=new Map();
 function collect(o){if(!o.isMesh||o.isInstancedMesh||keep.has(o)||o.material.isShaderMaterial||o.material.transparent||o.geometry.type==='BufferGeometry')return;let k=o.material.uuid+'|'+o.geometry.type+'|'+JSON.stringify(o.geometry.parameters),a=groups.get(k)||[];a.push(o);groups.set(k,a)}
 for(let o of [...scene.children]){if(keep.has(o))continue;if(o.isMesh)collect(o);else if(o.isGroup){o.updateMatrixWorld(true);o.traverse(collect)}}
 for(let a of groups.values()){if(a.length<3)continue;let first=a[0],inst=new T.InstancedMesh(first.geometry,first.material,a.length);a.forEach((o,i)=>{o.updateWorldMatrix(true,false);inst.setMatrixAt(i,o.matrixWorld);o.removeFromParent();if(o!==first)o.geometry.dispose()});inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst)}
 return {end,volcanoPeak:{x:volcano.position.x,y:volcano.position.y+10.7,z:volcano.position.z},groundHeight:land,updateCaveView,update(ts,hot,celebrate,last=null,age=99999,pending=null,stage='move'){challenges.update(ts,last,age,pending,stage);archipelago.update(ts);let t=ts*.001;water.uniforms.time.value=t;islandWind.value=t;lavaMat.emissiveIntensity=(hot?2.4:1.25)+Math.sin(t*3)*.15;magmaMat.emissiveIntensity=1.2+Math.sin(t*2.2+1)*.12;smoke.forEach((o,i)=>{let f=(t*(hot?.2:.1)+i/12)%1;o.position.set(Math.sin(i+t*.5)*f*4,11.5+f*(hot?16:11),Math.cos(i)*f*3);o.scale.setScalar((2.2+f*(hot?9:6)));o.material.opacity=hot?.85:.7;o.material.rotation=0});foam.forEach((o,i)=>o.scale.y=.25+.12*Math.sin(t*3+i));clouds.forEach((g,i)=>g.position.x+=Math.sin(t*.1+i)*.012);summitClouds.forEach((g,i)=>g.position.x+=Math.sin(t*.13+i)*.009);birds.forEach((g,i)=>{let a=t*.14+i*1.26;g.position.set(Math.cos(a)*170,17+i*3+Math.sin(t+i),Math.sin(a)*170);g.rotation.y=-a;g.children.forEach((o,j)=>o.rotation.z=Math.sin(t*5+i)*(j?1:-1)*.45)});fish.forEach(({g,tail},i)=>{let school=Math.floor(i/6),a=t*.045+school*1.65+(i%6)*.025,r=169+school*6+(i%3)*2.1+Math.sin(t*.6+i)*.9;let jump=Math.max(0,Math.sin(t*.8+i*1.7)-.93)*13;g.position.set(Math.cos(a)*r,-.37+jump,Math.sin(a)*r);g.rotation.y=-a-Math.PI/2;tail.rotation.y=Math.sin(t*12+i)*.5});crown.rotation.y=t*.7;halo.material.emissiveIntensity=celebrate?2.5:.9+.2*Math.sin(t*2)}};
}
