// Star Party · risorse 3D condivise dai minigiochi.
// - Modelli .glb (pacchetti KayKit di Kay Lousberg, licenza CC0) raccolti in un unico file per scena.
// - Luce ambientale da una foto HDR vera (Poly Haven, CC0) al posto di quella generata.
// - Erba a ciuffi mossa dal vento, disegnata con istanze (una sola chiamata di disegno).
// Usa l'importmap di index.html: "three" punta allo stesso Three.js di three-fx.js.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ASSET_MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
const kits = new Map(), envs = new WeakMap();
let loader = null;

// Carica un pacchetto di modelli: ogni nodo radice del file è un modello, cercato per nome.
export function loadKit(url) {
  if (!kits.has(url)) {
    loader ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    kits.set(url, loader.loadAsync(url).then(g => {
      const byName = new Map();
      for (const o of g.scene.children) byName.set(o.name, o);
      return { scene: g.scene, get: n => byName.get(n) || null };
    }).catch(e => { kits.delete(url); throw e }));
  }
  return kits.get(url);
}

// Mappa d'ambiente filtrata (PMREM) da un file .hdr equirettangolare piccolo.
export function loadEnvironment(T, renderer, url) {
  let byR = envs.get(renderer);
  if (!byR) envs.set(renderer, byR = new Map());
  if (!byR.has(url)) byR.set(url, new HDRLoader().loadAsync(url).then(tex => {
    tex.mapping = T.EquirectangularReflectionMapping;
    const pm = new T.PMREMGenerator(renderer), env = pm.fromEquirectangular(tex).texture;
    pm.dispose(); tex.dispose();
    return env;
  }).catch(e => { byR.delete(url); throw e }));
  return byR.get(url);
}

// Copie di un modello disposte con InstancedMesh: una chiamata di disegno per parte del modello,
// qualunque sia il numero di copie. places: [{ x, y, z, ry, s, sy? }]
export function scatterModel(T, model, places, { shadow = true, tint = null } = {}) {
  const group = new T.Group();
  if (!model || !places.length) return group;
  model.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(model.matrixWorld).invert(), local = new T.Matrix4(), place = new T.Matrix4(), out = new T.Matrix4();
  const q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pos = new T.Vector3(), sc = new T.Vector3();
  model.traverse(o => {
    if (!o.isMesh) return;
    local.multiplyMatrices(inv, o.matrixWorld);
    let mat = o.material;
    if (tint) { mat = mat.clone(); mat.color.multiply(new T.Color(tint)) }
    const im = new T.InstancedMesh(o.geometry, mat, places.length);
    places.forEach((p, i) => {
      q.setFromAxisAngle(up, p.ry || 0); pos.set(p.x, p.y || 0, p.z); sc.set(p.s || 1, (p.s || 1) * (p.sy || 1), p.s || 1);
      place.compose(pos, q, sc); out.multiplyMatrices(place, local); im.setMatrixAt(i, out);
    });
    im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere();
    group.add(im);
  });
  return group;
}

// Una copia vera (per i modelli con parti animate, come le pale del mulino).
export function cloneModel(model) { return model ? model.clone(true) : null }

// Erba a ciuffi con vento. ok(x, z) decide dove si può piantare.
// Restituisce la mesh: ogni fotogramma basta aggiornare mesh.userData.time.value.
export function makeGrass(T, { count, rMin, rMax, ok = () => true, seed = 7, height = .5, base = '#5a9a3a', tip = '#c8e57c', blades = 5 }) {
  let s = seed >>> 0 || 1; const R = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Un ciuffo: lame sottili rastremate in direzioni diverse, 3 triangoli ciascuna.
  const P = [], C = [], W = [], I = [], cb = new T.Color(base), ct = new T.Color(tip), c = new T.Color();
  for (let b = 0; b < blades; b++) {
    const a = b / blades * Math.PI + R() * .6, ca = Math.cos(a), sa = Math.sin(a), w = .035 + R() * .02, h = .55 + R() * .45;
    const lean = (R() - .5) * .25, ox = (R() - .5) * .14, oz = (R() - .5) * .14, i0 = P.length / 3;
    const ring = [[-1, 0], [1, 0], [-.55, .55], [.55, .55], [0, 1]];
    for (const [u, t] of ring) {
      const bend = lean * t * t;
      P.push(ox + ca * u * w + sa * bend, t * h, oz + sa * u * w - ca * bend);
      c.copy(cb).lerp(ct, Math.pow(t, .9)); C.push(c.r, c.g, c.b); W.push(t * t);
    }
    I.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2, i0 + 2, i0 + 3, i0 + 4);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  geo.setAttribute('sway', new T.Float32BufferAttribute(W, 1));
  geo.setAttribute('normal', new T.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geo.setIndex(I);
  const time = { value: 0 };
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    // Le lame sono a doppia faccia ma la luce le colpisce sempre "dall'alto", come un prato vero.
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
    sh.vertexShader = 'uniform float uTime;\nattribute float sway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 gW = instanceMatrix * vec4(0.,0.,0.,1.);
      float gPh = gW.x * .21 + gW.z * .17;
      float gWave = sin(uTime * 1.7 + gPh) * .6 + sin(uTime * 3.1 + gPh * 2.3) * .25 + sin(uTime * .6 + gW.x * .05) * .5;
      transformed.x += gWave * .16 * sway; transformed.z += gWave * .07 * sway;`);
  };
  mat.customProgramCacheKey = () => 'sp-grass';
  const im = new T.InstancedMesh(geo, mat, count), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), p = new T.Vector3(), sc = new T.Vector3();
  const col = new T.Color();
  let n = 0;
  for (let tries = 0; n < count && tries < count * 6; tries++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(rMin * rMin + R() * (rMax * rMax - rMin * rMin)), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!ok(x, z)) continue;
    const k = height * (.6 + R() * .8);
    q.setFromAxisAngle(up, R() * Math.PI * 2); p.set(x, 0, z); sc.set(k * (.8 + R() * .5), k, k * (.8 + R() * .5));
    m.compose(p, q, sc); im.setMatrixAt(n, m);
    im.setColorAt(n, col.setHSL(.2 + R() * .1, .3, .86 + R() * .14)); n++;
  }
  im.count = n; im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere();
  im.userData.time = time; im.userData.spFxShadow = true; // la pipeline non deve fargli proiettare ombre
  return im;
}
