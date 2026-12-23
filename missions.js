// Missioni giornaliere e settimanali di Star Party.
// Danno esperienza extra (totals.missionXp) che si somma al livello del profilo.
//
// Come funziona: index.html, in careerCollect, confronta i totali del profilo
// prima e dopo aver unito i dati della partita e passa la differenza a
// missionsApply(). Lo stato delle missioni sta nel profilo salvato
// (localStorage 'sp-career-v1', campo "missions"), quindi niente Firebase.
//
// NUOVA MISSIONE: aggiungila a DAILY_POOL, CHALLENGES o WEEKLY_POOL. La funzione
// "v" riceve la differenza della partita (d) e restituisce di quanto avanzare.
// Le sfide dei minigiochi usano le chiavi di CAREER_EXTRA_EMPTY / careerEmpty.

export function dayKey(d=new Date()){return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
export function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
export function dailyMini(ids){let list=[...ids].sort();return list.length?list[hash('sp-day-'+dayKey())%list.length]:null}

// Settimana ISO (lunedì-domenica) in ora locale.
export function weekKey(d=new Date()){let t=new Date(d.getFullYear(),d.getMonth(),d.getDate()),wd=(t.getDay()+6)%7;t.setDate(t.getDate()-wd+3);let y=t.getFullYear(),first=new Date(y,0,4),w=1+Math.round(((t-first)/864e5-3+((first.getDay()+6)%7))/7);return y+'-W'+w}
function yesterdayKey(){let d=new Date();d.setDate(d.getDate()-1);return dayKey(d)}

const MODE_KEYS=['party','stepup','survival','points','energy','island','tourney'];
const sumGames=(d,list)=>list.reduce((s,k)=>s+(d.games[k]?.played||0),0);
const winGames=(d,list)=>list.reduce((s,k)=>s+(d.games[k]?.wins||0),0);
const modes=d=>MODE_KEYS.reduce((s,k)=>s+(d[k]||0),0);
const modeWins=d=>MODE_KEYS.reduce((s,k)=>s+(d[k+'Wins']||0),0);

// Missioni fisse del giorno: legate al minigioco del giorno.
function dailyFixed(daily,info){let g=info[daily]||{name:'il minigioco del giorno',icon:'🎮'};return [
  {id:'dayPlay',icon:g.icon,text:'Gioca a '+g.name+', il minigioco del giorno',target:1,xp:60,v:d=>d.games[daily]?.played||0,tag:'Minigioco del giorno',game:daily},
  {id:'dayWin',icon:'👑',text:'Vinci '+g.name,target:1,xp:100,v:d=>d.games[daily]?.wins||0,tag:'Minigioco del giorno',game:daily}
]}

// Missioni generiche: ne escono 2 al giorno.
function dailyPool(cats){let c=cats[0];return [
  {id:'play3',icon:'🎮',text:'Completa 3 minigiochi',target:3,xp:50,v:d=>d.mini||0},
  {id:'play5',icon:'🎟️',text:'Completa 5 minigiochi',target:5,xp:80,v:d=>d.mini||0},
  {id:'win2',icon:'🥇',text:'Vinci 2 minigiochi',target:2,xp:80,v:d=>d.wins||0},
  {id:'podium3',icon:'🎖️',text:'Sali sul podio 3 volte',target:3,xp:60,v:d=>d.podiums||0},
  {id:'variety3',icon:'🎡',text:'Gioca 3 minigiochi diversi',target:3,xp:70,distinct:true},
  {id:'streak2',icon:'🔥',text:'Vinci 2 minigiochi di fila nella stessa stanza',target:2,xp:90,streak:true},
  ...(c?[{id:'cat_'+c.id,icon:c.icon,text:'Gioca 2 minigiochi della categoria '+c.name,target:2,xp:60,v:d=>sumGames(d,c.games)},
         {id:'catwin_'+c.id,icon:c.icon,text:'Vinci un minigioco della categoria '+c.name,target:1,xp:80,v:d=>winGames(d,c.games)}]:[]),
  {id:'mode1',icon:'🎲',text:'Concludi una partita di una modalità (non Partita libera)',target:1,xp:100,v:modes}
]}

// Sfide dei minigiochi: ne esce 1 al giorno, solo tra i minigiochi presenti.
const CHALLENGES=[
  {id:'fish',game:'fish',icon:'🦪',text:'Raccogli 30 perle alla Pesca della fortuna',target:30,key:'fishPearls'},
  {id:'kart',game:'kart',icon:'🏎️',text:'Taglia il traguardo di Star Kart',target:1,key:'kartFinish'},
  {id:'logs',game:'logs',icon:'🪵',text:'Taglia il traguardo di Tronchi Rotanti',target:1,key:'logsFinish'},
  {id:'sled',game:'sled',icon:'✨',text:'Fai 4 trick in volo in Slittino a valanga',target:4,key:'sledTricks'},
  {id:'hens',game:'hens',icon:'🐔',text:'Porta 6 galline nel tuo recinto in Ladri di galline',target:6,key:'hensCaught'},
  {id:'brawl',game:'brawl',icon:'💎',text:'Raccogli 8 gemme nell’Arena delle Gemme',target:8,key:'brawlGems'},
  {id:'dance',game:'dance',icon:'🕺',text:'Azzecca 30 mosse in Mosse di danza',target:30,key:'danceMoves'},
  {id:'date',game:'date',icon:'💘',text:'Conquista 40 cuori in Appuntamento al buio',target:40,key:'dateHearts'},
  {id:'owl',game:'owl',icon:'🦉',text:'Supera 3 round in Uno, due, tre, stella!',target:3,key:'owlRounds'},
  {id:'wire',game:'wire',icon:'🪢',text:'Fai 25 frecce perfette in Equilibrio sul filo',target:25,key:'wirePerfect'},
  {id:'press',game:'press',icon:'🛡️',text:'Supera 4 round nella Pressa delle Botole',target:4,key:'pressRounds'},
  {id:'manor',game:'manor',icon:'🗝️',text:'Apri 15 porte in Fuga dalla Magione',target:15,key:'manorDoors'},
  {id:'bumper',game:'bumper',icon:'🎈',text:'Scoppia 8 palloncini in Palloncini-scontro',target:8,key:'bumperPops'},
  {id:'duel',game:'duel',icon:'⚔️',text:'Vinci 2 duelli singoli in Duelli fortunati',target:2,key:'duelMatchWins'},
  {id:'ice',game:'ice',icon:'🐧',text:'Dai 3 spinte ne L’ultimo iceberg',target:3,key:'icePushes'},
  {id:'museum',game:'museum',icon:'💎',text:'Raccogli 15 gemme al Museo a mezzanotte',target:15,key:'museumGems'},
  {id:'shadow',game:'shadow',icon:'🌑',text:'Resta 60 secondi nell’ombra in L’Ultimo nell’Ombra',target:60,key:'shadowSeconds'},
  {id:'bombs',game:'bombs',icon:'😅',text:'Fai 5 schivate al pelo in Lancia-bombe a tradimento',target:5,key:'bombsDodges'},
  {id:'clock',game:'clock',icon:'🕰️',text:'Arriva alla fine de L’orologio matto ancora in gara',target:1,key:'clockSurvive'}
];

const WEEKLY_POOL=[
  {id:'wplay25',icon:'🎪',text:'Completa 25 minigiochi',target:25,xp:300,v:d=>d.mini||0},
  {id:'wwin10',icon:'🏆',text:'Vinci 10 minigiochi',target:10,xp:350,v:d=>d.wins||0},
  {id:'wpodium15',icon:'🏟️',text:'Sali sul podio 15 volte',target:15,xp:300,v:d=>d.podiums||0},
  {id:'wvariety10',icon:'🧭',text:'Gioca 10 minigiochi diversi',target:10,xp:300,distinct:true},
  {id:'wmodes3',icon:'🎲',text:'Concludi 3 partite di modalità (non Partita libera)',target:3,xp:350,v:modes},
  {id:'wmodewin',icon:'👑',text:'Vinci una partita di una modalità',target:1,xp:300,v:modeWins},
  {id:'wdaily3',icon:'📅',text:'Completa tutte le missioni del giorno in 3 giorni',target:3,xp:400,v:d=>d.dailyAll||0},
  {id:'wstreak3',icon:'☄️',text:'Vinci 3 minigiochi di fila nella stessa stanza',target:3,xp:300,streak:true}
];

export const DAILY_BONUS=120,WEEKLY_BONUS=400;

function pick(list,n,seed){let a=[...list],out=[],z=seed>>>0;while(a.length&&out.length<n){z=(Math.imul(z,1664525)+1013904223)>>>0;out.push(a.splice(z%a.length,1)[0])}return out}

// Elenco delle missioni di oggi e di questa settimana (sempre uguali per tutti nello stesso giorno).
export function missionsList(info,cats,day=dayKey(),week=weekKey()){
  let ids=Object.keys(info),daily=dailyMini(ids),seed=hash('sp-mis-'+day);
  let cat=pick((cats||[]).filter(c=>c.games.some(g=>info[g])),1,seed^0x5bd1)[0];
  let catGames=cat?{...cat,games:cat.games.filter(g=>info[g])}:null;
  // Due missioni generiche di famiglie diverse (mai "3 minigiochi" e "5 minigiochi" insieme).
  let fam=m=>m.id.replace(/\d+$/,'').replace(/^catwin_/,'cat_'),general=[];
  for(let m of pick(dailyPool(catGames?[catGames]:[]),99,seed))if(general.length<2&&!general.some(g=>fam(g)===fam(m)))general.push(m);
  let ch=pick(CHALLENGES.filter(c=>info[c.game]&&c.game!==daily),1,seed^0x9e37)[0];
  let challenge=ch?{id:'ch_'+ch.id,icon:ch.icon,text:ch.text,target:ch.target,xp:90,v:d=>d[ch.key]||0,tag:'Sfida del giorno',game:ch.game}:null;
  let dailyList=[...dailyFixed(daily,info),...general,...(challenge?[challenge]:[])];
  let weekly=pick(WEEKLY_POOL,3,hash('sp-week-'+week));
  return {daily:dailyList,weekly,dailyMini:daily};
}

function emptyBlock(key){return {key,prog:{},done:{},seen:[],bonus:false}}
// Riporta lo stato a oggi: cambia giorno o settimana = missioni nuove.
export function missionsState(s,day=dayKey(),week=weekKey()){
  s=s&&typeof s==='object'?s:{};
  if(!s.day||s.day.key!==day)s.day=emptyBlock(day);
  if(!s.week||s.week.key!==week)s.week=emptyBlock(week);
  for(let b of [s.day,s.week]){b.prog=b.prog||{};b.done=b.done||{};b.seen=Array.isArray(b.seen)?b.seen:[]}
  return s;
}

// d: differenza dei totali della carriera in questa raccolta.
// extra: {streak} serie di vittorie attuale nella stanza.
// Restituisce le missioni appena completate e l'XP guadagnata.
export function missionsApply(totals,state,d,extra,info,cats){
  let s=missionsState(state),L=missionsList(info,cats),fresh=[],xp=0;
  let played=Object.keys(d.games||{}).filter(k=>d.games[k]?.played>0);
  function run(block,list,bonusXp,bonusName){
    for(let k of played)if(!block.seen.includes(k))block.seen.push(k);
    for(let m of list){
      if(block.done[m.id])continue;
      let cur=block.prog[m.id]||0;
      if(m.distinct)cur=block.seen.length;
      else if(m.streak)cur=Math.max(cur,extra?.streak||0);
      else cur+=Math.max(0,Number(m.v(d))||0);
      block.prog[m.id]=Math.min(m.target,cur);
      if(cur>=m.target){block.done[m.id]=Date.now();fresh.push(m);xp+=m.xp;totals.missionsDone=(totals.missionsDone||0)+1;if(m.id==='dayPlay')totals.dailyMiniPlays=(totals.dailyMiniPlays||0)+1;if(m.id==='dayWin')totals.dailyMiniWins=(totals.dailyMiniWins||0)+1}
    }
    if(!block.bonus&&list.length&&list.every(m=>block.done[m.id])){block.bonus=true;xp+=bonusXp;fresh.push({id:'bonus',icon:'🎁',text:bonusName,xp:bonusXp});return true}
    return false;
  }
  if(run(s.day,L.daily,DAILY_BONUS,'Tutte le missioni del giorno')){
    totals.dailyAllDays=(totals.dailyAllDays||0)+1;
    totals.dayStreak=s.lastAllDay===yesterdayKey()?(totals.dayStreak||0)+1:1;
    totals.dayStreakBest=Math.max(totals.dayStreakBest||0,totals.dayStreak);
    s.lastAllDay=s.day.key;d={...d,dailyAll:1};
  }
  if(run(s.week,L.weekly,WEEKLY_BONUS,'Tutte le missioni della settimana'))totals.weeklyAll=(totals.weeklyAll||0)+1;
  totals.missionXp=(totals.missionXp||0)+xp;
  return {state:s,fresh,xp};
}

function untilText(ms){let h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4);return h>=24?Math.floor(h/24)+' g '+(h%24)+' h':h?h+' h '+m+' min':m+' min'}
export function missionsTimers(now=new Date()){let end=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1),wd=(now.getDay()+6)%7,wend=new Date(now.getFullYear(),now.getMonth(),now.getDate()+7-wd);return {day:untilText(end-now),week:untilText(wend-now)}}

const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function row(m,block){let p=Math.min(m.target,block.prog[m.id]||0),done=!!block.done[m.id];if(m.distinct&&!done)p=Math.min(m.target,block.seen.length);return `<li class="mis-row${done?' done':''}"><span class="mis-ico" aria-hidden="true">${done?'✓':m.icon}</span><span class="mis-txt">${m.tag?`<em>${h(m.tag)}</em>`:''}<strong>${h(m.text)}</strong><span class="mis-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${m.target}" aria-valuenow="${p}"><i style="width:${Math.round(p/m.target*100)}%"></i></span></span><span class="mis-side"><b>${done?'Fatta':p+' / '+m.target}</b><small>+${m.xp} XP</small>${m.game&&!done?`<button type="button" class="mis-play" data-action="quickStart" data-game="${h(m.game)}" title="Gioca subito con 3 CPU">Gioca</button>`:''}</span></li>`}

// Pannello delle missioni (home e profilo). compact = solo le missioni del giorno.
export function missionsHTML(state,info,cats,opts={}){
  let s=missionsState(state),L=missionsList(info,cats),T=missionsTimers();
  let dn=L.daily.filter(m=>s.day.done[m.id]).length,wn=L.weekly.filter(m=>s.week.done[m.id]).length;
  let dayBox=`<div class="mis-box"><div class="mis-head"><div><span class="mis-kicker">MISSIONI DEL GIORNO</span><strong>${dn} / ${L.daily.length} completate</strong></div><span class="mis-timer" title="Le missioni si rinnovano a mezzanotte">⏳ ${T.day}</span></div><ul class="mis-list">${L.daily.map(m=>row(m,s.day)).join('')}</ul><p class="mis-bonus${s.day.bonus?' got':''}">🎁 Completale tutte: <b>+${DAILY_BONUS} XP</b> bonus${s.day.bonus?' · ottenuto!':''}</p></div>`;
  let weekBox=`<div class="mis-box mis-week"><div class="mis-head"><div><span class="mis-kicker">MISSIONI DELLA SETTIMANA</span><strong>${wn} / ${L.weekly.length} completate</strong></div><span class="mis-timer" title="Si rinnovano il lunedì">⏳ ${T.week}</span></div><ul class="mis-list">${L.weekly.map(m=>row(m,s.week)).join('')}</ul><p class="mis-bonus${s.week.bonus?' got':''}">🎁 Completale tutte: <b>+${WEEKLY_BONUS} XP</b> bonus${s.week.bonus?' · ottenuto!':''}</p></div>`;
  if(opts.compact)weekBox=`<details class="mis-box mis-week"><summary class="mis-head"><div><span class="mis-kicker">MISSIONI DELLA SETTIMANA</span><strong>${wn} / ${L.weekly.length} completate · bonus +${WEEKLY_BONUS} XP</strong></div><span class="mis-timer">⏳ ${T.week}</span></summary><ul class="mis-list">${L.weekly.map(m=>row(m,s.week)).join('')}</ul></details>`;
  return `<div class="mis${opts.compact?' mis-compact':''}">${dayBox}${weekBox}</div>`;
}

// Riepilogo per la home: quante missioni restano oggi.
export function missionsSummary(state,info,cats){let s=missionsState(state),L=missionsList(info,cats);return {dayDone:L.daily.filter(m=>s.day.done[m.id]).length,dayTotal:L.daily.length,weekDone:L.weekly.filter(m=>s.week.done[m.id]).length,weekTotal:L.weekly.length,dailyMini:L.dailyMini}}
