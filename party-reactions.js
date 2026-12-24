// Reazioni del tabellone Party, rifatte da zero (24/12).
// - Ruota delle reazioni: bottone tondo in alto a sinistra con 3 cariche; il
//   ventaglio si apre e si chiude da solo dopo l'invio. Su PC i tasti 1…0
//   mandano subito la reazione corrispondente.
// - Sopra la pedina di chi reagisce: adesivo grande con nome, particelle
//   diverse per ogni reazione e la pedina che fa un'animazione a tema.
// - Diario delle reazioni sotto al bottone: si vede sempre chi ha reagito,
//   anche se la sua pedina è fuori inquadratura. Reazioni uguali di seguito
//   si sommano ("GG! ×3").
// - Le CPU reagiscono da sole a stelle e monete vinte/perse. È solo grafica:
//   ogni client lo ricava dallo stato della stanza con un seme fisso, quindi
//   tutti vedono le stesse reazioni senza scrivere niente online.
// index.html usa: PRX, prxInfo, prxCanSend, prxRecord, prxPanelHTML,
// prxUpdate(ctx), prxToggle, prxClose, prxKey.

export const PRX=[
 {id:'gg',name:'GG!',sfx:'cheer',fx:'confetti',anim:'jump'},
 {id:'haha',name:'AHAHA!',sfx:'laugh',fx:'ha',anim:'wobble'},
 {id:'nooo',name:'NOOO!',sfx:'wah',fx:'steam',anim:'shake'},
 {id:'rich',name:'RICCO!',sfx:'gold',fx:'coins',anim:'jump'},
 {id:'mine',name:'MIA!',sfx:'crown',fx:'crown',anim:'proud'},
 {id:'banana',name:'OPS!',sfx:'oops',fx:'banana',anim:'wobble'},
 {id:'roll',name:'CHE DADO!',sfx:'roll',fx:'dice',anim:'spin'},
 {id:'help',name:'AIUTOO!',sfx:'gasp',fx:'sweat',anim:'shake'},
 {id:'sleep',name:'Zzz…',sfx:'poof',fx:'zzz',anim:'sway'},
 {id:'heart',name:'LOVE!',sfx:'kiss',fx:'hearts',anim:'pulse'}
];
export const PRX_MAX=3,PRX_WINDOW=12000,PRX_GAP=1200,PRX_SHOW=3200;
const KEYS=['1','2','3','4','5','6','7','8','9','0'];

export function prxInfo(id){return PRX.find(e=>e.id===id)}
function recent(v,now){return (Array.isArray(v?.h)?v.h:[]).filter(t=>typeof t==='number'&&t>now-PRX_WINDOW&&t<=now+2000)}
/** Cariche rimaste e quando torna la prossima. */
export function prxCharges(v,now){let h=recent(v,now),left=PRX_MAX-h.length,gap=Math.max(0,(v?.at||0)+PRX_GAP-now),next=h.length?Math.min(...h)+PRX_WINDOW-now:0;return {left,gap,next:Math.max(0,next)}}
export function prxCanSend(v,now){let c=prxCharges(v,now);return c.left>0&&c.gap<=0}
export function prxRecord(v,id,now){return {id,at:now,h:[...recent(v,now),now].slice(-PRX_MAX)}}

function art(id,cls=''){let src=window.STAR_PARTY_REACTION_ART?.[id],e=prxInfo(id);return src?`<img class="prx-art ${cls}" src="${src}" alt="${e?.name||''}" draggable="false" decoding="async">`:`<b class="prx-art prx-fallback ${cls}">${e?.name||''}</b>`}

export function prxPanelHTML(){
 let items=PRX.map((e,i)=>{
  // ventaglio a quarto di cerchio dall'angolo: 4 sull'anello interno, 6 su quello esterno
  let inner=i<4,k=inner?i:i-4,cnt=inner?4:6,a=(inner?5:2)+k*((inner?80:86)/(cnt-1)),rad=inner?1:1.585;
  return `<button type="button" class="prx-item" data-action="partyEmote" data-emote="${e.id}" aria-label="${e.name}" style="--a:${a}deg;--rr:${rad};--i:${i}">${art(e.id)}<kbd>${KEYS[i]}</kbd></button>`}).join('');
 return `<div id="partyEmoteBox" class="party-emote-box prx-box"><button type="button" class="prx-toggle" id="partyEmoteToggle" data-action="partyEmoteToggle" aria-expanded="false" aria-label="Reazioni"><span class="prx-face">😄</span><span class="prx-pips" id="prxPips"><i></i><i></i><i></i></span><span class="prx-ring" id="prxRing"></span></button><div class="prx-fan" id="partyEmoteMenu" aria-hidden="true"><div class="prx-fan-bg"></div>${items}<span class="prx-hint">Tasti 1…0</span></div><div class="prx-feed" id="prxFeed" aria-live="polite"></div></div>`;
}

let open=false,pending=false;
export function prxToggle(force){let box=document.getElementById('partyEmoteBox');if(!box)return;open=force??!open;box.classList.toggle('open',open);document.getElementById('partyEmoteToggle')?.setAttribute('aria-expanded',String(open));document.getElementById('partyEmoteMenu')?.setAttribute('aria-hidden',String(!open))}
export function prxClose(){if(open)prxToggle(false)}
/** Tasti 1…0 su PC: ritorna l'id della reazione o null. */
export function prxKey(ev){if(ev.ctrlKey||ev.metaKey||ev.altKey||ev.repeat)return null;let t=ev.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return null;if(!document.getElementById('partyEmoteBox'))return null;let i=KEYS.indexOf(ev.key);return i<0?null:PRX[i].id}
export async function prxSend(ctx,id){if(pending||!ctx.room||!prxInfo(id))return false;let p=ctx.room.players?.[ctx.myId];if(!p||p.cpu||!prxCanSend(p.emote,ctx.now)){bump();return false}pending=true;prxClose();try{await ctx.send({type:'partyEmote',emote:id})}finally{pending=false}return true}
function bump(){let b=document.getElementById('partyEmoteToggle');if(!b)return;b.classList.remove('prx-deny');void b.offsetWidth;b.classList.add('prx-deny')}

// ---- reazioni automatiche delle CPU (solo grafica, uguali per tutti) ----
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
let prev=null,prevCode='',cpuShown={},cpuLast={};
function cpuReact(r,now){
 let snap={};for(let id of r.order||[]){let p=r.players[id];if(p)snap[id]={s:p.stars||0,c:p.coins||0}}
 if(prevCode!==r.code||!prev){prev=snap;prevCode=r.code;cpuShown={};cpuLast={};return}
 let cpus=(r.order||[]).filter(id=>r.players[id]?.cpu),key=r.code+':'+r.round+':'+r.turn;
 let say=(id,emote,salt,delay)=>{if(!r.players[id]?.cpu)return;if(now<(cpuLast[id]||0)+7000)return;let d=delay+hash(key+id+salt)%700;cpuLast[id]=now+d;cpuShown[id]={id:emote,at:now+d}};
 for(let id of Object.keys(snap)){let a=prev[id],b=snap[id];if(!a)continue;let ds=b.s-a.s,dc=b.c-a.c,h=hash(key+id+ds+':'+dc+':'+b.s+':'+b.c),others=cpus.filter(x=>x!==id),o=others.length?others[h%others.length]:null;
  if(ds>0){say(id,h%3?'mine':'gg','me',350);if(o&&h%5<3)say(o,h%2?'nooo':'gg','o',1300)}
  else if(ds<0){say(id,h%2?'help':'nooo','me',350);if(o&&h%5<3)say(o,'haha','o',1300)}
  else if(dc>=10){if(h%3<2)say(id,'rich','me',400)}
  else if(dc<=-5){if(h%2)say(id,h%4<2?'banana':'help','me',400);else if(o&&h%7<2)say(o,'haha','o',1200)}}
 prev=snap;
}

// ---- disegno ----
const FX={
 confetti:{n:16,parts:['','','',''],cls:'conf'},
 ha:{n:6,parts:['HA','HA!','AH','HA'],cls:'word'},
 steam:{n:7,parts:['💢','💨','💨'],cls:'up'},
 coins:{n:10,parts:['🪙','🪙','💰','✨'],cls:'rain'},
 crown:{n:9,parts:['✨','⭐','👑','✨'],cls:'spark'},
 banana:{n:5,parts:['🍌','💫'],cls:'spin'},
 dice:{n:6,parts:['🎲','🎲','✨'],cls:'spin'},
 sweat:{n:7,parts:['💦','💧','❗'],cls:'drip'},
 zzz:{n:5,parts:['z','Z','z','Z','💤'],cls:'zz'},
 hearts:{n:9,parts:['💖','💕','💗','❤️'],cls:'float'}
};
function particles(fx,seed){let f=FX[fx];if(!f)return '';let out='';for(let i=0;i<f.n;i++){let h=hash(seed+':'+i),ang=(i/f.n)*Math.PI*2+(h%100)/100,dist=55+h%45,dx=Math.round(Math.cos(ang)*dist),dy=Math.round(Math.sin(ang)*dist*.8)-20,col=['#ffd34d','#ff5fa8','#59d8ff','#7dff8a','#b78cff'][h%5],t=f.parts[i%f.parts.length];out+=`<i class="prx-p prx-${f.cls}" style="--dx:${dx}px;--dy:${dy}px;--r:${(h%720)-360}deg;--d:${(h>>4)%260}ms;--c:${col};--x:${(h>>8)%90-45}px">${t}</i>`}return out}

function bubble(el,v,e,age,color,name,anim){
 let key=v.id+':'+v.at,old=el.querySelector(':scope>.prx-bubble');
 if(old?.dataset.key===key)return false;old?.remove();
 let b=document.createElement('div');b.className='prx-bubble prx-'+e.id;b.dataset.key=key;b.style.setProperty('--player',color);b.style.setProperty('--age','-'+Math.max(0,age)+'ms');
 b.innerHTML=`<div class="prx-pop"><div class="prx-burst"></div>${particles(e.fx,key)}<div class="prx-card">${art(e.id)}</div><div class="prx-name">${name}</div></div>`;
 el.append(b);
 let disc=el.querySelector('.pawn-disc');if(disc&&anim){disc.classList.remove(...[...disc.classList].filter(c=>c.startsWith('prx-anim-')));void disc.offsetWidth;disc.classList.add('prx-anim-'+e.anim);clearTimeout(disc._prx);disc._prx=setTimeout(()=>disc.classList.remove('prx-anim-'+e.anim),1100)}
 return true;
}

let feedKeys=new Set(),seen=new Map(),fresh=new Set();
function feed(id,v,e,color,name,mine){
 let box=document.getElementById('prxFeed');if(!box)return;let key=id+':'+v.at;if(feedKeys.has(key))return;feedKeys.add(key);if(feedKeys.size>80)feedKeys=new Set([...feedKeys].slice(-40));
 let last=box.lastElementChild;
 if(last&&last.dataset.emote===e.id&&!last.classList.contains('gone')&&performance.now()-(+last.dataset.t)<3500&&last.dataset.who!==id){let n=(+last.dataset.n||1)+1;last.dataset.n=n;last.dataset.t=performance.now();last.dataset.who=id;last.querySelector('.prx-x').textContent='×'+n;last.querySelector('.prx-who').textContent=n+' giocatori';last.style.setProperty('--player','#ffd34d');last.classList.remove('combo');void last.offsetWidth;last.classList.add('combo');clearTimeout(last._t);last._t=setTimeout(()=>gone(last),4200);return}
 let row=document.createElement('div');row.className='prx-row'+(mine?' me':'');row.dataset.emote=e.id;row.dataset.t=performance.now();row.dataset.who=id;row.style.setProperty('--player',color);
 row.innerHTML=`${art(e.id,'mini')}<span><b class="prx-who">${name}</b><em>${e.name}</em></span><strong class="prx-x"></strong>`;
 box.append(row);while(box.children.length>3)box.firstElementChild.remove();row._t=setTimeout(()=>gone(row),4200);
}
function gone(row){row.classList.add('gone');setTimeout(()=>row.remove(),400)}

/**
 * ctx: {room, myId, now, color(id), name(id), sfx(name)}
 * Chiamata ~10 volte al secondo mentre il tabellone è a schermo.
 */
export function prxUpdate(ctx){
 let box=document.getElementById('partyEmoteBox'),r=ctx.room;if(!box||!r)return;let now=ctx.now,p=r.players?.[ctx.myId];
 cpuReact(r,now);
 // bottone, cariche e anello di ricarica
 let c=prxCharges(p?.emote,now),btn=document.getElementById('partyEmoteToggle'),ready=c.left>0&&c.gap<=0&&!pending&&!p?.cpu;
 if(btn){btn.disabled=!!p?.cpu;btn.classList.toggle('empty',!ready);let pips=document.getElementById('prxPips');if(pips)[...pips.children].forEach((i,k)=>i.classList.toggle('on',k<c.left));let ring=document.getElementById('prxRing');if(ring){let f=c.left>=PRX_MAX?1:1-c.next/PRX_WINDOW;ring.style.setProperty('--f',(f*100).toFixed(1)+'%')}}
 for(let b of box.querySelectorAll('.prx-item'))b.disabled=!ready;
 // adesivi sopra le pedine + diario
 let pawns=document.getElementById('pawns');
 let all={};for(let id of r.order||[]){let q=r.players[id];if(!q)continue;let v=q.cpu?cpuShown[id]:q.emote;if(v&&prxInfo(v.id))all[id]=v}
 let t=performance.now();for(let [id,v] of Object.entries(all)){let k=v.id+':'+v.at;if(!seen.has(k)){let a=now-v.at;if(a<-1000)continue;seen.set(k,t-Math.max(0,Math.min(a,PRX_SHOW)));if(a<3000)fresh.add(k)}}if(seen.size>60)for(let k of [...seen.keys()].slice(0,30))seen.delete(k);
 const ageOf=v=>{let s=seen.get(v.id+':'+v.at);return s==null?-1:t-s};
 for(let el of pawns?.children||[]){let id=el.dataset.id,v=all[id],age=v?ageOf(v):0;if(!v||age<0||age>=PRX_SHOW||age< -1000){if(!v||age>=PRX_SHOW)el.querySelector(':scope>.prx-bubble')?.remove();continue}
  let e=prxInfo(v.id),color=ctx.color(id),name=ctx.name(id);let k=v.id+':'+v.at,f=fresh.has(k);bubble(el,v,e,age,color,name,f);if(f){fresh.delete(k);ctx.sfx?.(e.sfx);feed(id,v,e,color,name,id===ctx.myId)}}
 // chi non ha pedina visibile finisce comunque nel diario
 for(let [id,v] of Object.entries(all)){let k=v.id+':'+v.at;if(fresh.has(k)&&!pawns?.querySelector(`[data-id="${CSS.escape(id)}"]`)){fresh.delete(k);let e=prxInfo(v.id);feed(id,v,e,ctx.color(id),ctx.name(id),id===ctx.myId)}}
}
