// Star Party — Star City XL: disegno del tabellone (nessuna dipendenza da three).
// Tutto è in "unità di tabellone": x 0…180, z 0…90 (1 unità = 10 px della mappa 1800×900).
// Il gioco usa solo l'ordine delle caselle (88: anello di 52 + quattro viali interni da 9),
// qui si decide dove stanno, su quale terrazza e come è fatto il mondo intorno.

export const BW=180,BH=90;
export const LEVELS=[0,3.6,7.2];
const SEA_Y=-1.5;

// ---------- percorsi ----------
// Anello principale, in senso orario sullo schermo: lungomare (sud), salita est, viale alto (nord), discesa ovest.
const MAIN_CTRL=[[22,80],[46,81.5],[71,79.5],[96,81.5],[121,79.5],[144,81],[162,75],[170,61],[166,47],[171,33],[163,18],[146,10.5],[121,12.5],[96,9.5],[71,12.5],[46,9.5],[25,13],[12,24],[9,39],[13,53],[9,67],[12,76]];
// Viali interni: casella del bivio, casella di arrivo, spinta verso l'interno.
const BRANCHES=[[4,14,[0,-15]],[19,25,[-30,2]],[30,40,[0,15]],[45,51,[29,0]]];

export function catmull(pts,closed,seg=24){
 const n=pts.length,out=[];const P=i=>closed?pts[(i+n)%n]:pts[Math.max(0,Math.min(n-1,i))];
 for(let i=0;i<(closed?n:n-1);i++){const p0=P(i-1),p1=P(i),p2=P(i+1),p3=P(i+2);
  for(let k=0;k<seg;k++){const t=k/seg,t2=t*t,t3=t2*t;out.push([0,1].map(j=>.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}}
 if(!closed)out.push(pts[n-1].slice());else out.push(out[0].slice());return out;
}
export function arcLen(poly){const L=[0];for(let i=1;i<poly.length;i++)L.push(L[i-1]+Math.hypot(poly[i][0]-poly[i-1][0],poly[i][1]-poly[i-1][1]));return L}
export function sampleAt(poly,L,s){let lo=0,hi=L.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(L[m]<=s)lo=m;else hi=m}const t=(s-L[lo])/Math.max(1e-6,L[hi]-L[lo]);return [poly[lo][0]+(poly[hi][0]-poly[lo][0])*t,poly[lo][1]+(poly[hi][1]-poly[lo][1])*t]}
export function resample(poly,n,closed){const L=arcLen(poly),T=L[L.length-1],out=[];for(let i=0;i<n;i++)out.push(sampleAt(poly,L,T*i/(closed?n:n-1)));return out}

const mainDense=catmull(MAIN_CTRL,true,40);
const mainTiles=resample(mainDense,52,true);
const tiles=mainTiles.slice();
const PATHS=[Array.from({length:52},(_,i)=>i).concat(0)];
const branchDense=[];
for(const [f,r,[ix,iz]] of BRANCHES){
 const A=mainTiles[f],B=mainTiles[r],lerp=t=>[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t];
 const ctrl=[A,[lerp(.18)[0]+ix*.72,lerp(.18)[1]+iz*.72],[lerp(.5)[0]+ix,lerp(.5)[1]+iz],[lerp(.82)[0]+ix*.72,lerp(.82)[1]+iz*.72],B];
 const dense=catmull(ctrl,false,40),pts=resample(dense,11,false),ids=[f];
 for(let k=1;k<10;k++){ids.push(tiles.length);tiles.push(pts[k])}ids.push(r);PATHS.push(ids);branchDense.push(dense);
}
export const TILE_POS=tiles;                                 // unità di tabellone
export const COORDS=tiles.map(([x,z])=>[+(x/BW*100).toFixed(3),+(z/BH*100).toFixed(3)]); // percentuali per index.html
export {PATHS};
/** Curve lisce che passano per le caselle (strade 3D e disegno 2D). */
export const ROADS=[catmull(mainTiles,true,10),...PATHS.slice(1).map(ids=>catmull(ids.map(i=>tiles[i]),false,10))];

// ---------- terrazze, fiume, mare ----------
export const b2=x=>29+2.6*Math.sin(x*.047+2)+1.6*Math.sin(x*.12+.4);      // bordo terrazza alta (nord)
export const b1=x=>62.5+2.8*Math.sin(x*.052)+1.8*Math.sin(x*.13+1);      // bordo terrazza media
export const b0=x=>89.5+1.6*Math.sin(x*.06+.8);                          // banchina sul mare
export const riverX=z=>100+7*Math.sin(z*.075+.6)+2*Math.sin(z*.21);
export const RIVER_W=2.6;
const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
/** Altezza della terrazza (senza fiume né strade). */
export function terrace(x,z){
 let h=LEVELS[0]+(LEVELS[1]-LEVELS[0])*sstep(-.15,1.05,b1(x)-z)+(LEVELS[2]-LEVELS[1])*sstep(-.15,1.05,b2(x)-z);
 if(z<-6)h+=Math.pow((-6-z)*.32,1.25)*(.75+.35*Math.sin(x*.07+1.3)+.2*Math.sin(x*.19));   // colline a nord
 const sea=z-b0(x);if(sea>0)h=Math.min(h,SEA_Y-.6-Math.min(4,sea*.6));
 return h;
}
export function waterLevel(z){return z>b1(riverX(z))?SEA_Y+.35:z>b2(riverX(z))?LEVELS[1]-1.1:LEVELS[2]-1.1}
export const SEA_LEVEL=SEA_Y;

// ---------- luoghi notevoli ----------
const P=i=>tiles[i];
export const START_ZONE={x:30,z:90.5,r:5.4};             // piazza-molo del D12 sul mare, davanti al via
export const PARK={x:84,z:44,rx:17,rz:9};                 // parco centrale con laghetto
export const WHEEL={x:68,z:44};                           // ruota panoramica
export const OBSERVATORY={x:150,z:-4};                    // osservatorio sulla collina
export const LIGHTHOUSE={x:170,z:98};
export const PLAZAS=[{x:152,z:44,r:5,kind:"fountain"},{x:21,z:51,r:4,kind:"statue"}];

// ---------- campo delle strade (per terreno, case e alberi) ----------
/** Griglia con distanza dalla strada più vicina e altezza della strada in quel punto (generica). */
export function makeField(spec,res=.5,x0=-40,z0=-46,x1=220,z1=128){
 const {roads:ROADS_,terrace:TER,river}=spec;
 const nx=Math.ceil((x1-x0)/res)+1,nz=Math.ceil((z1-z0)/res)+1,dist=new Float32Array(nx*nz).fill(99),ph=new Float32Array(nx*nz);
 // profilo d'altezza di ogni strada: terrazza campionata e lisciata lungo l'arco (rampe)
 const roads=ROADS_.map((r,k)=>{const L=arcLen(r),T=L[L.length-1],step=.5,N=Math.ceil(T/step)+1,raw=[],pts=[];for(let i=0;i<N;i++){const p=sampleAt(r,L,Math.min(T,i*step));pts.push(p);raw.push(TER(p[0],p[1]))}
  const sm=[],K=Math.round(8/step),closed=k===0;for(let i=0;i<N;i++){let a=0,w=0;for(let j=-K;j<=K;j++){let q=i+j;if(closed)q=(q+N)%N;else q=Math.max(0,Math.min(N-1,q));const g=Math.exp(-(j*j)/(K*K*.35));a+=raw[q]*g;w+=g}sm.push(a/w+(spec.roadLift?spec.roadLift(pts[i][0],pts[i][1]):0))}
  return {pts,h:sm}});
 for(const r of roads){const R=9,cr=Math.ceil(R/res);for(let i=0;i<r.pts.length;i++){const [px,pz]=r.pts[i],cx=Math.round((px-x0)/res),cz=Math.round((pz-z0)/res);
  for(let dz=-cr;dz<=cr;dz++)for(let dx=-cr;dx<=cr;dx++){const gx=cx+dx,gz=cz+dz;if(gx<0||gz<0||gx>=nx||gz>=nz)continue;const d=Math.hypot(x0+gx*res-px,z0+gz*res-pz),k=gz*nx+gx;if(d<dist[k]){dist[k]=d;ph[k]=r.h[i]}}}}
 const sample=(arr,x,z)=>{const fx=Math.max(0,Math.min(nx-1.001,(x-x0)/res)),fz=Math.max(0,Math.min(nz-1.001,(z-z0)/res)),ix=fx|0,iz=fz|0,tx=fx-ix,tz=fz-iz,k=iz*nx+ix;return (arr[k]*(1-tx)+arr[k+1]*tx)*(1-tz)+(arr[k+nx]*(1-tx)+arr[k+nx+1]*tx)*tz};
 const H=new Float32Array(nx*nz);
 for(let gz=0;gz<nz;gz++)for(let gx=0;gx<nx;gx++){const x=x0+gx*res,z=z0+gz*res,k=gz*nx+gx;let h=TER(x,z);
  const d=dist[k];if(d<7.5){const w=1-sstep(4.4,7.5,d);h=h+(ph[k]-.02-h)*w}
  if(river&&river.on(x,z)){const rd=Math.abs(x-river.x(z)),bed=river.level(z)-1.3;if(rd<river.w+1.6)h=Math.min(h,bed+(h-bed)*sstep(river.w-.6,river.w+1.6,rd))}
  if(spec.carve)h=spec.carve(x,z,h,d);
  H[k]=h}
 return {res,x0,z0,nx,nz,dist,ph,H,roads,
  heightAt:(x,z)=>sample(H,x,z),distAt:(x,z)=>sample(dist,x,z),roadH:(x,z)=>sample(ph,x,z)};
}
export function buildField(res=.5){return makeField({roads:ROADS,terrace,river:{x:riverX,w:RIVER_W,level:waterLevel,on:(x,z)=>z<b0(x)+1&&z>-30}},res)}
export const WALLS=[[b1,LEVELS[0],LEVELS[1]],[b2,LEVELS[1],LEVELS[2]]];

// ---------- disegno 2D (anteprima nella lobby e tabellone senza WebGL) ----------
export function cityXLArt(){
 const S=10,f=n=>(n*S).toFixed(1),line=(pts)=>pts.map((p,i)=>(i?'L':'M')+f(p[0])+' '+f(p[1])).join('');
 const band=(fn,zTop)=>{let d='M'+f(-2)+' '+f(zTop);for(let x=-2;x<=182;x+=3)d+='L'+f(x)+' '+f(fn(x));return d+'L'+f(182)+' '+f(zTop)+'Z'};
 let river='';for(let z=-2;z<=93;z+=2)river+=(z===-2?'M':'L')+f(riverX(z))+' '+f(z);
 const roads=ROADS.map((r,k)=>`<path d="${line(r)}" fill="none" stroke="#7d6a55" stroke-width="${k?66:76}" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="${line(r)}" fill="none" stroke="#f1dfbd" stroke-width="${k?52:60}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
 let blocks='';{let s=7;for(let x=4;x<178;x+=9)for(let z=4;z<88;z+=8){let px=x+(Math.sin(x*12.9+z*7.1)*2),pz=z+(Math.cos(x*3.1+z*5.7)*1.5);let ok=ROADS.every(r=>r.every(p=>Math.hypot(p[0]-px,p[1]-pz)>7))&&Math.abs(px-riverX(pz))>5&&Math.hypot((px-PARK.x)/PARK.rx,(pz-PARK.z)/PARK.rz)>1.15&&Math.hypot(px-START_ZONE.x,pz-START_ZONE.z)>8;if(!ok)continue;s=(s*9301+49297)%233280;let w=3+s%3,h=3+(s>>3)%3,col=pz<b2(px)?['#9fb7d8','#b7c8e6','#8aa6cf'][s%3]:pz<b1(px)?['#f2b38f','#f5d58f','#9fd7c3','#e9a3b8'][s%4]:['#f7c78e','#f3a6a0','#a8d8f0'][s%3];blocks+=`<rect x="${f(px-w/2)}" y="${f(pz-h/2)}" width="${f(w)}" height="${f(h)}" rx="6" fill="${col}" stroke="#00000022" stroke-width="4"/>`}}
 return `<svg class="city-art city-xl-art" viewBox="0 0 1800 900" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="cxlSea" x2="0" y2="1"><stop stop-color="#5fcbe0"/><stop offset="1" stop-color="#2b7fb8"/></linearGradient></defs>
<rect width="1800" height="900" fill="url(#cxlSea)"/>
<path d="${band(b0,-2)}" fill="#8fcf7e"/><path d="${band(b1,-2)}" fill="#7fc46f" stroke="#c9a77e" stroke-width="14"/><path d="${band(b2,-2)}" fill="#6db863" stroke="#c9a77e" stroke-width="14"/>
<path d="${band(b0,-2)}" fill="none" stroke="#d9cdb4" stroke-width="12"/>
<ellipse cx="${f(PARK.x)}" cy="${f(PARK.z)}" rx="${f(PARK.rx)}" ry="${f(PARK.rz)}" fill="#5fae5a"/><ellipse cx="${f(PARK.x+4)}" cy="${f(PARK.z+1)}" rx="60" ry="34" fill="#6cc7e3"/>
<path d="${river}" fill="none" stroke="#5cc0de" stroke-width="${RIVER_W*2*S}" stroke-linecap="round"/>
${blocks}${roads}
<circle cx="${f(START_ZONE.x)}" cy="${f(START_ZONE.z)}" r="${f(START_ZONE.r)}" fill="#ffe7a3" stroke="#e7a93c" stroke-width="10"/><text x="${f(START_ZONE.x)}" y="${f(START_ZONE.z)+12}" font-size="34" font-weight="900" text-anchor="middle" fill="#7a4a12">D12</text>
</svg>`;
}
