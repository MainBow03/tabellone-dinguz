// Star Party — L'Isola dei Dadi: lightweight cinematic post-processing.
// Bloom (bright pass + blurred mip chain), gentle colour grade, vignette, tone mapping.
// Self-contained: no three/examples import (the game loads three without an import map).

const VERT='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export function createIslandPost(T,renderer,{mobile=false}={}){
 const gl2=renderer.capabilities.isWebGL2,type=renderer.extensions.has('EXT_color_buffer_half_float')||gl2?T.HalfFloatType:T.UnsignedByteType;
 const rt=(w,h,samples=0)=>{const t=new T.WebGLRenderTarget(Math.max(1,w),Math.max(1,h),{type,depthBuffer:samples>=0,samples:Math.max(0,samples)});t.texture.colorSpace=T.LinearSRGBColorSpace;t.texture.minFilter=t.texture.magFilter=T.LinearFilter;t.texture.generateMipmaps=false;return t};
 let main=rt(1,1,mobile?0:4);const chain=[];for(let i=0;i<(mobile?3:4);i++)chain.push([rt(1,1,-1),rt(1,1,-1)]);
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(new T.PlaneGeometry(2,2)),scene=new T.Scene();scene.add(quad);quad.frustumCulled=false;
 const bright=new T.ShaderMaterial({uniforms:{tex:{value:null},threshold:{value:2.2},knee:{value:1.2}},vertexShader:VERT,toneMapped:false,depthTest:false,depthWrite:false,
  fragmentShader:'uniform sampler2D tex;uniform float threshold,knee;varying vec2 vUv;void main(){vec3 c=texture2D(tex,vUv).rgb;if(any(isnan(c))||any(isinf(c)))c=vec3(0.);c=clamp(c,0.,64.);float l=max(c.r,max(c.g,c.b));float w=smoothstep(threshold,threshold+knee,l);gl_FragColor=vec4(c*w,1.);}'});
 const blur=new T.ShaderMaterial({uniforms:{tex:{value:null},dir:{value:new T.Vector2()}},vertexShader:VERT,toneMapped:false,depthTest:false,depthWrite:false,
  fragmentShader:'uniform sampler2D tex;uniform vec2 dir;varying vec2 vUv;void main(){vec3 c=texture2D(tex,vUv).rgb*.2270;c+=(texture2D(tex,vUv+dir*1.3846).rgb+texture2D(tex,vUv-dir*1.3846).rgb)*.3162;c+=(texture2D(tex,vUv+dir*3.2308).rgb+texture2D(tex,vUv-dir*3.2308).rgb)*.0703;gl_FragColor=vec4(c,1.);}'});
 const copy=new T.ShaderMaterial({uniforms:{tex:{value:null}},vertexShader:VERT,toneMapped:false,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,transparent:true,
  fragmentShader:'uniform sampler2D tex;varying vec2 vUv;void main(){gl_FragColor=vec4(texture2D(tex,vUv).rgb,1.);}'});
 const final=new T.ShaderMaterial({uniforms:{tex:{value:null},bloom:{value:null},strength:{value:.42},vignette:{value:.32},sat:{value:1.08},warm:{value:0},time:{value:0}},vertexShader:VERT,depthTest:false,depthWrite:false,
  fragmentShader:'uniform sampler2D tex,bloom;uniform float strength,vignette,sat,warm,time;varying vec2 vUv;void main(){vec3 c=texture2D(tex,vUv).rgb,b=texture2D(bloom,vUv).rgb;if(any(isnan(c))||any(isinf(c)))c=vec3(0.);if(any(isnan(b))||any(isinf(b)))b=vec3(0.);c=clamp(c,0.,64.)+clamp(b,0.,64.)*strength;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c*=mix(vec3(1.),vec3(1.12,.94,.82),warm);vec2 q=vUv-.5;c*=1.-vignette*smoothstep(.18,.85,dot(q,q)*2.2);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 let w=1,h=1;
 function pass(mat,target){quad.material=mat;renderer.setRenderTarget(target);renderer.render(scene,camera)}
 return {
  setSize(width,height){const pr=renderer.getPixelRatio();w=Math.max(1,Math.round(width*pr));h=Math.max(1,Math.round(height*pr));main.setSize(w,h);let cw=w>>1,ch=h>>1;for(const [a,b] of chain){a.setSize(cw,ch);b.setSize(cw,ch);cw=Math.max(1,cw>>1);ch=Math.max(1,ch>>1)}},
  set(o){for(const k in o)if(final.uniforms[k])final.uniforms[k].value=o[k]},
  render(sc,cam){
   const auto=renderer.autoClear;renderer.setRenderTarget(main);renderer.clear();renderer.render(sc,cam);
   // Bright pass into the first level, then blur each smaller level and add it back to the first.
   bright.uniforms.tex.value=main.texture;pass(bright,chain[0][0]);
   let src=chain[0][0];
   for(let i=0;i<chain.length;i++){const [a,b]=chain[i];if(i>0){copy.uniforms.tex.value=src.texture;copy.blending=T.NoBlending;pass(copy,a)}
    blur.uniforms.tex.value=a.texture;blur.uniforms.dir.value.set(1/a.width,0);pass(blur,b);blur.uniforms.tex.value=b.texture;blur.uniforms.dir.value.set(0,1/a.height);pass(blur,a);src=a}
   copy.blending=T.AdditiveBlending;renderer.autoClear=false;for(let i=chain.length-1;i>0;i--){copy.uniforms.tex.value=chain[i][0].texture;pass(copy,chain[0][0])}renderer.autoClear=auto;
   final.uniforms.tex.value=main.texture;final.uniforms.bloom.value=chain[0][0].texture;pass(final,null);
  },
  dispose(){main.dispose();chain.flat().forEach(t=>t.dispose());[bright,blur,copy,final].forEach(m=>m.dispose());quad.geometry.dispose()}
 };
}
