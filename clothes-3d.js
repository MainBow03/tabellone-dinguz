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
  // Maglietta basic: cotone, stellina sul petto, orlo
  tee: `
    vec3 col = uCol * (.95 + .05 * sin(n.x * 120.) * sin(n.y * 120.));
    if (front > .0) col = mix(col, vec3(1.), star5(n.xy - vec2(-.38, .35), .15));
    if (n.y < -.88) col = uDark * 1.3;
  `,
  // Camicia hawaiana: ibischi e foglie, colletto aperto con canottiera bianca sotto
  hawaii: `
    vec3 col = uCol;
    vec2 cell = vec2((n.x + n.z) * 2.4, n.y * 2.4); vec2 id = floor(cell), f = fract(cell) - .5;
    float h = fract(sin(dot(id, vec2(27.1, 61.7))) * 43758.5);
    vec2 lf = f - vec2(.22, -.2); lf = mat2(.7, -.7, .7, .7) * lf;
    col = mix(col, uAcc * .8, step(length(lf * vec2(1., 2.6)), .2));
    vec2 g = f - (vec2(h, fract(h * 9.)) - .5) * .25; float a = atan(g.y, g.x), l = length(g);
    col = mix(col, mix(vec3(1., .95, .9), uLight, .4), step(l, .2 * (.55 + .45 * abs(cos(a * 2.5)))));
    col = mix(col, vec3(1., .82, .2), step(l, .05));
    if (front > .0) {
      if (abs(n.x) < .05) col = uDark;
      if (n.y > .45 && abs(n.x) < (n.y - .45) * 1.1) col = vec3(.96);
    }
  `,
  // Body da ballerina con brillantini
  leotard: `
    vec3 col = uCol * (.9 + .1 * sin(n.y * 40.));
    vec2 c = vec2((n.x + n.z) * 9., n.y * 9.); vec2 id = floor(c); float h = fract(sin(dot(id, vec2(12.3, 45.6))) * 9871.3);
    col = mix(col, vec3(1.), step(.86, h) * step(length(fract(c) - .5), .12));
  `,
  // Maglietta a righe da spiaggia
  stripes: `
    vec3 col = mix(uCol, vec3(1.), step(.5, fract(n.y * 3.5 + .25)));
    col *= .95 + .05 * sin(n.x * 120.);
  `,
  // Zucca di Halloween: spicchi e faccia intagliata che brilla
  pumpkin: `
    float ang = atan(n.x, -n.z), rib = abs(sin(ang * 4.));
    vec3 col = uCol * (.7 + .3 * pow(rib, .4));
    if (front > .25) {
      vec2 p = n.xy; float carve = 0.;
      for (int i = 0; i < 2; i++) { vec2 q = p - vec2(i == 0 ? -.33 : .33, .22); carve += step(-.13, -q.y + .0) * step(q.y, .1) * step(abs(q.x), (q.y + .13) * .75) ; }
      vec2 nq = p - vec2(0., -.02); carve += step(nq.y, .06) * step(-.06, nq.y) * step(abs(nq.x), (.06 - nq.y) * .6);
      vec2 m = p - vec2(0., -.33); float teeth = step(.5, fract(m.x * 5.)) ;
      carve += step(abs(m.x), .48 - abs(m.y) * .3) * step(-.12 + teeth * .07 * step(.0, m.y) , m.y) * step(m.y, .12 - teeth * .07 * step(m.y, .0));
      col = mix(col, vec3(1.6, 1.15, .3), min(1., carve));
    }
  `,
  // Tuta da scheletro: costole, sterno, bacino, colonna sulla schiena
  skeleton: `
    vec3 col = uDark * .55 + vec3(.03);
    vec3 bone = vec3(.95, .94, .88);
    float ax = abs(n.x);
    if (front > .0) {
      float yy = n.y + ax * .28;
      if (ax < .06 && n.y > -.15 && n.y < .75) col = bone;
      if (yy > -.1 && yy < .8 && ax > .08 && ax < .72 - abs(yy - .35) * .4 && fract(yy * 4.2) < .38) col = bone;
      float pv = length(vec2(n.x * 1.1, n.y + .78));
      if (n.y < -.45 && pv < .55 && pv > .25) col = bone;
    } else {
      if (ax < .07 && fract(n.y * 7.) < .62 && n.y > -.7) col = bone;
      if (length(vec2(ax - .38, (n.y - .4) * 1.4)) < .2) col = bone;
    }
    col = mix(col, uCol, .12);
  `,
  // Panciotto da vampiro: giacca nera, gilet del colore del giocatore, jabot bianco
  vamp: `
    vec3 col = vec3(.06) * (.9 + .1 * sin((n.x + n.y) * 160.));
    if (front > .0 && n.y > -.6) {
      float ax = abs(n.x);
      if (ax < (n.y + .6) * .42) col = uCol * (.85 + .15 * step(.5, fract(n.y * 14.)));
      if (n.y > .2 && ax < (n.y - .2) * .45) col = vec3(.97) * (.9 + .1 * sin(n.y * 90.));
      if (ax < .025 && n.y < .2 && fract(n.y * 5.) < .3) col = vec3(.9, .75, .3);
    }
  `,
  // Tuta da coniglio pasquale: pelo morbido e pancia bianca
  bunny: `
    vec3 col = uCol * (.88 + .12 * sin(n.x * 70. + sin(n.y * 50.) * 2.) * sin(n.y * 60.));
    if (front > .0 && length(vec2(n.x / .58, (n.y + .12) / .75)) < 1.) col = vec3(.97) * (.92 + .08 * sin(n.y * 80.) * sin(n.x * 80.));
  `,
  // Uovo di Pasqua decorato
  egg: `
    vec3 col = uLight;
    float zz = abs(fract((n.x + n.z) * 3.) - .5);
    if (abs(n.y - .38 - (zz - .25) * .25) < .07) col = uCol;
    if (abs(n.y - .12) < .06) col = uAcc;
    if (abs(n.y + .12) < .05) col = vec3(1.);
    vec2 d = vec2(fract((n.x + n.z) * 4.) - .5, fract((n.y + .4) * 6.) - .5);
    if (n.y < -.2 && n.y > -.62 && length(d) < .2) col = uCol;
    if (n.y > .62) col = mix(uLight, vec3(1.), .5);
    if (n.y < -.72) col = uCol * .9;
    col *= .94 + .06 * smoothstep(-1., 1., n.y);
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
  `,
  // Tuta da astronauta: bianca imbottita, fasce del colore del giocatore, toppa e zip
  space: `
    vec3 col = vec3(.93, .94, .96) * (.93 + .07 * smoothstep(.0, .25, abs(fract(n.y * 3.5) - .5)));
    float ax = abs(n.x);
    if (abs(n.y + .5) < .08) col = uCol;
    if (n.y > .5 && ax > .62) col = uCol;
    if (front > .0) {
      if (ax < .018 && n.y < .1) col = vec3(.55);
      float pd = length((n.xy - vec2(.5, .45)) * vec2(1., 1.2));
      if (pd < .15) col = uAcc; if (abs(pd - .15) < .02) col = vec3(1.);
    }
  `,
  // Divisa da marinaio: bianca, scollo a V con maglia a righe, colletto quadrato dietro
  sailor: `
    vec3 col = vec3(.96) * (.95 + .05 * sin(n.x * 140.));
    float ax = abs(n.x);
    if (n.y < -.72) col = uCol;
    if (front > .0) {
      float v = (n.y - .1) * .8, e = ax - v;
      if (e < .0) col = mix(vec3(.97), uCol, step(.5, fract(n.y * 9.)));
      else if (e < .14 && n.y > .1) { col = uCol; if (abs(e - .08) < .015) col = vec3(1.); }
    } else if (n.y > .05 && ax < .7) {
      col = uCol; float b = min(.7 - ax, n.y - .05); if (abs(b - .07) < .016) col = vec3(1.);
    }
  `,
  // Costume da ape: righe del colore del giocatore e nere, pelo morbido
  bee: `
    float fz = .88 + .12 * sin(n.x * 80. + sin(n.y * 60.) * 2.) * sin(n.y * 70. + n.z * 40.);
    float band = smoothstep(.46, .54, fract(n.y * 1.6 + .15));
    vec3 col = mix(uCol * 1.05, vec3(.05, .04, .03), band) * fz;
  `,
  // Giubbotto da rocker: pelle scura con riflessi, maglietta colorata sotto, stella sulla schiena
  leather: `
    vec3 col = (uDark * .35 + vec3(.035)) * (.9 + .1 * sin((n.x * 1.3 + n.y) * 50.));
    float ax = abs(n.x);
    if (front > .0) {
      float lap = .2 + max(.0, n.y - .3) * .5;
      if (ax < lap && n.y > -.55) col = uCol * (.95 + .05 * sin(n.y * 200.));
      if (abs(ax - lap) < .02 && n.y > -.55) col = vec3(.7, .72, .76);
    } else if (star5((n.xy - vec2(.0, .2)) * vec2(1., 1.05), .5) > .5) col = uCol;
    if (n.y < -.75) col = uDark * .5 + vec3(.03);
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

// Materiale col disegno per un pezzo costruito direttamente nel telaio (zucca, uovo): centro 0, raggi e.
function frameMaterial(T, id, cols, e, opts) { return shellMaterial(T, id, { ...cols, c: new T.Vector3(), e, a: 0 }, opts) }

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

// Mantello: lungo dalle spalle, fuori il colore scelto, dentro più scuro (o un altro colore), bordo dorato.
function capeCore(T, F, f, c, o) {
  let top = f.ymax - c.H * .1, L = o.L ?? c.H * 2.6, wTop = f.side(top) * 1.05, zb = f.back(top), outer = o.outer || c.base, trim = o.trim === undefined ? '#e9b949' : o.trim;
  let geo = new T.PlaneGeometry(1, 1, 14, 18), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let u = p.getX(i) + .5, v = .5 - p.getY(i), th = (u - .5) * Math.PI * .95, R = 1 + v * .75;
    let x = Math.sin(th) * wTop * R, z = Math.cos(th) * (zb + .04) * (1 + v * .5) + v * c.D * .35, wav = Math.sin(u * Math.PI * 6) * .03 * v;
    p.setXYZ(i, x + wav * .4, -v * L, z + wav);
  }
  geo.computeVertexNormals();
  let tex = canvasTex(T, 64, 256, (x, w, h) => { x.fillStyle = css(outer); x.fillRect(0, 0, w, h); let gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffff22'); gr.addColorStop(1, '#00000033'); x.fillStyle = gr; x.fillRect(0, 0, w, h); if (trim) { x.fillStyle = trim; x.fillRect(0, h - 18, w, 10); x.fillStyle = '#fff3c2'; x.fillRect(0, h - 22, w, 3) } });
  tex.flipY = true;
  let m = new T.MeshStandardMaterial({ map: tex, roughness: .55, side: T.DoubleSide }), inner = o.inner ? new T.Color(o.inner) : null;
  m.onBeforeCompile = sh => { sh.uniforms.uInner = { value: inner || new T.Color(0, 0, 0) }; sh.fragmentShader = 'uniform vec3 uInner;\n' + sh.fragmentShader.replace('#include <map_fragment>', inner ? '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = uInner * .8;' : '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= .35;') };
  m.customProgramCacheKey = () => 'cape-inner-' + (inner ? 'c' : 'd');
  let piv = new T.Group(); piv.position.set(0, top, 0); F.add(piv); piv.userData.cape = 1;
  mk(T, geo, m, piv);
  // colletto: basso e scuro, o alto e rigido da vampiro
  let cm = new T.MeshStandardMaterial({ color: o.tall ? (inner || c.dark) : c.dark, roughness: .6, side: T.DoubleSide });
  let coll = mk(T, new T.CylinderGeometry(o.tall ? 1.7 : 1, o.tall ? 1.05 : 1.15, c.H * (o.tall ? .62 : .3), 24, 1, true, Math.PI * 1.55, Math.PI * .9), cm, F, 0, top + c.H * (o.tall ? .26 : .08), 0);
  coll.scale.set(wTop * (o.tall ? .95 : .62), 1, zb * (o.tall ? 1.15 : .8)); if (o.tall) coll.userData.collar = true;
  if (o.tall) { let back = mk(T, new T.CylinderGeometry(1.72, 1.07, c.H * .63, 24, 1, true, Math.PI * 1.55, Math.PI * .9), new T.MeshStandardMaterial({ color: outer, roughness: .6, side: T.DoubleSide }), F, 0, top + c.H * .26, .005); back.scale.set(wTop * .97, 1, zb * 1.17); back.userData.collar = true }
  let gm = new T.MeshStandardMaterial({ color: '#ffd24a', roughness: .25, metalness: .9 });
  for (let s of [-1, 1]) mk(T, new T.SphereGeometry(.055, 12, 8), gm, F, s * wTop * .7, top - .02, f.front(top) * .55);
  let ch = mk(T, new T.CylinderGeometry(.012, .012, wTop * 1.3, 6), gm, F, 0, top - .03, f.front(top) * .58); ch.rotation.z = Math.PI / 2;
  return piv;
}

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
    hood.scale.set(c.W * .95, c.H * .42, c.D * .75); hood.rotation.x = 1.98; hood.material.side = T.DoubleSide; hood.userData.hood = true;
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
  cape(T, F, f, c) { return capeCore(T, F, f, c, {}) },
  tee(T, F, f, c) {
    let top = f.ymax - c.H * .06; mk(T, ellipseRing(T, f.side(top) * .55, Math.max(-f.front(top), f.back(top)) * .55, .045), stdMat(T, c.dark, .8), F, 0, top, 0);
  },
  hawaii(T, F, f, c) {
    EXTRA.shirt(T, F, f, { ...c, base: c.base }, null, true);
    // collana di fiori
    let top = f.ymax - c.H * .18, w = f.side(top) * .78, d = Math.max(-f.front(top), f.back(top)) * .95, cols = ['#ff5fa2', '#ffd23a', '#ffffff', '#ff8a3a'];
    for (let i = 0; i < 16; i++) { let a = i / 16 * Math.PI * 2, x = Math.sin(a) * w, z = -Math.cos(a) * d, y = top - Math.max(0, Math.cos(a)) * c.H * .28; let fl = mk(T, new T.IcosahedronGeometry(.055, 1), stdMat(T, cols[i % 4], .6), F, x, y, z); fl.scale.set(1, .7, 1) }
  },
  tutu(T, F, f, c) {
    let y = f.ymin + c.H * .55, w = f.side(y), d = Math.max(-f.front(y), f.back(y));
    for (let k = 0; k < 3; k++) {
      let g = new T.CylinderGeometry(1, 1.9 - k * .25, c.H * .16, 56, 2, true), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i), yy = p.getY(i); if (yy < 0) { let a = Math.atan2(x, z), r = 1 + Math.sin(a * 18 + k) * .06; p.setX(i, x * r); p.setZ(i, z * r); p.setY(i, yy + Math.sin(a * 9 + k * 2) * .02) } }
      g.computeVertexNormals(); g.scale(w * 1.02, 1, d * 1.02);
      let m = new T.MeshStandardMaterial({ color: c.light.clone().lerp(c.base, k * .2), roughness: .9, transparent: true, opacity: .88, side: T.DoubleSide, depthWrite: true });
      mk(T, g, m, F, 0, y - k * c.H * .06, 0);
    }
    let bm = stdMat(T, c.light, .6), yb = f.ymax - c.H * .3, zb = f.front(yb) - .02;
    for (let s2 of [-1, 1]) { let w2 = mk(T, new T.ConeGeometry(.07, .14, 4), bm, F, s2 * .07, yb, zb); w2.rotation.z = s2 * Math.PI / 2; w2.scale.z = .45 }
    mk(T, new T.SphereGeometry(.035, 8, 6), bm, F, 0, yb, zb);
  },
  duckring(T, F, f, c) {
    let y = f.ymin + c.H * .55, w = f.side(y), d = Math.max(-f.front(y), f.back(y)), R = Math.max(w, d) * 1.28 + .1;
    let g = new T.TorusGeometry(R, .19, 16, 48); g.rotateX(Math.PI / 2); g.scale(1, 1, (d * 1.28 + .1) / R);
    let rm = new T.MeshStandardMaterial({ color: c.base, roughness: .25, metalness: 0 }); mk(T, g, rm, F, 0, y, 0);
    // testa di paperella davanti
    let zf = -(d * 1.28 + .1), hd = mk(T, new T.SphereGeometry(.17, 16, 12), rm, F, 0, y + .26, zf - .02);
    mk(T, new T.SphereGeometry(.13, 14, 10), rm, F, 0, y + .1, zf).scale.set(1, .8, 1.1);
    let bk = mk(T, new T.SphereGeometry(.08, 12, 8), stdMat(T, '#ff9a1f', .4), F, 0, y + .23, zf - .17); bk.scale.set(1.2, .45, 1.3);
    for (let s2 of [-1, 1]) mk(T, new T.SphereGeometry(.03, 8, 6), stdMat(T, '#111', .2), F, s2 * .075, y + .32, zf - .13);
  },
  barrel(T, F, f, c) {
    let y0 = f.ymin - c.H * .1, y1 = f.ymin + c.H * 1.45, w = Math.max(...[.2, .5, .8].map(q => f.side(f.ymin + c.H * 2 * q))), d = Math.max(-f.front(0), f.back(0)), R = Math.max(w, d) * 1.18;
    let pts = []; for (let i = 0; i <= 12; i++) { let t = i / 12; pts.push(new T.Vector2(R * (.86 + .14 * Math.sin(Math.PI * t)), y0 + (y1 - y0) * t)) }
    let g = new T.LatheGeometry(pts, 40);
    let tex = canvasTex(T, 256, 64, (x, W2, H2) => { for (let i = 0; i < 16; i++) { x.fillStyle = ['#8a5a2b', '#9c6a35', '#7a4e24', '#a5733c'][i % 4]; x.fillRect(i * 16, 0, 16, H2); x.fillStyle = '#4a2c12'; x.fillRect(i * 16, 0, 1.5, H2) } for (let k = 0; k < 40; k++) { x.fillStyle = '#00000018'; x.fillRect(Math.random() * W2, Math.random() * H2, 8, 1) } });
    tex.wrapS = T.RepeatWrapping;
    mk(T, g, new T.MeshStandardMaterial({ map: tex, roughness: .8, side: T.DoubleSide }), F);
    let hm = new T.MeshStandardMaterial({ color: c.base.clone().lerp(new T.Color('#888888'), .35), roughness: .35, metalness: .6 });
    for (let t of [.1, .9, .5]) { let yy = y0 + (y1 - y0) * t, rr = R * (.86 + .14 * Math.sin(Math.PI * t)) + .012, tg = new T.TorusGeometry(rr, .025, 6, 40); tg.rotateX(Math.PI / 2); mk(T, tg, hm, F, 0, yy, 0) }
    // bretelle
    let sm = stdMat(T, c.base, .7), top = f.ymax;
    for (let s2 of [-1, 1]) { let x = s2 * c.W * .38; let pts2 = [new T.Vector3(x, y1 - .02, -R * .92), new T.Vector3(x, top - c.H * .1, f.front(top - c.H * .1) * 1.05), new T.Vector3(x, top + .02, 0), new T.Vector3(x, top - c.H * .1, f.back(top - c.H * .1) * 1.05), new T.Vector3(x, y1 - .02, R * .92)]; mk(T, new T.TubeGeometry(new T.CatmullRomCurve3(pts2), 24, .028, 6), sm, F) }
  },
  pumpkin(T, F, f, c, mat, cols) {
    let w = Math.max(...[.3, .5, .7].map(q => f.side(f.ymin + c.H * 2 * q))) * 1.32, d = Math.max(-f.front(0), f.back(0)) * 1.4, h = c.H * 1.02, cy = -c.H * .12;
    let g = new T.SphereGeometry(1, 48, 28), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, -z), k = 1 + .07 * Math.abs(Math.sin(a * 4)) - .07, yy = y * (1 - .12 * (1 - Math.abs(y))); p.setXYZ(i, x * w * k, yy * h, z * d * k) }
    // apertura per il collo
    g.computeVertexNormals();
    let e = new T.Vector3(w, h, d), m = frameMaterial(T, 'pumpkin', cols, e, { rough: .5 });
    mk(T, g, m, F, 0, cy, 0);
    // foglie verdi intorno al collo
    let lm = stdMat(T, '#3f9a3a', .6), top = cy + h * .93;
    for (let i = 0; i < 6; i++) { let a = i / 6 * Math.PI * 2 + .3, lf = mk(T, new T.SphereGeometry(.09, 10, 6), lm, F, Math.sin(a) * c.W * .55, top, -Math.cos(a) * c.D * .55); lf.scale.set(1.4, .35, .8); lf.rotation.y = -a }
  },
  vampire(T, F, f, c) {
    let piv = capeCore(T, F, f, c, { L: c.H * 2.2, outer: new T.Color('#0d0b10'), inner: c.base, trim: null, tall: true });
    let y = f.ymax - c.H * .18; mk(T, new T.OctahedronGeometry(.06, 0), new T.MeshStandardMaterial({ color: '#d1122f', roughness: .15, metalness: .3, emissive: '#400008' }), F, 0, y, f.front(y) - .03);
    return piv;
  },
  bunny(T, F, f, c) {
    EXTRA.hoodie(T, F, f, c, null, true);
    let top = f.ymax, zb = f.back(top - c.H * .2) * .55, pm = stdMat(T, '#ffb3c8', .7), em = stdMat(T, c.base, .85);
    for (let s2 of [-1, 1]) {
      let ear = mk(T, new T.CapsuleGeometry(.1, .62, 6, 12), em, F, s2 * c.W * .32, top + c.H * .7, zb + .02); ear.scale.z = .45; ear.rotation.set(-.25, 0, s2 * -.18); ear.userData.ears = true;
      let inr = mk(T, new T.CapsuleGeometry(.06, .5, 6, 10), pm, ear, 0, 0, -.06); inr.scale.z = .5;
    }
    let tail = mk(T, new T.IcosahedronGeometry(.15, 3), stdMat(T, '#ffffff', .95), F, 0, f.ymin + c.H * .3, f.back(f.ymin + c.H * .3) + .08);
    let tp = tail.geometry.attributes.position; for (let i = 0; i < tp.count; i++) { let k = 1 + Math.sin(i * 12.9) * .12; tp.setXYZ(i, tp.getX(i) * k, tp.getY(i) * k, tp.getZ(i) * k) } tail.geometry.computeVertexNormals();
  },
  egg(T, F, f, c, mat, cols) {
    let w = Math.max(...[.3, .5, .7].map(q => f.side(f.ymin + c.H * 2 * q))) * 1.3, d = Math.max(-f.front(0), f.back(0)) * 1.35, h = c.H * 1.18, cy = -c.H * .05;
    let pts = []; for (let i = 0; i <= 24; i++) { let t = i / 24, a = Math.PI * t, r = Math.sin(a) * (1 - .14 * Math.cos(a)); pts.push(new T.Vector2(Math.max(.001, r), -Math.cos(a))) }
    // in cima resta un buco per il collo
    pts = pts.filter(q => q.y < .9);
    let g = new T.LatheGeometry(pts, 48); g.scale(w, h, d); g.computeVertexNormals();
    let m = frameMaterial(T, 'egg', cols, new T.Vector3(w, h, d), { rough: .35 });
    m.side = T.DoubleSide; mk(T, g, m, F, 0, cy, 0);
  },
  space(T, F, f, c) {
    let wm = stdMat(T, '#eef0f4', .6), gm = new T.MeshStandardMaterial({ color: '#a9b0bc', roughness: .3, metalness: .8 });
    // anello del casco intorno al collo
    let top = f.ymax - c.H * .04;
    mk(T, ellipseRing(T, f.side(top) * .55, Math.max(-f.front(top), f.back(top)) * .55, .07), gm, F, 0, top, 0);
    // pannello di controllo sul petto
    let y = f.ymin + c.H * 1.25, z = f.front(y) - .03, pn = mk(T, new T.BoxGeometry(c.W * .62, c.H * .42, .08), wm, F, 0, y, z);
    pn.rotation.x = -.08;
    let cols = ['#ff4a4a', '#ffd23a', '#4aff8a'];
    for (let i = 0; i < 3; i++) { let b = mk(T, new T.CylinderGeometry(.03, .03, .03, 10), new T.MeshStandardMaterial({ color: cols[i], emissive: cols[i], emissiveIntensity: .7 }), F, (i - 1) * c.W * .16, y + c.H * .06, z - .045); b.rotation.x = Math.PI / 2 }
    mk(T, new T.BoxGeometry(c.W * .4, c.H * .08, .02), new T.MeshStandardMaterial({ color: '#2a3a5a', emissive: '#3a8aff', emissiveIntensity: .5 }), F, 0, y - c.H * .1, z - .045);
    // zaino con l'ossigeno
    let yb = f.ymin + c.H * 1.15, zb = f.back(yb), bp = mk(T, new T.BoxGeometry(c.W * 1.15, c.H * 1.15, c.D * .45), wm, F, 0, yb, zb + c.D * .2); bp.userData.collar = true;
    for (let s of [-1, 1]) { mk(T, new T.CylinderGeometry(c.W * .14, c.W * .14, c.H * 1.0, 14), new T.MeshStandardMaterial({ color: c.base, roughness: .4, metalness: .3 }), F, s * c.W * .3, yb, zb + c.D * .5).userData.collar = true }
    // tubo dallo zaino al pannello, sopra la spalla destra
    let pts = [new T.Vector3(c.W * .3, yb + c.H * .55, zb + c.D * .3), new T.Vector3(c.W * .38, f.ymax + .02, 0), new T.Vector3(c.W * .26, y + c.H * .2, z)];
    mk(T, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, .03, 8), gm, F).userData.collar = true;
  },
  sailor(T, F, f, c) {
    // fazzoletto rosso annodato sul davanti
    let rm = stdMat(T, '#d8262f', .6), y = f.ymin + c.H * 1.3, z = f.front(y) - .03;
    let kn = mk(T, new T.SphereGeometry(.07, 12, 8), rm, F, 0, y, z); kn.scale.set(1.2, .9, .7);
    for (let s of [-1, 1]) { let t = mk(T, new T.ConeGeometry(.07, .26, 4), rm, F, s * .06, y - .15, z + .01); t.rotation.z = Math.PI + s * .3; t.scale.z = .3 }
  },
  bee(T, F, f, c) {
    // pungiglione
    let y = f.ymin + c.H * .45, st = mk(T, new T.ConeGeometry(.07, .22, 10), stdMat(T, '#151210', .5), F, 0, y, f.back(y) + .08); st.rotation.x = Math.PI / 2;
    // ali che sbattono
    let wm = new T.MeshStandardMaterial({ color: '#f4fbff', emissive: '#6a8aa0', roughness: .1, transparent: true, opacity: .6, side: T.DoubleSide, depthWrite: false });
    let yw = f.ymin + c.H * 1.45, zw = f.back(yw);
    for (let s of [-1, 1]) {
      let piv = new T.Group(); piv.position.set(s * c.W * .12, yw, zw + .02); piv.userData.flap = s; piv.userData.outfit = true; F.add(piv);
      for (let k = 0; k < 2; k++) {
        let w = mk(T, new T.SphereGeometry(1, 20, 10), wm, piv, s * c.W * (.75 - k * .2), k ? -c.H * .3 : c.H * .28, .02);
        w.scale.set(c.W * (.8 - k * .3), c.H * (.36 - k * .12), .015); w.rotation.z = s * (k ? -.45 : .5); w.castShadow = false;
        let rim = mk(T, ellipseRing(T, 1, 1, .02, 32), stdMat(T, '#3a3a3a', .5), w); rim.rotation.x = Math.PI / 2; rim.castShadow = false;
      }
    }
  },
  rocker(T, F, f, c) {
    let mm = new T.MeshStandardMaterial({ color: '#cfd3da', roughness: .25, metalness: .9 });
    // borchie sulle spalle
    let top = f.ymax - c.H * .16;
    for (let s of [-1, 1]) for (let i = 0; i < 3; i++) {
      let x = s * f.side(top) * (.45 + i * .18), yy = top - i * .02, b = mk(T, new T.ConeGeometry(.03, .05, 8), mm, F, x, yy + .02, 0);
      b.rotation.z = -s * .4;
    }
    // cintura del giubbotto con fibbia
    let y = f.ymin + c.H * .18, w = f.side(y) * 1.05, d = Math.max(-f.front(y), f.back(y)) * 1.05;
    mk(T, ellipseRing(T, w, d, .045), stdMat(T, '#101012', .35), F, 0, y, 0);
    mk(T, new T.BoxGeometry(.11, .08, .03), mm, F, w * .4, y, f.front(y) * 1.05 - .02);
    // colletto rovesciato
    let tc = f.ymax - c.H * .1;
    for (let s of [-1, 1]) { let fl = mk(T, new T.BoxGeometry(.16, .12, .025), stdMat(T, '#141416', .35), F, s * f.side(tc) * .42, tc, f.front(tc) * .62); fl.rotation.set(-.5, s * .5, s * .35) }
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
  body_overall: { shell: 'overall', rough: .85 },
  body_tee: { shell: 'tee', rough: .85 },
  body_hawaii: { shell: 'hawaii', rough: .7 },
  body_tutu: { shell: 'leotard', rough: .5 },
  body_duckring: { shell: 'stripes', rough: .8 },
  body_barrel: { shell: null },
  body_pumpkin: { shell: null },
  body_skeleton: { shell: 'skeleton', rough: .8 },
  body_vampire: { shell: 'vamp', rough: .5 },
  body_bunny: { shell: 'bunny', rough: .95 },
  body_egg: { shell: null },
  body_space: { shell: 'space', rough: .7 },
  body_sailor: { shell: 'sailor', rough: .8 },
  body_bee: { shell: 'bee', rough: .95 },
  body_rocker: { shell: 'leather', rough: .32 }
};
const EXTRA_OF = { body_cape: 'cape', body_shirt: 'shirt', body_tank: 'tank', body_robe: 'robe', body_tux: 'tux', body_hoodie: 'hoodie', body_kimono: 'kimono', body_armor: 'armor', body_xmas: 'xmas', body_overall: 'overall', body_tee: 'tee', body_hawaii: 'hawaii', body_tutu: 'tutu', body_duckring: 'duckring', body_barrel: 'barrel', body_pumpkin: 'pumpkin', body_skeleton: null, body_vampire: 'vampire', body_bunny: 'bunny', body_egg: 'egg', body_space: 'space', body_sailor: 'sailor', body_bee: 'bee', body_rocker: 'rocker' };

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
  if (extra) { let r = extra(T, F, f, { ...cols, W, H, D }, shellMat || stdMat(T, base), { ...cols, c: undefined }); if (r?.userData?.cape) anim.push(r) }
  F.traverse(x => { if (x.userData.flap) anim.push(x) });
  // Abbinamenti: niente pezzi che si compenetrano con cappelli e capelli
  const LONG = ['hair_long', 'hair_afro', 'hair_ponytail', 'hair_pigtails', 'hair_bob', 'hair_braid', 'hair_curly'];
  F.traverse(x => {
    if (x.userData.hood && LONG.includes(o.hair)) x.visible = false;           // cappuccio sotto i capelli lunghi
    if (x.userData.ears && (o.hat || o.hair === 'hair_afro')) x.visible = false; // orecchie da coniglio con un cappello
    if (x.userData.collar && LONG.includes(o.hair)) x.visible = false;          // colletto alto e zaino dell'astronauta contro coda e capelli lunghi
  });
  dressLog.push({ g: k.g, id, torso, W, H, D }); if (dressLog.length > 12) dressLog.shift();
  return { parts, hidden, anim };
}
export function undress(d) {
  if (!d) return;
  for (let x of d.hidden || []) x.visible = true;
  for (let p of d.parts || []) p.parent?.remove(p);
}
