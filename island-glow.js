// Star Party — L'Isola dei Dadi: visual polish layer.
// Sky, light, soft shadows, air particles, tile halos and pawn effects.
// Purely cosmetic: nothing in here reads or changes the game rules.

const ISLAND_SKY={top:'#2a78cf',mid:'#79c6f0',horizon:'#d4f1ef',sun:'#ffe2a8'};
export const ISLAND_FOG='#c4e9ee';

function radialTexture(T,stops,size=128){
 const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),r=size/2,grad=g.createRadialGradient(r,r,0,r,r,r);
 for(const [o,col] of stops)grad.addColorStop(o,col);g.fillStyle=grad;g.fillRect(0,0,size,size);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function cloudTexture(T){
 const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');let s=7;const rnd=()=>((s=(s*16807)%2147483647)/2147483647);
 for(let i=0;i<22;i++){const x=40+rnd()*176,y=58+rnd()*26-Math.sin((x-40)/176*Math.PI)*22,r=18+rnd()*30,gr=g.createRadialGradient(x,y-r*.25,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.55,'rgba(246,251,255,.75)');gr.addColorStop(1,'rgba(220,236,248,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}

/** Keep the segment focus→camera above the terrain so the camera never looks through a hillside. */
export function liftCameraView(desired,focus,ground,margin=1.5){
 for(let pass=0;pass<2;pass++)for(let k=1;k<=7;k++){const f=k/8,x=focus.x+(desired.x-focus.x)*f,z=focus.z+(desired.z-focus.z)*f,y=focus.y+(desired.y-focus.y)*f,g=ground(x,z)+margin*(.4+f);if(g>y)desired.y+=(g-y)/f}
 return desired;
}

export function enhanceIsland(T,o){
 const {scene,renderer,camera,sun,mobile,point,ground,tiles,tileColor,pawns,color}=o,SKY=o.sky||ISLAND_SKY,FOG=o.fog||ISLAND_FOG;
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 // Filmic colour response: richer contrast without washing out the saturated palette.
 renderer.toneMapping=T.NeutralToneMapping??T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;

 // ——— Sky dome ———
 const sunDir=sun.position.clone().normalize();
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false,
  uniforms:{top:{value:new T.Color(SKY.top)},mid:{value:new T.Color(SKY.mid)},horizon:{value:new T.Color(SKY.horizon)},sunCol:{value:new T.Color(SKY.sun)},sunDir:{value:sunDir},heat:{value:0}},
  vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 top,mid,horizon,sunCol,sunDir;uniform float heat;varying vec3 vDir;void main(){vec3 d=normalize(vDir);float h=d.y;vec3 c=mix(horizon,mid,smoothstep(-.03,.22,h));c=mix(c,top,smoothstep(.2,.85,h));c=mix(c,horizon*.93,smoothstep(0.,-.25,h));float s=max(dot(d,sunDir),0.);float az=max(dot(normalize(d.xz+1e-4),normalize(sunDir.xz)),0.);c+=sunCol*(pow(az,6.)*(1.-smoothstep(0.,.3,abs(h)))*.22+pow(s,10.)*.28+pow(s,90.)*.55+smoothstep(.9986,.9993,s)*1.4);c=mix(c,c*vec3(1.18,.8,.66),heat*(1.-smoothstep(-.05,.45,h))*.55);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'});
 const sky=new T.Mesh(new T.SphereGeometry(1200,32,16),skyMat);sky.renderOrder=-1000;sky.frustumCulled=false;scene.add(sky);
 scene.background=null;if(scene.fog)scene.fog.color.set(FOG);renderer.setClearColor(FOG);

 // ——— Light: warmer sun, cool fill, soft shadows ———
 sun.color.set('#ffe6bd');sun.intensity=4.4;
 scene.traverse(l=>{if(l.isHemisphereLight){l.intensity=1.05;l.color.set('#dff1ff');l.groundColor.set('#6f7f63')}});
 const fill=new T.DirectionalLight('#a8cfff',.45);fill.position.set(120,60,-140);scene.add(fill);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 sun.castShadow=true;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);
 const sc=sun.shadow.camera;sc.left=-200;sc.right=200;sc.top=200;sc.bottom=-200;sc.near=10;sc.far=700;sc.updateProjectionMatrix();
 sun.position.multiplyScalar(2.2);sun.target.position.set(0,0,0);scene.add(sun.target);
 sun.shadow.bias=-.00018;sun.shadow.normalBias=.18;sun.shadow.radius=mobile?2:4;
 const isSolid=m=>m&&!m.transparent&&!m.isShaderMaterial&&!m.isMeshBasicMaterial&&!m.isSpriteMaterial&&!m.isPointsMaterial;
 const box=new T.Box3(),size=new T.Vector3();
 scene.traverse(m=>{if(!(m.isMesh||m.isInstancedMesh)||m===sky)return;const mats=Array.isArray(m.material)?m.material:[m.material];if(!mats.every(isSolid))return;m.receiveShadow=true;
  if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();const r=m.geometry.boundingSphere?.radius||0,sx=Math.max(m.scale.x,m.scale.y,m.scale.z);
  // Terrain, ribbons and huge rocks receive only: casting from them causes acne and costs a lot.
  m.castShadow=m.isInstancedMesh||r*sx<40});
 for(const t of tiles)t.castShadow=false;
 let shadowAt=0;const shadowEvery=mobile?700:240;

 // ——— Drifting sky clouds around the horizon ———
 const cloudTex=cloudTexture(T),clouds=[];
 for(let i=0,n=o.clouds===false?0:mobile?8:14;i<n;i++){const m=new T.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,opacity:.82+((i*37)%10)/60,fog:false}),sp=new T.Sprite(m),a=i/n*Math.PI*2+(i%3)*.4,rr=560+(i*131)%320;sp.position.set(Math.cos(a)*rr,95+(i*53)%120,Math.sin(a)*rr);const w=220+(i*71)%160;sp.scale.set(w,w*.45,1);sp.userData={a,rr,speed:.0035+(i%4)*.0012};scene.add(sp);clouds.push(sp)}

 // ——— Floating light motes over the whole island ———
 const N=mobile?150:420,pos=new Float32Array(N*3),seed=new Float32Array(N),col=new Float32Array(N*3);let s=12345;const rnd=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const palette=['#fff1a8','#a9fff1','#ffd0f2','#ffffff'].map(c=>new T.Color(c));
 for(let i=0;i<N;i++){const p=point(rnd()*120),a=rnd()*Math.PI*2,d=4+rnd()*26,x=p.x+Math.cos(a)*d,z=p.z+Math.sin(a)*d;pos.set([x,Math.max(ground(x,z),p.y)+1.5+rnd()*12,z],i*3);seed[i]=rnd();const c=palette[i%4];col.set([c.r,c.g,c.b],i*3)}
 const motesGeo=new T.BufferGeometry();motesGeo.setAttribute('position',new T.BufferAttribute(pos,3));motesGeo.setAttribute('seed',new T.BufferAttribute(seed,1));motesGeo.setAttribute('tint',new T.BufferAttribute(col,3));
 const motesMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:{value:0},scale:{value:300}},
  vertexShader:'uniform float time,scale;attribute float seed;attribute vec3 tint;varying float vA;varying vec3 vC;void main(){vec3 p=position;p.y+=sin(time*.7+seed*30.)*1.1;p.x+=sin(time*.31+seed*17.)*1.6;p.z+=cos(time*.27+seed*11.)*1.6;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(scale*(.35+seed*.5)/-mv.z,1.,22.);vA=(.25+.75*pow(.5+.5*sin(time*(1.2+seed*2.)+seed*60.),3.))*(1.-smoothstep(120.,420.,-mv.z));vC=tint;}',
  fragmentShader:'varying float vA;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(vC*1.2,a*a*vA);}'});
 const motes=new T.Points(motesGeo,motesMat);motes.frustumCulled=false;scene.add(motes);

 // ——— Glowing halos under special tiles ———
 const haloTex=radialTexture(T,[[0,'rgba(255,255,255,0)'],[.52,'rgba(255,255,255,0)'],[.68,'rgba(255,255,255,.85)'],[.8,'rgba(255,255,255,.35)'],[1,'rgba(255,255,255,0)']]);
 const halos=[];const haloGeo=new T.PlaneGeometry(1,1);
 for(let i=0;i<tiles.length;i++){const m=new T.MeshBasicMaterial({map:haloTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:true,toneMapped:false}),h=new T.Mesh(haloGeo,m),p=point(i),r=(i===0||i===120?3.1:2.4)*3.1;h.rotation.x=-Math.PI/2;h.position.set(p.x,p.y-.08,p.z);h.scale.set(r,r,1);h.renderOrder=2;scene.add(h);halos.push({h,m,i,r})}
 const paintHalos=hot=>{for(const x of halos){const c=tileColor(x.i,hot);x.m.color.set(c||'#000');x.h.visible=!!c;x.base=c?1:0}};paintHalos(false);

 // ——— Pawn upgrade: glossy pedestal, coloured underglow, spotlight beam for the active player ———
 const glowTex=radialTexture(T,[[0,'rgba(255,255,255,.95)'],[.35,'rgba(255,255,255,.45)'],[1,'rgba(255,255,255,0)']]);
 const shadowTex=radialTexture(T,[[0,'rgba(0,0,0,.55)'],[.6,'rgba(0,0,0,.22)'],[1,'rgba(0,0,0,0)']]);
 const beamGeo=new T.CylinderGeometry(1.05,1.55,16,28,1,true);beamGeo.translate(0,8,0);
 const beamMat=c=>new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{c:{value:new T.Color(c)},time:{value:0},on:{value:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 c;uniform float time,on;varying vec2 vUv;void main(){float a=pow(1.-vUv.y,1.6)*(.55+.25*sin(vUv.x*31.4+time*2.)*sin(vUv.y*12.-time*3.));gl_FragColor=vec4(c*1.4+.15,a*.55*on);}'});
 const fancy={};
 for(const [id,g] of Object.entries(pawns)){const c=color(id),base=new T.Color(c);
  for(const m of g.children)if(m.isMesh&&m.geometry.type==='CylinderGeometry'){m.material=new T.MeshStandardMaterial({color:base,roughness:.22,metalness:.25,emissive:base,emissiveIntensity:.12});m.castShadow=true}
  const trim=new T.Mesh(new T.TorusGeometry(.86,.06,8,40),new T.MeshStandardMaterial({color:'#ffe29a',metalness:.85,roughness:.25,emissive:'#7a5410',emissiveIntensity:.25}));trim.rotation.x=-Math.PI/2;trim.position.y=.06;g.add(trim);
  const dome=new T.Mesh(new T.SphereGeometry(.5,24,12,0,Math.PI*2,0,Math.PI/2),new T.MeshStandardMaterial({color:base.clone().lerp(new T.Color('#ffffff'),.35),roughness:.12,metalness:.1,emissive:base,emissiveIntensity:.35}));dome.position.y=.3;dome.scale.y=.55;dome.castShadow=true;g.add(dome);
  const shade=new T.Mesh(haloGeo,new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.scale.set(2.8,2.8,1);shade.position.y=-.035;shade.renderOrder=3;g.add(shade);
  const glowMat=new T.MeshBasicMaterial({map:glowTex,color:base,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,opacity:.75}),glow=new T.Mesh(haloGeo,glowMat);glow.rotation.x=-Math.PI/2;glow.scale.set(3.6,3.6,1);glow.position.y=-.02;glow.renderOrder=4;g.add(glow);
  const bm=beamMat(c),beam=new T.Mesh(beamGeo,bm);beam.renderOrder=5;g.add(beam);
  const orbit=new T.Group();g.add(orbit);for(let k=0;k<3;k++){const sp=new T.Sprite(new T.SpriteMaterial({map:glowTex,color:k===1?'#ffffff':c,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));sp.scale.setScalar(.75);sp.userData.k=k;orbit.add(sp)}
  fancy[id]={glow,glowMat,bm,beam,orbit,on:0}}

 let heatNow=0,lastHot=null;
 return {
  update(ts,{active,hot=false,moving=false,stage='move'}){
   const t=ts*.001;
   sky.position.copy(camera.position);
   if(hot!==lastHot){lastHot=hot;paintHalos(hot)}
   heatNow+=((hot?1:0)-heatNow)*.03;skyMat.uniforms.heat.value=heatNow;
   if(!reduced)for(const c of clouds){c.userData.a+=c.userData.speed*.016;c.position.x=Math.cos(c.userData.a)*c.userData.rr;c.position.z=Math.sin(c.userData.a)*c.userData.rr}
   motesMat.uniforms.time.value=reduced?0:t;motesMat.uniforms.scale.value=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360))*.55;
   for(const x of halos){if(!x.h.visible)continue;const tile=tiles[x.i];x.h.scale.set(x.r*tile.scale.x,x.r*tile.scale.x,1);x.m.opacity=(.45+.3*Math.sin(t*2.2+x.i*.7))*(tile.scale.x<1?.4:1)}
   for(const [id,f] of Object.entries(fancy)){const want=stage==='move'&&id===active?1:0;f.on+=(want-f.on)*.08;const g=pawns[id];
    f.bm.uniforms.on.value=f.on;f.bm.uniforms.time.value=t;f.beam.visible=f.on>.02&&g.visible;
    f.glowMat.opacity=.45+.35*f.on+(.12*Math.sin(t*4))*f.on;const gs=3.4+f.on*(1.2+.35*Math.sin(t*3));f.glow.scale.set(gs,gs,1);
    f.orbit.visible=f.on>.05;f.orbit.children.forEach(sp=>{const a=t*(moving?3.2:1.6)+sp.userData.k*2.094;sp.position.set(Math.cos(a)*1.7,.8+.5*Math.sin(t*2+sp.userData.k),Math.sin(a)*1.7);sp.material.opacity=f.on*.9})}
   if(ts-shadowAt>shadowEvery||moving&&ts-shadowAt>(mobile?260:90)){shadowAt=ts;renderer.shadowMap.needsUpdate=true}
  }
 };
}

// ——— Interface polish (loaded after the base island styles, so these rules win) ———
export const GLOW_CSS=`
.dice-island{--gold:#ffd66b;--glass:linear-gradient(155deg,#1d4a5fe6,#10243dee 60%,#160f36f0);--edge:#9fe9e04d;position:relative}
.dice-island .di-top{align-items:center;padding:2px 0 12px;margin:0;gap:16px}
.dice-island .di-top .eyebrow{letter-spacing:.22em;color:#8ff3e3;text-shadow:0 0 12px #3fe4d080}
.dice-island .di-top h1{font-size:clamp(2.1rem,3.6vw,3.4rem);line-height:.95;margin:.12em 0 .08em;background:linear-gradient(100deg,#fff7d1 0%,#ffd66b 30%,#fff3c4 48%,#7ff0dc 70%,#fff7d1 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 4px 14px #00000070) drop-shadow(0 0 22px #ffd66b38);animation:diTitleShine 7s ease-in-out infinite}
@keyframes diTitleShine{0%,100%{background-position:0 0}50%{background-position:100% 0}}
.dice-island .di-top p{display:inline-flex;margin:0;padding:4px 12px;border-radius:999px;background:#0d2a3bb0;border:1px solid #8fe6dc33;color:#cbf2ee;font-size:.9rem;backdrop-filter:blur(6px)}
.dice-island .di-round{position:relative;padding:11px 20px 11px 46px;border-radius:999px;font-weight:900;letter-spacing:.08em;color:#3b2205;background:linear-gradient(160deg,#fff4b8,#ffc94d 55%,#f59b2f);border:2px solid #fff6cf;box-shadow:0 6px 0 #b4621d,0 10px 26px #ffb44a55,inset 0 2px 0 #ffffffb0;white-space:nowrap}
.dice-island .di-round::before{content:'🎲';position:absolute;left:14px;top:50%;transform:translateY(-50%) rotate(-12deg);font-size:1.25rem;animation:diDieWobble 3.2s ease-in-out infinite}
/* The finished badge already carries a trophy. */
.dice-island[data-stage="finished"] .di-round{padding-left:20px}.dice-island[data-stage="finished"] .di-round::before{display:none}
@keyframes diDieWobble{0%,100%{transform:translateY(-50%) rotate(-12deg)}50%{transform:translateY(-58%) rotate(14deg)}}
.dice-island .di-world{height:clamp(440px,calc(100svh - 250px),900px);min-height:440px;border-radius:28px;border:2px solid #b9f6ec88;box-shadow:0 0 0 6px #0b203560,0 26px 70px #020b23b3,0 0 60px #4fd8ff26;background:linear-gradient(#9fd8f2,#d4f1ef)}
.dice-island .di-world>canvas{display:block;width:100%!important;height:100%!important}
.dice-island .di-world::after{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;border-radius:inherit;background:radial-gradient(ellipse 120% 95% at 50% 45%,transparent 62%,#05152a55 100%);box-shadow:inset 0 0 0 1px #ffffff30,inset 0 1px 0 #ffffff70}
.dice-island .di-labels{position:absolute;inset:0;z-index:2;pointer-events:none}
.dice-island .di-zone{z-index:3;top:14px;left:14px;padding:8px 16px 8px 12px;border-radius:999px;border-width:1.5px;backdrop-filter:blur(10px) saturate(1.3);box-shadow:0 8px 22px #00000045,inset 0 1px 0 #ffffff40;letter-spacing:.01em;animation:diChipIn .5s cubic-bezier(.2,1.4,.4,1)}
@keyframes diChipIn{from{transform:translateY(-8px) scale(.94);opacity:0}}
.dice-island .di-hot{z-index:3;border-radius:999px;box-shadow:0 0 0 2px #ffb36b,0 0 26px #ff5a2a99;animation:diHotPulse 1.1s ease-in-out infinite alternate}
@keyframes diHotPulse{to{box-shadow:0 0 0 2px #ffd08b,0 0 44px #ff5a2acc}}
.dice-island .di-tools{z-index:4;bottom:14px;gap:4px;padding:5px;border-radius:18px;background:linear-gradient(180deg,#123a52c4,#0b1f37d9);border:1px solid #a6f1e64a;box-shadow:0 12px 30px #0007,inset 0 1px 0 #ffffff26;backdrop-filter:blur(12px) saturate(1.4)}
.dice-island .di-tools button{background:transparent;border:1px solid transparent;box-shadow:none;color:#e9fffb;border-radius:13px;padding:8px 12px;font-weight:800;font-size:.84rem;transition:background .18s,transform .18s,color .18s}
.dice-island .di-tools button:hover{background:#ffffff1c;transform:translateY(-1px)}
.dice-island .di-tools button:active{transform:translateY(1px) scale(.97)}
.dice-island .di-tools button[aria-pressed="true"]{background:linear-gradient(160deg,#fff2b0,#ffc84f);color:#3b2508;box-shadow:0 3px 0 #b5661f,0 0 16px #ffd66b66}
.dice-island .di-side{gap:14px}
.dice-island .di-panel{position:relative;overflow:hidden;border-radius:22px;padding:15px;background:var(--glass);border:1px solid var(--edge);box-shadow:0 18px 40px #02081a80,inset 0 1px 0 #ffffff22;backdrop-filter:blur(10px)}
.dice-island .di-panel::before{content:'';position:absolute;inset:0 0 auto 0;height:4px;background:linear-gradient(90deg,var(--ink,#7ff0dc),#ffd66b,var(--ink,#7ff0dc));opacity:.9}
.dice-island .di-panel .eyebrow{color:#8ff3e3;letter-spacing:.2em}
.dice-island #diControl h2{color:#fff2bf;text-shadow:0 0 18px color-mix(in srgb,var(--ink,#ffd66b) 60%,transparent)}
.dice-island #diControl .di-row .avatar{box-shadow:0 0 0 3px var(--ink,#7ff0dc),0 0 22px color-mix(in srgb,var(--ink,#7ff0dc) 70%,transparent);border-radius:16px}
.dice-island #diControl button.primary{position:relative;overflow:hidden;width:100%;padding:14px 16px;font-size:1.08rem;font-weight:900;border-radius:16px;background:linear-gradient(170deg,#fff6c2,#ffd04f 50%,#f7a12f);color:#3a2205;border:2px solid #fff6d4;box-shadow:0 6px 0 #b4621d,0 14px 28px #ffb44a59}
.dice-island #diControl button.primary:not(:disabled){animation:diReady 1.6s ease-in-out infinite}
.dice-island #diControl button.primary:not(:disabled)::after{content:'';position:absolute;top:-20%;bottom:-20%;width:38%;left:-50%;background:linear-gradient(100deg,transparent,#ffffffb8,transparent);transform:skewX(-20deg);animation:diShine 2.4s ease-in-out infinite}
.dice-island #diControl button.primary:not(:disabled):active{transform:translateY(4px);box-shadow:0 2px 0 #b4621d,0 6px 14px #ffb44a59}
@keyframes diReady{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes diShine{0%{left:-50%}55%,100%{left:120%}}
.dice-island .di-dice{gap:10px;perspective:400px}
.dice-island .di-die{border-radius:16px;background:linear-gradient(150deg,#fffdf3,#f3e0b4);color:#2b2340;box-shadow:0 5px 0 #b98d52,0 10px 20px #0006,inset 0 2px 0 #fff;animation:diDieIn .7s cubic-bezier(.2,1.5,.4,1) both}
.dice-island .di-die.bonus{background:linear-gradient(150deg,#ecfffe,#9fe5f6);box-shadow:0 5px 0 #4d93ad,0 10px 20px #0006,inset 0 2px 0 #fff;animation-delay:.12s}
.dice-island .di-die:nth-child(3){animation-delay:.24s}.dice-island .di-die:nth-child(4){animation-delay:.36s}
@keyframes diDieIn{0%{transform:translateY(-26px) rotateX(240deg) rotateZ(-40deg) scale(.6);opacity:0}70%{transform:translateY(3px) rotateX(-12deg) scale(1.06);opacity:1}100%{transform:none}}
.dice-island .di-total{font-size:1.35rem;color:#ffe48f;text-shadow:0 0 16px #ffb94a88;animation:diPop .5s .3s cubic-bezier(.2,1.6,.4,1) both}
@keyframes diPop{from{transform:scale(.5);opacity:0}}
.dice-island #diRanks .di-row{position:relative;padding:8px 8px 8px 10px;margin:6px -4px 0;border-radius:14px;background:#ffffff08;border:1px solid #ffffff10;transition:transform .25s}
.dice-island #diRanks .di-row:hover{transform:translateX(3px)}
.dice-island #diRanks .di-row .avatar{border-radius:12px;box-shadow:0 0 0 2px var(--ink)}
.dice-island #diRanks .di-row:nth-of-type(1){background:linear-gradient(100deg,#ffd66b30,#ffffff08 70%);border-color:#ffd66b66}
.dice-island #diRanks .di-row:nth-of-type(2){background:linear-gradient(100deg,#dfe8f22a,#ffffff08 70%);border-color:#dfe8f250}
.dice-island #diRanks .di-row:nth-of-type(3){background:linear-gradient(100deg,#e0995a2a,#ffffff08 70%);border-color:#e0995a50}
.dice-island #diRanks .di-row:nth-of-type(-n+3)::after{position:absolute;right:8px;top:6px;font-size:1.05rem;filter:drop-shadow(0 2px 4px #0008)}
.dice-island #diRanks .di-row:nth-of-type(1)::after{content:'🥇'}.dice-island #diRanks .di-row:nth-of-type(2)::after{content:'🥈'}.dice-island #diRanks .di-row:nth-of-type(3)::after{content:'🥉'}
.dice-island .di-meter{height:7px;border-radius:9px;background:#00000045;box-shadow:inset 0 1px 2px #0008;overflow:hidden}
.dice-island .di-meter i{position:relative;border-radius:9px;background:linear-gradient(90deg,color-mix(in srgb,var(--ink) 70%,#fff),var(--ink));box-shadow:0 0 10px var(--ink);transition:width .9s cubic-bezier(.2,1,.3,1)}
.dice-island .di-legend{gap:8px;justify-content:center;margin-top:14px}
.dice-island .di-legend span{padding:7px 12px;border-radius:999px;background:linear-gradient(160deg,#1c4a5fcc,#10243dcc);border:1px solid #9fe9e033;box-shadow:0 4px 12px #0004;font-weight:700}
.dice-island .di-pawn{transition:filter .3s}
.dice-island .di-pawn b{border-radius:999px;padding:3px 9px;box-shadow:0 3px 10px #0007}
.dice-island .di-pawn.di-active{z-index:3;filter:drop-shadow(0 0 10px var(--ink)) drop-shadow(0 4px 6px #000a)}
.dice-island .di-pawn.di-active img,.dice-island .di-pawn.di-active .di-pawn-fallback{animation:diPawnBob 1.3s ease-in-out infinite}
.dice-island .di-pawn.di-active b{background:var(--ink);color:#10202b;border-color:#fff;text-shadow:0 1px 0 #ffffff80}
@keyframes diPawnBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
.dice-island .di-cinema{background:linear-gradient(transparent,#041327d9 46%);backdrop-filter:none}
.dice-island .di-cinema h2{color:#fff0b8;text-shadow:0 3px 0 #b4621d,0 6px 22px #000c,0 0 40px #ffd66b80;animation:diCinemaIn .9s cubic-bezier(.2,1,.3,1)}
@keyframes diCinemaIn{from{letter-spacing:.3em;opacity:0;filter:blur(8px)}}
.dice-island .di-event-toast{border-radius:22px;backdrop-filter:blur(10px);box-shadow:0 18px 45px #0009,0 0 40px #ffffff22,inset 0 1px 0 #ffffff55}
@media(max-width:900px){.dice-island .di-world{height:clamp(380px,62svh,700px);min-height:380px}}
@media(max-width:600px){
 .dice-island .di-top{padding:0 0 10px}
 .dice-island .di-top h1{font-size:2.1rem}
 .dice-island .di-top .eyebrow{font-size:.62rem}
 .dice-island .di-top p{font-size:.78rem;padding:3px 10px}
 .dice-island .di-round{padding:9px 14px 9px 38px;font-size:.85rem}.dice-island .di-round::before{left:11px;font-size:1.05rem}
 .dice-island .di-world{height:62svh;min-height:360px;border-radius:22px}
 .dice-island .di-tools{bottom:10px;max-width:calc(100% - 16px);flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;justify-content:flex-start}
 .dice-island .di-tools::-webkit-scrollbar{display:none}
 .dice-island .di-tools button{flex:none;font-size:.72rem;padding:8px 10px}
 .dice-island .di-zone{font-size:.85rem;padding:6px 12px 6px 10px;top:10px;left:10px}
}
/* Phones held sideways: the island fills the screen, the panels scroll beside it. */
@media(orientation:landscape) and (max-height:520px){
 body:has(.dice-island) > header{padding-top:6px;padding-bottom:6px}
 body:has(.dice-island) .brandmark{width:30px;height:30px;font-size:1.3rem}
 body:has(.dice-island) main{padding-top:8px}
 .dice-island .di-top{position:absolute;z-index:5;top:10px;right:calc(var(--side,230px) + 24px);padding:0;pointer-events:none}
 .dice-island .di-top>div:first-child{display:none}
 .dice-island .di-round{padding:6px 12px 6px 32px;font-size:.72rem;box-shadow:0 3px 0 #b4621d,0 6px 16px #0006}.dice-island .di-round::before{left:9px;font-size:.95rem}
 .dice-island .di-grid{grid-template-columns:minmax(0,1fr) var(--side,230px);gap:10px}
 .dice-island .di-world{height:calc(100svh - 74px);min-height:250px;border-radius:20px}
 .dice-island .di-side{display:flex;flex-direction:column;max-height:calc(100svh - 74px);overflow-y:auto;gap:10px;scrollbar-width:thin}
 .dice-island .di-panel{padding:11px;border-radius:16px;flex:none}
 .dice-island #diControl button.primary{padding:10px;font-size:.95rem}
 .dice-island .di-tools{bottom:8px;flex-wrap:nowrap;overflow-x:auto;max-width:calc(100% - 16px)}
 .dice-island .di-tools button{flex:none;font-size:.68rem;padding:6px 9px}
 .dice-island .di-zone{font-size:.78rem;padding:5px 10px;top:8px;left:8px}
 .dice-island[data-stage="intro"] .di-world{height:calc(100svh - 74px)}
}
@media(prefers-reduced-motion:reduce){.dice-island .di-top h1,.dice-island .di-round::before,.dice-island #diControl button.primary,.dice-island #diControl button.primary::after,.dice-island .di-die,.dice-island .di-pawn.di-active img{animation:none!important}}
`;

// ——— Full-screen stage: the island fills the screen and the panels float over it like a console HUD ———
export const HUD_CSS=`
body:has(.dice-island) main{max-width:none;padding:10px 14px 30px}
body:has(.dice-island) > header{max-width:none;padding-top:10px;padding-bottom:10px}
.dice-island{max-width:none;display:grid;grid-template-areas:"stage" "legend" "recap"}
.dice-island>.di-top,.dice-island>.di-grid{grid-area:stage}
.dice-island>.di-legend{grid-area:legend}.dice-island>#diRecap{grid-area:recap}
.dice-island .di-grid{display:block;position:relative}
.dice-island .di-world{height:calc(100svh - 96px);min-height:420px;max-height:none;border-radius:30px}
.dice-island>.di-top{position:relative;z-index:6;align-self:start;justify-self:center;display:flex;align-items:center;gap:14px;margin-top:14px;padding:8px 10px 8px 20px;border-radius:999px;background:linear-gradient(180deg,#0e2c41d0,#0a1a30e0);border:1px solid #a6f1e655;box-shadow:0 14px 30px #0008,inset 0 1px 0 #ffffff30;backdrop-filter:blur(12px) saturate(1.4);pointer-events:none}
.dice-island>.di-top>div:first-child{display:flex;align-items:baseline;gap:12px}
.dice-island>.di-top .eyebrow{display:none}
.dice-island>.di-top h1{font-size:1.65rem;margin:0;white-space:nowrap}
.dice-island>.di-top p{padding:0;border:0;background:none;backdrop-filter:none;font-size:.85rem;color:#bfeee7;white-space:nowrap}
.dice-island>.di-top .di-round{padding:8px 16px 8px 40px;font-size:.85rem;box-shadow:0 4px 0 #b4621d,0 8px 18px #ffb44a55,inset 0 2px 0 #ffffffb0}.dice-island>.di-top .di-round::before{left:12px;font-size:1.05rem}
.dice-island .di-side{position:absolute;z-index:5;top:16px;right:16px;bottom:84px;width:300px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;pointer-events:none}
.dice-island .di-side>.di-panel{pointer-events:auto;max-height:100%;overflow:auto;scrollbar-width:thin}
.dice-island #diRanks{order:-1;padding:12px 12px 10px}
.dice-island #diRanks .di-row{margin:5px -2px 0;padding:6px 8px}
.dice-island #diRanks .di-row .avatar{width:38px;height:38px}
.dice-island #diControl{padding:16px}
.dice-island .di-panel{background:linear-gradient(155deg,#16405acc,#0d203acc 60%,#150f34d6);backdrop-filter:blur(14px) saturate(1.3)}
.dice-island[data-stage="results"] .di-side{display:none}
.dice-island[data-stage="intro"]>.di-top{display:none}
.dice-island .di-zone{top:18px;left:18px}
.dice-island .di-hot{top:66px;left:18px;right:auto}
.dice-island .di-tools{bottom:16px}
.dice-island .di-event-toast{top:auto;bottom:96px;width:min(72%,620px);font-size:1.25rem}
.dice-island .di-legend{margin-top:12px}
@media(max-width:1100px){.dice-island .di-side{width:260px}.dice-island>.di-top p{display:none}}
@media(max-width:760px) and (orientation:portrait){
 body:has(.dice-island) main{padding:6px 6px 24px}
 .dice-island .di-world{height:calc(100svh - 74px);min-height:520px;border-radius:24px}
 .dice-island>.di-top{justify-self:end;margin:10px 10px 0 0;padding:0;background:none;border:0;box-shadow:none;backdrop-filter:none}
 .dice-island>.di-top>div:first-child{display:none}
 .dice-island>.di-top .di-round{padding:6px 12px 6px 32px;font-size:.72rem}.dice-island>.di-top .di-round::before{left:9px;font-size:.9rem}
 .dice-island .di-zone{top:10px;left:10px;font-size:.8rem;padding:6px 12px 6px 10px;max-width:58%}
 .dice-island .di-hot{top:48px;left:10px;font-size:.75rem}
 .dice-island .di-side{inset:auto 8px 66px 8px;width:auto;top:auto;display:block}
 .dice-island #diRanks{display:none}
 .dice-island #diControl{padding:12px 12px 12px;border-radius:20px;max-height:44svh}
 .dice-island #diControl h2{font-size:1.15rem;margin:0}
 .dice-island #diControl .di-row{margin:6px 0}
 .dice-island #diControl .di-row .avatar{width:46px;height:46px}
 .dice-island #diControl p{margin:6px 0;font-size:.92rem}
 .dice-island #diControl button.primary{padding:12px;font-size:1rem}
 .dice-island .di-die{transform:scale(.85)}
 .dice-island .di-tools{bottom:8px;max-width:calc(100% - 16px)}
 .dice-island .di-event-toast{bottom:auto;top:56px;width:calc(100% - 20px);font-size:1rem}
 .dice-island .di-mini-ranks{display:flex!important}
}
.dice-island .di-mini-ranks{display:none;position:absolute;z-index:4;top:50px;left:10px;right:10px;gap:6px;overflow-x:auto;scrollbar-width:none;pointer-events:auto}
.dice-island .di-mini-ranks span{flex:none;display:flex;align-items:center;gap:5px;padding:3px 9px 3px 3px;border-radius:999px;background:#0b1f35d9;border:1.5px solid var(--ink);color:#fff;font-weight:800;font-size:.72rem;box-shadow:0 4px 10px #0007;backdrop-filter:blur(8px)}
.dice-island .di-mini-ranks .avatar{width:26px;height:26px;border-radius:50%;box-shadow:0 0 0 2px var(--ink)}
.dice-island .di-mini-ranks b{color:#ffe28a}
.dice-island[data-stage="intro"] .di-mini-ranks,.dice-island[data-stage="results"] .di-mini-ranks{display:none!important}
@media(orientation:landscape) and (max-height:520px){
 body:has(.dice-island) main{padding:4px 6px 20px}
 .dice-island .di-world{height:calc(100svh - 70px);min-height:240px;border-radius:18px}
 .dice-island>.di-top{justify-self:start;margin:8px 0 0 188px;padding:0;background:none;border:0;box-shadow:none;backdrop-filter:none;position:relative;top:auto;right:auto}
 .dice-island>.di-top>div:first-child{display:none}
 .dice-island .di-side{top:auto;right:8px;bottom:8px;width:236px;display:block}
 .dice-island #diRanks{display:none}
 .dice-island .di-mini-ranks{display:flex!important;top:42px;left:8px;right:254px}
 .dice-island #diRanks{padding:8px}
 .dice-island #diRanks .di-row{padding:4px 6px;margin-top:4px}
 .dice-island #diRanks .di-row .avatar{width:30px;height:30px}
 .dice-island #diRanks .di-row small,.dice-island #diRanks .di-row::after{display:none}
 .dice-island #diControl{padding:10px}
 .dice-island #diControl .di-row .avatar{width:40px;height:40px}
 .dice-island #diControl p{margin:4px 0;font-size:.85rem}
 .dice-island .di-zone{top:8px;left:8px}
 .dice-island .di-hot{top:76px;left:8px}
 .dice-island .di-tools{bottom:6px;left:calc(50% - 120px)}
 .dice-island .di-event-toast{bottom:auto;top:50px;width:min(60%,420px);left:calc(50% - 120px);font-size:.9rem}
}

/* Character PNGs as die-cut stickers standing on their 3D bases. */
.dice-island .di-pawn img{filter:drop-shadow(2.5px 0 0 #fff) drop-shadow(-2.5px 0 0 #fff) drop-shadow(0 2.5px 0 #fff) drop-shadow(0 -2.5px 0 #fff) drop-shadow(0 0 1px var(--ink)) drop-shadow(0 7px 8px #0009)}
.dice-island .di-pawn b{background:linear-gradient(180deg,#132b40,#0b1a2c);border:2px solid var(--ink);color:#fff;font-weight:900;letter-spacing:.02em}
.dice-island .di-pawn.far img{filter:drop-shadow(1.5px 0 0 #fff) drop-shadow(-1.5px 0 0 #fff) drop-shadow(0 1.5px 0 #fff) drop-shadow(0 -1.5px 0 #fff) drop-shadow(0 4px 4px #0009)}`;
