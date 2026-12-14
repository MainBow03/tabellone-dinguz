// Star Party — Alberi Zzzz: disegno del tabellone (nessuna dipendenza da three).
// Stesse unità di Star City XL: x 0…180, z 0…90 (1 unità = 10 px della mappa 1800×900).
// L'ordine delle caselle è quello delle regole: anello di 34 + viali da 10, 5, 6 e 4 caselle.
import {catmull,resample,makeField} from './city-xl-layout.js?v=3';

export const BW=180,BH=90;
export const LEVELS=[0,3.4];
export const ZONE_TOP=0;
export const SEA_LEVEL=null;
export const LAKE_LEVEL=-.9;

// anello principale: ellisse irregolare, partenza in basso a destra, senso orario sullo schermo
const A0=42.4*Math.PI/180;
const MAIN_CTRL=Array.from({length:17},(_,k)=>{const a=A0+k/17*Math.PI*2,w=1+.07*Math.sin(a*3+.5)+.04*Math.sin(a*5+1.2);return [90+66*Math.cos(a)*w,47+33*Math.sin(a)*w]});
// viali: bivio, arrivo, spinta (il viale centrale fa una S)
const BRANCHES=[[6,20,[0,0],1],[11,17,[17,0]],[25,31,[-17,0]],[3,33,[9,14]]];

const mainDense=catmull(MAIN_CTRL,true,40);
const mainTiles=resample(mainDense,34,true);
const tiles=mainTiles.slice();
const PATHS=[Array.from({length:34},(_,i)=>i).concat(0)];
const NB=[10,5,6,4];
BRANCHES.forEach(([f,r,[ix,iz],s],bi)=>{
 const A=mainTiles[f],B=mainTiles[r],n=NB[bi],lerp=t=>[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t];
 let ctrl;
 if(s){const dx=B[0]-A[0],dz=B[1]-A[1],l=Math.hypot(dx,dz),px=-dz/l,pz=dx/l,amp=13;ctrl=[A,[lerp(.25)[0]+px*amp,lerp(.25)[1]+pz*amp],lerp(.5),[lerp(.75)[0]-px*amp,lerp(.75)[1]-pz*amp],B]}
 else ctrl=[A,[lerp(.2)[0]+ix*.75,lerp(.2)[1]+iz*.75],[lerp(.5)[0]+ix,lerp(.5)[1]+iz],[lerp(.8)[0]+ix*.75,lerp(.8)[1]+iz*.75],B];
 const pts=resample(catmull(ctrl,false,40),n+2,false),ids=[f];
 for(let k=1;k<=n;k++){ids.push(tiles.length);tiles.push(pts[k])}ids.push(r);PATHS.push(ids);
});
export const TILE_POS=tiles;
export const COORDS=tiles.map(([x,z])=>[+(x/BW*100).toFixed(3),+(z/BH*100).toFixed(3)]);
export {PATHS};
export const ROADS=[catmull(mainTiles,true,10),...PATHS.slice(1).map(ids=>catmull(ids.map(i=>tiles[i]),false,10))];
export const VINES=[4,20];

// ---------- terreno: sottobosco ondulato, terrazza della Luna a nord, lago a sud-ovest ----------
const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export const moonEdge=x=>25+2.5*Math.sin(x*.07+1)+1.5*Math.sin(x*.17);
export const LAKE={x:30,z:88,rx:22,rz:9};
export const POND={x:118,z:52,rx:6.5,rz:4.2};
export function terrace(x,z){
 let h=.55*Math.sin(x*.11+z*.07)+.45*Math.sin(x*.05-z*.13)+.3*Math.sin(x*.23+1.7)*Math.cos(z*.19);
 // terrazza della Luna: scarpata di roccia muschiosa
 const ends=sstep(18,32,x)*sstep(176,160,x);
 h+=LEVELS[1]*sstep(-.8,1.6,moonEdge(x)-z)*ends;
 if(z<-6)h+=Math.pow((-6-z)*.35,1.2)*(.8+.3*Math.sin(x*.06));
 const lk=Math.hypot((x-LAKE.x)/LAKE.rx,(z-LAKE.z)/LAKE.rz);if(lk<1.25)h=Math.min(h,LAKE_LEVEL-2.2+(h-LAKE_LEVEL+2.2)*sstep(.75,1.25,lk));
 const pd=Math.hypot((x-POND.x)/POND.rx,(z-POND.z)/POND.rz);if(pd<1.35)h=Math.min(h,LAKE_LEVEL-1.6+(h-LAKE_LEVEL+1.6)*sstep(.8,1.35,pd));
 return h;
}
export const WALLS=[];
export const START_ZONE={x:162,z:80,r:5.2};
// alberi giganti addormentati (posizione, raggio del tronco, altezza)
export const GIANTS=[{x:39,z:47,r:4.2,h:42,face:1},{x:106,z:69,r:4,h:40,face:1},{x:90,z:-16,r:5.4,h:58,face:1},{x:-6,z:30,r:4.6,h:46},{x:190,z:54,r:4.8,h:50},{x:98,z:100,r:4.2,h:42,face:1},{x:150,z:-12,r:4.4,h:46},{x:20,z:-8,r:4,h:40}];
export const MOON_SHRINE={x:104,z:1};
export const OWL_VILLAGE={x:136,z:60};

export function buildField(res=.5){return makeField({roads:ROADS,terrace},res)}

// ---------- disegno 2D (anteprima nella lobby) ----------
export function sleepyXLArt(){
 const f=n=>(n*10).toFixed(1),line=pts=>pts.map((p,i)=>(i?'L':'M')+f(p[0])+' '+f(p[1])).join('');
 let moon='M'+f(-2)+' '+f(-2);for(let x=-2;x<=182;x+=3)moon+='L'+f(x)+' '+f(Math.min(moonEdge(x),x<20||x>170?-2:moonEdge(x)));moon+='L'+f(182)+' '+f(-2)+'Z';
 const roads=ROADS.map((r,k)=>`<path d="${line(r)}" fill="none" stroke="#2c3a52" stroke-width="${k?62:70}" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/><path d="${line(r)}" fill="none" stroke="#b9ab94" stroke-width="${k?48:56}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
 let trees='',s=11;for(let k=0;k<160;k++){s=(s*9301+49297)%233280;let x=(s%1800)/10;s=(s*9301+49297)%233280;let z=(s%900)/10;if(ROADS.some(r=>r.some(p=>Math.hypot(p[0]-x,p[1]-z)<6)))continue;trees+=`<circle cx="${f(x)}" cy="${f(z)}" r="${18+(s%14)}" fill="${['#24554a','#2e6656','#1f4a44'][s%3]}"/>`}
 const giants=GIANTS.filter(g=>g.x>-2&&g.x<182&&g.z>-2&&g.z<92).map(g=>`<circle cx="${f(g.x)}" cy="${f(g.z)}" r="${f(g.r*2.6)}" fill="#1c3f3b"/><circle cx="${f(g.x)}" cy="${f(g.z)}" r="${f(g.r)}" fill="#7a5a48" stroke="#4a3328" stroke-width="8"/>`).join('');
 return `<svg class="city-art city-xl-art sleepy-xl-art" viewBox="0 0 1800 900" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="zzGlow"><stop stop-color="#7fe8ff" stop-opacity=".55"/><stop offset="1" stop-color="#7fe8ff" stop-opacity="0"/></radialGradient></defs>
<rect width="1800" height="900" fill="#2f5a4c"/><path d="${moon}" fill="#3e6b5a" stroke="#6b7f86" stroke-width="12"/>
<ellipse cx="${f(LAKE.x)}" cy="${f(LAKE.z)}" rx="${f(LAKE.rx)}" ry="${f(LAKE.rz)}" fill="#2a4f86"/><ellipse cx="${f(POND.x)}" cy="${f(POND.z)}" rx="${f(POND.rx)}" ry="${f(POND.rz)}" fill="#2a4f86"/>
${trees}${giants}${roads}
<circle cx="${f(START_ZONE.x)}" cy="${f(START_ZONE.z)}" r="${f(START_ZONE.r)}" fill="#e9e0ff" stroke="#9b85e0" stroke-width="10"/><text x="${f(START_ZONE.x)}" y="${f(START_ZONE.z)+12}" font-size="34" font-weight="900" text-anchor="middle" fill="#3b2a7a">D12</text>
</svg>`;
}
