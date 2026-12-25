// Star Party — anteprime dei minigiochi e scelta del minigioco all'Isola dei Dadi.
// Le immagini in ./previews/ sono catture delle mappe vere, una per minigioco.
export const PREVIEW_V=3;
export const ISLAND_PICK_AT=78;          // 65% di 120 caselle (Isola, Foresta e Castello)
export const ISLAND_PICK_COUNT=4;        // minigiochi tra cui sceglie l'ultimo
export const ISLAND_PICK_MS=20000;       // tempo per scegliere
export const ISLAND_PICK_CPU_MS=4200;    // la CPU "ci pensa" un po'
export const ISLAND_PICK_SHOW_MS=2600;   // carta scelta in evidenza prima dell'intro
export function miniPreviewSrc(id){return './previews/'+encodeURIComponent(id)+'.webp?v='+PREVIEW_V}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rng(seed){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)}

/* ---------- Regole (deterministiche, girano dentro le azioni della stanza) ---------- */
// Dopo startMini: se qualcuno ha raggiunto il 65% del percorso, l'ultimo in classifica sceglie tra 4 minigiochi.
export function islandPickSetup(r,seed,{ids,ranking,previous}){
 let v=r.island;if(!v||!r.mini)return;
 if(Math.max(...r.order.map(id=>v.positions[id]||0))<ISLAND_PICK_AT)return;
 let rank=ranking(r),picker=rank[rank.length-1];if(!picker)return;
 let all=ids.slice(),f=rng(seed^0x5bd1e995);
 for(let i=all.length-1;i>0;i--){let j=Math.floor(f()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
 // Evita di riproporre il minigioco appena giocato, se ce ne sono abbastanza.
 let n=ISLAND_PICK_COUNT,fresh=all.filter(id=>id!==previous);let options=(fresh.length>=n?fresh:all).slice(0,n);
 if(options.length<2)return;
 r.mini.islandPick={picker,options,chosen:null,cpu:!!r.players[picker]?.cpu};
 r.mini.candidates=options.slice();
}
// Torneo: se nello scontro c'è un solo umano, sceglie lui tra 4 minigiochi casuali (con più umani votano, sempre tra 4).
export function tourneyPickSetup(r,seed,{ids,picker,voters,previous,label}){
 let vote=Array.isArray(voters)&&voters.length>1;if(vote)picker=voters[0];
 if(!r.mini||!picker)return;
 let all=ids.slice(),f=rng(seed^0x2f6b1d37);
 for(let i=all.length-1;i>0;i--){let j=Math.floor(f()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
 let n=4,fresh=all.filter(id=>id!==previous);let options=(fresh.length>=n?fresh:all).slice(0,n);
 if(options.length<2)return;
 r.mini.islandPick={picker,options,chosen:null,cpu:!!r.players[picker]?.cpu,label:label||''};
 if(vote)Object.assign(r.mini.islandPick,{vote:true,voters:voters.slice(),votes:{}});
 r.mini.candidates=options.slice();
}
export function islandPickBegin(r,now){let m=r.mini;m.stage='islandPick';m.islandPick.at=now;m.islandPick.deadline=now+(m.islandPick.cpu?ISLAND_PICK_CPU_MS:ISLAND_PICK_MS)}
export function islandPickChoose(r,actor,game,now,{seed=0}={}){
 let m=r.mini,p=m?.islandPick;
 if(!(r.phase==='mini'&&m.stage==='islandPick'&&p&&!p.chosen))throw Error('Scelta già fatta.');
 if(p.vote){
  let voter=p.voters.includes(actor)&&!r.players[actor]?.cpu,late=now>=p.deadline&&(actor===r.host||!!r.tourney?.live?.ids?.includes(actor));
  if(voter&&now<p.deadline){if(!p.options.includes(game))throw Error('Minigioco non valido.');p.votes={...(p.votes||{}),[actor]:game};if(!p.voters.every(id=>p.votes[id]))return}
  else if(!late)throw Error('Votano i giocatori dello scontro.');
  // Più votato; a pari merito estrazione tra i più votati; nessun voto = uno a caso.
  let count={};for(let g of Object.values(p.votes||{}))if(p.options.includes(g))count[g]=(count[g]||0)+1;
  let best=Math.max(0,...Object.values(count)),top=best?p.options.filter(id=>count[id]===best):p.options.slice();
  p.tie=top.length>1&&best>0;game=top[(seed>>>0)%top.length];
  return pickApply(r,m,p,game,now,!best)
 }
 let picker=r.players[p.picker],byPicker=actor===p.picker&&!picker.cpu,byHost=(actor===r.host||r.mode==='tourney'&&actor!==p.picker&&!!r.tourney?.live?.ids?.includes(actor)&&now>=p.deadline+4000)&&(picker.cpu||now>=p.deadline);
 if(!(byPicker||byHost))throw Error('Sceglie chi è all’ultimo posto.');
 if(!p.options.includes(game)){if(!byHost||game!=null)throw Error('Minigioco non valido.');game=p.options[seed%p.options.length]}
 return pickApply(r,m,p,game,now,!byPicker)
}
function pickApply(r,m,p,game,now,auto){
 p.chosen=game;p.auto=auto;p.doneAt=now+ISLAND_PICK_SHOW_MS+(p.vote?900:0);
 let old=m.type;m.type=game;m.candidates=[game];
 let used=(r.miniUsed||[]).slice();let k=used.lastIndexOf(old);if(k>=0)used.splice(k,1);if(!used.includes(game))used.push(game);r.miniUsed=used;r.lastMiniType=game;
}
// Mossa della CPU: preferisce, in modo ripetibile, un minigioco diverso a ogni scelta.
export function islandCpuChoice(r){let p=r.mini.islandPick,f=rng((r.mini.seed>>>0)^(r.round*2654435761));return p.options[Math.floor(f()*p.options.length)]}

/* ---------- Anteprima in alto a destra ---------- */
let peekEl=null,lobbyPeek=null;
// Lobby: anteprima mentre scegli (partita libera) o attivi/disattivi i minigiochi.
function lobbyPeekActive(){let l=lobbyPeek;if(!l)return false;if(!document.querySelector('.free-games,.mini-pool-grid')){lobbyPeek=null;return false}if(!l.hover&&Date.now()>l.until){lobbyPeek=null;return false}return true}
function lobbyTarget(t){let b=t?.closest?.('.free-games [data-game]');if(b)return {id:b.dataset.game,kind:'free',el:b};let lab=t?.closest?.('.mini-pool-item');let input=lab?.querySelector('[data-mini-pool]');if(input)return {id:input.dataset.miniPool,kind:'pool',el:lab,input};return null}
export function bindLobbyPeek(infoOf){
 if(typeof document==='undefined'||bindLobbyPeek.done)return;bindLobbyPeek.done=true;
 let show=(t,hover)=>{let x=lobbyTarget(t);if(!x)return;let info=infoOf(x.id);if(!info)return;
  let label=x.kind==='pool'?(x.input.checked?'Attivo · anteprima':'Disattivato · anteprima'):(x.el.classList.contains('selected')?'Minigioco scelto':'Anteprima');
  lobbyPeek={id:x.id,info,label,hover,until:Date.now()+3800};paintPeek(info,x.id,label,false,true)};
 document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&!matchMedia('(hover: none)').matches)show(e.target,true)});
 document.addEventListener('pointerout',e=>{if(e.pointerType==='mouse'&&lobbyPeek&&lobbyTarget(e.target)&&!lobbyTarget(e.relatedTarget)){lobbyPeek.hover=false;lobbyPeek.until=Date.now()+1500}});
 document.addEventListener('focusin',e=>show(e.target,false));
 // Dopo il clic: aggiorna l'etichetta quando la selezione/la casella è cambiata.
 document.addEventListener('click',e=>{if(lobbyTarget(e.target))setTimeout(()=>{let x=lobbyTarget(e.target);if(x&&x.el.isConnected)show(e.target,false);else if(lobbyPeek){let id=lobbyPeek.id,b=document.querySelector('.free-games [data-game="'+id+'"]');if(b)show(b,false)}},60)},true);
}
export function miniPeek(info,id,label='',spinning=false){
 if(typeof document==='undefined')return;
 if(!(info&&id)&&lobbyPeekActive())return;
 if(info&&id)lobbyPeek=null;
 paintPeek(info,id,label,spinning,false);
}
function paintPeek(info,id,label,spinning,lobby){
 injectCss();
 document.body.classList.toggle('has-mini-peek',!!(info&&id)&&!lobby);
 if(!info||!id){if(peekEl){peekEl.classList.remove('show');peekEl.dataset.id=''}return}
 if(!peekEl||!peekEl.isConnected){peekEl=document.createElement('aside');peekEl.id='miniPeek';peekEl.className='mini-peek';peekEl.setAttribute('aria-live','polite');peekEl.innerHTML='<div class="mp-frame"><img alt=""><span class="mp-icon"></span></div><div class="mp-copy"><small></small><b></b></div>';document.body.appendChild(peekEl)}
 peekEl.classList.toggle('spinning',!!spinning);peekEl.classList.toggle('lobby',!!lobby);
 if(peekEl.dataset.id===id&&peekEl.dataset.label===label){peekEl.classList.add('show');return}
 peekEl.dataset.id=id;peekEl.dataset.label=label;
 let img=peekEl.querySelector('img');img.src=miniPreviewSrc(id);img.alt='Anteprima: '+info.name;
 peekEl.querySelector('.mp-icon').textContent=info.icon||'';
 peekEl.querySelector('small').textContent=label;peekEl.querySelector('b').textContent=info.name;
 peekEl.classList.add('show');
 if(!spinning&&!matchMedia('(prefers-reduced-motion: reduce)').matches)peekEl.querySelector('.mp-frame').animate?.([{transform:'scale(.92)'},{transform:'scale(1.04)'},{transform:'scale(1)'}],{duration:380,easing:'ease-out'});
}

/* ---------- Schermata della scelta (Isola dei Dadi) ---------- */
export function islandPickView(r,ctx){
 if(r.mini?.islandPick?.vote)return voteView(r,ctx);
 let m=r.mini,p=m.islandPick,info=ctx.info,q=r.players[p.picker],mine=ctx.uid===p.picker&&!q.cpu,tny=r.mode==='tourney';
 let key=[r.code,r.round,m.seed,p.chosen||'',mine].join(':'),root=document.getElementById('islandPick');
 injectCss();
 if(!root||root.dataset.key!==key){
  ctx.app.innerHTML=`<section class="island-pick ${p.chosen?'is-chosen':''}" id="islandPick" data-key="${esc(key)}"><div class="ip-glow"></div><div class="ip-rays"></div>
<div class="ip-head"><span class="ip-kicker">${tny?'🏆 TORNEO · '+esc(p.label||'SCONTRO').toUpperCase()+' · SCEGLI IL MINIGIOCO':'ISOLA DEI DADI · SFIDA '+r.round+' · RIMONTA!'}</span>
<div class="ip-who" style="--ink:${esc(ctx.color(p.picker))}">${ctx.avatar(q)}<div><h1>${p.chosen?(p.auto&&!q.cpu?'Tempo scaduto!':esc(q.name)+' ha scelto!'):mine?'Scegli tu il minigioco!':esc(q.name)+' sta scegliendo…'}</h1>
<p>${p.chosen?'Si gioca a <b>'+esc(info[p.chosen].name)+'</b>':tny?(mine?'Tocca a te: scegli a quale dei 4 minigiochi giocare.':'Nello scontro c’è un solo giocatore umano: sceglie lui tra 4 minigiochi.'):mine?'Sei all’ultimo posto: tocca il minigioco che vuoi giocare.':'Qualcuno è arrivato al 65% del percorso: chi è ultimo sceglie il prossimo minigioco.'}</p></div></div></div>
<div class="ip-cards ${p.options.length===4?'n4':''}">${p.options.map((id,i)=>{let g=info[id];return `<button class="ip-card ${p.chosen===id?'chosen':p.chosen?'dropped':''}" style="--i:${i}" data-action="islandPickMini" data-game="${esc(id)}" ${mine&&!p.chosen?'':'disabled'}><span class="ip-shot"><img src="${miniPreviewSrc(id)}" alt="" loading="eager"><i>${g.icon}</i></span><strong>${esc(g.name)}</strong><small>${esc(g.tag)}</small></button>`}).join('')}</div>
<div class="ip-timer"><i id="islandPickBar"></i></div><p class="ip-note" id="islandPickNote"></p></section>`;
 }
 islandPickTick(r,ctx.now());
}
function voteView(r,ctx){
 let m=r.mini,p=m.islandPick,info=ctx.info,votes=p.votes||{},voter=p.voters.includes(ctx.uid),myVote=votes[ctx.uid],n=Object.keys(votes).length;
 let key=['v',r.code,r.round,m.seed,p.chosen||'',ctx.uid,JSON.stringify(votes)].join(':'),root=document.getElementById('islandPick');
 injectCss();
 if(!root||root.dataset.key!==key){
  let faces=id=>p.voters.filter(v=>votes[v]===id).map(v=>`<span class="ip-voter" style="--ink:${esc(ctx.color(v))}" title="${esc(r.players[v]?.name)}">${ctx.avatar(r.players[v])}</span>`).join('');
  let title=p.chosen?(p.auto?'Tempo scaduto!':p.tie?'Pareggio: decide la sorte!':'Il più votato è…'):myVote?'Voto registrato!':voter?'Votate il minigioco!':'I giocatori stanno votando…';
  let sub=p.chosen?'Si gioca a <b>'+esc(info[p.chosen].name)+'</b>':voter?(myVote?'Puoi ancora cambiare idea finché votano gli altri.':'Tocca il minigioco che vuoi giocare: vince il più votato, a pari voti si estrae tra i più votati.'):(p.party?'Tutti i giocatori votano tra minigiochi non ancora usciti in questa partita.':'Nello scontro ci sono più giocatori: ognuno vota tra 4 minigiochi.');
  ctx.app.innerHTML=`<section class="island-pick ip-vote ${p.chosen?'is-chosen':''}" id="islandPick" data-key="${esc(key)}"><div class="ip-glow"></div><div class="ip-rays"></div>
<div class="ip-head"><span class="ip-kicker">${p.party?'⭐ STAR PARTY · ULTIMI 5 ROUND · VOTAZIONE':'🏆 TORNEO · '+esc(p.label||'SCONTRO').toUpperCase()+' · VOTAZIONE'}</span>
<div class="ip-who"><div class="ip-voters">${p.voters.map(v=>`<span class="ip-voter ${votes[v]?'done':''}" style="--ink:${esc(ctx.color(v))}" title="${esc(r.players[v]?.name)}">${ctx.avatar(r.players[v])}<b>${votes[v]?'✓':'…'}</b></span>`).join('')}</div><div><h1>${title}</h1><p>${sub}</p></div></div></div>
<div class="ip-cards">${p.options.map((id,i)=>{let g=info[id],c=p.voters.filter(v=>votes[v]===id).length;return `<button class="ip-card ${p.chosen===id?'chosen':p.chosen?'dropped':''} ${myVote===id?'mine':''}" style="--i:${i}" data-action="islandPickMini" data-game="${esc(id)}" ${voter&&!p.chosen?'':'disabled'}><span class="ip-shot"><img src="${miniPreviewSrc(id)}" alt="" loading="eager"><i>${g.icon}</i>${c?`<em class="ip-count">${c} ${c===1?'voto':'voti'}</em>`:''}</span><strong>${esc(g.name)}</strong><small>${esc(g.tag)}</small><span class="ip-faces">${faces(id)}</span></button>`}).join('')}</div>
<div class="ip-timer"><i id="islandPickBar"></i></div><p class="ip-note" id="islandPickNote" data-votes="${n}/${p.voters.length}"></p></section>`;
 }
 islandPickTick(r,ctx.now());
}
export function islandPickTick(r,now){
 let m=r?.mini,p=m?.islandPick,bar=document.getElementById('islandPickBar'),note=document.getElementById('islandPickNote');if(!p||!bar)return;
 if(p.chosen){bar.style.width='100%';bar.parentElement.classList.add('done');if(note)note.textContent='Preparazione del minigioco…';return}
 let total=Math.max(1,p.deadline-p.at),left=Math.max(0,p.deadline-now);bar.style.width=(left/total*100)+'%';
 if(note)note.textContent=p.vote?(left>0?(k=>k+(k===1?' voto':' voti'))(Object.keys(p.votes||{}).length)+' su '+p.voters.length+' · '+Math.ceil(left/1000)+' secondi per votare':'Conteggio dei voti…'):p.cpu?'La CPU ci sta pensando…':left>0?Math.ceil(left/1000)+' secondi per scegliere':'Scelta automatica…';
}

let cssDone=false;
function injectCss(){if(cssDone||typeof document==='undefined')return;cssDone=true;let s=document.createElement('style');s.id='miniPickCss';s.textContent=CSS;document.head.appendChild(s)}
const CSS=`
.mini-peek{position:fixed;z-index:60;top:72px;right:14px;width:clamp(150px,19vw,250px);border-radius:16px;padding:6px;background:linear-gradient(135deg,#ffcf5c,#ff5fa8 45%,#7b6dff 75%,#3fe0ff);box-shadow:0 12px 32px #05081cb0,0 0 0 1px #fff4;opacity:0;transform:translateY(-10px) scale(.96);pointer-events:none;transition:opacity .25s,transform .25s}
.mini-peek.show{opacity:1;transform:none}
.mini-peek .mp-frame{position:relative;aspect-ratio:16/9;border-radius:11px;overflow:hidden;background:#141a3a}
.mini-peek img{display:block;width:100%;height:100%;object-fit:cover}
.mini-peek .mp-icon{position:absolute;left:6px;bottom:5px;font-size:1.25rem;filter:drop-shadow(0 2px 3px #0009)}
.mini-peek.spinning img{filter:saturate(1.2) blur(.4px)}
.mini-peek .mp-copy{display:flex;flex-direction:column;padding:5px 6px 2px;color:#1b0f33;line-height:1.1}
.mini-peek small{font-size:.62rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.75}
.mini-peek b{font-size:.92rem;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (max-width:700px){body.has-mini-peek .mini-intro{padding-top:96px}.mini-peek{position:absolute;top:calc(env(safe-area-inset-top,0px) + 84px);right:8px;width:128px;padding:4px;border-radius:12px}.mini-peek .mp-frame{border-radius:9px}.mini-peek .mp-copy{padding:3px 4px 1px}.mini-peek b{font-size:.72rem}.mini-peek small{font-size:.5rem}.mini-peek .mp-icon{font-size:1rem}}
@media (max-height:500px) and (orientation:landscape){.mini-peek{top:58px;bottom:auto;width:160px}}
@media (max-width:700px){.mini-peek.lobby{position:fixed;top:calc(env(safe-area-inset-top,0px) + 76px)}}
.island-pick{position:relative;isolation:isolate;overflow:hidden;min-height:calc(100vh - 90px);min-height:calc(100dvh - 90px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(12px,2.4vh,26px);padding:clamp(14px,3vw,36px);border-radius:28px;color:#fff;text-align:center;
 background:linear-gradient(125deg,#ff4f9a,#9b5cff 30%,#2fc6ff 58%,#ffcf4d 85%,#ff4f9a);background-size:320% 320%;animation:ipGrad 9s ease-in-out infinite;box-shadow:inset 0 0 0 2px #ffffff55,0 24px 60px #05081cb0}
@keyframes ipGrad{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
.island-pick .ip-glow{position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse at 50% 0%,#ffffff55,transparent 55%),radial-gradient(ellipse at 50% 110%,#1a0b4dcc,transparent 60%),linear-gradient(#0c0a2e55,#0c0a2e99)}
.island-pick .ip-rays{position:absolute;left:50%;top:50%;width:180vmax;height:180vmax;z-index:-1;transform:translate(-50%,-50%);background:repeating-conic-gradient(#ffffff14 0 8deg,transparent 8deg 20deg);animation:ipSpin 40s linear infinite;pointer-events:none}
@keyframes ipSpin{to{transform:translate(-50%,-50%) rotate(360deg)}}
.ip-head{display:flex;flex-direction:column;align-items:center}
.ip-kicker{display:inline-block;padding:6px 14px;border-radius:99px;background:#0d0b2bb0;border:1px solid #ffffff66;font-size:.72rem;font-weight:900;letter-spacing:.14em}
.ip-who{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:12px}
.ip-who .avatar,.ip-who img{width:64px;height:64px;flex:0 0 auto;border-radius:50%;box-shadow:0 0 0 4px var(--ink),0 6px 18px #0008}
.ip-who h1{margin:0;font-size:clamp(1.6rem,4.2vw,3.2rem);line-height:1;text-shadow:0 4px 0 #2a0f5a,0 8px 22px #0008;font-weight:900}
.ip-who p{margin:6px 0 0;font-size:clamp(.9rem,1.6vw,1.1rem);text-shadow:0 2px 6px #000a}
.ip-vote .ip-cards{grid-template-columns:repeat(4,minmax(0,1fr))}
.ip-voters{display:flex;gap:6px}.ip-voter{position:relative;display:inline-block}.ip-voters .ip-voter .avatar,.ip-voters .ip-voter img{width:52px;height:52px;border-radius:50%;box-shadow:0 0 0 3px var(--ink),0 4px 12px #0008;opacity:.55}.ip-voters .ip-voter.done .avatar,.ip-voters .ip-voter.done img{opacity:1}.ip-voter b{position:absolute;right:-4px;bottom:-4px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:.8rem;background:#2a1f5c;border:2px solid #fff}.ip-voter.done b{background:#35c776}
.ip-count{position:absolute;right:8px;top:8px;font-style:normal;font-weight:900;font-size:.85rem;padding:4px 9px;border-radius:99px;background:#ffe15a;color:#3a2600;box-shadow:0 3px 0 #a47a14}
.ip-faces{display:flex;justify-content:center;gap:4px;min-height:30px}.ip-faces .ip-voter .avatar,.ip-faces .ip-voter img{width:28px;height:28px;border-radius:50%;box-shadow:0 0 0 2px var(--ink)}
.ip-card.mine{box-shadow:0 0 0 5px #5fe3ff,0 14px 30px #12063ccc}
@media(max-width:760px){.ip-vote .ip-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ip-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(10px,2vw,24px);width:min(1100px,100%)}
.ip-cards.n4{grid-template-columns:repeat(4,minmax(0,1fr));width:min(1240px,100%);gap:clamp(8px,1.6vw,20px)}
.ip-card{position:relative;display:flex;flex-direction:column;gap:6px;padding:10px 10px 14px;border-radius:22px;border:3px solid #fff;background:linear-gradient(160deg,#ffffffee,#f3e6ffe6);color:#26124d;text-align:center;cursor:pointer;box-shadow:0 14px 30px #12063caa;animation:ipIn .6s cubic-bezier(.2,1.4,.4,1) both;animation-delay:calc(var(--i)*.14s);transition:transform .2s,box-shadow .2s,opacity .3s,filter .3s}
.ip-card:not(:disabled):hover,.ip-card:not(:disabled):focus-visible{transform:translateY(-6px) rotate(-1deg) scale(1.03);box-shadow:0 20px 40px #12063ccc,0 0 0 5px #ffe15a}
.ip-card:disabled{cursor:default;opacity:1}
@keyframes ipIn{from{opacity:0;transform:translateY(40px) scale(.8) rotate(-4deg)}}
.ip-shot{position:relative;display:block;aspect-ratio:16/9;border-radius:14px;overflow:hidden;background:#1c1546}
.ip-shot img{width:100%;height:100%;object-fit:cover;display:block}
.ip-shot i{position:absolute;left:8px;top:6px;font-style:normal;font-size:1.6rem;filter:drop-shadow(0 2px 3px #000a)}
.ip-card strong{font-size:clamp(1rem,1.9vw,1.35rem);font-weight:900;line-height:1.1}
.ip-card small{font-size:.68rem;font-weight:800;letter-spacing:.06em;color:#6c4fb0}
.ip-card.chosen{transform:scale(1.07);box-shadow:0 0 0 6px #ffe15a,0 0 50px #ffe15acc;animation:ipWin .9s ease-out both}
.island-pick.is-chosen .ip-card:not(.chosen){animation:none}
.ip-card.dropped{opacity:.35;filter:grayscale(.8);transform:scale(.92)}
@keyframes ipWin{0%{transform:scale(1)}40%{transform:scale(1.14) rotate(1.5deg)}100%{transform:scale(1.07)}}
.ip-timer{width:min(560px,90%);height:10px;border-radius:99px;background:#0d0b2b99;overflow:hidden;border:1px solid #ffffff55}
.ip-timer i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ffe15a,#ff6fb0);transition:width .2s linear}
.ip-note{margin:0;font-weight:800;text-shadow:0 2px 6px #000a}
@media (max-width:700px){.island-pick{border-radius:18px;justify-content:flex-start}.ip-cards{grid-template-columns:1fr;gap:10px;width:min(420px,100%)}.ip-card{flex-direction:row;align-items:center;text-align:left;padding:8px;gap:10px}.ip-shot{flex:0 0 46%}.ip-card strong{font-size:1rem}.ip-card>small{display:none}.ip-who .avatar,.ip-who img{width:48px;height:48px}}
@media (max-height:500px) and (orientation:landscape){.island-pick{justify-content:flex-start;gap:8px;padding:10px 14px}.ip-who{margin-top:6px}.ip-who h1{font-size:1.5rem}.ip-who p{font-size:.8rem}.ip-who .avatar,.ip-who img{width:40px;height:40px}.ip-card{padding:6px 6px 8px;border-radius:16px}.ip-card strong{font-size:.9rem}.ip-card>small{display:none}.ip-shot{border-radius:10px}.ip-cards{width:min(600px,100%)}.ip-who p{display:none}}
@media (prefers-reduced-motion:reduce){.island-pick,.ip-rays,.ip-card{animation:none!important}}
@media (max-width:700px){.ip-cards.n4{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ip-cards.n4 .ip-card{flex-direction:column;align-items:stretch;text-align:center;padding:6px 6px 8px;gap:5px}.ip-cards.n4 .ip-shot{flex:none}.ip-cards.n4 .ip-card strong{font-size:.88rem}}
@media (max-height:500px) and (orientation:landscape){.ip-cards.n4{width:min(720px,100%)}}
`;
