// Stanza da letto — temporary route; all numbered spaces are blue.
const corners=[[100,800],[100,100],[650,100],[650,550],[1000,550],[1000,100],[1700,100],[1700,800],[100,800]],segments=[8,6,5,4,5,8,8,18];
const points=corners.slice(0,-1).flatMap(([x,y],i)=>Array.from({length:segments[i]},(_,j)=>[x+(corners[i+1][0]-x)*j/segments[i],y+(corners[i+1][1]-y)*j/segments[i]]));
const N=points.length;
export const BEDROOM_BOARD={id:'bedroom',name:'Stanza da letto',icon:'🛏️',description:'Un mondo gigantesco visto da concorrenti piccolissimi! Esplora il parquet, il lettone, i giocattoli e la scrivania. Per ora tutte le caselle sono blu.',start:0,coords:points.map(([x,y])=>[x/18,y/9]),tiles:Array(N).fill('blue'),forks:{},paths:[Array.from({length:N+1},(_,i)=>i%N)],next:Object.fromEntries(points.map((_,i)=>[i,(i+1)%N])),prev:Object.fromEntries(points.map((_,i)=>[i,(i+N-1)%N]))};
let cache='';
export function bedroomArt(){
 if(cache)return cache;
 const rect=(x,y,w,h,fill,rx=0,stroke='',sw=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+sw+'"':'')+'/>';
 const ellipse=(x,y,rx,ry,fill)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'"/>';
 const path=(d,fill,stroke='',sw=0)=>'<path d="'+d+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round"':'')+'/>';
 const group=(x,y,body,rot=0)=>'<g transform="translate('+x+' '+y+') rotate('+rot+')">'+body+'</g>';
 const shadow=(x,y,w,h)=>rect(x+13,y+20,w,h,'#4d315a35',20);
 const raised=(x,y,w,h,top,side,rx=14,depth=16)=>shadow(x,y,w,h)+rect(x,y+depth,w,h,side,rx)+rect(x,y,w,h,top,rx);
 const star=(x,y,r,ink)=>'<path transform="translate('+x+' '+y+')" d="'+Array.from({length:10},(_,i)=>{let a=i*Math.PI/5-Math.PI/2,d=i%2?r*.42:r;return (i?'L':'M')+(Math.cos(a)*d).toFixed(2)+' '+(Math.sin(a)*d).toFixed(2)}).join('')+'Z" fill="'+ink+'"/>';
 const book=(x,y,w,h,ink,rot)=>group(x,y,shadow(-w/2,-h/2,w,h)+rect(-w/2,-h/2+8,w,h,'#f8e9c6',5)+rect(-w/2,-h/2,w,h,ink,5)+rect(-w/2+8,-h/2+4,7,h-8,'#ffffff33',2)+rect(-w/2+22,-h/2+17,w-40,12,'#fff0ce',3),rot);
 const slipper=(x,y,rot,ink)=>group(x,y,ellipse(9,12,43,64,'#47314c30')+ellipse(0,0,39,62,ink)+ellipse(0,10,26,38,'#f9dbe3')+path('M-38 -18Q0 -72 38 -18V9Q0 -13 -38 9Z',ink,'#ab759e',3)+star(0,-25,12,'#fff0b0'),rot);
 const block=(x,y,w,h,ink,side,rot)=>group(x,y,raised(-w/2,-h/2,w,h,ink,side,8,10)+Array.from({length:Math.max(1,Math.floor(w/25))},(_,j)=>ellipse(-w/2+15+j*25,0,8,7,'#ffffff55')).join(''),rot);
 const label=(x,y,t,ink='#72546e')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+ink+'" font-size="17" font-weight="900" font-family="system-ui,sans-serif" letter-spacing="3">'+t+'</text>';
 let art='';
 art+='<svg class="city-art bedroom-art" viewBox="0 0 1800 900" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="bd-floor" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6ddb9"/><stop offset="1" stop-color="#c59d8f"/></linearGradient><linearGradient id="bd-quilt" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#bca7e9"/><stop offset="1" stop-color="#7e8ed1"/></linearGradient><linearGradient id="bd-night" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#344579"/><stop offset="1" stop-color="#957bb9"/></linearGradient><linearGradient id="bd-rug" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eaaec5"/><stop offset="1" stop-color="#bf98cf"/></linearGradient><pattern id="bd-grain" width="180" height="90" patternUnits="userSpaceOnUse"><path d="M0 30H180M0 60H180M90 0V30M45 30V60M135 60V90" stroke="#925e5c" stroke-opacity=".16" stroke-width="2"/><path d="M9 10Q50 2 87 12T172 11M5 45Q45 33 83 46T169 47M10 77Q70 64 169 78" stroke="#fff4da" stroke-opacity=".24" fill="none"/></pattern></defs>';
 art+=rect(0,0,1800,900,'#8e789a',20)+rect(22,22,1756,856,'url(#bd-floor)',22)+rect(22,22,1756,856,'url(#bd-grain)',22)+rect(22,22,1756,856,'none',22,'#ac7882',7);
 art+=rect(32,32,1736,38,'#e5c8de',10)+rect(32,830,1736,38,'#c7a6bb',10);
 art+=rect(28,66,34,764,'#c6a9c5',8)+rect(1738,66,34,764,'#c6a9c5',8);
 // A huge bed, its mattress and quilt cast long soft shadows on the floor.
 art+=shadow(205,195,350,448)+raised(205,195,350,448,'#ba8e80','#876174',26,28)+raised(223,215,314,400,'#fff0db','#d4c6ce',22,15);
 art+=rect(199,180,362,59,'#99799f',18)+rect(213,189,334,39,'#c2a1c8',12);
 art+=rect(238,240,132,90,'#fff5df',22,'#ead4dc',4)+rect(390,240,132,90,'#f8dfeb',22,'#e3c3d4',4);
 art+=path('M249 254Q300 239 356 257M401 254Q458 239 506 257','none','#ffffffb0',5);
 art+=rect(229,335,303,262,'url(#bd-quilt)',13,'#6d78ac',3)+rect(229,334,303,35,'#dcd0f6',8);
 for(let y=386;y<590;y+=43)for(let x=255;x<526;x+=45)art+=((x+y)%3===0?star(x,y,12,'#fce5b5'):ellipse(x,y,5,5,'#e5daf8'));
 art+=path('M237 383H524M237 426H524M237 469H524M237 512H524M237 555H524','none','#e3dcfc55',2);
 art+=rect(211,617,337,32,'#a9809d',10)+rect(231,646,37,22,'#765c78',6)+rect(497,646,37,22,'#765c78',6);
 art+=label(380,690,'IL LETTONE');
 // Bedside table with books and a bright reading lamp.
 art+=raised(271,116,218,58,'#b88f83','#896a7a',10,13);
 art+=rect(284,128,192,32,'#d3b3a1',5)+ellipse(379,147,19,4,'#e8c89b');
 // The headboard alcove holds a window and desk accessories.
 art+=raised(724,170,208,284,'#d9b8a4','#a27e87',18,22);
 art+=rect(738,184,180,151,'#ebd1b3',9);
 art+=rect(748,191,160,103,'#4b4f70',9)+rect(756,199,144,82,'url(#bd-night)',6);
 art+=ellipse(826,231,20,20,'#fff0b3')+ellipse(834,223,18,18,'#7272a6');
 art+=star(771,217,5,'#fce4a9')+star(887,251,7,'#ffe7be')+star(866,211,4,'#fff1c8');
 art+=rect(803,294,49,9,'#83677e',3)+rect(776,307,102,12,'#76677e',4);
 art+=rect(746,341,160,69,'#e8c8a9',8,'#b18c83',2);
 for(let k=0;k<6;k++)art+=rect(756+k*23,352,17,15,'#b2a1b3',3)+rect(756+k*23,375,17,15,'#b2a1b3',3);
 art+=label(828,484,'SCRIVANIA');
 // Wardrobe, drawers, and a window on a moonlit wall.
 art+=raised(1170,169,388,254,'#cbb0c6','#987b9a',18,28)+rect(1186,182,356,217,'#b7a0c3',12);
 art+=rect(1195,190,166,200,'#d7c0d8',10,'#947c9e',3)+rect(1370,190,163,200,'#d7c0d8',10,'#947c9e',3);
 art+=rect(1208,203,140,171,'#e1cce3',7,'#b59cbf',2)+rect(1383,203,137,171,'#e1cce3',7,'#b59cbf',2);
 art+=rect(1331,269,9,38,'#bf966d',5)+rect(1392,269,9,38,'#bf966d',5)+label(1364,456,'ARMADIO');
 // Oversized plush bear sitting on a soft rug.
 art+=ellipse(1360,615,248,112,'#593e6735')+ellipse(1360,601,252,116,'url(#bd-rug)')+ellipse(1360,601,231,99,'none').replace('/>',' stroke="#f8d3e2" stroke-width="7" stroke-dasharray="10 10"/>');
 for(let i=0;i<8;i++)art+=star(1175+i*53,601+Math.sin(i*1.6)*39,13,'#fff0c9');
 art+=group(1430,590,ellipse(9,59,86,33,'#694d6a44')+ellipse(-54,32,37,54,'#b88769')+ellipse(54,32,37,54,'#b88769')+ellipse(0,29,53,70,'#c99a79')+ellipse(0,37,36,43,'#e5bc97')+ellipse(-36,-58,22,24,'#c18a68')+ellipse(36,-58,22,24,'#c18a68')+ellipse(-36,-58,11,13,'#e5b69a')+ellipse(36,-58,11,13,'#e5b69a')+ellipse(0,-27,53,48,'#d3a280')+ellipse(-18,-31,5,6,'#493847')+ellipse(18,-31,5,6,'#493847')+ellipse(0,-10,23,17,'#f1d0aa')+ellipse(0,-14,8,6,'#715165')+path('M0 -8Q-12 5 -19 -2M0 -8Q12 5 19 -2','none','#715165',2)+path('M0 15 -31 2 -25 28 0 21 25 28 31 2Z','#ad6e91')+ellipse(-30,84,29,15,'#c18a68')+ellipse(30,84,29,15,'#c18a68'));
 art+=book(1172,573,104,121,'#7c9bd2',-16)+book(1194,588,92,107,'#b2a0d4',12);
 art+=label(1360,733,'ANGOLO DEI GIOCATTOLI');
 // Toys, pencil, giant slippers, and forgotten objects between paths.
 art+=slipper(345,733,-10,'#ba8cba')+slipper(445,728,9,'#ba8cba');
 art+=block(780,682,109,58,'#e5ac7b','#b9826a',-11)+block(861,714,88,49,'#9cc9bb','#6eaaa4',14)+block(928,661,77,43,'#a2a3d8','#7d83b6',-18);
 art+=book(1109,699,94,105,'#df9f9e',-13);
 art+=group(815,125,rect(-69,-7,127,14,'#e2af6f',4)+path('M58 -7 78 0 58 7Z','#f3d9b4')+path('M72 -3 81 0 72 3Z','#665972')+rect(-77,-7,16,14,'#d894ab',4),-12);
 art+=group(1105,489,ellipse(0,8,51,28,'#66537435')+rect(-45,-26,90,54,'#e6c6d9',21)+ellipse(-25,0,12,12,'#7b84a9')+path('M-25 -9V9M-34 0H-16','none','#e6d9e3',4)+ellipse(23,-7,6,6,'#d98aab')+ellipse(31,7,6,6,'#8ac3b9'),-22);
 art+=group(1555,117,raised(-66,-23,132,46,'#ded1e4','#a897bd',9,9)+rect(-48,-14,96,28,'#f6e5f1',5)+label(0,6,'23:59','#79678e'));
 // The stitched carpet route is drawn above the floor, away from furniture.
 let road=points.concat([points[0]]).map(p=>p.join(',')).join(' ');
 art+='<g fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="'+road+'" stroke="#745c7c40" stroke-width="82" transform="translate(0 6)"/><polyline points="'+road+'" stroke="#b899b5" stroke-width="76"/><polyline points="'+road+'" stroke="#f6e7d3" stroke-width="67"/><polyline points="'+road+'" stroke="#d7b6c8" stroke-width="57" stroke-dasharray="2 13" opacity=".55"/></g>';
 for(let i=0;i<N;i++){let [x,y]=points[i],[u,v]=points[(i+1)%N],a=Math.atan2(v-y,u-x)*180/Math.PI;art+=group((x+u)/2,(y+v)/2,path('M-6 -5 5 0 -6 5','#9d789b'),a)}
 art+=label(169,861,'PARTENZA','#795977');
 cache=art+'</svg>';return cache;
}
