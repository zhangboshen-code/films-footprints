/* Seasonal pigments and deposited snow in the original miniature's material passes. */
(() => {
  'use strict';
  const T = window.THREE;
  const seasons = {
    spring: [1,0,0], summer: [0,0,0], autumn: [0,1,0], winter: [0,0,1]
  };
  const shared = [
    'varying vec3 valleySeasonPos;',
    'varying float valleySeasonUp;',
    'uniform vec3 valleySeason;',
    'float valleyGrain(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}',
    'float valleyPatch(vec3 p){vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);',
    'return mix(mix(mix(valleyGrain(i),valleyGrain(i+vec3(1,0,0)),u.x),mix(valleyGrain(i+vec3(0,0,1)),valleyGrain(i+vec3(1,0,1)),u.x),u.z),',
    'mix(mix(valleyGrain(i+vec3(0,1,0)),valleyGrain(i+vec3(1,1,0)),u.x),mix(valleyGrain(i+vec3(0,1,1)),valleyGrain(i+vec3(1,1,1)),u.x),u.z),u.y);}'
  ].join('\n');
  const pigments = {
    roof: [
      'float deposition=smoothstep(.23,.71,up+grain*.48);',
      'deposition*=smoothstep(.10,.36,mottling+.13*up);'
    ],
    terrain: [
      'float grassy=smoothstep(.0,.09,base.g-base.r*.76)*smoothstep(.12,.74,up);',
      'base=mix(base,base*vec3(1.03,1.23,.86),valleySeason.x*grassy);',
      'base=mix(base,vec3(luma*1.48,luma*.98,luma*.52),valleySeason.y*grassy*.83);',
      // Ledges collect snow along their bedding. Wind combs it into longer bands on grass.
      'float ledge=up+(mottling-.5)*.11;',
      'float deposition=smoothstep(.48,.82,ledge);',
      'float ravine=smoothstep(2.4,4.0,abs(valleySeasonPos.x+4.));',
      'deposition*=mix(1.,ravine,smoothstep(15.,20.,-valleySeasonPos.z)*(1.-smoothstep(40.,45.,-valleySeasonPos.z)));',
      'deposition*=smoothstep(.37,.88,valleySeasonPos.y);'
    ],
    crown: [
      'float leaf=smoothstep(-.01,.036,base.g-base.r*.77);',
      'base=mix(base,vec3(luma*.97,luma*1.30,luma*.64),valleySeason.x*leaf*.83);',
      'base=mix(base,mix(vec3(1.72,.62,.24),vec3(1.83,1.13,.42),mottling)*max(.041,luma),valleySeason.y*leaf*.96);',
      'base=mix(base,vec3(luma*.77,luma*.85,luma*.78),valleySeason.z*leaf*.77);',
      'float deposition=smoothstep(.23,.90,up+grain*.65)*(.57+.43*leaf);'
    ],
    meadow: [
      'base=mix(base,base*vec3(1.04,1.25,.85),valleySeason.x);',
      'base=mix(base,vec3(1.68,1.10,.54)*luma,valleySeason.y*.90);',
      'base=mix(base,vec3(1.18,1.06,.78)*luma,valleySeason.z*.82);',
      'float deposition=smoothstep(.03,.70,abs(up)+grain*.55)*.83;'
    ],
    pine: [
      'float needle=smoothstep(-.008,.024,base.g-base.r*.80);',
      'base=mix(base,base*vec3(1.06,1.15,.93),valleySeason.x*needle*.8);',
      'base=mix(base,base*vec3(1.22,.98,.77),valleySeason.y*needle*.65);',
      'float deposition=smoothstep(.11,.81,up+grain*.62)*(.32+.68*needle);'
    ]
  };
  class HarborSeasonSurfaces {
    constructor(world) {
      this.weights={value:new T.Vector3()};
      this.patched=new Map();
      this.replacements=[];
      if(!world)return;
      const variants = new Map();
      world.scene.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const instanceType={'Spruce grove':'pine','Meadow grasses':'meadow'}[mesh.name];
        if(instanceType){
          const material=mesh.material;
          if(!variants.has(instanceType)){
            const clone=material.clone();
            world.materials?.add(clone);
            variants.set(instanceType,clone);
          }
          mesh.material=variants.get(instanceType);
          this.replacements.push([mesh,material]);
        }
        for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
          if(!material?.isMeshStandardMaterial)continue;
          let type=instanceType||material.userData.harborSeasonSurface;
          if(mesh===world.terrainMesh)type='terrain';
          if(!type&&material.customProgramCacheKey()==='harbor-foliage-pigment-v22')type='crown';
          if(Object.hasOwn(pigments,type))this._patch(material,type);
        }
      });
      this.variants=variants;
    }
    _patch(material,type){
      if(this.patched.has(material))return;
      const previous=material.onBeforeCompile, previousKey=material.customProgramCacheKey;
      const key=previousKey.call(material);
      this.patched.set(material,{previous,previousKey});
      material.userData.harborSeasonSurface=type;
      material.customProgramCacheKey=()=>key+'|harbor-season-v23-'+type;
      material.onBeforeCompile=(shader,renderer)=>{
        previous.call(material,shader,renderer);
        shader.uniforms.valleySeason=this.weights;
        shader.vertexShader='varying vec3 valleySeasonPos;\nvarying float valleySeasonUp;\n'+shader.vertexShader
          .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nvalleySeasonUp=inverseTransformDirection(normalize(transformedNormal),viewMatrix).y;')
          .replace('#include <worldpos_vertex>',[
            '#include <worldpos_vertex>', 'vec4 valleyWorld=vec4(transformed,1.);','#ifdef USE_INSTANCING',
            'valleyWorld=instanceMatrix*valleyWorld;','#endif','valleySeasonPos=(modelMatrix*valleyWorld).xyz;'
          ].join('\n'));
        const layer=[
          'if(dot(valleySeason,vec3(1.))>.001){vec3 base=diffuseColor.rgb;',
          'float mottling=valleyPatch(valleySeasonPos*.16);',
          'float grain=mottling-.48+(valleyPatch(valleySeasonPos*.078+12.5)-.5)*.72;',
          'float up=valleySeasonUp,luma=dot(base,vec3(.25,.59,.16));',
          ...pigments[type],
          'float cover=valleySeason.z*clamp(deposition,0.,1.);',
          'vec3 powder=mix(vec3(.47,.57,.66),vec3(.83,.88,.92),.32+.48*mottling+.16*up);',
          type==='terrain'?'cover*=1.-track*.86;paintGrass*=1.-smoothstep(.20,.68,cover);':'',
          'diffuseColor.rgb=mix(base,powder,cover*.97);',
          'roughnessFactor=mix(roughnessFactor,.93,cover);}'
        ].join('\n');
        shader.fragmentShader=shared+'\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',layer+'\n#include <metalnessmap_fragment>');
      };
      material.needsUpdate=true;
    }
    setSeason(name){this.weights.value.fromArray(seasons[name]);}
    dispose(){
      for(const [material,{previous,previousKey}] of this.patched){
        material.onBeforeCompile=previous;material.customProgramCacheKey=previousKey;material.needsUpdate=true;
      }
      for(const [mesh,material] of this.replacements)mesh.material=material;
      this.patched.clear();
    }
  }
  window.HarborSeasonSurfaces=HarborSeasonSurfaces;
})();
