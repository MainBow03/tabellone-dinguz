// Suoni e musiche registrati (generati con ElevenLabs) per i minigiochi.
// I file stanno in audio/sfx/<nome>.mp3 e audio/music/<brano>.mp3 e passano dal master
// degli effetti del gioco: rispettano il cursore del volume e il muto.
// Se un file manca o non si carica, chi chiama ripiega sui vecchi suoni sintetizzati.
import { SFX_NAMES, SFX_OVERRIDES, SFX_ALIASES, MUSIC_OF, MUSIC_INFO, GAME_SFX } from './audio/manifest.js?v=1';

const BASE = new URL('./audio/', import.meta.url).href;
const SFX_SET = new Set(SFX_NAMES);
// Effetti comuni caricati subito (conto alla rovescia, risultati, tasti)
const COMMON = ['count', 'go', 'warning', 'end', 'intro', 'win', 'result', 'lose', 'select', 'crystal', 'perfect', 'wrong', 'bonus', 'swap', 'bump', 'finish', 'tick', 'tap'];
const SFX_GAIN = .9, MUSIC_GAIN = .55, MAX_VOICES = 28;

export function createGameAudio({ getContext, getOutput }) {
  const buffers = new Map(), loading = new Map(), failed = new Set(), recent = new Map(), nsSeen = new Set();
  let voices = 0, music = null, musicWanted = null, musicBus = null;
  const ctxOk = () => { let c = getContext(); return c && c.state === 'running' ? c : null };

  function load(file) {
    if (buffers.has(file) || failed.has(file)) return Promise.resolve(buffers.get(file) || null);
    if (loading.has(file)) return loading.get(file);
    let c = getContext(); if (!c) return Promise.resolve(null);
    let p = fetch(BASE + file).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() })
      .then(b => new Promise((res, rej) => { let x = c.decodeAudioData(b, res, rej); if (x?.then) x.then(res, rej) }))
      .then(buf => { buffers.set(file, buf); loading.delete(file); return buf })
      .catch(() => { failed.add(file); loading.delete(file); return null });
    loading.set(file, p); return p;
  }
  // Nome del file per un effetto: prima la versione propria del minigioco (es. date.ring), poi quella comune
  function fileOf(ns, kind) {
    let k = ns ? ns + '.' + kind : kind;
    if (ns && SFX_OVERRIDES.includes(k)) return 'sfx/' + k + '.mp3';
    if (SFX_SET.has(kind)) return 'sfx/' + kind + '.mp3';
    let a = SFX_ALIASES[k] || SFX_ALIASES[kind];
    if (a && SFX_OVERRIDES.includes(a)) return 'sfx/' + a + '.mp3';
    return a && SFX_SET.has(a) ? 'sfx/' + a + '.mp3' : null;
  }
  // Carica gli effetti di un minigioco appena parte, così il primo colpo non arriva in ritardo
  function preloadNs(ns) {
    if (!ns || nsSeen.has(ns) || !getContext()) return; nsSeen.add(ns);
    for (let k of SFX_OVERRIDES) if (k.startsWith(ns + '.')) load('sfx/' + k + '.mp3');
    for (let k of GAME_SFX[ns] || []) load('sfx/' + k + '.mp3');
  }
  let commonDone = false;
  function warm() { if (commonDone || !getContext()) return; commonDone = true; COMMON.forEach(k => SFX_SET.has(k) && load('sfx/' + k + '.mp3')) }

  // Suona un effetto registrato. true = suonato (chi chiama non deve suonare la versione sintetica).
  function play(ns, kind, vol = 1, gap = 35) {
    let file = fileOf(ns, kind); if (!file) return false;
    let c = ctxOk(), out = getOutput(); warm(); preloadNs(ns);
    let buf = buffers.get(file);
    if (!buf) { if (c) load(file); return false }
    if (!c || !out || document.hidden) return true;
    let now = performance.now(); if (now - (recent.get(file) ?? -1e9) < gap) return true; recent.set(file, now);
    if (voices >= MAX_VOICES) return true;
    try {
      let s = c.createBufferSource(), g = c.createGain();
      s.buffer = buf; s.playbackRate.value = 1 + (Math.random() - .5) * .05;
      g.gain.value = Math.max(0, Math.min(2, Number(vol) || 0)) * SFX_GAIN;
      s.connect(g); g.connect(out); voices++;
      s.onended = () => { voices--; try { s.disconnect(); g.disconnect() } catch { } };
      s.start();
    } catch { }
    return true;
  }
  function has(ns, kind) { return !!fileOf(ns, kind) }

  // Musica di sottofondo registrata: true se il minigioco ha un brano (anche mentre si carica)
  function stopMusic(fade = .8) {
    let m = music; music = null; if (!m) return;
    let c = getContext(); if (!c) return;
    try { let t = c.currentTime; m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(m.g.gain.value, t); m.g.gain.linearRampToValueAtTime(0, t + fade); m.src.stop(t + fade + .05) } catch { }
    setTimeout(() => { try { m.src.disconnect(); m.g.disconnect() } catch { } }, fade * 1000 + 200);
  }
  function setMusic(type) {
    let track = type && MUSIC_OF[type];
    if (!track) { musicWanted = null; stopMusic(); return false }
    let file = 'music/' + track + '.mp3';
    if (failed.has(file)) { musicWanted = null; stopMusic(); return false }
    musicWanted = track;
    if (music?.track === track) return true;
    let c = ctxOk(), out = getOutput(), buf = buffers.get(file);
    if (!buf) { if (getContext() && !loading.has(file)) load(file).then(() => { if (musicWanted === track) setMusic(type) }); stopMusic(.4); return true }
    if (!c || !out) return true;
    stopMusic(.6);
    // libera i brani non più in uso (pesano parecchi MB decodificati)
    for (let k of [...buffers.keys()]) if (k.startsWith('music/') && k !== file) buffers.delete(k);
    try {
      let src = c.createBufferSource(), g = c.createGain(), t = c.currentTime + .05;
      let info = MUSIC_INFO[track] || {}, ls = info.loopStart || 0;
      src.buffer = buf; src.loop = true;
      if (info.loopEnd > ls) { src.loopStart = ls; src.loopEnd = Math.min(info.loopEnd, buf.duration) }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(MUSIC_GAIN * (MUSIC_INFO[track]?.gain || 1), t + 1);
      src.connect(g); g.connect(out); src.start(t, ls);
      music = { track, src, g, t0: t };
    } catch { music = null }
    return true;
  }
  // Tempo della musica in battiti, per agganciare le animazioni al ritmo (Mosse di danza)
  function beatTime(track) {
    let c = getContext(), info = MUSIC_INFO[track];
    if (!c || !music || music.track !== track || !info?.bpm) return null;
    if (c.currentTime < music.t0) return null;
    return (c.currentTime - music.t0 - (info.offset || 0)) * info.bpm / 60;
  }
  return {
    play, has, warm, preload: preloadNs, setMusic, beatTime,
    get music() { return music?.track || null },
    get loaded() { return buffers.size }
  };
}
