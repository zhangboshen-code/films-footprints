/* Harbor atmosphere. Animation follows the scene loop; local light also advances in still mode. */
(() => {
  'use strict';
  const T = window.THREE;
  if (!T) throw new Error('HarborWeather needs the local Three.js runtime.');
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = x => x * x * (3 - 2 * x);
  const linear = hex => new T.Color(hex).convertSRGBToLinear().toArray();
  const PRESETS = {
    sunny: {top:'#508cb3', horizon:'#b5d5df', cloud:'#fff8e9', shade:'#8e9eae', fog:'#aec6d1', density:.0041,
      sun:'#ffebcc', sunPower:1.78, sunPosition:[-49,39,24], ambient:'#b0c4dc', ground:'#736e65', ambientPower:.62,
      fill:'#b5cce3', fillPower:.16, exposure:.98, cloudCover:.34, cloudOpacity:.72, wind:.72, rain:0, rainbow:0, windowGlow:.05,
      water:'#397f86', waterLight:'#f2e7ce'},
    sunset: {top:'#554e85', horizon:'#ffab76', cloud:'#ffd19b', shade:'#816594', fog:'#be93a1', density:.0063,
      sun:'#ffbd83', sunPower:1.46, sunPosition:[-55,18,8], ambient:'#a6add1', ground:'#706477', ambientPower:.62,
      fill:'#a5b7db', fillPower:.21, exposure:.94, cloudCover:.48, cloudOpacity:.78, wind:.55, rain:0, rainbow:0, windowGlow:.94,
      water:'#525980', waterLight:'#ffd49e'},
    rain: {top:'#687c93', horizon:'#b1bdc6', cloud:'#bdc9cf', shade:'#788897', fog:'#98aab8', density:.0085,
      sun:'#c3d2de', sunPower:.49, sunPosition:[-28,43,16], ambient:'#b4c5d5', ground:'#758076', ambientPower:.83,
      fill:'#afbed1', fillPower:.24, exposure:1.0, cloudCover:.94, cloudOpacity:.96, wind:1.8, rain:.82, rainbow:0, windowGlow:.55,
      water:'#4b6874', waterLight:'#c5d5df'},
    snow: {top:'#879eb4', horizon:'#d4dce1', cloud:'#ecf0ee', shade:'#9eacbb', fog:'#b0c0ce', density:.0077,
      sun:'#e4e9e3', sunPower:.76, sunPosition:[-36,34,18], ambient:'#ccd5e9', ground:'#8c979f', ambientPower:.85,
      fill:'#d2d7e3', fillPower:.22, exposure:.97, cloudCover:.81, cloudOpacity:.91, wind:1.02, rain:0, rainbow:0, windowGlow:.44,
      water:'#506f82', waterLight:'#d6e3ed'},
    afterrain: {top:'#78aec9', horizon:'#dde5dc', cloud:'#fff2d7', shade:'#91a4b4', fog:'#bacfd2', density:.0049,
      sun:'#ffe6bc', sunPower:1.72, sunPosition:[38,35,-15], ambient:'#b9cfe0', ground:'#747c6d', ambientPower:.70,
      fill:'#c2d9eb', fillPower:.24, exposure:.99, cloudCover:.47, cloudOpacity:.80, wind:.66, rain:0, rainbow:.24, windowGlow:.23,
      water:'#42878c', waterLight:'#eee4c7'}
  };
  const COLORS = ['top','horizon','cloud','shade','sun','ambient','ground','fill','water','waterLight'];
  const stateFor = name => {
    const state = {...PRESETS[name], sunPosition:PRESETS[name].sunPosition.slice()};
    state.wetness = ({sunny:0,sunset:0,rain:.94,afterrain:.57,snow:.09})[name];
    state.snow=name==='snow'?1:0;
    for (const key of COLORS) state[key] = linear(state[key]);
    state.fog = linear(state.fog);
    return state;
  };
  const copyState = state => Object.fromEntries(Object.entries(state).map(([key,value]) => [key,Array.isArray(value)?value.slice():value]));
  const dayLengths={spring:[6,19.4],summer:[5.3,21.1],autumn:[6.9,18.1],winter:[7.8,16.75]};
  const mix=(a,b,t)=>a+(b-a)*t;
  const mixRGB=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
  const twilight=stateFor('sunset');
  const moonlight=Object.fromEntries(Object.entries({
    top:'#111f4f',horizon:'#627ca3',cloud:'#8195b6',shade:'#364971',sun:'#c9dfff',ambient:'#9bb8fb',
    ground:'#59648a',fill:'#90b0e9',water:'#213d5c',waterLight:'#9fbfef'
  }).map(([k,v])=>[k,linear(v)]));
  moonlight.fog=linear('#536b9a');
  function atmosphere(mode,season,hour){
    const out=stateFor(mode),[rise,set]=dayLengths[season];
    const phase=(hour-rise)/(set-rise);
    const above=Math.min(hour-rise,set-hour);
    const night=1-smooth(clamp((above+1.18)/1.50));
    const overcast=mode==='rain'||mode==='snow';
    const warm=(1-smooth(clamp(Math.abs(above-.12)/2.05)))*(overcast?.25:1);
    for(const key of [...COLORS,'fog']){
      const day=mixRGB(out[key],twilight[key],warm);
      out[key]=mixRGB(day,moonlight[key],night);
    }
    out.night=night;
    out.sunPosition=[
      mix(46*Math.cos(Math.PI*clamp(phase)), -32,night),
      mix(13+Math.sin(Math.PI*clamp(phase))*(season==='winter'?30:43),36,night),
      mix(21+Math.sin(phase*Math.PI)*6,-19,night)
    ];
    out.sunPower=mix(out.sunPower*(1-.22*warm),overcast?.24:.44,night);
    out.ambientPower=mix(out.ambientPower,.39,night);
    out.fillPower=mix(out.fillPower,.18,night);
    out.exposure=mix(out.exposure,.89,night);
    out.windowGlow=Math.max(out.windowGlow,.87*warm,1.27*night);
    out.density+=.0014*night;
    out.rainbow*=1-night;
    return out;
  }

  class HarborWeather {
    constructor({world,scene,camera,renderer,sun,ambient,fill,water,sky,wetness,reducedMotion=false,onInvalidate,
      rainbowPosition={x:-14,y:3,z:-32},rainbowRadius=12} = {}) {
      if (!scene || !camera || !renderer) throw new Error('HarborWeather requires scene, camera and renderer.');
      this.scene=scene; this.camera=camera; this.renderer=renderer; this.water=water;
      this.reducedMotion=reducedMotion; this.onInvalidate=onInvalidate;this.wetness=wetness;
      this.disposed=false; this.mode='sunny'; this._transition=1; this._time=0; this._shadowClock=0;
      this.season='winter';this.hour=null;
      this.surfaces=new window.HarborSeasonSurfaces(world);this.surfaces.setSeason(this.season);
      this._state=atmosphere(this.mode,this.season,this.effectiveHour()); this._from=copyState(this._state); this._target=copyState(this._state);
      this._geometry=new Set(); this._materials=new Set(); this._ownedLights=[]; this._savedLights=[];
      this._oldFog=scene.fog; this._oldBackground=scene.background; this._oldExposure=renderer.toneMappingExposure;
      this._originalSky=sky; this._oldSkyVisible=sky?.visible;
      if (sky) sky.visible=false;
      this.group=new T.Group(); this.group.name='Harbor weather'; scene.add(this.group);
      this.sun=this._light(sun,new T.DirectionalLight('#ffffff',1.85));
      this.ambient=this._light(ambient,new T.HemisphereLight('#d7eef0','#728166',.88));
      this.fill=this._light(fill,new T.DirectionalLight('#c4ddeb',.3));
      if (!sun) {
        this.sun.castShadow=true; this.sun.shadow.mapSize.set(1024,1024);
        Object.assign(this.sun.shadow.camera,{left:-48,right:48,top:48,bottom:-48,near:.5,far:160});
        this.sun.shadow.bias=-.0002; this.sun.shadow.normalBias=.05;
      }
      if (!fill) this.fill.position.set(35,20,25);
      this.fog=new T.FogExp2('#c0ded8',.0038); scene.fog=this.fog;
      this.background=new T.Color(); scene.background=this.background;
      this._waterColors={};
      for (const name of ['waterColor','lightColor','sunDirection']) {
        const value=water?.material?.uniforms?.[name]?.value;
        if (value?.isColor || value?.isVector3) this._waterColors[name]=value.clone();
      }
      this._oldRainAmount=water?.material?.uniforms?.rainAmount?.value;
      this._sky(world); this._rain(); this._snow();this._rainbow(rainbowPosition,rainbowRadius);
      this._apply(true); this.update(0,0);this._scheduleClock();
    }
    _light(existing, fallback) {
      const light=existing || fallback;
      if (existing) this._savedLights.push({light,color:light.color.clone(),ground:light.groundColor?.clone(),intensity:light.intensity,position:light.position.clone()});
      else {this.scene.add(light); this._ownedLights.push(light);}
      return light;
    }
    _geo(value) {this._geometry.add(value);return value;}
    _mat(value) {this._materials.add(value);return value;}
    _reduced() {return typeof this.reducedMotion==='boolean'?this.reducedMotion:!!this.reducedMotion?.matches;}
    _sky(world) {
      this.sky=window.HarborLandscape.paintSky(this,world);
      this.sky.name='Painted alpine horizon';this.sky.frustumCulled=false;
      this.sky.renderOrder=-1000;this.group.add(this.sky);
    }
    _rain() {
      const compact=(this.renderer.domElement?.clientWidth||innerWidth)<700;
      this.rainCount=compact?420:1050;
      const positions=new Float32Array(this.rainCount*6),phase=new Float32Array(this.rainCount*2),tip=new Float32Array(this.rainCount*2);
      let seed=918273;
      const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      for(let i=0;i<this.rainCount;i++) {
        const x=(random()-.5)*128,z=(random()-.5)*128,y=random();
        for(let j=0;j<2;j++){const index=i*2+j;positions[index*3]=x;positions[index*3+2]=z;phase[index]=y;tip[index]=j;}
      }
      const geometry=this._geo(new T.BufferGeometry()); geometry.setAttribute('position',new T.BufferAttribute(positions,3));
      geometry.setAttribute('phase',new T.BufferAttribute(phase,1));geometry.setAttribute('tip',new T.BufferAttribute(tip,1));
      this.rainUniforms={time:{value:0},opacity:{value:0},wind:{value:1.8},color:{value:new T.Color('#d0e5ed').convertSRGBToLinear()}};
      const material=this._mat(new T.ShaderMaterial({uniforms:this.rainUniforms,transparent:true,depthWrite:false,
        vertexShader:`attribute float phase,tip;uniform float time,wind;varying float fade;
          void main(){vec3 p=position;float height=mod(phase*62.-time*18.,62.);
            p.y=height-1.8-tip*1.05;p.x+=(62.-height)*.07*wind;p.z+=(62.-height)*.018;
            fade=smoothstep(0.,5.,height)*(.58+.42*(1.-tip));
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader:`uniform float opacity;uniform vec3 color;varying float fade;
          void main(){gl_FragColor=vec4(color,opacity*fade*.60);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`
      }));
      this.rain=new T.LineSegments(geometry,material);this.rain.frustumCulled=false;this.rain.name='Fine rain';this.group.add(this.rain);
      const drops=compact?32:64,p=new Float32Array(drops*3),phases=new Float32Array(drops);
      for(let i=0;i<drops;i++){p[i*3]=(random()-.5)*92;p[i*3+1]=.35;p[i*3+2]=(random()-.5)*92;phases[i]=random();}
      const splashGeometry=this._geo(new T.BufferGeometry());splashGeometry.setAttribute('position',new T.BufferAttribute(p,3));splashGeometry.setAttribute('phase',new T.BufferAttribute(phases,1));
      this.splashUniforms={time:{value:0},opacity:{value:0},pixelRatio:{value:Math.min(this.renderer.getPixelRatio?.()||1,1.5)}};
      const splashes=this._mat(new T.ShaderMaterial({uniforms:this.splashUniforms,transparent:true,depthWrite:false,
        vertexShader:`attribute float phase;uniform float time,pixelRatio;varying float age;
          void main(){age=fract(phase+time*.92);vec4 p=modelViewMatrix*vec4(position,1.);
            gl_Position=projectionMatrix*p;gl_PointSize=clamp(260./max(8.,-p.z),2.,13.)*(.35+age)*pixelRatio;}`,
        fragmentShader:`uniform float opacity;varying float age;
          void main(){float r=length(gl_PointCoord-.5);float ring=(1.-smoothstep(.32,.40,r))*smoothstep(.24,.31,r);
            gl_FragColor=vec4(.70,.86,.89,ring*(1.-age)*opacity*.26);}`
      }));
      this.splashes=new T.Points(splashGeometry,splashes);this.splashes.name='Small water rain rings';this.group.add(this.splashes);
    }
    _snow() {
      const compact=(this.renderer.domElement?.clientWidth||innerWidth)<700;
      const count=compact?1200:2800;
      const positions=new Float32Array(count*3),seeds=new Float32Array(count*3);
      let seed=75603;
      const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      for(let i=0;i<count;i++){
        positions[i*3]=(rand()-.5)*98;positions[i*3+1]=rand()*48;positions[i*3+2]=(rand()-.5)*93-4;
        seeds.set([rand(),rand(),rand()],i*3);
      }
      const geometry=this._geo(new T.BufferGeometry());
      geometry.setAttribute('position',new T.BufferAttribute(positions,3));
      geometry.setAttribute('flake',new T.BufferAttribute(seeds,3));
      const uniforms=this.snowUniforms={time:{value:0},opacity:{value:0},pixelHeight:{value:600},night:{value:0}};
      const mat=this._mat(new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
        vertexShader:`attribute vec3 flake;uniform float time,pixelHeight;varying float fade,rotation;
          void main(){vec3 p=position;float speed=.95+flake.x*1.30;
            float height=mod(p.y-time*speed,48.);
            p.x+=sin(time*.52+flake.z*29.+height*.16)*(.38+flake.y*.48)+(48.-height)*.12;
            p.z+=cos(time*.37+flake.x*19.+height*.13)*.72;p.y=height+.32;
            vec4 eye=modelViewMatrix*vec4(p,1.);
            fade=smoothstep(0.,1.6,height)*(1.-smoothstep(45.,48.,height))*(.57+.39*flake.y);
            rotation=time*(.26+flake.x)+flake.z*11.;
            gl_PointSize=clamp((.105+flake.y*flake.y*.28)*pixelHeight/max(4.,-eye.z),1.4,11.);
            gl_Position=projectionMatrix*eye;}`,
        fragmentShader:`uniform float opacity,night;varying float fade,rotation;
          void main(){vec2 p=(gl_PointCoord-.5)*2.;float s=sin(rotation),c=cos(rotation);
            p=mat2(c,-s,s,c)*p;p.y*=1.17+.16*c;float r=length(p),a=atan(p.y,p.x);
            float edge=.64+.08*cos(3.*a+rotation)+.045*cos(5.*a);
            float shape=(1.-smoothstep(edge-.27,edge+.27,r))*.73+(1.-smoothstep(.10,.91,r))*.27;
            gl_FragColor=vec4(mix(vec3(.91,.97,1.),vec3(.66,.80,.97),night),shape*fade*opacity);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`
      }));
      this.snowflakes=new T.Points(geometry,mat);this.snowflakes.frustumCulled=false;
      this.snowflakes.name='Windblown snow';this.snowflakes.renderOrder=14;this.group.add(this.snowflakes);
    }
    _rainbow(origin,radius) {
      radius=Number.isFinite(radius)?clamp(radius,3,24):12;
      const spectrum=['#ed7663','#efa668','#e6d88c','#9ac59b','#8abac9','#a39dc9','#c4a7c8'].map(linear);
      const positions=[],colors=[],uv=[],indices=[],steps=56,rows=7;
      for(let band=0;band<=rows;band++)for(let i=0;i<=steps;i++) {
        const angle=i/steps*Math.PI,r=radius-band*.17;
        positions.push(Math.cos(angle)*r,Math.sin(angle)*r,0);colors.push(...spectrum[Math.min(band,rows-1)]);uv.push(i/steps,band/rows);
        if(band<rows&&i<steps){const a=band*(steps+1)+i,b=a+steps+1;indices.push(a,b,a+1,a+1,b,b+1);}
      }
      const geometry=this._geo(new T.BufferGeometry());geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
      this.rainbowUniforms={opacity:{value:0}};
      const material=this._mat(new T.ShaderMaterial({uniforms:this.rainbowUniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
        vertexShader:`attribute vec3 color;varying vec3 hue;varying vec2 arc;
          void main(){hue=color;arc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`uniform float opacity;varying vec3 hue;varying vec2 arc;
          void main(){float ends=pow(max(0.,sin(arc.x*3.14159265)),.4);float edge=pow(max(0.,sin(arc.y*3.14159265)),.5);
            gl_FragColor=vec4(hue,opacity*ends*edge);
            #include <tonemapping_fragment>
            #include <encodings_fragment>
          }`
      }));
      this.rainbow=new T.Mesh(geometry,material);this.rainbow.position.set(origin.x??-14,origin.y??3,origin.z??-32);
      this.rainbow.name='A faint clearing rainbow';this.group.add(this.rainbow);
    }
    _apply(shadows=false) {
      const s=this._state,u=this.skyUniforms;
      if(this.wetness)this.wetness.value=s.wetness;
      const windowGlow=this.scene.userData.harborWindowGlow;
      if(windowGlow)windowGlow.value=s.windowGlow;
      for(const name of ['top','horizon','cloud','shade'])u[name].value.fromArray(s[name]);
      u.sunColor.value.fromArray(s.sun);u.sunDirection.value.fromArray(s.sunPosition).normalize();u.sunPower.value=s.sunPower/1.85;
      u.cover.value=s.cloudCover;u.opacity.value=s.cloudOpacity;u.wind.value=s.wind;u.night.value=s.night;
      this.sun.color.fromArray(s.sun);this.sun.intensity=s.sunPower;this.sun.position.fromArray(s.sunPosition);
      this.ambient.color.fromArray(s.ambient);this.ambient.groundColor?.fromArray(s.ground);this.ambient.intensity=s.ambientPower;
      this.fill.color.fromArray(s.fill);this.fill.intensity=s.fillPower;
      this.fog.color.fromArray(s.fog);this.fog.density=s.density;this.background.fromArray(s.horizon);
      this.renderer.toneMappingExposure=s.exposure;
      this.rainUniforms.opacity.value=s.rain;this.rainUniforms.wind.value=s.wind;this.splashUniforms.opacity.value=s.rain;
      this.rain.visible=this.splashes.visible=s.rain>.003;
      this.snowUniforms.opacity.value=s.snow;this.snowUniforms.night.value=s.night;
      this.snowflakes.visible=s.snow>.003;
      this.rainbowUniforms.opacity.value=s.rainbow;this.rainbow.visible=s.rainbow>.002;
      const water=this.water?.material?.uniforms;
      for(const [uniform,key] of [['waterColor','water'],['lightColor','waterLight']])water?.[uniform]?.value?.fromArray?.(s[key]);
      water?.sunDirection?.value?.copy?.(this.sun.position)?.normalize?.();
      if(water?.rainAmount)water.rainAmount.value=s.rain;
      if(shadows&&this.renderer.shadowMap)this.renderer.shadowMap.needsUpdate=true;
    }
    setWeather(mode,{immediate=false}={}) {
      if(this.disposed)return{ok:false,error:'天气场景已关闭'};
      if(!Object.hasOwn(PRESETS,mode))return{ok:false,error:'未知天气'};
      if(mode===this.mode&&!immediate)return{ok:true,...this.snapshot()};
      this.mode=mode;this._retarget(immediate);this._scheduleClock();
      return{ok:true,...this.snapshot()};
    }
    effectiveHour(){
      if(this.mode==='sunset')return dayLengths[this.season][1]-.15;
      if(this.hour!==null)return this.hour;
      const now=new Date();
      return now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
    }
    setSeason(season,{immediate=true}={}){
      if(this.disposed||!Object.hasOwn(dayLengths,season))return {ok:false};
      this.season=season;this.surfaces.setSeason(season);this._retarget(immediate);
      return {ok:true,...this.snapshot()};
    }
    setHour(hour,{immediate=true}={}){
      if(this.disposed||hour!==null&&(!Number.isInteger(hour)||hour<0||hour>23))return {ok:false};
      this.hour=hour;this._retarget(immediate);this._scheduleClock();
      return {ok:true,...this.snapshot()};
    }
    _scheduleClock(){
      clearTimeout(this._clock);
      if(this.disposed||this.hour!==null||this.mode==='sunset')return;
      this._clock=setTimeout(()=>{
        if(this.disposed)return;
        this._retarget(this._reduced());this._scheduleClock();
      },60030-Date.now()%60000);
    }
    _retarget(immediate){
      this._from=copyState(this._state);this._target=atmosphere(this.mode,this.season,this.effectiveHour());
      this._transition=immediate||this._reduced()?1:0;
      if(this._transition===1){this._state=copyState(this._target);this._apply(true);}
      this.onInvalidate?.();
    }
    update(dt=0,elapsed) {
      if(this.disposed)return false;
      dt=Number.isFinite(dt)?clamp(dt,0,.25):0;
      const reduced=this._reduced();
      if(!reduced)this._time=Number.isFinite(elapsed)&&elapsed>=this._time?elapsed:this._time+dt;
      this.sky.position.copy(this.camera.position);this.skyUniforms.time.value=this._time;
      this.rainUniforms.time.value=this._time;this.splashUniforms.time.value=this._time;
      this.snowUniforms.time.value=this._time;
      this.snowUniforms.pixelHeight.value=this.renderer.domElement?.height||600;
      if(this._transition<1) {
        this._transition=reduced?1:Math.min(1,this._transition+dt/2.6);
        const blend=smooth(this._transition);
        for(const key of Object.keys(this._target)) {
          const a=this._from[key],b=this._target[key];
          if(Array.isArray(b)){for(let i=0;i<b.length;i++)this._state[key][i]=a[i]+(b[i]-a[i])*blend;}
          else this._state[key]=a+(b-a)*blend;
        }
        this._shadowClock+=dt;const shadows=this._shadowClock>=.12||this._transition===1;
        if(shadows)this._shadowClock=0;this._apply(shadows);
      }
      return !reduced||this._transition<1;
    }
    snapshot() {
      return{mode:this.mode,season:this.season,hour:this.hour,effectiveHour:this.effectiveHour(),night:this._state.night,
        snow:this._state.snow,transitioning:this._transition<1,reducedMotion:this._reduced(),rain:this._state.rain,
        cloudCover:this._state.cloudCover,disposed:this.disposed};
    }
    dispose() {
      if(this.disposed)return;this.disposed=true;this.group.parent?.remove(this.group);
      clearTimeout(this._clock);this.surfaces.dispose();
      for(const geometry of this._geometry)geometry.dispose();for(const material of this._materials)material.dispose();
      this._geometry.clear();this._materials.clear();
      for(const saved of this._savedLights){saved.light.color.copy(saved.color);if(saved.ground)saved.light.groundColor.copy(saved.ground);saved.light.intensity=saved.intensity;saved.light.position.copy(saved.position);}
      for(const light of this._ownedLights){light.parent?.remove(light);light.shadow?.map?.dispose();}
      this._ownedLights.length=this._savedLights.length=0;
      if(this.scene.fog===this.fog)this.scene.fog=this._oldFog;if(this.scene.background===this.background)this.scene.background=this._oldBackground;
      if(this._originalSky)this._originalSky.visible=this._oldSkyVisible;
      this.renderer.toneMappingExposure=this._oldExposure;
      for(const [key,color]of Object.entries(this._waterColors))this.water?.material?.uniforms?.[key]?.value?.copy?.(color);
      if(this.water?.material?.uniforms?.rainAmount)this.water.material.uniforms.rainAmount.value=this._oldRainAmount;
      if(this.renderer.shadowMap)this.renderer.shadowMap.needsUpdate=true;this.onInvalidate=null;
    }
  }
  HarborWeather.modes=Object.freeze(['sunny','sunset','rain','afterrain','snow']);
  window.HarborWeather=HarborWeather;
})();
