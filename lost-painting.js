/* Il quadro scomparso — deterministic illustrated memory scenes.
   No live position stream: one validated answer per round and player. */
export const PAINTING_LOOK=[8000,7000,6000,5500,11000];
export const PAINTING_BUILD=[18000,21000,24000,27000,30000];
export const PAINTING_REVIEW=4500,PAINTING_INTRO=6500,PAINTING_GRACE=3000;
export const PAINTING_MS=PAINTING_LOOK.reduce((a,b)=>a+b,0)+PAINTING_BUILD.reduce((a,b)=>a+b,0)+PAINTING_REVIEW*5;
const colors={red:'#e96a68',gold:'#ffd36d',blue:'#6ca9e9',green:'#71bc84',pink:'#ef98b2',purple:'#ac94e3',orange:'#f2a063',teal:'#55c9c1',cream:'#fff0c8',brown:'#ba8b64',white:'#f7f5eb',navy:'#5c6e9e'};
const cn={red:'rosso',gold:'giallo',blue:'blu',green:'verde',pink:'rosa',purple:'viola',orange:'arancione',teal:'turchese',cream:'crema',brown:'marrone',white:'bianco',navy:'indaco'};
const names={sun:'Sole',cloud:'Nuvola',bird:'Uccellino',kite:'Aquilone',balloon:'Palloncino',tree:'Albero',pine:'Abete',flower:'Fiore',bench:'Panchina',basket:'Cestino',book:'Libro',cup:'Tazza',cat:'Gatto',dog:'Cagnolino',lamp:'Lampione',bicycle:'Bicicletta',boat:'Barchetta',sail:'Barca a vela',lighthouse:'Faro',palm:'Palma',umbrella:'Ombrellone',bucket:'Secchiello',shell:'Conchiglia',crab:'Granchio',fish:'Pesce',jelly:'Medusa',turtle:'Tartaruga',coral:'Corallo',starfish:'Stella marina',anchor:'Ancora',planet:'Pianeta',moon:'Luna',star:'Stella',rocket:'Razzo',satellite:'Satellite',ufo:'Disco volante',comet:'Cometa',cake:'Torta',cupcake:'Cupcake',bread:'Pagnotta',cookie:'Biscotto',jar:'Barattolo',teapot:'Teiera',bottle:'Bottiglia',clock:'Orologio',vase:'Vaso',gift:'Pacco regalo',pencil:'Matita',globe:'Mappamondo',train:'Trenino',case:'Valigia',sign:'Cartello',tent:'Tendone',wheel:'Ruota panoramica',flag:'Bandierina',ticket:'Biglietto',camera:'Macchina fotografica',laptop:'Computer',cushion:'Cuscino',plant:'Pianta',donut:'Ciambella',pretzel:'Pretzel',hat:'Cappello'};
const choice=(type,color)=>({type,color,label:names[type]+' · '+cn[color]});
const C=(...pairs)=>pairs.map(([t,c])=>choice(t,c));
const S=(x,y,size,label,...pairs)=>({x,y,size,label,choices:C(...pairs)});
const mixSeed=seed=>{let x=seed>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0};
const rng=seed=>{seed=mixSeed(seed);return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}};
function shuffled(a,seed){a=a.slice();let f=rng(seed>>>0);for(let i=a.length-1;i>0;i--){let j=Math.floor(f()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const scenes=[
 {title:'Picnic nel parco',subtitle:'Una tranquilla domenica tra alberi e aquiloni',kind:'park',slots:[
 S(110,72,86,'Cielo a sinistra',['sun','gold'],['cloud','pink'],['cloud','white']),
 S(558,84,86,'Cielo a destra',['kite','red'],['kite','blue'],['balloon','purple']),
 S(104,238,140,'Grande albero',['tree','green'],['pine','teal'],['tree','orange']),
 S(600,249,110,'Albero vicino al sentiero',['pine','green'],['tree','purple'],['tree','green']),
 S(342,222,128,'Panchina',['bench','brown'],['bench','blue'],['bench','red']),
 S(187,342,83,'Prato a sinistra',['basket','brown'],['basket','pink'],['book','blue']),
 S(380,350,85,'Coperta da picnic',['cup','teal'],['cake','pink'],['teapot','cream']),
 S(555,353,80,'Amico sul prato',['cat','orange'],['dog','brown'],['cat','purple'])]},
 {title:'Cartolina dal porto',subtitle:'Una giornata di vacanza sul mare',kind:'harbor',slots:[
 S(98,78,88,'Cielo',['sun','gold'],['cloud','white'],['cloud','pink']),
 S(540,115,75,'Sopra le onde',['bird','white'],['kite','red'],['bird','navy']),
 S(112,222,145,'Scogliera',['lighthouse','red'],['lighthouse','blue'],['lighthouse','gold']),
 S(362,225,112,'Barca al largo',['sail','red'],['boat','blue'],['sail','teal']),
 S(625,263,128,'Palma sulla spiaggia',['palm','green'],['palm','teal'],['palm','orange']),
 S(148,350,103,'Ombra sulla sabbia',['umbrella','purple'],['umbrella','red'],['umbrella','blue']),
 S(375,360,67,'Giochi sulla spiaggia',['bucket','gold'],['bucket','blue'],['shell','pink']),
 S(524,374,73,'Vicino alla riva',['crab','red'],['starfish','orange'],['shell','purple'])]},
 {title:'Viaggio fra le stelle',subtitle:'Un piccolo osservatorio nella galassia',kind:'space',slots:[
 S(100,91,105,'Astro a sinistra',['planet','purple'],['moon','gold'],['planet','teal']),
 S(346,72,65,'Luce in alto',['star','gold'],['comet','blue'],['star','pink']),
 S(599,108,103,'Astro a destra',['planet','orange'],['planet','blue'],['moon','cream']),
 S(172,218,87,'Esploratore in orbita',['satellite','teal'],['ufo','pink'],['satellite','gold']),
 S(433,216,132,'Veicolo centrale',['rocket','red'],['rocket','blue'],['ufo','green']),
 S(94,360,74,'Sul suolo lunare',['flag','red'],['flag','purple'],['flag','teal']),
 S(324,352,82,'Equipaggiamento',['case','blue'],['camera','gold'],['globe','teal']),
 S(592,350,90,'Vicino ai crateri',['star','gold'],['planet','pink'],['star','blue'])]},
 {title:'La pasticceria delle meraviglie',subtitle:'Una vetrina pronta per la colazione',kind:'bakery',slots:[
 S(100,72,78,'Parete a sinistra',['clock','blue'],['clock','red'],['clock','gold']),
 S(595,73,70,'Mensola a destra',['jar','purple'],['jar','green'],['bottle','pink']),
 S(112,205,105,'Primo dolce',['cake','pink'],['cake','cream'],['cake','purple']),
 S(288,207,100,'Secondo dolce',['cupcake','teal'],['donut','pink'],['cupcake','gold']),
 S(464,207,100,'Terzo dolce',['bread','brown'],['pretzel','orange'],['cookie','gold']),
 S(138,351,90,'Bevanda sul bancone',['teapot','blue'],['teapot','red'],['bottle','teal']),
 S(354,348,85,'Merenda sul piatto',['cookie','brown'],['donut','purple'],['cupcake','pink']),
 S(578,351,92,'Tazza del cliente',['cup','gold'],['cup','green'],['cup','pink'])]},
 {title:'Lo studio dell’esploratore',subtitle:'Una scrivania piena di piccoli tesori',kind:'study',slots:[
 S(115,79,80,'Sopra la scrivania',['clock','gold'],['clock','blue'],['clock','green']),
 S(565,100,100,'Mensola',['globe','teal'],['vase','purple'],['plant','green']),
 S(100,225,112,'Angolo della scrivania',['lamp','gold'],['lamp','blue'],['lamp','pink']),
 S(320,218,135,'Al centro della scrivania',['laptop','navy'],['book','red'],['book','teal']),
 S(593,224,98,'Soprammobile',['plant','green'],['vase','pink'],['globe','blue']),
 S(120,352,80,'Quaderno',['book','purple'],['book','gold'],['book','blue']),
 S(344,352,75,'Oggetto da lavoro',['pencil','red'],['camera','blue'],['pencil','green']),
 S(570,352,83,'Pausa di studio',['cup','teal'],['cup','pink'],['teapot','cream'])]},
 {title:'Il giardino degli abissi',subtitle:'Una barriera corallina piena di vita',kind:'ocean',slots:[
 S(116,90,100,'Superficie a sinistra',['fish','gold'],['fish','teal'],['jelly','pink']),
 S(574,86,92,'Superficie a destra',['jelly','purple'],['fish','orange'],['fish','blue']),
 S(124,239,112,'Tra le alghe',['turtle','green'],['fish','pink'],['turtle','teal']),
 S(362,182,117,'Nuotatore centrale',['fish','red'],['turtle','green'],['jelly','blue']),
 S(585,243,108,'Corallo a destra',['coral','purple'],['coral','orange'],['coral','red']),
 S(109,362,105,'Fondale sinistro',['coral','pink'],['coral','teal'],['coral','gold']),
 S(350,365,84,'Tesoro sul fondale',['anchor','navy'],['shell','pink'],['starfish','orange']),
 S(575,366,82,'Sabbia a destra',['crab','red'],['shell','purple'],['starfish','gold'])]},
 {title:'Il treno delle vacanze',subtitle:'La stazione prima della partenza',kind:'station',slots:[
 S(120,80,85,'Orologio della stazione',['clock','navy'],['clock','red'],['clock','gold']),
 S(545,78,93,'Destinazione',['sign','green'],['sign','blue'],['sign','red']),
 S(118,218,120,'Trenino a sinistra',['train','red'],['train','blue'],['train','green']),
 S(337,215,132,'Locomotiva centrale',['train','gold'],['train','teal'],['train','purple']),
 S(593,221,100,'Zona di attesa',['bench','brown'],['bench','blue'],['bench','green']),
 S(110,354,89,'Bagaglio a sinistra',['case','brown'],['case','pink'],['case','blue']),
 S(352,350,78,'Viaggiatore',['cat','orange'],['dog','cream'],['dog','brown']),
 S(583,355,78,'Sul marciapiede',['ticket','gold'],['gift','teal'],['case','purple'])]},
 {title:'Una sera al luna park',subtitle:'Giostre e colori sotto il cielo della festa',kind:'fair',slots:[
 S(104,75,83,'Cielo a sinistra',['moon','gold'],['star','cream'],['cloud','pink']),
 S(554,83,74,'Cielo a destra',['balloon','pink'],['balloon','blue'],['kite','gold']),
 S(125,227,150,'Giostra a sinistra',['wheel','purple'],['wheel','teal'],['wheel','red']),
 S(365,213,147,'Tendone centrale',['tent','red'],['tent','blue'],['tent','purple']),
 S(610,245,106,'Ingresso a destra',['sign','gold'],['lamp','pink'],['sign','teal']),
 S(118,357,85,'Premio a sinistra',['gift','pink'],['gift','blue'],['gift','gold']),
 S(356,356,80,'Merenda della festa',['donut','pink'],['cupcake','gold'],['cookie','brown']),
 S(578,359,78,'Souvenir',['balloon','orange'],['hat','purple'],['camera','teal'])]}
];
function escape(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const fill=(t,c)=>'<g fill="'+c+'">'+t+'</g>';
function glyph(item){
 if(!item)return '';
 let c=colors[item.color]||'#e3d3ad',light='#fff4d8',dark='#30475d',t='';
 switch(item.type){
 case 'sun': t='<g stroke="'+c+'" stroke-width="5">'+Array.from({length:8},(_,i)=>'<path d="M0 -34V-44" transform="rotate('+i*45+')"/>').join('')+'</g><circle r="28" fill="'+c+'"/><path d="M-12 -4q12 16 24 0" fill="none" stroke="#af7949"/>';break;
 case 'cloud':t='<path d="M-45 16Q-52 -5 -28 -11Q-29 -35 -6 -32Q12 -44 26 -18Q49 -17 45 8Q46 21 29 22H-31Q-43 22 -45 16Z" fill="'+c+'"/>';break;
 case 'bird':t='<path d="M-43 9Q-25 -26 -4 -7Q13 -37 39 -12L16 2Q26 10 8 15Q-7 32 -23 16Z" fill="'+c+'"/><circle cx="18" cy="-7" r="3" fill="'+dark+'"/><path d="m31 -5 15 3 -15 5" fill="#f3b35f"/>';break;
 case 'kite':t='<path d="M0 -46 32 -6 0 34 -32 -6Z" fill="'+c+'"/><path d="M0 -46V34M-32 -6H32" fill="none" stroke="'+light+'"/><path d="M0 34Q-18 40 -7 47T-15 58" fill="none" stroke="'+dark+'"/>';break;
 case 'balloon':t='<ellipse cy="-8" rx="29" ry="36" fill="'+c+'"/><ellipse cx="-11" cy="-21" rx="6" ry="12" fill="#ffffff77" stroke="none"/><path d="M0 27 -6 35H6ZM0 35Q15 43 -2 50" fill="'+c+'"/>';break;
 case 'tree':t='<path d="M-9 47 -5 -12H7L12 47Z" fill="#987252"/><circle cx="-19" cy="-8" r="25" fill="'+c+'"/><circle cx="18" cy="-10" r="26" fill="'+c+'"/><circle cy="-29" r="29" fill="'+c+'"/><circle cx="-13" cy="-28" r="8" fill="#ffffff22" stroke="none"/>';break;
 case 'pine':t='<rect x="-7" y="24" width="14" height="22" rx="3" fill="#9c7658"/><path d="M0 -49 -29 -9H-17L-40 29H40L17 -9H29Z" fill="'+c+'"/><path d="M-16 0 0 -21 16 0" fill="none" stroke="#ffffff55"/>';break;
 case 'flower':t='<path d="M0 7V45M0 35Q-20 12 -23 29Q-9 40 0 35" fill="#70ad69" stroke="#3b7856"/>'+Array.from({length:5},(_,i)=>'<ellipse cy="-26" rx="13" ry="21" fill="'+c+'" transform="rotate('+i*72+')"/>').join('')+'<circle r="13" fill="#ffd46a"/>';break;
 case 'bench':t='<path d="M-37 20V43M35 20V43M-35 -22V25M35 -22V25" stroke="'+dark+'" stroke-width="6"/><rect x="-45" y="-25" width="90" height="28" rx="4" fill="'+c+'"/><path d="M-42 -12H42" stroke="#ffffff66"/><rect x="-46" y="13" width="92" height="14" rx="4" fill="'+c+'"/>';break;
 case 'basket':t='<path d="M-23 -7Q-26 -45 0 -44Q26 -43 23 -7" fill="none" stroke="#96704d" stroke-width="6"/><path d="M-43 -9H43L30 37H-30Z" fill="'+c+'"/><path d="M-34 5H34M-31 17H31M-23 -8V31M0 -8V35M23 -8V31" stroke="#96704d" fill="none"/><path d="M-31 -8Q-15 -28 0 -8Q19 -28 32 -8" fill="#fff0cf"/>';break;
 case 'book':t='<path d="M-42 -31Q-15 -40 0 -25Q15 -40 42 -31V32Q15 23 0 37Q-15 23 -42 32Z" fill="'+c+'"/><path d="M-35 -25Q-12 -29 0 -17Q12 -29 35 -25V25Q12 19 0 30Q-12 19 -35 25Z" fill="'+light+'"/><path d="M0 -17V30M-27 -12 -10 -8M-27 0 -10 4M10 -8 27 -12M10 4 27 0" fill="none" stroke="#ba9976"/>';break;
 case 'cup':t='<path d="M29 -19H37Q54 -19 48 2Q45 13 29 14" stroke="'+c+'" stroke-width="9" fill="none"/><ellipse cy="34" rx="43" ry="8" fill="#ddd2b9"/><path d="M-36 -23H35L27 20Q0 41 -27 20Z" fill="'+c+'"/><ellipse cy="-23" rx="35" ry="10" fill="#f9edcc"/><ellipse cy="-22" rx="25" ry="5" fill="#ad815c"/><path d="M-11 -39Q-18 -49 -11 -55M9 -39Q2 -49 9 -55" stroke="#ffffff99" stroke-width="3" fill="none"/>';break;
 case 'cat':t='<path d="M26 27Q53 24 39 -3" stroke="'+c+'" stroke-width="12" fill="none"/><ellipse cy="20" rx="25" ry="25" fill="'+c+'"/><path d="M-27 -18 -27 -45 -6 -27Q0 -30 6 -27L27 -45V-18Q34 17 0 17Q-34 17 -27 -18Z" fill="'+c+'"/><circle cx="-12" cy="-10" r="3.5" fill="'+dark+'"/><circle cx="12" cy="-10" r="3.5" fill="'+dark+'"/><path d="M-5 1 0 6 5 1Z" fill="#f4a8ae"/><path d="M-25 1 -12 4M25 1 12 4" stroke="#fff1d9"/>';break;
 case 'dog':t='<ellipse cy="21" rx="25" ry="25" fill="'+c+'"/><ellipse cx="-25" cy="-11" rx="13" ry="27" transform="rotate(18 -25 -11)" fill="'+c+'"/><ellipse cx="25" cy="-11" rx="13" ry="27" transform="rotate(-18 25 -11)" fill="'+c+'"/><ellipse cy="-12" rx="28" ry="28" fill="'+c+'"/><ellipse cy="2" rx="17" ry="13" fill="#f6ddb5"/><circle cx="-11" cy="-14" r="4" fill="'+dark+'"/><circle cx="11" cy="-14" r="4" fill="'+dark+'"/><ellipse cy="-1" rx="6" ry="4" fill="'+dark+'"/>';break;
 case 'lamp':t='<path d="M0 -9V41M-22 43H22" stroke="'+dark+'" stroke-width="5"/><path d="M-19 -41H19L32 -7H-32Z" fill="'+c+'"/><ellipse cy="-6" rx="31" ry="5" fill="#fff0ab"/>';break;
 case 'bicycle':t='<circle cx="-30" cy="24" r="21" fill="none" stroke="'+dark+'" stroke-width="5"/><circle cx="30" cy="24" r="21" fill="none" stroke="'+dark+'" stroke-width="5"/><path d="M-30 24 -9 -12 11 24H-30L4 -2H20L30 24M20 -2 16 -22 31 -22M-18 -13H1" stroke="'+c+'" fill="none" stroke-width="6"/>';break;
 case 'boat':t='<path d="M-46 12H46L29 37H-29Z" fill="'+c+'"/><rect x="-20" y="-10" width="40" height="22" rx="4" fill="#f6ead1"/><rect x="-12" y="-5" width="10" height="9" fill="#7fc5e4"/><rect x="4" y="-5" width="10" height="9" fill="#7fc5e4"/><path d="M-3 -10V-27H11" stroke="'+dark+'" fill="none"/>';break;
 case 'sail':t='<path d="M0 -46V24M-45 23H45L29 39H-30Z" fill="'+c+'" stroke="'+dark+'"/><path d="M-4 -43 -39 15H-4Z" fill="'+c+'"/><path d="M4 -28 30 14H4Z" fill="#fff3d4"/>';break;
 case 'lighthouse':t='<path d="M-24 46 -16 -18H16L24 46Z" fill="#f7edd1"/><path d="M-18 -10H18L20 4H-20ZM-22 21H22L23 34H-23Z" fill="'+c+'"/><rect x="-20" y="-30" width="40" height="14" rx="2" fill="#ffe5a0"/><path d="M-27 -30 0 -45 27 -30Z" fill="'+c+'"/><rect x="-6" y="32" width="12" height="14" rx="2" fill="'+dark+'"/>';break;
 case 'palm':t='<path d="M-13 47Q-1 0 -9 -26H1Q18 7 3 47Z" fill="#aa7850"/><path d="M-3 -25Q-49 -56 -49 -9Q-22 -26 -3 -20Q-21 -48 4 -48Q12 -37 -1 -22Q40 -54 49 -20Q23 -23 2 -19Q43 -14 33 12Q18 -11 -3 -18Z" fill="'+c+'"/><circle cx="-6" cy="-17" r="6" fill="#976b4b"/>';break;
 case 'umbrella':t='<path d="M0 -30V45" stroke="#887359" stroke-width="5"/><path d="M-47 -5Q-39 -44 0 -46Q39 -44 47 -5Q34 -14 23 -5Q11 -15 0 -5Q-11 -15 -23 -5Q-34 -14 -47 -5Z" fill="'+c+'"/><path d="M0 -46Q-24 -29 -23 -5M0 -46Q24 -29 23 -5" fill="none" stroke="#fff1c8" stroke-width="2"/>';break;
 case 'bucket':t='<path d="M-28 -18Q-33 -49 0 -49Q33 -49 28 -18" stroke="'+dark+'" stroke-width="4" fill="none"/><path d="M-37 -15H37L26 37H-26Z" fill="'+c+'"/><ellipse cy="-15" rx="37" ry="11" fill="#fff1c4"/><ellipse cy="-14" rx="28" ry="6" fill="#9b7a5a"/>';break;
 case 'shell':t='<path d="M0 37Q-47 20 -43 -12Q-48 -38 -24 -34Q0 -55 24 -34Q48 -38 43 -12Q47 20 0 37Z" fill="'+c+'"/><path d="M0 34 -24 -28M0 34 -38 -8M0 34V-40M0 34 24 -28M0 34 38 -8" stroke="#fff1d8" fill="none"/>';break;
 case 'crab':t='<path d="M-26 8 -40 20 -46 32M-21 17 -27 36M26 8 40 20 46 32M21 17 27 36M-29 -8 -40 -22M29 -8 40 -22" stroke="'+c+'" stroke-width="7" fill="none"/><ellipse cy="7" rx="33" ry="22" fill="'+c+'"/><path d="M-44 -11Q-62 -40 -35 -39L-31 -27 -20 -34Q-16 -13 -44 -11ZM44 -11Q62 -40 35 -39L31 -27 20 -34Q16 -13 44 -11Z" fill="'+c+'"/><circle cx="-13" cy="-4" r="6" fill="#fff"/><circle cx="13" cy="-4" r="6" fill="#fff"/><circle cx="-13" cy="-4" r="2.7" fill="'+dark+'"/><circle cx="13" cy="-4" r="2.7" fill="'+dark+'"/>';break;
 case 'fish':t='<path d="M-23 0 -46 -24V24Z" fill="'+c+'"/><ellipse cx="6" rx="38" ry="25" fill="'+c+'"/><path d="M-7 -22Q-18 0 -7 22M8 -24Q-2 0 8 24" fill="none" stroke="#fff1d8" stroke-width="5"/><circle cx="28" cy="-6" r="7" fill="#fff"/><circle cx="30" cy="-6" r="3.4" fill="'+dark+'"/>';break;
 case 'jelly':t='<path d="M-36 3Q-38 -42 0 -43Q38 -42 36 3Q24 15 12 4Q0 15 -12 4Q-24 15 -36 3Z" fill="'+c+'"/><path d="M-24 7Q-36 27 -20 45M-8 9Q4 29 -10 48M9 9Q20 29 8 44M25 7Q12 28 28 43" stroke="'+c+'" stroke-width="6" fill="none"/><circle cx="-9" cy="-8" r="3" fill="'+dark+'"/><circle cx="9" cy="-8" r="3" fill="'+dark+'"/>';break;
 case 'turtle':t='<ellipse cx="-22" cy="-26" rx="16" ry="9" transform="rotate(30 -22 -26)" fill="'+c+'"/><ellipse cx="-22" cy="26" rx="16" ry="9" transform="rotate(-30 -22 26)" fill="'+c+'"/><ellipse cx="20" cy="-24" rx="16" ry="9" transform="rotate(-30 20 -24)" fill="'+c+'"/><ellipse cx="20" cy="24" rx="16" ry="9" transform="rotate(30 20 24)" fill="'+c+'"/><ellipse cx="35" rx="15" ry="13" fill="'+c+'"/><ellipse cx="-4" rx="35" ry="27" fill="#76995f"/><path d="M-20 -17 -2 -23 18 -8 13 15 -12 20 -25 2Z" fill="'+c+'"/><circle cx="40" cy="-4" r="3" fill="'+dark+'"/>';break;
 case 'coral':t='<path d="M0 44V-19M0 21Q-37 15 -34 -19M-20 11 -21 -34M-34 -19 -45 -32M0 8Q32 -8 29 -36M19 -4 44 -13M0 -10 -12 -42" stroke="'+c+'" stroke-width="12" fill="none" stroke-linecap="round"/>';break;
 case 'starfish':case 'star': t='<path d="M0 -46 12 -15 44 -15 20 7 28 39 0 22 -28 39 -20 7 -44 -15 -12 -15Z" fill="'+c+'"/>'+ (item.type==='starfish'?'<circle cy="-19" r="4" fill="#fff4d4"/><circle cx="19" cy="7" r="3" fill="#fff4d4"/><circle cx="-16" cy="6" r="3" fill="#fff4d4"/>':'<path d="M0 -30 7 -10 25 -10" stroke="#ffffff88" fill="none" stroke-width="3"/>');break;
 case 'anchor':t='<circle cy="-33" r="10" fill="none" stroke="'+c+'" stroke-width="7"/><path d="M0 -23V41M-20 -12H20M-43 5Q-41 41 0 41Q41 41 43 5M-43 5 -48 22M43 5 48 22" fill="none" stroke="'+c+'" stroke-width="8"/>';break;
 case 'planet':t='<circle r="31" fill="'+c+'"/><path d="M-28 -14Q0 1 27 -13M-24 12Q0 24 23 9" stroke="#fff1d888" stroke-width="6" fill="none"/><ellipse rx="47" ry="12" transform="rotate(-23)" fill="none" stroke="#f8d895" stroke-width="6"/>';break;
 case 'moon':t='<path d="M13 -43A44 44 0 1 0 28 34A38 38 0 0 1 13 -43Z" fill="'+c+'"/><circle cx="-18" cy="-5" r="6" fill="#cfad78" stroke="none"/><circle cx="-5" cy="19" r="5" fill="#cfad78" stroke="none"/>';break;
 case 'rocket':t='<path d="M-22 17 -38 35 -35 0 -20 -11M22 17 38 35 35 0 20 -11" fill="'+c+'"/><path d="M-13 29 0 50 13 29" fill="#ffbc5b"/><path d="M0 -48Q32 -20 23 29H-23Q-32 -20 0 -48Z" fill="#f6eddc"/><path d="M0 -48Q17 -33 21 -20H-21Q-17 -33 0 -48Z" fill="'+c+'"/><circle cy="-6" r="13" fill="#73bddc"/><rect x="-21" y="14" width="42" height="6" fill="'+c+'"/>';break;
 case 'satellite':t='<rect x="-14" y="-21" width="28" height="42" rx="5" fill="'+c+'"/><rect x="-47" y="-15" width="28" height="30" fill="#6ba6de"/><rect x="19" y="-15" width="28" height="30" fill="#6ba6de"/><path d="M-47 -5H-19M-47 5H-19M-33 -15V15M19 -5H47M19 5H47M33 -15V15M-19 0H19" fill="none" stroke="#e4e9ff"/><path d="M0 -21V-34L17 -42" stroke="#e7d5a4" stroke-width="4" fill="none"/>';break;
 case 'ufo':t='<ellipse cy="12" rx="47" ry="16" fill="'+c+'"/><path d="M-26 8Q-26 -38 0 -39Q26 -38 26 8Z" fill="#a5e0e9"/><ellipse cy="9" rx="47" ry="11" fill="'+c+'"/><g fill="#fff0a0">'+[-30,-15,0,15,30].map(x=>'<circle cx="'+x+'" cy="12" r="4"/>').join('')+'</g>';break;
 case 'comet':t='<path d="M-43 -36 20 -1 -37 -12 10 20 -43 8 16 28Z" fill="'+c+'" opacity=".65"/><circle cx="24" cy="11" r="22" fill="'+c+'"/><circle cx="18" cy="5" r="8" fill="#ffffff77" stroke="none"/>';break;
 case 'cake':t='<ellipse cy="39" rx="45" ry="8" fill="#e0cba6"/><rect x="-40" y="-13" width="80" height="45" rx="6" fill="'+c+'"/><path d="M-40 0Q-30 19 -20 0Q-10 19 0 0Q10 19 20 0Q30 19 40 0V-14H-40Z" fill="#fff1d7"/><ellipse cy="-14" rx="40" ry="12" fill="#fff1d7"/><circle cx="-21" cy="-16" r="7" fill="#e9706b"/><circle cx="0" cy="-20" r="7" fill="#e9706b"/><circle cx="21" cy="-16" r="7" fill="#e9706b"/>';break;
 case 'cupcake':t='<path d="M-28 4H28L20 41H-20Z" fill="#c38d62"/><path d="M-14 8 -10 38M0 8V38M14 8 10 38" stroke="#fff0c8"/><path d="M-34 5Q-40 -10 -23 -13Q-31 -31 -7 -28Q-11 -45 10 -41Q30 -33 20 -20Q43 -13 34 5Z" fill="'+c+'"/><circle cx="8" cy="-39" r="7" fill="#f36b76"/>';break;
 case 'bread':t='<path d="M-46 15Q-50 -13 -24 -30Q0 -43 27 -28Q50 -11 46 15Q42 36 0 36Q-42 36 -46 15Z" fill="'+c+'"/><path d="M-26 -19 -13 -2M-6 -26 6 -7M15 -24 27 -7" stroke="#f6deb1" stroke-width="6" stroke-linecap="round"/>';break;
 case 'cookie':t='<circle r="39" fill="'+c+'"/>'+[[-20,-16],[11,-24],[20,5],[-10,9],[-21,23],[9,27]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="5" fill="#855c48"/>').join('');break;
 case 'donut':t='<path fill-rule="evenodd" d="M0 -41A41 41 0 1 1 0 41A41 41 0 1 1 0 -41M0 -14A14 14 0 1 0 0 14A14 14 0 1 0 0 -14" fill="#c9945d"/><path fill-rule="evenodd" d="M0 -37A37 37 0 1 1 0 37A37 37 0 1 1 0 -37M0 -15A15 15 0 1 0 0 15A15 15 0 1 0 0 -15" fill="'+c+'"/><path d="M-24 -16l5 4M12 -26l-3 6M25 7l-6 2M0 28l5 -4M-24 17l-3 -5" stroke="#fff5c3" stroke-width="4"/>';break;
 case 'pretzel':t='<path d="M-31 29Q-48 18 -40 -12Q-30 -38 -12 -31Q4 -27 23 7Q38 27 27 32Q8 45 -22 0Q-35 -25 -14 -27Q6 -27 32 9" fill="none" stroke="'+c+'" stroke-width="13" stroke-linecap="round"/><path d="M-29 -18l5 2M17 15l4 4M-19 29l5 -2" stroke="#fff3ce" stroke-width="3"/>';break;
 case 'jar':t='<rect x="-28" y="-27" width="56" height="66" rx="11" fill="#e6f4eb"/><rect x="-27" y="-37" width="54" height="13" rx="4" fill="'+c+'"/><rect x="-25" y="-3" width="50" height="34" rx="6" fill="'+c+'"/><rect x="-16" y="5" width="32" height="15" rx="4" fill="#fff2d6"/>';break;
 case 'teapot':t='<path d="M25 -12Q54 -25 49 6Q43 24 25 15" fill="none" stroke="'+c+'" stroke-width="9"/><path d="M-26 -9 -50 -25 -40 8 -20 14" fill="'+c+'"/><ellipse cy="10" rx="34" ry="29" fill="'+c+'"/><ellipse cy="-18" rx="25" ry="9" fill="#fff0ce"/><circle cy="-27" r="7" fill="'+c+'"/>';break;
 case 'bottle':t='<path d="M-12 -33H12V-15Q26 -8 26 5V38H-26V5Q-26 -8 -12 -15Z" fill="'+c+'"/><rect x="-14" y="-45" width="28" height="13" rx="3" fill="#f0d7a5"/><rect x="-24" y="2" width="48" height="22" fill="#fff1d4"/><circle cy="13" r="7" fill="'+c+'"/>';break;
 case 'clock':t='<circle r="43" fill="'+c+'"/><circle r="34" fill="#fff3d8"/>'+Array.from({length:12},(_,i)=>'<path d="M0 -27V-31" transform="rotate('+i*30+')" stroke="'+dark+'"/>').join('')+'<path d="M0 -21V0L17 9" stroke="'+dark+'" fill="none" stroke-width="4"/><circle r="3" fill="'+dark+'"/>';break;
 case 'vase':t='<path d="M-17 -35H17L13 -12Q38 0 32 25Q30 42 0 42Q-30 42 -32 25Q-38 0 -13 -12Z" fill="'+c+'"/><path d="M-30 12H30M-27 27H27" stroke="#fff0cb" stroke-width="5"/><ellipse cy="-35" rx="17" ry="5" fill="#a28d7e"/>';break;
 case 'gift':t='<rect x="-35" y="-18" width="70" height="58" rx="4" fill="'+c+'"/><rect x="-40" y="-26" width="80" height="14" rx="4" fill="'+c+'"/><path d="M-5 -26H5V40H-5Z" fill="#fff0b9"/><path d="M0 -26Q-48 -29 -24 -46Q-8 -48 0 -26Q48 -29 24 -46Q8 -48 0 -26" fill="none" stroke="#ffe0a2" stroke-width="5"/>';break;
 case 'pencil':t='<g transform="rotate(40)"><rect x="-8" y="-37" width="16" height="62" rx="2" fill="'+c+'"/><rect x="-8" y="-44" width="16" height="12" rx="3" fill="#efa0ad"/><path d="M-8 25H8L0 44Z" fill="#f0d3a8"/><path d="m-3 37 3 7 3 -7" fill="'+dark+'"/></g>';break;
 case 'globe':t='<path d="M18 -38Q49 -8 27 23Q12 43 -12 39M0 28V44M-22 44H22" fill="none" stroke="#ac8b61" stroke-width="5"/><circle cy="-5" r="34" fill="'+c+'"/><path d="M-29 -17 -13 -31 5 -20 0 -8 -16 -4 -22 11 -33 5ZM8 -3 25 -13 33 1 20 17 17 27 3 15Z" fill="#8bc68c"/>';break;
 case 'train':t='<rect x="-40" y="-10" width="80" height="37" rx="7" fill="'+c+'"/><rect x="-34" y="-36" width="33" height="31" rx="4" fill="'+c+'"/><rect x="-28" y="-30" width="21" height="18" fill="#d2ebed"/><rect x="24" y="-27" width="12" height="20" fill="#40576c"/><path d="M20 -27H40M-42 29H45" stroke="'+dark+'" stroke-width="5"/><circle cx="-22" cy="31" r="12" fill="#506175"/><circle cx="26" cy="31" r="12" fill="#506175"/><circle cx="-22" cy="31" r="5" fill="#e8c680"/><circle cx="26" cy="31" r="5" fill="#e8c680"/>';break;
 case 'case':t='<path d="M-14 -23V-37H14V-23" stroke="'+dark+'" stroke-width="6" fill="none"/><rect x="-40" y="-25" width="80" height="62" rx="10" fill="'+c+'"/><path d="M-24 -24V36M24 -24V36" stroke="#fff0bf" stroke-width="5"/><rect x="-7" y="-2" width="14" height="12" rx="2" fill="#f9d888"/>';break;
 case 'sign':t='<path d="M0 -3V45" stroke="#9e7d59" stroke-width="7"/><path d="M-44 -31H23L45 -14 23 3H-44Z" fill="'+c+'"/><path d="M-23 -14H23M12 -23 23 -14 12 -5" stroke="#fff5d5" fill="none" stroke-width="4"/>';break;
 case 'tent':t='<path d="M-37 -5H37V40H-37Z" fill="#fff0d6"/><path d="M-37 -5H-22V40H-37ZM-8 -5H8V40H-8ZM22 -5H37V40H22Z" fill="'+c+'"/><path d="M-48 -5 0 -45 48 -5Z" fill="'+c+'"/><path d="M-18 -5 0 -45 18 -5Z" fill="#fff0d6"/><path d="M-12 40V12Q0 3 12 12V40Z" fill="#655674"/><path d="M0 -45V-56H21L0 -47" fill="#ffd672"/>';break;
 case 'wheel':t='<path d="M-22 43 0 0 22 43M-30 43H30" stroke="#e8b980" fill="none" stroke-width="5"/><circle r="34" fill="none" stroke="'+c+'" stroke-width="6"/>'+Array.from({length:8},(_,i)=>'<g transform="rotate('+i*45+')"><path d="M0 0V-34" stroke="'+c+'"/><rect x="-7" y="-43" width="14" height="13" rx="3" fill="'+c+'"/></g>').join('')+'<circle r="7" fill="#fff0ae"/>';break;
 case 'flag':t='<path d="M-21 -43V44" stroke="#a1815b" stroke-width="6"/><path d="M-18 -39H36L20 -20 36 -1H-18Z" fill="'+c+'"/>';break;
 case 'ticket':t='<path d="M-42 -22H42V-8Q25 0 42 8V22H-42V8Q-25 0 -42 -8Z" fill="'+c+'"/><path d="M-20 -17V17M20 -17V17" stroke="#fff2c7" stroke-dasharray="3 4"/><path d="M0 -13 4 -4 14 -4 6 3 9 13 0 7 -9 13 -6 3 -14 -4 -4 -4Z" fill="#fff0d2"/>';break;
 case 'camera':t='<rect x="-44" y="-23" width="88" height="55" rx="8" fill="'+c+'"/><rect x="-25" y="-33" width="25" height="12" rx="3" fill="'+c+'"/><circle cy="4" r="22" fill="#354a62"/><circle cy="4" r="13" fill="#8bc9e0"/><rect x="23" y="-14" width="12" height="9" rx="2" fill="#fff1cb"/>';break;
 case 'laptop':t='<rect x="-42" y="-37" width="84" height="57" rx="5" fill="'+c+'"/><rect x="-35" y="-30" width="70" height="44" rx="2" fill="#9cd6e3"/><path d="M-42 21H42L48 35H-48Z" fill="#a5b6c4"/><path d="M-15 28H15" stroke="#667b8f" stroke-width="3"/>';break;
 case 'cushion':t='<path d="M-37 -31Q0 -20 37 -31Q23 0 37 31Q0 20 -37 31Q-23 0 -37 -31Z" fill="'+c+'"/><path d="M-25 -22 25 22M25 -22 -25 22" stroke="#ffffff66" stroke-width="3"/>';break;
 case 'plant':t='<path d="M0 10V-40M0 -7Q-43 -42 -39 -16Q-30 1 0 7Q43 -42 39 -16Q30 1 0 7" fill="'+c+'" stroke="#528663" stroke-width="4"/><path d="M-27 9H27L20 42H-20Z" fill="#d49b76"/><rect x="-31" y="5" width="62" height="9" rx="3" fill="#e8b186"/>';break;
 case 'hat':t='<ellipse cy="26" rx="46" ry="11" fill="'+c+'"/><path d="M-28 23 -22 -27Q0 -38 22 -27L28 23Z" fill="'+c+'"/><path d="M-27 6H27V20H-27Z" fill="#fff0c8"/>';break;
 default:t='<circle r="32" fill="'+c+'"/>';
 }
 return '<g stroke="#34485b" stroke-opacity=".5" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">'+t+'</g>';
}
function bg(kind){
 const top=(a,b)=>'<rect width="720" height="440" fill="'+a+'"/><rect y="245" width="720" height="195" fill="'+b+'"/>';
 const cloud=(x,y,w)=>'<g transform="translate('+x+' '+y+') scale('+w/100+')" fill="#fff6e2" opacity=".8"><ellipse rx="48" ry="14"/><circle cx="-17" cy="-10" r="20"/><circle cx="10" cy="-14" r="24"/></g>';
 const hills='<path d="M0 220Q100 128 240 203T450 183T720 215V300H0Z" fill="#9bc5a6"/><path d="M0 255Q130 204 260 251T500 232T720 245V316H0Z" fill="#82b997"/>';
 const dots=(col)=>Array.from({length:16},(_,i)=>'<circle cx="'+(23+(i*137)%676)+'" cy="'+(22+(i*59)%157)+'" r="'+(i%3+1)+'" fill="'+col+'" opacity=".55"/>').join('');
 const table='<path d="M0 305H720V440H0Z" fill="#d5aa80"/><path d="M0 305H720M0 417H720" stroke="#b48b6d" stroke-width="5"/>';
 if(kind==='park')return top('#b9e6ef','#a9ce9d')+cloud(335,95,105)+hills+'<path d="M0 324Q200 273 405 309T720 302V345Q450 369 0 377Z" fill="#e8d2a4"/><path d="M280 320 460 320 488 404 258 404Z" fill="#eaa4a8"/><path d="M280 345H470M272 375H480M322 320 315 404M380 320V404M433 320 449 404" stroke="#fff1cf" stroke-width="4" opacity=".55"/><g fill="#fff0b0">'+[54,218,499,665].map(x=>'<circle cx="'+x+'" cy="410" r="4"/>').join('')+'</g>';
 if(kind==='harbor')return '<rect width="720" height="440" fill="#bce9f0"/><path d="M0 171Q170 130 300 183T720 170V266H0Z" fill="#85b9b6"/><rect y="195" width="720" height="148" fill="#69c5d3"/><path d="M0 285Q170 260 380 295T720 281V440H0Z" fill="#f6ddb1"/><path d="M0 281Q170 256 380 291T720 277" fill="none" stroke="#e7fff5" stroke-width="12"/><path d="M0 235Q160 220 310 235M430 257Q560 243 720 251" fill="none" stroke="#c8f6ee" stroke-width="3"/><path d="M0 245 65 200 160 202 205 250Z" fill="#a7a9a0"/>';
 if(kind==='space')return '<rect width="720" height="440" fill="#313c6f"/><path d="M0 141Q190 94 360 174T720 147" fill="none" stroke="#665c9a" stroke-width="75" opacity=".35"/>'+dots('#fff0bc')+'<path d="M0 339Q120 298 244 338T490 327T720 332V440H0Z" fill="#a5a2c6"/><ellipse cx="218" cy="396" rx="56" ry="14" fill="#777fa8"/><ellipse cx="485" cy="419" rx="72" ry="12" fill="#8387ae"/>';
 if(kind==='bakery')return '<rect width="720" height="440" fill="#f4dce1"/><path d="M0 136H720" stroke="#c89da9" stroke-width="10"/><rect x="222" y="26" width="276" height="80" rx="14" fill="#fff2d7" stroke="#b8898d" stroke-width="4"/><text x="360" y="73" font-size="24" text-anchor="middle" fill="#9b6c72" font-family="Georgia,serif">ATELIER SUCRÉ</text><rect x="20" y="155" width="680" height="118" rx="12" fill="#e3b4b9"/><path d="M0 268H720V300H0Z" fill="#b88d7e"/>'+table+'<g fill="#f9efd8"><ellipse cx="112" cy="258" rx="67" ry="9"/><ellipse cx="288" cy="258" rx="60" ry="9"/><ellipse cx="464" cy="258" rx="60" ry="9"/><ellipse cx="354" cy="391" rx="64" ry="13"/></g>';
 if(kind==='study')return '<rect width="720" height="440" fill="#c4d9d7"/><rect x="236" y="26" width="255" height="130" rx="5" fill="#fff0c8" stroke="#b19e88" stroke-width="9"/><rect x="247" y="37" width="233" height="108" fill="#9ccde2"/><path d="M247 119 310 71 372 122 417 84 480 126V145H247Z" fill="#88b3a5"/><path d="M363 37V145M247 91H480" stroke="#fff0ca" stroke-width="7"/><rect x="510" y="151" width="170" height="9" rx="3" fill="#ae8f70"/><path d="M0 279H720V440H0Z" fill="#d3ad86"/><path d="M0 290H720M0 417H720" stroke="#b18c6b" stroke-width="7"/><rect x="205" y="307" width="300" height="109" rx="8" fill="#e9cfae" opacity=".6"/>';
 if(kind==='ocean')return '<rect width="720" height="440" fill="#83d3df"/><path d="M0 110Q200 88 380 114T720 110V440H0Z" fill="#559fbc"/><path d="M30 0H115L330 330H250ZM420 0H480L690 330H620Z" fill="#e6ffec" opacity=".16"/><path d="M0 345Q150 322 300 349T720 337V440H0Z" fill="#e4cfa8"/><path d="M0 338Q55 248 74 315L100 342M655 343Q663 260 699 239L720 331" fill="#528e83"/><g fill="none" stroke="#d7f6ec" opacity=".7">'+[70,235,467,651].map((x,i)=>'<circle cx="'+x+'" cy="'+(138+i*37)+'" r="7"/><circle cx="'+(x+10)+'" cy="'+(120+i*37)+'" r="4"/>').join('')+'</g>';
 if(kind==='station')return '<rect width="720" height="440" fill="#c7dce4"/><path d="M0 142 62 45H658L720 142Z" fill="#8299ae"/><path d="M0 143H720" stroke="#f3d9b1" stroke-width="12"/><path d="M36 143V294M690 143V294" stroke="#8292a5" stroke-width="13"/><rect y="263" width="720" height="42" fill="#7d8798"/><path d="M0 274H720M0 294H720" stroke="#ddd3ba" stroke-width="5"/><rect y="307" width="720" height="133" fill="#d9cbb2"/><path d="M0 316H720" stroke="#f8e29e" stroke-width="9"/><path d="M0 418H720" stroke="#b5a68f" stroke-width="3"/>';
 return '<rect width="720" height="440" fill="#545684"/>'+dots('#ffe7a7')+'<path d="M0 145Q180 232 360 148T720 145" stroke="#e7bdb5" stroke-width="3" fill="none"/>'+Array.from({length:15},(_,i)=>'<circle cx="'+(i*51)+'" cy="'+(145+Math.sin(i*Math.PI/7)*40)+'" r="5" fill="'+['#ffe6a3','#f4a2b9','#a4e5e3'][i%3]+'"/>').join('')+'<path d="M0 281Q210 248 400 279T720 266V440H0Z" fill="#a992a9"/><path d="M0 335H720M0 413H720" stroke="#cdb3b8" stroke-width="3"/>';
}
export function paintingTimeline(m,i){
 let start=m.startsAt;for(let j=0;j<i;j++)start+=PAINTING_LOOK[j]+PAINTING_BUILD[j]+PAINTING_REVIEW;
 return {start,build:start+PAINTING_LOOK[i],end:start+PAINTING_LOOK[i]+PAINTING_BUILD[i],review:start+PAINTING_LOOK[i]+PAINTING_BUILD[i]+PAINTING_REVIEW};
}
export function paintingPhase(m,now){
 if(now<m.startsAt)return {kind:'intro',i:0,left:m.startsAt-now};
 for(let i=0;i<5;i++){let t=paintingTimeline(m,i);if(now<t.build)return {kind:'look',i,which:i===4&&now>=t.start+PAINTING_LOOK[i]/2?1:0,left:t.build-now};if(now<t.end)return {kind:'build',i,left:t.end-now};if(now<t.review)return {kind:'review',i,left:t.review-now}}
 return {kind:'done',i:4,left:0};
}
export function paintingRound(seed,i){
 let list=shuffled(scenes.map((_,j)=>j),seed^0x48a4c73b),indices=i===4?[list[4],list[5]]:[list[i]],pictures=indices.map((index,j)=>{
  let scene=scenes[index],f=rng((seed^Math.imul(i+1,0x45d9f3b)^Math.imul(index+1,0x9e3779b1))>>>0),active=shuffled(scene.slots.map((_,k)=>k),((seed^Math.imul(i+2,0x7f4a7c15)^index)>>>0)).slice(0,4+i).sort((a,b)=>a-b);
  return {scene,active,target:scene.slots.map(s=>Math.floor(f()*s.choices.length)),index,letter:j?'B':'A'};
 });
 let pick=i===4?Math.floor(rng((seed^0x39b13e6d)>>>0)()*2):0;
 return {pictures,pick,picture:pictures[pick]};
}
export function paintingBlank(seed,i){return paintingRound(seed,i).picture.active.map(()=>-1)}
export function paintingValid(seed,i,a){return Array.isArray(a)&&a.length===4+i&&a.every(v=>Number.isInteger(v)&&v>=-1&&v<=2)}
export function paintingScore(seed,i,a){let p=paintingRound(seed,i).picture;return p.active.reduce((n,k,j)=>n+ +(a?.[j]===p.target[k]),0)}
export function paintingStart(r,now){let m=r.mini;m.stage='paintingPlay';m.parallelInputs=false;m.paintingKey=r.code+':painting:'+r.round+':'+m.seed+':'+now;m.startsAt=now+PAINTING_INTRO;m.deadline=m.startsAt+PAINTING_MS;m.paintingBoards=Object.fromEntries(r.order.map(id=>[id,{}]))}
export function paintingSubmit(r,id,action,now){
 let m=r.mini,i=action.round;
 if(r.phase!=='mini'||m.type!=='painting'||m.stage!=='paintingPlay'||r.players[id].cpu||action.key!==m.paintingKey||!Number.isInteger(i)||i<0||i>=5||!paintingValid(m.seed,i,action.answers))throw Error('Risposta del quadro non valida.');
 let t=paintingTimeline(m,i);
 if(now<t.build||now>t.end+PAINTING_GRACE)throw Error('Tempo del quadro terminato.');
 let board=m.paintingBoards[id]||(m.paintingBoards[id]={});if(board[String(i)])return;
 board[String(i)]={answers:action.answers.slice(),ms:Math.max(0,Math.min(PAINTING_BUILD[i],Math.round(now-t.build)))};
}
export function paintingEntry(r,id,i,now,cpuProfile,cpuRoll){
 let m=r.mini,e=m.paintingBoards?.[id]?.[String(i)],blank=paintingBlank(m.seed,i);
 if(e)return e;
 let q=r.players[id],sw=m.cpuSwitch?.[id],t=paintingTimeline(m,i);
 if(!q.cpu&&!Number.isInteger(sw))return {answers:blank,ms:PAINTING_BUILD[i]};
 let switchAt=Number.isInteger(sw)?m.startsAt+(sw-1)*50:t.build;
 if(switchAt>=t.end)return {answers:blank,ms:PAINTING_BUILD[i]};
 let start=Math.max(switchAt,t.build),elapsed=Math.max(0,Math.min(t.end,now)-start),prof=cpuProfile(r,id),pic=paintingRound(m.seed,i).picture;
 let pace=Math.max(650,PAINTING_BUILD[i]/(4+i+1)*(.78+.36*(1-prof.skill))),filled=Math.min(blank.length,Math.floor(elapsed/pace));
 for(let j=0;j<filled;j++){let target=pic.target[pic.active[j]],correct=cpuRoll(prof,i*16+j,915)<.48+.40*prof.skill-.035*i;blank[j]=correct?target:(target+1+Math.floor(cpuRoll(prof,i*16+j,916)*2))%3}
 return {answers:blank,ms:Math.min(PAINTING_BUILD[i],Math.round(filled*pace))};
}
export function paintingRows(r,now,cpuProfile,cpuRoll){return r.order.map(id=>{let rounds=Array.from({length:5},(_,i)=>paintingScore(r.mini.seed,i,paintingEntry(r,id,i,now,cpuProfile,cpuRoll).answers));return {id,score:rounds.reduce((a,b)=>a+b,0),rounds}}).sort((a,b)=>b.score-a.score||r.order.indexOf(a.id)-r.order.indexOf(b.id))}
function drawPicture(p,answers=null,marks=false,selected=-1,review=false){
 let content=bg(p.scene.kind);
 for(let k=0;k<p.scene.slots.length;k++){
  let slot=p.scene.slots[k],j=p.active.indexOf(k),v=answers&&j>=0?answers[j]:p.target[k],item=slot.choices[v],scale=slot.size/100;
  if(item)content+='<g transform="translate('+slot.x+' '+slot.y+') scale('+scale+')">'+glyph(item)+'</g>';
  if(j>=0&&marks){
   let isSelected=selected===j,good=review&&v===p.target[k],bad=review&&!good,border=good?'#71d9a1':bad?'#f18a86':isSelected?'#ffe38b':'#d5e8ec';
   content+='<g data-picture-slot="'+j+'"><rect x="'+(slot.x-slot.size*.49)+'" y="'+(slot.y-slot.size*.49)+'" width="'+slot.size*.98+'" height="'+slot.size*.98+'" rx="13" fill="'+(!item?'#1e2d4d38':'transparent')+'" stroke="'+border+'" stroke-width="'+(isSelected?4:2)+'" stroke-dasharray="'+(!item?'6 5':'none')+'"/><circle cx="'+(slot.x-slot.size*.45+10)+'" cy="'+(slot.y-slot.size*.45+10)+'" r="11" fill="'+border+'" stroke="#2a3f51" stroke-width="1"/><text x="'+(slot.x-slot.size*.45+10)+'" y="'+(slot.y-slot.size*.45+14)+'" font-size="12" font-weight="900" font-family="system-ui" text-anchor="middle" fill="#21344c">'+(review?(good?'✓':'×'):j+1)+'</text></g>';
  }
 }
 return '<svg class="qp-picture" viewBox="0 0 720 440" role="img" aria-label="'+escape(p.scene.title)+'" xmlns="http://www.w3.org/2000/svg">'+content+'</svg>';
}
function thumbnail(item){return '<svg viewBox="-56 -56 112 112" aria-hidden="true">'+glyph(item)+'</svg>'}
const CSS=String.raw`
.qp-wrap{max-width:1120px;margin:12px auto;color:#f8e9d8}.qp-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.qp-head h1{font-size:clamp(1.7rem,4vw,3rem);color:#ffe8b0;margin:4px 0}.qp-clock{padding:10px 15px;border-radius:12px;background:#1f2845;border:1px solid #ffffff30;color:#ffe0a1;font-weight:900;white-space:nowrap;font-size:1.2rem}.qp-steps{display:flex;gap:5px;margin:12px 0}.qp-steps span{flex:1;text-align:center;padding:7px;border-radius:10px;background:#292944;color:#b8c5dd;font-size:.8rem;font-weight:800}.qp-steps .active{border:2px solid var(--qp-ink);color:#fff3ce}.qp-steps .done{background:#356e5d;color:#dcffde}.qp-stage{background:radial-gradient(ellipse at 50% 20%,#3b3557,#1c233c);border:1px solid #a798c244;border-radius:20px;padding:18px;min-height:320px}.qp-canvas{border:7px solid var(--qp-ink);border-radius:16px;background:#352b43;padding:7px;box-shadow:0 7px #14172e,0 0 22px color-mix(in srgb,var(--qp-ink) 35%,transparent);overflow:hidden}.qp-picture{display:block;width:100%;height:auto;border-radius:5px;background:#b9dbe4}.qp-copy{text-align:center;margin:0 0 12px}.qp-copy h2{color:#ffe2ae;margin:3px 0;font-size:clamp(1.1rem,3vw,2rem)}.qp-copy p{font-size:.87rem;color:#cdd8e8;margin:5px 0}.qp-layout{display:grid;grid-template-columns:minmax(0,1fr) 248px;gap:15px;align-items:start}.qp-layout.solo{display:block;max-width:760px;margin:auto}.qp-options{background:#24293f;border:1px solid #b1b8dc3f;border-radius:14px;padding:11px}.qp-options h3{margin:0 0 7px;color:#ffe1a6;font-size:1rem}.qp-options p{font-size:.78rem;color:#cdd9e7;margin:5px 0}.qp-slots{display:flex;gap:5px;flex-wrap:wrap;margin:8px 0}.qp-slot{min-width:30px;padding:6px;border-radius:7px;background:#353c57;color:#e4eaf5;border:1px solid #ffffff40;font-weight:800}.qp-slot.on{border:2px solid #ffe2a3;background:#4b4760}.qp-slot.filled{background:#3a7768}.qp-choices{display:grid;gap:6px}.qp-choice{display:flex;align-items:center;gap:8px;text-align:left;background:#38425b;color:#fff4db;border:1px solid #ffffff35;padding:5px;border-radius:10px;font-size:.83rem;width:100%;min-height:58px}.qp-choice.selected{border:2px solid #ffe2a3;background:#50506b}.qp-choice svg{width:53px;height:53px;flex-shrink:0;background:#e6e4d7;border-radius:7px}.qp-clear{font-size:.75rem;margin-top:8px}.qp-confirm{display:block;width:100%;margin-top:12px}.qp-note{font-size:.8rem;text-align:center;color:#cad6e5;margin:12px 0 0}.qp-person{display:flex;align-items:center;gap:7px;margin-bottom:8px;color:#fff1cf;font-size:.85rem;font-weight:800}.qp-person .avatar{width:34px;height:34px}.qp-intro{text-align:center;padding:24px}.qp-intro h2{font-size:clamp(1.8rem,5vw,3.8rem);color:#ffe1a0}.qp-intro .qp-easel{font-size:5rem;line-height:1.2}.qp-result-list{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;margin-top:14px}.qp-result-list article{background:#222d43;border:1px solid var(--ink);border-radius:10px;padding:8px;display:grid;justify-items:center;gap:4px;min-width:85px}.qp-result-list .avatar{width:36px;height:36px}.qp-result-list small{font-size:.73rem;color:#c9d6e8}.qp-result-list b{color:#ffe2a3}.qp-canvas [data-picture-slot]{cursor:pointer}.qp-compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.qp-compare h3{text-align:center;margin:0 0 7px;color:#ffe1a6;font-size:.9rem}.qp-sync{font-size:.75rem;min-height:1em;color:#ffd69b;text-align:center}.qp-timer-line{height:5px;background:#ffffff22;border-radius:8px;overflow:hidden;margin:12px 0 0}.qp-timer-line i{height:100%;display:block;background:var(--qp-ink);width:100%;transition:width .1s}
@media(max-width:720px){.qp-stage{padding:8px;min-height:280px}.qp-layout{grid-template-columns:1fr;gap:9px}.qp-canvas{border-width:5px;padding:4px}.qp-options{padding:8px}.qp-choices{grid-template-columns:repeat(3,minmax(0,1fr))}.qp-choice{flex-direction:column;text-align:center;font-size:.68rem;gap:3px;min-height:65px}.qp-choice svg{width:42px;height:42px}.qp-steps span{font-size:.67rem;padding:5px}.qp-copy p{font-size:.76rem}.qp-compare{gap:7px}.qp-intro{padding:16px}.qp-clock{font-size:1rem;padding:7px}.qp-confirm{margin-top:8px}}
`;
export function paintingCreateUI(ctx){
 if(!document.getElementById('qp-style')){let s=document.createElement('style');s.id='qp-style';s.textContent=CSS;document.head.append(s)}
 const {app,uid,now,color,avatar,sound,getRoom,send,cpuProfile,cpuRoll}=ctx;
 let state=null,root=null;
 function ensure(){
  let r=getRoom(),m=r?.mini;if(!m||m.stage!=='paintingPlay')return false;
  if(state?.key===m.paintingKey&&root?.isConnected)return true;
  state={key:m.paintingKey,drafts:{},pending:{},sent:{},sending:false,lastSend:0,phase:'',dirty:true,selected:0,error:false,roundData:Array.from({length:5},(_,i)=>paintingRound(m.seed,i))};
  try{let stored=JSON.parse(sessionStorage.getItem('qp:'+uid+':'+state.key)||'{}');for(let i=0;i<5;i++)if(paintingValid(m.seed,i,stored[i]))state.drafts[i]=stored[i]}catch{}
  app.innerHTML='<section id="paintingArena" class="qp-wrap" style="--qp-ink:'+escape(color(uid))+'"><header class="qp-head"><div><span class="eyebrow">STAR PARTY · GALLERIA DELLA MEMORIA</span><h1>🖼️ Il quadro scomparso</h1></div><b class="qp-clock" id="qpClock"></b></header><div class="qp-steps" id="qpSteps"></div><div class="qp-stage" id="qpStage"></div><div class="qp-timer-line"><i id="qpBar"></i></div><p id="qpSync" class="qp-sync"></p></section>';
  root=app.querySelector('#paintingArena');
  root.onclick=e=>{
   let m=getRoom()?.mini,u=state,ph=paintingPhase(m,now());if(ph.kind!=='build'||u.pending[ph.i]||u.sent[ph.i]||m.paintingBoards?.[uid]?.[ph.i])return;
   let a=draft(m,ph.i),slot=e.target.closest('[data-qp-slot],[data-picture-slot]'),pick=e.target.closest('[data-qp-choice]'),clear=e.target.closest('[data-qp-clear]'),submit=e.target.closest('[data-qp-submit]');
   if(slot){let j=Number(slot.dataset.qpSlot??slot.dataset.pictureSlot);if(j>=0&&j<a.length){u.selected=j;u.dirty=true}}
   if(pick){a[u.selected]=Number(pick.dataset.qpChoice);saveDraft();let next=a.findIndex((v,j)=>v<0&&j>u.selected);if(next<0)next=a.findIndex(v=>v<0);if(next>=0)u.selected=next;u.dirty=true;sound?.('swap')}
   if(clear){a[u.selected]=-1;saveDraft();u.dirty=true}
   if(submit)queue(ph.i);
   frame(true);
  };
  return true;
 }
 function draft(m,i){return state.drafts[i]||(state.drafts[i]=m.paintingBoards?.[uid]?.[i]?.answers?.slice()||paintingBlank(m.seed,i))}
 function saveDraft(){try{sessionStorage.setItem('qp:'+uid+':'+state.key,JSON.stringify(state.drafts))}catch{}}
 function queue(i){let m=getRoom()?.mini;if(!m||m.paintingBoards?.[uid]?.[i]||state.pending[i]||state.sent[i]||getRoom().players[uid]?.cpu)return;state.pending[i]={round:i,answers:draft(m,i).slice()};state.dirty=true;sound?.('select')}
 async function flush(){
  let u=state,r=getRoom(),m=r?.mini;if(!u||m?.paintingKey!==u.key||m.stage!=='paintingPlay'||u.sending||now()-u.lastSend<300)return;
  for(let key of Object.keys(u.pending))if(m.paintingBoards?.[uid]?.[key]||now()>paintingTimeline(m,+key).end+PAINTING_GRACE)delete u.pending[key];
  let e=Object.values(u.pending)[0];if(!e)return;u.sending=true;u.lastSend=now();
  try{await send({type:'paintingSubmit',key:u.key,round:e.round,answers:e.answers});u.sent[e.round]=e;delete u.pending[e.round];u.error=false;u.dirty=true}catch(err){u.error=true;console.warn('Painting sync',err)}finally{u.sending=false}
 }
 function frame(force=false){
  if(!ensure())return;
  let r=getRoom(),m=r.mini,u=state,t=now(),ph=paintingPhase(m,t),i=ph.i,rd=u.roundData[i],stage=root.querySelector('#qpStage'),time=paintingTimeline(m,i),committed=m.paintingBoards?.[uid]?.[i],pending=u.pending[i]||u.sent[i],key=ph.kind+':'+i+':'+(ph.which??0)+':'+!!committed+':'+!!pending;
  for(let j=0;j<5;j++){let end=paintingTimeline(m,j).end;if(t>=end&&t<=end+PAINTING_GRACE&&u.drafts[j]&&!m.paintingBoards?.[uid]?.[j]&&!u.pending[j]&&!u.sent[j])queue(j)}
  if(ph.kind==='build'&&!u.drafts[i])draft(m,i);
  root.querySelector('#qpClock').textContent=ph.kind==='done'?'CLASSIFICA':Math.max(0,Math.ceil(ph.left/1000))+' s';
  let total=ph.kind==='look'?PAINTING_LOOK[i]:ph.kind==='build'?PAINTING_BUILD[i]:ph.kind==='review'?PAINTING_REVIEW:PAINTING_INTRO;
  root.querySelector('#qpBar').style.width=Math.max(0,Math.min(100,ph.left/total*100))+'%';
  root.querySelector('#qpSync').textContent=u.error?'Sincronizzazione in corso…':'';
  if(u.phase===key&&!u.dirty&&!force)return;
  let phaseChanged=u.phase.split(':').slice(0,2).join(':')!==key.split(':').slice(0,2).join(':');if(phaseChanged&&ph.kind==='build')u.selected=Math.max(0,draft(m,i).findIndex(v=>v<0));
  u.phase=key;u.dirty=false;
  root.querySelector('#qpSteps').innerHTML=Array.from({length:5},(_,j)=>'<span class="'+(j<i?'done':j===i?'active':'')+'">'+(j<i?'✓ ':'')+(j+1)+' · '+(4+j)+' dettagli</span>').join('');
  const frameHTML=(p,a=null,marks=false,sel=-1,review=false)=>'<div class="qp-canvas">'+drawPicture(p,a,marks,sel,review)+'</div>';
  if(ph.kind==='intro'){stage.innerHTML='<div class="qp-intro"><div class="qp-easel">🖼️</div><h2>La galleria apre!</h2><p>Osserva il quadro: ricorda gli elementi numerati e dove si trovano.</p><p>Quando sparisce, ricostruiscilo. Nell’ultimo round vedrai due quadri: soltanto dopo saprai quale ricreare.</p></div>';return}
  if(ph.kind==='look'){let p=rd.pictures[ph.which||0];stage.innerHTML='<div class="qp-copy"><h2>'+(i===4?'Quadro '+p.letter+' · ':'')+escape(p.scene.title)+'</h2><p>'+escape(p.scene.subtitle)+' · Memorizza i '+p.active.length+' dettagli numerati!</p></div><div class="qp-layout solo">'+frameHTML(p,null,true)+'</div><p class="qp-note">'+(i===4?'Ricorda entrambi i quadri: la scelta è ancora segreta.':'Il quadro sparirà allo scadere del tempo.')+'</p>';return}
  if(ph.kind==='build'){
   let p=rd.picture,a=committed?.answers||pending?.answers||draft(m,i),locked=!!committed||!!pending,slot=p.scene.slots[p.active[u.selected]];
   stage.innerHTML='<div class="qp-copy"><h2>'+(i===4?'Ricostruisci il quadro '+p.letter+' · ':'Ricostruisci · ')+escape(p.scene.title)+'</h2><p>Seleziona un dettaglio numerato, poi scegli l’elemento che ricordi.</p></div><div class="qp-layout">'+frameHTML(p,a,true,locked?-1:u.selected)+'<aside class="qp-options"><div class="qp-person">'+avatar(r.players[uid])+'<span>'+escape(r.players[uid].name)+'</span></div><h3>'+a.filter(v=>v>=0).length+'/'+a.length+' dettagli inseriti</h3><div class="qp-slots">'+a.map((v,j)=>'<button class="qp-slot '+(u.selected===j?'on ':'')+(v>=0?'filled':'')+'" data-qp-slot="'+j+'" '+(locked?'disabled':'')+'>'+(j+1)+'</button>').join('')+'</div><p>'+escape(slot.label)+'</p><div class="qp-choices">'+slot.choices.map((item,k)=>'<button class="qp-choice '+(a[u.selected]===k?'selected':'')+'" data-qp-choice="'+k+'" '+(locked?'disabled':'')+'>'+thumbnail(item)+'<span>'+escape(item.label)+'</span></button>').join('')+'</div><button class="secondary qp-clear" data-qp-clear '+(locked?'disabled':'')+'>Svuota posizione</button><button class="primary qp-confirm" data-qp-submit '+(locked?'disabled':'')+'>'+(locked?'✓ Consegnato':'Consegna quadro')+'</button></aside></div><p class="qp-note">'+(locked?'Attendi gli altri concorrenti.':'Puoi cambiare le scelte fino alla consegna. Allo scadere salviamo automaticamente.')+'</p>';return
  }
  let p=rd.picture,a=committed?.answers||pending?.answers||draft(m,i),score=paintingScore(m.seed,i,a);
  stage.innerHTML='<div class="qp-copy"><h2>'+score+'/'+p.active.length+' dettagli corretti</h2><p>'+(i===4?'Ultimo quadro completato!':'Il quadro originale torna visibile.')+'</p></div><div class="qp-compare"><div><h3>Il tuo quadro</h3>'+frameHTML(p,a,true,-1,true)+'</div><div><h3>Originale</h3>'+frameHTML(p,null,true)+'</div></div><div class="qp-result-list">'+paintingRows(r,t,cpuProfile,cpuRoll).map(v=>'<article style="--ink:'+escape(color(v.id))+'">'+avatar(r.players[v.id])+'<small>'+escape(r.players[v.id].name)+'</small><b>'+v.score+' pt</b></article>').join('')+'</div>';
 }
 function dispose(){state=null;root=null}
 return {view(){if(ensure())frame(true)},frame,flush,dispose};
}
