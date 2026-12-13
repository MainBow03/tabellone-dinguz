/* L'Isola dei Dadi — UFO and psychic tiles: 3D set pieces, pawn choreography and the dice overlay.
   Everything here is presentation only; the outcome is already decided by island-mode.js. */
import {ALIEN_SWAP_AT} from "./island-event-fx.js";
export const UFO_ROLL=[700,2600],PSY_ROLL=[350,2000];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)},bump=(t,a,b)=>t<a||t>b?0:Math.sin((t-a)/(b-a)*Math.PI);

/** Where a pawn should be drawn during an alien event: {f, hover} or null to use the normal rules. */
export function alienPawnState(last,age,timing,id){
 if(!last||age<0||age>timing.total)return null;
 if(last.fx==='psychic'&&last.faces?.length){
  let swap=timing.lead+ALIEN_SWAP_AT,hover=bump(age,timing.lead-250,swap+900)*2.6;
  if(id===last.id)return {f:age<swap?last.from:last.to,hover};
  if(id===last.other)return {f:age<swap?last.to:last.from,hover};
 }
 if(last.fx==='ufo'&&id===last.id&&last.faces?.length){
  let hover=ease((age-timing.lead+500)/600)*2.2*(1-ease((age-timing.lead-timing.move)/500));return {f:null,hover};
 }
 return null;
}

function beamMaterial(T,color){
 return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{time:{value:0},color:{value:new T.Color(color)},power:{value:1}},
  vertexShader:'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 w=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-w.xyz);gl_Position=projectionMatrix*w;}',
  fragmentShader:'uniform float time;uniform vec3 color;uniform float power;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float rim=pow(clamp(1.-abs(dot(vN,vV)),0.,1.),1.6);float bands=.55+.45*sin(vUv.y*34.+time*9.);float fade=smoothstep(0.,.25,vUv.y)*smoothstep(1.,.82,vUv.y);float a=(.16+rim*.7)*bands*fade*power;gl_FragColor=vec4(color*(1.6+rim*2.4),a);}'});
}

export function createAliens(T,scene,point,ground,{ufoTile=69,psychicTile=53,mobile=false}={}){
 const root=new T.Group();scene.add(root);
 const std=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.38,metalness:.35,...o});
 const glow=(r,g,b)=>{let m=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});m.color.setRGB(r,g,b);return m};
 const mesh=(geo,m,p,x=0,y=0,z=0)=>{let o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o};
 const side=(i,d)=>{let a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,p=point(i);return {x:p.x-dz/l*d,y:p.y,z:p.z+dx/l*d}};

 // ---- Flying saucer -------------------------------------------------------------------------
 const ufo=new T.Group();root.add(ufo);const hull=new T.Group();ufo.add(hull);
 let body=mesh(new T.SphereGeometry(3.1,40,18),std('#c3ccd8',{metalness:.55,roughness:.22}),hull);body.scale.set(1,.26,1);body.castShadow=true;
 let belly=mesh(new T.CylinderGeometry(1.25,2.3,.7,32),std('#59647a',{metalness:.6}),hull,0,-.55,0);belly.castShadow=true;
 let rimMat=std('#3e485c',{emissive:'#3dff7a',emissiveIntensity:.6});let rim=mesh(new T.TorusGeometry(3.05,.16,10,64),rimMat,hull);rim.rotation.x=Math.PI/2;
 let dome=mesh(new T.SphereGeometry(1.55,32,16,0,Math.PI*2,0,Math.PI/2),new T.MeshStandardMaterial({color:'#aef8ff',transparent:true,opacity:.42,roughness:.05,metalness:.1,emissive:'#3fd8ff',emissiveIntensity:.35,depthWrite:false}),hull,0,.55,0);
 let alien=new T.Group();hull.add(alien);alien.position.y=.62;
 mesh(new T.SphereGeometry(.62,20,14),std('#7cf06a',{metalness:0,roughness:.55,emissive:'#2f9a2a',emissiveIntensity:.25}),alien,0,.55,0).scale.set(1,1.18,.95);
 for(let s of [-1,1]){let e=mesh(new T.SphereGeometry(.2,12,8),new T.MeshStandardMaterial({color:'#0d1116',roughness:.1}),alien,s*.27,.68,.48);e.scale.set(1.2,.75,.5);e.rotation.z=s*.45;mesh(new T.CylinderGeometry(.03,.03,.5,6),std('#7cf06a',{metalness:0}),alien,s*.25,1.3,0).rotation.z=-s*.35;mesh(new T.SphereGeometry(.09,8,6),glow(4,1.4,4.5),alien,s*.34,1.55,0)}
 const lights=[];for(let k=0;k<14;k++){let a=k/14*Math.PI*2,m=glow(1,4,1.6),o=mesh(new T.SphereGeometry(.17,10,8),m,hull,Math.cos(a)*3.08,.02,Math.sin(a)*3.08);lights.push({o,m,k})}
 const beam=mesh(new T.CylinderGeometry(.9,3.2,1,32,1,true),beamMaterial(T,'#61ff7c'),ufo);beam.geometry.translate(0,-.5,0);
 const spot=mesh(new T.CircleGeometry(3.4,40),glow(.6,2.6,.9),root);spot.rotation.x=-Math.PI/2;spot.material.opacity=.0;spot.material.transparent=true;
 const motes=Array.from({length:mobile?10:20},()=>mesh(new T.OctahedronGeometry(.16),glow(1.4,5,1.8),root));
 const lamp=new T.PointLight('#7dff95',0,26,1.6);ufo.add(lamp);lamp.position.y=-1.2;
 const home=side(ufoTile,-9);home.y+=13;ufo.position.set(home.x,home.y,home.z);
 // A small landing pad marks the UFO tile even when the saucer is away.
 {let p=side(ufoTile,-9),g=new T.Group();g.position.set(p.x,ground(p.x,p.z),p.z);root.add(g);mesh(new T.CylinderGeometry(2.8,3.1,.35,32),std('#58606e',{metalness:.5}),g,0,.15,0).receiveShadow=true;let ring=mesh(new T.TorusGeometry(2.4,.09,8,48),glow(.8,3.4,1.2),g,0,.36,0);ring.rotation.x=Math.PI/2;for(let k=0;k<4;k++){let a=k*Math.PI/2+.4;let leg=mesh(new T.CylinderGeometry(.1,.14,1.7,6),std('#9aa5b5'),g,Math.cos(a)*2.6,.9,Math.sin(a)*2.6);leg.castShadow=true;mesh(new T.SphereGeometry(.17,8,6),glow(4,1,.6),g,Math.cos(a)*2.6,1.8,Math.sin(a)*2.6)}}

 // ---- Psychic shrine -----------------------------------------------------------------------
 const shrine=new T.Group();root.add(shrine);{let p=side(psychicTile,8);shrine.position.set(p.x,ground(p.x,p.z),p.z)}
 mesh(new T.CylinderGeometry(2.2,2.6,.6,8),std('#4a3560',{metalness:.1,roughness:.7}),shrine,0,.3,0).receiveShadow=true;
 let col=mesh(new T.CylinderGeometry(.55,.9,3.1,8),std('#6c4f8c',{metalness:.15,roughness:.6}),shrine,0,2.1,0);col.castShadow=true;
 mesh(new T.CylinderGeometry(1.05,.6,.45,8),std('#c8a6f2',{metalness:.5}),shrine,0,3.8,0);
 const orbMat=new T.MeshStandardMaterial({color:'#ffb4f2',emissive:'#ff4fd8',emissiveIntensity:1.6,roughness:.08,transparent:true,opacity:.85});
 const orb=mesh(new T.SphereGeometry(1.05,32,20),orbMat,shrine,0,5.05,0);
 const orbCore=mesh(new T.IcosahedronGeometry(.45,1),glow(5,1.6,4.6),shrine,0,5.05,0);
 const orbRings=[0,1,2].map(k=>{let o=mesh(new T.TorusGeometry(1.55+k*.35,.045,6,56),glow(2.4,.9,3.2),shrine,0,5.05,0);o.rotation.set(Math.PI/2+k*.6,k*1.1,0);return o});
 for(let k=0;k<6;k++){let a=k/6*Math.PI*2;let c=mesh(new T.OctahedronGeometry(.32),std('#e6b8ff',{emissive:'#b35cff',emissiveIntensity:1.1}),shrine,Math.cos(a)*2,.95,Math.sin(a)*2);c.scale.y=1.8}
 const psyLight=new T.PointLight('#ff7ae0',1.4,18,1.8);shrine.add(psyLight);psyLight.position.y=5;

 // Swap choreography: two vortex columns and an arcing ribbon between the explorers.
 const vortexMat=beamMaterial(T,'#ff6fe0');const vortex=[0,1].map(()=>{let g=new T.Group();root.add(g);g.visible=false;let col=mesh(new T.CylinderGeometry(1.4,2.2,9,32,1,true),vortexMat,g,0,4.5,0);let rings=[0,1,2,3].map(k=>{let r=mesh(new T.TorusGeometry(1.6,.08,6,48),glow(3.4,1,3.6),g);r.rotation.x=Math.PI/2;return r});let flash=mesh(new T.SphereGeometry(1,24,16),glow(3,1.5,3.6),g,0,1.3,0);flash.material.transparent=true;return {g,col,rings,flash}});
 const arcMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{time:{value:0},power:{value:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform float time;uniform float power;varying vec2 vUv;void main(){float p=fract(vUv.x*3.-time*1.6),q=fract(-vUv.x*3.-time*1.6);float pulse=pow(1.-abs(p-.5)*2.,6.)+pow(1.-abs(q-.5)*2.,6.);float edge=smoothstep(0.,.5,vUv.y)*smoothstep(1.,.5,vUv.y);vec3 c=mix(vec3(2.6,.7,3.2),vec3(.8,2.6,3.4),vUv.x);gl_FragColor=vec4(c*(1.+pulse*2.),(.25+pulse)*edge*power);}'});
 let arc=null,arcSerial=-1;const sparks=Array.from({length:mobile?8:16},()=>mesh(new T.OctahedronGeometry(.22),glow(4,1.5,4.4),root));

 const tmp=new T.Vector3(),tmp2=new T.Vector3();
 function pawnPos(pawns,id,fallback){let p=pawns?.[id]?.position;return p?tmp2.copy(p):tmp2.set(fallback.x,fallback.y,fallback.z)}
 function aim(target,y,t){// fly the saucer toward a point, hovering y units above it
  ufo.position.lerp(tmp.set(target.x,target.y+y,target.z),t)}
 function hideSwap(){vortex.forEach(v=>v.g.visible=false);if(arc)arc.visible=false;sparks.forEach(s=>s.visible=false)}

 function tick(ts,last,age,timing,pawns,stage,dt=33){
  const t=ts*.001,k=1-Math.exp(-dt/260);
  // Idle life: saucer bobs and spins, shrine orb breathes.
  hull.rotation.y=t*.9;alien.rotation.y=-t*.9+Math.sin(t*.7)*.6;hull.position.y=Math.sin(t*1.7)*.35;hull.rotation.z=Math.sin(t*1.1)*.05;
  lights.forEach(({m,k:i})=>{let on=.5+.5*Math.sin(t*6-i*.9);m.color.setRGB(.6+on*1.6,1.8+on*3.4,.8+on*1.4)});
  orb.scale.setScalar(1+Math.sin(t*2.2)*.04);orbCore.rotation.set(t*.8,t*1.3,0);orbRings.forEach((o,i)=>{o.rotation.z=t*(.5+i*.3)*(i%2?-1:1);o.rotation.x=Math.PI/2+i*.6+Math.sin(t*.7+i)*.2});
  beam.material.uniforms.time.value=t;vortexMat.uniforms.time.value=t;arcMat.uniforms.time.value=t;
  const live=stage==='move'&&last&&age>=0&&age<=timing.total;
  let beamOn=0,beamTarget=null,ufoBusy=false;
  if(live&&last.fx==='ufo'){
   ufoBusy=true;const lander=pawnPos(pawns,last.by,point(ufoTile)).clone();const none=!last.faces?.length;
   if(none){if(age<timing.lead){aim(lander,7.5,k);beamOn=ease((age-500)/400);beamTarget=lander}else aim(home,0,k*.6)}
   else if(age<UFO_ROLL[1]+300){aim(lander,7.5,k);beamOn=ease((age-600)/400)*(age<UFO_ROLL[1]?1:.4);beamTarget=lander}
   else if(age<timing.lead){let from=point(last.from),f=ease((age-UFO_ROLL[1]-300)/(timing.lead-UFO_ROLL[1]-300));tmp.set(lander.x+(from.x-lander.x)*f,lander.y+(from.y-lander.y)*f+7.5+Math.sin(f*Math.PI)*9,lander.z+(from.z-lander.z)*f);ufo.position.lerp(tmp,1-Math.exp(-dt/60));beamOn=ease((age-timing.lead+350)/300);beamTarget=pawnPos(pawns,last.id,from).clone()}
   else if(age<timing.lead+timing.move+500){let p=pawnPos(pawns,last.id,point(last.from)).clone();aim(p,8.5,1-Math.exp(-dt/70));beamOn=1;beamTarget=p}
   else aim(home,0,k*.55);
   ufo.rotation.z=clamp((tmp.x-ufo.position.x)*.02,-.25,.25);
  }
  if(!ufoBusy){aim(home,0,k*.4);ufo.rotation.z*=.9}
  if(beamTarget){let gy=beamTarget.y,len=Math.max(1,ufo.position.y+hull.position.y-.6-gy);beam.scale.set(1,len,1);beam.position.y=hull.position.y-.6;spot.position.set(beamTarget.x,gy+.08,beamTarget.z)}
  beam.visible=beamOn>.01;beam.material.uniforms.power.value=beamOn;spot.visible=beamOn>.01;spot.material.opacity=beamOn*.55;lamp.intensity=beamOn*60;rimMat.emissiveIntensity=.6+beamOn*2.4;
  motes.forEach((o,i)=>{o.visible=beamOn>.05&&!!beamTarget;if(!o.visible)return;let f=(t*.55+i/motes.length)%1,a=i*2.399+t*2.2,r=(1-f)*1.9+.3;o.position.set(beamTarget.x+Math.cos(a)*r,beamTarget.y+.2+f*(ufo.position.y-beamTarget.y-.8),beamTarget.z+Math.sin(a)*r);o.scale.setScalar(.6+(1-f))});

  // Psychic: the orb flares while the face die rolls, then two vortices trade places.
  let psy=live&&last.fx==='psychic';orbMat.emissiveIntensity=psy?2.6+Math.sin(t*14)*1.2:1.6;psyLight.intensity=psy?6:1.4;orbRings.forEach(o=>o.scale.setScalar(psy?1.25+Math.sin(t*9)*.08:1));
  if(!psy||!last.faces?.length){hideSwap();return}
  const swap=timing.lead+ALIEN_SWAP_AT,a=point(last.from),b=point(last.to),power=ease((age-timing.lead+300)/400)*(1-ease((age-swap-1400)/700));
  vortex.forEach((v,i)=>{let p=i?b:a;v.g.position.set(p.x,p.y,p.z);v.g.visible=power>.01;v.col.scale.set(1+.15*Math.sin(t*8+i),1,1+.15*Math.sin(t*8+i));v.col.rotation.y=t*(i?3:-3);v.rings.forEach((r,j)=>{let f=(t*.9+j/4)%1;r.position.y=f*8;r.scale.setScalar((1-f*.55)*(.8+power*.4));r.material.color.setRGB(3.4*(1-f)+.3,1*(1-f)+.2,3.6*(1-f)+.3)});let fl=bump(age,swap-250,swap+550);v.flash.visible=fl>.01;v.flash.scale.setScalar(.5+fl*3.2);v.flash.material.opacity=fl})
  vortexMat.uniforms.power.value=power;
  if(arcSerial!==last.serial){arcSerial=last.serial;if(arc){root.remove(arc);arc.geometry.dispose()}let mid=new T.Vector3((a.x+b.x)/2,Math.max(a.y,b.y)+8+Math.hypot(a.x-b.x,a.z-b.z)*.18,(a.z+b.z)/2);let curve=new T.QuadraticBezierCurve3(new T.Vector3(a.x,a.y+1.4,a.z),mid,new T.Vector3(b.x,b.y+1.4,b.z));arc=new T.Mesh(new T.TubeGeometry(curve,64,.32,8,false),arcMat);arc.userData.curve=curve;root.add(arc)}
  arc.visible=power>.01;arcMat.uniforms.power.value=power;
  sparks.forEach((s,i)=>{s.visible=arc.visible;if(!s.visible)return;let f=(t*.7+i/sparks.length)%1;arc.userData.curve.getPoint(i%2?f:1-f,s.position);s.rotation.set(t*3+i,t*2,0);s.scale.setScalar(.6+Math.sin(f*Math.PI))});
 }
 return {tick,root,ufo,shrine};
}

/* ---- Dice overlay (DOM): one die with the other players' faces, one with −2…−6 ------------------- */
export const ALIEN_CSS=`
.di-alien{position:absolute;z-index:8;left:50%;top:46%;transform:translate(-50%,-50%);width:min(92%,520px);padding:16px 18px 18px;border-radius:24px;text-align:center;pointer-events:none;color:#fff;background:radial-gradient(ellipse at 50% 0,#2fff7a33,transparent 70%),linear-gradient(160deg,#0e2a2fee,#101a33f2);border:2px solid #7dff9a;box-shadow:0 0 0 4px #7dff9a22,0 18px 50px #000a,0 0 60px #4dff7a55;animation:diAlienIn .45s cubic-bezier(.2,.9,.25,1.25) both}
.di-alien.hidden{display:none}.di-alien[data-kind="psychic"]{border-color:#ff8be6;background:radial-gradient(ellipse at 50% 0,#ff6fe044,transparent 70%),linear-gradient(160deg,#2c1240ee,#151433f2);box-shadow:0 0 0 4px #ff8be622,0 18px 50px #000a,0 0 60px #ff6fe055}
.di-alien small{display:block;font-weight:900;letter-spacing:.2em;font-size:.68rem;color:#b9ffc9}.di-alien[data-kind="psychic"] small{color:#ffc9f3}
.di-alien h3{margin:4px 0 2px;font-size:clamp(1.15rem,3.6vw,1.7rem);color:#eaffef;text-shadow:0 0 18px #6dff8a}.di-alien[data-kind="psychic"] h3{color:#ffe9fb;text-shadow:0 0 18px #ff7ae0}
.di-alien p{margin:2px 0 10px;color:#cfe7e4;font-size:.9rem}
.di-alien-dice{display:flex;justify-content:center;align-items:center;gap:clamp(12px,4vw,28px)}
.di-adie{position:relative;width:clamp(92px,22vw,122px);height:clamp(92px,22vw,122px);border-radius:22px;background:linear-gradient(145deg,#ffffff,#d8e3ea);box-shadow:inset 0 -6px 0 #9fb0bf,inset 0 3px 0 #fff,0 8px 22px #0008;display:grid;place-items:center;color:#18263a;overflow:hidden}
.di-adie.num{background:linear-gradient(145deg,#2a1a3a,#120c1e);color:#ff8a9c;box-shadow:inset 0 -6px 0 #000,inset 0 2px 0 #ffffff33,0 8px 22px #0008,0 0 20px #ff4f6a55}
.di-alien.rolling .di-adie{animation:diAlienRoll .32s ease-in-out infinite alternate}.di-alien.rolling .di-adie.num{animation-delay:-.16s}
.di-adie>i{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;opacity:0}.di-adie>i.on{opacity:1}
.di-adie>i img{width:82%;height:82%;object-fit:contain;filter:drop-shadow(0 2px 0 #fff) drop-shadow(0 3px 4px #0005)}.di-adie>i .avatar,.di-adie>i>span{transform:scale(1.55)}
.di-adie.num>i{font-size:clamp(2.4rem,8vw,3.4rem);font-weight:950;text-shadow:0 0 16px #ff4f6a}
.di-adie>b{position:absolute;bottom:5px;left:0;right:0;font-size:.62rem;font-weight:900;letter-spacing:.05em;color:#4a5c70;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}.di-adie.num>b{color:#c993a8}
.di-alien.done .di-adie{animation:diAlienLand .5s cubic-bezier(.2,.9,.25,1.4) both;box-shadow:inset 0 -6px 0 #9fb0bf,0 0 0 4px #7dff9a,0 0 34px #7dff9a}.di-alien[data-kind="psychic"].done .di-adie{box-shadow:inset 0 -6px 0 #9fb0bf,0 0 0 4px #ff8be6,0 0 34px #ff8be6}.di-alien.done .di-adie.num{box-shadow:inset 0 -6px 0 #000,0 0 0 4px #ff6f86,0 0 34px #ff6f86}
.di-alien-result{margin-top:12px;font-weight:900;font-size:clamp(1rem,3vw,1.3rem);color:#fff6c9;min-height:1.4em;text-shadow:0 2px 10px #000}
@keyframes diAlienIn{from{opacity:0;transform:translate(-50%,-50%) scale(.7)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes diAlienRoll{from{transform:rotate(-14deg) translateY(-6px) scale(.96)}to{transform:rotate(12deg) translateY(5px) scale(1.04)}}
@keyframes diAlienLand{0%{transform:scale(1.25) rotate(-6deg)}100%{transform:scale(1) rotate(0)}}
@media (max-width:760px) and (orientation:portrait){.di-alien{top:40%;padding:12px 12px 14px}}
@media (orientation:landscape) and (max-height:520px){.di-alien{top:46%;left:37%;width:min(54%,420px);padding:8px 12px 10px}.di-alien h3{font-size:1.05rem}.di-alien p{display:none}.di-adie{width:78px;height:78px}.di-alien-result{margin-top:6px}}
@media(prefers-reduced-motion:reduce){.di-alien.rolling .di-adie,.di-alien,.di-alien.done .di-adie{animation:none}}
`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function alienReveal(last){return last?.fx==='ufo'?UFO_ROLL[1]:last?.fx==='psychic'?PSY_ROLL[1]:0}
/** Updates the overlay; returns true while it is on screen. */
export function alienOverlay(world,r,last,age,timing,ctx){
 let el=world.querySelector('.di-alien');if(!el){el=document.createElement('div');el.className='di-alien hidden';el.setAttribute('aria-live','polite');world.append(el)}
 const kind=last?.fx,ufo=kind==='ufo',on=(ufo||kind==='psychic')&&age>=0&&age<(ufo?timing.lead-700:timing.lead+200);
 if(!on){el.classList.add('hidden');el.dataset.serial='';return false}
 const roll=ufo?UFO_ROLL:PSY_ROLL,faces=last.faces||[],lander=ufo?last.by:last.id,name=id=>esc(r.players[id]?.name);
 if(el.dataset.serial!==String(last.serial)){
  el.dataset.serial=String(last.serial);el.dataset.kind=kind;el.dataset.idx='';
  let head=ufo?'<small>🛸 ATTACCO ALIENO</small><h3>Gli UFO sono atterrati!</h3><p>'+name(lander)+' lancia i dadi alieni: chi uscirà verrà trascinato indietro.</p>':'<small>🔮 LO PSICHICO</small><h3>Lo psichico legge la mente</h3><p>'+name(lander)+' lancia il dado dei volti: scambierà il posto con chi esce.</p>';
  let faceDie=faces.length?'<div class="di-adie face">'+faces.map(id=>'<i>'+ctx.avatar(r.players[id])+'</i>').join('')+'<b></b></div>':'<div class="di-adie face"><i class="on" style="font-size:2.6rem">∅</i><b>Nessuno</b></div>';
  let numDie=ufo?'<div class="di-adie num">'+[2,3,4,5,6].map(n=>'<i>−'+n+'</i>').join('')+'<b>CASELLE</b></div>':'';
  el.innerHTML=head+'<div class="di-alien-dice">'+faceDie+numDie+'</div><div class="di-alien-result"></div>';
  el.classList.remove('hidden','done');
 }
 const rolling=age>=roll[0]&&age<roll[1],done=age>=roll[1];
 // Faces change quickly, then slow down before settling.
 let u=clamp((age-roll[0])/(roll[1]-roll[0]),0,1),step=Math.floor(Math.pow(u,.55)*22),fi=done?last.face:(step+(last.serial%7))%Math.max(1,faces.length),ni=done?(last.amount-2):(step*3+1)%5;
 let key=fi+'|'+ni+'|'+done;el.classList.toggle('rolling',rolling);
 if(el.dataset.idx!==key){el.dataset.idx=key;let fd=el.querySelectorAll('.di-adie.face>i');if(faces.length){fd.forEach((x,j)=>x.classList.toggle('on',j===fi));el.querySelector('.di-adie.face>b').textContent=r.players[faces[fi]]?.name||''}
  el.querySelectorAll('.di-adie.num>i').forEach((x,j)=>x.classList.toggle('on',j===ni));
  el.classList.toggle('done',done);
  el.querySelector('.di-alien-result').textContent=!done?'🎲 …':!faces.length?(ufo?'Nessun bersaglio: gli alieni ripartono.':'Nessuno con cui scambiarsi.'):ufo?'🛸 '+r.players[last.id].name+' torna indietro di '+last.amount+' caselle!':'⇄ '+r.players[last.id].name+' e '+r.players[last.other].name+' si scambiano di posto!'}
 return true;
}
