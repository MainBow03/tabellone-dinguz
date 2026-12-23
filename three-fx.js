// Star Party · Stellar FX — pipeline grafico condiviso per tutti i minigiochi 3D.
// Ri-esporta Three.js e, al primo caricamento, potenzia ogni WebGLRenderer opaco con:
// HDR + bloom, tone mapping neutro, contorni cartoon, rim light, ombre morbide,
// illuminazione ambientale (IBL), cielo sfumato, particelle luminose, vignettatura e grana.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { shaderWait, shaderStamp, warmStats } from './shader-warmup.js?v=1';
export * from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

const FLAG = '__starPartyFx';
const QUERY = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const DISABLED = QUERY.get('fx') === 'off' || (typeof localStorage !== 'undefined' && localStorage.getItem('spFx') === 'off');
const LOW_END = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 2 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ''));

const FS_VERT = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

const DOWN_FRAG = `
uniform sampler2D tSrc;uniform vec2 texel;uniform float threshold;uniform float knee;uniform float prefilter;varying vec2 vUv;
vec3 s(vec2 o){return texture2D(tSrc,vUv+o*texel).rgb;}
void main(){
 vec3 a=s(vec2(-2.,2.)),b=s(vec2(0.,2.)),c=s(vec2(2.,2.)),d=s(vec2(-2.,0.)),e=s(vec2(0.)),f=s(vec2(2.,0.)),g=s(vec2(-2.,-2.)),h=s(vec2(0.,-2.)),i=s(vec2(2.,-2.)),j=s(vec2(-1.,1.)),k=s(vec2(1.,1.)),l=s(vec2(-1.,-1.)),m=s(vec2(1.,-1.));
 vec3 col=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
 if(prefilter>.5){float br=max(col.r,max(col.g,col.b));float rq=clamp(br-threshold+knee,0.,2.*knee);rq=(rq*rq)/(4.*knee+1e-4);float w=max(rq,br-threshold)/max(br,1e-4);col*=w;col=min(col,vec3(24.));}
 gl_FragColor=vec4(col,1.);}`;

const UP_FRAG = `
uniform sampler2D tSrc;uniform sampler2D tBase;uniform vec2 texel;uniform float radius;varying vec2 vUv;
vec3 s(vec2 o){return texture2D(tSrc,vUv+o*texel*radius).rgb;}
void main(){
 vec3 col=s(vec2(0.))*4.+(s(vec2(-1.,0.))+s(vec2(1.,0.))+s(vec2(0.,-1.))+s(vec2(0.,1.)))*2.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.));
 gl_FragColor=vec4(texture2D(tBase,vUv).rgb+col/16.,1.);}`;

const COMP_FRAG = `
uniform sampler2D tColor;uniform sampler2D tDepth;uniform sampler2D tBloom;
uniform vec2 texel;uniform float near;uniform float far;uniform float ortho;
uniform float bloom;uniform float exposure;uniform float outline;uniform float vignette;uniform float saturation;uniform float contrast;
uniform float time;uniform float grain;uniform float aberr;uniform vec3 tint;uniform float useDepth;
varying vec2 vUv;
float lin(float d){if(ortho>.5)return near+d*(far-near);float z=d*2.-1.;return (2.*near*far)/(far+near-z*(far-near));}
vec3 neutral(vec3 c){const float startC=.8-.04;const float desat=.15;float x=min(c.r,min(c.g,c.b));float off=x<.08?x-6.25*x*x:.04;c-=off;float peak=max(c.r,max(c.g,c.b));if(peak<startC)return c;float d=1.-startC;float np=1.-d*d/(peak+d-startC);c*=np/peak;float g=1.-1./(desat*(peak-np)+1.);return mix(c,vec3(np),g);}
vec3 toSRGB(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
void main(){
 vec2 uv=vUv;vec2 dc=uv-.5;
 vec3 col;
 if(aberr>0.){float r2=dot(dc,dc);vec2 off=dc*r2*aberr;col=vec3(texture2D(tColor,uv+off).r,texture2D(tColor,uv).g,texture2D(tColor,uv-off).b);}else col=texture2D(tColor,uv).rgb;
 if(useDepth>.5&&outline>0.){
  float dc0=texture2D(tDepth,uv).r;float c=lin(dc0);
  float l=lin(texture2D(tDepth,uv-vec2(texel.x,0.)).r),r=lin(texture2D(tDepth,uv+vec2(texel.x,0.)).r),u=lin(texture2D(tDepth,uv+vec2(0.,texel.y)).r),dd=lin(texture2D(tDepth,uv-vec2(0.,texel.y)).r);
  float mn=min(min(l,r),min(u,dd));
  float edge=smoothstep(.035,.11,(c-mn)/max(mn,1e-3));
  float fade=1.-smoothstep(far*.12,far*.55,mn);
  edge*=fade*outline;
  col=mix(col,col*vec3(.22,.2,.32),edge);
 }
 col+=texture2D(tBloom,uv).rgb*bloom;
 col*=exposure*tint;
 col=neutral(col);
 float lum=dot(col,vec3(.2126,.7152,.0722));
 col=mix(vec3(lum),col,saturation);
 col=(col-.5)*contrast+.5;
 col=max(col,0.);
 float v=smoothstep(.95,.25,length(dc*vec2(1.,.82)));
 col*=mix(1.-vignette,1.,v);
 vec3 o=toSRGB(col);
 o+=(hash(uv*1000.)-.5)*grain;
 o+=(hash(uv*733.+.37)-.5)/255.;
 gl_FragColor=vec4(o,1.);}`;

function fsTriangle() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return g;
}

function skyTexture(color, fog, dark) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const x = c.getContext('2d');
  const base = color.clone(), horizon = (fog || color).clone();
  const top = base.clone().offsetHSL(0.01, dark ? 0.1 : 0.06, dark ? -0.08 : -0.08);
  const zenith = base.clone().offsetHSL(0.02, dark ? 0.12 : 0.1, dark ? -0.14 : -0.17);
  const glow = horizon.clone().lerp(new T.Color(dark ? '#7b6cff' : '#fff4d6'), dark ? 0.18 : 0.45);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#' + zenith.getHexString(T.SRGBColorSpace));
  g.addColorStop(0.32, '#' + top.getHexString(T.SRGBColorSpace));
  g.addColorStop(0.58, '#' + glow.getHexString(T.SRGBColorSpace));
  g.addColorStop(0.72, '#' + horizon.getHexString(T.SRGBColorSpace));
  g.addColorStop(1, '#' + horizon.clone().offsetHSL(0, 0, -0.05).getHexString(T.SRGBColorSpace));
  x.fillStyle = g; x.fillRect(0, 0, 4, 512);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.magFilter = T.LinearFilter;
  return t;
}

function environmentFor(renderer, dark) {
  const pm = new T.PMREMGenerator(renderer);
  const env = new T.Scene();
  const sphere = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { top: { value: new T.Color(dark ? '#4a3a9a' : '#9fd8ff') }, mid: { value: new T.Color(dark ? '#231a4d' : '#fff3df') }, bot: { value: new T.Color(dark ? '#120d26' : '#6c7a5c') } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top,mid,bot;varying vec3 vP;void main(){float h=vP.y;vec3 c=h>0.?mix(mid,top,pow(h,.6)):mix(mid,bot,pow(-h,.5));float sun=pow(max(dot(vP,normalize(vec3(.5,.6,.4))),0.),48.);gl_FragColor=vec4(c+sun*vec3(6.,5.2,4.),1.);}'
  }));
  env.add(sphere);
  const softbox = (x, y, z, w, h, i, col) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  softbox(0, 8, 0, 8, 8, 2.2, '#ffffff');
  softbox(-8, 3, 4, 3, 5, dark ? 3 : 1.6, dark ? '#c48bff' : '#ffe2c0');
  softbox(8, 2, -4, 3, 5, dark ? 3 : 1.4, dark ? '#6fe7ff' : '#cfe9ff');
  // Stessa grandezza delle mappe HDR (models/env-*.hdr → 64): quando arriva la foto HDR gli shader non vanno ricompilati.
  const rt = pm.fromScene(env, 0.035, 0.1, 100, { size: 64 });
  pm.dispose();
  sphere.geometry.dispose(); sphere.material.dispose();
  env.traverse(o => { if (o.isMesh && o !== sphere) { o.geometry.dispose(); o.material.dispose(); } });
  return rt.texture;
}

function sparkleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,250,235,.85)'); g.addColorStop(0.5, 'rgba(255,240,210,.18)'); g.addColorStop(1, 'rgba(255,240,210,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

function makeMotes(dark, scale) {
  const n = LOW_END ? 70 : 140, pos = new Float32Array(n * 3), seed = new Float32Array(n), col = new Float32Array(n * 3);
  const palette = dark ? ['#ffffff', '#b9a6ff', '#7ae8ff', '#ffd27a'] : ['#fff6d8', '#ffffff', '#ffe28a', '#c9f2ff'];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 2; pos[i * 3 + 1] = (Math.random() - 0.5) * 2; pos[i * 3 + 2] = (Math.random() - 0.5) * 2;
    seed[i] = Math.random() * 100;
    const c = new T.Color(palette[i % palette.length]); col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('seed', new T.BufferAttribute(seed, 1));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
    uniforms: { time: { value: 0 }, map: { value: sparkleTexture() }, box: { value: scale }, center: { value: new T.Vector3() }, size: { value: dark ? 16 : 13 }, strength: { value: dark ? 1.6 : 1.1 } },
    vertexShader: `uniform float time,box,size;uniform vec3 center;attribute float seed;varying float vA;varying vec3 vC;
      void main(){vec3 p=position*box*.5;p+=vec3(sin(time*.21+seed)*1.5,sin(time*.17+seed*2.)*1.1+time*.18*box*.04,cos(time*.19+seed*1.3)*1.5);
      p=mod(p-center+box*.5,box)-box*.5+center;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      float tw=.55+.45*sin(time*2.3+seed*7.);vA=tw*smoothstep(box*.62,box*.12,length(mv.xyz))*smoothstep(.3,2.5,-mv.z);vC=color;
      gl_PointSize=size*(.6+tw*.6)*(12./max(-mv.z,1.));}`,
    fragmentShader: `uniform sampler2D map;uniform float strength;varying float vA;varying vec3 vC;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(vC*t.rgb*strength,t.a*vA);}`
  });
  const p = new T.Points(g, mat);
  p.frustumCulled = false; p.renderOrder = 999; p.name = 'spFxMotes';
  p.userData.spFxSkip = true;
  return p;
}

// Shader pronti prima di disegnare (vedi shader-warmup.js): niente blocco di uno o più secondi all'avvio dei minigiochi.
function warmup(renderer, scene, camera, st, ss) {
  if (!st.warmPost) { // i passaggi del bloom e della composizione, una volta sola
    st.warmPost = true;
    try { const rt = renderer.getRenderTarget(); renderer.setRenderTarget(st.mips[0] || null); for (const m of [st.down, st.up, st.comp]) { st.quad.material = m; renderer.compile(st.fsScene, st.cam); } renderer.setRenderTarget(rt); } catch (e) { }
  }
  return st.warming = shaderWait(renderer, scene, camera, ss.warmState ||= {}, 't' + st.tier);
}
// Fotogramma saltato: se non si è ancora disegnato niente, almeno il colore del cielo al posto del nero.
function holdFrame(renderer, ss) {
  if (ss.drawn) return;
  const c = ss.bgColor || ss.fogColor; if (!c) return;
  const old = renderer.getClearColor(new T.Color()), a = renderer.getClearAlpha();
  renderer.setRenderTarget(null); renderer.setClearColor(c, 1); renderer.clear(); renderer.setClearColor(old, a);
}

const RIM_KEY = 'spRim1';
function upgradeMaterial(m, st) {
  if (!m || m.userData?.spFx || m.onBeforeCompile !== T.Material.prototype.onBeforeCompile) return;
  m.userData.spFx = true;
  const lit = m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial;
  if (!lit) return;
  if (m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && m.envMapIntensity === 1) m.envMapIntensity = 1;
  m.onBeforeCompile = sh => {
    sh.uniforms.spRim = st.rimUniform;
    sh.fragmentShader = 'uniform vec3 spRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      'float spF=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),2.6);outgoingLight+=spRim*spF*(0.25+0.75*diffuseColor.rgb);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => RIM_KEY;
  m.needsUpdate = true;
}

function luminance(c) { return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }

const states = new WeakMap();
const fxStats = { frames: 0, tier: null, warm: warmStats };
const tmpV = new T.Vector2(), tmp3 = new T.Vector3(), tmp3b = new T.Vector3(), box = new T.Box3(), sph = new T.Sphere();

function createState(renderer) {
  const gl = renderer.getContext();
  if (renderer.getClearAlpha() < 1) return null; // canvas trasparenti: lascia invariato
  const isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  if (!isGL2) return null;
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new T.Mesh(fsTriangle(), null); quad.frustumCulled = false;
  const fsScene = new T.Scene(); fsScene.add(quad);
  const down = new T.ShaderMaterial({ uniforms: { tSrc: { value: null }, texel: { value: new T.Vector2() }, threshold: { value: 0.9 }, knee: { value: 0.45 }, prefilter: { value: 0 } }, vertexShader: FS_VERT, fragmentShader: DOWN_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const up = new T.ShaderMaterial({ uniforms: { tSrc: { value: null }, tBase: { value: null }, texel: { value: new T.Vector2() }, radius: { value: 1 } }, vertexShader: FS_VERT, fragmentShader: UP_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const comp = new T.ShaderMaterial({
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, texel: { value: new T.Vector2() }, near: { value: 0.1 }, far: { value: 100 }, ortho: { value: 0 },
      bloom: { value: 0.32 }, exposure: { value: 1.05 }, outline: { value: 0.75 }, vignette: { value: 0.28 }, saturation: { value: 1.08 }, contrast: { value: 1.06 },
      time: { value: 0 }, grain: { value: 0.018 }, aberr: { value: 0.012 }, tint: { value: new T.Color(1, 1, 1) }, useDepth: { value: 1 }
    }, vertexShader: FS_VERT, fragmentShader: COMP_FRAG, depthTest: false, depthWrite: false, toneMapped: false
  });
  const st = {
    tier: LOW_END ? 1 : 2, cam, quad, fsScene, down, up, comp, rt: null, mips: [], w: 0, h: 0,
    rimUniform: { value: new T.Color(0, 0, 0) }, scenes: new WeakMap(), frame: 0, lastT: performance.now(), slow: 0, fast: 0, t0: performance.now()
  };
  return st;
}

function ensureTargets(renderer, st) {
  renderer.getDrawingBufferSize(tmpV);
  const w = Math.max(1, tmpV.x | 0), h = Math.max(1, tmpV.y | 0), samples = st.tier >= 2 ? 4 : 2;
  if (st.rt && st.w === w && st.h === h && st.rt.samples === samples) return;
  st.rt?.dispose(); st.rt?.depthTexture?.dispose(); st.mips.forEach(m => m.dispose()); st.ups?.forEach(m => m.dispose());
  const depthTexture = new T.DepthTexture(w, h); depthTexture.type = T.UnsignedIntType;
  st.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples, depthTexture, depthBuffer: true, stencilBuffer: false });
  st.mips = [];
  let mw = w, mh = h;
  const levels = st.tier >= 2 ? 6 : 5;
  for (let i = 0; i < levels; i++) {
    mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
    const t = new T.WebGLRenderTarget(mw, mh, { type: T.HalfFloatType, depthBuffer: false });
    t.texture.minFilter = t.texture.magFilter = T.LinearFilter;
    st.mips.push(t);
  }
  st.ups = st.mips.slice(0, -1).map(m => { const t = new T.WebGLRenderTarget(m.width, m.height, { type: T.HalfFloatType, depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = T.LinearFilter; return t; });
  st.w = w; st.h = h;
  st.comp.uniforms.texel.value.set(1 / w, 1 / h);
}

function prepareScene(renderer, scene, camera, st) {
  let ss = st.scenes.get(scene);
  if (!ss) {
    let bgColor = scene.background?.isColor ? scene.background.clone() : null;
    const fogColor = scene.fog?.color?.clone() || null;
    const refColor = bgColor || fogColor || renderer.getClearColor(new T.Color());
    const dark = luminance(refColor) < 0.18;
    ss = { dark, bgColor, fogColor, motes: null, scanned: 0, scanStamp: 0, drawn: false, lightDirs: new WeakMap(), shadowFollow: false, bounds: null, skyApplied: false };
    st.scenes.set(scene, ss);
    st.dark = dark;
    // Cielo sfumato al posto della tinta unita.
    const space = luminance(refColor) < 0.012;
    ss.space = space;
    if (bgColor && !space && !scene.userData.spFxNoSky) {
      scene.background = skyTexture(bgColor, fogColor, dark);
      ss.skyApplied = true;
    }
    // Riflessi e luce ambientale per i materiali PBR.
    if (!scene.environment) {
      scene.environment = environmentFor(renderer, dark);
      if ('environmentIntensity' in scene) scene.environmentIntensity = dark ? 0.3 : 0.15;
    }
    st.rimUniform.value.set(dark ? '#8f7dff' : '#fff1d6').multiplyScalar(dark ? 0.4 : 0.22);
    // Grading per atmosfera.
    if (dark) { st.comp.uniforms.tint.value.set(1.0, 0.98, 1.06); st.comp.uniforms.bloom.value = 0.24; st.comp.uniforms.exposure.value = 0.98; st.down.uniforms.threshold.value = 1.0; }
    else { st.comp.uniforms.tint.value.set(1.03, 1.0, 0.96); st.comp.uniforms.bloom.value = 0.16; st.comp.uniforms.exposure.value = 0.95; st.down.uniforms.threshold.value = 1.0; }
    if (!dark && luminance(refColor) > 0.55) st.comp.uniforms.exposure.value = 0.86;
    st.down.uniforms.knee.value = 0.3;
  }
  // Scansione periodica: nuovi oggetti, materiali e luci.
  if (st.frame - ss.scanned >= 45 || ss.scanned === 0 || (ss.scanStamp !== shaderStamp() && st.frame - ss.scanned >= 8)) {
    ss.scanned = st.frame || 1; ss.scanStamp = shaderStamp();
    let dirLights = [], meshes = 0;
    scene.traverse(o => {
      if (o.userData?.spFxSkip) return;
      if (o.isDirectionalLight) dirLights.push(o);
      if (o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) {
        meshes++;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => upgradeMaterial(m, st));
        if (!o.userData.spFxShadow && st.tier >= 1) {
          o.userData.spFxShadow = true;
          const m0 = mats[0];
          const lit = m0 && !m0.isMeshBasicMaterial && !m0.isShaderMaterial && !m0.isRawShaderMaterial;
          if (lit) {
            o.receiveShadow = true;
            if (!m0.transparent && o.geometry) {
              if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
              const r = (o.geometry.boundingSphere?.radius || 1) * Math.max(o.scale.x, o.scale.y, o.scale.z);
              if (r < 25) o.castShadow = true;
            }
          }
        }
      }
    });
    // Ombre morbide: usa la luce direzionale principale.
    if (st.tier >= 1 && dirLights.length) {
      const main = dirLights.reduce((a, b) => (b.intensity > a.intensity ? b : a));
      if (!renderer.shadowMap.enabled) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.needsUpdate = true; }
      if (!main.castShadow) {
        main.castShadow = true;
        ss.shadowFollow = true;
        ss.shadowLight = main;
        const size = LOW_END ? 1024 : 2048;
        main.shadow.mapSize.set(size, size);
        main.shadow.bias = -0.0004; main.shadow.normalBias = 0.035; main.shadow.radius = 3;
        if (!main.target.parent) scene.add(main.target);
      } else if (main.shadow.mapSize.x < 2048 && !LOW_END && !ss.bumped) {
        ss.bumped = true;
        main.shadow.mapSize.set(2048, 2048); main.shadow.map?.dispose(); main.shadow.map = null;
        main.shadow.radius = Math.max(main.shadow.radius, 3);
      }
    }
    if (meshes && !ss.bounds) {
      box.makeEmpty();
      scene.traverse(o => { if (o.isMesh && !o.userData.spFxSkip && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (b.getSize(tmp3).length() < 400) box.union(b); } });
      if (!box.isEmpty()) { box.getBoundingSphere(sph); ss.bounds = sph.clone(); }
    }
  }
  // Ombre che seguono la telecamera.
  if (ss.shadowFollow && ss.shadowLight) {
    const L = ss.shadowLight;
    let dir = ss.lightDirs.get(L);
    const cur = tmp3.copy(L.position).sub(L.target.position);
    if (!dir || (ss.lastLightPos && !ss.lastLightPos.equals(L.position))) { dir = cur.clone().normalize(); if (dir.lengthSq() < 1e-6) dir.set(0.4, 1, 0.3).normalize(); ss.lightDirs.set(L, dir); }
    let center, radius;
    if (ss.bounds && ss.bounds.radius < 45) { center = ss.bounds.center; radius = ss.bounds.radius * 1.05; }
    else { camera.getWorldDirection(tmp3b); center = tmp3b.multiplyScalar(18).add(camera.getWorldPosition(new T.Vector3())); radius = 30; }
    L.target.position.copy(center); L.target.updateMatrixWorld();
    L.position.copy(center).addScaledVector(dir, radius * 2.2); L.updateMatrixWorld();
    ss.lastLightPos = L.position.clone();
    const c = L.shadow.camera;
    if (c.right !== radius || c.far !== radius * 4.5) { c.left = -radius; c.right = radius; c.top = radius; c.bottom = -radius; c.near = 0.5; c.far = radius * 4.5; c.updateProjectionMatrix(); }
  }
  // Particelle luminose.
  if (!ss.motes && st.tier >= 1 && !scene.userData.spFxNoMotes) {
    const far = camera.isPerspectiveCamera ? camera.far : 100;
    ss.motes = makeMotes(ss.dark, Math.min(60, Math.max(18, far * 0.25)));
    scene.add(ss.motes);
  }
  if (ss.motes) {
    const u = ss.motes.material.uniforms;
    u.time.value = (performance.now() - st.t0) / 1000;
    camera.getWorldPosition(u.center.value);
    if (ss.motes.parent !== scene) scene.add(ss.motes);
  }
  return ss;
}

function blit(renderer, st, mat, target) {
  st.quad.material = mat;
  renderer.setRenderTarget(target);
  st.render.call(renderer, st.fsScene, st.cam);
}

function adapt(st) {
  const now = performance.now(), dt = now - st.lastT; st.lastT = now;
  if (dt > 250) return; // tab in pausa o primo frame
  st.avg = st.avg ? st.avg * 0.95 + dt * 0.05 : dt;
  if (st.frame < 90) return;
  if (st.avg > 30) st.slow++; else st.slow = Math.max(0, st.slow - 1);
  if (st.slow > 120 && st.tier > 0) { st.tier--; st.slow = 0; st.avg = 0; }
}

function patchRenderer(renderer) {
  if (renderer[FLAG]) return;
  renderer[FLAG] = true;
  const orig = renderer.render;
  renderer.render = function (scene, camera) {
    if (DISABLED || this.__spFxBusy || !scene?.isScene || !camera || this.xr?.isPresenting || this.getRenderTarget() !== null || this.autoClear === false || scene.userData?.spFxOff)
      return orig.call(this, scene, camera);
    let st = states.get(this);
    if (st === undefined) { st = createState(this); states.set(this, st); if (st) st.render = orig; }
    if (!st || st.tier < 0) return orig.call(this, scene, camera);
    this.__spFxBusy = true;
    try {
      st.frame++;
      if (st.warming) st.lastT = performance.now(); else adapt(st); // l'attesa degli shader non conta come lentezza
      const ss = prepareScene(this, scene, camera, st);
      if (st.tier === 0) { // modalità leggera: solo tone mapping
        const tm = this.toneMapping, ex = this.toneMappingExposure;
        this.toneMapping = T.NeutralToneMapping; this.toneMappingExposure = 1.05;
        if (warmup(this, scene, camera, st, ss)) { holdFrame(this, ss); this.toneMapping = tm; this.toneMappingExposure = ex; return; }
        orig.call(this, scene, camera); ss.drawn = true;
        this.toneMapping = tm; this.toneMappingExposure = ex;
        return;
      }
      ensureTargets(this, st);
      // 1. Scena in HDR.
      this.setRenderTarget(st.rt);
      if (warmup(this, scene, camera, st, ss)) { this.setRenderTarget(null); holdFrame(this, ss); return; }
      orig.call(this, scene, camera); ss.drawn = true;
      // 2. Bloom (downsample + upsample).
      const mips = st.mips;
      let src = st.rt.texture;
      for (let i = 0; i < mips.length; i++) {
        st.down.uniforms.tSrc.value = src;
        st.down.uniforms.texel.value.set(1 / (i === 0 ? st.w : mips[i - 1].width), 1 / (i === 0 ? st.h : mips[i - 1].height));
        st.down.uniforms.prefilter.value = i === 0 ? 1 : 0;
        blit(this, st, st.down, mips[i]);
        src = mips[i].texture;
      }
      const ups = st.ups;
      for (let i = mips.length - 1; i > 0; i--) {
        st.up.uniforms.tSrc.value = i === mips.length - 1 ? mips[i].texture : ups[i].texture;
        st.up.uniforms.tBase.value = mips[i - 1].texture;
        st.up.uniforms.texel.value.set(1 / mips[i].width, 1 / mips[i].height);
        blit(this, st, st.up, ups[i - 1]);
      }
      // 3. Composizione finale.
      const u = st.comp.uniforms;
      u.tColor.value = st.rt.texture; u.tDepth.value = st.rt.depthTexture; u.tBloom.value = st.ups[0].texture;
      u.near.value = camera.near ?? 0.1; u.far.value = camera.far ?? 100; u.ortho.value = camera.isOrthographicCamera ? 1 : 0;
      u.time.value = (st.frame % 997) * 0.37;
      u.outline.value = st.tier >= 1 ? (scene.userData.spFxOutline ?? 0.75) : 0;
      u.aberr.value = st.tier >= 2 ? 0.007 : 0;
      blit(this, st, st.comp, null);
      fxStats.frames++; fxStats.tier = st.tier;
    } catch (e) {
      console.warn('Stellar FX disattivato per questo renderer:', e);
      st.tier = -1;
      this.setRenderTarget(null);
      orig.call(this, scene, camera);
    } finally {
      this.__spFxBusy = false;
    }
  };
  const origDispose = renderer.dispose;
  renderer.dispose = function () {
    const st = states.get(this);
    if (st) { st.rt?.dispose(); st.rt?.depthTexture?.dispose(); st.mips.forEach(m => m.dispose()); st.ups?.forEach(m => m.dispose()); st.down.dispose(); st.up.dispose(); st.comp.dispose(); st.quad.geometry.dispose(); states.delete(this); }
    return origDispose.call(this);
  };
}

export class WebGLRenderer extends T.WebGLRenderer {
  constructor(params) { super(params); patchRenderer(this); }
}
if (typeof window !== 'undefined') window.StarPartyFx = { enabled: !DISABLED, stats: fxStats, toggle(on) { localStorage.setItem('spFx', on ? 'on' : 'off'); location.reload(); } };
