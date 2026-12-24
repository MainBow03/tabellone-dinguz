// Star Party · Abiti del negozio per gli omini 3D dei minigiochi.
// Ogni minigioco costruisce i suoi omini in modo diverso, quindi l'abito si adatta da solo:
// trova il busto (la mesh più grande sotto la testa), ne copia la forma un filo più larga e la "veste"
// con un disegno calcolato nello shader (quadri, maglia, jeans, piastre...). Poi aggiunge i pezzi veri:
// colletto, cintura, cappuccio, mantello, spalline. Il colore è sempre quello del giocatore.
// Coordinate del "telaio" dell'abito: centro del busto, davanti = -z, unità reali del busto (W, H, D = mezze misure).


// ---------- ricerca del busto ----------
function under(o, root) { for (; o; o = o.parent) if (o === root) return true; return false }
function shownIn(o, root) { for (; o && o !== root; o = o.parent) if (!o.visible) return false; return true }
function boxIn(T, mesh, inv) {
  let g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
}
export function findTorso(T, k, r) {
  let g = k.g, head = k.head; if (!g || !head) return null;
  g.updateWorldMatrix(true, true);
  let inv = g.matrixWorld.clone().invert(), hp = new T.Vector3().setFromMatrixPosition(head.matrixWorld).applyMatrix4(inv);
  let hs = new T.Vector3().setFromMatrixScale(head.matrixWorld).x / new T.Vector3().setFromMatrixScale(g.matrixWorld).x;
  let R = r * hs, best = null, bestV = 0, all = [];
  g.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.userData.outfit || m.userData.outline || under(m, head) || !shownIn(m, g)) return;
    let mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!mat || mat.transparent || mat.isMeshBasicMaterial || !m.geometry?.attributes?.position) return;
    let b = boxIn(T, m, inv), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
    all.push({ m, b, vol: s.x * s.y * s.z });
    if (b.max.y < hp.y - 3.4 * R || b.max.y > hp.y + .1 * R || c.y > hp.y - .6 * R) return;
    if (Math.hypot(c.x - hp.x, c.z - hp.z) > 1.3 * R || Math.max(s.x, s.z) < 1.25 * R || s.y < .8 * R) return;
    let vol = s.x * s.y * s.z; if (vol > bestV) { bestV = vol; best = { m, b } }
  });
  if (!best) return null;
  // decorazioni piccole attaccate al busto (cinture, pance colorate, distintivi): sotto l'abito vanno nascoste
  let big = best.b.clone().expandByScalar(R * .12), deco = all.filter(x => x.m !== best.m && x.vol < bestV * .7 && big.containsBox(x.b)).map(x => x.m);
  return { mesh: best.m, deco, R };
}

// ---------- materiale con disegno nello shader ----------
const HEAD = `
uniform vec3 uCol; uniform vec3 uDark; uniform vec3 uLight; uniform vec3 uAcc; uniform vec3 uC; uniform vec3 uE; uniform float uA;
varying vec3 vGp;
float box2(vec2 p, vec2 a, vec2 b) { return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
float star5(vec2 p, float r) { float a = atan(p.x, p.y), l = length(p), k = 6.2831853 / 5.; float m = abs(mod(a + k * .5, k) - k * .5); float rr = mix(r * .45, r, pow(1. - m / (k * .5), 2.2)); return step(l, rr); }
`;
const PAT = {
  // Camicia a quadri: tartan, abbottonatura, taschino
  shirt: `
    vec3 col = uCol;
    float lx = step(.8, fract(n.x * 3.2 + .1)), ly = step(.8, fract(n.y * 3.2 + .1));
    col = mix(col, uDark, .45 * max(lx, ly)); col = mix(col, uDark * .6, .35 * lx * ly);
    float tx = step(.965, fract(n.x * 3.2 + .55)), ty = step(.965, fract(n.y * 3.2 + .55));
    col = mix(col, vec3(1.), .55 * max(tx, ty));
    if (front > .0) {
      if (abs(n.x) < .07) col = mix(uCol, uLight, .25);
      float pk = box2(n.xy, vec2(.22, .05), vec2(.58, .42)) - box2(n.xy, vec2(.25, .08), vec2(.55, .39));
      col = mix(col, uDark * .7, pk * .8);
      if (box2(n.xy, vec2(.22, .34), vec2(.58, .42)) > .5) col = mix(col, uDark, .25);
    }
  `,
  // Canotta da basket: bordi bianchi, bande laterali, cerchio con la stella davanti
  tank: `
    vec3 col = uCol * (.95 + .05 * step(.5, fract(n.x * 22.)) * step(.5, fract(n.y * 22.)));
    float ax = abs(n.x);
    if (n.y < .25) { col = mix(col, vec3(1.), step(.8, ax) * step(ax, .88)); col = mix(col, uAcc, step(.88, ax) * step(ax, .93)); }
    else { float arm = .8 - (n.y - .25) * .25; col = mix(col, vec3(1.), step(arm, ax) * step(ax, arm + .07)); if (ax > arm + .07) col = uDark; }
    if (front > .0) {
      vec2 q = n.xy - vec2(0., .22); float d = length(q * vec2(1., 1.1));
      col = mix(col, vec3(1.), step(d, .34) - step(d, .29));
      col = mix(col, vec3(1.), star5(q, .24));
    }
    col = mix(col, vec3(1.), smoothstep(.86, .9, n.y));
  `,
  // Vestaglia di spugna: tessuto a spugna, scialle chiaro incrociato, pigiama a righe sotto
  robe: `
    float terry = .9 + .1 * sin(n.x * 90.) * sin(n.y * 90.) + .04 * sin(n.y * 300.);
    vec3 col = uCol * terry;
    if (front > .0 && n.y > -.3) {
      float w = (n.y + .3) * .42, ax = abs(n.x);
      if (ax < w) col = mix(vec3(.95), uAcc, step(.5, fract(n.x * 7.))) ;
      else if (ax < w + .17) col = mix(uLight, vec3(1.), .4) * (.95 + .05 * sin(n.y * 120.));
    }
  `,
  // Smoking: giacca, camicia bianca, revers in raso scuro
  tux: `
    vec3 col = uCol * (.92 + .08 * sin((n.x + n.y) * 160.));
    if (front > .0 && n.y > -.2) {
      float w = (n.y + .2) * .38, ax = abs(n.x);
      if (ax < w) { col = vec3(.97) * (.95 + .05 * step(.5, fract(n.x * 18.))); if (ax < .03 && fract(n.y * 4.) < .25) col = vec3(.08); }
      else if (ax < w + .2) col = uDark * (.75 + .35 * pow(max(0., n.x * .5 + .5), 2.)) + vec3(.06);
    }
    if (front > .0 && box2(n.xy, vec2(.35, .3), vec2(.62, .36)) > .5) col = uDark;
  `,
  // Felpa col cappuccio: tasca a marsupio, stella stampata, polsini a costine
  hoodie: `
    vec3 col = uCol * (.93 + .07 * sin(n.x * 140.) * sin(n.y * 140.));
    if (n.y < -.78) col = uDark * (.8 + .2 * step(.5, fract(n.x * 18.)));
    if (front > .0) {
      float slant = (n.y + .78) * .35;
      float pk = box2(n.xy, vec2(-.6 + slant, -.76), vec2(.6 - slant, -.2));
      float pki = box2(n.xy, vec2(-.57 + slant, -.73), vec2(.57 - slant, -.23));
      col = mix(col, uDark, (pk - pki) * .8);
      vec2 q = n.xy - vec2(0., .28);
      col = mix(col, uAcc, star5(q, .3));
      col = mix(col, vec3(1.), star5(q, .18));
    }
  `,
  // Kimono: colletto bianco incrociato, fiori di ciliegio
  kimono: `
    vec3 col = uCol;
    vec2 cell = vec2(n.x * 3. + n.z * 3., n.y * 3.); vec2 f = fract(cell) - .5; vec2 id = floor(cell);
    float h = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5);
    vec2 g = f - (vec2(h, fract(h * 7.)) - .5) * .4; float a = atan(g.y, g.x), l = length(g);
    float petal = .17 * (.6 + .4 * abs(cos(a * 2.5)));
    col = mix(col, uLight, step(l, petal) * step(.35, h));
    col = mix(col, uAcc, step(l, .05) * step(.35, h));
    if (front > .0 && n.y > -.35) {
      float d1 = abs(n.x - (n.y - .95) * .5 + .0), d2 = abs(n.x + (n.y - .95) * .5);
      if (n.x > -.1 && d1 < .11) col = vec3(.97);
    }
  `,
  // Armatura: acciaio con piastre, rivetti e stemma del colore del giocatore
  armor: `
    vec3 steel = vec3(.72, .74, .8);
    vec3 col = mix(steel, uCol, .25);
    float pl = fract(n.y * 2.6 + .2); col *= .82 + .18 * smoothstep(.0, .2, pl) * (1. - smoothstep(.85, 1., pl));
    col = mix(col, vec3(.25), step(.95, pl) * .8);
    if (front > .0) {
      col = mix(col, steel * 1.15, (1. - smoothstep(.02, .05, abs(n.x))) * .6);
      vec2 q = n.xy - vec2(0., .2);
      float sh = step(abs(q.x), .34 - max(0., -q.y) * .45) * step(q.y, .3) * step(-.55, q.y);
      col = mix(col, uCol, sh); col = mix(col, uAcc, sh * star5(q - vec2(0., -.05), .17));
    }
    float rv = step(length(fract(vec2(n.x * 5., n.y * 2.6 + .2)) - vec2(.5, .08)), .06);
    col = mix(col, vec3(.95), rv * .7);
  `,
  // Maglione di Natale: maglia a V, fasce a zig-zag, fiocchi e alberelli
  xmas: `
    vec3 col = uCol;
    float zz = abs(fract(n.x * 5. + n.z * 5.) - .5);
    if (abs(n.y - .5) < .12) col = mix(col, vec3(1.), step(abs(n.y - .5 - (zz - .25) * .3), .06));
    if (abs(n.y + .55) < .12) col = mix(col, uAcc, step(abs(n.y + .55 - (zz - .25) * .3), .06));
    if (n.y > -.35 && n.y < .3) {
      vec2 c = vec2(fract((n.x + n.z) * 2.2) - .5, (n.y + .02) * 2.2);
      float a = atan(c.y, c.x), l = length(c);
      float flake = step(l, .32) * step(abs(sin(a * 3.)), .22) + step(l, .07);
      float tri = step(abs(c.x), (.3 - c.y) * .5) * step(-.28, c.y) * step(c.y, .3);
      float which = step(.5, fract(floor((n.x + n.z) * 2.2) * .5));
      col = mix(col, mix(vec3(1.), uAcc, which), min(1., mix(flake, tri, which)));
    }
    if (n.y > .88 || n.y < -.86) col = mix(col, vec3(1.), .85);
    col *= .86 + .14 * abs(sin(n.x * 70. + abs(fract(n.y * 26.) - .5) * 5.));
  `,
  // Salopette di jeans su maglietta bianca: pettorina, cuciture arancioni, tasca
  overall: `
    vec3 jean = uCol * (.85 + .15 * sin((n.x + n.y) * 150.));
    vec3 col = jean;
    bool bib = front > .0 && abs(n.x) < .48 && n.y < .62;
    bool top = n.y > .0 && !bib;
    if (top) col = vec3(.94) * (.95 + .05 * sin(n.y * 200.));
    float st = step(.5, fract((n.x + n.y) * 18.));
    if (bib) {
      float e = step(abs(abs(n.x) - .44), .015) * step(.0, n.y) + step(abs(n.y - .58), .015);
      col = mix(col, vec3(1., .62, .2), e * st);
      float pk = box2(n.xy, vec2(-.24, .12), vec2(.24, .42)) - box2(n.xy, vec2(-.21, .15), vec2(.21, .39));
      col = mix(col, vec3(1., .62, .2), pk * st);
    }
    if (!top && abs(n.y + .05) < .02) col = mix(col, vec3(1., .62, .2), st);
  `
};

function shellMaterial(T, id, cols, opts = {}) {
  let m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: opts.rough ?? .78, metalness: opts.metal ?? 0 });
  let u = { uCol: { value: cols.base }, uDark: { value: cols.dark }, uLight: { value: cols.light }, uAcc: { value: cols.acc }, uC: { value: cols.c }, uE: { value: cols.e }, uA: { value: cols.a } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vGp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGp = position;');
    sh.fragmentShader = HEAD + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 q = vGp - uC; float cs = cos(uA), sn = sin(uA);
        vec3 p = vec3(q.x * cs - q.z * sn, q.y, q.x * sn + q.z * cs);
        vec3 n = p / uE; float front = -n.z;
        ${PAT[id]}
        diffuseColor.rgb = col;
      }`);
  };
  m.customProgramCacheKey = () => 'garment-' + id;
  return m;
}

// ---------- pezzi 3D ----------
function stdMat(T, color, rough = .7, metal = 0) { return new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal }) }
function mk(T, geo, mat, parent, x = 0, y = 0, z = 0) { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.userData.outfit = true; parent.add(o); return o }
// Profilo del busto nel telaio: per ogni quota, quanto sporge davanti, dietro e di lato.
function profile(T, geo, toFrame, s) {
  let p = geo.attributes.position, v = new T.Vector3(), N = 24, ymin = Infinity, ymax = -Infinity, pts = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(toFrame).multiplyScalar(s); pts.push(v.clone()); ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y) }
  let fr = new Array(N).fill(0), bk = new Array(N).fill(0), sd = new Array(N).fill(0), hw = Math.max(...pts.map(q => Math.abs(q.x))) * .35;
  for (let q of pts) { let i = Math.min(N - 1, Math.floor((q.y - ymin) / (ymax - ymin + 1e-6) * N)); if (Math.abs(q.x) < hw) { fr[i] = Math.min(fr[i], q.z); bk[i] = Math.max(bk[i], q.z) } sd[i] = Math.max(sd[i], Math.abs(q.x)) }
  for (let a of [fr, bk, sd]) for (let i = 0; i < N; i++) if (!a[i]) a[i] = a[i - 1] || a.find(x => x) || 0;
  const at = (a, y) => { let t = (y - ymin) / (ymax - ymin + 1e-6) * N - .5, i = Math.max(0, Math.min(N - 2, Math.floor(t))), f = Math.max(0, Math.min(1, t - i)); return a[i] + (a[i + 1] - a[i]) * f };
  return { front: y => at(fr, y), back: y => at(bk, y), side: y => at(sd, y), ymin, ymax };
}
function ellipseRing(T, w, d, tube, seg = 48) { let g = new T.TorusGeometry(1, tube, 10, seg); g.rotateX(Math.PI / 2); g.scale(w, 1, d); return g }
function skirt(T, f, mat, y0, len, flare) {
  let w = f.side(y0) * 1.04, d = Math.max(-f.front(y0), f.back(y0)) * 1.04;
  let g = new T.CylinderGeometry(1, 1 + flare, len, 48, 6, true); g.scale(w, 1, d);
  let p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), y = p.getY(i); let k = 1 + Math.sin(Math.atan2(x, z) * 14) * .025 * (.5 - y / len); p.setX(i, x * k); p.setZ(i, z * k) }
  g.computeVertexNormals(); let m = new T.MeshStandardMaterial({ color: mat, roughness: .8, side: T.DoubleSide }); return { g, m, y: y0 - len / 2 };
}
function canvasTex(T, w, h, draw) { let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t }
const css = c => '#' + c.getHexString();

const EXTRA = {
  shirt(T, F, f, c) {
    let wm = stdMat(T, c.base.clone().lerp(new T.Color('#ffffff'), .15), .7), top = f.ymax;
    // colletto: due alette sul davanti e una fascetta dietro
    let ring = mk(T, ellipseRing(T, f.side(top - c.H * .12) * .55, (f.back(top - c.H * .12) - f.front(top - c.H * .12)) * .3, .05), wm, F, 0, top - c.H * .1, 0);
    ring.scale.y = 2.2;
    for (let s of [-1, 1]) {
      let fl = mk(T, new T.CylinderGeometry(.001, .13, .26, 3), wm, F, s * .1, top - c.H * .2, f.front(top - c.H * .2) - .02);
      fl.rotation.set(-.35, 0, s * 2.6); fl.scale.set(1, 1, .3);
    }
    let bm = stdMat(T, '#f4f1e6', .35);
    for (let i = 0; i < 4; i++) { let y = top - c.H * (.42 + i * .38); if (y < f.ymin + c.H * .2) break; mk(T, new T.CylinderGeometry(.03, .03, .015, 10), bm, F, 0, y, f.front(y) - .01).rotation.x = Math.PI / 2 }
  },
  tank(T, F, f, c) {
    // numero sulla schiena
    let tex = canvasTex(T, 128, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 92px Impact, Arial Black, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = css(c.acc); x.strokeText('7', w / 2, h / 2 + 4); x.fillStyle = '#ffffff'; x.fillText('7', w / 2, h / 2 + 4) });
    let y = (f.ymax + f.ymin) / 2 + c.H * .15, s = c.W * 1.0;
    let pl = mk(T, new T.PlaneGeometry(s, s), new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: .7, depthWrite: false }), F, 0, y, f.back(y) + .012);
    pl.castShadow = false;
  },
  robe(T, F, f, c, mat) {
    let y0 = f.ymin + c.H * .3, sk = skirt(T, f, c.base.clone().multiplyScalar(.92), y0, c.H * .9, .16); mk(T, sk.g, sk.m, F, 0, sk.y, 0);
    let bm = stdMat(T, c.light, .85), yb = f.ymin + c.H * .55, w = f.side(yb) * 1.07, d = Math.max(-f.front(yb), f.back(yb)) * 1.07;
    mk(T, ellipseRing(T, w, d, .055), bm, F, 0, yb, 0);
    let kn = mk(T, new T.SphereGeometry(.07, 12, 8), bm, F, w * .35, yb, f.front(yb) * 1.07 - .02); kn.scale.set(1.3, 1, .7);
    for (let s of [-1, 1]) { let t = mk(T, new T.CapsuleGeometry(.035, .3, 4, 8), bm, F, w * .35 + s * .05, yb - .2, f.front(yb) * 1.07 - .03); t.rotation.z = s * .18; t.scale.z = .6 }
    // colletto a scialle
    let top = f.ymax - c.H * .12, coll = mk(T, ellipseRing(T, f.side(top) * .62, Math.max(-f.front(top), f.back(top)) * .62, .07), stdMat(T, c.light, .9), F, 0, top, 0); coll.rotation.x = .25;
  },
  tux(T, F, f, c) {
    let k = stdMat(T, '#16161c', .45), y = f.ymax - c.H * .2, z = f.front(y) - .02;
    mk(T, new T.SphereGeometry(.045, 10, 8), k, F, 0, y, z);
    for (let s of [-1, 1]) { let w = mk(T, new T.ConeGeometry(.08, .16, 4), k, F, s * .085, y, z); w.rotation.z = s * Math.PI / 2; w.scale.z = .45 }
    let bm = stdMat(T, c.dark, .4);
    for (let i = 0; i < 2; i++) { let yy = f.ymin + c.H * (.55 - i * .3), zz = f.front(yy) - .01; mk(T, new T.CylinderGeometry(.035, .035, .02, 12), bm, F, .06, yy, zz).rotation.x = Math.PI / 2 }
    // fazzoletto nel taschino
    let ps = mk(T, new T.ConeGeometry(.06, .1, 3), stdMat(T, '#ffffff', .6), F, -c.W * .5, f.ymin + c.H * 1.38, 0); ps.position.z = f.front(ps.position.y) * .9 - .01; ps.rotation.z = Math.PI;
    // code della giacca
    let sk = skirt(T, f, c.base.clone().multiplyScalar(.92), f.ymin + c.H * .25, c.H * .45, .05);
    mk(T, sk.g, sk.m, F, 0, sk.y, 0);
  },
  hoodie(T, F, f, c) {
    let top = f.ymax, hm = stdMat(T, c.base, .82);
    let hood = mk(T, new T.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * .55), hm, F, 0, top - c.H * .05, f.back(top - c.H * .2) * .55);
    hood.scale.set(c.W * .95, c.H * .42, c.D * .75); hood.rotation.x = 1.98; hood.material.side = T.DoubleSide;
    let dm = stdMat(T, '#f3f3f3', .6), am = stdMat(T, '#d8d8d8', .3, .6);
    for (let s of [-1, 1]) {
      let y = top - c.H * .35, z = f.front(y) - .02, str = mk(T, new T.CylinderGeometry(.012, .012, c.H * .5, 6), dm, F, s * c.W * .2, y - c.H * .12, z); str.rotation.z = s * .05;
      mk(T, new T.CylinderGeometry(.018, .018, .05, 8), am, F, s * c.W * .21, y - c.H * .39, z);
    }
  },
  kimono(T, F, f, c, mat) {
    let sk = skirt(T, f, c.base.clone().multiplyScalar(.85), f.ymin + c.H * .35, c.H * .7, .1); mk(T, sk.g, sk.m, F, 0, sk.y, 0);
    let om = stdMat(T, c.acc, .55), y = f.ymin + c.H * .6, w = f.side(y) * 1.06, d = Math.max(-f.front(y), f.back(y)) * 1.06;
    let obi = mk(T, new T.CylinderGeometry(1, 1, c.H * .34, 48, 1, true), om, F, 0, y, 0); obi.scale.set(w, 1, d); obi.material.side = T.DoubleSide;
    mk(T, ellipseRing(T, w * 1.01, d * 1.01, .018), stdMat(T, '#ffffff', .5), F, 0, y, 0);
    for (let s of [-1, 1]) { let b = mk(T, new T.SphereGeometry(.13, 14, 10), om, F, s * .13, y + .02, f.back(y) * 1.06 + .05); b.scale.set(1.2, .8, .45) }
    mk(T, new T.SphereGeometry(.06, 10, 8), om, F, 0, y + .02, f.back(y) * 1.06 + .07);
  },
  armor(T, F, f, c) {
    let mm = new T.MeshStandardMaterial({ color: new T.Color('#d4d7e0').lerp(c.base, .15), roughness: .32, metalness: .45 });
    let top = f.ymax;
    for (let s of [-1, 1]) {
      let y = top - c.H * .22, p = mk(T, new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), mm, F, s * f.side(y) * .92, y, 0);
      p.scale.set(c.W * .52, c.H * .4, c.D * .62); p.rotation.z = -s * .35; p.material.side = T.DoubleSide;
      let tr = mk(T, ellipseRing(T, c.W * .5, c.D * .6, .025), new T.MeshStandardMaterial({ color: c.base, roughness: .4, metalness: .5 }), F, s * f.side(y) * .92 + s * .03, y - .02, 0); tr.rotation.z = -s * .35;
    }
    mk(T, ellipseRing(T, f.side(top - c.H * .1) * .5, Math.max(-f.front(top - c.H * .1), f.back(top - c.H * .1)) * .5, .06), mm, F, 0, top - c.H * .1, 0);
    let y = f.ymin + c.H * .25; mk(T, ellipseRing(T, f.side(y) * 1.06, Math.max(-f.front(y), f.back(y)) * 1.06, .05), stdMat(T, '#5a3a1e', .6), F, 0, y, 0);
    mk(T, new T.BoxGeometry(.12, .1, .04), new T.MeshStandardMaterial({ color: '#ffd24a', roughness: .3, metalness: .9 }), F, 0, y, f.front(y) * 1.06 - .03);
  },
  xmas(T, F, f, c) {
    let top = f.ymax - c.H * .06;
    let n = mk(T, ellipseRing(T, f.side(top) * .55, Math.max(-f.front(top), f.back(top)) * .55, .08), stdMat(T, '#ffffff', .95), F, 0, top, 0);
    let y = f.ymin + c.H * .05; mk(T, ellipseRing(T, f.side(y + .05) * 1.0, Math.max(-f.front(y + .05), f.back(y + .05)) * 1.0, .05), stdMat(T, '#ffffff', .95), F, 0, y + .05, 0);
  },
  overall(T, F, f, c) {
    let sm = stdMat(T, c.base.clone().multiplyScalar(.9), .8), gm = new T.MeshStandardMaterial({ color: '#e8b84a', roughness: .3, metalness: .9 });
    let yb = f.ymin + c.H * 1.62, top = f.ymax;
    for (let s of [-1, 1]) {
      let x = s * c.W * .32;
      let pts = [new T.Vector3(x, yb, f.front(yb) - .015), new T.Vector3(x * 1.05, top - c.H * .08, f.front(top - c.H * .08) * .7), new T.Vector3(x * 1.05, top + .01, 0), new T.Vector3(x * 1.05, top - c.H * .1, f.back(top - c.H * .1) * .85), new T.Vector3(x * .6, f.ymin + c.H * .95, f.back(f.ymin + c.H * .95) + .015)];
      let tube = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, .03, 6); tube.scale(1, 1, 1);
      let st = mk(T, tube, sm, F); st.scale.x = 1;
      mk(T, new T.CylinderGeometry(.04, .04, .02, 12), gm, F, x, yb, f.front(yb) - .03).rotation.x = Math.PI / 2;
    }
  },
  cape(T, F, f, c) {
    let top = f.ymax - c.H * .1, L = c.H * 2.6, wTop = f.side(top) * 1.05, zb = f.back(top);
    let geo = new T.PlaneGeometry(1, 1, 14, 18), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let u = p.getX(i) + .5, v = .5 - p.getY(i), th = (u - .5) * Math.PI * .95, R = 1 + v * .75;
      let x = Math.sin(th) * wTop * R, z = Math.cos(th) * (zb + .04) * (1 + v * .5) + v * c.D * .35, wav = Math.sin(u * Math.PI * 6) * .03 * v;
      p.setXYZ(i, x + wav * .4, -v * L, z + wav);
    }
    geo.computeVertexNormals();
    let tex = canvasTex(T, 64, 256, (x, w, h) => { x.fillStyle = css(c.base); x.fillRect(0, 0, w, h); let gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffff22'); gr.addColorStop(1, '#00000033'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = '#e9b949'; x.fillRect(0, h - 18, w, 10); x.fillStyle = '#fff3c2'; x.fillRect(0, h - 22, w, 3) });
    tex.flipY = true;
    let m = new T.MeshStandardMaterial({ map: tex, roughness: .55, side: T.DoubleSide, sheen: 1 });
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= .35;') };
    m.customProgramCacheKey = () => 'cape-inner';
    let piv = new T.Group(); piv.position.set(0, top, 0); F.add(piv); piv.userData.cape = 1;
    let cape = mk(T, geo, m, piv);
    // colletto rialzato e fermaglio d'oro
    let coll = mk(T, new T.CylinderGeometry(1, 1.15, c.H * .3, 24, 1, true, Math.PI * .55, Math.PI * .9), new T.MeshStandardMaterial({ color: c.dark, roughness: .6, side: T.DoubleSide }), F, 0, top + c.H * .08, 0);
    coll.scale.set(wTop * .62, 1, zb * .8);
    let gm = new T.MeshStandardMaterial({ color: '#ffd24a', roughness: .25, metalness: .9 });
    for (let s of [-1, 1]) mk(T, new T.SphereGeometry(.055, 12, 8), gm, F, s * wTop * .7, top - .02, f.front(top) * .55);
    let ch = mk(T, new T.CylinderGeometry(.012, .012, wTop * 1.3, 6), gm, F, 0, top - .03, f.front(top) * .58); ch.rotation.z = Math.PI / 2;
    return piv;
  }
};

const GARMENT = {
  body_cape: { shell: null },
  body_shirt: { shell: 'shirt' },
  body_tank: { shell: 'tank' },
  body_robe: { shell: 'robe', rough: .95 },
  body_tux: { shell: 'tux', rough: .55 },
  body_hoodie: { shell: 'hoodie', rough: .9 },
  body_kimono: { shell: 'kimono', rough: .6 },
  body_armor: { shell: 'armor', rough: .38, metal: .35 },
  body_xmas: { shell: 'xmas', rough: .95 },
  body_overall: { shell: 'overall', rough: .85 }
};
const EXTRA_OF = { body_cape: 'cape', body_shirt: 'shirt', body_tank: 'tank', body_robe: 'robe', body_tux: 'tux', body_hoodie: 'hoodie', body_kimono: 'kimono', body_armor: 'armor', body_xmas: 'xmas', body_overall: 'overall' };

// Ultimi omini vestiti (per i controlli automatici).
export const dressLog = [];

// Veste l'omino. Ritorna { parts, hidden, anim } da passare a undress, o null se il busto non si trova.
export function dress(T, k, id, o = {}) {
  let def = GARMENT[id]; if (!def) return null;
  let t = o.torso ? { mesh: o.torso, deco: o.torsoDeco || [], R: o.r ?? .34 } : findTorso(T, k, o.r ?? .34);
  if (!t) return null;
  let torso = t.mesh, geo = torso.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
  let c0 = geo.boundingBox.getCenter(new T.Vector3());
  // direzione "davanti" nel sistema del busto
  k.g.updateWorldMatrix(true, true);
  // il viso guarda verso -z della testa (o ruotato di yaw): è il riferimento più sicuro in ogni minigioco
  let yaw = o.yaw || 0, fw = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).transformDirection((k.head || k.g).matrixWorld);
  let inv = new T.Matrix4().copy(torso.matrixWorld).invert(); fw.transformDirection(inv); fw.y = 0; if (fw.lengthSq() < 1e-6) fw.set(0, 0, -1); fw.normalize();
  let a = Math.atan2(-fw.x, -fw.z);
  // telaio: figlio del busto, centrato, ruotato con il davanti verso -z
  let F = new T.Group(); F.name = 'outfitBody'; F.position.copy(c0); F.rotation.y = a; F.userData.outfit = true; torso.add(F);
  let toFrame = new T.Matrix4().makeTranslation(-c0.x, -c0.y, -c0.z).premultiply(new T.Matrix4().makeRotationY(-a));
  let S = 1.045, f = profile(T, geo, toFrame, S);
  let W = Math.max(...[.3, .5, .7].map(q => f.side(f.ymin + (f.ymax - f.ymin) * q))), H = (f.ymax - f.ymin) / 2, D = Math.max(-f.front(0), f.back(0));
  let tm = Array.isArray(torso.material) ? torso.material[0] : torso.material;
  let base = (o.color ? new T.Color(o.color) : tm?.color?.clone?.()) || new T.Color('#4fa8ff');
  let hsl = {}; base.getHSL(hsl);
  let acc = new T.Color().setHSL((hsl.h + .5) % 1, .75, .55); if (id === 'body_xmas') acc = hsl.h < .1 || hsl.h > .9 ? new T.Color('#1f9d4a') : new T.Color('#e3262f');
  let cols = { base, dark: base.clone().multiplyScalar(.45), light: base.clone().lerp(new T.Color('#ffffff'), .6), acc, c: c0, e: new T.Vector3(W, H, D).multiplyScalar(S), a, W, H, D };
  let parts = [F], hidden = [], shellMat = null;
  if (def.shell) {
    shellMat = shellMaterial(T, def.shell, cols, def);
    let sh = new T.Mesh(geo, shellMat); sh.name = 'outfitShell'; sh.userData.outfit = true; sh.castShadow = true; sh.receiveShadow = true;
    sh.scale.setScalar(S); sh.position.copy(c0).multiplyScalar(1 - S); torso.add(sh); parts.push(sh);
    // le cose attaccate al busto (cinture, pance) finiscono sotto l'abito
    for (let x of t.deco) if (x.visible) { x.visible = false; hidden.push(x) }
    // il disegno è nello spazio del busto: il guscio usa la stessa geometria
    cols.c.copy(c0); cols.e.set(W / S, H / S, D / S);
  }
  let anim = [];
  let extra = EXTRA[EXTRA_OF[id]];
  if (extra) { let r = extra(T, F, f, { ...cols, W, H, D }, shellMat || stdMat(T, base)); if (r?.userData?.cape) anim.push(r) }
  dressLog.push({ g: k.g, id, torso, W, H, D }); if (dressLog.length > 12) dressLog.shift();
  return { parts, hidden, anim };
}
export function undress(d) {
  if (!d) return;
  for (let x of d.hidden || []) x.visible = true;
  for (let p of d.parts || []) p.parent?.remove(p);
}
