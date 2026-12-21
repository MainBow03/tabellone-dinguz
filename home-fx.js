// Effetti del menu principale (home v5): cielo stellato su canvas con
// parallasse, scie e scintille al tocco, inclinazione 3D della scheda modalità,
// comparsa delle sezioni allo scorrere e barra in basso su telefono.
// Solo grafica: non tocca mai lo stato di gioco. homeFxStart(root) restituisce
// una funzione che ferma tutto (chiamata da homeMenuUnbind).

const TAU=Math.PI*2;

export function homeFxStart(root,opts={}){
  let stops=[],reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,fine=matchMedia('(pointer: fine)').matches;
  let on=(t,e,f,o)=>{t.addEventListener(e,f,o);stops.push(()=>t.removeEventListener(e,f,o))};

  // ---------- Cielo su canvas ----------
  let cv=root.querySelector('[data-home-fx]'),cx=cv?.getContext('2d'),W=0,H=0,dpr=1,stars=[],sparks=[],shoots=[],raf=0,mx=0,my=0,tx=0,ty=0,last=performance.now(),nextShoot=1.5;
  let acc=()=>getComputedStyle(root).getPropertyValue('--mode-acc').trim()||'#ffd76e';
  function size(){
    if(!cv)return;dpr=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*dpr|0;cv.height=H*dpr|0;
    let n=Math.round(Math.min(220,W*H/7000));stars=Array.from({length:n},()=>({x:Math.random()*W,y:Math.random()*H,z:.25+Math.random()*.95,r:.4+Math.random()*1.5,t:Math.random()*TAU,s:.6+Math.random()*2.2,c:Math.random()<.18?'#ffe7a8':Math.random()<.25?'#a9d6ff':'#ffffff'}));
    if(reduce)draw(0);
  }
  function burst(x,y,n=22,col){
    let c=col||acc(),cols=[c,'#ffffff','#ffd76e','#ff8ad8','#5fe3ff'];
    for(let i=0;i<n;i++){let a=Math.random()*TAU,v=60+Math.random()*260;sparks.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-80,life:0,max:.7+Math.random()*.6,r:2+Math.random()*3.5,c:cols[i%cols.length],star:Math.random()<.45,rot:Math.random()*TAU})}
    if(sparks.length>400)sparks.splice(0,sparks.length-400);
  }
  function star5(x,y,r,rot){cx.beginPath();for(let i=0;i<10;i++){let a=rot+i*Math.PI/5,rr=i%2?r*.45:r;cx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}cx.closePath();cx.fill()}
  function draw(dt){
    if(!cx)return;cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,W,H);
    tx+=(mx-tx)*Math.min(1,dt*3);ty+=(my-ty)*Math.min(1,dt*3);
    let sy=scrollY*.15;
    for(let s of stars){
      s.t+=dt*s.s;let a=.35+.65*Math.abs(Math.sin(s.t));
      let x=(s.x+tx*30*s.z)%W,y=((s.y-sy*s.z+ty*22*s.z)%H+H)%H;if(x<0)x+=W;
      cx.globalAlpha=a*(.45+s.z*.55);cx.fillStyle=s.c;cx.beginPath();cx.arc(x,y,s.r*s.z,0,TAU);cx.fill();
      if(s.r>1.6&&a>.9){cx.globalAlpha=(a-.9)*4;cx.fillRect(x-s.r*3,y-.4,s.r*6,.8);cx.fillRect(x-.4,y-s.r*3,.8,s.r*6)}
    }
    // Stelle cadenti
    nextShoot-=dt;if(nextShoot<=0&&!reduce){nextShoot=2.5+Math.random()*5;shoots.push({x:Math.random()*W*.8,y:Math.random()*H*.45,vx:420+Math.random()*320,vy:180+Math.random()*120,life:0,max:.9})}
    for(let i=shoots.length-1;i>=0;i--){let s=shoots[i];s.life+=dt;if(s.life>s.max){shoots.splice(i,1);continue}s.x+=s.vx*dt;s.y+=s.vy*dt;let k=1-s.life/s.max,g=cx.createLinearGradient(s.x,s.y,s.x-s.vx*.25,s.y-s.vy*.25);g.addColorStop(0,'rgba(255,255,255,'+k+')');g.addColorStop(1,'rgba(255,255,255,0)');cx.globalAlpha=1;cx.strokeStyle=g;cx.lineWidth=2;cx.beginPath();cx.moveTo(s.x,s.y);cx.lineTo(s.x-s.vx*.25,s.y-s.vy*.25);cx.stroke()}
    // Scintille
    for(let i=sparks.length-1;i>=0;i--){let p=sparks[i];p.life+=dt;if(p.life>p.max){sparks.splice(i,1);continue}p.vy+=420*dt;p.vx*=1-dt*1.5;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=dt*6;let k=1-p.life/p.max;cx.globalAlpha=k;cx.fillStyle=p.c;if(p.star)star5(p.x,p.y,p.r*1.6,p.rot);else{cx.beginPath();cx.arc(p.x,p.y,p.r*k+.5,0,TAU);cx.fill()}}
    cx.globalAlpha=1;
  }
  function loop(t){raf=requestAnimationFrame(loop);if(!root.isConnected){stop();return}if(document.hidden)return;let dt=Math.min(.05,(t-last)/1000);last=t;draw(dt)}
  if(cv){size();on(window,'resize',size);if(!reduce)raf=requestAnimationFrame(loop);stops.push(()=>cancelAnimationFrame(raf))}
  on(window,'pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5;if(fine&&!reduce&&Math.random()<.18)sparks.push({x:e.clientX,y:e.clientY,vx:(Math.random()-.5)*40,vy:-20-Math.random()*40,life:0,max:.55,r:1.6+Math.random()*1.6,c:Math.random()<.5?acc():'#fff',star:true,rot:0})},{passive:true});
  on(root,'pointerdown',e=>{if(reduce)return;if(e.target.closest('input,select,textarea,.sph-sheet'))return;burst(e.clientX,e.clientY,e.target.closest('button,[data-action]')?26:12)},{passive:true});

  // ---------- Inclinazione 3D della scheda modalità ----------
  if(fine&&!reduce){
    let show=root.querySelector('.sph-show');
    if(show){
      on(show,'pointermove',e=>{let p=show.querySelector('.sph-panel:not([hidden])');if(!p)return;let r=p.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;p.style.setProperty('--rx',(-y*5).toFixed(2)+'deg');p.style.setProperty('--ry',(x*7).toFixed(2)+'deg');p.style.setProperty('--gx',((x+.5)*100).toFixed(1)+'%');p.style.setProperty('--gy',((y+.5)*100).toFixed(1)+'%')});
      on(show,'pointerleave',()=>{for(let p of show.querySelectorAll('.sph-panel')){p.style.setProperty('--rx','0deg');p.style.setProperty('--ry','0deg')}});
    }
  }

  // ---------- Comparsa delle sezioni ----------
  let io=null,items=[...root.querySelectorAll('[data-reveal]')];
  if('IntersectionObserver' in window&&!reduce){
    io=new IntersectionObserver(es=>{for(let e of es)if(e.isIntersecting){e.target.classList.add('sph-shown');io.unobserve(e.target)}},{rootMargin:'0px 0px -8% 0px',threshold:.06});
    for(let el of items){el.classList.add('sph-hide');io.observe(el)}
    stops.push(()=>io.disconnect());
  }

  // ---------- Barra in basso (telefono) ----------
  let dock=root.querySelector('.sph-dock');
  if(dock){
    let marks=[...dock.querySelectorAll('[data-home-jump]')];
    on(dock,'click',e=>{let b=e.target.closest('[data-home-jump]');if(!b)return;let t=root.querySelector('#'+b.dataset.homeJump);if(t){let y=t.getBoundingClientRect().top+scrollY-12;scrollTo({top:y,behavior:reduce?'auto':'smooth'})}if(b.dataset.homeJump==='sphProfile')root.querySelector('#nickname')?.focus({preventScroll:true})});
    let spy=()=>{let best=null,bt=-Infinity;for(let b of marks){let t=root.querySelector('#'+b.dataset.homeJump),top=t?t.getBoundingClientRect().top:Infinity;if(top<innerHeight*.45&&top>bt){bt=top;best=b}}for(let b of marks)b.classList.toggle('on',b===(best||marks[0]));dock.classList.toggle('sph-dock-up',scrollY>120)};
    on(window,'scroll',spy,{passive:true});spy();
  }

  function stop(){for(let f of stops.splice(0))try{f()}catch{}}
  return Object.assign(stop,{burst});
}
