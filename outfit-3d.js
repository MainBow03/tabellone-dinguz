// Star Party · Costumi del negozio sugli omini 3D dei minigiochi.
// wearOutfit(T, { g, head }, outfit, opzioni) aggiunge cappello, aura e scia a un personaggio già costruito.
// Il modulo non importa three: usa la stessa istanza T del minigioco. Un solo ciclo di animazione
// condiviso muove eliche, aure e particelle delle scie, e si ferma da solo quando la scena sparisce.
import { outfitItem } from './shop-items.js?v=1';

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
// Cappelli (misure in raggi della testa: 1 = raggio della testa, y = 0 sopra la testa o il berretto)
// ---------------------------------------------------------------------------------------------
const HATS = {
  hat_party(T, h) {
    let c = mesh(T, geo(T, 'party', () => new T.ConeGeometry(.46, 1.05, 20)), std(T, '#ff5fa2', { emissive: '#5a1030', emissiveIntensity: .25 }), 0, .5, 0, h);
    mesh(T, geo(T, 'partyBand', () => new T.TorusGeometry(.44, .06, 8, 24)), std(T, '#ffd23a'), 0, .03, 0, h).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) mesh(T, geo(T, 'dot', () => new T.SphereGeometry(.07, 8, 6)), std(T, ['#5ad1ff', '#ffd23a', '#7dff8a'][i]), Math.cos(i * 2.1) * .3, .3 + i * .13, Math.sin(i * 2.1) * .3 - (i === 1 ? .0 : 0), h);
    mesh(T, geo(T, 'pom', () => new T.SphereGeometry(.15, 12, 10)), std(T, '#ffd23a'), 0, 1.05, 0, h);
    h.rotation.z = .22; c.rotation.y = .3;
  },
  hat_santa(T, h) {
    let red = std(T, '#d8232a', { roughness: .8 }), white = std(T, '#ffffff', { roughness: .95 });
    mesh(T, geo(T, 'santaBand', () => new T.CylinderGeometry(.98, 1.0, .34, 24)), white, 0, .0, 0, h);
    mesh(T, geo(T, 'santaBase', () => new T.CylinderGeometry(.5, .9, .75, 20)), red, 0, .5, 0, h);
    let tip = new T.Group(); tip.position.set(0, .86, 0); tip.rotation.z = -1.0; h.add(tip);
    mesh(T, geo(T, 'santaTip', () => new T.ConeGeometry(.5, .95, 18)), red, 0, .46, 0, tip);
    mesh(T, geo(T, 'santaPom', () => new T.SphereGeometry(.22, 12, 10)), white, 0, .95, 0, tip);
    tip.userData.sway = 1;
  },
  hat_chef(T, h) {
    let w = std(T, '#ffffff', { roughness: .9 });
    mesh(T, geo(T, 'chefBand', () => new T.CylinderGeometry(.78, .82, .45, 24)), w, 0, .15, 0, h);
    let puff = geo(T, 'chefPuff', () => new T.SphereGeometry(.42, 14, 10));
    for (let i = 0; i < 6; i++) mesh(T, puff, w, Math.cos(i / 6 * TAU) * .45, .62, Math.sin(i / 6 * TAU) * .45, h);
    mesh(T, geo(T, 'chefTop', () => new T.SphereGeometry(.55, 16, 12)), w, .0, .78, 0, h);
  },
  hat_propeller(T, h) {
    let cols = ['#ff4d4d', '#ffd23a', '#3fb4ff', '#5ad16a'];
    for (let i = 0; i < 4; i++) mesh(T, geo(T, 'beanie' + i, () => new T.SphereGeometry(1.0, 20, 10, i * Math.PI / 2, Math.PI / 2, 0, Math.PI / 2)), std(T, cols[i]), 0, -.42, 0, h);
    mesh(T, geo(T, 'stem', () => new T.CylinderGeometry(.06, .06, .4, 8)), std(T, '#333a48'), 0, .72, 0, h);
    let p = new T.Group(); p.position.y = .93; h.add(p); p.userData.spin = 14;
    let blade = geo(T, 'blade', () => new T.BoxGeometry(1.5, .05, .26));
    mesh(T, blade, std(T, '#ff4d4d'), 0, 0, 0, p); mesh(T, blade, std(T, '#3fb4ff'), 0, .01, 0, p).rotation.y = Math.PI / 2;
    mesh(T, geo(T, 'knob', () => new T.SphereGeometry(.1, 8, 6)), std(T, '#ffd23a'), 0, .05, 0, p);
  },
  hat_antlers(T, h) {
    let brown = std(T, '#8a5a2b', { roughness: .8 }), seg = geo(T, 'antler', () => new T.CylinderGeometry(.06, .08, .7, 8)), tine = geo(T, 'tine', () => new T.CylinderGeometry(.04, .06, .38, 8));
    for (let s of [-1, 1]) {
      let a = new T.Group(); a.position.set(s * .5, -.1, 0); a.rotation.z = -s * .45; h.add(a);
      mesh(T, seg, brown, 0, .35, 0, a);
      let up = new T.Group(); up.position.y = .68; up.rotation.z = s * .55; a.add(up); mesh(T, seg, brown, 0, .3, 0, up).scale.y = .85;
      mesh(T, tine, brown, -s * .14, .4, 0, a).rotation.z = s * .9;
      mesh(T, tine, brown, s * .12, .28, 0, up).rotation.z = -s * .8;
      mesh(T, tine, brown, -s * .1, .5, 0, up).rotation.z = s * .7;
    }
    mesh(T, geo(T, 'antBand', () => new T.TorusGeometry(.9, .07, 8, 28, Math.PI)), std(T, '#d8232a'), 0, -.25, 0, h).rotation.y = 0;
  },
  hat_bunny(T, h) {
    let w = std(T, '#ffffff', { roughness: .9 }), pink = std(T, '#ff9fc6', { roughness: .8 }), ear = geo(T, 'ear', () => new T.CapsuleGeometry(.17, .85, 6, 12)), inner = geo(T, 'earIn', () => new T.CapsuleGeometry(.1, .7, 6, 10));
    for (let s of [-1, 1]) {
      let e = new T.Group(); e.position.set(s * .38, .0, .05); e.rotation.z = -s * .2; e.rotation.x = .1; h.add(e); e.userData.flop = s;
      mesh(T, ear, w, 0, .62, 0, e).scale.z = .5;
      mesh(T, inner, pink, 0, .62, -.06, e).scale.z = .35;
    }
    mesh(T, geo(T, 'bunnyBand', () => new T.TorusGeometry(.92, .06, 8, 28, Math.PI)), std(T, '#ff9fc6'), 0, -.12, 0, h);
  },
  hat_top(T, h) {
    let black = std(T, '#16161e', { roughness: .4 });
    mesh(T, geo(T, 'topBrim', () => new T.CylinderGeometry(1.05, 1.05, .07, 28)), black, 0, .02, 0, h);
    mesh(T, geo(T, 'topCrown', () => new T.CylinderGeometry(.62, .6, 1.05, 24)), black, 0, .57, 0, h);
    mesh(T, geo(T, 'topBand', () => new T.CylinderGeometry(.625, .625, .2, 24)), std(T, '#c8102e'), 0, .17, 0, h);
    h.rotation.z = -.08;
  },
  hat_witch(T, h) {
    let purple = std(T, '#5a2a8a', { roughness: .7 });
    mesh(T, geo(T, 'witchBrim', () => new T.CylinderGeometry(1.4, 1.4, .06, 30)), purple, 0, .02, 0, h);
    mesh(T, geo(T, 'witchBase', () => new T.CylinderGeometry(.4, .75, .95, 22)), purple, 0, .5, 0, h);
    mesh(T, geo(T, 'witchBand', () => new T.CylinderGeometry(.74, .76, .16, 22)), std(T, '#ffb11a', { metalness: .3 }), 0, .12, 0, h);
    let tip = new T.Group(); tip.position.y = .95; tip.rotation.z = .7; h.add(tip); tip.userData.sway = 1;
    mesh(T, geo(T, 'witchTip', () => new T.ConeGeometry(.4, .9, 18)), purple, 0, .42, 0, tip);
    mesh(T, geo(T, 'witchStar', () => new T.OctahedronGeometry(.13, 0)), glow(T, '#ffe14a'), .0, .2, -.42, tip);
  },
  hat_pirate(T, h) {
    let black = std(T, '#1c1a22', { roughness: .7 }), gold = std(T, '#ffcf40', { metalness: .4, roughness: .35, emissive: '#3a2600', emissiveIntensity: .4 });
    let brim = mesh(T, geo(T, 'tricorn', () => new T.CylinderGeometry(1.15, 1.15, .32, 3)), black, 0, .12, 0, h); brim.rotation.y = Math.PI / 2;
    let trim = mesh(T, geo(T, 'tricornTrim', () => new T.CylinderGeometry(1.2, 1.2, .08, 3)), gold, 0, .3, 0, h); trim.rotation.y = Math.PI / 2;
    mesh(T, geo(T, 'pirCrown', () => new T.SphereGeometry(.72, 18, 10, 0, TAU, 0, Math.PI / 2)), black, 0, .28, 0, h).scale.y = .8;
    mesh(T, geo(T, 'skull', () => new T.SphereGeometry(.17, 12, 10)), std(T, '#ffffff'), 0, .42, -.66, h);
    for (let s of [-1, 1]) { let b = mesh(T, geo(T, 'bone', () => new T.CapsuleGeometry(.04, .3, 4, 6)), std(T, '#ffffff'), 0, .4, -.7, h); b.rotation.z = s * .8; b.rotation.x = Math.PI / 2 * 0 }
  },
  hat_viking(T, h) {
    let steel = std(T, '#a9b4c2', { metalness: .55, roughness: .35 }), bronze = std(T, '#c08a3a', { metalness: .45, roughness: .4 }), ivory = std(T, '#f3ead2', { roughness: .6 });
    mesh(T, geo(T, 'vikHelm', () => new T.SphereGeometry(1.1, 22, 12, 0, TAU, 0, Math.PI / 2)), steel, 0, -.5, 0, h);
    mesh(T, geo(T, 'vikBand', () => new T.CylinderGeometry(1.12, 1.12, .2, 24)), bronze, 0, -.45, 0, h);
    mesh(T, geo(T, 'vikRidge', () => new T.BoxGeometry(.16, .14, 2.0)), bronze, 0, .52, 0, h).scale.y = 1;
    mesh(T, geo(T, 'vikNose', () => new T.BoxGeometry(.14, .55, .08)), bronze, 0, -.62, -1.08, h);
    let horn = geo(T, 'horn', () => new T.ConeGeometry(.22, 1.0, 12));
    for (let s of [-1, 1]) { let o = mesh(T, horn, ivory, s * 1.12, .05, 0, h); o.rotation.z = -s * 1.05 }
  },
  hat_halo(T, h) {
    let r = new T.Group(); r.position.y = .75; h.add(r); r.userData.bob = 1;
    mesh(T, geo(T, 'halo', () => new T.TorusGeometry(.66, .08, 10, 36)), glow(T, '#ffe680'), 0, 0, 0, r).rotation.x = Math.PI / 2;
    let gl = new T.Mesh(geo(T, 'haloGlow', () => new T.PlaneGeometry(2.2, 2.2)), mat(T, 'haloGlowM', () => new T.MeshBasicMaterial({ map: radial(T, 'haloTex', [[0, '#fff6c8cc'], [.45, '#ffe68055'], [.7, '#ffe68000']]), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })));
    gl.rotation.x = -Math.PI / 2; gl.userData.outfit = true; r.add(gl);
  },
  hat_crown(T, h) {
    let gold = std(T, '#ffc93a', { metalness: .55, roughness: .28, emissive: '#5a3a00', emissiveIntensity: .45 });
    mesh(T, geo(T, 'crownBase', () => new T.CylinderGeometry(.74, .7, .42, 26, 1, true)), mat(T, 'crownGoldD', () => { let m = gold.clone(); m.side = T.DoubleSide; return m }), 0, .2, 0, h);
    mesh(T, geo(T, 'crownVelvet', () => new T.SphereGeometry(.66, 18, 10, 0, TAU, 0, Math.PI / 2)), std(T, '#b0103a', { roughness: .9 }), 0, .2, 0, h).scale.y = .6;
    let spike = geo(T, 'spike', () => new T.ConeGeometry(.15, .42, 10)), ball = geo(T, 'spikeBall', () => new T.SphereGeometry(.08, 8, 6));
    for (let i = 0; i < 6; i++) { let a = i / 6 * TAU; mesh(T, spike, gold, Math.sin(a) * .7, .6, -Math.cos(a) * .7, h); mesh(T, ball, gold, Math.sin(a) * .7, .84, -Math.cos(a) * .7, h) }
    let gem = geo(T, 'gem', () => new T.OctahedronGeometry(.1, 0));
    for (let i = 0; i < 6; i++) { let a = (i + .5) / 6 * TAU; mesh(T, gem, glow(T, ['#ff2a55', '#3fb4ff', '#5aff8a'][i % 3]), Math.sin(a) * .75, .2, -Math.cos(a) * .75, h) }
    mesh(T, geo(T, 'crownTop', () => new T.OctahedronGeometry(.13, 0)), glow(T, '#ff2a55'), 0, .62, 0, h);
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
  trail_bubbles: { n: 24, life: 1.3, step: .38, up: .8, size: .9, geo: T => new T.SphereGeometry(.12, 12, 8), mat: T => new T.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), grow: true, drift: .3 }
};
function makeTrail(T, id) {
  let def = TRAILS[id]; if (!def) return null;
  let m = new T.InstancedMesh(geo(T, 'trailGeo' + id, () => def.geo(T)), mat(T, 'trailMat' + id, () => def.mat(T)), def.n);
  m.frustumCulled = false; m.count = 0; m.userData.outfit = true; m.renderOrder = 3;
  if (def.rainbow || def.fire) { let c = new T.Color('#ffffff'); for (let i = 0; i < def.n; i++) m.setColorAt(i, c) }
  return { def, mesh: m, parts: [], last: null, acc: 0, dummy: new T.Object3D(), col: new T.Color(), tmp: new T.Vector3(), ws: new T.Vector3(), hue: Math.random() };
}

// ---------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------
// k: { g (gruppo radice nella scena), head (gruppo o mesh della testa) }
// o: { r: raggio della testa (0.34), top: quota del cappello sopra il centro della testa (r*1.12),
//      feet: dove agganciare l'aura (k.g), auraScale (1), h: altezza della vita per la scia (1),
//      yaw: rotazione del cappello se il personaggio guarda verso +z (i cappelli guardano verso -z),
//      hide: oggetti da nascondere quando c'è un cappello (berretti, caschi), noTrail, noAura, noHat }
export function wearOutfit(T, k, outfit, o = {}) {
  if (!T || !k?.g || !outfit || typeof outfit !== 'object') return null;
  let hatIt = !o.noHat && outfitItem(outfit, 'hat'), auraIt = !o.noAura && outfitItem(outfit, 'aura'), trailIt = !o.noTrail && outfitItem(outfit, 'trail');
  if (!hatIt && !auraIt && !trailIt) return null;
  let e = { g: k.g, anim: [], trail: null, seen: 0, born: performance.now(), h: o.h ?? 1 };
  try {
    if (hatIt && k.head && HATS[hatIt.id]) {
      let r = o.r ?? .34, hat = new T.Group(); hat.name = 'outfitHat'; hat.position.set(0, o.top ?? r * 1.12, o.z ?? 0); hat.scale.setScalar(r * (o.hatScale ?? 1));
      if (o.yaw) hat.rotation.y = o.yaw;
      if (o.tilt) hat.rotation.x = o.tilt;
      HATS[hatIt.id](T, hat); k.head.add(hat); e.hat = hat;
      for (let x of o.hide || []) if (x) x.visible = false;
      hat.traverse(x => { if (x.userData.spin || x.userData.bob || x.userData.sway || x.userData.flop) e.anim.push(x) });
    }
    if (auraIt && AURAS[auraIt.id]) {
      let a = new T.Group(); a.name = 'outfitAura'; a.scale.setScalar(o.auraScale ?? 1); a.position.y = o.auraY ?? .02; AURAS[auraIt.id](T, a); (o.feet || k.g).add(a); e.aura = a;
      a.traverse(x => { if (x.userData.spin || x.userData.twinkle !== undefined || x.userData.flicker !== undefined || x.userData.spinSelf) e.anim.push(x) });
    }
    if (trailIt) e.trail = makeTrail(T, trailIt.id);
  } catch (err) { console.warn('Costume non applicato:', err); }
  live.add(e); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick) }
  return e;
}
// Per i personaggi che si ricostruiscono: toglie cappello, aura e scia.
export function removeOutfit(e) {
  if (!e) return; e.hat?.parent?.remove(e.hat); e.aura?.parent?.remove(e.aura); e.trail?.mesh.parent?.remove(e.trail.mesh); live.delete(e);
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
      if (u.bob) x.position.y = .75 + Math.sin(t * 2.6) * .08;
      if (u.sway) x.rotation.x = Math.sin(t * 3.1) * .12;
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
    n++;
  }
  m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
}
