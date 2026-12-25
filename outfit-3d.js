// Star Party · Costumi del negozio sugli omini 3D dei minigiochi.
// wearOutfit(T, { g, head }, outfit, opzioni) aggiunge cappello, aura e scia a un personaggio già costruito.
// Il modulo non importa three: usa la stessa istanza T del minigioco. Un solo ciclo di animazione
// condiviso muove eliche, aure e particelle delle scie, e si ferma da solo quando la scena sparisce.
import { outfitItem } from './shop-items.js?v=7';
import { buildHair } from './hair-3d.js?v=3';
import { dress, undress } from './clothes-3d.js?v=4';

const TAU = Math.PI * 2;
const caches = new WeakMap();
const live = new Set();
let raf = 0, lastT = 0;

function cache(T) {
  let c = caches.get(T);
  if (!c) { c = { geo: {}, mat: {}, tex: {} }; caches.set(T, c) }
  return c;
}
function geo(T, key, make) { let c = cache(T); return c.geo[key] || (c.geo[key] = make()) }
function mat(T, key, make) { let c = cache(T); return c.mat[key] || (c.mat[key] = make()) }
function std(T, color, o = {}) { return mat(T, 's' + color + JSON.stringify(o), () => new T.MeshStandardMaterial({ color, roughness: .55, ...o })) }
function glow(T, color, o = {}) { return mat(T, 'g' + color + JSON.stringify(o), () => new T.MeshBasicMaterial({ color, toneMapped: false, ...o })) }
function canvasTex(T, key, size, draw) {
  let c = cache(T); if (c.tex[key]) return c.tex[key];
  let cv = document.createElement('canvas'); cv.width = cv.height = size; draw(cv.getContext('2d'), size);
  let t = new T.CanvasTexture(cv); if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; return c.tex[key] = t;
}
function radial(T, key, stops) {
  return canvasTex(T, key, 128, (x, s) => { let g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, s, s) });
}
function mesh(T, g, m, x = 0, y = 0, z = 0, parent) {
  let o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.userData.outfit = true; if (parent) parent.add(o); return o;
}
function heartShape(T) {
  let s = new T.Shape(); s.moveTo(0, -.5); s.bezierCurveTo(-.15, -.32, -.62, -.12, -.55, .2); s.bezierCurveTo(-.48, .5, -.1, .52, 0, .25); s.bezierCurveTo(.1, .52, .48, .5, .55, .2); s.bezierCurveTo(.62, -.12, .15, -.32, 0, -.5); return s;
}

// ---------------------------------------------------------------------------------------------
// Cappelli. Misure in raggi della testa (1 = raggio), origine al centro della testa, davanti = -z.
// Si calzano sulla testa (il berretto o il casco del minigioco viene nascosto), come un cappello vero.
// ---------------------------------------------------------------------------------------------
const V2 = (T, pts) => pts.map(([x, y]) => new T.Vector2(x, y));
function lathe(T, key, pts, seg = 48) { return geo(T, key, () => { let g = new T.LatheGeometry(V2(T, pts), seg); g.computeVertexNormals(); return g }) }
// Piega una geometria verticale verso +x (amt alla punta), per punte morbide e corna.
function bent(g, amt, h0, h1, axis = 'x') { let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let t = Math.max(0, (p.getY(i) - h0) / (h1 - h0)); axis === 'x' ? p.setX(i, p.getX(i) + amt * t * t) : p.setZ(i, p.getZ(i) + amt * t * t) } g.computeVertexNormals(); return g }
// Rumore leggero sui vertici: pelliccia, pompon, piume.
function fluff(g, amt, seed = 1) { let p = g.attributes.position, v = { x: 0, y: 0, z: 0 }; for (let i = 0; i < p.count; i++) { v.x = p.getX(i); v.y = p.getY(i); v.z = p.getZ(i); let n = Math.sin(v.x * 23.1 + seed) * Math.sin(v.y * 19.7 + seed * 2) * Math.sin(v.z * 21.3 + seed * 3), l = Math.hypot(v.x, v.y, v.z) || 1, k = 1 + n * amt / l; p.setXYZ(i, v.x * k, v.y * k, v.z * k) } g.computeVertexNormals(); return g }
function fabric(T, color, o = {}) { return mat(T, 'f' + color + JSON.stringify(o), () => new T.MeshPhysicalMaterial({ color, roughness: .82, sheen: 1, sheenRoughness: .45, sheenColor: new T.Color(color).lerp(new T.Color('#ffffff'), .35), ...o })) }
function metal(T, color, o = {}) { return mat(T, 'm' + color + JSON.stringify(o), () => new T.MeshPhysicalMaterial({ color, metalness: .75, roughness: .28, clearcoat: .6, clearcoatRoughness: .2, emissive: new T.Color(color).multiplyScalar(.22), ...o })) }
const GOLD = '#f2b632';
function stripes(T, key, a, b, n = 10) { return canvasTex(T, key, 256, (x, s) => { x.fillStyle = a; x.fillRect(0, 0, s, s); x.fillStyle = b; for (let i = -n; i < n * 2; i++) { x.beginPath(); let w = s / n; x.moveTo(i * w, s); x.lineTo(i * w + w / 2, s); x.lineTo(i * w + w / 2 + s * .6, 0); x.lineTo(i * w + s * .6, 0); x.fill() } }) }

// Cappelli che non coprono la testa: sotto si vedono tutti i capelli.
const OPEN_HATS = new Set(['hat_halo', 'hat_flowers', 'hat_antlers', 'hat_bunny']);

const HATS = {
  hat_party(T, h) {
    let tex = stripes(T, 'partyStripes', '#ff4f9a', '#ffe14a', 6);
    let cone = mesh(T, lathe(T, 'partyCone', [[0, 2.05], [.09, 1.99], [.5, 1.2], [.93, .5], [.96, .45], [0, .45]], 40), mat(T, 'partyM', () => new T.MeshPhysicalMaterial({ map: tex, roughness: .35, clearcoat: .8, clearcoatRoughness: .15 })), 0, 0, 0, h);
    let pom = mesh(T, geo(T, 'partyPom', () => fluff(new T.SphereGeometry(.2, 32, 24), .05, 3)), fabric(T, '#ffffff'), 0, 2.08, 0, h);
    let tinsel = mesh(T, geo(T, 'partyTin', () => fluff(new T.TorusGeometry(.62, .07, 10, 48), .03, 5)), metal(T, '#5ad1ff', { roughness: .2 }), 0, .48, 0, h); tinsel.rotation.x = Math.PI / 2; tinsel.scale.setScalar(1.53);
    let str = mesh(T, geo(T, 'partyStr', () => new T.TorusGeometry(.98, .012, 4, 32, Math.PI * .9)), std(T, '#f4f4f4'), 0, -.05, 0, h); str.rotation.y = Math.PI / 2; str.rotation.z = -Math.PI * .95;
    h.rotation.z = .12; cone.userData.noShadowSelf = true; pom.castShadow = true;
  },
  hat_santa(T, h) {
    let red = fabric(T, '#c8102e'), fur = mat(T, 'furM', () => new T.MeshStandardMaterial({ color: '#fbfbf6', roughness: 1 }));
    mesh(T, geo(T, 'santaBody', () => bent(new T.LatheGeometry(V2(T, [[0, 1.95], [.12, 1.85], [.44, 1.3], [.82, .8], [.97, .5], [.96, .42], [0, .42]]), 40, 0, Math.PI * 2), -1.05, 1.0, 1.95)), red, 0, 0, 0, h);
    let band = mesh(T, geo(T, 'santaFur', () => fluff(new T.TorusGeometry(.98, .17, 14, 56), .07, 2)), fur, 0, .47, 0, h); band.rotation.x = Math.PI / 2;
    mesh(T, geo(T, 'santaPom2', () => fluff(new T.SphereGeometry(.24, 32, 24), .07, 7)), fur, -1.02, 1.72, 0, h);
    h.rotation.z = -.06;
  },
  hat_chef(T, h) {
    let w = mat(T, 'chefM', () => new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: .9, sheen: .6, sheenColor: new T.Color('#eef4ff') }));
    mesh(T, lathe(T, 'chefBand', [[.98, .36], [1.0, .4], [1.0, 1.0], [.97, 1.02], [.9, 1.0]], 48), w, 0, 0, 0, h);
    mesh(T, geo(T, 'chefTop', () => { let g = new T.LatheGeometry(V2(T, [[.9, 1.0], [1.12, 1.25], [1.25, 1.6], [1.12, 1.9], [.6, 2.05], [0, 2.08]]), 64); let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 9) * .05 * Math.min(1, (y - 1) * 2); p.setX(i, x * k); p.setZ(i, z * k) } g.computeVertexNormals(); return g }), w, 0, 0, 0, h);
    h.rotation.z = .05;
  },
  hat_propeller(T, h) {
    let cols = ['#e63946', '#ffd23a', '#2a8bd8', '#3aa85a'];
    for (let i = 0; i < 4; i++) mesh(T, geo(T, 'beanie' + i, () => new T.SphereGeometry(1.05, 24, 14, i * Math.PI / 2, Math.PI / 2, 0, Math.PI * .47)), fabric(T, cols[i]), 0, .02, 0, h);
    let vis = mesh(T, geo(T, 'beanieVisor', () => { let g = new T.CylinderGeometry(1.12, 1.12, .05, 32, 1, false, Math.PI * .7, Math.PI * .6); return g }), fabric(T, '#e63946'), 0, .12, 0, h); vis.rotation.y = Math.PI; vis.scale.set(1, 1, 1.25);
    mesh(T, geo(T, 'stem', () => new T.CylinderGeometry(.05, .07, .32, 10)), metal(T, '#c9ccd6'), 0, 1.18, 0, h);
    let p = new T.Group(); p.position.y = 1.36; h.add(p); p.userData.spin = 14;
    let blade = geo(T, 'blade2', () => { let s = new T.Shape(); s.moveTo(0, -.07); s.quadraticCurveTo(.5, -.16, .82, -.05); s.quadraticCurveTo(.86, .05, .8, .08); s.quadraticCurveTo(.5, .12, 0, .07); let g = new T.ExtrudeGeometry(s, { depth: .025, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 2 }); g.rotateX(Math.PI / 2); return g });
    for (let i = 0; i < 2; i++) { let b = mesh(T, blade, mat(T, 'bladeM' + i, () => new T.MeshPhysicalMaterial({ color: i ? '#2a8bd8' : '#e63946', roughness: .3, clearcoat: 1 })), 0, 0, 0, p); b.rotation.y = i * Math.PI; b.rotation.x = .18 * (i ? -1 : 1) }
    mesh(T, geo(T, 'knob2', () => new T.SphereGeometry(.09, 12, 10)), metal(T, GOLD), 0, .03, 0, p);
  },
  hat_antlers(T, h) {
    let band = fabric(T, '#7a1f2a'), horn = mat(T, 'antlerM', () => new T.MeshStandardMaterial({ color: '#8b5a2b', roughness: .75 }));
    let arc = mesh(T, geo(T, 'antArc', () => new T.TorusGeometry(1.02, .06, 10, 40, Math.PI)), band, 0, .08, .05, h); arc.rotation.y = 0;
    let main = geo(T, 'antMain', () => bent(new T.CylinderGeometry(.045, .085, 1.0, 10, 8).translate(0, .5, 0), .35, 0, 1)), tine = geo(T, 'antTine', () => bent(new T.CylinderGeometry(.03, .055, .48, 8, 5).translate(0, .24, 0), .12, 0, .48));
    for (let s of [-1, 1]) {
      let a = new T.Group(); a.position.set(s * .72, .78, .05); a.rotation.z = -s * .35; a.scale.x = s; h.add(a);
      mesh(T, main, horn, 0, 0, 0, a);
      for (let [y, rz, sc] of [[.35, -.9, 1], [.62, -.75, .85], [.82, .9, .7]]) { let t = mesh(T, tine, horn, .04 + y * y * .3, y, 0, a); t.rotation.z = rz; t.scale.setScalar(sc) }
      mesh(T, geo(T, 'bell', () => new T.SphereGeometry(.09, 12, 10)), metal(T, GOLD), 0, -.02, -.05, a);
    }
  },
  hat_bunny(T, h) {
    let w = mat(T, 'bunnyM', () => new T.MeshPhysicalMaterial({ color: '#fdfdfd', roughness: .95, sheen: 1, sheenRoughness: .3, sheenColor: new T.Color('#ffffff') })), pink = fabric(T, '#ffb3cf');
    mesh(T, geo(T, 'bunArc', () => new T.TorusGeometry(1.02, .055, 10, 40, Math.PI)), fabric(T, '#ff8fbf'), 0, .1, .05, h);
    let ear = geo(T, 'ear2', () => { let g = new T.SphereGeometry(.3, 24, 16); g.scale(1, 2.6, .38); g.translate(0, .78, 0); return bent(g, .12, .3, 1.55, 'z') });
    let inner = geo(T, 'earIn2', () => { let g = new T.SphereGeometry(.2, 20, 12); g.scale(1, 2.6, .25); g.translate(0, .8, -.06); return bent(g, .12, .3, 1.55, 'z') });
    for (let s of [-1, 1]) { let e = new T.Group(); e.position.set(s * .5, .75, .05); e.rotation.z = -s * .22; e.userData.flop = s; h.add(e); mesh(T, ear, w, 0, 0, 0, e); mesh(T, inner, pink, 0, 0, 0, e) }
  },
  hat_top(T, h) {
    let felt = mat(T, 'topFelt', () => new T.MeshPhysicalMaterial({ color: '#141418', roughness: .55, sheen: 1, sheenRoughness: .35, sheenColor: new T.Color('#4a4a60'), clearcoat: .25, clearcoatRoughness: .5 }));
    mesh(T, lathe(T, 'topHat', [[0, 1.95], [.88, 1.95], [.92, 1.92], [.95, 1.8], [.9, .9], [.92, .55], [1.25, .5], [1.48, .55], [1.53, .62], [1.5, .64], [1.22, .56], [.93, .58]], 56), felt, 0, 0, 0, h);
    mesh(T, lathe(T, 'topRibbon', [[.915, .6], [.928, .62], [.915, .9], [.9, .92]], 56), mat(T, 'satinRed', () => new T.MeshPhysicalMaterial({ color: '#9e0f22', roughness: .25, clearcoat: .8 })), 0, 0, 0, h);
    mesh(T, geo(T, 'topBuckle', () => new T.BoxGeometry(.22, .2, .05)), metal(T, GOLD), 0, .76, -.92, h);
    h.rotation.z = -.1; h.rotation.x = .05;
  },
  hat_witch(T, h) {
    let felt = mat(T, 'witchFelt', () => new T.MeshPhysicalMaterial({ color: '#3b1d5e', roughness: .85, sheen: 1, sheenRoughness: .5, sheenColor: new T.Color('#8a5ac8') }));
    mesh(T, geo(T, 'witchBrim2', () => { let g = new T.LatheGeometry(V2(T, [[.9, .52], [1.3, .48], [1.75, .52], [1.95, .62], [1.93, .66], [1.7, .58], [1.3, .55], [.9, .6]]), 64); let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x); p.setY(i, p.getY(i) + Math.sin(a * 3 + .5) * .08 * Math.max(0, r - 1)) } g.computeVertexNormals(); return g }), felt, 0, 0, 0, h);
    mesh(T, geo(T, 'witchCone2', () => bent(new T.LatheGeometry(V2(T, [[0, 3.0], [.05, 2.98], [.3, 2.1], [.62, 1.2], [.9, .55]]), 40), .85, 1.6, 3.0)), felt, 0, 0, 0, h);
    mesh(T, lathe(T, 'witchBand', [[.86, .62], [.88, .64], [.79, .9], [.77, .92]], 48), fabric(T, '#e08a1a'), 0, 0, 0, h);
    let buckle = mesh(T, geo(T, 'witchBuckle', () => { let s = new T.Shape(); s.moveTo(-.18, -.15); s.lineTo(.18, -.15); s.lineTo(.18, .15); s.lineTo(-.18, .15); s.lineTo(-.18, -.15); let hole = new T.Path(); hole.moveTo(-.1, -.08); hole.lineTo(-.1, .08); hole.lineTo(.1, .08); hole.lineTo(.1, -.08); hole.lineTo(-.1, -.08); s.holes.push(hole); return new T.ExtrudeGeometry(s, { depth: .04, bevelEnabled: false }) }), metal(T, GOLD), 0, .77, -.84, h); buckle.rotation.x = -.28;
    h.rotation.z = .06;
  },
  hat_pirate(T, h) {
    let felt = mat(T, 'pirFelt', () => new T.MeshPhysicalMaterial({ color: '#17141c', roughness: .8, sheen: 1, sheenRoughness: .5, sheenColor: new T.Color('#3a3450') }));
    mesh(T, lathe(T, 'pirCrown2', [[0, 1.38], [.55, 1.33], [.85, 1.12], [.95, .8], [.95, .5]], 48), felt, 0, 0, 0, h);
    // Tesa a tricorno: un disco piegato in su in tre punti (una punta davanti).
    let brimG = geo(T, 'tricorn2', () => { let g = new T.LatheGeometry(V2(T, [[.92, .5], [1.4, .5], [1.75, .52], [1.78, .58], [1.4, .56], [.92, .58]]), 72); let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), up = Math.pow(Math.max(0, Math.cos(3 * (a - Math.PI / 2) + Math.PI)), 0), k = Math.max(0, r - .95); let lift = (.5 + .5 * Math.cos(3 * (a + Math.PI / 2))); p.setY(i, p.getY(i) + (1 - lift) * k * 1.25); let pull = 1 - (1 - lift) * .24 * Math.min(1, k * 1.6); p.setX(i, x * pull); p.setZ(i, z * pull) } g.computeVertexNormals(); return g });
    mesh(T, brimG, felt, 0, 0, 0, h);
    let trim = mesh(T, brimG, metal(T, GOLD, { roughness: .35 }), 0, .012, 0, h); trim.scale.set(1.012, 1, 1.012); trim.visible = false;
    let skull = new T.Group(); skull.position.set(0, .95, -.93); skull.rotation.x = -.15; h.add(skull);
    let bone = std(T, '#f3ecd8', { roughness: .6 });
    mesh(T, geo(T, 'skull2', () => { let g = new T.SphereGeometry(.15, 16, 12); g.scale(1, 1.05, .6); return g }), bone, 0, .03, 0, skull);
    for (let s of [-1, 1]) { mesh(T, geo(T, 'socket', () => new T.SphereGeometry(.035, 8, 6)), std(T, '#17141c'), s * .055, .05, -.07, skull); let b = mesh(T, geo(T, 'bone2', () => new T.CapsuleGeometry(.025, .34, 4, 8)), bone, 0, -.06, .01, skull); b.rotation.z = Math.PI / 2 + s * .7 }
  },
  hat_viking(T, h) {
    let steel = metal(T, '#9aa6b4', { roughness: .35, clearcoat: .3 }), bronze = metal(T, '#b9803a', { roughness: .4 }), ivory = mat(T, 'ivory', () => new T.MeshPhysicalMaterial({ color: '#efe4c8', roughness: .45, clearcoat: .4 }));
    mesh(T, geo(T, 'vikHelm2', () => new T.SphereGeometry(1.08, 36, 18, 0, Math.PI * 2, 0, Math.PI * .56)), steel, 0, .02, 0, h);
    mesh(T, lathe(T, 'vikRim', [[1.05, .0], [1.12, .0], [1.12, .2], [1.05, .22]], 48), bronze, 0, 0, 0, h);
    let ridge = mesh(T, geo(T, 'vikRidge2', () => new T.TorusGeometry(1.09, .07, 8, 40, Math.PI)), bronze, 0, .05, 0, h); ridge.rotation.y = Math.PI / 2;
    let rivet = geo(T, 'rivet', () => new T.SphereGeometry(.05, 8, 6));
    for (let i = 0; i < 12; i++) { let a = i / 12 * Math.PI * 2; mesh(T, rivet, bronze, Math.sin(a) * 1.12, .11, Math.cos(a) * 1.12, h) }
    let nose = mesh(T, geo(T, 'vikNose2', () => new T.BoxGeometry(.16, .62, .07)), bronze, 0, -.18, -1.06, h); nose.rotation.x = .12;
    let hornG = geo(T, 'horn2', () => bent(new T.ConeGeometry(.24, 1.25, 20, 12).translate(0, .62, 0), .55, 0, 1.25));
    for (let s of [-1, 1]) { let o = mesh(T, hornG, ivory, s * .95, .35, 0, h); o.rotation.z = -s * 1.15; o.scale.x = s; mesh(T, geo(T, 'hornRing', () => new T.TorusGeometry(.24, .045, 8, 20)), bronze, s * 1.0, .37, 0, h).rotation.set(0, Math.PI / 2, -s * 1.15 + Math.PI / 2) }
  },
  hat_halo(T, h) {
    let r = new T.Group(); r.position.y = 1.45; h.add(r); r.userData.bob = 1.45;
    mesh(T, geo(T, 'halo2', () => new T.TorusGeometry(.72, .075, 14, 48)), glow(T, '#ffe680'), 0, 0, 0, r).rotation.x = Math.PI / 2;
    let gl = new T.Mesh(geo(T, 'haloGlow', () => new T.PlaneGeometry(2.4, 2.4)), mat(T, 'haloGlowM', () => new T.MeshBasicMaterial({ map: radial(T, 'haloTex', [[0, '#fff6c800'], [.42, '#fff6c800'], [.55, '#ffe680aa'], [.75, '#ffe68000']]), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })));
    gl.rotation.x = -Math.PI / 2; gl.userData.outfit = true; r.add(gl);
  },
  hat_crown(T, h) {
    let gold = metal(T, GOLD, { side: T.DoubleSide, roughness: .22 });
    // Fascia con cinque punte (i vertici in alto si alzano a punta).
    mesh(T, geo(T, 'crown2', () => { let g = new T.CylinderGeometry(.98, .92, .5, 80, 4, true); let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i), t = (y + .25) / .5; if (t > .3) { let a = Math.atan2(p.getZ(i), p.getX(i)) + Math.PI / 2, f = (a / (Math.PI * 2 / 5)) % 1, peak = 1 - Math.abs(((f + 1) % 1) * 2 - 1); p.setY(i, y + Math.pow(peak, 1.6) * .55 * (t - .3) / .7) } } g.translate(0, .78, 0); g.computeVertexNormals(); return g }), gold, 0, 0, 0, h);
    mesh(T, geo(T, 'crownVelvet2', () => new T.SphereGeometry(.9, 28, 14, 0, Math.PI * 2, 0, Math.PI * .5).scale(1, .55, 1).translate(0, .78, 0)), fabric(T, '#8e0f2e'), 0, 0, 0, h);
    let ermine = mesh(T, geo(T, 'ermine', () => fluff(new T.TorusGeometry(.97, .1, 12, 56), .04, 9)), mat(T, 'ermineM', () => new T.MeshStandardMaterial({ color: '#fbfaf4', roughness: 1 })), 0, .56, 0, h); ermine.rotation.x = Math.PI / 2;
    let ball = geo(T, 'pearl', () => new T.SphereGeometry(.075, 12, 10)), pearl = mat(T, 'pearlM', () => new T.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .15, clearcoat: 1, iridescence: .6 }));
    for (let i = 0; i < 5; i++) { let a = i / 5 * Math.PI * 2; mesh(T, ball, pearl, Math.sin(a) * .97, 1.6, -Math.cos(a) * .97, h) }
    let gem = geo(T, 'gem2', () => new T.OctahedronGeometry(.11, 1)), gemM = i => mat(T, 'gemM' + i, () => new T.MeshPhysicalMaterial({ color: ['#d1103a', '#1f6fe0', '#14a85a'][i], roughness: .05, metalness: 0, transmission: .2, clearcoat: 1, emissive: ['#5a0010', '#001a5a', '#00401a'][i] }));
    for (let i = 0; i < 5; i++) { let a = i / 5 * Math.PI * 2; let o = mesh(T, gem, gemM(i % 3), Math.sin(a) * .97, .86, -Math.cos(a) * .97, h); o.scale.set(1, 1.3, .6); o.rotation.y = -a }
    let cross = new T.Group(); cross.position.y = 1.32; h.add(cross);
    mesh(T, geo(T, 'orb', () => new T.SphereGeometry(.14, 16, 12)), gold, 0, 0, 0, cross);
    mesh(T, geo(T, 'crossV', () => new T.BoxGeometry(.05, .24, .05)), gold, 0, .22, 0, cross); mesh(T, geo(T, 'crossH', () => new T.BoxGeometry(.16, .05, .05)), gold, 0, .25, 0, cross);
    h.rotation.z = .06;
  },
  hat_beanie(T, h) {
    let knit = canvasTex(T, 'knit', 128, (x, s) => { x.fillStyle = '#d8323f'; x.fillRect(0, 0, s, s); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#b8222e' : '#e8505c'; x.fillRect(i * 8, 0, 4, s) } x.fillStyle = '#ffffff'; x.fillRect(0, 56, s, 16) });
    let wool = mat(T, 'beanieM', () => new T.MeshPhysicalMaterial({ map: knit, roughness: .95, sheen: 1, sheenRoughness: .5, sheenColor: new T.Color('#ffb0b8') }));
    mesh(T, lathe(T, 'beanieDome', [[0, 1.3], [.35, 1.27], [.72, 1.12], [.98, .78], [1.07, .4], [1.08, .2]], 48), wool, 0, 0, 0, h);
    let cuff = mat(T, 'beanieCuff', () => new T.MeshPhysicalMaterial({ color: '#c42a36', roughness: 1, sheen: 1, sheenColor: new T.Color('#ff9aa4') }));
    mesh(T, geo(T, 'beanieCuffG', () => fluff(new T.CylinderGeometry(1.13, 1.12, .42, 56, 4, true), .015, 3)), cuff, 0, .27, 0, h).material.side = T.DoubleSide;
    mesh(T, geo(T, 'beaniePom', () => fluff(new T.IcosahedronGeometry(.3, 3), .06, 5)), mat(T, 'pomW', () => new T.MeshStandardMaterial({ color: '#fdfdfd', roughness: 1 })), 0, 1.42, 0, h);
  },
  hat_cowboy(T, h) {
    let leather = mat(T, 'cowM', () => new T.MeshPhysicalMaterial({ color: '#8a5a2e', roughness: .7, sheen: .6, sheenColor: new T.Color('#d8a26a') }));
    mesh(T, geo(T, 'cowBrim', () => { let g = new T.LatheGeometry(V2(T, [[.9, .5], [1.4, .46], [1.85, .52], [1.9, .58], [1.4, .53], [.9, .58]]), 64); let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), side = Math.abs(x) / (r || 1); p.setY(i, p.getY(i) + Math.pow(side, 3) * Math.max(0, r - 1) * .55 - Math.pow(Math.abs(z) / (r || 1), 4) * Math.max(0, r - 1) * .08) } g.computeVertexNormals(); return g }), leather, 0, 0, 0, h).material.side = T.DoubleSide;
    mesh(T, geo(T, 'cowCrown', () => { let g = new T.LatheGeometry(V2(T, [[0, 1.45], [.5, 1.5], [.82, 1.4], [.9, 1.0], [.92, .55]]), 48); let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i); if (y > 1.2) p.setY(i, y - Math.exp(-x * x * 18) * .22) } g.computeVertexNormals(); return g }), leather, 0, 0, 0, h);
    mesh(T, lathe(T, 'cowBand', [[.92, .56], [.94, .58], [.93, .76], [.91, .78]], 48), fabric(T, '#2a1a10'), 0, 0, 0, h);
    h.rotation.x = .08;
  },
  hat_flowers(T, h) {
    let leaf = fabric(T, '#3f9a3a'), cols = ['#ff6fa8', '#ffd23a', '#ffffff', '#b98bff', '#ff8a3a'];
    mesh(T, geo(T, 'flowRing', () => new T.TorusGeometry(1.0, .06, 8, 48)), leaf, 0, .55, 0, h).rotation.x = Math.PI / 2;
    let pet = geo(T, 'flowPetal', () => { let g = new T.SphereGeometry(.11, 10, 8); g.scale(1, .35, .6); g.translate(.1, 0, 0); return g }), mid = geo(T, 'flowMid', () => new T.SphereGeometry(.07, 10, 8));
    for (let i = 0; i < 9; i++) {
      let a = i / 9 * TAU, fg = new T.Group(); fg.position.set(Math.sin(a) * 1.02, .6 + (i % 2) * .05, -Math.cos(a) * 1.02); fg.rotation.set(-.5 * Math.cos(a), -a, .5 * Math.sin(a)); h.add(fg);
      for (let k = 0; k < 5; k++) mesh(T, pet, fabric(T, cols[i % 5]), 0, 0, 0, fg).rotation.y = k / 5 * TAU;
      mesh(T, mid, fabric(T, i % 5 === 1 ? '#ff8a3a' : '#ffd23a'), 0, .03, 0, fg);
      let lf = mesh(T, geo(T, 'flowLeaf', () => { let g = new T.SphereGeometry(.1, 8, 6); g.scale(1.6, .25, .7); return g }), leaf, Math.sin(a + .17) * 1.05, .52, -Math.cos(a + .17) * 1.05, h); lf.rotation.y = -a;
    }
  },
  hat_eggshell(T, h) {
    let shell = mat(T, 'eggShellM', () => new T.MeshPhysicalMaterial({ color: '#fbf4e4', roughness: .45, clearcoat: .4, side: T.DoubleSide }));
    mesh(T, geo(T, 'eggShellG', () => { let pts = []; for (let i = 0; i <= 20; i++) { let t = i / 20, a = t * Math.PI * .5; pts.push(new T.Vector2(Math.sin(a) * 1.12 + .001, Math.cos(a) * 1.35 + .35)) } let g = new T.LatheGeometry(pts.reverse(), 64, 0, TAU); let p = g.attributes.position;
      // bordo spezzato a zig-zag
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(x, z); if (y < .55) p.setY(i, Math.max(y, .42 + Math.abs(((a * 7 / Math.PI) % 2 + 2) % 2 - 1) * .22)) } g.computeVertexNormals(); return g }), shell, 0, 0, 0, h);
    let crack = mat(T, 'eggCrack', () => new T.MeshBasicMaterial({ color: '#c9b48a' }));
    for (let i = 0; i < 3; i++) { let a = i * 2.1 + .4, c = mesh(T, geo(T, 'crackG', () => new T.BoxGeometry(.03, .35, .02)), crack, Math.sin(a) * 1.07, 1.0, Math.cos(a) * 1.07, h); c.rotation.set(0, a, .5) }
    h.rotation.z = -.12;
  },
  hat_grad(T, h) {
    let blk = mat(T, 'gradM', () => new T.MeshPhysicalMaterial({ color: '#16161c', roughness: .6, sheen: .6, sheenColor: new T.Color('#55556a') }));
    mesh(T, lathe(T, 'gradCap', [[0, .95], [.95, .95], [1.04, .7], [1.06, .4], [1.02, .35]], 48), blk, 0, 0, 0, h);
    let board = mesh(T, geo(T, 'gradBoard', () => new T.BoxGeometry(2.3, .08, 2.3)), blk, 0, 1.0, 0, h); board.rotation.y = Math.PI / 4;
    mesh(T, geo(T, 'gradBtn', () => new T.CylinderGeometry(.08, .08, .05, 12)), metal(T, GOLD), 0, 1.06, 0, h);
    let tas = new T.Group(); tas.position.set(0, 1.06, 0); h.add(tas); tas.userData.sway = 1;
    let cord = mesh(T, geo(T, 'gradCord', () => new T.CylinderGeometry(.02, .02, 1.0, 6).translate(.5, 0, 0).rotateZ(0)), metal(T, GOLD), 0, 0, 0, tas); cord.rotation.y = .5;
    let hang = mesh(T, geo(T, 'gradHang', () => new T.CylinderGeometry(.06, .1, .5, 10).translate(0, -.25, 0)), metal(T, GOLD), Math.cos(.5) * 1.0, 0, -Math.sin(.5) * 1.0, tas);
  }
};

// ---------------------------------------------------------------------------------------------
// Aure (ai piedi, in unità del personaggio: 1 ≈ altezza della testa dal suolo / 1.7)
// ---------------------------------------------------------------------------------------------
function disc(T, key, stops, size) {
  let m = new T.Mesh(geo(T, 'disc', () => new T.PlaneGeometry(1, 1)), mat(T, 'discM' + key, () => new T.MeshBasicMaterial({ map: radial(T, 'disc' + key, stops), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })));
  m.rotation.x = -Math.PI / 2; m.scale.set(size, size, 1); m.userData.outfit = true; m.renderOrder = 2; return m;
}
const AURAS = {
  aura_gold(T, a) {
    a.add(disc(T, 'gold', [[0, '#ffe68088'], [.55, '#ffc93a44'], [1, '#ffc93a00']], 2.2));
    let ring = new T.Group(); a.add(ring); ring.userData.spin = 1.4;
    mesh(T, geo(T, 'auraRing', () => new T.TorusGeometry(.82, .035, 6, 48)), glow(T, '#ffd23a'), 0, .04, 0, ring).rotation.x = Math.PI / 2;
    let st = geo(T, 'auraStar', () => new T.OctahedronGeometry(.1, 0));
    for (let i = 0; i < 8; i++) { let o = mesh(T, st, glow(T, '#fff1a8'), Math.cos(i / 8 * TAU) * .82, .1, Math.sin(i / 8 * TAU) * .82, ring); o.castShadow = false; o.userData.twinkle = i }
  },
  aura_frost(T, a) {
    a.add(disc(T, 'frost', [[0, '#c8f4ff99'], [.6, '#6fd6ff44'], [1, '#6fd6ff00']], 2.3));
    let ring = new T.Group(); a.add(ring); ring.userData.spin = -.5;
    let ice = mat(T, 'iceM', () => new T.MeshStandardMaterial({ color: '#cff5ff', emissive: '#3aa8ff', emissiveIntensity: .45, transparent: true, opacity: .8, roughness: .1, metalness: .1 })), cone = geo(T, 'shard', () => new T.ConeGeometry(.09, .45, 5));
    for (let i = 0; i < 7; i++) { let ang = i / 7 * TAU, o = mesh(T, cone, ice, Math.cos(ang) * .8, .2, Math.sin(ang) * .8, ring); o.rotation.z = Math.cos(ang) * -.3; o.rotation.x = Math.sin(ang) * .3; o.scale.y = .7 + (i % 3) * .3 }
  },
  aura_orbit(T, a) {
    let orb = new T.Group(); orb.position.y = 1.0; orb.rotation.x = .35; a.add(orb); orb.userData.spin = 2.4;
    let st = geo(T, 'orbStar', () => new T.OctahedronGeometry(.13, 0)), dot = geo(T, 'orbDot', () => new T.SphereGeometry(.05, 6, 5));
    for (let i = 0; i < 3; i++) {
      let ang = i / 3 * TAU, c = ['#ffe14a', '#ff8ad8', '#7fe6ff'][i];
      let o = mesh(T, st, glow(T, c), Math.cos(ang) * .85, 0, Math.sin(ang) * .85, orb); o.castShadow = false; o.userData.spinSelf = 3;
      for (let j = 1; j <= 3; j++) { let b = ang - j * .16, d = mesh(T, dot, glow(T, c, { transparent: true, opacity: .7 - j * .17 }), Math.cos(b) * .85, 0, Math.sin(b) * .85, orb); d.castShadow = false; d.scale.setScalar(1 - j * .2) }
    }
  },
  aura_flame(T, a) {
    a.add(disc(T, 'flame', [[0, '#ffb34a99'], [.5, '#ff5a1a55'], [1, '#ff2a0000']], 2.4));
    let ring = new T.Group(); a.add(ring); ring.userData.spin = .9;
    let cone = geo(T, 'flameCone', () => new T.ConeGeometry(.13, .55, 7)), outer = mat(T, 'flameM', () => new T.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })), inner = mat(T, 'flameM2', () => new T.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    for (let i = 0; i < 12; i++) { let ang = i / 12 * TAU, f = new T.Group(); f.position.set(Math.cos(ang) * .82, .22, Math.sin(ang) * .82); ring.add(f); f.userData.flicker = i; let o = mesh(T, cone, outer, 0, 0, 0, f); o.castShadow = false; let p = mesh(T, cone, inner, 0, -.08, 0, f); p.scale.setScalar(.55); p.castShadow = false }
  },
  aura_galaxy(T, a) {
    let tex = canvasTex(T, 'galaxy', 256, (x, s) => {
      let c = s / 2; x.translate(c, c);
      let g = x.createRadialGradient(0, 0, 0, 0, 0, c); g.addColorStop(0, '#ffffffcc'); g.addColorStop(.15, '#c88bff99'); g.addColorStop(.6, '#3a2aa833'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(-c, -c, s, s);
      for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 160; i++) {
        let t = i / 160, ang = arm / 3 * TAU + t * 4.2, r = t * c * .95, jit = (Math.sin(i * 12.9898 + arm * 78.233) * 43758.5453 % 1) * 10;
        x.fillStyle = ['#ffffff', '#ff8ad8', '#7fe6ff', '#c88bff'][i % 4]; x.globalAlpha = .9 - t * .6;
        x.beginPath(); x.arc(Math.cos(ang) * r + jit * .4, Math.sin(ang) * r + jit * .4, 1.2 + (1 - t) * 2.5, 0, TAU); x.fill();
      }
    });
    let d = new T.Mesh(geo(T, 'disc', () => new T.PlaneGeometry(1, 1)), mat(T, 'galaxyM', () => new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })));
    d.rotation.x = -Math.PI / 2; d.scale.set(2.6, 2.6, 1); d.position.y = .03; d.renderOrder = 2; d.userData.outfit = true;
    let spin = new T.Group(); spin.userData.spin = -.8; spin.add(d); a.add(spin);
    let st = geo(T, 'galStar', () => new T.OctahedronGeometry(.06, 0));
    for (let i = 0; i < 6; i++) { let o = mesh(T, st, glow(T, '#ffffff'), Math.cos(i) * (.4 + i * .12), .4 + (i % 3) * .35, Math.sin(i) * (.4 + i * .12), spin); o.castShadow = false; o.userData.twinkle = i }
  },
  // Petali di ciliegio che salgono girando
  aura_sakura(T, a) {
    a.add(disc(T, 'sakura', [[0, '#ffd6e688'], [.6, '#ff8fb844'], [1, '#ff8fb800']], 2.2));
    let ring = new T.Group(); a.add(ring); ring.userData.spin = .7;
    let pet = geo(T, 'sakPet', () => { let g = new T.SphereGeometry(.09, 10, 6); g.scale(1, .2, .7); return g });
    for (let i = 0; i < 14; i++) { let ang = i / 14 * TAU, o = mesh(T, pet, fabric(T, i % 3 ? '#ffb3cf' : '#ffffff'), Math.cos(ang) * (.7 + (i % 3) * .12), 0, Math.sin(ang) * (.7 + (i % 3) * .12), ring); o.castShadow = false; o.rotation.set(i, i * 2, 0); o.userData.rise = { y0: .05, h: 1.6, s: .35, p: i / 14, sc: 1 }; o.userData.spinSelf = 2 }
  },
  // Bolle tossiche verdi che salgono e scoppiano
  aura_toxic(T, a) {
    a.add(disc(T, 'toxic', [[0, '#9dff5aaa'], [.55, '#3fd12a55'], [1, '#1f8a1a00']], 2.2));
    let bub = geo(T, 'toxBub', () => new T.SphereGeometry(.09, 12, 8)), bm = glow(T, '#8dff4a', { transparent: true, opacity: .75 });
    for (let i = 0; i < 12; i++) { let ang = i * 2.4, r = .35 + (i % 4) * .15, o = mesh(T, bub, bm, Math.cos(ang) * r, 0, Math.sin(ang) * r, a); o.castShadow = false; o.userData.rise = { y0: .05, h: 1.1, s: .55 + (i % 3) * .15, p: i / 12, sc: .7 + (i % 3) * .35 } }
  },
  // Cuoricini che salgono intorno
  aura_love(T, a) {
    a.add(disc(T, 'love', [[0, '#ffc2dc99'], [.6, '#ff5a9a44'], [1, '#ff5a9a00']], 2.2));
    let ring = new T.Group(); a.add(ring); ring.userData.spin = .6;
    let hg = geo(T, 'loveHeart', () => { let g = new T.ExtrudeGeometry(heartShape(T), { depth: .1, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 }); g.scale(.22, .22, .22); g.rotateZ(Math.PI); g.center(); return g });
    for (let i = 0; i < 9; i++) { let ang = i / 9 * TAU, o = mesh(T, hg, std(T, i % 3 ? '#ff4f8f' : '#ff9ac4', { emissive: '#7a1038', roughness: .35 }), Math.cos(ang) * .78, 0, Math.sin(ang) * .78, ring); o.castShadow = false; o.userData.rise = { y0: .08, h: 1.4, s: .4, p: (i * 4 % 9) / 9, sc: .8 + (i % 3) * .2 }; o.userData.spinSelf = 1.5 }
  },
  // Cerchio magico con rune che gira e scintille viola
  aura_magic(T, a) {
    let tex = canvasTex(T, 'magicCircle', 512, (x, s) => {
      let c = s / 2; x.translate(c, c); x.strokeStyle = '#d9b3ff'; x.fillStyle = '#d9b3ff'; x.shadowColor = '#a05aff'; x.shadowBlur = 12;
      for (let [r, w] of [[.96, 6], [.86, 3], [.62, 4], [.54, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, c * r, 0, TAU); x.stroke() }
      x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 6; i++) { let ang = i * TAU * 2 / 6 - Math.PI / 2, rr = c * .6; i ? x.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr) : x.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr) } x.stroke();
      x.beginPath(); for (let i = 0; i <= 6; i++) { let ang = (i * 2 + 1) * TAU / 6 - Math.PI / 2, rr = c * .6; i ? x.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr) : x.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr) } x.stroke();
      x.font = 'bold ' + Math.round(c * .09) + 'px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      let runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒ';
      for (let i = 0; i < 18; i++) { let ang = i / 18 * TAU; x.save(); x.rotate(ang); x.fillText(runes[i], 0, -c * .91); x.restore() }
    });
    let d = new T.Mesh(geo(T, 'disc', () => new T.PlaneGeometry(1, 1)), mat(T, 'magicM', () => new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })));
    d.rotation.x = -Math.PI / 2; d.scale.set(2.1, 2.1, 1); d.position.y = .03; d.renderOrder = 2; d.userData.outfit = true;
    let spin = new T.Group(); spin.userData.spin = .5; spin.add(d); a.add(spin);
    a.add(disc(T, 'magic', [[0, '#b77bff66'], [.7, '#7a3aff22'], [1, '#7a3aff00']], 2.4));
    let sp = geo(T, 'magicSpark', () => new T.OctahedronGeometry(.05, 0));
    for (let i = 0; i < 10; i++) { let ang = i * 2.39, r = .45 + (i % 3) * .17, o = mesh(T, sp, glow(T, i % 2 ? '#e6ccff' : '#b77bff'), Math.cos(ang) * r, 0, Math.sin(ang) * r, a); o.castShadow = false; o.userData.rise = { y0: .05, h: 1.3, s: .5 + (i % 4) * .1, p: i / 10, sc: 1 } }
  },
  // Anello elettrico che scatta
  aura_storm(T, a) {
    a.add(disc(T, 'storm', [[0, '#bfe9ffaa'], [.5, '#5aa8ff55'], [1, '#3a5aff00']], 2.3));
    let ring = new T.Group(); a.add(ring); ring.userData.spin = 3.2;
    let pts = []; for (let i = 0; i <= 36; i++) { let ang = i / 36 * TAU, r = .82 + (i % 2 ? .1 : -.06); pts.push(new T.Vector3(Math.cos(ang) * r, .12 + (i % 3) * .05, Math.sin(ang) * r)) }
    let zig = mesh(T, geo(T, 'stormZig', () => new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'catmullrom', 0), 120, .025, 5, true)), glow(T, '#dff4ff'), 0, 0, 0, ring); zig.castShadow = false; zig.userData.flicker = 1;
    let bolt = geo(T, 'stormBolt', () => new T.OctahedronGeometry(.08, 0));
    for (let i = 0; i < 4; i++) { let ang = i / 4 * TAU, o = mesh(T, bolt, glow(T, '#ffe14a'), Math.cos(ang) * .82, .2, Math.sin(ang) * .82, ring); o.castShadow = false; o.userData.twinkle = i * 1.7 }
  }
};

// ---------------------------------------------------------------------------------------------
// Scie: particelle nel mondo, una InstancedMesh per personaggio (una sola chiamata di disegno)
// ---------------------------------------------------------------------------------------------
const TRAILS = {
  trail_stars: { n: 26, life: .9, step: .32, up: .7, size: 1, geo: T => new T.OctahedronGeometry(.11, 0), mat: T => new T.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false }), spin: 6 },
  trail_hearts: { n: 22, life: 1.1, step: .42, up: .9, size: 1, geo: T => { let g = new T.ExtrudeGeometry(heartShape(T), { depth: .12, bevelEnabled: false }); g.scale(.3, .3, .3); g.rotateZ(Math.PI); g.center(); return g }, mat: T => new T.MeshBasicMaterial({ color: '#ff4f9a', toneMapped: false }), spin: 2, face: true },
  trail_rainbow: { n: 40, life: .85, step: .16, up: 0, size: 1, geo: T => new T.SphereGeometry(.12, 8, 6), mat: T => new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), rainbow: true },
  trail_fire: { n: 34, life: .55, step: .2, up: 1.8, size: 1.1, geo: T => new T.IcosahedronGeometry(.13, 0), mat: T => new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), fire: true, spin: 4 },
  trail_snow: { n: 30, life: 1.4, step: .28, up: -.25, size: .8, geo: T => new T.OctahedronGeometry(.09, 0), mat: T => new T.MeshBasicMaterial({ color: '#f4fbff', toneMapped: false }), spin: 3, drift: .5 },
  trail_leaves: { n: 26, life: 1.5, step: .36, up: -.15, size: 1, geo: T => { let s = new T.Shape(); s.moveTo(0, -.5); s.bezierCurveTo(.45, -.2, .4, .35, 0, .55); s.bezierCurveTo(-.4, .35, -.45, -.2, 0, -.5); let g = new T.ShapeGeometry(s); g.scale(.28, .28, .28); return g }, mat: T => new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, toneMapped: false }), palette: ['#e8681a', '#c8401a', '#f2b632', '#9a3a12', '#d88a1a'], spin: 3, drift: .6 },
  trail_notes: { n: 20, life: 1.2, step: .45, up: .8, size: 1, geo: T => { let s = new T.Shape(); s.absellipse(0, 0, .16, .12, 0, TAU, false, .3); let g1 = new T.ExtrudeGeometry(s, { depth: .04, bevelEnabled: false }); let g2 = new T.BoxGeometry(.035, .5, .04).translate(.14, .24, .02); let g3 = new T.BoxGeometry(.18, .05, .04).translate(.22, .47, .02).rotateZ(0); let m = new T.BufferGeometry(); let parts = [g1.toNonIndexed(), g2.toNonIndexed(), g3.toNonIndexed()]; let pos = []; for (let p of parts) pos.push(...p.attributes.position.array); m.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); m.center(); m.scale(.7, .7, .7); return m }, mat: T => new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, toneMapped: false }), palette: ['#ff6fa8', '#7fe6ff', '#ffe14a', '#b98bff'], spin: 1.2, face: true, drift: .4 },
  trail_coins: { n: 22, life: 1, step: .4, up: 1.1, size: 1, geo: T => new T.CylinderGeometry(.13, .13, .03, 16).rotateX(Math.PI / 2), mat: T => new T.MeshStandardMaterial({ color: '#ffcf3a', metalness: .9, roughness: .25, emissive: '#6a4a00' }), spin: 7, face: true, drift: .3 },
  trail_bats: { n: 18, life: 1.3, step: .48, up: .7, size: 1, geo: T => { let r = [[0, .1], [.12, .2], [.3, .26], [.58, .34], [.52, .16], [.42, .12], [.36, -.02], [.24, .04], [.14, -.04], [0, -.16]], s = new T.Shape(); s.moveTo(0, .1); for (let p of r) s.lineTo(p[0], p[1]); for (let p of r.slice().reverse()) s.lineTo(-p[0], p[1]); let g = new T.ShapeGeometry(s); g.scale(.55, .55, .55); g.center(); return g }, mat: T => new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, toneMapped: false }), palette: ['#1d1426', '#3a2257', '#2a1a1a', '#5a2a8a'], face: true, drift: .7, spin: .6 },
  trail_confetti: { n: 36, life: 1.2, step: .2, up: .5, size: 1, geo: T => new T.BoxGeometry(.13, .07, .01), mat: T => new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, toneMapped: false }), palette: ['#ff4f6a', '#ffd23a', '#4ad8ff', '#7cff6a', '#c86bff', '#ff8a3a'], spin: 9, drift: .9 },
  trail_gems: { n: 20, life: 1, step: .42, up: .6, size: 1, geo: T => { let g = new T.OctahedronGeometry(.12, 0); g.scale(.8, 1.3, .8); return g }, mat: T => new T.MeshStandardMaterial({ color: '#ffffff', metalness: .3, roughness: .05, emissive: '#223344', flatShading: true }), palette: ['#4ae0ff', '#ff4ab0', '#a06bff', '#4aff9a'], spin: 5 },
  trail_bubbles: { n: 24, life: 1.3, step: .38, up: .8, size: .9, geo: T => new T.SphereGeometry(.12, 12, 8), mat: T => new T.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), grow: true, drift: .3 }
};
function makeTrail(T, id) {
  let def = TRAILS[id]; if (!def) return null;
  let m = new T.InstancedMesh(geo(T, 'trailGeo' + id, () => def.geo(T)), mat(T, 'trailMat' + id, () => def.mat(T)), def.n);
  m.frustumCulled = false; m.count = 0; m.userData.outfit = true; m.renderOrder = 3;
  if (def.rainbow || def.fire || def.palette) { let c = new T.Color('#ffffff'); for (let i = 0; i < def.n; i++) m.setColorAt(i, c) }
  return { def, mesh: m, parts: [], last: null, acc: 0, dummy: new T.Object3D(), col: new T.Color(), tmp: new T.Vector3(), ws: new T.Vector3(), hue: Math.random() };
}

// ---------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------
// k: { g (gruppo radice nella scena), head (gruppo o mesh della testa) }
// o: { r: raggio della testa (0.34), top: spostamento verticale del cappello in raggi (0),
//      feet: dove agganciare l'aura (k.g), auraScale (1), h: altezza della vita per la scia (1),
//      yaw: rotazione del cappello se il personaggio guarda verso +z (i cappelli guardano verso -z),
//      hide: oggetti da nascondere quando c'è un cappello (berretti, caschi, cappucci), noTrail, noAura, noHat }
export function wearOutfit(T, k, outfit, o = {}) {
  if (!T || !k?.g || !outfit || typeof outfit !== 'object') return null;
  let hatIt = !o.noHat && outfitItem(outfit, 'hat'), hairIt = !o.noHat && outfitItem(outfit, 'hair'), auraIt = !o.noAura && outfitItem(outfit, 'aura'), trailIt = !o.noTrail && outfitItem(outfit, 'trail'), bodyIt = !o.noBody && outfitItem(outfit, 'body');
  if (!hatIt && !hairIt && !auraIt && !trailIt && !bodyIt) return null;
  let e = { g: k.g, anim: [], trail: null, seen: 0, born: performance.now(), h: o.h ?? 1 };
  try {
    let r = o.r ?? .34;
    const headGroup = name => { let x = new T.Group(); x.name = name; x.position.set(0, (o.top ?? 0) * r, o.z ?? 0); x.scale.setScalar(r * (o.hatScale ?? 1.05)); if (o.yaw) x.rotation.y = o.yaw; if (o.tilt) x.rotation.x = o.tilt; k.head.add(x); return x };
    if ((hatIt || hairIt) && k.head) { e.hidden = (o.hide || []).filter(x => x && x.visible); for (let x of e.hidden) x.visible = false }
    if (hairIt && k.head) {
      let hr = buildHair(T, hairIt.id, outfit.hc);
      if (hr) { let hg = headGroup('outfitHair'); if (hr.low) hg.add(hr.low); if (hr.top && (!hatIt || OPEN_HATS.has(hatIt.id))) hg.add(hr.top); e.hair = hg }
    }
    if (hatIt && k.head && HATS[hatIt.id]) {
      let hat = headGroup('outfitHat'); e.hat = hat;
      // i cappelli aperti (cerchietti, coroncine) lasciano vedere i capelli: si allargano un filo per poggiarci sopra
      if (hairIt && OPEN_HATS.has(hatIt.id)) {
        if (hatIt.id !== 'hat_halo') hat.scale.multiplyScalar(hairIt.id === 'hair_afro' ? 1.38 : 1.07);
        else if (['hair_spiky', 'hair_mohawk', 'hair_afro', 'hair_bun', 'hair_quiff'].includes(hairIt.id)) hat.position.y += r * .7;
        if (hairIt.id === 'hair_afro') hat.position.y += r * .15;
      }
      HATS[hatIt.id](T, hat);
      // Cappelli pieni: le superfici tornite si vedono da entrambi i lati (niente buchi trasparenti).
      hat.traverse(x => { if (x.isMesh && x.material && !x.material.transparent) x.material.side = T.DoubleSide; if (x.userData.spin || x.userData.bob || x.userData.sway || x.userData.flop) e.anim.push(x) });
    }
    if (auraIt && AURAS[auraIt.id]) {
      let a = new T.Group(); a.name = 'outfitAura'; a.scale.setScalar(o.auraScale ?? 1); a.position.y = o.auraY ?? .02; AURAS[auraIt.id](T, a); (o.feet || k.g).add(a); e.aura = a;
      a.traverse(x => { if (x.userData.spin || x.userData.twinkle !== undefined || x.userData.flicker !== undefined || x.userData.spinSelf || x.userData.rise) e.anim.push(x) });
    }
    if (trailIt) e.trail = makeTrail(T, trailIt.id);
    if (bodyIt && k.head) { try { e.body = dress(T, k, bodyIt.id, { r, yaw: o.yaw, torso: o.torso, torsoDeco: o.torsoDeco, hat: hatIt?.id, hair: hairIt?.id }); for (let x of e.body?.anim || []) e.anim.push(x); if (!e.body) console.warn('Costume: busto non trovato, abito saltato') } catch (err) { console.warn('Abito non applicato:', err) } }
  } catch (err) { console.warn('Costume non applicato:', err); }
  live.add(e); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick) }
  return e;
}
// Per i personaggi che si ricostruiscono: toglie cappello, aura e scia.
export function removeOutfit(e) {
  if (!e) return; for (let x of e.hidden || []) x.visible = true; e.hat?.parent?.remove(e.hat); e.hair?.parent?.remove(e.hair); e.aura?.parent?.remove(e.aura); e.trail?.mesh.parent?.remove(e.trail.mesh); undress(e.body); live.delete(e);
}
// Accesso comodo dai minigiochi: il costume del giocatore nella stanza.
export function outfitOf(room, id) { let p = room?.players?.[id]; return p && !p.cpu ? p.outfit || null : null }

function rootOf(o) { while (o.parent) o = o.parent; return o }
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true }

function tick(now) {
  let dt = Math.min(.05, Math.max(0, (now - lastT) / 1000)), t = now / 1000; lastT = now;
  for (let e of live) {
    let root = rootOf(e.g);
    if (!root.isScene) { if (now - (e.seen || e.born) > (e.seen ? 2500 : 15000)) { e.trail?.mesh.parent?.remove(e.trail.mesh); live.delete(e) } continue }
    e.seen = now;
    for (let x of e.anim) {
      let u = x.userData;
      if (u.spin) x.rotation.y += u.spin * dt;
      if (u.spinSelf) x.rotation.y += u.spinSelf * dt;
      if (u.bob) x.position.y = u.bob + Math.sin(t * 2.6) * .08;
      if (u.sway) x.rotation.x = Math.sin(t * 3.1) * .12;
      if (u.rise) { let ph = (t * u.rise.s + u.rise.p) % 1; x.position.y = u.rise.y0 + ph * u.rise.h; x.scale.setScalar(u.rise.sc * Math.min(1, (1 - ph) * 4) * Math.min(1, ph * 6 + .2)) }
      if (u.cape) x.rotation.x = -(.07 + Math.sin(t * 2.3) * .05);
      if (u.flap) x.rotation.y = -u.flap * (.35 + Math.sin(t * 22) * .4);
      if (u.flop) x.rotation.x = .1 + Math.sin(t * 4 + u.flop) * .08;
      if (u.twinkle !== undefined) x.scale.setScalar(.7 + Math.abs(Math.sin(t * 3 + u.twinkle)) * .6);
      if (u.flicker !== undefined) x.scale.set(1, .75 + Math.abs(Math.sin(t * 9 + u.flicker * 1.7)) * .7, 1);
    }
    if (e.trail) trailTick(e, root, dt, t);
  }
  raf = live.size ? requestAnimationFrame(tick) : 0;
}
function trailTick(e, root, dt, t) {
  let tr = e.trail, d = tr.def, m = tr.mesh;
  if (m.parent !== root) root.add(m);
  e.g.updateWorldMatrix(true, false);
  let p = tr.tmp.setFromMatrixPosition(e.g.matrixWorld), ws = tr.ws.setFromMatrixScale(e.g.matrixWorld).y || 1;
  if (!tr.last) tr.last = p.clone();
  let dist = p.distanceTo(tr.last);
  if (dist > 6 * ws || !shown(e.g)) { tr.last.copy(p); tr.acc = 0 }
  else {
    tr.acc += dist; let step = d.step * ws;
    while (tr.acc >= step) {
      tr.acc -= step; let k = tr.acc / Math.max(dist, 1e-4);
      let x = p.x + (tr.last.x - p.x) * k, z = p.z + (tr.last.z - p.z) * k, y = p.y + (tr.last.y - p.y) * k;
      if (tr.parts.length >= d.n) tr.parts.shift();
      let j = () => (Math.random() - .5) * .35 * ws;
      tr.parts.push({ x: x + j(), y: y + (.35 + e.h * .45 + Math.random() * .4) * ws, z: z + j(), vx: (Math.random() - .5) * (d.drift || .2) * ws, vy: d.up * ws * (.7 + Math.random() * .6), vz: (Math.random() - .5) * (d.drift || .2) * ws, life: d.life, rot: Math.random() * 6, s: ws * d.size, hue: (tr.hue += .045) % 1 });
    }
    tr.last.copy(p);
  }
  let n = 0, dm = tr.dummy;
  for (let i = tr.parts.length - 1; i >= 0; i--) { let q = tr.parts[i]; q.life -= dt; if (q.life <= 0) tr.parts.splice(i, 1) }
  for (let q of tr.parts) {
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += (d.spin || 0) * dt;
    if (d.drift) { q.x += Math.sin(t * 3 + q.rot) * .2 * dt * q.s; }
    let f = q.life / d.life, sc = d.grow ? q.s * (.6 + (1 - f) * .8) * Math.min(1, f * 4) : q.s * (.25 + f * .75);
    dm.position.set(q.x, q.y, q.z); dm.rotation.set(d.face ? 0 : q.rot * .7, q.rot, 0); dm.scale.setScalar(sc); dm.updateMatrix();
    m.setMatrixAt(n, dm.matrix);
    if (d.rainbow) m.setColorAt(n, tr.col.setHSL(q.hue, .9, .6));
    else if (d.fire) m.setColorAt(n, tr.col.setRGB(1, .35 + f * .6, f * f * .4));
    else if (d.palette) m.setColorAt(n, tr.col.set(d.palette[Math.floor(q.hue * 97) % d.palette.length]));
    n++;
  }
  m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
}
