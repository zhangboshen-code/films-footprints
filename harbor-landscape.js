/* Alpine gouache. Only the optical coefficients of the background are baked. */
(() => {
  'use strict';
  const T=window.THREE;
  const folder='assets/valley-paint/';

  const lattice=new Float32Array(64*64);
  let latticeSeed=26247;
  for(let i=0;i<lattice.length;i++){
    latticeSeed=(Math.imul(latticeSeed,1664525)+1013904223)>>>0;
    lattice[i]=latticeSeed/4294967296;
  }
  function noise(x,z){
    const ix=Math.floor(x),iz=Math.floor(z);
    let tx=x-ix,tz=z-iz;
    tx=tx*tx*(3-2*tx);tz=tz*tz*(3-2*tz);
    const a=(iz&63)*64,b=((iz+1)&63)*64,left=ix&63,right=(ix+1)&63;
    const top=lattice[a+left]+tx*(lattice[a+right]-lattice[a+left]);
    const bottom=lattice[b+left]+tx*(lattice[b+right]-lattice[b+left]);
    return top+(bottom-top)*tz;
  }
  function fbm(x,z){
    return (noise(x,z)-.5)*1.2+(noise(x*1.83-z*.38+9,z*1.83+x*.38)-.5)*.56+
      (noise(x*3.91+7,z*3.91-4)-.5)*.24;
  }
  function brushSheet(world){
    // Draw through all four edges of the tile before generating mip levels.
    const c=document.createElement('canvas');c.width=c.height=512;
    const ctx=c.getContext('2d');ctx.fillStyle='#808080';ctx.fillRect(0,0,512,512);
    let seed=3648312;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<230;i++){
      const x=random()*512,y=random()*512,long=8+random()*28,short=2+random()*5;
      const tilt=-.25+random()*.43,pigment=Math.round(64+random()*135);
      ctx.fillStyle='rgb('+pigment+','+pigment+','+pigment+')';
      for(const dx of [-512,0,512])for(const dy of [-512,0,512]){
        const atX=x+dx,atY=y+dy;
        if(atX+long<0||atX-long>512||atY+long<0||atY-long>512)continue;
        ctx.beginPath();ctx.ellipse(atX,atY,long,short,tilt,0,Math.PI*2);ctx.fill();
      }
    }
    const tile=world._tex(new T.CanvasTexture(c));
    tile.name='512px seamless elliptical brush';tile.wrapS=tile.wrapT=T.RepeatWrapping;
    tile.minFilter=T.LinearMipmapLinearFilter;tile.anisotropy=Math.min(4,world.renderer.capabilities.getMaxAnisotropy());
    return tile;
  }
  function dressGround(world,mat){
    const tile=brushSheet(world);
    mat.blending=T.NoBlending;
    mat.extensions={...mat.extensions,derivatives:true};
    mat.onBeforeCompile=shader=>{
      shader.uniforms.alpineBrush={value:tile};
      shader.vertexShader='varying vec3 groundPoint;varying vec3 groundNormal;\n'+shader.vertexShader
        .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\ngroundPoint=(modelMatrix*vec4(transformed,1.)).xyz;groundNormal=normalize(mat3(modelMatrix)*objectNormal);');
      shader.fragmentShader='varying vec3 groundPoint;varying vec3 groundNormal;uniform sampler2D alpineBrush;\n'+shader.fragmentShader
        .replace('#include <color_fragment>', "#include <color_fragment>\n"+[
          'vec2 land=groundPoint.xz;',
          'float upness=normalize(groundNormal).y;',
          'float exposed=1.-smoothstep(.43,.82,upness);',
          'float scumble=texture2D(alpineBrush,mat2(.91,.41,-.41,.91)*land/33.).r-.5;',
          'float plane=dot(normalize(groundNormal),normalize(vec3(-.68,.32,.72)));',
          'float cut=smoothstep(.17-fwidth(plane),.17+fwidth(plane)+.02,plane);',
          'float meadow=.5+.5*sin(land.x*.147+sin(land.y*.19)*1.85+land.y*.12);',
          'vec3 pasture=mix(vec3(.64,.82,.89),vec3(1.12,1.06,.79),smoothstep(.21,.72,meadow));',
          'vec3 cliff=mix(vec3(.64,.75,.90),vec3(1.10,1.03,.88),cut);',
          'diffuseColor.rgb*=mix(pasture,cliff,exposed)*(1.+scumble*.17);',
          // The first path crosses the village green, then splits at the gorge.
          'float laneZ=-6.8+2.5*sin(land.x*.169+.6)+1.4*sin(land.x*.37);',
          'float laneDist=abs(land.y-laneZ)*.89;',
          'float climbX=-20.+4.2*sin(land.y*.17)+2.7*sin(land.y*.32+.63);',
          'float hillRoad=abs(land.x-climbX)*.81+max(land.y+7.,0.)+max(-land.y-74.,0.);',
          'laneDist=min(laneDist,hillRoad);',
          'float track=(1.-smoothstep(.58,1.27,laneDist+.23*scumble))*smoothstep(.46,.82,upness)*smoothstep(2.7,4.1,abs(land.x+4.))*smoothstep(.65,1.2,groundPoint.y);',
          'float dab=texture2D(alpineBrush,land*vec2(.095,.19)).r-.5;',
          'float fleck=texture2D(alpineBrush,mat2(.8,-.6,.6,.8)*land*vec2(.25,.32)).r-.5;',
          'vec3 earth=mix(vec3(.36,.237,.132),vec3(.61,.436,.253),.52+scumble*.80+dab*.67+fleck*.27);',
          'diffuseColor.rgb=mix(diffuseColor.rgb,earth,track);',
          // Mineral bands at the lake edge, painted in the elevation of the
          // real bank. Break the line with the same broad strokes as the path.
          'float waterline=groundPoint.y+.10*sin(land.x*1.8+land.y)+.31*scumble;',
          'float strand=1.-smoothstep(.76,1.16,waterline);',
          'vec3 shale=mix(vec3(.080,.152,.156),vec3(.35,.326,.225),smoothstep(.47,.72,waterline));',
          'diffuseColor.rgb=mix(diffuseColor.rgb,shale*(.95+.36*dab),strand);',
          'float paintGrass=smoothstep(.68,.86,upness)*(1.-track)*smoothstep(.70,1.5,groundPoint.y);'
        ].join('\n'))
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=(paintGrass>.67?1.+floor(clamp(vViewPosition.z*.5,0.,63.)):65.)/255.;');
    };
    mat.customProgramCacheKey=()=>'alpine-brush-ground-v26';
  }

  function paintSky(weather,world){
    const uniforms=weather.skyUniforms={
      time:{value:0},wind:{value:0},cover:{value:.3},opacity:{value:1},top:{value:new T.Color()},
      horizon:{value:new T.Color()},cloud:{value:new T.Color()},shade:{value:new T.Color()},
      sunColor:{value:new T.Color()},sunDirection:{value:new T.Vector3(-.6,.8,.2)},
      sunPower:{value:1},night:{value:0},cloudBaked:{value:0},ridgeBaked:{value:0},
      bank:{value:null},alps:{value:null}
    };
    // One lighting pass for both the main camera and the reflected sky.
    const update=()=>{if(!weather.disposed){world.reflectionDirty=true;world._queue();}};
    let finishCloud,finishAlps;
    world.landscapePaintReady=Promise.all([
      new Promise(done=>{finishCloud=done;}),new Promise(done=>{finishAlps=done;})
    ]);
    const cube=new T.CubeTextureLoader().setPath(folder).load(
      ['px','nx','py','ny','pz','nz'].map(face=>'cloud-'+face+'.png'),()=>{
        finishCloud(true);if(weather.disposed)return;
        uniforms.cloudBaked.value=1;update();
      },undefined,()=>finishCloud(false));
    cube.generateMipmaps=false;cube.minFilter=T.LinearFilter;cube.magFilter=T.LinearFilter;
    const ridge=new T.TextureLoader().load(folder+'ridge-facets.png',()=>{
      finishAlps(true);if(weather.disposed)return;
      uniforms.ridgeBaked.value=1;update();
    },undefined,()=>finishAlps(false));
    ridge.generateMipmaps=false;ridge.minFilter=ridge.magFilter=T.NearestFilter;
    uniforms.bank.value=world._tex(cube);uniforms.alps.value=world._tex(ridge);
    const material=weather._mat(new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,depthTest:false,fog:false,extensions:{derivatives:true},
      vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:[
        'varying vec3 direction;uniform samplerCube bank;uniform sampler2D alps;',
        'uniform vec3 top,horizon,cloud,shade,sunColor,sunDirection;',
        'uniform float time,wind,cover,opacity,sunPower,night,cloudBaked,ridgeBaked;',
        'const float tau=6.28318530718;',
        'float hash(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}',
        'void main(){vec3 d=normalize(direction);float h=asin(clamp(d.y,-1.,1.));',
        'float dusk=smoothstep(.15,.56,horizon.r-horizon.b);',
        'vec3 c=mix(horizon,top,smoothstep(-.04,mix(.59,.36,max(dusk,night)),h));',
        'c+=vec3(.26,.098,.028)*dusk*(1.-smoothstep(.04,.24,abs(h-.15)));',
        'vec3 s=normalize(sunDirection);float lit=max(0.,dot(d,s));float disk=smoothstep(.99943,.99973,lit);',
        'c+=sunColor*(disk*.90+.06*pow(lit,54.))*sunPower*(1.-night);',
        'vec2 sphere=vec2(atan(d.x,-d.z),h);',
        'if(night>.005&&h>0.){vec2 grid=sphere*53.;vec2 cell=floor(grid);float pk=hash(cell);',
        'float r=length(fract(grid)-(.28+.43*vec2(hash(cell+4.),hash(cell+8.))));',
        'float star=(1.-smoothstep(.017,.037+fwidth(r),r))*step(.91,pk);',
        'float moon=dot(d,normalize(vec3(-.284,.248,-.94)));',
        'float glow=max(0.,1.-(1.-moon)*52.);',
        'c+=vec3(.35,.54,.97)*night*glow*glow*.22;',
        'float moonrise=smoothstep(.13,.87,night);',
        'c+=vec3(.78,.83,1.)*moonrise*(star*smoothstep(0.,.13,h)*.83+smoothstep(.99977,.99987,moon)*1.6);}',
        'float angle=time*.0010*wind;vec3 travel=d;travel.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*d.xz;',
        'vec3 bankData=textureCube(bank,travel).rgb;',
        'float level=floor(bankData.r*3.+.5)/3.;',
        'vec3 pigment=mix(horizon,mix(shade*vec3(.64,.81,1.02),cloud,level),opacity);',
        'float family=smoothstep(bankData.b-.085,bankData.b+.045,cover+.045);',
        'c=mix(c,pigment,bankData.g*family*cloudBaked);',
        'vec2 uv=vec2(fract(sphere.x/tau+.5),1.-(.37-h)/.42);',
        'vec4 f=texture2D(alps,clamp(uv,0.,1.));',
        'if(uv.y<=1.&&f.a>.01&&ridgeBaked>.5){',
        'float code=floor(f.b*255.+.5);float yaw=((floor(code/8.)+.5)/32.-.5)*tau;',
        'float ny=(mod(code,8.)+.5)/8.;float side=sqrt(1.-ny*ny);vec3 n=vec3(sin(yaw)*side,ny,cos(yaw)*side);',
        'vec3 mountainKey=normalize(vec3(s.x-.74,s.y*.28,s.z*.67));float facet=dot(n,mountainKey);',
        'float key=(.11+.54*smoothstep(.13,.27,facet)+.35*smoothstep(.53,.71,facet))*(.48+.52*clamp(sunPower,0.,1.));',
        'vec3 rock=mix(vec3(.098,.161,.208),vec3(.24,.342,.446),f.g);',
        'vec3 snow=mix(vec3(.24,.35,.46),vec3(.94,.93,.85),f.r);',
        'vec3 lightTone=mix(sunColor,cloud,.22);vec3 rockLight=mix(rock*(.45+.55*shade),snow*(.29+.71*lightTone),key);',
        'rockLight*=mix(vec3(1.),vec3(.155,.244,.43),night);',
        'rockLight+=vec3(.51,.17,.043)*dusk*key*f.r;',
        'c=mix(rockLight,horizon,clamp(.15+.34*f.a+cover*.12,0.,.84));',
        '}gl_FragColor=vec4(c,65./255.);',
        '#include <tonemapping_fragment>','#include <encodings_fragment>','}'
      ].join('\n')
    }));
    return new T.Mesh(weather._geo(new T.SphereGeometry(240,32,18)),material);
  }
  const cascadeY=y=>.32+(y-.32)*.49;
  window.HarborLandscape={fbm,dressGround,paintSky,cascadeY};
})();

