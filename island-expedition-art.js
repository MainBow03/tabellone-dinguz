
/* Expedition landscape: irregular terraced mountain, hand-authored landmarks, animated ocean. */
const profiles=[[-3,66],[-1.2,64],[.1,62],[1.3,59],[2,56],[8,49],[11,47],[15,45],[20,42],[25,39],[30,35],[35,31],[40,28],[45,24],[48.5,20],[49,11],[49,0]];
function radiusAt(y){for(let j=1;j<profiles.length;j++){let [b,rb]=profiles[j], [a,ra]=profiles[j-1];if(y<=b)return ra+(rb-ra)*(b===a?0:(y-a)/(b-a))}return 0}
function radial(a,r,y){return r*(1+.045*Math.sin(a*3+y*.055)+.032*Math.cos(a*5-y*.08)+.022*Math.sin(a*9+y*.05))}
export function expeditionPoint(i){
 const t=Math.max(0,Math.min(1,i/120)),a=-1.24+t*Math.PI*4.85,y=2.6+46*t+1.05*Math.sin(t*Math.PI*6);
 const r=radial(a,radiusAt(y-.75),y-.75)+2.05;
 return {x:Math.cos(a)*r,y,z:Math.sin(a)*r*.88};
}
export function expeditionScenery(T,scene,point,opts={}){
 const mobile=opts.mobile,random=(()=>{let s=419825;return()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)})();
 const materials=new Map(),material=(c,e=0)=>{let k=c+'|'+e;if(!materials.has(k))materials.set(k,new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:e,roughness:.77,flatShading:false}));return materials.get(k)};
 const add=(g,m,x=0,y=0,z=0,p=scene)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const box=(w,h,d,c,x,y,z,p=scene,e=0)=>add(new T.BoxGeometry(w,h,d),material(c,e),x,y,z,p);
 const cyl=(a,b,h,c,x,y,z,p=scene,n=12,e=0)=>add(new T.CylinderGeometry(a,b,h,n),material(c,e),x,y,z,p);
 const rock=(x,y,z,sx,sy,sz,c,p=scene)=>{let o=add(new T.DodecahedronGeometry(1,0),material(c),x,y,z,p);o.scale.set(sx,sy,sz);o.rotation.set(random()*.6,random()*6,random()*.4);return o};
 const ball=(x,y,z,sx,sy,sz,c,p=scene)=>{let o=add(new T.SphereGeometry(1,12,8),material(c),x,y,z,p);o.scale.set(sx,sy,sz);return o};
 const tube=(pts,r,c,p=scene,e=0)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q))),Math.max(12,pts.length*5),r,6,false),material(c,e),0,0,0,p);
 const ring=(r,t,c,x,y,z,p=scene,e=0)=>{let o=add(new T.TorusGeometry(r,t,6,40),material(c,e),x,y,z,p);o.rotation.x=-Math.PI/2;return o};
 // Continuous irregular terrain. Radial cross-sections include the beach, five slopes and summit plateau.
 const seg=mobile?96:144,positions=[],colors=[],indices=[];
 const stops=[[-3,'#ba9b75'],[.1,'#eed298'],[2.2,'#b4d57d'],[10,'#7eb852'],[18,'#488b53'],[24,'#77ad8b'],[30,'#92b9aa'],[34,'#655b66'],[42,'#514754'],[46,'#b9c9b8'],[49,'#eee1b5']].map(([y,c])=>[y,new T.Color(c)]);
 function shade(y,a){let col=stops[0][1].clone();for(let j=1;j<stops.length;j++){let [hi,c]=stops[j],[lo,p]=stops[j-1];if(y<=hi){col=p.clone().lerp(c,Math.max(0,(y-lo)/(hi-lo)));break}col=c.clone()}return col.multiplyScalar(.94+.08*Math.sin(a*7+y*.34)+.05*Math.cos(a*13-y*.18))}
 for(let j=0;j<profiles.length;j++){let [y,r]=profiles[j];for(let i=0;i<=seg;i++){let a=i/seg*Math.PI*2,rr=radial(a,r,y),yy=y+(j>3&&j<profiles.length-2?Math.sin(a*5+y*.3)*.65:0);positions.push(Math.cos(a)*rr,yy,Math.sin(a)*rr*.88);let c=shade(y,a);colors.push(c.r,c.g,c.b);if(j&&i){let k=j*(seg+1)+i;indices.push(k-seg-2,k-1,k,k-seg-2,k,k-seg-1)}}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();add(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide}),0,0,0);
 // Sculpted trail foundation keeps all 121 spaces above the slope; wide sandstone paving.
 const path=Array.from({length:121},(_,i)=>point(i));
 for(let i=0;i<120;i++){let p=path[i],q=path[i+1],dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y,len=Math.hypot(dx,dy,dz);let o=box(3.35,.72,len+.45,i<25?'#caa877':i<50?'#8a9b70':i<75?'#9aaeb0':i<100?'#6c5960':'#c6b995',(p.x+q.x)/2,(p.y+q.y)/2-.62,(p.z+q.z)/2);o.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(dx,dy,dz).normalize());let edge=box(3.0,.10,len+.32,i<100?'#dbc498':'#f1dca2',o.position.x,o.position.y+.39,o.position.z);edge.quaternion.copy(o.quaternion)}
 // Rock shelves and carved supports anchor the entire board to the cliff face.
 for(let i=0;i<120;i+=2){let p=path[i],a=Math.atan2(p.z/.88,p.x),r=Math.hypot(p.x,p.z/.88),inner=radial(a,radiusAt(p.y-1.6),p.y-1.6)-.9,mid=(r+inner)*.5,depth=Math.max(2.4,r-inner+1.6),c=i<25?'#b7a481':i<50?'#728d65':i<75?'#8aa29a':i<100?'#63525a':'#bcb8a4';let shelf=box(3.2,1.30,depth,c,Math.cos(a)*mid,p.y-1.24,Math.sin(a)*mid*.88);shelf.rotation.y=Math.PI/2-a;if(i%6===0){let q=rock(Math.cos(a)*(r-1.5),p.y-2.0,Math.sin(a)*(r-1.5)*.88,2.1,2.5,1.75,c);q.rotation.y=a}}
 // The rugged peak has rock spurs and a carved plateau rather than a smooth bare cone.
 for(let i=0;i<40;i++){let a=i*2.399963,y=7+random()*38,r=radial(a,radiusAt(y),y)-2.4,x=Math.cos(a)*r,z=Math.sin(a)*r*.88;if(path.some(p=>Math.hypot(p.x-x,p.z-z)<4.0&&Math.abs(p.y-y)<5))continue;rock(x,y-.8,z,2.4+random()*2,2.0+random()*3,2.0+random()*1.7,y<19?'#7b956d':y<30?'#90aaa0':y<43?'#665762':'#c3c4b1')}
 // Animated shallow-water gradient, white surf and ripple rings.
 let seaMat=new T.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:'varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'uniform float time; varying vec3 vP; void main(){float r=length(vec2(vP.x,vP.y/0.88));float w=sin(vP.x*.19+vP.y*.15+time*.55)+sin(vP.y*.28-vP.x*.11-time*.39);float shore=1.0-smoothstep(56.0,94.0,r);vec3 c=mix(vec3(.035,.37,.57),vec3(.17,.79,.72),shore);float foam=pow(max(0.0,sin(r*.39-time*.8+w*.4)),12.0)*(1.0-smoothstep(62.0,84.0,r))*smoothstep(57.0,61.0,r);c+=vec3(.54,.65,.58)*foam*.52+vec3(.04,.08,.08)*w;gl_FragColor=vec4(c,1.0);}'});
 const sea=add(new T.PlaneGeometry(1100,1100),seaMat,0,-.52,0);sea.rotation.x=-Math.PI/2;
 let surf=[];for(let j=0;j<3;j++){let g=new T.TorusGeometry(64+j*2,.09,5,120),m=new T.MeshBasicMaterial({color:'#e4fff3',transparent:true,opacity:.32,depthWrite:false}),o=add(g,m,0,-.43,0);o.rotation.x=-Math.PI/2;o.scale.y=.88;surf.push(o)}
 const nearPath=(x,y,z,d=3.0)=>path.some(p=>Math.hypot(p.x-x,p.z-z)<d&&Math.abs(p.y-y)<4.0);
 function tree(x,y,z,h,palm=false){
 let g=new T.Group();g.position.set(x,y,z);scene.add(g);let trunk=cyl(h*.055,h*.095,h,'#856344',0,h*.5,0,g,8);trunk.rotation.z=palm?.10:0;
 if(palm){for(let k=0;k<7;k++){let a=k*Math.PI*2/7;let o=ball(Math.cos(a)*h*.29,h*.99,Math.sin(a)*h*.29,h*.40,h*.075,h*.15,k%2?'#66b84c':'#399858',g);o.rotation.y=-a;o.rotation.z=-.20;let tip=ball(Math.cos(a)*h*.48,h*.84,Math.sin(a)*h*.48,h*.22,h*.075,h*.10,'#4ba94f',g);tip.rotation.y=-a}for(let k=0;k<3;k++)ball(Math.cos(k*2.1)*.32,h*.89,Math.sin(k*2.1)*.32,.2,.24,.2,'#92673d',g)}
 else {for(let k=0;k<5;k++){let a=k*2.4;ball(Math.cos(a)*h*.19,h*(.78+(k%2)*.10),Math.sin(a)*h*.19,h*.30,h*.23,h*.29,k%2?'#328b59':'#59ad57',g)}ball(0,h*1.03,0,h*.23,h*.24,h*.23,'#75bf55',g)}return g;
 }
 // Beach palms, driftwood, docks, colourful flags and a beached expedition boat.
 for(let i=0;i<(mobile?37:58);i++){let a=i*2.399963,rr=55+random()*5,x=Math.cos(a)*rr,z=Math.sin(a)*rr*.88;if(!nearPath(x,.6,z,3.8))tree(x,.5,z,3+random()*2.2,true)}
 let start=point(0),dock=new T.Group();dock.position.set(start.x,0,start.z);dock.rotation.y=-Math.atan2(start.z,start.x)+Math.PI/2;scene.add(dock);
 for(let j=0;j<12;j++){box(3.7,.25,.66,'#b98b57',0,.75,1.7+j*.62,dock);if(j%3===0)for(let side of [-1,1]){cyl(.14,.20,1.85,'#765840',side*1.75,.65,1.7+j*.62,dock);ball(side*1.75,1.63,1.7+j*.62,.18,.18,.18,'#e7c38c',dock)}}
 let boat=new T.Group();boat.position.set(6,.05,7);boat.rotation.y=.35;dock.add(boat);let hull=ball(0,.35,0,1.6,.65,3.3,'#7f4e3a',boat);ball(0,.76,0,1.32,.22,2.85,'#e2bc7d',boat);cyl(.10,.15,4.7,'#8e6544',0,2.6,0,boat);let sail=new T.Shape();sail.moveTo(0,0);sail.lineTo(0,3.5);sail.lineTo(2.4,0);sail.closePath();add(new T.ShapeGeometry(sail),new T.MeshStandardMaterial({color:'#fff3ce',side:T.DoubleSide}),.1,1.2,0,boat);
 for(let j=0;j<15;j++){let a=random()*6.28,rr=58+random()*3;rock(Math.cos(a)*rr,.25,Math.sin(a)*rr*.88,.45+random(),.35,.55,'#efe0b3')}
 // Dense woodland and crystal slopes: objects placed on the contour, not floating above it.
 for(let i=0;i<(mobile?110:190);i++){let t=.10+random()*.47,y=3+t*46,a=random()*6.28,r=radial(a,radiusAt(y),y)-.65,x=Math.cos(a)*r,z=Math.sin(a)*r*.88;if(nearPath(x,y,z,3.6))continue;if(t<.40)tree(x,y-.8,z,2.9+random()*2.6);else{let c=random()>.5?'#5ea7b8':'#8fcbd5';rock(x,y-.55,z,1.6,1.2,1.3,'#8a9e9d');for(let k=0;k<3;k++){let crystal=add(new T.OctahedronGeometry(.7+random()*.55,0),material(c,.22),x+(k-1)*.66,y+.65+random()*.5,z);crystal.scale.y=1.7;crystal.rotation.z=(k-1)*.20}}}
 // Ancient stairway ruins at the jungle gate, crystal pools and cliff waterfalls.
 function landmark(i,fn){let p=point(i),a=Math.atan2(p.z/.88,p.x),g=new T.Group();g.position.set(p.x-Math.cos(a)*4.0,p.y-.65,p.z-Math.sin(a)*4.0);g.rotation.y=Math.PI/2-a;scene.add(g);fn(g);return g}
 landmark(34,g=>{for(let k=0;k<3;k++)box(6.6-k*1.3,.48,4.8-k*.8,'#9b9b77',0,k*.46,0,g);for(let side of [-1,1]){for(let k=0;k<4;k++)box(.85,.67,.85,k%2?'#aab08b':'#849773',side*2.1,1.6+k*.68,0,g);box(1.05,.27,1.05,'#e0c999',side*2.1,4.15,0,g)}box(5.15,.85,1.1,'#7c916c',0,4.36,0,g);for(let j=0;j<5;j++)box(.68,.24,.35,'#bcd18c',(j-2)*.87,4.85,.56,g)});
 let falls=[],foam=[];for(let i of [52,64,70]){let p=point(i),a=Math.atan2(p.z/.88,p.x)+.29;let topY=p.y+2.8,topR=radiusAt(topY),x=Math.cos(a)*topR,z=Math.sin(a)*topR*.88;let points=[];for(let j=0;j<=9;j++){let y=topY-j*2.1,r=radial(a,radiusAt(y),y)+.9;points.push([Math.cos(a)*r,y,Math.sin(a)*r*.88])}let water=tube(points,.70,'#6ae5f1',scene,.18);falls.push(water);for(let j=0;j<4;j++){let q=points[points.length-1];let b=ball(q[0]+(j-1.5)*.8,q[1]+.3,q[2],1.2,.36,.78,'#d0fff8');foam.push(b)}}
 // Volcanic side peak and a branching lava cascade, set away from the trail.
 let vp=point(86),va=Math.atan2(vp.z/.88,vp.x)+.37,vr=radiusAt(vp.y)-6,vx=Math.cos(va)*vr,vz=Math.sin(va)*vr*.88,vy=vp.y-1;
 let volcano=new T.Group();volcano.position.set(vx,vy,vz);scene.add(volcano);
 cyl(4.0,8.0,8.5,'#51434d',0,3.1,0,volcano,15);cyl(2.65,4.05,.8,'#713e42',0,7.3,0,volcano,20);let lavaMat=material('#ff671d',1.25);cyl(2.55,2.55,.18,'#ff671d',0,7.78,0,volcano,24,1.25);ring(3.05,.22,'#ffb13a',0,7.78,0,volcano,1.1);
 let lava=[];for(let k=0;k<4;k++){let a=k*1.57+.35,pts=[[vx+Math.cos(a)*2.5,vy+7.82,vz+Math.sin(a)*2.5],[vx+Math.cos(a)*3.9,vy+6.6,vz+Math.sin(a)*3.9],[vx+Math.cos(a)*5.5,vy+3.1,vz+Math.sin(a)*5.5],[vx+Math.cos(a)*7.5,vy+.2,vz+Math.sin(a)*7.5]];lava.push(tube(pts,.47,'#ff671d',scene,1.25))}
 for(let i=0;i<(mobile?45:75);i++){let y=32+random()*11,a=random()*6.28,r=radial(a,radiusAt(y),y)-.3,x=Math.cos(a)*r,z=Math.sin(a)*r*.88;if(!nearPath(x,y,z,3.3))rock(x,y-.4,z,1.2+random()*1.7,.7+random()*1.8,1.0+random(),'#554750')}
 let smoke=[];for(let i=0;i<12;i++){let b=ball(vx,vy+8,vz,1,1,1,'#8b7b85');smoke.push(b)}
 // Summit: broad marble sanctuary, gold roof, stairs, obelisk, radiant crown.
 const end=point(120),temple=new T.Group();temple.position.set(end.x,end.y-.45,end.z);let ea=Math.atan2(end.z,end.x);temple.rotation.y=Math.PI/2-ea;scene.add(temple);
 box(9.8,1.3,9.3,'#b3a78e',0,-.8,-2.5,temple);for(let j=0;j<4;j++)box(8.9-j*.7,.34,7.1-j*.5,j%2?'#e4d7b6':'#bfae89',0,j*.32,-2.5,temple);
 for(let side of [-1,1])for(let j=0;j<3;j++){let x=side*2.45,z=-.6-j*1.75;cyl(.32,.43,.27,'#c7a86c',x,1.43,z,temple);cyl(.27,.34,3.3,'#fff0cc',x,3.2,z,temple,12);cyl(.45,.32,.28,'#dfba6b',x,4.85,z,temple)}
 box(6.65,.45,5.75,'#dfbc6f',0,5.10,-2.35,temple);let roof=add(new T.CylinderGeometry(0,4.55,1.85,4),material('#e9b64b',.18),0,6.17,-2.35,temple);roof.rotation.y=Math.PI/4;roof.scale.z=.82;box(4.2,3.2,.35,'#ded1ae',0,3.0,-4.95,temple);
 let crown=add(new T.OctahedronGeometry(.74),material('#ffdf73',.7),0,7.65,-2.35,temple);crown.scale.y=1.5;let halo=ring(1.5,.075,'#fff0a0',0,7.65,-2.35,temple,.9);
 // High clouds, offshore rock islands and flying seabirds.
 let clouds=[];for(let i=0;i<12;i++){let a=i*2.399963,r=72+random()*25,g=new T.Group();g.position.set(Math.cos(a)*r,18+random()*39,Math.sin(a)*r);scene.add(g);for(let j=0;j<5;j++)ball((j-2)*2.5,Math.sin(j)*.8,Math.cos(j)*.6,3.2,1.1+random(),2.1,'#f1f8ed',g);clouds.push(g)}
 for(let i=0;i<7;i++){let a=i*2.4+.3,r=85+random()*26,x=Math.cos(a)*r,z=Math.sin(a)*r;rock(x,-.2,z,7,3.3,5,'#c2af89');rock(x,1.5,z,4.7,3.1,4,'#69a879')}
 let birds=[];for(let i=0;i<6;i++){let g=new T.Group();scene.add(g);for(let s of [-1,1]){let wing=box(.95,.055,.23,'#fff7dd',s*.47,0,0,g);wing.rotation.y=s*.25}birds.push(g)}
 // Batch static geometry by material and shape; no per-frame network writes.
 let groups=new Map(),keep=new Set([sea,...surf,...falls,...foam,...lava,...smoke,...clouds,...birds,volcano,temple]);
 for(let o of [...scene.children]){if(!o.isMesh||o.isInstancedMesh||keep.has(o)||o.material.isShaderMaterial||o.material.transparent)continue;let key=o.material.uuid+'|'+o.geometry.type+'|'+JSON.stringify(o.geometry.parameters);let a=groups.get(key)||[];a.push(o);groups.set(key,a)}
 // Flatten static trees to instance their matching primitive parts, leaving dynamic landmarks alone.
 for(let g of [...scene.children]){if(!g.isGroup||keep.has(g)||g===dock)continue;g.updateMatrixWorld(true);g.traverse(o=>{if(!o.isMesh)return;let key=o.material.uuid+'|'+o.geometry.type+'|'+JSON.stringify(o.geometry.parameters);let a=groups.get(key)||[];a.push(o);groups.set(key,a)})}
 for(let a of groups.values()){if(a.length<3)continue;let first=a[0],inst=new T.InstancedMesh(first.geometry,first.material,a.length);a.forEach((o,i)=>{o.updateWorldMatrix(true,false);inst.setMatrixAt(i,o.matrixWorld);o.removeFromParent();if(o!==first)o.geometry.dispose()});inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst)}
 return {end,update(ts,hot,celebrate){let t=ts*.001;seaMat.uniforms.time.value=t;surf.forEach((o,i)=>{o.material.opacity=.16+.12*Math.sin(t*.8+i);o.scale.setScalar(1+.012*Math.sin(t*.6+i));o.scale.y*=.88});foam.forEach((o,i)=>{o.scale.y=.33+.13*Math.sin(t*3+i);o.position.y+=Math.sin(t*2+i)*.006});lavaMat.emissiveIntensity=(hot?2.65:1.15)+Math.sin(t*3)*.25;smoke.forEach((o,i)=>{let f=(t*(hot?.28:.12)+i/12)%1;o.position.set(vx+Math.sin(i+t*.5)*f*3,vy+8+f*10,vz+Math.cos(i)*f*2);o.scale.setScalar(.6+f*(hot?2.4:1.4))});clouds.forEach((g,i)=>g.position.x+=Math.sin(i+t*.11)*.016);birds.forEach((g,i)=>{let a=t*.22+i*1.07;g.position.set(Math.cos(a)*(67+i%2*8),13+i*3+Math.sin(t+i),Math.sin(a)*(67+i%2*8));g.rotation.y=-a;g.children.forEach((o,j)=>o.rotation.z=Math.sin(t*5+i)*(j?1:-1)*.45)});crown.rotation.y=t*.7;halo.rotation.z=t*.4;halo.material.emissiveIntensity=celebrate?2.5:.9+.2*Math.sin(t*2)}};
}
