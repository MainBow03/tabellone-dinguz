/* L'Isola dei Dadi — 3D props beside the event tiles (chest, cable car, monkey, arm-wrestling rock, bottle).
   Presentation only: each prop reacts when the shared event (last.tile) happens on its tile. */
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),bump=(t,a,b)=>t<a||t>b?0:Math.sin((t-a)/(b-a)*Math.PI);
export function createEventProps(T,scene,point,ground,tiles){
 const mats=new Map(),mat=(c,o={})=>{let k=c+JSON.stringify(o);if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,roughness:.7,...o}));return mats.get(k)};
 const add=(geo,m,x,y,z,parent)=>{let o=new T.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o};
 const box=(w,h,d,c,x,y,z,p,o)=>add(new T.BoxGeometry(w,h,d),mat(c,o),x,y,z,p);
 const cyl=(a,b,h,c,x,y,z,p,n=12,o)=>add(new T.CylinderGeometry(a,b,h,n),mat(c,o),x,y,z,p);
 const ball=(r,c,x,y,z,p,o)=>add(new T.SphereGeometry(r,14,10),mat(c,o),x,y,z,p);
 // Place a group beside tile i, on the opposite side from the statues, facing the trail.
 function site(i,side=-1,dist=5.2){let p=point(i),a=point(i-.3),b=point(i+.3),dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,g=new T.Group();g.position.set(p.x-dz/l*dist*side,0,p.z+dx/l*dist*side);g.position.y=Math.max(ground(g.position.x,g.position.z),p.y-.6);g.lookAt(p.x,g.position.y,p.z);g.scale.setScalar(1.35);scene.add(g);return g}
 const props=[];
 for(let i of tiles.chest||[]){let g=site(i,i===63?1:-1);g.scale.setScalar(1.5);box(2.2,1.1,1.4,'#8a5a2b',0,.55,0,g);for(let x of [-.8,.8])box(.16,1.14,1.46,'#e7b43f',x,.55,0,g,{metalness:.6,roughness:.35});
  let lid=new T.Group();lid.position.set(0,1.1,-.7);g.add(lid);box(2.25,.42,1.46,'#9b6531',0,.21,.7,lid);for(let x of [-.8,.8])box(.17,.46,1.5,'#e7b43f',x,.21,.7,lid,{metalness:.6,roughness:.35});
  box(.36,.42,.12,'#ffd35a',0,.85,.73,g,{metalness:.7,roughness:.3});let glow=ball(.65,'#ffd76a',0,1.0,0,g,{emissive:'#ffb52e',emissiveIntensity:2.5});glow.visible=false;
  let coins=Array.from({length:10},(_,k)=>{let c=cyl(.2,.2,.06,'#ffd34a',0,1,0,g,10,{metalness:.8,roughness:.25,emissive:'#7a5400',emissiveIntensity:.4});c.visible=false;return c});
  props.push({i,kind:'chest',g,tick(t,last,age){let on=last?.tile===i&&['chest','chestTrap','chestSafe','shield'].includes(last.fx)&&age<6000,open=on&&last.fx!=='chestSafe'?clamp(age/700,0,1)*(1-clamp((age-4500)/900,0,1)):0;lid.rotation.x=-open*1.9;glow.visible=open>.2&&last.fx==='chest';glow.material.emissive.set(last?.fx==='chestTrap'?'#ff3b2f':'#ffb52e');if(open>.2&&last.fx==='chestTrap')glow.visible=true;
   coins.forEach((c,k)=>{let f=clamp((age-500-k*70)/1300,0,1);c.visible=on&&last.fx==='chest'&&f>0&&f<1;let a=k*2.4;c.position.set(Math.cos(a)*f*2.2,1+Math.sin(f*Math.PI)*3.2,Math.sin(a)*f*2.2);c.rotation.set(t*.01+k,t*.008,0)});g.rotation.z=on&&last.fx==='chestTrap'?Math.sin(t*.05)*.05*bump(age,300,1500):0}});
 }
 for(let i of tiles.cable||[]){let g=site(i,-1,5.4);cyl(.22,.3,9,'#6f5137',0,4.5,0,g,8);box(2.4,.3,.4,'#6f5137',0,8.9,0,g);let wheel=add(new T.TorusGeometry(.55,.12,6,18),mat('#c9c9c9',{metalness:.7}),0,9.3,0,g);
  let wire=add(new T.CylinderGeometry(.04,.04,26,4),mat('#2d2d2d'),0,0,0,g);wire.position.set(0,13.5,9);wire.rotation.x=Math.PI/2-.35;
  let car=new T.Group();g.add(car);box(1.6,1.2,1.3,'#ff6f5e',0,0,0,car);box(1.7,.18,1.4,'#fff1d1',0,.68,0,car);box(1.3,.5,1.35,'#bdeaff',0,.15,0,car,{emissive:'#5fb8d8',emissiveIntensity:.3});cyl(.05,.05,1.1,'#333',0,1.25,0,car,6);
  props.push({i,kind:'cable',g,tick(t,last,age){let ride=last?.tile===i&&last.fx==='cable'&&age<5000?clamp(age/4000,0,1):0;let k=ride?ride:0;car.position.set(0,7.6+k*7,1.2+k*18);car.rotation.z=Math.sin(t*.002+i)*.06+(ride?Math.sin(t*.01)*.05:0);wheel.rotation.z=ride?t*.02:0}});
 }
 for(let i of tiles.monkey||[]){let g=site(i,-1,4.9);cyl(.55,.75,2.2,'#7b5a3a',0,1.1,0,g,9);for(let k=0;k<5;k++){let leaf=add(new T.ConeGeometry(.5,2.6,5),mat('#3f9c4a'),0,2.4,0,g);leaf.rotation.set(1.2,k*1.256,0);leaf.translateY(1.2)}
  let m=new T.Group();m.position.set(0,2.5,0);g.add(m);let fur='#8a5a33',face='#f0c595';ball(.55,fur,0,.55,0,m).scale.set(1,1.15,.9);let head=new T.Group();head.position.set(0,1.35,0);m.add(head);ball(.45,fur,0,0,0,head);ball(.3,face,0,-.06,.27,head).scale.set(1,.8,.6);for(let x of [-.45,.45])ball(.17,face,x,.05,0,head);for(let x of [-.14,.14])ball(.06,'#1a1a1a',x,.08,.42,head);
  let tail=add(new T.TorusGeometry(.42,.07,6,16,Math.PI*1.4),mat(fur),0,.4,-.5,m);tail.rotation.y=Math.PI/2;let arms=[-1,1].map(x=>{let a=cyl(.09,.09,.8,fur,x*.55,.75,.1,m,6);a.rotation.z=x*.9;return a});
  props.push({i,kind:'monkey',g,tick(t,last,age){let on=last?.tile===i&&last.fx==='monkey'&&age<4200,j=on?bump(age,0,900)*2.2+bump(age,900,1600)*1.1:0;m.position.y=2.5+j+Math.abs(Math.sin(t*.004+i))*.08;m.rotation.y=on?age*.012:Math.sin(t*.0015+i)*.5;head.rotation.z=Math.sin(t*.003+i)*.2;arms.forEach((a,k)=>a.rotation.z=(k?-1:1)*(on?2.4+Math.sin(t*.03)*.5:.9))}});
 }
 for(let i of tiles.duel||[]){let g=site(i,-1,4.8);cyl(1.25,1.45,1.05,'#8f8a7d',0,.52,0,g,10);cyl(1.3,1.3,.12,'#c8bfa7',0,1.07,0,g,10);let pivot=new T.Group();pivot.position.set(0,1.15,0);g.add(pivot);
  let arms=[-1,1].map(x=>{let a=new T.Group();a.position.set(x*.65,0,0);pivot.add(a);let fore=cyl(.17,.2,1.05,x<0?'#ffb37d':'#8ad1ff',0,.52,0,a,8);ball(.24,x<0?'#ffb37d':'#8ad1ff',0,1.08,0,a);return a});pivot.rotation.y=Math.PI/2;
  let flag=box(.06,1.6,.06,'#e9d9b0',1.1,1.9,0,g);let cloth=box(.7,.45,.03,'#ff7a45',1.45,2.45,0,g);
  props.push({i,kind:'duel',g,tick(t,last,age){let on=last?.tile===i&&last.fx==='duel'&&age<5200,d=last?.duel,win=d?(d.a>d.b?-1:d.a<d.b?1:0):0;let lean=on?(age<1600?Math.sin(age*.025)*.18:win*.9*clamp((age-1600)/400,0,1)):0;arms[0].rotation.z=.45+lean;arms[1].rotation.z=-.45+lean;cloth.rotation.y=Math.sin(t*.004+i)*.4}});
 }
 for(let i of tiles.bottle||[]){let g=site(i,-1,4.5);let s=add(new T.CylinderGeometry(1.4,1.8,.35,14),mat('#efd79a'),0,.15,0,g);let b=new T.Group();b.position.set(0,1.1,0);b.rotation.z=.55;g.add(b);
  cyl(.38,.42,1.35,'#7fd6c8',0,0,0,b,14,{transparent:true,opacity:.55,roughness:.1,metalness:.1});cyl(.15,.24,.5,'#7fd6c8',0,.9,0,b,10,{transparent:true,opacity:.6,roughness:.1});cyl(.15,.15,.18,'#8a5a2b',0,1.2,0,b,8);let scroll=cyl(.18,.18,.8,'#f7ebc6',0,0,0,b,8);
  props.push({i,kind:'bottle',g,tick(t,last,age){let on=last?.tile===i&&last.fx==='bottle'&&age<4000,f=on?bump(age,0,3600):0;b.position.y=1.1+f*2.6;b.rotation.y=on?age*.006:0;b.rotation.z=.55*(1-f)+Math.sin(t*.002+i)*.04;scroll.scale.y=1+f*.25}});
 }
 return {props,tick(t,last,age){for(let p of props)p.tick(t,last,last?age:99999)}};
}
