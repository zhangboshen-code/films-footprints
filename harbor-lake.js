/* Opaque washes on the lake bed, moving horizontal strokes on the surface. */
window.installHarborWaterDetails=function(world){
  // Pack static occlusion under the three landings into the depth lookup.
  // A bank, a row of piles and a moored hull all interrupt the reflected sky.
  const T=window.THREE,size=256,bed=new Uint8Array(size*size*4);
  const lamps=world.pierLights||[];
  const shade=(x,z,w,d)=>Math.max(0,1-Math.hypot(Math.max(0,Math.abs(x)-w),Math.max(0,Math.abs(z)-d))*.82);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=-36+(x+.5)*72/size,v=-22+(y+.5)*64/size;
    const ground=world.groundAt(u,v)??-4;
    const depth=Math.round(255*Math.max(0,Math.min(1,(world.waterY-ground)/4)));
    const shadow=Math.max(shade(u-7,v-7,1.61,4.92),shade(u+16,v-3,3.45,2.04),
      shade(u-12.48,v-3.4,1.6,1.14),shade((u-3.1)*1.53,(v-7.4)*.74,.66,.80));
    const pile=Math.hypot(Math.abs(u-7)-1.70,v-2*Math.round(Math.min(6,Math.max(2,v*.5))));
    const offset=(y*size+x)*4;
    bed[offset]=depth;bed[offset+1]=Math.round(shadow*255);
    let spill=0;
    for(const light of lamps){
      const x=u-light.x,z=v-light.y;
      spill=Math.max(spill,1-(x*x+z*z)*.115);
    }
    bed[offset+2]=Math.round(255*Math.max(0,1-pile*.88));bed[offset+3]=Math.round(255*spill*spill);
  }
  const tex=world._tex(new T.DataTexture(bed,size,size,T.RGBAFormat));
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  const material=world.water.material,u=material.uniforms;
  material.extensions.derivatives=true;
  u.depthField={value:tex};u.night={value:0};u.wind={value:.72};
  u.roomGlow=world.scene.userData.harborWindowGlow||{value:0};
  u.reflectedLight={value:0};
  u.hull={value:new T.Vector4(-100,-100,0,1)};
  world.water.onBeforeRender=()=>{
    const boat=world.skiff?.root;
    if(boat)u.hull.value.set(boat.position.x,boat.position.z,Math.sin(boat.rotation.y),Math.cos(boat.rotation.y));
    const sky=world.weather?._state;
    u.night.value=sky?.night??0;u.wind.value=sky?.wind??.72;
    u.reflectedLight.value=world.touchDevice||world.renderScale<.84?0:u.roomGlow.value;
  };
};
window.harborLakeFragment=`
precision highp float;
varying vec4 mirrorCoord;
varying vec3 worldPoint;
uniform sampler2D reflection,depthField;
uniform float time,night,wind,rainAmount,roomGlow,reflectedLight;
uniform vec3 eye,waterColor,lightColor;
uniform vec4 hull;
float shape(float x,float cut){
  float footprint=max(.012,fwidth(x)*.72);
  return smoothstep(cut-footprint,cut+footprint,x);
}
void main(){
  vec2 p=worldPoint.xz;vec3 view=normalize(eye-worldPoint);
  vec4 bed=texture2D(depthField,clamp((p+vec2(36.,22.))/vec2(72.,64.),.001,.999));
  float depth=bed.r;
  float shoal=1.-smoothstep(.09,.62,depth);
  float arc=p.y*1.31+p.x*.07+.34*sin(p.x*.42+time*.13)+.48*cos(p.y*.24-p.x*.21);
  float tide=time*(.42+.22*wind);
  float wave=sin(arc*2.3-tide)+.36*cos(arc*.87-p.x*.27+tide*.42);
  float eddy=sin(.19*p.x-.33*p.y+tide*.23);
  vec3 shallow=mix(vec3(.225,.421,.32),vec3(.048,.094,.137),night);
  vec3 base=mix(waterColor*vec3(.70,1.03,1.11),shallow,shoal*.84);
  base*=1.+.075*shape(eddy+.6*sin(p.y*.43+tide*.28),.55);
  vec2 mirrorUV=mirrorCoord.xy/mirrorCoord.w;
  float ripple=sin(arc*2.9-tide)*.68+.32*sin(p.y*5.4+p.x*.18+time*.48);
  mirrorUV+=vec2(.004*cos(arc-tide),.009*wave+.004*ripple)*(.7+.34*wind);
  mirrorUV=clamp(mirrorUV,.01,.99);
  vec2 brush=vec2(.0023,.0034)*(1.+wind*.25);
  vec3 reflected=.5*texture2D(reflection,mirrorUV).rgb+
    .25*(texture2D(reflection,mirrorUV+brush).rgb+texture2D(reflection,mirrorUV-brush).rgb);
  float grazing=1.-clamp(view.y,0.,1.);
  float fresnel=mix(.132,.46,grazing*grazing);
  float windowLight=smoothstep(.07,.52,reflected.r-reflected.b*.85);
  vec3 color=mix(base,reflected,min(.88,fresnel+night*windowLight*.46));
  // Pick up reflected panes from the mirror itself. Each crest carries only
  // part of their colour so the light breaks into short horizontal strokes.
  if(reflectedLight>.32){
    vec2 reach=vec2(.002*ripple,.026+.013*eddy);
    vec3 nearInk=texture2D(reflection,mirrorUV+reach).rgb;
    vec3 farInk=texture2D(reflection,mirrorUV-reach*1.75).rgb;
    vec3 amber=nearInk+.65*farInk;
    float warm=max(0.,amber.r-amber.b*1.3-.065);
    float crest=smoothstep(.21,.70,ripple+.22*wave);
    color+=vec3(1.,.405,.105)*warm*crest*(reflectedLight-.32)*.69;
  }
  color*=mix(vec3(1.),vec3(.38,.51,.57),bed.g);
  color*=1.-.42*bed.b*bed.b;
  // Each open-ended stroke tapers in length. Its two edges integrate to a
  // pixel when seen from the opposing shore; there is no sparkling grit.
  float endMask=sin(p.x*1.12+.94*cos(p.y*1.22)+tide*.20)+.63*eddy;
  float lightMark=shape(wave,1.04)*shape(endMask,.26);
  float darkMark=shape(-wave,1.10)*shape(-endMask,.50);
  vec3 glint=mix(lightColor*.67,vec3(.12,.21,.27),night);
  float bank=1.-smoothstep(.016,.057,abs(depth-.058-.021*wave));
  float rings=shape(cos(15.*bed.b+tide*2.+wave*.52),.87)*smoothstep(.18,.48,bed.b);
  rings*=smoothstep(-.35,.54,wave+.74*eddy);
  float gleam=lightMark*(.27+.11*shoal)+bank*(.14+.15*lightMark)+rings*.21;
  color=mix(color,glint,gleam*(1.-.70*bed.g)*(1.-.38*rainAmount));
  color*=1.-darkMark*.17;
  color+=vec3(.42,.153,.029)*bed.a*roomGlow*(.12+.29*smoothstep(.43,1.15,wave+.35*eddy));
  vec2 toHull=p-hull.xy;
  vec2 q=vec2(dot(toHull,vec2(hull.w,-hull.z)),dot(toHull,hull.zw));
  float footprint=length(q/vec2(.82,2.05));
  color*=.79+.21*smoothstep(.68,1.39,footprint);
  float wake=abs(q.x)-(.70+.23*max(0.,-q.y));
  float feather=(1.-smoothstep(.07,.24,abs(wake)))*(1.-smoothstep(1.4,5.3,-q.y))*smoothstep(.32,1.5,-q.y);
  color=mix(color,glint,.27*feather);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;
