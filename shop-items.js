// Star Party · Negozio: catalogo dei costumi e conto delle monete.
// Solo estetica, niente soldi veri. Le monete si guadagnano giocando e si calcolano dai totali
// della carriera (che il salvataggio cloud unisce già tra i dispositivi): monete = guadagnate − spese.
// Così non serve un contatore a parte che potrebbe contare due volte le stesse partite.

export const SHOP_SLOTS = [
  { id: 'hair', icon: '💇', name: 'Capelli', line: 'Acconciatura del tuo omino 3D: il colore lo scegli tu' },
  { id: 'hat', icon: '🎩', name: 'Cappelli', line: 'In testa al tuo omino 3D' },
  { id: 'body', icon: '👕', name: 'Abiti', line: 'Vestiti del tuo omino 3D, sempre nel colore che hai in partita' },
  { id: 'trail', icon: '🌠', name: 'Scie', line: 'Ti seguono mentre corri' },
  { id: 'aura', icon: '✨', name: 'Aure', line: 'Effetto attorno ai piedi' },
  { id: 'frame', icon: '🖼️', name: 'Cornici', line: 'Attorno al ritratto del profilo' }
];

// rar: 1 comune, 2 raro, 3 epico, 4 leggendario
export const SHOP_ITEMS = [
  // Capigliature
  { id: 'hair_quiff', slot: 'hair', icon: '🕺', name: 'Ciuffo rockabilly', price: 150, rar: 1 },
  { id: 'hair_bob', slot: 'hair', icon: '💁', name: 'Caschetto', price: 150, rar: 1 },
  { id: 'hair_ponytail', slot: 'hair', icon: '🎀', name: 'Coda di cavallo', price: 200, rar: 2 },
  { id: 'hair_pigtails', slot: 'hair', icon: '👧', name: 'Codini', price: 200, rar: 2 },
  { id: 'hair_bun', slot: 'hair', icon: '🍙', name: 'Chignon', price: 220, rar: 2 },
  { id: 'hair_long', slot: 'hair', icon: '🧜', name: 'Capelli lunghi', price: 260, rar: 2 },
  { id: 'hair_curly', slot: 'hair', icon: '🌀', name: 'Ricci', price: 300, rar: 3 },
  { id: 'hair_spiky', slot: 'hair', icon: '⚡', name: 'Punte da anime', price: 350, rar: 3 },
  { id: 'hair_afro', slot: 'hair', icon: '🌳', name: 'Afro', price: 350, rar: 3 },
  { id: 'hair_mohawk', slot: 'hair', icon: '🦔', name: 'Cresta punk', price: 400, rar: 3 },
  { id: 'hair_buzz', slot: 'hair', icon: '🧑‍🦲', name: 'Rasati corti', price: 100, rar: 1 },
  { id: 'hair_braid', slot: 'hair', icon: '🪢', name: 'Treccia lunga', price: 320, rar: 3 },
  // Cappelli
  { id: 'hat_party', slot: 'hat', icon: '🥳', name: 'Cappellino da festa', price: 100, rar: 1 },
  { id: 'hat_santa', slot: 'hat', icon: '🎅', name: 'Berretto di Natale', price: 120, rar: 1, tag: 'Natale' },
  { id: 'hat_chef', slot: 'hat', icon: '👨‍🍳', name: 'Cappello da chef', price: 180, rar: 1 },
  { id: 'hat_propeller', slot: 'hat', icon: '🚁', name: 'Berretto a elica', price: 200, rar: 2 },
  { id: 'hat_antlers', slot: 'hat', icon: '🦌', name: 'Corna di renna', price: 220, rar: 2, tag: 'Natale' },
  { id: 'hat_bunny', slot: 'hat', icon: '🐰', name: 'Orecchie da coniglio', price: 250, rar: 2 },
  { id: 'hat_top', slot: 'hat', icon: '🎩', name: 'Cilindro elegante', price: 300, rar: 2 },
  { id: 'hat_witch', slot: 'hat', icon: '🧙', name: 'Cappello da strega', price: 350, rar: 3 },
  { id: 'hat_pirate', slot: 'hat', icon: '🏴‍☠️', name: 'Tricorno pirata', price: 400, rar: 3 },
  { id: 'hat_viking', slot: 'hat', icon: '⚔️', name: 'Elmo vichingo', price: 450, rar: 3 },
  { id: 'hat_halo', slot: 'hat', icon: '😇', name: 'Aureola', price: 500, rar: 3 },
  { id: 'hat_crown', slot: 'hat', icon: '👑', name: 'Corona reale', price: 800, rar: 4 },
  { id: 'hat_beanie', slot: 'hat', icon: '🧶', name: 'Berretto di lana', price: 120, rar: 1 },
  { id: 'hat_grad', slot: 'hat', icon: '🎓', name: 'Tocco da laureato', price: 220, rar: 2 },
  { id: 'hat_cowboy', slot: 'hat', icon: '🤠', name: 'Cappello da cowboy', price: 260, rar: 2 },
  { id: 'hat_flowers', slot: 'hat', icon: '💐', name: 'Corona di fiori', price: 300, rar: 2, tag: 'Pasqua' },
  { id: 'hat_eggshell', slot: 'hat', icon: '🐣', name: 'Guscio d\u2019uovo', price: 340, rar: 3, tag: 'Pasqua' },
  // Scie
  { id: 'trail_snow', slot: 'trail', icon: '❄️', name: 'Fiocchi di neve', price: 200, rar: 1, tag: 'Natale' },
  { id: 'trail_bubbles', slot: 'trail', icon: '🫧', name: 'Bolle di sapone', price: 200, rar: 1 },
  { id: 'trail_stars', slot: 'trail', icon: '⭐', name: 'Polvere di stelle', price: 280, rar: 2 },
  { id: 'trail_hearts', slot: 'trail', icon: '💖', name: 'Cuoricini', price: 320, rar: 2 },
  { id: 'trail_fire', slot: 'trail', icon: '🔥', name: 'Fiamme', price: 450, rar: 3 },
  { id: 'trail_rainbow', slot: 'trail', icon: '🌈', name: 'Arcobaleno', price: 650, rar: 4 },
  { id: 'trail_leaves', slot: 'trail', icon: '🍂', name: 'Foglie d\u2019autunno', price: 180, rar: 1 },
  { id: 'trail_notes', slot: 'trail', icon: '🎵', name: 'Note musicali', price: 280, rar: 2 },
  { id: 'trail_coins', slot: 'trail', icon: '🪙', name: 'Pioggia di monete', price: 480, rar: 3 },
  { id: 'trail_confetti', slot: 'trail', icon: '🎊', name: 'Coriandoli', price: 220, rar: 1 },
  { id: 'trail_bats', slot: 'trail', icon: '🦇', name: 'Pipistrelli', price: 340, rar: 2, tag: 'Halloween' },
  { id: 'trail_gems', slot: 'trail', icon: '💎', name: 'Gemme preziose', price: 560, rar: 4 },
  // Aure
  { id: 'aura_gold', slot: 'aura', icon: '🌟', name: 'Anello d\u2019oro', price: 300, rar: 2 },
  { id: 'aura_frost', slot: 'aura', icon: '🧊', name: 'Alone di ghiaccio', price: 350, rar: 2 },
  { id: 'aura_orbit', slot: 'aura', icon: '💫', name: 'Stelle orbitanti', price: 450, rar: 3 },
  { id: 'aura_flame', slot: 'aura', icon: '☄️', name: 'Cerchio di fuoco', price: 550, rar: 3 },
  { id: 'aura_galaxy', slot: 'aura', icon: '🌌', name: 'Vortice galattico', price: 750, rar: 4 },
  { id: 'aura_sakura', slot: 'aura', icon: '🌸', name: 'Petali di ciliegio', price: 300, rar: 2 },
  { id: 'aura_toxic', slot: 'aura', icon: '🧪', name: 'Bolle tossiche', price: 380, rar: 3, tag: 'Halloween' },
  { id: 'aura_storm', slot: 'aura', icon: '🌩️', name: 'Anello elettrico', price: 520, rar: 3 },
  { id: 'aura_love', slot: 'aura', icon: '💞', name: 'Cuori volanti', price: 340, rar: 2 },
  { id: 'aura_magic', slot: 'aura', icon: '🔮', name: 'Cerchio magico', price: 680, rar: 4 },
  // Cornici del profilo
  { id: 'body_tank', slot: 'body', icon: '🏀', name: 'Canotta da basket', price: 140, rar: 1 },
  { id: 'body_shirt', slot: 'body', icon: '👔', name: 'Camicia a quadri', price: 160, rar: 1 },
  { id: 'body_overall', slot: 'body', icon: '👖', name: 'Salopette di jeans', price: 200, rar: 1 },
  { id: 'body_hoodie', slot: 'body', icon: '🧥', name: 'Felpa col cappuccio', price: 240, rar: 2 },
  { id: 'body_robe', slot: 'body', icon: '🛁', name: 'Vestaglia di spugna', price: 260, rar: 2 },
  { id: 'body_xmas', slot: 'body', icon: '🎄', name: 'Maglione di Natale', price: 280, rar: 2, tag: 'Natale' },
  { id: 'body_kimono', slot: 'body', icon: '🌸', name: 'Kimono', price: 380, rar: 3 },
  { id: 'body_tux', slot: 'body', icon: '🤵', name: 'Smoking col papillon', price: 420, rar: 3 },
  { id: 'body_armor', slot: 'body', icon: '🛡️', name: 'Armatura del cavaliere', price: 600, rar: 4 },
  { id: 'body_cape', slot: 'body', icon: '🦸', name: 'Mantello da eroe', price: 650, rar: 4 },
  { id: 'body_tee', slot: 'body', icon: '👕', name: 'Maglietta basic', price: 80, rar: 1 },
  { id: 'body_hawaii', slot: 'body', icon: '🌺', name: 'Camicia hawaiana con collana', price: 190, rar: 1 },
  { id: 'body_duckring', slot: 'body', icon: '🦆', name: 'Salvagente a paperella', price: 220, rar: 2 },
  { id: 'body_barrel', slot: 'body', icon: '🛢️', name: 'Botte con le bretelle', price: 240, rar: 2 },
  { id: 'body_tutu', slot: 'body', icon: '🩰', name: 'Tutù da ballerina', price: 260, rar: 2 },
  { id: 'body_bunny', slot: 'body', icon: '🐰', name: 'Tuta da coniglietto', price: 300, rar: 2, tag: 'Pasqua' },
  { id: 'body_egg', slot: 'body', icon: '🥚', name: 'Uovo di Pasqua', price: 360, rar: 3, tag: 'Pasqua' },
  { id: 'body_skeleton', slot: 'body', icon: '💀', name: 'Tuta da scheletro', price: 320, rar: 3, tag: 'Halloween' },
  { id: 'body_pumpkin', slot: 'body', icon: '🎃', name: 'Zucca intagliata', price: 450, rar: 3, tag: 'Halloween' },
  { id: 'body_vampire', slot: 'body', icon: '🧛', name: 'Mantello da vampiro', price: 600, rar: 4, tag: 'Halloween' },
  { id: 'body_sailor', slot: 'body', icon: '⚓', name: 'Divisa da marinaio', price: 180, rar: 1 },
  { id: 'body_bee', slot: 'body', icon: '🐝', name: 'Costume da ape', price: 280, rar: 2 },
  { id: 'body_rocker', slot: 'body', icon: '🎸', name: 'Giubbotto da rocker', price: 380, rar: 3 },
  { id: 'body_space', slot: 'body', icon: '👩‍🚀', name: 'Tuta da astronauta', price: 520, rar: 4 },
  { id: 'frame_candy', slot: 'frame', icon: '🍬', name: 'Bastoncino di zucchero', price: 120, rar: 1, tag: 'Natale' },
  { id: 'frame_gold', slot: 'frame', icon: '🥇', name: 'Cornice d\u2019oro', price: 150, rar: 1 },
  { id: 'frame_ice', slot: 'frame', icon: '❄️', name: 'Cristalli di ghiaccio', price: 250, rar: 2 },
  { id: 'frame_neon', slot: 'frame', icon: '💡', name: 'Neon', price: 250, rar: 2 },
  { id: 'frame_fire', slot: 'frame', icon: '🔥', name: 'Fuoco', price: 350, rar: 3 },
  { id: 'frame_rainbow', slot: 'frame', icon: '🌈', name: 'Arcobaleno', price: 450, rar: 3 },
  { id: 'frame_galaxy', slot: 'frame', icon: '🌌', name: 'Galassia', price: 650, rar: 4 },
  { id: 'frame_pixel', slot: 'frame', icon: '👾', name: 'Pixel 8-bit', price: 130, rar: 1 },
  { id: 'frame_wood', slot: 'frame', icon: '🪵', name: 'Legno intagliato', price: 130, rar: 1 },
  { id: 'frame_paws', slot: 'frame', icon: '🐾', name: 'Zampette', price: 160, rar: 1 },
  { id: 'frame_wreath', slot: 'frame', icon: '🎀', name: 'Ghirlanda col fiocco', price: 180, rar: 1, tag: 'Natale' },
  { id: 'frame_comic', slot: 'frame', icon: '💥', name: 'Fumetto POW!', price: 230, rar: 2 },
  { id: 'frame_lights', slot: 'frame', icon: '🎄', name: 'Lucine di Natale', price: 240, rar: 2, tag: 'Natale' },
  { id: 'frame_ocean', slot: 'frame', icon: '🫧', name: 'Fondale con bolle', price: 260, rar: 2 },
  { id: 'frame_circuit', slot: 'frame', icon: '🔌', name: 'Circuito', price: 260, rar: 2 },
  { id: 'frame_sakura', slot: 'frame', icon: '🌸', name: 'Ciliegio in fiore', price: 280, rar: 2 },
  { id: 'frame_hearts', slot: 'frame', icon: '💖', name: 'Cuore che batte', price: 300, rar: 2 },
  { id: 'frame_snowglobe', slot: 'frame', icon: '🔮', name: 'Palla di neve', price: 380, rar: 3, tag: 'Natale' },
  { id: 'frame_lava', slot: 'frame', icon: '🌋', name: 'Roccia lavica', price: 380, rar: 3 },
  { id: 'frame_storm', slot: 'frame', icon: '⚡', name: 'Tempesta', price: 400, rar: 3 },
  { id: 'frame_ghost', slot: 'frame', icon: '👻', name: 'Infestata', price: 420, rar: 3 },
  { id: 'frame_matrix', slot: 'frame', icon: '💾', name: 'Codice verde', price: 450, rar: 3 },
  { id: 'frame_crown', slot: 'frame', icon: '👑', name: 'Trono reale', price: 480, rar: 3 },
  { id: 'frame_vhs', slot: 'frame', icon: '📼', name: 'Glitch VHS', price: 600, rar: 4 },
  { id: 'frame_hologram', slot: 'frame', icon: '🪩', name: 'Ologramma', price: 700, rar: 4 },
  { id: 'frame_diamond', slot: 'frame', icon: '💎', name: 'Diamante', price: 750, rar: 4 },
  { id: 'frame_blackhole', slot: 'frame', icon: '🕳️', name: 'Buco nero', price: 850, rar: 4 }
];
export const HAIR_COLORS = [
  { name: 'Castano', hex: '#5a3622' }, { name: 'Nero', hex: '#1d1714' }, { name: 'Biondo', hex: '#d8ad58' }, { name: 'Rosso', hex: '#a8401f' },
  { name: 'Argento', hex: '#d9dbe2' }, { name: 'Rosa', hex: '#ff79b4' }, { name: 'Blu', hex: '#3a76e0' }, { name: 'Verde', hex: '#2fae74' }, { name: 'Viola', hex: '#8a4ae0' }
];
export const SHOP_BY_ID = Object.fromEntries(SHOP_ITEMS.map(x => [x.id, x]));
export const RARITY = [null, { name: 'Comune', color: '#9fb3c8' }, { name: 'Raro', color: '#4fb6ff' }, { name: 'Epico', color: '#c06cff' }, { name: 'Leggendario', color: '#ffc93a' }];

// Come si guadagnano le monete (mostrato nel negozio).
export const COIN_RULES = [
  { icon: '🎁', text: 'Regalo di benvenuto', coins: 150 },
  { icon: '🎮', text: 'Ogni minigioco completato', coins: 5 },
  { icon: '🎖️', text: 'Ogni podio', coins: 5 },
  { icon: '🥇', text: 'Ogni minigioco vinto', coins: 10 },
  { icon: '🎯', text: 'Ogni missione completata', coins: 20 },
  { icon: '🏁', text: 'Ogni partita di una modalità conclusa', coins: 25 }
];
const MODE_KEYS = ['party', 'stepup', 'points', 'survival', 'energy', 'island', 'tourney'];
const num = v => Math.max(0, Math.floor(Number(v) || 0));

export function coinsEarned(t) {
  t = t || {};
  let modes = MODE_KEYS.reduce((s, k) => s + num(t[k]), 0);
  return 150 + num(t.mini) * 5 + num(t.podiums) * 5 + num(t.wins) * 10 + num(t.missionsDone) * 20 + modes * 25;
}
export function coinsSpent(shop) { return Object.keys(shop?.owned || {}).reduce((s, id) => s + (SHOP_BY_ID[id]?.price || 0), 0) }
export function coinsLeft(totals, shop) { return Math.max(0, coinsEarned(totals) - coinsSpent(shop)) }

// Stato del negozio: { owned: {id: timestamp}, eq: {hat, trail, aura, frame} }
export function cleanShop(s) {
  s = s && typeof s === 'object' ? s : {};
  let owned = {}, eq = {};
  for (let [id, at] of Object.entries(s.owned || {})) if (SHOP_BY_ID[id]) owned[id] = Number(at) || 1;
  for (let sl of SHOP_SLOTS) { let id = s.eq?.[sl.id]; if (id && owned[id] && SHOP_BY_ID[id].slot === sl.id) eq[sl.id] = id }
  let hc = Math.floor(Number(s.hc) || 0); if (!(hc >= 0 && hc < HAIR_COLORS.length)) hc = 0;
  return { owned, eq, hc, at: Number(s.at) || 0 };
}
// Unione tra cloud e dispositivo: gli acquisti si sommano, i costumi indossati sono quelli scelti per ultimi.
export function mergeShop(cloud, local) {
  let c = cleanShop(cloud), l = cleanShop(local), owned = { ...c.owned };
  for (let [id, at] of Object.entries(l.owned)) owned[id] = owned[id] ? Math.min(owned[id], at) : at;
  let newer = l.at >= c.at ? l : c;
  return cleanShop({ owned, eq: newer.eq, hc: newer.hc, at: Math.max(c.at, l.at) });
}
// Costume visibile agli altri (va nei dati del giocatore nella stanza): solo id validi.
export function publicOutfit(shop) {
  let s = cleanShop(shop), out = {};
  for (let sl of SHOP_SLOTS) if (s.eq[sl.id]) out[sl.id] = s.eq[sl.id];
  if (out.hair) out.hc = s.hc;
  return out;
}
export function outfitItem(outfit, slot) {
  let id = outfit && typeof outfit === 'object' ? outfit[slot] : null, it = id && SHOP_BY_ID[id];
  return it && it.slot === slot ? it : null;
}
