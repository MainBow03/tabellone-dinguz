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

// ---------------------------------------------------------------------------
// Ambiente HDR per nome (models/env-<nome>.hdr): park, sky, sunset, sunrise, dawn, night, forest, studio, warehouse, city.
export function useEnvironment(T, renderer, scene, name, intensity = .5, onReady) {
  return loadEnvironment(T, renderer, `./models/env-${name}.hdr`).then(env => {
    scene.environment = env; if ('environmentIntensity' in scene) scene.environmentIntensity = intensity;
    onReady?.(env); return env;
  }).catch(e => console.warn('HDR non caricato', name, e));
}

// ---------------------------------------------------------------------------
// Superfici con rilievo: texture colore + normal map disegnate su canvas, tinta presa dalla texture originale.
const rng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 };
function avgColor(img) {
  try { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2] } return [r / 64, gg / 64, b / 64] } catch { return null }
}
const rgb = (c, k = 1, a = 1) => `rgba(${Math.max(0, Math.min(255, c[0] * k)) | 0},${Math.max(0, Math.min(255, c[1] * k)) | 0},${Math.max(0, Math.min(255, c[2] * k)) | 0},${a})`;
export function normalFromHeight(T, src, k) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), out = g.createImageData(w, h), o = out.data;
  // Solo il canale rosso, letto una volta in un array piatto: molto più veloce che leggere i pixel uno per uno (conta all'avvio del minigioco).
  const H = new Float32Array(w * h); for (let i = 0, n = w * h; i < n; i++) H[i] = d[i * 4] * k / 255;
  for (let y = 0; y < h; y++) {
    const row = y * w, up = ((y + h - 1) % h) * w, dn = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const xl = x ? x - 1 : w - 1, xr = x < w - 1 ? x + 1 : 0;
      const dx = H[row + xr] - H[row + xl], dy = H[dn + x] - H[up + x], l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (row + x) * 4;
      o[i] = (-dx * l * .5 + .5) * 255; o[i + 1] = (dy * l * .5 + .5) * 255; o[i + 2] = (l * .5 + .5) * 255; o[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}
// Disegna a cavallo dei bordi, così la texture si ripete senza cuciture.
function tiled(w, x, y, r, fn) { for (const ox of [-w, 0, w]) for (const oy of [-w, 0, w]) if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < w + r) fn(x + ox, y + oy) }
function blob(g, w, x, y, r, col) { tiled(w, x, y, r, (X, Y) => { const gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(X - r, Y - r, r * 2, r * 2) }) }
const PAINT = {
  dirt(g, hg, w, c, R) {
    for (let i = 0; i < 200; i++) { const x = R() * w, y = R() * w, r = 18 + R() * 60, d = R() < .5; blob(g, w, x, y, r, rgb(c, d ? .78 : 1.15, .12 + R() * .16)); if (d) blob(hg, w, x, y, r, `rgba(60,60,60,${.15 + R() * .1})`) }
    for (let i = 0; i < 9000; i++) { const x = R() * w, y = R() * w, k = R() < .5; g.fillStyle = rgb(c, k ? .62 : 1.25, .25 + R() * .3); g.fillRect(x, y, 1 + R() * 1.5, 1 + R() * 1.5); hg.fillStyle = k ? 'rgba(40,40,40,.35)' : 'rgba(210,210,210,.35)'; hg.fillRect(x, y, 1.5, 1.5) }
    for (let i = 0; i < 240; i++) pebble(g, hg, w, R() * w, R() * w, 1.6 + R() * R() * 6, R, [140, 128, 112]);
  },
  grass(g, hg, w, c, R) {
    for (let i = 0; i < 160; i++) blob(g, w, R() * w, R() * w, 20 + R() * 70, rgb(c, [.8, 1.15, .92, 1.05][i % 4], .15 + R() * .2));
    for (let i = 0; i < 9000; i++) { const x = R() * w, y = R() * w, k = [.78, 1.18, .68, 1.3, 1, 1.1][i % 6]; g.strokeStyle = rgb(c, k, .35 + R() * .5); g.lineWidth = .8 + R(); g.beginPath(); g.moveTo(x, y); const x2 = x + (R() - .5) * 4, y2 = y - 3 - R() * 6; g.lineTo(x2, y2); g.stroke(); hg.strokeStyle = `rgba(${k > 1 ? 200 : 70},${k > 1 ? 200 : 70},${k > 1 ? 200 : 70},.3)`; hg.lineWidth = 1; hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x2, y2); hg.stroke() }
    for (let i = 0; i < 70; i++) { g.fillStyle = ['#ffffff', '#ffe46a', '#f6f0ff'][i % 3]; g.globalAlpha = .9; g.beginPath(); g.arc(R() * w, R() * w, 1.1 + R(), 0, 7); g.fill() }
    g.globalAlpha = 1;
  },
  stone(g, hg, w, c, R) {
    // Pavé a pietre irregolari con fughe scure.
    g.fillStyle = rgb(c, .55); g.fillRect(0, 0, w, w); hg.fillStyle = '#202020'; hg.fillRect(0, 0, w, w);
    const n = 8, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const ox = (y % 2) * s * .5, cx = x * s + ox + s / 2 + (R() - .5) * s * .12, cy = y * s + s / 2 + (R() - .5) * s * .12, rw = s * (.42 + R() * .05), rh = s * (.4 + R() * .05), k = .85 + R() * .35;
      tiled(w, cx, cy, s, (X, Y) => {
        g.fillStyle = rgb(c, k); g.beginPath(); g.roundRect(X - rw, Y - rh, rw * 2, rh * 2, s * .18); g.fill();
        const gr = g.createLinearGradient(X - rw, Y - rh, X + rw, Y + rh); gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = gr; g.fill();
        const hgr = hg.createRadialGradient(X, Y, 0, X, Y, Math.max(rw, rh)); hgr.addColorStop(0, '#f0f0f0'); hgr.addColorStop(.75, '#c0c0c0'); hgr.addColorStop(1, '#707070'); hg.fillStyle = hgr; hg.beginPath(); hg.roundRect(X - rw, Y - rh, rw * 2, rh * 2, s * .18); hg.fill();
      });
    }
    for (let i = 0; i < 5000; i++) { g.fillStyle = rgb(c, R() < .5 ? .7 : 1.25, .18); g.fillRect(R() * w, R() * w, 1.5, 1.5) }
  },
  sand(g, hg, w, c, R) {
    for (let i = 0; i < 120; i++) blob(g, w, R() * w, R() * w, 20 + R() * 60, rgb(c, R() < .5 ? .88 : 1.1, .14));
    for (let y = 0; y < w; y += 1) { const v = Math.sin(y * .19 + Math.sin(y * .031) * 4) * .5 + .5; hg.fillStyle = `rgb(${90 + v * 80 | 0},${90 + v * 80 | 0},${90 + v * 80 | 0})`; hg.fillRect(0, y, w, 1) }
    for (let i = 0; i < 16000; i++) { const x = R() * w, y = R() * w; g.fillStyle = rgb(c, R() < .5 ? .8 : 1.18, .3 + R() * .3); g.fillRect(x, y, 1, 1) }
    for (let i = 0; i < 60; i++) pebble(g, hg, w, R() * w, R() * w, 1.2 + R() * 2.5, R, [200, 190, 170]);
  },
  snow(g, hg, w, c, R) {
    for (let i = 0; i < 160; i++) { const x = R() * w, y = R() * w, r = 16 + R() * 60, up = R() < .5; blob(g, w, x, y, r, up ? 'rgba(255,255,255,.35)' : rgb([150, 175, 215], 1, .14)); blob(hg, w, x, y, r, up ? 'rgba(230,230,230,.4)' : 'rgba(50,50,50,.3)') }
    for (let i = 0; i < 900; i++) { const x = R() * w, y = R() * w; g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x, y, 1, 1) }
    for (let i = 0; i < 2600; i++) { g.fillStyle = rgb([170, 190, 225], 1, .12); g.fillRect(R() * w, R() * w, 2, 2) }
  },
  planks(g, hg, w, c, R) {
    const n = 8, s = w / n;
    for (let i = 0; i < n; i++) {
      const k = .82 + R() * .3, y = i * s; g.fillStyle = rgb(c, k); g.fillRect(0, y, w, s); hg.fillStyle = '#b0b0b0'; hg.fillRect(0, y, w, s);
      for (let j = 0; j < 22; j++) { const yy = y + 2 + R() * (s - 4); g.strokeStyle = rgb(c, R() < .6 ? .62 : 1.2, .35); g.lineWidth = .6 + R() * 1.2; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + (R() - .5) * 5, w * .7, yy + (R() - .5) * 5, w, yy); g.stroke(); hg.strokeStyle = 'rgba(90,90,90,.3)'; hg.lineWidth = 1; hg.beginPath(); hg.moveTo(0, yy); hg.lineTo(w, yy); hg.stroke() }
      g.fillStyle = 'rgba(30,15,5,.55)'; g.fillRect(0, y, w, 2); hg.fillStyle = '#101010'; hg.fillRect(0, y, w, 2.5);
      const cut = (R() * w) | 0; g.fillRect(cut, y, 2, s); hg.fillRect(cut, y, 2, s);
      for (const x of [cut - 14, cut + 14]) for (const yy of [y + s * .25, y + s * .75]) { g.fillStyle = 'rgba(40,30,20,.6)'; g.beginPath(); g.arc((x + w) % w, yy, 1.8, 0, 7); g.fill() }
      if (R() < .4) { const kx = R() * w, ky = y + s * .5; g.strokeStyle = rgb(c, .5, .5); g.lineWidth = 1; for (let r = 2; r < 7; r += 1.6) { g.beginPath(); g.ellipse(kx, ky, r * 1.8, r, 0, 0, 7); g.stroke() } }
    }
  },
  rock(g, hg, w, c, R) {
    for (let i = 0; i < 220; i++) { const x = R() * w, y = R() * w, r = 10 + R() * 50, d = R() < .5; blob(g, w, x, y, r, rgb(c, d ? .72 : 1.2, .16)); blob(hg, w, x, y, r, d ? 'rgba(40,40,40,.3)' : 'rgba(220,220,220,.3)') }
    for (let i = 0; i < 90; i++) { const y = R() * w, x = R() * w, l = 30 + R() * 120; g.strokeStyle = rgb(c, .5, .35); g.lineWidth = .8 + R() * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (R() - .5) * 30); g.stroke(); hg.strokeStyle = 'rgba(0,0,0,.5)'; hg.lineWidth = 2; hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + l, y + (R() - .5) * 30); hg.stroke() }
    for (let i = 0; i < 6000; i++) { g.fillStyle = rgb(c, R() < .5 ? .7 : 1.25, .2); g.fillRect(R() * w, R() * w, 1.5, 1.5) }
  },
  ice(g, hg, w, c, R) {
    for (let i = 0; i < 140; i++) { const x = R() * w, y = R() * w, r = 20 + R() * 60; blob(g, w, x, y, r, R() < .5 ? 'rgba(255,255,255,.22)' : rgb(c, .82, .16)); blob(hg, w, x, y, r, 'rgba(160,160,160,.2)') }
    for (let i = 0; i < 70; i++) { let x = R() * w, y = R() * w; g.strokeStyle = 'rgba(255,255,255,.55)'; hg.strokeStyle = 'rgba(30,30,30,.6)'; g.lineWidth = hg.lineWidth = .8 + R(); g.beginPath(); hg.beginPath(); g.moveTo(x, y); hg.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - .5) * 40; y += (R() - .5) * 40; g.lineTo(x, y); hg.lineTo(x, y) } g.stroke(); hg.stroke() }
  },
};
function pebble(g, hg, w, x, y, r, R, base) {
  const a = R() * 3, sq = .55 + R() * .4, k = .75 + R() * .4;
  tiled(w, x, y, r + 2, (X, Y) => {
    g.fillStyle = 'rgba(60,40,25,.45)'; g.beginPath(); g.ellipse(X + r * .35, Y + r * .4, r, r * sq, a, 0, 7); g.fill();
    g.fillStyle = rgb(base, k); g.beginPath(); g.ellipse(X, Y, r, r * sq, a, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,245,225,.22)'; g.beginPath(); g.ellipse(X - r * .3, Y - r * .3, r * .45, r * .3 * sq, a, 0, 7); g.fill();
    const gr = hg.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(128,128,128,0)'); hg.fillStyle = gr; hg.beginPath(); hg.ellipse(X, Y, r, r * sq, a, 0, 7); hg.fill();
  });
}
const surfCache = new Map();
// kind: dirt | grass | stone | sand | snow | planks | rock | ice. base: [r,g,b] 0..255 (tinta media).
export function surface(T, kind, base, { size = 512, seed = 1, bump = 2 } = {}) {
  const key = kind + base.map(v => v | 0).join(',') + size + seed;
  if (surfCache.has(key)) return surfCache.get(key);
  const R = rng(seed * 7919 + kind.length), c = document.createElement('canvas'), h = document.createElement('canvas'); c.width = c.height = h.width = h.height = size;
  const g = c.getContext('2d'), hg = h.getContext('2d'); g.fillStyle = rgb(base); g.fillRect(0, 0, size, size); hg.fillStyle = '#808080'; hg.fillRect(0, 0, size, size);
  PAINT[kind](g, hg, size, base, R);
  const map = new T.CanvasTexture(c); map.wrapS = map.wrapT = T.RepeatWrapping; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  const out = { map, normalMap: normalFromHeight(T, h, bump), canvas: c };
  surfCache.set(key, out); return out;
}
// Sostituisce l'immagine di una texture già usata nella scena (anche nelle sue copie) con una superficie con rilievo,
// e aggiunge la normal map ai materiali che la usano. La tinta media resta quella di prima.
export function retexture(T, scene, tex, kind, { bump = 2, normalScale = .8, roughness = null, seed = 1 } = {}) {
  if (!tex?.source?.data) return null;
  const base = avgColor(tex.source.data) || [150, 150, 150], s = surface(T, kind, base, { bump, seed });
  const src = tex.source; src.data = s.canvas;
  // La nuova immagine può avere un'altra dimensione: le texture già caricate vanno rifatte da capo.
  const seen = new Set([tex]);
  scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.map?.source === src) seen.add(m.map) });
  for (const t of seen) { t.dispose(); t.needsUpdate = true }
  scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.map?.source === src && 'normalMap' in m && !m.normalMap) {
    const n = s.normalMap.clone(); n.repeat.copy(m.map.repeat); n.offset.copy(m.map.offset); n.rotation = m.map.rotation; n.center.copy(m.map.center); n.needsUpdate = true;
    m.normalMap = n; m.normalScale = new T.Vector2(normalScale, normalScale); if (roughness != null) m.roughness = roughness; m.needsUpdate = true;
  } });
  return s;
}

// Punti sparsi in una fascia (anello o rettangolo) che rispettano ok(x, z).
export function scatterPoints(seed, n, gen, ok = () => true, tries = 8) {
  const R = rng(seed), out = [];
  for (let t = 0; out.length < n && t < n * tries; t++) { const p = gen(R); if (ok(p.x, p.z)) out.push(p) }
  return out;
}
// Mette nella scena più modelli di un kit: specs = { nome: [{x,y,z,s,ry}] }. Restituisce il gruppo.
export function placeKit(T, kit, specs, opts = {}) {
  const g = new T.Group();
  for (const [name, places] of Object.entries(specs)) if (places.length) g.add(scatterModel(T, kit.get(name), places, opts));
  return g;
}

// Rilievo automatico: a ogni texture disegnata su canvas (legno, mattoni, pietre, pavimenti...) aggiunge una normal map
// ricavata dal disegno stesso, così i colori e i motivi restano quelli del gioco ma prendono luce e ombre vere.
// Salta i materiali trasparenti, luminosi o che hanno già una normal map. opts.skip(texture, material) per escluderne altri.
export function autoRelief(T, scene, { strength = 2.2, normalScale = .55, skip = null, maxSize = 1024 } = {}) {
  const made = new Map();
  scene.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m || !m.isMeshStandardMaterial || !m.map || m.normalMap || m.transparent || m.emissiveMap || m.alphaMap) continue;
      const src = m.map.source?.data;
      if (!src || !src.getContext || src.width > maxSize || src.height > maxSize || src.width < 16 || skip?.(m.map, m)) continue;
      let n = made.get(src);
      if (n === undefined) { try { n = normalFromHeight(T, src, strength * Math.max(1, src.width / 256)) } catch { n = null } made.set(src, n) }
      if (!n) continue;
      const t = n.clone(); t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; t.repeat.copy(m.map.repeat); t.offset.copy(m.map.offset); t.rotation = m.map.rotation; t.center.copy(m.map.center); t.needsUpdate = true;
      m.normalMap = t; m.normalScale = new T.Vector2(normalScale, normalScale); m.needsUpdate = true;
    }
  });
  return made.size;
}
// Ritocco unico per i minigiochi chiusi o fantasy: luce HDR + rilievo sulle texture del gioco.
export function dressScene(T, renderer, scene, env, intensity = .35, reliefOpts) {
  autoRelief(T, scene, reliefOpts);
  if (env) return useEnvironment(T, renderer, scene, env, intensity);
  return Promise.resolve();
}
