
/* Local-only visual choreography for Dice Island. All timing is derived from shared event timestamps. */
export function islandFxKind(last){
 if(!last)return '';
 if(last.fx)return last.fx;
 if(last.dice)return last.dice.extras?.length?'double':'dice';
 if(last.trial)return (last.from===120?'summit':'gate')+(last.success?'Win':'Fail');
 if(last.msg?.includes('ERUZIONE'))return 'volcano';
 if(last.effect){if(last.msg?.startsWith('Statua'))return last.msg.includes('blu')?'statueBlue':'statueRed';if(last.msg?.startsWith('Scorciatoia'))return 'shortcut';return last.msg?.includes('blu')?'blue':'red'}
 return '';
}
export const ALIEN_SWAP_AT=900;
export function islandFxTiming(last){
 let kind0=islandFxKind(last);
 if(kind0==='ufo'||kind0==='psychic'){let none=!last.faces?.length,ufo=kind0==='ufo',lead=none?1700:ufo?3900:2900,move=ufo?Math.min(3000,(last.path?.length||0)*320):0,tail=none?1300:ufo?1700:3000;return {kind:kind0,lead,move,tail,total:lead+move+tail}}
 let kind=kind0,lead={vine:1300,slip:1300,mushroom:900,banana:1100,tribe:1500,tribeSteal:1800,tribeAngry:1500,tribeSkip:600,plant:1500,plantFed:1300,toucan:1600,hive:1600,hiveHoney:900,firefly:1300,storm:0,gatePaid:1300,chest:1900,chestTrap:1900,chestSafe:700,cable:1300,monkey:1700,duel:2300,bottle:1500,shield:1300,gateSafe:900,dice:1250,double:1800,blue:1100,red:1100,statueBlue:1800,statueRed:1800,shortcut:1450,volcano:0,gateWin:2100,gateFail:2100,summitWin:0,summitFail:0}[kind]??550;
 let move=Math.min(8400,(last?.path?.length||0)*(kind==='gateWin'||kind==='gateFail'?285:kind==='shortcut'||kind==='cable'||kind==='vine'||kind==='tribe'?170:kind==='mushroom'?190:kind==='duel'||kind==='hive'?300:220)),tail={vine:1000,slip:900,mushroom:800,banana:2200,tribe:1000,tribeSteal:2000,tribeAngry:900,tribeSkip:1500,plant:900,plantFed:2000,toucan:2000,hive:1100,hiveHoney:1500,firefly:2500,storm:4200,gatePaid:900,chest:1100,chestTrap:1000,cable:1100,monkey:1100,duel:1300,bottle:2600,shield:2400,gateSafe:2300,volcano:4400,summitWin:4800,summitFail:3200,gateWin:950,gateFail:850,statueBlue:1000,statueRed:1000,blue:850,red:850,shortcut:1000}[kind]??650;
 return {kind,lead,move,tail,total:lead+move+tail}
}
const specs={blue:['FORTUNA!','#46d8ff','+'],red:['SFORTUNA!','#ff526e','−'],statueBlue:['BENEDIZIONE DELLA STATUA','#55e8ff','◆'],statueRed:['MALEDIZIONE DELLA STATUA','#f96e8c','◆'],shortcut:['SCORCIATOIA SEGRETA','#56ffc5','↗'],volcano:['ERUZIONE VULCANICA','#ff8539','♨'],gateWin:['PROVA SUPERATA','#7bffc1','✓'],gateFail:['PROVA FALLITA','#ff7585','✕'],summitWin:['VETTA CONQUISTATA','#ffe07a','★'],summitFail:['IL SANTUARIO RESTA CHIUSO','#b9a2ff','✦'],double:['DOPPIO!','#f9dc79','🎲'],ufo:['ATTACCO ALIENO','#74ff8f','🛸'],psychic:['LO PSICHICO','#ff8be6','🔮'],dice:['LANCIO DEI DADI','#e9d8a1','🎲'],chest:['TESORO DEL PIRATA','#ffc54a','🧰'],chestTrap:['TRAPPOLA NEL FORZIERE','#ff6a52','🧰'],chestSafe:['FORZIERE IGNORATO','#e9d8a1','🚶'],cable:['TELEFERICA','#7fe9d6','🚡'],monkey:['SCIMMIA DISPETTOSA','#e0a060','🐒'],duel:['SFIDA VS','#ff9a5c','⚔️'],bottle:['MESSAGGIO IN BOTTIGLIA','#9fdcff','🍾'],shield:['CONCHIGLIA SCUDO','#ffd6f0','🐚'],gateSafe:['GIRO LUNGO','#c6e6a8','🧭'],vine:['VOLO SULLA LIANA','#6dff8f','🌿'],slip:['LIANA SCIVOLOSA','#ff6f7f','☔'],mushroom:['FUNGO RIMBALZINO','#ff8fb0','🍄'],banana:['BANANE!','#ffd84a','🍌'],tribe:['LA TRIBÙ TI LANCIA','#e8a868','🐒'],tribeSteal:['SCIMMIE LADRE','#e8a868','🐒'],tribeAngry:['SCIMMIE OFFESE','#ff7a6a','🐒'],tribeSkip:['NIENTE AFFARE','#e9d8a1','🐒'],plant:['PIANTA CARNIVORA','#d76bff','🌺'],plantFed:['PIANTA DISTRATTA','#e9b3ff','🍌'],toucan:['TUCANO POSTINO','#ffad4a','🦜'],hive:['SCIAME DI API','#ffd21f','🐝'],hiveHoney:['MIELE','#ffd21f','🍯'],firefly:['LUCCIOLE','#c8ff6a','✨'],storm:['TEMPORALE','#8fb4ff','⛈️'],gatePaid:['AIUTO DELLE SCIMMIE','#ffd84a','🐒']};
export function islandFxInfo(last){let k=islandFxKind(last),s=specs[k];return s?{kind:k,title:s[0],color:s[1],icon:s[2]}:null}
export function createIslandFx(T,scene,point,scenery,opts={}){
 const group=new T.Group();scene.add(group);group.visible=false;
 const material=new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:1,depthWrite:false,blending:T.AdditiveBlending});
 const solid=new T.MeshStandardMaterial({color:'#ffd47e',emissive:'#ffbc63',emissiveIntensity:.3,roughness:.65});
 const mesh=(g,m=material,parent=group)=>{let o=new T.Mesh(g,m);parent.add(o);return o};
 const rings=Array.from({length:3},()=>{let m=mesh(new T.TorusGeometry(1,.065,6,40));m.rotation.x=-Math.PI/2;return m});
 const diceGroup=new T.Group();group.add(diceGroup);let diceBodies=[];for(let i=0;i<2;i++){let g=new T.Group();diceGroup.add(g);let body=mesh(new T.BoxGeometry(1.7,1.7,1.7),new T.MeshStandardMaterial({color:i?'#8ce9ff':'#fff0c1',roughness:.5}),g);for(let face=0;face<6;face++){let faceGroup=new T.Group();g.add(faceGroup);let pos=[[0,0,.86],[0,0,-.86],[.86,0,0],[-.86,0,0],[0,.86,0],[0,-.86,0]][face];faceGroup.position.set(...pos);if(face===1)faceGroup.rotation.y=Math.PI;if(face===2)faceGroup.rotation.y=Math.PI/2;if(face===3)faceGroup.rotation.y=-Math.PI/2;if(face===4)faceGroup.rotation.x=-Math.PI/2;if(face===5)faceGroup.rotation.x=Math.PI/2;let pts=[[],[[0,0]],[[-.42,-.42],[.42,.42]],[[-.42,-.42],[0,0],[.42,.42]],[[-.42,-.42],[.42,.42],[-.42,.42],[.42,-.42]],[[-.42,-.42],[.42,.42],[-.42,.42],[.42,-.42],[0,0]],[[-.42,-.48],[.42,-.48],[-.42,0],[.42,0],[-.42,.48],[.42,.48]]][face+1];for(let [x,y] of pts){let dot=mesh(new T.SphereGeometry(.105,8,6),new T.MeshBasicMaterial({color:'#23333d'}),faceGroup);dot.position.set(x,y,0)}}diceBodies.push(g)}
 const portal=mesh(new T.TorusGeometry(2.6,.15,8,48));portal.position.y=2.8;
 const beamMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{time:{value:0},color:{value:new T.Color()},power:{value:1}},
  vertexShader:'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 w=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-w.xyz);gl_Position=projectionMatrix*w;}',
  fragmentShader:'uniform float time;uniform vec3 color;uniform float power;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float rim=pow(clamp(1.-abs(dot(vN,vV)),0.,1.),1.5);float bands=.6+.4*sin(vUv.y*26.-time*7.+vUv.x*6.283*2.);float fade=smoothstep(1.,.05,vUv.y)*smoothstep(0.,.06,vUv.y);gl_FragColor=vec4(color*(1.4+rim*2.6),(.12+rim*.75)*bands*fade*power);}'});
 const beam=mesh(new T.CylinderGeometry(.8,2.4,1,32,1,true),beamMat);beam.position.y=3;
 // Rune circle printed on a canvas: used under statues, shortcuts and the summit.
 const runeCanvas=document.createElement('canvas');runeCanvas.width=runeCanvas.height=256;{let c=runeCanvas.getContext('2d');c.translate(128,128);c.strokeStyle='#fff';c.fillStyle='#fff';c.lineWidth=5;for(let r of [118,92,60]){c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()}c.lineWidth=3;for(let k=0;k<6;k++){let a=k*Math.PI/3;c.beginPath();c.moveTo(Math.cos(a)*92,Math.sin(a)*92);c.lineTo(Math.cos(a+2.094)*92,Math.sin(a+2.094)*92);c.stroke()}c.font='bold 20px serif';c.textAlign='center';c.textBaseline='middle';let glyphs='ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ';for(let k=0;k<16;k++){let a=k/16*Math.PI*2;c.save();c.rotate(a);c.fillText(glyphs[k],0,-105);c.restore()}}
 const runeTex=new T.CanvasTexture(runeCanvas);const runeMat=new T.MeshBasicMaterial({map:runeTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
 const rune=new T.Mesh(new T.PlaneGeometry(1,1),runeMat);rune.rotation.x=-Math.PI/2;scene.add(rune);rune.visible=false;
 // Eye rays from the statue to the explorer.
 const rayMat=beamMat.clone();rayMat.uniforms={time:beamMat.uniforms.time,color:{value:new T.Color()},power:{value:1}};const rays=[0,1].map(()=>{let o=new T.Mesh(new T.CylinderGeometry(.09,.18,1,10,1,true),rayMat);scene.add(o);o.visible=false;return o});
 const up=new T.Vector3(0,1,0),va=new T.Vector3(),vb=new T.Vector3(),dir=new T.Vector3();
 function stretch(o,a,b){dir.subVectors(b,a);let l=dir.length();o.position.copy(a).addScaledVector(dir,.5);o.scale.set(1,l,1);o.quaternion.setFromUnitVectors(up,dir.normalize())}
 const gems=Array.from({length:38},()=>mesh(new T.OctahedronGeometry(.25)));
 const stars=Array.from({length:12},()=>mesh(new T.BoxGeometry(.30,.12,.48),solid));
 const zoneMotes=Array.from({length:18},()=>mesh(new T.SphereGeometry(.19,8,6)));const stoneMotes=Array.from({length:12},()=>mesh(new T.DodecahedronGeometry(.25),solid));
 const path=new T.BufferGeometry();const lineMat=new T.LineBasicMaterial({color:'#ffe78b',transparent:true,opacity:0});let line=new T.Line(path,lineMat);scene.add(line);line.visible=false;
 const volcano=new T.Group();scene.add(volcano);volcano.visible=false;let lavaMat=new T.MeshBasicMaterial({color:'#ff6e26',transparent:true,opacity:1,depthWrite:false});
 lavaMat.color.setRGB(4.2,1.1,.12);const sparks=Array.from({length:44},()=>mesh(new T.IcosahedronGeometry(.42,0),lavaMat,volcano));
 const fountainMat=beamMat.clone();fountainMat.uniforms={time:beamMat.uniforms.time,color:{value:new T.Color(2.2,.55,.06)},power:{value:1}};const fountain=mesh(new T.CylinderGeometry(1.2,3.2,1,32,1,true),fountainMat,volcano);fountain.geometry.translate(0,.5,0);
 const smokeMat=new T.SpriteMaterial({map:opts.puff||null,color:'#5a4f54',transparent:true,opacity:.75,depthWrite:false});const puffs=Array.from({length:16},()=>{let o=new T.Sprite(smokeMat);volcano.add(o);return o});
 const shockMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});shockMat.color.setRGB(1.5,.42,.05);let shock=mesh(new T.TorusGeometry(1,.09,6,64),shockMat,volcano);shock.rotation.x=-Math.PI/2;
 let current=-1;
 function hide(){group.visible=false;line.visible=false;volcano.visible=false;rune.visible=false;rays.forEach(o=>o.visible=false)}
 function tick(last,age,pawn,statues,gates,stage){
  let info=islandFxInfo(last),timing=islandFxTiming(last);if(!info||age<0||age>timing.total||stage!=='move'||info.kind==='ufo'||info.kind==='psychic'){hide();return}
  let k=info.kind,progress=Math.max(0,Math.min(1,age/timing.total)),p=point(last.from),travelling=age>=timing.lead&&timing.move>0&&age<timing.lead+timing.move;
  const statue=statues[last.from],gate=gates[last.from],origin=statue&&k.startsWith('statue')&&age<timing.lead?statue.g.position:travelling&&pawn?pawn.position:p;
  group.position.set(origin.x,origin.y+.35,origin.z);group.visible=true;
  material.color.set(info.color).multiplyScalar(2.3);material.opacity=Math.min(1,(1-progress)*2+.15);beamMat.uniforms.time.value=age*.001;beamMat.uniforms.color.value.set(info.color);beamMat.uniforms.power.value=Math.min(1,(1-progress)*2.2);solid.color.set(info.color);solid.emissive.set(info.color);
  let u=age*.001;diceGroup.visible=!!(last.dice||last.trial)&&age<Math.max(timing.lead,1300);diceGroup.position.y=4.5+Math.sin(u*8)*.35;diceBodies.forEach((g,i)=>{g.visible=i===0||!!last.dice?.b;g.position.x=last.dice?.b?(i?1.3:-1.3):0;g.rotation.set(u*8+i,u*11+i,u*4)});let strong=k.startsWith('statue')||k.startsWith('summit'),negative=k==='red'||k==='statueRed'||k==='chestTrap'||k.endsWith('Fail');
  rings.forEach((o,i)=>{let f=(u*(negative?1.8:1.15)+i/3)%1;o.scale.setScalar(1+f*(strong?7:4));o.position.y=.12+i*.07;o.visible=k!=='dice'});
  portal.visible=k==='shortcut'||k.startsWith('gate')||k.startsWith('summit');portal.rotation.z=u*.45;portal.scale.setScalar(.85+.16*Math.sin(u*5));portal.position.y=2.5;
  beam.visible=strong||k==='blue'||k==='volcano';beam.scale.set(1+.15*Math.sin(u*6),strong?16:6,1+.15*Math.sin(u*6));beam.position.y=strong?8:3;
  gems.forEach((o,i)=>{let a=i*2.399963+u*(negative?-3:2),f=(u*.8+i/gems.length)%1,r=(negative?1-f:f)*(strong?7:4)+.8;o.position.set(Math.cos(a)*r,negative?5*(1-f):.5+f*(strong?9:5),Math.sin(a)*r);o.rotation.set(u+i,u*2+i,0);o.scale.setScalar(.6+(1-f)*.8);o.visible=k!=='dice'||i<8});
  stars.forEach((o,i)=>{let f=(u*.52+i/stars.length)%1,a=i*2.399963; o.visible=k==='summitWin'||k==='double'||k==='gateWin'||k==='chest'||k==='bottle'||k==='shield';o.position.set(Math.cos(a)*f*8,1+Math.sin(f*Math.PI)*9,Math.sin(a)*f*8);o.rotation.set(u*4+i,u*3,0)});
  let zone=last.exile?4:Math.min(4,Math.floor(last.from/25)),bonus=k==='blue',penalty=k==='red',shortcut=k==='shortcut';
  zoneMotes.forEach((o,i)=>{let f=(u*(penalty?1.4:.9)+i/zoneMotes.length)%1,a=i*2.399963+u*1.6,r=1+f*3.4;o.visible=bonus||penalty||shortcut;o.position.set(Math.cos(a)*r,bonus?(zone===0?Math.sin(f*Math.PI)*4:zone===1?2.5+Math.sin(a)*1.5:zone===2?f*5:zone===3?Math.sin(f*Math.PI)*6:f*7):penalty?2.5*(1-f):f*4,Math.sin(a)*r);o.scale.set(bonus&&zone===0?.8:1,bonus&&zone===0?1.8:1,1)});stoneMotes.forEach((o,i)=>{let f=(u*.75+i/12)%1,a=i*2.399963;o.visible=k==='statueRed'||k==='gateFail'&&[48,94].includes(last.from);o.position.set(Math.cos(a)*f*5,Math.sin(f*Math.PI)*3,Math.sin(a)*f*5);o.rotation.set(u*4+i,u*2,0)});
  if(shortcut){portal.rotation.y=last.from===22?Math.PI/2:last.from===65?0:u*.4;beam.visible=last.from===99;beam.scale.y=8}else portal.rotation.y=0;
  if(last.serial!==current){current=last.serial;let pts=[last.from,...last.path].map(i=>{let q=point(i);return new T.Vector3(q.x,q.y+.48,q.z)});path.setAttribute('position',new T.Float32BufferAttribute(pts.flatMap(q=>[q.x,q.y,q.z]),3));path.computeBoundingSphere()}
  line.visible=last.path.length>0&&k!=='dice';lineMat.color.set(info.color);lineMat.opacity=travelling?.95:.45;
  volcano.visible=k==='volcano';if(volcano.visible){let pos=scenery.volcanoPeak||point(86);volcano.position.set(pos.x,pos.y,pos.z);lavaMat.opacity=Math.max(.15,1-progress);shock.scale.setScalar(2+Math.min(1,age/1600)*26);shockMat.opacity=Math.max(0,1-age/1600)*.8;shock.position.y=-.3;
   let burst=Math.min(1,age/350)*(1-Math.max(0,(age-2600)/1800));fountain.visible=burst>.02;fountain.scale.set(1+.2*Math.sin(u*20),2+burst*24+Math.sin(u*13)*2,1+.2*Math.cos(u*18));fountainMat.uniforms.power.value=burst;
   sparks.forEach((o,i)=>{let life=1.6+(i%5)*.25,f=((u+i*.137)%life)/life,a=i*2.399963,vel=6+(i%7)*1.6,h=14+(i%4)*5;o.visible=burst>.05;o.position.set(Math.cos(a)*f*vel*2.4,h*4*f*(1-f)+1,Math.sin(a)*f*vel*2.4);o.rotation.set(u*5+i,u*3,0);o.scale.setScalar((1-f*.6)*(.7+(i%3)*.25))});
   puffs.forEach((o,i)=>{let f=(u*.32+i/puffs.length)%1,a=i*1.7;o.position.set(Math.cos(a)*f*6,4+f*26,Math.sin(a)*f*6);o.scale.setScalar(4+f*12);o.visible=burst>.05});smokeMat.opacity=.6*burst}
  if(gate&&k.startsWith('gate'))gate.rotation.z=negative?Math.sin(u*17)*.055*(1-progress):0;
  // Statues and shortcuts: a rotating rune circle; statues also fire eye rays at the explorer while charging.
  let runeOn=k.startsWith('statue')||k==='shortcut'||k==='summitWin';rune.visible=runeOn;if(runeOn){let at=k.startsWith('statue')&&statue&&age<timing.lead?statue.g.position:origin,grow=Math.min(1,age/450)*(1-Math.max(0,(age-timing.total+500)/500));rune.position.set(at.x,at.y+(at===origin?.3:.25),at.z);rune.scale.setScalar((k.startsWith('statue')?9:7)*(.4+.6*grow));rune.rotation.z=u*(negative?-.9:.7);runeMat.color.set(info.color).multiplyScalar(2.2*grow)}
  let rayOn=k.startsWith('statue')&&statue&&pawn&&age>250&&age<timing.lead+300;rays.forEach((o,i)=>{o.visible=!!rayOn;if(!rayOn)return;statue.g.localToWorld(va.set(i?.49:-.49,3.72,.75));vb.copy(pawn.position);vb.y+=1;stretch(o,va,vb);o.scale.x=o.scale.z=1+.35*Math.sin(u*30+i)});if(rayOn){rayMat.uniforms.color.value.set(info.color);rayMat.uniforms.power.value=Math.min(1,(age-250)/300)}
 }
 return {tick,hide};
}
