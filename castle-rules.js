// Star Party — L'Isola dei Dadi, mappa "Castello Maledetto".
// Regole condivise e deterministiche (nessun DOM): 120 caselle come le altre mappe, eventi a tema.
// Percorso: cancello e cimitero → cortile → saloni del castello → secondo piano → torre della strega.
// Le funzioni ricevono H, gli strumenti di movimento di island-mode.js (animate, travel, shift…).
export const CASTLE_ZONES=['Cancello del Cimitero','Cortile dei Corvi','Saloni del Castello','Secondo Piano','Torre della Strega'];
export const CASTLE_ZONE_ICONS=['⚰️','🐦‍⬛','🕯️','🖼️','🗼'];
// Le prove 72 e 96 sono funi da scalare: barra che scorre e bisogna fermarla sul verde.
export const CASTLE_GATES={
 24:{name:'Ponte levatoio',need:3,back:4,safe:'Guado del fossato',icon:'⛓️'},
 48:{name:'Portone del mastio',need:4,back:5,safe:'Finestra della cantina',icon:'🚪'},
 72:{name:'Fune del salone',need:4,back:5,safe:'Scala di servizio',icon:'🧗',rope:true},
 96:{name:'Fune della torre',need:4,back:6,safe:'Scala a chiocciola segreta',icon:'🧗',rope:true},
 112:{name:'Gargoyle di guardia',need:5,back:8,safe:'Cornicione della torre',icon:'🗿'}
};
export const C_BLUE={4:4,15:5,20:4,28:5,39:6,52:4,61:6,68:5,76:5,85:6,92:5,100:5,107:4,116:4};
export const C_RED={11:-4,18:-4,31:-5,42:-5,46:-5,55:-5,64:-6,70:-6,74:-5,79:-6,94:-6,98:-6,103:-6,110:-6,114:-6,118:-6};
// Passaggi segreti: una libreria girevole porta a una casella precisa più avanti. A mezzanotte sono infestati.
export const PASSAGE={9:17,33:41,58:66,81:89,101:108};
export const BAT=[7,13,22,36,82,117];
export const KEY=[5,16,30,37,53,62,75,91,102,111];
export const DOOR=[35,50,59,66,105,113];
export const TRAP=[14,43,57,78,88,104,115];
export const RAVEN=[19,45,67,84,99];
export const GHOST=[27,69,80,109];
export const POTION=[77,83,90,97];
export const MIDNIGHT=[60,93];
export const CDUEL=[40,63,86,106];
// Specchi maledetti: scambio di posto con un rivale a caso (richiesti alle caselle 44 e 87).
export const MIRROR=[44,87];
export const KEY_MAX=5,DOOR_PRICE=2,DOOR_RIDE=7,CGATE_PRICE=2,TRAP_BACK=4,GHOST_BACK=4,HAUNT_BACK=4,CVS_STEPS=4,BAT_REACH=12;
// Difficoltà della fune: larghezza del verde (frazione della barra) e secondi per attraversarla.
// Ogni tentativo fallito la rende più facile, come le prove coi dadi.
export const ROPE_LEVELS=[{w:.12,t:.72},{w:.17,t:.92},{w:.23,t:1.15},{w:.30,t:1.45}];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function castleTile(i,hot=false){
 if(i===0)return {type:'start',label:'Partenza',color:'#f9cd70'};
 if(i===120)return {type:'goal',label:'Corona',color:'#ffe875'};
 if(CASTLE_GATES[i])return CASTLE_GATES[i].rope?{type:'gate',label:'🧗',color:'#c6a9ff',rope:true}:{type:'gate',label:'!',color:'#c6a9ff'};
 if(MIRROR.includes(i))return {type:'mirror',label:'⇄',color:'#ff7ae0'};
 if(PASSAGE[i])return hot?{type:'haunted',label:'−'+HAUNT_BACK,color:'#fa516b'}:{type:'passage',label:'+'+(PASSAGE[i]-i),color:'#5fe0b0'};
 if(BAT.includes(i))return {type:'bat',label:'↟',color:'#a98bff'};
 if(KEY.includes(i))return {type:'key',label:'+2',color:'#ffd84a'};
 if(DOOR.includes(i))return {type:'door',label:'🗝2',color:'#d79a5a'};
 if(TRAP.includes(i))return {type:'trap',label:'−🗝',color:'#c45bd6'};
 if(RAVEN.includes(i))return {type:'raven',label:'🗝',color:'#ff9f3a'};
 if(GHOST.includes(i))return {type:'ghost',label:'−'+GHOST_BACK,color:'#b8e4ff'};
 if(POTION.includes(i))return {type:'potion',label:'+D4',color:'#b8ff6a'};
 if(MIDNIGHT.includes(i))return {type:'midnight',label:'12',color:'#7f8cff'};
 if(CDUEL.includes(i))return {type:'duel',label:'VS',color:'#ff8f5a'};
 if(C_BLUE[i])return {type:'blue',label:'+'+C_BLUE[i],color:'#36baff'};
 if(C_RED[i])return {type:'red',label:String(C_RED[i]),color:'#fa516b'};
 return {type:'normal',label:String(i),color:'#e4ddbb'};
}
export const CASTLE_ABOUT={
 passage:'Spingi la libreria girevole: il passaggio segreto ti porta alla casella indicata. A mezzanotte è infestato e arretri di '+HAUNT_BACK+'.',
 haunted:'Mezzanotte: il passaggio segreto è infestato dai fantasmi e arretri di '+HAUNT_BACK+'.',
 bat:'Lo stormo di pipistrelli ti porta in volo fino al prossimo nido (entro '+BAT_REACH+' caselle), altrimenti +4.',
 key:'Raccogli 2 chiavi (massimo '+KEY_MAX+'). Aprono porte, bloccano le botole e aiutano nelle prove.',
 door:'Porta chiusa: con '+DOOR_PRICE+' chiavi la apri e prendi la scorciatoia, +'+DOOR_RIDE+'. Senza chiavi, il maggiordomo fantasma ne ruba una a chi ne ha di più e te la porta.',
 trap:'Botola! Se hai una chiave blocchi il meccanismo, altrimenti cadi di sotto e arretri di '+TRAP_BACK+'.',
 raven:'Il corvo messaggero ti porta una chiave per ogni rivale davanti a te (almeno una).',
 ghost:'Scegli un rivale: il fantasma lo spaventa e lo fa scappare indietro di '+GHOST_BACK+'.',
 potion:'Pozione della strega: al prossimo lancio aggiungi un D4.',
 midnight:'Rintocchi di mezzanotte: per questo round e i prossimi due i passaggi segreti sono infestati.',
 duel:'Sfida VS: scegli tu l’avversario e giocate un minigioco 1 contro 1. Chi vince avanza di '+CVS_STEPS+', chi perde arretra di '+CVS_STEPS+'.',
 mirror:'Lo specchio maledetto lancia il dado dei volti: scambi il posto con il rivale che esce.',
 rope:'Arrampicati sulla fune fino al piano di sopra: ferma la barra sul verde. Se cadi, il prossimo tentativo è più facile.'
};
export function castleInspectAbout(type){return CASTLE_ABOUT[type]||''}

// ——— Fune ———
// Il verde cambia posto a ogni tentativo, ma è deterministico (stesso calcolo su tutti i dispositivi).
function hash(a,b){let h=Math.imul((a|0)^0x9e3779b9,0x85ebca6b)^Math.imul((b|0)+0x632be5ab,0xc2b2ae35);h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;return (h>>>0)/4294967296}
export function isRopeGate(at){return !!CASTLE_GATES[at]?.rope}
export function ropeChallenge(v,id,at){let fails=clamp(v.gateFailures?.[id]?.[at]||0,0,ROPE_LEVELS.length-1),lv=ROPE_LEVELS[fails],center=.2+.6*hash(v.serial,at);return {center,w:lv.w,t:lv.t,level:fails}}
export function ropeHit(c,mark){return Number.isFinite(mark)&&Math.abs(mark-c.center)<=c.w/2+.004}
// La CPU sbaglia spesso al primo colpo, poi migliora come farebbe una persona.
export function castleCpuMark(v,id,at,round){let c=ropeChallenge(v,id,at),p=[.38,.55,.7,.85][c.level],x=hash(v.serial*7+round,at*13+3);if(x<p)return clamp(c.center+(hash(v.serial,round)-.5)*c.w*.8,0,1);return c.center>.5?c.center-c.w/2-.06-x*.12:c.center+c.w/2+.06+x*.12}

// ——— Effetti delle caselle ———
const name=(r,id)=>r.players[id].name;
export function keys(v,id){return v.keys?.[id]||0}
function addKeys(v,id,n){v.keys=v.keys||{};let before=keys(v,id),after=clamp(before+n,0,KEY_MAX);v.keys[id]=after;return after-before}
function mirrorCandidates(r,id,H){return H.explorers(r).filter(j=>j!==id)}
export function castleSettle(r,id,now,rnd,H){
 let v=r.island,p=v.positions[id],t=castleTile(p,r.round<=v.hotUntil),tile=p;
 v.pending=null;
 if(t.type==='blue'||t.type==='red'){let delta=t.type==='blue'?C_BLUE[p]:C_RED[p];H.statCount(r,id,delta>0?'positive':'negative');H.shift(r,id,delta,now,(delta>0?'Casella blu':'Casella rossa')+' · '+(delta>0?'+':'')+delta+' spazi',{effect:true});return}
 if(t.type!=='duel')H.statCount(r,id,'events');
 if(t.type==='passage'){H.statCount(r,id,'passages');let to=PASSAGE[p];H.shift(r,id,to-p,now,'📚 '+name(r,id)+' spinge la libreria girevole: il passaggio segreto porta alla casella '+to+'! +'+(to-p),{fx:'passage',tile});return}
 if(t.type==='haunted'){H.statCount(r,id,'passages');H.shift(r,id,-HAUNT_BACK,now,'👻 Mezzanotte: il passaggio segreto è infestato! '+name(r,id)+' scappa indietro di '+HAUNT_BACK+' caselle.',{fx:'haunted',bad:true,tile});return}
 if(t.type==='bat'){H.statCount(r,id,'bats');let next=BAT.find(m=>m>p&&m-p<=BAT_REACH),amount=next?next-p:4;H.shift(r,id,amount,now,'🦇 Lo stormo di pipistrelli solleva '+name(r,id)+(next?' fino al prossimo nido':'')+': +'+amount+'.',{fx:'bat',tile});return}
 if(t.type==='key'){H.statCount(r,id,'keys');let got=addKeys(v,id,2);H.animate(r,id,p,[],now,got?'🗝️ '+name(r,id)+' trova '+(got===1?'una chiave':got+' chiavi')+' arrugginite! Ora ne ha '+keys(v,id)+'.':'🗝️ Il mazzo è già pieno: '+name(r,id)+' ha '+KEY_MAX+' chiavi.',{fx:'key',got,tile});return}
 if(t.type==='door'){
  H.statCount(r,id,'doors');
  if(keys(v,id)>=DOOR_PRICE){v.pending={type:'door',at:p,remaining:0};r.nextAt=now;return}
  let donor=r.order.filter(j=>j!==id&&keys(v,j)>0).sort((a,b)=>keys(v,b)-keys(v,a)||r.order.indexOf(a)-r.order.indexOf(b))[0];
  if(donor){v.keys[donor]--;addKeys(v,id,1);H.animate(r,id,p,[],now,'🤵 Il maggiordomo fantasma sfila una chiave dalla tasca di '+name(r,donor)+' e la consegna a '+name(r,id)+'!',{fx:'doorSteal',target:donor,tile});return}
  H.shift(r,id,-2,now,'🚪 Nessuno ha chiavi: la porta sbatte in faccia a '+name(r,id)+'. −2.',{fx:'doorSlam',bad:true,tile});return;
 }
 if(t.type==='trap'){
  H.statCount(r,id,'traps');
  if(keys(v,id)>0){v.keys[id]--;H.animate(r,id,p,[],now,'🕳️ La botola scricchiola… '+name(r,id)+' infila una chiave nel meccanismo e la blocca! (🗝️ '+keys(v,id)+')',{fx:'trapBlocked',tile});return}
  H.shift(r,id,-TRAP_BACK,now,'🕳️ Botola! '+name(r,id)+' scivola di sotto e riemerge '+TRAP_BACK+' caselle indietro.',{fx:'trap',bad:true,tile});return;
 }
 if(t.type==='raven'){H.statCount(r,id,'ravens');let ahead=H.explorers(r).filter(j=>j!==id&&v.positions[j]>p).length,got=addKeys(v,id,Math.max(1,ahead));H.animate(r,id,p,[],now,'🐦‍⬛ Il corvo messaggero '+(ahead?'vede '+ahead+(ahead===1?' rivale':' rivali')+' davanti a te':'premia chi guida la spedizione')+' e porta '+(got?got+(got===1?' chiave':' chiavi'):'… nulla: il mazzo è pieno')+' a '+name(r,id)+'!',{fx:'raven',got,tile});return}
 if(t.type==='potion'){H.statCount(r,id,'potions');v.glow=v.glow||{};v.glow[id]=1;H.animate(r,id,p,[],now,'🧪 '+name(r,id)+' beve la pozione della strega: al prossimo lancio avrà un D4 in più!',{fx:'potion',tile});return}
 if(t.type==='midnight'){H.statCount(r,id,'midnights');v.hotUntil=Math.max(v.hotUntil,r.round+2);H.animate(r,id,p,[],now,'🕛 DONG! Rintocchi di mezzanotte: i passaggi segreti sono infestati per il resto del round e i prossimi due.',{fx:'midnight',tile});return}
 if(t.type==='ghost'){H.statCount(r,id,'ghosts');if(!H.explorers(r).some(j=>j!==id)){H.shift(r,id,2,now,'👻 Il fantasma non trova nessun altro da spaventare e ti indica una scorciatoia: +2.',{fx:'ghostLonely',tile});return}v.pending={type:'ghost',at:p,remaining:0};r.nextAt=now;return}
 if(t.type==='mirror'){
  H.statCount(r,id,'mirrors');let faces=mirrorCandidates(r,id,H);
  if(!faces.length){H.animate(r,id,p,[],now,'🪞 Lo specchio maledetto riflette solo '+name(r,id)+'. Nessuno scambio.',{fx:'mirror',faces:[],face:-1,tile});return}
  let face=Math.floor(rnd()*faces.length),other=faces[face],to=v.positions[other];v.positions[id]=to;v.positions[other]=p;
  H.animate(r,id,p,[],now,'🪞 Lo specchio maledetto scambia '+name(r,id)+' e '+name(r,other)+' di posto! ('+p+' ⇄ '+to+')',{fx:'mirror',faces,face,other,to,tile});return;
 }
 if(t.type==='duel'){if(!H.explorers(r).some(j=>j!==id)){H.shift(r,id,2,now,'⚔️ Nessuno accetta la sfida: avanzi di 2 per il coraggio.',{fx:'duel',duel:null,tile});return}v.pending={type:'duel',at:p,remaining:0};r.nextAt=now;return}
 throw Error('Casella del castello non valida.');
}
// Porta: aprirla con le chiavi (pick 0) o tenersele (pick 1).
export function castleDoor(r,id,pick,now,H){
 let v=r.island,p=v.positions[id];v.pending=null;
 if(pick===0){H.check(keys(v,id)>=DOOR_PRICE,'Servono '+DOOR_PRICE+' chiavi.');v.keys[id]-=DOOR_PRICE;H.travel(r,id,DOOR_RIDE,now,{fx:'door',tile:p,msg:'🚪 '+name(r,id)+' gira '+DOOR_PRICE+' chiavi nella serratura: la porta si apre su un corridoio nascosto! +'+DOOR_RIDE+'.'});return}
 H.animate(r,id,p,[],now,'🚪 '+name(r,id)+' si tiene le chiavi e lascia chiusa la porta.',{fx:'doorSkip',tile:p});
}
// Fantasma: il giocatore sceglie chi spaventare.
export function castleGhost(r,id,target,now,H){
 let v=r.island,p=v.positions[id];H.check(target&&target!==id&&H.explorers(r).includes(target),'Bersaglio non valido.');v.pending=null;
 let from=v.positions[target],end=Math.max(0,from-GHOST_BACK);v.positions[target]=end;
 H.animate(r,target,from,H.pathBetween(from,end),now,'👻 '+name(r,id)+' libera il fantasma: '+name(r,target)+' scappa terrorizzato indietro di '+(from-end)+' caselle!',{fx:'ghost',by:id,target,tile:p});
}
// Prova coi dadi superata pagando 2 chiavi (pick 2). Non vale per le funi.
export function castleGatePay(r,id,now,H,bonus){
 let v=r.island,pending=v.pending,g=CASTLE_GATES[pending.at];H.check(!g.rope,'Sulla fune bisogna arrampicarsi.');H.check(keys(v,id)>=CGATE_PRICE,'Servono '+CGATE_PRICE+' chiavi.');v.keys[id]-=CGATE_PRICE;v.pending=null;H.statCount(r,id,'events');H.statCount(r,id,'passed');
 let go=pending.remaining+bonus,msg='🗝️ '+name(r,id)+' usa '+CGATE_PRICE+' chiavi e supera '+g.name.toLowerCase()+' senza rischi!'+(bonus?' +'+bonus+' passi di slancio.':'');
 if(go>0)H.travel(r,id,go,now,{fx:'keysPaid',msg});else H.animate(r,id,v.positions[id],[],now,msg,{fx:'keysPaid'});
}
// ——— Scelte della CPU ———
export function castleCpuDoor(r,id){let v=r.island,lead=Math.max(...r.order.map(j=>v.positions[j]));return lead-v.positions[id]>=3||keys(v,id)>=4?0:1}
export function castleCpuGhost(r,id,H){let v=r.island,others=H.explorers(r).filter(j=>j!==id);
 let lead=others.sort((a,b)=>v.positions[b]-v.positions[a]||r.order.indexOf(a)-r.order.indexOf(b))[0];
 if(lead&&v.positions[lead]>=v.positions[id])return lead;return H.nearestBehind(r,id)||lead}
export function castleCpuGatePay(r,id,need,at){let v=r.island;return !isRopeGate(at)&&keys(v,id)>=CGATE_PRICE&&(need>=4||keys(v,id)>=4)}
