// Star Party · Negozio dei costumi.
// Si comprano con le monete guadagnate giocando (vedi shop-items.js) e si vedono sugli omini 3D
// dei minigiochi: cappelli, scie e aure. Le cornici vanno attorno al ritratto del profilo.
// Stato in localStorage 'sp-shop' {owned, eq, at}; il salvataggio cloud lo unisce all'account Google (social.js).
import { SHOP_SLOTS, SHOP_ITEMS, SHOP_BY_ID, RARITY, COIN_RULES, HAIR_COLORS, coinsEarned, coinsSpent, cleanShop, publicOutfit } from './shop-items.js?v=5';
import { wearOutfit, removeOutfit } from './outfit-3d.js?v=6';

const KEY = 'sp-shop';
let D = null, state = { slot: 'hair', sel: null }, view = null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.max(0, Math.floor(n)).toLocaleString('it-IT');

export function shopSetup(deps) { D = deps }
export function shopRead() { try { return cleanShop(JSON.parse(localStorage.getItem(KEY) || 'null')) } catch { return cleanShop(null) } }
export function shopWrite(s, touch = true) {
  s = cleanShop(s); if (touch) s.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { }
  return s;
}
// Costume che va nei dati del giocatore nella stanza (lo vedono tutti, anche online).
export function shopOutfit() { return publicOutfit(shopRead()) }
export function shopCoins(totals = D?.careerRead().totals) { return Math.max(0, coinsEarned(totals) - coinsSpent(shopRead())) }
export function shopFrame(outfit) { let id = outfit?.frame; return id && SHOP_BY_ID[id]?.slot === 'frame' ? ' spf spf-' + id.slice(6) : '' }

function changed() { D.changed?.() }

// ---------------------------------------------------------------------------------------------
// Interfaccia
// ---------------------------------------------------------------------------------------------
function itemsOf(slot) { return SHOP_ITEMS.filter(x => x.slot === slot) }
function selected() { let it = SHOP_BY_ID[state.sel]; return it && it.slot === state.slot ? it : null }
function previewOutfit() {
  let s = shopRead(), o = { ...s.eq, hc: s.hc }, it = selected();
  if (it) o[it.slot] = it.id;
  return o;
}
function favChar() { return D.favChar?.() ?? 0 }

function cardHTML(it, s, coins) {
  let own = !!s.owned[it.id], on = s.eq[it.slot] === it.id, rar = RARITY[it.rar];
  let foot = on ? '<b class="shop-st on">✔ Indossato</b>' : own ? '<b class="shop-st own">Posseduto</b>' : `<b class="shop-st price${coins < it.price ? ' poor' : ''}">🪙 ${fmt(it.price)}</b>`;
  return `<button type="button" class="shop-card shop-r${it.rar}${state.sel === it.id ? ' sel' : ''}${on ? ' on' : ''}" data-action="shopPick" data-item="${it.id}" style="--rar:${rar.color}"><span class="shop-ico">${it.icon}</span><strong>${esc(it.name)}</strong><small>${rar.name}${it.tag ? ' · ' + esc(it.tag) : ''}</small>${foot}</button>`;
}
function swatchesHTML(s) {
  return `<div class="shop-sw"><small>Colore dei capelli (gratis)</small><div>${HAIR_COLORS.map((c, i) => `<button type="button" class="shop-swb${s.hc === i ? ' on' : ''}" data-action="shopColor" data-c="${i}" title="${esc(c.name)}" aria-label="${esc(c.name)}" style="--c:${c.hex}"></button>`).join('')}</div></div>`;
}
function detailHTML(s, coins) {
  let it = selected(), sl = SHOP_SLOTS.find(x => x.id === state.slot);
  if (!it) {
    let cur = SHOP_BY_ID[s.eq[state.slot]];
    return `<div class="shop-det"><span class="shop-kick">${sl.icon} ${esc(sl.name)}</span>${sl.id === 'hair' ? swatchesHTML(s) : ''}<h3>${cur ? 'Indossi: ' + esc(cur.name) : 'Scegli un oggetto'}</h3><p class="muted small">${esc(sl.line)}. Tocca un oggetto per provarlo prima di comprarlo.</p>${cur ? `<button class="secondary" data-action="shopOff" data-slot="${sl.id}">Togli ${cur.icon}</button>` : ''}</div>`;
  }
  let own = !!s.owned[it.id], on = s.eq[it.slot] === it.id, rar = RARITY[it.rar], btn;
  if (on) btn = `<button class="secondary" data-action="shopOff" data-slot="${it.slot}">Togli</button>`;
  else if (own) btn = `<button class="primary" data-action="shopWear" data-item="${it.id}">Indossa</button>`;
  else if (coins >= it.price) btn = `<button class="primary shop-buy" data-action="shopBuy" data-item="${it.id}">Compra per 🪙 ${fmt(it.price)}</button>`;
  else btn = `<button class="secondary" disabled>Ti mancano 🪙 ${fmt(it.price - coins)}</button>`;
  return `<div class="shop-det"><span class="shop-kick" style="color:${rar.color}">${rar.name}${it.tag ? ' · ' + esc(it.tag) : ''}</span><h3>${it.icon} ${esc(it.name)}</h3>${it.slot === 'hair' ? swatchesHTML(s) : ''}<p class="muted small">${esc(sl.line)}.${it.slot === 'frame' ? ' Si vede nella lobby, nella classifica e nel tuo profilo.' : ''}</p>${btn}</div>`;
}
function stageHTML() {
  let it = selected(), frame = state.slot === 'frame';
  let fo = frame ? (it ? { frame: it.id } : { frame: shopRead().eq.frame }) : null;
  return `<div class="shop-frame-prev${frame ? '' : ' hidden'}">${frame ? D.avatar({ char: favChar(), outfit: fo }, 'shop-ava') : ''}</div>`;
}
function bodyHTML() {
  let s = shopRead(), coins = shopCoins();
  let tabs = SHOP_SLOTS.map(x => `<button class="shop-tab${x.id === state.slot ? ' on' : ''}" data-action="shopTab" data-slot="${x.id}"><span>${x.icon}</span>${esc(x.name)}</button>`).join('');
  return { coins, tabs, grid: itemsOf(state.slot).map(it => cardHTML(it, s, coins)).join(''), det: detailHTML(s, coins), stage: stageHTML(), owned: Object.keys(s.owned).length };
}
function rulesHTML() {
  return `<details class="shop-rules"><summary>🪙 Come si guadagnano le monete</summary><ul>${COIN_RULES.map(r => `<li><span>${r.icon} ${esc(r.text)}</span><b>+${r.coins}</b></li>`).join('')}</ul><p class="muted small">Le monete del negozio sono diverse da quelle del tabellone: non si perdono mai e non si comprano con soldi veri.</p></details>`;
}
export function shopView(slot) {
  if (slot && SHOP_SLOTS.some(x => x.id === slot)) { state.slot = slot; state.sel = null }
  D.enter();
  let b = bodyHTML();
  D.app.innerHTML = `<section class="career-wrap shop-wrap"><div class="career-header"><div><span class="eyebrow">STAR PARTY · NEGOZIO</span><h1>Negozio dei costumi</h1><p>Si vedono sugli omini 3D dei minigiochi, anche dagli altri giocatori online. I personaggi in PNG restano come sono.</p></div><div class="career-emblem shop-emblem">🛍️</div></div>
<div class="shop-coins"><span class="shop-coin-ico">🪙</span><div><strong data-shop-coins>${fmt(b.coins)}</strong><small>monete da spendere</small></div><span class="shop-owned" data-shop-owned>${b.owned}/${SHOP_ITEMS.length} oggetti</span></div>
<div class="shop-main"><div class="shop-stage"><canvas class="shop-cv" data-shop-cv></canvas><div data-shop-stage>${b.stage}</div><div class="shop-hint" data-shop-hint>Anteprima 3D</div><div data-shop-det>${b.det}</div></div>
<div class="shop-side"><div class="shop-tabs" data-shop-tabs>${b.tabs}</div><div class="shop-grid" data-shop-grid>${b.grid}</div>${rulesHTML()}</div></div>
<button class="primary wide" data-action="home">Torna al menu</button></section>`;
  startPreview();
}
function refresh() {
  if (D.screen() !== 'shop') return;
  let b = bodyHTML(), q = s => D.app.querySelector(s);
  q('[data-shop-coins]').textContent = fmt(b.coins); q('[data-shop-owned]').textContent = b.owned + '/' + SHOP_ITEMS.length + ' oggetti';
  q('[data-shop-tabs]').innerHTML = b.tabs; q('[data-shop-grid]').innerHTML = b.grid; q('[data-shop-det]').innerHTML = b.det; q('[data-shop-stage]').innerHTML = b.stage;
  q('[data-shop-hint]').textContent = state.slot === 'frame' ? 'Anteprima cornice' : state.slot === 'trail' ? 'La scia si vede mentre corri' : 'Anteprima 3D';
  q('.shop-cv').classList.toggle('dim', state.slot === 'frame');
  dressPreview();
}

export function shopClick(action, b) {
  let s = shopRead();
  if (action === 'shopOpen') return shopView(b?.dataset?.slot);
  if (action === 'shopTab') { state.slot = b.dataset.slot; state.sel = null; return refresh() }
  if (action === 'shopPick') { let it = SHOP_BY_ID[b.dataset.item]; if (!it) return; state.sel = state.sel === it.id ? null : it.id; D.sfx?.('tick'); return refresh() }
  if (action === 'shopBuy') {
    let it = SHOP_BY_ID[b.dataset.item]; if (!it || s.owned[it.id]) return refresh();
    if (shopCoins() < it.price) { D.toast('Non hai ancora abbastanza monete: gioca qualche minigioco!'); return refresh() }
    s.owned[it.id] = Date.now(); s.eq[it.slot] = it.id; shopWrite(s); changed();
    D.toast('🛍️ ' + it.icon + ' ' + it.name + ' è tuo! L’hai già indossato.'); D.sfx?.('coin');
    burst(); return refresh();
  }
  if (action === 'shopWear') { let it = SHOP_BY_ID[b.dataset.item]; if (!it || !s.owned[it.id]) return; s.eq[it.slot] = it.id; shopWrite(s); changed(); D.toast(it.icon + ' Ora indossi ' + it.name + '.'); return refresh() }
  if (action === 'shopColor') { let c = Number(b.dataset.c); if (!HAIR_COLORS[c]) return; s.hc = c; shopWrite(s); changed(); return refresh() }
  if (action === 'shopOff') { delete s.eq[b.dataset.slot]; shopWrite(s); changed(); state.sel = null; return refresh() }
}
function burst() {
  let el = D.app.querySelector('.shop-stage'); if (!el) return;
  let fx = document.createElement('div'); fx.className = 'shop-burst'; fx.innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="--a:${i / 14 * 360}deg;--d:${60 + (i % 3) * 25}px">${['✨', '🪙', '⭐'][i % 3]}</i>`).join('');
  el.append(fx); setTimeout(() => fx.remove(), 1100);
}

// ---------------------------------------------------------------------------------------------
// Anteprima 3D: un omino che corre in tondo con il costume scelto
// ---------------------------------------------------------------------------------------------
async function startPreview() {
  stopPreview();
  let cv = D.app.querySelector('[data-shop-cv]'); if (!cv) return;
  let T; try { T = await import('three') } catch (e) { cv.replaceWith(Object.assign(document.createElement('div'), { className: 'shop-cv shop-no3d', textContent: 'Anteprima 3D non disponibile' })); return }
  if (!cv.isConnected) return;
  let renderer; try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }) } catch { return }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); if (T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
  let scene = new T.Scene(), camera = new T.PerspectiveCamera(34, 1, .1, 60);
  scene.add(new T.HemisphereLight('#cfe3ff', '#3a2a5a', 1.6));
  let sun = new T.DirectionalLight('#ffffff', 2.2); sun.position.set(3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); scene.add(sun);
  let rim = new T.DirectionalLight('#c88bff', 1.4); rim.position.set(-4, 3, -3); scene.add(rim);
  let floor = new T.Mesh(new T.CircleGeometry(3.4, 48), new T.MeshStandardMaterial({ color: '#2b2160', roughness: .8 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  let edge = new T.Mesh(new T.RingGeometry(3.3, 3.45, 64), new T.MeshBasicMaterial({ color: '#ffd76e', toneMapped: false })); edge.rotation.x = -Math.PI / 2; edge.position.y = .01; scene.add(edge);
  let fig = makeFigure(T, D.roster?.[favChar()]?.color || '#5ad1ff'); scene.add(fig.g);
  view = { T, renderer, scene, camera, fig, cv, t0: performance.now(), outfit: null, key: '' };
  dressPreview();
  let ro = new ResizeObserver(() => size()); ro.observe(cv); view.ro = ro; size();
  const loop = now => {
    if (!view || !cv.isConnected || D.screen() !== 'shop') return stopPreview();
    let t = (now - view.t0) / 1000, run = state.slot === 'trail', f = view.fig;
    let a = run ? t * 1.3 : 0, R = run ? 1.55 : 0;
    f.g.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
    f.g.rotation.y = run ? Math.PI - a : Math.PI + Math.sin(t * .6) * .9 + .25;
    let sw = run ? Math.sin(t * 11) : Math.sin(t * 2) * .12;
    f.armL.rotation.x = sw * .9; f.armR.rotation.x = -sw * .9; f.legL.rotation.x = run ? -sw * .8 : 0; f.legR.rotation.x = run ? sw * .8 : 0;
    f.rig.position.y = run ? Math.abs(Math.sin(t * 11)) * .08 : Math.sin(t * 2) * .02;
    let close = state.slot === 'hat' || state.slot === 'hair';
    camera.position.set(0, close ? 2.5 : run ? 3.6 : 2.2, close ? 4.6 : run ? 7.2 : 5.6); camera.lookAt(0, close ? 1.45 : run ? .7 : 1.0, 0);
    renderer.render(scene, camera); view.raf = requestAnimationFrame(loop);
  };
  view.raf = requestAnimationFrame(loop);
}
function size() { if (!view) return; let w = view.cv.clientWidth || 300, h = view.cv.clientHeight || 300; view.renderer.setSize(w, h, false); view.camera.aspect = w / h; view.camera.updateProjectionMatrix() }
function dressPreview() {
  if (!view) return;
  let o = previewOutfit(), key = JSON.stringify(o); if (key === view.key) return; view.key = key;
  removeOutfit(view.outfit); view.outfit = wearOutfit(view.T, view.fig, o, { hide: [view.fig.cap, view.fig.brim] });
}
function stopPreview() {
  if (!view) return; cancelAnimationFrame(view.raf); view.ro?.disconnect(); removeOutfit(view.outfit);
  try { view.scene.traverse(o => { if (!o.userData.outfit) { o.geometry?.dispose?.(); o.material?.dispose?.() } }); view.renderer.dispose() } catch { }
  view = null;
}
function makeFigure(T, colorCss) {
  let color = new T.Color(colorCss), dark = color.clone().multiplyScalar(.45), light = color.clone().lerp(new T.Color('#ffffff'), .55);
  let g = new T.Group(), rig = new T.Group(); g.add(rig);
  let cm = new T.MeshStandardMaterial({ color, roughness: .42 }), dm = new T.MeshStandardMaterial({ color: dark, roughness: .6 }), lm = new T.MeshStandardMaterial({ color: light, roughness: .5 }), skin = new T.MeshStandardMaterial({ color: '#ffd6b3', roughness: .55 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  const part = (geo, mat, x, y, z, parent = rig) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o };
  part(new T.CapsuleGeometry(.34, .46, 6, 14), cm, 0, 1.02, 0);
  part(new T.SphereGeometry(.27, 14, 10), lm, 0, .95, -.14).scale.set(1, 1.15, .7);
  part(new T.CylinderGeometry(.36, .36, .1, 16), dm, 0, .76, 0);
  let head = new T.Group(); head.position.set(0, 1.66, 0); rig.add(head);
  part(new T.SphereGeometry(.34, 20, 16), skin, 0, 0, 0, head);
  let cap = part(new T.SphereGeometry(.36, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), cm, 0, .05, .02, head); cap.rotation.x = -.18;
  let brim = part(new T.CylinderGeometry(.3, .3, .05, 16, 1, false, 0, Math.PI), dm, 0, .07, -.22, head); brim.rotation.y = Math.PI / 2; brim.scale.z = 1.3;
  for (let s of [-1, 1]) { part(new T.SphereGeometry(.06, 10, 8), black, s * .12, -.02, -.3, head); part(new T.SphereGeometry(.022, 6, 6), white, s * .12 + .02, .01, -.355, head) }
  part(new T.TorusGeometry(.06, .015, 6, 12, Math.PI), black, 0, -.13, -.31, head).rotation.z = Math.PI;
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.1, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .14, 0, piv); return piv };
  let armL = limb(-.45, 1.3, .34, cm, new T.SphereGeometry(.11, 10, 8), skin), armR = limb(.45, 1.3, .34, cm, new T.SphereGeometry(.11, 10, 8), skin);
  let legL = limb(-.17, .72, .32, dm, new T.BoxGeometry(.22, .14, .34), lm), legR = limb(.17, .72, .32, dm, new T.BoxGeometry(.22, .14, .34), lm);
  g.rotation.y = Math.PI; // guarda verso la telecamera
  return { g, rig, head, armL, armR, legL, legR, cap, brim };
}
