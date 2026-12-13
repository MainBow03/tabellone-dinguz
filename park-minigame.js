// Star Party · Nascondino al parco — vista 2D
// Le regole restano in index.html (parkRound, parkSeal, parkInspect, parkAdvance…): un cercatore a turno,
// 15 secondi per nascondersi in una delle strutture evidenziate, il cercatore ispeziona tante strutture
// quanti sono gli avversari. Qui c'è solo la parte visiva: parco illustrato su canvas, personaggi PNG
// che camminano, si nascondono dietro le giostre e saltano fuori quando vengono trovati.

const OUT = '#3b2b47';
const LAYOUTS = {
  land: { W: 160, H: 100, c: [80, 58], gate: [58, 110], spots: [[32, 34], [80, 24], [128, 34], [142, 60], [122, 88], [80, 93], [38, 88], [18, 62], [54, 56], [106, 62]] },
  port: { W: 100, H: 144, c: [50, 72], gate: [50, -10], spots: [[24, 25.5], [76, 23.5], [78, 50.5], [80, 77.5], [78, 115], [50, 135], [22, 115], [20, 76], [26, 50.5], [50, 97]] }
};
// Dove si mettono i giocatori nascosti (dietro la struttura, rispetto alla base)
const PEEK = [[-12.5, -.6], [12.5, -.6], [-14.6, 2.3], [14.6, 2.3], [-10.6, -3.6], [10.6, -3.6], [-16.4, 5], [16.4, 5], [0, -6.5]];
const CHAR_H = 10.5;

let view = null;
export function parkDispose() {
  let v = view; view = null; if (!v) return;
  cancelAnimationFrame(v.raf); v.ro?.disconnect(); removeEventListener('keydown', v.onKey);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');
function rgba(c, a) { let h = String(c || '#fff').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); let n = parseInt(h.slice(0, 6), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }
function shade(c, f) { let h = String(c).replace('#', ''), n = parseInt(h, 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; const m = x => Math.round(f < 0 ? x * (1 + f) : x + (255 - x) * f); return `rgb(${m(r)},${m(g)},${m(b)})` }

// ---------------------------------------------------------------------------------------------
// Disegno: piccole primitive in "unità parco" (il contesto è già scalato)
// ---------------------------------------------------------------------------------------------
function paint(g, fill, lw = .45, stroke = OUT) { if (fill) { g.fillStyle = fill; g.fill() } if (lw) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke() } }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h) }
function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2) }
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath() }
function line(g, x1, y1, x2, y2, lw, c = OUT) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineWidth = lw; g.strokeStyle = c; g.lineCap = 'round'; g.stroke() }
function rod(g, x1, y1, x2, y2, w, c) { line(g, x1, y1, x2, y2, w + .5, OUT); line(g, x1, y1, x2, y2, w, c) }
function shadow(g, rx, ry = rx * .28, a = .22) { ell(g, 0, 0, rx, ry); g.fillStyle = `rgba(30,50,20,${a})`; g.fill() }
function star(g, x, y, r, n = 5) { g.beginPath(); for (let i = 0; i < n * 2; i++) { let a = -Math.PI / 2 + i * Math.PI / n, k = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k) } g.closePath() }
function cloudPuff(g, x, y, r) { g.beginPath(); for (let [dx, dy, k] of [[-1, 0, .75], [0, -.45, 1], [1, 0, .75], [0, .2, .8]]) { g.moveTo(x + dx * r + k * r, y + dy * r); g.arc(x + dx * r, y + dy * r, k * r, 0, Math.PI * 2) } }

// Ogni struttura: h = altezza (per segnalino e clic), draw(g, t, spot) con base a (0,0)
const KIND = [
  { h: 15, draw: drawSlide }, { h: 16.5, draw: drawSwings }, { h: 10, draw: drawHorses }, { h: 9.5, draw: drawTunnel }, { h: 25, draw: drawTreehouse },
  { h: 18, draw: drawCarousel }, { h: 14, draw: drawBridge }, { h: 15, draw: drawCastle }, { h: 15.5, draw: drawPyramid }, { h: 11, draw: drawTrain }
];

function drawSlide(g, t) {
  shadow(g, 12);
  for (let x of [-9.5, -3.2]) rod(g, x, 0, x, -12.6, .7, '#49a9c9');
  for (let y = -1.6; y > -12; y -= 2) rod(g, -9.5, y, -6.3, y - .2, .45, '#ffd35c');
  rod(g, -9.5, 0, -6.6, -12.4, .55, '#49a9c9');
  rr(g, -10.6, -14.4, 8.4, 2, .7); paint(g, '#ffd35c');
  poly(g, [-10.3, -14.3, -6.4, -19.2, -2.6, -14.3]); paint(g, '#ff8db0');
  line(g, -6.4, -19.2, -6.4, -21.5, .35); poly(g, [-6.4, -21.5, -4.2, -20.8, -6.4, -20.1]); paint(g, '#fff27a', .3);
  const cols = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'];
  const curve = dy => { g.beginPath(); g.moveTo(-3, -12.8 + dy); g.bezierCurveTo(1, -12.4 + dy, 2.4, -1.5 + dy, 10.5, -1 + dy) };
  curve(0); g.lineWidth = 4.6; g.strokeStyle = OUT; g.lineCap = 'round'; g.stroke();
  cols.forEach((c, i) => { curve(-1.75 + i * .7); g.lineWidth = .75; g.strokeStyle = c; g.lineCap = 'butt'; g.stroke() });
  curve(-2.1); g.lineWidth = .55; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke();
  rod(g, 2.6, -6, 2.6, 0, .5, '#49a9c9'); rod(g, 7.2, -2.2, 7.2, 0, .5, '#49a9c9');
}
function drawSwings(g, t) {
  shadow(g, 13);
  for (let s of [-1, 1]) { rod(g, s * 12, .2, s * 10.3, -15.5, .8, '#5b8fd1'); rod(g, s * 8.6, -.4, s * 10.3, -15.5, .8, '#4a7ec0') }
  rod(g, -11.2, -15.5, 11.2, -15.5, 1.1, '#ffcf5a');
  g.fillStyle = '#fff'; g.strokeStyle = OUT; g.lineWidth = .4;
  cloudPuff(g, -10.4, -16.6, 1.4); g.fill(); g.stroke(); cloudPuff(g, 10.4, -16.6, 1.4); g.fill(); g.stroke();
  [[-4.6, 0, '#ff7fa8'], [4.6, 1.7, '#8fd2ff']].forEach(([x, ph, c]) => {
    let a = Math.sin(t * 1.9 + ph) * .38; g.save(); g.translate(x, -15.2); g.rotate(a);
    for (let dx of [-1.25, 1.25]) line(g, dx, 0, dx, 10.6, .22, '#8a8aa0');
    rr(g, -1.9, 10.2, 3.8, 1, .4); paint(g, c, .4); g.restore();
  });
}
function drawHorses(g, t) {
  ell(g, 0, -.2, 13, 3.6); paint(g, '#f6dc9e', .4, '#c9a66b');
  [['#ffc45e', -7.6, 0], ['#7fd6db', 0, 1.4], ['#f191b6', 7.6, 2.8]].forEach(([c, x, ph]) => {
    let b = Math.sin(t * 3 + ph), y0 = -3.4 + b * .6;
    g.save(); g.translate(x, 0);
    g.beginPath(); for (let k = 0; k <= 8; k++) g.lineTo((k % 2 ? .7 : -.7), -k / 8 * (3.2 + b * .6)); g.lineWidth = .55; g.strokeStyle = '#6a7a92'; g.stroke();
    ell(g, 0, 0, 1.8, .55); paint(g, '#a7b4c6', .35);
    g.rotate(Math.sin(t * 3 + ph) * .08);
    ell(g, 0, y0 - 1.6, 3, 1.75); paint(g, c);
    ell(g, 2.4, y0 - 3.7, 1.35, 1.6); paint(g, c);
    ell(g, 3.3, y0 - 3.1, .8, .65); paint(g, shade(c, .45), .35);
    poly(g, [1.8, y0 - 5, 2.1, y0 - 6.3, 2.7, y0 - 5.1]); paint(g, c, .35);
    ell(g, 2.5, y0 - 4, .25, .3); g.fillStyle = OUT; g.fill();
    g.beginPath(); g.moveTo(1.4, y0 - 5); g.quadraticCurveTo(.2, y0 - 4.4, .2, y0 - 2.4); g.lineWidth = .9; g.strokeStyle = shade(c, -.35); g.stroke();
    g.beginPath(); g.moveTo(-2.9, y0 - 2); g.quadraticCurveTo(-4.2, y0 - 1.6, -3.9, y0 - .2); g.stroke();
    rr(g, -1.4, y0 - 3.7, 2.4, .7, .3); paint(g, '#6b6aa5', .3);
    g.restore();
  });
}
function drawTunnel(g, t) {
  shadow(g, 13, 3);
  const cols = ['#f78fb3', '#a98bf0', '#7cc7f2', '#85d9a8', '#ffd36b'];
  rr(g, -10.5, -9.2, 20, 8.4, 4.2); paint(g, cols[0], .55);
  g.save(); rr(g, -10.5, -9.2, 20, 8.4, 4.2); g.clip();
  for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.fillRect(-10.5 + i * 4, -9.2, 4, 8.4) }
  for (let i = 1; i < 5; i++) line(g, -10.5 + i * 4, -9.2, -10.5 + i * 4, -.8, .5, 'rgba(255,240,210,.9)');
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-10.5, -8.2, 20, 1.3);
  g.fillStyle = 'rgba(40,20,60,.18)'; g.fillRect(-10.5, -2.6, 20, 1.8);
  g.restore();
  ell(g, 9.5, -5, 2.2, 4.2); paint(g, cols[4], .55); ell(g, 9.7, -5, 1.4, 3.3); paint(g, '#3a2850', .3);
  for (let x of [-7, 5]) { rr(g, x - 1.2, -1.2, 2.4, 1.3, .4); paint(g, '#9b85a8', .35) }
}
function drawTreehouse(g, t) {
  shadow(g, 12, 3.4);
  let sw = Math.sin(t * .9) * .25;
  g.beginPath(); g.moveTo(-2.2, 0); g.quadraticCurveTo(-1.3, -6, -1.6, -13); g.lineTo(1.6, -13); g.quadraticCurveTo(1.3, -6, 2.4, 0); g.quadraticCurveTo(0, .8, -2.2, 0); paint(g, '#9a6b47');
  line(g, -.3, -2, -.5, -9, .3, '#7b5236');
  const blob = (x, y, r, c) => { ell(g, x + sw * (-y / 20), y, r, r * .9); paint(g, c, .45) };
  blob(-6.5, -16.5, 5.6, '#4f9e5f'); blob(6.6, -17, 5.6, '#4f9e5f'); blob(0, -21.5, 6.3, '#5fb46b'); blob(-3.6, -18.8, 4.4, '#6cc176'); blob(4, -20, 4, '#79cd82');
  rr(g, -6.6, -11.2, 13.2, 1.3, .4); paint(g, '#b9875a');
  rr(g, -5, -16.4, 10, 5.3, .5); paint(g, '#f3d9a4');
  poly(g, [-6.6, -16, 0, -20.6, 6.6, -16]); paint(g, '#ef7f6a');
  rr(g, -1.1, -14.7, 2.2, 3.6, .6); paint(g, '#8b5e74', .35);
  rr(g, -4.1, -15.2, 2, 1.8, .3); paint(g, '#9be0f0', .35); rr(g, 2.1, -15.2, 2, 1.8, .3); paint(g, '#9be0f0', .35);
  for (let x of [3.4, 5.6]) line(g, x, -10.2, x + 1.4, 0, .4, '#9a6b47');
  for (let k = 1; k < 6; k++) { let p = k / 6; line(g, 3.4 + p * 1.4, -10.2 + p * 10.2, 5.6 + p * 1.4, -10.2 + p * 10.2, .3, '#c99a6a') }
  ell(g, 5 + sw, -22, .9, .9); paint(g, '#ff7b7b', .3);
}
function drawCarousel(g, t) {
  shadow(g, 12.5, 3.6);
  let a0 = t * .55, seats = [];
  const cols = ['#86d6a9', '#8ec9f5', '#d9b2ef', '#ffcf73', '#f7a3ad'];
  for (let i = 0; i < 5; i++) { let a = a0 + i * Math.PI * 2 / 5; seats.push({ x: Math.cos(a) * 7.6, d: Math.sin(a), c: cols[i], i }) }
  ell(g, 0, -1.3, 10.6, 3.2); paint(g, '#e8c27b'); ell(g, 0, -2.3, 10.6, 3.2); paint(g, '#fbe3a6');
  const seat = s => {
    let y = -2.3 + s.d * 2.3, b = Math.sin(t * 2.4 + s.i) * .7;
    line(g, s.x, -12.2 + s.d * 1.4, s.x, y, .35, '#fff3c4');
    ell(g, s.x, y - 3.4 + b, 1.6, 1.2); paint(g, s.c, .4);
    ell(g, s.x + (s.x > 0 ? -.4 : .4), y - 4.9 + b, .8, .8); paint(g, shade(s.c, .3), .35);
  };
  seats.filter(s => s.d < 0).forEach(seat);
  rr(g, -.55, -13, 1.1, 11, .5); paint(g, '#a990cf', .4);
  seats.filter(s => s.d >= 0).forEach(seat);
  g.beginPath(); g.moveTo(-11.4, -11.6); g.lineTo(0, -17.2); g.lineTo(11.4, -11.6);
  for (let k = 0; k < 8; k++) { let x = 11.4 - (k + .5) * 22.8 / 8; g.quadraticCurveTo(x, -9.8, x - 1.425, -11.6) }
  g.closePath(); paint(g, '#f590a8');
  g.save(); g.clip(); for (let k = 0; k < 8; k += 2) { poly(g, [0, -17.2, -11.4 + k * 2.85, -10, -11.4 + (k + 1) * 2.85, -10]); g.fillStyle = '#fff1d6'; g.fill() } g.restore();
  star(g, 0, -18.4, 1.6); paint(g, '#ffe066', .4);
}
function drawBridge(g, t) {
  shadow(g, 14, 3.2);
  const tower = x => {
    for (let dx of [-1.6, 1.6]) rod(g, x + dx, 0, x + dx, -9.5, .6, '#9b7351');
    rr(g, x - 2.6, -9.6, 5.2, 1.1, .3); paint(g, '#c99c69');
    poly(g, [x - 3, -13.6 + 1.8, x, -14.6, x + 3, -13.6 + 1.8]); paint(g, '#78b8e8');
    for (let dx of [-1.6, 1.6]) rod(g, x + dx, -9.5, x + dx, -11.8, .4, '#9b7351');
  };
  tower(-10); tower(10);
  const sag = (y, d) => k => y + Math.sin(k * Math.PI) * d;
  let floor = sag(-9.1, 2.2), rail = sag(-12, 1.4);
  for (let k = 0; k <= 12; k++) { let p = k / 12, x = -7.4 + p * 14.8; rr(g, x - .55, floor(p) - .5, 1.1, 1.1, .2); paint(g, k % 2 ? '#e8c48c' : '#ddb67b', .3); line(g, x, floor(p) - .4, x, rail(p), .2, '#c9b28a') }
  g.beginPath(); for (let k = 0; k <= 20; k++) { let p = k / 20; g.lineTo(-7.4 + p * 14.8, rail(p)) } g.lineWidth = .4; g.strokeStyle = '#a98b62'; g.stroke();
}
function drawCastle(g, t) {
  ell(g, 0, -.3, 13, 3.6); paint(g, '#efcf8f', .4, '#c49d5c');
  const crenel = (x, y, w) => { for (let k = 0; k < 3; k++) { rr(g, x + k * w / 3 + w / 12, y - 1.2, w / 6, 1.3, .2); paint(g, '#f2cf8d', .35) } };
  for (let s of [-1, 1]) { rr(g, s * 6.5 - 2, -11, 4, 11, .6); paint(g, '#eac07c'); crenel(s * 6.5 - 2, -11, 4) }
  rr(g, -4.6, -8.4, 9.2, 8.4, .5); paint(g, '#f2cf8d'); crenel(-4.6, -8.4, 9.2);
  g.beginPath(); g.moveTo(-1.6, 0); g.lineTo(-1.6, -3); g.arc(0, -3, 1.6, Math.PI, 0); g.lineTo(1.6, 0); g.closePath(); paint(g, '#8a6447', .35);
  for (let s of [-1, 1]) { rr(g, s * 6.5 - .5, -8, 1, 1.4, .4); paint(g, '#8a6447', .3) }
  g.fillStyle = 'rgba(190,140,70,.45)'; for (let k = 0; k < 9; k++) { ell(g, -3.6 + (k * 7.3) % 8, -1.5 - (k * 3.1) % 6, .22, .22); g.fill() }
  line(g, 0, -9.6, 0, -15.6, .3); let w = Math.sin(t * 4) * .5;
  g.beginPath(); g.moveTo(0, -15.6); g.quadraticCurveTo(1.6, -15.4 + w, 3.2, -14.7); g.quadraticCurveTo(1.6, -14.2 - w, 0, -13.6); paint(g, '#ff6f91', .3);
  g.save(); g.translate(10.2, 0); rr(g, -1.4, -2.6, 2.8, 2.6, .4); paint(g, '#5fc5ff', .35); line(g, -1.3, -2.5, 1.3, -2.5, .3); g.restore();
  line(g, 9, -.4, 7.4, -4, .35, '#ffb84d');
}
function drawPyramid(g, t) {
  ell(g, 0, -.2, 12.5, 3.4); paint(g, '#6fc2b4', .4, '#3f8c80');
  let A = [0, -15.2], L = [-10.4, 0], R = [10.4, 0], BL = [-6.6, -3.2], BR = [6.6, -3.2];
  rod(g, ...BL, ...A, .45, '#3f9aa9'); rod(g, ...BR, ...A, .45, '#3f9aa9'); rod(g, ...BL, ...BR, .45, '#3f9aa9');
  for (let k = 1; k < 5; k++) { let p = k / 5; line(g, lerp(L[0], A[0], p), lerp(L[1], A[1], p), lerp(R[0], A[0], p), lerp(R[1], A[1], p), .3, '#ffe3a0'); line(g, lerp(L[0], R[0], p), 0, A[0], A[1], .3, '#ffe3a0') }
  for (let k = 1; k < 5; k++) { let p = k / 5; line(g, lerp(L[0], BL[0], p), lerp(L[1], BL[1], p), lerp(L[0], A[0], p), lerp(L[1], A[1], p), .22, 'rgba(255,227,160,.55)') }
  rod(g, ...L, ...A, .7, '#47b0c0'); rod(g, ...R, ...A, .7, '#47b0c0'); rod(g, ...L, ...R, .7, '#47b0c0');
  ell(g, 0, -15.6, 1, 1); paint(g, '#ffd85a', .4);
}
function drawTrain(g, t) {
  g.fillStyle = 'rgba(120,90,60,.5)'; g.fillRect(-13, -.6, 26, .5); g.fillRect(-13, .5, 26, .5);
  for (let x = -12; x <= 12; x += 2) { rr(g, x - .3, -.9, .6, 2.1, .1); paint(g, '#9a7150', .2) }
  let b = Math.abs(Math.sin(t * 5)) * .25;
  const wheel = (x, r = 1.1) => { ell(g, x, -1.2, r, r); paint(g, '#5a6584', .4); ell(g, x, -1.2, r * .4, r * .4); paint(g, '#c8d0e8', .25) };
  const wagon = (x, c, roof) => {
    rr(g, x - 3.2, -5.4 - b, 6.4, 3.6, .6); paint(g, c);
    rr(g, x - 2.4, -4.6 - b, 1.9, 1.5, .3); paint(g, '#fff6d8', .3); rr(g, x + .5, -4.6 - b, 1.9, 1.5, .3); paint(g, '#fff6d8', .3);
    if (roof) { for (let dx of [-2.9, 2.9]) line(g, x + dx, -5.4 - b, x + dx, -7.5 - b, .3, '#fff1d0'); rr(g, x - 3.6, -8.2 - b, 7.2, .9, .4); paint(g, '#ffe39b', .35) }
    wheel(x - 1.8); wheel(x + 1.8);
  };
  wagon(-8.6, '#8ccfe8', true); line(g, -5.4, -2.6, -4.4, -2.6, .35); wagon(-1.2, '#9fd89c', true); line(g, 2, -2.6, 3, -2.6, .35);
  rr(g, 3, -9 - b, 3.6, 7.3, .5); paint(g, '#ef7d8e'); rr(g, 3.6, -8.3 - b, 2.4, 2, .3); paint(g, '#fff6d8', .3);
  rr(g, 2.6, -9.8 - b, 4.4, 1, .4); paint(g, '#c95b70', .35);
  rr(g, 6.4, -6 - b, 5, 4.2, 2); paint(g, '#ef7d8e'); rr(g, 6.4, -6 - b, 5, 1.1, .5); paint(g, '#ffd36b', .3);
  rr(g, 9, -8.6 - b, 1.3, 2.8, .3); paint(g, '#5a6584', .35);
  poly(g, [11.4, -2.4, 12.8, -1, 11.4, -1]); paint(g, '#ffd36b', .3);
  wheel(4.6, 1.3); wheel(8.2); wheel(10.6, .9);
  for (let k = 0; k < 3; k++) { let p = ((t * .55 + k / 3) % 1); g.globalAlpha = (1 - p) * .85; ell(g, 9.6 - p * 3, -9.6 - p * 6, .9 + p * 1.6, .8 + p * 1.3); paint(g, '#ffffff', .25, '#b9c2d6'); g.globalAlpha = 1 }
}

// ---------------------------------------------------------------------------------------------
// Sfondo (cache): prato, vialetti, aiuole, cespugli, alberi, staccionata, cerchio dei trovati
// ---------------------------------------------------------------------------------------------
const MARGIN = 46;
function buildBackground(v) {
  let L = v.L, q = v.bgScale, W = L.W + MARGIN * 2, H = L.H + MARGIN * 2;
  let c = document.createElement('canvas'); c.width = Math.ceil(W * q); c.height = Math.ceil(H * q);
  let g = c.getContext('2d'); g.scale(q, q); g.translate(MARGIN, MARGIN); g.lineJoin = 'round'; g.lineCap = 'round';
  let rnd = mulberry(4242 + (L === LAYOUTS.port ? 7 : 0));
  // Prato con strisce di taglio
  let grd = g.createLinearGradient(0, -MARGIN, 0, L.H + MARGIN); grd.addColorStop(0, '#7cc65f'); grd.addColorStop(1, '#68b553');
  g.fillStyle = grd; g.fillRect(-MARGIN, -MARGIN, W, H);
  g.fillStyle = '#86cf68'; rr(g, -2, -2, L.W + 4, L.H + 4, 6); g.fill();
  g.save(); rr(g, -2, -2, L.W + 4, L.H + 4, 6); g.clip();
  for (let k = -20; k < L.W + L.H; k += 12) { poly(g, [k, -4, k + 6, -4, k + 6 - L.H - 8, L.H + 4, k - L.H - 8, L.H + 4]); g.fillStyle = 'rgba(255,255,255,.045)'; g.fill() }
  g.restore();
  // Ciuffi d'erba
  for (let i = 0; i < 520; i++) { let x = -MARGIN + rnd() * W, y = -MARGIN + rnd() * H; g.strokeStyle = rnd() < .5 ? 'rgba(40,110,40,.28)' : 'rgba(210,255,170,.3)'; g.lineWidth = .3; g.beginPath(); g.moveTo(x - .4, y); g.lineTo(x - .6, y - 1); g.moveTo(x, y); g.lineTo(x, y - 1.3); g.moveTo(x + .4, y); g.lineTo(x + .7, y - .9); g.stroke() }
  // Vialetti dal cerchio a ogni struttura e anello esterno
  let [cx, cy] = L.c, segs = [];
  const path = (pts, w) => {
    for (let [lw, col] of [[w + 1.4, '#d7b277'], [w, '#f3dcaa']]) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.lineWidth = lw; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke() }
  };
  let ring = []; for (let i = 0; i <= 48; i++) { let a = i / 48 * Math.PI * 2; ring.push(cx + Math.cos(a) * L.W * .36, cy + Math.sin(a) * L.H * .33) }
  path(ring, 3.2);
  for (let [x, y] of L.spots) { path([cx, cy, x, y + 2], 4); segs.push([cx, cy, x, y + 2]) }
  path([L.gate[0], L.gate[1], cx, cy], 4.6); segs.push([L.gate[0], L.gate[1], cx, cy]);
  for (let i = 0; i < ring.length - 2; i += 2) segs.push([ring[i], ring[i + 1], ring[i + 2], ring[i + 3]]);
  // Ciottoli sui vialetti
  for (let i = 0; i < 160; i++) { let s = segs[Math.floor(rnd() * segs.length)], p = rnd(); ell(g, lerp(s[0], s[2], p) + (rnd() - .5) * 2.4, lerp(s[1], s[3], p) + (rnd() - .5) * 2.4, .35, .22); g.fillStyle = 'rgba(190,150,95,.45)'; g.fill() }
  const segDist = (x, y) => Math.min(...segs.map(([a, b, c2, d]) => { let dx = c2 - a, dy = d - b, l = dx * dx + dy * dy || 1, p = clamp(((x - a) * dx + (y - b) * dy) / l, 0, 1); return Math.hypot(x - a - p * dx, y - b - p * dy) }));
  const free = (x, y, r) => x > 3 && y > 4 && x < L.W - 3 && y < L.H - 3 && Math.hypot((x - cx) / 1.2, y - cy) > 13 + r && L.spots.every(([sx, sy]) => Math.hypot((x - sx) / 1.3, (y - sy + 5) / 1.1) > 13 + r) && segDist(x, y) > 3.5 + r;
  // Cerchio dei trovati (piatto)
  ell(g, cx, cy, 13.4, 6.4); g.fillStyle = '#e7c98f'; g.fill(); g.lineWidth = .5; g.strokeStyle = '#c59f62'; g.stroke();
  ell(g, cx, cy, 11.2, 5.1); g.fillStyle = '#f7e6bd'; g.fill();
  for (let i = 0; i < 26; i++) { let a = i / 26 * Math.PI * 2; ell(g, cx + Math.cos(a) * 12.3, cy + Math.sin(a) * 5.75, .95, .62); g.fillStyle = i % 2 ? '#fff6dc' : '#d9e6f2'; g.fill(); g.lineWidth = .25; g.strokeStyle = '#a48a66'; g.stroke() }
  for (let i = 0; i < 8; i++) { let a = i / 8 * Math.PI * 2 + .2; star(g, cx + Math.cos(a) * 7.8, cy + Math.sin(a) * 3.4, .7); g.fillStyle = 'rgba(255,210,90,.55)'; g.fill() }
  // Aiuole di fiori
  const flowerCols = ['#ff7aa2', '#ffd45c', '#ffffff', '#b58cff', '#ff9a5c', '#7cc6ff'];
  for (let n = 0, tries = 0; n < 9 && tries < 400; tries++) {
    let x = 4 + rnd() * (L.W - 8), y = 4 + rnd() * (L.H - 8); if (!free(x, y, 3)) continue; n++;
    ell(g, x, y, 4.2, 2.2); g.fillStyle = '#5ea548'; g.fill(); g.lineWidth = .35; g.strokeStyle = '#3f7d35'; g.stroke();
    for (let k = 0; k < 14; k++) { let fx = x + (rnd() - .5) * 7, fy = y + (rnd() - .5) * 3.4, col = flowerCols[Math.floor(rnd() * flowerCols.length)]; for (let p = 0; p < 5; p++) { let a = p / 5 * Math.PI * 2; ell(g, fx + Math.cos(a) * .42, fy + Math.sin(a) * .3, .32, .26); g.fillStyle = col; g.fill() } ell(g, fx, fy, .22, .2); g.fillStyle = '#ffcf3f'; g.fill() }
  }
  // Fiorellini sparsi
  for (let i = 0; i < 130; i++) { let x = rnd() * L.W, y = rnd() * L.H; if (!free(x, y, -3)) continue; ell(g, x, y, .38, .3); g.fillStyle = flowerCols[i % flowerCols.length]; g.fill() }
  // Panchine e lampioni lungo l'anello
  let props = [];
  for (let i = 0; i < 12; i++) { let a = (i + .5) / 12 * Math.PI * 2, x = cx + Math.cos(a) * (L.W * .36 + 3.4), y = cy + Math.sin(a) * (L.H * .33 + 2.8); if (free(x, y, -6) && x > 6 && x < L.W - 6 && y > 8 && y < L.H - 4) props.push({ x, y, k: i % 3 === 0 ? 'lamp' : 'bench' }) }
  // Cespugli dentro il parco
  for (let n = 0, tries = 0; n < 14 && tries < 600; tries++) { let x = 4 + rnd() * (L.W - 8), y = 6 + rnd() * (L.H - 9); if (!free(x, y, 1)) continue; n++; props.push({ x, y, k: 'bush', r: 1.6 + rnd() * 1.3 }) }
  // Alberi attorno al parco
  for (let i = 0; i < 200; i++) {
    let x = -MARGIN + rnd() * W, y = -MARGIN + rnd() * H;
    let inside = x > -4 && x < L.W + 4 && y > -4 && y < L.H + 4; if (inside) continue;
    if (Math.hypot(x - L.gate[0], y - L.gate[1]) < 12) continue;
    props.push({ x, y, k: 'tree', r: 3.4 + rnd() * 2.6, c: ['#4d9a5a', '#5aa865', '#418c55', '#68b46a'][i % 4], pine: rnd() < .3 });
  }
  // Staccionata
  for (let x = -3; x <= L.W + 3; x += 3) { props.push({ x, y: -3, k: 'fence', w: 3 }); if (Math.abs(x - L.gate[0]) > 7 || L.gate[1] < 0) props.push({ x, y: L.H + 3, k: 'fence', w: 3 }) }
  for (let y = 0; y <= L.H + 2; y += 3) { props.push({ x: -3, y, k: 'fencev', w: 3 }); props.push({ x: L.W + 3, y, k: 'fencev', w: 3 }) }
  if (L.gate[1] < 0) props = props.filter(p => !(p.k === 'fence' && p.y < 0 && Math.abs(p.x - L.gate[0]) < 7));
  props.push({ x: L.gate[0] - 6.5, y: L.gate[1] < 0 ? -3 : L.H + 3, k: 'gatepost' }, { x: L.gate[0] + 6.5, y: L.gate[1] < 0 ? -3 : L.H + 3, k: 'gatepost' });
  props.sort((a, b) => a.y - b.y);
  for (let p of props) {
    g.save(); g.translate(p.x, p.y);
    if (p.k === 'tree') {
      shadow(g, p.r * .9, p.r * .3, .25);
      rr(g, -.6, -p.r * 1.2, 1.2, p.r * 1.2, .4); paint(g, '#8a5f3f', .35);
      if (p.pine) { for (let k = 0; k < 3; k++) { poly(g, [-p.r * (1 - k * .22), -p.r * (.9 + k * .75), 0, -p.r * (2.2 + k * .75), p.r * (1 - k * .22), -p.r * (.9 + k * .75)]); paint(g, shade(p.c, -.08 + k * .08), .35) } }
      else { ell(g, 0, -p.r * 1.8, p.r, p.r * .92); paint(g, p.c, .4); ell(g, -p.r * .35, -p.r * 2.1, p.r * .5, p.r * .42); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill() }
    } else if (p.k === 'bush') {
      for (let [dx, dy, k] of [[-1, 0, .8], [1, 0, .8], [0, -.7, 1]]) { ell(g, dx * p.r * .8, dy * p.r - p.r * .4, p.r * k, p.r * k * .8); paint(g, '#4f9d55', .35) }
      for (let k = 0; k < 3; k++) { ell(g, (k - 1) * p.r * .7, -p.r * (.7 + (k % 2) * .4), .3, .3); g.fillStyle = '#ff8fb0'; g.fill() }
    } else if (p.k === 'bench') {
      shadow(g, 3, .8); for (let dx of [-2, 2]) rod(g, dx, 0, dx, -1.4, .35, '#59606f');
      rr(g, -2.8, -1.8, 5.6, .7, .2); paint(g, '#c4864f', .3); rr(g, -2.8, -3.3, 5.6, .9, .2); paint(g, '#d39459', .3);
    } else if (p.k === 'lamp') {
      shadow(g, 1.2, .5); rod(g, 0, 0, 0, -7.6, .45, '#4d5a75'); ell(g, 0, -8.2, 1, 1.1); paint(g, '#fff2b0', .35); g.fillStyle = 'rgba(255,240,170,.25)'; ell(g, 0, -8.2, 2.2, 2.2); g.fill();
    } else if (p.k === 'fence' || p.k === 'fencev') {
      if (p.k === 'fence') { rr(g, -1.6, -2.3, 3.2, .45, .1); paint(g, '#fff5e3', .25); rr(g, -1.6, -1.2, 3.2, .45, .1); paint(g, '#fff5e3', .25); poly(g, [-.35, 0, -.35, -2.8, 0, -3.3, .35, -2.8, .35, 0]); paint(g, '#fffaf0', .25) }
      else { rr(g, -.25, -2.6, .5, 3, .1); paint(g, '#fffaf0', .25); line(g, 0, -2, 0, 1, .3, '#e9dcc4') }
    } else if (p.k === 'gatepost') {
      rr(g, -.9, -6.5, 1.8, 6.5, .3); paint(g, '#c4864f', .35); ell(g, 0, -7, 1.2, 1.2); paint(g, '#ffd35c', .35);
    }
    g.restore();
  }
  // Arco d'ingresso
  g.save(); let gy = L.gate[1] < 0 ? -3 : L.H + 3; g.translate(L.gate[0], gy);
  g.beginPath(); g.moveTo(-6.5, -6.5); g.quadraticCurveTo(0, -11, 6.5, -6.5); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke(); g.lineWidth = .9; g.strokeStyle = '#ff8db0'; g.stroke();
  rr(g, -5.2, -11.2, 10.4, 2.8, .8); paint(g, '#fff4d6', .4); g.fillStyle = '#6a3f5e'; g.font = '900 1.5px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PARCO GIOCHI', 0, -9.75);
  g.restore();
  return c;
}

// ---------------------------------------------------------------------------------------------
// Stato dei personaggi
// ---------------------------------------------------------------------------------------------
function circleSlot(L, k, n) { let a = -Math.PI / 2 + (k + .5) / Math.max(n, 1) * Math.PI * 2; return [L.c[0] + Math.cos(a) * 7.6, L.c[1] + 1 + Math.sin(a) * 3.1] }
function targets(v, now) {
  let { r, ctx, L } = v, d = r.mini.park, me = ctx.uid, out = new Map(), n = d.order.length, seekerView = me === d.seeker;
  let reveal = d.inspection && now >= d.inspection.revealAt ? d.inspection.found : [];
  let foundAll = d.found.concat(reveal.filter(id => !d.found.includes(id)));
  if (d.phase === 'intro') {
    d.order.forEach((id, i) => { let go = now - d.at > 600 + i * 420, [x, y] = go ? circleSlot(L, i, n) : L.gate; out.set(id, { x, y, mode: go ? 'walk' : 'gate', delay: i }) });
    return out;
  }
  let spotOf = new Map();
  for (let id of d.order) {
    if (id === d.seeker) {
      if (d.phase === 'hide') { out.set(id, { x: L.c[0], y: L.c[1] - .5, mode: 'count' }); continue }
      let sp = d.inspection ? d.inspection.spot : v.seekerAt?.[d.index];
      if (sp != null && d.phase !== 'recap') { let [x, y] = L.spots[sp]; out.set(id, { x: x + (x > L.c[0] ? -3 : 3), y: y + 4.2, mode: 'seek', spot: sp }) }
      else out.set(id, { x: L.c[0], y: L.c[1] + 7.5, mode: 'seek' });
      continue;
    }
    let found = foundAll.includes(id), justFound = reveal.includes(id) && now < d.inspection.revealAt + 1100;
    if (found && !justFound) { out.set(id, { mode: 'found', k: foundAll.indexOf(id) }); continue }
    if (seekerView && d.phase !== 'recap' && !found) continue;
    let spot = d.phase === 'hide' && id === me && v.pending?.round === d.index ? v.pending.spot : ctx.hidingSpot(r, id, now);
    if (d.phase === 'recap') spot = d.hidden[id] ?? spot;
    if (spot == null) { out.set(id, { mode: 'wait', k: d.order.indexOf(id) }); continue }
    if (!spotOf.has(spot)) spotOf.set(spot, []);
    spotOf.get(spot).push(id); out.set(id, { mode: justFound ? 'pop' : 'hide', spot });
  }
  for (let [spot, ids] of spotOf) ids.forEach((id, k) => { let o = out.get(id), [x, y] = L.spots[spot], p = PEEK[k % PEEK.length]; o.x = x + p[0] * (o.mode === 'pop' ? .85 : 1); o.y = o.mode === 'pop' ? y + 2.6 + k * .2 : y + p[1] - (k >= PEEK.length ? 1.5 : 0) });
  let fl = [...out.entries()].filter(([, o]) => o.mode === 'found').sort((a, b) => a[1].k - b[1].k);
  fl.forEach(([, o], k) => { [o.x, o.y] = circleSlot(L, k, Math.max(fl.length, 4)) });
  let wl = [...out.entries()].filter(([, o]) => o.mode === 'wait');
  wl.forEach(([, o], k) => { [o.x, o.y] = circleSlot(L, k, Math.max(wl.length, 3)); o.y += 1.5 });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Vista principale
// ---------------------------------------------------------------------------------------------
export function parkView(r, ctx) {
  let m = r.mini, d = m.park;
  if (!view || view.key !== m.parkKey || !view.stage.isConnected) {
    parkDispose();
    if (!document.getElementById('np-style')) { let st = document.createElement('style'); st.id = 'np-style'; st.textContent = css; document.head.append(st) }
    ctx.app.innerHTML = '<section class="np"><header class="np-head"><div><small class="eyebrow">STAR PARTY · PARCO DELLE MERAVIGLIE</small><h1>Nascondino <em>al parco</em></h1></div><p>Un cercatore a turno: nasconditi dietro una giostra e non farti trovare!</p></header>'
      + '<div class="np-stage"><canvas></canvas>'
      + '<div class="np-top"><div class="np-chip np-round"><small>ROUND</small><b>1</b></div><div class="np-timer"><b>15</b></div><div class="np-msg"><strong></strong><span></span></div><div class="np-seeker"></div></div>'
      + '<div class="np-ranks"></div><div class="np-dock"><div class="np-spots"></div></div>'
      + '<div class="np-blind"><div><i>🙈</i><b>15</b><strong>Occhi chiusi!</strong><p>Gli altri si stanno nascondendo… niente sbirciatine.</p></div></div>'
      + '<div class="np-intro"></div><div class="np-recap"></div><p class="np-status"></p></div></section>';
    let stage = ctx.app.querySelector('.np-stage'), canvas = stage.querySelector('canvas');
    let v = view = { r, ctx, key: m.parkKey, stage, canvas, g: canvas.getContext('2d'), imgs: {}, pos: new Map(), fx: [], seen: {}, lastFrame: 0, w: 0, h: 0, dpr: 1, cam: { x: 0, y: 0, z: 1 }, seq: 0, pending: null, sending: false, lastSend: 0, sentSeq: 0, inspectBusy: false, round: -1, seekerAt: {}, hud: {}, insets: null, insetAt: 0, invalidUntil: 0, flies: [] };
    for (let id of d.order) {
      let c = ctx.roster[r.players[id]?.char] || {}, img = null;
      if (c.img) { img = new Image(); img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.failed = true }; img.src = c.img }
      v.imgs[id] = { img, icon: c.icon || '★', src: c.img || '' };
    }
    let fr = mulberry(hash(m.parkKey));
    for (let i = 0; i < 5; i++) v.flies.push({ x: fr(), y: fr(), p: fr() * 10, c: ['#ffd1f0', '#fff3a6', '#bfe6ff', '#ffc98a', '#e2c8ff'][i] });
    canvas.addEventListener('pointerdown', e => onTap(v, e));
    v.onKey = e => {
      if (view !== v || e.repeat || /input|textarea|select/i.test(e.target?.tagName || '')) return;
      let k = e.key === '0' ? 9 : Number(e.key) - 1; if (Number.isInteger(k) && k >= 0 && k < 10 && choose(v, k, true)) e.preventDefault();
    };
    addEventListener('keydown', v.onKey);
    stage.addEventListener('click', e => { let b = e.target.closest('[data-np-spot]'); if (b && !b.disabled) choose(v, +b.dataset.npSpot) });
    v.ro = new ResizeObserver(() => { v.w = 0; v.insets = null }); v.ro.observe(stage);
    let tick = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) parkDispose(); return }
      v.raf = requestAnimationFrame(tick);
      if (ts - v.lastFrame < 30) return;
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, ts, dt); flush(v) } catch (err) { if (!v.warned) { v.warned = true; console.warn('Nascondino:', err) } }
    };
    v.raf = requestAnimationFrame(tick);
  }
  view.r = r; view.ctx = ctx;
}

function canAct(v) {
  let { r, ctx } = v, d = r.mini.park, now = ctx.now(), seek = d.seeker === ctx.uid;
  return { now, d, seek, canHide: d.phase === 'hide' && !seek && now < d.until && !r.players[ctx.uid]?.cpu, canSearch: d.phase === 'search' && seek && now < d.until && !v.inspectBusy && d.checked.length < ctx.budget(d) };
}
function choose(v, spot, fromKey = false) {
  let { r, ctx } = v, { now, d, seek, canHide, canSearch } = canAct(v);
  if (r.players[ctx.uid]?.cpu || !r.players[ctx.uid]) return false;
  if (!canHide && !canSearch) return false;
  if (!d.active.includes(spot)) {
    if (canHide) { v.invalidUntil = performance.now() + 2400; ctx.toast('Non puoi nasconderti qui! Scegli una struttura con il segnalino verde.'); ctx.sfx('wrong') }
    else ctx.toast('Questa struttura oggi è chiusa.');
    return true;
  }
  if (canHide) {
    let current = v.pending?.round === d.index ? v.pending.spot : d.picks[ctx.uid]?.spot; if (current === spot) return true;
    v.seq = Math.max(v.seq, d.picks[ctx.uid]?.seq || 0) + 1; v.pending = { spot, seq: v.seq, round: d.index };
    ctx.unlock(); ctx.sfx('swap', 90); flush(v); return true;
  }
  if (canSearch && !d.checked.includes(spot)) {
    v.inspectBusy = true; v.seekerAt[d.index] = spot; ctx.unlock(); ctx.sfx('swap');
    ctx.act({ type: 'parkInspect', key: v.key, round: d.index, spot }).then(() => { v.error = false }).catch(e => { v.error = true; console.warn('Park inspect:', e) }).finally(() => { v.inspectBusy = false });
    return true;
  }
  return false;
}
async function flush(v) {
  let { r, ctx } = v, m = r?.mini, d = m?.park, now = ctx.now();
  if (!d || m.parkKey !== v.key || v.sending || !v.pending || now - v.lastSend < 120) return;
  let e = v.pending;
  if (d.phase !== 'hide' || e.round !== d.index || now >= d.until || (d.picks[ctx.uid]?.seq || 0) >= e.seq) { if (d.phase !== 'hide' || e.round !== d.index) v.pending = null; return }
  if (v.sentSeq === e.seq && now - v.lastSend < 900) return;
  v.sending = true; v.lastSend = now;
  try { await ctx.act({ type: 'parkHide', key: v.key, round: e.round, spot: e.spot, seq: e.seq }); v.sentSeq = e.seq; v.error = false }
  catch (err) { v.error = true; console.warn('Park hide:', err) }
  finally { v.sending = false }
}

// Input sul canvas: tocca una struttura (o il suo segnalino)
function onTap(v, e) {
  let rect = v.canvas.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top, d = v.r.mini.park;
  if (!v.s) return;
  let best = null, bd = 1e9;
  for (let i = 0; i < v.L.spots.length; i++) {
    let [x, y] = v.L.spots[i], h = KIND[i].h, a = toScreen(v, x - 12, y - h - 7), b = toScreen(v, x + 12, y + 4);
    let pin = toScreen(v, x, y - h - 3.4), dp = Math.hypot(px - pin[0], py - pin[1]);
    let inside = px >= a[0] && px <= b[0] && py >= a[1] && py <= b[1];
    let score = dp < 22 ? dp - 100 : inside ? Math.hypot(px - (a[0] + b[0]) / 2, py - (a[1] + b[1]) / 2) : 1e9;
    if (score < bd) { bd = score; best = i }
  }
  if (best != null && bd < 1e8) choose(v, best);
}

function toScreen(v, x, y) { return [v.sx0 + (x - v.cam.x) * v.s * v.cam.z, v.sy0 + (y - v.cam.y) * v.s * v.cam.z] }

function measure(v) {
  let st = v.stage, W = st.clientWidth, H = st.clientHeight, sr = st.getBoundingClientRect();
  let ins = { t: 8, b: 8, l: 8, r: 8 };
  for (let el of st.querySelectorAll('.np-top,.np-ranks,.np-dock')) {
    if (getComputedStyle(el).display === 'none' || !el.offsetWidth || !el.offsetHeight) continue;
    let b = el.getBoundingClientRect(), x0 = b.left - sr.left, y0 = b.top - sr.top, x1 = b.right - sr.left, y1 = b.bottom - sr.top;
    if (b.width > W * .55) { if ((y0 + y1) / 2 < H / 2) ins.t = Math.max(ins.t, y1 + 4); else ins.b = Math.max(ins.b, H - y0 + 4) }
    else if (b.height > H * .45 && b.width < W * .36) { if ((x0 + x1) / 2 < W / 2) ins.l = Math.max(ins.l, x1 + 4); else ins.r = Math.max(ins.r, W - x0 + 4) }
  }
  return ins;
}

function frame(v, ts, dt) {
  let { r, ctx, canvas, g } = v, m = r.mini, d = m.park, now = ctx.now(), t = ts / 1000, me = ctx.uid, seek = d.seeker === me;
  let blind = d.phase === 'hide' && seek;
  // Dimensioni e layout
  let W = v.stage.clientWidth, H = v.stage.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  if (W !== v.w || H !== v.h || dpr !== v.dpr) { v.w = W; v.h = H; v.dpr = dpr; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); v.insets = null }
  if (!v.insets || ts - v.insetAt > 700) { v.insets = measure(v); v.insetAt = ts }
  let L = W / H < .95 ? LAYOUTS.port : LAYOUTS.land;
  let ins = v.insets, fw = Math.max(80, W - ins.l - ins.r), fh = Math.max(80, H - ins.t - ins.b);
  let s = Math.min(fw / (L.W + 6), fh / (L.H + 10));
  if (L !== v.L || Math.abs(s - (v.bgFor || 0)) > .01 || dpr !== v.bgDpr) {
    if (L !== v.L) v.pos.clear();
    v.L = L; v.bgFor = s; v.bgDpr = dpr;
    let q = s * dpr * 1.3; q = Math.min(q, 3600 / (L.W + MARGIN * 2), 3600 / (L.H + MARGIN * 2));
    v.bgScale = q; v.bg = buildBackground(v);
  }
  v.cs = clamp(3.9 / s, 1, 1.3); v.s = s; v.sx0 = ins.l + fw / 2; v.sy0 = ins.t + fh / 2 + 2 * s;
  // Telecamera
  let goal = { x: L.W / 2, y: L.H / 2, z: 1 };
  if (d.phase === 'inspect' && d.inspection) {
    let a = d.inspection, [sx, sy] = L.spots[a.spot], e = now - a.at;
    if (now < a.revealAt + 1000) goal = { x: lerp(L.W / 2, sx, .8), y: lerp(L.H / 2, sy - 7, .8), z: 1.32 };
  }
  let k = 1 - Math.pow(.02, dt); v.cam.x = lerp(v.cam.x || goal.x, goal.x, k); v.cam.y = lerp(v.cam.y || goal.y, goal.y, k); v.cam.z = lerp(v.cam.z || 1, goal.z, k);
  // Nuovo round: azzera scelte locali
  if (v.round !== d.index) { v.round = d.index; v.pending = null; v.seq = d.picks[me]?.seq || 0; v.sentSeq = 0; v.inspectBusy = false }
  if (v.pending && (d.picks[me]?.seq || 0) >= v.pending.seq && d.picks[me]?.spot === v.pending.spot) v.pending = null;
  if (d.inspection) v.seekerAt[d.index] = d.inspection.spot;

  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = '#6cb956'; g.fillRect(0, 0, W, H);
  let z = v.cam.z, K = s * z, o = toScreen(v, -MARGIN, -MARGIN);
  g.drawImage(v.bg, o[0], o[1], (L.W + MARGIN * 2) * K, (L.H + MARGIN * 2) * K);
  // Ombre delle nuvole
  for (let i = 0; i < 3; i++) { let x = ((t * 1.6 + i * 70) % (L.W + 120)) - 60, y = (i * 37 + 15) % L.H, [px, py] = toScreen(v, x, y); g.beginPath(); g.ellipse(px, py, 26 * K, 11 * K, -.2, 0, 7); g.fillStyle = 'rgba(20,60,40,.07)'; g.fill() }

  let { canHide, canSearch } = canAct(v), own = v.pending?.round === d.index ? v.pending.spot : d.picks[me]?.spot;
  let showSpots = d.phase !== 'intro';
  // Anelli a terra delle strutture
  for (let i = 0; i < L.spots.length; i++) {
    if (!showSpots) break;
    let active = d.active.includes(i), [px, py] = toScreen(v, ...L.spots[i]); if (!active) continue;
    let checked = d.checked.includes(i), sel = canHide && own === i, pick = canHide || canSearch && !checked;
    g.beginPath(); g.ellipse(px, py + 1.4 * K, 13.5 * K, 4.3 * K, 0, 0, 7);
    g.fillStyle = checked ? 'rgba(80,90,110,.18)' : sel ? 'rgba(255,214,90,.42)' : pick ? `rgba(90,255,160,${.18 + .1 * Math.sin(t * 4)})` : 'rgba(255,255,255,.16)'; g.fill();
    g.lineWidth = Math.max(1.5, .5 * K); g.setLineDash(checked ? [] : [2.2 * K, 1.4 * K]); g.lineDashOffset = -t * 6 * K;
    g.strokeStyle = checked ? 'rgba(90,100,120,.5)' : sel ? '#ffd34d' : pick ? '#c8ffe0' : 'rgba(255,255,255,.7)'; g.stroke(); g.setLineDash([]);
  }
  // Oggetti ordinati per profondità
  let items = [];
  L.spots.forEach(([x, y], i) => items.push({ y, draw: () => drawSpot(v, i, x, y, t, now) }));
  let cs = toScreen(v, L.c[0], L.c[1] - 6.6);
  items.push({ y: L.c[1] - 6, draw: () => drawSign(g, cs[0], cs[1], K) });
  // Personaggi
  let tg = v.tg = targets(v, now);
  for (let id of d.order) {
    let goalP = tg.get(id);
    if (!goalP || blind && id !== d.seeker) { if (!goalP) v.pos.delete(id); continue }
    let p = v.pos.get(id);
    if (!p) { let sx = goalP.x, sy = goalP.y; if (d.phase === 'intro') [sx, sy] = L.gate; else if (goalP.mode === 'found' && d.inspection) [sx, sy] = L.spots[d.inspection.spot]; p = { x: sx, y: sy, face: 1, walk: 0, moving: false }; v.pos.set(id, p) }
    let dx = goalP.x - p.x, dy = goalP.y - p.y, dist = Math.hypot(dx, dy), sp = (goalP.mode === 'found' ? 26 : 32) * dt;
    if (dist > 70) { p.x = goalP.x; p.y = goalP.y; p.moving = false }
    else if (dist > .25) { let st = Math.min(dist, sp); p.x += dx / dist * st; p.y += dy / dist * st; p.moving = true; p.walk += dt * 9; if (Math.abs(dx) > .3) p.face = dx > 0 ? 1 : -1 } else p.moving = false;
    p.mode = goalP.mode; p.spot = goalP.spot;
    items.push({ y: p.y + (p.mode === 'hide' || p.mode === 'pop' ? 0 : .1), draw: () => drawPlayer(v, id, p, t, now) });
  }
  items.sort((a, b) => a.y - b.y);
  for (let it of items) it.draw();
  // Segnalini numerati sopra le strutture
  if (showSpots && !blind) for (let i of d.active) {
    let [x, y] = L.spots[i], [px, py] = toScreen(v, x, y - KIND[i].h - 3.4), checked = d.checked.includes(i), sel = canHide && own === i, pick = canHide || canSearch && !checked;
    if (d.phase === 'inspect' && d.inspection?.spot !== i && !checked) continue;
    let rad = clamp(2.5 * K, 11, 19), bob = pick && !sel ? Math.sin(t * 3 + i) * 2 : 0, hint = performance.now() < v.invalidUntil && pick;
    if (pick || sel) { g.beginPath(); g.arc(px, py + bob, rad + 4 + (hint ? 4 * Math.abs(Math.sin(t * 8)) : Math.sin(t * 4) * 1.5), 0, 7); g.fillStyle = sel ? 'rgba(255,215,90,.4)' : 'rgba(120,255,170,.35)'; g.fill() }
    g.beginPath(); g.moveTo(px - rad * .45, py + bob + rad * .7); g.lineTo(px, py + bob + rad * 1.45); g.lineTo(px + rad * .45, py + bob + rad * .7); g.closePath();
    g.fillStyle = checked ? '#8a93a6' : sel ? '#ffcf3d' : pick ? '#35c776' : '#ffffff'; g.fill();
    g.beginPath(); g.arc(px, py + bob, rad, 0, 7); g.fill(); g.lineWidth = 2; g.strokeStyle = checked ? '#5d6577' : sel ? '#fff7d0' : pick ? '#eafff2' : '#7b6a8c'; g.stroke();
    g.fillStyle = checked ? '#eef1f7' : sel ? '#5a3a00' : pick ? '#ffffff' : '#4b3a5c'; g.font = `900 ${Math.round(rad * 1.05)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(checked ? '✓' : String(i + 1), px, py + bob + 1);
  }
  // Effetti
  drawFx(v, g, dt, K);
  // Farfalle
  for (let f of v.flies) { let x = (f.x * L.W + Math.sin(t * .4 + f.p) * 22 + L.W) % L.W, y = f.y * L.H + Math.sin(t * .9 + f.p * 2) * 6, [px, py] = toScreen(v, x, y), w = Math.abs(Math.sin(t * 12 + f.p)) * 1.1 * K; g.fillStyle = f.c; g.strokeStyle = OUT; g.lineWidth = 1; for (let sgn of [-1, 1]) { g.beginPath(); g.ellipse(px + sgn * w * .6, py, w * .7 + .5, .9 * K, 0, 0, 7); g.fill(); g.stroke() } }
  // Eventi (suoni ed effetti una volta sola)
  events(v, d, now);
  canvas.classList.toggle('np-fog', blind);
  hud(v, now, ts);
}

function drawSpot(v, i, x, y, t, now) {
  let { g } = v, d = v.r.mini.park, K = v.s * v.cam.z, [px, py] = toScreen(v, x, y), active = d.phase === 'intro' || d.active.includes(i);
  let shake = 0;
  if (d.phase === 'inspect' && d.inspection?.spot === i) { let e = now - d.inspection.at; if (e > 500 && now < d.inspection.revealAt) shake = Math.sin(e * .06) * .45 * Math.min(1, (e - 500) / 300) }
  g.save(); g.translate(px + shake * K, py); g.scale(K, K); g.lineJoin = 'round'; g.lineCap = 'round';
  if (!active) g.globalAlpha = .78;
  KIND[i].draw(g, t + i * 1.7);
  g.globalAlpha = 1;
  if (!active) {
    for (let dx of [-6, 6]) { rr(g, dx - .4, 1.2 - 3.2, .8, 3.2, .2); paint(g, '#ff9c3a', .3) }
    g.save(); rr(g, -6, -1.6, 12, 1, .2); g.clip(); for (let k = -7; k < 7; k += 1.4) { poly(g, [k, -1.6, k + .7, -1.6, k + .2, -.6, k - .5, -.6]); g.fillStyle = '#ff5a5a'; g.fill() } g.restore();
    rr(g, -6, -1.6, 12, 1, .2); g.lineWidth = .25; g.strokeStyle = OUT; g.stroke();
  }
  g.restore();
}
function drawSign(g, x, y, K) {
  g.save(); g.translate(x, y); g.scale(K, K);
  rod(g, -3, 3.2, -3, -.5, .5, '#9a6b47'); rod(g, 3, 3.2, 3, -.5, .5, '#9a6b47');
  rr(g, -5.4, -3.4, 10.8, 3.4, .7); paint(g, '#fff1c9', .4);
  g.fillStyle = '#6b4a2e'; g.font = '900 1.55px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★ TROVATI ★', 0, -1.65);
  g.restore();
}

function drawPlayer(v, id, p, t, now) {
  let { g, r, ctx } = v, d = r.mini.park, K = v.s * v.cam.z, im = v.imgs[id], me = id === ctx.uid, col = ctx.color(id), seeker = id === d.seeker && d.phase !== 'intro';
  let [px, py] = toScreen(v, p.x, p.y), sc = (p.mode === 'hide' ? .9 : p.mode === 'found' ? .82 : 1) * v.cs, hgt = CHAR_H * sc * K;
  let hop = 0, tilt = 0, sq = 1;
  if (p.moving) { hop = Math.abs(Math.sin(p.walk)) * 1.1 * K; tilt = Math.sin(p.walk) * .09 }
  else { sq = 1 + Math.sin(t * 2.4 + hash(id) % 7) * .025 }
  if (p.mode === 'pop' && d.inspection) { let e = (now - d.inspection.revealAt) / 650; if (e >= 0 && e < 1) { hop = Math.sin(e * Math.PI) * 6 * K; sq = 1 + Math.sin(e * Math.PI) * .08 } }
  if (p.mode === 'found' && !p.moving) { sq = 1 + Math.sin(t * 1.6 + hash(id) % 5) * .015 }
  if (p.mode === 'hide' && !p.moving) tilt = Math.sin(t * 1.3 + hash(id) % 9) * .05;
  // ombra e anello
  g.beginPath(); g.ellipse(px, py, 3.4 * sc * K, 1.05 * sc * K, 0, 0, 7); g.fillStyle = 'rgba(25,45,20,.28)'; g.fill();
  if (me || seeker) { g.beginPath(); g.ellipse(px, py, 4.3 * sc * K, 1.5 * sc * K, 0, 0, 7); g.lineWidth = Math.max(2, .45 * K); g.strokeStyle = seeker ? '#ffe066' : col; g.stroke() }
  g.save(); g.translate(px, py - hop); g.rotate(tilt); g.scale(p.face < 0 ? -1 : 1, 1); g.scale(1 / sq, sq);
  let ok = im.img && im.img.complete && im.img.naturalWidth && !im.img.failed;
  if (ok) { let ar = im.img.naturalWidth / im.img.naturalHeight, w = hgt * clamp(ar, .45, 1.6); g.drawImage(im.img, -w / 2, -hgt, w, hgt) }
  else {
    g.beginPath(); g.arc(0, -hgt * .45, hgt * .42, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
    g.scale(p.face < 0 ? -1 : 1, 1); g.font = `${Math.round(hgt * .45)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(im.icon, 0, -hgt * .43);
  }
  g.restore();
  if (p.mode === 'hide') { let tgt = v.tg?.get(id), near = tgt ? clamp(1 - Math.hypot(tgt.x - p.x, tgt.y - p.y) / 4, 0, 1) : 1; if (near > 0) drawBush(g, px, py + .6 * K, K * sc * near, hash(id)) }
  // Accessori
  if (seeker && p.mode === 'seek') {
    let bx = px + 3.2 * K * (p.face || 1), by = py - hgt * .55 - hop + Math.sin(t * 5) * .6 * K, rr2 = 1.5 * K;
    g.lineCap = 'round'; g.beginPath(); g.moveTo(bx + rr2 * .7, by + rr2 * .7); g.lineTo(bx + rr2 * 1.9, by + rr2 * 1.9); g.lineWidth = Math.max(3, .7 * K); g.strokeStyle = '#7a4b2a'; g.stroke();
    g.beginPath(); g.arc(bx, by, rr2, 0, 7); g.fillStyle = 'rgba(200,240,255,.55)'; g.fill(); g.lineWidth = Math.max(2, .45 * K); g.strokeStyle = '#ffcf3d'; g.stroke();
  }
  if (seeker && p.mode === 'count') {
    let left = Math.max(0, Math.ceil((d.until - now) / 1000)), bx = px, by = py - hgt - 4.4 * K;
    bubble(g, bx, by, K, '🙈 ' + left);
  }
  if (p.mode === 'hide' && me && !p.moving && d.phase === 'hide') bubble(g, px, py - hgt - 2.6 * K, K * .8, 'Shh!');
  // Etichetta nome
  let label = me ? 'TU' : (r.players[id]?.name || '').slice(0, 12), fs = clamp(1.9 * K, 9, 13);
  if (['hide', 'found', 'wait'].includes(p.mode) && !me && !seeker && v.s * v.cam.z < 4.2) return;
  g.font = `800 ${fs}px system-ui,sans-serif`; let tw = g.measureText(label).width + fs * .9, ly = py + fs * .95;
  rr(g, px - tw / 2, ly - fs * .7, tw, fs * 1.4, fs * .7); g.fillStyle = me ? col : 'rgba(30,40,60,.72)'; g.fill(); if (me) { g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke() }
  g.fillStyle = me ? '#1d1630' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((seeker ? '🔍 ' : '') + label, px, ly + .5);
}
function drawBush(g, x, y, K, seed) {
  g.save(); g.translate(x, y); g.scale(K, K);
  for (let [dx, dy, r, c] of [[-2.6, -1.1, 2, '#4a9a52'], [2.6, -1.1, 2, '#4a9a52'], [-1.2, -2.6, 2.3, '#58ab5c'], [1.4, -2.4, 2.2, '#5fb463'], [0, -.9, 2.4, '#66bb69']]) { ell(g, dx, dy, r, r * .85); paint(g, c, .4) }
  for (let k = 0; k < 3; k++) { ell(g, -1.6 + k * 1.6, -2.3 - (k % 2) * .9, .35, .35); g.fillStyle = ['#ff8fb0', '#fff3a6', '#ffffff'][(seed + k) % 3]; g.fill() }
  g.restore();
}
function bubble(g, x, y, K, text) {
  let fs = clamp(2.2 * K, 11, 17); g.font = `900 ${fs}px system-ui,sans-serif`; let w = g.measureText(text).width + fs * 1.1, h = fs * 1.6;
  rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = '#fffdf3'; g.fill(); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke();
  g.beginPath(); g.moveTo(x - fs * .3, y + h / 2 - 1); g.lineTo(x, y + h / 2 + fs * .45); g.lineTo(x + fs * .3, y + h / 2 - 1); g.fillStyle = '#fffdf3'; g.fill();
  g.fillStyle = OUT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 1);
}

// Particelle e scritte
function burst(v, x, y, kind, n) {
  let rnd = Math.random;
  for (let i = 0; i < n; i++) { let a = rnd() * Math.PI * 2, s = 6 + rnd() * 14; v.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .6 - (kind === 'star' ? 10 : 4), life: 0, max: .9 + rnd() * .6, kind, c: kind === 'star' ? ['#ffe066', '#ff8fb8', '#8fe3ff', '#b6f29a'][i % 4] : 'rgba(230,210,170,.9)', r: kind === 'star' ? .8 + rnd() * .7 : 1.4 + rnd() * 1.6 }) }
}
function floatText(v, x, y, text, c) { v.fx.push({ x, y, vx: 0, vy: -7, life: 0, max: 1.6, kind: 'text', text, c }) }
function drawFx(v, g, dt, K) {
  v.fx = v.fx.filter(f => (f.life += dt) < f.max);
  for (let f of v.fx) {
    f.x += f.vx * dt; f.y += f.vy * dt; if (f.kind === 'star') f.vy += 22 * dt; else if (f.kind === 'dust') { f.vx *= .92; f.vy *= .92 }
    let [px, py] = toScreen(v, f.x, f.y), a = 1 - f.life / f.max;
    g.globalAlpha = clamp(a * 1.4, 0, 1);
    if (f.kind === 'star') { star(g, px, py, f.r * K); g.fillStyle = f.c; g.fill() }
    else if (f.kind === 'dust') { g.beginPath(); g.arc(px, py, f.r * K * (1.4 - a * .4), 0, 7); g.fillStyle = f.c; g.fill() }
    else if (f.kind === 'q') { g.font = `900 ${clamp(3 * K, 14, 26)}px system-ui,sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = OUT; g.lineWidth = 3; g.strokeText('?', px, py); g.fillText('?', px, py) }
    else { let fs = clamp(3.2 * K, 15, 30); g.font = `1000 ${fs}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = OUT; g.strokeText(f.text, px, py); g.fillStyle = f.c; g.fillText(f.text, px, py) }
  }
  g.globalAlpha = 1;
}
function events(v, d, now) {
  let L = v.L, ctx = v.ctx;
  if (d.inspection) {
    let a = d.inspection, key = d.index + ':' + d.checked.length, [x, y] = L.spots[a.spot];
    if (now > a.at + 500 && now < a.revealAt && !v.seen['q' + key]) { v.seen['q' + key] = 1; for (let k = 0; k < 3; k++) v.fx.push({ x: x - 4 + k * 4, y: y - KIND[a.spot].h - 1, vx: 0, vy: -3, life: -k * .25, max: 1.1, kind: 'q' }) }
    if (now >= a.revealAt && !v.seen['r' + key]) {
      v.seen['r' + key] = 1;
      if (a.found.length) { burst(v, x, y - 6, 'star', 26); floatText(v, x, y - KIND[a.spot].h - 2, a.found.length > 1 ? 'TROVATI ×' + a.found.length + '!' : 'TROVATO!', '#ffe066'); ctx.sfx('perfect', 100) }
      else { burst(v, x, y - 2, 'dust', 14); floatText(v, x, y - KIND[a.spot].h - 2, 'Nessuno!', '#ffffff'); ctx.sfx('wrong', 100) }
    }
  }
  if (d.phase === 'recap' && !v.seen['rc' + d.index]) { v.seen['rc' + d.index] = 1; ctx.sfx(d.gain?.[ctx.uid] > 0 ? 'perfect' : 'swap', 100) }
}

// ---------------------------------------------------------------------------------------------
// HUD (DOM)
// ---------------------------------------------------------------------------------------------
function avatarHTML(v, id) { let a = v.imgs[id]; return '<span class="np-av" style="--ink:' + v.ctx.color(id) + '">' + (a?.src && !a.img?.failed ? '<img src="' + esc(a.src) + '" alt="" referrerpolicy="no-referrer">' : esc(a?.icon || '★')) + '</span>' }
function setHTML(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html } }
function hud(v, now, ts) {
  if (ts - (v.hudAt || 0) < 90) return; v.hudAt = ts;
  let { r, ctx, stage } = v, d = r.mini.park, me = ctx.uid, seek = d.seeker === me, name = d.seeker ? r.players[d.seeker]?.name || '' : '', phase = d.phase;
  let { canHide, canSearch } = canAct(v), own = v.pending?.round === d.index ? v.pending.spot : d.picks[me]?.spot, budget = ctx.budget(d), spots = ctx.spots, reveal = phase === 'inspect' && d.inspection && now >= d.inspection.revealAt;
  stage.dataset.phase = phase;
  // Round e tempo
  setHTML(stage.querySelector('.np-round b'), phase === 'intro' ? '—' : (d.index + 1) + '<small>/' + d.order.length + '</small>');
  let total = Math.max(1, d.until - d.at), left = Math.max(0, d.until - now), timer = stage.querySelector('.np-timer');
  timer.style.setProperty('--t', (left / total * 100).toFixed(1) + '%'); timer.classList.toggle('low', left < 5000 && ['hide', 'search'].includes(phase));
  setHTML(timer.querySelector('b'), String(Math.ceil(left / 1000)));
  // Messaggio
  let title = '', detail = '', icon = '🌳';
  if (phase === 'intro') { let e = now - d.at; title = e < 2800 ? 'Benvenuti al Parco delle Meraviglie!' : e < 5600 ? 'Dieci attrazioni, mille nascondigli…' : 'Chi riuscirà a non farsi trovare?'; detail = 'Ognuno sarà il cercatore una volta.'; icon = '🎪' }
  else if (phase === 'hide') { icon = seek ? '🙈' : '🤫'; title = seek ? 'Non sbirciare!' : 'Nasconditi!'; detail = seek ? 'Aspetta che tutti scelgano il nascondiglio.' : own == null ? 'Tocca una struttura con il segnalino verde. Puoi cambiare idea.' : 'Sei dietro ' + spots[own].name + '. Puoi ancora cambiare.' }
  else if (phase === 'search') { icon = '🔍'; title = seek ? 'Dove si saranno nascosti?' : name + ' sta cercando!'; detail = seek ? 'Tocca una struttura da ispezionare · ' + (budget - d.checked.length) + ' tentativi' : d.found.includes(me) ? 'Ti hanno trovato: aspetta nel cerchio.' : 'Resta immobile e spera che non ti trovi…' }
  else if (phase === 'inspect') { icon = reveal ? (d.inspection.found.length ? '🎉' : '💨') : '👀'; title = reveal ? (d.inspection.found.length ? 'Trovat' + (d.inspection.found.length > 1 ? 'i ' + d.inspection.found.length + ' giocatori!' : 'o!') : 'Non c’è nessuno!') : 'Controllo: ' + spots[d.inspection.spot].name + '…'; detail = reveal ? (d.inspection.found.length ? d.inspection.found.map(id => r.players[id]?.name).join(', ') + ' · +' + d.inspection.found.length + ' al cercatore' : 'Il cercatore non prende punti.') : (d.inspection.found.includes(me) ? 'Oh no… si sta avvicinando a te!' : 'Il cercatore guarda dietro la struttura.') }
  else if (phase === 'recap') { icon = '🏁'; title = 'Round ' + (d.index + 1) + ' concluso!'; detail = name + ' ha trovato ' + d.found.length + (d.found.length === 1 ? ' giocatore' : ' giocatori') }
  setHTML(stage.querySelector('.np-msg'), '<i>' + icon + '</i><div><strong>' + esc(title) + '</strong><span>' + esc(detail) + '</span></div>');
  // Cercatore
  setHTML(stage.querySelector('.np-seeker'), phase === 'intro' || !d.seeker ? '' : avatarHTML(v, d.seeker) + '<div><small>CERCATORE</small><b>' + esc(seek ? 'Tu' : name) + '</b><span>' + Array.from({ length: budget }, (_, k) => '<i class="' + (k < d.checked.length ? 'used' : '') + '">🔍</i>').join('') + '</span></div>');
  // Classifica
  let rows = ctx.rows(r, true, now);
  setHTML(stage.querySelector('.np-ranks'), rows.map((x, i) => '<div class="np-rank' + (x.id === me ? ' me' : '') + (x.id === d.seeker && phase !== 'intro' ? ' seek' : '') + '" style="--ink:' + ctx.color(x.id) + '"><span class="np-pos">' + (i + 1) + '</span>' + avatarHTML(v, x.id) + '<b>' + esc((x.id === me ? 'Tu' : r.players[x.id]?.name || '').slice(0, 14)) + '</b><em>' + x.score.toLocaleString('it-IT') + '</em></div>').join(''));
  // Pulsanti strutture
  let show = canHide || seek && ['search', 'inspect'].includes(phase);
  stage.classList.toggle('np-acting', show);
  setHTML(stage.querySelector('.np-spots'), show ? d.active.map(i => { let checked = d.checked.includes(i), en = canHide || canSearch && !checked; return '<button type="button" data-np-spot="' + i + '" class="' + (canHide ? 'pick ' : canSearch && !checked ? 'pick ' : '') + (canHide && own === i ? 'sel ' : '') + (checked ? 'done' : '') + '"' + (en ? '' : ' disabled') + '><b>' + (checked ? '✓' : i + 1) + '</b><span>' + spots[i].icon + '</span><small>' + esc(spots[i].name) + '</small></button>' }).join('') : '');
  // Occhi chiusi
  let blind = stage.querySelector('.np-blind'), isBlind = phase === 'hide' && seek; blind.classList.toggle('show', isBlind);
  if (isBlind) setHTML(blind.querySelector('b'), String(Math.ceil(left / 1000)));
  // Introduzione
  let intro = stage.querySelector('.np-intro'); intro.classList.toggle('show', phase === 'intro');
  if (phase === 'intro') setHTML(intro, '<small>MINIGIOCO</small><h2>🛝 Nascondino al parco</h2><div class="np-rules"><div><i>🙈</i><b>Un cercatore a turno</b><span>Tutti cercano una volta</span></div><div><i>🌳</i><b>15 secondi</b><span>per scegliere il nascondiglio</span></div><div><i>🔍</i><b>+1 per trovato</b><span>+0,5 a chi non viene trovato</span></div></div>');
  // Riepilogo round
  let recap = stage.querySelector('.np-recap'); recap.classList.toggle('show', phase === 'recap');
  if (phase === 'recap') setHTML(recap, '<h3>Round ' + (d.index + 1) + ' concluso!</h3><p>' + esc(name) + ' ha trovato ' + d.found.length + ' su ' + (d.order.length - 1) + '</p><ul>' + d.order.map(id => { let gn = (d.gain?.[id] || 0) / 2, tag = id === d.seeker ? ['🔍', 'cercatore'] : d.found.includes(id) ? ['😵', 'trovato'] : ['😎', 'salvo']; return '<li class="' + (id === me ? 'me' : '') + '" style="--ink:' + ctx.color(id) + '">' + avatarHTML(v, id) + '<b>' + esc(id === me ? 'Tu' : r.players[id]?.name) + '</b><small title="' + tag[1] + '">' + tag[0] + '</small><em>+' + gn.toLocaleString('it-IT') + '</em></li>' }).join('') + '</ul>');
  // Stato
  setHTML(stage.querySelector('.np-status'), v.error ? 'Sincronizzazione in corso…' : '');
}

const css = `
.np{max-width:1500px;margin:auto;color:#fffaf0}
.np-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin:0 0 10px}
.np-head h1{margin:2px 0 0;font-size:clamp(1.6rem,3.6vw,3rem);line-height:1;color:#fff6d6;text-shadow:0 3px 0 #2f6b45,0 6px 14px rgba(0,0,0,.3)}
.np-head h1 em{color:#a8f0b8;font-style:normal}
.np-head .eyebrow{color:#a8f0d0;letter-spacing:.14em}
.np-head p{margin:0;font-size:.86rem;color:#dff7e8;opacity:.9;max-width:420px;text-align:right}
.np-stage{position:relative;height:clamp(470px,calc(100dvh - 190px),880px);border-radius:26px;overflow:hidden;isolation:isolate;background:#6cb956;border:3px solid #fff4d2;box-shadow:0 8px 0 #2f6b45,0 18px 44px rgba(0,0,0,.45);user-select:none;-webkit-user-select:none;touch-action:manipulation}
.np-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:pointer;transition:filter .5s}
.np-stage canvas.np-fog{filter:blur(14px) saturate(.6) brightness(.55)}
.np-top{position:absolute;z-index:3;top:10px;left:10px;right:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none}
.np-chip,.np-msg,.np-seeker,.np-rank,.np-dock{background:rgba(255,252,240,.9);color:#3b2b47;border:2px solid #fff;box-shadow:0 4px 0 rgba(47,107,69,.55),0 8px 18px rgba(0,0,0,.18)}
.np-chip{flex:none;display:grid;place-items:center;align-content:center;min-width:62px;padding:4px 10px;border-radius:16px}
.np-chip small{font-size:.55rem;letter-spacing:.16em;font-weight:900;color:#4e8f62}
.np-chip b{font-size:1.35rem;line-height:1.05;font-variant-numeric:tabular-nums}.np-chip b small{font-size:.75rem;letter-spacing:0;color:#8a7d96}
.np-timer{position:relative;flex:none;width:54px;height:54px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--tc,#38c172) var(--t,100%),rgba(255,255,255,.55) 0);box-shadow:0 4px 0 rgba(47,107,69,.55)}
.np-timer:before{content:'';position:absolute;inset:5px;border-radius:50%;background:#fffcf0}
.np-timer b{position:relative;font-size:1.2rem;color:#3b2b47;font-variant-numeric:tabular-nums}
.np-timer.low{--tc:#ff5d5d;animation:np-beat 1s infinite}
.np-msg{flex:1;min-width:0;display:flex;align-items:center;gap:9px;padding:6px 14px;border-radius:16px;line-height:1.2}
.np-msg i{font-style:normal;font-size:1.5rem}
.np-msg div{min-width:0}.np-msg strong{display:block;font-size:.98rem;font-weight:1000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-msg span{display:block;font-size:.76rem;color:#5e5270;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-seeker{flex:none;display:flex;align-items:center;gap:7px;padding:4px 12px 4px 5px;border-radius:16px;max-width:210px}
.np-seeker:empty{display:none}
.np-seeker .np-av{width:40px;height:40px}
.np-seeker div{min-width:0}.np-seeker small{display:block;font-size:.52rem;letter-spacing:.14em;font-weight:900;color:#c07a12}
.np-seeker b{display:block;font-size:.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-seeker span{display:flex;gap:1px;font-size:.72rem}.np-seeker i{font-style:normal}.np-seeker i.used{filter:grayscale(1);opacity:.35}
.np-av{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 40% 35%,#fff,var(--ink));border:2px solid var(--ink);font-size:1rem}
.np-av img{width:100%;height:100%;object-fit:cover;object-position:50% 10%}
.np-ranks{position:absolute;z-index:3;top:80px;bottom:10px;left:10px;display:flex;flex-direction:column;gap:6px;pointer-events:none;width:172px}
.np-rank{display:flex;align-items:center;gap:6px;padding:3px 9px 3px 3px;border-radius:14px;font-size:.76rem;border-left:5px solid var(--ink)}
.np-rank .np-pos{width:16px;text-align:center;font-weight:1000;color:#8a7d96}
.np-rank b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-rank em{font-style:normal;font-weight:1000;font-size:.95rem;color:#2f8a52;font-variant-numeric:tabular-nums}
.np-rank.me{background:#fff3c4}.np-rank.seek b:before{content:'🔍 '}
.np-dock{position:absolute;z-index:4;top:80px;right:10px;bottom:10px;width:206px;padding:8px;border-radius:22px;overflow:auto;visibility:hidden;opacity:0;transform:translateX(16px);transition:opacity .25s,transform .25s,visibility 0s .25s}
.np-acting .np-dock{visibility:visible;opacity:1;transform:none;transition:opacity .25s,transform .25s}
.np-dock:before{content:'Strutture';display:block;margin:2px 4px 6px;font-size:.6rem;letter-spacing:.16em;font-weight:1000;text-transform:uppercase;color:#4e8f62}
.np-spots{display:flex;flex-direction:column;gap:6px}
.np-spots button small{flex:1;min-width:0;text-align:left;font-size:.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-spots button{display:flex;align-items:center;gap:6px;padding:6px 11px 6px 6px;border-radius:14px;border:2px solid #d9cfe2;background:#fff;color:#3b2b47;font:inherit;font-weight:900;font-size:.8rem;cursor:pointer;box-shadow:0 3px 0 #c9bdd6;transition:transform .12s}
.np-spots button b{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#efe8f5;font-size:.82rem}
.np-spots button span{font-size:1.05rem}
.np-spots button.pick{border-color:#7fe0a6;box-shadow:0 3px 0 #2fa361}.np-spots button.pick b{background:#35c776;color:#fff}
.np-spots button.pick:hover{transform:translateY(-2px)}
.np-spots button.sel{background:#fff1b8;border-color:#ffcf3d;box-shadow:0 3px 0 #c99410,0 0 0 3px rgba(255,207,61,.35)}.np-spots button.sel b{background:#ffcf3d;color:#5a3a00}
.np-spots button.done{opacity:.55;text-decoration:line-through}.np-spots button.done b{background:#8a93a6;color:#fff}
.np-spots button:disabled{cursor:default}
.np-blind{position:absolute;inset:0;z-index:2;display:none;place-items:center;text-align:center;background:radial-gradient(circle,rgba(20,40,40,.25),rgba(10,20,30,.75));pointer-events:none}
.np-blind.show{display:grid}
.np-blind i{display:block;font-style:normal;font-size:clamp(3rem,10vw,5.5rem);animation:np-peek 1.6s ease-in-out infinite}
.np-blind b{display:block;font-size:clamp(3.5rem,13vw,7.5rem);line-height:1;color:#fff6d6;text-shadow:0 5px 0 #2f6b45,0 0 30px rgba(0,0,0,.5);font-variant-numeric:tabular-nums}
.np-blind strong{display:block;font-size:clamp(1.3rem,4vw,2.1rem);color:#fff}
.np-blind p{margin:4px 0 0;color:#dff7e8}
.np-intro{position:absolute;z-index:5;left:50%;top:13%;transform:translateX(-50%);width:min(560px,92%);padding:14px 16px;border-radius:24px;text-align:center;background:rgba(255,252,240,.94);color:#3b2b47;border:3px solid #fff;box-shadow:0 6px 0 #2f6b45,0 16px 40px rgba(0,0,0,.3);display:none;pointer-events:none}
.np-intro.show{display:block;animation:np-drop .6s cubic-bezier(.2,1.5,.4,1) both}
.np-intro small{font-size:.62rem;letter-spacing:.2em;font-weight:900;color:#4e8f62}
.np-intro h2{margin:2px 0 10px;font-size:clamp(1.4rem,4.4vw,2.3rem);color:#2f6b45}
.np-rules{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.np-rules div{display:grid;justify-items:center;gap:2px;padding:8px 4px;border-radius:14px;background:#eef9ec;border:2px solid #cdeccf}
.np-rules i{font-style:normal;font-size:1.6rem}.np-rules b{font-size:.8rem}.np-rules span{font-size:.66rem;color:#5e5270;line-height:1.2}
.np-recap{position:absolute;z-index:5;left:50%;bottom:12px;transform:translateX(-50%);width:min(620px,94%);padding:12px 14px;border-radius:22px;background:rgba(255,252,240,.95);color:#3b2b47;border:3px solid #fff;box-shadow:0 6px 0 #2f6b45,0 14px 36px rgba(0,0,0,.3);display:none;pointer-events:none;text-align:center}
.np-recap.show{display:block;animation:np-rise .45s cubic-bezier(.2,1.4,.4,1) both}
.np-recap h3{margin:0;font-size:1.25rem;color:#2f6b45}.np-recap p{margin:2px 0 8px;font-size:.8rem;color:#5e5270;font-weight:700}
.np-recap ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px}.np-recap li .np-av{width:28px;height:28px}
.np-recap li{display:flex;align-items:center;gap:6px;padding:4px 8px 4px 4px;border-radius:14px;background:#fff;border:2px solid #eee4f2;border-left:5px solid var(--ink);text-align:left;opacity:0;animation:np-in .4s ease-out forwards}
.np-recap li:nth-child(2){animation-delay:.08s}.np-recap li:nth-child(3){animation-delay:.16s}.np-recap li:nth-child(4){animation-delay:.24s}.np-recap li:nth-child(5){animation-delay:.32s}.np-recap li:nth-child(n+6){animation-delay:.4s}
.np-recap li.me{background:#fff3c4}
.np-recap li b{flex:1;min-width:0;font-size:.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-recap li small{font-size:.9rem}
.np-recap li em{font-style:normal;font-weight:1000;color:#2f8a52}
.np-status{position:absolute;z-index:6;left:50%;top:72px;transform:translateX(-50%);margin:0;padding:0 10px;border-radius:10px;background:rgba(40,30,60,.7);color:#fff;font-size:.72rem;pointer-events:none}
.np-status:empty{display:none}
@keyframes np-beat{50%{transform:scale(1.08)}}
@keyframes np-peek{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px) rotate(-4deg)}}
@keyframes np-drop{from{transform:translate(-50%,-30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
@keyframes np-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
@keyframes np-in{from{transform:translateY(10px);opacity:0}to{transform:none;opacity:1}}
@media(max-width:760px){
 .np-head p{display:none}.np-head{margin-bottom:6px}
 .np-stage{height:clamp(500px,calc(100dvh - 110px),900px);border-radius:20px}
 .np-top{top:7px;left:7px;right:7px;gap:6px;flex-wrap:wrap}
 .np-round{order:1}.np-timer{order:2;width:48px;height:48px}.np-seeker{order:3;flex:1;max-width:none}.np-msg{order:4;flex-basis:100%;padding:5px 10px}
 .np-msg strong{font-size:.86rem}.np-msg span{font-size:.7rem;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.np-msg i{font-size:1.2rem}
 .np-chip{min-width:52px;padding:3px 8px}.np-chip b{font-size:1.1rem}
 .np-seeker .np-av{width:34px;height:34px}
 .np-ranks{top:auto;bottom:8px;left:7px;right:7px;width:auto;flex-direction:row;gap:4px}
 .np-acting .np-ranks{visibility:hidden}
 .np-rank{flex:1;min-width:0;flex-direction:column;gap:1px;padding:3px 2px 4px;border-left-width:2px;border-top:4px solid var(--ink);text-align:center}
 .np-rank .np-pos{display:none}.np-rank .np-av{width:26px;height:26px}.np-rank b{font-size:.6rem;max-width:100%}.np-rank em{font-size:.8rem}.np-rank.seek b:before{content:''}
 .np-dock{top:auto;left:7px;right:7px;bottom:7px;width:auto;padding:6px;border-radius:18px;transform:translateY(12px);overflow:visible}.np-acting .np-dock{transform:none}.np-dock:before{display:none}
 .np-spots{flex-direction:row;flex-wrap:wrap;justify-content:center;align-content:center;gap:5px;min-height:74px}
 .np-spots button{padding:4px 7px 4px 4px;gap:3px;font-size:.7rem}.np-spots button small{display:none}.np-spots button b{width:22px;height:22px}
 .np-rules span{display:none}.np-rules b{font-size:.68rem}.np-rules i{font-size:1.3rem}.np-intro{top:22%;padding:10px}
 .np-recap{bottom:8px;padding:9px}.np-recap ul{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 .np-status{top:auto;bottom:90px}
}
@media(max-height:540px) and (orientation:landscape){
 .np-head{display:none}
 .np-stage{height:calc(100dvh - 14px);min-height:300px;border-radius:16px}
 .np-top{top:6px;left:6px;right:6px;flex-wrap:nowrap}.np-msg{order:0;flex-basis:auto;padding:4px 10px}.np-round,.np-timer,.np-seeker{order:0}.np-seeker{flex:none;max-width:170px}
 .np-chip{min-width:46px;padding:2px 7px}.np-chip b{font-size:1rem}.np-timer{width:44px;height:44px}.np-msg strong{font-size:.82rem}.np-msg span{font-size:.66rem;white-space:nowrap;display:block}
 .np-seeker .np-av{width:30px;height:30px}
 .np-ranks{top:62px;bottom:6px;left:6px;right:auto;width:128px;flex-direction:column;gap:3px}
 .np-acting .np-ranks{visibility:visible}
 .np-rank{flex-direction:row;text-align:left;border-top:2px solid #fff;border-left:4px solid var(--ink);padding:2px 7px 2px 2px}
 .np-rank .np-av{width:22px;height:22px}.np-rank b{font-size:.64rem}.np-rank em{font-size:.78rem}
 .np-dock{left:auto;right:6px;top:62px;bottom:6px;width:auto;padding:5px;overflow:auto;display:flex;align-items:center;transform:translateX(12px)}.np-dock:before{display:none}.np-acting .np-dock{transform:none}
 .np-spots{display:grid;grid-template-columns:1fr 1fr;gap:4px;min-height:0}
 .np-spots button{padding:3px 6px 3px 3px;font-size:.66rem}.np-spots button small{display:none}.np-spots button b{width:20px;height:20px;font-size:.7rem}
 .np-intro{top:58px;padding:8px}.np-rules span{display:none}.np-intro h2{margin-bottom:6px;font-size:1.3rem}
 .np-recap{bottom:6px;padding:7px}.np-recap ul{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}
}
@media(prefers-reduced-motion:reduce){.np-intro.show,.np-recap.show,.np-recap li,.np-blind i,.np-timer.low{animation:none!important;opacity:1}}
`;
