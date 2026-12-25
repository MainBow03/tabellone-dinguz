// Account Google, salvataggio dei progressi nel cloud, classifica globale e amici.
// Firestore: profiles/{uid} (privato: progressi completi), leaderboard/{uid} (pubblico:
// nickname, personaggio e numeri), friendCodes/{codice} (codice amico -> uid).
// Le email non vengono mai scritte né mostrate: in classifica c'è solo il nickname del gioco.
import {mergeShop} from './shop-items.js?v=5';
const FB='https://www.gstatic.com/firebasejs/11.10.0/';
const LINK_KEY='sp-google';          // {uid,name,at}: account Google collegato su questo browser
const BASE_KEY='sp-cloud-base';      // {uid,totals}: totali dell'ultima sincronizzazione
const REDIRECT_KEY='sp-google-redirect';
const KEEP_CURSORS=60;               // partite recenti copiate nel cloud (servono a non contarle due volte)
const MAX_FRIENDS=50;
const NON_ADD=new Set(['streak','dayStreak']); // valori "attuali", non somme
const METRICS=[
  {id:'xp',icon:'⭐',name:'Livello',unit:'XP'},
  {id:'wins',icon:'🥇',name:'Vittorie',unit:'vittorie'},
  {id:'trophies',icon:'🏅',name:'Trofei',unit:'trofei'},
  {id:'mini',icon:'🎮',name:'Minigiochi',unit:'giocati'}
];

let D=null,authApi=null,fsApi=null,syncTimer=0,syncing=null,state={tab:'board',metric:'xp',friends:null,board:null,boardKey:'',msg:''};
const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const write=(k,v)=>{try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v))}catch{}};
const clone=v=>JSON.parse(JSON.stringify(v??null));

export function socialSetup(deps){D=deps}
export function socialLinked(){let v=read(LINK_KEY);return v&&v.uid?v:null}

async function ready(){
  await D.net.connect();
  if(!authApi||!fsApi)[authApi,fsApi]=await Promise.all([import(FB+'firebase-auth.js'),import(FB+'firebase-firestore.js')]);
  return {auth:D.net.auth,db:D.net.db,a:authApi,f:fsApi};
}
function googleOf(user){return user&&!user.isAnonymous&&user.providerData?.some(p=>p.providerId==='google.com')}

// ---------- unione dei progressi ----------
function addMap(out,cloud,local,base){
  for(let id of new Set([...Object.keys(cloud||{}),...Object.keys(local||{})])){
    let c=cloud?.[id]||{},l=local?.[id]||{},b=base?.[id]||{},row={};
    for(let x of ['played','wins'])row[x]=(c[x]||0)+Math.max(0,(l[x]||0)-(b[x]||0));
    out[id]=row;
  }
}
// cloud + (locale - ultima base): così due dispositivi sommano solo le partite nuove.
export function mergeTotals(cloud,local,base,minKeys,maxKeys){
  cloud=cloud||{};local=local||{};base=base||{};let out={};
  for(let k of new Set([...Object.keys(cloud),...Object.keys(local)])){
    let c=cloud[k],l=local[k],b=base[k];
    if(typeof c==='number'||typeof l==='number'){
      c=Number(c)||0;l=Number(l)||0;b=Number(b)||0;
      if(minKeys.includes(k))out[k]=c>0&&l>0?Math.min(c,l):Math.max(c,l);
      else if(maxKeys.includes(k))out[k]=Math.max(c,l);
      else if(NON_ADD.has(k))out[k]=l||c;
      else out[k]=c+Math.max(0,l-b);
    }else if((c&&typeof c==='object')||(l&&typeof l==='object')){out[k]={};addMap(out[k],c,l,b)}
  }
  return out;
}
function mergeMissions(c,l){
  if(!c)return l;if(!l)return c;let out=clone(l);
  for(let part of ['day','week']){
    let a=c[part],b=out[part];if(!a||!b||a.key!==b.key)continue;
    for(let [k,v] of Object.entries(a.prog||{}))b.prog[k]=Math.max(b.prog[k]||0,v||0);
    for(let [k,v] of Object.entries(a.done||{}))if(!b.done[k])b.done[k]=v;
    b.seen=[...new Set([...(b.seen||[]),...(a.seen||[])])];b.bonus=b.bonus||a.bonus;
  }
  return out;
}
const cursorTime=k=>Number(/^[^:]*:(\d+):/.exec(k)?.[1])||0;
function recentCursors(cursors){return Object.fromEntries(Object.entries(cursors||{}).sort((a,b)=>cursorTime(b[0])-cursorTime(a[0])).slice(0,KEEP_CURSORS))}
function mergeProfiles(cloud,local,base){
  let unlocked={...(cloud?.unlocked||{})};
  for(let [k,v] of Object.entries(local.unlocked||{}))unlocked[k]=unlocked[k]?Math.min(unlocked[k],v):v;
  return {
    totals:mergeTotals(cloud?.totals,local.totals,base,D.minKeys,D.maxKeys),
    cursors:{...(cloud?.cursors||{}),...local.cursors},
    unlocked,
    missions:mergeMissions(cloud?.missions,local.missions)
  };
}

// ---------- dati pubblici ----------
function favChar(t){let f=Object.entries(t.chars||{}).filter(([id,v])=>v?.played&&D.roster[+id]).sort((a,b)=>b[1].played-a[1].played||b[1].wins-a[1].wins)[0];return f?+f[0]:0}
function publicRow(p,code){
  let trophies=D.trophies(p),L=D.homeLevel(p.totals,trophies);
  return {name:String(D.getName()||'Giocatore').slice(0,20),char:favChar(p.totals),lv:L.lv,xp:L.xp,wins:p.totals.wins||0,mini:p.totals.mini||0,podiums:p.totals.podiums||0,trophies,code,frame:String(D.shopRead?.().eq.frame||'')};
}
function friendCode(){const al='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>al[x%al.length]).join('')}
async function ensureFriendCode(fb,uid,current){
  if(current)return current;
  for(let i=0;i<6;i++){
    let code=friendCode();
    try{await fb.f.setDoc(fb.f.doc(fb.db,'friendCodes',code),{uid});return code}
    catch(e){if(e.code!=='permission-denied')throw e}
  }
  throw Error('Non riesco a creare il codice amico. Riprova.');
}

// ---------- sincronizzazione ----------
export function socialSync(quiet=true){
  if(syncing)return syncing;
  syncing=(async()=>{
    let fb=await ready(),user=fb.auth.currentUser;
    if(!googleOf(user)){write(LINK_KEY,null);throw Error('Accedi con Google per salvare i progressi.')}
    await user.getIdToken();
    let uid=user.uid,ref=fb.f.doc(fb.db,'profiles',uid),local=D.careerRead();
    let b=read(BASE_KEY),base=b?.uid===uid?b.totals:null;
    let merged=await fb.f.runTransaction(fb.db,async tx=>{
      let snap=await tx.get(ref),cloud=snap.exists()?snap.data():null;
      let m=mergeProfiles(cloud,local,base);
      m.friends=Array.isArray(cloud?.friends)?cloud.friends.slice(0,MAX_FRIENDS):[];
      m.friendCode=cloud?.friendCode||null;
      tx.set(ref,{v:1,totals:m.totals,unlocked:m.unlocked,missions:clone(m.missions)||{},cursors:recentCursors(m.cursors),friends:m.friends,friendCode:m.friendCode,updated:fb.f.serverTimestamp()});
      return m;
    });
    D.careerWrite({totals:merged.totals,cursors:merged.cursors,unlocked:merged.unlocked,missions:merged.missions});
    write(BASE_KEY,{uid,totals:merged.totals});
    if(!merged.friendCode){
      merged.friendCode=await ensureFriendCode(fb,uid,null);
      await fb.f.updateDoc(ref,{friendCode:merged.friendCode,updated:fb.f.serverTimestamp()});
    }
    // Negozio: acquisti e costumi indossati in un documento a parte (se le regole non lo permettono ancora, il resto si salva lo stesso).
    try{
      let sref=fb.f.doc(fb.db,'shops',uid),snap=await fb.f.getDoc(sref),ms=mergeShop(snap.exists()?snap.data():null,D.shopRead());
      D.shopWrite(ms,false);
      await fb.f.setDoc(sref,{owned:ms.owned,eq:ms.eq,hc:ms.hc,at:ms.at,updated:fb.f.serverTimestamp()});
    }catch(e){console.warn('Negozio cloud:',e.code||e.message)}
    let row=publicRow(D.careerRead(),merged.friendCode),lref=fb.f.doc(fb.db,'leaderboard',uid);
    try{await fb.f.setDoc(lref,{...row,updated:fb.f.serverTimestamp()})}
    catch(e){if(e.code!=='permission-denied')throw e;let {frame,...old}=row;await fb.f.setDoc(lref,{...old,updated:fb.f.serverTimestamp()})}
    state.friendIds=merged.friends;state.code=merged.friendCode;state.board=null;
    write(LINK_KEY,{uid,name:user.displayName||'',at:Date.now(),code:merged.friendCode});
    socialPresence();
    if(!quiet)D.toast('☁️ Progressi salvati nel tuo account Google.');
    return merged;
  })();
  return syncing.finally(()=>{syncing=null});
}
// Dopo ogni raccolta delle statistiche: salva nel cloud con un piccolo ritardo.
export function socialAfterCollect(){
  if(!socialLinked())return;
  clearTimeout(syncTimer);
  syncTimer=setTimeout(()=>socialSync(true).catch(e=>console.warn('Sincronizzazione cloud:',e.code||e.message)),4000);
}

// ---------- accesso ----------
async function afterSignIn(fb,user){
  await user.getIdToken(true);
  await D.net.connect();
  write(LINK_KEY,{uid:user.uid,name:user.displayName||'',at:Date.now()});
  await socialSync(true);
  D.toast('✅ Accesso fatto! I tuoi progressi sono al sicuro nel tuo account Google.');
}
async function handleLinkError(fb,e){
  if(e.code==='auth/credential-already-in-use'||e.code==='auth/email-already-in-use'){
    // L'account Google era già collegato (es. altro dispositivo): si entra in quello e si uniscono i dati.
    let cred=fb.a.GoogleAuthProvider.credentialFromError(e);
    // Senza credenziale riutilizzabile serve un secondo tocco (il browser blocca un secondo popup automatico).
    if(!cred){state.forceSignIn=true;throw Error('Questo account Google ha già dei progressi salvati: tocca di nuovo «Accedi con Google» per entrare.')}
    let res=await fb.a.signInWithCredential(fb.auth,cred);
    return afterSignIn(fb,res.user);
  }
  if(e.code==='auth/popup-closed-by-user'||e.code==='auth/cancelled-popup-request')throw Error('Accesso annullato.');
  if(e.code==='auth/unauthorized-domain')throw Error('Dominio non autorizzato in Firebase: aggiungi mainbow03.github.io in Authentication → Impostazioni → Domini autorizzati.');
  if(e.code==='auth/operation-not-allowed')throw Error('Il metodo Google non è attivo in Firebase Authentication.');
  throw e;
}
async function login(){
  let fb=authApi&&D.net.auth?{auth:D.net.auth,db:D.net.db,a:authApi,f:fsApi}:await ready();
  let provider=new fb.a.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
  let user=fb.auth.currentUser;
  try{
    let res=user?.isAnonymous&&!state.forceSignIn?await fb.a.linkWithPopup(user,provider):await fb.a.signInWithPopup(fb.auth,provider);
    state.forceSignIn=false;
    return afterSignIn(fb,res.user);
  }catch(e){
    if(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-environment'){
      write(REDIRECT_KEY,1);
      return user?.isAnonymous&&!state.forceSignIn?fb.a.linkWithRedirect(user,provider):fb.a.signInWithRedirect(fb.auth,provider);
    }
    return handleLinkError(fb,e);
  }
}
async function logout(){
  let fb=await ready();
  try{await socialSync(true)}catch{}
  await fb.a.signOut(fb.auth);
  write(LINK_KEY,null);state.board=null;state.friendIds=null;state.code=null;state.friends=null;
  await D.net.connect();
  D.toast('Sei uscito dall’account. Le statistiche restano anche in questo browser.');
}
// All'avvio: completa un accesso con redirect, poi sincronizza se l'account è collegato.
export async function socialBoot(){
  try{
    if(read(REDIRECT_KEY)){
      write(REDIRECT_KEY,null);let fb=await ready();
      try{let res=await fb.a.getRedirectResult(fb.auth);if(res?.user)return afterSignIn(fb,res.user)}
      catch(e){return handleLinkError(fb,e)}
    }
    if(socialLinked())await socialSync(true);
  }catch(e){console.warn('Account Google:',e.code||e.message);if(/Dominio|metodo Google/.test(e.message||''))D.toast(e.message)}
}

// ---------- stato online (lo vedono solo gli amici che hai aggiunto) ----------
const ONLINE_MS=150000;let presLast={sig:'',at:0},presTimer=0,presBusy=false,presAgain=false;
function where(){let w=D.where?.();if(!w)return {room:'',phase:'menu',mode:'',game:''};if(w.local)return {room:'',phase:'local',mode:w.mode||'',game:w.game||''};if(w.spectating)return {room:'',phase:'watching',mode:'',game:''};return {room:w.code,phase:w.phase,mode:w.mode||'',game:w.game||'',players:w.players||0,max:w.max||0}}
export function socialPresence(force=false){
  if(!socialLinked()||!D)return;
  let w=where(),sig=JSON.stringify(w),now=Date.now();
  if(!presTimer)presTimer=setInterval(()=>{if(document.visibilityState==='visible')socialPresence(true)},60000);
  if(presBusy){presAgain=true;return}
  if(sig===presLast.sig&&now-presLast.at<50000)return;
  presBusy=true;presLast={sig,at:now};
  (async()=>{let fb=await ready(),u=fb.auth.currentUser;if(!googleOf(u))return;await fb.f.setDoc(fb.f.doc(fb.db,'friendStatus',u.uid),{...w,players:w.players||0,max:w.max||0,seen:fb.f.serverTimestamp()})})()
    .catch(e=>{presLast.at=0;console.warn('Stato online:',e.code||e.message)}).finally(()=>{presBusy=false;if(presAgain){presAgain=false;socialPresence()}});
}
addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')socialPresence(true)});

// ---------- lettura classifica e amici ----------
async function loadBoard(metric){
  let fb=await ready(),f=fb.f;
  let q=f.query(f.collection(fb.db,'leaderboard'),f.orderBy(metric,'desc'),f.limit(100));
  let snap=await f.getDocs(q);
  return snap.docs.map(d=>({uid:d.id,...d.data()}));
}
async function loadFriends(){
  let fb=await ready(),user=fb.auth.currentUser;if(!googleOf(user))return [];
  let ids=state.friendIds;
  if(!ids){let p=await fb.f.getDoc(fb.f.doc(fb.db,'profiles',user.uid));ids=state.friendIds=p.exists()?p.data().friends||[]:[];state.code=p.data?.()?.friendCode||state.code}
  let rows=await Promise.all(ids.map(async id=>{let row;try{let d=await fb.f.getDoc(fb.f.doc(fb.db,'leaderboard',id));row=d.exists()?{uid:id,...d.data()}:{uid:id,missing:true}}catch{row={uid:id,missing:true}}
    try{let st=await fb.f.getDocFromServer(fb.f.doc(fb.db,'friendStatus',id));row.status=st.exists()?st.data():null}catch{row.status='private'}
    return row}));
  return rows;
}
async function addFriend(code){
  code=String(code||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!/^[A-Z0-9]{6}$/.test(code))throw Error('Il codice amico ha 6 caratteri, es. K7P2QX.');
  let fb=await ready(),user=fb.auth.currentUser;if(!googleOf(user))throw Error('Accedi con Google per avere la lista amici.');
  let d=await fb.f.getDoc(fb.f.doc(fb.db,'friendCodes',code));
  if(!d.exists())throw Error('Nessun giocatore con questo codice.');
  let id=d.data().uid;if(id===user.uid)throw Error('Questo è il tuo codice!');
  let ref=fb.f.doc(fb.db,'profiles',user.uid);
  await fb.f.runTransaction(fb.db,async tx=>{let p=await tx.get(ref),list=p.exists()?p.data().friends||[]:[];if(list.includes(id))throw Error('È già tra i tuoi amici.');if(list.length>=MAX_FRIENDS)throw Error('Hai già '+MAX_FRIENDS+' amici in lista.');list=[...list,id];tx.update(ref,{friends:list,updated:fb.f.serverTimestamp()});state.friendIds=list});
  state.friends=null;D.toast('👥 Amico aggiunto!');
}
async function removeFriend(id){
  let fb=await ready(),user=fb.auth.currentUser,ref=fb.f.doc(fb.db,'profiles',user.uid);
  await fb.f.runTransaction(fb.db,async tx=>{let p=await tx.get(ref),list=(p.data()?.friends||[]).filter(x=>x!==id);tx.update(ref,{friends:list,updated:fb.f.serverTimestamp()});state.friendIds=list});
  state.friends=null;
}

// ---------- interfaccia ----------
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function ago(ts){let ms=ts?.toMillis?.();if(!ms)return '';let m=Math.round((Date.now()-ms)/60000);return m<2?'adesso':m<60?m+' min fa':m<1440?Math.round(m/60)+' h fa':Math.round(m/1440)+' g fa'}
function rowHTML(r,i,me,metric,friends){
  let mt=METRICS.find(x=>x.id===metric)||METRICS[0],ch=D.roster[r.char]||D.roster[0];
  let val=metric==='xp'?'Lv '+r.lv:(r[metric]||0);
  return `<li class="soc-row${r.uid===me?' soc-me':''}${friends?.includes(r.uid)?' soc-friend':''}${i<3?' soc-top'+(i+1):''}" style="--character:${ch.color}"><b class="soc-pos">${i<3?['🥇','🥈','🥉'][i]:i+1}</b>${D.avatar({char:r.char||0,outfit:{frame:r.frame}},'soc-ava')}<span class="soc-name"><strong>${esc(r.name||'Giocatore')}${r.uid===me?' <em>tu</em>':friends?.includes(r.uid)?' <em class="soc-f">amico</em>':''}</strong><small>Lv ${r.lv||1} · ${r.wins||0} ${r.wins===1?'vittoria':'vittorie'} · ${r.trophies||0} ${r.trophies===1?'trofeo':'trofei'}</small></span><span class="soc-val"><strong>${val}</strong><small>${metric==='xp'?(r.xp||0)+' XP':mt.unit}</small></span></li>`;
}
function shell(body){
  let linked=socialLinked(),t=state.tab;
  return `<section class="career-wrap soc-wrap"><div class="career-header"><div><span class="eyebrow">STAR PARTY · COMUNITÀ</span><h1>${t==='friends'?'I tuoi amici':t==='account'?'Account e salvataggio':'Classifica globale'}</h1><p>${linked?'☁️ Progressi salvati con Google':'Accedi con Google per salvare i progressi ed entrare in classifica'}</p></div><div class="career-emblem">${t==='friends'?'👥':t==='account'?'☁️':'🏆'}</div></div>
<div class="career-tabs"><button data-action="socialBoard" class="${t==='board'?'primary':'secondary'}">🏆 Classifica</button><button data-action="socialFriends" class="${t==='friends'?'primary':'secondary'}">👥 Amici</button><button data-action="socialAccount" class="${t==='account'?'primary':'secondary'}">☁️ Account</button></div>
<div class="soc-body" data-soc-body>${body}</div>
<button class="primary wide" data-action="home">Torna al menu</button></section>`;
}
function loginBox(why){
  return `<div class="soc-login"><div class="soc-g">G</div><div><strong>${why}</strong><p class="muted small">Il tuo account Google serve solo a ritrovare i progressi: la email non viene mai mostrata. In classifica e agli amici si vede solo il tuo nickname.</p></div><button class="primary" data-action="socialLogin">Accedi con Google</button></div>`;
}
function render(body){if(D.screen()!=='social')return;let el=document.querySelector('[data-soc-body]');if(el)el.innerHTML=body}

export async function socialView(tab=state.tab){
  state.tab=tab;D.enter();
  let app=D.app;app.innerHTML=shell('<p class="muted soc-wait">Caricamento…</p>');
  try{
    if(tab==='account')return render(accountHTML(await ready()));
    if(tab==='friends'){
      let fb=await ready();
      if(!googleOf(fb.auth.currentUser))return render(loginBox('Accedi con Google per aggiungere amici'));
      if(!state.friends)state.friends=await loadFriends();
      clearTimeout(state.refresh);state.refresh=setTimeout(()=>{if(D.screen()==='social'&&state.tab==='friends'&&!document.activeElement?.matches?.('input')){state.friends=null;socialView('friends')}},30000);
      return render(friendsHTML(fb.auth.currentUser.uid));
    }
    let fb=await ready(),key=state.metric;
    if(!state.board||state.boardKey!==key){state.board=await loadBoard(key);state.boardKey=key}
    if(!state.friendIds&&googleOf(fb.auth.currentUser)){try{state.friends=await loadFriends()}catch{}}
    return render(boardHTML(fb.auth.currentUser?.uid,googleOf(fb.auth.currentUser)));
  }catch(e){
    console.warn(e);
    render(`<div class="soc-empty"><strong>Non riesco a caricare i dati.</strong><p class="muted small">${esc(e.code==='permission-denied'?'Le regole Firestore non sono ancora aggiornate: vanno ripubblicate in console Firebase.':e.message||'Controlla la connessione e riprova.')}</p><button class="secondary" data-action="social${tab==='board'?'Board':tab==='friends'?'Friends':'Account'}">↻ Riprova</button></div>`);
  }
}
function boardHTML(me,linked){
  let rows=state.board||[],pos=rows.findIndex(r=>r.uid===me);
  let tabs=METRICS.map(m=>`<button class="soc-metric${m.id===state.metric?' on':''}" data-action="socialMetric" data-metric="${m.id}">${m.icon} ${m.name}</button>`).join('');
  let mine=linked?(pos>=0?`<div class="soc-mine">La tua posizione: <b>${pos+1}°</b> su ${rows.length}</div>`:`<div class="soc-mine">Non sei ancora tra i primi 100: continua a giocare!</div>`):loginBox('Accedi con Google per entrare in classifica');
  return `<div class="soc-metrics">${tabs}</div>${mine}${rows.length?`<ol class="soc-list">${rows.map((r,i)=>rowHTML(r,i,me,state.metric,state.friendIds||[])).join('')}</ol>`:'<div class="soc-empty"><strong>La classifica è ancora vuota.</strong><p class="muted small">Il primo che accede con Google conquista il primo posto!</p></div>'}<p class="muted small">Primi 100 giocatori con account Google. Contano solo i risultati ufficiali (le prove e le CPU no). Si aggiorna a fine minigioco.</p>`;
}
function friendOnline(st){let ms=st?.seen?.toMillis?.();return !!ms&&Date.now()-ms<ONLINE_MS}
const MODE_NAMES={party:'Party',stepup:'Scalata',free:'Partita libera',plus:'Partita libera Plus',survival:'Star Survival',points:'Punti a non finire',energy:'Energia Critica',island:'Isola dei Dadi',tourney:'Torneo'};
function friendState(r){
  let st=r.status;
  if(st==='private')return {cls:'off',text:'🔒 Chiedigli di aggiungerti: così vedi se è online',btn:''};
  if(!friendOnline(st))return {cls:'off',text:ago(st?.seen)?'Offline · visto '+ago(st.seen):'Offline',btn:''};
  let mode=MODE_NAMES[st.mode]||'';
  if(st.phase==='lobby'&&st.room){let full=st.max&&st.players>=st.max;return {cls:'lobby',text:'🟢 In lobby'+(mode?' · '+mode:'')+(st.max?' · '+st.players+'/'+st.max:''),btn:full?'<button class="secondary" disabled>Lobby piena</button>':`<button class="primary soc-go" data-action="socialJoin" data-room="${esc(st.room)}">➕ Unisciti</button>`}}
  if(st.room&&st.phase!=='finished'){let g=st.game&&D.miniName?.(st.game);return {cls:'play',text:'🎮 In partita'+(mode?' · '+mode:'')+(g?' · '+g:''),btn:`<button class="secondary soc-go" data-action="socialWatch" data-room="${esc(st.room)}" data-uid="${esc(r.uid)}">👀 Guarda</button>`}}
  if(st.phase==='local')return {cls:'play',text:'🤖 Gioca con le CPU'+(mode?' · '+mode:''),btn:''};
  if(st.phase==='watching')return {cls:'on',text:'👀 Sta guardando una partita',btn:''};
  return {cls:'on',text:'🟢 Online nel menu',btn:''};
}
function friendsHTML(me){
  let rank=r=>{let st=friendState(r).cls;return st==='lobby'?0:st==='play'?1:st==='on'?2:3};
  let rows=(state.friends||[]).slice().sort((a,b)=>rank(a)-rank(b)||(b.xp||0)-(a.xp||0));
  let code=state.code||socialLinked()?.code||'—';
  return `<div class="soc-code"><div><small>IL TUO CODICE AMICO</small><strong>${esc(code)}</strong><p class="muted small">Mandalo ai tuoi amici: lo inseriscono qui sotto e ti vedono nella loro lista.</p></div><button class="secondary" data-action="socialCopyCode" data-code="${esc(code)}">📋 Copia</button></div>
<div class="soc-add"><input id="socFriendCode" maxlength="6" placeholder="Codice amico" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Codice amico"><button class="primary" data-action="socialAddFriend">➕ Aggiungi</button></div>
${rows.length?`<ol class="soc-list">${rows.map((r,i)=>r.missing?`<li class="soc-row"><b class="soc-pos">?</b><span class="soc-name"><strong>Giocatore non trovato</strong><small>Non ha ancora sincronizzato</small></span><button class="secondary soc-x" data-action="socialRemoveFriend" data-uid="${esc(r.uid)}" title="Rimuovi">✕</button></li>`:`<li class="soc-row soc-friend" style="--character:${(D.roster[r.char]||D.roster[0]).color}"><b class="soc-pos"><i class="soc-dot st-${friendState(r).cls}"></i></b>${D.avatar({char:r.char||0,outfit:{frame:r.frame}},'soc-ava')}<span class="soc-name"><strong>${esc(r.name||'Giocatore')}</strong><small>Lv ${r.lv||1} · ${r.wins||0} ${r.wins===1?'vittoria':'vittorie'} · ${r.mini||0} minigiochi · ${r.trophies||0} ${r.trophies===1?'trofeo':'trofei'}</small><small class="soc-st st-${friendState(r).cls}">${friendState(r).text}</small></span>${friendState(r).btn}<button class="secondary soc-x" data-action="socialRemoveFriend" data-uid="${esc(r.uid)}" title="Rimuovi ${esc(r.name||'')}">✕</button></li>`).join('')}</ol>`:'<div class="soc-empty"><strong>Nessun amico ancora.</strong><p class="muted small">Aggiungi un amico con il suo codice per confrontare livello, vittorie e trofei.</p></div>'}
<p class="muted small">Vedi se un amico è online solo se anche lui ti ha aggiunto. Se è in una lobby online ti unisci con un tocco; se la partita è già iniziata puoi guardarla da spettatore. La lista si aggiorna da sola ogni 30 secondi.</p>`;
}
function accountHTML(fb){
  let u=fb.auth.currentUser,linked=googleOf(u),info=socialLinked();
  if(!linked)return `${loginBox('Salva statistiche, achievement e missioni nel tuo account Google')}
<div class="soc-steps"><h3>Perché farlo</h3><ul><li>Se cancelli i dati del browser o cambi telefono, accedi di nuovo con lo stesso account Google e ritrovi tutto.</li><li>Le statistiche che hai già in questo browser vengono unite all’account: non perdi niente.</li><li>Puoi giocare da più dispositivi: le partite di ognuno si sommano.</li><li>Entri nella classifica globale e puoi aggiungere amici.</li></ul></div>`;
  return `<div class="soc-acc"><div class="soc-g on">G</div><div><strong>Collegato a Google${u.displayName?' come '+esc(u.displayName):''}</strong><p class="muted small">Ultimo salvataggio: ${info?.at?new Date(info.at).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'}):'—'}. Il salvataggio è automatico a fine minigioco.</p></div></div>
<div class="soc-acc-buttons"><button class="primary" data-action="socialSync">☁️ Salva adesso</button><button class="secondary" data-action="socialLogout">Esci dall’account</button></div>
<div class="soc-steps"><h3>Se perdi i dati del browser</h3><ol><li>Apri il gioco e vai su <b>Profilo → ☁️ Account</b>.</li><li>Tocca <b>Accedi con Google</b> e scegli lo stesso account.</li><li>Statistiche, trofei, livello e amici tornano subito.</li></ol></div>`;
}

export async function socialClick(action,b){
  if(action==='socialBoard')return socialView('board');
  if(action==='socialFriends'){state.friends=null;return socialView('friends')}
  if(action==='socialAccount')return socialView('account');
  if(action==='socialMetric'){state.metric=b.dataset.metric;return socialView('board')}
  if(action==='socialJoin'){b.disabled=true;try{await D.join(b.dataset.room)}finally{b.disabled=false}return}
  if(action==='socialWatch'){b.disabled=true;try{await D.watchRoom(b.dataset.room,b.dataset.uid)}finally{b.disabled=false}return}
  if(action==='socialCopyCode'){try{await navigator.clipboard.writeText(b.dataset.code)}catch{}D.toast('Codice amico copiato: '+b.dataset.code);return}
  b.disabled=true;
  try{
    if(action==='socialLogin'){await login();state.friends=null;return socialView(state.tab)}
    if(action==='socialLogout'){await logout();return socialView('account')}
    if(action==='socialSync'){await socialSync(false);return socialView('account')}
    if(action==='socialAddFriend'){await addFriend(document.querySelector('#socFriendCode')?.value);return socialView('friends')}
    if(action==='socialRemoveFriend'){await removeFriend(b.dataset.uid);return socialView('friends')}
  }finally{b.disabled=false}
}
