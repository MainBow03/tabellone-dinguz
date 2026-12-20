// Star Party — L'Isola dei Dadi, mappa "Foresta delle Liane".
// Regole condivise e deterministiche (nessun DOM): stesse 120 caselle, eventi tutti nuovi.
// Le funzioni ricevono H, gli strumenti di movimento di island-mode.js (animate, travel, shift…).
export const FOREST_ZONES=['Sottobosco dei Funghi','Ponti tra le Chiome','Villaggio delle Scimmie','Palude delle Lucciole','Albero Madre'];
export const FOREST_ZONE_ICONS=['🍄','🌉','🐒','✨','🌳'];
export const FOREST_GATES={
 24:{name:'Liana sul burrone',need:3,back:4,safe:'Tronco caduto',icon:'🌿'},
 48:{name:'Ponte di corda sfilacciato',need:4,back:5,safe:'Sentiero delle radici',icon:'🪢'},
 72:{name:'Sabbie mobili',need:4,back:6,safe:'Guado delle ninfee',icon:'🟫'},
 96:{name:'Radici aggrovigliate',need:5,back:7,safe:'Tunnel delle formiche',icon:'🌱'},
 112:{name:'Vento tra i rami',need:5,back:8,safe:'Passaggio dentro il tronco',icon:'🍃'}
};
export const F_BLUE={4:4,15:5,20:4,28:5,39:6,44:5,52:4,61:6,68:5,76:5,85:6,92:5,100:5,107:4,116:4};
export const F_RED={11:-4,18:-4,31:-5,42:-5,46:-5,55:-5,64:-6,70:-6,74:-5,79:-6,87:-6,94:-6,98:-6,103:-6,110:-6,114:-6,118:-6};
// Le liane fanno volare a una casella precisa più avanti; col temporale diventano scivolose.
export const VINE={9:17,33:41,58:66,81:89,101:108};
export const MUSHROOM=[7,13,22,36,82,117];
export const BANANA=[5,16,30,37,53,62,75,91,102,111];
export const TRIBE=[35,50,59,66,105,113];
export const PLANT=[14,43,57,78,88,104,115];
export const TOUCAN=[19,45,67,84,99];
export const HIVE=[27,69,80,109];
export const FIREFLY=[77,83,90,97];
export const STORM=[60,93];
export const FDUEL=[40,63,86,106];
export const BANANA_MAX=5,TRIBE_PRICE=2,TRIBE_RIDE=7,GATE_PRICE=2,PLANT_BACK=4,HIVE_BACK=4,SLIP_BACK=4,VS_STEPS=4,MUSHROOM_REACH=12;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function forestTile(i,hot=false){
 if(i===0)return {type:'start',label:'Partenza',color:'#f9cd70'};
 if(i===120)return {type:'goal',label:'Fiore',color:'#ffe875'};
 if(FOREST_GATES[i])return {type:'gate',label:'!',color:'#c6a9ff'};
 if(VINE[i])return hot?{type:'slip',label:'−'+SLIP_BACK,color:'#fa516b'}:{type:'vine',label:'+'+(VINE[i]-i),color:'#5fe08a'};
 if(MUSHROOM.includes(i))return {type:'mushroom',label:'↟',color:'#ff7f9e'};
 if(BANANA.includes(i))return {type:'banana',label:'+2',color:'#ffd84a'};
 if(TRIBE.includes(i))return {type:'tribe',label:'🍌2',color:'#d79a5a'};
 if(PLANT.includes(i))return {type:'plant',label:'−🍌',color:'#c45bd6'};
 if(TOUCAN.includes(i))return {type:'toucan',label:'🍌',color:'#ff9f3a'};
 if(HIVE.includes(i))return {type:'hive',label:'−'+HIVE_BACK,color:'#f2c230'};
 if(FIREFLY.includes(i))return {type:'firefly',label:'+D4',color:'#b8ff6a'};
 if(STORM.includes(i))return {type:'storm',label:'☔',color:'#7fa8ff'};
 if(FDUEL.includes(i))return {type:'duel',label:'VS',color:'#ff8f5a'};
 if(F_BLUE[i])return {type:'blue',label:'+'+F_BLUE[i],color:'#36baff'};
 if(F_RED[i])return {type:'red',label:String(F_RED[i]),color:'#fa516b'};
 return {type:'normal',label:String(i),color:'#e4ddbb'};
}
export const FOREST_ABOUT={
 vine:'Ti aggrappi alla liana e voli fino alla casella indicata. Con il temporale è scivolosa: cadi indietro di '+SLIP_BACK+'.',
 slip:'Temporale in corso: la liana è bagnata e scivoli indietro di '+SLIP_BACK+'.',
 mushroom:'Il fungo ti fa rimbalzare fino al prossimo fungo (entro '+MUSHROOM_REACH+' caselle), altrimenti +4.',
 banana:'Raccogli 2 banane (massimo '+BANANA_MAX+'). Servono per scimmie, piante carnivore e prove.',
 tribe:'Dai '+TRIBE_PRICE+' banane alla tribù: ti lanciano di ramo in ramo, +'+TRIBE_RIDE+'. Senza banane, le scimmie ne rubano una a chi ne ha di più e te la portano.',
 plant:'La pianta carnivora ti afferra: se hai una banana la usi per distrarla, altrimenti ti sputa indietro di '+PLANT_BACK+'.',
 toucan:'Il tucano ti porta una banana per ogni rivale davanti a te (almeno una).',
 hive:'Scegli un rivale: lo sciame di api lo insegue e lo fa arretrare di '+HIVE_BACK+'.',
 firefly:'Le lucciole ti illuminano la strada: al prossimo lancio aggiungi un D4.',
 storm:'Temporale tropicale: per questo round e i prossimi due le liane diventano scivolose.',
 duel:'Sfida VS: scegli tu l’avversario e giocate un minigioco 1 contro 1. Chi vince avanza di '+VS_STEPS+', chi perde arretra di '+VS_STEPS+'.'
};
export function forestInspectAbout(type){return FOREST_ABOUT[type]||''}

// ——— Effetti delle caselle ———
const name=(r,id)=>r.players[id].name;
export function bananas(v,id){return v.bananas?.[id]||0}
function addBananas(v,id,n){v.bananas=v.bananas||{};let before=bananas(v,id),after=clamp(before+n,0,BANANA_MAX);v.bananas[id]=after;return after-before}
export function forestSettle(r,id,now,rnd,H){
 let v=r.island,p=v.positions[id],t=forestTile(p,r.round<=v.hotUntil),tile=p;
 v.pending=null;
 if(t.type==='blue'||t.type==='red'){let delta=t.type==='blue'?F_BLUE[p]:F_RED[p];H.statCount(r,id,delta>0?'positive':'negative');H.shift(r,id,delta,now,(delta>0?'Casella blu':'Casella rossa')+' · '+(delta>0?'+':'')+delta+' spazi',{effect:true});return}
 if(t.type!=='duel')H.statCount(r,id,'events');
 if(t.type==='vine'){H.statCount(r,id,'vines');let to=VINE[p];H.shift(r,id,to-p,now,'🌿 '+name(r,id)+' si lancia sulla liana e vola fino alla casella '+to+'! +'+(to-p),{fx:'vine',tile});return}
 if(t.type==='slip'){H.statCount(r,id,'vines');H.shift(r,id,-SLIP_BACK,now,'☔ La liana è fradicia di pioggia: '+name(r,id)+' scivola giù di '+SLIP_BACK+' caselle!',{fx:'slip',bad:true,tile});return}
 if(t.type==='mushroom'){H.statCount(r,id,'mushrooms');let next=MUSHROOM.find(m=>m>p&&m-p<=MUSHROOM_REACH),amount=next?next-p:4;H.shift(r,id,amount,now,'🍄 Boing! Il fungo rimbalzino lancia '+name(r,id)+(next?' fino al prossimo fungo':'')+': +'+amount+'.',{fx:'mushroom',tile});return}
 if(t.type==='banana'){H.statCount(r,id,'bananas');let got=addBananas(v,id,2);H.animate(r,id,p,[],now,got?'🍌 '+name(r,id)+' raccoglie '+(got===1?'una banana':got+' banane')+'! Ora ne ha '+bananas(v,id)+'.':'🍌 Il casco è pieno ma lo zaino pure: '+name(r,id)+' ha già '+BANANA_MAX+' banane.',{fx:'banana',got,tile});return}
 if(t.type==='tribe'){
  H.statCount(r,id,'tribes');
  if(bananas(v,id)>=TRIBE_PRICE){v.pending={type:'tribe',at:p,remaining:0};r.nextAt=now;return}
  let donor=r.order.filter(j=>j!==id&&bananas(v,j)>0).sort((a,b)=>bananas(v,b)-bananas(v,a)||r.order.indexOf(a)-r.order.indexOf(b))[0];
  if(donor){v.bananas[donor]--;addBananas(v,id,1);H.animate(r,id,p,[],now,'🐒 Le scimmie vedono che non hai banane: ne rubano una a '+name(r,donor)+' e la portano a '+name(r,id)+'!',{fx:'tribeSteal',target:donor,tile});return}
  H.shift(r,id,-2,now,'🐒 Nessuno ha banane da offrire: le scimmie, offese, spingono '+name(r,id)+' giù dal ramo. −2.',{fx:'tribeAngry',bad:true,tile});return;
 }
 if(t.type==='plant'){
  H.statCount(r,id,'plants');
  if(bananas(v,id)>0){v.bananas[id]--;H.animate(r,id,p,[],now,'🌺 La pianta carnivora spalanca la bocca… '+name(r,id)+' le lancia una banana e passa indenne! (🍌 '+bananas(v,id)+')',{fx:'plantFed',tile});return}
  H.shift(r,id,-PLANT_BACK,now,'🌺 Gnam! La pianta carnivora afferra '+name(r,id)+' e lo sputa indietro di '+PLANT_BACK+' caselle.',{fx:'plant',bad:true,tile});return;
 }
 if(t.type==='toucan'){H.statCount(r,id,'toucans');let ahead=H.explorers(r).filter(j=>j!==id&&v.positions[j]>p).length,got=addBananas(v,id,Math.max(1,ahead));H.animate(r,id,p,[],now,'🦜 Il tucano postino '+(ahead?'vede '+ahead+(ahead===1?' rivale':' rivali')+' davanti a te':'premia il primo della fila')+' e porta '+(got?got+(got===1?' banana':' banane'):'… nulla: lo zaino è pieno')+' a '+name(r,id)+'!',{fx:'toucan',got,tile});return}
 if(t.type==='firefly'){H.statCount(r,id,'fireflies');v.glow=v.glow||{};v.glow[id]=1;H.animate(r,id,p,[],now,'✨ Uno sciame di lucciole circonda '+name(r,id)+': al prossimo lancio avrà un D4 in più!',{fx:'firefly',tile});return}
 if(t.type==='storm'){H.statCount(r,id,'storms');v.hotUntil=Math.max(v.hotUntil,r.round+2);H.animate(r,id,p,[],now,'☔ TEMPORALE! Le liane diventano scivolose per il resto del round e i prossimi due.',{fx:'storm',tile});return}
 if(t.type==='hive'){H.statCount(r,id,'hives');if(!H.explorers(r).some(j=>j!==id)){H.shift(r,id,2,now,'🐝 Le api non trovano nessun altro esploratore e ti regalano del miele: +2.',{fx:'hiveHoney',tile});return}v.pending={type:'hive',at:p,remaining:0};r.nextAt=now;return}
 if(t.type==='duel'){if(!H.explorers(r).some(j=>j!==id)){H.shift(r,id,2,now,'⚔️ Nessuno accetta la sfida: avanzi di 2 per il coraggio.',{fx:'duel',duel:null,tile});return}v.pending={type:'duel',at:p,remaining:0};r.nextAt=now;return}
 throw Error('Casella foresta non valida.');
}
// Tribù: pagare (pick 0) o tenersi le banane (pick 1).
export function forestTribe(r,id,pick,now,H){
 let v=r.island,p=v.positions[id];v.pending=null;
 if(pick===0){H.check(bananas(v,id)>=TRIBE_PRICE,'Servono '+TRIBE_PRICE+' banane.');v.bananas[id]-=TRIBE_PRICE;H.travel(r,id,TRIBE_RIDE,now,{fx:'tribe',tile:p,msg:'🐒 '+name(r,id)+' paga '+TRIBE_PRICE+' banane: la tribù lo lancia di ramo in ramo! +'+TRIBE_RIDE+'.'});return}
 H.animate(r,id,p,[],now,'🐒 '+name(r,id)+' si tiene le banane. Le scimmie fanno spallucce.',{fx:'tribeSkip',tile:p});
}
// Alveare: il giocatore sceglie il bersaglio.
export function forestHive(r,id,target,now,H){
 let v=r.island,p=v.positions[id];H.check(target&&target!==id&&H.explorers(r).includes(target),'Bersaglio non valido.');v.pending=null;
 let from=v.positions[target],end=Math.max(0,from-HIVE_BACK);v.positions[target]=end;
 H.animate(r,target,from,H.pathBetween(from,end),now,'🐝 '+name(r,id)+' scuote l’alveare: lo sciame insegue '+name(r,target)+' che scappa indietro di '+(from-end)+' caselle!',{fx:'hive',by:id,target,tile:p});
}
// Prova pagata con le banane (pick 2 al cancello).
export function forestGatePay(r,id,now,H,bonus){
 let v=r.island,pending=v.pending,g=FOREST_GATES[pending.at];H.check(bananas(v,id)>=GATE_PRICE,'Servono '+GATE_PRICE+' banane.');v.bananas[id]-=GATE_PRICE;v.pending=null;H.statCount(r,id,'events');H.statCount(r,id,'passed');
 let go=pending.remaining+bonus,msg='🐒 '+name(r,id)+' paga '+GATE_PRICE+' banane: le scimmie lo aiutano a superare '+g.name.toLowerCase()+'!'+(bonus?' +'+bonus+' passi di slancio.':'');
 if(go>0)H.travel(r,id,go,now,{fx:'gatePaid',msg});else H.animate(r,id,v.positions[id],[],now,msg,{fx:'gatePaid'});
}
// ——— Scelte della CPU ———
export function forestCpuTribe(r,id){let v=r.island,lead=Math.max(...r.order.map(j=>v.positions[j]));return lead-v.positions[id]>=3||bananas(v,id)>=4?0:1}
export function forestCpuHive(r,id,H){let v=r.island,others=H.explorers(r).filter(j=>j!==id);
 // Colpisce il primo; se il primo è lei, chi la insegue più da vicino.
 let lead=others.sort((a,b)=>v.positions[b]-v.positions[a]||r.order.indexOf(a)-r.order.indexOf(b))[0];
 if(lead&&v.positions[lead]>=v.positions[id])return lead;return H.nearestBehind(r,id)||lead}
export function forestCpuGatePay(r,id,need){let v=r.island;return bananas(v,id)>=GATE_PRICE&&(need>=4||bananas(v,id)>=4)}
