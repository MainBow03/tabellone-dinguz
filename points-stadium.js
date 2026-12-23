// Punti a non finire · Stadio Stellare 3D.
// Stadio a catino chiuso al tramonto: pista con scie colorate per ogni corsia, folla che esulta,
// torri faro, maxischermi, fuochi d'artificio e cerimonia sul podio. I ritratti dei personaggi
// restano livelli DOM proiettati (le immagini esterne non sono caricabili come texture WebGL).
import { useEnvironment } from './three-assets.js?v=2';

const MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
const LANE_W = 2.1, BASE_R = 17, STRAIGHT = 23;
const TRACK_LEN = 4 * STRAIGHT + 2 * Math.PI * BASE_R;

// Punto sulla pista: t = frazione del giro (0 = traguardo), l = corsie dal bordo interno.
// Tutte le corsie usano lo stesso parametro, così ogni corsia è esattamente un giro virtuale da 6 km.
export function trackPath(t, l) {
  t = ((t % 1) + 1) % 1;
  const radius = BASE_R + l * LANE_W;
  let d = t * TRACK_LEN;
  if (d < 2 * STRAIGHT) return [STRAIGHT - d, radius];
  d -= 2 * STRAIGHT;
  if (d < Math.PI * BASE_R) { const a = Math.PI / 2 + d / BASE_R; return [-STRAIGHT + Math.cos(a) * radius, Math.sin(a) * radius]; }
  d -= Math.PI * BASE_R;
  if (d < 2 * STRAIGHT) return [-STRAIGHT + d, -radius];
  d -= 2 * STRAIGHT;
  const a = -Math.PI / 2 + d / BASE_R;
  return [STRAIGHT + Math.cos(a) * radius, Math.sin(a) * radius];
}

function canvasTex(T, w, h, draw, { repeat = null, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const tex = new T.CanvasTexture(c);
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  if (repeat) { tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(...repeat); }
  tex.anisotropy = aniso;
  return tex;
}
const rng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// Fascia lungo la pista tra le corsie l1 e l2 (UV: u attraverso, v lungo il giro).
function bandGeometry(T, l1, l2, y, segs = 256, vRepeat = 1, t0 = 0, t1 = 1) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = t0 + (t1 - t0) * i / segs;
    for (const [k, l] of [[0, l1], [1, l2]]) { const p = trackPath(t, l); pos.push(p[0], y, p[1]); uv.push(k, t * vRepeat); }
    if (i < segs) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// Muro verticale lungo l'ovale a distanza l, da y0 a y1.
function wallGeometry(T, l, y0, y1, segs = 200) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const p = trackPath(i / segs, l);
    pos.push(p[0], y0, p[1], p[0], y1, p[1]); uv.push(i / segs, 0, i / segs, 1);
    if (i < segs) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function mergeGeometries(T, list) {
  const pos = [], nor = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    if (g !== g0) g.dispose(); g0.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
}

// Particelle (polvere, scintille, fuochi): un unico Points con pool fisso.
class Particles {
  constructor(T, scene, max, { additive = false, size = .5, tex }) {
    this.max = max; this.n = 0; this.T = T;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.age = new Float32Array(max); this.base = new Float32Array(max * 3); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(this.col, 3).setUsage(T.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.mesh = new T.Points(g, new T.PointsMaterial({ size, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, sizeAttenuation: true, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.userData.spFxSkip = true;
    scene.add(this.mesh);
  }
  spawn(x, y, z, vx, vy, vz, color, life, grav = 0, drag = 0) {
    let i = this.n < this.max ? this.n++ : (this.cursor = ((this.cursor || 0) + 1) % this.max);
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.base.set([color.r, color.g, color.b], i * 3);
    this.life[i] = life; this.age[i] = 0; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) continue;
      const k = i * 3, f = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k] *= f; this.vel[k + 1] = this.vel[k + 1] * f - this.grav[i] * dt; this.vel[k + 2] *= f;
      if (w !== i) {
        const j = w * 3;
        this.vel.copyWithin(j, k, k + 3); this.base.copyWithin(j, k, k + 3); this.pos.copyWithin(j, k, k + 3);
        this.life[w] = this.life[i]; this.age[w] = this.age[i]; this.grav[w] = this.grav[i]; this.drag[w] = this.drag[i];
      }
      const j = w * 3, a = 1 - this.age[w] / this.life[w], fade = Math.min(1, a * 2.2);
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.col[j] = this.base[j] * fade; this.col[j + 1] = this.base[j + 1] * fade; this.col[j + 2] = this.base[j + 2] * fade;
      w++;
    }
    this.n = w; this.cursor = 0;
    const g = this.mesh.geometry;
    g.setDrawRange(0, w); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
}

export function buildPointsStadium(T, { u, canvas, stage, ctx }) {
  const r0 = ctx.room(), n = r0.order.length, outer = BASE_R + n * LANE_W;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = u.renderer = new T.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(MOBILE ? 1.5 : 1.75, window.devicePixelRatio || 1));
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = u.scene = new T.Scene();
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .45;
  const camera = new T.PerspectiveCamera(MOBILE ? 50 : 44, 1, .3, 900);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---------- Cielo al tramonto, luci e nebbia ----------
  const sky = new T.Mesh(new T.SphereGeometry(520, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new T.Color(0x1d2f77) }, mid: { value: new T.Color(0x6f7fd0) }, hor: { value: new T.Color(0xffb27a) }, sun: { value: new T.Vector3(-.75, .12, -.65).normalize() } },
    vertexShader: 'varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top,mid,hor,sun;varying vec3 vDir;void main(){float h=clamp(vDir.y,-.2,1.);vec3 c=mix(hor,mid,smoothstep(.0,.22,h));c=mix(c,top,smoothstep(.2,.75,h));float s=max(0.,dot(vDir,sun));c+=vec3(1.,.62,.32)*(pow(s,9.)*.55+pow(s,300.)*2.2);if(h<0.)c=mix(c,vec3(.98,.66,.48),.6);gl_FragColor=vec4(c,1.);}'
  }));
  sky.userData.spFxSkip = true; sky.renderOrder = -10; scene.add(sky);
  scene.background = new T.Color(0x6f7fd0);
  scene.fog = new T.Fog(0xf0a882, 190, 470);
  scene.add(new T.HemisphereLight(0xcfe0ff, 0x5b6a3a, 1.35));
  const sun = new T.DirectionalLight(0xffd6a8, 2.6); sun.position.set(-60, 55, -45); scene.add(sun); scene.add(sun.target);
  const fill = new T.DirectionalLight(0x9fb6ff, .55); fill.position.set(40, 30, 50); scene.add(fill);
  useEnvironment(T, renderer, scene, 'sunset', .42);

  const mats = [];
  const std = (color, o = {}) => { const m = new T.MeshStandardMaterial({ color, roughness: .82, metalness: 0, ...o }); mats.push(m); return m; };
  const basic = (color, o = {}) => { const m = new T.MeshBasicMaterial({ color, ...o }); mats.push(m); return m; };
  function add(geo, mat, x = 0, y = 0, z = 0, parent = scene) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
  const unitBox = new T.BoxGeometry(1, 1, 1);
  const batches = new Map();
  function detailBox(w, h, d, m, x, y, z, ry = 0) { if (!batches.has(m)) batches.set(m, []); batches.get(m).push([w, h, d, x, y, z, ry]); }
  function flushBoxes() {
    const o = new T.Object3D();
    for (const [m, list] of batches) {
      const im = new T.InstancedMesh(unitBox, m, list.length);
      list.forEach(([w, h, d, x, y, z, ry], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(w, h, d); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.computeBoundingSphere(); scene.add(im);
    }
    batches.clear();
  }
  const glowTex = canvasTex(T, 128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,240,210,.65)'); gr.addColorStop(1, 'rgba(255,220,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const dotTex = canvasTex(T, 64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(.45, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  function label(text, { fg = '#fff', bg = '#163047', border = null, w = 512, h = 128, font = 64, radius = 26 } = {}) {
    const tex = canvasTex(T, w, h, g => { g.fillStyle = bg; roundRect(g, 4, 4, w - 8, h - 8, radius); g.fill(); if (border) { g.lineWidth = 8; g.strokeStyle = border; g.stroke(); } g.fillStyle = fg; g.font = `900 ${font}px Outfit, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2, w - 40); }, { aniso });
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: true, fog: false })); mats.push(s.material); return s;
  }
  function panel(text, w, h, { fg = '#fff7d4', bg = '#173b5c', font = 88, double = true } = {}) {
    const tex = canvasTex(T, 1024, Math.round(1024 * h / w), (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, bg); gr.addColorStop(1, '#0c1d33'); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd36b'; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10); g.fillStyle = fg; g.font = `900 ${font}px Outfit, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 4, W - 60); }, { aniso });
    return add(new T.PlaneGeometry(w, h), basic(0xffffff, { map: tex, side: double ? T.DoubleSide : T.FrontSide, toneMapped: false }));
  }

  // ---------- Terreno, prato interno e pista ----------
  const grassTex = canvasTex(T, 256, 256, (g, w, h) => { const R = rng(3); g.fillStyle = '#4f9a45'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${R() < .5 ? '30,80,30' : '140,200,100'},${.12 + R() * .12})`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 2 + R() * 4); } }, { repeat: [40, 40], aniso });
  const ground = add(new T.PlaneGeometry(1000, 1000), std(0xffffff, { map: grassTex, roughness: .95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.05;

  // Prato interno: righe falciate, campo, logo STAR PARTY.
  const minX = -STRAIGHT - BASE_R, maxX = STRAIGHT + BASE_R, minZ = -BASE_R, maxZ = BASE_R;
  const infieldTex = canvasTex(T, 2048, 1024, (g, W, H) => {
    const sx = W / (maxX - minX), sz = H / (maxZ - minZ), X = x => (x - minX) * sx, Z = z => (maxZ - z) * sz;
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#5fae52' : '#68b95a'; g.fillRect(i * W / 16, 0, W / 16 + 1, H); }
    const R = rng(9); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < .5 ? '40,90,40' : '170,220,120'},.1)`; g.fillRect(R() * W, R() * H, 2, 4); }
    g.strokeStyle = 'rgba(245,255,235,.92)'; g.lineWidth = 7;
    g.strokeRect(X(-26), Z(12), 52 * sx, 24 * sz); g.beginPath(); g.moveTo(X(0), Z(12)); g.lineTo(X(0), Z(-12)); g.stroke();
    g.beginPath(); g.ellipse(X(0), Z(0), 4.7 * sx, 4.7 * sz, 0, 0, Math.PI * 2); g.stroke();
    for (const s of [-1, 1]) { g.strokeRect(s < 0 ? X(-26) : X(20), Z(7), 6 * sx, 14 * sz); g.strokeRect(s < 0 ? X(-26) : X(23.5), Z(3), 2.5 * sx, 6 * sz); }
    g.save(); g.translate(X(0), Z(0)); g.fillStyle = 'rgba(255,240,170,.9)'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = (i % 2 ? 1.6 : 3.6) * sx; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.restore();
  }, { aniso });
  {
    const pts = []; for (let i = 0; i < 160; i++) { const p = trackPath(i / 160, -.62); pts.push(new T.Vector2(p[0], -p[1])); }
    const geo = new T.ShapeGeometry(new T.Shape(pts), 1); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - minX) / (maxX - minX); uv[i * 2 + 1] = 1 - (maxZ - p.getZ(i)) / (maxZ - minZ); }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    add(geo, std(0xffffff, { map: infieldTex, roughness: .92 }), 0, .02, 0);
  }
  // Pista: gomma rossa con corsie bianche disegnate nella texture.
  const trackTex = canvasTex(T, 512, 256, (g, W, H) => {
    const R = rng(5), lanes = n + .3, lw = W / lanes;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#c4583f' : '#cd6248'; g.fillRect((i + .15) * lw, 0, lw + 1, H); }
    g.fillStyle = '#b9533c'; g.fillRect(0, 0, .15 * lw, H); g.fillRect(W - .15 * lw, 0, .15 * lw, H);
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${R() < .5 ? '90,30,20' : '255,190,160'},${.08 + R() * .08})`; g.fillRect(R() * W, R() * H, 1.5, 1.5); }
    g.fillStyle = '#fff8ea'; for (let i = 0; i <= n; i++) g.fillRect((i + .15) * lw - 2.5, 0, 5, H);
  }, { repeat: [1, 30], aniso });
  trackTex.wrapS = T.ClampToEdgeWrapping;
  add(bandGeometry(T, -.15, n + .15, .05, 320, 30), std(0xffffff, { map: trackTex, roughness: .9 }));
  add(bandGeometry(T, -.62, -.15, .045, 256), std(0x5a7f86, { roughness: .85 }));
  add(bandGeometry(T, n + .15, n + 2.4, .04, 256), std(0x6d878e, { roughness: .85 }));
  add(bandGeometry(T, n + .2, n + .55, .06, 256), std(0x1f6f7d, { roughness: .7 }));
  // Cordolo interno.
  add(wallGeometry(T, -.62, .02, .32, 220), std(0xf2f5f7, { side: T.DoubleSide }));
  // Traguardo a scacchi su tutte le corsie.
  const checkTex = canvasTex(T, 64, 256, (g, W, H) => { const s = W / 4; for (let y = 0; y < H / s; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * s, y * s, s, s); } }, { srgb: true, aniso });
  checkTex.magFilter = T.NearestFilter;
  {
    const geo = new T.PlaneGeometry(1.1, n * LANE_W); geo.rotateX(-Math.PI / 2);
    const m = add(geo, std(0xffffff, { map: checkTex, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 }), STRAIGHT - .3, .075, BASE_R + n * LANE_W / 2);
    checkTex.repeat.set(1, n * 1.1); checkTex.wrapT = T.RepeatWrapping; m.userData.spFxShadow = true;
  }
  // Numeri di corsia dipinti dopo il traguardo.
  for (let i = 0; i < n; i++) {
    const p = trackPath(.014, i + .5);
    const tex = canvasTex(T, 128, 128, (g, W) => { g.fillStyle = 'rgba(255,248,232,.92)'; g.font = '900 104px Outfit, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), W / 2, W / 2 + 6); }, { aniso });
    const geo = new T.PlaneGeometry(1.6, 1.6); geo.rotateX(-Math.PI / 2);
    add(geo, basic(0xffffff, { map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), p[0], .08, p[1]);
  }
  // Distanze ogni 1.000 m: numero dipinto sulla corsia esterna e cartello.
  for (let k = 1; k < 6; k++) {
    const q = trackPath(k / 6, n + 1.35), lbl = label((k * 1000).toLocaleString('it-IT').replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' m', { bg: '#155a6c', border: '#9ff3d9', w: 384, h: 112, font: 58 });
    lbl.scale.set(4.2, 1.22, 1); lbl.position.set(q[0], 2.05, q[1]); scene.add(lbl);
    detailBox(.14, 1.5, .14, std(0x2b3e4f), q[0], .75, q[1]);
  }

  // ---------- Scie colorate: quanto ha corso ognuno ----------
  const trails = {};
  r0.order.forEach((id, i) => {
    const geo = bandGeometry(T, i + .2, i + .8, .085, 300);
    const col = new T.Color(ctx.color(id));
    const m = new T.Mesh(geo, basic(col, { transparent: true, opacity: .58, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.userData.spFxSkip = true; m.renderOrder = 2; geo.setDrawRange(0, 0); scene.add(m);
    trails[id] = { m, segs: 300 };
  });

  // ---------- Recinzione, cartelloni a bordo pista ----------
  const rail = std(0xd9e6ec, { metalness: .35, roughness: .4 }), steel = std(0x263e50, { metalness: .3, roughness: .55 });
  for (let i = 0; i < 96; i++) { const p = trackPath(i / 96, n + 2.3); detailBox(.12, 1.05, .12, steel, p[0], .52, p[1]); }
  add(bandGeometry(T, n + 2.25, n + 2.35, 1.05, 256), rail).material.side = T.DoubleSide;
  // Cartelloni pubblicitari LED tutto intorno.
  const adTex = canvasTex(T, 2048, 64, (g, W, H) => {
    const words = ['★ STAR PARTY', 'GRAN PREMIO STELLARE', 'PUNTI A NON FINIRE', '6.000 m', 'GO! GO! GO!', 'BOARD RUSH'], cols = ['#1aa3b8', '#f0a63b', '#7a5ad8', '#e8577f', '#25b37e', '#2f6fd6'];
    let x = 0, i = 0; g.font = '900 40px Outfit, Arial'; g.textBaseline = 'middle';
    while (x < W) { const wd = words[i % words.length], tw = g.measureText(wd).width + 60; g.fillStyle = cols[i % cols.length]; g.fillRect(x, 0, tw, H); g.fillStyle = '#fff'; g.fillText(wd, x + 30, H / 2 + 2); x += tw; i++; }
  }, { repeat: [3, 1], aniso });
  const adMat = basic(0xffffff, { map: adTex, side: T.DoubleSide, toneMapped: false });
  add(wallGeometry(T, n + 2.75, .1, .95, 240), adMat);

  // ---------- Catino delle tribune tutto intorno ----------
  const tiers = MOBILE ? 7 : 9, tierDepth = 1.25, tierRise = .66, bowlStart = n + 3.4, bowlL = k => bowlStart + k * tierDepth / LANE_W;
  const bowlTop = .9 + tiers * tierRise;
  {
    const pos = [], col = [], segs = 240, sectors = 14;
    const cA = new T.Color(0x167f8c), cB = new T.Color(0x1e4d75), cAisle = new T.Color(0xcfd8de), cTread = new T.Color(0xc6ced4);
    const quad = (a, b, c, d, color) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) col.push(color.r, color.g, color.b); };
    for (let k = 0; k < tiers; k++) {
      const l0 = bowlL(k), l1 = bowlL(k + 1), y0 = .9 + k * tierRise, y1 = y0 + tierRise;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs, sec = Math.floor(t0 * sectors), aisle = (i % Math.round(segs / sectors)) === 0;
        const a0 = trackPath(t0, l0), a1 = trackPath(t1, l0), b0 = trackPath(t0, l1), b1 = trackPath(t1, l1);
        const riser = aisle ? cAisle : (sec % 2 ? cA : cB);
        quad([a0[0], y0 - tierRise, a0[1]], [a1[0], y0 - tierRise, a1[1]], [a1[0], y0, a1[1]], [a0[0], y0, a0[1]], k === 0 ? new T.Color(0x24384c) : riser);
        quad([a0[0], y0, a0[1]], [a1[0], y0, a1[1]], [b1[0], y0, b1[1]], [b0[0], y0, b0[1]], aisle ? cAisle : cTread);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const bowl = add(g, std(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: .78 }));
    bowl.userData.spFxShadow = true; bowl.receiveShadow = true;
    // Muro esterno, anello del tetto e struttura.
    const lTop = bowlL(tiers);
    add(wallGeometry(T, lTop, 0, bowlTop + 3.2, 220), std(0x1b3550, { side: T.DoubleSide }));
    const roof = add(bandGeometry(T, lTop - 3.4 / LANE_W * 1.6, lTop + .3, bowlTop + 7.4, 220), std(0xe8eef5, { side: T.DoubleSide, roughness: .5, transparent: true, opacity: .55, depthWrite: false }));
    roof.userData.spFxShadow = true; roof.renderOrder = 3;
    add(bandGeometry(T, lTop - 3.4 / LANE_W * 1.6 - .06, lTop - 3.4 / LANE_W * 1.6 + .02, bowlTop + 7.3, 220), basic(0xfff1c4, { side: T.DoubleSide, toneMapped: false }));
    for (let i = 0; i < 44; i++) { const p = trackPath(i / 44, lTop + .1); detailBox(.42, bowlTop + 7.4, .42, steel, p[0], (bowlTop + 7.4) / 2, p[1]); }
  }
  // Folla: corpi e teste instanziati, salti animati nel vertex shader.
  const crowdTime = { value: 0 }, crowdHype = { value: .25 };
  {
    const places = [], R = rng(21), spacing = MOBILE ? 1.2 : .8;
    for (let k = 0; k < tiers; k++) {
      const l = bowlL(k) + tierDepth * .55 / LANE_W, y = .9 + k * tierRise, per = Math.floor((4 * STRAIGHT + 2 * Math.PI * (BASE_R + l * LANE_W)) / spacing);
      for (let i = 0; i < per; i++) { if (i % Math.round(per / 14) === 0 || R() < .1) continue; const p = trackPath((i + R() * .3) / per, l); places.push([p[0], y, p[1], R()]); }
    }
    const shirts = [0xf7cf70, 0xed82a1, 0x7bc7f4, 0xe5f0f3, 0x8a7ff0, 0x58bfa0, 0xff8a5c, 0x3c9be0, 0xfff07a], skins = [0xf6d3b3, 0xe0b08a, 0xb47c56, 0x7d5338, 0xffe0c8];
    const bodyG = mergeGeometries(T, [new T.CylinderGeometry(.24, .3, .62, 6).translate(0, .31, 0), new T.BoxGeometry(.66, .14, .14).translate(0, .52, 0)]);
    const headG = new T.IcosahedronGeometry(.2, 0).translate(0, .82, 0);
    const phase = new Float32Array(places.length);
    const make = (geo, palette) => {
      const m = std(0xffffff, { roughness: .9 });
      m.onBeforeCompile = sh => {
        sh.uniforms.uTime = crowdTime; sh.uniforms.uHype = crowdHype;
        sh.vertexShader = 'uniform float uTime;uniform float uHype;attribute float aPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat jumpK=step(1.-uHype,fract(aPhase*7.31));transformed.y+=max(0.,sin(uTime*(7.+aPhase*4.)+aPhase*40.))*(.08+.34*jumpK);');
      };
      m.customProgramCacheKey = () => 'pointsCrowd';
      const im = new T.InstancedMesh(geo, m, places.length), o = new T.Object3D(), c = new T.Color();
      places.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.y = Math.atan2(-x, -z); o.scale.setScalar(.92 + s * .2); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex(palette[Math.floor(s * 997) % palette.length])); phase[i] = s; });
      geo.setAttribute('aPhase', new T.InstancedBufferAttribute(phase, 1));
      im.userData.spFxShadow = true; im.computeBoundingSphere(); scene.add(im); return im;
    };
    make(bodyG, shirts); make(headG, skins);
  }

  // ---------- Torri faro e skyline ----------
  const lampMat = basic(0xfff3cf, { toneMapped: false }), beams = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = sx * (STRAIGHT + outer * .72 + 6), z = sz * (outer * .82 + 9), h = bowlTop + 22;
    detailBox(.9, h, .9, steel, x, h / 2, z);
    const head = new T.Group(); head.position.set(x, h + 1.2, z); head.lookAt(0, 0, 0); scene.add(head);
    add(new T.BoxGeometry(5.4, 3.2, .5), steel, 0, 0, -.3, head);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) add(new T.BoxGeometry(1.05, .78, .12), lampMat, (a - 1.5) * 1.25, (b - 1) * .95, 0, head);
    const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xfff0d0, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, opacity: .85 }));
    mats.push(glow.material); glow.scale.set(16, 16, 1); glow.position.copy(head.position); scene.add(glow);
    const len = Math.hypot(x, h, z) * .9, cone = new T.Mesh(new T.ConeGeometry(9, len, 24, 1, true), basic(0xfff1c8, { transparent: true, opacity: .045, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }));
    cone.geometry.translate(0, -len / 2, 0); cone.geometry.rotateX(-Math.PI / 2); cone.position.copy(head.position); cone.lookAt(0, 0, 0); cone.userData.spFxSkip = true; scene.add(cone); beams.push(cone);
  }
  {
    const winTex = canvasTex(T, 128, 256, (g, W, H) => { const R = rng(4); g.fillStyle = '#26345a'; g.fillRect(0, 0, W, H); for (let y = 8; y < H; y += 16) for (let x = 6; x < W; x += 14) { g.fillStyle = R() < .45 ? `rgba(255,${200 + R() * 40 | 0},140,.95)` : 'rgba(60,80,120,.8)'; g.fillRect(x, y, 8, 9); } }, { repeat: [1, 1], aniso });
    const bm = std(0xffffff, { map: winTex, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: .55, roughness: .6 });
    const R = rng(77);
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2 + R() * .05, rad = 175 + R() * 60, w = 10 + R() * 14, hh = 14 + R() * 46;
      const m = add(new T.BoxGeometry(w, hh, w * .8), bm, Math.cos(a) * rad * 1.25, hh / 2, Math.sin(a) * rad);
      m.rotation.y = -a; m.userData.spFxShadow = true;
    }
  }
  // Stelle nel cielo alto.
  {
    const R = rng(13), p = []; for (let i = 0; i < 380; i++) { const a = R() * Math.PI * 2, e = .35 + R() * 1.1; p.push(Math.cos(a) * Math.cos(e) * 480, Math.sin(e) * 480, Math.sin(a) * Math.cos(e) * 480); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    const st = new T.Points(g, new T.PointsMaterial({ size: 2.2, map: dotTex, transparent: true, opacity: .75, depthWrite: false, fog: false, sizeAttenuation: true, color: 0xfff6dd }));
    st.userData.spFxSkip = true; scene.add(st); mats.push(st.material);
  }

  // ---------- Portale del traguardo ----------
  const gateZ0 = BASE_R - 1.2, gateZ1 = outer + 1.4, gateMid = (gateZ0 + gateZ1) / 2, gateW = gateZ1 - gateZ0;
  for (const z of [gateZ0, gateZ1]) { detailBox(.7, 7.4, .7, steel, STRAIGHT - .3, 3.7, z); detailBox(1.3, .3, 1.3, steel, STRAIGHT - .3, .15, z); }
  detailBox(1.1, 1.8, gateW + .7, steel, STRAIGHT - .3, 7.6, gateMid);
  const gateBanner = panel('TRAGUARDO · 6.000 m', gateW, 1.55, { font: 120 });
  gateBanner.rotation.y = Math.PI / 2; gateBanner.position.set(STRAIGHT - .3 + .58, 7.6, gateMid);
  const gateBack = gateBanner.clone(); gateBack.rotation.y = -Math.PI / 2; gateBack.position.x = STRAIGHT - .3 - .58; scene.add(gateBack);
  const ledMat = basic(0xffd36b, { toneMapped: false });
  detailBox(.12, .12, gateW + .8, ledMat, STRAIGHT - .3 + .6, 6.66, gateMid); detailBox(.12, .12, gateW + .8, ledMat, STRAIGHT - .3 - .6, 6.66, gateMid);
  const ribbon = add(new T.BoxGeometry(.06, .14, gateW - .4), basic(0xff3d55), STRAIGHT - .3, 1.15, gateMid);

  // ---------- Maxischermi ----------
  const screens = [];
  function screen(x, z, rot, w = 24) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = aniso;
    const g = new T.Group(); g.position.set(x, bowlTop + 9.2, z); g.rotation.y = rot; scene.add(g);
    const h = w * 576 / 1024;
    add(new T.BoxGeometry(w + 1.2, h + 1.2, .8), steel, 0, 0, -.45, g);
    add(new T.PlaneGeometry(w, h), basic(0xffffff, { map: tex, toneMapped: false }), 0, 0, 0, g);
    const back = add(new T.PlaneGeometry(w, h), basic(0xffffff, { map: tex, toneMapped: false }), 0, 0, -.9, g); back.rotation.y = Math.PI;
    add(new T.BoxGeometry(w + 1.4, .35, 1), basic(0xffd36b, { toneMapped: false }), 0, h / 2 + .75, -.3, g);
    for (const dx of [-w / 3, w / 3]) add(new T.BoxGeometry(.7, 8, .7), steel, dx, -h / 2 - 4, -.6, g);
    screens.push({ g: c.getContext('2d'), tex });
  }
  const lTopX = STRAIGHT + BASE_R + bowlL(tiers) * LANE_W;
  screen(lTopX - 3, 0, -Math.PI / 2); screen(-lTopX + 3, 0, Math.PI / 2);
  screen(0, -(BASE_R + bowlL(tiers) * LANE_W) + 2, 0, 30);

  // ---------- Prato: panchine tecniche, porte ----------
  for (const s of [-1, 1]) {
    const x = s * 21.5;
    detailBox(.18, 2.4, .18, rail, x + s * 4.2, 1.2, -3.6); detailBox(.18, 2.4, .18, rail, x + s * 4.2, 1.2, 3.6); detailBox(.18, .18, 7.4, rail, x + s * 4.2, 2.4, 0);
  }

  flushBoxes();

  // ---------- Concorrenti ----------
  const portraitLayer = document.createElement('div'); portraitLayer.className = 'points-portraits'; portraitLayer.setAttribute('aria-hidden', 'true');
  canvas.parentElement.insertBefore(portraitLayer, canvas.parentElement.querySelector('.points-overlay')); u.portraitLayer = portraitLayer;
  const racers = {}, ringTex = canvasTex(T, 128, 128, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, W * .18, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.55, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
  const crownTex = canvasTex(T, 128, 128, (g, W) => { g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('👑', W / 2, W / 2 + 6); });
  r0.order.forEach((id, i) => {
    const q = r0.players[id], c = ctx.roster[q.char] || ctx.roster[0], col = new T.Color(ctx.color(id)), group = new T.Group(); scene.add(group);
    const disk = add(new T.CylinderGeometry(.78, .9, .16, 24), std(col, { emissive: col, emissiveIntensity: .35, roughness: .4 }), 0, .1, 0, group);
    disk.castShadow = true;
    const ringGeo = new T.PlaneGeometry(2.6, 2.6); ringGeo.rotateX(-Math.PI / 2);
    const ring = add(ringGeo, basic(col, { map: ringTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), 0, .12, 0, group);
    ring.userData.spFxSkip = true;
    const beam = add(new T.CylinderGeometry(.55, .9, 9, 18, 1, true), basic(col, { transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false }), 0, 4.5, 0, group);
    beam.userData.spFxSkip = true;
    const anchor = new T.Object3D(); anchor.position.y = 1.7; group.add(anchor);
    const tag = label(q.name, { bg: 'rgba(14,32,52,.92)', border: ctx.color(id), w: 512, h: 120, font: 60 }); tag.scale.set(3.9, .92, 1); tag.position.y = 4.15; tag.visible = false; group.add(tag);
    const crown = new T.Sprite(new T.SpriteMaterial({ map: crownTex, transparent: true, depthWrite: false })); mats.push(crown.material); crown.scale.set(1.5, 1.5, 1); crown.position.y = 3.95; crown.visible = false; group.add(crown);
    const portrait = document.createElement('div'); portrait.className = 'points-portrait'; portrait.style.setProperty('--ink', ctx.color(id));
    const fallback = document.createElement('span'); fallback.textContent = c.icon || '★';
    const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.draggable = false;
    const urls = [...new Set([c.img, c.marbleImg].filter(Boolean))]; let attempt = 0;
    img.onload = () => { if (!u.cancelled) portrait.classList.add('loaded'); };
    img.onerror = () => { portrait.classList.remove('loaded'); if (++attempt < urls.length) img.src = urls[attempt]; else img.remove(); };
    portrait.append(fallback, img); portraitLayer.append(portrait); if (urls.length) img.src = urls[0];
    racers[id] = { group, disk, ring, beam, anchor, tag, crown, portrait, col, lane: i + .5, last: null, speed: 0, dustAt: 0, hop: 0 };
  });

  // ---------- Cerimonia sul podio ----------
  const podium = {}, awardRank = {}, confetti = [];
  let spotTargets = [];
  if (stage === 'finished') {
    const rows = ctx.ranking(ctx.room()), heights = [3.4, 2.35, 1.6], xs = [0, -5, 5];
    rows.forEach((v, i) => { awardRank[v.id] = i; });
    const goldM = std(0xffc64d, { metalness: .65, roughness: .3 }), stageM = std(0x1e4d75, { roughness: .5 });
    add(new T.BoxGeometry(22, .6, 10), stageM, 0, .3, 0); add(new T.BoxGeometry(22.3, .12, 10.3), goldM, 0, .62, 0);
    const carpet = add(new T.BoxGeometry(3.2, .05, 13), std(0xb4233c, { roughness: .9 }), 0, .66, 8);
    carpet.userData.spFxShadow = true;
    for (let i = 0; i < Math.min(3, rows.length); i++) {
      const h = heights[i], x = xs[i], m = std([0xffc75d, 0xd4dee6, 0xd39668][i], { metalness: .45, roughness: .35 });
      add(new T.BoxGeometry(4.4, h, 4.1), m, x, .62 + h / 2, 0);
      const num = label(i + 1 + '°', { bg: '#1d3a58', border: ['#ffd36b', '#dfe8ef', '#e2a576'][i], w: 160, h: 120, font: 78, radius: 30 });
      num.scale.set(1.9, 1.42, 1); num.position.set(x, .62 + h / 2, 2.25); scene.add(num);
      podium[rows[i].id] = [x, .62 + h, 0];
    }
    rows.slice(3).forEach((v, i) => { const s = i % 2 ? 1 : -1, slot = Math.floor(i / 2); podium[v.id] = [s * (10.2 + slot * 2.9), .66, 1.5 - slot * 1.2]; });
    // Fondale, coppa gigante, colonne dorate.
    add(new T.BoxGeometry(22, 9, .5), std(0x173b58), 0, 4.5 + .6, -5.4);
    add(new T.BoxGeometry(21.4, 8.4, .12), std(0x194f72, { roughness: .4 }), 0, 4.5 + .6, -5.1);
    const head = panel('★  STAR PARTY CHAMPIONS  ★', 18, 2, { font: 104, double: false }); head.position.set(0, 8.4, -4.98);
    for (const s of [-1, 1]) { add(new T.CylinderGeometry(.45, .55, 9.6, 16), goldM, s * 10.6, 5.1, -5.1); add(new T.SphereGeometry(.8, 16, 12), basic(0xffe6a1, { toneMapped: false }), s * 10.6, 10.3, -5.1); }
    const cup = new T.Group(); cup.position.set(0, 9.8, -3.6); scene.add(cup);
    add(new T.CylinderGeometry(1.05, .42, 1.5, 24, 1, true), goldM, 0, .9, 0, cup).material.side = T.DoubleSide;
    add(new T.CylinderGeometry(.16, .2, .8, 12), goldM, 0, -.2, 0, cup); add(new T.CylinderGeometry(.75, .8, .3, 20), goldM, 0, -.65, 0, cup);
    for (const s of [-1, 1]) { const t = add(new T.TorusGeometry(.42, .1, 8, 18, Math.PI), goldM, s * 1.05, 1, 0, cup); t.rotation.z = s * Math.PI / 2; }
    u.cup = cup;
    const palette = [0xfad36f, 0x6ee6cc, 0xf091b8, 0x87baff, 0xfff0cc], cg = new T.PlaneGeometry(.2, .36);
    for (const c of palette) { const im = new T.InstancedMesh(cg, basic(c, { side: T.DoubleSide }), MOBILE ? 40 : 70); im.frustumCulled = false; im.userData.spFxShadow = true; scene.add(im); confetti.push(im); }
    // Occhi di bue che seguono il premiato.
    for (const s of [-1, 1]) {
      const g = new T.Mesh(new T.ConeGeometry(2.6, 22, 24, 1, true), basic(0xfff2c2, { transparent: true, opacity: .1, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }));
      g.geometry.translate(0, -11, 0); g.geometry.rotateX(-Math.PI / 2); g.position.set(s * 14, 18, 10); g.userData.spFxSkip = true; scene.add(g); spotTargets.push(g);
    }
    ribbon.visible = false;
  }

  // ---------- Effetti ----------
  const dust = new Particles(T, scene, MOBILE ? 160 : 260, { size: .55, tex: dotTex });
  const sparks = new Particles(T, scene, MOBILE ? 700 : 1400, { additive: true, size: .7, tex: dotTex });
  const tmpC = new T.Color(), dustC = new T.Color(0xd9a27e);
  function firework(x, y, z, hex, count = 70) {
    if (reduced) return;
    const c = new T.Color(hex), c2 = c.clone().lerp(new T.Color(0xffffff), .5);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.acos(2 * Math.random() - 1), sp = 9 + Math.random() * 5;
      sparks.spawn(x, y, z, Math.sin(e) * Math.cos(a) * sp, Math.cos(e) * sp, Math.sin(e) * Math.sin(a) * sp, i % 3 ? c : c2, 1.3 + Math.random() * .8, 6, 1.6);
    }
  }
  function burstAt(x, y, z, hex, count = 26) {
    if (reduced) return;
    const c = new T.Color(hex);
    for (let i = 0; i < count; i++) { const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4; sparks.spawn(x, y, z, Math.cos(a) * sp, 4 + Math.random() * 5, Math.sin(a) * sp, c, .9 + Math.random() * .5, 9, .8); }
  }
  const fwColors = [0xffd36b, 0x6ee6cc, 0xf091b8, 0x87baff, 0xff8a5c, 0xc9a3ff];
  const randomSkyPoint = () => { const a = Math.random() * Math.PI * 2, rad = outer + 18 + Math.random() * 25; return [Math.cos(a) * rad * 1.4, bowlTop + 16 + Math.random() * 14, Math.sin(a) * rad]; };

  // ---------- Popup "+punti" sopra il concorrente ----------
  const pop = document.createElement('div'); pop.className = 'points-pop'; portraitLayer.append(pop);
  let popKey = '';

  // ---------- Maxischermi: classifica live ----------
  let screenAt = -1;
  function drawScreens(rr, p, ranking) {
    for (const sc of screens) {
      const c = sc.g, W = 1024, H = 576, gr = c.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#1b3c58'); gr.addColorStop(1, '#09162d'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
      c.fillStyle = '#136e78'; c.fillRect(0, 0, W, 74);
      c.fillStyle = '#ff5b6e'; c.beginPath(); c.arc(38, 37, 11, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '900 34px Outfit, Arial'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('LIVE · CLASSIFICA', 62, 39);
      c.textAlign = 'right'; c.fillStyle = '#bff3e4'; c.font = '800 26px Outfit, Arial'; c.fillText('SFIDA ' + rr.round + ' · TRAGUARDO 60 PT', W - 24, 39);
      const rows = ranking.slice(0, 8), h = Math.min(60, Math.floor((H - 96) / Math.max(1, rows.length)));
      rows.forEach((v, i) => {
        const y = 86 + i * h, active = p.active?.id === v.id;
        c.fillStyle = active ? '#7a5c2b' : i === 0 && v.value > 0 ? '#4b4534' : i % 2 ? '#203b53' : '#294860'; c.fillRect(18, y, W - 36, h - 6);
        c.fillStyle = ctx.color(v.id); c.fillRect(18, y, 10, h - 6);
        const mid = y + (h - 6) / 2;
        c.textAlign = 'left'; c.fillStyle = i === 0 ? '#ffdc83' : '#c3d8e6'; c.font = '900 30px Outfit, Arial'; c.fillText(String(i + 1).padStart(2, '0'), 44, mid);
        c.fillStyle = '#fff'; c.font = '800 30px Outfit, Arial'; c.fillText(String(rr.players[v.id].name).slice(0, 22), 110, mid, 470);
        const bw = 220, bx = 600; c.fillStyle = '#0d2236'; c.fillRect(bx, mid - 7, bw, 14); c.fillStyle = ctx.color(v.id); c.fillRect(bx, mid - 7, bw * Math.min(1, v.raw / ctx.goal), 14);
        c.textAlign = 'right'; c.fillStyle = active ? '#ffdc75' : '#fff'; c.font = '900 34px Outfit, Arial'; c.fillText(v.value + ' PT', W - 34, mid);
      });
      sc.tex.needsUpdate = true;
    }
  }

  // ---------- Proiezione dei ritratti ----------
  const v3 = new T.Vector3(), vTop = new T.Vector3(), vBot = new T.Vector3(), camSpace = new T.Vector3();
  function project(id, el, worldH, extraY = 0) {
    const a = racers[id].anchor; a.getWorldPosition(v3); v3.y += extraY;
    camSpace.copy(v3).applyMatrix4(camera.matrixWorldInverse);
    vTop.copy(v3).setY(v3.y + worldH / 2).project(camera); vBot.copy(v3).setY(v3.y - worldH / 2).project(camera);
    const depth = -camSpace.z, c = v3.clone().project(camera), px = (c.x + 1) * u.w / 2, py = (1 - c.y) * u.h / 2;
    const height = Math.max(16, Math.min(u.h * .6, Math.abs(vBot.y - vTop.y) * u.h / 2));
    const visible = depth > 0 && c.z >= -1 && c.z <= 1 && px > -height && px < u.w + height && py > -height && py < u.h + height;
    return { visible, px, py, height, depth };
  }

  // ---------- Telecamera ----------
  const look = new T.Vector3(), desired = new T.Vector3(), target = new T.Vector3();
  let initialized = false, lastTs = 0, lastSlot = -2, goalBurstDone = false, nextFw = 0, introFw = 0;
  const tangent = (t, l) => { const a = trackPath(t, l), b = trackPath(t + .004, l); const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [dx / L, dz / L]; };
  canvas.classList.add('ready');

  function frame(ts) {
    if (u.cancelled || !canvas.isConnected) { ctx.dispose(); return; }
    const rr = ctx.room();
    if (!rr || rr.mode !== 'points') { ctx.dispose(); return; }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) { requestAnimationFrame(frame); return; }
    if (u.w !== w || u.h !== h) { u.w = w; u.h = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const rawDt = lastTs ? (ts - lastTs) / 1000 : .016, dt = Math.min(.06, rawDt), camDt = Math.min(.5, rawDt); lastTs = ts;
    const now = ctx.now(), p = ctx.presentation(rr, now, stage), t = ts / 1000;
    const narrow = w < h * 1.35, zoom = narrow ? 1.32 : 1;
    const ranking = ctx.liveRanking(rr, p, stage), leaderId = ranking[0];
    crowdTime.value = reduced ? 0 : t;
    let hype = .22;

    // Posizioni dei concorrenti.
    for (const id of rr.order) {
      const v = racers[id]; if (!v) continue;
      const value = p.values[id] || 0, active = p.active?.id === id;
      if (stage === 'finished') {
        const pos = podium[id] || [0, 0, 0], rank = awardRank[id] ?? 9;
        v.group.position.set(...pos); v.group.rotation.y = 0;
        v.anchor.position.y = 1.7 + (reduced ? 0 : Math.abs(Math.sin(t * (rank < 3 ? 3.2 : 5) + rank)) * (rank < 3 ? .22 : .55));
        v.tag.visible = rank < 3; v.tag.position.y = 4.05; v.crown.visible = rank === 0; v.crown.position.y = 4.95;
        v.beam.material.opacity = 0; v.ring.material.opacity = .7;
        continue;
      }
      const frac = Math.min(value, ctx.goal) / ctx.goal, xy = trackPath(frac, v.lane), dir = tangent(frac, v.lane);
      v.group.position.set(xy[0], .02, xy[1]); v.group.rotation.y = Math.atan2(dir[0], dir[1]);
      if (v.last !== null) v.speed = (value - v.last) / Math.max(.001, dt); v.last = value;
      const running = v.speed > .05 && !reduced;
      v.hop = running ? Math.abs(Math.sin(t * 13)) * .5 : Math.max(0, v.hop - dt * 3);
      v.anchor.position.y = 1.7 + v.hop + (!running && !reduced ? Math.sin(t * 2 + v.lane) * .05 : 0);
      if (running && ts - v.dustAt > 45) {
        v.dustAt = ts;
        for (let k = 0; k < 2; k++) dust.spawn(xy[0] - dir[0] * .6 + (Math.random() - .5) * .5, .25, xy[1] - dir[1] * .6 + (Math.random() - .5) * .5, -dir[0] * 1.2 + (Math.random() - .5), .9 + Math.random() * .8, -dir[1] * 1.2 + (Math.random() - .5), dustC, .75, 1.5, 1.5);
        sparks.spawn(xy[0], .5, xy[1], (Math.random() - .5) * 1.5, 1.2 + Math.random(), (Math.random() - .5) * 1.5, v.col, .6, 0, 1);
      }
      v.beam.material.opacity += ((active ? .22 : 0) - v.beam.material.opacity) * Math.min(1, dt * 6);
      v.ring.material.opacity = active ? .95 + Math.sin(t * 8) * .05 : .55;
      v.ring.scale.setScalar(active ? 1.2 + Math.sin(t * 6) * .08 : 1);
      v.tag.visible = active || (stage !== 'intro' && p.index >= p.sequence.length && id === leaderId);
      v.crown.visible = id === leaderId && Math.floor(value + .001) > 0;
      v.crown.position.y = v.tag.visible ? 5.15 : 4.1;
      const tr = trails[id]; tr.m.geometry.setDrawRange(0, Math.round(frac * tr.segs) * 6);
      if (active) hype = .75;
    }

    // Eventi dell'assegnazione punti: fuochi a fine scatto, grande festa al traguardo.
    if (stage === 'results' && p.sequence.length) {
      const slot = p.index;
      if (slot !== lastSlot) {
        const prev = p.sequence[lastSlot];
        if (prev && lastSlot >= 0 && racers[prev.id]) { const g = racers[prev.id].group.position; burstAt(g.x, 1.4, g.z, ctx.color(prev.id), 16 + prev.points * 3); }
        if (p.active && lastSlot !== -2) ctx.sfx?.('dash', 300);
        lastSlot = slot;
      }
      const winner = rr.pointLast?.winner;
      if (winner && !goalBurstDone && (p.values[winner] || 0) >= ctx.goal - .01) {
        goalBurstDone = true; ribbon.visible = false; ctx.sfx?.('finish', 600);
        for (let k = 0; k < 4; k++) setTimeout(() => { if (!u.cancelled) firework(STRAIGHT + (Math.random() - .5) * 18, bowlTop + 12 + Math.random() * 8, gateMid + (Math.random() - .5) * 20, fwColors[k % fwColors.length], 90); }, k * 380);
      }
      if (winner && goalBurstDone) hype = 1;
    }
    if (stage !== 'finished') ribbon.visible = !rr.order.some(id => (p.values[id] || 0) >= ctx.goal - .01);

    // Telecamera.
    if (stage === 'intro') {
      const span = Math.max(1, (rr.mini?.transitionEnd || now + 1) - (rr.mini?.transitionAt || now)), a = Math.max(0, Math.min(1, (now - (rr.mini?.transitionAt || now)) / span)), e = a * a * (3 - 2 * a);
      const ang = -Math.PI * .95 + e * Math.PI * 1.45, rad = (outer + 30 - 8 * e) * (narrow ? 1.12 : 1);
      desired.set(Math.cos(ang) * rad * 1.15, (36 - 10 * e) * zoom, Math.sin(ang) * rad);
      const st = trackPath(0, n / 2);
      target.set(st[0] * e * .35, 0, st[1] * e * .35);
      if (rr.round === 1 && a > .15 && ts > introFw) { introFw = ts + 900; firework(...randomSkyPoint(), fwColors[Math.floor(Math.random() * 6)], 60); }
      hype = .5;
    } else if (stage === 'results' && p.active && racers[p.active.id]) {
      const v = racers[p.active.id], frac = Math.min(p.values[p.active.id] || 0, ctx.goal) / ctx.goal, xy = trackPath(frac, v.lane), dir = tangent(frac, v.lane);
      const inward = trackPath(frac, v.lane - 3), nx = inward[0] - xy[0], nz = inward[1] - xy[1], nl = Math.hypot(nx, nz) || 1;
      desired.set(xy[0] + (nx / nl * 13.5 + dir[0] * 9.5) * zoom, 7.8 * zoom, xy[1] + (nz / nl * 13.5 + dir[1] * 9.5) * zoom);
      target.set(xy[0] - nx / nl * 1.5 + dir[0] * 1.5, 2.6, xy[1] - nz / nl * 1.5 + dir[1] * 1.5);
      // Popup dei punti.
      const key = rr.pointLast?.at + ':' + p.index;
      if (popKey !== key) { popKey = key; pop.textContent = '+' + p.active.points + ' PT'; pop.style.setProperty('--ink', ctx.color(p.active.id)); pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show'); }
    } else if (stage === 'results') {
      const lead = racers[leaderId], lp = lead ? lead.group.position : v3.set(0, 0, 0), done = p.index >= p.sequence.length;
      desired.set(lp.x * .25, (done ? 34 : 40) * zoom, (outer + (done ? 30 : 36)) * zoom);
      target.set(lp.x * .3, 0, lp.z * .2 - 8);
      if (done && rr.pointLast?.winner && ts > nextFw) { nextFw = ts + 650; firework(...randomSkyPoint(), fwColors[Math.floor(Math.random() * 6)], 80); }
    } else {
      const c = ctx.ceremony(rr, now);
      hype = c.celebrate ? 1 : .8;
      if (c.focus && podium[c.focus.id]) { const pos = podium[c.focus.id]; target.set(pos[0], pos[1] + 1.6, pos[2]); desired.set(pos[0] * 1.1 + 1.5, pos[1] + 4.8 * zoom, 11.5 * zoom); }
      else if (c.celebrate) { target.set(0, 3.2, 0); desired.set(Math.sin(t * .2) * 6, 11 * zoom, 27 * zoom); }
      else { const a = Math.min(1, c.age / 3400); target.set(0, 2.5, 0); desired.set(0, (40 - 26 * a) * zoom, (70 - 42 * a) * zoom); }
      if (!reduced) {
        for (let j = 0; j < confetti.length; j++) {
          const batch = confetti[j], o = new T.Object3D();
          for (let k = 0; k < batch.count; k++) {
            const seed = k * 17 + j * 43, prog = ((c.age * .00027 + seed * .071) % 1 + 1) % 1;
            o.position.set(((seed * 7.31) % 31) - 15.5 + Math.sin(t * 1.6 + seed) * .8, 15 - prog * 14, ((seed * 2.83) % 13) - 5 + Math.cos(t + seed) * .55);
            o.rotation.set(t * 2 + seed, t * 1.7 + seed * .3, t * 2.2); o.scale.setScalar(c.celebrate ? 1.25 : .85); o.updateMatrix(); batch.setMatrixAt(k, o.matrix);
          }
          batch.instanceMatrix.needsUpdate = true;
        }
        if (u.cup) u.cup.rotation.y = t * .6;
        if ((c.celebrate || c.focus) && ts > nextFw) { nextFw = ts + (c.celebrate ? 420 : 900); firework(...randomSkyPoint(), fwColors[Math.floor(Math.random() * 6)], c.celebrate ? 90 : 60); }
      }
      const fpos = c.focus && podium[c.focus.id];
      for (const s of spotTargets) s.lookAt(fpos ? fpos[0] : Math.sin(t + s.position.x) * 6, fpos ? fpos[1] : 1, fpos ? fpos[2] : 1);
    }
    crowdHype.value += (hype - crowdHype.value) * Math.min(1, dt * 2);

    if (!initialized || reduced) { camera.position.copy(desired); look.copy(target); initialized = true; }
    else { const k = 1 - Math.exp(-camDt * 2.6), k2 = 1 - Math.exp(-camDt * 3.6); camera.position.lerp(desired, k); look.lerp(target, k2); }
    camera.lookAt(look);
    for (const b of beams) b.material.opacity = .035 + Math.sin(t * .7 + b.position.x) * .01;

    dust.update(dt); sparks.update(dt);
    if (now - screenAt > 500 || screenAt < 0) { screenAt = now; drawScreens(rr, p, ranking.map(id => ({ id, raw: p.values[id] || 0, value: Math.floor((p.values[id] || 0) + .001) }))); }
    renderer.render(scene, camera);

    // Ritratti DOM.
    camera.updateMatrixWorld();
    const worldH = stage === 'finished' ? 3.4 : 3.2;
    for (const id of rr.order) {
      const v = racers[id]; if (!v) continue;
      const s = project(id, v.portrait, worldH);
      v.portrait.style.visibility = s.visible ? 'visible' : 'hidden';
      if (s.visible) { v.portrait.style.transform = `translate(${s.px}px,${s.py}px) translate(-50%,-50%)`; v.portrait.style.height = s.height + 'px'; v.portrait.style.width = s.height * 1.2 + 'px'; v.portrait.style.zIndex = String(Math.max(1, Math.round(1000 - s.depth * 3)) + (p.active?.id === id ? 500 : 0)); }
      v.portrait.classList.toggle('is-active', p.active?.id === id);
      v.portrait.classList.toggle('is-guest', stage === 'finished' && (awardRank[id] ?? 9) > 2);
      if (p.active?.id === id && stage === 'results') { const q = project(id, pop, 1, 3.4); pop.style.transform = `translate(${q.px}px,${q.py}px) translate(-50%,-100%)`; pop.style.visibility = q.visible ? 'visible' : 'hidden'; }
    }
    if (!p.active || stage !== 'results') pop.style.visibility = 'hidden';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
