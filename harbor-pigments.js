/* Small architectural marks are projected in their original roof, pane or sail
   space. Continuous coordinates give the pixel footprint even across tile laps. */
(() => {
  'use strict';
  const uvVertex = 'varying vec2 pigmentUv;\n';
  function paint(material, key, body, functions = '') {
    material.onBeforeCompile = shader => {
      shader.vertexShader = uvVertex + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npigmentUv=uv;');
      shader.fragmentShader = uvVertex + functions + '\n' + shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n' + body);
    };
    material.extensions = { ...material.extensions, derivatives: true };
    material.customProgramCacheKey = () => key;
    return material;
  }
  // UV is in shingle units. Only the two roof slopes carry a nonzero UV range.
  function roofGeometry(shape, length, depth, side) {
    const pos=shape.attributes.position, uv=shape.attributes.uv, n=shape.attributes.normal;
    for(let i=0;i<pos.count;i++) {
      if(n.getY(i)>.9) uv.setXY(i,(pos.getZ(i)+.5)*depth/.53,(pos.getX(i)*side+.5)*length/.42+.02);
      else uv.setXY(i,.28,.55);
    }
    return shape;
  }
  function slate(material) {
    material.userData.harborSeasonSurface='roof';
    return paint(material,'hand-painted-slate-26',`
      vec2 cell=vec2(pigmentUv.x+.5*mod(floor(pigmentUv.y),2.),pigmentUv.y);
      vec2 width=max(fwidth(pigmentUv),vec2(.001));
      float readable=1.-smoothstep(.15,.48,max(width.x,width.y));
      vec2 f=fract(cell);
      float shoulder=abs(f.x-.5);
      float lip=.80+.12*smoothstep(.22,.48,shoulder);
      float toe=1.-smoothstep(.014,.026+width.y*.85,abs(f.y-lip));
      float slit=(1.-smoothstep(.006,.018+width.x*.85,min(f.x,1.-f.x)))*(1.-smoothstep(.67,.87,f.y));
      float lapped=smoothstep(lip-width.y*.5,lip+width.y*.5,f.y);
      float panel=.5+.5*sin(floor(cell.x)*2.13+floor(cell.y)*1.77);
      vec3 paintBase=diffuseColor.rgb;
      vec3 tile=paintBase*mix(.955,1.045,panel);
      tile=mix(tile,tile*vec3(.77,.83,.92),lapped*.80);
      tile=mix(tile,paintBase*vec3(.39,.37,.40),max(slit,toe)*.56);
      diffuseColor.rgb=mix(paintBase,tile,readable);`);
  }
  function sail(material) {
    return paint(material,'windmill-linen-26',`
      vec2 p=pigmentUv*vec2(2.,7.);
      vec2 w=max(fwidth(p),vec2(.001)), d=abs(fract(p+.5)-.5);
      float visible=1.-smoothstep(.13,.43,max(w.x,w.y));
      float rib=(1.-smoothstep(.032,.056+w.y*.7,d.y))*visible;
      float broadFold=smoothstep(.40,.44,pigmentUv.x+.20*pigmentUv.y);
      diffuseColor.rgb*=mix(vec3(.86,.89,.94),vec3(1.),broadFold);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.49,.51,.53),rib*.66);`);
  }
  function gable(material) {
    return paint(material,'painted-gable-eave-27',`
      float roofLine=1.-2.*abs(pigmentUv.x-.5);
      float clearance=roofLine-pigmentUv.y;
      float edge=.12+.11*pigmentUv.x;
      float aa=max(.004,fwidth(clearance));
      float shelter=1.-smoothstep(edge-aa,edge+aa,clearance);
      float board=pigmentUv.x*13.;
      float footprint=max(.001,fwidth(board));
      float join=1.-smoothstep(.014,.032+footprint*.7,abs(fract(board+.5)-.5));
      float stain=.046*sin(floor(board)*2.13)-join*.31;
      diffuseColor.rgb*=1.+stain*(1.-smoothstep(.23,.54,footprint));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.59,.66,.74),shelter);`);
  }
  const paneInk=`
    vec2 paneFoot=max(fwidth(roomUv),vec2(.0001));
    float sashVisible=1.-smoothstep(.09,.29,max(paneFoot.x,paneFoot.y));
    vec2 sash=1.-smoothstep(vec2(.011),vec2(.024)+paneFoot*.75,abs(roomUv-vec2(.50,.53)));
    float sashInk=max(sash.x,sash.y)*sashVisible;
    diffuseColor.rgb*=1.-sashInk*.65;`;
  window.HarborPigments={roofGeometry,slate,sail,gable,paneInk};
})();
