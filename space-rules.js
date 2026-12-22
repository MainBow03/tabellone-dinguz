// Star Party — L'Isola dei Dadi, mappa "Stazione Spaziale".
// Regole condivise e deterministiche (nessun DOM): 120 caselle come le altre mappe, eventi a tema.
// Percorso: hangar di lancio → serra idroponica → laboratorio → passeggiata nello spazio → sala comandi → navicella di fuga.
// Le funzioni ricevono H, gli strumenti di movimento di island-mode.js (animate, travel, shift…).
export const SPACE_ZONES=['Hangar di lancio','Serra idroponica','Laboratorio','Passeggiata spaziale','Sala comandi'];
export const SPACE_ZONE_ICONS=['🚀','🌱','🧪','👨‍🚀','🛰️'];
export const SPACE_GATES={
 24:{name:'Portellone della serra',need:3,back:4,safe:'Condotto di ventilazione',icon:'🚪'},
 48:{name:'Scanner del laboratorio',need:4,back:5,safe:'Corridoio di servizio',icon:'🔬'},
 72:{name:'Camera stagna',need:4,back:5,safe:'Portello di emergenza',icon:'🧑‍🚀'},
 96:{name:'Sciame di detriti',need:4,back:6,safe:'Orbita lunga',icon:'☄️'},
 112:{name:'Codice di lancio',need:5,back:8,safe:'Console manuale',icon:'🔐'}
};
export const S_BLUE={4:4,15:5,21:4,28:5,39:6,52:4,61:6,68:5,76:5,85:6,92:5,100:5,107:4,116:4};
export const S_RED={11:-4,18:-4,31:-5,42:-5,46:-5,55:-5,64:-6,70:-6,74:-5,79:-6,94:-6,98:-6,103:-6,110:-6,114:-6,118:-6};
// Portali: un tunnel di luce porta a una casella precisa più avanti.
export const PORTAL={7:16,33:41,57:65,81:89,102:108};
export const JETPACK=[13,22,36,47,82,117];
export const CELL=[5,14,30,37,53,62,75,91,101,111];
export const AIRLOCK=[26,50,59,66,105,113];
export const METEOR=[19,45,67,84,99];
export const ALIEN=[27,69,80,109];
export const HOLE=[77,88,95];
export const BOOST=[34,83,90,97];
export const GRAVITY=[60,93];
export const SDUEL=[40,63,86,106];
export const CELL_MAX=5,AIRLOCK_PRICE=2,AIRLOCK_RIDE=7,SGATE_PRICE=2,METEOR_BACK=4,METEOR_REACH=15,HOLE_BACK=5,HOLE_REACH=6,SVS_STEPS=4,JET_REACH=12;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// Gravità invertita (hot): le caselle blu diventano rosse e le rosse diventano blu.
export function spaceTile(i,hot=false){
 if(i===0)return {type:'start',label:'Partenza',color:'#f9cd70'};
 if(i===120)return {type:'goal',label:'Navicella',color:'#ffe875'};
 if(SPACE_GATES[i])return {type:'gate',label:'!',color:'#c6a9ff'};
 if(PORTAL[i])return {type:'portal',label:'+'+(PORTAL[i]-i),color:'#c77dff'};
 if(JETPACK.includes(i))return {type:'jetpack',label:'↟',color:'#7fd8ff'};
 if(CELL.includes(i))return {type:'cell',label:'+2',color:'#c8ff4a'};
 if(AIRLOCK.includes(i))return {type:'airlock',label:'⚡2',color:'#d79a5a'};
 if(METEOR.includes(i))return {type:'meteor',label:'−'+METEOR_BACK,color:'#ff9f3a'};
 if(ALIEN.includes(i))return {type:'alien',label:'👾',color:'#6dff8a'};
 if(HOLE.includes(i))return {type:'hole',label:'−'+HOLE_BACK,color:'#8a7bff'};
 if(BOOST.includes(i))return {type:'boost',label:'+D4',color:'#ffd36b'};
 if(GRAVITY.includes(i))return {type:'gravity',label:'⇅',color:'#ff7ae0'};
 if(SDUEL.includes(i))return {type:'duel',label:'VS',color:'#ff8f5a'};
 let b=S_BLUE[i],r=S_RED[i];
 if(b)return hot?{type:'red',label:'−'+b,color:'#fa516b'}:{type:'blue',label:'+'+b,color:'#36baff'};
 if(r)return hot?{type:'blue',label:'+'+(-r),color:'#36baff'}:{type:'red',label:String(r),color:'#fa516b'};
 return {type:'normal',label:String(i),color:'#e4ddbb'};
}
export function spaceDelta(i,hot=false){let b=S_BLUE[i],r=S_RED[i];if(b)return hot?-b:b;if(r)return hot?-r:r;return 0}
export const SPACE_ABOUT={
 portal:'Entri nel portale: un tunnel di luce ti porta alla casella indicata.',
 jetpack:'Allacci il jetpack e voli fino alla prossima stazione jetpack (entro '+JET_REACH+' caselle), altrimenti +4.',
 cell:'Raccogli 2 celle di energia (massimo '+CELL_MAX+'). Aprono le camere stagne, alimentano lo scudo e aiutano nelle prove.',
 airlock:'Camera stagna di servizio: con '+AIRLOCK_PRICE+' celle la attivi e prendi la scorciatoia, +'+AIRLOCK_RIDE+'. Senza celle, il drone di servizio ne preleva una da chi ne ha di più e te la porta.',
 meteor:'Pioggia di meteoriti sul rivale più vicino davanti a te (entro '+METEOR_REACH+' caselle): arretra di '+METEOR_BACK+'. Se ha una cella, lo scudo la consuma e para il colpo.',
 alien:'Un alieno clandestino si nasconde nella tuta del rivale che scegli: gli ruba una cella per te e al prossimo lancio non avrà il dado bonus.',
 hole:'Il buco nero risucchia indietro di '+HOLE_BACK+' te e il rivale più vicino (entro '+HOLE_REACH+' caselle). Chi ha una cella accende i razzi e resiste.',
 boost:'Razzo turbo: al prossimo lancio aggiungi un D4.',
 gravity:'Gravità invertita: per questo round e i prossimi due si cammina sul soffitto e le caselle blu e rosse si scambiano.',
 duel:'Sfida VS: scegli tu l’avversario e giocate un minigioco 1 contro 1. Chi vince avanza di '+SVS_STEPS+', chi perde arretra di '+SVS_STEPS+'.'
};
export function spaceInspectAbout(type){return SPACE_ABOUT[type]||''}

// ——— Celle di energia ———
const name=(r,id)=>r.players[id].name;
export function cells(v,id){return v.cells?.[id]||0}
function addCells(v,id,n){v.cells=v.cells||{};let before=cells(v,id),after=clamp(before+n,0,CELL_MAX);v.cells[id]=after;return after-before}
function spend(v,id){if(cells(v,id)<1)return false;v.cells[id]--;return true}

// ——— Effetti delle caselle ———
export function spaceSettle(r,id,now,rnd,H){
 let v=r.island,p=v.positions[id],hot=r.round<=v.hotUntil,t=spaceTile(p,hot),tile=p;
 v.pending=null;
 if(t.type==='blue'||t.type==='red'){let delta=spaceDelta(p,hot);H.statCount(r,id,delta>0?'positive':'negative');H.shift(r,id,delta,now,(hot?'🙃 Gravità invertita · ':'')+(delta>0?'Casella blu':'Casella rossa')+' · '+(delta>0?'+':'')+delta+' spazi',{effect:true});return}
 if(t.type!=='duel')H.statCount(r,id,'events');
 if(t.type==='portal'){H.statCount(r,id,'portals');let to=PORTAL[p];H.shift(r,id,to-p,now,'🌀 '+name(r,id)+' salta nel portale: il tunnel di luce porta alla casella '+to+'! +'+(to-p),{fx:'portal',tile});return}
 if(t.type==='jetpack'){H.statCount(r,id,'jetpacks');let next=JETPACK.find(m=>m>p&&m-p<=JET_REACH),amount=next?next-p:4;H.shift(r,id,amount,now,'🎒 '+name(r,id)+' accende il jetpack'+(next?' e vola fino alla prossima stazione':'')+': +'+amount+'.',{fx:'jetpack',tile});return}
 if(t.type==='cell'){H.statCount(r,id,'cells');let got=addCells(v,id,2);H.animate(r,id,p,[],now,got?'⚡ '+name(r,id)+' ricarica '+(got===1?'una cella':got+' celle')+' di energia! Ora ne ha '+cells(v,id)+'.':'⚡ Le batterie sono già piene: '+name(r,id)+' ha '+CELL_MAX+' celle.',{fx:'cell',got,tile});return}
 if(t.type==='airlock'){
  H.statCount(r,id,'airlocks');
  if(cells(v,id)>=AIRLOCK_PRICE){v.pending={type:'airlock',at:p,remaining:0};r.nextAt=now;return}
  let donor=r.order.filter(j=>j!==id&&cells(v,j)>0).sort((a,b)=>cells(v,b)-cells(v,a)||r.order.indexOf(a)-r.order.indexOf(b))[0];
  if(donor){v.cells[donor]--;addCells(v,id,1);H.animate(r,id,p,[],now,'🤖 Il drone di servizio preleva una cella da '+name(r,donor)+' e la consegna a '+name(r,id)+'!',{fx:'airlockSteal',target:donor,tile});return}
  H.shift(r,id,-2,now,'🚫 Nessuno ha celle: la camera stagna resta spenta e '+name(r,id)+' torna indietro di 2.',{fx:'airlockSlam',bad:true,tile});return;
 }
 if(t.type==='meteor'){
  H.statCount(r,id,'meteors');let rivals=H.explorers(r).filter(j=>j!==id);
  if(!rivals.length){H.shift(r,id,2,now,'☄️ I meteoriti passano lontano: la scia ti spinge avanti di 2.',{fx:'meteorLonely',tile});return}
  let target=rivals.filter(j=>v.positions[j]>p&&v.positions[j]-p<=METEOR_REACH).sort((a,b)=>v.positions[a]-v.positions[b])[0]||H.nearestBehind(r,id)||rivals.sort((a,b)=>v.positions[a]-v.positions[b])[0];
  let from=v.positions[target];
  if(spend(v,target)){H.animate(r,target,from,[],now,'☄️ Pioggia di meteoriti su '+name(r,target)+'… lo scudo consuma una cella e para il colpo! (⚡ '+cells(v,target)+')',{fx:'meteorBlocked',by:id,target,tile});return}
  let end=Math.max(0,from-METEOR_BACK);v.positions[target]=end;
  H.animate(r,target,from,H.pathBetween(from,end),now,'☄️ Pioggia di meteoriti! '+name(r,target)+' viene colpito e arretra di '+(from-end)+' caselle.',{fx:'meteor',by:id,target,tile});return;
 }
 if(t.type==='alien'){H.statCount(r,id,'aliens');if(!H.explorers(r).some(j=>j!==id)){H.shift(r,id,2,now,'👾 L’alieno clandestino non trova nessun altro e ti fa da guida: +2.',{fx:'alienLonely',tile});return}v.pending={type:'alien',at:p,remaining:0};r.nextAt=now;return}
 if(t.type==='hole'){
  H.statCount(r,id,'holes');
  let rival=H.explorers(r).filter(j=>j!==id&&Math.abs(v.positions[j]-p)<=HOLE_REACH).sort((a,b)=>Math.abs(v.positions[a]-p)-Math.abs(v.positions[b]-p)||r.order.indexOf(a)-r.order.indexOf(b))[0];
  let meSafe=spend(v,id),rivalSafe=rival?spend(v,rival):false,parts=[];
  let move=(j)=>{let from=v.positions[j],end=Math.max(0,from-HOLE_BACK);v.positions[j]=end;return {id:j,from,path:H.pathBetween(from,end)}};
  let mine=meSafe?null:move(id),theirs=rival&&!rivalSafe?move(rival):null;
  parts.push(meSafe?name(r,id)+' accende i razzi e resiste':name(r,id)+' viene risucchiato indietro di '+mine.path.length);
  if(rival)parts.push(rivalSafe?name(r,rival)+' si salva con i razzi':name(r,rival)+' arretra di '+theirs.path.length);
  let msg='🕳️ Il buco nero si spalanca! '+parts.join(', ')+'.';
  if(mine){H.animate(r,id,mine.from,mine.path,now,msg,{fx:'hole',bad:true,also:theirs||undefined,target:rival||null,tile});return}
  if(theirs){H.animate(r,rival,theirs.from,theirs.path,now,msg,{fx:'hole',by:id,target:rival,tile});return}
  H.animate(r,id,p,[],now,msg,{fx:'holeSafe',target:rival||null,tile});return;
 }
 if(t.type==='boost'){H.statCount(r,id,'boosts');v.glow=v.glow||{};v.glow[id]=1;H.animate(r,id,p,[],now,'🚀 '+name(r,id)+' monta il razzo turbo: al prossimo lancio avrà un D4 in più!',{fx:'boost',tile});return}
 if(t.type==='gravity'){H.statCount(r,id,'gravities');v.hotUntil=Math.max(v.hotUntil,r.round+2);H.animate(r,id,p,[],now,'🙃 Il generatore impazzisce: GRAVITÀ INVERTITA! Per il resto del round e i prossimi due le caselle blu e rosse si scambiano.',{fx:'gravity',tile});return}
 if(t.type==='duel'){if(!H.explorers(r).some(j=>j!==id)){H.shift(r,id,2,now,'⚔️ Nessuno accetta la sfida: avanzi di 2 per il coraggio.',{fx:'duel',duel:null,tile});return}v.pending={type:'duel',at:p,remaining:0};r.nextAt=now;return}
 throw Error('Casella della stazione non valida.');
}
// Camera stagna: attivarla con le celle (pick 0) o tenersele (pick 1).
export function spaceAirlock(r,id,pick,now,H){
 let v=r.island,p=v.positions[id];v.pending=null;
 if(pick===0){H.check(cells(v,id)>=AIRLOCK_PRICE,'Servono '+AIRLOCK_PRICE+' celle.');v.cells[id]-=AIRLOCK_PRICE;H.travel(r,id,AIRLOCK_RIDE,now,{fx:'airlock',tile:p,msg:'🚪 '+name(r,id)+' inserisce '+AIRLOCK_PRICE+' celle: la camera stagna si apre su un corridoio rapido! +'+AIRLOCK_RIDE+'.'});return}
 H.animate(r,id,p,[],now,'🚪 '+name(r,id)+' si tiene le celle e lascia chiusa la camera stagna.',{fx:'airlockSkip',tile:p});
}
// Alieno clandestino: il giocatore sceglie chi rallentare.
export function spaceAlien(r,id,target,now,H){
 let v=r.island,p=v.positions[id];H.check(target&&target!==id&&H.explorers(r).includes(target),'Bersaglio non valido.');v.pending=null;
 let stole=cells(v,target)>0&&cells(v,id)<CELL_MAX;if(stole){v.cells[target]--;addCells(v,id,1)}
 v.tired=v.tired||{};v.tired[target]=1;
 H.animate(r,id,p,[],now,'👾 L’alieno clandestino salta nella tuta di '+name(r,target)+(stole?', gli ruba una cella per '+name(r,id):'')+' e lo distrae: al prossimo lancio niente dado bonus!',{fx:'alien',by:id,target,stole,tile:p});
}
// Prova coi dadi superata pagando 2 celle (pick 2).
export function spaceGatePay(r,id,now,H,bonus){
 let v=r.island,pending=v.pending,g=SPACE_GATES[pending.at];H.check(cells(v,id)>=SGATE_PRICE,'Servono '+SGATE_PRICE+' celle.');v.cells[id]-=SGATE_PRICE;v.pending=null;H.statCount(r,id,'events');H.statCount(r,id,'passed');
 let go=pending.remaining+bonus,msg='⚡ '+name(r,id)+' usa '+SGATE_PRICE+' celle e supera '+g.name.toLowerCase()+' senza rischi!'+(bonus?' +'+bonus+' passi di slancio.':'');
 if(go>0)H.travel(r,id,go,now,{fx:'cellsPaid',msg});else H.animate(r,id,v.positions[id],[],now,msg,{fx:'cellsPaid'});
}
// ——— Scelte della CPU ———
export function spaceCpuAirlock(r,id){let v=r.island,lead=Math.max(...r.order.map(j=>v.positions[j]));return lead-v.positions[id]>=3||cells(v,id)>=4?0:1}
export function spaceCpuAlien(r,id,H){let v=r.island,others=H.explorers(r).filter(j=>j!==id);
 let lead=others.sort((a,b)=>v.positions[b]-v.positions[a]||r.order.indexOf(a)-r.order.indexOf(b))[0];
 if(lead&&v.positions[lead]>=v.positions[id])return lead;return H.nearestBehind(r,id)||lead}
export function spaceCpuGatePay(r,id,need){let v=r.island;return cells(v,id)>=SGATE_PRICE&&(need>=4||cells(v,id)>=4)}
