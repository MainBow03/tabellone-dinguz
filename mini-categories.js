// Categorie dei minigiochi: usate nella scelta del minigioco (partita libera)
// e nel pannello per attivare/disattivare i minigiochi della partita.
//
// NUOVO MINIGIOCO: aggiungi il suo id (la chiave in MINI_INFO) nell'elenco
// `games` della categoria giusta. Se dimentichi di farlo, il minigioco compare
// comunque nella categoria "Altri" in fondo, quindi niente si rompe.
export const MINI_CATEGORIES=[
  {id:'race',icon:'🏁',name:'Corse',hint:'Chi arriva primo vince',games:['horses','kart','sled','pogo','logs','sail','sky','pole','orbit','rocket']},
  {id:'brawl',icon:'⚔️',name:'Risse e scontri',hint:'Tutti contro tutti',games:['brawl','hens','duel','tnt','bumper','crown','paint']},
  {id:'survival',icon:'🧊',name:'Sopravvivenza ed esplorazione',hint:'Resisti, esplora, raccogli',games:['ice','bombs','shadow','manor','floor','tower','hotel','museum']},
  {id:'skill',icon:'⚡',name:'Riflessi e abilità',hint:'Tempismo e mano veloce',games:['date','wire','owl','clock','cake','veg','cosmic','fish','rhythm']},
  {id:'mind',icon:'🧠',name:'Mente e strategia',hint:'Memoria, logica e astuzia',games:['dance','majority','painting','memory','cups','puzzle','liquid','ceramic','stairs','park','cards']},
  {id:'luck',icon:'🍀',name:'Fortuna',hint:'Incrocia le dita',games:['chairs','press','luck','tooth','balloon','pinball']}
];
export const MINI_OTHER_CATEGORY={id:'other',icon:'🎲',name:'Altri',hint:'Nuovi arrivi',games:[]};

export function miniCategoryOf(id){return MINI_CATEGORIES.find(c=>c.games.includes(id))||MINI_OTHER_CATEGORY}

// Divide gli id in gruppi, nell'ordine delle categorie (e dei giochi dentro
// ciascuna). Le categorie vuote vengono saltate.
export function miniCategoryGroups(ids){
  let set=new Set(ids),used=new Set(),groups=[];
  for(let c of MINI_CATEGORIES){let games=c.games.filter(id=>set.has(id));games.forEach(id=>used.add(id));if(games.length)groups.push({...c,games})}
  let rest=ids.filter(id=>!used.has(id));
  if(rest.length)groups.push({...MINI_OTHER_CATEGORY,games:rest});
  return groups;
}
