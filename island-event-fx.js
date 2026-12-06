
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
export function islandFxTiming(last){
 let kind=islandFxKind(last),lead={dice:1250,double:1800,blue:1100,red:1100,statueBlue:1800,statueRed:1800,shortcut:1450,volcano:0,gateWin:2100,gateFail:2100,summitWin:0,summitFail:0}[kind]??550;
 let move=Math.min(4800,(last?.path?.length||0)*(kind==='gateWin'||kind==='gateFail'?210:kind==='shortcut'?160:140)),tail={volcano:4400,summitWin:4800,summitFail:3200,gateWin:950,gateFail:850,statueBlue:1000,statueRed:1000,blue:850,red:850,shortcut:1000}[kind]??650;
 return {kind,lead,move,tail,total:lead+move+tail}
}
const specs={blue:['FORTUNA!','#46d8ff','+'],red:['SFORTUNA!','#ff526e','−'],statueBlue:['BENEDIZIONE DELLA STATUA','#55e8ff','◆'],statueRed:['MALEDIZIONE DELLA STATUA','#f96e8c','◆'],shortcut:['SCORCIATOIA SEGRETA','#56ffc5','↗'],volcano:['ERUZIONE VULCANICA','#ff8539','♨'],gateWin:['PROVA SUPERATA','#7bffc1','✓'],gateFail:['PROVA FALLITA','#ff7585','✕'],summitWin:['VETTA CONQUISTATA','#ffe07a','★'],summitFail:['IL SANTUARIO RESTA CHIUSO','#b9a2ff','✦'],double:['DOPPIO!','#f9dc79','🎲'],dice:['LANCIO DEI DADI','#e9d8a1','🎲']};
export function islandFxInfo(last){let k=islandFxKind(last),s=specs[k];return s?{kind:k,title:s[0],color:s[1],icon:s[2]}:null}
export function createIslandFx(T,scene,point,scenery){
 const group=new T.Group();scene.add(group);group.visible=false;
 const material=new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:1,depthWrite:false,blending:T.AdditiveBlending});
 const solid=new T.MeshStandardMaterial({color:'#ffd47e',emissive:'#ffbc63',emissiveIntensity:.3,roughness:.65});
 const mesh=(g,m=material,parent=group)=>{let o=new T.Mesh(g,m);parent.add(o);return o};
 const rings=Array.from({length:3},()=>{let m=mesh(new T.TorusGeometry(1,.065,6,40));m.rotation.x=-Math.PI/2;return m});
 const diceGroup=new T.Group();group.add(diceGroup);let diceBodies=[];for(let i=0;i<2;i++){let g=new T.Group();diceGroup.add(g);let body=mesh(new T.BoxGeometry(1.7,1.7,1.7),new T.MeshStandardMaterial({color:i?'#8ce9ff':'#fff0c1',roughness:.5}),g);for(let face=0;face<6;face++){let faceGroup=new T.Group();g.add(faceGroup);let pos=[[0,0,.86],[0,0,-.86],[.86,0,0],[-.86,0,0],[0,.86,0],[0,-.86,0]][face];faceGroup.position.set(...pos);if(face===1)faceGroup.rotation.y=Math.PI;if(face===2)faceGroup.rotation.y=Math.PI/2;if(face===3)faceGroup.rotation.y=-Math.PI/2;if(face===4)faceGroup.rotation.x=-Math.PI/2;if(face===5)faceGroup.rotation.x=Math.PI/2;let pts=[[],[[0,0]],[[-.42,-.42],[.42,.42]],[[-.42,-.42],[0,0],[.42,.42]],[[-.42,-.42],[.42,.42],[-.42,.42],[.42,-.42]],[[-.42,-.42],[.42,.42],[-.42,.42],[.42,-.42],[0,0]],[[-.42,-.48],[.42,-.48],[-.42,0],[.42,0],[-.42,.48],[.42,.48]]][face+1];for(let [x,y] of pts){let dot=mesh(new T.SphereGeometry(.105,8,6),new T.MeshBasicMaterial({color:'#23333d'}),faceGroup);dot.position.set(x,y,0)}}diceBodies.push(g)}
 const portal=mesh(new T.TorusGeometry(2.6,.15,8,48));portal.position.y=2.8;
 const beam=mesh(new T.CylinderGeometry(.8,2.4,1,16,1,true));beam.position.y=3;
 const gems=Array.from({length:38},()=>mesh(new T.OctahedronGeometry(.25)));
 const stars=Array.from({length:12},()=>mesh(new T.BoxGeometry(.30,.12,.48),solid));
 const zoneMotes=Array.from({length:18},()=>mesh(new T.SphereGeometry(.19,8,6)));const stoneMotes=Array.from({length:12},()=>mesh(new T.DodecahedronGeometry(.25),solid));
 const path=new T.BufferGeometry();const lineMat=new T.LineBasicMaterial({color:'#ffe78b',transparent:true,opacity:0});let line=new T.Line(path,lineMat);scene.add(line);line.visible=false;
 const volcano=new T.Group();scene.add(volcano);volcano.visible=false;let lavaMat=new T.MeshBasicMaterial({color:'#ff6e26',transparent:true,opacity:1,depthWrite:false});
 const sparks=Array.from({length:36},()=>mesh(new T.IcosahedronGeometry(.38,0),lavaMat,volcano));
 let shock=mesh(new T.TorusGeometry(1,.13,6,48),lavaMat,volcano);shock.rotation.x=-Math.PI/2;
 let current=-1;
 function hide(){group.visible=false;line.visible=false;volcano.visible=false}
 function tick(last,age,pawn,statues,gates,stage){
  let info=islandFxInfo(last),timing=islandFxTiming(last);if(!info||age<0||age>timing.total||stage!=='move'){hide();return}
  let k=info.kind,progress=Math.max(0,Math.min(1,age/timing.total)),p=point(last.from),travelling=age>=timing.lead&&timing.move>0&&age<timing.lead+timing.move;
  const statue=statues[last.from],gate=gates[last.from],origin=statue&&k.startsWith('statue')&&age<timing.lead?statue.g.position:travelling&&pawn?pawn.position:p;
  group.position.set(origin.x,origin.y+.35,origin.z);group.visible=true;
  material.color.set(info.color);material.opacity=Math.min(1,(1-progress)*2+.15);solid.color.set(info.color);solid.emissive.set(info.color);
  let u=age*.001;diceGroup.visible=!!(last.dice||last.trial)&&age<Math.max(timing.lead,1300);diceGroup.position.y=4.5+Math.sin(u*8)*.35;diceBodies.forEach((g,i)=>{g.visible=i===0||!!last.dice?.b;g.position.x=last.dice?.b?(i?1.3:-1.3):0;g.rotation.set(u*8+i,u*11+i,u*4)});let strong=k.startsWith('statue')||k.startsWith('summit'),negative=k==='red'||k==='statueRed'||k.endsWith('Fail');
  rings.forEach((o,i)=>{let f=(u*(negative?1.8:1.15)+i/3)%1;o.scale.setScalar(1+f*(strong?7:4));o.position.y=.12+i*.07;o.visible=k!=='dice'});
  portal.visible=k==='shortcut'||k.startsWith('gate')||k.startsWith('summit');portal.rotation.z=u*.45;portal.scale.setScalar(.85+.16*Math.sin(u*5));portal.position.y=2.5;
  beam.visible=strong||k==='blue'||k==='volcano';beam.scale.set(1+.15*Math.sin(u*6),strong?10:5,1+.15*Math.sin(u*6));beam.position.y=strong?5:2.5;
  gems.forEach((o,i)=>{let a=i*2.399963+u*(negative?-3:2),f=(u*.8+i/gems.length)%1,r=(negative?1-f:f)*(strong?7:4)+.8;o.position.set(Math.cos(a)*r,negative?5*(1-f):.5+f*(strong?9:5),Math.sin(a)*r);o.rotation.set(u+i,u*2+i,0);o.scale.setScalar(.6+(1-f)*.8);o.visible=k!=='dice'||i<8});
  stars.forEach((o,i)=>{let f=(u*.52+i/stars.length)%1,a=i*2.399963; o.visible=k==='summitWin'||k==='double'||k==='gateWin';o.position.set(Math.cos(a)*f*8,1+Math.sin(f*Math.PI)*9,Math.sin(a)*f*8);o.rotation.set(u*4+i,u*3,0)});
  let zone=last.exile?4:Math.min(4,Math.floor(last.from/25)),bonus=k==='blue',penalty=k==='red',shortcut=k==='shortcut';
  zoneMotes.forEach((o,i)=>{let f=(u*(penalty?1.4:.9)+i/zoneMotes.length)%1,a=i*2.399963+u*1.6,r=1+f*3.4;o.visible=bonus||penalty||shortcut;o.position.set(Math.cos(a)*r,bonus?(zone===0?Math.sin(f*Math.PI)*4:zone===1?2.5+Math.sin(a)*1.5:zone===2?f*5:zone===3?Math.sin(f*Math.PI)*6:f*7):penalty?2.5*(1-f):f*4,Math.sin(a)*r);o.scale.set(bonus&&zone===0?.8:1,bonus&&zone===0?1.8:1,1)});stoneMotes.forEach((o,i)=>{let f=(u*.75+i/12)%1,a=i*2.399963;o.visible=k==='statueRed'||k==='gateFail'&&[48,94].includes(last.from);o.position.set(Math.cos(a)*f*5,Math.sin(f*Math.PI)*3,Math.sin(a)*f*5);o.rotation.set(u*4+i,u*2,0)});
  if(shortcut){portal.rotation.y=last.from===22?Math.PI/2:last.from===65?0:u*.4;beam.visible=last.from===99;beam.scale.y=8}else portal.rotation.y=0;
  if(last.serial!==current){current=last.serial;let pts=[last.from,...last.path].map(i=>{let q=point(i);return new T.Vector3(q.x,q.y+.48,q.z)});path.setAttribute('position',new T.Float32BufferAttribute(pts.flatMap(q=>[q.x,q.y,q.z]),3));path.computeBoundingSphere()}
  line.visible=last.path.length>0&&k!=='dice';lineMat.color.set(info.color);lineMat.opacity=travelling?.95:.45;
  volcano.visible=k==='volcano';if(volcano.visible){let pos=scenery.volcanoPeak||point(86);volcano.position.set(pos.x,pos.y,pos.z);lavaMat.opacity=Math.max(.15,1-progress);shock.scale.setScalar(2+progress*24);shock.position.y=-.3;sparks.forEach((o,i)=>{let f=(u*.72+i/36)%1,a=i*2.399963,r=f*18;o.position.set(Math.cos(a)*r,Math.sin(f*Math.PI)*18+1,Math.sin(a)*r);o.scale.setScalar(1-f*.5)})}
  if(gate&&k.startsWith('gate'))gate.rotation.z=negative?Math.sin(u*17)*.055*(1-progress):0;
 }
 return {tick,hide};
}
