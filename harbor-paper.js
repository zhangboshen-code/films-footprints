/* Scene color and pigment IDs share one target. All filtering happens in linear light. */
(() => {
  'use strict';
  const T=window.THREE;
  function keepSurfaceId(material) {
    // Rain, river mist, fishing line and the fire still blend into RGB. They
    // must not turn a person's ID into an unrelated number in the alpha plane.
    if (!material?.transparent || material.blending===T.NoBlending || material.userData.paperBlend) return;
    if (material.blending!==T.NormalBlending && material.blending!==T.AdditiveBlending) return;
    const additive=material.blending===T.AdditiveBlending;
    material.blending=T.CustomBlending;
    material.blendSrc=material.premultipliedAlpha?T.OneFactor:T.SrcAlphaFactor;
    material.blendDst=additive?T.OneFactor:T.OneMinusSrcAlphaFactor;
    material.blendEquation=T.AddEquation;
    material.blendSrcAlpha=T.ZeroFactor;
    material.blendDstAlpha=T.OneFactor;
    material.blendEquationAlpha=T.AddEquation;
    material.userData.paperBlend=true;
  }
  const fragment=`
    varying vec2 uvPaper;
    uniform sampler2D sheet;
    uniform vec2 texel;
    uniform float exposure, pixelScale;
    float code(vec4 c){return floor(c.a*255.+.5);}
    bool lawn(float id){return id>=1. && id<=64.;}
    bool figure(float id){return id>=96. && id<240.;}
    float value(vec3 c){return dot(c,vec3(.265,.63,.105));}
    vec3 tone(vec3 linearColor){
      vec3 pigment=max(linearColor*exposure,0.);
      float peak=max(max(pigment.r,pigment.g),pigment.b);
      // One common gain rolls off sunlit plaster and snow without changing hue.
      float over=max(0.,peak-.58);
      float shoulder=min(peak,.58)+.42*(1.-exp(-over/.42));
      pigment*=shoulder/max(.00001,peak);
      vec3 paper=vec3(.994,.969,.91), blueInk=vec3(.010,.017,.031);
      return mix(blueInk,paper,pigment);
    }
    vec3 grassSample(vec2 at,vec4 center){
      at=(floor(at/texel)+.5)*texel;
      vec4 s=texture2D(sheet,at);
      float id=code(s);
      // Exclude snow, actors and adjacent geometry in every sector, including
      // when blades overlap painted mountain silhouettes in screen space.
      return lawn(id) && abs(id-code(center))<4. ? s.rgb:center.rgb;
    }
    void sector(vec3 c,vec3 x,vec3 y,vec3 xy,inout vec3 sum,inout float weights){
      vec3 avg=(c+x+y+xy)*.25;
      vec3 variance=max(vec3(0.),(c*c+x*x+y*y+xy*xy)*.25-avg*avg);
      float w=1./(1.+5500.*dot(variance,vec3(.27,.58,.15)));
      w*=w; sum+=avg*w;weights+=w;
    }
    vec3 kuwahara(vec4 c,float depth){
      float middle=smoothstep(9.,25.,depth)*(1.-smoothstep(74.,117.,depth));
      if(middle<=.005)return c.rgb;
      float radius=(1.1+2.25*middle)*pixelScale;
      vec2 u=vec2(1.18,.20)*texel*radius,v=vec2(-.11,.73)*texel*radius;
      vec3 l=grassSample(uvPaper-u,c),r=grassSample(uvPaper+u,c);
      vec3 b=grassSample(uvPaper-v,c),t=grassSample(uvPaper+v,c);
      vec3 sum=vec3(0.);float w=0.;
      sector(c.rgb,l,b,grassSample(uvPaper-u-v,c),sum,w);
      sector(c.rgb,l,t,grassSample(uvPaper-u+v,c),sum,w);
      sector(c.rgb,r,b,grassSample(uvPaper+u-v,c),sum,w);
      sector(c.rgb,r,t,grassSample(uvPaper+u+v,c),sum,w);
      return mix(c.rgb,sum/w,.89*middle);
    }
    void main(){
      vec4 source=texture2D(sheet,uvPaper);float id=code(source);
      vec3 color=source.rgb;
      if(lawn(id)){
        color=kuwahara(source,(id-1.)*2.);
      }else{
        vec2 one=texel;
        vec4 l=texture2D(sheet,uvPaper-vec2(one.x,0.)),r=texture2D(sheet,uvPaper+vec2(one.x,0.));
        vec4 b=texture2D(sheet,uvPaper-vec2(0.,one.y)),t=texture2D(sheet,uvPaper+vec2(0.,one.y));
        if(figure(id)){
          float diff=step(.5,abs(code(l)-id))+step(.5,abs(code(r)-id))+step(.5,abs(code(b)-id))+step(.5,abs(code(t)-id));
          color=mix(color,color*vec3(.20,.14,.15),min(diff*.48,.85));
        }else{
          // Resolve subpixel diagonals in RGB only. IDs are always read at
          // pixel centers, so a roof edge cannot manufacture a character part.
          float left=value(l.rgb),right=value(r.rgb),below=value(b.rgb),above=value(t.rgb);
          float lo=min(min(left,right),min(below,above)),hi=max(max(left,right),max(below,above));
          if(hi-lo>max(.014,hi*.105)){
            vec2 tangent=vec2(above-below,left-right);
            tangent*=texel/max(.0001,max(abs(tangent.x),abs(tangent.y)));
            vec3 along=.5*(texture2D(sheet,uvPaper+tangent*.6).rgb+texture2D(sheet,uvPaper-tangent*.6).rgb);
            float center=value(color),laplacian=abs((left+right+below+above)*.25-center);
            float subpixel=smoothstep(.08,.85,laplacian/max(.001,hi-lo));
            color=mix(along,(l.rgb+r.rgb+b.rgb+t.rgb)*.25,subpixel*.38);
          }
        }
      }
      vec3 mapped=tone(color);
      gl_FragColor=vec4(LinearTosRGB(vec4(mapped,1.)).rgb,1.);
    }`;
  window.HarborPaper=class HarborPaper {
    constructor(renderer,scene){
      this.renderer=renderer;
      const hdr=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
      this.target=new T.WebGLRenderTarget(1,1,{format:T.RGBAFormat,type:hdr?T.HalfFloatType:T.UnsignedByteType,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});
      this.target.texture.name='Linear pigments and visible surface IDs';
      this.scene=new T.Scene();
      this.camera=new T.Camera();
      const geo=this.geometry=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
      this.material=new T.ShaderMaterial({uniforms:{sheet:{value:this.target.texture},texel:{value:new T.Vector2(1,1)},
        pixelScale:{value:1},exposure:{value:1}},depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false,
        vertexShader:'varying vec2 uvPaper;void main(){uvPaper=position.xy*.5+.5;gl_Position=vec4(position,1.);}',
        fragmentShader:fragment});
      const triangle=new T.Mesh(geo,this.material);triangle.frustumCulled=false;this.scene.add(triangle);
      scene.traverse(o=>{if(Array.isArray(o.material))o.material.forEach(keepSurfaceId);else keepSurfaceId(o.material);});
    }
    resize(w,h,ratio){
      this.target.setSize(w,h);this.material.uniforms.texel.value.set(1/w,1/h);
      this.material.uniforms.pixelScale.value=Math.max(.75,Math.min(1.5,ratio));
    }
    render(scene,camera){
      const r=this.renderer;
      r.setRenderTarget(this.target);
      try{r.render(scene,camera);}finally{r.setRenderTarget(null);}
      this.material.uniforms.exposure.value=r.toneMappingExposure;
      r.render(this.scene,this.camera);
    }
    dispose(){this.target.dispose();this.geometry.dispose();this.material.dispose();}
  };
})();
