// Star Party — Acquario Gigante: disegno del tabellone (nessuna dipendenza da three).
// Stesse unità di Star City XL: x 0…180, z 0…90 (1 unità = 10 px della mappa 1800×900).
// L'ordine delle caselle è quello delle regole: anello di 36 + viali da 5, 12 e 5 caselle.
import {catmull,resample,makeField} from './city-xl-layout.js?v=4';

export const BW=180,BH=90;
export const LEVELS=[0,0];
export const ZONE_TOP=0;
export const SEA_LEVEL=null;

// anello principale: ellisse con il lato nord più dritto (lì passa il Tunnel degli Squali)
const A0=42.4*Math.PI/180;
const MAIN_CTRL=Array.from({length:18},(_,k)=>{const a=A0+k/18*Math.PI*2,w=1+.05*Math.sin(a*3+.8);let x=90+68*Math.cos(a)*w,z=47+33*Math.sin(a)*w;if(z<30)z=30-(30-z)*.82;return [x,z]});
// viali: bivio, arrivo, spinta (s = curva a S), caselle
const BRANCHES=[[2,9,[0,-12],0,6],[13,30,[0,0],-11,12],[27,31,[9,-13],0,4]];

const mainDense=catmull(MAIN_CTRL,true,40);
const mainTiles=resample(mainDense,36,true);
const tiles=mainTiles.slice();
const PATHS=[Array.from({length:36},(_,i)=>i).concat(0)];
BRANCHES.forEach(([f,r,[ix,iz],s,n])=>{
 const A=mainTiles[f],B=mainTiles[r],lerp=t=>[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t];
 let ctrl;
 if(s){const dx=B[0]-A[0],dz=B[1]-A[1],l=Math.hypot(dx,dz),px=-dz/l,pz=dx/l,amp=s;ctrl=[A,[lerp(.25)[0]+px*amp,lerp(.25)[1]+pz*amp],lerp(.5),[lerp(.75)[0]-px*amp,lerp(.75)[1]-pz*amp],B]}
 else ctrl=[A,[lerp(.2)[0]+ix*.75,lerp(.2)[1]+iz*.75],[lerp(.5)[0]+ix,lerp(.5)[1]+iz],[lerp(.8)[0]+ix*.75,lerp(.8)[1]+iz*.75],B];
 const pts=resample(catmull(ctrl,false,40),n+2,false),ids=[f];
 for(let k=1;k<=n;k++){ids.push(tiles.length);tiles.push(pts[k])}ids.push(r);PATHS.push(ids);
});
export const TILE_POS=tiles;
export const COORDS=tiles.map(([x,z])=>[+(x/BW*100).toFixed(3),+(z/BH*100).toFixed(3)]);
export {PATHS};
export const ROADS=[catmull(mainTiles,true,10),...PATHS.slice(1).map(ids=>catmull(ids.map(i=>tiles[i]),false,10))];
/** Caselle coperte dal Tunnel degli Squali (anello principale, lato nord). */
export const TUNNEL=[18,26];

// ---------- fondale: dune di sabbia, scogliera a nord, fossa abissale a sud ----------
const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export function terrace(x,z){
 let h=.38*Math.sin(x*.13+z*.05)+.32*Math.sin(x*.04-z*.11)+.2*Math.sin(x*.31+1.7)*Math.cos(z*.23);
 if(z<-3)h+=Math.pow((-3-z)*.42,1.25)*(.8+.3*Math.sin(x*.07)+.15*Math.sin(x*.31));
 if(z>97)h-=Math.pow((z-97)*.35,1.2);
 if(x<-5)h+=Math.pow((-5-x)*.32,1.2)*(.7+.3*Math.sin(z*.1));
 if(x>186)h+=Math.pow((x-186)*.32,1.2)*(.7+.3*Math.sin(z*.13));
 // conca della Grotta delle Meduse
 const g=Math.hypot((x-GROTTO.x)/12,(z-GROTTO.z)/8);if(g<1.3)h-=1.1*(1-sstep(.4,1.3,g));
 return h;
}
export const WALLS=[];
export const START_ZONE={x:162,z:82,r:5.2};
export const WRECK={x:93,z:31,len:24,ang:-.12};
export const GROTTO={x:141,z:6};
export const REEF={x:88,z:72};
export const BAIT={x:86,z:3};
export const KELP=[{x:8,z:40,r:16},{x:28,z:92,r:12},{x:178,z:70,r:11},{x:60,z:-6,r:10}];

export function buildField(res=.5){return makeField({roads:ROADS,terrace},res)}

/** Punti del centro del tunnel (sulla strada principale), dalla metà tra 17 e 18 alla metà tra 26 e 27. */
export function tunnelSpan(roadPts){
 const near=p=>{let bi=0,bd=1e9;roadPts.forEach((q,i)=>{let d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<bd){bd=d;bi=i}});return bi};
 const mid=(a,b)=>[(tiles[a][0]+tiles[b][0])/2,(tiles[a][1]+tiles[b][1])/2];
 return [near(mid(TUNNEL[0]-1,TUNNEL[0])),near(mid(TUNNEL[1],TUNNEL[1]+1))];
}

// ---------- disegno 2D (anteprima nella lobby) ----------
export function aquariumArt(){
 const f=n=>(n*10).toFixed(1),line=pts=>pts.map((p,i)=>(i?'L':'M')+f(p[0])+' '+f(p[1])).join('');
 const roads=ROADS.map((r,k)=>`<path d="${line(r)}" fill="none" stroke="#1f5d73" stroke-width="${k?62:70}" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="${line(r)}" fill="none" stroke="#e8dcc0" stroke-width="${k?48:56}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
 const tun=ROADS[0].filter(p=>{let a=tiles[TUNNEL[0]-1],b=tiles[TUNNEL[1]+1];return p[1]<32&&p[0]>a[0]-2&&p[0]<b[0]+2});
 let deco='',s=23;const col=['#ff6f91','#ffb347','#ffd166','#c77dff','#4dd4ac'];
 for(let k=0;k<190;k++){s=(s*9301+49297)%233280;let x=(s%1800)/10;s=(s*9301+49297)%233280;let z=(s%900)/10;if(ROADS.some(r=>r.some(p=>Math.hypot(p[0]-x,p[1]-z)<5.5))||Math.hypot(x-START_ZONE.x,z-START_ZONE.z)<8)continue;
  let kelp=KELP.some(q=>Math.hypot(x-q.x,z-q.z)<q.r);deco+=kelp?`<path d="M${f(x)} ${f(z)+14}q-8 -18 0 -34q8 -16 0 -30" stroke="#4f8f3a" stroke-width="7" fill="none" stroke-linecap="round"/>`:`<circle cx="${f(x)}" cy="${f(z)}" r="${8+(s%10)}" fill="${col[s%5]}" opacity=".85"/>`}
 let fish='';for(let k=0;k<26;k++){s=(s*9301+49297)%233280;let x=(s%1700)/10+5;s=(s*9301+49297)%233280;let z=(s%850)/10+3;fish+=`<path d="M${f(x)} ${f(z)}l-22 -9v18z" fill="#ffd166" opacity=".8"/><ellipse cx="${f(x)+12}" cy="${f(z)}" rx="16" ry="8" fill="#ffd166" opacity=".8"/>`}
 const w=WRECK,ca=Math.cos(w.ang),sa=Math.sin(w.ang),hl=w.len/2;
 return `<svg class="city-art city-xl-art aquarium-xl-art" viewBox="0 0 1800 900" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="aqSand" cx=".5" cy=".55" r=".7"><stop stop-color="#e4d3a6"/><stop offset=".7" stop-color="#9cc3c0"/><stop offset="1" stop-color="#2f7f9c"/></radialGradient></defs>
<rect width="1800" height="900" fill="url(#aqSand)"/>
<path d="M0 0H1800V60Q1400 10 900 30T0 50Z" fill="#567a86"/>
<ellipse cx="${f(GROTTO.x)}" cy="${f(GROTTO.z)}" rx="140" ry="90" fill="#3f5e74"/>
${deco}
<path d="M${f(w.x-ca*hl)} ${f(w.z-sa*hl)}L${f(w.x+ca*hl*.75)} ${f(w.z+sa*hl*.75)}L${f(w.x+ca*hl)} ${f(w.z+sa*hl)}" stroke="#6b4a32" stroke-width="64" stroke-linecap="round" fill="none"/>
${roads}
<path d="${line(tun)}" fill="none" stroke="#bff2ff" stroke-width="96" stroke-linecap="round" opacity=".45"/><path d="${line(tun)}" fill="none" stroke="#ffffff" stroke-width="6" stroke-dasharray="4 26" opacity=".9"/>
${fish}
<text x="${f(tun[tun.length>>1][0])}" y="${f(tun[tun.length>>1][1])-60}" font-size="40" font-weight="900" text-anchor="middle" fill="#0b3a52">🦈 TUNNEL DEGLI SQUALI</text>
<circle cx="${f(START_ZONE.x)}" cy="${f(START_ZONE.z)}" r="${f(START_ZONE.r)}" fill="#e6f7ff" stroke="#3fb5d9" stroke-width="10"/><text x="${f(START_ZONE.x)}" y="${f(START_ZONE.z)+12}" font-size="34" font-weight="900" text-anchor="middle" fill="#08446a">D12</text>
</svg>`;
}
