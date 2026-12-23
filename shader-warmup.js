// Star Party · shader pronti prima di disegnare (usato da three-fx.js e dai tabelloni 3D).
//
// Perché serve: la prima volta che Three.js disegna un materiale deve compilare il suo shader, e il browser si ferma
// finché non ha finito. All'avvio di un minigioco o di un tabellone gli shader da compilare sono 20-40 tutti insieme
// (e altri ne arrivano quando si caricano modelli, texture con rilievo o la luce HDR): la pagina resta bloccata per
// uno o più secondi. Qui la compilazione parte in anticipo con renderer.compile (in parallelo, dove il browser ha
// KHR_parallel_shader_compile) e nel frattempo il disegno viene saltato: il gioco continua a girare e a ricevere i
// tasti, lo schermo resta sull'ultima immagine. Dopo WAIT_MAX si disegna comunque.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

const KEY = '__spShaderStamp';
// Contatore globale delle modifiche che possono richiedere shader nuovi: materiali cambiati e oggetti aggiunti.
// Agganciato una sola volta, anche se il modulo venisse caricato con un indirizzo diverso.
if (!T.Material.prototype[KEY]) {
  const box = { n: 1 };
  Object.defineProperty(T.Material.prototype, KEY, { value: box });
  const d = Object.getOwnPropertyDescriptor(T.Material.prototype, 'needsUpdate');
  if (d?.set) Object.defineProperty(T.Material.prototype, 'needsUpdate', { configurable: true, get: d.get, set(v) { d.set.call(this, v); if (v === true) box.n++; } });
  const add = T.Object3D.prototype.add;
  T.Object3D.prototype.add = function () { box.n++; return add.apply(this, arguments); };
}
const STAMP = T.Material.prototype[KEY];
export const WAIT_MAX = 1600;
export const shaderStamp = () => STAMP.n;
export const warmStats = { checks: 0, checkMs: 0, idleMs: 0, waits: 0, programs: 0, waitedMs: 0 };

// Da chiamare subito prima di renderer.render(scene, camera), con la destinazione (render target) già impostata.
// Restituisce true se conviene saltare questo disegno perché ci sono shader ancora in compilazione.
// state: un oggetto qualsiasi legato alla scena (va conservato tra un fotogramma e l'altro).
export function shaderWait(renderer, scene, camera, state, extraKey = '') {
  const now = performance.now();
  if (state.warm) {
    if (!state.warm.done() && now - state.warm.t0 < WAIT_MAX) return true;
    warmStats.waitedMs += now - state.warm.t0;
    state.warm = null; state.stamp = -1; state.checked = -1e9; // ricontrolla subito: nel frattempo può essere cambiato altro
  }
  const rt = renderer.getRenderTarget();
  const key = (rt ? 'rt' + rt.texture.colorSpace + rt.texture.type : 'screen' + renderer.outputColorSpace) + renderer.toneMapping + renderer.shadowMap.enabled + renderer.shadowMap.type + extraKey;
  const same = state.env === scene.environment && state.key === key;
  if (same && state.stamp === STAMP.n) return false;
  state.born ??= now;
  // Nei primi 20 secondi (quando i giochi aggiungono modelli e texture) si ricontrolla spesso, poi solo se cambiano
  // la luce ambientale o il tipo di disegno: il controllo costa qualche millisecondo.
  const age = now - state.born;
  if (same && (age > 20000 || now - (state.checked ?? -1e9) < (age < 8000 ? 250 : 1000))) return false;
  state.stamp = STAMP.n; state.env = scene.environment; state.key = key; state.checked = now;
  const progs = renderer.info.programs, before = progs ? progs.length : 0;
  let mats;
  try { mats = renderer.compile(scene, camera); } catch (e) { return false; }
  warmStats.checks++; warmStats.checkMs += performance.now() - now;
  const added = (progs ? progs.length : 0) - before;
  if (added <= 0) { warmStats.idleMs += performance.now() - now; return false; }
  warmStats.waits++; warmStats.programs += added;
  const par = !!renderer.extensions.get('KHR_parallel_shader_compile'), t0 = now;
  // Senza l'estensione non si sa quando il driver ha finito: gli si lascia un tempo proporzionale al numero di shader.
  const minWait = par ? 0 : Math.min(900, 40 + added * 22);
  state.warm = { t0, done: () => performance.now() - t0 >= minWait && (!par || [...mats].every(m => renderer.properties.get(m).currentProgram?.isReady?.() !== false)) };
  return true;
}

// Per i renderer che non passano da three-fx.js (tabelloni): ogni render(scene, camera) aspetta i propri shader.
export function warmRenderer(renderer) {
  if (!renderer || renderer.__spWarm) return renderer;
  renderer.__spWarm = true;
  const orig = renderer.render, states = new WeakMap();
  renderer.render = function (scene, camera) {
    if (scene?.isObject3D && camera?.isCamera && !this.xr?.isPresenting) {
      let st = states.get(scene); if (!st) states.set(scene, st = {});
      if (shaderWait(this, scene, camera, st)) return;
    }
    return orig.call(this, scene, camera);
  };
  return renderer;
}
if (typeof window !== 'undefined') window.__spShaderWarm = warmStats;
