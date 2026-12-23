// Musiche di sottofondo dei minigiochi, generate al momento con Web Audio.
// Ogni minigioco ha il suo stile (tempo, tonalità, accordi, strumenti, batteria)
// e una melodia composta in modo deterministico dal nome del gioco: stessa musica
// a ogni partita, diversa da gioco a gioco. Passa dal master degli effetti del
// gioco, quindi rispetta il cursore del volume e il pulsante muto.
// Arena delle Gemme ha la sua musica nel proprio modulo e qui non è inclusa.

const SC = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11]
};

// Strumenti melodici: w forma d'onda, f filtro, a attacco, r durata relativa, g volume, v vibrato, e eco, o ottava, d desintonia
const I = {
  pluck: { w: 'triangle', f: 3200, a: .005, r: .55, g: .2, e: .22 },
  chip: { w: 'square', f: 3800, a: .004, r: .7, g: .09, e: .15 },
  lead: { w: 'sawtooth', f: 2400, a: .01, r: .85, g: .085, v: 5, e: .25, d: 7 },
  flute: { w: 'sine', f: 4000, a: .04, r: .9, g: .22, v: 5, e: .3 },
  bell: { w: 'sine', f: 6000, a: .002, r: 1.8, g: .17, e: .35, bell: 1 },
  organ: { w: 'square', f: 1300, a: .02, r: .95, g: .08, v: 3, e: .2, d: 5 },
  brass: { w: 'sawtooth', f: 1600, a: .03, r: .8, g: .1, e: .15, d: 4, swell: 1 },
  marimba: { w: 'sine', f: 5000, a: .002, r: .35, g: .26, e: .18, bell: .5 },
  twang: { w: 'sawtooth', f: 2000, a: .003, r: .45, g: .1, e: .4, bend: 1 },
  whistle: { w: 'sine', f: 6000, a: .03, r: .8, g: .2, v: 7, e: .25 },
  glass: { w: 'triangle', f: 7000, a: .002, r: 1.4, g: .16, e: .4, bell: 1 },
  pizz: { w: 'triangle', f: 2200, a: .003, r: .25, g: .24, e: .12 }
};

// Ogni stile: bpm, k tonica (MIDI), s scala, p accordi (gradi, uno per battuta, 8 battute),
// b basso, pd accompagnamento, l strumento della melodia, m densità melodia [forte, media, debole],
// pent melodia solo pentatonica, sw swing, d batteria (16 passi), o ottava della melodia
const STYLES = {
  majority: { bpm: 112, k: 50, s: 'major', p: [0, 5, 3, 4, 0, 5, 1, 4], b: 'walk', pd: 'stab', l: 'marimba', m: [.9, .55, .15], sw: .18, d: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', sh: '..x...x...x...x.' } },
  painting: { bpm: 92, k: 45, s: 'harm', p: [0, 0, 3, 4, 0, 5, 3, 4], b: 'walk', pd: 'hold', pdw: 'triangle', l: 'flute', m: [.8, .35, .05], sw: .2, d: { k: 'x.........x.....', h: '..x...x...x...x.', b: '.......x.......x' } },
  logs: { bpm: 132, k: 55, s: 'mixo', p: [0, 6, 3, 0, 0, 6, 4, 0], b: 'oompah', pd: 'stab', l: 'pluck', m: [.95, .7, .3], d: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', b: 'x..x..x...x..x..' } },
  sail: { bpm: 104, k: 50, s: 'dorian', p: [0, 6, 5, 6, 0, 3, 4, 0], b: 'drone', pd: 'hold', pdw: 'sawtooth', l: 'whistle', m: [.9, .45, .1], d: { k: 'x.....x.x.......', t: '....x.......x..x', h: 'x...x...x...x...' } },
  starhunt: { bpm: 118, k: 55, s: 'major', p: [0, 5, 3, 4, 0, 5, 1, 4], b: 'synco', pd: 'arp', pdw: 'triangle', l: 'marimba', o: 1, m: [.9, .6, .2], pent: 1, sw: .14, d: { k: 'x.....x...x.....', s: '....x.......x...', sh: 'x.xxx.xxx.xxx.xx', b: '..x.......x..x..' } },
  fish: { bpm: 90, k: 53, s: 'major', p: [0, 3, 0, 4, 5, 3, 1, 4], b: 'half', pd: 'arp', l: 'pluck', o: 1, m: [.85, .45, .05], pent: 1, sw: .22, d: { k: 'x.......x.......', sh: 'x.xxx.xxx.xxx.xx', b: '......x.......x.' } },
  stairs: { bpm: 120, k: 48, s: 'harm', p: [0, 0, 5, 4, 0, 3, 4, 4], b: 'pulse', pd: 'hold', pdw: 'sawtooth', l: 'lead', m: [.95, .5, .2], d: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', t: '.............xxx' } },
  horses: { bpm: 138, k: 52, s: 'mixo', p: [0, 3, 4, 0, 0, 3, 4, 4], b: 'oompah', pd: 'stab', l: 'pluck', o: 1, m: [.95, .6, .25], sw: .1, d: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' } },
  chairs: { bpm: 128, k: 50, s: 'mixo', p: [0, 5, 3, 4, 0, 5, 1, 4], b: 'synco', pd: 'stab', pdw: 'square', l: 'lead', o: 1, m: [.95, .55, .22], sw: .12, d: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', t: '..............xx' } },
  cards: { bpm: 104, k: 53, s: 'dorian', p: [0, 3, 1, 4, 0, 5, 1, 4], b: 'walk', pd: 'stab', l: 'bell', o: 1, m: [.85, .45, .12], sw: .26, d: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' } },
  orbit: { bpm: 116, k: 52, s: 'lydian', p: [0, 1, 0, 1, 5, 1, 3, 4], b: 'root8', pd: 'arp', pdw: 'square', l: 'glass', m: [.8, .35, .1], d: { k: 'x.......x.......', c: '....x.......x...', h: '.xx..xx..xx..xx.' } },
  park: { bpm: 128, k: 55, s: 'major', p: [0, 4, 0, 4, 3, 0, 4, 0], b: 'oompah', pd: 'none', l: 'pizz', o: 1, m: [.95, .75, .35], d: { k: 'x.......x.......', s: '....x.......x...', b: 'x.x...x.x.x...x.', h: '..x...x...x...x.' } },
  ceramic: { bpm: 96, k: 52, s: 'major', p: [5, 3, 0, 4, 5, 3, 1, 4], b: 'half', pd: 'hold', pdw: 'sine', l: 'bell', m: [.8, .45, .05], pent: 1, d: { k: 'x.........x.....', b: '...x.......x..x.', sh: '..x...x...x...x.' } },
  liquid: { bpm: 108, k: 49, s: 'lydian', p: [0, 1, 6, 1, 0, 3, 1, 4], b: 'synco', pd: 'arp', pdw: 'sine', l: 'flute', m: [.85, .5, .15], d: { k: 'x.....x...x.....', c: '....x.......x...', h: 'xxx.xxx.xxx.xxx.' } },
  balloon: { bpm: 144, k: 53, s: 'major', p: [0, 0, 4, 4, 4, 4, 0, 0], b: 'oompah', pd: 'stab', l: 'organ', o: 1, m: [.95, .8, .3], d: { k: 'x...x...x...x...', s: '..x...x...x...x.' } },
  floor: { bpm: 124, k: 52, s: 'phryg', p: [0, 1, 0, 1, 0, 6, 1, 0], b: 'pulse', pd: 'stab', l: 'lead', m: [.9, .5, .2], d: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' } },
  hotel: { bpm: 88, k: 50, s: 'harm', p: [0, 3, 4, 0, 5, 1, 4, 4], b: 'half', pd: 'hold', pdw: 'square', l: 'organ', m: [.85, .4, .1], sw: .15, d: { k: 'x...............', b: '........x.....x.', tk: 'x...x...x...x...' } },
  tooth: { bpm: 100, k: 45, s: 'minor', p: [0, 0, 5, 5, 3, 3, 4, 4], b: 'pulse', pd: 'stab', l: 'pizz', m: [.9, .6, .25], d: { k: 'x.......x.......', s: '....x.......x...', tk: 'x.x.x.x.x.x.x.x.' } },
  puzzle: { bpm: 94, k: 53, s: 'major', p: [0, 2, 3, 4, 0, 2, 3, 4], b: 'half', pd: 'hold', pdw: 'triangle', sev: 1, l: 'marimba', m: [.75, .45, .1], sw: .15, d: { k: 'x.........x.....', s: '....x.......x...', sh: '..x...x...x...x.' } },
  pogo: { bpm: 152, k: 52, s: 'major', p: [0, 4, 5, 3, 0, 4, 3, 4], b: 'root8', pd: 'stab', l: 'chip', o: 1, m: [.95, .7, .3], d: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' } },
  museum: { bpm: 100, k: 45, s: 'minor', p: [0, 0, 3, 3, 0, 0, 4, 4], b: 'walk', pd: 'none', l: 'pizz', m: [.7, .55, .2], sw: .3, d: { k: 'x.........x.....', s: '....x.......x...', h: 'x..xx..xx..xx..x' } },
  cosmic: { bpm: 104, k: 50, s: 'dorian', p: [0, 3, 0, 3, 5, 4, 0, 4], b: 'walk', pd: 'stab', sev: 1, l: 'flute', m: [.8, .5, .15], sw: .25, d: { k: 'x.....x...x.....', b: '..x..x....x..x..', sh: 'x.xxx.xxx.xxx.xx' } },
  duel: { bpm: 110, k: 52, s: 'harm', p: [0, 0, 3, 4, 0, 5, 4, 0], b: 'gallop', pd: 'none', l: 'twang', m: [.85, .45, .1], d: { k: 'x...x...x...x...', h: 'x.xxx.xxx.xxx.xx', b: '..........x.....' } },
  veg: { bpm: 156, k: 55, s: 'mixo', p: [0, 6, 0, 6, 3, 3, 4, 4], b: 'root8', pd: 'stab', l: 'chip', m: [.95, .75, .4], d: { k: 'x...x...x...x...', s: '....x.......x.x.', h: 'x.x.x.x.x.x.x.x.' } },
  sky: { bpm: 136, k: 50, s: 'lydian', p: [0, 1, 5, 4, 0, 1, 3, 4], b: 'pulse', pd: 'arp', pdw: 'sawtooth', l: 'lead', o: 1, m: [.9, .5, .15], d: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.' } },
  pole: { bpm: 144, k: 47, s: 'minor', p: [0, 5, 6, 0, 0, 5, 3, 4], b: 'pulse', pd: 'stab', l: 'brass', m: [.95, .55, .2], d: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' } },
  tnt: { bpm: 162, k: 48, s: 'phryg', p: [0, 0, 1, 0, 6, 6, 1, 0], b: 'root8', pd: 'stab', l: 'chip', m: [.95, .7, .4], d: { k: 'x...x...x...x...', s: '..x...x...x...x.', tk: 'x.x.x.x.x.x.x.x.' } },
  bumper: { bpm: 150, k: 53, s: 'major', p: [0, 4, 5, 3, 0, 4, 3, 4], b: 'root8', pd: 'arp', pdw: 'square', l: 'chip', o: 1, m: [.95, .7, .3], d: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '..............x.' } },
  shadow: { bpm: 116, k: 52, s: 'dorian', p: [0, 0, 3, 4, 0, 5, 3, 4], b: 'walk', pd: 'stab', pdw: 'triangle', l: 'marimba', o: 1, m: [.9, .6, .25], sw: .22, d: { k: 'x.....x...x.....', s: '....x.......x..x', h: '..x...x...x...x.', tk: 'x.......x.......' } },
  hens: { bpm: 132, k: 55, s: 'mixo', p: [0, 3, 4, 0, 0, 3, 6, 4], b: 'oompah', pd: 'stab', pdw: 'square', l: 'pizz', o: 1, m: [.9, .6, .25], sw: .18, d: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '..........x.....' } },
  wire: { bpm: 112, k: 52, s: 'lydian', p: [0, 4, 5, 4, 0, 3, 4, 4], b: 'walk', pd: 'arp', pdw: 'triangle', l: 'glass', o: 1, m: [.85, .5, .2], sw: .12, d: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' } },
  press: { bpm: 124, k: 45, s: 'dorian', p: [0, 0, 3, 4, 0, 0, 6, 4], b: 'synco', pd: 'stab', pdw: 'square', l: 'chip', o: 1, m: [.9, .55, .25], sw: .1, d: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', tk: '..........x...x.' } },
  dance: { bpm: 120, k: 50, s: 'dorian', p: [0, 0, 3, 4, 0, 0, 5, 4], b: 'synco', pd: 'stab', pdw: 'sawtooth', l: 'chip', o: 1, m: [.9, .6, .25], sw: .08, d: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', sh: 'xxxxxxxxxxxxxxxx' } },
  date: { bpm: 84, k: 53, s: 'major', p: [0, 5, 1, 4, 0, 5, 3, 4], b: 'half', pd: 'arp', pdw: 'triangle', l: 'flute', o: 1, m: [.8, .45, .1], sw: .22, d: { k: 'x.....x...x.....', sh: '..x...x...x...x.', b: '......x.......x.' } },
  owl: { bpm: 112, k: 50, s: 'major', p: [0, 4, 3, 4, 0, 5, 4, 3], b: 'oompah', pd: 'stab', pdw: 'triangle', l: 'pizz', o: 1, m: [.85, .55, .25], sw: .16, d: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '........x.......' } },
  sled: { bpm: 146, k: 57, s: 'major', p: [0, 5, 3, 4, 0, 5, 4, 4], b: 'root8', pd: 'stab', pdw: 'triangle', l: 'glass', o: 1, m: [.95, .65, .3], d: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', tk: '..............x.' } },
  manor: { bpm: 104, k: 50, s: 'harm', p: [0, 0, 5, 4, 0, 3, 4, 4], b: 'walk', pd: 'stab', pdw: 'square', l: 'glass', o: 1, m: [.85, .55, .3], sw: .18, d: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', tk: 'x.....x.........' } },
  bombs: { bpm: 138, k: 50, s: 'minor', p: [0, 5, 3, 4, 0, 5, 6, 4], b: 'root8', pd: 'stab', pdw: 'square', l: 'chip', o: 1, m: [.95, .7, .35], d: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', tk: '......x.......x.' } },
  crown: { bpm: 126, k: 51, s: 'major', p: [0, 3, 4, 0, 5, 3, 4, 4], b: 'root8', pd: 'stab', l: 'brass', m: [.95, .55, .15], d: { k: 'x.......x.......', s: '....x.......x...', t: '............x.xx', h: 'x.x.x.x.x.x.x.x.' } },
  clock: { bpm: 120, k: 53, s: 'major', p: [0, 4, 5, 3, 0, 4, 1, 4], b: 'half', pd: 'arp', pdw: 'triangle', l: 'pizz', o: 1, m: [.85, .55, .15], d: { k: 'x.......x.......', s: '....x.......x...', tk: 'x...x...x...x...', b: '..x...x...x...x.' } },
  memory: { bpm: 100, k: 55, s: 'major', p: [0, 5, 3, 4, 0, 5, 3, 4], b: 'half', pd: 'arp', pdw: 'sine', l: 'bell', m: [.8, .45, .05], pent: 1, d: { k: 'x.........x.....', sh: '..x...x...x...x.' } },
  luck: { bpm: 86, k: 49, s: 'lydian', p: [0, 1, 0, 1, 5, 4, 1, 1], b: 'drone', pd: 'hold', pdw: 'sine', l: 'glass', m: [.75, .35, .05], d: { k: 'x...............', sh: '..x...x...x...x.' } },
  pinball: { bpm: 140, k: 48, s: 'major', p: [0, 0, 3, 3, 4, 3, 0, 4], b: 'root8', pd: 'arp', pdw: 'square', l: 'chip', o: 1, m: [.9, .65, .3], d: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' } },
  cups: { bpm: 120, k: 50, s: 'harm', p: [0, 4, 4, 0, 3, 0, 4, 0], b: 'oompah', pd: 'stab', l: 'organ', o: 1, m: [.9, .6, .2], sw: .2, d: { k: 'x...x...x...x...', s: '..x...x...x...x.', b: 'x.......x.......' } },
  rocket: { bpm: 128, k: 50, s: 'minor', p: [0, 5, 2, 6, 0, 5, 6, 6], b: 'pulse', pd: 'hold', pdw: 'sawtooth', l: 'brass', m: [.9, .4, .1], d: { k: 'x...x...x...x...', s: '....x.......x...', t: '..............xx', h: '..x...x...x...x.' } },
  cake: { bpm: 112, k: 53, s: 'major', p: [0, 1, 4, 0, 3, 2, 1, 4], b: 'bossa', pd: 'stab', sev: 1, l: 'flute', m: [.8, .5, .15], sw: .12, d: { k: 'x..x..x.x..x..x.', b: 'x..x..x...x..x..', sh: 'x.xxx.xxx.xxx.xx' } },
  kart: { bpm: 150, k: 52, s: 'mixo', p: [0, 6, 3, 0, 0, 6, 4, 4], b: 'pulse', pd: 'stab', pdw: 'sawtooth', l: 'lead', m: [.95, .6, .25], d: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' } },
  paint: { bpm: 118, k: 50, s: 'dorian', p: [0, 0, 3, 3, 0, 0, 4, 3], b: 'synco', pd: 'stab', sev: 1, l: 'chip', m: [.85, .6, .25], d: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '............x...' } },
  tower: { bpm: 130, k: 48, s: 'minor', p: [0, 6, 5, 6, 0, 6, 5, 4], b: 'root8', pd: 'stab', l: 'organ', m: [.9, .55, .2], d: { k: 'x...x...x...x...', s: '....x.......x...', t: 'x.....x.......x.', h: '..x...x...x...x.' } },
  ice: { bpm: 110, k: 54, s: 'minor', p: [0, 5, 3, 4, 0, 5, 6, 4], b: 'half', pd: 'arp', pdw: 'sine', l: 'glass', m: [.85, .45, .1], d: { k: 'x.......x.......', c: '....x.......x...', sh: 'x.x.x.x.x.x.x.x.' } }
};
export const MUSIC_GAMES = Object.keys(STYLES);

const hz = n => 440 * 2 ** ((n - 69) / 12);
function rng(str) { let h = 2166136261; for (let c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, h | 1); h ^= h + Math.imul(h ^ h >>> 7, h | 61); return ((h ^ h >>> 14) >>> 0) / 4294967296 } }

// Compone la canzone: 8 battute da 16 passi, A (battute 1-4) e B (5-8) con motivi che si ripetono.
function compose(type) {
  let st = STYLES[type], r = rng('music:' + type), scale = SC[st.s];
  const note = i => st.k + scale[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
  const chordIdx = (deg, sev) => sev ? [deg, deg + 2, deg + 4, deg + 6] : [deg, deg + 2, deg + 4];
  const allowed = i => !st.pent || [0, 1, 2, 4, 5].includes(((i % 7) + 7) % 7) || (st.s !== 'major' && st.s !== 'lydian');
  let [ps, pm, pw] = st.m, lo = 7, shift = 12 * Math.round(((st.o ? 80 : 75) - note(10) - 12) / 12);
  // Ritmo e contorno di un motivo da 2 battute
  function motif() {
    let ev = [];
    for (let s = 0; s < 32; s++) {
      let p = s % 4 === 0 ? ps : s % 2 === 0 ? pm : pw;
      if (s % 16 === 0) p = Math.max(p, .9);
      if (r() < p) ev.push({ s, step: Math.floor(r() * 5) - 2, chord: s % 4 === 0 || r() < .4 });
    }
    return ev;
  }
  let A = motif(), B = motif(), events = Array.from({ length: 128 }, () => []);
  let cur = lo + 4;
  function place(mot, bar0, transpose, cadence) {
    cur = lo + 3;
    for (let e of mot) {
      let bar = bar0 + (e.s >> 4), deg = st.p[bar], s = e.s & 15;
      if (cadence && bar === bar0 + 1 && s > 8) continue;
      let target = cur + e.step + transpose + (cur > lo + 5 ? -1 : cur < lo + 1 ? 1 : 0);
      if (e.chord) {
        let best = null; for (let ci of chordIdx(deg)) for (let o = -1; o <= 2; o++) { let c = ci + o * 7 + lo; if (best === null || Math.abs(c - target) < Math.abs(best - target)) best = c }
        target = best;
      }
      while (!allowed(target)) target += 1;
      target = Math.max(lo - 2, Math.min(lo + 9, target)); if (target === cur && e.step && r() < .6) target += cur > lo + 3 ? -1 : 1; cur = target;
      let nexts = mot.find(x => x.s > e.s), len = Math.max(1, Math.min(6, (nexts ? nexts.s : 32) - e.s));
      events[bar * 16 + s].push({ i: 'lead', n: note(target) + shift, len, v: s === 0 ? 1 : .8 });
    }
    if (cadence) { let end = (bar0 + 1) * 16 + 8, deg = st.p[bar0 + 1], t = lo + deg; while (t - cur > 4) t -= 7; while (cur - t > 4) t += 7; events[end].push({ i: 'lead', n: note(t) + shift, len: 7, v: .9 }) }
  }
  place(A, 0, 0); place(A, 2, 0, 1); place(B, 4, 0); place(A, 6, 1, 1);
  // Basso e accompagnamento
  for (let bar = 0; bar < 8; bar++) {
    let deg = st.p[bar], root = note(deg) - 12, fifth = note(deg + 4) - 12, third = note(deg + 2) - 12, at = s => events[bar * 16 + s];
    let chord = chordIdx(deg, st.sev).map(i => note(i) + 12);
    switch (st.b) {
      case 'root8': for (let s = 0; s < 16; s += 2) at(s).push({ i: 'bass', n: s === 8 && bar % 2 ? fifth : root, len: 1.6 }); break;
      case 'pulse': for (let s = 0; s < 16; s++) at(s).push({ i: 'bass', n: root + (s % 4 === 2 ? 12 : 0), len: .8, v: s % 4 === 0 ? 1 : .7 }); break;
      case 'walk': [root, third, fifth, note(deg + 5) - 12].forEach((n, q) => at(q * 4).push({ i: 'bass', n, len: 3.5 })); break;
      case 'half': at(0).push({ i: 'bass', n: root, len: 7 }); at(8).push({ i: 'bass', n: bar % 2 ? fifth : root, len: 7 }); break;
      case 'oompah': at(0).push({ i: 'bass', n: root, len: 2 }); at(8).push({ i: 'bass', n: fifth - 12 < root - 7 ? fifth : fifth - 12, len: 2 }); break;
      case 'synco': [[0, 3], [3, 2], [6, 2], [10, 3], [14, 2]].forEach(([s, l], j) => at(s).push({ i: 'bass', n: j === 3 ? fifth : root + (j === 4 ? 12 : 0), len: l })); break;
      case 'drone': at(0).push({ i: 'bass', n: note(0) - 12, len: 16 }); at(8).push({ i: 'bass', n: root, len: 7, v: .7 }); break;
      case 'gallop': for (let s = 0; s < 16; s += 4) { at(s).push({ i: 'bass', n: root, len: 1 }); at(s + 2).push({ i: 'bass', n: root, len: .8, v: .6 }); at(s + 3).push({ i: 'bass', n: s === 12 ? fifth : root, len: .8, v: .6 }) } break;
      case 'bossa': [[0, root], [3, fifth], [8, fifth - 12 < root - 7 ? fifth : fifth - 12], [11, root]].forEach(([s, n]) => at(s).push({ i: 'bass', n, len: 2.5 })); break;
    }
    if (st.pd === 'hold') at(0).push({ i: 'pad', ch: chord, len: 16 });
    if (st.pd === 'stab') for (let s of (st.b === 'oompah' ? [4, 12] : [2, 6, 10, 14])) at(s).push({ i: 'stab', ch: chord, len: 1.2 });
    if (st.pd === 'arp') { let seq = [...chord, chord[1] + 12, chord[0] + 12, chord[2]]; for (let s = 0; s < 16; s += 2) at(s).push({ i: "arp", n: seq[(s / 2) % seq.length], len: 1.5 }) }
    for (let [k, pat] of Object.entries(st.d)) for (let s = 0; s < 16; s++) if (pat[s] === 'x') at(s).push({ i: k, v: s % 4 === 0 ? 1 : .75 });
    if (bar === 7 && !st.d.t) for (let s = 12; s < 16; s++) at(s).push({ i: st.d.s ? 's' : 'b', v: .5 + (s - 12) * .15 });
  }
  return { st, events, step: 60 / st.bpm / 4 };
}

// Motore
export function createMinigameMusic({ getContext, getOutput }) {
  let cur = null, bus = null, songs = new Map(), timer = null, wanted = null, noiseBuf = null, echo = null;
  function ensureBus(c, out) {
    if (bus && bus.ctx === c && bus.out === out) return bus;
    let g = c.createGain(); g.gain.value = 0; g.connect(out);
    let lead = c.createGain(); lead.connect(g);
    let delay = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2600; fb.gain.value = .32; wet.gain.value = 1;
    delay.connect(lp).connect(fb).connect(delay); lp.connect(wet).connect(g);
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); let d = noiseBuf.getChannelData(0), z = 7;
    for (let i = 0; i < d.length; i++) { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; d[i] = z / 2147483648 - 1 }
    bus = { ctx: c, out, g, lead };
    return bus;
  }
  function voice(c, dest, ins, freq, t, dur, vel, echoAmt) {
    let o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = ins.w; o.frequency.setValueAtTime(freq, t);
    if (ins.bend) { o.frequency.setValueAtTime(freq * .94, t); o.frequency.exponentialRampToValueAtTime(freq, t + .06) }
    f.type = 'lowpass'; f.frequency.value = ins.f; f.Q.value = .7;
    let peak = ins.g * vel, len = Math.max(.06, dur * ins.r), a = ins.a;
    g.gain.setValueAtTime(0, t);
    if (ins.swell) { g.gain.linearRampToValueAtTime(peak * .6, t + a); g.gain.linearRampToValueAtTime(peak, t + Math.min(len * .5, .15)) } else g.gain.linearRampToValueAtTime(peak, t + a);
    if (ins.bell) g.gain.exponentialRampToValueAtTime(.0008, t + len); else { g.gain.setValueAtTime(peak, t + Math.max(a, len - .05)); g.gain.exponentialRampToValueAtTime(.0008, t + len + .08) }
    o.connect(f).connect(g).connect(dest);
    let nodes = [o];
    if (ins.d) { let o2 = c.createOscillator(); o2.type = ins.w; o2.frequency.value = freq; o2.detune.value = ins.d; o2.connect(f); nodes.push(o2) }
    if (ins.bell) { let o3 = c.createOscillator(), g3 = c.createGain(); o3.type = 'sine'; o3.frequency.value = freq * (ins.bell === 1 ? 2.76 : 4); g3.gain.setValueAtTime(peak * .35, t); g3.gain.exponentialRampToValueAtTime(.0008, t + len * .4); o3.connect(g3).connect(dest); nodes.push(o3) }
    if (ins.v && len > .25) { let l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(ins.v, t + .25); l.connect(lg); nodes.forEach(n => lg.connect(n.detune)); nodes.push(l) }
    if (echoAmt) { let s = c.createGain(); s.gain.value = echoAmt; g.connect(s).connect(echo.delay) }
    for (let n of nodes) { n.start(t); n.stop(t + len + .15) }
  }
  function noise(c, dest, t, dur, gain, type, freq, q = 1) {
    let s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }
  function tone(c, dest, t, f0, f1, dur, gain, type = 'sine') {
    let o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + .02);
  }
  function play(c, song, e, t) {
    let dest = bus.g, st = song.st, v = e.v ?? 1, sd = song.step;
    switch (e.i) {
      case 'lead': { let ins = I[st.l]; voice(c, bus.lead, ins, hz(e.n + 12), t, e.len * sd, v, ins.e); break }
      case 'bass': voice(c, dest, { w: st.b === 'drone' ? 'sawtooth' : 'triangle', f: 700, a: .006, r: .92, g: .3 }, hz(e.n), t, e.len * sd, v); break;
      case 'pad': for (let n of e.ch) voice(c, dest, { w: st.pdw || 'triangle', f: 1100, a: .35, r: .98, g: .045, d: 6, swell: 1 }, hz(n), t, e.len * sd, 1); break;
      case 'stab': for (let n of e.ch) voice(c, dest, { w: st.pdw || 'square', f: 1800, a: .004, r: .9, g: .03 }, hz(n), t, e.len * sd, 1); break;
      case 'arp': voice(c, dest, { w: st.pdw || 'triangle', f: 2600, a: .004, r: .8, g: .045, e: .2 }, hz(e.n), t, e.len * sd, 1, .2); break;
      case 'k': tone(c, dest, t, 140, 42, .2, .55 * v); break;
      case 's': noise(c, dest, t, .14, .22 * v, 'bandpass', 1800, .8); tone(c, dest, t, 220, 160, .07, .12 * v, 'triangle'); break;
      case 'c': for (let j = 0; j < 3; j++) noise(c, dest, t + j * .012, .09, .16 * v, 'bandpass', 1300, 1.2); break;
      case 'h': noise(c, dest, t, .045, .07 * v, 'highpass', 7500); break;
      case 'sh': noise(c, dest, t, .06, .05 * v, 'bandpass', 6000, 1.5); break;
      case 't': tone(c, dest, t, 190, 90, .22, .3 * v); break;
      case 'b': tone(c, dest, t, 1150, 1050, .05, .14 * v); break;
      case 'tk': tone(c, dest, t, 2600, 2400, .025, .08 * v, 'square'); break;
    }
  }
  function tick() {
    let c = getContext?.(), out = getOutput?.();
    if (!c || !out) return;
    if (wanted && (!cur || cur.type !== wanted)) start(c, out, wanted);
    if (!wanted && cur) stop(c);
    if (!cur || c.state !== 'running') return;
    if (cur.next < c.currentTime) cur.next = c.currentTime + .06;
    let song = cur.song, sd = song.step;
    while (cur.next < c.currentTime + .18) {
      let s = cur.pos % 128, swing = s % 2 ? (song.st.sw || 0) * sd : 0;
      for (let e of song.events[s]) try { play(c, song, e, cur.next + swing) } catch { }
      cur.pos++; cur.next += sd;
    }
  }
  function start(c, out, type) {
    if (cur) stop(c, true);
    ensureBus(c, out);
    if (!songs.has(type)) songs.set(type, compose(type));
    let t = c.currentTime;
    bus.g.gain.cancelScheduledValues(t); bus.g.gain.setValueAtTime(bus.g.gain.value, t); bus.g.gain.linearRampToValueAtTime(.42, t + 1.2);
    cur = { type, song: songs.get(type), pos: 0, next: t + .1 };
  }
  function stop(c, quick) {
    if (!cur) return; cur = null;
    if (!bus) return;
    let t = c.currentTime; bus.g.gain.cancelScheduledValues(t); bus.g.gain.setValueAtTime(bus.g.gain.value, t); bus.g.gain.linearRampToValueAtTime(0, t + (quick ? .05 : .8));
    // Nuova catena per non far suonare le code della vecchia musica dentro la nuova
    let old = bus; bus = null; setTimeout(() => { try { old.g.disconnect() } catch { } }, 1000);
  }
  return {
    set(type) { wanted = type && STYLES[type] ? type : null; if (!timer) timer = setInterval(tick, 40); tick() },
    get playing() { return cur?.type || null }
  };
}
