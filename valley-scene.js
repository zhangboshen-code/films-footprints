/* Valley Letters v21 — the waterfall harbor. Original procedural world. */
(() => {
  'use strict';
  const T = window.THREE, V = (x,y,z) => new T.Vector3(x,y,z);
  const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
  const mix = (a,b,t) => a+(b-a)*t;
  function random(seed){let s=seed;return()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296;}
  class ValleyScene {
    constructor(canvas,options={}){
      this.canvas=canvas;this.onPick=options.onPick||(()=>{});
      this.onFirstFrame=options.onFirstFrame;
      this.state={garden:['empty','empty','empty'],progress:[0,0,0],beacons:0,cast:'idle'};
      this.geometries=new Set();this.materials=new Set();this.textures=new Set();
      this.pickables=[];this.plants=[[],[],[]];this.wind=[];this.lamps=[];this.ripples=[];
      this.random=random(180720);this.harborMotion={};this.elapsed=0;this.frameNo=0;
      this.visible=true;this.disposed=false;this.raf=0;this.last=0;this.deadline=0;
      this.events=new AbortController();this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
      this.preparingGPU=Boolean(options.cooperative);
      const signal=options.signal;
      if(signal?.aborted){this.dispose();this.ready=Promise.resolve();return;}
      signal?.addEventListener('abort',()=>this.dispose(),{once:true,signal:this.events.signal});
      if(this.preparingGPU)this.ready=this._buildCooperatively();
      else{
        try{for(const _ of this._buildStages()){}}
        catch(error){this.dispose();throw error;}
        this.ready=Promise.resolve();
      }
    }
    async _buildCooperatively(){
      let slice=performance.now();
      try{
        for(const _ of this._buildStages()){
          if(performance.now()-slice>=10){
            // A normal task yields to timers and input as well as paint. A boosted
            // scheduler continuation can otherwise starve a pending close or navigation.
            await new Promise(resolve=>setTimeout(resolve,0));
            slice=performance.now();
          }
          if(this.disposed)return;
        }
      }catch(error){this.dispose();throw error;}
    }
    *_buildStages(){
      this.scene=new T.Scene();this.scene.background=new T.Color('#b3dfd9');this.scene.fog=new T.FogExp2('#b3dfd9',.0055);
      this.camera=new T.PerspectiveCamera(46,1,.15,600);this.camera.position.set(3,12,43);
      this.look=V(0,7,-6);this.goalLook=this.look.clone();this.goalPosition=this.camera.position.clone();this.focusName='home';
      // HarborPaper resolves silhouettes in linear light. Only its fullscreen
      // triangle reaches the canvas, so multisampling that buffer adds no detail.
      this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
      yield;
      this.touchDevice=matchMedia('(pointer: coarse)').matches;
      this.frameInterval=1000/(this.touchDevice?30:60);
      this.renderScale=1;this.slowSamples=0;this.sampleCount=0;this.stableWindows=0;this.reflectedAt=-Infinity;
      this.renderer.outputEncoding=T.sRGBEncoding;
      this.renderer.toneMapping=T.NoToneMapping;this.renderer.toneMappingExposure=1.12;
      this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.shadowMap.autoUpdate=false;
      this.raycaster=new T.Raycaster();this.pointer=new T.Vector2();this.waterY=.32;
      this.anchors={home:V(2,4,-3),post:V(7,4,-3),dock:V(7,1.4,9),garden:V(-15,2.5,2),tower:V(17,8,0),falls:V(-4,18,-25)};
      this._materials();yield* this._terrain();
      this._falls();yield;
      window.plantHarborLandscape?.(this);this._sky();yield;
      window.buildHarborVillage?.(this);yield;
      this._fishing();this._water();yield;
      yield* this._batchStatics();
      this.season='winter';this.hour=null;
      this.square=window.HarborSquare?new window.HarborSquare(this):null;yield;
      this.lakeLife=window.HarborFish?new window.HarborFish(this):null;
      this.catchEffect=window.ValleyCatchEffect?new window.ValleyCatchEffect(this):null;
      this.skiff=window.HarborSkiff?new window.HarborSkiff(this.scene,this.waterY):null;
      if(this.skiff)this._pick(this.skiff.shell,'ferryman');
      this.sun=new T.DirectionalLight('#fff3d0',1.8);this.sun.position.set(-28,48,30);this.sun.castShadow=true;
      Object.assign(this.sun.shadow.camera,{left:-40,right:40,top:42,bottom:-40,near:1,far:130});this.sun.shadow.mapSize.setScalar(this.touchDevice?1024:1536);
      this.sun.shadow.bias=-.00015;this.sun.shadow.normalBias=.05;this.scene.add(this.sun);this.keyLight=this.sun;
      this.ambient=new T.HemisphereLight('#c2eaff','#53762d',.9);this.scene.add(this.ambient);
      this.fill=new T.DirectionalLight('#e8ffed',.35);this.fill.position.set(30,18,-10);this.scene.add(this.fill);
      if(window.HarborWeather)this.weather=new window.HarborWeather({world:this,scene:this.scene,camera:this.camera,renderer:this.renderer,
        sun:this.sun,ambient:this.ambient,fill:this.fill,water:this.water,sky:this.sky,wetness:this.harborWetness,reducedMotion:this.reduced,
        rainbowPosition:{x:-4,y:2,z:-15},rainbowRadius:15,onInvalidate:()=>{this.reflectionDirty=true;this.renderer.shadowMap.needsUpdate=true;this._queue();}});
      this.paper=new window.HarborPaper(this.renderer,this.scene);
      this.renderer.shadowMap.needsUpdate=true;this.reflectionDirty=true;
      this._listen();this.resize();this.focus('home',true);this.setState(this.state,{initial:true});this._queue();
    }
    _geo(g) { this.geometries.add(g); return g; }
    _mat(m) { if (m.color) m.color.convertSRGBToLinear(); this.materials.add(m); return m; }
    _tex(t) { this.textures.add(t); return t; }
    _mesh(g, m, p, parent = this.scene, shadow = true) {
      const mesh = new T.Mesh(g, m); if (p) mesh.position.copy(p);
      mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    }
    _box(size, p, mat, parent, shadow = true) {
      const mesh = this._mesh(this.box, mat, p, parent, shadow); mesh.scale.set(...size); return mesh;
    }
    _beam(a, b, r, mat, parent, square = false) {
      const delta = b.clone().sub(a), mesh = this._mesh(square ? this.box : this.cylinder, mat, a.clone().add(b).multiplyScalar(.5), parent);
      mesh.scale.set(square ? r : r * 2, delta.length(), square ? r : r * 2);
      mesh.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize()); return mesh;
    }
    _pick(mesh, id) { mesh.userData.valleyId = id; this.pickables.push(mesh); return mesh; }

    _materials(){
      this.box=this._geo(new T.BoxGeometry(1,1,1));
      this.cylinder=this._geo(new T.CylinderGeometry(.5,.5,1,12));
      this.sphere=this._geo(new T.SphereGeometry(1,12,8));
      this.rockGeo=this._geo(new T.IcosahedronGeometry(1,0));
      const standard=(color,extra={})=>this._mat(new T.MeshStandardMaterial({color,roughness:.85,...extra}));
      this.m={
        wood:standard('#a47b42'),timber:standard('#5d422c'),stone:standard('#cbc9a6'),stoneDark:standard('#7e9577'),
        roof:standard('#427f91'),metal:standard('#455e61',{metalness:.6,roughness:.35}),
        brass:standard('#ddae54',{metalness:.5,roughness:.4}),path:standard('#d3c49b'),soil:standard('#6d4929'),
        leaf:standard('#4d963c',{side:T.DoubleSide}),leafLight:standard('#90bf39',{side:T.DoubleSide}),stem:standard('#6f8d32'),
        red:standard('#c35137'),orange:standard('#e49d3f'),pale:standard('#efdeb0'),white:standard('#e8eddd'),
        rope:standard('#b7a16c'),window:this._mat(new T.MeshBasicMaterial({color:'#ffe094',toneMapped:false})),
        lightOff:standard('#789698',{metalness:.2,roughness:.5})
      };
    }
    height(x,z){
      const soft=(v,a,b)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
      const peak=(cx,cz,h,sx,sz)=>h*Math.exp(-Math.pow((x-cx)/sx,2)-Math.pow((z-cz)/sz,2));
      // A broad valley floor separates the settlement from the distant crest strip.
      // The watercourse and its receiving terraces use the same elevation transform.
      const shoulder=Math.max(peak(-37,-45,9.8,23,24),peak(32,-52,10.6,26,24),
        peak(-11,-69,9,26,26),peak(-52,-26,10,17,23),peak(51,-34,10.5,21,27));
      let h=1.1+shoulder+soft(-z,9,34)*3.6*window.HarborLandscape.fbm(x*.061,z*.061);
      h+=peak(-14,-20,7.9,8,9)+peak(6,-22,5.4,7,10);
      h+=peak(-5,-54,12,30,23)+peak(-19,-49,3.8,12,24)+peak(14,-61,4.2,15,19);
      const town=soft(x,-32,-27)*(1-soft(x,28,33))*soft(z,-19,-14)*(1-soft(z,2,5));
      h=mix(h,2,town);
      const bay=soft(z,2,8)*(1-soft(Math.abs(x),29,40));
      h=mix(h,-1.8,bay);
      if(z>-19)h=mix(h,-1.1,(1-soft(Math.abs(x+4),2.8,4.2))*(1-soft(z,0,9)));
      if(z<=-19){
        let floor;
        if(z<-41)floor=33+(Math.min(8,-z-41))*.06;
        else if(z<-36)floor=mix(15,33,(-z-36)/5);
        else if(z<-29)floor=14.28+.18*Math.sin((z+36)*.55)+.11*Math.sin(x*1.7+z*.4);
        else if(z<-22)floor=mix(.1,14.8,(-z-22)/7)+.27*Math.sin(x*2.4+.6)*soft(-z,26.5,28.8);
        else floor=-.7;
        floor=window.HarborLandscape.cascadeY(floor);
        const upstream=soft(-z,44,70);
        const channel=x+4+upstream*5*Math.sin((z+44)*.066);
        const groove=(1-soft(Math.abs(channel),2.2,5.4))*(1-upstream);
        // Build actual rock below the upper source before carving the gorge;
        // a high waterfall must never originate in empty air above a low saddle.
        const rim=(1-soft(Math.abs(channel),3.9,22))*(1-upstream);
        const bank=(floor+2.4+.85*Math.sin(z*.28+x*.23))*rim;
        h=Math.max(h,bank);
        h=mix(h,floor,groove);
      }
      return h;
    }
    groundAt(x,z){
      const grid=this.terrainLayout;if(!grid||!this.terrainMesh)return null;
      if(x<grid.x[0]||z<grid.z[0]||x>grid.x[grid.nx]||z>grid.z[grid.nz])return null;
      const ix=this._cell(grid.x,x),iz=this._cell(grid.z,z);
      const fx=(x-grid.x[ix])/(grid.x[ix+1]-grid.x[ix]),fz=(z-grid.z[iz])/(grid.z[iz+1]-grid.z[iz]);
      const p=this.terrainMesh.geometry.attributes.position,i=iz*(grid.nx+1)+ix;
      const y00=p.getY(i),y10=p.getY(i+1),y01=p.getY(i+grid.nx+1),y11=p.getY(i+grid.nx+2);
      return fx+fz<=1?y00+fx*(y10-y00)+fz*(y01-y00):y11+(1-fx)*(y01-y11)+(1-fz)*(y10-y11);
    }
    _cell(axis,position){
      let lo=0,hi=axis.length-1;
      while(hi-lo>1){
        const middle=(lo+hi)>>1;
        if(axis[middle]<=position)lo=middle;else hi=middle;
      }
      return lo;
    }
    *_terrain(){
      // Preserve the original sampling through the houses, cliffs and shoreline.
      // A continuous grid with coarser outer rows avoids both seams and extra draws.
      const axis=(start,count,first,last)=>{
        const coordinates=[];
        for(let i=0;i<=count;i++)if((i>=first&&i<=last)||i%3===0||i===count)
          coordinates.push(start+i*140/count);
        return new Float32Array(coordinates);
      };
      const xs=axis(-70,240,72,168),zs=axis(-95,220,78,162);
      const nx=xs.length-1,nz=zs.length-1,vertices=(nx+1)*(nz+1);
      const position=new Float32Array(vertices*3),uv=new Float32Array(vertices*2);
      const indices=new Uint16Array(nx*nz*6);
      this.terrainLayout={nx,nz,x:xs,z:zs};
      for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
        if(i===0&&j%16===0)yield;
        const x=xs[i],z=zs[j];
        const a=j*(nx+1)+i;
        position[a*3]=x;position[a*3+1]=this.height(x,z);position[a*3+2]=z;
        uv[a*2]=(x+70)/140;uv[a*2+1]=(z+95)/140;
        if(i<nx&&j<nz){
          const f=(j*nx+i)*6;
          indices[f]=a;indices[f+1]=a+nx+1;indices[f+2]=a+1;
          indices[f+3]=a+1;indices[f+4]=a+nx+1;indices[f+5]=a+nx+2;
        }
      }
      yield;
      const g=this._geo(new T.BufferGeometry());g.setAttribute('position',new T.BufferAttribute(position,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();
      yield;
      const normal=g.attributes.normal,colors=new Float32Array(vertices*3);
      const grass=new T.Color(0x78916c),stone=new T.Color(0x9a998b),lichen=new T.Color(0x68746f),shore=new T.Color(0x91b098),slate=new T.Color(0x596b6c);
      const c=new T.Color(),wetSlate=new T.Color();
      for(let i=0;i<normal.count;i++){
        if(i%4096===0)yield;
        const x=position[i*3],y=position[i*3+1],z=position[i*3+2],up=normal.getY(i);
        const exposed=1-clamp((up-.55)/.32);c.copy(grass).lerp(stone,exposed);
        c.lerp(lichen,exposed*.20);
        if(y<1)c.lerp(shore,.4);
        // Saturated turf does not survive inside the scoured waterfall trough.
        // Fade into the existing rock instead of exposing a green shelf at each fall.
        const gorgeWidth=Math.exp(-Math.pow(Math.abs(x+4)/3.8,2));
        const gorgeLength=clamp((-z-18)/4)*clamp((z+46)/4);
        const wet=gorgeWidth*gorgeLength;
        if(wet>0)c.lerp(wetSlate.copy(slate).multiplyScalar(.90+.09*Math.sin(x*2.1+z*.7)),wet*.92);
        c.convertSRGBToLinear().toArray(colors,i*3);
      }
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      const terrainMaterial=this._mat(new T.MeshStandardMaterial({vertexColors:true,roughness:.96}));
      window.HarborLandscape.dressGround(this,terrainMaterial);
      this.terrainMesh=this._mesh(g,terrainMaterial,null,this.scene,true);
    }
    _falls(){
      this.fallMaterials=[];
      // Stable flowing marks along each fold; the same flow crosses the upper lip.
      const surfaceFlow=`float raceFoam(vec2 p,float t){
        float phase=p.y*1.24-t*2.16;
        float lane=sin(p.x*3.95+.53*sin(phase))+.44*cos(phase*1.26+p.x);
        return smoothstep(.56,.86,lane);
      }`;
      const lighting={daylight:{value:.9},tint:{value:new T.Color('#d3dfdb').convertSRGBToLinear()}};
      const syncLight=(renderer,scene,camera)=>{
        lighting.daylight.value=clamp(.30+(this.sun?.intensity??1.65)*.27+(this.ambient?.intensity??.7)*.20,.53,1.05);
        const tint=this.water?.material.uniforms.lightColor?.value;
        if(tint)lighting.tint.value.copy(tint);
        if(this.mistMat){
          const height=renderer.getRenderTarget()?.height||renderer.domElement.height;
          this.mistMat.uniforms.focal.value=height*.5*camera.projectionMatrix.elements[5];
        }
      };
      const uniforms=()=>({time:{value:0},...lighting});
      const vertex='varying vec2 vUv;varying vec3 vWorld;void main(){vUv=uv;vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

      const ribbon=(top,bottom,topWidth,bottomWidth,seed)=>{
        const p=[],uv=[],idx=[],rows=64,cols=34,rolling=seed>5;
        for(let j=0;j<=rows;j++){
          const t=j/rows,front=Math.pow(t,.68),cx=mix(top.x,bottom.x,t)+Math.sin(t*6+seed)*.055;
          let centerY=mix(top.y,bottom.y,t),centerZ=mix(top.z,bottom.z,front);
          if(rolling){
            // Begin within the plunge pool, travel horizontally, roll over a
            // rounded lip, then accelerate down the second rock face.
            if(t<.22){
              const run=t/.22;
              centerY=mix(top.y,14.82,run)+.086*Math.sin(run*9.45);
              centerZ=mix(top.z,-28.96,run);
            }else if(t<.34){
              const theta=(t-.22)/.12*Math.PI*.5;
              centerY=14.82-.84*(1-Math.cos(theta));centerZ=-28.96+.78*Math.sin(theta);
            }else{
              const fall=(t-.34)/.66;
              centerY=mix(13.98,bottom.y,fall);centerZ=mix(-28.18,bottom.z,Math.pow(fall,1.12));
            }
          }
          for(let i=0;i<=cols;i++){
            const u=i/cols,s=u*2-1,width=mix(topWidth,bottomWidth,t);
            const crest=(rolling?.012:.10)*Math.sin(u*17+seed)+(rolling?.007:.055)*Math.sin(u*37+seed);
            const side=.11*Math.sin(t*19+seed+s*2)*Math.pow(Math.abs(s),4);
            const falling=rolling?clamp((t-.20)/.20):1;
            const lip=rolling?Math.sin(Math.PI*clamp(t/.52)):0;
            const lipZ=(.11*Math.sin(u*7.3+seed)+.055*Math.sin(u*17.1))*lip;
            const lipY=(.105*Math.sin(u*11.3+seed)-.15*Math.pow(Math.abs(s),3)+s*.045)*lip;
            p.push(cx+s*width*.5+side,window.HarborLandscape.cascadeY(centerY+crest*Math.pow(1-t,3)+lipY),
              centerZ+lipZ+falling*(.10*Math.cos(u*14+seed)*Math.sin(t*Math.PI)+.045*Math.sin(t*18+u*9)));
            uv.push(u,t);
            if(i<cols&&j<rows){const a=j*(cols+1)+i;idx.push(a,a+1,a+cols+1,a+1,a+cols+2,a+cols+1);}
          }
        }
        const g=this._geo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(p,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
        const mat=this._mat(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{...uniforms(),seed:{value:seed},rolling:{value:rolling?1:0}},
          vertexShader:vertex,fragmentShader:
          `varying vec2 vUv;varying vec3 vWorld;uniform float time,seed,daylight,rolling;uniform vec3 tint;
          `+surfaceFlow+`
          void main(){
            vec2 uv=vUv;
            float phase=uv.y*12.6-time*2.94;
            float bend=sin(phase*.78+seed)*.53+sin(uv.y*5.+seed)*.61;
            float fold=sin(uv.x*21.+bend+.61*cos(phase*.63))+.69*cos(uv.x*9.4+seed-phase*.28);
            float broad=smoothstep(-.31,-.09,fold+.53*sin(phase+uv.x*6.));
            float tip=smoothstep(.62,.83,fold)*smoothstep(.11,.30,cos(phase+uv.x*7.5));
            float glancing=sin(uv.x*38.+bend*2.1+.5*cos(phase))*cos(phase*.64+uv.x*7.);
            tip=max(tip,smoothstep(.61,.77,glancing)*.67);
            float edges=smoothstep(.008,.071,uv.x)*(1.-smoothstep(.93,.994,uv.x));
            float eddy=sin(uv.x*24.+time*1.48+.54*cos(phase));
            float trail=1.-smoothstep(.967+.012*eddy,1.,uv.y);
            float roll=rolling*(1.-smoothstep(.205,.40,uv.y));
            vec3 spray=vec3(.845,.965,1.);
            vec3 water=mix(vec3(.149,.382,.572),vec3(.423,.697,.855),broad);
            float aeration=smoothstep(.77,.97,uv.y+.043*eddy+.04*fold);
            water=mix(water,spray,max(tip,aeration*.88));
            float current=raceFoam(vWorld.xz,time);
            float lip=1.-smoothstep(.01,.135,abs(uv.y-.255+.028*eddy));
            vec3 race=mix(vec3(.32,.613,.80),spray,.72*current+.26*lip);
            water=mix(water,race,roll)*daylight*mix(vec3(1.),tint,.38);
            float veil=mix(.63+.22*broad+.12*tip,.94,max(roll,aeration));
            float alpha=edges*trail*veil*(1.-roll*(1.-smoothstep(0.,.12,uv.y)));
            gl_FragColor=vec4(water,alpha);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`}));
        const mesh=this._mesh(g,mat,null,this.scene,false);mesh.renderOrder=2;mesh.onBeforeRender=syncLight;
        this.fallMaterials.push(mat);
      };
      ribbon(V(-4,33.15,-41.03),V(-4.2,15.00,-35.7),4.15,4.85,1.7);
      ribbon(V(-4.1,15.34,-35.82),V(-4.0,.37,-21.45),4.38,5.85,5.4);

      // Darker buttresses on either side of the chute keep its edge broken
      // against the pasture. Their tops follow the same snowy ledges as terrain.
      const outcrops=random(8214);
      this.m.stoneDark.color.set('#788481').convertSRGBToLinear();
      this.m.stoneDark.userData.harborSeasonSurface='roof';
      const crag=this._geo(new T.DodecahedronGeometry(1,0));
      for(const side of [-1,1])for(let i=0;i<18;i++){
        if(i===6||i===12&&side>0)continue;
        const z=-40.6+i*1.06+outcrops()*.45;
        const x=-4+side*((i<10?3.10:3.58)+outcrops()*.85);
        const y=this.groundAt(x,z);
        const boulder=this._mesh(crag,this.m.stoneDark,V(x,y-.56,z));
        boulder.scale.set(.94+outcrops()*.88,.81+outcrops()*1.28,1.02+outcrops()*.98);
        boulder.rotation.set(.15+outcrops()*.30,.32+outcrops()*.53,side*(.20+outcrops()*.25));
      }

      // The intermediate plunge pool has a carved shoreline and depth. Foam is
      // concentrated at the impact and flows toward the uneven overflow lip.
      for(const [cx,y,cz,w,d,seed] of [[-4.1,14.75,-32.5,5.65,9.1,2.0],[-4,.39,-18.85,8.3,12.1,7.0]]){
        const p=[cx,window.HarborLandscape.cascadeY(y),cz],uv=[.5,.5],idx=[],n=56;
        for(let i=0;i<=n;i++){
          const a=i/n*Math.PI*2,r=1+.047*Math.sin(a*5+seed)+.033*Math.sin(a*9-seed);
          const x=Math.cos(a)*r,z=Math.sin(a)*r;
          p.push(cx+x*w*.5,window.HarborLandscape.cascadeY(y),cz+z*d*.5);uv.push(.5+x*.5,.5+z*.5);
          if(i<n)idx.push(0,i+1,i+2);
        }
        const g=this._geo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(p,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
        const mat=this._mat(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
          uniforms:{...uniforms(),upper:{value:y>1?1:0},impactUV:{value:new T.Vector2(.5+(y>1?-.1:0)/w,.5+((y>1?-35.7:-21.45)-cz)/d)}},vertexShader:vertex,
          fragmentShader:'varying vec2 vUv;varying vec3 vWorld;uniform vec2 impactUV;uniform float time,daylight,upper;uniform vec3 tint;'+surfaceFlow+
          'void main(){vec2 p=vUv-.5;float edge=1.-smoothstep(.43,.53,length(p));'+
          'vec2 hit=(vUv-impactUV)*vec2(2.19,mix(7.65,5.4,upper));'+
          'float travel=max(0.,hit.y);float channel=1.-smoothstep(.48,1.,abs(hit.x));'+
          'float streak=raceFoam(vWorld.xz,time);'+
          'float radius=length(hit*vec2(1.74,1.))+.10*sin(vWorld.x*4.3+time);'+
          'float ring=smoothstep(.47,.87,cos(5.2*radius-time*2.77+.37*streak));'+
          'float swell=(1.-smoothstep(.22,1.30,radius))*(.75+.25*streak);'+
          'float trail=exp(-travel*.52);'+
          'float foam=clamp(swell+trail*(.56*ring+.49*streak+.10),0.,1.);'+
          'vec3 c=mix(vec3(.18,.43,.65),vec3(.86,.978,1.),foam);'+
          'c*=daylight*mix(vec3(1.),tint,.38);'+
          'float alpha=mix((.49*trail+.74*foam+.46*ring*trail)*channel,.94,upper)*edge;'+
          'alpha=min(.95,alpha);'+
          'gl_FragColor=vec4(c,alpha);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'}));
        const mesh=this._mesh(g,mat,null,this.scene,false);mesh.renderOrder=1;mesh.onBeforeRender=syncLight;this.fallMaterials.push(mat);
      }

      // Preserve the existing walkable-looking suspension bridge and its picks.
      const left=-11,right=3,z=-31,ly=this.height(left,z)+.28,ry=this.height(right,z)+.28;
      const curve=x=>mix(ly,ry,(x-left)/(right-left))-Math.sin((x-left)/(right-left)*Math.PI)*1.6;
      const n=34;
      for(let i=0;i<n;i++){const x=left+i*(right-left)/(n-1),plank=this._box([.40,.14,1.7],V(x,curve(x),z),this.m.wood);this._pick(plank,'falls');}
      for(const x of [left,right])for(const dz of [-.9,.9])this._beam(V(x,this.height(x,z)-.5,z+dz),V(x,curve(x)+2,z+dz),.14,this.m.timber,undefined,true);
      for(const dz of [-.9,.9])for(let i=0;i<22;i++){const x=left+i*(right-left)/22,step=(right-left)/22;this._beam(V(x,curve(x)+1.2,z+dz),V(x+step,curve(x+step)+1.2,z+dz),.04,this.m.rope);if(i%2===0)this._beam(V(x,curve(x),z+dz),V(x,curve(x)+1.2,z+dz),.025,this.m.rope);}
      this.anchors.falls=V(-4,(ly+ry)/2,-31);
      // A soft bank of foam at each impact, bounded droplets tracing short
      // arcs and a thinner mist above them. Spread the sources over the full
      // width of each sheet so the far view retains an uneven white fringe.
      const positions=[],seeds=[],spray=random(5728);
      for(let i=0;i<216;i++){
        const upper=i%2,span=upper?3.92:4.82;
        const x=(upper?-4.2:-4)+(spray()-.5)*span;
        const y=window.HarborLandscape.cascadeY(upper?15.27:.50);
        positions.push(x,y,(upper?-35.45:-21.13)+spray()*.67);
        seeds.push(spray(),spray(),spray());
      }
      const g=this._geo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('seed',new T.Float32BufferAttribute(seeds,3));
      this.mistMat=this._mat(new T.ShaderMaterial({transparent:true,depthWrite:false,
        uniforms:{...uniforms(),focal:{value:640}},
        vertexShader:`attribute vec3 seed;
          uniform float time,focal;
          varying float fade,softness;
          void main(){
            float sheet=step(.25,seed.z),drop=step(.66,seed.z);
            float age=fract(seed.x+time*(.35+.28*sheet+.38*drop+.21*seed.y));
            float angle=seed.z*42.;
            vec3 p=position;
            p.x+=cos(angle)*age*(.49+seed.y*.79);
            p.z+=age*(.49+.45*sin(angle)+seed.y*1.32);
            float arch=4.*age*(1.-age);
            float height=mix(.18+.33*seed.y,.46+.81*seed.y,drop);
            p.y+=mix(age*(.87+seed.y),arch*height,sheet);
            float diameter=mix(1.49+age*1.58,.75+.46*seed.y+.28*age,sheet);
            diameter=mix(diameter,.066+.105*seed.y,drop);
            vec4 v=modelViewMatrix*vec4(p,1.);
            gl_Position=projectionMatrix*v;
            gl_PointSize=clamp(focal*diameter/max(.1,-v.z),1.25,96.);
            fade=arch*mix(.087,.51+.27*drop,sheet);
            softness=mix(.03,.24+.045*drop,sheet);
          }`,
        fragmentShader:`varying float fade,softness;
          uniform float daylight;uniform vec3 tint;
          void main(){
            vec2 p=gl_PointCoord-.5;
            float r=length(p*vec2(1.,1.15));
            float alpha=1.-smoothstep(softness,.49,r);
            vec3 ink=mix(vec3(.46,.725,.93),vec3(.965,1.,1.),1.-smoothstep(.11,.47,r));
            gl_FragColor=vec4(ink*daylight*mix(vec3(1.),tint,.32),alpha*fade);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`}));
      this.mist=new T.Points(g,this.mistMat);this.mist.frustumCulled=false;
      this.mist.renderOrder=3;this.mist.onBeforeRender=syncLight;this.scene.add(this.mist);
    }
    _sky(){
      this.sky=this._mesh(this._geo(new T.SphereGeometry(260,32,18)),this._mat(new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
        vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec3 direction;void main(){float a=smoothstep(-.1,.8,normalize(direction).y);gl_FragColor=vec4(mix(vec3(.67,.86,.84),vec3(.12,.48,.66),a),1.);}' })),V(0,0,0),this.scene,false);this.sky.renderOrder=-100;this.sky.frustumCulled=false;
    }
    _fishing(){
      // East of the jetty: the full cast corridor is separate from both the
      // moored net boat and the postal skiff's western circuit.
      this.rodTip=(this.harborMotion.rodTip||V(8.9,3.52,12.2)).clone();
      this.fishing={phase:'idle',age:0,landing:V(12.4,this.waterY+.15,14.4),
        lastWaterPosition:V(12.4,this.waterY,14.4),castFrom:V(0,0,0),attachment:V(0,0,0),
        hook:V(0,0,0),windup:.24,flight:.94,splashAge:10,segments:32};
      this.anchors.float=this.fishing.landing;
      this.bobber=new T.Group();this.bobber.name='Fishing float / cast and retrieve';this.scene.add(this.bobber);
      this._mesh(this.sphere,this.m.pale,V(0,-.032,0),this.bobber).scale.set(.068,.127,.068);
      this._mesh(this.sphere,this.m.red,V(0,.047,0),this.bobber).scale.set(.067,.094,.067);
      this._beam(V(0,.10,0),V(0,.38,0),.012,this.m.red,this.bobber);
      this._beam(V(0,.28,0),V(0,.33,0),.013,this.m.white,this.bobber);
      const hit=this._mesh(this.sphere,this._mat(new T.MeshBasicMaterial({transparent:true,opacity:0,colorWrite:false,depthWrite:false})),V(0,.08,0),this.bobber,false);
      hit.scale.set(.36,.44,.36);this._pick(hit,'dock');
      const g=this._geo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array((this.fishing.segments+1)*3),3));
      g.attributes.position.setUsage(T.DynamicDrawUsage);
      this.line=new T.Line(g,this._mat(new T.LineBasicMaterial({color:'#d9e5da',transparent:true,opacity:.86,depthWrite:false})));
      this.line.name='Continuous rod-eye to float line';this.line.frustumCulled=false;this.scene.add(this.line);
      const leaderGeometry=this._geo(new T.BufferGeometry().setFromPoints([V(0,0,0),V(0,0,0)]));
      this.fishLeader=new T.Line(leaderGeometry,this.line.material);this.fishLeader.frustumCulled=false;this.fishLeader.visible=false;this.scene.add(this.fishLeader);
      for(let i=0;i<3;i++){const ring=this._mesh(this._geo(new T.RingGeometry(.4,.425,48)),this._mat(new T.MeshBasicMaterial({color:'#d6fff4',transparent:true,opacity:.3,side:T.DoubleSide,depthWrite:false})),V(12.4,this.waterY+.025,14.4),this.scene,false);ring.rotation.x=-Math.PI/2;this.ripples.push(ring);}
      const pivot=this.harborMotion.rodPivot;if(pivot)this.fishing.rodRest=pivot.quaternion.clone();
      this._updateFishing(0,0);
    }
    _updateFishing(dt,t){
      const f=this.fishing,reduced=this.reduced.matches,catching=!!this.catchEffect?.group.visible;
      if(reduced&&f.phase==='cast'){f.phase=this.state.cast==='bite'?'bite':'waiting';f.age=f.windup+f.flight;}
      if(!reduced){f.age+=dt;f.splashAge+=dt;}
      let angle=0,flight=0;
      if(f.phase==='cast'){
        if(f.age<f.windup)angle=-.46*Math.sin(f.age/f.windup*Math.PI*.5);
        else{flight=clamp((f.age-f.windup)/f.flight);angle=-.46*Math.exp(-flight*20)+.13*Math.sin(flight*Math.PI);}
      }else if(this.state.cast==='bite'&&!reduced)angle=Math.sin(t*8)*.018;
      const pivot=this.harborMotion.rodPivot;
      if(pivot&&f.rodRest){pivot.quaternion.copy(f.rodRest);pivot.rotateX(angle);pivot.updateMatrixWorld(true);}
      const marker=this.harborMotion.rodTipMarker;
      if(marker)marker.getWorldPosition(this.rodTip);
      else if(this.harborMotion.rodTip)this.rodTip.copy(this.harborMotion.rodTip);
      this.bobber.visible=true;this.line.visible=true;this.fishLeader.visible=catching;
      if(catching){
        this.catchEffect.getHookPosition(f.hook);this.bobber.position.copy(f.hook);this.bobber.position.y+=.34;
        f.phase='retrieve';this.bobber.rotation.z=0;
      }else if(f.phase==='cast'&&f.age<f.windup){
        this.bobber.position.copy(this.rodTip);this.bobber.position.y-=.92;
        f.castFrom.copy(this.bobber.position);this.bobber.rotation.z=0;
      }else if(f.phase==='cast'){
        this.bobber.position.lerpVectors(f.castFrom,f.landing,flight);
        this.bobber.position.y+=Math.sin(flight*Math.PI)*2.4;
        this.bobber.rotation.z=Math.sin(flight*Math.PI)*-.22;
        if(flight>=1){f.phase=this.state.cast==='bite'?'bite':'waiting';f.splashAge=0;}
      }else if(this.state.cast!=='idle'){
        f.phase=this.state.cast;this.bobber.position.copy(f.landing);
        this.bobber.position.y+=reduced?(this.state.cast==='bite'?-.12:0):Math.sin(t*2.2)*.035-(this.state.cast==='bite'?Math.max(0,Math.sin(t*8))*.18:0);
        this.bobber.rotation.z=reduced?0:this.state.cast==='bite'?Math.sin(t*8)*.17:Math.sin(t)*.04;
      }else{
        f.phase='idle';this.bobber.position.copy(this.rodTip);this.bobber.position.y-=.92;
        this.bobber.rotation.z=reduced?0:Math.sin(t*1.4)*.035;
      }
      this.bobber.updateMatrixWorld(true);
      f.attachment.set(0,.38,0);this.bobber.localToWorld(f.attachment);
      const a=this.rodTip,b=f.attachment,points=this.line.geometry.attributes.position;
      const hanging=f.phase==='idle'||f.phase==='cast'&&f.age<f.windup;
      const sag=hanging?.015:f.phase==='cast'?.12+.6*Math.sin(flight*Math.PI):catching?.12:.35;
      for(let i=0;i<=f.segments;i++){
        const u=i/f.segments,curve=4*u*(1-u);
        points.setXYZ(i,mix(a.x,b.x,u),mix(a.y,b.y,u)-sag*curve,mix(a.z,b.z,u));
      }
      points.needsUpdate=true;
      if(catching){const p=this.fishLeader.geometry.attributes.position;p.setXYZ(0,this.bobber.position.x,this.bobber.position.y-.13,this.bobber.position.z);p.setXYZ(1,f.hook.x,f.hook.y,f.hook.z);p.needsUpdate=true;}
      const wet=!catching&&(f.phase==='waiting'||f.phase==='bite');
      if(wet){f.lastWaterPosition.copy(this.bobber.position);f.lastWaterPosition.y=this.waterY;}
      this.ripples.forEach((r,i)=>{
        r.visible=wet||catching&&f.splashAge<1.2;
        const phase=reduced?(i+1)/4:(t*(this.state.cast==='bite'?.9:.4)+i/3)%1;
        r.position.set(f.lastWaterPosition.x,this.waterY+.025,f.lastWaterPosition.z);
        r.scale.setScalar(.4+phase*3);r.material.opacity=(1-phase)*(this.state.cast==='bite'?.38:.23);
      });
    }
    _water(){
      this.reflectionTarget=new T.WebGLRenderTarget(768,768,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,format:T.RGBFormat});
      this.reflectionCamera=new T.PerspectiveCamera();this.textureMatrix=new T.Matrix4();
      const mat=this._mat(new T.ShaderMaterial({uniforms:{
        reflection:{value:this.reflectionTarget.texture},textureMatrix:{value:this.textureMatrix},time:{value:0},eye:{value:this.camera.position},
        waterColor:{value:new T.Color('#178d9d').convertSRGBToLinear()},lightColor:{value:new T.Color('#fff7cb').convertSRGBToLinear()},sunDirection:{value:V(-.5,.75,.3).normalize()},rainAmount:{value:0}},
        vertexShader:'varying vec4 mirrorCoord;varying vec3 worldPoint;uniform mat4 textureMatrix;void main(){vec4 world=modelMatrix*vec4(position,1.);worldPoint=world.xyz;mirrorCoord=textureMatrix*world;gl_Position=projectionMatrix*viewMatrix*world;}',
        fragmentShader:window.harborLakeFragment||'precision highp float;varying vec4 mirrorCoord;varying vec3 worldPoint;uniform sampler2D reflection;uniform float time;uniform vec3 eye;uniform vec3 waterColor;uniform vec3 lightColor;void main(){vec2 wave=vec2(sin(worldPoint.x*1.2+worldPoint.z*.54-time*.65),cos(worldPoint.z*1.7-worldPoint.x*.6-time*.47))*.0009;vec3 reflected=texture2D(reflection,mirrorCoord.xy/mirrorCoord.w+wave).rgb;vec3 view=normalize(eye-worldPoint);float f=.43+.4*pow(1.-max(view.y,0.),3.);float bank=clamp(smoothstep(24.,38.,abs(worldPoint.x))+(1.-smoothstep(.0,7.,worldPoint.z))*.3,0.,1.);vec3 base=mix(waterColor,vec3(.13,.38,.29),bank*.7);vec3 c=mix(base,reflected,f);float shine=pow(max(0.,sin(worldPoint.x*8.+worldPoint.z*5.-time*.8)*sin(worldPoint.z*7.+time*.6)),27.);c+=lightColor*shine*.055;gl_FragColor=vec4(c,1.);\\n#include <tonemapping_fragment>\\n#include <encodings_fragment>}'.replace(/\\n/g,'\n')
      }));
      this.water=this._mesh(this._geo(new T.PlaneGeometry(260,240)),mat,V(0,this.waterY,15),this.scene,false);this.water.rotation.x=-Math.PI/2;this.water.receiveShadow=false;
      window.installHarborWaterDetails?.(this);
    }
    setState(next={},options={}){
      const previousCast=this.state.cast;
      this.state={...this.state,...next};
      for(let i=0;i<3;i++){const stage=this.state.garden?.[i]||'empty',p=clamp(this.state.progress?.[i]||0),size=stage==='empty'?.001:stage==='ready'?1:mix(.28,.94,p);
        (this.plants[i]||[]).forEach(plant=>{
          plant.visible=stage!=='empty';plant.userData.target=size;
          if(plant.userData.fruit)plant.userData.fruit.visible=stage==='ready';
          if(!plant.visible||this.reduced.matches)plant.scale.setScalar(size);
        });}
      this.lamps.forEach((lamp,i)=>{const on=i<clamp(Number(this.state.beacons)||0,0,3);lamp.mesh.material=on?this.m.window:this.m.lightOff;if(lamp.light)lamp.light.intensity=on?1.8:0;});
      if(Object.prototype.hasOwnProperty.call(next,'cast')){
        const f=this.fishing;
        // The first model snapshot is restoration, not a new user cast. This
        // also resumes a saved waiting/bite state without a duplicate splash.
        if(previousCast==='idle'&&this.state.cast==='waiting'&&this._stateReceived&&!options.immediate&&!this.reduced.matches){
          f.phase='cast';f.age=0;f.castFrom.copy(this.rodTip);f.castFrom.y-=.92;
        }else if(f.phase!=='cast'||this.state.cast==='idle')f.phase=this.state.cast;
        if(!options.initial)this._stateReceived=true;
        this._updateFishing(0,this.elapsed);
      }
      this.renderer.shadowMap.needsUpdate=true;this.reflectionDirty=true;this._queue();
    }
    setWeather(mode,options={}){
      this.weatherMode=['sunny','sunset','rain','afterrain','snow'].includes(mode)?mode:'sunny';this.weather?.setWeather(this.weatherMode,options);
      this.setQuayLight?.(this.weatherMode==='snow'?'rain':this.weatherMode);
      this.reflectionDirty=true;this.renderer.shadowMap.needsUpdate=true;this._queue();
    }
    setSeason(season){
      this.season=['spring','summer','autumn','winter'].includes(season)?season:'winter';
      this.weather?.setSeason?.(this.season);
      this.reflectionDirty=true;this.renderer.shadowMap.needsUpdate=true;this._queue();
    }
    setHour(hour){
      this.hour=typeof hour==='number' && Number.isFinite(hour) && hour>=0 && hour<24?hour:null;
      this.weather?.setHour?.(this.hour,{immediate:this.preparingGPU||this.reduced.matches||!this.frameNo});
      this.reflectionDirty=true;this.renderer.shadowMap.needsUpdate=true;this._queue();
    }
    _followSkiff(){
      const root=this.skiff.root;
      this.goalLook.set(0,.76,.36);
      this.goalPosition.set(3.35,1.90,.65).sub(this.goalLook)
        .multiplyScalar(this.camera.aspect<.8?1.25:1).add(this.goalLook);
      root.updateWorldMatrix(true,false);
      this.goalLook.applyMatrix4(root.matrixWorld);
      this.goalPosition.applyMatrix4(root.matrixWorld);
    }
    focus(id='home',immediate=false){
      const hillside=id==='dairy'||id==='atelier';
      const fromHillside=this.focusName==='dairy'||this.focusName==='atelier';
      this.focusName=id.startsWith('garden-')?'garden':id;
      const views={home:[[2,9.6,40.5],[0,5.1,-4]],post:[[12,7.5,16],[7,4,-3]],dock:[[15.4,5.7,20.2],[8.7,2,12]],
        garden:[[-9,8.5,15],[-15,2.6,2]],tower:[[28,13,20],[17,7,0]],falls:[[14,14.5,1],[-4,10.8,-30]],square:[[-5.3,7.9,9.8],[1.25,4.10,-2.45]]};
      let view=views[this.focusName]||views.home;
      if(hillside){
        const house=this.square?.group.getObjectByName(id==='dairy'?'Fromagerie du Col':'Cartographer Atelier');
        if(house){
          const {x,y,z}=house.getWorldPosition(V(0,0,0)),distance=clamp(.78/this.camera.aspect,1,1.72);
          // The clock loft occupies the eastern approach to the atelier.
          // Stay above the alley and gain height on narrow displays.
          view=id==='atelier'
            ? [[x+.14,y+1.35+4.25*distance,z+8.15],[x,y+1.35,z+.1]]
            : [[x+4*distance,y+1.5+3.6*distance,z+9*distance],[x,y+1.5,z+.1]];
        }
      }
      if(this.camera.aspect<.8&&this.focusName==='home')view=[[6,10.8,40],[3.8,4.8,-2]];
      // Keep the float above the bottom letter panel on narrow screens.
      if(this.canvas.clientWidth<=600&&this.focusName==='dock')view=[[21,10,30],[10,0,13]];
      this.goalPosition.set(...view[0]);this.goalLook.set(...view[1]);
      if(this.focusName==='ferryman'&&this.skiff){this._followSkiff();immediate=true;}
      // A direct cut between streets avoids travelling through roofs on the steep bank.
      if(immediate||this.reduced.matches||hillside||fromHillside){this.camera.position.copy(this.goalPosition);this.look.copy(this.goalLook);this.camera.lookAt(this.look);}
      this.reflectionDirty=true;this._queue();
    }
    projection(id){const p=this.anchors[id];if(!p)return null;const v=p.clone().project(this.camera);return{x:(v.x+1)/2,y:(1-v.y)/2,visible:v.z>-1&&v.z<1&&Math.abs(v.x)<=1&&Math.abs(v.y)<=1};}
    resize(){
      const r=this.canvas.getBoundingClientRect(),width=Math.max(1,r.width),height=Math.max(1,r.height);
      const dpr=devicePixelRatio||1;
      if(width===this.viewWidth&&height===this.viewHeight&&dpr===this.viewDpr)return;
      this.viewWidth=width;this.viewHeight=height;this.viewDpr=dpr;
      this._resizeBuffers();
      this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
      this.focus(this.focusName,true);this.reflectionDirty=true;this._queue();
    }
    _resizeBuffers(){
      const width=this.viewWidth,height=this.viewHeight;
      // Bound ultra-wide and high-DPI drawing buffers; HTML controls stay at display resolution.
      const pixelBudget=this.touchDevice?1500000:3686400;
      const ceiling=Math.min(this.viewDpr,this.touchDevice?1.3:1.6,Math.sqrt(pixelBudget/(width*height)));
      const ratio=ceiling*this.renderScale;
      this.renderer.setDrawingBufferSize(width,height,ratio);
      this.paper.resize(this.canvas.width,this.canvas.height,ratio);
      // The water shader warps and filters its planar reflection. It needs fewer
      // texels than the primary camera, especially on a portrait display.
      const mirrorRatio=this.renderScale*Math.min(ceiling*.68,(this.touchDevice?576:960)/Math.max(width,height));
      this.reflectionTarget.setSize(Math.max(1,Math.round(width*mirrorRatio)),Math.max(1,Math.round(height*mirrorRatio)));
      this.reflectionDirty=true;
    }
    _trackFrame(frameMs){
      if(frameMs>1000)return;
      this.sampleCount++;
      if(frameMs>this.frameInterval*1.48)this.slowSamples++;
      if(this.sampleCount<48)return;
      const previous=this.renderScale;
      if(this.slowSamples>=18){
        this.renderScale=Math.max(.65,previous*.85);this.stableWindows=0;
        if(this.renderScale===previous)this.frameInterval=1000/30;
      }else if(this.slowSamples<=2 && previous<1){
        // Recover quietly after sustained headroom, not on every view change.
        if(++this.stableWindows>=10){this.renderScale=Math.min(1,previous/.85);this.stableWindows=0;}
      }else this.stableWindows=0;
      if(previous!==this.renderScale)this._resizeBuffers();
      this.slowSamples=this.sampleCount=0;
    }
    *_batchStatics() {
      // Retain individual ray targets and animated parts, merge the remaining
      // architecture by material in world space. No third-party geometry helper.
      this.scene.updateMatrixWorld(true);
      const excluded = new Set([this.water, this.sky, this.matte, this.mountains, this.boat, this.bobber, this.flag, ...this.ripples, ...this.lamps.map(l => l.mesh)]);
      this.bobber.traverse(o=>excluded.add(o));
      for (const value of Object.values(this.harborMotion)) if (value?.traverse) value.traverse(o => excluded.add(o));
      this.plants.flat().forEach(p => p.traverse(o => excluded.add(o)));
      this.wind.forEach(w => w.object.traverse(o => excluded.add(o)));
      const groups = new Map();
      this.scene.traverse(mesh => {
        if (!mesh.isMesh || mesh.isInstancedMesh || excluded.has(mesh) || !mesh.visible || Array.isArray(mesh.material) || mesh.material.transparent) return;
        const attributes = Object.keys(mesh.geometry.attributes).sort().join(',');
        const key = mesh.material.uuid + '/' + attributes + '/' + mesh.castShadow + '/' + mesh.receiveShadow;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(mesh);
      });
      const vertex=new T.Vector3(),normalTransform=new T.Matrix3();
      for (const meshes of groups.values()) {
        if(meshes.length<2)continue;
        yield;
        // Compact index buffers also work on WebGL 1 without 32-bit index support.
        let first=0;
        while(first<meshes.length){
          let end=first,count=0,corners=0;
          while(end<meshes.length){
            const shape=meshes[end].geometry,n=shape.attributes.position.count;
            if(count+n>65535)break;
            count+=n;corners+=shape.index?.count??n;end++;
          }
          // A single large source is already one draw. Keep its original index type.
          if(end-first<2){first++;continue;}
          const source=meshes[first],geo=this._geo(new T.BufferGeometry());
          const names=Object.keys(source.geometry.attributes);
          for(const name of names){
            const size=source.geometry.attributes[name].itemSize;
            geo.setAttribute(name,new T.BufferAttribute(new Float32Array(count*size),size));
          }
          const index=new Uint16Array(corners);
          let base=0,cursor=0;
          for(let i=first;i<end;i++){
            if((i-first)%96===0)yield;
            const mesh=meshes[i],shape=mesh.geometry,matrix=mesh.matrixWorld,n=shape.attributes.position.count;
            normalTransform.getNormalMatrix(matrix);
            for(const name of names){
              const src=shape.attributes[name],out=geo.attributes[name];
              if(name==='position'||name==='normal'||name==='tangent'){
                for(let j=0;j<n;j++){
                  vertex.fromBufferAttribute(src,j);
                  if(name==='position')vertex.applyMatrix4(matrix);
                  else if(name==='normal')vertex.applyNormalMatrix(normalTransform);
                  else {vertex.transformDirection(matrix);out.setW(base+j,src.getW(j));}
                  out.setXYZ(base+j,vertex.x,vertex.y,vertex.z);
                }
              }else out.array.set(src.array,base*src.itemSize);
            }
            const srcIndex=shape.index?.array;
            if(srcIndex)for(let j=0;j<srcIndex.length;j++)index[cursor++]=base+srcIndex[j];
            else for(let j=0;j<n;j++)index[cursor++]=base+j;
            base+=n;
            // Static pick proxies keep their last world matrix for Mesh.raycast.
            mesh.parent.remove(mesh);
          }
          geo.setIndex(new T.BufferAttribute(index,1));geo.computeBoundingSphere();
          const joined=this._mesh(geo,source.material,null,this.scene,source.castShadow);
          joined.receiveShadow=source.receiveShadow;
          first=end;
        }
      }
    }

    _reflect() {
      const c = this.reflectionCamera, y = this.waterY;
      c.position.copy(this.camera.position); c.position.y = 2 * y - c.position.y;
      const target = this.look.clone(); target.y = 2 * y - target.y;
      c.up.set(0, -1, 0); c.lookAt(target); c.near = this.camera.near; c.far = this.camera.far; c.aspect = this.camera.aspect; c.fov = this.camera.fov;
      c.updateProjectionMatrix(); c.updateMatrixWorld();
      this.textureMatrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
      this.textureMatrix.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      // Clip submerged geometry in the mirrored camera (oblique near plane).
      const plane = new T.Plane(V(0, 1, 0), -y).applyMatrix4(c.matrixWorldInverse);
      const clip = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), projection = c.projectionMatrix;
      const q = new T.Vector4((Math.sign(clip.x) + projection.elements[8]) / projection.elements[0], (Math.sign(clip.y) + projection.elements[9]) / projection.elements[5], -1, (1 + projection.elements[10]) / projection.elements[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      projection.elements[2] = clip.x; projection.elements[6] = clip.y; projection.elements[10] = clip.z + 1 - .003; projection.elements[14] = clip.w;
      this.water.visible = false; const rippleVisibility=this.ripples.map(r=>r.visible);this.ripples.forEach(r => r.visible = false);
      const shadowUpdate = this.renderer.shadowMap.autoUpdate, tone = this.renderer.toneMapping; this.renderer.shadowMap.autoUpdate = false;
      this.renderer.toneMapping = T.NoToneMapping;
      this.renderer.setRenderTarget(this.reflectionTarget); this.renderer.render(this.scene, c); this.renderer.setRenderTarget(null);
      this.renderer.shadowMap.autoUpdate = shadowUpdate; this.renderer.toneMapping = tone; this.water.visible = true; this.ripples.forEach((r,i) => r.visible = rippleVisibility[i]);
    }
    _listen() {
      const on = (target, name, fn, opts = {}) => target.addEventListener(name, fn, { ...opts, signal: this.events.signal });
      let down = null;
      on(this.canvas, 'pointerdown', e => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
      on(this.canvas, 'pointercancel', () => { down = null; });
      on(this.canvas, 'pointerup', e => {
        if (!down || down.id !== e.pointerId || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || e.button !== 0) { down = null; return; }
        down = null; const rect = this.canvas.getBoundingClientRect();
        this.pointer.set((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2);
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const targets=this.pickables.filter(object=>{for(let p=object;p;p=p.parent)if(!p.visible)return false;return true;});
        const hits = this.raycaster.intersectObjects(targets, false);
        if (hits.length) this.onPick(hits[0].object.userData.valleyId);
      });
      on(document, 'visibilitychange', () => { this.last = this.deadline = 0; if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; } else this._queue(); });
      on(this.reduced, 'change', () => { if (this.reduced.matches) this.focus(this.focusName, true); this._queue(); });
      this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(this.canvas);
      this.visibility = new IntersectionObserver(entries => { this.visible = entries[0].isIntersecting; if (this.visible) { this.last = this.deadline = 0; this._queue(); } else { cancelAnimationFrame(this.raf); this.raf = 0; } }); this.visibility.observe(this.canvas);
      on(this.canvas, 'webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(this.raf); this.raf = 0; this.contextLost = true; });
      on(this.canvas, 'webglcontextrestored', () => { this.contextLost = false; this.reflectionDirty = true; this.renderer.shadowMap.needsUpdate = true; this.setQuayLight?.(this.weatherMode==='snow'?'rain':this.weatherMode||'sunny',true); this._queue(); });
    }

    setBoatPlayback(enabled){
      this.boatPlayback=enabled;
      this._queue();
    }
    _queue(){if(!this.preparingGPU&&!this.raf&&!this.disposed&&!document.hidden&&this.visible&&!this.contextLost)this.raf=requestAnimationFrame(t=>this._draw(t));}
    _draw(now){
      this.raf=0;if(this.preparingGPU||this.disposed||document.hidden||!this.visible||this.contextLost)return;
      const interval=this.frameInterval;
      if(this.deadline&&now+.75<this.deadline){this._queue();return;}
      this.deadline=!this.deadline||now-this.deadline>interval?now+interval:this.deadline+interval;
      if(this.last&&!this.reduced.matches)this._trackFrame(now-this.last);
      const dt=Math.min(.08,this.last?(now-this.last)/1000:1/30);this.last=now;if(!this.reduced.matches)this.elapsed+=dt;const t=this.elapsed;
      if(this.skiff)this.skiff.update(this.skiff.time+dt,this.boatPlayback);
      if(this.focusName==='ferryman'&&this.skiff)this._followSkiff();
      const ease=1-Math.exp(-dt*5);this.camera.position.lerp(this.goalPosition,ease);this.look.lerp(this.goalLook,ease);this.camera.lookAt(this.look);
      const travelling=this.camera.position.distanceToSquared(this.goalPosition)+this.look.distanceToSquared(this.goalLook)>.00002;
      let moving=travelling;
      const growthEase=1-Math.exp(-dt*3);
      for(const plot of this.plants)for(const p of plot){
        if(!p.visible)continue;
        const target=p.userData.target??.001,size=mix(p.scale.x,target,growthEase);
        moving ||=Math.abs(size-target)>.001;p.scale.setScalar(size);
        if(!this.reduced.matches)p.rotation.z=Math.sin(t*1.2+p.position.x)*.025;
      }
      this.catchEffect?.update(dt);this._updateFishing(dt,t);
      const sails=this.harborMotion.windmillSails;if(sails&&!this.reduced.matches)sails.rotation.z=t*.35;
      this.fallMaterials.forEach(m=>m.uniforms.time.value=t);this.mistMat.uniforms.time.value=t;
      this.water.material.uniforms.time.value=t;this.sky.position.copy(this.camera.position);
      this.weather?.update(dt,t);
      if(this.harborGlows)this.harborGlows.visible=this.scene.userData.harborWindowGlow.value>.28 && this.renderScale>=.84;
      window.HarborFigures?.update(this,dt,t);
      const hour=this.weather?.effectiveHour?.()??this.hour??12;
      this.square?.update(t,this.season,hour);this.lakeLife?.update(t);
      this.frameNo++;
      const mirrorInterval=travelling?(this.touchDevice?65:40):(this.touchDevice?150:110);
      const reflected=this.reflectionDirty||now-this.reflectedAt>=mirrorInterval;
      if(reflected){
        this._reflect();this.reflectionDirty=false;this.reflectedAt=now;
      }
      // The reflected pass has already propagated this frame's transforms.
      // Reuse them for the immediate main pass. Cameras outside the scene
      // still update their own matrices in WebGLRenderer.render().
      const autoUpdate=this.scene.autoUpdate;
      if(reflected)this.scene.autoUpdate=false;
      try{this.paper.render(this.scene,this.camera);}finally{this.scene.autoUpdate=autoUpdate;}
      if(this.onFirstFrame){const ready=this.onFirstFrame;this.onFirstFrame=null;ready();}
      if(!this.reduced.matches||this.boatPlayback||moving)this._queue();else this.last=this.deadline=0;
    }
    dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);this.raf=0;
      this.releaseQuayLight?.();
      this.paper?.dispose();
      this.events.abort();this.observer?.disconnect();this.visibility?.disconnect();this.weather?.dispose();this.catchEffect?.dispose();this.skiff?.dispose();
      this.geometries.forEach(g=>g.dispose());this.materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.reflectionTarget?.dispose();this.renderer?.dispose();this.renderer?.forceContextLoss();this.scene?.clear();this.pickables.length=0;
    }
  }
  window.ValleyScene=ValleyScene;
})();

