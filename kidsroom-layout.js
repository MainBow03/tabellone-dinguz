// Star Party — Cameretta Gigante: disegno del tabellone (nessuna dipendenza da three).
// Siamo minuscoli sul pavimento di una cameretta per bambini.
// Stesse unità di Star City XL: x 0…180, z 0…90 (1 unità = 10 px della mappa 1800×900, circa 1,5 cm nella stanza).
// L'ordine delle caselle è quello delle regole: anello di 36 + viali da 8, 9 e 5 caselle.
import {catmull,resample,makeField} from './city-xl-layout.js?v=4';

export const BW=180,BH=90;
export const LEVELS=[0,0];
export const ZONE_TOP=0;
export const SEA_LEVEL=null;

// stanza: pareti (rivolte verso l'interno), letto contro la parete nord, tappeto rotondo al centro
export const ROOM={x0:-34,x1:214,z0:-50,z1:140,h:150};
export const BED={x0:12,x1:122,z0:-48,z1:10,clear:15,top:27};
export const RUG={x:92,z:48,rx:78,rz:46};
export const CASTLE={x:92,z:46};
export const TRACK={x:186,z:44};
export const TRAIN={x:22,z:92,rx:22,rz:10};
export const TEDDY={x:4,z:44};
export const SHELF={x:170,z:-36};
export const DESK={x:206,z:96};
export const START_ZONE={x:160,z:86,r:5.2};

// anello principale: ellisse con il lato nord più dritto (lì accanto c'è il letto)
const A0=40*Math.PI/180;
const MAIN_CTRL=Array.from({length:18},(_,k)=>{const a=A0+k/18*Math.PI*2,w=1+.05*Math.sin(a*3+.8);let x=91+68*Math.cos(a)*w,z=49+33*Math.sin(a)*w;if(z<22)z=22-(22-z)*.6;return [x,z]});
// viali: bivio, arrivo, controlli intermedi, caselle
const BRANCHES=[
 [17,26,[[36,6],[64,2],[96,4]],10],   // Sotto il letto
 [6,27,[[82,62],[94,46],[110,36]],8], // Castello di Cubi (attraversa il tappeto)
 [30,35,[[172,32],[178,50],[170,64]],7] // Pista delle macchinine
];

const mainDense=catmull(MAIN_CTRL,true,40);
const mainTiles=resample(mainDense,36,true);
const tiles=mainTiles.slice();
const PATHS=[Array.from({length:36},(_,i)=>i).concat(0)];
BRANCHES.forEach(([f,r,mid,n])=>{
 const ctrl=[mainTiles[f],...mid,mainTiles[r]];
 const pts=resample(catmull(ctrl,false,40),n+2,false),ids=[f];
 for(let k=1;k<=n;k++){ids.push(tiles.length);tiles.push(pts[k])}ids.push(r);PATHS.push(ids);
});
export const TILE_POS=tiles;
export const COORDS=tiles.map(([x,z])=>[+(x/BW*100).toFixed(3),+(z/BH*100).toFixed(3)]);
export {PATHS};
export const ROADS=[catmull(mainTiles,true,10),...PATHS.slice(1).map(ids=>catmull(ids.map(i=>tiles[i]),false,10))];

// pavimento piatto: il tappeto è appena rialzato
const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export const rugK=(x,z)=>Math.hypot((x-RUG.x)/RUG.rx,(z-RUG.z)/RUG.rz);
export function terrace(x,z){return .32*(1-sstep(.985,1.005,rugK(x,z)))}
export const WALLS=[];

export function buildField(res=.5){return makeField({roads:ROADS,terrace},res)}

// ---------- disegno 2D (anteprima nella lobby) ----------
export function kidsroomArt(){
 const f=n=>(n*10).toFixed(1),line=pts=>pts.map((p,i)=>(i?'L':'M')+f(p[0])+' '+f(p[1])).join('');
 const roads=ROADS.map((r,k)=>`<path d="${line(r)}" fill="none" stroke="#3b3f4a" stroke-width="${k?62:70}" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="${line(r)}" fill="none" stroke="#5d6270" stroke-width="${k?48:56}" stroke-linecap="round" stroke-linejoin="round"/><path d="${line(r)}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="18 18"/>`).join('');
 const rug=['#ff6f91','#ffb347','#ffd166','#7ad37a','#5ab8f0','#a98bf0'].map((c,i)=>`<ellipse cx="${f(RUG.x)}" cy="${f(RUG.z)}" rx="${f(RUG.rx*(1-i*.15))}" ry="${f(RUG.rz*(1-i*.15))}" fill="${c}" opacity=".85"/>`).join('');
 let planks='';for(let z=0;z<900;z+=36)planks+=`<path d="M0 ${z}H1800" stroke="#b07a48" stroke-width="3" opacity=".5"/>`;
 let toys='',s=11;const col=['#ff5470','#ffb347','#ffd166','#4dd4ac','#5ab8f0','#c77dff'];
 for(let k=0;k<90;k++){s=(s*9301+49297)%233280;let x=(s%1800)/10;s=(s*9301+49297)%233280;let z=(s%900)/10;if(ROADS.some(r=>r.some(p=>Math.hypot(p[0]-x,p[1]-z)<5.5))||Math.hypot(x-START_ZONE.x,z-START_ZONE.z)<8||z<BED.z1+2&&x>BED.x0&&x<BED.x1)continue;
  toys+=k%3?`<rect x="${f(x)-14}" y="${f(z)-14}" width="28" height="28" rx="4" fill="${col[s%6]}" transform="rotate(${s%90} ${f(x)} ${f(z)})"/>`:`<rect x="${f(x)-40}" y="${f(z)-6}" width="80" height="12" rx="6" fill="${col[s%6]}" transform="rotate(${s%180} ${f(x)} ${f(z)})"/>`}
 return `<svg class="city-art city-xl-art kidsroom-xl-art" viewBox="0 0 1800 900" preserveAspectRatio="none" aria-hidden="true">
<rect width="1800" height="900" fill="#d9a66e"/>${planks}
${rug}
<rect x="${f(BED.x0)}" y="0" width="${f(BED.x1-BED.x0)}" height="${f(BED.z1)}" fill="#7fb3e8" opacity=".6"/>
<rect x="${f(CASTLE.x)-70}" y="${f(CASTLE.z)-50}" width="140" height="100" fill="#e8c27a" opacity=".55" rx="10"/>
${toys}
${roads}
<rect x="${f(BED.x0)+10}" y="6" width="120" height="${f(BED.z1)-12}" rx="18" fill="#ffffff" opacity=".85"/><text x="${f(BED.x0)+70}" y="${f(BED.z1/2)+10}" font-size="30" text-anchor="middle">🛏️</text>
<circle cx="${f(START_ZONE.x)}" cy="${f(START_ZONE.z)}" r="${f(START_ZONE.r)}" fill="#fff6dc" stroke="#ff8fb1" stroke-width="10"/><text x="${f(START_ZONE.x)}" y="${f(START_ZONE.z)+12}" font-size="34" font-weight="900" text-anchor="middle" fill="#7a4a12">D12</text>
</svg>`;
}
