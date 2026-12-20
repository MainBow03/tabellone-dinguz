// Star Party — L'Isola dei Dadi: surface detail shaders and stylised vegetation.
// Cosmetic only: shapes and positions of the route are untouched.

export const islandWind={value:0};

const NOISE=`
float iHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float iNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(iHash(i),iHash(i+vec2(1,0)),f.x),mix(iHash(i+vec2(0,1)),iHash(i+vec2(1,1)),f.x),f.y);}
float iFbm(vec2 p){float v=0.,a=.5;for(int k=0;k<4;k++){v+=a*iNoise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
`;
// World position and normal for the fragment shader.
function withWorld(shader){
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vIW;varying vec3 vIN;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvec4 iw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\niw=instanceMatrix*iw;\n#endif\niw=modelMatrix*iw;vIW=iw.xyz;vIN=normalize(mat3(modelMatrix)*objectNormal);');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vIW;varying vec3 vIN;'+NOISE);
}

/** Grass, sand, rock and snow detail on the vertex-coloured island ground. */
export function detailTerrain(mat){
 mat.customProgramCacheKey=()=>'isle-terrain';
 mat.onBeforeCompile=shader=>{withWorld(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {vec3 base=diffuseColor.rgb;float n=iFbm(vIW.xz*.09),m=iFbm(vIW.xz*.55+3.1),blade=iNoise(vIW.xz*vec2(2.3,.9));
   float slope=1.-clamp(vIN.y,0.,1.);
   vec3 c=base*(.84+.30*n)*(.94+.12*blade);
   float lum=dot(base,vec3(.3,.59,.11));float green=smoothstep(.02,.12,base.g-max(base.r,base.b));
   c=mix(c,c*vec3(1.08,1.12,.86),green*smoothstep(.55,.8,m)*.6);
   vec3 rock=mix(vec3(.36,.33,.34),vec3(.58,.54,.50),iNoise(vec2(vIW.y*1.4,(vIW.x+vIW.z)*.08)+m));
   rock*=.82+.3*iNoise(vIW.xz*.8+vIW.y*.3);
   c=mix(c,mix(rock,base*.8,.25),smoothstep(.42,.62,slope));
   float sand=smoothstep(.6,.85,lum)*(1.-green);c+=vec3(.08,.07,.04)*sand*(iHash(floor(vIW.xz*9.))>.93?1.:0.);
   vec2 fc=floor(vIW.xz*1.6);float fh=iHash(fc);if(fh>.9&&green>.3&&slope<.3){vec2 fp=fract(vIW.xz*1.6)-.5;float fd=length(fp-(vec2(iHash(fc+3.),iHash(fc+7.))-.5)*.5);vec3 fl=fh>.97?vec3(1.,.95,.55):fh>.94?vec3(1.,.62,.78):vec3(.98,.98,1.);c=mix(c,fl,smoothstep(.12,.06,fd)*.9);}
   float snow=smoothstep(92.,110.,vIW.y+n*6.)*(1.-smoothstep(.35,.6,slope));c=mix(c,vec3(.96,.97,1.),snow*.75);
   diffuseColor.rgb=c;}`);
 };
 mat.needsUpdate=true;return mat;
}

/** Flowing magma: dark crust plates with glowing cracks and molten pools (HDR, caught by the bloom). */
export function lavaRock(mat){
 mat.roughness=.55;mat.customProgramCacheKey=()=>'isle-lava';
 mat.onBeforeCompile=shader=>{withWorld(shader);shader.uniforms.iWind=islandWind;
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float iWind;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  {float tt=iWind,ei=max(emissive.r,.01);vec2 p=vIW.xz*.42+vec2(vIW.y*.21,vIW.y*.33);
   vec2 q=vec2(iFbm(p+vec2(0.,tt*.22)),iFbm(p+vec2(5.2,1.3)-vec2(tt*.17,0.)));
   float f=iFbm(p*1.3+q*2.3+vec2(tt*.09,tt*.35));
   float r=abs(iFbm(p*2.2+q*1.6-vec2(0.,tt*.5))-.5);
   float crack=smoothstep(.075,0.,r),pool=smoothstep(.52,.74,f);
   float heat=clamp(max(crack,pool)*(.78+.22*sin(tt*2.4+f*13.)),0.,1.);
   vec3 hot=mix(vec3(1.,.16,.015),vec3(1.,.72,.22),clamp(pool*.8+crack*pool,0.,1.));
   diffuseColor.rgb=mix(vec3(.055,.03,.03)*(.7+.6*iNoise(p*6.)),vec3(.4,.09,.02),heat);
   totalEmissiveRadiance=hot*heat*ei*2.4+vec3(.32,.05,0.)*ei*.22*(1.-heat);}`);
 };
 mat.needsUpdate=true;return mat;
}

/** Soft, lumpy smoke puff texture shared by the volcano plume and the eruption. */
let puffTex=null;
export function puffTexture(T){
 if(puffTex)return puffTex;let cv=document.createElement('canvas');cv.width=cv.height=128;let c=cv.getContext('2d');
 for(let k=0;k<9;k++){let a=k*2.4,r=k?22+(k%3)*6:40,x=64+(k?Math.cos(a)*24:0),y=64+(k?Math.sin(a)*20:0),g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(.6,'rgba(255,255,255,.22)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 puffTex=new T.CanvasTexture(cv);puffTex.colorSpace=T.SRGBColorSpace;return puffTex;
}

/** Cobblestone pattern for the walkable trail ribbon. */
export function cobblePath(mat){
 mat.customProgramCacheKey=()=>'isle-cobble';
 mat.onBeforeCompile=shader=>{withWorld(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {vec2 p=vIW.xz*.62;vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;vec2 id=vec2(0);
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(iHash(i+g),iHash(i+g+19.3))*.8+.1;float d=length(g+o-f);if(d<d1){d2=d1;d1=d;id=i+g;}else if(d<d2)d2=d;}
   float edge=smoothstep(.02,.16,d2-d1);float tone=.86+.22*iHash(id);
   diffuseColor.rgb*=mix(.55,tone,edge)*(.93+.12*iFbm(vIW.xz*.3));}`);
 };
 mat.needsUpdate=true;return mat;
}

/** Wind sway and a dithered fade when the camera gets too close (no leaves in the player's face). */
export function foliage(mat,{sway=0,fade=true}={}){
 mat.flatShading=true;mat.userData.fade=fade;mat.customProgramCacheKey=()=>'isle-foliage-'+sway+fade;
 mat.onBeforeCompile=shader=>{shader.uniforms.iWind=islandWind;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float iWind;').replace('#include <begin_vertex>',`#include <begin_vertex>
  {vec3 ip=modelMatrix[3].xyz;
   #ifdef USE_INSTANCING
   ip+=instanceMatrix[3].xyz;
   #endif
   float k=${sway.toFixed(3)}*(.6+.4*sin(iWind*.37+ip.x*.05));transformed.x+=sin(iWind*1.6+ip.x*.21+ip.z*.17)*k;transformed.z+=cos(iWind*1.25+ip.z*.19+ip.x*.07)*k*.7;}`);
  if(fade)shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  {float camD=length(vViewPosition);float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(smoothstep(5.,13.,camD)<dither)discard;}`);
 };
 mat.needsUpdate=true;return mat;
}

/** Faceted broadleaf tree, conifer or curved palm built from unit shapes (batched into instances by the caller). */
export function buildTree(T,parent,mat,x,y,z,h,kind){
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);
 const hash=Math.abs(Math.sin(x*12.9898+z*78.233)*43758.5453)%1,rot=hash*6.283;g.rotation.y=rot;
 const part=(geo,color,px,py,pz,sx,sy,sz,leaf)=>{const o=new T.Mesh(geo,mat(color,leaf));o.position.set(px,py,pz);o.scale.set(sx,sy,sz);g.add(o);return o};
 if(kind==='palm'){
  let px=0,py=0,lean=.18+hash*.16,segs=5,seg=h*.95/segs;
  for(let k=0;k<segs;k++){const a=lean*(k/segs)**1.4,o=part(UNIT.trunk,k%2?'#9a7650':'#b48a5e',px,py+seg/2,0,h*.055*(1-k*.08),seg*1.02,h*.055*(1-k*.08),0);o.rotation.z=-a;px+=Math.sin(a)*seg;py+=Math.cos(a)*seg}
  for(let k=0;k<3;k++){const a=k*2.1;part(UNIT.ball,'#6b4a2b',px+Math.cos(a)*h*.06,py-h*.05,Math.sin(a)*h*.06,h*.05,h*.05,h*.05,0)}
  for(let k=0;k<9;k++){const a=k*6.283/9+hash,o=part(UNIT.frond,k%2?'#4fae4f':'#79cc5e',px+Math.cos(a)*h*.22,py+h*.02,Math.sin(a)*h*.22,h*.30,h*.035,h*.085,2);o.rotation.set(0,-a,-.42-(k%3)*.12,'YXZ')}
  return g;
 }
 if(kind==='pine'){
  part(UNIT.trunk,'#7a5538',0,h*.18,0,h*.06,h*.36,h*.06,0);
  [['#2e6f4c',.42,.30,.55],['#3d8756',.34,.55,.45],['#56a463',.24,.78,.36]].forEach(([c,r,yy,hh])=>part(UNIT.cone,c,0,h*yy,0,h*r,h*hh,h*r,1));
  return g;
 }
 part(UNIT.trunk,'#8a6242',0,h*.36,0,h*.06,h*.72,h*.06,0);
 const lobes=[['#2f7d4f',0,.78,0,.36],['#4c9d58',.2,.66,.08,.26],['#4c9d58',-.18,.70,-.12,.27],['#79c266',.04,1.02,.05,.25],['#a3d977',-.06,1.18,-.02,.13]];
 for(const [c,lx,ly,lz,r] of lobes){const o=part(UNIT.leaf,c,h*lx,h*ly,h*lz,h*r,h*r*.86,h*r,1);o.rotation.set(hash,lx*3,lz*2)}
 return g;
}
let UNIT={};
export function initTreeGeometry(T){UNIT={trunk:new T.CylinderGeometry(.7,1,1,7),ball:new T.SphereGeometry(1,7,5),frond:new T.OctahedronGeometry(1,0),cone:new T.ConeGeometry(1,1,7),leaf:new T.IcosahedronGeometry(1,0)}}
