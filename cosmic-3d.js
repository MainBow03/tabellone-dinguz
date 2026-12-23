// Star Party · Cocktail cosmici in 3D
// Il Nebula Café: un lungo bancone con una postazione per ogni concorrente. Il PNG del personaggio
// sta DIETRO il bancone e prepara davvero le bibite: due guanti cartoon prendono le bottiglie,
// versano nel bicchiere, shakerano e fanno scivolare il drink al cliente.
// Strati: canvas "back" (sala, scaffali, oblò, neon, con il pipeline Stellar FX) → PNG dei baristi
// (DOM) → canvas "front" trasparente (bancone, bottiglie, guanti, bicchieri) → clienti e scritte (DOM).
// Le regole (comande, punteggio, CPU) restano in index.html e arrivano nel ctx.

const STATION_W = 2.7, COUNTER_Y = 1.06, BARISTA_Z = -0.72, GLASS = { x: 0.12, z: 0.3 }, CUP_H = 0.27, CUP_R = 0.098;
const BOTTLE_X = [-0.92, -0.62, -0.32, 0.56, 0.86, 1.16].map(x => x - 0.12);
const BOTTLE_Z = [0.02, -0.04, -0.07, -0.07, -0.04, 0.02];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = k => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const easeOut = k => 1 - (1 - k) ** 3;
const back = k => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2 };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let view = null;

// ---------------------------------------------------------------------------------------------
// Audio sintetico (passa dal volume effetti del gioco)
// ---------------------------------------------------------------------------------------------
let noiseBuf = null;
function au(v) { let a = v.ctx.audio?.(); return a && a.ctx && a.out && a.ctx.state === 'running' && a.on && !document.hidden ? a : null }
function noise(a) {
  if (noiseBuf && noiseBuf.sampleRate === a.ctx.sampleRate) return noiseBuf;
  noiseBuf = a.ctx.createBuffer(1, a.ctx.sampleRate, a.ctx.sampleRate); let d = noiseBuf.getChannelData(0), z = 99;
  for (let i = 0; i < d.length; i++) { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; d[i] = z / 2147483648 - 1 }
  return noiseBuf;
}
function tone(a, f, to, dur, type = 'sine', amp = .08, delay = 0) {
  let c = a.ctx, t = c.currentTime + .01 + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g); g.connect(a.out); o.start(t); o.stop(t + dur + .03);
}
function hiss(a, dur, freq, q, amp, delay = 0, type = 'bandpass', toFreq = freq) {
  let c = a.ctx, t = c.currentTime + .01 + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise(a); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + .01); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(a.out); s.start(t, Math.random() * .5); s.stop(t + dur + .03);
  return { f, g, t };
}
const SFX = {
  // Bottiglia che si stappa e versa: "plop" + gorgoglio di liquido con bollicine.
  pour(a, i) {
    tone(a, 520 + i * 40, 260, .06, 'sine', .07);
    let h = hiss(a, .34, 700 + i * 60, 3.5, .085, .04, 'bandpass', 1300 + i * 60);
    for (let k = 0; k < 9; k++) h.f.frequency.setValueAtTime(600 + i * 50 + Math.random() * 700, h.t + k * .035);
    for (let k = 0; k < 4; k++) tone(a, 700 + Math.random() * 500, 1300 + Math.random() * 600, .05, 'sine', .035, .08 + k * .06);
  },
  clink(a) { tone(a, 2650, 2600, .18, 'sine', .045); tone(a, 3980, 3900, .12, 'sine', .025, .005) },
  pick(a) { tone(a, 380, 560, .07, 'triangle', .05) },
  // Ghiaccio nello shaker.
  shake(a) { for (let k = 0; k < 8; k++) { hiss(a, .05, 3200 + Math.random() * 1800, 2, .09, k * .055, 'highpass'); if (k % 2) tone(a, 1900 + Math.random() * 900, 1500, .04, 'square', .012, k * .055) } },
  ding(a) { tone(a, 1318, 1318, .5, 'sine', .08); tone(a, 1760, 1760, .55, 'sine', .06, .09); tone(a, 2637, 2637, .3, 'sine', .02, .09) },
  tip(a) { hiss(a, .09, 5200, 1, .05, 0, 'highpass'); tone(a, 2093, 2093, .25, 'square', .025, .05); tone(a, 2637, 2637, .35, 'square', .022, .13) },
  combo(a, n) { let base = 523 * 2 ** (Math.min(n, 6) / 12); [0, 4, 7, 12].forEach((s, k) => tone(a, base * 2 ** (s / 12), base * 2 ** (s / 12), .14, 'triangle', .05, k * .055)) },
  wrong(a) { tone(a, 330, 300, .2, 'sawtooth', .04); tone(a, 290, 200, .38, 'sawtooth', .045, .2); hiss(a, .25, 300, 1, .04, .15, 'lowpass', 120) },
  splash(a) { hiss(a, .3, 900, .8, .08, 0, 'lowpass', 250) },
  door(a) { tone(a, 1568, 1568, .35, 'sine', .05); tone(a, 1175, 1175, .45, 'sine', .05, .16) },
  leave(a) { tone(a, 210, 150, .3, 'triangle', .06); tone(a, 180, 120, .3, 'triangle', .05, .18) },
  whoosh(a) { hiss(a, .3, 400, 1.2, .06, 0, 'bandpass', 2400) },
  pop(a) { tone(a, 300, 900, .08, 'sine', .07) },
  beep(a, hi) { tone(a, hi ? 1320 : 880, hi ? 1320 : 880, hi ? .4 : .14, 'square', .03) },
  undo(a) { tone(a, 700, 380, .1, 'triangle', .05) },
};
function sfx(v, name, ...args) { let a = au(v); if (!a) return; if (window.spSample?.('cosmic', name)) return; try { SFX[name](a, ...args) } catch { } }

// ---------------------------------------------------------------------------------------------
// Texture disegnate su canvas
// ---------------------------------------------------------------------------------------------
function canvasTex(T, w, h, draw, repeat) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; let g = c.getContext('2d'); draw(g, w, h);
  let t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat) }
  return t;
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 }
function spaceTex(T, seed) {
  return canvasTex(T, 512, 512, (g, w, h) => {
    let r = rnd(seed), bg = g.createRadialGradient(w * .4, h * .35, 10, w / 2, h / 2, w * .7);
    bg.addColorStop(0, '#3b2a78'); bg.addColorStop(.5, '#1a1240'); bg.addColorStop(1, '#070616'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 5; k++) { let x = r() * w, y = r() * h, n = g.createRadialGradient(x, y, 0, x, y, 90 + r() * 120); n.addColorStop(0, ['#ff6ad544', '#5fd4ff3a', '#a17bff44', '#ffb35c30'][k % 4]); n.addColorStop(1, '#0000'); g.fillStyle = n; g.fillRect(0, 0, w, h) }
    for (let k = 0; k < 260; k++) { let s = r() ** 3 * 2.4 + .4; g.fillStyle = `rgba(255,${230 + r() * 25 | 0},${220 + r() * 35 | 0},${.4 + r() * .6})`; g.beginPath(); g.arc(r() * w, r() * h, s, 0, 7); g.fill() }
    // Pianeta con anelli.
    let px = w * (.28 + r() * .44), py = h * (.3 + r() * .35), pr = 55 + r() * 40, hue = r() * 360;
    let pg = g.createRadialGradient(px - pr * .4, py - pr * .4, pr * .1, px, py, pr); pg.addColorStop(0, `hsl(${hue},85%,75%)`); pg.addColorStop(.7, `hsl(${hue + 25},60%,45%)`); pg.addColorStop(1, `hsl(${hue + 40},55%,18%)`);
    g.save(); g.translate(px, py); g.rotate(-.35); g.strokeStyle = `hsla(${hue + 60},80%,80%,.55)`; g.lineWidth = 7; g.beginPath(); g.ellipse(0, 0, pr * 1.75, pr * .42, 0, Math.PI, 0); g.stroke(); g.restore();
    g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(px, py, pr, 0, 7); g.clip(); g.globalAlpha = .18; for (let k = -3; k < 4; k++) { g.fillStyle = k % 2 ? '#fff' : '#000'; g.fillRect(px - pr, py + k * pr * .22, pr * 2, pr * .1) } g.restore();
    g.save(); g.translate(px, py); g.rotate(-.35); g.strokeStyle = `hsla(${hue + 60},80%,85%,.75)`; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, pr * 1.75, pr * .42, 0, 0, Math.PI); g.stroke(); g.restore();
  });
}
function wallTex(T) {
  return canvasTex(T, 256, 256, (g, w, h) => {
    let bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2a1e52'); bg.addColorStop(1, '#3a2563'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff10'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() }
    g.fillStyle = '#ffd77a22'; g.font = '28px serif'; g.textAlign = 'center'; for (let y = 32; y < h; y += 64) for (let x = 32; x < w; x += 64) g.fillText('✦', x + (y % 128 ? 0 : 0), y + 10);
  }, [10, 2]);
}
function floorTex(T) {
  return canvasTex(T, 256, 256, (g, w, h) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#1c1638' : '#2c2350'; g.fillRect(x * 64, y * 64, 64, 64) }
    g.strokeStyle = '#8f7dff30'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, h); g.moveTo(0, k * 64); g.lineTo(w, k * 64); g.stroke() }
  }, [12, 6]);
}
function marbleTex(T) {
  return canvasTex(T, 1024, 256, (g, w, h) => {
    let r = rnd(7), bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#e9e0fb'); bg.addColorStop(1, '#cbbbec'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) { g.strokeStyle = `rgba(${120 + r() * 60 | 0},${90 + r() * 50 | 0},${190 + r() * 50 | 0},${.12 + r() * .22})`; g.lineWidth = .6 + r() * 2.2; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += 20 + r() * 60; y += (r() - .5) * 50; g.lineTo(x, y) } g.stroke() }
    for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(230,${170 + r() * 50 | 0},60,${.35 + r() * .6})`; g.fillRect(r() * w, r() * h, 1.6, 1.6) }
  }, [4, 1]);
}
function panelTex(T) {
  return canvasTex(T, 256, 256, (g, w, h) => {
    let bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#4b2f7d'); bg.addColorStop(1, '#2a1c4c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#00000040'; g.lineWidth = 4; for (let k = -h; k < w + h; k += 48) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke() }
    g.fillStyle = '#ffd77a'; for (let y = 0; y <= h; y += 48) for (let x = (y / 48 % 2) * 24; x <= w; x += 48) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill() }
  }, [14, 1]);
}
function neonTex(T, text, color) {
  return canvasTex(T, 1024, 192, (g, w, h) => {
    g.font = '900 108px Outfit, "Space Grotesk", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 34; g.lineWidth = 9; g.strokeStyle = color; g.strokeText(text, w / 2, h / 2); g.shadowBlur = 12; g.fillStyle = '#fff6fb'; g.fillText(text, w / 2, h / 2);
  });
}
function labelTex(T, ing, n) {
  return canvasTex(T, 128, 160, (g, w, h) => {
    g.fillStyle = '#fff7e8'; g.strokeStyle = '#3a2d58'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 18); g.fill(); g.stroke();
    g.fillStyle = ing.ink; g.beginPath(); g.arc(w / 2, 62, 38, 0, 7); g.fill(); g.strokeStyle = '#3a2d58'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#2b2148'; g.font = '900 48px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ing.icon, w / 2, 64);
    g.font = '900 34px Outfit, system-ui, sans-serif'; g.fillText(String(n), w / 2, 128);
  });
}

// ---------------------------------------------------------------------------------------------
// Costruzione della scena
// ---------------------------------------------------------------------------------------------
const BOTTLE_PROFILES = [
  [[0, 0], [.07, 0], [.075, .02], [.075, .16], [.05, .2], [.024, .24], [.024, .3], [0, .3]], // bottiglia classica
  [[0, 0], [.085, 0], [.09, .06], [.06, .16], [.022, .2], [.022, .27], [0, .27]], // fiasco tondo
  [[0, 0], [.055, 0], [.06, .02], [.06, .24], [.028, .27], [.02, .33], [0, .33]], // alta e stretta
  [[0, 0], [.08, 0], [.04, .19], [.022, .2], [.022, .26], [0, .26]], // conica (pozione)
  [[0, 0], [.065, 0], [.075, .05], [.075, .14], [.04, .17], [.03, .22], [.034, .25], [0, .25]], // tozza
  [[0, 0], [.05, 0], [.085, .1], [.05, .18], [.02, .21], [.02, .28], [0, .28]], // a diamante
];
function lathe(T, pts, k = 1, seg = 20) { return new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x * k, y)), seg) }

function buildBack(v, T) {
  let s = new T.Scene(), n = v.ids.length, L = n * STATION_W + 8, cx = (n - 1) * STATION_W / 2;
  s.background = new T.Color('#120d2a'); s.fog = new T.Fog('#120d2a', 9, 22); s.userData.spFxNoSky = true; s.userData.spFxOutline = .45;
  s.add(new T.HemisphereLight('#c9b6ff', '#2a1d3f', .7));
  let key = new T.DirectionalLight('#ffe2c4', 1.4); key.position.set(cx + 2, 6, 6); key.target.position.set(cx, 1, -1); s.add(key, key.target);
  let fill = new T.PointLight('#ff7ad9', 6, 9, 1.6); fill.position.set(0, 2.6, -0.6); s.add(fill); v.backLights = [fill];
  let fill2 = new T.PointLight('#5fd4ff', 5, 9, 1.6); fill2.position.set(0, 2.6, -0.6); s.add(fill2); v.backLights.push(fill2);
  // Pavimento, parete di fondo, soffitto.
  let floor = new T.Mesh(new T.PlaneGeometry(L, 14), new T.MeshStandardMaterial({ map: floorTex(T), roughness: .28, metalness: .1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, 2); s.add(floor);
  let wall = new T.Mesh(new T.PlaneGeometry(L, 4.4), new T.MeshStandardMaterial({ map: wallTex(T), roughness: .8 }));
  wall.position.set(cx, 2.2, -2.25); s.add(wall);
  let ceil = new T.Mesh(new T.PlaneGeometry(L, 14), new T.MeshStandardMaterial({ color: '#150f2c', roughness: .9 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, 3.9, 2); s.add(ceil);
  // Bancone posteriore (sotto gli scaffali) e linea LED.
  let backBar = new T.Mesh(new T.BoxGeometry(L, .95, .55), new T.MeshStandardMaterial({ color: '#3b2760', roughness: .55 }));
  backBar.position.set(cx, .475, -1.95); s.add(backBar);
  let led = (y, z, color, w = L) => { let m = new T.Mesh(new T.BoxGeometry(w, .025, .025), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(2.6), toneMapped: false })); m.position.set(cx, y, z); s.add(m); return m };
  led(.96, -1.67, '#ff7ad9'); led(3.86, -2.2, '#7fe7ff');
  // Scaffali luminosi con bottiglie (instanced, colori HDR = bagliore).
  let shelfMat = new T.MeshStandardMaterial({ color: '#c79b5a', metalness: .6, roughness: .35 });
  let glowGeo = new T.PlaneGeometry(1, .42), bottleGeo = lathe(T, BOTTLE_PROFILES[0], .8, 10), bottles = [], tall = lathe(T, BOTTLE_PROFILES[2], .8, 10);
  let r = rnd(4242), inks = ['#ff6fb5', '#ffd166', '#7ce8ff', '#a58bff', '#8af0b5', '#ff9a6b', '#f8f3ff'];
  for (let i = 0; i < n; i++) {
    let x0 = i * STATION_W;
    for (let side of [-1, 1]) {
      let sx = x0 + side * .78;
      for (let row = 0; row < 3; row++) {
        let y = 1.25 + row * .55;
        let board = new T.Mesh(new T.BoxGeometry(1.05, .035, .3), shelfMat); board.position.set(sx, y, -2.05); s.add(board);
        let glow = new T.Mesh(glowGeo, new T.MeshBasicMaterial({ color: new T.Color(row === 1 ? '#ff7ad9' : '#7f6bff').multiplyScalar(.75), transparent: true, opacity: .55, toneMapped: false }));
        glow.scale.x = 1.02; glow.position.set(sx, y + .22, -2.235); s.add(glow);
        for (let b = 0; b < 6; b++) bottles.push({ x: sx - .42 + b * .168 + (r() - .5) * .03, y: y + .018, z: -2.05 + (r() - .5) * .08, s: .85 + r() * .35, c: inks[(r() * inks.length) | 0], t: r() < .35 });
      }
    }
    // Oblò sullo spazio al centro della postazione, sopra la testa del barista.
    let port = new T.Group(); port.position.set(x0, 2.75, -2.2);
    let glass = new T.Mesh(new T.CircleGeometry(.52, 40), new T.MeshBasicMaterial({ map: spaceTex(T, 11 + i * 7) })); port.add(glass);
    let ring = new T.Mesh(new T.TorusGeometry(.53, .055, 10, 40), new T.MeshStandardMaterial({ color: '#d9a85b', metalness: .85, roughness: .25 })); port.add(ring);
    for (let k = 0; k < 8; k++) { let bolt = new T.Mesh(new T.SphereGeometry(.022, 8, 6), ring.material); bolt.position.set(Math.cos(k * Math.PI / 4) * .53, Math.sin(k * Math.PI / 4) * .53, .05); port.add(bolt) }
    s.add(port);
    // Lampada a sospensione.
    let lamp = new T.Group(); lamp.position.set(x0 - .9, 3.9, .1);
    let cord = new T.Mesh(new T.CylinderGeometry(.006, .006, .4, 4), new T.MeshBasicMaterial({ color: '#111' })); cord.position.y = -.2; lamp.add(cord);
    let shade = new T.Mesh(new T.ConeGeometry(.17, .2, 20, 1, true), new T.MeshStandardMaterial({ color: '#d9a85b', metalness: .8, roughness: .3, side: T.DoubleSide })); shade.position.y = -.42; lamp.add(shade);
    let bulb = new T.Mesh(new T.SphereGeometry(.06, 12, 8), new T.MeshBasicMaterial({ color: new T.Color('#ffe3a8').multiplyScalar(3), toneMapped: false })); bulb.position.y = -.5; lamp.add(bulb);
    s.add(lamp);
  }
  let mk = (geo, list) => { let im = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .92 }), Math.max(1, list.length)), d = new T.Object3D(), c = new T.Color(); list.forEach((b, k) => { d.position.set(b.x, b.y, b.z); d.scale.setScalar(b.s); d.updateMatrix(); im.setMatrixAt(k, d.matrix); im.setColorAt(k, c.set(b.c).multiplyScalar(1.35)) }); im.count = list.length; s.add(im) };
  mk(bottleGeo, bottles.filter(b => !b.t)); mk(tall, bottles.filter(b => b.t));
  // Insegna al neon sopra tutto.
  let sign = new T.Mesh(new T.PlaneGeometry(3.6, .675), new T.MeshBasicMaterial({ map: neonTex(T, '✦ NEBULA CAFÉ ✦', '#ff5fd2'), transparent: true, color: new T.Color(2.2, 2.2, 2.2), toneMapped: false }));
  sign.position.set(cx, 3.55, -2.18); s.add(sign);
  if (n > 2) for (let side of [-1, 1]) { let sub = new T.Mesh(new T.PlaneGeometry(2.4, .45), new T.MeshBasicMaterial({ map: neonTex(T, side < 0 ? 'COCKTAIL COSMICI' : 'APERTO TRA LE STELLE', side < 0 ? '#5fd4ff' : '#ffd166'), transparent: true, color: new T.Color(1.8, 1.8, 1.8), toneMapped: false })); sub.position.set(cx + side * (n * STATION_W / 2 + .2), 3.5, -2.18); s.add(sub) }
  // Pulviscolo di stelline che fluttua nella sala.
  let dust = new T.BufferGeometry(), P = [];
  for (let k = 0; k < 160; k++) P.push(cx + (r() - .5) * L, .3 + r() * 3.4, -2 + r() * 5);
  dust.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  v.dust = new T.Points(dust, new T.PointsMaterial({ color: new T.Color('#ffe9b0').multiplyScalar(1.6), size: .035, transparent: true, opacity: .8, depthWrite: false, toneMapped: false }));
  s.add(v.dust);
  return s;
}

function makeGlove(T, color) {
  let g = new T.Group(), white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .45 });
  let palm = new T.Mesh(new T.SphereGeometry(.055, 16, 12), white); palm.scale.set(1, .9, .8); g.add(palm);
  let thumb = new T.Mesh(new T.SphereGeometry(.024, 10, 8), white); thumb.position.set(-.045, .025, .02); g.add(thumb);
  for (let k = 0; k < 3; k++) { let f = new T.Mesh(new T.CapsuleGeometry(.016, .03, 4, 8), white); f.position.set(-.02 + k * .022, .062, 0); g.add(f) }
  let cuff = new T.Mesh(new T.TorusGeometry(.045, .02, 8, 18), new T.MeshStandardMaterial({ color, roughness: .5 })); cuff.rotation.x = Math.PI / 2; cuff.position.y = -.05; g.add(cuff);
  return g;
}
function makeGlass(T, glassMat, rimMat) {
  let g = new T.Group();
  let shell = new T.Mesh(lathe(T, [[0, 0], [CUP_R * .82, 0], [CUP_R * .86, .012], [CUP_R, CUP_H], [CUP_R * 1.04, CUP_H + .004], [CUP_R * .97, CUP_H + .006]], 1, 28), glassMat);
  shell.renderOrder = 3; g.add(shell);
  let rim = new T.Mesh(new T.TorusGeometry(CUP_R * 1.01, .005, 6, 28), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = CUP_H; g.add(rim);
  let base = new T.Mesh(new T.CylinderGeometry(CUP_R * .86, CUP_R * .86, .016, 24), glassMat); base.position.y = .008; g.add(base);
  let layers = [];
  for (let k = 0; k < 6; k++) {
    let m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 22), new T.MeshStandardMaterial({ color: '#fff', roughness: .15, emissive: '#000', transparent: true, opacity: .93 }));
    m.visible = false; m.renderOrder = 2; g.add(m); layers.push({ m, fill: 0, target: 0, color: null });
  }
  return { g, layers };
}
function makeFront(v, T) {
  let s = new T.Scene(), n = v.ids.length, L = n * STATION_W + 8, cx = (n - 1) * STATION_W / 2;
  s.add(new T.HemisphereLight('#d9ccff', '#2a1d3f', 1.1));
  let key = new T.DirectionalLight('#ffe9d2', 2.2); key.position.set(cx + 1.5, 5, 5); s.add(key);
  let rim = new T.DirectionalLight('#ff8ae0', 1.2); rim.position.set(cx - 3, 3, -4); s.add(rim);
  let warm = new T.PointLight('#ffd29a', 3, 5, 1.5); warm.position.set(0, 2.2, 1.2); s.add(warm); v.frontLights = [warm];
  // Bancone: piano di marmo stellato, pannello frontale imbottito, mancorrente d'ottone e LED.
  let top = new T.Mesh(new T.BoxGeometry(L, .07, .95), [null, null, new T.MeshStandardMaterial({ map: marbleTex(T), roughness: .18, metalness: .25 }), null, null, null].map(m => m || new T.MeshStandardMaterial({ color: '#c79b5a', metalness: .7, roughness: .3 })));
  top.position.set(cx, COUNTER_Y - .035, .12); s.add(top);
  let front = new T.Mesh(new T.BoxGeometry(L, COUNTER_Y - .07, .1), new T.MeshStandardMaterial({ map: panelTex(T), roughness: .7 }));
  front.position.set(cx, (COUNTER_Y - .07) / 2, .55); s.add(front);
  let brass = new T.MeshStandardMaterial({ color: '#e0b062', metalness: .85, roughness: .22 });
  let rail = new T.Mesh(new T.CylinderGeometry(.03, .03, L, 12), brass); rail.rotation.z = Math.PI / 2; rail.position.set(cx, .2, .68); s.add(rail);
  let ledM = new T.MeshBasicMaterial({ color: '#ff9ce8', toneMapped: false }); v.ledMat = ledM;
  let led = new T.Mesh(new T.BoxGeometry(L, .03, .02), ledM); led.position.set(cx, COUNTER_Y - .1, .605); s.add(led);
  // Sgabelli dei clienti.
  let seat = new T.MeshStandardMaterial({ color: '#e2559b', roughness: .45 }), chrome = new T.MeshStandardMaterial({ color: '#dfe6ff', metalness: .9, roughness: .2 });
  for (let i = 0; i < n; i++) for (let dx of [-.95, .95]) {
    let st = new T.Group(); st.position.set(i * STATION_W + dx, 0, 1.15);
    let pole = new T.Mesh(new T.CylinderGeometry(.035, .035, .72, 10), chrome); pole.position.y = .36; st.add(pole);
    let cush = new T.Mesh(new T.CylinderGeometry(.21, .19, .09, 22), seat); cush.position.y = .76; st.add(cush);
    let foot = new T.Mesh(new T.CylinderGeometry(.2, .22, .03, 22), chrome); foot.position.y = .015; st.add(foot);
    let ringF = new T.Mesh(new T.TorusGeometry(.16, .012, 6, 22), chrome); ringF.rotation.x = Math.PI / 2; ringF.position.y = .32; st.add(ringF);
    s.add(st);
  }
  // Postazioni: rastrelliera con 6 bottiglie, bicchiere, guanti (solo dove serve), sottobicchiere.
  let glassMat = new T.MeshStandardMaterial({ color: '#e8f4ff', transparent: true, opacity: .26, roughness: .04, metalness: .1, depthWrite: false, side: T.DoubleSide });
  let rimMat = new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .7, roughness: .05 });
  v.glassMat = glassMat; v.rimMat = rimMat;
  v.stations = v.ids.map((id, i) => {
    let x0 = i * STATION_W, st = { id, i, x0, bottles: [], color: v.ctx.color(id) };
    let tray = new T.Mesh(new T.BoxGeometry(.98, .025, .22), brass);
    for (let side of [-1, 1]) { let t = tray.clone(); t.position.set(x0 + (side < 0 ? -.62 : .86) - .12, COUNTER_Y + .012, -.04); s.add(t) }
    v.ctx.ING.forEach((ing, k) => {
      let b = new T.Group(), prof = BOTTLE_PROFILES[k];
      let body = new T.Mesh(lathe(T, prof, 1, 22), new T.MeshStandardMaterial({ color: new T.Color(ing.ink).lerp(new T.Color('#ffffff'), .35), transparent: true, opacity: .42, roughness: .05, metalness: .1, depthWrite: false }));
      body.renderOrder = 3;
      let liquid = new T.Mesh(lathe(T, prof.filter(p => p[1] <= .17).concat([[0, .17]]).map(([x, y]) => [x * .86, Math.min(y, .17)]), 1, 16), new T.MeshStandardMaterial({ color: ing.ink, emissive: ing.ink, emissiveIntensity: .45, roughness: .2 }));
      liquid.position.y = .008;
      let top = prof[prof.length - 2][1], cork = new T.Mesh(new T.CylinderGeometry(.026, .022, .04, 12), new T.MeshStandardMaterial({ color: k % 2 ? '#e0b062' : '#b9825a', metalness: k % 2 ? .8 : 0, roughness: .4 }));
      cork.position.y = top + .015;
      let label = new T.Mesh(new T.PlaneGeometry(.075, .094), new T.MeshBasicMaterial({ map: labelTex(T, ing, k + 1), transparent: true }));
      label.position.set(0, .085, Math.max(...prof.slice(1, 4).map(p => p[0])) + .004);
      b.add(liquid, body, cork, label);
      let home = new T.Vector3(x0 + BOTTLE_X[k], COUNTER_Y + .024, BOTTLE_Z[k]);
      b.position.copy(home); b.userData = { k, home, top };
      s.add(b); st.bottles.push(b);
    });
    let coaster = new T.Mesh(new T.CylinderGeometry(.14, .14, .008, 28), new T.MeshStandardMaterial({ color: st.color, roughness: .6 }));
    coaster.position.set(x0 + GLASS.x, COUNTER_Y + .004, GLASS.z); s.add(coaster);
    let cup = makeGlass(T, glassMat, rimMat); cup.g.position.set(x0 + GLASS.x, COUNTER_Y + .008, GLASS.z); s.add(cup.g); st.cup = cup;
    return st;
  });
  // Guanti del barista che si sta guardando.
  v.gloves = [makeGlove(T, '#ffffff'), makeGlove(T, '#ffffff')]; v.gloves.forEach(g => s.add(g));
  // Stream di liquido, shaker, guarnizioni.
  v.stream = new T.Mesh(new T.CylinderGeometry(.012, .016, 1, 8, 1, true), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9 })); v.stream.visible = false; s.add(v.stream);
  let lid = new T.Group(), steel = new T.MeshStandardMaterial({ color: '#e7ecf7', metalness: .95, roughness: .18 });
  let lidBody = new T.Mesh(new T.CylinderGeometry(.06, CUP_R * 1.06, .16, 24), steel); lidBody.position.y = .08; lid.add(lidBody);
  let lidCap = new T.Mesh(new T.CylinderGeometry(.035, .05, .06, 20), steel); lidCap.position.y = .19; lid.add(lidCap);
  lid.visible = false; s.add(lid); v.lid = lid;
  // Particelle (scintille, gocce, stelline) in un unico InstancedMesh.
  let pm = new T.InstancedMesh(new T.OctahedronGeometry(.018, 0), new T.MeshBasicMaterial({ toneMapped: false }), 260); pm.count = 0; pm.frustumCulled = false; s.add(pm);
  v.parts = { mesh: pm, list: [], d: new T.Object3D(), c: new T.Color() };
  v.flying = [];
  return s;
}

// ---------------------------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------------------------
function baristaEl(v, id, i) {
  let p = v.ctx.person(id), ch = v.ctx.roster?.[p?.char] || {}, el = document.createElement('div');
  el.className = 'cc3-barista' + (id === v.viewId ? ' mine' : ''); el.style.setProperty('--ink', v.ctx.color(id)); el.style.setProperty('--d', (-(i * .37) % 2) + 's');
  let body = document.createElement('div'); body.className = 'cc3-bbody';
  let fallback = document.createElement('span'); fallback.className = 'cc3-bicon'; fallback.textContent = ch.icon || '★';
  if (ch.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onload = () => fallback.remove(); im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; body.append(im) }
  body.prepend(fallback);
  let tag = document.createElement('div'); tag.className = 'cc3-btag'; tag.textContent = (id === v.ctx.me ? 'TU · ' : '') + (p?.name || '');
  let score = document.createElement('b'); score.className = 'cc3-bscore'; tag.append(score);
  el.append(body, tag); return { el, body, tag, score };
}
function layoutHTML(v) {
  let ING = v.ctx.ING, watching = v.ctx.watch, p = v.ctx.person(v.viewId);
  return `<section id="cosmicArena" class="cc3 ${watching ? 'cc3-watch' : ''}" data-key="${esc(v.key)}">
  <div class="cc3-stage">
    <canvas class="cc3-back"></canvas><div class="cc3-people"></div><canvas class="cc3-front"></canvas>
    <div class="cc3-guest"><div class="cc3-guest-body"></div><div class="cc3-mood"></div></div>
    <div class="cc3-bubble hidden"></div>
    <div class="cc3-pops"></div>
    <div class="cc3-hud">
      <div class="cc3-title"><small>STAR PARTY · NEBULA CAFÉ</small><b>Cocktail <em>cosmici</em></b><span>${watching ? '👀 Guardi ' + esc(p?.name || '') : 'Bevande magiche analcoliche'}</span></div>
      <div class="cc3-meters"><div class="cc3-score"><b id="cc3Score">0</b><small>PUNTI</small></div><div class="cc3-combo" id="cc3Combo"></div><div class="cc3-clock"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle id="cc3Ring" cx="22" cy="22" r="19"/></svg><b id="cosmicTime">60</b></div></div>
    </div>
    <div class="cc3-level" id="cc3Level"></div>
    <div class="cc3-rivals" id="cosmicRivals"></div>
    <div class="cc3-tour"><h1>Cocktail <em>cosmici</em></h1><p id="cosmicTourCaption"></p><div class="cc3-tour-bar"><i id="cosmicTourProgress"></i></div></div>
    <div class="cc3-count" id="cc3Count"></div>
    <div class="cc3-tourguests"></div>
  </div>
  <div class="cc3-panel">
    <div class="cc3-recipe" id="cosmicRecipe"></div>
    <div class="cc3-ings">${ING.map((a, i) => `<button data-cosmic="${i}" style="--juice:${a.ink}"><span class="cc3-bot">${a.icon}</span><strong>${esc(a.name)}</strong><small>${i + 1}</small></button>`).join('')}</div>
    <div class="cc3-acts"><button class="cc3-undo" data-cosmic="undo">↶ Annulla</button><button class="cc3-clear" data-cosmic="clear">✖ Svuota</button><button class="cc3-serve" data-cosmic="serve">✦ SHAKERA E SERVI</button></div>
    <p class="cc3-notice" id="cosmicNotice" aria-live="polite"></p>
    <div class="cc3-qtitle">CLIENTI IN ATTESA · tocca per sceglierne un altro</div>
    <div class="cc3-orders" id="cosmicOrders"></div>
  </div>
</section>`;
}

// ---------------------------------------------------------------------------------------------
// Vista
// ---------------------------------------------------------------------------------------------
export function cosmicDispose() {
  let v = view; view = null; if (!v) return;
  v.dead = true; cancelAnimationFrame(v.raf); v.ro?.disconnect(); removeEventListener('keydown', v.onKey);
  try { v.back?.dispose(); v.front?.dispose(); v.back?.forceContextLoss?.(); v.front?.forceContextLoss?.() } catch { }
}

export function cosmicView3D(r, ctx) {
  let m = r.mini, key = [r.code, r.round, m.seed, m.startsAt, ctx.uid].join(':');
  if (view && view.key === key && view.root?.isConnected) { view.r = r; view.ctx = ctx; return }
  cosmicDispose();
  let v = view = {
    key, r, ctx, viewId: ctx.uid, ids: r.order.slice(), t0: performance.now(), last: performance.now(),
    ui: { order: null, recipe: [], pending: new Map(), notice: '', noticeUntil: 0 },
    queue: [], act: null, cam: { x: 0, y: 1.6, z: 3.6, lx: 0, ly: 1.2, lz: 0 }, seen: {}, shown: {}, guest: null, guestMood: null,
  };
  ctx.app.innerHTML = layoutHTML(v); if (/cc3debug/.test(location.hash)) window.__cc3 = v; // solo per i test
  v.root = ctx.app.querySelector('#cosmicArena'); v.stage = v.root.querySelector('.cc3-stage');
  v.people = v.root.querySelector('.cc3-people');
  v.baristas = v.ids.map((id, i) => { let b = baristaEl(v, id, i); v.people.append(b.el); return b });
  v.root.addEventListener('click', e => { let b = e.target.closest('[data-cosmic]'); if (b && !b.disabled) act(v, b.dataset.cosmic) });
  v.onKey = e => {
    if (view !== v || e.repeat || e.target.closest?.('input,textarea,select')) return;
    let a = /^[1-6]$/.test(e.key) ? String(+e.key - 1) : e.key === 'Enter' || e.key === ' ' ? 'serve' : e.key === 'Backspace' ? 'undo' : e.key === 'Delete' ? 'clear' : e.key === 'Tab' || e.key === 'ArrowRight' ? 'next' : e.key === 'ArrowLeft' ? 'prev' : null;
    if (a !== null) { e.preventDefault(); act(v, a) }
  };
  addEventListener('keydown', v.onKey);
  // Le bottiglie 3D si possono anche toccare direttamente.
  v.root.querySelector('.cc3-front').addEventListener('pointerdown', e => pickBottle(v, e));
  hud(v);
  (ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4')).then(T => { if (view === v && !v.dead) init3D(v, T) }).catch(e => { console.warn('Cocktail cosmici 3D', e); v.root.classList.add('cc3-no3d') });
  v.iv = null;
  let loop = () => { if (view !== v || v.dead) return; v.raf = requestAnimationFrame(loop); try { frame(v) } catch (e) { if (!v.warned) { v.warned = true; console.warn('Cocktail cosmici', e) } } };
  v.raf = requestAnimationFrame(loop);
}

function init3D(v, T) {
  v.T = T;
  let back = v.root.querySelector('.cc3-back'), front = v.root.querySelector('.cc3-front');
  let mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  v.back = new T.WebGLRenderer({ canvas: back, antialias: !mobile, powerPreference: 'high-performance' });
  v.front = new T.WebGLRenderer({ canvas: front, antialias: true, alpha: true, premultipliedAlpha: true });
  v.front.autoClear = false; v.front.setClearColor(0x000000, 0); v.front.toneMapping = T.NeutralToneMapping; v.front.toneMappingExposure = 1.02;
  let dpr = Math.min(devicePixelRatio || 1, mobile ? 1.6 : 2); v.back.setPixelRatio(Math.min(dpr, 1.5)); v.front.setPixelRatio(dpr);
  v.backScene = buildBack(v, T); v.frontScene = makeFront(v, T);
  v.camera = new T.PerspectiveCamera(40, 1, .1, 60);
  v.tmp = new T.Vector3(); v.tmp2 = new T.Vector3();
  let resize = () => { let w = v.stage.clientWidth, h = v.stage.clientHeight; if (!w || !h) return; v.back.setSize(w, h, false); v.front.setSize(w, h, false); v.camera.aspect = w / h; v.camera.updateProjectionMatrix(); v.w = w; v.h = h };
  v.ro = new ResizeObserver(resize); v.ro.observe(v.stage); resize();
  v.ready = true;
}

// ---------------------------------------------------------------------------------------------
// Logica di interfaccia
// ---------------------------------------------------------------------------------------------
const mini = v => v.r.mini;
const elapsed = v => v.ctx.now() - mini(v).startsAt;
function servedOf(v, id = v.viewId) { return v.ctx.served(v.r, id, v.ctx.now()) || {} }
function available(v) {
  let m = mini(v), e = elapsed(v), served = servedOf(v);
  return v.ctx.orders(m.seed).filter(o => e >= o.at && e <= o.end && !Object.hasOwn(served, o.id) && !v.ui.pending.has(o.id));
}
function currentOrder(v) { return available(v).find(o => o.id === v.ui.order) || null }
function playing(v) { let n = v.ctx.now(), m = mini(v); return m.stage === 'cosmicPlay' && n >= m.startsAt && n <= m.deadline + 1500 }
function canAct(v) { return !v.ctx.watch && !v.ctx.isCpu() && playing(v) }
function mergedServed(v) {
  let s = { ...servedOf(v) }; if (v.viewId === v.ctx.me) for (let [id, p] of v.ui.pending) if (!Object.hasOwn(s, id)) s[id] = { correct: p.correct, at: p.at };
  return s;
}

function act(v, a) {
  if (!canAct(v)) return;
  let u = v.ui, now = v.ctx.now(), avail = available(v);
  if (a.startsWith('order:') || a === 'next' || a === 'prev') {
    let id = a === 'next' || a === 'prev' ? (() => { let k = avail.findIndex(o => o.id === u.order); return avail[(k + (a === 'next' ? 1 : avail.length - 1)) % Math.max(1, avail.length)]?.id })() : +a.slice(6);
    if (id != null && avail.some(o => o.id === id) && id !== u.order) { u.order = id; u.recipe = []; flushQueue(v); resetCup(v); sfx(v, 'pick') }
    return hud(v);
  }
  let o = currentOrder(v); if (!o) return;
  if (a === 'undo') { if (!u.recipe.length) return; flushQueue(v); u.recipe.pop(); setCupFill(v); sfx(v, 'undo') }
  else if (a === 'clear') { if (!u.recipe.length) return; flushQueue(v); u.recipe = []; resetCup(v, true); sfx(v, 'splash') }
  else if (a === 'serve') {
    if (u.recipe.length !== o.recipe.length) { note(v, 'Mancano ' + (o.recipe.length - u.recipe.length) + ' ingredienti!', 900); return hud(v) }
    let recipe = u.recipe.slice(), correct = recipe.every((x, i) => x === o.recipe[i]), at = Math.min(o.end, now - mini(v).startsAt);
    let before = v.ctx.tally(mini(v).seed, mergedServed(v), elapsed(v));
    u.pending.set(o.id, { recipe, correct, at });
    let after = v.ctx.tally(mini(v).seed, mergedServed(v), elapsed(v)), info = after.per[o.id] || { pts: correct ? o.points : -1 };
    enqueue(v, { kind: 'serve', order: o, correct, info, recipe, combo: after.combo, delta: after.score - before.score });
    u.order = null; u.recipe = [];
    let key = v.key;
    v.ctx.act({ type: 'cosmicServe', key: mini(v).startsAt, index: o.id, recipe }).catch(() => { if (view?.key === key) { u.pending.delete(o.id); note(v, 'Ordine non registrato: riprova se il cliente aspetta ancora.', 1800); hud(v) } });
  } else if (/^[0-5]$/.test(a)) {
    if (u.recipe.length >= o.recipe.length) { note(v, 'Bicchiere pieno: servi o annulla!', 900); return hud(v) }
    u.recipe.push(+a); enqueue(v, { kind: 'pour', k: +a, layer: u.recipe.length - 1, of: o.recipe.length });
  }
  hud(v);
}
function note(v, text, ms) { v.ui.notice = text; v.ui.noticeUntil = performance.now() + ms }
function pickBottle(v, e) {
  if (!v.ready || !canAct(v)) return;
  let T = v.T, rect = e.currentTarget.getBoundingClientRect(), p = new T.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
  let ray = new T.Raycaster(); ray.setFromCamera(p, v.camera);
  let st = v.stations[v.ids.indexOf(v.viewId)]; if (!st) return;
  let hit = ray.intersectObjects(st.bottles, true)[0]; if (!hit) return;
  let b = hit.object; while (b && b.userData?.k === undefined) b = b.parent;
  if (b && b.userData.k !== undefined) act(v, String(b.userData.k));
}

// ---------------------------------------------------------------------------------------------
// Coda delle animazioni (sempre sequenziale, accelera se resti indietro)
// ---------------------------------------------------------------------------------------------
function enqueue(v, item) { v.queue.push(item); if (item.kind === 'pour') sfx(v, 'pour', item.k) }
function flushQueue(v) { if (v.act) finishAct(v, v.act); v.act = null; while (v.queue.length) { let it = v.queue.shift(); startAct(v, it); finishAct(v, it) } }
function stationOf(v, id = v.viewId) { return v.stations?.[v.ids.indexOf(id)] }
function setCupFill(v) {
  let st = stationOf(v); if (!st) return;
  st.cup.layers.forEach((L, k) => { if (k < v.ui.recipe.length) { L.color = v.ctx.ING[v.ui.recipe[k]].ink; L.fill = L.target = 1 } else { L.fill = L.target = 0 } });
}
function resetCup(v, splash) {
  let st = stationOf(v); if (!st) return;
  if (splash) st.cup.layers.forEach(L => { if (L.fill > .1) burst(v, st.x0 + GLASS.x, COUNTER_Y + .1, GLASS.z, 10, L.color, .8, 1.2) });
  st.cup.layers.forEach(L => { L.fill = L.target = 0 });
}
function startAct(v, it) {
  it.t = 0;
  let st = stationOf(v); if (!st) return;
  if (it.kind === 'pour') { let L = st.cup.layers[it.layer]; if (L) { L.color = v.ctx.ING[it.k].ink; L.of = it.of; L.target = 0 } }
  if (it.kind === 'serve') { sfx(v, 'shake') }
}
function finishAct(v, it) {
  let st = stationOf(v); if (!st) return;
  if (it.kind === 'pour') { let b = st.bottles[it.k]; b.position.copy(b.userData.home); b.rotation.set(0, 0, 0); let L = st.cup.layers[it.layer]; if (L && L.color) L.fill = L.target = 1; v.stream.visible = false; if (it.t < 1) sfx(v, 'clink') }
  if (it.kind === 'serve' && !it.done) serveOut(v, it, st);
}
const DUR = { pour: .62, serve: .78 };
function tickQueue(v, dt) {
  if (!v.act && v.queue.length) { v.act = v.queue.shift(); startAct(v, v.act) }
  let it = v.act; if (!it) return idleGloves(v, dt);
  let speed = 1 + v.queue.length * .9; it.t += dt * speed / DUR[it.kind];
  let st = stationOf(v); if (!st) { v.act = null; return }
  if (it.kind === 'pour') animPour(v, it, st); else animServe(v, it, st);
  if (it.t >= 1) { it.t = 1; finishAct(v, it); v.act = null }
}
function gloveRest(v, st, side, t) {
  return v.tmp.set(st.x0 + GLASS.x + side * .34, COUNTER_Y + .13 + Math.sin(t * 2.4 + side) * .015, GLASS.z + .02);
}
function idleGloves(v) {
  let st = stationOf(v); if (!st) return; let t = performance.now() / 1000;
  v.gloves.forEach((g, k) => { let side = k ? 1 : -1; g.position.lerp(gloveRest(v, st, side, t), .18); g.rotation.set(0, 0, side * .3 + Math.sin(t * 2 + k) * .08) });
  v.lean = lerp(v.lean || 0, 0, .1);
}
function animPour(v, it, st) {
  let b = st.bottles[it.k], home = b.userData.home, side = home.x - st.x0 < GLASS.x ? -1 : 1, g = v.gloves[side < 0 ? 0 : 1], other = v.gloves[side < 0 ? 1 : 0];
  let pourPos = v.tmp2.set(st.x0 + GLASS.x + side * .16, COUNTER_Y + CUP_H + .2, GLASS.z), k = it.t, T = v.T;
  let p = new T.Vector3(), tilt = 0;
  if (k < .22) { let q = ease(k / .22); g.position.lerp(v.tmp.copy(home).add(new T.Vector3(0, .1, .085)), q * .9 + .1); p.copy(home) }
  else if (k < .45) { let q = ease((k - .22) / .23); p.copy(home).lerp(pourPos, q); p.y += Math.sin(q * Math.PI) * .12 }
  else if (k < .78) { let q = (k - .45) / .33; p.copy(pourPos); tilt = Math.min(1, q * 3.5) * 2.05 }
  else { let q = ease((k - .78) / .22); p.copy(pourPos).lerp(home, q); p.y += Math.sin(q * Math.PI) * .08; tilt = 2.05 * (1 - Math.min(1, q * 2.5)) }
  if (k >= .22) { b.position.copy(p); b.rotation.set(0, 0, -side * tilt); g.position.copy(v.tmp.set(0, .1, .085).applyEuler(b.rotation).add(p)) }
  g.rotation.set(0, 0, -side * (.4 + tilt * .5));
  other.position.lerp(gloveRest(v, st, -side, performance.now() / 1000), .2);
  // Bicchiere tenuto fermo dall'altro guanto mentre si versa.
  if (k > .4 && k < .8) other.position.lerp(v.tmp.set(st.x0 + GLASS.x - side * .13, COUNTER_Y + .12, GLASS.z + .03), .3);
  let L = st.cup.layers[it.layer];
  if (k >= .5 && k < .8) {
    let q = (k - .5) / .3, mouth = v.tmp.set(0, b.userData.top, 0).applyEuler(b.rotation).add(b.position), y1 = COUNTER_Y + .01 + CUP_H * ((it.layer + q) / (it.of || 6)) + .01;
    let x = mouth.x, len = Math.max(.02, mouth.y - y1);
    v.stream.visible = true; v.stream.material.color.set(v.ctx.ING[it.k].ink); v.stream.scale.set(1 + Math.sin(k * 60) * .15, len, 1);
    v.stream.position.set(x, y1 + len / 2, GLASS.z); v.stream.rotation.set(0, 0, 0);
    st.cup.g.position.x = st.x0 + GLASS.x; // il getto cade dritto nel bicchiere
    v.stream.position.x = lerp(x, st.x0 + GLASS.x, .65);
    if (L) L.fill = L.target = q;
    if (Math.random() < .5) burst(v, st.x0 + GLASS.x, y1, GLASS.z, 1, v.ctx.ING[it.k].ink, .25, .6, .35);
  } else v.stream.visible = false;
  v.lean = lerp(v.lean || 0, side * (k < .5 ? 1 : .4), .2);
}
function animServe(v, it, st) {
  let k = it.t, cup = st.cup.g, base = v.tmp.set(st.x0 + GLASS.x, COUNTER_Y + .008, GLASS.z);
  v.stream.visible = false;
  if (k < .14) { let q = easeOut(k / .14); v.lid.visible = true; v.lid.position.set(base.x, base.y + CUP_H + .4 * (1 - q) - .02, base.z); v.lid.rotation.set(0, 0, 0); cup.position.copy(base) }
  else if (k < .7) {
    let q = (k - .14) / .56, lift = Math.sin(Math.min(1, q * 4) * Math.PI / 2) * .22, sh = Math.sin(q * 46) * .07 * Math.sin(q * Math.PI);
    cup.position.set(base.x + Math.sin(q * 23) * .015, base.y + lift + sh, base.z + .05 * lift);
    cup.rotation.set(Math.sin(q * 46) * .25 * Math.sin(q * Math.PI), 0, Math.sin(q * 31) * .2);
    v.lid.position.set(cup.position.x, cup.position.y + CUP_H - .02, cup.position.z); v.lid.rotation.copy(cup.rotation);
    v.gloves[0].position.set(cup.position.x - .12, cup.position.y + .1, cup.position.z + .05); v.gloves[1].position.set(cup.position.x + .12, cup.position.y + .22, cup.position.z + .05);
    v.gloves[0].rotation.set(0, 0, -1.2); v.gloves[1].rotation.set(0, 0, 1.2);
    v.lean = Math.sin(q * 40) * .5;
    if (!it.mixed && q > .55) { it.mixed = true; mixColors(v, st, it.recipe) }
  } else {
    let q = easeOut((k - .7) / .3); cup.position.lerp(base, q); cup.rotation.set(0, 0, 0);
    v.lid.position.y += .05 * q; v.lid.position.x = lerp(v.lid.position.x, base.x + .35, q); if (q > .9) v.lid.visible = false;
    if (!it.popped) { it.popped = true; burst(v, base.x, base.y + CUP_H, base.z, 26, it.recipe.map(x => v.ctx.ING[x].ink).concat('#ffffff'), 1.1, 2.2, .7); sfx(v, 'pop') }
    v.gloves.forEach((g, j) => g.position.lerp(gloveRest(v, st, j ? 1 : -1, performance.now() / 1000), .2));
  }
}
function mixColors(v, st, recipe) {
  let T = v.T, c = new T.Color(0, 0, 0); recipe.forEach(x => c.add(new T.Color(v.ctx.ING[x].ink))); c.multiplyScalar(1 / recipe.length);
  st.cup.layers.forEach((L, j) => { if (j < recipe.length) L.color = '#' + new T.Color(v.ctx.ING[recipe[j]].ink).lerp(c, .55).getHexString() });
}
// Il bicchiere finito diventa una copia con cannuccia e stellina che scivola verso il cliente.
function serveOut(v, it, st) {
  it.done = true; let T = v.T;
  let c = makeGlass(T, v.glassMat, v.rimMat); c.g.position.copy(st.cup.g.position);
  st.cup.layers.forEach((L, j) => { let d = c.layers[j]; d.color = L.color; d.fill = L.fill; d.target = L.target; d.of = L.of });
  let straw = new T.Mesh(new T.CylinderGeometry(.007, .007, .36, 8), new T.MeshStandardMaterial({ color: '#ff5fa2', roughness: .4 })); straw.position.set(.03, .23, 0); straw.rotation.z = -.25; c.g.add(straw);
  let star = new T.Mesh(new T.OctahedronGeometry(.035, 0), new T.MeshBasicMaterial({ color: new T.Color('#ffd84d').multiplyScalar(1.4), toneMapped: false })); star.position.set(-.07, CUP_H + .03, 0); star.scale.set(1, 1, .5); c.g.add(star);
  if (it.order.vip) { let crown = new T.Mesh(new T.TorusGeometry(.05, .012, 6, 16), new T.MeshBasicMaterial({ color: '#ffd84d', toneMapped: false })); crown.position.set(0, CUP_H + .02, 0); crown.rotation.x = Math.PI / 2; c.g.add(crown) }
  v.frontScene.add(c.g); updateLayers(c);
  v.flying.push({ c, st, t: 0, correct: it.correct });
  st.cup.layers.forEach(L => { L.fill = L.target = 0 }); st.cup.g.scale.setScalar(.01); st.cup.pop = 0;
  // Reazione del cliente, testi e suoni.
  let pts = it.info?.pts ?? 0;
  if (it.correct) {
    sfx(v, 'ding'); if (it.info?.tip) setTimeout(() => sfx(v, 'tip'), 160); if (it.info?.bonus) setTimeout(() => sfx(v, 'combo', it.info.combo), 260);
    pop(v, '+' + pts, 'good'); if (it.info?.tip) pop(v, '💰 Mancia +' + it.info.tip, 'tip', 140); if (it.info?.bonus) pop(v, '🔥 Combo ×' + it.info.combo + ' (+' + it.info.bonus + ')', 'combo', 280);
    note(v, it.order.vip ? '👑 Cliente VIP soddisfatto!' : 'Perfetto! Il cliente è al settimo cielo', 1300);
  } else { sfx(v, 'wrong'); pop(v, '−1', 'bad'); note(v, 'Ops! Non era quello che aveva ordinato', 1300) }
  guestReact(v, it.order, it.correct ? 'joy' : 'sad');
}
function updateLayers(cup) {
  let y = .016, n = 0;
  for (let L of cup.layers) {
    if (!L.color || L.fill <= .001) { L.m.visible = false; continue }
    let h = (CUP_H - .03) / (L.of || 6) * L.fill, r0 = CUP_R * (.84 + .16 * (y / CUP_H)) - .006, r1 = CUP_R * (.84 + .16 * ((y + h) / CUP_H)) - .006;
    L.m.visible = true; L.m.scale.set((r0 + r1) / 2, Math.max(.001, h), (r0 + r1) / 2); L.m.position.y = y + h / 2;
    if (L.m.userData.c !== L.color) { L.m.userData.c = L.color; L.m.material.color.set(L.color); L.m.material.emissive.set(L.color).multiplyScalar(.28) }
    y += h; n++;
  }
}

// ---------------------------------------------------------------------------------------------
// Particelle e scritte
// ---------------------------------------------------------------------------------------------
function burst(v, x, y, z, n, color, speed, up, life = .8) {
  if (!v.parts) return; let L = v.parts.list;
  for (let i = 0; i < n && L.length < 250; i++) { let a = Math.random() * 6.283, s = speed * (.3 + Math.random() * .7); L.push({ x, y, z, vx: Math.cos(a) * s * .6, vy: up * (.4 + Math.random() * .8), vz: Math.sin(a) * s * .4, life, max: life, color: Array.isArray(color) ? color[i % color.length] : color, s: .6 + Math.random() }) }
}
function tickParts(v, dt) {
  let P = v.parts; if (!P) return; let n = 0;
  for (let i = P.list.length - 1; i >= 0; i--) { let p = P.list[i]; p.life -= dt; if (p.life <= 0) { P.list.splice(i, 1); continue } p.vy -= 4.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < COUNTER_Y + .01 && Math.abs(p.z - .12) < .48) { p.y = COUNTER_Y + .01; p.vy *= -.25; p.vx *= .6 } }
  for (let p of P.list) { P.d.position.set(p.x, p.y, p.z); P.d.rotation.set(p.life * 7, p.life * 5, 0); P.d.scale.setScalar(p.s * (.4 + p.life / p.max)); P.d.updateMatrix(); P.mesh.setMatrixAt(n, P.d.matrix); P.mesh.setColorAt(n, P.c.set(p.color).multiplyScalar(1.3)); n++ }
  P.mesh.count = n; P.mesh.instanceMatrix.needsUpdate = true; if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;
}
function pop(v, text, cls, delay = 0) {
  setTimeout(() => { if (view !== v) return; let el = document.createElement('div'); el.className = 'cc3-pop ' + cls; el.textContent = text; v.root.querySelector('.cc3-pops')?.append(el); setTimeout(() => el.remove(), 1500) }, delay);
}

// ---------------------------------------------------------------------------------------------
// Cliente (SVG del gioco) al bancone
// ---------------------------------------------------------------------------------------------
function guestReact(v, order, mood) {
  v.guestMood = { id: order.id, mood, until: performance.now() + 1400 };
  let g = v.root.querySelector('.cc3-guest'), body = g.querySelector('.cc3-guest-body'), c = v.ctx.customer(mini(v), order.id);
  body.innerHTML = v.ctx.monster(c, mood, 'cc3r' + order.id); g.dataset.id = 'r' + order.id;
  g.className = 'cc3-guest show ' + (mood === 'joy' ? 'joy' : 'sad');
  g.querySelector('.cc3-mood').innerHTML = mood === 'joy' ? '<i>💖</i><i>✨</i><i>💖</i>' : mood === 'gone' ? '<i>💢</i>' : '<i>💧</i><i>😣</i>';
}
function guestUpdate(v, o, now) {
  let g = v.root.querySelector('.cc3-guest'); if (!g) return;
  if (v.guestMood && now < v.guestMood.until) return;
  if (v.guestMood) { v.guestMood = null; g.className = 'cc3-guest leave'; v.guestLeft = now; return }
  if (v.guestLeft && now - v.guestLeft < 380) return;
  let id = o ? 'o' + o.id : '';
  if (g.dataset.id !== id) {
    g.dataset.id = id; v.guestLeft = 0;
    if (!o) { g.className = 'cc3-guest'; return }
    let c = v.ctx.customer(mini(v), o.id); g.querySelector('.cc3-guest-body').innerHTML = v.ctx.monster(c, 'happy', 'cc3g' + o.id); g.querySelector('.cc3-mood').innerHTML = o.vip ? '<i class="vip">👑</i>' : '';
    g.className = 'cc3-guest show enter' + (o.vip ? ' vip' : ''); sfx(v, 'door');
  }
}

// ---------------------------------------------------------------------------------------------
// HUD (aggiornato solo quando cambia)
// ---------------------------------------------------------------------------------------------
function set(v, sel, html) { let el = v.root.querySelector(sel); if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html } return el }
function ingChip(v, i, cls = '') { let a = v.ctx.ING[i]; return `<span class="cc3-chip ${cls}" style="--juice:${a.ink}">${a.icon}</span>` }
function hud(v) {
  if (!v.root?.isConnected) return;
  let m = mini(v), now = v.ctx.now(), u = v.ui, el = now - m.startsAt, tour = now < m.startsAt - 3000;
  v.root.classList.toggle('cc3-intro', tour); v.root.classList.toggle('cc3-countdown', !tour && now < m.startsAt);
  // Pulizia delle comande confermate e cambio cliente se scaduto.
  if (v.viewId === v.ctx.me) { let real = servedOf(v); for (let id of [...u.pending.keys()]) if (Object.hasOwn(real, id)) u.pending.delete(id) }
  let avail = playing(v) ? available(v) : [];
  if (!avail.some(o => o.id === u.order)) {
    let gone = u.order != null && v.ctx.orders(m.seed)[u.order], wasServed = gone && (u.pending.has(gone.id) || Object.hasOwn(servedOf(v), gone.id));
    if (gone && !wasServed && el > gone.end) { guestReact(v, gone, 'gone'); note(v, 'Il cliente se n’è andato senza bibita!', 1300); sfx(v, 'leave'); flushQueue(v); resetCup(v, true) }
    u.order = avail[0]?.id ?? null; u.recipe = [];
  }
  // Spettatore / CPU: si vede comunque una comanda (quella più vecchia).
  if (v.ctx.watch || v.ctx.isCpu()) u.order = avail[0]?.id ?? null;
  let o = currentOrder(v), served = mergedServed(v), tally = v.ctx.tally(m.seed, served, Math.min(el, m.deadline - m.startsAt));
  set(v, '#cc3Score', String(tally.score));
  set(v, '#cc3Combo', tally.combo > 1 ? '🔥 ×' + tally.combo : '');
  let left = Math.max(0, Math.ceil((m.deadline - now) / 1000)); set(v, '#cosmicTime', now < m.startsAt ? '60' : String(left));
  let ring = v.root.querySelector('#cc3Ring'); if (ring) { ring.style.strokeDashoffset = String(119.4 * (1 - clamp((m.deadline - now) / 60000, 0, 1))); ring.classList.toggle('hot', left <= 10 && now >= m.startsAt) }
  let level = 1 + Math.min(3, Math.floor(Math.max(0, el) / 15000));
  set(v, '#cc3Level', now >= m.startsAt && now < m.deadline ? 'LIVELLO ' + level + ' · ' + ['ricette da 3', 'ricette da 4', 'ricette da 5', 'ricette da 6'][level - 1] : '');
  // Ricetta grande con avanzamento e errori.
  let rec = o ? o.recipe.map((x, i) => ingChip(v, x, i < u.recipe.length ? (u.recipe[i] === x ? 'ok' : 'ko') : i === u.recipe.length ? 'next' : '')).join('<i class="cc3-arrow">›</i>') : '';
  set(v, '#cosmicRecipe', o ? `<small>${o.vip ? '👑 VIP · ' : ''}RICETTA DI ${esc(v.ctx.customer(m, o.id).name.toUpperCase())}</small><div>${rec}</div><b class="cc3-pts">${o.points} pt</b>` : `<small>${now < m.startsAt ? 'PREPARATI AL SERVIZIO' : now >= m.deadline ? 'SERVIZIO TERMINATO' : 'PROSSIMO CLIENTE IN ARRIVO…'}</small><div class="cc3-wait">✦</div>`);
  // Fumetto sopra il cliente.
  let patience = o ? clamp((o.end - el) / (o.end - o.at), 0, 1) : 0, c = o ? v.ctx.customer(m, o.id) : null;
  let bub = set(v, '.cc3-bubble', o ? `<b>${o.vip ? '👑 ' : ''}${esc(c.name)}</b><p>${esc(c.hello)}</p><div class="cc3-brec">${o.recipe.map(x => ingChip(v, x)).join('')}</div><div class="cc3-pat"><i></i></div>` : '');
  if (bub) { bub.classList.toggle('hidden', !o || !!v.guestMood); bub.classList.toggle('vip', !!o?.vip); let bar = bub.querySelector('.cc3-pat i'); if (bar) { bar.style.width = (patience * 100).toFixed(1) + '%'; bar.style.background = patience < .25 ? '#ff7b8f' : patience < .5 ? '#ffd166' : '#7ff0b0' } }
  guestUpdate(v, o, performance.now());
  // Coda clienti.
  set(v, '#cosmicOrders', avail.length ? avail.map(x => { let cc = v.ctx.customer(m, x.id), s = Math.max(0, Math.ceil((x.end - el) / 1000)); return `<button data-cosmic="order:${x.id}" class="cc3-order ${x.id === u.order ? 'active' : ''} ${x.vip ? 'vip' : ''}">${v.ctx.monster(cc, 'happy', 'cc3q' + x.id)}<div><strong>${x.vip ? '👑 ' : ''}${esc(cc.name)}</strong><span>${x.recipe.map(y => ingChip(v, y, 'mini')).join('')}</span><small>${s}s · ${x.points} pt</small></div></button>` }).join('') : `<p class="cc3-empty">${now < m.startsAt ? 'I clienti stanno entrando…' : now >= m.deadline ? 'Servizio terminato!' : 'Prossima comanda in arrivo…'}</p>`);
  // Rivali.
  let rows = v.ctx.rows(v.r, Math.min(now, m.deadline));
  set(v, '#cosmicRivals', rows.map((x, i) => `<div class="${x.id === v.viewId ? 'me' : ''}" style="--ink:${v.ctx.color(x.id)}"><i>${i + 1}</i>${esc((v.ctx.person(x.id)?.name || '').slice(0, 10))}<b>${x.score}</b></div>`).join(''));
  v.baristas.forEach((b, i) => { let row = rows.find(x => x.id === v.ids[i]); let t = row ? row.score + ' pt' : ''; if (b.score.textContent !== t) b.score.textContent = t });
  // Pulsanti.
  let can = canAct(v);
  for (let b of v.root.querySelectorAll('[data-cosmic]')) {
    let a = b.dataset.cosmic;
    b.disabled = !can || (!a.startsWith('order:') && (!o || (a === 'serve' ? u.recipe.length !== o.recipe.length : a === 'undo' || a === 'clear' ? !u.recipe.length : u.recipe.length >= o.recipe.length)));
    if (a === 'serve') b.classList.toggle('ready', !b.disabled);
  }
  set(v, '#cosmicNotice', performance.now() < u.noticeUntil ? esc(u.notice) : '');
  // Intro e conto alla rovescia.
  if (tour) {
    let e = Math.max(0, now - (m.cosmicTourAt ?? now)), stage = e < 1900 ? 0 : e < 4600 ? 1 : e < 6500 ? 2 : 3;
    set(v, '#cosmicTourCaption', ['Benvenuti al Nebula Café, il bar più stellare della galassia!', 'I baristi prendono posto dietro il bancone…', 'Arrivano i primi clienti: hanno una gran sete!', 'Pronti? Si apre il servizio!'][stage]);
    let bar = v.root.querySelector('#cosmicTourProgress'); if (bar) bar.style.width = Math.min(100, e / v.ctx.TOUR * 100) + '%';
    if (v.tourStage !== stage) {
      v.tourStage = stage; if (stage === 2) {
        sfx(v, 'door');
        set(v, '.cc3-tourguests', [0, 1, 2, 3].map(i => `<div style="--i:${i}">${v.ctx.monster(v.ctx.customer(m, i), 'happy', 'cc3t' + i)}</div>`).join(''));
      }
    }
  }
  let cd = now < m.startsAt && !tour ? Math.ceil((m.startsAt - now) / 1000) : now >= m.startsAt && now < m.startsAt + 700 ? 0 : -1;
  if (v.cd !== cd) { v.cd = cd; set(v, '#cc3Count', cd > 0 ? `<b>${cd}</b>` : cd === 0 ? '<b class="go">APERTO!</b>' : ''); if (cd >= 0) sfx(v, 'beep', cd === 0) }
  let cdEl = v.root.querySelector('#cc3Count'); if (cdEl) cdEl.classList.toggle('on', cd >= 0);
  v.root.classList.toggle('cc3-over', now >= m.deadline);
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
function camTarget(v, now) {
  let m = mini(v), n = v.ids.length, cx = (n - 1) * STATION_W / 2, me = Math.max(0, v.ids.indexOf(v.viewId)) * STATION_W;
  let portrait = v.h > v.w * 1.05, pov = portrait ? { x: me + .1, y: 1.72, z: 2.75, lx: me + .1, ly: 1.34, lz: 0 } : { x: me + .02, y: 1.62, z: 2.3, lx: me + .02, ly: 1.32, lz: 0 };
  if (!Number.isFinite(m.cosmicTourAt) || now >= m.startsAt - 3000) return pov;
  let e = (now - m.cosmicTourAt) / 1000, span = Math.max(1, n - 1) * STATION_W;
  let wide = { x: cx, y: 2.5, z: 4.4 + span * .55, lx: cx, ly: 1.5, lz: -1 };
  if (e < 1.9) { let q = ease(e / 1.9); return { x: cx + Math.sin(q * 2) * .6, y: lerp(3.6, wide.y, q), z: lerp(wide.z + 4, wide.z, q), lx: cx, ly: 1.6, lz: -1 } }
  if (e < 4.6) { let q = ease((e - 1.9) / 2.7), x = lerp(-0.2, span + .2, q); return { x, y: 1.9, z: 4.1, lx: x, ly: 1.4, lz: -.3 } }
  if (e < 6.5) { let q = ease((e - 4.6) / 1.9); return { x: lerp(span + .2, cx, q), y: lerp(1.9, 2.3, q), z: lerp(4.1, wide.z * .8, q), lx: cx, ly: 1.4, lz: -.5 } }
  let q = ease(clamp((e - 6.5) / 1.5, 0, 1)), from = { x: cx, y: 2.3, z: wide.z * .8, lx: cx, ly: 1.4, lz: -.5 };
  return Object.fromEntries(Object.keys(pov).map(k => [k, lerp(from[k], pov[k], q)]));
}
function frame(v) {
  let t = performance.now(), dt = Math.min(.05, (t - v.last) / 1000); v.last = t;
  if (t - (v.hudAt || 0) > 90) { v.hudAt = t; hud(v) }
  if (!v.ready || !v.w) return;
  let T = v.T, now = v.ctx.now(), m = mini(v), cam = v.camera, tgt = camTarget(v, now), c = v.cam;
  let k = now < m.startsAt - 3000 ? .2 : .1; for (let key in tgt) c[key] = lerp(c[key], tgt[key], k);
  cam.position.set(c.x, c.y, c.z); cam.lookAt(c.lx, c.ly, c.lz);
  // Luci che seguono la postazione inquadrata.
  for (let L of v.backLights) L.position.x = c.lx + (L.color.r > .9 ? -1.1 : 1.1);
  v.frontLights[0].position.x = c.lx + .4;
  let ts = t / 1000; v.ledMat.color.setHSL((ts * .05) % 1, .9, .62);
  v.dust.rotation.y = Math.sin(ts * .05) * .02; v.dust.position.y = Math.sin(ts * .3) * .05;
  // Animazioni della propria postazione.
  tickQueue(v, dt);
  // Animazioni delle altre postazioni: quando servono una bibita, salta e scivola via.
  for (let st of v.stations) {
    let s = st.id === v.viewId && v.viewId === v.ctx.me ? null : servedOf(v, st.id), cnt = s ? Object.keys(s).length : 0;
    if (s) {
      let prev = v.seen[st.id] ?? cnt; v.seen[st.id] = cnt;
      if (cnt > prev) {
        let last = Object.entries(s).sort((a, b) => b[1].at - a[1].at)[0], o = last && v.ctx.orders(m.seed)[+last[0]];
        if (o) {
          if (st.id === v.viewId) { st.cup.layers.forEach((L, j) => { if (j < o.recipe.length) { L.color = v.ctx.ING[o.recipe[j]].ink; L.of = o.recipe.length; L.fill = L.target = 1 } }); enqueue(v, { kind: 'serve', order: o, correct: last[1].correct, recipe: o.recipe, info: v.ctx.tally(m.seed, s, elapsed(v)).per[o.id] }) }
          else { st.hop = 1; burst(v, st.x0 + GLASS.x, COUNTER_Y + .3, GLASS.z, 14, last[1].correct ? ['#ffd84d', '#ffffff', st.color] : ['#8a8aa8'], 1, 1.6, .7) }
        }
      }
      // Spettatore: il bicchiere dell'altro si riempie piano mentre "lavora".
      if (st.id === v.viewId && !v.act && !v.queue.length) {
        let av = available(v)[0];
        if (av) { let q = clamp(((elapsed(v) - av.at) / 1000) / (1 + av.recipe.length * .8), 0, .98), n2 = av.recipe.length; st.cup.layers.forEach((L, j) => { L.of = n2; let f = clamp(q * n2 - j, 0, 1); if (j < n2) { L.color = v.ctx.ING[av.recipe[j]].ink; L.fill = L.target = f } else L.fill = L.target = 0 }) }
      }
    }
    if (st.hop) { st.hop = Math.max(0, st.hop - dt * 2.2); st.cup.g.position.y = COUNTER_Y + .008 + Math.sin((1 - st.hop) * Math.PI) * .12 }
    if (st.cup.pop != null) { st.cup.pop = Math.min(1, st.cup.pop + dt * 3.5); st.cup.g.scale.setScalar(Math.max(.01, back(st.cup.pop))); if (st.cup.pop >= 1) { st.cup.pop = null; st.cup.g.scale.setScalar(1) } }
    updateLayers(st.cup);
    // Bottiglie che oscillano leggermente come in un bar a gravità zero.
    st.bottles.forEach((b, j) => { if (!(v.act?.kind === 'pour' && st.id === v.viewId && v.act.k === j)) b.position.y = b.userData.home.y + Math.max(0, Math.sin(ts * 1.6 + j * 1.3 + st.i)) * .006 });
  }
  // Bicchieri serviti che scivolano verso il cliente.
  for (let i = v.flying.length - 1; i >= 0; i--) {
    let f = v.flying[i]; f.t += dt / 1.1; let q = easeOut(Math.min(1, f.t)), x0 = f.st.x0 + GLASS.x;
    f.c.g.position.set(lerp(x0, f.st.x0 + (f.st.id === v.viewId ? (v.guestX ?? -1) : -1) - .05, q), COUNTER_Y + .008 + (f.correct ? 0 : Math.abs(Math.sin(q * 9)) * .04 * (1 - q)), GLASS.z + q * .12);
    if (!f.correct && q > .5) f.c.g.rotation.z = Math.min(1.2, (q - .5) * 3);
    f.c.g.scale.setScalar(f.t > .85 ? Math.max(.01, 1 - (f.t - .85) * 6.6) : 1);
    if (Math.random() < .3) burst(v, f.c.g.position.x, COUNTER_Y + .05, f.c.g.position.z, 1, f.correct ? '#ffd84d' : '#8a8aa8', .3, .3, .4);
    updateLayers(f.c);
    if (f.t >= 1) { v.frontScene.remove(f.c.g); f.c.g.traverse(o => { if (o.geometry && o !== f.c.g) o.geometry.dispose?.() }); v.flying.splice(i, 1) }
  }
  tickParts(v, dt);
  // Guanti visibili solo sulla postazione inquadrata durante il gioco.
  let showGloves = now >= m.startsAt - 3000; v.gloves.forEach(g => g.visible = showGloves);
  // PNG dei baristi: proiezione dei piedi e della testa.
  let cw = v.w, ch = v.h, lean = v.lean || 0;
  v.baristas.forEach((b, i) => {
    let x = i * STATION_W, foot = v.tmp.set(x, .05, BARISTA_Z).project(cam), head = v.tmp2.set(x, 2.06, BARISTA_Z).project(cam);
    let fy = (1 - foot.y) / 2 * ch, hy = (1 - head.y) / 2 * ch, fx = (foot.x + 1) / 2 * cw, hpx = Math.max(1, fy - hy);
    let off = foot.z > 1 || fx < -hpx || fx > cw + hpx;
    if (off) { if (b.el.style.display !== 'none') b.el.style.display = 'none'; return }
    if (b.el.style.display === 'none') b.el.style.display = '';
    let mine = v.ids[i] === v.viewId, st = v.stations[i], hop = st.hop ? Math.sin((1 - st.hop) * Math.PI) * .06 : 0;
    b.el.style.transform = `translate3d(${(fx - hpx * .42).toFixed(1)}px,${(hy - hop * hpx).toFixed(1)}px,0)`;
    b.el.style.width = (hpx * .84).toFixed(1) + 'px'; b.el.style.height = hpx.toFixed(1) + 'px';
    if (mine) b.body.style.transform = `translateX(${(lean * 9).toFixed(1)}%) rotate(${(lean * 7).toFixed(2)}deg)`;
    else if (b.body.style.transform) b.body.style.transform = '';
  });
  // Cliente: posizionato a sinistra davanti al bancone della postazione inquadrata.
  let g = v.root.querySelector('.cc3-guest');
  if (g) {
    let st = stationOf(v), half = (cam.position.z - GLASS.z) * Math.tan(cam.fov * Math.PI / 360) * cam.aspect; v.guestX = -clamp(half * .78, .5, 1.3);
    let pops = v.root.querySelector('.cc3-pops'), pp = v.tmp.set((st?.x0 ?? 0) + GLASS.x, COUNTER_Y + .5, GLASS.z).project(cam);
    if (pops) { pops.style.left = ((pp.x + 1) / 2 * cw).toFixed(1) + 'px'; pops.style.top = ((1 - pp.y) / 2 * ch).toFixed(1) + 'px' }
  }
  v.back.render(v.backScene, cam);
  v.front.clear(); v.front.render(v.frontScene, cam);
}
