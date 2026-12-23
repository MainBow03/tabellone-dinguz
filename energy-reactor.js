// Star Party · Energia Critica — Reattore Stellare 3D, conduttore V.O.L.T. 2.0 e interfaccia.
// Le regole (punteggi, calore, imprevisti) restano in index.html: qui arrivano tramite ctx.rules,
// così questo modulo si occupa solo di mostrarle in modo chiaro.
// I ritratti dei personaggi restano livelli DOM proiettati sopra la scena (le immagini esterne
// non si possono usare come texture WebGL).

const MOBILE = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const REVEAL_DELAY = 2400, REVEAL_STEP = 1400, REVEAL_FILL = 900;
const HEAT_INK = ['#61f9cd', '#61f9cd', '#ffb347', '#ff4f6a'];

let S = null;          // stato della vista corrente
let stylesDone = false;

// ───────────────────────────── utilità di regola ─────────────────────────────
// Ordine di rivelazione dei risultati: dall'ultimo classificato al primo.
export function energyRevealAt(last, place, n) { return last.at + REVEAL_DELAY + (n - place) * REVEAL_STEP }
export function energyResultsDuration(n, champion) { return REVEAL_DELAY + n * REVEAL_STEP + (champion ? 4800 : 3000) }

export function energyInk(n) { return n <= 0 ? '#697084' : n < 25 ? '#ff536d' : n < 60 ? '#ffce67' : '#61f9cd' }

// Energia mostrata in questo istante (animata durante i risultati e la ricarica).
export function energyShown(r, id, now, stage) {
  const v = r.survival, last = v.last;
  if (stage === 'results' && last) {
    const row = last.changes.find(x => x.id === id);
    if (row) {
      const f = clamp((now - energyRevealAt(last, row.place, last.changes.length)) / REVEAL_FILL, 0, 1);
      return Math.round(last.before[id] + row.delta * ease(f));
    }
  }
  if (stage === 'intro' && v.event === 'recharge' && v.recharged) {
    const f = clamp((now - r.mini.transitionAt - 4200) / 1200, 0, 1);
    return Math.round(v.energy[id] - (v.recharged[id] || 0) * (1 - f));
  }
  return v.energy[id] || 0;
}

// ───────────────────────────── V.O.L.T. 2.0 ─────────────────────────────
// Robot conduttore: testa con schermo-faccia (texture canvas con espressioni), cilindro da
// presentatore, papillon, mani fluttuanti, microfono, antenna a bobina di Tesla, base a levitazione.
function drawFace(g, mood, mouth, blink) {
  const W = 256, H = 160;
  g.clearRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1a33'); bg.addColorStop(1, '#06101f');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.globalAlpha = .1; g.fillStyle = '#7ff'; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2); g.globalAlpha = 1;
  const ink = mood === 'sad' ? '#8fc8ff' : mood === 'shocked' ? '#fff27a' : mood === 'angry' ? '#ff7a8a' : '#7dfff0';
  g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 11;
  g.shadowColor = ink; g.shadowBlur = 16;
  const eye = (x, flip) => {
    if (blink && mood !== 'wink') { g.beginPath(); g.moveTo(x - 22, 62); g.lineTo(x + 22, 62); g.stroke(); return }
    if (mood === 'happy' || (mood === 'wink' && flip)) { g.beginPath(); g.arc(x, 72, 22, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); return }
    if (mood === 'wink') { g.beginPath(); g.moveTo(x - 22, 62); g.lineTo(x + 22, 58); g.stroke(); return }
    if (mood === 'excited') { star(g, x, 60, 25, 11); return }
    if (mood === 'shocked') { g.beginPath(); g.arc(x, 60, 25, 0, Math.PI * 2); g.lineWidth = 8; g.stroke(); g.beginPath(); g.arc(x, 60, 8, 0, Math.PI * 2); g.fill(); g.lineWidth = 11; return }
    if (mood === 'sad') { g.beginPath(); g.ellipse(x, 66, 15, 19, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 7; g.beginPath(); g.moveTo(x - 24, flip ? 36 : 44); g.lineTo(x + 24, flip ? 44 : 36); g.stroke(); g.lineWidth = 11; return }
    if (mood === 'angry') { g.beginPath(); g.ellipse(x, 66, 15, 17, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 7; g.beginPath(); g.moveTo(x - 24, flip ? 44 : 36); g.lineTo(x + 24, flip ? 36 : 44); g.stroke(); g.lineWidth = 11; return }
    g.beginPath(); g.ellipse(x, 60, 17, 25, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#e9fffd'; g.beginPath(); g.arc(x + 6, 50, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = ink; g.shadowBlur = 16;
  };
  eye(84, false); eye(172, true);
  // Bocca: aperta mentre parla, altrimenti cambia con l'umore.
  g.lineWidth = 9;
  if (mouth > 0) { g.beginPath(); g.ellipse(128, 120, 16 + mouth * 3, 4 + mouth * 7, 0, 0, Math.PI * 2); g.fill() }
  else if (mood === 'sad') { g.beginPath(); g.arc(128, 138, 20, Math.PI * 1.15, Math.PI * 1.85); g.stroke() }
  else if (mood === 'shocked') { g.beginPath(); g.ellipse(128, 122, 12, 15, 0, 0, Math.PI * 2); g.stroke() }
  else if (mood === 'angry') { g.beginPath(); g.moveTo(104, 124); g.lineTo(152, 124); g.stroke() }
  else { g.beginPath(); g.arc(128, 104, 26, Math.PI * .18, Math.PI * .82); g.stroke() }
  g.shadowBlur = 0;
  // Guance digitali quando è felice.
  if (mood === 'happy' || mood === 'excited' || mood === 'wink') { g.fillStyle = '#ff7ab866'; g.beginPath(); g.ellipse(48, 104, 16, 8, 0, 0, Math.PI * 2); g.ellipse(208, 104, 16, 8, 0, 0, Math.PI * 2); g.fill() }
}
function star(g, x, y, R, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) } g.closePath(); g.fill() }

export function buildVolt(T, scene) {
  const root = new T.Group(); scene.add(root);
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: o.r ?? .32, metalness: o.m ?? .2, emissive: o.e ? color : '#000', emissiveIntensity: o.e || 0 });
  const shell = new T.MeshPhysicalMaterial({ color: '#eef6ff', roughness: .18, metalness: .05, clearcoat: 1, clearcoatRoughness: .12 });
  const navy = std('#1f2c58', { r: .4, m: .3 }), gold = std('#ffc95a', { r: .25, m: .75, e: .18 }), red = std('#ff3f6c', { r: .35, e: .25 });
  const cyan = std('#5ffbe8', { e: 1.6 }), dark = std('#141b2e', { r: .5 }), glove = new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: .35, clearcoat: .6 });
  const add = (geo, mat, x, y, z, p = root) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); p.add(o); return o };
  // Base a levitazione
  const hover = new T.Group(); root.add(hover);
  add(new T.CylinderGeometry(.62, .78, .18, 28), dark, 0, .09, 0, hover);
  const hoverRing = add(new T.TorusGeometry(.7, .05, 8, 40), cyan, 0, .2, 0, hover); hoverRing.rotation.x = Math.PI / 2;
  const beam = add(new T.ConeGeometry(.62, 1.0, 24, 1, true), new T.MeshBasicMaterial({ color: '#7ffff0', transparent: true, opacity: .16, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }), 0, .72, 0, hover); beam.rotation.x = Math.PI;
  beam.userData.spFxSkip = true;
  // Corpo
  const body = new T.Group(); body.position.y = 1.35; root.add(body);
  const torso = add(new T.SphereGeometry(.62, 32, 20), shell, 0, 0, 0, body); torso.scale.set(1, 1.08, .86);
  const belly = add(new T.SphereGeometry(.6, 28, 16, 0, Math.PI * 2, Math.PI * .55, Math.PI * .45), navy, 0, -.02, 0, body); belly.scale.set(1.04, 1.1, .9);
  // Emblema a fulmine sul petto
  const bolt = new T.Shape(); bolt.moveTo(.06, .26); bolt.lineTo(-.17, -.02); bolt.lineTo(-.02, -.02); bolt.lineTo(-.08, -.27); bolt.lineTo(.17, .05); bolt.lineTo(.02, .05); bolt.closePath();
  const chest = add(new T.ExtrudeGeometry(bolt, { depth: .06, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 }), std('#ffe27a', { e: 1.1 }), 0, .1, .5, body);
  // Papillon
  for (const s of [-1, 1]) { const c = add(new T.ConeGeometry(.12, .22, 4), red, s * .12, .5, .44, body); c.rotation.z = s * Math.PI / 2 }
  add(new T.SphereGeometry(.055, 12, 8), gold, 0, .5, .48, body);
  // Testa
  const head = new T.Group(); head.position.y = 1.0; body.add(head);
  const skull = add(new T.SphereGeometry(.62, 36, 24), shell, 0, 0, 0, head); skull.scale.set(1.18, .9, .95);
  const faceCanvas = document.createElement('canvas'); faceCanvas.width = 256; faceCanvas.height = 160;
  const faceTex = new T.CanvasTexture(faceCanvas); faceTex.colorSpace = T.SRGBColorSpace;
  const face = add(new T.SphereGeometry(.6, 36, 20, Math.PI * .18, Math.PI * .64, Math.PI * .26, Math.PI * .48), new T.MeshBasicMaterial({ map: faceTex, toneMapped: false }), 0, 0, .03, head);
  face.scale.set(1.18 * 1.02, .9 * 1.02, .95 * 1.03);
  face.userData.spFxSkip = true;
  for (const s of [-1, 1]) {
    const ear = add(new T.CylinderGeometry(.17, .17, .16, 24), navy, s * .74, 0, 0, head); ear.rotation.z = Math.PI / 2;
    const earGlow = add(new T.TorusGeometry(.13, .03, 8, 24), cyan, s * .83, 0, 0, head); earGlow.rotation.y = Math.PI / 2;
  }
  // Cilindro da presentatore, un po' inclinato
  const hat = new T.Group(); hat.position.set(.12, .5, -.02); hat.rotation.z = -.2; head.add(hat);
  add(new T.CylinderGeometry(.46, .46, .05, 32), navy, 0, 0, 0, hat);
  add(new T.CylinderGeometry(.3, .32, .5, 32), navy, 0, .27, 0, hat);
  add(new T.CylinderGeometry(.325, .325, .1, 32), gold, 0, .08, 0, hat);
  // Antenna con sfera elettrica
  const antenna = new T.Group(); antenna.position.set(-.42, .45, 0); antenna.rotation.z = .35; head.add(antenna);
  add(new T.CylinderGeometry(.025, .04, .42, 10), std('#a8b8cc', { m: .8 }), 0, .21, 0, antenna);
  const tip = add(new T.SphereGeometry(.09, 16, 12), cyan, 0, .46, 0, antenna);
  // Mani fluttuanti (guanti da presentatore)
  const hands = [];
  for (const s of [-1, 1]) {
    const h = new T.Group(); h.position.set(s * .95, .05, .15); body.add(h);
    const palm = add(new T.SphereGeometry(.2, 20, 14), glove, 0, 0, 0, h); palm.scale.set(1, 1.1, .8);
    const thumb = add(new T.SphereGeometry(.08, 12, 8), glove, -s * .15, .1, .05, h); thumb.scale.set(1, 1.5, 1);
    add(new T.TorusGeometry(.17, .045, 8, 20), navy, 0, -.15, 0, h).rotation.x = Math.PI / 2;
    if (s === -1) { // microfono
      const mic = new T.Group(); mic.position.set(.02, .08, .14); mic.rotation.x = -.35; h.add(mic);
      add(new T.CylinderGeometry(.045, .035, .42, 12), dark, 0, .12, 0, mic);
      add(new T.SphereGeometry(.1, 16, 12), std('#c7d4e6', { m: .8, r: .4 }), 0, .36, 0, mic);
      add(new T.TorusGeometry(.06, .016, 6, 16), cyan, 0, .27, 0, mic).rotation.x = Math.PI / 2;
    }
    hands.push(h);
  }
  // Scintille dell'antenna
  const arcGeo = new T.BufferGeometry(); arcGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 8), 3));
  const arc = new T.Line(arcGeo, new T.LineBasicMaterial({ color: '#c8fffa', transparent: true, opacity: .9, blending: T.AdditiveBlending }));
  arc.userData.spFxSkip = true; tip.add(arc);
  const host = { root, body, head, hands, hover, hoverRing, beam, tip, arc, face: { canvas: faceCanvas, g: faceCanvas.getContext('2d'), tex: faceTex, key: '' }, cyan, mood: 'normal' };
  drawFace(host.face.g, 'normal', 0, false); faceTex.needsUpdate = true;
  // Compatibilità con la cerimonia: alcuni chiamanti animano ancora host.mouth.
  host.mouth = { scale: { y: 1 } };
  return host;
}

// opts: {mood, talking, gesture: 'wave'|'point'|'cheer'|'shrug'|null}
export function animateVolt(host, ts, opts = {}) {
  if (!host) return;
  const t = ts * .001, mood = opts.mood || 'normal', talking = !!opts.talking, gesture = opts.gesture || null;
  host.body.position.y = 1.35 + .08 * Math.sin(t * 2.2);
  host.body.rotation.z = .04 * Math.sin(t * 1.3);
  host.head.rotation.y = .18 * Math.sin(t * .9) + (talking ? .05 * Math.sin(t * 5) : 0);
  host.head.rotation.x = talking ? .04 * Math.sin(t * 7) : 0;
  host.hoverRing.scale.setScalar(1 + .06 * Math.sin(t * 6));
  host.beam.material.opacity = .12 + .06 * Math.sin(t * 9);
  const [L, R] = host.hands;
  L.position.set(-.82, -.05 + .05 * Math.sin(t * 2.4), .38); L.rotation.set(0, 0, .3); // tiene il microfono davanti
  let rx = .95, ry = .05, rz = .15, rr = 0;
  if (gesture === 'wave') { ry = .7; rz = .1; rr = .5 * Math.sin(t * 9) }
  else if (gesture === 'point') { rx = 1.05; ry = .45; rz = .55 }
  else if (gesture === 'cheer') { ry = .95 + .12 * Math.sin(t * 10); L.position.y = .85 + .1 * Math.sin(t * 10 + 1); L.position.x = -.9 }
  else if (gesture === 'shrug') { ry = .15; rx = 1.1; L.position.y = .15 }
  else if (talking) { ry = .15 + .15 * Math.sin(t * 3.5); rz = .25 + .1 * Math.sin(t * 2.7) }
  R.position.set(rx, ry + .04 * Math.sin(t * 2.4 + 1), rz); R.rotation.set(0, 0, rr - .3);
  // Faccia
  const blink = (ts % 4200) < 130;
  const mouth = talking ? 1 + Math.round(2 * Math.abs(Math.sin(t * 13)) * (.6 + .4 * Math.sin(t * 3.1))) : 0;
  const key = mood + mouth + blink;
  if (host.face.key !== key) { host.face.key = key; drawFace(host.face.g, mood, mouth, blink); host.face.tex.needsUpdate = true }
  host.cyan.emissiveIntensity = 1.3 + .4 * Math.sin(t * 4);
  // Scintilla sull'antenna ogni tanto (più spesso quando è eccitato)
  const pos = host.arc.geometry.attributes.position, sparks = mood === 'excited' || mood === 'shocked' ? 2 : .6;
  const on = Math.sin(t * 7.3) + Math.sin(t * 3.1) > 2 - sparks;
  host.arc.visible = on;
  if (on) { let x = 0, y = 0, z = 0; for (let i = 0; i < 8; i++) { pos.setXYZ(i, x, y, z); x += (Math.random() - .5) * .12; y += .05 + Math.random() * .06; z += (Math.random() - .5) * .12 } pos.needsUpdate = true }
}

// ───────────────────────────── dialoghi ─────────────────────────────
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
const pick = (list, seed) => list[seed % list.length];
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);

export const ENERGY_LESSONS = [
  { at: 0, title: 'Benvenuti al Reattore Stellare!', text: 'Sono V.O.L.T., il vostro conduttore! Stasera conta una sola cosa: restare accesi fino alla fine.', demo: 'welcome', mood: 'excited', gesture: 'wave', close: true },
  { at: 6500, title: '① La tua batteria', text: 'Ognuno ha una batteria: si parte da 100 ⚡ e si arriva al massimo a 150. Se scende a 0, la postazione si spegne e sei fuori!', demo: 'battery', mood: 'normal', gesture: 'point' },
  { at: 14000, title: '② I minigiochi spostano l’energia', text: 'Dopo ogni minigioco chi arriva in alto guadagna, chi arriva in basso perde. Questa è la tabella di stasera:', demo: 'table', mood: 'happy', gesture: 'point' },
  { at: 22000, title: '③ Il reattore si scalda', text: 'Dalla sfida 5 le perdite valgono ×1,5, dalla sfida 9 valgono il doppio. E ogni 4 sfide arriva un imprevisto!', demo: 'heat', mood: 'shocked', gesture: 'shrug' },
  { at: 29500, title: '④ Vince l’ultimo acceso', text: 'Non serve vincere sempre: basta non spegnersi mai. Se vedi ⚠ accanto al tuo nome, un ultimo posto ti elimina. Pronti? Si parte!', demo: 'win', mood: 'wink', gesture: 'cheer', close: true }
];
export const ENERGY_TUTORIAL_MS = 37000;
export function energyLessonAt(age) { let i = 0; for (let j = 1; j < ENERGY_LESSONS.length; j++) if (age >= ENERGY_LESSONS[j].at) i = j; return i }

function lineFor(r, stage, now, ctx) {
  const v = r.survival, P = r.players, R = ctx.rules, name = id => P[id]?.name || '?';
  if (stage === 'intro' && r.round === 1) {
    const age = Math.max(0, now - r.mini.transitionAt), i = energyLessonAt(age), l = ENERGY_LESSONS[i];
    return { key: 'lesson' + i, ...l, step: i, age: age - l.at, progress: Math.min(1, age / ENERGY_TUTORIAL_MS) };
  }
  if (stage === 'spectate') {
    const lead = v.active.slice().sort((a, b) => v.energy[b] - v.energy[a])[0];
    return { key: 'watch', title: 'Sei in tribuna', text: 'La tua postazione è spenta, ma lo spettacolo continua! Scegli chi seguire qui sotto. In testa c’è ' + name(lead) + ' con ' + v.energy[lead] + ' ⚡.', mood: 'sad', gesture: 'shrug' };
  }
  if (stage === 'results') {
    const last = v.last, n = last.changes.length, seed = hash(r.code + r.round);
    if (now < last.at + REVEAL_DELAY) return { key: 'res-open', title: 'Il verdetto del reattore', text: 'Vediamo come cambia l’energia dopo ' + ctx.miniName(last.type || r.mini?.type) + '. Partiamo dall’ultimo posto…', mood: 'normal', gesture: 'point' };
    const k = Math.floor((now - last.at - REVEAL_DELAY) / REVEAL_STEP);
    if (k < n) {
      const row = last.changes[n - 1 - k], who = name(row.id);
      if (row.energy === 0) return { key: 'res' + k, title: row.place + '° posto · ' + who, text: pick(['Nooo! La batteria di ' + who + ' è a zero: postazione spenta!', who + ' resta senza energia… si spengono le luci!', 'Blackout per ' + who + '! Grazie di aver giocato, si va in tribuna.'], seed + k) + ' (' + signed(row.delta) + ' ⚡)', mood: 'shocked', gesture: 'shrug', focus: row.id, out: true };
      if (row.delta < 0) return { key: 'res' + k, title: row.place + '° posto · ' + who, text: pick([who + ' perde ' + (-row.delta) + ' ⚡. Restano ' + row.energy + '.', 'Ahia! ' + (-row.delta) + ' ⚡ in meno per ' + who + ', ora a ' + row.energy + '.', who + ' scende a ' + row.energy + ' ⚡ (' + signed(row.delta) + ').'], seed + k) + (row.energy <= ctx.rules.dangerLine(r) ? ' Attenzione: ora è a rischio!' : ''), mood: row.energy < 30 ? 'sad' : 'normal', focus: row.id };
      if (row.delta > 0) return { key: 'res' + k, title: row.place + '° posto · ' + who, text: row.place === 1 ? pick(['Vittoria per ' + who + '! ' + signed(row.delta) + ' ⚡, ora a ' + row.energy + '.', who + ' vince e fa il pieno: ' + signed(row.delta) + ' ⚡!'], seed + k) : who + ' guadagna ' + row.delta + ' ⚡ e sale a ' + row.energy + '.', mood: row.place === 1 ? 'excited' : 'happy', gesture: row.place === 1 ? 'cheer' : null, focus: row.id };
      return { key: 'res' + k, title: row.place + '° posto · ' + who, text: who + (row.requested > 0 ? ' è già al massimo: resta a ' + row.energy + ' ⚡.' : ' non perde e non guadagna: resta a ' + row.energy + ' ⚡.'), mood: 'normal', focus: row.id };
    }
    if (v.champion) return { key: 'champ', title: 'Abbiamo un campione!', text: name(v.champion) + ' è l’ultimo concorrente acceso! Il reattore è tutto suo!', mood: 'excited', gesture: 'cheer', focus: v.champion, close: false };
    const order = v.active.slice().sort((a, b) => v.energy[b] - v.energy[a]), risk = v.active.filter(id => v.energy[id] <= ctx.rules.dangerLine(r, true));
    const outNow = last.changes.filter(x => x.energy === 0).length;
    return { key: 'res-sum', title: 'Situazione dopo la sfida ' + r.round, text: 'In testa ' + name(order[0]) + ' con ' + v.energy[order[0]] + ' ⚡. ' + (outNow ? 'Restano ' + v.active.length + ' concorrenti. ' : '') + (risk.length ? '⚠ A rischio: ' + risk.map(name).join(', ') + '.' : 'Nessuno è ancora a rischio… per ora!'), mood: 'happy', gesture: 'point' };
  }
  // intro delle sfide successive
  const ev = v.event && R.EVENTS[v.event], heat = R.heat(r.round), prevHeat = R.heat(r.round - 1);
  if (ev) {
    const age = now - r.mini.transitionAt;
    if (age < 3600) return { key: 'ev-spin', title: 'Sfida ' + r.round + ': imprevisto!', text: 'Ogni 4 sfide il reattore impazzisce. Vediamo cosa esce dalla ruota…', mood: 'excited', gesture: 'point' };
    return { key: 'ev', title: ev[0] + ' ' + ev[1], text: ev[2] + (v.event === 'secondChance' ? ' Protetti: ' + Object.keys(v.shields || {}).map(name).join(', ') + '.' : ''), mood: v.event === 'blackout' ? 'shocked' : v.event === 'recharge' ? 'happy' : 'excited', gesture: 'cheer' };
  }
  if (heat > prevHeat) return { key: 'heat', title: 'Il reattore si scalda! 🔥', text: 'Da questa sfida le perdite valgono ×' + R.HEAT[heat].label + '. Chi ha poca energia deve stare attento!', mood: 'shocked', gesture: 'shrug' };
  const order = v.active.slice().sort((a, b) => v.energy[b] - v.energy[a]), seed = hash(r.code + 'n' + r.round);
  const risk = v.active.filter(id => v.energy[id] <= ctx.rules.dangerLine(r, true));
  const lines = [
    { t: 'Prossima sfida!', x: 'In testa c’è ' + name(order[0]) + ' con ' + v.energy[order[0]] + ' ⚡. Chi riuscirà a fermarlo?' },
    { t: 'Si riparte!', x: risk.length ? '⚠ ' + risk.map(name).join(', ') + (risk.length > 1 ? ' sono' : ' è') + ' a rischio: un ultimo posto spegne la postazione!' : 'Nessuno è a rischio, ma il reattore non perdona. Concentrati!' },
    { t: 'Sfida ' + r.round, x: 'Ricorda: vincere vale ' + signed(R.preview(r)[0]) + ' ⚡, l’ultimo posto ' + signed(R.preview(r).at(-1)) + ' ⚡.' }
  ];
  const l = pick(lines, seed);
  return { key: 'next' + (seed % 3), title: l.t, text: l.x, mood: risk.length ? 'normal' : 'happy', gesture: 'point' };
}

// ───────────────────────────── stile ─────────────────────────────
function styles() {
  if (stylesDone) return; stylesDone = true;
  const css = `
.ecx{max-width:1320px;margin:auto;color:#eef3ff;text-align:left;--heat:#61f9cd}
.ecx-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:6px 4px 10px}
.ecx-top .eyebrow{color:#7ef7e0;letter-spacing:.22em;font-size:.68rem;font-weight:900}
.ecx-top h1{margin:2px 0 0;font-size:clamp(1.35rem,3.4vw,2.35rem);line-height:1.08;background:linear-gradient(90deg,#d8fffa,#fff4c4);-webkit-background-clip:text;background-clip:text;color:transparent}
.ecx-chips{display:flex;gap:6px;flex-wrap:wrap}
.ecx-chip{display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;background:#141b36;border:1px solid #3d4c7c;font-size:.74rem;font-weight:800;white-space:nowrap}
.ecx-chip b{color:#fff}.ecx-chip.heat{border-color:var(--heat);color:var(--heat)}.ecx-chip.heat i{display:inline-flex;gap:2px}.ecx-chip.heat i span{width:7px;height:12px;border-radius:2px;background:#2b3458}.ecx-chip.heat i span.on{background:var(--heat);box-shadow:0 0 6px var(--heat)}
.ecx-chip.event{border-color:#ffd56b;color:#ffe9a6;background:#3a2a1a}
.ecx-main{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;align-items:start}
.ecx-world{position:relative;height:clamp(420px,min(50vw,calc(100vh - 210px)),640px);border-radius:22px;overflow:hidden;isolation:isolate;background:radial-gradient(ellipse at 50% 35%,#27305e,#0b0e1f 70%);border:1px solid #4a5d97;box-shadow:0 18px 50px #05071599,inset 0 0 0 1px #ffffff10}
.ecx-world canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .6s}
.ecx-world.ready canvas{opacity:1}
.ecx-pods{position:absolute;inset:0;pointer-events:none}
.ecx-pod{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;width:clamp(70px,9vw,118px);will-change:transform}
.ecx-world:not(.ready) .ecx-pods{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:50px 10px;align-content:center}
.ecx-world:not(.ready) .ecx-pod{position:relative;transform:none;width:auto}
.ecx-png{width:100%;height:clamp(72px,9.5vw,128px);display:flex;justify-content:center;align-items:flex-end;filter:drop-shadow(0 4px 4px #000a) drop-shadow(0 0 6px var(--ink));transition:filter .4s,opacity .4s}
.ecx-png .avatar{width:100%;height:100%;background:transparent;border:0;overflow:visible}.ecx-png img{object-fit:contain!important;object-position:center bottom;width:100%;height:100%}.ecx-png .idle-body{inset:0}
.ecx-tag{margin-top:3px;min-width:100%;padding:3px 6px 5px;border-radius:10px;background:linear-gradient(160deg,#141c38f2,#0d1226f2);border:1.5px solid var(--ink);box-shadow:0 4px 12px #0008;text-align:center;line-height:1.1}
.ecx-tag strong{display:block;font-size:clamp(.58rem,1vw,.74rem);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#dfe6ff}
.ecx-num{display:flex;align-items:baseline;justify-content:center;gap:2px;font-weight:900;font-size:clamp(1rem,1.9vw,1.5rem);color:var(--ec);text-shadow:0 0 10px color-mix(in srgb,var(--ec) 55%,transparent);font-variant-numeric:tabular-nums}
.ecx-num small{font-size:.55em;color:#93a3cc}
.ecx-bar{position:relative;height:6px;border-radius:4px;background:#232a48;overflow:hidden;margin-top:2px}.ecx-bar i{position:absolute;inset:0 auto 0 0;background:var(--ec);box-shadow:0 0 8px var(--ec);transition:background .3s}.ecx-bar em{position:absolute;top:0;bottom:0;width:1px;background:#ffffff70}
.ecx-state{display:block;margin-top:2px;font-size:clamp(.5rem,.85vw,.62rem);font-weight:900;letter-spacing:.06em;color:#9eb0dd}
.ecx-pod.risk .ecx-state{color:#ff7d8f;animation:ecxBlink .8s infinite alternate}.ecx-pod.risk .ecx-tag{border-color:#ff5d76}
.ecx-pod.out .ecx-png{opacity:.28;filter:grayscale(1) drop-shadow(0 4px 4px #000a)}.ecx-pod.out .ecx-tag{border-color:#4b536e;opacity:.8}.ecx-pod.out .ecx-state{color:#ff8496}
.ecx-pod.me .ecx-tag{box-shadow:0 0 0 2px #fff6,0 4px 12px #0008}
.ecx-pod.focus{z-index:1100!important}.ecx-pod.focus .ecx-tag{transform:scale(1.12)}
.ecx-pop{position:absolute;bottom:100%;left:50%;transform:translate(-50%,0);font-weight:1000;font-size:clamp(1.3rem,3vw,2.4rem);white-space:nowrap;opacity:0;pointer-events:none;-webkit-text-stroke:1px #0008;text-shadow:0 3px 0 #0006}
.ecx-pop.show{animation:ecxPop 2.2s ease-out forwards}.ecx-pop.gain{color:#7dffb5}.ecx-pop.loss{color:#ff6d82}.ecx-pop.zero{color:#cfd8ff}
@keyframes ecxPop{0%{opacity:0;transform:translate(-50%,20px) scale(.5)}12%{opacity:1;transform:translate(-50%,-6px) scale(1.25)}25%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-28px)}}
@keyframes ecxBlink{to{opacity:.45}}
.ecx-volt{position:absolute;z-index:1200;left:12px;bottom:12px;width:min(430px,calc(100% - 24px));padding:10px 14px 12px;border-radius:18px;background:linear-gradient(150deg,#14294af5,#1f1a46f5);border:2px solid #7ff6e6;box-shadow:0 10px 30px #000a,0 0 22px #5ef4dc40;pointer-events:none}
.ecx-volt-head{display:flex;align-items:center;gap:8px;margin-bottom:3px}
.ecx-volt-face{display:grid;place-items:center;width:30px;height:30px;border-radius:10px;background:#071226;border:1px solid #7ff6e6;font-size:17px}
.ecx-volt-head b{font-size:.72rem;letter-spacing:.18em;color:#8ffcef}.ecx-volt-head small{font-size:.6rem;color:#a4b2d9;letter-spacing:.08em}
.ecx-volt strong{display:block;font-size:clamp(.95rem,1.7vw,1.18rem);color:#ffe9a2;margin:2px 0}
.ecx-volt p{margin:0;font-size:clamp(.8rem,1.45vw,.98rem);line-height:1.38;min-height:2.7em;color:#f1f5ff}
.ecx-volt p .cursor{display:inline-block;width:.5em;height:1em;vertical-align:-2px;background:#7ff6e6;margin-left:2px;animation:ecxBlink .5s infinite alternate}
.ecx-steps{display:flex;gap:5px;margin-top:8px}.ecx-steps i{flex:1;height:5px;border-radius:4px;background:#2a3560;overflow:hidden;position:relative}.ecx-steps i.done{background:#7ff6e6}.ecx-steps i b{position:absolute;inset:0 auto 0 0;background:#7ff6e6}
.ecx-demo:empty{display:none}.ecx-demo{margin-top:8px}
.ecx-demo-table{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.ecx-demo-table span{display:flex;justify-content:space-between;padding:4px 6px;border-radius:7px;background:#0e1834;border:1px solid #33446f;font-size:.72rem;font-weight:800}.ecx-demo-table .g b{color:#7dffb5}.ecx-demo-table .l b{color:#ff7d8f}.ecx-demo-table .z b{color:#cfd8ff}
.ecx-demo-heat{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.ecx-demo-heat span{padding:5px;border-radius:8px;text-align:center;font-size:.68rem;font-weight:800;background:#0e1834;border:1px solid var(--c);color:var(--c)}.ecx-demo-heat span b{display:block;font-size:.95rem}
.ecx-demo-events{display:flex;gap:4px;flex-wrap:wrap;margin-top:5px}.ecx-demo-events span{font-size:.66rem;padding:3px 6px;border-radius:6px;background:#2f2614;border:1px solid #7a6431;color:#ffe3a0;font-weight:700}
.ecx-banner{position:absolute;z-index:1150;left:50%;top:12%;transform:translate(-50%,-50%) scale(.6);opacity:0;text-align:center;pointer-events:none;transition:opacity .35s,transform .45s cubic-bezier(.2,1.6,.4,1);width:92%}
.ecx-banner.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
.ecx-banner small{display:block;font-weight:900;letter-spacing:.28em;font-size:clamp(.6rem,1.2vw,.8rem);color:#ffe9a2;text-shadow:0 2px 6px #000}
.ecx-banner b{display:block;font-size:clamp(1.4rem,3.6vw,2.8rem);line-height:1.05;font-weight:1000;color:#fff;text-shadow:0 3px 0 #0007,0 0 28px var(--bc,#7ff6e6)}
.ecx-banner span{display:inline-block;margin-top:6px;padding:5px 12px;border-radius:10px;background:#0b1128d9;border:1px solid var(--bc,#7ff6e6);font-size:clamp(.7rem,1.4vw,.95rem);font-weight:700}
.ecx-wheel{display:inline-flex;gap:8px;margin-top:8px}.ecx-wheel i{font-style:normal;display:grid;place-items:center;width:clamp(42px,6vw,64px);height:clamp(42px,6vw,64px);border-radius:14px;background:#11183a;border:2px solid #4b5a8d;font-size:clamp(1.3rem,3vw,2rem);transition:transform .15s,border-color .15s,background .15s}.ecx-wheel i.on{transform:scale(1.2);border-color:#ffd56b;background:#4a3714;box-shadow:0 0 20px #ffcf5a88}
.ecx-timer{position:absolute;z-index:1200;right:12px;top:12px;display:flex;align-items:center;gap:8px;padding:6px 10px 6px 6px;border-radius:999px;background:#0b1128d9;border:1px solid #42528a;font-size:.74rem;font-weight:800}
.ecx-timer svg{width:30px;height:30px;transform:rotate(-90deg)}.ecx-timer circle{fill:none;stroke-width:4}.ecx-timer .bg{stroke:#2a3560}.ecx-timer .fg{stroke:#7ff6e6;stroke-linecap:round;transition:stroke-dashoffset .25s linear}
.ecx-timer b{font-size:1rem;color:#fff;font-variant-numeric:tabular-nums}
.ecx-side{display:flex;flex-direction:column;gap:10px;min-width:0}
.ecx-card{border-radius:18px;background:linear-gradient(160deg,#151d3c,#0f1429);border:1px solid #33416d;padding:12px}
.ecx-card h3{margin:0 0 8px;font-size:.74rem;letter-spacing:.16em;color:#9fb3e6;display:flex;justify-content:space-between;align-items:center;gap:6px}
.ecx-card h3 em{font-style:normal;font-size:.66rem;letter-spacing:.04em;color:var(--heat);font-weight:900}
.ecx-table{display:grid;grid-template-columns:repeat(2,1fr);gap:4px}
.ecx-table span{display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border-radius:9px;background:#0c1330;border:1px solid #2b3963;font-size:.78rem;font-weight:800;transition:transform .2s,border-color .2s,background .2s}
.ecx-table span b{font-variant-numeric:tabular-nums}.ecx-table .g b{color:#7dffb5}.ecx-table .l b{color:#ff7d8f}.ecx-table .z b{color:#cfd8ff}
.ecx-table span.now{border-color:#ffe9a2;background:#3a3216;transform:scale(1.05)}
.ecx-note{margin:7px 0 0;font-size:.68rem;color:#93a3cc;line-height:1.35}
.ecx-rank{display:flex;flex-direction:column;gap:5px}
.ecx-row{display:grid;grid-template-columns:18px auto minmax(0,1fr) auto;align-items:center;gap:7px;padding:5px 7px;border-radius:11px;background:#0c1330;border:1px solid #27345c;transition:transform .35s}
.ecx-row>b{font-size:.72rem;color:#9fb0dd;text-align:center}
.ecx-row .avatar{width:30px!important;height:30px!important;border-radius:9px}
.ecx-row div{min-width:0}.ecx-row strong{display:block;font-size:.76rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ecx-row .ecx-bar{height:5px}
.ecx-row>span{font-weight:900;font-size:.95rem;color:var(--ec);font-variant-numeric:tabular-nums;text-align:right;min-width:46px}
.ecx-row>span small{display:block;font-size:.55rem;letter-spacing:.06em;color:#9fb0dd;font-weight:800}
.ecx-row.risk{border-color:#ff5d76;background:#2a1020}.ecx-row.risk>span small{color:#ff7d8f}
.ecx-row.out{opacity:.5}.ecx-row.me{box-shadow:inset 0 0 0 1px #fff5}
.ecx-row.focus{border-color:#ffe9a2;background:#30290f}
.ecx-follow{display:flex;flex-wrap:wrap;gap:5px}.ecx-follow button{margin:0;padding:6px 10px;font-size:.78rem}
.ecx-live{margin:8px 0 0;font-size:.78rem;color:#cfe;min-height:1.2em}
.ecx-world.volt-close .ecx-pods{opacity:0}.ecx-pods{transition:opacity .35s}
.ecx-world.has-banner .ecx-timer{opacity:0}.ecx-timer{transition:opacity .3s}
.ecx-world.flash::after{content:'';position:absolute;inset:0;z-index:100;pointer-events:none;animation:ecxFlash .7s ease-out}
.ecx-world.flash.red::after{background:radial-gradient(circle,#ff2d5566,transparent 70%)}.ecx-world.flash.green::after{background:radial-gradient(circle,#4dffb044,transparent 70%)}
@keyframes ecxFlash{from{opacity:1}to{opacity:0}}
@media(max-width:900px){.ecx-main{grid-template-columns:1fr}.ecx-side{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ecx-side .ecx-follow-card{grid-column:1/-1}}
@media(max-width:620px){
 .ecx-world{height:min(118vw,560px)}
 .ecx-side{grid-template-columns:1fr}
 .ecx-volt{left:6px;right:6px;bottom:6px;width:auto;padding:7px 10px 9px;border-radius:14px}
 .ecx-volt p{font-size:.78rem;min-height:3.9em}.ecx-volt strong{font-size:.9rem}
 .ecx-volt-head small{display:none}
 .ecx-pod{width:clamp(54px,15vw,74px)}.ecx-png{height:clamp(52px,14vw,76px)}
 .ecx-num{font-size:.95rem}.ecx-tag{padding:2px 3px 3px}
 .ecx-demo-table{grid-template-columns:repeat(4,1fr)}.ecx-demo-table span{font-size:.62rem;padding:3px 4px}
 .ecx-timer{top:6px;right:6px;font-size:.64rem}.ecx-timer svg{width:24px;height:24px}
 .ecx-top{margin-bottom:6px}.ecx-chip{font-size:.64rem;padding:4px 8px}
 .ecx-banner{top:13%}
}`;
  const st = document.createElement('style'); st.id = 'ecxStyles'; st.textContent = css; document.head.append(st);
}

// ───────────────────────────── vista ─────────────────────────────
export function energyReactorDispose() {
  const u = S; S = null; if (!u) return;
  u.cancelled = true;
  try { u.ro?.disconnect() } catch { }
  try {
    u.scene?.traverse(o => { o.geometry?.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { m?.map?.dispose?.(); m?.dispose?.() } });
    u.renderer?.dispose(); u.renderer?.forceContextLoss?.();
  } catch { }
}

export function energyReactorView(stage, ctx, force = false) {
  styles();
  const r = ctx.room(), v = r.survival;
  const key = r.code + ':' + r.round + ':' + stage + ':' + (stage === 'spectate' ? r.mini.stage + ':' + ctx.follow() : r.mini?.transitionAt || 0) + ':' + (v.last?.at || 0);
  if (!force && S && S.key === key && S.root?.isConnected) { energyReactorUpdate(ctx); return false }
  energyReactorDispose();
  const ids = v.all, me = ctx.uid(), R = ctx.rules, esc = ctx.esc;
  if (stage === 'spectate' && !v.active.includes(ctx.follow())) ctx.setFollow(v.active[0] || '');
  const ev = v.event && R.EVENTS[v.event], heat = R.heat(r.round);
  const title = stage === 'results' ? 'Il verdetto del reattore' : stage === 'spectate' ? 'Tribuna del reattore' : r.round === 1 ? 'Benvenuti al Reattore Stellare' : ev ? 'Imprevisto: ' + ev[1].toLowerCase() : 'Sfida ' + r.round + ' in arrivo';
  const pods = ids.map(id => '<article class="ecx-pod' + (id === me ? ' me' : '') + '" data-ec-id="' + esc(id) + '" style="--ink:' + ctx.color(id) + '"><i class="ecx-pop"></i><div class="ecx-png">' + ctx.livingAvatar(r.players[id]) + '</div><div class="ecx-tag"><strong>' + esc(r.players[id].name) + '</strong><div class="ecx-num"><b>100</b><small>⚡</small></div><div class="ecx-bar"><i></i><em style="left:33.3%"></em><em style="left:66.6%"></em></div><span class="ecx-state"></span></div></article>').join('');
  const heatBars = [1, 2, 3].map(k => '<span class="' + (k <= heat ? 'on' : '') + '"></span>').join('');
  const chips = '<div class="ecx-chips"><span class="ecx-chip">🎮 Sfida <b>' + r.round + '</b></span><span class="ecx-chip">🔋 In gara <b>' + v.active.length + '/' + ids.length + '</b></span><span class="ecx-chip heat">🔥 Calore <i>' + heatBars + '</i> perdite ×' + R.HEAT[heat].label + '</span>' + (ev ? '<span class="ecx-chip event">' + ev[0] + ' ' + esc(ev[1]) + '</span>' : '') + '</div>';
  const follow = stage === 'spectate' ? '<div class="ecx-card ecx-follow-card"><h3>SEGUI UN CONCORRENTE</h3><div class="ecx-follow">' + v.active.map(id => '<button class="' + (id === ctx.follow() ? 'primary' : 'secondary') + '" data-action="survivalFollow" data-id="' + esc(id) + '">' + esc(r.players[id].name) + '</button>').join('') + '</div><p class="ecx-live" id="ecxLive"></p></div>' : '';
  const html = '<section id="energyArena" class="ecx" data-key="' + esc(key) + '" data-stage="' + stage + '" style="--heat:' + HEAT_INK[heat] + '">'
    + '<header class="ecx-top"><div><span class="eyebrow">⚡ ENERGIA CRITICA · RESTA ACCESO</span><h1>' + esc(title) + '</h1></div>' + chips + '</header>'
    + '<div class="ecx-main"><div class="ecx-world" id="ecxWorld"><canvas id="energyCanvas"></canvas><div class="ecx-pods" id="ecxPods">' + pods + '</div>'
    + '<div class="ecx-banner" id="ecxBanner"></div>'
    + '<div class="ecx-timer"><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15"/><circle class="fg" id="ecxTimerRing" cx="18" cy="18" r="15" stroke-dasharray="94.2" stroke-dashoffset="0"/></svg><span id="ecxTimerText">Si parte tra</span><b id="ecxTimer">0</b></div>'
    + '<section class="ecx-volt" id="voltPanel"><div class="ecx-volt-head"><span class="ecx-volt-face" id="ecxVoltFace">🤖</span><div><b>V.O.L.T.</b><br><small>IL CONDUTTORE DEL REATTORE</small></div></div><strong id="voltTitle"></strong><p id="voltText" aria-live="polite"></p><div class="ecx-demo" id="voltDemo"></div>' + (stage === 'intro' && r.round === 1 ? '<div class="ecx-steps" id="ecxSteps">' + ENERGY_LESSONS.map(() => '<i><b></b></i>').join('') + '</div>' : '') + '</section>'
    + '</div><aside class="ecx-side">' + follow
    + '<div class="ecx-card"><h3>ENERGIA IN PALIO <em id="ecxTableTag"></em></h3><div class="ecx-table" id="ecxTable"></div><p class="ecx-note" id="ecxNote"></p></div>'
    + '<div class="ecx-card"><h3>BATTERIE <em>max ' + R.MAX + ' ⚡</em></h3><div class="ecx-rank" id="ecxRank"></div></div>'
    + '</aside></div></section>';
  ctx.app.innerHTML = html;
  const root = ctx.app.querySelector('#energyArena');
  const u = S = { key, stage, root, ctx, world: root.querySelector('#ecxWorld'), nodes: new Map([...root.querySelectorAll('[data-ec-id]')].map(n => [n.dataset.ecId, n])), cancelled: false, last: 0, seen: new Set(), lineKey: '', lineAt: 0 };
  renderTable(u, r);
  energyReactorUpdate(ctx);
  ctx.loadThree().then(T => { if (u.cancelled || !root.isConnected) return; try { build(u, T) } catch (e) { console.warn('Reattore 3D:', e) } }).catch(e => console.warn('Reattore 3D:', e));
  return true;
}
export function energyReactorActive() { return !!S }

function tableRows(r, ctx) {
  const preview = ctx.rules.preview(r);
  return preview.map((d, i) => '<span data-place="' + (i + 1) + '" class="' + (d > 0 ? 'g' : d < 0 ? 'l' : 'z') + '">' + (i === preview.length - 1 ? 'Ultimo' : (i + 1) + '°') + ' <b>' + signed(d) + '</b></span>').join('');
}
function renderTable(u, r) {
  const ctx = u.ctx, R = ctx.rules, v = r.survival, heat = R.heat(r.round), ev = v.event && R.EVENTS[v.event];
  const t = u.root.querySelector('#ecxTable'); if (!t) return;
  // Nei risultati la tabella mostra quella appena giocata (calore/evento di quella sfida).
  t.innerHTML = tableRows(r, ctx);
  u.root.querySelector('#ecxTableTag').textContent = 'sfida ' + r.round + (heat > 1 ? ' · perdite ×' + R.HEAT[heat].label : '');
  u.root.querySelector('#ecxNote').textContent = (ev ? ev[0] + ' ' + ev[1] + ': ' + ev[2] + ' ' : '') + 'A 0 ⚡ sei fuori. ⚠ = un ultimo posto ti elimina.';
}

function rankHTML(r, ctx, order, shown, focus) {
  const v = r.survival, esc = ctx.esc, me = ctx.uid(), line = ctx.rules.dangerLine(r, true);
  return order.map((id, i) => {
    const n = shown[id], out = n <= 0 && id !== S?.demoId, risk = !out && n <= line, sh = v.shields?.[id];
    const label = id === S?.demoId && n < 100 ? 'ESEMPIO' : out ? 'FUORI' + (v.eliminatedRound?.[id] ? ' · S' + v.eliminatedRound[id] : '') : risk ? '⚠ RISCHIO' : sh ? '🛡 SCUDO' : i === 0 ? '👑 IN TESTA' : 'IN GARA';
    return '<div class="ecx-row' + (out ? ' out' : '') + (risk ? ' risk' : '') + (id === me ? ' me' : '') + (id === focus ? ' focus' : '') + '" style="--ec:' + energyInk(n) + '"><b>' + (i + 1) + '</b>' + ctx.avatar(r.players[id]) + '<div><strong>' + esc(r.players[id].name) + '</strong><div class="ecx-bar"><i style="width:' + (n / ctx.rules.MAX * 100) + '%"></i></div></div><span>' + n + '<small>' + label + '</small></span></div>';
  }).join('');
}

export function energyReactorUpdate(ctx) {
  const u = S; if (!u || !u.root?.isConnected) return;
  const r = ctx.room(); if (!r?.survival) return;
  const v = r.survival, now = ctx.now(), stage = u.stage, R = ctx.rules, last = v.last;
  // Dialogo + macchina da scrivere
  const d = lineFor(r, stage, now, ctx); u.line = d;
  if (u.lineKey !== d.key) {
    u.lineKey = d.key; u.lineAt = performance.now();
    u.root.querySelector('#voltTitle').textContent = d.title;
    u.root.querySelector('#ecxVoltFace').textContent = { happy: '😄', excited: '🤩', shocked: '😱', sad: '😢', wink: '😉', angry: '😠' }[d.mood] || '🤖';
    const demo = u.root.querySelector('#voltDemo'); demo.innerHTML = demoHTML(r, d, ctx);
    ctx.sfx?.('result', 300);
  }
  const chars = Math.floor((performance.now() - u.lineAt) / 1000 * 55), full = d.text.length, shownText = d.text.slice(0, chars);
  u.talking = chars < full;
  const p = u.root.querySelector('#voltText'); const html = ctx.esc(shownText) + (u.talking ? '<span class="cursor"></span>' : '');
  if (p.dataset.h !== html) { p.dataset.h = html; p.innerHTML = html }
  const steps = u.root.querySelector('#ecxSteps');
  if (steps && d.step !== undefined) [...steps.children].forEach((el, i) => { el.className = i < d.step ? 'done' : ''; el.firstChild.style.width = i === d.step ? clamp(d.age / ((ENERGY_LESSONS[i + 1]?.at ?? ENERGY_TUTORIAL_MS) - ENERGY_LESSONS[i].at), 0, 1) * 100 + '%' : i < d.step ? '100%' : '0' });
  // Energia mostrata per ciascuno (eventualmente simulata durante la spiegazione)
  const shown = {};
  for (const id of v.all) shown[id] = energyShown(r, id, now, stage);
  if (d.demo === 'battery') { const f = clamp(d.age / 7000, 0, 1), up = f < .35 ? 100 + 50 * ease(f / .35) : 150 - 50 * ease(clamp((f - .35) / .2, 0, 1)); for (const id of v.all) shown[id] = Math.round(up); const demoId = v.all.at(-1); shown[demoId] = f < .55 ? Math.round(up) : Math.round(100 - 100 * ease(clamp((f - .55) / .25, 0, 1))); u.demoId = demoId } else u.demoId = null;
  u.shown = shown;
  // Risultati: chi viene rivelato adesso
  let focus = d.focus || null, revealRow = null;
  if (stage === 'results' && last) {
    const n = last.changes.length;
    for (const row of last.changes) {
      const at = energyRevealAt(last, row.place, n);
      if (now >= at && !u.seen.has(row.id)) {
        u.seen.add(row.id);
        if (now - at < 1500) { revealRow = row; pop(u, row); ctx.sfx?.(row.energy === 0 ? 'wrong' : row.delta < 0 ? 'wrong' : 'bonus', 150) }
      }
    }
    const tbl = u.root.querySelector('#ecxTable');
    if (tbl) { const k = Math.floor((now - last.at - REVEAL_DELAY) / REVEAL_STEP), cur = k >= 0 && k < n ? n - k : 0; for (const s of tbl.children) s.classList.toggle('now', +s.dataset.place === cur) }
  }
  u.focus = focus;
  // Etichette sulle postazioni
  const line = R.dangerLine(r, true), me = ctx.uid();
  for (const [id, node] of u.nodes) {
    const n = shown[id], out = n <= 0, risk = !out && stage !== 'results' && n <= line && v.active.includes(id);
    node.style.setProperty('--ec', energyInk(n));
    node.querySelector('.ecx-num b').textContent = n;
    node.querySelector('.ecx-bar i').style.width = n / R.MAX * 100 + '%';
    node.classList.toggle('out', out); node.classList.toggle('risk', risk); node.classList.toggle('focus', id === focus);
    const row = stage === 'results' && last?.changes.find(x => x.id === id), revealed = row && now >= energyRevealAt(last, row.place, last.changes.length);
    node.querySelector('.ecx-state').textContent = id === u.demoId && d.demo === 'battery' && n < 100 ? 'ESEMPIO' : out ? (stage === 'results' && row?.energy === 0 ? '💀 SPENTO' : 'FUORI') : revealed ? row.place + '° · ' + signed(row.delta) : risk ? '⚠ A RISCHIO' : v.shields?.[id] ? '🛡 SCUDO' : id === me ? 'TU' : r.players[id].cpu ? 'CPU' : 'IN GARA';
  }
  // Classifica laterale (ordinata per energia mostrata)
  const rank = u.root.querySelector('#ecxRank');
  if (rank) {
    const order = v.all.slice().sort((a, b) => (shown[b] > 0) - (shown[a] > 0) || shown[b] - shown[a] || (v.eliminatedRound?.[b] || 0) - (v.eliminatedRound?.[a] || 0));
    const html = rankHTML(r, ctx, order, shown, focus);
    if (rank.dataset.h !== html) { rank.dataset.h = html; rank.innerHTML = html }
  }
  // Banner centrale
  banner(u, r, d, now);
  // Timer
  const end = stage === 'intro' ? r.mini.transitionEnd : stage === 'results' ? r.nextAt : 0, startAt = stage === 'intro' ? r.mini.transitionAt : last?.at || now;
  const ring = u.root.querySelector('#ecxTimerRing'), tt = u.root.querySelector('#ecxTimer'), tl = u.root.querySelector('#ecxTimerText');
  if (stage === 'spectate') { tl.textContent = 'Minigioco in corso'; tt.textContent = '🎮'; ring.style.strokeDashoffset = 0 }
  else { const left = Math.max(0, end - now); tl.textContent = stage === 'results' ? (v.champion ? 'Cerimonia tra' : 'Prossima sfida tra') : 'Si gioca tra'; tt.textContent = Math.ceil(left / 1000); ring.style.strokeDashoffset = String(94.2 * (1 - clamp(left / Math.max(1, end - startAt), 0, 1))) }
  const live = u.root.querySelector('#ecxLive');
  if (live && ctx.follow() && (!u.liveAt || now - u.liveAt > 1000)) { u.liveAt = now; live.textContent = r.players[ctx.follow()]?.name + ' · ' + ctx.miniName(r.mini.type) + ' · ' + ctx.live(r, ctx.follow()) }
}

function demoHTML(r, d, ctx) {
  const R = ctx.rules;
  if (d.demo === 'table') return '<div class="ecx-demo-table">' + R.table(r.survival.active.length).map((n, i, a) => '<span class="' + (n > 0 ? 'g' : n < 0 ? 'l' : 'z') + '">' + (i === a.length - 1 ? 'Ult.' : (i + 1) + '°') + ' <b>' + signed(n) + '</b></span>').join('') + '</div>';
  if (d.demo === 'heat') return '<div class="ecx-demo-heat">' + [1, 2, 3].map(k => '<span style="--c:' + HEAT_INK[k] + '"><b>×' + R.HEAT[k].label + '</b>' + R.HEAT[k].range + '</span>').join('') + '</div><div class="ecx-demo-events">' + Object.values(R.EVENTS).map(e => '<span>' + e[0] + ' ' + ctx.esc(e[1]) + '</span>').join('') + '</div>';
  return '';
}

function pop(u, row) {
  const node = u.nodes.get(row.id); if (!node) return;
  const el = node.querySelector('.ecx-pop');
  el.className = 'ecx-pop ' + (row.energy === 0 ? 'loss' : row.delta > 0 ? 'gain' : row.delta < 0 ? 'loss' : 'zero');
  el.textContent = signed(row.delta) + ' ⚡';
  void el.offsetWidth; el.classList.add('show');
  const w = u.world; w.classList.remove('flash', 'red', 'green'); void w.offsetWidth;
  if (row.delta !== 0) w.classList.add('flash', row.delta < 0 ? 'red' : 'green');
  if (u.fx) u.fx.burst(row.id, row.energy === 0 ? 'out' : row.delta > 0 ? 'gain' : row.delta < 0 ? 'loss' : 'zero');
}

function banner(u, r, d, now) {
  const b = u.root.querySelector('#ecxBanner'), v = r.survival, R = u.ctx.rules, esc = u.ctx.esc;
  let key = '', html = '', color = '#7ff6e6';
  if (u.stage === 'intro' && v.event && r.round > 1) {
    const age = now - r.mini.transitionAt, keys = Object.keys(R.EVENTS);
    if (age < 3600) {
      // ruota degli imprevisti: rallenta e si ferma sull'evento scelto
      const target = keys.indexOf(v.event), steps = 14 + target + keys.length * 2 - (14 % keys.length), f = clamp(age / 3200, 0, 1), at = Math.floor(steps * (1 - Math.pow(1 - f, 2.4)));
      key = 'spin' + at; html = '<small>RUOTA DEGLI IMPREVISTI</small><div class="ecx-wheel">' + keys.map((k, i) => '<i class="' + (i === at % keys.length ? 'on' : '') + '">' + R.EVENTS[k][0] + '</i>').join('') + '</div>'; color = '#ffd56b';
      if (u.spinAt !== at) { u.spinAt = at; u.ctx.sfx?.('tick', 40) }
    } else if (age < 8200) { const e = R.EVENTS[v.event]; key = 'ev'; html = '<small>IMPREVISTO</small><b>' + e[0] + ' ' + esc(e[1]) + '</b><span>' + esc(e[2]) + '</span>'; color = '#ffd56b' }
  } else if (u.stage === 'intro' && r.round > 1 && R.heat(r.round) > R.heat(r.round - 1) && now - r.mini.transitionAt < 4500) {
    key = 'heat'; html = '<small>ATTENZIONE</small><b>🔥 CALORE ' + R.heat(r.round) + '</b><span>Le perdite ora valgono ×' + R.HEAT[R.heat(r.round)].label + '</span>'; color = HEAT_INK[R.heat(r.round)];
  } else if (u.stage === 'results' && v.last) {
    const last = v.last, age = now - last.at;
    if (age < REVEAL_DELAY - 200) { key = 'mini'; html = '<small>RISULTATI DEL MINIGIOCO</small><b>' + esc(u.ctx.miniName(last.type || r.mini?.type)) + '</b><span>🏆 Vince ' + esc(r.players[last.winner]?.name || '') + '</span>' }
    else if (d.out) { key = 'out' + d.focus; html = '<small>POSTAZIONE SPENTA</small><b>💀 ' + esc(r.players[d.focus].name) + ' è fuori!</b>'; color = '#ff5d76' }
    else if (d.key === 'champ') { key = 'champ'; html = '<small>⚡ CAMPIONE DEL REATTORE ⚡</small><b>👑 ' + esc(r.players[v.champion].name) + '</b><span>L’ultimo rimasto acceso!</span>'; color = '#ffd56b' }
  } else if (u.stage === 'intro' && r.round === 1 && d.step === 0 && d.age < 3800) { key = 'welcome'; html = '<small>STAR PARTY PRESENTA</small><b>⚡ ENERGIA CRITICA</b><span>Resta acceso fino alla fine</span>'; color = '#7ff6e6' }
  if (b.dataset.k !== key) { b.dataset.k = key; if (key) { b.innerHTML = html; b.style.setProperty('--bc', color) } b.classList.toggle('show', !!key); u.world.classList.toggle('has-banner', !!key) }
}

// ───────────────────────────── scena 3D ─────────────────────────────
function canvasTex(T, w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat) }
  return t;
}

function layoutFor(n, aspect) {
  // Orizzontale: anfiteatro ad arco dietro al nucleo. Verticale: anello completo visto dall'alto.
  if (aspect >= 1.05) {
    const spread = Math.min(Math.PI * .74, Math.PI * .16 * (n - 1)), R = 12;
    return { mode: 'arc', pts: Array.from({ length: n }, (_, i) => { const a = n === 1 ? 0 : -spread / 2 + spread * i / (n - 1); return [Math.sin(a) * R, -Math.cos(a) * R + 1.2] }) };
  }
  const R = n <= 4 ? 7.6 : 8.6;
  return { mode: 'ring', pts: Array.from({ length: n }, (_, i) => { const a = Math.PI + Math.PI / n + 2 * Math.PI * i / n; return [Math.sin(a) * R, -Math.cos(a) * R] }) };
}

function build(u, T) {
  const ctx = u.ctx, r = ctx.room(), v = r.survival, cv = u.root.querySelector('#energyCanvas');
  const renderer = u.renderer = new T.WebGLRenderer({ canvas: cv, antialias: !MOBILE, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(MOBILE ? 1.5 : 1.75, devicePixelRatio || 1)); renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = u.scene = new T.Scene(); scene.background = new T.Color('#020309'); scene.fog = new T.FogExp2('#05071a', .012);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .5;
  const camera = u.camera = new T.PerspectiveCamera(40, 1.6, .1, 400);
  u.T = T;
  scene.add(new T.HemisphereLight('#9fc8ff', '#2a1d40', 1.3));
  const key = new T.DirectionalLight('#dff2ff', 2.2); key.position.set(-10, 22, 14); scene.add(key);
  const rim = new T.DirectionalLight('#b48cff', 1.4); rim.position.set(12, 8, -16); scene.add(rim);
  u.coreLight = new T.PointLight('#62f6ff', 60, 26, 1.6); u.coreLight.position.set(0, 3.4, 0); scene.add(u.coreLight);
  const std = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: o.r ?? .45, metalness: o.m ?? .55, emissive: o.e ? (o.ec || c) : '#000', emissiveIntensity: o.e || 0, map: o.map || null, emissiveMap: o.emap || null });
  const add = (geo, mat, x = 0, y = 0, z = 0, p = scene) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); p.add(o); return o };
  const dark = std('#1a2036', { r: .55, m: .6 }), steel = std('#59657f', { r: .32, m: .85 }), trim = std('#2d3756', { r: .4, m: .7 });

  // ── Spazio esterno: stelle, nebulosa, pianeta
  const starN = MOBILE ? 700 : 1400, sp = new Float32Array(starN * 3), sc = new Float32Array(starN * 3), rnd = mulberry(4242);
  for (let i = 0; i < starN; i++) { const th = rnd() * Math.PI * 2, ph = Math.acos(rnd() * 1.4 - .4), R = 150 + rnd() * 60; sp[i * 3] = Math.sin(ph) * Math.cos(th) * R; sp[i * 3 + 1] = Math.cos(ph) * R * .8 + 10; sp[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * R; const c = .6 + rnd() * .4; sc[i * 3] = c; sc[i * 3 + 1] = c; sc[i * 3 + 2] = .85 + rnd() * .15 }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('color', new T.BufferAttribute(sc, 3));
  const stars = new T.Points(sg, new T.PointsMaterial({ size: 1.1, sizeAttenuation: true, vertexColors: true, fog: false, transparent: true, depthWrite: false })); stars.userData.spFxSkip = true; scene.add(stars); u.stars = stars;
  const nebTex = canvasTex(T, 512, 256, (g, w, h) => { for (let i = 0; i < 26; i++) { const x = w * (.1 + .8 * rnd()), y = h * (.2 + .6 * rnd()), R = 40 + rnd() * 90, gr = g.createRadialGradient(x, y, 0, x, y, R), c = ['#6b3bff', '#ff3fa8', '#25d6ff', '#7d2bd1'][i % 4]; gr.addColorStop(0, c + '55'); gr.addColorStop(1, c + '00'); g.fillStyle = gr; g.fillRect(0, 0, w, h) } });
  const neb = add(new T.PlaneGeometry(260, 130), new T.MeshBasicMaterial({ map: nebTex, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }), 0, 45, -150); neb.userData.spFxSkip = true;
  const planetTex = canvasTex(T, 512, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); ['#3a1f6e', '#7b4bd6', '#e07ad8', '#ffb37a', '#7b4bd6', '#2b1a55'].forEach((c, i, a) => gr.addColorStop(i / (a.length - 1), c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalAlpha = .25; for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#fff' : '#2a1350'; g.fillRect(0, rnd() * h, w, 1 + rnd() * 5) } });
  const planet = add(new T.SphereGeometry(26, 48, 32), new T.MeshStandardMaterial({ map: planetTex, roughness: .9, metalness: 0, emissive: '#2a1350', emissiveIntensity: .3, fog: false }), -70, 34, -120); u.planet = planet;
  const pRing = add(new T.RingGeometry(32, 46, 64), new T.MeshBasicMaterial({ color: '#ffd9a8', transparent: true, opacity: .35, side: T.DoubleSide, fog: false, depthWrite: false }), -70, 34, -120); pRing.rotation.set(1.25, .2, .3); pRing.userData.spFxSkip = true;

  // ── Pavimento della sala: piastrelle esagonali con giunture luminose
  const hexTex = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#151a2e'; g.fillRect(0, 0, w, h); const s = 32, hx = s * Math.sqrt(3);
    for (let row = -1; row < h / (s * 1.5) + 1; row++) for (let col = -1; col < w / hx + 1; col++) {
      const cx = col * hx + (row % 2 ? hx / 2 : 0), cy = row * s * 1.5; g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g.lineTo(cx + Math.cos(a) * (s - 2), cy + Math.sin(a) * (s - 2)) } g.closePath();
      const l = 18 + ((row * 7 + col * 13) % 5) * 3; g.fillStyle = `rgb(${l},${l + 4},${l + 18})`; g.fill(); g.strokeStyle = '#3df3ff30'; g.lineWidth = 2; g.stroke();
    }
  }, 6);
  const hexGlow = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const s = 32, hx = s * Math.sqrt(3); g.strokeStyle = '#2bdfff'; g.lineWidth = 2.2;
    for (let row = -1; row < h / (s * 1.5) + 1; row++) for (let col = -1; col < w / hx + 1; col++) { const cx = col * hx + (row % 2 ? hx / 2 : 0), cy = row * s * 1.5; g.globalAlpha = ((row * 5 + col * 3) % 7 === 0) ? .9 : .22; g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g.lineTo(cx + Math.cos(a) * (s - 2), cy + Math.sin(a) * (s - 2)) } g.closePath(); g.stroke() }
  }, 6);
  hexGlow.colorSpace = T.SRGBColorSpace;
  const floorMat = new T.MeshStandardMaterial({ color: '#ffffff', map: hexTex, roughness: .35, metalness: .6, emissive: '#5ff4ff', emissiveMap: hexGlow, emissiveIntensity: .55 });
  u.floorMat = floorMat;
  const floor = add(new T.CircleGeometry(30, 72), floorMat, 0, 0, 0); floor.rotation.x = -Math.PI / 2;
  add(new T.CylinderGeometry(30.4, 31, 1.2, 72, 1, true), trim, 0, -.6, 0);
  // Anello luminoso esterno e anelli concentrici
  const glowRing = (R, w, c, y = .02) => { const o = add(new T.RingGeometry(R - w, R, 96), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, side: T.DoubleSide }), 0, y, 0); o.rotation.x = -Math.PI / 2; return o };
  u.floorRings = [glowRing(29.6, .25, '#5ff4ff'), glowRing(15, .12, '#8f6bff'), glowRing(5.2, .16, '#5ff4ff')];

  // ── Pareti: colonne con pannelli luminosi e grandi vetrate sullo spazio
  const pillarGeo = new T.BoxGeometry(1.6, 16, 1.6), stripGeo = new T.BoxGeometry(.22, 13, .1);
  const stripMat = std('#5ff4ff', { e: 2.2 }), stripMat2 = std('#a07bff', { e: 2 });
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2, x = Math.sin(a) * 31.5, z = Math.cos(a) * 31.5;
    const p = add(pillarGeo, steel, x, 8, z); p.rotation.y = a;
    const s = add(stripGeo, i % 2 ? stripMat2 : stripMat, x - Math.sin(a) * .85, 8, z - Math.cos(a) * .85); s.rotation.y = a;
  }
  const topRing = add(new T.TorusGeometry(31.5, .9, 10, 96), steel, 0, 16, 0); topRing.rotation.x = Math.PI / 2;
  const topGlow = add(new T.TorusGeometry(30.6, .12, 6, 96), stripMat, 0, 15.2, 0); topGlow.rotation.x = Math.PI / 2;
  const lowWall = add(new T.CylinderGeometry(31.2, 31.2, 2.2, 96, 1, true), dark, 0, 1.1, 0); lowWall.material.side = T.DoubleSide;
  const lowGlow = add(new T.TorusGeometry(30.9, .08, 6, 96), stripMat2, 0, 2.25, 0); lowGlow.rotation.x = Math.PI / 2;

  // ── Nucleo del reattore
  const core = new T.Group(); scene.add(core); u.core = core;
  add(new T.CylinderGeometry(4.6, 5.1, .7, 8), dark, 0, .35, 0, core);
  add(new T.CylinderGeometry(3.9, 4.3, .5, 8), steel, 0, .95, 0, core);
  const baseGlow = add(new T.TorusGeometry(4.15, .1, 8, 64), std('#5ff4ff', { e: 2.5 }), 0, .72, 0, core); baseGlow.rotation.x = Math.PI / 2; u.baseGlow = baseGlow;
  add(new T.CylinderGeometry(2.2, 2.9, .9, 16), trim, 0, 1.6, 0, core);
  const coreMat = new T.MeshStandardMaterial({ color: '#bffcff', emissive: '#5ff4ff', emissiveIntensity: 2.6, roughness: .2, metalness: 0 });
  const orb = add(new T.IcosahedronGeometry(1.45, 4), coreMat, 0, 4.1, 0, core); u.orb = orb;
  const shellMat = new T.ShaderMaterial({
    uniforms: { uColor: { value: new T.Color('#5ff4ff') }, uTime: { value: 0 }, uPower: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vP=position;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 uColor;uniform float uTime;uniform float uPower;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){float f=pow(1.-abs(dot(vN,vV)),2.2);float w=.5+.5*sin(vP.y*6.+uTime*3.)*sin(vP.x*5.-uTime*2.);gl_FragColor=vec4(uColor*(f*1.6+w*.18)*uPower,1.);}'
  });
  const shell = add(new T.SphereGeometry(2.05, 40, 28), shellMat, 0, 4.1, 0, core); shell.userData.spFxSkip = true; u.shellMat = shellMat;
  // Gabbia di contenimento
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * 2.75, z = Math.sin(a) * 2.75; add(new T.CylinderGeometry(.13, .18, 5.6, 10), steel, x, 4.2, z, core); add(new T.SphereGeometry(.28, 16, 12), std('#5ff4ff', { e: 2 }), x, 7.1, z, core) }
  add(new T.TorusGeometry(2.75, .16, 8, 48), steel, 0, 7.0, 0, core).rotation.x = Math.PI / 2;
  add(new T.CylinderGeometry(1.6, 2.2, .5, 16), trim, 0, 7.4, 0, core);
  const ringMat = std('#5ff4ff', { e: 2.2 }), ringMat2 = std('#a07bff', { e: 1.8 });
  u.rings = [2.3, 2.55, 1.95].map((R, i) => add(new T.TorusGeometry(R, .06, 8, 64), i === 1 ? ringMat2 : ringMat, 0, 4.1, 0, core));
  u.ringMats = [ringMat, ringMat2, baseGlow.material];
  // Colonna di energia verso il soffitto
  const columnMat = new T.MeshBasicMaterial({ color: '#5ff4ff', transparent: true, opacity: .18, blending: T.AdditiveBlending, depthWrite: false });
  const column = add(new T.CylinderGeometry(.5, .9, 40, 24, 1, true), columnMat, 0, 27, 0, core); column.userData.spFxSkip = true; u.columnMat = columnMat;
  // Archi elettrici tra nucleo e gabbia
  u.arcs = [];
  for (let i = 0; i < 6; i++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(10 * 3), 3)); const l = new T.Line(g, new T.LineBasicMaterial({ color: '#d8ffff', transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false })); l.userData.spFxSkip = true; core.add(l); u.arcs.push({ l, a: i * Math.PI / 3 }) }

  // ── Postazioni
  u.pods = v.all.map((id, i) => buildStation(u, T, id, i, std, add));
  // Particelle per le esplosioni di energia
  const PN = 240, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3);
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('color', new T.BufferAttribute(pc, 3));
  const sparkTex = canvasTex(T, 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, '#ffffffaa'); gr.addColorStop(1, '#fff0'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64) });
  const sparks = new T.Points(pg, new T.PointsMaterial({ size: .5, map: sparkTex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  sparks.userData.spFxSkip = true; sparks.frustumCulled = false; scene.add(sparks);
  u.sparks = { pts: sparks, n: PN, life: new Float32Array(PN), vel: new Float32Array(PN * 3), next: 0 };
  u.fx = { burst: (id, kind) => burst(u, id, kind) };
  // ── V.O.L.T.
  u.host = buildVolt(T, scene); u.host.root.scale.setScalar(1.55);

  // Layout iniziale e ridimensionamento
  const resize = () => { const w = u.world.clientWidth, h = u.world.clientHeight; if (!w || !h) return; u.w = w; u.h = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); applyLayout(u, T, w / h) };
  u.ro = new ResizeObserver(resize); u.ro.observe(u.world); resize();
  u.world.classList.add('ready');
  energyReactorFrame(performance.now(), true);
}

function buildStation(u, T, id, i, std, add) {
  const ink = u.ctx.color(id), g = new T.Group(); u.scene.add(g);
  const own = std(ink, { e: .5, r: .35, m: .4 }), ownGlow = std(ink, { e: 2.2, r: .3, m: .2 });
  add(new T.CylinderGeometry(2.0, 2.3, .55, 6), std('#1b2238', { r: .5, m: .6 }), 0, .28, 0, g);
  add(new T.CylinderGeometry(1.75, 1.95, .22, 6), own, 0, .66, 0, g);
  const rim = add(new T.TorusGeometry(1.62, .07, 6, 6), ownGlow, 0, .79, 0, g); rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 6;
  const padRing = add(new T.RingGeometry(.75, .95, 32), new T.MeshBasicMaterial({ color: ink, transparent: true, opacity: .7, side: T.DoubleSide }), 0, .8, .2, g); padRing.rotation.x = -Math.PI / 2;
  // Batteria a colonna (alle spalle del personaggio, un po' a destra)
  const bat = new T.Group(); bat.position.set(1.15, .8, -.85); g.add(bat);
  const H = 3.4;
  add(new T.CylinderGeometry(.62, .7, .3, 20), std('#2c3550', { m: .8, r: .3 }), 0, .15, 0, bat);
  add(new T.CylinderGeometry(.62, .55, .3, 20), std('#2c3550', { m: .8, r: .3 }), 0, H + .45, 0, bat);
  add(new T.CylinderGeometry(.25, .3, .25, 16), ownGlow, 0, H + .72, 0, bat);
  const glass = add(new T.CylinderGeometry(.55, .55, H, 28, 1, true), new T.MeshPhysicalMaterial({ color: '#cfefff', roughness: .05, metalness: 0, transparent: true, opacity: .22, side: T.DoubleSide, depthWrite: false }), 0, .3 + H / 2, 0, bat);
  glass.userData.spFxSkip = true;
  const fillMat = new T.MeshStandardMaterial({ color: '#61f9cd', emissive: '#61f9cd', emissiveIntensity: 1.6, roughness: .2, metalness: 0, transparent: true, opacity: .92 });
  const fill = add(new T.CylinderGeometry(.46, .46, 1, 24), fillMat, 0, .3, 0, bat);
  const meniscus = add(new T.CircleGeometry(.46, 24), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false }), 0, .3, 0, bat); meniscus.rotation.x = -Math.PI / 2; meniscus.userData.spFxSkip = true;
  for (const k of [1 / 3, 2 / 3]) add(new T.TorusGeometry(.565, .025, 6, 28), std('#c9d6ea', { m: .9, r: .2 }), 0, .3 + H * k, 0, bat).rotation.x = Math.PI / 2;
  for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3; add(new T.CylinderGeometry(.05, .05, H, 6), std('#8a99b4', { m: .9, r: .25 }), Math.cos(a) * .66, .3 + H / 2, Math.sin(a) * .66, bat) }
  // Spia di stato
  const lamp = add(new T.SphereGeometry(.16, 14, 10), std('#61f9cd', { e: 2 }), -1.45, 1.05, -.6, g);
  // Fumo quando la postazione è spenta
  return { id, g, ink, own, ownGlow, rim, padRing, bat, fill, fillMat, meniscus, lamp, H, x: 0, z: 0, conduit: null, level: -1 };
}

const FLOW_VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FLOW_FS = 'uniform vec3 uColor;uniform float uTime;uniform float uSpeed;uniform float uBoost;uniform float uDim;varying vec2 vUv;void main(){float d=fract(vUv.x*7.-uTime*uSpeed);float dash=smoothstep(0.,.12,d)*smoothstep(.55,.25,d);vec3 c=uColor*(.25+dash*(.8+uBoost*3.))*uDim;gl_FragColor=vec4(c,1.);}';

function applyLayout(u, T, aspect) {
  const mode = aspect >= 1.05 ? 'arc' : 'ring';
  if (u.layoutMode === mode) return; u.layoutMode = mode;
  const L = layoutFor(u.pods.length, aspect);
  for (const [i, p] of u.pods.entries()) {
    const [x, z] = L.pts[i]; p.x = x; p.z = z; p.g.position.set(x, 0, z);
    // la postazione guarda verso la telecamera / verso l'esterno dell'anello
    p.g.rotation.y = mode === 'arc' ? Math.atan2(-x * .35, 14) : Math.atan2(x, z) + (z < 0 ? Math.PI : 0) * 0;
    if (mode === 'ring') p.g.rotation.y = 0;
    if (p.conduit) { u.scene.remove(p.conduit); p.conduit.geometry.dispose() }
    const len = Math.hypot(x, z), dx = x / len, dz = z / len, a = [x - dx * 2.1, .06, z - dz * 2.1], b = [dx * 4.9, .06, dz * 4.9];
    const mid = [(a[0] + b[0]) / 2 + dz * .8, .06, (a[2] + b[2]) / 2 - dx * .8];
    const curve = new T.CatmullRomCurve3([new T.Vector3(...a), new T.Vector3(...mid), new T.Vector3(...b)]);
    if (!p.flowMat) p.flowMat = new T.ShaderMaterial({ uniforms: { uColor: { value: new T.Color(p.ink) }, uTime: { value: 0 }, uSpeed: { value: .3 }, uBoost: { value: 0 }, uDim: { value: 1 } }, vertexShader: FLOW_VS, fragmentShader: FLOW_FS });
    p.conduit = new T.Mesh(new T.TubeGeometry(curve, 40, .16, 8, false), p.flowMat); p.conduit.userData.spFxSkip = true; u.scene.add(p.conduit);
  }
  // Conduttore: davanti al nucleo, sul lato sinistro
  if (mode === 'arc') { u.host.root.position.set(5.2, 0, 6.4); u.host.root.rotation.y = -.3; u.host.root.scale.setScalar(1.55) }
  else { u.host.root.position.set(0, 0, 4.2); u.host.root.rotation.y = 0; u.host.root.scale.setScalar(1.25) }
  u.camBase = null;
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

function burst(u, id, kind) {
  const p = u.pods?.find(q => q.id === id); if (!p) return;
  const s = u.sparks, pos = s.pts.geometry.attributes.position, col = s.pts.geometry.attributes.color;
  const c = new u.T.Color(kind === 'gain' ? '#7dffb5' : kind === 'zero' ? '#cfd8ff' : kind === 'out' ? '#ff9a3c' : '#ff4f6a');
  const wp = new u.T.Vector3(); p.bat.getWorldPosition(wp);
  const count = kind === 'out' ? 90 : 55;
  for (let k = 0; k < count; k++) {
    const i = s.next = (s.next + 1) % s.n, a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4;
    pos.setXYZ(i, wp.x + (Math.random() - .5) * .6, wp.y + Math.random() * p.H, wp.z + (Math.random() - .5) * .6);
    s.vel[i * 3] = Math.cos(a) * sp; s.vel[i * 3 + 1] = (kind === 'gain' ? 3 : kind === 'out' ? 5 : 1) + Math.random() * 4; s.vel[i * 3 + 2] = Math.sin(a) * sp;
    s.life[i] = 1; col.setXYZ(i, c.r, c.g, c.b);
  }
  pos.needsUpdate = true; col.needsUpdate = true;
  p.kick = performance.now(); p.kickKind = kind;
}

export function energyReactorFrame(ts, forceDraw = false) {
  const u = S; if (!u?.renderer || !u.root?.isConnected) return;
  if (!forceDraw && ts - u.last < (MOBILE ? 33 : 16)) return;
  const dt = Math.min(.1, (ts - (u.last || ts)) / 1000); u.last = ts;
  const T = u.T, ctx = u.ctx, r = ctx.room(); if (!r?.survival) return;
  const v = r.survival, now = ctx.now(), stage = u.stage, R = ctx.rules, w = u.w, h = u.h; if (!w || !h) return;
  const heat = R.heat(r.round), ev = v.event, line = u.line || {};
  // ── Colori del nucleo: calore, eventi
  const heatCol = new T.Color(HEAT_INK[heat]); let power = 1;
  if (stage === 'intro' && ev === 'blackout') power = .25 + .2 * Math.abs(Math.sin(ts * .013)) * (Math.random() > .8 ? 1 : .3);
  if (stage === 'intro' && ev === 'overload') power = 1.5 + .5 * Math.sin(ts * .02);
  if (ev === 'recharge' && stage === 'intro') heatCol.set('#7dffb5');
  if (ev === 'jackpot' && stage === 'intro') heatCol.set('#ffd56b');
  u.shellMat.uniforms.uColor.value.lerp(heatCol, .08); u.shellMat.uniforms.uTime.value = ts * .001; u.shellMat.uniforms.uPower.value = power;
  u.orb.material.emissive.lerp(heatCol, .08); u.orb.material.emissiveIntensity = 2.2 * power + .4 * Math.sin(ts * .004 * heat);
  u.coreLight.color.copy(u.orb.material.emissive); u.coreLight.intensity = 55 * power;
  for (const m of u.ringMats) m.emissive.lerp(heatCol, .08);
  u.columnMat.color.copy(u.orb.material.emissive); u.columnMat.opacity = .14 + .06 * Math.sin(ts * .005);
  u.orb.rotation.y = ts * .0006; u.orb.scale.setScalar(1 + .04 * Math.sin(ts * .003 * heat));
  u.rings.forEach((o, i) => o.rotation.set(Math.PI / 2 + Math.sin(ts * .0005 + i * 2) * .9, ts * .0004 * (i + 1) * (heat * .6 + .4), i * .7 + ts * .0003));
  u.floorMat.emissiveIntensity = (.45 + .15 * Math.sin(ts * .002)) * Math.min(1.2, power);
  u.stars.rotation.y = ts * .000006; u.planet.rotation.y = ts * .00004;
  // archi elettrici
  for (const a of u.arcs) {
    const on = Math.random() < (.25 + heat * .12) * (power > .5 ? 1 : .2), pos = a.l.geometry.attributes.position; a.l.visible = on;
    if (on) { const ex = Math.cos(a.a) * 2.75, ez = Math.sin(a.a) * 2.75; for (let k = 0; k < 10; k++) { const f = k / 9, j = Math.sin(f * Math.PI) * .45; pos.setXYZ(k, ex * f * .85 + (Math.random() - .5) * j, 4.1 + (7.1 - 4.1) * f * f + (Math.random() - .5) * j, ez * f * .85 + (Math.random() - .5) * j) } pos.needsUpdate = true }
  }
  // ── Postazioni
  const shown = u.shown || {}, last = v.last;
  for (const p of u.pods) {
    const n = shown[p.id] ?? v.energy[p.id], out = n <= 0, risk = !out && n <= R.dangerLine(r, true) && v.active.includes(p.id), flash = .5 + .5 * Math.sin(ts * .012);
    const level = Math.max(.001, n / R.MAX), c = energyInk(n);
    p.fill.scale.y = level * p.H; p.fill.position.y = .3 + level * p.H / 2; p.meniscus.position.y = .3 + level * p.H + .01; p.meniscus.visible = !out;
    p.fillMat.color.set(c); p.fillMat.emissive.set(c); p.fillMat.emissiveIntensity = out ? 0 : risk ? .8 + flash * 1.8 : 1.5 + .2 * Math.sin(ts * .004 + p.x);
    p.ownGlow.emissiveIntensity = out ? .05 : risk ? .6 + flash * 1.4 : 2.0; p.own.emissiveIntensity = out ? .02 : .45;
    p.lamp.material.emissive.set(out ? '#000' : risk ? '#ff4f6a' : '#61f9cd'); p.lamp.material.emissiveIntensity = out ? 0 : risk ? flash * 3 : 2;
    p.padRing.material.opacity = out ? .1 : .5 + .3 * Math.sin(ts * .003 + p.z);
    // spinta visiva quando arriva il verdetto
    const k = p.kick ? (performance.now() - p.kick) / 700 : 1;
    p.bat.scale.setScalar(k < 1 ? 1 + .12 * Math.sin(k * Math.PI) : 1);
    p.g.position.y = out ? Math.max(-.25, p.g.position.y - dt * .4) : 0;
    // flusso nei condotti: entra (guadagno) o esce (perdita) durante il verdetto
    let speed = .25, boost = 0, col = p.ink;
    const row = stage === 'results' && last?.changes.find(x => x.id === p.id);
    if (row) { const at = energyRevealAt(last, row.place, last.changes.length); if (now >= at && now < at + 1400) { speed = row.delta > 0 ? -2.4 : row.delta < 0 ? 2.4 : .25; boost = row.delta ? 1 : 0; col = row.delta > 0 ? '#7dffb5' : row.delta < 0 ? '#ff4f6a' : p.ink } }
    if (stage === 'intro' && ev === 'recharge') { const age = now - r.mini.transitionAt; if (age > 4000 && age < 5600) { speed = -2.4; boost = 1; col = '#7dffb5' } }
    if (p.flowMat) { p.flowMat.uniforms.uTime.value = ts * .001; p.flowMat.uniforms.uSpeed.value += (speed - p.flowMat.uniforms.uSpeed.value) * .2; p.flowMat.uniforms.uBoost.value += (boost - p.flowMat.uniforms.uBoost.value) * .2; p.flowMat.uniforms.uColor.value.lerp(new T.Color(col), .2); p.flowMat.uniforms.uDim.value = out ? .15 : 1 }
  }
  // scintille
  const s = u.sparks, pos = s.pts.geometry.attributes.position, col = s.pts.geometry.attributes.color; let any = false;
  for (let i = 0; i < s.n; i++) { if (s.life[i] <= 0) continue; any = true; s.life[i] -= dt * .9; s.vel[i * 3 + 1] -= dt * 6; pos.setXYZ(i, pos.getX(i) + s.vel[i * 3] * dt, Math.max(.05, pos.getY(i) + s.vel[i * 3 + 1] * dt), pos.getZ(i) + s.vel[i * 3 + 2] * dt); if (s.life[i] <= 0) pos.setXYZ(i, 0, -50, 0) }
  if (any) pos.needsUpdate = true;
  // ── Conduttore
  animateVolt(u.host, ts, { mood: line.mood, talking: u.talking, gesture: line.gesture });
  if (line.focus && u.pods) { const fp = u.pods.find(p => p.id === line.focus); if (fp) { const want = Math.atan2(fp.x - u.host.root.position.x, fp.z - u.host.root.position.z); u.host.body.rotation.y += (want - u.host.root.rotation.y - u.host.body.rotation.y) * .08 } }
  else u.host.body.rotation.y *= .92;
  // ── Telecamera
  const arc = u.layoutMode === 'arc', aspect = w / h;
  const ringDist = Math.max(27, 12.2 / (.364 * Math.min(aspect, 1.4)));
  let tx = 0, ty = 1.4, tz = arc ? -2.2 : 3.2, dist = arc ? 21 + 12 / Math.min(1.8, aspect) : ringDist, elev = arc ? .6 : 1.0, yaw = Math.sin(ts * .00012) * .12;
  if (stage === 'intro' && r.round === 1) { const age = now - r.mini.transitionAt; yaw += Math.max(0, 1 - age / 6000) * .9 }
  if (stage === 'spectate') yaw = ts * .00008;
  const fp = line.focus && u.pods?.find(p => p.id === line.focus);
  if (line.close) { const hp = u.host.root.position, ry = u.host.root.rotation.y, side = arc ? -2.0 : 0; tx = hp.x + Math.cos(ry) * side; ty = arc ? 3.3 : 2.4; tz = hp.z - Math.sin(ry) * side; dist = arc ? 9.5 : 12 / Math.min(1, aspect); elev = arc ? .14 : .2; yaw = ry + Math.sin(ts * .0003) * .05 }
  else if (fp && stage === 'results') { tx = fp.x * .8; ty = 2.2; tz = fp.z * .8 + (arc ? 0 : 0); dist = arc ? 21 : ringDist * .8; elev = arc ? .5 : .95; if (!arc) { tx = fp.x * .45; tz = fp.z * .45 + 3 } yaw = arc ? Math.atan2(fp.x, 22) * .5 : Math.atan2(fp.x, fp.z) * (fp.z > 0 ? 1 : 0) }
  const goal = { tx, ty, tz, dist, elev, yaw };
  if (!u.cam) u.cam = { ...goal };
  const kf = 1 - Math.pow(.04, dt); for (const k in goal) u.cam[k] += (goal[k] - u.cam[k]) * kf;
  const c = u.cam, cx = c.tx + Math.sin(c.yaw) * Math.cos(c.elev) * c.dist, cy = c.ty + Math.sin(c.elev) * c.dist, cz = c.tz + Math.cos(c.yaw) * Math.cos(c.elev) * c.dist;
  u.world.classList.toggle('volt-close', !!line.close && c.dist < (arc ? 16 : 17));
  u.camera.position.set(cx, cy, cz); u.camera.lookAt(c.tx, c.ty, c.tz); u.camera.updateMatrixWorld();
  // ── Etichette DOM proiettate
  const tmp = new T.Vector3();
  for (const p of u.pods) {
    const node = u.nodes.get(p.id); if (!node) continue;
    tmp.set(0, .85, .25); p.g.localToWorld(tmp); const q = tmp.clone().project(u.camera);
    const x = (q.x + 1) * w / 2, y = (1 - q.y) * h / 2, dz = tmp.distanceTo(u.camera.position), sc = clamp((arc ? 26 : 34) / dz, .55, 1.5);
    node.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%) scale(' + sc.toFixed(3) + ')';
    node.style.transformOrigin = '50% 100%';
    node.style.zIndex = String(Math.round(1000 - dz * 10));
    node.style.visibility = q.z > 1 ? 'hidden' : '';
  }
  u.renderer.render(u.scene, u.camera);
}
