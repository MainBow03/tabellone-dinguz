// Star Party — ambienti 3D delle mappe Party. Solo grafica: forme e oggetti attorno ai sentieri.
// Ogni tema descrive terreno (field), sentieri, acqua/lava e le decorazioni (build).
import {at,ground,MAP_W,MAP_H,SIN,COS} from './party-board-geo.js';

// ---------- utilità ----------
const H=(x,y)=>{let s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)};
function noise(x,y){let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return (H(i,j)*(1-u)+H(i+1,j)*u)*(1-v)+(H(i,j+1)*(1-u)+H(i+1,j+1)*u)*v}
const fbm=(x,y)=>noise(x,y)*.55+noise(x*2.1+7,y*2.1+3)*.3+noise(x*4.3+1,y*4.3+9)*.15;
const N=(px,py,s=180)=>fbm(px/s,py/s);
const mix=(a,b,t)=>{t=Math.max(0,Math.min(1,t));let r=(a>>16)+(((b>>16)-(a>>16))*t),g=(a>>8&255)+(((b>>8&255)-(a>>8&255))*t),bl=(a&255)+(((b&255)-(a&255))*t);return (Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(bl)};
const sstep=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const ell=(px,py,cx,cy,rx,ry)=>(Math.hypot((px-cx)/rx,(py-cy)/ry)-1)*Math.min(rx,ry);
const rrect=(px,py,cx,cy,hx,hy,r)=>{let qx=Math.abs(px-cx)-hx+r,qy=Math.abs(py-cy)-hy+r;return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-r};
function segD(px,py,pts){let m=1e9;for(let i=0;i<pts.length-1;i++){let a=pts[i],b=pts[i+1],dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((px-a[0])*dx+(py-a[1])*dy)/L)),d=Math.hypot(px-a[0]-dx*t,py-a[1]-dy*t);if(d<m)m=d}return m}
const HILL=(px,py,d,k)=>sstep(115,215,d)*(.35+N(px+3000,py-2000,230))*k;
const hex=n=>'#'+n.toString(16).padStart(6,'0');

/** Disposizione casuale con distanza minima; accetta solo dove ok(px,py) è vero. */
/** Vero se un oggetto alto `tall` px (sullo schermo) in (x,y) non copre sentieri né caselle. */
function free(o,x,y,tall=40,clear=40){if(o.dist(x,y)<clear||o.tileNear(x,y)<clear+6)return false;for(let j=10;j<=tall;j+=10)if(o.dist(x,y-j)<Math.min(clear,30)||o.tileNear(x,y-j)<36)return false;return true}
function scatter(o,{n,spacing,ok,x0=-60,x1=MAP_W+60,y0=-40,y1=MAP_H+40,clear=40,tall=40},fn){
 let pts=[],cell=spacing/Math.SQRT2,grid=new Map(),key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
 for(let k=0;k<n*14&&pts.length<n;k++){let x=x0+o.rand()*(x1-x0),y=y0+o.rand()*(y1-y0);if(!free(o,x,y,tall,clear))continue;if(ok&&!ok(x,y))continue;
  let gx=Math.floor(x/cell),gy=Math.floor(y/cell),bad=false;for(let i=-2;i<=2&&!bad;i++)for(let j=-2;j<=2&&!bad;j++){let q=grid.get((gx+i)+','+(gy+j));if(q&&Math.hypot(q[0]-x,q[1]-y)<spacing)bad=true}if(bad)continue;
  grid.set(key(x,y),[x,y]);pts.push([x,y]);fn(x,y,pts.length-1)}
 return pts;
}
const G=(o,x,y,dy=0)=>ground(x,y,o.heightAt(x,y)+dy);

// ---------- oggetti ----------
function roundTree(o,x,y,s=1,pal=['#2f7d4f','#4c9d58','#79c266'],sway=.35){let b=G(o,x,y),ry=o.rand()*6.28;
 o.batch.add('cyl','#7a5538',[b[0],b[1]+1.6*s,b[2]],[.45*s,3.2*s,.45*s],ry);
 o.batch.add('ico',pal[0],[b[0],b[1]+4.6*s,b[2]],[2.6*s,2.3*s,2.6*s],ry,{foliage:sway});
 o.batch.add('ico',pal[1],[b[0]+.9*s,b[1]+5.7*s,b[2]+.4*s],[1.8*s,1.6*s,1.8*s],ry+1,{foliage:sway});
 o.batch.add('ico',pal[2],[b[0]-.6*s,b[1]+6.4*s,b[2]-.3*s],[1.3*s,1.2*s,1.3*s],ry+2,{foliage:sway});}
function pine(o,x,y,s=1,pal=['#2e6f4c','#3d8756','#56a463']){let b=G(o,x,y),ry=o.rand()*6.28;
 o.batch.add('cyl','#6d4a30',[b[0],b[1]+1*s,b[2]],[.4*s,2*s,.4*s],ry);
 pal.forEach((c,k)=>o.batch.add('cone',c,[b[0],b[1]+(2.6+k*1.9)*s,b[2]],[(2.6-k*.65)*s,(3-k*.4)*s,(2.6-k*.65)*s],ry+k,{foliage:.2}));}
function palm(o,x,y,s=1){let b=G(o,x,y),lean=.25+o.rand()*.25,dir=o.rand()*6.28,px=b[0],py=b[1],pz=b[2],seg=1.25*s;
 for(let k=0;k<6;k++){let a=lean*(k/6)**1.3;o.batch.add('cyl',k%2?'#a07a4e':'#b88f5f',[px,py+seg/2,pz],[.42*s*(1-k*.07),seg*1.02,.42*s*(1-k*.07)],dir,{rz:-a});px+=Math.cos(dir)*Math.sin(a)*seg;pz-=Math.sin(dir)*Math.sin(a)*seg;py+=Math.cos(a)*seg}
 for(let k=0;k<3;k++)o.batch.add('ball','#6b4a2b',[px+Math.cos(k*2.1)*.5*s,py-.35*s,pz+Math.sin(k*2.1)*.5*s],[.42*s,.42*s,.42*s]);
 for(let k=0;k<8;k++){let a=k/8*6.283+dir;o.batch.add('octa',k%2?'#4fae4f':'#79cc5e',[px+Math.cos(a)*2*s,py+.1,pz-Math.sin(a)*2*s],[2.5*s,.28*s,.7*s],a,{rz:-.38,foliage:.25})}}
function rock(o,x,y,s=1,c='#8b8790'){let b=G(o,x,y,-.2);o.batch.add('dodeca',c,[b[0],b[1]+.6*s,b[2]],[1.4*s,1*s,1.2*s],o.rand()*6)}
function house(o,x,y,s=1,wall='#f3e2c3',roof='#c0604a',glow=.6){let b=G(o,x,y),ry=(o.rand()-.5)*.5;
 o.batch.add('box',wall,[b[0],b[1]+1.7*s,b[2]],[4.6*s,3.4*s,3.8*s],ry);
 o.batch.add('cone4',roof,[b[0],b[1]+4.6*s,b[2]],[4.1*s,2.6*s,3.6*s],ry+Math.PI/4);
 o.batch.add('box','#6b4630',[b[0],b[1]+1*s,b[2]+1.92*s],[1.1*s,2*s,.12],ry);
 for(let k of [-1,1])o.batch.add('box','#ffd98a',[b[0]+k*1.4*s,b[1]+2.1*s,b[2]+1.92*s],[.8*s,.8*s,.1],ry,{em:'#ffc861',ei:glow});
 o.batch.add('box','#8a6a5a',[b[0]+1.3*s,b[1]+5*s,b[2]-.5*s],[.6*s,1.6*s,.6*s],ry);}
function mushroom(o,x,y,s=1,cap='#e2566b',glow=0){let b=G(o,x,y);
 o.batch.add('cyl','#f6ecd8',[b[0],b[1]+1*s,b[2]],[.45*s,2*s,.45*s]);
 o.batch.add('ball',cap,[b[0],b[1]+2.2*s,b[2]],[1.6*s,.9*s,1.6*s],0,glow?{em:cap,ei:glow}:{});
 for(let k=0;k<4;k++){let a=k*1.7;o.batch.add('ball','#fff8ec',[b[0]+Math.cos(a)*.9*s,b[1]+2.75*s,b[2]+Math.sin(a)*.9*s],[.25*s,.12*s,.25*s])}}
function lamp(o,x,y,s=1,c='#ffd77a',pole='#3d3550'){let b=G(o,x,y);o.batch.add('cyl6',pole,[b[0],b[1]+2*s,b[2]],[.18*s,4*s,.18*s]);o.batch.add('ball',c,[b[0],b[1]+4.2*s,b[2]],[.55*s,.55*s,.55*s],0,{em:c,ei:2.6,noShadow:true})}
function flowerPatch(o,x,y,cols){let b=G(o,x,y);for(let k=0;k<5;k++){let a=k*1.26,r=.6+o.rand();o.batch.add('ball',cols[k%cols.length],[b[0]+Math.cos(a)*r,b[1]+.3,b[2]+Math.sin(a)*r],[.32,.26,.32],0,{noShadow:true})}}
function crystal(o,x,y,s=1,c='#b48cff'){let b=G(o,x,y);for(let k=0;k<3;k++){let a=k*2.1+o.rand();o.batch.add('octa',c,[b[0]+Math.cos(a)*.7*s,b[1]+1.3*s,b[2]+Math.sin(a)*.7*s],[.6*s,1.7*s*(1-k*.2),.6*s],a,{em:c,ei:1.3,rx:.25*Math.cos(a),rz:.25*Math.sin(a)})}}
function label(o,text,px,py,size=44,color='rgba(255,255,255,.85)',h=.2,font='900'){
 const {T,scene}=o;let cv=document.createElement('canvas'),cx=cv.getContext('2d');cx.font=`${font} ${size*2}px system-ui,sans-serif`;let w=Math.ceil(cx.measureText(text).width)+40;cv.width=w;cv.height=size*2.6;cx.font=`${font} ${size*2}px system-ui,sans-serif`;cx.textAlign='center';cx.textBaseline='middle';cx.letterSpacing='4px';cx.fillStyle='rgba(0,0,0,.25)';cx.fillText(text,w/2+3,cv.height/2+4);cx.fillStyle=color;cx.fillText(text,w/2,cv.height/2);
 let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;let m=new T.Mesh(new T.PlaneGeometry(w/20,cv.height/20/SIN),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));m.rotation.x=-Math.PI/2;m.position.set(...ground(px,py,h+o.heightAt(px,py)));m.renderOrder=2;scene.add(m);return m}
function canvasTex(o,w,h,draw,repeat){const T=o.T;let cv=document.createElement('canvas');cv.width=w;cv.height=h;draw(cv.getContext('2d'),w,h);let t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;if(repeat){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat)}return t}
/** Piano orizzontale (rettangolo in px di mappa) con texture. */
function floorRect(o,x0,y0,x1,y1,mat,h=.05){const T=o.T;let g=new T.PlaneGeometry((x1-x0)/10,(y1-y0)/10/SIN);g.rotateX(-Math.PI/2);let m=new T.Mesh(g,mat);m.position.set(...ground((x0+x1)/2,(y0+y1)/2,h));m.receiveShadow=true;o.scene.add(m);return m}
function smoke(o,x,y,h,n=6,scale=1,color='#9a8c88'){const T=o.T;let base=ground(x,y,h),sprites=[];for(let k=0;k<n;k++){let s=new T.Sprite(new T.SpriteMaterial({map:o.puff,color,transparent:true,depthWrite:false,opacity:.5}));o.scene.add(s);sprites.push(s)}
 o.anim.push(t=>sprites.forEach((s,k)=>{let f=(t*.12+k/n)%1;s.position.set(base[0]+Math.sin(f*5+k)*1.5*scale,base[1]+f*12*scale,base[2]-f*3*scale);s.scale.setScalar((2.5+f*6)*scale);s.material.opacity=.55*Math.sin(f*Math.PI)}))}
function fireflies(o,n,ok,color='#e8ff8a',size=.5){const T=o.T;let pos=[],seed=[];for(let k=0;k<n*6&&pos.length<n*3;k++){let x=o.rand()*MAP_W,y=o.rand()*MAP_H;if(ok&&!ok(x,y))continue;let b=G(o,x,y,1.5+o.rand()*4);pos.push(...b);seed.push(o.rand()*6.28)}
 let g=new T.BufferGeometry(),base=new Float32Array(pos);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));let m=new T.PointsMaterial({color,size,transparent:true,opacity:.95,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});let p=new T.Points(g,m);o.scene.add(p);
 o.anim.push(t=>{let a=g.attributes.position;for(let i=0;i<a.count;i++){let s=seed[i];a.setXYZ(i,base[i*3]+Math.sin(t*.7+s)*1.2,base[i*3+1]+Math.sin(t*1.3+s*2)*.6,base[i*3+2]+Math.cos(t*.6+s)*1.2)}a.needsUpdate=true;m.opacity=.7+.3*Math.sin(t*2)})}

// ---------- temi ----------
const city={
 clear:'#2c6fa8',sky:'#eaf6ff',groundLight:'#6d8b74',hemi:1.15,sunI:3.7,tileH:1.25,tileR:2.55,tileBase:'#3e4a72',
 path:{style:'road',main:'#566184',alt:'#6f63a6',edge:'#e8ebf4',width:34,border:3,arrow:'#fff4c8',arrowGap:58},
 water:{level:0,deep:'#1a7fc2',shallow:'#5fe3e6',foam:'#f2fdff'},
 shop:{stripeA:'#ff6b8a',wall:'#fff6ea',sign:'#3a2f6b'},
 river:[[600,240],[690,300],[770,390],[880,450],[1000,500],[1090,570],[1150,640],[1210,700]],
 pads:[[390,120,1410,250,0xdcd0f5],[390,650,1410,780,0xf8dcc0],[130,290,280,650,0xcdeebf],[1510,290,1670,650,0xcfc2f2],[410,310,650,560,0xeedcf3],[1160,310,1390,560,0xe6d9f7]],
 field(px,py,d){let sd=rrect(px,py,900,450,850,415,80)+(N(px,py,90)-.5)*14,n=N(px,py,120);
  if(sd>0)return {h:-.6-Math.min(3,sd/25),c:mix(0xe9d59b,0x2c8db5,sstep(0,40,sd))};
  if(sd>-30)return {h:.55,c:mix(0xf3dfa6,0xead39a,n)};
  let rv=segD(px,py,this.river);if(rv<34&&d>20)return {h:rv<24?-1.6:.4,c:rv<24?0x9fd9d4:0xbfc6cc};
  let c=mix(0x84cf83,0xa6dd8f,n);for(let [x0,y0,x1,y1,col] of this.pads)if(px>x0&&px<x1&&py>y0&&py<y1){c=mix(col,0xffffff,(H(Math.floor(px/36),Math.floor(py/36))>.5)*.12);return {h:.75,c}}
  return {h:.6+n*.3*sstep(30,90,d),c}},
 build(o){
  const blds=[['#ff9eb8','#ffd3e0'],['#8fb8ff','#d2e3ff'],['#ffd36b','#fff0c2'],['#9ee6c8','#dbfff0'],['#c4a5ff','#ece0ff'],['#ff9f6e','#ffe0cc']];
  const building=(x,y,w,dd,h,k,neon)=>{let b=G(o,x,y),[c,c2]=blds[k%blds.length];o.batch.add('box',neon?'#3a3b66':c2,[b[0],b[1]+h/2,b[2]],[w,h,dd]);o.batch.add('box',neon?c:c,[b[0],b[1]+h+.25,b[2]],[w+.3,.5,dd+.3]);
   let rows=Math.max(1,Math.floor(h/1.6));for(let r=0;r<rows;r++)o.batch.add('box',neon?'#9ff6ff':'#fff4c4',[b[0],b[1]+1+r*1.6,b[2]+dd/2+.03],[w*.78,.55,.06],0,{em:neon?'#7cf3ff':'#ffd98a',ei:neon?1.6:.35,noShadow:true});
   if(neon)o.batch.add('box',c,[b[0],b[1]+h+1.3,b[2]],[.25,2,.25],0,{em:c,ei:2.2})};
  // quartieri: cinema (alto), mercato (basso), distretto neon (destra)
  scatter(o,{n:26,spacing:62,clear:34,tall:60,x0:390,x1:1410,y0:120,y1:250},(x,y,k)=>building(x,y,4+o.rand()*1.6,3.4,3+o.rand()*4,k));
  scatter(o,{n:26,spacing:62,clear:34,x0:390,x1:1410,y0:650,y1:780},(x,y,k)=>{let b=G(o,x,y);o.batch.add('box','#fff2e0',[b[0],b[1]+1.1,b[2]],[3.6,2.2,2.6]);o.batch.add('cone4',['#ff7a8a','#7ac8ff','#ffd06a','#9be39a'][k%4],[b[0],b[1]+2.9,b[2]],[3.2,1.4,2.6],Math.PI/4)});
  scatter(o,{n:14,spacing:58,clear:30,tall:85,x0:1500,x1:1680,y0:280,y1:660},(x,y,k)=>building(x,y,3.6,3.4,6+o.rand()*7,k,true));
  scatter(o,{n:16,spacing:48,clear:28,x0:120,x1:290,y0:280,y1:660},(x,y)=>roundTree(o,x,y,.8+o.rand()*.25));
  // Hotel stellare
  if(free(o,530,430,70,60)){let b=G(o,530,430);o.batch.add('box','#f7a65e',[b[0],b[1]+5,b[2]],[14,10,9]);o.batch.add('box','#ffe8c6',[b[0],b[1]+10.4,b[2]],[14.6,.8,9.6]);o.batch.add('box','#8b6cd8',[b[0],b[1]+2,b[2]+4.6],[5,4,.4],0,{em:'#6b4fd0',ei:.3});
   for(let r=0;r<4;r++)for(let k=-2;k<=2;k++)o.batch.add('box','#fff6d8',[b[0]+k*2.6,b[1]+4.5+r*1.5,b[2]+4.55],[1.2,.8,.1],0,{em:'#ffd98a',ei:.7,noShadow:true});
}
  // Piazza della stella: fontana con stella d'oro
  {let b=G(o,1275,435);o.batch.add('cyl','#e8e4f8',[b[0],b[1]+.5,b[2]],[8,1,8]);o.batch.add('cyl','#5fd0e8',[b[0],b[1]+1.05,b[2]],[7,.2,7],0,{em:'#2ab7d8',ei:.4});o.batch.add('cyl','#d8d2f0',[b[0],b[1]+2.4,b[2]],[1,3,1]);
   let s=new o.T.Shape();for(let k=0;k<10;k++){let a=Math.PI/2+k*Math.PI/5,r=k%2?1.2:2.8;k?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(Math.cos(a)*r,Math.sin(a)*r)}let st=new o.T.Mesh(new o.T.ExtrudeGeometry(s,{depth:.8,bevelEnabled:true,bevelThickness:.3,bevelSize:.3,bevelSegments:1}),o.mat('#ffd24a',{em:'#ffae1a',ei:.6,metal:.5,rough:.25}));st.geometry.center();st.position.set(b[0],b[1]+6.5,b[2]);st.castShadow=true;o.scene.add(st);o.anim.push(t=>{st.rotation.y=t*.7})}
  // alberi nei prati e lampioni lungo le strade
  scatter(o,{n:70,spacing:46,clear:40,ok:(x,y)=>{let sd=rrect(x,y,900,450,850,415,80);return sd<-40&&segD(x,y,this.river)>45&&!this.pads.some(([a,b,c,d])=>x>a-10&&x<c+10&&y>b-10&&y<d+10)}},(x,y)=>roundTree(o,x,y,.75+o.rand()*.3,['#2f8a55','#4fae5c','#8fd16a']));
  let k=0;for(let p of o.paths)for(let i=0;i<p.pts.length;i+=9){let a=p.pts[i],b=p.pts[Math.min(p.pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,x=a[0]-dy/l*27,y=a[1]+dx/l*27;if((k++)%2||o.tileNear(x,y)<34||o.dist(x,y)<20)continue;lamp(o,x,y,.7,'#ffe9a8')}
  // barche
  for(let [x,y] of [[160,880],[1640,20],[1720,860],[60,40]]){let b=ground(x,y,.1);o.batch.add('box','#ffffff',[b[0],b[1]+.4,b[2]],[5,1,2]);o.batch.add('box','#ff7d7d',[b[0]-.6,b[1]+1.3,b[2]],[2,1,1.6])}
  label(o,'STAR CITY',900,455,40,'rgba(54,78,140,.8)',.8);label(o,'VIALE ARCOBALENO',1300,18,22,'rgba(255,255,255,.9)',.6);label(o,'LUNGOMARE DELLE STELLE',900,884,22,'rgba(255,255,255,.9)',.6);
 }
};

const tropical={
 clear:'#1f86b8',sky:'#f2fbff',groundLight:'#78927a',hemi:1.2,sunI:3.9,tileH:1.35,tileR:2.55,tileBase:'#b8875a',
 path:{style:'cobble',main:'#f8e9bf',alt:'#f4dcae',edge:'#cfa874',width:34,border:3,arrow:'#c98b4d',arrowGap:60,bridge:'#c4945e'},
 water:{level:0,deep:'#1784c4',shallow:'#4fe6d8',foam:'#f4fffb'},
 shop:{stripeA:'#ff7a59',stripeB:'#fff6d8',wall:'#fff1d6',sign:'#1d6f80'},
 land(px,py,d){let s=Math.min(ell(px,py,420,450,390,425),ell(px,py,1395,450,360,425),ell(px,py,905,450,70,55))+(N(px,py,70)-.5)*36;if(d<44&&!(px>800&&px<1030&&Math.abs(py-450)>90))s=Math.min(s,d-44);return s},
 field(px,py,d){let s=this.land(px,py,d),n=N(px,py,110);
  if(s>0)return {h:-.4-Math.min(3.2,s/22),c:mix(0xf0dc9e,0x2a9db8,sstep(0,50,s))};
  if(s>-38)return {h:.2+sstep(0,-38,s)*.6,c:mix(0xf5e2a6,0xe8cf8f,n)};
  return {h:.85+n*.6*sstep(30,90,d)+sstep(-60,-170,s)*HILL(px,py,d,6),c:mix(0x6fc561,0x9bd877,n)}},
 build(o){
  scatter(o,{n:60,spacing:62,clear:38,ok:(x,y)=>{let s=this.land(x,y,o.dist(x,y));return s<-8&&s>-150}},(x,y)=>palm(o,x,y,.95+o.rand()*.35));
  // angurie e meloni giganti
  const T=o.T,stripes=canvasTex(o,256,64,(c,w,h)=>{c.fillStyle='#2f8f3a';c.fillRect(0,0,w,h);for(let k=0;k<12;k++){c.fillStyle=k%2?'#1f6b2b':'#7fcf6a';c.fillRect(k*w/12,0,w/24,h)}});
  const melon=(x,y,r,tint)=>{let b=G(o,x,y),m=new T.Mesh(new T.SphereGeometry(r,24,16),new T.MeshStandardMaterial({map:stripes,color:tint,roughness:.45}));m.position.set(b[0],b[1]+r*.85,b[2]);m.scale.y=.9;m.castShadow=true;o.scene.add(m);o.batch.add('cyl','#6b4a2b',[b[0],b[1]+r*1.72,b[2]],[.25,.9,.25])};
  for(let [x,y,r,t] of [[450,330,3.4,'#ffffff'],[430,470,4.6,'#ffffff'],[370,580,3.2,'#f4f08a'],[1310,340,3.4,'#ffffff'],[1450,410,4.8,'#e9f59a'],[1370,540,3.2,'#ffb05a']])if(o.dist(x,y)>40)melon(x,y,r,t);
  // ombrelloni, sdraio e stelle marine
  scatter(o,{n:14,spacing:110,clear:40,ok:(x,y)=>{let s=this.land(x,y,o.dist(x,y));return s<-4&&s>-36}},(x,y,k)=>{let b=G(o,x,y);o.batch.add('cyl6','#f4efe6',[b[0],b[1]+1.6,b[2]],[.14,3.2,.14]);o.batch.add('cone',['#ff6f7d','#ffd25c','#5ccfe0','#a98cff'][k%4],[b[0],b[1]+3.4,b[2]],[2.6,1,2.6]);o.batch.add('box','#ffffff',[b[0]+1.8,b[1]+.4,b[2]+.6],[1.2,.3,2.6])});
  scatter(o,{n:22,spacing:70,clear:30,ok:(x,y)=>{let s=this.land(x,y,o.dist(x,y));return s<-2&&s>-30}},(x,y)=>{let b=G(o,x,y);o.batch.add('cone4','#ff8c6a',[b[0],b[1]+.15,b[2]],[.9,.3,.9],o.rand()*6)});
  scatter(o,{n:18,spacing:80,clear:30,ok:(x,y)=>{let s=this.land(x,y,o.dist(x,y));return s>-6&&s<14}},(x,y)=>rock(o,x,y,.6+o.rand()*.8,'#a89c92'));
  // capanna tiki
  {let b=G(o,250,300);if(o.dist(250,300)>50){o.batch.add('box','#b9844f',[b[0],b[1]+1.6,b[2]],[5,3.2,4]);o.batch.add('cone','#e3c06a',[b[0],b[1]+4.2,b[2]],[4.4,2.6,4.4])}}
  // molo di partenza
  {for(let k=0;k<6;k++){let b=ground(130-k*16,840+k*12,.35);o.batch.add('box','#b98b5a',[b[0],b[1],b[2]],[4,.35,2.2],.6)}}
  // barche a vela
  for(let [x,y] of [[960,40],[880,860],[1760,820],[40,120]]){let b=ground(x,y,.1);o.batch.add('box','#ffffff',[b[0],b[1]+.4,b[2]],[4.4,.9,1.8]);o.batch.add('cone4','#ffefcf',[b[0]+.3,b[1]+3.2,b[2]],[1.6,4.4,.15])}
  label(o,'ISOLA DELL’ANGURIA',350,40,24,'rgba(255,255,255,.95)',.6);label(o,'ISOLA DEL MELONE',1400,40,24,'rgba(255,255,255,.95)',.6);label(o,'LAGUNA',905,380,20,'rgba(255,255,255,.85)',.4);
 }
};

const forest={
 clear:'#2f6f5a',sky:'#effbe6',groundLight:'#4a6b4c',hemi:1.1,sunI:3.5,tileH:1.3,tileR:2.5,tileBase:'#6e5a43',post:{strength:.45},
 path:{style:'cobble',main:'#f3e4c2',alt:'#d5b8f0',edge:'#a8875e',width:32,border:3,arrow:'#8b6a44',arrowGap:56},
 water:{level:0,deep:'#2a86a0',shallow:'#6ad8cc',foam:'#eafff6'},
 shop:{stripeA:'#e85a7a',stripeB:'#fff3dc',wall:'#fbecd2',sign:'#2f5d3f'},
 rivers:[[[-80,170],[60,110],[170,40],[240,-80]],[[1720,-80],[1680,120],[1650,330],[1700,520],[1770,700],[1880,900]]],
 water2(px,py){return Math.min(...this.rivers.map(r=>segD(px,py,r)))-(48+N(px,py,60)*24)},
 field(px,py,d){let w=this.water2(px,py),n=N(px,py,100);if(d<40)w=Math.max(w,40-d);
  if(w<0)return {h:-.6+Math.max(-2.6,w/16),c:mix(0x6f9f72,0x3b7a6a,sstep(0,-20,w))};
  return {h:.8+n*.7*sstep(36,110,d)+(w<20?-.4:sstep(20,90,w)*HILL(px,py,d,10)),c:mix(mix(0x5fa85a,0x8dc66b,n),0xd8c99a,w<14?.5:0)}},
 build(o){
  const pals=[['#2f7d4f','#4c9d58','#79c266'],['#2b6b45','#3f8a4c','#6ab35a'],['#3a8550','#5aa760','#9bd47a']];
  scatter(o,{n:o.mobile?150:220,spacing:36,clear:44,x0:-120,x1:MAP_W+120,y0:-80,y1:MAP_H+80,ok:(x,y)=>this.water2(x,y)>8&&(o.dist(x,y)>95||N(x,y,90)>.5)},(x,y,k)=>k%3?roundTree(o,x,y,.85+o.rand()*.45,pals[k%3]):pine(o,x,y,.9+o.rand()*.5));
  for(let [x,y,r] of [[510,256,'#c0604a'],[900,260,'#9a5ab8'],[480,480,'#c0604a'],[970,480,'#3f7fb8'],[760,720,'#c0604a'],[1310,670,'#b8743f']])if(free(o,x,y,40,40))house(o,x,y,1,'#f6e6c6',r,.8);
  scatter(o,{n:24,spacing:70,clear:34,ok:(x,y)=>this.water2(x,y)>10},(x,y,k)=>mushroom(o,x,y,.6+o.rand()*.6,['#e2566b','#d48db6','#f0a04b'][k%3],k%4===0?.6:0));
  scatter(o,{n:40,spacing:40,clear:26,ok:(x,y)=>this.water2(x,y)>6},(x,y)=>flowerPatch(o,x,y,['#ffffff','#ffd1e8','#fff08a','#c9b6ff']));
  // anello delle fate: cerchio di funghi luminosi
  for(let k=0;k<12;k++){let a=k/12*6.283,x=1260+Math.cos(a)*90,y=235+Math.sin(a)*60;if(o.dist(x,y)>26&&o.tileNear(x,y)>30)mushroom(o,x,y,.45,'#ff9ad5',1.4)}
  fireflies(o,o.mobile?50:90,(x,y)=>o.dist(x,y)>40,'#f3ff9a',.45);
  label(o,'BOSCO DEI FOLLETTI',510,330,18,'rgba(255,255,255,.95)',.5);label(o,'VIALE DEI FUNGHI',780,620,18,'rgba(255,255,255,.95)',.5);label(o,'PALUDE MAGICA',1310,740,18,'rgba(255,255,255,.95)',.5);label(o,'RADURA INIZIALE',290,22,18,'rgba(255,255,255,.95)',.5);
 }
};

const sleepy={
 clear:'#16204a',sky:'#a9b6ff',groundLight:'#2a2f5a',hemi:1.25,sun:'#c4ceff',sunI:2.4,rim:'#ffb6e8',rimI:.5,tileH:2.1,tileR:2.5,tileBase:'#5b4637',night:true,post:{strength:.75,sat:1.12},
 path:{style:'planks',main:'#d9b88f',alt:'#c7a9e6',edge:'#6b4a33',width:36,border:3,arrow:'#fff0c4',arrowGlow:.6,arrowGap:60,posts:true,postColor:'#5b3f2b',lamps:true,lampColor:'#ffcf6b',uvLen:28},
 water:{level:-.2,deep:'#0d2b55',shallow:'#2c6ea0',foam:'#9fd3ff'},
 shop:{stripeA:'#8a6cff',stripeB:'#fff3dc',wall:'#f3e3ff',sign:'#2a2060'},
 stream:[[1280,920],[1420,860],[1520,790],[1640,700],[1760,660],[1900,640]],
 field(px,py,d){let w=segD(px,py,this.stream)-(34+N(px,py,50)*16),n=N(px,py,90);if(d<40)w=Math.max(w,30);
  if(w<0)return {h:-.8+Math.max(-2.2,w/12),c:0x1f3d5c};
  return {h:.3+n*.9*sstep(40,120,d)+sstep(0,60,w)*HILL(px,py,d,8),c:mix(mix(0x2f6f6a,0x4a9a7a,n),0x5a4fa0,N(px+500,py,160)*.7)}},
 build(o){
  const T=o.T;
  // alberi giganti addormentati
  const giant=(x,y,s,canopy)=>{let b=G(o,x,y);o.batch.add('cyl','#6b4a3a',[b[0],b[1]+5*s,b[2]],[1.7*s,10*s,1.7*s]);for(let k=0;k<4;k++){let a=k*1.57+.4;o.batch.add('cyl','#5e4032',[b[0]+Math.cos(a)*1.6*s,b[1]+.5,b[2]+Math.sin(a)*1.6*s],[.7*s,1.4*s,.7*s],a,{rz:.6})}
   [[0,11,0,5.2],[3,10,1,3.6],[-3.2,10.5,-1,3.8],[.5,13.5,-.5,3.4]].forEach(([dx,dy,dz,r],k)=>o.batch.add('ico',canopy[k%canopy.length],[b[0]+dx*s,b[1]+dy*s,b[2]+dz*s],[r*s,r*.8*s,r*s],k,{foliage:.3}));
   if(o.rand()<.6){o.batch.add('box','#a07a5a',[b[0]+1.5*s,b[1]+7*s,b[2]+1.6*s],[3*s,2.2*s,2.4*s]);o.batch.add('cone4','#5a4aa0',[b[0]+1.5*s,b[1]+9*s,b[2]+1.6*s],[2.6*s,1.8*s,2.2*s],Math.PI/4);o.batch.add('box','#ffd27a',[b[0]+1.5*s,b[1]+7*s,b[2]+2.82*s],[.9*s,.9*s,.1],0,{em:'#ffc04a',ei:1.8,noShadow:true})}};
  scatter(o,{n:24,spacing:130,clear:56,tall:60,x0:-80,x1:MAP_W+80,y0:-60,y1:MAP_H+60},(x,y,k)=>giant(x,y,.75+o.rand()*.35,[['#6d55c9','#8a6be0','#b29cff'],['#2f7a7a','#3f9a8f','#78c7b0'],['#9a5ab8','#c27ad8','#e8a8f0']][k%3]));
  scatter(o,{n:o.mobile?60:110,spacing:40,clear:50,x0:-100,x1:MAP_W+100,y0:-60,y1:MAP_H+60},(x,y,k)=>roundTree(o,x,y,.7+o.rand()*.3,[['#3a2f7a','#5845a8','#7a65cc'],['#1f5a5a','#2f7a6a','#4fa08a']][k%2],.25));
  scatter(o,{n:30,spacing:60,clear:30},(x,y,k)=>mushroom(o,x,y,.5+o.rand()*.5,['#7ae0ff','#ff8ad8','#b4ff7a'][k%3],1.6));
  // liana tra le caselle 5 e 21
  {let a=o.coords[4],b=o.coords[20],pts=[];for(let k=0;k<=40;k++){let t=k/40,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,h=o.theme.tileH+3+Math.sin(t*Math.PI)*9;pts.push(new T.Vector3(...ground(x,y,h)))}
   let curve=new T.CatmullRomCurve3(pts),tube=new T.Mesh(new T.TubeGeometry(curve,60,.28,6,false),o.mat('#4fae6a',{em:'#2a7a3a',ei:.3}));tube.castShadow=true;o.scene.add(tube);for(let k=2;k<40;k+=3){let p=curve.getPoint(k/40);o.batch.add('octa','#7ad48a',[p.x,p.y-.2,p.z],[.9,.18,.45],k,{em:'#3a9a4a',ei:.25})}}
  // luna
  {let m=new T.Mesh(new T.CircleGeometry(6,40),new T.MeshBasicMaterial({color:'#fff3c8',toneMapped:false}));m.position.set(...ground(1560,40,16));m.lookAt(o.c.camera.position.clone().add(m.position));o.scene.add(m);
   let halo=new T.Mesh(new T.CircleGeometry(11,40),new T.MeshBasicMaterial({color:'#9aa8ff',transparent:true,opacity:.18,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));halo.position.copy(m.position);halo.quaternion.copy(m.quaternion);halo.position.y-=.1;o.scene.add(halo)}
  // stelle nel cielo notturno (bordo alto) e lucciole
  fireflies(o,o.mobile?70:130,()=>true,'#fff2a8',.32);
  label(o,'TERRAZZA DELLA LUNA',650,18,18,'rgba(255,240,200,.95)',.5);label(o,'VILLAGGIO DEI SOGNI',1360,40,18,'rgba(255,240,200,.95)',.5);
 }
};

const dinguz={
 clear:'#1d0a14',sky:'#fff2e0',groundLight:'#5a2a2a',hemi:1.05,sun:'#fff0d8',sunI:3.2,tileH:1.1,tileR:2.5,tileBase:'#6b3a2a',post:{strength:.5,warm:.08},terrainDetail:false,
 path:{style:'carpet',main:'#f6e8c6',alt:'#e2cdf2',edge:'#c99a3c',width:38,border:4,arrow:'#b8862f',arrowGap:56},
 shop:{stripeA:'#b3243f',stripeB:'#ffe9b0',wall:'#fff4e0',sign:'#5a1428',base:'#e8d4a8'},
 field(px,py,d){let inside=px>20&&px<1780&&py>10&&py<890;return {h:0,c:inside?0x7a1f2e:0x2e1418}},
 build(o){
  const T=o.T;
  let marble=canvasTex(o,256,256,(c,w,h)=>{for(let y=0;y<4;y++)for(let x=0;x<4;x++){c.fillStyle=(x+y)%2?'#efe6d6':'#ddd0bb';c.fillRect(x*64,y*64,64,64)}c.strokeStyle='rgba(180,150,100,.5)';c.lineWidth=2;for(let k=0;k<=4;k++){c.beginPath();c.moveTo(k*64,0);c.lineTo(k*64,256);c.stroke();c.beginPath();c.moveTo(0,k*64);c.lineTo(256,k*64);c.stroke()}},[18,9/SIN]);
  floorRect(o,0,0,1800,900,new T.MeshStandardMaterial({map:marble,roughness:.35,metalness:.05}),.02);
  let carpet=canvasTex(o,512,256,(c,w,h)=>{c.fillStyle='#8e1a30';c.fillRect(0,0,w,h);c.globalAlpha=.18;for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=32){c.fillStyle='#ffcf7a';c.beginPath();c.moveTo(x+16,y+4);c.lineTo(x+28,y+16);c.lineTo(x+16,y+28);c.lineTo(x+4,y+16);c.fill()}c.globalAlpha=1;c.strokeStyle='#e8b85a';c.lineWidth=8;c.strokeRect(10,10,w-20,h-20);c.lineWidth=3;c.strokeRect(24,24,w-48,h-48)});
  floorRect(o,70,95,1730,835,new T.MeshStandardMaterial({map:carpet,roughness:.95}),.06);
  // pareti del palazzo (fondo e lati) con finestre illuminate
  {let wallM=o.mat('#e9d6b4',{rough:.6}),trim=o.mat('#c99a3c',{metal:.6,rough:.3});const wall=(x0,y0,x1,y1)=>{let a=ground(x0,y0,0),b=ground(x1,y1,0),len=Math.hypot(b[0]-a[0],b[2]-a[2]),m=new T.Mesh(new T.BoxGeometry(len,16,1.6),wallM);m.position.set((a[0]+b[0])/2,8,(a[2]+b[2])/2);m.rotation.y=-Math.atan2(b[2]-a[2],b[0]-a[0]);m.receiveShadow=true;o.scene.add(m);let t=new T.Mesh(new T.BoxGeometry(len,1,2.2),trim);t.position.set(m.position.x,16.3,m.position.z);t.rotation.y=m.rotation.y;o.scene.add(t)};
   wall(-30,-40,1830,-40);wall(-30,-40,-30,1000);wall(1830,-40,1830,1000);
   for(let k=0;k<10;k++){let x=90+k*180,b=ground(x,-38,0);o.batch.add('box','#bfe6ff',[b[0],10,b[2]+.9],[6,7,.2],0,{em:'#9fd8ff',ei:.9,noShadow:true});o.batch.add('box','#c99a3c',[b[0],10,b[2]+1],[.4,7,.3],0,{metal:.6})}
   for(let k=0;k<6;k++)for(let x of [-28,1828]){let b=ground(x,40+k*170,0);o.batch.add('box','#bfe6ff',[b[0]+(x<0?.9:-.9),10,b[2]],[.2,7,6],0,{em:'#9fd8ff',ei:.9,noShadow:true})}
   floorRect(o,-600,-40,2400,1600,new T.MeshStandardMaterial({color:'#3a2018',roughness:.6}),-.05)}
  // parete di fondo con colonne d'oro e tende
  for(let k=0;k<9;k++){let x=60+k*210,b=ground(x,22,0);o.batch.add('cyl','#e8c25a',[b[0],b[1]+5,b[2]],[1.1,10,1.1],0,{metal:.6});o.batch.add('box','#f6dc8a',[b[0],b[1]+10.3,b[2]],[2.8,.6,2.8],0,{metal:.6});if(k<8){let c=ground(x+105,14,0);o.batch.add('box','#7d1229',[c[0],c[1]+6,c[2]],[18,8,.6]);o.batch.add('cone','#9b1a36',[c[0]-4.5,c[1]+9,c[2]+.4],[4.5,4.5,1],0,{rz:Math.PI});o.batch.add('cone','#9b1a36',[c[0]+4.5,c[1]+9,c[2]+.4],[4.5,4.5,1],0,{rz:Math.PI})}}
  // gran salone: ruota con stella al centro
  {let tex=canvasTex(o,512,512,(c,w)=>{let cx=w/2,cols=['#c0392b','#1f7a4a','#2c3e8f','#d4a017','#8e2a6a','#1f8a8a'];for(let k=0;k<24;k++){c.fillStyle=cols[k%cols.length];c.beginPath();c.moveTo(cx,cx);c.arc(cx,cx,250,k/24*6.283,(k+1)/24*6.283);c.fill();c.save();c.translate(cx,cx);c.rotate((k+.5)/24*6.283);c.fillStyle='#fff4c8';c.font='bold 34px serif';c.textAlign='center';c.fillText('★',200,12);c.restore()}c.fillStyle='#3a1a24';c.beginPath();c.arc(cx,cx,120,0,6.283);c.fill();c.strokeStyle='#f0c860';c.lineWidth=10;c.stroke();c.fillStyle='#ffd25a';c.font='bold 150px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('★',cx,cx+8)});
   let p=ground(900,420,.2),base=new T.Mesh(new T.CylinderGeometry(17.5,18.5,1.2,64),o.mat('#c9973a',{metal:.6,rough:.3}));base.position.set(p[0],p[1]+.6,p[2]);base.receiveShadow=base.castShadow=true;o.scene.add(base);
   let wheel=new T.Mesh(new T.CylinderGeometry(16,16,.5,64),[o.mat('#d6a74a',{metal:.6,rough:.3}),new T.MeshStandardMaterial({map:tex,roughness:.35,metalness:.15}),o.mat('#d6a74a')]);wheel.position.set(p[0],p[1]+1.4,p[2]);wheel.receiveShadow=true;o.scene.add(wheel);
   let rimT=new T.Mesh(new T.TorusGeometry(16.6,.55,10,80),o.mat('#ffd770',{metal:.7,rough:.25,em:'#a87414',ei:.25}));rimT.rotation.x=-Math.PI/2;rimT.position.set(p[0],p[1]+1.7,p[2]);o.scene.add(rimT);
   for(let k=0;k<32;k++){let a=k/32*6.283;o.batch.add('ball','#fff4b8',[p[0]+Math.cos(a)*16.6,p[1]+2.2,p[2]+Math.sin(a)*16.6],[.32,.32,.32],0,{em:'#ffd860',ei:2,noShadow:true})}
   o.anim.push(t=>{wheel.rotation.y=t*.15})}
  // salotti, piante, lampade e schermi
  const sofa=(x,y,c)=>{let b=G(o,x,y);o.batch.add('box',c,[b[0],b[1]+.8,b[2]],[6,1.6,2.6]);o.batch.add('box',c,[b[0],b[1]+1.8,b[2]-1],[6,2,.7]);o.batch.add('cyl','#f0c860',[b[0],b[1]+.7,b[2]+3],[1.4,1.4,1.4],0,{metal:.5})};
  for(let [x,y,c] of [[330,180,'#6a2a8a'],[1470,180,'#2a5a8a'],[330,740,'#2a6a4a'],[1470,740,'#8a5a2a']])if(o.dist(x,y)>40)sofa(x,y,c);
  const potPalm=(x,y)=>{let b=G(o,x,y);o.batch.add('cyl','#e3b54a',[b[0],b[1]+1,b[2]],[1.4,2,1.4],0,{metal:.6});for(let k=0;k<7;k++){let a=k/7*6.283;o.batch.add('octa',k%2?'#3f8f4a':'#5fae5a',[b[0]+Math.cos(a)*1.6,b[1]+3,b[2]+Math.sin(a)*1.6],[2.2,.25,.7],a,{rz:-.5,foliage:.15})}};
  scatter(o,{n:14,spacing:150,clear:40,x0:40,x1:1760,y0:60,y1:870},(x,y)=>potPalm(x,y));
  scatter(o,{n:16,spacing:130,clear:34,x0:40,x1:1760,y0:60,y1:870},(x,y)=>{let b=G(o,x,y);o.batch.add('cyl6','#c9973a',[b[0],b[1]+2.2,b[2]],[.2,4.4,.2],0,{metal:.6});o.batch.add('cone','#fff0c8',[b[0],b[1]+4.6,b[2]],[1.2,1.2,1.2],0,{em:'#ffd98a',ei:1.2})});
  for(let [x,y] of [[500,450],[1300,450]])if(o.dist(x,y)>40){let b=G(o,x,y),scr=canvasTex(o,256,160,(c,w,h)=>{c.fillStyle='#102a2a';c.fillRect(0,0,w,h);c.strokeStyle='#5fffb0';c.lineWidth=8;c.beginPath();c.moveTo(16,130);c.lineTo(70,100);c.lineTo(120,112);c.lineTo(170,60);c.lineTo(236,24);c.stroke();c.strokeStyle='#e8c25a';c.lineWidth=6;c.strokeRect(4,4,w-8,h-8)});
   o.batch.add('box','#3a2a2a',[b[0],b[1]+1.5,b[2]],[.6,3,.6]);let m=new T.Mesh(new T.PlaneGeometry(8,5),new T.MeshStandardMaterial({map:scr,emissive:'#ffffff',emissiveMap:scr,emissiveIntensity:.8}));m.position.set(b[0],b[1]+5.2,b[2]);m.rotation.x=-.35;o.scene.add(m)}
  // monete d'oro sparse
  scatter(o,{n:30,spacing:60,clear:28,x0:60,x1:1740,y0:90,y1:840},(x,y)=>{let b=G(o,x,y);for(let k=0;k<3;k++)o.batch.add('cyl','#ffd24a',[b[0]+k*.3,b[1]+.15+k*.28,b[2]],[.7,.25,.7],0,{metal:.7,em:'#a06a10',ei:.2})});
  label(o,'DINGUZ IMPRENDITORI',900,52,30,'#ffe7a8',.3,'800');label(o,'GRAN SALONE',900,640,18,'rgba(255,231,168,.9)',.3);
 }
};

const marika={
 clear:'#1e0b24',sky:'#ffe9f4',groundLight:'#4a2440',hemi:1.0,sun:'#ffe4c8',sunI:3,rim:'#ff9ad8',rimI:.6,tileH:1.15,tileR:2.5,tileBase:'#5a3248',post:{strength:.6,sat:1.1},terrainDetail:false,
 path:{style:'cobble',main:'#f7e7c9',alt:'#e6cdf0',edge:'#b98a4a',width:38,border:4,arrow:'#a8742f',arrowGap:56},
 shop:{stripeA:'#7a3cc2',stripeB:'#ffe2a0',wall:'#fff0e4',sign:'#4a1a5a',base:'#d9b88a'},
 field(px,py,d){let inside=px>-10&&px<1810&&py>-10&&py<910;if(inside)return {h:0,c:0x5a2a4a};let n=N(px,py,140);return {h:-.2+HILL(px,py,220,4)*sstep(60,260,Math.max(-px,px-1800,-py,py-900)),c:mix(0x9a6a58,0x7a4a50,n)}},
 build(o){
  const T=o.T;
  let floor=canvasTex(o,256,256,(c,w,h)=>{c.fillStyle='#9a4f78';c.fillRect(0,0,w,h);c.strokeStyle='rgba(255,210,170,.28)';c.lineWidth=4;for(let k=-4;k<8;k++){c.beginPath();c.moveTo(k*64,0);c.lineTo(k*64+256,256);c.stroke();c.beginPath();c.moveTo(k*64+256,0);c.lineTo(k*64,256);c.stroke()}c.fillStyle='rgba(255,220,170,.35)';for(let y=0;y<4;y++)for(let x=0;x<4;x++){c.beginPath();c.arc(x*64+32,y*64,4,0,6.283);c.fill()}},[14,7/SIN]);
  floorRect(o,0,0,1800,900,new T.MeshStandardMaterial({map:floor,roughness:.7}),.02);
  // mura del bazar con archi e lanterne
  for(let k=0;k<=12;k++){let x=k*150;for(let y of [8]){let b=ground(x,y,0);o.batch.add('box','#6a2a52',[b[0],b[1]+2.5,b[2]],[15,5,2]);o.batch.add('cone4','#e0a64a',[b[0],b[1]+5.6,b[2]],[1,1.2,1],Math.PI/4,{metal:.5})}}
  for(let k=0;k<7;k++)for(let x of [8,1792]){let y=k*150,b=ground(x,y,0);o.batch.add('box','#6a2a52',[b[0],b[1]+2.5,b[2]],[2,5,15/SIN])}
  // tende del mercato
  const tent=(x,y,c1,c2,s=1)=>{let b=G(o,x,y);s*=1.25;o.batch.add('cyl','#fff0dc',[b[0],b[1]+1.4*s,b[2]],[3.6*s,2.8*s,3.6*s]);o.batch.add('cone',c1,[b[0],b[1]+5*s,b[2]],[4.2*s,4.6*s,4.2*s],o.rand());o.batch.add('torus',c2,[b[0],b[1]+2.95*s,b[2]],[4.3*s,4.3*s,1.4*s],0,{rx:-Math.PI/2});o.batch.add('cone','#ffd86a',[b[0],b[1]+7.6*s,b[2]],[.25*s,1.2*s,.25*s]);o.batch.add('ball','#ffd86a',[b[0],b[1]+6.3*s,b[2]],[.45*s,.45*s,.45*s],0,{em:'#ffc04a',ei:1.5});for(let k=-1;k<=1;k++)o.batch.add('ball',c2,[b[0]+k*1.8*s,b[1]+1.7*s,b[2]+2.6*s],[.6*s,.6*s,.6*s],0,{em:c2,ei:.25})};
  [[380,310,'#e85a8a','#ffd25a'],[1420,310,'#5a7ae8','#7affd8'],[350,610,'#e8a65a','#ff8aa8'],[1440,610,'#8a5ae8','#ffd25a']].forEach(([x,y,a,b])=>{if(o.dist(x,y)>45)tent(x,y,a,b)});
  scatter(o,{n:14,spacing:140,clear:52,x0:60,x1:1740,y0:60,y1:850},(x,y,k)=>tent(x,y,['#e85a8a','#5a7ae8','#e8a65a','#8a5ae8','#3ab89a'][k%5],['#ffd25a','#7affd8','#ff8aa8'][k%3],.7));
  // tappeti
  const rugTex=(a,b)=>canvasTex(o,256,128,(c,w,h)=>{c.fillStyle=a;c.fillRect(0,0,w,h);c.strokeStyle=b;c.lineWidth=8;c.strokeRect(8,8,w-16,h-16);c.fillStyle=b;for(let k=0;k<3;k++){c.beginPath();let x=64+k*64;c.moveTo(x,24);c.lineTo(x+26,64);c.lineTo(x,104);c.lineTo(x-26,64);c.fill()}});
  for(let [x,y,a,b] of [[380,130,'#5a2a8a','#ffcf6a'],[1420,130,'#8a2a3a','#ffcf6a'],[570,570,'#3a2a7a','#f0a0d0'],[1220,570,'#7a2a4a','#9ae0ff']])if(o.dist(x,y)>30)floorRect(o,x-90,y-34,x+90,y+34,new T.MeshStandardMaterial({map:rugTex(a,b),roughness:.95}),.09);
  // fontana centrale
  {let p=ground(900,560,0),rim=new T.Mesh(new T.TorusGeometry(11,1.1,10,48),o.mat('#ead2ab',{rough:.5}));rim.rotation.x=-Math.PI/2;rim.position.set(p[0],p[1]+1,p[2]);rim.castShadow=true;o.scene.add(rim);
   let wat=new T.Mesh(new T.CircleGeometry(10.6,48),new T.MeshStandardMaterial({color:'#3fc8e8',emissive:'#1a90c0',emissiveIntensity:.5,roughness:.1,metalness:.2}));wat.rotation.x=-Math.PI/2;wat.position.set(p[0],p[1]+1.2,p[2]);o.scene.add(wat);
   o.batch.add('cyl','#ead2ab',[p[0],p[1]+2.6,p[2]],[1.2,3,1.2]);o.batch.add('cyl','#ead2ab',[p[0],p[1]+4.2,p[2]],[3,.5,3]);o.batch.add('ball','#8ff0ff',[p[0],p[1]+5.4,p[2]],[1.2,1.2,1.2],0,{em:'#5ad8ff',ei:1.4});o.anim.push(t=>{wat.material.emissiveIntensity=.45+.15*Math.sin(t*2)})}
  // portale di Marika: tre porte magiche in alto
  for(let [x,c] of [[790,'#5ad0ff'],[900,'#c08aff'],[1010,'#ff8ad0']]){let b=ground(x,24,0);o.batch.add('box','#5a2a62',[b[0],b[1]+3.4,b[2]],[7.4,6.8,1.6]);o.batch.add('box',c,[b[0],b[1]+3,b[2]+.85],[4.6,5.4,.2],0,{em:c,ei:1.4,noShadow:true});o.batch.add('cone','#f0c25a',[b[0],b[1]+7.6,b[2]],[3.9,2.4,1],0,{metal:.5})}
  // lanterne sospese
  scatter(o,{n:o.mobile?26:40,spacing:90,clear:26,x0:30,x1:1770,y0:30,y1:870},(x,y,k)=>{let b=G(o,x,y);o.batch.add('cyl6','#4a2a3a',[b[0],b[1]+2.5,b[2]],[.14,5,.14]);o.batch.add('octa',['#ffcf5a','#ff8a6a','#ffb0e0','#9ae0ff'][k%4],[b[0],b[1]+5.4,b[2]],[.8,1.2,.8],0,{em:['#ffb03a','#ff6a4a','#ff8ad0','#5ad0ff'][k%4],ei:2.2})});
  fireflies(o,o.mobile?40:70,()=>true,'#ffd8a8',.4);
  // la città fuori dalle mura: case di terracotta e palme
  for(let k=0;k<(o.mobile?40:70);k++){let x=-300+o.rand()*2400,y=-260+o.rand()*1500;if(x>-40&&x<1840&&y>-40&&y<940)continue;let b=ground(x,y,o.heightAt(x,y)),w=4+o.rand()*4,hh=4+o.rand()*6;o.batch.add('box',['#e8c08a','#d9a06a','#f0d4a8','#c98a5a'][k%4],[b[0],b[1]+hh/2,b[2]],[w,hh,w*.9]);o.batch.add('cyl',['#f2e2c4','#e8b880'][k%2],[b[0],b[1]+hh+.8,b[2]],[w*.35,1.6,w*.35]);if(k%3===0)o.batch.add('ball','#ffd88a',[b[0],b[1]+hh*.6,b[2]+w*.46],[.5,.7,.1],0,{em:'#ffb84a',ei:1.4,noShadow:true})}
  for(let k=0;k<30;k++){let x=-250+o.rand()*2300,y=-220+o.rand()*1400;if(x>-60&&x<1860&&y>-60&&y<960)continue;palm(o,x,y,1.2)}
  label(o,'BAZAR DI MARIKA',900,64,30,'#ffe2a8',.3,'800');label(o,'SPEZIE E POZIONI',380,250,16,'rgba(255,230,190,.95)',.3);label(o,'GEMME E INCANTI',1420,250,16,'rgba(255,230,190,.95)',.3);
 }
};

const bedroom={
 clear:'#160806',sky:'#ffb48a',groundLight:'#3a1208',hemi:.85,sun:'#ffd6b0',sunI:2.6,rim:'#ff6a2a',rimI:.9,tileH:1.45,tileR:2.5,tileBase:'#2a2024',post:{strength:.7,warm:.15,sat:1.1},
 path:{style:'cobble',main:'#7a6d74',alt:'#8a6f86',edge:'#2a2024',width:40,border:5,arrow:'#ffc27a',arrowGlow:.9,arrowGap:56},
 water:{lava:true,level:-.35,emissive:'#ff4a12',ei:.16},
 shop:{stripeA:'#ff6a2a',stripeB:'#ffe2b0',wall:'#f1e2d6',sign:'#3a1410',base:'#6a5050'},
 pits:[[900,90],[480,290],[1090,280],[1320,390],[480,470],[900,550],[650,660],[1150,660],[900,890],[700,170],[1290,580]],
 land(px,py,d){let s=ell(px,py,885,455,650,440)+(N(px,py,80)-.5)*40;if(d<50)s=Math.min(s,d-50);return s},
 field(px,py,d){let s=this.land(px,py,d),n=N(px,py,70);
  if(s>0){let m=sstep(230,420,s)*(9+N(px,py,150)*12);return {h:-.6-Math.min(2.4,s/20)+m+(m>0?2.4:0)*sstep(230,260,s),c:m>1?mix(0x2a2024,0x4a3a3a,N(px,py,60)):0x1a0c0a}}
  let edge=sstep(-30,0,s);return {h:1+n*.8*sstep(40,100,d)-edge*.5+sstep(-50,-150,s)*HILL(px,py,d,5),c:mix(mix(0x3b3236,0x52464a,n),0x6a2a1a,edge*.8)}},
 build(o){
  const T=o.T;
  // vulcani fuori dall'isola
  const volcano=(x,y,s)=>{let b=ground(x,y,-.4);o.batch.add('cone','#3a2c2c',[b[0],b[1]+5*s,b[2]],[7*s,10*s,7*s],o.rand()*6);o.batch.add('cone','#2a1f20',[b[0]+1,b[1]+3*s,b[2]+1],[8*s,6*s,8*s],o.rand()*6);
   let cr=new T.Mesh(new T.CylinderGeometry(1.6*s,1.6*s,.3,16),lavaMat);cr.position.set(b[0],b[1]+9.9*s,b[2]);o.scene.add(cr);
   o.batch.add('box','#ff7a2a',[b[0]+1.2*s,b[1]+6*s,b[2]+3*s],[.6*s,6*s,.3],0,{em:'#ff5a10',ei:2.4,rz:.35,noShadow:true});smoke(o,x,y,10*s-.4,5,s*.8)};
  const lavaMat=o.lavaRock(new T.MeshStandardMaterial({color:'#2a0d08',emissive:'#ff5a12',emissiveIntensity:1.6,roughness:.6}));
  for(let [x,y,s] of [[150,170,1],[1660,150,1.1],[170,720,1.05],[1650,700,1],[1520,880,.7],[360,900,.7],[60,460,.8],[1760,440,.75]])volcano(x,y,s);
  // pozze di lava sull'isola
  for(let [x,y] of this.pits){if(o.dist(x,y)<38)continue;let b=G(o,x,y),r=2.6+o.rand()*1.2,pit=new T.Mesh(new T.CylinderGeometry(r,r*.9,.3,20),lavaMat);pit.position.set(b[0],b[1]+.05,b[2]);pit.scale.z=1/SIN;o.scene.add(pit);o.batch.add('torus','#2a2024',[b[0],b[1]+.1,b[2]],[r,r/SIN,1.2],0,{rx:-Math.PI/2});smoke(o,x,y,b[1]+1,3,.45,'#7a6a66')}
  scatter(o,{n:50,spacing:50,clear:36,ok:(x,y)=>this.land(x,y,o.dist(x,y))<-10},(x,y)=>rock(o,x,y,.6+o.rand()*1.1,['#2f2629','#463b3f','#5a4c50'][Math.floor(o.rand()*3)]));
  scatter(o,{n:22,spacing:90,clear:36,ok:(x,y)=>this.land(x,y,o.dist(x,y))<-12},(x,y,k)=>crystal(o,x,y,.7+o.rand()*.5,['#ff7a3a','#b06aff','#ff3a6a'][k%3]));
  scatter(o,{n:26,spacing:80,clear:10,ok:(x,y)=>this.land(x,y,o.dist(x,y))>30},(x,y)=>rock(o,x,y,.8+o.rand()*1.6,'#2a2022'));
  o.anim.push(t=>{lavaMat.emissiveIntensity=1.5+Math.sin(t*2.3)*.2});
  label(o,'PARTENZA',900,610,16,'rgba(255,214,170,.9)',.4);
 }
};

export const THEMES={city,tropical,forest,sleepy,dinguz,marika,bedroom};
// usati dalle mappe realistiche (party-board-real.js)
export {H,noise,fbm,N,mix,sstep,ell,rrect,segD,HILL,hex,free,scatter,G,roundTree,pine,palm,rock,house,mushroom,lamp,flowerPatch,crystal,label,canvasTex,floorRect,smoke,fireflies};
