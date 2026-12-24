// Menu principale di Star Party (schermata home), rifatto da zero.
// index.html chiama homeMenuHTML(ctx) per il contenuto e homeMenuBind(root,ctx)
// per i comportamenti solo-DOM (cambio modalità, scheda minigioco, consigli).
// Le azioni vere (crea stanza, unisciti, partita lampo…) passano dal gestore
// data-action di index.html, quindi qui non si tocca mai lo stato di gioco.
//
// NUOVA MODALITÀ: aggiungi una voce in HOME_MODES (e la sua immagine in
// MODE_ART di index.html). NUOVO MINIGIOCO: mettilo in testa a HOME_NEW_MINIS
// se vuoi che compaia tra gli "Ultimi arrivi".

import {dayKey,hash,dailyMini} from './missions.js?v=4';
import {homeFxStart} from './home-fx.js?v=1';

export const HOME_MODES=[
  {id:'party',icon:'🎲',tag:'Il classico',name:'Party',line:'Dadi, stelle e tabelloni',desc:'Lancia i dadi, esplora i tabelloni 3D, raccogli monete e stelle e sfida tutti nei minigiochi. Vince chi ha più stelle alla fine.',chips:['👥 2–8','🎲 5–20 round','⭐ Stelle bonus'],online:'createOnline',local:'createLocal',acc:'#ffcf5c',deep:'#6a3fd1'},
  {id:'stepup',icon:'🏆',tag:'Sfida competitiva',name:'Scalata delle Vittorie',line:'Un gradino per vittoria',desc:'Solo minigiochi, niente dadi. Ogni vittoria ti fa salire di un gradino: chi tocca per primo il trofeo trionfa.',chips:['👥 2–8','🏆 Vittorie a scelta','⚡ Ritmo veloce'],online:'stepOnline',local:'stepLocal',acc:'#ffab5c',deep:'#b4532a'},
  {id:'free',icon:'🎮',tag:'Gioca subito',name:'Partita libera',line:'Il minigioco lo scegli tu',desc:'Scegli il tuo minigioco preferito e gioca senza tabellone, dadi o round obbligatori. Perfetta per una sfida al volo.',chips:['👥 2–8','🎮 {minis} minigiochi','🔁 Rivincite infinite'],online:'freeOnline',local:'freeLocal',acc:'#5fe3ff',deep:'#1f6fa8'},
  {id:'plus',icon:'✚',tag:'Novità · regole nuove',name:'Partita libera Plus',line:'Minigiochi noti, regole nuove',desc:'I minigiochi che conosci in versione Plus: stesso scopo, colpi di scena tutti nuovi. Re Polly che mangia chi ha meno galline, il Gufo che sei tu, l’iceberg che crolla a pezzi, il kart più indietro che esce ogni 30 secondi, il Memory a turni su un tavolo solo, la Ruota dei vantaggi di Star Card, il razzo che piloti tu, il Re Miccione che lancia le bombe.',chips:['👥 2–8','✚ 8 minigiochi Plus','🔀 Regole a sorpresa'],online:'plusOnline',local:'plusLocal',acc:'#ff7ad9',deep:'#7a2bd1'},
  {id:'survival',icon:'❤️',tag:'Isola misteriosa',name:'Star Survival',line:'Tre cuori, una corona',desc:'Ogni minigioco perso ti costa un cuore. Resta in gara sull’isola magica e conquista la finale al meglio di tre.',chips:['👥 2–8','❤️ 3 vite','👑 Finale al meglio di 3'],online:'survivalOnline',local:'survivalLocal',acc:'#6df2a4',deep:'#1d8a5b'},
  {id:'points',icon:'🏁',tag:'Gran premio stellare',name:'Punti a non finire',line:'Corri verso i 6.000 metri',desc:'Ogni piazzamento vale punti e metri sulla tua corsia dello stadio 3D. Il primo a tagliare il traguardo vince.',chips:['👥 2–8','🏁 60 punti','🏟️ Stadio 3D'],online:'pointsOnline',local:'pointsLocal',acc:'#c3f35d',deep:'#3f8a2a'},
  {id:'energy',icon:'⚡',tag:'Battle royale',name:'Energia Critica',line:'Resta l’ultimo acceso',desc:'Tutti partono con 100 ⚡. Vincere un minigioco dà +20, arrivare ultimi toglie 30, e il reattore si scalda sfida dopo sfida. A 0 sei fuori: vince l’ultimo acceso.',chips:['👥 2–8','⚡ 100 → max 150','🔥 Perdite ×1,5 e ×2','🎲 Imprevisto ogni 4 sfide'],online:'energyOnline',local:'energyLocal',acc:'#7aa8ff',deep:'#3346c4'},
  {id:'tourney',icon:'🥇',tag:'Nuova modalità',name:'Torneo a eliminazione',line:'Gironi da 4, poi scontri diretti',desc:'Tabellone da 8, 16 o 32 sfidanti con le CPU a riempire i posti. Gironi da 4 al meglio di tre minigiochi, poi eliminazione diretta 1 contro 1 fino alla finale.',chips:['🏆 8 · 16 · 32','👥 Gironi da 4','⚔️ Finale 1 vs 1'],online:'tourneyOnline',local:'tourneyLocal',acc:'#ffd25e',deep:'#8a4b12'},
  {id:'island',icon:'🌋',tag:'Spedizione leggendaria',name:'L’Isola dei Dadi',line:'120 caselle · 2 mappe: Isola o Foresta',desc:'Conquista una gigantesca isola 3D tra statue, UFO e un vulcano, oppure scala l’Albero Madre nella nuova Foresta delle Liane tra scimmie, banane e liane.',chips:['👥 2–6','🏝️ 120 caselle','🌳 Nuova: Foresta'],online:'islandOnline',local:'islandLocal',acc:'#ff8ad8',deep:'#a2347e'}
];

// Riquadri della home (ispirati al menu di Wii Party): modalità raggruppate per tipo.
// NUOVA MODALITÀ: aggiungi il suo id nel gruppo giusto (se manca va in "Sfide a minigiochi").
const HOME_GROUP_LIST=[
  {id:'board',icon:'🎲',name:'Party sul tabellone',players:'2–8 giocatori',modes:['party','island']},
  {id:'quick',icon:'⚡',name:'Gioca subito',players:'2–8 giocatori',modes:['free','plus']},
  {id:'mini',icon:'🏆',name:'Sfide a minigiochi',players:'2–8 giocatori',modes:['stepup','survival','points','energy','tourney']}
];
export const HOME_GROUPS=HOME_GROUP_LIST.map(g=>g.id==='mini'?{...g,modes:[...g.modes,...HOME_MODES.map(m=>m.id).filter(id=>!HOME_GROUP_LIST.some(x=>x.modes.includes(id)))]}:g);

// I più recenti per primi.
export const HOME_NEW_MINIS=['dance','date','horses','wire','owl','chairs','press','hens','sled','manor','shadow','cards','bombs','bumper','brawl','pogo'];

const TIPS=[
  'Nella partita libera puoi filtrare i minigiochi per categoria.',
  'Dalle Impostazioni scegli se usare il pad o le frecce sul telefono.',
  'Nella lobby puoi attivare e disattivare i singoli minigiochi.',
  'Ogni partita aggiorna le tue statistiche e sblocca achievement.',
  'All’Isola dei Dadi, chi è ultimo può scegliere il prossimo minigioco.',
  'Su PC usa le frecce ← → per cambiare modalità qui nel menu.',
  'Se cadi dalla connessione, “Riprendi la partita” ti riporta in stanza.',
  'Il Minigioco del giorno cambia ogni mattina: torna domani!',
  'Completa le missioni del giorno e della settimana per salire di livello più in fretta.',
  'Partita lampo: un tocco e sei in lobby con 3 CPU già pronte.',
  'Nella lobby puoi scegliere il personaggio delle CPU o lasciarlo a caso.'
];

const LEVEL_TITLES=[[1,'Polvere di stelle'],[3,'Stellina'],[6,'Cometa'],[10,'Supernova'],[15,'Costellazione'],[22,'Galassia'],[30,'Leggenda cosmica']];

export function homeLevel(t,unlocked){
  let xp=Math.max(0,Math.round((t.mini||0)*10+(t.wins||0)*30+(t.podiums||0)*10+(unlocked||0)*25+(t.missionXp||0))),lv=1,need=100,left=xp;
  while(left>=need&&lv<99){left-=need;lv++;need=100+(lv-1)*40}
  let title=LEVEL_TITLES.filter(x=>lv>=x[0]).pop()[1];
  return {xp,lv,into:left,need,title};
}

export {dailyMini};

function greeting(){let hr=new Date().getHours();return hr<5?'Notte di stelle':hr<12?'Buongiorno':hr<18?'Buon pomeriggio':'Buonasera'}
function letters(word,cls,start){return `<span class="${cls}">${[...word].map((c,i)=>`<span class="sph-l" style="--i:${start+i}">${c}</span>`).join('')}</span>`}
// Personaggi sul palco: il preferito al centro, gli altri cambiano ogni giorno.
function paradeIds(roster,fav,n){let ids=roster.map((_,i)=>i),seed=hash('parade-'+dayKey());for(let i=ids.length-1;i>0;i--){seed=Math.imul(seed^seed>>>15,2246822507)>>>0;let j=seed%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]]}if(fav!=null){ids=ids.filter(x=>x!==fav);ids.unshift(fav)}return ids.slice(0,n)}

function rememberedMode(){try{let m=localStorage.getItem('sp-home-mode');if(HOME_MODES.some(x=>x.id===m))return m}catch{}return 'party'}

const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ctx: {name, info, roster, avatar(p,cls), career:{totals,unlocked,achTotal}, art(mode),
//       preview(id), category(id), online(bool), boards, resume, roster:html, version}
export function homeMenuHTML(ctx){
  let info=ctx.info,ids=Object.keys(info),nMini=ids.length,cur=rememberedMode(),t=ctx.career.totals;
  let L=homeLevel(t,ctx.career.unlocked),pct=Math.round(L.into/L.need*100);
  let fav=Object.entries(t.chars||{}).filter(([id,v])=>v&&v.played&&ctx.roster[+id]).sort((a,b)=>b[1].played-a[1].played||b[1].wins-a[1].wins)[0];
  let ava=fav?ctx.avatar({char:+fav[0],outfit:ctx.outfit},'sph-ava-img'):'<span class="sph-ava-empty">✦</span>';
  let daily=dailyMini(ids),di=info[daily]||{};
  let off=!ctx.online?'disabled title="Firebase non configurato"':'';
  let tabs=HOME_MODES.map((m,i)=>`<button type="button" class="sph-tab" role="tab" data-home-mode="${m.id}" aria-selected="${m.id===cur}" style="--acc:${m.acc};--deep:${m.deep}"><span class="sph-tab-ico" aria-hidden="true">${m.icon}</span><span class="sph-tab-txt"><strong>${h(m.name)}</strong><small>${h(m.line)}</small></span><kbd aria-hidden="true">${i+1}</kbd></button>`).join('');
  let panels=HOME_MODES.map(m=>`<article class="sph-panel" role="tabpanel" data-home-panel="${m.id}" ${m.id===cur?'':'hidden'} style="--acc:${m.acc};--deep:${m.deep}"><i class="sph-ring" aria-hidden="true"></i><i class="sph-glare" aria-hidden="true"></i><div class="sph-art">${ctx.art(m.id)}<span class="sph-art-glow" aria-hidden="true"></span><span class="sph-art-tag">${h(m.tag)}</span><span class="sph-art-emblem" aria-hidden="true">${m.icon}</span></div><div class="sph-info"><h3>${h(m.name)}</h3><p>${h(m.desc)}</p><ul class="sph-chips">${m.chips.map(c=>`<li>${h(c.replace('{minis}',nMini))}</li>`).join('')}</ul><div class="sph-go-row"><button class="sph-go sph-go-local" data-action="${m.local}"><span class="sph-go-ico" aria-hidden="true">🤖</span><span><strong>Gioca in locale</strong><small>con le CPU, su questo dispositivo</small></span></button><button class="sph-go sph-go-online" data-action="${m.online}" ${off}><span class="sph-go-ico" aria-hidden="true">🌐</span><span><strong>Crea stanza online</strong><small>invita gli amici col codice</small></span></button></div></div></article>`).join('');
  let news=HOME_NEW_MINIS.filter(id=>info[id]).map((id,i)=>`<button type="button" class="sph-new-card" data-home-mini="${id}"><span class="sph-new-img"><img src="${ctx.preview(id)}" alt="" loading="lazy" decoding="async" draggable="false">${i<3?'<b class="sph-badge">NUOVO</b>':''}</span><span class="sph-new-txt"><strong>${info[id].icon} ${h(info[id].name)}</strong><small>${h(ctx.category(id).name)}</small></span></button>`).join('');
  let favId=fav?+fav[0]:null,castIds=paradeIds(ctx.roster,favId,ctx.roster.length);
  // Nastro del cast: tutti i personaggi da destra a sinistra, ripetuti due volte per un giro senza stacchi.
  let castRun=copy=>castIds.map((id,i)=>`<button type="button" class="sph-pc${id===favId?' sph-pc-fav':''}" data-home-char="${id}" style="--i:${i};--c:${ctx.roster[id].color}" title="${h(ctx.roster[id].name)}" ${copy?'aria-hidden="true" tabindex="-1"':''}><span class="sph-pc-name">${h(ctx.roster[id].name)}</span>${ctx.avatar({char:id},'sph-pc-ava')}<i class="sph-pc-shadow"></i></button>`).join(''),parade=`<div class="sph-cast-track" style="--n:${castIds.length}">${castRun(false)}${castRun(true)}</div>`;
  let misLeft=ctx.missionSum?Math.max(0,ctx.missionSum.dayTotal-ctx.missionSum.dayDone):0;
  let modeTile=id=>{let m=HOME_MODES.find(x=>x.id===id);if(!m)return '';return `<article class="sph-tile" style="--acc:${m.acc};--deep:${m.deep}"><button type="button" class="sph-tile-top" data-home-info="${m.id}" aria-label="Scopri ${h(m.name)}"><strong>${h(m.name)}</strong><span class="sph-tile-art">${ctx.art(m.id)}<i class="sph-tile-emb" aria-hidden="true">${m.icon}</i></span><small>${h(m.line)}</small></button><span class="sph-tile-go"><button class="sph-tg sph-tg-local" data-action="${m.local}" title="Gioca in locale con le CPU">🤖 Locale</button><button class="sph-tg sph-tg-online" data-action="${m.online}" ${off} title="Crea una stanza online">🌐 Online</button></span></article>`};
  let groups=HOME_GROUPS.map(g=>`<section class="sph-group g-${g.id}"><header class="sph-group-head"><h2><span aria-hidden="true">${g.icon}</span>${h(g.name)}</h2><span class="sph-group-pl">${h(g.players)}<i aria-hidden="true">${'●'.repeat(4)}</i></span></header><div class="sph-tiles">${g.modes.map(modeTile).join('')}${g.id==='quick'?`<article class="sph-tile sph-tile-flash" style="--acc:#ffd76e;--deep:#7a3fd1"><button type="button" class="sph-tile-top" data-action="quickStart" data-game="random"><strong>Partita lampo</strong><span class="sph-tile-art sph-flash-art"><i aria-hidden="true">⚡</i><em>?</em></span><small>Minigioco a sorpresa + 3 CPU</small></button><span class="sph-tile-go"><button class="sph-tg sph-tg-local sph-tg-wide" data-action="quickStart" data-game="random">⚡ Via!</button></span></article><article class="sph-tile sph-tile-daily" style="--acc:#5fe3ff;--deep:#1f6fa8"><button type="button" class="sph-tile-top" data-home-mini="${daily}"><strong>Del giorno</strong><span class="sph-tile-art"><img src="${ctx.preview(daily)}" alt="" loading="lazy" decoding="async" draggable="false"><b class="sph-badge">+160 XP</b></span><small>${di.icon||'🎮'} ${h(di.name||'')}</small></button><span class="sph-tile-go"><button class="sph-tg sph-tg-local sph-tg-wide" data-action="quickStart" data-game="${daily}">🤖 Gioca</button></span></article>`:''}</div></section>`).join('');
  let curM=HOME_MODES.find(m=>m.id===cur)||HOME_MODES[0];
  return `<div class="sph" data-home-root style="--mode-acc:${curM.acc};--mode-deep:${curM.deep}">
<div class="sph-sky" aria-hidden="true"><i class="sph-neb n1"></i><i class="sph-neb n2"></i><i class="sph-neb n3"></i><i class="sph-aurora"></i><canvas class="sph-fx" data-home-fx></canvas><i class="sph-planet"></i><i class="sph-moon"></i></div>
<section class="sph-top sph-hero" id="sphProfile">
  <div class="sph-spots" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="sph-logo">
    <span class="sph-kicker sph-badge-line"><b>✦ BOARD RUSH</b><span>${nMini} minigiochi</span><span>${HOME_MODES.length} modalità</span><span>${ctx.roster.length} personaggi</span></span>
    <h1 class="sph-title" aria-label="Star Party">${letters('STAR','sph-t1',0)}${letters('PARTY','sph-t2',4)}<span class="sph-t-star" aria-hidden="true">★</span></h1>
    <p class="sph-hello"><span data-home-greet>${greeting()}</span>, <b data-home-name>${h(ctx.name||'stella')}</b>! Pronto a fare festa?</p>
    <p class="sph-tip"><span aria-hidden="true">💡</span> <span data-home-tip>${h(TIPS[hash(dayKey())%TIPS.length])}</span></p>
  </div>
  <div class="sph-profile">
    <button type="button" class="sph-ava" data-action="careerStats" title="Il tuo profilo">${ava}<span class="sph-lv">${L.lv}</span></button>
    <div class="sph-prof-main">
      <label class="sph-name"><span>Il tuo nickname</span><input id="nickname" maxlength="20" autocomplete="nickname" placeholder="Come ti chiami?" value="${h(ctx.name)}"></label>
      <div class="sph-level"><div class="sph-level-row"><strong>Livello ${L.lv}</strong><span>${h(L.title)}</span><small>${L.into}/${L.need} XP</small></div><div class="sph-xp" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Esperienza verso il prossimo livello"><i style="width:${pct}%"></i></div></div>
    </div>
    <div class="sph-prof-stats"><button type="button" data-action="careerStats"><b>${t.wins||0}</b><small>vittorie</small></button><button type="button" data-action="careerStats"><b>${t.mini||0}</b><small>minigiochi</small></button><button type="button" data-action="careerAchievements"><b>${ctx.career.unlocked}<i>/${ctx.career.achTotal}</i></b><small>trofei</small></button></div>
    <button type="button" class="sph-cloud${ctx.cloud?' on':''}" data-action="socialAccount">${ctx.cloud?'☁️ Progressi salvati con Google':'☁️ Accedi con Google per non perdere i progressi'}</button>
  </div>
  <div class="sph-parade" aria-label="Il cast sul palco">${parade}<i class="sph-floor" aria-hidden="true"></i></div>
</section>
${ctx.resume?`<div class="sph-resume">${ctx.resume}</div>`:''}
<section class="sph-code" id="sphCode" aria-label="Entra con un codice"><span class="sph-code-ico" aria-hidden="true">🔑</span><label for="code"><strong>Hai un codice stanza?</strong><small>Entra nella festa di un amico</small></label><div class="join sph-join"><input id="code" maxlength="6" placeholder="ABC123" aria-label="Codice stanza" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="sph-join-btn" data-action="join">Unisciti ➜</button></div></section>
<section class="sph-groups" id="sphPlay" aria-label="Scegli come giocare">${groups}</section>
<nav class="sph-pills" aria-label="Il tuo universo">
  <button type="button" class="sph-pill p-shop" data-action="shopOpen"><span aria-hidden="true">🛍️</span>Negozio<b>🪙 ${(ctx.coins||0).toLocaleString('it-IT')}</b></button>
  <button type="button" class="sph-pill p-mis" data-action="careerMissions"><span aria-hidden="true">🎯</span>Missioni${misLeft?`<b>${misLeft}</b>`:''}</button>
  <button type="button" class="sph-pill p-stat" data-action="careerStats"><span aria-hidden="true">📊</span>Statistiche</button>
  <button type="button" class="sph-pill p-ach" data-action="careerAchievements"><span aria-hidden="true">🏅</span>Trofei</button>
  <button type="button" class="sph-pill p-rank" data-action="socialBoard"><span aria-hidden="true">🏆</span>Classifica</button>
  <button type="button" class="sph-pill p-friends" data-action="socialFriends"><span aria-hidden="true">👥</span>Amici</button>
  <button type="button" class="sph-pill p-cast" data-home-cast><span aria-hidden="true">🎭</span>Il cast</button>
  <button type="button" class="sph-pill p-set" data-action="settings"><span aria-hidden="true">⚙️</span>Impostazioni</button>
</nav>
<details class="party-roster-drawer sph-cast" id="sphCast"><summary><span class="party-extra-icon">🎭</span><span><strong>Il cast di Star Party</strong><small>${ctx.roster.length} personaggi · Apri il roster</small></span><b class="party-drawer-arrow">⌄</b></summary><div class="party-roster-content">${ctx.rosterHTML}</div></details>
${!ctx.online?'<p class="muted small sph-offline">La modalità locale è attiva. Per le stanze online configura Firebase.</p>':''}
<nav class="sph-dock" aria-label="Vai a"><button type="button" data-home-jump="sphPlay"><span aria-hidden="true">🎮</span>Gioca</button><button type="button" data-home-jump="sphCode"><span aria-hidden="true">🔑</span>Codice</button><button type="button" data-action="careerMissions"><span aria-hidden="true">🎯</span>Missioni${misLeft?`<b>${misLeft}</b>`:''}</button><button type="button" data-action="careerStats"><span aria-hidden="true">👤</span>Profilo</button></nav>
<footer class="sph-foot"><span>STAR PARTY / ${h(ctx.version)}</span><span>Fan project non ufficiale</span></footer>
<div class="sph-sheet" data-home-sheet hidden><div class="sph-sheet-back" data-home-close></div><div class="sph-sheet-card" role="dialog" aria-modal="true" aria-labelledby="sphSheetTitle"><button type="button" class="sph-sheet-x" data-home-close aria-label="Chiudi">✕</button><div class="sph-sheet-img"><img alt="" draggable="false"></div><div class="sph-sheet-body"><span class="sph-kicker" data-sheet-cat></span><h3 id="sphSheetTitle" data-sheet-title></h3><p data-sheet-desc></p><div class="sph-go-row"><button class="sph-go sph-go-local" data-action="quickStart" data-sheet-play><span class="sph-go-ico" aria-hidden="true">🤖</span><span><strong>Gioca con le CPU</strong><small>3 CPU già pronte in lobby</small></span></button><button class="sph-go sph-go-online" data-action="quickStart" data-online="1" data-sheet-play ${off}><span class="sph-go-ico" aria-hidden="true">🌐</span><span><strong>Online con amici</strong><small>stanza col minigioco già scelto</small></span></button></div></div></div></div>
</div>`;
}

let tipTimer=0,keyHandler=null,fxStop=null;
export function homeMenuUnbind(){clearInterval(tipTimer);tipTimer=0;if(fxStop){fxStop();fxStop=null}if(keyHandler){removeEventListener('keydown',keyHandler);keyHandler=null}}

export function homeMenuBind(app,ctx){
  homeMenuUnbind();
  let root=app.querySelector('[data-home-root]');if(!root)return;
  let tabs=[...root.querySelectorAll('[data-home-mode]')],sheet=root.querySelector('[data-home-sheet]');
  let sfx=n=>{try{ctx.sfx?.(n)}catch{}};
  function pick(id,focus){
    let mm=HOME_MODES.find(x=>x.id===id),prev=tabs.findIndex(b=>b.getAttribute('aria-selected')==='true'),next=tabs.findIndex(b=>b.dataset.homeMode===id);
    if(mm){root.style.setProperty('--mode-acc',mm.acc);root.style.setProperty('--mode-deep',mm.deep)}
    root.dataset.dir=next<prev?'back':'fwd';if(prev!==next)sfx('select');
    for(let b of tabs){let on=b.dataset.homeMode===id;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;if(on&&focus)b.focus({preventScroll:true});if(on)b.scrollIntoView?.({block:'nearest',inline:'center',behavior:'smooth'})}
    for(let p of root.querySelectorAll('[data-home-panel]')){let on=p.dataset.homePanel===id;p.hidden=!on;if(on){p.classList.remove('sph-in');void p.offsetWidth;p.classList.add('sph-in')}}
    try{localStorage.setItem('sp-home-mode',id)}catch{}
  }
  for(let b of tabs)b.tabIndex=b.getAttribute('aria-selected')==='true'?0:-1;
  function step(d){if(!tabs.length)return;let i=tabs.findIndex(b=>b.getAttribute('aria-selected')==='true');pick(tabs[(i+d+tabs.length)%tabs.length].dataset.homeMode,document.activeElement?.closest?.('[data-home-mode]'))}
  function openSheet(id,kind='mini'){
    if(!sheet)return;let title,cat,desc,artHTML,plays=[...sheet.querySelectorAll('[data-sheet-play]')];
    if(kind==='mode'){
      let m=HOME_MODES.find(x=>x.id===id);if(!m)return;
      title=m.icon+' '+m.name;cat=m.tag.toUpperCase()+' · '+m.chips.join(' · ').replace('{minis}',Object.keys(ctx.info).length);desc=m.desc;artHTML=ctx.art(m.id);
      plays[0].dataset.action=m.local;delete plays[0].dataset.game;plays[1].dataset.action=m.online;delete plays[1].dataset.game;
      plays[0].querySelector('strong').textContent='Gioca in locale';plays[0].querySelector('small').textContent='con le CPU, su questo dispositivo';
      plays[1].querySelector('strong').textContent='Crea stanza online';plays[1].querySelector('small').textContent='invita gli amici col codice';
      root.style.setProperty('--mode-acc',m.acc);root.style.setProperty('--mode-deep',m.deep);try{localStorage.setItem('sp-home-mode',m.id)}catch{}
    }else{
      let m=ctx.info[id];if(!m)return;
      title=m.icon+' '+m.name;let c=ctx.category(id);cat=c.icon+' '+c.name.toUpperCase();
      let d=String(m.desc||'');desc=d.length>320?d.slice(0,d.lastIndexOf(' ',310))+'…':d;artHTML=`<img src="${ctx.preview(id)}" alt="" draggable="false">`;
      for(let b of plays){b.dataset.action='quickStart';b.dataset.game=id}
      plays[0].querySelector('strong').textContent='Gioca con le CPU';plays[0].querySelector('small').textContent='3 CPU già pronte in lobby';
      plays[1].querySelector('strong').textContent='Online con amici';plays[1].querySelector('small').textContent='stanza col minigioco già scelto';
    }
    sheet.querySelector('.sph-sheet-img').innerHTML=artHTML;
    sheet.querySelector('[data-sheet-title]').textContent=title;sheet.querySelector('[data-sheet-cat]').textContent=cat;sheet.querySelector('[data-sheet-desc]').textContent=desc;
    sfx('select');sheet.hidden=false;document.body.classList.add('sph-lock');sheet.querySelector('.sph-sheet-x').focus({preventScroll:true});
  }
  function closeSheet(){if(sheet&&!sheet.hidden){sheet.hidden=true;document.body.classList.remove('sph-lock')}}
  root.addEventListener('click',ev=>{
    let m=ev.target.closest('[data-home-mode]');if(m){pick(m.dataset.homeMode);return}
    let g=ev.target.closest('[data-home-mini]');if(g){openSheet(g.dataset.homeMini);return}
    let mi=ev.target.closest('[data-home-info]');if(mi){openSheet(mi.dataset.homeInfo,'mode');return}
    if(ev.target.closest('[data-home-close]')){closeSheet();return}
    if(ev.target.closest('[data-sheet-play]'))closeSheet();
    let pc=ev.target.closest('[data-home-char]');if(pc){pc.classList.remove('sph-pc-jump');void pc.offsetWidth;pc.classList.add('sph-pc-jump');sfx('bonus');return}
    if(ev.target.closest('[data-home-cast]')){let d=root.querySelector('#sphCast');if(d){d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'})}}
  });
  root.querySelector('[role=tablist]')?.addEventListener('keydown',ev=>{
    if(ev.key==='ArrowRight'||ev.key==='ArrowDown'){ev.preventDefault();step(1)}
    else if(ev.key==='ArrowLeft'||ev.key==='ArrowUp'){ev.preventDefault();step(-1)}
  });
  keyHandler=ev=>{
    if(!root.isConnected){homeMenuUnbind();return}
    if(ev.key==='Escape'){closeSheet();return}
    let el=document.activeElement;if(ev.ctrlKey||ev.metaKey||ev.altKey||el&&(el.matches('input,select,textarea')||el.closest('[role=tablist]'))||sheet&&!sheet.hidden)return;
  };
  addEventListener('keydown',keyHandler);
  root.addEventListener('pointerover',ev=>{let t=ev.target.closest('.sph-tile');if(!t)return;let a=t.style.getPropertyValue('--acc'),d=t.style.getPropertyValue('--deep');if(a){root.style.setProperty('--mode-acc',a);root.style.setProperty('--mode-deep',d)}});
  fxStop=homeFxStart(root);
  for(let im of root.querySelectorAll('.sph-parade img'))im.loading='eager';
  let nm=root.querySelector('#nickname'),nmOut=root.querySelector('[data-home-name]');
  nm?.addEventListener('input',()=>{if(nmOut)nmOut.textContent=nm.value.trim()||'stella'});
  // Su schermi larghi le missioni settimanali stanno aperte accanto a quelle del giorno.
  if(matchMedia('(min-width: 760px)').matches)root.querySelector('.sph-missions details.mis-week')?.setAttribute('open','');
  let tip=root.querySelector('[data-home-tip]'),ti=hash(dayKey())%TIPS.length;
  if(tip&&!matchMedia('(prefers-reduced-motion: reduce)').matches)tipTimer=setInterval(()=>{
    if(!tip.isConnected){homeMenuUnbind();return}
    ti=(ti+1)%TIPS.length;tip.classList.add('out');setTimeout(()=>{tip.textContent=TIPS[ti];tip.classList.remove('out')},350);
  },7000);
  // Su telefono la scheda selezionata deve essere visibile nella fila.
  requestAnimationFrame(()=>{let s=root.querySelector('[data-home-mode][aria-selected=true]');let row=s?.parentElement;if(s&&row&&row.scrollWidth>row.clientWidth)row.scrollLeft=s.offsetLeft-(row.clientWidth-s.offsetWidth)/2});
}
