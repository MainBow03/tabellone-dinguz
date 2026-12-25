// Star Party · Appuntamento al buio 💘
// Il destino forma le coppie tra i concorrenti, che si ritrovano a cena al ristorante "Luna Rossa" (3D, a lume di candela).
// Ogni coppia affronta le stesse prove, tutte insieme e a tempo:
//   1. Occhi negli occhi: premi quando il cuore combacia col riquadro (scintilla se lo fate perfetto in due).
//   2. Lettere anonime: arriva una lettera d'amore con gli indizi, indovina chi è l'ammiratore segreto.
//   3. Anima gemella: 4 domande, guadagni cuori se tu e il partner scegliete la stessa risposta senza parlarvi.
//   4. Lo spaghetto: tocca a raffica per risucchiare lo spaghetto e incontrarvi a metà.
//   5. Il lento: frecce a tempo sulla pista da ballo (passo perfetto in due = armonia).
//   6. Il bacio finale: ferma la barra nel cuore.
// Tra una prova e l'altra arrivano gli imprevisti (vino rovesciato, l'ex che entra, la mamma al telefono, il menu
// in fiamme, il piccione, il peperoncino, il violinista stonato, il paparazzo): premi il tasto giusto in tempo.
// Alla fine ogni coppia ha il suo finale (16 possibili) e la copertina della sua fanfic con un titolo ridicolo.
// Classifica: prima i cuori della coppia, poi i cuori personali. Con un numero dispari di concorrenti l'ultimo
// cena con l'Ammiratore Mascherato (un partner guidato dal gioco, non in classifica).
// La simulazione gira a passo fisso (50 ms), identica su ogni dispositivo (niente Math.random). I comandi viaggiano
// come quelli di Ruba Corona (crownKey / crownInputs, azione crownInput, stream Realtime 'crown').
import { wearOutfit, outfitOf } from './outfit-3d.js?v=7';

export const DATE_DT = 50;
const DT = DATE_DT;
const TOUR = 8600, GRACE = 4000, END_SHOW = 1200;
const check = (v, msg) => { if (!v) throw Error(msg) };
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++)h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 16) >>> 0 };
const unit = seed => { let h = seed >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); return ((h ^ h >>> 16) >>> 0) / 4294967296 };
const roll = (seed, a, b = 0) => unit(seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b));
const NPC = '__npc';
export const DATE_NPC = NPC;

// Tasti: 0 ←, 1 ↑, 2 ↓, 3 →. Maschera: (tasto+1) | parità<<3 (la parità cambia a ogni pressione).
export const dateValidMask = m => Number.isInteger(m) && m >= 0 && m <= 15 && (m & 7) <= 4;
const PERF = 2, GOOD = 4;

// ---------------------------------------------------------------------------------------------
// Contenuti
// ---------------------------------------------------------------------------------------------
// Imprevisti: tasto da premere scelto a caso a ogni partita.
export const DATE_QTE = {
  wine: { icon: '🍷', name: 'Vino in arrivo!', cmd: 'SCHIVA', ok: 'Schivato! Il vino finisce sul cameriere', bad: 'Vino rosso addosso!' },
  ex: { icon: '💔', name: 'Entra l’EX!', cmd: 'NASCONDITI', ok: 'Nascosto dietro il menu: l’ex non ti vede', bad: 'L’ex ti ha visto… e viene al tavolo!' },
  mom: { icon: '📞', name: 'Chiama la mamma!', cmd: 'RIFIUTA', ok: 'Chiamata rifiutata con classe', bad: 'Vivavoce: la mamma saluta tutti!' },
  candle: { icon: '🔥', name: 'Il menu prende fuoco!', cmd: 'SPEGNI', ok: 'Fiamma spenta con un soffio', bad: 'Sopracciglia bruciacchiate!' },
  pigeon: { icon: '🐦', name: 'Piccione dalla finestra!', cmd: 'SCACCIA', ok: 'Piccione scacciato', bad: 'Il piccione ti si posa in testa!' },
  chili: { icon: '🌶️', name: 'Peperoncino killer!', cmd: 'ACQUA', ok: 'Acqua fresca, salvo!', bad: 'Fumo dalle orecchie!' },
  violin: { icon: '🎻', name: 'Violinista stonato!', cmd: 'MANCIA', ok: 'Mancia data, se ne va', bad: 'Serenata stonata all’orecchio!' },
  flash: { icon: '📸', name: 'Paparazzo!', cmd: 'IN POSA', ok: 'Foto da copertina!', bad: 'Foto con la bocca piena!' }
};
const QTE_KEYS = Object.keys(DATE_QTE);

// Sospettati delle lettere anonime e i loro dettagli (3 categorie, 3 valori ciascuna).
export const DATE_SUSPECTS = [
  ['🤵', 'Gastone il cameriere'], ['👨‍🍳', 'Chef Armando'], ['🎻', 'Ugo il violinista'], ['🧛', 'Conte Vlad'], ['🤠', 'Tex il cowboy'], ['🧜', 'Marina la sirena'],
  ['🤖', 'R0-M30 il robot'], ['👽', 'Zorg l’alieno'], ['🧙', 'Mago Merlotto'], ['🐸', 'Principe Ranocchio'], ['🕺', 'Tony il ballerino'], ['🦸', 'Super Gino'],
  ['🧚', 'Fata Lillà'], ['🐻', 'Orso Bruno'], ['👻', 'Fantasmino Bu'], ['🦄', 'Lady Unicorno']
];
export const DATE_TRAITS = [
  [['🎩', 'il cilindro', 'Indosso sempre il cilindro', 'Non porto mai il cilindro'], ['🧢', 'il berretto', 'Ho un berretto sportivo', 'Odio i berretti'], ['🎀', 'il fiocco', 'Ho un fiocco in testa', 'Niente fiocchi per me']],
  [['👓', 'gli occhiali', 'Porto gli occhiali da vista', 'Ci vedo benissimo: niente occhiali'], ['🧔', 'la barba', 'Ho una barba folta', 'Niente barba per me'], ['😎', 'gli occhiali da sole', 'Porto gli occhiali da sole anche di notte', 'Gli occhiali da sole? Mai']],
  [['🌹', 'una rosa', 'Ti ho portato una rosa', 'Le rose mi fanno starnutire'], ['🍫', 'i cioccolatini', 'Adoro i cioccolatini', 'Odio il cioccolato'], ['🎸', 'la chitarra', 'Suono la chitarra sotto le finestre', 'Non so suonare la chitarra']]
];
const LETTER_OPEN = ['Stella del mio cielo,', 'A te che sei più dolce del tiramisù,', 'Cuore mio (anche se non lo sai ancora),', 'A chi mi ha rubato il cuore e la forchetta,', 'Per la persona più bella del ristorante,', 'Tesoro dal tavolo accanto,'];
const LETTER_CLOSE = ['Il tuo ammiratore segreto 💌', 'Chi ti guarda da dietro il menu 👀', 'Qualcuno che arrossisce quando passi 🌹', 'Un cuore anonimo (ma non troppo) 💘'];

// Domande di Anima gemella: [domanda, [4 risposte], pesi delle CPU].
export const DATE_QUESTIONS = [
  ['Dove andiamo in luna di miele?', ['🗼 Parigi', '🏝️ Maldive', '🏔️ Baita in montagna', '🚀 Sulla Luna'], [4, 4, 2, 3]],
  ['Il nostro primo animale?', ['🐶 Un cane', '🐱 Un gatto', '🐢 Una tartaruga', '🦖 Un dinosauro'], [4, 4, 2, 2]],
  ['Cosa ordiniamo da dividere?', ['🍕 Pizza gigante', '🍝 Spaghettone', '🍣 Sushi', '🍰 Solo dolci'], [4, 3, 3, 3]],
  ['La nostra canzone?', ['🎸 Rock', '💃 Reggaeton', '🎻 Un lento', '📺 Sigla dei cartoni'], [2, 3, 4, 3]],
  ['Il secondo appuntamento?', ['🎬 Cinema', '🎳 Bowling', '🌅 Picnic al tramonto', '🎢 Luna park'], [3, 2, 4, 3]],
  ['Chi cucina stasera?', ['👨‍🍳 Io', '🫵 Tu', '🛵 Delivery', '🔥 Bruciamo tutto'], [2, 3, 4, 2]],
  ['Regalo di San Valentino?', ['🌹 Rose rosse', '🧸 Peluche gigante', '💍 Un anello', '🧦 Calzini a cuori'], [4, 3, 2, 2]],
  ['Dove viviamo insieme?', ['🏙️ Attico in città', '🏡 Casetta col giardino', '🏰 Un castello', '🚐 In camper'], [2, 4, 3, 2]],
  ['La domenica perfetta?', ['🛋️ Divano e serie TV', '🥾 Escursione', '🛍️ Shopping', '🎮 Videogiochi'], [4, 2, 2, 3]],
  ['Quanti gatti adottiamo?', ['0️⃣ Nessuno', '1️⃣ Uno', '3️⃣ Tre', '🐈 Tutti quelli del quartiere'], [1, 3, 3, 4]],
  ['Il nostro film preferito?', ['😂 Commedia', '😱 Horror', '🦸 Supereroi', '💕 Romantico'], [3, 3, 3, 3]],
  ['Per cosa litighiamo?', ['🛏️ Il lato del letto', '📺 Il telecomando', '🍟 L’ultima patatina', '🧦 I calzini in giro'], [2, 3, 4, 3]],
  ['Vacanza d’inverno?', ['⛷️ Sci', '🌴 Caraibi', '🎅 Lapponia', '🏠 Tutti a casa'], [3, 4, 3, 2]],
  ['Il nostro ballo?', ['🕺 Disco anni ’70', '💃 Tango', '🤖 Il robot', '🦆 Il ballo del qua qua'], [3, 4, 2, 3]],
  ['La prima parola dopo il bacio?', ['😳 «Wow»', '🤭 «Ops»', '🥰 «Ancora»', '🍝 «Sapevi di ragù»'], [3, 2, 4, 3]],
  ['Il nome della nostra barca?', ['⛵ Amore Mio', '🦈 Lo Squalo', '🍝 La Carbonara', '⭐ Stella Party'], [3, 2, 3, 4]]
];

// Finali: [emoji, nome, frase, effetto 3D, titoli della fanfic]
export const DATE_ENDINGS = {
  vegas: ['💒', 'Matrimonio a Las Vegas', 'Dopo il dolce un volo per Las Vegas: sposati da un sosia di Elvis prima dell’alba.', 'fireworks', ['Sì, lo voglio (al buffet)', 'Viva gli sposi e viva il tiramisù', 'Elvis ci ha dichiarato sposi']],
  ring: ['💍', 'Anello nel tiramisù', 'Il cameriere porta il dolce: dentro c’è un anello. Il sì arriva con la bocca piena.', 'hearts', ['L’anello e il mascarpone', 'Il signore degli anelli (nel tiramisù)', 'Sposami, ma prima finisci il dolce']],
  fireworks: ['🎆', 'Bacio sotto i fuochi', 'Escono sul terrazzo e il cielo esplode di fuochi d’artificio. Coincidenza? No.', 'fireworks', ['Scintille sul terrazzo', 'Fuochi d’artificio nel cuore', 'Il botto della serata']],
  soulmates: ['🔮', 'Anime gemelle telepatiche', 'Pensano le stesse cose nello stesso momento. Anche quanto costa il conto.', 'hearts', ['Ti leggo nel pensiero', 'Due cervelli, una sola carbonara', 'Telepatia al ragù']],
  dance: ['🕺', 'Re della pista', 'Hanno ballato fino alla chiusura. Il violinista ha chiesto l’autografo.', 'disco', ['Febbre del sabato sera', 'Ballando sotto la luna rossa', 'Due passi e un pestone']],
  spaghetti: ['🍝', 'Un amore al ragù', 'Uno spaghetto, due bocche, un bacio al sugo. Il cameriere piange commosso.', 'hearts', ['Lilli, il vagabondo e il parmigiano', 'Amore al dente', 'Cinquanta sfumature di ragù']],
  vespa: ['🛵', 'Fuga d’amore in Vespa', 'L’ex entra, loro scappano dalla cucina e salgono su una Vespa rubata (al cameriere).', 'confetti', ['Vacanze romane (di corsa)', 'Fuga dall’ex in due ruote', 'Il vento tra i capelli e l’ex alle calcagna']],
  nose: ['👃', 'Bacio sul naso', 'Mira sbagliata: il bacio finisce sul naso. Ridono così tanto che ci riprovano domani.', 'hearts', ['Il naso della discordia', 'Bacio fuori bersaglio', 'Mira d’amore']],
  friends: ['🤝', 'Solo amici… per ora', 'Si salutano con una stretta di mano e un «ci sentiamo». Si scrivono dopo dieci minuti.', 'rain', ['Friendzone al chiaro di luna', 'Amici come prima (forse)', 'Il bacio mancato']],
  mom: ['📞', 'La mamma vuole conoscerti', 'La mamma ha sentito tutto in vivavoce e ha già prenotato il pranzo della domenica.', 'confetti', ['Ti presento la mamma', 'Pranzo della domenica, ore 12 in punto', 'Suocera in linea']],
  ex: ['💔', 'L’ex si siede al tavolo', 'L’ex prende una sedia e ordina per tutti. Diventano un trio inseparabile.', 'rain', ['Tre cuori e una pizza', 'L’ex colpisce ancora', 'Il terzo incomodo']],
  wine: ['🍷', 'Macchiati d’amore', 'Pieni di vino dalla testa ai piedi, si consolano a vicenda in lavanderia.', 'wine', ['Rosso come il vino, rosso come l’amore', 'Una macchia nel cuore', 'Smacchiami se ci riesci']],
  fire: ['🚒', 'Amore in fiamme', 'Il menu brucia, arrivano i pompieri. Uno dei pompieri è molto carino. Dramma.', 'fire', ['Amore in fiamme', 'Chiamate i pompieri (per il cuore)', 'Scintille, fumo e tiramisù']],
  pigeon: ['🐦', 'Il piccione Cupido', 'Il piccione non se ne va più: adesso vive con loro e porta i messaggini d’amore.', 'confetti', ['Il piccione dell’amore', 'Cupido ha le piume grigie', 'Tre è il numero perfetto (col piccione)']],
  waiter: ['🤵', 'Se ne va col cameriere', 'A fine serata Gastone il cameriere offre il dolce… e un passaggio a casa. Colpo di scena!', 'rain', ['Il cameriere mi ha rubato il cuore', 'Conto separato, cuore pure', 'Tradimento al dessert']],
  disaster: ['🌪️', 'Disastro totale', 'Vino, fiamme, piccioni, l’ex e la mamma. Una serata leggendaria: la racconteranno ai nipoti.', 'fire', ['La cena più disastrosa della storia', 'Tutto quello che poteva andare storto', 'Apocalisse a lume di candela']]
};

// ---------------------------------------------------------------------------------------------
// Programma della serata: uguale per tutti (le durate sono fisse, cambiano solo i contenuti).
// ---------------------------------------------------------------------------------------------
const planCache = new Map();
export function datePlan(seed) {
  let c = planCache.get(seed); if (c) return c;
  let t = 0, ph = [], R = (a, b) => roll(seed, a, b);
  const add = (k, len, x = {}) => { let p = { k, t0: t, t1: t + len, ...x }; ph.push(p); t += len; return p };
  // Imprevisti: vino e l'ex ci sono sempre, gli altri due a caso. Ordine casuale.
  let rest = QTE_KEYS.filter(k => k !== 'wine' && k !== 'ex'), pick = [];
  for (let i = 0; i < 2; i++) { let j = Math.floor(R(10, i) * rest.length); pick.push(rest.splice(j, 1)[0]) }
  let qk = ['wine', 'ex', ...pick];
  for (let i = qk.length - 1; i > 0; i--) { let j = Math.floor(R(20, i) * (i + 1));[qk[i], qk[j]] = [qk[j], qk[i]] }
  let qn = 0;
  const qte = () => { let p = add('qte', 66, { q: qk[qn], b: Math.floor(R(30, qn) * 4), n: qn }); p.w0 = p.t0 + 16; p.w1 = p.w0 + 34; qn++; return p };
  add('meet', 110);
  { let p = add('eyes', 196); p.a = p.t0 + 34; p.beats = []; for (let j = 0; j < 6; j++)p.beats.push({ t: p.a + 26 + j * 23 - (j > 3 ? 3 * (j - 3) : 0), j }) }
  qte();
  { // Due lettere anonime.
    let p = add('letter', 34 + 2 * 226); p.a = p.t0 + 34; p.letters = [];
    for (let l = 0; l < 2; l++) {
      let show = p.a + l * 226, sus = [], pool = DATE_SUSPECTS.map((_, i) => i);
      for (let i = 0; i < 4; i++) { let j = Math.floor(R(40 + l, i) * pool.length); sus.push(pool.splice(j, 1)[0]) }
      // Dettagli: 4 combinazioni diverse.
      let traits = [], seen = new Set();
      for (let i = 0; i < 4; i++) { let tr, k = 0; do { tr = [0, 1, 2].map(cat => Math.floor(R(50 + l * 7 + i, cat * 13 + k) * 3)); k++ } while (seen.has(tr.join()) && k < 40); seen.add(tr.join()); traits.push(tr) }
      let right = Math.floor(R(60, l) * 4), clues = [], alive = new Set([0, 1, 2, 3].filter(i => i !== right));
      // Indizi: positivi ("ho X") o negativi ("non ho Y"), scelti finché resta solo il colpevole (almeno 2, massimo 4).
      let cands = [];
      for (let cat = 0; cat < 3; cat++) { cands.push({ cat, val: traits[right][cat], pos: 1 }); for (let val = 0; val < 3; val++) if (val !== traits[right][cat]) cands.push({ cat, val, pos: 0 }) }
      const kills = c => [...alive].filter(i => c.pos ? traits[i][c.cat] !== c.val : traits[i][c.cat] === c.val);
      let guard = 0;
      while ((alive.size || clues.length < 2) && clues.length < 4 && guard++ < 20) {
        let best = null, bs = -1;
        for (let [ci, c] of cands.entries()) { if (clues.includes(c)) continue; let s = kills(c).length * 10 + (c.pos ? 9 : 0) + R(70 + l, ci + guard * 31) * 4 + (clues.some(x => x.cat === c.cat) ? -6 : 0); if (!alive.size) s = R(80 + l, ci) * 9 + (clues.some(x => x.cat === c.cat) ? -20 : 0); if (s > bs) { bs = s; best = c } }
        if (!best) break; for (let i of kills(best)) alive.delete(i); clues.push(best);
      }
      clues.sort((a, b) => a.cat - b.cat);
      p.letters.push({ show, due: show + 186, sus, traits, right, clues, open: Math.floor(R(90, l) * LETTER_OPEN.length), close: Math.floor(R(91, l) * LETTER_CLOSE.length) });
    }
  }
  qte();
  { // Anima gemella: 4 domande.
    let p = add('soul', 34 + 4 * 134); p.a = p.t0 + 34; p.qs = []; let pool = DATE_QUESTIONS.map((_, i) => i);
    for (let i = 0; i < 4; i++) { let j = Math.floor(R(100, i) * pool.length), show = p.a + i * 134; p.qs.push({ q: pool.splice(j, 1)[0], show, due: show + 104 }) }
  }
  qte();
  { let p = add('spag', 34 + 124 + 46); p.a = p.t0 + 34; p.b = p.a + 124 }
  { let p = add('dance', 34 + 30 + 12 * 20 + 30); p.a = p.t0 + 34; p.arrows = []; let prev = -1; for (let j = 0; j < 12; j++) { let d; for (let k = 0; k < 5; k++) { d = Math.floor(R(120 + j, k) * 4); if (d !== prev) break } prev = d; p.arrows.push({ t: p.a + 30 + j * 20 - (j > 7 ? (j - 7) * 2 : 0), d, j }) } }
  qte();
  { let p = add('kiss', 34 + 112 + 64); p.a = p.t0 + 34; p.b = p.a + 112 }
  add('end', 230);
  c = { ph, total: t, seed }; if (planCache.size > 6) planCache.clear(); planCache.set(seed, c);
  return c;
}
export const DATE_TICKS = datePlan(1).total;
export const DATE_MS = DATE_TICKS * DT;
export const dateKissPos = rel => { let u = ((rel % 40) + 40) % 40 / 40; return u < .5 ? u * 2 : 2 - u * 2 };
const kissGrade = d => d <= .055 ? 3 : d <= .13 ? 2 : d <= .24 ? 1 : 0;

// ---------------------------------------------------------------------------------------------
// Simulazione
// ---------------------------------------------------------------------------------------------
function ids(r) { return r.mini.dateIds || r.order }
function cpuAt(r, id, t) { if (id === NPC) return true; let sw = r.mini?.cpuSwitch?.[id]; return Number.isInteger(sw) ? t >= sw : !!r.players[id]?.cpu }
function phaseAt(P, t) { for (let p of P.ph) if (t >= p.t0 && t < p.t1) return p; return P.ph.at(-1) }
export function dateCouples(r) {
  let list = ids(r).slice(), seed = hash((r.mini.crownKey || 'x') + '|coppie');
  for (let i = list.length - 1; i > 0; i--) { let j = Math.floor(roll(seed, i) * (i + 1));[list[i], list[j]] = [list[j], list[i]] }
  let out = []; for (let i = 0; i < list.length; i += 2) out.push([list[i], list[i + 1] ?? NPC]);
  return out;
}
function initial(r) {
  let seed = hash(r.mini.crownKey || 'x'), cs = dateCouples(r);
  let s = { tick: 0, seed, end: 0, ev: [], evn: 0, players: [], couples: [] };
  cs.forEach(([a, b], ci) => {
    s.couples.push({ i: ci, a, b, total: 0, end: '', title: '' });
    for (let id of [a, b]) {
      let base = hash(String(id) + '|' + (r.players[id]?.char ?? 'npc')), ps = hash(seed + '|' + id);
      let skill = id === NPC ? .62 : clampN(r.players[id]?.cpuSkill ?? (.45 + .45 * unit(base) + .2 * (unit(ps) - .5)), .3, .97);
      s.players.push({ id, i: s.players.length, c: ci, npc: id === NPC, skill, seed: ps, prev: 0, h: 0, k: 0, gr: [], dk: 0, dg: [], lt: [-1, -1], la: [-1, -1], sa: [-1, -1, -1, -1], qa: [0, 0, 0, 0], slurp: 0, kiss: -1, kt: 0, eyesP: 0, spark: 0, letters: 0, soul: 0, qok: 0, qbad: {}, danceP: 0, sync: 0, meet: 0, stain: 0 });
    }
  });
  return s;
}
function ev(s, k, p, extra = {}) { s.ev.push({ n: ++s.evn, t: s.tick, k, id: p ? p.id : '', ...extra }); if (s.ev.length > 120) s.ev.splice(0, s.ev.length - 120) }
const partnerOf = (s, p) => s.players.find(q => q.c === p.c && q !== p);
const give = (p, n) => { p.h = Math.max(0, p.h + n) };

// Occhi negli occhi / Il lento: giudizio a tempo con la "scintilla" se entrambi fanno perfetto.
function beatJudge(s, p, ph, j, g, wrong) {
  let dance = ph.k === 'dance', arr = dance ? p.dg : p.gr;
  arr[j] = g; if (dance) p.dk = j + 1; else p.k = j + 1;
  if (g === 2) { give(p, 2); if (dance) p.danceP++; else p.eyesP++ } else if (g === 1) give(p, 1);
  ev(s, dance ? 'step' : 'beat', p, { g, j, wrong: wrong ? 1 : 0 });
  let q = partnerOf(s, p), qa = q && (dance ? q.dg : q.gr);
  if (q && qa[j] !== undefined && g === 2 && qa[j] === 2) { give(p, 1); give(q, 1); if (dance) { p.sync++; q.sync++ } else { p.spark++; q.spark++ } ev(s, dance ? 'sync' : 'spark', p, { j, with: q.id }) }
}
function cpuBeat(s, p, ph, j) {
  let u = roll(p.seed, ph.k === 'dance' ? 300 + j : 200 + j), sk = p.skill, miss = .04 + (1 - sk) * .16, perf = .32 + sk * .55;
  beatJudge(s, p, ph, j, u < miss ? 0 : u < miss + perf * (1 - miss) ? 2 : 1, 0);
}
function simPress(s, p, ph, b) {
  let t = s.tick;
  if (ph.k === 'eyes' || ph.k === 'dance') {
    let list = ph.k === 'eyes' ? ph.beats : ph.arrows, j = ph.k === 'eyes' ? p.k : p.dk, q = list[j];
    if (q && t >= q.t - GOOD) { let d = Math.abs(t - q.t), right = ph.k === 'eyes' || b === q.d; beatJudge(s, p, ph, j, !right ? 0 : d <= PERF ? 2 : 1, !right) }
  } else if (ph.k === 'letter') {
    for (let [l, L] of ph.letters.entries()) if (t >= L.show + 20 && t <= L.due && p.la[l] < 0) { p.la[l] = b; p.lt[l] = t; ev(s, 'pick', p, { l, b }) }
  } else if (ph.k === 'soul') {
    for (let [i, Q] of ph.qs.entries()) if (t >= Q.show + 14 && t <= Q.due) { p.sa[i] = b; ev(s, 'ans', p, { i, b }) }
  } else if (ph.k === 'qte') {
    if (t >= ph.w0 && t <= ph.w1 && !p.qa[ph.n]) qteJudge(s, p, ph, b === ph.b, t);
  } else if (ph.k === 'spag') {
    if (t >= ph.a && t < ph.b) p.slurp++;
  } else if (ph.k === 'kiss') {
    if (t >= ph.a && t < ph.b && p.kiss < 0) kissJudge(s, p, ph, t);
  }
}
function qteJudge(s, p, ph, ok, t) {
  p.qa[ph.n] = ok ? 1 : 2;
  if (ok) { p.qok++; give(p, 2) } else { p.qbad[ph.q] = (p.qbad[ph.q] || 0) + 1; give(p, -1); if (ph.q === 'wine') p.stain = 1 }
  ev(s, 'qte', p, { ok: ok ? 1 : 0, q: ph.q, rt: t - ph.w0 });
}
function kissJudge(s, p, ph, t) {
  let d = Math.abs(dateKissPos(t - ph.a) - .5), g = kissGrade(d); p.kiss = g; p.kt = t;
  give(p, [0, 1, 3, 6][g]); ev(s, 'kiss', p, { g });
}
function step(r, s, maps) {
  s.tick++;
  let t = s.tick, P = datePlan(s.seed), ph = phaseAt(P, t);
  for (let p of s.players) {
    if (cpuAt(r, p.id, t)) cpuStep(s, p, ph, t);
    else {
      let m = maps.get(p.id)?.get(t);
      if (m !== undefined && m !== p.prev) { p.prev = m; if (m & 7) simPress(s, p, ph, (m & 7) - 1) }
    }
    // Ritardi: battiti e frecce saltati, imprevisti non presi.
    if (ph.k === 'eyes') while (p.k < ph.beats.length && t > ph.beats[p.k].t + GOOD) beatJudge(s, p, ph, p.k, 0, 0);
    if (ph.k === 'dance') while (p.dk < ph.arrows.length && t > ph.arrows[p.dk].t + GOOD) beatJudge(s, p, ph, p.dk, 0, 0);
    if (ph.k === 'qte' && t === ph.w1 + 1 && !p.qa[ph.n]) qteJudge(s, p, ph, false, t);
    if (ph.k === 'kiss' && t === ph.b && p.kiss < 0) { p.kiss = 0; p.kt = t; ev(s, 'kiss', p, { g: 0, late: 1 }) }
  }
  // Risultati di coppia a fine finestra.
  if (ph.k === 'letter') for (let [l, L] of ph.letters.entries()) if (t === L.due + 1) for (let p of s.players) {
    let ok = p.la[l] === L.right; if (ok) { p.letters++; give(p, 4 + (p.lt[l] - L.show <= 100 ? 2 : 0)) }
    ev(s, 'letter', p, { l, ok: ok ? 1 : 0, b: p.la[l] });
  }
  if (ph.k === 'soul') for (let [i, Q] of ph.qs.entries()) if (t === Q.due + 1) for (let c of s.couples) {
    let a = s.players.find(p => p.id === c.a), b = s.players.find(p => p.id === c.b), same = a.sa[i] >= 0 && a.sa[i] === b.sa[i];
    if (same) { give(a, 3); give(b, 3); a.soul++; b.soul++ }
    ev(s, 'soul', a, { i, same: same ? 1 : 0, with: b.id, x: a.sa[i], y: b.sa[i] });
  }
  if (ph.k === 'spag' && t === ph.b) for (let c of s.couples) {
    let a = s.players.find(p => p.id === c.a), b = s.players.find(p => p.id === c.b), met = a.slurp + b.slurp >= 64;
    for (let p of [a, b]) { give(p, Math.min(4, Math.floor(p.slurp / 9))); if (met) { give(p, 3); p.meet = 1 } }
    ev(s, 'spag', a, { met: met ? 1 : 0, with: b.id, sa: a.slurp, sb: b.slurp });
  }
  if (ph.k === 'kiss' && t === ph.b + 1) for (let c of s.couples) {
    let a = s.players.find(p => p.id === c.a), b = s.players.find(p => p.id === c.b), both = a.kiss >= 2 && b.kiss >= 2;
    if (both) { give(a, 3); give(b, 3) }
    ev(s, 'smack', a, { with: b.id, ga: a.kiss, gb: b.kiss, both: both ? 1 : 0 });
  }
  if (ph.k === 'end' && t === ph.t0) endings(s);
  if (t >= P.total) finish(s);
}
function cpuStep(s, p, ph, t) {
  let sk = p.skill, R = (a, b = 0) => roll(p.seed, a, b);
  if (ph.k === 'eyes') { let q = ph.beats[p.k]; if (q && q.t + Math.floor(R(400, p.k) * 3) - 1 <= t) cpuBeat(s, p, ph, p.k) }
  else if (ph.k === 'dance') { let q = ph.arrows[p.dk]; if (q && q.t + Math.floor(R(410, p.dk) * 3) - 1 <= t) cpuBeat(s, p, ph, p.dk) }
  else if (ph.k === 'letter') {
    for (let [l, L] of ph.letters.entries()) if (p.la[l] < 0 && t === L.show + 50 + Math.floor(R(420, l) * (120 - sk * 60))) {
      let ok = R(430, l) < .3 + .55 * sk, b = ok ? L.right : (L.right + 1 + Math.floor(R(440, l) * 3)) % 4; p.la[l] = b; p.lt[l] = t; ev(s, 'pick', p, { l, b });
    }
  } else if (ph.k === 'soul') {
    for (let [i, Q] of ph.qs.entries()) if (t === Q.show + 26 + Math.floor(R(450, i) * 50)) {
      let q = partnerOf(s, p), w = DATE_QUESTIONS[Q.q][2], pick;
      // A volte "legge nel pensiero" del partner (se ha già scelto), altrimenti sceglie per gusto.
      if (q && q.sa[i] >= 0 && R(460, i) < .55 + .35 * sk) pick = q.sa[i];
      else { let tot = w.reduce((a, b) => a + b, 0), u = R(470, i) * tot; pick = 0; while (pick < 3 && u >= w[pick]) { u -= w[pick]; pick++ } }
      p.sa[i] = pick; ev(s, 'ans', p, { i, b: pick });
    }
  } else if (ph.k === 'qte') {
    if (!p.qa[ph.n] && t === ph.w0 + 9 + Math.floor(R(480, ph.n) * (16 - sk * 6))) qteJudge(s, p, ph, R(490, ph.n) < .5 + .4 * sk, t);
  } else if (ph.k === 'spag') {
    if (t >= ph.a && t < ph.b && R(500, t) < .26 + .22 * sk) p.slurp++;
  } else if (ph.k === 'kiss') {
    if (p.kiss < 0) {
      let n = 1 + Math.floor(R(510) * 2), err = R(520) < .25 + .55 * sk ? 0 : R(530) < .6 ? (R(540) < .5 ? -2 : 2) : (R(550) < .5 ? -4 : 4);
      if (t === ph.a + 10 + n * 20 + err) kissJudge(s, p, ph, t);
    }
  }
}
// Il finale di ogni coppia, scelto dalla serata che hanno avuto.
function endings(s) {
  let P = datePlan(s.seed);
  for (let c of s.couples) {
    let a = s.players.find(p => p.id === c.a), b = s.players.find(p => p.id === c.b), H = a.h + b.h; c.total = H;
    let bad = k => (a.qbad[k] || 0) + (b.qbad[k] || 0), kissBoth = a.kiss >= 2 && b.kiss >= 2, kissOne = (a.kiss >= 2) !== (b.kiss >= 2), totBad = QTE_KEYS.reduce((n, k) => n + bad(k), 0);
    let gap = Math.abs(a.h - b.h), soul = a.soul, sync = a.sync, R = x => roll(s.seed, 700 + c.i, x);
    let opts = [];
    if (totBad >= 6 || H < 92) opts.push(['disaster', 9]);
    if (kissBoth && H >= 158) opts.push(['vegas', 10]);
    if (kissBoth && soul >= 3 && H >= 140) opts.push(['ring', 7.2]);
    if (soul === 4) opts.push(['soulmates', 8]);
    if (bad('ex') === 2) opts.push(['ex', 7.5]);
    if (bad('ex') === 1 && (a.kiss >= 2 || b.kiss >= 2)) opts.push(['vespa', 7]);
    if (sync >= 6) opts.push(['dance', 6.8]);
    if (a.meet && kissBoth) opts.push(['spaghetti', 6.5]);
    if (bad('candle') >= 1) opts.push(['fire', 6 + bad('candle')]);
    if (bad('wine') === 2) opts.push(['wine', 6.6]);
    if (bad('mom') >= 1) opts.push(['mom', 5.8]);
    if (bad('pigeon') >= 1) opts.push(['pigeon', 5.7]);
    if (gap >= 22 && !kissBoth) opts.push(['waiter', 6.2]);
    if (kissBoth) opts.push(['fireworks', 6.9]);
    if (a.meet) opts.push(['spaghetti', 4.2]);
    if (kissOne) opts.push(['nose', 5.2]);
    if (bad('wine') === 1) opts.push(['wine', 4]);
    opts.push(['friends', 3]);
    // Un pizzico di caso tra i finali possibili, così la stessa serata non finisce sempre uguale.
    opts = opts.map(([k, w], i) => [k, w + R(i) * 1.6]).sort((x, y) => y[1] - x[1]);
    c.end = opts[0][0];
    let E = DATE_ENDINGS[c.end]; c.title = E[4][Math.floor(R(99) * E[4].length)];
    c.stars = clampN(Math.round((H - 50) / 28) + (kissBoth ? 1 : 0), 1, 5);
    ev(s, 'ending', a, { c: c.i, end: c.end });
  }
  void P;
}
function finish(s) { if (s.end) return; s.end = s.tick; for (let c of s.couples) if (!c.end) c.total = s.players.filter(p => p.c === c.i).reduce((n, p) => n + p.h, 0); let w = rowsOf(s)[0]; ev(s, 'win', null, { win: w?.id || '' }) }
function coupleTotal(s, p) { return s.players.filter(q => q.c === p.c).reduce((n, q) => n + q.h, 0) }
function rank(s) {
  return s.players.filter(p => !p.npc).sort((a, b) => coupleTotal(s, b) - coupleTotal(s, a) || b.h - a.h || b.kiss - a.kiss || a.i - b.i);
}

// Cache con riavvolgimento: quando arrivano comandi in ritardo si riparte dall'ultimo salvataggio valido.
const caches = new Map();
const clone = s => typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s));
export function dateSim(r, now, extraId = '', extra = []) {
  let m = r.mini, tick = Math.max(0, Math.min(DATE_TICKS, Math.floor((now - m.startsAt) / DT)));
  let all = { ...(m.crownInputs || {}) };
  if (extraId && extra.length) { let mp = new Map((all[extraId] || []).map(v => [v.tick, v.mask])); for (let v of extra) if (!mp.has(v.tick)) mp.set(v.tick, v.mask); all[extraId] = [...mp].sort((a, b) => a[0] - b[0]).map(([tick, mask]) => ({ tick, mask })) }
  let key = m.crownKey + '|' + extraId + '|' + JSON.stringify(m.cpuSwitch || {}), sig = Object.entries(all).map(([id, a]) => id + ':' + a.length + ':' + (a.at(-1)?.tick || 0) + ':' + (a.at(-1)?.mask ?? '')).join('|');
  let c = caches.get(key);
  if (!c || c.sig !== sig || c.sim.tick > tick) {
    let maps = new Map(Object.entries(all).map(([id, a]) => [id, new Map(a.map(v => [v.tick, v.mask]))]));
    let from = Infinity;
    if (c) {
      if (c.sim.tick > tick) from = tick + 1;
      for (let [id, b] of maps) { let a = c.maps.get(id) || new Map(); if (a.size === b.size) continue; for (let [t, v] of b) if (t <= c.sim.tick && a.get(t) !== v) from = Math.min(from, t) }
    }
    let sim, cps = c?.cps || [];
    if (!c) sim = initial(r);
    else if (from === Infinity) sim = c.sim;
    else { cps = cps.filter(v => v.tick < from && v.tick <= tick); sim = cps.length ? clone(cps.at(-1).state) : initial(r) }
    c = { sig, maps, sim, cps };
    if (caches.size > 6) caches.clear(); caches.set(key, c);
  }
  while (c.sim.tick < tick && !c.sim.end) {
    step(r, c.sim, c.maps);
    if (c.sim.tick % 10 === 0) { c.cps.push({ tick: c.sim.tick, state: clone(c.sim) }); if (c.cps.length > 40) c.cps.splice(0, c.cps.length - 40) }
  }
  return c.sim;
}
export function dateClearCache() { caches.clear() }

// ---------------------------------------------------------------------------------------------
// Logica condivisa della stanza (stage crownPlay / crownRecap come Ruba Corona)
// ---------------------------------------------------------------------------------------------
export function dateStart(r, now) {
  check(r.order.length >= 2, 'Servono almeno due concorrenti.');
  let m = r.mini; m.stage = 'crownPlay'; m.parallelInputs = false;
  m.crownKey = r.code + ':' + r.round + ':' + m.seed + ':' + now; m.dateIds = r.order.slice(0, 8);
  m.tourAt = now; m.startsAt = now + TOUR + (r.code === 'LOCALE' ? 2500 : 5000);
  // Solo per i test in locale: #adskip=SECONDI salta avanti nella serata.
  let skip = r.code === 'LOCALE' && typeof location !== 'undefined' && /adskip=(\d+)/.exec(location.hash); if (skip) m.startsAt -= TOUR + 2500 + Number(skip[1]) * 1000;
  m.deadline = m.startsAt + DATE_MS;
  m.crownInputs = Object.fromEntries(m.dateIds.filter(id => !r.players[id].cpu).map(id => [id, []]));
}
export function dateInput(r, actor, a, now) {
  let m = r.mini;
  check(r.phase === 'mini' && m?.type === 'date' && m.stage === 'crownPlay' && ids(r).includes(actor) && !r.players[actor]?.cpu && a.key === m.crownKey && now >= m.startsAt && now <= m.deadline + GRACE && Array.isArray(a.inputs) && a.inputs.length <= 96, 'Comandi non validi.');
  let limit = Math.min(DATE_TICKS, Math.floor((now - m.startsAt) / DT) + 8), map = new Map((m.crownInputs[actor] || []).map(v => [v.tick, v.mask]));
  for (let v of a.inputs) { check(Number.isInteger(v.tick) && v.tick >= 1 && v.tick <= limit && dateValidMask(v.mask), 'Comando non valido.'); if (!map.has(v.tick)) map.set(v.tick, v.mask) }
  m.crownInputs[actor] = [...map].sort((x, y) => x[0] - y[0]).map(([tick, mask]) => ({ tick, mask }));
}
function rowsOf(s) {
  return rank(s).map((p, i) => {
    let q = partnerOf(s, p), c = s.couples[p.c];
    return { id: p.id, place: i + 1, score: p.h, couple: coupleTotal(s, p), partner: q?.npc ? '' : q?.id || '', npc: q?.npc ? 1 : 0, ending: c?.end || '', title: c?.title || '', kiss: Math.max(0, p.kiss), soul: p.soul, letters: p.letters, spark: p.spark, sync: p.sync, qok: p.qok, meet: p.meet };
  });
}
export function dateRows(r, now) { let m = r.mini; return rowsOf(dateSim(r, Math.min(now, m.deadline))) }
export function dateComplete(r, now) {
  let m = r.mini;
  if (r.phase !== 'mini' || m?.type !== 'date' || m.stage !== 'crownPlay' || now < m.startsAt) return false;
  if (now >= m.deadline + END_SHOW) return true;
  let s = dateSim(r, Math.min(now, m.deadline));
  return !!s.end && now >= m.startsAt + s.end * DT + END_SHOW;
}
export function dateDetail(x) { let E = DATE_ENDINGS[x.ending]; return '💘 ' + (x.score || 0) + ' cuori · coppia ' + (x.couple || 0) + (E ? ' · ' + E[0] + ' ' + E[1] : '') }
export const __dateTest = { initial, step, rowsOf, datePlan, phaseAt, endings };


// =============================================================================================
// Vista 3D (three.js): il ristorante "Luna Rossa" a lume di candela, con pista da ballo al centro.
// =============================================================================================
let view = null;
const MOBILE = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || innerWidth < 760);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYB = { ArrowLeft: 0, KeyA: 0, Digit1: 0, Numpad1: 0, ArrowUp: 1, KeyW: 1, Digit2: 1, Numpad2: 1, ArrowDown: 2, KeyS: 2, Digit3: 2, Numpad3: 2, ArrowRight: 3, KeyD: 3, Digit4: 3, Numpad4: 3, Space: 1, Enter: 1 };
const ARROW_SVG = ['M8 50 L46 18 L46 36 L92 36 L92 64 L46 64 L46 82 Z', 'M50 8 L82 46 L64 46 L64 92 L36 92 L36 46 L18 46 Z', 'M50 92 L82 54 L64 54 L64 8 L36 8 L36 54 L18 54 Z', 'M92 50 L54 18 L54 36 L8 36 L8 64 L54 64 L54 82 Z'];
const arrowSvg = d => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${ARROW_SVG[d]}"/></svg>`;
const HEART_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 88 C20 66 6 50 6 31 C6 16 18 6 31 6 C40 6 46 11 50 18 C54 11 60 6 69 6 C82 6 94 16 94 31 C94 50 80 66 50 88Z"/></svg>';
const BTN_COLORS = ['#ff6fae', '#5fe08a', '#5ab8ff', '#ffd23a'];
const LETTERS = ['A', 'B', 'C', 'D'];
const PHASE_INFO = {
  meet: ['💘', 'Il destino ha scelto', 'Ecco le coppie della serata'],
  eyes: ['👀', 'Occhi negli occhi', 'Premi quando il cuore combacia col riquadro. Perfetto in due = SCINTILLA!'],
  letter: ['💌', 'Lettere anonime', 'Leggi gli indizi e scegli chi ti ha scritto. Prima rispondi, più cuori!'],
  soul: ['🔮', 'Anima gemella', 'Scegli la stessa risposta del tuo partner, senza parlarvi!'],
  spag: ['🍝', 'Lo spaghetto', 'Tocca a raffica per risucchiare: incontratevi a metà!'],
  dance: ['💃', 'Il lento', 'Premi la freccia a tempo. Passo perfetto in due = ARMONIA!'],
  kiss: ['💋', 'Il bacio finale', 'Ferma la barra dentro il cuore!'],
  qte: ['⚠️', 'Imprevisto!', 'Premi il tasto giusto, svelto!'],
  end: ['📖', 'La vostra fanfic', 'Ecco come finisce la serata…']
};
const PHASE_NO = { eyes: 1, letter: 2, soul: 3, spag: 4, dance: 5, kiss: 6 };
const shipName = (a, b) => { let cl = n => String(n || '').replace(/^CPU\s+/i, '').replace(/[^\p{L}]/gu, ''), x = cl(a), y = cl(b); if (!x || !y) return ''; let s = x.slice(0, Math.max(2, Math.ceil(x.length / 2))) + y.slice(Math.floor(y.length / 2)).toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() };

const css = `
.ad-wrap{max-width:1500px;margin:0 auto;padding:4px 8px 14px;color:#fff}
.ad-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 4px 8px}
.ad-head h1{margin:2px 0 0;font-size:clamp(1.8rem,4vw,3.1rem);line-height:1;font-weight:1000;background:linear-gradient(180deg,#fff,#ffc2dc 55%,#ff5a9a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #3a0a24)}
.ad-head h1 em{font-style:normal;background:linear-gradient(180deg,#fff,#ffe98a 50%,#ffb02a);-webkit-background-clip:text;background-clip:text}
.ad-head p{margin:4px 0 0;opacity:.92;font-size:.9rem}.ad-head p b{color:#ffd0e4}
.ad-clock{text-align:right;background:linear-gradient(180deg,#4a1030e6,#1a0814e6);border:1px solid #ff9ac688;border-radius:16px;padding:6px 14px}
.ad-clock small{display:block;font-size:.6rem;letter-spacing:.18em;opacity:.75}.ad-clock b{font:900 1.45rem ui-monospace,Menlo,monospace;color:#ffc2dc}
.ad-stage{position:relative;height:clamp(440px,calc(100svh - 140px),880px);border-radius:24px;overflow:hidden;background:radial-gradient(circle at 50% 30%,#5a1838,#12040c);border:3px solid #ffd6e8;box-shadow:0 0 0 5px #3a0a24,0 18px 60px #0009;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;isolation:isolate;font-family:inherit}
.ad-stage>canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
.ad-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden}
.ad-tag{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.ad-pic{position:relative;width:38px;height:38px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 30%,#fff,var(--ink,#fff) 75%);border:3px solid var(--ink,#fff);box-shadow:0 3px 10px rgba(0,0,0,.4);display:grid;place-items:center;font-size:1.2rem}
.ad-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center top;background:rgba(255,255,255,.85)}
.ad-tag.me .ad-pic{width:46px;height:46px;box-shadow:0 0 0 2px #fff,0 4px 14px rgba(0,0,0,.5)}
.ad-name{padding:2px 9px 3px;border-radius:999px;font-size:.68rem;font-weight:900;white-space:nowrap;color:#fff;background:rgba(40,8,24,.82);border:2px solid var(--ink,#fff);text-shadow:0 1px 2px #000}
.ad-tag.me .ad-name{background:var(--ink,#fff);color:#2a0818;text-shadow:none}
.ad-name i{font-style:normal;margin-left:4px}
.ad-bub{position:absolute;bottom:calc(100% + 2px);left:50%;transform:translateX(-50%);font-size:1.7rem;filter:drop-shadow(0 3px 3px #0008);animation:ad-bob .5s ease-in-out infinite alternate;display:none}
.ad-tag.bub .ad-bub{display:block}
@keyframes ad-bob{to{transform:translate(-50%,-6px) rotate(8deg)}}
.ad-av{flex:none;width:26px;height:26px;border-radius:50%;overflow:hidden;display:inline-grid;place-items:center;vertical-align:middle;background:radial-gradient(circle at 40% 30%,#fff,var(--ink,#fff) 80%);border:2px solid var(--ink,#fff);font-size:.85rem}
.ad-av img{width:100%;height:100%;object-fit:contain;object-position:center top}
.ad-top{position:absolute;z-index:5;top:10px;left:10px;display:flex;gap:8px;align-items:stretch;pointer-events:none;flex-wrap:wrap;max-width:30%}
.ad-chip{display:grid;place-items:center;min-width:64px;padding:5px 11px;border-radius:14px;background:rgba(40,8,24,.74);backdrop-filter:blur(6px);border:1px solid rgba(255,190,220,.4);box-shadow:0 4px 14px rgba(0,0,0,.3)}
.ad-chip b{font-size:1.25rem;line-height:1;color:#ffd0e4;font-variant-numeric:tabular-nums}
.ad-chip small{font-size:.52rem;letter-spacing:.12em;opacity:.85;margin-top:2px}
.ad-chip.pop{animation:ad-pop .35s}
@keyframes ad-pop{40%{transform:scale(1.22)}}
.ad-couple{position:absolute;z-index:5;left:50%;top:10px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:linear-gradient(180deg,rgba(90,16,52,.9),rgba(40,8,24,.9));border:2px solid #ff9ac6;box-shadow:0 6px 20px #0008;pointer-events:none;white-space:nowrap;max-width:46%}
.ad-couple b{font-size:.86rem;overflow:hidden;text-overflow:ellipsis;max-width:120px}
.ad-couple .ad-hrt{font-size:1.1rem;animation:ad-beat 1s infinite}
.ad-couple small{display:block;font-size:.6rem;color:#ffc2dc;letter-spacing:.08em}
.ad-couple .ad-ph{display:flex;flex-direction:column;align-items:center;margin-left:6px;padding-left:10px;border-left:1px solid #ff9ac666}
.ad-couple .ad-ph em{font-style:normal;font-weight:1000;font-size:.8rem}
@keyframes ad-beat{0%,100%{transform:scale(1)}15%{transform:scale(1.3)}30%{transform:scale(1)}45%{transform:scale(1.18)}}
.ad-board{position:absolute;z-index:4;right:10px;top:10px;display:flex;flex-direction:column;gap:4px;pointer-events:none;width:min(230px,22%)}
.ad-board div{display:flex;align-items:center;gap:4px;padding:4px 8px;border-radius:12px;background:rgba(40,8,24,.7);border:1px solid #ff9ac644;font-size:.7rem;font-weight:900}
.ad-board div.me{border-color:#ffd0e4;background:rgba(120,20,70,.8)}
.ad-board div .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ad-board div b{color:#ffd0e4;font-variant-numeric:tabular-nums}
.ad-board .ad-av{width:20px;height:20px;border-width:1px}
.ad-title{position:absolute;z-index:8;left:50%;top:36%;transform:translate(-50%,-50%);display:none;pointer-events:none;text-align:center;padding:14px 26px 16px;border-radius:24px;background:linear-gradient(180deg,#fff2f8,#ffc2dc);color:#4a0a2a;box-shadow:0 0 0 4px #ff5a9a,0 20px 50px #000a;min-width:min(420px,84%);animation:ad-in .45s cubic-bezier(.2,1.5,.4,1)}
.ad-title small{display:block;font-weight:1000;letter-spacing:.2em;font-size:.66rem;color:#c2185b}
.ad-title h2{margin:2px 0;font-size:clamp(1.5rem,5vw,2.6rem);font-weight:1000;line-height:1.05}
.ad-title p{margin:4px 0 0;font-weight:800;font-size:.9rem}
.ad-title.qte{background:linear-gradient(180deg,#fff6e0,#ffb35a);color:#4a1a00;box-shadow:0 0 0 4px #ff6a00,0 20px 50px #000a}
@keyframes ad-in{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.ad-box{position:absolute;z-index:6;left:50%;bottom:calc(var(--keysH,0px) + 18px);transform:translateX(-50%);display:none;align-items:center;gap:12px;pointer-events:none}
.ad-frame{position:relative;width:var(--bs,118px);height:var(--bs,118px);border-radius:28px;background:rgba(40,8,24,.8);border:4px solid #fff;box-shadow:0 0 0 3px #3a0a24,0 10px 30px #0007;display:grid;place-items:center;overflow:visible}
.ad-frame.perfect{border-color:#ffe35a;box-shadow:0 0 0 3px #3a0a24,0 0 28px #ffe35a}
.ad-frame.good{border-color:#7dff8a}.ad-frame.bad{border-color:#ff5a5a;animation:ad-shake .25s}
@keyframes ad-shake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.ad-icon{width:70%;height:70%;display:grid;place-items:center;fill:var(--dc,#ff5a9a);filter:drop-shadow(0 3px 0 #0006);font-size:3.2rem;line-height:1}
.ad-icon svg{width:100%;height:100%;display:block}
.ad-ring{position:absolute;inset:-4px;border-radius:30px;border:5px solid #ff7ab0;box-shadow:0 0 12px #ff7ab0;opacity:0;pointer-events:none}
.ad-judge{position:absolute;left:50%;bottom:calc(100% + 14px);transform:translateX(-50%);font-weight:1000;font-size:clamp(1.2rem,3.4vw,2rem);white-space:nowrap;color:#fff;text-shadow:0 3px 0 #3a0a24,0 0 14px #000a;opacity:0}
.ad-judge.on{animation:ad-jpop .7s ease-out}.ad-judge small{display:block;font-size:.55em;color:#ffd0e4;letter-spacing:.04em}
.ad-judge.g2{color:#ffe35a}.ad-judge.g1{color:#7dff8a}.ad-judge.g0{color:#ff8a8a}.ad-judge.g3{color:#ff7ab0}
@keyframes ad-jpop{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}15%{opacity:1;transform:translate(-50%,0) scale(1.12)}70%{opacity:1;transform:translate(-50%,-6px) scale(1)}100%{opacity:0;transform:translate(-50%,-14px)}}
.ad-qte{display:none;flex-direction:column;align-items:center;gap:6px}
.ad-qte b{font-size:1.1rem;font-weight:1000;padding:4px 14px;border-radius:999px;background:#ff6a00;box-shadow:0 4px 0 #7a2a00;white-space:nowrap}
.ad-qte i{display:block;width:150px;height:8px;border-radius:9px;background:#0006;overflow:hidden}
.ad-qte i u{display:block;height:100%;background:linear-gradient(90deg,#ffe35a,#ff6a00);transform-origin:left}
.ad-box.isqte .ad-qte{display:flex}
.ad-keys,.ad-tapw,.ad-choices{position:absolute;z-index:7;left:10px;right:10px;bottom:10px;display:none}
.ad-keys{grid-template-columns:1fr 1fr 14px 1fr 1fr;gap:10px}.ad-keys .ad-key:nth-child(3){grid-column:4}.ad-keys .ad-key:nth-child(4){grid-column:5}
.ad-stage[data-ctl=keys] .ad-keys{display:grid}.ad-stage[data-ctl=tap] .ad-tapw{display:flex}.ad-stage[data-ctl=choices] .ad-choices{display:grid}
.ad-key{height:84px;border-radius:20px!important;border:3px solid var(--dc,#fff);background:linear-gradient(180deg,color-mix(in srgb,var(--dc,#8a3a5a) 55%,#3a0a24),#2a0818);box-shadow:0 6px 0 #1a0410,0 10px 20px #0006;display:grid;place-items:center;padding:0;fill:#fff;touch-action:none;-webkit-tap-highlight-color:transparent;cursor:pointer}
.ad-key svg{width:44px;height:44px}
.ad-key,.ad-tap,.ad-ch{position:relative;overflow:visible;transition:transform .06s,filter .06s}
.ad-key::after,.ad-tap::after,.ad-ch::after{content:'';position:absolute;inset:-3px;border-radius:inherit;border:3px solid #fff;opacity:0;pointer-events:none}
.ad-key.hit::after,.ad-tap.hit::after,.ad-ch.hit::after{animation:ad-ripple .35s ease-out}
@keyframes ad-ripple{0%{opacity:.95;transform:scale(.92)}100%{opacity:0;transform:scale(1.22)}}
.ad-key.on,.ad-tap.on,.ad-ch.on{filter:brightness(1.35) saturate(1.2)}.ad-ch.on{transform:translateY(3px) scale(.97)}
.ad-key.on,.ad-key.want{background:var(--dc,#ffe98a);fill:#2a0818}.ad-key.on{transform:translateY(4px);box-shadow:0 2px 0 #1a0410}
.ad-key.want{animation:ad-want .3s infinite alternate}
@keyframes ad-want{to{box-shadow:0 6px 0 #1a0410,0 0 26px var(--dc)}}
.ad-tapw{justify-content:center}
.ad-tap{width:min(360px,80%);height:86px;border-radius:999px!important;border:4px solid #fff;background:linear-gradient(180deg,#ff8ac0,#e0306f);box-shadow:0 7px 0 #7a1038,0 12px 26px #0007;color:#fff;font:inherit;font-size:1.35rem;font-weight:1000;letter-spacing:.06em;display:flex;align-items:center;justify-content:center;gap:10px;touch-action:none;-webkit-tap-highlight-color:transparent;cursor:pointer;text-shadow:0 2px 0 #7a1038}
.ad-tap svg{width:34px;height:34px;fill:#fff}
.ad-tap.on{transform:translateY(5px);box-shadow:0 2px 0 #7a1038}
.ad-tap span{white-space:nowrap}@media(max-width:620px){.ad-tap{font-size:1.1rem}}
.ad-choices{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;max-width:760px;margin:0 auto}
.ad-ch{position:relative;min-width:0;min-height:66px;border-radius:18px!important;border:3px solid var(--dc,#fff);background:linear-gradient(180deg,rgba(255,255,255,.96),color-mix(in srgb,var(--dc) 30%,#fff));color:#2a0818;font:inherit;font-weight:900;font-size:.95rem;display:flex;align-items:center;gap:8px;padding:6px 10px 6px 8px;text-align:left;box-shadow:0 5px 0 color-mix(in srgb,var(--dc) 60%,#000),0 10px 18px #0006;touch-action:manipulation;-webkit-tap-highlight-color:transparent;cursor:pointer}
.ad-ch .k{flex:none;width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:var(--dc);fill:#2a0818}
.ad-ch .k svg{width:20px;height:20px}
.ad-ch .t{flex:1;min-width:0;line-height:1.15;overflow-wrap:normal;word-break:normal;hyphens:manual}
.ad-ch .t small{display:block;font-size:.72rem;opacity:.8;font-weight:800}
.ad-ch .e{font-size:2rem;line-height:1}
.ad-ch .tr{display:flex!important;gap:4px;margin-top:3px;font-size:1.25rem;white-space:nowrap;opacity:1!important}.ad-ch .tr span{display:grid;place-items:center;width:1.55em;height:1.55em;border-radius:9px;background:#fff;box-shadow:inset 0 0 0 2px #2a081822}.ad-ch .tr span.ok{background:#8ff0a4;box-shadow:inset 0 0 0 2px #0c3d1a}
.ad-letter .how{margin-top:6px;padding:5px 10px;border-radius:12px;background:#fff3;font:800 .82rem system-ui,sans-serif;color:#6a2a12;text-align:center}
.ad-letter ul li{list-style:none;margin-left:-14px}
.ad-ch .who{position:absolute;right:-6px;top:-10px;display:flex;gap:2px}
.ad-ch .who .ad-av{width:24px;height:24px}
.ad-ch.sel{outline:4px solid #fff;outline-offset:2px;transform:translateY(2px)}
.ad-ch.right{background:linear-gradient(180deg,#e9ffe9,#8ff0a4)}.ad-ch.wrong{background:linear-gradient(180deg,#ffe6e6,#ff9a9a);opacity:.85}.ad-ch.dim{opacity:.45}
.ad-ch.match{background:linear-gradient(180deg,#fff0f8,#ff9ac6);animation:ad-pop .4s}
.ad-panel{position:absolute;z-index:6;left:50%;transform:translateX(-50%);display:none;pointer-events:none}
.ad-letter{top:62px;width:min(560px,92%);padding:12px 18px 12px;border-radius:10px 10px 22px 22px;background:linear-gradient(180deg,#fff8ec,#f6e3c4);color:#4a2412;box-shadow:0 0 0 3px #c89a5a,0 14px 40px #000a;font-family:Georgia,'Times New Roman',serif;transform-origin:50% 0;animation:ad-unfold .6s cubic-bezier(.2,1.3,.4,1)}
@keyframes ad-unfold{from{transform:translateX(-50%) rotateX(80deg) scale(.8);opacity:0}to{transform:translateX(-50%);opacity:1}}
.ad-letter h3{margin:0 0 4px;font-size:1.1rem;font-style:italic}
.ad-letter ul{margin:4px 0;padding-left:20px;font-size:.98rem;line-height:1.4}
.ad-letter p{margin:4px 0 0;text-align:right;font-style:italic;font-size:.9rem}
.ad-letter .seal{position:absolute;right:-12px;top:-14px;font-size:2.1rem;transform:rotate(14deg)}
.ad-letter .cnt{position:absolute;left:12px;top:-12px;padding:2px 10px;border-radius:999px;background:#c2185b;color:#fff;font:900 .72rem system-ui,sans-serif}
.ad-letter .res{display:none;margin-top:6px;padding:6px 10px;border-radius:12px;font:900 .95rem system-ui,sans-serif;text-align:center}
.ad-letter .res.on{display:block}
.ad-letter .res.ok{background:#c8f7d0;color:#0c3d1a}.ad-letter .res.ko{background:#ffd6d6;color:#6a0a0a}
.ad-quest{top:62px;width:min(620px,92%);text-align:center;padding:12px 18px;border-radius:22px;background:linear-gradient(180deg,#5a1a8a,#2a0a4a);border:3px solid #d8a8ff;box-shadow:0 14px 40px #000a}
.ad-quest small{font-weight:1000;letter-spacing:.2em;font-size:.62rem;color:#e8c8ff}
.ad-quest .hint{margin:4px 0 0;font-size:.78rem;font-weight:800;opacity:.85}
.ad-quest h3{margin:2px 0 0;font-size:clamp(1.2rem,4vw,1.9rem);font-weight:1000}
.ad-quest .res{display:none;margin-top:6px;font-weight:1000}.ad-quest .res.on{display:block}
.ad-quest i{display:block;height:6px;border-radius:9px;background:#0005;margin-top:8px;overflow:hidden}.ad-quest i u{display:block;height:100%;background:linear-gradient(90deg,#d8a8ff,#ff7ab0);transform-origin:left}
.ad-spag{bottom:118px;width:min(560px,92%);padding:10px 16px 12px;border-radius:22px;background:rgba(40,8,24,.86);border:3px solid #ffd27a;text-align:center;box-shadow:0 12px 30px #0009}
.ad-spag small{font-weight:1000;letter-spacing:.14em;font-size:.68rem;color:#ffd27a}
.ad-spag .bar{position:relative;height:30px;margin:8px 34px 4px;border-radius:99px;background:#fff2;border:2px solid #ffd27a66;overflow:visible}
.ad-spag .bar u{position:absolute;top:0;bottom:0;border-radius:99px;background:repeating-linear-gradient(90deg,#ffd27a 0 8px,#ffbe4a 8px 14px)}
.ad-spag .bar u.l{left:0}.ad-spag .bar u.r{right:0}
.ad-spag .bar .mid{position:absolute;left:50%;top:-8px;bottom:-8px;width:3px;margin-left:-1.5px;background:#ff5a9a;box-shadow:0 0 10px #ff5a9a}
.ad-spag .bar .ad-av{position:absolute;top:50%;transform:translateY(-50%);width:34px;height:34px}
.ad-spag .bar .ad-av.l{left:-38px}.ad-spag .bar .ad-av.r{right:-38px}
.ad-spag b{font-size:1.05rem}
.ad-kissp{bottom:118px;width:min(560px,92%);padding:10px 18px 14px;border-radius:22px;background:rgba(40,8,24,.86);border:3px solid #ff7ab0;text-align:center;box-shadow:0 12px 30px #0009}
.ad-kissp small{font-weight:1000;letter-spacing:.14em;font-size:.68rem;color:#ffc2dc}
.ad-kbar{position:relative;height:34px;margin:10px 4px 2px;border-radius:99px;background:linear-gradient(90deg,#3a0a24,#8a1a4a 30%,#ff5a9a 45%,#ffd0e4 50%,#ff5a9a 55%,#8a1a4a 70%,#3a0a24);border:3px solid #fff}
.ad-kbar .z{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:32px;height:32px;fill:#ff1a6a;filter:drop-shadow(0 0 6px #fff)}
.ad-kbar .z svg{width:100%;height:100%}
.ad-kbar .mk{position:absolute;top:-10px;bottom:-10px;width:8px;margin-left:-4px;border-radius:6px;background:#fff;box-shadow:0 0 0 2px #3a0a24,0 0 12px #fff}
.ad-banner{position:absolute;left:50%;top:clamp(110px,26%,240px);transform:translate(-50%,-50%);z-index:9;display:none;pointer-events:none;padding:10px 22px;border-radius:18px;text-align:center;font-weight:1000;font-size:clamp(1rem,2.6vw,1.6rem);max-width:92%;background:linear-gradient(180deg,#fff2f8,#ffc2dc);color:#4a0a2a;box-shadow:0 10px 30px #0006;animation:ad-in .35s cubic-bezier(.2,1.5,.4,1)}
.ad-banner small{display:block;font-size:.55em;font-weight:800;opacity:.85;margin-top:2px}
.ad-banner.bad{background:linear-gradient(180deg,#ffe6e6,#ff7a5a);color:#4a0a0a}
.ad-banner.good{background:linear-gradient(180deg,#f0ffe6,#8ff0a4);color:#0c3d1a}
.ad-banner.gold{background:linear-gradient(180deg,#fffbe6,#ffd36a);color:#4a2a00;box-shadow:0 0 30px rgba(255,200,60,.7),0 10px 30px #0006}
.ad-banner.love{background:linear-gradient(180deg,#fff0f8,#ff7ab0);color:#4a0024;box-shadow:0 0 34px rgba(255,90,160,.8),0 10px 30px #0006}
.ad-flash{position:absolute;inset:0;z-index:9;background:#fff;opacity:0;pointer-events:none}
.ad-flash.on{animation:ad-flash .7s ease-out}
@keyframes ad-flash{0%{opacity:.95}100%{opacity:0}}
.ad-count{position:absolute;inset:0;z-index:7;display:none;place-items:center;pointer-events:none}
.ad-count span{font-size:clamp(4rem,15vw,9rem);font-weight:1000;color:#fff;-webkit-text-stroke:4px #3a0a24;text-shadow:0 8px 0 #3a0a24,0 0 40px #ff5a9a;animation:ad-beatn .9s ease both}
.ad-count span.go{color:#ffc2dc}
@keyframes ad-beatn{0%{transform:scale(2);opacity:0}25%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:.9}}
.ad-meet{position:absolute;z-index:8;left:50%;top:50%;transform:translate(-50%,-50%);display:none;pointer-events:none;width:min(640px,94%);text-align:center;padding:16px 18px 14px;border-radius:26px;background:linear-gradient(180deg,#5a1034f2,#2a0818f2);border:3px solid #ff9ac6;box-shadow:0 20px 60px #000c;animation:ad-in .6s cubic-bezier(.2,1.3,.4,1)}
.ad-meet small{letter-spacing:.2em;font-weight:900;color:#ffc2dc;font-size:.64rem}
.ad-meet h2{margin:4px 0 8px;font-size:clamp(1.3rem,4.5vw,2.2rem);font-weight:1000}
.ad-pair{display:flex;align-items:center;justify-content:center;gap:14px}
.ad-pair .ad-av{width:clamp(70px,16vw,104px);height:clamp(70px,16vw,104px);border-width:4px;box-shadow:0 8px 24px #0009}
.ad-pair .hb{font-size:2.6rem;animation:ad-beat 1s infinite}
.ad-pair figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px}
.ad-pair figcaption{font-weight:1000;font-size:1rem;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ad-meet .ship{display:inline-block;margin-top:8px;padding:3px 14px;border-radius:999px;background:#ff5a9a;font-weight:1000;font-size:1.05rem;box-shadow:0 4px 0 #7a1038}
.ad-others{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:10px;font-size:.72rem;font-weight:900}
.ad-others .oc{padding:3px 8px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff33;display:flex;align-items:center;gap:3px}
.ad-others .ad-av{width:20px;height:20px;border-width:1px}
.ad-intro{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);z-index:8;width:min(640px,94%);padding:12px 16px;border-radius:22px;text-align:center;background:linear-gradient(180deg,#5a1034f2,#2a0818f2);border:3px solid #ff9ac6;box-shadow:0 18px 50px #000a;pointer-events:none;display:none;animation:ad-rise .5s cubic-bezier(.2,1.3,.4,1)}
@keyframes ad-rise{from{transform:translate(-50%,30px);opacity:0}to{transform:translateX(-50%);opacity:1}}
.ad-intro small{letter-spacing:.2em;font-weight:900;color:#ffc2dc;font-size:.62rem}
.ad-intro h2{margin:2px 0;font-size:clamp(1.4rem,5vw,2.3rem);font-weight:1000;color:#fff;text-shadow:0 3px 0 #3a0a24}
.ad-intro p{margin:4px 0 0;font-size:.86rem;line-height:1.35}.ad-intro p b{color:#ffd0e4}
.ad-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0 2px}
.ad-legend span{padding:3px 9px;border-radius:999px;background:#ffffff18;border:1px solid #ffffff40;font-size:.72rem;font-weight:900}
.ad-cover{position:absolute;z-index:8;inset:0;display:none;align-items:center;justify-content:center;gap:16px;padding:14px;pointer-events:none;background:radial-gradient(circle,#0000 40%,#1a0410aa)}
.ad-book{position:relative;width:min(330px,74vw);aspect-ratio:2/3;max-height:calc(100% - 20px);border-radius:6px 16px 16px 6px;overflow:hidden;background:linear-gradient(160deg,var(--c1,#ff5a9a),var(--c2,#5a1a8a));box-shadow:inset 10px 0 14px #0005,0 0 0 3px #fff,0 24px 60px #000c;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:16px 14px 14px;text-align:center;animation:ad-book 1s cubic-bezier(.2,1.2,.4,1) both;transform-origin:0 50%}
@keyframes ad-book{from{transform:perspective(900px) rotateY(-80deg);opacity:0}to{transform:none;opacity:1}}
.ad-book:before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,#fff6 0,#fff0 45%),repeating-radial-gradient(circle at 50% 42%,#fff1 0 6px,#0000 6px 18px);pointer-events:none}
.ad-book .pub{position:relative;font:900 .58rem system-ui,sans-serif;letter-spacing:.24em;color:#fff;opacity:.9}
.ad-book h2{position:relative;margin:4px 0 0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:clamp(1.25rem,4.6vw,1.9rem);line-height:1.05;color:#fff;text-shadow:0 3px 0 #0006,0 0 20px var(--c1)}
.ad-book .duo{position:relative;display:flex;align-items:flex-end;justify-content:center;margin:6px 0}
.ad-book .duo .ad-av{width:clamp(74px,22vw,110px);height:clamp(74px,22vw,110px);border-width:4px;border-color:#fff;box-shadow:0 10px 26px #0009}
.ad-book .duo .ad-av:first-child{transform:rotate(-8deg) translateX(10px)}.ad-book .duo .ad-av:last-child{transform:rotate(8deg) translateX(-10px)}
.ad-book .duo i{position:absolute;left:50%;top:-14px;transform:translateX(-50%);font-style:normal;font-size:2.6rem;filter:drop-shadow(0 4px 6px #0008);z-index:2}
.ad-book .names{position:relative;font-weight:1000;font-size:.95rem;color:#fff;text-shadow:0 2px 0 #0007}
.ad-book .ship{position:relative;display:inline-block;margin-top:2px;padding:1px 10px;border-radius:99px;background:#fff;color:#c2185b;font-weight:1000;font-size:.78rem}
.ad-book .end{position:relative;margin-top:6px;padding:6px 10px;border-radius:12px;background:#0006;font-size:.78rem;line-height:1.3;color:#fff}
.ad-book .end b{display:block;font-size:.95rem;color:#ffe98a}
.ad-book .stars{position:relative;color:#ffe35a;font-size:1rem;letter-spacing:2px;text-shadow:0 2px 0 #0006}
.ad-shelf{display:flex;flex-direction:column;gap:6px;width:min(260px,32vw);animation:ad-rise .8s .4s both}
.ad-shelf div{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:12px;background:rgba(40,8,24,.86);border:1px solid #ff9ac655;font-size:.72rem;font-weight:900}
.ad-shelf div .nm{flex:1;line-height:1.2}.ad-shelf div .nm small{display:block;opacity:.8;font-weight:800;font-style:italic}
.ad-shelf div b{font-size:1.3rem}
.ad-spec{position:absolute;z-index:8;left:50%;bottom:14px;transform:translateX(-50%);display:none}
.ad-spect .ad-spec{display:block}
.ad-spect .ad-keys,.ad-spect .ad-tapw,.ad-spect .ad-choices,.ad-spect .ad-help{display:none!important}
.ad-spec button{display:flex;align-items:center;gap:10px;padding:9px 16px 9px 12px;border-radius:999px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(180deg,rgba(90,16,52,.94),rgba(40,8,24,.96));color:#fff;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap}
.ad-spec small{display:block;font-size:.58rem;letter-spacing:.16em;color:#ffc2dc;text-align:left}
.ad-spec b{display:block;font-size:.95rem;color:var(--ink,#fff)}
.ad-help{position:absolute;z-index:4;right:12px;bottom:12px;margin:0;padding:4px 12px;border-radius:10px;background:#2a0818b0;font-size:.72rem;white-space:nowrap;pointer-events:none}
.ad-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;z-index:9;background:#2a0818e0;font-weight:900}
.ad-cine .ad-keys,.ad-cine .ad-tapw,.ad-cine .ad-choices,.ad-cine .ad-box,.ad-cine .ad-help,.ad-cine .ad-top,.ad-cine .ad-couple,.ad-cine .ad-board,.ad-cine .ad-labels{opacity:0;transition:opacity .4s}
.ad-wrap .sp-conclude{border-radius:22px}
@media(pointer:fine){.ad-keys{left:50%;right:auto;transform:translateX(-50%);width:min(420px,60%);bottom:12px;gap:8px;opacity:.9}.ad-key{height:58px;border-radius:14px!important}.ad-key svg{width:30px;height:30px}.ad-tap{height:62px;font-size:1.1rem}.ad-box{--keysH:66px}.ad-spag,.ad-kissp{bottom:92px}.ad-choices{bottom:14px}}
@media(pointer:coarse){.ad-ch .k{display:none}.ad-ch{padding-left:10px}.ad-help{display:none}.ad-box{--keysH:94px}}
@media(max-width:980px){.ad-head{display:none}.ad-stage{height:calc(100svh - 110px);min-height:400px;border-radius:18px}.ad-board{display:none}}
@media(max-width:620px){.ad-top{top:58px;max-width:none;gap:6px}.ad-chip{min-width:50px;padding:4px 8px}.ad-chip b{font-size:1rem}.ad-couple{top:8px;max-width:calc(100% - 20px);padding:5px 10px;gap:6px}.ad-couple b{display:none}
 .ad-pic{width:30px;height:30px;border-width:2px;font-size:1rem}.ad-tag.me .ad-pic{width:36px;height:36px}.ad-name{font-size:.58rem}.ad-intro{bottom:auto;top:12%}.ad-intro p{font-size:.78rem}.ad-legend span{font-size:.64rem}
 .ad-key{height:74px}.ad-box{--keysH:84px;--bs:100px}.ad-letter,.ad-quest{top:104px;padding:9px 12px}.ad-letter ul{font-size:.86rem}.ad-quest h3{font-size:1.15rem}.ad-ch{min-height:58px;font-size:.82rem}.ad-ch .e{font-size:1.5rem}.ad-ch .tr{font-size:.95rem;letter-spacing:0}
 .ad-cover{flex-direction:column;gap:8px}.ad-shelf{display:none}.ad-book{width:min(250px,62vw)}}
@media(max-height:520px) and (orientation:landscape){.ad-head{display:none}.ad-stage{height:calc(100svh - 12px);min-height:280px;border-radius:14px}
 .ad-keys{left:8px;right:8px;bottom:8px;grid-template-columns:72px 72px 1fr 72px 72px;gap:8px}.ad-key{height:64px}
 .ad-box{--keysH:0px;--bs:90px;bottom:10px}.ad-top{top:8px;max-width:24%}.ad-chip{min-width:44px;padding:3px 7px}.ad-chip b{font-size:.95rem}.ad-couple{top:6px;padding:4px 10px}.ad-couple b{display:none}
 .ad-letter,.ad-quest{top:46px;padding:6px 12px;width:min(520px,62%)}.ad-letter ul{font-size:.8rem;margin:2px 0}.ad-letter h3{font-size:.9rem;margin:0}.ad-letter p{font-size:.78rem}
 .ad-choices{grid-template-columns:repeat(4,minmax(0,1fr));max-width:none;bottom:8px}.ad-ch{min-height:54px;font-size:.74rem;padding:4px 6px}.ad-ch .e{font-size:1.3rem}.ad-ch .k{display:none}
 .ad-spag,.ad-kissp{bottom:84px;padding:6px 12px 8px}.ad-tap{height:64px}.ad-title{top:40%;padding:8px 18px}.ad-meet{transform:translate(-50%,-50%) scale(.78)}.ad-book{width:auto;height:calc(100% - 10px)}.ad-intro{transform:translateX(-50%) scale(.74);transform-origin:50% 100%;bottom:2%}}
`;

export function dateDispose() {
  if (!view) return;
  let v = view; view = null;
  cancelAnimationFrame(v.raf); clearTimeout(v.bannerT); clearInterval(v.iv);
  for (let [el, type, fn] of v.listeners) el.removeEventListener(type, fn);
  v.ro?.disconnect();
  try { v.audio?.ctx.close() } catch { }
  try { v.scene?.traverse(o => { o.geometry?.dispose?.(); let m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(q => { q.map?.dispose?.(); q.dispose?.() }) }); v.renderer?.dispose(); v.renderer?.forceContextLoss?.() } catch { }
}
function playing(v) { let r = v.r, m = r.mini; return ids(r).includes(v.ctx.uid) && !r.players[v.ctx.uid]?.cpu && !Number.isInteger(m.cpuSwitch?.[v.ctx.uid]) }
function exactTick(v) { return (v.ctx.now() - v.r.mini.startsAt) / DT }
function mySim(v) { let m = v.r.mini, now = Math.min(v.ctx.now(), m.deadline); return playing(v) ? dateSim(v.r, now, v.ctx.uid, v.pending) : dateSim(v.r, now) }
function active(v) { let m = v.r.mini, now = v.ctx.now(); return m.stage === 'crownPlay' && now >= m.startsAt && now < m.deadline && playing(v) && !v.ctx.watch && !v.sim?.end }
const name = (v, id) => id === NPC ? 'Ammiratore Mascherato' : v.r.players[id]?.name || 'Concorrente';
const colorOf = (v, id) => id === NPC ? '#b48cff' : v.ctx.color(id);
function avatar(v, id, cls = '') {
  if (id === NPC) return `<span class="ad-av ${cls}" style="--ink:#b48cff">🎭</span>`;
  let ch = v.ctx.roster?.[v.r.players[id]?.char], src = ch?.img || '';
  return `<span class="ad-av ${cls}" style="--ink:${colorOf(v, id)}">${src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(ch?.icon || '★')}</span>`;
}
// Chi seguo: io se gioco, altrimenti il concorrente scelto dallo spettatore.
function focusId(v, s) {
  if (playing(v) && !v.ctx.watch) return v.ctx.uid;
  let ok = s.players.some(p => p.id === v.watch && !p.npc);
  if (!ok) v.watch = s.players.find(p => !p.npc)?.id || '';
  return v.watch;
}

export function dateView(r, ctx) {
  let m = r.mini;
  if (!view || view.key !== m.crownKey || !view.stage.isConnected) {
    dateDispose();
    if (!document.getElementById('ad-style')) { let st = document.createElement('style'); st.id = 'ad-style'; st.textContent = css; document.head.append(st) }
    let keys = [1, 2, 0, 3].map(d => `<button class="ad-key" data-b="${d}" style="--dc:${BTN_COLORS[d]}" aria-label="Tasto ${d + 1}">${arrowSvg(d)}</button>`).join('');
    let choices = [0, 1, 2, 3].map(b => `<button class="ad-ch" data-b="${b}" style="--dc:${BTN_COLORS[b]}"><span class="k">${arrowSvg(b)}</span><span class="e"></span><span class="t"></span><span class="who"></span></button>`).join('');
    ctx.app.innerHTML = `<section class="ad-wrap"><header class="ad-head"><div><small class="eyebrow">STAR PARTY · RISTORANTE LUNA ROSSA</small><h1>Appuntamento <em>al buio</em></h1><p>Il destino forma le coppie: <b>superate le prove insieme</b> e scrivete la vostra fanfic!</p></div><div class="ad-clock"><small>TEMPO</small><b id="ad-clock">2:10</b></div></header>
<div class="ad-stage ad-cine" id="ad-stage" data-ctl="none"><div class="ad-labels" id="ad-labels"></div>
<div class="ad-top"><div class="ad-chip" id="ad-mh"><b id="ad-h">0</b><small>💘 I TUOI CUORI</small></div><div class="ad-chip" id="ad-ch"><b id="ad-c">0</b><small>👩‍❤️‍👨 COPPIA</small></div></div>
<div class="ad-couple" id="ad-couple"></div>
<div class="ad-board" id="ad-board"></div>
<div class="ad-intro" id="ad-intro"><small>STAR PARTY · MINIGIOCO · RISTORANTE LUNA ROSSA</small><h2>💘 APPUNTAMENTO AL BUIO!</h2>
<p>Il destino forma le <b>coppie</b>: cena a lume di candela con prove da superare insieme. Vince la <b>coppia con più cuori</b>!</p>
<div class="ad-legend"><span>👀 Occhi negli occhi</span><span>💌 Lettere anonime</span><span>🔮 Anima gemella</span><span>🍝 Lo spaghetto</span><span>💃 Il lento</span><span>💋 Il bacio finale</span><span>⚠️ Imprevisti: vino, l’ex, la mamma…</span><span>📖 16 finali diversi</span></div>
<p>Frecce, WASD o 1–4 su PC · pulsanti grandi su telefono.</p></div>
<div class="ad-meet" id="ad-meet"></div>
<div class="ad-title" id="ad-title"></div>
<div class="ad-panel ad-letter" id="ad-letter"></div>
<div class="ad-panel ad-quest" id="ad-quest"></div>
<div class="ad-panel ad-spag" id="ad-spag"><small>🍝 RISUCCHIA LO SPAGHETTO!</small><div class="bar"><u class="l" id="ad-sl"></u><u class="r" id="ad-sr"></u><i class="mid"></i><span id="ad-sav"></span></div><b id="ad-st">Tocca a raffica!</b></div>
<div class="ad-panel ad-kissp" id="ad-kissp"><small>💋 FERMA LA BARRA NEL CUORE</small><div class="ad-kbar"><span class="z">${HEART_SVG}</span><i class="mk" id="ad-mk"></i></div></div>
<div class="ad-count" id="ad-count"><span>3</span></div><div class="ad-banner" id="ad-banner"></div><div class="ad-flash" id="ad-flash"></div>
<div class="ad-box" id="ad-box"><div class="ad-frame" id="ad-frame"><div class="ad-icon" id="ad-icon"></div><i class="ad-ring" id="ad-ring"></i><b class="ad-judge" id="ad-judge"></b></div><div class="ad-qte" id="ad-qte"><b id="ad-qcmd">SCHIVA!</b><i><u id="ad-qbar"></u></i></div></div>
<div class="ad-keys" id="ad-keys">${keys}</div>
<div class="ad-tapw"><button class="ad-tap" id="ad-tap" data-b="1">${HEART_SVG}<span id="ad-tapl">PREMI</span></button></div>
<div class="ad-choices" id="ad-choices">${choices}</div>
<div class="ad-cover" id="ad-cover"></div>
<div class="ad-spec"><button id="ad-spec" aria-label="Cambia coppia da guardare"><span>👁️</span><span><small>SPETTATORE · TOCCA PER CAMBIARE</small><b id="ad-spec-name">—</b></span></button></div>
<p class="ad-help" id="ad-help">Frecce, WASD o 1–4 · Spazio per il cuore</p>
<div class="ad-fallback" id="ad-fallback">Il 3D non si è caricato su questo dispositivo. Ricarica la pagina per riprovare.</div>
</div></section>`;
    let stage = ctx.app.querySelector('#ad-stage');
    let v = view = { key: m.crownKey, r, ctx, stage, listeners: [], pending: [], sending: false, lastSend: 0, lastTick: 0, lastMask: 0, parity: 0, raf: 0, lastFrame: 0, lovers: new Map(), evSeen: -1, count: -1, shake: 0, hudAt: 0, bot: /adbot/.test(location.hash), recapShown: false, watch: '', w: 0, h: 0, ui: {}, fx: [] };
    if (v.bot || /adidle/.test(location.hash)) window.__adView = v;
    let last = (m.crownInputs?.[ctx.uid] || []).at(-1); if (last) { v.lastTick = last.tick; v.lastMask = last.mask; v.parity = last.mask >> 3 & 1 }
    if (!playing(v)) stage.classList.add('ad-spect');
    requestAnimationFrame(() => { let b = stage.getBoundingClientRect(); if (b.bottom > innerHeight + 4 || b.top < -4) stage.scrollIntoView({ block: b.height > innerHeight - 10 ? 'start' : 'end' }) });
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); v.listeners.push([el, type, fn]) };
    for (let b of stage.querySelectorAll('.ad-key,.ad-tap,.ad-ch')) {
      on(b, 'pointerdown', e => { e.preventDefault(); unlockAudio(v); b.classList.add('on'); hitFx(b); press(v, +b.dataset.b, lagOf(e)) }, { passive: false });
      for (let t of ['pointerup', 'pointercancel', 'pointerleave']) on(b, t, () => b.classList.remove('on'));
    }
    on(stage.querySelector('#ad-spec'), 'click', e => { e.preventDefault(); let s = v.sim; if (!s) return; let others = s.players.filter(p => !p.npc && p.id !== v.ctx.uid), cur = s.couples[s.players.find(p => p.id === v.watch)?.c ?? -1]; others = others.filter(p => !cur || p.c !== cur.i || true); if (!others.length) return; let i = others.findIndex(p => p.id === v.watch); for (let k = 1; k <= others.length; k++) { let q = others[(i + k) % others.length]; if (!cur || q.c !== cur.i || others.length === 1) { v.watch = q.id; break } } });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(stage, 'pointerdown', () => unlockAudio(v));
    on(window, 'keydown', e => {
      if (view !== v || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
      let b = KEYB[e.code]; if (b === undefined) return;
      e.preventDefault(); unlockAudio(v); if (e.repeat) return;
      let el = stage.dataset.ctl === 'tap' ? stage.querySelector('#ad-tap') : stage.dataset.ctl === 'choices' ? stage.querySelector(`.ad-ch[data-b="${b}"]`) : stage.querySelector(`.ad-key[data-b="${b}"]`);
      if (el) { el.classList.add('on'); hitFx(el); setTimeout(() => el.classList.remove('on'), 140) }
      press(v, b, lagOf(e));
    });
    let load = ctx.loadThree ? ctx.loadThree() : import('./three-fx.js?v=4');
    load.then(T => { if (view === v) { try { build(v, T) } catch (e) { console.error(e); stage.querySelector('#ad-fallback').style.display = 'grid' } } }).catch(e => { console.warn('Appuntamento al buio 3D non disponibile', e); stage.querySelector('#ad-fallback').style.display = 'grid' });
    v.ro = new ResizeObserver(() => resize(v)); v.ro.observe(stage);
    let loop = ts => {
      if (view !== v || !stage.isConnected) { if (view === v) dateDispose(); return }
      v.raf = requestAnimationFrame(loop);
      let dt = Math.min(.1, (ts - (v.lastFrame || ts)) / 1000); v.lastFrame = ts;
      try { frame(v, dt) } catch (e) { if (!v.err) { v.err = 1; console.error(e) } }
    };
    v.raf = requestAnimationFrame(loop);
    v.iv = setInterval(() => { if (view !== v) return; try { if (v.bot) botPlay(v); flush(v) } catch { } }, 20);
  } else { view.r = r; view.ctx = ctx }
}
function hitFx(el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit') }
const lagOf = e => { let t = e?.timeStamp; return Number.isFinite(t) && t > 0 && typeof performance !== 'undefined' ? performance.now() - t : 0 };

// Ogni pressione diventa un cambio di maschera nel tick più vicino all'istante del tocco.
function press(v, b, lag = 0, at = null) {
  if (!active(v)) return;
  let tick = Math.max(1, at ?? Math.round(exactTick(v) - clamp(lag, 0, 250) / DT), v.lastTick + 1);
  if (tick > DATE_TICKS) return;
  v.parity ^= 1; let mask = (b + 1) | v.parity << 3;
  v.pending.push({ tick, mask }); v.lastTick = tick; v.lastMask = mask;
  if (!v.bot) sfx(v, 'tap', .7);
  v.sim = mySim(v);
  flush(v);
}
// Pilota automatico solo per i test (#adbot): gioca bene ma non sempre perfetto.
function botPlay(v) {
  if (!active(v)) return;
  let s = v.sim; if (!s) return;
  let P = datePlan(s.seed), et = exactTick(v), t = Math.floor(et), ph = phaseAt(P, Math.max(1, t)), me = s.players.find(p => p.id === v.ctx.uid); if (!me) return;
  v.bk ??= {};
  const once = (k, fn) => { if (!v.bk[k]) { v.bk[k] = 1; fn() } };
  if (ph.k === 'eyes') for (let q of ph.beats) { if (et >= q.t - .4 && et < q.t + 20) once('e' + q.j, () => press(v, 1, 0, q.t + (q.j % 4 === 3 ? 2 : 0))) }
  if (ph.k === 'dance') for (let q of ph.arrows) { if (et >= q.t - .4 && et < q.t + 20) once('d' + q.j, () => press(v, q.d, 0, q.t + (q.j % 5 === 4 ? 3 : 0))) }
  if (ph.k === 'letter') for (let [l, L] of ph.letters.entries()) if (et >= L.show + 70 && et < L.due) once('l' + l, () => press(v, l ? (L.right + 1) % 4 : L.right))
  if (ph.k === 'soul') for (let [i, Q] of ph.qs.entries()) if (et >= Q.show + 40 && et < Q.due) once('s' + i, () => press(v, i % 4))
  if (ph.k === 'qte' && et >= ph.w0 + 8 && et < ph.w1) once('q' + ph.n, () => press(v, ph.n === 1 ? (ph.b + 1) % 4 : ph.b))
  if (ph.k === 'spag' && et >= ph.a && et < ph.b && t % 3 === 0) once('g' + t, () => press(v, t % 4))
  if (ph.k === 'kiss' && et >= ph.a + 49.6) once('k', () => press(v, 1, 0, ph.a + 50))
}
async function flush(v) {
  if (v.ctx.watch) return;
  let m = v.r.mini, now = v.ctx.now();
  if (m.stage !== 'crownPlay' || v.sending || now - v.lastSend < 60 || now > m.deadline + GRACE) return;
  let ack = new Set((m.crownInputs?.[v.ctx.uid] || []).map(x => x.tick));
  v.pending = v.pending.filter(x => !ack.has(x.tick));
  let batch = v.pending.filter(x => !x.sent).slice(0, 96); if (!batch.length) return;
  v.sending = true; v.lastSend = now;
  try { await v.ctx.send({ type: 'crownInput', key: m.crownKey, inputs: batch.map(({ tick, mask }) => ({ tick, mask })) }); for (let x of batch) x.sent = true }
  catch (e) { if (!v.warned) { v.warned = true; console.warn('Appuntamento al buio: invio comandi', e) } }
  finally { v.sending = false }
}

// ---------------------------------------------------------------------------------------------
// Audio sintetico
// ---------------------------------------------------------------------------------------------
function sfxVolume() { let el = document.getElementById('spSfxVolume'), x = el ? Number(el.value) / 100 : .55; return Number.isFinite(x) ? x : .55 }
function unlockAudio(v) {
  if (v.audio || typeof AudioContext === 'undefined') { v.audio?.ctx.resume?.(); return }
  try {
    let c = new AudioContext(), len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)d[i] = Math.random() * 2 - 1;
    let master = c.createGain(); master.gain.value = .65; master.connect(c.destination);
    v.audio = { ctx: c, master, noise: buf };
  } catch { }
}
function beatAt(v, delay, f = 880) {
  let a = v.audio; if (!a || a.ctx.state !== 'running' || !(delay >= 0) || delay > 3) return;
  let vol = sfxVolume() * .8; if (!vol) return;
  let c = a.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.2 * vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
  o.connect(g).connect(a.master); o.start(t); o.stop(t + .15);
}
function sfx(v, kind, k = 1) {
  let a = v.audio; if (!a || a.ctx.state !== 'running') return;
  let vol = sfxVolume() * k; if (!vol) return; if (window.spSample?.('date', kind, k)) return;
  let c = a.ctx, t = c.currentTime, out = c.createGain(); out.connect(a.master);
  const tone = (type, f0, f1, dur, gain, delay = 0, vib = 0) => { let o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); if (vib) { let l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 6; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t + delay); l.stop(t + delay + dur + .05) } g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + .01); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + .05) };
  const noise = (type, f0, f1, dur, gain, delay = 0, q = .7) => { let s = c.createBufferSource(); s.buffer = a.noise; let fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t + delay); fl.frequency.exponentialRampToValueAtTime(f1, t + delay + dur); let g = c.createGain(); g.gain.setValueAtTime(.0001, t + delay); g.gain.linearRampToValueAtTime(gain * vol, t + delay + dur * .3); g.gain.exponentialRampToValueAtTime(.0001, t + delay + dur); s.connect(fl).connect(g).connect(out); s.start(t + delay, Math.random() * .3); s.stop(t + delay + dur + .05) };
  if (kind === 'perfect') { tone('triangle', 1046, 1046, .12, .18); tone('sine', 1568, 1568, .2, .12, .06) }
  else if (kind === 'good') tone('triangle', 784, 784, .12, .15);
  else if (kind === 'miss') { tone('sawtooth', 220, 140, .25, .09); tone('sine', 300, 180, .3, .12, .05) }
  else if (kind === 'spark') [1319, 1568, 2093, 2637].forEach((f, i) => tone('sine', f, f, .22, .1, i * .045));
  else if (kind === 'heart') { tone('sine', 523, 523, .3, .14); tone('sine', 659, 659, .3, .12, .1); tone('sine', 784, 784, .45, .12, .2) }
  else if (kind === 'sad') [392, 370, 349, 294].forEach((f, i) => tone('sawtooth', f, f * .97, i === 3 ? .7 : .28, .07, i * .3, i === 3 ? 6 : 0));
  else if (kind === 'kiss') { noise('bandpass', 1800, 900, .09, .5, 0, 3); tone('sine', 900, 1400, .08, .12, .02) }
  else if (kind === 'splash') { noise('lowpass', 2400, 300, .45, .5); noise('bandpass', 900, 400, .3, .3, .05, 2) }
  else if (kind === 'ring') for (let i = 0; i < 4; i++) { tone('square', 1320, 1320, .07, .05, i * .14); tone('square', 1050, 1050, .07, .05, i * .14 + .07) }
  else if (kind === 'fire') { noise('lowpass', 600, 3000, .6, .45); noise('highpass', 2000, 5000, .5, .15, .1) }
  else if (kind === 'coo') { tone('sine', 420, 360, .18, .16); tone('sine', 400, 330, .22, .14, .24); noise('bandpass', 1200, 2400, .4, .2, .05, 1.5) }
  else if (kind === 'violin') [659, 698, 622, 740].forEach((f, i) => tone('sawtooth', f, f * 1.03, .26, .05, i * .22, 9));
  else if (kind === 'flash') { noise('highpass', 3000, 6000, .12, .4); tone('sine', 2400, 600, .3, .06, .05) }
  else if (kind === 'chili') { noise('bandpass', 800, 3000, .8, .3, 0, 1); tone('sawtooth', 300, 900, .6, .06) }
  else if (kind === 'gasp') { noise('bandpass', 1400, 700, .35, .3, 0, 2); tone('triangle', 600, 900, .2, .08) }
  else if (kind === 'tap') tone('triangle', 660, 520, .05, .07);
  else if (kind === 'swish') noise('bandpass', 600, 2400, .25, .35, 0, 1.5);
  else if (kind === 'slurp') { noise('bandpass', 500 + Math.random() * 300, 1800, .1, .25, 0, 4) }
  else if (kind === 'letter') { noise('highpass', 2000, 4000, .2, .2); tone('sine', 880, 1320, .15, .08, .1) }
  else if (kind === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, .32, .18, i * .11));
  else if (kind === 'firework') { noise('lowpass', 300, 80, .7, .5); noise('highpass', 3000, 6000, .9, .15, .15) }
  else if (kind === 'wah') [392, 370, 349].forEach((f, i) => tone('sawtooth', f, f * .95, i === 2 ? .6 : .22, .07, i * .25, i === 2 ? 5 : 0));
}

// ---------------------------------------------------------------------------------------------
// Scena: il ristorante Luna Rossa
// ---------------------------------------------------------------------------------------------
const prng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 };
function canvasTex(T, w, h, draw, rx = 1, ry = 1) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  let t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const HW = 14, ROOM_H = 6.6, TABLE_R = 8;
function heartShape(T, s = 1) {
  let h = new T.Shape(); h.moveTo(0, -.9 * s);
  h.bezierCurveTo(-.2 * s, -.65 * s, -1 * s, -.25 * s, -1 * s, .25 * s); h.bezierCurveTo(-1 * s, .75 * s, -.4 * s, .95 * s, 0, .55 * s);
  h.bezierCurveTo(.4 * s, .95 * s, 1 * s, .75 * s, 1 * s, .25 * s); h.bezierCurveTo(1 * s, -.25 * s, .2 * s, -.65 * s, 0, -.9 * s); return h;
}
function textures(T) {
  let R = prng(23), tx = {};
  // Parquet a spina di pesce.
  tx.floor = canvasTex(T, 512, 512, (g, w, h) => {
    g.fillStyle = '#5a3218'; g.fillRect(0, 0, w, h); let L = 128, W = 32;
    for (let y = -L; y < h + L; y += W) for (let x = -L * 2; x < w + L; x += L) {
      for (let k = 0; k < 2; k++) {
        g.save(); g.translate(x + k * L / 2 + (y / W % 2) * L / 2, y); g.rotate(k ? -Math.PI / 4 : Math.PI / 4);
        let base = 70 + R() * 40; g.fillStyle = `rgb(${base + 70},${base + 28},${base - 20})`; g.fillRect(0, 0, L * .7, W * .7);
        g.strokeStyle = '#2a1408'; g.lineWidth = 2; g.strokeRect(0, 0, L * .7, W * .7);
        g.globalAlpha = .18; for (let i = 0; i < 4; i++) { g.strokeStyle = R() < .5 ? '#2a1408' : '#d8a070'; g.beginPath(); g.moveTo(0, R() * W * .7); g.lineTo(L * .7, R() * W * .7); g.stroke() } g.globalAlpha = 1; g.restore();
      }
    }
  }, 6, 6);
  // Carta da parati damascata bordeaux e oro.
  tx.wall = canvasTex(T, 256, 256, (g, w, h) => {
    let gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#5a0f22'); gr.addColorStop(.5, '#6e1428'); gr.addColorStop(1, '#5a0f22'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c8963a'; g.fillStyle = '#b0803255'; g.lineWidth = 2;
    for (let [cx, cy] of [[64, 64], [192, 192], [192, -64], [64, 320], [-64, 192], [320, 64]]) {
      g.save(); g.translate(cx, cy);
      for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(20, -10, 34, -34, 0, -52); g.bezierCurveTo(-34, -34, -20, -10, 0, 0); g.fill(); g.stroke() }
      g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#d8a84a'; g.fill(); g.fillStyle = '#b0803255'; g.restore();
    }
    g.fillStyle = '#e0b05a33'; for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 3, h);
  }, 8, 2);
  tx.wood = canvasTex(T, 256, 256, (g, w, h) => {
    g.fillStyle = '#3a1c0c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${120 + R() * 60},${60 + R() * 30},${20 + R() * 20},.35)`; g.lineWidth = 1 + R() * 2; let y = R() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (R() - .5) * 14, w * .6, y + (R() - .5) * 14, w, y); g.stroke() }
  }, 2, 1);
  // Pista da ballo a scacchi luminosi.
  tx.dance = canvasTex(T, 512, 512, (g, w, h) => {
    let n = 10, s = w / n, cols = ['#ff4f9a', '#ffd24a', '#5ac8ff', '#b46bff', '#5fe08a'];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#1a0a18' : cols[(x * 3 + y * 7) % 5]; g.fillRect(x * s, y * s, s, s); g.fillStyle = '#ffffff22'; g.fillRect(x * s + 3, y * s + 3, s - 6, 4) }
    g.strokeStyle = '#000'; g.lineWidth = 3; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke() }
  });
  // Finestra ad arco: notte, luna, stelle e città.
  tx.window = (moon, seed) => canvasTex(T, 256, 384, (g, w, h) => {
    let r = prng(seed), arch = () => { g.beginPath(); g.moveTo(14, h - 10); g.lineTo(14, 128); g.arc(w / 2, 128, w / 2 - 14, Math.PI, 0); g.lineTo(w - 14, h - 10); g.closePath() };
    g.save(); arch(); g.clip();
    let sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0a0a3a'); sky.addColorStop(.6, '#2a1a5a'); sky.addColorStop(1, '#8a3a6a'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.4 + r() * .6})`; g.fillRect(r() * w, r() * h * .6, 1.5, 1.5) }
    if (moon) { let mg = g.createRadialGradient(w * .62, 110, 0, w * .62, 110, 90); mg.addColorStop(0, '#ffe8e0'); mg.addColorStop(.38, '#ffb0a0'); mg.addColorStop(.42, '#ff8a7a88'); mg.addColorStop(1, '#ff8a7a00'); g.fillStyle = mg; g.fillRect(0, 0, w, h); g.fillStyle = '#e8a090'; g.globalAlpha = .4; g.beginPath(); g.arc(w * .58, 100, 8, 0, 7); g.arc(w * .68, 122, 6, 0, 7); g.fill(); g.globalAlpha = 1 }
    for (let x = 0; x < w;) { let bw = 18 + r() * 34, bh = 70 + r() * 150; g.fillStyle = '#120a22'; g.fillRect(x, h - bh, bw, bh); for (let yy = h - bh + 8; yy < h - 6; yy += 12) for (let xx = x + 4; xx < x + bw - 5; xx += 9) if (r() < .45) { g.fillStyle = r() < .2 ? '#ff9ad0' : '#ffd88a'; g.fillRect(xx, yy, 4, 6) } x += bw + 2 }
    g.restore();
    g.lineWidth = 16; g.strokeStyle = '#3a1c0c'; arch(); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#c8963a'; arch(); g.stroke();
    g.lineWidth = 6; g.strokeStyle = '#3a1c0c'; g.beginPath(); g.moveTo(w / 2, 30); g.lineTo(w / 2, h - 10); g.moveTo(14, 230); g.lineTo(w - 14, 230); g.stroke();
  });
  tx.neon = canvasTex(T, 1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.font = 'italic 900 118px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff3a8a'; g.shadowBlur = 30; g.strokeStyle = '#ffd0e4'; g.lineWidth = 7; g.strokeText('Luna Rossa', w / 2 + 40, h / 2); g.fillStyle = '#ff7ab0'; g.fillText('Luna Rossa', w / 2 + 40, h / 2);
    g.save(); g.translate(130, h / 2); g.scale(52, -52); g.beginPath(); g.moveTo(0, -.9); g.bezierCurveTo(-.2, -.65, -1, -.25, -1, .25); g.bezierCurveTo(-1, .75, -.4, .95, 0, .55); g.bezierCurveTo(.4, .95, 1, .75, 1, .25); g.bezierCurveTo(1, -.25, .2, -.65, 0, -.9); g.restore(); g.fillStyle = '#ff2a6a'; g.fill();
  });
  tx.cloth = canvasTex(T, 128, 128, (g, w, h) => { g.fillStyle = '#fbf4ee'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8d8d0'; g.lineWidth = 1; for (let x = 0; x < w; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() } g.fillStyle = '#c2185b22'; g.fillRect(0, h - 14, w, 6) }, 6, 1);
  tx.flame = canvasTex(T, 64, 128, (g, w, h) => { let gr = g.createRadialGradient(w / 2, h * .66, 2, w / 2, h * .6, h * .45); gr.addColorStop(0, '#fffbe0'); gr.addColorStop(.3, '#ffd24a'); gr.addColorStop(.6, '#ff7a1a88'); gr.addColorStop(1, '#ff3a0000'); g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h * .62, w * .32, h * .4, 0, 0, 7); g.fill() });
  tx.glow = canvasTex(T, 64, 64, (g, w, h) => { let gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#ffffffff'); gr.addColorStop(.3, '#ffffff88'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, w, h) });
  tx.disco = canvasTex(T, 256, 128, (g, w, h) => { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { let c = 140 + R() * 115; g.fillStyle = `rgb(${c},${c},${c + 10})`; g.fillRect(x, y, 7, 7) } });
  return tx;
}
function decorate(v, T) {
  import('./three-assets.js?v=3').then(X => {
    if (view !== v || !v.scene) return;
    X.retexture(T, v.scene, v.tx.floor, 'planks', { bump: 2.2, normalScale: .7 });
    return X.dressScene(T, v.renderer, v.scene, 'night', .32, { strength: 1.6, normalScale: .4, skip: o => o.material?.map === v.tx.floor || o.material?.map === v.tx.dance });
  }).catch(e => console.warn('Appuntamento al buio: dettagli 3D non caricati', e));
}
function couplePlaces(n) {
  let base = n === 1 ? [Math.PI * .25] : n === 2 ? [Math.PI * .25, -Math.PI * .75] : n === 3 ? [Math.PI * .25, Math.PI * .92, -Math.PI * .42] : [Math.PI * .25, Math.PI * .75, -Math.PI * .75, -Math.PI * .25];
  return base.map(a => ({ a, out: { x: Math.sin(a), z: Math.cos(a) }, x: Math.sin(a) * TABLE_R, z: Math.cos(a) * TABLE_R, fx: n === 1 ? 0 : Math.sin(a) * 2.1, fz: n === 1 ? 0 : Math.cos(a) * 2.1, tan: { x: Math.cos(a), z: -Math.sin(a) } }));
}
function build(v, T) {
  let stage = v.stage, s0 = v.sim || mySim(v), nc = s0.couples.length;
  let renderer = new T.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  v.renderer = renderer; v.T = T;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.15 : 1.3));
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = false;
  stage.prepend(renderer.domElement);
  let scene = v.scene = new T.Scene(); scene.background = new T.Color('#1a0610'); scene.fog = new T.Fog('#2a0a18', 22, 60);
  scene.userData.spFxNoSky = true; scene.userData.spFxNoMotes = true; scene.userData.spFxOutline = .35;
  v.camera = new T.PerspectiveCamera(50, 1, .1, 200);
  const tx = v.tx = textures(T), M = o => new T.MeshStandardMaterial({ roughness: .7, ...o });
  const add = (geo, mat, x, y, z, parent = scene, shadow = true) => { let o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o };
  let R = prng(11);
  // ---- Luci ----
  scene.add(new T.HemisphereLight('#ffd8c8', '#5a2030', .85));
  scene.add(new T.AmbientLight('#ff9ab8', .12));
  let moon = new T.DirectionalLight('#9ab0ff', .35); moon.position.set(-10, 12, -14); scene.add(moon);
  // Su telefono niente ombre (il pipeline FX le accenderebbe da solo sulla luce direzionale).
  if (MOBILE) moon.userData.spFxSkip = true;
  let key = v.keyLight = new T.SpotLight('#ffd0a8', 70, 30, .42, .55, 1.4); key.position.set(0, ROOM_H - .2, 0); scene.add(key, key.target);
  v.chandLight = new T.PointLight('#ffc890', 22, 18, 1.6); v.chandLight.position.set(0, 4.6, 0); scene.add(v.chandLight);
  v.discoSpots = [];
  { let cg = new T.ConeGeometry(1, 1, 20, 1, true); cg.translate(0, -.5, 0);
    for (let i = 0; i < 3; i++) { let cm = new T.MeshBasicMaterial({ color: ['#ff4fa0', '#4fc8ff', '#ffd24a'][i], transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false, fog: false }); let cone = new T.Mesh(cg, cm); cone.position.set(0, ROOM_H - .9, 0); cone.scale.set(.9, ROOM_H - .9, .9); cone.userData.dyn = true; cone.userData.spFxShadow = true; cone.renderOrder = 3; scene.add(cone);
      let spot = new T.Mesh(new T.CircleGeometry(.9, 24), new T.MeshBasicMaterial({ color: cm.color, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); spot.rotation.x = -Math.PI / 2; spot.position.y = .03; spot.userData.dyn = true; spot.userData.spFxShadow = true; scene.add(spot); v.discoSpots.push({ cone, spot }) } }
  // ---- Stanza ----
  let floor = add(new T.PlaneGeometry(HW * 2, HW * 2), M({ map: tx.floor, roughness: .45, metalness: .05 }), 0, 0, 0, scene, false); floor.rotation.x = -Math.PI / 2;
  let dmat = new T.MeshStandardMaterial({ map: tx.dance, emissive: '#ffffff', emissiveMap: tx.dance, emissiveIntensity: .25, roughness: .25, metalness: .1 });
  v.danceMat = dmat;
  let dfl = add(new T.CircleGeometry(4.3, 48), dmat, 0, .012, 0, scene, false); dfl.rotation.x = -Math.PI / 2; dfl.userData.dyn = true;
  let rim = add(new T.TorusGeometry(4.35, .07, 8, 64), M({ color: '#d8a84a', metalness: .8, roughness: .3 }), 0, .03, 0, scene, false); rim.rotation.x = Math.PI / 2;
  let wallMat = M({ map: tx.wall, roughness: .85 }), woodMat = M({ map: tx.wood, roughness: .55 }), gold = M({ color: '#d8a84a', metalness: .85, roughness: .3 });
  v.windows = [];
  for (let w = 0; w < 4; w++) {
    let g = new T.Group(); g.rotation.y = w * Math.PI / 2; scene.add(g);
    // il lato w guarda verso il centro: parete a z = -HW nel gruppo ruotato.
    add(new T.PlaneGeometry(HW * 2, ROOM_H), wallMat, 0, ROOM_H / 2, -HW, g, false);
    add(new T.BoxGeometry(HW * 2, 1.25, .12), woodMat, 0, .62, -HW + .06, g, false);
    add(new T.BoxGeometry(HW * 2, .1, .2), gold, 0, 1.27, -HW + .1, g, false);
    add(new T.BoxGeometry(HW * 2, .35, .3), woodMat, 0, ROOM_H - .17, -HW + .15, g, false);
    let door = w === 2;
    for (let k of door ? [-7.5, 7.5] : [-7.5, 0, 7.5]) {
      let wm = new T.MeshBasicMaterial({ map: tx.window(k === 0 || (door && k > 0), 50 + w * 7 + k), transparent: true, alphaTest: .4, toneMapped: false, fog: false });
      let win = add(new T.PlaneGeometry(2.6, 3.9), wm, k, 3.05, -HW + .03, g, false); v.windows.push(win);
      add(new T.BoxGeometry(3, .14, .4), woodMat, k, 1.08, -HW + .2, g, false);
      // Tende di velluto.
      for (let sx of [-1, 1]) { let cu = add(new T.CylinderGeometry(.32, .45, 4.6, 10, 1, true, 0, Math.PI), M({ color: '#8a0a2a', roughness: .9, side: T.DoubleSide }), k + sx * 1.55, 3.05, -HW + .25, g, false); cu.rotation.y = Math.PI; cu.scale.z = .5 }
      add(new T.BoxGeometry(3.8, .12, .12), gold, k, 5.4, -HW + .35, g, false);
    }
    // Applique tra le finestre.
    for (let k of door ? [-3.6, 3.6, -11, 11] : [-3.6, 3.6, -11, 11]) {
      add(new T.CylinderGeometry(.08, .12, .3, 8), gold, k, 3.6, -HW + .12, g, false);
      let gl = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: '#ffc070', transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending })); gl.position.set(k, 3.85, -HW + .2); gl.scale.set(1.3, 1.3, 1); g.add(gl);
      add(new T.SphereGeometry(.12, 10, 8), new T.MeshBasicMaterial({ color: '#ffe0a0', toneMapped: false }), k, 3.85, -HW + .2, g, false);
    }
    if (door) {
      // Ingresso: porta a due ante con vetri e l'insegna.
      add(new T.BoxGeometry(3.4, 4.2, .3), woodMat, 0, 2.1, -HW + .1, g, false);
      for (let sx of [-1, 1]) { add(new T.BoxGeometry(1.5, 3.8, .12), M({ color: '#4a1a0a', roughness: .5 }), sx * .78, 1.95, -HW + .3, g, false); add(new T.PlaneGeometry(.9, 1.6), new T.MeshBasicMaterial({ color: '#ffc890', transparent: true, opacity: .55, toneMapped: false }), sx * .78, 2.6, -HW + .37, g, false); add(new T.SphereGeometry(.07, 8, 6), gold, sx * .2, 1.8, -HW + .4, g, false) }
      let sign = add(new T.PlaneGeometry(2, .5), new T.MeshBasicMaterial({ map: canvasTex(T, 256, 64, (c, W, H) => { c.fillStyle = '#2a0818'; c.fillRect(0, 0, W, H); c.font = '900 30px system-ui'; c.textAlign = 'center'; c.fillStyle = '#ffd0e4'; c.fillText('INGRESSO', W / 2, 42) }), toneMapped: false }), 0, 4.55, -HW + .3, g, false); void sign;
    }
    if (w === 0) { let ns = add(new T.PlaneGeometry(7.5, 1.9), new T.MeshBasicMaterial({ map: tx.neon, transparent: true, toneMapped: false, color: '#ffffff', depthWrite: false }), 0, 5.4, -HW + .4, g, false); ns.material.color.multiplyScalar(1.6); v.neon = ns }
  }
  v.doorPos = { x: 0, z: HW - .8 };
  let ceil = add(new T.PlaneGeometry(HW * 2, HW * 2), M({ color: '#24060f', roughness: 1 }), 0, ROOM_H, 0, scene, false); ceil.rotation.x = Math.PI / 2;
  // Fili di lucine che attraversano il soffitto.
  let bulbs = [], strands = MOBILE ? 5 : 8;
  for (let i = 0; i < strands; i++) {
    let a = i / strands * Math.PI, x0 = Math.cos(a) * HW, z0 = Math.sin(a) * HW, n = MOBILE ? 18 : 28;
    for (let k = 0; k <= n; k++) { let u = k / n, x = lerp(x0, -x0, u), z = lerp(z0, -z0, u), y = ROOM_H - .3 - Math.sin(u * Math.PI) * 1.3 - Math.abs(Math.sin(u * Math.PI * 3)) * .25; bulbs.push([x, y, z]) }
  }
  let bm = new T.InstancedMesh(new T.SphereGeometry(.07, 8, 6), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), bulbs.length);
  let dm = new T.Object3D(), col = new T.Color();
  bulbs.forEach(([x, y, z], i) => { dm.position.set(x, y, z); dm.updateMatrix(); bm.setMatrixAt(i, dm.matrix); bm.setColorAt(i, col.set(['#ffd890', '#ffb0d0', '#fff0c0'][i % 3]).multiplyScalar(2.2)) });
  scene.add(bm);
  // Lampadario con candele sopra la pista, e la palla da discoteca.
  let ch = new T.Group(); ch.position.set(0, 5.0, 0); scene.add(ch); v.chand = ch;
  add(new T.TorusGeometry(1.2, .05, 8, 40), gold, 0, 0, 0, ch, false).rotation.x = Math.PI / 2;
  add(new T.TorusGeometry(.7, .04, 8, 30), gold, 0, .35, 0, ch, false).rotation.x = Math.PI / 2;
  add(new T.CylinderGeometry(.02, .02, 1.6, 6), gold, 0, 1, 0, ch, false);
  let flameMat = new T.SpriteMaterial({ map: tx.flame, transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending, color: '#ffffff' });
  v.flames = [];
  for (let i = 0; i < 10; i++) { let a = i / 10 * Math.PI * 2; add(new T.CylinderGeometry(.04, .04, .22, 6), M({ color: '#fff8e8' }), Math.cos(a) * 1.2, .13, Math.sin(a) * 1.2, ch, false); let f = new T.Sprite(flameMat); f.position.set(Math.cos(a) * 1.2, .34, Math.sin(a) * 1.2); f.scale.set(.14, .26, 1); ch.add(f); v.flames.push(f) }
  for (let i = 0; i < 16; i++) { let a = i / 16 * Math.PI * 2; add(new T.OctahedronGeometry(.06), new T.MeshStandardMaterial({ color: '#ffffff', metalness: .2, roughness: .05, transparent: true, opacity: .8 }), Math.cos(a) * 1.2, -.2 - (i % 2) * .1, Math.sin(a) * 1.2, ch, false) }
  v.disco = add(new T.SphereGeometry(.5, 24, 16), new T.MeshStandardMaterial({ map: tx.disco, metalness: .9, roughness: .15, emissive: '#ffffff', emissiveMap: tx.disco, emissiveIntensity: .15 }), 0, -.75, 0, ch, false);
  // ---- Tavoli delle coppie ----
  v.places = couplePlaces(nc); v.tables = [];
  let cloth = M({ map: tx.cloth, roughness: .9 }), white = M({ color: '#ffffff', roughness: .3 }), glass = new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .35, roughness: .05, metalness: .1 }), wine = M({ color: '#7a0a1a', roughness: .2, transparent: true, opacity: .9 }), velvet = M({ color: '#a8123a', roughness: .8 }), pasta = M({ color: '#f2c46a', roughness: .6 }), sauce = M({ color: '#c8301a', roughness: .5 });
  let heartGeo = new T.ExtrudeGeometry(heartShape(T, .3), { depth: .08, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 10 });
  let glassGeo = new T.LatheGeometry([[0, 0], [.07, 0], [.07, .01], [.012, .03], [.012, .14], [.06, .18], [.07, .26], [.065, .3]].map(([x, y]) => new T.Vector2(x, y)), 14);
  for (let [i, P] of v.places.entries()) {
    let tg = new T.Group(); tg.position.set(P.x, 0, P.z); tg.rotation.y = P.a + Math.PI / 2; scene.add(tg);
    add(new T.CylinderGeometry(.08, .3, .74, 12), woodMat, 0, .37, 0, tg);
    add(new T.CylinderGeometry(.82, .9, .5, 28, 1, true), new T.MeshStandardMaterial({ map: tx.cloth, roughness: .9, side: T.DoubleSide }), 0, .52, 0, tg);
    add(new T.CylinderGeometry(.82, .82, .03, 28), cloth, 0, .77, 0, tg);
    // Candela, rosa e piatti con gli spaghetti.
    add(new T.CylinderGeometry(.045, .05, .26, 10), M({ color: '#fff4dc' }), .12, .92, 0, tg);
    let fl = new T.Sprite(flameMat); fl.position.set(.12, 1.1, 0); fl.scale.set(.12, .22, 1); tg.add(fl); v.flames.push(fl);
    let cg = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: '#ffb060', transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending, opacity: .6 })); cg.position.set(.12, 1.08, 0); cg.scale.set(.9, .9, 1); tg.add(cg);
    add(new T.CylinderGeometry(.05, .07, .2, 10), glass, -.14, .88, .05, tg, false);
    let rose = add(new T.SphereGeometry(.06, 10, 8), M({ color: '#d80a3a', roughness: .5 }), -.14, 1.06, .05, tg); rose.scale.y = .8;
    add(new T.CylinderGeometry(.008, .008, .16, 4), M({ color: '#2a7a2a' }), -.14, .98, .05, tg, false);
    let plates = [], glasses = [];
    for (let sx of [-1, 1]) {
      let px = sx * .5; add(new T.CylinderGeometry(.22, .18, .03, 20), white, 0, .79, px, tg);
      let pg = new T.Group(); pg.position.set(0, .81, px); tg.add(pg); plates.push(pg);
      for (let k = 0; k < 5; k++) { let tk = new T.Mesh(new T.TorusGeometry(.07 - k * .008, .018, 6, 16), pasta); tk.rotation.x = Math.PI / 2; tk.position.y = .012 + k * .014; tk.position.x = (R() - .5) * .03; pg.add(tk) }
      let sc = new T.Mesh(new T.SphereGeometry(.05, 10, 8), sauce); sc.scale.y = .45; sc.position.y = .08; pg.add(sc);
      let gm = new T.Mesh(glassGeo, glass); let wg = new T.Group(); wg.position.set(.3, .785, px * .85); tg.add(wg); wg.add(gm);
      let wl = new T.Mesh(new T.CylinderGeometry(.055, .035, .07, 12), wine); wl.position.y = .21; wg.add(wl); glasses.push(wg);
      // Sedia con lo schienale a cuore.
      let cg2 = new T.Group(); cg2.position.set(0, 0, sx * 1.05); cg2.rotation.y = sx > 0 ? 0 : Math.PI; tg.add(cg2);
      add(new T.BoxGeometry(.5, .08, .5), velvet, 0, .46, 0, cg2);
      for (let [lx, lz] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) add(new T.CylinderGeometry(.025, .02, .46, 6), gold, lx, .23, lz, cg2, false);
      let back = add(heartGeo, velvet, 0, 1.0, .24, cg2); back.scale.set(1, 1, 1);
      add(new T.CylinderGeometry(.02, .02, .55, 6), gold, -.22, .72, .24, cg2, false); add(new T.CylinderGeometry(.02, .02, .55, 6), gold, .22, .72, .24, cg2, false);
    }
    // Pozza di luce calda della candela sul pavimento (al posto di una luce vera: costa un solo disegno).
    let pool = add(new T.PlaneGeometry(4.2, 4.2), v.poolMat ||= new T.MeshBasicMaterial({ map: tx.glow, color: '#ff8a40', transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, .025, 0, tg, false); pool.rotation.x = -Math.PI / 2;
    // Il menu che può prendere fuoco.
    let menu = add(new T.BoxGeometry(.18, .01, .26), M({ color: '#7a1a2a' }), -.35, .79, -.1, tg, false);
    menu.userData.dyn = true; for (let o of [...plates, ...glasses]) o.userData.dyn = true;
    v.tables.push({ g: tg, plates, glasses, menu, P, flame: fl });
  }
  // Tavoli vuoti per riempire la sala.
  for (let k = 0; k < 6; k++) {
    let a = k / 6 * Math.PI * 2 + .5, rr = 11.4, tg = new T.Group(); tg.position.set(Math.sin(a) * rr, 0, Math.cos(a) * rr);
    if (v.places.some(p => Math.hypot(p.x - tg.position.x, p.z - tg.position.z) < 4)) continue;
    scene.add(tg);
    add(new T.CylinderGeometry(.08, .3, .74, 10), woodMat, 0, .37, 0, tg); add(new T.CylinderGeometry(.62, .7, .45, 20, 1, true), new T.MeshStandardMaterial({ map: tx.cloth, roughness: .9, side: T.DoubleSide }), 0, .55, 0, tg); add(new T.CylinderGeometry(.62, .62, .03, 20), cloth, 0, .77, 0, tg);
    let fl = new T.Sprite(flameMat); fl.position.set(0, 1.02, 0); fl.scale.set(.1, .18, 1); tg.add(fl); v.flames.push(fl); add(new T.CylinderGeometry(.04, .045, .2, 8), M({ color: '#fff4dc' }), 0, .88, 0, tg, false);
  }
  // Bancone del bar, pianoforte e piante.
  let bar = new T.Group(); bar.position.set(-HW + 1.2, 0, -4); bar.rotation.y = Math.PI / 2; scene.add(bar);
  add(new T.BoxGeometry(6, 1.15, .9), woodMat, 0, .58, 0, bar); add(new T.BoxGeometry(6.2, .08, 1.05), M({ color: '#2a0a10', roughness: .2, metalness: .3 }), 0, 1.18, 0, bar);
  for (let k = 0; k < 14; k++) { let b = add(new T.CylinderGeometry(.06, .07, .32 + R() * .15, 8), new T.MeshStandardMaterial({ color: ['#2a7a3a', '#7a1a2a', '#c8963a', '#3a5aa8'][k % 4], roughness: .15, transparent: true, opacity: .85 }), -2.6 + k * .4, 2.05, .62, bar, false); b.position.z = .7 }
  add(new T.BoxGeometry(6, .06, .3), woodMat, 0, 1.85, .72, bar, false); add(new T.BoxGeometry(6, .06, .3), woodMat, 0, 2.55, .72, bar, false);
  let piano = new T.Group(); piano.position.set(HW - 2.6, 0, -HW + 3); piano.rotation.y = -Math.PI * .75; scene.add(piano);
  let pblack = M({ color: '#0a0a0e', roughness: .15, metalness: .3 });
  add(new T.BoxGeometry(1.6, .35, 2), pblack, 0, .9, 0, piano); add(new T.BoxGeometry(1.5, .05, 1.9), pblack, .3, 1.5, -.1, piano).rotation.z = .5; add(new T.BoxGeometry(1.4, .08, .25), M({ color: '#ffffff' }), 0, .95, 1.05, piano);
  for (let [lx, lz] of [[-.6, -.8], [.6, -.8], [0, .8]]) add(new T.CylinderGeometry(.06, .06, .75, 8), pblack, lx, .38, lz, piano);
  let pot = M({ color: '#c86a3a', roughness: .8 }), leaf = M({ color: '#2a6a3a', roughness: .8, flatShading: true });
  for (let [px, pz] of [[HW - 1, HW - 1], [-HW + 1, HW - 1], [-HW + 1, -HW + 1], [HW - 1, -HW + 1], [-2.6, HW - .9], [2.6, HW - .9]]) { add(new T.CylinderGeometry(.35, .25, .6, 10), pot, px, .3, pz); for (let k = 0; k < 4; k++) add(new T.IcosahedronGeometry(.42 - k * .05, 0), leaf, px + (R() - .5) * .3, .85 + k * .35, pz + (R() - .5) * .3) }
  // Petali di rosa sul pavimento.
  let petals = new T.InstancedMesh(new T.CircleGeometry(.07, 6), new T.MeshStandardMaterial({ color: '#d80a3a', roughness: .6, side: T.DoubleSide }), MOBILE ? 120 : 240);
  for (let i = 0; i < petals.count; i++) { let a = R() * 6.28, rr = 4.6 + R() * 8; dm.position.set(Math.sin(a) * rr, .015, Math.cos(a) * rr); dm.rotation.set(-Math.PI / 2, 0, R() * 6); dm.scale.set(1, .6 + R() * .5, 1); dm.updateMatrix(); petals.setMatrixAt(i, dm.matrix) }
  dm.scale.set(1, 1, 1); scene.add(petals);
  // ---- Personaggi di contorno ----
  v.waiter = person(v, { color: '#15151c', shirt: '#ffffff', skin: '#f0c8a0', hair: '#2a1a10', style: 1, mustache: true, bow: '#c2185b', tray: true }); v.waiter.home = { x: -HW + 2.6, z: -4 }; v.waiter.g.position.set(-HW + 2.6, 0, -4);
  v.violinist = person(v, { color: '#5a2a14', shirt: '#f0e0c0', skin: '#ffd6b3', hair: '#7a3a1a', style: 2, beret: '#2a2a40', violin: true }); v.violinist.home = { x: HW - 3.8, z: -HW + 4.6 }; v.violinist.g.position.set(HW - 3.8, 0, -HW + 4.6);
  v.ex = person(v, { color: '#5a2a8a', shirt: '#3a1a5a', skin: '#e8c0a0', hair: '#1a0a2a', style: 0, shades: true, angry: true }); v.ex.home = { x: 0, z: HW + 1.5 }; v.ex.g.position.set(0, 0, HW + 1.5); v.ex.g.visible = false;
  v.pigeon = bird(v); v.pigeon.visible = false;
  // ---- Particelle: cuori, scintille, coriandoli ----
  let hs = new T.ShapeGeometry(heartShape(T, .12)); hs.rotateZ(0);
  v.hearts = { mesh: new T.InstancedMesh(hs, new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, side: T.DoubleSide, transparent: true }), 260), list: [] };
  v.sparks = { mesh: new T.InstancedMesh(new T.IcosahedronGeometry(.05, 0), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 420), list: [] };
  v.confetti = { mesh: new T.InstancedMesh(new T.PlaneGeometry(.1, .06), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 260), list: [] };
  for (let P of [v.hearts, v.sparks, v.confetti]) { P.mesh.frustumCulled = false; P.mesh.count = 0; scene.add(P.mesh) }
  // Spaghetto condiviso.
  v.strandMat = M({ color: '#f2c46a', roughness: .5 }); v.strand = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(), new T.Vector3(0, 0, 1)), 1, .012, 5), v.strandMat); v.strand.visible = false; scene.add(v.strand);
  // Nuvoletta di pioggia per i finali tristi.
  v.cloud = new T.Group(); for (let k = 0; k < 5; k++) { let c = new T.Mesh(new T.SphereGeometry(.28 + (k % 2) * .1, 12, 10), M({ color: '#6a6a7a', roughness: 1 })); c.position.set((k - 2) * .26, (k % 2) * .08, 0); v.cloud.add(c) } v.cloud.visible = false; scene.add(v.cloud);
  v.dm = dm; v.col = col;
  v.disco.userData.dyn = true; if (v.neon) v.neon.userData.dyn = true; for (let w of v.windows) w.userData.dyn = true;
  bakeStatic(v, T);
  resize(v); v.ready = true;
  decorate(v, T);
}
// Unisce tutti gli oggetti fermi della sala in poche mesh (una per materiale): da ~600 a poche
// decine di disegni per frame. Gli oggetti animati hanno userData.dyn e restano separati.
function bakeStatic(v, T) {
  let scene = v.scene, groups = new Map(), kill = [], mats = new Map();
  scene.updateMatrixWorld(true);
  const sig = m => [m.type, m.color?.getHexString(), m.map?.uuid, m.roughness, m.metalness, m.emissive?.getHexString(), m.emissiveIntensity, m.emissiveMap?.uuid, m.transparent, m.opacity, m.side, m.flatShading, m.toneMapped, m.alphaTest, m.depthWrite, m.blending, m.fog].join('|');
  const walk = (o, vis) => {
    if (o.userData.dyn) return;
    vis = vis && o.visible;
    for (let c of o.children) walk(c, vis);
    if (!vis || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || Array.isArray(o.material) || !o.geometry?.attributes?.position) return;
    if (o.matrixWorld.determinant() <= 0) return;
    let k = sig(o.material); if (!mats.has(k)) mats.set(k, o.material);
    let list = groups.get(k) || []; list.push(o); groups.set(k, list); kill.push(o);
  };
  walk(scene, true);
  for (let [k, list] of groups) {
    let parts = list.map(o => { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); if (!g.attributes.normal) g.computeVertexNormals(); return g });
    let n = parts.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), off = 0;
    for (let g of parts) { let c = g.attributes.position.count; pos.set(g.attributes.position.array, off * 3); nor.set(g.attributes.normal.array, off * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2); off += c; g.dispose() }
    let geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.computeBoundingSphere();
    let mesh = new T.Mesh(geo, mats.get(k)); mesh.receiveShadow = !mesh.material.transparent; mesh.castShadow = false; mesh.userData.spFxShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); scene.add(mesh);
  }
  for (let o of kill) o.parent?.remove(o);
}
function resize(v) {
  let b = v.stage.getBoundingClientRect(); v.w = Math.max(200, b.width); v.h = Math.max(200, b.height); v.portrait = v.h > v.w * 1.1;
  if (!v.renderer) return;
  v.renderer.setSize(v.w, v.h, false); v.camera.aspect = v.w / v.h; v.camera.fov = v.portrait ? 64 : 48; v.camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------------------------
// Personaggi: omini eleganti per la cena (il colore è quello del concorrente).
// ---------------------------------------------------------------------------------------------
function person(v, o) {
  let T = v.T, g = new T.Group(), rig = new T.Group(); g.add(rig);
  let color = new T.Color(o.color), light = color.clone().lerp(new T.Color('#ffffff'), .5);
  let bodyM = new T.MeshStandardMaterial({ color, roughness: .45 }), shirtM = new T.MeshStandardMaterial({ color: o.shirt || light, roughness: .55 }), skinM = new T.MeshStandardMaterial({ color: o.skin || '#ffd6b3', roughness: .55 }), hairM = new T.MeshStandardMaterial({ color: o.hair || color.clone().multiplyScalar(.5), roughness: .5 }), black = new T.MeshStandardMaterial({ color: '#141824', roughness: .3 }), white = new T.MeshBasicMaterial({ color: '#ffffff' });
  const part = (geo, mat, x, y, z, parent = rig, sh = true) => { let m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; parent.add(m); return m };
  part(new T.CapsuleGeometry(.3, .42, 6, 14), bodyM, 0, .98, 0);
  let front = part(new T.SphereGeometry(.2, 14, 10), shirtM, 0, 1.02, -.17); front.scale.set(.9, 1.35, .55);
  if (o.bow) { let bw = new T.MeshStandardMaterial({ color: o.bow, roughness: .4 }); for (let sx of [-1, 1]) { let c = part(new T.ConeGeometry(.06, .1, 8), bw, sx * .05, 1.27, -.27); c.rotation.z = sx * Math.PI / 2 } part(new T.SphereGeometry(.03, 8, 6), bw, 0, 1.27, -.28) }
  else if (o.flower !== false) { let fl = new T.MeshStandardMaterial({ color: o.flower || '#ff3a6a', roughness: .5 }); part(new T.SphereGeometry(.05, 8, 6), fl, -.18, 1.18, -.24) }
  let head = new T.Group(); head.position.set(0, 1.58, 0); rig.add(head);
  part(new T.SphereGeometry(.32, 22, 16), skinM, 0, 0, 0, head);
  let style = o.style ?? 0;
  let cap = part(new T.SphereGeometry(.335, 20, 12, 0, Math.PI * 2, 0, Math.PI * (style === 3 ? .42 : .5)), hairM, 0, .03, .03, head); cap.rotation.x = -.22;
  if (style === 1) for (let sx of [-1, 1]) { let t = part(new T.SphereGeometry(.12, 10, 8), hairM, sx * .27, -.05, .08, head); t.scale.set(.6, 1.3, 1) }
  if (style === 2) part(new T.SphereGeometry(.14, 12, 10), hairM, 0, .2, .26, head);
  if (style === 3) for (let k = 0; k < 5; k++) { let c = part(new T.ConeGeometry(.07, .2, 6), hairM, (k - 2) * .1, .3, -.05 + Math.abs(k - 2) * .04, head); c.rotation.z = (k - 2) * -.25 }
  let eyes = [], hearts = [], blush = [];
  let hm = new T.MeshBasicMaterial({ color: '#ff1a5a', toneMapped: false }), hg = new T.ShapeGeometry(heartShape(T, .06));
  let bm = new T.MeshBasicMaterial({ color: '#ff6a9a', transparent: true, opacity: 0, depthWrite: false });
  for (let sx of [-1, 1]) {
    let e = part(new T.SphereGeometry(.055, 10, 8), black, sx * .11, -.02, -.28, head, false); part(new T.SphereGeometry(.02, 6, 6), white, sx * .11 + .02, .01, -.33, head, false); eyes.push(e);
    let h = part(hg, hm, sx * .11, -.02, -.335, head, false); h.rotation.y = Math.PI; h.visible = false; hearts.push(h);
    let b = part(new T.CircleGeometry(.06, 12), bm, sx * .19, -.1, -.255, head, false); b.rotation.y = Math.PI + sx * .55; blush.push(b);
  }
  let mouth = part(new T.TorusGeometry(.055, .014, 6, 12, Math.PI), black, 0, -.12, -.29, head, false); mouth.rotation.z = Math.PI;
  let lips = part(new T.SphereGeometry(.045, 10, 8), new T.MeshStandardMaterial({ color: '#e0306a', roughness: .4 }), 0, -.12, -.3, head, false); lips.scale.set(1, .7, .6); lips.visible = false;
  if (o.mustache) for (let sx of [-1, 1]) { let mu = part(new T.CapsuleGeometry(.025, .08, 4, 6), hairM, sx * .06, -.08, -.31, head, false); mu.rotation.z = sx * 1.2 }
  if (o.shades) { part(new T.BoxGeometry(.32, .08, .04), black, 0, 0, -.31, head, false) }
  if (o.angry) for (let sx of [-1, 1]) { let br = part(new T.BoxGeometry(.11, .025, .02), black, sx * .11, .08, -.3, head, false); br.rotation.z = sx * .4 }
  if (o.beret) { let be = part(new T.SphereGeometry(.3, 14, 8), new T.MeshStandardMaterial({ color: o.beret, roughness: .8 }), .04, .24, 0, head); be.scale.set(1.1, .35, 1.1) }
  if (o.mask) { part(new T.BoxGeometry(.5, .11, .08), new T.MeshStandardMaterial({ color: '#1a0a2a', roughness: .3, metalness: .4 }), 0, 0, -.27, head, false); let hat = new T.Group(); hat.position.set(0, .3, 0); head.add(hat); part(new T.CylinderGeometry(.22, .22, .34, 16), black, 0, .14, 0, hat); part(new T.CylinderGeometry(.36, .36, .03, 18), black, 0, -.02, 0, hat); part(new T.CylinderGeometry(.225, .225, .06, 16), new T.MeshStandardMaterial({ color: '#c2185b' }), 0, .02, 0, hat) }
  const limb = (x, y, len, mat, end, endMat) => { let piv = new T.Group(); piv.position.set(x, y, 0); rig.add(piv); part(new T.CapsuleGeometry(.09, len, 4, 8), mat, 0, -len / 2 - .05, 0, piv); part(end, endMat, 0, -len - .13, end.parameters?.depth ? -.06 : 0, piv); return piv };
  let armL = limb(-.4, 1.25, .32, bodyM, new T.SphereGeometry(.11, 10, 8), skinM), armR = limb(.4, 1.25, .32, bodyM, new T.SphereGeometry(.11, 10, 8), skinM);
  let legL = limb(-.15, .7, .3, bodyM, new T.BoxGeometry(.2, .12, .32), black), legR = limb(.15, .7, .3, bodyM, new T.BoxGeometry(.2, .12, .32), black);
  let stain = part(new T.SphereGeometry(.24, 12, 10), new T.MeshStandardMaterial({ color: '#8a0a1a', roughness: .2 }), .04, 1.0, -.2); stain.scale.set(1, 1.2, .4); stain.visible = false;
  let sweat = part(new T.SphereGeometry(.05, 8, 6), new T.MeshStandardMaterial({ color: '#7ad0ff', roughness: .1, transparent: true, opacity: .85 }), .26, .14, -.12, head, false); sweat.scale.y = 1.5; sweat.visible = false;
  // Lettera in mano.
  let letter = new T.Mesh(new T.PlaneGeometry(.28, .2), new T.MeshStandardMaterial({ color: '#fff4e0', side: T.DoubleSide, roughness: .8 })); letter.position.set(0, -.5, -.1); letter.rotation.x = -.5; armR.add(letter); letter.visible = false;
  let seal = new T.Mesh(new T.CircleGeometry(.035, 10), new T.MeshBasicMaterial({ color: '#c2185b', side: T.DoubleSide })); seal.position.z = -.002; letter.add(seal);
  let tray = null, violin = null, bow = null;
  if (o.tray) { tray = new T.Group(); tray.position.set(0, -.5, -.18); armR.add(tray); let tm = new T.Mesh(new T.CylinderGeometry(.26, .26, .02, 18), new T.MeshStandardMaterial({ color: '#d8d8e0', metalness: .8, roughness: .25 })); tray.add(tm); let wg = new T.Mesh(new T.CylinderGeometry(.05, .03, .16, 10), new T.MeshStandardMaterial({ color: '#7a0a1a', roughness: .2 })); wg.position.y = .09; tray.add(wg); v.wineGlass = wg }
  if (o.violin) { violin = new T.Group(); violin.position.set(-.22, 1.32, -.32); violin.rotation.set(.2, .4, .9); rig.add(violin); let vb = new T.Mesh(new T.SphereGeometry(.13, 12, 10), new T.MeshStandardMaterial({ color: '#a8501a', roughness: .35 })); vb.scale.set(.7, 1.2, .3); violin.add(vb); let nk = new T.Mesh(new T.BoxGeometry(.03, .28, .03), black); nk.position.y = .24; violin.add(nk); bow = new T.Mesh(new T.CylinderGeometry(.008, .008, .5, 4), new T.MeshStandardMaterial({ color: '#e8d8b0' })); bow.position.set(0, -.45, -.1); bow.rotation.z = 1.4; armR.add(bow) }
  let perch = bird(v, .7); perch.position.set(0, .38, 0); head.add(perch); perch.visible = false;
  g.userData.dyn = true; v.scene.add(g);
  return { g, rig, head, hair: cap, armL, armR, legL, legR, eyes, hearts, blush, bm, mouth, lips, stain, sweat, letter, tray, violin, bow, perch, skinM, skin0: skinM.color.clone(), x: 0, z: 0, ry: 0, sit: 0, walk: 0 };
}
function bird(v, sc = 1) {
  let T = v.T, b = new T.Group();
  let bm = new T.MeshStandardMaterial({ color: '#8a90a0', roughness: .6 }), body = new T.Mesh(new T.SphereGeometry(.16, 10, 8), bm); body.scale.set(1, 1, 1.35); b.add(body);
  let h = new T.Mesh(new T.SphereGeometry(.1, 10, 8), new T.MeshStandardMaterial({ color: '#5a8a7a', roughness: .5 })); h.position.set(0, .13, -.16); b.add(h);
  let beak = new T.Mesh(new T.ConeGeometry(.035, .1, 6), new T.MeshStandardMaterial({ color: '#ffb03a' })); beak.rotation.x = -Math.PI / 2; beak.position.set(0, .12, -.28); b.add(beak);
  let wings = [];
  for (let sx of [-1, 1]) { let w = new T.Mesh(new T.SphereGeometry(.12, 8, 6), new T.MeshStandardMaterial({ color: '#6a7080' })); w.scale.set(.3, .6, 1.1); w.position.set(sx * .14, .04, 0); b.add(w); wings.push(w) }
  b.userData.wings = wings; b.userData.dyn = true; b.scale.setScalar(sc);
  if (!v.scene.children.includes(b) && sc === 1) v.scene.add(b);
  return b;
}
function makeLover(v, p, s) {
  let id = p.id, npc = p.npc, colorCss = colorOf(v, id);
  let k = person(v, npc ? { color: '#3a2a5a', shirt: '#e8e0ff', hair: '#1a0a2a', style: 0, mask: true, bow: '#c2185b' } : { color: colorCss, style: p.i % 4, bow: p.i % 2 ? new v.T.Color(colorCss).multiplyScalar(.45) : null, flower: p.i % 2 ? false : ['#ff3a6a', '#ffd24a', '#ffffff', '#ff8ac0'][p.i % 4] });
  if (!npc) wearOutfit(v.T, k, outfitOf(v.r, id), { r: .32, hide: [k.hair] });
  let tagEl = document.createElement('div'), mine = id === v.ctx.uid, ch = npc ? null : v.ctx.roster?.[v.r.players[id]?.char];
  tagEl.className = 'ad-tag' + (mine ? ' me' : ''); tagEl.style.setProperty('--ink', colorCss);
  let bub = document.createElement('span'); bub.className = 'ad-bub';
  let pic = document.createElement('div'); pic.className = 'ad-pic'; pic.textContent = npc ? '🎭' : ch?.icon || '💘';
  if (ch?.img) { let im = document.createElement('img'); im.alt = ch.name || ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.onerror = () => { if (ch.marbleImg && im.src !== ch.marbleImg) im.src = ch.marbleImg; else im.remove() }; im.src = ch.img; pic.append(im) }
  let label = document.createElement('div'); label.className = 'ad-name';
  let nm = document.createElement('span'); nm.textContent = mine ? 'TU' : name(v, id).slice(0, 14); let cnt = document.createElement('i'); label.append(nm, cnt);
  tagEl.append(bub, pic, label); v.stage.querySelector('#ad-labels').append(tagEl);
  Object.assign(k, { id, tagEl, cnt, bub, c: p.c, side: s.couples[p.c].a === id ? 1 : -1, init: false, bubT: 0, react: null, loveT: -9, stepT: -9, shownH: -1 });
  return k;
}

// ---------------------------------------------------------------------------------------------
// Particelle
// ---------------------------------------------------------------------------------------------
const HEART_COLS = ['#ff4f8a', '#ff8ac0', '#ff1a5a', '#ffc2dc'];
function hearts(v, x, y, z, n, spread = .4, up = 1.2) { if (!v.hearts) return; let L = v.hearts.list; for (let i = 0; i < n && L.length < 250; i++)L.push({ x: x + (Math.random() - .5) * spread, y: y + Math.random() * .2, z: z + (Math.random() - .5) * spread, vx: (Math.random() - .5) * .6, vy: up * (.5 + Math.random() * .7), vz: (Math.random() - .5) * .6, life: 1.6 + Math.random(), max: 2.6, size: .7 + Math.random() * .8, color: HEART_COLS[i % 4], ph: Math.random() * 6 }) }
function sparks(v, x, y, z, n, color, speed = 2, up = 2, life = .8, size = 1, grav = 6) { if (!v.sparks) return; let L = v.sparks.list; for (let i = 0; i < n && L.length < 410; i++) { let a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = speed * (.4 + Math.random() * .6); L.push({ x, y, z, vx: Math.cos(a) * s * Math.sqrt(1 - b * b), vy: up * (.3 + Math.random()) + b * s * .5, vz: Math.sin(a) * s * Math.sqrt(1 - b * b), life: life * (.6 + Math.random() * .6), max: life, size: size * (.6 + Math.random() * .8), color: Array.isArray(color) ? color[i % color.length] : color, g: grav }) } }
function confetti(v, x, y, z, n, cols = ['#ff5a7a', '#ffd04a', '#5ad1ff', '#7dff8a', '#c88bff', '#ffffff']) { if (!v.confetti) return; let L = v.confetti.list; for (let i = 0; i < n && L.length < 250; i++)L.push({ x: x + (Math.random() - .5) * 3, y: y + Math.random() * 1.5, z: z + (Math.random() - .5) * 3, vx: (Math.random() - .5) * 2, vy: 1 + Math.random() * 3, vz: (Math.random() - .5) * 2, rx: Math.random() * 6, ry: Math.random() * 6, life: 3 + Math.random() * 2, color: cols[i % cols.length] }) }
function updateParticles(v, dt) {
  let dm = v.dm, col = v.col, n = 0, H = v.hearts, cam = v.camera;
  for (let i = H.list.length - 1; i >= 0; i--) { let p = H.list[i]; p.life -= dt; if (p.life <= 0) { H.list.splice(i, 1); continue } p.x += (p.vx + Math.sin(p.life * 3 + p.ph) * .25) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= .995 }
  for (let p of H.list) { let k = Math.min(1, p.life / .5, (p.max - p.life) * 5 + .2); dm.position.set(p.x, p.y, p.z); dm.quaternion.copy(cam.quaternion); dm.scale.setScalar(p.size * k); dm.updateMatrix(); H.mesh.setMatrixAt(n, dm.matrix); H.mesh.setColorAt(n, col.set(p.color).multiplyScalar(1.6)); n++ }
  H.mesh.count = n; H.mesh.instanceMatrix.needsUpdate = true; if (H.mesh.instanceColor) H.mesh.instanceColor.needsUpdate = true;
  let S = v.sparks; n = 0;
  for (let i = S.list.length - 1; i >= 0; i--) { let p = S.list[i]; p.life -= dt; if (p.life <= 0) { S.list.splice(i, 1); continue } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; if (p.y < .02 && p.g > 0) { p.y = .02; p.vy *= -.3 } }
  dm.quaternion.identity();
  for (let p of S.list) { let k = p.life / p.max; dm.position.set(p.x, p.y, p.z); dm.scale.setScalar(p.size * (.3 + k)); dm.updateMatrix(); S.mesh.setMatrixAt(n, dm.matrix); S.mesh.setColorAt(n, col.set(p.color)); n++ }
  S.mesh.count = n; S.mesh.instanceMatrix.needsUpdate = true; if (S.mesh.instanceColor) S.mesh.instanceColor.needsUpdate = true;
  let C = v.confetti; n = 0;
  for (let i = C.list.length - 1; i >= 0; i--) { let p = C.list[i]; p.life -= dt; if (p.life <= 0) { C.list.splice(i, 1); continue } p.vy = Math.max(-1.4, p.vy - 5 * dt); p.x += (p.vx + Math.sin(p.life * 4) * .6) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 5; p.ry += dt * 3; if (p.y < .02) { p.y = .02; p.vy = 0; p.vx *= .9; p.vz *= .9 } }
  for (let p of C.list) { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.scale.setScalar(Math.min(1, p.life * 2)); dm.updateMatrix(); C.mesh.setMatrixAt(n, dm.matrix); C.mesh.setColorAt(n, col.set(p.color)); n++ }
  dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1);
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true; if (C.mesh.instanceColor) C.mesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------
// Fotogramma
// ---------------------------------------------------------------------------------------------
const FLOOR_PH = ['dance', 'kiss', 'end'];
function seatOf(v, k) { let P = v.places[k.c]; return { x: P.x + P.tan.x * k.side * 1.05, z: P.z + P.tan.z * k.side * 1.05 } }
function floorOf(v, k) { let P = v.places[k.c], th = v.rot[k.c] || 0, c = Math.cos(th), sn = Math.sin(th), ax = P.tan.x * c - P.tan.z * sn, az = P.tan.x * sn + P.tan.z * c; return { x: P.fx + ax * k.side * .42, z: P.fz + az * k.side * .42 } }
const faceTo = (dx, dz) => Math.atan2(-dx, -dz);
const angLerp = (a, b, k) => { let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * k };
function frame(v, dt) {
  let r = v.r, m = r.mini, ctx = v.ctx, now = ctx.now();
  let s = v.sim = mySim(v), P = datePlan(s.seed), started = now >= m.startsAt, recap = m.stage === 'crownRecap';
  let et = (Math.min(now, m.deadline) - m.startsAt) / DT, t = Math.max(0, Math.floor(et)), ph = started ? phaseAt(P, Math.max(1, t)) : null;
  if (s.end) ph = P.ph.at(-1);
  let fid = focusId(v, s), fp = s.players.find(p => p.id === fid) || s.players[0], fq = partnerOf(s, fp);
  v.fp = fp; v.fq = fq; v.ph = ph; v.et = et;
  events(v, s, fp, ph);
  ui(v, s, fp, fq, ph, et, now);
  if (now - v.hudAt > 100) { v.hudAt = now; hud(v, s, fp, fq, ph, et, now) }
  if (recap && !v.recapShown && m.revealRows) { v.recapShown = true; showConclusion(v, m.revealRows) }
  if (!v.ready) return;
  let T = v.T, cam = v.camera, wt = performance.now() / 1000;
  v.stage.classList.toggle('ad-cine', now < m.startsAt - 3300);
  v.rot ||= s.couples.map(() => 0);
  let pk = ph?.k || 'tour', onFloor = FLOOR_PH.includes(pk) && !(pk === 'dance' && t < ph.t0 + 30), rel = ph ? et - ph.t0 : 0;
  // ---- Luci e ambiente ----
  let danceOn = pk === 'dance' || pk === 'kiss' || pk === 'end';
  v.dance = (v.dance || 0) + ((danceOn ? 1 : 0) - (v.dance || 0)) * (1 - Math.exp(-dt * 1.5));
  v.danceMat.emissiveIntensity = .2 + v.dance * (.55 + .35 * Math.sin(wt * 6));
  v.danceMat.map.offset.x = v.dance > .1 ? Math.floor(wt * 2) * .1 : 0;
  v.disco.rotation.y += dt * (.3 + v.dance * 1.4);
  v.discoSpots.forEach(({ cone, spot }, i) => { let a = wt * (.6 + i * .25) + i * 2.1, x = Math.cos(a) * 3, z = Math.sin(a) * 3, on = v.dance > .02; cone.visible = spot.visible = on; if (!on) return; spot.position.x = x; spot.position.z = z; spot.material.opacity = v.dance * .55; cone.material.opacity = v.dance * .07; let L = Math.hypot(x, ROOM_H - .9, z); cone.scale.set(.9, L, .9); cone.quaternion.setFromUnitVectors(v.down ||= new T.Vector3(0, -1, 0), (v.tv3 ||= new T.Vector3()).set(x, -(ROOM_H - .9), z).normalize()) });
  v.chandLight.intensity = 22 * (1 - v.dance * .5);
  for (let [i, f] of v.flames.entries()) { let fl = .85 + Math.sin(wt * 13 + i * 1.7) * .08 + Math.sin(wt * 23 + i) * .06; f.scale.y = (f.userData.h ??= f.scale.y) * fl; f.scale.x = (f.userData.w ??= f.scale.x) * (2 - fl) }
  // ---- Innamorati ----
  for (let [ci, c] of s.couples.entries()) {
    let boost = 0; for (let id of [c.a, c.b]) { let k = v.lovers.get(id); if (k && wt - k.loveT < .6 && pk === 'dance') boost = 1 }
    v.rot[ci] += dt * (onFloor ? (pk === 'dance' ? .45 + boost * 3 : pk === 'end' ? .25 : .1) : 0);
  }
  for (let p of s.players) {
    let k = v.lovers.get(p.id); if (!k) { k = makeLover(v, p, s); v.lovers.set(p.id, k) }
    let q = partnerOf(s, p), kq = q && v.lovers.get(q.id), seat = seatOf(v, k), fl = floorOf(v, k);
    // Posizione decisa dal tempo della serata (non dai fotogrammi): seduti al tavolo, poi due secondi di passeggiata fino alla pista.
    let walkU = pk === 'dance' ? ease(clamp((et - ph.t0 - 6) / 40, 0, 1)) : pk === 'kiss' || pk === 'end' ? 1 : 0, moving = walkU > 0 && walkU < 1;
    if (!k.init) { k.init = true; k.sit = 1; k.ry = faceTo(-v.places[k.c].tan.x * k.side, -v.places[k.c].tan.z * k.side) }
    k.x = lerp(seat.x, fl.x, walkU); k.z = lerp(seat.z, fl.z, walkU);
    k.sit += ((walkU > 0 ? 0 : 1) - k.sit) * (1 - Math.exp(-dt * 8));
    let other = kq ? { x: kq.x, z: kq.z } : { x: v.places[k.c].x, z: v.places[k.c].z };
    let wantRy = moving ? faceTo(fl.x - seat.x, fl.z - seat.z) : faceTo(other.x - k.x, other.z - k.z);
    k.ry = angLerp(k.ry, wantRy, 1 - Math.exp(-dt * 8));
    k.walk = moving ? (et - ph.t0) * .45 : 0;
    let d = moving ? 1 : 0;
    pose(v, s, p, q, k, kq, ph, et, wt, dt, moving && d > .1);
    k.g.position.set(k.x, 0, k.z); k.g.rotation.y = k.ry;
  }
  npcs(v, s, fp, ph, et, wt, dt);
  strand(v, s, fp, fq, ph, et);
  endingFx(v, s, fp, ph, et, wt, dt);
  updateParticles(v, dt);
  // ---- Telecamera ----
  let fk = v.lovers.get(fp.id), Pl = v.places[fk.c], Po = v.portrait, want, look, smooth = 3;
  if (onFloor) {
    let ang = Math.atan2(Pl.out.x, Pl.out.z) + Math.sin(wt * .12) * .5 + (pk === 'end' ? wt * .1 : 0), dist = pk === 'kiss' ? (Po ? 4.5 : 3) : pk === 'end' ? (Po ? 7 : 6) : (Po ? 5.4 : 4.4);
    let cx = Pl.fx, cz = Pl.fz; want = new T.Vector3(cx + Math.sin(ang) * dist, pk === 'kiss' ? (Po ? 2.3 : 1.7) : pk === 'end' ? 3 : 2.3, cz + Math.cos(ang) * dist); look = new T.Vector3(cx, pk === 'end' ? 1.5 : Po ? .62 : 1.25, cz);
    if (pk === 'end' && !Po) { let dx = cx - want.x, dz = cz - want.z, l = Math.hypot(dx, dz) || 1; look.x += dz / l * 2.2; look.z -= dx / l * 2.2 }
  } else {
    let near = pk === 'spag' ? .82 : 1, dist = (Po ? 5.3 : 4.1) * near, up = (Po ? 2.5 : 2.05) * (pk === 'spag' ? 1.05 : 1);
    want = new T.Vector3(Pl.x + Pl.out.x * dist, up, Pl.z + Pl.out.z * dist); look = new T.Vector3(Pl.x - Pl.out.x * .3, Po ? .95 : 1.05, Pl.z - Pl.out.z * .3);
    if (pk === 'letter' || pk === 'soul') { look.y += Po ? .35 : .15 }
  }
  if (!started) {
    let tour = now - (m.tourAt || m.startsAt - TOUR), toFollow = m.startsAt - 3300 - now, k0 = clamp(tour / (TOUR - 2500), 0, 1), a = 2.4 - k0 * 2.2;
    let orb = new T.Vector3(Math.sin(a) * lerp(12, 9, k0), lerp(5.6, 3.4, k0), Math.cos(a) * lerp(12, 9, k0)), ol = new T.Vector3(0, lerp(1.2, 1, k0), 0);
    let kk = toFollow > 0 ? 0 : ease(clamp(-toFollow / 2200, 0, 1));
    want = orb.lerp(want, kk); look = ol.lerp(look, kk); smooth = 30;
  }
  if (!v.camInit) { cam.position.copy(want); v.look = look.clone(); v.camInit = true }
  else { let qk = 1 - Math.exp(-dt * smooth); cam.position.lerp(want, qk); v.look.lerp(look, qk * 1.2) }
  if (v.shake > 0) { v.shake = Math.max(0, v.shake - dt); cam.position.x += (Math.random() - .5) * v.shake * .3; cam.position.y += (Math.random() - .5) * v.shake * .25 }
  cam.lookAt(v.look);
  v.keyLight.position.set(onFloor ? Pl.fx : Pl.x, ROOM_H - .2, onFloor ? Pl.fz : Pl.z); v.keyLight.target.position.set(onFloor ? Pl.fx : Pl.x, 0, onFloor ? Pl.fz : Pl.z);
  cam.updateMatrixWorld();
  // ---- Etichette ----
  let W = v.w, Hh = v.h, vec = v.tmpV || (v.tmpV = new T.Vector3());
  for (let p of s.players) {
    let k = v.lovers.get(p.id);
    vec.set(k.x, (k.sit > .5 ? 1.95 : 2.35) + (k.perch.visible ? .3 : 0), k.z).project(cam);
    let dd = cam.position.distanceTo(k.g.position), vis = vec.z < 1 && Math.abs(vec.x) < 1.1 && Math.abs(vec.y) < 1.1 && dd < 16 && (k.c === fk.c || !started);
    k.tagEl.style.display = vis ? 'flex' : 'none';
    if (vis) {
      k.tagEl.style.transform = `translate(${(vec.x * .5 + .5) * W}px,${(-vec.y * .5 + .5) * Hh}px) translate(-50%,-100%) scale(${clamp(5 / dd, .6, 1.1)})`; k.tagEl.style.zIndex = String(1000 - Math.round(dd * 10));
      if (k.shownH !== p.h) { k.shownH = p.h; k.cnt.textContent = started ? '💘' + p.h : '' }
      let showBub = wt < k.bubT; if (k.tagEl.classList.contains('bub') !== showBub) k.tagEl.classList.toggle('bub', showBub);
    }
  }
  v.renderer.render(v.scene, cam);
}
// Posa di ogni innamorato secondo la prova in corso.
function pose(v, s, p, q, k, kq, ph, et, wt, dt, walking) {
  let pk = ph?.k || 'tour', rel = ph ? et - ph.t0 : 0, sit = k.sit, seed = p.i * 1.7;
  let armX = 0, armZ = .18, armXR = null, armZR = null, lean = 0, headX = 0, headZ = 0, headY = 0, bounce = 0, mouthO = 0, blush = .15, heartEyes = wt - k.loveT < 1.1, eyesClosed = 0, letter = false, sweat = false, roll = 0;
  // Respiro e piccoli gesti.
  let breathe = Math.sin(wt * 2 + seed) * .012;
  if (sit > .5) { armX = 1.05; armZ = .2 }
  if (pk === 'tour' || pk === 'meet') { headZ = Math.sin(wt * .8 + seed) * .08; blush = .3; if (pk === 'meet' && rel < 40) { armXR = 2.6; armZR = -.3 + Math.sin(wt * 9) * .25 } }
  if (pk === 'eyes') { lean = .12 + Math.min(.12, p.spark * .03); blush = .3 + p.spark * .12; headX = -.05 }
  if (pk === 'letter') {
    let L = ph.letters.find(L => et >= L.show && et < L.due + 40); if (L) { let l = ph.letters.indexOf(L); letter = et < L.due + 4; armXR = letter ? 1.9 : armX; headX = letter ? .22 : 0; if (p.la[l] >= 0 && et < L.due) { headZ = Math.sin(wt * 3) * .06 } }
  }
  if (pk === 'soul') {
    let i = ph.qs.findIndex(Q => et >= Q.show && et < Q.due + 30), Q = ph.qs[i];
    if (Q && et < Q.due && p.sa[i] < 0) { armXR = 2.5; armZR = .7; headZ = .15; headX = -.05 }
    else if (Q && et >= Q.due) { let same = p.sa[i] >= 0 && q && p.sa[i] === q.sa[i]; if (same) { armX = 2.8; armZ = .5; heartEyes = true; bounce = Math.abs(Math.sin(wt * 10)) * .06 } else { armX = .6; armZ = 1.1; sweat = true; headZ = .2 } }
  }
  if (pk === 'spag') { let prog = clamp((p.slurp + (q?.slurp || 0)) / 64, 0, 1); lean = .05 + prog * .3; mouthO = et < ph.b ? .6 + Math.sin(wt * 20) * .3 : 0; if (p.meet && et >= ph.b) { eyesClosed = 1; heartEyes = false; blush = 1 } }
  if (pk === 'dance') {
    if (sit < .5 && !walking) { armX = 1.7; armZ = .35; let beat = Math.sin(wt * 5.2 + k.side); bounce = Math.abs(beat) * .05; roll = Math.sin(wt * 2.6) * .06; blush = .35 + p.sync * .06; headZ = Math.sin(wt * 2.6) * .1 }
    if (wt - k.stepT < .3) bounce += .1 * Math.sin((wt - k.stepT) / .3 * Math.PI);
  }
  if (pk === 'kiss') {
    let prog = clamp((et - ph.a) / (ph.b - ph.a), 0, 1), done = et > ph.b;
    if (!walking) { armX = 1.5; armZ = .3; lean = prog * .15; blush = .5 + prog * .5 }
    if (done) {
      let both = p.kiss >= 2 && q && q.kiss >= 2, dk = clamp((et - ph.b) / 12, 0, 1);
      if (both) { lean = .15 + dk * .35; eyesClosed = 1; blush = 1; armX = 2.1 } else if (p.kiss >= 2 || (q && q.kiss >= 2)) { lean = .15 + dk * .25; headY = .45 * k.side; eyesClosed = p.kiss >= 2 ? 1 : 0; blush = .9 } else { lean = dk < .5 ? dk * .8 : (1 - dk) * .8; mouthO = 1; sweat = true }
    }
  }
  if (pk === 'end') {
    let c = s.couples[p.c], fx = DATE_ENDINGS[c.end]?.[3] || 'hearts', happy = fx !== 'rain';
    if (happy) { armX = 2.7; armZ = .4 + Math.sin(wt * 6 + seed) * .2; bounce = Math.abs(Math.sin(wt * 6 + seed)) * .14; heartEyes = fx === 'hearts' || fx === 'fireworks'; blush = .8 } else { headX = .35; armX = .2; armZ = .1; sweat = true }
  }
  // Reazioni agli imprevisti (1,4 s).
  if (k.react && wt - k.react.at < 1.4) {
    let u = (wt - k.react.at) / 1.4, R = k.react;
    if (R.ok) { bounce += Math.sin(u * Math.PI) * .18; armX = 2.6; armZ = .5 }
    else { mouthO = 1; armX = 2.3; armZ = 1.3; roll += Math.sin(u * 30) * .08 * (1 - u); sweat = true; if (R.q === 'ex') { headY = .6 * k.side } }
  }
  // Applica.
  let L = k.legL, Rg = k.legR;
  k.rig.position.y = -.22 * sit + bounce + breathe;
  k.rig.rotation.x = -lean; k.rig.rotation.z = roll;
  L.rotation.x = Rg.rotation.x = 1.5 * sit;
  if (walking) { let sw = Math.sin(k.walk) * .6; L.rotation.x = sw; Rg.rotation.x = -sw; armX = -sw * .6; armZ = .15; k.rig.position.y += Math.abs(Math.sin(k.walk)) * .05 }
  k.armL.rotation.set(armX, 0, -armZ); k.armR.rotation.set(armXR ?? armX, 0, armZR ?? armZ);
  k.head.rotation.set(headX, headY, headZ);
  for (let e of k.eyes) { e.visible = !heartEyes; e.scale.y = eyesClosed ? .15 : (Math.sin(wt * 1.3 + seed * 3) > .985 ? .15 : 1) }
  for (let h of k.hearts) { h.visible = heartEyes; if (heartEyes) h.scale.setScalar(1 + Math.sin(wt * 10) * .15) }
  k.bm.opacity = clamp(blush, 0, 1) * .75;
  k.mouth.scale.set(1 - mouthO * .3, 1 + mouthO * .8, 1); k.lips.visible = eyesClosed > 0 && (pk === 'kiss' || pk === 'spag');
  k.letter.visible = letter; k.sweat.visible = sweat; if (sweat) k.sweat.position.y = .14 - ((wt * .6) % .3);
  k.stain.visible = !!p.stain;
  let perched = !!p.qbad.pigeon && (pk !== 'qte' || et > ph.w1 + 6 || ph.q !== 'pigeon'); k.perch.visible = perched; if (perched) { k.perch.rotation.y = Math.sin(wt * 2) * .5; k.perch.position.y = .38 + Math.abs(Math.sin(wt * 5)) * .02 }
  let soot = p.qbad.candle ? .45 : 0, chili = (p.qbad.chili && pk === 'qte' && ph.q === 'chili' && et > ph.w1) ? .5 : 0;
  k.skinM.color.copy(k.skin0).lerp(v.col.set(chili ? '#ff3a2a' : '#3a2a2a'), Math.max(soot, chili));
}

// I personaggi di contorno entrano in scena negli imprevisti (al tavolo della coppia seguita).
function walkTo(v, n, x, z, dt, speed = 2.6) {
  let dx = x - n.g.position.x, dz = z - n.g.position.z, d = Math.hypot(dx, dz), st = Math.min(d, dt * speed);
  if (d > .02) { n.g.position.x += dx / d * st; n.g.position.z += dz / d * st; n.g.rotation.y = angLerp(n.g.rotation.y, faceTo(dx, dz), 1 - Math.exp(-dt * 10)) }
  n.walk = d > .05 ? (n.walk || 0) + dt * 9 : 0; let sw = Math.sin(n.walk) * .6 * (d > .05 ? 1 : 0);
  n.legL.rotation.x = sw; n.legR.rotation.x = -sw; n.rig.position.y = Math.abs(Math.sin(n.walk)) * .04 * (d > .05 ? 1 : 0);
  return d;
}
// Entrata a tempo (indipendente dai fotogrammi): arriva di corsa dal centro della sala, resta, poi se ne va.
function visit(n, from, spot, rel, dt) {
  let uin = ease(clamp(rel / 18, 0, 1)), uout = ease(clamp((rel - 50) / 14, 0, 1)), u = uin - uout;
  let x = lerp(from.x, spot.x, u), z = lerp(from.z, spot.z, u), dx = x - n.g.position.x, dz = z - n.g.position.z, mv = Math.hypot(dx, dz) > .005;
  n.g.position.set(x, 0, z); if (mv) n.g.rotation.y = angLerp(n.g.rotation.y, faceTo(dx, dz), 1 - Math.exp(-dt * 14));
  let w = (uin > 0 && uin < 1) || (uout > 0 && uout < 1); n.walk = w ? rel * 1.1 : 0; let sw = Math.sin(n.walk) * .7 * (w ? 1 : 0);
  n.legL.rotation.x = sw; n.legR.rotation.x = -sw; n.rig.position.y = Math.abs(Math.sin(n.walk)) * .05 * (w ? 1 : 0);
  return w ? 1 : uin >= 1 && uout <= 0 ? 0 : 2;
}
function lookAtXZ(n, x, z, dt) { n.g.rotation.y = angLerp(n.g.rotation.y, faceTo(x - n.g.position.x, z - n.g.position.z), 1 - Math.exp(-dt * 6)) }
function npcs(v, s, fp, ph, et, wt, dt) {
  let fk = v.lovers.get(fp.id), Pl = v.places[fk.c], tb = v.tables[fk.c], act = ph?.k === 'qte' ? ph.q : '', rel = ph ? et - ph.t0 : 0, res = ph?.k === 'qte' ? fp.qa[ph.n] : 0;
  let inner = { x: Pl.x - Pl.out.x * 1.35, z: Pl.z - Pl.out.z * 1.35 };
  // Cameriere: gira tra i tavoli, oppure porta il vino e inciampa.
  let W = v.waiter;
  let far = { x: Pl.x - Pl.out.x * 6, z: Pl.z - Pl.out.z * 6 };
  if (act === 'wine' && rel < 64) {
    let d = visit(W, { x: far.x + Pl.tan.x * 2, z: far.z + Pl.tan.z * 2 }, inner, rel, dt); if (rel >= 63) W.g.position.set(W.home.x, 0, W.home.z);
    if (d < .1) lookAtXZ(W, Pl.x, Pl.z, dt);
    let trip = et >= ph.w0 && et < ph.w1 + 10; W.rig.rotation.x = trip ? -.45 + Math.sin(wt * 20) * .05 : 0; W.armR.rotation.set(trip ? 2.6 : 1.4, 0, .3); W.armL.rotation.set(trip ? 2.2 : 0, 0, -.6);
    if (et >= ph.w0 + 2 && v.wineThrown !== ph.t0) { v.wineThrown = ph.t0; let me = seatOf(v, fk); for (let i = 0; i < 14; i++)sparks(v, inner.x, 1.6, inner.z, 1, '#a8102a', .8, 2.5, 1, 1.6, 6); v.wineArc = { at: wt, x0: inner.x, z0: inner.z, x1: me.x, z1: me.z } }
    if (v.wineGlass) v.wineGlass.visible = et < ph.w0 + 2;
    W.stain.visible = res === 1 && et > ph.w1;
  } else {
    W.rig.rotation.x = 0; if (v.wineGlass) v.wineGlass.visible = true; W.stain.visible = false;
    let k = Math.floor(wt / 9) % 4, spots = [W.home, { x: -2, z: -6 }, { x: 4, z: 6.5 }, { x: -6, z: 2 }], sp = spots[k];
    let d = walkTo(v, W, sp.x, sp.z, dt, 1.4); W.armR.rotation.set(1.4, 0, .3); W.armL.rotation.set(0, 0, -.15);
    if (d < .1) W.rig.rotation.z = Math.sin(wt * 2) * .03;
  }
  // Volo del bicchiere di vino verso chi è al tavolo.
  if (v.wineArc && wt - v.wineArc.at < .5) { let u = (wt - v.wineArc.at) / .5, A = v.wineArc; sparks(v, lerp(A.x0, A.x1, u), 1.6 + Math.sin(u * Math.PI) * .6, lerp(A.z0, A.z1, u), 2, ['#a8102a', '#d8203a'], .3, .3, .4, 1.2, 2) }
  // L'ex entra dalla porta, cerca qualcuno… e se ti vede resta lì a fissarti.
  let X = v.ex;
  if (act === 'ex' && rel < 64) {
    X.g.visible = rel < 63;
    let spot = { x: Pl.x - Pl.out.x * 1.6 + Pl.tan.x * .9, z: Pl.z - Pl.out.z * 1.6 + Pl.tan.z * .9 }, d = visit(X, { x: far.x - Pl.tan.x * 2, z: far.z - Pl.tan.z * 2 }, spot, rel, dt);
    if (d < .1) { if (res === 2) { lookAtXZ(X, fk.x, fk.z, dt); X.armR.rotation.set(1.6, 0, .2); X.head.rotation.z = Math.sin(wt * 4) * .1 } else { X.head.rotation.y = Math.sin(wt * 2.4) * .9; X.armR.rotation.set(0, 0, .15) } }
  } else { X.g.visible = false; X.head.rotation.set(0, 0, 0); X.armR.rotation.set(0, 0, .15) }
  // Il violinista stonato.
  let V = v.violinist, playing2 = true;
  if (act === 'violin' && rel < 64) { let spot = { x: Pl.x - Pl.out.x * 1.25 - Pl.tan.x * 1, z: Pl.z - Pl.out.z * 1.25 - Pl.tan.z * 1 }, d = visit(V, far, spot, rel, dt); if (rel >= 63) V.g.position.set(V.home.x, 0, V.home.z); if (d < .1) lookAtXZ(V, Pl.x, Pl.z, dt); if (d < .3 && Math.random() < dt * 6) sparks(v, V.g.position.x, 2, V.g.position.z, 1, ['#ffd24a', '#ff9ac6'], .6, 1.2, 1.2, 1.4, -.2) }
  else { let d = walkTo(v, V, V.home.x, V.home.z, dt, 2); if (d < .1) lookAtXZ(V, 0, 0, dt) }
  if (playing2) { V.armR.rotation.set(1.2, 0, .5 + Math.sin(wt * (act === 'violin' ? 9 : 4)) * .35); V.armL.rotation.set(1.9, 0, -.9) }
  // Il piccione.
  let B = v.pigeon, wings = B.userData.wings;
  if (act === 'pigeon' && rel < 60) {
    let from = { x: Pl.x - Pl.out.x * 6, y: 4.2, z: Pl.z - Pl.out.z * 6 }, over = { x: Pl.x, y: 2.4, z: Pl.z }, u = clamp((et - ph.t0) / 16, 0, 1);
    let perchNow = res === 2 && et > ph.w1 + 6, away = res === 1 && et > ph.w1;
    B.visible = !perchNow;
    if (away) { let u2 = clamp((et - ph.w1) / 20, 0, 1); B.position.set(lerp(over.x, from.x, u2), lerp(over.y, 5.5, u2), lerp(over.z, from.z, u2)) }
    else if (res === 2) { let u2 = clamp((et - ph.w1) / 6, 0, 1), hd = seatOf(v, fk); B.position.set(lerp(over.x, hd.x, u2), lerp(over.y, 1.9, u2), lerp(over.z, hd.z, u2)) }
    else B.position.set(lerp(from.x, over.x, ease(u)) + Math.sin(wt * 3) * .3, lerp(from.y, over.y, ease(u)) + Math.sin(wt * 5) * .15, lerp(from.z, over.z, ease(u)) + Math.cos(wt * 3) * .3);
    B.rotation.y = wt * 2; for (let [i, w] of wings.entries()) w.rotation.z = (i ? -1 : 1) * (.3 + Math.sin(wt * 30) * .9);
  } else B.visible = false;
  // La candela che fa prendere fuoco al menu.
  for (let [i, T2] of v.tables.entries()) {
    let fire = act === 'candle' && i === fk.c && et >= ph.w0 && et < ph.w1 + 14 && res !== 1, f = T2.flame;
    f.scale.set((f.userData.w || .12) * (fire ? 4 : 1), (f.userData.h || .22) * (fire ? 4.5 : 1), 1);
    if (fire && Math.random() < dt * 30) sparks(v, T2.g.position.x + (Math.random() - .5) * .3, 1.2, T2.g.position.z + (Math.random() - .5) * .3, 1, ['#ffd24a', '#ff7a1a', '#ff3a00'], .4, 2.4, .7, 1.4, -1);
    let burnt = s.players.some(p => p.c === i && p.qbad.candle); T2.menu.material.color.set(burnt ? '#1a1010' : '#7a1a2a');
  }
}
// Lo spaghetto condiviso tra le due bocche.
function strand(v, s, fp, fq, ph, et) {
  let T = v.T, show = ph?.k === 'spag' && et >= ph.a - 10 && fq && !(fp.meet && et > ph.b + 20) && et < ph.t1 - 4;
  v.strand.visible = !!show; if (!show) return;
  let a = v.lovers.get(fp.id), b = v.lovers.get(fq.id), pa = new T.Vector3(), pb = new T.Vector3();
  a.head.localToWorld(pa.set(0, -.12, -.33)); b.head.localToWorld(pb.set(0, -.12, -.33));
  let tb = v.tables[a.c].g.position, prog = clamp((fp.slurp + fq.slurp) / 64, 0, 1), sag = (1 - prog) * .35, wig = Math.sin(performance.now() / 60) * .02;
  let mid = new T.Vector3(tb.x, .86 + (1 - sag) * .0, tb.z).lerp(pa.clone().lerp(pb, .5), prog * .9); mid.y += wig;
  let curve = new T.CatmullRomCurve3([pa, pa.clone().lerp(mid, .5).setY(lerp(pa.y, mid.y, .5) - sag * .3), mid, pb.clone().lerp(mid, .5).setY(lerp(pb.y, mid.y, .5) - sag * .3), pb]);
  v.strand.geometry.dispose(); v.strand.geometry = new T.TubeGeometry(curve, 24, .014, 5, false);
}
// Effetti del finale della coppia seguita.
function endingFx(v, s, fp, ph, et, wt, dt) {
  let c = s.couples[fp.c], on = ph?.k === 'end' && c?.end, fx = on ? DATE_ENDINGS[c.end][3] : '', P = v.places[fp.c] || v.places[0];
  v.cloud.visible = fx === 'rain';
  if (!on) return;
  if (fx === 'rain') { v.cloud.position.set(P.fx, 3.1 + Math.sin(wt * 2) * .05, P.fz); if (Math.random() < dt * 40) sparks(v, P.fx + (Math.random() - .5) * 1.2, 2.9, P.fz + (Math.random() - .5) * .5, 1, '#8ac8ff', .05, 0, 1, .9, 9) }
  if ((fx === 'fireworks' || fx === 'disco') && Math.random() < dt * 1.6) { let a = Math.random() * 6.28, x = Math.cos(a) * 3, z = Math.sin(a) * 3, col = [['#ff4f9a', '#ffd0e4'], ['#ffd24a', '#fff'], ['#5ac8ff', '#c8f0ff'], ['#b46bff', '#ffc2ff']][Math.floor(Math.random() * 4)]; sparks(v, x, 4.4 + Math.random(), z, 46, col, 3.2, .4, 1.4, 1.6, 1.5); sfx(v, 'firework', .25) }
  if (fx === 'hearts' && Math.random() < dt * 8) hearts(v, P.fx + (Math.random() - .5) * 2, .4, P.fz + (Math.random() - .5) * 2, 1, .5, 1.1);
  if (fx === 'confetti' && Math.random() < dt * 3) confetti(v, P.fx, 3.6, P.fz, 8);
  if (fx === 'wine' && Math.random() < dt * 3) confetti(v, P.fx, 3.6, P.fz, 6, ['#a8123a', '#7a0a1a', '#d8203a']);
  if (fx === 'fire' && Math.random() < dt * 30) sparks(v, P.x + (Math.random() - .5) * .8, .9, P.z + (Math.random() - .5) * .8, 1, ['#ffd24a', '#ff7a1a', '#ff3a00', '#555'], .5, 2.6, 1, 2, -1.5);
  if (fx === 'disco') { v.dance = 1 }
}

// ---------------------------------------------------------------------------------------------
// Interfaccia
// ---------------------------------------------------------------------------------------------
const ENDING_COLS = { fireworks: ['#ff5a9a', '#2a1a7a'], hearts: ['#ff8ac0', '#b0104a'], disco: ['#c46bff', '#2a0a6a'], confetti: ['#ffb35a', '#e0306f'], rain: ['#6a7a9a', '#1a2440'], wine: ['#c8123a', '#3a0418'], fire: ['#ff7a1a', '#6a0a0a'] };
function clueText(c) { let tr = DATE_TRAITS[c.cat][c.val]; return (c.pos ? tr[0] : '🚫' + tr[0]) + ' ' + (c.pos ? tr[2] : tr[3]) }
const clueOk = (c, tr) => c.pos ? tr[c.cat] === c.val : tr[c.cat] !== c.val;
function ctlMode(v, ph, et, me) {
  if (!ph || !playing(v) || v.ctx.watch || v.sim?.end) return 'none';
  let k = ph.k;
  if (k === 'eyes') return et >= ph.a - 4 && me.k < ph.beats.length ? 'tap' : 'none';
  if (k === 'dance') return et >= ph.a - 4 && me.dk < ph.arrows.length ? 'keys' : 'none';
  if (k === 'qte') return et >= ph.w0 - 4 && et <= ph.w1 + 10 ? 'keys' : 'none';
  if (k === 'letter') return ph.letters.some(L => et >= L.show && et < L.due + 40) ? 'choices' : 'none';
  if (k === 'soul') return ph.qs.some(Q => et >= Q.show && et < Q.due + 30) ? 'choices' : 'none';
  if (k === 'spag') return et >= ph.a - 4 && et < ph.b + 16 ? 'tap' : 'none';
  if (k === 'kiss') return et >= ph.a - 4 && et < ph.b + 24 ? 'tap' : 'none';
  return 'none';
}
function ui(v, s, me, partner, ph, et, now) {
  let st = v.stage, U = v.ui, $ = id => U[id] || (U[id] = st.querySelector('#' + id));
  let pk = ph?.k || '', mine = playing(v) && !v.ctx.watch;
  let mode = ctlMode(v, ph, et, me); if (st.dataset.ctl !== mode) st.dataset.ctl = mode;
  let tap = $('ad-tapl'), tl = pk === 'spag' ? 'RISUCCHIA!' : pk === 'kiss' ? 'BACIO!' : 'PREMI A TEMPO'; if (tap.textContent !== tl) tap.textContent = tl;
  // Titolo della prova.
  let tShow = ph && ((ph.a && et >= ph.t0 && et < ph.a) || (pk === 'qte' && et >= ph.t0 && et < ph.w0)), tKey = tShow ? pk + ph.t0 : '';
  if (tKey !== U.tKey) {
    U.tKey = tKey; let el = $('ad-title');
    if (!tShow) { el.style.display = 'none'; if (v.bq?.length) setTimeout(() => { if (view === v && !v.ui.tKey && v.bq.length) banner(v, ...v.bq.shift()) }, 150) }
    else {
      let I = PHASE_INFO[pk];
      if (pk === 'qte') { let Q = DATE_QTE[ph.q]; el.className = 'ad-title qte'; el.innerHTML = `<small>⚠️ IMPREVISTO ${ph.n + 1} DI 4</small><h2>${Q.icon} ${esc(Q.name)}</h2><p>Premi il tasto giusto, svelto!</p>` }
      else { el.className = 'ad-title'; el.innerHTML = `<small>PROVA ${PHASE_NO[pk]} DI 6</small><h2>${I[0]} ${esc(I[1])}</h2><p>${esc(I[2])}</p>` }
      el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      v.bq = []; let bn = $('ad-banner'); if (bn) bn.style.display = 'none'; v.bannerUntil = 0;
    }
  }
  // Il destino ha scelto.
  let meetOn = pk === 'meet' && et > 4 && et < ph.t1 - 4, mk = meetOn ? me.id : '';
  if (U.meetK !== mk) {
    U.meetK = mk; let el = $('ad-meet');
    if (!meetOn) el.style.display = 'none';
    else {
      let pid = partner?.id, others = s.couples.filter(c => c.i !== me.c).map(c => `<span class="oc">${avatar(v, c.a)}${avatar(v, c.b)} ${esc(shipName(name(v, c.a), name(v, c.b)) || '')}</span>`).join('');
      let cc0 = s.couples[me.c], sh = shipName(name(v, cc0.a), name(v, cc0.b));
      el.innerHTML = `<small>💘 IL DESTINO HA SCELTO</small><h2>${mine ? 'Il tuo appuntamento al buio è…' : 'Coppia di ' + esc(name(v, me.id))}</h2><div class="ad-pair"><figure>${avatar(v, me.id)}<figcaption>${mine ? 'TU' : esc(name(v, me.id))}</figcaption></figure><span class="hb">💘</span><figure>${avatar(v, pid)}<figcaption>${esc(name(v, pid))}</figcaption></figure></div>${sh ? `<span class="ship">#${esc(sh)}</span>` : ''}${pid === NPC ? '<p>Siete in numero dispari: stasera ceni con un misterioso ammiratore mascherato!</p>' : ''}${others ? `<div class="ad-others">${others}</div>` : ''}`;
      el.style.display = 'block'; sfx(v, 'heart');
    }
  }
  // Riquadro a tempo: cuore (occhi), freccia (ballo), imprevisto.
  let box = $('ad-box'), bk = '', q = null, lead = 26;
  if (pk === 'eyes' && et >= ph.a) { q = ph.beats[me.k]; if (q && et >= q.t - lead) bk = 'e' + me.k; else q = null }
  else if (pk === 'dance' && et >= ph.a) { q = ph.arrows[me.dk]; if (q && et >= q.t - lead) bk = 'd' + me.dk; else q = null }
  else if (pk === 'qte' && et >= ph.w0 && et <= ph.w1 + 10) bk = 'q' + ph.n;
  if (!mine && pk !== 'qte') bk = '';
  if (bk !== U.bk) {
    U.bk = bk; box.style.display = bk ? 'flex' : 'none'; box.classList.toggle('isqte', pk === 'qte');
    let icon = $('ad-icon');
    if (bk[0] === 'e') { icon.innerHTML = HEART_SVG; icon.style.setProperty('--dc', '#ff4f8a'); beatAt(v, (q.t - et) * DT / 1000, 660) }
    else if (bk[0] === 'd') { icon.innerHTML = arrowSvg(q.d); icon.style.setProperty('--dc', BTN_COLORS[q.d]); beatAt(v, (q.t - et) * DT / 1000, 880) }
    else if (bk[0] === 'q') { let Q = DATE_QTE[ph.q]; icon.innerHTML = `<span style="font-size:3.4rem">${Q.icon}</span>`; $('ad-qcmd').innerHTML = `${esc(Q.cmd)}! <span style="display:inline-block;width:22px;height:22px;vertical-align:-4px;fill:${BTN_COLORS[ph.b]}">${arrowSvg(ph.b)}</span>` }
    for (let el of st.querySelectorAll('.ad-key')) el.classList.toggle('want', (bk[0] === 'd' && +el.dataset.b === q?.d) || (bk[0] === 'q' && +el.dataset.b === ph.b && mine && !me.qa[ph.n]));
  }
  let ring = $('ad-ring');
  if (q && bk) { let left = q.t - et, sc = left > 0 ? 1 + left / lead * 1.5 : Math.max(.82, 1 + left / GOOD * .18); ring.style.opacity = left > -GOOD ? clamp(1.4 - left / lead, .2, 1) : 0; ring.style.transform = `scale(${sc})` } else ring.style.opacity = 0;
  if (bk[0] === 'q') { $('ad-qbar').style.transform = `scaleX(${clamp((ph.w1 - et) / (ph.w1 - ph.w0), 0, 1)})`; if (me.qa[ph.n]) for (let el of st.querySelectorAll('.ad-key.want')) el.classList.remove('want') }
  // Lettere anonime.
  let L = pk === 'letter' ? ph.letters.find(L => et >= L.show && et < L.due + 40) : null, li = L ? ph.letters.indexOf(L) : -1, lk = L ? li + (et > L.due ? 'r' : '') : '';
  if (U.letK !== lk) {
    U.letK = lk; let el = $('ad-letter');
    if (!L) el.style.display = 'none';
    else {
      let rev = et > L.due, my = me.la[li], ok = my === L.right;
      el.innerHTML = `<span class="cnt" id="ad-lcnt">💌 LETTERA ${li + 1} DI 2</span><span class="seal">💌</span><h3>${esc(LETTER_OPEN[L.open])}</h3><ul>${L.clues.map(c => `<li>${esc(clueText(c))}</li>`).join('')}</ul><p>— ${esc(LETTER_CLOSE[L.close])}</p><div class="how">🔎 Chi l’ha scritta? Cerca chi ha <b>tutti</b> questi dettagli sotto il nome${L.clues.some(c => !c.pos) ? ' · 🚫 = non ce l’ha' : ''}</div><div class="res ${rev ? 'on ' + (ok ? 'ok' : 'ko') : ''}">${rev ? (ok ? '🎯 Indovinato! Era ' + esc(DATE_SUSPECTS[L.sus[L.right]][1]) + (me.lt[li] - L.show <= 100 ? ' · +6 cuori (velocissimo!)' : ' · +4 cuori') : (my < 0 ? '⌛ Niente risposta: era ' : '❌ Sbagliato: era ') + esc(DATE_SUSPECTS[L.sus[L.right]][1]) + '!') : ''}</div>`;
      if (!rev) { el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; sfx(v, 'letter') } else el.style.display = 'block';
      U.chK = '';
    }
  }
  // Anima gemella.
  let Qi = pk === 'soul' ? ph.qs.findIndex(Q => et >= Q.show && et < Q.due + 30) : -1, Q = Qi >= 0 ? ph.qs[Qi] : null, qk = Q ? Qi + (et > Q.due ? 'r' : '') : '';
  if (U.qK !== qk) {
    U.qK = qk; let el = $('ad-quest');
    if (!Q) el.style.display = 'none';
    else {
      let rev = et > Q.due, D = DATE_QUESTIONS[Q.q], same = rev && me.sa[Qi] >= 0 && partner && me.sa[Qi] === partner.sa[Qi];
      el.innerHTML = `<small>🔮 DOMANDA ${Qi + 1} DI 4 · RISPONDI COME IL TUO PARTNER</small>${rev ? '' : '<p class="hint" id="ad-qhint"></p>'}<h3>${esc(D[0])}</h3><i><u id="ad-qtime"></u></i><div class="res ${rev ? 'on' : ''}">${rev ? (same ? '💞 Stessa risposta! +3 cuori a testa' : me.sa[Qi] < 0 ? '⌛ Non hai risposto…' : '😅 Risposte diverse…') : ''}</div>`;
      el.style.display = 'block'; U.chK = ''; if (rev) sfx(v, same ? 'spark' : 'wah', .7);
    }
  }
  // Le 4 scelte (sospettati o risposte).
  let chK = L ? 'L' + li + (et > L.due ? 'r' : '') + me.la[li] : Q ? 'Q' + Qi + (et > Q.due ? 'r' : '') + me.sa[Qi] : '';
  if (U.chK !== chK && chK) {
    U.chK = chK;
    for (let el of st.querySelectorAll('.ad-ch')) {
      let b = +el.dataset.b, e = el.querySelector('.e'), tt = el.querySelector('.t'), who = el.querySelector('.who'), cls = ['ad-ch'];
      if (L) {
        let su = DATE_SUSPECTS[L.sus[b]], rev = et > L.due, tr = L.traits[b].map((x, c) => { let hit = rev && b === L.right && L.clues.some(q => q.cat === c); return `<span class="${hit ? 'ok' : ''}" title="${esc(DATE_TRAITS[c][x][1])}">${DATE_TRAITS[c][x][0]}</span>` }).join('');
        e.textContent = su[0]; tt.innerHTML = `${esc(su[1])}<small class="tr">${tr}</small>`; if (me.la[li] === b) cls.push('sel'); if (rev) cls.push(b === L.right ? 'right' : me.la[li] === b ? 'wrong' : 'dim');
        who.innerHTML = rev && partner && partner.la[li] === b ? avatar(v, partner.id) : '';
      } else {
        let D = DATE_QUESTIONS[Q.q], txt = D[1][b], sp = txt.indexOf(' ');
        e.textContent = txt.slice(0, sp); tt.textContent = txt.slice(sp + 1);
        let rev = et > Q.due; if (me.sa[Qi] === b) cls.push('sel');
        if (rev) { let mm = me.sa[Qi] === b, pp = partner && partner.sa[Qi] === b; if (mm && pp) cls.push('match'); else if (!mm && !pp) cls.push('dim'); who.innerHTML = (mm ? avatar(v, me.id) : '') + (pp ? avatar(v, partner.id) : '') } else who.innerHTML = '';
      }
      el.className = cls.join(' ');
    }
  }
  if (Q && et <= Q.due) for (let p of [me, partner]) { let k = p && v.lovers.get(p.id); if (k && p.sa[Qi] >= 0) { let em = '💭' + DATE_QUESTIONS[Q.q][1][p.sa[Qi]].split(' ')[0]; if (k.bub.textContent !== em) k.bub.textContent = em; k.bubT = performance.now() / 1000 + .3 } }
  if (Q && et <= Q.due) { let h = st.querySelector('#ad-qhint'); if (h) { let pa = partner?.sa[Qi] ?? -1, mi = me.sa[Qi], txt = pa >= 0 ? '💭 ' + (partner.npc ? 'Il tuo partner' : name(v, partner.id)) + ' pensa a ' + DATE_QUESTIONS[Q.q][1][pa].split(' ')[0] + (mi < 0 ? ' · seguilo!' : mi === pa ? ' · siete d’accordo!' : ' · cambia idea?') : mi >= 0 ? '💭 Hai risposto per primo: il partner vede la tua idea' : '💭 Chi risponde per primo fa vedere la sua idea all’altro'; if (h.textContent !== txt) h.textContent = txt } }
  if (Q && et <= Q.due) { let u = $('ad-qtime') || st.querySelector('#ad-qtime'); if (u) u.style.transform = `scaleX(${clamp((Q.due - et) / (Q.due - Q.show), 0, 1)})` }
  if (L && et <= L.due) { let c = st.querySelector('#ad-lcnt'); if (c) { let txt = '💌 LETTERA ' + (li + 1) + ' DI 2 · ⏳ ' + Math.max(0, Math.ceil((L.due - et) * DT / 1000)) + ' s'; if (c.textContent !== txt) c.textContent = txt } }
  // Lo spaghetto.
  let spOn = pk === 'spag' && et >= ph.a - 4 && et < ph.t1 - 2, sp = $('ad-spag');
  if (sp.style.display !== (spOn ? 'block' : 'none')) { sp.style.display = spOn ? 'block' : 'none'; if (spOn && partner) $('ad-sav').innerHTML = avatar(v, me.id, 'l') + avatar(v, partner.id, 'r') }
  if (spOn && partner) {
    let a = me.slurp / 64 * 100, b = partner.slurp / 64 * 100; if (a + b > 100) { let k = 100 / (a + b); a *= k; b *= k }
    $('ad-sl').style.width = a + '%'; $('ad-sr').style.width = b + '%';
    let txt = et < ph.b ? '🍝 Tocca a raffica! ' + me.slurp + ' risucchi' : me.meet ? '💋 Vi siete incontrati a metà! +3 cuori' : '💔 Lo spaghetto si è spezzato…'; let stx = $('ad-st'); if (stx.textContent !== txt) stx.textContent = txt;
  }
  // Il bacio.
  let kOn = pk === 'kiss' && et >= ph.a - 4 && et < ph.b + 24, kp = $('ad-kissp');
  if (kp.style.display !== (kOn ? 'block' : 'none')) kp.style.display = kOn ? 'block' : 'none';
  if (kOn) { let pos = me.kiss >= 0 && me.kt ? dateKissPos(me.kt - ph.a) : dateKissPos(Math.max(0, et - ph.a)); $('ad-mk').style.left = (pos * 100).toFixed(1) + '%' }
  // Copertina della fanfic.
  let cv = $('ad-cover'), cOn = pk === 'end' && et >= ph.t0 + 10 && !!s.couples[me.c]?.end && v.r.mini.stage !== 'crownRecap', ck = cOn ? me.c + s.couples[me.c].end : '';
  if (U.cK !== ck) {
    U.cK = ck;
    if (!cOn) cv.style.display = 'none';
    else {
      let c = s.couples[me.c], E = DATE_ENDINGS[c.end], col = ENDING_COLS[E[3]] || ENDING_COLS.hearts, sh = shipName(name(v, c.a), name(v, c.b));
      let shelf = s.couples.filter(x => x.i !== me.c && x.end).map(x => { let F = DATE_ENDINGS[x.end]; return `<div><b>${F[0]}</b>${avatar(v, x.a)}${avatar(v, x.b)}<span class="nm">${esc(F[1])}<small>«${esc(x.title)}»</small></span></div>` }).join('');
      cv.innerHTML = `<div class="ad-book" style="--c1:${col[0]};--c2:${col[1]}"><span class="pub">STAR PARTY FANFIC · ${s.couples[me.c].total} 💘</span><h2>${esc(c.title)}</h2><div class="duo">${avatar(v, c.a)}<i>${E[0]}</i>${avatar(v, c.b)}</div><span class="names">${esc(name(v, c.a))} &amp; ${esc(name(v, c.b))}${sh ? `<br><span class="ship">#${esc(sh)}</span>` : ''}</span><div class="end"><b>${E[0]} ${esc(E[1])}</b>${esc(E[2])}</div><span class="stars">${'★'.repeat(c.stars || 1)}${'☆'.repeat(5 - (c.stars || 1))}</span></div>${shelf ? `<div class="ad-shelf">${shelf}</div>` : ''}`;
      cv.style.display = 'flex'; sfx(v, ['rain'].includes(E[3]) ? 'sad' : 'win', .8);
    }
  }
}
function fmt(ms) { let sec = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') }
function hud(v, s, me, partner, ph, et, now) {
  let r = v.r, m = r.mini, st = v.stage, ctx = v.ctx, started = now >= m.startsAt, U = v.ui;
  const set = (sel, val) => { let el = st.querySelector(sel) || st.closest('.ad-wrap')?.querySelector(sel); if (el && el.textContent !== String(val)) { el.textContent = val; return el } };
  let spect = !playing(v) || !!ctx.watch; st.classList.toggle('ad-spect', spect);
  let left = started ? (s.end ? 0 : m.deadline - now) : DATE_MS; set('#ad-clock', fmt(left));
  let c = s.couples[me.c], tot = s.players.filter(p => p.c === me.c).reduce((n, p) => n + p.h, 0);
  let e1 = set('#ad-h', me.h); if (e1) { let ch = st.querySelector('#ad-mh'); ch.classList.remove('pop'); void ch.offsetWidth; ch.classList.add('pop') }
  set('#ad-c', tot);
  let pid = partner?.id, phn = ph ? (PHASE_INFO[ph.k][0] + ' ' + (ph.k === 'qte' ? DATE_QTE[ph.q].name : PHASE_INFO[ph.k][1])) : '🌙 Arrivo al ristorante', sh = shipName(name(v, s.couples[me.c].a), name(v, s.couples[me.c].b)), ck = me.id + '|' + pid + '|' + phn;
  if (U.coupleK !== ck) { U.coupleK = ck; st.querySelector('#ad-couple').innerHTML = `${avatar(v, me.id)}<b>${playing(v) && !ctx.watch ? 'TU' : esc(name(v, me.id))}</b><span class="ad-hrt">💘</span><b>${esc(name(v, pid))}</b>${avatar(v, pid)}<span class="ad-ph"><small>${sh ? '#' + esc(sh) : 'COPPIA'}</small><em>${esc(phn)}</em></span>` }
  // Classifica delle coppie.
  let rows = s.couples.map(cc => ({ cc, t: s.players.filter(p => p.c === cc.i).reduce((n, p) => n + p.h, 0) })).sort((a, b) => b.t - a.t);
  let bh = rows.map((x, i) => `<div class="${x.cc.i === me.c ? 'me' : ''}">${i + 1}° ${avatar(v, x.cc.a)}${avatar(v, x.cc.b)}<span class="nm">${esc(shipName(name(v, x.cc.a), name(v, x.cc.b)) || name(v, x.cc.a))}</span><b>${x.t} 💘</b></div>`).join('');
  if (U.boardH !== bh) { U.boardH = bh; st.querySelector('#ad-board').innerHTML = bh }
  if (spect) { set('#ad-spec-name', name(v, me.id) + ' 💘 ' + name(v, pid)); st.querySelector('#ad-spec')?.style.setProperty('--ink', colorOf(v, me.id)) }
  let intro = st.querySelector('#ad-intro'), showIntro = now < m.startsAt - 3300 && now >= (m.tourAt || 0) + 1200; if (intro.style.display !== (showIntro ? 'block' : 'none')) intro.style.display = showIntro ? 'block' : 'none';
  let cEl = st.querySelector('#ad-count'), l2 = m.startsAt - now, n = l2 > 0 && l2 <= 3300 ? Math.ceil(l2 / 1100) : l2 <= 0 && l2 > -800 ? 0 : -1;
  if (n !== v.count) { v.count = n; if (n < 0) cEl.style.display = 'none'; else { cEl.style.display = 'grid'; cEl.innerHTML = n ? '<span>' + n + '</span>' : '<span class="go">BUONA CENA!</span>'; try { ctx.sfx?.(n ? 'count' : 'go') } catch { } } }
  void c;
}
function banner(v, text, sub, ms = 1300, kind = '') {
  let b = v.stage.querySelector('#ad-banner'); if (!b) return;
  let now = performance.now(), busy = now < (v.bannerUntil || 0) || v.ui.tKey;
  if (busy) { v.bq ||= []; if (v.bq.length < 2) v.bq.push([text, sub, ms, kind]); return }
  v.bannerUntil = now + ms;
  b.className = 'ad-banner ' + kind; b.innerHTML = esc(text) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.style.display = 'block'; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(v.bannerT); v.bannerT = setTimeout(() => { if (view !== v) return; b.style.display = 'none'; v.bannerUntil = 0; setTimeout(() => { if (view === v && v.bq?.length && !v.ui.tKey) banner(v, ...v.bq.shift()) }, 120) }, ms);
}
function judgeFx(v, txt, g) {
  let st = v.stage, el = st.querySelector('#ad-judge'), fr = st.querySelector('#ad-frame');
  if (el) { el.textContent = txt; el.className = 'ad-judge g' + g; void el.offsetWidth; el.classList.add('on') }
  if (fr && g < 3) { fr.classList.remove('perfect', 'good', 'bad'); void fr.offsetWidth; fr.classList.add(g === 2 ? 'perfect' : g === 1 ? 'good' : 'bad'); clearTimeout(v.frT); v.frT = setTimeout(() => fr.classList.remove('perfect', 'good', 'bad'), 260) }
}
function flash(v) { let f = v.stage.querySelector('#ad-flash'); if (!f) return; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on') }
function headPos(v, k) { return { x: k.x, y: k.sit > .5 ? 1.45 : 1.65, z: k.z } }

// ---------------------------------------------------------------------------------------------
// Eventi della simulazione → suoni, scritte, particelle.
// ---------------------------------------------------------------------------------------------
function events(v, s, fp, ph) {
  let uid = fp.id, mineP = playing(v) && !v.ctx.watch, last = s.ev.at(-1)?.n ?? 0, wt = performance.now() / 1000;
  if (v.evSeen < 0) { v.evSeen = last; return }
  if (last < v.evSeen) v.evSeen = s.ev[0] ? s.ev[0].n - 1 : last;
  let fc = fp.c;
  for (let e of s.ev) {
    if (e.n <= v.evSeen) continue;
    let mine = e.id === uid && mineP, p = s.players.find(q => q.id === e.id), k = v.lovers.get(e.id), inCouple = p && p.c === fc, hp = k ? headPos(v, k) : null;
    if (e.k === 'beat' || e.k === 'step') {
      if (mine) { judgeFx(v, e.g === 2 ? (e.k === 'beat' ? 'OCCHI DOLCI!' : 'PERFETTO!') : e.g === 1 ? 'BUONO' : e.k === 'step' ? (e.wrong ? 'PESTONE!' : 'FUORI TEMPO!') : 'SGUARDO PERSO', e.g); sfx(v, e.g === 2 ? 'perfect' : e.g === 1 ? 'good' : 'miss', e.g ? .7 : .9); if (!e.g) v.shake = .2 }
      if (k && e.k === 'step') k.stepT = wt;
      if (k && inCouple && e.g === 2 && v.ready) sparks(v, hp.x, hp.y + .4, hp.z, 4, ['#ffd0e4', '#ffffff'], 1, 1.2, .4, .8);
      if (k && inCouple && e.g === 0 && e.k === 'step' && v.ready) { let q = partnerOf(s, p), kq = q && v.lovers.get(q.id); if (kq) { kq.react = { at: wt, ok: 0, q: 'step' }; sparks(v, kq.x, .2, kq.z, 8, ['#ffffff', '#ffe35a'], 1.4, 1.2, .4, 1) } }
    }
    else if (e.k === 'spark' || e.k === 'sync') {
      let q = s.players.find(x => x.id === e.with), kq = q && v.lovers.get(q.id);
      if (k) k.loveT = wt; if (kq) kq.loveT = wt;
      if (inCouple || q?.c === fc) {
        if (v.ready && k && kq) { let a = headPos(v, k), b = headPos(v, kq); hearts(v, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 10, .5, 1.4) }
        sfx(v, 'spark', .8); if (mineP && (e.id === uid || e.with === uid)) { let j = v.stage.querySelector('#ad-judge'); if (j && !j.querySelector('small')) j.insertAdjacentHTML('beforeend', `<small>${e.k === 'spark' ? '✨ SCINTILLA +1' : '💞 ARMONIA +1'}</small>`) }
      }
    }
    else if (e.k === 'pick') { if (mine) sfx(v, 'swish', .6) }
    else if (e.k === 'letter') { if (mine) { sfx(v, e.ok ? 'heart' : 'wah', .8); if (e.ok && v.ready && k) hearts(v, hp.x, hp.y + .3, hp.z, 8) } }
    else if (e.k === 'ans') { if (mine) sfx(v, 'swish', .5) }
    else if (e.k === 'soul') { if ((inCouple || s.players.find(x => x.id === e.with)?.c === fc) && e.same && v.ready && k) { let q = v.lovers.get(e.with); for (let kk of [k, q]) if (kk) { kk.loveT = wt; let h = headPos(v, kk); hearts(v, h.x, h.y + .3, h.z, 6) } } }
    else if (e.k === 'qte') {
      if (k) k.react = { at: wt, ok: e.ok, q: e.q };
      let Q = DATE_QTE[e.q];
      if (inCouple && v.ready && k) {
        if (!e.ok) {
          if (e.q === 'wine') { sparks(v, hp.x, hp.y - .3, hp.z, 30, ['#a8102a', '#d8203a', '#7a0a1a'], 2, 2, .8, 1.4); sfx(v, 'splash', mine ? 1 : .5) }
          else if (e.q === 'candle') { sparks(v, hp.x, hp.y + .2, hp.z, 20, ['#ff7a1a', '#ffd24a', '#555555'], 1.2, 2.5, .8, 1.4, -1); sfx(v, 'fire', mine ? .9 : .4) }
          else if (e.q === 'chili') { for (let sx of [-1, 1]) sparks(v, hp.x + sx * .3, hp.y + .1, hp.z, 14, ['#dddddd', '#aaaaaa', '#ffffff'], .5, 2.2, 1.2, 2, -1.5); sfx(v, 'chili', mine ? .9 : .4) }
          else if (e.q === 'mom') { k.bub.textContent = '📞'; k.bubT = wt + 2.4; sfx(v, 'ring', mine ? .9 : .3) }
          else if (e.q === 'violin') { k.bub.textContent = '🙉'; k.bubT = wt + 2; sfx(v, 'violin', mine ? .9 : .4) }
          else if (e.q === 'flash') { k.bub.textContent = '😵'; k.bubT = wt + 2; if (mine) flash(v); sfx(v, 'flash', mine ? 1 : .4) }
          else if (e.q === 'ex') { k.bub.textContent = '💔'; k.bubT = wt + 2.4; sfx(v, 'gasp', mine ? 1 : .4) }
          else if (e.q === 'pigeon') { k.bub.textContent = '🐦'; k.bubT = wt + 1.6; sfx(v, 'coo', mine ? 1 : .4) }
        } else { sparks(v, hp.x, hp.y + .4, hp.z, 10, ['#7dff8a', '#ffffff', '#ffe35a'], 1.2, 1.6, .5, 1); if (e.q === 'flash' && mine) { flash(v); sfx(v, 'flash', .7) } }
      }
      if (mine) { banner(v, (e.ok ? '✅ ' : '💥 ') + (e.ok ? Q.ok : Q.bad), e.ok ? '+2 cuori' : '−1 cuore', 1500, e.ok ? 'good' : 'bad'); sfx(v, e.ok ? 'good' : 'miss'); if (!e.ok) v.shake = .22 }
    }
    else if (e.k === 'spag') {
      let q = v.lovers.get(e.with);
      if (inCouple || s.players.find(x => x.id === e.with)?.c === fc) { if (e.met) { sfx(v, 'kiss'); banner(v, '🍝💋 Bacio al ragù!', 'Vi siete incontrati a metà dello spaghetto', 1600, 'love'); if (v.ready && k && q) { let a = headPos(v, k), b = headPos(v, q); hearts(v, (a.x + b.x) / 2, a.y + .2, (a.z + b.z) / 2, 18, .4, 1.5); k.loveT = q.loveT = wt } } else { sfx(v, 'wah', .6); banner(v, '💔 Lo spaghetto si è spezzato!', 'Serviva più grinta: risucchiate più veloce', 1400, 'bad') } }
    }
    else if (e.k === 'kiss') { if (mine) { judgeFx(v, ['MANCATO!', 'QUASI…', 'BELLO!', 'PERFETTO!'][e.g], [0, 1, 2, 3][e.g] === 3 ? 3 : e.g === 2 ? 2 : e.g); sfx(v, e.g >= 2 ? 'perfect' : 'miss', .8) } }
    else if (e.k === 'smack') {
      let q = s.players.find(x => x.id === e.with), kq = q && v.lovers.get(q.id);
      if (inCouple || q?.c === fc) {
        if (e.both) { sfx(v, 'kiss'); setTimeout(() => { if (view === v) sfx(v, 'heart') }, 250); banner(v, '💋 BACIO!', 'Bacio perfetto: +3 cuori a testa', 2000, 'love'); if (v.ready && k && kq) { let a = headPos(v, k), b = headPos(v, kq); hearts(v, (a.x + b.x) / 2, a.y + .3, (a.z + b.z) / 2, 40, .8, 1.6); confetti(v, (a.x + b.x) / 2, 3.4, (a.z + b.z) / 2, 40); k.loveT = kq.loveT = wt + 1.5 } }
        else if (e.ga >= 2 || e.gb >= 2) { sfx(v, 'kiss', .7); banner(v, '👃 Bacio sul naso!', 'Uno dei due ha sbagliato mira', 1700, '') }
        else { sfx(v, 'wah'); v.shake = .5; banner(v, '💥 Testata!', 'Niente bacio stavolta…', 1700, 'bad'); if (v.ready && k) sparks(v, hp.x, hp.y + .3, hp.z, 14, ['#ffe35a', '#ffffff'], 1.6, 1.4, .5, 1.2) }
      }
    }
    else if (e.k === 'win') { }
  }
  v.evSeen = Math.max(v.evSeen, last);
  // Suoni all'inizio delle prove e degli imprevisti (una volta sola).
  if (ph && v.phSeen !== ph.t0 && v.et - ph.t0 < 20) { v.phSeen = ph.t0; if (ph.k === 'qte') sfx(v, 'gasp', .8); else if (ph.k !== 'end') sfx(v, 'heart', .6) }
  if (ph?.k === 'qte' && v.qSeen !== ph.t0 && v.et >= ph.w0) { v.qSeen = ph.t0; sfx(v, { wine: 'swish', ex: 'gasp', mom: 'ring', candle: 'fire', pigeon: 'coo', chili: 'chili', violin: 'violin', flash: 'flash' }[ph.q], .7) }
}
function showConclusion(v, rows) {
  let r = v.r, ctx = v.ctx, until = (r.mini.revealAt || ctx.now()) + (ctx.recapMs || 5000), medal = ['🥇', '🥈', '🥉'];
  v.stage.querySelector('.sp-conclude')?.remove(); let cv = v.stage.querySelector('#ad-cover'); if (cv) cv.style.display = 'none';
  let el = document.createElement('div'); el.className = 'sp-conclude';
  el.innerHTML = `<div class="sp-conclude-card"><small class="eyebrow">SERATA CONCLUSA · APPUNTAMENTO AL BUIO</small><h2>CONCLUSIONE</h2><ol>${rows.slice(0, 8).map((x, i) => `<li class="${x.id === ctx.uid ? 'me' : ''}" style="--ink:${ctx.color(x.id)};--d:${600 + i * 160}ms"><span>${medal[i] || (i + 1) + '°'}</span><b>${esc(name(v, x.id))}${x.id === ctx.uid ? ' (tu)' : ''} 💘 ${esc(x.partner ? name(v, x.partner) : 'Ammiratore Mascherato')}</b><em>${dateDetail(x)}</em></li>`).join('')}</ol><p class="sp-conclude-next">Classifica finale tra <b data-until>…</b></p></div>`;
  v.stage.append(el); try { ctx.sfx?.('win') } catch { }
  let tick = () => { if (!el.isConnected) return; let b = el.querySelector('[data-until]'); if (b) b.textContent = Math.max(0, Math.ceil((until - ctx.now()) / 1000)) + ' s'; setTimeout(tick, 250) }; tick();
}
