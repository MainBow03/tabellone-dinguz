// Star Party · Capigliature del negozio per gli omini 3D.
// Ogni acconciatura è fatta di tante ciocche (calotta, frangia, punte, code, ricci) fuse in una sola geometria
// con colori per vertice (radici più scure, punte più chiare): una sola chiamata di disegno per parte.
// La geometria è divisa in "sopra" (si nasconde sotto un cappello) e "sotto" (frangia, lati, code: restano).
// Misure in raggi della testa: origine al centro della testa, davanti = -z, su = +y.
import { HAIR_COLORS } from './shop-items.js?v=7';

const cache = new WeakMap();
const HAT_LINE = .5;   // sopra questa quota il cappello copre i capelli

function C(T) { let c = cache.get(T); if (!c) { c = { geo: {}, mat: {} }; cache.set(T, c) } return c }

// ---------- strumenti ----------
// Raccoglie triangoli (posizioni, normali, luminosità) in un'unica geometria non indicizzata.
class Builder {
  constructor(T) { this.T = T; this.pos = []; this.nor = []; this.lum = []; this.m = new T.Matrix4(); this.n = new T.Matrix3(); this.v = new T.Vector3() }
  // add(geometria, matrice, funzione luminosità (x,y,z locali, t lungo la ciocca) -> 0..1)
  add(g, matrix, lum = () => 1, keep = null) {
    let T = this.T; g = g.index ? g.toNonIndexed() : g; if (!g.attributes.normal) g.computeVertexNormals();
    let p = g.attributes.position, nn = g.attributes.normal, nm = this.n.getNormalMatrix(matrix), v = this.v, h0 = Infinity, h1 = -Infinity;
    for (let i = 0; i < p.count; i++) { let y = p.getY(i); if (y < h0) h0 = y; if (y > h1) h1 = y }
    for (let i = 0; i < p.count; i += 3) {
      if (keep) { let cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; if (!keep(cx, cy, cz)) continue }
      for (let k = i; k < i + 3; k++) {
        let x = p.getX(k), y = p.getY(k), z = p.getZ(k), t = (y - h0) / ((h1 - h0) || 1);
        let L = lum(x, y, z, t);
        v.set(x, y, z).applyMatrix4(matrix); this.pos.push(v.x, v.y, v.z);
        v.set(nn.getX(k), nn.getY(k), nn.getZ(k)).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
        this.lum.push(L);
      }
    }
    return this;
  }
  // Divide in sopra/sotto rispetto alla linea del cappello.
  split() {
    let T = this.T, out = { top: [[], [], []], low: [[], [], []] };
    for (let i = 0; i < this.pos.length; i += 9) {
      let cy = (this.pos[i + 1] + this.pos[i + 4] + this.pos[i + 7]) / 3, cx = (this.pos[i] + this.pos[i + 3] + this.pos[i + 6]) / 3, cz = (this.pos[i + 2] + this.pos[i + 5] + this.pos[i + 8]) / 3;
      // sopra la linea e vicino alla testa (le code lontane restano visibili)
      let o = cy > HAT_LINE && Math.hypot(cx, cz) < 1.75 ? out.top : out.low;
      o[0].push(...this.pos.slice(i, i + 9)); o[1].push(...this.nor.slice(i, i + 9)); o[2].push(...this.lum.slice(i / 3, i / 3 + 3));
    }
    const mk = ([p, n, l]) => { if (!p.length) return null; let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); let c = []; for (let x of l) c.push(x, x, x); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeBoundingSphere(); return g };
    return { top: mk(out.top), low: mk(out.low) };
  }
}
const M4 = (T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(sx, sy, sz));
const noise = (x, y, z, s = 1) => Math.sin(x * 12.9 + s) * Math.sin(y * 9.7 + s * 2.1) * Math.sin(z * 11.3 + s * 3.7);

// Calotta di capelli: sfera appena più grande della testa, tagliata sotto l'attaccatura.
// hl(az): quota dell'attaccatura in base all'angolo (az = 0 davanti, ±PI dietro).
function shell(T, b, hl, R = 1.07, lumTop = 1, parting = 0) {
  let g = new T.SphereGeometry(R, 64, 40), p = g.attributes.position;
  // ciocche leggere: piccole onde verticali, e riga in mezzo se richiesta
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i), az = Math.atan2(x, -z), k = 1 + Math.sin(az * 26) * .012 * Math.max(0, .9 - Math.abs(y)) + noise(x, y, z) * .01;
    if (parting && y > .3) k -= Math.exp(-Math.pow(x / .05, 2)) * .03 * (z > -.9 ? 1 : 0);
    let h = hl(az), yy = y / R;
    if (yy < h + .12) {
      // vicino all'attaccatura la calotta si appoggia alla testa: bordo morbido, niente scalini
      let t = Math.min(1, (h + .12 - yy) / .12), ny = yy < h ? h : yy, ring = Math.sqrt(Math.max(0, 1 - ny * ny)) * 1.015, cur = Math.hypot(x, z) || 1, want = ring + (cur * k - ring) * (1 - t);
      p.setXYZ(i, x / cur * want, y * k + (ny - y * k) * t, z / cur * want); continue;
    }
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  b.add(g, new T.Matrix4(), (x, y) => .62 + .38 * Math.min(1, Math.max(0, (y + .6) / 1.6)) * lumTop);
}
// Attaccatura: alta davanti (fronte libera), sopra le orecchie ai lati, bassa dietro (nuca).
const hairline = (front = .42, side = .05, back = -.5) => az => { let a = Math.abs(az) / Math.PI; return a < .22 ? front : a < .5 ? front + (side - front) * (a - .22) / .28 : side + (back - side) * (a - .5) / .5 };

// Ciocca affusolata: un ellissoide allungato, schiacciato e piegato. len lungo y (dalla radice y=0 alla punta y=len).
function lockGeo(T, len, w, flat = .55, bend = 0, seg = 10) {
  let g = new T.LatheGeometry([...Array(seg + 1)].map((_, i) => { let t = i / seg; return new T.Vector2(w * Math.sin(Math.PI * Math.pow(t, .7)) * (1 - t * .35) + .001, t * len) }), 10);
  g.scale(1, 1, flat); let p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let t = p.getY(i) / len; p.setZ(i, p.getZ(i) + bend * t * t) }
  g.computeVertexNormals(); return g;
}
// Mette una ciocca con la radice sulla testa in direzione (dir) e la punta che scende/sporge.
function lockAt(T, b, g, root, rx, ry, rz, s = 1, tip = .35) {
  b.add(g, M4(T, root[0], root[1], root[2], rx, ry, rz, s), (x, y, z, t) => .58 + .42 * Math.min(1, t * 1.2 + tip));
}
function fluffy(T, r, detail, amt, seed) {
  let g = new T.SphereGeometry(r, 16 * detail, 12 * detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = noise(x * 2.2, y * 2.2, z * 2.2, seed) * .6 + noise(x * 5.5, y * 5.5, z * 5.5, seed + 3) * .4, k = 1 + n * amt; p.setXYZ(i, x * k, y * k, z * k) }
  g.computeVertexNormals(); return g;
}

// Capelli che scendono: una sola superficie dalla nuca alle punte, aperta solo sul viso.
// Vicino al viso il bordo si appoggia alla testa, così non si vede mai dentro.
function drape(T, b, { R = 1.08, len = .9, open = .8, front = .55, flare = .06, curl = 0, wave = .015, seed = 5 }) {
  const NA = 96, NU = 44, pos = [], idx = [];
  const ss = (a, c, x) => { let t = Math.min(1, Math.max(0, (x - a) / (c - a))); return t * t * (3 - 2 * t) };
  for (let j = 0; j <= NU; j++) for (let i = 0; i <= NA; i++) {
    let az = -Math.PI + i / NA * Math.PI * 2, u = j / NU, y, r;
    if (u <= .5) { let th = u * Math.PI; y = Math.cos(th) * R; r = Math.sin(th) * R }
    else { let t = (u - .5) / .5; y = -t * len; r = R + flare * t * t - curl * Math.pow(t, 6) }
    // il bordo intorno al viso scende verso la testa
    let fa = Math.abs(az), edge = ss(open + .45, open, fa) * ss(front + .25, front - .05, y);
    if (edge > 0 && y > -1) { let head = Math.sqrt(Math.max(0, 1 - y * y)) * 1.02; r = r + (head - r) * edge }
    r *= 1 + Math.sin(az * 34 + y * 1.5) * wave * Math.min(1, u * 3) + noise(Math.cos(az) * 2, y, Math.sin(az) * 2, seed) * .012;
    pos.push(Math.sin(az) * r, y, -Math.cos(az) * r);
  }
  for (let j = 0; j < NU; j++) for (let i = 0; i < NA; i++) {
    let a = j * (NA + 1) + i, c = a + NA + 1;
    // niente triangoli davanti al viso
    let az = -Math.PI + (i + .5) / NA * Math.PI * 2, y = pos[(a) * 3 + 1];
    if (Math.abs(az) < open && y < front) continue;
    idx.push(a, c, a + 1, a + 1, c, c + 1);
  }
  let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.add(g, new T.Matrix4(), (x, y) => .58 + .42 * Math.min(1, Math.max(0, (y + len) / (len + 1))));
}

// ---------- acconciature ----------
const STYLES = {
  // Ciuffo alto all'indietro, lati corti
  hair_quiff(T, b) {
    shell(T, b, hairline(.5, 0, -.45), 1.06);
    let q = lockGeo(T, 1.05, .3, .6, .25);
    for (let i = 0; i < 9; i++) { let x = (i - 4) * .12, f = 1 - Math.abs(i - 4) / 5; lockAt(T, b, q, [x, .66, -.7], -.45 - f * .1, 0, -x * .6, .75 + f * .45) }
    let back = lockGeo(T, .8, .26, .5, .1);
    for (let i = 0; i < 7; i++) { let a = (i - 3) * .32; lockAt(T, b, back, [Math.sin(a) * .5, .95, -.1], 1.35, a * .4, 0, .9) }
  },
  // Caschetto liscio con frangia dritta
  hair_bob(T, b) {
    drape(T, b, { R: 1.1, len: .62, open: .78, front: .6, flare: .1, curl: .18 });
    let fr = lockGeo(T, .62, .2, .45, -.06);
    for (let i = 0; i < 11; i++) { let x = (i - 5) * .13; lockAt(T, b, fr, [x, .95 - Math.abs(x) * .25, -.62 + Math.abs(x) * .15], Math.PI + .25, 0, x * .25, 1) }
  },
  // Coda di cavallo alta
  hair_ponytail(T, b) {
    shell(T, b, hairline(.5, 0, -.5), 1.06, 1, 0);
    let band = new T.TorusGeometry(.17, .07, 10, 20); b.add(band, M4(T, 0, .62, .98, .5, 0, 0), () => .3);
    let tail = lockGeo(T, 1.9, .3, .8, .55, 16);
    lockAt(T, b, tail, [0, .66, 1.02], Math.PI - .55, 0, 0, 1, .1);
    let side = lockGeo(T, 1.6, .17, .6, .4, 12);
    for (let s of [-1, 1]) lockAt(T, b, side, [s * .07, .66, 1.0], Math.PI - .5, 0, s * .15, .95, .2);
    let fr = lockGeo(T, .55, .22, .45, -.05);
    for (let s of [-1, 1]) for (let i = 0; i < 3; i++) lockAt(T, b, fr, [s * (.2 + i * .17), .9 - i * .1, -.6 + i * .12], Math.PI + .3, 0, s * (.4 + i * .2), 1);
  },
  // Due codini ai lati
  hair_pigtails(T, b) {
    shell(T, b, hairline(.5, 0, -.45), 1.06, 1, 1);
    for (let s of [-1, 1]) {
      let band = new T.TorusGeometry(.14, .06, 10, 18); b.add(band, M4(T, s * 1.0, .32, .2, 0, Math.PI / 2, 0), () => .3);
      let tail = lockGeo(T, 1.3, .27, .85, .2, 14); lockAt(T, b, tail, [s * 1.04, .32, .2], Math.PI - .35, 0, -s * .55, 1, .1);
    }
    let fr = lockGeo(T, .55, .2, .45, -.05);
    for (let i = 0; i < 8; i++) { let x = (i - 3.5) * .15; lockAt(T, b, fr, [x, .92 - Math.abs(x) * .3, -.6 + Math.abs(x) * .2], Math.PI + .3, 0, x * .4, .95) }
  },
  // Afro morbido
  hair_afro(T, b) {
    // Una sola massa chiusa: davanti il bordo si piega e si appoggia alla testa tutto intorno al viso,
    // così non resta nessuna apertura da cui vedere l'interno o i capelli sotto.
    let g = fluffy(T, 1.42, 4, .09, 2), p = g.attributes.position, v = new T.Vector3(), face = new T.Vector3(0, -.32, -1).normalize();
    const ss = (a, b2, x) => { let t = Math.min(1, Math.max(0, (x - a) / (b2 - a))); return t * t * (3 - 2 * t) };
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i) + .38, p.getZ(i) + .14);
      let len = v.length(), d = v.clone().divideScalar(len || 1), c = d.dot(face);
      // intorno al viso: la massa scende fino alla testa; dentro il cerchio del viso i punti si raccolgono
      // tutti sul bordo (triangoli a superficie zero), così il bordo è un cerchio liscio e non c'è nessun buco
      const C0 = .5, HUG = 1.045;
      if (c > C0) { let perp = d.clone().addScaledVector(face, -c); let pl = perp.length(); if (pl < 1e-4) perp.set(1, 0, 0); else perp.divideScalar(pl); d.copy(face).multiplyScalar(C0).addScaledVector(perp, Math.sqrt(1 - C0 * C0)); v.copy(d).multiplyScalar(HUG) }
      else { let t = ss(.22, C0, c); v.copy(d).multiplyScalar(len + (HUG - len) * t) }
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    b.add(g, new T.Matrix4(), (x, y) => .6 + .4 * Math.min(1, (y + .85) / 2.4), (x, y, z) => y > -.95);
  },
  // Cresta punk, lati rasati
  // Treccia lunga sulla schiena, riga in mezzo
  hair_braid(T, b) {
    shell(T, b, hairline(.5, -.05, -.55), 1.06, 1, 1);
    let seg = new T.SphereGeometry(.2, 16, 12);
    for (let i = 0; i < 9; i++) {
      let y = -.35 - i * .2, z = 1.0 + Math.min(i, 3) * .03 - Math.max(0, i - 3) * .02, s2 = 1 - i * .055;
      b.add(seg, M4(T, (i % 2 ? .06 : -.06) * s2, y, z, 0, 0, (i % 2 ? .5 : -.5), s2), (x, yy, zz) => .7 + .3 * Math.sin(i));
    }
    let band = new T.TorusGeometry(.1, .04, 8, 16); b.add(band, M4(T, 0, -.35 - 9 * .2 + .05, .82, Math.PI / 2, 0, 0), () => .3);
    let tip = lockGeo(T, .35, .14, .8, 0, 8); lockAt(T, b, tip, [0, -.35 - 9 * .2, .82], Math.PI, 0, 0, 1, .3);
    let top = lockGeo(T, 1.2, .3, .6, .2, 12); lockAt(T, b, top, [0, .2, 1.0], Math.PI - .2, 0, 0, .7, .2);
  },
  // Rasati cortissimi: solo una calotta corta e sfumata
  hair_buzz(T, b) {
    shell(T, b, hairline(.62, .05, -.45), 1.015, .5);
  },
  hair_mohawk(T, b) {
    shell(T, b, hairline(.45, -.05, -.5), 1.025, .55);
    let sp = lockGeo(T, 1.0, .22, .5, -.1, 10);
    for (let i = 0; i < 9; i++) { let a = -1.15 + i * .3, y = Math.cos(a) * 1.0, z = Math.sin(a) * 1.0, h = 1 - Math.abs(i - 3) / 9; lockAt(T, b, sp, [0, y, z], a, 0, 0, .7 + h * .6, .2) }
  },
  // Chignon in alto
  hair_bun(T, b) {
    shell(T, b, hairline(.5, 0, -.5), 1.06, 1, 0);
    let bun = fluffy(T, .42, 4, .06, 5); b.add(bun, M4(T, 0, 1.05, .45), (x, y) => .7 + .3 * (y + .4));
    let wrap = new T.TorusGeometry(.38, .1, 10, 30); b.add(wrap, M4(T, 0, .98, .42, 1.15, 0, 0), () => .75);
    let fr = lockGeo(T, .9, .14, .5, -.08);
    for (let s of [-1, 1]) lockAt(T, b, fr, [s * .55, .62, -.62], Math.PI + .15, 0, s * .1, 1);
  },
  // Lunghi e lisci fino alle spalle
  hair_long(T, b) {
    drape(T, b, { R: 1.08, len: 2.0, open: .72, front: .6, flare: .22, wave: .025 });
    let fr = lockGeo(T, 1.2, .22, .5, -.12, 12);
    for (let s of [-1, 1]) for (let i = 0; i < 3; i++) lockAt(T, b, fr, [s * (.25 + i * .2), .95 - i * .15, -.58 + i * .16], Math.PI + .15, 0, s * (.25 + i * .12), 1 - i * .08);
  },
  // Punte da cartone animato
  hair_spiky(T, b) {
    shell(T, b, hairline(.5, .05, -.45), 1.06);
    let sp = lockGeo(T, 1.0, .3, .7, 0, 10);
    let dirs = [[0, 1, -.2, 1.15], [.5, .9, -.1, 1], [-.5, .9, -.1, 1], [.85, .5, .2, .9], [-.85, .5, .2, .9], [.3, .8, .55, 1], [-.3, .8, .55, 1], [0, .55, .9, 1], [.6, .2, .75, .85], [-.6, .2, .75, .85], [.95, .1, -.1, .75], [-.95, .1, -.1, .75]];
    let up = new T.Vector3(0, 1, 0), q = new T.Quaternion();
    for (let [x, y, z, s] of dirs) { let d = new T.Vector3(x, y, z).normalize(); q.setFromUnitVectors(up, d); let m = new T.Matrix4().compose(d.clone().multiplyScalar(.82), q, new T.Vector3(s, s * 1.15, s)); b.add(sp, m, (a, yy, c, t) => .55 + .45 * t) }
    let fr = lockGeo(T, .7, .24, .6, -.05);
    for (let i = 0; i < 5; i++) { let x = (i - 2) * .2; lockAt(T, b, fr, [x, .85, -.62], Math.PI + .5, 0, x * .6 + (i % 2 ? .2 : -.2), 1) }
  },
  // Ricci fitti
  hair_curly(T, b) {
    shell(T, b, hairline(.5, -.05, -.72), 1.04, .8);
    let c = new T.TorusKnotGeometry(.11, .045, 24, 5, 2, 3), hl = hairline(.5, -.05, -.68);
    let k = 0;
    for (let i = 0; i < 150; i++) {
      let y = 1 - (i + .5) / 150 * 2, rr = Math.sqrt(1 - y * y), a = i * 2.39996, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (y < hl(Math.atan2(x, -z)) - .05) continue;
      b.add(c, M4(T, x * 1.12, y * 1.12, z * 1.12, a, i, i * .7, 1 + (i % 3) * .12), () => .65 + .35 * ((i * 7) % 5) / 5); k++;
    }
  }
};

// Restituisce { top, low } (Mesh), con materiale del colore scelto.
export function buildHair(T, id, colorIndex = 0) {
  let c = C(T), make = STYLES[id]; if (!make) return null;
  let parts = c.geo[id] || (c.geo[id] = (() => { let b = new Builder(T); make(T, b); return b.split() })());
  let col = HAIR_COLORS[colorIndex] || HAIR_COLORS[0];
  let m = c.mat[col.hex] || (c.mat[col.hex] = new T.MeshPhysicalMaterial({ color: col.hex, vertexColors: true, roughness: .5, sheen: .8, sheenRoughness: .35, sheenColor: new T.Color(col.hex).lerp(new T.Color('#ffffff'), .5), clearcoat: .3, clearcoatRoughness: .45, side: T.DoubleSide }));
  const mk = g => { if (!g) return null; let o = new T.Mesh(g, m); o.castShadow = true; o.userData.outfit = true; return o };
  return { top: mk(parts.top), low: mk(parts.low) };
}
